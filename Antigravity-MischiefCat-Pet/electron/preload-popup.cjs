'use strict';

/**
 * @file Sandboxed preload bridge for Antigravity-MischiefCat-Pet pooled popup windows.
 * Strictly requires only 'electron'.
 */

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  if (typeof cb !== 'function') return () => {};
  const handler = (_e, data) => cb(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('mischiefPopupBridge', {
  dragMove: (slotId, dx, dy) => ipcRenderer.send('mischief-popup:internal:drag-move', Number(slotId), Number(dx), Number(dy)),
  closePopup: (slotId) => ipcRenderer.send('mischief-popup:internal:close', Number(slotId)),
  requestBanish: () => ipcRenderer.send('mischief-cat:internal:banish', 'popup-esc'),
  onRender: (cb) => subscribe('mischief-popup:internal:render', cb),
  onReset: (cb) => subscribe('mischief-popup:internal:reset', cb),
});
