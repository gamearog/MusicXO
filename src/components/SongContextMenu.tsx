import React, { useEffect, useRef, useState } from 'react';
import { Track } from '../types/music';
import { usePlayer } from '../context/PlayerContext';
import { Storage } from '../services/storage';
import { RecommendationEngine } from '../services/recommendationEngine';
import { 
  Play, ListPlus, Heart, ThumbsDown, FolderPlus, 
  User, Disc, Copy, Check, ChevronRight 
} from 'lucide-react';
import { formatArtistNames } from '../utils/artist';
import { useLiquidGlass } from '../utils/liquidGlass';

export interface ContextMenuState {
  x: number;
  y: number;
  track: Track;
}

interface SongContextMenuProps {
  state: ContextMenuState | null;
  onClose: () => void;
  onNavigateToCollection?: (browseId: string) => void;
  onSearchQuery?: (query: string) => void;
}

export const SongContextMenu: React.FC<SongContextMenuProps> = ({
  state,
  onClose,
  onNavigateToCollection,
  onSearchQuery,
}) => {
  const { playTrack, playNext, addToQueue } = usePlayer();
  const [copied, setCopied] = useState(false);
  const [showPlaylists, setShowPlaylists] = useState(false);
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlists, setPlaylists] = useState<{ id: string; name: string; tracks: Track[] }[]>([]);
  const menuRef = useRef<HTMLDivElement>(null);

  useLiquidGlass(menuRef, { scale: -48, chroma: 4, border: 0.1, mapBlur: 10, blur: 22 }, Boolean(state));

  useEffect(() => {
    if (state) {
      setPlaylists(Storage.getPlaylists());
      setShowPlaylists(false);
      setIsCreatingPlaylist(false);
      setNewPlaylistName('');
      setCopied(false);
    }
  }, [state]);

  // Click outside and escape handler
  useEffect(() => {
    if (!state) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [state, onClose]);

  if (!state) return null;

  const { track, x, y } = state;
  const isLiked = Storage.isLiked(track.id);

  // Position clamping to prevent window overflow
  const menuWidth = 220;
  const menuHeight = 320;
  const clampedX = Math.min(Math.max(10, x), window.innerWidth - menuWidth - 15);
  const clampedY = Math.min(Math.max(10, y), window.innerHeight - menuHeight - 15);
  const showFlyoutLeft = clampedX + menuWidth + 204 > window.innerWidth;

  const handlePlay = () => {
    playTrack(track);
    onClose();
  };

  const handlePlayNext = () => {
    playNext(track);
    onClose();
  };

  const handleAddToQueue = () => {
    addToQueue(track);
    onClose();
  };

  const handleToggleLike = () => {
    Storage.toggleLike(track);
    onClose();
  };

  const handleNotInterested = () => {
    RecommendationEngine.recordNotInterested(track);
    onClose();
  };

  const handleAddToPlaylist = (playlistId: string) => {
    Storage.addTrackToPlaylist(playlistId, track);
    onClose();
  };

  const handleCreatePlaylist = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    Storage.createPlaylist(trimmed, track);
    setPlaylists(Storage.getPlaylists());
    setIsCreatingPlaylist(false);
    setNewPlaylistName('');
    onClose();
  };

  const handleGoToArtist = () => {
    const artistName = track.artists[0]?.name;
    if (artistName && onSearchQuery) {
      onSearchQuery(artistName);
    }
    onClose();
  };

  const handleGoToAlbum = () => {
    if (track.album?.id && onNavigateToCollection) {
      onNavigateToCollection(track.album.id);
    } else if (track.album?.title && onSearchQuery) {
      onSearchQuery(track.album.title);
    }
    onClose();
  };

  const handleCopyLink = () => {
    const url = `https://music.youtube.com/watch?v=${track.id}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        onClose();
      }, 600);
    });
  };

  return (
    <div
      ref={menuRef}
      style={{ left: `${clampedX}px`, top: `${clampedY}px`, transformOrigin: 'top left' }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-[100] w-56 rounded-2xl acrylic-panel p-1.5 text-xs text-neutral-200 select-none animate-in fade-in zoom-in-95 duration-150"
    >
      {/* Track Header Pill */}
      <div className="px-3 py-2 border-b border-white/[0.08] mb-1">
        <p className="font-semibold text-white truncate text-[11px]">{track.title}</p>
        <p className="text-[10px] text-neutral-400 truncate">
          {formatArtistNames(track.artists)}
        </p>
      </div>

      <div className="space-y-0.5">
        <button
          onClick={handlePlay}
          className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.08] hover:text-white transition-colors text-left"
        >
          <Play className="w-3.5 h-3.5 text-accent" />
          <span>Play</span>
        </button>

        <button
          onClick={handlePlayNext}
          className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.08] hover:text-white transition-colors text-left"
        >
          <ListPlus className="w-3.5 h-3.5 text-neutral-400" />
          <span>Play Next</span>
        </button>

        <button
          onClick={handleAddToQueue}
          className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.08] hover:text-white transition-colors text-left"
        >
          <ListPlus className="w-3.5 h-3.5 text-neutral-400" />
          <span>Add to Queue</span>
        </button>

        <div className="my-1 border-t border-white/[0.06]" />

        <button
          onClick={handleToggleLike}
          className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.08] hover:text-white transition-colors text-left"
        >
          <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-accent text-accent' : 'text-neutral-400'}`} />
          <span>{isLiked ? 'Remove from Liked' : 'Like'}</span>
        </button>

        {/* Add to Playlist Flyout */}
        <div className="relative">
          <button
            onClick={() => setShowPlaylists(!showPlaylists)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-white/[0.08] hover:text-white transition-colors text-left"
          >
            <div className="flex items-center space-x-2.5">
              <FolderPlus className="w-3.5 h-3.5 text-neutral-400" />
              <span>Add to Playlist</span>
            </div>
            <ChevronRight className="w-3 h-3 text-neutral-500" />
          </button>

          {showPlaylists && (
            <div
              className={`absolute top-0 w-48 rounded-xl border border-white/15 bg-[#141210]/95 backdrop-blur-2xl p-1.5 shadow-2xl space-y-0.5 z-[105] max-h-56 overflow-y-auto custom-scrollbar ${
                showFlyoutLeft ? 'right-full mr-1' : 'left-full ml-1'
              }`}
            >
              {isCreatingPlaylist ? (
                <form onSubmit={handleCreatePlaylist} className="p-1 space-y-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Escape') {
                        setIsCreatingPlaylist(false);
                        setNewPlaylistName('');
                      }
                    }}
                    placeholder="Playlist name..."
                    className="w-full px-2 py-1 rounded-lg bg-white/[0.08] border border-white/15 text-[11px] text-white placeholder-neutral-500 focus:outline-none focus:border-accent"
                  />
                  <div className="flex items-center space-x-1">
                    <button
                      type="submit"
                      className="flex-1 px-2 py-1 rounded-md bg-accent/85 hover:bg-accent text-white font-semibold text-[10px] transition-colors"
                    >
                      Create & Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreatingPlaylist(false);
                        setNewPlaylistName('');
                      }}
                      className="px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-neutral-300 text-[10px] transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  onClick={() => setIsCreatingPlaylist(true)}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white text-accent font-semibold transition-colors text-left text-[11px]"
                >
                  + New Playlist
                </button>
              )}
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  onClick={() => handleAddToPlaylist(pl.id)}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white transition-colors text-left truncate text-[11px]"
                >
                  {pl.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={handleNotInterested}
          className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.08] hover:text-white transition-colors text-left"
        >
          <ThumbsDown className="w-3.5 h-3.5 text-neutral-400" />
          <span>Not Interested</span>
        </button>

        <div className="my-1 border-t border-white/[0.06]" />

        <button
          onClick={handleGoToArtist}
          className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.08] hover:text-white transition-colors text-left"
        >
          <User className="w-3.5 h-3.5 text-neutral-400" />
          <span>Go to Artist</span>
        </button>

        {(track.album?.id || track.album?.title) && (
          <button
            onClick={handleGoToAlbum}
            className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.08] hover:text-white transition-colors text-left"
          >
            <Disc className="w-3.5 h-3.5 text-neutral-400" />
            <span>Go to Album</span>
          </button>
        )}

        <button
          onClick={handleCopyLink}
          className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.08] hover:text-white transition-colors text-left"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-neutral-400" />}
          <span>{copied ? 'Link Copied!' : 'Copy Link'}</span>
        </button>
      </div>
    </div>
  );
};
