import React, { useRef, useEffect, useCallback } from 'react';

interface WavyScrubberProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onSeek: (seconds: number) => void;
  getAudioElement?: () => HTMLAudioElement | null;
  className?: string;
  height?: number;
  strokeWidth?: number;
  color?: string;
  baselineColor?: string;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export const WavyScrubber: React.FC<WavyScrubberProps> = ({
  currentTime,
  duration,
  isPlaying,
  onSeek,
  getAudioElement,
  className = '',
  height = 24,
  strokeWidth = 2.4,
  color = 'var(--accent, #ED5564)',
  baselineColor = 'rgba(255, 255, 255, 0.22)',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const glowPathRef = useRef<SVGPathElement>(null);
  const wavePathRef = useRef<SVGPathElement>(null);
  const baselinePathRef = useRef<SVGLineElement>(null);
  const thumbCircleRef = useRef<SVGCircleElement>(null);

  // Refs for 60fps audio-synchronized motion with zero React re-renders
  const animFrameIdRef = useRef<number | null>(null);
  const phaseRef = useRef<number>(0);
  const currentAmpRef = useRef<number>(isPlaying ? 2.4 : 0);
  const targetAmpRef = useRef<number>(isPlaying ? 2.4 : 0);
  const isDraggingRef = useRef<boolean>(false);
  const dragRatioRef = useRef<number>(0);
  const widthRef = useRef<number>(300);
  const durationRef = useRef<number>(duration);
  const propTimeRef = useRef<number>(currentTime);
  const getAudioRef = useRef(getAudioElement);
  const isPlayingRef = useRef<boolean>(isPlaying);

  durationRef.current = duration;
  propTimeRef.current = currentTime;
  getAudioRef.current = getAudioElement;
  isPlayingRef.current = isPlaying;

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    targetAmpRef.current = isPlaying && !reduced ? 2.4 : 0;
  }, [isPlaying]);

  // Responsive width tracking via ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          widthRef.current = entry.contentRect.width;
        }
      }
    });

    ro.observe(el);
    widthRef.current = el.getBoundingClientRect().width || 300;
    return () => ro.disconnect();
  }, []);

  // 60 FPS RequestAnimationFrame Audio-Locked Trailing Wave & Progress Ball
  useEffect(() => {
    const wavelength = 46;
    const k = (2 * Math.PI) / wavelength;
    const midY = height / 2;
    let lastTs = performance.now();

    const renderFrame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const targetAmp = targetAmpRef.current;
      const lerpRate = 1 - Math.exp(-7.5 * dt);
      currentAmpRef.current += (targetAmp - currentAmpRef.current) * lerpRate;
      const amp = currentAmpRef.current;

      // Advance organic wave phase smoothly based on frame delta while active
      if (amp > 0.02) {
        phaseRef.current -= dt * 2.5;
      }
      const phase = phaseRef.current;

      const totalWidth = widthRef.current || 300;
      const dur = durationRef.current;
      const liveAudio = getAudioRef.current?.();
      const liveSec =
        liveAudio && Number.isFinite(liveAudio.currentTime)
          ? liveAudio.currentTime
          : propTimeRef.current;

      const fallbackRatio = dur > 0 ? Math.min(1, Math.max(0, liveSec / dur)) : 0;
      const activeRatio = isDraggingRef.current ? dragRatioRef.current : fallbackRatio;
      const playedWidth = Math.max(0, Math.min(totalWidth, activeRatio * totalWidth));

      // 1. Organic Tapered Trailing Wave that settles cleanly into the exact ball center (playedWidth, midY)
      let d: string;
      if (playedWidth <= 0.5) {
        d = `M 0 ${midY} L 0 ${midY}`;
      } else if (amp < 0.05 || playedWidth < 10) {
        d = `M 0 ${midY} L ${playedWidth.toFixed(2)} ${midY}`;
      } else {
        const leftFadeDist = Math.min(16, playedWidth * 0.25);
        const rightFadeDist = Math.min(28, playedWidth * 0.48);
        const step = 1.75;
        d = `M 0 ${midY}`;

        for (let x = step; x < playedWidth; x += step) {
          const distFromEnd = playedWidth - x;
          const envLeft = smoothstep(0, leftFadeDist, x);
          const envRight = smoothstep(0, rightFadeDist, distFromEnd);
          const envelope = envLeft * envRight;
          // Organic two-harmonic wave for natural fluid ripple behind the ball
          const harmonic =
            0.78 * Math.sin(k * x + phase) +
            0.22 * Math.sin(k * 1.65 * x + phase * 1.45);
          const y = midY + amp * envelope * harmonic;
          d += ` L ${x.toFixed(1)} ${y.toFixed(2)}`;
        }
        // Always terminate tangentially right at the circular ball center
        d += ` L ${playedWidth.toFixed(2)} ${midY.toFixed(2)}`;
      }

      if (wavePathRef.current) {
        wavePathRef.current.setAttribute('d', d);
      }
      if (glowPathRef.current) {
        glowPathRef.current.setAttribute('d', d);
      }

      // 2. Unplayed track line from ball center to end
      if (baselinePathRef.current) {
        baselinePathRef.current.setAttribute('x1', playedWidth.toFixed(2));
        baselinePathRef.current.setAttribute('y1', midY.toString());
        baselinePathRef.current.setAttribute('x2', totalWidth.toString());
        baselinePathRef.current.setAttribute('y2', midY.toString());
      }

      // 3. Smooth progress ball anchored 1:1 to exact playedWidth along track centerline
      if (thumbCircleRef.current) {
        thumbCircleRef.current.setAttribute('cx', playedWidth.toFixed(2));
        thumbCircleRef.current.setAttribute('cy', midY.toString());
      }

      animFrameIdRef.current = requestAnimationFrame(renderFrame);
    };

    animFrameIdRef.current = requestAnimationFrame(renderFrame);
    return () => {
      if (animFrameIdRef.current !== null) {
        cancelAnimationFrame(animFrameIdRef.current);
      }
    };
  }, [height]);

  // Pointer seeking & dragging
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();

      const el = containerRef.current;
      if (!el) return;

      el.setPointerCapture(e.pointerId);
      isDraggingRef.current = true;

      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      dragRatioRef.current = ratio;

      if (duration > 0) {
        onSeek(ratio * duration);
      }
    },
    [duration, onSeek]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingRef.current) return;
      const el = containerRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      dragRatioRef.current = ratio;

      if (duration > 0) {
        onSeek(ratio * duration);
      }
    },
    [duration, onSeek]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const el = containerRef.current;
    if (el) {
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {}
    }
    isDraggingRef.current = false;
  }, []);

  // Keyboard accessibility
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (duration <= 0) return;
      let newTime = currentTime;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        newTime = Math.min(duration, currentTime + 5);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        newTime = Math.max(0, currentTime - 5);
      } else if (e.key === 'PageUp') {
        newTime = Math.min(duration, currentTime + 15);
      } else if (e.key === 'PageDown') {
        newTime = Math.max(0, currentTime - 15);
      } else if (e.key === 'Home') {
        newTime = 0;
      } else if (e.key === 'End') {
        newTime = duration;
      } else {
        return;
      }
      e.preventDefault();
      onSeek(newTime);
    },
    [currentTime, duration, onSeek]
  );

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label="Seek track"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(currentTime)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`relative w-full cursor-pointer select-none group touch-none focus:outline-none ${className}`}
      style={{ height: `${height}px` }}
    >
      <svg
        className="w-full h-full pointer-events-none overflow-visible"
        style={{ height: `${height}px` }}
      >
        <defs>
          <filter id="thumb-shadow" x="-60%" y="-60%" width="220%" height="220%">
            <feDropShadow dx="0" dy="1" stdDeviation="2.2" floodColor="#000000" floodOpacity="0.65" />
          </filter>
        </defs>

        {/* 1. Unplayed smooth baseline */}
        <line
          ref={baselinePathRef}
          x1="0"
          y1={height / 2}
          x2="100%"
          y2={height / 2}
          stroke={baselineColor}
          strokeWidth={Math.max(1.8, strokeWidth - 0.5)}
          strokeLinecap="round"
          className="transition-[stroke-width] duration-200 group-hover:stroke-[2.8px]"
        />

        {/* 2. Subtle ambient halo behind the trailing wave */}
        <path
          ref={glowPathRef}
          d={`M 0 ${height / 2} L 0 ${height / 2}`}
          fill="none"
          stroke={color}
          strokeOpacity="0.28"
          strokeWidth={strokeWidth + 2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* 3. Played organic fluid trailing wave */}
        <path
          ref={wavePathRef}
          d={`M 0 ${height / 2} L 0 ${height / 2}`}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="transition-[stroke-width] duration-200 group-hover:stroke-[3.2px]"
        />

        {/* 4. Crisp circular progress ball */}
        <circle
          ref={thumbCircleRef}
          cx="0"
          cy={height / 2}
          r="5"
          fill="#FFFFFF"
          filter="url(#thumb-shadow)"
          className="transition-[r] duration-150 group-hover:r-[6.5]"
        />
      </svg>
    </div>
  );
};
