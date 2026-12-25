import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { useActiveLyricIndex } from '../hooks/useActiveLyricIndex';
import { LineLyrCanvas, LyricsPresentationMode } from '../features/linelyr';
import { Mic2, X } from 'lucide-react';

interface LyricsModeToggleProps {
  mode: LyricsPresentationMode;
  onChange: (mode: LyricsPresentationMode) => void;
  compact?: boolean;
}

const LyricsModeToggle: React.FC<LyricsModeToggleProps> = ({
  mode,
  onChange,
  compact = false,
}) => (
  <div
    role="group"
    aria-label="Lyrics display mode"
    className="inline-flex items-center p-0.5 rounded-full bg-white/[0.06] border border-white/[0.1] backdrop-blur-md flex-shrink-0"
  >
    <button
      type="button"
      data-testid="lyrics-mode-standard"
      aria-pressed={mode === 'standard'}
      onClick={() => onChange('standard')}
      className={`rounded-full font-medium transition-colors duration-150 active:scale-[0.97] ${
        compact ? 'px-2.5 py-0.5 text-[10.5px]' : 'px-3 py-1 text-[11px]'
      } ${
        mode === 'standard'
          ? 'bg-white text-slate-950 shadow-sm font-semibold'
          : 'text-white/65 hover:text-white'
      }`}
    >
      Standard
    </button>
    <button
      type="button"
      data-testid="lyrics-mode-linelyr"
      aria-pressed={mode === 'linelyr'}
      onClick={() => onChange('linelyr')}
      className={`rounded-full font-medium transition-colors duration-150 active:scale-[0.97] ${
        compact ? 'px-2.5 py-0.5 text-[10.5px]' : 'px-3 py-1 text-[11px]'
      } ${
        mode === 'linelyr'
          ? 'bg-white text-slate-950 shadow-sm font-semibold'
          : 'text-white/65 hover:text-white'
      }`}
    >
      LineLyr
    </button>
  </div>
);

interface SyncedLyricsViewProps {
  onClose?: () => void;
  isOverlay?: boolean;
  isPanel?: boolean;
  variant?: 'default' | 'flowing';
  className?: string;
}

export const SyncedLyricsView: React.FC<SyncedLyricsViewProps> = ({
  onClose,
  isOverlay = false,
  isPanel = false,
  variant = 'default',
  className = '',
}) => {
  const {
    lyrics,
    plainLyrics,
    lyricsSyncMode,
    lyricsStatus,
    seek,
    currentTrack,
    isPlaying,
    settings,
    updateSettings,
    getAudioElement,
  } = usePlayer();

  const lyricsMode: LyricsPresentationMode =
    settings.lyricsMode === 'linelyr' ? 'linelyr' : 'standard';
  const isLineLyr = lyricsMode === 'linelyr';
  const trackArtist = currentTrack
    ? currentTrack.artists.map((a) => a.name).join(', ')
    : '';

  const handleModeChange = useCallback(
    (nextMode: LyricsPresentationMode) => {
      if (nextMode !== lyricsMode) {
        updateSettings({ lyricsMode: nextMode });
      }
    },
    [lyricsMode, updateSettings]
  );

  const { activeIndex, activeWordIndex } = useActiveLyricIndex({
    getAudioElement,
    lyrics,
    trackId: currentTrack?.id,
    enabled: !isLineLyr && lyrics.length > 0 && lyricsSyncMode !== 'plain',
  });

  const isFlowing = variant === 'flowing';
  const activeLineRef = useRef<HTMLParagraphElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const flowContentRef = useRef<HTMLDivElement | null>(null);
  const flowLineRefs = useRef<Map<number, HTMLParagraphElement>>(new Map());
  const [flowTranslateY, setFlowTranslateY] = useState(0);
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset scroll & user lock on track switch
  useEffect(() => {
    setIsUserScrolling(false);
    setFlowTranslateY(0);
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
    if (containerRef.current && !isFlowing) {
      containerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [currentTrack?.id, isFlowing]);

  // Clean up scroll timeout on unmount
  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const clampFlowY = useCallback((targetY: number) => {
    const container = containerRef.current;
    const content = flowContentRef.current;
    if (!container || !content) return 0;

    const containerHeight = container.clientHeight;
    const contentHeight = content.scrollHeight;
    const topAnchor = Math.round(containerHeight * 0.34);
    const minY = contentHeight > containerHeight
      ? -(contentHeight - containerHeight + Math.round(containerHeight * 0.25))
      : 0;
    return Math.max(minY, Math.min(topAnchor, targetY));
  }, []);

  const syncFlowPosition = useCallback(() => {
    if (!isFlowing || isUserScrolling || lyrics.length === 0) return;
    const container = containerRef.current;
    if (!container) return;

    const focalPoint = container.clientHeight * 0.38;
    if (activeIndex < 0) {
      setFlowTranslateY(clampFlowY(focalPoint * 0.55));
      return;
    }

    const activeEl = flowLineRefs.current.get(activeIndex);
    if (!activeEl) return;

    const desiredY = -(activeEl.offsetTop + activeEl.offsetHeight / 2 - focalPoint);
    setFlowTranslateY(clampFlowY(desiredY));
  }, [isFlowing, isUserScrolling, lyrics.length, activeIndex, clampFlowY]);

  useLayoutEffect(() => {
    if (isFlowing) {
      syncFlowPosition();
    }
  }, [isFlowing, syncFlowPosition]);

  useEffect(() => {
    if (!isFlowing) return;
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      syncFlowPosition();
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [isFlowing, syncFlowPosition]);

  // Standard scrollable panel auto-scroll when variant !== 'flowing'
  useEffect(() => {
    if (isFlowing) return;
    const container = containerRef.current;
    if (!container || isUserScrolling) return;

    if (activeIndex < 0) {
      if (lyrics.length > 0 && container.scrollTop > 0) {
        container.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    const activeLine = activeLineRef.current;
    if (!activeLine) return;

    const containerRect = container.getBoundingClientRect();
    const lineRect = activeLine.getBoundingClientRect();
    const currentScrollTop = container.scrollTop;
    const relativeLineTop = lineRect.top - containerRect.top + currentScrollTop;
    const targetScrollTop =
      relativeLineTop - container.clientHeight / 2 + activeLine.clientHeight / 2;

    container.scrollTo({
      top: Math.max(0, targetScrollTop),
      behavior: 'smooth',
    });
  }, [isFlowing, activeIndex, lyrics, isUserScrolling]);

  const handleUserWheel = (e: React.WheelEvent) => {
    if (lyrics.length === 0 || lyricsSyncMode === 'plain') return;
    setIsUserScrolling(true);
    if (isFlowing) {
      setFlowTranslateY((prev) => clampFlowY(prev - e.deltaY * 0.85));
    }
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      setIsUserScrolling(false);
    }, 3500);
  };

  const handleLineClick = (time: number) => {
    seek(time);
    setIsUserScrolling(false);
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
  };

  const headerLabel =
    lyricsSyncMode === 'word'
      ? 'Word-Synced Lyrics'
      : lyricsSyncMode === 'line'
      ? 'Synced Lyrics'
      : lyricsSyncMode === 'plain' || plainLyrics
      ? 'Lyrics (Unsynchronized)'
      : 'Lyrics';

  // ============================================================================
  // IMMERSIVE FLOWING LYRICS VIEWPORT (Panel-free borderless flow beside player)
  // ============================================================================
  if (isFlowing) {
    return (
      <div
        className={`h-full w-full flex flex-col min-h-0 select-none overflow-hidden relative ${className}`}
        aria-label="Flowing Synced Lyrics"
      >
        {/* Minimal subtle header badge + Mode toggle + Sync pill */}
        <div className="flex items-center justify-between gap-2 pb-3 flex-shrink-0 z-20">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/[0.08] text-[11px] font-medium text-white/65 tracking-wide min-w-0">
            <Mic2 className="w-3.5 h-3.5 text-white/75 flex-shrink-0" />
            <span className="truncate">{headerLabel}</span>
          </div>

          <div className="flex items-center space-x-2 flex-shrink-0">
            {!isLineLyr && isUserScrolling && lyrics.length > 0 && lyricsSyncMode !== 'plain' && (
              <button
                onClick={() => {
                  setIsUserScrolling(false);
                  if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
                }}
                className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-white shadow-lg transition-all"
              >
                Sync to playing line
              </button>
            )}
            <LyricsModeToggle mode={lyricsMode} onChange={handleModeChange} />
            {onClose && (
              <button
                onClick={onClose}
                className="p-1.5 rounded-full text-white/50 hover:text-white hover:bg-white/[0.08] transition-colors"
                aria-label="Close lyrics"
                title="Close Lyrics"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Continuous Vertical Flowing Viewport or LineLyr Spatial Constellation */}
        {isLineLyr ? (
          <div className="flex-1 min-h-0 relative overflow-hidden">
            <LineLyrCanvas
              variant="flowing"
              lyrics={lyrics}
              plainLyrics={plainLyrics ?? undefined}
              syncMode={lyricsSyncMode}
              lyricsStatus={lyricsStatus}
              trackId={currentTrack?.id}
              trackTitle={currentTrack?.title}
              trackArtist={trackArtist}
              isPlaying={isPlaying}
              getAudioElement={getAudioElement}
              onSeek={seek}
              className="w-full h-full"
            />
          </div>
        ) : (
        <div
          ref={containerRef}
          onWheel={handleUserWheel}
          className="flex-1 min-h-0 relative overflow-hidden"
          style={
            lyrics.length > 0 && lyricsSyncMode !== 'plain'
              ? {
                  WebkitMaskImage:
                    'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.65) 11%, black 22%, black 76%, rgba(0,0,0,0.55) 90%, transparent 100%)',
                  maskImage:
                    'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.65) 11%, black 22%, black 76%, rgba(0,0,0,0.55) 90%, transparent 100%)',
                }
              : undefined
          }
        >
          {lyricsStatus === 'loading' && lyrics.length === 0 && !plainLyrics ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-white/60 space-y-3">
              <div className="w-6 h-6 border-2 border-white/70 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-medium tracking-wide">Loading synchronized lyrics...</p>
            </div>
          ) : lyrics.length > 0 && lyricsSyncMode !== 'plain' ? (
            <div
              ref={flowContentRef}
              className="space-y-6 py-10 pr-4 will-change-transform"
              style={{
                transform: `translate3d(0, ${flowTranslateY}px, 0)`,
                transition: isUserScrolling
                  ? 'none'
                  : 'transform 540ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {lyrics.map((line, index) => {
                if (line.isBreak) {
                  const isActiveBreak = index === activeIndex;
                  return (
                    <div
                      key={`break-${line.time}-${index}`}
                      ref={(el) => {
                        if (el) flowLineRefs.current.set(index, el as any);
                        else flowLineRefs.current.delete(index);
                      }}
                      className={`py-2 flex items-center space-x-2 transition-opacity duration-300 ${
                        isActiveBreak ? 'opacity-80' : 'opacity-25'
                      }`}
                      aria-hidden="true"
                    >
                      <span className="w-2 h-2 rounded-full bg-white/80 animate-pulse" />
                      <span className="w-2 h-2 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: '160ms' }} />
                      <span className="w-2 h-2 rounded-full bg-white/40 animate-pulse" style={{ animationDelay: '320ms' }} />
                    </div>
                  );
                }

                const isActive = index === activeIndex;
                const distance = activeIndex >= 0 ? Math.abs(index - activeIndex) : index;
                const hasWords = Boolean(line.words && line.words.length > 0);
                const opacityClass = isActive
                  ? 'opacity-100 text-white scale-[1.03] drop-shadow-[0_4px_18px_rgba(0,0,0,0.55)]'
                  : distance === 1
                  ? 'opacity-55 text-white/80 hover:opacity-85 scale-100'
                  : distance === 2
                  ? 'opacity-32 text-white/70 hover:opacity-75 scale-100'
                  : 'opacity-16 text-white/60 hover:opacity-65 scale-100';

                return (
                  <p
                    key={`${line.time}-${index}`}
                    ref={(el) => {
                      if (el) flowLineRefs.current.set(index, el);
                      else flowLineRefs.current.delete(index);
                    }}
                    onClick={() => handleLineClick(line.time)}
                    className={`origin-left cursor-pointer font-bold text-2xl sm:text-[26px] md:text-[28px] leading-[1.32] tracking-[-0.015em] transition-[transform,opacity,color] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isActive ? 'font-extrabold' : ''
                    } ${opacityClass}`}
                  >
                    {hasWords && isActive
                      ? line.words!.map((word, wIdx) => {
                          const wordLit = wIdx <= activeWordIndex;
                          return (
                            <span
                              key={`${wIdx}-${word.time}`}
                              className={`transition-colors duration-150 ${
                                wordLit ? 'text-white' : 'text-white/40'
                              }`}
                            >
                              {word.text}
                            </span>
                          );
                        })
                      : line.text}
                  </p>
                );
              })}
            </div>
          ) : plainLyrics ? (
            <div className="h-full overflow-y-auto overflow-x-hidden custom-scrollbar pr-4 py-6 space-y-4">
              <div className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-semibold text-white/60 uppercase tracking-wider">
                Plain Lyrics • Unsynchronized
              </div>
              <div className="whitespace-pre-wrap text-lg sm:text-xl text-white/80 leading-relaxed font-medium">
                {plainLyrics}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-white/50 space-y-2.5">
              <Mic2 className="w-8 h-8 opacity-35 text-white/50" />
              <p className="text-sm font-medium text-white/75">No verified lyrics available for this track</p>
              <span className="text-xs text-white/45 truncate max-w-[260px]">
                {currentTrack?.title}
              </span>
            </div>
          )}
        </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // DEFAULT PANEL / OVERLAY MODE (RightSideWorkspace & FounderSpecialPlayer)
  // ============================================================================
  return (
    <div
      className={`h-full flex flex-col min-h-0 select-none overflow-hidden relative ${
        isOverlay
          ? 'w-full h-full p-8'
          : isPanel
          ? 'w-full h-full p-4'
          : 'w-80 h-full p-4 border-l border-white/[0.08] liquid-glass-subtle'
      } ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.06] flex-shrink-0">
        <div className="flex items-center space-x-2 min-w-0">
          <Mic2 className="w-4 h-4 text-accent flex-shrink-0" />
          <span className="text-xs font-semibold text-neutral-300 uppercase tracking-wider truncate">
            {headerLabel}
          </span>
        </div>
        <div className="flex items-center space-x-1.5 flex-shrink-0">
          <LyricsModeToggle mode={lyricsMode} onChange={handleModeChange} compact />
          {onClose && (
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors flex-shrink-0"
              aria-label="Close lyrics"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Sync to playing line pill when user scrolls manually */}
      {!isLineLyr && isUserScrolling && lyrics.length > 0 && (
        <button
          onClick={() => {
            setIsUserScrolling(false);
            if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
          }}
          className="absolute top-14 right-4 z-20 px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-white shadow-lg transition-all"
        >
          Sync to playing line
        </button>
      )}

      {/* Lyrics Area */}
      {isLineLyr ? (
        <div className="flex-1 min-h-0 relative overflow-hidden">
          <LineLyrCanvas
            variant="panel"
            lyrics={lyrics}
            plainLyrics={plainLyrics ?? undefined}
            syncMode={lyricsSyncMode}
            lyricsStatus={lyricsStatus}
            trackId={currentTrack?.id}
            trackTitle={currentTrack?.title}
            trackArtist={trackArtist}
            isPlaying={isPlaying}
            getAudioElement={getAudioElement}
            onSeek={seek}
            className="w-full h-full"
          />
        </div>
      ) : (
      <div
        ref={containerRef}
        onWheel={handleUserWheel}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain py-12 space-y-5 pr-2"
      >
        {lyricsStatus === 'loading' && lyrics.length === 0 && !plainLyrics ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-neutral-400 space-y-3">
            <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-medium">Searching for verified lyrics...</p>
          </div>
        ) : lyrics.length > 0 ? (
          lyrics.map((line, index) => {
            if (line.isBreak) {
              return (
                <div
                  key={`break-${line.time}-${index}`}
                  className="py-1 flex items-center space-x-1.5 opacity-25"
                  aria-hidden="true"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white/70" />
                  <span className="w-1.5 h-1.5 rounded-full bg-white/50" />
                  <span className="w-1.5 h-1.5 rounded-full bg-white/30" />
                </div>
              );
            }

            const isActive = index === activeIndex;
            const hasWords = Boolean(line.words && line.words.length > 0);

            return (
              <p
                key={`${line.time}-${index}`}
                ref={isActive ? activeLineRef : null}
                onClick={() => handleLineClick(line.time)}
                className={`transition-[transform,opacity,color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] cursor-pointer font-bold leading-relaxed origin-left ${
                  isOverlay ? 'text-2xl md:text-3xl' : 'text-base'
                } ${
                  isActive
                    ? 'text-white scale-[1.03] translate-x-1 font-extrabold drop-shadow-[0_2px_12px_rgba(255,255,255,0.2)]'
                    : 'text-neutral-400/70 hover:text-neutral-200'
                }`}
              >
                {hasWords && isActive
                  ? line.words!.map((word, wIdx) => {
                      const wordLit = wIdx <= activeWordIndex;
                      return (
                        <span
                          key={`${wIdx}-${word.time}`}
                          className={`transition-colors duration-150 ${
                            wordLit ? 'text-white' : 'text-white/45'
                          }`}
                        >
                          {word.text}
                        </span>
                      );
                    })
                  : line.text}
              </p>
            );
          })
        ) : plainLyrics ? (
          <div className="space-y-4">
            <div className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
              Plain Lyrics • Unsynchronized
            </div>
            <div className="whitespace-pre-wrap text-sm text-neutral-300 leading-relaxed font-medium">
              {plainLyrics}
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-neutral-500 space-y-2">
            <Mic2 className="w-8 h-8 opacity-30 text-neutral-400" />
            <p className="text-xs font-medium">No verified lyrics available for this track</p>
            <span className="text-[10px] text-neutral-600 truncate max-w-[200px]">
              {currentTrack?.title}
            </span>
          </div>
        )}
      </div>
      )}
    </div>
  );
};
