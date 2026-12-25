export type CinematicSceneId =
  | 'blue-night-landscape'
  | 'infinite-keyboard'
  | 'atmospheric-horizon'
  | 'midnight-mountains'
  | 'abstract-depth'
  | 'cosmic-perspective'
  | 'dark-architecture'
  | 'monochrome-cinema';

export type CinematicAnimationId =
  | 'cinematic-focus'
  | 'depth-flow'
  | 'smooth-rise'
  | 'focus-transition'
  | 'scale-fade'
  | 'directional-flow'
  | 'kinetic-emphasis'
  | 'minimal-cinematic';

export type CinematicLyricsPosition =
  | 'center'
  | 'upper-center'
  | 'lower-center'
  | 'left-center'
  | 'right-center';

export type CinematicTextSize = 'compact' | 'balanced' | 'large' | 'hero';

export type CinematicTextWeight = 'semibold' | 'bold' | 'extrabold' | 'black';

export type CinematicColorBehavior = 'auto-contrast' | 'crisp-white' | 'ice-blue' | 'album-tinted';

export type CinematicBarStyle = 'glass-pill' | 'minimal-capsule';

export type CinematicLyricsPresentation = 'kinetic' | 'linelyr';

export interface CinematicSettings {
  sceneId: CinematicSceneId;
  defaultSceneId: CinematicSceneId;
  bgMovementIntensity: number; // 0.2 .. 1.6
  animationId: CinematicAnimationId;
  defaultAnimationId: CinematicAnimationId;
  lyricsPresentation?: CinematicLyricsPresentation;
  lyricsPosition: CinematicLyricsPosition;
  textSize: CinematicTextSize;
  textWeight: CinematicTextWeight;
  colorBehavior: CinematicColorBehavior;
  animationSpeed: number; // 0.6 .. 1.6
  animationIntensity: number; // 0.25 .. 1.5
  showPlaybackBar: boolean;
  playbackBarStyle: CinematicBarStyle;
  rememberLastScene: boolean;
  rememberLastAnimation: boolean;
}

export const DEFAULT_CINEMATIC_SETTINGS: CinematicSettings = {
  sceneId: 'blue-night-landscape',
  defaultSceneId: 'blue-night-landscape',
  bgMovementIntensity: 1.0,
  animationId: 'cinematic-focus',
  defaultAnimationId: 'cinematic-focus',
  lyricsPresentation: 'kinetic',
  lyricsPosition: 'center',
  textSize: 'large',
  textWeight: 'extrabold',
  colorBehavior: 'auto-contrast',
  animationSpeed: 1.0,
  animationIntensity: 1.0,
  showPlaybackBar: true,
  playbackBarStyle: 'glass-pill',
  rememberLastScene: true,
  rememberLastAnimation: true,
};
