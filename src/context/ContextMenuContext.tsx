import React, { createContext, useContext, useState } from 'react';
import { Track } from '../types/music';
import { SongContextMenu, ContextMenuState } from '../components/SongContextMenu';

interface ContextMenuContextType {
  openContextMenu: (e: React.MouseEvent, track: Track) => void;
  closeContextMenu: () => void;
}

const ContextMenuContext = createContext<ContextMenuContextType | null>(null);

export const ContextMenuProvider: React.FC<{
  children: React.ReactNode;
  onNavigateToCollection?: (browseId: string) => void;
  onSearchQuery?: (query: string) => void;
}> = ({ children, onNavigateToCollection, onSearchQuery }) => {
  const [menuState, setMenuState] = useState<ContextMenuState | null>(null);

  const openContextMenu = (e: React.MouseEvent, track: Track) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuState({
      x: e.clientX,
      y: e.clientY,
      track,
    });
  };

  const closeContextMenu = () => {
    setMenuState(null);
  };

  return (
    <ContextMenuContext.Provider value={{ openContextMenu, closeContextMenu }}>
      {children}
      <SongContextMenu
        state={menuState}
        onClose={closeContextMenu}
        onNavigateToCollection={onNavigateToCollection}
        onSearchQuery={onSearchQuery}
      />
    </ContextMenuContext.Provider>
  );
};

export const useContextMenu = () => {
  const ctx = useContext(ContextMenuContext);
  if (!ctx) {
    return {
      openContextMenu: () => {},
      closeContextMenu: () => {},
    };
  }
  return ctx;
};
