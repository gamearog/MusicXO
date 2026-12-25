import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { Track } from '../types/music';
import { SongImage } from './SongImage';
import { getFallbackThumbnails } from '../utils/thumbnail';
import { usePlayer } from '../context/PlayerContext';
import { useContextMenu } from '../context/ContextMenuContext';
import { handleSongDragStart } from '../utils/dragDrop';
import { formatArtistNames, cleanSubtitle, cleanArtistList } from '../utils/artist';

export interface MusicRowItem {
  id: string;
  type?: 'song' | 'album' | 'playlist' | 'artist';
  title: string;
  subtitle: string;
  thumbnailUrl: string;
  videoId?: string;
  browseId?: string;
  artists?: { name: string; id?: string | null }[];
}

export interface MusicRowProps {
  title: string;
  strapline?: string;
  items: (MusicRowItem | Track)[];
  onOpenCollection?: (browseId: string) => void;
  className?: string;
}

export const MusicRow: React.FC<MusicRowProps> = React.memo(({
  title,
  strapline,
  items,
  onOpenCollection,
  className = '',
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);

  const { playTrack } = usePlayer();
  const { openContextMenu } = useContextMenu();

  // Evaluate scroll position to update navigation button states
  const checkScrollState = useCallback(() => {
    const el = rowRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    // Check if total scrollable content exceeds visible container
    const overflow = scrollWidth > clientWidth + 4;
    setHasOverflow(overflow);
    setCanScrollLeft(scrollLeft > 6);
    setCanScrollRight(overflow && scrollLeft + clientWidth < scrollWidth - 6);
  }, []);

  // Set up listeners for scrolling and container resizing (e.g. sidebar open/close)
  useEffect(() => {
    checkScrollState();
    const el = rowRef.current;
    if (!el) return;

    // ResizeObserver tracks dynamic width changes of the main content area
    // when the right sidebar (Up Next Queue) expands or collapses
    const resizeObserver = new ResizeObserver(() => {
      checkScrollState();
    });
    resizeObserver.observe(el);

    // Initial delayed check for late asset/font rendering
    const timer = setTimeout(checkScrollState, 150);

    return () => {
      resizeObserver.disconnect();
      clearTimeout(timer);
    };
  }, [items, checkScrollState]);

  const handleScroll = (direction: 'left' | 'right') => {
    const el = rowRef.current;
    if (!el) return;

    // Scroll by ~75% of the visible container width to move 3-4 cards smoothly
    const scrollStep = Math.max(el.clientWidth * 0.75, 200);
    el.scrollBy({
      left: direction === 'right' ? scrollStep : -scrollStep,
      behavior: 'smooth',
    });
  };

  const handleItemClick = (item: MusicRowItem | Track) => {
    const isTrack = 'artists' in item && Array.isArray((item as Track).artists);
    const videoId = isTrack ? (item as Track).id : (item as MusicRowItem).videoId;
    const browseId = isTrack ? undefined : (item as MusicRowItem).browseId;

    if (videoId) {
      const trackToPlay: Track = isTrack
        ? (item as Track)
        : {
            id: videoId,
            title: item.title,
            artists: cleanArtistList((item as MusicRowItem).subtitle),
            thumbnailUrl: item.thumbnailUrl,
          };
      playTrack(trackToPlay);
    } else if (browseId && onOpenCollection) {
      onOpenCollection(browseId);
    }
  };

  if (!items || items.length === 0) return null;

  return (
    <section className={`w-full min-w-0 space-y-3.5 select-none ${className}`}>
      {/* Section Header with Left-Aligned Title and Right-Aligned Nav Controls */}
      <div className="flex items-center justify-between">
        <div className="min-w-0 pr-4">
          {strapline && (
            <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-0.5 truncate">
              {strapline}
            </p>
          )}
          <h2 className="text-lg font-bold text-white tracking-tight truncate">
            {title}
          </h2>
        </div>

        {/* Minimalist Horizontal Nav Buttons positioned at header right */}
        <div className="flex items-center space-x-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => handleScroll('left')}
            disabled={!canScrollLeft}
            aria-label={`Scroll ${title} backward`}
            title="Previous"
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center tactile-btn ${
              canScrollLeft
                ? 'liquid-pill text-white cursor-pointer'
                : 'bg-white/[0.04] text-neutral-600 opacity-30 cursor-not-allowed pointer-events-none'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleScroll('right')}
            disabled={!canScrollRight}
            aria-label={`Scroll ${title} forward`}
            title="Next"
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center tactile-btn ${
              canScrollRight
                ? 'liquid-pill text-white cursor-pointer'
                : 'bg-white/[0.04] text-neutral-600 opacity-30 cursor-not-allowed pointer-events-none'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Horizontally Scrollable Row with Hidden Scrollbar */}
      <div
        ref={rowRef}
        onScroll={checkScrollState}
        className="flex space-x-4 overflow-x-auto overflow-y-hidden no-scrollbar pb-3 pt-1 scroll-smooth w-full min-w-0"
        style={{
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
        }}
      >
        {items.map((item, idx) => {
          const isTrack = 'artists' in item && Array.isArray((item as Track).artists);
          const videoId = isTrack ? (item as Track).id : (item as MusicRowItem).videoId;
          const displayArtists = isTrack
            ? formatArtistNames((item as Track).artists)
            : cleanSubtitle((item as MusicRowItem).subtitle);

          const trackForEvents: Track | null = videoId
            ? isTrack
              ? (item as Track)
              : {
                  id: videoId,
                  title: item.title,
                  artists: cleanArtistList((item as MusicRowItem).subtitle),
                  thumbnailUrl: item.thumbnailUrl,
                }
            : null;

          return (
            <div
              key={`${item.id}-${idx}`}
              onContextMenu={(e) => {
                if (trackForEvents) openContextMenu(e, trackForEvents);
              }}
              onClick={() => handleItemClick(item)}
              className="group media-tile w-40 sm:w-44 flex-shrink-0 cursor-pointer flex flex-col space-y-2.5 relative select-none"
            >
              {/* Card Thumbnail with Specular Rim & Tactile Emerge Overlay */}
              <div 
                draggable={!!trackForEvents}
                onDragStart={(e) => {
                  if (trackForEvents) handleSongDragStart(e, trackForEvents);
                }}
                className="relative aspect-square w-full rounded-[13px] overflow-hidden bg-neutral-900 border border-white/[0.12] shadow-[0_12px_28px_-8px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.2)] group-hover:border-white/25 transition-[border-color,box-shadow] duration-200"
              >
                <SongImage
                  src={item.thumbnailUrl}
                  alt={item.title}
                  size="medium"
                  fallbackUrls={getFallbackThumbnails(item)}
                  trackTitle={item.title}
                  trackArtist={displayArtists}
                  trackId={videoId || item.id}
                  className="w-full h-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.06] pointer-events-none"
                />
                <div className="pointer-events-none absolute inset-0 rounded-[13px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity duration-200">
                  <div className="w-11 h-11 rounded-full bg-white/20 backdrop-blur-md border border-white/35 shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.45)] flex items-center justify-center transform scale-[0.92] group-hover:scale-100 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]">
                    <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                  </div>
                </div>
              </div>

              {/* Title & Sanitized Artist Subtitle */}
              <div className="flex flex-col min-w-0">
                <span className="text-[13px] font-semibold text-neutral-100 truncate group-hover:text-white transition-colors">
                  {item.title}
                </span>
                <span className="text-[11px] text-neutral-400 truncate mt-0.5">
                  {displayArtists}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
});
