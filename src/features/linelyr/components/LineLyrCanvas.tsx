import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { LyricLine, LyricsStatus, LyricsSyncMode } from '../../../types/music';
import { buildLineLyrSceneSnapshot } from '../composition/constellationEngine';
import {
  loadLineLyrSettings,
  subscribeLineLyrSettings,
} from '../storage/linelyrSettings';
import { buildLineLyrTimeline, findActiveTokenIndex } from '../timing/timingAdapter';
import type {
  LineLyrSceneSnapshot,
  LineLyrSettings,
  LineLyrVariant,
} from '../types';
import { LineLyrEdgeLayer } from './LineLyrEdgeLayer';
import { LineLyrVertexLayer } from './LineLyrVertexLayer';
import { LineLyrWordLayer } from './LineLyrWordLayer';
import '../linelyr.css';

export interface LineLyrCanvasProps {
  lyrics: LyricLine[];
  plainLyrics?: string;
  syncMode: LyricsSyncMode;
  lyricsStatus?: LyricsStatus;
  trackId?: string;
  trackTitle?: string;
  trackArtist?: string;
  isPlaying: boolean;
  variant: LineLyrVariant;
  getAudioElement: () => HTMLAudioElement | null;
  onSeek?: (timeSec: number) => void;
  onActiveLineChange?: (lineIndex: number) => void;
  className?: string;
}

const DEFAULT_STAGE_SIZE: Record<LineLyrVariant, { width: number; height: number }> = {
  panel: { width: 520, height: 520 },
  flowing: { width: 920, height: 620 },
  cinematic: { width: 1200, height: 700 },
};

const SEEK_SNAP_THRESHOLD_SEC = 0.35;
const SUBFRAME_LEAD_CAP_SEC = 0.065;

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function createEmptySnapshot(
  syncMode: LyricsSyncMode,
  hasTimestamps: boolean,
  currentTime = 0
): LineLyrSceneSnapshot {
  return {
    syncMode,
    hasTimestamps,
    currentTime,
    clusterId: -1,
    activeNodeId: null,
    activeLineIndex: -1,
    nodes: [],
    edges: [],
  };
}

export function LineLyrCanvas({
  lyrics,
  plainLyrics,
  syncMode,
  lyricsStatus = 'ready',
  trackId,
  trackTitle,
  trackArtist,
  isPlaying,
  variant,
  getAudioElement,
  onSeek,
  onActiveLineChange,
  className = '',
}: LineLyrCanvasProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [settings, setSettings] = useState<LineLyrSettings>(() =>
    loadLineLyrSettings()
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(
    () => readReducedMotion()
  );
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(
    () => DEFAULT_STAGE_SIZE[variant]
  );

  const tokens = useMemo(() => {
    void trackId;
    return buildLineLyrTimeline(lyrics, syncMode);
  }, [lyrics, syncMode, trackId]);

  const hasSyncedTokens =
    (syncMode === 'word' || syncMode === 'line') && tokens.length > 0;

  const [snapshot, setSnapshot] = useState<LineLyrSceneSnapshot>(() =>
    hasSyncedTokens
      ? buildLineLyrSceneSnapshot({
          tokens,
          syncMode,
          currentTime: 0,
          variant,
          stageWidth: DEFAULT_STAGE_SIZE[variant].width,
          stageHeight: DEFAULT_STAGE_SIZE[variant].height,
          settings: loadLineLyrSettings(),
          prefersReducedMotion: readReducedMotion(),
          isPaused: !isPlaying,
        })
      : createEmptySnapshot(syncMode, false, 0)
  );

  const onActiveLineChangeRef = useRef(onActiveLineChange);
  const getAudioElementRef = useRef(getAudioElement);

  useLayoutEffect(() => {
    onActiveLineChangeRef.current = onActiveLineChange;
    getAudioElementRef.current = getAudioElement;
  });

  const lastAudioSampleRef = useRef<number>(0);
  const anchorAudioTimeRef = useRef<number>(0);
  const anchorPerfTimeRef = useRef<number>(0);
  const lastNotifiedLineRef = useRef<number>(-1);
  const prevTrackIdRef = useRef<string | undefined>(trackId);
  const trackResetGuardRef = useRef<{
    staleSrc: string;
    staleTime: number;
    pending: boolean;
  }>({
    staleSrc: '',
    staleTime: 0,
    pending: false,
  });

  // Subscribe to LineLyr user settings changes
  useEffect(() => {
    return subscribeLineLyrSettings((nextSettings) => {
      setSettings(nextSettings);
    });
  }, []);

  // Observe prefers-reduced-motion accessibility signal
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setPrefersReducedMotion(mq.matches);
    handleChange();

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  // Observe stage container dimensions cleanly
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width >= 40 && rect.height >= 40) {
        setStageSize((prev) =>
          Math.abs(prev.width - rect.width) < 1 &&
          Math.abs(prev.height - rect.height) < 1
            ? prev
            : { width: Math.round(rect.width), height: Math.round(rect.height) }
        );
      }
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [variant]);

  const sampleEffectiveAudioTime = useCallback(
    (audio: HTMLAudioElement | null, now: number, forceSnap: boolean): number => {
      if (!audio) {
        return trackResetGuardRef.current.pending ? 0 : lastAudioSampleRef.current;
      }

      const raw = Number.isFinite(audio.currentTime)
        ? Math.max(0, audio.currentTime)
        : 0;
      const currentSrc = audio.currentSrc || audio.src || '';

      // Prevent 1-frame flash of previous track's timestamp while new src loads
      const guard = trackResetGuardRef.current;
      if (guard.pending) {
        const srcChanged = currentSrc !== guard.staleSrc;
        const timeResetOrMoved =
          raw < 0.25 || Math.abs(raw - guard.staleTime) > 0.25;
        if (srcChanged || timeResetOrMoved || forceSnap) {
          guard.pending = false;
        } else {
          return 0;
        }
      }

      const jumpDelta = Math.abs(raw - lastAudioSampleRef.current);
      const isActivelyPlaying =
        isPlaying && !audio.paused && !audio.seeking && audio.readyState >= 2;

      if (forceSnap || jumpDelta > SEEK_SNAP_THRESHOLD_SEC || !isActivelyPlaying) {
        lastAudioSampleRef.current = raw;
        anchorAudioTimeRef.current = raw;
        anchorPerfTimeRef.current = now;
        return raw;
      }

      if (Math.abs(raw - lastAudioSampleRef.current) > 0.0005) {
        lastAudioSampleRef.current = raw;
        anchorAudioTimeRef.current = raw;
        anchorPerfTimeRef.current = now;
      }

      const rate =
        Number.isFinite(audio.playbackRate) && audio.playbackRate > 0
          ? audio.playbackRate
          : 1;
      const elapsedSec =
        Math.max(0, (now - anchorPerfTimeRef.current) / 1000) * rate;
      return Math.min(
        anchorAudioTimeRef.current + elapsedSec,
        anchorAudioTimeRef.current + SUBFRAME_LEAD_CAP_SEC
      );
    },
    [isPlaying]
  );

  const computeAndCommit = useCallback(
    (timeSec: number) => {
      if (!hasSyncedTokens) {
        if (lastNotifiedLineRef.current !== -1) {
          lastNotifiedLineRef.current = -1;
          onActiveLineChangeRef.current?.(-1);
        }
        setSnapshot((prev) =>
          prev.nodes.length === 0 &&
          prev.edges.length === 0 &&
          prev.syncMode === syncMode
            ? prev
            : createEmptySnapshot(syncMode, false, timeSec)
        );
        return;
      }

      const next = buildLineLyrSceneSnapshot({
        tokens,
        syncMode,
        currentTime: timeSec,
        variant,
        stageWidth: stageSize.width,
        stageHeight: stageSize.height,
        settings,
        prefersReducedMotion,
        isPaused: !isPlaying,
      });

      let resolvedLine = next.activeLineIndex;
      if (resolvedLine < 0 && tokens.length > 0 && timeSec > 0) {
        const fallbackIdx = findActiveTokenIndex(tokens, timeSec);
        if (fallbackIdx >= 0 && tokens[fallbackIdx]) {
          resolvedLine = tokens[fallbackIdx].lineIndex;
        }
      }

      if (resolvedLine !== lastNotifiedLineRef.current) {
        lastNotifiedLineRef.current = resolvedLine;
        onActiveLineChangeRef.current?.(resolvedLine);
      }

      setSnapshot(next);
    },
    [
      hasSyncedTokens,
      isPlaying,
      prefersReducedMotion,
      settings,
      stageSize.height,
      stageSize.width,
      syncMode,
      tokens,
      variant,
    ]
  );

  // Immediately reset active state on track change before paint
  useLayoutEffect(() => {
    if (prevTrackIdRef.current !== trackId) {
      const audio = getAudioElementRef.current();
      const staleSrc = audio ? audio.currentSrc || audio.src || '' : '';
      const staleTime = lastAudioSampleRef.current;

      trackResetGuardRef.current = {
        staleSrc,
        staleTime,
        pending: Boolean(audio && staleTime > 0.2),
      };
      prevTrackIdRef.current = trackId;
      lastAudioSampleRef.current = 0;
      anchorAudioTimeRef.current = 0;
      anchorPerfTimeRef.current = performance.now();
      lastNotifiedLineRef.current = -1;
    }

    const now = performance.now();
    const audio = getAudioElementRef.current();
    const initialTime = sampleEffectiveAudioTime(audio, now, true);
    computeAndCommit(initialTime);
  }, [trackId, computeAndCommit, sampleEffectiveAudioTime]);

  // Observe real HTMLAudioElement + run 60fps requestAnimationFrame loop while playing
  useEffect(() => {
    let rafId = 0;
    let boundAudio: HTMLAudioElement | null = null;
    let disposed = false;

    const handleSnapEvent = () => {
      if (disposed) return;
      trackResetGuardRef.current.pending = false;
      const now = performance.now();
      const t = sampleEffectiveAudioTime(boundAudio, now, true);
      computeAndCommit(t);
    };

    const handleTimeEvent = () => {
      if (disposed) return;
      const now = performance.now();
      const t = sampleEffectiveAudioTime(boundAudio, now, false);
      computeAndCommit(t);
    };

    const bindAudioListeners = (nextAudio: HTMLAudioElement | null) => {
      if (boundAudio === nextAudio) return;

      if (boundAudio) {
        boundAudio.removeEventListener('timeupdate', handleTimeEvent);
        boundAudio.removeEventListener('seeking', handleSnapEvent);
        boundAudio.removeEventListener('seeked', handleSnapEvent);
        boundAudio.removeEventListener('playing', handleSnapEvent);
        boundAudio.removeEventListener('pause', handleSnapEvent);
        boundAudio.removeEventListener('ratechange', handleTimeEvent);
        boundAudio.removeEventListener('loadedmetadata', handleSnapEvent);
        boundAudio.removeEventListener('emptied', handleSnapEvent);
      }

      boundAudio = nextAudio;
      if (boundAudio) {
        boundAudio.addEventListener('timeupdate', handleTimeEvent);
        boundAudio.addEventListener('seeking', handleSnapEvent);
        boundAudio.addEventListener('seeked', handleSnapEvent);
        boundAudio.addEventListener('playing', handleSnapEvent);
        boundAudio.addEventListener('pause', handleSnapEvent);
        boundAudio.addEventListener('ratechange', handleTimeEvent);
        boundAudio.addEventListener('loadedmetadata', handleSnapEvent);
        boundAudio.addEventListener('emptied', handleSnapEvent);
      }
    };

    bindAudioListeners(getAudioElementRef.current());

    const tick = (now: number) => {
      if (disposed) return;

      const latestAudio = getAudioElementRef.current();
      if (latestAudio !== boundAudio) {
        bindAudioListeners(latestAudio);
      }

      const effectiveTime = sampleEffectiveAudioTime(boundAudio, now, false);
      computeAndCommit(effectiveTime);

      if (isPlaying && hasSyncedTokens) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    if (isPlaying && hasSyncedTokens) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      bindAudioListeners(null);
    };
  }, [hasSyncedTokens, isPlaying, computeAndCommit, sampleEffectiveAudioTime]);

  const plainLines = useMemo(() => {
    const raw =
      plainLyrics && plainLyrics.trim().length > 0
        ? plainLyrics
        : lyrics.map((line) => line.text).join('\n');
    if (!raw.trim()) return [];
    return raw.split(/\r?\n/);
  }, [lyrics, plainLyrics]);

  const renderContent = () => {
    if (lyricsStatus === 'loading' && !hasSyncedTokens) {
      return (
        <div className="linelyr-fallback">
          <div className="linelyr-fallback-card">
            <div
              className="linelyr-instrumental-reticle"
              data-breathing={!prefersReducedMotion ? 'true' : 'false'}
            >
              <span className="linelyr-instrumental-core" />
            </div>
            <p className="linelyr-fallback-subtitle">Connecting lyrics…</p>
          </div>
        </div>
      );
    }

    if (syncMode === 'plain' || (!hasSyncedTokens && plainLines.length > 0)) {
      return (
        <div className="linelyr-plain-container">
          <div className="linelyr-plain-header">
            <span className="linelyr-fallback-badge">
              Plain lyrics · Live sync unavailable
            </span>
          </div>
          <div className="linelyr-plain-scroll">
            {plainLines.map((line, index) => {
              const trimmed = line.trim();
              if (!trimmed) {
                return (
                  <div
                    key={`plain-gap-${index}`}
                    className="linelyr-plain-line--spacer"
                  />
                );
              }
              return (
                <p key={`plain-${index}`} className="linelyr-plain-line">
                  {trimmed}
                </p>
              );
            })}
          </div>
        </div>
      );
    }

    if (!hasSyncedTokens || lyricsStatus === 'error' || lyricsStatus === 'unavailable') {
      const heading =
        lyricsStatus === 'error'
          ? 'Lyrics could not be loaded'
          : 'No synced lyrics available';
      const meta = [trackTitle, trackArtist].filter(Boolean).join(' — ');

      return (
        <div className="linelyr-fallback">
          <div className="linelyr-fallback-card">
            <svg
              width="68"
              height="26"
              viewBox="0 0 68 26"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M8 18 L34 7 L60 15"
                stroke="rgba(226, 232, 240, 0.28)"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="8" cy="18" r="2.2" fill="rgba(248, 250, 252, 0.45)" />
              <circle cx="34" cy="7" r="2.6" fill="rgba(248, 250, 252, 0.7)" />
              <circle cx="60" cy="15" r="2.2" fill="rgba(248, 250, 252, 0.45)" />
            </svg>
            <p className="linelyr-fallback-title">{heading}</p>
            {meta ? (
              <p className="linelyr-fallback-subtitle">{meta}</p>
            ) : null}
          </div>
        </div>
      );
    }

    const isInstrumentalGap = snapshot.nodes.length === 0;
    const maxWordWidthPx = Math.round(
      Math.max(110, stageSize.width * (variant === 'panel' ? 0.68 : 0.52))
    );

    return (
      <>
        <LineLyrEdgeLayer
          edges={snapshot.edges}
          lineOpacity={settings.lineOpacity}
        />
        <LineLyrVertexLayer nodes={snapshot.nodes} />
        <LineLyrWordLayer
          nodes={snapshot.nodes}
          onSeek={onSeek}
          prefersReducedMotion={prefersReducedMotion}
          maxWordWidthPx={maxWordWidthPx}
        />
        {isInstrumentalGap ? (
          <div className="linelyr-instrumental" aria-hidden="true">
            <div
              className="linelyr-instrumental-reticle"
              data-breathing={
                isPlaying && !prefersReducedMotion ? 'true' : 'false'
              }
            >
              <span className="linelyr-instrumental-core" />
            </div>
            <span className="linelyr-instrumental-label">Instrumental</span>
          </div>
        ) : null}
      </>
    );
  };

  return (
    <div
      ref={stageRef}
      data-testid="linelyr-stage"
      data-cluster-id={hasSyncedTokens ? snapshot.clusterId : -1}
      data-sync-mode={syncMode}
      data-node-count={hasSyncedTokens ? snapshot.nodes.length : 0}
      data-edge-count={hasSyncedTokens ? snapshot.edges.length : 0}
      data-variant={variant}
      data-playing={isPlaying ? 'true' : 'false'}
      className={`linelyr-stage ${className}`.trim()}
    >
      {renderContent()}
    </div>
  );
}
