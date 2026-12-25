import React, { useState, useRef, useEffect } from 'react';
import { Home, Search, Library, MoreHorizontal, Compass, Heart } from 'lucide-react';
import { NavTab } from './Sidebar';
import { useLiquidGlass } from '../utils/liquidGlass';

interface FloatingNavPillProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export const FloatingNavPill: React.FC<FloatingNavPillProps> = React.memo(({
  activeTab,
  onSelectTab
}) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const navGlassRef = useRef<HTMLElement>(null);
  const popoverGlassRef = useRef<HTMLDivElement>(null);

  useLiquidGlass(navGlassRef, {
    scale: -60,
    chroma: 5,
    border: 0.18,
    mapBlur: 9,
    blur: 20,
    saturate: 1.85,
  });

  useLiquidGlass(popoverGlassRef, {
    scale: -48,
    chroma: 4,
    border: 0.12,
    mapBlur: 10,
    blur: 22,
    saturate: 1.8,
  }, isMoreOpen);

  // Close 'More' popover when clicking outside (includes both nav trigger and sibling popover)
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      const inTrigger = moreRef.current?.contains(target);
      const inPopover = popoverGlassRef.current?.contains(target);
      if (!inTrigger && !inPopover) {
        setIsMoreOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navItems = [
    { id: 'home' as NavTab, label: 'Home', icon: Home },
    { id: 'search' as NavTab, label: 'Search', icon: Search },
    { id: 'library' as NavTab, label: 'Library', icon: Library },
  ];

  const isMoreActive = activeTab === 'liked' || activeTab === 'explore';

  return (
    <div className="relative select-none pointer-events-auto">
      {/* Floating Apple Liquid Glass Navigation Pill */}
      <nav 
        ref={navGlassRef}
        aria-label="Main Navigation"
        className="mini-player-glass flex items-center space-x-1 px-2.5 py-2 rounded-full"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`relative flex items-center justify-center w-10 h-10 rounded-full tactile-btn ${
                isActive
                  ? 'bg-white/20 text-white shadow-sm scale-[1.04] border border-white/25'
                  : 'text-neutral-300/80 hover:text-white hover:bg-white/[0.1]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {isActive && (
                <span className="absolute bottom-1 w-1 h-1 rounded-full bg-accent shadow-[0_0_6px_var(--accent)]" />
              )}
            </button>
          );
        })}

        {/* More Menu Popover Trigger */}
        <div className="relative" ref={moreRef}>
          <button
            onClick={() => setIsMoreOpen(!isMoreOpen)}
            title="More Options"
            aria-label="More Options"
            className={`flex items-center justify-center w-10 h-10 rounded-full tactile-btn ${
              isMoreActive || isMoreOpen
                ? 'bg-white/20 text-white shadow-sm border border-white/25'
                : 'text-neutral-300/80 hover:text-white hover:bg-white/[0.1]'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </nav>

      {/* Sibling Liquid Glass Popover (outside navGlassRef so Chromium never nests backdrop-filters) */}
      {isMoreOpen && (
        <div
          ref={popoverGlassRef}
          style={{ transformOrigin: 'bottom right' }}
          className="absolute bottom-full mb-3 right-0 w-44 rounded-2xl acrylic-panel p-1.5 space-y-1 z-50 animate-in fade-in zoom-in-95 duration-150"
        >
          <button
            onClick={() => {
              onSelectTab('liked');
              setIsMoreOpen(false);
            }}
            className={`flex items-center space-x-2.5 w-full px-3 py-2 rounded-xl text-xs font-semibold tactile-btn ${
              activeTab === 'liked' ? 'bg-accent/25 text-accent border border-accent/25' : 'text-neutral-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Heart className="w-3.5 h-3.5" />
            <span>Liked Songs</span>
          </button>

          <button
            onClick={() => {
              onSelectTab('explore');
              setIsMoreOpen(false);
            }}
            className={`flex items-center space-x-2.5 w-full px-3 py-2 rounded-xl text-xs font-semibold tactile-btn ${
              activeTab === 'explore' ? 'bg-accent/25 text-accent border border-accent/25' : 'text-neutral-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Explore & Charts</span>
          </button>
          <div className="my-1 border-t border-white/[0.08]" />
          <button
            onClick={() => {
              setIsMoreOpen(false);
              window.dispatchEvent(new CustomEvent('musicxo:enter-cinematic'));
            }}
            data-testid="more-menu-cinematic-btn"
            className="flex items-center space-x-2.5 w-full px-3 py-2 rounded-xl text-xs font-semibold tactile-btn text-neutral-200 hover:bg-white/10 hover:text-white"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 text-fuchsia-300">
              <rect x="2" y="4" width="20" height="16" rx="3" />
              <path d="M7 15h10M7 11h5" />
            </svg>
            <span>Cinematic Mode</span>
          </button>
        </div>
      )}
    </div>
  );
});
