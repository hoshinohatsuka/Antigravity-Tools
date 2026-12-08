"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");

const {
  resolveGitRepoRoot,
  getWorkspaceGitStatus,
  sanitizeSafeRepoRelPath,
  sanitizeCheckpointRecord,
  createGitCheckpointStore,
} = require(path.join(ROOT, "shared", "git-checkpoint-store.cjs"));

const {
  WORKSPACE_PRESETS,
  computePresetApplication,
  computePresetRestore,
} = require(path.join(ROOT, "shared", "workspace-presets.cjs"));

const { DreamSkinSettings } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "domain", "settings.cjs"));
const { DreamSkinThemeLoader } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "domain", "theme-loader.cjs"));
const { HostController } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "domain", "host-controller.cjs"));
const {
  DEFAULT_WORKBENCH_COMMANDS,
  buildHostProWorkbenchBootstrapScript,
} = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "host", "pro-workbench-runtime.cjs"));

function makeTmpDir(prefix = "agy-e12-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function runGit(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    shell: false,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function initTempGitRepo(prefix = "agy-e12-repo-") {
  const repoDir = makeTmpDir(prefix);
  runGit(repoDir, ["init"]);
  runGit(repoDir, ["config", "core.autocrlf", "false"]);
  runGit(repoDir, ["config", "user.email", "e12@antigravity.local"]);
  runGit(repoDir, ["config", "user.name", "Antigravity E12"]);
  fs.mkdirSync(path.join(repoDir, "src"), { recursive: true });
  fs.writeFileSync(path.join(repoDir, "README.md"), "# E12 Repo\nv1\n", "utf8");
  fs.writeFileSync(path.join(repoDir, "src", "auth.js"), "export const v = 1;\n", "utf8");
  runGit(repoDir, ["add", "."]);
  runGit(repoDir, ["commit", "-m", "initial commit"]);
  return repoDir;
}

function createWorkbenchMockDom() {
  let doc = null;
  class MNode {
    constructor(type) {
      this.nodeType = type;
      this.parentNode = null;
      this.childNodes = [];
    }
    get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
    get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === "string") {
          const tn = new MNode(3);
          tn.textContent = n;
          tn.parentNode = this;
          this.childNodes.push(tn);
        } else if (n) {
          if (n.parentNode) n.remove();
          n.parentNode = this;
          this.childNodes.push(n);
        }
      }
    }
    appendChild(n) { this.append(n); return n; }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.childNodes.indexOf(this);
      if (idx >= 0) this.parentNode.childNodes.splice(idx, 1);
      this.parentNode = null;
    }
  }

  class MClassList {
    constructor() { this.set = new Set(); }
    add(...names) { for (const n of names) if (n) this.set.add(n); }
    remove(...names) { for (const n of names) this.set.delete(n); }
    contains(name) { return this.set.has(name); }
  }

  function matchSingleSelector(el, sel) {
    if (!el || el.nodeType !== 1 || !sel) return false;
    const tagMatch = sel.match(/^[a-zA-Z0-9_-]+/);
    if (tagMatch && el.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) return false;
    const idMatch = sel.match(/#([a-zA-Z0-9_-]+)/);
    if (idMatch && el.id !== idMatch[1]) return false;
    const classMatches = [...sel.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
    for (const c of classMatches) if (!el.classList.contains(c)) return false;
    const attrMatches = [...sel.matchAll(/\[([^\]=]+)(?:=['"]?([^'"\]]+)['"]?)?\]/g)];
    for (const [, k, v] of attrMatches) {
      const cur = el.getAttribute(k);
      if (v === undefined) {
        if (cur === null) return false;
      } else if (cur !== v) return false;
    }
    return true;
  }

  function matchesSelector(el, selectorText) {
    return String(selectorText || "").split(",").some((part) => {
      const s = part.trim();
      if (!s) return false;
      const parts = s.split(/\s+/);
      if (!matchSingleSelector(el, parts[parts.length - 1])) return false;
      if (parts.length === 1) return true;
      let ancestor = el.parentElement;
      for (let i = parts.length - 2; i >= 0; i--) {
        while (ancestor && !matchSingleSelector(ancestor, parts[i])) ancestor = ancestor.parentElement;
        if (!ancestor) return false;
        ancestor = ancestor.parentElement;
      }
      return true;
    });
  }

  class MEl extends MNode {
    constructor(tagName) {
      super(1);
      this.tagName = String(tagName || "div").toUpperCase();
      this.attrs = new Map();
      this.listeners = new Map();
      this.classList = new MClassList();
      this._textContent = "";
      this._value = "";
      this.style = {};
    }
    set id(v) { this.setAttribute("id", v); }
    get id() { return this.getAttribute("id") || ""; }
    set className(v) {
      this.classList.set = new Set(String(v || "").split(/\s+/).filter(Boolean));
      this.attrs.set("class", String(v || ""));
    }
    get className() { return Array.from(this.classList.set).join(" "); }
    set textContent(v) {
      this._textContent = String(v ?? "");
      this.childNodes = [];
    }
    get textContent() {
      if (this.childNodes.length === 0) return this._textContent;
      return this.childNodes.map((c) => c.textContent || "").join("");
    }
    set value(v) { this._value = String(v ?? ""); }
    get value() { return this._value; }
    setAttribute(k, v) {
      if (k === "class") this.className = v;
      else this.attrs.set(k, String(v));
    }
    getAttribute(k) {
      if (k === "class") return this.attrs.has("class") ? this.className : null;
      return this.attrs.has(k) ? this.attrs.get(k) : null;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
    dispatchEvent(ev = {}) {
      const eventObj = { target: this, currentTarget: this, stopPropagation() {}, preventDefault() {}, ...ev };
      for (const fn of [...(this.listeners.get(ev.type) || [])]) fn(eventObj);
    }
    click() { this.dispatchEvent({ type: "click" }); }
    focus() {}
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (matchesSelector(cur, sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (matchesSelector(c, sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    getBoundingClientRect() {
      return this._rect || { left: 120, top: 680, right: 900, bottom: 740, width: 780, height: 60 };
    }
  }

  doc = {
    documentElement: new MEl("html"),
    head: new MEl("head"),
    body: new MEl("body"),
    listeners: new Map(),
    createElement: (tag) => new MEl(tag),
    querySelectorAll: (sel) => doc.documentElement.querySelectorAll(sel),
    querySelector: (sel) => doc.documentElement.querySelector(sel),
    getElementById: (id) => doc.querySelector("#" + id),
    addEventListener: (type, fn) => {
      if (!doc.listeners.has(type)) doc.listeners.set(type, new Set());
      doc.listeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => doc.listeners.get(type)?.delete(fn),
    dispatchEvent: (ev = {}) => {
      for (const fn of [...(doc.listeners.get(ev.type) || [])]) {
        fn({ target: doc.body, stopPropagation() {}, preventDefault() {}, ...ev });
      }
    },
  };
  doc.documentElement.append(doc.head, doc.body);
  return { doc, MEl };
}

test("E12-1: isolated GIT_INDEX_FILE checkpoint creation leaves real .git/index, staged area, HEAD and branch 100% unpolluted", () => {
  const repoDir = initTempGitRepo("agy-e12-zero-");
  const storeDir = makeTmpDir("agy-e12-store-");

  try {
    // Prepare user-staged edit + unstaged edit + untracked file to test strict isolation
    fs.writeFileSync(path.join(repoDir, "README.md"), "# E12 Repo\nstaged change\n", "utf8");
    runGit(repoDir, ["add", "README.md"]);
    fs.writeFileSync(path.join(repoDir, "src", "auth.js"), "export const v = 2;\n", "utf8");
    fs.writeFileSync(path.join(repoDir, "scratch-notes.txt"), "untracked note\n", "utf8");

    const beforeStatus = runGit(repoDir, ["status", "--porcelain"]);
    const beforeCached = runGit(repoDir, ["diff", "--cached"]);
    const beforeBranch = runGit(repoDir, ["symbolic-ref", "--short", "HEAD"]).trim();
    const beforeHead = runGit(repoDir, ["rev-parse", "HEAD"]).trim();
    const beforeIndexHash = sha256File(path.join(repoDir, ".git", "index"));

    const gitSt = getWorkspaceGitStatus(repoDir);
    assert.equal(gitSt.isGitRepo, true);
    assert.equal(gitSt.stagedCount, 1);
    assert.equal(gitSt.unstagedCount, 1);
    assert.equal(gitSt.untrackedCount, 1);
    assert.equal(gitSt.dirtyCount, 3);
    assert.ok(resolveGitRepoRoot(path.join(repoDir, "src")));

    const store = createGitCheckpointStore({ filePath: path.join(storeDir, "git-checkpoints.json") });
    const cpRes = store.createCheckpoint({
      repoDir,
      label: "before-jwt-refactor",
      turnIndex: 3,
      conversationId: "conv-e12",
    });

    assert.equal(cpRes.ok, true, cpRes.error);
    assert.equal(cpRes.checkpoint.label, "before-jwt-refactor");
    assert.equal(cpRes.checkpoint.turnIndex, 3);
    assert.ok(cpRes.checkpoint.refName.startsWith("refs/agy-checkpoints/cp-"));
    assert.ok(cpRes.checkpoint.changedFiles.some((f) => f.path === "src/auth.js"));
    assert.ok(cpRes.checkpoint.changedFiles.some((f) => f.path === "scratch-notes.txt"));

    // Assert ZERO pollution on real git state & .git/index binary hash!
    assert.equal(runGit(repoDir, ["status", "--porcelain"]), beforeStatus);
    assert.equal(runGit(repoDir, ["diff", "--cached"]), beforeCached);
    assert.equal(runGit(repoDir, ["symbolic-ref", "--short", "HEAD"]).trim(), beforeBranch);
    assert.equal(runGit(repoDir, ["rev-parse", "HEAD"]).trim(), beforeHead);
    assert.equal(sha256File(path.join(repoDir, ".git", "index")), beforeIndexHash);

    // Non-git temp dir fails gracefully
    const nonGit = store.createCheckpoint({ repoDir: storeDir, label: "nope" });
    assert.equal(nonGit.ok, false);
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
    fs.rmSync(storeDir, { recursive: true, force: true });
  }
});

test("E12-2: checkpoint previewDiff, auto-backed restoreCheckpoint (selective + full), path guard & deleteCheckpoint", () => {
  const repoDir = initTempGitRepo("agy-e12-rst-");
  const storeDir = makeTmpDir("agy-e12-rststore-");

  try {
    const store = createGitCheckpointStore({ filePath: path.join(storeDir, "git-checkpoints.json") });

    // State A: modify auth.js -> snapshot cpA
    fs.writeFileSync(path.join(repoDir, "src", "auth.js"), "export const v = 2; // cpA\n", "utf8");
    const cpA = store.createCheckpoint({ repoDir, label: "cpA" });
    assert.equal(cpA.ok, true);

    // State B: mutate both auth.js, README.md, and add new untracked keep.txt
    fs.writeFileSync(path.join(repoDir, "src", "auth.js"), "export const v = 99; // broken\n", "utf8");
    fs.writeFileSync(path.join(repoDir, "README.md"), "# Broken edit\n", "utf8");
    fs.writeFileSync(path.join(repoDir, "keep-untracked.txt"), "do-not-delete\n", "utf8");

    const diffRes = store.previewDiff(cpA.checkpoint.id);
    assert.equal(diffRes.ok, true);
    assert.ok(diffRes.vsCurrentStat.includes("src/auth.js"));
    assert.ok(diffRes.vsCurrentDiff.includes("export const v = 99"));

    // Reject path traversal
    assert.equal(sanitizeSafeRepoRelPath("../outside.txt"), "");
    assert.equal(sanitizeSafeRepoRelPath("/etc/passwd"), "");
    const badRestore = store.restoreCheckpoint(cpA.checkpoint.id, { files: ["../../evil.txt"] });
    assert.equal(badRestore.ok, false);

    // Selective restore ONLY src/auth.js -> README.md stays broken, auto-backup is created, keep-untracked intact
    const selRestore = store.restoreCheckpoint(cpA.checkpoint.id, {
      files: ["src/auth.js"],
      createBackup: true,
    });
    assert.equal(selRestore.ok, true, selRestore.error);
    assert.ok(selRestore.backupCheckpoint && selRestore.backupCheckpoint.autoGuard === true);
    assert.equal(fs.readFileSync(path.join(repoDir, "src", "auth.js"), "utf8"), "export const v = 2; // cpA\n");
    assert.equal(fs.readFileSync(path.join(repoDir, "README.md"), "utf8"), "# Broken edit\n");
    assert.equal(fs.readFileSync(path.join(repoDir, "keep-untracked.txt"), "utf8"), "do-not-delete\n");

    // Full restore reverts README.md back to cpA state too
    const fullRestore = store.restoreCheckpoint(cpA.checkpoint.id, { createBackup: false });
    assert.equal(fullRestore.ok, true);
    assert.equal(fs.readFileSync(path.join(repoDir, "README.md"), "utf8"), "# E12 Repo\nv1\n");

    // Persistence across store reload + clean deletion of ref & record
    const reloaded = createGitCheckpointStore({ filePath: path.join(storeDir, "git-checkpoints.json") });
    const hostSummary = reloaded.getHostSummaryCheckpoints(8);
    assert.ok(hostSummary.length >= 2);
    const delRes = reloaded.deleteCheckpoint(cpA.checkpoint.id);
    assert.equal(delRes.ok, true);
    assert.equal(reloaded.getCheckpoint(cpA.checkpoint.id), null);
    assert.throws(() => runGit(repoDir, ["rev-parse", "--verify", cpA.checkpoint.refName]));

    assert.equal(sanitizeCheckpointRecord({ label: "no-hash" }), null);
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
    fs.rmSync(storeDir, { recursive: true, force: true });
  }
});

test("E12-3: settings, workspace presets, theme-loader & host-controller sync Pro Workbench options", async () => {
  const tmpDir = makeTmpDir("agy-e12-cfg-");
  try {
    const settings = new DreamSkinSettings(path.join(tmpDir, "skin.json"));
    assert.equal(settings.get("proStatuslineEnabled"), false);
    assert.equal(settings.get("commandPaletteEnabled"), false);
    assert.equal(settings.get("gitCheckpointAutoEnabled"), false);

    // Claude Code Desktop enables Pro statusline + command palette, and restore brings back previous values
    const app = computePresetApplication("claude-code-desktop", {
      currentSkin: settings.getAll(),
      currentLabs: { composerGlowEnabled: true },
      currentHub: { catPetEnabled: true, hachimiPetEnabled: false },
    });
    assert.equal(app.ok, true);
    assert.equal(app.skinPatch.proStatuslineEnabled, false);
    assert.equal(app.skinPatch.commandPaletteEnabled, true);

    const restored = computePresetRestore({
      currentSkin: { ...settings.getAll(), ...app.skinPatch },
      currentLabs: { composerGlowEnabled: false },
      currentHub: { prePresetSnapshot: app.hubPatch.prePresetSnapshot },
    });
    assert.equal(restored.restored, true);
    assert.equal(restored.skinPatch.proStatuslineEnabled, false);
    assert.equal(restored.skinPatch.commandPaletteEnabled, false);
    assert.ok(WORKSPACE_PRESETS.some((p) => p.id === "claude-code-desktop" && p.skinPatch.commandPaletteEnabled === true && p.skinPatch.proStatuslineEnabled === false));

    const loader = new DreamSkinThemeLoader();
    const pl = loader.paramsPayload({
      enabled: true,
      proStatuslineEnabled: true,
      commandPaletteEnabled: true,
      gitCheckpointAutoEnabled: true,
    });
    assert.equal(pl.proStatuslineEnabled, true);
    assert.equal(pl.commandPaletteEnabled, true);
    assert.equal(pl.hiveEpoch3.proStatuslineEnabled, true);
    assert.equal(pl.hiveEpoch3.commandPaletteEnabled, true);

    const controller = new HostController(loader, () => {}, {
      getProWorkbenchContext: () => ({
        isGitRepo: true,
        branchName: "main",
        dirtyCount: 2,
        contextPercent: 42,
        activeWorkspacePreset: "claude-code-desktop",
        forkBranchCount: 3,
      }),
    });

    const evals = [];
    controller.client = {
      closed: false,
      evaluate: async (expr) => {
        evals.push(expr);
        return { installed: true, paletteOpen: true };
      },
    };
    await controller.syncHostEpoch3Runtimes({ epoch3: {} }, { proStatuslineEnabled: true, commandPaletteEnabled: true }, true, null);
    assert.ok(evals.some((s) => s.includes("__agyProWorkbenchV1") && s.includes("branchName") && s.includes("main")));

    const palRes = await controller.openHostCommandPalette(true);
    assert.equal(palRes.ok, true);
    assert.ok(evals.some((s) => s.includes("openPalette")));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("E12-4: pro-workbench-runtime.cjs renders statusline, opens Alt+K / Ctrl+Shift+K palette, filters & destroys cleanly", () => {
  assert.ok(DEFAULT_WORKBENCH_COMMANDS.length >= 10);
  const { doc, MEl } = createWorkbenchMockDom();
  const sent = [];

  const root = new MEl("div");
  root.id = "root";
  const composerBox = new MEl("div");
  composerBox.className = "composer-box";
  composerBox._rect = { left: 140, top: 690, right: 920, bottom: 760, width: 780, height: 70 };
  const drawerToggle = new MEl("button");
  drawerToggle.id = "agy-fork-tree-toggle";
  root.append(composerBox, drawerToggle);
  doc.body.appendChild(root);

  const gWindow = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 820,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    addEventListener: (t, fn) => doc.addEventListener(t, fn),
    removeEventListener: (t, fn) => doc.removeEventListener(t, fn),
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame() {},
    setTimeout,
    clearTimeout,
    JSON,
    Object,
    Array,
    Math,
    Number,
    String,
    Boolean,
    __agyToolsSend: (raw) => sent.push(JSON.parse(raw)),
  };
  gWindow.window = gWindow;
  gWindow.globalThis = gWindow;

  const script = buildHostProWorkbenchBootstrapScript({
    owner: "e12-test",
    statuslineEnabled: true,
    commandPaletteEnabled: true,
    isGitRepo: true,
    branchName: "feat/pro-workbench",
    dirtyCount: 4,
    contextPercent: 78,
    activeWorkspacePreset: "claude-code-desktop",
    forkBranchCount: 2,
    checkpoints: [{ id: "cp-1", label: "before-fix", branchName: "feat/pro-workbench" }],
    promptCards: [{ id: "p-1", title: "Review Diff", category: "Code", content: "Review all changed lines." }],
  });

  const ctx = vm.createContext(gWindow);
  const initialSt = vm.runInNewContext(script, ctx);
  assert.equal(initialSt.installed, true);
  assert.equal(initialSt.statuslineMounted, true);

  const statusBar = doc.getElementById("agy-pro-statusline");
  assert.ok(statusBar, "statusline must be mounted");
  assert.ok(statusBar.textContent.includes("feat/pro-workbench"));
  assert.ok(statusBar.textContent.includes("Ctx 78%"));
  assert.ok(statusBar.textContent.includes("Fork (2)"));
  assert.equal(statusBar.style.top, "654px"); // 690 - 36 above composer top

  // Alt+K toggles command palette open
  doc.dispatchEvent({ type: "keydown", key: "k", code: "KeyK", altKey: true });
  assert.ok(doc.getElementById("agy-cmd-palette"), "Alt+K must open command palette");
  const allRows = doc.querySelectorAll("#agy-cmd-palette-list .agy-cp-item");
  assert.ok(allRows.length >= DEFAULT_WORKBENCH_COMMANDS.length + 2);

  // Filter by typing into search box and press Enter
  const input = doc.getElementById("agy-cmd-palette-input");
  input.value = "worktree";
  input.dispatchEvent({ type: "input" });
  const filteredRows = doc.querySelectorAll("#agy-cmd-palette-list .agy-cp-item");
  assert.equal(filteredRows.length, 1);
  assert.equal(filteredRows[0].getAttribute("data-cmd-id"), "fork-worktree");

  input.dispatchEvent({ type: "keydown", key: "Enter" });
  assert.equal(doc.getElementById("agy-cmd-palette"), null, "Enter closes palette");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, "pro-command");
  assert.equal(sent[0].command, "fork-worktree");

  // Ctrl+Shift+K opens palette and Escape closes it
  doc.dispatchEvent({ type: "keydown", key: "K", code: "KeyK", ctrlKey: true, shiftKey: true });
  assert.ok(doc.getElementById("agy-cmd-palette"), "Ctrl+Shift+K must open command palette");
  doc.dispatchEvent({ type: "keydown", key: "Escape" });
  assert.equal(doc.getElementById("agy-cmd-palette"), null, "Escape must close palette");

  // Complete teardown on destroy()
  gWindow.__agyProWorkbenchV1.destroy();
  assert.equal(doc.getElementById("agy-pro-statusline"), null);
  assert.equal(doc.getElementById("agy-cmd-palette"), null);
  assert.equal(doc.getElementById("agy-cmd-palette-backdrop"), null);
  assert.equal(doc.getElementById("agy-pro-workbench-style"), null);
  assert.equal(gWindow.__agyProWorkbenchV1, undefined);

  // Keypress after destroy does nothing
  doc.dispatchEvent({ type: "keydown", key: "k", altKey: true });
  assert.equal(doc.getElementById("agy-cmd-palette"), null);
});

test("E12-5: v0.7.3 version synchronization across all 6 manifests, C# installer, Hub UI & CHANGELOG", () => {
  const pkgPaths = [
    "package.json",
    "Antigravity-Cat-Widget/package.json",
    "Antigravity-Dream-Skin/package.json",
    "Antigravity-Hachimi-Pet/src-app/package.json",
    "Antigravity-Hachimi-Pet/plugin/plugin.json",
    "Antigravity-Hachimi-Pet/plugin/app/package.json",
  ];
  for (const rel of pkgPaths) {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
    assert.equal(pkg.version, "0.7.3", `${rel} version must be 0.7.3`);
  }

  const startupCs = fs.readFileSync(path.join(ROOT, "tools", "installer", "StartupSettings.cs"), "utf8");
  assert.ok(startupCs.includes('"0.7.3"'));

  const indexHtml = fs.readFileSync(path.join(ROOT, "src-hub", "renderer", "index.html"), "utf8");
  assert.ok(indexHtml.includes('id="version-badge">v0.7.3</span>'));
  assert.ok(indexHtml.includes('id="updater-current-ver">v0.7.3</strong>'));

  const changelog = fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8");
  assert.ok(changelog.includes("## 0.7.3"));
});

test("E12-6: static redlines across all Epoch 12 files & preload sandbox isolation", () => {
  const preloadSrc = fs.readFileSync(path.join(ROOT, "src-hub", "preload.cjs"), "utf8");
  const reqMatches = [...preloadSrc.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
  assert.deepEqual(reqMatches, ["electron"], "sandbox:true preload may only require electron");

  const forbiddenHas = ":" + "has(";
  const forbiddenInnerText = ".inner" + "Text";
  const forbiddenKill = "task" + "kill";

  const checkedFiles = [
    "shared/git-checkpoint-store.cjs",
    "shared/workspace-presets.cjs",
    "Antigravity-Dream-Skin/src/host/pro-workbench-runtime.cjs",
    "Antigravity-Dream-Skin/src/domain/settings.cjs",
    "Antigravity-Dream-Skin/src/domain/theme-loader.cjs",
    "Antigravity-Dream-Skin/src/domain/host-controller.cjs",
    "src-hub/main.cjs",
    "src-hub/preload.cjs",
    "src-hub/renderer/style.css",
    "src-hub/renderer/renderer.cjs",
  ];
  for (const rel of checkedFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.equal(src.includes(forbiddenHas), false, `Forbidden relational selector in ${rel}`);
    assert.equal(src.includes(forbiddenKill), false, `Forbidden taskkill in ${rel}`);
    if (rel.startsWith("Antigravity-Dream-Skin/src/host/")) {
      assert.equal(src.includes(forbiddenInnerText), false, `Forbidden .innerText in ${rel}`);
    }
  }
});
