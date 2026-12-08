"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");

const {
  FORK_STRATEGIES,
  extractForkContext,
  buildForkSeedV2,
  createGitWorktreeForFork,
} = require(path.join(ROOT, "shared", "conversation-tools.cjs"));

const {
  VALID_FORK_NODE_STATUSES,
  sanitizeForkNode,
  createForkTreeStore,
} = require(path.join(ROOT, "shared", "fork-tree-store.cjs"));

const { DreamSkinThemeLoader } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "domain", "theme-loader.cjs"));
const { HostController } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "domain", "host-controller.cjs"));
const { installTheme } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "host", "theme.cjs"));

function makeTmpDir(prefix = "agy-e11-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function runGit(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function initTempGitRepo(prefix = "agy-e11-repo-") {
  const repoDir = makeTmpDir(prefix);
  runGit(repoDir, ["init"]);
  runGit(repoDir, ["config", "user.email", "test@antigravity.local"]);
  runGit(repoDir, ["config", "user.name", "Antigravity Test"]);
  fs.writeFileSync(path.join(repoDir, "README.md"), "# Temp Repo\ninitial line\n", "utf8");
  runGit(repoDir, ["add", "README.md"]);
  runGit(repoDir, ["commit", "-m", "init commit"]);
  return repoDir;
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
    get nextSibling() {
      if (!this.parentNode) return null;
      const list = this.parentNode.childNodes;
      const idx = list.indexOf(this);
      return idx >= 0 && idx + 1 < list.length ? list[idx + 1] : null;
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc || cur === doc?.documentElement || cur === doc?.body) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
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
    prepend(...nodes) {
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if (typeof n === "string") {
          const tn = new MNode(3);
          tn.textContent = n;
          tn.parentNode = this;
          this.childNodes.unshift(tn);
        } else if (n) {
          if (n.parentNode) n.remove();
          n.parentNode = this;
          this.childNodes.unshift(n);
        }
      }
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.childNodes.indexOf(this);
      if (idx >= 0) this.parentNode.childNodes.splice(idx, 1);
      this.parentNode = null;
    }
  }

  class MClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    add(...names) { for (const n of names) if (n) this.set.add(n); }
    remove(...names) { for (const n of names) this.set.delete(n); }
    contains(name) { return this.set.has(name); }
    toggle(name, force) {
      const want = force === undefined ? !this.set.has(name) : Boolean(force);
      if (want) this.set.add(name);
      else this.set.delete(name);
      return want;
    }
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
      const parts = part.trim().split(/\s+/).filter(Boolean);
      if (!parts.length) return false;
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
      this.classList = new MClassList(this);
      this._textContent = "";
      this._value = "";
      const styleMap = new Map();
      this.style = {
        setProperty: (k, v) => styleMap.set(k, String(v)),
        removeProperty: (k) => styleMap.delete(k),
        getPropertyValue: (k) => styleMap.get(k) || "",
        getPropertyPriority: () => "",
      };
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
    hasAttribute(k) { return this.getAttribute(k) !== null; }
    removeAttribute(k) {
      this.attrs.delete(k);
      if (k === "class") this.classList.set.clear();
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }
    dispatchEvent(ev = {}) {
      const eventObj = { target: this, currentTarget: this, stopPropagation() {}, preventDefault() {}, ...ev };
      const fns = [...(this.listeners.get(ev.type) || [])];
      for (const fn of fns) fn(eventObj);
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
    matches(sel) { return matchesSelector(this, sel); }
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
      return this._rect || { left: 40, top: 80, right: 640, bottom: 260, width: 600, height: 180 };
    }
  }

  doc = {
    nodeType: 9,
    documentElement: new MEl("html"),
    head: new MEl("head"),
    body: new MEl("body"),
    listeners: new Map(),
    createElement: (tag) => new MEl(tag),
    querySelectorAll: (sel) => {
      const list = [];
      if (matchesSelector(doc.documentElement, sel)) list.push(doc.documentElement);
      return list.concat(doc.documentElement.querySelectorAll(sel));
    },
    querySelector: (sel) => doc.querySelectorAll(sel)[0] || null,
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

test("E11-1: transcript-first extractForkContext aligns anchors across virtualized DOM & falls back cleanly", () => {
  const tmpAppData = makeTmpDir("agy-e11-tr-");
  try {
    const cid = "conv-e11-alpha";
    const logsDir = path.join(tmpAppData, "brain", cid, ".system_generated", "logs");
    fs.mkdirSync(logsDir, { recursive: true });
    const transcriptFile = path.join(logsDir, "transcript_full.jsonl");

    const lines = [
      JSON.stringify({
        type: "USER_INPUT",
        created_at: "2026-12-07T08:00:00Z",
        content: "<USER_REQUEST>Please audit login middleware for JWT expiry bugs.</USER_REQUEST>",
      }),
      JSON.stringify({
        type: "PLANNER_RESPONSE",
        content: "I found an off-by-one clock skew check in verifyJwtToken.",
        tool_calls: [
          { name: "read_file", arguments: { Path: "src/auth/jwt.js" } },
          { name: "edit_file", arguments: { Path: "src/auth/middleware.js" } },
        ],
      }),
      JSON.stringify({
        type: "USER_INPUT",
        created_at: "2026-12-07T08:02:00Z",
        content: "<USER_REQUEST>Now add unit tests for refresh token rotation.</USER_REQUEST>",
      }),
      JSON.stringify({
        type: "PLANNER_RESPONSE",
        content: "Added refresh token rotation coverage across expired and revoked cases.",
        tool_calls: [{ name: "write_file", arguments: { Path: "test/auth-rotation.test.js" } }],
      }),
      JSON.stringify({
        type: "USER_INPUT",
        created_at: "2026-12-07T08:05:00Z",
        content: "<USER_REQUEST>Check rate limiting next.</USER_REQUEST>",
      }),
    ];
    fs.writeFileSync(transcriptFile, lines.join("\n") + "\n", "utf8");

    // Simulate virtualized DOM where only the last 2 turns were visible when user clicked turn index 0
    const ctx = extractForkContext({
      appDataDirs: [tmpAppData],
      conversationId: cid,
      domTurns: [
        { role: "assistant", text: "Added refresh token rotation coverage across expired and revoked cases." },
        { role: "user", text: "Check rate limiting next." },
      ],
      turnIndex: 0,
      anchorText: "Added refresh token rotation coverage",
    });

    assert.equal(ctx.ok, true);
    assert.equal(ctx.source, "transcript");
    assert.equal(ctx.totalTurns, 5);
    assert.equal(ctx.resolvedTurnIndex, 3);
    assert.ok(ctx.touchedFiles.includes("src/auth/jwt.js"));
    assert.ok(ctx.touchedFiles.includes("src/auth/middleware.js"));
    assert.ok(ctx.touchedFiles.includes("test/auth-rotation.test.js"));

    // Fallback to DOM when no transcript dir contains files
    const emptyAppData = path.join(tmpAppData, "empty-appdata");
    fs.mkdirSync(emptyAppData, { recursive: true });
    const fallbackCtx = extractForkContext({
      appDataDirs: [emptyAppData],
      conversationId: "missing-cid",
      domTurns: [
        { role: "user", text: "DOM user turn" },
        { role: "assistant", text: "DOM assistant reply" },
      ],
      turnIndex: 1,
    });
    assert.equal(fallbackCtx.ok, true);
    assert.equal(fallbackCtx.source, "dom");
    assert.equal(fallbackCtx.resolvedTurnIndex, 1);
    assert.equal(fallbackCtx.turns.length, 2);
  } finally {
    fs.rmSync(tmpAppData, { recursive: true, force: true });
  }
});

test("E11-2: buildForkSeedV2 supports 3 strategies and compact-checkpoint saves tokens", () => {
  assert.deepEqual(FORK_STRATEGIES, ["verbatim", "compact-checkpoint", "worktree"]);

  const longTurns = [];
  for (let i = 0; i < 10; i++) {
    longTurns.push({
      role: "user",
      text: `Step ${i + 1} request: refactor module-${i} and verify backward compatibility `.repeat(8),
    });
    longTurns.push({
      role: "assistant",
      text: `Step ${i + 1} result: updated src/mod-${i}.js and verified assertions `.repeat(10),
      touchedFiles: [`src/mod-${i}.js`],
    });
  }

  const verbatimRes = buildForkSeedV2({
    turns: longTurns,
    forkIndex: longTurns.length - 1,
    strategy: "verbatim",
    label: "full-inherit",
    touchedFiles: ["src/mod-0.js", "src/mod-9.js"],
    source: "transcript",
  });
  const compactRes = buildForkSeedV2({
    turns: longTurns,
    forkIndex: longTurns.length - 1,
    strategy: "compact-checkpoint",
    label: "slim-checkpoint",
    touchedFiles: ["src/mod-0.js", "src/mod-9.js"],
    source: "transcript",
  });
  const wtRes = buildForkSeedV2({
    turns: longTurns,
    forkIndex: 5,
    strategy: "worktree",
    label: "fix-auth",
    branchName: "fork/fix-auth-1234",
    worktreePath: "C:\\temp\\wt\\fork-fix-auth-1234",
    gitSummary: " M src/mod-2.js",
    touchedFiles: ["src/mod-2.js"],
    source: "transcript",
  });

  assert.equal(verbatimRes.ok, true);
  assert.equal(verbatimRes.strategy, "verbatim");
  assert.equal(verbatimRes.turnCount, 20);

  assert.equal(compactRes.ok, true);
  assert.equal(compactRes.strategy, "compact-checkpoint");
  assert.ok(compactRes.charCount < verbatimRes.charCount, "compact-checkpoint should be shorter than verbatim");
  assert.ok(compactRes.estimatedTokens < verbatimRes.estimatedTokens, "compact-checkpoint tokens < verbatim");
  assert.ok(compactRes.savedPercent > 0, "compact-checkpoint should report savedPercent > 0");
  assert.ok(compactRes.seedPrompt.includes("compact-checkpoint"));

  assert.equal(wtRes.ok, true);
  assert.equal(wtRes.strategy, "worktree");
  assert.equal(wtRes.turnCount, 6);
  assert.ok(wtRes.seedPrompt.includes("fork/fix-auth-1234"));
  assert.ok(wtRes.seedPrompt.includes("src/mod-2.js"));
});

test("E11-3: fork-tree-store persists hierarchy & manages real Git Worktree inspect/diff/cleanup", () => {
  assert.deepEqual(VALID_FORK_NODE_STATUSES, ["active", "merged", "archived"]);
  const tmpDir = makeTmpDir("agy-e11-ft-");
  const repoDir = initTempGitRepo("agy-e11-git-");
  let createdWtPath = "";

  try {
    const storeFile = path.join(tmpDir, "fork-tree.json");
    const store = createForkTreeStore({ filePath: storeFile });

    const rootRec = store.recordFork({
      id: "node-root",
      label: "auth-audit",
      strategy: "verbatim",
      source: "transcript",
      turnIndex: 4,
      totalTurns: 6,
      estimatedTokens: 900,
      seedPrompt: "Seed prompt for auth-audit",
    });
    assert.equal(rootRec.ok, true);

    const wt = createGitWorktreeForFork({ repoDir, label: "wt-feature" });
    assert.equal(wt.ok, true, wt.error || "worktree creation must succeed");
    createdWtPath = wt.worktreePath;
    assert.ok(fs.existsSync(createdWtPath));

    // Modify file only inside isolated worktree; main repo must remain untouched
    fs.writeFileSync(path.join(createdWtPath, "README.md"), "# Temp Repo\nworktree branch change\n", "utf8");
    assert.equal(runGit(repoDir, ["status", "--short"]).trim(), "");

    const childRec = store.recordFork({
      id: "node-wt",
      parentNodeId: "node-root",
      label: "wt-feature",
      strategy: "worktree",
      source: "transcript",
      turnIndex: 4,
      totalTurns: 6,
      estimatedTokens: 650,
      repoRoot: wt.repoRoot,
      branchName: wt.branchName,
      worktreePath: wt.worktreePath,
      touchedFiles: ["README.md"],
      seedPrompt: "Seed prompt for wt-feature",
    });
    assert.equal(childRec.ok, true);

    const inspectRes = store.inspectWorktree("node-wt");
    assert.equal(inspectRes.ok, true);
    assert.equal(inspectRes.dirtyCount, 1);

    const diffRes = store.previewMergeDiff("node-wt");
    assert.equal(diffRes.ok, true);
    assert.ok(diffRes.statusShort.includes("README.md"));
    assert.ok(diffRes.diffStat.includes("README.md"));

    // Reload from disk to verify persistence & hierarchy
    const reloaded = createForkTreeStore({ filePath: storeFile });
    const snap = reloaded.getTreeSnapshot();
    assert.equal(snap.totalCount, 2);
    assert.equal(snap.activeCount, 2);
    assert.equal(snap.worktreeCount, 1);
    assert.equal(snap.roots.length, 1);
    assert.equal(snap.roots[0].children.length, 1);
    assert.equal(snap.roots[0].children[0].id, "node-wt");

    const hostSummary = reloaded.getHostSummaryNodes(10);
    assert.equal(hostSummary.length, 2);

    // Deleting parent reparents child to root
    const grandChild = reloaded.recordFork({
      id: "node-grandchild",
      parentNodeId: "node-root",
      label: "grandchild",
      strategy: "compact-checkpoint",
      savedPercent: 45,
      seedPrompt: "Grandchild seed",
    });
    assert.equal(grandChild.ok, true);

    const delRes = reloaded.deleteNode("node-root");
    assert.equal(delRes.ok, true);
    assert.equal(reloaded.getNode("node-grandchild").parentNodeId, "");

    // Clean up real git worktree & verify archived status
    const cleanRes = reloaded.cleanupWorktree("node-wt");
    assert.equal(cleanRes.ok, true, cleanRes.error || "cleanupWorktree should succeed");
    assert.equal(fs.existsSync(createdWtPath), false);
    createdWtPath = "";
    assert.equal(reloaded.getNode("node-wt").status, "archived");
    assert.equal(reloaded.getNode("node-wt").worktreePath, "");

    assert.equal(sanitizeForkNode({ label: "bad", status: "unknown" }).status, "active");
  } finally {
    if (createdWtPath && fs.existsSync(createdWtPath)) {
      try { runGit(repoDir, ["worktree", "remove", "--force", createdWtPath]); } catch {}
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("E11-4: theme-loader and host-controller forward forkTreeNodes & support reseedPromptToHost", async () => {
  const loader = new DreamSkinThemeLoader();
  const sampleNodes = [
    { id: "n1", label: "fix-auth", strategy: "worktree", branchName: "fork/fix-auth-1" },
    { id: "n2", label: "slim-plan", strategy: "compact-checkpoint", savedPercent: 52 },
  ];
  const p = loader.payload(
    {
      enabled: true,
      forkChatEnabled: true,
    },
    {
      forkTreeNodes: sampleNodes,
    },
  );
  assert.equal(p.forkChatEnabled, true);
  assert.equal(p.forkTreeNodes.length, 2);
  assert.equal(p.forkTreeNodes[0].branchName, "fork/fix-auth-1");

  const pp = loader.paramsPayload(
    {
      enabled: true,
      forkChatEnabled: true,
    },
    {
      forkTreeNodes: sampleNodes,
    },
  );
  assert.equal(pp.forkTreeNodes.length, 2);

  const controller = new HostController({
    loader,
    getSettings: () => ({ enabled: true, forkChatEnabled: true }),
    getForkTreeSummaryNodes: () => sampleNodes,
  });

  // Inject mock CDP client to verify reseedPromptToHost invocation
  let evaluatedExpr = "";
  controller.client = {
    closed: false,
    evaluate: async (expr) => {
      evaluatedExpr = expr;
      return { ok: true, method: "direct" };
    },
  };
  const res = await controller.reseedPromptToHost("Restored branch prompt");
  assert.equal(res.ok, true);
  assert.ok(evaluatedExpr.includes("startNewChatAndSeed"));
  assert.ok(evaluatedExpr.includes("Restored branch prompt"));

  controller.client.closed = true;
  const offRes = await controller.reseedPromptToHost("Offline branch prompt");
  assert.equal(offRes.ok, false);
  assert.equal(offRes.disconnected, true);
});

test("E11-5: host theme.cjs renders Fork popover & Branch Tree drawer and removes everything on destroy()", async () => {
  const { doc, MEl } = createHostMockDom();
  const dispatchedActions = [];
  const rootApp = new MEl("div");
  rootApp.id = "root";
  rootApp.className = "agy-sheet";
  rootApp._rect = { left: 0, top: 0, right: 1280, bottom: 820, width: 1280, height: 820 };

  const userTurn = new MEl("div");
  userTurn.setAttribute("data-testid", "conversation-turn");
  userTurn.textContent = "Refactor auth service";

  const asstTurn = new MEl("div");
  asstTurn.setAttribute("data-testid", "assistant-message");
  asstTurn.setAttribute("data-message-author-role", "assistant");
  asstTurn.textContent = "I have refactored token verification and updated tests.";

  const composer = new MEl("div");
  composer.setAttribute("contenteditable", "true");
  composer.setAttribute("role", "textbox");
  rootApp.append(userTurn, asstTurn, composer);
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
    __agyToolsSend: (raw) => dispatchedActions.push(JSON.parse(raw)),
  };
  gWindow.window = gWindow;
  gWindow.globalThis = gWindow;

  const sandbox = vm.createContext(gWindow);
  const runInstallTheme = vm.runInNewContext("(" + installTheme.toString() + ")", sandbox);
  const loader = new DreamSkinThemeLoader();
  const baseCfg = loader.payload(
    {
      enabled: true,
      wallpaperEnabled: false,
      forkChatEnabled: true,
    },
    {
      forkTreeNodes: [
        { id: "n-1", label: "jwt-hotfix", strategy: "worktree", branchName: "fork/jwt-hotfix", worktreePath: "C:\\tmp\\wt", status: "active" },
      ],
    },
  );

  const st = await runInstallTheme({ ...baseCfg, skinEnabled: true, owner: "e11-test" });
  assert.equal(st.applied, true);

  const forkBtns = doc.querySelectorAll(".agy-fork-turn-btn");
  assert.ok(forkBtns.length >= 1, "should render fork button on assistant turn");

  // Open popover and trigger fork-chat action
  forkBtns[0].click();
  const pop = doc.getElementById("agy-fork-popover");
  assert.ok(pop, "clicking fork button opens #agy-fork-popover");
  const stratBtns = pop.querySelectorAll(".agy-fp-strat");
  assert.equal(stratBtns.length, 3, "popover should offer 3 fork strategies");
  stratBtns[1].click(); // compact-checkpoint
  const labelInput = pop.querySelector(".agy-fp-input");
  labelInput.value = "checkpoint-alpha";
  pop.querySelector(".agy-fp-submit").click();

  assert.equal(dispatchedActions.length, 1);
  assert.equal(dispatchedActions[0].type, "fork-chat");
  assert.equal(dispatchedActions[0].strategy, "compact-checkpoint");
  assert.equal(dispatchedActions[0].label, "checkpoint-alpha");
  assert.equal(doc.getElementById("agy-fork-popover"), null, "popover closes after submit");

  // Toggle Branch Tree drawer and emit fork-tree-action
  const toggle = doc.getElementById("agy-fork-tree-toggle");
  assert.ok(toggle, "toggle pill should be mounted");
  assert.ok(toggle.textContent.includes("(1)"));
  toggle.click();
  const drawer = doc.getElementById("agy-fork-tree-drawer");
  assert.ok(drawer, "clicking toggle opens #agy-fork-tree-drawer");
  const reseedBtn = drawer.querySelectorAll(".agy-ft-btn").find((b) => b.textContent.includes("填入"));
  assert.ok(reseedBtn);
  reseedBtn.click();
  assert.equal(dispatchedActions[1].type, "fork-tree-action");
  assert.equal(dispatchedActions[1].action, "reseed");
  assert.equal(dispatchedActions[1].nodeId, "n-1");

  // Escape closes popover when open
  forkBtns[0].click();
  assert.ok(doc.getElementById("agy-fork-popover"));
  doc.dispatchEvent({ type: "keydown", key: "Escape" });
  assert.equal(doc.getElementById("agy-fork-popover"), null);

  // Full cleanup on destroy()
  gWindow.__agyDreamSkinV2.destroy();
  assert.equal(doc.getElementById("agy-fork-popover"), null);
  assert.equal(doc.getElementById("agy-fork-tree-toggle"), null);
  assert.equal(doc.getElementById("agy-fork-tree-drawer"), null);
  assert.equal(doc.querySelectorAll(".agy-fork-turn-btn").length, 0);
});

test("E11-6: static redlines, 0.7.3 lock, preload safety, and zero forbidden APIs", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.version, "0.7.3");

  const preloadSrc = fs.readFileSync(path.join(ROOT, "src-hub", "preload.cjs"), "utf8");
  const reqMatches = [...preloadSrc.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
  assert.deepEqual(reqMatches, ["electron"], "sandbox:true preload may only require electron");

  const forbiddenHas = ":" + "has(";
  const forbiddenInnerText = ".inner" + "Text";
  const forbiddenKill = "task" + "kill";

  const checkedFiles = [
    "shared/conversation-tools.cjs",
    "shared/fork-tree-store.cjs",
    "Antigravity-Dream-Skin/src/domain/theme-loader.cjs",
    "Antigravity-Dream-Skin/src/domain/host-controller.cjs",
    "Antigravity-Dream-Skin/src/host/theme.cjs",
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
  const indexHtml = fs.readFileSync(path.join(ROOT, "src-hub", "renderer", "index.html"), "utf8");
  const styleBlocks = [...indexHtml.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  assert.equal(styleBlocks.includes(forbiddenHas), false, "Forbidden relational selector in inline <style> of index.html");
});
