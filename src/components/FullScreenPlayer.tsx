import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Heart,
  Mic2,
  Disc3,
  Sparkles,
  ListMusic,
  SlidersHorizontal,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { usePlayer, usePlayerTime } from '../context/PlayerContext';
import { Storage } from '../services/storage';
import { getHighResThumbnail } from '../utils/thumbnail';
import { WavyScrubber } from './WavyScrubber';
import { AmbientLightBackdrop } from './AmbientLightBackdrop';
import { PlayerSettingsMenu } from './PlayerSettingsMenu';
import { RightSideWorkspace } from './RightSideWorkspace';
import { SyncedLyricsView } from './SyncedLyricsView';
import { FounderSpecialPlayer } from './FounderSpecialPlayer';
import { ArtworkBorderGlow } from '../features/linelyr';
import { formatArtistNames } from '../utils/artist';
import { useLiquidGlass } from '../utils/liquidGlass';

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

const FullScreenScrubber: React.FC<{
  duration: number;
  isPlaying: boolean;
  onSeek: (time: number) => void;
  getAudioElement: () => HTMLAudioElement | null;
}> = React.memo(({ duration, isPlaying, onSeek, getAudioElement }) => {
  const currentTime = usePlayerTime();

  return (
    <div className="w-full flex items-center space-x-2.5 px-1">
      <span className="text-[11px] text-white/65 font-mono tabular-nums w-9 text-right flex-shrink-0 drop-shadow-sm">
        {formatTime(currentTime)}
      </span>

      <div className="flex-1 min-w-0">
        <WavyScrubber
          currentTime={currentTime}
          duration={duration}
          isPlaying={isPlaying}
          onSeek={onSeek}
          getAudioElement={getAudioElement}
          height={20}
          strokeWidth={2.3}
          color="rgba(255, 255, 255, 0.94)"
          baselineColor="rgba(255, 255, 255, 0.24)"
        />
      </div>

      <span className="text-[11px] text-white/65 font-mono tabular-nums w-9 text-left flex-shrink-0 drop-shadow-sm">
        {formatTime(duration)}
      </span>
    </div>
  );
});

export const FullScreenPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    hasPlaybackError,
    playbackErrorMessage,
    duration,
    volume,
    isMuted,
    toggleMute,
    repeatMode,
    isShuffle,
    isExpandedPlayer,
    isQueueOpen,
    isLyricsOpen,
    lyrics,
    plainLyrics,
    audioQualityText,
    setExpandedPlayer,
    togglePlay,
    seek,
    setVolume,
    next,
    prev,
    toggleRepeat,
    toggleShuffle,
    toggleQueue,
    toggleLyrics,
    retryCurrentTrack,
    settings,
    updateSettings,
    getAudioElement,
  } = usePlayer();

  const [isLiked, setIsLiked] = useState(() => (currentTrack ? Storage.isLiked(currentTrack.id) : false));
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  const collapseBtnGlassRef = useRef<HTMLButtonElement>(null);
  const modePillGlassRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);

  const isDefaultThemeActive = Boolean(
    isExpandedPlayer &&
      currentTrack &&
      settings.playerTheme !== 'founder_special' &&
      settings.playerTheme !== 'casual'
  );

  useLiquidGlass(collapseBtnGlassRef, { scale: -48, chroma: 4, border: 0.2, blur: 16 }, isDefaultThemeActive);
  useLiquidGlass(modePillGlassRef, { scale: -56, chroma: 4, border: 0.16, blur: 18 }, isDefaultThemeActive);

  // Keep like state synced across tracks & global toggles
  useEffect(() => {
    const syncLiked = () => {
      setIsLiked(currentTrack ? Storage.isLiked(currentTrack.id) : false);
    };
    syncLiked();
    window.addEventListener('echo_liked_updated', syncLiked);
    return () => window.removeEventListener('echo_liked_updated', syncLiked);
  }, [currentTrack?.id]);

  if (!isExpandedPlayer || !currentTrack) return null;

  if (settings.playerTheme === 'founder_special') {
    return <FounderSpecialPlayer />;
  }

  if (settings.playerTheme === 'casual') {
    return null;
  }

  const hasLyrics = (lyrics && lyrics.length > 0) || Boolean(plainLyrics);
  const showFlowingLyricsOnly = isLyricsOpen && !isQueueOpen;
  const isSplitView = isLyricsOpen || isQueueOpen;

  const handleLikeToggle = () => {
    if (!currentTrack) return;
    const liked = Storage.toggleLike(currentTrack);
    setIsLiked(liked);
  };

  const qualityLabel = audioQualityText?.toLowerCase().includes('opus') ? 'Opus' : 'AAC';
  const highResThumb = getHighResThumbnail(currentTrack.thumbnailUrl, 1200, 1200);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#050507] select-none overflow-hidden animate-in fade-in duration-300">
      {/* Subtle Full-Room Blurred Atmospheric Layer */}
      <div
        className="absolute inset-0 bg-cover bg-center filter blur-[90px] opacity-25 scale-125 transition-all duration-700 pointer-events-none"
        style={{ backgroundImage: `url(${highResThumb})` }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 88% 82% at 50% 45%, rgba(8,8,10,0.28) 0%, rgba(5,5,7,0.88) 70%, rgba(4,4,6,0.98) 100%)',
        }}
      />

      {/* Reactive Cinematic Ambient Light Environment */}
      {settings.ambientLight && (
        <AmbientLightBackdrop
          isPlaying={isPlaying}
          track={currentTrack}
          getAudioElement={getAudioElement}
        />
      )}

      {/* Subtle Top Header Controls */}
      <header className="relative z-30 h-14 w-full flex items-center justify-between px-6 sm:px-8 flex-shrink-0">
        <button
          ref={collapseBtnGlassRef}
          onClick={() => setExpandedPlayer(false)}
          className="liquid-pill p-2.5 rounded-full text-neutral-200 hover:text-white tactile-btn"
          title="Collapse Player"
        >
          <ChevronDown className="w-4 h-4" />
        </button>

        {/* Anchored Center Mode Toggle: Artwork | Synced Lyrics */}
        <div className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 pointer-events-auto">
          <div ref={modePillGlassRef} className="liquid-pill-static flex items-center p-1 rounded-full">
            <button
              onClick={() => {
                if (isLyricsOpen) toggleLyrics();
              }}
              className={`flex items-center space-x-1.5 px-3.5 py-1 rounded-full text-[11.5px] font-medium transition-colors duration-150 ${
                !isLyricsOpen ? 'bg-white text-black shadow-md' : 'text-neutral-300 hover:text-white'
              }`}
            >
              <Disc3 className="w-3.5 h-3.5" />
              <span>Artwork</span>
            </button>
            <button
              onClick={() => {
                if (hasLyrics || !isLyricsOpen) toggleLyrics();
              }}
              disabled={!hasLyrics && !isLyricsOpen}
              title={
                hasLyrics
                  ? isLyricsOpen
                    ? 'Close Synced Lyrics'
                    : 'Open Synced Lyrics'
                  : 'No lyrics available for this song'
              }
              className={`flex items-center space-x-1.5 px-3.5 py-1 rounded-full text-[11.5px] font-medium transition-colors duration-150 ${
                !hasLyrics && !isLyricsOpen
                  ? 'opacity-35 text-neutral-500 cursor-not-allowed pointer-events-none'
                  : isLyricsOpen
                  ? 'bg-white text-black shadow-md'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              <Mic2 className={`w-3.5 h-3.5 ${!hasLyrics && !isLyricsOpen ? 'text-neutral-500' : ''}`} />
              <span>{lyrics && lyrics.length > 0 ? 'Synced Lyrics' : 'Lyrics'}</span>
            </button>
          </div>
        </div>

        {/* Unobtrusive Top-Right Volume Bar */}
        <div className="flex items-center space-x-2 bg-white/[0.06] border border-white/[0.1] backdrop-blur-xl rounded-full px-3 py-1 opacity-80 hover:opacity-100 transition-opacity">
          <button
            onClick={toggleMute}
            className="text-white/75 hover:text-white p-0.5 transition-colors"
            aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
            title={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
          >
            {isMuted || volume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={isMuted ? 0 : volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            aria-label="Volume"
            className="w-20 h-1 bg-white/20 rounded-full appearance-none cursor-pointer accent-white"
          />
        </div>
      </header>

      {/* Honest Playback Error Diagnostic Banner */}
      {hasPlaybackError && (
        <div className="relative z-30 mx-auto mt-1 px-4 py-1.5 rounded-full bg-red-500/15 border border-red-400/35 backdrop-blur-xl flex items-center space-x-3 text-xs text-red-100 shadow-lg">
          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
          <span className="truncate max-w-md">{playbackErrorMessage || 'Audio stream could not be played.'}</span>
          <button
            onClick={retryCurrentTrack}
            className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Main Content Stage: Reference Image 1 Cohesive Artwork Banner (+ Flowing Lyrics / Queue) */}
      <div className="relative z-10 flex-1 flex w-full min-h-0 overflow-hidden px-4 sm:px-8 pb-4">
        {/* Left / Center: Reference Image 1 Hero Artwork + Overlaid Controls Composition */}
        <div
          className={`flex-1 flex items-center justify-center min-w-0 h-full transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isSplitView ? 'pr-4 sm:pr-6' : ''
          }`}
        >
          {/* Single Cohesive Artwork Banner Container (refined subtle 14px contour + optional perimeter glow) */}
          <div
            data-testid="fullscreen-artwork-stage"
            className={`relative flex items-center justify-center rounded-[14px] transition-[width,height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isSplitView
                ? 'w-[min(74vh,46vw)] h-[min(74vh,46vw)] min-w-[300px] min-h-[300px] max-w-[560px] max-h-[560px]'
                : 'w-[min(83vh,78vw)] h-[min(83vh,78vw)] min-w-[340px] min-h-[340px] max-w-[740px] max-h-[740px]'
            }`}
          >
            {/* Rounded-[14px] Artwork & Corner Vignette Media Layer */}
            <div className="absolute inset-0 rounded-[14px] overflow-hidden pointer-events-none">
              {/* Large Centerpiece Artwork with Subtle Corner & Lower Edge Feather into the Dark Backdrop */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  WebkitMaskImage:
                    'linear-gradient(180deg, rgba(0,0,0,0.96) 0%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.72) 78%, rgba(0,0,0,0.18) 95%, rgba(0,0,0,0) 100%)',
                  maskImage:
                    'linear-gradient(180deg, rgba(0,0,0,0.96) 0%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.72) 78%, rgba(0,0,0,0.18) 95%, rgba(0,0,0,0) 100%)',
                }}
              >
                <img
                  key={currentTrack.id}
                  src={highResThumb}
                  alt={currentTrack.title}
                  className="w-full h-full object-cover animate-in fade-in duration-300"
                />
              </div>

              {/* Soft Perimeter Vignette & Lower Scrim blending cleanly behind Title & Two-Row Glass Controls */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'radial-gradient(ellipse 84% 82% at 50% 42%, rgba(5,5,7,0) 54%, rgba(5,5,7,0.42) 86%, rgba(5,5,7,0.82) 100%), linear-gradient(180deg, rgba(5,5,7,0.06) 0%, rgba(5,5,7,0) 38%, rgba(5,5,7,0.52) 64%, rgba(5,5,7,0.88) 82%, rgba(5,5,7,0.98) 98%)',
                }}
              />
            </div>

            <ArtworkBorderGlow
              enabled={Boolean(settings.lineLyrBorderGlow)}
              thumbnailUrl={currentTrack.thumbnailUrl}
              isPlaying={isPlaying}
              borderRadiusClassName="rounded-[14px]"
              cornerStyle="player-hero"
            />

            {/* Cohesive Lower Composition Overlay: Metadata -> Slider -> Row 1 (5 Circles) -> Row 2 (Circles + Center Pill) */}
            <div className="relative z-20 mt-auto w-full max-w-[380px] px-4 pb-3 sm:pb-5 flex flex-col items-center space-y-2.5">
              {/* Centered Song Title & Artist */}
              <div className="text-center w-full space-y-0.5">
                <h1 className="text-[19px] sm:text-[21px] font-bold text-white truncate tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
                  {currentTrack.title}
                </h1>
                <p className="text-xs sm:text-[13px] font-medium text-white/75 truncate drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)]">
                  {formatArtistNames(currentTrack.artists)}
                </p>
              </div>

              {/* Balanced Integrated Progress Slider (Moving Ball + Flowing Wave + Time) */}
              <div className="w-full max-w-[320px]">
                <FullScreenScrubber
                  duration={duration}
                  isPlaying={isPlaying}
                  onSeek={seek}
                  getAudioElement={getAudioElement}
                />
              </div>

              {/* Row 1: Five Uniform Translucent Glass Circular Transport Buttons */}
              <div className="flex items-center justify-center space-x-2.5 pt-0.5">
                <button
                  onClick={toggleShuffle}
                  aria-label="Shuffle"
                  title={isShuffle ? 'Disable Shuffle' : 'Enable Shuffle'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-2xl tactile-btn transition-all shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.20)] ${
                    isShuffle
                      ? 'bg-white/[0.24] text-white border-white/40'
                      : 'bg-white/[0.11] text-white/80 hover:text-white hover:bg-white/[0.19] border-white/[0.16]'
                  }`}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={prev}
                  aria-label="Previous Track"
                  title="Previous Track"
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-white/[0.12] hover:bg-white/[0.22] border border-white/[0.18] backdrop-blur-2xl text-white tactile-btn transition-all shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)]"
                >
                  <SkipBack className="w-4 h-4 fill-current" />
                </button>

                <button
                  onClick={togglePlay}
                  disabled={isLoading}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  title={isPlaying ? 'Pause' : 'Play'}
                  className="w-11 h-11 rounded-full flex items-center justify-center bg-white/[0.20] hover:bg-white/[0.30] border border-white/[0.28] backdrop-blur-2xl text-white tactile-btn transition-all hover:scale-[1.05] shadow-[0_10px_26px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.32)]"
                >
                  {isPlaying ? (
                    <Pause className="w-[18px] h-[18px] fill-white" />
                  ) : (
                    <Play className="w-[18px] h-[18px] fill-white ml-0.5" />
                  )}
                </button>

                <button
                  onClick={next}
                  aria-label="Next Track"
                  title="Next Track"
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-white/[0.12] hover:bg-white/[0.22] border border-white/[0.18] backdrop-blur-2xl text-white tactile-btn transition-all shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)]"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>

                <button
                  onClick={toggleRepeat}
                  aria-label="Repeat"
                  title={`Repeat: ${repeatMode}`}
                  className={`w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-2xl tactile-btn transition-all shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.20)] ${
                    repeatMode !== 'off'
                      ? 'bg-white/[0.24] text-white border-white/40'
                      : 'bg-white/[0.11] text-white/80 hover:text-white hover:bg-white/[0.19] border-white/[0.16]'
                  }`}
                >
                  {repeatMode === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Row 2: Two Flanking Utility Circles + Centered Pill + Two Utility Circles */}
              <div className="flex items-center justify-center space-x-2.5 pt-0.5">
                <button
                  onClick={handleLikeToggle}
                  aria-label={isLiked ? 'Unlike song' : 'Like song'}
                  title={isLiked ? 'Unlike' : 'Like'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-2xl tactile-btn transition-all shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] ${
                    isLiked
                      ? 'bg-accent/25 text-accent border-accent/45'
                      : 'bg-white/[0.09] text-white/75 hover:text-white hover:bg-white/[0.17] border-white/[0.14]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-accent' : ''}`} />
                </button>

                <button
                  onClick={() => updateSettings({ ambientLight: !settings.ambientLight })}
                  aria-label="Ambient Light"
                  aria-pressed={settings.ambientLight}
                  title={settings.ambientLight ? 'Disable Ambient Light' : 'Enable Ambient Light'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-2xl tactile-btn transition-all shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] ${
                    settings.ambientLight
                      ? 'bg-white/[0.20] text-white border-white/35'
                      : 'bg-white/[0.09] text-white/70 hover:text-white hover:bg-white/[0.17] border-white/[0.14]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </button>

                {/* Central Settings & Audio Pill */}
                <div className="relative">
                  <button
                    ref={moreBtnRef}
                    onClick={() => setIsMoreMenuOpen((prevOpen) => !prevOpen)}
                    aria-label="Player options"
                    title="Audio quality & ambient light settings"
                    className={`h-9 px-4 rounded-full flex items-center space-x-1.5 text-[11px] font-medium border backdrop-blur-2xl tactile-btn transition-all shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] ${
                      isMoreMenuOpen
                        ? 'bg-white/[0.24] text-white border-white/40'
                        : 'bg-white/[0.12] text-white/90 hover:text-white hover:bg-white/[0.20] border-white/[0.17]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Settings • {qualityLabel}</span>
                  </button>

                  <PlayerSettingsMenu
                    isOpen={isMoreMenuOpen}
                    onClose={() => setIsMoreMenuOpen(false)}
                    anchorRef={moreBtnRef}
                  />
                </div>

                <button
                  onClick={toggleLyrics}
                  aria-label="Lyrics"
                  aria-pressed={isLyricsOpen}
                  title={isLyricsOpen ? 'Hide Lyrics' : 'Show Synced Lyrics'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-2xl tactile-btn transition-all shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] ${
                    isLyricsOpen
                      ? 'bg-white/[0.22] text-white border-white/38'
                      : 'bg-white/[0.09] text-white/75 hover:text-white hover:bg-white/[0.17] border-white/[0.14]'
                  }`}
                >
                  <Mic2 className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={toggleQueue}
                  aria-label="Queue"
                  aria-pressed={isQueueOpen}
                  title={isQueueOpen ? 'Close Queue' : 'Open Queue'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-2xl tactile-btn transition-all shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] ${
                    isQueueOpen
                      ? 'bg-white/[0.22] text-white border-white/38'
                      : 'bg-white/[0.09] text-white/75 hover:text-white hover:bg-white/[0.17] border-white/[0.14]'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Area: Dedicated Panel-Free Flowing Lyrics Viewport OR RightSideWorkspace when Queue is open */}
        {showFlowingLyricsOnly ? (
          <aside
            aria-label="Right Workspace"
            className="w-[46%] max-w-[540px] min-w-[320px] h-full flex flex-col justify-center py-6 pr-2 sm:pr-6 animate-in fade-in slide-in-from-right-4 duration-400"
          >
            <SyncedLyricsView variant="flowing" onClose={toggleLyrics} />
          </aside>
        ) : (
          <RightSideWorkspace />
        )}
      </div>
    </div>
  );
};
