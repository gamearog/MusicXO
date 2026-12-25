/**
 * Optimizes YouTube Music thumbnails for rapid loading, minimal network footprint,
 * and high-DPI display clarity.
 */

export type ThumbnailSize = 'small' | 'medium' | 'large' | 'original';

const SIZE_MAP: Record<ThumbnailSize, number> = {
  small: 180,    // Compact rows, search results, mini-player (~15-30 KB)
  medium: 360,   // Standard grid cards (~50-80 KB)
  large: 640,    // Collection headers, full player (~120-200 KB)
  original: 1200 // Max fidelity desktop full screen
};

export function getThumbnailUrl(url: string | undefined | null, targetSize: ThumbnailSize = 'medium'): string {
  if (!url) return '';
  const size = SIZE_MAP[targetSize] || 360;

  // Google User Content (lh3.googleusercontent.com, etc.)
  if (url.includes('googleusercontent.com')) {
    const cleanPath = url.split('?')[0];
    const baseUrl = cleanPath.split('=')[0];
    return `${baseUrl}=w${size}-h${size}-l90-rj`;
  }

  // YouTube Image CDN (i.ytimg.com)
  if (url.includes('i.ytimg.com')) {
    const targetQuality = size >= 800 ? 'maxresdefault.jpg' : (size >= 300 ? 'hqdefault.jpg' : 'mqdefault.jpg');
    return url.replace(/(default|mqdefault|hqdefault|sddefault|maxresdefault)\.jpg/, targetQuality);
  }

  // yt3.ggpht.com
  if (url.includes('yt3.ggpht.com')) {
    const baseUrl = url.split('=')[0].split('-s')[0];
    return `${baseUrl}=s${size}`;
  }

  return url;
}

/**
 * Backwards compatibility helper.
 */
export function getHighResThumbnail(url: string | undefined | null, width = 640, height = 640): string {
  if (!url) return '';
  const size = Math.max(width, height);

  if (url.includes('googleusercontent.com')) {
    const cleanPath = url.split('?')[0];
    const baseUrl = cleanPath.split('=')[0];
    return `${baseUrl}=w${size}-h${size}-l90-rj`;
  }

  if (url.includes('i.ytimg.com')) {
    const targetQuality = size >= 800 ? 'maxresdefault.jpg' : 'hqdefault.jpg';
    return url.replace(/(default|mqdefault|hqdefault|sddefault|maxresdefault)\.jpg/, targetQuality);
  }

  if (url.includes('yt3.ggpht.com')) {
    const baseUrl = url.split('=')[0].split('-s')[0];
    return `${baseUrl}=s${size}`;
  }

  return url;
}

/**
 * Known invalid or dead YouTube video IDs that return 404s/grey placeholders.
 */
export const KNOWN_DEAD_VIDEO_IDS = new Set<string>([
  'Gz3zXhNvd6s', // broken old Ishq ID
  'u2NAus-WDe0', // broken old Apna Bana Le ID
  'VAdGW7QDJUI', // broken old Chaleya ID
]);

export function isKnownBrokenArtwork(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return true;
  const trimmed = url.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return true;
  for (const deadId of KNOWN_DEAD_VIDEO_IDS) {
    if (trimmed.includes(deadId)) return true;
  }
  return false;
}

export function isValidVideoId(id: string | undefined | null): boolean {
  if (!id || typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (KNOWN_DEAD_VIDEO_IDS.has(trimmed)) return false;
  return /^[a-zA-Z0-9_-]{11}$/.test(trimmed);
}

export function deriveYouTubeThumbnail(videoId: string, quality: 'hq' | 'mq' | 'default' = 'hq'): string {
  const q = quality === 'hq' ? 'hqdefault' : quality === 'mq' ? 'mqdefault' : 'default';
  return `https://i.ytimg.com/vi/${videoId}/${q}.jpg`;
}

function extractRawStringUrl(val: any): string | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:image')) {
      return trimmed;
    }
    if (trimmed.startsWith('//')) {
      return `https:${trimmed}`;
    }
  } else if (typeof val === 'object') {
    if (val.url && typeof val.url === 'string') return extractRawStringUrl(val.url);
    if (val.src && typeof val.src === 'string') return extractRawStringUrl(val.src);
    if (val.thumbnailUrl && typeof val.thumbnailUrl === 'string') return extractRawStringUrl(val.thumbnailUrl);
  }
  return null;
}

/**
 * Normalizes artwork from any track, card, or raw API response.
 * Checks all possible property variants (thumbnailUrl, thumbnail, artwork, artworkUrl, albumArt, images, thumbnails, album.thumbnailUrl).
 * If valid artwork exists, returns high-res / optimized URL.
 * If missing or broken, derives YouTube thumbnail from videoId if valid.
 */
export function normalizeArtworkUrl(input: any): string {
  if (!input) return '';
  if (typeof input === 'string') {
    return isKnownBrokenArtwork(input) ? '' : getThumbnailUrl(input, 'medium');
  }

  // 1. Check all possible artwork fields in priority order
  const candidates: any[] = [
    input.thumbnailUrl,
    input.thumbnail,
    input.artworkUrl,
    input.artwork,
    input.albumArt,
    input.coverArt,
    input.album?.thumbnailUrl,
    input.album?.thumbnail,
    input.album?.cover,
  ];

  // Also check thumbnails/images arrays
  if (Array.isArray(input.thumbnails) && input.thumbnails.length > 0) {
    candidates.push(input.thumbnails[input.thumbnails.length - 1]);
  }
  if (Array.isArray(input.images) && input.images.length > 0) {
    candidates.push(input.images[input.images.length - 1]);
  }

  for (const c of candidates) {
    const rawUrl = extractRawStringUrl(c);
    if (rawUrl && !isKnownBrokenArtwork(rawUrl)) {
      return getThumbnailUrl(rawUrl, 'medium');
    }
  }

  // 2. Derive from valid video ID if available
  const videoId = input.videoId || input.id;
  if (isValidVideoId(videoId)) {
    return deriveYouTubeThumbnail(videoId, 'hq');
  }

  return '';
}

/**
 * Generates an ordered list of fallback URLs for a track or item.
 */
export function getFallbackThumbnails(input: any): string[] {
  if (!input) return [];
  const urls: string[] = [];
  const seen = new Set<string>();

  const add = (u: string | null | undefined) => {
    if (!u) return;
    const clean = u.trim();
    if (!clean || isKnownBrokenArtwork(clean) || seen.has(clean)) return;
    seen.add(clean);
    urls.push(clean);
  };

  if (typeof input === 'string') {
    add(input);
    return urls;
  }

  // Add primary normalized
  const primary = normalizeArtworkUrl(input);
  if (primary) add(primary);

  // Add other candidate fields
  const candidates: any[] = [
    input.thumbnailUrl,
    input.thumbnail,
    input.artworkUrl,
    input.artwork,
    input.albumArt,
    input.coverArt,
    input.album?.thumbnailUrl,
  ];

  if (Array.isArray(input.thumbnails)) {
    for (const t of input.thumbnails) candidates.push(t);
  }
  if (Array.isArray(input.images)) {
    for (const img of input.images) candidates.push(img);
  }

  for (const c of candidates) {
    const raw = extractRawStringUrl(c);
    if (raw) {
      add(getThumbnailUrl(raw, 'medium'));
      add(raw);
    }
  }

  // Add YouTube derivatives if valid videoId
  const videoId = input.videoId || input.id;
  if (isValidVideoId(videoId)) {
    add(deriveYouTubeThumbnail(videoId, 'hq'));
    add(deriveYouTubeThumbnail(videoId, 'mq'));
    add(deriveYouTubeThumbnail(videoId, 'default'));
  }

  return urls;
}
