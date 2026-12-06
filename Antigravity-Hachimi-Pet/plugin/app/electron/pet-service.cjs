const { BrowserWindow, dialog, globalShortcut, ipcMain, screen, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createBridgeServer, DEFAULT_PORT } = require('./bridge-server.cjs');

const FORWARD_MOVES = process.platform !== 'win32';
const APP_ROOT = path.resolve(__dirname, '..');

function resolveShellExe() {
  const candidates = [
    path.join(APP_ROOT, 'shell-win32', 'HachimiPetShell.exe'),
    path.join(APP_ROOT, 'shell-win32', 'bin', 'HachimiPetShell.exe'),
    path.resolve(APP_ROOT, '..', '..', 'plugin', 'app', 'shell-win32', 'HachimiPetShell.exe'),
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {}
  }
  return '';
}

function resolveTrayIcon() {
  const candidates = [
    path.join(APP_ROOT, 'dist', 'coopanion', 'whale', 'thumbs', 'astral.png'),
    path.join(APP_ROOT, 'public', 'coopanion', 'whale', 'thumbs', 'astral.png'),
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {}
  }
  return '';
}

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
  const shellExeResolver = typeof options.resolveShellExe === 'function' ? options.resolveShellExe : resolveShellExe;

  let enabled = options.enabled !== false;
  let started = false;
  let mainWin = null;
  let shellChild = null;
  let shellMode = options.shellMode === 'webview2' ? 'webview2' : 'electron';
  let shellFallbackReason = '';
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
    const payload = typeof cmd === 'string' ? { type: cmd } : cmd;
    if (!payload || typeof payload !== 'object') return;
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send('petHost:command', payload);
    }
    try { bridge?.sendPetCommand?.(payload); } catch {}
  }

  function reloadOverlay() {
    if (mainWin && !mainWin.isDestroyed()) {
      try { mainWin.webContents.reloadIgnoringCache(); } catch {}
    } else {
      try { bridge?.sendPetCommand?.({ type: 'reload' }); } catch {}
    }
  }

  function previewNotify(payload = {}) {
    try {
      bridge?.notifyPet?.(payload);
      return true;
    } catch {
      return false;
    }
  }

  function killWebView2Shell() {
    const child = shellChild;
    shellChild = null;
    if (child && !child.killed) {
      try { child.kill(); } catch {}
    }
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

  function spawnWebView2Shell() {
    if (!enabled || shellChild) return true;
    if (process.platform !== 'win32') {
      shellFallbackReason = '非 Windows 平台，已自动回退到 Electron 窗口';
      createOverlayWindow();
      return false;
    }
    const exe = shellExeResolver();
    if (!exe) {
      shellFallbackReason = '未检测到 HachimiPetShell.exe，已自动回退到 Electron 窗口';
      createOverlayWindow();
      return false;
    }
    const shellArgs = [
      `--port=${port}`,
      `--url=http://127.0.0.1:${port}/`,
      `--owner-pid=${process.pid}`,
    ];
    const iconPath = resolveTrayIcon();
    if (iconPath) shellArgs.push(`--icon=${iconPath}`);
    try {
      const child = spawn(exe, shellArgs, {
        cwd: path.dirname(exe),
        stdio: 'ignore',
        windowsHide: false,
      });
      shellChild = child;
      shellFallbackReason = '';
      child.on('error', (err) => {
        if (shellChild === child) shellChild = null;
        shellFallbackReason = `WebView2 壳启动失败(${err?.message || 'error'})，已回退到 Electron 窗口`;
        if (enabled && shellMode === 'webview2' && (!mainWin || mainWin.isDestroyed())) {
          createOverlayWindow();
        }
        notify();
      });
      child.on('exit', () => {
        if (shellChild === child) shellChild = null;
      });
      return true;
    } catch (err) {
      shellChild = null;
      shellFallbackReason = `WebView2 壳启动失败(${err?.message || 'error'})，已回退到 Electron 窗口`;
      createOverlayWindow();
      return false;
    }
  }

  function mountOverlay() {
    if (!enabled) return;
    if (shellMode === 'webview2') {
      destroyOverlayWindow();
      spawnWebView2Shell();
    } else {
      killWebView2Shell();
      shellFallbackReason = '';
      createOverlayWindow();
    }
  }

  function unmountOverlay() {
    killWebView2Shell();
    destroyOverlayWindow();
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

    if (enabled) mountOverlay();
    notify();
  }

  function setEnabled(next) {
    const val = Boolean(next);
    if (enabled === val) return getState();
    enabled = val;
    if (enabled) mountOverlay();
    else unmountOverlay();
    notify();
    return getState();
  }

  function setShellMode(nextMode) {
    const normalized = nextMode === 'webview2' ? 'webview2' : 'electron';
    if (shellMode === normalized) return getState();
    shellMode = normalized;
    shellFallbackReason = '';
    if (enabled && started) {
      unmountOverlay();
      mountOverlay();
    }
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
    const webview2Available = Boolean(process.platform === 'win32' && shellExeResolver());
    const effectiveShellMode = shellMode === 'webview2' && shellChild && !shellChild.killed
      ? 'webview2'
      : 'electron';
    return {
      enabled,
      port,
      clickThroughLocked,
      shellMode,
      effectiveShellMode,
      webview2Available,
      shellFallbackReason,
      settings: bridge?.getSettings?.() || {
        scheme: 'astral',
        outfit: 'maid',
        roam: 'free',
        scale: 0.95,
        hudScale: 1,
        hudGap: 6,
        opacity: 1,
        soundOn: true,
        autoSchemeByModel: false,
        safetyGateEnabled: false,
        interceptRiskyOnly: true,
        interceptAllCommands: false,
      },
    };
  }

  function stop() {
    screen.removeListener('display-metrics-changed', updateBounds);
    screen.removeListener('display-added', updateBounds);
    screen.removeListener('display-removed', updateBounds);
    unmountOverlay();
    try { bridge?.close?.(); } catch {}
    bridge = null;
  }

  return {
    start,
    stop,
    setEnabled,
    setShellMode,
    isEnabled: () => enabled,
    getState,
    updateSettings,
    sendCommand,
    reloadOverlay,
    previewNotify,
    setClickThroughLocked,
    spawnTestSubagent: () => bridge?.spawnTestSubagent?.(),
    clearSubagents: () => bridge?.clearSubagents?.(),
  };
}

module.exports = { createHachimiPetService, resolveShellExe };
