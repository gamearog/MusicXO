import type { CSSProperties } from 'react';
import { LineLyrAnchorSide, LineLyrWordNode } from '../types';

export interface LineLyrWordLayerProps {
  nodes: LineLyrWordNode[];
  onSeek?: (timeSec: number) => void;
  prefersReducedMotion?: boolean;
  maxWordWidthPx?: number;
  className?: string;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

const ANCHOR_ORIGINS: Record<LineLyrAnchorSide, string> = {
  'top-left': '88% 88%',
  'top-right': '12% 88%',
  'bottom-left': '88% 12%',
  'bottom-right': '12% 12%',
  center: '50% 50%',
};

function getOpticalTracking(fontSizePx: number): string {
  if (fontSizePx >= 34) return '-0.025em';
  if (fontSizePx >= 24) return '-0.016em';
  return '-0.005em';
}

export function LineLyrWordLayer({
  nodes,
  onSeek,
  prefersReducedMotion = false,
  maxWordWidthPx,
  className = '',
}: LineLyrWordLayerProps) {
  return (
    <div className={`linelyr-word-layer ${className}`.trim()}>
      {nodes.map((node) => {
        const opacity = clamp(node.opacity, 0, 1);
        if (opacity <= 0.005) {
          return null;
        }

        const origin = ANCHOR_ORIGINS[node.anchorSide] ?? ANCHOR_ORIGINS.center;
        const rawScale = clamp(
          Number.isFinite(node.scale) ? node.scale : 1,
          0.7,
          1.3
        );
        const effectiveScale = prefersReducedMotion
          ? 0.96 + (rawScale - 0.96) * 0.35
          : rawScale;

        const fontSizePx = clamp(
          Number.isFinite(node.fontSizePx) ? node.fontSizePx : 20,
          12,
          64
        );
        const blurPx =
          !prefersReducedMotion && Number.isFinite(node.blurPx) && node.blurPx > 0.15
            ? clamp(node.blurPx, 0, 6)
            : 0;

        const isMultiWordPhrase = node.text.includes(' ') && node.text.length > 14;
        const isActive = node.emphasis === 'active';
        const isInteractive = typeof onSeek === 'function';

        const slotStyle: CSSProperties = {
          left: `${node.textPosition.x}%`,
          top: `${node.textPosition.y}%`,
          opacity,
          zIndex: node.zIndex,
          transformOrigin: origin,
          transform: `translate3d(-50%, -50%, 0) scale(${effectiveScale.toFixed(4)})`,
          filter: blurPx > 0 ? `blur(${blurPx.toFixed(2)}px)` : undefined,
        };

        const resolvedMaxWidth = isMultiWordPhrase
          ? maxWordWidthPx
            ? `${maxWordWidthPx}px`
            : '22ch'
          : undefined;

        const buttonStyle: CSSProperties = {
          fontSize: `${fontSizePx.toFixed(1)}px`,
          fontWeight: node.fontWeight,
          letterSpacing: getOpticalTracking(fontSizePx),
          lineHeight: isMultiWordPhrase ? 1.14 : 1.06,
          textAlign: 'center',
          whiteSpace: isMultiWordPhrase ? 'normal' : 'nowrap',
          maxWidth: resolvedMaxWidth,
          width: isMultiWordPhrase ? 'max-content' : undefined,
          textWrap: isMultiWordPhrase ? 'balance' : undefined,
        };

        return (
          <div key={node.id} className="linelyr-word-slot" style={slotStyle}>
            <button
              type="button"
              data-testid="linelyr-word-node"
              data-linelyr-active={isActive ? 'true' : 'false'}
              data-node-id={node.id}
              data-emphasis={node.emphasis}
              data-line-index={node.lineIndex}
              data-anchor-side={node.anchorSide}
              data-interactive={isInteractive ? 'true' : 'false'}
              className={`linelyr-word-button linelyr-word-button--${node.emphasis}`}
              style={buttonStyle}
              aria-label={
                isInteractive ? `Seek to "${node.text}"` : node.text
              }
              onClick={(event) => {
                if (!onSeek) return;
                event.stopPropagation();
                onSeek(node.startTime);
              }}
            >
              {node.text}
            </button>
          </div>
        );
      })}
    </div>
  );
}
