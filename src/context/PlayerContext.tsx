import React, { createContext, useContext, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Track, LyricLine, RepeatMode, EchoSettings, LyricsSyncMode, LyricsStatus, PlaybackDiagnostics, PlaybackStage } from '../types/music';
import { resolveStream, invalidateStreamCache, getRadioQueue, searchTracks } from '../services/innertube';
import { getSyncedLyrics } from '../services/lyrics';
import { findActiveLyricIndex } from '../hooks/useActiveLyricIndex';
import { Storage, defaultSettings } from '../services/storage';
import { extractAndApplyTheme } from '../services/colorExtractor';
import { RecommendationEngine } from '../services/recommendationEngine';
import { formatArtistNames, cleanArtistList } from '../utils/artist';

interface PlayerContextType {
  currentTrack: Track | null;
  isPlaying: boolean;
  isLoading: boolean;
  hasPlaybackError: boolean;
  playbackErrorMessage: string | null;
  playbackDiagnostics: PlaybackDiagnostics | null;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  toggleMute: () => void;
  queue: Track[];
  queueIndex: number;
  repeatMode: RepeatMode;
  isShuffle: boolean;
  lyrics: LyricLine[];
  plainLyrics: string | null;
  activeLyricIndex: number;
  lyricsSyncMode: LyricsSyncMode;
  lyricsStatus: LyricsStatus;
  lyricsProvider: string;
  isLyricsOpen: boolean;
  isQueueOpen: boolean;
  isExpandedPlayer: boolean;
  audioQualityText: string;
  settings: EchoSettings;
  updateSettings: (newSettings: Partial<EchoSettings>) => void;
  playTrack: (track: Track, newQueue?: Track[]) => Promise<void>;
  playQueueIndex: (index: number) => void;
  togglePlay: () => void;
  seek: (time: number) => void;
  setVolume: (vol: number) => void;
  next: () => void;
  prev: () => void;
  toggleRepeat: () => void;
  toggleShuffle: () => void;
  toggleLyrics: () => void;
  toggleQueue: () => void;
  setExpandedPlayer: (expanded: boolean) => void;
  addToQueue: (track: Track) => void;
  insertIntoQueue: (track: Track, index: number) => void;
  playNext: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (startIndex: number, endIndex: number) => void;
  retryCurrentTrack: () => void;
  getAudioElement: () => HTMLAudioElement | null;
}

const PlayerContext = createContext<PlayerContextType | null>(null);

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [hasPlaybackError, setHasPlaybackError] = useState(false);
  const [playbackErrorMessage, setPlaybackErrorMessage] = useState<string | null>(null);
  const [playbackDiagnostics, setPlaybackDiagnostics] = useState<PlaybackDiagnostics | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [queue, setQueue] = useState<Track[]>([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isShuffle, setIsShuffle] = useState(false);

  // Settings State
  const [settings, setSettingsState] = useState<EchoSettings>(() => Storage.getSettings());
  
  // Lyrics
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [plainLyrics, setPlainLyrics] = useState<string | null>(null);
  const [activeLyricIndex, setActiveLyricIndex] = useState(-1);
  const [lyricsSyncMode, setLyricsSyncMode] = useState<LyricsSyncMode>('none');
  const [lyricsStatus, setLyricsStatus] = useState<LyricsStatus>('idle');
  const [lyricsProvider, setLyricsProvider] = useState<string>('none');
  const [isLyricsOpen, setIsLyricsOpen] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isExpandedPlayer, setExpandedPlayer] = useState(false);
  const [audioQualityText, setAudioQualityText] = useState('160kbps Opus');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const originalQueueRef = useRef<Track[]>([]);

  // Keep state refs in sync for event listeners and async boundaries
  const queueRef = useRef<Track[]>([]);
  queueRef.current = queue;

  const queueIndexRef = useRef<number>(-1);
  queueIndexRef.current = queueIndex;

  const currentTrackRef = useRef<Track | null>(null);
  currentTrackRef.current = currentTrack;

  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;

  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;

  const durationRef = useRef<number>(duration);
  durationRef.current = duration;

  const isExpandingQueueRef = useRef<boolean>(false);

  const lyricsRef = useRef<LyricLine[]>([]);
  lyricsRef.current = lyrics;

  const repeatModeRef = useRef<RepeatMode>('off');
  repeatModeRef.current = repeatMode;

  const settingsRef = useRef<EchoSettings>(settings);
  settingsRef.current = settings;

  const nextRef = useRef<() => void>(() => {});
  const activeLyricRef = useRef<number>(-1);
  const lastTimeUpdateEmitRef = useRef<number>(0);
  const playRequestIdRef = useRef<number>(0);
  const isRecoveringStreamRef = useRef<boolean>(false);
  const midStreamRecoveryRef = useRef<string | null>(null);
  const lyricsAbortRef = useRef<AbortController | null>(null);
  const retryHandlerRef = useRef<(track: Track, resumeTime?: number) => void>(() => {});

  const updateDiagnostics = useCallback((
    patch: Partial<PlaybackDiagnostics> & { stage?: PlaybackStage }
  ) => {
    setPlaybackDiagnostics((prev) => {
      const audio = audioRef.current;
      const nextDiag: PlaybackDiagnostics = {
        videoId: patch.videoId ?? prev?.videoId ?? currentTrackRef.current?.id ?? '',
        stage: patch.stage ?? prev?.stage ?? 'idle',
        lyricsStage: patch.lyricsStage ?? prev?.lyricsStage ?? 'idle',
        client: patch.client ?? prev?.client,
        itag: patch.itag ?? prev?.itag,
        mimeType: patch.mimeType ?? prev?.mimeType,
        proxied: patch.proxied ?? prev?.proxied,
        readyState: audio?.readyState ?? 0,
        networkState: audio?.networkState ?? 0,
        errorMessage: patch.errorMessage !== undefined ? patch.errorMessage : prev?.errorMessage,
        updatedAt: Date.now(),
      };
      if (typeof window !== 'undefined') {
        (window as any).__echoPlaybackDiagnostics = nextDiag;
      }
      return nextDiag;
    });
  }, []);

  const getAudioElement = useCallback(() => audioRef.current, []);

  // Initialize Native Windows Master Volume
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (api?.getSystemVolume && settings.syncSystemVolume) {
      api.getSystemVolume().then((sysVol: number) => {
        if (typeof sysVol === 'number' && !isNaN(sysVol)) {
          setVolumeState(sysVol / 100);
        }
      }).catch((e: any) => console.warn('Could not read Windows master volume:', e));
    }
  }, [settings.syncSystemVolume]);

  // Apply Appearance CSS Variables from Settings
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--glass-blur', `${settings.glassBlur}px`);
    root.style.setProperty('--glass-opacity', `${settings.glassOpacity}`);
    if (!settings.dynamicTheme && settings.accentColor) {
      root.style.setProperty('--accent', settings.accentColor);
    }
  }, [settings.glassBlur, settings.glassOpacity, settings.dynamicTheme, settings.accentColor]);

  // Initialize HTML5 Audio ONCE on mount
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = settingsRef.current.syncSystemVolume ? 0.96 : volume * 0.96;
    audioRef.current = audio;
    if (typeof window !== 'undefined') {
      (window as any).__echoAudio = audio;
    }

    const handleTimeUpdate = () => {
      const cur = audio.currentTime;

      // Throttle global state update to at most once per second (1000ms),
      // preventing 4-8x/sec whole-application tree re-render cascades.
      const now = performance.now();
      if (now - lastTimeUpdateEmitRef.current >= 1000) {
        lastTimeUpdateEmitRef.current = now;
        setCurrentTime(cur);
      }

      // Synced lyrics line lookup from ref - strictly guarded against redundant state thrash
      const currentLyrics = lyricsRef.current;
      if (currentLyrics.length > 0) {
        const active = findActiveLyricIndex(currentLyrics, cur);
        if (active !== activeLyricRef.current) {
          activeLyricRef.current = active;
          setActiveLyricIndex(active);
        }
      }
    };

    const syncAudioDuration = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };

    const handleLoadedMetadata = () => {
      console.log('[Audio] Loaded metadata, duration:', audio.duration);
      syncAudioDuration();
      setIsLoading(false);
      setHasPlaybackError(false);
      setPlaybackErrorMessage(null);
      updateDiagnostics({ stage: 'audio_data_received', errorMessage: undefined });
    };

    const handleVolumeChange = () => {
      setIsMuted(audio.muted);
      if (!settingsRef.current.syncSystemVolume && audio.volume > 0) {
        setVolumeState(audio.volume / 0.96);
      }
    };

    const handleCanPlay = () => {
      syncAudioDuration();
      setIsLoading(false);
      setHasPlaybackError(false);
      setPlaybackErrorMessage(null);
      updateDiagnostics({ stage: 'audio_decoded', errorMessage: undefined });
    };

    const handlePlay = () => {
      console.log('[Audio] Play event fired');
      syncAudioDuration();
      setIsPlaying(true);
      if (audio.readyState >= 3) {
        setIsLoading(false);
      }
      setHasPlaybackError(false);
      setPlaybackErrorMessage(null);
    };

    const handlePlaying = () => {
      syncAudioDuration();
      setIsPlaying(true);
      setIsLoading(false);
      setHasPlaybackError(false);
      setPlaybackErrorMessage(null);
      updateDiagnostics({ stage: 'playback_started', errorMessage: undefined });
    };

    const handleWaiting = () => {
      if (!audio.paused && !audio.ended) {
        setIsLoading(true);
      }
    };

    const handleStalled = () => {
      if (!audio.paused && !audio.ended && audio.readyState < 3) {
        setIsLoading(true);
      }
    };

    const handlePause = () => {
      setIsPlaying(false);
      setIsLoading(false);
    };

    const handleEnded = () => {
      console.log('[Audio] Track ended naturally');
      const curTrack = currentTrackRef.current;
      if (curTrack) {
        RecommendationEngine.recordPlay(curTrack);
      }

      if (repeatModeRef.current === 'one') {
        audio.currentTime = 0;
        lastTimeUpdateEmitRef.current = 0;
        activeLyricRef.current = -1;
        setActiveLyricIndex(-1);
        audio.play().catch(console.warn);
      } else {
        setIsPlaying(false);
        setIsLoading(false);
        nextRef.current();
      }
    };

    const handleError = (e: any) => {
      if (isRecoveringStreamRef.current) {
        console.warn('[Audio Recovery] Direct stream failed, awaiting fallback stream...', audio.error?.code);
        return;
      }
      const errCode = audio.error?.code;
      const reason =
        errCode === 1
          ? 'Playback aborted by system'
          : errCode === 2
          ? 'Network error while streaming audio'
          : errCode === 3
          ? 'Audio stream could not be decoded'
          : errCode === 4
          ? 'Audio format or source unavailable'
          : 'Unable to play this track';

      const activeTrack = currentTrackRef.current;
      if (
        activeTrack &&
        midStreamRecoveryRef.current !== activeTrack.id &&
        (errCode === 2 || errCode === 3 || errCode === 4)
      ) {
        midStreamRecoveryRef.current = activeTrack.id;
        const resumeAt = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
        console.warn(`[Audio Recovery] Unexpected MediaError (${reason}); attempting single proxied recovery at ${resumeAt.toFixed(1)}s`);
        invalidateStreamCache(activeTrack.id);
        retryHandlerRef.current(activeTrack, resumeAt);
        return;
      }

      console.error('[Audio Error]', errCode, audio.error?.message, e);
      setIsLoading(false);
      setIsPlaying(false);
      setHasPlaybackError(true);
      setPlaybackErrorMessage(reason);
      updateDiagnostics({ stage: 'playback_failed', errorMessage: reason });
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('seeking', handleTimeUpdate);
    audio.addEventListener('seeked', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('durationchange', syncAudioDuration);
    audio.addEventListener('canplay', handleCanPlay);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('stalled', handleStalled);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);
    audio.addEventListener('volumechange', handleVolumeChange);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('seeking', handleTimeUpdate);
      audio.removeEventListener('seeked', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('durationchange', syncAudioDuration);
      audio.removeEventListener('canplay', handleCanPlay);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('stalled', handleStalled);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.removeEventListener('volumechange', handleVolumeChange);
      audioRef.current = null;
    };
  }, []); // Strictly empty dependency array so audio is never destroyed mid-playback!

  // Dynamic Theme Extraction & SMTC
  useEffect(() => {
    if (!currentTrack) return;

    // 1. Dynamic Theme extraction from album artwork
    if (settings.dynamicTheme && currentTrack.thumbnailUrl) {
      extractAndApplyTheme(currentTrack.thumbnailUrl);
    }

    // 2. Windows SMTC
    if ('mediaSession' in navigator) {
      const cleanArtist = formatArtistNames(currentTrack.artists);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: cleanArtist,
        album: currentTrack.album?.title || '',
        artwork: [
          { src: currentTrack.thumbnailUrl, sizes: '512x512', type: 'image/jpeg' }
        ]
      });

      navigator.mediaSession.setActionHandler('play', () => togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => togglePlay());
      navigator.mediaSession.setActionHandler('previoustrack', () => prev());
      navigator.mediaSession.setActionHandler('nexttrack', () => next());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime != null) seek(details.seekTime);
      });

      const api = (window as any).electronAPI;
      if (api?.updateSMTC) {
        api.updateSMTC({
          title: currentTrack.title,
          artist: cleanArtist,
          album: currentTrack.album?.title,
          coverUrl: currentTrack.thumbnailUrl
        });
      }
    }
  }, [currentTrack, settings.dynamicTheme]);

  // Dynamic Autoplay Queue Expansion: automatically fetch and append when near the end
  const checkAndExpandQueue = async (activeTrack: Track, currentIndex: number, currentQueue: Track[]) => {
    if (!settingsRef.current.autoPlay || isExpandingQueueRef.current) return;
    const remaining = currentQueue.length - 1 - currentIndex;
    if (remaining <= 4) {
      isExpandingQueueRef.current = true;
      try {
        console.log(`[Autoplay] Queue low (${remaining} tracks remaining). Fetching next recommendation batch...`);
        const session = RecommendationEngine.getSession(activeTrack);
        const newBatch = await RecommendationEngine.getRecommendations(session, activeTrack, 10);
        if (newBatch.length > 0) {
          setQueue(prev => {
            const existingIds = new Set(prev.map(t => t.id));
            const fresh = newBatch.filter(t => !existingIds.has(t.id));
            if (fresh.length === 0) return prev;
            console.log(`[Autoplay] Appended ${fresh.length} recommendations to persistent queue. Total queue: ${prev.length + fresh.length}`);
            return [...prev, ...fresh];
          });
        }
      } catch (e) {
        console.warn('[Autoplay] Failed to expand queue:', e);
      } finally {
        isExpandingQueueRef.current = false;
      }
    }
  };

  // Near-end watcher effect
  useEffect(() => {
    if (!settings.autoPlay || isExpandingQueueRef.current || queue.length === 0 || queueIndex < 0) return;
    const remaining = queue.length - 1 - queueIndex;
    if (remaining <= 4 && currentTrack) {
      checkAndExpandQueue(currentTrack, queueIndex, queue);
    }
  }, [queueIndex, queue.length, settings.autoPlay, currentTrack]);

  const updateSettings = (newSettings: Partial<EchoSettings>) => {
    const updated = Storage.saveSettings(newSettings);
    setSettingsState(updated);
  };

  /**
   * Internal pure audio playback engine: resolves stream, loads audio, extracts theme, and prewarms next track.
   */
  const loadAndPlayTrack = async (track: Track, options?: { preserveLyrics?: boolean; resumeTime?: number; forceProxy?: boolean }) => {
    const audio = audioRef.current;
    if (!audio) return;

    const requestId = ++playRequestIdRef.current;
    lyricsAbortRef.current?.abort();
    lyricsAbortRef.current = null;
    if (!options?.resumeTime) {
      midStreamRecoveryRef.current = null;
    }

    setIsLoading(true);
    setHasPlaybackError(false);
    setPlaybackErrorMessage(null);
    setCurrentTrack(track);
    setCurrentTime(options?.resumeTime || 0);
    lastTimeUpdateEmitRef.current = 0;
    activeLyricRef.current = -1;
    setDuration(0);
    if (track.duration && Number.isFinite(track.duration) && track.duration > 0) {
      setDuration(track.duration);
    }
    updateDiagnostics({
      videoId: track.id,
      stage: 'metadata_loaded',
      lyricsStage: options?.preserveLyrics ? undefined : 'loading',
      errorMessage: undefined,
    });
    if (!options?.preserveLyrics) {
      lyricsRef.current = [];
      setLyrics([]);
      setPlainLyrics(null);
      setActiveLyricIndex(-1);
      setLyricsSyncMode('none');
      setLyricsProvider('none');
      setLyricsStatus('loading');
    }

    // Save to history
    Storage.addToHistory(track);

    let targetVideoId = track.id;
    // Auto-repair ID if not valid 11-char YouTube ID (extract from thumbnail or search)
    if (!/^[a-zA-Z0-9_-]{11}$/.test(targetVideoId) && track.thumbnailUrl) {
      const match = track.thumbnailUrl.match(/\/vi\/([a-zA-Z0-9_-]{11})\//);
      if (match && match[1]) {
        targetVideoId = match[1];
        console.log(`[Playback] Auto-repaired ID for "${track.title}" from thumbnail: ${targetVideoId}`);
        track.id = targetVideoId;
      }
    }
    if (!/^[a-zA-Z0-9_-]{11}$/.test(targetVideoId)) {
      try {
        const query = `${track.title} ${formatArtistNames(track.artists)}`;
        const results = await searchTracks(query);
        if (results && results.songs && results.songs.length > 0 && results.songs[0].id) {
          targetVideoId = results.songs[0].id;
          console.log(`[Playback] Auto-resolved YouTube ID for "${track.title}": ${targetVideoId}`);
          track.id = targetVideoId;
        }
      } catch (err) {
        console.warn('[Playback] Fallback search failed:', err);
      }
    }

    if (requestId !== playRequestIdRef.current) return;

    const attemptPlayback = async (
      preferOpus: boolean,
      resolveOpts?: { skipCache?: boolean; forceProxy?: boolean }
    ) => {
      updateDiagnostics({ videoId: targetVideoId, stage: 'resolving_stream' });
      const stream = await resolveStream(targetVideoId, preferOpus, resolveOpts);
      if (requestId !== playRequestIdRef.current) return null;

      updateDiagnostics({
        videoId: targetVideoId,
        stage: 'stream_resolved',
        client: stream.client,
        itag: stream.itag,
        mimeType: stream.mimeType,
        proxied: stream.proxied,
      });

      if (stream.duration && stream.duration > 0) {
        setDuration(stream.duration);
      }
      setAudioQualityText(stream.itag === 251 ? '160kbps Opus (Ultra Fidelity)' : '130kbps AAC (High)');

      // Headroom & Loudness Normalization to eliminate digital clipping distortion
      let baseGain = 0.96;
      if (settingsRef.current.audioNormalization && typeof stream.loudnessDb === 'number' && stream.loudnessDb > 0) {
        const normFactor = Math.pow(10, -stream.loudnessDb / 20);
        baseGain = Math.max(0.4, Math.min(0.96, baseGain * normFactor));
      }

      if (settingsRef.current.syncSystemVolume) {
        audio.volume = baseGain;
      } else {
        audio.volume = Math.max(0, Math.min(1, baseGain * volumeRef.current));
      }

      updateDiagnostics({ videoId: targetVideoId, stage: 'audio_requested' });
      audio.src = stream.url;
      audio.currentTime = options?.resumeTime && options.resumeTime > 0 ? options.resumeTime : 0;
      audio.load();

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        await playPromise;
      }
      return stream;
    };

    try {
      console.log(`[Playback] Resolving stream for "${track.title}" (ID: ${targetVideoId})...`);
      const preferredOpus = settingsRef.current.forceOpus;
      let playedStream = null;

      isRecoveringStreamRef.current = true;
      try {
        playedStream = await attemptPlayback(
          preferredOpus,
          options?.forceProxy ? { skipCache: true, forceProxy: true } : undefined
        );
      } catch (primaryErr: any) {
        if (requestId !== playRequestIdRef.current) return;
        // AbortError happens when user switches tracks mid-load; don't retry stale request
        if (primaryErr?.name === 'AbortError') return;
        console.warn(`[Playback] Primary stream attempt failed (${primaryErr?.name || 'Error'}), retrying verified proxied fallback:`, primaryErr);
        invalidateStreamCache(targetVideoId);
        setIsLoading(true);
        setHasPlaybackError(false);
        setPlaybackErrorMessage(null);
        try {
          playedStream = await attemptPlayback(!preferredOpus, { skipCache: true, forceProxy: true });
        } catch (proxyErr: any) {
          if (requestId !== playRequestIdRef.current) return;
          if (proxyErr?.name === 'AbortError') return;
          // Final fallback with original codec over verified local proxy + fresh Innertube session
          playedStream = await attemptPlayback(preferredOpus, { skipCache: true, forceProxy: true });
        }
      } finally {
        if (requestId === playRequestIdRef.current) {
          isRecoveringStreamRef.current = false;
        }
      }

      if (!playedStream || requestId !== playRequestIdRef.current) return;

      setIsPlaying(true);
      setIsLoading(false);
      setHasPlaybackError(false);
      setPlaybackErrorMessage(null);
      updateDiagnostics({ videoId: targetVideoId, stage: 'playback_started', errorMessage: undefined });

      // Fetch Verified Synced/Plain Lyrics with authoritative duration, album metadata & cancellation
      if (!options?.preserveLyrics) {
        const lyricsController = new AbortController();
        lyricsAbortRef.current = lyricsController;
        const resolvedDuration = playedStream.duration && playedStream.duration > 0 ? playedStream.duration : track.duration;

        getSyncedLyrics({
          videoId: targetVideoId,
          title: track.title,
          artists: track.artists,
          album: track.album?.title,
          duration: resolvedDuration,
          signal: lyricsController.signal,
        }).then(res => {
          if (lyricsController.signal.aborted || requestId !== playRequestIdRef.current) return;
          if (res && (res.synced.length > 0 || res.plain)) {
            lyricsRef.current = res.synced;
            setLyrics(res.synced);
            setPlainLyrics(res.plain || null);
            setLyricsSyncMode(res.syncMode);
            setLyricsProvider(res.provider);
            setLyricsStatus('ready');
            updateDiagnostics({ lyricsStage: 'ready' });
            const initialActive = findActiveLyricIndex(res.synced, audioRef.current?.currentTime || 0);
            activeLyricRef.current = initialActive;
            setActiveLyricIndex(initialActive);
          } else {
            lyricsRef.current = [];
            setLyrics([]);
            setPlainLyrics(null);
            setLyricsSyncMode('none');
            setLyricsProvider('none');
            setLyricsStatus('unavailable');
            updateDiagnostics({ lyricsStage: 'unavailable' });
          }
        }).catch(() => {
          if (!lyricsController.signal.aborted && requestId === playRequestIdRef.current) {
            setLyricsStatus('error');
            updateDiagnostics({ lyricsStage: 'error' });
          }
        });
      }

      // Ultra-Low Latency Prewarm: Pre-resolve the next song in queue into memory cache
      const curQueue = queueRef.current;
      const curIdx = queueIndexRef.current;
      if (curIdx >= 0 && curIdx + 1 < curQueue.length) {
        const nextSong = curQueue[curIdx + 1];
        resolveStream(nextSong.id, settingsRef.current.forceOpus).catch(() => {});
      }
    } catch (err: any) {
      if (requestId !== playRequestIdRef.current) return;
      const reason = err?.message || 'Unable to load audio stream for this track';
      console.error('Failed to play track:', err);
      setIsLoading(false);
      setIsPlaying(false);
      setHasPlaybackError(true);
      setPlaybackErrorMessage(reason);
      updateDiagnostics({ videoId: targetVideoId, stage: 'playback_failed', errorMessage: reason });
    }
  };

  retryHandlerRef.current = (t: Track, resumeTime?: number) => {
    loadAndPlayTrack(t, { preserveLyrics: true, resumeTime, forceProxy: true });
  };

  const retryCurrentTrack = () => {
    const t = currentTrackRef.current;
    if (!t) return;
    invalidateStreamCache(t.id);
    midStreamRecoveryRef.current = null;
    loadAndPlayTrack(t, { preserveLyrics: true, forceProxy: true });
  };

  /**
   * Main entry point to play a track.
   * Preserves existing queue when clicking within the queue or advancing tracks.
   * Only creates a new session and initial recommendation queue when starting a brand new context.
   */
  const playTrack = async (track: Track, newQueue?: Track[]) => {
    // Case 1: An explicit new queue was supplied (e.g. from Album, Playlist, Collection, Liked Songs)
    if (newQueue && newQueue.length > 0) {
      originalQueueRef.current = [...newQueue];
      setQueue(newQueue);
      const idx = newQueue.findIndex(t => t.id === track.id);
      const startIdx = idx >= 0 ? idx : 0;
      setQueueIndex(startIdx);
      RecommendationEngine.startSession(track, newQueue);
      await loadAndPlayTrack(track);
      checkAndExpandQueue(track, startIdx, newQueue);
      return;
    }

    // Case 2: Track is already part of the active persistent queue (e.g. user clicked on it in the queue)
    const existingIdx = queueRef.current.findIndex(t => t.id === track.id);
    if (existingIdx >= 0) {
      // Record feedback for previous track before switching
      const prevTrack = currentTrackRef.current;
      const audio = audioRef.current;
      if (prevTrack && audio) {
        if (audio.currentTime < 30) {
          RecommendationEngine.recordSkip(prevTrack, audio.currentTime);
        } else {
          RecommendationEngine.recordPlay(prevTrack);
        }
      }

      setQueueIndex(existingIdx);
      await loadAndPlayTrack(track);
      checkAndExpandQueue(track, existingIdx, queueRef.current);
      return;
    }

    // Case 3: Brand new track selection (e.g. clicked in Home, Explore, Search) -> starts a new session
    const session = RecommendationEngine.startSession(track);
    originalQueueRef.current = [track];
    setQueue([track]);
    setQueueIndex(0);
    await loadAndPlayTrack(track);

    if (settingsRef.current.autoPlay) {
      console.log(`[Autoplay] Generating initial recommendation batch for seed: "${track.title}"...`);
      RecommendationEngine.getRecommendations(session, track, 10).then(recommendations => {
        if (recommendations.length > 0) {
          setQueue(prev => {
            // Guard: ensure user hasn't switched to another context in the meantime
            if (prev.length > 0 && prev[0].id === track.id) {
              console.log(`[Autoplay] Initial recommendations ready (${recommendations.length} tracks). Populating persistent queue.`);
              return [prev[0], ...recommendations];
            }
            return prev;
          });
        }
      });
    }
  };

  /**
   * Jump directly to an index within the existing queue without resetting or clearing the queue.
   */
  const playQueueIndex = (index: number) => {
    const curQueue = queueRef.current;
    if (index >= 0 && index < curQueue.length) {
      const prevTrack = currentTrackRef.current;
      const audio = audioRef.current;
      if (prevTrack && audio) {
        if (audio.currentTime < 30) {
          RecommendationEngine.recordSkip(prevTrack, audio.currentTime);
        } else {
          RecommendationEngine.recordPlay(prevTrack);
        }
      }

      setQueueIndex(index);
      loadAndPlayTrack(curQueue[index]);
      checkAndExpandQueue(curQueue[index], index, curQueue);
    }
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      if (!audio.src || audio.src === '' || audio.src === window.location.href || audio.error) {
        console.log('[Playback] audio.src is empty or in error state, reloading track...');
        loadAndPlayTrack(currentTrack, { preserveLyrics: true });
      } else {
        audio.play().then(() => setIsPlaying(true)).catch((err) => {
          console.warn('[Playback] audio.play() failed, attempting full reload:', err);
          loadAndPlayTrack(currentTrack, { preserveLyrics: true });
        });
      }
    }
  };

  const seek = (time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const maxDur = durationRef.current > 0 ? durationRef.current : (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : time);
    const clamped = Math.max(0, Math.min(maxDur, time));
    audio.currentTime = clamped;
    lastTimeUpdateEmitRef.current = performance.now();
    setCurrentTime(clamped);

    // Immediately sync lyrics position on seek
    const currentLyrics = lyricsRef.current;
    if (currentLyrics.length > 0) {
      const active = findActiveLyricIndex(currentLyrics, clamped);
      if (active !== activeLyricRef.current) {
        activeLyricRef.current = active;
        setActiveLyricIndex(active);
      }
    }
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const nextMuted = !audio.muted;
    audio.muted = nextMuted;
    setIsMuted(nextMuted);

    const api = (window as any).electronAPI;
    if (settingsRef.current.syncSystemVolume && api?.setSystemMute) {
      api.setSystemMute(nextMuted);
    }
  };

  const setVolume = (vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);

    const audio = audioRef.current;
    if (audio) {
      if (clamped > 0 && audio.muted) {
        audio.muted = false;
        setIsMuted(false);
      } else if (clamped === 0 && !audio.muted) {
        audio.muted = true;
        setIsMuted(true);
      }

      const api = (window as any).electronAPI;
      if (settings.syncSystemVolume && api?.setSystemVolume) {
        api.setSystemVolume(Math.round(clamped * 100));
        audio.volume = 0.96;
      } else {
        audio.volume = clamped * 0.96;
      }
    }
  };

  const next = () => {
    const curQueue = queueRef.current;
    const curIdx = queueIndexRef.current;
    const curTrack = currentTrackRef.current;
    const audio = audioRef.current;

    if (curQueue.length === 0) return;

    // Record feedback for track being transitioned away from
    if (curTrack && audio) {
      if (audio.currentTime < 30) {
        RecommendationEngine.recordSkip(curTrack, audio.currentTime);
      } else {
        RecommendationEngine.recordPlay(curTrack);
      }
    }

    const nextIdx = curIdx + 1;
    if (nextIdx < curQueue.length) {
      // PRESERVE QUEUE: Advance index and load track from existing queue!
      setQueueIndex(nextIdx);
      loadAndPlayTrack(curQueue[nextIdx]);
      checkAndExpandQueue(curQueue[nextIdx], nextIdx, curQueue);
    } else if (repeatModeRef.current === 'all') {
      setQueueIndex(0);
      loadAndPlayTrack(curQueue[0]);
    } else if (curTrack && settingsRef.current.autoPlay) {
      // End reached: urgently fetch next batch and append
      setIsLoading(true);
      const session = RecommendationEngine.getSession(curTrack);
      RecommendationEngine.getRecommendations(session, curTrack, 10).then(more => {
        if (more.length > 0) {
          setQueue(prev => [...prev, ...more]);
          setQueueIndex(nextIdx);
          loadAndPlayTrack(more[0]);
        } else {
          setIsLoading(false);
        }
      }).catch(() => {
        setIsLoading(false);
      });
    }
  };
  nextRef.current = next;

  const prev = () => {
    const audio = audioRef.current;
    const curIdx = queueIndexRef.current;
    const curQueue = queueRef.current;

    if (!audio) return;
    if (audio.currentTime > 3) {
      seek(0);
    } else if (curIdx > 0 && curIdx - 1 < curQueue.length) {
      const prevIdx = curIdx - 1;
      setQueueIndex(prevIdx);
      loadAndPlayTrack(curQueue[prevIdx]);
    } else {
      seek(0);
    }
  };

  const toggleRepeat = () => {
    setRepeatMode(prev => {
      if (prev === 'off') return 'all';
      if (prev === 'all') return 'one';
      return 'off';
    });
  };

  const toggleShuffle = () => {
    setIsShuffle(prev => {
      const nextShuffle = !prev;
      if (nextShuffle) {
        if (queue.length > 1 && queueIndex >= 0) {
          const played = queue.slice(0, queueIndex + 1);
          const remaining = queue.slice(queueIndex + 1);
          for (let i = remaining.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
          }
          setQueue([...played, ...remaining]);
        }
      } else {
        if (originalQueueRef.current.length > 0) {
          setQueue([...originalQueueRef.current]);
          if (currentTrack) {
            const idx = originalQueueRef.current.findIndex(t => t.id === currentTrack.id);
            if (idx >= 0) setQueueIndex(idx);
          }
        }
      }
      return nextShuffle;
    });
  };

  const toggleLyrics = () => setIsLyricsOpen(prev => !prev);
  const toggleQueue = () => setIsQueueOpen(prev => !prev);

  const addToQueue = (track: Track) => {
    setQueue(prev => [...prev, track]);
  };

  const insertIntoQueue = (track: Track, index: number) => {
    setQueue(prev => {
      const nextQueue = [...prev];
      const target = Math.max(0, Math.min(index, nextQueue.length));
      nextQueue.splice(target, 0, track);
      return nextQueue;
    });
    setQueueIndex(prevIdx => {
      if (prevIdx >= 0 && index <= prevIdx) {
        return prevIdx + 1;
      }
      return prevIdx;
    });
  };

  const playNext = (track: Track) => {
    setQueue(prev => {
      const curIdx = queueIndexRef.current;
      const nextQueue = [...prev];
      if (curIdx >= 0 && curIdx < nextQueue.length) {
        nextQueue.splice(curIdx + 1, 0, track);
      } else {
        nextQueue.push(track);
      }
      return nextQueue;
    });
  };

  const removeFromQueue = (index: number) => {
    setQueue(prev => prev.filter((_, i) => i !== index));
    if (index < queueIndex) {
      setQueueIndex(prev => prev - 1);
    }
  };

  const reorderQueue = (startIndex: number, endIndex: number) => {
    if (startIndex === endIndex || startIndex < 0 || endIndex < 0) return;
    setQueue(prev => {
      if (startIndex >= prev.length || endIndex >= prev.length) return prev;
      const result = Array.from(prev);
      const [removed] = result.splice(startIndex, 1);
      result.splice(endIndex, 0, removed);
      return result;
    });
    setQueueIndex(prevIdx => {
      if (prevIdx < 0) return prevIdx;
      if (prevIdx === startIndex) return endIndex;
      if (startIndex < prevIdx && endIndex >= prevIdx) return prevIdx - 1;
      if (startIndex > prevIdx && endIndex <= prevIdx) return prevIdx + 1;
      return prevIdx;
    });
  };

  // Broadcast playback state updates to Dynamic Island
  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.updateDynamicIslandPlayback) {
      const playbackStatus = !currentTrack
        ? 'idle'
        : hasPlaybackError
          ? 'error'
          : isLoading
            ? 'buffering'
            : isPlaying
              ? 'playing'
              : audioRef.current?.ended
                ? 'stopped'
                : 'paused';

      window.electronAPI.updateDynamicIslandPlayback({
        currentTrack: currentTrack ? {
          id: currentTrack.id,
          title: currentTrack.title,
          artists: currentTrack.artists,
          thumbnailUrl: currentTrack.thumbnailUrl,
          duration: duration || currentTrack.duration || 0,
        } : null,
        isPlaying,
        isLoading,
        hasError: hasPlaybackError,
        playbackStatus,
        currentTime,
        duration: duration || currentTrack?.duration || 0,
      });
    }
  }, [currentTrack, isPlaying, isLoading, hasPlaybackError, currentTime, duration]);

  // Synchronize Dynamic Island Width setting with Electron main process
  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.setDynamicIslandWidth) {
      window.electronAPI.setDynamicIslandWidth(Number(settings.dynamicIslandWidth ?? 108));
    }
  }, [settings.dynamicIslandWidth]);

  // Synchronize Dynamic Island Expanded Size setting with Electron main process
  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.setDynamicIslandExpandedSize) {
      window.electronAPI.setDynamicIslandExpandedSize(settings.dynamicIslandExpandedSize ?? 'compact', false);
    }
  }, [settings.dynamicIslandExpandedSize]);

  // Synchronize Dynamic Island toggle state with Electron main process
  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.toggleDynamicIsland) {
      window.electronAPI.toggleDynamicIsland(Boolean(settings.dynamicIsland ?? true));
    }
  }, [settings.dynamicIsland]);

  // Synchronize Dynamic Island Auto-Hide on Fullscreen state
  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.toggleDynamicIslandAutoHide) {
      window.electronAPI.toggleDynamicIslandAutoHide(Boolean(settings.dynamicIslandAutoHideFullscreen ?? false));
    }
  }, [settings.dynamicIslandAutoHideFullscreen]);

  // Listen for playback actions initiated from Dynamic Island (togglePlay, next, prev, seek)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.onDynamicIslandAction) {
      const unsubscribe = window.electronAPI.onDynamicIslandAction((data) => {
        if (!data) return;
        if (data.action === 'togglePlay') {
          togglePlay();
        } else if (data.action === 'next') {
          next();
        } else if (data.action === 'prev') {
          prev();
        } else if (data.action === 'seek' && typeof data.payload?.time === 'number') {
          seek(data.payload.time);
        } else if (data.action === 'openQueue') {
          setIsQueueOpen(true);
        }
      });
      return () => {
        unsubscribe();
      };
    }
  }, [togglePlay, next, prev, seek]);

  const contextValue = useMemo<PlayerContextType>(() => ({
    currentTrack,
    isPlaying,
    isLoading,
    hasPlaybackError,
    playbackErrorMessage,
    playbackDiagnostics,
    currentTime,
    duration,
    volume,
    isMuted,
    toggleMute,
    queue,
    queueIndex,
    repeatMode,
    isShuffle,
    lyrics,
    plainLyrics,
    activeLyricIndex,
    lyricsSyncMode,
    lyricsStatus,
    lyricsProvider,
    isLyricsOpen,
    isQueueOpen,
    isExpandedPlayer,
    audioQualityText,
    settings,
    updateSettings,
    playTrack,
    playQueueIndex,
    togglePlay,
    seek,
    setVolume,
    next,
    prev,
    toggleRepeat,
    toggleShuffle,
    toggleLyrics,
    toggleQueue,
    setExpandedPlayer,
    addToQueue,
    insertIntoQueue,
    playNext,
    removeFromQueue,
    reorderQueue,
    retryCurrentTrack,
    getAudioElement,
  }), [
    currentTrack,
    isPlaying,
    isLoading,
    hasPlaybackError,
    playbackErrorMessage,
    playbackDiagnostics,
    currentTime,
    duration,
    volume,
    isMuted,
    queue,
    queueIndex,
    repeatMode,
    isShuffle,
    lyrics,
    plainLyrics,
    activeLyricIndex,
    lyricsSyncMode,
    lyricsStatus,
    lyricsProvider,
    isLyricsOpen,
    isQueueOpen,
    isExpandedPlayer,
    audioQualityText,
    settings,
    getAudioElement,
  ]);

  return (
    <PlayerContext.Provider value={contextValue}>
      {children}
    </PlayerContext.Provider>
  );
};

export const usePlayer = () => {
  const context = useContext(PlayerContext);
  if (!context) {
    throw new Error('usePlayer must be used within a PlayerProvider');
  }
  return context;
};

/**
 * Hook for high-precision, 60fps audio scrubber updates without re-rendering parent page layouts.
 */
export const usePlayerTime = (): number => {
  const { getAudioElement, currentTime: fallbackTime, isPlaying, currentTrack } = usePlayer();
  const [time, setTime] = useState<number>(() => {
    const audio = getAudioElement();
    return audio && Number.isFinite(audio.currentTime) ? audio.currentTime : fallbackTime;
  });

  // Reset time immediately when track changes
  useEffect(() => {
    const audio = getAudioElement();
    setTime(audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0);
  }, [currentTrack?.id]);

  useEffect(() => {
    const audio = getAudioElement();
    if (!audio) return;

    let rafId: number | null = null;
    let lastReportedTime = -1;

    const syncTime = () => {
      const cur = audio.currentTime;
      if (Number.isFinite(cur) && Math.abs(cur - lastReportedTime) >= 0.05) {
        lastReportedTime = cur;
        setTime(cur);
      }
    };

    const tick = () => {
      syncTime();
      if (!audio.paused && !audio.ended) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const handlePlay = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(tick);
    };

    const handleStop = () => {
      if (rafId) cancelAnimationFrame(rafId);
      syncTime();
    };

    const handleSeeked = () => {
      const cur = audio.currentTime;
      if (Number.isFinite(cur)) {
        lastReportedTime = cur;
        setTime(cur);
      }
    };

    audio.addEventListener('timeupdate', syncTime);
    audio.addEventListener('seeking', syncTime);
    audio.addEventListener('seeked', handleSeeked);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handleStop);
    audio.addEventListener('ended', handleStop);

    if (!audio.paused && !audio.ended) {
      rafId = requestAnimationFrame(tick);
    } else {
      syncTime();
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      audio.removeEventListener('timeupdate', syncTime);
      audio.removeEventListener('seeking', syncTime);
      audio.removeEventListener('seeked', handleSeeked);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handleStop);
      audio.removeEventListener('ended', handleStop);
    };
  }, [getAudioElement, isPlaying]);

  return time;
};
