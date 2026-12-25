import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  Loader2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
} from 'lucide-react';
import { usePlayer, usePlayerTime } from '../../../context/PlayerContext';
import { Storage } from '../../../services/storage';
import { formatArtistNames } from '../../../utils/artist';
import { SongImage } from '../../../components/SongImage';
import { CinematicBarStyle } from '../types';

interface CinematicPlaybackBarProps {
  visible: boolean;
  barStyle: CinematicBarStyle;
  isSettingsOpen: boolean;
  onToggleSettings: () => void;
  onExit: () => void;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const CinematicPlaybackBar: React.FC<CinematicPlaybackBarProps> = React.memo(
  ({ visible, barStyle, isSettingsOpen, onToggleSettings, onExit }) => {
    const {
      currentTrack,
      isPlaying,
      isLoading,
      duration,
      togglePlay,
      next,
      prev,
      seek,
    } = usePlayer();
    const timeNow = usePlayerTime();

    const [likedState, setLikedState] = useState<{
      trackId: string | undefined;
      liked: boolean;
    }>(() => ({
      trackId: currentTrack?.id,
      liked: currentTrack?.id ? Storage.isLiked(currentTrack.id) : false,
    }));
    const [hoverReveal, setHoverReveal] = useState(false);
    const [seekState, setSeekState] = useState<{
      trackId: string | undefined;
      active: boolean;
      preview: number;
    }>({ trackId: undefined, active: false, preview: 0 });
    const seekPreviewRef = useRef(0);
    const hideTimerRef = useRef<number | null>(null);

    const isLiked = Boolean(
      currentTrack?.id && likedState.trackId === currentTrack.id && likedState.liked
    );
    const isSeeking = Boolean(
      currentTrack?.id && seekState.active && seekState.trackId === currentTrack.id
    );
    const seekPreview = seekState.preview;

    useEffect(() => {
      const tid = currentTrack?.id;
      const syncLiked = () => {
        setLikedState({
          trackId: tid,
          liked: tid ? Storage.isLiked(tid) : false,
        });
      };
      const initRaf = requestAnimationFrame(syncLiked);
      window.addEventListener('echo_liked_updated', syncLiked);
      return () => {
        cancelAnimationFrame(initRaf);
        window.removeEventListener('echo_liked_updated', syncLiked);
      };
    }, [currentTrack?.id]);

    useEffect(() => {
      if (visible) {
        if (hideTimerRef.current) {
          window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
        return;
      }
      const raf = requestAnimationFrame(() => setHoverReveal(false));
      return () => cancelAnimationFrame(raf);
    }, [visible]);

    useEffect(() => {
      return () => {
        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      };
    }, []);

    const handleTriggerEnter = () => {
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      setHoverReveal(true);
    };

    const handleTriggerLeave = () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => setHoverReveal(false), 750);
    };

    const totalDur = duration || currentTrack?.duration || 0;
    const rawEffective = isSeeking ? seekPreview : timeNow;
    const effectiveTime =
      totalDur > 0 ? Math.max(0, Math.min(totalDur, rawEffective)) : Math.max(0, rawEffective);
    const pct = totalDur > 0 ? Math.max(0, Math.min(100, (effectiveTime / totalDur) * 100)) : 0;
    const shown = visible || hoverReveal || isSettingsOpen;
    const isMinimal = barStyle === 'minimal-capsule';
    const artistLine = currentTrack ? formatArtistNames(currentTrack.artists) : 'MusicXO';

    const handleSeekPointerDown = () => {
      const clamped = totalDur > 0 ? Math.max(0, Math.min(totalDur, timeNow)) : 0;
      seekPreviewRef.current = clamped;
      setSeekState({
        trackId: currentTrack?.id,
        active: true,
        preview: clamped,
      });
    };

    const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = Number(e.target.value);
      seekPreviewRef.current = val;
      if (!isSeeking) {
        seek(val);
      } else {
        setSeekState({
          trackId: currentTrack?.id,
          active: true,
          preview: val,
        });
      }
    };

    const commitSeek = (val: number) => {
      if (isSeeking) {
        seek(val);
        setSeekState((prev) => ({ ...prev, active: false }));
      }
    };

    return (
      <>
        {/* Bottom-center hover strip when bottom playback bar is hidden in settings */}
        {!visible && (
          <div
            data-testid="cinematic-bar-hover-zone"
            onMouseEnter={handleTriggerEnter}
            onMouseLeave={handleTriggerLeave}
            className="fixed bottom-0 left-1/2 -translate-x-1/2 w-[420px] max-w-[90vw] h-12 z-30 flex items-end justify-center pb-2.5"
          >
            {!shown && (
              <div className="w-16 h-1 rounded-full bg-white/25 backdrop-blur-md transition-opacity duration-200" />
            )}
          </div>
        )}

        <div
          data-testid="cinematic-playback-bar"
          data-bar-visible={shown ? 'true' : 'false'}
          onMouseEnter={handleTriggerEnter}
          onMouseLeave={handleTriggerLeave}
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-30 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
            shown
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 translate-y-4 pointer-events-none'
          }`}
        >
          <div
            className={`mini-player-glass rounded-full py-2 flex items-center max-w-[92vw] ${
              isMinimal
                ? 'px-3.5 space-x-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.72)] border border-white/[0.16]'
                : 'px-4 space-x-4 shadow-[0_24px_60px_rgba(0,0,0,0.75)] border border-white/[0.18]'
            }`}
          >
            {/* Left: Compact Artwork & Track Meta */}
            {(currentTrack || !isMinimal) && (
              <div className={`flex items-center min-w-0 ${isMinimal ? 'space-x-2' : 'space-x-3'}`}>
                <div
                  className={`rounded-full overflow-hidden flex-shrink-0 border bg-white/5 ${
                    isMinimal ? 'w-8 h-8 border-white/15' : 'w-9 h-9 border-white/20 shadow-md'
                  }`}
                >
                  {currentTrack ? (
                    <SongImage
                      src={currentTrack.thumbnailUrl}
                      alt={currentTrack.title}
                      size="small"
                      trackId={currentTrack.id}
                      trackTitle={currentTrack.title}
                      trackArtist={artistLine}
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </div>
                <div
                  className={`min-w-0 ${
                    isMinimal
                      ? 'hidden md:block max-w-[120px]'
                      : 'max-w-[150px] md:max-w-[190px]'
                  }`}
                >
                  <p
                    className={`font-semibold text-white truncate leading-tight ${
                      isMinimal ? 'text-xs' : 'text-[13px]'
                    }`}
                  >
                    {currentTrack?.title || 'No song selected'}
                  </p>
                  <p
                    className={`truncate leading-tight ${
                      isMinimal
                        ? 'text-[10px] text-white/50'
                        : 'text-[11px] text-white/55 mt-0.5'
                    }`}
                  >
                    {artistLine}
                  </p>
                </div>
              </div>
            )}

            {/* Center: Transport */}
            <div className={`flex items-center ${isMinimal ? 'space-x-1' : 'space-x-2'}`}>
              <button
                onClick={prev}
                data-testid="cinematic-prev-btn"
                className="cinematic-tactile-btn p-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10"
                title="Previous"
                aria-label="Previous"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>
              <button
                onClick={togglePlay}
                data-testid="cinematic-play-btn"
                className={`cinematic-tactile-btn rounded-full bg-white text-slate-950 flex items-center justify-center hover:scale-105 ${
                  isMinimal
                    ? 'w-8 h-8 shadow-md'
                    : 'w-9 h-9 shadow-[0_6px_18px_rgba(255,255,255,0.22)]'
                }`}
                title={isPlaying ? 'Pause' : 'Play'}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
              <button
                onClick={next}
                data-testid="cinematic-next-btn"
                className="cinematic-tactile-btn p-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10"
                title="Next"
                aria-label="Next"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
            </div>

            {/* Subtle Seek Scrubber */}
            <div
              className={
                isMinimal
                  ? 'flex items-center w-24'
                  : 'hidden sm:flex items-center space-x-2 w-[150px] md:w-[195px]'
              }
            >
              {!isMinimal && (
                <span className="text-[10px] font-mono text-white/55 w-8 text-right tabular-nums">
                  {formatClock(effectiveTime)}
                </span>
              )}
              <div className="relative flex-1 h-4 flex items-center group">
                <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isMinimal
                        ? 'bg-sky-200/90'
                        : 'bg-gradient-to-r from-sky-200 to-white'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <input
                  type="range"
                  data-testid="cinematic-seek-slider"
                  min={0}
                  max={totalDur || 100}
                  step={0.1}
                  value={effectiveTime}
                  disabled={!currentTrack || totalDur <= 0}
                  onPointerDown={handleSeekPointerDown}
                  onChange={handleSeekChange}
                  onPointerUp={(e) => commitSeek(Number(e.currentTarget.value))}
                  onPointerCancel={() => setSeekState((prev) => ({ ...prev, active: false }))}
                  onBlur={() => commitSeek(seekPreviewRef.current)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
                  aria-label="Seek position"
                />
              </div>
              {!isMinimal && (
                <span className="text-[10px] font-mono text-white/45 w-8 tabular-nums">
                  {formatClock(totalDur)}
                </span>
              )}
            </div>

            {/* Right: Like, Settings, Exit */}
            <div
              className={`flex items-center pl-1 border-l border-white/12 ${
                isMinimal ? 'space-x-0.5' : 'space-x-1'
              }`}
            >
              {currentTrack && (
                <button
                  onClick={() =>
                    setLikedState({
                      trackId: currentTrack.id,
                      liked: Storage.toggleLike(currentTrack),
                    })
                  }
                  data-testid="cinematic-like-btn"
                  className={`cinematic-tactile-btn p-1.5 rounded-full hover:bg-white/10 ${
                    isLiked ? 'text-rose-400' : 'text-white/65 hover:text-white'
                  }`}
                  title={isLiked ? 'Remove from Favorites' : 'Add to Favorites'}
                  aria-label={isLiked ? 'Unlike' : 'Like'}
                >
                  <Heart
                    className={`${isMinimal ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${
                      isLiked ? 'fill-current' : ''
                    }`}
                  />
                </button>
              )}
              <button
                onClick={onToggleSettings}
                data-testid="cinematic-settings-btn"
                className={`cinematic-tactile-btn p-1.5 rounded-full ${
                  isSettingsOpen
                    ? 'bg-sky-300/20 text-sky-100'
                    : 'text-white/70 hover:text-white hover:bg-white/10'
                }`}
                title="Cinematic Mode Settings"
                aria-label="Cinematic Mode Settings"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              <button
                onClick={onExit}
                data-testid="cinematic-bar-exit-btn"
                className="cinematic-tactile-btn p-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/10"
                title="Exit Cinematic Mode (Esc)"
                aria-label="Exit Cinematic Mode"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }
);
