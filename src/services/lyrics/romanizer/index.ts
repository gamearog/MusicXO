/**
 * Unified Lyrics Romanisation Orchestrator for MusicXO.
 *
 * Ensures displayed lyrics are readable in Latin/Roman script (never translating into English),
 * preserving exact line & word-level timestamps and original Punjabi/Haryanvi/Hindi vocabulary.
 * Uses local offline Gurmukhi & Devanagari engines first; includes phonetic-only fallback for other
 * non-Latin scripts cleanly guarded against rate limits or AbortSignal cancellation.
 */

import { LyricLine, LyricWord, LyricsResult } from '../../../types/music';
import { GurmukhiRomanizer } from './gurmukhiRomanizer';
import { DevanagariRomanizer } from './devanagariRomanizer';
import {
  DEVANAGARI_RE,
  GURMUKHI_RE,
  detectDominantScriptLabel,
  hasDevanagari,
  hasGurmukhi,
  hasNonLatinScript,
  stripAcademicDiacritics,
} from './scriptDetector';

// Basic offline phonetic map for Cyrillic characters (prevents blocking on external network calls)
const CYRILLIC_BASIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function romanizeCyrillicOffline(text: string): string {
  return Array.from(text)
    .map((ch) => {
      const lower = ch.toLowerCase();
      const mapped = CYRILLIC_BASIC[lower];
      if (mapped === undefined) return ch;
      return ch !== lower && mapped ? mapped.charAt(0).toUpperCase() + mapped.slice(1) : mapped;
    })
    .join('');
}

function capitalizeSentenceStart(text: string): string {
  const t = text.replace(/[ \t]{2,}/g, ' ').trim();
  if (!t) return '';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Romanizes any single line synchronously using local Indic/Cyrillic engines.
 */
export function romanizeTextLocal(text: string): string {
  if (!text) return '';
  let current = text;

  if (hasGurmukhi(current)) {
    current = GurmukhiRomanizer.romanizeLine(current);
  }
  if (hasDevanagari(current)) {
    current = DevanagariRomanizer.romanizeLine(current);
  }
  if (/[\u0400-\u04FF]/.test(current)) {
    current = romanizeCyrillicOffline(current);
  }

  // Defensive post-check: ensure no Gurmukhi or Devanagari codepoints ever survive local pass
  if (GURMUKHI_RE.test(current) || DEVANAGARI_RE.test(current)) {
    current = current.replace(/[\u0900-\u097F\u0A00-\u0A7F]+/g, '');
  }

  return capitalizeSentenceStart(stripAcademicDiacritics(current));
}

function romanizeWordsLocal(words: LyricWord[]): LyricWord[] {
  let out = words;
  const joined = out.map((w) => w.text).join('');
  if (hasGurmukhi(joined)) {
    out = GurmukhiRomanizer.romanizeWords(out);
  }
  if (hasDevanagari(out.map((w) => w.text).join(''))) {
    out = DevanagariRomanizer.romanizeWords(out);
  }
  return out.map((w) => ({
    ...w,
    text: stripAcademicDiacritics(w.text),
  }));
}

/**
 * Best-effort phonetic-only transliteration (`dt=rm` ONLY — never `dt=t` English translation)
 * for non-Gurmukhi/non-Devanagari scripts (e.g. Shahmukhi Punjabi, Tamil, Telugu, Japanese, Korean).
 */
async function fetchPhoneticOnlyTransliteration(
  lines: string[],
  signal?: AbortSignal
): Promise<string[] | null> {
  if (lines.length === 0 || signal?.aborted) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const out = [...lines];
    const batchSize = 35;

    for (let i = 0; i < lines.length; i += batchSize) {
      if (controller.signal.aborted) break;
      const chunk = lines.slice(i, i + batchSize).map((s) => s.replace(/[\r\n]+/g, ' ').trim());
      const q = chunk.join('\n');
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=rm&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) continue;

      const data = await res.json();
      // Strictly read index [3] (phonetic reading) ONLY — never [0] (translation)
      const rom = Array.isArray(data?.[0])
        ? data[0].map((seg: any) => (typeof seg?.[3] === 'string' ? seg[3] : '')).join('')
        : '';

      if (!rom.trim()) continue;

      const splitParts = rom.split('\n');
      if (splitParts.length === chunk.length) {
        for (let j = 0; j < chunk.length; j++) {
          const cleaned = capitalizeSentenceStart(stripAcademicDiacritics(splitParts[j] || ''));
          if (cleaned && !hasNonLatinScript(cleaned)) {
            out[i + j] = cleaned;
          }
        }
      }
    }

    return out;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Ensures any verified LyricsResult (synced line/word or plain) uses Roman/Latin script
 * while preserving original timestamps, word segmentation, and vocabulary without translation.
 */
export async function ensureRomanizedLyricsResult(
  result: LyricsResult,
  signal?: AbortSignal
): Promise<LyricsResult> {
  const sampleText =
    result.synced.length > 0
      ? result.synced.map((l) => l.text).join('\n')
      : result.plain || '';

  if (!hasNonLatinScript(sampleText)) {
    return result;
  }

  const originalScript = detectDominantScriptLabel(sampleText);

  // 1. Apply local offline phonetic romanisation to synced lines & word timings + plain text
  let nextSynced: LyricLine[] = result.synced.map((line) => {
    if (line.isBreak) return { ...line };
    const nextWords = line.words && line.words.length > 0 ? romanizeWordsLocal(line.words) : undefined;
    const nextText = nextWords
      ? capitalizeSentenceStart(nextWords.map((w) => w.text).join(''))
      : romanizeTextLocal(line.text);
    return {
      ...line,
      text: nextText || line.text,
      ...(nextWords ? { words: nextWords } : {}),
    };
  });

  let nextPlain: string | undefined = result.plain
    ? result.plain
        .split('\n')
        .map((l) => (l.trim() ? romanizeTextLocal(l) : ''))
        .join('\n')
        .trim()
    : undefined;

  // 2. If another non-Latin script (e.g. Shahmukhi/Arabic, Tamil, Telugu, CJK) remains, run guarded phonetic-only fallback
  const remainingSample =
    nextSynced.length > 0 ? nextSynced.map((l) => l.text).join('\n') : nextPlain || '';

  if (hasNonLatinScript(remainingSample) && !signal?.aborted) {
    if (nextSynced.length > 0) {
      const targetIndices: number[] = [];
      const targetTexts: string[] = [];
      nextSynced.forEach((line, idx) => {
        if (!line.isBreak && hasNonLatinScript(line.text)) {
          targetIndices.push(idx);
          targetTexts.push(line.text);
        }
      });

      const translit = await fetchPhoneticOnlyTransliteration(targetTexts, signal);
      if (translit) {
        nextSynced = nextSynced.map((line, idx) => {
          const pos = targetIndices.indexOf(idx);
          if (pos === -1 || !translit[pos]) return line;
          return {
            ...line,
            text: translit[pos],
            // If line-level external transliteration replaced non-Indic word tokens, clear mismatched source word script
            words: undefined,
          };
        });
      }
      // If any line lost words on external fallback, keep accurate syncMode ('line' vs 'word')
    } else if (nextPlain) {
      const plainLines = nextPlain.split('\n');
      const idxMap: number[] = [];
      const textList: string[] = [];
      plainLines.forEach((l, idx) => {
        if (hasNonLatinScript(l)) {
          idxMap.push(idx);
          textList.push(l);
        }
      });
      const translit = await fetchPhoneticOnlyTransliteration(textList, signal);
      if (translit) {
        idxMap.forEach((origIdx, pos) => {
          if (translit[pos]) plainLines[origIdx] = translit[pos];
        });
        nextPlain = plainLines.join('\n').trim();
      }
    }
  }

  const stillHasWords = nextSynced.some((l) => l.words && l.words.length > 0);
  const nextSyncMode =
    nextSynced.length > 0 ? (stillHasWords ? 'word' : 'line') : nextPlain ? 'plain' : 'none';

  return {
    ...result,
    synced: nextSynced,
    plain:
      nextPlain ||
      (nextSynced.length > 0
        ? nextSynced
            .filter((l) => !l.isBreak)
            .map((l) => l.text)
            .join('\n')
            .trim()
        : undefined),
    syncMode: nextSyncMode,
    romanized: true,
    originalScript,
  };
}
