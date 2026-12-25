import { LyricsResult } from '../../types/music';
import { LyricsQuery } from './types';
import { cleanSongTitle, normalizeCompareText } from './matcher';

const CACHE_STORAGE_KEY = 'echo_lyrics_cache_v2';
const MAX_MEMORY_ENTRIES = 120;
const MAX_STORAGE_ENTRIES = 60;
const MISS_TTL_MS = 10 * 60 * 1000; // 10 minutes for transient/offline misses
const HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface CachedEntry {
  key: string;
  result: LyricsResult | null;
  storedAt: number;
}

const memoryCache = new Map<string, CachedEntry>();

export function buildLyricsCacheKey(query: LyricsQuery): string {
  const normTitle = normalizeCompareText(cleanSongTitle(query.title, false));
  const normArtist = normalizeCompareText(query.artists[0] || '');
  const durBucket = typeof query.duration === 'number' && query.duration > 0
    ? Math.round(query.duration)
    : 0;
  const idPart = query.videoId ? query.videoId.trim() : '';
  return `${idPart}::${normTitle}::${normArtist}::${durBucket}`;
}

function loadPersistentStore(): Record<string, CachedEntry> {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePersistentStore(store: Record<string, CachedEntry>): void {
  try {
    const entries = Object.values(store)
      .filter(e => e.result !== null)
      .sort((a, b) => b.storedAt - a.storedAt)
      .slice(0, MAX_STORAGE_ENTRIES);
    const trimmed: Record<string, CachedEntry> = {};
    for (const entry of entries) {
      trimmed[entry.key] = entry;
    }
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {}
}

export function getCachedLyrics(query: LyricsQuery): { hit: boolean; result: LyricsResult | null } {
  const key = buildLyricsCacheKey(query);
  const now = Date.now();

  const mem = memoryCache.get(key);
  if (mem) {
    const ttl = mem.result ? HIT_TTL_MS : MISS_TTL_MS;
    if (now - mem.storedAt < ttl) {
      // Refresh LRU order
      memoryCache.delete(key);
      memoryCache.set(key, mem);
      return { hit: true, result: mem.result };
    }
    memoryCache.delete(key);
  }

  const persisted = loadPersistentStore();
  const entry = persisted[key];
  if (entry && entry.result && now - entry.storedAt < HIT_TTL_MS) {
    memoryCache.set(key, entry);
    return { hit: true, result: entry.result };
  }

  return { hit: false, result: null };
}

export function setCachedLyrics(query: LyricsQuery, result: LyricsResult | null): void {
  const key = buildLyricsCacheKey(query);
  const entry: CachedEntry = {
    key,
    result,
    storedAt: Date.now(),
  };

  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  memoryCache.set(key, entry);

  if (result && (result.synced.length > 0 || (result.plain && result.plain.trim().length > 0))) {
    const store = loadPersistentStore();
    store[key] = entry;
    savePersistentStore(store);
  }
}

export function clearLyricsCache(): void {
  memoryCache.clear();
  try {
    localStorage.removeItem(CACHE_STORAGE_KEY);
    localStorage.removeItem('echo_lyrics_cache_v1');
  } catch {}
}
