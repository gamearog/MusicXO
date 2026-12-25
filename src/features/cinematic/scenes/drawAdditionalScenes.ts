import {
  SceneRenderContext,
  clamp,
  createStarField,
  drawTwinklingStars,
  fbm1D,
  getFilmGrainPattern,
  lerp,
  mixRgb,
  rgba,
  seededNoise,
} from './sceneTypes';

// ---------------------------------------------------------------------------
// 1. Atmospheric Horizon — Volumetric Blue Crepuscular Sunbeams & Water Ripple
// ---------------------------------------------------------------------------

interface CrepuscularBeam {
  angleOffset: number;
  spread: number;
  alpha: number;
  phase: number;
  speed: number;
  downward: boolean;
}

const HORIZON_BEAMS: CrepuscularBeam[] = Array.from({ length: 12 }, (_, i) => {
  const t = i / 11;
  return {
    angleOffset: lerp(-0.92, 0.92, t) + (seededNoise(i * 3.7) - 0.5) * 0.09,
    spread: 0.045 + seededNoise(i * 5.1 + 2) * 0.065,
    alpha: 0.032 + (1 - Math.abs(t - 0.5) * 1.4) * 0.055,
    phase: seededNoise(i * 7.3) * Math.PI * 2,
    speed: 0.24 + seededNoise(i * 2.9) * 0.22,
    downward: i % 3 === 0,
  };
});

const HORIZON_CLOUDS = Array.from({ length: 65 }, (_, i) => {
  const nx = i / 64;
  return {
    nx,
    heightFrac: 0.015 + fbm1D(nx * 5.4, 4, 17) * 0.075,
  };
});

export function drawAtmosphericHorizon(rc: SceneRenderContext): void {
  const { ctx, width, height, time, intensity, palette, wordPulse, reducedMotion } = rc;
  const pulse = clamp(wordPulse, 0, 1);
  const horizonY = height * 0.55;
  const locusX = width * (0.5 + (reducedMotion ? 0 : Math.sin(time * 0.09 * intensity) * 0.035));
  const beamTint = mixRgb({ r: 125, g: 211, b: 252 }, palette?.primary, 0.14);

  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#020814');
  sky.addColorStop(0.5, '#071b38');
  sky.addColorStop(0.84, '#103464');
  sky.addColorStop(1, '#1e5794');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizonY + 2);

  // Horizon atmospheric source glow behind cloud break
  const sourceGlow = ctx.createRadialGradient(
    locusX,
    horizonY - height * 0.02,
    6,
    locusX,
    horizonY,
    Math.max(width * 0.45, height * 0.52)
  );
  sourceGlow.addColorStop(0, rgba(224, 242, 254, 0.46 + pulse * 0.14));
  sourceGlow.addColorStop(0.28, rgba(56, 189, 248, 0.28 + pulse * 0.08));
  sourceGlow.addColorStop(0.65, 'rgba(15, 52, 102, 0.12)');
  sourceGlow.addColorStop(1, 'rgba(2, 8, 20, 0)');
  ctx.fillStyle = sourceGlow;
  ctx.fillRect(0, 0, width, horizonY + 2);

  // Slow volumetric blue crepuscular shafts fanning across upper sky
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const rayLen = Math.max(width, height) * 0.85;
  for (let i = 0; i < HORIZON_BEAMS.length; i++) {
    const b = HORIZON_BEAMS[i];
    const sway = reducedMotion ? 0 : Math.sin(time * b.speed * intensity + b.phase) * 0.045;
    const baseAngle = -Math.PI * 0.5 + b.angleOffset + sway;
    const a1 = baseAngle - b.spread;
    const a2 = baseAngle + b.spread;
    const ex = locusX + Math.cos(baseAngle) * rayLen;
    const ey = horizonY + Math.sin(baseAngle) * rayLen;

    const grad = ctx.createLinearGradient(locusX, horizonY, ex, ey);
    const a = b.alpha * (1 + pulse * 0.28);
    grad.addColorStop(0, rgba(beamTint.r, beamTint.g, beamTint.b, a));
    grad.addColorStop(0.5, rgba(56, 189, 248, a * 0.42));
    grad.addColorStop(1, 'rgba(14, 116, 204, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(locusX, horizonY);
    ctx.lineTo(locusX + Math.cos(a1) * rayLen, horizonY + Math.sin(a1) * rayLen);
    ctx.lineTo(locusX + Math.cos(a2) * rayLen, horizonY + Math.sin(a2) * rayLen);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Low horizon cloud bank breaking light shafts
  ctx.fillStyle = '#07172e';
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 2);
  for (let i = 0; i < HORIZON_CLOUDS.length; i++) {
    const c = HORIZON_CLOUDS[i];
    const drift = reducedMotion ? 0 : Math.sin(time * 0.14 * intensity + c.nx * 7) * 0.008;
    ctx.lineTo(c.nx * width, horizonY - (c.heightFrac + drift) * height);
  }
  ctx.lineTo(width, horizonY + 2);
  ctx.closePath();
  ctx.fill();

  // Reflective dark water surface below horizon
  const waterGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  waterGrad.addColorStop(0, '#0a2448');
  waterGrad.addColorStop(0.24, '#05142a');
  waterGrad.addColorStop(0.68, '#030a18');
  waterGrad.addColorStop(1, '#01040a');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // Shimmering horizon reflection & perspective-spaced horizontal water ripples
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const waterH = height - horizonY;
  const rippleRows = 44;
  for (let r = 0; r < rippleRows; r++) {
    const depthFrac = Math.pow((r + 0.5) / rippleRows, 1.9);
    const ry = horizonY + depthFrac * waterH;
    const wave = reducedMotion
      ? 0
      : Math.sin(time * (1.1 + (r % 5) * 0.22) * intensity + r * 1.37) * (16 + depthFrac * 26);
    const segW = lerp(width * 0.09, width * 0.34, depthFrac) * (0.72 + 0.28 * Math.cos(r * 2.1 + time * 0.6));
    const segH = lerp(1.1, 3.2, depthFrac);
    const rx = locusX + wave * 0.35 - segW * 0.5;
    const shimmerAlpha =
      (1 - depthFrac * 0.72) *
      (0.08 + 0.06 * Math.sin(r * 1.9 + (reducedMotion ? 0 : time * 1.3 * intensity))) *
      (1 + pulse * 0.3);

    const rg = ctx.createLinearGradient(rx, ry, rx + segW, ry);
    rg.addColorStop(0, 'rgba(56, 189, 248, 0)');
    rg.addColorStop(0.5, rgba(beamTint.r, beamTint.g, beamTint.b, shimmerAlpha));
    rg.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(rx, ry, segW, segH);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 2. Midnight Mountains — Multi-Plane Scrolling Chains in Silver-Blue Mist
// ---------------------------------------------------------------------------

interface MountainChainSpec {
  baseY: number;
  amp: number;
  speed: number;
  fillHex: string;
  rimAlpha: number;
  mistAlpha: number;
  harmonics: { freq: number; amp: number; phase: number }[];
}

const MOUNTAIN_STARS = createStarField(75, 23);

const MOUNTAIN_CHAINS: MountainChainSpec[] = [
  {
    baseY: 0.49,
    amp: 0.11,
    speed: 0.008,
    fillHex: '#0c203e',
    rimAlpha: 0.18,
    mistAlpha: 0.16,
    harmonics: [
      { freq: 1, amp: 0.46, phase: 0.3 },
      { freq: 2, amp: 0.28, phase: 1.7 },
      { freq: 3, amp: 0.16, phase: 3.1 },
      { freq: 5, amp: 0.1, phase: 0.8 },
    ],
  },
  {
    baseY: 0.58,
    amp: 0.125,
    speed: 0.015,
    fillHex: '#091932',
    rimAlpha: 0.24,
    mistAlpha: 0.15,
    harmonics: [
      { freq: 1, amp: 0.42, phase: 2.2 },
      { freq: 2, amp: 0.3, phase: 0.5 },
      { freq: 4, amp: 0.18, phase: 4.1 },
      { freq: 6, amp: 0.1, phase: 2.7 },
    ],
  },
  {
    baseY: 0.68,
    amp: 0.115,
    speed: 0.026,
    fillHex: '#071327',
    rimAlpha: 0.3,
    mistAlpha: 0.14,
    harmonics: [
      { freq: 1, amp: 0.44, phase: 4.1 },
      { freq: 3, amp: 0.31, phase: 1.4 },
      { freq: 5, amp: 0.16, phase: 5.2 },
      { freq: 7, amp: 0.09, phase: 0.9 },
    ],
  },
  {
    baseY: 0.78,
    amp: 0.1,
    speed: 0.042,
    fillHex: '#040c1a',
    rimAlpha: 0.26,
    mistAlpha: 0.12,
    harmonics: [
      { freq: 1, amp: 0.45, phase: 1.1 },
      { freq: 2, amp: 0.27, phase: 3.9 },
      { freq: 4, amp: 0.19, phase: 2.4 },
      { freq: 7, amp: 0.09, phase: 4.8 },
    ],
  },
  {
    baseY: 0.89,
    amp: 0.075,
    speed: 0.065,
    fillHex: '#02060f',
    rimAlpha: 0.16,
    mistAlpha: 0.08,
    harmonics: [
      { freq: 2, amp: 0.46, phase: 2.8 },
      { freq: 3, amp: 0.29, phase: 0.6 },
      { freq: 5, amp: 0.16, phase: 3.4 },
      { freq: 8, amp: 0.09, phase: 1.5 },
    ],
  },
];

function evalPeriodicMountain(u: number, harmonics: MountainChainSpec['harmonics']): number {
  const theta = u * Math.PI * 2;
  let sum = 0;
  for (let i = 0; i < harmonics.length; i++) {
    const h = harmonics[i];
    // Triangular ridged folding creates crisp alpine crests instead of smooth rolling dunes
    const wave = Math.sin(h.freq * theta + h.phase);
    sum += h.amp * (1 - Math.abs(wave));
  }
  return sum;
}

export function drawMidnightMountains(rc: SceneRenderContext): void {
  const { ctx, width, height, time, intensity, isPlaying, palette, wordPulse, reducedMotion } = rc;
  const pulse = clamp(wordPulse, 0, 1);

  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#020612');
  sky.addColorStop(0.42, '#0b1b36');
  sky.addColorStop(0.7, '#163159');
  sky.addColorStop(1, '#030812');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  drawTwinklingStars(ctx, MOUNTAIN_STARS, width, height, 0.46, time, 0, 0.72, reducedMotion);

  // Off-center silver-blue moonlight halo casting ridge highlights
  const moonX = width * (0.67 + (reducedMotion ? 0 : Math.sin(time * 0.04 * intensity) * 0.025));
  const moonY = height * 0.25;
  const moonTint = mixRgb({ r: 191, g: 219, b: 254 }, palette?.secondary, 0.1);
  const halo = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, Math.max(width, height) * 0.46);
  halo.addColorStop(0, rgba(226, 239, 255, 0.26 + pulse * 0.09));
  halo.addColorStop(0.28, rgba(moonTint.r, moonTint.g, moonTint.b, 0.14 + pulse * 0.05));
  halo.addColorStop(0.65, 'rgba(30, 64, 118, 0.08)');
  halo.addColorStop(1, 'rgba(8, 21, 43, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  const motionRate = reducedMotion ? 0 : (isPlaying ? 1 : 0.35) * intensity;
  const samples = 96;

  for (let cIdx = 0; cIdx < MOUNTAIN_CHAINS.length; cIdx++) {
    const chain = MOUNTAIN_CHAINS[cIdx];
    const scrollU = time * chain.speed * motionRate;

    // Mountain silhouette body
    ctx.fillStyle = chain.fillHex;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i <= samples; i++) {
      const nx = i / samples;
      const elevation = evalPeriodicMountain(nx + scrollU, chain.harmonics);
      const y = chain.baseY * height - elevation * chain.amp * height;
      ctx.lineTo(nx * width, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Silver-blue moonlight ridge crest highlight
    ctx.strokeStyle = rgba(moonTint.r, moonTint.g, moonTint.b, chain.rimAlpha + pulse * 0.08);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const nx = i / samples;
      const elevation = evalPeriodicMountain(nx + scrollU, chain.harmonics);
      const y = chain.baseY * height - elevation * chain.amp * height;
      if (i === 0) ctx.moveTo(nx * width, y);
      else ctx.lineTo(nx * width, y);
    }
    ctx.stroke();

    // Glacial silver-blue valley mist separating this mountain chain from the next plane
    const mistTop = (chain.baseY - 0.03) * height;
    const mistBot = (chain.baseY + 0.14) * height;
    const mist = ctx.createLinearGradient(0, mistTop, 0, mistBot);
    mist.addColorStop(0, 'rgba(147, 197, 253, 0)');
    mist.addColorStop(0.52, rgba(147, 197, 253, chain.mistAlpha * (1 + pulse * 0.18)));
    mist.addColorStop(1, 'rgba(12, 28, 56, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, mistTop, width, mistBot - mistTop);
  }
}

// ---------------------------------------------------------------------------
// 3. Abstract Depth — Receding 3D Translucent Architectural Glass Frames
// ---------------------------------------------------------------------------

interface GlassMote {
  x: number;
  y: number;
  zOffset: number;
  r: number;
  alpha: number;
}

const GLASS_MOTES: GlassMote[] = Array.from({ length: 36 }, (_, i) => ({
  x: (seededNoise(i * 4.3 + 1) - 0.5) * 2.2,
  y: (seededNoise(i * 6.7 + 9) - 0.5) * 1.4,
  zOffset: seededNoise(i * 2.1 + 5),
  r: 0.9 + seededNoise(i * 8.3) * 1.4,
  alpha: 0.16 + seededNoise(i * 3.9) * 0.35,
}));

export function drawAbstractDepth(rc: SceneRenderContext): void {
  const { ctx, width, height, time, intensity, isPlaying, palette, wordPulse, reducedMotion } = rc;
  const pulse = clamp(wordPulse, 0, 1);

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#02040a');
  bg.addColorStop(0.5, '#061026');
  bg.addColorStop(1, '#02050d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const vx = width * (0.5 + (reducedMotion ? 0 : Math.sin(time * 0.12 * intensity) * 0.045));
  const vy = height * (0.5 + (reducedMotion ? 0 : Math.cos(time * 0.09 * intensity) * 0.035));
  const coreTint = mixRgb({ r: 59, g: 130, b: 246 }, palette?.primary, 0.16);

  // Deep cobalt vanishing core glow
  const coreGlow = ctx.createRadialGradient(vx, vy, 4, vx, vy, Math.max(width, height) * 0.55);
  coreGlow.addColorStop(0, rgba(147, 197, 253, 0.24 + pulse * 0.1));
  coreGlow.addColorStop(0.32, rgba(coreTint.r, coreTint.g, coreTint.b, 0.16 + pulse * 0.06));
  coreGlow.addColorStop(0.75, 'rgba(10, 25, 58, 0.08)');
  coreGlow.addColorStop(1, 'rgba(2, 4, 10, 0)');
  ctx.fillStyle = coreGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural corner guide lines receding to vanishing point
  ctx.strokeStyle = rgba(96, 165, 250, 0.08 + pulse * 0.04);
  ctx.lineWidth = 1;
  const corners: [number, number][] = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];
  for (let c = 0; c < corners.length; c++) {
    ctx.beginPath();
    ctx.moveTo(vx, vy);
    ctx.lineTo(corners[c][0], corners[c][1]);
    ctx.stroke();
  }

  // Receding 3D architectural glass frames gliding forward toward camera
  const frameCount = 14;
  const zNear = 1.05;
  const zFar = 22.0;
  const spacing = (zFar - zNear) / frameCount;
  const speedMul = reducedMotion ? 0 : (isPlaying ? 1 : 0.35) * intensity;
  const zTravel = (time * 1.45 * speedMul) % spacing;

  const focal = Math.min(width, height) * 0.85;
  const outerHalfW = 1.32;
  const outerHalfH = 0.84;
  const frameThickness = 0.14;
  const baseRoll = reducedMotion ? 0 : Math.sin(time * 0.13 * intensity) * 0.04;

  // Draw far-to-near so nearer translucent glass layers overlap deeper portals accurately
  for (let i = frameCount - 1; i >= 0; i--) {
    const z = zNear + i * spacing + (spacing - zTravel);
    const fog = Math.pow(clamp(1 - (z - zNear) / (zFar - zNear), 0, 1), 1.35);
    if (fog <= 0.02) continue;

    const scale = focal / z;
    const ow = outerHalfW * scale;
    const oh = outerHalfH * scale;
    const iw = (outerHalfW - frameThickness) * scale;
    const ih = (outerHalfH - frameThickness) * scale;
    const roll = baseRoll * (1 - fog * 0.35) + (i % 2 === 0 ? 0.012 : -0.012);

    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(roll);

    // Hollow architectural glass frame using evenodd rule
    ctx.beginPath();
    ctx.rect(-ow, -oh, ow * 2, oh * 2);
    ctx.rect(-iw, -ih, iw * 2, ih * 2);

    const glassAlpha = fog * (0.14 + pulse * 0.05);
    ctx.fillStyle = rgba(coreTint.r * 0.55, coreTint.g * 0.72, Math.min(255, coreTint.b * 0.95 + 30), glassAlpha);
    ctx.fill('evenodd');

    // Crisp outer specular glass bevel
    ctx.strokeStyle = rgba(147, 197, 253, fog * (0.34 + pulse * 0.14));
    ctx.lineWidth = clamp(2.1 - z * 0.07, 0.7, 2.0);
    ctx.strokeRect(-ow, -oh, ow * 2, oh * 2);

    // Inner luminous ice bevel edge
    ctx.strokeStyle = rgba(224, 242, 254, fog * (0.28 + pulse * 0.12));
    ctx.lineWidth = clamp(1.4 - z * 0.05, 0.5, 1.3);
    ctx.strokeRect(-iw, -ih, iw * 2, ih * 2);

    // Subtle top specular glaze streak across upper glass lintel
    const topGlint = ctx.createLinearGradient(-ow, -oh, ow, -oh);
    topGlint.addColorStop(0, 'rgba(224, 242, 254, 0)');
    topGlint.addColorStop(0.5, rgba(224, 242, 254, fog * 0.24));
    topGlint.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = topGlint;
    ctx.fillRect(-ow, -oh, ow * 2, oh - ih);

    ctx.restore();
  }

  // Drifting cobalt dust motes gliding through corridor
  for (let i = 0; i < GLASS_MOTES.length; i++) {
    const m = GLASS_MOTES[i];
    const p = ((m.zOffset + (reducedMotion ? 0 : time * 0.075 * speedMul)) % 1 + 1) % 1;
    const z = lerp(zFar, zNear, p);
    const px = vx + (m.x / z) * focal;
    const py = vy + (m.y / z) * focal;
    const fade = Math.sin(p * Math.PI);
    ctx.fillStyle = rgba(191, 219, 254, m.alpha * fade);
    ctx.beginPath();
    ctx.arc(px, py, m.r * clamp(5 / z, 0.4, 2.0), 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------------------
// 4. Cosmic Perspective — Slow Star Stream & Blue-Violet Planetary Limb
// ---------------------------------------------------------------------------

const COSMIC_STARS_FAR = createStarField(125, 31);
const COSMIC_STARS_NEAR = createStarField(85, 79);

export function drawCosmicPerspective(rc: SceneRenderContext): void {
  const { ctx, width, height, time, intensity, isPlaying, palette, wordPulse, reducedMotion } = rc;
  const pulse = clamp(wordPulse, 0, 1);

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#010308');
  bg.addColorStop(0.62, '#04091a');
  bg.addColorStop(1, '#02040d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Restrained distant indigo-violet galactic nebula dust
  const neb = ctx.createRadialGradient(
    width * 0.34,
    height * 0.28,
    10,
    width * 0.34,
    height * 0.28,
    Math.max(width, height) * 0.52
  );
  neb.addColorStop(0, 'rgba(79, 70, 229, 0.11)');
  neb.addColorStop(0.5, 'rgba(30, 58, 138, 0.06)');
  neb.addColorStop(1, 'rgba(1, 3, 8, 0)');
  ctx.fillStyle = neb;
  ctx.fillRect(0, 0, width, height);

  const driftRate = reducedMotion ? 0 : (isPlaying ? 1 : 0.36) * intensity;
  drawTwinklingStars(
    ctx,
    COSMIC_STARS_FAR,
    width,
    height,
    0.85,
    time,
    time * 0.0022 * driftRate,
    0.72,
    reducedMotion
  );
  drawTwinklingStars(
    ctx,
    COSMIC_STARS_NEAR,
    width,
    height,
    0.85,
    time,
    time * 0.0052 * driftRate,
    1.0,
    reducedMotion
  );

  // Planetary atmosphere limb curve positioned cleanly below center
  const cx = width * 0.5;
  const radius = Math.max(width * 0.96, height * 1.48);
  const limbApexY = height * 0.72;
  const cy = limbApexY + radius;

  const limbTint = mixRgb({ r: 99, g: 102, b: 241 }, palette?.primary, 0.15);
  const crescentX = cx + width * (0.04 + (reducedMotion ? 0 : Math.sin(time * 0.06 * intensity) * 0.025));

  // Outer blue-violet Rayleigh scattering atmosphere corona
  const corona = ctx.createRadialGradient(cx, cy, radius * 0.978, cx, cy, radius * 1.075);
  corona.addColorStop(0, rgba(129, 140, 248, 0.42 + pulse * 0.14));
  corona.addColorStop(0.28, rgba(limbTint.r, limbTint.g, limbTint.b, 0.24 + pulse * 0.08));
  corona.addColorStop(0.62, 'rgba(37, 99, 235, 0.1)');
  corona.addColorStop(1, 'rgba(1, 3, 8, 0)');
  ctx.fillStyle = corona;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.075, Math.PI * 1.15, Math.PI * 1.85);
  ctx.fill();

  // Pitch-dark planetary body occluding stars behind the horizon
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  const planetDark = ctx.createRadialGradient(cx, limbApexY + radius * 0.08, radius * 0.04, cx, cy, radius);
  planetDark.addColorStop(0, '#071433');
  planetDark.addColorStop(0.22, '#020612');
  planetDark.addColorStop(1, '#010206');
  ctx.fillStyle = planetDark;
  ctx.fillRect(0, limbApexY - 12, width, height - limbApexY + 24);

  // Subtle curved atmospheric band sheen inside planetary upper rim
  const innerRim = ctx.createRadialGradient(crescentX, cy, radius * 0.978, crescentX, cy, radius);
  innerRim.addColorStop(0, 'rgba(56, 189, 248, 0)');
  innerRim.addColorStop(0.7, 'rgba(59, 130, 246, 0.22)');
  innerRim.addColorStop(0.95, rgba(165, 180, 252, 0.65 + pulse * 0.15));
  innerRim.addColorStop(1, 'rgba(224, 231, 255, 0.85)');
  ctx.fillStyle = innerRim;
  ctx.fillRect(0, limbApexY - 12, width, height - limbApexY + 24);
  ctx.restore();

  // Crisp razor-thin blue-violet atmospheric crescent stroke
  const limbArcGrad = ctx.createLinearGradient(width * 0.12, 0, width * 0.88, 0);
  limbArcGrad.addColorStop(0, 'rgba(99, 102, 241, 0.1)');
  limbArcGrad.addColorStop(0.35, rgba(96, 165, 250, 0.72));
  limbArcGrad.addColorStop(0.52, rgba(224, 231, 255, 0.92 + pulse * 0.08));
  limbArcGrad.addColorStop(0.72, rgba(129, 140, 248, 0.68));
  limbArcGrad.addColorStop(1, 'rgba(99, 102, 241, 0.08)');
  ctx.strokeStyle = limbArcGrad;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 0.5, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// 5. Dark Architecture — Monolithic Brutalist Pillars & Sweeping Skylight Beams
// ---------------------------------------------------------------------------

interface MonolithColumn {
  xFrac: number;
  widthFrac: number;
  topY: number;
  botY: number;
  depthShade: number;
  side: -1 | 1;
}

const MONOLITH_COLUMNS: MonolithColumn[] = [
  { xFrac: 0.07, widthFrac: 0.095, topY: -0.02, botY: 0.94, depthShade: 1.0, side: -1 },
  { xFrac: 0.21, widthFrac: 0.068, topY: 0.06, botY: 0.88, depthShade: 0.72, side: -1 },
  { xFrac: 0.325, widthFrac: 0.044, topY: 0.14, botY: 0.83, depthShade: 0.45, side: -1 },
  { xFrac: 0.675, widthFrac: 0.044, topY: 0.14, botY: 0.83, depthShade: 0.45, side: 1 },
  { xFrac: 0.79, widthFrac: 0.068, topY: 0.06, botY: 0.88, depthShade: 0.72, side: 1 },
  { xFrac: 0.93, widthFrac: 0.095, topY: -0.02, botY: 0.94, depthShade: 1.0, side: 1 },
];

export function drawDarkArchitecture(rc: SceneRenderContext): void {
  const { ctx, width, height, time, intensity, wordPulse, reducedMotion } = rc;
  const pulse = clamp(wordPulse, 0, 1);

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#04070e');
  bg.addColorStop(0.55, '#0b1322');
  bg.addColorStop(1, '#03050a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const floorY = height * 0.81;
  const sweepPhase = reducedMotion ? 0.3 : Math.sin(time * 0.18 * intensity);
  const beamOriginX = width * (0.48 + sweepPhase * 0.16);

  // Subtle recessed brutalist ceiling coffer & atrium depth glow
  const atriumGlow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.35,
    10,
    width * 0.5,
    height * 0.45,
    width * 0.48
  );
  atriumGlow.addColorStop(0, rgba(148, 163, 184, 0.11 + pulse * 0.05));
  atriumGlow.addColorStop(0.55, 'rgba(30, 41, 59, 0.08)');
  atriumGlow.addColorStop(1, 'rgba(4, 7, 14, 0)');
  ctx.fillStyle = atriumGlow;
  ctx.fillRect(0, 0, width, floorY);

  // Dark polished stone floor plane
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, height);
  floorGrad.addColorStop(0, '#0a111f');
  floorGrad.addColorStop(0.35, '#050811');
  floorGrad.addColorStop(1, '#020408');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, width, height - floorY);

  // Monumental brutalist concrete pillars drawn deepest-to-closest
  const drawOrder = [2, 3, 1, 4, 0, 5];
  for (let idx = 0; idx < drawOrder.length; idx++) {
    const col = MONOLITH_COLUMNS[drawOrder[idx]];
    const cx = col.xFrac * width;
    const w = col.widthFrac * width;
    const top = col.topY * height;
    const bot = col.botY * height;

    // Proximity to sweeping directional skylight governs edge catchlight
    const lightHit = clamp(1 - Math.abs(cx - beamOriginX) / (width * 0.42), 0.15, 1);
    const bevelW = w * 0.24;

    // Main concrete column face
    const faceGrad = ctx.createLinearGradient(cx - w * 0.5, top, cx + w * 0.5, top);
    const litVal = 18 + Math.round(lightHit * 24 * col.depthShade + pulse * 8);
    const shadowVal = 5 + Math.round(col.depthShade * 6);
    if (col.side < 0) {
      faceGrad.addColorStop(0, rgba(shadowVal, shadowVal + 4, shadowVal + 12, 1));
      faceGrad.addColorStop(0.75, rgba(litVal * 0.55, litVal * 0.72, litVal * 1.05, 1));
      faceGrad.addColorStop(1, rgba(litVal, litVal * 1.24, litVal * 1.65, 1));
    } else {
      faceGrad.addColorStop(0, rgba(litVal, litVal * 1.24, litVal * 1.65, 1));
      faceGrad.addColorStop(0.25, rgba(litVal * 0.55, litVal * 0.72, litVal * 1.05, 1));
      faceGrad.addColorStop(1, rgba(shadowVal, shadowVal + 4, shadowVal + 12, 1));
    }
    ctx.fillStyle = faceGrad;
    ctx.fillRect(cx - w * 0.5, top, w, bot - top);

    // Chamfered architectural concrete side bevel
    const bevelX = col.side < 0 ? cx + w * 0.5 : cx - w * 0.5 - bevelW;
    ctx.fillStyle = rgba(
      litVal * 1.15,
      litVal * 1.38,
      litVal * 1.8,
      0.72 * lightHit * col.depthShade
    );
    ctx.fillRect(bevelX, top, bevelW, bot - top);

    // Crisp horizontal concrete form-tie architectural seams
    ctx.strokeStyle = 'rgba(2, 4, 10, 0.45)';
    ctx.lineWidth = 1;
    const seams = 6;
    for (let s = 1; s < seams; s++) {
      const sy = lerp(top, bot, s / seams);
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.5, sy);
      ctx.lineTo(cx + w * 0.5, sy);
      ctx.stroke();
    }

    // Subtle monolith reflection into dark floor
    const reflGrad = ctx.createLinearGradient(0, bot, 0, height);
    reflGrad.addColorStop(0, rgba(litVal, litVal * 1.2, litVal * 1.6, 0.24 * lightHit));
    reflGrad.addColorStop(1, 'rgba(3, 5, 10, 0)');
    ctx.fillStyle = reflGrad;
    ctx.fillRect(cx - w * 0.5, bot, w, height - bot);
  }

  // Sweeping directional top skylight volumetric beams
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const beamOffsets = [-0.22, -0.05, 0.14, 0.28];
  for (let b = 0; b < beamOffsets.length; b++) {
    const topX = beamOriginX + beamOffsets[b] * width;
    const skew = width * (0.14 + sweepPhase * 0.08);
    const botX = topX + skew;
    const topW = width * (0.045 + (b % 2) * 0.025);
    const botW = topW * 2.4;

    const beamGrad = ctx.createLinearGradient(topX, 0, botX, floorY + height * 0.12);
    const beamAlpha = (0.055 + (b === 1 ? 0.04 : 0.015)) * (1 + pulse * 0.3);
    beamGrad.addColorStop(0, rgba(203, 213, 225, beamAlpha * 1.45));
    beamGrad.addColorStop(0.55, rgba(148, 163, 184, beamAlpha * 0.72));
    beamGrad.addColorStop(1, 'rgba(30, 41, 59, 0)');

    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(topX - topW, -10);
    ctx.lineTo(topX + topW, -10);
    ctx.lineTo(botX + botW, floorY + height * 0.12);
    ctx.lineTo(botX - botW, floorY + height * 0.12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 6. Monochrome Cinema — 35mm Silver-Halide Projector Cone & Film Grain
// ---------------------------------------------------------------------------

interface CinemaDust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

const CINEMA_DUST: CinemaDust[] = Array.from({ length: 56 }, (_, i) => ({
  x: seededNoise(i * 3.1 + 7),
  y: seededNoise(i * 5.7 + 13),
  vx: (seededNoise(i * 7.3) - 0.5) * 0.009,
  vy: -0.004 - seededNoise(i * 2.9) * 0.008,
  size: 0.9 + seededNoise(i * 4.1) * 1.6,
  alpha: 0.16 + seededNoise(i * 8.9) * 0.32,
  phase: seededNoise(i * 6.1) * Math.PI * 2,
}));

export function drawMonochromeCinema(rc: SceneRenderContext): void {
  const { ctx, width, height, time, intensity, isPlaying, wordPulse, reducedMotion } = rc;
  const pulse = clamp(wordPulse, 0, 1);

  // Chiaroscuro silver-black theater backdrop
  const bg = ctx.createRadialGradient(
    width * 0.5,
    height * 0.34,
    width * 0.04,
    width * 0.5,
    height * 0.45,
    Math.max(width, height) * 0.72
  );
  bg.addColorStop(0, '#131317');
  bg.addColorStop(0.45, '#09090c');
  bg.addColorStop(1, '#040406');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Overhead 35mm projector aperture origin & subtle sweep
  const drift = reducedMotion ? 0 : Math.sin(time * 0.16 * intensity) * 0.13;
  const projX = width * (0.5 + drift);
  const projY = -height * 0.06;
  const coneEndX = width * (0.5 - drift * 0.55);
  const coneEndY = height * 1.06;
  // Subtle organic 24fps projector lamp breathing (never harsh strobing)
  const lampBreath = reducedMotion
    ? 1
    : 0.95 + 0.05 * Math.sin(time * 2.2) + pulse * 0.08;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // Outer soft silver-halide volumetric haze cone
  const outerHalfBase = width * 0.44;
  const outerCone = ctx.createLinearGradient(projX, 0, coneEndX, height);
  outerCone.addColorStop(0, rgba(244, 244, 245, 0.22 * lampBreath));
  outerCone.addColorStop(0.42, rgba(212, 212, 216, 0.095 * lampBreath));
  outerCone.addColorStop(0.85, rgba(161, 161, 170, 0.03 * lampBreath));
  outerCone.addColorStop(1, 'rgba(9, 9, 11, 0)');

  ctx.fillStyle = outerCone;
  ctx.beginPath();
  ctx.moveTo(projX - width * 0.028, projY);
  ctx.lineTo(projX + width * 0.028, projY);
  ctx.lineTo(coneEndX + outerHalfBase, coneEndY);
  ctx.lineTo(coneEndX - outerHalfBase, coneEndY);
  ctx.closePath();
  ctx.fill();

  // Inner focused projector gate cone
  const innerHalfBase = width * 0.22;
  const innerCone = ctx.createLinearGradient(projX, 0, coneEndX, height);
  innerCone.addColorStop(0, rgba(255, 255, 255, 0.26 * lampBreath));
  innerCone.addColorStop(0.36, rgba(228, 228, 231, 0.1 * lampBreath));
  innerCone.addColorStop(0.82, 'rgba(161, 161, 170, 0.02)');
  innerCone.addColorStop(1, 'rgba(9, 9, 11, 0)');

  ctx.fillStyle = innerCone;
  ctx.beginPath();
  ctx.moveTo(projX - width * 0.012, projY);
  ctx.lineTo(projX + width * 0.012, projY);
  ctx.lineTo(coneEndX + innerHalfBase, coneEndY);
  ctx.lineTo(coneEndX - innerHalfBase, coneEndY);
  ctx.closePath();
  ctx.fill();

  // Faint lens halation ring near projector origin
  const lensHalo = ctx.createRadialGradient(projX, height * 0.03, 2, projX, height * 0.05, width * 0.22);
  lensHalo.addColorStop(0, rgba(255, 255, 255, 0.34 * lampBreath));
  lensHalo.addColorStop(0.35, rgba(212, 212, 216, 0.1 * lampBreath));
  lensHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = lensHalo;
  ctx.beginPath();
  ctx.arc(projX, height * 0.05, width * 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Floating 35mm cinema dust motes catching light inside the projector cone
  const dustRate = reducedMotion ? 0 : (isPlaying ? 1 : 0.4) * intensity;
  for (let i = 0; i < CINEMA_DUST.length; i++) {
    const d = CINEMA_DUST[i];
    const px = (((d.x + time * d.vx * dustRate) % 1) + 1) % 1 * width;
    const py = (((d.y + time * d.vy * dustRate) % 1) + 1) % 1 * height;
    const yFrac = clamp(py / height, 0, 1);
    const beamCenterX = lerp(projX, coneEndX, yFrac);
    const beamHalfW = lerp(width * 0.04, outerHalfBase, yFrac);
    const inCone = Math.exp(-Math.pow((px - beamCenterX) / Math.max(1, beamHalfW * 0.65), 2));
    const twinkle = reducedMotion ? 1 : 0.6 + 0.4 * Math.sin(time * 1.4 + d.phase);
    const a = d.alpha * (0.14 + inCone * 0.86) * twinkle;
    if (a < 0.02) continue;

    ctx.fillStyle = rgba(244, 244, 245, a);
    ctx.beginPath();
    ctx.arc(px, py, d.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle cached 35mm silver-halide film grain tiled at 24fps film cadence
  const pattern = getFilmGrainPattern(ctx);
  if (pattern) {
    const filmTick = reducedMotion ? 0 : Math.floor(time * 24);
    const gx = (seededNoise(filmTick * 1.37) * 128) | 0;
    const gy = (seededNoise(filmTick * 2.91 + 7) * 128) | 0;
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.translate(-gx, -gy);
    ctx.fillStyle = pattern;
    ctx.fillRect(gx, gy, width + 128, height + 128);
    ctx.restore();
  }
}
