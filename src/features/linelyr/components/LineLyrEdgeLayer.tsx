import { useId } from 'react';
import { LineLyrEdge, LineLyrPoint } from '../types';

export interface LineLyrEdgeLayerProps {
  edges: LineLyrEdge[];
  lineOpacity?: number;
  className?: string;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function lerpPoint(a: LineLyrPoint, b: LineLyrPoint, t: number): LineLyrPoint {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

function hashSign(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return hash % 2 === 0 ? 1 : -1;
}

function sanitizeSvgId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

interface ComputedEdgeGeometry {
  edge: LineLyrEdge;
  pathD: string;
  tip: LineLyrPoint;
  drawProgress: number;
  opacity: number;
  strokeWidth: number;
  showSpark: boolean;
  sparkOpacity: number;
}

function computeEdgeGeometry(
  edge: LineLyrEdge,
  fallbackOpacity?: number
): ComputedEdgeGeometry | null {
  const drawProgress = clamp(edge.drawProgress, 0, 1);
  const rawOpacity = Number.isFinite(edge.opacity)
    ? edge.opacity
    : (fallbackOpacity ?? 0.62);
  const opacity = clamp(rawOpacity, 0, 1);

  if (drawProgress <= 0.002 || opacity <= 0.005) {
    return null;
  }

  const dx = edge.to.x - edge.from.x;
  const dy = edge.to.y - edge.from.y;
  const dist = Math.hypot(dx, dy);

  if (dist < 0.05) {
    return null;
  }

  // Subtle geometric arc perpendicular to chord so segments feel organic without looping
  const nx = -dy / dist;
  const ny = dx / dist;
  const bow = Math.min(1.15, dist * 0.028) * hashSign(edge.id);

  const mid: LineLyrPoint = {
    x: (edge.from.x + edge.to.x) * 0.5 + nx * bow,
    y: (edge.from.y + edge.to.y) * 0.5 + ny * bow,
  };

  // De Casteljau subdivision at t = drawProgress for exact partial quadratic curve
  const ctrl = lerpPoint(edge.from, mid, drawProgress);
  const next = lerpPoint(mid, edge.to, drawProgress);
  const tip = lerpPoint(ctrl, next, drawProgress);

  const pathD = `M ${edge.from.x.toFixed(3)} ${edge.from.y.toFixed(3)} Q ${ctrl.x.toFixed(3)} ${ctrl.y.toFixed(3)} ${tip.x.toFixed(3)} ${tip.y.toFixed(3)}`;

  const baseWidth = Number.isFinite(edge.strokeWidth) ? edge.strokeWidth : 1.3;
  const strokeWidth = clamp(baseWidth, 1.15, 1.55);

  const showSpark =
    edge.state === 'drawing' && drawProgress > 0.02 && drawProgress < 0.995;
  const sparkEnvelope = showSpark
    ? Math.sin(Math.PI * clamp((drawProgress - 0.02) / 0.975, 0, 1))
    : 0;
  const sparkOpacity = clamp(opacity * (0.45 + 0.55 * sparkEnvelope), 0, 0.95);

  return {
    edge,
    pathD,
    tip,
    drawProgress,
    opacity,
    strokeWidth,
    showSpark,
    sparkOpacity,
  };
}

export function LineLyrEdgeLayer({
  edges,
  lineOpacity,
  className = '',
}: LineLyrEdgeLayerProps) {
  const instanceId = useId().replace(/:/g, '_');

  const computed = edges
    .map((edge) => computeEdgeGeometry(edge, lineOpacity))
    .filter((item): item is ComputedEdgeGeometry => item !== null);

  return (
    <div
      className={`linelyr-edge-layer ${className}`.trim()}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="linelyr-edge-svg absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          {computed.map((item) => {
            const gradId = `ll-edge-${instanceId}-${sanitizeSvgId(item.edge.id)}`;
            const startAlpha = item.edge.state === 'fading' ? 0.25 : 0.48;
            const endAlpha = item.edge.state === 'drawing' ? 0.94 : 0.82;
            return (
              <linearGradient
                key={gradId}
                id={gradId}
                gradientUnits="userSpaceOnUse"
                x1={item.edge.from.x}
                y1={item.edge.from.y}
                x2={item.tip.x}
                y2={item.tip.y}
              >
                <stop
                  offset="0%"
                  stopColor={`rgba(226, 232, 240, ${startAlpha})`}
                />
                <stop
                  offset="100%"
                  stopColor={`rgba(248, 250, 252, ${endAlpha})`}
                />
              </linearGradient>
            );
          })}
        </defs>

        {computed.map((item) => {
          const gradId = `ll-edge-${instanceId}-${sanitizeSvgId(item.edge.id)}`;
          const tipDx = Math.abs(item.tip.x - item.edge.from.x);
          const tipDy = Math.abs(item.tip.y - item.edge.from.y);
          const useGradient = tipDx + tipDy > 0.08;

          return (
            <path
              key={item.edge.id}
              d={item.pathD}
              fill="none"
              stroke={
                useGradient
                  ? `url(#${gradId})`
                  : 'rgba(248, 250, 252, 0.78)'
              }
              strokeWidth={item.strokeWidth}
              strokeOpacity={item.opacity}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>

      {computed.map((item) =>
        item.showSpark ? (
          <span
            key={`spark-${item.edge.id}`}
            className="linelyr-edge-spark"
            style={{
              left: `${item.tip.x}%`,
              top: `${item.tip.y}%`,
              opacity: item.sparkOpacity,
            }}
          />
        ) : null
      )}
    </div>
  );
}
