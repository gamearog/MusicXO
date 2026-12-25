import { BrowserWindow, ipcMain, shell } from 'electron';
import { ChildProcess, spawn } from 'node:child_process';
import http, { IncomingMessage, Server, ServerResponse } from 'node:http';
import path from 'node:path';
import fs from 'node:fs';

export type StudyModeBrowserFilter = 'both' | 'chrome' | 'edge';
export type StudyModeDetectionStrictness = 'strict-youtube' | 'any-browser-media';

export interface StudyModeMainConfig {
  enabled: boolean;
  browserFilter: StudyModeBrowserFilter;
  detectionStrictness: StudyModeDetectionStrictness;
}

interface WatcherSessionSnapshot {
  appId: string;
  browser: 'chrome' | 'edge' | 'other';
  status: string;
  title: string;
  artist: string;
  positionSec: number;
  durationSec: number;
  youtubeVerified: boolean;
}

interface WatcherSnapshot {
  type?: string;
  hasChromeWindow?: boolean;
  hasEdgeWindow?: boolean;
  sessions?: WatcherSessionSnapshot[];
}

interface ExtensionTabRecord {
  tabId: number;
  browser: 'chrome' | 'edge' | 'other';
  videoId: string;
  title: string;
  channel: string;
  state: 'playing' | 'paused' | 'ended';
  currentTime: number;
  duration: number;
  ts: number;
  receivedAtMs: number;
}

export interface ExternalLectureSnapshot {
  active: boolean;
  unverifiedBrowserPlaying: boolean;
  unverifiedTitle: string;
  unverifiedBrowser: 'chrome' | 'edge' | 'other' | null;
  confidence:
    | 'extension-youtube'
    | 'windows-verified-youtube'
    | 'windows-unverified-browser'
    | 'none';
  eventKind: 'playing' | 'paused' | 'ended' | 'closed' | 'none';
  browser: 'chrome' | 'edge' | 'other' | null;
  title: string;
  channelOrArtist: string;
  activeTabCount: number;
  extensionConnected: boolean;
  watcherRunning: boolean;
  hasSupportedBrowserWindow: boolean;
  updatedAt: number;
}

const LOOPBACK_HOST = '127.0.0.1';
const LOOPBACK_PORT = 41937;
const EXTENSION_TAB_STALE_MS = 14_000;
const EXTENSION_CONNECTED_TTL_MS = 45_000;

let config: StudyModeMainConfig = {
  enabled: false,
  browserFilter: 'both',
  detectionStrictness: 'strict-youtube',
};

let getMainWindow: () => BrowserWindow | null = () => null;
let watcherProc: ChildProcess | null = null;
let loopbackServer: Server | null = null;
let loopbackRetryTimer: ReturnType<typeof setTimeout> | null = null;
let staleSweepTimer: ReturnType<typeof setInterval> | null = null;
let ipcRegistered = false;

let smtcSnapshot: WatcherSnapshot = {
  hasChromeWindow: false,
  hasEdgeWindow: false,
  sessions: [],
};
let smtcTestOverride: WatcherSnapshot | null = null;

const extensionTabs = new Map<string, ExtensionTabRecord>();
let lastExtensionPingMs = 0;
let lastExternalEndedEventKind: 'paused' | 'ended' | 'closed' | 'none' = 'none';
let lastPublishedSignature = '';
let currentSnapshot: ExternalLectureSnapshot = createEmptySnapshot();

function createEmptySnapshot(): ExternalLectureSnapshot {
  return {
    active: false,
    unverifiedBrowserPlaying: false,
    unverifiedTitle: '',
    unverifiedBrowser: null,
    confidence: 'none',
    eventKind: 'none',
    browser: null,
    title: '',
    channelOrArtist: '',
    activeTabCount: 0,
    extensionConnected: false,
    watcherRunning: false,
    hasSupportedBrowserWindow: false,
    updatedAt: Date.now(),
  };
}

function resolveWatcherExePath(): string | null {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'bin', 'studyModeWatcher.exe') : '',
    process.env.APP_ROOT ? path.join(process.env.APP_ROOT, 'electron', 'bin', 'studyModeWatcher.exe') : '',
    path.join(process.cwd(), 'electron', 'bin', 'studyModeWatcher.exe'),
    path.join(process.cwd(), 'release', 'win-unpacked', 'resources', 'bin', 'studyModeWatcher.exe'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

export function resolveStudyModeExtensionPath(): string {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'browser-extension') : '',
    process.env.APP_ROOT ? path.join(process.env.APP_ROOT, 'browser-extension') : '',
    path.join(process.cwd(), 'browser-extension'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(path.join(p, 'manifest.json'))) return p;
  }
  return candidates[1] || candidates[2] || '';
}

function browserMatchesFilter(browser: string, filter: StudyModeBrowserFilter): boolean {
  if (filter === 'chrome') return browser === 'chrome';
  if (filter === 'edge') return browser === 'edge';
  return browser === 'chrome' || browser === 'edge';
}

function computeFusedSnapshot(): ExternalLectureSnapshot {
  const now = Date.now();
  const extConnected = lastExtensionPingMs > 0 && now - lastExtensionPingMs < EXTENSION_CONNECTED_TTL_MS;

  // Prune stale playing extension tabs cleanly if browser terminated abnormally
  let expiredAny = false;
  for (const [key, rec] of extensionTabs.entries()) {
    if (rec.state === 'playing' && now - rec.receivedAtMs > EXTENSION_TAB_STALE_MS) {
      extensionTabs.delete(key);
      lastExternalEndedEventKind = 'closed';
      expiredAny = true;
    }
  }
  if (expiredAny && extensionTabs.size === 0) {
    lastExtensionPingMs = 0;
  }

  const effectiveSmtc = smtcTestOverride ?? smtcSnapshot;
  const smtcSessions = (effectiveSmtc.sessions || []).filter((s) =>
    browserMatchesFilter(s.browser, config.browserFilter)
  );

  const hasChrome = Boolean(effectiveSmtc.hasChromeWindow);
  const hasEdge = Boolean(effectiveSmtc.hasEdgeWindow);
  const hasSupportedBrowserWindow =
    config.browserFilter === 'chrome'
      ? hasChrome
      : config.browserFilter === 'edge'
      ? hasEdge
      : hasChrome || hasEdge;

  const matchingExtPlaying = Array.from(extensionTabs.values())
    .filter((t) => browserMatchesFilter(t.browser, config.browserFilter) && t.state === 'playing')
    .sort((a, b) => b.receivedAtMs - a.receivedAtMs);

  const watcherRunning = Boolean(watcherProc) || Boolean(smtcTestOverride);

  // 1. Extension verified YouTube playback (handles background tabs & multi-tab cleanly)
  if (matchingExtPlaying.length > 0) {
    const primary = matchingExtPlaying[0];
    return {
      active: true,
      unverifiedBrowserPlaying: false,
      unverifiedTitle: '',
      unverifiedBrowser: null,
      confidence: 'extension-youtube',
      eventKind: 'playing',
      browser: primary.browser,
      title: primary.title || 'YouTube Lecture',
      channelOrArtist: primary.channel || '',
      activeTabCount: matchingExtPlaying.length,
      extensionConnected: extConnected,
      watcherRunning,
      hasSupportedBrowserWindow: true,
      updatedAt: now,
    };
  }

  // 2. Native Windows SMTC + HWND YouTube window match
  const smtcVerifiedPlaying = smtcSessions.filter(
    (s) => s.status === 'playing' && s.youtubeVerified
  );
  if (smtcVerifiedPlaying.length > 0) {
    const primary = smtcVerifiedPlaying[0];
    return {
      active: true,
      unverifiedBrowserPlaying: false,
      unverifiedTitle: '',
      unverifiedBrowser: null,
      confidence: 'windows-verified-youtube',
      eventKind: 'playing',
      browser: primary.browser,
      title: primary.title || 'YouTube Lecture',
      channelOrArtist: primary.artist || '',
      activeTabCount: smtcVerifiedPlaying.length,
      extensionConnected: extConnected,
      watcherRunning,
      hasSupportedBrowserWindow: true,
      updatedAt: now,
    };
  }

  // 3. Optional unverified browser media fallback (only if user opted into 'any-browser-media')
  const smtcAnyPlaying = smtcSessions.filter((s) => s.status === 'playing');
  if (config.detectionStrictness === 'any-browser-media' && smtcAnyPlaying.length > 0) {
    const primary = smtcAnyPlaying[0];
    return {
      active: true,
      unverifiedBrowserPlaying: false,
      unverifiedTitle: '',
      unverifiedBrowser: null,
      confidence: 'windows-unverified-browser',
      eventKind: 'playing',
      browser: primary.browser,
      title: primary.title || 'Browser Media',
      channelOrArtist: primary.artist || '',
      activeTabCount: smtcAnyPlaying.length,
      extensionConnected: extConnected,
      watcherRunning,
      hasSupportedBrowserWindow,
      updatedAt: now,
    };
  }

  // Check inactive/paused session metadata for transparent diagnostics
  const anyUnverified = smtcAnyPlaying[0] || null;
  const recentPausedSession = smtcSessions.find((s) => s.youtubeVerified && s.status === 'paused') || smtcSessions[0] || null;
  const recentPausedExt = Array.from(extensionTabs.values()).find((t) =>
    browserMatchesFilter(t.browser, config.browserFilter)
  );

  const inactiveEventKind: ExternalLectureSnapshot['eventKind'] =
    recentPausedExt?.state === 'ended'
      ? 'ended'
      : recentPausedExt?.state === 'paused' || recentPausedSession?.status === 'paused'
      ? 'paused'
      : lastExternalEndedEventKind !== 'none'
      ? lastExternalEndedEventKind
      : 'none';

  return {
    active: false,
    unverifiedBrowserPlaying: Boolean(anyUnverified),
    unverifiedTitle: anyUnverified?.title || '',
    unverifiedBrowser: anyUnverified?.browser || null,
    confidence: 'none',
    eventKind: inactiveEventKind,
    browser: recentPausedExt?.browser || recentPausedSession?.browser || null,
    title: recentPausedExt?.title || (recentPausedSession?.youtubeVerified ? recentPausedSession.title : '') || '',
    channelOrArtist: recentPausedExt?.channel || (recentPausedSession?.youtubeVerified ? recentPausedSession.artist : '') || '',
    activeTabCount: 0,
    extensionConnected: extConnected,
    watcherRunning,
    hasSupportedBrowserWindow,
    updatedAt: now,
  };
}

function publishSnapshot(force = false): void {
  const next = computeFusedSnapshot();
  currentSnapshot = next;

  const sig = JSON.stringify({
    active: next.active,
    unverified: next.unverifiedBrowserPlaying,
    uTitle: next.unverifiedTitle,
    conf: next.confidence,
    ev: next.eventKind,
    browser: next.browser,
    title: next.title,
    tabs: next.activeTabCount,
    ext: next.extensionConnected,
    watch: next.watcherRunning,
    win: next.hasSupportedBrowserWindow,
  });

  if (!force && sig === lastPublishedSignature) return;
  lastPublishedSignature = sig;

  const win = getMainWindow();
  if (win && !win.isDestroyed()) {
    win.webContents.send('study-mode-lecture-state', next);
  }
}

function startWatcherProcess(): void {
  if (watcherProc || process.platform !== 'win32') return;
  if (process.env.MUSICXO_DISABLE_STUDY_WATCHER === '1') return;

  const exePath = resolveWatcherExePath();
  if (!exePath) {
    console.warn('[StudyMode] studyModeWatcher.exe not found; relying on companion extension bridge if installed.');
    publishSnapshot(true);
    return;
  }

  try {
    const child = spawn(exePath, ['--pid', String(process.pid)], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    watcherProc = child;

    let buf = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed) as WatcherSnapshot;
          if (parsed && parsed.type === 'snapshot') {
            smtcSnapshot = parsed;
            if (!parsed.sessions?.some((s) => s.status === 'playing' && s.youtubeVerified)) {
              if (lastExternalEndedEventKind === 'none') {
                lastExternalEndedEventKind = 'paused';
              }
            }
            publishSnapshot();
          }
        } catch {
          // Ignore malformed partial line
        }
      }
    });

    child.on('error', (err) => {
      console.warn('[StudyMode] Watcher error:', err);
      watcherProc = null;
      publishSnapshot();
    });

    child.on('exit', () => {
      watcherProc = null;
      smtcSnapshot = { hasChromeWindow: false, hasEdgeWindow: false, sessions: [] };
      publishSnapshot();
    });

    publishSnapshot(true);
  } catch (err) {
    console.warn('[StudyMode] Failed to launch studyModeWatcher:', err);
    watcherProc = null;
  }
}

function stopWatcherProcess(): void {
  if (watcherProc) {
    try {
      watcherProc.kill();
    } catch {}
    watcherProc = null;
  }
  smtcSnapshot = { hasChromeWindow: false, hasEdgeWindow: false, sessions: [] };
}

function handleLoopbackEventPayload(body: any): boolean {
  if (!body || typeof body !== 'object') return false;

  const type = String(body.type || '');
  if (type === 'tab-state') {
    const tabId = Number(body.tabId);
    if (!Number.isFinite(tabId)) return false;
    const rawBrowser = String(body.browser || 'chrome').toLowerCase();
    const browser: 'chrome' | 'edge' | 'other' =
      rawBrowser === 'edge' ? 'edge' : rawBrowser === 'chrome' ? 'chrome' : 'other';
    const rawState = String(body.state || 'paused');
    const state: 'playing' | 'paused' | 'ended' =
      rawState === 'playing' ? 'playing' : rawState === 'ended' ? 'ended' : 'paused';

    const key = `${browser}:${tabId}`;
    extensionTabs.set(key, {
      tabId,
      browser,
      videoId: String(body.videoId || ''),
      title: String(body.title || ''),
      channel: String(body.channel || ''),
      state,
      currentTime: Number(body.currentTime) || 0,
      duration: Number(body.duration) || 0,
      ts: Number(body.ts) || Date.now(),
      receivedAtMs: Date.now(),
    });
    lastExtensionPingMs = Date.now();
    if (state !== 'playing') {
      lastExternalEndedEventKind = state === 'ended' ? 'ended' : 'paused';
    }
    publishSnapshot();
    return true;
  }

  if (type === 'tab-closed') {
    const tabId = Number(body.tabId);
    const rawBrowser = String(body.browser || 'chrome').toLowerCase();
    const browser: 'chrome' | 'edge' | 'other' =
      rawBrowser === 'edge' ? 'edge' : rawBrowser === 'chrome' ? 'chrome' : 'other';
    const key = `${browser}:${tabId}`;
    extensionTabs.delete(key);
    lastExtensionPingMs = Date.now();
    lastExternalEndedEventKind = 'closed';
    publishSnapshot();
    return true;
  }

  if (type === 'browser-closed') {
    const rawBrowser = String(body.browser || '').toLowerCase();
    for (const [key, rec] of extensionTabs.entries()) {
      if (!rawBrowser || rec.browser === rawBrowser) {
        extensionTabs.delete(key);
      }
    }
    if (smtcTestOverride) {
      smtcTestOverride = {
        hasChromeWindow: rawBrowser === 'chrome' ? false : smtcTestOverride.hasChromeWindow,
        hasEdgeWindow: rawBrowser === 'edge' ? false : smtcTestOverride.hasEdgeWindow,
        sessions: (smtcTestOverride.sessions || []).filter(
          (s) => rawBrowser && s.browser !== rawBrowser
        ),
      };
    }
    lastExternalEndedEventKind = 'closed';
    publishSnapshot();
    return true;
  }

  if (type === 'smtc-override') {
    smtcTestOverride = {
      type: 'snapshot',
      hasChromeWindow: Boolean(body.hasChromeWindow),
      hasEdgeWindow: Boolean(body.hasEdgeWindow),
      sessions: Array.isArray(body.sessions) ? body.sessions : [],
    };
    if (!smtcTestOverride.sessions?.some((s) => s.status === 'playing')) {
      lastExternalEndedEventKind = String(body.endedKind || 'paused') as any;
    }
    publishSnapshot(true);
    return true;
  }

  if (type === 'smtc-clear-override') {
    smtcTestOverride = null;
    lastExternalEndedEventKind = 'closed';
    publishSnapshot(true);
    return true;
  }

  return false;
}

function handleHttpRequest(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && req.url?.startsWith('/study-mode/status')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(currentSnapshot));
    return;
  }

  if (req.method === 'POST' && req.url?.startsWith('/study-mode/event')) {
    let bodyText = '';
    let aborted = false;
    req.on('data', (chunk) => {
      bodyText += chunk.toString('utf8');
      if (bodyText.length > 16_384) {
        aborted = true;
        res.writeHead(413);
        res.end();
        req.destroy();
      }
    });
    req.on('end', () => {
      if (aborted) return;
      try {
        const parsed = JSON.parse(bodyText || '{}');
        const ok = handleLoopbackEventPayload(parsed);
        res.writeHead(ok ? 200 : 400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end();
}

function startLoopbackServer(attempt = 0): void {
  if (loopbackServer || !config.enabled) return;
  if (loopbackRetryTimer) {
    clearTimeout(loopbackRetryTimer);
    loopbackRetryTimer = null;
  }
  try {
    const srv = http.createServer(handleHttpRequest);
    srv.on('error', (err: any) => {
      loopbackServer = null;
      if (err?.code === 'EADDRINUSE' && config.enabled && attempt < 6) {
        loopbackRetryTimer = setTimeout(() => {
          loopbackRetryTimer = null;
          startLoopbackServer(attempt + 1);
        }, 300);
      } else if (err?.code === 'EADDRINUSE') {
        console.warn(`[StudyMode] Port ${LOOPBACK_PORT} already in use; Chrome/Edge extension bridge unavailable.`);
      } else {
        console.warn('[StudyMode] Loopback server error:', err);
      }
    });
    srv.listen(LOOPBACK_PORT, LOOPBACK_HOST);
    loopbackServer = srv;
  } catch (err) {
    console.warn('[StudyMode] Could not start loopback bridge:', err);
  }
}

function stopLoopbackServer(): void {
  if (loopbackRetryTimer) {
    clearTimeout(loopbackRetryTimer);
    loopbackRetryTimer = null;
  }
  if (loopbackServer) {
    try {
      (loopbackServer as any).closeAllConnections?.();
      loopbackServer.close();
    } catch {}
    loopbackServer = null;
  }
}

function applyStudyModeActiveState(): void {
  if (config.enabled) {
    startLoopbackServer();
    startWatcherProcess();
    if (!staleSweepTimer) {
      staleSweepTimer = setInterval(() => {
        if (config.enabled) publishSnapshot();
      }, 2500);
    }
    publishSnapshot(true);
  } else {
    if (staleSweepTimer) {
      clearInterval(staleSweepTimer);
      staleSweepTimer = null;
    }
    stopWatcherProcess();
    stopLoopbackServer();
    extensionTabs.clear();
    smtcTestOverride = null;
    lastExtensionPingMs = 0;
    lastExternalEndedEventKind = 'none';
    currentSnapshot = createEmptySnapshot();
    publishSnapshot(true);
  }
}

export function initStudyModeManager(windowGetter: () => BrowserWindow | null): void {
  getMainWindow = windowGetter;

  if (ipcRegistered) return;
  ipcRegistered = true;

  ipcMain.on('update-study-mode-config', (_event, rawConfig: Partial<StudyModeMainConfig>) => {
    const nextEnabled = rawConfig?.enabled !== undefined ? Boolean(rawConfig.enabled) : config.enabled;
    const nextBrowser =
      rawConfig?.browserFilter === 'chrome' ||
      rawConfig?.browserFilter === 'edge' ||
      rawConfig?.browserFilter === 'both'
        ? rawConfig.browserFilter
        : config.browserFilter;
    const nextStrictness =
      rawConfig?.detectionStrictness === 'strict-youtube' ||
      rawConfig?.detectionStrictness === 'any-browser-media'
        ? rawConfig.detectionStrictness
        : config.detectionStrictness;

    config = {
      enabled: nextEnabled,
      browserFilter: nextBrowser,
      detectionStrictness: nextStrictness,
    };

    applyStudyModeActiveState();
  });

  ipcMain.handle('get-study-mode-state', () => {
    return currentSnapshot;
  });

  ipcMain.handle('get-study-mode-extension-path', () => {
    return resolveStudyModeExtensionPath();
  });

  ipcMain.handle('open-study-mode-extension-folder', async () => {
    const extPath = resolveStudyModeExtensionPath();
    if (!extPath || !fs.existsSync(extPath)) {
      return { ok: false, path: extPath || '' };
    }
    const err = await shell.openPath(extPath);
    return { ok: err === '', path: extPath };
  });
}

export function stopStudyModeManager(): void {
  if (staleSweepTimer) {
    clearInterval(staleSweepTimer);
    staleSweepTimer = null;
  }
  stopWatcherProcess();
  stopLoopbackServer();
  extensionTabs.clear();
  smtcTestOverride = null;
}
