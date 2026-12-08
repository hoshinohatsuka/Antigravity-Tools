// P2 Regression & Guardrail Tests: Cat-Widget & Hachimi-Pet Low-GPU Idle Engine
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const { SettingsManager } = require(path.join(ROOT, 'Antigravity-Cat-Widget/src/domain/settings.cjs'));
const { characterPlacement } = require(path.join(ROOT, 'Antigravity-Cat-Widget/src/domain/host-visibility.cjs'));

test('P2-1: Cat-Widget SettingsManager defaults lowGpuIdle=false (smooth) and supports opt-in power-saver toggle', () => {
  const tmpFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p2-cat-set-')), 'settings.json');
  const sm = new SettingsManager(tmpFile);
  assert.equal(sm.get('lowGpuIdle'), false);
  sm.update({ lowGpuIdle: true });
  assert.equal(new SettingsManager(tmpFile).get('lowGpuIdle'), true);
  sm.update({ lowGpuIdle: false });
  assert.equal(sm.get('lowGpuIdle'), false);
});

test('P2-2: Cat-Widget V072-2 top-edge drag placement & bubbleBelow remain intact with P2 changes', () => {
  const workArea = { x: 0, y: 0, width: 1920, height: 1040 };
  const scale = 220;
  const dim = { width: 300, height: Math.round((scale * 1146) / 1372 + 340) };
  const headPad = dim.height - Math.round((scale * 1146) / 1372);
  // Drag visual head all the way to y = 0 (top of screen) -> window bounds y = 0, artShiftY = -headPad, bubbleBelow = true
  const topPl = characterPlacement(workArea, scale, dim, 400, -headPad);
  assert.equal(topPl.bounds.y, 0);
  assert.equal(topPl.artShiftY, -headPad);
  assert.equal(topPl.bubbleBelow, true);
});

test('P2-3: Cat-Widget renderer enters data-paused after undisturbed idle and wakes immediately on hover or bubble open', async () => {
  const rendererSrc = fs.readFileSync(path.join(ROOT, 'Antigravity-Cat-Widget/src/renderer/renderer.cjs'), 'utf8');

  const elements = new Map();
  const makeEl = (id) => {
    const listeners = new Map();
    const el = {
      id,
      hidden: false,
      inert: false,
      textContent: '',
      src: '',
      dataset: {},
      attributes: new Map(),
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      style: { width: '', transform: '', setProperty() {}, removeProperty() {} },
      addEventListener(ev, fn) { listeners.set(ev, fn); },
      getBoundingClientRect: () => ({ left: 10, top: 10, width: 200, height: 200 }),
      setPointerCapture() {},
      setAttribute(k, v) { this.attributes.set(k, String(v)); },
      getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; },
      hasAttribute(k) { return this.attributes.has(k); },
      removeAttribute(k) { this.attributes.delete(k); },
      closest: (sel) => (sel === '.interactive' && id === 'motion' ? el : null),
      _listeners: listeners,
    };
    elements.set(id, el);
    return el;
  };

  for (const id of [
    'mascot', 'bubble', 'motion', 'quota', 'status-panel', 'context-panel', 'value', 'detail',
    'title', 'meta', 'page', 'state-pill', 'ctx-pill', 'ctx-copy', 'prev', 'next', 'close',
    'toggle', 'settings', 'percent', 'reset', 'fill', 'track', 'percent-week', 'reset-week',
    'fill-week', 'track-week', 'caption', 'status-badge', 'status-elapsed', 'status-today',
    'status-sub', 'ctx-model', 'ctx-percent', 'ctx-track', 'ctx-fill', 'ctx-stats', 'ctx-native',
    'pet-aura-slot', 'pet-furniture-slot', 'pet-badge-slot', 'idle-img',
  ]) {
    makeEl(id);
  }

  let subCb = null;
  const hitCalls = [];
  const winListeners = new Map();
  let fakeNow = 1000;
  const scheduledTimeouts = [];
  let tidSeq = 1;

  const baseSnap = {
    state: 'idle',
    persistentState: 'idle',
    displayScale: 220,
    artShift: 0,
    artShiftY: 0,
    bubbleBelow: false,
    dockSide: '',
    facing: 'left',
    dialogue: { idle: ['喵~'], thinking: ['思考中~'] },
    settings: {
      scale: 220,
      reducedMotion: false,
      lowGpuIdle: true,
      bubbleOn: true,
      bubblePage: 'quota',
      sound: false,
      volume: 0.35,
      easterEggs: true,
      multiDayOn: false,
    },
    ledger: { todayTokens: { total: 0, prompt: 0, cache: 0, output: 0 }, todaySteps: 0 },
    quotaWindows: { fiveHour: 80, weekly: 90 },
    agentActivity: { phase: 'idle', phaseStartedAt: 1000, todayBaseThinkingMs: 0, todayCompletedTurns: 0 },
    context: { online: false },
    cosmetics: {},
    source: { online: true },
  };

  const sandbox = {
    Date: { now: () => fakeNow },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Map,
    Set,
    Promise,
    Image: function () {},
    Audio: function () { return { pause() {}, play: async () => {} }; },
    requestAnimationFrame: (fn) => { fn(); return 1; },
    setTimeout: (fn, ms) => { const id = tidSeq++; scheduledTimeouts.push({ id, fn, due: fakeNow + (ms || 0), cleared: false }); return id; },
    clearTimeout: (id) => { const item = scheduledTimeouts.find((t) => t.id === id); if (item) item.cleared = true; },
    setInterval: () => tidSeq++,
    clearInterval: () => {},
    document: {
      hidden: false,
      images: [],
      getElementById: (id) => elements.get(id) || makeEl(id),
      querySelector: (sel) => (sel === '.agy-frame--idle' ? elements.get('idle-img') : null),
      createElement: () => makeEl('tmp-' + (tidSeq++)),
    },
    window: null,
  };
  sandbox.window = {
    ...sandbox,
    StarPersonality: class { say() { return '喵~'; } reaction() { return null; } },
    addEventListener(ev, fn) { winListeners.set(ev, fn); },
    widgetApi: {
      get: async () => baseSnap,
      save: async () => {},
      command: () => {},
      pointer: async () => ({ moved: false }),
      audio: async () => null,
      hit: (v) => hitCalls.push(v),
      subscribe: (cb) => { subCb = cb; },
      onPose: () => {},
      onPreloadFrames: () => {},
      onForceRepaint: () => {},
      onStep: () => {},
      onComicBubble: () => {},
      onReaction: () => {},
    },
  };

  vm.runInNewContext(rendererSrc, sandbox);
  await new Promise((r) => setImmediate(r));

  // Smooth default (lowGpuIdle: false): never freezes even after long idle
  const mascot = elements.get('mascot');
  const smoothSnap = { ...baseSnap, settings: { ...baseSnap.settings, lowGpuIdle: false } };
  subCb(smoothSnap);
  fakeNow += 10000;
  for (const t of [...scheduledTimeouts]) {
    if (!t.cleared && t.due <= fakeNow) { t.cleared = true; t.fn(); }
  }
  assert.equal(mascot.dataset.lowGpu, 'false');
  assert.equal(mascot.dataset.paused, undefined);

  // Opt-in power saver (lowGpuIdle: true): thinking MUST NOT freeze
  subCb({ ...baseSnap, state: 'thinking', persistentState: 'thinking', settings: { ...baseSnap.settings, lowGpuIdle: true } });
  fakeNow += 8000;
  for (const t of [...scheduledTimeouts]) {
    if (!t.cleared && t.due <= fakeNow) { t.cleared = true; t.fn(); }
  }
  assert.equal(mascot.dataset.lowGpu, 'true');
  assert.equal(mascot.dataset.paused, undefined, 'Thinking state must stay active under power-saver mode');

  // Opt-in power saver in undisturbed idle enters data-paused after 6000ms
  subCb(baseSnap);
  fakeNow += 6500;
  for (const t of [...scheduledTimeouts]) {
    if (!t.cleared && t.due <= fakeNow) { t.cleared = true; t.fn(); }
  }
  assert.equal(mascot.dataset.paused, 'true', 'Mascot must pause animations after 6s undisturbed idle when power-saver enabled');

  // Hovering .interactive wakes mascot immediately (< 1ms)
  winListeners.get('mousemove')({ target: elements.get('motion') });
  assert.equal(mascot.dataset.paused, undefined, 'Hovering mascot must wake animations immediately');
  assert.equal(hitCalls.at(-1), true);

  // Pointerdown wakes immediately without waiting for hover
  elements.get('motion')._listeners.get('pointerdown')({ button: 0, pointerId: 1, clientY: 100, screenX: 10, screenY: 10 });
  assert.equal(mascot.dataset.paused, undefined);
  await elements.get('motion')._listeners.get('pointercancel')();

  // Opening bubble keeps mascot awake even after 8 seconds
  elements.get('toggle').onclick();
  fakeNow += 8000;
  for (const t of [...scheduledTimeouts]) {
    if (!t.cleared && t.due <= fakeNow) { t.cleared = true; t.fn(); }
  }
  assert.equal(mascot.dataset.paused, undefined, 'Open bubble must prevent idle pause');

  // Reverting lowGpuIdle=false disables paused mode completely
  elements.get('close').onclick();
  subCb(smoothSnap);
  fakeNow += 8000;
  for (const t of [...scheduledTimeouts]) {
    if (!t.cleared && t.due <= fakeNow) { t.cleared = true; t.fn(); }
  }
  assert.equal(mascot.dataset.lowGpu, 'false');
  assert.equal(mascot.dataset.paused, undefined);
});

test('P2-4: Hachimi-Pet src-app and plugin electron + rig.js remain byte-identical, obey heartbeat <= 500ms, and drop 480ms lag', () => {
  for (const name of ['preload.cjs', 'pet-service.cjs', 'main.cjs', 'webview2-host.cjs']) {
    const srcA = fs.readFileSync(path.join(ROOT, 'Antigravity-Hachimi-Pet/src-app/electron', name), 'utf8');
    const srcB = fs.readFileSync(path.join(ROOT, 'Antigravity-Hachimi-Pet/plugin/app/electron', name), 'utf8');
    assert.equal(srcA, srcB, `${name} must stay byte-identical between src-app and plugin/app`);
    assert.equal(new RegExp(':ha' + 's\\(').test(srcA), false);
    assert.equal(new RegExp('task' + 'kill', 'i').test(srcA), false);
    if (name === 'pet-service.cjs' || name === 'main.cjs') {
      assert.equal(srcA.includes('lastSentAt > 15000'), false, `${name} must not exceed 1600ms mouseCapture lease`);
      assert.equal(srcA.includes('lastSentAt > 400'), true, `${name} must keep <= 500ms stationary cursor heartbeat`);
    }
    if (name === 'pet-service.cjs') {
      assert.equal(srcA.includes('},480);'), false, 'pet-service must not throttle rAF at 480ms');
      assert.equal(srcA.includes('let lowGpuIdle = options.lowGpuIdle === true;'), true);
    }
  }
  const rigA = fs.readFileSync(path.join(ROOT, 'Antigravity-Hachimi-Pet/src-app/public/coopanion/kit/rig.js'), 'utf8');
  const rigB = fs.readFileSync(path.join(ROOT, 'Antigravity-Hachimi-Pet/plugin/app/dist/coopanion/kit/rig.js'), 'utf8');
  assert.equal(rigA, rigB, 'rig.js must stay byte-identical between src-app and plugin/app');
  const shellCs = fs.readFileSync(path.join(ROOT, 'Antigravity-Hachimi-Pet/src-app/shell-win32/HachimiPetShell.cs'), 'utf8');
  assert.equal(shellCs.includes('}, 480);'), false, 'HachimiPetShell.cs must not contain 480ms throttle');
  assert.equal(shellCs.includes('--low-gpu-idle'), true);
});
