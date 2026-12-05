const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

test("CyberLabsSettings defaults all experimental universes to off and enforces Universe 6 confirmation gate", () => {
  const { CyberLabsSettings } = require("../shared/cyber-labs-settings.cjs");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-labs-cfg-"));
  try {
    const file = path.join(tmpDir, "cyber-labs.json");
    const mgr = new CyberLabsSettings(file);
    const initial = mgr.getAll();
    assert.equal(initial.shaderEnabled, false);
    assert.equal(initial.pixelRtsEnabled, false);
    assert.equal(initial.petParkourEnabled, false);
    assert.equal(initial.codeGalaxyEnabled, false);
    assert.equal(initial.codeGalaxyConfirmed, false);
    assert.equal(initial.composerGlowEnabled, false);
    assert.equal(initial.composerGlowStyle, "google");
    assert.equal(initial.composerGlowIntensity, 70);

    // Glow intensity clamps cleanly between 20 and 100 and style validates
    const updatedGlow = mgr.update({ composerGlowEnabled: true, composerGlowStyle: "gemini", composerGlowIntensity: 150 });
    assert.equal(updatedGlow.composerGlowEnabled, true);
    assert.equal(updatedGlow.composerGlowStyle, "gemini");
    assert.equal(updatedGlow.composerGlowIntensity, 100);

    // Universe 6 cannot turn on without explicit user confirmation of compute/Token notice
    const blocked = mgr.setCodeGalaxy(true, { confirmed: false });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.requiresConfirmation, true);
    assert.equal(mgr.getAll().codeGalaxyEnabled, false);

    // Passing confirmed: true unlocks and enables Universe 6
    const unlocked = mgr.setCodeGalaxy(true, { confirmed: true });
    assert.equal(unlocked.ok, true);
    assert.equal(mgr.getAll().codeGalaxyConfirmed, true);
    assert.equal(mgr.getAll().codeGalaxyEnabled, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("UnifiedCyberEventBus routes context thresholds, combo streaks, and compact singularities cleanly", () => {
  const { UnifiedCyberEventBus } = require("../shared/cyber-event-bus.cjs");
  const bus = new UnifiedCyberEventBus({ minPulseIntervalMs: 0 });
  const received = [];
  const off = bus.onAny((type, payload) => received.push({ type, payload }));

  bus.emitContext({ online: true, level: "normal", contextPercent: 42, cacheHitPercent: 88 });
  bus.emitContext({ online: true, level: "critical", contextPercent: 87.5, cacheHitPercent: 91 });
  bus.emitHostSignal({ kind: "combo", count: 55 });
  bus.triggerCompactSingularity({ source: "hub" });

  assert.ok(received.some((e) => e.type === "context:threshold" && e.payload.level === "critical"));
  assert.ok(received.some((e) => e.type === "host:combo" && e.payload.count === 55));
  assert.ok(received.some((e) => e.type === "effect:blackhole" && e.payload.source === "hub"));

  off();
  const countBefore = received.length;
  bus.triggerCompactSingularity({ source: "after-off" });
  assert.equal(received.length, countBefore, "unsubscribed listener must not receive further events");
});

test("StardustRpgManager awards stardust, enforces 10-pull SR/SSR pity, refunds duplicates, and equips 3-in-1 items", () => {
  const { StardustRpgManager, GACHA_POOL } = require("../shared/stardust-rpg.cjs");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-stardust-"));
  try {
    assert.equal(GACHA_POOL.length, 24, "Expected 24 curated gacha items (8 aura + 8 furniture + 8 foil/badge)");
    const categories = new Set(GACHA_POOL.map((i) => i.category));
    assert.deepEqual([...categories].sort(), ["aura", "foil_badge", "furniture"]);

    const file = path.join(tmpDir, "stardust-rpg.json");
    const rpg = new StardustRpgManager(file, { now: () => 1700000000000 });
    assert.equal(rpg.getSnapshot().balance, 200, "Fresh install grants 200 welcome stardust");

    // Earn stardust from real coding milestones
    const r1 = rpg.award("turn-complete", { cacheHitPercent: 85 });
    assert.equal(r1.gained, 40, "15 for turn-complete + 25 for >=80% cache efficiency");
    const r2 = rpg.award("compact");
    assert.equal(r2.gained, 60);
    const r3 = rpg.award("combo-50");
    assert.equal(r3.gained, 20);
    // Cooldown prevents instant duplicate combo farming at same timestamp
    const r3Dup = rpg.award("combo-50");
    assert.equal(r3Dup.gained, 0);

    // Grant extra balance to test 10-pull pity with deterministic high RNG (which would roll R unless pity triggers)
    rpg.grantBonus(1000, "test-seed");
    let srOrSsrCount = 0;
    for (let i = 0; i < 10; i++) {
      const pull = rpg.rollGacha({ rng: () => 0.99 }); // 0.99 normally lands in R tier
      assert.equal(pull.ok, true);
      if (pull.item.rarity === "SR" || pull.item.rarity === "SSR") srOrSsrCount++;
    }
    assert.ok(srOrSsrCount >= 1, "10-pull pity must guarantee at least one SR/SSR");

    // Equip an unlocked item and persist across reload
    const snap = rpg.getSnapshot();
    const firstUnlocked = snap.unlockedIds[0];
    const itemMeta = GACHA_POOL.find((x) => x.id === firstUnlocked);
    const eq = rpg.equipItem(itemMeta.slot, firstUnlocked);
    assert.equal(eq.ok, true);

    const reloaded = new StardustRpgManager(file);
    assert.equal(reloaded.getSnapshot().equipped[itemMeta.slot], firstUnlocked);

    // Daily Starlight Fortune grants +20 stardust once per local day and prevents same-day farming
    let fakeNow = new Date("2026-12-05T10:00:00+08:00").getTime();
    const fFile = path.join(tmpDir, "fortune-rpg.json");
    const frpg = new StardustRpgManager(fFile, { now: () => fakeNow });
    const f1 = frpg.drawDailyFortune({ rng: () => 0.1 });
    assert.equal(f1.ok, true);
    assert.equal(f1.alreadyClaimed, false);
    assert.equal(f1.gained, 20);
    assert.equal(f1.balance, 220);
    assert.ok(f1.fortune && f1.fortune.headline);
    const f2 = frpg.drawDailyFortune({ rng: () => 0.8 });
    assert.equal(f2.ok, true);
    assert.equal(f2.alreadyClaimed, true);
    assert.equal(f2.gained, 0);
    assert.equal(f2.balance, 220);
    assert.equal(f2.fortune.id, f1.fortune.id, "same-day repeat draw must return today's claimed fortune");

    // Next local day allows another +20 draw
    fakeNow = new Date("2026-12-06T09:00:00+08:00").getTime();
    const reloadedF = new StardustRpgManager(fFile, { now: () => fakeNow });
    assert.equal(reloadedF.getSnapshot().todayFortuneClaimed, false);
    const f3 = reloadedF.drawDailyFortune({ rng: () => 0.5 });
    assert.equal(f3.alreadyClaimed, false);
    assert.equal(f3.gained, 20);
    assert.equal(f3.balance, 240);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("PromptVault supports Balatro holo foils and fusePromptCards merges 2-3 cards into a structured super-prompt", () => {
  const { PromptVault, fusePromptCards } = require("../shared/conversation-tools.cjs");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-fuse-"));
  try {
    const vault = new PromptVault(path.join(tmpDir, "prompts.json"));
    const cards = vault.list();
    assert.equal(cards.length, 4);
    assert.ok(cards.every((c) => ["standard", "holo", "polychrome", "negative", "gold"].includes(c.foil)));

    const bad = fusePromptCards([cards[0]]);
    assert.equal(bad.ok, false, "Fusing fewer than 2 cards must return validation error");

    const fused = fusePromptCards([cards[1], cards[2], cards[3]]);
    assert.equal(fused.ok, true);
    assert.equal(fused.cardCount, 3);
    assert.equal(fused.comboRank, "SSR · 三位一体超必杀");
    assert.ok(fused.fusedPrompt.includes(cards[1].title));
    assert.ok(fused.fusedPrompt.includes(cards[2].content));
    assert.ok(fused.fusedPrompt.includes(cards[3].content));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Universe 3 eye-safe GPU shader field mounts via CDP, handles combo/AT-field/blackhole, pauses when hidden, and cleans up", async () => {
  const { installTheme } = require("../Antigravity-Dream-Skin/src/host/theme.cjs");

  function makeNode(nodeType, tag, text = "") {
    const attrs = new Map(), children = [], childNodes = [], cls = new Set(), styleProps = {}, stylePrios = {};
    const listeners = new Map();
    const ctx2d = {
      clearRectCalls: 0,
      drawCalls: 0,
      clearRect() { this.clearRectCalls++; },
      save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
      fill() { this.drawCalls++; }, stroke() { this.drawCalls++; }, fillRect() { this.drawCalls++; },
      createRadialGradient: () => ({ addColorStop() {} }),
      createLinearGradient: () => ({ addColorStop() {} }),
    };
    const n = {
      nodeType,
      tagName: nodeType === 1 ? tag.toUpperCase() : undefined,
      nodeValue: nodeType === 3 ? text : null,
      id: "", className: "", width: 0, height: 0,
      _ctx2d: ctx2d,
      style: {
        setProperty(k, v, p = "") { styleProps[k] = String(v); stylePrios[k] = p ? String(p) : ""; },
        getPropertyValue: (k) => styleProps[k] || "",
        getPropertyPriority: (k) => stylePrios[k] || "",
        removeProperty(k) { delete styleProps[k]; delete stylePrios[k]; },
      },
      isConnected: true, children, childNodes, parentElement: null,
      classList: {
        add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c),
        toggle: (c, f) => { if (f === undefined) { if (cls.has(c)) { cls.delete(c); return false; } cls.add(c); return true; } if (f) { cls.add(c); return true; } cls.delete(c); return false; },
      },
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === "id") this.id = String(v); if (k === "class") this.className = String(v); },
      getAttribute: (k) => attrs.get(k) ?? null,
      hasAttribute: (k) => attrs.has(k),
      removeAttribute(k) { attrs.delete(k); },
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
      removeEventListener(type, fn) { if (!listeners.has(type)) return; listeners.set(type, listeners.get(type).filter((x) => x !== fn)); },
      emit(type, ev = {}) { for (const fn of listeners.get(type) || []) fn(ev); },
      getContext: (kind) => (kind === "2d" ? ctx2d : null),
      matches(sel) {
        return String(sel).split(",").some((part) => {
          const p = part.trim();
          if (!p) return false;
          if (p.startsWith("#")) return "#" + this.id === p;
          if (p.startsWith(".")) return cls.has(p.slice(1)) || String(this.className).split(/\s+/).includes(p.slice(1));
          const eq = p.match(/^\[([^=\]]+)(?:=['"]?([^'"\]]+)['"]?)?\]$/);
          if (eq) return eq[2] !== undefined ? this.getAttribute(eq[1]) === eq[2] : this.hasAttribute(eq[1]);
          return this.tagName === p.toUpperCase();
        });
      },
      closest(sel) { let c = this; while (c) { if (c.nodeType === 1 && c.matches(sel)) return c; c = c.parentElement; } return null; },
      contains: (node) => node === n || childNodes.some((c) => c === node || c.contains?.(node)),
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) { const out = []; const w = (cur) => { for (const c of cur.children) { if (c.matches(sel)) out.push(c); w(c); } }; w(n); return out; },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 800 }),
      append(...nodes) { for (const ch of nodes) { ch.parentElement = this; ch.isConnected = true; childNodes.push(ch); if (ch.nodeType === 1) children.push(ch); } },
      prepend(...nodes) { for (const ch of nodes) { ch.parentElement = this; ch.isConnected = true; childNodes.unshift(ch); if (ch.nodeType === 1) children.unshift(ch); } },
      replaceChildren(...nodes) { children.length = 0; childNodes.length = 0; this.append(...nodes); },
      remove() {
        this.isConnected = false;
        if (this.parentElement) {
          const i = this.parentElement.children.indexOf(this); if (i >= 0) this.parentElement.children.splice(i, 1);
          const j = this.parentElement.childNodes.indexOf(this); if (j >= 0) this.parentElement.childNodes.splice(j, 1);
        }
      },
    };
    Object.defineProperty(n, "textContent", {
      get() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join(""); },
      set(v) { if (this.nodeType === 3) this.nodeValue = String(v); else { const tn = makeNode(3, "", String(v)); this.childNodes.length = 0; this.children.length = 0; this.append(tn); } },
    });
    return n;
  }

  const docEl = makeNode(1, "html"), head = makeNode(1, "head"), body = makeNode(1, "body"), root = makeNode(1, "div");
  root.id = "root";
  docEl.append(head, body);
  body.append(root);
  const findById = (cur, id) => { if (cur.id === id) return cur; for (const c of cur.children) { const h = findById(c, id); if (h) return h; } return null; };

  let rafQueue = [];
  let rafIdSeq = 1;
  const sentSignals = [];
  const docListeners = new Map();
  const win = {
    navigator: { userAgent: "Antigravity/2.0" },
    devicePixelRatio: 1,
    __agyToolsSend: (raw) => sentSignals.push(JSON.parse(raw)),
    requestAnimationFrame: (cb) => { const id = rafIdSeq++; rafQueue.push({ id, cb }); return id; },
    cancelAnimationFrame: (id) => { rafQueue = rafQueue.filter((x) => x.id !== id); },
    addEventListener() {},
    removeEventListener() {},
  };
  win.window = win;
  win.document = {
    hidden: false,
    body, head, documentElement: docEl,
    createElement: (t) => makeNode(1, t),
    getElementById: (id) => findById(docEl, id),
    querySelector: (s) => docEl.querySelector(s),
    querySelectorAll: (s) => docEl.querySelectorAll(s),
    addEventListener(type, fn) { if (!docListeners.has(type)) docListeners.set(type, []); docListeners.get(type).push(fn); },
    removeEventListener(type, fn) { if (!docListeners.has(type)) return; docListeners.set(type, docListeners.get(type).filter((x) => x !== fn)); },
    emit(type, ev = {}) { for (const fn of docListeners.get(type) || []) fn(ev); },
  };
  const sandbox = {
    window: win, navigator: win.navigator, document: win.document,
    innerHeight: 800, innerWidth: 1200,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
    performance: { now: () => Date.now() },
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
    ResizeObserver: class { observe() {} disconnect() {} },
    getComputedStyle: () => ({ backgroundColor: "rgb(20, 20, 30)", backgroundImage: "none", colorScheme: "dark" }),
    setTimeout, clearTimeout,
  };

  const fn = vm.runInNewContext("(" + installTheme.toString() + ")", sandbox);
  await fn({
    owner: "shader-test",
    skinEnabled: false,
    shaderEnabled: true,
    shaderComboParticles: true,
    shaderAtFieldAlert: true,
    shaderBlackHoleCompact: true,
    shaderEdgeVignette: true,
    shaderAlertLevel: "critical",
  });

  const shaderCanvas = win.document.getElementById("agy-cyber-shader-v1");
  const comboHud = win.document.getElementById("agy-cyber-combo-hud");
  assert.ok(shaderCanvas, "GPU shader canvas must mount even when skinEnabled is false");
  assert.ok(comboHud, "Combo HUD badge must mount");
  assert.equal(docEl.classList.contains("agy-cyber-vignette"), true, "Edge-only eye-safe vignette class applied");

  // Simulate keystrokes -> combo increments and schedules animation frame
  win.document.emit("keydown", { key: "a" });
  win.document.emit("keydown", { key: "b" });
  assert.ok(comboHud.textContent.includes("2"), "Combo counter must reflect keystrokes");
  assert.ok(rafQueue.length > 0, "Active particles/AT-field must schedule animation frame");

  // Trigger /compact blackhole singularity effect
  const effRes = win.__agyDreamSkinV2.triggerEffect("blackhole");
  assert.equal(effRes.ok, true);
  const frame = rafQueue.shift();
  frame.cb(Date.now() + 16);
  assert.ok(shaderCanvas._ctx2d.drawCalls > 0, "Blackhole & AT-field frame must draw onto canvas");

  // Background hidden -> 0% GPU pause
  win.document.hidden = true;
  win.document.emit("visibilitychange");
  assert.equal(rafQueue.length, 0, "Hidden document must cancel animation frames for 0% GPU");

  // Destroy cleans up everything
  win.__agyDreamSkinV2.destroy();
  assert.equal(win.document.getElementById("agy-cyber-shader-v1"), null);
  assert.equal(win.document.getElementById("agy-cyber-combo-hud"), null);
  assert.equal(docEl.classList.contains("agy-cyber-vignette"), false);
});
