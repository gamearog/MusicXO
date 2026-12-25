import React, { useState, useRef } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { ListMusic, Trash2, X, Play, GripVertical } from 'lucide-react';
import { SongImage } from './SongImage';
import { Track } from '../types/music';
import { formatArtistNames } from '../utils/artist';

interface QueueDrawerProps {
  onClose: () => void;
  isPanel?: boolean;
  className?: string;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({ onClose, isPanel = false, className = '' }) => {
  const {
    queue,
    queueIndex,
    currentTrack,
    playQueueIndex,
    removeFromQueue,
    insertIntoQueue,
    reorderQueue,
  } = usePlayer();

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const isDraggingRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);

  const upcomingCount = Math.max(0, queue.length - 1 - queueIndex);

  // 1. Dragging an existing queue item
  const handleItemDragStart = (e: React.DragEvent, index: number, track: Track) => {
    e.stopPropagation();
    isDraggingRef.current = true;
    setDraggedIndex(index);
    e.dataTransfer.setData('echo/queue-index', String(index));
    e.dataTransfer.setData('application/json', JSON.stringify(track));
    e.dataTransfer.setData('text/plain', track.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleItemDragEnd = (e: React.DragEvent) => {
    e.stopPropagation();
    setDraggedIndex(null);
    setDropIndex(null);
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 120);
  };

  // 2. Dragging over an item calculates exact insertion index (above or below item)
  const handleItemDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = draggedIndex !== null ? 'move' : 'copy';

    const rect = e.currentTarget.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    const target = e.clientY < midY ? index : index + 1;

    if (dropIndex !== target) {
      setDropIndex(target);
    }
  };

  // 3. Container drag over (for padding/space above first item or below last item)
  const handleContainerDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = draggedIndex !== null ? 'move' : 'copy';

    if (queue.length === 0) {
      if (dropIndex !== 0) setDropIndex(0);
      return;
    }

    if (listRef.current) {
      const rect = listRef.current.getBoundingClientRect();
      if (e.clientY <= rect.top + 30) {
        if (dropIndex !== 0) setDropIndex(0);
      } else if (e.clientY >= rect.bottom - 40) {
        if (dropIndex !== queue.length) setDropIndex(queue.length);
      }
    }
  };

  const handleContainerDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setDropIndex(null);
    }
  };

  // 4. Drop handler for both internal reorder and external insertions
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const targetIndex = dropIndex ?? queue.length;
    setDropIndex(null);
    setDraggedIndex(null);
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 120);

    try {
      // Check if this is an internal reorder of an existing item
      const queueIdxStr = e.dataTransfer.getData('echo/queue-index');
      if (queueIdxStr !== '') {
        const fromIdx = parseInt(queueIdxStr, 10);
        if (!isNaN(fromIdx) && fromIdx >= 0 && fromIdx < queue.length) {
          let finalTarget = targetIndex;
          if (fromIdx < finalTarget) {
            finalTarget = finalTarget - 1;
          }
          if (fromIdx !== finalTarget) {
            reorderQueue(fromIdx, finalTarget);
          }
          return;
        }
      }

      // External song drop (from Home, Search, Explore, Library, Collection, etc.)
      const data = e.dataTransfer.getData('application/json');
      if (data) {
        const track = JSON.parse(data) as Track;
        if (track && track.id && track.title) {
          insertIntoQueue(track, targetIndex);
        }
      }
    } catch (err) {
      console.warn('Queue drop error:', err);
    }
  };

  // Keyboard accessibility for reordering
  const handleItemKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.altKey && e.key === 'ArrowUp') {
      e.preventDefault();
      if (index > 0) {
        reorderQueue(index, index - 1);
      }
    } else if (e.altKey && e.key === 'ArrowDown') {
      e.preventDefault();
      if (index < queue.length - 1) {
        reorderQueue(index, index + 1);
      }
    }
  };

  return (
    <div
      onDragOver={handleContainerDragOver}
      onDragLeave={handleContainerDragLeave}
      onDrop={handleDrop}
      className={`relative ${isPanel ? 'w-full' : 'w-80 border-l border-white/[0.1] acrylic-panel'} h-full flex flex-col p-4 select-none z-30 transition-colors ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] flex-shrink-0">
        <div className="flex items-center space-x-2">
          <ListMusic className="w-4 h-4 text-accent" />
          <span className="text-xs font-semibold text-neutral-200 uppercase tracking-wider">
            Up Next Queue
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-accent/20 text-accent font-mono font-medium">
            {upcomingCount} upcoming
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors"
          title="Close queue"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Queue Items with Dynamic Insertion Indicator */}
      <div
        ref={listRef}
        className="flex-1 overflow-y-auto py-3 space-y-1.5 pr-1"
      >
        {/* Insertion Indicator at Position 0 (Top of Queue) */}
        {dropIndex === 0 && (
          <div className="relative py-2 my-1 z-30 pointer-events-none animate-in fade-in duration-100 flex items-center justify-center">
            <div className="w-full flex items-center px-1">
              <div className="h-[1px] flex-1 bg-white/20" />
              <span className="px-2.5 py-0.5 text-[9px] font-semibold text-neutral-300 uppercase tracking-widest bg-neutral-900/95 rounded border border-white/15 mx-2 select-none shadow-sm">
                Insert at top
              </span>
              <div className="h-[1px] flex-1 bg-white/20" />
            </div>
          </div>
        )}

        {queue.map((track, idx) => {
          const isCurrent = idx === queueIndex || track.id === currentTrack?.id;
          const isPast = idx < queueIndex;
          const isDragged = draggedIndex === idx;

          return (
            <React.Fragment key={`${track.id}-${idx}`}>
              <div
                draggable
                onDragStart={(e) => handleItemDragStart(e, idx, track)}
                onDragEnd={handleItemDragEnd}
                onDragOver={(e) => handleItemDragOver(e, idx)}
                onKeyDown={(e) => handleItemKeyDown(e, idx)}
                tabIndex={0}
                role="listitem"
                aria-label={`${track.title} by ${formatArtistNames(track.artists)}, position ${idx + 1} of ${queue.length}. Press Alt+Up or Alt+Down to reorder.`}
                className={`group flex items-center justify-between p-2 rounded-xl transition-all cursor-grab active:cursor-grabbing ${
                  isDragged
                    ? 'opacity-40 scale-[0.98] border border-white/20 bg-white/10'
                    : isCurrent
                    ? 'bg-white/10 border border-white/20'
                    : isPast
                    ? 'opacity-40 hover:opacity-80 hover:bg-white/[0.04] border border-transparent'
                    : 'hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                {/* Drag Handle Grip Icon */}
                <GripVertical className="w-3.5 h-3.5 text-neutral-500 opacity-0 group-hover:opacity-80 transition-opacity flex-shrink-0 mr-1.5" />

                <div
                  onClick={() => {
                    if (!isDraggingRef.current) {
                      playQueueIndex(idx);
                    }
                  }}
                  className="flex items-center space-x-2.5 min-w-0 flex-1 cursor-pointer"
                >
                  <div className="relative w-9 h-9 rounded-[9px] overflow-hidden flex-shrink-0 border border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] bg-neutral-900">
                    <SongImage
                      src={track.thumbnailUrl}
                      alt={track.title}
                      size="small"
                      className="w-full h-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 rounded-[9px] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]" />
                    {isCurrent && (
                      <div className="absolute inset-0 bg-accent/50 flex items-center justify-center">
                        <Play className="w-3.5 h-3.5 text-white fill-white" />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col min-w-0 pr-1">
                    <span className={`text-xs font-medium truncate ${isCurrent ? 'text-accent font-semibold' : 'text-neutral-200'}`}>
                      {track.title}
                    </span>
                    <span className="text-[10px] text-neutral-400 truncate">
                      {formatArtistNames(track.artists)}
                    </span>
                  </div>
                </div>

                {!isCurrent && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromQueue(idx);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-neutral-500 hover:text-red-400 transition-opacity"
                    title="Remove from queue"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Insertion Indicator below this item (target = idx + 1) */}
              {dropIndex === idx + 1 && (
                <div className="relative py-2 my-1 z-30 pointer-events-none animate-in fade-in duration-100 flex items-center justify-center">
                  <div className="w-full flex items-center px-1">
                    <div className="h-[1px] flex-1 bg-white/20" />
                    <span className="px-2.5 py-0.5 text-[9px] font-semibold text-neutral-300 uppercase tracking-widest bg-neutral-900/95 rounded border border-white/15 mx-2 select-none shadow-sm">
                      {idx + 1 === queue.length ? 'Insert at end' : 'Insert here'}
                    </span>
                    <div className="h-[1px] flex-1 bg-white/20" />
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })}

        {queue.length === 0 && (
          <div
            className={`flex flex-col items-center justify-center py-16 text-center space-y-2 rounded-2xl border-2 border-dashed transition-colors ${
              dropIndex !== null ? 'border-accent bg-accent/10' : 'border-white/10'
            }`}
          >
            <ListMusic className="w-8 h-8 text-neutral-500" />
            <p className="text-xs text-neutral-300 font-medium">Queue is currently empty</p>
            <p className="text-[11px] text-neutral-500">Drag any song here to add</p>
          </div>
        )}
      </div>
    </div>
  );
};
