const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const { DreamSkinSettings, DEFAULT_SETTINGS } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/settings.cjs"));
const { DreamSkinThemeLoader } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/theme-loader.cjs"));
const { HostController } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/host-controller.cjs"));
const { installTheme } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/theme.cjs"));
const { captureHostProfile, mergeRestoredProfile, countActiveHostFeatures } = require(path.join(ROOT, "src-hub/migration.cjs"));

function makeFakeDomEnv() {
  const listenersByWin = new Map();
  const dispatchedWinEvents = [];
  const sentActions = [];
  let rafIdSeq = 1;
  const rafQueue = [];

  function makeNode(nodeType, tag, text = "") {
    const attrs = new Map();
    const children = [];
    const childNodes = [];
    const cls = new Set();
    const styleProps = {};
    const stylePrios = {};
    const listeners = new Map();
    let customRect = null;

    const n = {
      nodeType,
      tagName: nodeType === 1 ? tag.toUpperCase() : undefined,
      nodeValue: nodeType === 3 ? text : null,
      id: "",
      className: "",
      style: {
        setProperty(k, v, p = "") { styleProps[k] = String(v); stylePrios[k] = p ? String(p) : ""; },
        getPropertyValue: (k) => styleProps[k] || "",
        getPropertyPriority: (k) => stylePrios[k] || "",
        removeProperty(k) { delete styleProps[k]; delete stylePrios[k]; },
      },
      isConnected: true,
      children,
      childNodes,
      parentElement: null,
      classList: {
        add: (c) => cls.add(c),
        remove: (c) => cls.delete(c),
        contains: (c) => cls.has(c),
        toggle: (c, f) => {
          if (f === undefined) {
            if (cls.has(c)) { cls.delete(c); return false; }
            cls.add(c); return true;
          }
          if (f) { cls.add(c); return true; }
          cls.delete(c); return false;
        },
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === "id") this.id = String(v);
        if (k === "class") this.className = String(v);
      },
      getAttribute: (k) => attrs.get(k) ?? null,
      hasAttribute: (k) => attrs.has(k),
      removeAttribute: (k) => attrs.delete(k),
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        if (!listeners.has(type)) return;
        listeners.set(type, listeners.get(type).filter((x) => x !== fn));
      },
      emit(type, ev = {}) {
        const eventObj = { target: this, preventDefault() { eventObj.defaultPrevented = true; }, defaultPrevented: false, ...ev };
        for (const fn of [...(listeners.get(type) || [])]) fn(eventObj);
        return eventObj;
      },
      matches(sel) {
        return String(sel).split(",").some((part) => {
          const p = part.trim();
          if (!p) return false;
          if (p.startsWith("#")) return "#" + this.id === p;
          if (p.startsWith(".")) return cls.has(p.slice(1)) || String(this.className).split(/\s+/).includes(p.slice(1));
          const eq = p.match(/^\[([^=\]]+)(?:=['"]?([^'"\]]+)['"]?(?:\s*i)?)?\]$/);
          if (eq) return eq[2] !== undefined ? String(this.getAttribute(eq[1]) || "").toLowerCase() === eq[2].toLowerCase() : this.hasAttribute(eq[1]);
          return this.tagName === p.toUpperCase();
        });
      },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (cur.nodeType === 1 && cur.matches(sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      contains: (node) => node === n || childNodes.some((c) => c === node || c.contains?.(node)),
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (cur) => {
          for (const ch of cur.children) {
            if (ch.matches(sel)) out.push(ch);
            walk(ch);
          }
        };
        walk(n);
        return out;
      },
      setRect(r) { customRect = r; },
      getBoundingClientRect() {
        return typeof customRect === "function" ? customRect() : (customRect || { left: 0, top: 0, right: 1200, bottom: 800, width: 1200, height: 800 });
      },
      append(...nodes) {
        for (const ch of nodes) {
          ch.parentElement = this;
          ch.isConnected = true;
          childNodes.push(ch);
          if (ch.nodeType === 1) children.push(ch);
        }
      },
      prepend(...nodes) {
        for (let i = nodes.length - 1; i >= 0; i--) {
          const ch = nodes[i];
          ch.parentElement = this;
          ch.isConnected = true;
          childNodes.unshift(ch);
          if (ch.nodeType === 1) children.unshift(ch);
        }
      },
      replaceChildren(...nodes) {
        children.length = 0;
        childNodes.length = 0;
        this.append(...nodes);
      },
      remove() {
        this.isConnected = false;
        if (this.parentElement) {
          const i = this.parentElement.children.indexOf(this);
          if (i >= 0) this.parentElement.children.splice(i, 1);
          const j = this.parentElement.childNodes.indexOf(this);
          if (j >= 0) this.parentElement.childNodes.splice(j, 1);
        }
      },
    };
    Object.defineProperty(n, "textContent", {
      get() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join(""); },
      set(v) {
        if (this.nodeType === 3) this.nodeValue = String(v);
        else {
          const tn = makeNode(3, "", String(v));
          this.childNodes.length = 0;
          this.children.length = 0;
          this.append(tn);
        }
      },
    });
    if (nodeType === 1 && text) n.append(makeNode(3, "", text));
    return n;
  }

  const docEl = makeNode(1, "html");
  const head = makeNode(1, "head");
  const body = makeNode(1, "body");
  const root = makeNode(1, "div");
  root.id = "root";
  docEl.append(head, body);
  body.append(root);
  const findById = (cur, id) => {
    if (cur.id === id) return cur;
    for (const c of cur.children) {
      const hit = findById(c, id);
      if (hit) return hit;
    }
    return null;
  };

  const win = {
    navigator: { userAgent: "Antigravity/2.0" },
    devicePixelRatio: 2,
    __agyToolsSend: (raw) => sentActions.push(JSON.parse(raw)),
    requestAnimationFrame: (cb) => { const id = rafIdSeq++; rafQueue.push({ id, cb }); return id; },
    cancelAnimationFrame: (id) => {
      const idx = rafQueue.findIndex((x) => x.id === id);
      if (idx >= 0) rafQueue.splice(idx, 1);
    },
    addEventListener(type, fn) {
      if (!listenersByWin.has(type)) listenersByWin.set(type, []);
      listenersByWin.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!listenersByWin.has(type)) return;
      listenersByWin.set(type, listenersByWin.get(type).filter((x) => x !== fn));
    },
    emitWin(type, ev = {}) {
      for (const fn of [...(listenersByWin.get(type) || [])]) fn({ preventDefault() {}, ...ev });
    },
    dispatchEvent(ev) { dispatchedWinEvents.push(ev); return true; },
  };
  win.window = win;
  win.document = {
    hidden: false,
    body,
    head,
    documentElement: docEl,
    createElement: (t) => makeNode(1, t),
    getElementById: (id) => findById(docEl, id),
    querySelector: (s) => docEl.querySelector(s),
    querySelectorAll: (s) => docEl.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };

  class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const sandbox = {
    window: win,
    navigator: win.navigator,
    document: win.document,
    CustomEvent,
    innerHeight: 800,
    innerWidth: 1200,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
    ResizeObserver: class { observe() {} disconnect() {} },
    getComputedStyle: (el) => el._computed || { backgroundColor: "rgb(20, 20, 30)", backgroundImage: "none", colorScheme: "dark", overflow: "visible", overflowY: "visible" },
    setTimeout,
    clearTimeout,
  };

  return { makeNode, docEl, root, body, win, sentActions, dispatchedWinEvents, rafQueue, sandbox };
}

test("Perf regressions stay fixed: zero characterData observer, zero @property paint loop, single status() tick, cached workspace graph", async () => {
  const themeSrc = fs.readFileSync(path.join(ROOT, "Antigravity-Dream-Skin/src/host/theme.cjs"), "utf8");
  const hcSrc = fs.readFileSync(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/host-controller.cjs"), "utf8");
  const mainSrc = fs.readFileSync(path.join(ROOT, "src-hub/main.cjs"), "utf8");

  const redlineHas = new RegExp(":ha" + "s\\(");
  const redlineInnerText = new RegExp("\\.inner" + "Text\\b");
  const redlineKill = new RegExp("task" + "kill", "i");

  for (const [label, src] of [["theme.cjs", themeSrc], ["host-controller.cjs", hcSrc], ["src-hub/main.cjs", mainSrc]]) {
    assert.equal(redlineHas.test(src), false, `${label} must have zero pseudo-selector redlines`);
    assert.equal(redlineInnerText.test(src), false, `${label} must never access innerText`);
    assert.equal(redlineKill.test(src), false, `${label} must never invoke force-kill commands`);
  }

  assert.equal(/characterData\s*:\s*true/.test(themeSrc), false, "document.body MutationObserver must not fire on every characterData token");
  assert.equal(themeSrc.includes("@property --agy-glow-angle"), false, "composer glow must not repaint @property --agy-glow-angle at 60fps");
  assert.ok(themeSrc.includes("@keyframes agy-glow-rot"), "composer glow must use GPU transform rotation");
  assert.equal(/\[data-agy-dream-root\]\s+\*:not/.test(themeSrc), false, "must not match every node with universal [data-agy-dream-root] *:not()");
  assert.ok(themeSrc.includes("if(el.closest(protect)&&!el.matches(protect)){seen.add(el);continue;}"), "protected descendants must be cached in seen Set");

  assert.ok(mainSrc.includes("getDefaultRtsGraph"), "src-hub must cache default workspace graph instead of scanning filesystem on every tick");
  assert.ok(mainSrc.includes("lastTraySig"), "src-hub must deduplicate tray rebuilds");

  // Verify HostController evaluates status() ONCE per tick and supports syncSilentSettings()
  let statusCalls = 0;
  let state = { themed: false };
  const installedPayloads = [];
  const client = {
    closed: false,
    async evaluate(expression) {
      if (expression.startsWith("({ready:")) {
        assert.ok(expression.includes("const s=window.__agyDreamSkinV2?.status?.()"), "tick query must cache status() in local variable s");
        const dreamStatusRefs = expression.match(/__agyDreamSkinV2\?\.\s*status/g) || [];
        assert.equal(dreamStatusRefs.length, 1, "must invoke window.__agyDreamSkinV2.status once per tick");
        statusCalls++;
        return { ...state };
      }
      if (expression.startsWith("(async function installTheme")) {
        const p = JSON.parse(expression.slice(expression.lastIndexOf(")({") + 2, -1));
        installedPayloads.push(p);
        state = { themed: true, owner: p.owner };
        return { applied: true, composerOffsetY: p.composerOffsetY };
      }
      if (expression.includes("destroy()")) { state = { themed: false }; return null; }
      return null;
    },
    close() { this.closed = true; },
  };
  const loader = new DreamSkinThemeLoader();
  const controller = new HostController(loader, () => {}, {
    discover: async () => ({ target: { webSocketDebuggerUrl: "ws://127.0.0.1:1/test" } }),
    createClient: () => client,
  });
  await controller.update({ enabled: true, composerDragEnabled: true, composerOffsetY: 0 });
  assert.equal(installedPayloads.length, 1);
  assert.equal(statusCalls, 1);

  controller.syncSilentSettings({ composerOffsetY: 128 });
  await controller.tick();
  assert.equal(installedPayloads.length, 1, "syncSilentSettings must update signature without re-injecting full theme");
  await controller.stop();
});

test("Vertical composer drag settings sanitize, persist, reach paramsPayload, and survive host detach/restore", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-cdrag-set-"));
  try {
    assert.equal(DEFAULT_SETTINGS.composerDragEnabled, true);
    assert.equal(DEFAULT_SETTINGS.composerOffsetY, 0);

    const file = path.join(tmpDir, "settings.json");
    const s = new DreamSkinSettings(file);
    assert.equal(s.get("composerDragEnabled"), true);
    assert.equal(s.get("composerOffsetY"), 0);

    s.update({ composerDragEnabled: false, composerOffsetY: 220 });
    const reloaded = new DreamSkinSettings(file);
    assert.equal(reloaded.get("composerDragEnabled"), false);
    assert.equal(reloaded.get("composerOffsetY"), 220);

    s.update({ composerOffsetY: -50 });
    assert.equal(s.get("composerOffsetY"), 0);
    s.update({ composerOffsetY: 9999 });
    assert.equal(s.get("composerOffsetY"), 1200);

    const pl = new DreamSkinThemeLoader().paramsPayload({ composerDragEnabled: true, composerOffsetY: 165 });
    assert.equal(pl.composerDragEnabled, true);
    assert.equal(pl.composerOffsetY, 165);

    const captured = captureHostProfile({ enabled: true, composerDragEnabled: true, composerOffsetY: 180 }, {});
    assert.equal(captured.skin.composerDragEnabled, true);
    assert.equal(captured.skin.composerOffsetY, 180);
    // Keeping default-true composerDragEnabled out of countActiveHostFeatures keeps empty profile = 0
    assert.equal(countActiveHostFeatures(captureHostProfile({ enabled: false }, {})), 0);

    const restored = mergeRestoredProfile({ enabled: false, composerOffsetY: 0 }, {}, captured, { forceSkinEnabled: false });
    assert.equal(restored.skinPatch.composerOffsetY, 180);
    assert.equal(restored.skinPatch.composerDragEnabled, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Vertical draggable composer moves with GPU glow layers on blank toolbar drag, ignores buttons, resets on double-click, and cleans up", async () => {
  const env = makeFakeDomEnv();
  const { makeNode, docEl, root, win, sentActions, dispatchedWinEvents, rafQueue, sandbox } = env;

  const tightWrap = makeNode(1, "div");
  tightWrap._computed = { backgroundColor: "transparent", backgroundImage: "none", overflow: "hidden", overflowY: "hidden" };
  tightWrap.setRect({ left: 200, top: 640, right: 980, bottom: 760, width: 780, height: 120 });

  const composer = makeNode(1, "div");
  composer.setAttribute("data-testid", "agent-input-box");
  const curShift = () => parseInt(composer.style.getPropertyValue("--agy-composer-offset-y") || "0", 10) || 0;
  const shiftedRect = (l, t, r, b) => () => {
    const dy = curShift();
    return { left: l, top: t - dy, right: r, bottom: b - dy, width: r - l, height: b - t };
  };
  composer.setRect(shiftedRect(200, 640, 980, 760));

  const editor = makeNode(1, "div");
  editor.setAttribute("contenteditable", "true");
  editor.setRect(shiftedRect(212, 650, 968, 705));

  const toolbar = makeNode(1, "div");
  toolbar.setRect(shiftedRect(212, 716, 968, 750));

  const modelBtn = makeNode(1, "button", "Gemini 4 Neon Extra High");
  modelBtn.setAttribute("data-testid", "model-selector-trigger");
  modelBtn.setRect(shiftedRect(216, 718, 416, 748));

  const blankSpacer = makeNode(1, "div");
  blankSpacer.setRect(shiftedRect(418, 716, 818, 750));

  const turboBtn = makeNode(1, "button", "Turbo");
  turboBtn.setAttribute("aria-label", "Local Permissions Turbo");
  turboBtn.setRect(shiftedRect(820, 718, 904, 748));

  const micBtn = makeNode(1, "button", "Mic");
  micBtn.setAttribute("aria-label", "Microphone");
  micBtn.setRect(shiftedRect(910, 718, 944, 748));

  toolbar.append(modelBtn, blankSpacer, turboBtn, micBtn);
  composer.append(editor, toolbar);
  tightWrap.append(composer);
  root.append(tightWrap);

  const fn = vm.runInNewContext("(" + installTheme.toString() + ")", sandbox);
  const st0 = await fn({
    owner: "drag-test",
    skinEnabled: false,
    composerGlowEnabled: true,
    composerGlowStyle: "google",
    composerGlowIntensity: 80,
    composerDragEnabled: true,
    composerOffsetY: 0,
  });

  assert.equal(st0.composerGlowEnabled, true);
  assert.equal(st0.composerDragEnabled, true);
  assert.equal(st0.composerOffsetY, 0);
  assert.equal(docEl.classList.contains("agy-composer-drag-on"), true);
  assert.equal(composer.getAttribute("data-agy-composer-draggable"), "1");
  assert.equal(composer.getAttribute("data-agy-composer-lifted"), "0");
  assert.equal(toolbar.getAttribute("data-agy-composer-drag-bar"), "1");

  // GPU glow shells mounted directly inside composer so they translate atomically with composer
  const glowAura = composer.querySelector("#agy-composer-glow-aura");
  const glowRing = composer.querySelector("#agy-composer-glow-ring");
  assert.ok(glowAura, "GPU glow aura must be child of draggable composer");
  assert.ok(glowRing, "GPU glow ring must be child of draggable composer");
  assert.equal(composer.getAttribute("data-agy-composer-glow-gpu"), "1");

  // 1. Pressing button or editor MUST NOT initiate drag
  composer.emit("pointerdown", { button: 0, pointerId: 1, clientX: 300, clientY: 732, target: modelBtn });
  win.emitWin("pointermove", { pointerId: 1, clientX: 300, clientY: 600 });
  win.emitWin("pointerup", { pointerId: 1, clientX: 300, clientY: 600 });
  assert.equal(win.__agyDreamSkinV2.status().composerOffsetY, 0, "button interaction must never drag composer");

  composer.emit("pointerdown", { button: 0, pointerId: 2, clientX: 400, clientY: 675, target: editor });
  win.emitWin("pointermove", { pointerId: 2, clientX: 400, clientY: 560 });
  win.emitWin("pointerup", { pointerId: 2, clientX: 400, clientY: 560 });
  assert.equal(win.__agyDreamSkinV2.status().composerOffsetY, 0, "editable input interaction must never drag composer");

  // 2. Dragging UP on blank gap between model selector and Turbo button moves composer & unclips parent wrapper
  composer.emit("pointerdown", { button: 0, pointerId: 3, clientX: 600, clientY: 732, target: blankSpacer });
  win.emitWin("pointermove", { pointerId: 3, clientX: 600, clientY: 582 });
  if (rafQueue.length) rafQueue.shift().cb();
  assert.equal(docEl.classList.contains("agy-composer-dragging"), true);
  assert.equal(composer.style.getPropertyValue("--agy-composer-offset-y"), "150px");
  assert.equal(composer.getAttribute("data-agy-composer-lifted"), "1");
  assert.equal(tightWrap.getAttribute("data-agy-composer-unclip"), "1", "tight overflow:hidden wrapper unclipped while lifted");
  assert.ok(win.document.getElementById("agy-composer-drag-pill"), "drag pill feedback shown during active drag");

  win.emitWin("pointerup", { pointerId: 3, clientX: 600, clientY: 582 });
  assert.equal(docEl.classList.contains("agy-composer-dragging"), false);
  assert.equal(win.document.getElementById("agy-composer-drag-pill"), null);
  assert.equal(sentActions.at(-1)?.type, "composer-offset-change");
  assert.equal(sentActions.at(-1)?.offsetY, 150);
  assert.ok(dispatchedWinEvents.some((e) => e.type === "agy-composer-moved" && e.detail?.offsetY === 150));

  // 3. Double-clicking blank gap smoothly resets composerOffsetY to 0
  composer.emit("dblclick", { button: 0, clientX: 600, clientY: 582, target: blankSpacer });
  assert.equal(win.__agyDreamSkinV2.status().composerOffsetY, 0);
  assert.equal(composer.getAttribute("data-agy-composer-lifted"), "0");
  assert.equal(tightWrap.hasAttribute("data-agy-composer-unclip"), false);
  assert.equal(sentActions.at(-1)?.offsetY, 0);

  // 4. destroy() cleans up glow layers, drag markers, and classes cleanly
  win.__agyDreamSkinV2.destroy();
  assert.equal(docEl.classList.contains("agy-composer-drag-on"), false);
  assert.equal(composer.hasAttribute("data-agy-composer-draggable"), false);
  assert.equal(composer.hasAttribute("data-agy-composer-glow-gpu"), false);
  assert.equal(toolbar.hasAttribute("data-agy-composer-drag-bar"), false);
  assert.equal(composer.querySelector("#agy-composer-glow-aura"), null);
  assert.equal(composer.querySelector("#agy-composer-glow-ring"), null);
});
