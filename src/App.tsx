import React, { useState, useEffect } from 'react';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import { ContextMenuProvider } from './context/ContextMenuContext';
import { TitleBar } from './components/TitleBar';
import { NavTab } from './components/Sidebar';
import { FloatingNavPill } from './components/FloatingNavPill';
import { PlayerBar } from './components/PlayerBar';
import { FullScreenPlayer } from './components/FullScreenPlayer';
import { CinematicHost } from './features/cinematic';
import { StudyModeController } from './features/studyMode';
import { RightSideWorkspace } from './components/RightSideWorkspace';

import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { SearchPage } from './pages/SearchPage';
import { LibraryPage } from './pages/LibraryPage';
import { SettingsPage } from './pages/SettingsPage';
import { CollectionPage } from './pages/CollectionPage';
import { CasualTheme } from './components/CasualTheme';
import { DynamicIslandOverlay } from './components/DynamicIslandOverlay';
import { InteractiveBackground } from './components/InteractiveBackground';

const MainLayout: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [collectionHistory, setCollectionHistory] = useState<string[]>([]);

  const { isLyricsOpen, isQueueOpen, toggleLyrics, settings } = usePlayer();
  const [windowWidth, setWindowWidth] = useState(() => 
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleOpenCollection = (browseId: string) => {
    if (selectedCollectionId && selectedCollectionId !== browseId) {
      setCollectionHistory(prev => [...prev, selectedCollectionId]);
    }
    setSelectedCollectionId(browseId);
    if (isLyricsOpen) {
      toggleLyrics();
    }
  };

  const handleBackFromCollection = () => {
    if (collectionHistory.length > 0) {
      const prev = collectionHistory[collectionHistory.length - 1];
      setCollectionHistory(h => h.slice(0, -1));
      setSelectedCollectionId(prev);
    } else {
      setSelectedCollectionId(null);
    }
  };

  const handleTabChange = (tab: NavTab) => {
    setCollectionHistory([]);
    setSelectedCollectionId(null);
    setActiveTab(tab);
    if (isLyricsOpen) {
      toggleLyrics();
    }
  };

  const handleSearchQuery = (query: string) => {
    setCollectionHistory([]);
    setSearchQuery(query);
    setSelectedCollectionId(null);
    setActiveTab('search');
    if (isLyricsOpen) {
      toggleLyrics();
    }
  };

  const isRightPanelOpen = Boolean(isLyricsOpen || isQueueOpen);
  // Stack when right-side panel is open (CASE 1) or on very narrow viewports (< 760px) to prevent overlap
  const isStacked = isRightPanelOpen || windowWidth < 760;

  // CASUAL THEME: Render dedicated 3-column + bottom bar frosted-glass layout
  if (settings.playerTheme === 'casual') {
    return (
      <ContextMenuProvider 
        onNavigateToCollection={handleOpenCollection} 
        onSearchQuery={handleSearchQuery}
      >
        <CasualTheme
          activeTab={activeTab}
          onSelectTab={handleTabChange}
          selectedCollectionId={selectedCollectionId}
          onOpenCollection={handleOpenCollection}
          onBackFromCollection={handleBackFromCollection}
          onSearchQuery={handleSearchQuery}
          searchQuery={searchQuery}
        />
      </ContextMenuProvider>
    );
  }

  return (
    <ContextMenuProvider 
      onNavigateToCollection={handleOpenCollection} 
      onSearchQuery={handleSearchQuery}
    >
      <div className="flex flex-col w-full h-full max-w-full max-h-full overflow-hidden relative select-none" style={{ backgroundColor: 'var(--theme-bg, #12100E)' }}>
        {/* Interactive Pointer & Album-Synced Ambient Background */}
        <InteractiveBackground />

        {/* Frameless Native Windows Titlebar with Top-Right Settings Button */}
        <div className="relative z-20">
          <TitleBar 
            onOpenSettings={() => handleTabChange('settings')}
            isSettingsActive={activeTab === 'settings' && !selectedCollectionId}
          />
        </div>

        {/* Main Workspace Body */}
        <div className="flex flex-1 min-h-0 relative z-10">
          {/* Central Full-Width Content Area */}
          <main className="flex-1 flex min-w-0 h-full relative overflow-hidden bg-black/10">
            {/* Available Main-Content Area Container (Adapts fluidly to RightSideWorkspace) */}
            <div className="flex-1 min-w-0 h-full overflow-hidden flex flex-col relative">
              <div className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
                {selectedCollectionId && (
                  <CollectionPage 
                    key={selectedCollectionId}
                    browseId={selectedCollectionId} 
                    onBack={handleBackFromCollection}
                    onOpenCollection={handleOpenCollection}
                  />
                )}
                {/* HomePage is kept mounted so switching tabs never destroys scroll position or causes reload */}
                <div 
                  className="flex-1 min-h-0 flex flex-col w-full h-full"
                  style={{ display: activeTab === 'home' && !selectedCollectionId ? 'flex' : 'none' }}
                >
                  <HomePage 
                    onOpenCollection={handleOpenCollection} 
                    onSelectTab={handleTabChange} 
                  />
                </div>
                {!selectedCollectionId && activeTab === 'explore' && <ExplorePage onOpenCollection={handleOpenCollection} />}
                {!selectedCollectionId && activeTab === 'search' && (
                  <SearchPage 
                    onOpenCollection={handleOpenCollection} 
                    initialQuery={searchQuery} 
                  />
                )}
                {!selectedCollectionId && activeTab === 'library' && <LibraryPage onOpenCollection={handleOpenCollection} initialTab="playlists" />}
                {!selectedCollectionId && activeTab === 'liked' && <LibraryPage onOpenCollection={handleOpenCollection} initialTab="liked" />}
                {!selectedCollectionId && activeTab === 'settings' && <SettingsPage />}
              </div>

              {/* Floating Bottom Navigation and Mini Player Layer */}
              <div 
                className="absolute inset-x-0 bottom-0 pointer-events-none z-30 overflow-visible"
                style={{ height: 0 }}
                aria-label="Floating Controls Layer"
              >
                {/* Mini Player */}
                <div
                  className="absolute pointer-events-none flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.25,1,0.5,1)]"
                  style={{
                    left: '50%',
                    transform: 'translateX(-50%)',
                    bottom: isStacked ? '5.375rem' : '1.25rem',
                    width: 'calc(100% - 2rem)',
                    maxWidth: '460px',
                  }}
                >
                  <PlayerBar />
                </div>

                {/* Floating Navigation Pill */}
                <div
                  className="absolute pointer-events-none flex items-center transition-all duration-300 ease-[cubic-bezier(0.25,1,0.5,1)]"
                  style={{
                    bottom: '1.25rem',
                    left: isStacked ? '50%' : 'calc(100% - 1.5rem)',
                    transform: isStacked ? 'translateX(-50%)' : 'translateX(-100%)',
                  }}
                >
                  <FloatingNavPill
                    activeTab={activeTab}
                    onSelectTab={handleTabChange}
                  />
                </div>
              </div>
            </div>

            {/* Unified Right-Side Workspace for Synced Lyrics (Top ~50%) & Queue (Bottom ~50%) */}
            <RightSideWorkspace />
          </main>
        </div>

        {/* Fullscreen / Expanded Player Modal */}
        <FullScreenPlayer />
        <CinematicHost />
        <StudyModeController />
      </div>
    </ContextMenuProvider>
  );
};

export function App() {
  const isIslandWindow = typeof window !== 'undefined' && (
    new URLSearchParams(window.location.search).get('window') === 'island' ||
    window.location.search.includes('window=island') ||
    window.location.hash.includes('island')
  );

  if (isIslandWindow) {
    return <DynamicIslandOverlay />;
  }

  return (
    <PlayerProvider>
      <MainLayout />
    </PlayerProvider>
  );
}

export default App;
