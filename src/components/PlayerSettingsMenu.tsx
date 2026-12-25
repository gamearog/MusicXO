import React, { useRef, useEffect, useState, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { usePlayer } from '../context/PlayerContext';
import { Sparkles, Sliders, Check, Radio, X, Disc3 } from 'lucide-react';
import { useLiquidGlass } from '../utils/liquidGlass';

interface PlayerSettingsMenuProps {
  isOpen: boolean;
  onClose: () => void;
  anchorClassName?: string;
  anchorRef?: React.RefObject<HTMLElement | null>;
}

export const PlayerSettingsMenu: React.FC<PlayerSettingsMenuProps> = ({
  isOpen,
  onClose,
  anchorClassName = 'bottom-16 right-0',
  anchorRef,
}) => {
  const { settings, updateSettings, lyrics, plainLyrics } = usePlayer();
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; maxHeight: number } | null>(null);

  useLiquidGlass(menuRef, { scale: -52, chroma: 4, border: 0.09, mapBlur: 10, blur: 24 }, isOpen);

  const isFounderSpecial = settings.playerTheme === 'founder_special';
  const hasLyrics = (lyrics && lyrics.length > 0) || Boolean(plainLyrics);

  // Calculate dynamic floating position anchored to the reference button
  useLayoutEffect(() => {
    if (!isOpen || !anchorRef?.current) return;

    const calculatePosition = () => {
      if (!anchorRef.current) return;
      const rect = anchorRef.current.getBoundingClientRect();
      const menuEl = menuRef.current;
      const menuWidth = menuEl ? menuEl.offsetWidth : 320;
      const menuHeight = menuEl ? menuEl.offsetHeight : 440;
      const margin = 12;
      const windowWidth = window.innerWidth;
      const windowHeight = window.innerHeight;

      // Prefer placing to the right if space allows
      const spaceOnRight = windowWidth - rect.right - margin;
      let left: number;
      if (spaceOnRight >= menuWidth) {
        left = rect.right + 12;
      } else if (rect.left - margin >= menuWidth) {
        left = rect.left - menuWidth - 12;
      } else {
        left = Math.max(margin, Math.min(windowWidth - menuWidth - margin, rect.left));
      }

      // Vertical position: align near button, clamp within viewport
      let top = rect.bottom - menuHeight + 12;
      if (top < margin) {
        top = margin;
      }
      if (top + menuHeight > windowHeight - margin) {
        top = windowHeight - menuHeight - margin;
      }

      setCoords({
        left,
        top,
        maxHeight: windowHeight - margin * 2,
      });
    };

    calculatePosition();
    window.addEventListener('resize', calculatePosition);
    window.addEventListener('scroll', calculatePosition, true);
    return () => {
      window.removeEventListener('resize', calculatePosition);
      window.removeEventListener('scroll', calculatePosition, true);
    };
  }, [isOpen, anchorRef, settings.ambientLight, settings.playerTheme]);

  // Close on click outside or Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      // Don't close if clicking the anchor button itself
      if (anchorRef?.current && anchorRef.current.contains(e.target as Node)) {
        return;
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, anchorRef]);

  if (!isOpen) return null;

  const strengthPercent = Math.round((settings.ambientLightStrength ?? 0.6) * 100);
  const radiusPercent = Math.round((settings.ambientLightRadius ?? 1.0) * 100);

  const menuContent = (
    <div
      ref={menuRef}
      onClick={(e) => e.stopPropagation()}
      style={{
        transformOrigin: 'bottom right',
        ...(anchorRef
          ? {
              position: 'fixed',
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              maxHeight: coords ? `${coords.maxHeight}px` : 'calc(100vh - 24px)',
              zIndex: 100,
            }
          : {}),
      }}
      className={`${
        anchorRef ? 'fixed' : `absolute ${anchorClassName} z-50`
      } w-72 sm:w-80 rounded-2xl acrylic-panel p-4 text-xs text-neutral-300 animate-in fade-in zoom-in-95 duration-200 select-none flex flex-col`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] mb-3 flex-shrink-0">
        <div className="flex items-center space-x-2">
          <Sliders className="w-3.5 h-3.5 text-accent" />
          <span className="font-semibold text-white tracking-wide text-[13px]">
            Player Settings
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors"
          title="Close menu"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-4 overflow-y-auto pr-1 flex-1 min-h-0">
        {/* 1. AUDIO QUALITY */}
        <div className="space-y-2">
          <div className="flex items-center space-x-1.5 text-neutral-400 font-medium">
            <Radio className="w-3 h-3 text-accent" />
            <span className="uppercase tracking-wider text-[10px] font-bold">
              Audio Quality
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
            <button
              onClick={() => updateSettings({ forceOpus: true })}
              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                settings.forceOpus
                  ? 'bg-accent/20 text-white border border-accent/40 shadow-sm'
                  : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              <span>160k Opus</span>
              {settings.forceOpus && <Check className="w-3 h-3 text-accent" />}
            </button>

            <button
              onClick={() => updateSettings({ forceOpus: false })}
              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                !settings.forceOpus
                  ? 'bg-accent/20 text-white border border-accent/40 shadow-sm'
                  : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              <span>130k AAC</span>
              {!settings.forceOpus && <Check className="w-3 h-3 text-accent" />}
            </button>
          </div>
        </div>



        {/* CINEMATIC MODE LAUNCHER */}
        <div className="space-y-2 pt-1 border-t border-white/[0.06]">
          <button
            onClick={() => {
              window.dispatchEvent(new CustomEvent('musicxo:enter-cinematic'));
            }}
            data-testid="player-menu-cinematic-btn"
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-semibold text-white transition-colors"
          >
            <span className="flex items-center space-x-2">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 text-fuchsia-300">
                <rect x="2" y="4" width="20" height="16" rx="3" />
                <path d="M7 15h10M7 11h5" />
              </svg>
              <span>Cinematic Mode</span>
            </span>
            <span className="text-[10px] font-medium text-white/45">Full-Screen</span>
          </button>
        </div>

        {/* 2. FOUNDER SPECIAL VINYL PLAYER (MAIN PLAYER ONLY) */}
        <div className="space-y-2 pt-1 border-t border-white/[0.06]">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <div className="flex items-center space-x-1.5 text-neutral-300 font-medium">
                <Disc3 className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-xs font-semibold text-white">
                  Founder Special
                </span>
              </div>
              <span className="text-[10px] text-neutral-400 mt-0.5">
                Retro vinyl disc & tonearm player
              </span>
            </div>
            <button
              onClick={() => updateSettings({ 
                playerTheme: settings.playerTheme === 'founder_special' ? 'default' : 'founder_special' 
              })}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                settings.playerTheme === 'founder_special'
                  ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 shadow-sm'
                  : 'bg-white/[0.06] text-neutral-400 hover:text-white hover:bg-white/10'
              }`}
            >
              {settings.playerTheme === 'founder_special' ? 'Active' : 'Enable'}
            </button>
          </div>
        </div>

        {/* 3. AMBIENT LIGHT CONTROLS */}
        <div className="space-y-3 pt-1 border-t border-white/[0.06]">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <div className="flex items-center space-x-1.5 text-neutral-400 font-medium">
                <Sparkles className="w-3 h-3 text-accent" />
                <span className="uppercase tracking-wider text-[10px] font-bold">
                  Ambient Light
                </span>
              </div>
              {isFounderSpecial && (
                <span className="text-[10px] text-neutral-500 font-normal mt-0.5">
                  (Unavailable in Founder Special)
                </span>
              )}
            </div>
            <button
              disabled={isFounderSpecial}
              onClick={() => !isFounderSpecial && updateSettings({ ambientLight: !settings.ambientLight })}
              className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
                isFounderSpecial
                  ? 'opacity-30 cursor-not-allowed bg-white/10'
                  : settings.ambientLight
                  ? 'bg-accent'
                  : 'bg-white/20'
              }`}
              title={isFounderSpecial ? "Ambient Light is disabled in Founder Special" : "Toggle ambient light"}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  !isFounderSpecial && settings.ambientLight ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {!isFounderSpecial && settings.ambientLight && (
            <div className="space-y-3 pl-1 pt-1 animate-in fade-in duration-200">
              {/* Mode Selection: Base vs Lyrics */}
              <div className="space-y-1.5">
                <span className="text-[11px] text-neutral-400 font-medium">
                  Lighting Mode
                </span>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
                  <button
                    onClick={() => updateSettings({ ambientLightMode: 'base' })}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all text-center ${
                      settings.ambientLightMode !== 'lyrics'
                        ? 'bg-white/[0.12] text-white shadow-sm font-semibold'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Base (Audio)
                  </button>

                  <button
                    onClick={() => hasLyrics && updateSettings({ ambientLightMode: 'lyrics' })}
                    disabled={!hasLyrics}
                    title={hasLyrics ? "Reacts to synced lyrics" : "Lyrics unavailable for this song"}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all text-center ${
                      !hasLyrics
                        ? 'opacity-30 text-neutral-500 cursor-not-allowed'
                        : settings.ambientLightMode === 'lyrics'
                        ? 'bg-white/[0.12] text-white shadow-sm font-semibold'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Lyrics {hasLyrics ? '' : '✕'}
                  </button>
                </div>
              </div>

              {/* Strength Slider */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-400">Glow Intensity</span>
                  <span className="text-white font-mono">{strengthPercent}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1.0"
                  step="0.05"
                  value={settings.ambientLightStrength ?? 0.6}
                  onChange={(e) =>
                    updateSettings({ ambientLightStrength: parseFloat(e.target.value) })
                  }
                  className="w-full h-1 bg-white/10 rounded-full appearance-none cursor-pointer accent-accent"
                />
              </div>

              {/* Radius / Spread Slider */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-400">Atmospheric Spread</span>
                  <span className="text-white font-mono">{radiusPercent}%</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.05"
                  value={settings.ambientLightRadius ?? 1.0}
                  onChange={(e) =>
                    updateSettings({ ambientLightRadius: parseFloat(e.target.value) })
                  }
                  className="w-full h-1 bg-white/10 rounded-full appearance-none cursor-pointer accent-accent"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (anchorRef && typeof document !== 'undefined') {
    return createPortal(menuContent, document.body);
  }

  return menuContent;
};
