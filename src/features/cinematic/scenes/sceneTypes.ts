import { AmbientPalette } from '../../../services/colorExtractor';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface SceneRenderContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  time: number;
  dt: number;
  intensity: number;
  isPlaying: boolean;
  palette: AmbientPalette | null;
  wordPulse: number;
  reducedMotion: boolean;
}

export type SceneDrawFn = (rc: SceneRenderContext) => void;

export interface StarPoint {
  x: number;
  y: number;
  r: number;
  alpha: number;
  speed: number;
  phase: number;
  tint: number; // 0 = crisp white, 1 = ice blue
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

export function easeInOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function seededNoise(seed: number): number {
  const v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

export function valueNoise1D(x: number, seed = 1): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = seededNoise(i + seed * 131.7);
  const b = seededNoise(i + 1 + seed * 131.7);
  return lerp(a, b, u);
}

export function fbm1D(x: number, octaves = 4, seed = 1): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    value += amp * valueNoise1D(x * freq, seed + o * 19.3);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return norm > 0 ? value / norm : 0;
}

export function rgba(r: number, g: number, b: number, a: number): string {
  return `rgba(${Math.round(clamp(r, 0, 255))}, ${Math.round(clamp(g, 0, 255))}, ${Math.round(
    clamp(b, 0, 255)
  )}, ${clamp(a, 0, 1).toFixed(3)})`;
}

export function mixRgb(
  base: RgbColor,
  tint: RgbColor | null | undefined,
  weight: number
): RgbColor {
  if (!tint || weight <= 0) return base;
  const w = clamp(weight, 0, 1);
  return {
    r: Math.round(lerp(base.r, tint.r, w)),
    g: Math.round(lerp(base.g, tint.g, w)),
    b: Math.round(lerp(base.b, tint.b, w)),
  };
}

export function createStarField(count: number, seedOffset = 1): StarPoint[] {
  const stars: StarPoint[] = [];
  for (let i = 0; i < count; i++) {
    const s = i + seedOffset * 97;
    stars.push({
      x: seededNoise(s * 1.13),
      y: seededNoise(s * 2.71 + 11.4),
      r: 0.45 + Math.pow(seededNoise(s * 4.37 + 3.1), 1.8) * 1.3,
      alpha: 0.18 + seededNoise(s * 5.91 + 7.2) * 0.56,
      speed: 0.45 + (i % 7) * 0.14,
      phase: seededNoise(s * 8.19) * Math.PI * 2,
      tint: seededNoise(s * 3.17),
    });
  }
  return stars;
}

export function drawTwinklingStars(
  ctx: CanvasRenderingContext2D,
  stars: readonly StarPoint[],
  width: number,
  height: number,
  maxYRatio: number,
  time: number,
  offsetX = 0,
  alphaScale = 1,
  reducedMotion = false
): void {
  const maxY = height * maxYRatio;
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const py = s.y * maxY;
    // Fade smoothly as stars approach the brighter valley / horizon haze
    const horizonFade = Math.pow(clamp(1 - s.y * 0.92, 0.06, 1), 1.35);
    const twinkle = reducedMotion
      ? 0.85
      : 0.64 + 0.36 * Math.sin(time * s.speed + s.phase);
    const a = s.alpha * horizonFade * twinkle * alphaScale;
    if (a < 0.015) continue;

    const px = (((s.x + offsetX) % 1) + 1) % 1 * width;
    const isIce = s.tint > 0.58;
    ctx.fillStyle = isIce ? rgba(198, 226, 255, a) : rgba(240, 246, 255, a);
    ctx.beginPath();
    ctx.arc(px, py, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;
const grainPatternCache = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();

/**
 * Generates and caches a 128x128 monochrome silver-halide grain tile once per session
 * so film-grain overlays execute without per-frame pixel buffer allocation.
 */
export function getFilmGrainCanvas(): HTMLCanvasElement | null {
  if (cachedGrainCanvas) return cachedGrainCanvas;
  if (typeof document === 'undefined') return null;

  const size = 128;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const img = octx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = seededNoise(i * 0.713 + 19.4);
    const shade = Math.round(n * 255);
    const idx = i * 4;
    data[idx] = shade;
    data[idx + 1] = shade;
    data[idx + 2] = shade;
    data[idx + 3] = Math.round(Math.abs(n - 0.5) * 2 * 96);
  }
  octx.putImageData(img, 0, 0);
  cachedGrainCanvas = off;
  return cachedGrainCanvas;
}

export function getFilmGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const existing = grainPatternCache.get(ctx);
  if (existing) return existing;
  const canvas = getFilmGrainCanvas();
  if (!canvas) return null;
  const pattern = ctx.createPattern(canvas, 'repeat');
  if (pattern) {
    grainPatternCache.set(ctx, pattern);
  }
  return pattern;
}
