import { LyricsQuery, RawLyricsCandidate, ScoredLyricsCandidate } from './types';

const VERSION_KEYWORDS = [
  'remix',
  'live',
  'acoustic',
  'unplugged',
  'instrumental',
  'karaoke',
  'slowed',
  'reverb',
  'lofi',
  'lo-fi',
  'cover',
  'female',
  'male',
  'sad',
  'reprise',
  'extended',
  'radio edit',
  'sped up',
  'nightcore',
  'chopped',
  '8d',
];

const PURE_NOISE_TAGS = new Set([
  'official',
  'video',
  'music video',
  'official video',
  'official music video',
  'official audio',
  'audio',
  'lyric',
  'lyrics',
  'lyric video',
  'official lyric video',
  'lyrical',
  'lyrical video',
  'visualizer',
  'official visualizer',
  'full video',
  'full song',
  'full audio',
  'hd',
  'hq',
  '4k',
  'clean',
  'explicit',
  'mp3',
]);

const KNOWN_COMPOUND_ARTISTS = new Set([
  'simon & garfunkel',
  'florence and the machine',
  'florence + the machine',
  'tyler, the creator',
  'earth, wind & fire',
  'earth, wind and fire',
  'hall & oates',
  'brooks & dunn',
  'tegan and sara',
  'above & beyond',
  'mumford & sons',
  'foster the people',
  'florence the machine',
  'vishal & shekhar',
  'vishal-shekhar',
  'salim-sulaiman',
  'salim & sulaiman',
  'meet bros',
  'sachin-jigar',
  'ajay-atul',
  'shankar-ehsaan-loy',
  'laxmikant-pyarelal',
  'nadeem-shravan',
  'jatin-lalit',
  'kalyanji-anandji',
]);

/**
 * Strips pure upload/media-container bracketed phrases with balanced matching
 * while preserving real song version descriptors such as (Remix), (Acoustic), or (Live).
 */
export function cleanSongTitle(rawTitle: string, stripContextSubtitles = false): string {
  if (!rawTitle) return '';
  let title = rawTitle.trim();

  // Remove common CJK quote brackets ONLY when trailing upload metadata, never when whole title is inside them
  if (!/^【.*】$/.test(title)) {
    title = title.replace(/\s*【([^】]*)】/g, (_m, inner: string) => {
      const lower = inner.toLowerCase();
      for (const noise of PURE_NOISE_TAGS) {
        if (lower.includes(noise)) return '';
      }
      return ` ${inner}`;
    });
  }

  // Filter single balanced (...) and [...] segments conservatively
  const stripNoiseParen = (input: string, open: string, close: string): string => {
    const escapedOpen = open === '[' ? '\\[' : '\\(';
    const escapedClose = close === ']' ? '\\]' : '\\)';
    const pattern = new RegExp(`\\s*${escapedOpen}([^${escapedOpen}${escapedClose}]+)${escapedClose}`, 'g');
    return input.replace(pattern, (full, inner: string) => {
      const normalized = inner.toLowerCase().trim();
      if (PURE_NOISE_TAGS.has(normalized)) return '';
      if (/^(official\b|music\s+video|lyric\s+video|full\s+video|full\s+song|visualizer|4k\b|hd\b|hq\b)/i.test(normalized)) {
        return '';
      }
      if (/^(feat|ft|with)\b\.?/i.test(normalized)) {
        return '';
      }
      if (stripContextSubtitles && /^(from\s+["'“]|from\s+|soundtrack|motion\s+picture)/i.test(normalized)) {
        return '';
      }
      return full;
    });
  };

  title = stripNoiseParen(title, '(', ')');
  title = stripNoiseParen(title, '[', ']');

  // Remove trailing featuring suffixes strictly on word boundaries
  title = title.replace(/\s+\b(?:feat|ft)\.?\s+[^-|()[\]]+$/i, '');

  // Strip trailing "- Official Video" / "- Lyric Video" / "| Movie Name" when requested
  title = title.replace(/\s*-\s*\b(?:official\b|music\s+video|lyric\s+video|full\s+video|full\s+audio|visualizer).*$/i, '');
  if (stripContextSubtitles) {
    title = title.replace(/\s*\|\s*[^|]+$/g, '');
  }

  const cleaned = title.replace(/\s{2,}/g, ' ').trim();
  return cleaned || rawTitle.trim();
}

/**
 * Normalizes artist entries without truncating legitimate compound band names.
 */
export function buildArtistCandidates(rawArtists: string[]): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();

  const push = (val: string) => {
    const clean = val
      .replace(/^Video,\s*/i, '')
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/VEVO$/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      candidates.push(clean);
    }
  };

  for (const raw of rawArtists) {
    if (!raw) continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;

    push(trimmed);

    const lower = trimmed.toLowerCase();
    if (KNOWN_COMPOUND_ARTISTS.has(lower)) {
      continue;
    }

    // Split on featuring / collaboration delimiter (supporting optional trailing period)
    const featParts = trimmed.split(/\s+\b(?:feat|ft|featuring)\.?\s+/i);
    if (featParts.length > 1) {
      for (const part of featParts) {
        if (part.trim().length >= 2) push(part);
      }
    }

    // Split multi-artist display strings carefully when not a protected compound name
    const splitParts = trimmed.split(/\s*(?:,|&|\b(?:and|with)\b|\bx\b|\/)\s*/i);
    if (splitParts.length > 1) {
      for (const part of splitParts) {
        if (part.trim().length >= 2) push(part);
      }
    }
  }

  return candidates;
}

export function normalizeCompareText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    // Collapse dotted acronyms such as "G.O.A.T." -> "goat", "D.C." -> "dc"
    .replace(/\b([a-z0-9])\.(?=[a-z0-9](?:\.|\b))/gi, '$1')
    .replace(/\b([a-z0-9]+)\.(?=\s|$)/gi, '$1')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const dp = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) dp[j] = j;

  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a.charCodeAt(i - 1) === b.charCodeAt(j - 1)) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[b.length];
}

export function textSimilarity(aRaw: string, bRaw: string): number {
  const a = normalizeCompareText(aRaw);
  const b = normalizeCompareText(bRaw);
  if (!a || !b) return 0;
  if (a === b) return 1;

  // Token containment boost for titles where one side omits a subtitle
  const aTokens = a.split(' ').filter(Boolean);
  const bTokens = b.split(' ').filter(Boolean);
  const bSet = new Set(bTokens);
  const shared = aTokens.filter(t => bSet.has(t)).length;
  const tokenJaccard = shared / Math.max(aTokens.length, bTokens.length, 1);

  const maxLen = Math.max(a.length, b.length);
  const editSim = 1 - levenshteinDistance(a, b) / maxLen;
  return Math.max(editSim, tokenJaccard * 0.94);
}

function extractVersionMarkers(text: string): Set<string> {
  const lower = text.toLowerCase();
  const found = new Set<string>();
  for (const kw of VERSION_KEYWORDS) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`\\b${escaped}\\b`, 'i');
    if (rx.test(lower)) {
      found.add(kw);
    }
  }
  return found;
}

/**
 * Scores a lyrics candidate strictly by title, artist, duration, and version parity.
 * Returns null if the candidate is rejected as a mismatch or wrong version.
 */
export function scoreLyricsCandidate(
  query: LyricsQuery,
  candidate: RawLyricsCandidate
): ScoredLyricsCandidate | null {
  if (!candidate.trackName || !candidate.artistName) return null;
  if (candidate.instrumental) return null;

  const hasSynced = Boolean(
    candidate.hasSyncedOverride ||
    (candidate.syncedLyrics && candidate.syncedLyrics.trim().length > 0)
  );
  const hasPlain = Boolean(
    candidate.hasPlainOverride ||
    (candidate.plainLyrics && candidate.plainLyrics.trim().length > 0)
  );
  if (!hasSynced && !hasPlain) return null;

  if (
    typeof query.duration === 'number' &&
    query.duration > 15 &&
    typeof candidate.inferredMaxTimeSec === 'number' &&
    candidate.inferredMaxTimeSec > query.duration + 20
  ) {
    return null;
  }

  const cleanedQueryTitle = cleanSongTitle(query.title, true);
  const titleSim = Math.max(
    textSimilarity(query.title, candidate.trackName),
    textSimilarity(cleanedQueryTitle, candidate.trackName)
  );
  if (titleSim < 0.68) {
    return null;
  }

  const artistCandidates = buildArtistCandidates(query.artists);
  let bestArtistSim = 0;
  for (const art of artistCandidates) {
    const sim = textSimilarity(art, candidate.artistName);
    if (sim > bestArtistSim) bestArtistSim = sim;

    // Also allow matching when LRCLIB lists "Singer" inside a multi-artist string
    const candParts = buildArtistCandidates([candidate.artistName]);
    for (const cp of candParts) {
      const partSim = textSimilarity(art, cp);
      if (partSim > bestArtistSim) bestArtistSim = partSim;
    }
  }

  if (bestArtistSim < 0.52) {
    return null;
  }

  // Reject clear version mismatches (e.g. Live/Remix/Slowed/Acoustic/Instrumental mismatch)
  const qVersions = extractVersionMarkers(query.title);
  const cVersions = extractVersionMarkers(`${candidate.trackName} ${candidate.albumName || ''}`);
  let versionPenalty = 0;
  for (const v of cVersions) {
    if (!qVersions.has(v)) {
      versionPenalty += 65;
    }
  }
  for (const v of qVersions) {
    if (!cVersions.has(v)) {
      versionPenalty += 40;
    }
  }
  if (versionPenalty >= 65) {
    return null;
  }

  // Strict duration gate when both sides know duration
  let durationScore = 0;
  if (
    typeof query.duration === 'number' &&
    query.duration > 10 &&
    typeof candidate.duration === 'number' &&
    candidate.duration > 10
  ) {
    const diff = Math.abs(query.duration - candidate.duration);
    if (diff > 10) {
      return null;
    }
    if (diff <= 2) durationScore = 100;
    else if (diff <= 5) durationScore = 65;
    else durationScore = 20 - (diff - 5) * 6;
  }

  // Album match bonus
  let albumBonus = 0;
  if (query.album && candidate.albumName) {
    const albSim = textSimilarity(query.album, candidate.albumName);
    if (albSim >= 0.75) albumBonus = 25;
  }

  const totalScore =
    titleSim * 100 +
    bestArtistSim * 85 +
    durationScore +
    albumBonus +
    (hasSynced ? 35 : 0) -
    versionPenalty;

  return {
    candidate,
    score: totalScore,
    hasSynced,
  };
}
