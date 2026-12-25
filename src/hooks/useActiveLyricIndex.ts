import { useEffect, useRef, useState } from 'react';
import { LyricLine } from '../types/music';

const SYNC_EPSILON_SEC = 0.025;

/**
 * Binary searches sorted lyrics lines for the active index at `timeSec`.
 * Returns -1 before the first lyric line or when sitting inside an `isBreak` pause marker.
 */
export function findActiveLyricIndex(lyrics: LyricLine[], timeSec: number): number {
  if (!lyrics || lyrics.length === 0 || !Number.isFinite(timeSec) || timeSec < 0) {
    return -1;
  }

  const probe = timeSec + SYNC_EPSILON_SEC;
  let lo = 0;
  let hi = lyrics.length - 1;
  let match = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (lyrics[mid].time <= probe) {
      match = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (match < 0) return -1;
  if (lyrics[match].isBreak) return -1;
  return match;
}

/**
 * Binary searches word-level timestamps on an active LyricLine (returns -1 for line-only lyrics).
 */
export function findActiveWordIndex(line: LyricLine | undefined, timeSec: number): number {
  const words = line?.words;
  if (!words || words.length === 0 || !Number.isFinite(timeSec)) return -1;

  const probe = timeSec + SYNC_EPSILON_SEC;
  let lo = 0;
  let hi = words.length - 1;
  let match = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (words[mid].time <= probe) {
      match = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  return match;
}

interface UseActiveLyricSyncOptions {
  getAudioElement: () => HTMLAudioElement | null;
  lyrics: LyricLine[];
  trackId?: string;
  enabled?: boolean;
}

/**
 * Passive observer hook syncing active lyric line & optional word index against
 * the existing HTMLAudioElement playback clock via events + rAF while playing.
 */
export function useActiveLyricIndex({
  getAudioElement,
  lyrics,
  trackId,
  enabled = true,
}: UseActiveLyricSyncOptions): { activeIndex: number; activeWordIndex: number } {
  const [activeIndex, setActiveIndex] = useState<number>(() => {
    const audio = getAudioElement();
    if (!enabled || !audio || lyrics.length === 0) return -1;
    return findActiveLyricIndex(lyrics, audio.currentTime || 0);
  });
  const [activeWordIndex, setActiveWordIndex] = useState<number>(-1);

  const activeIdxRef = useRef<number>(activeIndex);
  const activeWordRef = useRef<number>(activeWordIndex);

  useEffect(() => {
    const audio = getAudioElement();
    if (!enabled || !audio || lyrics.length === 0) {
      if (activeIdxRef.current !== -1) {
        activeIdxRef.current = -1;
        setActiveIndex(-1);
      }
      if (activeWordRef.current !== -1) {
        activeWordRef.current = -1;
        setActiveWordIndex(-1);
      }
      return;
    }

    let rafId: number | null = null;

    const evaluate = () => {
      const now = audio.currentTime;
      const nextIdx = findActiveLyricIndex(lyrics, now);
      if (nextIdx !== activeIdxRef.current) {
        activeIdxRef.current = nextIdx;
        setActiveIndex(nextIdx);
      }

      const line = nextIdx >= 0 ? lyrics[nextIdx] : undefined;
      const nextWord = line?.words ? findActiveWordIndex(line, now) : -1;
      if (nextWord !== activeWordRef.current) {
        activeWordRef.current = nextWord;
        setActiveWordIndex(nextWord);
      }
    };

    const stopRaf = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = () => {
      evaluate();
      if (!audio.paused && !audio.ended) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const startRafIfPlaying = () => {
      evaluate();
      if (!audio.paused && !audio.ended && rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleEnded = () => {
      stopRaf();
      evaluate();
    };

    const handlePause = () => {
      stopRaf();
      evaluate();
    };

    // Immediate sync on mount / track / lyrics resolve (fixes paused-state -1 bug)
    startRafIfPlaying();

    audio.addEventListener('play', startRafIfPlaying);
    audio.addEventListener('playing', startRafIfPlaying);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('seeking', evaluate);
    audio.addEventListener('seeked', evaluate);
    audio.addEventListener('ratechange', evaluate);
    audio.addEventListener('loadedmetadata', evaluate);
    audio.addEventListener('durationchange', evaluate);
    audio.addEventListener('timeupdate', evaluate);

    return () => {
      stopRaf();
      audio.removeEventListener('play', startRafIfPlaying);
      audio.removeEventListener('playing', startRafIfPlaying);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('seeking', evaluate);
      audio.removeEventListener('seeked', evaluate);
      audio.removeEventListener('ratechange', evaluate);
      audio.removeEventListener('loadedmetadata', evaluate);
      audio.removeEventListener('durationchange', evaluate);
      audio.removeEventListener('timeupdate', evaluate);
    };
  }, [getAudioElement, lyrics, trackId, enabled]);

  return { activeIndex, activeWordIndex };
}
