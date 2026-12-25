import React, { useState, useEffect } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { SyncedLyricsView } from './SyncedLyricsView';
import { QueueDrawer } from './QueueDrawer';
import { 
  extractFounderSpecialPalette, 
  DEFAULT_FOUNDER_PALETTE, 
  FounderSpecialPalette 
} from '../services/colorExtractor';

interface RightSideWorkspaceProps {
  className?: string;
}

/**
 * Unified RightSideWorkspace container
 * Manages the layout between Synced Lyrics (Top ~50%) and Up Next Queue (Bottom ~50%)
 * when both are open, or 100% height when either is open individually.
 * Seamlessly adapts to the Founder Special color environment when active.
 */
export const RightSideWorkspace: React.FC<RightSideWorkspaceProps> = ({ className = '' }) => {
  const { isLyricsOpen, isQueueOpen, toggleLyrics, toggleQueue, settings, currentTrack } = usePlayer();

  const isOpen = isLyricsOpen || isQueueOpen;
  const isBoth = isLyricsOpen && isQueueOpen;
  const isFounderSpecial = settings.playerTheme === 'founder_special';

  const [themePalette, setThemePalette] = useState<FounderSpecialPalette>(DEFAULT_FOUNDER_PALETTE);

  useEffect(() => {
    if (isFounderSpecial && currentTrack?.thumbnailUrl) {
      extractFounderSpecialPalette(currentTrack.thumbnailUrl).then(setThemePalette);
    }
  }, [isFounderSpecial, currentTrack?.thumbnailUrl]);

  return (
    <aside
      className={`h-full flex-shrink-0 transition-[width,opacity,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] z-20 overflow-hidden flex flex-col select-none ${
        isOpen
          ? 'w-80 sm:w-88 md:w-96 opacity-100 translate-x-0'
          : 'w-0 opacity-0 translate-x-8 pointer-events-none'
      } ${className}`}
      aria-label="Right Workspace"
    >
      <div 
        className={`w-80 sm:w-88 md:w-96 h-full flex flex-col overflow-hidden transition-[border-color,background-color] duration-300 ${
          isFounderSpecial
            ? 'rounded-2xl border shadow-xl'
            : 'liquid-glass border-l border-white/15'
        }`}
        style={isFounderSpecial ? {
          background: themePalette.panelLinear || themePalette.panelGradient,
          borderColor: themePalette.panelBorder,
        } : undefined}
      >
        {/* Upper Section: Synced Lyrics (Top ~50% when both open, 100% when only Lyrics open) */}
        <div
          className={`transition-[height,opacity] duration-300 ease-[cubic-bezier(0.25,1,0.5,1)] flex flex-col overflow-hidden min-h-0 ${
            !isLyricsOpen
              ? 'h-0 opacity-0 pointer-events-none'
              : isBoth
              ? 'h-1/2 opacity-100 border-b border-white/10'
              : 'h-full opacity-100'
          }`}
        >
          {isLyricsOpen && (
            <SyncedLyricsView
              isPanel
              onClose={toggleLyrics}
              className="w-full h-full border-l-0 bg-transparent"
            />
          )}
        </div>

        {/* Lower Section: Up Next Queue (Bottom ~50% when both open, 100% when only Queue open) */}
        <div
          className={`transition-[height,opacity] duration-300 ease-[cubic-bezier(0.25,1,0.5,1)] flex flex-col overflow-hidden min-h-0 ${
            !isQueueOpen
              ? 'h-0 opacity-0 pointer-events-none'
              : isBoth
              ? 'h-1/2 opacity-100'
              : 'h-full opacity-100'
          }`}
        >
          {isQueueOpen && (
            <QueueDrawer
              isPanel
              onClose={toggleQueue}
              className="w-full h-full border-l-0 bg-transparent"
            />
          )}
        </div>
      </div>
    </aside>
  );
};
