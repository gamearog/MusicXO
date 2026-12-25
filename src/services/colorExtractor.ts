/**
 * Dynamic theme accent & atmospheric palette extractor.
 * Samples pixels from the current song's album art and updates CSS variables:
 * --accent, --accent-rgb, --accent-glow, --theme-accent, --theme-accent-rgb,
 * --theme-accent-container, --theme-accent-container-dark, --theme-accent-text,
 * --theme-bg, --theme-glow, --miniplayer-bg.
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

function rgbToHsl(r: number, g: number, b: number): HSL {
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

function hslToRgb(h: number, s: number, l: number): RGB {
  h /= 360;
  s /= 100;
  l /= 100;

  let r: number, g: number, b: number;

  if (s === 0) {
    r = g = b = l; // achromatic
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }

  return {
    r: Math.round(r * 255),
    g: Math.round(g * 255),
    b: Math.round(b * 255)
  };
}

export async function extractAndApplyTheme(imageUrl: string | undefined): Promise<RGB | null> {
  if (!imageUrl) return null;

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = (e) => reject(e);
      img.src = imageUrl;
    });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    canvas.width = 32;
    canvas.height = 32;
    ctx.drawImage(img, 0, 0, 32, 32);

    const imageData = ctx.getImageData(0, 0, 32, 32).data;
    let bestR = 229;
    let bestG = 220;
    let bestB = 207;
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

      // Ignore pure blacks and washed-out whites
      if (lum < 25 || lum > 230) continue;
      if (delta < 20) continue;

      const sat = delta / (1 - Math.abs((2 * lum) / 255 - 1));
      const score = sat * (1 - Math.abs(lum - 130) / 140);

      if (score > maxScore) {
        maxScore = score;
        bestR = r;
        bestG = g;
        bestB = b;
      }
    }

    const hsl = rgbToHsl(bestR, bestG, bestB);

    // Warm cream / pastel container (prominent circular play button)
    const containerLight = hslToRgb(hsl.h, Math.min(hsl.s, 24), 86);

    // Muted dark container (active sidebar navigation pill)
    const containerDark = hslToRgb(hsl.h, Math.min(hsl.s, 22), 24);

    // Ambient dark background tint
    const bgDark = hslToRgb(hsl.h, Math.min(hsl.s, 16), 6);

    // Mini-player background tint
    const miniPlayerBg = hslToRgb(hsl.h, Math.min(hsl.s, 18), 10);

    const root = document.documentElement;
    root.style.setProperty('--accent', `rgb(${bestR}, ${bestG}, ${bestB})`);
    root.style.setProperty('--accent-rgb', `${bestR}, ${bestG}, ${bestB}`);
    root.style.setProperty('--accent-glow', `rgba(${bestR}, ${bestG}, ${bestB}, 0.35)`);

    root.style.setProperty('--theme-accent', `rgb(${bestR}, ${bestG}, ${bestB})`);
    root.style.setProperty('--theme-accent-rgb', `${bestR}, ${bestG}, ${bestB}`);
    root.style.setProperty('--theme-accent-container', `rgb(${containerLight.r}, ${containerLight.g}, ${containerLight.b})`);
    root.style.setProperty('--theme-accent-container-dark', `rgb(${containerDark.r}, ${containerDark.g}, ${containerDark.b})`);
    root.style.setProperty('--theme-accent-text', '#181513');
    root.style.setProperty('--theme-bg', `rgb(${bgDark.r}, ${bgDark.g}, ${bgDark.b})`);
    root.style.setProperty('--theme-glow', `rgba(${bestR}, ${bestG}, ${bestB}, 0.12)`);
    root.style.setProperty('--miniplayer-bg', `rgba(${miniPlayerBg.r}, ${miniPlayerBg.g}, ${miniPlayerBg.b}, 0.88)`);

    return { r: bestR, g: bestG, b: bestB };
  } catch (err) {
    console.warn('Could not extract theme color from artwork:', err);
    return null;
  }
}

export interface AmbientPalette {
  primary: RGB;
  secondary: RGB;
  tertiary: RGB;
}

export async function extractAmbientPalette(imageUrl: string | undefined): Promise<AmbientPalette> {
  const fallback: AmbientPalette = {
    primary: { r: 237, g: 85, b: 100 },
    secondary: { r: 168, g: 85, b: 247 },
    tertiary: { r: 59, g: 130, b: 246 }
  };
  if (!imageUrl) return fallback;

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = (e) => reject(e);
      img.src = imageUrl;
    });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return fallback;

    canvas.width = 32;
    canvas.height = 32;
    ctx.drawImage(img, 0, 0, 32, 32);

    const imageData = ctx.getImageData(0, 0, 32, 32).data;
    const candidates: { r: number; g: number; b: number; score: number; hsl: HSL }[] = [];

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

      // Filter out pure black and blown-out whites
      if (lum < 20 || lum > 235) continue;
      if (delta < 18) continue;

      const sat = delta / (1 - Math.abs((2 * lum) / 255 - 1));
      const score = sat * (1 - Math.abs(lum - 130) / 140);
      const hsl = rgbToHsl(r, g, b);
      candidates.push({ r, g, b, score, hsl });
    }

    if (candidates.length === 0) return fallback;

    // Sort by vibrance score descending
    candidates.sort((a, b) => b.score - a.score);
    const primary = candidates[0];

    // Find distinct secondary color with at least 35 degrees hue distance
    let secondary = candidates.find(c => {
      const diff = Math.abs(c.hsl.h - primary.hsl.h);
      return Math.min(diff, 360 - diff) > 35;
    });

    // If artwork is monochromatic, compute harmonious analogous/triadic tone
    if (!secondary) {
      const secHsl = {
        h: (primary.hsl.h + 40) % 360,
        s: Math.min(primary.hsl.s, 65),
        l: Math.max(30, Math.min(65, primary.hsl.l))
      };
      const secRgb = hslToRgb(secHsl.h, secHsl.s, secHsl.l);
      secondary = { r: secRgb.r, g: secRgb.g, b: secRgb.b, score: 0, hsl: secHsl };
    }

    // Tertiary atmospheric tone
    const tertHsl = {
      h: (primary.hsl.h + 180) % 360,
      s: Math.min(primary.hsl.s, 50),
      l: Math.max(25, Math.min(55, primary.hsl.l))
    };
    const tertRgb = hslToRgb(tertHsl.h, tertHsl.s, tertHsl.l);

    return {
      primary: { r: primary.r, g: primary.g, b: primary.b },
      secondary: { r: secondary.r, g: secondary.g, b: secondary.b },
      tertiary: { r: tertRgb.r, g: tertRgb.g, b: tertRgb.b }
    };
  } catch (err) {
    console.warn('Could not extract ambient palette from artwork:', err);
    return fallback;
  }
}

export interface FounderSpecialPalette {
  dominant: string;
  secondary: string;
  softLight: string;
  backgroundLinear: string;
  panelLinear: string;
  panelGradient: string;
  panelBorder: string;
}

const founderSpecialPaletteCache = new Map<string, FounderSpecialPalette>();

export const DEFAULT_FOUNDER_PALETTE: FounderSpecialPalette = {
  dominant: 'rgb(22, 27, 32)',
  secondary: 'rgb(34, 42, 49)',
  softLight: 'rgb(82, 94, 104)',
  backgroundLinear: 'linear-gradient(135deg, rgb(18, 23, 28) 0%, rgb(30, 38, 45) 35%, rgb(52, 63, 72) 50%, rgb(30, 38, 45) 65%, rgb(18, 23, 28) 100%)',
  panelLinear: 'linear-gradient(180deg, rgba(52, 63, 72, 0.25) 0%, rgba(26, 33, 39, 0.75) 45%, rgba(14, 17, 20, 0.96) 100%)',
  panelGradient: 'linear-gradient(180deg, rgba(52, 63, 72, 0.25) 0%, rgba(26, 33, 39, 0.75) 45%, rgba(14, 17, 20, 0.96) 100%)',
  panelBorder: 'rgba(255, 255, 255, 0.08)',
};

export async function extractFounderSpecialPalette(imageUrl: string | undefined): Promise<FounderSpecialPalette> {
  if (!imageUrl) return DEFAULT_FOUNDER_PALETTE;
  if (founderSpecialPaletteCache.has(imageUrl)) {
    return founderSpecialPaletteCache.get(imageUrl)!;
  }

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = (e) => reject(e);
      img.src = imageUrl;
    });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return DEFAULT_FOUNDER_PALETTE;

    canvas.width = 40;
    canvas.height = 40;
    ctx.drawImage(img, 0, 0, 40, 40);

    const imageData = ctx.getImageData(0, 0, 40, 40).data;
    const bucketMap = new Map<number, { r: number; g: number; b: number; count: number; satSum: number; lumSum: number }>();

    for (let i = 0; i < imageData.length; i += 4) {
      const r = imageData[i];
      const g = imageData[i + 1];
      const b = imageData[i + 2];
      const a = imageData[i + 3];

      if (a < 140) continue;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const lum = (max + min) / 2;
      const delta = max - min;

      // Filter out pure black and blown-out whites (avoids text / borders / pure white/black letterboxes)
      if (lum < 24 || lum > 230) continue;
      // Filter out low saturation grey noise
      if (delta < 14) continue;

      const hsl = rgbToHsl(r, g, b);

      // Quantize hue into 12 buckets (30 degrees each)
      const bucket = Math.floor(hsl.h / 30);
      const existing = bucketMap.get(bucket) || { r: 0, g: 0, b: 0, count: 0, satSum: 0, lumSum: 0 };
      existing.r += r;
      existing.g += g;
      existing.b += b;
      existing.count += 1;
      existing.satSum += hsl.s;
      existing.lumSum += hsl.l;
      bucketMap.set(bucket, existing);
    }

    if (bucketMap.size === 0) {
      founderSpecialPaletteCache.set(imageUrl, DEFAULT_FOUNDER_PALETTE);
      return DEFAULT_FOUNDER_PALETTE;
    }

    // Find bucket with highest prominence score (count * average saturation)
    let bestBucket = -1;
    let highestScore = -1;
    for (const [bucket, data] of bucketMap.entries()) {
      const avgSat = data.satSum / data.count;
      const avgLum = data.lumSum / data.count;
      // Penalize skin-tone noise if it's very faint or low contrast
      const hue = bucket * 30 + 15;
      const isSkinHue = hue >= 15 && hue <= 45;
      const skinPenalty = (isSkinHue && avgSat < 45) ? 0.6 : 1.0;

      const score = data.count * (avgSat * 0.7 + 30) * (1 - Math.abs(avgLum - 50) / 70) * skinPenalty;
      if (score > highestScore) {
        highestScore = score;
        bestBucket = bucket;
      }
    }

    const dominantData = bucketMap.get(bestBucket)!;
    const avgR = Math.round(dominantData.r / dominantData.count);
    const avgG = Math.round(dominantData.g / dominantData.count);
    const avgB = Math.round(dominantData.b / dominantData.count);
    const baseHsl = rgbToHsl(avgR, avgG, avgB);

    // Muted, restrained saturation: strictly avoiding RGB gaming/neon
    // Darker matte edge:
    const edgeHue = baseHsl.h;
    const edgeSat = Math.min(Math.max(baseHsl.s * 0.45, 14), 28); // 14% - 28% saturation
    const edgeLum = Math.min(Math.max(baseHsl.l * 0.35, 11), 19); // deep, grounded matte edge 11% - 19%
    const edgeRgb = hslToRgb(edgeHue, edgeSat, edgeLum);

    // Mid tone:
    const midSat = Math.min(Math.max(baseHsl.s * 0.4, 16), 30);
    const midLum = Math.min(Math.max(edgeLum + 8, 20), 28);
    const midRgb = hslToRgb(edgeHue, midSat, midLum);

    // Subtle off-white / cream blend (darker matte highlight, NOT glowing bloom)
    const softSat = Math.min(baseHsl.s * 0.18, 14);
    const softLum = Math.min(Math.max(midLum + 18, 38), 50);
    const softRgb = hslToRgb(edgeHue, softSat, softLum);

    const backgroundLinear = `linear-gradient(135deg, rgb(${edgeRgb.r}, ${edgeRgb.g}, ${edgeRgb.b}) 0%, rgb(${midRgb.r}, ${midRgb.g}, ${midRgb.b}) 35%, rgb(${softRgb.r}, ${softRgb.g}, ${softRgb.b}) 50%, rgb(${midRgb.r}, ${midRgb.g}, ${midRgb.b}) 65%, rgb(${edgeRgb.r}, ${edgeRgb.g}, ${edgeRgb.b}) 100%)`;

    const panelLinear = `linear-gradient(180deg, rgba(${softRgb.r}, ${softRgb.g}, ${softRgb.b}, 0.22) 0%, rgba(${midRgb.r}, ${midRgb.g}, ${midRgb.b}, 0.72) 45%, rgba(13, 15, 18, 0.96) 100%)`;

    const palette: FounderSpecialPalette = {
      dominant: `rgb(${edgeRgb.r}, ${edgeRgb.g}, ${edgeRgb.b})`,
      secondary: `rgb(${midRgb.r}, ${midRgb.g}, ${midRgb.b})`,
      softLight: `rgb(${softRgb.r}, ${softRgb.g}, ${softRgb.b})`,
      backgroundLinear,
      panelLinear,
      panelGradient: panelLinear,
      panelBorder: `rgba(${softRgb.r}, ${softRgb.g}, ${softRgb.b}, 0.12)`,
    };

    founderSpecialPaletteCache.set(imageUrl, palette);
    return palette;
  } catch (err) {
    console.warn('Could not extract Founder Special palette:', err);
    founderSpecialPaletteCache.set(imageUrl, DEFAULT_FOUNDER_PALETTE);
    return DEFAULT_FOUNDER_PALETTE;
  }
}

