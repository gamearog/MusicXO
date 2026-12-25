import { LyricLine, LyricWord, LyricsSyncMode } from '../../types/music';

const LINE_PREFIX_TAG_RE = /^((?:\[\d{1,3}:\d{2}(?:[.:]\d{1,4})?\]\s*)+)/;
const SINGLE_BRACKET_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,4}))?\]/g;
const INLINE_WORD_TAG_RE = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,4}))?>/g;
const METADATA_LINE_RE = /^\[(ti|ar|al|au|by|la|length|re|ve|tool|id|encoding|hash|sign):/i;
const OFFSET_TAG_RE = /^\[offset:\s*([+-]?\d+)\s*\]$/i;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

function normalizeRawText(raw: string): string {
  let text = raw.trim();
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    text = text.slice(1, -1);
  }
  text = text
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\n')
    .replace(/\\t/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
  return decodeHtmlEntities(text);
}

function toSeconds(minStr: string, secStr: string, fracStr?: string): number | null {
  const minutes = parseInt(minStr, 10);
  const seconds = parseInt(secStr, 10);
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || seconds >= 60) {
    return null;
  }
  let frac = 0;
  if (fracStr) {
    if (fracStr.length === 1) frac = parseInt(fracStr, 10) / 10;
    else if (fracStr.length === 2) frac = parseInt(fracStr, 10) / 100;
    else if (fracStr.length === 3) frac = parseInt(fracStr, 10) / 1000;
    else frac = parseInt(fracStr.slice(0, 4), 10) / 10000;
  }
  return Math.round((minutes * 60 + seconds + frac) * 1000) / 1000;
}

/**
 * Strips ONLY valid LRC/Enhanced-LRC timestamp tags (`[mm:ss.xx]` and `<mm:ss.xx>`)
 * while preserving literal parenthesized text such as `(12:30)` and spacing between words.
 */
export function stripTimestampTags(text: string): string {
  if (!text) return '';
  return text
    .replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,4})?\]/g, ' ')
    .replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,4})?>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function parseEnhancedWords(body: string, offsetSec: number): { cleanText: string; words?: LyricWord[] } {
  INLINE_WORD_TAG_RE.lastIndex = 0;
  const firstMatch = INLINE_WORD_TAG_RE.exec(body);
  if (!firstMatch) {
    return { cleanText: stripTimestampTags(body) };
  }

  INLINE_WORD_TAG_RE.lastIndex = 0;
  const words: LyricWord[] = [];
  let match: RegExpExecArray | null;
  const tokens: { time: number; start: number; endOfTag: number }[] = [];

  while ((match = INLINE_WORD_TAG_RE.exec(body)) !== null) {
    const t = toSeconds(match[1], match[2], match[3]);
    if (t !== null) {
      tokens.push({
        time: Math.max(0, Math.round((t - offsetSec) * 1000) / 1000),
        start: match.index,
        endOfTag: match.index + match[0].length,
      });
    }
  }

  if (tokens.length === 0) {
    return { cleanText: stripTimestampTags(body) };
  }

  for (let i = 0; i < tokens.length; i++) {
    const segStart = tokens[i].endOfTag;
    const segEnd = i + 1 < tokens.length ? tokens[i + 1].start : body.length;
    const segText = body.slice(segStart, segEnd).replace(/[ \t]+/g, ' ');
    if (segText.trim()) {
      words.push({
        time: tokens[i].time,
        endTime: i + 1 < tokens.length ? tokens[i + 1].time : undefined,
        text: segText,
      });
    }
  }

  const reconstructed = words.map(w => w.text).join('').replace(/[ \t]+/g, ' ').trim();
  const cleanText = reconstructed || stripTimestampTags(body);
  return {
    cleanText,
    words: words.length > 0 ? words : undefined,
  };
}

/**
 * Clean-room LRC / Enhanced-LRC parser.
 * - Pre-scans `[offset:+/-ms]` globally across the file (standard LRC: positive delays shift display earlier).
 * - Handles multi-tag chorus lines `[00:12.00] [00:45.00] Chorus`.
 * - Extracts inline `<mm:ss.xx>` word timings when present without mangling spacing.
 * - Preserves instrumental break markers between sung lines so stale lines clear during solos.
 */
export function parseLrc(rawLrc: string): LyricLine[] {
  if (!rawLrc || typeof rawLrc !== 'string') return [];

  const normalized = normalizeRawText(rawLrc);
  const rawLines = normalized.split('\n');

  // Global pre-pass for [offset:...] tag
  let offsetSec = 0;
  for (const l of rawLines) {
    const m = l.trim().match(OFFSET_TAG_RE);
    if (m) {
      offsetSec = (parseInt(m[1], 10) || 0) / 1000;
      break;
    }
  }

  const parsed: LyricLine[] = [];

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (OFFSET_TAG_RE.test(line) || METADATA_LINE_RE.test(line)) continue;

    const prefixMatch = line.match(LINE_PREFIX_TAG_RE);
    if (!prefixMatch) continue;

    const prefixBlock = prefixMatch[1];
    const body = line.slice(prefixBlock.length).trim();

    SINGLE_BRACKET_TAG_RE.lastIndex = 0;
    const timestamps: number[] = [];
    let tagMatch: RegExpExecArray | null;
    while ((tagMatch = SINGLE_BRACKET_TAG_RE.exec(prefixBlock)) !== null) {
      const sec = toSeconds(tagMatch[1], tagMatch[2], tagMatch[3]);
      if (sec !== null) {
        timestamps.push(Math.max(0, Math.round((sec - offsetSec) * 1000) / 1000));
      }
    }

    if (timestamps.length === 0) continue;

    if (!body) {
      // Represent instrumental pause marker cleanly
      for (const time of timestamps) {
        parsed.push({ time, text: '', isBreak: true });
      }
      continue;
    }

    const { cleanText, words } = parseEnhancedWords(body, offsetSec);
    if (!cleanText) continue;

    for (const time of timestamps) {
      parsed.push({
        time,
        text: cleanText,
        ...(words ? { words } : {}),
      });
    }
  }

  if (parsed.length === 0) return [];

  parsed.sort((a, b) => {
    if (a.time !== b.time) return a.time - b.time;
    // Place breaks before text lines at identical timestamp so non-empty text wins cleanly
    if (a.isBreak && !b.isBreak) return -1;
    if (!a.isBreak && b.isBreak) return 1;
    return 0;
  });

  // Clean trailing/redundant break markers and exact duplicates
  const cleaned: LyricLine[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i];
    if (item.isBreak) {
      const prev = cleaned[cleaned.length - 1];
      if (!prev || prev.isBreak) continue;
    }
    const prev = cleaned[cleaned.length - 1];
    if (prev && Math.abs(prev.time - item.time) <= 0.005 && prev.text === item.text && Boolean(prev.isBreak) === Boolean(item.isBreak)) {
      continue;
    }
    cleaned.push(item);
  }

  while (cleaned.length > 0 && cleaned[cleaned.length - 1].isBreak) {
    cleaned.pop();
  }

  // Require at least one actual text line to consider LRC valid
  const hasVocalLine = cleaned.some(l => !l.isBreak && l.text.trim().length > 0);
  if (!hasVocalLine) return [];

  // Populate endTime for line spans
  for (let i = 0; i < cleaned.length - 1; i++) {
    cleaned[i].endTime = cleaned[i + 1].time;
  }

  return cleaned;
}

export function detectSyncMode(synced: LyricLine[], plain?: string): LyricsSyncMode {
  if (synced.length > 0) {
    return synced.some(l => l.words && l.words.length > 0) ? 'word' : 'line';
  }
  if (plain && plain.trim().length > 0) {
    return 'plain';
  }
  return 'none';
}
