import { DEFAULT_LINELYR_SETTINGS, LineLyrSettings } from '../types';

const LINELYR_SETTINGS_KEY = 'musicxo_linelyr_settings_v1';
const LINELYR_SETTINGS_EVENT = 'musicxo_linelyr_settings_changed';

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function loadLineLyrSettings(): LineLyrSettings {
  try {
    const raw = localStorage.getItem(LINELYR_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_LINELYR_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      borderGlow:
        typeof parsed?.borderGlow === 'boolean'
          ? parsed.borderGlow
          : DEFAULT_LINELYR_SETTINGS.borderGlow,
      lineOpacity: clamp(
        parsed?.lineOpacity,
        0.25,
        0.9,
        DEFAULT_LINELYR_SETTINGS.lineOpacity
      ),
      motionIntensity: clamp(
        parsed?.motionIntensity,
        0.4,
        1.4,
        DEFAULT_LINELYR_SETTINGS.motionIntensity
      ),
      nodeDensity:
        parsed?.nodeDensity === 'compact' || parsed?.nodeDensity === 'balanced'
          ? parsed.nodeDensity
          : DEFAULT_LINELYR_SETTINGS.nodeDensity,
    };
  } catch {
    return { ...DEFAULT_LINELYR_SETTINGS };
  }
}

export function saveLineLyrSettings(patch: Partial<LineLyrSettings>): LineLyrSettings {
  const current = loadLineLyrSettings();
  const next: LineLyrSettings = {
    ...current,
    ...patch,
    lineOpacity: clamp(
      patch.lineOpacity ?? current.lineOpacity,
      0.25,
      0.9,
      DEFAULT_LINELYR_SETTINGS.lineOpacity
    ),
    motionIntensity: clamp(
      patch.motionIntensity ?? current.motionIntensity,
      0.4,
      1.4,
      DEFAULT_LINELYR_SETTINGS.motionIntensity
    ),
    nodeDensity:
      patch.nodeDensity === 'compact' || patch.nodeDensity === 'balanced'
        ? patch.nodeDensity
        : current.nodeDensity,
    borderGlow: Boolean(patch.borderGlow ?? current.borderGlow),
  };

  try {
    localStorage.setItem(LINELYR_SETTINGS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(LINELYR_SETTINGS_EVENT, { detail: next }));
  } catch {}

  return next;
}

export function resetLineLyrSettings(): LineLyrSettings {
  return saveLineLyrSettings({ ...DEFAULT_LINELYR_SETTINGS });
}

export function subscribeLineLyrSettings(
  listener: (settings: LineLyrSettings) => void
): () => void {
  const onCustom = (e: Event) => {
    const custom = e as CustomEvent<LineLyrSettings>;
    listener(custom.detail || loadLineLyrSettings());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === LINELYR_SETTINGS_KEY) listener(loadLineLyrSettings());
  };
  window.addEventListener(LINELYR_SETTINGS_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(LINELYR_SETTINGS_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
