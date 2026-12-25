import {
  SceneRenderContext,
  clamp,
  createStarField,
  drawTwinklingStars,
  fbm1D,
  lerp,
  mixRgb,
  rgba,
  seededNoise,
} from './sceneTypes';

interface RidgePoint {
  nx: number;
  ny: number;
}

interface MistBank {
  baseX: number;
  yNorm: number;
  rxNorm: number;
  ryNorm: number;
  speed: number;
  alpha: number;
  bright: boolean;
}

interface ConiferBoughTier {
  dy: number;      // offset down from tree apex (0..1 of treeHeight)
  leftSpan: number;
  rightSpan: number;
  droop: number;
  jagged: number;
}

interface FramingConifer {
  anchorX: number; // normalized X of trunk
  apexY: number;   // normalized Y of top
  baseY: number;   // normalized Y of bottom
  maxWidth: number;
  swayPhase: number;
  swaySpeed: number;
  tiers: ConiferBoughTier[];
}

interface OverhangBough {
  side: -1 | 1;    // -1 = left edge, 1 = right edge
  anchorY: number; // normalized Y on screen edge
  reachX: number;  // normalized reach inward
  thickness: number;
  angle: number;
  swayPhase: number;
  twigs: { frac: number; len: number; dir: number }[];
}

interface ShootingStarSpec {
  period: number;
  offset: number;
  duration: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  tailLen: number;
}

const NIGHT_STARS = createStarField(115, 7);

// Precomputed flanking mountain silhouettes framing the central alpine basin
function buildFlankRidge(
  samples: number,
  baseY: number,
  valleyDepth: number,
  amp: number,
  seed: number
): RidgePoint[] {
  const pts: RidgePoint[] = [];
  for (let i = 0; i <= samples; i++) {
    const nx = lerp(-0.08, 1.08, i / samples);
    const distFromCenter = Math.abs(nx - 0.5) * 2; // 0 at center, 1 at edge
    // Dip down near center behind hero peak, rise gradually on outer flanks
    const bowl = Math.pow(clamp(distFromCenter, 0, 1.1), 1.35) * valleyDepth;
    const detail = (fbm1D(nx * 9.5, 4, seed) - 0.45) * amp;
    const crag = (fbm1D(nx * 26.0, 2, seed + 41) - 0.5) * amp * 0.32;
    pts.push({
      nx,
      ny: baseY - bowl - detail - crag,
    });
  }
  return pts;
}

// Precomputed jagged pine-spire horizon ridge across lower screen
function buildForestHorizon(samples: number, baseY: number, heightSpan: number, seed: number): RidgePoint[] {
  const pts: RidgePoint[] = [];
  for (let i = 0; i <= samples; i++) {
    const nx = lerp(-0.08, 1.08, i / samples);
    const macro = (fbm1D(nx * 4.8, 3, seed) - 0.5) * heightSpan * 0.65;
    // Sharp periodic conifer treetop spires
    const treeCycle = ((i % 3) === 0 ? 1 : (i % 3) === 1 ? 0.35 : 0.72);
    const spire = treeCycle * (0.45 + seededNoise(i * 3.7 + seed) * 0.55) * heightSpan * 0.52;
    pts.push({
      nx,
      ny: baseY - macro - spire,
    });
  }
  return pts;
}

function buildFramingConifer(
  anchorX: number,
  apexY: number,
  baseY: number,
  maxWidth: number,
  tierCount: number,
  seed: number
): FramingConifer {
  const tiers: ConiferBoughTier[] = [];
  for (let i = 0; i < tierCount; i++) {
    const frac = i / Math.max(1, tierCount - 1);
    const profile = Math.pow(frac, 0.72);
    const asymL = 0.76 + seededNoise(seed + i * 5.3) * 0.48;
    const asymR = 0.76 + seededNoise(seed + i * 9.1 + 3.7) * 0.48;
    tiers.push({
      dy: frac,
      leftSpan: maxWidth * profile * asymL,
      rightSpan: maxWidth * profile * asymR,
      droop: 0.012 + profile * 0.022 + seededNoise(seed + i * 2.1) * 0.01,
      jagged: 0.18 + seededNoise(seed + i * 7.7) * 0.25,
    });
  }
  return {
    anchorX,
    apexY,
    baseY,
    maxWidth,
    swayPhase: seededNoise(seed * 2.3) * Math.PI * 2,
    swaySpeed: 0.42 + seededNoise(seed * 4.1) * 0.24,
    tiers,
  };
}

function buildOverhangBough(
  side: -1 | 1,
  anchorY: number,
  reachX: number,
  thickness: number,
  angle: number,
  seed: number
): OverhangBough {
  const twigs: { frac: number; len: number; dir: number }[] = [];
  for (let i = 0; i < 11; i++) {
    const frac = 0.14 + (i / 10) * 0.84;
    twigs.push({
      frac,
      len: (0.22 + (1 - frac * 0.45) * 0.36) * (0.75 + seededNoise(seed + i * 3.1) * 0.5),
      dir: i % 2 === 0 ? 1 : -0.78,
    });
  }
  return {
    side,
    anchorY,
    reachX,
    thickness,
    angle,
    swayPhase: seededNoise(seed * 5.7) * Math.PI * 2,
    twigs,
  };
}

const FAR_FLANK_RIDGE = buildFlankRidge(72, 0.655, 0.115, 0.07, 12);
const MID_FLANK_RIDGE = buildFlankRidge(72, 0.69, 0.085, 0.055, 37);

const MID_FOREST_RIDGE = buildForestHorizon(160, 0.77, 0.055, 61);
const FORE_FOREST_RIDGE = buildForestHorizon(140, 0.895, 0.05, 89);

const MIST_BANKS: MistBank[] = Array.from({ length: 14 }, (_, i) => ({
  baseX: seededNoise(i * 4.7 + 11),
  yNorm: 0.555 + (i % 5) * 0.025 + seededNoise(i * 2.9) * 0.018,
  rxNorm: 0.16 + seededNoise(i * 6.3 + 4) * 0.19,
  ryNorm: 0.028 + seededNoise(i * 8.1 + 9) * 0.028,
  speed: 0.0055 + (i % 4) * 0.0032,
  alpha: 0.055 + (i % 3) * 0.032,
  bright: i % 3 === 0,
}));

const FRAMING_CONIFERS: FramingConifer[] = [
  // Left edge towering pines framing viewport
  buildFramingConifer(0.015, 0.14, 0.96, 0.092, 18, 101),
  buildFramingConifer(0.068, 0.29, 0.96, 0.068, 15, 203),
  buildFramingConifer(0.112, 0.48, 0.97, 0.048, 12, 307),
  // Right edge towering pines framing viewport
  buildFramingConifer(0.985, 0.12, 0.96, 0.095, 18, 409),
  buildFramingConifer(0.932, 0.27, 0.96, 0.066, 15, 511),
  buildFramingConifer(0.888, 0.46, 0.97, 0.046, 12, 613),
];

const OVERHANG_BOUGHS: OverhangBough[] = [
  buildOverhangBough(-1, 0.06, 0.16, 0.016, 0.22, 701),
  buildOverhangBough(-1, 0.17, 0.13, 0.013, 0.14, 733),
  buildOverhangBough(1, 0.05, 0.17, 0.016, 0.24, 809),
  buildOverhangBough(1, 0.18, 0.125, 0.013, 0.12, 853),
];

const SHOOTING_STARS: ShootingStarSpec[] = [
  {
    period: 10.5,
    offset: 2.2,
    duration: 1.15,
    startX: 0.24,
    startY: 0.11,
    dx: 0.22,
    dy: 0.11,
    tailLen: 0.11,
  },
  {
    period: 15.8,
    offset: 9.4,
    duration: 1.05,
    startX: 0.76,
    startY: 0.08,
    dx: -0.19,
    dy: 0.105,
    tailLen: 0.095,
  },
];

// Central alpine massif sculpted vertices (relative to peak center X=0, peak apex Y=0, height H=1, halfWidth W=1)
const PEAK_SILHOUETTE: [number, number][] = [
  [-1.08, 1.0],
  [-0.86, 0.82],
  [-0.72, 0.67],
  [-0.58, 0.61],
  [-0.47, 0.49],
  [-0.39, 0.43],
  [-0.30, 0.47],
  [-0.21, 0.30],
  [-0.12, 0.17],
  [-0.055, 0.065],
  [0.0, 0.0],
  [0.065, 0.075],
  [0.14, 0.21],
  [0.24, 0.36],
  [0.34, 0.46],
  [0.44, 0.42],
  [0.56, 0.56],
  [0.71, 0.69],
  [0.88, 0.83],
  [1.08, 1.0],
];

// Central dividing ridge spine separating sunlit left snow face from deep shadowed right face
const PEAK_RIDGE_SPINE: [number, number][] = [
  [0.0, 0.0],
  [0.025, 0.09],
  [-0.01, 0.19],
  [0.04, 0.31],
  [0.015, 0.44],
  [0.06, 0.61],
  [0.09, 0.82],
  [0.12, 1.0],
];

// Highlight snow-face facets on the left slope
const SNOW_FACETS: [number, number][][] = [
  // Primary upper summit arête snowfield
  [
    [0.0, 0.0],
    [-0.055, 0.065],
    [-0.12, 0.17],
    [-0.155, 0.27],
    [-0.045, 0.24],
    [-0.01, 0.19],
    [0.025, 0.09],
  ],
  // Mid-left glacier couloir
  [
    [-0.01, 0.19],
    [-0.045, 0.24],
    [-0.21, 0.30],
    [-0.29, 0.46],
    [-0.14, 0.43],
    [0.04, 0.31],
  ],
  // Left shoulder ridge catchlight
  [
    [-0.39, 0.43],
    [-0.47, 0.49],
    [-0.58, 0.61],
    [-0.45, 0.62],
    [-0.33, 0.54],
    [-0.30, 0.47],
  ],
  // Lower central snow rib
  [
    [0.04, 0.31],
    [-0.14, 0.43],
    [-0.22, 0.63],
    [-0.06, 0.64],
    [0.015, 0.44],
  ],
  // Subtle right-face spur highlight rim
  [
    [0.44, 0.42],
    [0.34, 0.46],
    [0.39, 0.58],
    [0.52, 0.59],
  ],
];

function drawRidgePolyline(
  ctx: CanvasRenderingContext2D,
  pts: readonly RidgePoint[],
  width: number,
  height: number,
  panOffsetX: number,
  fill: string | CanvasGradient
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-width * 0.1, height);
  for (let i = 0; i < pts.length; i++) {
    ctx.lineTo(pts[i].nx * width + panOffsetX, pts[i].ny * height);
  }
  ctx.lineTo(width * 1.1, height);
  ctx.closePath();
  ctx.fill();
}

function drawFramingConifer(
  ctx: CanvasRenderingContext2D,
  tree: FramingConifer,
  width: number,
  height: number,
  time: number,
  intensity: number,
  panX: number,
  reducedMotion: boolean
): void {
  const tx = tree.anchorX * width + panX;
  const topY = tree.apexY * height;
  const botY = tree.baseY * height;
  const treeH = botY - topY;
  const swayBase = reducedMotion
    ? 0
    : Math.sin(time * tree.swaySpeed * intensity + tree.swayPhase) * width * 0.0045;

  // Trunk core
  ctx.fillStyle = '#01050d';
  const trunkW = Math.max(4, tree.maxWidth * width * 0.09);
  ctx.beginPath();
  ctx.moveTo(tx - trunkW * 0.25 + swayBase, topY + treeH * 0.06);
  ctx.lineTo(tx + trunkW * 0.25 + swayBase, topY + treeH * 0.06);
  ctx.lineTo(tx + trunkW * 0.8, botY);
  ctx.lineTo(tx - trunkW * 0.8, botY);
  ctx.closePath();
  ctx.fill();

  // Layered organic conifer boughs with soft curved needles
  for (let i = 0; i < tree.tiers.length; i++) {
    const tier = tree.tiers[i];
    const sway = swayBase * (1 - tier.dy * 0.65);
    const ty = topY + tier.dy * treeH;
    const lw = tier.leftSpan * width;
    const rw = tier.rightSpan * width;
    const drop = tier.droop * height;

    ctx.beginPath();
    ctx.moveTo(tx + sway, ty - drop * 0.62);
    ctx.quadraticCurveTo(
      tx + sway - lw * 0.45,
      ty + drop * 0.18,
      tx + sway - lw,
      ty + drop * 1.12
    );
    ctx.quadraticCurveTo(
      tx + sway - lw * 0.48,
      ty + drop * 0.82,
      tx + sway,
      ty + drop * 1.32
    );
    ctx.quadraticCurveTo(
      tx + sway + rw * 0.48,
      ty + drop * 0.82,
      tx + sway + rw,
      ty + drop * 1.12
    );
    ctx.quadraticCurveTo(
      tx + sway + rw * 0.45,
      ty + drop * 0.18,
      tx + sway,
      ty - drop * 0.62
    );
    ctx.closePath();
    ctx.fill();
  }
}

function drawOverhangBough(
  ctx: CanvasRenderingContext2D,
  bough: OverhangBough,
  width: number,
  height: number,
  time: number,
  intensity: number,
  panX: number,
  reducedMotion: boolean
): void {
  const dir = -bough.side; // left side (-1) grows right (+1), right side (1) grows left (-1)
  const startX = bough.side < 0 ? -width * 0.02 + panX : width * 1.02 + panX;
  const startY = bough.anchorY * height;
  const sway = reducedMotion
    ? 0
    : Math.sin(time * 0.48 * intensity + bough.swayPhase) * height * 0.008;
  const endX = startX + dir * bough.reachX * width;
  const endY = startY + Math.sin(bough.angle) * bough.reachX * width * 0.55 + sway;

  ctx.strokeStyle = '#01040b';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2.5, bough.thickness * height * 0.35);
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(
    lerp(startX, endX, 0.5),
    lerp(startY, endY, 0.38),
    endX,
    endY
  );
  ctx.stroke();

  // Softly curved pine needle clusters hanging naturally along bough
  ctx.fillStyle = '#01040b';
  for (let i = 0; i < bough.twigs.length; i++) {
    const tw = bough.twigs[i];
    const bx = lerp(startX, endX, tw.frac);
    const by = lerp(startY, endY, tw.frac * 0.92);
    const needleLen = tw.len * width * 0.125;
    const dropY = needleLen * (tw.dir > 0 ? 0.88 : -0.25);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(
      bx + dir * needleLen * 0.52,
      by + dropY * 0.32,
      bx + dir * needleLen * 0.88,
      by + dropY
    );
    ctx.quadraticCurveTo(
      bx + dir * needleLen * 0.18,
      by + dropY * 0.78,
      bx,
      by
    );
    ctx.closePath();
    ctx.fill();
  }
}

export function drawBlueNightLandscape(rc: SceneRenderContext): void {
  const { ctx, width, height, time, intensity, palette, wordPulse, reducedMotion } = rc;

  const pulse = clamp(wordPulse, 0, 1);
  const panX = reducedMotion ? 0 : Math.sin(time * 0.11 * intensity) * width * 0.014;
  const dollyScale = reducedMotion
    ? 1
    : 1 + 0.016 * (0.5 + 0.5 * Math.sin(time * 0.13 * intensity));

  // Subtle album palette harmonization while strictly preserving midnight cobalt identity
  const skyHorizonTint = mixRgb({ r: 23, g: 73, b: 134 }, palette?.primary, 0.1);
  const skyHazeTint = mixRgb({ r: 40, g: 109, b: 184 }, palette?.secondary, 0.12);

  ctx.save();
  // Apply subtle breathing cinema dolly around central mountain horizon
  const pivotX = width * 0.5;
  const pivotY = height * 0.52;
  ctx.translate(pivotX, pivotY);
  ctx.scale(dollyScale, dollyScale);
  ctx.translate(-pivotX, -pivotY);

  // 1. Deep Midnight Sapphire -> Luminous Cobalt Valley Sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, '#030b1c');
  skyGrad.addColorStop(0.28, '#06193b');
  skyGrad.addColorStop(0.5, rgba(skyHorizonTint.r * 0.75, skyHorizonTint.g * 0.78, skyHorizonTint.b * 0.85, 1));
  skyGrad.addColorStop(0.64, rgba(skyHazeTint.r, skyHazeTint.g, skyHazeTint.b, 1));
  skyGrad.addColorStop(0.8, '#0b264e');
  skyGrad.addColorStop(1, '#020916');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-width * 0.08, -height * 0.08, width * 1.16, height * 1.16);

  // Luminous radial cobalt valley glow behind the central alpine peak
  const peakCenterX = width * 0.5 + panX * 0.18;
  const horizonGlowY = height * 0.56;
  const valleyBloom = ctx.createRadialGradient(
    peakCenterX,
    horizonGlowY,
    width * 0.02,
    peakCenterX,
    horizonGlowY,
    Math.max(width * 0.48, height * 0.55)
  );
  valleyBloom.addColorStop(0, rgba(98, 174, 245, 0.34 + pulse * 0.11));
  valleyBloom.addColorStop(0.35, rgba(40, 109, 184, 0.28 + pulse * 0.08));
  valleyBloom.addColorStop(0.7, rgba(17, 56, 112, 0.14));
  valleyBloom.addColorStop(1, 'rgba(3, 11, 28, 0)');
  ctx.fillStyle = valleyBloom;
  ctx.fillRect(-width * 0.08, -height * 0.08, width * 1.16, height * 1.16);

  // 2. Crisp High-Altitude Night Stars & Occasional Faint Diagonal Shooting Stars
  drawTwinklingStars(ctx, NIGHT_STARS, width, height, 0.56, time, panX / width * 0.06, 0.9, reducedMotion);

  if (!reducedMotion) {
    for (let i = 0; i < SHOOTING_STARS.length; i++) {
      const m = SHOOTING_STARS[i];
      const cyclePos = (time * Math.max(0.55, intensity * 0.85) + m.offset) % m.period;
      if (cyclePos <= m.duration) {
        const p = cyclePos / m.duration;
        const fade = Math.sin(p * Math.PI);
        const hx = (m.startX + m.dx * p) * width + panX * 0.12;
        const hy = (m.startY + m.dy * p) * height;
        const normLen = Math.hypot(m.dx * width, m.dy * height) || 1;
        const ux = (m.dx * width) / normLen;
        const uy = (m.dy * height) / normLen;
        const tailPx = m.tailLen * width * (0.45 + 0.55 * fade);
        const tx = hx - ux * tailPx;
        const ty = hy - uy * tailPx;

        const streakGrad = ctx.createLinearGradient(tx, ty, hx, hy);
        streakGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
        streakGrad.addColorStop(0.68, rgba(186, 230, 253, 0.24 * fade));
        streakGrad.addColorStop(1, rgba(235, 246, 255, 0.68 * fade));

        ctx.strokeStyle = streakGrad;
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        ctx.fillStyle = rgba(240, 249, 255, 0.72 * fade);
        ctx.beginPath();
        ctx.arc(hx, hy, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 3. Distant Lateral Mountain Ridges Flanking the Central Valley
  drawRidgePolyline(ctx, FAR_FLANK_RIDGE, width, height, panX * 0.14, '#0b254d');
  drawRidgePolyline(ctx, MID_FLANK_RIDGE, width, height, panX * 0.2, '#071a38');

  // 4. Central Illuminated Alpine Mountain Peak (Dead Center)
  const peakBaseY = height * 0.685;
  const peakApexY = height * 0.335;
  const peakH = peakBaseY - peakApexY;
  const peakHalfW = Math.min(width * 0.23, height * 0.39);
  const peakX = width * 0.5 + panX * 0.28;

  // Subtle glowing crown halo right behind summit apex
  const crownGlow = ctx.createRadialGradient(
    peakX,
    peakApexY + peakH * 0.04,
    2,
    peakX,
    peakApexY + peakH * 0.08,
    peakH * 0.58
  );
  crownGlow.addColorStop(0, rgba(186, 230, 255, 0.22 + pulse * 0.1));
  crownGlow.addColorStop(0.45, rgba(96, 165, 250, 0.12 + pulse * 0.05));
  crownGlow.addColorStop(1, 'rgba(14, 48, 98, 0)');
  ctx.fillStyle = crownGlow;
  ctx.beginPath();
  ctx.arc(peakX, peakApexY + peakH * 0.08, peakH * 0.58, 0, Math.PI * 2);
  ctx.fill();

  // Base mountain silhouette body (deep cold cobalt shadow)
  const mtnBodyGrad = ctx.createLinearGradient(peakX, peakApexY, peakX, peakBaseY);
  mtnBodyGrad.addColorStop(0, '#103568');
  mtnBodyGrad.addColorStop(0.45, '#092246');
  mtnBodyGrad.addColorStop(1, '#061530');

  ctx.fillStyle = mtnBodyGrad;
  ctx.beginPath();
  for (let i = 0; i < PEAK_SILHOUETTE.length; i++) {
    const px = peakX + PEAK_SILHOUETTE[i][0] * peakHalfW;
    const py = peakApexY + PEAK_SILHOUETTE[i][1] * peakH;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Left sunlit/moonlit cold ice-white & pale cobalt snow facets
  const snowGrad = ctx.createLinearGradient(
    peakX - peakHalfW * 0.45,
    peakApexY,
    peakX + peakHalfW * 0.15,
    peakBaseY * 0.92
  );
  snowGrad.addColorStop(0, rgba(236, 246, 255, 0.92 + pulse * 0.06));
  snowGrad.addColorStop(0.32, rgba(176, 218, 252, 0.82));
  snowGrad.addColorStop(0.7, rgba(96, 160, 224, 0.56));
  snowGrad.addColorStop(1, rgba(35, 84, 146, 0.28));

  ctx.fillStyle = snowGrad;
  for (let f = 0; f < SNOW_FACETS.length; f++) {
    const poly = SNOW_FACETS[f];
    ctx.beginPath();
    for (let j = 0; j < poly.length; j++) {
      const px = peakX + poly[j][0] * peakHalfW;
      const py = peakApexY + poly[j][1] * peakH;
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Crisp glowing summit arête rim highlight along upper-left crest
  ctx.strokeStyle = rgba(226, 244, 255, 0.65 + pulse * 0.16);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(peakX - 0.12 * peakHalfW, peakApexY + 0.17 * peakH);
  ctx.lineTo(peakX - 0.055 * peakHalfW, peakApexY + 0.065 * peakH);
  ctx.lineTo(peakX, peakApexY);
  ctx.lineTo(peakX + 0.025 * peakHalfW, peakApexY + 0.09 * peakH);
  ctx.stroke();

  // Subtle shadowed ridge spine contrast line
  ctx.strokeStyle = 'rgba(4, 13, 30, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < PEAK_RIDGE_SPINE.length; i++) {
    const px = peakX + PEAK_RIDGE_SPINE[i][0] * peakHalfW;
    const py = peakApexY + PEAK_RIDGE_SPINE[i][1] * peakH;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // 5. Drifting Layered Valley Cloud Mist Hugging the Peak Base
  const mistPan = panX * 0.45;
  for (let i = 0; i < MIST_BANKS.length; i++) {
    const mb = MIST_BANKS[i];
    const drift = reducedMotion ? 0 : time * mb.speed * intensity;
    const normX = (((mb.baseX + drift) % 1.38) + 1.38) % 1.38 - 0.19;
    const cx = normX * width + mistPan;
    const cy = mb.yNorm * height;
    const rx = mb.rxNorm * width;
    const ry = mb.ryNorm * height;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const mg = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    const mistBoost = 1 + pulse * 0.18;
    if (mb.bright) {
      mg.addColorStop(0, rgba(186, 224, 255, mb.alpha * mistBoost));
      mg.addColorStop(0.55, rgba(84, 152, 222, mb.alpha * 0.48 * mistBoost));
    } else {
      mg.addColorStop(0, rgba(112, 178, 240, mb.alpha * mistBoost));
      mg.addColorStop(0.55, rgba(44, 108, 176, mb.alpha * 0.45));
    }
    mg.addColorStop(1, 'rgba(12, 38, 76, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Smooth lower valley mist veil blending mountain base into forest horizon
  const valleyMistBand = ctx.createLinearGradient(0, height * 0.57, 0, height * 0.78);
  valleyMistBand.addColorStop(0, 'rgba(40, 109, 184, 0)');
  valleyMistBand.addColorStop(0.42, rgba(72, 146, 218, 0.22 + pulse * 0.05));
  valleyMistBand.addColorStop(0.75, 'rgba(16, 48, 92, 0.28)');
  valleyMistBand.addColorStop(1, 'rgba(4, 14, 31, 0)');
  ctx.fillStyle = valleyMistBand;
  ctx.fillRect(-width * 0.08, height * 0.57, width * 1.16, height * 0.22);

  // 6. Misty Dark Lower Forest Ridge Silhouettes
  drawRidgePolyline(ctx, MID_FOREST_RIDGE, width, height, panX * 0.68, '#040e1f');

  // Subtle mist layer separating mid-forest and foreground treeline
  const lowerMist = ctx.createLinearGradient(0, height * 0.75, 0, height * 0.9);
  lowerMist.addColorStop(0, 'rgba(28, 78, 145, 0)');
  lowerMist.addColorStop(0.48, rgba(46, 108, 180, 0.16 + pulse * 0.04));
  lowerMist.addColorStop(1, 'rgba(2, 6, 15, 0)');
  ctx.fillStyle = lowerMist;
  ctx.fillRect(-width * 0.08, height * 0.75, width * 1.16, height * 0.16);

  drawRidgePolyline(ctx, FORE_FOREST_RIDGE, width, height, panX * 0.95, '#02060f');

  // 7. High-Contrast Framing Conifer Silhouettes & Overhanging Branches (Left & Right Edges)
  const fgPan = panX * 1.25;
  for (let i = 0; i < FRAMING_CONIFERS.length; i++) {
    drawFramingConifer(ctx, FRAMING_CONIFERS[i], width, height, time, intensity, fgPan, reducedMotion);
  }
  for (let i = 0; i < OVERHANG_BOUGHS.length; i++) {
    drawOverhangBough(ctx, OVERHANG_BOUGHS[i], width, height, time, intensity, fgPan, reducedMotion);
  }

  ctx.restore();
}
