import {
  DEFAULT_STUDY_MODE_SETTINGS,
  StudyModeBrowserFilter,
  StudyModeDetectionStrictness,
  StudyModeSettings,
} from '../types';

const STUDY_MODE_STORAGE_KEY = 'musicxo_study_mode_settings_v1';
const STUDY_MODE_EVENT = 'musicxo_study_mode_settings_changed';

function sanitizeBrowserFilter(val: unknown): StudyModeBrowserFilter {
  if (val === 'chrome' || val === 'edge' || val === 'both') return val;
  return DEFAULT_STUDY_MODE_SETTINGS.browserFilter;
}

function sanitizeStrictness(val: unknown): StudyModeDetectionStrictness {
  if (val === 'strict-youtube' || val === 'any-browser-media') return val;
  return DEFAULT_STUDY_MODE_SETTINGS.detectionStrictness;
}

function clampResumeDelay(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return DEFAULT_STUDY_MODE_SETTINGS.resumeDelayMs;
  return Math.max(400, Math.min(3500, Math.round(num)));
}

export function loadStudyModeSettings(): StudyModeSettings {
  try {
    const raw = localStorage.getItem(STUDY_MODE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STUDY_MODE_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled),
      browserFilter: sanitizeBrowserFilter(parsed?.browserFilter),
      detectionStrictness: sanitizeStrictness(parsed?.detectionStrictness),
      resumeDelayMs: clampResumeDelay(parsed?.resumeDelayMs),
    };
  } catch {
    return { ...DEFAULT_STUDY_MODE_SETTINGS };
  }
}

export function saveStudyModeSettings(patch: Partial<StudyModeSettings>): StudyModeSettings {
  const cur = loadStudyModeSettings();
  const next: StudyModeSettings = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
    browserFilter:
      patch.browserFilter !== undefined
        ? sanitizeBrowserFilter(patch.browserFilter)
        : cur.browserFilter,
    detectionStrictness:
      patch.detectionStrictness !== undefined
        ? sanitizeStrictness(patch.detectionStrictness)
        : cur.detectionStrictness,
    resumeDelayMs:
      patch.resumeDelayMs !== undefined
        ? clampResumeDelay(patch.resumeDelayMs)
        : cur.resumeDelayMs,
  };
  try {
    localStorage.setItem(STUDY_MODE_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(STUDY_MODE_EVENT, { detail: next }));
  } catch {}
  return next;
}

export function resetStudyModeSettings(): StudyModeSettings {
  return saveStudyModeSettings({ ...DEFAULT_STUDY_MODE_SETTINGS });
}

export function subscribeStudyModeSettings(
  listener: (settings: StudyModeSettings) => void
): () => void {
  const onCustom = (e: Event) => {
    const ce = e as CustomEvent<StudyModeSettings>;
    listener(ce.detail || loadStudyModeSettings());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === STUDY_MODE_STORAGE_KEY) listener(loadStudyModeSettings());
  };
  window.addEventListener(STUDY_MODE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(STUDY_MODE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
