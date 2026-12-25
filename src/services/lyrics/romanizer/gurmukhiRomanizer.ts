/**
 * Phonology-Aware Offline Punjabi (Gurmukhi) Romaniser for MusicXO.
 *
 * Converts Gurmukhi script (\u0A00-\u0A7F) into readable, pronunciation-faithful Latin/Roman
 * Punjabi while preserving original dialect vocabulary, punctuation, digits, and line/word boundaries.
 * Never translates Punjabi into English.
 */

import { LyricWord } from '../../../types/music';

const GURMUKHI_DIGITS: Record<string, string> = {
  '\u0A66': '0', '\u0A67': '1', '\u0A68': '2', '\u0A69': '3', '\u0A6A': '4',
  '\u0A6B': '5', '\u0A6C': '6', '\u0A6D': '7', '\u0A6E': '8', '\u0A6F': '9',
};

const INDEPENDENT_VOWELS: Record<string, string> = {
  '\u0A05': 'a',   // ਅ
  '\u0A06': 'aa',  // ਆ
  '\u0A07': 'i',   // ਇ
  '\u0A08': 'ee',  // ਈ
  '\u0A09': 'u',   // ਉ
  '\u0A0A': 'oo',  // ਊ
  '\u0A0F': 'e',   // ਏ
  '\u0A10': 'ai',  // ਐ
  '\u0A13': 'o',   // ਓ
  '\u0A14': 'au',  // ਔ
  '\u0A72': '',    // ੲ (iri bearer)
  '\u0A73': '',    // ੳ (ura bearer)
};

const DEPENDENT_MATRAS: Record<string, string> = {
  '\u0A3E': 'aa',  // ਾ
  '\u0A3F': 'i',   // ਿ
  '\u0A40': 'ee',  // ੀ
  '\u0A41': 'u',   // ੁ
  '\u0A42': 'oo',  // ੂ
  '\u0A47': 'e',   // ੇ
  '\u0A48': 'ai',  // ੈ
  '\u0A4B': 'o',   // ੋ
  '\u0A4C': 'au',  // ੌ
};

const CONSONANTS: Record<string, string> = {
  '\u0A15': 'k',   '\u0A16': 'kh',  '\u0A17': 'g',   '\u0A18': 'gh',  '\u0A19': 'ng',
  '\u0A1A': 'ch',  '\u0A1B': 'chh', '\u0A1C': 'j',   '\u0A1D': 'jh',  '\u0A1E': 'ny',
  '\u0A1F': 't',   '\u0A20': 'th',  '\u0A21': 'd',   '\u0A22': 'dh',  '\u0A23': 'n',
  '\u0A24': 't',   '\u0A25': 'th',  '\u0A26': 'd',   '\u0A27': 'dh',  '\u0A28': 'n',
  '\u0A2A': 'p',   '\u0A2B': 'ph',  '\u0A2C': 'b',   '\u0A2D': 'bh',  '\u0A2E': 'm',
  '\u0A2F': 'y',   '\u0A30': 'r',   '\u0A32': 'l',   '\u0A33': 'l',   '\u0A35': 'v',
  '\u0A36': 'sh',  '\u0A38': 's',   '\u0A39': 'h',
  // Precomposed nukta consonants
  '\u0A59': 'kh',  '\u0A5A': 'gh',  '\u0A5B': 'z',   '\u0A5C': 'd',   '\u0A5E': 'f',
};

const NUKTA_MAP: Record<string, string> = {
  '\u0A38': 'sh', // ਸ + ਼
  '\u0A16': 'kh', // ਖ + ਼
  '\u0A17': 'gh', // ਗ + ਼
  '\u0A1C': 'z',  // ਜ + ਼
  '\u0A2B': 'f',  // ਫ + ਼
  '\u0A32': 'l',  // ਲ + ਼
  '\u0A21': 'd',  // ਡ + ਼
};

const LABIAL_CONSONANTS = new Set(['\u0A2A', '\u0A2B', '\u0A2C', '\u0A2D', '\u0A2E']);
const VIRAMA = '\u0A4D'; // ੍
const NUKTA = '\u0A3C';  // ਼
const ADDAK = '\u0A71';  // ੱ
const TIPPI = '\u0A70';  // ੰ
const BINDI = '\u0A02';  // ਂ
const VISARGA = '\u0A03';

/**
 * Curated high-frequency Punjabi dialect words where colloquial spelling reflects
 * Punjabi phonology (e.g. standalone copula ਏ -> ae, ਤੁਸੀ/ਤੂੰ -> tu, -ih- lowering).
 */
const PUNJABI_LEXICON: Record<string, string> = {
  'ਤੂੰ': 'tu',
  'ਮੇਰਾ': 'mera',
  'ਮੇਰੀ': 'meri',
  'ਮੇਰੇ': 'mere',
  'ਤੇਰਾ': 'tera',
  'ਤੇਰੀ': 'teri',
  'ਤੇਰੇ': 'tere',
  'ਮੈਂ': 'main',
  'ਮੈਨੂੰ': 'mainu',
  'ਤੈਨੂੰ': 'tainu',
  'ਸਾਨੂੰ': 'saanu',
  'ਤੁਹਾਨੂੰ': 'tuhanu',
  'ਉਹਨੂੰ': 'ohnu',
  'ਇਹਨੂੰ': 'ehnu',
  'ਏ': 'ae',
  'ਐ': 'ae',
  'ਸੀ': 'si',
  'ਨੇ': 'ne',
  'ਹੈ': 'hai',
  'ਹਨ': 'han',
  'ਹਾਂ': 'haan',
  'ਆਂ': 'aan',
  'ਨਾ': 'na',
  'ਨੀ': 'ni',
  'ਵੇ': 've',
  'ਵਿੱਚ': 'vich',
  'ਵਿਚ': 'vich',
  'ਨਾਲ': 'naal',
  'ਨਾਲ਼': 'naal',
  'ਨਾਲੇ': 'naale',
  'ਨਾਲ਼ੇ': 'naale',
  'ਤੋਂ': 'ton',
  'ਕੋਲ': 'kol',
  'ਕੋਲੋਂ': 'kolon',
  'ਤੇ': 'te',
  'ਤਾਂ': 'taan',
  'ਦੱਸ': 'dass',
  'ਪੁੱਤ': 'putt',
  'ਕਾਸਤੋਂ': 'kaston',
  'ਕੌਣ': 'kaun',
  'ਮੌਣ': 'maun',
  'ਜਦੋਂ': 'jadon',
  'ਕਦੋਂ': 'kadon',
  'ਕਿਉਂ': 'kyon',
  'ਕੀ': 'ki',
  'ਕਿਵੇਂ': 'kiwein',
  'ਕਿੱਥੇ': 'kithe',
  'ਐਥੇ': 'aithe',
  'ਇੱਥੇ': 'ithe',
  'ਉੱਥੇ': 'utthe',
  'ਜ਼ਿੰਦਗੀ': 'zindagi',
  'ਜਿੰਦਗੀ': 'zindagi',
  'ਪਿਆਰ': 'pyaar',
  'ਦਿਲ': 'dil',
  'ਇਸ਼ਕ': 'ishq',
  'ਇਸ਼ਕ': 'ishq',
  'ਰੱਬ': 'rabb',
  'ਯਾਰ': 'yaar',
  'ਦੁਨੀਆ': 'duniya',
  'ਦੁਨੀਆਂ': 'duniya',
  'ਜੱਟ': 'jatt',
  'ਸਾਹ': 'saah',
  'ਕੁੜੀ': 'kudi',
  'ਮੁੰਡਾ': 'munda',
  'ਜਿਹੜੇ': 'jehde',
  'ਜਿਹੜਾ': 'jehda',
  'ਜਿਹੜੀ': 'jehdi',
  'ਕਿਹੜਾ': 'kehda',
  'ਕਿਹੜੀ': 'kehdi',
  'ਕਿਹੜੇ': 'kehde',
  'ਰਹਿੰਦੀ': 'rehndi',
  'ਰਹਿੰਦਾ': 'rehnda',
  'ਰਹਿੰਦੇ': 'rehnde',
  'ਪੈਂਦੀ': 'paindi',
  'ਪੈਂਦਾ': 'painda',
  'ਲੈਂਦੀ': 'laindi',
  'ਲੈਂਦਾ': 'lainda',
  'ਕਹਿੰਦੇ': 'kehnde',
  'ਕਹਿੰਦੀ': 'kehndi',
  'ਸ਼ਹਿਰ': 'shehar',
  'ਸ਼ਹਿਰ': 'shehar',
  'ਪਹਿਲਾਂ': 'pehlaan',
  'ਪਹਿਲਾ': 'pehla',
  'ਤਰ੍ਹਾਂ': 'tarhaan',
  'ਸਵਾਦ': 'swaad',
  'ਵਾਲ਼ੀਏ': 'waliye',
  'ਵਾਲੀਏ': 'waliye',
  'ਵਾਲ਼ਾ': 'wala',
  'ਵਾਲਾ': 'wala',
  'ਵਾਂਗ': 'waang',
  'ਖੜ੍ਹੇ': 'khadhe',
  'ਖੜ੍ਹਾ': 'khadha',
  'ਥੱਲੇ': 'thalle',
  'ਅੱਗੇ': 'agge',
  'ਪਿੱਛੇ': 'pichhe',
  'ਭੁੱਖੇ': 'bhukkhe',
  'ਚੰਗੀ': 'changi',
  'ਚੰਗਾ': 'changa',
  'ਭਲਾ': 'bhala',
  'ਹੱਸਦਾ': 'hasda',
  'ਮਰਦਾਂ': 'mardaan',
  'ਮੁਸੀਬਤ': 'museebat',
  'ਬਦਨਾਮੀ': 'badnaami',
};

function geminateRomanConsonant(base: string): string {
  if (!base) return '';
  if (base === 'ch') return 'chch';
  if (base === 'chh') return 'cch';
  if (base === 'sh') return 'ssh';
  if (base.length === 2 && base[1] === 'h') {
    // Aspirated digraphs: kh -> kkh, th -> tth, ph -> pph, gh -> ggh, bh -> bbh, jh -> jjh, dh -> ddh
    return base[0] + base;
  }
  return base[0] + base;
}

export class GurmukhiRomanizer {
  static romanizeWord(rawWord: string): string {
    if (!rawWord) return '';
    const nfc = rawWord.normalize('NFC');
    if (PUNJABI_LEXICON[nfc] !== undefined) {
      return PUNJABI_LEXICON[nfc];
    }

    const chars = Array.from(nfc);
    const len = chars.length;
    let out = '';
    let i = 0;
    let geminateNext = false;

    while (i < len) {
      const c = chars[i];

      if (GURMUKHI_DIGITS[c] !== undefined) {
        out += GURMUKHI_DIGITS[c];
        i++;
        continue;
      }

      if (c === ADDAK) {
        geminateNext = true;
        i++;
        continue;
      }

      if (c === TIPPI || c === BINDI) {
        const nextC = i + 1 < len ? chars[i + 1] : '';
        out += LABIAL_CONSONANTS.has(nextC) ? 'm' : 'n';
        i++;
        continue;
      }

      if (c === VISARGA) {
        out += 'h';
        i++;
        continue;
      }

      // Independent vowel or vowel bearer (ੳ, ਅ, ੲ)
      if (INDEPENDENT_VOWELS[c] !== undefined) {
        // Bearers ੳ / ੲ typically combine with immediately following matra
        if ((c === '\u0A72' || c === '\u0A73') && i + 1 < len && DEPENDENT_MATRAS[chars[i + 1]] !== undefined) {
          i++;
          let m = DEPENDENT_MATRAS[chars[i]];
          const hasFinalNasal = i + 1 < len && (chars[i + 1] === TIPPI || chars[i + 1] === BINDI);
          const isEnd = i + 1 >= len || (hasFinalNasal && i + 2 >= len);
          if (m === 'ee' && isEnd && !hasFinalNasal) m = 'i';
          if (m === 'oo' && isEnd) m = 'u';
          out += m;
          i++;
          continue;
        }
        // ਅ + ਾ -> ਆ
        if (c === '\u0A05' && i + 1 < len && chars[i + 1] === '\u0A3E') {
          i++;
          const hasNasal = i + 1 < len && (chars[i + 1] === TIPPI || chars[i + 1] === BINDI);
          const isWordFinal = i + 1 >= len;
          out += isWordFinal && !hasNasal ? 'a' : 'aa';
          i++;
          continue;
        }
        let v = INDEPENDENT_VOWELS[c];
        // Casual final -ੀ / medial -ਈ- before -ਆ (e.g. ਚਰਾਈਆਂ -> charaayiaan)
        if (c === '\u0A08' && i > 0) {
          const nextC = i + 1 < len ? chars[i + 1] : '';
          if (i + 1 >= len) v = 'i';
          else if (nextC === '\u0A06' || nextC === '\u0A05') v = 'yi';
        }
        out += v;
        i++;
        continue;
      }

      if (DEPENDENT_MATRAS[c] !== undefined) {
        let m = DEPENDENT_MATRAS[c];
        const isEnd = i + 1 >= len;
        if (m === 'aa' && isEnd && i > 1) m = 'a';
        if (m === 'ee' && isEnd) m = 'i';
        if (m === 'oo' && isEnd) m = 'u';
        out += m;
        i++;
        continue;
      }

      if (CONSONANTS[c] !== undefined) {
        let base = CONSONANTS[c];
        let j = i + 1;

        if (j < len && chars[j] === NUKTA) {
          if (NUKTA_MAP[c]) base = NUKTA_MAP[c];
          j++;
        }

        if (geminateNext) {
          base = geminateRomanConsonant(base);
          geminateNext = false;
        }

        // Pairin cluster (Virama/Halant ੍)
        if (j < len && chars[j] === VIRAMA) {
          out += base;
          i = j + 1;
          continue;
        }

        // Consonant precedes Addak -> keep consonant with short vowel unless virama
        let matra = '';
        let matraCode = '';
        if (j < len && DEPENDENT_MATRAS[chars[j]] !== undefined) {
          matraCode = chars[j];
          matra = DEPENDENT_MATRAS[matraCode];
          j++;
        }

        // Check for Tippi / Bindi attached after this consonant / matra
        let nasal = '';
        let hasTrailingAddak = false;
        if (j < len && chars[j] === ADDAK) {
          hasTrailingAddak = true;
        } else if (j < len && (chars[j] === TIPPI || chars[j] === BINDI)) {
          const afterNasal = j + 1 < len ? chars[j + 1] : '';
          const atWordEnd = j + 1 >= len;
          // Final ੂਂ in pronouns/verbs is typically light ('u' / 'aun') rather than hard 'oon'
          if (atWordEnd && matraCode === '\u0A42') {
            matra = 'u';
            nasal = len <= 4 && out === '' ? '' : 'n';
          } else if (atWordEnd && matraCode === '\u0A3E') {
            matra = 'aa';
            nasal = 'n';
          } else if (atWordEnd && matraCode === '\u0A40') {
            matra = 'ee';
            nasal = 'n';
          } else {
            nasal = LABIAL_CONSONANTS.has(afterNasal) ? 'm' : 'n';
          }
          j++;
        } else if (j < len && chars[j] === VISARGA) {
          nasal = 'h';
          j++;
        }

        // Casual Hinglish/Punjabi vowel length softening & -i/-ee before vowel glide (e.g. ਕੁੜੀਆਂ -> kudiyaan)
        const isAtEndAfterConsonant = j >= len;
        if (matra) {
          const nextChar = !isAtEndAfterConsonant ? chars[j] : '';
          if (isAtEndAfterConsonant && !nasal) {
            if (matra === 'aa') matra = 'a';
            else if (matra === 'ee') matra = 'i';
            else if (matra === 'oo') matra = 'u';
          } else if (
            !nasal &&
            (matraCode === '\u0A3F' || matraCode === '\u0A40') &&
            (nextChar === '\u0A06' || nextChar === '\u0A05' || nextChar === '\u0A0F' || nextChar === '\u0A13')
          ) {
            // ਿ/ੀ followed by independent vowel glides with 'iy' (ਕੁੜੀਆਂ -> kudiyaan, ਮੁਟਿਆਰੇ -> mutiyaare)
            matra = 'iy';
          } else if (!isAtEndAfterConsonant && matraCode === '\u0A3F' && nextChar === '\u0A39') {
            // Punjabi "-ih-" -> "-eh-" lowering before ਹ (e.g. ਜਿਹੜੇ -> jehde, ਰਹਿੰਦੀ -> rehndi)
            matra = 'e';
          }
          out += base + matra + nasal;
        } else {
          // Inherent 'a' vowel + Punjabi schwa deletion
          const isWordFinal = j >= len;
          let dropSchwa = isWordFinal && !nasal;

          if (!dropSchwa && !isWordFinal && !hasTrailingAddak && !nasal && i > 0) {
            // Look ahead: if next consonant carries an explicit vowel matra and there is another syllable before us
            let k = j;
            if (k < len && CONSONANTS[chars[k]] !== undefined) {
              k++;
              if (k < len && chars[k] === NUKTA) k++;
              if (k < len && DEPENDENT_MATRAS[chars[k]] !== undefined) {
                dropSchwa = true;
              }
            }
          }

          // 'ਵ' followed by 'ਆ'/'ਾ'/'ੀ' casually softens nicely toward 'w' in Punjabi (ਵਾਲ਼ੀ, ਸਵਾਦ, ਦਰਵਾਜੇ)
          if (c === '\u0A35' && !dropSchwa && nasal === '' && matra === '' && j < len && chars[j] === VIRAMA) {
            base = 'w';
          }

          out += base + (dropSchwa ? '' : 'a') + nasal;
        }

        i = j;
        continue;
      }

      if (c === '।' || c === '॥') {
        out += ' ';
        i++;
        continue;
      }

      out += c;
      i++;
    }

    return out;
  }

  static romanizeLine(lineText: string): string {
    if (!lineText) return '';
    const tokens = lineText.match(/[\u0A00-\u0A7F]+|[^\u0A00-\u0A7F]+/gu) || [lineText];
    let out = '';
    for (const tok of tokens) {
      if (/[\u0A00-\u0A7F]/u.test(tok)) {
        out += this.romanizeWord(tok);
      } else {
        out += tok.replace(/[।॥]/g, ' ');
      }
    }
    const trimmed = out.replace(/[ \t]{2,}/g, ' ').trim();
    if (!trimmed) return '';
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }

  static romanizeWords(words: LyricWord[]): LyricWord[] {
    return words.map((w, idx) => {
      const m = w.text.match(/^(\s*)(.*?)(\s*)$/);
      const lead = m ? m[1] : '';
      const core = m ? m[2] : w.text;
      const trail = m ? m[3] : '';
      if (!core || !/[\u0A00-\u0A7F]/u.test(core)) {
        return { ...w };
      }
      const tokens = core.match(/[\u0A00-\u0A7F]+|[^\u0A00-\u0A7F]+/gu) || [core];
      let romCore = tokens
        .map((t) => (/[\u0A00-\u0A7F]/u.test(t) ? this.romanizeWord(t) : t.replace(/[।॥]/g, ' ')))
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
