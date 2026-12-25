import { useEffect, useState } from 'react';
import {
  extractAmbientPalette,
  type AmbientPalette,
} from '../../../services/colorExtractor';
import '../linelyr.css';

export interface ArtworkBorderGlowProps {
  thumbnailUrl?: string;
  enabled: boolean;
  isPlaying?: boolean;
  borderRadiusClassName?: string;
  cornerStyle?: 'player-hero' | 'card' | 'thumb';
  className?: string;
}

const DEFAULT_PALETTE: AmbientPalette = {
  primary: { r: 226, g: 232, b: 240 },
  secondary: { r: 148, g: 163, b: 184 },
  tertiary: { r: 100, g: 116, b: 139 },
};

const DEFAULT_RADIUS_BY_CORNER: Record<
  NonNullable<ArtworkBorderGlowProps['cornerStyle']>,
  string
> = {
  'player-hero': 'rounded-[14px]',
  card: 'rounded-xl',
  thumb: 'rounded-lg',
};

const PALETTE_CACHE_LIMIT = 48;
const paletteCache = new Map<string, AmbientPalette>();

function cachePalette(url: string, palette: AmbientPalette): void {
  if (paletteCache.size >= PALETTE_CACHE_LIMIT) {
    const oldestKey = paletteCache.keys().next().value;
    if (oldestKey !== undefined) {
      paletteCache.delete(oldestKey);
    }
  }
  paletteCache.set(url, palette);
}

function buildAuraBoxShadow(
  palette: AmbientPalette,
  cornerStyle: NonNullable<ArtworkBorderGlowProps['cornerStyle']>
): string {
  const { primary: p, secondary: s } = palette;

  if (cornerStyle === 'thumb') {
    return [
      `0 0 14px -4px rgba(${p.r}, ${p.g}, ${p.b}, 0.16)`,
      `inset 0 0 0 1px rgba(${p.r}, ${p.g}, ${p.b}, 0.16)`,
    ].join(', ');
  }

  if (cornerStyle === 'card') {
    return [
      `0 0 20px -5px rgba(${p.r}, ${p.g}, ${p.b}, 0.19)`,
      `0 0 32px -10px rgba(${s.r}, ${s.g}, ${s.b}, 0.12)`,
      `inset 0 0 0 1px rgba(${p.r}, ${p.g}, ${p.b}, 0.18)`,
    ].join(', ');
  }

  return [
    `0 0 28px -6px rgba(${p.r}, ${p.g}, ${p.b}, 0.24)`,
    `0 0 46px -12px rgba(${s.r}, ${s.g}, ${s.b}, 0.15)`,
    `inset 0 0 0 1px rgba(${p.r}, ${p.g}, ${p.b}, 0.22)`,
  ].join(', ');
}

interface PaletteSlotState {
  slots: [AmbientPalette, AmbientPalette];
  activeIndex: 0 | 1;
}

export function ArtworkBorderGlow({
  thumbnailUrl,
  enabled,
  isPlaying = true,
  borderRadiusClassName,
  cornerStyle = 'player-hero',
  className = '',
}: ArtworkBorderGlowProps) {
  const [slotState, setSlotState] = useState<PaletteSlotState>(() => {
    const cached = thumbnailUrl ? paletteCache.get(thumbnailUrl) : undefined;
    const initial = cached ?? DEFAULT_PALETTE;
    return {
      slots: [initial, initial],
      activeIndex: 0,
    };
  });

  useEffect(() => {
    if (!enabled) return;

    const commitPalette = (nextPalette: AmbientPalette) => {
      setSlotState((prev) => {
        const current = prev.slots[prev.activeIndex];
        if (
          current.primary.r === nextPalette.primary.r &&
          current.primary.g === nextPalette.primary.g &&
          current.primary.b === nextPalette.primary.b &&
          current.secondary.r === nextPalette.secondary.r &&
          current.secondary.g === nextPalette.secondary.g &&
          current.secondary.b === nextPalette.secondary.b
        ) {
          return prev;
        }
        const nextIndex: 0 | 1 = prev.activeIndex === 0 ? 1 : 0;
        const nextSlots: [AmbientPalette, AmbientPalette] = [
          prev.slots[0],
          prev.slots[1],
        ];
        nextSlots[nextIndex] = nextPalette;
        return {
          slots: nextSlots,
          activeIndex: nextIndex,
        };
      });
    };

    if (!thumbnailUrl) {
      commitPalette(DEFAULT_PALETTE);
      return;
    }

    const cached = paletteCache.get(thumbnailUrl);
    if (cached) {
      commitPalette(cached);
      return;
    }

    let cancelled = false;
    extractAmbientPalette(thumbnailUrl).then((extracted) => {
      if (cancelled) return;
      cachePalette(thumbnailUrl, extracted);
      commitPalette(extracted);
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, thumbnailUrl]);

  const radiusClass =
    borderRadiusClassName ?? DEFAULT_RADIUS_BY_CORNER[cornerStyle];
  const playingOpacity = isPlaying ? 1 : 0.72;

  return (
    <div
      aria-hidden="true"
      data-testid="linelyr-artwork-glow"
      data-glow-enabled={enabled ? 'true' : 'false'}
      data-corner-style={cornerStyle}
      className={`linelyr-artwork-rim pointer-events-none ${radiusClass} ${className}`.trim()}
    >
      {([0, 1] as const).map((slotIdx) => {
        const isSlotVisible = enabled && slotState.activeIndex === slotIdx;
        const slotPalette = slotState.slots[slotIdx];
        return (
          <div
            key={slotIdx}
            className="linelyr-artwork-rim-aura"
            data-visible={isSlotVisible ? 'true' : 'false'}
            style={{
              opacity: isSlotVisible ? playingOpacity : 0,
              boxShadow: buildAuraBoxShadow(slotPalette, cornerStyle),
            }}
          />
        );
      })}

      <div
        className={`linelyr-artwork-rim-glass linelyr-artwork-rim-glass--${cornerStyle}`}
      />
      <div className="linelyr-artwork-rim-corner" />
    </div>
  );
}
