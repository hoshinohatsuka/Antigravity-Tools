'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

const {
  clampDt,
  clamp,
  vec2,
  Deck,
  normalizeWorkArea,
  clampPointToWorkArea,
  clampBoundsToWorkArea,
  pickEdgeSpawnAnchor,
} = require(path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'src', 'math-engine.cjs'));

const {
  createPluginBus,
  createTaskRegistry,
} = require(path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'src', 'plugin-bus.cjs'));

const {
  SPRITE_FILES,
  BUILTIN_NOTES,
  BUILTIN_MEMES,
  loadCustomAssets,
} = require(path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'src', 'builtin-content.cjs'));

const {
  defaultState,
  sanitizeState,
  createPetStateStore,
} = require(path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'src', 'pet-state.cjs'));

const { createPopupPool } = require(path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'electron', 'popup-pool.cjs'));
const { BANISH_HOTKEY, createMischiefCatPetService } = require(path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'electron', 'pet-service.cjs'));
const { initMischiefCatRuntime } = require(path.join(ROOT, 'src-hub', 'domains', 'mischief-cat-ipc.cjs'));
const { createExtraPetsCoordinator } = require(path.join(ROOT, 'src-hub', 'domains', 'extra-pets-coordinator.cjs'));
const { DEFAULT_HUB_CONFIG } = require(path.join(ROOT, 'src-hub', 'migration.cjs'));

function createMockElectron() {
  const createdWindows = [];
  const ipcHandlers = new Map();
  const ipcListeners = new Map();
  const registeredHotkeys = new Set();
  const displayListeners = new Map();
  let nextWcId = 700;

  class MockWebContents {
    constructor() {
      this.id = nextWcId++;
      this._listeners = new Map();
      this.sent = [];
    }
    on(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, new Set());
      this._listeners.get(ev).add(fn);
    }
    emit(ev, ...args) {
      for (const fn of this._listeners.get(ev) || []) fn(...args);
    }
    send(channel, data) {
      this.sent.push({ channel, data });
    }
  }

  class MockBrowserWindow {
    constructor(opts) {
      this.opts = opts;
      this.webContents = new MockWebContents();
      this._listeners = new Map();
      this._destroyed = false;
      this._visible = false;
      this._bounds = {
        x: opts.x || 0,
        y: opts.y || 0,
        width: opts.width || 300,
        height: opts.height || 220,
      };
      this.showCalls = 0;
      this.showInactiveCalls = 0;
      this.destroyCalls = 0;
      this.ignoreMouseCalls = [];
      createdWindows.push(this);
    }
    on(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, new Set());
      this._listeners.get(ev).add(fn);
    }
    emit(ev, ...args) {
      for (const fn of this._listeners.get(ev) || []) fn(...args);
    }
    isDestroyed() { return this._destroyed; }
    setAlwaysOnTop() {}
    setIgnoreMouseEvents(ignore, opts) { this.ignoreMouseCalls.push({ ignore, opts }); }
    setBounds(b) { this._bounds = { ...this._bounds, ...b }; }
    setPosition(x, y) { this._bounds.x = x; this._bounds.y = y; }
    setSize(w, h) { this._bounds.width = w; this._bounds.height = h; }
    getBounds() { return { ...this._bounds }; }
    show() { this.showCalls++; this._visible = true; }
    showInactive() { this.showInactiveCalls++; this._visible = true; }
    hide() { this._visible = false; }
    close() {
      if (this._destroyed) return;
      this._destroyed = true;
      this.emit('closed');
    }
    destroy() {
      this.destroyCalls++;
      if (this._destroyed) return;
      this._destroyed = true;
      this.emit('closed');
    }
    loadFile() {
      this.webContents.emit('did-finish-load');
      return Promise.resolve();
    }
  }

  const electronModule = {
    BrowserWindow: MockBrowserWindow,
    ipcMain: {
      handle(ch, fn) { ipcHandlers.set(ch, fn); },
      removeHandler(ch) { ipcHandlers.delete(ch); },
      on(ch, fn) {
        if (!ipcListeners.has(ch)) ipcListeners.set(ch, new Set());
        ipcListeners.get(ch).add(fn);
      },
      removeAllListeners(ch) { ipcListeners.delete(ch); },
    },
    screen: {
      getPrimaryDisplay: () => ({
        id: 1,
        workArea: { x: 0, y: 0, width: 1920, height: 1040 },
      }),
      getDisplayNearestPoint: (pt) => {
        if (pt && pt.x < 0) {
          return { id: 2, workArea: { x: -1920, y: -120, width: 1920, height: 1080 } };
        }
        return { id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
      },
      getCursorScreenPoint: () => ({ x: 960, y: 520 }),
      on(ev, fn) {
        if (!displayListeners.has(ev)) displayListeners.set(ev, new Set());
        displayListeners.get(ev).add(fn);
      },
      removeListener(ev, fn) {
        displayListeners.get(ev)?.delete(fn);
      },
    },
    globalShortcut: {
      register(acc) {
        registeredHotkeys.add(acc);
        return true;
      },
      unregister(acc) {
        registeredHotkeys.delete(acc);
      },
    },
    Menu: {
      buildFromTemplate(tpl) {
        return { tpl, popup() {} };
      },
    },
  };

  return {
    electronModule,
    createdWindows,
    ipcHandlers,
    ipcListeners,
    registeredHotkeys,
    displayListeners,
  };
}

test('MC-1: kinematics, unbiased Fisher-Yates Deck, and negative-coord DisplayGuard', () => {
  assert.equal(clampDt(NaN), 0);
  assert.equal(clampDt(-1), 0);
  assert.equal(clampDt(2.5, 0.05), 0.05);
  assert.deepEqual(vec2.div({ x: 10, y: 20 }, 0), { x: 0, y: 0 });
  assert.deepEqual(vec2.normalize({ x: 0, y: 0 }), { x: 0, y: 0 });
  assert.equal(clamp(NaN, 10, 20), 10);

  const emptyDeck = new Deck(0);
  assert.equal(emptyDeck.next(), -1);
  const singleDeck = new Deck(1);
  assert.equal(singleDeck.next(), 0);
  assert.equal(singleDeck.next(), 0);

  let selfFixedFirst = 0;
  for (let i = 0; i < 600; i += 1) {
    const d = new Deck(4);
    if (d.indices[0] === 0) selfFixedFirst += 1;
  }
  assert.ok(selfFixedFirst > 60 && selfFixedFirst < 250, `Expected unbiased fixed-point rate (~150/600), got ${selfFixedFirst}`);

  const leftMonitor = normalizeWorkArea({ x: -1920, y: -120, width: 1920, height: 1080 });
  const clampedPt = clampPointToWorkArea(-2400, -500, 320, 320, leftMonitor, 8);
  assert.equal(clampedPt.x, -1912);
  assert.equal(clampedPt.y, -112);

  const clampedBounds = clampBoundsToWorkArea({ x: -50, y: 900, width: 320, height: 376 }, leftMonitor, 8);
  assert.equal(clampedBounds.x, -328);
  assert.equal(clampedBounds.y, 576);

  for (const edge of ['left', 'right', 'bottom']) {
    const anchor = pickEdgeSpawnAnchor(edge, 300, 220, leftMonitor, () => 0.5);
    assert.equal(anchor.edge, edge);
    assert.ok(anchor.endBounds.x >= leftMonitor.x && anchor.endBounds.x + 300 <= leftMonitor.x + leftMonitor.width);
    assert.ok(anchor.endBounds.y >= leftMonitor.y && anchor.endBounds.y + 220 <= leftMonitor.y + leftMonitor.height);
  }
});

test('MC-2: exception-isolated PluginBus with frozen snapshots and locked TaskRegistry', () => {
  const bus = createPluginBus();
  let seenBySecond = null;
  let mutatedInFirst = false;

  bus.subscribe('preTick', (snap) => {
    assert.equal(Object.isFrozen(snap), true);
    try { snap.nested.x = 999; } catch { mutatedInFirst = false; }
    if (snap.nested.x === 999) mutatedInFirst = true;
    throw new Error('bad plugin');
  });
  bus.subscribe('preTick', (snap) => {
    seenBySecond = snap.nested.x;
  });

  const res = bus.emit('preTick', { nested: { x: 42 } });
  assert.equal(res.called, 2);
  assert.equal(res.errors, 1);
  assert.equal(seenBySecond, 42);
  assert.equal(mutatedInFirst, false);
  assert.equal(bus.getStats().errorCount, 1);

  const reg = createTaskRegistry();
  const idx0 = reg.register({ id: 'wander', shortName: 'Wander' });
  const idx1 = reg.register({ id: 'fixed_only', canBePickedRandomly: false });
  assert.equal(idx0, 0);
  assert.equal(idx1, 1);
  assert.throws(() => reg.register({ id: 'wander' }), /Duplicate/);
  reg.lock();
  assert.equal(reg.isLocked(), true);
  assert.throws(() => reg.register({ id: 'late' }), /locked/);
  assert.equal(reg.getIndexById('fixed_only'), 1);
  assert.equal(reg.getById('wander').shortName, 'Wander');
  assert.equal(reg.pickRandomId(), 'wander');
  assert.equal(reg.pickRandomId(), 'wander');
});

test('MC-3: Gentle-by-default state sanitization and safe custom asset loader', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mischief-cat-state-'));
  try {
    const def = defaultState();
    assert.equal(def.enabled, false);
    assert.equal(def.mischiefEnabled, false);
    assert.equal(def.realCursorSteal, false);
    assert.equal(def.maxPopups, 3);
    assert.equal(def.sizePx, 180);

    const sanitized = sanitizeState({
      enabled: true,
      mischiefEnabled: false,
      maxPopups: 99,
      mischiefIntervalSec: 3,
      sizePx: 215,
      hatId: 'invalid_hat',
      activeToy: 'invalid_toy',
      nameTag: "Mikan\r\n\x0012345678901234567890",
      nameTagColor: 'javascript:alert(1)',
    });
    assert.equal(sanitized.maxPopups, 6);
    assert.equal(sanitized.mischiefIntervalSec, 15);
    assert.equal(sanitized.sizePx, 220);
    assert.equal(sanitized.hatId, 'none');
    assert.equal(sanitized.activeToy, 'none');
    assert.equal(Array.from(sanitized.nameTag).length, 20);
    assert.equal(sanitized.nameTag.includes('\n'), false);
    assert.equal(sanitized.nameTagColor, '#ff9e44');

    const store = createPetStateStore({ dataDir: tmpDir });
    assert.equal(store.getState().enabled, false);
    store.updateState({ enabled: true, hatId: 'star_beret' });
    store.incrementStat('crumbsEaten', 2);

    const reloaded = createPetStateStore({ dataDir: tmpDir });
    assert.equal(reloaded.getState().enabled, true);
    assert.equal(reloaded.getState().hatId, 'star_beret');
    assert.equal(reloaded.getState().stats.crumbsEaten, 2);

    const customDir = path.join(tmpDir, 'custom');
    fs.mkdirSync(path.join(customDir, 'notes'), { recursive: true });
    fs.mkdirSync(path.join(customDir, 'memes'), { recursive: true });
    fs.writeFileSync(path.join(customDir, 'notes', 'hello.txt'), 'Custom note!\0', 'utf8');
    fs.writeFileSync(path.join(customDir, 'memes', 'cat.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    fs.writeFileSync(path.join(customDir, 'memes', 'too_big.png'), Buffer.alloc(6 * 1024 * 1024, 1));

    const custom = loadCustomAssets(customDir);
    assert.equal(custom.valid, true);
    assert.deepEqual(custom.notes, ['Custom note!']);
    assert.equal(custom.memes.length, 1);
    assert.equal(custom.memes[0].caption, 'cat');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MC-4: PopupPool enforces focusable:false, showInactive(), capacity cap & clean disposal', async () => {
  const mock = createMockElectron();
  const counts = [];
  const pool = createPopupPool({
    electronModule: mock.electronModule,
    preloadPath: path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'electron', 'preload-popup.cjs'),
    popupHtmlPath: path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'renderer', 'popup.html'),
    maxPopups: 2,
    onPopupCountChange: (n) => counts.push(n),
  });

  for (let cycle = 0; cycle < 20; cycle += 1) {
    const slot = pool.acquireSlot();
    await pool.present(slot, { kind: 'note', text: `msg-${cycle}` }, { x: 40 + cycle, y: 40, width: 300, height: 220 });
    if (cycle % 2 === 1) {
      pool.releaseSlot(slot.id);
    }
  }

  assert.equal(mock.createdWindows.length, 2, 'Pool must reuse slots and never exceed maxPopups=2 window creations');
  for (const w of mock.createdWindows) {
    assert.equal(w.opts.focusable, false);
    assert.equal(w.opts.webPreferences.sandbox, true);
    assert.equal(w.opts.webPreferences.contextIsolation, true);
    assert.equal(w.opts.webPreferences.nodeIntegration, false);
    assert.equal(w.showCalls, 0, 'Popup must never call focus-stealing show()');
    assert.ok(w.showInactiveCalls > 0);
  }

  pool.setMaxPopups(1);
  assert.equal(pool.getPoolSize(), 1);
  assert.ok(mock.createdWindows.some((w) => w.destroyCalls > 0));

  pool.disposeAll();
  assert.equal(pool.getPoolSize(), 0);
  assert.equal(pool.getActiveCount(), 0);
  assert.ok(mock.createdWindows.every((w) => w.isDestroyed()));
});

test('MC-5: createMischiefCatPetService Gentle-first guards, Mischief drag/chase, IPC traversal safety & cleanup', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mischief-cat-svc-'));
  const mock = createMockElectron();
  let disabledCalled = 0;

  let svc = null;
  try {
    svc = createMischiefCatPetService({
      electronModule: mock.electronModule,
      dataDir: tmpDir,
      onRequestDisable: () => { disabledCalled += 1; },
    });

    assert.equal(svc.isEnabled(), false);
    assert.equal(svc.getState().mischiefEnabled, false);
    assert.deepEqual(svc.runAutoMischiefCheck(Date.now() + 999999), { triggered: false, reason: 'gentle_or_disabled' });

    await svc.setEnabled(true);
    assert.equal(svc.isEnabled(), true);
    assert.equal(mock.registeredHotkeys.has(BANISH_HOTKEY), true);
    assert.equal(mock.registeredHotkeys.has('Escape'), false);
    assert.equal(mock.createdWindows.length, 1);

    const petWin = mock.createdWindows[0];
    assert.equal(petWin.opts.focusable, false);
    assert.equal(petWin.opts.webPreferences.sandbox, true);
    assert.equal(petWin.opts.webPreferences.nodeIntegration, false);

    // Gentle mode still blocks cursor chase & auto mischief when enabled=true, mischiefEnabled=false
    assert.deepEqual(svc.startCursorChasePrank(), { ok: false, reason: 'blocked_by_mode' });
    assert.deepEqual(svc.runAutoMischiefCheck(Date.now() + 999999), { triggered: false, reason: 'gentle_or_disabled' });

    // Enable Mischief mode -> auto mischief check + dragPopup + cursor prank succeed
    await svc.setConfig({ mischiefEnabled: true, mischiefIntervalSec: 15 });
    const origRandom = Math.random;
    Math.random = () => 0.1;
    try {
      const autoRes = svc.runAutoMischiefCheck(Date.now() + 200000);
      assert.equal(autoRes.triggered, true);
    } finally {
      Math.random = origRandom;
    }

    const noteRes = await svc.dragPopup({ kind: 'note', edge: 'right' });
    const memeRes = await svc.dragPopup({ kind: 'meme', edge: 'left' });
    assert.equal(noteRes.ok, true);
    assert.equal(memeRes.ok, true);
    assert.ok(svc.popupPool.getActiveCount() >= 2);
    assert.deepEqual(svc.startCursorChasePrank(), { ok: true });
    // Manual cursor chase works and transitions cleanly into drag_carry steal pose
    await svc.setConfig({ mischiefEnabled: false });
    assert.deepEqual(svc.startCursorChasePrank({ manual: true }), { ok: true });
    for (let stepIdx = 0; stepIdx < 160 && svc._internal.sim.mode === 'chase_approach'; stepIdx += 1) {
      svc._internal.stepSimulation(0.032);
    }
    assert.equal(svc._internal.sim.mode, 'chase_steal');
    assert.equal(svc._internal.sim.pose, 'drag_carry');
    assert.equal(svc._internal.sim.phantomCursorActive, true);
    assert.ok((svc._internal.sim.modeUntil - Date.now()) <= 2600);
    await svc.setConfig({ mischiefEnabled: true });

    // IPC sprite-bytes traversal defense
    const spriteHandler = mock.ipcHandlers.get('mischief-cat:internal:sprite-bytes');
    assert.equal(await spriteHandler({ sender: { id: 99999 } }, 'idle_sit.png'), null);
    assert.equal(await spriteHandler({ sender: petWin.webContents }, '../package.json'), null);
    assert.equal(await spriteHandler({ sender: petWin.webContents }, '..\\package.json'), null);
    const pngBuf = await spriteHandler({ sender: petWin.webContents }, 'idle_sit.png');
    assert.ok(Buffer.isBuffer(pngBuf) && pngBuf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])));

    // Jail blocks popups + switches pose; crumbs + banish work
    svc.toggleJail(true);
    assert.equal(svc.getState().jailed, true);
    svc._internal?.stepSimulation?.();
    assert.deepEqual(await svc.dragPopup({ kind: 'note' }), { ok: false, reason: 'jailed' });
    svc.feedCrumbs({ x: -800, y: 200 });
    assert.ok(svc.getState().stats.crumbsEaten >= 1);

    assert.equal(svc.clearPopups().cleared > 0, true);
    assert.equal(svc.popupPool.getActiveCount(), 0);

    await svc.banish('unit-test', { immediate: true });
    assert.equal(svc.isEnabled(), false);
    assert.equal(disabledCalled, 1);

    await svc.stop();
    svc = null;
    assert.equal(mock.registeredHotkeys.size, 0);
    assert.equal(mock.ipcHandlers.size, 0);
  } finally {
    try { await svc?.stop?.(); } catch {}
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MC-6: Hub IPC, ExtraPetsCoordinator, 6-pet UI & v0.7.9 modularization guardrails', async () => {
  assert.equal(DEFAULT_HUB_CONFIG.mischiefCatPetEnabled, false);

  const handlers = new Map();
  let hubCfg = { mischiefCatPetEnabled: false };
  const fakeService = {
    enabled: false,
    state: { enabled: false, mischiefEnabled: false, jailed: false, activePopups: 0, customAssetsDir: '' },
    isEnabled() { return this.enabled; },
    getState() { return { ...this.state }; },
    async setEnabled(v) { this.enabled = Boolean(v); this.state.enabled = this.enabled; },
    async setConfig(p) { Object.assign(this.state, p); },
    async dragPopup() {},
    clearPopups() {},
    feedCrumbs() {},
    toggleJail(v) { this.state.jailed = v === undefined ? !this.state.jailed : Boolean(v); },
    meow() {},
    startCursorChasePrank() {},
    async banish() { this.enabled = false; this.state.enabled = false; },
    async stop() {},
  };

  const runtime = initMischiefCatRuntime({
    ipcMain: { handle: (ch, fn) => handlers.set(ch, fn) },
    paths: { rootDir: os.tmpdir(), hubSettingsPath: path.join(os.tmpdir(), 'unused.json'), mischiefCatPetDir: os.tmpdir() },
    trustedHub: (e) => Boolean(e && e.trusted),
    updateHubConfig: (patch) => ({ ...hubCfg, ...patch }),
    getHubCfg: () => hubCfg,
    setHubCfg: (next) => { hubCfg = next; },
    createPetServiceFn: () => fakeService,
  });

  const handler = handlers.get('tools:mischief-cat-action');
  assert.equal(await handler({ trusted: false }, 'toggle', {}), null);
  await handler({ trusted: true }, 'toggle', { enabled: true });
  assert.equal(runtime.isEnabled(), true);
  await handler({ trusted: true }, 'toggleJail', { jailed: true });
  assert.equal(runtime.getState().jailed, true);
  assert.equal(runtime.getTraySigPart(), '1:0:1:0');
  await runtime.stop();

  assert.equal(typeof createExtraPetsCoordinator, 'function');

  const mainLines = fs.readFileSync(path.join(ROOT, 'src-hub', 'main.cjs'), 'utf8').split(/\r?\n/).length;
  const renLines = fs.readFileSync(path.join(ROOT, 'src-hub', 'renderer', 'renderer.cjs'), 'utf8').split(/\r?\n/).length;
  const indexHtml = fs.readFileSync(path.join(ROOT, 'src-hub', 'renderer', 'index.html'), 'utf8');
  const navBtns = (indexHtml.match(/class="nav-btn\b/g) || []).length;

  assert.ok(mainLines < 2800, `src-hub/main.cjs must stay < 2800 lines, got ${mainLines}`);
  assert.ok(renLines < 3700, `src-hub/renderer/renderer.cjs must stay < 3700 lines, got ${renLines}`);
  assert.equal(navBtns, 13, `Hub navigation must remain strictly 13 tabs, got ${navBtns}`);
  assert.ok(indexHtml.includes('id="quick-mischief-cat-pet"'));
  assert.ok(indexHtml.includes('id="mischief-cat-hub-card"'));
  assert.ok(indexHtml.includes('v0.7.9'));

  for (const rel of ['tools/build-installers.cjs', 'tools/lib/stage-app.cjs', 'shared/self-updater.cjs', 'NOTICE.md', 'ASSETS.md']) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(content.includes('Antigravity-MischiefCat-Pet'), `${rel} must include Antigravity-MischiefCat-Pet`);
  }
});

test('MC-7: 22 Nano Banana binary assets exist within caps and all MischiefCat sources pass static redlines', () => {
  const spritesDir = path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'assets', 'sprites');
  for (const file of Object.values(SPRITE_FILES)) {
    const p = path.join(spritesDir, file);
    const buf = fs.readFileSync(p);
    assert.ok(buf.length > 10000 && buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])), `Invalid PNG sprite ${file}`);
  }

  const memesDir = path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'assets', 'memes');
  assert.equal(BUILTIN_MEMES.length, 14);
  assert.ok(BUILTIN_NOTES.length >= 64, `Expected >= 64 notes, got ${BUILTIN_NOTES.length}`);
  assert.ok(fs.existsSync(path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'native', 'MischiefCursorTug.cs')));
  for (const m of BUILTIN_MEMES) {
    const p = path.join(memesDir, m.file);
    const buf = fs.readFileSync(p);
    assert.ok(buf.length <= 150 * 1024, `Meme ${m.file} exceeded 150 KiB cap (${buf.length})`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');
  }

  for (const htmlFile of ['pet.html', 'popup.html']) {
    const html = fs.readFileSync(path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'renderer', htmlFile), 'utf8');
    assert.ok(html.includes("connect-src 'none'"), `${htmlFile} must enforce connect-src 'none' CSP`);
  }

  for (const preloadFile of ['preload-pet.cjs', 'preload-popup.cjs']) {
    const code = fs.readFileSync(path.join(ROOT, 'Antigravity-MischiefCat-Pet', 'electron', preloadFile), 'utf8');
    const reqs = [...code.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
    assert.deepEqual(reqs, ['electron'], `${preloadFile} must only require('electron')`);
  }

  const redlines = [
    ['innerHTML', /\binnerHTML\s*=/],
    ['innerText', /\.\s*innerText\b/],
    ['hasSelector', /:has\(/],
    ['SetCursorPos', /\bSetCursorPos\b/],
    ['GetAsyncKeyState', /\bGetAsyncKeyState\b/],
    ['schtasks', /\bschtasks\b/i],
    ['taskkill', /\btaskkill\b/i],
    ['hoshi', /\bhoshi\b/i],
    ['globalEsc', /globalShortcut\.register\s*\(\s*['"]Escape['"]/i],
  ];

  const scanTargets = [
    path.join(ROOT, 'Antigravity-MischiefCat-Pet'),
    path.join(ROOT, 'src-hub', 'domains', 'mischief-cat-ipc.cjs'),
    path.join(ROOT, 'src-hub', 'domains', 'extra-pets-coordinator.cjs'),
    path.join(ROOT, 'src-hub', 'renderer', 'hub-mischief-cat.cjs'),
  ];

  function walk(target) {
    const st = fs.statSync(target);
    if (st.isDirectory()) {
      for (const e of fs.readdirSync(target)) walk(path.join(target, e));
      return;
    }
    if (!/\.(cjs|js|html|css|json)$/i.test(target)) return;
    const text = fs.readFileSync(target, 'utf8');
    for (const [label, re] of redlines) {
      assert.equal(re.test(text), false, `${path.relative(ROOT, target)} violated static redline ${label}`);
    }
  }
  for (const t of scanTargets) walk(t);
});
