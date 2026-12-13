const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { loadArtAssets, readGlbModelBuffer } = require('../Antigravity-Hakimi3D-Pet/src/assets.cjs');
const { ClickReactionController, REACTION_ROTATION } = require('../Antigravity-Hakimi3D-Pet/src/click-reaction.cjs');
const { PetActionDispatcher } = require('../Antigravity-Hakimi3D-Pet/src/actions.cjs');
const { QuotaHoverController } = require('../Antigravity-Hakimi3D-Pet/src/quota-hover.cjs');
const { HostHttpBridge, isAllowedOrigin } = require('../Antigravity-Hakimi3D-Pet/src/host-bridge.cjs');
const { PetRuntimeCoordinator } = require('../Antigravity-Hakimi3D-Pet/src/pet-runtime.cjs');
const { createHakimi3DPetService } = require('../Antigravity-Hakimi3D-Pet/electron/pet-service.cjs');
const { initCommunityKitAndHakimi3D } = require('../src-hub/domains/hakimi3d-pet-ipc.cjs');
const { DreamSkinSettings } = require('../Antigravity-Dream-Skin/src/domain/settings.cjs');

test('Hakimi 3D asset loader verifies Hakimi.glb binary glTF header without retaining Base64', () => {
  const bundle = loadArtAssets(path.join(ROOT, 'Antigravity-Hakimi3D-Pet', 'assets'));
  assert.equal(bundle.glbModel.exists, true);
  assert.equal(Object.keys(bundle.props).length, 6);
  const buf = readGlbModelBuffer(bundle);
  assert.ok(Buffer.isBuffer(buf) && buf.length > 100_000);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF');
});

test('ClickReactionController rotates through cover, nose_fan, and blep; actions return real audioKey', async () => {
  let now = 10000;
  const ctrl = new ClickReactionController({ now: () => now, config: { cooldownMs: 0 } });
  const seen = [];
  for (let i = 0; i < REACTION_ROTATION.length; i += 1) {
    const r = ctrl.triggerShortPress({ phase: 'desktop', state: 'idle', pressDurationMs: 120 });
    assert.equal(r.triggered, true);
    seen.push(r.groupKey);
    ctrl.cancel('next');
  }
  assert.deepEqual(seen, ['cover', 'nose_fan', 'blep']);

  const played = [];
  const dispatcher = new PetActionDispatcher({
    onPlayAudio: (k) => { played.push(k); return { played: true, url: `file:///${k}.wav` }; },
  });
  const m1 = await dispatcher.trigger('meow');
  const m2 = await dispatcher.trigger('meow');
  assert.notEqual(m1.audioKey, m2.audioKey);
  assert.deepEqual(played, [m1.audioKey, m2.audioKey]);
});

test('HostHttpBridge enforces strict loopback Origin, 256-bit token auth, and minimal /healthz', async () => {
  assert.equal(isAllowedOrigin('http://127.0.0.1:5173'), true);
  assert.equal(isAllowedOrigin('http://localhost:8080'), true);
  assert.equal(isAllowedOrigin('http://[::1]:3000'), true);
  assert.equal(isAllowedOrigin('null'), false);
  assert.equal(isAllowedOrigin('file://'), false);
  assert.equal(isAllowedOrigin('vscode-webview://abc'), false);
  assert.equal(isAllowedOrigin('app://obsidian.md'), false);
  assert.equal(isAllowedOrigin('https://localhost.evil.com'), false);

  const bridge = new HostHttpBridge({ coordinator: null });
  assert.equal(bridge.token.length, 64);

  try {
    const started = await bridge.start();
    const health = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${started.port}/healthz`, (res) => {
        let data = '';
        res.on('data', (c) => { data += c; });
        res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(data) }));
      }).on('error', reject);
    });
    assert.equal(health.status, 200);
    assert.deepEqual(health.json, { ok: true, pet: 'hakimi-3d' });
    assert.equal('pid' in health.json, false);

    const forbidden = await new Promise((resolve, reject) => {
      const req = http.request(
        `http://127.0.0.1:${started.port}/api/sync`,
        { method: 'POST', headers: { Origin: 'vscode-webview://evil', 'X-Hakimi-Token': bridge.token } },
        (res) => { res.resume(); resolve(res.statusCode); },
      );
      req.on('error', reject);
      req.end('{}');
    });
    assert.equal(forbidden, 403);
  } finally {
    await bridge.stop();
  }
});

test('QuotaHoverController consumes CommunityPulseService summary; PetRuntimeCoordinator pauses gaze & filters <2px jitter', async () => {
  const hover = new QuotaHoverController({
    getQuotaSummary: () => ({ remaining5hPct: 76, todayTokens: 48200, modelLabel: 'Gemini 3 Pro' }),
    hoverDelayMs: 0,
  });
  const res = await hover.refreshIfStale(true);
  assert.equal(res.fetched, true);
  assert.deepEqual(res.state.lines, ['5h 剩余: 76%', '今日 Token: 48.2K']);

  let cursorPt = { x: 400, y: 400 };
  const emittedGaze = [];
  const runtime = new PetRuntimeCoordinator({
    assetsDir: path.join(ROOT, 'Antigravity-Hakimi3D-Pet', 'assets'),
    initialPhase: 'desktop',
    initialPos: { x: 300, y: 300 },
    gazePollIntervalMs: 10,
    createPetWindow: () => ({
      setPosition() {},
      getPosition: () => [300, 300],
      showInactive() {},
      hide() {},
      isVisible: () => true,
      isDestroyed: () => false,
      setIgnoreMouseEvents() {},
      close() {},
      destroy() {},
      webContents: { setZoomFactor() {}, send() {} },
    }),
    getCursorScreenPoint: () => cursorPt,
    emitGazeUpdate: (g) => emittedGaze.push(g),
  });
  try {
    runtime.syncGazeTracking();
    await new Promise((r) => setTimeout(r, 35));
    const firstCount = emittedGaze.length;
    assert.ok(firstCount >= 1);

    // 1px jitter must NOT emit additional gaze updates
    cursorPt = { x: 401, y: 401 };
    await new Promise((r) => setTimeout(r, 35));
    assert.equal(emittedGaze.length, firstCount);

    // Pausing window must halt timer immediately
    runtime.setWindowPaused(true);
    cursorPt = { x: 600, y: 600 };
    await new Promise((r) => setTimeout(r, 35));
    assert.equal(emittedGaze.length, firstCount);
  } finally {
    runtime.dispose();
  }
});

test('Hakimi3D service serializes concurrent start() calls & handles drag bridge; Hub IPC syncs dial actions', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakimi3d-ipc-'));
  let createdWinCount = 0;
  function FakeBrowserWindow() {
    createdWinCount += 1;
    this.id = createdWinCount;
    this._pos = [0, 0];
    this._visible = false;
    this._handlers = {};
    this.webContents = { on() {}, send() {}, setZoomFactor() {} };
  }
  FakeBrowserWindow.prototype.on = function on(ev, fn) { this._handlers[ev] = fn; };
  FakeBrowserWindow.prototype.setAlwaysOnTop = function setAlwaysOnTop() {};
  FakeBrowserWindow.prototype.setIgnoreMouseEvents = function setIgnoreMouseEvents() {};
  FakeBrowserWindow.prototype.setPosition = function setPosition(x, y) { this._pos = [x, y]; };
  FakeBrowserWindow.prototype.getPosition = function getPosition() { return this._pos; };
  FakeBrowserWindow.prototype.showInactive = function showInactive() { this._visible = true; };
  FakeBrowserWindow.prototype.show = function show() { this._visible = true; };
  FakeBrowserWindow.prototype.hide = function hide() { this._visible = false; };
  FakeBrowserWindow.prototype.isVisible = function isVisible() { return this._visible; };
  FakeBrowserWindow.prototype.isDestroyed = function isDestroyed() { return false; };
  FakeBrowserWindow.prototype.loadFile = () => Promise.resolve();
  FakeBrowserWindow.prototype.destroy = function destroy() {};
  FakeBrowserWindow.prototype.close = function close() {};

  const svc = createHakimi3DPetService({
    dataDir: path.join(tmpDir, 'pet-data'),
    enabled: true,
    BrowserWindow: FakeBrowserWindow,
    screen: {
      getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }),
      getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }),
      getCursorScreenPoint: () => ({ x: 500, y: 500 }),
    },
    ipcMain: { handle() {}, on() {}, removeHandler() {}, removeAllListeners() {} },
    Menu: { buildFromTemplate: () => ({ once() {}, popup() {} }) },
  });

  try {
    await Promise.all([svc.start(), svc.start()]);
    assert.equal(createdWinCount, 1, 'startPromise mutex must prevent duplicate BrowserWindows');

    const syncRes = await svc.handleHostDragBridge({ action: 'sync-state', state: 'thinking' });
    assert.equal(syncRes.ok, true);
    assert.equal(svc.getState().state, 'think');
  } finally {
    await svc.stop();
  }

  // Test Hub IPC bidirectional dial sync
  const settings = new DreamSkinSettings(path.join(tmpDir, 'skin-settings.json'));
  const ipcHandlers = new Map();
  let lastUpdatedSkin = null;
  const runtime = initCommunityKitAndHakimi3D({
    ipcMain: { handle: (ch, fn) => ipcHandlers.set(ch, fn) },
    paths: { rootDir: tmpDir, hubSettingsPath: path.join(tmpDir, 'hub.json'), hakimi3dPetDir: path.join(tmpDir, 'h3d') },
    trustedHub: () => true,
    updateHubConfig: (p) => p,
    skinSettings: settings,
    getHostController: () => ({ update: async (next) => { lastUpdatedSkin = next; } }),
    getHubCfg: () => ({ hakimi3dPetEnabled: false }),
    buildFullSnapshot: () => ({ ok: true }),
    createHakimi3DPetServiceFn: () => ({
      setEnabled: async () => {},
      setLowGpuIdle: () => {},
      start: async () => {},
      stop: async () => {},
      getState: () => ({ enabled: false, petSize: 100, soundEnabled: true, phase: 'dock' }),
    }),
  });
  try {
    const handled = runtime.handleHostAction({
      type: 'community-dial-action',
      themeId: 'edgerunners',
      edgerunnersVariant: 'nighttime',
    });
    assert.equal(handled, true);
    assert.equal(settings.get('communityThemeId'), 'edgerunners');
    assert.equal(settings.get('communityEdgerunnersVariant'), 'nighttime');
    assert.equal(lastUpdatedSkin?.communityThemeId, 'edgerunners');
    assert.ok(ipcHandlers.has('tools:hakimi3d-pet-action'));
    assert.ok(ipcHandlers.has('tools:community-pulse-action'));
  } finally {
    await runtime.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
