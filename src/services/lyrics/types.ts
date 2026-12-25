import { LyricsResult } from '../../types/music';

export type LyricsProviderId = 'lrclib' | 'lyrics.ovh' | 'kpoe' | 'unison';

export interface LyricsQuery {
  videoId?: string;
  title: string;
  artists: string[];
  album?: string;
  duration?: number;
  signal?: AbortSignal;
}

export interface RawLyricsCandidate {
  id?: string | number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  inferredMaxTimeSec?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  hasSyncedOverride?: boolean;
  hasPlainOverride?: boolean;
  provider: LyricsProviderId;
}

export interface ScoredLyricsCandidate {
  candidate: RawLyricsCandidate;
  score: number;
  hasSynced: boolean;
}

export interface LyricsProviderAdapter {
  readonly id: LyricsProviderId;
  readonly supportsSynced: boolean;
  fetchLyrics(query: LyricsQuery): Promise<LyricsResult | null>;
}
