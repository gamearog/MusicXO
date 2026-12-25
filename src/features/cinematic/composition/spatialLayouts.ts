import { LyricLine } from '../../../types/music';
import { CinematicAnimationId, CinematicLyricsPosition } from '../types';
import {
  CompositionArchetypeId,
  DisplayWordItem,
  SpatialCompositionInput,
  SpatialCompositionResult,
  SpatialWobbleSpec,
  SpatialWordNode,
  WordDepthRole,
} from './compositionTypes';

const MAX_NEIGHBORHOOD_GAP_SEC = 6.0;
const PHRASE_SWITCH_MIN_WORDS = 3;

interface SlotTemplate {
  offset: number;
  role: WordDepthRole;
  depthTier: -1 | 0 | 1 | 2;
  offsetXvw: number;
  offsetYvh: number;
  depthZpx: number;
  scale: number;
  opacity: number;
  blurPx: number;
  rotateDeg: number;
  zIndex: number;
}

interface PresetSpatialModifier {
  archetypeCycle: readonly CompositionArchetypeId[];
  xSpread: number;
  ySpread: number;
  zScale: number;
  blurMul: number;
  nonHeroScaleMul: number;
  rotMul: number;
  wobbleMul: number;
  bgOpacityBoost: number;
  exitScaleMul: number;
  exitYOverrideVh?: number;
  exitZOverridePx?: number;
  exitXBiasVw: number;
}

const PRESET_MODIFIERS: Record<CinematicAnimationId, PresetSpatialModifier> = {
  'cinematic-focus': {
    archetypeCycle: ['bilateral-wings', 'skyline-right-trail', 'diagonal-ascent', 'canyon-echo'],
    xSpread: 1.0,
    ySpread: 1.0,
    zScale: 1.0,
    blurMul: 1.0,
    nonHeroScaleMul: 1.0,
    rotMul: 1.0,
    wobbleMul: 1.0,
    bgOpacityBoost: 0,
    exitScaleMul: 1.0,
    exitXBiasVw: 0,
  },
  'depth-flow': {
    archetypeCycle: ['skyline-right-trail', 'canyon-echo', 'bilateral-wings', 'diagonal-ascent'],
    xSpread: 1.08,
    ySpread: 1.08,
    zScale: 1.26,
    blurMul: 1.15,
    nonHeroScaleMul: 0.94,
    rotMul: 1.22,
    wobbleMul: 1.22,
    bgOpacityBoost: -0.02,
    exitScaleMul: 1.06,
    exitXBiasVw: 0,
  },
  'smooth-rise': {
    archetypeCycle: ['bilateral-wings', 'diagonal-ascent', 'bilateral-wings', 'skyline-right-trail'],
    xSpread: 0.8,
    ySpread: 1.18,
    zScale: 0.85,
    blurMul: 0.9,
    nonHeroScaleMul: 1.04,
    rotMul: 0.52,
    wobbleMul: 0.8,
    bgOpacityBoost: 0.04,
    exitScaleMul: 0.82,
    exitYOverrideVh: -14,
    exitZOverridePx: 140,
    exitXBiasVw: 0,
  },
  'focus-transition': {
    archetypeCycle: ['bilateral-wings', 'skyline-right-trail', 'canyon-echo', 'diagonal-ascent'],
    xSpread: 0.9,
    ySpread: 0.98,
    zScale: 1.15,
    blurMul: 1.45,
    nonHeroScaleMul: 0.98,
    rotMul: 0.85,
    wobbleMul: 0.85,
    bgOpacityBoost: -0.03,
    exitScaleMul: 1.04,
    exitXBiasVw: 0,
  },
  'scale-fade': {
    archetypeCycle: ['bilateral-wings', 'canyon-echo', 'skyline-right-trail', 'diagonal-ascent'],
    xSpread: 0.88,
    ySpread: 0.92,
    zScale: 0.72,
    blurMul: 0.55,
    nonHeroScaleMul: 1.05,
    rotMul: 0.28,
    wobbleMul: 0.65,
    bgOpacityBoost: 0.08,
    exitScaleMul: 0.88,
    exitXBiasVw: 0,
  },
  'directional-flow': {
    archetypeCycle: ['diagonal-ascent', 'skyline-right-trail', 'canyon-echo', 'bilateral-wings'],
    xSpread: 1.16,
    ySpread: 0.95,
    zScale: 1.06,
    blurMul: 1.05,
    nonHeroScaleMul: 1.0,
    rotMul: 1.32,
    wobbleMul: 1.1,
    bgOpacityBoost: 0,
    exitScaleMul: 1.02,
    exitXBiasVw: 4.5,
  },
  'kinetic-emphasis': {
    archetypeCycle: ['canyon-echo', 'bilateral-wings', 'diagonal-ascent', 'skyline-right-trail'],
    xSpread: 1.14,
    ySpread: 1.04,
    zScale: 1.18,
    blurMul: 1.18,
    nonHeroScaleMul: 0.92,
    rotMul: 1.28,
    wobbleMul: 1.25,
    bgOpacityBoost: 0.02,
    exitScaleMul: 1.12,
    exitXBiasVw: 0,
  },
  'minimal-cinematic': {
    archetypeCycle: ['bilateral-wings', 'skyline-right-trail', 'bilateral-wings', 'canyon-echo'],
    xSpread: 0.82,
    ySpread: 0.86,
    zScale: 0.68,
    blurMul: 0.42,
    nonHeroScaleMul: 1.02,
    rotMul: 0.18,
    wobbleMul: 0.45,
    bgOpacityBoost: 0.05,
    exitScaleMul: 0.84,
    exitXBiasVw: 0,
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getLineEndTimeSec(line: LyricLine): number {
  if (line.endTime !== undefined && Number.isFinite(line.endTime) && line.endTime >= line.time) {
    return line.endTime;
  }
  const words = line.words;
  if (words && words.length > 0) {
    const last = words[words.length - 1];
    if (last.endTime !== undefined && Number.isFinite(last.endTime) && last.endTime >= last.time) {
      return last.endTime;
    }
    return last.time;
  }
  return line.time;
}

/**
 * Merges syllable-level tokens into whole display words while preserving exact start/end timestamps
 * and persistent track-scoped keys (`"${trackId}:${lineIdx}:${rawStartIdx}"`).
 */
export function groupLineWords(
  line: LyricLine | undefined,
  lineIdx: number,
  nextLineTime?: number,
  trackId?: string
): DisplayWordItem[] {
  const raw = line?.words;
  if (!line || !raw || raw.length === 0) return [];

  const safeTrackId = trackId && trackId.length > 0 ? trackId : 'track';
  const lineClean = line.text.trim();
  const hasWhitespaceTokens = raw.some((w) => /\s/.test(w.text));
  const joinedNoSpace = raw.map((w) => w.text).join('').trim();
  const joinedWithSpace = raw.map((w) => w.text).join(' ').trim();

  // Keep tokens separate when the provider already tokenized whole words without trailing whitespace
  const treatEachAsSeparateWord =
    !hasWhitespaceTokens &&
    ((raw.length > 1 && joinedWithSpace === lineClean && joinedNoSpace !== lineClean) ||
      (!/\s/.test(lineClean) &&
        (raw.length > 4 || /[\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/.test(lineClean))));

  const groups: DisplayWordItem[] = [];
  let bufText = '';
  let startTime = 0;
  let endTime: number | undefined;
  let startIdx = 0;

  const flush = (endIdx: number, nextStartTime?: number) => {
    const clean = bufText.trim();
    if (!clean) {
      bufText = '';
      endTime = undefined;
      return;
    }

    const boundedNextStart =
      nextStartTime !== undefined && nextStartTime - startTime <= 4.5 ? nextStartTime : undefined;

    const resolvedEnd =
      endTime !== undefined && endTime > startTime
        ? endTime
        : boundedNextStart !== undefined && boundedNextStart > startTime
          ? boundedNextStart
          : startTime + 0.45;

    groups.push({
      key: `${safeTrackId}:${lineIdx}:${startIdx}`,
      text: clean,
      time: startTime,
      endTime: resolvedEnd,
      lineIdx,
      rawStartIdx: startIdx,
      rawEndIdx: endIdx,
    });

    bufText = '';
    endTime = undefined;
  };

  for (let i = 0; i < raw.length; i++) {
    const token = raw[i];
    if (!bufText) {
      startTime = token.time;
      startIdx = i;
    }
    bufText += token.text;
    if (token.endTime !== undefined) {
      endTime = token.endTime;
    }

    const nextToken = i + 1 < raw.length ? raw[i + 1] : undefined;
    const endsWithSpace = /\s$/.test(token.text);
    const nextStartsWithSpace = nextToken ? /^\s/.test(nextToken.text) : false;

    if (treatEachAsSeparateWord || !nextToken || endsWithSpace || nextStartsWithSpace) {
      const nextT = nextToken?.time ?? line.endTime ?? nextLineTime;
      flush(i, nextT);
    }
  }

  return groups;
}

export function mapRawWordToDisplayIdx(words: DisplayWordItem[], rawWordIdx: number): number {
  if (rawWordIdx < 0 || words.length === 0) return -1;
  for (let i = 0; i < words.length; i++) {
    const item = words[i];
    if (rawWordIdx >= item.rawStartIdx && rawWordIdx <= item.rawEndIdx) {
      return i;
    }
    if (rawWordIdx < item.rawStartIdx) {
      return i > 0 ? i - 1 : 0;
    }
  }
  return words.length - 1;
}

function getPositionOrigin(position: CinematicLyricsPosition): { xVw: number; yVh: number } {
  switch (position) {
    case 'upper-center':
      return { xVw: 0, yVh: -9.5 };
    case 'lower-center':
      return { xVw: 0, yVh: 9.5 };
    case 'left-center':
      return { xVw: -11.5, yVh: 0 };
    case 'right-center':
      return { xVw: 11.5, yVh: 0 };
    case 'center':
    default:
      return { xVw: 0, yVh: 0 };
  }
}

function countLogicalLineWords(line: LyricLine): number {
  return Math.max(1, line.text.trim().split(/\s+/).filter(Boolean).length);
}

function findNextLineStartTime(lyrics: LyricLine[], fromIdx: number): number | undefined {
  for (let i = fromIdx + 1; i < lyrics.length; i++) {
    const candidate = lyrics[i];
    if (!candidate) continue;
    if (candidate.isBreak || candidate.text.trim().length > 0) {
      return candidate.time;
    }
  }
  return undefined;
}

/**
 * Computes a deterministic phrase step index strictly from line/phrase boundaries
 * (never from `activeWordIdx`), ensuring archetypes never jump mid-line or every word.
 */
function computePhraseStepIndex(lyrics: LyricLine[], activeLineIdx: number): number {
  if (activeLineIdx <= 0 || lyrics.length === 0) return 0;

  let phraseStep = 0;
  let accumulatedWords = 0;
  let prevValidLine: LyricLine | null = null;

  const limit = Math.min(activeLineIdx, lyrics.length - 1);
  for (let i = 0; i <= limit; i++) {
    const line = lyrics[i];
    if (!line || line.isBreak || line.text.trim().length === 0) {
      if (line?.isBreak && prevValidLine !== null) {
        accumulatedWords = PHRASE_SWITCH_MIN_WORDS;
      }
      continue;
    }

    if (prevValidLine !== null) {
      const gap = line.time - getLineEndTimeSec(prevValidLine);
      if (accumulatedWords >= PHRASE_SWITCH_MIN_WORDS || gap > 1.8) {
        phraseStep += 1;
        accumulatedWords = 0;
      }
    }

    accumulatedWords += countLogicalLineWords(line);
    prevValidLine = line;
  }

  return phraseStep;
}

function selectArchetypeForPhrase(
  lyrics: LyricLine[],
  activeLineIdx: number,
  animationId: CinematicAnimationId
): { archetype: CompositionArchetypeId; phraseStep: number } {
  const modifier = PRESET_MODIFIERS[animationId] ?? PRESET_MODIFIERS['cinematic-focus'];
  const cycle = modifier.archetypeCycle;
  const phraseStep = computePhraseStepIndex(lyrics, activeLineIdx);
  const archetype = cycle[phraseStep % cycle.length];
  return { archetype, phraseStep };
}

function getArchetypeSlots(
  archetype: CompositionArchetypeId,
  phraseStep: number,
  activeSeed: number,
  isLineMode: boolean
): SlotTemplate[] {
  const bgAltSign = phraseStep % 2 === 0 ? 1 : -1;
  const exitSideSign = activeSeed % 2 === 0 ? -1 : 1;
  // Slightly tighter lateral scale for multi-word line-sync strings so flanking wings never overlap
  const wingScaleAdj = isLineMode ? 0.9 : 1.0;

  switch (archetype) {
    case 'bilateral-wings':
      return [
        {
          offset: -2,
          role: 'exiting',
          depthTier: -1,
          offsetXvw: exitSideSign * 6.5,
          offsetYvh: 16,
          depthZpx: 240,
          scale: 1.48,
          opacity: 0,
          blurPx: 9,
          rotateDeg: exitSideSign * 2.1,
          zIndex: 50,
        },
        {
          offset: -1,
          role: 'midground-left',
          depthTier: 1,
          offsetXvw: -18,
          offsetYvh: -11,
          depthZpx: -190,
          scale: 0.4 * wingScaleAdj,
          opacity: 0.7,
          blurPx: 1.1,
          rotateDeg: -1.6,
          zIndex: 25,
        },
        {
          offset: 0,
          role: 'foreground',
          depthTier: 0,
          offsetXvw: 0,
          offsetYvh: 4,
          depthZpx: 45,
          scale: 1.0,
          opacity: 1.0,
          blurPx: 0,
          rotateDeg: 0,
          zIndex: 40,
        },
        {
          offset: 1,
          role: 'midground-right',
          depthTier: 1,
          offsetXvw: 18.5,
          offsetYvh: -12,
          depthZpx: -230,
          scale: 0.35 * wingScaleAdj,
          opacity: 0.58,
          blurPx: 1.6,
          rotateDeg: 1.8,
          zIndex: 22,
        },
        {
          offset: 2,
          role: 'background-far',
          depthTier: 2,
          offsetXvw: bgAltSign * 4.5,
          offsetYvh: -23,
          depthZpx: -430,
          scale: 0.21,
          opacity: 0.36,
          blurPx: 2.6,
          rotateDeg: bgAltSign * 0.9,
          zIndex: 10,
        },
      ];

    case 'skyline-right-trail':
      return [
        {
          offset: -1,
          role: 'exiting',
          depthTier: -1,
          offsetXvw: exitSideSign * 5,
          offsetYvh: 16.5,
          depthZpx: 245,
          scale: 1.48,
          opacity: 0,
          blurPx: 9,
          rotateDeg: exitSideSign * 1.8,
          zIndex: 50,
        },
        {
          offset: 0,
          role: 'foreground',
          depthTier: 0,
          offsetXvw: -1.5,
          offsetYvh: 3,
          depthZpx: 45,
          scale: 1.0,
          opacity: 1.0,
          blurPx: 0,
          rotateDeg: -0.35,
          zIndex: 40,
        },
        {
          offset: 1,
          role: 'midground-right',
          depthTier: 1,
          offsetXvw: 16.5,
          offsetYvh: -12,
          depthZpx: -210,
          scale: 0.4 * wingScaleAdj,
          opacity: 0.72,
          blurPx: 1.0,
          rotateDeg: 1.5,
          zIndex: 25,
        },
        {
          offset: 2,
          role: 'midground-left',
          depthTier: 1,
          offsetXvw: -16,
          offsetYvh: -18,
          depthZpx: -340,
          scale: 0.27 * wingScaleAdj,
          opacity: 0.52,
          blurPx: 1.8,
          rotateDeg: -1.7,
          zIndex: 18,
        },
        {
          offset: 3,
          role: 'background-far',
          depthTier: 2,
          offsetXvw: 4,
          offsetYvh: -26,
          depthZpx: -500,
          scale: 0.18,
          opacity: 0.34,
          blurPx: 2.8,
          rotateDeg: 1.1,
          zIndex: 10,
        },
      ];

    case 'diagonal-ascent':
      return [
        {
          offset: -2,
          role: 'exiting',
          depthTier: -1,
          offsetXvw: 7.5,
          offsetYvh: 17,
          depthZpx: 245,
          scale: 1.48,
          opacity: 0,
          blurPx: 9,
          rotateDeg: 2.2,
          zIndex: 50,
        },
        {
          offset: -1,
          role: 'midground-right',
          depthTier: 1,
          offsetXvw: 19,
          offsetYvh: -12,
          depthZpx: -245,
          scale: 0.35 * wingScaleAdj,
          opacity: 0.58,
          blurPx: 1.5,
          rotateDeg: 1.8,
          zIndex: 22,
        },
        {
          offset: 0,
          role: 'foreground',
          depthTier: 0,
          offsetXvw: 3.5,
          offsetYvh: 4.5,
          depthZpx: 45,
          scale: 1.0,
          opacity: 1.0,
          blurPx: 0,
          rotateDeg: 0.45,
          zIndex: 40,
        },
        {
          offset: 1,
          role: 'midground-left',
          depthTier: 1,
          offsetXvw: -14,
          offsetYvh: -11,
          depthZpx: -205,
          scale: 0.39 * wingScaleAdj,
          opacity: 0.7,
          blurPx: 1.1,
          rotateDeg: -1.6,
          zIndex: 25,
        },
        {
          offset: 2,
          role: 'background-far',
          depthTier: 2,
          offsetXvw: -20,
          offsetYvh: -23,
          depthZpx: -440,
          scale: 0.21,
          opacity: 0.36,
          blurPx: 2.6,
          rotateDeg: -2.2,
          zIndex: 10,
        },
      ];

    case 'canyon-echo':
    default:
      return [
        {
          offset: -1,
          role: 'exiting',
          depthTier: -1,
          offsetXvw: exitSideSign * 7,
          offsetYvh: 17,
          depthZpx: 245,
          scale: 1.48,
          opacity: 0,
          blurPx: 9,
          rotateDeg: exitSideSign * 2.0,
          zIndex: 50,
        },
        {
          offset: 0,
          role: 'foreground',
          depthTier: 0,
          offsetXvw: 0,
          offsetYvh: 5,
          depthZpx: 50,
          scale: 1.0,
          opacity: 1.0,
          blurPx: 0,
          rotateDeg: 0,
          zIndex: 40,
        },
        {
          offset: 1,
          role: 'midground-left',
          depthTier: 1,
          offsetXvw: -20.5,
          offsetYvh: -10.5,
          depthZpx: -200,
          scale: 0.39 * wingScaleAdj,
          opacity: 0.7,
          blurPx: 1.1,
          rotateDeg: -2.0,
          zIndex: 25,
        },
        {
          offset: 2,
          role: 'midground-right',
          depthTier: 1,
          offsetXvw: 20.5,
          offsetYvh: -13,
          depthZpx: -260,
          scale: 0.33 * wingScaleAdj,
          opacity: 0.56,
          blurPx: 1.6,
          rotateDeg: 2.0,
          zIndex: 22,
        },
        {
          offset: 3,
          role: 'background-far',
          depthTier: 2,
          offsetXvw: bgAltSign * 5.5,
          offsetYvh: -24,
          depthZpx: -460,
          scale: 0.2,
          opacity: 0.35,
          blurPx: 2.7,
          rotateDeg: bgAltSign * -1.0,
          zIndex: 10,
        },
      ];
  }
}

function buildWobbleSpec(
  depthTier: -1 | 0 | 1 | 2,
  key: string,
  intensity: number,
  wobbleMul: number
): SpatialWobbleSpec {
  const factor = intensity * wobbleMul;
  const seed = hashString(key);
  const phaseOffset = Number((((seed % 628) / 100)).toFixed(2));

  if (depthTier === 0) {
    return {
      ampXpx: Number((2.5 * factor).toFixed(2)),
      ampYpx: Number((2.5 * factor).toFixed(2)),
      ampRotDeg: Number((0.45 * factor).toFixed(3)),
      freqX: 0.55,
      freqY: 0.41,
      phaseOffset,
    };
  }

  if (depthTier === 1) {
    return {
      ampXpx: Number((9 * factor).toFixed(2)),
      ampYpx: Number((7 * factor).toFixed(2)),
      ampRotDeg: Number((1.6 * factor).toFixed(3)),
      freqX: 0.48,
      freqY: 0.67,
      phaseOffset,
    };
  }

  if (depthTier === 2) {
    return {
      ampXpx: Number((13 * factor).toFixed(2)),
      ampYpx: Number((9 * factor).toFixed(2)),
      ampRotDeg: Number((2.2 * factor).toFixed(3)),
      freqX: 0.39,
      freqY: 0.53,
      phaseOffset,
    };
  }

  return {
    ampXpx: Number((4 * factor).toFixed(2)),
    ampYpx: Number((4 * factor).toFixed(2)),
    ampRotDeg: Number((0.8 * factor).toFixed(3)),
    freqX: 0.62,
    freqY: 0.47,
    phaseOffset,
  };
}

function buildSpatialNode(
  token: { key: string; text: string; time: number; endTime: number },
  slot: SlotTemplate,
  modifier: PresetSpatialModifier,
  origin: { xVw: number; yVh: number },
  intensity: number
): SpatialWordNode {
  const isHero = slot.depthTier === 0;
  const isExiting = slot.depthTier === -1;

  const spreadXFactor = (0.82 + 0.18 * intensity) * modifier.xSpread;
  const spreadYFactor = (0.84 + 0.16 * intensity) * modifier.ySpread;
  const zFactor = (0.78 + 0.22 * intensity) * modifier.zScale;
  const blurFactor = (0.55 + 0.45 * intensity) * modifier.blurMul;
  const rotFactor = (0.5 + 0.5 * intensity) * modifier.rotMul;

  const rawScale = isHero
    ? 1.0
    : isExiting
      ? slot.scale * modifier.exitScaleMul
      : clamp(slot.scale * modifier.nonHeroScaleMul, 0.15, 0.55);

  let rawXvw = slot.offsetXvw * (isExiting ? 1 : spreadXFactor);
  if (isExiting) {
    rawXvw += modifier.exitXBiasVw;
  } else {
    rawXvw += origin.xVw;
  }

  let rawYvh =
    isExiting && modifier.exitYOverrideVh !== undefined
      ? modifier.exitYOverrideVh
      : slot.offsetYvh * (isExiting ? 1 : spreadYFactor) + (isExiting ? 0 : origin.yVh);

  const rawZpx =
    isExiting && modifier.exitZOverridePx !== undefined
      ? modifier.exitZOverridePx
      : slot.depthZpx * zFactor;

  // Viewport safety clamping so long words/phrases on wide wings never clip past edges
  if (isExiting) {
    rawXvw = clamp(rawXvw, -22, 22);
    rawYvh = clamp(rawYvh, -24, 24);
  } else {
    const cleanText = token.text.trim();
    const hasSpaces = /\s/.test(cleanText);
    const estHalfWidthVw = isHero
      ? clamp(cleanText.length * 2.5, 6, 28)
      : hasSpaces
        ? clamp(cleanText.length * 2.25 * rawScale, 4, 18)
        : clamp(cleanText.length * 2.55 * rawScale, 3.5, 22);

    const maxAbsX = Math.max(11, 43 - estHalfWidthVw);
    rawXvw = clamp(rawXvw, -maxAbsX, maxAbsX);
    rawYvh = clamp(rawYvh, -34, 28);
  }

  const resolvedOpacity = isHero
    ? 1.0
    : isExiting
      ? 0
      : clamp(slot.opacity + modifier.bgOpacityBoost, 0.2, 0.86);

  const resolvedBlurPx = isHero ? 0 : Number((slot.blurPx * blurFactor).toFixed(2));
  const resolvedRotateDeg = isHero ? 0 : Number((slot.rotateDeg * rotFactor).toFixed(2));

  return {
    key: token.key,
    text: token.text,
    time: token.time,
    endTime: token.endTime,
    role: slot.role,
    depthTier: slot.depthTier,
    offsetXvw: Number(rawXvw.toFixed(2)),
    offsetYvh: Number(rawYvh.toFixed(2)),
    depthZpx: Math.round(rawZpx),
    scale: Number(rawScale.toFixed(3)),
    opacity: Number(resolvedOpacity.toFixed(3)),
    blurPx: resolvedBlurPx,
    rotateDeg: resolvedRotateDeg,
    zIndex: slot.zIndex,
    wobble: buildWobbleSpec(slot.depthTier, token.key, intensity, modifier.wobbleMul),
    clickable: !isExiting,
  };
}

function collectNeighborhoodIndices(
  lyrics: LyricLine[],
  activeLineIdx: number,
  requireWords: boolean
): number[] {
  const backward: number[] = [];
  let anchorLine = lyrics[activeLineIdx];

  // Expand up to 2 valid lines backward, halting cleanly at breaks, >6s gaps, or wordless gaps
  for (let idx = activeLineIdx - 1; idx >= 0 && backward.length < 2; idx--) {
    const candidate = lyrics[idx];
    if (!candidate || candidate.isBreak) break;
    if (candidate.text.trim().length === 0) continue;
    if (requireWords && (!candidate.words || candidate.words.length === 0)) break;

    const gap = anchorLine.time - getLineEndTimeSec(candidate);
    if (gap > MAX_NEIGHBORHOOD_GAP_SEC) break;

    backward.unshift(idx);
    anchorLine = candidate;
  }

  const forward: number[] = [];
  anchorLine = lyrics[activeLineIdx];

  // Expand up to 2 valid lines forward, halting cleanly at breaks, >6s gaps, or wordless gaps
  for (let idx = activeLineIdx + 1; idx < lyrics.length && forward.length < 2; idx++) {
    const candidate = lyrics[idx];
    if (!candidate || candidate.isBreak) break;
    if (candidate.text.trim().length === 0) continue;
    if (requireWords && (!candidate.words || candidate.words.length === 0)) break;

    const gap = candidate.time - getLineEndTimeSec(anchorLine);
    if (gap > MAX_NEIGHBORHOOD_GAP_SEC) break;

    forward.push(idx);
    anchorLine = candidate;
  }

  return [...backward, activeLineIdx, ...forward];
}

function resolveWordSyncedComposition(
  input: SpatialCompositionInput,
  archetype: CompositionArchetypeId,
  phraseStep: number,
  modifier: PresetSpatialModifier,
  origin: { xVw: number; yVh: number },
  intensity: number,
  safeTrackId: string
): SpatialCompositionResult {
  const { lyrics, activeLineIdx, activeWordIdx } = input;
  const lineIndices = collectNeighborhoodIndices(lyrics, activeLineIdx, true);

  const flatWords: DisplayWordItem[] = [];
  let activeLineStartOffset = 0;
  let activeLineWords: DisplayWordItem[] = [];

  for (let i = 0; i < lineIndices.length; i++) {
    const lineIdx = lineIndices[i];
    const nextTime = findNextLineStartTime(lyrics, lineIdx);
    const grouped = groupLineWords(lyrics[lineIdx], lineIdx, nextTime, safeTrackId);

    if (lineIdx === activeLineIdx) {
      activeLineStartOffset = flatWords.length;
      activeLineWords = grouped;
    }
    for (let j = 0; j < grouped.length; j++) {
      flatWords.push(grouped[j]);
    }
  }

  if (activeLineWords.length === 0 || flatWords.length === 0) {
    return resolveLineSyncedComposition(
      input,
      archetype,
      phraseStep,
      modifier,
      origin,
      intensity,
      safeTrackId
    );
  }

  const localWordIdx =
    activeWordIdx < 0 ? 0 : mapRawWordToDisplayIdx(activeLineWords, activeWordIdx);
  const activeGlobalIdx = clamp(
    activeLineStartOffset + Math.max(0, localWordIdx),
    0,
    flatWords.length - 1
  );

  const activeWord = flatWords[activeGlobalIdx];
  const slots = getArchetypeSlots(archetype, phraseStep, activeGlobalIdx, false);
  const nodes: SpatialWordNode[] = [];

  // Slots are strictly ordered in ascending chronological offset so React preserves DOM sibling order
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const targetIdx = activeGlobalIdx + slot.offset;
    if (targetIdx < 0 || targetIdx >= flatWords.length) continue;

    const item = flatWords[targetIdx];
    nodes.push(buildSpatialNode(item, slot, modifier, origin, intensity));
  }

  const spanEnd =
    activeWord.endTime > activeWord.time ? activeWord.endTime : activeWord.time + 0.35;

  return {
    archetype,
    nodes,
    activeNodeKey: activeWord.key,
    activeSpanSec: { start: activeWord.time, end: spanEnd },
  };
}

function resolveLineSyncedComposition(
  input: SpatialCompositionInput,
  archetype: CompositionArchetypeId,
  phraseStep: number,
  modifier: PresetSpatialModifier,
  origin: { xVw: number; yVh: number },
  intensity: number,
  safeTrackId: string
): SpatialCompositionResult {
  const { lyrics, activeLineIdx } = input;
  const lineIndices = collectNeighborhoodIndices(lyrics, activeLineIdx, false);
  const centerPos = lineIndices.indexOf(activeLineIdx);
  if (centerPos < 0) {
    return { archetype, nodes: [], activeNodeKey: null, activeSpanSec: null };
  }

  const lineItems = lineIndices.map((idx) => {
    const line = lyrics[idx];
    const nextLine = idx + 1 < lyrics.length ? lyrics[idx + 1] : undefined;
    const rawEnd = getLineEndTimeSec(line);
    const nextBounded =
      nextLine && nextLine.time > line.time && nextLine.time - line.time <= 12
        ? nextLine.time
        : line.time + 3.2;
    const resolvedEnd = rawEnd > line.time ? rawEnd : nextBounded;

    return {
      key: `${safeTrackId}:line:${idx}`,
      text: line.text.trim(),
      time: line.time,
      endTime: resolvedEnd,
      lineIdx: idx,
    };
  });

  const activeItem = lineItems[centerPos];
  // Line-synced mode preserves the bilateral depth pyramid over lines[-2..+2]
  // (`lines[activeLineIdx - 1]`, `lines[activeLineIdx]`, `lines[activeLineIdx + 1]`, `lines[activeLineIdx + 2]`)
  const bilateralVariant: CompositionArchetypeId =
    archetype === 'diagonal-ascent' ? 'diagonal-ascent' : 'bilateral-wings';
  const slots = getArchetypeSlots(bilateralVariant, phraseStep, activeLineIdx, true).map(
    (slot) => {
      if (archetype === 'canyon-echo' && (slot.role === 'midground-left' || slot.role === 'midground-right')) {
        return {
          ...slot,
          offsetXvw: slot.offsetXvw * 1.12,
          depthZpx: slot.depthZpx - 20,
        };
      }
      if (archetype === 'skyline-right-trail' && slot.role === 'foreground') {
        return { ...slot, offsetXvw: -1.5, offsetYvh: 3 };
      }
      return slot;
    }
  );
  const nodes: SpatialWordNode[] = [];

  const seenTexts = new Set<string>([activeItem.text.toLowerCase()]);

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const targetPos = centerPos + slot.offset;
    if (targetPos < 0 || targetPos >= lineItems.length) continue;

    let item = lineItems[targetPos];
    if (slot.role !== 'foreground' && slot.role !== 'exiting') {
      const norm = item.text.toLowerCase();
      if (seenTexts.has(norm)) {
        // On repeating chorus patterns, pull the next nearby distinct future line into the wing instead of cloning identical lines
        const dir = slot.offset >= 0 ? 1 : -1;
        let replacement: (typeof lineItems)[number] | null = null;
        if (dir > 0) {
          for (let look = targetPos + 1; look < lineItems.length; look++) {
            const cand = lineItems[look];
            if (!seenTexts.has(cand.text.toLowerCase())) {
              replacement = cand;
              break;
            }
          }
          if (!replacement) {
            const maxIdx = lineItems[lineItems.length - 1].lineIdx;
            for (let extra = maxIdx + 1; extra < Math.min(lyrics.length, maxIdx + 4); extra++) {
              const candLine = lyrics[extra];
              const trimmed = candLine?.text?.trim() || '';
              if (candLine && !candLine.isBreak && trimmed && !seenTexts.has(trimmed.toLowerCase())) {
                replacement = {
                  key: `${safeTrackId}:line:${extra}`,
                  text: trimmed,
                  time: candLine.time,
                  endTime: getLineEndTimeSec(candLine) || candLine.time + 3.0,
                  lineIdx: extra,
                };
                break;
              }
            }
          }
        }
        if (!replacement) continue;
        item = replacement;
      }
      seenTexts.add(item.text.toLowerCase());
    }
    nodes.push(buildSpatialNode(item, slot, modifier, origin, intensity));
  }

  const spanEnd =
    activeItem.endTime > activeItem.time ? activeItem.endTime : activeItem.time + 2.5;

  return {
    archetype,
    nodes,
    activeNodeKey: activeItem.key,
    activeSpanSec: { start: activeItem.time, end: spanEnd },
  };
}

/**
 * Resolves a multi-layer 3D spatial typography scene graph anchored on the active word/line,
 * maintaining persistent song-token keys across depth transitions (`background-far` ->
 * `midground` -> `foreground` -> `exiting`).
 */
export function resolveSpatialComposition(
  input: SpatialCompositionInput
): SpatialCompositionResult {
  const safeTrackId = input.trackId && input.trackId.length > 0 ? input.trackId : 'track';
  const intensity = clamp(input.intensity, 0.25, 1.5);
  const modifier = PRESET_MODIFIERS[input.animationId] ?? PRESET_MODIFIERS['cinematic-focus'];
  const origin = getPositionOrigin(input.position);

  if (
    !input.lyrics ||
    input.lyrics.length === 0 ||
    input.activeLineIdx < 0 ||
    input.activeLineIdx >= input.lyrics.length
  ) {
    return {
      archetype: modifier.archetypeCycle[0],
      nodes: [],
      activeNodeKey: null,
      activeSpanSec: null,
    };
  }

  const activeLine = input.lyrics[input.activeLineIdx];
  if (!activeLine || activeLine.isBreak || activeLine.text.trim().length === 0) {
    return {
      archetype: modifier.archetypeCycle[0],
      nodes: [],
      activeNodeKey: null,
      activeSpanSec: null,
    };
  }

  const { archetype, phraseStep } = selectArchetypeForPhrase(
    input.lyrics,
    input.activeLineIdx,
    input.animationId
  );

  if (input.syncMode === 'word' && activeLine.words && activeLine.words.length > 0) {
    return resolveWordSyncedComposition(
      input,
      archetype,
      phraseStep,
      modifier,
      origin,
      intensity,
      safeTrackId
    );
  }

  return resolveLineSyncedComposition(
    input,
    archetype,
    phraseStep,
    modifier,
    origin,
    intensity,
    safeTrackId
  );
}
