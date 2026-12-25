import { Artist } from '../types/music';

/**
 * Normalizes and cleans artist names from objects, strings, runs, or arrays.
 * Strips out nulls, undefined, empty strings, comma artifacts (", ,", ",,"),
 * "Song", "Video", view counts, and duplicate entries.
 */
export function cleanArtistList(
  input?: (string | { name?: string | null; id?: string | null } | null | undefined)[] | string | null
): Artist[] {
  if (!input) return [{ name: 'Unknown Artist' }];

  let rawList: (string | { name?: string | null; id?: string | null })[] = [];

  if (Array.isArray(input)) {
    rawList = input.filter(Boolean) as (string | { name?: string | null; id?: string | null })[];
  } else if (typeof input === 'string') {
    let str = input.trim();
    // Normalize repeated commas & separators
    str = str.replace(/,\s*,+/g, ',').replace(/^[, \t\r\n]+|[, \t\r\n]+$/g, '');

    // Strip bullet-separated metadata if present: e.g. "Song • Faheem Abdullah, , Duha Shah • 1.2M views"
    if (str.includes(' • ')) {
      const parts = str.split(' • ').map(p => p.trim());
      // The artist part is usually the one after "Song" or the first non-metadata part
      const candidate = parts.find(p => {
        const lower = p.toLowerCase();
        return (
          lower !== 'song' &&
          lower !== 'video' &&
          !lower.includes('views') &&
          !lower.includes('plays') &&
          !lower.includes('subscribers')
        );
      });
      if (candidate) str = candidate;
    }
    rawList = str.split(',').map(s => s.trim());
  }

  const cleaned: Artist[] = [];
  const seen = new Set<string>();

  for (const item of rawList) {
    if (!item) continue;
    const rawName = typeof item === 'string' ? item : item.name;
    const id = typeof item === 'object' ? (item.id ?? undefined) : undefined;
    if (typeof rawName !== 'string') continue;

    // Normalize any repeated commas inside the name (e.g. from ", ,")
    const sanitizedName = rawName.replace(/,\s*,+/g, ',').trim();
    const segments = sanitizedName.split(',').map(s => s.trim());

    for (const rawSeg of segments) {
      const seg = rawSeg.trim();
      if (!seg) continue;
      const lower = seg.toLowerCase();
      // Remove unwanted tokens, bullet symbols, empty punctuation, view counts, duration
      if (
        seg === ',' ||
        seg === '•' ||
        seg === '&' ||
        seg === '-' ||
        seg === '|' ||
        seg === '—' ||
        lower === 'song' ||
        lower === 'video' ||
        lower === 'unknown artist' ||
        lower.includes('views') ||
        lower.includes('plays') ||
        lower.includes('subscribers') ||
        /^\d+:\d+$/.test(seg)
      ) {
        continue;
      }

      if (!seen.has(lower)) {
        seen.add(lower);
        cleaned.push({ name: seg, id });
      }
    }
  }

  return cleaned.length > 0 ? cleaned : [{ name: 'Unknown Artist' }];
}

/**
 * Cleanly formats artist names as a comma-separated string: "Artist A, Artist B, Artist C"
 * Guaranteed to never contain ", ,", leading/trailing commas, empty tokens, or "Song".
 */
export function formatArtistNames(
  artists?: (string | { name?: string | null; id?: string | null } | null | undefined)[] | string | null
): string {
  const cleaned = cleanArtistList(artists);
  return cleaned.map(a => a.name).join(', ');
}

/**
 * Cleans a subtitle string, removing ", ," artifacts and "Song •" prefixes.
 */
export function cleanSubtitle(subtitle?: string | null): string {
  if (!subtitle) return '';
  const trimmed = subtitle.trim().replace(/,\s*,+/g, ',').replace(/^[, \t\r\n]+|[, \t\r\n]+$/g, '');
  // If subtitle has bullet sections: e.g. "Song • Faheem Abdullah, , Duha Shah • 1.2M views"
  if (trimmed.includes(' • ')) {
    const parts = trimmed.split(' • ').map(p => p.trim()).filter(Boolean);
    const cleanedParts = parts
      .filter(p => {
        const lower = p.toLowerCase();
        return (
          lower !== 'song' &&
          lower !== 'video' &&
          !lower.includes('views') &&
          !lower.includes('plays') &&
          !lower.includes('subscribers')
        );
      })
      .map(p => {
        // If it looks like year only (e.g. "2023"), preserve as is
        if (/^\d{4}$/.test(p)) return p;
        return formatArtistNames(p);
      })
      .filter(Boolean);

    return cleanedParts.join(' • ');
  }

  // If no bullets, clean directly as artist string
  return formatArtistNames(trimmed);
}
