'use strict';

/**
 * @file Sandboxed preload bridge for Antigravity-Hakimi3D-Pet renderer window.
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

contextBridge.exposeInMainWorld('hakimiPetBridge', {
  getGlbModelBytes: () => ipcRenderer.invoke('hakimi3d-pet:internal:glb-bytes'),
  reportHoverHit: (isOpaque) => ipcRenderer.send('hakimi3d-pet:internal:hover-hit', Boolean(isOpaque)),
  pointerDown: (pointer, gestureId) => ipcRenderer.send('hakimi3d-pet:internal:pointer-down', { pointer, gestureId }),
  pointerUp: (pointer, gestureId) => ipcRenderer.send('hakimi3d-pet:internal:pointer-up', { pointer, gestureId }),
  cancel: (reason) => ipcRenderer.send('hakimi3d-pet:internal:cancel', String(reason || '')),
  focusHost: (options) => ipcRenderer.send('hakimi3d-pet:internal:focus-host', options || {}),
  openContextMenu: () => ipcRenderer.send('hakimi3d-pet:internal:context-menu'),
  requestReady: () => ipcRenderer.send('hakimi3d-pet:internal:ready'),
  onSnapshot: (cb) => subscribe('hakimi3d-pet:internal:snapshot', cb),
  onPlayAudio: (cb) => subscribe('hakimi3d-pet:internal:play-audio', cb),
  onGaze: (cb) => subscribe('hakimi3d-pet:internal:gaze', cb),
  onLowGpuIdle: (cb) => subscribe('hakimi3d-pet:internal:low-gpu-idle', cb),
});
