import {
  CinematicAnimationId,
  CinematicBarStyle,
  CinematicColorBehavior,
  CinematicLyricsPresentation,
  CinematicLyricsPosition,
  CinematicSceneId,
  CinematicSettings,
  CinematicTextSize,
  CinematicTextWeight,
  DEFAULT_CINEMATIC_SETTINGS,
} from '../types';

const CINEMATIC_SETTINGS_KEY = 'musicxo_cinematic_settings_v2';

const VALID_SCENES = new Set<CinematicSceneId>([
  'blue-night-landscape',
  'infinite-keyboard',
  'atmospheric-horizon',
  'midnight-mountains',
  'abstract-depth',
  'cosmic-perspective',
  'dark-architecture',
  'monochrome-cinema',
]);

const VALID_ANIMATIONS = new Set<CinematicAnimationId>([
  'cinematic-focus',
  'depth-flow',
  'smooth-rise',
  'focus-transition',
  'scale-fade',
  'directional-flow',
  'kinetic-emphasis',
  'minimal-cinematic',
]);

const VALID_POSITIONS = new Set<CinematicLyricsPosition>([
  'center',
  'upper-center',
  'lower-center',
  'left-center',
  'right-center',
]);

const VALID_SIZES = new Set<CinematicTextSize>(['compact', 'balanced', 'large', 'hero']);
const VALID_WEIGHTS = new Set<CinematicTextWeight>(['semibold', 'bold', 'extrabold', 'black']);
const VALID_COLORS = new Set<CinematicColorBehavior>([
  'auto-contrast',
  'crisp-white',
  'ice-blue',
  'album-tinted',
]);
const VALID_BAR_STYLES = new Set<CinematicBarStyle>(['glass-pill', 'minimal-capsule']);
const VALID_PRESENTATIONS = new Set<CinematicLyricsPresentation>(['kinetic', 'linelyr']);

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function loadCinematicSettings(): CinematicSettings {
  try {
    const raw = localStorage.getItem(CINEMATIC_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_CINEMATIC_SETTINGS };
    const parsed = JSON.parse(raw);

    const rememberLastScene =
      typeof parsed?.rememberLastScene === 'boolean'
        ? parsed.rememberLastScene
        : DEFAULT_CINEMATIC_SETTINGS.rememberLastScene;
    const rememberLastAnimation =
      typeof parsed?.rememberLastAnimation === 'boolean'
        ? parsed.rememberLastAnimation
        : DEFAULT_CINEMATIC_SETTINGS.rememberLastAnimation;

    const defaultSceneId: CinematicSceneId = VALID_SCENES.has(parsed?.defaultSceneId)
      ? parsed.defaultSceneId
      : DEFAULT_CINEMATIC_SETTINGS.defaultSceneId;

    const defaultAnimationId: CinematicAnimationId = VALID_ANIMATIONS.has(parsed?.defaultAnimationId)
      ? parsed.defaultAnimationId
      : DEFAULT_CINEMATIC_SETTINGS.defaultAnimationId;

    const sceneId: CinematicSceneId =
      rememberLastScene && VALID_SCENES.has(parsed?.sceneId)
        ? parsed.sceneId
        : defaultSceneId;

    const animationId: CinematicAnimationId =
      rememberLastAnimation && VALID_ANIMATIONS.has(parsed?.animationId)
        ? parsed.animationId
        : defaultAnimationId;

    return {
      sceneId,
      defaultSceneId,
      bgMovementIntensity: clampNum(
        parsed?.bgMovementIntensity,
        0.2,
        1.6,
        DEFAULT_CINEMATIC_SETTINGS.bgMovementIntensity
      ),
      animationId,
      defaultAnimationId,
      lyricsPresentation: VALID_PRESENTATIONS.has(parsed?.lyricsPresentation)
        ? parsed.lyricsPresentation
        : DEFAULT_CINEMATIC_SETTINGS.lyricsPresentation,
      lyricsPosition: VALID_POSITIONS.has(parsed?.lyricsPosition)
        ? parsed.lyricsPosition
        : DEFAULT_CINEMATIC_SETTINGS.lyricsPosition,
      textSize: VALID_SIZES.has(parsed?.textSize)
        ? parsed.textSize
        : DEFAULT_CINEMATIC_SETTINGS.textSize,
      textWeight: VALID_WEIGHTS.has(parsed?.textWeight)
        ? parsed.textWeight
        : DEFAULT_CINEMATIC_SETTINGS.textWeight,
      colorBehavior: VALID_COLORS.has(parsed?.colorBehavior)
        ? parsed.colorBehavior
        : DEFAULT_CINEMATIC_SETTINGS.colorBehavior,
      animationSpeed: clampNum(
        parsed?.animationSpeed,
        0.6,
        1.6,
        DEFAULT_CINEMATIC_SETTINGS.animationSpeed
      ),
      animationIntensity: clampNum(
        parsed?.animationIntensity,
        0.25,
        1.5,
        DEFAULT_CINEMATIC_SETTINGS.animationIntensity
      ),
      showPlaybackBar:
        typeof parsed?.showPlaybackBar === 'boolean'
          ? parsed.showPlaybackBar
          : DEFAULT_CINEMATIC_SETTINGS.showPlaybackBar,
      playbackBarStyle: VALID_BAR_STYLES.has(parsed?.playbackBarStyle)
        ? parsed.playbackBarStyle
        : DEFAULT_CINEMATIC_SETTINGS.playbackBarStyle,
      rememberLastScene,
      rememberLastAnimation,
    };
  } catch {
    return { ...DEFAULT_CINEMATIC_SETTINGS };
  }
}

export function saveCinematicSettings(next: CinematicSettings): void {
  try {
    localStorage.setItem(CINEMATIC_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetCinematicSettings(): CinematicSettings {
  const fresh = { ...DEFAULT_CINEMATIC_SETTINGS };
  saveCinematicSettings(fresh);
  return fresh;
}
