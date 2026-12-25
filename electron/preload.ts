import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  isMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  setCinematicWindowMode: (active: boolean) => ipcRenderer.send('set-cinematic-window-mode', Boolean(active)),
  onMaximizedState: (callback: (isMaximized: boolean) => void) => {
    const handler = (_event: any, state: boolean) => callback(state);
    ipcRenderer.on('window-maximized-state', handler);
    return () => ipcRenderer.removeListener('window-maximized-state', handler);
  },
  updateSMTC: (metadata: { title: string; artist: string; album?: string; coverUrl?: string }) => {
    ipcRenderer.send('smtc-update-metadata', metadata);
  },
  resolveStream: (videoId: string, forceOpus?: boolean, options?: { skipCache?: boolean; forceProxy?: boolean }) => {
    return ipcRenderer.invoke('resolve-stream', videoId, forceOpus, options);
  },
  getSystemVolume: () => ipcRenderer.invoke('get-system-volume'),
  setSystemVolume: (vol: number) => ipcRenderer.invoke('set-system-volume', vol),
  getSystemMuted: () => ipcRenderer.invoke('get-system-muted'),
  setSystemMuted: (muted: boolean) => ipcRenderer.invoke('set-system-muted', muted),

  // Dynamic Island IPC Bridge
  toggleDynamicIsland: (enabled: boolean) => ipcRenderer.send('toggle-dynamic-island', enabled),
  toggleDynamicIslandAutoHide: (enabled: boolean) => ipcRenderer.send('toggle-dynamic-island-autohide', enabled),
  setDynamicIslandWidth: (width: number) => ipcRenderer.send('set-dynamic-island-width', width),
  setDynamicIslandExpandedSize: (size: string, preview?: boolean) => ipcRenderer.send('set-dynamic-island-expanded-size', size, preview),
  setDynamicIslandSeeking: (seeking: boolean) => ipcRenderer.send('dynamic-island-seeking', seeking),
  setDynamicIslandExpanded: (expanded: boolean) => ipcRenderer.send('dynamic-island-set-expanded', expanded),
  updateDynamicIslandPlayback: (state: any) => ipcRenderer.send('playback-state-update', state),
  requestDynamicIslandPlayback: () => ipcRenderer.send('request-dynamic-island-playback'),
  requestDynamicIslandConfig: () => ipcRenderer.send('request-dynamic-island-config'),
  sendDynamicIslandAction: (actionData: { action: string; payload?: any }) => ipcRenderer.send('dynamic-island-action', actionData),
  onDynamicIslandPlayback: (callback: (state: any) => void) => {
    const handler = (_event: any, state: any) => callback(state);
    ipcRenderer.on('playback-state-update', handler);
    return () => ipcRenderer.removeListener('playback-state-update', handler);
  },
  onDynamicIslandAction: (callback: (actionData: { action: string; payload?: any }) => void) => {
    const handler = (_event: any, data: any) => callback(data);
    ipcRenderer.on('dynamic-island-action', handler);
    return () => ipcRenderer.removeListener('dynamic-island-action', handler);
  },
  onDynamicIslandConfig: (callback: (config: { compactWidth: number; expandedWidth: number; expandedHeight: number; expandedSize: string }) => void) => {
    const handler = (_event: any, config: any) => callback(config);
    ipcRenderer.on('dynamic-island-config', handler);
    return () => ipcRenderer.removeListener('dynamic-island-config', handler);
  },
  onDynamicIslandHover: (callback: (hovered: boolean) => void) => {
    const handler = (_event: any, hovered: boolean) => callback(hovered);
    ipcRenderer.on('dynamic-island-hover', handler);
    return () => ipcRenderer.removeListener('dynamic-island-hover', handler);
  },
  onDynamicIslandEdgeReveal: (callback: (revealed: boolean) => void) => {
    const handler = (_event: any, revealed: boolean) => callback(revealed);
    ipcRenderer.on('dynamic-island-edge-reveal', handler);
    return () => ipcRenderer.removeListener('dynamic-island-edge-reveal', handler);
  },

  // Study Mode IPC Bridge
  studyModeUpdateConfig: (config: { enabled: boolean; browserFilter: string; detectionStrictness: string }) =>
    ipcRenderer.send('update-study-mode-config', config),
  studyModeGetState: () => ipcRenderer.invoke('get-study-mode-state'),
  studyModeGetExtensionPath: () => ipcRenderer.invoke('get-study-mode-extension-path'),
  studyModeOpenExtensionFolder: () => ipcRenderer.invoke('open-study-mode-extension-folder'),
  onStudyModeLectureState: (callback: (snapshot: any) => void) => {
    const handler = (_event: any, snapshot: any) => callback(snapshot);
    ipcRenderer.on('study-mode-lecture-state', handler);
    return () => ipcRenderer.removeListener('study-mode-lecture-state', handler);
  }
});
