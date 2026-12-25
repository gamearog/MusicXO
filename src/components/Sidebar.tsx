import React, { useState, useRef, useEffect } from 'react';
import { Home, Search, Library, Compass, MoreHorizontal, Heart, Settings as SettingsIcon } from 'lucide-react';

export type NavTab = 'home' | 'explore' | 'search' | 'library' | 'liked' | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onSelectTab }) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  // Close 'More' popover when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) {
        setIsMoreOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const primaryItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'library', label: 'Library', icon: Library },
    { id: 'explore', label: 'Explore', icon: Compass },
  ] as const;

  const isMoreActive = activeTab === 'liked' || activeTab === 'settings';

  return (
    <aside className="w-16 h-full flex flex-col items-center justify-between py-6 flex-shrink-0 z-30 select-none bg-black/15 border-r border-white/[0.04]">
      {/* Navigation Rail Items */}
      <div className="flex flex-col items-center space-y-5 w-full">
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              title={item.label}
              className="group relative flex items-center justify-center w-full focus:outline-none"
            >
              <div
                className={`flex items-center justify-center transition-all duration-200 ${
                  isActive
                    ? 'w-12 h-7 rounded-full shadow-sm'
                    : 'w-10 h-10 rounded-full hover:bg-white/[0.07] text-neutral-400 hover:text-white'
                }`}
                style={
                  isActive
                    ? {
                        backgroundColor: 'var(--theme-accent-container-dark, #4A4434)',
                        color: 'var(--theme-accent-container, #E5DCCF)',
                      }
                    : undefined
                }
              >
                <Icon className={`w-5 h-5 transition-transform group-hover:scale-105 ${isActive ? 'stroke-[2.2]' : ''}`} />
              </div>
            </button>
          );
        })}

        {/* More / Additional Options Button */}
        <div ref={moreRef} className="relative flex items-center justify-center w-full">
          <button
            onClick={() => setIsMoreOpen(!isMoreOpen)}
            title="More Options"
            className="group relative flex items-center justify-center w-full focus:outline-none"
          >
            <div
              className={`flex items-center justify-center transition-all duration-200 ${
                isMoreActive
                  ? 'w-12 h-7 rounded-full shadow-sm'
                  : 'w-10 h-10 rounded-full hover:bg-white/[0.07] text-neutral-400 hover:text-white'
              }`}
              style={
                isMoreActive
                  ? {
                      backgroundColor: 'var(--theme-accent-container-dark, #4A4434)',
                      color: 'var(--theme-accent-container, #E5DCCF)',
                    }
                  : undefined
              }
            >
              <MoreHorizontal className="w-5 h-5 transition-transform group-hover:scale-105" />
            </div>
          </button>

          {/* More Popover Menu with Opaque Acrylic Panel */}
          {isMoreOpen && (
            <div className="absolute left-full ml-3 bottom-0 w-44 rounded-2xl acrylic-panel border border-white/10 shadow-2xl p-1.5 z-50 space-y-1 animate-in fade-in zoom-in-95 duration-150">
              <button
                onClick={() => {
                  onSelectTab('liked');
                  setIsMoreOpen(false);
                }}
                className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === 'liked'
                    ? 'bg-white/10 text-white font-semibold'
                    : 'text-neutral-300 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <Heart className="w-4 h-4 text-accent fill-accent" />
                <span>Liked Songs</span>
              </button>

              <button
                onClick={() => {
                  onSelectTab('settings');
                  setIsMoreOpen(false);
                }}
                className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === 'settings'
                    ? 'bg-white/10 text-white font-semibold'
                    : 'text-neutral-300 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <SettingsIcon className="w-4 h-4 text-neutral-400" />
                <span>Settings</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Subtle indicator at bottom */}
      <div className="w-2 h-2 rounded-full bg-white/10" />
    </aside>
  );
};
