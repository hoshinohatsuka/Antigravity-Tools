'use strict';

/**
 * @file Electron main-process service for Antigravity-Hakimi3D-Pet (4th independent desktop pet).
 * Mirrors `Antigravity-Physics-Pet/electron/pet-service.cjs` patterns cleanly:
 * - Concurrency-safe `startPromise` mutex preventing duplicate BrowserWindows or bridges.
 * - Strict sender verification (`event.sender === win.webContents`) on every internal IPC channel.
 * - Window positioning via `win.setPosition(x, y)` (avoiding `setBounds` DPI drift).
 * - Multi-monitor workArea clamping, persistent config under `dataDir/config.json`, & clean `dispose()`.
 */

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { PetRuntimeCoordinator, PET_SIZES } = require('../src/pet-runtime.cjs');
const { createHostSyncMessage } = require('../src/protocol.cjs');
const { HostHttpBridge } = require('../src/host-bridge.cjs');

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return raw && typeof raw === 'object' ? raw : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(filePath, payload) {
  try {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  } catch {}
}

function createHakimi3DPetService(options = {}) {
  const dataDir = options.dataDir || path.join(process.cwd(), 'hakimi3d-pet-data');
  const configPath = path.join(dataDir, 'config.json');
  const assetsDir = options.assetsDir || path.resolve(__dirname, '../assets');
  const rendererHtmlPath = options.rendererHtmlPath || path.resolve(__dirname, '../renderer/pet.html');
  const preloadPath = options.preloadPath || path.resolve(__dirname, './preload-pet.cjs');

  let persisted = readJson(configPath, {});
  let enabled = options.enabled !== undefined ? Boolean(options.enabled) : Boolean(persisted.enabled);
  let lowGpuIdle = Boolean(options.lowGpuIdle);
  let petSize = PET_SIZES.includes(Number(persisted.petSize)) ? Number(persisted.petSize) : 100;
  let soundEnabled = persisted.soundEnabled !== undefined ? Boolean(persisted.soundEnabled) : true;
  let startHttpBridge = Boolean(options.startHttpBridge);

  const onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : () => {};
  const onFocusHost = typeof options.onFocusHost === 'function' ? options.onFocusHost : () => ({ ok: false });
  const onHostCommand = typeof options.onHostCommand === 'function' ? options.onHostCommand : () => {};
  const getQuotaSummary = typeof options.getQuotaSummary === 'function' ? options.getQuotaSummary : null;

  let electronApi = {
    BrowserWindow: options.BrowserWindow || null,
    screen: options.screen || null,
    ipcMain: options.ipcMain || null,
    Menu: options.Menu || null,
  };

  let coordinator = null;
  let httpBridge = null;
  let startPromise = null;
  let ipcRegistered = false;
  let lastError = null;
  let stateNotifyTimer = null;
  let hostSeq = 0;

  function resolveElectron() {
    if (!electronApi.BrowserWindow || !electronApi.screen || !electronApi.ipcMain || !electronApi.Menu) {
      try {
        const el = require('electron');
        electronApi = {
          BrowserWindow: electronApi.BrowserWindow || el.BrowserWindow,
          screen: electronApi.screen || el.screen,
          ipcMain: electronApi.ipcMain || el.ipcMain,
          Menu: electronApi.Menu || el.Menu,
        };
      } catch {}
    }
    return electronApi;
  }

  function saveConfig() {
    const snap = coordinator ? coordinator.getSnapshot() : null;
    persisted = {
      enabled,
      petSize,
      soundEnabled,
      desktopPos: snap && snap.phase === 'desktop' ? snap.windowPos : (persisted.desktopPos || null),
    };
    writeJson(configPath, persisted);
  }

  function notifyStateNow() {
    clearTimeout(stateNotifyTimer);
    stateNotifyTimer = null;
    try { onStateChange(); } catch {}
  }

  function notifyStateThrottled(delayMs = 250) {
    if (stateNotifyTimer) return;
    stateNotifyTimer = setTimeout(() => {
      stateNotifyTimer = null;
      try { onStateChange(); } catch {}
    }, delayMs);
    stateNotifyTimer.unref?.();
  }

  function getPetWin() {
    return coordinator ? coordinator.getPetWindow() : null;
  }

  function isFromPetWindow(event) {
    const win = getPetWin();
    if (!win || win.isDestroyed()) return false;
    return Boolean(event && event.sender === win.webContents);
  }

  function sendToPet(channel, payload) {
    const win = getPetWin();
    if (!win || win.isDestroyed()) return;
    try { win.webContents.send(channel, payload); } catch {}
  }

  function resolvePrimaryWorkArea() {
    const { screen } = resolveElectron();
    if (screen && typeof screen.getPrimaryDisplay === 'function') {
      const disp = screen.getPrimaryDisplay();
      if (disp && disp.workArea) return disp.workArea;
    }
    return { x: 0, y: 0, width: 1920, height: 1040 };
  }

  function resolveWorkAreaAtPoint(pt) {
    const { screen } = resolveElectron();
    if (screen && typeof screen.getDisplayNearestPoint === 'function' && pt) {
      const disp = screen.getDisplayNearestPoint(pt);
      if (disp && disp.workArea) return disp.workArea;
    }
    return resolvePrimaryWorkArea();
  }

  function computeDefaultDesktopPos(workArea) {
    const wa = workArea || resolvePrimaryWorkArea();
    if (persisted.desktopPos && typeof persisted.desktopPos.x === 'number' && typeof persisted.desktopPos.y === 'number') {
      return persisted.desktopPos;
    }
    return {
      x: Math.round(wa.x + wa.width - 210),
      y: Math.round(wa.y + wa.height - 230),
    };
  }

  function createPetBrowserWindow(winOpts = {}) {
    const { BrowserWindow } = resolveElectron();
    if (!BrowserWindow) return null;

    const win = new BrowserWindow({
      width: winOpts.width || 168,
      height: winOpts.height || 196,
      x: Number.isFinite(winOpts.x) ? winOpts.x : undefined,
      y: Number.isFinite(winOpts.y) ? winOpts.y : undefined,
      transparent: true,
      frame: false,
      resizable: false,
      movable: false,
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
      try { win.webContents.setZoomFactor(petSize / 100); } catch {}
      sendToPet('hakimi3d-pet:internal:low-gpu-idle', lowGpuIdle);
      if (coordinator) sendToPet('hakimi3d-pet:internal:snapshot', coordinator.getSnapshot());
    });

    win.on('blur', () => {
      coordinator?.handlePetBlur();
    });
    win.on('hide', () => {
      coordinator?.setWindowPaused(true);
    });
    win.on('show', () => {
      coordinator?.setWindowPaused(false);
    });
    win.on('closed', () => {
      notifyStateThrottled();
    });

    win.loadFile(rendererHtmlPath).catch((err) => {
      lastError = err ? err.message : 'failed to load pet.html';
    });

    return win;
  }

  function registerIpcOnce() {
    if (ipcRegistered) return;
    const { ipcMain, Menu } = resolveElectron();
    if (!ipcMain) return;
    ipcRegistered = true;

    ipcMain.handle('hakimi3d-pet:internal:glb-bytes', (event) => {
      if (!isFromPetWindow(event) || !coordinator) return null;
      return coordinator.getGlbModelBuffer();
    });

    ipcMain.on('hakimi3d-pet:internal:hover-hit', (event, isOpaque) => {
      if (!isFromPetWindow(event) || !coordinator) return;
      coordinator.handlePetHoverHit(Boolean(isOpaque));
    });

    ipcMain.on('hakimi3d-pet:internal:pointer-down', (event, payload) => {
      if (!isFromPetWindow(event) || !coordinator) return;
      coordinator.handlePetPress(payload?.pointer || null, payload?.gestureId || null);
    });

    ipcMain.on('hakimi3d-pet:internal:pointer-up', (event, payload) => {
      if (!isFromPetWindow(event) || !coordinator) return;
      coordinator.handlePointerRelease(payload?.pointer || null, payload?.gestureId || null);
      saveConfig();
      notifyStateThrottled();
    });

    ipcMain.on('hakimi3d-pet:internal:cancel', (event, reason) => {
      if (!isFromPetWindow(event) || !coordinator) return;
      coordinator.handleCancel(String(reason || 'cancel'));
    });

    ipcMain.on('hakimi3d-pet:internal:focus-host', (event, opts) => {
      if (!isFromPetWindow(event)) return;
      try { onFocusHost(opts || {}); } catch {}
    });

    ipcMain.on('hakimi3d-pet:internal:ready', (event) => {
      if (!isFromPetWindow(event) || !coordinator) return;
      sendToPet('hakimi3d-pet:internal:low-gpu-idle', lowGpuIdle);
      sendToPet('hakimi3d-pet:internal:snapshot', coordinator.getSnapshot());
    });

    ipcMain.on('hakimi3d-pet:internal:context-menu', (event) => {
      if (!isFromPetWindow(event) || !coordinator || !Menu) return;
      const items = coordinator.getContextMenuItems();
      const template = items.map((item) => {
        if (Array.isArray(item.sizes)) {
          return {
            label: item.label,
            submenu: item.sizes.map((pct) => ({
              label: `${pct}%`,
              type: 'radio',
              checked: item.value === pct,
              click: () => {
                setPetSize(pct);
              },
            })),
          };
        }
        return {
          label: item.label,
          type: item.type || 'normal',
          checked: Boolean(item.checked),
          click: () => {
            void coordinator.executeAction(item.id).then(() => {
              saveConfig();
              notifyStateThrottled();
            });
          },
        };
      });
      const menu = Menu.buildFromTemplate(template);
      menu.once('menu-will-close', () => {
        coordinator?.setMenuOpen(false);
      });
      const win = getPetWin();
      if (win && !win.isDestroyed()) menu.popup({ window: win });
    });
  }

  function unregisterIpc() {
    if (!ipcRegistered) return;
    const { ipcMain } = resolveElectron();
    ipcRegistered = false;
    if (!ipcMain) return;
    try { ipcMain.removeHandler('hakimi3d-pet:internal:glb-bytes'); } catch {}
    for (const ch of [
      'hakimi3d-pet:internal:hover-hit',
      'hakimi3d-pet:internal:pointer-down',
      'hakimi3d-pet:internal:pointer-up',
      'hakimi3d-pet:internal:cancel',
      'hakimi3d-pet:internal:focus-host',
      'hakimi3d-pet:internal:ready',
      'hakimi3d-pet:internal:context-menu',
    ]) {
      try { ipcMain.removeAllListeners(ch); } catch {}
    }
  }

  async function startInternal() {
    if (!enabled) return getState();
    lastError = null;
    registerIpcOnce();
    const { screen } = resolveElectron();
    const wa = resolvePrimaryWorkArea();
    const initPos = computeDefaultDesktopPos(wa);

    if (!coordinator) {
      coordinator = new PetRuntimeCoordinator({
        assetsDir,
        workArea: wa,
        initialPhase: 'desktop',
        initialState: 'idle',
        initialPos: initPos,
        petSize,
        soundEnabled,
        getQuotaSummary,
        createPetWindow: createPetBrowserWindow,
        getCursorScreenPoint: () => (screen && typeof screen.getCursorScreenPoint === 'function' ? screen.getCursorScreenPoint() : null),
        getDisplayWorkArea: (pt) => resolveWorkAreaAtPoint(pt),
        emitToHost: (msg) => {
          if (msg && msg.type === 'pet:command') {
            try { onHostCommand(msg); } catch {}
          }
          if (httpBridge) httpBridge.sendPetEvent(msg);
          if (msg && msg.action === 'state-change') notifyStateThrottled();
        },
        emitToPetRenderer: (snap) => {
          sendToPet('hakimi3d-pet:internal:snapshot', snap);
        },
        emitAudioCommand: (payload) => {
          sendToPet('hakimi3d-pet:internal:play-audio', payload);
        },
        emitGazeUpdate: (gaze) => {
          sendToPet('hakimi3d-pet:internal:gaze', gaze);
        },
        onFocusHost,
      });
    }

    if (startHttpBridge && !httpBridge) {
      httpBridge = new HostHttpBridge({
        coordinator,
        bridgeFilePath: options.bridgeFilePath || null,
      });
      await httpBridge.start();
    }

    coordinator.ensurePetWindow();
    const win = coordinator.getPetWindow();
    if (win && !win.isDestroyed()) {
      const snap = coordinator.getSnapshot();
      win.setPosition(snap.windowPos.x, snap.windowPos.y);
      if (process.platform === 'linux') win.show();
      else win.showInactive();
      coordinator.setWindowPaused(false);
    }
    saveConfig();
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
    if (httpBridge) {
      try { await httpBridge.stop(); } catch {}
      httpBridge = null;
    }
    if (coordinator) {
      try { saveConfig(); } catch {}
      coordinator.dispose();
      coordinator = null;
    }
  }

  async function stop() {
    await stopRuntime();
    unregisterIpc();
    notifyStateNow();
  }

  async function setEnabled(nextEnabled) {
    const val = Boolean(nextEnabled);
    if (val === enabled && (!val || (coordinator && getPetWin()))) {
      return getState();
    }
    enabled = val;
    if (enabled) {
      await start();
    } else {
      await stopRuntime();
      saveConfig();
      notifyStateNow();
    }
    return getState();
  }

  function setLowGpuIdle(on) {
    lowGpuIdle = Boolean(on);
    sendToPet('hakimi3d-pet:internal:low-gpu-idle', lowGpuIdle);
    notifyStateThrottled();
  }

  function setPetSize(pct) {
    const num = Number(pct);
    if (!PET_SIZES.includes(num)) return getState();
    petSize = num;
    if (coordinator) coordinator.setPetSize(num);
    saveConfig();
    notifyStateNow();
    return getState();
  }

  function setSoundEnabled(on) {
    soundEnabled = Boolean(on);
    if (coordinator) coordinator.setSoundEnabled(soundEnabled);
    saveConfig();
    notifyStateNow();
    return getState();
  }

  async function triggerAction(actionId) {
    if (!enabled) await setEnabled(true);
    if (!coordinator) return { ok: false, status: 'not-running' };
    const res = await coordinator.executeAction(actionId);
    saveConfig();
    notifyStateNow();
    return res;
  }

  async function openPetWindow() {
    if (!enabled) await setEnabled(true);
    else if (!coordinator || !getPetWin()) await start();
    if (coordinator && coordinator.sm.phase === 'dock') {
      const wa = resolvePrimaryWorkArea();
      const pos = computeDefaultDesktopPos(wa);
      hostSeq += 1;
      coordinator.applyHostMessage(
        createHostSyncMessage({ phase: 'desktop', pointer: { x: pos.x + 84, y: pos.y + 66 }, seq: hostSeq }),
        'hub',
      );
    }
    const win = getPetWin();
    if (win && !win.isDestroyed()) {
      win.showInactive?.();
    }
    notifyStateNow();
    return getState();
  }

  function returnToDock() {
    if (!coordinator) return { ok: false };
    const res = coordinator.requestReturnToDock('hub-recall');
    notifyStateNow();
    return res;
  }

  function setHostState(state) {
    if (!coordinator) return false;
    hostSeq += 1;
    const res = coordinator.applyHostMessage(createHostSyncMessage({ state, seq: hostSeq }), 'host-state');
    return Boolean(res?.accepted);
  }

  function feedAntigravityTelemetry(ev) {
    if (!coordinator || !ev || typeof ev !== 'object') return;
    if (ev.busy === true) {
      setHostState(ev.toolName ? 'type' : 'think');
    } else if (ev.busy === false && ev.hadError === false) {
      setHostState('done');
    } else {
      setHostState('idle');
    }
  }

  async function handleHostDragBridge(payload = {}) {
    if (!payload || typeof payload !== 'object') return { ok: false };
    const action = String(payload.action || '');
    if (!enabled && (action === 'press' || action === 'move')) {
      await setEnabled(true);
    }
    if (!coordinator) return { ok: false, reason: 'disabled' };
    if (payload.dockRect) {
      hostSeq += 1;
      coordinator.applyHostMessage(createHostSyncMessage({ dockRect: payload.dockRect, seq: hostSeq }), 'host-drag');
    }
    if (action === 'press') return coordinator.handleHostPress(payload.pointer || null, payload.gestureId || null);
    if (action === 'move') return coordinator.handlePointerMove(payload.pointer || null, payload.gestureId || null);
    if (action === 'release') {
      const res = coordinator.handlePointerRelease(payload.pointer || null, payload.gestureId || null);
      saveConfig();
      notifyStateNow();
      return res;
    }
    if (action === 'cancel') return coordinator.handleCancel(payload.reason || 'host-drag-cancel');
    if ((action === 'sync' || action === 'sync-state') && payload.state) {
      const STATE_ALIAS_MAP = {
        thinking: 'think',
        think: 'think',
        write: 'type',
        laptop: 'type',
        type: 'type',
        done: 'done',
        sleepy: 'idle',
        idle: 'idle',
      };
      const mapped = STATE_ALIAS_MAP[String(payload.state).trim().toLowerCase()] || 'idle';
      setHostState(mapped);
      return { ok: true, state: mapped };
    }
    return { ok: false, reason: 'unknown-action' };
  }

  function getState() {
    const snap = coordinator ? coordinator.getSnapshot() : null;
    const win = getPetWin();
    return {
      enabled,
      running: Boolean(coordinator && win && !win.isDestroyed()),
      visible: Boolean(win && !win.isDestroyed() && win.isVisible?.()),
      lowGpuIdle,
      petSize,
      soundEnabled,
      phase: snap ? snap.phase : (enabled ? 'desktop' : 'dock'),
      state: snap ? snap.state : 'idle',
      windowPos: snap ? snap.windowPos : persisted.desktopPos || null,
      hasGlbModel: Boolean(snap?.assets?.glbModelAvailable || fs.existsSync(path.join(assetsDir, 'model/Hakimi.glb'))),
      bridgePort: httpBridge?.port || 0,
      lastError,
      quotaHover: snap ? snap.quotaHover : null,
      sizes: PET_SIZES,
    };
  }

  return {
    dataDir,
    start,
    stop,
    dispose: stop,
    isEnabled: () => enabled,
    setEnabled,
    setLowGpuIdle,
    setPetSize,
    setSoundEnabled,
    triggerAction,
    openPetWindow,
    returnToDock,
    setHostState,
    feedAntigravityTelemetry,
    handleHostDragBridge,
    getState,
  };
}

module.exports = {
  createHakimi3DPetService,
  pathToFileURL,
};
