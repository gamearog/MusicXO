import { LyricsResult } from '../../types/music';
import { LyricsProviderAdapter, LyricsQuery } from './types';
import { buildArtistCandidates, cleanSongTitle } from './matcher';

const LYRICS_OVH_BASE = 'https://api.lyrics.ovh/v1';
const TIMEOUT_MS = 4500;

export const LyricsOvhProvider: LyricsProviderAdapter = {
  id: 'lyrics.ovh',
  supportsSynced: false,

  async fetchLyrics(query: LyricsQuery): Promise<LyricsResult | null> {
    if (query.signal?.aborted) return null;

    const artistCandidates = buildArtistCandidates(query.artists);
    const primaryArtist = artistCandidates[0];
    const cleanTitle = cleanSongTitle(query.title, true);
    if (!primaryArtist || !cleanTitle) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const onAbort = () => controller.abort();
    query.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const url = `${LYRICS_OVH_BASE}/${encodeURIComponent(primaryArtist)}/${encodeURIComponent(cleanTitle)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;

      const data = await res.json();
      const rawText = typeof data?.lyrics === 'string' ? data.lyrics.replace(/\r\n/g, '\n').trim() : '';
      if (!rawText || rawText.length < 24 || /^no lyrics found/i.test(rawText)) {
        return null;
      }

      // Normalize repeated empty blank lines produced by lyrics.ovh
      const cleanedPlain = rawText.replace(/\n{3,}/g, '\n\n').trim();
      return {
        synced: [],
        plain: cleanedPlain,
        syncMode: 'plain',
        provider: 'lyrics.ovh',
        matchedTitle: cleanTitle,
        matchedArtist: primaryArtist,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      query.signal?.removeEventListener('abort', onAbort);
    }
  },
};
