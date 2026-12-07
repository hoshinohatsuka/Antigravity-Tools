"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

const {
  VOICE_LINES_72,
  VOICE_KEYWORD_RULES,
  VOICE_FESTIVAL_DATES,
  STARTUP_RELAY_VOICES,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/voice-catalog-data.cjs"));
const {
  buildHostVoiceRuntimeSnippet,
  pickVoiceVariant,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/voice-runtime.cjs"));
const {
  STARTUP_MIN_LOCK_MS,
  STARTUP_AUDIO_MANIFEST,
  STARTUP_SUBTITLES,
  SISTER_GEM_ANCHOR,
  computeBfsWavefront,
  computeLogZoomCamera,
  buildHostStartupBootstrapScript,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/startup-runtime.cjs"));
const {
  STARTUP_CONSTELLATION_MAP,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/startup-constellation-data.cjs"));
const {
  generateNormalMapPixels,
  createRippleRingBuffer,
  buildHostLightCrystalBootstrapScript,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/light-crystal-labs.cjs"));
const {
  TELEMETRY_DECK_PACK_META,
  buildHostTelemetryDeckBootstrapScript,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/telemetry-deck-runtime.cjs"));
const {
  MODEL_REASONING_STYLE_META,
  MODEL_SELECTOR_RENDERER_META,
  harvestNativeModelCatalog,
  buildHostModelReasoningBootstrapScript,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/model-reasoning-runtime.cjs"));
const {
  CRYSTAL_STORY_CURRENT_CHAPTER,
  CRYSTAL_STORY_CHAPTERS,
  EASTER_EGG_CATALOG,
  PUBLIC_EASTER_EGG_IDS,
  buildHostEasterEggsRuntimeSnippet,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/easter-eggs-runtime.cjs"));
const {
  installTheme,
  isNightLampWindow,
  shortenModelPillName,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/theme.cjs"));
const {
  NEKO_PATTERN_REPL,
  buildTranslationPayload,
  translateText,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs"));
const { DEFAULT_SETTINGS, DreamSkinSettings } = require(path.join(
  ROOT,
  "Antigravity-Dream-Skin/src/domain/settings.cjs"
));
const { DreamSkinThemeLoader } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/theme-loader.cjs"));
const { LoopbackMediaServer } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/media-server.cjs"));
const {
  sanitizeHostProfile,
  countActiveHostFeatures,
  mergeRestoredProfile,
} = require(path.join(ROOT, "src-hub/migration.cjs"));

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, { agent: false }, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      })
      .on("error", reject);
  });
}

function createHostDomHarness() {
  const listeners = { window: new Map(), document: new Map() };
  const byId = new Map();
  let intervalId = 1;
  const intervals = new Map();

  function makeClassList(el) {
    return {
      add(...cls) {
        const set = new Set((el.className || "").split(/\s+/).filter(Boolean));
        for (const c of cls) set.add(c);
        el.className = Array.from(set).join(" ");
      },
      remove(...cls) {
        const set = new Set((el.className || "").split(/\s+/).filter(Boolean));
        for (const c of cls) set.delete(c);
        el.className = Array.from(set).join(" ");
      },
      toggle(c, force) {
        const has = this.contains(c);
        const next = force === undefined ? !has : Boolean(force);
        if (next) this.add(c);
        else this.remove(c);
        return next;
      },
      contains(c) {
        return (el.className || "").split(/\s+/).filter(Boolean).includes(c);
      },
    };
  }

  function collectElements(node, list = []) {
    if (!node || !node.children) return list;
    for (const child of node.children) {
      if (child.nodeType === 1) {
        list.push(child);
        collectElements(child, list);
      }
    }
    return list;
  }

  function matchSingleSelector(el, rawSel) {
    const sel = rawSel.trim();
    if (!sel) return false;
    if (sel.startsWith("#")) return el.id === sel.slice(1);
    if (sel.startsWith(".")) return el.classList.contains(sel.slice(1));
    if (sel.startsWith("[")) {
      const m = sel.match(/^\[([^=\]]+)(?:(\*?)=["']?([^"'\]]*)["']?)?\]/i);
      if (!m) return false;
      const val = el.getAttribute(m[1]);
      if (!m[2] && !m[3]) return val !== null;
      if (m[2] === "*") return String(val || "").toLowerCase().includes(String(m[3] || "").toLowerCase());
      return String(val || "").toLowerCase() === String(m[3] || "").toLowerCase();
    }
    const tagOnly = sel.replace(/\[.*$/, "").replace(/\..*$/, "");
    if (tagOnly && el.tagName.toLowerCase() !== tagOnly.toLowerCase()) return false;
    if (sel.includes(".")) {
      const cls = sel.split(".")[1].split("[")[0];
      if (!el.classList.contains(cls)) return false;
    }
    return true;
  }

  function matchAnySelector(el, selector) {
    return selector.split(",").some((part) => matchSingleSelector(el, part));
  }

  function createNode(nodeType, tagName = "") {
    const attrs = new Map();
    const styleProps = new Map();
    const evMap = new Map();
    let _textContent = "";
    let _nodeValue = "";
    const el = {
      nodeType,
      tagName: String(tagName || "").toUpperCase(),
      id: "",
      className: "",
      parentElement: null,
      children: [],
      childNodes: [],
      attributes: [],
      get firstElementChild() {
        return el.children.find((c) => c.nodeType === 1) || null;
      },
      get nextElementSibling() {
        if (!el.parentElement) return null;
        const sibs = el.parentElement.children.filter((c) => c.nodeType === 1);
        const i = sibs.indexOf(el);
        return i >= 0 && i + 1 < sibs.length ? sibs[i + 1] : null;
      },
      get isConnected() {
        let cur = el;
        while (cur) {
          if (cur === docEl) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === el) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      matches(sel) {
        return matchAnySelector(el, sel);
      },
      get textContent() {
        if (nodeType === 3) return _nodeValue;
        if (el.childNodes.length === 0) return _textContent;
        return el.childNodes.map((c) => c.textContent).join("");
      },
      set textContent(v) {
        if (nodeType === 3) {
          _nodeValue = String(v ?? "");
          return;
        }
        el.childNodes.length = 0;
        el.children.length = 0;
        _textContent = String(v ?? "");
        if (_textContent) {
          const tn = createNode(3);
          tn.nodeValue = _textContent;
          tn.parentElement = el;
          el.childNodes.push(tn);
        }
      },
      get nodeValue() {
        return _nodeValue;
      },
      set nodeValue(v) {
        _nodeValue = String(v ?? "");
      },
      style: {
        setProperty(k, val) {
          styleProps.set(k, String(val));
        },
        getPropertyValue(k) {
          return styleProps.get(k) || "";
        },
        getPropertyPriority() {
          return "";
        },
        removeProperty(k) {
          styleProps.delete(k);
        },
      },
      setAttribute(k, v) {
        attrs.set(String(k), String(v));
        if (k === "id") {
          el.id = String(v);
          byId.set(el.id, el);
        } else if (k === "role") {
          el.role = String(v);
        }
      },
      getAttribute(k) {
        if (k === "id") return el.id || null;
        return attrs.has(String(k)) ? attrs.get(String(k)) : null;
      },
      removeAttribute(k) {
        attrs.delete(String(k));
        if (k === "id" && el.id) {
          byId.delete(el.id);
          el.id = "";
        }
      },
      hasAttribute(k) {
        return attrs.has(String(k));
      },
      append(...items) {
        for (const it of items) {
          if (!it) continue;
          const child = typeof it === "string" ? Object.assign(createNode(3), { nodeValue: it }) : it;
          if (child.parentElement) {
            const idx = child.parentElement.childNodes.indexOf(child);
            if (idx >= 0) child.parentElement.childNodes.splice(idx, 1);
            const idx2 = child.parentElement.children.indexOf(child);
            if (idx2 >= 0) child.parentElement.children.splice(idx2, 1);
          }
          child.parentElement = el;
          el.childNodes.push(child);
          if (child.nodeType === 1) el.children.push(child);
          if (child.id) byId.set(child.id, child);
        }
      },
      appendChild(c) {
        el.append(c);
        return c;
      },
      prepend(...items) {
        for (const it of items.slice().reverse()) {
          if (!it) continue;
          it.parentElement = el;
          el.childNodes.unshift(it);
          if (it.nodeType === 1) el.children.unshift(it);
          if (it.id) byId.set(it.id, it);
        }
      },
      insertBefore(newNode, refNode) {
        if (!refNode) return el.appendChild(newNode);
        newNode.parentElement = el;
        const ci = el.children.indexOf(refNode);
        const ni = el.childNodes.indexOf(refNode);
        if (ni >= 0) el.childNodes.splice(ni, 0, newNode);
        else el.childNodes.push(newNode);
        if (newNode.nodeType === 1) {
          if (ci >= 0) el.children.splice(ci, 0, newNode);
          else el.children.push(newNode);
        }
        if (newNode.id) byId.set(newNode.id, newNode);
        return newNode;
      },
      remove() {
        if (el.id && byId.get(el.id) === el) byId.delete(el.id);
        if (!el.parentElement) return;
        const i1 = el.parentElement.childNodes.indexOf(el);
        if (i1 >= 0) el.parentElement.childNodes.splice(i1, 1);
        const i2 = el.parentElement.children.indexOf(el);
        if (i2 >= 0) el.parentElement.children.splice(i2, 1);
        el.parentElement = null;
      },
      closest(sel) {
        let cur = el;
        while (cur && cur.nodeType === 1) {
          if (matchAnySelector(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector(sel) {
        return el.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const all = collectElements(el);
        return all.filter((n) => matchAnySelector(n, sel));
      },
      getBoundingClientRect() {
        return { left: 100, top: 100, right: 300, bottom: 260, width: 200, height: 160 };
      },
      addEventListener(type, fn) {
        if (!evMap.has(type)) evMap.set(type, new Set());
        evMap.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        evMap.get(type)?.delete(fn);
      },
      dispatch(type, ev = {}) {
        for (const fn of Array.from(evMap.get(type) || [])) fn({ target: el, stopPropagation() {}, ...ev });
      },
    };
    el.classList = makeClassList(el);
    return el;
  }

  const docEl = createNode(1, "HTML");
  const head = createNode(1, "HEAD");
  const body = createNode(1, "BODY");
  docEl.append(head, body);

  const root = createNode(1, "MAIN");
  root.setAttribute("id", "root");
  root.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 });
  body.append(root);

  const documentObj = {
    documentElement: docEl,
    head,
    body,
    hidden: false,
    contains(target) {
      return docEl.contains(target);
    },
    getElementById(id) {
      const hit = byId.get(id);
      if (hit && hit.isConnected) return hit;
      return collectElements(docEl).find((n) => n.id === id) || null;
    },
    createElement(tag) {
      return createNode(1, tag);
    },
    createElementNS(_ns, tag) {
      return createNode(1, tag);
    },
    createTreeWalker(rootNode) {
      const texts = [];
      (function walk(n) {
        for (const c of n.childNodes || []) {
          if (c.nodeType === 3) texts.push(c);
          else walk(c);
        }
      })(rootNode);
      let idx = 0;
      return {
        nextNode() {
          return idx < texts.length ? texts[idx++] : null;
        },
      };
    },
    querySelector(sel) {
      return docEl.querySelector(sel);
    },
    querySelectorAll(sel) {
      return docEl.querySelectorAll(sel);
    },
    addEventListener(type, fn) {
      if (!listeners.document.has(type)) listeners.document.set(type, new Set());
      listeners.document.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.document.get(type)?.delete(fn);
    },
  };

  class MockMutationObserver {
    constructor() {}
    observe() {}
    disconnect() {}
  }

  class MockResizeObserver {
    constructor() {}
    observe() {}
    disconnect() {}
  }

  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    location: { href: "http://127.0.0.1:0/chat", protocol: "http:" },
    navigator: { userAgent: "Antigravity/1.107.0", clipboard: { writeText: async () => {} } },
    document: documentObj,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: MockMutationObserver,
    ResizeObserver: MockResizeObserver,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ backgroundColor: "rgb(15, 23, 42)", color: "rgb(226, 232, 240)" }),
    requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    setInterval(fn) {
      const id = intervalId++;
      intervals.set(id, fn);
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
    setTimeout,
    clearTimeout,
    addEventListener(type, fn) {
      if (!listeners.window.has(type)) listeners.window.set(type, new Set());
      listeners.window.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.window.get(type)?.delete(fn);
    },
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    encodeURIComponent,
    decodeURIComponent,
  };
  win.window = win;
  win.self = win;

  return { win, document: documentObj, docEl, root, createNode, intervals };
}

test("Epoch 7 Step 1: 72 neon voice MP3s on disk + 8 keyword rules + media-server fallback + voice runtime compile", async () => {
  const keys = Object.keys(VOICE_LINES_72);
  assert.equal(keys.length, 72);
  assert.equal(VOICE_KEYWORD_RULES.length, 8);
  assert.ok(VOICE_FESTIVAL_DATES.solar && VOICE_FESTIVAL_DATES.lunarByYear);
  for (const role of ["neon", "hydrogen", "carbon", "claude", "gpt"]) {
    assert.ok(STARTUP_RELAY_VOICES[role], `missing startup relay line for ${role}`);
  }

  const neonVoiceDir = path.join(ROOT, "Antigravity-Dream-Skin/assets/gemineko-hive/audio/voices/neon");
  for (const id of keys) {
    const entry = VOICE_LINES_72[id];
    for (const role of ["neon", "hydrogen", "carbon", "claude", "gpt"]) {
      assert.ok(entry.roles[role]?.zh, `${id} missing ${role}.zh`);
      assert.ok(entry.roles[role]?.en, `${id} missing ${role}.en`);
    }
    assert.equal(fs.existsSync(path.join(neonVoiceDir, `${id}.mp3`)), true, `missing ${id}.mp3 in neon voice dir`);
  }

  const v = pickVoiceVariant("greet-morning", "claude", "zh");
  assert.ok(v && typeof v === "string");

  const snippet = buildHostVoiceRuntimeSnippet();
  assert.doesNotThrow(() => new vm.Script(snippet));
  assert.match(snippet, /playbackRate\s*[:=]\s*1(?:\.0)?\b/);
  assert.ok(snippet.includes("checkActivityTransition"));

  const ms = new LoopbackMediaServer({
    hiveAssetsDir: path.join(ROOT, "Antigravity-Dream-Skin/assets/gemineko-hive"),
  });
  await ms.start();
  try {
    const firstId = keys[0];
    const url = ms.hiveAudioUrl(`voices/claude/${firstId}.mp3`);
    const res = await httpGet(url);
    assert.equal(res.status, 200);
    assert.ok(res.body.length > 100);
  } finally {
    await ms.close();
  }
});

test("Epoch 7 Step 2: 3D log-zoom, 8-seed BFS wavefront, 8 startup MP3s on disk, bilingual subtitles & 420ms skip lock", () => {
  assert.ok(STARTUP_MIN_LOCK_MS >= 420);
  assert.equal(STARTUP_AUDIO_MANIFEST.length, 8);
  assert.equal(typeof STARTUP_SUBTITLES.zh, "string");
  assert.ok(STARTUP_SUBTITLES.zh.length > 0);
  assert.equal(typeof STARTUP_SUBTITLES.en, "string");
  assert.ok(STARTUP_SUBTITLES.en.length > 0);

  const audioRoot = path.join(ROOT, "Antigravity-Dream-Skin/assets/gemineko-hive/audio");
  for (const rel of STARTUP_AUDIO_MANIFEST) {
    assert.equal(fs.existsSync(path.join(audioRoot, rel)), true, `missing startup audio ${rel}`);
  }

  assert.equal(STARTUP_CONSTELLATION_MAP.stars.length, 472);
  const bfs = computeBfsWavefront(STARTUP_CONSTELLATION_MAP.stars, STARTUP_CONSTELLATION_MAP.edges, SISTER_GEM_ANCHOR);
  assert.equal(bfs.seedCount, 8);
  assert.equal(bfs.progressByStar.length, 472);
  assert.ok(bfs.maxHop >= 1);
  assert.ok(bfs.progressByStar.some((p) => p > 0 && p < 1));

  const earCam = computeLogZoomCamera(0.1);
  const midCam = computeLogZoomCamera(1.0);
  const wideCam = computeLogZoomCamera(2.0);
  assert.equal(earCam.zoom, 4.5);
  assert.equal(earCam.phase, "ear-hold");
  assert.equal(midCam.phase, "log-zoom-out");
  assert.ok(midCam.zoom > 1 && midCam.zoom < 4.5);
  assert.equal(wideCam.zoom, 1);
  assert.equal(wideCam.phase, "panorama");

  const script = buildHostStartupBootstrapScript({
    owner: "test",
    mediaOrigin: "http://127.0.0.1:49999",
    mediaToken: "tok",
    enabled: true,
    audioEnabled: true,
    role: "hydrogen",
    style: "starlight-sketch",
    performanceGuardEnabled: false,
  });
  assert.doesNotThrow(() => new vm.Script(script));
  assert.ok(script.includes("computeLogZoomCamera"));
  assert.ok(script.includes("computeBfsWavefront"));
});

test("Epoch 7 Step 3: SVG feDisplacementMap lens, normal map pixels, 8-slot FIFO ripples & strict zeroBlur", () => {
  const px = generateNormalMapPixels(128, 0.16);
  assert.equal(px.length, 128 * 128 * 4);
  assert.ok(px instanceof Uint8ClampedArray);

  const rb = createRippleRingBuffer(8);
  assert.equal(rb.capacity, 8);
  assert.equal(rb.slots.length, 8);
  for (let i = 0; i < 10; i++) {
    rb.push((i + 1) / 12, 0.5, 1.0);
  }
  assert.equal(rb.activeCount(), 8);
  rb.advance(0.1);
  rb.clear();
  assert.equal(rb.activeCount(), 0);

  const script = buildHostLightCrystalBootstrapScript({
    owner: "test",
    mode: "liquid",
    zeroBlur: true,
    performanceGuardEnabled: false,
  });
  assert.doesNotThrow(() => new vm.Script(script));
  assert.ok(script.includes("agy-liquid-lens-svg"));
  assert.ok(script.includes("feDisplacementMap"));
  assert.ok(script.includes("backdrop-filter:none!important") || script.includes("backdrop-filter: none !important"));
});

test("Epoch 7 Step 4: True 3D holo deck (cone/prism/nebula), 9 model selectors, native catalog harvest & 4 reasoning paradigms", () => {
  const tdIds = TELEMETRY_DECK_PACK_META.map((x) => x.id);
  assert.ok(tdIds.includes("holo-cone"));
  assert.ok(tdIds.includes("holo-prism"));
  assert.ok(tdIds.includes("holo-nebula"));

  const msIds = MODEL_SELECTOR_RENDERER_META.map((x) => x.id).filter((id) => id !== "native");
  assert.equal(msIds.length, 9);
  const rcIds = MODEL_REASONING_STYLE_META.map((x) => x.id).filter((id) => id !== "native");
  assert.equal(rcIds.length, 4);

  const harvested = harvestNativeModelCatalog(null);
  assert.ok(Array.isArray(harvested) && harvested.length >= 4);

  for (const renderer of ["official-td-holo-cone", "official-td-holo-prism", "official-td-holo-nebula"]) {
    const tdScript = buildHostTelemetryDeckBootstrapScript({
      owner: "test",
      mediaOrigin: "http://127.0.0.1:49999",
      mediaToken: "tok",
      role: "neon",
      widgetSlots: { "telemetry-deck": renderer },
      performanceGuardEnabled: false,
    });
    assert.doesNotThrow(() => new vm.Script(tdScript));
    assert.ok(tdScript.includes("setPrismAngles"));
  }

  for (const ms of msIds) {
    const mrScript = buildHostModelReasoningBootstrapScript({
      owner: "test",
      widgetSlots: {
        "model-selector": `official-ms-${ms}`,
        "reasoning-control": "official-rc-astrolabe-arc",
      },
      performanceGuardEnabled: false,
    });
    assert.doesNotThrow(() => new vm.Script(mrScript));
  }
});

test("Epoch 7 Step 5: Home 3D emblem, night lamp 23:00-05:00 window, 32-line code fold & Willow short model pill + clean destroy", async () => {
  assert.equal(isNightLampWindow(new Date("2026-12-07T23:00:00")), true);
  assert.equal(isNightLampWindow(new Date("2026-12-07T04:59:00")), true);
  assert.equal(isNightLampWindow(new Date("2026-12-07T05:00:00")), false);
  assert.equal(isNightLampWindow(new Date("2026-12-07T14:00:00")), false);

  assert.equal(shortenModelPillName("Gemini 4 Pro"), "4 Pro");
  assert.equal(shortenModelPillName("Gemini 3 Flash Extended"), "3 Flash");
  assert.equal(shortenModelPillName("Claude Opus 4.6 (Thinking)"), "Opus 4.6");
  assert.equal(shortenModelPillName("GPT-OSS 120B (Medium)"), "GPT-OSS");

  const env = createHostDomHarness();
  const welcome = env.createNode(1, "DIV");
  welcome.setAttribute("data-testid", "welcome-screen");
  const cardBtn = env.createNode(1, "BUTTON");
  cardBtn.textContent = "Welcome back card";
  welcome.append(cardBtn);

  const preLong = env.createNode(1, "PRE");
  const codeLong = env.createNode(1, "CODE");
  codeLong.className = "language-javascript";
  codeLong.textContent = Array.from({ length: 36 }, (_, i) => `const line${i} = ${i};`).join("\n");
  preLong.append(codeLong);

  const preShort = env.createNode(1, "PRE");
  const codeShort = env.createNode(1, "CODE");
  codeShort.textContent = "const a = 1;\nconst b = 2;";
  preShort.append(codeShort);

  const pillBtn = env.createNode(1, "BUTTON");
  pillBtn.setAttribute("data-testid", "model-selector-trigger");
  pillBtn.textContent = "Gemini 4 Pro";

  env.root.append(welcome, preLong, preShort, pillBtn);

  const sandbox = vm.createContext(env.win);
  const fn = vm.runInNewContext("(" + installTheme.toString() + ")", sandbox);
  const status = await fn({
    owner: "test-e7",
    skinEnabled: true,
    wallpaperEnabled: false,
    mediaOrigin: "http://127.0.0.1:49999",
    mediaToken: "tok",
    hiveHomeEmblemEnabled: true,
    hiveNightLampEnabled: true,
    hiveNightLampForcePreview: true,
    hiveCodeFoldEnabled: true,
    willowShortModelPillEnabled: true,
  });

  assert.equal(status.applied, true);
  assert.equal(status.hiveHomeEmblemEnabled, true);
  assert.equal(status.hiveNightLampEnabled, true);
  assert.equal(status.hiveCodeFoldEnabled, true);
  assert.equal(status.willowShortModelPillEnabled, true);

  const emblem = env.document.getElementById("agy-home-crystal-emblem");
  assert.ok(emblem, "home 3D crystal emblem mounted");
  assert.ok(emblem.querySelector(".agy-hce-gem").getAttribute("src").includes("home-star-gem-dark.png"));

  const lamp = env.document.getElementById("agy-night-lamp-layer");
  assert.ok(lamp, "night lamp layer mounted under force preview");

  const longBar = preLong.querySelector(".agy-code-sticky-bar");
  assert.ok(longBar, "sticky code bar mounted for >= 32 lines");
  assert.equal(preShort.querySelector(".agy-code-sticky-bar"), null, "short <32-line block untouched");
  const foldBtn = longBar.querySelector(".agy-code-fold-btn");
  foldBtn.dispatch("click");
  assert.equal(preLong.classList.contains("agy-code-collapsed"), true);

  assert.equal(pillBtn.textContent, "4 Pro");

  await env.win.__agyDreamSkinV2.update({
    owner: "test-e7",
    skinEnabled: true,
    wallpaperEnabled: false,
    hiveHomeEmblemEnabled: false,
    hiveNightLampEnabled: false,
    hiveCodeFoldEnabled: false,
    willowShortModelPillEnabled: false,
  });
  assert.equal(env.document.getElementById("agy-home-crystal-emblem"), null);
  assert.equal(env.document.getElementById("agy-night-lamp-layer"), null);
  assert.equal(preLong.querySelector(".agy-code-sticky-bar"), null);
  assert.equal(preLong.classList.contains("agy-code-collapsed"), false);
  assert.equal(pillBtn.textContent, "Gemini 4 Pro");

  env.win.__agyDreamSkinV2.destroy();
  assert.equal(env.document.getElementById("agy-night-lamp-layer"), null);
});

test("Epoch 7 Step 6: 10-click Chapter 1 crystal story + 12/12 Supreme Parade + >=63 NEKO_PATTERN_REPL regexes", () => {
  assert.equal(CRYSTAL_STORY_CURRENT_CHAPTER, 1);
  assert.equal(CRYSTAL_STORY_CHAPTERS[0].id, "ch1-whisper");
  assert.equal(CRYSTAL_STORY_CHAPTERS[0].requiredClicks, 10);
  assert.ok(EASTER_EGG_CATALOG.length >= 12);
  assert.equal(PUBLIC_EASTER_EGG_IDS.size, 12);

  const eggSrc = buildHostEasterEggsRuntimeSnippet();
  assert.doesNotThrow(() => new vm.Script(eggSrc));
  assert.ok(eggSrc.includes("crystal-rattle.mp3"));
  assert.ok(eggSrc.includes("onHomeEmblemTap"));
  assert.ok(eggSrc.includes("triggerSupremeParade"));
  assert.ok(eggSrc.includes("neko-queen.png"));
  assert.ok(eggSrc.includes("ach-all-chorus"));

  const nekoKeys = Object.keys(NEKO_PATTERN_REPL);
  assert.ok(nekoKeys.length >= 63, `expected >= 63 NEKO_PATTERN_REPL keys, got ${nekoKeys.length}`);
  const payload = buildTranslationPayload("neko-zh", "");
  assert.ok(payload.patterns.length >= 63, `expected >= 63 patterns in neko-zh payload, got ${payload.patterns.length}`);
  for (const p of payload.patterns) {
    assert.doesNotThrow(() => new RegExp(p.source, p.flags || "i"), `bad regex ${p.source}`);
  }
  assert.equal(translateText("Explored 3 files", payload), "翻看了 3 个文件喵");
  assert.equal(translateText("Orchestrator Alpha", payload), "总管编排喵 Alpha");
  assert.equal(translateText("50% used", payload), "猫脑已占 50%");
});

test("Epoch 7 Step 7: All 5 default-OFF settings, migration round-trip & theme-loader forwarding + zero redlines", () => {
  const newKeys = [
    "hiveStartupAudioEnabled",
    "hiveHomeEmblemEnabled",
    "hiveNightLampEnabled",
    "hiveCodeFoldEnabled",
    "willowShortModelPillEnabled",
  ];
  for (const k of newKeys) {
    assert.equal(DEFAULT_SETTINGS[k], false, `${k} must default to false`);
  }

  const tmpDir = fs.mkdtempSync(path.join(ROOT, "tmp-e7-settings-"));
  try {
    const store = new DreamSkinSettings(path.join(tmpDir, "skin.json"));
    const updated = store.update({
      hiveStartupAudioEnabled: true,
      hiveHomeEmblemEnabled: true,
      hiveNightLampEnabled: true,
      hiveCodeFoldEnabled: true,
      willowShortModelPillEnabled: true,
    });
    for (const k of newKeys) {
      assert.equal(updated[k], true, `${k} should persist when enabled`);
    }

    const emptyProfile = sanitizeHostProfile({});
    assert.equal(countActiveHostFeatures(emptyProfile), 0);

    const enabledProfile = sanitizeHostProfile({ skin: updated });
    assert.equal(countActiveHostFeatures(enabledProfile), 5);
    const merged = mergeRestoredProfile({}, {}, enabledProfile, { applySkin: true });
    for (const k of newKeys) {
      assert.equal(merged.skinPatch[k], true);
    }

    const loader = new DreamSkinThemeLoader({
      rootDir: path.join(ROOT, "Antigravity-Dream-Skin"),
      suiteRoot: ROOT,
    });
    const params = loader.paramsPayload({ ...DEFAULT_SETTINGS, ...updated, performanceGuardEnabled: true }, {});
    assert.equal(params.hiveHomeEmblemEnabled, true);
    assert.equal(params.hiveNightLampEnabled, true);
    assert.equal(params.hiveCodeFoldEnabled, true);
    assert.equal(params.willowShortModelPillEnabled, true);
    assert.equal(params.hiveCompanion.performanceGuardEnabled, true);
    assert.equal(params.hiveEpoch3.performanceGuardEnabled, true);
    assert.equal(params.hiveEpoch3.startupAudioEnabled, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const forbiddenHas = ":" + "has(";
  const forbiddenInnerTextProp = ".inner" + "Text";
  const forbiddenTaskkillRe = new RegExp("\\btask" + "kill\\b", "i");
  const bigBase64Re = /data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]{100,}/;

  const scanDirs = [
    path.join(ROOT, "Antigravity-Dream-Skin/src/host"),
    path.join(ROOT, "src-hub"),
  ];
  for (const d of scanDirs) {
    for (const name of fs.readdirSync(d)) {
      if (!name.endsWith(".cjs")) continue;
      const src = fs.readFileSync(path.join(d, name), "utf8");
      assert.equal(src.includes(forbiddenHas), false, `${name} must not contain raw relational pseudo-selector`);
      assert.equal(src.includes(forbiddenInnerTextProp), false, `${name} must not access innerText property`);
      assert.equal(forbiddenTaskkillRe.test(src), false, `${name} must not invoke process kill command`);
      if (d.endsWith(path.join("src", "host"))) {
        assert.equal(bigBase64Re.test(src), false, `${name} must not inline large base64 images`);
      }
    }
  }
  for (const name of ["companion-runtime.cjs", "voice-runtime.cjs", "easter-eggs-runtime.cjs", "dock-drag-geometry.cjs"]) {
    const src = fs.readFileSync(path.join(ROOT, "Antigravity-Dream-Skin/src/host", name), "utf8");
    assert.equal(/\bdrawImage\b/.test(src), false, `${name} must not call drawImage`);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.version, "0.5.6");
});
