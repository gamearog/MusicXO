import { AmbientPalette, RGB } from '../../../services/colorExtractor';
import {
  CinematicColorBehavior,
  CinematicLyricsPosition,
  CinematicSceneId,
} from '../types';
import { getScenePreset } from '../presets/scenes';

export interface CinematicContrastProfile {
  primaryText: string;
  upcomingText: string;
  inactiveText: string;
  subtleText: string;
  /** Depth-tier typography colors & crisp optical luminescence (no rectangular backdrops) */
  foregroundText: string;
  midgroundText: string;
  backgroundText: string;
  exitingText: string;
  accentColor: string;
  keyGlowRgba: string;
  textShadow: string;
  secondaryTextShadow: string;
  foregroundShadow: string;
  midgroundShadow: string;
  backgroundShadow: string;
  exitingShadow: string;
  localScrimGradient: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function clampChannel(value: number): number {
  return Math.round(clamp(value, 0, 255));
}

function mixWithWhite(rgb: RGB, whiteWeight: number): string {
  const w = clamp(whiteWeight, 0, 1);
  const r = clampChannel(rgb.r * (1 - w) + 255 * w);
  const g = clampChannel(rgb.g * (1 - w) + 255 * w);
  const b = clampChannel(rgb.b * (1 - w) + 255 * w);
  return `rgb(${r}, ${g}, ${b})`;
}

function parseHexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 96,
      g: parseInt(clean[1] + clean[1], 16) || 165,
      b: parseInt(clean[2] + clean[2], 16) || 250,
    };
  }
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 96,
      g: parseInt(clean.slice(2, 4), 16) || 165,
      b: parseInt(clean.slice(4, 6), 16) || 250,
    };
  }
  return { r: 96, g: 165, b: 250 };
}

function toRgba(rgb: RGB, alpha: number): string {
  return `rgba(${clampChannel(rgb.r)}, ${clampChannel(rgb.g)}, ${clampChannel(rgb.b)}, ${clamp(
    alpha,
    0,
    1
  ).toFixed(3)})`;
}

/**
 * Computes adaptive contrast, feathered atmospheric radial scrim, and multi-layered
 * sapphire/scene drop-glow tokens for kinetic typography without rectangular boxes.
 */
export function computeCinematicContrast(
  sceneId: CinematicSceneId,
  position: CinematicLyricsPosition,
  colorBehavior: CinematicColorBehavior,
  palette: AmbientPalette | null,
  bgIntensity = 1.0
): CinematicContrastProfile {
  const scenePreset = getScenePreset(sceneId);
  const sceneRgb = parseHexToRgb(scenePreset.accentHex);

  const clampedIntensity = clamp(Number.isFinite(bgIntensity) ? bgIntensity : 1.0, 0.2, 1.6);
  const baseLuma = scenePreset.zoneLuminance[position] ?? 0.22;
  const effectiveLuma = clamp(baseLuma * (0.72 + clampedIntensity * 0.28), 0.08, 0.85);

  const isMonochrome = sceneId === 'monochrome-cinema';
  const isSlateArch = sceneId === 'dark-architecture';
  const isHighBeamScene =
    sceneId === 'infinite-keyboard' ||
    sceneId === 'atmospheric-horizon' ||
    sceneId === 'blue-night-landscape';

  // Feathered radial vignette + subtle key bloom; fades cleanly to transparent before box edges
  const scrimAlpha = clamp(
    scenePreset.scrimAlpha + effectiveLuma * (isHighBeamScene ? 0.52 : 0.44),
    0.14,
    0.58
  );

  let primaryText = '#F8FCFF';
  let upcomingText = 'rgba(226, 238, 255, 0.80)';
  let inactiveText = effectiveLuma > 0.24 ? 'rgba(226, 238, 255, 0.56)' : 'rgba(226, 236, 252, 0.44)';
  let subtleText = effectiveLuma > 0.24 ? 'rgba(214, 230, 250, 0.42)' : 'rgba(214, 228, 248, 0.32)';
  let foregroundText = '#FFFFFF';
  let midgroundText = effectiveLuma > 0.24 ? 'rgba(232, 244, 255, 0.94)' : 'rgba(224, 238, 255, 0.90)';
  let backgroundText = effectiveLuma > 0.24 ? 'rgba(208, 230, 252, 0.90)' : 'rgba(198, 220, 248, 0.84)';
  let exitingText = 'rgba(232, 242, 255, 0.86)';
  let accentColor = scenePreset.accentHex;
  let glowRgb: RGB = sceneRgb;
  let glowStrength = 0.34;

  if (colorBehavior === 'crisp-white') {
    primaryText = '#FFFFFF';
    upcomingText = 'rgba(241, 245, 249, 0.82)';
    inactiveText = effectiveLuma > 0.24 ? 'rgba(241, 245, 249, 0.58)' : 'rgba(241, 245, 249, 0.46)';
    subtleText = 'rgba(226, 232, 240, 0.36)';
    foregroundText = '#FFFFFF';
    midgroundText = 'rgba(244, 248, 252, 0.94)';
    backgroundText = 'rgba(226, 234, 245, 0.88)';
    exitingText = 'rgba(248, 250, 252, 0.88)';
    glowRgb = isMonochrome ? { r: 244, g: 244, b: 245 } : sceneRgb;
    glowStrength = isMonochrome ? 0.22 : 0.28;
  } else if (colorBehavior === 'ice-blue') {
    primaryText = '#F0F8FF';
    upcomingText = 'rgba(191, 224, 255, 0.84)';
    inactiveText = effectiveLuma > 0.24 ? 'rgba(186, 230, 253, 0.58)' : 'rgba(186, 230, 253, 0.46)';
    subtleText = 'rgba(147, 197, 253, 0.38)';
    foregroundText = '#F2F9FF';
    midgroundText = 'rgba(216, 238, 255, 0.94)';
    backgroundText = 'rgba(186, 222, 255, 0.88)';
    exitingText = 'rgba(219, 239, 255, 0.86)';
    accentColor = '#7DD3FC';
    glowRgb = { r: 56, g: 189, b: 248 };
    glowStrength = 0.4;
  } else if (colorBehavior === 'album-tinted' && palette) {
    primaryText = mixWithWhite(palette.primary, 0.86);
    upcomingText = mixWithWhite(palette.secondary, 0.74);
    inactiveText = `rgba(${clampChannel(palette.primary.r * 0.4 + 215 * 0.6)}, ${clampChannel(
      palette.primary.g * 0.4 + 220 * 0.6
    )}, ${clampChannel(palette.primary.b * 0.4 + 235 * 0.6)}, 0.48)`;
    subtleText = 'rgba(226, 232, 240, 0.36)';
    foregroundText = mixWithWhite(palette.primary, 0.9);
    midgroundText = mixWithWhite(palette.secondary, 0.8);
    backgroundText = mixWithWhite(palette.tertiary, 0.74);
    exitingText = mixWithWhite(palette.primary, 0.82);
    accentColor = mixWithWhite(palette.primary, 0.45);
    glowRgb = palette.primary;
    glowStrength = 0.36;
  } else {
    // auto-contrast: tailored per active 3D scene while preserving crisp foreground luminescence
    if (isMonochrome) {
      primaryText = '#FAFAFA';
      upcomingText = 'rgba(228, 228, 231, 0.78)';
      inactiveText = 'rgba(212, 212, 216, 0.46)';
      subtleText = 'rgba(212, 212, 216, 0.34)';
      foregroundText = '#FFFFFF';
      midgroundText = 'rgba(244, 244, 245, 0.93)';
      backgroundText = 'rgba(220, 220, 226, 0.86)';
      exitingText = 'rgba(244, 244, 245, 0.84)';
      glowRgb = { r: 228, g: 228, b: 231 };
      glowStrength = 0.24;
    } else if (isSlateArch) {
      primaryText = '#F8FAFC';
      upcomingText = 'rgba(226, 232, 240, 0.80)';
      inactiveText = 'rgba(203, 213, 225, 0.47)';
      subtleText = 'rgba(203, 213, 225, 0.35)';
      foregroundText = '#F8FAFC';
      midgroundText = 'rgba(226, 232, 240, 0.92)';
      backgroundText = 'rgba(203, 213, 225, 0.86)';
      exitingText = 'rgba(226, 232, 240, 0.84)';
      glowRgb = { r: 148, g: 163, b: 184 };
      glowStrength = 0.28;
    } else if (sceneId === 'cosmic-perspective') {
      primaryText = '#F7F9FF';
      upcomingText = 'rgba(224, 231, 255, 0.80)';
      foregroundText = '#F8FAFF';
      midgroundText = 'rgba(224, 232, 255, 0.92)';
      backgroundText = 'rgba(199, 210, 254, 0.86)';
      exitingText = 'rgba(224, 231, 255, 0.85)';
      glowRgb = { r: 129, g: 140, b: 248 };
      glowStrength = 0.36;
    } else if (sceneId === 'infinite-keyboard' || sceneId === 'atmospheric-horizon') {
      primaryText = '#FFFFFF';
      upcomingText = 'rgba(224, 242, 254, 0.84)';
      foregroundText = '#FFFFFF';
      midgroundText = 'rgba(236, 248, 255, 0.96)';
      backgroundText = 'rgba(216, 240, 255, 0.91)';
      exitingText = 'rgba(224, 244, 255, 0.88)';
      glowRgb = sceneRgb;
      glowStrength = 0.38;
    } else if (sceneId === 'blue-night-landscape') {
      primaryText = '#FFFFFF';
      upcomingText = 'rgba(226, 240, 255, 0.84)';
      foregroundText = '#FFFFFF';
      midgroundText = 'rgba(230, 242, 255, 0.95)';
      backgroundText = 'rgba(206, 228, 252, 0.90)';
      exitingText = 'rgba(226, 240, 255, 0.86)';
      glowRgb = sceneRgb;
      glowStrength = 0.38;
    }
  }

  const keyGlowRgba =
    colorBehavior === 'auto-contrast' ? scenePreset.keyGlowRgba : toRgba(glowRgb, glowStrength * 0.82);

  const lumaBoost = isHighBeamScene ? 0.14 : 0;
  const nearShadowAlpha = clamp(0.52 + effectiveLuma * 0.7 + lumaBoost, 0.5, 0.92);
  const midAnchorAlpha = clamp(0.46 + effectiveLuma * 0.65 + lumaBoost, 0.44, 0.86);
  const deepAnchorAlpha = clamp(0.4 + effectiveLuma * 0.6 + lumaBoost * 0.8, 0.38, 0.82);

  const primaryGlow = toRgba(glowRgb, glowStrength);
  const wideGlow = toRgba(glowRgb, glowStrength * 0.46);
  const secondaryGlow = toRgba(glowRgb, glowStrength * 0.52);
  const farGlow = toRgba(glowRgb, glowStrength * 0.32);

  const foregroundShadow = [
    `0 1px 3px rgba(1, 4, 12, ${nearShadowAlpha.toFixed(2)})`,
    `0 4px 14px rgba(1, 5, 16, ${midAnchorAlpha.toFixed(2)})`,
    `0 12px 34px rgba(2, 6, 18, ${deepAnchorAlpha.toFixed(2)})`,
    `0 0 32px ${primaryGlow}`,
    `0 0 76px ${wideGlow}`,
  ].join(', ');

  const midgroundShadow = [
    `0 1px 3px rgba(1, 4, 12, ${(nearShadowAlpha * 0.92).toFixed(2)})`,
    `0 5px 18px rgba(2, 6, 18, ${(midAnchorAlpha * 0.88).toFixed(2)})`,
    `0 0 22px ${secondaryGlow}`,
  ].join(', ');

  const backgroundShadow = [
    `0 1px 3px rgba(1, 4, 12, ${(nearShadowAlpha * 0.86).toFixed(2)})`,
    `0 5px 16px rgba(2, 6, 18, ${(deepAnchorAlpha * 0.82).toFixed(2)})`,
    `0 0 18px ${farGlow}`,
  ].join(', ');

  const exitingShadow = [
    `0 2px 10px rgba(1, 4, 12, ${(midAnchorAlpha * 0.72).toFixed(2)})`,
    `0 0 28px ${wideGlow}`,
  ].join(', ');

  const textShadow = foregroundShadow;
  const secondaryTextShadow = midgroundShadow;

  const bloomCenter = toRgba(glowRgb, isMonochrome ? 0.06 : 0.11);
  const scrimCenter = `rgba(2, 6, 16, ${scrimAlpha.toFixed(3)})`;
  const scrimMid = `rgba(2, 6, 16, ${(scrimAlpha * 0.48).toFixed(3)})`;

  const localScrimGradient = [
    `radial-gradient(ellipse 62% 50% at 50% 50%, ${bloomCenter} 0%, transparent 66%)`,
    `radial-gradient(ellipse 90% 80% at 50% 50%, ${scrimCenter} 0%, ${scrimMid} 44%, transparent 76%)`,
  ].join(', ');

  return {
    primaryText,
    upcomingText,
    inactiveText,
    subtleText,
    foregroundText,
    midgroundText,
    backgroundText,
    exitingText,
    accentColor,
    keyGlowRgba,
    textShadow,
    secondaryTextShadow,
    foregroundShadow,
    midgroundShadow,
    backgroundShadow,
    exitingShadow,
    localScrimGradient,
  };
}
