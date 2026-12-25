export interface Artist {
  id?: string | null;
  name: string;
}

export interface Album {
  id: string;
  title: string;
  thumbnailUrl?: string;
  year?: string;
  artists?: Artist[];
}

export interface Track {
  id: string;
  title: string;
  artists: Artist[];
  album?: {
    id?: string;
    title?: string;
  } | null;
  duration?: number; // duration in seconds
  thumbnailUrl: string;
  explicit?: boolean;
  liked?: boolean;
  isVideo?: boolean;
}

export interface StreamData {
  url: string;
  mimeType: string;
  bitrate: number;
  itag: number;
  duration?: number;
  loudnessDb?: number | null;
  proxied?: boolean;
  client?: string;
}

export type PlaybackStage =
  | 'idle'
  | 'metadata_loaded'
  | 'resolving_stream'
  | 'stream_resolved'
  | 'audio_requested'
  | 'audio_data_received'
  | 'audio_decoded'
  | 'playback_started'
  | 'playback_failed';

export interface PlaybackDiagnostics {
  videoId: string;
  stage: PlaybackStage;
  lyricsStage: LyricsStatus;
  client?: string;
  itag?: number;
  mimeType?: string;
  proxied?: boolean;
  readyState: number;
  networkState: number;
  errorMessage?: string;
  updatedAt: number;
}

export interface LyricWord {
  time: number;
  endTime?: number;
  text: string;
}

export interface LyricLine {
  time: number; // time in seconds
  endTime?: number;
  text: string;
  words?: LyricWord[];
  isBreak?: boolean;
}

export type LyricsSyncMode = 'word' | 'line' | 'plain' | 'none';

export type LyricsStatus = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error';

export interface LyricsResult {
  synced: LyricLine[];
  plain?: string;
  syncMode: LyricsSyncMode;
  provider: 'lrclib' | 'lyrics.ovh' | 'kpoe' | 'unison' | 'cache' | 'none';
  matchedTitle?: string;
  matchedArtist?: string;
  duration?: number;
  instrumental?: boolean;
  romanized?: boolean;
  originalScript?: string;
  sourceUrl?: string;
  checkedWordFallback?: boolean;
}

export interface HomeSection {
  title: string;
  strapline?: string;
  items: {
    id: string;
    type: 'song' | 'album' | 'playlist' | 'artist';
    title: string;
    subtitle: string;
    thumbnailUrl: string;
    videoId?: string;
    browseId?: string;
  }[];
}

export interface SearchResults {
  songs: Track[];
  videos: Track[];
  albums: Album[];
  artists: { id: string; name: string; thumbnailUrl: string }[];
  playlists: { id: string; title: string; subtitle: string; thumbnailUrl: string }[];
}

export interface PlaylistItem {
  id: string;
  title: string;
  author?: string;
  songCountText?: string;
  thumbnailUrl: string;
  description?: string;
}

export type DynamicIslandExpandedSize = 'small' | 'compact' | 'medium' | 'large';

export interface EchoSettings {
  // Appearance & Glass
  dynamicTheme: boolean;
  accentColor: string;
  glassBlur: number; // 8 - 40
  glassOpacity: number; // 0.1 - 0.9
  vibrancy: number; // 0.5 - 2.0
  pureBlack: boolean;
  ambientLight: boolean;
  ambientLightStrength: number; // 0.1 - 1.0
  ambientLightRadius: number; // 0.5 - 2.0
  ambientLightMode: 'base' | 'lyrics';
  playerTheme?: 'default' | 'founder_special' | 'casual';
  
  // Audio Playback
  forceOpus: boolean;
  audioNormalization: boolean;
  skipSilence: boolean;
  crossfade: boolean;
  crossfadeDuration: number;
  gapless: boolean;

  // Content & Autoplay
  autoPlay: boolean;
  filterExplicit: boolean;
  audioOnlyMode: boolean;
  persistentQueue: boolean;
  syncSystemVolume: boolean;
  dynamicIsland?: boolean;
  dynamicIslandAutoHideFullscreen?: boolean;
  dynamicIslandWidth?: number;
  dynamicIslandExpandedSize?: DynamicIslandExpandedSize;
  lyricsMode?: 'standard' | 'linelyr';
  lineLyrBorderGlow?: boolean;
}

export type RepeatMode = 'off' | 'all' | 'one';
