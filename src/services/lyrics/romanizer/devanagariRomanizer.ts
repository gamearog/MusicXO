/**
 * Dialect-Aware Offline Devanagari (Hindi & Haryanvi) Romaniser for MusicXO.
 *
 * Adapted from YouLy+ (`ibratabian17/YouLyPlus`, src/background/services/romanization/devanagariRomanizer.js)
 * Licensed under the Apache License, Version 2.0 (the "License");
 * https://github.com/ibratabian17/YouLyPlus/blob/main/LICENSE
 *
 * Modifications for MusicXO:
 * - Ported to TypeScript with casual Hindi/Haryanvi lyric readability (no academic macrons).
 * - Improved Nukta (ड़ -> d, ढ़ -> dh, precomposed क़-फ़), retroflex/Haryanvi nasals, and Devanagari digits (०-९ -> 0-9).
 * - Added schwa/vowel lowering rules (`पहर -> pehar`, `शहर -> shehar`), final casual vowel length, and high-frequency Hinglish/Haryanvi lexicon.
 */

import { LyricWord } from '../../../types/music';

const DEVANAGARI_DIGITS: Record<string, string> = {
  '\u0966': '0', '\u0967': '1', '\u0968': '2', '\u0969': '3', '\u096A': '4',
  '\u096B': '5', '\u096C': '6', '\u096D': '7', '\u096E': '8', '\u096F': '9',
};

const VOWELS_INDEPENDENT: Record<string, string> = {
  '\u0904': 'e',
  '\u0905': 'a',
  '\u0906': 'aa',
  '\u0907': 'i',
  '\u0908': 'ee',
  '\u0909': 'u',
  '\u090A': 'oo',
  '\u090B': 'ri',
  '\u090C': 'li',
  '\u090D': 'e',
  '\u090E': 'e',
  '\u090F': 'e',
  '\u0910': 'ai',
  '\u0911': 'o',
  '\u0912': 'o',
  '\u0913': 'o',
  '\u0914': 'au',
};

const VOWELS_DEPENDENT: Record<string, string> = {
  '\u093E': 'aa',  // आ matra
  '\u093F': 'i',   // इ matra
  '\u0940': 'ee',  // ई matra
  '\u0941': 'u',   // उ matra
  '\u0942': 'oo',  // ऊ matra
  '\u0943': 'ri',
  '\u0944': 'ree',
  '\u0945': 'e',
  '\u0946': 'e',
  '\u0947': 'e',
  '\u0948': 'ai',
  '\u0949': 'o',
  '\u094A': 'o',
  '\u094B': 'o',
  '\u094C': 'au',
  '\u0962': 'li',
  '\u0963': 'lee',
};

const CONSONANTS: Record<string, string> = {
  '\u0915': 'k',   '\u0916': 'kh',  '\u0917': 'g',   '\u0918': 'gh',  '\u0919': 'ng',
  '\u091A': 'ch',  '\u091B': 'chh', '\u091C': 'j',   '\u091D': 'jh',  '\u091E': 'ny',
  '\u091F': 't',   '\u0920': 'th',  '\u0921': 'd',   '\u0922': 'dh',  '\u0923': 'n',
  '\u0924': 't',   '\u0925': 'th',  '\u0926': 'd',   '\u0927': 'dh',  '\u0928': 'n',
  '\u0929': 'n',   '\u092A': 'p',   '\u092B': 'ph',  '\u092C': 'b',   '\u092D': 'bh',
  '\u092E': 'm',   '\u092F': 'y',   '\u0930': 'r',   '\u0931': 'r',   '\u0932': 'l',
  '\u0933': 'l',   '\u0934': 'l',   '\u0935': 'v',   '\u0936': 'sh',  '\u0937': 'sh',
  '\u0938': 's',   '\u0939': 'h',
  // Precomposed Nukta consonants (adapted cleanly for Bollywood/Haryanvi phonology)
  '\u0958': 'q',   '\u0959': 'kh',  '\u095A': 'gh',  '\u095B': 'z',
  '\u095C': 'd',   '\u095D': 'dh',  '\u095E': 'f',   '\u095F': 'y',
};

const LABIAL_CONSONANTS = new Set(['\u092A', '\u092B', '\u092C', '\u092D', '\u092E']);
const VIRAMA = '\u094D';     // ्
const NUKTA = '\u093C';      // ़
const ANUSVARA = '\u0902';   // ं
const CANDRABINDU = '\u0901';// ँ
const VISARGA = '\u0903';    // ः

const HINGLISH_HARYANVI_LEXICON: Record<string, string> = {
  'तुम': 'tum',
  'मेरे': 'mere',
  'मेरा': 'mera',
  'मेरी': 'meri',
  'तेरे': 'tere',
  'तेरा': 'tera',
  'तेरी': 'teri',
  'साथ': 'saath',
  'चलो': 'chalo',
  'मैं': 'main',
  'में': 'mein',
  'म': 'ma',
  'हूँ': 'hoon',
  'हूं': 'hoon',
  'है': 'hai',
  'हैं': 'hain',
  'नहीं': 'nahi',
  'नही': 'nahi',
  'हाँ': 'haan',
  'हां': 'haan',
  'क्यों': 'kyon',
  'क्या': 'kya',
  'मेहंदी': 'mehndi',
  'ज़िंदगी': 'zindagi',
  'जिंदगी': 'zindagi',
  'ज़िन्दगी': 'zindagi',
  'जिन्दगी': 'zindagi',
  'ज़मीं': 'zameen',
  'अपणा': 'apna',
  'अपना': 'apna',
  'अपनी': 'apni',
  'अपने': 'apne',
  'सजाऊँ': 'sajaun',
  'लगवाऊँ': 'lagwaun',
  'मँगवाऊँ': 'mangwaun',
  'जाऊँ': 'jaaun',
  'आऊँ': 'aaun',
  'गाऊँ': 'gaaun',
  'प्यार': 'pyaar',
  'इश्क़': 'ishq',
  'इश्क': 'ishq',
  'दिल': 'dil',
  'मन्ने': 'manne',
  'तन्ने': 'tanne',
  'आँख्या': 'aankhya',
  'आंख्या': 'aankhya',
  'स्याही': 'syahi',
  'रै': 'rae',
  'पै': 'pai',
  'कै': 'kai',
  'से': 'se',
  'सै': 'sae',
  'यो': 'yo',
  'सा': 'sa',
  'सी': 'si',
  'का': 'ka',
  'की': 'ki',
  'के': 'ke',
  'को': 'ko',
  'ना': 'na',
  'जा': 'ja',
  'ला': 'la',
  'था': 'tha',
  'थी': 'thi',
  'थे': 'the',
  'पहर': 'pehar',
  'शहर': 'shehar',
  'नहर': 'nehar',
  'ठहर': 'thehar',
  'बहन': 'behan',
  'गई': 'gayi',
  'गयी': 'gayi',
  'आई': 'aayi',
  'लाई': 'laayi',
};

export class DevanagariRomanizer {
  static romanizeWord(rawWord: string): string {
    if (!rawWord) return '';
    const nfc = rawWord.normalize('NFC');
    if (HINGLISH_HARYANVI_LEXICON[nfc] !== undefined) {
      return HINGLISH_HARYANVI_LEXICON[nfc];
    }

    let result = '';
    const chars = Array.from(nfc);
    const len = chars.length;
    let i = 0;

    while (i < len) {
      const c = chars[i];

      if (DEVANAGARI_DIGITS[c] !== undefined) {
        result += DEVANAGARI_DIGITS[c];
        i++;
        continue;
      }

      if (VOWELS_INDEPENDENT[c] !== undefined) {
        let v = VOWELS_INDEPENDENT[c];
        // Causal final -ई -> -i when preceded by a vowel-ended syllable (e.g. आई -> aayi, जाई -> jaayi)
        if (c === '\u0908' && i > 0 && i + 1 >= len) {
          v = 'yi';
        }
        result += v;
        i++;
        continue;
      }

      if (VOWELS_DEPENDENT[c] !== undefined) {
        let mv = VOWELS_DEPENDENT[c];
        const isEnd = i + 1 >= len;
        if (mv === 'ee' && isEnd) mv = 'i';
        if (mv === 'oo' && isEnd) mv = 'u';
        result += mv;
        i++;
        continue;
      }

      if (c === ANUSVARA || c === CANDRABINDU) {
        const nextC = i + 1 < len ? chars[i + 1] : '';
        result += LABIAL_CONSONANTS.has(nextC) ? 'm' : 'n';
        i++;
        continue;
      }

      if (c === VISARGA) {
        result += 'h';
        i++;
        continue;
      }

      if (CONSONANTS[c] !== undefined) {
        let base = CONSONANTS[c];
        let j = i + 1;

        if (j < len && chars[j] === NUKTA) {
          if (c === '\u0915') base = 'q';
          else if (c === '\u0916') base = 'kh';
          else if (c === '\u0917') base = 'gh';
          else if (c === '\u091C') base = 'z';
          else if (c === '\u0921') base = 'd';
          else if (c === '\u0922') base = 'dh';
          else if (c === '\u092B') base = 'f';
          else if (c === '\u092F') base = 'y';
          j++;
        }

        // Special Hindi/Sanskrit conjuncts
        if (c === '\u091C' && j + 1 < len && chars[j] === VIRAMA && chars[j + 1] === '\u091E') {
          base = 'gy';
          j += 2;
        } else if (c === '\u0915' && j + 1 < len && chars[j] === VIRAMA && chars[j + 1] === '\u0937') {
          base = 'ksh';
          j += 2;
        } else if (c === '\u0924' && j + 1 < len && chars[j] === VIRAMA && chars[j + 1] === '\u0930') {
          base = 'tr';
          j += 2;
        } else if (c === '\u0936' && j + 1 < len && chars[j] === VIRAMA && chars[j + 1] === '\u0930') {
          base = 'shr';
          j += 2;
        } else if (j < len && chars[j] === VIRAMA) {
          result += base;
          i = j + 1;
          continue;
        }

        let matra = '';
        let matraCode = '';
        if (j < len && VOWELS_DEPENDENT[chars[j]] !== undefined) {
          matraCode = chars[j];
          matra = VOWELS_DEPENDENT[matraCode];
          j++;
        }

        let nasal = '';
        if (j < len && (chars[j] === ANUSVARA || chars[j] === CANDRABINDU)) {
          const nextC = j + 1 < len ? chars[j + 1] : '';
          const atWordEnd = j + 1 >= len;
          if (atWordEnd && matraCode === '\u0942') {
            matra = 'u';
            nasal = 'n';
          } else if (atWordEnd && matraCode === '\u093E') {
            matra = 'aa';
            nasal = 'n';
          } else {
            nasal = LABIAL_CONSONANTS.has(nextC) ? 'm' : 'n';
          }
          j++;
        } else if (j < len && chars[j] === VISARGA) {
          nasal = 'h';
          j++;
        }

        const isAtEnd = j >= len;
        if (matra) {
          const nextChar = !isAtEnd ? chars[j] : '';
          if (isAtEnd && !nasal) {
            if (matra === 'aa' && i > 0) matra = 'a';
            else if (matra === 'ee') matra = 'i';
            else if (matra === 'oo') matra = 'u';
          } else if (
            !nasal &&
            (matraCode === '\u093F' || matraCode === '\u0940') &&
            (nextChar === '\u0906' || nextChar === '\u0905' || nextChar === '\u090F' || nextChar === '\u0913')
          ) {
            matra = 'iy';
          }
          result += base + matra + nasal;
        } else {
          const isWordFinal = j >= len && !nasal;
          let dropSchwa = isWordFinal;

          if (!dropSchwa && !isWordFinal && !nasal && i > 0 && j < len) {
            let k = j;
            if (CONSONANTS[chars[k]] !== undefined) {
              k++;
              if (k < len && chars[k] === NUKTA) k++;
              if (k < len && VOWELS_DEPENDENT[chars[k]] !== undefined) {
                dropSchwa = true;
              }
            }
          }

          // Hindi/Haryanvi -ahC- -> -ehC- lowering around medial ह in 3-consonant stems (e.g. पहर -> pehar)
          let vowel = dropSchwa ? '' : 'a';
          if (
            !dropSchwa &&
            i === 0 &&
            j + 1 === len - 1 &&
            chars[j] === '\u0939' &&
            CONSONANTS[chars[j + 1]] !== undefined
          ) {
            vowel = 'e';
          }

          result += base + vowel + nasal;
        }

        i = j;
        continue;
      }

      if (c === '।' || c === '॥') {
        result += ' ';
        i++;
        continue;
      }

      result += c;
      i++;
    }

    return result;
  }

  static romanizeLine(lineText: string): string {
    if (!lineText) return '';
    const tokens = lineText.match(/[\u0900-\u097F]+|[^\u0900-\u097F]+/gu) || [lineText];
    let result = '';
    for (const tok of tokens) {
      if (/[\u0900-\u097F]/u.test(tok)) {
        result += this.romanizeWord(tok);
      } else {
        result += tok.replace(/[।॥]/g, ' ');
      }
    }
    const trimmed = result.replace(/[ \t]{2,}/g, ' ').trim();
    if (!trimmed) return '';
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }

  static romanizeWords(words: LyricWord[]): LyricWord[] {
    return words.map((w, idx) => {
      const m = w.text.match(/^(\s*)(.*?)(\s*)$/);
      const lead = m ? m[1] : '';
      const core = m ? m[2] : w.text;
      const trail = m ? m[3] : '';
      if (!core || !/[\u0900-\u097F]/u.test(core)) {
        return { ...w };
      }
      const tokens = core.match(/[\u0900-\u097F]+|[^\u0900-\u097F]+/gu) || [core];
      let romCore = tokens
        .map((t) => (/[\u0900-\u097F]/u.test(t) ? this.romanizeWord(t) : t.replace(/[।॥]/g, ' ')))
        .join('');
      if (idx === 0 && romCore.length > 0) {
        romCore = romCore.charAt(0).toUpperCase() + romCore.slice(1);
      }
      return {
        ...w,
        text: lead + romCore + trail,
      };
    });
  }
}
