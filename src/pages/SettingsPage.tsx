import React, { useEffect, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { Storage, defaultSettings } from '../services/storage';
import { clearLyricsCache } from '../services/lyrics';
import {
  loadLineLyrSettings,
  saveLineLyrSettings,
  subscribeLineLyrSettings,
  LineLyrSettings,
  LyricsPresentationMode,
} from '../features/linelyr';
import { StudyModeSettingsSection, resetStudyModeSettings } from '../features/studyMode';
import {
  Sparkles, Volume2, ShieldCheck, RefreshCw,
  Radio, Sliders, Check, Mic2
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings } = usePlayer();
  const [savedMessage, setSavedMessage] = useState(false);
  const [lineLyrSettings, setLineLyrSettings] = useState<LineLyrSettings>(() =>
    loadLineLyrSettings()
  );

  useEffect(() => {
    return subscribeLineLyrSettings((next) => {
      setLineLyrSettings(next);
    });
  }, []);

  const flashSaved = () => {
    setSavedMessage(true);
    setTimeout(() => setSavedMessage(false), 1500);
  };

  const handleUpdate = (partial: Parameters<typeof updateSettings>[0]) => {
    updateSettings(partial);
    flashSaved();
  };

  const handleLineLyrUpdate = (patch: Partial<LineLyrSettings>) => {
    const next = saveLineLyrSettings(patch);
    setLineLyrSettings(next);
    flashSaved();
  };

  const handleClearCache = () => {
    clearLyricsCache();
    Storage.clearCacheAndHistory();
    flashSaved();
  };

  const handleResetDefaults = () => {
    updateSettings(defaultSettings);
    const next = saveLineLyrSettings({
      borderGlow: false,
      lineOpacity: 0.62,
      motionIntensity: 1.0,
      nodeDensity: 'balanced',
    });
    setLineLyrSettings(next);
    resetStudyModeSettings();
    alert('Settings reset to factory defaults.');
  };

  const activeLyricsMode: LyricsPresentationMode =
    settings.lyricsMode === 'linelyr' ? 'linelyr' : 'standard';
  const isBorderGlowEnabled = Boolean(
    settings.lineLyrBorderGlow ?? lineLyrSettings.borderGlow
  );

  const presetAccents = [
    { name: 'Echo Crimson', hex: '#ED5564' },
    { name: 'Electric Purple', hex: '#A855F7' },
    { name: 'Cyber Neon Cyan', hex: '#06B6D4' },
    { name: 'Emerald Wave', hex: '#10B981' },
    { name: 'Sunset Amber', hex: '#F59E0B' },
    { name: 'Pure White', hex: '#FFFFFF' }
  ];

  return (
    <div className="flex-1 w-full overflow-y-auto overflow-x-hidden min-w-0 min-h-0 px-4 sm:px-6 py-5 space-y-7 select-none pb-28 page-scroll">
      {/* Title */}
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Settings</h1>
          <p className="text-xs text-neutral-400 mt-1">Configure audio fidelity, Liquid Glass parameters, and system integrations</p>
        </div>
        {savedMessage && (
          <span className="text-xs px-3 py-1 rounded-full bg-accent/20 text-accent border border-accent/30 font-medium animate-pulse">
            Settings saved
          </span>
        )}
      </div>

      {/* 1. Appearance & Liquid Glass */}
      <section className="space-y-4">
        <div className="flex items-center space-x-2 text-xs font-bold text-accent uppercase tracking-wider">
          <Sparkles className="w-4 h-4" />
          <span>Appearance & Themes</span>
        </div>

        <div className="p-5 rounded-3xl liquid-glass border border-white/10 space-y-5">
          {/* Player Theme Selection: Normal and Casual only per requirement 12 */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Application Theme</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Choose your visual aesthetic: Normal or Casual glass</p>
            </div>
            <div className="flex items-center space-x-1.5 bg-white/[0.04] p-1 rounded-2xl border border-white/[0.08]">
              <button
                onClick={() => handleUpdate({ playerTheme: 'default' })}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
                  (settings.playerTheme ?? 'default') !== 'casual'
                    ? 'bg-accent text-white shadow-md'
                    : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                Normal
              </button>
              <button
                onClick={() => handleUpdate({ playerTheme: 'casual' })}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
                  settings.playerTheme === 'casual'
                    ? 'bg-accent text-white shadow-md'
                    : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                Casual
              </button>
            </div>
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Cinematic Ambient Light Mode */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Cinematic Ambient Light</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Subtle, music-reactive atmospheric background lighting in the full player</p>
            </div>
            <input
              type="checkbox"
              checked={settings.ambientLight}
              onChange={(e) => handleUpdate({ ambientLight: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Dynamic Theme Color */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Dynamic Album Art Theme</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Dynamically adapt app accents and ambient glows to current playing song</p>
            </div>
            <input
              type="checkbox"
              checked={settings.dynamicTheme}
              onChange={(e) => handleUpdate({ dynamicTheme: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>

          {/* Accent Color Palette (when dynamic theme is disabled) */}
          {!settings.dynamicTheme && (
            <>
              <div className="border-t border-white/[0.06]" />
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">Custom Accent Color</h3>
                  <p className="text-xs text-neutral-400 mt-0.5">Select a static accent color for buttons, badges, and sliders</p>
                </div>
                <div className="flex items-center space-x-2">
                  {presetAccents.map(c => (
                    <button
                      key={c.hex}
                      onClick={() => handleUpdate({ accentColor: c.hex })}
                      className="w-6 h-6 rounded-full border border-white/20 flex items-center justify-center transition-transform hover:scale-110"
                      style={{ backgroundColor: c.hex }}
                      title={c.name}
                    >
                      {settings.accentColor === c.hex && (
                        <Check className="w-3.5 h-3.5 text-black stroke-[3]" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="border-t border-white/[0.06]" />

          {/* Glass Blur Slider */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Backdrop Blur Strength</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Dense frosted glass diffusion depth</p>
            </div>
            <div className="flex items-center space-x-3 w-48">
              <input
                type="range"
                min="8"
                max="40"
                value={settings.glassBlur}
                onChange={(e) => handleUpdate({ glassBlur: parseInt(e.target.value) })}
                className="w-full accent-accent"
              />
              <span className="text-xs font-mono text-neutral-300 w-8">{settings.glassBlur}px</span>
            </div>
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Surface Opacity Slider */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Glass Surface Opacity</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Translucent acrylic panel darkness level</p>
            </div>
            <div className="flex items-center space-x-3 w-48">
              <input
                type="range"
                min="0.1"
                max="0.9"
                step="0.05"
                value={settings.glassOpacity}
                onChange={(e) => handleUpdate({ glassOpacity: parseFloat(e.target.value) })}
                className="w-full accent-accent"
              />
              <span className="text-xs font-mono text-neutral-300 w-8">{Math.round(settings.glassOpacity * 100)}%</span>
            </div>
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Pure Black Mode */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Pure OLED Black Mode</h3>
              <p className="text-xs text-neutral-400 mt-0.5">True pitch-black background for OLED contrast</p>
            </div>
            <input
              type="checkbox"
              checked={settings.pureBlack}
              onChange={(e) => handleUpdate({ pureBlack: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>
        </div>
      </section>

      {/* 2. Lyrics & LineLyr */}
      <section id="settings-lyrics-section" className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 text-xs font-bold text-accent uppercase tracking-wider">
            <Mic2 className="w-4 h-4" />
            <span>Lyrics &amp; LineLyr</span>
          </div>
          <span className="text-[11px] font-medium text-neutral-400">
            Lyrics &rarr; LineLyr
          </span>
        </div>

        <div className="p-5 rounded-3xl liquid-glass border border-white/10 space-y-5">
          {/* Control 1: Default Lyrics Mode */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Default Lyrics Mode</h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Choose between classic scrolling synced lyrics and LineLyr connected constellation mode
              </p>
            </div>
            <div className="flex items-center space-x-1.5 bg-white/[0.04] p-1 rounded-2xl border border-white/[0.08] self-start sm:self-auto flex-shrink-0">
              <button
                type="button"
                data-testid="settings-lyrics-mode-standard"
                aria-pressed={activeLyricsMode === 'standard'}
                onClick={() => handleUpdate({ lyricsMode: 'standard' })}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
                  activeLyricsMode === 'standard'
                    ? 'bg-accent text-white shadow-md'
                    : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                Standard Lyrics
              </button>
              <button
                type="button"
                data-testid="settings-lyrics-mode-linelyr"
                aria-pressed={activeLyricsMode === 'linelyr'}
                onClick={() => handleUpdate({ lyricsMode: 'linelyr' })}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
                  activeLyricsMode === 'linelyr'
                    ? 'bg-accent text-white shadow-md'
                    : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                LineLyr
              </button>
            </div>
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* LineLyr Subsection */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-300">
                LineLyr
              </span>
              <span className="text-[10px] text-neutral-500">
                Settings &rarr; Lyrics &rarr; LineLyr
              </span>
            </div>

            {/* Control 2: Border Glow */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-white">Border Glow</h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Adds a subtle artwork-matched border glow around the active artwork thumbnail (off by default, restrained, no harsh neon).
                </p>
              </div>
              <input
                type="checkbox"
                data-testid="settings-linelyr-border-glow-toggle"
                aria-label="LineLyr Border Glow"
                checked={isBorderGlowEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  handleUpdate({ lineLyrBorderGlow: checked });
                  handleLineLyrUpdate({ borderGlow: checked });
                }}
                className="w-5 h-5 accent-accent rounded cursor-pointer flex-shrink-0"
              />
            </div>

            <div className="border-t border-white/[0.06]" />

            {/* Control 3a: Line Opacity */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-white">Line Opacity</h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Adjusts connecting vector visibility between constellation nodes
                </p>
              </div>
              <div className="flex items-center space-x-3 w-48 flex-shrink-0">
                <input
                  type="range"
                  data-testid="settings-linelyr-line-opacity"
                  aria-label="LineLyr Line Opacity"
                  min="0.25"
                  max="0.9"
                  step="0.05"
                  value={lineLyrSettings.lineOpacity}
                  onChange={(e) =>
                    handleLineLyrUpdate({ lineOpacity: parseFloat(e.target.value) })
                  }
                  className="w-full accent-accent cursor-pointer"
                />
                <span className="text-xs font-mono text-neutral-300 w-10 text-right">
                  {Math.round(lineLyrSettings.lineOpacity * 100)}%
                </span>
              </div>
            </div>

            <div className="border-t border-white/[0.06]" />

            {/* Control 3b: Motion Intensity */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-white">Motion Intensity</h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Scales spatial drift and node entrance responsiveness
                </p>
              </div>
              <div className="flex items-center space-x-3 w-48 flex-shrink-0">
                <input
                  type="range"
                  data-testid="settings-linelyr-motion-intensity"
                  aria-label="LineLyr Motion Intensity"
                  min="0.4"
                  max="1.4"
                  step="0.05"
                  value={lineLyrSettings.motionIntensity}
                  onChange={(e) =>
                    handleLineLyrUpdate({ motionIntensity: parseFloat(e.target.value) })
                  }
                  className="w-full accent-accent cursor-pointer"
                />
                <span className="text-xs font-mono text-neutral-300 w-10 text-right">
                  {Math.round(lineLyrSettings.motionIntensity * 100)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Audio Playback & Engine */}
      <section className="space-y-4">
        <div className="flex items-center space-x-2 text-xs font-bold text-accent uppercase tracking-wider">
          <Volume2 className="w-4 h-4" />
          <span>Audio Playback & Engine</span>
        </div>

        <div className="p-5 rounded-3xl liquid-glass border border-white/10 space-y-5">
          {/* Format Mode */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Audio Stream Format</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Highest fidelity Opus vs standard AAC</p>
            </div>
            <div className="flex items-center space-x-2 bg-white/[0.06] p-1 rounded-2xl border border-white/10">
              <button
                onClick={() => handleUpdate({ forceOpus: true })}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                  settings.forceOpus ? 'bg-accent text-white shadow-glow' : 'text-neutral-400 hover:text-white'
                }`}
              >
                Opus 160kbps (Top Quality)
              </button>
              <button
                onClick={() => handleUpdate({ forceOpus: false })}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                  !settings.forceOpus ? 'bg-accent text-white shadow-glow' : 'text-neutral-400 hover:text-white'
                }`}
              >
                AAC 130kbps
              </button>
            </div>
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Normalization */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Audio Loudness Normalization</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Smooths perceived loudness volume transitions across different songs</p>
            </div>
            <input
              type="checkbox"
              checked={settings.audioNormalization}
              onChange={(e) => handleUpdate({ audioNormalization: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Gapless Playback */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Gapless Playback</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Eliminates pauses between consecutive album tracks</p>
            </div>
            <input
              type="checkbox"
              checked={settings.gapless}
              onChange={(e) => handleUpdate({ gapless: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Skip Silence */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Skip Silence</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Automatically bypasses intro and outro silence</p>
            </div>
            <input
              type="checkbox"
              checked={settings.skipSilence}
              onChange={(e) => handleUpdate({ skipSilence: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Study Mode (Playback -> Study Mode) */}
          <StudyModeSettingsSection />
        </div>
      </section>

      {/* 3. Content & Autoplay */}
      <section className="space-y-4">
        <div className="flex items-center space-x-2 text-xs font-bold text-accent uppercase tracking-wider">
          <Radio className="w-4 h-4" />
          <span>Autoplay & Content Filtering</span>
        </div>

        <div className="p-5 rounded-3xl liquid-glass border border-white/10 space-y-5">
          {/* Infinite Autoplay */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Infinite Autoplay (YouTube Radio)</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Continuously plays similar tracks based on listening history</p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoPlay}
              onChange={(e) => handleUpdate({ autoPlay: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Audio-only Mode */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Audio-Only Songs Filter</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Filters out user-generated video uploads, interviews, and podcasts</p>
            </div>
            <input
              type="checkbox"
              checked={settings.audioOnlyMode}
              onChange={(e) => handleUpdate({ audioOnlyMode: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Persistent Queue */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Persistent Queue</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Remembers queue and playback position when relaunching app</p>
            </div>
            <input
              type="checkbox"
              checked={settings.persistentQueue}
              onChange={(e) => handleUpdate({ persistentQueue: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>
        </div>
      </section>

      {/* 4. Windows System & Storage */}
      <section className="space-y-4 pb-8">
        <div className="flex items-center space-x-2 text-xs font-bold text-neutral-400 uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4" />
          <span>Windows Integration & Storage</span>
        </div>

        <div className="p-5 rounded-3xl liquid-glass border border-white/10 space-y-5">
          {/* Dynamic Island */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Dynamic Island</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Show a floating music control island at the top of your screen.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.dynamicIsland ?? true}
              onChange={(e) => handleUpdate({ dynamicIsland: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Auto-hide when another app is fullscreen */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Auto-hide when another app is fullscreen</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Automatically hide Dynamic Island when another application enters fullscreen or maximized mode.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.dynamicIslandAutoHideFullscreen ?? false}
              onChange={(e) => {
                const checked = e.target.checked;
                handleUpdate({ dynamicIslandAutoHideFullscreen: checked });
                window.electronAPI?.toggleDynamicIslandAutoHide(checked);
              }}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Island Width (Compact non-hover footprint) */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Island Width</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Adjust the compact non-hover horizontal width of your Dynamic Island.</p>
            </div>
            <div className="flex items-center space-x-3 w-72 justify-end flex-shrink-0">
              <input
                type="range"
                min="100"
                max="440"
                step="2"
                value={settings.dynamicIslandWidth ?? 108}
                onChange={(e) => {
                  const width = parseInt(e.target.value, 10);
                  handleUpdate({ dynamicIslandWidth: width });
                  window.electronAPI?.setDynamicIslandWidth(width);
                }}
                className="w-36 accent-accent cursor-pointer"
              />
              <span className="text-xs font-mono text-neutral-300 whitespace-nowrap w-32 text-right">
                Island Width: {settings.dynamicIslandWidth ?? 108} px
              </span>
            </div>
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Expanded Island Size (Proportional hover size preset with live preview) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Expanded Island Size</h3>
              <p className="text-xs text-neutral-400 mt-0.5">Scale the overall expanded hover footprint proportionally (independent of compact state).</p>
            </div>
            <div className="flex items-center space-x-1 bg-white/[0.04] p-1 rounded-2xl border border-white/[0.08] self-start sm:self-auto flex-shrink-0">
              {([
                { id: 'small', label: 'Smaller', dim: '286×112' },
                { id: 'compact', label: 'Compact', dim: '318×126' },
                { id: 'medium', label: 'Medium', dim: '350×142' },
                { id: 'large', label: 'Larger', dim: '388×158' },
              ] as const).map((opt) => {
                const active = (settings.dynamicIslandExpandedSize ?? 'compact') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      handleUpdate({ dynamicIslandExpandedSize: opt.id });
                      window.electronAPI?.setDynamicIslandExpandedSize(opt.id, true);
                    }}
                    title={`Expanded footprint: ${opt.dim} px`}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap ${
                      active
                        ? 'bg-accent text-white shadow-md'
                        : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Windows System Master Volume */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Native Windows Master Volume Sync</h3>
              <p className="text-xs text-neutral-400 mt-0.5">App volume slider directly controls Windows OS master volume</p>
            </div>
            <input
              type="checkbox"
              checked={settings.syncSystemVolume}
              onChange={(e) => handleUpdate({ syncSystemVolume: e.target.checked })}
              className="w-5 h-5 accent-accent rounded cursor-pointer"
            />
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Actions */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex space-x-3">
              <button
                onClick={handleClearCache}
                className="flex items-center space-x-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-red-400 hover:text-red-300 transition-colors border border-red-500/20"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Clear Cache & History</span>
              </button>

              <button
                onClick={handleResetDefaults}
                className="flex items-center space-x-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-neutral-300 hover:text-white transition-colors border border-white/10"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
