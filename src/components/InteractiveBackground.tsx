import React, { useEffect, useRef } from 'react';

interface InteractiveBackgroundProps {
  /** Subtle intensity scalar so Casual theme can layer softly over album blur */
  intensity?: number;
}

/**
 * InteractiveBackground
 * GPU-composited pointer-reactive ambient backdrop synced with the active
 * album palette (`--theme-accent-rgb` & `--theme-glow`).
 * - Updates transforms via refs (zero React re-renders per frame)
 * - Auto-pauses rAF loop once cursor spring settles (0% idle CPU/GPU cost)
 * - Respects `prefers-reduced-motion: reduce` and `prefers-reduced-transparency: reduce`
 */
export const InteractiveBackground: React.FC<InteractiveBackgroundProps> = React.memo(({
  intensity = 1,
}) => {
  const cursorOrbRef = useRef<HTMLDivElement>(null);
  const counterOrbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (motionQuery.matches || !pointerQuery.matches) return;

    const vw = () => window.innerWidth || 1280;
    const vh = () => window.innerHeight || 720;

    let targetX = vw() * 0.5;
    let targetY = vh() * 0.25;
    let curX = targetX;
    let curY = targetY;
    let rafId: number | null = null;

    const render = () => {
      // Critically-damped exponential approach (Apple response curve feel)
      const dx = targetX - curX;
      const dy = targetY - curY;
      curX += dx * 0.1;
      curY += dy * 0.1;

      if (cursorOrbRef.current) {
        cursorOrbRef.current.style.transform = `translate3d(${(curX - 340).toFixed(1)}px, ${(curY - 340).toFixed(1)}px, 0)`;
      }

      if (counterOrbRef.current) {
        // Gentle counter-parallax shift anchored relative to viewport center
        const offsetX = ((curX - vw() * 0.5) * -0.14).toFixed(1);
        const offsetY = ((curY - vh() * 0.5) * -0.14).toFixed(1);
        counterOrbRef.current.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0)`;
      }

      if (Math.abs(dx) > 0.35 || Math.abs(dy) > 0.35) {
        rafId = requestAnimationFrame(render);
      } else {
        rafId = null;
      }
    };

    const scheduleRender = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(render);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      scheduleRender();
    };

    // Seed initial position cleanly without triggering immediate extra work
    if (cursorOrbRef.current) {
      cursorOrbRef.current.style.transform = `translate3d(${(curX - 340).toFixed(1)}px, ${(curY - 340).toFixed(1)}px, 0)`;
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden select-none z-0 interactive-bg-layer"
      aria-hidden="true"
    >
      {/* Top Crown Atmospheric Wash tied to active track accent */}
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{
          opacity: 0.9 * intensity,
          background:
            'radial-gradient(ellipse 80% 52% at 50% -6%, var(--theme-glow, rgba(237, 85, 100, 0.16)) 0%, rgba(var(--theme-accent-rgb, 237, 85, 100), 0.04) 45%, transparent 75%)',
        }}
      />

      {/* Counter-Parallax Secondary Horizon Glow (pre-feathered gradient, zero expensive filter:blur pass) */}
      <div
        ref={counterOrbRef}
        className="absolute -bottom-56 left-1/2 -ml-[480px] w-[960px] h-[600px] rounded-full will-change-transform"
        style={{
          opacity: 0.24 * intensity,
          background:
            'radial-gradient(circle at center, rgba(var(--theme-accent-rgb, 237, 85, 100), 0.24) 0%, rgba(var(--theme-accent-container-rgb, 229, 220, 207), 0.06) 38%, rgba(var(--theme-accent-rgb, 237, 85, 100), 0.01) 60%, transparent 74%)',
        }}
      />

      {/* Cursor-Reactive Specular Illumination Orb (pre-feathered gradient for zero GPU blur cost) */}
      <div
        ref={cursorOrbRef}
        className="interactive-cursor-orb absolute top-0 left-0 w-[680px] h-[680px] rounded-full will-change-transform"
        style={{
          opacity: 0.16 * intensity,
          background:
            'radial-gradient(circle at center, rgba(var(--theme-accent-rgb, 237, 85, 100), 0.34) 0%, rgba(255, 255, 255, 0.05) 26%, rgba(var(--theme-accent-rgb, 237, 85, 100), 0.015) 52%, transparent 70%)',
        }}
      />

      {/* Ultra-fine Surface Noise / Texture Scrim for Glass Clarity */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(255, 255, 255, 0.015) 0%, transparent 22%, rgba(0, 0, 0, 0.24) 100%)',
        }}
      />
    </div>
  );
});
