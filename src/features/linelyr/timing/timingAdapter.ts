import { LyricLine, LyricWord, LyricsSyncMode } from '../../../types/music';
import { LineLyrToken } from '../types';

const SYNC_LOOKAHEAD_SEC = 0.04;
const UNMARKED_BREAK_GAP_SEC = 10.0;
const UNMARKED_LINE_FALLBACK_SEC = 6.0;
const TRAILING_LINE_FALLBACK_SEC = 4.0;
const MIN_TOKEN_DURATION_SEC = 0.08;
const INSTRUMENTAL_GAP_THRESHOLD_SEC = 2.0;
const POST_BREAK_TAIL_HOLD_SEC = 0.65;

const TRAILING_PUNCT_OR_SUFFIX_RE =
  /^(?:[,.;:!?…—–\-"'’”)\]»]+|['’](?:m|s|t|re|ve|ll|d)|n['’]t)$/i;
const OPENING_PUNCT_RE = /^[("'“‘[«]+$/;
const CLAUSE_SPLIT_TRAILING_RE = /[,.;:!?—–…]$/;
const CLAUSE_CONJUNCTION_RE =
  /^(?:and|but|or|so|yet|for|nor|because|when|while|where|if|though|although|since|that|than|until|unless)$/i;

interface CleanWordEntry {
  text: string;
  startTime: number;
  endTime: number;
  rawWordIndex: number;
}

function sanitizeTime(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return num;
}

function resolveLineEndTime(lines: LyricLine[], index: number): {
  endTime: number;
  triggersBreakAfter: boolean;
} {
  const line = lines[index];
  const lineStart = sanitizeTime(line.time, 0);

  let nextLine: LyricLine | undefined;
  for (let j = index + 1; j < lines.length; j += 1) {
    const candidate = lines[j];
    if (Number.isFinite(candidate.time) && candidate.time >= lineStart) {
      nextLine = candidate;
      break;
    }
  }

  if (Number.isFinite(line.endTime) && (line.endTime as number) > lineStart) {
    let explicitEnd = line.endTime as number;
    if (nextLine?.isBreak && nextLine.time > lineStart) {
      explicitEnd = Math.min(explicitEnd, nextLine.time);
    }
    const longGapAfter =
      Boolean(nextLine) && nextLine!.time - explicitEnd > UNMARKED_BREAK_GAP_SEC;
    return {
      endTime: Math.max(lineStart + MIN_TOKEN_DURATION_SEC, explicitEnd),
      triggersBreakAfter: Boolean(nextLine?.isBreak) || longGapAfter,
    };
  }

  if (nextLine && nextLine.time > lineStart) {
    const gap = nextLine.time - lineStart;
    if (nextLine.isBreak) {
      return {
        endTime: Math.max(lineStart + MIN_TOKEN_DURATION_SEC, nextLine.time),
        triggersBreakAfter: true,
      };
    }
    if (gap > UNMARKED_BREAK_GAP_SEC) {
      return {
        endTime: lineStart + UNMARKED_LINE_FALLBACK_SEC,
        triggersBreakAfter: true,
      };
    }
    return {
      endTime: Math.max(lineStart + MIN_TOKEN_DURATION_SEC, nextLine.time),
      triggersBreakAfter: false,
    };
  }

  return {
    endTime: lineStart + TRAILING_LINE_FALLBACK_SEC,
    triggersBreakAfter: false,
  };
}

function normalizeWordEntries(
  rawWords: LyricWord[],
  lineStartTime: number,
  lineEndTime: number
): CleanWordEntry[] {
  const result: CleanWordEntry[] = [];
  let pendingPrefix = '';
  let pendingPrefixStart: number | null = null;
  let lastValidStart = lineStartTime;

  for (let i = 0; i < rawWords.length; i += 1) {
    const raw = rawWords[i];
    const trimmed = (raw.text ?? '').trim();
    if (!trimmed) continue;

    const rawStart = sanitizeTime(raw.time, lastValidStart);
    const startTime = Math.max(lastValidStart, rawStart);
    lastValidStart = startTime;

    let nextRawTime: number | undefined;
    for (let k = i + 1; k < rawWords.length; k += 1) {
      const nextText = (rawWords[k].text ?? '').trim();
      if (!nextText) continue;
      if (Number.isFinite(rawWords[k].time)) {
        nextRawTime = Math.max(startTime + MIN_TOKEN_DURATION_SEC, rawWords[k].time);
      }
      break;
    }

    const explicitEnd =
      Number.isFinite(raw.endTime) && (raw.endTime as number) > startTime
        ? (raw.endTime as number)
        : undefined;
    const inferredEnd = nextRawTime ?? Math.max(startTime + MIN_TOKEN_DURATION_SEC, lineEndTime);
    const endTime = Math.max(
      startTime + MIN_TOKEN_DURATION_SEC,
      explicitEnd ?? inferredEnd
    );

    if (OPENING_PUNCT_RE.test(trimmed)) {
      pendingPrefix = `${pendingPrefix}${trimmed}`;
      if (pendingPrefixStart === null) pendingPrefixStart = startTime;
      continue;
    }

    if (TRAILING_PUNCT_OR_SUFFIX_RE.test(trimmed) && result.length > 0 && !pendingPrefix) {
      const prev = result[result.length - 1];
      prev.text = `${prev.text}${trimmed}`;
      prev.endTime = Math.max(prev.endTime, endTime);
      continue;
    }

    const mergedText = pendingPrefix ? `${pendingPrefix}${trimmed}` : trimmed;
    const mergedStart =
      pendingPrefixStart !== null ? Math.min(pendingPrefixStart, startTime) : startTime;
    pendingPrefix = '';
    pendingPrefixStart = null;

    result.push({
      text: mergedText,
      startTime: mergedStart,
      endTime: Math.max(mergedStart + MIN_TOKEN_DURATION_SEC, endTime),
      rawWordIndex: i,
    });
  }

  if (pendingPrefix && result.length > 0) {
    const last = result[result.length - 1];
    last.text = `${last.text}${pendingPrefix}`;
  } else if (pendingPrefix) {
    result.push({
      text: pendingPrefix,
      startTime: pendingPrefixStart ?? lineStartTime,
      endTime: Math.max((pendingPrefixStart ?? lineStartTime) + MIN_TOKEN_DURATION_SEC, lineEndTime),
      rawWordIndex: 0,
    });
  }

  return result;
}

function splitWordEntriesIntoClusters(entries: CleanWordEntry[]): CleanWordEntry[][] {
  const n = entries.length;
  if (n === 0) return [];
  if (n <= 6) return [entries];

  const chunks: CleanWordEntry[][] = [];
  let cursor = 0;

  while (cursor < n) {
    const remaining = n - cursor;
    if (remaining <= 6) {
      chunks.push(entries.slice(cursor));
      break;
    }

    const desiredGroups = Math.ceil(remaining / 5);
    const idealSize = Math.max(3, Math.min(6, Math.round(remaining / desiredGroups)));
    const minTake = 3;
    const maxTake = Math.min(6, remaining - 3);

    let bestTake = Math.max(minTake, Math.min(maxTake, idealSize));
    let bestScore = -Infinity;

    for (let take = minTake; take <= maxTake; take += 1) {
      const splitEndIdx = cursor + take - 1;
      const nextIdx = cursor + take;
      const prevEntry = entries[splitEndIdx];
      const nextEntry = entries[nextIdx];

      let score = 20 - Math.abs(take - idealSize) * 7;

      const intraGap = nextEntry.startTime - prevEntry.endTime;
      if (intraGap >= 1.1) {
        score += 90;
      } else if (intraGap >= 0.45) {
        score += 24;
      }

      if (CLAUSE_SPLIT_TRAILING_RE.test(prevEntry.text)) {
        score += 55;
      }

      const strippedNext = nextEntry.text.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '');
      if (CLAUSE_CONJUNCTION_RE.test(strippedNext)) {
        score += 32;
      }

      if (score > bestScore) {
        bestScore = score;
        bestTake = take;
      }
    }

    chunks.push(entries.slice(cursor, cursor + bestTake));
    cursor += bestTake;
  }

  return chunks;
}

/**
 * Converts MusicXO `LyricLine[]` into deterministic `LineLyrToken[]` clusters.
 * Strictly preserves authentic word timestamps when `syncMode === 'word'` and `line.words`
 * is present, and emits honest line-level phrase nodes when `syncMode === 'line'`.
 */
export function buildLineLyrTimeline(
  lines: LyricLine[],
  syncMode: LyricsSyncMode
): LineLyrToken[] {
  if (!Array.isArray(lines) || lines.length === 0) return [];
  if (syncMode === 'plain' || syncMode === 'none') return [];

  const tokens: LineLyrToken[] = [];
  let clusterId = 0;
  let currentClusterCount = 0;
  let currentClusterChars = 0;
  let currentClusterMaxLineLen = 0;
  let currentClusterMode: 'word' | 'line' | null = null;
  let pendingClusterBreak = true;

  const advanceCluster = () => {
    if (tokens.length > 0 && currentClusterCount > 0) {
      clusterId += 1;
    }
    currentClusterCount = 0;
    currentClusterChars = 0;
    currentClusterMaxLineLen = 0;
    currentClusterMode = null;
    pendingClusterBreak = false;
  };

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    if (!line || !Number.isFinite(line.time) || line.time < 0) continue;

    const lineText = (line.text ?? '').trim();
    const hasWordArray =
      syncMode === 'word' && Array.isArray(line.words) && line.words.length > 0;

    if (line.isBreak || (!lineText && !hasWordArray)) {
      pendingClusterBreak = true;
      continue;
    }

    const lineStartTime = Math.max(
      tokens.length > 0 ? tokens[tokens.length - 1].startTime : 0,
      sanitizeTime(line.time, 0)
    );
    const { endTime: lineEndTime, triggersBreakAfter } = resolveLineEndTime(lines, lineIndex);

    if (hasWordArray) {
      const cleanedWords = normalizeWordEntries(line.words!, lineStartTime, lineEndTime);
      if (cleanedWords.length === 0) {
        if (lineText) {
          // Rare degenerate words array with empty strings: emit honest line token
          advanceCluster();
          tokens.push({
            id: `ll-${lineIndex}-0-${clusterId}`,
            clusterId,
            lineIndex,
            wordIndex: 0,
            text: lineText,
            startTime: lineStartTime,
            endTime: lineEndTime,
            hasAuthenticWordTiming: false,
            isLineStart: true,
          });
          currentClusterCount = 1;
          currentClusterMode = 'line';
          pendingClusterBreak = triggersBreakAfter;
        }
        continue;
      }

      const chunks = splitWordEntriesIntoClusters(cleanedWords);

      for (let c = 0; c < chunks.length; c += 1) {
        const chunk = chunks[c];
        const prevToken = tokens.length > 0 ? tokens[tokens.length - 1] : undefined;
        const canMergeShortPickup =
          c === 0 &&
          !pendingClusterBreak &&
          chunk.length <= 2 &&
          currentClusterMode === 'word' &&
          currentClusterCount > 0 &&
          currentClusterCount + chunk.length <= 5 &&
          prevToken !== undefined &&
          chunk[0].startTime - prevToken.endTime <= 0.75;

        if (!canMergeShortPickup) {
          advanceCluster();
        }

        currentClusterMode = 'word';

        for (let w = 0; w < chunk.length; w += 1) {
          const entry = chunk[w];
          const prevTok = tokens.length > 0 ? tokens[tokens.length - 1] : undefined;
          const monotonicStart = prevTok
            ? Math.max(prevTok.startTime, entry.startTime)
            : entry.startTime;
          const monotonicEnd = Math.max(
            monotonicStart + MIN_TOKEN_DURATION_SEC,
            entry.endTime
          );

          tokens.push({
            id: `ll-${lineIndex}-${entry.rawWordIndex}-${clusterId}`,
            clusterId,
            lineIndex,
            wordIndex: entry.rawWordIndex,
            text: entry.text,
            startTime: monotonicStart,
            endTime: monotonicEnd,
            hasAuthenticWordTiming: true,
            isLineStart: c === 0 && w === 0,
          });
          currentClusterCount += 1;
        }
      }

      pendingClusterBreak = triggersBreakAfter;
      continue;
    }

    // Honest line-level token path (LRCLIB / line-only lyrics — zero fabricated word timestamps)
    const prevToken = tokens.length > 0 ? tokens[tokens.length - 1] : undefined;
    const gapFromPrev = prevToken ? lineStartTime - prevToken.endTime : 0;

    const nextMaxLineLen = Math.max(currentClusterMaxLineLen, lineText.length);
    const nextTotalChars = currentClusterChars + lineText.length;
    const maxLinesForCluster =
      nextMaxLineLen > 42 || nextTotalChars > 105
        ? 2
        : nextMaxLineLen <= 22 && nextTotalChars <= 76
          ? 4
          : 3;

    const shouldStartNewCluster =
      pendingClusterBreak ||
      currentClusterMode !== 'line' ||
      currentClusterCount >= maxLinesForCluster ||
      gapFromPrev > 2.2;

    if (shouldStartNewCluster) {
      advanceCluster();
    }

    currentClusterMode = 'line';
    const monotonicStart = prevToken
      ? Math.max(prevToken.startTime, lineStartTime)
      : lineStartTime;
    const monotonicEnd = Math.max(
      monotonicStart + MIN_TOKEN_DURATION_SEC,
      lineEndTime
    );

    tokens.push({
      id: `ll-${lineIndex}-0-${clusterId}`,
      clusterId,
      lineIndex,
      wordIndex: 0,
      text: lineText,
      startTime: monotonicStart,
      endTime: monotonicEnd,
      hasAuthenticWordTiming: false,
      isLineStart: true,
    });

    currentClusterCount += 1;
    currentClusterChars += lineText.length;
    currentClusterMaxLineLen = Math.max(currentClusterMaxLineLen, lineText.length);
    pendingClusterBreak = triggersBreakAfter;
  }

  return tokens;
}

/**
 * O(log N) binary search over `LineLyrToken[]` aligned with `useActiveLyricIndex`.
 * Returns `-1` before the first token, during explicit/long instrumental breaks,
 * or after the final token's outro hold expires.
 */
export function findActiveTokenIndex(
  tokens: LineLyrToken[],
  currentTime: number
): number {
  if (!tokens || tokens.length === 0 || !Number.isFinite(currentTime) || currentTime < 0) {
    return -1;
  }

  const probe = currentTime + SYNC_LOOKAHEAD_SEC;
  let lo = 0;
  let hi = tokens.length - 1;
  let match = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (tokens[mid].startTime <= probe) {
      match = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (match < 0) return -1;

  const matched = tokens[match];
  if (matched.isBreak) return -1;

  const next = match + 1 < tokens.length ? tokens[match + 1] : undefined;
  if (!next) {
    if (currentTime > matched.endTime + 2.5) return -1;
    return match;
  }

  const gap = next.startTime - matched.endTime;
  if (
    gap >= INSTRUMENTAL_GAP_THRESHOLD_SEC &&
    currentTime > matched.endTime + POST_BREAK_TAIL_HOLD_SEC
  ) {
    return -1;
  }

  return match;
}
