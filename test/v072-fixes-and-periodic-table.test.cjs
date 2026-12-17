"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

const {
  WORKSPACE_PRESET_IDS,
  listWorkspacePresets,
  getWorkspacePreset,
} = require("../shared/workspace-presets.cjs");
const { DreamSkinSettings } = require("../Antigravity-Dream-Skin/src/domain/settings.cjs");
const { installTheme } = require("../Antigravity-Dream-Skin/src/host/theme.cjs");
const { buildHostCompanionBootstrapScript } = require("../Antigravity-Dream-Skin/src/host/companion-runtime.cjs");
const { buildHostProWorkbenchBootstrapScript } = require("../Antigravity-Dream-Skin/src/host/pro-workbench-runtime.cjs");
const {
  PERIODIC_ELEMENTS,
  GEMINI_FEATURED_ELEMENTS,
  matchElementToNativeModelRow,
  buildHostPeriodicTablePickerBootstrapScript,
} = require("../Antigravity-Dream-Skin/src/host/periodic-table-picker-runtime.cjs");
const { characterPlacement, snapToEdges } = require("../Antigravity-Cat-Widget/src/domain/host-visibility.cjs");
const { SettingsManager } = require("../Antigravity-Cat-Widget/src/domain/settings.cjs");
const { captureHostProfile, mergeRestoredProfile } = require("../src-hub/migration.cjs");
const { filterSkinSavePatch } = require("../src-hub/domains/skin-allowed-keys.cjs");
const { HostController } = require("../Antigravity-Dream-Skin/src/domain/host-controller.cjs");

function createV072Dom() {
  class MClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    syncFromString(str) { this.set = new Set(String(str || "").split(/\s+/).filter(Boolean)); }
    _flush() { this.el._attrs.set("class", [...this.set].join(" ")); }
    add(...items) { for (const i of items) if (i) this.set.add(i); this._flush(); }
    remove(...items) { for (const i of items) this.set.delete(i); this._flush(); }
    toggle(item, force) {
      const has = this.set.has(item);
      const next = force === undefined ? !has : Boolean(force);
      if (next) this.set.add(item);
      else this.set.delete(item);
      this._flush();
      return next;
    }
    contains(item) { return this.set.has(item); }
  }

  class MStyle {
    constructor() { this.props = new Map(); }
    setProperty(k, v) { if (v == null || v === "") this.props.delete(k); else this.props.set(k, String(v)); }
    getPropertyValue(k) { return this.props.get(k) || ""; }
    getPropertyPriority() { return ""; }
    removeProperty(k) { this.props.delete(k); }
    set left(v) { this.setProperty("left", v); } get left() { return this.getPropertyValue("left"); }
    set top(v) { this.setProperty("top", v); } get top() { return this.getPropertyValue("top"); }
    set bottom(v) { this.setProperty("bottom", v); } get bottom() { return this.getPropertyValue("bottom"); }
    set width(v) { this.setProperty("width", v); } get width() { return this.getPropertyValue("width"); }
    set maxWidth(v) { this.setProperty("max-width", v); } get maxWidth() { return this.getPropertyValue("max-width"); }
    set transform(v) { this.setProperty("transform", v); } get transform() { return this.getPropertyValue("transform"); }
    set display(v) { this.setProperty("display", v); } get display() { return this.getPropertyValue("display"); }
    set gridRow(v) { this.setProperty("grid-row", v); } get gridRow() { return this.getPropertyValue("grid-row"); }
    set gridColumn(v) { this.setProperty("grid-column", v); } get gridColumn() { return this.getPropertyValue("grid-column"); }
  }

  function matchSingleSimple(el, sel) {
    const s = sel.trim();
    if (!s || s === "*") return el.nodeType === 1;
    if (s.startsWith("#")) {
      const cleanId = s.slice(1).replace(/\\\./g, ".");
      return el.id === cleanId;
    }
    if (s.startsWith(".")) return el.classList.contains(s.slice(1));
    const bracketRe = /^([a-zA-Z0-9_-]*)\[([a-zA-Z0-9_-]+)(?:(\*?=)"?([^"\]]*)"?(?:\s*i)?)?\]$/;
    const m = s.match(bracketRe);
    if (m) {
      const [, tag, attr, op, val] = m;
      if (tag && el.tagName.toLowerCase() !== tag.toLowerCase()) return false;
      if (!op) return el.hasAttribute(attr);
      const actual = String(el.getAttribute(attr) || "");
      if (op === "*=") return actual.toLowerCase().includes(String(val || "").toLowerCase());
      return actual === val;
    }
    return el.tagName.toLowerCase() === s.toLowerCase();
  }

  function splitTopLevelCommas(selector) {
    const out = [];
    let cur = "";
    let depth = 0;
    let quote = "";
    for (const ch of String(selector || "")) {
      if (quote) {
        cur += ch;
        if (ch === quote) quote = "";
      } else if (ch === "'" || ch === '"') {
        quote = ch;
        cur += ch;
      } else if (ch === "(" || ch === "[") {
        depth++;
        cur += ch;
      } else if (ch === ")" || ch === "]") {
        depth = Math.max(0, depth - 1);
        cur += ch;
      } else if (ch === "," && depth === 0) {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function matchesCompound(el, compound) {
    const parts = [];
    let buf = "";
    let br = 0;
    let esc = false;
    for (const ch of compound) {
      if (esc) {
        buf += ch;
        esc = false;
        continue;
      }
      if (ch === "\\") {
        buf += ch;
        esc = true;
        continue;
      }
      if (ch === "[") br++;
      else if (ch === "]") br = Math.max(0, br - 1);
      if ((ch === "." || ch === "#") && br === 0 && buf) {
        parts.push(buf);
        buf = ch;
        continue;
      }
      if (ch === "[" && br === 1 && buf) {
        parts.push(buf);
        buf = "[";
        continue;
      }
      buf += ch;
      if (ch === "]" && br === 0) {
        parts.push(buf);
        buf = "";
      }
    }
    if (buf) parts.push(buf);
    return parts.length > 0 && parts.every((p) => matchSingleSimple(el, p));
  }

  function matchesSelector(el, sel) {
    if (!el || el.nodeType !== 1) return false;
    for (const branch of splitTopLevelCommas(sel)) {
      const tokens = branch.trim().split(/\s+/);
      let ok = true;
      let cur = el;
      for (let i = tokens.length - 1; i >= 0; i--) {
        if (i === tokens.length - 1) {
          if (!matchesCompound(cur, tokens[i])) { ok = false; break; }
        } else {
          let p = cur.parentElement;
          let found = false;
          while (p) {
            if (matchesCompound(p, tokens[i])) { found = true; cur = p; break; }
            p = p.parentElement;
          }
          if (!found) { ok = false; break; }
        }
      }
      if (ok) return true;
    }
    return false;
  }

  class MEl {
    constructor(tagName = "div", text = "") {
      this.nodeType = 1;
      this.tagName = String(tagName).toUpperCase();
      this._attrs = new Map();
      this.classList = new MClassList(this);
      this.style = new MStyle();
      this.children = [];
      this.parentElement = null;
      this._listeners = new Map();
      this._rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
      this._text = text;
      this.ownerDocument = null;
    }
    set id(v) { if (v) this._attrs.set("id", String(v)); else this._attrs.delete("id"); }
    get id() { return this._attrs.get("id") || ""; }
    set className(v) { this.classList.syncFromString(v); this._attrs.set("class", String(v || "")); }
    get className() { return this._attrs.get("class") || ""; }
    get isConnected() {
      let c = this;
      while (c) {
        if (c === doc.documentElement) return true;
        c = c.parentElement;
      }
      return false;
    }
    set textContent(v) { this._text = String(v ?? ""); this.children = []; }
    get textContent() {
      if (!this.children.length) return this._text || "";
      return (this._text || "") + this.children.map((c) => c.textContent).join("");
    }
    set innerHTML(v) { this._text = ""; if (!v) this.children = []; }
    get innerHTML() { return this.textContent; }
    setAttribute(k, v) {
      if (k === "class") this.classList.syncFromString(v);
      this._attrs.set(k, String(v));
    }
    getAttribute(k) { return this._attrs.get(k) ?? null; }
    hasAttribute(k) { return this._attrs.has(k); }
    removeAttribute(k) { this._attrs.delete(k); if (k === "class") this.classList.syncFromString(""); }
    append(...nodes) {
      for (const n of nodes) {
        if (!n) continue;
        if (typeof n === "string") {
          this._text += n;
        } else {
          n.parentElement?.removeChild?.(n);
          n.parentElement = this;
          this.children.push(n);
        }
      }
    }
    appendChild(n) { this.append(n); return n; }
    prepend(...nodes) {
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if (!n || typeof n === "string") continue;
        n.parentElement?.removeChild?.(n);
        n.parentElement = this;
        this.children.unshift(n);
      }
    }
    before(...nodes) {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx < 0) return;
      const valid = nodes.filter((n) => n && typeof n !== "string");
      for (const n of valid) { n.parentElement?.removeChild?.(n); n.parentElement = this.parentElement; }
      this.parentElement.children.splice(idx, 0, ...valid);
    }
    insertBefore(n, ref) {
      const idx = ref ? this.children.indexOf(ref) : -1;
      n.parentElement?.removeChild?.(n);
      n.parentElement = this;
      if (idx >= 0) this.children.splice(idx, 0, n);
      else this.children.push(n);
      return n;
    }
    removeChild(n) {
      const idx = this.children.indexOf(n);
      if (idx >= 0) { this.children.splice(idx, 1); n.parentElement = null; }
    }
    remove() { this.parentElement?.removeChild(this); }
    contains(n) {
      let c = n;
      while (c) {
        if (c === this) return true;
        c = c.parentElement;
      }
      return false;
    }
    matches(sel) { return matchesSelector(this, sel); }
    closest(sel) {
      let c = this;
      while (c) {
        if (matchesSelector(c, sel)) return c;
        c = c.parentElement;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (matchesSelector(ch, sel)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    setRect(r) {
      this._rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, ...r };
      if (!this._rect.right && this._rect.width) this._rect.right = this._rect.left + this._rect.width;
      if (!this._rect.bottom && this._rect.height) this._rect.bottom = this._rect.top + this._rect.height;
    }
    getBoundingClientRect() { return { ...this._rect }; }
    addEventListener(t, fn) {
      if (!this._listeners.has(t)) this._listeners.set(t, []);
      this._listeners.get(t).push(fn);
    }
    removeEventListener(t, fn) {
      const list = this._listeners.get(t);
      if (list) this._listeners.set(t, list.filter((f) => f !== fn));
    }
    dispatchEvent(ev) {
      const event = { target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...ev };
      let cur = this;
      while (cur) {
        for (const fn of [...(cur._listeners.get(event.type) || [])]) fn(event);
        cur = cur.parentElement;
      }
      for (const fn of [...(doc._listeners.get(event.type) || [])]) fn(event);
      return true;
    }
    click() {
      this.dispatchEvent({ type: "click" });
    }
  }

  const doc = {
    readyState: "complete",
    documentElement: new MEl("html"),
    head: new MEl("head"),
    body: new MEl("body"),
    _listeners: new Map(),
    createElement: (tag) => {
      const el = new MEl(tag);
      el.ownerDocument = doc;
      return el;
    },
    getElementById(id) {
      return this.documentElement.querySelector("#" + id.replace(/\./g, "\\."));
    },
    querySelector(sel) { return this.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
    addEventListener(t, fn) {
      if (!this._listeners.has(t)) this._listeners.set(t, []);
      this._listeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      const list = this._listeners.get(t);
      if (list) this._listeners.set(t, list.filter((f) => f !== fn));
    },
    dispatchEvent(ev) {
      for (const fn of [...(this._listeners.get(ev.type) || [])]) fn({ preventDefault() {}, stopPropagation() {}, ...ev });
    },
  };
  doc.documentElement.append(doc.head, doc.body);

  return { doc, MEl };
}

function makeHostWin(doc, sent = []) {
  const win = {
    document: doc,
    navigator: { userAgent: "Antigravity/1.0" },
    innerWidth: 1280,
    innerHeight: 820,
    getComputedStyle: () => ({
      display: "block",
      visibility: "visible",
      opacity: "1",
      backgroundColor: "rgba(0, 0, 0, 0)",
      backgroundImage: "none",
      color: "rgb(230, 230, 235)",
      overflow: "visible",
      overflowY: "visible",
      cursor: "default",
    }),
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { constructor(cb) { this.cb = cb; } observe() {} disconnect() {} takeRecords() { return []; } },
    addEventListener: (t, fn) => doc.addEventListener(t, fn),
    removeEventListener: (t, fn) => doc.removeEventListener(t, fn),
    dispatchEvent: () => {},
    CustomEvent: class CustomEvent { constructor(t, d) { this.type = t; this.detail = d?.detail; } },
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame() {},
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval() {},
    JSON, Object, Array, Math, Number, String, Boolean, Set, Map, Date,
    __agyToolsSend: (raw) => sent.push(JSON.parse(raw)),
  };
  win.window = win;
  win.globalThis = win;
  return win;
}

test("V072-1: pruned presets remain deleted and Claude Code Desktop never slices sidebar-split or leaks 'app'", async () => {
  assert.deepEqual(WORKSPACE_PRESET_IDS, [
    "claude-code-desktop",
    "starlight-dream",
    "community-kit-default",
    "hakimi-starlight-default",
  ]);
  assert.equal(listWorkspacePresets().length, 4);
  assert.equal(getWorkspacePreset("claude-code-desktop").skinPatch.proStatuslineEnabled, false);
  assert.equal(getWorkspacePreset("claude-code-desktop").skinPatch.enhancedCompactEnabled, false);
  assert.equal(
    fs.existsSync(path.join(ROOT, "Antigravity-Dream-Skin", "assets", "css-themes", "linear-cursor-minimal.css")),
    false
  );
  assert.equal(
    fs.existsSync(path.join(ROOT, "Antigravity-Dream-Skin", "assets", "css-themes", "catppuccin-turbo.css")),
    true
  );
  const tmpSettings = path.join(ROOT, ".tmp-ds-settings-" + Date.now() + ".json");
  try {
    const ds = new DreamSkinSettings(tmpSettings);
    ds.update({ activeCssThemes: ["builtin:linear-cursor-minimal", "builtin:claude-code-desktop"] });
    assert.deepEqual(ds.get("activeCssThemes"), ["builtin:claude-code-desktop"]);
  } finally {
    fs.rmSync(tmpSettings, { force: true });
  }

  const { doc, MEl } = createV072Dom();
  const root = new MEl("div");
  root.id = "root";
  root.setRect({ left: 0, top: 0, width: 1280, height: 820 });

  const split = new MEl("div");
  split.setAttribute("data-testid", "sidebar-split");
  split.setRect({ left: 0, top: 0, width: 1280, height: 820 });

  const titlebar = new MEl("div");
  titlebar.setAttribute("data-testid", "title-menu-bar");
  titlebar.setRect({ left: 0, top: 0, width: 240, height: 40 });
  const sidebar = new MEl("aside");
  sidebar.setAttribute("data-testid", "conversation-list-sidebar");
  sidebar.setRect({ left: 0, top: 40, width: 240, height: 780 });
  const leftCol = new MEl("div");
  leftCol.setRect({ left: 0, top: 0, width: 240, height: 820 });
  leftCol.append(titlebar, sidebar);

  const convScroll = new MEl("div");
  convScroll.setAttribute("data-testid", "conversation-view-scroll-container");
  convScroll.setRect({ left: 240, top: 0, width: 1040, height: 820 });
  const main = new MEl("main");
  main.setRect({ left: 240, top: 0, width: 1040, height: 820 });
  main.append(convScroll);
  split.append(leftCol, main);
  root.append(split);
  doc.body.append(root);

  const win = makeHostWin(doc);
  const ctx = vm.createContext(win);
  await vm.runInNewContext(`(${installTheme.toString()})(${JSON.stringify({
    owner: "v072-cc",
    skinEnabled: true,
    wallpaperEnabled: false,
    activeWorkspacePreset: "claude-code-desktop",
    ccWorkspaceName: "",
    ccSessionTitle: "",
  })})`, ctx);

  assert.equal(split.getAttribute("data-agy-cc-role"), null, "sidebar-split must never be marked as sidebar");
  assert.equal(sidebar.getAttribute("data-agy-cc-role"), "sidebar");
  const topbar = doc.getElementById("agy-cc-sidebar-topbar");
  assert.ok(topbar && titlebar.contains(topbar), "seg toggle mounted inside title-menu-bar");
  const crumb = doc.getElementById("agy-cc-breadcrumb");
  if (crumb) {
    assert.ok(!crumb.textContent.includes("app"), "breadcrumb must never leak 'app'");
  }
  win.__agyDreamSkinV2.destroy();
});

test("V072-2: Catgirl Widget allows dragging all the way to top workArea edge and flips bubble below", () => {
  const area = { x: 0, y: 0, width: 1920, height: 1040 };
  const size = 220;
  const dim = { width: 360, height: 524 }; // visualH = 184, headPad = 340
  const plTop = characterPlacement(area, size, dim, 500, -340);
  assert.ok(plTop.bounds.y >= area.y, "BrowserWindow bounds stay within workArea");
  assert.equal(plTop.visualY, 0, "Visual catgirl art reaches screen top y=0");
  assert.equal(plTop.artShiftY, -340);
  assert.equal(plTop.bubbleBelow, true, "Bubble flips below art near top edge");

  const snapped = snapToEdges(area, size, dim.height, 500, 0, 20);
  assert.equal(snapped.y, -340, "Top edge snap pins visual art to area.y");

  const tmpFile = path.join(require("node:os").tmpdir(), "agy-v072-cat-settings-" + Date.now() + ".json");
  try {
    const mgr = new SettingsManager(tmpFile);
    const updated = mgr.update({ artShiftY: -340 });
    assert.equal(updated.artShiftY, -340);
    const clamped = mgr.update({ artShiftY: 50 });
    assert.equal(clamped.artShiftY, 0);
  } finally {
    fs.rmSync(tmpFile, { force: true });
    fs.rmSync(tmpFile + ".bak", { force: true });
  }
});

test("V072-3: Companion 5-role stage and Pro statusline keep low z-index and yield to native modals", () => {
  const { doc, MEl } = createV072Dom();
  const root = new MEl("div");
  root.id = "root";
  const comp = new MEl("div");
  comp.id = "antigravity.agentSidePanelInputBox";
  comp.setRect({ left: 260, top: 680, width: 700, height: 110 });
  root.append(comp);
  doc.body.append(root);

  const win = makeHostWin(doc);
  const ctx = vm.createContext(win);
  vm.runInNewContext(buildHostCompanionBootstrapScript({
    owner: "v072-comp",
    config: {
      enabled: true,
      widgetSlots: {
        "home-stage": "official-hs-five-cats",
        "composer-dock": "native",
        "inline-cat": "native",
        "corner-watermark": "native",
      },
    },
  }), ctx);
  vm.runInNewContext(buildHostProWorkbenchBootstrapScript({
    owner: "v072-comp",
    statuslineEnabled: true,
    commandPaletteEnabled: true,
    isGitRepo: true,
    branchName: "main",
  }), ctx);

  const stage = doc.getElementById("agy-hive-home-stage");
  const statusBar = doc.getElementById("agy-pro-statusline");
  assert.ok(stage && !stage.classList.contains("is-hidden"), "stage visible without dialog");
  assert.ok(statusBar && !statusBar.classList.contains("is-hidden"), "statusline visible without dialog");

  const compStyle = doc.getElementById("agy-hive-companion-style-v1")?.textContent || "";
  assert.ok(compStyle.includes("z-index: 12;"), "stage uses low z-index below native modals");

  const settingsDialog = new MEl("div");
  settingsDialog.setAttribute("role", "dialog");
  settingsDialog.setRect({ left: 200, top: 100, width: 880, height: 620 });
  doc.body.append(settingsDialog);

  win.__agyHiveCompanionV1.reposition?.();
  win.__agyProWorkbenchV1.update({});
  assert.equal(stage.classList.contains("is-hidden"), true, "stage yields when modal dialog opens");
  assert.equal(statusBar.classList.contains("is-hidden"), true, "statusline yields when modal dialog opens");

  win.__agyProWorkbenchV1.destroy();
  win.__agyHiveCompanionV1.destroy();
});

test("V072-4: Lifted outer composer keeps Permissions, Voice & Send buttons outside drag interception", async () => {
  const { doc, MEl } = createV072Dom();
  const root = new MEl("div");
  root.id = "root";
  root.setRect({ left: 0, top: 0, width: 1280, height: 820 });
  const shell = new MEl("div");
  shell.setAttribute("data-testid", "conversation-view");
  shell.setRect({ left: 0, top: 0, width: 1280, height: 820 });

  const scroll = new MEl("div");
  scroll.setAttribute("data-testid", "conversation-view-scroll-container");
  scroll.setRect({ left: 0, top: 0, width: 1280, height: 690 });

  const outer = new MEl("div");
  outer.id = "antigravity.agentSidePanelInputBox";
  outer.setRect({ left: 240, top: 690, width: 780, height: 110 });
  const card = new MEl("div");
  card.className = "surface-composer-card";
  card.setRect({ left: 240, top: 690, width: 780, height: 110 });
  const editor = new MEl("div");
  editor.setAttribute("contenteditable", "true");
  editor.setRect({ left: 256, top: 700, width: 740, height: 42 });

  const toolbar = new MEl("div");
  toolbar.setRect({ left: 256, top: 752, width: 740, height: 36 });
  const modelBtn = new MEl("button", "Gemini 3 Pro");
  modelBtn.setAttribute("data-testid", "model-selector-trigger");
  modelBtn.setRect({ left: 260, top: 754, width: 110, height: 28 });
  const permBtn = new MEl("div", "Local Permissions");
  permBtn.setAttribute("data-testid", "permissions-selector-trigger");
  permBtn.setRect({ left: 380, top: 754, width: 120, height: 28 });
  const voiceBtn = new MEl("button", "Voice");
  voiceBtn.setAttribute("aria-label", "Voice Input");
  voiceBtn.setRect({ left: 900, top: 754, width: 32, height: 28 });
  const sendBtn = new MEl("button", "Send");
  sendBtn.setAttribute("data-testid", "send-button");
  sendBtn.setRect({ left: 944, top: 754, width: 36, height: 28 });

  toolbar.append(modelBtn, permBtn, voiceBtn, sendBtn);
  card.append(editor, toolbar);
  outer.append(card);
  shell.append(scroll, outer);
  root.append(shell);
  doc.body.append(root);

  const win = makeHostWin(doc);
  const ctx = vm.createContext(win);
  await vm.runInNewContext(`(${installTheme.toString()})(${JSON.stringify({
    owner: "v072-lift",
    skinEnabled: true,
    wallpaperEnabled: false,
    composerDragEnabled: true,
    composerOffsetY: 200,
  })})`, ctx);

  assert.equal(outer.getAttribute("data-agy-composer-lifted"), "1", "outer composer container lifted");
  for (const ctrl of [permBtn, voiceBtn, sendBtn]) {
    const r = ctrl.getBoundingClientRect();
    outer.dispatchEvent({
      type: "pointerdown",
      target: ctrl,
      button: 0,
      clientX: r.left + 8,
      clientY: r.top + 8,
    });
    doc.dispatchEvent({ type: "pointermove", clientX: r.left + 8, clientY: r.top - 40 });
    doc.dispatchEvent({ type: "pointerup" });
  }
  assert.equal(win.__agyDreamSkinV2.status().composerOffsetY, 200, "clicking interactive controls never triggers drag");
  const injectedStyle = doc.getElementById("agy-dream-style-v2")?.textContent || "";
  assert.ok(injectedStyle.includes("z-index: 46 !important;"));
  assert.ok(injectedStyle.includes("[data-agy-composer-slot=\"1\"] [data-agy-composer-draggable=\"1\"] *"));

  win.__agyDreamSkinV2.destroy();
});

test("V072-5: Periodic Table of Gemini renders 118 elements, supports 1.2s long-press, switches model & persists", async () => {
  assert.equal(PERIODIC_ELEMENTS.length, 118);
  assert.equal(GEMINI_FEATURED_ELEMENTS[6].displayName, "Carbon");
  assert.equal(GEMINI_FEATURED_ELEMENTS[19].displayName, "Nano Banana");
  assert.equal(matchElementToNativeModelRow(PERIODIC_ELEMENTS[5], ["Gemini 2.5 Flash", "Claude Sonnet Pro (High)"]), 1);
  assert.equal(matchElementToNativeModelRow(PERIODIC_ELEMENTS[18], ["Gemini Nano Banana Flash", "Carbon Pro"]), 0);

  const { doc, MEl } = createV072Dom();
  const root = new MEl("div");
  root.id = "root";
  const trigger = new MEl("button", "Gemini 3 Pro");
  trigger.setAttribute("data-testid", "model-selector-trigger");
  trigger.setRect({ left: 260, top: 750, width: 120, height: 30 });
  const rowFlash = new MEl("div", "Gemini 2.5 Flash");
  rowFlash.setAttribute("role", "menuitem");
  const rowPro = new MEl("div", "Gemini 3 Pro Thinking");
  rowPro.setAttribute("role", "menuitem");
  let clickedPro = 0;
  rowPro.click = () => { clickedPro++; };
  root.append(trigger, rowFlash, rowPro);
  doc.body.append(root);

  const sent = [];
  const win = makeHostWin(doc, sent);
  const ctx = vm.createContext(win);
  const st = vm.runInNewContext(buildHostPeriodicTablePickerBootstrapScript({
    owner: "v072-pt",
    enabled: true,
  }), ctx);
  assert.equal(st.installed, true);
  assert.equal(st.elementCount, 118);

  // Short click (< 1.2s) must NOT open periodic table
  trigger.dispatchEvent({ type: "pointerdown", button: 0, clientX: 280, clientY: 760 });
  await new Promise((r) => setTimeout(r, 80));
  doc.dispatchEvent({ type: "pointerup" });
  trigger.click();
  assert.equal(doc.getElementById("agy-periodic-modal-backdrop"), null, "short click does not open periodic table");

  // Long press (>= 1.2s) MUST open periodic table with Carbon default selected
  trigger.dispatchEvent({ type: "pointerdown", button: 0, clientX: 280, clientY: 760 });
  await new Promise((r) => setTimeout(r, 1280));
  doc.dispatchEvent({ type: "pointerup" });

  const bd = doc.getElementById("agy-periodic-modal-backdrop");
  assert.ok(bd, "long-press opened Periodic Table modal");
  assert.equal(bd.querySelectorAll(".agy-pt-cell").length, 118, "all 118 element cells mounted");
  assert.equal(doc.getElementById("agy-pt-info-title").textContent, "Carbon");

  // Click Potassium (19 K -> Nano Banana)
  const kCell = bd.querySelector('[data-z="19"]');
  assert.ok(kCell && kCell.classList.contains("is-featured-k"));
  kCell.click();
  assert.equal(doc.getElementById("agy-pt-info-title").textContent, "Nano Banana");

  // Switch back to Carbon (6 C) and trigger CTA
  bd.querySelector('[data-z="6"]').click();
  doc.getElementById("agy-pt-cta").click();
  assert.equal(clickedPro, 1, "CTA clicked best matched native Pro/Carbon row");
  assert.equal(doc.getElementById("agy-periodic-modal-backdrop"), null, "modal closed after switch");
  assert.ok(sent.some((m) => m.type === "periodic-model-switched" && m.z === 6));

  const cap = captureHostProfile({ enabled: true, periodicTableModelPickerEnabled: true }, {}, {});
  assert.equal(cap.skin.periodicTableModelPickerEnabled, true);
  const restored = mergeRestoredProfile({ enabled: true, periodicTableModelPickerEnabled: false }, {}, cap);
  assert.equal(restored.skinPatch.periodicTableModelPickerEnabled, true);

  win.__agyPeriodicTableV1.destroy();
  assert.equal(doc.getElementById("agy-periodic-style"), null);
  assert.equal(win.__agyPeriodicTableV1, undefined);
});

test("V072-6: v0.7.2 redlines hold across new/modified files (zero forbidden APIs)", () => {
  const redlineHas = new RegExp(":ha" + "s\\(");
  const redlineInnerText = new RegExp("\\.inner" + "Text\\b");
  const redlineKill = new RegExp("task" + "kill", "i");

  for (const rel of [
    "Antigravity-Dream-Skin/src/host/periodic-table-picker-runtime.cjs",
    "Antigravity-Dream-Skin/src/host/theme.cjs",
    "Antigravity-Dream-Skin/src/host/companion-runtime.cjs",
    "Antigravity-Dream-Skin/src/host/pro-workbench-runtime.cjs",
    "Antigravity-Dream-Skin/assets/css-themes/claude-code-desktop.css",
    "src-hub/preload.cjs",
    "src-hub/main.cjs",
    "src-hub/migration.cjs",
    "src-hub/domains/skin-allowed-keys.cjs",
    "test/v072-fixes-and-periodic-table.test.cjs",
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.equal(redlineHas.test(src), false, `${rel} must contain zero relational selectors`);
    assert.equal(redlineKill.test(src), false, `${rel} must contain zero force-kill strings`);
    if (rel.includes("src/host/")) {
      assert.equal(redlineInnerText.test(src), false, `${rel} must never use innerText`);
    }
  }
  const preloadSrc = fs.readFileSync(path.join(ROOT, "src-hub", "preload.cjs"), "utf8");
  const reqs = [...preloadSrc.matchAll(/require\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
  assert.deepEqual(reqs, ["electron"]);
});

test("V072-7: periodic table allowlist, open-preview preservation, Windows triggers, Radix pointerdown & hint pill", async () => {
  const filtered = filterSkinSavePatch({
    periodicTableModelPickerEnabled: true,
    wallpaperId: "wp-1",
    hostScanMode: "deep",
    protectEditor: true,
    protectTerminal: true,
    filePreviewEnabled: true,
    replyStickersEnabled: false,
    __unknownMaliciousKey: 123,
  });
  assert.deepEqual(filtered, {
    periodicTableModelPickerEnabled: true,
    wallpaperId: "wp-1",
    hostScanMode: "deep",
    protectEditor: true,
    protectTerminal: true,
    filePreviewEnabled: true,
    replyStickersEnabled: false,
  });

  // HostController preserves open periodic preview and calls Page.bringToFront
  const evalCalls = [];
  const sendCalls = [];
  const fakeCtrl = {
    owner: "test-owner",
    settings: { periodicTableModelPickerEnabled: true },
    client: {
      closed: false,
      async evaluate(expr) { evalCalls.push(expr); return null; },
      async send(method, params) { sendCalls.push({ method, params }); return {}; },
    },
  };
  await HostController.prototype.destroyHostEpoch3Runtimes.call(fakeCtrl, { preserveOpenPeriodic: true });
  assert.ok(evalCalls.some((e) => e.includes('x.status?.()?.open')), "destroyHostEpoch3Runtimes respects preserveOpenPeriodic");

  evalCalls.length = 0;
  await HostController.prototype.syncHostEpoch3Runtimes.call(
    fakeCtrl,
    { epoch3: { pt: true, ptOpen: true } },
    { periodicTableModelPickerEnabled: true },
    true,
    { periodicTableModelPickerEnabled: true }
  );
  assert.ok(evalCalls.some((e) => e.includes(".update({enabled:true})")), "updates open periodic table without destroying");
  assert.equal(evalCalls.some((e) => e.includes("installPeriodicTablePicker")), false);

  evalCalls.length = 0;
  fakeCtrl.client.evaluate = async (expr) => {
    evalCalls.push(expr);
    if (expr.includes("Boolean(window.__agyPeriodicTableV1)")) return true;
    if (expr.includes("status?.()")) return { open: true, installed: true };
    return null;
  };
  const prevRes = await HostController.prototype.openHostPeriodicTablePicker.call(fakeCtrl, true);
  assert.equal(prevRes.ok, true);
  assert.ok(sendCalls.some((c) => c.method === "Page.bringToFront"));

  // Runtime triggers: Auto vs explicit, elevated composer, Text-node unwrap, Ctrl+Alt+M, hint pill, pointercancel + mousemove abort, Radix pointerdown + poll
  const { doc, MEl } = createV072Dom();
  const comp = new MEl("div");
  comp.setAttribute("data-testid", "agent-input-box");
  comp.setRect({ left: 100, top: 120, width: 600, height: 140 }); // elevated above 0.45 * vh
  const autoBtn = new MEl("button", "Auto");
  autoBtn.setRect({ left: 110, top: 140, width: 70, height: 28 });
  const kBtn = new MEl("button", "Krypton 极速 / Haiku / 闪电冲刺");
  kBtn.setRect({ left: 190, top: 140, width: 140, height: 28 });
  const textSpan = { nodeType: 3, parentElement: kBtn };
  let pointerDownSeen = 0;
  let expanded = false;
  kBtn.addEventListener("pointerdown", () => {
    pointerDownSeen += 1;
    expanded = true;
    kBtn.setAttribute("aria-expanded", "true");
    setTimeout(() => {
      if (!doc.getElementById("lazy-krypton-row")) {
        const lazyRow = new MEl("div", "Gemini 2.5 Flash");
        lazyRow.id = "lazy-krypton-row";
        lazyRow.setAttribute("role", "menuitem");
        lazyRow._clicked = 0;
        lazyRow.click = () => { lazyRow._clicked += 1; };
        doc.body.append(lazyRow);
      }
    }, 30);
  });
  comp.append(autoBtn, kBtn);
  doc.body.append(comp);

  const sent = [];
  const win = makeHostWin(doc, sent);
  win.PointerEvent = class PointerEvent { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  win.MouseEvent = class MouseEvent { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  const ctx = vm.createContext(win);
  const st = vm.runInNewContext(buildHostPeriodicTablePickerBootstrapScript({
    owner: "v072-pt-hardened",
    enabled: true,
  }), ctx);
  assert.equal(st.installed, true);
  assert.equal(st.hintMounted, true);
  const hintBtn = doc.getElementById("agy-pt-hint-btn");
  assert.ok(hintBtn, "🧪 hint button mounted next to native model trigger");

  // Click hint button opens modal
  hintBtn.click();
  assert.ok(doc.getElementById("agy-periodic-modal-backdrop"), "hint button opens modal");
  // Ctrl+Alt+M via code='KeyM' closes modal, then opens again
  doc.dispatchEvent({ type: "keydown", ctrlKey: true, altKey: true, code: "KeyM", key: "μ" });
  assert.equal(doc.getElementById("agy-periodic-modal-backdrop"), null, "Ctrl+Alt+M closes open modal");
  doc.dispatchEvent({ type: "keydown", ctrlKey: true, altKey: true, code: "KeyM", key: "μ" });
  assert.ok(doc.getElementById("agy-periodic-modal-backdrop"), "Ctrl+Alt+M opens modal");
  doc.dispatchEvent({ type: "keydown", key: "Escape" });

  // Synthetic pointercancel while button held, followed by mousemove buttons=0 aborts long-press cleanly
  doc.dispatchEvent({
    type: "pointerdown",
    button: 0,
    buttons: 1,
    clientX: 200,
    clientY: 150,
    composedPath: () => [textSpan, kBtn, comp],
  });
  doc.dispatchEvent({ type: "pointercancel", buttons: 1 });
  doc.dispatchEvent({ type: "mousemove", buttons: 0, clientX: 200, clientY: 150 });
  await new Promise((r) => setTimeout(r, 1260));
  assert.equal(doc.getElementById("agy-periodic-modal-backdrop"), null, "aborted press after mouseup/buttons=0 did not open modal");

  // Trigger CTA polling + Radix pointerdown path
  win.__agyPeriodicTableV1.open(1); // Hydrogen -> Flash
  doc.getElementById("agy-pt-cta").click();
  assert.ok(pointerDownSeen >= 1, "Radix PointerEvent pointerdown dispatched on native trigger");
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(doc.getElementById("lazy-krypton-row")._clicked, 1, "async polled menu row was clicked");
  assert.ok(sent.some((m) => m.type === "periodic-model-switched" && m.z === 1));

  // Disable hides hint button; destroy cleans up
  win.__agyPeriodicTableV1.update({ enabled: false });
  assert.equal(doc.getElementById("agy-pt-hint-btn"), null, "hint button removed when disabled");
  win.__agyPeriodicTableV1.destroy();
});
