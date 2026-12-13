'use strict';

/**
 * @file Sandboxed preload bridge for Antigravity-HakimiLoop-Pet windows
 * (main 2D sprite stage and 6-tab quick panel companion).
 */

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const handler = (_event, payload) => {
    try { callback(payload); } catch {}
  };
  ipcRenderer.on(channel, handler);
  return () => {
    try { ipcRenderer.removeListener(channel, handler); } catch {}
  };
}

contextBridge.exposeInMainWorld('hakimiLoopBridge', Object.freeze({
  getBootstrap: () => ipcRenderer.invoke('hakimi-loop-pet:internal:bootstrap'),
  readSheetBytes: (fileName) => ipcRenderer.invoke('hakimi-loop-pet:internal:sheet-bytes', fileName),
  readSoundBytes: (soundName) => ipcRenderer.invoke('hakimi-loop-pet:internal:sound-bytes', soundName),
  saveStatePatch: (patch) => ipcRenderer.invoke('hakimi-loop-pet:internal:state-patch', patch),
  dispatchAction: (action, arg) => ipcRenderer.invoke('hakimi-loop-pet:internal:dispatch-action', action, arg),
  runHostShortcut: (action) => ipcRenderer.invoke('hakimi-loop-pet:internal:host-shortcut', action),
  setIgnoreMouseEvents: (ignore) => ipcRenderer.send('hakimi-loop-pet:internal:ignore-mouse', Boolean(ignore)),
  dragStart: (info) => ipcRenderer.send('hakimi-loop-pet:internal:drag-start', info || {}),
  dragEnd: () => ipcRenderer.send('hakimi-loop-pet:internal:drag-end'),
  strollStep: (dx, dy) => ipcRenderer.send('hakimi-loop-pet:internal:stroll-step', { dx, dy }),
  setFloatOffset: (y) => ipcRenderer.send('hakimi-loop-pet:internal:float-offset', Number(y) || 0),
  dockToCorner: () => ipcRenderer.send('hakimi-loop-pet:internal:dock-corner'),
  openQuickPanel: (tab) => ipcRenderer.send('hakimi-loop-pet:internal:open-panel', tab || ''),
  closeQuickPanel: () => ipcRenderer.send('hakimi-loop-pet:internal:close-panel'),
  setSizePx: (sizePx) => ipcRenderer.send('hakimi-loop-pet:internal:set-size', Number(sizePx) || 240),
  focusHost: () => ipcRenderer.send('hakimi-loop-pet:internal:focus-host'),
  openContextMenu: () => ipcRenderer.send('hakimi-loop-pet:internal:context-menu'),
  onState: (cb) => subscribe('hakimi-loop-pet:internal:state', cb),
  onCommand: (cb) => subscribe('hakimi-loop-pet:internal:command', cb),
  onWorkState: (cb) => subscribe('hakimi-loop-pet:internal:work-state', cb),
  onDragTilt: (cb) => subscribe('hakimi-loop-pet:internal:drag-tilt', cb),
  onDragEnd: (cb) => subscribe('hakimi-loop-pet:internal:drag-end', cb),
  onWallBounce: (cb) => subscribe('hakimi-loop-pet:internal:wall-bounce', cb),
  onEasterEgg: (cb) => subscribe('hakimi-loop-pet:internal:easter-egg', cb),
  onWindowPaused: (cb) => subscribe('hakimi-loop-pet:internal:window-paused', cb),
  onQuota: (cb) => subscribe('hakimi-loop-pet:internal:quota', cb),
  onLowGpuIdle: (cb) => subscribe('hakimi-loop-pet:internal:low-gpu-idle', cb),
  onPanelTab: (cb) => subscribe('hakimi-loop-pet:internal:panel-tab', cb),
}));
