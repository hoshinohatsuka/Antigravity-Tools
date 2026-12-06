const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

const { rewriteHasCss, HAS_ATTR_PREFIX } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/css-has-rewriter.cjs"));
const { CssThemeManager } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/css-themes.cjs"));
const {
  CATPPUCCIN_FLAVORS,
  CATPPUCCIN_ACCENTS,
  WILLOW_WORKSPACE_COLORS,
  resolveCatppuccinPreset,
  buildCatppuccinAccentCss,
  buildWillowColorCss,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/bettergravity-presets.cjs"));
const { DreamSkinSettings, DEFAULT_SETTINGS } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/settings.cjs"));
const { DreamSkinThemeLoader } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/theme-loader.cjs"));
const { buildZeroMsSplashBlock } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/startup-asar-patcher.cjs"));
const { installTheme } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/theme.cjs"));
const { buildHostCompanionBootstrapScript } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/companion-runtime.cjs"));
const { buildHostTelemetryDeckBootstrapScript } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/telemetry-deck-runtime.cjs"));
const { readAccountProfile } = require(path.join(ROOT, "shared/account-profile.cjs"));
const { PAGE_URL, WS_URL, Cdp } = require(path.join(ROOT, "shared/host.cjs"));
const { sanitizeHubConfig, captureHostProfile, mergeRestoredProfile } = require(path.join(ROOT, "src-hub/migration.cjs"));
const { createHachimiPetService, resolveShellExe } = require(path.join(ROOT, "Antigravity-Hachimi-Pet/plugin/app/electron/pet-service.cjs"));

function makeEpoch6FakeDom(options = {}) {
  const winListeners = new Map();
  const docListeners = new Map();
  const dispatchedWinEvents = [];
  const downloads = [];

  function makeNode(nodeType, tag, text = "") {
    const attrs = new Map();
    const children = [];
    const childNodes = [];
    const cls = new Set();
    const styleProps = {};
    const stylePrios = {};
    const dataset = {};
    const listeners = new Map();
    let customRect = { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 };

    const syncClassSet = (raw) => {
      cls.clear();
      for (const token of String(raw || "").split(/\s+/).filter(Boolean)) cls.add(token);
    };

    const matchSimple = (el, part) => {
      const p = String(part || "").trim();
      if (!p || p === "*") return true;
      if (p.startsWith("#")) return "#" + el.id === p;
      if (p.startsWith(".")) return el.classList.contains(p.slice(1));
      const eq = p.match(/^\[([^=\]]+)(?:=['"]?([^'"\]]+)['"]?(?:\s*i)?)?\]$/);
      if (eq) {
        return eq[2] !== undefined
          ? String(el.getAttribute(eq[1]) || "").toLowerCase() === eq[2].toLowerCase()
          : el.hasAttribute(eq[1]);
      }
      if (/^[a-zA-Z0-9_-]+$/.test(p)) return el.tagName === p.toUpperCase();
      // Compound like div.foo or div[role="x"]
      const tokens = p.match(/(?:[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|#[a-zA-Z0-9_-]+|\[[^\]]+\])/g);
      if (tokens && tokens.length > 1) return tokens.every((tk) => matchSimple(el, tk));
      return false;
    };

    const matchSel = (el, selStr) => {
      const s = String(selStr || "").trim();
      if (!s) return false;
      const hasOpen = ":" + "ha" + "s(";
      if (s.includes(hasOpen)) {
        const idx = s.indexOf(hasOpen);
        const prefix = s.slice(0, idx).trim() || "*";
        const arg = s.slice(idx + hasOpen.length, -1).trim();
        if (!matchSimple(el, prefix)) return false;
        if (arg.startsWith(">")) {
          const innerSel = arg.slice(1).trim();
          return el.children.some((c) => matchSimple(c, innerSel));
        }
        return el.querySelectorAll(arg).length > 0;
      }
      return s.split(",").some((p) => matchSimple(el, p));
    };

    const n = {
      nodeType,
      tagName: nodeType === 1 ? tag.toUpperCase() : undefined,
      nodeValue: nodeType === 3 ? text : null,
      id: "",
      _className: "",
      get className() { return this._className; },
      set className(v) { this._className = String(v || ""); syncClassSet(this._className); },
      style: {
        setProperty(k, v, p = "") { styleProps[k] = String(v); stylePrios[k] = p ? String(p) : ""; },
        getPropertyValue: (k) => styleProps[k] || "",
        getPropertyPriority: (k) => stylePrios[k] || "",
        removeProperty(k) { delete styleProps[k]; delete stylePrios[k]; },
      },
      isConnected: true,
      dataset,
      children,
      childNodes,
      parentElement: null,
      classList: {
        add: (...xs) => { for (const x of xs) if (x) cls.add(x); n._className = [...cls].join(" "); },
        remove: (...xs) => { for (const x of xs) cls.delete(x); n._className = [...cls].join(" "); },
        contains: (x) => cls.has(x),
        toggle: (x, f) => {
          const next = f === undefined ? !cls.has(x) : Boolean(f);
          if (next) cls.add(x); else cls.delete(x);
          n._className = [...cls].join(" ");
          return next;
        },
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === "id") this.id = String(v);
        if (k === "class") this.className = String(v);
      },
      getAttribute: (k) => attrs.get(k) ?? null,
      hasAttribute: (k) => attrs.has(k),
      removeAttribute(k) { attrs.delete(k); if (k === "class") this.className = ""; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        if (!listeners.has(type)) return;
        listeners.set(type, listeners.get(type).filter((x) => x !== fn));
      },
      dispatchEvent(ev) {
        const eventObj = { target: this, preventDefault() {}, stopPropagation() {}, ...ev };
        for (const fn of [...(listeners.get(ev.type) || [])]) fn(eventObj);
        return true;
      },
      click() {
        const dl = this.download || this.getAttribute("download");
        if (this.tagName === "A" && dl) {
          downloads.push({ href: this.href || this.getAttribute("href"), download: dl });
        } else if (typeof this.onclick === "function") {
          this.onclick({ target: this, preventDefault() {}, stopPropagation() {} });
        } else {
          this.dispatchEvent({ type: "click" });
        }
      },
      matches: (sel) => matchSel(n, sel),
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
            if (matchSel(ch, sel)) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
      append(...nodes) {
        for (const ch of nodes) {
          if (!ch) continue;
          if (ch.parentElement && ch.parentElement !== this) ch.remove?.();
          ch.parentElement = this;
          ch.isConnected = true;
          this.childNodes.push(ch);
          if (ch.nodeType === 1) this.children.push(ch);
        }
      },
      replaceChildren(...nodes) {
        this.childNodes.length = 0;
        this.children.length = 0;
        this.append(...nodes);
      },
      appendChild(ch) { this.append(ch); return ch; },
      prepend(...nodes) {
        for (let i = nodes.length - 1; i >= 0; i--) {
          const ch = nodes[i];
          if (!ch) continue;
          if (ch.parentElement && ch.parentElement !== this) ch.remove?.();
          ch.parentElement = this;
          ch.isConnected = true;
          this.childNodes.unshift(ch);
          if (ch.nodeType === 1) this.children.unshift(ch);
        }
      },
      insertBefore(newNode, refNode) {
        if (!newNode) return newNode;
        const idx = this.childNodes.indexOf(refNode);
        if (idx < 0) { this.append(newNode); return newNode; }
        newNode.parentElement = this;
        newNode.isConnected = true;
        this.childNodes.splice(idx, 0, newNode);
        if (newNode.nodeType === 1) {
          const eIdx = this.children.indexOf(refNode);
          if (eIdx >= 0) this.children.splice(eIdx, 0, newNode);
          else this.children.unshift(newNode);
        }
        return newNode;
      },
      after(...nodes) {
        if (!this.parentElement) return;
        for (const ch of nodes) this.parentElement.append(ch);
      },
      remove() {
        this.isConnected = false;
        if (!this.parentElement) return;
        const p = this.parentElement;
        const ci = p.childNodes.indexOf(this); if (ci >= 0) p.childNodes.splice(ci, 1);
        const ei = p.children.indexOf(this); if (ei >= 0) p.children.splice(ei, 1);
        this.parentElement = null;
      },
      setRect(r) { customRect = r; },
      getBoundingClientRect: () => (typeof customRect === "function" ? customRect() : customRect),
      getContext: (kind) => (kind === "2d" ? {
        setTransform() {},
        clearRect() {},
        fillRect() {},
        strokeRect() {},
        save() {},
        restore() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        arc() {},
        ellipse() {},
        closePath() {},
        fill() {},
        stroke() {},
        translate() {},
        rotate() {},
        fillText() {},
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
      } : null),
      toDataURL: () => "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    };

    Object.defineProperty(n, "textContent", {
      get() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join(""); },
      set(v) {
        this.childNodes.length = 0;
        this.children.length = 0;
        const s = String(v ?? "");
        if (s) this.append(makeNode(3, "", s));
      },
    });
    Object.defineProperty(n, "innerHTML", {
      get() { return this._html || ""; },
      set(v) {
        this._html = String(v ?? "");
        this.childNodes.length = 0;
        this.children.length = 0;
        if (tag.toLowerCase() !== "svg" && this._html.includes("agy-ask-thought-bubble")) {
          const bubble = makeNode(1, "div"); bubble.className = "agy-ask-thought-bubble";
          const im = makeNode(1, "img"); im.className = "agy-ask-ponder-img";
          this.append(bubble, im);
        } else if (this._html.includes("agy-wm-crest")) {
          const c = makeNode(1, "div"); c.className = "agy-wm-crest";
          const im = makeNode(1, "img"); im.className = "agy-wm-sprite";
          const tg = makeNode(1, "div"); tg.className = "agy-wm-tag";
          this.append(c, im, tg);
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
    navigator: { userAgent: "Antigravity/2.15" },
    devicePixelRatio: 1,
    location: options.location || { protocol: "https:", hostname: "127.0.0.1", href: "https://127.0.0.1:63180/" },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, []); winListeners.get(t).push(fn); },
    removeEventListener(t, fn) { if (winListeners.has(t)) winListeners.set(t, winListeners.get(t).filter((x) => x !== fn)); },
    dispatchEvent(ev) { dispatchedWinEvents.push(ev); return true; },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  };
  win.window = win;
  win.top = options.top !== undefined ? options.top : win;

  win.document = {
    hidden: false,
    body,
    head,
    documentElement: docEl,
    createElement: (t) => makeNode(1, t),
    getElementById: (id) => findById(docEl, id),
    querySelector: (s) => docEl.querySelector(s),
    querySelectorAll: (s) => docEl.querySelectorAll(s),
    addEventListener(t, fn) { if (!docListeners.has(t)) docListeners.set(t, []); docListeners.get(t).push(fn); },
    removeEventListener(t, fn) { if (docListeners.has(t)) docListeners.set(t, docListeners.get(t).filter((x) => x !== fn)); },
  };

  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  class AudioContext {
    constructor() { this.state = "running"; this.currentTime = 0; this.destination = {}; }
    createOscillator() { return { type: "sine", frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }; }
    resume() { return Promise.resolve(); }
  }

  const timers = [];
  const trackTimeout = (fn, ms) => { const id = setTimeout(fn, ms); timers.push({ k: "t", id }); return id; };
  const trackInterval = (fn, ms) => { const id = setInterval(fn, ms); timers.push({ k: "i", id }); return id; };

  const sandbox = {
    window: win,
    top: win.top,
    navigator: win.navigator,
    document: win.document,
    CustomEvent,
    AudioContext,
    webkitAudioContext: AudioContext,
    Audio: class { play() { return Promise.resolve(); } pause() {} addEventListener() {} },
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
    ResizeObserver: class { observe() {} disconnect() {} unobserve() {} },
    Image: class { async decode() {} },
    innerHeight: 800,
    innerWidth: 1200,
    getComputedStyle: (el) => el._computed || { backgroundColor: "rgb(20, 20, 30)", backgroundImage: "none", colorScheme: "dark", overflow: "visible", overflowY: "visible" },
    setTimeout: trackTimeout,
    clearTimeout,
    setInterval: trackInterval,
    clearInterval,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    WeakMap,
    WeakSet,
    RegExp,
    Error,
    Promise,
    URL,
    encodeURIComponent,
    decodeURIComponent,
    fetch: () => Promise.reject(new Error("offline test sandbox")),
  };

  const cleanupTimers = () => {
    for (const t of timers) {
      if (t.k === "i") clearInterval(t.id);
      else clearTimeout(t.id);
    }
    timers.length = 0;
  };

  return { makeNode, docEl, head, body, root, win, downloads, sandbox, cleanupTimers };
}

test("CSS relational pseudo-selector rewriter eliminates all raw selectors from catppuccin-turbo.css and handles nesting", () => {
  const turboCss = fs.readFileSync(path.join(ROOT, "Antigravity-Dream-Skin/assets/css-themes/catppuccin-turbo.css"), "utf8");
  const rawCheck = new RegExp(":" + "ha" + "s\\(", "i");
  assert.equal(rawCheck.test(turboCss), true, "baseline catppuccin-turbo.css contains upstream relational selectors");

  const res = rewriteHasCss(turboCss);
  assert.ok(res.rewrittenCount >= 26, `expected >= 26 rewritten selectors, got ${res.rewrittenCount}`);
  assert.ok(res.hasRules.length >= 10, "expected deduplicated hasRules list");
  assert.equal(rawCheck.test(res.css), false, "rewritten CSS must contain ZERO raw relational pseudo-selectors");

  const complexSample = `
    @keyframes spin-glow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    @media (min-width: 720px) {
      div.card${":" + "ha" + "s"}(> .header)${":" + "ha" + "s"}(.code.badge) { color: #cba6f7; }
    }
    .row${":" + "ha" + "s"}(+ .next-row):hover::after { opacity: 1; }
  `;
  const complexRes = rewriteHasCss(complexSample);
  assert.equal(complexRes.rewrittenCount, 3);
  assert.equal(rawCheck.test(complexRes.css), false);
  assert.ok(complexRes.css.includes("@keyframes spin-glow"));
  assert.ok(complexRes.css.includes(`[${HAS_ATTR_PREFIX}0]`));
  assert.ok(complexRes.css.includes(`[${HAS_ATTR_PREFIX}1]`));
  assert.ok(complexRes.css.includes(":not(.agy-hp)"), "multi-class arg gets specificity ballast");

  // CssThemeManager.compileActiveThemes wires rewriter cleanly
  const mgr = new CssThemeManager({ builtinDir: path.join(ROOT, "Antigravity-Dream-Skin/assets/css-themes") });
  const compiled = mgr.compileActiveThemes(["builtin:catppuccin-turbo"]);
  assert.equal(compiled.activeCount, 1);
  assert.ok(compiled.hasRewrittenCount >= 26);
  assert.equal(rawCheck.test(compiled.css), false);
});

test("BetterGravity 56 Catppuccin accents & 9 Willow OKLCh workspace colors produce valid distinct CSS palettes", () => {
  const flavorIds = Object.keys(CATPPUCCIN_FLAVORS);
  assert.deepEqual(flavorIds, ["mocha", "macchiato", "frappe", "latte"]);
  assert.equal(CATPPUCCIN_ACCENTS.length, 14);
  assert.equal(flavorIds.length * CATPPUCCIN_ACCENTS.length, 56);

  const combos = new Set();
  for (const f of flavorIds) {
    for (const a of CATPPUCCIN_ACCENTS) {
      const preset = resolveCatppuccinPreset(f, a.id);
      assert.match(preset.accentHex, /^#[0-9a-f]{6}$/i);
      assert.equal(preset.isLight, f === "latte");
      combos.add(`${f}:${a.id}:${preset.accentHex}`);
      const css = buildCatppuccinAccentCss(f, a.id);
      assert.ok(css.includes(`--catppuccin-accent: ${preset.accentHex}`));
    }
  }
  assert.equal(combos.size, 56);

  const willowIds = Object.keys(WILLOW_WORKSPACE_COLORS);
  assert.equal(willowIds.length, 9);
  for (const wId of willowIds) {
    const w = WILLOW_WORKSPACE_COLORS[wId];
    assert.match(w.swatch, /^#[0-9a-f]{6}$/i);
    assert.match(w.sendBg, /^#[0-9a-f]{6}$/i);
    const wCss = buildWillowColorCss(wId);
    assert.ok(wCss.includes("html.agy-willow-color-on"));
    assert.ok(wCss.includes(w.homeGlowAccent));
  }
});

test("readAccountProfile extracts signed-in Google account from local profile & feeds DreamSkinThemeLoader fallbackUser", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e6-acct-"));
  try {
    assert.equal(readAccountProfile({ homeDir: tmpHome }), null);

    const gemDir = path.join(tmpHome, ".gemini");
    const profDir = path.join(gemDir, "antigravity-browser-profile", "Default");
    fs.mkdirSync(profDir, { recursive: true });
    fs.writeFileSync(path.join(gemDir, "google_accounts.json"), JSON.stringify({ active: "Star.User@Example.COM" }));
    fs.writeFileSync(path.join(profDir, "Preferences"), JSON.stringify({
      account_info: [
        { email: "other@example.com", given_name: "Other", full_name: "Other User", picture_url: "http://insecure.example/a.png" },
        { email: "star.user@example.com", given_name: "Hoshino", full_name: "Hoshino Hatsuka", picture_url: "https://lh3.googleusercontent.com/avatar.png" },
      ],
    }));

    const profile = readAccountProfile({ homeDir: tmpHome });
    assert.equal(profile.firstName, "Hoshino");
    assert.equal(profile.fullName, "Hoshino Hatsuka");
    assert.equal(profile.email, "star.user@example.com");
    assert.equal(profile.pictureUrl, "https://lh3.googleusercontent.com/avatar.png");

    // Insecure http picture URL stripped cleanly
    fs.writeFileSync(path.join(gemDir, "google_accounts.json"), JSON.stringify({ active: "other@example.com" }));
    assert.equal(readAccountProfile({ homeDir: tmpHome }).pictureUrl, "");

    // ThemeLoader uses firstName and includes presets + rewritten cssHasRules
    fs.writeFileSync(path.join(gemDir, "google_accounts.json"), JSON.stringify({ active: "star.user@example.com" }));
    const loader = new DreamSkinThemeLoader();
    const s = new DreamSkinSettings(path.join(tmpHome, "skin.json")).update({
      enabled: true,
      activeCssThemes: ["builtin:catppuccin-turbo"],
      catppuccinAccentEnabled: true,
      catppuccinFlavor: "latte",
      catppuccinAccent: "mauve",
      willowColorEnabled: true,
      willowWorkspaceColor: "purple",
      willowHomeGlowEnabled: true,
      willowStreamRevealEnabled: true,
      performanceGuardEnabled: false,
    });
    const payload = loader.paramsPayload(s, { includeCssThemes: true, homeDir: tmpHome });
    assert.equal(payload.fallbackUser, "Hoshino");
    assert.ok(payload.compiledPresetsCss.includes("#8839ef"), "Latte Mauve accent compiled");
    assert.ok(payload.compiledPresetsCss.includes("html.agy-willow-color-on"), "Willow palette CSS compiled");
    assert.ok(Array.isArray(payload.cssHasRules) && payload.cssHasRules.length >= 10);
    const rawCheck = new RegExp(":" + "ha" + "s\\(", "i");
    assert.equal(rawCheck.test(payload.compiledCssThemes), false);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("IPv6 [::1] loopback accepted and data:text/html / subframe splash guard prevents unintended overlays", () => {
  assert.ok(PAGE_URL.test("https://[::1]:61234/"));
  assert.ok(PAGE_URL.test("http://[::1]:8080/app"));
  assert.ok(WS_URL.test("ws://[::1]:9222/devtools/page/abc"));
  assert.equal(PAGE_URL.test("https://evil.example/"), false);
  assert.throws(() => new Cdp("ws://192.168.1.50:9222/devtools/page/1"), /仅允许本机宿主/);

  const splashFnSrc = buildZeroMsSplashBlock();
  const dataEnv = makeEpoch6FakeDom({ location: { protocol: "data:", hostname: "", href: "data:text/html,loading" } });
  vm.runInNewContext(splashFnSrc, dataEnv.sandbox);
  assert.equal(dataEnv.docEl.querySelector("#agy-tools-0ms-splash"), null, "data:text/html must never mount 0ms splash");
  dataEnv.cleanupTimers();

  const subframeEnv = makeEpoch6FakeDom({ top: {}, location: { protocol: "https:", hostname: "127.0.0.1" } });
  vm.runInNewContext(splashFnSrc, subframeEnv.sandbox);
  assert.equal(subframeEnv.docEl.querySelector("#agy-tools-0ms-splash"), null, "subframe must never mount 0ms splash");
  subframeEnv.cleanupTimers();
});

test("Host runtime theme.cjs evaluates rewritten hasRules, mounts BetterGravity/Willow FX, respects PerfGuard, and destroys cleanly", async () => {
  const env = makeEpoch6FakeDom();
  const { makeNode, docEl, body, root, head, sandbox, cleanupTimers } = env;
  try {
    const welcome = makeNode(1, "div");
    welcome.className = "pt-[30vh]";
    const title = makeNode(1, "h1", "Welcome back");
    welcome.append(title);

    const card = makeNode(1, "div");
    card.className = "relative";
    const pre = makeNode(1, "pre", "console.log(1)");
    card.append(pre);
    root.append(welcome, card);

    const mgr = new CssThemeManager({ builtinDir: path.join(ROOT, "Antigravity-Dream-Skin/assets/css-themes") });
    const compiled = mgr.compileActiveThemes(["builtin:catppuccin-turbo"]);
    const fn = vm.runInNewContext("(" + installTheme.toString() + ")", sandbox);
    const st1 = await fn({
      owner: "e6-test",
      skinEnabled: false,
      compiledCssThemes: compiled.css,
      cssHasRules: compiled.hasRules,
      cssThemesKey: compiled.key,
      catppuccinAccentEnabled: true,
      catppuccinFlavor: "latte",
      catppuccinAccent: "mauve",
      willowColorEnabled: true,
      willowWorkspaceColor: "purple",
      willowHomeGlowEnabled: true,
      willowStreamRevealEnabled: true,
      performanceGuardEnabled: false,
      compiledPresetsCss: buildCatppuccinAccentCss("latte", "mauve") + "\n" + buildWillowColorCss("purple"),
    });

    assert.ok(st1.hasRulesCount >= 10);
    assert.equal(body.classList.contains("ctp-latte-mode"), true);
    assert.equal(docEl.classList.contains("agy-willow-color-on"), true);
    assert.equal(docEl.classList.contains("agy-willow-stream-reveal"), true);
    assert.ok(head.querySelector("#agy-bg-presets-v2"), "preset stylesheet mounted");
    assert.ok(docEl.querySelector("#agy-willow-home-glow"), "home aurora glow mounted on welcome screen");
    assert.equal(card.hasAttribute("data-agy-has-0"), true, "div.relative marked via attribute selector");

    // Conversation with existing history: toggle stream-reveal ON to seed existing blocks silently
    await sandbox.window.__agyDreamSkinV2.update({ owner: "e6-test", willowStreamRevealEnabled: false });
    welcome.remove();
    const existingAssistant = makeNode(1, "div");
    existingAssistant.setAttribute("data-message-author-role", "assistant");
    const oldP = makeNode(1, "p", "old message");
    existingAssistant.append(oldP);
    root.append(existingAssistant);
    await sandbox.window.__agyDreamSkinV2.update({ owner: "e6-test", willowStreamRevealEnabled: true });
    assert.equal(docEl.querySelector("#agy-willow-home-glow"), null, "home aurora glow hides in conversation");
    assert.equal(oldP.hasAttribute("data-agy-stream-reveal"), false, "initial existing block seeded without replay animation");

    // Newly streamed assistant paragraph gets stream-reveal attribute after next scan
    const newP = makeNode(1, "p", "streamed chunk");
    existingAssistant.append(newP);
    await sandbox.window.__agyDreamSkinV2.update({ owner: "e6-test", willowStreamRevealEnabled: true });
    assert.equal(newP.getAttribute("data-agy-stream-reveal"), "1");

    // Restore welcome and verify PerfGuard suppresses home glow & stream reveal animations
    existingAssistant.remove();
    root.append(welcome);
    await sandbox.window.__agyDreamSkinV2.update({ owner: "e6-test", willowHomeGlowEnabled: true, performanceGuardEnabled: false });
    assert.ok(docEl.querySelector("#agy-willow-home-glow"), "home glow re-mounts back on welcome screen");

    await sandbox.window.__agyDreamSkinV2.update({
      owner: "e6-test",
      performanceGuardEnabled: true,
    });
    const stGuard = sandbox.window.__agyDreamSkinV2.status();
    assert.equal(stGuard.performanceGuardEnabled, true);
    assert.equal(docEl.classList.contains("agy-perf-guard"), true);
    assert.equal(docEl.classList.contains("agy-willow-stream-reveal"), false);
    assert.equal(docEl.querySelector("#agy-willow-home-glow"), null);

    // destroy() restores everything cleanly
    sandbox.window.__agyDreamSkinV2.destroy();
    assert.equal(head.querySelector("#agy-bg-presets-v2"), null);
    assert.equal(body.classList.contains("ctp-latte-mode"), false);
    assert.equal(docEl.classList.contains("agy-willow-color-on"), false);
    assert.equal(docEl.classList.contains("agy-perf-guard"), false);
    assert.equal(card.hasAttribute("data-agy-has-0"), false);
  } finally {
    cleanupTimers();
  }
});

test("Gemineko bug fixes: heroic-live uses active action sprites, ask-stage tracks option hover, PNG battle report downloads", () => {
  const env = makeEpoch6FakeDom();
  const { makeNode, docEl, root, downloads, sandbox, cleanupTimers } = env;
  try {
    const composer = makeNode(1, "div");
    composer.setAttribute("data-testid", "agent-input-box");
    const panel = makeNode(1, "section");
    panel.setAttribute("data-testid", "question-panel");
    const optA = makeNode(1, "button", "Option A");
    optA.setAttribute("data-testid", "ask-question-option");
    const optB = makeNode(1, "button", "Option B");
    optB.setAttribute("data-testid", "ask-question-option");
    panel.append(optA, optB);
    root.append(composer, panel);

    const compScript = buildHostCompanionBootstrapScript({
      owner: "e6-comp",
      mediaOrigin: "http://127.0.0.1:45555",
      mediaToken: "tok",
      config: {
        enabled: true,
        roleMode: "neon",
        widgetSlots: { "corner-watermark": "official-wm-heroic-live", "ask-stage": "official-as-ponder-stage" },
      },
      activity: { active: true, action: "editing", role: "neon", modelLabel: "Gemini 4 Neon" },
    });
    vm.runInNewContext(compScript, sandbox);

    const wmImg = docEl.querySelector("img.agy-wm-sprite");
    assert.ok(wmImg, "heroic-live watermark image mounted");
    assert.ok(String(wmImg.src || "").includes("neon-editing.png"), `expected neon-editing.png, got ${wmImg.src}`);
    assert.ok(String(wmImg.src || "").includes("pack=heroic"), `expected pack=heroic query param, got ${wmImg.src}`);

    sandbox.window.__agyHiveCompanionV1.setActivity({ active: true, action: "thinking", role: "neon" });
    assert.ok(String(wmImg.src || "").includes("neon-thinking.png"), `expected neon-thinking.png after activity change, got ${wmImg.src}`);

    // Ask Stage hover highlights option B letter in thought bubble
    optB.dispatchEvent({ type: "mouseenter" });
    const letters = panel.querySelectorAll(".agy-ask-opt-letter");
    assert.equal(letters.length, 2);
    assert.equal(letters[0].classList.contains("is-lit"), false);
    assert.equal(letters[1].classList.contains("is-lit"), true);
    optB.dispatchEvent({ type: "mouseleave" });

    // Telemetry Deck battle report PNG triggers real anchor download
    const tdScript = buildHostTelemetryDeckBootstrapScript({
      owner: "e6-td",
      renderer: "holo-cone",
      role: "neon",
      overview: {
        today: { totalTokens: 12500, cacheHitPct: 48, sessionCount: 2, activeMs: 120000 },
        current: { modelLabel: "Gemini 4", contextPct: 22 },
        quota: {},
      },
    });
    vm.runInNewContext(tdScript, sandbox);
    sandbox.window.__agyTelemetryDeckV1.openPanel();
    const pngBtn = docEl.querySelectorAll("button.agy-td-btn").find((b) => String(b.textContent).includes("战报PNG"));
    assert.ok(pngBtn, "PNG export button rendered");
    pngBtn.click();
    assert.equal(downloads.length, 1);
    assert.match(downloads[0].download, /^antigravity-battle-report-.*\.png$/);
    assert.ok(downloads[0].href.startsWith("data:image/png;base64,"));

    sandbox.window.__agyTelemetryDeckV1.destroy();
    sandbox.window.__agyHiveCompanionV1.destroy();
  } finally {
    cleanupTimers();
  }
});

test("Hachimi expanded settings, WebView2 shell detection, and migration profile persistence work end to end", () => {
  assert.equal(sanitizeHubConfig({ hachimiShellMode: "webview2" }).hachimiShellMode, "webview2");
  assert.equal(sanitizeHubConfig({ hachimiShellMode: "bad-value" }).hachimiShellMode, "electron");

  const captured = captureHostProfile({
    enabled: true,
    performanceGuardEnabled: true,
    catppuccinAccentEnabled: true,
    catppuccinFlavor: "frappe",
    catppuccinAccent: "sapphire",
    willowColorEnabled: true,
    willowWorkspaceColor: "teal",
    willowHomeGlowEnabled: true,
    willowStreamRevealEnabled: true,
  }, {});
  assert.equal(captured.skin.performanceGuardEnabled, true);
  assert.equal(captured.skin.catppuccinFlavor, "frappe");
  assert.equal(captured.skin.catppuccinAccent, "sapphire");
  assert.equal(captured.skin.willowWorkspaceColor, "teal");
  assert.equal(captured.skin.willowHomeGlowEnabled, true);
  assert.equal(captured.skin.willowStreamRevealEnabled, true);

  const restored = mergeRestoredProfile({ enabled: false }, {}, captured, { forceSkinEnabled: true });
  assert.equal(restored.skinPatch.performanceGuardEnabled, true);
  assert.equal(restored.skinPatch.catppuccinAccentEnabled, true);
  assert.equal(restored.skinPatch.catppuccinFlavor, "frappe");
  assert.equal(restored.skinPatch.willowWorkspaceColor, "teal");

  const shellExe = resolveShellExe();
  if (process.platform === "win32") {
    assert.ok(shellExe.endsWith("HachimiPetShell.exe"), `expected HachimiPetShell.exe, got ${shellExe}`);
  }
  const svc = createHachimiPetService({ enabled: false, shellMode: "webview2" });
  const st = svc.getState();
  assert.equal(st.shellMode, "webview2");
  assert.equal(st.settings.hudScale, 1);
  assert.equal(st.settings.hudGap, 6);
  assert.equal(typeof st.settings.autoSchemeByModel, "boolean");
  assert.equal(typeof st.settings.safetyGateEnabled, "boolean");
  assert.equal(st.webview2Available, process.platform === "win32" && Boolean(shellExe));

  const mainSrc = fs.readFileSync(path.join(ROOT, "src-hub/main.cjs"), "utf8");
  for (const skinKey of [
    "performanceGuardEnabled",
    "catppuccinAccentEnabled",
    "catppuccinFlavor",
    "catppuccinAccent",
    "willowColorEnabled",
    "willowWorkspaceColor",
    "willowHomeGlowEnabled",
    "willowStreamRevealEnabled",
  ]) {
    assert.ok(mainSrc.includes(`'${skinKey}'`), `src-hub/main.cjs must whitelist skin key ${skinKey}`);
  }
  for (const hKey of ["hudScale", "hudGap", "autoSchemeByModel", "safetyGateEnabled", "interceptRiskyOnly", "interceptAllCommands"]) {
    assert.ok(mainSrc.includes(`'${hKey}'`), `src-hub/main.cjs must whitelist Hachimi key ${hKey}`);
  }
});

test("Epoch 6 Static Redlines: zero raw relational selectors, zero innerText, zero taskkill across modified/new .cjs files", () => {
  const files = [
    "Antigravity-Dream-Skin/src/domain/css-has-rewriter.cjs",
    "Antigravity-Dream-Skin/src/domain/bettergravity-presets.cjs",
    "Antigravity-Dream-Skin/src/domain/css-themes.cjs",
    "Antigravity-Dream-Skin/src/domain/settings.cjs",
    "Antigravity-Dream-Skin/src/domain/theme-loader.cjs",
    "Antigravity-Dream-Skin/src/domain/startup-asar-patcher.cjs",
    "Antigravity-Dream-Skin/src/host/theme.cjs",
    "Antigravity-Dream-Skin/src/host/companion-runtime.cjs",
    "Antigravity-Dream-Skin/src/host/telemetry-deck-runtime.cjs",
    "Antigravity-Hachimi-Pet/plugin/app/electron/pet-service.cjs",
    "Antigravity-Hachimi-Pet/plugin/app/electron/bridge-server.cjs",
    "Antigravity-Hachimi-Pet/src-app/electron/pet-service.cjs",
    "Antigravity-Hachimi-Pet/src-app/electron/bridge-server.cjs",
    "Antigravity-Cat-Widget/src/renderer/renderer.cjs",
    "shared/account-profile.cjs",
    "shared/host.cjs",
    "src-hub/main.cjs",
    "src-hub/migration.cjs",
  ];
  const rawHasRe = new RegExp(":" + "ha" + "s\\s*\\(");
  const innerRe = new RegExp("\\.inner" + "Text\\b");
  const killRe = new RegExp("\\btask" + "kill\\b", "i");
  for (const rel of files) {
    const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.equal(rawHasRe.test(content), false, `${rel} must not contain raw relational pseudo-selector`);
    assert.equal(innerRe.test(content), false, `${rel} must not reference innerText`);
    assert.equal(killRe.test(content), false, `${rel} must never call taskkill`);
  }
});
