/**
 * Main-process Electron runtime for Antigravity Physics Pet:
 * - Serves `Antigravity-Physics-Pet/dist/` over a hardened loopback HTTP static server with strict CSP.
 * - Manages frameless transparent always-on-top overlay BrowserWindow + optional pop-out debug/assistant windows.
 * - Coordinates `DesktopWatcher` (Windows native C# DPI helper + Linux Electron fallback) with Issue #11 remap.
 * - Hosts hardened `TcpBridgeServer` (`127.0.0.1:47326`), safe iCal/assistant I/O, 4-agent hook patchers,
 *   and zero-invasive `feedAntigravityTelemetry({ hiveSnap, contextSnap })`.
 */

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { readJson, writeJson } = require('../../shared/storage.cjs');
const { DesktopWatcher } = require('./desktop-watcher.cjs');
const { DEFAULT_PORT, TcpBridgeServer, loadOrCreateBridgeToken } = require('./tcp-bridge.cjs');
const hookPatchers = require('./hook-patchers.cjs');
const { fetchIcsSafe, pickIcsFile, readAllowlistedIcs } = require('./assist-io.cjs');
const {
  DEFAULT_SKINS,
  DEFAULT_TUNING,
  PARAM_DEFS,
  DEFAULT_ASSISTANT,
  clampTuningPatch,
} = require('./tuning-meta.cjs');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const STRICT_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

const ALLOWED_BUS_EVENTS = new Set([
  'desk-cursor',
  'desk-hover',
  'desk-platforms',
  'desk-screens',
  'desk-carrier',
  'desk-dnd',
  'desk-input',
  'tuning-state',
  'tuning-set',
  'debug-hello',
  'debug-ping',
  'debug-cmd',
  'pet-skin',
  'pet-size',
  'telemetry',
  'overlay-hidden',
  'overlay-pause',
  'low-gpu-idle',
  'assistant-data',
  'assistant-status',
  'assistant-hello',
  'assistant-cmd',
  'cc-event',
  'cc-permission',
  'cc-permission-gone',
  'cc-disconnect',
  'cc-live',
  'cc-hello',
]);

function readSanitizedTuning(tuningPath) {
  const raw = readJson(tuningPath, {});
  const clamped = clampTuningPatch(DEFAULT_TUNING, raw);
  clamped.skin = typeof raw?.skin === 'string' && raw.skin.trim() ? raw.skin.trim() : 'clawd';
  return clamped;
}

function createPhysicsPetService(options = {}) {
  const dataDir = path.resolve(
    options.dataDir || path.join(os.homedir(), '.antigravity-tools', 'physics-pet'),
  );
  const distDir = path.resolve(options.distDir || path.join(__dirname, '../dist'));
  const preloadPath = path.resolve(options.preloadPath || path.join(__dirname, './overlay-preload.cjs'));
  const helperPath = path.resolve(options.helperPath || path.join(__dirname, '../native/PhysicsDesktopHost.exe'));

  const tuningPath = path.join(dataDir, 'tuning.json');
  const assistantPath = path.join(dataDir, 'assistant.json');
  const allowlistPath = path.join(dataDir, 'ics-allowlist.json');
  const integrationsPath = path.join(dataDir, 'integrations.json');
  const tokenFilePath = path.join(dataDir, 'bridge-token.txt');

  const hookPathOpts = {
    ...(options.homeDir ? { homeDir: options.homeDir } : {}),
    ...(options.claudeDir ? { claudeDir: options.claudeDir } : {}),
    ...(options.codexDir ? { codexDir: options.codexDir } : {}),
    ...(options.dshDir ? { dshDir: options.dshDir } : {}),
    ...(options.geminiConfigDir ? { geminiConfigDir: options.geminiConfigDir } : {}),
    ...(options.dshPluginDir ? { dshPluginDir: options.dshPluginDir } : {}),
  };

  let enabled = Boolean(options.enabled);
  let lowGpuIdle = Boolean(options.lowGpuIdle);
  const onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : () => {};

  let electronApi = {
    BrowserWindow: options.BrowserWindow || null,
    screen: options.screen || null,
    powerMonitor: options.powerMonitor || null,
    dialog: options.dialog || null,
    ipcMain: options.ipcMain || null,
  };

  let staticServer = null;
  let staticPort = 0;
  let tcpBridge = null;
  let desktopWatcher = null;
  let ipcRegistered = false;

  let overlayWin = null;
  let debugWin = null;
  let assistantWin = null;

  let persistedTuning = readSanitizedTuning(tuningPath);
  let integrationsCfg = readJson(integrationsPath, { agyTelemetry: false });
  if (!integrationsCfg || typeof integrationsCfg !== 'object') {
    integrationsCfg = { agyTelemetry: false };
  }
  let currentSkin = persistedTuning.skin || 'clawd';
  let cachedSkins = [...DEFAULT_SKINS];
  let cachedTuningState = null;
  let latestTelemetry = null;
  let latestCcLive = { sessions: [], pending: 0 };
  let latestAssistantStatus = null;
  let stateNotifyTimer = null;

  const agyTrackerState = {
    convId: '',
    active: false,
    turnSig: '',
    lastTool: '',
    hasError: false,
    hasAsk: false,
    compacted: false,
  };

  function resolveElectron() {
    if (!electronApi.BrowserWindow || !electronApi.screen || !electronApi.ipcMain) {
      try {
        const el = require('electron');
        electronApi = {
          BrowserWindow: electronApi.BrowserWindow || el.BrowserWindow,
          screen: electronApi.screen || el.screen,
          powerMonitor: electronApi.powerMonitor || el.powerMonitor,
          dialog: electronApi.dialog || el.dialog,
          ipcMain: electronApi.ipcMain || el.ipcMain,
        };
      } catch {}
    }
    return electronApi;
  }

  function notifyStateNow() {
    clearTimeout(stateNotifyTimer);
    stateNotifyTimer = null;
    try {
      onStateChange();
    } catch {}
  }

  function notifyStateThrottled(delayMs = 1500) {
    if (stateNotifyTimer) return;
    stateNotifyTimer = setTimeout(() => {
      stateNotifyTimer = null;
      try {
        onStateChange();
      } catch {}
    }, delayMs);
    stateNotifyTimer.unref?.();
  }

  function physicsWindows() {
    return [overlayWin, debugWin, assistantWin].filter((w) => w && !w.isDestroyed());
  }

  function isTrustedPhysicsSender(wc) {
    return physicsWindows().some((w) => w.webContents === wc);
  }

  function winFromSender(wc) {
    return physicsWindows().find((w) => w.webContents === wc) || null;
  }

  function sendToWindow(win, event, payload) {
    if (!win || win.isDestroyed() || !ALLOWED_BUS_EVENTS.has(event)) return;
    try {
      win.webContents.send(`physics-pet:bus:${event}`, payload);
    } catch {}
  }

  function sendToOverlay(event, payload) {
    sendToWindow(overlayWin, event, payload);
  }

  function broadcastToAll(event, payload, exceptWc = null) {
    for (const w of physicsWindows()) {
      if (exceptWc && w.webContents === exceptWc) continue;
      sendToWindow(w, event, payload);
    }
  }

  function ensureBridgeToken() {
    fs.mkdirSync(dataDir, { recursive: true });
    return loadOrCreateBridgeToken(tokenFilePath);
  }

  async function ensureStaticServer() {
    if (staticServer && staticPort > 0) return staticPort;
    fs.mkdirSync(distDir, { recursive: true });
    const realDist = fs.realpathSync(distDir);
    staticServer = http.createServer((req, res) => {
      const method = (req.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405, { 'X-Content-Type-Options': 'nosniff' });
        res.end();
        return;
      }
      let reqPath = '/';
      try {
        reqPath = decodeURIComponent(String(req.url || '/').split('?')[0].split('#')[0]);
      } catch {
        res.writeHead(400, { 'X-Content-Type-Options': 'nosniff' });
        res.end();
        return;
      }
      if (reqPath.includes('\0')) {
        res.writeHead(400, { 'X-Content-Type-Options': 'nosniff' });
        res.end();
        return;
      }
      const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
      const candidate = path.resolve(realDist, rel);
      if (candidate !== realDist && !candidate.startsWith(realDist + path.sep)) {
        res.writeHead(403, { 'X-Content-Type-Options': 'nosniff' });
        res.end();
        return;
      }
      let realFile;
      try {
        realFile = fs.realpathSync(candidate);
      } catch {
        res.writeHead(404, { 'X-Content-Type-Options': 'nosniff' });
        res.end();
        return;
      }
      if (!realFile.startsWith(realDist + path.sep)) {
        res.writeHead(403, { 'X-Content-Type-Options': 'nosniff' });
        res.end();
        return;
      }
      try {
        if (!fs.statSync(realFile).isFile()) {
          res.writeHead(404, { 'X-Content-Type-Options': 'nosniff' });
          res.end();
          return;
        }
      } catch {
        res.writeHead(404, { 'X-Content-Type-Options': 'nosniff' });
        res.end();
        return;
      }
      const ext = path.extname(realFile).toLowerCase();
      const mime = MIME_MAP[ext] || 'application/octet-stream';
      const headers = {
        'Content-Type': mime,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600',
      };
      if (ext === '.html') {
        headers['Content-Security-Policy'] = STRICT_CSP;
      }
      res.writeHead(200, headers);
      if (method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(realFile).pipe(res);
    });
    await new Promise((resolve, reject) => {
      staticServer.once('error', reject);
      staticServer.listen(0, '127.0.0.1', () => {
        const addr = staticServer.address();
        staticPort = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
    return staticPort;
  }

  function computeDipUnionBounds() {
    const { screen: electronScreen } = resolveElectron();
    if (electronScreen && typeof electronScreen.getAllDisplays === 'function') {
      try {
        const displays = electronScreen.getAllDisplays();
        if (displays.length > 0) {
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (const d of displays) {
            const b = d.workArea || d.bounds;
            if (b.x < minX) minX = b.x;
            if (b.y < minY) minY = b.y;
            if (b.x + b.width > maxX) maxX = b.x + b.width;
            if (b.y + b.height > maxY) maxY = b.y + b.height;
          }
          return {
            x: Math.round(minX),
            y: Math.round(minY),
            width: Math.max(100, Math.round(maxX - minX)),
            height: Math.max(100, Math.round(maxY - minY)),
          };
        }
      } catch {}
    }
    return { x: 0, y: 0, width: 1280, height: 800 };
  }

  function syncOverlayBoundsFromScreens(msg) {
    if (!overlayWin || overlayWin.isDestroyed()) return;
    const { screen: electronScreen } = resolveElectron();
    let dipBounds = null;
    if (desktopWatcher?.proc && msg?.physicalUnion && typeof electronScreen?.screenToDipRect === 'function') {
      try {
        const converted = electronScreen.screenToDipRect(overlayWin, msg.physicalUnion);
        if (converted && converted.width >= 100 && converted.height >= 100) {
          dipBounds = converted;
        }
      } catch {}
    }
    if (!dipBounds) {
      dipBounds = computeDipUnionBounds();
    }
    try {
      overlayWin.setBounds(dipBounds);
    } catch {}
  }

  function registerIpcOnce() {
    const { ipcMain, dialog } = resolveElectron();
    if (ipcRegistered || !ipcMain || typeof ipcMain.handle !== 'function') return;
    ipcRegistered = true;

    ipcMain.on('physics-pet:bus-emit', (e, event, payload) => {
      if (!isTrustedPhysicsSender(e.sender) || !ALLOWED_BUS_EVENTS.has(event)) return;
      if (event === 'tuning-state' && payload && typeof payload === 'object') {
        cachedTuningState = payload;
        if (payload.skin) currentSkin = payload.skin;
        if (Array.isArray(payload.skins) && payload.skins.length) cachedSkins = payload.skins;
        notifyStateNow();
      } else if (event === 'telemetry' && payload && typeof payload === 'object') {
        latestTelemetry = { ...payload, at: Date.now() };
        notifyStateThrottled(1500);
      } else if (event === 'cc-live' && payload && typeof payload === 'object') {
        latestCcLive = payload;
        notifyStateNow();
      } else if (event === 'assistant-status' && payload && typeof payload === 'object') {
        latestAssistantStatus = payload;
        notifyStateNow();
      } else if (event === 'overlay-hidden') {
        tcpBridge?.setOverlayState({ hidden: Boolean(payload) });
      }
      broadcastToAll(event, payload, e.sender);
    });

    ipcMain.handle('physics-pet:bridge-invoke', async (e, cmd, args = {}) => {
      if (!isTrustedPhysicsSender(e.sender)) return null;
      const win = winFromSender(e.sender);
      switch (cmd) {
        case 'load_tuning':
          persistedTuning = readSanitizedTuning(tuningPath);
          return persistedTuning;
        case 'save_tuning': {
          const next = clampTuningPatch(DEFAULT_TUNING, args?.tuning || {});
          const rawSkin = args?.tuning?.skin;
          next.skin = typeof rawSkin === 'string' && rawSkin.trim() ? rawSkin.trim() : currentSkin;
          fs.mkdirSync(dataDir, { recursive: true });
          writeJson(tuningPath, next);
          persistedTuning = next;
          currentSkin = next.skin;
          notifyStateNow();
          return tuningPath;
        }
        case 'open_debug':
          await openDebugWindow();
          return true;
        case 'open_assistant':
          await openAssistantWindow();
          return true;
        case 'load_assistant':
          return getAssistantData();
        case 'save_assistant':
          saveAssistantData(args?.data);
          return true;
        case 'desk_idle_ms':
          return desktopWatcher ? desktopWatcher.getIdleMs() : 0;
        case 'fetch_text':
          return fetchIcsSafe(args?.url);
        case 'read_text_file':
          return readAllowlistedIcs(args?.path, allowlistPath);
        case 'pick_ics_file':
          return pickIcsFile({
            dialog,
            parentWin: win || assistantWin || debugWin || overlayWin,
            allowlistPath,
          });
        case 'cc_status':
          return getSingleIntegrationStatus('claude');
        case 'cc_install':
          await installIntegration('claude', Boolean(args?.permission));
          return getSingleIntegrationStatus('claude');
        case 'cc_uninstall':
          await uninstallIntegration('claude');
          return getSingleIntegrationStatus('claude');
        case 'codex_status':
          return getSingleIntegrationStatus('codex');
        case 'codex_install':
          await installIntegration('codex', Boolean(args?.permission));
          return getSingleIntegrationStatus('codex');
        case 'codex_uninstall':
          await uninstallIntegration('codex');
          return getSingleIntegrationStatus('codex');
        case 'dsh_status':
          return getSingleIntegrationStatus('dsh');
        case 'dsh_install':
          await installIntegration('dsh', Boolean(args?.permission));
          return getSingleIntegrationStatus('dsh');
        case 'dsh_uninstall':
          await uninstallIntegration('dsh');
          return getSingleIntegrationStatus('dsh');
        case 'agy_status':
          return getSingleIntegrationStatus('agy');
        case 'agy_install':
          await installIntegration('agy', Boolean(args?.permission));
          return getSingleIntegrationStatus('agy');
        case 'agy_uninstall':
          await uninstallIntegration('agy');
          return getSingleIntegrationStatus('agy');
        case 'cc_decide':
          return Boolean(tcpBridge?.decidePermission(Number(args?.id), args?.behavior));
        case 'desk_set_hits':
          desktopWatcher?.setHitRects(args?.rects, args?.revision);
          return true;
        case 'desk_set_dragging':
          desktopWatcher?.setDragging(Boolean(args?.on));
          return true;
        case 'desk_set_carrier':
          desktopWatcher?.setCarrier(args?.id ?? null);
          return true;
        case 'desk_viewport_metrics':
          desktopWatcher?.setViewportMetrics(args || {});
          return true;
        case 'desk_ready':
          tcpBridge?.setOverlayState({ ready: true });
          desktopWatcher?.invalidatePassthroughCache?.();
          desktopWatcher?.pushReadyState();
          sendToOverlay('low-gpu-idle', lowGpuIdle);
          return true;
        case 'tray_set_skins':
          if (Array.isArray(args?.skins) && args.skins.length) cachedSkins = args.skins;
          if (typeof args?.current === 'string' && args.current) currentSkin = args.current;
          notifyStateNow();
          return true;
        case 'desk_log':
          if (args?.message) console.warn('[PhysicsPet]', String(args.message).slice(0, 500));
          return true;
        case 'win_set_always_on_top':
          if (win && !win.isDestroyed()) {
            try { win.setAlwaysOnTop(Boolean(args?.on)); } catch {}
          }
          return true;
        case 'win_set_fullscreen':
          if (win && !win.isDestroyed()) {
            try { win.setFullScreen(Boolean(args?.on)); } catch {}
          }
          return true;
        case 'win_is_fullscreen':
          if (win && !win.isDestroyed()) {
            try { return Boolean(win.isFullScreen()); } catch {}
          }
          return false;
        default:
          return null;
      }
    });
  }

  function unregisterIpc() {
    const { ipcMain } = resolveElectron();
    if (!ipcRegistered || !ipcMain) return;
    ipcRegistered = false;
    try { ipcMain.removeHandler('physics-pet:bridge-invoke'); } catch {}
    try { ipcMain.removeAllListeners('physics-pet:bus-emit'); } catch {}
  }

  function createSandboxedWindow(page, winOptions) {
    const { BrowserWindow } = resolveElectron();
    if (!BrowserWindow) return null;
    const originPrefix = `http://127.0.0.1:${staticPort}/`;
    const win = new BrowserWindow({
      ...winOptions,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: page === 'index.html' ? false : true,
        spellcheck: false,
      },
    });
    try { win.setMenuBarVisibility(false); } catch {}
    try {
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    } catch {}
    try {
      win.webContents.on('will-navigate', (ev, targetUrl) => {
        if (!String(targetUrl || '').startsWith(originPrefix)) {
          ev.preventDefault();
        }
      });
    } catch {}
    void win.loadURL(`${originPrefix}${page}`);
    return win;
  }

  async function ensureTcpBridge() {
    if (tcpBridge) return tcpBridge;
    const token = ensureBridgeToken();
    tcpBridge = new TcpBridgeServer({
      port: options.bridgePort ?? DEFAULT_PORT,
      token,
      tokenFilePath,
      onEvent: (ev) => {
        broadcastToAll('cc-event', ev);
        notifyStateThrottled(500);
      },
      onPermission: (perm) => {
        broadcastToAll('cc-permission', perm);
        notifyStateNow();
      },
      onPermissionGone: (msg) => {
        broadcastToAll('cc-permission-gone', msg);
      },
      resolveWindow: (pids) => (desktopWatcher ? desktopWatcher.findWindowForPids(pids) : Promise.resolve(0)),
    });
    await tcpBridge.start();
    return tcpBridge;
  }

  async function startOverlayRuntime() {
    if (!enabled) return;
    const { screen: electronScreen, powerMonitor } = resolveElectron();
    registerIpcOnce();
    await ensureStaticServer();
    await ensureTcpBridge();

    if (!desktopWatcher) {
      desktopWatcher = new DesktopWatcher({
        screen: electronScreen,
        powerMonitor,
        helperPath,
        getOverlayBounds: () => (overlayWin && !overlayWin.isDestroyed() ? overlayWin.getBounds() : null),
        onScreens: (msg) => {
          syncOverlayBoundsFromScreens(msg);
          sendToOverlay('desk-screens', msg);
        },
        onCursor: (pt) => sendToOverlay('desk-cursor', pt),
        onHover: (hovering) => sendToOverlay('desk-hover', hovering),
        onPlatforms: (list) => sendToOverlay('desk-platforms', list),
        onCarrier: (sample) => sendToOverlay('desk-carrier', sample),
        onDnd: (hidden, reason) => {
          tcpBridge?.setOverlayState({ hidden: Boolean(hidden) });
          sendToOverlay('desk-dnd', { hidden: Boolean(hidden), reason: String(reason || '') });
        },
        onInput: (zone) => sendToOverlay('desk-input', zone),
        onIgnoreMouseChange: (shouldIgnore) => {
          if (!overlayWin || overlayWin.isDestroyed()) return;
          try {
            if (process.platform === 'win32') {
              overlayWin.setIgnoreMouseEvents(Boolean(shouldIgnore));
            } else {
              overlayWin.setIgnoreMouseEvents(Boolean(shouldIgnore), { forward: true });
            }
          } catch {}
        },
      });
    }

    if (!overlayWin || overlayWin.isDestroyed()) {
      const bounds = computeDipUnionBounds();
      overlayWin = createSandboxedWindow('index.html', {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        transparent: true,
        backgroundColor: '#00000000',
        frame: false,
        resizable: true,
        movable: false,
        minimizable: false,
        maximizable: false,
        closable: true,
        skipTaskbar: true,
        hasShadow: false,
        alwaysOnTop: true,
        show: false,
      });
      if (overlayWin) {
        overlayWin.once('ready-to-show', () => {
          if (!overlayWin || overlayWin.isDestroyed() || !enabled) return;
          try { overlayWin.setAlwaysOnTop(true, 'screen-saver'); } catch {}
          try {
            if (process.platform === 'linux') overlayWin.show();
            else overlayWin.showInactive();
          } catch {}
          try {
            desktopWatcher?.setOverlayWindowHandle(overlayWin.getNativeWindowHandle());
          } catch {}
          try {
            if (desktopWatcher) {
              desktopWatcher.invalidatePassthroughCache();
            } else if (process.platform === 'win32') {
              overlayWin.setIgnoreMouseEvents(true);
            } else {
              overlayWin.setIgnoreMouseEvents(true, { forward: true });
            }
          } catch {}
        });
        overlayWin.webContents.on('did-finish-load', () => {
          sendToOverlay('low-gpu-idle', lowGpuIdle);
        });
        overlayWin.on('closed', () => {
          overlayWin = null;
          latestTelemetry = null;
          tcpBridge?.setOverlayState({ ready: false });
          notifyStateNow();
        });
      }
    }

    if (desktopWatcher && !desktopWatcher.started) {
      let hwndBuf = null;
      if (overlayWin && !overlayWin.isDestroyed()) {
        try { hwndBuf = overlayWin.getNativeWindowHandle(); } catch {}
      }
      desktopWatcher.start(hwndBuf);
    }
  }

  function stopOverlayWindows() {
    if (overlayWin && !overlayWin.isDestroyed()) {
      const w = overlayWin;
      overlayWin = null;
      try { w.destroy(); } catch {}
    }
    latestTelemetry = null;
    try { desktopWatcher?.stop(); } catch {}
    desktopWatcher = null;
  }

  async function start() {
    registerIpcOnce();
    if (enabled) {
      await startOverlayRuntime();
    }
    notifyStateNow();
  }

  async function stop() {
    clearTimeout(stateNotifyTimer);
    stateNotifyTimer = null;
    stopOverlayWindows();
    for (const w of [debugWin, assistantWin]) {
      if (w && !w.isDestroyed()) {
        try { w.destroy(); } catch {}
      }
    }
    debugWin = null;
    assistantWin = null;
    if (tcpBridge) {
      try { await tcpBridge.stop(); } catch {}
      tcpBridge = null;
    }
    if (staticServer) {
      const srv = staticServer;
      staticServer = null;
      staticPort = 0;
      await new Promise((resolve) => {
        try { srv.close(() => resolve()); } catch { resolve(); }
      });
    }
    unregisterIpc();
  }

  async function setEnabled(nextEnabled) {
    const val = Boolean(nextEnabled);
    if (val === enabled && (!val || (overlayWin && !overlayWin.isDestroyed()))) {
      return getState();
    }
    enabled = val;
    if (enabled) {
      await startOverlayRuntime();
    } else {
      stopOverlayWindows();
      if (tcpBridge) {
        try { await tcpBridge.stop(); } catch {}
        tcpBridge = null;
      }
    }
    notifyStateNow();
    return getState();
  }

  function setLowGpuIdle(on) {
    lowGpuIdle = Boolean(on);
    sendToOverlay('low-gpu-idle', lowGpuIdle);
    notifyStateNow();
  }

  async function openDebugWindow() {
    registerIpcOnce();
    await ensureStaticServer();
    if (debugWin && !debugWin.isDestroyed()) {
      debugWin.show();
      debugWin.focus();
      return true;
    }
    debugWin = createSandboxedWindow('debug.html', {
      width: 470,
      height: 820,
      minWidth: 380,
      minHeight: 560,
      title: 'Physics Clawd · 调教面板',
      autoHideMenuBar: true,
    });
    if (debugWin) {
      debugWin.on('closed', () => { debugWin = null; });
    }
    return Boolean(debugWin);
  }

  async function openAssistantWindow() {
    registerIpcOnce();
    await ensureStaticServer();
    if (assistantWin && !assistantWin.isDestroyed()) {
      assistantWin.show();
      assistantWin.focus();
      return true;
    }
    assistantWin = createSandboxedWindow('assistant.html', {
      width: 500,
      height: 700,
      minWidth: 400,
      minHeight: 520,
      title: 'Physics Clawd · 小助手 & 联动',
      autoHideMenuBar: true,
    });
    if (assistantWin) {
      assistantWin.on('closed', () => { assistantWin = null; });
    }
    return Boolean(assistantWin);
  }

  function setSkin(id) {
    if (typeof id !== 'string' || !id.trim()) return getState();
    const target = cachedSkins.find((s) => s.id === id.trim());
    if (!target) return getState();
    currentSkin = target.id;
    persistedTuning = { ...persistedTuning, skin: currentSkin };
    if (enabled && overlayWin && !overlayWin.isDestroyed()) {
      sendToOverlay('pet-skin', { id: currentSkin });
    } else {
      fs.mkdirSync(dataDir, { recursive: true });
      writeJson(tuningPath, persistedTuning);
    }
    notifyStateNow();
    return getState();
  }

  function setScale(scale) {
    const val = Math.min(16, Math.max(2, Number(scale) || DEFAULT_TUNING.petScale));
    persistedTuning = { ...persistedTuning, petScale: val };
    if (enabled && overlayWin && !overlayWin.isDestroyed()) {
      sendToOverlay('pet-size', { scale: val });
    } else {
      fs.mkdirSync(dataDir, { recursive: true });
      writeJson(tuningPath, persistedTuning);
    }
    notifyStateNow();
    return getState();
  }

  function stepScale(delta) {
    const d = Number(delta) || 0;
    if (!d) return getState();
    if (enabled && overlayWin && !overlayWin.isDestroyed()) {
      sendToOverlay('pet-size', { delta: d });
    } else {
      const next = Math.min(16, Math.max(2, Math.round((persistedTuning.petScale + (d > 0 ? 1 : -1)) * 2) / 2));
      setScale(next);
    }
    return getState();
  }

  function sendDebugCmd(cmd, arg) {
    if (!enabled || !overlayWin || overlayWin.isDestroyed() || typeof cmd !== 'string') return false;
    sendToOverlay('debug-cmd', arg !== undefined ? { cmd, arg } : { cmd });
    return true;
  }

  function patchTuning(patch = {}) {
    const merged = clampTuningPatch(cachedTuningState?.tuning || persistedTuning, patch);
    merged.skin = currentSkin;
    persistedTuning = merged;
    if (enabled && overlayWin && !overlayWin.isDestroyed()) {
      sendToOverlay('tuning-set', patch);
    }
    if (cachedTuningState && typeof cachedTuningState === 'object') {
      cachedTuningState = { ...cachedTuningState, tuning: { ...cachedTuningState.tuning, ...merged } };
    }
    notifyStateNow();
    return getState();
  }

  function saveCurrentTuning(overrideTuning = null) {
    const base = overrideTuning
      ? clampTuningPatch(DEFAULT_TUNING, overrideTuning)
      : clampTuningPatch(DEFAULT_TUNING, cachedTuningState?.tuning || persistedTuning);
    base.skin = currentSkin;
    fs.mkdirSync(dataDir, { recursive: true });
    writeJson(tuningPath, base);
    persistedTuning = base;
    notifyStateNow();
    return tuningPath;
  }

  function resetTuning() {
    const next = { ...DEFAULT_TUNING, skin: currentSkin };
    fs.mkdirSync(dataDir, { recursive: true });
    writeJson(tuningPath, next);
    persistedTuning = next;
    if (enabled && overlayWin && !overlayWin.isDestroyed()) {
      sendToOverlay('tuning-set', DEFAULT_TUNING);
    }
    if (cachedTuningState && typeof cachedTuningState === 'object') {
      cachedTuningState = { ...cachedTuningState, tuning: { ...DEFAULT_TUNING } };
    }
    notifyStateNow();
    return getState();
  }

  function getAssistantData() {
    const raw = readJson(assistantPath, null);
    if (!raw || typeof raw !== 'object') {
      return structuredClone(DEFAULT_ASSISTANT);
    }
    return {
      chime: { ...DEFAULT_ASSISTANT.chime, ...(raw.chime || {}) },
      rest: { ...DEFAULT_ASSISTANT.rest, ...(raw.rest || {}) },
      calendar: {
        ...DEFAULT_ASSISTANT.calendar,
        ...(raw.calendar || {}),
        sources: Array.isArray(raw.calendar?.sources) ? raw.calendar.sources : [],
      },
      todos: Array.isArray(raw.todos) ? raw.todos : [],
      claude: { ...DEFAULT_ASSISTANT.claude, ...(raw.claude || {}) },
    };
  }

  function saveAssistantData(data) {
    const prev = getAssistantData();
    const merged = {
      ...prev,
      ...(data && typeof data === 'object' ? data : {}),
      chime: { ...prev.chime, ...(data?.chime || {}) },
      rest: { ...prev.rest, ...(data?.rest || {}) },
      calendar: {
        ...prev.calendar,
        ...(data?.calendar || {}),
        sources: Array.isArray(data?.calendar?.sources) ? data.calendar.sources : prev.calendar.sources,
      },
      todos: Array.isArray(data?.todos) ? data.todos : prev.todos,
      claude: { ...prev.claude, ...(data?.claude || {}) },
    };
    fs.mkdirSync(dataDir, { recursive: true });
    writeJson(assistantPath, merged);
    broadcastToAll('assistant-data', merged, null);
    notifyStateNow();
    return merged;
  }

  function triggerAssistantCmd(cmd, kind) {
    if (!enabled || !overlayWin || overlayWin.isDestroyed()) return false;
    sendToOverlay('assistant-cmd', kind ? { cmd, kind } : { cmd });
    return true;
  }

  async function pickIcsFileFromHub(parentWin = null) {
    const { dialog } = resolveElectron();
    return pickIcsFile({ dialog, parentWin: parentWin || assistantWin || debugWin || overlayWin, allowlistPath });
  }

  function getSingleIntegrationStatus(provider) {
    const bridgeMeta = {
      port: tcpBridge?.actualPort || (options.bridgePort ?? DEFAULT_PORT),
      bridge_error: tcpBridge?.bridgeError || null,
      last_event: tcpBridge?.lastEventAt || 0,
    };
    let hooks;
    if (provider === 'claude') hooks = hookPatchers.ccStatus(hookPathOpts);
    else if (provider === 'codex') hooks = hookPatchers.codexStatus(hookPathOpts);
    else if (provider === 'dsh') hooks = hookPatchers.dshStatus(hookPathOpts);
    else if (provider === 'agy') hooks = hookPatchers.agyStatus(hookPathOpts);
    else throw new Error(`Unknown provider: ${String(provider)}`);
    return { hooks, ...bridgeMeta };
  }

  function getIntegrationsStatus() {
    return {
      agyTelemetry: Boolean(integrationsCfg.agyTelemetry),
      claude: getSingleIntegrationStatus('claude'),
      codex: getSingleIntegrationStatus('codex'),
      dsh: getSingleIntegrationStatus('dsh'),
      agy: getSingleIntegrationStatus('agy'),
    };
  }

  async function installIntegration(provider, permission = false) {
    const token = ensureBridgeToken();
    const cfg = {
      port: tcpBridge?.actualPort || (options.bridgePort ?? DEFAULT_PORT),
      token,
      tokenFile: tokenFilePath,
      permission: Boolean(permission),
      ...hookPathOpts,
    };
    if (provider === 'claude') hookPatchers.ccInstall(cfg);
    else if (provider === 'codex') hookPatchers.codexInstall(cfg);
    else if (provider === 'dsh') hookPatchers.dshInstall(cfg);
    else if (provider === 'agy') hookPatchers.agyInstall(cfg);
    else throw new Error(`Unknown provider: ${String(provider)}`);
    notifyStateNow();
    return getIntegrationsStatus();
  }

  async function uninstallIntegration(provider) {
    if (provider === 'claude') hookPatchers.ccUninstall(hookPathOpts);
    else if (provider === 'codex') hookPatchers.codexUninstall(hookPathOpts);
    else if (provider === 'dsh') hookPatchers.dshUninstall(hookPathOpts);
    else if (provider === 'agy') hookPatchers.agyUninstall(hookPathOpts);
    else throw new Error(`Unknown provider: ${String(provider)}`);
    disconnectIntegration(provider);
    notifyStateNow();
    return getIntegrationsStatus();
  }

  function setAgyTelemetry(on) {
    integrationsCfg = { ...integrationsCfg, agyTelemetry: Boolean(on) };
    fs.mkdirSync(dataDir, { recursive: true });
    writeJson(integrationsPath, integrationsCfg);
    if (!integrationsCfg.agyTelemetry && agyTrackerState.active && tcpBridge) {
      tcpBridge.injectLocalEvent({
        event: 'SessionEnd',
        provider: 'agy',
        session_id: `agy:${agyTrackerState.convId || 'default'}`,
        cwd: '',
      });
      agyTrackerState.active = false;
      agyTrackerState.convId = '';
    }
    notifyStateNow();
    return getIntegrationsStatus();
  }

  function disconnectIntegration(provider) {
    broadcastToAll('cc-disconnect', provider);
  }

  function injectTestEvent(payload = {}) {
    if (!enabled || !overlayWin || overlayWin.isDestroyed()) return false;
    if (payload.event === 'PermissionRequest') {
      broadcastToAll('cc-permission', {
        id: Date.now() % 100000,
        event: 'PermissionRequest',
        provider: payload.provider || 'agy',
        session_id: payload.session_id || 'test:preview',
        cwd: payload.cwd || dataDir,
        tool_name: payload.tool_name || 'run_command',
        tool: payload.tool || 'echo hello-physics-pet',
        t: Date.now(),
      });
      return true;
    }
    const ev = {
      event: payload.event || 'Stop',
      provider: payload.provider || 'agy',
      session_id: payload.session_id || 'test:preview',
      cwd: payload.cwd || dataDir,
      t: Date.now(),
      ...(payload.tool_name ? { tool_name: payload.tool_name } : {}),
      ...(payload.tool ? { tool: payload.tool } : {}),
      ...(payload.last ? { last: payload.last } : {}),
      ...(payload.error ? { error: payload.error } : {}),
    };
    if (tcpBridge) {
      tcpBridge.injectLocalEvent(ev);
    } else {
      broadcastToAll('cc-event', ev);
    }
    return true;
  }

  function feedAntigravityTelemetry({ hiveSnap, contextSnap } = {}) {
    if (!enabled || !integrationsCfg.agyTelemetry || !tcpBridge) return;
    const convId = String(hiveSnap?.conversationId || contextSnap?.conversationId || 'default');
    const sessionId = `agy:${convId}`;
    const cwd = String(hiveSnap?.workspaceDir || '');

    if (hiveSnap) {
      const isActive = Boolean(hiveSnap.active);
      const turnSig = String(hiveSnap.turnSignature || '');
      const lastTool = String(hiveSnap.lastTool || '');
      const hasError = Boolean(hiveSnap.hasError);
      const hasAsk = Boolean(hiveSnap.hasAskQuestion);

      if (isActive && (!agyTrackerState.active || agyTrackerState.convId !== convId || agyTrackerState.turnSig !== turnSig)) {
        tcpBridge.injectLocalEvent({
          event: 'PreInvocation',
          provider: 'agy',
          session_id: sessionId,
          cwd,
        });
      }
      if (isActive && lastTool && lastTool !== agyTrackerState.lastTool) {
        tcpBridge.injectLocalEvent({
          event: 'PreToolUse',
          provider: 'agy',
          session_id: sessionId,
          cwd,
          tool_name: lastTool,
          tool: lastTool,
        });
      }
      if (hasError && !agyTrackerState.hasError) {
        tcpBridge.injectLocalEvent({
          event: 'PostToolUseFailure',
          provider: 'agy',
          session_id: sessionId,
          cwd,
          tool_name: lastTool || 'tool',
          error: hiveSnap.phase || 'Execution error',
        });
      }
      if (hasAsk && !agyTrackerState.hasAsk) {
        tcpBridge.injectLocalEvent({
          event: 'Notification',
          notification_type: 'permission_prompt',
          provider: 'agy',
          session_id: sessionId,
          cwd,
          message: hiveSnap.phase || 'Antigravity waiting for confirmation',
        });
      }
      if (!isActive && agyTrackerState.active) {
        tcpBridge.injectLocalEvent({
          event: 'Stop',
          provider: 'agy',
          session_id: `agy:${agyTrackerState.convId || convId}`,
          cwd,
        });
      }

      agyTrackerState.convId = convId;
      agyTrackerState.active = isActive;
      agyTrackerState.turnSig = turnSig;
      agyTrackerState.lastTool = isActive ? lastTool : '';
      agyTrackerState.hasError = hasError;
      agyTrackerState.hasAsk = hasAsk;
    }

    if (contextSnap) {
      const compacted = Boolean(contextSnap.compacted);
      if (compacted && !agyTrackerState.compacted) {
        tcpBridge.injectLocalEvent({
          event: 'PreCompact',
          provider: 'agy',
          session_id: sessionId,
          cwd,
          trigger: 'auto',
        });
      } else if (!compacted && agyTrackerState.compacted) {
        tcpBridge.injectLocalEvent({
          event: 'PostCompact',
          provider: 'agy',
          session_id: sessionId,
          cwd,
        });
      }
      agyTrackerState.compacted = compacted;
    }
  }

  function pingOverlayTelemetry() {
    if (enabled && overlayWin && !overlayWin.isDestroyed()) {
      sendToOverlay('debug-ping', {});
      if (!cachedTuningState) sendToOverlay('debug-hello', {});
    }
  }

  function getState() {
    const activeTuning = cachedTuningState?.tuning
      ? clampTuningPatch(DEFAULT_TUNING, cachedTuningState.tuning)
      : persistedTuning;
    const activeSkinMeta = cachedSkins.find((s) => s.id === currentSkin) || cachedSkins[0];
    return {
      enabled,
      lowGpuIdle,
      overlayRunning: Boolean(overlayWin && !overlayWin.isDestroyed()),
      helperRunning: Boolean(desktopWatcher?.proc),
      bridgePort: tcpBridge?.actualPort || 0,
      bridgeError: tcpBridge?.bridgeError || null,
      skin: currentSkin,
      category: cachedTuningState?.category || activeSkinMeta?.category || 'creature',
      skins: cachedSkins,
      actions: Array.isArray(cachedTuningState?.actions) ? cachedTuningState.actions : (activeSkinMeta?.actions || []),
      clips: Array.isArray(cachedTuningState?.clips) ? cachedTuningState.clips : (activeSkinMeta?.clips || []),
      paused: Boolean(cachedTuningState?.paused),
      tuning: activeTuning,
      defaults: DEFAULT_TUNING,
      paramDefs: PARAM_DEFS,
      telemetry: latestTelemetry,
      assistant: getAssistantData(),
      assistantStatus: latestAssistantStatus,
      ccLive: latestCcLive,
      integrations: getIntegrationsStatus(),
    };
  }

  return {
    dataDir,
    start,
    stop,
    isEnabled: () => enabled,
    setEnabled,
    setLowGpuIdle,
    pingOverlayTelemetry,
    getState,
    setSkin,
    setScale,
    stepScale,
    sendDebugCmd,
    patchTuning,
    saveCurrentTuning,
    resetTuning,
    openDebugWindow,
    openAssistantWindow,
    getAssistantData,
    saveAssistantData,
    triggerAssistantCmd,
    pickIcsFile: pickIcsFileFromHub,
    getIntegrationsStatus,
    installIntegration,
    uninstallIntegration,
    setAgyTelemetry,
    disconnectIntegration,
    injectTestEvent,
    feedAntigravityTelemetry,
  };
}

module.exports = {
  STRICT_CSP,
  DEFAULT_SKINS,
  DEFAULT_TUNING,
  PARAM_DEFS,
  DEFAULT_ASSISTANT,
  createPhysicsPetService,
};
