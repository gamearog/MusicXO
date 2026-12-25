import { LyricLine, LyricsSyncMode } from '../../../types/music';
import {
  CinematicAnimationId,
  CinematicLyricsPosition,
} from '../types';

export type WordDepthRole =
  | 'foreground'
  | 'midground-left'
  | 'midground-right'
  | 'background-far'
  | 'exiting';

export type CompositionArchetypeId =
  | 'bilateral-wings'      // Hero center, prev behind-left, next behind-right, +2 far upper-center (e.g., "my / lifetime / ...")
  | 'skyline-right-trail'  // Hero center-low, next behind-right ("AND"), +2 back-left, +3 far horizon
  | 'diagonal-ascent'      // Sweeping diagonal cascade from upper-left back to center-right Hero
  | 'canyon-echo';         // Wide theatrical depth split flanking central horizon peak/track

export interface SpatialWobbleSpec {
  ampXpx: number;
  ampYpx: number;
  ampRotDeg: number;
  freqX: number;
  freqY: number;
  phaseOffset: number;
}

export interface SpatialWordNode {
  /** Persistent key tied to real song token position so DOM elements transition smoothly across depth roles */
  key: string;
  text: string;
  time: number;
  endTime: number;
  role: WordDepthRole;
  /** Depth plane: 0 = foreground, 1 = midground, 2 = background, -1 = exiting */
  depthTier: -1 | 0 | 1 | 2;
  /** Spatial offset from composition origin in viewport % (vw) */
  offsetXvw: number;
  /** Spatial offset from composition origin in viewport % (vh) */
  offsetYvh: number;
  /** 3D perspective Z offset in px (positive approaches viewer, negative recedes) */
  depthZpx: number;
  /** Optical font scale multiplier relative to foreground hero (foreground = 1.0) */
  scale: number;
  opacity: number;
  blurPx: number;
  rotateDeg: number;
  /** Lower z-index for distant layers, highest for foreground hero */
  zIndex: number;
  /** Continuous understated per-layer floating wobble parameters */
  wobble: SpatialWobbleSpec;
  clickable: boolean;
}

export interface SpatialCompositionInput {
  lyrics: LyricLine[];
  activeLineIdx: number;
  activeWordIdx: number;
  syncMode: LyricsSyncMode;
  trackId: string;
  animationId: CinematicAnimationId;
  position: CinematicLyricsPosition;
  intensity: number;
}

export interface DisplayWordItem {
  key: string;
  text: string;
  time: number;
  endTime: number;
  lineIdx: number;
  rawStartIdx: number;
  rawEndIdx: number;
}

export interface SpatialCompositionResult {
  archetype: CompositionArchetypeId;
  nodes: SpatialWordNode[];
  activeNodeKey: string | null;
  activeSpanSec: { start: number; end: number } | null;
}

export type ResolveSpatialCompositionFn = (
  input: SpatialCompositionInput
) => SpatialCompositionResult;
