"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

const { installTheme, buildEvenOddCutoutClipPath } = require("../Antigravity-Dream-Skin/src/host/theme.cjs");
const { LoopbackMediaServer } = require("../Antigravity-Dream-Skin/src/domain/media-server.cjs");
const { buildHostCompanionBootstrapScript } = require("../Antigravity-Dream-Skin/src/host/companion-runtime.cjs");
const { buildHostPeriodicTablePickerBootstrapScript } = require("../Antigravity-Dream-Skin/src/host/periodic-table-picker-runtime.cjs");
const { buildLinuxHostPetsBootstrapScript } = require("../Antigravity-Dream-Skin/src/host/linux-host-pets-runtime.cjs");
const { HostController } = require("../Antigravity-Dream-Skin/src/domain/host-controller.cjs");
const { computeCropRect } = require("../src-hub/renderer/hub-wallpaper-cropper.cjs");
const {
  isAnimatedWebp,
  readImageForCropDataUrl,
  inspectSingleFileForCrop,
  saveCroppedWallpaperBuffer,
  registerWallpaperCropIpc,
} = require("../src-hub/domains/wallpaper-crop-ipc.cjs");
const { createHostAssetBridge } = require("../src-hub/domains/host-asset-bridge.cjs");
const { getDefaultAppDataDirs } = require("../shared/hive-activity-tracker.cjs");
const { DreamSkinThemeLoader, detectMediaMime, detectImageMime } = require("../Antigravity-Dream-Skin/src/domain/theme-loader.cjs");

function makeTestDom({ innerWidth = 1440, innerHeight = 900 } = {}) {
  class MClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    sync(str) { this.set = new Set(String(str || "").split(/\s+/).filter(Boolean)); }
    _flush() { this.el._attrs.set("class", [...this.set].join(" ")); }
    add(...xs) { for (const x of xs) if (x) this.set.add(x); this._flush(); }
    remove(...xs) { for (const x of xs) this.set.delete(x); this._flush(); }
    toggle(x, f) { const next = f === undefined ? !this.set.has(x) : Boolean(f); if (next) this.set.add(x); else this.set.delete(x); this._flush(); return next; }
    contains(x) { return this.set.has(x); }
  }

  class MStyle {
    constructor() { this.map = new Map(); }
    setProperty(k, v) { if (v == null || v === "") this.map.delete(k); else this.map.set(k, String(v)); }
    getPropertyValue(k) { return this.map.get(k) || ""; }
    getPropertyPriority() { return ""; }
    removeProperty(k) { this.map.delete(k); }
    set left(v) { this.setProperty("left", v); } get left() { return this.getPropertyValue("left"); }
    set top(v) { this.setProperty("top", v); } get top() { return this.getPropertyValue("top"); }
    set right(v) { this.setProperty("right", v); } get right() { return this.getPropertyValue("right"); }
    set bottom(v) { this.setProperty("bottom", v); } get bottom() { return this.getPropertyValue("bottom"); }
    set width(v) { this.setProperty("width", v); } get width() { return this.getPropertyValue("width"); }
    set height(v) { this.setProperty("height", v); } get height() { return this.getPropertyValue("height"); }
    set display(v) { this.setProperty("display", v); } get display() { return this.getPropertyValue("display"); }
    set opacity(v) { this.setProperty("opacity", v); } get opacity() { return this.getPropertyValue("opacity"); }
    set clipPath(v) { this.setProperty("clip-path", v); } get clipPath() { return this.getPropertyValue("clip-path"); }
    set transform(v) { this.setProperty("transform", v); } get transform() { return this.getPropertyValue("transform"); }
    set filter(v) { this.setProperty("filter", v); } get filter() { return this.getPropertyValue("filter"); }
    set backgroundColor(v) { this.setProperty("background-color", v); } get backgroundColor() { return this.getPropertyValue("background-color"); }
  }

  class MEl {
    constructor(tag) {
      this.nodeType = 1;
      this.tagName = String(tag || "div").toUpperCase();
      this._attrs = new Map();
      this.dataset = {};
      this.classList = new MClassList(this);
      this.style = new MStyle();
      this.children = [];
      this.parentElement = null;
      this._listeners = new Map();
      this._rect = { left: 0, top: 0, width: 120, height: 40, right: 120, bottom: 40 };
      this._html = "";
      this._text = "";
      this._src = "";
    }
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    set id(v) { this.setAttribute("id", String(v)); }
    get id() { return this.getAttribute("id") || ""; }
    set className(v) { this.setAttribute("class", String(v)); }
    get className() { return this.getAttribute("class") || ""; }
    set src(v) { this._src = String(v || ""); this._attrs.set("src", this._src); }
    get src() { return this._src; }
    set textContent(v) { this._text = String(v ?? ""); this.children = []; }
    get textContent() {
      if (this.children.length) return this._text + this.children.map((c) => c.textContent).join("");
      return this._text;
    }
    set innerHTML(v) {
      this._html = String(v || "");
      this.children = [];
      const stack = [this];
      const tagRe = /<(\/?)([a-z0-9-]+)([^>]*)>|([^<]+)/gi;
      let m;
      while ((m = tagRe.exec(this._html))) {
        if (m[4]) {
          if (stack[stack.length - 1]) stack[stack.length - 1]._text += m[4];
          continue;
        }
        const closing = Boolean(m[1]);
        const t = m[2].toLowerCase();
        if (closing) {
          if (stack.length > 1) stack.pop();
          continue;
        }
        const child = doc.createElement(t);
        const attrs = m[3] || "";
        const attrRe = /([a-z0-9_-]+)(?:="([^"]*)")?/gi;
        let am;
        while ((am = attrRe.exec(attrs))) {
          if (am[1] && !["class", "type"].includes(am[1]) || am[2] !== undefined) {
            child.setAttribute(am[1], am[2] ?? "");
          }
        }
        stack[stack.length - 1].appendChild(child);
        if (!attrs.trim().endsWith("/") && t !== "img" && t !== "input") {
          stack.push(child);
        }
      }
    }
    get innerHTML() { return this._html; }
    setAttribute(k, v) {
      const val = String(v);
      this._attrs.set(k, val);
      if (k === "class") this.classList.sync(val);
      if (k.startsWith("data-")) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[camel] = val;
      }
      if (k === "src") this._src = val;
    }
    getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; }
    hasAttribute(k) { return this._attrs.has(k); }
    removeAttribute(k) { this._attrs.delete(k); }
    appendChild(child) {
      if (!child) return child;
      if (child.parentElement) child.parentElement.removeChild(child);
      child.parentElement = this;
      this.children.push(child);
      return child;
    }
    append(...nodes) { for (const n of nodes) this.appendChild(n); }
    prepend(...nodes) {
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if (!n) continue;
        if (n.parentElement) n.parentElement.removeChild(n);
        n.parentElement = this;
        this.children.unshift(n);
      }
    }
    removeChild(c) {
      const i = this.children.indexOf(c);
      if (i >= 0) { this.children.splice(i, 1); c.parentElement = null; }
      return c;
    }
    remove() { if (this.parentElement) this.parentElement.removeChild(this); }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn); }
    dispatchEvent(ev) {
      const e = { target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...ev };
      for (const fn of [...(this._listeners.get(e.type) || [])]) fn(e);
      return true;
    }
    getBoundingClientRect() {
      if (this.id === "agy-dream-wallpaper-v2" || this.id === "agy-dream-base-backdrop-v2") {
        return { left: 0, top: 0, width: innerWidth, height: innerHeight, right: innerWidth, bottom: innerHeight };
      }
      return this._rect;
    }
    matches(sel) { return matchesSelector(this, sel); }
    closest(sel) {
      const parts = splitSelectorList(sel);
      let cur = this;
      while (cur) {
        if (parts.some((p) => matchesSelector(cur, p))) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) {
      const parts = splitSelectorList(sel);
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (parts.some((p) => matchesSelector(c, p))) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
  }

  function splitSelectorList(sel) {
    return String(sel || "").split(",").map((s) => s.trim()).filter(Boolean);
  }

  function matchesSelector(el, rawSel) {
    if (!el || !el.tagName) return false;
    const chunks = String(rawSel || "").trim().split(/\s+/);
    const tail = chunks[chunks.length - 1];
    if (!matchesSimple(el, tail)) return false;
    let cur = el.parentElement;
    for (let i = chunks.length - 2; i >= 0; i--) {
      while (cur && !matchesSimple(cur, chunks[i])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  }

  function matchesSimple(el, sel) {
    let s = sel;
    if (!s) return false;
    if (s.includes(":not(")) {
      const negRe = /:not\(([^)]+)\)/g;
      let m;
      while ((m = negRe.exec(s))) {
        if (matchesSimple(el, m[1])) return false;
      }
      s = s.replace(/:not\([^)]+\)/g, "");
      if (!s) return true;
    }
    const idM = /#([a-z0-9_\\.-]+)/gi;
    let m;
    while ((m = idM.exec(s))) {
      const wantId = m[1].replace(/\\(.)/g, "$1");
      if (el.id !== wantId) return false;
    }
    const clsM = /\.([a-z0-9_-]+)/gi;
    const cleanForCls = s.replace(/\[[^\]]+\]/g, "").replace(/#[^\s.[#]+/g, "");
    while ((m = clsM.exec(cleanForCls))) {
      if (!el.classList.contains(m[1])) return false;
    }
    const attrRe = /\[([a-z0-9_-]+)(?:([*^]?=)(?:"([^"]*)"|'([^']*)'|([^\s\]]+))(?:\s+i)?)?\]/gi;
    while ((m = attrRe.exec(s))) {
      const attr = m[1];
      const op = m[2];
      const val = m[3] ?? m[4] ?? m[5] ?? "";
      if (!el.hasAttribute(attr)) return false;
      if (op) {
        const cur = String(el.getAttribute(attr) || "").toLowerCase();
        const want = String(val || "").toLowerCase();
        if (op === "=" && cur !== want) return false;
        if (op === "*=" && !cur.includes(want)) return false;
        if (op === "^=" && !cur.startsWith(want)) return false;
      }
    }
    const tagPart = s.replace(/[#.\[].*$/, "").trim();
    if (tagPart && tagPart !== "*" && el.tagName.toLowerCase() !== tagPart.toLowerCase()) {
      return false;
    }
    return true;
  }

  const docListeners = new Map();
  const doc = {
    readyState: "complete",
    hidden: false,
    styleSheets: [],
    documentElement: null,
    head: null,
    body: null,
    createElement: (t) => new MEl(t),
    getElementById: (id) => doc.documentElement.querySelector("#" + id),
    querySelector: (sel) => doc.documentElement.querySelector(sel),
    querySelectorAll: (sel) => doc.documentElement.querySelectorAll(sel),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { docListeners.get(type)?.delete(fn); },
    dispatchEvent(ev) {
      const e = { preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...ev };
      for (const fn of [...(docListeners.get(e.type) || [])]) fn(e);
      return true;
    },
  };
  doc.documentElement = new MEl("html");
  doc.head = new MEl("head");
  doc.body = new MEl("body");
  doc.documentElement.append(doc.head, doc.body);

  const winListeners = new Map();
  const sandbox = {
    innerWidth,
    innerHeight,
    document: doc,
    window: null,
    navigator: { userAgent: "Mozilla/5.0 X11 Linux", platform: "Linux x86_64" },
    CustomEvent: class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
    KeyboardEvent: class KeyboardEvent { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } },
    URLSearchParams,
    URL: class MockURL extends URL {
      static createObjectURL(blob) { return `blob:test/${Math.random().toString(36).slice(2)}?size=${blob.size || 0}`; }
      static revokeObjectURL() {}
    },
    Blob,
    Image: class MockImage {
      constructor() { this.naturalWidth = 1920; this.naturalHeight = 1080; }
      decode() { return Promise.resolve(); }
    },
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
    atob: (s) => Buffer.from(s, "base64").toString("binary"),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: (cb) => setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    setTimeout: (fn, ms, ...args) => { const t = setTimeout(fn, ms, ...args); t.unref?.(); return t; },
    clearTimeout,
    setInterval: (fn, ms, ...args) => { const t = setInterval(fn, ms, ...args); t.unref?.(); return t; },
    clearInterval,
    getComputedStyle: (el) => el._computedStyle || {},
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    dispatchEvent(ev) {
      for (const fn of [...(winListeners.get(ev.type) || [])]) fn(ev);
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return { sandbox, doc };
}

test("LF-1: buildEvenOddCutoutClipPath & installTheme cut out built-in browser holes", async () => {
  const empty = buildEvenOddCutoutClipPath({ left: 0, top: 0, width: 1440, height: 900 }, []);
  assert.equal(empty, "");
  const poly = buildEvenOddCutoutClipPath(
    { left: 0, top: 0, width: 1440, height: 900 },
    [{ left: 700, top: 80, width: 700, height: 740 }]
  );
  assert.ok(poly.startsWith("polygon(evenodd, 0px 0px, 1440px 0px"));
  assert.ok(poly.includes("700px 80px"));
  assert.ok(poly.includes("1400px 820px"));

  const { sandbox, doc } = makeTestDom({ innerWidth: 1440, innerHeight: 900 });
  const shell = doc.createElement("div");
  shell.id = "root";
  shell._rect = { left: 0, top: 0, width: 1440, height: 900, right: 1440, bottom: 900 };
  const hole = doc.createElement("div");
  hole.setAttribute("data-has-browser-hole", "true");
  hole._rect = { left: 700, top: 80, width: 700, height: 740, right: 1400, bottom: 820 };
  shell.appendChild(hole);
  doc.body.appendChild(shell);

  vm.createContext(sandbox);
  try {
    const res = await vm.runInContext(`(${installTheme.toString()})(${JSON.stringify({
      owner: "lf1",
      enabled: true,
      skinEnabled: true,
      wallpaperEnabled: true,
      mediaType: "image",
      image: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    })})`, sandbox);
    assert.equal(res.applied, true);
    assert.ok(doc.getElementById("agy-browser-hole-guard-v2"));
    assert.equal(doc.documentElement.getAttribute("data-agy-browser-hole-active"), "1");
    assert.equal(shell.getAttribute("data-agy-browser-hole-anc"), "1");
    assert.equal(hole.getAttribute("data-agy-browser-hole-el"), "1");
    const backdrop = doc.getElementById("agy-dream-base-backdrop-v2");
    assert.ok(backdrop);
    assert.ok(backdrop.style.getPropertyValue("clip-path").startsWith("polygon(evenodd,"));
    const wp = doc.getElementById("agy-dream-wallpaper-v2");
    assert.ok(wp);
    assert.ok(wp.style.getPropertyValue("clip-path").startsWith("polygon(evenodd,"));

    const destroyed = sandbox.__agyDreamSkinV2.destroy();
    assert.equal(destroyed.removed, true);
    assert.equal(doc.getElementById("agy-browser-hole-guard-v2"), null);
    assert.equal(doc.documentElement.getAttribute("data-agy-browser-hole-active"), null);
    assert.equal(shell.getAttribute("data-agy-browser-hole-anc"), null);
    assert.equal(hole.getAttribute("data-agy-browser-hole-el"), null);
  } finally {
    sandbox.__agyDreamSkinV2?.destroy?.();
  }
});

test("LF-2: computeCropRect tops 9:16 portraits cleanly & wallpaper-crop-ipc validates images", async () => {
  const rectTop = computeCropRect({ imgW: 1080, imgH: 1920, aspect: 16 / 9, panX: 0.5, panY: 0.15, zoom: 1 });
  assert.equal(rectTop.sx, 0);
  assert.equal(rectTop.sw, 1080);
  assert.equal(rectTop.sh, 608);
  assert.ok(rectTop.sy < 220, `expected top crop sy < 220, got ${rectTop.sy}`);

  const rectFree = computeCropRect({
    imgW: 2000,
    imgH: 1000,
    aspect: 0,
    freeRect: { x: 0.25, y: 0.2, w: 0.5, h: 0.6 },
  });
  assert.deepEqual({ sx: rectFree.sx, sy: rectFree.sy, sw: rectFree.sw, sh: rectFree.sh }, { sx: 500, sy: 200, sw: 1000, sh: 600 });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agy-crop-test-"));
  try {
    const pngPath = path.join(tmp, "sample.png");
    const validPngB64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    fs.writeFileSync(pngPath, Buffer.from(validPngB64, "base64"));

    const animWebpPath = path.join(tmp, "anim.webp");
    const webp = Buffer.alloc(32);
    webp.write("RIFF", 0, "ascii");
    webp.writeUInt32LE(24, 4);
    webp.write("WEBP", 8, "ascii");
    webp.write("VP8X", 12, "ascii");
    webp.writeUInt32LE(10, 16);
    webp[20] = 0x02;
    fs.writeFileSync(animWebpPath, webp);

    assert.equal(isAnimatedWebp(animWebpPath), true);
    const loader = new DreamSkinThemeLoader();
    const animMedia = loader.inspectLocalMedia(animWebpPath);
    assert.equal(animMedia.ok, true);
    assert.equal(animMedia.isAnimated, true);

    const insUnc = inspectSingleFileForCrop("\\\\evil-server\\share\\pic.png", { detectMediaMime });
    assert.equal(insUnc.ok, false);
    assert.equal(insUnc.reason, "invalid-path");

    const insPng = inspectSingleFileForCrop(pngPath, { detectMediaMime, includeCropDataUrl: true });
    assert.equal(insPng.ok, true);
    assert.equal(insPng.isStaticImage, true);
    assert.ok(insPng.previewUrl.startsWith("file://"));
    assert.ok(insPng.cropDataUrl.startsWith("data:image/png;base64,"));

    const cropSrc = readImageForCropDataUrl(pngPath, { detectMediaMime });
    assert.equal(cropSrc.ok, true);
    assert.ok(cropSrc.dataUrl.startsWith("data:image/png;base64,"));
    assert.equal(readImageForCropDataUrl(animWebpPath, { detectMediaMime }).ok, false);

    const insAnim = inspectSingleFileForCrop(animWebpPath, { detectMediaMime });
    assert.equal(insAnim.ok, true);
    assert.equal(insAnim.isAnimated, true);
    assert.equal(insAnim.isStaticImage, false);

    const ipcMap = new Map();
    let framingPatched = null;
    registerWallpaperCropIpc({
      ipcMain: { handle: (ch, fn) => ipcMap.set(ch, fn) },
      dialog: {},
      paths: { rootDir: tmp },
      trustedHub: () => true,
      detectMediaMime,
      detectImageMime,
      addWallpapers: async (arr) => ({ importResult: { added: arr, skipped: [] } }),
      skinSettings: { update: (p) => { framingPatched = p; return p; } },
      hostController: { update: async () => {} },
      buildFullSnapshot: () => ({ skin: { settings: framingPatched || {} } }),
    });
    const saveRes = await ipcMap.get("tools:skin-save-cropped-wallpaper")({}, {
      dataUrl: `data:image/png;base64,${validPngB64}`,
      label: "comma,file",
      sourcePath: pngPath,
      resetFraming: true,
    });
    assert.equal(saveRes.ok, true);
    assert.deepEqual(framingPatched, { zoom: 1, positionX: 50, positionY: 50 });

    const rSrc = fs.readFileSync(path.join(ROOT, "src-hub", "renderer", "renderer.cjs"), "utf8");
    assert.equal(rSrc.includes("!raw.includes(',')"), false, "Comma filenames must be inspected for crop");

    const saved = saveCroppedWallpaperBuffer({
      dataUrl: `data:image/png;base64,${validPngB64}`,
      label: "../evil*portrait",
      paths: { rootDir: tmp },
      detectImageMime,
    });
    assert.equal(saved.ok, true);
    assert.ok(saved.outPath.startsWith(path.join(tmp, "cropped-wallpapers") + path.sep));
    assert.equal(fs.existsSync(saved.outPath), true);

    const bad = saveCroppedWallpaperBuffer({
      dataUrl: "data:image/png;base64,notapngheader",
      label: "bad",
      paths: { rootDir: tmp },
      detectImageMime,
    });
    assert.equal(bad.ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("LF-3: LoopbackMediaServer CORP headers & pet asset routes + Linux in-host pets + asset bridge", async () => {
  const srv = new LoopbackMediaServer({
    hiveAssetsDir: path.join(ROOT, "Antigravity-Dream-Skin", "assets", "gemineko-hive"),
    catAssetsDir: path.join(ROOT, "Antigravity-Cat-Widget", "assets"),
    hachimiAssetsDir: path.join(ROOT, "Antigravity-Hachimi-Pet", "plugin", "app", "dist", "coopanion"),
  });
  const port = await srv.start();
  try {
    const fetchHead = (p) => new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}${p}?token=${srv.token}`, (res) => {
        const chunks = [];
        res.on("data", (d) => chunks.push(d));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, size: Buffer.concat(chunks).length }));
      }).on("error", reject);
    });

    const rCat = await fetchHead("/pet-cat/character-packs/gemini-star-v1/frames/idle.png");
    assert.equal(rCat.status, 200);
    assert.equal(rCat.headers["cross-origin-resource-policy"], "cross-origin");
    assert.ok(rCat.size > 1000);

    const rHachimi = await fetchHead("/pet-hachimi/whale/thumbs/sakura.png");
    assert.equal(rHachimi.status, 200);
    assert.equal(rHachimi.headers["cross-origin-resource-policy"], "cross-origin");

    const rHive = await fetchHead("/hive-sprites/neon-idle.png");
    assert.equal(rHive.status, 200);

    const rAudio = await fetchHead("/hive-audio/headpat/neon-1.mp3");
    assert.equal(rAudio.status, 200);

    const { sandbox, doc } = makeTestDom();
    const sent = [];
    sandbox.__agyToolsSend = (raw) => sent.push(JSON.parse(raw));
    vm.createContext(sandbox);
    let bridge = null;
    try {
      const st = vm.runInContext(buildLinuxHostPetsBootstrapScript({
        owner: "lp1",
        active: true,
        mediaOrigin: `http://127.0.0.1:${port}`,
        mediaToken: srv.token,
        cat: {
          enabled: true,
          state: "idle",
          characterPack: "gemini-star-v1",
          quotaWindows: { fiveHour: 84, weekly: 91 },
          context: { contextPercent: 32 },
          scale: 220,
        },
        hachimi: {
          enabled: true,
          scheme: "sakura",
          outfit: "casual",
          scale: 0.95,
          actionLabel: "思考中",
          roleLabel: "Neon",
          active: true,
        },
      }), sandbox);
      assert.equal(st.installed, true);
      assert.equal(st.catMounted, true);
      assert.equal(st.hachimiMounted, true);
      const catEl = doc.getElementById("agy-lp-cat");
      const img = catEl.querySelector("img");
      img.dispatchEvent({ type: "error" });
      const reqMsg = sent.find((m) => m.type === "hive-fetch-asset" && m.target === "linux-pets");
      assert.ok(reqMsg);

      bridge = createHostAssetBridge({
        mediaServer: srv,
        getCatService: () => ({
          isEnabled: () => true,
          setOverlayPosition(x, y) { sent.push({ savedCatPos: [x, y] }); },
          getSnapshot: () => ({ settings: { scale: 220 }, state: "idle", quotaWindows: {}, context: {} }),
        }),
        getHachimiService: () => ({
          isEnabled: () => true,
          getState: () => ({ settings: { scheme: "astral", outfit: "maid" } }),
          updateSettings() {},
        }),
      });
      const resolved = bridge.resolveAssetDataUrl({ kind: reqMsg.kind, relPath: reqMsg.relPath, pack: reqMsg.pack });
      assert.ok(resolved?.ok && resolved.dataUrl.startsWith("data:image/"));
      sandbox.__agyLinuxPetsV1.__deliverAsset(reqMsg.reqId, resolved.dataUrl, resolved.mime);
      assert.ok(img.src.startsWith("blob:"));

      bridge.handleHostAction({ type: "linux-pet-action", action: "hachimi-save-pos", x: 512, y: 318 });
      assert.deepEqual(
        { x: bridge.buildLinuxHostPetsPayload().hachimi.x, y: bridge.buildLinuxHostPetsPayload().hachimi.y },
        { x: 512, y: 318 }
      );
      bridge.handleHostAction({ type: "linux-pet-action", action: "cat-save-pos", x: 120, y: 240 });
      assert.ok(sent.some((s) => Array.isArray(s.savedCatPos) && s.savedCatPos[0] === 120));
      bridge.handleHostAction({ type: "linux-pet-action", action: "hachimi-command", cmd: "reset" });
      assert.equal(bridge.buildLinuxHostPetsPayload().hachimi.x, null);

      const removed = sandbox.__agyLinuxPetsV1.destroy();
      assert.equal(removed.removed, true);
      assert.equal(doc.getElementById("agy-linux-pets-root"), null);
    } finally {
      sandbox.__agyLinuxPetsV1?.destroy?.();
      bridge?.dispose?.();
    }
  } finally {
    await srv.close();
  }
});

test("LF-4: periodic-table-picker handles Radix pointercancel, preview lock & Alt+Shift+M", () => {
  const { sandbox, doc } = makeTestDom();
  const trigger = doc.createElement("button");
  trigger.textContent = "Orchestrator · Gemini 2.5 Pro";
  trigger._rect = { left: 120, top: 680, width: 190, height: 32, right: 310, bottom: 712 };
  doc.body.appendChild(trigger);

  vm.createContext(sandbox);
  vm.runInContext(buildHostPeriodicTablePickerBootstrapScript({ owner: "pt1", enabled: true }), sandbox);
  try {
    doc.dispatchEvent({ type: "keydown", altKey: true, shiftKey: true, key: "m" });
    assert.equal(sandbox.__agyPeriodicTableV1.status().open, true);
    doc.dispatchEvent({ type: "keydown", key: "Escape" });
    assert.equal(sandbox.__agyPeriodicTableV1.status().open, false);

    sandbox.__agyPeriodicTableV1.open(6, { preview: true });
    assert.equal(sandbox.__agyPeriodicTableV1.status().open, true);
    sandbox.__agyPeriodicTableV1.update({ enabled: false });
    assert.equal(sandbox.__agyPeriodicTableV1.status().open, true, "preview modal stays open across update(enabled=false)");
    sandbox.__agyPeriodicTableV1.close();
    sandbox.__agyPeriodicTableV1.update({ enabled: true });

    doc.dispatchEvent({ type: "pointerdown", button: 0, clientX: 150, clientY: 690, target: trigger });
    doc.dispatchEvent({ type: "pointercancel", buttons: 1 });
    doc.dispatchEvent({ type: "pointermove", clientX: 162, clientY: 695 });
    assert.equal(sandbox.__agyPeriodicTableV1.status().open, false);
    doc.dispatchEvent({ type: "pointerup", button: 0 });
  } finally {
    sandbox.__agyPeriodicTableV1?.destroy?.();
  }
});

test("LF-5: companion runtime CDP sprite/audio bridge, visibility guard & Linux transcript path", async () => {
  const { sandbox, doc } = makeTestDom();
  const sent = [];
  sandbox.__agyToolsSend = (raw) => sent.push(JSON.parse(raw));
  const audioInstances = [];
  sandbox.Audio = class MockAudio {
    constructor(src) {
      this.src = src;
      this.listeners = {};
      audioInstances.push(this);
    }
    addEventListener(k, fn) { this.listeners[k] = fn; }
    removeEventListener() {}
    pause() {}
    play() {
      if (String(this.src).startsWith("http://")) {
        return Promise.reject(new Error("NotAllowedError"));
      }
      return Promise.resolve();
    }
  };

  const hiddenDialog = doc.createElement("div");
  hiddenDialog.setAttribute("role", "dialog");
  hiddenDialog._rect = { left: 0, top: 0, width: 600, height: 500, right: 600, bottom: 500 };
  hiddenDialog._computedStyle = { display: "none", visibility: "hidden", opacity: "0" };
  doc.body.appendChild(hiddenDialog);

  const tb = doc.createElement("div");
  tb.setAttribute("contenteditable", "true");
  tb.setAttribute("role", "textbox");
  tb._rect = { left: 400, top: 760, width: 420, height: 48, right: 820, bottom: 808 };
  doc.body.appendChild(tb);

  vm.createContext(sandbox);
  try {
    const compSt = vm.runInContext(buildHostCompanionBootstrapScript({
      owner: "c1",
      mediaOrigin: "http://127.0.0.1:45678",
      mediaToken: "t1",
      config: {
        enabled: true,
        roleMode: "neon",
        widgetSlots: { "home-stage": "official-hs-five-cats", "voice-pack": "official-vp-full-cast" },
      },
      activity: { active: true, role: "neon", action: "thinking" },
    }), sandbox);
    assert.equal(compSt.installed, true);
    const stage = doc.getElementById("agy-hive-home-stage");
    assert.ok(stage, "hidden dialog must not block home stage");
    assert.equal(stage.classList.contains("is-hidden"), false);

    const patRes = sandbox.__agyHiveCompanionV1.headpat("neon");
    assert.equal(patRes.shouldPlayAudio, true);
    await new Promise((r) => setTimeout(r, 25));
    const audioFetch = sent.find((m) => m.type === "hive-fetch-asset" && m.kind === "audio");
    assert.ok(audioFetch, "should request CDP audio asset when http audio play rejects");
    sandbox.__agyHiveCompanionV1.__deliverAsset(audioFetch.reqId, "data:audio/mpeg;base64,SUQz", "audio/mpeg");
    assert.ok(audioInstances.some((a) => String(a.src).startsWith("blob:")));
  } finally {
    sandbox.__agyHiveCompanionV1?.destroy?.();
  }

  const origPlatform = Object.getOwnPropertyDescriptor(process, "platform");
  const origXdg = process.env.XDG_CONFIG_HOME;
  try {
    Object.defineProperty(process, "platform", { value: "linux" });
    process.env.XDG_CONFIG_HOME = "/tmp/xdg-test";
    const dirs = getDefaultAppDataDirs();
    assert.ok(dirs.includes("/tmp/xdg-test/Antigravity/User/globalStorage/antigravity"));
  } finally {
    if (origPlatform) Object.defineProperty(process, "platform", origPlatform);
    if (origXdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = origXdg;
  }

  const hc = new HostController({}, () => {}, { getLinuxHostPets: () => null });
  const evals = [];
  hc.client = { closed: false, evaluate: async (code) => { evals.push(code); return null; } };
  await hc.syncHostEpoch3Runtimes({ epoch3: {} }, { periodicTableModelPickerEnabled: true }, true, null);
  assert.ok(evals.some((c) => c.includes("try{") && c.includes("}catch(_e){}")));
});

test("LF-6: static redlines, IPC invariants, mirror parity & v0.7.3 version preserved", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.version, "0.7.3");

  const ipcSrc = fs.readFileSync(path.join(ROOT, "src-hub", "domains", "ipc-enhance-mobile.cjs"), "utf8");
  assert.equal((ipcSrc.match(/ipcMain\.handle\(/g) || []).length, 45);

  const mainLines = fs.readFileSync(path.join(ROOT, "src-hub", "main.cjs"), "utf8").split("\n").length - 1;
  const rendererLines = fs.readFileSync(path.join(ROOT, "src-hub", "renderer", "renderer.cjs"), "utf8").split("\n").length - 1;
  assert.ok(mainLines < 2800, `main.cjs=${mainLines} must be < 2800`);
  assert.ok(rendererLines < 3700, `renderer.cjs=${rendererLines} must be < 3700`);

  const p1 = fs.readFileSync(path.join(ROOT, "Antigravity-Hachimi-Pet", "plugin", "app", "electron", "pet-service.cjs"), "utf8");
  const p2 = fs.readFileSync(path.join(ROOT, "Antigravity-Hachimi-Pet", "src-app", "electron", "pet-service.cjs"), "utf8");
  assert.equal(p1, p2);

  const checkFiles = [
    "Antigravity-Dream-Skin/src/host/theme.cjs",
    "Antigravity-Dream-Skin/src/host/companion-runtime.cjs",
    "Antigravity-Dream-Skin/src/host/voice-runtime.cjs",
    "Antigravity-Dream-Skin/src/host/periodic-table-picker-runtime.cjs",
    "Antigravity-Dream-Skin/src/host/linux-host-pets-runtime.cjs",
    "src-hub/domains/wallpaper-crop-ipc.cjs",
    "src-hub/domains/upstream-features-ipc.cjs",
    "src-hub/domains/host-asset-bridge.cjs",
    "src-hub/renderer/hub-wallpaper-cropper.cjs",
    "src-hub/renderer/hub-upstream-controls.cjs",
  ];
  for (const rel of checkFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.equal(/:has\(/.test(src), false, `${rel} must not contain :has(`);
    assert.equal(/\.innerText\b/.test(src), false, `${rel} must not contain .innerText`);
    assert.equal(/\btaskkill\b/i.test(src), false, `${rel} must not contain taskkill`);
  }
  const compSrc = fs.readFileSync(path.join(ROOT, "Antigravity-Dream-Skin", "src", "host", "companion-runtime.cjs"), "utf8");
  assert.ok(compSrc.includes("z-index: 12;"));
});
