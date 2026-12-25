import {
  SceneRenderContext,
  clamp,
  lerp,
  mixRgb,
  rgba,
  seededNoise,
} from './sceneTypes';

interface KeySlot {
  offsetCols: number;
  spanCols: number;
  label: string;
}

const BANK_COLS = 12;

function makeUniformRow(labels: string[]): KeySlot[] {
  return labels.map((label, idx) => ({
    offsetCols: idx,
    spanCols: 1,
    label,
  }));
}

const ROW_QWERTY = makeUniformRow(['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']']);
const ROW_ASDF = makeUniformRow(['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", '']);
const ROW_ZXCV = makeUniformRow(['', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', '']);
const ROW_SPACE: KeySlot[] = [
  { offsetCols: 0, spanCols: 1.25, label: 'CTRL' },
  { offsetCols: 1.25, spanCols: 1.25, label: 'ALT' },
  { offsetCols: 2.5, spanCols: 1.5, label: 'CMD' },
  { offsetCols: 4.0, spanCols: 4.5, label: '' },
  { offsetCols: 8.5, spanCols: 1.5, label: 'CMD' },
  { offsetCols: 10.0, spanCols: 1.0, label: 'OPT' },
  { offsetCols: 11.0, spanCols: 1.0, label: 'FN' },
];

interface RowSpec {
  staggerCols: number;
  slots: KeySlot[];
}

// Ordered so as rowIdx decreases toward the viewer, keys read QWERTY -> ASDF -> ZXCV -> SPACE
const KEYBOARD_ROWS: Record<number, RowSpec> = {
  3: { staggerCols: 0.0, slots: ROW_QWERTY },
  2: { staggerCols: 0.3, slots: ROW_ASDF },
  1: { staggerCols: 0.62, slots: ROW_ZXCV },
  0: { staggerCols: 0.0, slots: ROW_SPACE },
};

interface HorizonRay {
  angle: number;
  lengthFactor: number;
  widthRad: number;
  alpha: number;
  phase: number;
}

const HORIZON_RAYS: HorizonRay[] = Array.from({ length: 20 }, (_, i) => {
  // Fan rays mostly upward (-PI to 0) with gentle horizontal horizon spread
  const t = i / 19;
  const angle = lerp(-Math.PI * 0.98, -Math.PI * 0.02, t);
  const centerBias = Math.exp(-Math.pow((t - 0.5) * 3.1, 2));
  return {
    angle,
    lengthFactor: 0.28 + centerBias * 0.44 + seededNoise(i * 4.3 + 7) * 0.18,
    widthRad: 0.014 + seededNoise(i * 7.1 + 3) * 0.024,
    alpha: 0.03 + centerBias * 0.075,
    phase: seededNoise(i * 5.9 + 1) * Math.PI * 2,
  };
});

interface BeamParticle {
  xOffset: number;
  zPhase: number;
  speed: number;
  size: number;
  alpha: number;
}

const BEAM_PARTICLES: BeamParticle[] = Array.from({ length: 28 }, (_, i) => ({
  xOffset: (seededNoise(i * 3.1 + 2) - 0.5) * 1.45,
  zPhase: seededNoise(i * 7.7 + 9),
  speed: 0.22 + seededNoise(i * 5.3 + 4) * 0.26,
  size: 1.1 + seededNoise(i * 2.9 + 1) * 1.8,
  alpha: 0.22 + seededNoise(i * 8.1 + 6) * 0.45,
}));

export function drawInfiniteKeyboard(rc: SceneRenderContext): void {
  const { ctx, width, height, time, intensity, isPlaying, palette, wordPulse, reducedMotion } = rc;

  const pulse = clamp(wordPulse, 0, 1);
  const vx = width * 0.5;
  const horizonY = height * 0.35;

  // Harmonize subtly with album palette while preserving signature cobalt & cyan-ice track
  const beamCoreTint = mixRgb({ r: 56, g: 189, b: 248 }, palette?.primary, 0.12);
  const rimTint = mixRgb({ r: 30, g: 75, b: 143 }, palette?.secondary, 0.1);

  // 1. Deep Cobalt Sky + Dark Floor Void
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + height * 0.04);
  skyGrad.addColorStop(0, '#020816');
  skyGrad.addColorStop(0.55, '#04122b');
  skyGrad.addColorStop(1, '#092452');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, horizonY + height * 0.04);

  const floorBase = ctx.createLinearGradient(0, horizonY, 0, height);
  floorBase.addColorStop(0, '#061a3d');
  floorBase.addColorStop(0.18, '#030d20');
  floorBase.addColorStop(1, '#01050d');
  ctx.fillStyle = floorBase;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // 2. Central Vertical Volumetric Light Pillar & Horizon Radial Streak Burst
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // Wide cobalt atmospheric pillar glow with zero horizontal box edges
  const pillarOuterW = width * 0.28;
  const pillarOuterGrad = ctx.createRadialGradient(
    vx,
    horizonY * 0.62,
    4,
    vx,
    horizonY * 0.62,
    pillarOuterW
  );
  pillarOuterGrad.addColorStop(0, rgba(beamCoreTint.r, beamCoreTint.g, beamCoreTint.b, 0.22 + pulse * 0.08));
  pillarOuterGrad.addColorStop(0.45, rgba(14, 165, 233, 0.09 + pulse * 0.04));
  pillarOuterGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = pillarOuterGrad;
  ctx.fillRect(0, 0, width, horizonY + 24);

  // Soft tapered conical light beam rising smoothly from vanishing point (zero vertical rectangle seams)
  const conePasses = [
    { topHalfW: width * 0.14, botHalfW: Math.max(8, width * 0.012), alpha: 0.28 },
    { topHalfW: width * 0.07, botHalfW: Math.max(4, width * 0.006), alpha: 0.44 },
    { topHalfW: width * 0.026, botHalfW: 2, alpha: 0.72 },
  ];
  for (let s = 0; s < conePasses.length; s++) {
    const pass = conePasses[s];
    const pGrad = ctx.createLinearGradient(0, horizonY, 0, 0);
    pGrad.addColorStop(0, rgba(224, 242, 254, pass.alpha * (0.86 + pulse * 0.14)));
    pGrad.addColorStop(0.28, rgba(125, 211, 252, pass.alpha * 0.45));
    pGrad.addColorStop(0.7, rgba(beamCoreTint.r, beamCoreTint.g, beamCoreTint.b, pass.alpha * 0.12));
    pGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');

    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.moveTo(vx - pass.botHalfW, horizonY + 2);
    ctx.lineTo(vx + pass.botHalfW, horizonY + 2);
    ctx.lineTo(vx + pass.topHalfW, 0);
    ctx.lineTo(vx - pass.topHalfW, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Radial streak burst from vanishing point
  const burstRadius = Math.max(width, height) * 0.65;
  for (let i = 0; i < HORIZON_RAYS.length; i++) {
    const ray = HORIZON_RAYS[i];
    const shimmer = reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(time * 0.9 * intensity + ray.phase);
    const len = burstRadius * ray.lengthFactor * (0.94 + pulse * 0.14);
    const a1 = ray.angle - ray.widthRad;
    const a2 = ray.angle + ray.widthRad;
    const ex = vx + Math.cos(ray.angle) * len;
    const ey = horizonY + Math.sin(ray.angle) * len;

    const rg = ctx.createLinearGradient(vx, horizonY, ex, ey);
    rg.addColorStop(0, rgba(224, 242, 254, ray.alpha * 1.45 * shimmer * (1 + pulse * 0.25)));
    rg.addColorStop(0.45, rgba(beamCoreTint.r, beamCoreTint.g, beamCoreTint.b, ray.alpha * 0.6 * shimmer));
    rg.addColorStop(1, 'rgba(56, 189, 248, 0)');

    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(vx, horizonY);
    ctx.lineTo(vx + Math.cos(a1) * len, horizonY + Math.sin(a1) * len);
    ctx.lineTo(vx + Math.cos(a2) * len, horizonY + Math.sin(a2) * len);
    ctx.closePath();
    ctx.fill();
  }

  // Intense vanishing-point horizon bloom
  const horizonBloomR = Math.max(width * 0.34, height * 0.38);
  const horizonBloom = ctx.createRadialGradient(vx, horizonY, 2, vx, horizonY, horizonBloomR);
  horizonBloom.addColorStop(0, rgba(235, 248, 255, 0.88 + pulse * 0.1));
  horizonBloom.addColorStop(0.16, rgba(125, 211, 252, 0.56 + pulse * 0.12));
  horizonBloom.addColorStop(0.44, rgba(14, 116, 204, 0.26));
  horizonBloom.addColorStop(1, 'rgba(3, 11, 30, 0)');
  ctx.fillStyle = horizonBloom;
  ctx.beginPath();
  ctx.arc(vx, horizonY, horizonBloomR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. True 3D 1/Z Perspective Receding Keyboard Floor
  const camY = 1.95;
  const focal = Math.max(width * 0.52, height * 0.85);
  const colPitch = 0.62;
  const keyDepth = 0.49;
  const rowPitch = 0.62;
  const keyHeight = 0.135;

  const speedMul = reducedMotion ? 0 : (isPlaying ? 1 : 0.4) * intensity;
  const scrollRows = time * 1.18 * speedMul;
  const firstRowIdx = Math.floor(scrollRows);
  const rowCount = 34;

  // Draw far-to-near so nearer 3D keycaps properly occlude deeper rows
  for (let rStep = rowCount; rStep >= 0; rStep--) {
    const rowIdx = firstRowIdx + rStep;
    const rowFrac = rowIdx - scrollRows;
    const zFront = (rowFrac + 1.38) * rowPitch;
    if (zFront <= 0.85) continue;
    const zBack = zFront + keyDepth;
    const zMid = (zFront + zBack) * 0.5;

    // Perspective Y bounds of keycap top & base skirt
    const syTopBack = horizonY + (camY / zBack) * focal;
    const syTopFront = horizonY + (camY / zFront) * focal;
    if (syTopBack > height + 40) continue; // entire row below bottom edge

    const syBaseFront = horizonY + ((camY + keyHeight) / zFront) * focal;

    // Atmospheric cobalt horizon fog falloff
    const fog = Math.pow(clamp(1 - (zMid - 2.1) / 18.8, 0, 1), 1.65);
    if (fog <= 0.012) continue;

    const rowMod = ((rowIdx % 4) + 4) % 4;
    const rowSpec = KEYBOARD_ROWS[rowMod];

    // Visible horizontal frustum at zBack
    const maxWorldX = ((width * 0.56) / focal) * zBack + colPitch * 2;
    const minBank = Math.floor((-maxWorldX / colPitch - rowSpec.staggerCols) / BANK_COLS) - 1;
    const maxBank = Math.ceil((maxWorldX / colPitch - rowSpec.staggerCols) / BANK_COLS) + 1;

    // Projected average height of a single keycap on screen for LOD decision
    const approxKeyScreenW = (colPitch * 0.84 / zMid) * focal;
    const detailedMode = approxKeyScreenW > 17;

    for (let bank = minBank; bank <= maxBank; bank++) {
      const bankStartCol = bank * BANK_COLS + rowSpec.staggerCols;

      for (let sIdx = 0; sIdx < rowSpec.slots.length; sIdx++) {
        const slot = rowSpec.slots[sIdx];
        const x0 = (bankStartCol + slot.offsetCols + 0.08) * colPitch;
        const x1 = (bankStartCol + slot.offsetCols + slot.spanCols - 0.08) * colPitch;
        const xMid = (x0 + x1) * 0.5;

        // Horizontal frustum cull using wider zFront edge
        const sxFrontL = vx + (x0 / zFront) * focal;
        const sxFrontR = vx + (x1 / zFront) * focal;
        if (sxFrontR < -24 || sxFrontL > width + 24) continue;

        const sxBackL = vx + (x0 / zBack) * focal;
        const sxBackR = vx + (x1 / zBack) * focal;

        // Proximity to central luminous cyan-ice track (X = 0)
        const trackProximity = Math.exp(-Math.pow(xMid / 1.75, 2));
        const innerCoreGlow = Math.exp(-Math.pow(xMid / 0.72, 2));
        const beamBoost = trackProximity * (0.72 + pulse * 0.34);

        if (detailedMode) {
          // Chamfer inset amounts in world coordinates
          const cxChamfer = Math.min(0.06, (x1 - x0) * 0.14);
          const czChamfer = 0.055;

          const p0x = vx + ((x0 + cxChamfer) / zBack) * focal;
          const p1x = vx + ((x1 - cxChamfer) / zBack) * focal;
          const p2x = vx + (x1 / (zBack - czChamfer)) * focal;
          const p3x = vx + (x1 / (zFront + czChamfer)) * focal;
          const p4x = vx + ((x1 - cxChamfer) / zFront) * focal;
          const p5x = vx + ((x0 + cxChamfer) / zFront) * focal;
          const p6x = vx + (x0 / (zFront + czChamfer)) * focal;
          const p7x = vx + (x0 / (zBack - czChamfer)) * focal;

          const pyChamferBack = horizonY + (camY / (zBack - czChamfer)) * focal;
          const pyChamferFront = horizonY + (camY / (zFront + czChamfer)) * focal;

          // 3D front face skirt
          const skirtAlpha = fog * 0.94;
          ctx.fillStyle = rgba(
            3 + beamBoost * 10,
            13 + beamBoost * 36,
            34 + beamBoost * 64,
            skirtAlpha
          );
          ctx.beginPath();
          ctx.moveTo(p5x, syTopFront);
          ctx.lineTo(p4x, syTopFront);
          ctx.lineTo(p4x, syBaseFront);
          ctx.lineTo(p5x, syBaseFront);
          ctx.closePath();
          ctx.fill();

          // Inward-facing 3D side bevel face (left face if X > 0, right face if X < 0)
          if (Math.abs(xMid) > 0.25) {
            const syBaseBack = horizonY + ((camY + keyHeight) / zBack) * focal;
            ctx.fillStyle = rgba(
              2 + beamBoost * 7,
              10 + beamBoost * 28,
              28 + beamBoost * 50,
              skirtAlpha
            );
            ctx.beginPath();
            if (xMid > 0) {
              ctx.moveTo(sxBackL, syTopBack);
              ctx.lineTo(sxFrontL, syTopFront);
              ctx.lineTo(sxFrontL, syBaseFront);
              ctx.lineTo(sxBackL, syBaseBack);
            } else {
              ctx.moveTo(sxBackR, syTopBack);
              ctx.lineTo(sxFrontR, syTopFront);
              ctx.lineTo(sxFrontR, syBaseFront);
              ctx.lineTo(sxBackR, syBaseBack);
            }
            ctx.closePath();
            ctx.fill();
          }

          // Chamfered translucent dark-navy keycap top
          const capR = 6 + beamBoost * 22 + innerCoreGlow * 28;
          const capG = 24 + beamBoost * 78 + innerCoreGlow * 66;
          const capB = 56 + beamBoost * 116 + innerCoreGlow * 68;
          ctx.fillStyle = rgba(capR, capG, capB, fog * 0.92);

          ctx.beginPath();
          ctx.moveTo(p0x, syTopBack);
          ctx.lineTo(p1x, syTopBack);
          ctx.lineTo(p2x, pyChamferBack);
          ctx.lineTo(p3x, pyChamferFront);
          ctx.lineTo(p4x, syTopFront);
          ctx.lineTo(p5x, syTopFront);
          ctx.lineTo(p6x, pyChamferFront);
          ctx.lineTo(p7x, pyChamferBack);
          ctx.closePath();
          ctx.fill();

          // Crisp thin bezel highlight around chamfered keycap edge
          const rimR = lerp(rimTint.r, 125, beamBoost * 0.72 + innerCoreGlow * 0.25);
          const rimG = lerp(rimTint.g, 211, beamBoost * 0.78 + innerCoreGlow * 0.2);
          const rimB = lerp(rimTint.b, 252, beamBoost * 0.8 + innerCoreGlow * 0.16);
          ctx.strokeStyle = rgba(rimR, rimG, rimB, fog * (0.58 + beamBoost * 0.36));
          ctx.lineWidth = clamp(1.35 - zMid * 0.04, 0.65, 1.35);
          ctx.stroke();

          // Softly illuminated ice-blue QWERTY key legend projected flat onto keycap plane
          if (slot.label && fog > 0.12 && approxKeyScreenW > 22) {
            const centerScreenX = vx + (xMid / zMid) * focal;
            const centerScreenY = horizonY + (camY / zMid) * focal;
            // Exact Jacobian of 1/Z perspective projection at (xMid, zMid)
            // Using a 90px local space keeps font rasterization crisp (>12px) on DirectWrite/Skia
            const unitPx = 90;
            const jxx = focal / zMid / unitPx;
            const jxy = 0;
            const jyx = (focal * xMid) / (zMid * zMid) / unitPx;
            const jyy = (focal * camY) / (zMid * zMid) / unitPx;

            const legendAlpha =
              fog * clamp((approxKeyScreenW - 20) / 28, 0, 1) * (0.5 + beamBoost * 0.44);

            ctx.save();
            ctx.transform(jxx, jxy, jyx, jyy, centerScreenX, centerScreenY);
            ctx.font =
              slot.label.length > 1
                ? '600 12.5px ui-monospace, "Cascadia Mono", Consolas, monospace'
                : '600 21px ui-monospace, "Cascadia Mono", Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = rgba(
              lerp(148, 224, beamBoost),
              lerp(205, 242, beamBoost),
              254,
              legendAlpha
            );
            ctx.fillText(slot.label, 0, 0);
            ctx.restore();
          }
        } else {
          // Far-distance LOD: clean trapezoidal keycap quad + thin bezel highlight
          ctx.fillStyle = rgba(
            6 + beamBoost * 24,
            24 + beamBoost * 82,
            56 + beamBoost * 124,
            fog * 0.88
          );
          ctx.beginPath();
          ctx.moveTo(sxBackL, syTopBack);
          ctx.lineTo(sxBackR, syTopBack);
          ctx.lineTo(sxFrontR, syTopFront);
          ctx.lineTo(sxFrontL, syTopFront);
          ctx.closePath();
          ctx.fill();

          if (fog > 0.08) {
            ctx.strokeStyle = rgba(
              lerp(30, 125, beamBoost),
              lerp(75, 211, beamBoost),
              lerp(143, 252, beamBoost),
              fog * 0.48
            );
            ctx.lineWidth = 0.65;
            ctx.stroke();
          }
        }
      }
    }
  }

  // 4. Distant Horizon Atmospheric Fog Seam (feathers top & bottom to zero so no hard seam appears)
  const fogSeam = ctx.createLinearGradient(0, horizonY - height * 0.04, 0, horizonY + height * 0.16);
  fogSeam.addColorStop(0, 'rgba(9, 36, 82, 0)');
  fogSeam.addColorStop(0.28, 'rgba(12, 48, 108, 0.72)');
  fogSeam.addColorStop(0.55, rgba(24, 90, 168, 0.42 + pulse * 0.08));
  fogSeam.addColorStop(1, 'rgba(4, 16, 40, 0)');
  ctx.fillStyle = fogSeam;
  ctx.fillRect(0, horizonY - height * 0.04, width, height * 0.2);

  // 5. Luminous Central Light Track Carpet Extending Down the Center Toward Viewer
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const trackHalfNearOuter = (1.65 / 2.2) * focal;
  const trackHalfNearCore = (0.34 / 2.2) * focal;

  const trackOuterGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  trackOuterGrad.addColorStop(0, rgba(224, 242, 254, 0.56 + pulse * 0.14));
  trackOuterGrad.addColorStop(0.24, rgba(beamCoreTint.r, beamCoreTint.g, beamCoreTint.b, 0.28 + pulse * 0.1));
  trackOuterGrad.addColorStop(0.75, rgba(14, 165, 233, 0.11 + pulse * 0.05));
  trackOuterGrad.addColorStop(1, rgba(14, 165, 233, 0.04));

  ctx.fillStyle = trackOuterGrad;
  ctx.beginPath();
  ctx.moveTo(vx - 8, horizonY);
  ctx.lineTo(vx + 8, horizonY);
  ctx.lineTo(vx + trackHalfNearOuter, height);
  ctx.lineTo(vx - trackHalfNearOuter, height);
  ctx.closePath();
  ctx.fill();

  const trackCoreGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  trackCoreGrad.addColorStop(0, rgba(240, 249, 255, 0.85 + pulse * 0.12));
  trackCoreGrad.addColorStop(0.22, rgba(186, 230, 253, 0.42 + pulse * 0.12));
  trackCoreGrad.addColorStop(0.72, rgba(56, 189, 248, 0.14 + pulse * 0.06));
  trackCoreGrad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');

  ctx.fillStyle = trackCoreGrad;
  ctx.beginPath();
  ctx.moveTo(vx - 2, horizonY);
  ctx.lineTo(vx + 2, horizonY);
  ctx.lineTo(vx + trackHalfNearCore, height);
  ctx.lineTo(vx - trackHalfNearCore, height);
  ctx.closePath();
  ctx.fill();

  // Streaming light dust motes traveling forward along the central luminous track
  for (let i = 0; i < BEAM_PARTICLES.length; i++) {
    const bp = BEAM_PARTICLES[i];
    const progress = ((bp.zPhase + (reducedMotion ? 0 : time * bp.speed * intensity)) % 1 + 1) % 1;
    const z = lerp(21, 2.3, progress * progress);
    const sx = vx + (bp.xOffset / z) * focal;
    const sy = horizonY + (camY / z) * focal;
    const fade = Math.sin(progress * Math.PI);
    const r = bp.size * clamp(4.5 / z, 0.4, 2.2);
    ctx.fillStyle = rgba(224, 242, 254, bp.alpha * fade * (0.75 + pulse * 0.25));
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
