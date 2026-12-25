import React, { useEffect, useState, useRef, useLayoutEffect } from 'react';
import { Track, Album } from '../types/music';
import { getAlbum, getPlaylist, resolveStream, getRadioQueue } from '../services/innertube';
import { usePlayer } from '../context/PlayerContext';
import { useContextMenu } from '../context/ContextMenuContext';
import { handleSongDragStart } from '../utils/dragDrop';
import { Play, Shuffle, ArrowLeft, Radio, Disc3, Heart, BookmarkPlus, Check } from 'lucide-react';
import { SongImage } from '../components/SongImage';
import { Storage } from '../services/storage';
import { formatArtistNames } from '../utils/artist';

interface CollectionPageProps {
  browseId: string;
  onBack: () => void;
  onOpenCollection?: (browseId: string) => void;
}

interface CollectionMeta {
  id: string;
  title: string;
  subtitle: string;
  thumbnailUrl: string;
  type: 'Album' | 'Playlist' | 'Artist';
  songCount?: string;
}

export const CollectionPage: React.FC<CollectionPageProps> = React.memo(({ browseId, onBack, onOpenCollection }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [meta, setMeta] = useState<CollectionMeta | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaved, setIsSaved] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set(Storage.getLikedSongs().map(t => t.id)));
  const { playTrack, currentTrack } = usePlayer();
  const { openContextMenu } = useContextMenu();

  // Ensure page always starts at the top (scrollTop = 0) whenever opened
  useLayoutEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  }, [browseId]);

  useEffect(() => {
    if (!loading && containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
    const raf = requestAnimationFrame(() => {
      if (containerRef.current) {
        containerRef.current.scrollTop = 0;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [browseId, loading]);

  useEffect(() => {
    const updateSavedStatus = () => {
      if (meta) {
        setIsSaved(Storage.isPlaylistSaved(browseId, meta.title));
      }
      if (browseId.startsWith('custom_')) {
        const updatedCustom = Storage.getPlaylists().find(p => p.id === browseId);
        if (updatedCustom) {
          setTracks(updatedCustom.tracks);
          setMeta(prev => prev ? {
            ...prev,
            title: updatedCustom.name,
            subtitle: `${updatedCustom.tracks.length} songs`,
            thumbnailUrl: updatedCustom.tracks[0]?.thumbnailUrl || prev.thumbnailUrl,
          } : prev);
        }
      }
    };
    const updateLiked = () => {
      setLikedIds(new Set(Storage.getLikedSongs().map(t => t.id)));
    };
    updateSavedStatus();
    updateLiked();
    window.addEventListener('echo_playlists_updated', updateSavedStatus);
    window.addEventListener('echo_liked_updated', updateLiked);
    window.addEventListener('storage', updateLiked);
    return () => {
      window.removeEventListener('echo_playlists_updated', updateSavedStatus);
      window.removeEventListener('echo_liked_updated', updateLiked);
      window.removeEventListener('storage', updateLiked);
    };
  }, [browseId, meta?.title]);

  const handleToggleSave = () => {
    if (!meta) return;
    if (isSaved) {
      Storage.unsavePlaylist(browseId, meta.title);
      setIsSaved(false);
    } else {
      Storage.savePlaylist({
        id: browseId,
        name: meta.title,
        tracks: tracks,
        thumbnailUrl: meta.thumbnailUrl,
      });
      setIsSaved(true);
    }
  };

  useEffect(() => {
    let mounted = true;
    setLoading(true);

    const isCustom = browseId.startsWith('custom_') || browseId.startsWith('saved_');
    const isAlbum = browseId.startsWith('MPRE') || browseId.startsWith('OLAK5uy_');
    const isArtist = browseId.startsWith('UC');

    const localPlaylist = Storage.getPlaylists().find(p => p.id === browseId || p.id === `saved_${browseId}`);
    if (localPlaylist && (isCustom || localPlaylist.tracks.length > 0)) {
      setMeta({
        id: localPlaylist.id,
        title: localPlaylist.name,
        subtitle: isCustom ? 'User Playlist' : 'Saved Playlist',
        thumbnailUrl: localPlaylist.tracks[0]?.thumbnailUrl || '',
        type: 'Playlist',
        songCount: `${localPlaylist.tracks.length} tracks`
      });
      setTracks(localPlaylist.tracks);
      setAlbums([]);
      setLoading(false);
      return;
    }

    if (isCustom) {
      const pl = Storage.getPlaylists().find(p => p.id === browseId);
      if (pl) {
        setMeta({
          id: pl.id,
          title: pl.name,
          subtitle: 'User Playlist',
          thumbnailUrl: pl.tracks[0]?.thumbnailUrl || '',
          type: 'Playlist',
          songCount: `${pl.tracks.length} tracks`
        });
        setTracks(pl.tracks);
        setAlbums([]);
        setLoading(false);
      } else {
        setMeta(null);
        setTracks([]);
        setLoading(false);
      }
      return;
    }

    const loadRemote = async () => {
      try {
        if (isAlbum) {
          const res = await getAlbum(browseId);
          if (res.tracks.length > 0) {
            if (!mounted) return;
            setMeta({
              id: res.album.id,
              title: res.album.title,
              subtitle: formatArtistNames(res.album.artists) || 'Unknown Artist',
              thumbnailUrl: res.album.thumbnailUrl || '',
              type: 'Album',
              songCount: `${res.tracks.length} tracks`
            });
            setTracks(res.tracks);
            setAlbums([]);
            setLoading(false);
            if (res.tracks.length > 0) {
              resolveStream(res.tracks[0].id).catch(() => {});
            }
            return;
          }
        }

        // Try getPlaylist (for artists, playlists, or album fallback)
        const res = await getPlaylist(browseId);
        if (!mounted) return;
        setMeta({
          id: res.playlist.id,
          title: res.playlist.title,
          subtitle: isArtist ? 'Artist' : (res.playlist.author || 'YouTube Music'),
          thumbnailUrl: res.playlist.thumbnailUrl,
          type: isArtist ? 'Artist' : 'Playlist',
          songCount: res.playlist.songCountText || `${res.tracks.length} tracks`
        });
        setTracks(res.tracks);
        setAlbums(res.albums || []);
        setLoading(false);
        if (res.tracks.length > 0) {
          resolveStream(res.tracks[0].id).catch(() => {});
        }
      } catch (primaryErr) {
        console.warn('Primary collection fetch failed, attempting fallback:', primaryErr);
        try {
          // If was not tried as album, try getAlbum as fallback
          const albumRes = await getAlbum(browseId);
          if (!mounted) return;
          setMeta({
            id: albumRes.album.id,
            title: albumRes.album.title,
            subtitle: formatArtistNames(albumRes.album.artists) || 'Unknown Artist',
            thumbnailUrl: albumRes.album.thumbnailUrl || '',
            type: 'Album',
            songCount: `${albumRes.tracks.length} tracks`
          });
          setTracks(albumRes.tracks);
          setAlbums([]);
          setLoading(false);
        } catch (fallbackErr) {
          console.error('Failed to load collection:', fallbackErr);
          if (mounted) setLoading(false);
        }
      }
    };

    loadRemote();

    return () => { mounted = false; };
  }, [browseId]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
        <div className="w-10 h-10 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-neutral-400 font-medium tracking-wide">
          {browseId.startsWith('UC') ? 'Loading artist profile...' : 'Loading collection...'}
        </span>
      </div>
    );
  }

  if (!meta || (!browseId.startsWith('custom_') && tracks.length === 0)) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
        <span className="text-sm text-neutral-400">Content not found or empty</span>
        <button onClick={onBack} className="px-4 py-2 rounded-xl acrylic-btn text-xs text-white">
          Go Back
        </button>
      </div>
    );
  }

  const handlePlayAll = () => {
    if (tracks.length > 0) {
      playTrack(tracks[0], tracks);
    }
  };

  const handleShuffleAll = () => {
    if (tracks.length > 0) {
      const shuffled = [...tracks].sort(() => Math.random() - 0.5);
      playTrack(shuffled[0], shuffled);
    }
  };

  const handleStartRadio = async () => {
    if (tracks.length > 0) {
      const first = tracks[0];
      try {
        const radio = await getRadioQueue(first.id);
        if (radio.tracks.length > 0) {
          playTrack(first, [first, ...radio.tracks]);
          return;
        }
      } catch (err) {
        console.warn('Could not fetch radio queue for artist:', err);
      }
      playTrack(first, tracks);
    }
  };

  const isArtist = meta.type === 'Artist';

  return (
    <div ref={containerRef} className="page-scroll flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-5 space-y-7 select-none pb-36">
      {/* Back button */}
      <button
        onClick={onBack}
        className="flex items-center space-x-2 text-xs font-semibold text-neutral-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      {/* Profile / Collection Header */}
      <div className="flex flex-col md:flex-row items-center md:items-end space-y-6 md:space-y-0 md:space-x-8 page-enter">
        <div
          className={`w-48 h-48 sm:w-56 sm:h-56 ${
            isArtist ? 'rounded-full' : 'rounded-3xl'
          } overflow-hidden liquid-glass flex-shrink-0 p-1.5`}
        >
          <SongImage
            src={meta.thumbnailUrl}
            alt={meta.title}
            size="large"
            fallbackType={isArtist ? 'artist' : 'music'}
            className={`w-full h-full object-cover ${isArtist ? 'rounded-full' : 'rounded-2xl'}`}
          />
        </div>

        <div className="flex flex-col space-y-3 min-w-0 text-center md:text-left">
          <span className="text-[11px] font-bold text-accent uppercase tracking-widest font-mono">
            {meta.type}
          </span>
          <h1 className="text-3xl md:text-5xl font-black text-white tracking-[-0.025em]">
            {meta.title}
          </h1>
          <div className="flex items-center justify-center md:justify-start space-x-2 text-sm text-neutral-400 font-medium">
            <span className="text-neutral-200">{meta.subtitle}</span>
            {meta.songCount && <span>• {meta.songCount}</span>}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-center md:justify-start space-x-3 pt-2">
            {isArtist && (
              <button
                onClick={handleStartRadio}
                className="flex items-center space-x-2 px-5 py-2.5 rounded-full bg-accent text-white font-bold text-xs hover:bg-accent/90 transition-all shadow-glow active:scale-95"
                title="Start Artist Radio"
              >
                <Radio className="w-4 h-4" />
                <span>Start Radio</span>
              </button>
            )}

            <button
              onClick={handlePlayAll}
              className="flex items-center space-x-2 px-6 py-2.5 rounded-full bg-white text-black font-bold text-xs hover:bg-neutral-200 transition-all shadow-lg active:scale-95"
            >
              <Play className="w-4 h-4 fill-black" />
              <span>Play</span>
            </button>

            <button
              onClick={handleShuffleAll}
              className="flex items-center space-x-2 px-5 py-2.5 rounded-full acrylic-btn text-white text-xs font-semibold hover:border-white/30 transition-all"
            >
              <Shuffle className="w-4 h-4" />
              <span>Shuffle</span>
            </button>

            {meta.type === 'Playlist' && !browseId.startsWith('custom_') && (
              <button
                onClick={handleToggleSave}
                className={`flex items-center space-x-2 px-5 py-2.5 rounded-full transition-all text-xs font-semibold active:scale-95 ${
                  isSaved
                    ? 'bg-accent/20 border border-accent/40 text-accent shadow-sm'
                    : 'acrylic-btn text-white hover:border-white/30'
                }`}
                title={isSaved ? "Remove from Library" : "Save Playlist to Library"}
              >
                {isSaved ? (
                  <>
                    <Check className="w-4 h-4 text-accent" />
                    <span>Saved in Library</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-4 h-4" />
                    <span>Save Playlist</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Top Songs Section */}
      <section className="space-y-3 pt-2">
        <div className="flex items-center justify-between pb-2 border-b border-white/[0.05]">
          <h2 className="text-base font-bold text-white tracking-tight uppercase">
            {isArtist ? 'Top Songs' : 'Tracks'}
          </h2>
          <span className="text-xs text-neutral-400 font-mono">
            {tracks.length} songs
          </span>
        </div>

        {tracks.length === 0 ? (
          <div className="py-14 text-center border border-dashed border-white/10 rounded-2xl p-6 bg-white/[0.02]">
            <p className="text-sm font-semibold text-white">This playlist is empty</p>
            <p className="text-xs text-neutral-400 mt-1">Drag and drop songs from Search, Queue, or Home into this playlist in the sidebar</p>
          </div>
        ) : (
          <div className="space-y-1">
          {tracks.map((track, idx) => {
            const isCurrent = track.id === currentTrack?.id;
            const isLiked = likedIds.has(track.id);

            return (
              <div
                key={`${track.id}-${idx}`}
                draggable
                onDragStart={(e) => handleSongDragStart(e, track)}
                onContextMenu={(e) => openContextMenu(e, track)}
                onClick={() => playTrack(track, tracks)}
                className={`group flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all cursor-pointer ${
                  isCurrent
                    ? 'bg-accent/15 border border-accent/30 shadow-glow'
                    : 'hover:bg-white/[0.05] border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3.5 min-w-0 flex-1">
                  <span className="w-5 text-xs text-neutral-500 font-mono text-center flex-shrink-0">
                    {idx + 1}
                  </span>

                  {track.thumbnailUrl && (
                    <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-neutral-900 border border-white/5">
                      <SongImage
                        src={track.thumbnailUrl}
                        alt={track.title}
                        size="small"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="flex flex-col min-w-0 pr-4">
                    <span className={`text-xs font-semibold truncate ${isCurrent ? 'text-accent' : 'text-white'}`}>
                      {track.title}
                    </span>
                    <span className="text-[11px] text-neutral-400 truncate">
                      {formatArtistNames(track.artists)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-2 flex-shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      Storage.toggleLike(track);
                    }}
                    className={`p-1.5 rounded-full text-neutral-500 hover:text-white transition-colors ${
                      isLiked ? 'text-accent' : 'opacity-0 group-hover:opacity-100'
                    }`}
                    title={isLiked ? 'Liked' : 'Like'}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-accent text-accent' : ''}`} />
                  </button>

                  <div className="opacity-0 group-hover:opacity-100 p-1.5 text-neutral-300 hover:text-white transition-opacity">
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </section>

      {/* Albums / Discography Section for Artists */}
      {isArtist && albums.length > 0 && (
        <section className="space-y-3.5 pt-4">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.05]">
            <h2 className="text-base font-bold text-white flex items-center space-x-2 tracking-tight uppercase">
              <Disc3 className="w-4 h-4 text-accent" />
              <span>Albums & Singles</span>
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {albums.map((album) => (
              <div
                key={album.id}
                onClick={() => {
                  if (containerRef.current) {
                    containerRef.current.scrollTop = 0;
                  }
                  if (onOpenCollection) {
                    onOpenCollection(album.id);
                  }
                }}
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
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-neutral-200 truncate group-hover:text-white transition-colors">
                    {album.title}
                  </span>
                  {album.year && (
                    <span className="text-[11px] text-neutral-400 font-mono">
                      {album.year}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
});
