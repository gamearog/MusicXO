import React, { useEffect, useRef, useState } from 'react';
import {
  AlignLeft,
  BookmarkCheck,
  Check,
  Eye,
  RotateCcw,
  Sliders,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import {
  CinematicBarStyle,
  CinematicColorBehavior,
  CinematicLyricsPresentation,
  CinematicLyricsPosition,
  CinematicSettings,
  CinematicTextSize,
  CinematicTextWeight,
} from '../types';
import { CINEMATIC_SCENE_PRESETS } from '../presets/scenes';
import { CINEMATIC_ANIMATION_PRESETS } from '../presets/animations';

interface CinematicSettingsDrawerProps {
  isOpen: boolean;
  settings: CinematicSettings;
  onUpdate: (patch: Partial<CinematicSettings>) => void;
  onSaveAsDefault: () => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

const POSITION_OPTIONS: { id: CinematicLyricsPosition; label: string }[] = [
  { id: 'center', label: 'Center' },
  { id: 'upper-center', label: 'Upper' },
  { id: 'lower-center', label: 'Lower' },
  { id: 'left-center', label: 'Left' },
  { id: 'right-center', label: 'Right' },
];

const SIZE_OPTIONS: { id: CinematicTextSize; label: string }[] = [
  { id: 'compact', label: 'Compact' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'large', label: 'Large' },
  { id: 'hero', label: 'Hero' },
];

const WEIGHT_OPTIONS: { id: CinematicTextWeight; label: string }[] = [
  { id: 'semibold', label: 'SemiBold' },
  { id: 'bold', label: 'Bold' },
  { id: 'extrabold', label: 'Extra' },
  { id: 'black', label: 'Black' },
];

const COLOR_OPTIONS: { id: CinematicColorBehavior; label: string; dotStyle: string }[] = [
  {
    id: 'auto-contrast',
    label: 'Auto',
    dotStyle: 'linear-gradient(135deg, #f8fafc 0%, #38bdf8 100%)',
  },
  {
    id: 'crisp-white',
    label: 'Crisp White',
    dotStyle: '#f8fafc',
  },
  {
    id: 'ice-blue',
    label: 'Ice Blue',
    dotStyle: '#bae6fd',
  },
  {
    id: 'album-tinted',
    label: 'Album Tint',
    dotStyle: 'linear-gradient(135deg, #f472b6 0%, #60a5fa 100%)',
  },
];

const BAR_OPTIONS: { id: CinematicBarStyle; label: string }[] = [
  { id: 'glass-pill', label: 'Glossy Glass Pill' },
  { id: 'minimal-capsule', label: 'Minimal Capsule' },
];

const PRESENTATION_OPTIONS: { id: CinematicLyricsPresentation; label: string; testId: string }[] = [
  { id: 'kinetic', label: 'Kinetic Depth', testId: 'cinematic-presentation-kinetic' },
  { id: 'linelyr', label: 'LineLyr Constellation', testId: 'cinematic-presentation-linelyr' },
];

interface DrawerToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  description?: string;
  testId?: string;
}

const DrawerToggle: React.FC<DrawerToggleProps> = ({
  checked,
  onChange,
  title,
  description,
  testId,
}) => (
  <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white/[0.035] hover:bg-white/[0.055] border border-white/[0.07] transition-colors cursor-pointer">
    <div className="min-w-0">
      <p className="text-xs font-medium text-white/90">{title}</p>
      {description && <p className="text-[10px] text-white/45 mt-0.5">{description}</p>}
    </div>
    <span className="relative inline-flex items-center flex-shrink-0">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        data-testid={testId}
        className="sr-only peer"
      />
      <span className="w-9 h-5 rounded-full bg-white/15 border border-white/15 peer-checked:bg-sky-400/80 peer-checked:border-sky-300/60 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-300/60 transition-colors" />
      <span className="pointer-events-none absolute left-0.5 top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] peer-checked:translate-x-4" />
    </span>
  </label>
);

export const CinematicSettingsDrawer: React.FC<CinematicSettingsDrawerProps> = React.memo(
  ({ isOpen, settings, onUpdate, onSaveAsDefault, onResetDefaults, onClose }) => {
    const [justSaved, setJustSaved] = useState(false);
    const savedTimerRef = useRef<number | null>(null);

    useEffect(() => {
      return () => {
        if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
      };
    }, []);

    const handleSaveDefaultClick = () => {
      onSaveAsDefault();
      setJustSaved(true);
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = window.setTimeout(() => {
        setJustSaved(false);
      }, 1500);
    };

    const handleResetDefaultsClick = () => {
      if (savedTimerRef.current) {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
      setJustSaved(false);
      onResetDefaults();
    };

    const isSceneDefault = settings.defaultSceneId === settings.sceneId;
    const isAnimationDefault = settings.defaultAnimationId === settings.animationId;
    const activePresentation: CinematicLyricsPresentation =
      settings.lyricsPresentation === 'linelyr' ? 'linelyr' : 'kinetic';

    return (
      <aside
        data-testid="cinematic-settings-drawer"
        aria-label="Cinematic Mode Settings"
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={`fixed top-14 right-4 bottom-24 z-40 w-[388px] max-w-[92vw] cinematic-drawer-panel rounded-3xl flex flex-col overflow-hidden bg-[#060a16]/82 border border-white/[0.14] shadow-[0_24px_72px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.16)] ${
          isOpen
            ? 'opacity-100 translate-x-0 pointer-events-auto'
            : 'opacity-0 translate-x-6 pointer-events-none'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-transparent">
          <div className="flex items-center space-x-2.5">
            <div className="w-7 h-7 rounded-xl bg-sky-400/[0.12] border border-sky-300/25 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
              <Sliders className="w-3.5 h-3.5 text-sky-300" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white leading-tight">Cinematic Settings</h2>
              <p className="text-[11px] text-white/50">Scene, kinetic lyrics &amp; stage feel</p>
            </div>
          </div>
          <button
            onClick={onClose}
            data-testid="cinematic-settings-close-btn"
            className="cinematic-tactile-btn p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/10"
            title="Close Settings (Esc)"
            aria-label="Close Cinematic Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto cinematic-drawer-scroll p-5 space-y-6">
          {/* 0. Lyrics Experience Mode (Kinetic Depth vs Optional LineLyr Constellation) */}
          <section className="space-y-2 pb-4 border-b border-white/[0.08]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
                Lyrics Presentation
              </span>
              <span className="text-[10px] text-white/45">
                {activePresentation === 'linelyr' ? 'Connected Constellation' : 'Depth Layers'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {PRESENTATION_OPTIONS.map((opt) => {
                const selected = activePresentation === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={opt.testId}
                    aria-pressed={selected}
                    onClick={() => onUpdate({ lyricsPresentation: opt.id })}
                    className={`cinematic-tactile-btn py-1.5 px-2.5 rounded-xl text-[11px] font-semibold border ${
                      selected
                        ? 'bg-sky-100 text-slate-950 border-white shadow-sm'
                        : 'bg-white/[0.05] text-white/75 border-white/[0.08] hover:bg-white/[0.1]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {activePresentation === 'linelyr' && (
              <p className="text-[10px] text-sky-200/70">
                LineLyr connected constellation synced live over the active visual scene.
              </p>
            )}
          </section>

          {/* 1. Visual Scene (All 8 Scenes) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-white/70 flex items-center space-x-1.5">
                <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                <span>Visual Scene</span>
              </h3>
              <button
                onClick={() => onUpdate({ defaultSceneId: settings.sceneId })}
                data-testid="cinematic-set-default-scene-btn"
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full transition-colors ${
                  isSceneDefault
                    ? 'bg-sky-400/15 text-sky-200 border border-sky-300/30'
                    : 'text-sky-300 hover:text-sky-100 hover:bg-white/[0.06]'
                }`}
              >
                {isSceneDefault ? 'Current Default' : 'Set as Default'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {CINEMATIC_SCENE_PRESETS.map((scene) => {
                const isSelected = settings.sceneId === scene.id;
                const isDefault = settings.defaultSceneId === scene.id;
                const isFeaturedKeyboard = scene.id === 'infinite-keyboard';

                return (
                  <button
                    key={scene.id}
                    onClick={() => onUpdate({ sceneId: scene.id })}
                    data-testid={`cinematic-scene-${scene.id}`}
                    className={`cinematic-tactile-btn group relative text-left rounded-2xl p-2.5 border overflow-hidden ${
                      isSelected
                        ? 'border-sky-300/65 bg-white/[0.11] shadow-[0_10px_28px_rgba(0,0,0,0.45),0_0_16px_rgba(56,189,248,0.18)]'
                        : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] hover:border-white/20'
                    }`}
                  >
                    <div
                      className="h-12 w-full rounded-xl mb-2 border border-white/12 relative overflow-hidden"
                      style={{ background: scene.swatchGradient }}
                    >
                      {/* Subtle live preview highlight accent */}
                      <div
                        className="absolute inset-0 opacity-75 transition-opacity duration-200 group-hover:opacity-100"
                        style={{
                          background: `radial-gradient(circle at 50% 62%, ${scene.keyGlowRgba} 0%, transparent 72%)`,
                        }}
                      />
                      {isFeaturedKeyboard && (
                        <div
                          className="absolute inset-x-3 bottom-1.5 h-2.5 rounded-sm opacity-65"
                          style={{
                            background:
                              'repeating-linear-gradient(90deg, rgba(186,230,253,0.42) 0 4px, transparent 4px 7px)',
                          }}
                        />
                      )}
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-white text-slate-950 flex items-center justify-center shadow">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                      <span className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-sm text-[9px] font-bold uppercase tracking-wider text-white/90">
                        {isDefault ? 'Default' : scene.badgeText}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-white truncate">{scene.name}</p>
                    <p className="text-[10px] text-white/45 truncate mt-0.5">{scene.subtitle}</p>
                  </button>
                );
              })}
            </div>

            <div className="pt-1 space-y-1.5">
              <div className="flex justify-between text-[11px] text-white/70">
                <span>Background Movement</span>
                <span className="font-mono text-sky-200">
                  {Math.round(settings.bgMovementIntensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                data-testid="cinematic-slider-bg-movement"
                min={0.2}
                max={1.6}
                step={0.05}
                value={settings.bgMovementIntensity}
                onChange={(e) => onUpdate({ bgMovementIntensity: Number(e.target.value) })}
                aria-label="Background Movement"
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>
          </section>

          {/* 2. Kinetic Lyrics Animation (All 8 Presets) */}
          <section className="space-y-3 pt-4 border-t border-white/[0.08]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-white/70 flex items-center space-x-1.5">
                <Type className="w-3.5 h-3.5 text-sky-300" />
                <span>Kinetic Lyrics</span>
              </h3>
              <button
                onClick={() => onUpdate({ defaultAnimationId: settings.animationId })}
                data-testid="cinematic-set-default-anim-btn"
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full transition-colors ${
                  isAnimationDefault
                    ? 'bg-sky-400/15 text-sky-200 border border-sky-300/30'
                    : 'text-sky-300 hover:text-sky-100 hover:bg-white/[0.06]'
                }`}
              >
                {isAnimationDefault ? 'Current Default' : 'Set as Default'}
              </button>
            </div>

            <div className="space-y-1.5">
              {CINEMATIC_ANIMATION_PRESETS.map((anim) => {
                const isSelected = settings.animationId === anim.id;
                const isDefault = settings.defaultAnimationId === anim.id;
                return (
                  <button
                    key={anim.id}
                    onClick={() => onUpdate({ animationId: anim.id })}
                    data-testid={`cinematic-anim-${anim.id}`}
                    className={`cinematic-tactile-btn w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left ${
                      isSelected
                        ? 'border-sky-300/55 bg-white/[0.11] shadow-[0_6px_18px_rgba(0,0,0,0.35)]'
                        : 'border-white/[0.06] bg-white/[0.025] hover:bg-white/[0.07] hover:border-white/15'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-semibold text-white">{anim.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[9px] font-semibold ${
                            isDefault
                              ? 'bg-sky-400/20 text-sky-200 border border-sky-300/25'
                              : 'bg-white/[0.08] text-white/70'
                          }`}
                        >
                          {isDefault ? 'Default' : anim.badgeText}
                        </span>
                      </div>
                      <p className="text-[10px] text-white/45 truncate mt-0.5">{anim.description}</p>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-sky-300 flex-shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] text-white/70">
                  <span>Speed</span>
                  <span className="font-mono text-sky-200">
                    {settings.animationSpeed.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="cinematic-slider-anim-speed"
                  min={0.6}
                  max={1.6}
                  step={0.1}
                  value={settings.animationSpeed}
                  onChange={(e) => onUpdate({ animationSpeed: Number(e.target.value) })}
                  aria-label="Animation Speed"
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] text-white/70">
                  <span>Intensity</span>
                  <span className="font-mono text-sky-200">
                    {Math.round(settings.animationIntensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="cinematic-slider-anim-intensity"
                  min={0.25}
                  max={1.5}
                  step={0.05}
                  value={settings.animationIntensity}
                  onChange={(e) => onUpdate({ animationIntensity: Number(e.target.value) })}
                  aria-label="Animation Intensity"
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
            </div>
          </section>

          {/* 3. Typography & Placement */}
          <section className="space-y-3 pt-4 border-t border-white/[0.08]">
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-white/70 flex items-center space-x-1.5">
              <AlignLeft className="w-3.5 h-3.5 text-sky-300" />
              <span>Typography &amp; Placement</span>
            </h3>

            <div className="space-y-1.5">
              <span className="text-[11px] text-white/55">Lyrics Position</span>
              <div className="grid grid-cols-5 gap-1.5">
                {POSITION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    data-testid={`cinematic-pos-${opt.id}`}
                    aria-pressed={settings.lyricsPosition === opt.id}
                    onClick={() => onUpdate({ lyricsPosition: opt.id })}
                    className={`cinematic-tactile-btn py-1.5 rounded-xl text-[11px] font-semibold border ${
                      settings.lyricsPosition === opt.id
                        ? 'bg-sky-100 text-slate-950 border-white shadow-sm'
                        : 'bg-white/[0.05] text-white/75 border-white/[0.08] hover:bg-white/[0.1]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] text-white/55">Typography Size</span>
              <div className="grid grid-cols-4 gap-1.5">
                {SIZE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    data-testid={`cinematic-size-${opt.id}`}
                    aria-pressed={settings.textSize === opt.id}
                    onClick={() => onUpdate({ textSize: opt.id })}
                    className={`cinematic-tactile-btn py-1.5 rounded-xl text-[11px] font-semibold border ${
                      settings.textSize === opt.id
                        ? 'bg-sky-100 text-slate-950 border-white shadow-sm'
                        : 'bg-white/[0.05] text-white/75 border-white/[0.08] hover:bg-white/[0.1]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] text-white/55">Weight</span>
              <div className="grid grid-cols-4 gap-1.5">
                {WEIGHT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    data-testid={`cinematic-weight-${opt.id}`}
                    aria-pressed={settings.textWeight === opt.id}
                    onClick={() => onUpdate({ textWeight: opt.id })}
                    className={`cinematic-tactile-btn py-1.5 rounded-xl text-[11px] font-semibold border ${
                      settings.textWeight === opt.id
                        ? 'bg-sky-100 text-slate-950 border-white shadow-sm'
                        : 'bg-white/[0.05] text-white/75 border-white/[0.08] hover:bg-white/[0.1]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] text-white/55">Color / Lighting</span>
              <div className="grid grid-cols-2 gap-1.5">
                {COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    data-testid={`cinematic-color-${opt.id}`}
                    aria-pressed={settings.colorBehavior === opt.id}
                    onClick={() => onUpdate({ colorBehavior: opt.id })}
                    className={`cinematic-tactile-btn flex items-center justify-center space-x-1.5 py-1.5 px-2.5 rounded-xl text-[11px] font-semibold border ${
                      settings.colorBehavior === opt.id
                        ? 'bg-sky-100 text-slate-950 border-white shadow-sm'
                        : 'bg-white/[0.05] text-white/75 border-white/[0.08] hover:bg-white/[0.1]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/20 flex-shrink-0"
                      style={{ background: opt.dotStyle }}
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 4. Playback Bar & Preferences */}
          <section className="space-y-3 pt-4 border-t border-white/[0.08]">
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-white/70 flex items-center space-x-1.5">
              <Eye className="w-3.5 h-3.5 text-sky-300" />
              <span>Playback Bar &amp; Preferences</span>
            </h3>

            <DrawerToggle
              checked={settings.showPlaybackBar}
              onChange={(checked) => onUpdate({ showPlaybackBar: checked })}
              title="Show Bottom Player Bar"
              description="When off, hover near the bottom edge to reveal controls"
              testId="cinematic-toggle-playback-bar"
            />

            <div className="grid grid-cols-2 gap-1.5">
              {BAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  data-testid={`cinematic-bar-style-${opt.id}`}
                  aria-pressed={settings.playbackBarStyle === opt.id}
                  onClick={() => onUpdate({ playbackBarStyle: opt.id })}
                  className={`cinematic-tactile-btn py-1.5 px-2 rounded-xl text-[11px] font-semibold border ${
                    settings.playbackBarStyle === opt.id
                      ? 'bg-sky-100 text-slate-950 border-white shadow-sm'
                      : 'bg-white/[0.05] text-white/75 border-white/[0.08] hover:bg-white/[0.1]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 pt-1">
              <DrawerToggle
                checked={settings.rememberLastScene}
                onChange={(checked) => onUpdate({ rememberLastScene: checked })}
                title="Remember last used scene"
                testId="cinematic-toggle-remember-scene"
              />
              <DrawerToggle
                checked={settings.rememberLastAnimation}
                onChange={(checked) => onUpdate({ rememberLastAnimation: checked })}
                title="Remember last used animation"
                testId="cinematic-toggle-remember-anim"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                onClick={handleSaveDefaultClick}
                data-testid="cinematic-save-default-btn"
                className="cinematic-tactile-btn flex items-center justify-center space-x-1.5 py-2 px-3 rounded-xl bg-sky-400/[0.14] hover:bg-sky-400/[0.24] border border-sky-300/30 text-xs font-semibold text-sky-50"
              >
                {justSaved ? (
                  <Check className="w-3.5 h-3.5 text-sky-300" />
                ) : (
                  <BookmarkCheck className="w-3.5 h-3.5 text-sky-300" />
                )}
                <span>{justSaved ? 'Saved!' : 'Save Default'}</span>
              </button>
              <button
                onClick={handleResetDefaultsClick}
                data-testid="cinematic-reset-defaults-btn"
                className="cinematic-tactile-btn flex items-center justify-center space-x-1.5 py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/30 text-xs font-semibold text-white/80 hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
            </div>
          </section>
        </div>
      </aside>
    );
  }
);
