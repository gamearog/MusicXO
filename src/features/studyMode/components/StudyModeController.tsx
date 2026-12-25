import { useCallback, useEffect, useRef } from 'react';
import { usePlayer } from '../../../context/PlayerContext';
import {
  createInitialStudyModeState,
  stepStudyModeStateMachine,
  StudyModeMachineState,
  StudyModeStepInput,
} from '../engine/studyModeStateMachine';
import {
  loadStudyModeSettings,
  subscribeStudyModeSettings,
} from '../storage/studyModeSettings';
import {
  publishStudyModeRuntime,
  registerStudyModeCancelHandler,
} from '../storage/studyModeRuntimeStore';
import {
  ExternalLectureSnapshot,
  StudyModeRuntimeStatus,
  StudyModeSettings,
} from '../types';

const INITIAL_LECTURE: ExternalLectureSnapshot = {
  active: false,
  unverifiedBrowserPlaying: false,
  unverifiedTitle: '',
  unverifiedBrowser: null,
  confidence: 'none',
  eventKind: 'none',
  browser: null,
  title: '',
  channelOrArtist: '',
  activeTabCount: 0,
  extensionConnected: false,
  watcherRunning: false,
  hasSupportedBrowserWindow: false,
  updatedAt: 0,
};

function toRuntimeStatus(
  machine: StudyModeMachineState,
  lecture: ExternalLectureSnapshot
): StudyModeRuntimeStatus {
  const phase: StudyModeRuntimeStatus['phase'] = !machine.enabled
    ? 'disabled'
    : machine.pendingResumeSinceMs !== null
    ? 'resuming-grace'
    : machine.autoPausedByStudyMode
    ? 'paused-for-lecture'
    : machine.manualOverrideDuringPause
    ? 'manual-override'
    : 'monitoring';

  return {
    phase,
    autoPausedByStudyMode: machine.autoPausedByStudyMode,
    savedTrackId: machine.savedTrackId,
    savedTrackTitle: machine.savedTrackTitle,
    savedPositionSec: machine.savedPositionSec,
    lectureTitle: lecture.title || machine.lectureTitle,
    lectureBrowser: lecture.browser || machine.lectureBrowser,
    lectureConfidence: lecture.confidence,
    extensionConnected: lecture.extensionConnected,
    watcherRunning: lecture.watcherRunning,
    unverifiedMediaHint: lecture.unverifiedBrowserPlaying
      ? `${lecture.unverifiedTitle || 'Browser media'} (${lecture.unverifiedBrowser || 'browser'})`
      : null,
    lastTransitionReason: machine.lastTransitionReason,
  };
}

/**
 * Isolated headless controller coordinating YouTube lecture detection with MusicXO playback.
 * Never duplicates <audio>, never touches queues or streaming APIs, and respects every manual control.
 */
export function StudyModeController(): null {
  const { currentTrack, isPlaying, isLoading, seek, getAudioElement } = usePlayer();

  const initialSettings = loadStudyModeSettings();
  const settingsRef = useRef<StudyModeSettings>(initialSettings);
  const lectureRef = useRef<ExternalLectureSnapshot>(INITIAL_LECTURE);
  const machineRef = useRef<StudyModeMachineState>(
    createInitialStudyModeState(initialSettings.enabled)
  );
  const graceTimerRef = useRef<number | null>(null);

  const trackRef = useRef(currentTrack);
  const isPlayingRef = useRef(isPlaying);
  const isLoadingRef = useRef(isLoading);
  const seekRef = useRef(seek);
  const getAudioRef = useRef(getAudioElement);
  const runStepRef = useRef<(manual?: StudyModeStepInput['manualUserInteraction']) => void>(() => {});

  const programmaticPauseUntilRef = useRef(0);
  const programmaticPlayUntilRef = useRef(0);
  const programmaticSeekUntilRef = useRef(0);

  useEffect(() => {
    trackRef.current = currentTrack;
    isPlayingRef.current = isPlaying;
    isLoadingRef.current = isLoading;
    seekRef.current = seek;
    getAudioRef.current = getAudioElement;
  }, [currentTrack, isPlaying, isLoading, seek, getAudioElement]);

  const runStep = useCallback(
    (manualInteraction: StudyModeStepInput['manualUserInteraction'] = null) => {
      if (graceTimerRef.current !== null) {
        window.clearTimeout(graceTimerRef.current);
        graceTimerRef.current = null;
      }

      const audio = getAudioRef.current();
      const track = trackRef.current;
      const actuallyPlaying = Boolean(
        track && (isPlayingRef.current || (audio && !audio.paused && !audio.ended))
      );

      const { state: nextMachine, actions } = stepStudyModeStateMachine(machineRef.current, {
        nowMs: Date.now(),
        enabled: settingsRef.current.enabled,
        resumeDelayMs: settingsRef.current.resumeDelayMs,
        music: {
          hasTrack: Boolean(track),
          trackId: track?.id || null,
          trackTitle: track?.title || null,
          isPlaying: actuallyPlaying,
          isLoading: isLoadingRef.current,
          currentTime: audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
        },
        lecture: {
          active: lectureRef.current.active,
          title: lectureRef.current.title,
          browser: lectureRef.current.browser,
          confidence: lectureRef.current.confidence,
        },
        manualUserInteraction: manualInteraction,
      });

      machineRef.current = nextMachine;

      for (const action of actions) {
        if (action.type === 'pause_music') {
          if (audio && !audio.paused) {
            programmaticPauseUntilRef.current = performance.now() + 650;
            audio.pause();
          }
        } else if (action.type === 'resume_music') {
          if (audio && trackRef.current?.id === action.trackId) {
            if (Math.abs(audio.currentTime - action.positionSec) > 0.25) {
              programmaticSeekUntilRef.current = performance.now() + 750;
              seekRef.current(action.positionSec);
            }
            programmaticPlayUntilRef.current = performance.now() + 1400;
            audio.play().catch((err) => {
              console.warn('[StudyMode] Resume playback blocked or stream unavailable:', err);
            });
          }
        }
      }

      if (nextMachine.pendingResumeSinceMs !== null && nextMachine.enabled) {
        const elapsed = Date.now() - nextMachine.pendingResumeSinceMs;
        const remaining = Math.max(25, settingsRef.current.resumeDelayMs - elapsed + 16);
        graceTimerRef.current = window.setTimeout(() => {
          runStepRef.current(null);
        }, remaining);
      }

      publishStudyModeRuntime(
        toRuntimeStatus(nextMachine, lectureRef.current),
        lectureRef.current
      );
    },
    []
  );

  useEffect(() => {
    runStepRef.current = runStep;
  }, [runStep]);

  // Register explicit "Cancel Auto-Resume" hook for Settings UI
  useEffect(() => {
    registerStudyModeCancelHandler(() => {
      runStep('cancel-resume');
    });
    return () => registerStudyModeCancelHandler(null);
  }, [runStep]);

  // Keep Study Mode configuration synced with Electron Main Process & subscribe to live updates
  useEffect(() => {
    const syncMainConfig = (cfg: StudyModeSettings) => {
      window.electronAPI?.studyModeUpdateConfig?.({
        enabled: cfg.enabled,
        browserFilter: cfg.browserFilter,
        detectionStrictness: cfg.detectionStrictness,
      });
    };

    syncMainConfig(settingsRef.current);

    if (window.electronAPI?.studyModeGetState && settingsRef.current.enabled) {
      window.electronAPI
        .studyModeGetState()
        .then((snap) => {
          if (snap) {
            lectureRef.current = snap;
            runStep(null);
          }
        })
        .catch(() => {});
    } else {
      publishStudyModeRuntime(
        toRuntimeStatus(machineRef.current, lectureRef.current),
        lectureRef.current
      );
    }

    const unsubscribeSettings = subscribeStudyModeSettings((nextCfg) => {
      settingsRef.current = nextCfg;
      syncMainConfig(nextCfg);
      if (!nextCfg.enabled) {
        lectureRef.current = INITIAL_LECTURE;
      }
      runStep(null);
    });

    const unsubscribeLecture = window.electronAPI?.onStudyModeLectureState?.((snap) => {
      if (!snap) return;
      lectureRef.current = snap;
      runStep(null);
    });

    return () => {
      unsubscribeSettings();
      unsubscribeLecture?.();
      if (graceTimerRef.current !== null) {
        window.clearTimeout(graceTimerRef.current);
        graceTimerRef.current = null;
      }
    };
  }, [runStep]);

  // Observe real HTML5 <audio> events passively to detect manual play/seek/track actions during a lecture
  useEffect(() => {
    const audio = getAudioElement();
    if (!audio) return;

    const onManualPlay = () => {
      if (performance.now() <= programmaticPlayUntilRef.current) return;
      if (machineRef.current.autoPausedByStudyMode) {
        runStep('play');
      } else {
        runStep(null);
      }
    };

    const onManualPause = () => {
      if (performance.now() <= programmaticPauseUntilRef.current) return;
      runStep(null);
    };

    const onManualSeek = () => {
      if (performance.now() <= programmaticSeekUntilRef.current) return;
      if (machineRef.current.autoPausedByStudyMode) {
        runStep('seek');
      }
    };

    audio.addEventListener('play', onManualPlay);
    audio.addEventListener('pause', onManualPause);
    audio.addEventListener('seeked', onManualSeek);

    return () => {
      audio.removeEventListener('play', onManualPlay);
      audio.removeEventListener('pause', onManualPause);
      audio.removeEventListener('seeked', onManualSeek);
    };
  }, [getAudioElement, runStep]);

  // Sync when active track or React play state changes
  useEffect(() => {
    runStep(null);
  }, [currentTrack?.id, isPlaying, runStep]);

  return null;
}
