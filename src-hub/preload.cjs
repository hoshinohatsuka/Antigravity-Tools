const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('toolsApi', {
  getPathForFile: (file) => {
    try { return webUtils?.getPathForFile ? webUtils.getPathForFile(file) : (file?.path || ''); } catch { return file?.path || ''; }
  },
  get: () => ipcRenderer.invoke('tools:get'),
  setTab: (tab) => ipcRenderer.invoke('tools:set-tab', tab),
  saveSkin: (partial) => ipcRenderer.invoke('tools:skin-save', partial),
  importPath: (raw) => ipcRenderer.invoke('tools:skin-import-path', raw),
  pickFiles: () => ipcRenderer.invoke('tools:skin-pick-files'),
  pickFolder: () => ipcRenderer.invoke('tools:skin-pick-folder'),
  removeWallpaper: (id) => ipcRenderer.invoke('tools:skin-remove-wallpaper', id),
  stepWallpaper: (dir) => ipcRenderer.invoke('tools:skin-step-wallpaper', dir),
  pickFontFile: () => ipcRenderer.invoke('tools:skin-pick-font'),
  refreshHost: () => ipcRenderer.invoke('tools:skin-refresh'),
  pickCssThemeFile: () => ipcRenderer.invoke('tools:theme-pick-file'),
  pickCssThemeFolder: () => ipcRenderer.invoke('tools:theme-pick-folder'),
  importCssThemePath: (rawPath) => ipcRenderer.invoke('tools:theme-import-path', rawPath),
  toggleCssTheme: (id, enabled) => ipcRenderer.invoke('tools:theme-toggle', id, enabled),
  removeCssTheme: (id) => ipcRenderer.invoke('tools:theme-remove', id),
  openThemesDir: () => ipcRenderer.invoke('tools:theme-open-dir'),
  savePromptCard: (card) => ipcRenderer.invoke('tools:prompt-save', card),
  deletePromptCard: (id) => ipcRenderer.invoke('tools:prompt-delete', id),
  resetPromptCards: () => ipcRenderer.invoke('tools:prompt-reset'),
  insertPromptCard: (content, mode) => ipcRenderer.invoke('tools:prompt-insert', content, mode),
  fusePromptCards: (ids, insertNow, mode) => ipcRenderer.invoke('tools:prompt-fuse', ids, insertNow, mode),
  copyText: (txt) => ipcRenderer.invoke('tools:copy-text', txt),
  exportConversation: (opts) => ipcRenderer.invoke('tools:export-conversation', opts),
  saveLabs: (partial) => ipcRenderer.invoke('tools:labs-save', partial),
  setCodeGalaxy: (enabled, confirmed) => ipcRenderer.invoke('tools:labs-code-galaxy', enabled, confirmed),
  triggerHostEffect: (effectName) => ipcRenderer.invoke('tools:labs-trigger-effect', effectName),
  rollGacha: () => ipcRenderer.invoke('tools:rpg-roll-gacha'),
  equipRpgItem: (slot, itemId) => ipcRenderer.invoke('tools:rpg-equip', slot, itemId),
  triggerPetStunt: (stunt) => ipcRenderer.invoke('tools:labs-pet-stunt', stunt),
  pickRtsWorkspace: () => ipcRenderer.invoke('tools:rts-pick-workspace'),
  rescanRts: () => ipcRenderer.invoke('tools:rts-rescan'),
  dispatchRtsMission: (payload) => ipcRenderer.invoke('tools:rts-dispatch', payload),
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
