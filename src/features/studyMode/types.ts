export type StudyModeBrowserFilter = 'both' | 'chrome' | 'edge';

export type StudyModeDetectionStrictness = 'strict-youtube' | 'any-browser-media';

export interface StudyModeSettings {
  enabled: boolean;
  browserFilter: StudyModeBrowserFilter;
  detectionStrictness: StudyModeDetectionStrictness;
  /** Delay before resuming music when lecture pauses/ends so playlist transitions never blip audio. */
  resumeDelayMs: number;
}

export const DEFAULT_STUDY_MODE_SETTINGS: StudyModeSettings = {
  enabled: false,
  browserFilter: 'both',
  detectionStrictness: 'strict-youtube',
  resumeDelayMs: 1200,
};

export interface BrowserMediaSessionSnapshot {
  appId: string;
  browser: 'chrome' | 'edge' | 'other';
  status: 'playing' | 'paused' | 'stopped' | 'closed' | 'changing' | 'opened' | string;
  title: string;
  artist: string;
  positionSec: number;
  durationSec: number;
  youtubeVerified: boolean;
}

export interface ExtensionTabSnapshot {
  tabId: number;
  browser: 'chrome' | 'edge' | 'other';
  videoId: string;
  title: string;
  channel: string;
  state: 'playing' | 'paused' | 'ended';
  currentTime: number;
  duration: number;
  ts: number;
}

export type ExternalLectureConfidence =
  | 'extension-youtube'
  | 'windows-verified-youtube'
  | 'windows-unverified-browser'
  | 'none';

export type ExternalLectureEventKind = 'playing' | 'paused' | 'ended' | 'closed' | 'none';

export interface ExternalLectureSnapshot {
  active: boolean;
  /** Raw unverified browser playback count even when ignored under strict-youtube mode. */
  unverifiedBrowserPlaying: boolean;
  unverifiedTitle: string;
  unverifiedBrowser: 'chrome' | 'edge' | 'other' | null;
  confidence: ExternalLectureConfidence;
  eventKind: ExternalLectureEventKind;
  browser: 'chrome' | 'edge' | 'other' | null;
  title: string;
  channelOrArtist: string;
  activeTabCount: number;
  extensionConnected: boolean;
  watcherRunning: boolean;
  hasSupportedBrowserWindow: boolean;
  updatedAt: number;
}

export interface StudyModeRuntimeStatus {
  phase:
    | 'disabled'
    | 'monitoring'
    | 'paused-for-lecture'
    | 'resuming-grace'
    | 'manual-override';
  autoPausedByStudyMode: boolean;
  savedTrackId: string | null;
  savedTrackTitle: string | null;
  savedPositionSec: number | null;
  lectureTitle: string;
  lectureBrowser: string | null;
  lectureConfidence: ExternalLectureConfidence;
  extensionConnected: boolean;
  watcherRunning: boolean;
  unverifiedMediaHint: string | null;
  lastTransitionReason: string;
}
