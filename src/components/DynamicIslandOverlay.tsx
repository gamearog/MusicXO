import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, SkipBack, SkipForward, Music, ListMusic, Laptop2 } from 'lucide-react';
import { DynamicIslandPlaybackState, DynamicIslandConfig, DynamicIslandExpandedSize } from '../types/electron';

interface IslandPalette {
  accent: string;
  accentMuted: string;
  accentSubtle: string;
  accentIdle: string;
  glowStrong: string;
  glowMid: string;
  borderTint: string;
}

interface ExpandedMetrics {
  width: number;
  height: number;
  radius: number;
  paddingX: number;
  paddingY: number;
  artSize: number;
  artRadius: number;
  titleSize: number;
  artistSize: number;
  timeSize: number;
  scrubberHeight: number;
  playIconSize: number;
  skipIconSize: number;
  sideIconSize: number;
  controlsGap: number;
  waveWidth: number;
  waveHeight: number;
}

const EXPANDED_PRESETS: Record<DynamicIslandExpandedSize, ExpandedMetrics> = {
  small: {
    width: 286,
    height: 112,
    radius: 24,
    paddingX: 12,
    paddingY: 10,
    artSize: 34,
    artRadius: 9,
    titleSize: 12,
    artistSize: 10.5,
    timeSize: 9.5,
    scrubberHeight: 4,
    playIconSize: 18,
    skipIconSize: 15,
    sideIconSize: 14,
    controlsGap: 18,
    waveWidth: 22,
    waveHeight: 13,
  },
  compact: {
    width: 318,
    height: 126,
    radius: 26,
    paddingX: 14,
    paddingY: 11,
    artSize: 38,
    artRadius: 10,
    titleSize: 12.5,
    artistSize: 11,
    timeSize: 10,
    scrubberHeight: 5,
    playIconSize: 20,
    skipIconSize: 16,
    sideIconSize: 15,
    controlsGap: 22,
    waveWidth: 24,
    waveHeight: 14,
  },
  medium: {
    width: 350,
    height: 142,
    radius: 28,
    paddingX: 15,
    paddingY: 12,
    artSize: 42,
    artRadius: 11,
    titleSize: 13.5,
    artistSize: 11.5,
    timeSize: 10.5,
    scrubberHeight: 5.5,
    playIconSize: 22,
    skipIconSize: 17.5,
    sideIconSize: 15.5,
    controlsGap: 24,
    waveWidth: 26,
    waveHeight: 15,
  },
  large: {
    width: 388,
    height: 158,
    radius: 30,
    paddingX: 16,
    paddingY: 14,
    artSize: 46,
    artRadius: 12,
    titleSize: 14,
    artistSize: 12.5,
    timeSize: 11,
    scrubberHeight: 6,
    playIconSize: 24,
    skipIconSize: 19,
    sideIconSize: 16,
    controlsGap: 28,
    waveWidth: 28,
    waveHeight: 16,
  },
};

const DEFAULT_PALETTE: IslandPalette = {
  accent: '#e2e8f0',
  accentMuted: 'rgba(226, 232, 240, 0.35)',
  accentSubtle: 'rgba(226, 232, 240, 0.14)',
  accentIdle: 'rgba(226, 232, 240, 0.48)',
  glowStrong: 'rgba(148, 163, 184, 0.30)',
  glowMid: 'rgba(148, 163, 184, 0.12)',
  borderTint: 'rgba(255, 255, 255, 0.14)',
};

function formatTime(seconds: number): string {
  if (isNaN(seconds) || !Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function formatArtistNames(artists?: { name: string }[]): string {
  if (!artists || artists.length === 0) return '';
  return artists.map((a) => a.name).filter(Boolean).join(', ');
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

// Extract tasteful, non-neon artwork-reactive ambient palette for Dynamic Island
async function extractArtworkPalette(imageUrl: string | undefined): Promise<IslandPalette> {
  if (!imageUrl) return DEFAULT_PALETTE;

  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(DEFAULT_PALETTE);
            return;
          }

          canvas.width = 32;
          canvas.height = 32;
          ctx.drawImage(img, 0, 0, 32, 32);

          const imageData = ctx.getImageData(0, 0, 32, 32).data;
          let bestR = 226,
            bestG = 232,
            bestB = 240;
          let maxScore = -1;

          for (let i = 0; i < imageData.length; i += 4) {
            const r = imageData[i];
            const g = imageData[i + 1];
            const b = imageData[i + 2];
            const a = imageData[i + 3];

            if (a < 128) continue;

            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const lum = (max + min) / 2;
            const delta = max - min;

            if (lum < 28 || lum > 225) continue;
            if (delta < 18) continue;

            const sat = delta / (1 - Math.abs((2 * lum) / 255 - 1));
            const score = sat * (1 - Math.abs(lum - 128) / 135);

            if (score > maxScore) {
              maxScore = score;
              bestR = r;
              bestG = g;
              bestB = b;
            }
          }

          if (maxScore > 0) {
            const hsl = rgbToHsl(bestR, bestG, bestB);
            const tunedSat = Math.max(42, Math.min(72, hsl.s));
            const tunedLight = Math.max(52, Math.min(64, hsl.l));
            const ambientLight = Math.max(40, Math.min(54, hsl.l));

            resolve({
              accent: `hsl(${hsl.h}, ${tunedSat}%, ${tunedLight}%)`,
              accentMuted: `hsla(${hsl.h}, ${tunedSat}%, ${tunedLight}%, 0.42)`,
              accentSubtle: `hsla(${hsl.h}, ${tunedSat}%, ${tunedLight}%, 0.16)`,
              accentIdle: `hsla(${hsl.h}, ${tunedSat}%, ${tunedLight}%, 0.56)`,
              glowStrong: `hsla(${hsl.h}, ${tunedSat}%, ${ambientLight}%, 0.44)`,
              glowMid: `hsla(${hsl.h}, ${tunedSat}%, ${ambientLight}%, 0.16)`,
              borderTint: `hsla(${hsl.h}, ${Math.min(55, tunedSat)}%, 72%, 0.22)`,
            });
          } else {
            resolve(DEFAULT_PALETTE);
          }
        } catch {
          resolve(DEFAULT_PALETTE);
        }
      };

      img.onerror = () => resolve(DEFAULT_PALETTE);
      img.src = imageUrl;
    } catch {
      resolve(DEFAULT_PALETTE);
    }
  });
}

interface WaveformIndicatorProps {
  isActivelyPlaying: boolean;
  accentColor: string;
  idleDotColor: string;
  variant: 'compact' | 'expanded';
  widthPx?: number;
  heightPx?: number;
  statusLabel: string;
}

const WaveformIndicator: React.FC<WaveformIndicatorProps> = ({
  isActivelyPlaying,
  accentColor,
  idleDotColor,
  variant,
  widthPx,
  heightPx,
  statusLabel,
}) => {
  const barClasses =
    variant === 'compact'
      ? ['island-anim-1', 'island-anim-2', 'island-anim-3', 'island-anim-4']
      : ['island-anim-1', 'island-anim-2', 'island-anim-3', 'island-anim-4', 'island-anim-5'];

  const w = widthPx ?? (variant === 'compact' ? 20 : 24);
  const h = heightPx ?? (variant === 'compact' ? 14 : 14);

  return (
    <div
      className="relative flex items-end justify-end flex-shrink-0"
      style={{ width: `${w}px`, height: `${h}px` }}
      title={statusLabel}
    >
      {/* Active Playing Equalizer Bars */}
      <div
        data-testid={`${variant}-active-waveform`}
        className="flex items-end justify-end space-x-[2.5px] w-full h-full"
        style={{
          opacity: isActivelyPlaying ? 1 : 0,
          transition: 'opacity 180ms ease-out',
        }}
        aria-hidden={!isActivelyPlaying}
      >
        {barClasses.map((animClass, idx) => (
          <span
            key={idx}
            className={`w-[2px] rounded-full ${isActivelyPlaying ? animClass : ''}`}
            style={{
              backgroundColor: accentColor,
              height: isActivelyPlaying ? undefined : '0px',
              transition: 'height 220ms ease-out, background-color 450ms ease',
            }}
          />
        ))}
      </div>

      {/* Idle 4-Dot Indicator */}
      <div
        data-testid={`${variant}-idle-dots`}
        className="absolute inset-0 flex items-center justify-end space-x-[3px] pointer-events-none"
        style={{
          opacity: isActivelyPlaying ? 0 : 1,
          transform: isActivelyPlaying ? 'scale(0.75)' : 'scale(1)',
          transition: isActivelyPlaying
            ? 'opacity 140ms ease-out, transform 140ms ease-out'
            : 'opacity 220ms ease-out 70ms, transform 220ms cubic-bezier(0.16, 1, 0.3, 1) 70ms',
        }}
        aria-hidden={isActivelyPlaying}
      >
        {[0, 1, 2, 3].map((dotIdx) => (
          <span
            key={dotIdx}
            className="w-[3px] h-[3px] rounded-full flex-shrink-0"
            style={{
              backgroundColor: idleDotColor,
              transition: 'background-color 450ms ease',
            }}
          />
        ))}
      </div>
    </div>
  );
};

export const DynamicIslandOverlay: React.FC = () => {
  const [playback, setPlayback] = useState<DynamicIslandPlaybackState>({
    currentTrack: null,
    isPlaying: false,
    isLoading: false,
    currentTime: 0,
    duration: 0,
  });

  const [config, setConfig] = useState<DynamicIslandConfig>({
    compactWidth: 108,
    expandedWidth: 318,
    expandedHeight: 126,
    expandedSize: 'compact',
  });

  const [isExpanded, setIsExpanded] = useState(false);
  const [displayTime, setDisplayTime] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);
  const [scrubTime, setScrubTime] = useState(0);
  const [failedThumbUrl, setFailedThumbUrl] = useState<string | null>(null);
  const [palette, setPalette] = useState<IslandPalette>(DEFAULT_PALETTE);

  const activeDuration = playback.duration || playback.currentTrack?.duration || 0;
  const isSeekingRef = useRef(false);
  const durationRef = useRef(0);

  useEffect(() => {
    isSeekingRef.current = isSeeking;
  }, [isSeeking]);

  useEffect(() => {
    durationRef.current = activeDuration;
  }, [activeDuration]);

  // Enforce strict transparent canvas synchronously and on mount
  useEffect(() => {
    document.documentElement.classList.add('island-window');
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    const root = document.getElementById('root');
    if (root) {
      root.style.background = 'transparent';
    }
  }, []);

  // Subscribe to playback state, config width/size, and authoritative hover updates from main process
  useEffect(() => {
    if (typeof window === 'undefined' || !window.electronAPI) return;

    window.electronAPI.requestDynamicIslandPlayback();
    window.electronAPI.requestDynamicIslandConfig();

    const unsubPlayback = window.electronAPI.onDynamicIslandPlayback((state) => {
      if (!state) return;
      setPlayback(state);
      if (!isSeekingRef.current) {
        setDisplayTime(state.currentTime);
      }
    });

    const unsubConfig = window.electronAPI.onDynamicIslandConfig((newConfig) => {
      if (newConfig && typeof newConfig.compactWidth === 'number') {
        setConfig(newConfig);
      }
    });

    const unsubHover = window.electronAPI.onDynamicIslandHover((hovered) => {
      if (!isSeekingRef.current) {
        setIsExpanded(Boolean(hovered));
      }
    });

    const unsubEdgeReveal = window.electronAPI.onDynamicIslandEdgeReveal?.((revealed) => {
      if (!isSeekingRef.current) {
        setIsExpanded(Boolean(revealed));
      }
    });

    return () => {
      unsubPlayback();
      unsubConfig();
      unsubHover();
      unsubEdgeReveal?.();
    };
  }, []);

  // Extract artwork palette on track change
  useEffect(() => {
    const thumbUrl = playback.currentTrack?.thumbnailUrl;
    if (!thumbUrl) {
      setPalette(DEFAULT_PALETTE);
      return;
    }
    let cancelled = false;
    extractArtworkPalette(thumbUrl).then((extracted) => {
      if (!cancelled) setPalette(extracted);
    });
    return () => {
      cancelled = true;
    };
  }, [playback.currentTrack?.id, playback.currentTrack?.thumbnailUrl]);

  // Smooth 1-second local ticker while playing
  useEffect(() => {
    if (!playback.isPlaying || isSeeking) return;

    const timer = setInterval(() => {
      setDisplayTime((prev) => {
        const total = durationRef.current;
        if (total > 0 && prev >= total) return total;
        return prev + 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [playback.isPlaying, isSeeking]);

  // Playback Control Handlers
  const handleTogglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.electronAPI?.sendDynamicIslandAction({ action: 'togglePlay' });
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.electronAPI?.sendDynamicIslandAction({ action: 'next' });
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.electronAPI?.sendDynamicIslandAction({ action: 'prev' });
  };

  const handleOpenQueue = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.electronAPI?.sendDynamicIslandAction({ action: 'openQueue' });
  };

  const handleRestoreMainWindow = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    window.electronAPI?.sendDynamicIslandAction({ action: 'restoreMainWindow' });
  };

  // Interactive Seekbar Scrubber
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const calculateSeekTime = useCallback((clientX: number) => {
    if (!progressBarRef.current) return 0;
    const rect = progressBarRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const totalDuration = durationRef.current;
    return ratio * totalDuration;
  }, []);

  const handleSeekMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const targetTime = calculateSeekTime(e.clientX);
    setIsSeeking(true);
    setScrubTime(targetTime);
    window.electronAPI?.setDynamicIslandSeeking(true);

    const onMouseMove = (moveEvent: MouseEvent) => {
      const updatedTime = calculateSeekTime(moveEvent.clientX);
      setScrubTime(updatedTime);
    };

    const onMouseUp = (upEvent: MouseEvent) => {
      const finalTime = calculateSeekTime(upEvent.clientX);
      setIsSeeking(false);
      setDisplayTime(finalTime);
      window.electronAPI?.setDynamicIslandSeeking(false);
      window.electronAPI?.sendDynamicIslandAction({
        action: 'seek',
        payload: { time: finalTime },
      });
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const currentTrack = playback.currentTrack;
  const hasTrack = Boolean(currentTrack);
  const trackTitle = currentTrack?.title || 'musicXO';
  const artistName = formatArtistNames(currentTrack?.artists) || (hasTrack ? 'Unknown Artist' : 'Ready to play');
  const activeTime = isSeeking ? scrubTime : displayTime;
  const remainingTime = Math.max(0, activeDuration - activeTime);
  const progressRatio = activeDuration > 0 ? Math.min(1, Math.max(0, activeTime / activeDuration)) : 0;
  const imgError = Boolean(currentTrack?.thumbnailUrl && failedThumbUrl === currentTrack.thumbnailUrl);
  const activePalette = currentTrack?.thumbnailUrl ? palette : DEFAULT_PALETTE;

  const isActivelyPlaying = Boolean(
    currentTrack &&
      playback.isPlaying &&
      !playback.isLoading &&
      !playback.hasError &&
      (playback.playbackStatus === undefined || playback.playbackStatus === 'playing')
  );

  const statusLabel = isActivelyPlaying
    ? 'Playing'
    : playback.playbackStatus === 'buffering' || playback.isLoading
    ? 'Buffering'
    : playback.playbackStatus === 'error' || playback.hasError
    ? 'Playback error'
    : playback.playbackStatus === 'stopped'
    ? 'Stopped'
    : hasTrack
    ? 'Paused'
    : 'Idle';

  const idleDotColor =
    hasTrack && currentTrack?.thumbnailUrl ? activePalette.accentIdle : DEFAULT_PALETTE.accentIdle;

  const showCompactTitle = config.compactWidth >= 250;
  const showCompactArtist = config.compactWidth >= 360;

  const preset = EXPANDED_PRESETS[config.expandedSize ?? 'compact'] || EXPANDED_PRESETS.compact;
  const expandedW = Math.min(config.expandedWidth || preset.width, preset.width);
  const expandedH = Math.min(config.expandedHeight || preset.height, preset.height);

  const capsuleWidth = isExpanded ? expandedW : config.compactWidth;
  const capsuleHeight = isExpanded ? expandedH : 42;
  const capsuleRadius = isExpanded ? preset.radius : 21;

  return (
    <div
      className="w-full h-full flex items-start justify-center select-none overflow-hidden"
      style={{
        background: 'transparent',
        paddingTop: '4px',
        pointerEvents: 'none',
      }}
    >
      {/* Dynamic Island Morphing Capsule Shell */}
      <div
        className="relative flex items-center justify-center cursor-default overflow-hidden"
        style={{
          width: `${capsuleWidth}px`,
          height: `${capsuleHeight}px`,
          borderRadius: `${capsuleRadius}px`,
          backgroundColor: '#060608',
          border: `1px solid ${isExpanded ? activePalette.borderTint : 'rgba(255, 255, 255, 0.13)'}`,
          boxShadow: isExpanded
            ? `0 14px 30px -8px rgba(0, 0, 0, 0.78), 0 6px 22px -6px ${activePalette.glowMid}, inset 0 1px 0 0 rgba(255, 255, 255, 0.16)`
            : `0 8px 18px -6px rgba(0, 0, 0, 0.62), 0 0 12px -6px ${activePalette.glowMid}, inset 0 1px 0 0 rgba(255, 255, 255, 0.14)`,
          transition:
            'width 320ms cubic-bezier(0.22, 1, 0.36, 1), height 320ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 320ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 500ms ease, border-color 500ms ease',
          transform: 'translateZ(0)',
          isolation: 'isolate',
          willChange: 'width, height, border-radius',
          pointerEvents: 'auto',
        }}
      >
        {/* Artwork-Reactive Bottom Ambient Lighting Layer */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(125% 92% at 50% 108%, ${activePalette.glowStrong} 0%, ${activePalette.glowMid} 44%, rgba(6, 6, 8, 0) 78%)`,
            opacity: isExpanded ? 1 : 0.30,
            transition: 'opacity 320ms ease, background 600ms ease',
          }}
        />

        {/* Subtle Top Edge Specular Highlight */}
        <div
          className="absolute top-0 inset-x-0 h-3.5 bg-gradient-to-b from-white/[0.08] to-transparent pointer-events-none"
          style={{ borderRadius: `${capsuleRadius}px ${capsuleRadius}px 0 0` }}
        />

        {/* ========================================================================= */}
        {/* 1. COMPACT CAPSULE CONTENT (~108px unobtrusive state at rest)              */}
        {/* ========================================================================= */}
        <div
          className="absolute inset-0 px-2.5 flex items-center justify-between text-white"
          style={{
            opacity: isExpanded ? 0 : 1,
            transform: isExpanded ? 'scale(0.92)' : 'scale(1)',
            transition: isExpanded
              ? 'opacity 100ms ease-out, transform 170ms ease-out'
              : 'opacity 200ms ease-out 90ms, transform 260ms cubic-bezier(0.22, 1, 0.36, 1) 40ms',
            pointerEvents: isExpanded ? 'none' : 'auto',
          }}
        >
          <div
            onClick={handleRestoreMainWindow}
            className={`flex items-center min-w-0 cursor-pointer ${showCompactTitle ? 'space-x-2.5 flex-1 pr-2' : ''}`}
            title={`${trackTitle} — Click to open musicXO`}
          >
            <div className="w-[26px] h-[26px] rounded-[8px] overflow-hidden bg-neutral-900 border border-white/10 flex-shrink-0 flex items-center justify-center relative shadow-sm">
              {hasTrack && currentTrack?.thumbnailUrl && !imgError ? (
                <img
                  src={currentTrack.thumbnailUrl}
                  alt={trackTitle}
                  onError={() => setFailedThumbUrl(currentTrack.thumbnailUrl || null)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Music className="w-3 h-3 text-neutral-400" />
              )}
            </div>

            {showCompactTitle &&
              (showCompactArtist ? (
                <div className="flex flex-col min-w-0 justify-center">
                  <span
                    data-testid="compact-track-title"
                    className="text-[12px] font-medium text-white/95 truncate tracking-tight leading-[15px]"
                  >
                    {trackTitle}
                  </span>
                  <span
                    data-testid="compact-track-artist"
                    className="text-[10.5px] text-neutral-400 truncate leading-[13px] mt-[1px]"
                  >
                    {artistName}
                  </span>
                </div>
              ) : (
                <span
                  data-testid="compact-track-title"
                  className="text-[12.5px] font-medium text-white/95 truncate tracking-tight leading-snug"
                >
                  {trackTitle}
                </span>
              ))}
          </div>

          <WaveformIndicator
            isActivelyPlaying={isActivelyPlaying}
            accentColor={activePalette.accent}
            idleDotColor={idleDotColor}
            variant="compact"
            statusLabel={statusLabel}
          />
        </div>

        {/* ========================================================================= */}
        {/* 2. EXPANDED HOVER STATE (Proportionally Compact & Preset-Scalable)        */}
        {/* ========================================================================= */}
        <div
          className="absolute inset-0 flex flex-col justify-between text-white"
          style={{
            padding: `${preset.paddingY}px ${preset.paddingX}px`,
            opacity: isExpanded ? 1 : 0,
            transform: isExpanded ? 'scale(1) translateY(0px)' : 'scale(0.95) translateY(-3px)',
            transition: isExpanded
              ? 'opacity 230ms ease-out 65ms, transform 280ms cubic-bezier(0.22, 1, 0.36, 1) 25ms'
              : 'opacity 100ms ease-in, transform 140ms ease-in',
            pointerEvents: isExpanded ? 'auto' : 'none',
          }}
        >
          {/* Top Row: Scaled Artwork + Title & Artist + Right Waveform */}
          <div className="flex items-center justify-between w-full min-w-0">
            <div
              onClick={handleRestoreMainWindow}
              className="flex items-center space-x-2.5 flex-1 min-w-0 cursor-pointer group"
              title="Click to open musicXO"
            >
              <div
                className="overflow-hidden bg-neutral-900 border border-white/10 flex-shrink-0 flex items-center justify-center relative shadow-md"
                style={{
                  width: `${preset.artSize}px`,
                  height: `${preset.artSize}px`,
                  borderRadius: `${preset.artRadius}px`,
                }}
              >
                {hasTrack && currentTrack?.thumbnailUrl && !imgError ? (
                  <img
                    src={currentTrack.thumbnailUrl}
                    alt={trackTitle}
                    onError={() => setFailedThumbUrl(currentTrack.thumbnailUrl || null)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Music className="w-4 h-4 text-neutral-400" />
                )}
              </div>

              <div className="flex-1 min-w-0 pr-1.5">
                <h4
                  className="font-semibold text-white truncate tracking-tight leading-tight"
                  style={{ fontSize: `${preset.titleSize}px` }}
                >
                  {trackTitle}
                </h4>
                <p
                  className="text-white/55 truncate mt-0.5 leading-tight"
                  style={{ fontSize: `${preset.artistSize}px` }}
                >
                  {artistName}
                </p>
              </div>
            </div>

            <WaveformIndicator
              isActivelyPlaying={isActivelyPlaying}
              accentColor={activePalette.accent}
              idleDotColor={idleDotColor}
              variant="expanded"
              widthPx={preset.waveWidth}
              heightPx={preset.waveHeight}
              statusLabel={statusLabel}
            />
          </div>

          {/* Middle Row: Scaled Scrubber Bar + Elapsed & Remaining Time */}
          <div className="flex items-center w-full space-x-2">
            <span
              className="font-mono font-medium text-white/55 tabular-nums w-8 text-right flex-shrink-0"
              style={{ fontSize: `${preset.timeSize}px` }}
            >
              {formatTime(activeTime)}
            </span>

            <div
              ref={progressBarRef}
              onMouseDown={handleSeekMouseDown}
              className="flex-1 h-3.5 flex items-center cursor-pointer select-none group"
              title="Click or drag to seek"
            >
              <div
                className="w-full bg-white/[0.16] rounded-full relative overflow-hidden transition-all"
                style={{ height: `${preset.scrubberHeight}px` }}
              >
                <div
                  className="h-full rounded-full transition-none bg-white/75"
                  style={{ width: `${progressRatio * 100}%` }}
                />
              </div>
            </div>

            <span
              className="font-mono font-medium text-white/55 tabular-nums w-9 text-left flex-shrink-0"
              style={{ fontSize: `${preset.timeSize}px` }}
            >
              {activeDuration > 0 ? `-${formatTime(remainingTime)}` : '0:00'}
            </span>
          </div>

          {/* Bottom Row: Proportionally Scaled Controls */}
          <div className="flex items-center justify-between w-full px-1">
            <button
              onClick={handleOpenQueue}
              className="p-1 rounded-lg text-white/55 hover:text-white hover:bg-white/[0.08] active:scale-90 transition-all"
              title="Open Queue in musicXO"
              aria-label="Open Queue"
            >
              <ListMusic style={{ width: `${preset.sideIconSize}px`, height: `${preset.sideIconSize}px` }} />
            </button>

            <div className="flex items-center" style={{ columnGap: `${preset.controlsGap}px` }}>
              <button
                onClick={handlePrev}
                className="p-1 text-white/85 hover:text-white hover:scale-110 active:scale-90 transition-all"
                title="Previous Track"
                aria-label="Previous Track"
              >
                <SkipBack
                  className="fill-current"
                  style={{ width: `${preset.skipIconSize}px`, height: `${preset.skipIconSize}px` }}
                />
              </button>

              <button
                onClick={handleTogglePlay}
                className="p-1 text-white hover:scale-110 active:scale-90 transition-all"
                title={playback.isPlaying ? 'Pause' : 'Play'}
                aria-label={playback.isPlaying ? 'Pause' : 'Play'}
              >
                {playback.isPlaying ? (
                  <Pause
                    className="fill-white text-white"
                    style={{ width: `${preset.playIconSize}px`, height: `${preset.playIconSize}px` }}
                  />
                ) : (
                  <Play
                    className="fill-white text-white ml-0.5"
                    style={{ width: `${preset.playIconSize}px`, height: `${preset.playIconSize}px` }}
                  />
                )}
              </button>

              <button
                onClick={handleNext}
                className="p-1 text-white/85 hover:text-white hover:scale-110 active:scale-90 transition-all"
                title="Next Track"
                aria-label="Next Track"
              >
                <SkipForward
                  className="fill-current"
                  style={{ width: `${preset.skipIconSize}px`, height: `${preset.skipIconSize}px` }}
                />
              </button>
            </div>

            <button
              onClick={handleRestoreMainWindow}
              className="p-1 rounded-lg text-white/55 hover:text-white hover:bg-white/[0.08] active:scale-90 transition-all"
              title="Open musicXO Window"
              aria-label="Open musicXO Window"
            >
              <Laptop2 style={{ width: `${preset.sideIconSize}px`, height: `${preset.sideIconSize}px` }} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
