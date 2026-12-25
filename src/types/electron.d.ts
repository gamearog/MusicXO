import type { ExternalLectureSnapshot } from '../features/studyMode/types';

export interface DynamicIslandPlaybackState {
  currentTrack: {
    id: string;
    title: string;
    artists: { name: string }[];
    thumbnailUrl?: string;
    duration?: number;
  } | null;
  isPlaying: boolean;
  isLoading: boolean;
  hasError?: boolean;
  playbackStatus?: 'playing' | 'paused' | 'stopped' | 'buffering' | 'error' | 'idle';
  currentTime: number;
  duration: number;
  accentColor?: string;
}

export interface DynamicIslandAction {
  action: 'togglePlay' | 'next' | 'prev' | 'seek' | 'restoreMainWindow' | 'openQueue';
  payload?: any;
}

export type DynamicIslandExpandedSize = 'small' | 'compact' | 'medium' | 'large';

export interface DynamicIslandConfig {
  compactWidth: number;
  expandedWidth: number;
  expandedHeight: number;
  expandedSize: DynamicIslandExpandedSize;
}

export interface ElectronAPI {
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  setCinematicWindowMode: (active: boolean) => void;
  onMaximizedState: (callback: (isMaximized: boolean) => void) => () => void;
  updateSMTC: (metadata: { title: string; artist: string; album?: string; coverUrl?: string }) => void;
  resolveStream: (videoId: string, forceOpus?: boolean, options?: { skipCache?: boolean; forceProxy?: boolean }) => Promise<any>;
  getSystemVolume: () => Promise<number>;
  setSystemVolume: (vol: number) => Promise<boolean>;
  getSystemMuted: () => Promise<boolean>;
  setSystemMuted: (muted: boolean) => Promise<boolean>;

  // Dynamic Island
  toggleDynamicIsland: (enabled: boolean) => void;
  toggleDynamicIslandAutoHide: (enabled: boolean) => void;
  setDynamicIslandWidth: (width: number) => void;
  setDynamicIslandExpandedSize: (size: DynamicIslandExpandedSize, preview?: boolean) => void;
  setDynamicIslandSeeking: (seeking: boolean) => void;
  setDynamicIslandExpanded: (expanded: boolean) => void;
  updateDynamicIslandPlayback: (state: DynamicIslandPlaybackState) => void;
  requestDynamicIslandPlayback: () => void;
  requestDynamicIslandConfig: () => void;
  sendDynamicIslandAction: (actionData: DynamicIslandAction) => void;
  onDynamicIslandPlayback: (callback: (state: DynamicIslandPlaybackState) => void) => () => void;
  onDynamicIslandAction: (callback: (actionData: DynamicIslandAction) => void) => () => void;
  onDynamicIslandConfig: (callback: (config: DynamicIslandConfig) => void) => () => void;
  onDynamicIslandHover: (callback: (hovered: boolean) => void) => () => void;
  onDynamicIslandEdgeReveal?: (callback: (revealed: boolean) => void) => () => void;

  // Study Mode
  studyModeUpdateConfig?: (config: {
    enabled: boolean;
    browserFilter: 'both' | 'chrome' | 'edge';
    detectionStrictness: 'strict-youtube' | 'any-browser-media';
  }) => void;
  studyModeGetState?: () => Promise<ExternalLectureSnapshot>;
  studyModeGetExtensionPath?: () => Promise<string>;
  studyModeOpenExtensionFolder?: () => Promise<{ ok: boolean; path: string }>;
  onStudyModeLectureState?: (callback: (snapshot: ExternalLectureSnapshot) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
    __echoAudio?: HTMLAudioElement;
  }
}
