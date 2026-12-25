/**
 * TTML & KPoe JSON Lyrics Parser for MusicXO.
 *
 * Adapted from YouLy+ (`ibratabian17/YouLyPlus`, src/lib/parser.js & src/background/utils/dataParser.js)
 * Licensed under the Apache License, Version 2.0 (the "License");
 * https://github.com/ibratabian17/YouLyPlus/blob/main/LICENSE
 *
 * Modifications for MusicXO:
 * - Ported to TypeScript targeting MusicXO's seconds-based LyricLine / LyricWord schema.
 * - Removed Chrome-extension globals, HTML/DOM formatting markup, and SponsorBlock coupling.
 * - Extracted structured track metadata (title, artist, album, duration, max line end) for strict matching.
 */

import { LyricLine, LyricWord, LyricsResult } from '../../types/music';
import { LyricsProviderId } from './types';

export interface ParsedExternalLyricsBundle {
  result: LyricsResult;
  metadata: {
    title?: string;
    artist?: string;
    album?: string;
    durationSec?: number;
    inferredMaxTimeSec?: number;
    language?: string;
    sourceUrl?: string;
  };
  hasPrebuiltRomanization: boolean;
}

const MUSICAL_NOISE_RE = /^[♪♫\s]+$/;

function stripNs(name: string): string {
  const idx = name.lastIndexOf(':');
  return idx !== -1 ? name.slice(idx + 1) : name;
}

function getAttr(el: Element | null, ...names: string[]): string | null {
  if (!el) return null;
  for (const name of names) {
    const val = el.getAttribute(name);
    if (val !== null && val !== undefined && val !== '') return val;
  }
  if (el.attributes) {
    const locals = names.map((n) => stripNs(n).toLowerCase());
    for (let i = 0; i < el.attributes.length; i++) {
      const attr = el.attributes[i];
      if (!attr) continue;
      const attrLocal = stripNs(attr.localName || attr.name).toLowerCase();
      if (locals.includes(attrLocal) || locals.includes(attr.name.toLowerCase())) {
        if (attr.value) return attr.value;
      }
    }
  }
  return null;
}

function getElementsByLocal(root: Document | Element | null, localTarget: string): Element[] {
  if (!root) return [];
  const target = localTarget.toLowerCase();
  const out: Element[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 1) {
      const el = node as Element;
      const name = stripNs(el.localName || el.nodeName || '').toLowerCase();
      if (target === '*' || name === target) {
        out.push(el);
      }
    }
    const children = node.childNodes;
    if (children) {
      for (let i = 0; i < children.length; i++) {
        walk(children[i]);
      }
    }
  };
  if ('documentElement' in root && root.documentElement) {
    walk(root.documentElement);
  } else {
    walk(root as Element);
  }
  return out;
}

function getDirectChildrenByLocal(parent: Element | null, localTarget: string): Element[] {
  if (!parent || !parent.childNodes) return [];
  const target = localTarget.toLowerCase();
  const out: Element[] = [];
  for (let i = 0; i < parent.childNodes.length; i++) {
    const child = parent.childNodes[i];
    if (child && child.nodeType === 1) {
      const el = child as Element;
      const local = stripNs(el.localName || el.nodeName || '').toLowerCase();
      if (local === target) out.push(el);
    }
  }
  return out;
}

export function parseAppleTimestampMs(timeStr: string | null | undefined, defaultVal = -1): number {
  if (timeStr === null || timeStr === undefined) return defaultVal;
  const raw = String(timeStr).trim();
  if (!raw) return defaultVal;

  if (/^[+-]?\d+(?:\.\d+)?ms$/i.test(raw)) {
    const ms = parseFloat(raw);
    return Number.isFinite(ms) ? Math.trunc(ms) : defaultVal;
  }

  if (/^[+-]?\d+(?:\.\d+)?s$/i.test(raw)) {
    const sec = parseFloat(raw);
    return Number.isFinite(sec) ? Math.trunc(sec * 1000) : defaultVal;
  }

  const parts = raw.split(':');
  if (parts.length >= 4) return defaultVal;

  let hours = 0;
  let mins = 0;
  let secsStr = parts[0];

  if (parts.length === 2) {
    mins = parseInt(parts[0], 10) || 0;
    secsStr = parts[1];
  } else if (parts.length === 3) {
    hours = parseInt(parts[0], 10) || 0;
    mins = parseInt(parts[1], 10) || 0;
    secsStr = parts[2];
  }

  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)/.test(secsStr.trim())) {
    return defaultVal;
  }
  const secs = parseFloat(secsStr);
  if (!Number.isFinite(secs)) return defaultVal;

  return hours * 3600000 + mins * 60000 + Math.trunc(secs * 1000);
}

function normalizeDurationSec(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    // Distinguish milliseconds (> 36000 unlikely seconds for a song) vs seconds
    return val > 5000 ? Math.round((val / 1000) * 100) / 100 : val;
  }
  if (typeof val === 'string' && val.trim()) {
    const ms = parseAppleTimestampMs(val, -1);
    if (ms > 0) return ms / 1000;
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      return num > 5000 ? num / 1000 : num;
    }
  }
  return undefined;
}

function extractNodeText(node: Node | null, skipBg = false): string {
  if (!node) return '';
  if (node.nodeType === 3 || node.nodeType === 4) {
    return node.nodeValue || '';
  }
  if (node.nodeType !== 1) return '';
  const el = node as Element;
  if (skipBg && stripNs(el.localName || el.nodeName || '').toLowerCase() === 'span' && getAttr(el, 'role') === 'x-bg') {
    return '';
  }
  let out = '';
  for (let i = 0; i < el.childNodes.length; i++) {
    out += extractNodeText(el.childNodes[i], skipBg);
  }
  return out;
}

interface RawSpanToken {
  text: string;
  timeMs: number;
  endTimeMs: number;
  isBackground: boolean;
  isWhitespace: boolean;
}

function parseParagraphSpans(p: Element, effectiveOffsetMs: number): RawSpanToken[] {
  const tokens: RawSpanToken[] = [];

  const walk = (node: Element, inBg: boolean) => {
    for (let i = 0; i < node.childNodes.length; i++) {
      const child = node.childNodes[i];
      if (!child) continue;

      if (child.nodeType === 3 || child.nodeType === 4) {
        const val = child.nodeValue || '';
        if (!val || /^[ \t]*[\r\n]+[ \t\r\n]*$/.test(val)) continue;
        // Preserve pure inter-span spaces so word-by-word tokens keep spaces
        if (/^\s+$/.test(val) && tokens.length > 0) {
          tokens.push({
            text: val,
            timeMs: -1,
            endTimeMs: -1,
            isBackground: inBg,
            isWhitespace: true,
          });
        }
        continue;
      }

      if (child.nodeType !== 1) continue;
      const el = child as Element;
      const tag = stripNs(el.localName || el.nodeName || '').toLowerCase();
      if (tag !== 'span') continue;

      const role = getAttr(el, 'role');
      if (role === 'x-bg') {
        const innerSpans = getDirectChildrenByLocal(el, 'span');
        if (innerSpans.length > 0) {
          walk(el, true);
          continue;
        }
      }

      const beginAttr = getAttr(el, 'begin');
      const endAttr = getAttr(el, 'end');
      const durAttr = getAttr(el, 'dur');
      const rawBegin = parseAppleTimestampMs(beginAttr, -1);
      let rawEnd = parseAppleTimestampMs(endAttr, -1);
      if (rawEnd === -1 && rawBegin !== -1 && durAttr) {
        const d = parseAppleTimestampMs(durAttr, -1);
        if (d !== -1) rawEnd = rawBegin + d;
      }
      const beginMs = rawBegin !== -1 ? Math.max(0, rawBegin + effectiveOffsetMs) : -1;
      const endMs = rawEnd !== -1 ? Math.max(beginMs, rawEnd + effectiveOffsetMs) : -1;
      const text = extractNodeText(el, false);
      if (!text) continue;

      tokens.push({
        text,
        timeMs: beginMs,
        endTimeMs: endMs,
        isBackground: inBg || role === 'x-bg',
        isWhitespace: beginMs === -1 && endMs === -1,
      });
    }
  };

  walk(p, false);
  return tokens;
}

function collapseTokensToWords(tokens: RawSpanToken[]): LyricWord[] {
  const words: LyricWord[] = [];
  for (const tok of tokens) {
    if (tok.isWhitespace) {
      if (words.length > 0) {
        words[words.length - 1].text += tok.text;
      }
      continue;
    }
    if (tok.timeMs < 0) continue;
    const tSec = Math.round(tok.timeMs) / 1000;
    const eSec = tok.endTimeMs >= tok.timeMs ? Math.round(tok.endTimeMs) / 1000 : undefined;
    words.push({
      time: tSec,
      ...(eSec !== undefined ? { endTime: eSec } : {}),
      text: tok.text,
    });
  }
  return words;
}

/**
 * Parses Apple Music / Unison TTML XML into MusicXO's structured LyricsResult bundle.
 */
export function parseAppleTTMLToLyrics(
  ttml: string,
  provider: LyricsProviderId,
  fallbackMeta: {
    title?: string;
    artist?: string;
    album?: string;
    durationSec?: number;
    sourceUrl?: string;
  } = {}
): ParsedExternalLyricsBundle | null {
  if (!ttml || typeof ttml !== 'string' || typeof DOMParser === 'undefined') return null;

  let doc: Document;
  try {
    const parser = new DOMParser();
    doc = parser.parseFromString(ttml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) {
      return null;
    }
  } catch {
    return null;
  }

  const root = doc.documentElement;
  if (!root) return null;

  const rawTiming = getAttr(root, 'timing') || '';
  const bodyEl = getElementsByLocal(root, 'body')[0];
  if (!bodyEl) return null;

  const headEl = getElementsByLocal(root, 'head')[0];
  let title = fallbackMeta.title;
  let artist = fallbackMeta.artist;
  let album = fallbackMeta.album;
  let lyricOffsetMs = 0;

  // Read embedded transliterations (e.g. <transliteration lang="en-Latn"><text for="L1">...</text>)
  const translitByLineKey = new Map<string, { text: string; words?: LyricWord[] }>();

  if (headEl) {
    const titleEl = getElementsByLocal(headEl, 'title')[0];
    const parsedTitle = titleEl ? extractNodeText(titleEl).trim() : '';
    if (parsedTitle) title = parsedTitle;

    const metaNodes = getElementsByLocal(headEl, 'meta');
    for (const m of metaNodes) {
      const k = (getAttr(m, 'key') || '').toLowerCase();
      const v = getAttr(m, 'value') || extractNodeText(m).trim();
      if (!v) continue;
      if (k === 'title' && !parsedTitle) title = v;
      else if (k === 'artists' || k === 'artist') artist = v;
      else if (k === 'album') album = v;
    }

    const offsetNodes = getElementsByLocal(headEl, '*');
    for (const n of offsetNodes) {
      const off = getAttr(n, 'lyricOffset');
      const role = (getAttr(n, 'role') || '').toLowerCase();
      if (off && role !== 'spatial') {
        const ms = parseAppleTimestampMs(off, 0);
        if (ms !== 0) {
          lyricOffsetMs = ms;
          break;
        }
      }
    }

    // Extract Roman/Latin transliteration tracks if Apple Music provided them
    const translitNodes = getElementsByLocal(headEl, 'transliteration');
    for (const tNode of translitNodes) {
      const tLang = (getAttr(tNode, 'lang') || '').toLowerCase();
      // Only take Latin transliterations
      if (tLang && !tLang.includes('latn') && !tLang.startsWith('en') && !tLang.includes('roman')) {
        continue;
      }
      const textEls = getElementsByLocal(tNode, 'text');
      for (const tel of textEls) {
        const forKey = getAttr(tel, 'for');
        if (!forKey) continue;
        const tokens = parseParagraphSpans(tel, lyricOffsetMs);
        const words = collapseTokensToWords(tokens);
        const lineText = words.length > 0
          ? words.map((w) => w.text).join('').replace(/[ \t]+/g, ' ').trim()
          : extractNodeText(tel, false).replace(/\s+/g, ' ').trim();
        if (lineText && !translitByLineKey.has(forKey)) {
          translitByLineKey.set(forKey, { text: lineText, words: words.length > 0 ? words : undefined });
        }
      }
    }
  }

  const bodyDurMs = parseAppleTimestampMs(getAttr(bodyEl, 'dur'), -1);
  const pNodes = getElementsByLocal(bodyEl, 'p');
  if (pNodes.length === 0) return null;

  const syncedLines: LyricLine[] = [];
  const plainLines: string[] = [];
  let hasAnyWordTiming = false;
  let hasAnyLineTiming = false;
  let hasPrebuiltRomanization = false;
  let maxEndTimeSec = 0;

  for (const p of pNodes) {
    const key = getAttr(p, 'key') || '';
    const pBeginRaw = parseAppleTimestampMs(getAttr(p, 'begin'), -1);
    let pEndRaw = parseAppleTimestampMs(getAttr(p, 'end'), -1);
    if (pEndRaw === -1 && pBeginRaw !== -1) {
      const durAttr = getAttr(p, 'dur');
      if (durAttr) {
        const d = parseAppleTimestampMs(durAttr, -1);
        if (d !== -1) pEndRaw = pBeginRaw + d;
      }
    }

    const tokens = parseParagraphSpans(p, lyricOffsetMs);
    let words = collapseTokensToWords(tokens);

    let lineText = words.length > 0
      ? words.map((w) => w.text).join('').replace(/[ \t]+/g, ' ').trim()
      : extractNodeText(p, false).replace(/\s+/g, ' ').trim();

    if (!lineText || MUSICAL_NOISE_RE.test(lineText)) continue;

    // Prefer Latin transliteration if TTML metadata shipped one
    const translit = key ? translitByLineKey.get(key) : undefined;
    if (translit && translit.text) {
      lineText = translit.text;
      if (translit.words && translit.words.length > 0) {
        words = translit.words;
      }
      hasPrebuiltRomanization = true;
    }

    let lineStartMs = pBeginRaw !== -1 ? Math.max(0, pBeginRaw + lyricOffsetMs) : -1;
    let lineEndMs = pEndRaw !== -1 ? Math.max(lineStartMs, pEndRaw + lyricOffsetMs) : -1;

    if (words.length > 0) {
      hasAnyWordTiming = true;
      if (lineStartMs === -1) lineStartMs = Math.round(words[0].time * 1000);
      const lastW = words[words.length - 1];
      if (lineEndMs === -1 && lastW.endTime !== undefined) {
        lineEndMs = Math.round(lastW.endTime * 1000);
      }
    }

    plainLines.push(lineText);

    if (lineStartMs !== -1 && (!/none/i.test(rawTiming))) {
      hasAnyLineTiming = true;
      const timeSec = Math.round(lineStartMs) / 1000;
      const endSec = lineEndMs >= lineStartMs ? Math.round(lineEndMs) / 1000 : undefined;
      if ((endSec ?? timeSec) > maxEndTimeSec) {
        maxEndTimeSec = endSec ?? timeSec;
      }
      syncedLines.push({
        time: timeSec,
        ...(endSec !== undefined ? { endTime: endSec } : {}),
        text: lineText,
        ...(words.length > 0 ? { words } : {}),
      });
    }
  }

  syncedLines.sort((a, b) => a.time - b.time);
  for (let i = 0; i < syncedLines.length - 1; i++) {
    if (syncedLines[i].endTime === undefined) {
      syncedLines[i].endTime = syncedLines[i + 1].time;
    }
  }

  const plainText = plainLines.join('\n').trim() || undefined;
  const syncMode = syncedLines.length > 0
    ? (hasAnyWordTiming || /word/i.test(rawTiming) ? 'word' : 'line')
    : plainText
    ? 'plain'
    : 'none';

  if (syncMode === 'none') return null;

  const extDurationSec = bodyDurMs > 0 ? bodyDurMs / 1000 : undefined;
  const durationSec = extDurationSec ?? fallbackMeta.durationSec;

  return {
    result: {
      synced: hasAnyLineTiming ? syncedLines : [],
      plain: plainText,
      syncMode,
      provider,
      matchedTitle: title,
      matchedArtist: artist,
      duration: durationSec,
      ...(fallbackMeta.sourceUrl ? { sourceUrl: fallbackMeta.sourceUrl } : {}),
    },
    metadata: {
      title,
      artist,
      album,
      durationSec: extDurationSec,
      inferredMaxTimeSec: maxEndTimeSec > 0 ? maxEndTimeSec : undefined,
      language: getAttr(root, 'lang') || undefined,
      sourceUrl: fallbackMeta.sourceUrl,
    },
    hasPrebuiltRomanization,
  };
}

/**
 * Parses KPoe / Lyrics+ v2 JSON payload into MusicXO's structured LyricsResult bundle.
 */
export function parseKPoeJsonToLyrics(
  data: any,
  provider: LyricsProviderId = 'kpoe',
  fallbackMeta: {
    title?: string;
    artist?: string;
    album?: string;
    durationSec?: number;
  } = {}
): ParsedExternalLyricsBundle | null {
  if (!data || !Array.isArray(data.lyrics) || data.lyrics.length === 0) {
    return null;
  }

  const meta = data.metadata || {};
  const rawType = String(data.type || '').toUpperCase();
  const syncedLines: LyricLine[] = [];
  const plainLines: string[] = [];
  let hasWordWords = false;
  let hasPrebuiltRomanization = false;
  let maxEndTimeSec = 0;

  for (const item of data.lyrics) {
    if (!item || typeof item !== 'object') continue;
    const rawText = typeof item.text === 'string' ? item.text.trim() : '';
    if (!rawText || MUSICAL_NOISE_RE.test(rawText)) continue;

    // Check prebuilt Latin transliteration inside KPoe line object
    let chosenText = rawText;
    let chosenTranslitSyls: any[] | null = null;
    if (item.transliteration?.text && typeof item.transliteration.text === 'string') {
      chosenText = item.transliteration.text.trim();
      if (Array.isArray(item.transliteration.syllabus)) {
        chosenTranslitSyls = item.transliteration.syllabus;
      }
      hasPrebuiltRomanization = true;
    }

    const startMs = Number(item.time);
    const durMs = Number(item.duration);
    const validStartMs = Number.isFinite(startMs) && startMs >= 0 ? startMs : -1;
    const validDurMs = Number.isFinite(durMs) && durMs > 0 ? durMs : 0;

    let words: LyricWord[] | undefined;
    const rawSyls = Array.isArray(item.syllabus) ? item.syllabus : [];
    if (rawSyls.length > 0 && rawType !== 'LINE' && rawType !== 'NONE') {
      const builtWords: LyricWord[] = [];
      for (let i = 0; i < rawSyls.length; i++) {
        const s = rawSyls[i];
        if (!s) continue;
        const wText = chosenTranslitSyls?.[i]?.text || s.romanizedText || s.text || '';
        const wTimeMs = Number(s.time);
        const wDurMs = Number(s.duration);
        if (!wText || !Number.isFinite(wTimeMs) || wTimeMs < 0) continue;

        const tSec = Math.round(wTimeMs) / 1000;
        const eSec = Number.isFinite(wDurMs) && wDurMs > 0
          ? Math.round(wTimeMs + wDurMs) / 1000
          : undefined;
        builtWords.push({
          time: tSec,
          ...(eSec !== undefined ? { endTime: eSec } : {}),
          text: String(wText),
        });
      }
      if (builtWords.length > 0) {
        words = builtWords;
        hasWordWords = true;
      }
    }

    plainLines.push(chosenText);

    if (validStartMs >= 0 && rawType !== 'NONE') {
      const timeSec = Math.round(validStartMs) / 1000;
      const endSec = validDurMs > 0 ? Math.round(validStartMs + validDurMs) / 1000 : undefined;
      if ((endSec ?? timeSec) > maxEndTimeSec) {
        maxEndTimeSec = endSec ?? timeSec;
      }
      syncedLines.push({
        time: timeSec,
        ...(endSec !== undefined ? { endTime: endSec } : {}),
        text: chosenText,
        ...(words ? { words } : {}),
      });
    }
  }

  syncedLines.sort((a, b) => a.time - b.time);
  for (let i = 0; i < syncedLines.length - 1; i++) {
    if (syncedLines[i].endTime === undefined) {
      syncedLines[i].endTime = syncedLines[i + 1].time;
    }
  }

  const plainText = plainLines.join('\n').trim() || undefined;
  const syncMode = syncedLines.length > 0
    ? (hasWordWords ? 'word' : 'line')
    : plainText
    ? 'plain'
    : 'none';

  if (syncMode === 'none') return null;

  const extDurationSec =
    normalizeDurationSec(meta.durationMs) ??
    normalizeDurationSec(meta.duration) ??
    normalizeDurationSec(meta.totalDuration);
  const durationSec = extDurationSec ?? fallbackMeta.durationSec;

  const title = (typeof meta.title === 'string' && meta.title.trim()) || fallbackMeta.title;
  const artist = (typeof meta.artist === 'string' && meta.artist.trim()) || fallbackMeta.artist;
  const album = (typeof meta.album === 'string' && meta.album.trim()) || fallbackMeta.album;
  const sourceUrl = typeof meta.sourceUrl === 'string' ? meta.sourceUrl : undefined;

  return {
    result: {
      synced: syncedLines,
      plain: plainText,
      syncMode,
      provider,
      matchedTitle: title,
      matchedArtist: artist,
      duration: durationSec,
      ...(sourceUrl ? { sourceUrl } : {}),
    },
    metadata: {
      title,
      artist,
      album,
      durationSec: extDurationSec,
      inferredMaxTimeSec: maxEndTimeSec > 0 ? maxEndTimeSec : undefined,
      language: typeof meta.language === 'string' ? meta.language : undefined,
      sourceUrl,
    },
    hasPrebuiltRomanization,
  };
}
