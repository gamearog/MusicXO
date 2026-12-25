import React, { useState, useRef } from 'react';
import { Play, Pause, SkipBack, SkipForward, Heart, ListMusic, Maximize2, MoreVertical, AlertCircle } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { Storage } from '../services/storage';
import { SongImage } from './SongImage';
import { PlayerSettingsMenu } from './PlayerSettingsMenu';
import { formatArtistNames } from '../utils/artist';
import { useLiquidGlass } from '../utils/liquidGlass';

export const PlayerBar: React.FC = React.memo(() => {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    hasPlaybackError,
    playbackErrorMessage,
    togglePlay,
    next,
    prev,
    setExpandedPlayer,
    toggleQueue,
    isQueueOpen,
    settings,
  } = usePlayer();

  const [isLiked, setIsLiked] = useState(() => (currentTrack ? Storage.isLiked(currentTrack.id) : false));
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const pillGlassRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);

  useLiquidGlass(pillGlassRef, {
    scale: -64,
    chroma: 5,
    border: 0.16,
    mapBlur: 10,
    blur: 20,
    saturate: 1.85,
  }, Boolean(currentTrack));

  // Sync like state when track changes or global likes update
  React.useEffect(() => {
    const syncLiked = () => {
      if (currentTrack) {
        setIsLiked(Storage.isLiked(currentTrack.id));
      }
    };
    syncLiked();
    window.addEventListener('echo_liked_updated', syncLiked);
    return () => window.removeEventListener('echo_liked_updated', syncLiked);
  }, [currentTrack?.id]);

  if (!currentTrack) return null;

  const handleLikeToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentTrack) return;
    const liked = Storage.toggleLike(currentTrack);
    setIsLiked(liked);
  };

  return (
    <div className="relative w-full max-w-[460px] select-none pointer-events-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* Subtle Mini-Player Ambient Glow */}
      {settings.ambientLight && (
        <div 
          className="absolute -inset-2 rounded-full blur-xl pointer-events-none transition-opacity duration-700 -z-10"
          style={{
            background: 'radial-gradient(ellipse at center, var(--theme-glow, rgba(237, 85, 100, 0.45)) 0%, transparent 72%)',
            opacity: Math.min(0.7, (settings.ambientLightStrength ?? 0.6) * 0.75),
          }}
        />
      )}

      <div 
        ref={pillGlassRef}
        onClick={() => setExpandedPlayer(true)}
        className="mini-player-glass rounded-full px-3 py-2 flex items-center justify-between cursor-pointer relative group"
      >
        {/* Left: Circular Artwork with subtle live play ring & hover zoom */}
        <div className={`relative w-10 h-10 rounded-full overflow-hidden flex-shrink-0 border shadow-sm group/art transition-colors duration-300 ${
          isPlaying ? 'border-[var(--accent)]/60 ring-2 ring-[var(--accent)]/20' : 'border-white/15'
        }`}>
          <SongImage
            src={currentTrack.thumbnailUrl}
            alt={currentTrack.title}
            size="small"
            className="w-full h-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/art:scale-110"
            containerClassName="w-full h-full"
          />
          <div className="absolute inset-0 bg-black/35 opacity-0 group-hover/art:opacity-100 flex items-center justify-center transition-opacity duration-150 pointer-events-none">
            <Maximize2 className="w-3.5 h-3.5 text-white" />
          </div>
        </div>

        {/* Center: Track Title & Artist */}
        <div className="flex flex-col min-w-0 flex-1 px-3">
          <div className="flex items-center space-x-1.5">
            <span 
              className="text-[13px] font-semibold text-white truncate transition-colors duration-150 group-hover:text-white" 
              title={currentTrack.title}
            >
              {currentTrack.title}
            </span>
            <button
              onClick={handleLikeToggle}
              className={`p-1 rounded-full tactile-btn flex-shrink-0 ${
                isLiked ? 'text-accent scale-105' : 'text-neutral-500 hover:text-white'
              }`}
              title={isLiked ? "Unlike" : "Like"}
              aria-label={isLiked ? "Unlike" : "Like"}
            >
              <Heart className={`w-3.5 h-3.5 transition-transform duration-150 ${isLiked ? 'fill-accent scale-110' : ''}`} />
            </button>
          </div>
          <span className="text-[11px] text-neutral-300/80 truncate flex items-center space-x-1">
            {hasPlaybackError ? (
              <span className="inline-flex items-center space-x-1 text-red-400" title={playbackErrorMessage || 'Audio unavailable'}>
                <AlertCircle className="w-3 h-3 flex-shrink-0" />
                <span className="truncate">Playback unavailable</span>
              </span>
            ) : (
              <span className="truncate">{formatArtistNames(currentTrack.artists)}</span>
            )}
          </span>
        </div>

        {/* Right: Playback Controls + Queue Button + More Button */}
        <div 
          onClick={(e) => e.stopPropagation()} 
          className="flex items-center space-x-1 flex-shrink-0 pr-1"
        >
          <button
            onClick={prev}
            className="p-1.5 text-neutral-300 hover:text-white rounded-full hover:bg-white/[0.1] tactile-btn"
            title="Previous Track"
            aria-label="Previous Track"
          >
            <SkipBack className="w-4 h-4 fill-neutral-300" />
          </button>

          {/* Prominent Circular Play/Pause Button */}
          <button
            onClick={togglePlay}
            disabled={isLoading}
            className="w-9 h-9 rounded-full flex items-center justify-center shadow-lg tactile-btn hover:scale-[1.06] mx-0.5 border border-white/30"
            style={{
              backgroundColor: 'var(--theme-accent-container, #E5DCCF)',
              color: 'var(--theme-accent-text, #181513)',
            }}
            title={isPlaying ? "Pause" : "Play"}
            aria-label={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current stroke-none" />
            ) : (
              <Play className="w-4 h-4 fill-current stroke-none ml-0.5" />
            )}
          </button>

          <button
            onClick={next}
            className="p-1.5 text-neutral-300 hover:text-white rounded-full hover:bg-white/[0.1] tactile-btn"
            title="Next Track"
            aria-label="Next Track"
          >
            <SkipForward className="w-4 h-4 fill-neutral-300" />
          </button>

          {/* Queue Button */}
          <button
            onClick={toggleQueue}
            className={`p-1.5 rounded-full tactile-btn ml-0.5 ${
              isQueueOpen
                ? 'bg-white/20 text-white shadow-sm'
                : 'text-neutral-400 hover:text-white hover:bg-white/[0.1]'
            }`}
            title="Current Playing Queue"
            aria-label="Current Playing Queue"
          >
            <ListMusic className="w-4 h-4" />
          </button>

          {/* More Options (⋮) Button */}
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              ref={moreBtnRef}
              onClick={(e) => {
                e.stopPropagation();
                setIsMoreMenuOpen((prev) => !prev);
              }}
              className={`p-1.5 rounded-full tactile-btn ml-0.5 ${
                isMoreMenuOpen
                  ? 'bg-white/20 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white hover:bg-white/[0.1]'
              }`}
              title="Audio quality & ambient light options"
              aria-label="Audio quality & ambient light options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            <PlayerSettingsMenu
              isOpen={isMoreMenuOpen}
              onClose={() => setIsMoreMenuOpen(false)}
              anchorRef={moreBtnRef}
            />
          </div>
        </div>
      </div>
    </div>
  );
});
