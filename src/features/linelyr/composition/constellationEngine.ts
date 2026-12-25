import { LyricsSyncMode } from '../../../types/music';
import { findActiveTokenIndex } from '../timing/timingAdapter';
import {
  LineLyrAnchorSide,
  LineLyrEdge,
  LineLyrNodeEmphasis,
  LineLyrNodeLifecycle,
  LineLyrPoint,
  LineLyrSceneSnapshot,
  LineLyrSettings,
  LineLyrToken,
  LineLyrVariant,
  LineLyrWordNode,
} from '../types';

interface MotifTemplate {
  points: LineLyrPoint[]; // normalized 0..1 coordinates
  anchors: LineLyrAnchorSide[];
}

interface StageBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface TextBoxSize {
  width: number;
  height: number;
}

interface PlacedClusterNode {
  token: LineLyrToken;
  tokenIndex: number;
  vertexPx: { x: number; y: number };
  textCenterPx: { x: number; y: number };
  anchorSide: LineLyrAnchorSide;
  box: TextBoxSize;
}

const EXIT_OVERLAP_WINDOW_SEC = 0.55;
const BREAK_REAPPEAR_GAP_SEC = 1.2;
const INTRO_PRIME_WINDOW_SEC = 0.36;

/**
 * 8 hand-crafted organic asymmetric constellation templates (0..1 normalized space),
 * derived from reference frames `z_004`–`z_066` (varied zigzags, diagonal arcs, sharp reversals).
 */
const CONSTELLATION_MOTIFS: MotifTemplate[] = [
  // Motif 0: Lower Sweep -> Crisp Up-Left / Up-Right Zig (inspired by z_050..z_062)
  {
    points: [
      { x: 0.12, y: 0.30 },
      { x: 0.34, y: 0.64 },
      { x: 0.62, y: 0.60 },
      { x: 0.85, y: 0.46 },
      { x: 0.68, y: 0.22 },
      { x: 0.90, y: 0.14 },
    ],
    anchors: ['top-left', 'center', 'center', 'center', 'top-left', 'bottom-right'],
  },
  // Motif 1: Asymmetric Diamond Arc (inspired by z_007..z_015)
  {
    points: [
      { x: 0.32, y: 0.16 },
      { x: 0.14, y: 0.48 },
      { x: 0.50, y: 0.72 },
      { x: 0.86, y: 0.46 },
      { x: 0.60, y: 0.20 },
      { x: 0.88, y: 0.16 },
    ],
    anchors: ['top-left', 'bottom-left', 'center', 'bottom-right', 'top-left', 'top-right'],
  },
  // Motif 2: Upper-Right Cascade -> Left Focal Pivot (inspired by z_025..z_037)
  {
    points: [
      { x: 0.84, y: 0.22 },
      { x: 0.52, y: 0.14 },
      { x: 0.64, y: 0.52 },
      { x: 0.22, y: 0.34 },
      { x: 0.18, y: 0.74 },
      { x: 0.56, y: 0.80 },
    ],
    anchors: ['bottom-right', 'top-left', 'bottom-right', 'bottom-left', 'bottom-left', 'bottom-right'],
  },
  // Motif 3: Rising Constellation Hook
  {
    points: [
      { x: 0.14, y: 0.76 },
      { x: 0.36, y: 0.44 },
      { x: 0.58, y: 0.64 },
      { x: 0.84, y: 0.28 },
      { x: 0.52, y: 0.16 },
      { x: 0.22, y: 0.24 },
    ],
    anchors: ['bottom-left', 'top-left', 'bottom-right', 'top-right', 'center', 'top-left'],
  },
  // Motif 4: Diagonal Crown
  {
    points: [
      { x: 0.14, y: 0.54 },
      { x: 0.32, y: 0.18 },
      { x: 0.52, y: 0.48 },
      { x: 0.76, y: 0.74 },
      { x: 0.88, y: 0.36 },
      { x: 0.64, y: 0.14 },
    ],
    anchors: ['bottom-left', 'top-left', 'center', 'bottom-right', 'top-right', 'top-left'],
  },
  // Motif 5: Crescent Pendulum
  {
    points: [
      { x: 0.54, y: 0.16 },
      { x: 0.18, y: 0.28 },
      { x: 0.26, y: 0.68 },
      { x: 0.58, y: 0.50 },
      { x: 0.84, y: 0.74 },
      { x: 0.86, y: 0.30 },
    ],
    anchors: ['top-right', 'top-left', 'bottom-left', 'center', 'bottom-right', 'top-right'],
  },
  // Motif 6: Asymmetric S-Curve
  {
    points: [
      { x: 0.78, y: 0.18 },
      { x: 0.48, y: 0.38 },
      { x: 0.14, y: 0.30 },
      { x: 0.32, y: 0.72 },
      { x: 0.66, y: 0.58 },
      { x: 0.86, y: 0.78 },
    ],
    anchors: ['top-right', 'top-right', 'top-left', 'bottom-left', 'center', 'bottom-right'],
  },
  // Motif 7: Starlight Pivot
  {
    points: [
      { x: 0.80, y: 0.72 },
      { x: 0.62, y: 0.38 },
      { x: 0.38, y: 0.70 },
      { x: 0.14, y: 0.42 },
      { x: 0.42, y: 0.16 },
      { x: 0.82, y: 0.22 },
    ],
    anchors: ['bottom-right', 'top-right', 'bottom-left', 'top-left', 'top-left', 'top-right'],
  },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function clamp01(val: number): number {
  return clamp(val, 0, 1);
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function hashSeed(n: number): number {
  let x = (n + 1) * 0x9e3779b1;
  x = ((x >>> 16) ^ x) * 0x45d9f3b;
  x = ((x >>> 16) ^ x) * 0x45d9f3b;
  x = (x >>> 16) ^ x;
  return (x >>> 0) / 0xffffffff;
}

function getVariantSafeBounds(variant: LineLyrVariant): StageBounds {
  switch (variant) {
    case 'panel':
      return { minX: 18, maxX: 82, minY: 16, maxY: 84 };
    case 'flowing':
      return { minX: 15, maxX: 85, minY: 16, maxY: 84 };
    case 'cinematic':
    default:
      return { minX: 14, maxX: 86, minY: 15, maxY: 84 };
  }
}

function getBaseActiveFontSize(
  variant: LineLyrVariant,
  stageWidth: number,
  stageHeight: number
): number {
  const ref = Math.min(stageWidth, stageHeight * 1.45);
  if (variant === 'panel') {
    return clamp(21 + (stageWidth - 320) * 0.032, 22, 28);
  }
  if (variant === 'flowing') {
    return clamp(31 + (ref - 420) * 0.035, 34, 46);
  }
  return clamp(39 + (ref - 480) * 0.038, 42, 56);
}

function computeAdaptiveFontSize(
  text: string,
  baseActiveSize: number,
  emphasis: LineLyrNodeEmphasis,
  hasAuthenticWordTiming: boolean,
  variant: LineLyrVariant,
  stageWidth: number
): number {
  let activeAdjusted = baseActiveSize;
  const charCount = text.length;

  // Scale down very long phrases (typical in line-only mode) so they remain crisp & unclipped
  if (!hasAuthenticWordTiming || charCount > 14) {
    const maxLineRatio = variant === 'panel' ? 0.66 : 0.56;
    const targetPxWidth = stageWidth * maxLineRatio;
    const estAtBase = estimateSingleLineWidth(text, baseActiveSize, 700);
    if (estAtBase > targetPxWidth && estAtBase > 0) {
      const ratio = clamp(Math.sqrt(targetPxWidth / estAtBase), 0.54, 1);
      activeAdjusted = baseActiveSize * ratio;
    }
    const minReadable = variant === 'panel' ? 14 : variant === 'flowing' ? 18 : 22;
    activeAdjusted = Math.max(minReadable, activeAdjusted);
  }

  switch (emphasis) {
    case 'active':
      return Math.round(activeAdjusted * 10) / 10;
    case 'upcoming':
      return Math.round(activeAdjusted * 0.85 * 10) / 10;
    case 'recent':
      return Math.round(activeAdjusted * 0.80 * 10) / 10;
    case 'past':
    default:
      return Math.round(activeAdjusted * 0.70 * 10) / 10;
  }
}

function estimateSingleLineWidth(
  text: string,
  fontSizePx: number,
  fontWeight: number
): number {
  let advanceSum = 0;
  const weightFactor = fontWeight >= 700 ? 1.04 : 0.98;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 32) {
      advanceSum += 0.28;
    } else if (code >= 0x4e00 && code <= 0x9fff) {
      // CJK
      advanceSum += 0.92;
    } else if (code >= 0x0900 && code <= 0x097f) {
      // Devanagari
      advanceSum += 0.64;
    } else if ('ilI1|.,!;\'’:`'.includes(text[i])) {
      advanceSum += 0.30;
    } else if ('mwMW@#%&'.includes(text[i])) {
      advanceSum += 0.82;
    } else if (code >= 65 && code <= 90) {
      advanceSum += 0.66;
    } else {
      advanceSum += 0.54;
    }
  }
  return Math.max(fontSizePx * 0.9, advanceSum * fontSizePx * weightFactor + 10);
}

/**
 * Estimates bounding pixel box of a word or wrapped phrase for overlap avoidance.
 */
function measureEstimatedTextBox(
  text: string,
  fontSizePx: number,
  fontWeight: number,
  stageWidth: number,
  variant: LineLyrVariant
): TextBoxSize {
  const singleWidth = estimateSingleLineWidth(text, fontSizePx, fontWeight);
  const maxAllowedWidth = Math.max(
    110,
    stageWidth * (variant === 'panel' ? 0.68 : 0.52)
  );
  if (singleWidth <= maxAllowedWidth) {
    return {
      width: singleWidth,
      height: fontSizePx * 1.24,
    };
  }
  const lineCount = Math.min(3, Math.ceil(singleWidth / maxAllowedWidth));
  return {
    width: maxAllowedWidth,
    height: fontSizePx * 1.24 * lineCount,
  };
}

function mirrorAnchor(
  anchor: LineLyrAnchorSide,
  flipX: boolean,
  flipY: boolean
): LineLyrAnchorSide {
  if (anchor === 'center') return 'center';
  let top = anchor.startsWith('top');
  let left = anchor.endsWith('left');
  if (flipY) top = !top;
  if (flipX) left = !left;
  return `${top ? 'top' : 'bottom'}-${left ? 'left' : 'right'}` as LineLyrAnchorSide;
}

function computeAnchorOffsetPx(
  anchor: LineLyrAnchorSide,
  box: TextBoxSize,
  dotClearanceY: number,
  preferBelowCenter: boolean
): { dx: number; dy: number } {
  const verticalDist = box.height * 0.5 + dotClearanceY;
  const horizontalDist = Math.min(box.width * 0.44, 28) + 8;

  switch (anchor) {
    case 'top-left':
      return { dx: -horizontalDist, dy: -verticalDist };
    case 'top-right':
      return { dx: horizontalDist, dy: -verticalDist };
    case 'bottom-left':
      return { dx: -horizontalDist, dy: verticalDist };
    case 'bottom-right':
      return { dx: horizontalDist, dy: verticalDist };
    case 'center':
    default:
      return { dx: 0, dy: preferBelowCenter ? verticalDist : -verticalDist };
  }
}

function boxesOverlap(
  aPos: { x: number; y: number },
  aBox: TextBoxSize,
  bPos: { x: number; y: number },
  bBox: TextBoxSize,
  gapX: number,
  gapY: number
): boolean {
  const dx = Math.abs(aPos.x - bPos.x);
  const dy = Math.abs(aPos.y - bPos.y);
  const minDx = (aBox.width + bBox.width) * 0.5 + gapX;
  const minDy = (aBox.height + bBox.height) * 0.5 + gapY;
  return dx < minDx && dy < minDy;
}

function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { dist: number; nx: number; ny: number } {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-4) {
    const dx = px - ax;
    const dy = py - ay;
    const d = Math.hypot(dx, dy);
    return d > 1e-4 ? { dist: d, nx: dx / d, ny: dy / d } : { dist: 0, nx: 0, ny: -1 };
  }
  const t = clamp01(((px - ax) * vx + (py - ay) * vy) / lenSq);
  const projX = ax + t * vx;
  const projY = ay + t * vy;
  const dx = px - projX;
  const dy = py - projY;
  const dist = Math.hypot(dx, dy);
  return dist > 1e-4
    ? { dist, nx: dx / dist, ny: dy / dist }
    : { dist: 0, nx: -vy / Math.sqrt(lenSq), ny: vx / Math.sqrt(lenSq) };
}

function flipAnchorVertically(anchor: LineLyrAnchorSide): LineLyrAnchorSide {
  switch (anchor) {
    case 'top-left':
      return 'bottom-left';
    case 'top-right':
      return 'bottom-right';
    case 'bottom-left':
      return 'top-left';
    case 'bottom-right':
      return 'top-right';
    default:
      return 'center';
  }
}

function generateClusterVertices(
  clusterId: number,
  count: number,
  bounds: StageBounds
): { pointsPct: LineLyrPoint[]; anchors: LineLyrAnchorSide[] } {
  if (count <= 0) return { pointsPct: [], anchors: [] };

  if (count === 1) {
    const jx = (hashSeed(clusterId * 31 + 1) - 0.5) * 18;
    const jy = (hashSeed(clusterId * 31 + 2) - 0.5) * 12;
    return {
      pointsPct: [
        {
          x: clamp(50 + jx, bounds.minX + 8, bounds.maxX - 8),
          y: clamp(46 + jy, bounds.minY + 8, bounds.maxY - 8),
        },
      ],
      anchors: ['center'],
    };
  }

  const motifIndex = Math.abs(clusterId) % CONSTELLATION_MOTIFS.length;
  const motif = CONSTELLATION_MOTIFS[motifIndex];
  const flipX = Math.abs(clusterId) % 16 >= 8;
  const flipY = Math.abs(clusterId) % 24 >= 12;

  const sliced = motif.points.slice(0, Math.min(count, motif.points.length));
  const slicedAnchors = motif.anchors.slice(0, sliced.length);

  // If motif has fewer points than needed (only if count > 6 ever happens), extend cleanly
  while (sliced.length < count) {
    const last = sliced[sliced.length - 1];
    sliced.push({
      x: clamp(last.x > 0.5 ? last.x - 0.28 : last.x + 0.28, 0.12, 0.88),
      y: clamp(last.y > 0.5 ? last.y - 0.22 : last.y + 0.22, 0.14, 0.86),
    });
    slicedAnchors.push('center');
  }

  // Re-center short slices (2..4 nodes) mildly so small clusters stay balanced across the stage
  let minNx = Infinity;
  let maxNx = -Infinity;
  let minNy = Infinity;
  let maxNy = -Infinity;
  for (const p of sliced) {
    const px = flipX ? 1 - p.x : p.x;
    const py = flipY ? 1 - p.y : p.y;
    if (px < minNx) minNx = px;
    if (px > maxNx) maxNx = px;
    if (py < minNy) minNy = py;
    if (py > maxNy) maxNy = py;
  }

  const spanX = Math.max(0.25, maxNx - minNx);
  const spanY = Math.max(0.22, maxNy - minNy);
  const centerBlend = count <= 4 ? 0.55 : 0.25;

  const pointsPct: LineLyrPoint[] = [];
  const anchors: LineLyrAnchorSide[] = [];

  for (let i = 0; i < sliced.length; i += 1) {
    const rawX = flipX ? 1 - sliced[i].x : sliced[i].x;
    const rawY = flipY ? 1 - sliced[i].y : sliced[i].y;

    const recenteredX = 0.14 + ((rawX - minNx) / spanX) * 0.72;
    const recenteredY = 0.16 + ((rawY - minNy) / spanY) * 0.68;

    const blendedX = rawX * (1 - centerBlend) + recenteredX * centerBlend;
    const blendedY = rawY * (1 - centerBlend) + recenteredY * centerBlend;

    const jitterX = (hashSeed(clusterId * 97 + i * 13 + 3) - 0.5) * 0.045;
    const jitterY = (hashSeed(clusterId * 97 + i * 13 + 7) - 0.5) * 0.045;

    const normX = clamp(blendedX + jitterX, 0, 1);
    const normY = clamp(blendedY + jitterY, 0, 1);

    pointsPct.push({
      x: bounds.minX + normX * (bounds.maxX - bounds.minX),
      y: bounds.minY + normY * (bounds.maxY - bounds.minY),
    });

    anchors.push(mirrorAnchor(slicedAnchors[i], flipX, flipY));
  }

  return { pointsPct, anchors };
}

/**
 * Deterministic pixel-space layout + anti-overlap relaxation for a full cluster.
 * Uses conservative peak text sizes so settled nodes never jump when subsequent words activate.
 */
function layoutClusterInPixels(
  clusterEntries: Array<{ token: LineLyrToken; tokenIndex: number }>,
  clusterId: number,
  variant: LineLyrVariant,
  syncMode: LyricsSyncMode,
  stageWidth: number,
  stageHeight: number
): PlacedClusterNode[] {
  const count = clusterEntries.length;
  const bounds = getVariantSafeBounds(variant);
  const { pointsPct, anchors } = generateClusterVertices(clusterId, count, bounds);
  const baseActiveFontSize = getBaseActiveFontSize(variant, stageWidth, stageHeight);

  const stagePadX = variant === 'panel' ? 16 : 28;
  const stagePadY = variant === 'panel' ? 16 : 24;

  const placed: PlacedClusterNode[] = clusterEntries.map((item, i) => {
    const vx = (pointsPct[i].x / 100) * stageWidth;
    const vy = (pointsPct[i].y / 100) * stageHeight;

    const peakFontSize = computeAdaptiveFontSize(
      item.token.text,
      baseActiveFontSize,
      'active',
      item.token.hasAuthenticWordTiming && syncMode === 'word',
      variant,
      stageWidth
    );
    const box = measureEstimatedTextBox(
      item.token.text,
      peakFontSize,
      700,
      stageWidth,
      variant
    );

    let anchor = anchors[i];
    // Keep wide labels near horizontal boundaries pulled inward
    if (pointsPct[i].x < 28 && anchor.endsWith('left')) {
      anchor = anchor.replace('left', 'right') as LineLyrAnchorSide;
    } else if (pointsPct[i].x > 72 && anchor.endsWith('right')) {
      anchor = anchor.replace('right', 'left') as LineLyrAnchorSide;
    }

    const preferBelow = pointsPct[i].y < 28;
    if (pointsPct[i].y < 22 && anchor.startsWith('top')) {
      anchor = flipAnchorVertically(anchor);
    } else if (pointsPct[i].y > 78 && anchor.startsWith('bottom')) {
      anchor = flipAnchorVertically(anchor);
    }

    const offset = computeAnchorOffsetPx(anchor, box, 14, preferBelow);

    const minCx = stagePadX + box.width * 0.5;
    const maxCx = Math.max(minCx, stageWidth - stagePadX - box.width * 0.5);
    const minCy = stagePadY + box.height * 0.5;
    const maxCy = Math.max(minCy, stageHeight - stagePadY - box.height * 0.5);

    return {
      token: item.token,
      tokenIndex: item.tokenIndex,
      vertexPx: { x: vx, y: vy },
      textCenterPx: {
        x: clamp(vx + offset.dx, minCx, maxCx),
        y: clamp(vy + offset.dy, minCy, maxCy),
      },
      anchorSide: anchor,
      box,
    };
  });

  // Iterative anti-overlap relaxation (text-vs-text, text-vs-adjacent-dot, text-vs-non-incident-edge)
  const dotClearance = 21;
  const edgeClearance = 13;
  const boxGapX = variant === 'panel' ? 12 : 18;
  const boxGapY = variant === 'panel' ? 10 : 14;

  for (let pass = 0; pass < 6; pass += 1) {
    // 1. Text box vs text box separation
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i];
        const b = placed[j];
        if (!boxesOverlap(a.textCenterPx, a.box, b.textCenterPx, b.box, boxGapX, boxGapY)) {
          continue;
        }

        const dx = b.textCenterPx.x - a.textCenterPx.x;
        const dy = b.textCenterPx.y - a.textCenterPx.y;
        const overlapX = (a.box.width + b.box.width) * 0.5 + boxGapX - Math.abs(dx);
        const overlapY = (a.box.height + b.box.height) * 0.5 + boxGapY - Math.abs(dy);

        if (overlapY <= overlapX * 1.15) {
          const signY = dy >= 0 ? 1 : -1;
          const push = overlapY * 0.54;
          a.textCenterPx.y -= signY * push;
          b.textCenterPx.y += signY * push;
          a.vertexPx.y -= signY * push * 0.35;
          b.vertexPx.y += signY * push * 0.35;
        } else {
          const signX = dx >= 0 ? 1 : -1;
          const push = overlapX * 0.54;
          a.textCenterPx.x -= signX * push;
          b.textCenterPx.x += signX * push;
          a.vertexPx.x -= signX * push * 0.35;
          b.vertexPx.x += signX * push * 0.35;
        }
      }
    }

    // 2. Keep text boxes clear of ALL vertex dots (own dot >= box.h/2+10, other dots >= 21px)
    for (let i = 0; i < placed.length; i += 1) {
      const node = placed[i];
      for (let k = 0; k < placed.length; k += 1) {
        const v = placed[k].vertexPx;
        const dx = node.textCenterPx.x - v.x;
        const dy = node.textCenterPx.y - v.y;
        const halfW = node.box.width * 0.5;
        const halfH = node.box.height * 0.5;
        const clearance = i === k ? 10 : dotClearance;

        if (Math.abs(dx) < halfW + clearance && Math.abs(dy) < halfH + clearance) {
          const signY = dy >= 0 ? 1 : -1;
          const neededY = halfH + clearance - Math.abs(dy);
          node.textCenterPx.y += signY * neededY * 0.72;
        }
      }
    }

    // 3. Keep text boxes clear of non-incident line segments
    for (let i = 0; i < placed.length; i += 1) {
      const node = placed[i];
      const safeRadius = node.box.height * 0.5 + edgeClearance;
      for (let e = 0; e < placed.length - 1; e += 1) {
        if (e === i || e + 1 === i) continue;
        const a = placed[e].vertexPx;
        const b = placed[e + 1].vertexPx;
        const { dist, nx, ny } = pointToSegmentDistance(
          node.textCenterPx.x,
          node.textCenterPx.y,
          a.x,
          a.y,
          b.x,
          b.y
        );
        if (dist < safeRadius) {
          const push = (safeRadius - dist) * 0.6;
          node.textCenterPx.x += nx * push;
          node.textCenterPx.y += ny * push;
        }
      }
    }

    // 4. Clamp vertices inside variant safe box and text boxes inside stage padding
    const vMinX = (bounds.minX / 100) * stageWidth;
    const vMaxX = (bounds.maxX / 100) * stageWidth;
    const vMinY = (bounds.minY / 100) * stageHeight;
    const vMaxY = (bounds.maxY / 100) * stageHeight;

    for (let i = 0; i < placed.length; i += 1) {
      const node = placed[i];
      node.vertexPx.x = clamp(node.vertexPx.x, vMinX, vMaxX);
      node.vertexPx.y = clamp(node.vertexPx.y, vMinY, vMaxY);

      const minCx = stagePadX + node.box.width * 0.5;
      const maxCx = Math.max(minCx, stageWidth - stagePadX - node.box.width * 0.5);
      const minCy = stagePadY + node.box.height * 0.5;
      const maxCy = Math.max(minCy, stageHeight - stagePadY - node.box.height * 0.5);

      node.textCenterPx.x = clamp(node.textCenterPx.x, minCx, maxCx);
      node.textCenterPx.y = clamp(node.textCenterPx.y, minCy, maxCy);

      // Update anchorSide label consistently with final relative position
      const relX = node.textCenterPx.x - node.vertexPx.x;
      const relY = node.textCenterPx.y - node.vertexPx.y;
      if (Math.abs(relX) < 12) {
        node.anchorSide = 'center';
      } else {
        const vert = relY <= 0 ? 'top' : 'bottom';
        const horiz = relX < 0 ? 'left' : 'right';
        node.anchorSide = `${vert}-${horiz}` as LineLyrAnchorSide;
      }
    }
  }

  return placed;
}

function collectClusterEntries(
  tokens: LineLyrToken[],
  targetClusterId: number
): Array<{ token: LineLyrToken; tokenIndex: number }> {
  const entries: Array<{ token: LineLyrToken; tokenIndex: number }> = [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].clusterId === targetClusterId) {
      entries.push({ token: tokens[i], tokenIndex: i });
    } else if (entries.length > 0) {
      break;
    }
  }
  return entries;
}

function computeEdgeDrawWindow(
  fromTok: LineLyrToken,
  toTok: LineLyrToken,
  currentTime: number,
  prefersReducedMotion: boolean
): number {
  if (prefersReducedMotion) {
    return currentTime >= toTok.startTime - 0.08 ? 1 : 0;
  }
  const gap = Math.max(0.08, toTok.startTime - fromTok.startTime);
  const leadWindow = Math.min(0.48, Math.max(0.18, gap * 0.72));
  const edgeStart = Math.max(
    fromTok.startTime + Math.min(0.10, gap * 0.22),
    toTok.startTime - leadWindow
  );
  const edgeEnd = toTok.startTime + 0.04;
  const span = Math.max(0.08, edgeEnd - edgeStart);
  return easeOutCubic((currentTime - edgeStart) / span);
}

function computeMicroDriftPct(
  clusterId: number,
  nodeIndex: number,
  currentTime: number,
  settings: LineLyrSettings,
  prefersReducedMotion: boolean,
  isPaused: boolean
): { dxPct: number; dyPct: number } {
  if (prefersReducedMotion || isPaused || settings.motionIntensity <= 0) {
    return { dxPct: 0, dyPct: 0 };
  }
  const phase = clusterId * 1.37 + nodeIndex * 0.91;
  const amp = 0.42 * clamp(settings.motionIntensity, 0.4, 1.4);
  return {
    dxPct: Math.sin(currentTime * 0.85 + phase) * amp,
    dyPct: Math.cos(currentTime * 0.72 + phase * 1.3) * amp * 0.8,
  };
}

function buildPlacedNode(params: {
  placed: PlacedClusterNode;
  posInCluster: number;
  emphasis: LineLyrNodeEmphasis;
  lifecycle: LineLyrNodeLifecycle;
  revealProgress: number;
  opacity: number;
  scale: number;
  showReticle: boolean;
  blurPx: number;
  zIndex: number;
  dotRadiusPx: number;
  dotOpacity: number;
  variant: LineLyrVariant;
  syncMode: LyricsSyncMode;
  stageWidth: number;
  stageHeight: number;
  currentTime: number;
  settings: LineLyrSettings;
  prefersReducedMotion: boolean;
  isPaused: boolean;
}): LineLyrWordNode {
  const {
    placed,
    posInCluster,
    emphasis,
    lifecycle,
    revealProgress,
    opacity,
    scale,
    showReticle,
    blurPx,
    zIndex,
    dotRadiusPx,
    dotOpacity,
    variant,
    syncMode,
    stageWidth,
    stageHeight,
    currentTime,
    settings,
    prefersReducedMotion,
    isPaused,
  } = params;

  const baseActiveFontSize = getBaseActiveFontSize(variant, stageWidth, stageHeight);
  const fontSizePx = computeAdaptiveFontSize(
    placed.token.text,
    baseActiveFontSize,
    emphasis,
    placed.token.hasAuthenticWordTiming && syncMode === 'word',
    variant,
    stageWidth
  );

  const fontWeight: 500 | 600 | 700 | 800 =
    emphasis === 'active'
      ? placed.token.text.length <= 7 && placed.token.hasAuthenticWordTiming
        ? 800
        : 700
      : emphasis === 'recent' || emphasis === 'upcoming'
        ? 600
        : 500;

  const drift = computeMicroDriftPct(
    placed.token.clusterId,
    posInCluster,
    currentTime,
    settings,
    prefersReducedMotion,
    isPaused
  );

  const vxPct = clamp((placed.vertexPx.x / stageWidth) * 100 + drift.dxPct, 2, 98);
  const vyPct = clamp((placed.vertexPx.y / stageHeight) * 100 + drift.dyPct, 2, 98);
  const txPct = clamp((placed.textCenterPx.x / stageWidth) * 100 + drift.dxPct, 2, 98);
  const tyPct = clamp((placed.textCenterPx.y / stageHeight) * 100 + drift.dyPct, 2, 98);

  return {
    id: placed.token.id,
    tokenIndex: placed.tokenIndex,
    clusterId: placed.token.clusterId,
    lineIndex: placed.token.lineIndex,
    text: placed.token.text,
    startTime: placed.token.startTime,
    endTime: placed.token.endTime,
    textPosition: { x: txPct, y: tyPct },
    vertexPosition: { x: vxPct, y: vyPct },
    anchorSide: placed.anchorSide,
    emphasis,
    lifecycle,
    revealProgress: clamp01(revealProgress),
    opacity: clamp01(opacity),
    scale: clamp(scale, 0.9, 1.05),
    fontSizePx,
    fontWeight,
    blurPx: clamp(blurPx, 0, 1.2),
    zIndex,
    dotRadiusPx,
    dotOpacity: clamp01(dotOpacity),
    showReticle,
  };
}

/**
 * Computes a complete deterministic visual constellation snapshot for `currentTime`,
 * including organic spatial paths, anti-overlap bounds, edge draw progress, and hierarchy.
 */
export function buildLineLyrSceneSnapshot(params: {
  tokens: LineLyrToken[];
  syncMode: LyricsSyncMode;
  currentTime: number;
  variant: LineLyrVariant;
  stageWidth: number;
  stageHeight: number;
  settings: LineLyrSettings;
  prefersReducedMotion: boolean;
  isPaused: boolean;
}): LineLyrSceneSnapshot {
  const {
    tokens,
    syncMode,
    currentTime,
    variant,
    stageWidth,
    stageHeight,
    settings,
    prefersReducedMotion,
    isPaused,
  } = params;

  const safeTime = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
  const hasTimestamps =
    Array.isArray(tokens) &&
    tokens.length > 0 &&
    syncMode !== 'plain' &&
    syncMode !== 'none';

  if (!hasTimestamps) {
    return {
      syncMode,
      hasTimestamps: false,
      currentTime: safeTime,
      clusterId: -1,
      activeNodeId: null,
      activeLineIndex: -1,
      nodes: [],
      edges: [],
    };
  }

  const width =
    Number.isFinite(stageWidth) && stageWidth > 120
      ? stageWidth
      : variant === 'panel'
        ? 380
        : 960;
  const height =
    Number.isFinite(stageHeight) && stageHeight > 120
      ? stageHeight
      : variant === 'panel'
        ? 480
        : 620;

  const strokeWidth = variant === 'panel' ? 1.2 : variant === 'flowing' ? 1.35 : 1.5;
  const baseLineOpacity = clamp(settings.lineOpacity, 0.25, 0.9);
  const activeIndex = findActiveTokenIndex(tokens, safeTime);

  // Case 1: Intro, instrumental break, or outro (activeIndex === -1)
  if (activeIndex < 0) {
    let prevIdx = -1;
    let nextIdx = -1;
    for (let i = 0; i < tokens.length; i += 1) {
      if (tokens[i].startTime <= safeTime + 0.04) {
        prevIdx = i;
      } else {
        nextIdx = i;
        break;
      }
    }

    // Smooth fade-out of just-ended cluster
    if (prevIdx >= 0 && safeTime - tokens[prevIdx].endTime <= EXIT_OVERLAP_WINDOW_SEC + 0.1) {
      const prevClusterId = tokens[prevIdx].clusterId;
      const prevEntries = collectClusterEntries(tokens, prevClusterId);
      const placedPrev = layoutClusterInPixels(
        prevEntries,
        prevClusterId,
        variant,
        syncMode,
        width,
        height
      );
      const fadeT = clamp01(
        (safeTime - (tokens[prevIdx].endTime + 0.08)) / EXIT_OVERLAP_WINDOW_SEC
      );
      const exitAlpha = 1 - fadeT;

      if (exitAlpha > 0.02) {
        const nodes: LineLyrWordNode[] = placedPrev.map((p, idx) =>
          buildPlacedNode({
            placed: p,
            posInCluster: idx,
            emphasis: 'past',
            lifecycle: 'exiting',
            revealProgress: 1,
            opacity: 0.36 * exitAlpha,
            scale: 0.96,
            showReticle: false,
            blurPx: 0.85,
            zIndex: 12,
            dotRadiusPx: 2.3,
            dotOpacity: 0.42 * exitAlpha,
            variant,
            syncMode,
            stageWidth: width,
            stageHeight: height,
            currentTime: safeTime,
            settings,
            prefersReducedMotion,
            isPaused,
          })
        );

        const edges: LineLyrEdge[] = [];
        for (let i = 1; i < nodes.length; i += 1) {
          edges.push({
            id: `edge-${prevClusterId}-${i - 1}-${i}`,
            clusterId: prevClusterId,
            fromNodeId: nodes[i - 1].id,
            toNodeId: nodes[i].id,
            from: nodes[i - 1].vertexPosition,
            to: nodes[i].vertexPosition,
            drawProgress: 1,
            opacity: baseLineOpacity * 0.42 * exitAlpha,
            strokeWidth,
            state: 'fading',
          });
        }

        return {
          syncMode,
          hasTimestamps: true,
          currentTime: safeTime,
          clusterId: prevClusterId,
          activeNodeId: null,
          activeLineIndex: -1,
          nodes,
          edges,
        };
      }
    }

    // Gentle pre-entry prime right before first post-break or intro word arrives
    if (nextIdx >= 0 && tokens[nextIdx].startTime - safeTime <= INTRO_PRIME_WINDOW_SEC) {
      const nextClusterId = tokens[nextIdx].clusterId;
      const nextEntries = collectClusterEntries(tokens, nextClusterId);
      const placedNext = layoutClusterInPixels(
        nextEntries,
        nextClusterId,
        variant,
        syncMode,
        width,
        height
      );
      const primeProgress = prefersReducedMotion
        ? 0.55
        : easeOutCubic(
            1 - (tokens[nextIdx].startTime - safeTime) / INTRO_PRIME_WINDOW_SEC
          );

      const firstNode = buildPlacedNode({
        placed: placedNext[0],
        posInCluster: 0,
        emphasis: 'upcoming',
        lifecycle: 'entering',
        revealProgress: primeProgress,
        opacity: 0.55 * primeProgress,
        scale: prefersReducedMotion ? 1 : 0.94 + 0.04 * primeProgress,
        showReticle: true,
        blurPx: 0,
        zIndex: 30,
        dotRadiusPx: 3.2,
        dotOpacity: 0.85 * primeProgress,
        variant,
        syncMode,
        stageWidth: width,
        stageHeight: height,
        currentTime: safeTime,
        settings,
        prefersReducedMotion,
        isPaused,
      });

      return {
        syncMode,
        hasTimestamps: true,
        currentTime: safeTime,
        clusterId: nextClusterId,
        activeNodeId: null,
        activeLineIndex: -1,
        nodes: [firstNode],
        edges: [],
      };
    }

    return {
      syncMode,
      hasTimestamps: true,
      currentTime: safeTime,
      clusterId: -1,
      activeNodeId: null,
      activeLineIndex: -1,
      nodes: [],
      edges: [],
    };
  }

  // Case 2: Active token resolved
  const activeToken = tokens[activeIndex];
  const clusterId = activeToken.clusterId;
  const clusterEntries = collectClusterEntries(tokens, clusterId);
  const placedCluster = layoutClusterInPixels(
    clusterEntries,
    clusterId,
    variant,
    syncMode,
    width,
    height
  );

  const posInCluster = clusterEntries.findIndex(
    (entry) => entry.tokenIndex === activeIndex
  );
  const activeClusterPos = posInCluster >= 0 ? posInCluster : 0;

  const currentNodes: LineLyrWordNode[] = [];
  const currentEdges: LineLyrEdge[] = [];
  const maxVisiblePast = settings.nodeDensity === 'compact' ? 3 : 5;

  for (let i = 0; i < placedCluster.length; i += 1) {
    const p = placedCluster[i];

    if (i < activeClusterPos) {
      const stepsBack = activeClusterPos - i;
      if (stepsBack > maxVisiblePast) continue;

      const isRecent = stepsBack === 1;
      const emphasis: LineLyrNodeEmphasis = isRecent ? 'recent' : 'past';
      const fadeByDepth = isRecent ? 0.68 : Math.max(0.38, 0.50 - (stepsBack - 2) * 0.05);
      const blurByDepth = isRecent ? 0 : Math.min(0.95, 0.45 + (stepsBack - 2) * 0.18);

      currentNodes.push(
        buildPlacedNode({
          placed: p,
          posInCluster: i,
          emphasis,
          lifecycle: 'settled',
          revealProgress: 1,
          opacity: fadeByDepth,
          scale: isRecent ? 0.98 : 0.95,
          showReticle: false,
          blurPx: blurByDepth,
          zIndex: isRecent ? 26 : 16 - stepsBack,
          dotRadiusPx: isRecent ? 2.9 : 2.4,
          dotOpacity: isRecent ? 0.78 : 0.54,
          variant,
          syncMode,
          stageWidth: width,
          stageHeight: height,
          currentTime: safeTime,
          settings,
          prefersReducedMotion,
          isPaused,
        })
      );
    } else if (i === activeClusterPos) {
      const tokenSpan = Math.max(0.12, p.token.endTime - p.token.startTime);
      const enterDuration = Math.min(0.24, Math.max(0.12, tokenSpan * 0.45));
      const rawEnter = prefersReducedMotion
        ? 1
        : clamp01((safeTime - (p.token.startTime - 0.14)) / enterDuration);
      const reveal = easeOutCubic(rawEnter);
      const scaleVal = prefersReducedMotion ? 1 : 0.94 + 0.06 * reveal;

      currentNodes.push(
        buildPlacedNode({
          placed: p,
          posInCluster: i,
          emphasis: 'active',
          lifecycle: 'active',
          revealProgress: reveal,
          opacity: Math.max(0.86, reveal),
          scale: scaleVal,
          showReticle: true,
          blurPx: 0,
          zIndex: 40,
          dotRadiusPx: 3.8,
          dotOpacity: 1,
          variant,
          syncMode,
          stageWidth: width,
          stageHeight: height,
          currentTime: safeTime,
          settings,
          prefersReducedMotion,
          isPaused,
        })
      );
    } else if (i === activeClusterPos + 1) {
      const prevPlaced = placedCluster[i - 1];
      const drawProgress = computeEdgeDrawWindow(
        prevPlaced.token,
        p.token,
        safeTime,
        prefersReducedMotion
      );

      if (drawProgress > 0.02) {
        const nodeReveal =
          drawProgress >= 0.55 ? easeOutCubic((drawProgress - 0.55) / 0.45) : 0;
        const dotFade =
          drawProgress >= 0.40 ? clamp01((drawProgress - 0.40) / 0.35) : 0;

        currentNodes.push(
          buildPlacedNode({
            placed: p,
            posInCluster: i,
            emphasis: 'upcoming',
            lifecycle: 'entering',
            revealProgress: nodeReveal,
            opacity: 0.52 * nodeReveal,
            scale: prefersReducedMotion ? 1 : 0.93 + 0.05 * nodeReveal,
            showReticle: false,
            blurPx: 0,
            zIndex: 30,
            dotRadiusPx: 3.0,
            dotOpacity: 0.68 * dotFade,
            variant,
            syncMode,
            stageWidth: width,
            stageHeight: height,
            currentTime: safeTime,
            settings,
            prefersReducedMotion,
            isPaused,
          })
        );
      }
    }
  }

  // Build intra-cluster connecting edges between consecutive visible nodes
  for (let n = 1; n < currentNodes.length; n += 1) {
    const fromNode = currentNodes[n - 1];
    const toNode = currentNodes[n];
    const fromPlaced = placedCluster.find((c) => c.token.id === fromNode.id);
    const toPlaced = placedCluster.find((c) => c.token.id === toNode.id);
    if (!fromPlaced || !toPlaced) continue;

    const drawProgress =
      toNode.emphasis === 'upcoming' || toNode.emphasis === 'active'
        ? computeEdgeDrawWindow(
            fromPlaced.token,
            toPlaced.token,
            safeTime,
            prefersReducedMotion
          )
        : 1;

    if (drawProgress <= 0.01) continue;

    const isLeadEdge =
      toNode.emphasis === 'active' || toNode.emphasis === 'upcoming';
    const edgeOpacity = isLeadEdge
      ? Math.min(0.95, baseLineOpacity * 1.1)
      : toNode.emphasis === 'recent'
        ? baseLineOpacity * 0.78
        : baseLineOpacity * 0.46;

    currentEdges.push({
      id: `edge-${clusterId}-${fromNode.id}-${toNode.id}`,
      clusterId,
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      from: fromNode.vertexPosition,
      to: toNode.vertexPosition,
      drawProgress: clamp01(drawProgress),
      opacity: clamp01(edgeOpacity),
      strokeWidth,
      state: drawProgress < 0.995 ? 'drawing' : 'connected',
    });
  }

  // Optional brief exiting trail of the immediately preceding cluster (no overlap allowed)
  const exitingNodes: LineLyrWordNode[] = [];
  const exitingEdges: LineLyrEdge[] = [];
  const firstInCurrent = clusterEntries[0];
  if (firstInCurrent && firstInCurrent.tokenIndex > 0) {
    const prevClusterLast = tokens[firstInCurrent.tokenIndex - 1];
    const gapToCurr = firstInCurrent.token.startTime - prevClusterLast.endTime;
    const elapsedSinceClusterStart = safeTime - firstInCurrent.token.startTime;

    if (
      gapToCurr <= BREAK_REAPPEAR_GAP_SEC &&
      elapsedSinceClusterStart >= 0 &&
      elapsedSinceClusterStart <= EXIT_OVERLAP_WINDOW_SEC
    ) {
      const prevClusterId = prevClusterLast.clusterId;
      const prevEntries = collectClusterEntries(tokens, prevClusterId);
      const placedPrev = layoutClusterInPixels(
        prevEntries,
        prevClusterId,
        variant,
        syncMode,
        width,
        height
      );
      const exitFade = 1 - easeOutCubic(elapsedSinceClusterStart / EXIT_OVERLAP_WINDOW_SEC);

      if (exitFade > 0.04) {
        const survivingIds = new Set<string>();
        const activeBoxes = currentNodes.map((cn) => {
          const matchedPlaced = placedCluster.find((p) => p.token.id === cn.id);
          return {
            pos: {
              x: (cn.textPosition.x / 100) * width,
              y: (cn.textPosition.y / 100) * height,
            },
            vertex: {
              x: (cn.vertexPosition.x / 100) * width,
              y: (cn.vertexPosition.y / 100) * height,
            },
            box:
              matchedPlaced?.box ??
              measureEstimatedTextBox(cn.text, cn.fontSizePx, cn.fontWeight, width, variant),
          };
        });

        for (let i = 0; i < placedPrev.length; i += 1) {
          const pp = placedPrev[i];
          const collides = activeBoxes.some(
            (ab) =>
              boxesOverlap(pp.textCenterPx, pp.box, ab.pos, ab.box, 16, 12) ||
              (Math.abs(pp.textCenterPx.x - ab.vertex.x) < pp.box.width * 0.5 + 20 &&
                Math.abs(pp.textCenterPx.y - ab.vertex.y) < pp.box.height * 0.5 + 20)
          );
          if (collides) continue;

          survivingIds.add(pp.token.id);
          exitingNodes.push(
            buildPlacedNode({
              placed: pp,
              posInCluster: i,
              emphasis: 'past',
              lifecycle: 'exiting',
              revealProgress: 1,
              opacity: 0.30 * exitFade,
              scale: 0.95,
              showReticle: false,
              blurPx: 0.95,
              zIndex: 10,
              dotRadiusPx: 2.1,
              dotOpacity: 0.36 * exitFade,
              variant,
              syncMode,
              stageWidth: width,
              stageHeight: height,
              currentTime: safeTime,
              settings,
              prefersReducedMotion,
              isPaused,
            })
          );
        }

        for (let i = 1; i < exitingNodes.length; i += 1) {
          const prevNode = exitingNodes[i - 1];
          const currNode = exitingNodes[i];
          if (
            prevNode.tokenIndex + 1 === currNode.tokenIndex &&
            survivingIds.has(prevNode.id) &&
            survivingIds.has(currNode.id)
          ) {
            exitingEdges.push({
              id: `edge-exit-${prevClusterId}-${prevNode.id}-${currNode.id}`,
              clusterId: prevClusterId,
              fromNodeId: prevNode.id,
              toNodeId: currNode.id,
              from: prevNode.vertexPosition,
              to: currNode.vertexPosition,
              drawProgress: 1,
              opacity: baseLineOpacity * 0.34 * exitFade,
              strokeWidth,
              state: 'fading',
            });
          }
        }
      }
    }
  }

  return {
    syncMode,
    hasTimestamps: true,
    currentTime: safeTime,
    clusterId,
    activeNodeId: activeToken.id,
    activeLineIndex: activeToken.lineIndex,
    nodes: [...exitingNodes, ...currentNodes],
    edges: [...exitingEdges, ...currentEdges],
  };
}
