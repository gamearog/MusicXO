import { ExternalLectureConfidence } from '../types';

export interface StudyModeMusicSnapshot {
  hasTrack: boolean;
  trackId: string | null;
  trackTitle: string | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
}

export interface StudyModeLectureInput {
  active: boolean;
  title: string;
  browser: string | null;
  confidence: ExternalLectureConfidence;
}

export interface StudyModeActionPauseMusic {
  type: 'pause_music';
}

export interface StudyModeActionResumeMusic {
  type: 'resume_music';
  trackId: string;
  positionSec: number;
}

export type StudyModeAction = StudyModeActionPauseMusic | StudyModeActionResumeMusic;

export interface StudyModeMachineState {
  enabled: boolean;
  autoPausedByStudyMode: boolean;
  savedTrackId: string | null;
  savedTrackTitle: string | null;
  savedPositionSec: number | null;
  manualOverrideDuringPause: boolean;
  lectureActive: boolean;
  lectureTitle: string;
  lectureBrowser: string | null;
  lectureConfidence: ExternalLectureConfidence;
  /** Timestamp (ms) at which a pause->resume grace period began, or null if not waiting. */
  pendingResumeSinceMs: number | null;
  lastTransitionReason: string;
}

export function createInitialStudyModeState(enabled = false): StudyModeMachineState {
  return {
    enabled,
    autoPausedByStudyMode: false,
    savedTrackId: null,
    savedTrackTitle: null,
    savedPositionSec: null,
    manualOverrideDuringPause: false,
    lectureActive: false,
    lectureTitle: '',
    lectureBrowser: null,
    lectureConfidence: 'none',
    pendingResumeSinceMs: null,
    lastTransitionReason: enabled ? 'Monitoring enabled' : 'Study Mode disabled',
  };
}

export interface StudyModeStepInput {
  nowMs: number;
  enabled: boolean;
  resumeDelayMs: number;
  music: StudyModeMusicSnapshot;
  lecture: StudyModeLectureInput;
  /** User manually interacted with playback inside MusicXO (play/pause/track switch/seek/cancel) since last tick. */
  manualUserInteraction?: 'play' | 'pause' | 'track-change' | 'seek' | 'cancel-resume' | null;
}

export interface StudyModeStepOutput {
  state: StudyModeMachineState;
  actions: StudyModeAction[];
}

export function stepStudyModeStateMachine(
  prev: StudyModeMachineState,
  input: StudyModeStepInput
): StudyModeStepOutput {
  const actions: StudyModeAction[] = [];
  const next: StudyModeMachineState = { ...prev };

  // 1. Disabling Study Mode always cancels pending resume & clears Study Mode lock cleanly without mutating audio
  if (!input.enabled) {
    return {
      state: {
        ...createInitialStudyModeState(false),
        lectureActive: input.lecture.active,
        lectureTitle: input.lecture.title,
        lectureBrowser: input.lecture.browser,
        lectureConfidence: input.lecture.confidence,
        lastTransitionReason: prev.enabled ? 'Study Mode disabled' : prev.lastTransitionReason,
      },
      actions,
    };
  }

  next.enabled = true;
  next.lectureActive = input.lecture.active;
  next.lectureTitle = input.lecture.title;
  next.lectureBrowser = input.lecture.browser;
  next.lectureConfidence = input.lecture.confidence;

  // 2. Respect explicit manual user playback interactions during an active auto-pause
  if (input.manualUserInteraction && next.autoPausedByStudyMode) {
    if (
      input.manualUserInteraction === 'play' ||
      input.manualUserInteraction === 'track-change' ||
      input.manualUserInteraction === 'seek' ||
      input.manualUserInteraction === 'cancel-resume' ||
      input.manualUserInteraction === 'pause'
    ) {
      next.autoPausedByStudyMode = false;
      next.savedTrackId = null;
      next.savedTrackTitle = null;
      next.savedPositionSec = null;
      next.pendingResumeSinceMs = null;
      next.manualOverrideDuringPause = input.lecture.active;
      next.lastTransitionReason = `Manual ${input.manualUserInteraction} respected; auto-resume cancelled`;
      return { state: next, actions };
    }
  }

  // Track switched under us while paused even without explicit tag
  if (
    next.autoPausedByStudyMode &&
    next.savedTrackId &&
    input.music.trackId !== next.savedTrackId
  ) {
    next.autoPausedByStudyMode = false;
    next.savedTrackId = null;
    next.savedTrackTitle = null;
    next.savedPositionSec = null;
    next.pendingResumeSinceMs = null;
    next.manualOverrideDuringPause = input.lecture.active;
    next.lastTransitionReason = 'Track changed manually; auto-resume cleared';
  }

  // 3. External lecture IS active
  if (input.lecture.active) {
    // Cancel any in-flight pause/switch grace timer immediately (Scenario D: switching between lectures!)
    if (next.pendingResumeSinceMs !== null) {
      next.pendingResumeSinceMs = null;
      next.lastTransitionReason = 'Next lecture active before resume grace elapsed';
    }

    // Scenario A / Case 4: Pause MusicXO ONLY when MusicXO is currently playing!
    if (input.music.hasTrack && input.music.trackId && input.music.isPlaying && !next.autoPausedByStudyMode) {
      next.autoPausedByStudyMode = true;
      next.savedTrackId = input.music.trackId;
      next.savedTrackTitle = input.music.trackTitle;
      next.savedPositionSec = Number.isFinite(input.music.currentTime)
        ? Math.max(0, input.music.currentTime)
        : 0;
      next.manualOverrideDuringPause = false;
      next.lastTransitionReason = `Paused "${input.music.trackTitle || 'track'}" for YouTube lecture`;
      actions.push({ type: 'pause_music' });
    } else if (!prev.lectureActive && !next.autoPausedByStudyMode) {
      // Case 7: Music was already manually paused/idle before lecture began -> remember NOT to auto-resume later!
      next.lastTransitionReason = 'Lecture detected while MusicXO was already paused';
    }

    return { state: next, actions };
  }

  // 4. External lecture just stopped/paused (active === false)
  next.manualOverrideDuringPause = false;

  if (!next.autoPausedByStudyMode || !next.savedTrackId || next.savedPositionSec === null) {
    next.pendingResumeSinceMs = null;
    if (prev.lectureActive) {
      next.lastTransitionReason = 'Lecture stopped (MusicXO was not paused by Study Mode)';
    }
    return { state: next, actions };
  }

  // If user already started MusicXO playing manually before timer elapsed, clear lock cleanly
  if (input.music.isPlaying) {
    next.autoPausedByStudyMode = false;
    next.savedTrackId = null;
    next.savedTrackTitle = null;
    next.savedPositionSec = null;
    next.pendingResumeSinceMs = null;
    next.lastTransitionReason = 'Playback already resumed manually';
    return { state: next, actions };
  }

  // Start or advance grace timer so brief gaps between switched/playlist lectures don't blip music
  if (next.pendingResumeSinceMs === null) {
    next.pendingResumeSinceMs = input.nowMs;
    next.lastTransitionReason = 'Lecture paused/ended — confirming no next lecture starts...';
    return { state: next, actions };
  }

  if (input.nowMs - next.pendingResumeSinceMs >= Math.max(0, input.resumeDelayMs)) {
    const targetTrackId = next.savedTrackId;
    const targetPos = next.savedPositionSec;
    next.autoPausedByStudyMode = false;
    next.savedTrackId = null;
    next.savedTrackTitle = null;
    next.savedPositionSec = null;
    next.pendingResumeSinceMs = null;
    next.lastTransitionReason = `Resuming at ${targetPos.toFixed(1)}s`;
    actions.push({
      type: 'resume_music',
      trackId: targetTrackId,
      positionSec: targetPos,
    });
  }

  return { state: next, actions };
}
