import { searchTracks } from './innertube';
import { Storage } from './storage';
import {
  normalizeArtworkUrl,
  isKnownBrokenArtwork,
  deriveYouTubeThumbnail,
  isValidVideoId
} from '../utils/thumbnail';
import { formatArtistNames } from '../utils/artist';
import { Track } from '../types/music';

const CACHE_KEY = 'echo_artwork_cache';

/**
 * Pre-populated verified official Google UserContent / YouTube Music artwork
 * for high-priority songs and historical test fixtures.
 */
const VERIFIED_TRACK_MAP: Record<string, { id: string; url: string }> = {
  // 1. Ishq
  'ishq': {
    id: 'f419vqAt8PU',
    url: 'https://yt3.googleusercontent.com/mrfYb0F3sQqIGyVpf8wZ1zuY8AB9VtISZlY0nIOEZE_DfI6Dj29MEkvSjAkEalBZXOJXqn9nLQDVDK2-Og=w360-h360-l90-rj'
  },
  'ishq::faheem abdullah': {
    id: 'f419vqAt8PU',
    url: 'https://yt3.googleusercontent.com/mrfYb0F3sQqIGyVpf8wZ1zuY8AB9VtISZlY0nIOEZE_DfI6Dj29MEkvSjAkEalBZXOJXqn9nLQDVDK2-Og=w360-h360-l90-rj'
  },
  'f419vqAt8PU': {
    id: 'f419vqAt8PU',
    url: 'https://yt3.googleusercontent.com/mrfYb0F3sQqIGyVpf8wZ1zuY8AB9VtISZlY0nIOEZE_DfI6Dj29MEkvSjAkEalBZXOJXqn9nLQDVDK2-Og=w360-h360-l90-rj'
  },
  'Gz3zXhNvd6s': {
    id: 'f419vqAt8PU',
    url: 'https://yt3.googleusercontent.com/mrfYb0F3sQqIGyVpf8wZ1zuY8AB9VtISZlY0nIOEZE_DfI6Dj29MEkvSjAkEalBZXOJXqn9nLQDVDK2-Og=w360-h360-l90-rj'
  },

  // 2. Kesariya
  'kesariya': {
    id: 'NJAv_7lHUIU',
    url: 'https://yt3.googleusercontent.com/CH0SThQN0HOk2eV81GGA-Tiftn58G48iy8lEyKNXJjbDSI9ApKKnmt4ncwr5gO_mZoQvFF3HPfHtky1Y=w360-h360-l90-rj'
  },
  'kesariya::arijit singh': {
    id: 'NJAv_7lHUIU',
    url: 'https://yt3.googleusercontent.com/CH0SThQN0HOk2eV81GGA-Tiftn58G48iy8lEyKNXJjbDSI9ApKKnmt4ncwr5gO_mZoQvFF3HPfHtky1Y=w360-h360-l90-rj'
  },
  'NJAv_7lHUIU': {
    id: 'NJAv_7lHUIU',
    url: 'https://yt3.googleusercontent.com/CH0SThQN0HOk2eV81GGA-Tiftn58G48iy8lEyKNXJjbDSI9ApKKnmt4ncwr5gO_mZoQvFF3HPfHtky1Y=w360-h360-l90-rj'
  },
  'BddP6PYo2gs': {
    id: 'BddP6PYo2gs',
    url: 'https://i.ytimg.com/vi/BddP6PYo2gs/hqdefault.jpg'
  },

  // 3. Apna Bana Le
  'apna bana le': {
    id: 'YALvuUpY_b0',
    url: 'https://yt3.googleusercontent.com/EqN-4y9jQg91mt-94KKI8L1xu3olMS-Fh_WLL5tMlnqh1pSRzt-uWdnTVlY_GBnvLuA_WJmS6FYAXJlZtQ=w360-h360-l90-rj'
  },
  'apna bana le::arijit singh': {
    id: 'YALvuUpY_b0',
    url: 'https://yt3.googleusercontent.com/EqN-4y9jQg91mt-94KKI8L1xu3olMS-Fh_WLL5tMlnqh1pSRzt-uWdnTVlY_GBnvLuA_WJmS6FYAXJlZtQ=w360-h360-l90-rj'
  },
  'YALvuUpY_b0': {
    id: 'YALvuUpY_b0',
    url: 'https://yt3.googleusercontent.com/EqN-4y9jQg91mt-94KKI8L1xu3olMS-Fh_WLL5tMlnqh1pSRzt-uWdnTVlY_GBnvLuA_WJmS6FYAXJlZtQ=w360-h360-l90-rj'
  },
  'u2NAus-WDe0': {
    id: 'YALvuUpY_b0',
    url: 'https://yt3.googleusercontent.com/EqN-4y9jQg91mt-94KKI8L1xu3olMS-Fh_WLL5tMlnqh1pSRzt-uWdnTVlY_GBnvLuA_WJmS6FYAXJlZtQ=w360-h360-l90-rj'
  },

  // 4. Chaleya
  'chaleya': {
    id: 'V_jp5_VAzXk',
    url: 'https://yt3.googleusercontent.com/DuC8PRTm11127t5sQtQ-k8PRHO5JrB1XFyG4WK634cBSHJ-misa0-vkjJVfmpmp8_e5gN8dr5Tw3L0OlSQ=w360-h360-l90-rj'
  },
  'chaleya::arijit singh': {
    id: 'V_jp5_VAzXk',
    url: 'https://yt3.googleusercontent.com/DuC8PRTm11127t5sQtQ-k8PRHO5JrB1XFyG4WK634cBSHJ-misa0-vkjJVfmpmp8_e5gN8dr5Tw3L0OlSQ=w360-h360-l90-rj'
  },
  'V_jp5_VAzXk': {
    id: 'V_jp5_VAzXk',
    url: 'https://yt3.googleusercontent.com/DuC8PRTm11127t5sQtQ-k8PRHO5JrB1XFyG4WK634cBSHJ-misa0-vkjJVfmpmp8_e5gN8dr5Tw3L0OlSQ=w360-h360-l90-rj'
  },
  'VAdGW7QDJUI': {
    id: 'V_jp5_VAzXk',
    url: 'https://yt3.googleusercontent.com/DuC8PRTm11127t5sQtQ-k8PRHO5JrB1XFyG4WK634cBSHJ-misa0-vkjJVfmpmp8_e5gN8dr5Tw3L0OlSQ=w360-h360-l90-rj'
  },

  // 5. Additional frequent tracks
  'lambiyaan si judaiyaan': {
    id: '4wbdPFvJ3ew',
    url: 'https://yt3.googleusercontent.com/EuM2LOtXiT9q8DLnBMHwdDCZXQWI3TaAS2GgXIQJXOCjBxToXSr52b1XURkYf07VZeShtsjZddQgkCaGtA=w360-h360-l90-rj'
  },
  'hamari adhuri kahani': {
    id: 'SwzCJ_MV-AQ',
    url: 'https://yt3.googleusercontent.com/OaBLNbjU_S8D8WrxmohNhbT2Kdwf0nDqBAH_g7McxygomJs2o67VlIFJaSz2izCbPvNMapSsRKYW0-n4=w360-h360-l90-rj'
  },
  've kamleya': {
    id: 'GkJ_wZy0iB4',
    url: 'https://yt3.googleusercontent.com/SkHH8FBBfUOnW1HWQgR1vbf4bMMKAA67kWV2CBywD38QBHa_I1kU7dJ51w43RhIldeflyRwY5c7u35A7=w360-h360-l90-rj'
  },
  'wafa ne bewafai': {
    id: 'Y70eptGR8Vs',
    url: 'https://yt3.googleusercontent.com/FoSt0iskf022PFSf2P88hjSKJtEu4vh0SYB2vQvuqMclV-CYkr6xZy943WLzN2PKKPTSwf6dyjhEx_68=w360-h360-l90-rj'
  },
  'oonchi oonchi deewarein': {
    id: 'muRHHgPS-F8',
    url: 'https://yt3.googleusercontent.com/XYYy66F-Erpe8wj1FoQo97zAWvZmC8TXFgENqNfxWovlBF9wprfnaVw1e7eNcCMY18fmCwhSMPqZfgE=w360-h360-l90-rj'
  },
  'ijazat': {
    id: 'znd7QdAD_Q0',
    url: 'https://yt3.googleusercontent.com/Wb1HK3VlsCyWzbreEj94Q3JyWv7VxheLI9jyrdpQxWskv-pPs2XUANwFjOAPJusILjIVElGuYepCqTrYbg=w360-h360-l90-rj'
  },
  'heeriye': {
    id: 'RLzC55ai0eo',
    url: 'https://i.ytimg.com/vi/RLzC55ai0eo/hqdefault.jpg'
  },
  'agar tum saath ho': {
    id: 'sK7riqg2mr4',
    url: 'https://i.ytimg.com/vi/sK7riqg2mr4/hqdefault.jpg'
  },
  'dil diyan gallan': {
    id: 'SAcpESN_Fk4',
    url: 'https://i.ytimg.com/vi/SAcpESN_Fk4/hqdefault.jpg'
  },
  'tum hi ho': {
    id: 'IJq0yyWug1k',
    url: 'https://i.ytimg.com/vi/IJq0yyWug1k/hqdefault.jpg'
  },
  'tu hi haqeeqat': {
    id: '2CAiycLVy7s',
    url: 'https://i.ytimg.com/vi/2CAiycLVy7s/mqdefault.jpg'
  }
};

// In-memory cache loaded from localStorage
const memoryCache = new Map<string, string>();

function initCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        Object.entries(parsed).forEach(([k, v]) => {
          if (typeof v === 'string') memoryCache.set(k, v);
        });
      }
    }
  } catch {}
}

initCache();

function saveCache() {
  try {
    const obj: Record<string, string> = {};
    memoryCache.forEach((v, k) => {
      obj[k] = v;
    });
    localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch {}
}

function normalizeKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Synchronous lookup for verified artwork.
 */
export function getFastVerifiedArtwork(trackOrItem: {
  id?: string;
  title?: string;
  artists?: any;
  subtitle?: string;
}): string | null {
  if (!trackOrItem) return null;

  // 1. By ID
  if (trackOrItem.id) {
    if (memoryCache.has(trackOrItem.id)) return memoryCache.get(trackOrItem.id)!;
    if (VERIFIED_TRACK_MAP[trackOrItem.id]) return VERIFIED_TRACK_MAP[trackOrItem.id].url;
  }

  // 2. By Title + Artist
  const title = trackOrItem.title ? normalizeKey(trackOrItem.title) : '';
  const artist = trackOrItem.artists
    ? normalizeKey(formatArtistNames(trackOrItem.artists))
    : trackOrItem.subtitle
    ? normalizeKey(trackOrItem.subtitle)
    : '';

  if (title && artist) {
    const comboKey = `${title}::${artist.split(' ')[0]}`;
    if (memoryCache.has(comboKey)) return memoryCache.get(comboKey)!;
    for (const [k, v] of Object.entries(VERIFIED_TRACK_MAP)) {
      if (k.split('::')[0] === title && k.includes('::') && artist.includes(k.split('::')[1])) {
        return v.url;
      }
    }
  }

  // 3. By Title alone
  if (title) {
    if (memoryCache.has(title)) return memoryCache.get(title)!;
    if (VERIFIED_TRACK_MAP[title]) return VERIFIED_TRACK_MAP[title].url;
  }

  return null;
}

// In-flight request deduplication map
const pendingSearches = new Map<string, Promise<string | null>>();

/**
 * Asynchronously recovers real, official artwork for a track.
 * Checks verified cache first, and falls back to live YouTube Music search if needed.
 * Automatically saves recovered artwork to persistent cache and heals Storage.
 */
export async function recoverTrackArtwork(track: {
  id?: string;
  title?: string;
  artists?: any;
  subtitle?: string;
  thumbnailUrl?: string;
}): Promise<string | null> {
  if (!track) return null;

  // 1. If track already has a valid, non-broken URL, return it
  if (track.thumbnailUrl && !isKnownBrokenArtwork(track.thumbnailUrl)) {
    return track.thumbnailUrl;
  }

  // 2. Check instant verified lookup
  const fastMatch = getFastVerifiedArtwork(track);
  if (fastMatch) {
    if (track.id) memoryCache.set(track.id, fastMatch);
    if (track.title) memoryCache.set(normalizeKey(track.title), fastMatch);
    saveCache();

    // Heal storage in background
    if (track.id) Storage.updateTrackArtwork(track.id, fastMatch);
    if (track.title) Storage.updateTrackArtworkByTitle(track.title, fastMatch);

    return fastMatch;
  }

  // 3. Check if track has a valid YouTube ID to derive thumbnail
  if (track.id && isValidVideoId(track.id)) {
    const derived = deriveYouTubeThumbnail(track.id, 'hq');
    memoryCache.set(track.id, derived);
    saveCache();
    Storage.updateTrackArtwork(track.id, derived);
    return derived;
  }

  // 4. Live network query via YouTube Music search
  if (!track.title) return null;

  const artistStr = track.artists
    ? formatArtistNames(track.artists)
    : track.subtitle || '';
  const query = `${track.title} ${artistStr}`.trim();
  const searchKey = normalizeKey(query);

  if (pendingSearches.has(searchKey)) {
    return pendingSearches.get(searchKey)!;
  }

  const searchPromise = (async () => {
    try {
      const results = await searchTracks(query, 'songs');
      if (results && results.songs && results.songs.length > 0) {
        const bestSong = results.songs[0];
        const recoveredUrl = normalizeArtworkUrl(bestSong);
        if (recoveredUrl && !isKnownBrokenArtwork(recoveredUrl)) {
          if (track.id) memoryCache.set(track.id, recoveredUrl);
          if (bestSong.id) memoryCache.set(bestSong.id, recoveredUrl);
          memoryCache.set(normalizeKey(track.title!), recoveredUrl);
          saveCache();

          // Heal storage
          if (track.id) Storage.updateTrackArtwork(track.id, recoveredUrl);
          if (track.title) Storage.updateTrackArtworkByTitle(track.title, recoveredUrl);

          return recoveredUrl;
        }
      }
    } catch (err) {
      console.warn(`[ArtworkRecovery] Live recovery failed for "${track.title}":`, err);
    }
    return null;
  })();

  pendingSearches.set(searchKey, searchPromise);

  try {
    const result = await searchPromise;
    return result;
  } finally {
    pendingSearches.delete(searchKey);
  }
}

/**
 * Scans listening history and heals any missing or broken artwork in-place.
 */
export async function healHistoryArtwork(
  onTrackHealed?: (trackId: string, artworkUrl: string) => void
): Promise<void> {
  try {
    const history = Storage.getHistory();
    if (!history || history.length === 0) return;

    for (const track of history.slice(0, 30)) {
      const currentArt = track.thumbnailUrl;
      const needsHealing = !currentArt || isKnownBrokenArtwork(currentArt);

      if (needsHealing) {
        const recovered = await recoverTrackArtwork(track);
        if (recovered) {
          track.thumbnailUrl = recovered;
          Storage.updateTrackArtwork(track.id, recovered);
          if (onTrackHealed) {
            onTrackHealed(track.id, recovered);
          }
        }
      }
    }
  } catch (err) {
    console.warn('[ArtworkRecovery] Error healing history artwork:', err);
  }
}
