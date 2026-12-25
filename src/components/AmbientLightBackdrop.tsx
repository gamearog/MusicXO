import React, { useEffect, useRef } from 'react';
import { Track } from '../types/music';
import { extractAmbientPalette, AmbientPalette, RGB } from '../services/colorExtractor';
import { usePlayer } from '../context/PlayerContext';
import { useActiveLyricIndex } from '../hooks/useActiveLyricIndex';

interface AmbientLightBackdropProps {
  isPlaying: boolean;
  track: Track;
  getAudioElement: () => HTMLAudioElement | null;
}

export const AmbientLightBackdrop: React.FC<AmbientLightBackdropProps> = ({
  isPlaying,
  track,
  getAudioElement,
}) => {
  const { settings, lyrics } = usePlayer();
  const { activeIndex: activeLyricIndex } = useActiveLyricIndex({
    getAudioElement,
    lyrics,
    trackId: track.id,
    enabled: settings.ambientLightMode === 'lyrics' && lyrics.length > 0,
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const blob1Ref = useRef<HTMLDivElement>(null);
  const blob2Ref = useRef<HTMLDivElement>(null);
  const blob3Ref = useRef<HTMLDivElement>(null);

  const lastColor1Ref = useRef('');
  const lastColor2Ref = useRef('');
  const lastColor3Ref = useRef('');

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const activeLyricIndexRef = useRef(activeLyricIndex);
  activeLyricIndexRef.current = activeLyricIndex;

  const lastLyricIndexRef = useRef(activeLyricIndex);

  // Audio Analysis Refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  // Animation & Physics Refs (executed via rAF with zero React re-renders)
  const animFrameIdRef = useRef<number | null>(null);
  const energyRef = useRef<number>(0.2);
  const timeRef = useRef<number>(0);
  const prefersReducedMotionRef = useRef<boolean>(false);

  // Color Palette State
  const currentPaletteRef = useRef<AmbientPalette>({
    primary: { r: 237, g: 85, b: 100 },
    secondary: { r: 168, g: 85, b: 247 },
    tertiary: { r: 59, g: 130, b: 246 },
  });

  const targetPaletteRef = useRef<AmbientPalette>({
    primary: { r: 237, g: 85, b: 100 },
    secondary: { r: 168, g: 85, b: 247 },
    tertiary: { r: 59, g: 130, b: 246 },
  });

  // Check reduced-motion preference
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedMotionRef.current = mediaQuery.matches;

    const handler = (e: MediaQueryListEvent) => {
      prefersReducedMotionRef.current = e.matches;
    };
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  // Extract artwork palette on track change
  useEffect(() => {
    let isCurrent = true;
    extractAmbientPalette(track.thumbnailUrl).then((palette) => {
      if (isCurrent) {
        targetPaletteRef.current = palette;
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [track.thumbnailUrl, track.id]);

  // Read-only Audio Tap Setup
  useEffect(() => {
    const audio = getAudioElement();
    if (!audio) return;

    let localCtx: AudioContext | null = null;

    try {
      // Use captureStream to tap audio non-destructively without hijacking native output
      const captureStreamFn = (audio as any).captureStream || (audio as any).mozCaptureStream;
      if (typeof captureStreamFn === 'function') {
        const stream = captureStreamFn.call(audio);
        if (stream) {
          const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioContextClass) {
            localCtx = new AudioContextClass();
            const source = localCtx.createMediaStreamSource(stream);
            const analyser = localCtx.createAnalyser();
            analyser.fftSize = 64; // 32 frequency bins, lightweight & fast
            analyser.smoothingTimeConstant = 0.8;
            source.connect(analyser);

            audioCtxRef.current = localCtx;
            analyserRef.current = analyser;
            sourceNodeRef.current = source;
          }
        }
      }
    } catch (e) {
      console.warn('[AmbientLight] Audio stream analysis unavailable, falling back to harmonic rhythm:', e);
    }

    return () => {
      if (sourceNodeRef.current) {
        try {
          sourceNodeRef.current.disconnect();
        } catch {}
      }
      if (localCtx && localCtx.state !== 'closed') {
        try {
          localCtx.close();
        } catch {}
      }
      audioCtxRef.current = null;
      analyserRef.current = null;
      sourceNodeRef.current = null;
    };
  }, [getAudioElement]);

  // 60 FPS Atmospheric Animation Loop
  useEffect(() => {
    const freqData = new Uint8Array(32);
    let lastTimestamp = performance.now();

    const loop = (timestamp: number) => {
      const delta = Math.min(timestamp - lastTimestamp, 50);
      lastTimestamp = timestamp;
      timeRef.current += delta;
      const t = timeRef.current;
      const activePlaying = isPlayingRef.current;
      const reducedMotion = prefersReducedMotionRef.current;

      // 1. Audio Energy Extraction
      // 1. Audio / Lyric Energy Extraction
      const currentSettings = settingsRef.current;
      const strength = currentSettings.ambientLightStrength ?? 0.6;
      const radiusFactor = currentSettings.ambientLightRadius ?? 1.0;
      const mode = currentSettings.ambientLightMode ?? 'base';

      let rawEnergy = 0;

      if (mode === 'lyrics') {
        const curLyricIdx = activeLyricIndexRef.current;
        if (curLyricIdx !== lastLyricIndexRef.current && curLyricIdx >= 0) {
          lastLyricIndexRef.current = curLyricIdx;
          rawEnergy = 0.48; // Gentle energy surge on new lyric line onset
        }
      }

      const analyser = analyserRef.current;
      if (analyser && activePlaying && mode === 'base') {
        try {
          if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
            audioCtxRef.current.resume().catch(() => {});
          }

          analyser.getByteFrequencyData(freqData);
          // Bass bins [0..3]
          let bassSum = 0;
          for (let i = 0; i < 4; i++) bassSum += freqData[i];
          const bassNorm = bassSum / (4 * 255);

          // Mid/High bins [4..15]
          let midSum = 0;
          for (let i = 4; i < 16; i++) midSum += freqData[i];
          const midNorm = midSum / (12 * 255);

          rawEnergy = bassNorm * 0.72 + midNorm * 0.28;
        } catch {}
      }

      // Target energy smoothing
      let targetEnergy: number;
      if (rawEnergy > 0.04) {
        targetEnergy = rawEnergy;
      } else if (activePlaying) {
        targetEnergy = 0.24 + 0.14 * Math.sin(t * 0.003) + 0.08 * Math.cos(t * 0.0018);
      } else {
        targetEnergy = 0.08;
      }

      const currentEnergy = energyRef.current;
      const attackSpeed = 0.12;
      const releaseSpeed = 0.04;
      const lerpSpeed = targetEnergy > currentEnergy ? attackSpeed : releaseSpeed;
      energyRef.current += (targetEnergy - currentEnergy) * lerpSpeed;
      const energy = energyRef.current;

      // 2. Butter-smooth Color Crossfade Lerp (~750ms transition across track change)
      const cur = currentPaletteRef.current;
      const tar = targetPaletteRef.current;
      const colorLerp = 0.045;

      cur.primary.r += (tar.primary.r - cur.primary.r) * colorLerp;
      cur.primary.g += (tar.primary.g - cur.primary.g) * colorLerp;
      cur.primary.b += (tar.primary.b - cur.primary.b) * colorLerp;

      cur.secondary.r += (tar.secondary.r - cur.secondary.r) * colorLerp;
      cur.secondary.g += (tar.secondary.g - cur.secondary.g) * colorLerp;
      cur.secondary.b += (tar.secondary.b - cur.secondary.b) * colorLerp;

      cur.tertiary.r += (tar.tertiary.r - cur.tertiary.r) * colorLerp;
      cur.tertiary.g += (tar.tertiary.g - cur.tertiary.g) * colorLerp;
      cur.tertiary.b += (tar.tertiary.b - cur.tertiary.b) * colorLerp;

      const pr = Math.round(cur.primary.r);
      const pg = Math.round(cur.primary.g);
      const pb = Math.round(cur.primary.b);

      const sr = Math.round(cur.secondary.r);
      const sg = Math.round(cur.secondary.g);
      const sb = Math.round(cur.secondary.b);

      const tr = Math.round(cur.tertiary.r);
      const tg = Math.round(cur.tertiary.g);
      const tb = Math.round(cur.tertiary.b);

      const strengthFactor = strength / 0.6;

      // 3. Render Blob 1 (Primary Accent Light Field)
      if (blob1Ref.current) {
        const driftX = reducedMotion ? 0 : Math.sin(t * 0.0004) * 26 * radiusFactor;
        const driftY = reducedMotion ? 0 : Math.cos(t * 0.0005) * 20 * radiusFactor;
        const scale = (reducedMotion ? 1.0 : 1.0 + energy * 0.12) * radiusFactor;
        const opacity = Math.min(0.55, Math.max(0.12, (0.20 + energy * 0.24) * strengthFactor));

        blob1Ref.current.style.transform = `translate3d(${driftX.toFixed(1)}px, ${driftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        blob1Ref.current.style.opacity = opacity.toFixed(3);
        const c1 = `${pr},${pg},${pb}`;
        if (c1 !== lastColor1Ref.current) {
          lastColor1Ref.current = c1;
          blob1Ref.current.style.background = `radial-gradient(circle, rgba(${pr}, ${pg}, ${pb}, 0.55) 0%, rgba(${pr}, ${pg}, ${pb}, 0.28) 35%, rgba(${pr}, ${pg}, ${pb}, 0.08) 65%, rgba(${pr}, ${pg}, ${pb}, 0) 90%)`;
        }
      }

      // 4. Render Blob 2 (Secondary Harmonic Field)
      if (blob2Ref.current) {
        const driftX = reducedMotion ? 0 : Math.cos(t * 0.0005) * 32 * radiusFactor;
        const driftY = reducedMotion ? 0 : Math.sin(t * 0.0004) * 24 * radiusFactor;
        const scale = (reducedMotion ? 1.0 : 0.98 + energy * 0.10) * radiusFactor;
        const opacity = Math.min(0.48, Math.max(0.10, (0.16 + energy * 0.20) * strengthFactor));

        blob2Ref.current.style.transform = `translate3d(${driftX.toFixed(1)}px, ${driftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        blob2Ref.current.style.opacity = opacity.toFixed(3);
        const c2 = `${sr},${sg},${sb}`;
        if (c2 !== lastColor2Ref.current) {
          lastColor2Ref.current = c2;
          blob2Ref.current.style.background = `radial-gradient(circle, rgba(${sr}, ${sg}, ${sb}, 0.48) 0%, rgba(${sr}, ${sg}, ${sb}, 0.22) 35%, rgba(${sr}, ${sg}, ${sb}, 0.06) 65%, rgba(${sr}, ${sg}, ${sb}, 0) 90%)`;
        }
      }

      // 5. Render Blob 3 (Tertiary Depth Field)
      if (blob3Ref.current) {
        const driftX = reducedMotion ? 0 : Math.sin(t * 0.00045) * 30 * radiusFactor;
        const driftY = reducedMotion ? 0 : -Math.cos(t * 0.0006) * 26 * radiusFactor;
        const scale = (reducedMotion ? 1.0 : 1.02 + energy * 0.11) * radiusFactor;
        const opacity = Math.min(0.44, Math.max(0.08, (0.14 + energy * 0.16) * strengthFactor));

        blob3Ref.current.style.transform = `translate3d(${driftX.toFixed(1)}px, ${driftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        blob3Ref.current.style.opacity = opacity.toFixed(3);
        const c3 = `${tr},${tg},${tb}`;
        if (c3 !== lastColor3Ref.current) {
          lastColor3Ref.current = c3;
          blob3Ref.current.style.background = `radial-gradient(circle, rgba(${tr}, ${tg}, ${tb}, 0.44) 0%, rgba(${tr}, ${tg}, ${tb}, 0.18) 35%, rgba(${tr}, ${tg}, ${tb}, 0.05) 65%, rgba(${tr}, ${tg}, ${tb}, 0) 90%)`;
        }
      }

      animFrameIdRef.current = requestAnimationFrame(loop);
    };

    animFrameIdRef.current = requestAnimationFrame(loop);

    return () => {
      if (animFrameIdRef.current !== null) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 pointer-events-none overflow-hidden select-none z-0 transition-opacity duration-700 animate-in fade-in"
      aria-hidden="true"
    >
      {/* Primary Atmospheric Light Field (Massive soft glow spanning behind player) */}
      <div
        ref={blob1Ref}
        className="absolute w-[1000px] h-[1000px] md:w-[1450px] md:h-[1450px] rounded-full filter blur-[160px] md:blur-[230px] pointer-events-none will-change-transform"
        style={{
          top: '5%',
          left: '50%',
          marginLeft: '-500px',
        }}
      />

      {/* Secondary Harmonic Light Field (Broad left-flank soft atmosphere) */}
      <div
        ref={blob2Ref}
        className="absolute w-[900px] h-[900px] md:w-[1300px] md:h-[1300px] rounded-full filter blur-[170px] md:blur-[240px] pointer-events-none will-change-transform"
        style={{
          top: '15%',
          left: '10%',
          marginLeft: '-450px',
        }}
      />

      {/* Tertiary Atmospheric Depth Field (Broad right-flank soft atmosphere) */}
      <div
        ref={blob3Ref}
        className="absolute w-[950px] h-[950px] md:w-[1350px] md:h-[1350px] rounded-full filter blur-[180px] md:blur-[250px] pointer-events-none will-change-transform"
        style={{
          top: '18%',
          left: '90%',
          marginLeft: '-475px',
        }}
      />

      {/* READABILITY & CONTRAST SHIELDS */}
      {/* 1. Center radial vignette: preserves punchy artwork contrast while letting ambient room glow bleed outwards */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(circle at 50% 38%, transparent 24%, rgba(8, 8, 8, 0.45) 58%, rgba(8, 8, 8, 0.88) 100%)',
        }}
      />

      {/* 2. Bottom deep black gradient: guarantees title, seekbar, and player controls are 100% legible */}
      <div
        className="absolute inset-x-0 bottom-0 h-[420px] pointer-events-none"
        style={{
          background: 'linear-gradient(to top, rgba(8, 8, 8, 0.96) 0%, rgba(8, 8, 8, 0.78) 45%, rgba(8, 8, 8, 0.35) 75%, transparent 100%)',
        }}
      />

      {/* 3. Top header gradient: ensures top buttons (collapse, lyrics toggle, quality badge) remain distinct */}
      <div
        className="absolute inset-x-0 top-0 h-32 pointer-events-none"
        style={{
          background: 'linear-gradient(to bottom, rgba(8, 8, 8, 0.72) 0%, transparent 100%)',
        }}
      />
    </div>
  );
};
