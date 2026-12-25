import React, { useState, useEffect } from 'react';
import { Minus, Square, Copy, X, Settings as SettingsIcon, Clapperboard } from 'lucide-react';
import { MUSICXO_LOGO_DATA_URL } from '../assets/logo';

interface TitleBarProps {
  onOpenSettings?: () => void;
  isSettingsActive?: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = React.memo(({ onOpenSettings, isSettingsActive }) => {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const api = (window as any).electronAPI;
    let unsubscribe: (() => void) | undefined;
    if (api?.isMaximized) {
      api.isMaximized().then(setIsMaximized).catch(() => {});
      unsubscribe = api.onMaximizedState?.((state: boolean) => {
        setIsMaximized(state);
      });
    }
    return () => {
      unsubscribe?.();
    };
  }, []);

  const handleMinimize = () => {
    (window as any).electronAPI?.minimize();
  };

  const handleMaximize = () => {
    (window as any).electronAPI?.maximize();
  };

  const handleClose = () => {
    (window as any).electronAPI?.close();
  };

  return (
    <header className="h-9 w-full bg-[#0a0909]/75 backdrop-blur-xl border-b border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] flex items-center justify-between px-3 z-50 window-drag-region flex-shrink-0 select-none">
      <div className="flex items-center space-x-2 window-no-drag">
        <img src={MUSICXO_LOGO_DATA_URL} alt="musicXO" className="w-5 h-5 object-contain transition-transform duration-200 hover:scale-105" />
        <span className="text-xs font-semibold tracking-wider text-neutral-300">
          music<span className="text-accent font-bold">XO</span>
        </span>
      </div>

      {/* Windows Native Window Controls + Settings Control */}
      <div className="flex items-center space-x-0 window-no-drag h-full">
        <button
          onClick={() => window.dispatchEvent(new CustomEvent('musicxo:enter-cinematic'))}
          data-testid="titlebar-cinematic-btn"
          className="h-full px-2.5 tactile-btn flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] mr-0.5"
          title="Cinematic Mode"
          aria-label="Cinematic Mode"
        >
          <Clapperboard className="w-3.5 h-3.5" />
        </button>
        {onOpenSettings && (
          <button
            onClick={onOpenSettings}
            className={`h-full px-2.5 tactile-btn flex items-center justify-center mr-1 ${
              isSettingsActive
                ? 'text-accent bg-white/[0.1]'
                : 'text-neutral-400 hover:text-white hover:bg-white/[0.08]'
            }`}
            title="Settings"
            aria-label="Settings"
          >
            <SettingsIcon className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          onClick={handleMinimize}
          className="h-full px-3 text-neutral-400 hover:text-white hover:bg-white/[0.08] tactile-btn flex items-center justify-center"
          title="Minimize"
          aria-label="Minimize"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleMaximize}
          className="h-full px-3 text-neutral-400 hover:text-white hover:bg-white/[0.08] tactile-btn flex items-center justify-center"
          title={isMaximized ? "Restore" : "Maximize"}
          aria-label={isMaximized ? "Restore" : "Maximize"}
        >
          {isMaximized ? (
            <Copy className="w-3 h-3 rotate-180" />
          ) : (
            <Square className="w-3 h-3" />
          )}
        </button>
        <button
          onClick={handleClose}
          className="h-full px-3 text-neutral-400 hover:text-white hover:bg-red-600 tactile-btn flex items-center justify-center"
          title="Close"
          aria-label="Close"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
});
