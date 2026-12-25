import { CinematicLyricsPosition, CinematicSceneId } from '../types';

export interface CinematicScenePreset {
  id: CinematicSceneId;
  name: string;
  subtitle: string;
  badgeText: string;
  swatchGradient: string;
  accentHex: string;
  /** Ambient lighting tint behind foreground kinetic text */
  keyGlowRgba: string;
  /** Approximate focal zone luminance (0 dark .. 1 bright) for adaptive contrast */
  zoneLuminance: Record<CinematicLyricsPosition, number>;
  scrimAlpha: number;
}

export const CINEMATIC_SCENE_PRESETS: CinematicScenePreset[] = [
  {
    id: 'blue-night-landscape',
    name: 'Blue Night Landscape',
    subtitle: 'Alpine nocturnal valley, distant peak glow & silhouette ridges',
    badgeText: 'Default',
    swatchGradient:
      'linear-gradient(180deg, #030b1c 0%, #0b2957 42%, #2463a6 62%, #041226 100%)',
    accentHex: '#60a5fa',
    keyGlowRgba: 'rgba(96, 165, 250, 0.24)',
    zoneLuminance: {
      center: 0.26,
      'upper-center': 0.2,
      'lower-center': 0.16,
      'left-center': 0.2,
      'right-center': 0.2,
    },
    scrimAlpha: 0.26,
  },
  {
    id: 'infinite-keyboard',
    name: 'Infinite Keyboard',
    subtitle: 'Illuminated 3D perspective keycaps & glowing central light path',
    badgeText: '3D Track',
    swatchGradient:
      'radial-gradient(ellipse at 50% 42%, #38bdf8 0%, #0c3b80 34%, #030b1e 85%)',
    accentHex: '#38bdf8',
    keyGlowRgba: 'rgba(56, 189, 248, 0.28)',
    zoneLuminance: {
      center: 0.3,
      'upper-center': 0.18,
      'lower-center': 0.34,
      'left-center': 0.22,
      'right-center': 0.22,
    },
    scrimAlpha: 0.28,
  },
  {
    id: 'atmospheric-horizon',
    name: 'Atmospheric Horizon',
    subtitle: 'Volumetric crepuscular blue shafts over a tranquil dusk horizon',
    badgeText: 'Volumetric',
    swatchGradient:
      'radial-gradient(circle at 50% 48%, rgba(56, 189, 248, 0.48) 0%, #0a2244 45%, #020814 90%)',
    accentHex: '#7dd3fc',
    keyGlowRgba: 'rgba(125, 211, 252, 0.22)',
    zoneLuminance: {
      center: 0.28,
      'upper-center': 0.19,
      'lower-center': 0.22,
      'left-center': 0.21,
      'right-center': 0.21,
    },
    scrimAlpha: 0.24,
  },
  {
    id: 'midnight-mountains',
    name: 'Midnight Mountains',
    subtitle: 'Multi-plane drifting mountain chains washed in glacial mist',
    badgeText: 'Parallax',
    swatchGradient:
      'linear-gradient(180deg, #020612 0%, #0d2140 50%, #17345e 70%, #040914 100%)',
    accentHex: '#93c5fd',
    keyGlowRgba: 'rgba(147, 197, 253, 0.2)',
    zoneLuminance: {
      center: 0.2,
      'upper-center': 0.16,
      'lower-center': 0.14,
      'left-center': 0.18,
      'right-center': 0.18,
    },
    scrimAlpha: 0.2,
  },
  {
    id: 'abstract-depth',
    name: 'Abstract Depth',
    subtitle: 'Minimal architectural glass planes receding into infinity',
    badgeText: 'Perspective',
    swatchGradient:
      'radial-gradient(circle at 50% 50%, rgba(59, 130, 246, 0.35) 0%, #081226 48%, #02040a 92%)',
    accentHex: '#60a5fa',
    keyGlowRgba: 'rgba(59, 130, 246, 0.2)',
    zoneLuminance: {
      center: 0.18,
      'upper-center': 0.16,
      'lower-center': 0.18,
      'left-center': 0.16,
      'right-center': 0.16,
    },
    scrimAlpha: 0.18,
  },
  {
    id: 'cosmic-perspective',
    name: 'Cosmic Perspective',
    subtitle: 'Restrained deep-space star stream and atmospheric limb glow',
    badgeText: 'Space',
    swatchGradient:
      'radial-gradient(ellipse at 50% 72%, rgba(29, 78, 216, 0.45) 0%, #060e24 44%, #010308 90%)',
    accentHex: '#818cf8',
    keyGlowRgba: 'rgba(129, 140, 248, 0.22)',
    zoneLuminance: {
      center: 0.14,
      'upper-center': 0.12,
      'lower-center': 0.22,
      'left-center': 0.14,
      'right-center': 0.14,
    },
    scrimAlpha: 0.16,
  },
  {
    id: 'dark-architecture',
    name: 'Dark Architecture',
    subtitle: 'Monolithic concrete shafts lit by sweeping directional skylights',
    badgeText: 'Monolith',
    swatchGradient:
      'linear-gradient(135deg, #04070e 0%, #162238 48%, #050811 100%)',
    accentHex: '#cbd5e1',
    keyGlowRgba: 'rgba(203, 213, 225, 0.18)',
    zoneLuminance: {
      center: 0.19,
      'upper-center': 0.22,
      'lower-center': 0.14,
      'left-center': 0.18,
      'right-center': 0.18,
    },
    scrimAlpha: 0.2,
  },
  {
    id: 'monochrome-cinema',
    name: 'Monochrome Cinema',
    subtitle: 'Silver-gelatin projector beam through atmospheric cinema dust',
    badgeText: '35mm',
    swatchGradient:
      'radial-gradient(circle at 50% 25%, rgba(228, 228, 231, 0.3) 0%, #18181b 52%, #050507 95%)',
    accentHex: '#e4e4e7',
    keyGlowRgba: 'rgba(244, 244, 245, 0.2)',
    zoneLuminance: {
      center: 0.24,
      'upper-center': 0.28,
      'lower-center': 0.14,
      'left-center': 0.2,
      'right-center': 0.2,
    },
    scrimAlpha: 0.22,
  },
];

export function getScenePreset(id: CinematicSceneId): CinematicScenePreset {
  return CINEMATIC_SCENE_PRESETS.find((s) => s.id === id) || CINEMATIC_SCENE_PRESETS[0];
}
