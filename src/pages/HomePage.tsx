import React, { useEffect, useState, useRef, useCallback } from 'react';
import { HomeSection, Track } from '../types/music';
import { getHomeFeed, getExploreFeed, searchTracks } from '../services/innertube';
import { usePlayer } from '../context/PlayerContext';
import { useContextMenu } from '../context/ContextMenuContext';
import { handleSongDragStart } from '../utils/dragDrop';
import { Storage } from '../services/storage';
import { NavTab } from '../components/Sidebar';
import { MusicRow } from '../components/MusicRow';
import { formatArtistNames, cleanArtistList } from '../utils/artist';

interface HomePageProps {
  onOpenCollection: (browseId: string) => void;
  onSelectTab?: (tab: NavTab) => void;
}

const FALLBACK_POPULAR_SONGS: Track[] = [
  {
    id: '4wbdPFvJ3ew',
    title: 'Lambiyaan Si Judaiyaan',
    artists: [{ name: 'Arijit Singh' }, { name: 'Pritam' }],
    thumbnailUrl: 'https://yt3.googleusercontent.com/EuM2LOtXiT9q8DLnBMHwdDCZXQWI3TaAS2GgXIQJXOCjBxToXSr52b1XURkYf07VZeShtsjZddQgkCaGtA=w360-h360-l90-rj'
  },
  {
    id: 'SwzCJ_MV-AQ',
    title: 'Hamari Adhuri Kahani',
    artists: [{ name: 'Arijit Singh' }, { name: 'Jeet Gannguli' }],
    thumbnailUrl: 'https://yt3.googleusercontent.com/OaBLNbjU_S8D8WrxmohNhbT2Kdwf0nDqBAH_g7McxygomJs2o67VlIFJaSz2izCbPvNMapSsRKYW0-n4=w360-h360-l90-rj'
  },
  {
    id: 'GkJ_wZy0iB4',
    title: 'Ve Kamleya',
    artists: [{ name: 'Arijit Singh' }, { name: 'Shreya Ghoshal' }, { name: 'Pritam' }],
    thumbnailUrl: 'https://yt3.googleusercontent.com/SkHH8FBBfUOnW1HWQgR1vbf4bMMKAA67kWV2CBywD38QBHa_I1kU7dJ51w43RhIldeflyRwY5c7u35A7=w360-h360-l90-rj'
  },
  {
    id: 'Y70eptGR8Vs',
    title: 'Wafa Ne Bewafai',
    artists: [{ name: 'Arijit Singh' }, { name: 'Neeti Mohan' }],
    thumbnailUrl: 'https://yt3.googleusercontent.com/FoSt0iskf022PFSf2P88hjSKJtEu4vh0SYB2vQvuqMclV-CYkr6xZy943WLzN2PKKPTSwf6dyjhEx_68=w360-h360-l90-rj'
  },
  {
    id: 'muRHHgPS-F8',
    title: 'Oonchi Oonchi Deewarein',
    artists: [{ name: 'Arijit Singh' }, { name: 'Manan Bhardwaj' }],
    thumbnailUrl: 'https://yt3.googleusercontent.com/XYYy66F-Erpe8wj1FoQo97zAWvZmC8TXFgENqNfxWovlBF9wprfnaVw1e7eNcCMY18fmCwhSMPqZfgE=w360-h360-l90-rj'
  },
  {
    id: 'V_jp5_VAzXk',
    title: 'Chaleya',
    artists: [{ name: 'Arijit Singh' }, { name: 'Shilpa Rao' }, { name: 'Anirudh Ravichander' }],
    thumbnailUrl: 'https://yt3.googleusercontent.com/DuC8PRTm11127t5sQtQ-k8PRHO5JrB1XFyG4WK634cBSHJ-misa0-vkjJVfmpmp8_e5gN8dr5Tw3L0OlSQ=w360-h360-l90-rj'
  },
  {
    id: 'znd7QdAD_Q0',
    title: 'Ijazat',
    artists: [{ name: 'Arijit Singh' }],
    thumbnailUrl: 'https://yt3.googleusercontent.com/Wb1HK3VlsCyWzbreEj94Q3JyWv7VxheLI9jyrdpQxWskv-pPs2XUANwFjOAPJusILjIVElGuYepCqTrYbg=w360-h360-l90-rj'
  },
  {
    id: 'BddP6PYo2gs',
    title: 'Kesariya',
    artists: [{ name: 'Arijit Singh' }, { name: 'Pritam' }],
    thumbnailUrl: 'https://i.ytimg.com/vi/BddP6PYo2gs/hqdefault.jpg'
  },
  {
    id: 'RLzC55ai0eo',
    title: 'Heeriye',
    artists: [{ name: 'Jasleen Royal' }, { name: 'Arijit Singh' }],
    thumbnailUrl: 'https://i.ytimg.com/vi/RLzC55ai0eo/hqdefault.jpg'
  },
  {
    id: 'sK7riqg2mr4',
    title: 'Agar Tum Saath Ho',
    artists: [{ name: 'Alka Yagnik' }, { name: 'Arijit Singh' }, { name: 'A.R. Rahman' }],
    thumbnailUrl: 'https://i.ytimg.com/vi/sK7riqg2mr4/hqdefault.jpg'
  },
  {
    id: 'SAcpESN_Fk4',
    title: 'Dil Diyan Gallan',
    artists: [{ name: 'Atif Aslam' }, { name: 'Vishal-Shekhar' }],
    thumbnailUrl: 'https://i.ytimg.com/vi/SAcpESN_Fk4/hqdefault.jpg'
  },
  {
    id: 'IJq0yyWug1k',
    title: 'Tum Hi Ho',
    artists: [{ name: 'Arijit Singh' }, { name: 'Mithoon' }],
    thumbnailUrl: 'https://i.ytimg.com/vi/IJq0yyWug1k/hqdefault.jpg'
  }
];

const MOOD_CHIPS = [
  'Romance',
  'Relax',
  'Feel good',
  'Party',
  'Energize',
  'Commute',
  'Sad',
  'Workout',
  'Focus',
  'Sleep',
];

// Global in-memory cache for Home feed - persists for the entire app session
let sessionCachedHomeSections: HomeSection[] | null = null;
let sessionCachedSeenTitles: Set<string> | null = null;

export const HomePage: React.FC<HomePageProps> = React.memo(({ onOpenCollection, onSelectTab }) => {
  const [sections, setSections] = useState<HomeSection[]>(() => sessionCachedHomeSections || []);
  const [loading, setLoading] = useState(() => !sessionCachedHomeSections);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [selectedMood, setSelectedMood] = useState<string | null>(null);
  const [moodTracks, setMoodTracks] = useState<Track[]>([]);
  const [loadingMood, setLoadingMood] = useState(false);

  const { playTrack } = usePlayer();
  const { openContextMenu } = useContextMenu();
  const pageIndexRef = useRef(0);
  const seenSectionTitlesRef = useRef<Set<string>>(sessionCachedSeenTitles || new Set<string>());
  const containerRef = useRef<HTMLDivElement>(null);

  // Build Personalized Sections from User History & Liked Songs
  const generatePersonalizedSections = async (): Promise<HomeSection[]> => {
    const personalized: HomeSection[] = [];
    const history = Storage.getHistory();
    const liked = Storage.getLikedSongs();

    // 1. Recently Played section: ONLY present when user has actually played songs
    if (history.length > 0) {
      personalized.push({
        title: 'Recently Played',
        strapline: 'PICK UP WHERE YOU LEFT OFF',
        items: history.slice(0, 24).map(t => ({
          id: t.id,
          type: 'song',
          title: t.title,
          subtitle: formatArtistNames(t.artists),
          thumbnailUrl: t.thumbnailUrl,
          videoId: t.id,
        })),
      });
    }

    // 2. Recommendations section
    if (history.length > 0 || liked.length > 0) {
      const topArtist = history[0]?.artists[0]?.name || liked[0]?.artists[0]?.name || 'Arijit Singh';
      try {
        const queryResults = await searchTracks(`${topArtist}`, 'songs');
        if (queryResults.songs.length > 0) {
          personalized.push({
            title: `More from ${topArtist}`,
            strapline: 'BASED ON YOUR LISTENING',
            items: queryResults.songs.slice(0, 24).map(s => ({
              id: s.id,
              type: 'song',
              title: s.title,
              subtitle: formatArtistNames(s.artists),
              thumbnailUrl: s.thumbnailUrl,
              videoId: s.id,
            })),
          });
        }
      } catch (e) {
        console.warn('Failed to fetch personalized artist recommendations:', e);
      }
    } else {
      // Clean install / no listening history yet: Load real live Trending Hits directly from YouTube Music!
      try {
        const topHits = await searchTracks('Top Hindi Hits', 'songs');
        if (topHits.songs.length > 0) {
          personalized.push({
            title: 'Trending Hits',
            strapline: 'POPULAR RIGHT NOW',
            items: topHits.songs.slice(0, 24).map(s => ({
              id: s.id,
              type: 'song',
              title: s.title,
              subtitle: formatArtistNames(s.artists),
              thumbnailUrl: s.thumbnailUrl,
              videoId: s.id,
            })),
          });
        }
      } catch (e) {
        console.warn('Failed to fetch live trending hits for clean installation:', e);
        // Fallback to verified offline tracks
        personalized.push({
          title: 'Popular Hits',
          strapline: 'POPULAR RIGHT NOW',
          items: FALLBACK_POPULAR_SONGS.map(s => ({
            id: s.id,
            type: 'song',
            title: s.title,
            subtitle: formatArtistNames(s.artists),
            thumbnailUrl: s.thumbnailUrl,
            videoId: s.id,
          })),
        });
      }
    }

    return personalized;
  };

  // Initial Load
  useEffect(() => {
    let mounted = true;

    // If already loaded in session cache, do not re-fetch; restore instantly
    if (sessionCachedHomeSections && sessionCachedHomeSections.length > 0) {
      if (sessionCachedSeenTitles) {
        seenSectionTitlesRef.current = sessionCachedSeenTitles;
      }
      setSections(sessionCachedHomeSections);
      setLoading(false);
      return;
    }

    async function loadInitialFeed() {
      try {
        const [homeFeed, personalized] = await Promise.all([
          getHomeFeed().catch(() => [] as HomeSection[]),
          generatePersonalizedSections(),
        ]);

        if (!mounted) return;

        const combined: HomeSection[] = [];
        const seen = new Set<string>();

        // Place personalized sections at prominent positions
        for (const sec of personalized) {
          if (!seen.has(sec.title.toLowerCase())) {
            seen.add(sec.title.toLowerCase());
            combined.push(sec);
          }
        }

        // Add Innertube home sections
        for (const sec of homeFeed) {
          if (!seen.has(sec.title.toLowerCase())) {
            seen.add(sec.title.toLowerCase());
            combined.push(sec);
          }
        }

        seenSectionTitlesRef.current = seen;
        sessionCachedHomeSections = combined;
        sessionCachedSeenTitles = seen;
        setSections(combined);
      } catch (err) {
        console.error('Home feed error:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadInitialFeed();
    return () => {
      mounted = false;
    };
  }, []);

  // Progressive / Infinite Feed Expansion
  const loadMoreContent = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);

    const step = pageIndexRef.current;
    pageIndexRef.current += 1;

    try {
      const newSections: HomeSection[] = [];
      const history = Storage.getHistory();
      const liked = Storage.getLikedSongs();

      if (step === 0) {
        // Step 1: Append Explore / Trending charts
        const explore = await getExploreFeed().catch(() => [] as HomeSection[]);
        for (const s of explore) {
          if (!seenSectionTitlesRef.current.has(s.title.toLowerCase())) {
            seenSectionTitlesRef.current.add(s.title.toLowerCase());
            newSections.push(s);
          }
        }
      } else if (step === 1) {
        // Step 2: Recommendations based on secondary artist from listening history
        const secondaryArtist = history[2]?.artists[0]?.name || liked[1]?.artists[0]?.name;
        if (secondaryArtist) {
          const res = await searchTracks(`${secondaryArtist} playlist`, 'playlists').catch(() => null);
          if (res && res.playlists.length > 0) {
            const title = `Made for You: ${secondaryArtist}`;
            if (!seenSectionTitlesRef.current.has(title.toLowerCase())) {
              seenSectionTitlesRef.current.add(title.toLowerCase());
              newSections.push({
                title,
                strapline: 'SIMILAR TO WHAT YOU LISTENED TO',
                items: res.playlists.slice(0, 10).map(p => ({
                  id: p.id,
                  type: 'playlist',
                  title: p.title,
                  subtitle: p.subtitle,
                  thumbnailUrl: p.thumbnailUrl,
                  browseId: p.id,
                })),
              });
            }
          }
        }
      } else if (step === 2) {
        // Step 3: Chill & Acoustic Mixes
        const chill = await searchTracks('Chill acoustic mix', 'playlists').catch(() => null);
        if (chill && chill.playlists.length > 0) {
          const title = 'Acoustic & Chill Mixes';
          if (!seenSectionTitlesRef.current.has(title.toLowerCase())) {
            seenSectionTitlesRef.current.add(title.toLowerCase());
            newSections.push({
              title,
              strapline: 'RELAX & UNWIND',
              items: chill.playlists.slice(0, 10).map(p => ({
                id: p.id,
                type: 'playlist',
                title: p.title,
                subtitle: p.subtitle,
                thumbnailUrl: p.thumbnailUrl,
                browseId: p.id,
              })),
            });
          }
        }
      } else {
        // Step 4+: Global Top Hits & Community Discoveries
        const globalHits = await searchTracks('Global top hits', 'playlists').catch(() => null);
        if (globalHits && globalHits.playlists.length > 0) {
          const title = 'Global Community Discoveries';
          if (!seenSectionTitlesRef.current.has(title.toLowerCase())) {
            seenSectionTitlesRef.current.add(title.toLowerCase());
            newSections.push({
              title,
              strapline: 'EXPAND YOUR HORIZONS',
              items: globalHits.playlists.slice(0, 10).map(p => ({
                id: p.id,
                type: 'playlist',
                title: p.title,
                subtitle: p.subtitle,
                thumbnailUrl: p.thumbnailUrl,
                browseId: p.id,
              })),
            });
          }
        }
        setHasMore(false); // Finished pagination cycle
      }

      if (newSections.length > 0) {
        // Smoothly append new sections without recreating existing ones or shifting scroll
        setSections(prev => {
          const updated = [...prev, ...newSections];
          sessionCachedHomeSections = updated;
          sessionCachedSeenTitles = seenSectionTitlesRef.current;
          return updated;
        });
      }
    } catch (err) {
      console.warn('Error expanding Home feed:', err);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore]);

  // Scroll handler for continuous progressive loading
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollTop + clientHeight >= scrollHeight - 600) {
      loadMoreContent();
    }
  };

  const handleMoodSelect = async (mood: string) => {
    if (selectedMood === mood) {
      setSelectedMood(null);
      setMoodTracks([]);
      return;
    }

    setSelectedMood(mood);
    setLoadingMood(true);
    try {
      const results = await searchTracks(`${mood} songs`, 'songs');
      if (results.songs.length > 0) {
        setMoodTracks(results.songs.slice(0, 24));
      } else {
        setMoodTracks(FALLBACK_POPULAR_SONGS);
      }
    } catch (err) {
      console.error('Failed to load mood tracks:', err);
    } finally {
      setLoadingMood(false);
    }
  };

  const handleCardClick = (item: HomeSection['items'][0]) => {
    if (item.browseId) {
      onOpenCollection(item.browseId);
    } else if (item.videoId) {
      const track: Track = {
        id: item.videoId,
        title: item.title,
        artists: cleanArtistList(item.subtitle),
        thumbnailUrl: item.thumbnailUrl,
      };
      playTrack(track);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
        <div className="w-10 h-10 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-neutral-400 font-medium tracking-wide">
          Loading your personalized feed...
        </span>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="page-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-5 space-y-7 select-none pb-28 scroll-smooth w-full min-w-0"
    >
      {/* Top Header Bar strictly matching reference */}
      <div className="flex items-center justify-between page-enter">
        <h1 className="text-2xl font-bold text-neutral-100 tracking-[-0.025em]">
          Home
        </h1>
      </div>

      {/* Mood / Category Chips Row */}
      <div className="flex items-center space-x-2.5 overflow-x-auto overflow-y-hidden no-scrollbar py-1">
        {MOOD_CHIPS.map((mood) => {
          const isActive = selectedMood === mood;
          return (
            <button
              key={mood}
              onClick={() => handleMoodSelect(mood)}
              className={`mood-chip ${isActive ? 'mood-chip-active' : ''}`}
            >
              {mood}
            </button>
          );
        })}
      </div>

      {/* Selected Mood Section */}
      {selectedMood && (
        loadingMood ? (
          <div className="flex items-center space-x-3 py-6">
            <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-neutral-400">Loading {selectedMood} tracks...</span>
          </div>
        ) : (
          <div className="page-enter">
            <MusicRow
              title={`${selectedMood} Radio`}
              strapline="CURATED MOOD"
              items={moodTracks}
              onOpenCollection={onOpenCollection}
            />
          </div>
        )
      )}

      {/* Main Dynamically Expanding Multi-Section Feed with Reusable MusicRow */}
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

      {/* Infinite Scroll Loading Indicator */}
      {loadingMore && (
        <div className="flex items-center justify-center py-6 space-x-2">
          <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-xs text-neutral-400">Loading more recommendations...</span>
        </div>
      )}
    </div>
  );
});
