'use strict';

/**
 * @file Fixed-capacity BrowserWindow object pool for dragged Note & Meme popups.
 * Uses showInactive() + focusable:false to never steal keyboard/IME focus,
 * recycles oldest slots cleanly at cap (1..6), hides+resets instead of churn-destroying,
 * and destroys all handles on disposeAll().
 */

const { clamp, clampBoundsToWorkArea } = require('../src/math-engine.cjs');

function createPopupPool(options = {}) {
  const getElectron = typeof options.getElectron === 'function' ? options.getElectron : () => options.electronModule || null;
  const preloadPath = options.preloadPath;
  const popupHtmlPath = options.popupHtmlPath;
  const onPopupCountChange = typeof options.onPopupCountChange === 'function' ? options.onPopupCountChange : () => {};

  let maxPopups = Math.round(clamp(options.maxPopups ?? 3, 1, 6));
  const slots = [];
  let seq = 0;

  function makeSlot(id) {
    return {
      id,
      win: null,
      loaded: false,
      loadingPromise: null,
      active: false,
      activatedAt: 0,
      bounds: { x: 0, y: 0, width: 290, height: 220 },
      pendingRender: null,
    };
  }

  function safeSend(win, channel, data) {
    if (!win || win.isDestroyed()) return;
    try { win.webContents?.send(channel, data); } catch {}
  }

  function ensureWindow(slot) {
    if (slot.win && !slot.win.isDestroyed()) {
      return slot.loadingPromise || Promise.resolve(slot.win);
    }
    const elec = getElectron();
    const BrowserWindow = elec?.BrowserWindow;
    if (!BrowserWindow) return Promise.resolve(null);

    slot.loaded = false;
    slot.win = new BrowserWindow({
      width: slot.bounds.width,
      height: slot.bounds.height,
      x: Math.round(slot.bounds.x),
      y: Math.round(slot.bounds.y),
      transparent: true,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      closable: true,
      focusable: false,
      skipTaskbar: true,
      hasShadow: false,
      alwaysOnTop: true,
      show: false,
      webPreferences: {
        preload: preloadPath,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        devTools: false,
      },
    });
    try { slot.win.setAlwaysOnTop(true, 'floating'); } catch {}

    slot.loadingPromise = new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        slot.loaded = true;
        if (slot.pendingRender && slot.win && !slot.win.isDestroyed()) {
          safeSend(slot.win, 'mischief-popup:internal:render', slot.pendingRender);
          slot.pendingRender = null;
        }
        resolve(slot.win);
      };
      if (typeof slot.win.webContents?.once === 'function') slot.win.webContents.once('did-finish-load', done);
      else slot.win.webContents?.on?.('did-finish-load', done);
      slot.win.on?.('closed', () => {
        slot.win = null;
        slot.loaded = false;
        slot.active = false;
        slot.loadingPromise = null;
        onPopupCountChange(getActiveCount());
      });
      Promise.resolve(slot.win.loadFile(popupHtmlPath, { query: { slot: String(slot.id) } })).then(done).catch(done);
    });

    return slot.loadingPromise;
  }

  function getActiveCount() {
    return slots.filter((s) => s.active).length;
  }

  function acquireSlot() {
    let slot = slots.find((s) => !s.active);
    if (!slot && slots.length < maxPopups) {
      slot = makeSlot(slots.length + 1);
      slots.push(slot);
    }
    if (!slot && slots.length > 0) {
      slot = [...slots].sort((a, b) => a.activatedAt - b.activatedAt)[0];
      if (slot?.win && !slot.win.isDestroyed()) {
        safeSend(slot.win, 'mischief-popup:internal:reset', {});
      }
    }
    if (!slot) return null;
    slot.active = true;
    slot.activatedAt = ++seq;
    return slot;
  }

  async function present(slot, payload, initialBounds) {
    if (!slot) return null;
    const width = Math.round(clamp(initialBounds?.width || 300, 180, 520));
    const height = Math.round(clamp(initialBounds?.height || 240, 140, 520));
    slot.bounds = {
      x: Math.round(Number(initialBounds?.x) || 0),
      y: Math.round(Number(initialBounds?.y) || 0),
      width,
      height,
    };
    const renderMsg = { ...payload, slotId: slot.id };
    slot.pendingRender = renderMsg;

    await ensureWindow(slot);
    if (!slot.active || !slot.win || slot.win.isDestroyed()) return null;

    try { slot.win.setSize(slot.bounds.width, slot.bounds.height); } catch {}
    try { slot.win.setPosition(slot.bounds.x, slot.bounds.y); } catch {}
    if (slot.loaded) {
      safeSend(slot.win, 'mischief-popup:internal:render', renderMsg);
      slot.pendingRender = null;
    }
    try {
      if (typeof slot.win.showInactive === 'function') slot.win.showInactive();
      else slot.win.show();
    } catch {}
    onPopupCountChange(getActiveCount());
    return slot;
  }

  function setSlotBounds(slotId, nextBounds) {
    const slot = slots.find((s) => s.id === Number(slotId));
    if (!slot || !slot.active) return;
    slot.bounds = {
      x: Math.round(Number(nextBounds?.x ?? slot.bounds.x)),
      y: Math.round(Number(nextBounds?.y ?? slot.bounds.y)),
      width: Math.round(Number(nextBounds?.width ?? slot.bounds.width)),
      height: Math.round(Number(nextBounds?.height ?? slot.bounds.height)),
    };
    if (slot.win && !slot.win.isDestroyed()) {
      try { slot.win.setBounds(slot.bounds); } catch {
        try { slot.win.setPosition(slot.bounds.x, slot.bounds.y); } catch {}
      }
    }
  }

  function moveSlotBy(slotId, dx, dy, workArea) {
    const slot = slots.find((s) => s.id === Number(slotId));
    if (!slot || !slot.active) return;
    const raw = {
      x: slot.bounds.x + (Number(dx) || 0),
      y: slot.bounds.y + (Number(dy) || 0),
      width: slot.bounds.width,
      height: slot.bounds.height,
    };
    const next = workArea ? clampBoundsToWorkArea(raw, workArea, 8) : raw;
    setSlotBounds(slotId, next);
  }

  function clampActiveToWorkArea(workArea) {
    for (const slot of slots) {
      if (!slot.active) continue;
      const clamped = clampBoundsToWorkArea(slot.bounds, workArea, 8);
      setSlotBounds(slot.id, clamped);
    }
  }

  function releaseSlot(slotId) {
    const slot = slots.find((s) => s.id === Number(slotId));
    if (!slot) return false;
    slot.active = false;
    slot.pendingRender = null;
    if (slot.win && !slot.win.isDestroyed()) {
      safeSend(slot.win, 'mischief-popup:internal:reset', {});
      try { slot.win.hide(); } catch {}
    }
    onPopupCountChange(getActiveCount());
    return true;
  }

  function clearAll() {
    let cleared = 0;
    for (const slot of slots) {
      if (slot.active) {
        cleared += 1;
        slot.active = false;
      }
      slot.pendingRender = null;
      if (slot.win && !slot.win.isDestroyed()) {
        safeSend(slot.win, 'mischief-popup:internal:reset', {});
        try { slot.win.hide(); } catch {}
      }
    }
    onPopupCountChange(0);
    return cleared;
  }

  function setMaxPopups(nextMax) {
    maxPopups = Math.round(clamp(nextMax, 1, 6));
    while (slots.length > maxPopups) {
      const idx = slots.findIndex((s) => !s.active);
      const dropIdx = idx >= 0 ? idx : slots.length - 1;
      const [removed] = slots.splice(dropIdx, 1);
      if (removed?.win && !removed.win.isDestroyed()) {
        try { removed.win.destroy(); } catch { try { removed.win.close(); } catch {} }
      }
    }
    onPopupCountChange(getActiveCount());
    return maxPopups;
  }

  function disposeAll() {
    while (slots.length > 0) {
      const slot = slots.pop();
      slot.active = false;
      slot.pendingRender = null;
      if (slot.win && !slot.win.isDestroyed()) {
        try { slot.win.destroy(); } catch { try { slot.win.close(); } catch {} }
      }
      slot.win = null;
    }
    onPopupCountChange(0);
  }

  function isPoolSender(webContentsId) {
    return slots.some((s) => s.win && !s.win.isDestroyed() && s.win.webContents?.id === webContentsId);
  }

  return {
    getMaxPopups: () => maxPopups,
    getPoolSize: () => slots.length,
    getActiveCount,
    setMaxPopups,
    acquireSlot,
    present,
    setSlotBounds,
    moveSlotBy,
    clampActiveToWorkArea,
    releaseSlot,
    clearAll,
    disposeAll,
    isPoolSender,
  };
}

module.exports = { createPopupPool };
