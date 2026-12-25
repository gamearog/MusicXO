import { useEffect, RefObject } from 'react';

const SVG_NS = 'http://www.w3.org/2000/svg';
let uid = 0;
let svgDefs: SVGDefsElement | null = null;

export interface LiquidGlassOptions {
  /** Displacement strength (negative = magnifying bulge). Subtle: -60, Default: -112, Dramatic: -180. */
  scale?: number;
  /** Per-channel scale stagger (prism chromatic fringe); 0 disables. */
  chroma?: number;
  /** Neutral interior inset as a fraction of the smaller side. */
  border?: number;
  /** Edge-curvature softness (px) of the displacement map gray inset. */
  mapBlur?: number;
  /** Backdrop blur (px) inside the glass interior. */
  blur?: number;
  /** Backdrop saturation boost. */
  saturate?: number;
  /** Corner radius override (px); defaults to computed borderTopLeftRadius. */
  radius?: number | null;
  /** Frosted blur (px) where SVG refraction is unavailable or oversized. */
  fallbackBlur?: number;
}

export interface LiquidGlassInstance {
  supported: boolean;
  refresh: () => void;
  destroy: () => void;
}

const isChromiumSupported = (() => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua);
  const isFirefox = /Firefox/.test(ua);
  if (isSafari || isFirefox) return false;
  if (typeof CSS === 'undefined' || !CSS.supports('backdrop-filter', 'url(#lg)')) return false;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  }
})();

function ensureDefs(): SVGDefsElement {
  if (svgDefs && svgDefs.isConnected) return svgDefs;
  const svg = document.createElementNS(SVG_NS, 'svg');
  // width/height 0 keeps it renderable (display:none would break feImage)
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.style.pointerEvents = 'none';
  svgDefs = document.createElementNS(SVG_NS, 'defs');
  svg.appendChild(svgDefs);
  document.body.appendChild(svg);
  return svgDefs;
}

function makeMap(w: number, h: number, radius: number, border: number, mapBlur: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const gx = ctx.createLinearGradient(0, 0, w, 0);
  gx.addColorStop(0, 'rgb(0,0,0)');
  gx.addColorStop(1, 'rgb(255,0,0)');
  ctx.fillStyle = gx;
  ctx.fillRect(0, 0, w, h);

  const gy = ctx.createLinearGradient(0, 0, 0, h);
  gy.addColorStop(0, 'rgb(0,0,0)');
  gy.addColorStop(1, 'rgb(0,0,255)');
  ctx.globalCompositeOperation = 'difference';
  ctx.fillStyle = gy;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'source-over';
  const inset = border * Math.min(w, h);
  ctx.filter = `blur(${mapBlur}px)`;
  ctx.fillStyle = 'rgba(128,128,128,0.93)';
  ctx.beginPath();
  ctx.roundRect(
    inset,
    inset,
    Math.max(1, w - inset * 2),
    Math.max(1, h - inset * 2),
    Math.max(radius - inset, 2)
  );
  ctx.fill();
  ctx.filter = 'none';
  return canvas.toDataURL();
}

function buildFilter(id: string, scales: [number, number, number]) {
  const filter = document.createElementNS(SVG_NS, 'filter');
  filter.setAttribute('id', id);
  filter.setAttribute('x', '0');
  filter.setAttribute('y', '0');
  filter.setAttribute('width', '100%');
  filter.setAttribute('height', '100%');
  // Mandatory: filters default to linearRGB, which shifts neutral 128 gray and ghosts the backdrop
  filter.setAttribute('color-interpolation-filters', 'sRGB');

  const feImage = document.createElementNS(SVG_NS, 'feImage');
  feImage.setAttribute('x', '0');
  feImage.setAttribute('y', '0');
  feImage.setAttribute('result', 'map');
  feImage.setAttribute('preserveAspectRatio', 'none');
  filter.appendChild(feImage);

  const keep = [
    '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
    '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
    '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
  ];
  const channels: string[] = [];
  for (let i = 0; i < 3; i++) {
    const disp = document.createElementNS(SVG_NS, 'feDisplacementMap');
    disp.setAttribute('in', 'SourceGraphic');
    disp.setAttribute('in2', 'map');
    disp.setAttribute('scale', String(scales[i]));
    disp.setAttribute('xChannelSelector', 'R');
    disp.setAttribute('yChannelSelector', 'B');
    disp.setAttribute('result', `d${i}`);
    filter.appendChild(disp);

    const cm = document.createElementNS(SVG_NS, 'feColorMatrix');
    cm.setAttribute('in', `d${i}`);
    cm.setAttribute('type', 'matrix');
    cm.setAttribute('values', keep[i]);
    cm.setAttribute('result', `c${i}`);
    filter.appendChild(cm);
    channels.push(`c${i}`);
  }

  const blend1 = document.createElementNS(SVG_NS, 'feBlend');
  blend1.setAttribute('in', channels[0]);
  blend1.setAttribute('in2', channels[1]);
  blend1.setAttribute('mode', 'screen');
  blend1.setAttribute('result', 'c01');
  filter.appendChild(blend1);

  const blend2 = document.createElementNS(SVG_NS, 'feBlend');
  blend2.setAttribute('in', 'c01');
  blend2.setAttribute('in2', channels[2]);
  blend2.setAttribute('mode', 'screen');
  filter.appendChild(blend2);

  ensureDefs().appendChild(filter);
  return { filter, feImage };
}

function resolveRadius(el: HTMLElement, w: number, h: number, override: number | null): number {
  if (override != null) return override;
  const raw = getComputedStyle(el).borderTopLeftRadius || '0px';
  const v = parseFloat(raw) || 0;
  return raw.trim().endsWith('%') ? (v / 100) * Math.min(w, h) : v;
}

/**
 * Apply Apple-style SVG liquid glass rim refraction with automatic
 * frosted fallback for unsupported browsers, oversized surfaces (>800px),
 * or `prefers-reduced-transparency: reduce`.
 */
export function applyLiquidGlass(el: HTMLElement, opts: LiquidGlassOptions = {}): LiquidGlassInstance {
  const o = {
    scale: -72,
    chroma: 5,
    border: 0.12,
    mapBlur: 11,
    blur: 16,
    saturate: 1.75,
    radius: null as number | null,
    fallbackBlur: 24,
    ...opts,
  };

  const prefersReducedTransparency =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-transparency: reduce)').matches;

  if (!isChromiumSupported || prefersReducedTransparency) {
    const frosted = prefersReducedTransparency
      ? 'none'
      : `blur(${o.fallbackBlur}px) saturate(${o.saturate})`;
    el.style.backdropFilter = frosted;
    (el.style as unknown as Record<string, string>).webkitBackdropFilter = frosted;
    el.classList.add('lg-fallback');
    return {
      supported: false,
      refresh: () => {},
      destroy: () => {
        el.style.backdropFilter = '';
        (el.style as unknown as Record<string, string>).webkitBackdropFilter = '';
        el.classList.remove('lg-fallback');
      },
    };
  }

  const id = `lg-filter-${++uid}`;
  const scales: [number, number, number] = [o.scale, o.scale + o.chroma, o.scale + 2 * o.chroma];
  const parts = buildFilter(id, scales);
  let lastW = 0;
  let lastH = 0;

  const refresh = () => {
    const w = Math.round(el.offsetWidth);
    const h = Math.round(el.offsetHeight);
    if (!w || !h) return;

    // Avoid generating oversized SVG displacement maps on surfaces larger than ~800px per side (GPU budget)
    if (w > 800 || h > 800) {
      const frosted = `blur(${o.fallbackBlur}px) saturate(${o.saturate})`;
      el.style.backdropFilter = frosted;
      (el.style as unknown as Record<string, string>).webkitBackdropFilter = frosted;
      lastW = w;
      lastH = h;
      return;
    }

    if (w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;

    const radius = resolveRadius(el, w, h, o.radius);
    const mapUri = makeMap(w, h, radius, o.border, o.mapBlur);
    if (mapUri) {
      parts.feImage.setAttribute('href', mapUri);
      parts.feImage.setAttribute('width', String(w));
      parts.feImage.setAttribute('height', String(h));
      const filterStr = `url(#${id}) blur(${o.blur}px) saturate(${o.saturate})`;
      el.style.backdropFilter = filterStr;
      (el.style as unknown as Record<string, string>).webkitBackdropFilter = filterStr;
    }
  };

  refresh();

  let timer: ReturnType<typeof setTimeout> | null = null;
  const ro = new ResizeObserver(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(refresh, 120);
  });
  ro.observe(el);

  return {
    supported: true,
    refresh,
    destroy: () => {
      ro.disconnect();
      if (timer) clearTimeout(timer);
      parts.filter.remove();
      el.style.backdropFilter = '';
      (el.style as unknown as Record<string, string>).webkitBackdropFilter = '';
    },
  };
}

/**
 * React hook wrapping `applyLiquidGlass` with automatic cleanup and ResizeObserver tracking.
 */
export function useLiquidGlass<T extends HTMLElement>(
  ref: RefObject<T | null>,
  options: LiquidGlassOptions = {},
  enabled = true
): void {
  const {
    scale = -72,
    chroma = 5,
    border = 0.12,
    mapBlur = 11,
    blur = 16,
    saturate = 1.75,
    radius = null,
    fallbackBlur = 24,
  } = options;

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const glass = applyLiquidGlass(el, {
      scale,
      chroma,
      border,
      mapBlur,
      blur,
      saturate,
      radius,
      fallbackBlur,
    });
    return () => {
      glass.destroy();
    };
  }, [ref, enabled, scale, chroma, border, mapBlur, blur, saturate, radius, fallbackBlur]);
}
