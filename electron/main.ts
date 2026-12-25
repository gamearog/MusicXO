import { app, BrowserWindow, ipcMain, session, Menu, nativeImage, screen } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveStreamMain, type ResolveStreamOptions } from './innertubeMain';
import { stopStreamProxyServer } from './streamProxy';
import { getSystemVolume, setSystemVolume, getSystemMuted, setSystemMuted } from './systemVolume';
import { startFullscreenDetection, stopFullscreenDetection } from './fullscreenDetector';
import { initStudyModeManager, stopStudyModeManager } from './studyModeManager';

// Explicitly register Windows Application User Model ID for SMTC, Fluent Flyouts, and Taskbar
if (process.platform === 'win32') {
  app.setAppUserModelId('com.musicxo.desktop');
}

// Enable uninterrupted, ultra-low latency audio playback with native OS audio buffers
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-features', 'PreloadMediaEngagementData,MediaEngagementBypassAutoplayPolicies');
app.commandLine.appendSwitch('disable-background-media-suspend');

// Hardware acceleration & GPU rasterization optimizations for smooth 60fps blur and window rendering
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('ignore-gpu-blocklist');


const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.APP_ROOT = path.join(__dirname, '..');

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron');
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist');

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST;

let win: BrowserWindow | null = null;
let dynamicIslandWin: BrowserWindow | null = null;
let isDynamicIslandEnabled = false;
let isIslandExpanded = false;
let currentPlaybackState: any = {
  currentTrack: null,
  isPlaying: false,
  isLoading: false,
  hasError: false,
  playbackStatus: 'idle',
  currentTime: 0,
  duration: 0,
};

const isDev = !app.isPackaged || Boolean(VITE_DEV_SERVER_URL);

type ExpandedSizePreset = 'small' | 'compact' | 'medium' | 'large';

const EXPANDED_SIZE_MAP: Record<ExpandedSizePreset, { width: number; height: number }> = {
  small: { width: 286, height: 112 },
  compact: { width: 318, height: 126 },
  medium: { width: 350, height: 142 },
  large: { width: 388, height: 158 },
};

const ISLAND_COMPACT_HEIGHT = 42;
const ISLAND_MAX_EXPANDED_WIDTH = EXPANDED_SIZE_MAP.large.width;
const ISLAND_MAX_EXPANDED_HEIGHT = EXPANDED_SIZE_MAP.large.height;
const ISLAND_TOP_MARGIN = 4;
const ISLAND_WINDOW_TOP_OFFSET = 4; // Visual pill starts at workArea.y + 8 (4 + 4)
const ISLAND_SIDE_PADDING = 44;
const ISLAND_BOTTOM_PADDING = 54;
const ISLAND_WINDOW_HEIGHT = ISLAND_TOP_MARGIN + ISLAND_MAX_EXPANDED_HEIGHT + ISLAND_BOTTOM_PADDING;

const EDGE_TRIGGER_WIDTH = 220; // 180–240 px recommended top-center invisible trigger
const EDGE_TRIGGER_HEIGHT = 6;  // 3–8 px recommended top screen edge strip

let userIslandWidth = 108;
let userExpandedSize: ExpandedSizePreset = 'compact';
let isIslandPreviewing = false;
let previewTimer: ReturnType<typeof setTimeout> | null = null;
let isIslandSeeking = false;
let isDynamicIslandAutoHideEnabled = false;
let isConflictingWithFullscreen = false;
let isEdgeRevealed = false;
let hoverMonitorTimer: ReturnType<typeof setInterval> | null = null;
let leaveCollapseTimer: ReturnType<typeof setTimeout> | null = null;
let edgeRevealHideTimer: ReturnType<typeof setTimeout> | null = null;
let isCursorIgnoring = true;
let lastCursorX = -1;
let lastCursorY = -1;

function getEffectiveIslandDimensions() {
  const { workArea } = screen.getPrimaryDisplay();
  const maxCompactAllowed = Math.max(100, Math.min(440, workArea.width - 80));
  const compactWidth = Math.max(100, Math.min(maxCompactAllowed, Math.round(userIslandWidth)));
  const preset = EXPANDED_SIZE_MAP[userExpandedSize] || EXPANDED_SIZE_MAP.compact;
  const maxExpandedAllowedW = Math.max(260, workArea.width - 40);
  const maxExpandedAllowedH = Math.max(104, workArea.height - 80);
  const expandedWidth = Math.min(maxExpandedAllowedW, preset.width);
  const expandedHeight = Math.min(maxExpandedAllowedH, preset.height);

  return {
    compactWidth,
    compactHeight: ISLAND_COMPACT_HEIGHT,
    expandedWidth,
    expandedHeight,
    expandedSize: userExpandedSize,
    workArea,
  };
}

function getIslandWindowBounds() {
  const { compactWidth, expandedWidth, workArea } = getEffectiveIslandDimensions();
  const maxContentWidth = Math.max(compactWidth, expandedWidth, ISLAND_MAX_EXPANDED_WIDTH);
  const winWidth = Math.min(workArea.width, maxContentWidth + ISLAND_SIDE_PADDING * 2);
  const x = Math.round(workArea.x + (workArea.width - winWidth) / 2);
  const y = workArea.y + ISLAND_WINDOW_TOP_OFFSET;
  return { x, y, width: winWidth, height: ISLAND_WINDOW_HEIGHT };
}

function sendIslandConfig() {
  if (!dynamicIslandWin || dynamicIslandWin.isDestroyed()) return;
  const { compactWidth, expandedWidth, expandedHeight, expandedSize } = getEffectiveIslandDimensions();
  dynamicIslandWin.webContents.send('dynamic-island-config', {
    compactWidth,
    expandedWidth,
    expandedHeight,
    expandedSize,
  });
}

function stopHoverMonitor() {
  if (hoverMonitorTimer) {
    clearInterval(hoverMonitorTimer);
    hoverMonitorTimer = null;
  }
  if (leaveCollapseTimer) {
    clearTimeout(leaveCollapseTimer);
    leaveCollapseTimer = null;
  }
  if (edgeRevealHideTimer) {
    clearTimeout(edgeRevealHideTimer);
    edgeRevealHideTimer = null;
  }
  if (previewTimer) {
    clearTimeout(previewTimer);
    previewTimer = null;
  }
  isIslandPreviewing = false;
  lastCursorX = -1;
  lastCursorY = -1;
}

function startHoverMonitor() {
  if (hoverMonitorTimer) return;

  hoverMonitorTimer = setInterval(() => {
    if (!dynamicIslandWin || dynamicIslandWin.isDestroyed()) {
      stopHoverMonitor();
      return;
    }

    if (!isDynamicIslandEnabled) {
      stopHoverMonitor();
      return;
    }

    const isAutoHideActive = isDynamicIslandAutoHideEnabled && isConflictingWithFullscreen;

    const pt = screen.getCursorScreenPoint();
    if (!isIslandSeeking && !isIslandExpanded && !isIslandPreviewing && pt.x === lastCursorX && pt.y === lastCursorY) {
      return;
    }
    lastCursorX = pt.x;
    lastCursorY = pt.y;

    // -------------------------------------------------------------
    // MODE 1: AUTO-HIDE IS ACTIVE (Fullscreen or maximized app running)
    // -------------------------------------------------------------
    if (isAutoHideActive) {
      const primary = screen.getPrimaryDisplay();
      const centerX = primary.bounds.x + Math.round(primary.bounds.width / 2);

      if (!isEdgeRevealed) {
        // Island is hidden; monitor the top-center edge trigger zone
        const inEdgeTrigger =
          pt.x >= centerX - Math.round(EDGE_TRIGGER_WIDTH / 2) &&
          pt.x <= centerX + Math.round(EDGE_TRIGGER_WIDTH / 2) &&
          pt.y >= primary.bounds.y &&
          pt.y <= primary.bounds.y + EDGE_TRIGGER_HEIGHT;

        if (inEdgeTrigger) {
          if (edgeRevealHideTimer) {
            clearTimeout(edgeRevealHideTimer);
            edgeRevealHideTimer = null;
          }
          if (leaveCollapseTimer) {
            clearTimeout(leaveCollapseTimer);
            leaveCollapseTimer = null;
          }

          isEdgeRevealed = true;
          isIslandExpanded = true;

          // Reveal directly in expanded state with Apple-style smooth expansion
          dynamicIslandWin.setBounds(getIslandWindowBounds());
          sendIslandConfig();
          dynamicIslandWin.webContents.send('dynamic-island-edge-reveal', true);
          dynamicIslandWin.webContents.send('dynamic-island-hover', true);

          isCursorIgnoring = false;
          dynamicIslandWin.setIgnoreMouseEvents(false);
          dynamicIslandWin.showInactive();
        }
      } else {
        // Island is revealed via edge hover; monitor interaction within the expanded card
        const { expandedWidth, expandedHeight, workArea } = getEffectiveIslandDimensions();
        const expandedLeft = workArea.x + Math.round((workArea.width - expandedWidth) / 2);
        const pillTop = workArea.y + ISLAND_WINDOW_TOP_OFFSET + ISLAND_TOP_MARGIN;

        const inExpandedZone =
          pt.x >= expandedLeft - 8 &&
          pt.x <= expandedLeft + expandedWidth + 8 &&
          pt.y >= primary.bounds.y &&
          pt.y <= pillTop + expandedHeight + 8;

        const inside = isIslandSeeking || inExpandedZone;

        if (inside) {
          if (leaveCollapseTimer) {
            clearTimeout(leaveCollapseTimer);
            leaveCollapseTimer = null;
          }
          if (edgeRevealHideTimer) {
            clearTimeout(edgeRevealHideTimer);
            edgeRevealHideTimer = null;
          }
          if (isCursorIgnoring) {
            isCursorIgnoring = false;
            dynamicIslandWin.setIgnoreMouseEvents(false);
          }
          if (!isIslandExpanded) {
            isIslandExpanded = true;
            dynamicIslandWin.webContents.send('dynamic-island-hover', true);
          }
        } else {
          // Cursor left the revealed expanded island; restore click-through and collapse
          if (!isCursorIgnoring) {
            isCursorIgnoring = true;
            dynamicIslandWin.setIgnoreMouseEvents(true);
          }
          if (!leaveCollapseTimer) {
            leaveCollapseTimer = setTimeout(() => {
              leaveCollapseTimer = null;
              if (isIslandSeeking) return;
              isIslandExpanded = false;
              if (dynamicIslandWin && !dynamicIslandWin.isDestroyed()) {
                dynamicIslandWin.webContents.send('dynamic-island-hover', false);
                dynamicIslandWin.webContents.send('dynamic-island-edge-reveal', false);
              }
              // Allow smooth Apple-style collapse transition (320ms) then hide window
              if (edgeRevealHideTimer) clearTimeout(edgeRevealHideTimer);
              edgeRevealHideTimer = setTimeout(() => {
                edgeRevealHideTimer = null;
                if (isDynamicIslandAutoHideEnabled && isConflictingWithFullscreen && !isIslandExpanded) {
                  isEdgeRevealed = false;
                  if (dynamicIslandWin && !dynamicIslandWin.isDestroyed()) {
                    dynamicIslandWin.hide();
                  }
                }
              }, 320);
            }, 220);
          }
        }
      }
      return;
    }

    // -------------------------------------------------------------
    // MODE 2: NORMAL MODE (Auto-hide disabled or no app conflict)
    // -------------------------------------------------------------
    if (isEdgeRevealed) {
      isEdgeRevealed = false;
      if (edgeRevealHideTimer) {
        clearTimeout(edgeRevealHideTimer);
        edgeRevealHideTimer = null;
      }
    }

    const { compactWidth, compactHeight, expandedWidth, expandedHeight, workArea } = getEffectiveIslandDimensions();
    const compactLeft = workArea.x + Math.round((workArea.width - compactWidth) / 2);
    const expandedLeft = workArea.x + Math.round((workArea.width - expandedWidth) / 2);
    const pillTop = workArea.y + ISLAND_WINDOW_TOP_OFFSET + ISLAND_TOP_MARGIN;

    const inCompact =
      pt.x >= compactLeft &&
      pt.x <= compactLeft + compactWidth &&
      pt.y >= pillTop &&
      pt.y <= pillTop + compactHeight;

    const inExpanded = isIslandExpanded && (
      pt.x >= expandedLeft - 4 &&
      pt.x <= expandedLeft + expandedWidth + 4 &&
      pt.y >= pillTop - 4 &&
      pt.y <= pillTop + expandedHeight + 4
    );

    const inside = isIslandSeeking || isIslandPreviewing || (isIslandExpanded ? (inExpanded || inCompact) : inCompact);

    if (inside) {
      if (leaveCollapseTimer) {
        clearTimeout(leaveCollapseTimer);
        leaveCollapseTimer = null;
      }
      if (isCursorIgnoring) {
        isCursorIgnoring = false;
        dynamicIslandWin.setIgnoreMouseEvents(false);
      }
      if (!isIslandExpanded) {
        isIslandExpanded = true;
        dynamicIslandWin.webContents.send('dynamic-island-hover', true);
      }
    } else {
      if (!isCursorIgnoring) {
        isCursorIgnoring = true;
        dynamicIslandWin.setIgnoreMouseEvents(true);
      }
      if (isIslandExpanded && !leaveCollapseTimer) {
        leaveCollapseTimer = setTimeout(() => {
          leaveCollapseTimer = null;
          if (isIslandSeeking) return;
          isIslandExpanded = false;
          if (dynamicIslandWin && !dynamicIslandWin.isDestroyed()) {
            dynamicIslandWin.webContents.send('dynamic-island-hover', false);
          }
        }, 200);
      }
    }
  }, 30);
}

function updateDynamicIslandVisibility() {
  if (!dynamicIslandWin || dynamicIslandWin.isDestroyed()) return;

  if (!isDynamicIslandEnabled) {
    stopHoverMonitor();
    isIslandExpanded = false;
    isIslandSeeking = false;
    isEdgeRevealed = false;
    isCursorIgnoring = true;
    dynamicIslandWin.setIgnoreMouseEvents(true);
    dynamicIslandWin.webContents.send('dynamic-island-hover', false);
    dynamicIslandWin.webContents.send('dynamic-island-edge-reveal', false);
    dynamicIslandWin.hide();
    return;
  }

  const isAutoHideActive = isDynamicIslandAutoHideEnabled && isConflictingWithFullscreen;

  if (isAutoHideActive) {
    if (!isEdgeRevealed) {
      // Auto-hide active & not revealed: hide window, keep hover monitor active for top-edge trigger
      isIslandExpanded = false;
      isIslandSeeking = false;
      isCursorIgnoring = true;
      dynamicIslandWin.setIgnoreMouseEvents(true);
      dynamicIslandWin.webContents.send('dynamic-island-hover', false);
      dynamicIslandWin.webContents.send('dynamic-island-edge-reveal', false);
      dynamicIslandWin.hide();
      startHoverMonitor();
      return;
    } else {
      // Currently revealed via edge hover: keep window visible in expanded mode
      dynamicIslandWin.setBounds(getIslandWindowBounds());
      sendIslandConfig();
      if (!dynamicIslandWin.isVisible()) {
        dynamicIslandWin.showInactive();
      }
      startHoverMonitor();
      return;
    }
  }

  // Normal mode: auto-hide not active
  isEdgeRevealed = false;
  if (edgeRevealHideTimer) {
    clearTimeout(edgeRevealHideTimer);
    edgeRevealHideTimer = null;
  }
  dynamicIslandWin.setBounds(getIslandWindowBounds());
  sendIslandConfig();
  if (!dynamicIslandWin.isVisible()) {
    isCursorIgnoring = true;
    dynamicIslandWin.setIgnoreMouseEvents(true);
    dynamicIslandWin.showInactive();
  }
  startHoverMonitor();
}

function repositionIsland() {
  if (dynamicIslandWin && !dynamicIslandWin.isDestroyed()) {
    lastCursorX = -1;
    lastCursorY = -1;
    updateDynamicIslandVisibility();
  }
}

function createDynamicIslandWindow() {
  if (dynamicIslandWin && !dynamicIslandWin.isDestroyed()) {
    repositionIsland();
    return;
  }

  const preloadCjs = path.join(__dirname, 'preload.cjs');
  const preloadJs = path.join(__dirname, 'preload.js');
  const preloadMjs = path.join(__dirname, 'preload.mjs');
  const preloadPath = fs.existsSync(preloadCjs) ? preloadCjs : (fs.existsSync(preloadJs) ? preloadJs : preloadMjs);

  const bounds = getIslandWindowBounds();

  dynamicIslandWin = new BrowserWindow({
    ...bounds,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    thickFrame: false,
    roundedCorners: false,
    hasShadow: false,
    focusable: false,
    show: false,
    webPreferences: {
      preload: preloadPath,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      devTools: isDev,
    },
  });

  dynamicIslandWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  dynamicIslandWin.setAlwaysOnTop(true, 'screen-saver');
  dynamicIslandWin.setIgnoreMouseEvents(true);
  isCursorIgnoring = true;

  if (!isDev) {
    dynamicIslandWin.webContents.on('devtools-opened', () => {
      dynamicIslandWin?.webContents.closeDevTools();
    });
    dynamicIslandWin.webContents.on('context-menu', (e) => {
      e.preventDefault();
    });
  }

  dynamicIslandWin.once('ready-to-show', () => {
    updateDynamicIslandVisibility();
    if (isDynamicIslandEnabled) {
      sendIslandConfig();
      dynamicIslandWin?.webContents.send('playback-state-update', currentPlaybackState);
    }
  });

  if (VITE_DEV_SERVER_URL) {
    dynamicIslandWin.loadURL(`${VITE_DEV_SERVER_URL}?window=island`);
  } else {
    dynamicIslandWin.loadFile(path.join(RENDERER_DIST, 'index.html'), {
      query: { window: 'island' },
    });
  }

  dynamicIslandWin.on('closed', () => {
    stopHoverMonitor();
    dynamicIslandWin = null;
    isIslandExpanded = false;
    isIslandSeeking = false;
  });
}

function createWindow() {
  const preloadCjs = path.join(__dirname, 'preload.cjs');
  const preloadJs = path.join(__dirname, 'preload.js');
  const preloadMjs = path.join(__dirname, 'preload.mjs');
  const preloadPath = fs.existsSync(preloadCjs) ? preloadCjs : (fs.existsSync(preloadJs) ? preloadJs : preloadMjs);

  const localIco = path.join(__dirname, 'icon.ico');
  const localPng = path.join(__dirname, 'icon.png');
  const buildIco = path.join(process.env.APP_ROOT, 'build', 'icon.ico');
  const publicPng = path.join(process.env.VITE_PUBLIC, 'icon.png');
  const iconPath = fs.existsSync(localIco) ? localIco : (fs.existsSync(localPng) ? localPng : (fs.existsSync(buildIco) ? buildIco : publicPng));
  const windowIcon = nativeImage.createFromPath(iconPath);

  win = new BrowserWindow({
    title: 'musicXO',
    icon: windowIcon.isEmpty() ? undefined : windowIcon,
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#080808',
    show: false,
    webPreferences: {
      preload: preloadPath,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false, // Allows cross-origin audio streaming
      devTools: isDev,
    },
  });

  win.once('ready-to-show', () => {
    win?.show();
  });

  // Relay renderer logs in development
  if (isDev) {
    win.webContents.on('console-message', (_event, _level, message) => {
      console.log(`[Renderer Console] ${message}`);
    });
  }

  // Handle keyboard shortcuts (allow DevTools in dev, block strictly in production)
  win.webContents.on('before-input-event', (event, input) => {
    const isDevToolsKey =
      input.key === 'F12' ||
      ((input.control || input.meta) && input.shift && ['I', 'i', 'J', 'j', 'C', 'c'].includes(input.key));

    if (isDevToolsKey) {
      if (isDev) {
        if (input.type === 'keyDown' && (input.key === 'F12' || input.key === 'I' || input.key === 'i')) {
          win?.webContents.toggleDevTools();
        }
      } else {
        event.preventDefault();
      }
    }
  });

  // Prevent context menu inspecting and auto-close DevTools if opened in production
  if (!isDev) {
    win.webContents.on('devtools-opened', () => {
      win?.webContents.closeDevTools();
    });
    win.webContents.on('context-menu', (e) => {
      e.preventDefault();
    });
  }

  // Track maximize state
  win.on('maximize', () => {
    win?.webContents.send('window-maximized-state', true);
  });
  win.on('unmaximize', () => {
    win?.webContents.send('window-maximized-state', false);
  });
  win.on('restore', () => {
    win?.webContents.send('window-maximized-state', false);
  });

  win.on('closed', () => {
    win = null;
    if (dynamicIslandWin && !dynamicIslandWin.isDestroyed()) {
      dynamicIslandWin.close();
      dynamicIslandWin = null;
    }
  });

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(RENDERER_DIST, 'index.html'));
  }
}

// Intercept headers for audio streaming
app.whenReady().then(() => {
  // Strip Origin & Referer to prevent GoogleVideo 403 Forbidden
  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    const url = details.url;
    if (url.includes('googlevideo.com')) {
      for (const headerKey of Object.keys(details.requestHeaders)) {
        const lower = headerKey.toLowerCase();
        if (lower.startsWith('sec-') || lower === 'origin' || lower === 'referer') {
          delete details.requestHeaders[headerKey];
        }
      }
      details.requestHeaders['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';
    }
    callback({ requestHeaders: details.requestHeaders });
  });

  // Ensure CORS headers permit playback
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    if (details.url.includes('googlevideo.com')) {
      const responseHeaders = { ...details.responseHeaders };
      responseHeaders['access-control-allow-origin'] = ['*'];
      responseHeaders['access-control-allow-methods'] = ['GET, HEAD, OPTIONS'];
      responseHeaders['access-control-allow-headers'] = ['*'];
      responseHeaders['access-control-expose-headers'] = ['Content-Length, Content-Range'];
      callback({ responseHeaders });
      return;
    }
    callback({ responseHeaders: details.responseHeaders });
  });

  Menu.setApplicationMenu(null);

  // Re-align Dynamic Island on display resolution/geometry/multi-monitor changes
  screen.on('display-metrics-changed', () => repositionIsland());
  screen.on('display-added', () => repositionIsland());
  screen.on('display-removed', () => repositionIsland());

  createWindow();
  initStudyModeManager(() => win);
});

// Window control IPC handlers
ipcMain.on('window-minimize', (event) => {
  const targetWin = BrowserWindow.fromWebContents(event.sender) || win;
  targetWin?.minimize();
});

ipcMain.on('window-maximize', (event) => {
  const targetWin = BrowserWindow.fromWebContents(event.sender) || win;
  if (!targetWin) return;
  if (targetWin.isMaximized()) {
    targetWin.unmaximize();
  } else {
    targetWin.maximize();
  }
});

ipcMain.on('window-close', (event) => {
  const targetWin = BrowserWindow.fromWebContents(event.sender) || win;
  targetWin?.close();
});

ipcMain.handle('window-is-maximized', (event) => {
  const targetWin = BrowserWindow.fromWebContents(event.sender) || win;
  return targetWin?.isMaximized() || false;
});

let wasMaximizedBeforeCinematic: boolean | null = null;
ipcMain.on('set-cinematic-window-mode', (event, active: boolean) => {
  const targetWin = BrowserWindow.fromWebContents(event.sender) || win;
  if (!targetWin || targetWin.isDestroyed()) return;

  if (active) {
    if (wasMaximizedBeforeCinematic === null) {
      wasMaximizedBeforeCinematic = targetWin.isMaximized();
    }
    // Keep Windows taskbar accessible: maximize the frameless window instead of OS fullscreen
    if (targetWin.isFullScreen()) {
      targetWin.setFullScreen(false);
    }
    if (!targetWin.isMaximized()) {
      targetWin.maximize();
    }
  } else {
    const shouldRestoreUnmaximized = wasMaximizedBeforeCinematic === false;
    wasMaximizedBeforeCinematic = null;
    if (shouldRestoreUnmaximized && targetWin.isMaximized()) {
      targetWin.unmaximize();
    }
  }
});

// Native Stream Resolution IPC bridge (Node.js network stack without browser header limits)
ipcMain.handle('resolve-stream', async (_event, videoId: string, forceOpus?: boolean, options?: ResolveStreamOptions) => {
  console.log(`[Main Process IPC] Resolving stream for videoId: ${videoId}`);
  return await resolveStreamMain(videoId, forceOpus, options);
});

// Windows Master Volume IPC Handlers
ipcMain.handle('get-system-volume', async () => {
  return await getSystemVolume();
});

ipcMain.handle('set-system-volume', async (_event, volume: number) => {
  return await setSystemVolume(volume);
});

ipcMain.handle('get-system-muted', async () => {
  return await getSystemMuted();
});

ipcMain.handle('set-system-muted', async (_event, muted: boolean) => {
  return await setSystemMuted(muted);
});

// Windows SMTC bridge
ipcMain.on('smtc-update-metadata', (_event, _metadata) => {
  // Handled via navigator.mediaSession in renderer
});

// Dynamic Island IPC Bridge
ipcMain.on('toggle-dynamic-island', (_event, enabled: boolean) => {
  isDynamicIslandEnabled = Boolean(enabled);
  if (enabled) {
    if (!dynamicIslandWin || dynamicIslandWin.isDestroyed()) {
      createDynamicIslandWindow();
    } else {
      repositionIsland();
      updateDynamicIslandVisibility();
      dynamicIslandWin.webContents.send('playback-state-update', currentPlaybackState);
    }
  } else {
    updateDynamicIslandVisibility();
  }
});

ipcMain.on('toggle-dynamic-island-autohide', (_event, enabled: boolean) => {
  isDynamicIslandAutoHideEnabled = Boolean(enabled);
  if (isDynamicIslandAutoHideEnabled) {
    startFullscreenDetection((conflicting) => {
      isConflictingWithFullscreen = conflicting;
      updateDynamicIslandVisibility();
    });
  } else {
    stopFullscreenDetection();
    isConflictingWithFullscreen = false;
    updateDynamicIslandVisibility();
  }
});

ipcMain.on('set-dynamic-island-width', (_event, width: number) => {
  const num = Number(width);
  if (!Number.isFinite(num)) return;
  userIslandWidth = Math.max(100, Math.min(440, Math.round(num)));
  repositionIsland();
});

ipcMain.on('set-dynamic-island-expanded-size', (_event, size: string, preview?: boolean) => {
  if (size !== 'small' && size !== 'compact' && size !== 'medium' && size !== 'large') return;
  userExpandedSize = size;
  repositionIsland();

  if (preview && dynamicIslandWin && !dynamicIslandWin.isDestroyed() && isDynamicIslandEnabled && !(isDynamicIslandAutoHideEnabled && isConflictingWithFullscreen)) {
    if (previewTimer) clearTimeout(previewTimer);
    isIslandPreviewing = true;
    isIslandExpanded = true;
    dynamicIslandWin.webContents.send('dynamic-island-hover', true);
    previewTimer = setTimeout(() => {
      previewTimer = null;
      isIslandPreviewing = false;
      lastCursorX = -1;
      lastCursorY = -1;
    }, 1800);
  }
});

ipcMain.on('dynamic-island-seeking', (_event, seeking: boolean) => {
  isIslandSeeking = Boolean(seeking);
  if (isIslandSeeking && dynamicIslandWin && !dynamicIslandWin.isDestroyed()) {
    isCursorIgnoring = false;
    dynamicIslandWin.setIgnoreMouseEvents(false);
  }
});

ipcMain.on('request-dynamic-island-config', (event) => {
  const { compactWidth, expandedWidth, expandedHeight, expandedSize } = getEffectiveIslandDimensions();
  event.reply('dynamic-island-config', { compactWidth, expandedWidth, expandedHeight, expandedSize });
});

ipcMain.on('dynamic-island-set-expanded', (_event, expanded: boolean) => {
  if (!dynamicIslandWin || dynamicIslandWin.isDestroyed()) return;
  isIslandExpanded = Boolean(expanded);
  if (isIslandExpanded && isCursorIgnoring) {
    isCursorIgnoring = false;
    dynamicIslandWin.setIgnoreMouseEvents(false);
  }
});

ipcMain.on('playback-state-update', (_event, state) => {
  currentPlaybackState = state;
  if (dynamicIslandWin && !dynamicIslandWin.isDestroyed() && isDynamicIslandEnabled) {
    dynamicIslandWin.webContents.send('playback-state-update', state);
  }
});

ipcMain.on('request-dynamic-island-playback', (event) => {
  event.reply('playback-state-update', currentPlaybackState);
});

ipcMain.on('dynamic-island-action', (_event, actionData) => {
  if (actionData?.action === 'restoreMainWindow' || actionData?.action === 'openQueue') {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      if (actionData?.action === 'openQueue') {
        win.webContents.send('dynamic-island-action', actionData);
      }
    }
    return;
  }
  if (win && !win.isDestroyed()) {
    win.webContents.send('dynamic-island-action', actionData);
  }
});

// App Lifecycle
app.on('before-quit', () => {
  stopHoverMonitor();
  stopFullscreenDetection();
  stopStudyModeManager();
  stopStreamProxyServer();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
    win = null;
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
