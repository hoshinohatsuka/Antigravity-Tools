"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

const {
  WORKSPACE_PRESET_IDS,
  getWorkspacePreset,
  listWorkspacePresets,
  sanitizePrePresetSnapshot,
  computePresetApplication,
  computePresetRestore,
} = require(path.join(ROOT, "shared", "workspace-presets.cjs"));

const {
  sanitizeHubConfig,
  readHubConfig,
  ensureToolsDataDir,
} = require(path.join(ROOT, "src-hub", "migration.cjs"));

const { CssThemeManager } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "domain", "css-themes.cjs"));
const { DreamSkinSettings } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "domain", "settings.cjs"));
const { DreamSkinThemeLoader } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "domain", "theme-loader.cjs"));
const { installTheme } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "host", "theme.cjs"));

function makeTmpDir(prefix = "agy-e10-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createHostMockDom() {
  let doc = null;
  class MNode {
    constructor(type) {
      this.nodeType = type;
      this.parentNode = null;
      this.childNodes = [];
    }
    get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
    get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
    contains(t) {
      let c = t;
      while (c) {
        if (c === this) return true;
        c = c.parentNode;
      }
      return false;
    }
    get isConnected() {
      let c = this;
      while (c) {
        if (c === doc || c === doc.documentElement) return true;
        c = c.parentNode;
      }
      return false;
    }
    appendChild(ch) {
      if (!ch) return ch;
      if (ch.parentNode) {
        const i = ch.parentNode.childNodes.indexOf(ch);
        if (i >= 0) ch.parentNode.childNodes.splice(i, 1);
      }
      ch.parentNode = this;
      this.childNodes.push(ch);
      return ch;
    }
    append(...list) { for (const n of list) this.appendChild(typeof n === "string" ? new MText(n) : n); }
    prepend(...list) {
      for (let idx = list.length - 1; idx >= 0; idx -= 1) {
        const raw = list[idx];
        const ch = typeof raw === "string" ? new MText(raw) : raw;
        if (!ch) continue;
        if (ch.parentNode) {
          const i = ch.parentNode.childNodes.indexOf(ch);
          if (i >= 0) ch.parentNode.childNodes.splice(i, 1);
        }
        ch.parentNode = this;
        this.childNodes.unshift(ch);
      }
    }
    remove() {
      if (!this.parentNode) return;
      const i = this.parentNode.childNodes.indexOf(this);
      if (i >= 0) this.parentNode.childNodes.splice(i, 1);
      this.parentNode = null;
    }
  }
  class MText extends MNode {
    constructor(v) { super(3); this.nodeValue = String(v || ""); }
    get textContent() { return this.nodeValue; }
    set textContent(v) { this.nodeValue = String(v || ""); }
  }
  class MStyle {
    constructor() { this.map = new Map(); }
    setProperty(k, v) { this.map.set(k, String(v)); }
    getPropertyValue(k) { return this.map.get(k) || ""; }
    getPropertyPriority() { return ""; }
    removeProperty(k) { this.map.delete(k); }
  }
  class MClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    add(...a) { a.forEach((x) => x && this.set.add(x)); }
    remove(...a) { a.forEach((x) => this.set.delete(x)); }
    contains(x) { return this.set.has(x); }
    toggle(x, f) {
      if (f === true) this.set.add(x);
      else if (f === false) this.set.delete(x);
      else this.set.has(x) ? this.set.delete(x) : this.set.add(x);
    }
  }
  const matchesSingle = (el, sel) => {
    const s = sel.trim();
    if (!s || el.nodeType !== 1) return false;
    if (s.startsWith("#")) return el.id === s.slice(1);
    if (s.startsWith(".")) return el.classList.contains(s.slice(1));
    if (s === "*") return true;
    const tagAttr = s.match(/^([a-zA-Z0-9_-]*)(?:\[([^\]=*~^$]+)(?:([*^$~|]?=)["']?([^"'\]]*)["']?)?\])?$/);
    if (tagAttr) {
      const [, t, a, op, val] = tagAttr;
      if (t && el.tagName.toLowerCase() !== t.toLowerCase()) return false;
      if (!a) return Boolean(t);
      if (!el.hasAttribute(a)) return false;
      if (!op) return true;
      const cur = String(el.getAttribute(a) || "");
      if (op === "=") return cur === val;
      if (op === "*=") return cur.includes(val);
      return false;
    }
    return false;
  };
  const matchesList = (el, selector) => selector.split(",").some((part) => matchesSingle(el, part));

  class MEl extends MNode {
    constructor(tag) {
      super(1);
      this.tagName = String(tag || "DIV").toUpperCase();
      this.attrs = {};
      this.style = new MStyle();
      this.classList = new MClassList(this);
      this._rect = { left: 0, top: 0, width: 400, height: 60, right: 400, bottom: 60 };
    }
    set id(v) { this.attrs.id = String(v); }
    get id() { return this.attrs.id || ""; }
    set className(v) {
      this.classList.set = new Set(String(v || "").split(/\s+/).filter(Boolean));
      this.attrs.class = String(v || "");
    }
    get className() { return [...this.classList.set].join(" "); }
    setAttribute(k, v) {
      if (k === "class") this.className = v;
      else this.attrs[k] = String(v);
    }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    hasAttribute(k) { return k in this.attrs; }
    removeAttribute(k) { delete this.attrs[k]; }
    addEventListener() {}
    removeEventListener() {}
    getBoundingClientRect() { return this._rect; }
    get textContent() { return this.childNodes.map((c) => c.textContent || "").join(""); }
    set textContent(v) { this.childNodes = v ? [new MText(v)] : []; }
    closest(sel) {
      let c = this;
      while (c && c.nodeType === 1) {
        if (matchesList(c, sel)) return c;
        c = c.parentElement;
      }
      return null;
    }
    matches(sel) { return matchesList(this, sel); }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const ch of n.childNodes) {
          if (ch.nodeType === 1) {
            if (matchesList(ch, sel)) out.push(ch);
            walk(ch);
          }
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }

  const html = new MEl("HTML");
  const head = new MEl("HEAD");
  const body = new MEl("BODY");
  body.className = "bg-ide-chat-background";
  html.append(head, body);
  doc = {
    documentElement: html,
    head,
    body,
    hidden: false,
    createElement: (t) => new MEl(t),
    createTextNode: (t) => new MText(t),
    getElementById: (id) => html.querySelector("#" + id),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };
  return { doc, MEl, MText };
}

test("E10-1: workspace-presets lists all 4 presets, auto-cleans decorations, and restores snapshot losslessly", () => {
  assert.deepEqual(WORKSPACE_PRESET_IDS, [
    "claude-code-desktop",
    "starlight-dream",
    "community-kit-default",
    "hakimi-starlight-default",
  ]);
  const list = listWorkspacePresets();
  assert.equal(list.length, 4);
  assert.equal(getWorkspacePreset("claude-code-desktop").cssThemeId, "builtin:claude-code-desktop");
  assert.equal(getWorkspacePreset("starlight-dream").track, "dream");
  assert.equal(getWorkspacePreset("community-kit-default").skinPatch.communityThemeId, "google");
  assert.equal(getWorkspacePreset("community-kit-default").hubPatch.hakimi3dPetEnabled, true);
  assert.equal(getWorkspacePreset("hakimi-starlight-default").skinPatch.hakimiThemePreset, "crystal");
  assert.equal(getWorkspacePreset("hakimi-starlight-default").skinPatch.activeWallpaper, "hakimi-starlight-video");
  assert.equal(getWorkspacePreset("hakimi-starlight-default").hubPatch.hakimiLoopPetEnabled, true);

  const origSkin = {
    enabled: true,
    wallpaperEnabled: true,
    uiColorCustomEnabled: true,
    greetingsEnabled: true,
    welcomeCardsEnabled: true,
    activeCssThemes: ["user:my-custom.css"],
    activeWorkspacePreset: "",
    willowMaxWidthEnabled: false,
    willowMaxWidthPx: 920,
    hiveMemeEnabled: true,
    horizonOrbEnabled: true,
  };
  const origLabs = {
    composerGlowEnabled: true,
    shaderEnabled: true,
    pixelRtsEnabled: true,
    petParkourEnabled: true,
    codeGalaxyEnabled: false,
  };
  const origHub = {
    catPetEnabled: true,
    hachimiPetEnabled: true,
    hubProfileMode: "dream",
    prePresetSnapshot: null,
  };

  const ccApp = computePresetApplication("claude-code-desktop", {
    currentSkin: origSkin,
    currentLabs: origLabs,
    currentHub: origHub,
  });
  assert.equal(ccApp.ok, true);
  assert.equal(ccApp.skinPatch.wallpaperEnabled, false);
  assert.equal(ccApp.skinPatch.uiColorCustomEnabled, false);
  assert.equal(ccApp.skinPatch.greetingsEnabled, false);
  assert.equal(ccApp.skinPatch.welcomeCardsEnabled, false);
  assert.equal(ccApp.skinPatch.hiveMemeEnabled, false);
  assert.equal(ccApp.skinPatch.horizonOrbEnabled, false);
  assert.equal(ccApp.skinPatch.forkChatEnabled, true);
  assert.equal(ccApp.skinPatch.enhancedCompactEnabled, false);
  assert.equal(ccApp.skinPatch.proStatuslineEnabled, false);
  assert.equal(ccApp.skinPatch.willowMaxWidthPx, 740);
  assert.deepEqual(ccApp.skinPatch.activeCssThemes, ["builtin:claude-code-desktop"]);
  assert.equal(ccApp.labsPatch.composerGlowEnabled, false);
  assert.equal(ccApp.labsPatch.shaderEnabled, false);
  assert.equal(ccApp.hubPatch.catPetEnabled, false);
  assert.equal(ccApp.hubPatch.hachimiPetEnabled, false);
  assert.ok(ccApp.nextSnapshot);
  assert.equal(ccApp.nextSnapshot.skin.wallpaperEnabled, true);
  assert.equal(ccApp.nextSnapshot.labs.composerGlowEnabled, true);
  assert.equal(ccApp.nextSnapshot.hub.catPetEnabled, true);

  const starApp = computePresetApplication("starlight-dream", {
    currentSkin: { ...origSkin, ...ccApp.skinPatch },
    currentLabs: { ...origLabs, ...ccApp.labsPatch },
    currentHub: { ...origHub, ...ccApp.hubPatch },
  });
  assert.equal(starApp.ok, true);
  assert.equal(starApp.skinPatch.activeWorkspacePreset, "starlight-dream");
  assert.equal(starApp.restoredFromSnapshot, true);
  assert.equal(starApp.skinPatch.wallpaperEnabled, true);
  assert.equal(starApp.labsPatch.shaderEnabled, true);
  assert.equal(starApp.hubPatch.hachimiPetEnabled, true);
  assert.equal(starApp.nextSnapshot, null);

  const restored = computePresetRestore({
    currentSkin: { ...origSkin, ...ccApp.skinPatch },
    currentLabs: { ...origLabs, ...ccApp.labsPatch },
    currentHub: { ...origHub, ...ccApp.hubPatch },
  });
  assert.equal(restored.restored, true);
  assert.equal(restored.skinPatch.activeWorkspacePreset, "");
  assert.equal(restored.skinPatch.wallpaperEnabled, true);
  assert.deepEqual(restored.skinPatch.activeCssThemes, ["user:my-custom.css"]);
  assert.equal(restored.labsPatch.composerGlowEnabled, true);
  assert.equal(restored.labsPatch.pixelRtsEnabled, true);
  assert.equal(restored.hubPatch.catPetEnabled, true);
  assert.equal(restored.hubPatch.hachimiPetEnabled, true);
  assert.equal(restored.hubPatch.prePresetSnapshot, null);

  assert.equal(sanitizePrePresetSnapshot("invalid"), null);
  assert.equal(computePresetApplication("nonexistent-preset", {}).ok, false);
});

test("E10-2: claude-code-desktop CSS compiles cleanly with zero raw relational selectors", () => {
  const tmpDir = makeTmpDir("agy-e10-css-");
  try {
    const mgr = new CssThemeManager({
      builtinDir: path.join(ROOT, "Antigravity-Dream-Skin", "assets", "css-themes"),
      userDir: tmpDir,
    });
    const list = mgr.listThemes();
    const cc = list.find((t) => t.id === "builtin:claude-code-desktop");
    assert.ok(cc && cc.valid, "claude-code-desktop.css must be valid builtin theme");

    const forbiddenHas = ":" + "has(";
    const compiledCc = mgr.compileActiveThemes(["builtin:claude-code-desktop"]);
    assert.equal(compiledCc.activeCount, 1);
    assert.equal(compiledCc.hasRewrittenCount, 0);
    assert.equal(compiledCc.css.includes(forbiddenHas), false);
    assert.ok(compiledCc.css.includes("#ffffff"), "Light mode pure white canvas missing");
    assert.ok(compiledCc.css.includes("#f7f7f7"), "Light mode #F7F7F7 sidebar missing");
    assert.ok(compiledCc.css.includes("#e8f1fd"), "Light mode ice-blue user prompt bubble missing");
    assert.ok(compiledCc.css.includes("#2563eb"), "Light mode blue prompt accent missing");
    assert.ok(compiledCc.css.includes("#18181a"), "Dark mode neutral charcoal canvas missing");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("E10-3: migration config handles presets tab, fresh-install chooser & silent existing-user upgrade", () => {
  assert.equal(sanitizeHubConfig({ activeTab: "presets" }).activeTab, "presets");
  assert.equal(sanitizeHubConfig({ hubProfileMode: "pro" }).hubProfileMode, "pro");
  assert.equal(sanitizeHubConfig({ hubProfileMode: "unknown" }).hubProfileMode, "dream");
  assert.equal(sanitizeHubConfig({ activeWorkspacePreset: "claude-code-desktop" }).activeWorkspacePreset, "claude-code-desktop");
  assert.equal(sanitizeHubConfig({ activeWorkspacePreset: "bad-id" }).activeWorkspacePreset, "");

  const tmpHome = makeTmpDir("agy-e10-mig-");
  try {
    const freshRes = ensureToolsDataDir({
      homeDir: path.join(tmpHome, "fresh-home"),
      targetDir: path.join(tmpHome, "fresh-tools"),
    });
    const freshCfg = readHubConfig(freshRes.hubSettingsPath);
    assert.equal(freshCfg.firstRunModeChosen, false);

    const legacyHubPath = path.join(tmpHome, "legacy-hub.json");
    fs.writeFileSync(
      legacyHubPath,
      JSON.stringify({ skinEnabled: true, catPetEnabled: true, activeTab: "wallpaper" }, null, 2),
      "utf8"
    );
    const upgradedCfg = readHubConfig(legacyHubPath);
    assert.equal(upgradedCfg.firstRunModeChosen, true);
    assert.equal(upgradedCfg.skinEnabled, true);
    assert.equal(upgradedCfg.activeTab, "wallpaper");
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("E10-4: DreamSkinSettings & ThemeLoader forward activeWorkspacePreset safely", () => {
  const tmpDir = makeTmpDir("agy-e10-set-");
  try {
    const settings = new DreamSkinSettings(path.join(tmpDir, "skin.json"));
    assert.equal(settings.get("activeWorkspacePreset"), "");
    settings.update({ activeWorkspacePreset: "claude-code-desktop", wallpaperEnabled: false });
    assert.equal(settings.get("activeWorkspacePreset"), "claude-code-desktop");
    settings.update({ activeWorkspacePreset: "invalid-preset" });
    assert.equal(settings.get("activeWorkspacePreset"), "");

    settings.update({ activeWorkspacePreset: "starlight-dream" });
    const loader = new DreamSkinThemeLoader();
    const payload = loader.payload(settings.getAll());
    assert.equal(payload.activeWorkspacePreset, "starlight-dream");
    settings.update({ activeWorkspacePreset: "linear-cursor-minimal" });
    assert.equal(settings.get("activeWorkspacePreset"), "");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("E10-5: host runtime theme.cjs tags Claude Code / Linear structural roles and cleans up 100% on destroy", async () => {
  const { doc, MEl, MText } = createHostMockDom();
  const rootApp = new MEl("DIV");
  rootApp.id = "root";
  rootApp._rect = { left: 0, top: 0, width: 1280, height: 820, right: 1280, bottom: 820 };

  const sidebar = new MEl("ASIDE");
  sidebar.setAttribute("data-testid", "conversation-list-sidebar");
  sidebar._rect = { left: 0, top: 0, width: 240, height: 820, right: 240, bottom: 820 };
  const sbProject = new MEl("DIV");
  sbProject.setAttribute("data-testid", "project-header");
  sbProject.appendChild(new MText("acme-storefront"));
  const sbRow = new MEl("DIV");
  sbRow.setAttribute("data-testid", "conversation-row-sidebar");
  sbRow.setAttribute("aria-selected", "true");
  const sbRowTxt = new MEl("SPAN");
  sbRowTxt.appendChild(new MText("Fix double-charge bug in checkout"));
  sbRow.appendChild(sbRowTxt);
  sidebar.append(sbProject, sbRow);

  const userTurn = new MEl("DIV");
  userTurn.setAttribute("data-message-author-role", "user");
  userTurn.appendChild(new MText("User question"));

  const asstTurn = new MEl("DIV");
  asstTurn.setAttribute("data-message-author-role", "assistant");
  const toolCard = new MEl("DETAILS");
  toolCard.setAttribute("data-testid", "tool-call-card");
  toolCard.appendChild(new MText("Edited charges.ts "));
  const addSpan = new MEl("SPAN");
  addSpan.appendChild(new MText("+9"));
  const delSpan = new MEl("SPAN");
  delSpan.appendChild(new MText("-3"));
  toolCard.append(addSpan, delSpan);
  const bodyMd = new MEl("DIV");
  bodyMd.className = "markdown-body";
  bodyMd.appendChild(new MText("Assistant reply"));
  asstTurn.append(toolCard, bodyMd);

  const composer = new MEl("DIV");
  composer.setAttribute("data-testid", "agent-input-box");
  composer._rect = { left: 260, top: 700, width: 760, height: 90, right: 1020, bottom: 790 };
  const inputRow = new MEl("DIV");
  const ta = new MEl("TEXTAREA");
  const sendBtn = new MEl("BUTTON");
  sendBtn.setAttribute("type", "submit");
  sendBtn.setAttribute("data-testid", "send-button");
  inputRow.append(ta, sendBtn);
  const toolbarRow = new MEl("DIV");
  const autoBtn = new MEl("BUTTON");
  autoBtn.appendChild(new MText("Auto"));
  const modelBtn = new MEl("BUTTON");
  modelBtn.setAttribute("data-testid", "model-selector-trigger");
  modelBtn.appendChild(new MText("Opus"));
  toolbarRow.append(autoBtn, modelBtn);
  composer.append(inputRow, toolbarRow);

  rootApp.append(sidebar, userTurn, asstTurn, composer);
  doc.body.appendChild(rootApp);

  const gWindow = {
    document: doc,
    navigator: { userAgent: "Antigravity/1.0" },
    location: { protocol: "http:", href: "http://127.0.0.1/", hostname: "127.0.0.1" },
    getComputedStyle: () => ({
      backgroundColor: "rgb(15, 18, 25)",
      color: "rgb(230, 230, 230)",
      backdropFilter: "none",
      fontFamily: "sans-serif",
      display: "block",
      getPropertyValue: () => "",
    }),
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
    innerWidth: 1280,
    innerHeight: 820,
    devicePixelRatio: 1,
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    CSS: { supports: () => true },
    performance: { now: () => Date.now() },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
    URL,
    Blob: typeof Blob !== "undefined" ? Blob : class MockBlob {},
    Promise,
    Set,
    Map,
    WeakMap,
    Array,
    Object,
    Number,
    String,
    Boolean,
    Math,
    JSON,
    RegExp,
    Date,
    Uint8Array,
    Error,
    TypeError,
    Element: MEl,
    HTMLElement: MEl,
  };
  gWindow.window = gWindow;
  gWindow.globalThis = gWindow;

  const sandbox = vm.createContext(gWindow);
  const runInstallTheme = vm.runInNewContext("(" + installTheme.toString() + ")", sandbox);
  const loader = new DreamSkinThemeLoader();
  const baseCfg = loader.payload({
    enabled: true,
    wallpaperEnabled: false,
    activeWorkspacePreset: "claude-code-desktop",
    performanceGuardEnabled: true,
  });

  const st = await runInstallTheme({ ...baseCfg, skinEnabled: true, owner: "e10-test" });
  assert.equal(st.applied, true);
  assert.equal(st.activeWorkspacePreset, "claude-code-desktop");
  assert.equal(doc.documentElement.getAttribute("data-agy-workspace-preset"), "claude-code-desktop");
  assert.equal(doc.querySelector('[data-agy-cc-role="sidebar"]')?.tagName, "ASIDE");
  assert.ok(doc.getElementById("agy-cc-sidebar-topbar"), "Claude Code sidebar topbar [💬|</>] mounted");
  assert.ok(doc.getElementById("agy-cc-breadcrumb"), "Claude Code breadcrumb header mounted");
  assert.ok(doc.getElementById("agy-cc-context-ring"), "Claude Code circular context ring mounted");
  assert.ok(doc.querySelector('[data-agy-cc-role="sidebar-row"]'));
  assert.ok(doc.querySelector('[data-agy-cc-role="turn-user"]'));
  assert.ok(doc.querySelector('[data-agy-cc-role="turn-assistant"]'));
  assert.ok(doc.querySelector('[data-agy-cc-role="tool-card"]'));
  assert.equal(doc.querySelector('[data-agy-cc-diff="add"]')?.textContent, "+9");
  assert.equal(doc.querySelector('[data-agy-cc-diff="del"]')?.textContent, "-3");
  assert.ok(doc.querySelector('[data-agy-cc-role="composer"]'));
  assert.ok(doc.querySelector('[data-agy-cc-role="composer-input-row"]'));
  assert.ok(doc.querySelector('[data-agy-cc-role="composer-toolbar"]'));
  assert.ok(doc.querySelector('[data-agy-cc-role="send-btn"]'));

  await gWindow.__agyDreamSkinV2.update({ ...baseCfg, skinEnabled: true, activeWorkspacePreset: "" });
  assert.equal(doc.documentElement.getAttribute("data-agy-workspace-preset"), null);
  assert.equal(doc.querySelectorAll("[data-agy-cc-role]").length, 0);
  assert.equal(doc.querySelectorAll("[data-agy-cc-diff]").length, 0);
  assert.equal(doc.getElementById("agy-cc-sidebar-topbar"), null);
  assert.equal(doc.getElementById("agy-cc-breadcrumb"), null);
  assert.equal(doc.getElementById("agy-cc-context-ring"), null);

  await gWindow.__agyDreamSkinV2.update({ ...baseCfg, skinEnabled: true, activeWorkspacePreset: "starlight-dream" });
  assert.equal(doc.documentElement.getAttribute("data-agy-workspace-preset"), "starlight-dream");

  gWindow.__agyDreamSkinV2.destroy();
  assert.equal(doc.documentElement.getAttribute("data-agy-workspace-preset"), null);
  assert.equal(doc.querySelectorAll("[data-agy-cc-role]").length, 0);
  assert.equal(doc.getElementById("agy-cc-sidebar-topbar"), null);
});

test("E10-6: preload sandbox safety, 0.7.9 lock, verify-installers tab count & static redlines", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.version, "0.7.9");

  const preloadSrc = fs.readFileSync(path.join(ROOT, "src-hub", "preload.cjs"), "utf8");
  const reqMatches = [...preloadSrc.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
  assert.deepEqual(reqMatches, ["electron"], "sandbox:true preload may only require electron");

  const verifierSrc = fs.readFileSync(path.join(ROOT, "tools", "verify-installers.cjs"), "utf8");
  assert.ok(verifierSrc.includes("count(), 13"), "verify-installers must check all 13 Hub tabs");

  const forbiddenHas = ":" + "has(";
  for (const rel of [
    "shared/workspace-presets.cjs",
    "Antigravity-Dream-Skin/assets/css-themes/claude-code-desktop.css",
    "src-hub/renderer/style.css",
    "src-hub/main.cjs",
    "src-hub/migration.cjs",
    "Antigravity-Dream-Skin/src/host/theme.cjs",
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.equal(src.includes(forbiddenHas), false, `Forbidden relational selector in ${rel}`);
  }
});
