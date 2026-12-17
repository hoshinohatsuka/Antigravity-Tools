const { BrowserWindow, dialog, globalShortcut, ipcMain, screen, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createBridgeServer, DEFAULT_PORT } = require('./bridge-server.cjs');

const FORWARD_MOVES = process.platform === 'darwin';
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
  let lowGpuIdle = options.lowGpuIdle === true;
  const onStateChange = options.onStateChange || (() => {});
  const onQuitRequested = options.onQuitRequested || (() => {});
  const headlessOverlay = Boolean(options.headlessOverlay);
  const onOverlayEvent = typeof options.onOverlayEvent === 'function' ? options.onOverlayEvent : null;
  const shellExeResolver = typeof options.resolveShellExe === 'function' ? options.resolveShellExe : resolveShellExe;

  const notifyOverlay = (kind, payload) => {
    if (!headlessOverlay || !onOverlayEvent) return;
    try { onOverlayEvent(kind, payload); } catch {}
  };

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
  let overlayWakeUntil = 0;
  let overlayFpsTimer = null;
  let appliedOverlayFps = 0;
  let clientRequestedFps = 0;
  let lastMouseWakeAt = 0;

  function pushRendererWake(ms = 3200) {
    if (!mainWin || mainWin.isDestroyed()) return;
    try { mainWin.webContents.executeJavaScript(`window.__hachimiWakeLoop?.(${Math.round(Number(ms) || 3200)})`).catch(() => {}); } catch {}
  }

  function syncOverlayFrameRate(wakeMs = 0) {
    const now = Date.now();
    if (wakeMs > 0) overlayWakeUntil = Math.max(overlayWakeUntil, now + wakeMs);
    clearTimeout(overlayFpsTimer);
    overlayFpsTimer = null;
    if (!mainWin || mainWin.isDestroyed() || typeof mainWin.webContents?.setFrameRate !== 'function') return;
    if (!lowGpuIdle) {
      if (appliedOverlayFps !== 60) {
        appliedOverlayFps = 60;
        try { mainWin.webContents.setFrameRate(60); } catch {}
      }
      return;
    }
    const interactiveActive = Boolean(!clickThroughLocked && wantedCapture && now < leaseExpiresAt);
    const awake = interactiveActive || now < overlayWakeUntil;
    const targetFps = awake ? 48 : (clientRequestedFps > 0 ? Math.max(12, Math.min(60, clientRequestedFps)) : 15);
    if (appliedOverlayFps !== targetFps) {
      appliedOverlayFps = targetFps;
      try { mainWin.webContents.setFrameRate(targetFps); } catch {}
    }
    if (now < overlayWakeUntil) {
      overlayFpsTimer = setTimeout(() => syncOverlayFrameRate(0), Math.max(120, overlayWakeUntil - now + 40));
      overlayFpsTimer.unref?.();
    }
  }

  function notify() {
    const st = getState();
    try {
      onStateChange(st);
    } catch {}
    notifyOverlay('state', st);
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
    if (process.platform === 'linux') {
      const compactW = Math.max(300, Math.min(460, Math.round(wa.width * 0.36)));
      const compactH = Math.max(240, Math.min(360, Math.round(wa.height * 0.42)));
      return {
        x: Math.round(wa.x + wa.width - compactW - 16),
        y: Math.round(wa.y + wa.height - compactH - 16),
        width: compactW,
        height: compactH,
      };
    }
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
    syncOverlayFrameRate(3500);
    pushRendererWake(3500);
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send('petHost:command', payload);
    }
    try { bridge?.sendPetCommand?.(payload); } catch {}
    notifyOverlay('command', payload);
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
      syncOverlayFrameRate(4500);
      pushRendererWake(4500);
      bridge?.notifyPet?.(payload);
      notifyOverlay('notify', payload);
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
    if (headlessOverlay || !enabled || (mainWin && !mainWin.isDestroyed())) return;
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
      movable: process.platform === 'linux',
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

    if (process.platform !== 'linux') {
      mainWin.setAlwaysOnTop(true, 'screen-saver');
      mainWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    } else {
      mainWin.setAlwaysOnTop(true);
    }
    appliedIgnore = null;
    applyMouseState();

    const pacerScript = `(()=>{
      if(window.__hachimiGpuPacerV1)return;
      window.__hachimiGpuPacerV1=true;
      const origRaf=window.requestAnimationFrame.bind(window);
      const origCancel=window.cancelAnimationFrame.bind(window);
      let enabled=${lowGpuIdle ? 'true' : 'false'};
      let activeUntil=performance.now()+2200;
      const timers=new Map();
      let seq=900000;
      const syncCss=()=>{
        if(!document.head)return;
        let el=document.getElementById('__hachimi-low-gpu-css');
        if(enabled){
          if(!el){el=document.createElement('style');el.id='__hachimi-low-gpu-css';document.head.appendChild(el);}
          el.textContent='.dot-thinking,.dot-working,.dot-cmd,.dot-warn,.sub-status-dot{animation-timing-function:steps(3,end)!important}.status-pill,.telemetry-chip,.thinking-strip,.dynamic-thinking-island,.subagent-hud-pill,.mini-command-bar{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';
        }else if(el){el.remove();}
      };
      const flush=()=>{
        if(!timers.size)return;
        const list=[...timers.values()];timers.clear();
        for(const ent of list){window.clearTimeout(ent.tid);origRaf(ent.cb);}
      };
      const wake=(ms=2600)=>{const t=performance.now()+ms;if(t>activeUntil)activeUntil=t;flush();};
      window.addEventListener('pointerdown',()=>wake(4000),true);
      window.addEventListener('pointermove',(ev)=>{if(ev.buttons&1)wake(2500);},true);
      window.addEventListener('keydown',()=>wake(3000),true);
      const OrigWS=window.WebSocket;
      if(typeof OrigWS==='function'){
        const PatchedWS=function(...args){
          const ws=new OrigWS(...args);
          ws.addEventListener('message',()=>wake(2400));
          return ws;
        };
        PatchedWS.prototype=OrigWS.prototype;
        Object.assign(PatchedWS,OrigWS);
        window.WebSocket=PatchedWS;
      }
      window.requestAnimationFrame=function(cb){
        const now=performance.now();
        const hasOpenOverlay=Boolean(document.querySelector('.speech-cloud,.dynamic-speech-cloud,.dynamic-thinking-island,.stats-panel,.hud-settings-panel,.approval-popover'));
        if(!enabled||now<activeUntil||hasOpenOverlay){return origRaf(cb);}
        const id=++seq;
        const tid=window.setTimeout(()=>{timers.delete(id);origRaf(cb);},66);
        timers.set(id,{tid,cb});
        return id;
      };
      window.cancelAnimationFrame=function(id){
        const ent=timers.get(id);
        if(ent!==undefined){timers.delete(id);window.clearTimeout(ent.tid);return;}
        return origCancel(id);
      };
      window.__hachimiWakeLoop=wake;
      window.__hachimiSetLowGpuIdle=(next)=>{enabled=Boolean(next);syncCss();if(!enabled)flush();};
      syncCss();
    })()`;
    mainWin.webContents.once('dom-ready', () => {
      if (!mainWin || mainWin.isDestroyed()) return;
      mainWin.webContents.executeJavaScript(pacerScript).catch(() => {});
    });
    mainWin.loadURL(`http://127.0.0.1:${port}/`);
    mainWin.webContents.once('did-finish-load', () => {
      if (!mainWin || mainWin.isDestroyed()) return;
      appliedOverlayFps = 0;
      syncOverlayFrameRate(2200);
      try {
        mainWin.webContents.insertCSS('.status-pill,.telemetry-chip,.speech-cloud,.dynamic-speech-cloud,.thinking-strip{contain:layout style}').catch(() => {});
        mainWin.webContents.executeJavaScript(pacerScript).catch(() => {});
      } catch {}
      mainWin.show();
      if (process.platform !== 'linux') {
        mainWin.showInactive();
        mainWin.setAlwaysOnTop(true, 'screen-saver');
      } else {
        mainWin.setAlwaysOnTop(true);
      }
      appliedIgnore = null;
      applyMouseState();
    });
    mainWin.webContents.on('console-message', (_ev, level, message, line, sourceId) => {
      bridge?.pushRendererLog?.({ level, message, line, sourceId, ts: Date.now() });
    });

    let lastX = -99999;
    let lastY = -99999;
    let lastLocked = null;
    let lastSentAt = 0;
    let lastTopmostAt = 0;
    clearInterval(cursorTimer);
    cursorTimer = process.platform === 'linux'
      ? null
      : setInterval(() => {
      if (!mainWin || mainWin.isDestroyed()) return;
      const now = Date.now();
      applyMouseState();
      if (now - lastTopmostAt > 30000) {
        lastTopmostAt = now;
        mainWin.setAlwaysOnTop(true, 'screen-saver');
      }
      const pt = screen.getCursorScreenPoint();
      const wb = overlayBounds || getOverlayBounds();
      const rx = pt.x - wb.x;
      const ry = pt.y - wb.y;
      if (rx !== lastX || ry !== lastY || clickThroughLocked !== lastLocked || now - lastSentAt > 400) {
        lastX = rx;
        lastY = ry;
        lastLocked = clickThroughLocked;
        lastSentAt = now;
        mainWin.webContents.send('petHost:cursor', {
          x: rx,
          y: ry,
          insideWindow: rx >= 0 && ry >= 0 && rx <= wb.width && ry <= wb.height,
          locked: clickThroughLocked,
        });
      }
    }, 45);
    cursorTimer?.unref?.();

    mainWin.on('closed', () => {
      clearInterval(cursorTimer);
      cursorTimer = null;
      mainWin = null;
    });
  }

  function destroyOverlayWindow() {
    clearInterval(cursorTimer);
    cursorTimer = null;
    clearTimeout(overlayFpsTimer);
    overlayFpsTimer = null;
    appliedOverlayFps = 0;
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
    if (lowGpuIdle) shellArgs.push('--low-gpu-idle');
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
    if (!enabled || headlessOverlay) return;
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
      rejectOnPortInUse: true,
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
      const nextCap = !!capture;
      const now = Date.now();
      const woke = nextCap && (!wantedCapture || now - lastMouseWakeAt > 600);
      wantedCapture = nextCap;
      leaseExpiresAt = wantedCapture ? now + 1600 : 0;
      applyMouseState();
      syncOverlayFrameRate(wantedCapture ? 2500 : 0);
      if (woke) {
        lastMouseWakeAt = now;
        pushRendererWake(3200);
      }
    });
    ipcMain.on('petHost:frameRate', (_ev, fps) => {
      const n = Math.round(Number(fps) || 0);
      clientRequestedFps = n > 0 ? Math.max(2, Math.min(60, n)) : 0;
      syncOverlayFrameRate(0);
    });
    ipcMain.on('petHost:focusWindow', () => {
      if (!mainWin || mainWin.isDestroyed()) return;
      wantedCapture = true;
      leaseExpiresAt = Date.now() + 5000;
      appliedIgnore = null;
      applyMouseState();
      syncOverlayFrameRate(5000);
      pushRendererWake(5000);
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

  function setLowGpuIdle(next) {
    const val = Boolean(next);
    if (lowGpuIdle === val) return getState();
    lowGpuIdle = val;
    appliedOverlayFps = 0;
    syncOverlayFrameRate(val ? 0 : 1200);
    if (mainWin && !mainWin.isDestroyed()) {
      try { mainWin.webContents.executeJavaScript(`window.__hachimiSetLowGpuIdle?.(${val ? 'true' : 'false'})`).catch(() => {}); } catch {}
    } else if (shellChild && !shellChild.killed && enabled && started) {
      unmountOverlay();
      mountOverlay();
    }
    notify();
    return getState();
  }

  return {
    start,
    stop,
    setEnabled,
    setShellMode,
    setLowGpuIdle,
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
