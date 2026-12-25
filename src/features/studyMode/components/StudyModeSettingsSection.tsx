import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  GraduationCap,
  PauseCircle,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import {
  loadStudyModeSettings,
  saveStudyModeSettings,
  subscribeStudyModeSettings,
} from '../storage/studyModeSettings';
import {
  cancelStudyModeAutoResume,
  useStudyModeRuntime,
} from '../storage/studyModeRuntimeStore';
import {
  StudyModeBrowserFilter,
  StudyModeDetectionStrictness,
  StudyModeSettings,
} from '../types';

function formatClock(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const StudyModeSettingsSection: React.FC = () => {
  const [studySettings, setStudySettings] = useState<StudyModeSettings>(() =>
    loadStudyModeSettings()
  );
  const { status, lecture } = useStudyModeRuntime();
  const [extPathHint, setExtPathHint] = useState<string>('');
  const [extActionMsg, setExtActionMsg] = useState<string>('');

  useEffect(() => {
    return subscribeStudyModeSettings(setStudySettings);
  }, []);

  useEffect(() => {
    window.electronAPI
      ?.studyModeGetExtensionPath?.()
      .then((p) => {
        if (p) setExtPathHint(p);
      })
      .catch(() => {});
  }, []);

  const update = (patch: Partial<StudyModeSettings>) => {
    const saved = saveStudyModeSettings(patch);
    setStudySettings(saved);
  };

  const handleOpenExtensionFolder = async () => {
    try {
      const res = await window.electronAPI?.studyModeOpenExtensionFolder?.();
      if (res?.ok) {
        setExtActionMsg('Opened extension folder in Explorer');
      } else {
        setExtActionMsg(res?.path ? `Folder: ${res.path}` : 'Extension folder unavailable');
      }
      setTimeout(() => setExtActionMsg(''), 3500);
    } catch {
      setExtActionMsg('Could not open extension folder');
    }
  };

  const browserOptions: { id: StudyModeBrowserFilter; label: string }[] = [
    { id: 'both', label: 'Chrome & Edge' },
    { id: 'chrome', label: 'Chrome Only' },
    { id: 'edge', label: 'Edge Only' },
  ];

  const strictnessOptions: { id: StudyModeDetectionStrictness; label: string }[] = [
    { id: 'strict-youtube', label: 'Strict YouTube Match' },
    { id: 'any-browser-media', label: 'All Browser Media' },
  ];

  const detectionLabel = !studySettings.enabled
    ? 'Disabled'
    : lecture?.extensionConnected
    ? 'Companion Extension Connected + Windows SMTC'
    : lecture?.watcherRunning
    ? 'Windows SMTC + Browser Window Title Watcher Active'
    : 'Extension Loopback Bridge Ready';

  const mediaSummary = !studySettings.enabled
    ? 'Enable Study Mode to monitor browser lectures.'
    : status.phase === 'paused-for-lecture'
    ? `Paused "${status.savedTrackTitle || 'MusicXO'}" at ${formatClock(
        status.savedPositionSec
      )} for: ${status.lectureTitle || 'YouTube Lecture'}`
    : status.phase === 'resuming-grace'
    ? `Lecture stopped — resuming MusicXO at ${formatClock(status.savedPositionSec)}...`
    : status.phase === 'manual-override'
    ? 'Manual MusicXO change detected — auto-resume skipped for this lecture.'
    : lecture?.active
    ? `Lecture active (${lecture.browser || 'browser'}): ${lecture.title}`
    : status.unverifiedMediaHint
    ? `Unverified browser audio (${status.unverifiedMediaHint}) — skipped in Strict YouTube mode`
    : 'No active YouTube lecture detected.';

  return (
    <div id="settings-study-mode-section" className="space-y-4">
      {/* Main Enable/Disable Row */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <GraduationCap className="w-4 h-4 text-accent flex-shrink-0" />
            <h3 className="text-sm font-semibold text-white">Study Mode</h3>
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] text-neutral-300">
              Playback → Study Mode
            </span>
          </div>
          <p className="text-xs text-neutral-400 leading-relaxed">
            Automatically pauses MusicXO when a YouTube lecture starts in your browser and resumes
            from the exact saved position when the lecture pauses or finishes.
          </p>
        </div>
        <input
          type="checkbox"
          data-testid="settings-study-mode-toggle"
          aria-label="Enable Study Mode"
          checked={studySettings.enabled}
          onChange={(e) => update({ enabled: e.target.checked })}
          className="w-5 h-5 accent-accent rounded cursor-pointer flex-shrink-0 mt-0.5"
        />
      </div>

      {/* Supported Browsers */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div>
          <h4 className="text-xs font-semibold text-neutral-200">Supported Browsers</h4>
          <p className="text-[11px] text-neutral-400 mt-0.5">
            Prioritise Google Chrome, Microsoft Edge, or both browsers
          </p>
        </div>
        <div className="flex items-center space-x-1 bg-white/[0.04] p-1 rounded-2xl border border-white/[0.08] self-start sm:self-auto flex-shrink-0">
          {browserOptions.map((opt) => {
            const selected = studySettings.browserFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`settings-study-mode-browser-${opt.id}`}
                aria-pressed={selected}
                onClick={() => update({ browserFilter: opt.id })}
                className={`px-3 py-1 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Detection Mode / Strictness */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-xs font-semibold text-neutral-200">YouTube Verification Mode</h4>
          <p className="text-[11px] text-neutral-400 mt-0.5">
            Strict mode pauses only on verified YouTube lectures, ignoring unrelated web audio
          </p>
        </div>
        <div className="flex items-center space-x-1 bg-white/[0.04] p-1 rounded-2xl border border-white/[0.08] self-start sm:self-auto flex-shrink-0">
          {strictnessOptions.map((opt) => {
            const selected = studySettings.detectionStrictness === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`settings-study-mode-strictness-${opt.id}`}
                aria-pressed={selected}
                onClick={() => update({ detectionStrictness: opt.id })}
                className={`px-3 py-1 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Detection Status & Current Media Card */}
      <div
        data-testid="settings-study-mode-status"
        data-phase={status.phase}
        className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-3.5 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2 min-w-0">
            {status.phase === 'paused-for-lecture' || status.phase === 'resuming-grace' ? (
              <PauseCircle className="w-4 h-4 text-amber-300 flex-shrink-0" />
            ) : studySettings.enabled ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            ) : (
              <Radio className="w-4 h-4 text-neutral-500 flex-shrink-0" />
            )}
            <span className="text-xs font-semibold text-white truncate">
              Detection Status: {detectionLabel}
            </span>
          </div>

          {status.autoPausedByStudyMode && (
            <button
              type="button"
              data-testid="study-mode-cancel-resume-btn"
              onClick={cancelStudyModeAutoResume}
              className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-medium text-neutral-200 border border-white/10 transition-colors"
            >
              Cancel Auto-Resume
            </button>
          )}
        </div>

        <p
          data-testid="settings-study-mode-media-summary"
          className="text-xs text-neutral-300 leading-relaxed break-words"
        >
          <span className="text-neutral-400 font-medium">Current Detected Media: </span>
          {mediaSummary}
        </p>

        {/* Honest technical note + optional extension helper */}
        <div className="pt-2 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start space-x-2 text-[11px] text-neutral-400 leading-relaxed max-w-xl">
            <ShieldAlert className="w-3.5 h-3.5 text-neutral-400 flex-shrink-0 mt-0.5" />
            <span>
              Windows SMTC identifies Chrome/Edge media titles without page URLs; active or
              previously active YouTube tabs are verified via their window title. For reliable
              detection on <strong className="text-neutral-200">hidden background YouTube tabs</strong>,
              load the included Chrome/Edge Companion Extension
              {extPathHint ? ` (${extPathHint})` : ''}.
            </span>
          </div>
          <button
            type="button"
            data-testid="settings-study-mode-open-ext-btn"
            onClick={handleOpenExtensionFolder}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-medium text-neutral-200 hover:text-white transition-colors flex-shrink-0 self-start sm:self-center"
            title="Open the unpacked browser-extension folder for Chrome/Edge"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>{extActionMsg || 'Open Extension Folder'}</span>
            <ExternalLink className="w-3 h-3 opacity-60" />
          </button>
        </div>
      </div>
    </div>
  );
};
