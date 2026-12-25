import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minimize2, Minus, SlidersHorizontal, X } from 'lucide-react';
import '../cinematic.css';
import { usePlayer } from '../../../context/PlayerContext';
import { AmbientPalette, extractAmbientPalette } from '../../../services/colorExtractor';
import { formatArtistNames } from '../../../utils/artist';
import { SongImage } from '../../../components/SongImage';
import { CinematicSettings } from '../types';
import {
  loadCinematicSettings,
  resetCinematicSettings,
  saveCinematicSettings,
} from '../storage/cinematicSettings';
import { computeCinematicContrast } from '../utils/contrastManager';
import { CinematicSceneRenderer } from './CinematicSceneRenderer';
import { KineticLyricsStage } from './KineticLyricsStage';
import { CinematicPlaybackBar } from './CinematicPlaybackBar';
import { CinematicSettingsDrawer } from './CinematicSettingsDrawer';
import { LineLyrCanvas } from '../../linelyr';

interface CinematicModeViewProps {
  isExiting: boolean;
  onExit: () => void;
}

export const CinematicModeView: React.FC<CinematicModeViewProps> = ({ isExiting, onExit }) => {
  const {
    currentTrack,
    isPlaying,
    lyrics,
    plainLyrics,
    lyricsSyncMode,
    lyricsStatus,
    seek,
    getAudioElement,
  } = usePlayer();

  const currentTrackIdRef = useRef<string | undefined>(currentTrack?.id);

  const [settings, setSettings] = useState<CinematicSettings>(() => loadCinematicSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [wordPulseState, setWordPulseState] = useState<{
    trackId: string | undefined;
    value: number;
  }>({ trackId: undefined, value: 0 });
  const [paletteState, setPaletteState] = useState<{
    trackId: string | undefined;
    thumbnailUrl: string | undefined;
    palette: AmbientPalette | null;
  }>({ trackId: undefined, thumbnailUrl: undefined, palette: null });
  const [chromeActive, setChromeActive] = useState(true);
  const idleTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  // Keep Electron window maximized (never OS fullscreen so Windows taskbar stays accessible)
  useEffect(() => {
    window.electronAPI?.setCinematicWindowMode?.(!isExiting);
  }, [isExiting]);

  useEffect(() => {
    return () => {
      window.electronAPI?.setCinematicWindowMode?.(false);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  // Sync track id ref & cancel pending word-pulse decay timer immediately on track change
  useEffect(() => {
    currentTrackIdRef.current = currentTrack?.id;
    if (pulseTimerRef.current) {
      window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
  }, [currentTrack?.id]);

  // Extract artwork palette asynchronously for adaptive highlights and album-tinted contrast
  useEffect(() => {
    let active = true;
    const url = currentTrack?.thumbnailUrl;
    const tid = currentTrack?.id;
    if (!url || !tid) return;
    extractAmbientPalette(url)
      .then((res) => {
        if (active) setPaletteState({ trackId: tid, thumbnailUrl: url, palette: res });
      })
      .catch(() => {
        if (active) setPaletteState({ trackId: tid, thumbnailUrl: url, palette: null });
      });
    return () => {
      active = false;
    };
  }, [currentTrack?.id, currentTrack?.thumbnailUrl]);

  const palette =
    currentTrack?.id &&
    currentTrack?.thumbnailUrl &&
    paletteState.trackId === currentTrack.id &&
    paletteState.thumbnailUrl === currentTrack.thumbnailUrl
      ? paletteState.palette
      : null;

  const wordPulse =
    currentTrack?.id && wordPulseState.trackId === currentTrack.id ? wordPulseState.value : 0;

  const handleExit = useCallback(() => {
    setIsSettingsOpen(false);
    onExit();
  }, [onExit]);

  // Escape closes Settings drawer first, then exits Cinematic Mode cleanly
  useEffect(() => {
    if (isExiting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (isSettingsOpen) {
          setIsSettingsOpen(false);
        } else {
          handleExit();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isExiting, isSettingsOpen, handleExit]);

  // Auto-fade top chrome after cursor inactivity so nothing distracts from the cinema stage
  const pingActivity = useCallback(() => {
    setChromeActive(true);
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      setChromeActive(false);
    }, 3200);
  }, []);

  useEffect(() => {
    if (isExiting) return;
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      setChromeActive(false);
    }, 3200);
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [isExiting]);

  const updateSettings = useCallback((patch: Partial<CinematicSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveCinematicSettings(next);
      return next;
    });
  }, []);

  const handleSaveAsDefault = useCallback(() => {
    setSettings((prev) => {
      const next: CinematicSettings = {
        ...prev,
        defaultSceneId: prev.sceneId,
        defaultAnimationId: prev.animationId,
      };
      saveCinematicSettings(next);
      return next;
    });
  }, []);

  const handleResetDefaults = useCallback(() => {
    const fresh = resetCinematicSettings();
    setSettings(fresh);
  }, []);

  const handleWordChange = useCallback(() => {
    const tid = currentTrackIdRef.current;
    if (!tid) return;
    setWordPulseState({ trackId: tid, value: 1 });
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setWordPulseState((prev) => (prev.trackId === tid ? { trackId: tid, value: 0 } : prev));
      pulseTimerRef.current = null;
    }, 180);
  }, []);

  const contrast = useMemo(
    () =>
      computeCinematicContrast(
        settings.sceneId,
        settings.lyricsPosition,
        settings.colorBehavior,
        palette,
        settings.bgMovementIntensity
      ),
    [
      settings.sceneId,
      settings.lyricsPosition,
      settings.colorBehavior,
      palette,
      settings.bgMovementIntensity,
    ]
  );

  const showTopChrome = (chromeActive || isSettingsOpen) && !isExiting;
  const artistLine = currentTrack ? formatArtistNames(currentTrack.artists) : '';

  return createPortal(
    <div
      data-testid="cinematic-mode-root"
      onMouseMove={pingActivity}
      onMouseDown={pingActivity}
      className={`cinematic-overlay-root ${isExiting ? 'is-exiting' : ''}`}
    >
      {/* Layer 1: Atmospheric 3D / Canvas Visual Scene */}
      <CinematicSceneRenderer
        sceneId={settings.sceneId}
        intensity={settings.bgMovementIntensity}
        isPlaying={isPlaying}
        palette={palette}
        wordPulse={wordPulse}
      />

      {/* Layer 2: Subtle Auto-Fading Top Drag Bar */}
      <header
        data-testid="cinematic-top-bar"
        className={`fixed top-0 inset-x-0 h-12 z-30 flex items-center justify-between px-4 window-drag-region transition-opacity duration-300 ${
          showTopChrome ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Top-left: Whisper-quiet song tag */}
        <div
          className={`flex items-center space-x-2.5 window-no-drag ${
            showTopChrome ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          {currentTrack && (
            <div className="flex items-center space-x-2.5 px-3 py-1.5 rounded-full bg-[#060b16]/55 backdrop-blur-md border border-white/[0.1] shadow-[0_6px_20px_rgba(0,0,0,0.4)]">
              <div className="w-5 h-5 rounded-md overflow-hidden flex-shrink-0 border border-white/10">
                <SongImage
                  src={currentTrack.thumbnailUrl}
                  alt={currentTrack.title}
                  size="small"
                  trackId={currentTrack.id}
                  trackTitle={currentTrack.title}
                  trackArtist={artistLine}
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="text-xs font-semibold text-white/90 max-w-[180px] truncate">
                {currentTrack.title}
              </span>
              {artistLine && (
                <span className="text-[11px] text-white/55 hidden sm:inline max-w-[140px] truncate">
                  · {artistLine}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Top-right: Customize, Exit & Window Minimize/Close */}
        <div
          className={`flex items-center space-x-1.5 window-no-drag ${
            !isExiting ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <button
            onClick={() => setIsSettingsOpen((v) => !v)}
            data-testid="cinematic-customize-btn"
            className={`cinematic-tactile-btn flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md border ${
              isSettingsOpen
                ? 'bg-sky-100 text-slate-950 border-white shadow-[0_4px_18px_rgba(125,211,252,0.35)]'
                : 'bg-[#060b16]/55 text-white/85 border-white/[0.12] hover:bg-white/[0.14] hover:border-white/25'
            }`}
            title="Cinematic Mode Settings"
            aria-label="Cinematic Mode Settings"
            aria-expanded={isSettingsOpen}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Customize</span>
          </button>

          <button
            onClick={handleExit}
            data-testid="cinematic-exit-btn"
            className="cinematic-tactile-btn flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#060b16]/55 text-white/85 border border-white/[0.12] backdrop-blur-md hover:bg-white/[0.14] hover:border-white/25"
            title="Exit Cinematic Mode (Esc)"
            aria-label="Exit Cinematic Mode"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </button>

          <div className="flex items-center ml-1 rounded-full bg-[#060b16]/55 border border-white/[0.1] backdrop-blur-md overflow-hidden">
            <button
              onClick={() => window.electronAPI?.minimize?.()}
              data-testid="cinematic-minimize-btn"
              className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 transition-colors"
              title="Minimize"
              aria-label="Minimize Window"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => window.electronAPI?.close?.()}
              data-testid="cinematic-close-btn"
              className="p-1.5 text-white/70 hover:text-white hover:bg-rose-500/85 transition-colors"
              title="Close App"
              aria-label="Close Window"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Layer 3: Interactive Kinetic Synchronized Lyrics Stage (or optional LineLyr Constellation) */}
      <main className="w-full h-full relative">
        {settings.lyricsPresentation === 'linelyr' ? (
          <LineLyrCanvas
            variant="cinematic"
            lyrics={lyrics}
            plainLyrics={plainLyrics ?? undefined}
            syncMode={lyricsSyncMode}
            lyricsStatus={lyricsStatus}
            trackId={currentTrack?.id}
            trackTitle={currentTrack?.title}
            trackArtist={artistLine}
            isPlaying={isPlaying}
            getAudioElement={getAudioElement}
            onSeek={seek}
            className="w-full h-full px-8 sm:px-16"
          />
        ) : (
          <KineticLyricsStage
            settings={settings}
            contrast={contrast}
            onWordChange={handleWordChange}
          />
        )}
      </main>

      {/* Layer 4: Compact Glossy Bottom Player Pill */}
      <CinematicPlaybackBar
        visible={settings.showPlaybackBar}
        barStyle={settings.playbackBarStyle}
        isSettingsOpen={isSettingsOpen}
        onToggleSettings={() => setIsSettingsOpen((v) => !v)}
        onExit={handleExit}
      />

      {/* Layer 5: Isolated Liquid-Glass Cinematic Settings Drawer */}
      <CinematicSettingsDrawer
        isOpen={isSettingsOpen}
        settings={settings}
        onUpdate={updateSettings}
        onSaveAsDefault={handleSaveAsDefault}
        onResetDefaults={handleResetDefaults}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>,
    document.body
  );
};
