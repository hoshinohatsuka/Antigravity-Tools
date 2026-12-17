'use strict';

/**
 * @file Native Electron main-process service for Antigravity-HakimiLoop-Pet.
 * Replaces standalone companion HTTP server (19829), OS native DLL/JXA wrappers,
 * and self-update/uninstaller scripts with sandboxed IPC inside unified Hub lifecycle.
 */

const fs = require('node:fs');
const path = require('node:path');
const { readJson, writeJson, bool } = require('../../shared/storage.cjs');
const {
  VALID_LANGUAGES,
  VALID_DOCK_MODES,
  VALID_WORK_STATES,
  VALID_PRESETS,
  GROWTH_STAGES,
  BOND_RANKS,
  SNACKS,
  ACCESSORIES,
  DAILY_QUESTS,
  EASTER_EGGS,
  SPELL_ALIASES,
  matchSpellAlias,
  matchSpellAliases,
  createPetStateStore,
} = require('../src/pet-state.cjs');

const VALID_SIZES = Object.freeze([200, 240, 280]);
const ALLOWED_SOUNDS = Object.freeze(new Set(['land', 'nya', 'bonk', 'hiss', 'nom', 'palm', 'alert']));
const SAFE_SHEET_FILE_RE = /^[a-z0-9_.-]+\.(webp|png)$/i;
const WORK_STATE_ALIASES = Object.freeze({
  idle: 'idle',
  think: 'think',
  thinking: 'think',
  tool: 'tool',
  write: 'tool',
  laptop: 'tool',
  type: 'tool',
  wait: 'wait',
  waiting: 'wait',
  result: 'result',
  done: 'result',
  success: 'result',
  error: 'error',
  failed: 'error',
});

function createHakimiLoopPetService(options = {}) {
  const resolveElectron = () => {
    if (options.electronModule) return options.electronModule;
    try { return require('electron'); } catch { return {}; }
  };

  const rootDir = options.rootDir || path.resolve(__dirname, '..');
  const assetsDir = options.assetsDir || path.join(rootDir, 'assets');
  const rendererDir = options.rendererDir || path.join(rootDir, 'renderer');
  const preloadPath = options.preloadPath || path.join(__dirname, 'preload-pet.cjs');
  const rendererHtmlPath = path.join(rendererDir, 'pet.html');
  const dataDir = options.dataDir || path.join(rootDir, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  const configPath = path.join(dataDir, 'hakimi-loop-pet-config.json');
  const stateStore = createPetStateStore({ dataDir });
  const persistedCfg = readJson(configPath, {});

  const onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : () => {};
  const onFocusHost = typeof options.onFocusHost === 'function' ? options.onFocusHost : () => {};
  const onHostAction = typeof options.onHostAction === 'function' ? options.onHostAction : async () => ({ ok: false });
  const onThemePrefSync = typeof options.onThemePrefSync === 'function' ? options.onThemePrefSync : () => {};
  let getQuotaSummary = typeof options.getQuotaSummary === 'function' ? options.getQuotaSummary : () => null;

  let enabled = options.enabled !== undefined ? Boolean(options.enabled) : bool(persistedCfg.enabled, false);
  let lowGpuIdle = options.lowGpuIdle !== undefined ? Boolean(options.lowGpuIdle) : bool(persistedCfg.lowGpuIdle, true);
  let desktopPos = persistedCfg.desktopPos && typeof persistedCfg.desktopPos.x === 'number' && typeof persistedCfg.desktopPos.y === 'number'
    ? { x: Math.round(persistedCfg.desktopPos.x), y: Math.round(persistedCfg.desktopPos.y) }
    : null;

  let petWin = null;
  let panelWin = null;
  let ipcRegistered = false;
  let startPromise = null;
  let stateNotifyTimer = null;
  let lastError = null;
  let currentWorkState = 'idle';
  let ignoreMouseActive = false;
  let baseDesktopPos = desktopPos ? { ...desktopPos } : null;
  let floatOffsetY = 0;

  let dragTimer = null;
  let dragOffset = { x: 0, y: 0 };
  let lastCursor = { x: 0, y: 0 };
  let dragReversalState = { lastSign: 0, changes: 0, windowStart: 0, dizzyFired: false, bonkFired: false, skyFired: false };

  let manifestCache = null;

  function loadManifestSafe() {
    if (manifestCache) return manifestCache;
    const sheetsManifest = path.join(assetsDir, 'sheets', 'manifest.json');
    const parsed = readJson(sheetsManifest, null);
    if (parsed && typeof parsed === 'object' && parsed.clips) {
      manifestCache = parsed;
      return manifestCache;
    }
    return null;
  }

  function hasSpriteAssets() {
    const sheetsDir = path.join(assetsDir, 'sheets');
    return fs.existsSync(path.join(sheetsDir, 'manifest.json')) && fs.existsSync(path.join(sheetsDir, 'rest.png'));
  }

  function normalizeSizePx(val) {
    const num = Number(val);
    return VALID_SIZES.includes(num) ? num : 240;
  }

  function calcWindowBoundsForSize(sizePx) {
    const sz = normalizeSizePx(sizePx);
    return {
      width: Math.max(300, Math.round(sz * 1.5)),
      height: sz + 104,
    };
  }

  function saveServiceConfig() {
    writeJson(configPath, {
      enabled,
      lowGpuIdle,
      desktopPos,
    }, { mode: 0o600 });
  }

  function resolvePrimaryWorkArea() {
    const { screen } = resolveElectron();
    if (screen && typeof screen.getPrimaryDisplay === 'function') {
      const disp = screen.getPrimaryDisplay();
      if (disp && disp.workArea) return disp.workArea;
    }
    return { x: 0, y: 0, width: 1280, height: 800 };
  }

  function resolveWorkAreaAtPoint(pt) {
    const { screen } = resolveElectron();
    if (screen && typeof screen.getDisplayNearestPoint === 'function' && pt) {
      const disp = screen.getDisplayNearestPoint(pt);
      if (disp && disp.workArea) return disp.workArea;
    }
    return resolvePrimaryWorkArea();
  }

  function computeDefaultDesktopPos(workArea, winSize) {
    const wa = workArea || resolvePrimaryWorkArea();
    const bounds = winSize || calcWindowBoundsForSize(stateStore.getState().sizePx);
    if (desktopPos && Number.isFinite(desktopPos.x) && Number.isFinite(desktopPos.y)) {
      return clampPosToWorkArea(desktopPos.x, desktopPos.y, wa, bounds);
    }
    return {
      x: Math.round(wa.x + wa.width - bounds.width - 24),
      y: Math.round(wa.y + wa.height - bounds.height - 18),
    };
  }

  function clampPosToWorkArea(x, y, wa, winSize) {
    const area = wa || resolvePrimaryWorkArea();
    const minX = area.x - Math.round(winSize.width * 0.25);
    const maxX = area.x + area.width - Math.round(winSize.width * 0.75);
    const minY = area.y - 24;
    const maxY = area.y + area.height - Math.round(winSize.height * 0.45);
    const clampedX = Math.max(minX, Math.min(maxX, Math.round(x)));
    const clampedY = Math.max(minY, Math.min(maxY, Math.round(y)));
    return {
      x: clampedX,
      y: clampedY,
      hitHorizontalEdge: clampedX === minX || clampedX === maxX,
      hitLeftEdge: clampedX === minX,
      hitRightEdge: clampedX === maxX,
      hitTopEdge: y <= area.y + 8,
    };
  }

  function isFromTrustedPetWindow(event) {
    const sid = event?.sender?.id;
    if (!sid) return false;
    if (petWin && !petWin.isDestroyed() && petWin.webContents.id === sid) return true;
    if (panelWin && !panelWin.isDestroyed() && panelWin.webContents.id === sid) return true;
    return false;
  }

  function sendToWindow(win, channel, payload) {
    if (!win || win.isDestroyed()) return;
    try { win.webContents.send(channel, payload); } catch {}
  }

  function broadcastToRenderers(channel, payload) {
    sendToWindow(petWin, channel, payload);
    sendToWindow(panelWin, channel, payload);
  }

  function notifyStateNow() {
    clearTimeout(stateNotifyTimer);
    stateNotifyTimer = null;
    try { onStateChange(getState()); } catch {}
  }

  function notifyStateThrottled() {
    if (stateNotifyTimer) return;
    stateNotifyTimer = setTimeout(() => {
      stateNotifyTimer = null;
      try { onStateChange(getState()); } catch {}
    }, 80);
  }

  function broadcastStateSnapshot() {
    const snap = stateStore.getState();
    broadcastToRenderers('hakimi-loop-pet:internal:state', snap);
    notifyStateThrottled();
  }

  function stopDragLoop(emitRelease = false) {
    if (dragTimer) {
      clearInterval(dragTimer);
      dragTimer = null;
    }
    if (emitRelease && petWin && !petWin.isDestroyed()) {
      sendToWindow(petWin, 'hakimi-loop-pet:internal:drag-end', { vx: 0, vy: 0 });
    }
  }

  function startDragLoop() {
    stopDragLoop(false);
    const { screen } = resolveElectron();
    if (!screen || !petWin || petWin.isDestroyed()) return;
    const cur = screen.getCursorScreenPoint();
    const bounds = petWin.getBounds();
    dragOffset = { x: cur.x - bounds.x, y: cur.y - bounds.y };
    lastCursor = { x: cur.x, y: cur.y };
    dragReversalState = { lastSign: 0, changes: 0, windowStart: Date.now(), dizzyFired: false, bonkFired: false, skyFired: false };

    dragTimer = setInterval(() => {
      if (!petWin || petWin.isDestroyed()) {
        stopDragLoop(false);
        return;
      }
      const nowCur = screen.getCursorScreenPoint();
      const dx = nowCur.x - lastCursor.x;
      const dy = nowCur.y - lastCursor.y;
      lastCursor = { x: nowCur.x, y: nowCur.y };

      const curBounds = petWin.getBounds();
      const rawX = nowCur.x - dragOffset.x;
      const rawY = nowCur.y - dragOffset.y;
      const wa = resolveWorkAreaAtPoint(nowCur);
      const clamped = clampPosToWorkArea(rawX, rawY, wa, curBounds);

      try { petWin.setPosition(clamped.x, clamped.y); } catch {}
      desktopPos = { x: clamped.x, y: clamped.y };
      baseDesktopPos = { x: clamped.x, y: clamped.y };
      floatOffsetY = 0;

      if (Math.abs(dx) > 0.4 || Math.abs(dy) > 0.4) {
        sendToWindow(petWin, 'hakimi-loop-pet:internal:drag-tilt', {
          vx: Math.max(-24, Math.min(24, dx * 0.65)),
          vy: Math.max(-24, Math.min(24, dy * 0.65)),
        });
      }

      if (clamped.hitHorizontalEdge && !dragReversalState.bonkFired) {
        dragReversalState.bonkFired = true;
        triggerEasterEgg('wall_bonk');
      }
      if (clamped.hitTopEdge && !dragReversalState.skyFired) {
        dragReversalState.skyFired = true;
        triggerEasterEgg('sky_high');
      }

      if (Math.abs(dx) > 10) {
        const sign = dx > 0 ? 1 : -1;
        const now = Date.now();
        if (now - dragReversalState.windowStart > 1200) {
          dragReversalState.windowStart = now;
          dragReversalState.changes = 0;
          dragReversalState.lastSign = sign;
        } else if (dragReversalState.lastSign && sign !== dragReversalState.lastSign) {
          dragReversalState.lastSign = sign;
          dragReversalState.changes += 1;
          if (dragReversalState.changes >= 5 && !dragReversalState.dizzyFired) {
            dragReversalState.dizzyFired = true;
            triggerEasterEgg('dizzy');
          }
        } else {
          dragReversalState.lastSign = sign;
        }
      }
    }, 8);
  }

  function applyIgnoreMouse(ignore) {
    if (!petWin || petWin.isDestroyed()) return;
    const next = Boolean(ignore);
    if (next === ignoreMouseActive) return;
    ignoreMouseActive = next;
    try {
      if (next) petWin.setIgnoreMouseEvents(true, { forward: true });
      else petWin.setIgnoreMouseEvents(false);
    } catch {}
  }

  function createPetBrowserWindow() {
    const { BrowserWindow } = resolveElectron();
    if (!BrowserWindow) return null;
    const st = stateStore.getState();
    const szBounds = calcWindowBoundsForSize(st.sizePx);
    const wa = desktopPos ? resolveWorkAreaAtPoint(desktopPos) : resolvePrimaryWorkArea();
    const pos = computeDefaultDesktopPos(wa, szBounds);
    baseDesktopPos = { x: pos.x, y: pos.y };
    desktopPos = { x: pos.x, y: pos.y };

    const win = new BrowserWindow({
      width: szBounds.width,
      height: szBounds.height,
      x: pos.x,
      y: pos.y,
      transparent: true,
      frame: false,
      resizable: false,
      movable: true,
      minimizable: false,
      maximizable: false,
      closable: true,
      focusable: true,
      skipTaskbar: true,
      hasShadow: false,
      alwaysOnTop: true,
      show: false,
      ...(process.platform === 'linux' ? {} : { type: 'toolbar' }),
      webPreferences: {
        preload: preloadPath,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        devTools: false,
      },
    });

    try { win.setAlwaysOnTop(true, 'screen-saver'); } catch {}

    win.webContents.on('did-finish-load', () => {
      if (win.isDestroyed()) return;
      sendToWindow(win, 'hakimi-loop-pet:internal:low-gpu-idle', lowGpuIdle);
      sendToWindow(win, 'hakimi-loop-pet:internal:state', stateStore.getState());
      sendToWindow(win, 'hakimi-loop-pet:internal:work-state', currentWorkState);
      const q = getQuotaSafe();
      if (q) sendToWindow(win, 'hakimi-loop-pet:internal:quota', q);
    });

    win.on('hide', () => {
      stopDragLoop(false);
      sendToWindow(win, 'hakimi-loop-pet:internal:window-paused', true);
    });
    win.on('minimize', () => {
      stopDragLoop(false);
      sendToWindow(win, 'hakimi-loop-pet:internal:window-paused', true);
    });
    win.on('show', () => {
      sendToWindow(win, 'hakimi-loop-pet:internal:window-paused', false);
    });
    win.on('restore', () => {
      sendToWindow(win, 'hakimi-loop-pet:internal:window-paused', false);
    });
    win.on('closed', () => {
      stopDragLoop(false);
      petWin = null;
      notifyStateThrottled();
    });

    win.loadFile(rendererHtmlPath).catch((err) => {
      lastError = err ? err.message : 'failed to load pet.html';
    });

    return win;
  }

  function computeQuickPanelBounds() {
    const PANEL_W = 400;
    const PANEL_H = 472;
    if (petWin && !petWin.isDestroyed()) {
      const pb = petWin.getBounds();
      const wa = resolveWorkAreaAtPoint({ x: pb.x + Math.round(pb.width / 2), y: pb.y + Math.round(pb.height / 2) });
      let px = pb.x - PANEL_W - 12;
      if (px < wa.x + 8) px = pb.x + pb.width + 12;
      if (px + PANEL_W > wa.x + wa.width - 8) px = wa.x + wa.width - PANEL_W - 12;
      const py = Math.max(wa.y + 8, Math.min(wa.y + wa.height - PANEL_H - 8, pb.y + pb.height - PANEL_H));
      return { x: Math.round(px), y: Math.round(py), width: PANEL_W, height: PANEL_H };
    }
    const wa = resolvePrimaryWorkArea();
    return {
      x: Math.round(wa.x + wa.width - PANEL_W - 24),
      y: Math.round(wa.y + wa.height - PANEL_H - 24),
      width: PANEL_W,
      height: PANEL_H,
    };
  }

  async function openQuickPanel(initialTab = '') {
    const { BrowserWindow } = resolveElectron();
    if (!BrowserWindow) return { ok: false, error: 'BrowserWindow unavailable' };
    const cleanTab = typeof initialTab === 'string' && ['care', 'play', 'eggs', 'wallpaper', 'shortcuts', 'settings'].includes(initialTab)
      ? initialTab
      : '';

    if (panelWin && !panelWin.isDestroyed()) {
      if (cleanTab) sendToWindow(panelWin, 'hakimi-loop-pet:internal:panel-tab', cleanTab);
      if (panelWin.isMinimized()) panelWin.restore();
      panelWin.show();
      panelWin.focus();
      return { ok: true };
    }

    const bounds = computeQuickPanelBounds();
    panelWin = new BrowserWindow({
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      transparent: true,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      closable: true,
      focusable: true,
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
    try { panelWin.setAlwaysOnTop(true, 'screen-saver'); } catch {}

    panelWin.webContents.on('did-finish-load', () => {
      if (!panelWin || panelWin.isDestroyed()) return;
      sendToWindow(panelWin, 'hakimi-loop-pet:internal:state', stateStore.getState());
      const q = getQuotaSafe();
      if (q) sendToWindow(panelWin, 'hakimi-loop-pet:internal:quota', q);
      if (cleanTab) sendToWindow(panelWin, 'hakimi-loop-pet:internal:panel-tab', cleanTab);
    });

    panelWin.on('closed', () => {
      panelWin = null;
      notifyStateThrottled();
    });

    const query = cleanTab ? { view: 'panel', tab: cleanTab } : { view: 'panel' };
    await panelWin.loadFile(rendererHtmlPath, { query }).catch((err) => {
      lastError = err ? err.message : 'failed to open quick panel';
    });
    if (panelWin && !panelWin.isDestroyed()) {
      panelWin.show();
      panelWin.focus();
    }
    notifyStateThrottled();
    return { ok: true };
  }

  function closeQuickPanel() {
    if (panelWin && !panelWin.isDestroyed()) {
      try { panelWin.close(); } catch {}
    }
    panelWin = null;
    notifyStateThrottled();
    return { ok: true };
  }

  function getQuotaSafe() {
    try {
      const q = getQuotaSummary();
      return q && typeof q === 'object' ? q : null;
    } catch {
      return null;
    }
  }

  async function resolveSafeAssetBytes(subDir, fileName, allowedExtRe) {
    if (typeof fileName !== 'string' || !fileName) return null;
    if (path.basename(fileName) !== fileName) return null;
    if (!allowedExtRe.test(fileName)) return null;
    const baseDir = path.join(assetsDir, subDir);
    if (!fs.existsSync(baseDir)) return null;
    const realBase = fs.realpathSync(baseDir);
    const candidate = path.join(realBase, fileName);
    if (!fs.existsSync(candidate)) return null;
    const realTarget = fs.realpathSync(candidate);
    if (!realTarget.startsWith(realBase + path.sep)) return null;
    try {
      const buf = await fs.promises.readFile(realTarget);
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    } catch {
      return null;
    }
  }

  function triggerEasterEgg(eggId, kwHint = '') {
    const res = stateStore.recordEggUnlock(eggId);
    if (!res.ok) return res;
    broadcastStateSnapshot();
    if (petWin && !petWin.isDestroyed()) {
      sendToWindow(petWin, 'hakimi-loop-pet:internal:easter-egg', {
        eggId: res.egg.id,
        isNew: res.isNew,
        autoUnlocked: res.autoUnlocked,
        kwHint: String(kwHint || ''),
      });
    }
    if (res.egg && res.egg.themeFx) {
      Promise.resolve(onHostAction('theme_fx', {
        fx: res.egg.themeFx,
        dur: res.egg.fxDur || 5200,
        eggId: res.egg.id,
      })).catch(() => {});
    }
    return res;
  }

  async function dispatchAction(action, arg = null) {
    const act = String(action || '').trim();
    if (!act) return { ok: false, error: 'missing action' };

    if (act === 'openPanel') {
      return openQuickPanel(typeof arg === 'string' ? arg : '');
    }
    if (act === 'closePanel') {
      return closeQuickPanel();
    }
    if (act === 'focusHost') {
      try { onFocusHost(); } catch {}
      return { ok: true };
    }
    if (act === 'dock') {
      const st = stateStore.getState();
      const bounds = calcWindowBoundsForSize(st.sizePx);
      const wa = resolvePrimaryWorkArea();
      const target = {
        x: Math.round(wa.x + wa.width - bounds.width - 24),
        y: Math.round(wa.y + wa.height - bounds.height - 18),
      };
      desktopPos = { ...target };
      baseDesktopPos = { ...target };
      floatOffsetY = 0;
      if (petWin && !petWin.isDestroyed()) {
        try { petWin.setPosition(target.x, target.y); } catch {}
      }
      saveServiceConfig();
      const eggRes = triggerEasterEgg('dock_home');
      return { ok: true, desktopPos, eggRes };
    }
    if (act === 'setSize') {
      const nextSize = normalizeSizePx(arg);
      stateStore.updateState({ sizePx: nextSize });
      if (petWin && !petWin.isDestroyed()) {
        const bounds = calcWindowBoundsForSize(nextSize);
        const curB = petWin.getBounds();
        const wa = resolveWorkAreaAtPoint(curB);
        const clamped = clampPosToWorkArea(curB.x, curB.y, wa, bounds);
        try { petWin.setSize(bounds.width, bounds.height); } catch {}
        try { petWin.setPosition(clamped.x, clamped.y); } catch {}
        desktopPos = { x: clamped.x, y: clamped.y };
        baseDesktopPos = { x: clamped.x, y: clamped.y };
      }
      broadcastStateSnapshot();
      return { ok: true, state: stateStore.getState() };
    }
    if (act === 'pat') {
      const aff = typeof arg === 'object' && arg ? Number(arg.aff) || 1 : 1;
      const st = stateStore.recordPat({ aff });
      broadcastStateSnapshot();
      sendToWindow(petWin, 'hakimi-loop-pet:internal:command', { cmd: 'pat', arg });
      return { ok: true, state: st };
    }
    if (act === 'feed') {
      const flavor = typeof arg === 'string' ? arg : 'token';
      const res = stateStore.feedSnack(flavor);
      broadcastStateSnapshot();
      sendToWindow(petWin, 'hakimi-loop-pet:internal:command', { cmd: 'feed', arg: flavor });
      return { ok: true, snack: res.snack, state: res.state };
    }
    if (act === 'checkin') {
      const res = stateStore.checkInDaily();
      broadcastStateSnapshot();
      sendToWindow(petWin, 'hakimi-loop-pet:internal:command', { cmd: 'checkin', arg: res });
      return res;
    }
    if (act === 'claimQuest') {
      const res = stateStore.claimDailyQuest(String(arg || ''));
      broadcastStateSnapshot();
      sendToWindow(petWin, 'hakimi-loop-pet:internal:command', { cmd: 'claimQuest', arg });
      return res;
    }
    if (act === 'acc') {
      const res = stateStore.equipOrBuyAccessory(String(arg || ''));
      broadcastStateSnapshot();
      sendToWindow(petWin, 'hakimi-loop-pet:internal:command', { cmd: 'acc', arg });
      return res;
    }
    if (act === 'egg') {
      const eggId = typeof arg === 'object' && arg ? arg.eggId : String(arg || '');
      const kwHint = typeof arg === 'object' && arg ? arg.kwHint || '' : '';
      return triggerEasterEgg(eggId, kwHint);
    }
    if (act === 'spell') {
      const input = String(arg || '');
      const hits = matchSpellAliases(input);
      if (hits.length > 0) {
        const unlocked = [];
        for (const h of hits.slice(0, 5)) {
          const r = triggerEasterEgg(h.eggId, h.kw);
          if (r.ok) unlocked.push(r.egg.id);
        }
        return { ok: true, matched: true, unlocked };
      }
      sendToWindow(petWin, 'hakimi-loop-pet:internal:command', { cmd: 'spell', arg: input });
      return { ok: true, matched: false };
    }
    if (act === 'hide') {
      stateStore.updateState({ visible: false });
      if (petWin && !petWin.isDestroyed()) {
        try { petWin.hide(); } catch {}
      }
      broadcastStateSnapshot();
      return { ok: true, state: stateStore.getState() };
    }
    if (act === 'show') {
      stateStore.updateState({ visible: true });
      if (!enabled) await setEnabled(true);
      else if (petWin && !petWin.isDestroyed()) {
        if (process.platform === 'linux') petWin.show();
        else petWin.showInactive();
      }
      broadcastStateSnapshot();
      sendToWindow(petWin, 'hakimi-loop-pet:internal:command', { cmd: 'entrance', arg: 'summon' });
      return { ok: true, state: stateStore.getState() };
    }
    if (act === 'setPrefs' && arg && typeof arg === 'object') {
      const prevSize = stateStore.getState().sizePx;
      const nextSt = stateStore.updateState(arg);
      if (arg.sizePx && normalizeSizePx(arg.sizePx) !== prevSize) {
        await dispatchAction('setSize', nextSt.sizePx);
      }
      if (arg.themePreset !== undefined || arg.textureEnabled !== undefined || arg.specularGlow !== undefined) {
        try { onThemePrefSync(nextSt); } catch {}
      }
      broadcastStateSnapshot();
      return { ok: true, state: nextSt };
    }

    // Visual/audio commands handled directly by pet-renderer
    if (['wand', 'stroll', 'fortune', 'pomo', 'hint', 'nap', 'groom', 'randomAi', 'modelCameo', 'effortCameo', 'typingPulse', 'entrance', 'play', 'quota', 'bubble'].includes(act)) {
      if (!enabled && ['wand', 'stroll', 'fortune', 'pomo', 'nap', 'groom', 'randomAi', 'entrance', 'play'].includes(act)) {
        await setEnabled(true);
      }
      if (act === 'quota') {
        const q = getQuotaSafe();
        if (q) broadcastToRenderers('hakimi-loop-pet:internal:quota', q);
      }
      sendToWindow(petWin, 'hakimi-loop-pet:internal:command', { cmd: act, arg });
      return { ok: true };
    }

    return { ok: false, error: `unknown action: ${act}` };
  }

  function registerIpcOnce() {
    if (ipcRegistered) return;
    const { ipcMain, Menu } = resolveElectron();
    if (!ipcMain) return;
    ipcRegistered = true;

    ipcMain.handle('hakimi-loop-pet:internal:bootstrap', (event) => {
      if (!isFromTrustedPetWindow(event)) return null;
      return {
        state: stateStore.getState(),
        manifest: loadManifestSafe(),
        hasSpriteAssets: hasSpriteAssets(),
        quota: getQuotaSafe(),
        lowGpuIdle,
        constants: {
          GROWTH_STAGES,
          BOND_RANKS,
          SNACKS,
          ACCESSORIES,
          DAILY_QUESTS,
          EASTER_EGGS,
          SPELL_ALIASES,
          VALID_LANGUAGES,
          VALID_DOCK_MODES,
          VALID_WORK_STATES,
          VALID_PRESETS,
        },
      };
    });

    ipcMain.handle('hakimi-loop-pet:internal:sheet-bytes', async (event, fileName) => {
      if (!isFromTrustedPetWindow(event)) return null;
      return resolveSafeAssetBytes('sheets', fileName, SAFE_SHEET_FILE_RE);
    });

    ipcMain.handle('hakimi-loop-pet:internal:sound-bytes', async (event, soundName) => {
      if (!isFromTrustedPetWindow(event)) return null;
      const clean = String(soundName || '').trim().toLowerCase();
      if (!ALLOWED_SOUNDS.has(clean)) return null;
      return resolveSafeAssetBytes('sounds', `${clean}.wav`, /^[a-z0-9_-]+\.wav$/i);
    });

    ipcMain.handle('hakimi-loop-pet:internal:state-patch', (event, patch) => {
      if (!isFromTrustedPetWindow(event)) return null;
      const next = stateStore.updateState(patch || {});
      if (patch && (patch.themePreset !== undefined || patch.textureEnabled !== undefined || patch.specularGlow !== undefined)) {
        try { onThemePrefSync(next); } catch {}
      }
      broadcastStateSnapshot();
      return next;
    });

    ipcMain.handle('hakimi-loop-pet:internal:dispatch-action', (event, action, arg) => {
      if (!isFromTrustedPetWindow(event)) return { ok: false, error: 'untrusted' };
      return dispatchAction(action, arg);
    });

    ipcMain.handle('hakimi-loop-pet:internal:host-shortcut', async (event, action) => {
      if (!isFromTrustedPetWindow(event)) return { ok: false, error: 'untrusted' };
      try {
        return await onHostAction(String(action || ''));
      } catch (err) {
        return { ok: false, error: err ? err.message : 'host-action failed' };
      }
    });

    ipcMain.on('hakimi-loop-pet:internal:ignore-mouse', (event, ignore) => {
      if (!isFromTrustedPetWindow(event)) return;
      applyIgnoreMouse(Boolean(ignore));
    });

    ipcMain.on('hakimi-loop-pet:internal:drag-start', (event) => {
      if (!isFromTrustedPetWindow(event)) return;
      startDragLoop();
    });

    ipcMain.on('hakimi-loop-pet:internal:drag-end', (event) => {
      if (!isFromTrustedPetWindow(event)) return;
      stopDragLoop(false);
      saveServiceConfig();
      notifyStateThrottled();
    });

    ipcMain.on('hakimi-loop-pet:internal:stroll-step', (event, delta) => {
      if (!isFromTrustedPetWindow(event) || !petWin || petWin.isDestroyed()) return;
      const dx = Number(delta?.dx) || 0;
      const dy = Number(delta?.dy) || 0;
      const bounds = petWin.getBounds();
      const wa = resolveWorkAreaAtPoint(bounds);
      const minX = wa.x + 8;
      const maxX = Math.max(minX, wa.x + wa.width - bounds.width - 8);
      const minY = wa.y + 8;
      const maxY = Math.max(minY, wa.y + wa.height - bounds.height - 8);
      let nx = Math.round(bounds.x + dx);
      let ny = Math.round(bounds.y + dy);
      let bounceX = false;
      let bounceY = false;
      if (nx <= minX) { nx = minX; bounceX = true; }
      else if (nx >= maxX) { nx = maxX; bounceX = true; }
      if (ny <= minY) { ny = minY; bounceY = true; }
      else if (ny >= maxY) { ny = maxY; bounceY = true; }
      try { petWin.setPosition(nx, ny); } catch {}
      desktopPos = { x: nx, y: ny };
      baseDesktopPos = { x: nx, y: ny };
      if (bounceX || bounceY) {
        sendToWindow(petWin, 'hakimi-loop-pet:internal:wall-bounce', { bounceX, bounceY });
        triggerEasterEgg('long_stroll');
      }
    });

    ipcMain.on('hakimi-loop-pet:internal:float-offset', (event, offsetY) => {
      if (!isFromTrustedPetWindow(event) || !petWin || petWin.isDestroyed() || dragTimer) return;
      const nextY = Math.max(-48, Math.min(48, Math.round(Number(offsetY) || 0)));
      if (nextY === floatOffsetY) return;
      floatOffsetY = nextY;
      if (baseDesktopPos) {
        try { petWin.setPosition(baseDesktopPos.x, baseDesktopPos.y - floatOffsetY); } catch {}
      }
    });

    ipcMain.on('hakimi-loop-pet:internal:dock-corner', (event) => {
      if (!isFromTrustedPetWindow(event)) return;
      void dispatchAction('dock');
    });

    ipcMain.on('hakimi-loop-pet:internal:open-panel', (event, tab) => {
      if (!isFromTrustedPetWindow(event)) return;
      void openQuickPanel(String(tab || ''));
    });

    ipcMain.on('hakimi-loop-pet:internal:close-panel', (event) => {
      if (!isFromTrustedPetWindow(event)) return;
      closeQuickPanel();
    });

    ipcMain.on('hakimi-loop-pet:internal:set-size', (event, sz) => {
      if (!isFromTrustedPetWindow(event)) return;
      void dispatchAction('setSize', sz);
    });

    ipcMain.on('hakimi-loop-pet:internal:focus-host', (event) => {
      if (!isFromTrustedPetWindow(event)) return;
      try { onFocusHost(); } catch {}
    });

    ipcMain.on('hakimi-loop-pet:internal:context-menu', (event) => {
      if (!isFromTrustedPetWindow(event) || !Menu || !petWin || petWin.isDestroyed()) return;
      const st = stateStore.getState();
      const tpl = [
        { label: '🐾 打开 6 标签随身快捷面板', click: () => void openQuickPanel('care') },
        { label: '🏆 查看 59 彩蛋图鉴', click: () => void openQuickPanel('eggs') },
        { type: 'separator' },
        { label: '🖐 摸头安慰', click: () => void dispatchAction('pat') },
        {
          label: '🍬 投喂星光零食',
          submenu: [
            { label: '✨ 星光 Token', click: () => void dispatchAction('feed', 'token') },
            { label: '🍵 抹茶小鱼干', click: () => void dispatchAction('feed', 'matcha') },
            { label: '⚡ 星云特浓 (加速)', click: () => void dispatchAction('feed', 'espresso') },
            { label: '☁️ 反重力软糖 (漂浮)', click: () => void dispatchAction('feed', 'marshmallow') },
          ],
        },
        { label: '🪄 逗猫星光棒', click: () => void dispatchAction('wand') },
        { label: '🐾 去桌边散步', click: () => void dispatchAction('stroll') },
        { label: '🔮 抽今日代码星象签', click: () => void dispatchAction('fortune') },
        { label: '🎭 随机 AI 娘客串', click: () => void dispatchAction('randomAi') },
        { type: 'separator' },
        {
          label: '📐 桌宠尺寸',
          submenu: VALID_SIZES.map((sz) => ({
            label: sz === 200 ? '小巧 (200px)' : sz === 240 ? '标准 (240px)' : '大号 (280px)',
            type: 'radio',
            checked: st.sizePx === sz,
            click: () => void dispatchAction('setSize', sz),
          })),
        },
        {
          label: '🔊 交互音效',
          type: 'checkbox',
          checked: st.soundEnabled !== false,
          click: () => void dispatchAction('setPrefs', { soundEnabled: !(st.soundEnabled !== false) }),
        },
        { label: '📌 贴回角落停机坪', click: () => void dispatchAction('dock') },
        { label: '🙈 隐藏哈基米桌宠', click: () => void setEnabled(false) },
      ];
      try { Menu.buildFromTemplate(tpl).popup({ window: petWin }); } catch {}
    });
  }

  function unregisterIpc() {
    if (!ipcRegistered) return;
    const { ipcMain } = resolveElectron();
    ipcRegistered = false;
    if (!ipcMain) return;
    for (const h of [
      'hakimi-loop-pet:internal:bootstrap',
      'hakimi-loop-pet:internal:sheet-bytes',
      'hakimi-loop-pet:internal:sound-bytes',
      'hakimi-loop-pet:internal:state-patch',
      'hakimi-loop-pet:internal:dispatch-action',
      'hakimi-loop-pet:internal:host-shortcut',
    ]) {
      try { ipcMain.removeHandler(h); } catch {}
    }
    for (const ch of [
      'hakimi-loop-pet:internal:ignore-mouse',
      'hakimi-loop-pet:internal:drag-start',
      'hakimi-loop-pet:internal:drag-end',
      'hakimi-loop-pet:internal:stroll-step',
      'hakimi-loop-pet:internal:float-offset',
      'hakimi-loop-pet:internal:dock-corner',
      'hakimi-loop-pet:internal:open-panel',
      'hakimi-loop-pet:internal:close-panel',
      'hakimi-loop-pet:internal:set-size',
      'hakimi-loop-pet:internal:focus-host',
      'hakimi-loop-pet:internal:context-menu',
    ]) {
      try { ipcMain.removeAllListeners(ch); } catch {}
    }
  }

  async function startInternal() {
    if (!enabled) return getState();
    lastError = null;
    registerIpcOnce();
    if (!petWin || petWin.isDestroyed()) {
      petWin = createPetBrowserWindow();
    }
    if (petWin && !petWin.isDestroyed()) {
      stateStore.updateState({ visible: true });
      if (process.platform === 'linux') petWin.show();
      else petWin.showInactive();
      sendToWindow(petWin, 'hakimi-loop-pet:internal:window-paused', false);
    }
    saveServiceConfig();
    notifyStateNow();
    return getState();
  }

  async function start() {
    if (!enabled) return getState();
    if (startPromise) return startPromise;
    startPromise = startInternal().finally(() => { startPromise = null; });
    return startPromise;
  }

  async function stopRuntime() {
    clearTimeout(stateNotifyTimer);
    stateNotifyTimer = null;
    stopDragLoop(false);
    closeQuickPanel();
    if (petWin && !petWin.isDestroyed()) {
      try { petWin.close(); } catch {}
    }
    petWin = null;
    try { saveServiceConfig(); } catch {}
  }

  async function stop() {
    await stopRuntime();
    unregisterIpc();
    notifyStateNow();
  }

  async function setEnabled(nextEnabled) {
    const val = Boolean(nextEnabled);
    if (val === enabled && (!val || (petWin && !petWin.isDestroyed()))) {
      return getState();
    }
    enabled = val;
    if (enabled) {
      await start();
    } else {
      await stopRuntime();
      saveServiceConfig();
      notifyStateNow();
    }
    return getState();
  }

  function setLowGpuIdle(on) {
    lowGpuIdle = Boolean(on);
    sendToWindow(petWin, 'hakimi-loop-pet:internal:low-gpu-idle', lowGpuIdle);
    saveServiceConfig();
    notifyStateThrottled();
  }

  function setHostState(rawState) {
    const mapped = WORK_STATE_ALIASES[String(rawState || '').trim().toLowerCase()] || 'idle';
    if (mapped === currentWorkState) return true;
    currentWorkState = mapped;
    sendToWindow(petWin, 'hakimi-loop-pet:internal:work-state', mapped);
    notifyStateThrottled();
    return true;
  }

  function feedAntigravityTelemetry(ev) {
    if (!ev || typeof ev !== 'object') return;
    if (ev.hadError === true) setHostState('error');
    else if (ev.busy === true) setHostState(ev.toolName ? 'tool' : 'think');
    else if (ev.busy === false) setHostState('result');
    else setHostState('idle');
  }

  function pushQuotaSnapshot(quota) {
    if (quota && typeof quota === 'object') {
      broadcastToRenderers('hakimi-loop-pet:internal:quota', quota);
    }
  }

  function setQuotaSummaryGetter(fn) {
    if (typeof fn === 'function') getQuotaSummary = fn;
  }

  async function openPetWindow() {
    if (!enabled) await setEnabled(true);
    else if (!petWin || petWin.isDestroyed()) await start();
    if (petWin && !petWin.isDestroyed()) {
      if (petWin.isMinimized()) petWin.restore();
      petWin.showInactive?.();
    }
    notifyStateNow();
    return getState();
  }

  function getState() {
    const st = stateStore.getState();
    const isRunning = Boolean(petWin && !petWin.isDestroyed());
    const isVisible = Boolean(isRunning && petWin.isVisible?.());
    return {
      enabled,
      running: isRunning,
      visible: isVisible,
      quickPanelOpen: Boolean(panelWin && !panelWin.isDestroyed()),
      lowGpuIdle,
      workState: currentWorkState,
      desktopPos,
      hasSpriteAssets: hasSpriteAssets(),
      lastError,
      petState: st,
    };
  }

  return {
    dataDir,
    stateStore,
    start,
    stop,
    dispose: stop,
    isEnabled: () => enabled,
    setEnabled,
    setLowGpuIdle,
    openPetWindow,
    openQuickPanel,
    closeQuickPanel,
    dispatchAction,
    triggerAction: dispatchAction,
    triggerEasterEgg,
    setHostState,
    feedAntigravityTelemetry,
    pushQuotaSnapshot,
    setQuotaSummaryGetter,
    getState,
  };
}

module.exports = {
  VALID_SIZES,
  createHakimiLoopPetService,
};
