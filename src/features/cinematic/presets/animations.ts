import { CinematicAnimationId } from '../types';

export interface CinematicAnimationPreset {
  id: CinematicAnimationId;
  name: string;
  description: string;
  badgeText: string;
}

export const CINEMATIC_ANIMATION_PRESETS: CinematicAnimationPreset[] = [
  {
    id: 'cinematic-focus',
    name: 'Cinematic Focus',
    description: 'Spatial hero center framed by depth wings & zoom-blur exit',
    badgeText: 'Default',
  },
  {
    id: 'depth-flow',
    name: 'Depth Flow',
    description: 'Deep 3D Z-plane parallax gliding across foreground & horizon',
    badgeText: '3D Depth',
  },
  {
    id: 'smooth-rise',
    name: 'Smooth Rise',
    description: 'Gentle vertical lift through soft depth tiers into sharp focus',
    badgeText: 'Vertical',
  },
  {
    id: 'focus-transition',
    name: 'Focus Transition',
    description: 'Optical rack-focus pulling blurred spatial words to crispness',
    badgeText: 'Lens Pull',
  },
  {
    id: 'scale-fade',
    name: 'Scale & Fade',
    description: 'Tranquil typographic scale hierarchy with soft peripheral wings',
    badgeText: 'Scale',
  },
  {
    id: 'directional-flow',
    name: 'Directional Flow',
    description: 'Diagonal sweeping cascade flowing smoothly across 3D depth',
    badgeText: 'Cascade',
  },
  {
    id: 'kinetic-emphasis',
    name: 'Kinetic Emphasis',
    description: 'Wide theatrical canyon flanking with punchy foreground attack',
    badgeText: 'Punchy',
  },
  {
    id: 'minimal-cinematic',
    name: 'Minimal Cinematic',
    description: 'Restrained editorial depth planes & quiet spatial balance',
    badgeText: 'Editorial',
  },
];

export function getAnimationPreset(id: CinematicAnimationId): CinematicAnimationPreset {
  return CINEMATIC_ANIMATION_PRESETS.find((a) => a.id === id) || CINEMATIC_ANIMATION_PRESETS[0];
}
