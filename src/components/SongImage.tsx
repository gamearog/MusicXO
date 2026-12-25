import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Music2, User } from 'lucide-react';
import { getThumbnailUrl, isKnownBrokenArtwork, ThumbnailSize } from '../utils/thumbnail';
import { recoverTrackArtwork, getFastVerifiedArtwork } from '../services/artworkRecovery';

// Global in-memory cache to remember loaded URLs across page re-renders
const globalLoadedCache = new Set<string>();

interface SongImageProps {
  src: string | undefined | null;
  alt: string;
  size?: ThumbnailSize;
  className?: string;
  containerClassName?: string;
  fallbackType?: 'music' | 'artist';
  fallbackUrls?: string[];
  trackTitle?: string;
  trackArtist?: string;
  trackId?: string;
}

export const SongImage: React.FC<SongImageProps> = React.memo(({
  src,
  alt,
  size = 'medium',
  className = 'w-full h-full object-cover',
  containerClassName = 'relative w-full h-full overflow-hidden bg-white/[0.03]',
  fallbackType = 'music',
  fallbackUrls = [],
  trackTitle,
  trackArtist,
  trackId,
}) => {
  // Determine initial valid URL candidate
  const getInitialCandidate = (): string => {
    // 1. If src is provided and not known to be broken
    if (src && !isKnownBrokenArtwork(src)) {
      return getThumbnailUrl(src, size) || src;
    }

    // 2. Fast verified lookup
    const fastVerified = getFastVerifiedArtwork({
      id: trackId,
      title: trackTitle || alt,
      subtitle: trackArtist
    });
    if (fastVerified) {
      return getThumbnailUrl(fastVerified, size) || fastVerified;
    }

    // 3. First non-broken URL from fallbackUrls
    if (fallbackUrls && fallbackUrls.length > 0) {
      const validFallback = fallbackUrls.find(u => u && !isKnownBrokenArtwork(u));
      if (validFallback) {
        return getThumbnailUrl(validFallback, size) || validFallback;
      }
    }

    return '';
  };

  const initialUrl = getInitialCandidate();
  const isCached = initialUrl ? globalLoadedCache.has(initialUrl) : false;

  const [currentUrl, setCurrentUrl] = useState<string>(initialUrl);
  const [loaded, setLoaded] = useState(isCached);
  const [error, setError] = useState(false);

  const fallbackIdxRef = useRef<number>(0);
  const triedRecoveryRef = useRef<boolean>(false);
  const triedUrlsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef<boolean>(true);

  // Attempt live artwork recovery
  const attemptRecovery = useCallback(async () => {
    if (triedRecoveryRef.current) {
      setError(true);
      return;
    }
    triedRecoveryRef.current = true;

    const titleToSearch = trackTitle || alt;
    if (!titleToSearch) {
      setError(true);
      return;
    }

    try {
      const recovered = await recoverTrackArtwork({
        id: trackId,
        title: titleToSearch,
        subtitle: trackArtist,
      });

      if (!isMountedRef.current) return;

      if (recovered && !isKnownBrokenArtwork(recovered)) {
        const optimized = getThumbnailUrl(recovered, size) || recovered;
        if (triedUrlsRef.current.has(optimized)) {
          setError(true);
          return;
        }
        triedUrlsRef.current.add(optimized);
        setCurrentUrl(optimized);
        setError(false);
      } else {
        setError(true);
      }
    } catch {
      if (isMountedRef.current) setError(true);
    }
  }, [trackTitle, alt, trackArtist, trackId, size]);

  useEffect(() => {
    isMountedRef.current = true;
    fallbackIdxRef.current = 0;
    triedRecoveryRef.current = false;
    triedUrlsRef.current = new Set();

    const candidate = getInitialCandidate();
    if (candidate) triedUrlsRef.current.add(candidate);
    setCurrentUrl(candidate);

    if (candidate) {
      if (globalLoadedCache.has(candidate)) {
        setLoaded(true);
        setError(false);
      } else {
        setLoaded(false);
        setError(false);
      }
    } else {
      // No initial candidate: trigger recovery if we have song information
      if (trackTitle || alt) {
        setLoaded(false);
        setError(false);
        attemptRecovery();
      } else {
        setError(true);
      }
    }

    return () => {
      isMountedRef.current = false;
    };
  }, [src, trackTitle, alt, trackArtist, trackId, size]);

  const handleImageError = () => {
    // 1. Try remaining fallback URLs in the fallback chain (deduplicated after thumbnail normalization)
    const list = fallbackUrls || [];
    while (fallbackIdxRef.current < list.length) {
      const nextCandidate = list[fallbackIdxRef.current];
      fallbackIdxRef.current += 1;
      if (!nextCandidate || isKnownBrokenArtwork(nextCandidate)) continue;
      const optimized = getThumbnailUrl(nextCandidate, size) || nextCandidate;
      if (!optimized || triedUrlsRef.current.has(optimized)) continue;
      triedUrlsRef.current.add(optimized);
      setCurrentUrl(optimized);
      return;
    }

    // 2. If fallback URLs exhausted, attempt live recovery
    if (!triedRecoveryRef.current && (trackTitle || alt)) {
      attemptRecovery();
      return;
    }

    // 3. Only when all resolution and recovery attempts fail, show placeholder
    setError(true);
  };

  return (
    <div className={containerClassName}>
      {/* Dark Acrylic Skeleton Loading Shimmer: Visible while loading or recovering */}
      {!loaded && !error && (
        <div className="absolute inset-0 bg-gradient-to-r from-white/[0.03] via-white/[0.08] to-white/[0.03] animate-pulse rounded-[inherit]" />
      )}

      {/* Fallback Placeholder: Only shown when artwork genuinely cannot be resolved */}
      {error ? (
        fallbackType === 'artist' ? (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-neutral-800 to-neutral-900 text-neutral-400 select-none">
            {alt ? (
              <span className="font-bold text-2xl tracking-wider text-neutral-300">
                {alt.charAt(0).toUpperCase()}
              </span>
            ) : (
              <User className="w-8 h-8 opacity-40 text-neutral-400" />
            )}
          </div>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-white/[0.04] text-neutral-600">
            <Music2 className="w-6 h-6 opacity-40" />
          </div>
        )
      ) : currentUrl ? (
        <img
          src={currentUrl}
          alt={alt}
          loading="lazy"
          onLoad={(e) => {
            const img = e.currentTarget;
            // Detect YouTube 404 placeholder image (120x90 grey 3-dots)
            if (
              img.naturalWidth === 120 &&
              img.naturalHeight === 90 &&
              currentUrl.includes('i.ytimg.com')
            ) {
              handleImageError();
              return;
            }
            globalLoadedCache.add(currentUrl);
            setLoaded(true);
            setError(false);
          }}
          onError={handleImageError}
          className={`${className} transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : null}
    </div>
  );
});
