const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  isMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  setCinematicWindowMode: (active) => ipcRenderer.send('set-cinematic-window-mode', Boolean(active)),
  onMaximizedState: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('window-maximized-state', handler);
    return () => ipcRenderer.removeListener('window-maximized-state', handler);
  },
  updateSMTC: (metadata) => {
    ipcRenderer.send('smtc-update-metadata', metadata);
  },
  resolveStream: (videoId, forceOpus, options) => {
    return ipcRenderer.invoke('resolve-stream', videoId, forceOpus, options);
  },
  getSystemVolume: () => ipcRenderer.invoke('get-system-volume'),
  setSystemVolume: (vol) => ipcRenderer.invoke('set-system-volume', vol),
  getSystemMuted: () => ipcRenderer.invoke('get-system-muted'),
  setSystemMuted: (muted) => ipcRenderer.invoke('set-system-muted', muted),

  // Dynamic Island IPC Bridge
  toggleDynamicIsland: (enabled) => ipcRenderer.send('toggle-dynamic-island', enabled),
  toggleDynamicIslandAutoHide: (enabled) => ipcRenderer.send('toggle-dynamic-island-autohide', enabled),
  setDynamicIslandWidth: (width) => ipcRenderer.send('set-dynamic-island-width', width),
  setDynamicIslandExpandedSize: (size, preview) => ipcRenderer.send('set-dynamic-island-expanded-size', size, preview),
  setDynamicIslandSeeking: (seeking) => ipcRenderer.send('dynamic-island-seeking', seeking),
  setDynamicIslandExpanded: (expanded) => ipcRenderer.send('dynamic-island-set-expanded', expanded),
  updateDynamicIslandPlayback: (state) => ipcRenderer.send('playback-state-update', state),
  requestDynamicIslandPlayback: () => ipcRenderer.send('request-dynamic-island-playback'),
  requestDynamicIslandConfig: () => ipcRenderer.send('request-dynamic-island-config'),
  sendDynamicIslandAction: (actionData) => ipcRenderer.send('dynamic-island-action', actionData),
  onDynamicIslandPlayback: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('playback-state-update', handler);
    return () => ipcRenderer.removeListener('playback-state-update', handler);
  },
  onDynamicIslandAction: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('dynamic-island-action', handler);
    return () => ipcRenderer.removeListener('dynamic-island-action', handler);
  },
  onDynamicIslandConfig: (callback) => {
    const handler = (_event, config) => callback(config);
    ipcRenderer.on('dynamic-island-config', handler);
    return () => ipcRenderer.removeListener('dynamic-island-config', handler);
  },
  onDynamicIslandHover: (callback) => {
    const handler = (_event, hovered) => callback(hovered);
    ipcRenderer.on('dynamic-island-hover', handler);
    return () => ipcRenderer.removeListener('dynamic-island-hover', handler);
  },
  onDynamicIslandEdgeReveal: (callback) => {
    const handler = (_event, revealed) => callback(revealed);
    ipcRenderer.on('dynamic-island-edge-reveal', handler);
    return () => ipcRenderer.removeListener('dynamic-island-edge-reveal', handler);
  },

  // Study Mode IPC Bridge
  studyModeUpdateConfig: (config) => ipcRenderer.send('update-study-mode-config', config),
  studyModeGetState: () => ipcRenderer.invoke('get-study-mode-state'),
  studyModeGetExtensionPath: () => ipcRenderer.invoke('get-study-mode-extension-path'),
  studyModeOpenExtensionFolder: () => ipcRenderer.invoke('open-study-mode-extension-folder'),
  onStudyModeLectureState: (callback) => {
    const handler = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('study-mode-lecture-state', handler);
    return () => ipcRenderer.removeListener('study-mode-lecture-state', handler);
  }
});
