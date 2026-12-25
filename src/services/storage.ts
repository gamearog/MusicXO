import { Track, EchoSettings } from '../types/music';
import { cleanArtistList } from '../utils/artist';
import { normalizeArtworkUrl, isKnownBrokenArtwork } from '../utils/thumbnail';

const LIKED_KEY = 'echo_liked_songs';
const HISTORY_KEY = 'echo_listening_history';
const SETTINGS_KEY = 'echo_user_settings';
const PLAYLISTS_KEY = 'echo_custom_playlists';
const SAVED_QUEUE_KEY = 'echo_persistent_queue';
const SEARCH_HISTORY_KEY = 'echo_search_history';

function sanitizeTrack(t: any): Track {
  if (!t) return t;
  const normalizedThumb = normalizeArtworkUrl(t);
  return {
    ...t,
    artists: cleanArtistList(t.artists),
    thumbnailUrl: normalizedThumb || t.thumbnailUrl || ''
  };
}

export const defaultSettings: EchoSettings = {
  dynamicTheme: true,
  accentColor: '#ED5564',
  glassBlur: 24,
  glassOpacity: 0.55,
  vibrancy: 1.0,
  pureBlack: true,
  ambientLight: true,
  ambientLightStrength: 0.6,
  ambientLightRadius: 1.0,
  ambientLightMode: 'base',
  playerTheme: 'default',

  forceOpus: true,
  audioNormalization: true,
  skipSilence: false,
  crossfade: false,
  crossfadeDuration: 4,
  gapless: true,

  autoPlay: true,
  filterExplicit: false,
  audioOnlyMode: true,
  persistentQueue: true,
  syncSystemVolume: true,
  dynamicIsland: true,
  dynamicIslandAutoHideFullscreen: false,
  dynamicIslandWidth: 108,
  dynamicIslandExpandedSize: 'compact',
  lyricsMode: 'standard',
  lineLyrBorderGlow: false,
};

export const Storage = {
  getLikedSongs(): Track[] {
    try {
      const data = localStorage.getItem(LIKED_KEY);
      return data ? JSON.parse(data).map(sanitizeTrack) : [];
    } catch {
      return [];
    }
  },

  isLiked(id: string): boolean {
    const list = this.getLikedSongs();
    return list.some(t => t.id === id);
  },

  toggleLike(track: Track): boolean {
    const list = this.getLikedSongs();
    const idx = list.findIndex(t => t.id === track.id);
    let liked = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      liked = false;
    } else {
      list.unshift(sanitizeTrack({ ...track, liked: true }));
      liked = true;
    }
    localStorage.setItem(LIKED_KEY, JSON.stringify(list));
    try {
      window.dispatchEvent(new Event('echo_liked_updated'));
    } catch {}
    return liked;
  },

  getHistory(): Track[] {
    try {
      const data = localStorage.getItem(HISTORY_KEY);
      return data ? JSON.parse(data).map(sanitizeTrack) : [];
    } catch {
      return [];
    }
  },

  addToHistory(track: Track) {
    const list = this.getHistory();
    const filtered = list.filter(t => t.id !== track.id);
    filtered.unshift(sanitizeTrack(track));
    // keep latest 100
    localStorage.setItem(HISTORY_KEY, JSON.stringify(filtered.slice(0, 100)));
  },

  updateTrackArtwork(trackId: string, newThumbnailUrl: string): boolean {
    if (!trackId || !newThumbnailUrl) return false;
    let modified = false;

    // 1. Listening History
    try {
      const historyRaw = localStorage.getItem(HISTORY_KEY);
      if (historyRaw) {
        const history: Track[] = JSON.parse(historyRaw);
        let changed = false;
        for (const t of history) {
          if (t.id === trackId && (t.thumbnailUrl !== newThumbnailUrl || isKnownBrokenArtwork(t.thumbnailUrl))) {
            t.thumbnailUrl = newThumbnailUrl;
            changed = true;
          }
        }
        if (changed) {
          localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
          modified = true;
        }
      }
    } catch {}

    // 2. Liked Songs
    try {
      const likedRaw = localStorage.getItem(LIKED_KEY);
      if (likedRaw) {
        const liked: Track[] = JSON.parse(likedRaw);
        let changed = false;
        for (const t of liked) {
          if (t.id === trackId && (t.thumbnailUrl !== newThumbnailUrl || isKnownBrokenArtwork(t.thumbnailUrl))) {
            t.thumbnailUrl = newThumbnailUrl;
            changed = true;
          }
        }
        if (changed) {
          localStorage.setItem(LIKED_KEY, JSON.stringify(liked));
          modified = true;
        }
      }
    } catch {}

    return modified;
  },

  updateTrackArtworkByTitle(title: string, newThumbnailUrl: string): boolean {
    if (!title || !newThumbnailUrl) return false;
    const clean = title.trim().toLowerCase();
    let modified = false;

    try {
      const historyRaw = localStorage.getItem(HISTORY_KEY);
      if (historyRaw) {
        const history: Track[] = JSON.parse(historyRaw);
        let changed = false;
        for (const t of history) {
          if (t.title && t.title.trim().toLowerCase() === clean) {
            if (t.thumbnailUrl !== newThumbnailUrl || isKnownBrokenArtwork(t.thumbnailUrl)) {
              t.thumbnailUrl = newThumbnailUrl;
              changed = true;
            }
          }
        }
        if (changed) {
          localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
          modified = true;
        }
      }
    } catch {}

    return modified;
  },

  getSettings(): EchoSettings {
    try {
      const data = localStorage.getItem(SETTINGS_KEY);
      const merged = data ? { ...defaultSettings, ...JSON.parse(data) } : defaultSettings;
      const w = Number(merged.dynamicIslandWidth);
      merged.dynamicIslandWidth = Number.isFinite(w) ? Math.max(100, Math.min(440, w)) : 108;
      if (!['small', 'compact', 'medium', 'large'].includes(merged.dynamicIslandExpandedSize || '')) {
        merged.dynamicIslandExpandedSize = 'compact';
      }
      if (merged.lyricsMode !== 'standard' && merged.lyricsMode !== 'linelyr') {
        merged.lyricsMode = 'standard';
      }
      merged.lineLyrBorderGlow = Boolean(merged.lineLyrBorderGlow);
      return merged;
    } catch {
      return defaultSettings;
    }
  },

  saveSettings(settings: Partial<EchoSettings>): EchoSettings {
    const current = this.getSettings();
    const merged = { ...current, ...settings };
    if (merged.dynamicIslandWidth !== undefined) {
      const w = Number(merged.dynamicIslandWidth);
      merged.dynamicIslandWidth = Number.isFinite(w) ? Math.max(100, Math.min(440, w)) : 108;
    }
    if (!['small', 'compact', 'medium', 'large'].includes(merged.dynamicIslandExpandedSize || '')) {
      merged.dynamicIslandExpandedSize = 'compact';
    }
    if (merged.lyricsMode !== 'standard' && merged.lyricsMode !== 'linelyr') {
      merged.lyricsMode = 'standard';
    }
    merged.lineLyrBorderGlow = Boolean(merged.lineLyrBorderGlow);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
    return merged;
  },

  getPersistentQueue(): { queue: Track[]; index: number } | null {
    try {
      const data = localStorage.getItem(SAVED_QUEUE_KEY);
      if (!data) return null;
      const parsed = JSON.parse(data);
      return {
        queue: Array.isArray(parsed.queue) ? parsed.queue.map(sanitizeTrack) : [],
        index: parsed.index || 0
      };
    } catch {
      return null;
    }
  },

  savePersistentQueue(queue: Track[], index: number) {
    try {
      localStorage.setItem(SAVED_QUEUE_KEY, JSON.stringify({ queue: queue.map(sanitizeTrack), index }));
    } catch {}
  },

  getPlaylists(): { id: string; name: string; tracks: Track[] }[] {
    try {
      const data = localStorage.getItem(PLAYLISTS_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  savePlaylists(playlists: { id: string; name: string; tracks: Track[] }[]) {
    localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
    try {
      window.dispatchEvent(new Event('echo_playlists_updated'));
    } catch {}
  },

  savePlaylist(playlist: { id: string; name: string; tracks: Track[]; thumbnailUrl?: string }): boolean {
    const list = this.getPlaylists();
    const cleanTracks = (playlist.tracks || []).map(sanitizeTrack);
    // Match only saved playlists (never overwrite user-created `custom_` playlists by name)
    const existingIndex = list.findIndex(p =>
      !p.id.startsWith('custom_') && (
        p.id === playlist.id ||
        p.id === `saved_${playlist.id}`
      )
    );
    if (existingIndex >= 0) {
      if (cleanTracks.length > 0) {
        list[existingIndex].tracks = cleanTracks;
      }
      this.savePlaylists(list);
      return false;
    } else {
      const targetId = playlist.id.startsWith('custom_') || playlist.id.startsWith('saved_')
        ? playlist.id
        : `saved_${playlist.id}`;
      const newSaved = {
        id: targetId,
        name: playlist.name || 'Saved Playlist',
        tracks: cleanTracks,
      };
      list.unshift(newSaved);
      this.savePlaylists(list);
      return true;
    }
  },

  isPlaylistSaved(playlistId: string, _title?: string): boolean {
    if (playlistId.startsWith('custom_')) return false;
    const list = this.getPlaylists();
    return list.some(p =>
      !p.id.startsWith('custom_') && (
        p.id === playlistId ||
        p.id === `saved_${playlistId}`
      )
    );
  },

  unsavePlaylist(playlistId: string, _title?: string): boolean {
    if (playlistId.startsWith('custom_')) return false;
    const list = this.getPlaylists();
    const filtered = list.filter(p =>
      p.id.startsWith('custom_') || (
        p.id !== playlistId &&
        p.id !== `saved_${playlistId}`
      )
    );
    if (filtered.length !== list.length) {
      this.savePlaylists(filtered);
      return true;
    }
    return false;
  },

  createPlaylist(name: string, firstTrack?: Track): { id: string; name: string; tracks: Track[] } {
    const list = this.getPlaylists();
    const newPl = {
      id: `custom_${Date.now()}`,
      name: name || 'My Playlist',
      tracks: firstTrack ? [firstTrack] : []
    };
    list.unshift(newPl);
    this.savePlaylists(list);
    return newPl;
  },

  addTrackToPlaylist(playlistId: string, track: Track): boolean {
    const list = this.getPlaylists();
    const pl = list.find(p => p.id === playlistId);
    if (!pl) return false;
    if (!pl.tracks.some(t => t.id === track.id)) {
      pl.tracks.push(sanitizeTrack(track));
      this.savePlaylists(list);
      return true;
    }
    return false;
  },

  renamePlaylist(playlistId: string, newName: string): boolean {
    const list = this.getPlaylists();
    const pl = list.find(p => p.id === playlistId);
    if (!pl) return false;
    const trimmed = newName.trim();
    if (!trimmed) return false;
    pl.name = trimmed;
    this.savePlaylists(list);
    return true;
  },

  deletePlaylist(playlistId: string): boolean {
    const list = this.getPlaylists();
    const filtered = list.filter(p => p.id !== playlistId);
    if (filtered.length !== list.length) {
      this.savePlaylists(filtered);
      return true;
    }
    return false;
  },

  removeTrackFromPlaylist(playlistId: string, trackId: string): boolean {
    const list = this.getPlaylists();
    const pl = list.find(p => p.id === playlistId);
    if (!pl) return false;
    pl.tracks = pl.tracks.filter(t => t.id !== trackId);
    this.savePlaylists(list);
    return true;
  },

  getSearchHistory(): string[] {
    try {
      const data = localStorage.getItem(SEARCH_HISTORY_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  addSearchHistory(query: string): string[] {
    const trimmed = query.trim();
    if (!trimmed) return this.getSearchHistory();
    const current = this.getSearchHistory();
    // Deduplicate case-insensitively and move newest to top
    const filtered = current.filter(q => q.toLowerCase() !== trimmed.toLowerCase());
    filtered.unshift(trimmed);
    const updated = filtered.slice(0, 15);
    try {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(updated));
    } catch {}
    return updated;
  },

  removeSearchHistoryItem(query: string): string[] {
    const current = this.getSearchHistory();
    const updated = current.filter(q => q.toLowerCase() !== query.toLowerCase());
    try {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(updated));
    } catch {}
    return updated;
  },

  clearSearchHistory(): void {
    try {
      localStorage.removeItem(SEARCH_HISTORY_KEY);
    } catch {}
  },

  /**
   * Clears cached metadata and listening/search history without deleting user playlists or liked songs.
   */
  clearCacheAndHistory(): void {
    try {
      localStorage.removeItem(HISTORY_KEY);
      localStorage.removeItem(SEARCH_HISTORY_KEY);
      localStorage.removeItem(SAVED_QUEUE_KEY);
      localStorage.removeItem('echo_artwork_cache');
      localStorage.removeItem('echo_lyrics_cache_v1');
      window.dispatchEvent(new Event('echo_playlists_updated'));
    } catch {}
  }
};
