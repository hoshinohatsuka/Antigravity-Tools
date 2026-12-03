const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('toolsApi', {
  get: () => ipcRenderer.invoke('tools:get'),
  setTab: (tab) => ipcRenderer.invoke('tools:set-tab', tab),
  saveSkin: (partial) => ipcRenderer.invoke('tools:skin-save', partial),
  importPath: (raw) => ipcRenderer.invoke('tools:skin-import-path', raw),
  pickFiles: () => ipcRenderer.invoke('tools:skin-pick-files'),
  pickFolder: () => ipcRenderer.invoke('tools:skin-pick-folder'),
  removeWallpaper: (id) => ipcRenderer.invoke('tools:skin-remove-wallpaper', id),
  stepWallpaper: (dir) => ipcRenderer.invoke('tools:skin-step-wallpaper', dir),
  refreshHost: () => ipcRenderer.invoke('tools:skin-refresh'),
  toggleCat: (enabled) => ipcRenderer.invoke('tools:cat-toggle', enabled),
  saveCat: (partial) => ipcRenderer.invoke('tools:cat-save', partial),
  catCommand: (cmd) => ipcRenderer.invoke('tools:cat-command', cmd),
  toggleHachimi: (enabled) => ipcRenderer.invoke('tools:hachimi-toggle', enabled),
  saveHachimi: (partial) => ipcRenderer.invoke('tools:hachimi-save', partial),
  hachimiCommand: (cmd) => ipcRenderer.invoke('tools:hachimi-command', cmd),
  copyCompact: (customText) => ipcRenderer.invoke('tools:copy-compact', customText),
  syncPlugin: () => ipcRenderer.invoke('tools:sync-plugin'),
  systemAction: (action) => ipcRenderer.invoke('tools:system-action', action),
  subscribe: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('tools:state', handler);
    return () => ipcRenderer.removeListener('tools:state', handler);
  },
});
