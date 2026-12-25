import { LyricsSyncMode } from '../../types/music';

export type LyricsPresentationMode = 'standard' | 'linelyr';

export type LineLyrVariant = 'panel' | 'flowing' | 'cinematic';

export interface LineLyrPoint {
  /** Horizontal stage coordinate as percentage (0..100). */
  x: number;
  /** Vertical stage coordinate as percentage (0..100). */
  y: number;
}

export type LineLyrNodeEmphasis = 'active' | 'recent' | 'upcoming' | 'past';
export type LineLyrNodeLifecycle = 'entering' | 'active' | 'settled' | 'exiting';
export type LineLyrAnchorSide = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';

/**
 * Timed lyric unit used inside the constellation graph.
 * Produced either from authentic word timestamps or honest line-level segments.
 */
export interface LineLyrToken {
  id: string;
  clusterId: number;
  lineIndex: number;
  wordIndex: number;
  text: string;
  startTime: number;
  endTime: number;
  hasAuthenticWordTiming: boolean;
  isLineStart: boolean;
  isBreak?: boolean;
}

/**
 * Positioned text + connection dot node derived deterministically for a visible cluster window.
 */
export interface LineLyrWordNode {
  id: string;
  tokenIndex: number;
  clusterId: number;
  lineIndex: number;
  text: string;
  startTime: number;
  endTime: number;
  /** Position of the word's text anchor in stage percentage coordinates (0..100). */
  textPosition: LineLyrPoint;
  /** Position of the circular connection vertex dot (connected by lines). */
  vertexPosition: LineLyrPoint;
  anchorSide: LineLyrAnchorSide;
  emphasis: LineLyrNodeEmphasis;
  lifecycle: LineLyrNodeLifecycle;
  /** 0..1 entrance progress of this word node. */
  revealProgress: number;
  opacity: number;
  scale: number;
  fontSizePx: number;
  fontWeight: 500 | 600 | 700 | 800;
  blurPx: number;
  zIndex: number;
  dotRadiusPx: number;
  dotOpacity: number;
  showReticle: boolean;
}

/**
 * Geometric connecting vector drawn smoothly between two visible vertex positions.
 */
export interface LineLyrEdge {
  id: string;
  clusterId: number;
  fromNodeId: string;
  toNodeId: string;
  from: LineLyrPoint;
  to: LineLyrPoint;
  /** 0..1 animated draw completion along the vector. */
  drawProgress: number;
  opacity: number;
  strokeWidth: number;
  state: 'drawing' | 'connected' | 'fading';
}

export interface LineLyrSceneSnapshot {
  syncMode: LyricsSyncMode;
  hasTimestamps: boolean;
  currentTime: number;
  clusterId: number;
  activeNodeId: string | null;
  activeLineIndex: number;
  nodes: LineLyrWordNode[];
  edges: LineLyrEdge[];
}

export interface LineLyrSettings {
  borderGlow: boolean;
  lineOpacity: number; // 0.25 .. 0.9
  motionIntensity: number; // 0.4 .. 1.4
  nodeDensity: 'compact' | 'balanced';
}

export const DEFAULT_LINELYR_SETTINGS: LineLyrSettings = {
  borderGlow: false,
  lineOpacity: 0.62,
  motionIntensity: 1.0,
  nodeDensity: 'balanced',
};
