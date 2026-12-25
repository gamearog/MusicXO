import { Artist, LyricsResult } from '../types/music';
import { LyricsQuery } from './lyrics/types';
import { buildLyricsCacheKey, getCachedLyrics, setCachedLyrics } from './lyrics/cache';
import { LrcLibProvider } from './lyrics/lrclibProvider';
import { LyricsOvhProvider } from './lyrics/lyricsOvhProvider';
import { fetchYouLyPlusFallback } from './lyrics/youlyPlusProvider';
import { ensureRomanizedLyricsResult } from './lyrics/romanizer';
import { isLyricsResultLatinCompliant } from './lyrics/romanizer/scriptDetector';

export { parseLrc, stripTimestampTags, detectSyncMode } from './lyrics/parser';
export { clearLyricsCache } from './lyrics/cache';
export { romanizeTextLocal, ensureRomanizedLyricsResult } from './lyrics/romanizer';

// Deduplicate concurrent identical fetches
const pendingRequests = new Map<string, Promise<LyricsResult | null>>();

export interface GetLyricsInput {
  videoId?: string;
  title: string;
  artists: Artist[] | string;
  album?: string;
  duration?: number;
  signal?: AbortSignal;
}

function normalizeQuery(input: GetLyricsInput): LyricsQuery {
  const artistNames = Array.isArray(input.artists)
    ? input.artists.map((a) => a.name).filter(Boolean)
    : typeof input.artists === 'string'
    ? [input.artists]
    : [];

  return {
    videoId: input.videoId,
    title: input.title || '',
    artists: artistNames,
    album: input.album,
    duration: input.duration,
    signal: input.signal,
  };
}

function scoreCandidatePreference(res: LyricsResult | null): number {
  if (!res) return -1;
  const latin = isLyricsResultLatinCompliant(res);
  let tier = 0;
  if (res.syncMode === 'word' && res.synced.length > 0) tier = 4000;
  else if (res.syncMode === 'line' && res.synced.length > 0) tier = 2500;
  else if (res.plain && res.plain.trim().length > 0) tier = 500;
  else return -1;

  // Prefer naturally-authored Latin script over script conversion within synced tiers
  if (latin) tier += 600;
  // Slightly prefer higher line granularity when comparing equal tier & script
  tier += Math.min(200, res.synced.length * 2);
  return tier;
}

function selectPreferredCandidate(
  primary: LyricsResult | null,
  fallback: LyricsResult | null
): LyricsResult | null {
  const pScore = scoreCandidatePreference(primary);
  const fScore = scoreCandidatePreference(fallback);
  if (pScore < 0 && fScore < 0) return null;
  return fScore > pScore ? fallback : primary;
}

/**
 * Fetches verified timestamped or plain lyrics using MusicXO's priority pipeline:
 * 1. Exact-track cache (guaranteed Latin-compliant).
 * 2. Primary MusicXO LRCLIB source (returns immediately if synced & already Roman/Latin script).
 * 3. YouLy+ compatible fallback ecosystem (Unison + Lyrics+/KPoe) when missing, unsynced, or non-Latin (e.g. Punjabi/Haryanvi).
 * 4. Plain unsynchronised fallback (Lyrics.ovh) if synced sources have no match.
 * 5. Dialect-aware Romanisation (Gurmukhi/Devanagari/non-Latin -> Latin script without translating) preserving all timestamps.
 */
export async function getSyncedLyrics(
  inputOrTitle: GetLyricsInput | string,
  legacyArtist?: string,
  legacyDuration?: number,
  legacySignal?: AbortSignal
): Promise<LyricsResult | null> {
  const query: LyricsQuery =
    typeof inputOrTitle === 'string'
      ? {
          title: inputOrTitle,
          artists: legacyArtist ? [legacyArtist] : [],
          duration: legacyDuration,
          signal: legacySignal,
        }
      : normalizeQuery(inputOrTitle);

  if (!query.title.trim()) return null;
  if (query.signal?.aborted) return null;

  // 1. Exact-track memory/persistent cache (upgrade non-Latin entries or LRCLIB line-only hits not yet checked against YouLy+)
  const cached = getCachedLyrics(query);
  if (cached.hit) {
    if (!cached.result) return null;
    const needsWordUpgradeCheck =
      cached.result.syncMode === 'line' &&
      !cached.result.checkedWordFallback;
    if (isLyricsResultLatinCompliant(cached.result) && !needsWordUpgradeCheck) {
      return { ...cached.result, provider: cached.result.provider || 'cache' };
    }
  }

  const dedupKey = buildLyricsCacheKey(query);
  if (!query.signal && pendingRequests.has(dedupKey)) {
    return pendingRequests.get(dedupKey)!;
  }

  const runFetch = async (): Promise<LyricsResult | null> => {
    try {
      // 2. Primary MusicXO source: LRCLIB
      const lrcResult = await LrcLibProvider.fetchLyrics(query);
      if (query.signal?.aborted) return null;

      // Priority 1: LRCLIB already provides accurate word-level + Roman/Latin script -> return immediately
      if (
        lrcResult &&
        lrcResult.syncMode === 'word' &&
        lrcResult.synced.length > 0 &&
        isLyricsResultLatinCompliant(lrcResult)
      ) {
        const finalWord: LyricsResult = { ...lrcResult, checkedWordFallback: true };
        setCachedLyrics(query, finalWord);
        return finalWord;
      }

      // 3. YouLy+ compatible fallback (triggered when LRCLIB missed, was plain-only, returned non-Latin script,
      //    or returned line-only sync that YouLy+ may upgrade to verified word-by-word sync for Hindi/regional tracks)
      const hasLineSafetyNet = Boolean(
        lrcResult &&
          lrcResult.synced.length > 0 &&
          lrcResult.syncMode === 'line' &&
          isLyricsResultLatinCompliant(lrcResult)
      );

      let youlyResult: LyricsResult | null = null;
      if (hasLineSafetyNet) {
        const boundedCtrl = new AbortController();
        const onOuterAbort = () => boundedCtrl.abort();
        query.signal?.addEventListener('abort', onOuterAbort, { once: true });
        const timeoutTimer = setTimeout(() => boundedCtrl.abort(), 3800);
        try {
          youlyResult = await fetchYouLyPlusFallback({ ...query, signal: boundedCtrl.signal });
        } finally {
          clearTimeout(timeoutTimer);
          query.signal?.removeEventListener('abort', onOuterAbort);
        }
      } else {
        youlyResult = await fetchYouLyPlusFallback(query);
      }
      if (query.signal?.aborted) return null;

      let chosen = selectPreferredCandidate(lrcResult, youlyResult);

      // 4. Plain text fallback (Lyrics.ovh) only when neither LRCLIB nor YouLy+ yielded any usable match
      if (!chosen) {
        const ovhResult = await LyricsOvhProvider.fetchLyrics(query);
        if (query.signal?.aborted) return null;
        chosen = ovhResult;
      }

      if (!chosen) {
        setCachedLyrics(query, null);
        return null;
      }

      // 5. Ensure displayed lyrics are readable Roman/Latin script (preserving original dialect & timestamps)
      const romanizedResult = await ensureRomanizedLyricsResult(chosen, query.signal);
      if (query.signal?.aborted) return null;

      const finalResult: LyricsResult = {
        ...romanizedResult,
        checkedWordFallback: true,
      };
      setCachedLyrics(query, finalResult);
      return finalResult;
    } catch (err) {
      console.warn('[Lyrics] Provider pipeline error:', err);
      return null;
    }
  };

  if (query.signal) {
    return runFetch();
  }

  const promise = runFetch().finally(() => {
    pendingRequests.delete(dedupKey);
  });
  pendingRequests.set(dedupKey, promise);
  return promise;
}
