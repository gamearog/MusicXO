import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { 
  Play, Pause, SkipBack, SkipForward, Shuffle, Repeat, Repeat1, 
  Volume2, VolumeX, Heart, Search, Home, Compass, 
  Library, Plus, Equal, MessageSquareQuote, Laptop2, Maximize2, 
  Mic2, Music2, Check, ChevronLeft, ListMusic, Pencil, Trash2, X,
  Settings as SettingsIcon, Minus, Square, Copy, Clapperboard
} from 'lucide-react';
import { CinematicHost } from '../features/cinematic';
import { usePlayer, usePlayerTime } from '../context/PlayerContext';
import { useActiveLyricIndex } from '../hooks/useActiveLyricIndex';
import { Storage } from '../services/storage';
import { NavTab } from './Sidebar';
import { getHighResThumbnail } from '../utils/thumbnail';
import { formatArtistNames } from '../utils/artist';
import { handleSongDragStart } from '../utils/dragDrop';
import { Track } from '../types/music';
import { MUSICXO_LOGO_DATA_URL } from '../assets/logo';

import { HomePage } from '../pages/HomePage';
import { ExplorePage } from '../pages/ExplorePage';
import { SearchPage } from '../pages/SearchPage';
import { LibraryPage } from '../pages/LibraryPage';
import { SettingsPage } from '../pages/SettingsPage';
import { CollectionPage } from '../pages/CollectionPage';
import { InteractiveBackground } from './InteractiveBackground';

interface CasualThemeProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  selectedCollectionId: string | null;
  onOpenCollection: (browseId: string) => void;
  onBackFromCollection: () => void;
  onSearchQuery?: (query: string) => void;
  searchQuery?: string;
}

function formatTime(seconds: number): string {
  if (isNaN(seconds) || !Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

const AudioEqualizerIcon: React.FC<{ isPlaying: boolean }> = ({ isPlaying }) => {
  return (
    <div className="flex items-end space-x-0.5 h-3.5 w-3.5 flex-shrink-0" title={isPlaying ? "Playing" : "Paused"}>
      <span 
        className={`w-0.5 bg-white/90 rounded-full transition-all duration-300 ${
          isPlaying ? 'animate-pulse h-3.5' : 'h-1.5 opacity-40'
        }`} 
      />
      <span 
        className={`w-0.5 bg-white/90 rounded-full transition-all duration-200 ${
          isPlaying ? 'animate-pulse h-2' : 'h-3 opacity-40'
        }`}
        style={{ animationDelay: '150ms' }}
      />
      <span 
        className={`w-0.5 bg-white/90 rounded-full transition-all duration-300 ${
          isPlaying ? 'animate-pulse h-3.5' : 'h-2 opacity-40'
        }`}
        style={{ animationDelay: '300ms' }}
      />
      <span 
        className={`w-0.5 bg-white/90 rounded-full transition-all duration-150 ${
          isPlaying ? 'animate-pulse h-1.5' : 'h-1 opacity-40'
        }`}
        style={{ animationDelay: '75ms' }}
      />
    </div>
  );
};

interface CasualSidebarSearchProps {
  onSearchQuery?: (query: string) => void;
  onBeforeSearch: () => void;
}

const CasualSidebarSearch: React.FC<CasualSidebarSearchProps> = React.memo(({ onSearchQuery, onBeforeSearch }) => {
  const [searchInput, setSearchInput] = useState('');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    onBeforeSearch();
    if (onSearchQuery) {
      onSearchQuery(searchInput.trim());
    }
  };

  return (
    <form onSubmit={handleSearchSubmit} className="mb-3 flex-shrink-0">
      <div
        className="flex items-center px-3 py-2 rounded-2xl bg-white/[0.08] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] text-white/70 focus-within:bg-white/[0.14] focus-within:border-white/30 transition-[background-color,border-color] duration-150"
      >
        <Search className="w-3.5 h-3.5 text-white/50 mr-2 flex-shrink-0" />
        <input
          type="text"
          placeholder="Search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="bg-transparent border-none outline-none text-xs text-white placeholder-white/45 w-full font-medium"
        />
      </div>
    </form>
  );
});

interface CasualTimelineScrubberProps {
  duration: number;
  onSeek: (time: number) => void;
}

const CasualTimelineScrubber: React.FC<CasualTimelineScrubberProps> = React.memo(({ duration, onSeek }) => {
  const currentTime = usePlayerTime();
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubValue, setScrubValue] = useState<number | null>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);

  const validDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const effectiveTime = isScrubbing && scrubValue !== null ? scrubValue : currentTime;
  const progressRatio = validDuration > 0 ? Math.min(1, Math.max(0, effectiveTime / validDuration)) : 0;

  const calculateSeekTime = (clientX: number): number => {
    const el = scrubberRef.current;
    if (!el || validDuration <= 0) return 0;
    const rect = el.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return pos * validDuration;
  };

  const handleScrubberMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (validDuration <= 0) return;
    const initialTime = calculateSeekTime(e.clientX);
    setIsScrubbing(true);
    setScrubValue(initialTime);

    const onMouseMove = (moveEvent: MouseEvent) => {
      const newTime = calculateSeekTime(moveEvent.clientX);
      setScrubValue(newTime);
    };

    const onMouseUp = (upEvent: MouseEvent) => {
      const finalTime = calculateSeekTime(upEvent.clientX);
      onSeek(finalTime);
      setIsScrubbing(false);
      setScrubValue(null);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  return (
    <div className="w-full flex items-center space-x-2.5">
      <span className="text-[11px] text-white/50 font-mono w-9 text-right select-none">
        {formatTime(effectiveTime)}
      </span>

      <div
        ref={scrubberRef}
        onMouseDown={handleScrubberMouseDown}
        className="flex-1 h-1 bg-white/20 hover:h-1.5 rounded-full relative cursor-pointer group transition-all"
      >
        <div
          className="h-full bg-white rounded-full relative"
          style={{ width: `${progressRatio * 100}%` }}
        >
          <div className="w-2.5 h-2.5 bg-white rounded-full absolute right-0 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 shadow-sm transition-opacity" />
        </div>
      </div>

      <span className="text-[11px] text-white/50 font-mono w-9 select-none">
        {formatTime(validDuration)}
      </span>
    </div>
  );
});

export const CasualTheme: React.FC<CasualThemeProps> = ({
  activeTab,
  onSelectTab,
  selectedCollectionId,
  onOpenCollection,
  onBackFromCollection,
  onSearchQuery,
  searchQuery,
}) => {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    duration,
    volume,
    isMuted,
    toggleMute,
    repeatMode,
    isShuffle,
    queue,
    queueIndex,
    lyrics,
    plainLyrics,
    lyricsSyncMode,
    lyricsStatus,
    getAudioElement,
    togglePlay,
    seek,
    setVolume,
    next,
    prev,
    toggleRepeat,
    toggleShuffle,
    playQueueIndex,
    reorderQueue,
  } = usePlayer();

  // Navigation & Player State: Player/Lyrics view only opens when user explicitly triggers it
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [isLiked, setIsLiked] = useState(() => (currentTrack ? Storage.isLiked(currentTrack.id) : false));

  // Native Windows Titlebar State
  const [isMaximized, setIsMaximized] = useState(false);

  // Playlists State
  const [playlists, setPlaylists] = useState(() => Storage.getPlaylists());
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [dragTargetPlaylistId, setDragTargetPlaylistId] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  // Queue Drag & Drop State
  const [draggedQueueIndex, setDraggedQueueIndex] = useState<number | null>(null);
  const [queueDropTargetIndex, setQueueDropTargetIndex] = useState<number | null>(null);
  const isQueueDraggingRef = useRef(false);

  // Lyrics Clamped Smooth Transform State
  const lyricsContainerRef = useRef<HTMLDivElement | null>(null);
  const lyricsContentRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Map<number, HTMLParagraphElement>>(new Map());
  const [lyricsTranslateY, setLyricsTranslateY] = useState(0);
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Listen for Electron window maximized state
  useEffect(() => {
    const api = (window as any).electronAPI;
    let unsubscribe: (() => void) | undefined;
    if (api?.isMaximized) {
      api.isMaximized().then(setIsMaximized).catch(() => {});
      unsubscribe = api.onMaximizedState?.((max: boolean) => setIsMaximized(max));
    }
    return () => {
      unsubscribe?.();
    };
  }, []);

  const handleMinimize = () => (window as any).electronAPI?.minimize();
  const handleMaximize = () => (window as any).electronAPI?.maximize();
  const handleClose = () => (window as any).electronAPI?.close();

  // Refresh playlists on mount and updates
  const refreshPlaylists = () => {
    setPlaylists(Storage.getPlaylists());
  };

  useEffect(() => {
    const handleStorageChange = () => refreshPlaylists();
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('echo_playlists_updated', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('echo_playlists_updated', handleStorageChange);
    };
  }, []);

  // Sync like state on track change or like toggle events
  useEffect(() => {
    const syncLiked = () => {
      setIsLiked(currentTrack ? Storage.isLiked(currentTrack.id) : false);
    };
    syncLiked();
    window.addEventListener('echo_liked_updated', syncLiked);
    return () => window.removeEventListener('echo_liked_updated', syncLiked);
  }, [currentTrack?.id]);

  // Passive audio-clock synchronized lyric line & word index
  const { activeIndex: activeLyricIndex, activeWordIndex } = useActiveLyricIndex({
    getAudioElement,
    lyrics,
    trackId: currentTrack?.id,
    enabled: isPlayerOpen && lyrics.length > 0 && lyricsSyncMode !== 'plain',
  });

  // Reset manual scroll and scroll timeout on track switch or unmount
  useEffect(() => {
    setIsUserScrolling(false);
    setLyricsTranslateY(0);
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = null;
    }
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = null;
      }
    };
  }, [currentTrack?.id]);

  // -------------------------------------------------------------------------
  // CLAMPED BOUNDED SMOOTH LYRICS TRANSLATION (NO EMPTY OVERSCROLL)
  // -------------------------------------------------------------------------
  const calculateClampedY = (targetY: number) => {
    const container = lyricsContainerRef.current;
    const content = lyricsContentRef.current;
    if (!container || !content) return 0;

    const containerHeight = container.clientHeight;
    const contentHeight = content.scrollHeight;

    // Maximum translation (top boundary): cannot scroll past the first lyric
    const maxTranslateY = 0;

    // Minimum translation (bottom boundary): cannot scroll past the last lyric
    const minTranslateY = contentHeight > containerHeight
      ? -(contentHeight - containerHeight + 40)
      : 0;

    return Math.max(minTranslateY, Math.min(maxTranslateY, targetY));
  };

  const syncScrollPosition = () => {
    if (!isPlayerOpen || isUserScrolling || !lyrics || lyrics.length === 0) {
      return;
    }

    if (activeLyricIndex < 0) {
      setLyricsTranslateY(0);
      return;
    }

    const container = lyricsContainerRef.current;
    if (!container) return;

    const activeEl = lineRefs.current.get(activeLyricIndex);
    if (!activeEl) return;

    const containerHeight = container.clientHeight;
    const lineOffsetTop = activeEl.offsetTop;
    const lineHeight = activeEl.offsetHeight;

    // Align active lyric to natural reading eye-level (~38% from top)
    const focalPoint = containerHeight * 0.38;
    const desiredY = -(lineOffsetTop + lineHeight / 2 - focalPoint);

    setLyricsTranslateY(calculateClampedY(desiredY));
  };

  useLayoutEffect(() => {
    syncScrollPosition();
  }, [activeLyricIndex, isPlayerOpen, isUserScrolling, lyrics]);

  useEffect(() => {
    const container = lyricsContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      syncScrollPosition();
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [activeLyricIndex, isPlayerOpen, isUserScrolling, lyrics]);

  // Handle user manual scroll / wheel: strictly clamped to content bounds
  const handleLyricsWheel = (e: React.WheelEvent) => {
    setIsUserScrolling(true);
    setLyricsTranslateY((prev) => calculateClampedY(prev - e.deltaY * 0.85));

    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    // Re-lock to playback after 3.5s of no wheel activity
    scrollTimeoutRef.current = setTimeout(() => {
      setIsUserScrolling(false);
    }, 3500);
  };

  const handleSeekLyric = (time: number) => {
    seek(time);
    setIsUserScrolling(false);
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
  };

  // -------------------------------------------------------------------------
  // PLAYLIST SYSTEM (LEFT SIDEBAR)
  // -------------------------------------------------------------------------
  const handleCreatePlaylist = () => {
    const existing = Storage.getPlaylists();
    let num = 1;
    let newName = `New Playlist ${num}`;
    while (existing.some((p) => p.name.toLowerCase() === newName.toLowerCase())) {
      num++;
      newName = `New Playlist ${num}`;
    }

    const newPl = Storage.createPlaylist(newName);
    refreshPlaylists();
    setEditingPlaylistId(newPl.id);
    setEditingName(newPl.name);
  };

  const handleSaveRename = (playlistId: string) => {
    if (editingName.trim()) {
      Storage.renamePlaylist(playlistId, editingName.trim());
      refreshPlaylists();
      window.dispatchEvent(new CustomEvent('echo_playlists_updated'));
    }
    setEditingPlaylistId(null);
    setEditingName('');
  };

  const handleDeletePlaylist = (e: React.MouseEvent, playlistId: string) => {
    e.stopPropagation();
    if (confirm('Delete this playlist?')) {
      Storage.deletePlaylist(playlistId);
      refreshPlaylists();
      window.dispatchEvent(new CustomEvent('echo_playlists_updated'));
      if (selectedCollectionId === playlistId) {
        onBackFromCollection();
      }
    }
  };

  const handlePlaylistDragOver = (e: React.DragEvent, playlistId: string) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    setDragTargetPlaylistId(playlistId);
  };

  const handlePlaylistDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTargetPlaylistId(null);
  };

  const handlePlaylistDrop = (e: React.DragEvent, playlist: { id: string; name: string }) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTargetPlaylistId(null);

    try {
      const raw = e.dataTransfer.getData('application/json');
      if (raw) {
        const track: Track = JSON.parse(raw);
        if (track && track.id) {
          const added = Storage.addTrackToPlaylist(playlist.id, track);
          refreshPlaylists();
          window.dispatchEvent(new CustomEvent('echo_playlists_updated'));
          setFeedbackToast(added ? `Added "${track.title}" to ${playlist.name}` : `"${track.title}" is already in ${playlist.name}`);
          setTimeout(() => setFeedbackToast(null), 2500);
        }
      }
    } catch (err) {
      console.error('Failed to drop track onto playlist:', err);
    }
  };

  // -------------------------------------------------------------------------
  // QUEUE REORDERING DRAG AND DROP
  // -------------------------------------------------------------------------
  const handleQueueDragStart = (e: React.DragEvent, index: number, track: Track) => {
    e.stopPropagation();
    isQueueDraggingRef.current = true;
    setDraggedQueueIndex(index);
    e.dataTransfer.setData('echo/queue-index', String(index));
    e.dataTransfer.setData('application/json', JSON.stringify(track));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleQueueDragEnd = (e: React.DragEvent) => {
    e.stopPropagation();
    setDraggedQueueIndex(null);
    setQueueDropTargetIndex(null);
    setTimeout(() => {
      isQueueDraggingRef.current = false;
    }, 150);
  };

  const handleQueueDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';

    const rect = e.currentTarget.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    const target = e.clientY < midY ? index : index + 1;

    if (queueDropTargetIndex !== target) {
      setQueueDropTargetIndex(target);
    }
  };

  const handleQueueDrop = (e: React.DragEvent, fallbackIndex: number) => {
    e.preventDefault();
    e.stopPropagation();

    const rect = e.currentTarget.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    const computedDropIndex = e.clientY < midY ? fallbackIndex : fallbackIndex + 1;
    const resolvedTarget = queueDropTargetIndex !== null ? queueDropTargetIndex : computedDropIndex;

    const fromIdxStr = e.dataTransfer.getData('echo/queue-index');
    setDraggedQueueIndex(null);
    setQueueDropTargetIndex(null);
    setTimeout(() => {
      isQueueDraggingRef.current = false;
    }, 150);

    if (fromIdxStr !== '') {
      const fromIdx = parseInt(fromIdxStr, 10);
      if (!isNaN(fromIdx) && fromIdx >= 0 && fromIdx < queue.length) {
        let finalTarget = resolvedTarget;
        if (fromIdx < finalTarget) {
          finalTarget = finalTarget - 1;
        }
        finalTarget = Math.max(0, Math.min(queue.length - 1, finalTarget));
        if (fromIdx !== finalTarget) {
          reorderQueue(fromIdx, finalTarget);
        }
      }
    }
  };

  // -------------------------------------------------------------------------
  // NAVIGATION & CONTROLS
  // -------------------------------------------------------------------------
  const handleTabClick = (tab: NavTab) => {
    onBackFromCollection();
    onSelectTab(tab);
    setIsPlayerOpen(false); // Navigating always returns to the main page content
  };

  const handleLikeToggle = () => {
    if (!currentTrack) return;
    const liked = Storage.toggleLike(currentTrack);
    setIsLiked(liked);
  };

  const upcomingTracks = queue.slice(queueIndex + 1);

  const backdropArt = currentTrack?.thumbnailUrl
    ? getHighResThumbnail(currentTrack.thumbnailUrl)
    : '';

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none bg-black text-white flex flex-col p-2.5 sm:p-3 gap-2.5">
      {/* Toast notification for drag/drop feedback */}
      {feedbackToast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-black/85 backdrop-blur-xl border border-white/20 text-xs text-white font-medium shadow-2xl animate-in fade-in duration-200 pointer-events-none">
          {feedbackToast}
        </div>
      )}

      {/* =========================================================================
          1. FULL-PAGE BLURRED ARTWORK BACKGROUND
          ========================================================================= */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        {backdropArt ? (
          <div
            className="absolute inset-[-15%] bg-cover bg-center transition-all duration-1000 ease-out"
            style={{
              backgroundImage: `url(${backdropArt})`,
              filter: 'blur(75px) saturate(1.4) brightness(0.7)',
              transform: 'scale(1.25) translate3d(0, 0, 0)',
              willChange: 'transform',
            }}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1c1917] via-[#0c0a09] to-[#040404]" />
        )}
        <div className="fixed inset-0 bg-black/40 pointer-events-none" />
        <div className="fixed inset-0 bg-radial-gradient from-transparent via-black/15 to-black/55 pointer-events-none" />
        <InteractiveBackground intensity={0.75} />
      </div>

      {/* =========================================================================
          2. TOP HEADER BAR: DRAG REGION & WINDOWS-NATIVE WINDOW CONTROLS (TOP-RIGHT)
          ========================================================================= */}
      <header className="relative z-20 h-7 w-full flex items-center justify-between px-2 window-drag-region flex-shrink-0 select-none">
        <div className="flex items-center space-x-2 window-no-drag">
          <img src={MUSICXO_LOGO_DATA_URL} alt="musicXO" className="w-4 h-4 object-contain" />
          <span className="text-[11px] font-semibold tracking-wider text-white/60">
            music<span className="text-white font-bold">XO</span>
          </span>
        </div>

        {/* Windows Native Controls on TOP-RIGHT per Requirement 11 */}
        <div className="flex items-center space-x-0 window-no-drag h-full">
          <button
            onClick={handleMinimize}
            className="h-full px-2.5 text-white/60 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center"
            title="Minimize"
            aria-label="Minimize"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleMaximize}
            className="h-full px-2.5 text-white/60 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center"
            title={isMaximized ? "Restore" : "Maximize"}
            aria-label={isMaximized ? "Restore" : "Maximize"}
          >
            {isMaximized ? (
              <Copy className="w-3 h-3 rotate-180" />
            ) : (
              <Square className="w-3 h-3" />
            )}
          </button>
          <button
            onClick={handleClose}
            className="h-full px-2.5 text-white/60 hover:text-white hover:bg-red-600 transition-colors flex items-center justify-center"
            title="Close"
            aria-label="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* =========================================================================
          3. MAIN 3-COLUMN WORKSPACE
          Left: Sidebar + Playlists | Center: Content or Lyrics | Right: Queue ONLY
          ========================================================================= */}
      <div className="relative z-10 flex flex-1 min-h-0 gap-2.5 sm:gap-3 overflow-hidden">
        
        {/* -----------------------------------------------------------------------
            LEFT PANEL: FROSTED GLASS SIDEBAR & USER PLAYLISTS
            ----------------------------------------------------------------------- */}
        <aside 
          className="w-56 sm:w-60 flex-shrink-0 h-full rounded-[26px] sm:rounded-[30px] liquid-glass p-3 sm:p-3.5 flex flex-col overflow-hidden transition-[width,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
          aria-label="Casual Navigation Sidebar"
        >
          {/* Search Pill Input - Isolated state so typing does not re-render entire layout */}
          <CasualSidebarSearch 
            onSearchQuery={onSearchQuery}
            onBeforeSearch={() => {
              onSelectTab('search');
              setIsPlayerOpen(false);
            }}
          />

          {/* Navigation Links in Required Order: Home, Explore, Search, Library, Settings */}
          <nav className="space-y-1 flex-shrink-0">
            <button
              onClick={() => handleTabClick('home')}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-2xl text-xs font-semibold transition-all ${
                activeTab === 'home' && !isPlayerOpen && selectedCollectionId === null
                  ? 'bg-white/20 text-white shadow-sm'
                  : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Home className="w-4 h-4 flex-shrink-0" />
              <span>Home</span>
            </button>

            <button
              onClick={() => handleTabClick('explore')}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-2xl text-xs font-semibold transition-all ${
                activeTab === 'explore' && !isPlayerOpen && selectedCollectionId === null
                  ? 'bg-white/20 text-white shadow-sm'
                  : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Compass className="w-4 h-4 flex-shrink-0" />
              <span>Explore</span>
            </button>

            <button
              onClick={() => handleTabClick('search')}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-2xl text-xs font-semibold transition-all ${
                activeTab === 'search' && !isPlayerOpen && selectedCollectionId === null
                  ? 'bg-white/20 text-white shadow-sm'
                  : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Search className="w-4 h-4 flex-shrink-0" />
              <span>Search</span>
            </button>

            <button
              onClick={() => handleTabClick('library')}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-2xl text-xs font-semibold transition-all ${
                activeTab === 'library' && !isPlayerOpen && selectedCollectionId === null
                  ? 'bg-white/20 text-white shadow-sm'
                  : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Library className="w-4 h-4 flex-shrink-0" />
              <span>Library</span>
            </button>

            {/* Settings Link AFTER Library per Requirement 3 */}
            <button
              onClick={() => handleTabClick('settings')}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-2xl text-xs font-semibold transition-all ${
                activeTab === 'settings' && !isPlayerOpen && selectedCollectionId === null
                  ? 'bg-white/20 text-white shadow-sm'
                  : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <SettingsIcon className="w-4 h-4 flex-shrink-0" />
              <span>Settings</span>
            </button>
          </nav>

          {/* Playlists Header with Working Create '+' Button */}
          <div className="flex items-center justify-between mt-4 mb-1.5 px-1 flex-shrink-0">
            <span className="text-[11px] font-semibold text-white/50 tracking-wider uppercase">
              Playlists
            </span>
            <button
              onClick={handleCreatePlaylist}
              className="p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 active:scale-90 transition-all"
              title="Create New Playlist"
              aria-label="Create New Playlist"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Playlists List: Liked Songs + Real User Playlists with Drag & Drop */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
            {/* Liked Songs */}
            <button
              onClick={() => handleTabClick('liked')}
              className={`w-full flex items-center space-x-2.5 px-2.5 py-1.5 rounded-2xl text-xs transition-all text-left ${
                activeTab === 'liked' && !isPlayerOpen && selectedCollectionId === null
                  ? 'bg-white/15 text-white font-medium'
                  : 'text-white/75 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#ec4899] to-[#8b5cf6] flex items-center justify-center flex-shrink-0 shadow-sm">
                <Heart className="w-3.5 h-3.5 text-white fill-white stroke-none" />
              </div>
              <span className="truncate font-medium">Liked Songs</span>
            </button>

            {/* Real User Playlists (zero fake mixes) */}
            {playlists.map((pl) => {
              const isSelected = selectedCollectionId === pl.id && !isPlayerOpen;
              const isEditing = editingPlaylistId === pl.id;
              const isDragTarget = dragTargetPlaylistId === pl.id;
              const firstCover = pl.tracks[0]?.thumbnailUrl;

              return (
                <div
                  key={pl.id}
                  onDragOver={(e) => handlePlaylistDragOver(e, pl.id)}
                  onDragLeave={handlePlaylistDragLeave}
                  onDrop={(e) => handlePlaylistDrop(e, pl)}
                  onClick={() => {
                    if (!isEditing) {
                      onOpenCollection(pl.id);
                      setIsPlayerOpen(false);
                    }
                  }}
                  className={`group relative flex items-center justify-between px-2.5 py-1.5 rounded-2xl text-xs transition-all cursor-pointer ${
                    isDragTarget
                      ? 'bg-emerald-500/25 border border-emerald-400/60 scale-[1.02]'
                      : isSelected
                      ? 'bg-white/20 text-white font-medium border border-white/15'
                      : 'text-white/75 hover:text-white hover:bg-white/[0.06] border border-transparent'
                  }`}
                  title={`${pl.name} (${pl.tracks.length} songs) - Drop songs here to add`}
                >
                  <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                    {firstCover ? (
                      <img
                        src={firstCover}
                        alt={pl.name}
                        className="w-7 h-7 rounded-lg object-cover flex-shrink-0 border border-white/10"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center flex-shrink-0 border border-white/5">
                        <Music2 className="w-3.5 h-3.5 text-white/60" />
                      </div>
                    )}

                    {isEditing ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onBlur={() => handleSaveRename(pl.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRename(pl.id);
                          if (e.key === 'Escape') {
                            setEditingPlaylistId(null);
                            setEditingName('');
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white/20 text-white px-2 py-0.5 rounded-lg text-xs outline-none w-full border border-white/30"
                      />
                    ) : (
                      <div className="min-w-0 flex-1">
                        <span className="truncate block font-medium leading-snug">
                          {pl.name}
                        </span>
                        <span className="text-[10px] text-white/40 block leading-none">
                          {pl.tracks.length} {pl.tracks.length === 1 ? 'song' : 'songs'}
                        </span>
                      </div>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="opacity-0 group-hover:opacity-100 flex items-center space-x-1 pl-1 flex-shrink-0 transition-opacity">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingPlaylistId(pl.id);
                          setEditingName(pl.name);
                        }}
                        className="p-1 rounded text-white/50 hover:text-white hover:bg-white/10 transition-colors"
                        title="Rename Playlist"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => handleDeletePlaylist(e, pl.id)}
                        className="p-1 rounded text-white/50 hover:text-rose-400 hover:bg-white/10 transition-colors"
                        title="Delete Playlist"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {playlists.length === 0 && (
              <div className="py-6 px-2 text-center text-white/35 text-[11px]">
                No playlists yet.<br />Click + above to create one.
              </div>
            )}
          </div>
          <div className="mt-auto pt-2 border-t border-white/[0.06] flex items-center justify-start">
            <div className="relative group">
              <button
                onClick={() => window.dispatchEvent(new CustomEvent('musicxo:enter-cinematic'))}
                data-testid="casual-cinematic-btn"
                title="Cinematic Mode"
                aria-label="Cinematic Mode"
                className="w-8 h-8 rounded-xl bg-white/[0.05] border border-white/[0.08] text-white/70 flex items-center justify-center transition-[transform,background-color,border-color,box-shadow,color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:-translate-y-0.5 hover:scale-[1.06] active:scale-95 hover:bg-sky-400/[0.16] hover:border-sky-300/40 hover:text-sky-100 hover:shadow-[0_6px_18px_-2px_rgba(56,189,248,0.38),0_0_12px_rgba(96,165,250,0.28),inset_0_1px_0_rgba(255,255,255,0.28)]"
              >
                <Clapperboard className="w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:-rotate-6 group-hover:scale-110 group-hover:text-sky-200" />
              </button>
              <span className="pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] absolute left-10 top-1/2 -translate-y-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg bg-[#071121]/92 backdrop-blur-md border border-sky-300/25 text-[11px] font-medium text-sky-50 shadow-[0_8px_20px_rgba(0,0,0,0.55),0_0_12px_rgba(56,189,248,0.18)] z-50">
                Cinematic Mode
              </span>
            </div>
            <CinematicHost />
          </div>
        </aside>

        {/* -----------------------------------------------------------------------
            CENTER PANEL: MAIN CONTENT OR EXPANDED LYRICS VIEW
            ----------------------------------------------------------------------- */}
        <section 
          className="flex-1 min-w-0 h-full rounded-[26px] sm:rounded-[30px] liquid-glass flex flex-col overflow-hidden relative transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
          aria-label="Casual Center Stage"
        >
          {isPlayerOpen ? (
            /* ===================================================================
               FULLSCREEN/EXPANDED LYRICS VIEW (OPENS ONLY ON EXPLICIT USER ACTION)
               =================================================================== */
            <div className="flex flex-col h-full min-h-0 p-3.5 sm:p-4">
              {/* Header: Track Art, Title, Artist, Back button, Heart */}
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] flex-shrink-0">
                <div 
                  draggable={Boolean(currentTrack)}
                  onDragStart={(e) => currentTrack && handleSongDragStart(e, currentTrack)}
                  className="flex items-center space-x-3.5 min-w-0 cursor-grab active:cursor-grabbing"
                  title="Drag song to add to any playlist on the left"
                >
                  {currentTrack?.thumbnailUrl ? (
                    <img
                      src={getHighResThumbnail(currentTrack.thumbnailUrl)}
                      alt={currentTrack.title}
                      className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl object-cover shadow-lg border border-white/15 flex-shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl bg-white/10 flex items-center justify-center flex-shrink-0 border border-white/10">
                      <Music2 className="w-5 h-5 text-white/40" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <h2 
                      className="text-base sm:text-lg font-semibold text-white truncate leading-tight"
                      title={currentTrack?.title || 'No Song Playing'}
                    >
                      {currentTrack?.title || 'No Song Playing'}
                    </h2>
                    <p className="text-xs sm:text-sm text-white/60 truncate mt-0.5">
                      {currentTrack?.artists ? formatArtistNames(currentTrack.artists) : 'Play a track to start'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2.5 flex-shrink-0">
                  {/* Close Player / Back to Home Button */}
                  <button
                    onClick={() => setIsPlayerOpen(false)}
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-white/75 hover:text-white text-xs font-medium transition-all shadow-sm"
                    title="Return to main view"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>

                  {/* Heart Button */}
                  <button
                    onClick={handleLikeToggle}
                    disabled={!currentTrack}
                    className={`w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center transition-all active:scale-95 ${
                      isLiked ? 'text-rose-500' : 'text-white/80 hover:text-white'
                    }`}
                    title={isLiked ? "Unlike" : "Like"}
                    aria-label={isLiked ? "Unlike" : "Like"}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-500 stroke-none' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Bounded GPU Transform Synchronized Lyrics View (No Empty Overscrolling) */}
              <div 
                ref={lyricsContainerRef}
                onWheel={handleLyricsWheel}
                className="flex-1 min-h-0 relative overflow-hidden py-4 px-2 sm:px-6 select-none"
              >
                {/* Floating "Sync to playing line" action */}
                {isUserScrolling && lyrics && lyrics.length > 0 && lyricsSyncMode !== 'plain' && (
                  <button
                    onClick={() => {
                      setIsUserScrolling(false);
                      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
                    }}
                    className="absolute top-4 right-4 z-20 px-3.5 py-1.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/20 text-xs font-semibold text-white shadow-xl animate-in fade-in transition-all"
                  >
                    Sync to playing line
                  </button>
                )}

                {lyricsStatus === 'loading' ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-3 opacity-70">
                    <div className="w-7 h-7 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                    <p className="text-sm font-medium text-white/75">Loading lyrics...</p>
                  </div>
                ) : lyrics && lyrics.length > 0 && lyricsSyncMode !== 'plain' ? (
                  <div
                    ref={lyricsContentRef}
                    className="space-y-6 sm:space-y-7 will-change-transform"
                    style={{
                      transform: `translateY(${lyricsTranslateY}px)`,
                      transition: isUserScrolling ? 'none' : 'transform 0.52s cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    {lyrics.map((line, index) => {
                      const isActive = index === activeLyricIndex;
                      const distance = activeLyricIndex >= 0 ? Math.abs(index - activeLyricIndex) : index;
                      const words = line.words;
                      const activeWordIdx = isActive ? activeWordIndex : -1;

                      return (
                        <p
                          key={`${line.time}-${index}`}
                          ref={(el) => {
                            if (el) lineRefs.current.set(index, el);
                            else lineRefs.current.delete(index);
                          }}
                          onClick={() => handleSeekLyric(line.time)}
                          className={`origin-left cursor-pointer transition-[transform,opacity,color] duration-300 text-xl sm:text-2xl md:text-[26px] font-bold select-none leading-snug ${
                            isActive
                              ? 'text-white opacity-100 scale-[1.04] drop-shadow-md'
                              : distance <= 2
                              ? 'text-white/55 hover:text-white/80 opacity-75 scale-100'
                              : 'text-white/35 hover:text-white/65 opacity-45 scale-100'
                          }`}
                        >
                          {line.isBreak ? (
                            <span className="inline-flex items-center space-x-1.5 py-1" aria-label="Instrumental">
                              <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-white animate-pulse' : 'bg-white/40'}`} />
                              <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-white animate-pulse' : 'bg-white/40'}`} style={{ animationDelay: '160ms' }} />
                              <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-white animate-pulse' : 'bg-white/40'}`} style={{ animationDelay: '320ms' }} />
                            </span>
                          ) : words && words.length > 0 ? (
                            <span>
                              {words.map((w, wIdx) => (
                                <span
                                  key={`${w.time}-${wIdx}`}
                                  className={`transition-colors duration-150 ${
                                    isActive && activeWordIdx >= 0
                                      ? wIdx <= activeWordIdx
                                        ? 'text-white'
                                        : 'text-white/40'
                                      : ''
                                  }`}
                                >
                                  {w.text}{' '}
                                </span>
                              ))}
                            </span>
                          ) : (
                            line.text
                          )}
                        </p>
                      );
                    })}
                  </div>
                ) : plainLyrics ? (
                  <div className="h-full overflow-y-auto custom-scrollbar py-6 space-y-4">
                    <div className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-medium text-white/60">
                      Lyrics (Unsynchronized)
                    </div>
                    <div className="whitespace-pre-wrap text-lg sm:text-xl md:text-2xl text-white/80 leading-relaxed font-semibold">
                      {plainLyrics}
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-3 opacity-60">
                    <Mic2 className="w-10 h-10 text-white/40" />
                    <p className="text-base font-medium text-white/70">
                      {currentTrack ? 'No lyrics available for this song' : 'Select a song to display synchronized lyrics'}
                    </p>
                    <span className="text-xs text-white/40">
                      {currentTrack ? currentTrack.title : 'Ready to play'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* ===================================================================
               MAIN BROWSE PAGE (DEFAULT VIEW ON APP LAUNCH & SIDEBAR NAVIGATION)
               =================================================================== */
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden w-full casual-page-wrapper">
              {selectedCollectionId && (
                <CollectionPage
                  key={selectedCollectionId}
                  browseId={selectedCollectionId}
                  onBack={onBackFromCollection}
                  onOpenCollection={onOpenCollection}
                />
              )}
              {/* Keep HomePage mounted so tabs and searches never destroy state or scroll */}
              <div
                className="flex-1 min-h-0 flex flex-col w-full"
                style={{ display: activeTab === 'home' && !selectedCollectionId ? 'flex' : 'none' }}
              >
                <HomePage
                  onOpenCollection={onOpenCollection}
                  onSelectTab={(t) => handleTabClick(t)}
                />
              </div>
              {!selectedCollectionId && activeTab === 'explore' && <ExplorePage onOpenCollection={onOpenCollection} />}
              {!selectedCollectionId && activeTab === 'search' && (
                <SearchPage 
                  onOpenCollection={onOpenCollection} 
                  initialQuery={searchQuery}
                />
              )}
              {!selectedCollectionId && activeTab === 'library' && <LibraryPage onOpenCollection={onOpenCollection} initialTab="playlists" />}
              {!selectedCollectionId && activeTab === 'liked' && <LibraryPage onOpenCollection={onOpenCollection} initialTab="liked" />}
              {!selectedCollectionId && activeTab === 'settings' && <SettingsPage />}
            </div>
          )}
        </section>

        {/* -----------------------------------------------------------------------
            RIGHT PANEL: QUEUE ONLY (WITH FULL REORDERING DRAG & DROP)
            ----------------------------------------------------------------------- */}
        <aside 
          className="w-72 sm:w-80 flex-shrink-0 h-full rounded-[26px] sm:rounded-[30px] liquid-glass p-3 sm:p-3.5 flex flex-col overflow-hidden transition-[width,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
          aria-label="Casual Queue Workspace"
        >
          {/* Header: Dedicated Queue Title with upcoming count */}
          <div className="flex items-center justify-between mb-3 flex-shrink-0 px-1 pb-2.5 border-b border-white/[0.08]">
            <div className="flex items-center space-x-2">
              <ListMusic className="w-4 h-4 text-white/70" />
              <span className="text-xs font-bold text-white tracking-wider uppercase">
                Queue
              </span>
            </div>
            <span className="text-[11px] text-white/45 font-mono">
              {upcomingTracks.length} upcoming
            </span>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            {/* Now Playing Card with Audio Wave Icon & Draggable to Playlist */}
            <div className="mb-3 flex-shrink-0">
              <span className="text-[11px] font-semibold text-white/50 tracking-wider block mb-1.5 px-1">
                Now Playing
              </span>

              {currentTrack ? (
                <div 
                  draggable
                  onDragStart={(e) => handleSongDragStart(e, currentTrack)}
                  className="flex items-center justify-between p-2 rounded-2xl bg-white/[0.06] border border-white/[0.08] shadow-sm cursor-grab active:cursor-grabbing hover:bg-white/[0.09] transition-all"
                  title="Now playing song (drag to any playlist on the left)"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <img
                      src={getHighResThumbnail(currentTrack.thumbnailUrl)}
                      alt={currentTrack.title}
                      className="w-9 h-9 rounded-xl object-cover flex-shrink-0 border border-white/10"
                    />
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-white truncate block">
                        {currentTrack.title}
                      </span>
                      <span className="text-[11px] text-white/50 truncate block mt-0.5">
                        {formatArtistNames(currentTrack.artists)}
                      </span>
                    </div>
                  </div>

                  <AudioEqualizerIcon isPlaying={isPlaying} />
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-white/[0.04] text-center text-xs text-white/40">
                  No song playing
                </div>
              )}
            </div>

            {/* Next in Queue Section */}
            <div className="flex items-center justify-between mb-1.5 px-1 flex-shrink-0">
              <span className="text-[11px] font-semibold text-white/50 tracking-wider">
                Next in Queue
              </span>
              <span className="text-[10px] text-white/40 font-mono">
                {upcomingTracks.length} tracks
              </span>
            </div>

            {/* Upcoming Track List with Reordering Drag & Drop */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-1 custom-scrollbar pr-1">
              {upcomingTracks.length > 0 ? (
                upcomingTracks.map((track, i) => {
                  const actualQueueIndex = queueIndex + 1 + i;
                  const isDropTarget = queueDropTargetIndex === actualQueueIndex;

                  return (
                    <React.Fragment key={`${track.id}-${actualQueueIndex}`}>
                      {/* Visual Drop Target Line indicator */}
                      {isDropTarget && (
                        <div className="h-0.5 bg-accent/80 rounded-full my-0.5 shadow-glow" />
                      )}

                      <div
                        onDragOver={(e) => handleQueueDragOver(e, actualQueueIndex)}
                        onDrop={(e) => handleQueueDrop(e, actualQueueIndex)}
                        onClick={() => {
                          if (!isQueueDraggingRef.current) {
                            playQueueIndex(actualQueueIndex);
                          }
                        }}
                        className={`flex items-center justify-between p-1.5 rounded-xl hover:bg-white/[0.08] transition-all cursor-pointer group ${
                          draggedQueueIndex === actualQueueIndex ? 'opacity-40 border border-dashed border-white/30' : ''
                        }`}
                        title="Click to play, or drag handle to reorder queue / drop into playlist"
                      >
                        <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                          <img
                            src={getHighResThumbnail(track.thumbnailUrl)}
                            alt={track.title}
                            className="w-8 h-8 rounded-lg object-cover flex-shrink-0 border border-white/10"
                          />
                          <div className="min-w-0 flex-1">
                            <span className="text-xs font-medium text-white group-hover:text-white truncate block">
                              {track.title}
                            </span>
                            <span className="text-[11px] text-white/50 truncate block mt-0.5">
                              {formatArtistNames(track.artists)}
                            </span>
                          </div>
                        </div>

                        {/* Dedicated Drag Handle */}
                        <div 
                          draggable
                          onDragStart={(e) => handleQueueDragStart(e, actualQueueIndex, track)}
                          onDragEnd={handleQueueDragEnd}
                          onClick={(e) => e.stopPropagation()}
                          className="p-1.5 text-white/40 hover:text-white group-hover:text-white/80 transition-colors flex-shrink-0 cursor-grab active:cursor-grabbing rounded hover:bg-white/10"
                          title="Drag to reorder queue or add to playlist"
                        >
                          <Equal className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              ) : (
                <div className="h-full flex items-center justify-center text-center p-4 text-xs text-white/40">
                  Queue is empty. Select a song or playlist to queue up next.
                </div>
              )}
              {upcomingTracks.length > 0 && queueDropTargetIndex === queue.length && (
                <div className="h-0.5 bg-accent/80 rounded-full my-0.5 shadow-glow" />
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* =========================================================================
          4. BOTTOM PLAYER BAR: APPLE LIQUID GLASS HORIZONTAL BAR
          ========================================================================= */}
      <footer 
        className="relative z-10 w-full h-[72px] sm:h-20 px-4 sm:px-6 rounded-[22px] sm:rounded-[26px] mini-player-glass flex items-center justify-between flex-shrink-0 select-none"
        aria-label="Casual Music Player Controls"
      >
        {/* Left: Track Thumbnail, Title, Artist, Heart (Click opens Lyrics/Player) */}
        <div className="flex items-center space-x-3.5 min-w-0 w-1/4">
          {currentTrack ? (
            <>
              <img
                src={getHighResThumbnail(currentTrack.thumbnailUrl)}
                alt={currentTrack.title}
                draggable
                onDragStart={(e) => handleSongDragStart(e, currentTrack)}
                onClick={() => setIsPlayerOpen(true)}
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl object-cover shadow-sm border border-white/10 flex-shrink-0 cursor-pointer hover:scale-105 transition-transform"
                title="Click to open player & lyrics (or drag to playlist)"
              />
              <div className="min-w-0">
                <span 
                  onClick={() => setIsPlayerOpen(true)}
                  className="text-xs sm:text-sm font-semibold text-white truncate block cursor-pointer hover:underline"
                  title={currentTrack.title}
                >
                  {currentTrack.title}
                </span>
                <span className="text-[11px] text-white/60 truncate block mt-0.5">
                  {formatArtistNames(currentTrack.artists)}
                </span>
              </div>
              <button
                onClick={handleLikeToggle}
                className={`p-1.5 rounded-full transition-colors flex-shrink-0 ${
                  isLiked ? 'text-rose-500' : 'text-white/60 hover:text-white'
                }`}
                title={isLiked ? "Unlike" : "Like"}
              >
                <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-500 stroke-none' : ''}`} />
              </button>
            </>
          ) : (
            <div className="text-xs text-white/40 truncate">
              No track playing
            </div>
          )}
        </div>

        {/* Center: Playback Controls & Timeline Scrubber */}
        <div className="flex flex-col items-center justify-center flex-1 max-w-xl px-2 sm:px-6">
          {/* Controls Row */}
          <div className="flex items-center space-x-4 sm:space-x-6 mb-1">
            <button
              onClick={toggleShuffle}
              className={`p-1.5 rounded-full tactile-btn hover:bg-white/[0.08] ${
                isShuffle ? 'text-white' : 'text-white/45 hover:text-white'
              }`}
              title={isShuffle ? "Shuffle On" : "Shuffle Off"}
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              onClick={prev}
              className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/[0.08] tactile-btn"
              title="Previous Track"
            >
              <SkipBack className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
            </button>

            {/* Circular Play/Pause Button */}
            <button
              onClick={togglePlay}
              disabled={isLoading || !currentTrack}
              className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center hover:scale-[1.06] tactile-btn shadow-[0_8px_20px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.65)]"
              title={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current stroke-none" />
              ) : (
                <Play className="w-4 h-4 fill-current stroke-none ml-0.5" />
              )}
            </button>

            <button
              onClick={next}
              className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/[0.08] tactile-btn"
              title="Next Track"
            >
              <SkipForward className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
            </button>

            <button
              onClick={toggleRepeat}
              className={`p-1.5 rounded-full tactile-btn hover:bg-white/[0.08] ${
                repeatMode !== 'off' ? 'text-white' : 'text-white/45 hover:text-white'
              }`}
              title={`Repeat: ${repeatMode}`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Timeline Scrubber Component - Isolated 60fps subscriber so progress updates without tree re-renders */}
          <CasualTimelineScrubber 
            duration={duration}
            onSeek={seek}
          />
        </div>

        {/* Right: Lyrics toggle, Volume, Fullscreen */}
        <div className="flex items-center justify-end space-x-2.5 sm:space-x-3 w-1/4 text-white/70">
          <button
            onClick={() => setIsPlayerOpen(!isPlayerOpen)}
            className={`p-1.5 rounded-full hover:text-white hover:bg-white/[0.08] transition-colors ${
              isPlayerOpen ? 'text-white bg-white/15' : ''
            }`}
            title="Toggle Lyrics / Player view"
          >
            <MessageSquareQuote className="w-4 h-4" />
          </button>

          {/* Volume Control */}
          <div className="flex items-center space-x-1.5">
            <button
              onClick={toggleMute}
              className="p-1.5 hover:text-white transition-colors"
              title={isMuted || volume === 0 ? "Unmute" : "Mute"}
              aria-label={isMuted || volume === 0 ? "Unmute" : "Mute"}
            >
              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="w-16 sm:w-20 h-1 bg-white/20 rounded-full accent-white cursor-pointer"
              title={`Volume: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
            />
          </div>

          {/* Fullscreen Button */}
          <button
            onClick={() => {
              const electron = (window as any).electronAPI;
              if (electron?.toggleFullScreen) {
                electron.toggleFullScreen();
              } else if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
              } else {
                document.documentElement.requestFullscreen().catch(() => {});
              }
            }}
            className="p-1.5 rounded-full hover:text-white hover:bg-white/[0.08] transition-colors"
            title="Toggle Fullscreen"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
