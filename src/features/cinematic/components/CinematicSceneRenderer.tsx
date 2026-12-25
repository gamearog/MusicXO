import React, { useEffect, useRef } from 'react';
import { AmbientPalette } from '../../../services/colorExtractor';
import { CinematicSceneId } from '../types';
import { drawBlueNightLandscape } from '../scenes/drawBlueNightLandscape';
import { drawInfiniteKeyboard } from '../scenes/drawInfiniteKeyboard';
import {
  drawAbstractDepth,
  drawAtmosphericHorizon,
  drawCosmicPerspective,
  drawDarkArchitecture,
  drawMidnightMountains,
  drawMonochromeCinema,
} from '../scenes/drawAdditionalScenes';
import {
  SceneDrawFn,
  SceneRenderContext,
  clamp,
  easeInOutCubic,
  lerp,
  rgba,
} from '../scenes/sceneTypes';

export interface CinematicSceneRendererProps {
  sceneId: CinematicSceneId;
  intensity: number;
  isPlaying: boolean;
  palette: AmbientPalette | null;
  wordPulse?: number;
}

const SCENE_DRAWERS: Record<CinematicSceneId, SceneDrawFn> = {
  'blue-night-landscape': drawBlueNightLandscape,
  'infinite-keyboard': drawInfiniteKeyboard,
  'atmospheric-horizon': drawAtmosphericHorizon,
  'midnight-mountains': drawMidnightMountains,
  'abstract-depth': drawAbstractDepth,
  'cosmic-perspective': drawCosmicPerspective,
  'dark-architecture': drawDarkArchitecture,
  'monochrome-cinema': drawMonochromeCinema,
};

const TRANSITION_DURATION_SEC = 0.55;
const REDUCED_MOTION_TRANSITION_SEC = 0.2;

function ensureOffscreenCanvas(
  current: HTMLCanvasElement | null,
  pixelW: number,
  pixelH: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const target = current ?? document.createElement('canvas');
  if (target.width !== pixelW || target.height !== pixelH) {
    target.width = pixelW;
    target.height = pixelH;
  }
  const ctx = target.getContext('2d', { alpha: false });
  if (!ctx) return null;
  return { canvas: target, ctx };
}

function drawSceneSafely(
  drawer: SceneDrawFn,
  ctx: CanvasRenderingContext2D,
  dpr: number,
  rc: Omit<SceneRenderContext, 'ctx'>
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  drawer({ ...rc, ctx });
}

export const CinematicSceneRenderer: React.FC<CinematicSceneRendererProps> = React.memo(
  ({ sceneId, intensity, isPlaying, palette, wordPulse = 0 }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const propsRef = useRef<CinematicSceneRendererProps>({
      sceneId,
      intensity,
      isPlaying,
      palette,
      wordPulse,
    });

    useEffect(() => {
      propsRef.current = { sceneId, intensity, isPlaying, palette, wordPulse };
    }, [sceneId, intensity, isPlaying, palette, wordPulse]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;

      const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
      let prefersReducedMotion = motionMedia.matches;
      const onMotionChange = (e: MediaQueryListEvent) => {
        prefersReducedMotion = e.matches;
      };
      motionMedia.addEventListener?.('change', onMotionChange);

      let width = 1280;
      let height = 720;
      let dpr = 1;
      let pixelW = 1280;
      let pixelH = 720;

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        width = Math.max(320, Math.round(rect.width || window.innerWidth));
        height = Math.max(240, Math.round(rect.height || window.innerHeight));
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const nextPixelW = Math.round(width * dpr);
        const nextPixelH = Math.round(height * dpr);
        if (canvas.width !== nextPixelW || canvas.height !== nextPixelH) {
          canvas.width = nextPixelW;
          canvas.height = nextPixelH;
        }
        pixelW = nextPixelW;
        pixelH = nextPixelH;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };

      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(canvas);

      let activeScene: CinematicSceneId = propsRef.current.sceneId;
      let fromScene: CinematicSceneId | null = null;
      let useSnapshotOutgoing = false;
      let transitionElapsed = 0;
      let isTransitioning = false;

      let bufferCanvas: HTMLCanvasElement | null = null;
      let snapshotCanvas: HTMLCanvasElement | null = null;

      let rafId = 0;
      let simTime = 0;
      let smoothedPulse = clamp(propsRef.current.wordPulse ?? 0, 0, 1);
      let lastTs = performance.now();

      const renderFrame = (now: number) => {
        const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
        lastTs = now;

        const {
          sceneId: requestedScene,
          intensity: rawIntensity,
          isPlaying: playing,
          palette: pal,
          wordPulse: rawPulse = 0,
        } = propsRef.current;

        const clampedIntensity = clamp(rawIntensity, 0.2, 1.6);
        const targetPulse = clamp(rawPulse, 0, 1);
        const pulseSmooth = 1 - Math.exp(-dt * 9);
        smoothedPulse += (targetPulse - smoothedPulse) * pulseSmooth;

        const speedMul = prefersReducedMotion ? 0 : playing ? 1 : 0.38;
        simTime += dt * speedMul;

        // Detect sceneId changes cleanly and trigger 750ms dual-scene cross-dissolve
        if (requestedScene !== activeScene) {
          if (isTransitioning) {
            const snap = ensureOffscreenCanvas(snapshotCanvas, pixelW, pixelH);
            if (snap) {
              snapshotCanvas = snap.canvas;
              snap.ctx.setTransform(1, 0, 0, 1, 0, 0);
              snap.ctx.globalAlpha = 1;
              snap.ctx.globalCompositeOperation = 'source-over';
              snap.ctx.drawImage(canvas, 0, 0);
              useSnapshotOutgoing = true;
              fromScene = null;
            } else {
              fromScene = activeScene;
              useSnapshotOutgoing = false;
            }
          } else {
            fromScene = activeScene;
            useSnapshotOutgoing = false;
          }
          activeScene = requestedScene;
          transitionElapsed = 0;
          isTransitioning = true;
        }

        const sharedCtx: Omit<SceneRenderContext, 'ctx'> = {
          width,
          height,
          time: simTime,
          dt,
          intensity: clampedIntensity,
          isPlaying: playing,
          palette: pal,
          wordPulse: smoothedPulse,
          reducedMotion: prefersReducedMotion,
        };

        const incomingDrawer = SCENE_DRAWERS[activeScene] || drawBlueNightLandscape;

        if (isTransitioning) {
          const duration = prefersReducedMotion
            ? REDUCED_MOTION_TRANSITION_SEC
            : TRANSITION_DURATION_SEC;
          transitionElapsed += dt;
          const rawT = clamp(transitionElapsed / duration, 0, 1);
          const easedT = easeInOutCubic(rawT);

          // 1. Render outgoing layer with subtle pull-back scale
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#020612';
          ctx.fillRect(0, 0, width, height);

          const outScale = prefersReducedMotion ? 1 : lerp(1, 0.986, easedT);
          if (useSnapshotOutgoing && snapshotCanvas) {
            ctx.save();
            ctx.translate(width * 0.5, height * 0.5);
            ctx.scale(outScale, outScale);
            ctx.translate(-width * 0.5, -height * 0.5);
            ctx.drawImage(snapshotCanvas, 0, 0, width, height);
            ctx.restore();
          } else if (fromScene) {
            const outDrawer = SCENE_DRAWERS[fromScene] || drawBlueNightLandscape;
            if (outScale !== 1) {
              const outOffscreen = ensureOffscreenCanvas(snapshotCanvas, pixelW, pixelH);
              if (outOffscreen) {
                snapshotCanvas = outOffscreen.canvas;
                drawSceneSafely(outDrawer, outOffscreen.ctx, dpr, sharedCtx);
                ctx.save();
                ctx.translate(width * 0.5, height * 0.5);
                ctx.scale(outScale, outScale);
                ctx.translate(-width * 0.5, -height * 0.5);
                ctx.drawImage(snapshotCanvas, 0, 0, width, height);
                ctx.restore();
              } else {
                drawSceneSafely(outDrawer, ctx, dpr, sharedCtx);
              }
            } else {
              drawSceneSafely(outDrawer, ctx, dpr, sharedCtx);
            }
          }

          // 2. Render incoming scene to offscreen buffer and composite with cross-dissolve + scale
          const inOffscreen = ensureOffscreenCanvas(bufferCanvas, pixelW, pixelH);
          if (inOffscreen) {
            bufferCanvas = inOffscreen.canvas;
            drawSceneSafely(incomingDrawer, inOffscreen.ctx, dpr, sharedCtx);

            const inScale = prefersReducedMotion ? 1 : lerp(1.022, 1, easedT);
            ctx.save();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.globalAlpha = easedT;
            ctx.globalCompositeOperation = 'source-over';
            ctx.translate(width * 0.5, height * 0.5);
            ctx.scale(inScale, inScale);
            ctx.translate(-width * 0.5, -height * 0.5);
            ctx.drawImage(bufferCanvas, 0, 0, width, height);
            ctx.restore();
          } else {
            drawSceneSafely(incomingDrawer, ctx, dpr, sharedCtx);
          }

          // 3. Subtle optical atmospheric bloom bridge across dissolve midpoint
          if (!prefersReducedMotion) {
            const bridge = Math.sin(rawT * Math.PI);
            if (bridge > 0.01) {
              ctx.save();
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              ctx.globalCompositeOperation = 'screen';
              const bloom = ctx.createRadialGradient(
                width * 0.5,
                height * 0.48,
                0,
                width * 0.5,
                height * 0.48,
                Math.max(width, height) * 0.62
              );
              bloom.addColorStop(0, rgba(147, 197, 253, 0.08 * bridge));
              bloom.addColorStop(0.5, rgba(37, 99, 235, 0.04 * bridge));
              bloom.addColorStop(1, 'rgba(3, 11, 28, 0)');
              ctx.fillStyle = bloom;
              ctx.fillRect(0, 0, width, height);
              ctx.restore();
            }
          }

          if (rawT >= 1) {
            isTransitioning = false;
            fromScene = null;
            useSnapshotOutgoing = false;
          }
        } else {
          drawSceneSafely(incomingDrawer, ctx, dpr, sharedCtx);
        }

        // Unifying subtle theater vignette keeping the focal area luminous & clear
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        const vig = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          Math.min(width, height) * 0.42,
          width * 0.5,
          height * 0.5,
          Math.max(width, height) * 0.84
        );
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, 'rgba(1, 4, 12, 0.36)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);

        rafId = requestAnimationFrame(renderFrame);
      };

      rafId = requestAnimationFrame(renderFrame);

      return () => {
        cancelAnimationFrame(rafId);
        ro.disconnect();
        motionMedia.removeEventListener?.('change', onMotionChange);
        if (bufferCanvas) {
          bufferCanvas.width = 0;
          bufferCanvas.height = 0;
          bufferCanvas = null;
        }
        if (snapshotCanvas) {
          snapshotCanvas.width = 0;
          snapshotCanvas.height = 0;
          snapshotCanvas = null;
        }
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />
    );
  }
);
