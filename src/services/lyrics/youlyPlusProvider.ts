/**
 * YouLy+ Compatible Fallback Lyrics Provider for MusicXO.
 *
 * Adapted from YouLy+ (`ibratabian17/YouLyPlus`, src/background/services/kpoeService.js & unisonService.js)
 * Licensed under the Apache License, Version 2.0 (the "License");
 * https://github.com/ibratabian17/YouLyPlus/blob/main/LICENSE
 *
 * Modifications for MusicXO:
 * - Written in TypeScript against MusicXO's AbortSignal + LyricsProviderAdapter contracts.
 * - Strictly restricts KPoe upstream sources to `apple,lyricsplus,qq,deezer` (excluding Musixmatch).
 * - Validates every candidate through MusicXO's `scoreLyricsCandidate` title/artist/version/duration gate.
 * - Adds per-host cooldown backoff on HTTP 429/5xx errors so unreachable hosts never stall resolution.
 */

import { LyricsResult } from '../../types/music';
import { LyricsQuery } from './types';
import { buildArtistCandidates, cleanSongTitle, scoreLyricsCandidate } from './matcher';
import { parseLrc, detectSyncMode } from './parser';
import {
  ParsedExternalLyricsBundle,
  parseAppleTTMLToLyrics,
  parseKPoeJsonToLyrics,
} from './ttmlParser';
import { hasNonLatinScript } from './romanizer/scriptDetector';

const KPOE_SERVERS = [
  'https://lyricsplus.binimum.org',
];

const UNISON_BASE_URL = 'https://unison.boidu.dev';
const KPOE_SAFE_SOURCES = 'apple,lyricsplus,qq,deezer';
const REQUEST_TIMEOUT_MS = 6500;
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

const hostCooldownUntil = new Map<string, number>();

function isHostCooledDown(host: string): boolean {
  const until = hostCooldownUntil.get(host) || 0;
  return Date.now() < until;
}

function setHostCooldown(host: string, ms: number): void {
  hostCooldownUntil.set(host, Date.now() + ms);
}

async function fetchJsonGuarded(url: string, hostKey: string, externalSignal?: AbortSignal): Promise<any | null> {
  if (isHostCooledDown(hostKey) || externalSignal?.aborted) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'X-User-Agent': 'musicXO/1.0.0',
      },
    });

    if (res.status === 429) {
      const retryAfter = parseInt(res.headers.get('Retry-After') || '15', 10);
      setHostCooldown(hostKey, Math.min(60, Math.max(5, retryAfter)) * 1000);
      return null;
    }

    if (res.status >= 500 || res.status === 403) {
      setHostCooldown(hostKey, 45_000);
      return null;
    }

    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

function buildTitleSearchVariants(rawTitle: string): string[] {
  const variants: string[] = [];
  const push = (v: string) => {
    const t = v.trim();
    if (t && !variants.includes(t)) variants.push(t);
  };

  push(cleanSongTitle(rawTitle, false));
  push(cleanSongTitle(rawTitle, true));

  // Expand dotted acronyms if no match found (e.g. "G.O.A.T." <-> "GOAT")
  for (const existing of [...variants]) {
    const collapsed = existing
      .replace(/\b([A-Za-z0-9])\.(?=[A-Za-z0-9](?:\.|\b))/g, '$1')
      .replace(/\b([A-Za-z0-9]+)\.(?=\s|$)/g, '$1')
      .trim();
    push(collapsed);
  }

  return variants.slice(0, 3);
}

function scoreExternalBundle(query: LyricsQuery, bundle: ParsedExternalLyricsBundle | null): { bundle: ParsedExternalLyricsBundle; rankScore: number } | null {
  if (!bundle) return null;

  const { result, metadata } = bundle;
  const candidateTitle = metadata.title || result.matchedTitle || '';
  const candidateArtist = metadata.artist || result.matchedArtist || '';

  // Require real track/artist attribution when available so unattributed random results cannot slip through
  if (!candidateTitle || !candidateArtist) return null;

  const scored = scoreLyricsCandidate(query, {
    trackName: candidateTitle,
    artistName: candidateArtist,
    albumName: metadata.album,
    duration: metadata.durationSec,
    inferredMaxTimeSec: metadata.inferredMaxTimeSec,
    hasSyncedOverride: result.synced.length > 0,
    hasPlainOverride: Boolean(result.plain),
    provider: result.provider === 'unison' ? 'unison' : 'kpoe',
  });

  if (!scored) return null;

  const sampleText = result.synced.slice(0, 6).map((l) => l.text).join(' ') || result.plain || '';
  const isLatin = !hasNonLatinScript(sampleText);

  let rankScore = scored.score;
  if (result.syncMode === 'word') rankScore += 300;
  else if (result.syncMode === 'line') rankScore += 180;
  if (isLatin) rankScore += 120;

  return { bundle, rankScore };
}

async function fetchFromKPoe(query: LyricsQuery): Promise<{ bundle: ParsedExternalLyricsBundle; rankScore: number } | null> {
  const artists = buildArtistCandidates(query.artists);
  const titles = buildTitleSearchVariants(query.title);
  if (artists.length === 0 || titles.length === 0) return null;

  for (const baseUrl of KPOE_SERVERS) {
    const hostKey = new URL(baseUrl).host;
    if (isHostCooledDown(hostKey)) continue;

    for (const title of titles) {
      for (const artist of artists.slice(0, 2)) {
        if (query.signal?.aborted) return null;

        const params = new URLSearchParams({
          title,
          artist,
          source: KPOE_SAFE_SOURCES,
        });
        if (query.album?.trim()) params.append('album', query.album.trim());
        if (typeof query.duration === 'number' && query.duration > 0) {
          params.append('duration', Math.round(query.duration).toString());
        }

        const data = await fetchJsonGuarded(`${baseUrl}/v2/lyrics/get?${params}`, hostKey, query.signal);
        if (!data) continue;

        const bundle = parseKPoeJsonToLyrics(data, 'kpoe', {
          title: data?.metadata?.title,
          artist: data?.metadata?.artist,
          album: data?.metadata?.album,
          durationSec: query.duration,
        });
        const validated = scoreExternalBundle(query, bundle);
        if (validated) return validated;
      }
    }
  }

  return null;
}

function parseUnisonPayload(json: any, fallbackQuery: LyricsQuery): ParsedExternalLyricsBundle | null {
  const payload = json?.data;
  if (!json?.success || !payload || typeof payload.lyrics !== 'string' || !payload.lyrics.trim()) {
    return null;
  }

  const format = String(payload.format || '').toLowerCase();
  const title = (typeof payload.song === 'string' && payload.song.trim()) || fallbackQuery.title;
  const artist = (typeof payload.artist === 'string' && payload.artist.trim()) || fallbackQuery.artists[0] || '';
  const album = (typeof payload.album === 'string' && payload.album.trim()) || fallbackQuery.album;
  const durationSec = typeof payload.duration === 'number' && payload.duration > 0 ? payload.duration : undefined;
  const sourceUrl = payload.videoId
    ? `https://unison.betterlyrics.org/song/${encodeURIComponent(payload.videoId)}`
    : 'https://unison.betterlyrics.org/';

  if (format === 'ttml' || payload.lyrics.trimStart().startsWith('<tt')) {
    return parseAppleTTMLToLyrics(payload.lyrics, 'unison', {
      title,
      artist,
      album,
      durationSec,
      sourceUrl,
    });
  }

  if (format === 'lrc' || /^\[\d{1,3}:\d{2}/.test(payload.lyrics.trimStart())) {
    const parsedSynced = parseLrc(payload.lyrics);
    const syncMode = detectSyncMode(parsedSynced);
    if (syncMode === 'none') return null;
    const maxEnd = parsedSynced.reduce((m, l) => Math.max(m, l.endTime ?? l.time), 0);
    return {
      result: {
        synced: parsedSynced,
        plain: parsedSynced.map((l) => l.text).join('\n').trim() || undefined,
        syncMode,
        provider: 'unison',
        matchedTitle: title,
        matchedArtist: artist,
        duration: durationSec,
        sourceUrl,
      },
      metadata: {
        title,
        artist,
        album,
        durationSec,
        inferredMaxTimeSec: maxEnd > 0 ? maxEnd : undefined,
        sourceUrl,
      },
      hasPrebuiltRomanization: false,
    };
  }

  // Plain fallback from Unison
  const plain = payload.lyrics.replace(/\r\n/g, '\n').trim();
  if (!plain || plain.length < 16) return null;
  return {
    result: {
      synced: [],
      plain,
      syncMode: 'plain',
      provider: 'unison',
      matchedTitle: title,
      matchedArtist: artist,
      duration: durationSec,
      sourceUrl,
    },
    metadata: {
      title,
      artist,
      album,
      durationSec,
      sourceUrl,
    },
    hasPrebuiltRomanization: false,
  };
}

async function fetchFromUnison(query: LyricsQuery): Promise<{ bundle: ParsedExternalLyricsBundle; rankScore: number } | null> {
  const hostKey = new URL(UNISON_BASE_URL).host;
  if (isHostCooledDown(hostKey) || query.signal?.aborted) return null;

  // 1. Exact YouTube Video ID lookup when available
  if (query.videoId && YOUTUBE_VIDEO_ID_RE.test(query.videoId.trim())) {
    const vidUrl = `${UNISON_BASE_URL}/lyrics?v=${encodeURIComponent(query.videoId.trim())}`;
    const vidJson = await fetchJsonGuarded(vidUrl, hostKey, query.signal);
    if (vidJson) {
      const bundle = parseUnisonPayload(vidJson, query);
      const validated = scoreExternalBundle(query, bundle);
      if (validated) return validated;
    }
  }

  if (query.signal?.aborted) return null;

  // 2. Metadata lookup (song + primary artist + optional duration/album)
  const artists = buildArtistCandidates(query.artists);
  const titles = buildTitleSearchVariants(query.title);
  if (artists.length === 0 || titles.length === 0) return null;

  const params = new URLSearchParams({
    song: titles[0],
    artist: artists[0],
  });
  if (query.album?.trim()) params.append('album', query.album.trim());
  if (typeof query.duration === 'number' && query.duration > 0) {
    params.append('duration', Math.round(query.duration).toString());
  }

  const metaJson = await fetchJsonGuarded(`${UNISON_BASE_URL}/lyrics?${params}`, hostKey, query.signal);
  if (!metaJson) return null;

  const bundle = parseUnisonPayload(metaJson, query);
  return scoreExternalBundle(query, bundle);
}

/**
 * Queries compatible YouLy+ ecosystem providers (KPoe/Lyrics+ and Unison) in parallel,
 * validates every candidate strictly against track metadata/version/duration, and
 * returns the highest-ranked match.
 */
export async function fetchYouLyPlusFallback(query: LyricsQuery): Promise<LyricsResult | null> {
  if (!query.title.trim() || query.signal?.aborted) return null;

  const [unisonRes, kpoeRes] = await Promise.allSettled([
    fetchFromUnison(query),
    fetchFromKPoe(query),
  ]);

  if (query.signal?.aborted) return null;

  const candidates: Array<{ bundle: ParsedExternalLyricsBundle; rankScore: number }> = [];
  if (unisonRes.status === 'fulfilled' && unisonRes.value) candidates.push(unisonRes.value);
  if (kpoeRes.status === 'fulfilled' && kpoeRes.value) candidates.push(kpoeRes.value);

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.rankScore - a.rankScore);
  return candidates[0].bundle.result;
}
