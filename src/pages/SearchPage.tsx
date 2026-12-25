import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Search as SearchIcon, X, Play, Music, Video, Disc3, ListMusic, 
  History, Trash2, Clock, Sparkles, User, ChevronRight, RefreshCw 
} from 'lucide-react';
import { searchTracks, getSearchSuggestions } from '../services/innertube';
import { SearchResults } from '../types/music';
import { usePlayer } from '../context/PlayerContext';
import { useContextMenu } from '../context/ContextMenuContext';
import { handleSongDragStart } from '../utils/dragDrop';
import { Storage } from '../services/storage';
import { SongImage } from '../components/SongImage';
import { formatArtistNames } from '../utils/artist';

interface SearchPageProps {
  onOpenCollection: (browseId: string) => void;
  initialQuery?: string;
}

type SearchFilter = 'all' | 'artists' | 'songs' | 'videos' | 'albums' | 'playlists';

const POPULAR_SEARCH_TAGS = [
  'Rahat Fateh Ali Khan',
  'Arijit Singh',
  'Coldplay',
  'Taylor Swift',
  'Nusrat Fateh Ali Khan',
  'Coke Studio',
  'Lofi Chill',
  'Bollywood 90s'
];

function formatDuration(seconds?: number): string {
  if (!seconds || isNaN(seconds) || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export const SearchPage: React.FC<SearchPageProps> = React.memo(({ onOpenCollection, initialQuery }) => {
  const [query, setQuery] = useState(initialQuery || '');
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [activeFilter, setActiveFilter] = useState<SearchFilter>('all');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [searchHistory, setSearchHistory] = useState<string[]>(() => Storage.getSearchHistory());
  const [results, setResults] = useState<SearchResults | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const { playTrack } = usePlayer();
  const { openContextMenu } = useContextMenu();
  const lastInitialQueryRef = useRef<string | undefined>(undefined);

  // Fetch live search suggestions when query changes
  useEffect(() => {
    if (!query.trim()) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      getSearchSuggestions(query).then(setSuggestions);
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const executeSearch = useCallback(async (searchTerm: string, filter: SearchFilter = activeFilter) => {
    const term = searchTerm.trim();
    if (!term) return;

    setLoading(true);
    setSearchError(null);
    setSuggestions([]);
    setIsInputFocused(false);
    setHasSearched(true);

    // Save to persistent search history
    const updatedHistory = Storage.addSearchHistory(term);
    setSearchHistory(updatedHistory);

    try {
      const data = await searchTracks(term, filter === 'all' ? undefined : filter);
      setResults(data);
    } catch (err) {
      console.error('Search error:', err);
      setSearchError('Search failed. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [activeFilter]);

  // Handle external search query changes (only when initialQuery actually changes)
  useEffect(() => {
    if (initialQuery && initialQuery.trim() && initialQuery !== lastInitialQueryRef.current) {
      lastInitialQueryRef.current = initialQuery;
      setQuery(initialQuery);
      executeSearch(initialQuery);
    }
  }, [initialQuery, executeSearch]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      setIsInputFocused(false);
      executeSearch(query);
    } else if (e.key === 'Escape') {
      setIsInputFocused(false);
    }
  };

  const handleFilterClick = (filter: SearchFilter) => {
    setActiveFilter(filter);
    if (query.trim() && hasSearched) {
      executeSearch(query, filter);
    }
  };

  const handleRemoveHistoryItem = (item: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = Storage.removeSearchHistoryItem(item);
    setSearchHistory(updated);
  };

  const handleClearHistory = (e: React.MouseEvent) => {
    e.stopPropagation();
    Storage.clearSearchHistory();
    setSearchHistory([]);
  };

  const handleTagClick = (tag: string) => {
    setQuery(tag);
    setIsInputFocused(false);
    executeSearch(tag);
  };

  const filters: { id: SearchFilter; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'all', label: 'All', icon: Sparkles },
    { id: 'artists', label: 'Artists', icon: User },
    { id: 'songs', label: 'Songs', icon: Music },
    { id: 'videos', label: 'Videos', icon: Video },
    { id: 'albums', label: 'Albums', icon: Disc3 },
    { id: 'playlists', label: 'Playlists', icon: ListMusic },
  ];

  const displayArtists = results?.artists || [];
  const displaySongs = results?.songs || [];
  const displayVideos = results?.videos || [];
  const displayAlbums = results?.albums || [];
  const displayPlaylists = results?.playlists || [];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-none page-enter">
      {/* 1. Header Search Bar & Filter Chips */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-5 pb-3.5 border-b border-white/[0.06] bg-[var(--theme-bg,#12100E)]/60 backdrop-blur-xl space-y-4 z-20">
        <div className="relative max-w-2xl">
          <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (hasSearched && !e.target.value.trim()) {
                setHasSearched(false);
                setResults(null);
              }
            }}
            onFocus={() => setIsInputFocused(true)}
            onBlur={() => {
              // Delay slightly so suggestion button click can fire
              setTimeout(() => setIsInputFocused(false), 200);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search artists, songs, albums, or playlists..."
            className="w-full pl-11 pr-20 py-3 rounded-2xl acrylic-input text-sm text-white placeholder-neutral-400 focus:outline-none shadow-md"
          />
          {query && (
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center space-x-1">
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSuggestions([]);
                  setIsInputFocused(false);
                  setHasSearched(false);
                  setResults(null);
                  setSearchError(null);
                }}
                className="p-1.5 rounded-full text-neutral-400 hover:text-white tactile-btn"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => executeSearch(query)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-neutral-200 hover:text-white tactile-btn"
                title="Search"
                aria-label="Submit search"
              >
                <SearchIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Autocomplete Suggestions Floating Dialogue Box (high-opacity surface so filter chips never bleed through) */}
          {isInputFocused && query.trim().length > 0 && suggestions.length > 0 && (
            <div 
              style={{ transformOrigin: 'top center' }}
              className="absolute top-full left-0 right-0 mt-2 z-50 rounded-2xl bg-[#161412] border border-white/15 shadow-[0_24px_48px_rgba(0,0,0,0.9)] p-2 max-h-80 overflow-y-auto space-y-0.5 animate-in fade-in zoom-in-95 duration-150"
              onMouseDown={(e) => e.preventDefault()}
            >
              <div className="px-3 py-1.5 text-[10px] font-bold text-neutral-400 uppercase tracking-wider flex items-center justify-between border-b border-white/[0.06] mb-1">
                <span>Suggestions</span>
                <span className="text-[10px] text-neutral-500 font-mono">Press Enter or click</span>
              </div>
              {suggestions.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    handleTagClick(item);
                  }}
                  className="w-full flex items-center space-x-3 px-3 py-2 rounded-xl hover:bg-white/10 active:bg-white/15 text-left text-xs text-neutral-200 hover:text-white transition-colors group cursor-pointer"
                >
                  <SearchIcon className="w-3.5 h-3.5 text-neutral-500 group-hover:text-accent transition-colors flex-shrink-0" />
                  <span className="truncate font-medium flex-1">{item}</span>
                  <ChevronRight className="w-3 h-3 text-neutral-600 group-hover:text-neutral-400 transition-colors flex-shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Filter Chips */}
        <div className="flex items-center space-x-2 overflow-x-auto overflow-y-hidden no-scrollbar py-0.5">
          {filters.map((f) => {
            const Icon = f.icon;
            const isActive = activeFilter === f.id;
            return (
              <button
                key={f.id}
                onClick={() => handleFilterClick(f.id)}
                className={`flex items-center space-x-1.5 px-4 py-1.5 rounded-full text-xs font-semibold acrylic-btn transition-all ${
                  isActive ? 'acrylic-btn-active' : 'text-neutral-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Scrollable Body Content */}
      <div className="page-scroll flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-5 space-y-7 pb-36">
        {/* Loading Spinner */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 space-y-3">
            <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-neutral-400 font-medium">Searching music & artists...</span>
          </div>
        )}

        {/* Search Error State */}
        {hasSearched && !loading && searchError && (
          <div className="flex flex-col items-center justify-center py-16 space-y-3 text-center">
            <p className="text-sm font-medium text-neutral-300">{searchError}</p>
            <button
              onClick={() => executeSearch(query)}
              className="flex items-center space-x-2 px-4 py-2 rounded-full liquid-pill text-xs font-semibold text-white tactile-btn"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Search</span>
            </button>
          </div>
        )}

        {/* Pre-Search State: Recent Searches & Suggestions */}
        {!hasSearched && !loading && (
          <div className="max-w-4xl space-y-8 animate-in fade-in duration-200">
            {/* Recent Searches */}
            {searchHistory.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-white/[0.04]">
                  <div className="flex items-center space-x-2 text-xs font-bold text-neutral-300 uppercase tracking-wider">
                    <History className="w-4 h-4 text-accent" />
                    <span>Recent Searches</span>
                  </div>
                  <button
                    onClick={handleClearHistory}
                    className="text-[11px] text-neutral-500 hover:text-red-400 transition-colors flex items-center space-x-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear All</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-1">
                  {searchHistory.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => handleTagClick(item)}
                      className="group flex items-center justify-between px-3.5 py-2.5 rounded-xl acrylic-btn cursor-pointer transition-all hover:border-white/20"
                    >
                      <div className="flex items-center space-x-2.5 truncate">
                        <Clock className="w-3.5 h-3.5 text-neutral-500 group-hover:text-accent transition-colors flex-shrink-0" />
                        <span className="text-xs text-neutral-200 truncate group-hover:text-white">
                          {item}
                        </span>
                      </div>
                      <button
                        onClick={(e) => handleRemoveHistoryItem(item, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-neutral-500 hover:text-white transition-opacity"
                        title="Remove"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Live Autocomplete Suggestions while typing (shown only when dropdown is not open) */}
            {!isInputFocused && query.trim() && suggestions.length > 0 && (
              <section className="space-y-2">
                <span className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                  Suggestions for "{query}"
                </span>
                <div className="space-y-1">
                  {suggestions.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => handleTagClick(item)}
                      className="flex items-center space-x-3 px-4 py-2.5 rounded-xl hover:bg-white/[0.06] cursor-pointer transition-colors group"
                    >
                      <SearchIcon className="w-4 h-4 text-neutral-500 group-hover:text-white transition-colors" />
                      <span className="text-sm text-neutral-200 group-hover:text-white font-medium">
                        {item}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Popular Discoveries */}
            <section className="space-y-3">
              <span className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                Trending Discoveries
              </span>
              <div className="flex flex-wrap gap-2">
                {POPULAR_SEARCH_TAGS.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => handleTagClick(tag)}
                    className="px-3.5 py-2 rounded-xl acrylic-btn text-xs text-neutral-300 hover:text-white transition-all hover:scale-105"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Results Display */}
        {hasSearched && !loading && !searchError && results && (
          <div className="space-y-10 animate-in fade-in duration-300">
            {/* 1. DEDICATED ARTISTS SECTION (Real Artist Photo, Name, Badge, Clickable to Artist Profile) */}
            {(activeFilter === 'all' || activeFilter === 'artists') && displayArtists.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.05]">
                  <h2 className="text-base font-bold text-white flex items-center space-x-2 tracking-tight uppercase">
                    <User className="w-4 h-4 text-accent" />
                    <span>Artists</span>
                  </h2>
                  <span className="text-xs text-neutral-400 font-mono">
                    {displayArtists.length} {displayArtists.length === 1 ? 'artist' : 'artists'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {displayArtists.slice(0, activeFilter === 'all' ? 3 : 20).map((artist) => (
                    <div
                      key={artist.id}
                      onClick={() => onOpenCollection(artist.id)}
                      className="group flex items-center justify-between p-3.5 rounded-2xl acrylic-btn cursor-pointer transition-all hover:border-white/25 hover:bg-white/[0.08]"
                    >
                      <div className="flex items-center space-x-4 min-w-0 flex-1">
                        {/* Real Artist Profile Photo */}
                        <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-full overflow-hidden flex-shrink-0 bg-neutral-900 border border-white/10 shadow-md">
                          <SongImage
                            src={artist.thumbnailUrl}
                            alt={artist.name}
                            size="medium"
                            fallbackType="artist"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>

                        <div className="flex flex-col min-w-0 pr-2">
                          <span className="text-sm font-bold text-white truncate group-hover:text-accent transition-colors">
                            {artist.name}
                          </span>
                          <span className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider mt-0.5">
                            Artist
                          </span>
                        </div>
                      </div>

                      <div className="p-2 rounded-full text-neutral-400 group-hover:text-white group-hover:translate-x-1 transition-all">
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 2. SONGS SECTION */}
            {(activeFilter === 'all' || activeFilter === 'songs') && displaySongs.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.05]">
                  <h2 className="text-base font-bold text-white flex items-center space-x-2 tracking-tight uppercase">
                    <Music className="w-4 h-4 text-accent" />
                    <span>Songs</span>
                  </h2>
                  <span className="text-xs text-neutral-400 font-mono">
                    {displaySongs.length} tracks
                  </span>
                </div>

                <div className="space-y-1">
                  {displaySongs.slice(0, activeFilter === 'all' ? 8 : 40).map((song) => (
                    <div
                      key={song.id}
                      draggable
                      onDragStart={(e) => handleSongDragStart(e, song)}
                      onContextMenu={(e) => openContextMenu(e, song)}
                      onClick={() => playTrack(song)}
                      className="group flex items-center justify-between p-2 rounded-xl hover:bg-white/[0.06] cursor-pointer transition-colors border border-transparent hover:border-white/[0.06]"
                    >
                      <div className="flex items-center space-x-3.5 min-w-0 flex-1">
                        <div className="relative w-11 h-11 rounded-lg overflow-hidden flex-shrink-0 border border-white/10 bg-neutral-900 shadow-sm">
                          <SongImage
                            src={song.thumbnailUrl}
                            alt={song.title}
                            size="small"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                          </div>
                        </div>

                        <div className="flex flex-col min-w-0 pr-4">
                          <span className="text-xs font-semibold text-neutral-100 truncate group-hover:text-white transition-colors">
                            {song.title}
                          </span>
                          <span className="text-[11px] text-neutral-400 truncate mt-0.5">
                            {formatArtistNames(song.artists)}
                            {song.album?.title ? ` • ${song.album.title}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3 flex-shrink-0 pr-2">
                        {song.duration && (
                          <span className="text-xs text-neutral-400 font-mono hidden sm:inline">
                            {formatDuration(song.duration)}
                          </span>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            playTrack(song);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-2 rounded-full acrylic-btn text-white transition-all"
                          title="Play Track"
                        >
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 3. VIDEOS SECTION */}
            {(activeFilter === 'all' || activeFilter === 'videos') && displayVideos.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.05]">
                  <h2 className="text-base font-bold text-white flex items-center space-x-2 tracking-tight uppercase">
                    <Video className="w-4 h-4 text-accent" />
                    <span>Videos</span>
                  </h2>
                  <span className="text-xs text-neutral-400 font-mono">
                    {displayVideos.length} videos
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {displayVideos.slice(0, activeFilter === 'all' ? 8 : 40).map((video) => (
                    <div
                      key={video.id}
                      draggable
                      onDragStart={(e) => handleSongDragStart(e, video)}
                      onContextMenu={(e) => openContextMenu(e, video)}
                      onClick={() => playTrack(video)}
                      className="group cursor-pointer flex flex-col space-y-2 p-2.5 rounded-2xl hover:bg-white/[0.04] transition-all border border-transparent hover:border-white/[0.08]"
                    >
                      <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-neutral-900 border border-white/10 shadow-md">
                        <SongImage
                          src={video.thumbnailUrl}
                          alt={video.title}
                          size="medium"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-bold text-white uppercase tracking-wider backdrop-blur-md border border-white/10 flex items-center space-x-1">
                          <Video className="w-2.5 h-2.5 text-accent" />
                          <span>VIDEO</span>
                        </div>
                        {video.duration && (
                          <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-neutral-200 backdrop-blur-md border border-white/10">
                            {formatDuration(video.duration)}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <div className="w-10 h-10 rounded-full bg-[var(--theme-accent-container,#E5DCCF)] flex items-center justify-center shadow-lg">
                            <Play className="w-4 h-4 fill-[#181513] text-[#181513] ml-0.5" />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col min-w-0 px-0.5">
                        <span className="text-xs font-semibold text-neutral-100 truncate group-hover:text-white transition-colors" title={video.title}>
                          {video.title}
                        </span>
                        <span className="text-[11px] text-neutral-400 truncate mt-0.5">
                          {formatArtistNames(video.artists)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 4. ALBUMS SECTION */}
            {(activeFilter === 'all' || activeFilter === 'albums') && displayAlbums.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.05]">
                  <h2 className="text-base font-bold text-white flex items-center space-x-2 tracking-tight uppercase">
                    <Disc3 className="w-4 h-4 text-accent" />
                    <span>Albums</span>
                  </h2>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {displayAlbums.slice(0, 10).map((album) => (
                    <div
                      key={album.id}
                      onClick={() => onOpenCollection(album.id)}
                      className="group cursor-pointer flex flex-col space-y-2 p-2 rounded-xl hover:bg-white/[0.04] transition-all"
                    >
                      <div className="aspect-square w-full rounded-2xl overflow-hidden bg-neutral-900 border border-white/10 shadow-md">
                        <SongImage
                          src={album.thumbnailUrl}
                          alt={album.title}
                          size="medium"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </div>
                      <span className="text-xs font-semibold text-neutral-200 truncate group-hover:text-white transition-colors">
                        {album.title}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 5. PLAYLISTS SECTION */}
            {(activeFilter === 'all' || activeFilter === 'playlists') && displayPlaylists.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.05]">
                  <h2 className="text-base font-bold text-white flex items-center space-x-2 tracking-tight uppercase">
                    <ListMusic className="w-4 h-4 text-accent" />
                    <span>Playlists</span>
                  </h2>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {displayPlaylists.slice(0, 10).map((pl) => (
                    <div
                      key={pl.id}
                      onClick={() => onOpenCollection(pl.id)}
                      className="group cursor-pointer flex flex-col space-y-2 p-2 rounded-xl hover:bg-white/[0.04] transition-all"
                    >
                      <div className="aspect-square w-full rounded-2xl overflow-hidden bg-neutral-900 border border-white/10 shadow-md">
                        <SongImage
                          src={pl.thumbnailUrl}
                          alt={pl.title}
                          size="medium"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </div>
                      <span className="text-xs font-semibold text-neutral-200 truncate group-hover:text-white transition-colors">
                        {pl.title}
                      </span>
                      <span className="text-[11px] text-neutral-400 truncate">
                        {pl.subtitle}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Empty State */}
            {displayArtists.length === 0 && displaySongs.length === 0 && displayVideos.length === 0 && displayAlbums.length === 0 && displayPlaylists.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 text-center space-y-2">
                <SearchIcon className="w-10 h-10 text-neutral-600 stroke-[1.5]" />
                <p className="text-sm font-semibold text-neutral-400">No results found for "{query}"</p>
                <p className="text-xs text-neutral-500">Try searching with an artist name, song title, or album</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
