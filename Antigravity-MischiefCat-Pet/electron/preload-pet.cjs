'use strict';

/**
 * @file Sandboxed preload bridge for Antigravity-MischiefCat-Pet main pet window.
 * Strictly requires only 'electron'.
 */

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  if (typeof cb !== 'function') return () => {};
  const handler = (_e, data) => cb(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('mischiefCatBridge', {
  bootstrap: () => ipcRenderer.invoke('mischief-cat:internal:bootstrap'),
  spriteBytes: (fileName) => ipcRenderer.invoke('mischief-cat:internal:sprite-bytes', fileName),
  setIgnoreMouse: (ignore, forward = true) => ipcRenderer.send('mischief-cat:internal:ignore-mouse', Boolean(ignore), Boolean(forward)),
  dragStart: (point) => ipcRenderer.send('mischief-cat:internal:drag-start', point),
  dragMove: (point) => ipcRenderer.send('mischief-cat:internal:drag-move', point),
  dragEnd: () => ipcRenderer.send('mischief-cat:internal:drag-end'),
  openContextMenu: () => ipcRenderer.send('mischief-cat:internal:context-menu'),
  notifyPetClick: (area) => ipcRenderer.send('mischief-cat:internal:pet-click', String(area || 'body')),
  requestBanish: (reason) => ipcRenderer.send('mischief-cat:internal:banish', String(reason || 'esc')),
  reportState: (patch) => ipcRenderer.send('mischief-cat:internal:renderer-event', patch),
  onState: (cb) => subscribe('mischief-cat:internal:state', cb),
  onCommand: (cb) => subscribe('mischief-cat:internal:command', cb),
});
