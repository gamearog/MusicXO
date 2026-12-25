import { LyricsResult } from '../../../types/music';

export const GURMUKHI_RE = /[\u0A00-\u0A7F]/;
export const DEVANAGARI_RE = /[\u0900-\u097F]/;
export const ARABIC_SHAHMUKHI_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
export const CYRILLIC_RE = /[\u0400-\u04FF]/;
export const NON_LATIN_SCRIPT_RE = /[^\p{Script=Latin}\p{M}\p{N}\p{P}\p{S}\p{Cf}\s]/u;

export function hasGurmukhi(text: string): boolean {
  return Boolean(text && GURMUKHI_RE.test(text));
}

export function hasDevanagari(text: string): boolean {
  return Boolean(text && DEVANAGARI_RE.test(text));
}

export function hasNonLatinScript(text: string): boolean {
  return Boolean(text && NON_LATIN_SCRIPT_RE.test(text));
}

export function isLyricsResultLatinCompliant(result: LyricsResult | null | undefined): boolean {
  if (!result) return false;
  const sample =
    result.synced.length > 0
      ? result.synced.map((l) => l.text).join('\n')
      : result.plain || '';
  if (!sample.trim()) return false;
  return !hasNonLatinScript(sample);
}

export function detectDominantScriptLabel(text: string): string {
  if (hasGurmukhi(text)) return 'Gurmukhi';
  if (hasDevanagari(text)) return 'Devanagari';
  if (ARABIC_SHAHMUKHI_RE.test(text)) return 'Arabic/Shahmukhi';
  if (CYRILLIC_RE.test(text)) return 'Cyrillic';
  return hasNonLatinScript(text) ? 'Non-Latin' : 'Latin';
}

/**
 * Normalizes ISO/IAST academic diacritics (macrons & underdots) into plain natural English/Latin
 * alphabets (a-z, A-Z) while preserving punctuation, apostrophes, hyphens, and whitespace.
 */
export function stripAcademicDiacritics(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
}
