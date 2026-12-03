const { BrowserWindow, dialog, globalShortcut, ipcMain, screen, shell } = require('electron');
const http = require('node:http');
const path = require('node:path');
const { createBridgeServer, DEFAULT_PORT } = require('./bridge-server.cjs');

const FORWARD_MOVES = process.platform !== 'win32';

function stopExistingBridge(port, timeoutMs = 800) {
  return new Promise((resolve) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path: '/api/quit', method: 'POST', headers: { 'Content-Length': 0 } },
      (res) => { res.resume(); resolve(true); }
    );
    req.setTimeout(timeoutMs, () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
    req.end();
  });
}

function createHachimiPetService(options = {}) {
  const port = Number(options.port || DEFAULT_PORT);
  const onStateChange = options.onStateChange || (() => {});
  const onQuitRequested = options.onQuitRequested || (() => {});

  let enabled = options.enabled !== false;
  let started = false;
  let mainWin = null;
  let bridge = null;
  let cursorTimer = null;
  let clickThroughLocked = false;
  let wantedCapture = false;
  let leaseExpiresAt = 0;
  let appliedIgnore = null;
  let overlayBounds = null;

  function notify() {
    try {
      onStateChange(getState());
    } catch {}
  }

  function applyMouseState() {
    if (!mainWin || mainWin.isDestroyed()) return;
    const now = Date.now();
    const shouldCapture = !clickThroughLocked && wantedCapture && now < leaseExpiresAt && mainWin.isVisible();
    const shouldIgnore = !shouldCapture;
    if (appliedIgnore === shouldIgnore) return;
    appliedIgnore = shouldIgnore;
    if (shouldIgnore) {
      mainWin.setIgnoreMouseEvents(true, FORWARD_MOVES ? { forward: true } : undefined);
    } else {
      mainWin.setIgnoreMouseEvents(false);
    }
  }

  function getOverlayBounds() {
    const disp = screen.getPrimaryDisplay();
    const wa = disp.workArea;
    const b = disp.bounds;
    let { x, y, width, height } = wa;
    if (x === b.x && y === b.y && width === b.width && height === b.height) {
      height = Math.max(200, height - 2);
    }
    return { x, y, width, height };
  }

  function updateBounds() {
    if (!mainWin || mainWin.isDestroyed()) return;
    overlayBounds = getOverlayBounds();
    mainWin.setBounds(overlayBounds);
  }

  function sendCommand(cmd) {
    if (!mainWin || mainWin.isDestroyed()) return;
    mainWin.webContents.send('petHost:command', typeof cmd === 'string' ? { type: cmd } : cmd);
  }

  function createOverlayWindow() {
    if (!enabled || (mainWin && !mainWin.isDestroyed())) return;
    overlayBounds = getOverlayBounds();
    mainWin = new BrowserWindow({
      x: overlayBounds.x,
      y: overlayBounds.y,
      width: overlayBounds.width,
      height: overlayBounds.height,
      transparent: true,
      frame: false,
      hasShadow: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });

    mainWin.setAlwaysOnTop(true, 'screen-saver');
    mainWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    appliedIgnore = null;
    applyMouseState();

    mainWin.loadURL(`http://127.0.0.1:${port}/`);
    mainWin.webContents.once('did-finish-load', () => {
      if (!mainWin || mainWin.isDestroyed()) return;
      mainWin.show();
      mainWin.showInactive();
      mainWin.setAlwaysOnTop(true, 'screen-saver');
      appliedIgnore = null;
      applyMouseState();
    });
    mainWin.webContents.on('console-message', (_ev, level, message, line, sourceId) => {
      bridge?.pushRendererLog?.({ level, message, line, sourceId, ts: Date.now() });
    });

    let lastX = -99999;
    let lastY = -99999;
    let lastSentAt = 0;
    let lastTopmostAt = 0;
    clearInterval(cursorTimer);
    cursorTimer = setInterval(() => {
      if (!mainWin || mainWin.isDestroyed()) return;
      const now = Date.now();
      applyMouseState();
      if (now - lastTopmostAt > 6000) {
        lastTopmostAt = now;
        mainWin.setAlwaysOnTop(true, 'screen-saver');
      }
      const pt = screen.getCursorScreenPoint();
      const wb = overlayBounds || getOverlayBounds();
      const rx = pt.x - wb.x;
      const ry = pt.y - wb.y;
      if (rx !== lastX || ry !== lastY || now - lastSentAt > 400) {
        lastX = rx;
        lastY = ry;
        lastSentAt = now;
        mainWin.webContents.send('petHost:cursor', {
          x: rx,
          y: ry,
          insideWindow: rx >= 0 && ry >= 0 && rx <= wb.width && ry <= wb.height,
          locked: clickThroughLocked,
        });
      }
    }, 33);

    mainWin.on('closed', () => {
      clearInterval(cursorTimer);
      cursorTimer = null;
      mainWin = null;
    });
  }

  function destroyOverlayWindow() {
    clearInterval(cursorTimer);
    cursorTimer = null;
    if (mainWin && !mainWin.isDestroyed()) {
      const w = mainWin;
      mainWin = null;
      w.destroy();
    }
  }

  async function start() {
    if (started) return;
    started = true;

    bridge = createBridgeServer({
      port,
      onShowPanel: () => {},
      onQuit: () => {
        setEnabled(false);
        onQuitRequested();
      },
      onGetMouseState: () => ({
        clickThroughLocked,
        wantedCapture,
        ignoringMouseEvents: appliedIgnore,
        leaseRemainingMs: Math.max(0, leaseExpiresAt - Date.now()),
      }),
      onCheckPixels: async (box) => {
        if (!mainWin || mainWin.isDestroyed()) return null;
        const rx = Math.max(0, Math.floor(box.x));
        const ry = Math.max(0, Math.floor(box.y));
        const rw = Math.max(16, Math.min(320, Math.ceil(box.w)));
        const rh = Math.max(16, Math.min(320, Math.ceil(box.h)));
        const img = await Promise.race([
          mainWin.webContents.capturePage({ x: rx, y: ry, width: rw, height: rh }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('capturePage timeout')), 900)),
        ]);
        const bmp = img.toBitmap();
        let visiblePixels = 0;
        for (let i = 3; i < bmp.length; i += 4) if (bmp[i] > 16) visiblePixels++;
        return { rect: { x: rx, y: ry, w: rw, h: rh }, totalPixels: bmp.length / 4, visiblePixels };
      },
    });
    try {
      await bridge.start();
    } catch (err) {
      if (err && err.code === 'EADDRINUSE') {
        await stopExistingBridge(port);
        await new Promise((r) => setTimeout(r, 450));
        try {
          await bridge.start();
        } catch (err2) {
          console.warn('[HachimiPetService] Bridge retry notice:', err2?.message || err2);
        }
      } else {
        console.warn('[HachimiPetService] Bridge start notice:', err?.message || err);
      }
    }

    ipcMain.on('petHost:mouseCapture', (_ev, capture) => {
      wantedCapture = !!capture;
      leaseExpiresAt = wantedCapture ? Date.now() + 1600 : 0;
      applyMouseState();
    });
    ipcMain.on('petHost:focusWindow', () => {
      if (!mainWin || mainWin.isDestroyed()) return;
      wantedCapture = true;
      leaseExpiresAt = Date.now() + 5000;
      appliedIgnore = null;
      applyMouseState();
      mainWin.focus();
    });
    ipcMain.on('petHost:blurWindow', () => {
      if (!mainWin || mainWin.isDestroyed()) return;
      wantedCapture = false;
      leaseExpiresAt = 0;
      appliedIgnore = null;
      applyMouseState();
      mainWin.blur();
    });
    ipcMain.on('petHost:openExternal', (_ev, url) => {
      if (typeof url === 'string' && /^https?:\/\/|^file:\/\//i.test(url)) shell.openExternal(url);
    });
    ipcMain.on('petHost:quit', () => {
      setEnabled(false);
    });
    ipcMain.handle('petHost:pickDirectory', async () => {
      wantedCapture = true;
      leaseExpiresAt = Date.now() + 60000;
      appliedIgnore = null;
      applyMouseState();
      const res = await dialog.showOpenDialog(mainWin || undefined, {
        title: '选择项目文件夹 (Project Workspace)',
        properties: ['openDirectory'],
      });
      return res.canceled || !res.filePaths?.[0] ? null : res.filePaths[0];
    });

    screen.on('display-metrics-changed', updateBounds);
    screen.on('display-added', updateBounds);
    screen.on('display-removed', updateBounds);

    try {
      globalShortcut.register('Alt+Shift+W', () => {
        setClickThroughLocked(!clickThroughLocked);
      });
    } catch {}

    if (enabled) createOverlayWindow();
    notify();
  }

  function setEnabled(next) {
    const val = Boolean(next);
    if (enabled === val) return getState();
    enabled = val;
    if (enabled) createOverlayWindow();
    else destroyOverlayWindow();
    notify();
    return getState();
  }

  function setClickThroughLocked(locked) {
    clickThroughLocked = Boolean(locked);
    wantedCapture = false;
    leaseExpiresAt = 0;
    appliedIgnore = null;
    applyMouseState();
    notify();
    return getState();
  }

  function updateSettings(patch) {
    if (bridge?.updateSettings) {
      bridge.updateSettings(patch);
    }
    notify();
    return getState();
  }

  function getState() {
    return {
      enabled,
      port,
      clickThroughLocked,
      settings: bridge?.getSettings?.() || {
        scheme: 'astral',
        outfit: 'maid',
        roam: 'free',
        scale: 0.95,
        opacity: 1,
        soundOn: true,
      },
    };
  }

  function stop() {
    screen.removeListener('display-metrics-changed', updateBounds);
    screen.removeListener('display-added', updateBounds);
    screen.removeListener('display-removed', updateBounds);
    destroyOverlayWindow();
    try { bridge?.close?.(); } catch {}
    bridge = null;
  }

  return {
    start,
    stop,
    setEnabled,
    isEnabled: () => enabled,
    getState,
    updateSettings,
    sendCommand,
    setClickThroughLocked,
    spawnTestSubagent: () => bridge?.spawnTestSubagent?.(),
    clearSubagents: () => bridge?.clearSubagents?.(),
  };
}

module.exports = { createHachimiPetService };
