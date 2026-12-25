import React, { useEffect, useState } from 'react';
import { Album, Track } from '../types/music';
import { getAlbum } from '../services/innertube';
import { usePlayer } from '../context/PlayerContext';
import { Play, Shuffle, ArrowLeft, Clock } from 'lucide-react';
import { formatArtistNames } from '../utils/artist';

interface AlbumPageProps {
  browseId: string;
  onBack: () => void;
}

export const AlbumPage: React.FC<AlbumPageProps> = ({ browseId, onBack }) => {
  const [albumData, setAlbumData] = useState<{ album: Album; tracks: Track[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const { playTrack, currentTrack } = usePlayer();

  useEffect(() => {
    setLoading(true);
    getAlbum(browseId)
      .then((data) => {
        setAlbumData(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load album:', err);
        setLoading(false);
      });
  }, [browseId]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
        <div className="w-10 h-10 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-neutral-400">Loading album tracks...</span>
      </div>
    );
  }

  if (!albumData) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
        <span className="text-sm text-neutral-400">Album not found</span>
        <button onClick={onBack} className="px-4 py-2 rounded-xl liquid-pill text-xs">
          Go Back
        </button>
      </div>
    );
  }

  const { album, tracks } = albumData;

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

  return (
    <div className="flex-1 overflow-y-auto px-8 py-6 space-y-8 select-none">
      {/* Back button */}
      <button
        onClick={onBack}
        className="flex items-center space-x-2 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      {/* Album Header */}
      <div className="flex flex-col md:flex-row items-center md:items-end space-y-6 md:space-y-0 md:space-x-8">
        <div className="w-52 h-52 rounded-3xl overflow-hidden shadow-2xl border border-white/10 flex-shrink-0 liquid-glass p-1">
          <img
            src={album.thumbnailUrl}
            alt={album.title}
            className="w-full h-full object-cover rounded-2xl"
          />
        </div>

        <div className="flex flex-col space-y-3 min-w-0">
          <span className="text-[11px] font-bold text-accent uppercase tracking-widest font-mono">
            Album
          </span>
          <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">
            {album.title}
          </h1>
          <div className="flex items-center space-x-2 text-sm text-neutral-400 font-medium">
            <span className="text-white">{formatArtistNames(album.artists)}</span>
            {album.year && <span>• {album.year}</span>}
            <span>• {tracks.length} tracks</span>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center space-x-3 pt-2">
            <button
              onClick={handlePlayAll}
              className="flex items-center space-x-2 px-6 py-2.5 rounded-full bg-white text-black font-semibold text-xs hover:bg-neutral-200 transition-all shadow-lg active:scale-95"
            >
              <Play className="w-4 h-4 fill-black" />
              <span>Play</span>
            </button>

            <button
              onClick={handleShuffleAll}
              className="flex items-center space-x-2 px-5 py-2.5 rounded-full liquid-pill text-white text-xs font-semibold hover:bg-white/[0.12] transition-all"
            >
              <Shuffle className="w-4 h-4" />
              <span>Shuffle</span>
            </button>
          </div>
        </div>
      </div>

      {/* Track List */}
      <div className="space-y-1 pt-4">
        {tracks.map((track, idx) => {
          const isCurrent = track.id === currentTrack?.id;
          return (
            <div
              key={track.id}
              onClick={() => playTrack(track, tracks)}
              className={`group flex items-center justify-between px-4 py-3 rounded-2xl transition-all cursor-pointer ${
                isCurrent
                  ? 'bg-accent/15 border border-accent/30 shadow-glow'
                  : 'hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              <div className="flex items-center space-x-4 min-w-0 flex-1">
                <span className="w-6 text-xs text-neutral-500 font-mono text-center">
                  {idx + 1}
                </span>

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
    </div>
  );
};
