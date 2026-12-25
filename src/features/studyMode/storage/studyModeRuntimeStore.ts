import { useEffect, useState } from 'react';
import { ExternalLectureSnapshot, StudyModeRuntimeStatus } from '../types';

const INITIAL_STATUS: StudyModeRuntimeStatus = {
  phase: 'disabled',
  autoPausedByStudyMode: false,
  savedTrackId: null,
  savedTrackTitle: null,
  savedPositionSec: null,
  lectureTitle: '',
  lectureBrowser: null,
  lectureConfidence: 'none',
  extensionConnected: false,
  watcherRunning: false,
  unverifiedMediaHint: null,
  lastTransitionReason: 'Study Mode disabled',
};

let currentRuntimeStatus: StudyModeRuntimeStatus = { ...INITIAL_STATUS };
let currentLectureSnapshot: ExternalLectureSnapshot | null = null;
let cancelHandler: (() => void) | null = null;

const RUNTIME_EVENT = 'musicxo_study_mode_runtime_updated';

export function publishStudyModeRuntime(
  status: StudyModeRuntimeStatus,
  lecture: ExternalLectureSnapshot | null
): void {
  currentRuntimeStatus = status;
  currentLectureSnapshot = lecture;
  try {
    window.dispatchEvent(new CustomEvent(RUNTIME_EVENT));
  } catch {}
}

export function registerStudyModeCancelHandler(fn: (() => void) | null): void {
  cancelHandler = fn;
}

export function cancelStudyModeAutoResume(): void {
  cancelHandler?.();
}

export function getStudyModeRuntimeSnapshot(): {
  status: StudyModeRuntimeStatus;
  lecture: ExternalLectureSnapshot | null;
} {
  return {
    status: currentRuntimeStatus,
    lecture: currentLectureSnapshot,
  };
}

export function useStudyModeRuntime(): {
  status: StudyModeRuntimeStatus;
  lecture: ExternalLectureSnapshot | null;
} {
  const [snap, setSnap] = useState(getStudyModeRuntimeSnapshot);

  useEffect(() => {
    const sync = () => setSnap(getStudyModeRuntimeSnapshot());
    sync();
    window.addEventListener(RUNTIME_EVENT, sync);
    return () => window.removeEventListener(RUNTIME_EVENT, sync);
  }, []);

  return snap;
}
