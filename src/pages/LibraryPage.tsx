import React, { useState, useEffect } from 'react';
import { Storage } from '../services/storage';
import { Track } from '../types/music';
import { usePlayer } from '../context/PlayerContext';
import { useContextMenu } from '../context/ContextMenuContext';
import { handleSongDragStart } from '../utils/dragDrop';
import { Heart, History, ListMusic, Play, Trash2, Plus, Pencil, Music2, Check, X } from 'lucide-react';
import { SongImage } from '../components/SongImage';
import { formatArtistNames } from '../utils/artist';

interface LibraryPageProps {
  initialTab?: 'liked' | 'history' | 'playlists';
  onOpenCollection?: (browseId: string) => void;
}

export const LibraryPage: React.FC<LibraryPageProps> = React.memo(({ 
  initialTab = 'playlists',
  onOpenCollection 
}) => {
  const [tab, setTab] = useState<'liked' | 'history' | 'playlists'>(initialTab);
  const [likedSongs, setLikedSongs] = useState<Track[]>([]);
  const [history, setHistory] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<{ id: string; name: string; tracks: Track[] }[]>([]);
  
  // Playlist creation and editing state
  const [isCreating, setIsCreating] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [dragTargetPlaylistId, setDragTargetPlaylistId] = useState<string | null>(null);

  const { playTrack, currentTrack } = usePlayer();
  const { openContextMenu } = useContextMenu();

  // Sync tab with initialTab prop changes
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const refreshData = () => {
    setLikedSongs(Storage.getLikedSongs());
    setHistory(Storage.getHistory());
    setPlaylists(Storage.getPlaylists());
  };

  useEffect(() => {
    refreshData();
    const handleUpdate = () => refreshData();
    window.addEventListener('storage', handleUpdate);
    window.addEventListener('echo_playlists_updated', handleUpdate);
    return () => {
      window.removeEventListener('storage', handleUpdate);
      window.removeEventListener('echo_playlists_updated', handleUpdate);
    };
  }, []);

  const handlePlayAll = (list: Track[]) => {
    if (list.length > 0) {
      playTrack(list[0], list);
    }
  };

  const handleRemoveLiked = (track: Track, e: React.MouseEvent) => {
    e.stopPropagation();
    Storage.toggleLike(track);
    setLikedSongs(Storage.getLikedSongs());
  };

  const handleCreatePlaylist = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    const newPl = Storage.createPlaylist(trimmed);
    refreshData();
    setNewPlaylistName('');
    setIsCreating(false);
    onOpenCollection?.(newPl.id);
  };

  const handleSaveRename = (id: string) => {
    if (editingName.trim()) {
      Storage.renamePlaylist(id, editingName.trim());
      refreshData();
    }
    setEditingPlaylistId(null);
    setEditingName('');
  };

  const handleDeletePlaylist = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    Storage.deletePlaylist(id);
    refreshData();
  };

  const handlePlaylistDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTargetPlaylistId(id);
  };

  const handlePlaylistDragLeave = () => {
    setDragTargetPlaylistId(null);
  };

  const handlePlaylistDrop = (e: React.DragEvent, pl: { id: string; name: string; tracks: Track[] }) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTargetPlaylistId(null);
    try {
      const data = e.dataTransfer.getData('application/json');
      if (data) {
        const track: Track = JSON.parse(data);
        if (track && track.id) {
          Storage.addTrackToPlaylist(pl.id, track);
          refreshData();
        }
      }
    } catch (err) {
      console.warn('Drop failed:', err);
    }
  };

  return (
    <div className="page-scroll flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-5 space-y-7 select-none pb-28">
      {/* Header Tabs */}
      <div className="flex items-center space-x-2 border-b border-white/[0.06] pb-4 overflow-x-auto overflow-y-hidden no-scrollbar whitespace-nowrap flex-shrink-0">
        <button
          onClick={() => setTab('playlists')}
          className={`flex items-center space-x-2 px-5 py-2 rounded-2xl text-xs font-semibold transition-all ${
            tab === 'playlists' ? 'liquid-pill-active shadow-glow' : 'liquid-pill text-neutral-400 hover:text-white'
          }`}
        >
          <ListMusic className="w-3.5 h-3.5" />
          <span>Playlists ({playlists.length})</span>
        </button>

        <button
          onClick={() => setTab('liked')}
          className={`flex items-center space-x-2 px-5 py-2 rounded-2xl text-xs font-semibold transition-all ${
            tab === 'liked' ? 'liquid-pill-active shadow-glow' : 'liquid-pill text-neutral-400 hover:text-white'
          }`}
        >
          <Heart className="w-3.5 h-3.5" />
          <span>Liked Songs ({likedSongs.length})</span>
        </button>

        <button
          onClick={() => setTab('history')}
          className={`flex items-center space-x-2 px-5 py-2 rounded-2xl text-xs font-semibold transition-all ${
            tab === 'history' ? 'liquid-pill-active shadow-glow' : 'liquid-pill text-neutral-400 hover:text-white'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>History ({history.length})</span>
        </button>
      </div>

      {/* 1. PLAYLISTS TAB */}
      {tab === 'playlists' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">Your Playlists</h2>
              <p className="text-xs text-neutral-400 mt-0.5">Created and saved playlists • Synced across all themes</p>
            </div>

            <button
              onClick={() => setIsCreating(true)}
              className="flex items-center space-x-2 px-4 py-2 rounded-full bg-accent text-white font-semibold text-xs hover:bg-accent/90 transition-all shadow-glow active:scale-95 self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Playlist</span>
            </button>
          </div>

          {/* Inline Playlist Creation Bar */}
          {isCreating && (
            <form onSubmit={handleCreatePlaylist} className="p-4 rounded-2xl liquid-glass border border-white/10 flex items-center space-x-3 animate-in fade-in duration-200">
              <input
                type="text"
                autoFocus
                placeholder="Enter playlist name..."
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                className="flex-1 bg-white/[0.08] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white placeholder-neutral-400 outline-none focus:border-accent/60"
              />
              <button
                type="submit"
                disabled={!newPlaylistName.trim()}
                className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent/90 disabled:opacity-50 transition-all"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCreating(false);
                  setNewPlaylistName('');
                }}
                className="px-3 py-2 rounded-xl bg-white/[0.06] text-neutral-300 hover:text-white text-xs font-medium transition-all"
              >
                Cancel
              </button>
            </form>
          )}

          {/* Playlists Cards Grid: Responsive with proper minmax card sizing */}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-5 sm:gap-6">
            {/* 1. Special Liked Songs Card */}
            <div
              onClick={() => setTab('liked')}
              className="group media-tile flex flex-col cursor-pointer select-none relative"
            >
              <div className="w-full aspect-square rounded-2xl bg-gradient-to-br from-[#ec4899] to-[#8b5cf6] flex items-center justify-center shadow-[0_14px_30px_-8px_rgba(236,72,153,0.45),inset_0_1px_1px_rgba(255,255,255,0.35)] border border-white/20 relative overflow-hidden">
                <Heart className="w-12 h-12 text-white fill-white stroke-none drop-shadow transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-110" />
                {likedSongs.length > 0 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayAll(likedSongs);
                    }}
                    className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-2xl opacity-0 scale-[0.92] group-hover:opacity-100 group-hover:scale-100 tactile-btn"
                    title="Play Liked Songs"
                  >
                    <Play className="w-4 h-4 fill-black ml-0.5" />
                  </button>
                )}
              </div>
              <div className="mt-2.5 flex flex-col min-w-0 pr-1">
                <h3 className="text-sm font-semibold text-white truncate group-hover:text-accent transition-colors leading-snug">
                  Liked Songs
                </h3>
                <p className="text-xs text-neutral-400 truncate mt-0.5 whitespace-nowrap">
                  {likedSongs.length} {likedSongs.length === 1 ? 'song' : 'songs'}
                </p>
              </div>
            </div>

            {/* 2. User Created & Saved Playlists */}
            {playlists.map((pl) => {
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
                      onOpenCollection?.(pl.id);
                    }
                  }}
                  className={`group flex flex-col cursor-pointer select-none relative transition-all ${
                    isDragTarget ? 'scale-[1.02]' : ''
                  }`}
                  title={`${pl.name} • Drag songs here to add`}
                >
                  {/* Artwork Container */}
                  <div className={`w-full aspect-square rounded-2xl bg-neutral-900/60 border relative overflow-hidden transition-all duration-300 group-hover:scale-[1.02] group-hover:shadow-2xl flex items-center justify-center ${
                    isDragTarget 
                      ? 'border-emerald-400 bg-emerald-500/20 shadow-glow' 
                      : 'border-white/10 hover:border-white/25 shadow-md'
                  }`}>
                    {firstCover ? (
                      <img
                        src={firstCover}
                        alt={pl.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Music2 className="w-12 h-12 text-white/30" />
                    )}

                    {/* Floating Play Button */}
                    {pl.tracks.length > 0 && !isEditing && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlayAll(pl.tracks);
                        }}
                        className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-2xl opacity-0 group-hover:opacity-100 transition-all duration-200 hover:scale-105 active:scale-95"
                        title="Play Playlist"
                      >
                        <Play className="w-4 h-4 fill-black ml-0.5" />
                      </button>
                    )}

                    {/* Floating Action Controls on Hover */}
                    {!isEditing && (
                      <div className="absolute top-2.5 right-2.5 flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 backdrop-blur-md p-1 rounded-xl border border-white/15 shadow-lg">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingPlaylistId(pl.id);
                            setEditingName(pl.name);
                          }}
                          className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/15 transition-colors"
                          title="Rename Playlist"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => handleDeletePlaylist(pl.id, e)}
                          className="p-1.5 rounded-lg text-white/70 hover:text-rose-400 hover:bg-white/15 transition-colors"
                          title="Delete Playlist"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Title and Metadata */}
                  {isEditing ? (
                    <div className="mt-2.5 flex items-center space-x-1.5 w-full" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRename(pl.id);
                          if (e.key === 'Escape') {
                            setEditingPlaylistId(null);
                            setEditingName('');
                          }
                        }}
                        className="bg-white/15 text-white px-2.5 py-1 rounded-lg text-xs outline-none w-full border border-white/30 focus:border-accent"
                      />
                      <button
                        onClick={() => handleSaveRename(pl.id)}
                        className="p-1 rounded-lg bg-accent text-white hover:bg-accent/90"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setEditingPlaylistId(null);
                          setEditingName('');
                        }}
                        className="p-1 rounded-lg bg-white/10 text-neutral-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2.5 flex flex-col min-w-0 pr-1">
                      <h3 className="text-sm font-semibold text-white truncate group-hover:text-accent transition-colors leading-snug">
                        {pl.name}
                      </h3>
                      <p className="text-xs text-neutral-400 truncate mt-0.5 whitespace-nowrap">
                        {pl.tracks.length} {pl.tracks.length === 1 ? 'song' : 'songs'}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {playlists.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-center space-y-3">
              <Music2 className="w-12 h-12 text-neutral-600 stroke-[1.5]" />
              <p className="text-sm font-medium text-neutral-400">No custom playlists created yet</p>
              <p className="text-xs text-neutral-500 max-w-sm">
                Click &quot;New Playlist&quot; above, or click &quot;Save Playlist&quot; on any playlist in Explore or Home to save it here.
              </p>
            </div>
          )}
        </div>
      )}

      {/* 2. LIKED SONGS TAB */}
      {tab === 'liked' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">Your Liked Songs</h2>
              <p className="text-xs text-neutral-400 mt-0.5">Stored locally on your Windows system</p>
            </div>
            {likedSongs.length > 0 && (
              <button
                onClick={() => handlePlayAll(likedSongs)}
                className="flex items-center space-x-2 px-5 py-2 rounded-full bg-white text-black font-semibold text-xs hover:bg-neutral-200 transition-all shadow-lg active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-black" />
                <span>Play All</span>
              </button>
            )}
          </div>

          {likedSongs.length > 0 ? (
            <div className="space-y-1">
              {likedSongs.map((track, idx) => {
                const isCurrent = track.id === currentTrack?.id;
                return (
                  <div
                    key={`${track.id}-${idx}`}
                    draggable
                    onDragStart={(e) => handleSongDragStart(e, track)}
                    onContextMenu={(e) => openContextMenu(e, track)}
                    onClick={() => playTrack(track, likedSongs)}
                    className={`group flex items-center justify-between px-4 py-2.5 rounded-2xl transition-all cursor-pointer ${
                      isCurrent
                        ? 'bg-accent/15 border border-accent/30 shadow-glow'
                        : 'hover:bg-white/[0.05] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center space-x-3.5 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 border border-white/10">
                        <SongImage src={track.thumbnailUrl} alt={track.title} size="small" className="w-full h-full object-cover" />
                      </div>

                      <div className="flex flex-col min-w-0 pr-4">
                        <span className={`text-xs font-semibold truncate ${isCurrent ? 'text-accent' : 'text-white'}`}>
                          {track.title}
                        </span>
                        <span className="text-[11px] text-neutral-400 truncate">
                          {formatArtistNames(track.artists)}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={(e) => handleRemoveLiked(track, e)}
                      className="p-2 text-accent hover:opacity-75 transition-opacity"
                      title="Remove from Liked"
                    >
                      <Heart className="w-4 h-4 fill-accent" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center space-y-3">
              <Heart className="w-12 h-12 text-neutral-600 stroke-[1.5]" />
              <p className="text-sm font-medium text-neutral-400">No liked songs yet</p>
              <p className="text-xs text-neutral-500">Click the heart button on any track to add it here</p>
            </div>
          )}
        </div>
      )}

      {/* 3. HISTORY TAB */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">Listening History</h2>
              <p className="text-xs text-neutral-400 mt-0.5">Recently played tracks</p>
            </div>
            {history.length > 0 && (
              <button
                onClick={() => handlePlayAll(history)}
                className="flex items-center space-x-2 px-5 py-2 rounded-full bg-white text-black font-semibold text-xs hover:bg-neutral-200 transition-all shadow-lg active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-black" />
                <span>Play All</span>
              </button>
            )}
          </div>

          {history.length > 0 ? (
            <div className="space-y-1">
              {history.map((track, idx) => {
                const isCurrent = track.id === currentTrack?.id;
                return (
                  <div
                    key={`${track.id}-${idx}`}
                    draggable
                    onDragStart={(e) => handleSongDragStart(e, track)}
                    onContextMenu={(e) => openContextMenu(e, track)}
                    onClick={() => playTrack(track, history)}
                    className={`group flex items-center justify-between px-4 py-2.5 rounded-2xl transition-all cursor-pointer ${
                      isCurrent
                        ? 'bg-accent/15 border border-accent/30'
                        : 'hover:bg-white/[0.05] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center space-x-3.5 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 border border-white/10">
                        <SongImage src={track.thumbnailUrl} alt={track.title} size="small" className="w-full h-full object-cover" />
                      </div>

                      <div className="flex flex-col min-w-0 pr-4">
                        <span className={`text-xs font-semibold truncate ${isCurrent ? 'text-accent' : 'text-white'}`}>
                          {track.title}
                        </span>
                        <span className="text-[11px] text-neutral-400 truncate">
                          {formatArtistNames(track.artists)}
                        </span>
                      </div>
                    </div>

                    <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play className="w-4 h-4 text-white fill-white" />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center space-y-3">
              <History className="w-12 h-12 text-neutral-600 stroke-[1.5]" />
              <p className="text-sm font-medium text-neutral-400">No playback history yet</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
