import { LineLyrWordNode } from '../types';

export interface LineLyrVertexLayerProps {
  nodes: LineLyrWordNode[];
  className?: string;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function LineLyrVertexLayer({
  nodes,
  className = '',
}: LineLyrVertexLayerProps) {
  return (
    <div
      className={`linelyr-vertex-layer ${className}`.trim()}
      aria-hidden="true"
    >
      {nodes.map((node) => {
        const dotOpacity = clamp(
          Number.isFinite(node.dotOpacity) ? node.dotOpacity : node.opacity,
          0,
          1
        );
        if (dotOpacity <= 0.005) {
          return null;
        }

        const radius = clamp(
          Number.isFinite(node.dotRadiusPx) ? node.dotRadiusPx : 2.8,
          2.0,
          3.8
        );
        const diameter = Number((radius * 2).toFixed(2));
        const isActive = node.emphasis === 'active' || node.showReticle;

        return (
          <div
            key={`vertex-${node.id}`}
            className="linelyr-vertex-node"
            style={{
              left: `${node.vertexPosition.x}%`,
              top: `${node.vertexPosition.y}%`,
              opacity: dotOpacity,
              zIndex: node.zIndex,
            }}
          >
            <div
              className="linelyr-vertex-reticle"
              data-visible={node.showReticle ? 'true' : 'false'}
            >
              <span className="linelyr-vertex-reticle-cross" />
            </div>

            <span
              className={`linelyr-vertex-dot ${
                isActive ? 'linelyr-vertex-dot--active' : ''
              }`.trim()}
              style={{
                width: `${diameter}px`,
                height: `${diameter}px`,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
