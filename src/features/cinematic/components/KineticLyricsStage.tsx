import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Music2 } from 'lucide-react';
import { usePlayer } from '../../../context/PlayerContext';
import { useActiveLyricIndex } from '../../../hooks/useActiveLyricIndex';
import { formatArtistNames } from '../../../utils/artist';
import { resolveSpatialComposition } from '../composition/spatialLayouts';
import { SpatialWordNode, WordDepthRole } from '../composition/compositionTypes';
import {
  CinematicAnimationId,
  CinematicLyricsPosition,
  CinematicSettings,
  CinematicTextSize,
  CinematicTextWeight,
} from '../types';
import { CinematicContrastProfile } from '../utils/contrastManager';

export interface KineticLyricsStageProps {
  settings: CinematicSettings;
  contrast: CinematicContrastProfile;
  onWordChange?: () => void;
}

interface SmoothedWobbleState {
  ampX: number;
  ampY: number;
  ampRot: number;
  scale: number;
}

const HERO_WORD_SIZE_CLASSES: Record<CinematicTextSize, string> = {
  compact: 'text-[clamp(2.4rem,5.2vw,4.4rem)]',
  balanced: 'text-[clamp(3rem,6.6vw,5.6rem)]',
  large: 'text-[clamp(3.6rem,8.2vw,7rem)]',
  hero: 'text-[clamp(4.4rem,10vw,8.5rem)]',
};

const PHRASE_SIZE_CLASSES: Record<
  CinematicTextSize,
  { heroLine: string; secondary: string; plain: string }
> = {
  compact: {
    heroLine: 'text-[clamp(1.9rem,3.8vw,3.2rem)] leading-[1.12]',
    secondary: 'text-[clamp(1.12rem,1.95vw,1.6rem)] leading-[1.24]',
    plain: 'text-[clamp(1.2rem,2.1vw,1.75rem)] leading-[1.42]',
  },
  balanced: {
    heroLine: 'text-[clamp(2.35rem,4.8vw,4.1rem)] leading-[1.1]',
    secondary: 'text-[clamp(1.3rem,2.25vw,1.9rem)] leading-[1.24]',
    plain: 'text-[clamp(1.35rem,2.4vw,2rem)] leading-[1.4]',
  },
  large: {
    heroLine: 'text-[clamp(2.8rem,5.8vw,4.95rem)] leading-[1.08]',
    secondary: 'text-[clamp(1.45rem,2.6vw,2.25rem)] leading-[1.22]',
    plain: 'text-[clamp(1.5rem,2.75vw,2.35rem)] leading-[1.38]',
  },
  hero: {
    heroLine: 'text-[clamp(3.25rem,6.8vw,5.85rem)] leading-[1.05]',
    secondary: 'text-[clamp(1.65rem,3vw,2.6rem)] leading-[1.2]',
    plain: 'text-[clamp(1.7rem,3.1vw,2.65rem)] leading-[1.36]',
  },
};

const WEIGHT_CLASSES: Record<CinematicTextWeight, string> = {
  semibold: 'font-semibold',
  bold: 'font-bold',
  extrabold: 'font-extrabold',
  black: 'font-black',
};

const PRESET_BASE_MOVE_MS: Record<CinematicAnimationId, number> = {
  'cinematic-focus': 500,
  'depth-flow': 560,
  'smooth-rise': 480,
  'focus-transition': 520,
  'scale-fade': 470,
  'directional-flow': 460,
  'kinetic-emphasis': 400,
  'minimal-cinematic': 490,
};

interface NonSyncedLayoutConfig {
  outer: string;
  inner: string;
  textAlign: 'text-left' | 'text-center' | 'text-right';
}

function getNonSyncedLayout(position: CinematicLyricsPosition): NonSyncedLayoutConfig {
  switch (position) {
    case 'upper-center':
      return {
        outer: 'items-start justify-center px-[7vw] pt-[12vh] pb-24',
        inner: 'items-center text-center max-w-[min(86vw,1080px)]',
        textAlign: 'text-center',
      };
    case 'lower-center':
      return {
        outer: 'items-end justify-center px-[7vw] pt-16 pb-[16vh]',
        inner: 'items-center text-center max-w-[min(86vw,1080px)]',
        textAlign: 'text-center',
      };
    case 'left-center':
      return {
        outer: 'items-center justify-start pl-[7vw] md:pl-[10vw] pr-[14vw] pt-12 pb-24',
        inner: 'items-start text-left max-w-[min(76vw,920px)]',
        textAlign: 'text-left',
      };
    case 'right-center':
      return {
        outer: 'items-center justify-end pr-[7vw] md:pr-[10vw] pl-[14vw] pt-12 pb-24',
        inner: 'items-end text-right max-w-[min(76vw,920px)]',
        textAlign: 'text-right',
      };
    case 'center':
    default:
      return {
        outer: 'items-center justify-center px-[7vw] pt-12 pb-24',
        inner: 'items-center text-center max-w-[min(86vw,1080px)]',
        textAlign: 'text-center',
      };
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getRoleAppearance(
  role: WordDepthRole,
  depthTier: SpatialWordNode['depthTier'],
  contrast: CinematicContrastProfile
): { color: string; textShadow: string } {
  if (depthTier === 0 || role === 'foreground') {
    return { color: contrast.foregroundText, textShadow: contrast.foregroundShadow };
  }
  if (depthTier === 1 || role === 'midground-left' || role === 'midground-right') {
    return { color: contrast.midgroundText, textShadow: contrast.midgroundShadow };
  }
  if (depthTier === -1 || role === 'exiting') {
    return { color: contrast.exitingText, textShadow: contrast.exitingShadow };
  }
  return { color: contrast.backgroundText, textShadow: contrast.backgroundShadow };
}

function parseLineIndexFromNodeKey(key: string): number | null {
  const match = /:line:(\d+)$/.exec(key);
  return match ? Number(match[1]) : null;
}

export const KineticLyricsStage: React.FC<KineticLyricsStageProps> = React.memo(
  ({ settings, contrast, onWordChange }) => {
    const {
      currentTrack,
      lyrics,
      plainLyrics,
      lyricsSyncMode,
      lyricsStatus,
      isPlaying,
      seek,
      getAudioElement,
    } = usePlayer();

    const hasSynced =
      lyrics.length > 0 && (lyricsSyncMode === 'word' || lyricsSyncMode === 'line');

    const { activeIndex: activeLineIdx, activeWordIndex: hookWordIdx } = useActiveLyricIndex({
      getAudioElement,
      lyrics,
      trackId: currentTrack?.id,
      enabled: hasSynced,
    });

    const speed = clamp(settings.animationSpeed, 0.6, 1.6);
    const intensity = clamp(settings.animationIntensity, 0.25, 1.5);
    const trackKey = currentTrack?.id ?? 'track';

    const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
      if (typeof window === 'undefined' || !window.matchMedia) return false;
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    });

    useEffect(() => {
      if (typeof window === 'undefined' || !window.matchMedia) return;
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = (e: MediaQueryListEvent) => {
        setPrefersReducedMotion(e.matches);
      };
      media.addEventListener?.('change', onChange);
      return () => {
        media.removeEventListener?.('change', onChange);
      };
    }, []);

    const composition = useMemo(() => {
      if (!hasSynced || activeLineIdx < 0) {
        return {
          archetype: 'bilateral-wings' as const,
          nodes: [] as SpatialWordNode[],
          activeNodeKey: null,
          activeSpanSec: null,
        };
      }
      return resolveSpatialComposition({
        lyrics,
        activeLineIdx,
        activeWordIdx: hookWordIdx,
        syncMode: lyricsSyncMode,
        trackId: trackKey,
        animationId: settings.animationId,
        position: settings.lyricsPosition,
        intensity,
      });
    }, [
      hasSynced,
      activeLineIdx,
      lyrics,
      hookWordIdx,
      lyricsSyncMode,
      trackKey,
      settings.animationId,
      settings.lyricsPosition,
      intensity,
    ]);

    const isLineComposition = useMemo(
      () => composition.nodes.some((n) => parseLineIndexFromNodeKey(n.key) !== null),
      [composition.nodes]
    );

    const activeNode = useMemo(
      () =>
        composition.nodes.find((n) => n.key === composition.activeNodeKey) ??
        composition.nodes.find((n) => n.depthTier === 0) ??
        null,
      [composition.nodes, composition.activeNodeKey]
    );

    // Notify scene backdrop whenever foreground lyric token changes while playing
    useEffect(() => {
      if (!isPlaying || !hasSynced || activeLineIdx < 0 || !composition.activeNodeKey) return;
      onWordChange?.();
    }, [composition.activeNodeKey, isPlaying, hasSynced, activeLineIdx, onWordChange]);

    // DOM node map & wobble specs for single zero-rerender 60fps floating loop
    const nodeDomMapRef = useRef<Map<string, HTMLElement>>(new Map());
    const nodeDataMapRef = useRef<Map<string, SpatialWordNode>>(new Map());
    const smoothedWobbleRef = useRef<Map<string, SmoothedWobbleState>>(new Map());
    const wobbleParamsRef = useRef({
      isPlaying,
      speed,
      prefersReducedMotion,
    });
    const activeWordAuraRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      wobbleParamsRef.current = { isPlaying, speed, prefersReducedMotion };
    }, [isPlaying, speed, prefersReducedMotion]);

    useEffect(() => {
      const nextMap = new Map<string, SpatialWordNode>();
      for (const node of composition.nodes) {
        nextMap.set(node.key, node);
      }
      nodeDataMapRef.current = nextMap;

      // Prune unmounted entries to prevent memory retention across songs
      const smoothed = smoothedWobbleRef.current;
      smoothed.forEach((_, key) => {
        if (!nextMap.has(key)) {
          smoothed.delete(key);
        }
      });
    }, [composition.nodes]);

    const hasSpatialNodes = composition.nodes.length > 0;

    // Single efficient rAF loop updating --wobble-x, --wobble-y, --wobble-rot directly on node DOM refs
    useEffect(() => {
      const domMap = nodeDomMapRef.current;
      if (prefersReducedMotion || !hasSpatialNodes) {
        domMap.forEach((el) => {
          el.style.setProperty('--wobble-x', '0px');
          el.style.setProperty('--wobble-y', '0px');
          el.style.setProperty('--wobble-rot', '0deg');
        });
        return;
      }

      let rafId = 0;
      let simTime = 0;
      let lastTs = performance.now();
      let curRate = wobbleParamsRef.current.isPlaying ? 1.0 : 0.35;
      let curAmpMul = wobbleParamsRef.current.isPlaying ? 1.0 : 0.62;

      const applyFrame = (dt: number) => {
        const { isPlaying: playing, speed: animSpeed, prefersReducedMotion: reduced } =
          wobbleParamsRef.current;
        if (reduced) return;

        const targetRate = playing ? 1.0 : 0.35;
        const targetAmpMul = playing ? 1.0 : 0.62;
        const stateSmooth = 1 - Math.exp(-dt * 4.5);
        curRate += (targetRate - curRate) * stateSmooth;
        curAmpMul += (targetAmpMul - curAmpMul) * stateSmooth;

        simTime += dt * curRate * (0.68 + 0.32 * animSpeed);

        const nodeSmooth = 1 - Math.exp(-dt * 6.5);
        const dataMap = nodeDataMapRef.current;
        const smoothedMap = smoothedWobbleRef.current;

        domMap.forEach((el, key) => {
          const node = dataMap.get(key);
          if (!node) return;

          const safeScale = Math.max(0.22, node.scale);
          let smoothState = smoothedMap.get(key);
          if (!smoothState) {
            smoothState = {
              ampX: node.wobble.ampXpx,
              ampY: node.wobble.ampYpx,
              ampRot: node.wobble.ampRotDeg,
              scale: safeScale,
            };
            smoothedMap.set(key, smoothState);
          } else {
            smoothState.ampX += (node.wobble.ampXpx - smoothState.ampX) * nodeSmooth;
            smoothState.ampY += (node.wobble.ampYpx - smoothState.ampY) * nodeSmooth;
            smoothState.ampRot += (node.wobble.ampRotDeg - smoothState.ampRot) * nodeSmooth;
            smoothState.scale += (safeScale - smoothState.scale) * nodeSmooth;
          }

          const phase = node.wobble.phaseOffset;
          const waveX =
            Math.sin(simTime * node.wobble.freqX * Math.PI * 2 + phase) * 0.78 +
            Math.sin(simTime * node.wobble.freqX * Math.PI * 0.92 + phase * 1.7) * 0.22;
          const waveY =
            Math.cos(simTime * node.wobble.freqY * Math.PI * 2 + phase * 1.3) * 0.8 +
            Math.sin(simTime * node.wobble.freqY * Math.PI * 1.15 + phase * 0.6) * 0.2;
          const waveRot = Math.sin(
            simTime * ((node.wobble.freqX + node.wobble.freqY) * 0.5) * Math.PI * 2 + phase * 0.85
          );

          // Compensate parent scale so screen-space levitation matches depth-tier spec
          const invScale = 1 / Math.max(0.22, smoothState.scale);
          const wx = waveX * smoothState.ampX * curAmpMul * invScale;
          const wy = waveY * smoothState.ampY * curAmpMul * invScale;
          const wr = waveRot * smoothState.ampRot * curAmpMul;

          el.style.setProperty('--wobble-x', `${wx.toFixed(2)}px`);
          el.style.setProperty('--wobble-y', `${wy.toFixed(2)}px`);
          el.style.setProperty('--wobble-rot', `${wr.toFixed(3)}deg`);
        });
      };

      applyFrame(0);

      const tick = (now: number) => {
        const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
        lastTs = now;
        applyFrame(dt);
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
      return () => {
        cancelAnimationFrame(rafId);
      };
    }, [prefersReducedMotion, hasSpatialNodes]);

    // 60fps audio.currentTime spotlight aura pulse (--word-progress 0..1)
    useEffect(() => {
      const audio = getAudioElement();
      const auraEl = activeWordAuraRef.current;
      const spanSec = composition.activeSpanSec;
      if (!audio || !auraEl || !spanSec) {
        auraEl?.style.setProperty('--word-progress', '0');
        return;
      }

      let rafId: number | null = null;

      const updateProgress = () => {
        const span = Math.max(0.08, spanSec.end - spanSec.start);
        const progress = clamp((audio.currentTime - spanSec.start) / span, 0, 1);
        auraEl.style.setProperty('--word-progress', progress.toFixed(4));
      };

      const tick = () => {
        updateProgress();
        if (isPlaying && !audio.paused && !audio.ended) {
          rafId = requestAnimationFrame(tick);
        } else {
          rafId = null;
        }
      };

      updateProgress();
      if (isPlaying && !audio.paused && !audio.ended) {
        rafId = requestAnimationFrame(tick);
      }

      audio.addEventListener('seeked', updateProgress);
      audio.addEventListener('timeupdate', updateProgress);

      return () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        audio.removeEventListener('seeked', updateProgress);
        audio.removeEventListener('timeupdate', updateProgress);
      };
    }, [getAudioElement, isPlaying, composition.activeSpanSec]);

    const nonSyncedLayout = useMemo(
      () => getNonSyncedLayout(settings.lyricsPosition),
      [settings.lyricsPosition]
    );
    const phraseCls = PHRASE_SIZE_CLASSES[settings.textSize];
    const heroWordSizeCls = HERO_WORD_SIZE_CLASSES[settings.textSize];
    const weightCls = WEIGHT_CLASSES[settings.textWeight];

    const baseMoveMs = PRESET_BASE_MOVE_MS[settings.animationId] ?? 500;
    const lineScaleFactor = isLineComposition ? 1.14 : 1.0;
    const intensityTimeFactor = 0.88 + 0.12 * intensity;
    const moveMs = Math.round((baseMoveMs * lineScaleFactor * intensityTimeFactor) / speed);
    const fadeMs = Math.round(moveMs * 0.68);

    const renderNonSyncedOrBreakState = () => {
      if (!currentTrack) {
        return (
          <div className={`flex flex-col space-y-3 ${nonSyncedLayout.inner}`}>
            <div
              className="inline-flex items-center space-x-2 text-xs font-semibold uppercase tracking-[0.24em]"
              style={{ color: contrast.subtleText }}
            >
              <Music2 className="w-4 h-4" />
              <span>Cinematic Stage Ready</span>
            </div>
            <p
              className={`cinematic-kinetic-display ${phraseCls.heroLine} ${weightCls}`}
              style={{ color: contrast.primaryText, textShadow: contrast.textShadow }}
            >
              Play any track to illuminate the stage.
            </p>
            <p
              className="text-sm font-medium tracking-wide"
              style={{ color: contrast.inactiveText }}
            >
              Synchronized typography will emerge automatically.
            </p>
          </div>
        );
      }

      if (lyricsStatus === 'loading') {
        return (
          <div className="flex items-center space-x-3" style={{ color: contrast.upcomingText }}>
            <Loader2 className="w-5 h-5 animate-spin opacity-80" />
            <span className="text-base font-medium tracking-wide">
              Synchronizing kinetic lyrics...
            </span>
          </div>
        );
      }

      if (lyricsSyncMode === 'plain' && plainLyrics) {
        const plainLines = plainLyrics.split('\n');
        return (
          <div className={`flex flex-col space-y-5 w-full max-h-[68vh] ${nonSyncedLayout.inner}`}>
            <div
              className="inline-flex items-center px-3.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.1] backdrop-blur-md text-[10px] font-semibold uppercase tracking-[0.2em]"
              style={{ color: contrast.upcomingText }}
            >
              Unsynchronized Lyrics
            </div>
            <div
              className="cinematic-drawer-scroll w-full overflow-y-auto pr-3 py-6 space-y-4"
              style={{
                maskImage:
                  'linear-gradient(180deg, transparent 0%, #000 10%, #000 86%, transparent 100%)',
                WebkitMaskImage:
                  'linear-gradient(180deg, transparent 0%, #000 10%, #000 86%, transparent 100%)',
              }}
            >
              {plainLines.map((line, idx) => (
                <p
                  key={idx}
                  className={`cinematic-kinetic-display ${phraseCls.plain} ${weightCls} ${nonSyncedLayout.textAlign}`}
                  style={{
                    color: contrast.primaryText,
                    textShadow: contrast.secondaryTextShadow,
                    opacity: line.trim() ? 0.88 : 0.25,
                  }}
                >
                  {line || '\u00A0'}
                </p>
              ))}
            </div>
          </div>
        );
      }

      // Synced track waiting before first lyric or sitting in an instrumental break
      if (hasSynced && (activeLineIdx < 0 || composition.nodes.length === 0)) {
        const firstSung = lyrics.find((l) => !l.isBreak && l.text.trim().length > 0);
        return (
          <div className={`flex flex-col space-y-5 ${nonSyncedLayout.inner}`}>
            <div className="flex items-center space-x-2.5" aria-hidden="true">
              <span
                className="cinematic-breath-dot w-2 h-2 rounded-full"
                style={{ backgroundColor: contrast.primaryText, animationDelay: '0ms' }}
              />
              <span
                className="cinematic-breath-dot w-2 h-2 rounded-full"
                style={{ backgroundColor: contrast.primaryText, animationDelay: '320ms' }}
              />
              <span
                className="cinematic-breath-dot w-2 h-2 rounded-full"
                style={{ backgroundColor: contrast.primaryText, animationDelay: '640ms' }}
              />
            </div>
            <p
              className={`cinematic-kinetic-display ${phraseCls.secondary} ${weightCls}`}
              style={{ color: contrast.upcomingText, textShadow: contrast.secondaryTextShadow }}
            >
              {currentTrack.title}
            </p>
            <p
              className="text-xs font-medium tracking-[0.16em] uppercase"
              style={{ color: contrast.subtleText }}
            >
              {formatArtistNames(currentTrack.artists)}
              {firstSung ? ' · Instrumental' : ''}
            </p>
          </div>
        );
      }

      return (
        <div className={`flex flex-col space-y-3 ${nonSyncedLayout.inner}`}>
          <span
            className="text-[11px] font-semibold uppercase tracking-[0.24em]"
            style={{ color: contrast.subtleText }}
          >
            {lyricsStatus === 'error' ? 'Lyrics Unavailable' : 'Instrumental · Ambient Stage'}
          </span>
          <p
            className={`cinematic-kinetic-display ${phraseCls.heroLine} ${weightCls}`}
            style={{ color: contrast.primaryText, textShadow: contrast.textShadow }}
          >
            {currentTrack.title}
          </p>
          <p
            className="text-sm font-medium tracking-wide"
            style={{ color: contrast.inactiveText }}
          >
            {formatArtistNames(currentTrack.artists)}
          </p>
        </div>
      );
    };

    const showSpatialStage = hasSynced && activeLineIdx >= 0 && composition.nodes.length > 0;

    if (!showSpatialStage) {
      return (
        <div
          className={`relative z-10 w-full h-full flex overflow-hidden pointer-events-auto ${nonSyncedLayout.outer}`}
        >
          <div className={`relative flex flex-col w-full ${nonSyncedLayout.inner}`}>
            {/* Soft borderless radial atmospheric scrim behind stage — zero rectangular edges */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-36 -inset-y-28 -z-10"
              style={{ background: contrast.localScrimGradient }}
            />
            {renderNonSyncedOrBreakState()}
          </div>
        </div>
      );
    }

    const auraXvw = activeNode?.offsetXvw ?? 0;
    const auraYvh = activeNode?.offsetYvh ?? 0;
    const baseFontSizeCls = isLineComposition ? phraseCls.heroLine : heroWordSizeCls;
    const flightTransition = prefersReducedMotion
      ? `opacity ${Math.min(160, fadeMs)}ms ease-out`
      : `transform ${moveMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${fadeMs}ms ease-out, filter ${moveMs}ms ease-out`;

    return (
      <div
        data-testid="kinetic-spatial-stage"
        data-composition-archetype={composition.archetype}
        className="cinematic-spatial-stage relative z-10 w-full h-full overflow-hidden pointer-events-auto"
        style={
          {
            perspective: '1100px',
            transformStyle: 'preserve-3d',
            '--cin-move-ms': `${moveMs}ms`,
            '--cin-fade-ms': `${fadeMs}ms`,
          } as React.CSSProperties
        }
      >
        {/* Oversized feathered radial vignette behind lyrics — fades cleanly to transparent before edges */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[96vw] h-[86vh] -z-10"
          style={{ background: contrast.localScrimGradient }}
        />

        {/* Compositor-safe dynamic focal spotlight following the active foreground node */}
        <div
          ref={activeWordAuraRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 w-[min(74vw,640px)] h-[min(36vh,320px)] cinematic-word-progress-sheen"
          style={{
            zIndex: 32,
            background: `radial-gradient(ellipse 56% 50% at 50% 50%, ${contrast.keyGlowRgba} 0%, transparent 72%)`,
            transform: `translate(-50%, -50%) translate3d(${auraXvw.toFixed(2)}vw, ${auraYvh.toFixed(
              2
            )}vh, 0)`,
            transition: prefersReducedMotion
              ? 'opacity 140ms ease-out'
              : `transform ${moveMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity 80ms linear`,
          }}
        />

        {composition.nodes.map((node) => {
          const { color, textShadow } = getRoleAppearance(node.role, node.depthTier, contrast);
          const lineIndex = parseLineIndexFromNodeKey(node.key);
          const hasSpaces = /\s/.test(node.text);
          const wrapBehaviorCls =
            isLineComposition || hasSpaces
              ? 'max-w-[78vw] whitespace-normal'
              : node.text.length > 16
                ? 'max-w-[82vw] break-words'
                : 'whitespace-nowrap max-w-[86vw]';

          const flightTransform = `translate(-50%, -50%) translate3d(${node.offsetXvw.toFixed(
            2
          )}vw, ${node.offsetYvh.toFixed(2)}vh, ${node.depthZpx.toFixed(1)}px) scale(${node.scale.toFixed(
            3
          )}) rotate(${node.rotateDeg.toFixed(2)}deg)`;

          return (
            <div
              key={node.key}
              className="cinematic-spatial-flight"
              style={{
                zIndex: node.zIndex,
                opacity: node.opacity,
                filter:
                  !prefersReducedMotion && node.blurPx > 0.15
                    ? `blur(${node.blurPx.toFixed(1)}px)`
                    : 'none',
                transform: flightTransform,
                transition: flightTransition,
                pointerEvents: node.clickable ? 'auto' : 'none',
              }}
            >
              <button
                ref={(el) => {
                  const map = nodeDomMapRef.current;
                  if (el) {
                    map.set(node.key, el);
                  } else {
                    map.delete(node.key);
                  }
                }}
                type="button"
                disabled={!node.clickable}
                tabIndex={node.clickable ? 0 : -1}
                aria-hidden={node.role === 'exiting' ? true : undefined}
                aria-label={node.clickable ? `Seek to ${node.text}` : undefined}
                onClick={(e) => {
                  if (!node.clickable) return;
                  e.stopPropagation();
                  seek(node.time);
                }}
                data-testid="kinetic-word-node"
                data-word-role={node.role}
                data-word-depth={node.depthTier}
                data-word-x={node.offsetXvw.toFixed(1)}
                data-word-y={node.offsetYvh.toFixed(1)}
                data-word-scale={node.scale.toFixed(2)}
                {...(lineIndex !== null
                  ? {
                      'data-cinematic-line-index': lineIndex,
                      'data-cinematic-active': node.role === 'foreground' ? 'true' : 'false',
                    }
                  : {})}
                className={`cinematic-spatial-wobble-node cinematic-kinetic-display ${baseFontSizeCls} ${weightCls} leading-[0.98] text-center ${wrapBehaviorCls} ${
                  node.clickable ? 'is-clickable' : ''
                }`}
                style={{
                  color,
                  textShadow,
                }}
              >
                <span className="cinematic-spatial-appear">{node.text}</span>
              </button>
            </div>
          );
        })}
      </div>
    );
  }
);
