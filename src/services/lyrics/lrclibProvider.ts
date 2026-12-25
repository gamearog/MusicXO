import { LyricsResult } from '../../types/music';
import { LyricsProviderAdapter, LyricsQuery, RawLyricsCandidate, ScoredLyricsCandidate } from './types';
import { buildArtistCandidates, cleanSongTitle, scoreLyricsCandidate } from './matcher';
import { detectSyncMode, parseLrc } from './parser';

const LRCLIB_BASE = 'https://lrclib.net';
const CLIENT_HEADER = 'musicXO/1.0.0 (desktop)';
const REQUEST_TIMEOUT_MS = 6500;

let rateLimitUntilMs = 0;

function mergeAbortSignals(external?: AbortSignal, timeoutMs = REQUEST_TIMEOUT_MS): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) {
      controller.abort();
    } else {
      external.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      external?.removeEventListener('abort', onExternalAbort);
    },
  };
}

async function fetchJsonWithGuard(url: string, externalSignal?: AbortSignal): Promise<any | null> {
  if (Date.now() < rateLimitUntilMs) return null;
  if (externalSignal?.aborted) return null;

  const { signal, cleanup } = mergeAbortSignals(externalSignal);
  try {
    const res = await fetch(url, {
      signal,
      headers: {
        'X-User-Agent': CLIENT_HEADER,
      },
    });

    if (res.status === 429) {
      const retryAfterSec = parseInt(res.headers.get('Retry-After') || '5', 10);
      rateLimitUntilMs = Date.now() + Math.min(30, Math.max(2, retryAfterSec)) * 1000;
      return null;
    }

    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    cleanup();
  }
}

function toRawCandidate(item: any): RawLyricsCandidate {
  return {
    id: item?.id,
    trackName: item?.trackName,
    artistName: item?.artistName,
    albumName: item?.albumName,
    duration: typeof item?.duration === 'number' ? item.duration : undefined,
    instrumental: Boolean(item?.instrumental),
    syncedLyrics: item?.syncedLyrics ?? null,
    plainLyrics: item?.plainLyrics ?? null,
    provider: 'lrclib',
  };
}

function materializeResult(scored: ScoredLyricsCandidate): LyricsResult | null {
  const { candidate } = scored;
  const parsedSynced = candidate.syncedLyrics ? parseLrc(candidate.syncedLyrics) : [];
  const plain = candidate.plainLyrics?.trim() || undefined;
  const syncMode = detectSyncMode(parsedSynced, plain);

  if (syncMode === 'none') return null;

  return {
    synced: parsedSynced,
    plain,
    syncMode,
    provider: 'lrclib',
    matchedTitle: candidate.trackName,
    matchedArtist: candidate.artistName,
    duration: candidate.duration,
  };
}

export const LrcLibProvider: LyricsProviderAdapter = {
  id: 'lrclib',
  supportsSynced: true,

  async fetchLyrics(query: LyricsQuery): Promise<LyricsResult | null> {
    if (!query.title.trim()) return null;

    const artistCandidates = buildArtistCandidates(query.artists);
    const primaryArtist = artistCandidates[0] || '';
    const cleanedTitlePreserveVer = cleanSongTitle(query.title, false);
    const relaxedTitle = cleanSongTitle(query.title, true);

    // 1. Exact endpoint lookup first (supports exact version + optional duration + album)
    if (primaryArtist) {
      const exactParams = new URLSearchParams({
        track_name: cleanedTitlePreserveVer,
        artist_name: primaryArtist,
      });
      if (query.album?.trim()) {
        exactParams.append('album_name', query.album.trim());
      }
      if (typeof query.duration === 'number' && query.duration > 0) {
        exactParams.append('duration', Math.round(query.duration).toString());
      }

      const exactJson = await fetchJsonWithGuard(`${LRCLIB_BASE}/api/get?${exactParams}`, query.signal);
      if (exactJson) {
        const scoredExact = scoreLyricsCandidate(query, toRawCandidate(exactJson));
        if (scoredExact && scoredExact.hasSynced) {
          const res = materializeResult(scoredExact);
          if (res && res.synced.length > 0) return res;
        }
      }
    }

    if (query.signal?.aborted) return null;

    // 2. Escalating structured & fallback searches on /api/search, validated strictly via matcher
    const searchUrls: string[] = [];
    const pushSearch = (params: URLSearchParams) => {
      const u = `${LRCLIB_BASE}/api/search?${params}`;
      if (!searchUrls.includes(u)) searchUrls.push(u);
    };

    if (primaryArtist) {
      pushSearch(new URLSearchParams({ track_name: cleanedTitlePreserveVer, artist_name: primaryArtist }));
      if (relaxedTitle && relaxedTitle !== cleanedTitlePreserveVer) {
        pushSearch(new URLSearchParams({ track_name: relaxedTitle, artist_name: primaryArtist }));
      }
      // Also query co-artists (e.g. playback singer vs composer)
      for (const coArtist of artistCandidates.slice(1, 3)) {
        pushSearch(new URLSearchParams({ track_name: relaxedTitle || cleanedTitlePreserveVer, artist_name: coArtist }));
      }
      pushSearch(new URLSearchParams({ q: `${primaryArtist} ${relaxedTitle || cleanedTitlePreserveVer}` }));
    } else {
      pushSearch(new URLSearchParams({ track_name: relaxedTitle || cleanedTitlePreserveVer }));
    }

    let bestPlainMatch: LyricsResult | null = null;
    let bestPlainScore = -Infinity;

    for (const url of searchUrls) {
      if (query.signal?.aborted) return null;
      const list = await fetchJsonWithGuard(url, query.signal);
      if (!Array.isArray(list) || list.length === 0) continue;

      const scoredList: ScoredLyricsCandidate[] = [];
      for (const item of list) {
        const scored = scoreLyricsCandidate(query, toRawCandidate(item));
        if (scored) scoredList.push(scored);
      }

      if (scoredList.length === 0) continue;
      scoredList.sort((a, b) => b.score - a.score);

      for (const candidate of scoredList) {
        const res = materializeResult(candidate);
        if (!res) continue;
        if (res.synced.length > 0) {
          return res;
        }
        if (candidate.score > bestPlainScore) {
          bestPlainScore = candidate.score;
          bestPlainMatch = res;
        }
      }
    }

    return bestPlainMatch;
  },
};
