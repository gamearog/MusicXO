import React, { useEffect, useState, useCallback } from 'react';
import { HomeSection } from '../types/music';
import { getExploreFeed } from '../services/innertube';
import { MusicRow } from '../components/MusicRow';
import { RefreshCw } from 'lucide-react';

interface ExplorePageProps {
  onOpenCollection: (browseId: string) => void;
}

let sessionCachedExploreSections: HomeSection[] | null = null;

export const ExplorePage: React.FC<ExplorePageProps> = React.memo(({ onOpenCollection }) => {
  const [sections, setSections] = useState<HomeSection[]>(() => sessionCachedExploreSections || []);
  const [loading, setLoading] = useState(() => !sessionCachedExploreSections || sessionCachedExploreSections.length === 0);
  const [error, setError] = useState<string | null>(null);

  const loadExplore = useCallback(async (force = false) => {
    if (!force && sessionCachedExploreSections && sessionCachedExploreSections.length > 0) {
      setSections(sessionCachedExploreSections);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await getExploreFeed();
      if (data && data.length > 0) {
        sessionCachedExploreSections = data;
      }
      setSections(data || []);
      if (!data || data.length === 0) {
        setError('No Explore content returned from YouTube Music.');
      }
    } catch (err) {
      console.error('Explore error:', err);
      setError('Failed to load Explore feed. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExplore(false);
  }, [loadExplore]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
        <div className="w-10 h-10 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-neutral-400">Loading Explore charts & trending...</span>
      </div>
    );
  }

  if (error && sections.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4 text-center">
        <p className="text-sm font-medium text-neutral-300">{error}</p>
        <button
          onClick={() => loadExplore(true)}
          className="flex items-center space-x-2 px-4 py-2 rounded-full liquid-pill text-xs font-semibold text-white tactile-btn"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Explore</span>
        </button>
      </div>
    );
  }

  return (
    <div className="page-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-5 space-y-7 select-none pb-28 w-full min-w-0">
      <div className="page-enter">
        <h1 className="text-2xl font-bold text-neutral-100 tracking-[-0.025em]">
          Explore
        </h1>
        <p className="text-xs text-neutral-400 mt-1">
          Trending tracks, top charts, and featured community playlists
        </p>
      </div>

      {sections.map((section, idx) => (
        <div
          key={`${section.title}-${idx}`}
          className="stagger-item"
          style={{ animationDelay: `${Math.min(idx * 45, 220)}ms` }}
        >
          <MusicRow
            title={section.title}
            strapline={section.strapline}
            items={section.items}
            onOpenCollection={onOpenCollection}
          />
        </div>
      ))}
    </div>
  );
});
