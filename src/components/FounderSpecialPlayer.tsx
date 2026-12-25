import React, { useState, useRef, useEffect } from 'react';
import { 
  ChevronDown, Play, Pause, SkipBack, SkipForward, MoreVertical, ListMusic, Mic2 
} from 'lucide-react';
import { usePlayer, usePlayerTime } from '../context/PlayerContext';
import { getHighResThumbnail } from '../utils/thumbnail';
import { formatArtistNames } from '../utils/artist';
import { PlayerSettingsMenu } from './PlayerSettingsMenu';
import { RightSideWorkspace } from './RightSideWorkspace';
import { 
  extractFounderSpecialPalette, 
  DEFAULT_FOUNDER_PALETTE, 
  FounderSpecialPalette 
} from '../services/colorExtractor';
import { MUSICXO_LOGO_DATA_URL } from '../assets/logo';

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export const FounderSpecialPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    duration,
    setExpandedPlayer,
    togglePlay,
    seek,
    next,
    prev,
    toggleQueue,
    isQueueOpen,
    toggleLyrics,
    isLyricsOpen,
    lyrics,
    plainLyrics,
  } = usePlayer();

  const liveTime = usePlayerTime();
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const [palette, setPalette] = useState<FounderSpecialPalette>(DEFAULT_FOUNDER_PALETTE);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  // Extract restrained, non-glowing theme palette from artwork on track change
  useEffect(() => {
    if (currentTrack?.thumbnailUrl) {
      extractFounderSpecialPalette(currentTrack.thumbnailUrl).then(setPalette);
    }
  }, [currentTrack?.thumbnailUrl]);

  if (!currentTrack) return null;

  const hasLyrics = (lyrics && lyrics.length > 0) || Boolean(plainLyrics);

  // Real playback progress between 0 and 1
  const activeTime = isScrubbing && scrubTime !== null ? scrubTime : liveTime;
  const progress = duration > 0 ? Math.min(1, Math.max(0, activeTime / duration)) : 0;

  // Physical tonearm angular range:
  // Rest position (not playing): parked outside the vinyl disc (-14 deg)
  // 0% playback (start): sits on the outer lead-in groove of the vinyl disc (+8 deg)
  // 100% playback (end): sits at the inner run-out groove near the center label (+28 deg)
  // Progress increases -> tonearm moves smoothly inward toward the center of the vinyl disc
  const restAngle = -14;
  const startAngle = 8;
  const endAngle = 28;
  const playingAngle = startAngle + (endAngle - startAngle) * progress;
  const tonearmAngle = (isPlaying || isScrubbing) ? playingAngle : (progress > 0 ? playingAngle : restAngle);

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setScrubTime(val);
  };

  const handleSeekCommit = () => {
    if (scrubTime !== null) {
      seek(scrubTime);
    }
    setIsScrubbing(false);
    setScrubTime(null);
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex flex-col select-none overflow-hidden animate-in fade-in duration-300 p-[3px]"
      style={{
        background: palette.backgroundLinear
      }}
    >
      {/* Top Header: Collapse Control & Queue Toggle */}
      <div className="relative z-20 h-14 sm:h-16 w-full flex items-center justify-between px-6 sm:px-8 flex-shrink-0">
        <button
          onClick={() => setExpandedPlayer(false)}
          className="p-2.5 rounded-full bg-black/20 hover:bg-black/35 text-white/80 hover:text-white transition-all border border-white/10 shadow-sm"
          title="Collapse Player"
          aria-label="Collapse Player"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        {/* Minimalist Founder Special Badge */}
        <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-black/20 border border-white/10">
          <img src={MUSICXO_LOGO_DATA_URL} alt="musicXO" className="w-3.5 h-3.5 object-contain" />
          <span className="text-[11px] font-semibold text-white/80 tracking-[0.2em] uppercase">
            Founder Special
          </span>
        </div>

        {/* Right Header: Lyrics & Queue Toggles */}
        <div className="flex items-center space-x-2.5">
          {hasLyrics && (
            <button
              onClick={toggleLyrics}
              className={`p-2.5 rounded-full transition-all border border-white/10 shadow-sm ${
                isLyricsOpen
                  ? 'bg-white text-black border-white shadow-md'
                  : 'bg-black/20 hover:bg-black/35 text-white/80 hover:text-white'
              }`}
              title={isLyricsOpen ? "Close Lyrics" : "Open Synced Lyrics"}
              aria-label="Toggle Lyrics"
            >
              <Mic2 className="w-5 h-5" />
            </button>
          )}

          <button
            onClick={toggleQueue}
            className={`p-2.5 rounded-full transition-all border border-white/10 shadow-sm ${
              isQueueOpen
                ? 'bg-white text-black border-white shadow-md'
                : 'bg-black/20 hover:bg-black/35 text-white/80 hover:text-white'
            }`}
            title={isQueueOpen ? "Close Queue" : "Open Up Next Queue"}
            aria-label="Toggle Queue"
          >
            <ListMusic className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Workspace: Centered Vinyl Player (Block A above Block B) + Right-Side Workspace */}
      <div className="relative z-10 flex-1 flex w-full min-h-0 overflow-hidden">
        {/* Main Landscape Player Region: dynamically constrained to never leave safe area, strictly zero page scroll */}
        <div className="flex-1 flex flex-col items-center justify-center p-2 sm:p-3 md:p-4 min-w-0 min-h-0 overflow-hidden">
          <div className="flex flex-col items-center justify-center gap-2.5 sm:gap-3.5 md:gap-4 w-full max-h-full min-h-0 py-1">
            
            {/* BLOCK A: Physical Turntable Deck (Visually sits ABOVE Block B) */}
            <div 
              className="relative w-[min(350px,78vw,39vh)] h-[min(350px,78vw,39vh)] aspect-square rounded-[28px] sm:rounded-[36px] p-4 sm:p-5 flex items-center justify-center flex-shrink-0 border border-white/60 z-10 isolate"
              style={{
                backgroundColor: '#F3EFE7',
                boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.4), 0 6px 14px -4px rgba(0, 0, 0, 0.22), inset 0 2px 2px rgba(255, 255, 255, 0.9), inset 0 -2px 4px rgba(0, 0, 0, 0.05)',
              }}
            >
              {/* Recessed turntable well depression */}
              <div 
                className="absolute inset-3 sm:inset-4 rounded-[26px] sm:rounded-[32px] pointer-events-none z-0"
                style={{
                  boxShadow: 'inset 0 3px 8px rgba(0, 0, 0, 0.06)'
                }}
              />

              {/* Fixed Tonearm Pivot Base Ring (Upper Right Corner) */}
              <div 
                className="absolute top-4 right-4 sm:top-5 sm:right-5 w-14 h-14 sm:w-16 sm:h-16 rounded-full border border-neutral-300/80 bg-neutral-200/40 flex items-center justify-center z-[10] pointer-events-none shadow-[inset_0_2px_4px_rgba(0,0,0,0.1)]"
                style={{ zIndex: 10 }}
              >
                {/* Fixed mounting ring & pivot depression */}
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-neutral-300/90 border border-neutral-400 shadow-inner flex items-center justify-center">
                  <div className="w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-full bg-[#1f1d1b] border border-white/20 shadow-md" />
                </div>
              </div>

              {/* Physical Vinyl Record Platter (Layered below the tonearm) */}
              <div 
                className="relative w-[min(250px,56vw,28vh)] h-[min(250px,56vw,28vh)] rounded-full overflow-hidden flex items-center justify-center z-[1]"
                style={{
                  zIndex: 1,
                  backgroundColor: '#121212',
                  boxShadow: '0 16px 36px -6px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.08), inset 0 0 0 2px rgba(0, 0, 0, 0.9)',
                }}
              >
                {/* Rotating Vinyl Disc Group */}
                <div 
                  className="w-full h-full rounded-full flex items-center justify-center relative"
                  style={{
                    animation: 'spin-vinyl 20s linear infinite',
                    animationPlayState: isPlaying ? 'running' : 'paused',
                  }}
                >
                  {/* Subtle concentric physical grooves */}
                  <div 
                    className="absolute inset-0 rounded-full pointer-events-none"
                    style={{
                      background: 'repeating-radial-gradient(circle at center, #141414 0px, #141414 2px, #1c1c1c 3px, #0e0e0e 4px)',
                      opacity: 0.95
                    }}
                  />

                  {/* Concentric groove depth rings */}
                  <div className="absolute inset-2.5 rounded-full border border-white/[0.04] pointer-events-none" />
                  <div className="absolute inset-5 rounded-full border border-black/80 pointer-events-none" />
                  <div className="absolute inset-8 rounded-full border border-white/[0.03] pointer-events-none" />
                  <div className="absolute inset-11 rounded-full border border-black/70 pointer-events-none" />

                  {/* Realistic anisotropic vinyl sheen reflections */}
                  <div 
                    className="absolute inset-0 rounded-full pointer-events-none opacity-25"
                    style={{
                      background: 'conic-gradient(from 45deg at 50% 50%, transparent 0deg, rgba(255,255,255,0.2) 30deg, transparent 70deg, transparent 180deg, rgba(255,255,255,0.2) 210deg, transparent 250deg)'
                    }}
                  />

                  {/* Center Label: Album Artwork Disc (~52% radius) */}
                  <div 
                    className="relative w-[min(130px,29vw,14.5vh)] h-[min(130px,29vw,14.5vh)] rounded-full overflow-hidden shadow-md border-2 border-black/80 flex items-center justify-center z-[2]"
                    style={{
                      zIndex: 2,
                      boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.1), inset 0 0 12px rgba(0, 0, 0, 0.6)'
                    }}
                  >
                    <img
                      src={getHighResThumbnail(currentTrack.thumbnailUrl)}
                      alt={currentTrack.title}
                      className="w-full h-full object-cover select-none pointer-events-none"
                      draggable={false}
                    />
                    
                    {/* Center spindle hole with silver/dark rim */}
                    <div className="absolute w-3 h-3 rounded-full bg-[#181615] border border-neutral-400/80 shadow-[inset_0_1px_2px_rgba(0,0,0,0.8)]" />
                  </div>
                </div>
              </div>

              {/* Single Connected Physical Tonearm Assembly:
                  Layered strictly ABOVE the vinyl platter (z-[50]) so it moves on top of the record.
                  Pivot gimbal, counterweight, chrome wand, and angled cartridge rotate as a single physical unit around center (50% 50%).
              */}
              <div 
                className="absolute top-4 right-4 sm:top-5 sm:right-5 w-14 h-14 sm:w-16 sm:h-16 z-[50] pointer-events-none overflow-visible"
                style={{
                  zIndex: 50,
                  transformOrigin: '50% 50%',
                  transform: `rotate(${tonearmAngle}deg) translateZ(0)`,
                  transition: isScrubbing ? 'none' : 'transform 0.4s cubic-bezier(0.25, 1, 0.5, 1)',
                  filter: 'drop-shadow(3px 12px 10px rgba(0, 0, 0, 0.5))',
                }}
              >
                {/* 1. Gimbal Bearing Collar right at pivot center (50% 50%) */}
                <div 
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-gradient-to-b from-neutral-200 via-neutral-400 to-neutral-600 border border-neutral-500 shadow-md flex items-center justify-center z-[10]"
                  style={{ zIndex: 10 }}
                >
                  <div className="w-2.5 h-2.5 rounded-full bg-[#181615] border border-neutral-400" />
                </div>

                {/* 2. Rear Counterweight Cylinder extending upward/backward */}
                <div 
                  className="absolute left-1/2 -translate-x-1/2 top-[-16px] sm:top-[-18px] w-5 h-5.5 sm:w-6 sm:h-6 rounded-xs bg-gradient-to-r from-neutral-800 via-neutral-600 to-neutral-800 border border-neutral-700 shadow-md flex flex-col justify-around py-0.5 z-[10]"
                  style={{ zIndex: 10 }}
                >
                  <div className="w-full h-0.5 bg-neutral-400/40" />
                  <div className="w-full h-0.5 bg-neutral-400/40" />
                </div>

                {/* 3. Satin Chrome Straight Metallic Arm Wand extending directly from gimbal */}
                <div 
                  className="absolute left-1/2 -translate-x-1/2 top-1/2 w-[3.5px] h-36 sm:h-40 md:h-44 rounded-full z-[20]"
                  style={{
                    zIndex: 20,
                    background: 'linear-gradient(90deg, #b0b4b8 0%, #ffffff 40%, #7d8288 100%)',
                    boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.8), 1px 2px 4px rgba(0, 0, 0, 0.4)'
                  }}
                />

                {/* 4. Headshell & Cartridge attached seamlessly to wand tip, offset inward to track record groove */}
                <div 
                  className="absolute left-1/2 top-[calc(50%+142px)] sm:top-[calc(50%+158px)] md:top-[calc(50%+174px)] -translate-x-1/2 w-4.5 h-10 bg-[#1a1918] rounded-xs border border-neutral-600/70 shadow-lg flex flex-col items-center justify-between py-1 z-[30]"
                  style={{
                    zIndex: 30,
                    transform: 'rotate(-20deg)',
                    transformOrigin: 'top center'
                  }}
                >
                  <div className="w-2.5 h-1 bg-neutral-400 rounded-xs" />
                  {/* Stylus needle cantilever & contact tip */}
                  <div className="w-1.5 h-2 bg-gradient-to-b from-neutral-400 to-neutral-200 rounded-b-xs shadow-xs flex items-end justify-center">
                    <div className="w-1 h-1 bg-amber-300 rounded-full mb-[-1px]" />
                  </div>
                </div>
              </div>
            </div>

            {/* BLOCK B: Tactile Control Console (Visually sits BELOW Block A) */}
            <div 
              className="relative w-[min(350px,78vw,39vh)] rounded-[24px] sm:rounded-[28px] p-3.5 sm:p-4 flex flex-col justify-between flex-shrink-0 border border-white/60 space-y-2.5 sm:space-y-3 z-20"
              style={{
                backgroundColor: '#F3EFE7',
                boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.4), 0 6px 14px -4px rgba(0, 0, 0, 0.22), inset 0 2px 2px rgba(255, 255, 255, 0.9), inset 0 -2px 4px rgba(0, 0, 0, 0.05)',
              }}
            >
              {/* Track Metadata (Top of console) */}
              <div className="flex flex-col min-w-0 pr-1">
                <h1 
                  className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight truncate"
                  title={currentTrack.title}
                >
                  {currentTrack.title}
                </h1>
                <p 
                  className="text-xs text-neutral-500 font-medium mt-0.5 truncate"
                  title={formatArtistNames(currentTrack.artists)}
                >
                  {formatArtistNames(currentTrack.artists)}
                </p>
              </div>

              {/* Tactile Scrubber & Timing Indicators */}
              <div className="space-y-1 pt-0.5">
                <div className="relative flex items-center group">
                  <input
                    type="range"
                    min="0"
                    max={duration || 100}
                    step="0.1"
                    value={activeTime}
                    onMouseDown={() => setIsScrubbing(true)}
                    onTouchStart={() => setIsScrubbing(true)}
                    onChange={handleSeekChange}
                    onMouseUp={handleSeekCommit}
                    onTouchEnd={handleSeekCommit}
                    className="w-full h-1.5 bg-neutral-300/80 rounded-full appearance-none cursor-pointer accent-[#242220] transition-all hover:bg-neutral-300"
                    style={{
                      boxShadow: 'inset 0 1px 2px rgba(0, 0, 0, 0.15)'
                    }}
                  />
                </div>
                <div className="flex justify-between text-[10px] sm:text-[11px] font-mono text-neutral-400 font-medium">
                  <span>{formatTime(activeTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>

              {/* Exactly FOUR Primary Tactile Dish Controls */}
              <div className="flex items-center justify-between pt-0.5 px-0.5">
                
                {/* Control 1: Previous */}
                <div className="flex flex-col items-center space-y-1.5">
                  <div className="w-1.5 h-1.5 opacity-0" />
                  <div 
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center"
                    style={{
                      background: 'radial-gradient(circle at center, #dedad1 0%, #ebe7de 65%, #f4f0e7 100%)',
                      boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.18), 0 1px 1px rgba(255, 255, 255, 0.8)'
                    }}
                  >
                    <button
                      onClick={prev}
                      className="w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-[#2e2c29] to-[#181615] text-neutral-200 hover:text-white flex items-center justify-center shadow-md active:scale-90 transition-all border border-white/10"
                      title="Previous Track"
                      aria-label="Previous Track"
                    >
                      <SkipBack className="w-3.5 h-3.5 fill-current" />
                    </button>
                  </div>
                  <span className="text-[9px] sm:text-[10px] text-neutral-500 font-semibold tracking-wider uppercase">
                    Prev
                  </span>
                </div>

                {/* Control 2: Play / Pause (with Solid Green LED indicator above, strictly NO glow) */}
                <div className="flex flex-col items-center space-y-1.5">
                  {/* Status Indicator LED (Solid Emerald when playing, non-glowing) */}
                  <div 
                    className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${
                      isPlaying 
                        ? 'bg-emerald-500' 
                        : 'bg-neutral-300/80 border border-neutral-400/50'
                    }`}
                  />
                  <div 
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center"
                    style={{
                      background: 'radial-gradient(circle at center, #dedad1 0%, #ebe7de 65%, #f4f0e7 100%)',
                      boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.18), 0 1px 1px rgba(255, 255, 255, 0.8)'
                    }}
                  >
                    <button
                      onClick={togglePlay}
                      disabled={isLoading}
                      className="w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-[#2e2c29] to-[#181615] text-neutral-200 hover:text-white flex items-center justify-center shadow-md active:scale-90 transition-all border border-white/10"
                      title={isPlaying ? "Pause" : "Play"}
                      aria-label={isPlaying ? "Pause" : "Play"}
                    >
                      {isPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </button>
                  </div>
                  <span className="text-[9px] sm:text-[10px] text-neutral-500 font-semibold tracking-wider uppercase">
                    {isPlaying ? "Pause" : "Play"}
                  </span>
                </div>

                {/* Control 3: Next */}
                <div className="flex flex-col items-center space-y-1.5">
                  <div className="w-1.5 h-1.5 opacity-0" />
                  <div 
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center"
                    style={{
                      background: 'radial-gradient(circle at center, #dedad1 0%, #ebe7de 65%, #f4f0e7 100%)',
                      boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.18), 0 1px 1px rgba(255, 255, 255, 0.8)'
                    }}
                  >
                    <button
                      onClick={next}
                      className="w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-[#2e2c29] to-[#181615] text-neutral-200 hover:text-white flex items-center justify-center shadow-md active:scale-90 transition-all border border-white/10"
                      title="Next Track"
                      aria-label="Next Track"
                    >
                      <SkipForward className="w-3.5 h-3.5 fill-current" />
                    </button>
                  </div>
                  <span className="text-[9px] sm:text-[10px] text-neutral-500 font-semibold tracking-wider uppercase">
                    Next
                  </span>
                </div>

                {/* Control 4: More / Three-Dot Menu (with subtle indicator dot above) */}
                <div className="flex flex-col items-center space-y-1.5 relative">
                  {/* Subtle circular indicator ring */}
                  <div className="w-1.5 h-1.5 rounded-full border border-neutral-400/80 bg-neutral-300/40" />
                  
                  <div 
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center"
                    style={{
                      background: 'radial-gradient(circle at center, #dedad1 0%, #ebe7de 65%, #f4f0e7 100%)',
                      boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.18), 0 1px 1px rgba(255, 255, 255, 0.8)'
                    }}
                  >
                    <button
                      ref={moreButtonRef}
                      onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                      className={`w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-[#2e2c29] to-[#181615] flex items-center justify-center shadow-md active:scale-90 transition-all border border-white/10 ${
                        isMoreMenuOpen ? 'text-amber-300 border-amber-300/40' : 'text-neutral-200 hover:text-white'
                      }`}
                      title="Player Options & Themes"
                      aria-label="Player Options & Themes"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <span className="text-[9px] sm:text-[10px] text-neutral-500 font-semibold tracking-wider uppercase">
                    Menu
                  </span>

                  {/* Player Settings Menu floating portal */}
                  <PlayerSettingsMenu
                    isOpen={isMoreMenuOpen}
                    onClose={() => setIsMoreMenuOpen(false)}
                    anchorRef={moreButtonRef}
                  />
                </div>

              </div>

            </div>

          </div>
        </div>

        {/* Right Column: Unified Right-Side Workspace (Synced Lyrics / Up Next Queue) */}
        <RightSideWorkspace className="my-1 mr-1" />
      </div>
    </div>
  );
};
