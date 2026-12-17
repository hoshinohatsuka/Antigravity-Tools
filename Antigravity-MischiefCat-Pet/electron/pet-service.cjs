'use strict';

/**
 * @file Native Electron main-process service for Antigravity-MischiefCat-Pet.
 * Clean-room replacement for DesktopGoose:
 * - Zero closed-source binaries, zero SYSTEM tasks, zero registry hacks, zero OS pointer-hijacking or global key-polling APIs.
 * - Default Gentle Companion Mode (enabled=false, mischiefEnabled=false).
 * - Authoritative main-process performance.now() real-dt kinematics, DisplayGuard hotplug clamping,
 *   fixed-capacity PopupPool, exception-isolated plugin bus, and 3-tier non-intrusive banish.
 */

const fs = require('node:fs');
const path = require('node:path');
const {
  clampDt,
  clamp,
  vec2,
  Deck,
  normalizeWorkArea,
  clampPointToWorkArea,
  pickEdgeSpawnAnchor,
} = require('../src/math-engine.cjs');
const { createPluginBus, createTaskRegistry } = require('../src/plugin-bus.cjs');
const {
  SPRITE_FILES,
  BUILTIN_NOTES,
  BUILTIN_MEMES,
  loadCustomAssets,
} = require('../src/builtin-content.cjs');
const { createPetStateStore } = require('../src/pet-state.cjs');
const { spawn } = require('node:child_process');
const { createPopupPool } = require('./popup-pool.cjs');

const WINDOW_SIZE = 320;
const SAFE_SPRITE_RE = /^[a-z0-9_.-]+\.(png|webp)$/i;
const BANISH_HOTKEY = 'Alt+Shift+E';

function easeOutCubic(t) {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

function createMischiefCatPetService(options = {}) {
  const getElectron = () => options.electronModule || require('electron');
  const dataDir = options.dataDir || path.join(process.cwd(), 'mischief-cat-data');
  const assetsDir = options.assetsDir || path.resolve(__dirname, '../assets');
  const tugHelperPath = options.tugHelperPath || path.resolve(__dirname, '../native/MischiefCursorTug.exe');
  const preloadPetPath = options.preloadPetPath || path.join(__dirname, 'preload-pet.cjs');
  const preloadPopupPath = options.preloadPopupPath || path.join(__dirname, 'preload-popup.cjs');
  const petHtmlPath = options.petHtmlPath || path.resolve(__dirname, '../renderer/pet.html');
  const popupHtmlPath = options.popupHtmlPath || path.resolve(__dirname, '../renderer/popup.html');

  const onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : () => {};
  const onRequestDisable = typeof options.onRequestDisable === 'function' ? options.onRequestDisable : () => {};

  const stateStore = createPetStateStore({ dataDir });
  const pluginBus = createPluginBus();
  const taskRegistry = createTaskRegistry();
  taskRegistry.register({ id: 'wander', shortName: 'Gentle Roaming', canBePickedRandomly: true });
  taskRegistry.register({ id: 'idle_nap', shortName: 'Cozy Rest', canBePickedRandomly: true });
  taskRegistry.register({ id: 'chase_cursor', shortName: 'Cursor Chase Prank', canBePickedRandomly: false });
  taskRegistry.register({ id: 'drag_popup', shortName: 'Edge Drag Popup', canBePickedRandomly: false });
  taskRegistry.register({ id: 'eat_crumbs', shortName: 'Eat Fish Crumbs', canBePickedRandomly: false });
  taskRegistry.lock();
  pluginBus.emit('postModsLoaded', { taskIds: taskRegistry.getAllIds() });

  // Cached task IDs resolved once at startup (never per-frame)
  const TASK_IDX = Object.freeze({
    wander: taskRegistry.getIndexById('wander'),
    idle_nap: taskRegistry.getIndexById('idle_nap'),
    chase_cursor: taskRegistry.getIndexById('chase_cursor'),
    drag_popup: taskRegistry.getIndexById('drag_popup'),
    eat_crumbs: taskRegistry.getIndexById('eat_crumbs'),
  });

  const noteDeck = new Deck(BUILTIN_NOTES.length);
  const memeDeck = new Deck(BUILTIN_MEMES.length);
  let customCache = { dir: '', notes: [], memes: [], noteDeck: new Deck(0), memeDeck: new Deck(0), loadedAt: 0 };

  let petWin = null;
  let ipcRegistered = false;
  let tickTimer = null;
  let banishTimer = null;
  let lastTickMs = 0;
  let lastMischiefAt = Date.now();
  let displayListenerAttached = false;
  let hotkeyRegistered = false;
  let lastBroadcastPose = '';
  let cachedStateSnapshot = stateStore.getState();
  let tugProc = null;

  function stopTugHelper() {
    if (!tugProc) return;
    try {
      if (tugProc.stdin && !tugProc.stdin.destroyed) {
        tugProc.stdin.write('{"cmd":"quit"}\n');
      }
    } catch {}
    try { tugProc.kill(); } catch {}
    tugProc = null;
  }

  function ensureTugHelper() {
    if (process.platform !== 'win32') return null;
    if (tugProc && !tugProc.killed) return tugProc;
    if (!fs.existsSync(tugHelperPath)) return null;
    try {
      tugProc = spawn(tugHelperPath, ['--parent-pid', String(process.pid)], {
        stdio: ['pipe', 'ignore', 'ignore'],
        windowsHide: true,
      });
      tugProc.on('exit', () => { tugProc = null; });
      tugProc.on('error', () => { tugProc = null; });
      return tugProc;
    } catch {
      tugProc = null;
      return null;
    }
  }

  function sendTugPointDip(dipX, dipY) {
    const proc = ensureTugHelper();
    if (!proc || !proc.stdin || proc.stdin.destroyed) return false;
    let px = Math.round(dipX);
    let py = Math.round(dipY);
    try {
      const ptPhys = getScreen()?.dipToScreenPoint?.({ x: px, y: py });
      if (ptPhys && Number.isFinite(ptPhys.x) && Number.isFinite(ptPhys.y)) {
        px = Math.round(ptPhys.x);
        py = Math.round(ptPhys.y);
      }
    } catch {}
    try {
      proc.stdin.write(`${JSON.stringify({ cmd: 'tug', x: px, y: py })}\n`);
      return true;
    } catch {
      return false;
    }
  }

  // Live simulation runtime state (DIP logical coordinates in desktop space)
  const sim = {
    x: 420,
    y: 420,
    vx: 0,
    vy: 0,
    facingRight: true,
    pose: 'idle_sit',
    bubbleText: '',
    bubbleUntil: 0,
    mode: 'idle', // 'idle' | 'wander' | 'drag_popup' | 'chase_approach' | 'chase_steal' | 'crumbs' | 'toy' | 'user_drag' | 'angry'
    modeUntil: 0,
    targetX: 420,
    targetY: 420,
    dragUserOffset: null,
    dragLastPoint: null,
    shakeEnergy: 0,
    edgeDrag: null,
    phantomCursorActive: false,
    manualChase: false,
    stealSession: null,
    ball: { x: 480, y: 400, vx: 170, vy: 130 },
    walkPhase: 0,
    lastPawAt: 0,
    pendingCommand: null,
  };

  function getScreen() {
    try { return getElectron()?.screen || null; } catch { return null; }
  }

  function resolvePrimaryWorkArea() {
    const scr = getScreen();
    try {
      const d = scr?.getPrimaryDisplay?.();
      if (d?.workArea) return normalizeWorkArea(d.workArea);
    } catch {}
    return { x: 0, y: 0, width: 1280, height: 720 };
  }

  function resolveNearestWorkArea(pt) {
    const scr = getScreen();
    try {
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        const d = scr?.getDisplayNearestPoint?.({ x: Math.round(pt.x), y: Math.round(pt.y) });
        if (d?.workArea) return normalizeWorkArea(d.workArea);
      }
    } catch {}
    return resolvePrimaryWorkArea();
  }

  function getCustomBank() {
    const st = stateStore.getState();
    const dir = st.customAssetsDir || '';
    if (!dir) {
      customCache = { dir: '', notes: [], memes: [], noteDeck: new Deck(0), memeDeck: new Deck(0), loadedAt: 0 };
      return customCache;
    }
    if (customCache.dir === dir && Date.now() - customCache.loadedAt < 10000) {
      return customCache;
    }
    const loaded = loadCustomAssets(dir);
    customCache = {
      dir,
      notes: loaded.notes,
      memes: loaded.memes,
      noteDeck: new Deck(loaded.notes.length),
      memeDeck: new Deck(loaded.memes.length),
      loadedAt: Date.now(),
    };
    return customCache;
  }

  const popupPool = createPopupPool({
    getElectron,
    preloadPath: preloadPopupPath,
    popupHtmlPath,
    maxPopups: cachedStateSnapshot.maxPopups,
    onPopupCountChange: () => {
      pushStateSnapshot();
    },
  });

  function sendToPet(channel, payload) {
    if (!petWin || petWin.isDestroyed()) return;
    try { petWin.webContents?.send(channel, payload); } catch {}
  }

  function getSnapshot() {
    const st = stateStore.getState();
    return {
      ...st,
      windowActive: Boolean(petWin && !petWin.isDestroyed()),
      activePopups: popupPool.getActiveCount(),
      maxPoolSlots: popupPool.getPoolSize(),
      sim: {
        x: Math.round(sim.x),
        y: Math.round(sim.y),
        pose: sim.pose,
        facingRight: sim.facingRight,
        mode: sim.mode,
        phantomCursorActive: sim.phantomCursorActive,
        bubbleText: Date.now() < sim.bubbleUntil ? sim.bubbleText : '',
        ball: st.activeToy === 'ball' ? { x: Math.round(sim.ball.x), y: Math.round(sim.ball.y) } : null,
      },
      pluginStats: pluginBus.getStats(),
      assetsReady: fs.existsSync(path.join(assetsDir, 'sprites', 'idle_sit.png')),
    };
  }

  function pushStateSnapshot() {
    const snap = getSnapshot();
    cachedStateSnapshot = snap;
    sendToPet('mischief-cat:internal:state', snap);
    try { onStateChange(snap); } catch {}
    return snap;
  }

  function sayBubble(text, durMs = 3400) {
    sim.bubbleText = String(text || '').slice(0, 140);
    sim.bubbleUntil = Date.now() + Math.max(800, durMs);
    sendToPet('mischief-cat:internal:command', {
      cmd: 'bubble',
      text: sim.bubbleText,
      durationMs: durMs,
    });
  }

  function emitSfx(kind) {
    if (!stateStore.getState().soundEnabled) return;
    sendToPet('mischief-cat:internal:command', { cmd: 'sfx', kind: String(kind || 'meow') });
  }

  function clampAllToDisplay() {
    const curWa = resolveNearestWorkArea({ x: sim.x + WINDOW_SIZE / 2, y: sim.y + WINDOW_SIZE / 2 });
    const clamped = clampPointToWorkArea(sim.x, sim.y, WINDOW_SIZE, WINDOW_SIZE, curWa, 4);
    sim.x = clamped.x;
    sim.y = clamped.y;
    if (petWin && !petWin.isDestroyed()) {
      try { petWin.setPosition(sim.x, sim.y); } catch {}
    }
    popupPool.clampActiveToWorkArea(curWa);
  }

  function onDisplayMetricsChanged() {
    clampAllToDisplay();
    pushStateSnapshot();
  }

  function attachDisplayWatchers() {
    if (displayListenerAttached) return;
    const scr = getScreen();
    if (!scr || typeof scr.on !== 'function') return;
    scr.on('display-metrics-changed', onDisplayMetricsChanged);
    scr.on('display-removed', onDisplayMetricsChanged);
    displayListenerAttached = true;
  }

  function detachDisplayWatchers() {
    if (!displayListenerAttached) return;
    const scr = getScreen();
    if (scr && typeof scr.removeListener === 'function') {
      try { scr.removeListener('display-metrics-changed', onDisplayMetricsChanged); } catch {}
      try { scr.removeListener('display-removed', onDisplayMetricsChanged); } catch {}
    }
    displayListenerAttached = false;
  }

  function registerBanishHotkey() {
    if (hotkeyRegistered) return;
    const gs = getElectron()?.globalShortcut;
    if (!gs || typeof gs.register !== 'function') return;
    try {
      hotkeyRegistered = Boolean(gs.register(BANISH_HOTKEY, () => {
        clearPopups();
        sayBubble('星尘一键清场干净啦喵！', 2200);
        emitSfx('confetti');
      }));
    } catch {
      hotkeyRegistered = false;
    }
  }

  function unregisterBanishHotkey() {
    if (!hotkeyRegistered) return;
    const gs = getElectron()?.globalShortcut;
    try { gs?.unregister?.(BANISH_HOTKEY); } catch {}
    hotkeyRegistered = false;
  }

  function isFromTrustedPetOrPopup(event) {
    const id = event?.sender?.id;
    if (!id) return false;
    if (petWin && !petWin.isDestroyed() && petWin.webContents?.id === id) return true;
    return popupPool.isPoolSender(id);
  }

  function isFromTrustedPetOnly(event) {
    const id = event?.sender?.id;
    return Boolean(id && petWin && !petWin.isDestroyed() && petWin.webContents?.id === id);
  }

  function readSpriteBytes(fileName) {
    const clean = path.basename(String(fileName || ''));
    if (!SAFE_SPRITE_RE.test(clean)) return null;
    const rootDir = path.resolve(assetsDir, 'sprites');
    const target = path.resolve(rootDir, clean);
    const rel = path.relative(rootDir, target);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
    try {
      return fs.readFileSync(target);
    } catch {
      return null;
    }
  }

  function readMemeDataUrl(absOrBuiltInFile) {
    const target = path.isAbsolute(absOrBuiltInFile)
      ? absOrBuiltInFile
      : path.resolve(assetsDir, 'memes', path.basename(String(absOrBuiltInFile || '')));
    try {
      const buf = fs.readFileSync(target);
      const ext = path.extname(target).toLowerCase().replace('.', '');
      const mime = ext === 'png' ? 'image/png' : ext === 'gif' ? 'image/gif' : (ext === 'jpg' || ext === 'jpeg') ? 'image/jpeg' : 'image/webp';
      return `data:${mime};base64,${buf.toString('base64')}`;
    } catch {
      return '';
    }
  }

  function pickNextNoteText() {
    const custom = getCustomBank();
    if (custom.notes.length > 0 && Math.random() < 0.55) {
      const idx = custom.noteDeck.next();
      if (idx >= 0 && custom.notes[idx]) return custom.notes[idx];
    }
    const idx = noteDeck.next();
    return BUILTIN_NOTES[idx >= 0 ? idx : 0];
  }

  function pickNextMemePayload() {
    const custom = getCustomBank();
    if (custom.memes.length > 0 && Math.random() < 0.55) {
      const idx = custom.memeDeck.next();
      const item = idx >= 0 ? custom.memes[idx] : null;
      if (item) {
        const imageDataUrl = readMemeDataUrl(item.absPath);
        if (imageDataUrl) return { kind: 'meme', caption: item.caption, imageDataUrl };
      }
    }
    const idx = memeDeck.next();
    const item = BUILTIN_MEMES[idx >= 0 ? idx : 0];
    return {
      kind: 'meme',
      caption: item.caption,
      imageDataUrl: readMemeDataUrl(item.file),
    };
  }

  async function dragPopup(opts = {}) {
    const st = stateStore.getState();
    if (st.jailed) {
      sayBubble('喵呜！本猫现在还蹲在纸箱里，叼不到弹窗呢 📦', 2400);
      return { ok: false, reason: 'jailed' };
    }
    const slot = popupPool.acquireSlot();
    if (!slot) return { ok: false, reason: 'no_slot' };

    const kind = opts.kind === 'meme' || opts.kind === 'note'
      ? opts.kind
      : (Math.random() < 0.5 ? 'meme' : 'note');

    const payload = kind === 'meme'
      ? pickNextMemePayload()
      : { kind: 'note', title: '🍊 小橘猫便签', text: pickNextNoteText() };

    const popupW = kind === 'meme' ? 320 : 300;
    const popupH = kind === 'meme' ? 376 : 220;
    const scr = getScreen();
    const cursor = (() => {
      try { return scr?.getCursorScreenPoint?.(); } catch { return null; }
    })();
    const anchorWa = resolveNearestWorkArea(cursor || { x: sim.x + WINDOW_SIZE / 2, y: sim.y + WINDOW_SIZE / 2 });
    const edges = ['right', 'left', 'bottom'];
    const edge = opts.edge && edges.includes(opts.edge) ? opts.edge : edges[Math.floor(Math.random() * edges.length)];
    const plan = pickEdgeSpawnAnchor(edge, popupW, popupH, anchorWa);

    const presented = await popupPool.present(slot, payload, plan.startBounds);
    if (!presented || !stateStore.getState().enabled || stateStore.getState().jailed) {
      popupPool.releaseSlot(slot.id);
      return { ok: false, reason: 'cancelled' };
    }

    sim.mode = 'drag_popup';
    sim.pose = 'drag_carry';
    sim.phantomCursorActive = false;
    sim.edgeDrag = {
      slotId: slot.id,
      edge: plan.edge,
      startBounds: plan.startBounds,
      endBounds: plan.endBounds,
      catAnchorOffset: plan.catAnchorOffset,
      elapsed: 0,
      duration: 1.05,
      workArea: anchorWa,
      kind,
    };
    sim.x = plan.startBounds.x + plan.catAnchorOffset.x;
    sim.y = plan.startBounds.y + plan.catAnchorOffset.y;
    sim.facingRight = plan.edge === 'left';
    emitSfx(kind === 'meme' ? 'mischief' : 'meow');
    sayBubble(kind === 'meme' ? '哼哼~ 给你从宇宙边缘叼来一张程序员好图！' : '快看本橘写的便利贴喵~', 2800);
    pushStateSnapshot();
    return { ok: true, slotId: slot.id, kind };
  }

  function startCursorChasePrank(opts = {}) {
    const st = stateStore.getState();
    const isManual = Boolean(opts && opts.manual);
    if ((!isManual && !st.mischiefEnabled) || st.doNotDisturb || st.jailed) {
      return { ok: false, reason: 'blocked_by_mode' };
    }
    sim.mode = 'chase_approach';
    sim.manualChase = isManual;
    sim.stealSession = null;
    sim.modeUntil = Date.now() + 5000;
    sim.pose = 'run_pounce';
    sim.phantomCursorActive = false;
    emitSfx('mischief');
    sayBubble('瞄准你的鼠标光标！冲鸭——🐾', 2400);
    pushStateSnapshot();
    return { ok: true };
  }

  function clearPopups() {
    const count = popupPool.clearAll();
    if (sim.mode === 'drag_popup') {
      sim.edgeDrag = null;
      sim.mode = 'idle';
      sim.pose = stateStore.getState().jailed ? 'box_peek' : 'idle_sit';
    }
    pushStateSnapshot();
    return { ok: true, cleared: count };
  }

  function feedCrumbs(pt) {
    const scr = getScreen();
    const wa = resolveNearestWorkArea(pt || { x: sim.x + WINDOW_SIZE / 2, y: sim.y + WINDOW_SIZE / 2 });
    let tx = pt && Number.isFinite(pt.x) ? pt.x : NaN;
    let ty = pt && Number.isFinite(pt.y) ? pt.y : NaN;
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) {
      try {
        const cur = scr?.getCursorScreenPoint?.();
        if (cur) { tx = cur.x; ty = cur.y; }
      } catch {}
    }
    if (!Number.isFinite(tx)) tx = wa.x + wa.width * 0.5;
    if (!Number.isFinite(ty)) ty = wa.y + wa.height * 0.55;

    const clamped = clampPointToWorkArea(tx - WINDOW_SIZE / 2, ty - WINDOW_SIZE * 0.6, WINDOW_SIZE, WINDOW_SIZE, wa, 8);
    sim.phantomCursorActive = false;
    sim.edgeDrag = null;
    sim.mode = 'crumbs';
    sim.modeUntil = Date.now() + 6500;
    sim.targetX = clamped.x;
    sim.targetY = clamped.y;
    sim.pose = stateStore.getState().jailed ? 'box_peek' : 'run_pounce';

    sendToPet('mischief-cat:internal:command', {
      cmd: 'crumbs',
      targetDx: clamped.x - sim.x,
      targetDy: clamped.y - sim.y,
    });
    if (stateStore.getState().jailed) {
      stateStore.incrementStat('crumbsEaten', 1);
      emitSfx('nom');
      sayBubble('隔着纸箱也闻到小鱼干香啦~ 吧唧吧唧 🐟', 2800);
      sim.mode = 'idle';
    } else {
      emitSfx('meow');
      sayBubble('哇！星光小鱼干！！冲过去贴贴干饭 🐟', 2500);
    }
    pushStateSnapshot();
    return { ok: true };
  }

  function runAutoMischiefCheck(nowMs = Date.now()) {
    const st = stateStore.getState();
    if (!st.enabled || !st.mischiefEnabled || st.doNotDisturb || st.jailed || st.activeToy === 'bed') {
      return { triggered: false, reason: 'gentle_or_disabled' };
    }
    if (!['idle', 'wander', 'toy'].includes(sim.mode)) {
      return { triggered: false, reason: 'busy' };
    }
    if (nowMs - lastMischiefAt < st.mischiefIntervalSec * 1000) {
      return { triggered: false, reason: 'cooldown' };
    }
    lastMischiefAt = nowMs;
    if (Math.random() < 0.65) {
      void dragPopup({});
      return { triggered: true, kind: 'popup' };
    }
    startCursorChasePrank();
    return { triggered: true, kind: 'cursor_chase' };
  }

  function stepSimulation(forcedDt = null) {
    const st = stateStore.getState();
    if (!st.enabled) return;

    const nowMs = Date.now();
    const perfNow = typeof performance !== 'undefined' && performance.now ? performance.now() : nowMs;
    const rawDt = Number.isFinite(forcedDt) && forcedDt > 0
      ? forcedDt
      : (lastTickMs > 0 ? (perfNow - lastTickMs) / 1000 : 0.032);
    lastTickMs = perfNow;
    const dt = clampDt(rawDt, 0.05);
    const curWa = resolveNearestWorkArea({ x: sim.x + WINDOW_SIZE / 2, y: sim.y + WINDOW_SIZE / 2 });

    pluginBus.emit('preTick', {
      dt,
      x: sim.x,
      y: sim.y,
      pose: sim.pose,
      mode: sim.mode,
      mischiefEnabled: st.mischiefEnabled,
      taskIndex: TASK_IDX[sim.mode === 'drag_popup' ? 'drag_popup' : sim.mode === 'crumbs' ? 'eat_crumbs' : sim.mode.startsWith('chase') ? 'chase_cursor' : 'wander'] ?? 0,
    });

    if (st.jailed) {
      sim.mode = 'idle';
      sim.pose = 'box_peek';
      sim.phantomCursorActive = false;
      sim.vx = 0;
      sim.vy = 0;
    } else if (sim.mode === 'user_drag') {
      sim.pose = sim.shakeEnergy > 1.8 ? 'angry_puffed' : 'drag_carry';
      sim.shakeEnergy = Math.max(0, sim.shakeEnergy - dt * 2.2);
    } else if (sim.mode === 'angry' && nowMs < sim.modeUntil) {
      sim.pose = 'angry_puffed';
    } else if (sim.mode === 'drag_popup' && sim.edgeDrag) {
      const ed = sim.edgeDrag;
      ed.elapsed += dt;
      const p = easeOutCubic(ed.elapsed / ed.duration);
      const bx = Math.round(ed.startBounds.x + (ed.endBounds.x - ed.startBounds.x) * p);
      const by = Math.round(ed.startBounds.y + (ed.endBounds.y - ed.startBounds.y) * p);
      popupPool.setSlotBounds(ed.slotId, { x: bx, y: by, width: ed.endBounds.width, height: ed.endBounds.height });
      const catPos = clampPointToWorkArea(
        bx + ed.catAnchorOffset.x,
        by + ed.catAnchorOffset.y,
        WINDOW_SIZE,
        WINDOW_SIZE,
        ed.workArea,
        0
      );
      sim.x = catPos.x;
      sim.y = catPos.y;
      sim.pose = 'drag_carry';
      if (petWin && !petWin.isDestroyed()) {
        try { petWin.setPosition(sim.x, sim.y); } catch {}
      }
      if (ed.elapsed >= ed.duration) {
        sim.edgeDrag = null;
        sim.mode = 'idle';
        sim.modeUntil = nowMs + 2200;
        sim.pose = 'idle_sit';
        stateStore.incrementStat('popupsDragged', 1);
        pushStateSnapshot();
      }
    } else if (sim.mode === 'chase_approach' || sim.mode === 'chase_steal') {
      if ((!sim.manualChase && !st.mischiefEnabled) || st.doNotDisturb) {
        stopTugHelper();
        sim.manualChase = false;
        sim.stealSession = null;
        sim.phantomCursorActive = false;
        sim.mode = 'idle';
        sim.pose = 'idle_sit';
      } else if (sim.mode === 'chase_approach') {
        let cur = null;
        try { cur = getScreen()?.getCursorScreenPoint?.(); } catch {}
        if (!cur || nowMs >= sim.modeUntil) {
          sim.manualChase = false;
          sim.mode = 'idle';
          sim.pose = 'idle_sit';
        } else {
          const approachWa = resolveNearestWorkArea(cur);
          sim.chaseWorkArea = approachWa;
          const clampedTarget = clampPointToWorkArea(
            cur.x - WINDOW_SIZE * 0.5,
            cur.y - WINDOW_SIZE * 0.58,
            WINDOW_SIZE,
            WINDOW_SIZE,
            approachWa,
            4
          );
          const dVec = vec2.sub(clampedTarget, { x: sim.x, y: sim.y });
          const dist = vec2.mag(dVec);
          if (dist < 52) {
            sim.mode = 'chase_steal';
            sim.modeUntil = nowMs + 2500;
            sim.pose = 'drag_carry';
            sim.phantomCursorActive = true;
            sim.stealSession = {
              startedAt: nowMs,
              releasedEarly: false,
              lastPulledDip: null,
            };
            const farLeft = cur.x > approachWa.x + approachWa.width * 0.5;
            const stealRawX = farLeft ? approachWa.x + 24 : approachWa.x + approachWa.width - WINDOW_SIZE - 24;
            const stealRawY = cur.y > approachWa.y + approachWa.height * 0.5
              ? approachWa.y + 32
              : approachWa.y + approachWa.height - WINDOW_SIZE - 32;
            const clampedSteal = clampPointToWorkArea(stealRawX, stealRawY, WINDOW_SIZE, WINDOW_SIZE, approachWa, 8);
            sim.targetX = clampedSteal.x;
            sim.targetY = clampedSteal.y;
            stateStore.incrementStat('cursorPranks', 1);
            emitSfx('mischief');
            const realModeActive = process.platform === 'win32' && st.mischiefEnabled && st.realCursorSteal;
            sayBubble(
              realModeActive
                ? '桀桀桀~ 真·叼住你的鼠标啦（2.5 秒自动松口或甩开即脱困！）🐾'
                : '桀桀桀~ 本喵把你的光标叼跑啦！（真鼠标依然能用喵）',
              2800
            );
            pushStateSnapshot();
          } else {
            const dir = vec2.normalize(dVec);
            const speed = 680;
            const nx = sim.x + dir.x * speed * dt;
            const ny = sim.y + dir.y * speed * dt;
            const nextPos = clampPointToWorkArea(nx, ny, WINDOW_SIZE, WINDOW_SIZE, approachWa, 0);
            sim.x = nextPos.x;
            sim.y = nextPos.y;
            if (Math.abs(dir.x) > 0.05) sim.facingRight = dir.x >= 0;
            sim.pose = 'run_pounce';
          }
        }
      } else {
        // 'chase_steal' sprinting away holding cursor (<= 2.5s hard cap)
        const dVec = vec2.sub({ x: sim.targetX, y: sim.targetY }, { x: sim.x, y: sim.y });
        const dist = vec2.mag(dVec);
        if (dist > 14) {
          const dir = vec2.normalize(dVec);
          const nx = sim.x + dir.x * 460 * dt;
          const ny = sim.y + dir.y * 460 * dt;
          const nextPos = clampPointToWorkArea(nx, ny, WINDOW_SIZE, WINDOW_SIZE, curWa, 4);
          sim.x = nextPos.x;
          sim.y = nextPos.y;
          if (Math.abs(dir.x) > 0.05) sim.facingRight = dir.x >= 0;
        }
        sim.pose = 'drag_carry';

        const ss = sim.stealSession;
        if (
          process.platform === 'win32' &&
          st.mischiefEnabled &&
          st.realCursorSteal &&
          ss &&
          !ss.releasedEarly &&
          nowMs - ss.startedAt <= 2500
        ) {
          let cur = null;
          try { cur = getScreen()?.getCursorScreenPoint?.(); } catch {}
          if (cur) {
            if (
              ss.lastPulledDip &&
              Math.hypot(cur.x - ss.lastPulledDip.x, cur.y - ss.lastPulledDip.y) > 42
            ) {
              ss.releasedEarly = true;
              stopTugHelper();
              sayBubble('哎呀！力气好大，被两脚兽甩开啦~ 🐾', 2000);
            } else {
              const mouthX = sim.x + (sim.facingRight ? WINDOW_SIZE * 0.62 : WINDOW_SIZE * 0.38);
              const mouthY = sim.y + WINDOW_SIZE * 0.64;
              const dx = mouthX - cur.x;
              const dy = mouthY - cur.y;
              const mag = Math.hypot(dx, dy);
              if (mag > 4) {
                const pullDist = Math.min(mag * 0.32, 34);
                const nextDip = {
                  x: Math.round(cur.x + (dx / mag) * pullDist),
                  y: Math.round(cur.y + (dy / mag) * pullDist),
                };
                if (sendTugPointDip(nextDip.x, nextDip.y)) {
                  ss.lastPulledDip = nextDip;
                }
              }
            }
          }
        }

        if (nowMs >= sim.modeUntil) {
          stopTugHelper();
          sim.phantomCursorActive = false;
          sim.manualChase = false;
          sim.stealSession = null;
          sim.mode = 'idle';
          sim.modeUntil = nowMs + 2600;
          sim.pose = 'idle_sit';
          sayBubble('还给你还给你，小橘今天大丰收喵~ ✨', 2400);
          pushStateSnapshot();
        }
      }
    } else if (sim.mode === 'crumbs') {
      const dVec = vec2.sub({ x: sim.targetX, y: sim.targetY }, { x: sim.x, y: sim.y });
      const dist = vec2.mag(dVec);
      if (dist <= 16 || nowMs >= sim.modeUntil) {
        sim.mode = 'idle';
        sim.modeUntil = nowMs + 2600;
        sim.pose = 'idle_sit';
        stateStore.incrementStat('crumbsEaten', 1);
        emitSfx('nom');
        sayBubble('啊呜！小鱼干真脆真好吃~（幸福蹭蹭）🐟', 2800);
        pushStateSnapshot();
      } else {
        const dir = vec2.normalize(dVec);
        sim.x += dir.x * 260 * dt;
        sim.y += dir.y * 260 * dt;
        if (Math.abs(dir.x) > 0.05) sim.facingRight = dir.x >= 0;
        sim.pose = 'run_pounce';
      }
    } else if (st.activeToy === 'bed') {
      const bedPos = clampPointToWorkArea(
        curWa.x + curWa.width - WINDOW_SIZE - 40,
        curWa.y + curWa.height - WINDOW_SIZE - 24,
        WINDOW_SIZE,
        WINDOW_SIZE,
        curWa,
        4
      );
      const dVec = vec2.sub(bedPos, { x: sim.x, y: sim.y });
      if (vec2.mag(dVec) > 12) {
        const dir = vec2.normalize(dVec);
        sim.x += dir.x * 135 * dt;
        sim.y += dir.y * 135 * dt;
        if (Math.abs(dir.x) > 0.05) sim.facingRight = dir.x >= 0;
        sim.walkPhase += dt * 4.5;
        sim.pose = Math.floor(sim.walkPhase) % 2 === 0 ? 'walk_1' : 'walk_2';
      } else {
        sim.pose = 'nap_sleep';
      }
    } else if (st.activeToy === 'ball' || st.activeToy === 'stick' || st.activeToy === 'laser') {
      if (st.activeToy === 'ball') {
        sim.ball.x += sim.ball.vx * dt;
        sim.ball.y += sim.ball.vy * dt;
        const minBx = curWa.x + 28;
        const maxBx = curWa.x + curWa.width - 28;
        const minBy = curWa.y + 28;
        const maxBy = curWa.y + curWa.height - 28;
        if (sim.ball.x <= minBx || sim.ball.x >= maxBx) sim.ball.vx = -sim.ball.vx;
        if (sim.ball.y <= minBy || sim.ball.y >= maxBy) sim.ball.vy = -sim.ball.vy;
        sim.ball.x = clamp(sim.ball.x, minBx, maxBx);
        sim.ball.y = clamp(sim.ball.y, minBy, maxBy);
        sim.targetX = sim.ball.x - WINDOW_SIZE * 0.5;
        sim.targetY = sim.ball.y - WINDOW_SIZE * 0.55;
      } else if (st.activeToy === 'laser') {
        try {
          const cur = getScreen()?.getCursorScreenPoint?.();
          if (cur) {
            sim.targetX = cur.x - WINDOW_SIZE * 0.5;
            sim.targetY = cur.y - WINDOW_SIZE * 0.55;
          }
        } catch {}
      } else if (nowMs >= sim.modeUntil) {
        sim.modeUntil = nowMs + 3400;
        sim.targetX = curWa.x + Math.random() * Math.max(40, curWa.width - WINDOW_SIZE);
        sim.targetY = curWa.y + Math.random() * Math.max(40, curWa.height - WINDOW_SIZE);
      }

      const dVec = vec2.sub({ x: sim.targetX, y: sim.targetY }, { x: sim.x, y: sim.y });
      const dist = vec2.mag(dVec);
      if (dist > 22) {
        const dir = vec2.normalize(dVec);
        const speed = st.activeToy === 'laser' ? 230 : 210;
        sim.x += dir.x * speed * dt;
        sim.y += dir.y * speed * dt;
        if (Math.abs(dir.x) > 0.05) sim.facingRight = dir.x >= 0;
        sim.pose = dist > 90 ? 'run_pounce' : (Math.floor((sim.walkPhase += dt * 6)) % 2 === 0 ? 'walk_1' : 'walk_2');
      } else {
        if (st.activeToy === 'ball') {
          sim.ball.vx = (Math.random() < 0.5 ? -1 : 1) * (160 + Math.random() * 140);
          sim.ball.vy = (Math.random() < 0.5 ? -1 : 1) * (120 + Math.random() * 130);
          emitSfx('pat');
        }
        sim.pose = 'idle_sit';
      }
    } else {
      // Gentle default idle <-> wander
      if (nowMs >= sim.modeUntil) {
        if (sim.mode === 'wander') {
          sim.mode = 'idle';
          sim.modeUntil = nowMs + 2600 + Math.random() * 3400;
          sim.pose = 'idle_sit';
        } else {
          sim.mode = 'wander';
          sim.modeUntil = nowMs + 2200 + Math.random() * 2400;
          sim.targetX = curWa.x + 24 + Math.random() * Math.max(20, curWa.width - WINDOW_SIZE - 48);
          sim.targetY = curWa.y + 24 + Math.random() * Math.max(20, curWa.height - WINDOW_SIZE - 48);
        }
      }

      if (sim.mode === 'wander') {
        const dVec = vec2.sub({ x: sim.targetX, y: sim.targetY }, { x: sim.x, y: sim.y });
        const dist = vec2.mag(dVec);
        if (dist <= 10) {
          sim.mode = 'idle';
          sim.modeUntil = nowMs + 2500 + Math.random() * 2500;
          sim.pose = 'idle_sit';
        } else {
          const dir = vec2.normalize(dVec);
          sim.x += dir.x * 92 * dt;
          sim.y += dir.y * 92 * dt;
          if (Math.abs(dir.x) > 0.05) sim.facingRight = dir.x >= 0;
          sim.walkPhase += dt * 4.5;
          sim.pose = Math.floor(sim.walkPhase) % 2 === 0 ? 'walk_1' : 'walk_2';
          if (st.pawprintsEnabled && nowMs - sim.lastPawAt > 420) {
            sim.lastPawAt = nowMs;
            sendToPet('mischief-cat:internal:command', {
              cmd: 'pawprint',
              facingRight: sim.facingRight,
            });
          }
        }
      } else {
        sim.pose = 'idle_sit';
      }
    }

    if (sim.mode !== 'drag_popup') {
      const clampWa = (sim.mode === 'chase_approach' || sim.mode === 'chase_steal') && sim.chaseWorkArea
        ? sim.chaseWorkArea
        : resolveNearestWorkArea({ x: sim.x + WINDOW_SIZE / 2, y: sim.y + WINDOW_SIZE / 2 });
      const clamped = clampPointToWorkArea(sim.x, sim.y, WINDOW_SIZE, WINDOW_SIZE, clampWa, 4);
      sim.x = clamped.x;
      sim.y = clamped.y;
      if (petWin && !petWin.isDestroyed()) {
        try { petWin.setPosition(sim.x, sim.y); } catch {}
      }
    }

    runAutoMischiefCheck(nowMs);

    const frameSig = `${Math.round(sim.x)}:${Math.round(sim.y)}:${sim.pose}:${sim.facingRight}:${sim.phantomCursorActive}:${st.activeToy}`;
    if (frameSig !== lastBroadcastPose) {
      lastBroadcastPose = frameSig;
      sendToPet('mischief-cat:internal:state', getSnapshot());
    }

    pluginBus.emit('postTick', {
      x: sim.x,
      y: sim.y,
      pose: sim.pose,
      mode: sim.mode,
    });
  }

  function scheduleLoop() {
    clearTimeout(tickTimer);
    tickTimer = null;
    if (!stateStore.getState().enabled) return;
    const isHighRate = ['drag_popup', 'chase_approach', 'chase_steal', 'crumbs', 'user_drag'].includes(sim.mode)
      || ['ball', 'stick', 'laser'].includes(stateStore.getState().activeToy);
    const intervalMs = isHighRate ? 24 : (sim.mode === 'wander' ? 42 : 140);
    tickTimer = setTimeout(() => {
      try { stepSimulation(); } catch {}
      scheduleLoop();
    }, intervalMs);
  }

  function createPetWindow() {
    const { BrowserWindow } = getElectron();
    if (!BrowserWindow) return null;
    const saved = stateStore.getState().desktopPos;
    const wa = saved ? resolveNearestWorkArea(saved) : resolvePrimaryWorkArea();
    const initial = saved
      ? clampPointToWorkArea(saved.x, saved.y, WINDOW_SIZE, WINDOW_SIZE, wa, 8)
      : clampPointToWorkArea(wa.x + wa.width - WINDOW_SIZE - 48, wa.y + wa.height - WINDOW_SIZE - 48, WINDOW_SIZE, WINDOW_SIZE, wa, 8);
    sim.x = initial.x;
    sim.y = initial.y;

    const win = new BrowserWindow({
      width: WINDOW_SIZE,
      height: WINDOW_SIZE,
      x: initial.x,
      y: initial.y,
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
        preload: preloadPetPath,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        devTools: false,
      },
    });
    try { win.setAlwaysOnTop(true, 'floating'); } catch {}

    win.webContents?.on?.('did-finish-load', () => {
      sendToPet('mischief-cat:internal:state', getSnapshot());
    });
    win.on?.('closed', () => {
      petWin = null;
    });
    Promise.resolve(win.loadFile(petHtmlPath)).then(() => {
      if (!win.isDestroyed() && stateStore.getState().enabled) {
        if (typeof win.showInactive === 'function') win.showInactive();
        else win.show();
      }
    }).catch(() => {});
    return win;
  }

  function registerIpcOnce() {
    if (ipcRegistered) return;
    const { ipcMain, Menu } = getElectron();
    if (!ipcMain) return;
    ipcRegistered = true;

    ipcMain.handle('mischief-cat:internal:bootstrap', async (event) => {
      if (!isFromTrustedPetOnly(event)) return null;
      return getSnapshot();
    });

    ipcMain.handle('mischief-cat:internal:sprite-bytes', async (event, fileName) => {
      if (!isFromTrustedPetOnly(event)) return null;
      return readSpriteBytes(fileName);
    });

    ipcMain.on('mischief-cat:internal:ignore-mouse', (event, ignore, forward) => {
      if (!isFromTrustedPetOnly(event) || !petWin || petWin.isDestroyed()) return;
      try {
        petWin.setIgnoreMouseEvents(Boolean(ignore), Boolean(ignore) ? { forward: Boolean(forward) } : undefined);
      } catch {}
    });

    ipcMain.on('mischief-cat:internal:drag-start', (event, pt) => {
      if (!isFromTrustedPetOnly(event)) return;
      const scrPt = (() => {
        try { return getScreen()?.getCursorScreenPoint?.(); } catch { return null; }
      })();
      const px = scrPt?.x ?? (Number(pt?.screenX) || (sim.x + WINDOW_SIZE / 2));
      const py = scrPt?.y ?? (Number(pt?.screenY) || (sim.y + WINDOW_SIZE / 2));
      sim.mode = 'user_drag';
      sim.dragUserOffset = { dx: px - sim.x, dy: py - sim.y };
      sim.dragLastPoint = { x: px, y: py, at: Date.now() };
      sim.shakeEnergy = 0;
      sim.pose = 'drag_carry';
      pushStateSnapshot();
    });

    ipcMain.on('mischief-cat:internal:drag-move', (event, pt) => {
      if (!isFromTrustedPetOnly(event) || sim.mode !== 'user_drag') return;
      const scrPt = (() => {
        try { return getScreen()?.getCursorScreenPoint?.(); } catch { return null; }
      })();
      const px = scrPt?.x ?? (Number(pt?.screenX) || sim.x);
      const py = scrPt?.y ?? (Number(pt?.screenY) || sim.y);
      if (sim.dragLastPoint) {
        const move = Math.hypot(px - sim.dragLastPoint.x, py - sim.dragLastPoint.y);
        if (move > 26) sim.shakeEnergy = Math.min(3.5, sim.shakeEnergy + 0.45);
        sim.dragLastPoint = { x: px, y: py, at: Date.now() };
      }
      const off = sim.dragUserOffset || { dx: WINDOW_SIZE / 2, dy: WINDOW_SIZE / 2 };
      const wa = resolveNearestWorkArea({ x: px, y: py });
      const pos = clampPointToWorkArea(px - off.dx, py - off.dy, WINDOW_SIZE, WINDOW_SIZE, wa, 4);
      sim.x = pos.x;
      sim.y = pos.y;
      if (petWin && !petWin.isDestroyed()) {
        try { petWin.setPosition(sim.x, sim.y); } catch {}
      }
      if (sim.shakeEnergy > 2.4 && sim.pose !== 'angry_puffed') {
        sayBubble('喵嗷？！别晃这么猛，头晕啦！💢', 2000);
        emitSfx('angry');
      }
    });

    ipcMain.on('mischief-cat:internal:drag-end', (event) => {
      if (!isFromTrustedPetOnly(event)) return;
      stateStore.updateState({ desktopPos: { x: Math.round(sim.x), y: Math.round(sim.y) } });
      if (sim.shakeEnergy > 1.8) {
        sim.mode = 'angry';
        sim.modeUntil = Date.now() + 2000;
        sim.pose = 'angry_puffed';
      } else {
        sim.mode = 'idle';
        sim.modeUntil = Date.now() + 2200;
        sim.pose = stateStore.getState().jailed ? 'box_peek' : 'idle_sit';
      }
      sim.dragUserOffset = null;
      pushStateSnapshot();
    });

    ipcMain.on('mischief-cat:internal:pet-click', (event, area) => {
      if (!isFromTrustedPetOnly(event)) return;
      emitSfx(area === 'head' ? 'purr' : 'meow');
      const lines = area === 'head'
        ? ['呼噜呼噜~ 主人摸头好舒服喵 ✨', '今天也帮你守好星海代码线 ⭐']
        : ['喵~ 找小橘有什么事呀？', '想要我给你叼张程序员梗图吗？'];
      sayBubble(lines[Math.floor(Math.random() * lines.length)], 2600);
    });

    ipcMain.on('mischief-cat:internal:banish', (event, reason) => {
      if (!isFromTrustedPetOrPopup(event)) return;
      void banish(String(reason || 'esc'));
    });

    ipcMain.on('mischief-popup:internal:drag-move', (event, slotId, dx, dy) => {
      if (!isFromTrustedPetOrPopup(event)) return;
      let cursorPt = null;
      try { cursorPt = getScreen()?.getCursorScreenPoint?.(); } catch {}
      const wa = resolveNearestWorkArea(cursorPt || { x: sim.x + WINDOW_SIZE / 2, y: sim.y + WINDOW_SIZE / 2 });
      popupPool.moveSlotBy(slotId, dx, dy, wa);
    });

    ipcMain.on('mischief-popup:internal:close', (event, slotId) => {
      if (!isFromTrustedPetOrPopup(event)) return;
      popupPool.releaseSlot(slotId);
    });

    ipcMain.on('mischief-cat:internal:context-menu', (event) => {
      if (!isFromTrustedPetOnly(event) || !Menu || !petWin || petWin.isDestroyed()) return;
      const st = stateStore.getState();
      const tpl = [
        {
          label: '😈 整蛊开关（自动拽弹窗/追光标）',
          type: 'checkbox',
          checked: Boolean(st.mischiefEnabled),
          click: () => { void setConfig({ mischiefEnabled: !st.mischiefEnabled }); },
        },
        {
          label: '🔕 会议勿扰暂停整蛊',
          type: 'checkbox',
          checked: Boolean(st.doNotDisturb),
          click: () => { void setConfig({ doNotDisturb: !st.doNotDisturb }); },
        },
        { type: 'separator' },
        { label: '📝 立刻拽出一条橘猫便签', click: () => { void dragPopup({ kind: 'note' }); } },
        { label: '🖼️ 立刻拽出一张橘猫梗图', click: () => { void dragPopup({ kind: 'meme' }); } },
        { label: '🖱️ 立刻追逐并叼走光标', click: () => { startCursorChasePrank({ manual: true }); } },
        { label: '🧹 一键清空全部弹窗 (Alt+Shift+E)', click: () => { clearPopups(); } },
        { label: '🐟 投喂星光小鱼干', click: () => { feedCrumbs(); } },
        {
          label: st.jailed ? '🔓 从瓦楞纸箱放出小橘猫' : '📦 关进瓦楞纸箱禁闭笼',
          click: () => { toggleJail(); },
        },
        {
          label: '🎉 星尘礼花放逐并隐藏 (长按ESC 2秒)',
          click: () => { void banish('menu'); },
        },
      ];
      try { Menu.buildFromTemplate(tpl).popup({ window: petWin }); } catch {}
    });
  }

  function unregisterIpc() {
    if (!ipcRegistered) return;
    const { ipcMain } = getElectron();
    ipcRegistered = false;
    if (!ipcMain) return;
    for (const h of ['mischief-cat:internal:bootstrap', 'mischief-cat:internal:sprite-bytes']) {
      try { ipcMain.removeHandler?.(h); } catch {}
    }
    for (const ch of [
      'mischief-cat:internal:ignore-mouse',
      'mischief-cat:internal:drag-start',
      'mischief-cat:internal:drag-move',
      'mischief-cat:internal:drag-end',
      'mischief-cat:internal:pet-click',
      'mischief-cat:internal:banish',
      'mischief-popup:internal:drag-move',
      'mischief-popup:internal:close',
      'mischief-cat:internal:context-menu',
    ]) {
      try { ipcMain.removeAllListeners?.(ch); } catch {}
    }
  }

  async function setEnabled(nextEnabled) {
    const want = Boolean(nextEnabled);
    clearTimeout(banishTimer);
    banishTimer = null;
    stateStore.updateState({ enabled: want });
    if (want) {
      registerIpcOnce();
      attachDisplayWatchers();
      registerBanishHotkey();
      if (!petWin || petWin.isDestroyed()) {
        petWin = createPetWindow();
      } else {
        try {
          if (typeof petWin.showInactive === 'function') petWin.showInactive();
          else petWin.show();
        } catch {}
      }
      lastTickMs = 0;
      lastMischiefAt = Date.now();
      scheduleLoop();
    } else {
      clearTimeout(tickTimer);
      tickTimer = null;
      stopTugHelper();
      unregisterBanishHotkey();
      popupPool.clearAll();
      if (petWin && !petWin.isDestroyed()) {
        try { petWin.hide(); } catch {}
      }
    }
    return pushStateSnapshot();
  }

  async function setConfig(patch = {}) {
    const prev = stateStore.getState();
    const next = stateStore.updateState(patch);
    if (next.maxPopups !== prev.maxPopups) {
      popupPool.setMaxPopups(next.maxPopups);
    }
    if (!next.realCursorSteal) {
      stopTugHelper();
    }
    if (!next.mischiefEnabled && (sim.mode.startsWith('chase') || sim.mode === 'drag_popup')) {
      stopTugHelper();
      sim.manualChase = false;
      sim.stealSession = null;
      sim.phantomCursorActive = false;
      sim.edgeDrag = null;
      sim.mode = 'idle';
      sim.pose = next.jailed ? 'box_peek' : 'idle_sit';
    }
    if (patch.enabled !== undefined && Boolean(patch.enabled) !== prev.enabled) {
      return setEnabled(Boolean(patch.enabled));
    }
    return pushStateSnapshot();
  }

  function toggleJail(nextVal) {
    const cur = stateStore.getState();
    const jailed = nextVal === undefined ? !cur.jailed : Boolean(nextVal);
    stateStore.updateState({ jailed });
    if (jailed) {
      stopTugHelper();
      sim.manualChase = false;
      sim.stealSession = null;
      sim.phantomCursorActive = false;
      sim.edgeDrag = null;
      sim.mode = 'idle';
      sim.pose = 'box_peek';
      emitSfx('pat');
      sayBubble('呜……被收进瓦楞纸箱反省啦，放我出去嘛 📦', 3000);
    } else {
      sim.pose = 'idle_sit';
      emitSfx('meow');
      sayBubble('耶~ 从纸箱重获自由喵！✨', 2600);
    }
    return pushStateSnapshot();
  }

  async function banish(reason = 'user', opts = {}) {
    stopTugHelper();
    popupPool.clearAll();
    sim.manualChase = false;
    sim.stealSession = null;
    sim.phantomCursorActive = false;
    sim.edgeDrag = null;
    sim.mode = 'idle';
    emitSfx('confetti');
    sayBubble('星尘礼花放逐完成~ 下次见喵！🎉', 900);
    sendToPet('mischief-cat:internal:command', { cmd: 'confetti-banish', reason });

    const finishDisable = async () => {
      await setEnabled(false);
      try { onRequestDisable(); } catch {}
    };

    if (opts.immediate) {
      await finishDisable();
      return { ok: true, banished: true };
    }
    clearTimeout(banishTimer);
    banishTimer = setTimeout(() => { void finishDisable(); }, 550);
    return { ok: true, banished: true };
  }

  async function start() {
    if (!stateStore.getState().enabled) return getSnapshot();
    return setEnabled(true);
  }

  async function stop() {
    clearTimeout(tickTimer);
    tickTimer = null;
    clearTimeout(banishTimer);
    banishTimer = null;
    stopTugHelper();
    unregisterBanishHotkey();
    detachDisplayWatchers();
    popupPool.disposeAll();
    if (petWin && !petWin.isDestroyed()) {
      try { petWin.destroy(); } catch { try { petWin.close(); } catch {} }
    }
    petWin = null;
    unregisterIpc();
    pluginBus.clear();
  }

  return {
    isEnabled: () => stateStore.getState().enabled,
    getState: getSnapshot,
    setEnabled,
    setConfig,
    dragPopup,
    clearPopups,
    feedCrumbs,
    toggleJail,
    startCursorChasePrank,
    runAutoMischiefCheck,
    banish,
    meow: () => { emitSfx('meow'); sayBubble('喵呜~ 本星海橘猫一直陪着你呢 ⭐', 2400); return getSnapshot(); },
    start,
    stop,
    pluginBus,
    taskRegistry,
    popupPool,
    _internal: { TASK_IDX, sim, stepSimulation, clampAllToDisplay },
  };
}

module.exports = {
  WINDOW_SIZE,
  BANISH_HOTKEY,
  createMischiefCatPetService,
};
