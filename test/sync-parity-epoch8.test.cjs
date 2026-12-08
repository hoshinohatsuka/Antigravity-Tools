"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

const {
  estimateTokenCount,
  buildForkSeedPrompt,
  createGitWorktreeForFork,
  removeGitWorktree,
  buildEnhancedCompactPlan,
} = require(path.join(ROOT, "shared/conversation-tools.cjs"));

const {
  PERF_MARKS,
  applySourceAnchorPatches,
  checkUpdateDrift,
  getPerfAsarStatus,
  applyPerfAsarPatches,
  restorePerfAsarPatches,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/perf-asar-patcher.cjs"));

const {
  AsarArchive,
  ELECTRON_FUSE_SENTINEL,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/asar-patcher.cjs"));

const {
  VALID_BYOK_VOICES,
  DEFAULT_BYOK_MODEL,
  maskApiKey,
  validateGeminiApiKeyFormat,
  buildGeminiLiveWsConfig,
  HorizonByokStore,
} = require(path.join(ROOT, "shared/horizon-byok-store.cjs"));

const {
  HORIZON_ORB_PALETTES,
  generateWatercolorNoisePixels,
  computeOrbSupersampleSize,
  synthesizeHorizonCueSpec,
  buildHostHorizonOrbBootstrapScript,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/horizon-orb-runtime.cjs"));

const {
  BUILTIN_CATGIRL_MEMES,
  parseMemeCaptionFromText,
  extractMemeMatchesFromSegments,
  matchMemeEntry,
  buildHostMemeBootstrapScript,
} = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/host-meme-runtime.cjs"));

const { LoopbackMediaServer } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/media-server.cjs"));

const {
  INTIMACY_MILESTONES,
  TRIVIEW_GALLERY,
  ACHIEVEMENT_CATALOG,
  resolveIntimacyLevel,
  evaluateAchievements,
  HiveAchievementStore,
} = require(path.join(ROOT, "shared/gemineko-achievements.cjs"));

const { DreamSkinSettings } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/settings.cjs"));
const { DreamSkinThemeLoader } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/domain/theme-loader.cjs"));
const { installTheme } = require(path.join(ROOT, "Antigravity-Dream-Skin/src/host/theme.cjs"));
const {
  captureHostProfile,
  countActiveHostFeatures,
  mergeRestoredProfile,
} = require(path.join(ROOT, "src-hub/migration.cjs"));

function createLightMockDom() {
  class MockNode {
    constructor(nodeType) {
      this.nodeType = nodeType;
      this.parentNode = null;
      this.childNodes = [];
    }
    get children() {
      return this.childNodes.filter((c) => c.nodeType === 1);
    }
    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc || cur === doc.documentElement) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    get nextSibling() {
      if (!this.parentNode) return null;
      const arr = this.parentNode.childNodes;
      const idx = arr.indexOf(this);
      return idx >= 0 && idx + 1 < arr.length ? arr[idx + 1] : null;
    }
    appendChild(child) {
      if (!child) return child;
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    append(...nodes) {
      for (const n of nodes) {
        this.appendChild(typeof n === "string" ? new MockText(n) : n);
      }
    }
    prepend(...nodes) {
      for (let idx = nodes.length - 1; idx >= 0; idx -= 1) {
        const raw = nodes[idx];
        const child = typeof raw === "string" ? new MockText(raw) : raw;
        if (!child) continue;
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        this.childNodes.unshift(child);
      }
    }
    insertBefore(newNode, refNode) {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      const idx = this.childNodes.indexOf(refNode);
      if (idx === -1) return this.appendChild(newNode);
      newNode.parentNode = this;
      this.childNodes.splice(idx, 0, newNode);
      return newNode;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }
  }

  class MockText extends MockNode {
    constructor(val) {
      super(3);
      this.nodeValue = String(val || "");
    }
    get textContent() {
      return this.nodeValue;
    }
    set textContent(v) {
      this.nodeValue = String(v || "");
    }
  }

  class MockClassList {
    constructor(el) {
      this.el = el;
      this.set = new Set();
    }
    add(...cls) {
      for (const c of cls) if (c) this.set.add(c);
    }
    remove(...cls) {
      for (const c of cls) this.set.delete(c);
    }
    contains(c) {
      return this.set.has(c);
    }
    toggle(c, force) {
      if (force === true) this.set.add(c);
      else if (force === false) this.set.delete(c);
      else if (this.set.has(c)) this.set.delete(c);
      else this.set.add(c);
    }
  }

  class MockElement extends MockNode {
    constructor(tagName) {
      super(1);
      this.tagName = String(tagName || "DIV").toUpperCase();
      this.attrs = {};
      this.style = {
        cssText: "",
        getPropertyValue(k) {
          return this[k] || "";
        },
        getPropertyPriority() {
          return "";
        },
        setProperty(k, v) {
          this[k] = v;
        },
        removeProperty(k) {
          delete this[k];
        },
      };
      this.classList = new MockClassList(this);
      this.listeners = {};
      this.value = "";
      this.width = 0;
      this.height = 0;
    }
    focus() {}
    blur() {}
    get id() {
      return this.attrs.id || "";
    }
    set id(v) {
      this.attrs.id = String(v);
    }
    get className() {
      return Array.from(this.classList.set).join(" ");
    }
    set className(v) {
      this.classList.set = new Set(String(v || "").split(/\s+/).filter(Boolean));
    }
    setAttribute(k, v) {
      const sv = String(v);
      this.attrs[k] = sv;
      if (k === "class") this.className = sv;
    }
    getAttribute(k) {
      return k in this.attrs ? this.attrs[k] : null;
    }
    hasAttribute(k) {
      return k in this.attrs;
    }
    removeAttribute(k) {
      delete this.attrs[k];
    }
    addEventListener(ev, fn) {
      if (!this.listeners[ev]) this.listeners[ev] = [];
      this.listeners[ev].push(fn);
    }
    removeEventListener(ev, fn) {
      if (!this.listeners[ev]) return;
      this.listeners[ev] = this.listeners[ev].filter((f) => f !== fn);
    }
    dispatchEvent(ev) {
      const list = this.listeners[ev?.type] || [];
      for (const fn of list) fn(ev);
      if (ev?.type === "click" && typeof this.onclick === "function") this.onclick(ev);
    }
    click() {
      this.dispatchEvent({ type: "click", target: this, preventDefault() {}, stopPropagation() {} });
    }
    get textContent() {
      return this.childNodes.map((c) => c.textContent || "").join("");
    }
    set textContent(v) {
      this.childNodes.slice().forEach((c) => this.removeChild(c));
      if (v !== null && v !== undefined && String(v) !== "") {
        this.appendChild(new MockText(String(v)));
      }
    }
    set innerHTML(v) {
      this.childNodes.slice().forEach((c) => this.removeChild(c));
      if (String(v || "").trim()) {
        this.appendChild(new MockText(String(v)));
      }
    }
    get innerHTML() {
      return this.textContent;
    }
    getContext(kind) {
      if (kind === "webgl2") return null;
      if (kind === "2d") {
        return {
          clearRect() {},
          save() {},
          restore() {},
          beginPath() {},
          arc() {},
          fill() {},
          createRadialGradient() {
            return { addColorStop() {} };
          },
        };
      }
      return null;
    }
    getBoundingClientRect() {
      return { left: 100, top: 680, right: 800, bottom: 760, width: 700, height: 80 };
    }
    matches(sel) {
      const parts = String(sel || "").split(",").map((s) => s.trim()).filter(Boolean);
      return parts.some((p) => {
        const lastToken = p.split(/\s+/).pop() || p;
        if (lastToken.startsWith("#")) return this.id === lastToken.slice(1);
        if (lastToken.startsWith(".")) return this.classList.contains(lastToken.slice(1));
        const attrMatch = /^([a-z0-9_-]*)\[([^=\]*~^$]+)(?:(\*?)=["']?([^"'\]]*)["']?)?\]$/i.exec(lastToken);
        if (attrMatch) {
          if (attrMatch[1] && this.tagName !== attrMatch[1].toUpperCase()) return false;
          const val = this.getAttribute(attrMatch[2]);
          if (!attrMatch[3] && attrMatch[4] === undefined) return val !== null;
          if (attrMatch[3] === "*") return String(val || "").toLowerCase().includes(String(attrMatch[4] || "").toLowerCase());
          return String(val || "") === String(attrMatch[4] || "");
        }
        const tagPart = lastToken.replace(/\..*$/, "");
        if (tagPart && this.tagName !== tagPart.toUpperCase()) return false;
        if (lastToken.includes(".")) {
          const cls = lastToken.split(".")[1];
          if (!this.classList.contains(cls)) return false;
        }
        return true;
      });
    }
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (cur.matches(sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.childNodes) {
          if (c.nodeType === 1) {
            if (c.matches(sel)) out.push(c);
            walk(c);
          }
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
  }

  const doc = {
    readyState: "complete",
    hidden: false,
    documentElement: null,
    head: null,
    body: null,
    listeners: {},
    createElement(tag) {
      return new MockElement(tag);
    },
    createElementNS(_ns, tag) {
      return new MockElement(tag);
    },
    createTextNode(t) {
      return new MockText(t);
    },
    getElementById(id) {
      return this.documentElement.querySelector("#" + id);
    },
    querySelectorAll(sel) {
      return this.documentElement.querySelectorAll(sel);
    },
    querySelector(sel) {
      return this.documentElement.querySelector(sel);
    },
    addEventListener(ev, fn) {
      if (!this.listeners[ev]) this.listeners[ev] = [];
      this.listeners[ev].push(fn);
    },
    removeEventListener(ev, fn) {
      if (!this.listeners[ev]) return;
      this.listeners[ev] = this.listeners[ev].filter((f) => f !== fn);
    },
  };
  doc.documentElement = new MockElement("HTML");
  doc.documentElement.parentNode = doc;
  doc.head = new MockElement("HEAD");
  doc.body = new MockElement("BODY");
  doc.documentElement.append(doc.head, doc.body);

  return { doc, MockElement, MockText };
}

function httpGetRaw(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ statusCode: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
  });
}

// ---------- 1. Conversation Power Tools (Pure CDP + Real Git Worktree) ----------

test("E8-1: conversation-tools Fork Chat seed truncation, slicing, Enhanced /compact, and real Git worktree lifecycle", () => {
  assert.ok(estimateTokenCount("你好 world test") > 3);

  const emptyFork = buildForkSeedPrompt([]);
  assert.equal(emptyFork.ok, false);

  const turns = [
    { role: "user", text: "第一步需求说明：" + "alpha ".repeat(120) },
    { role: "assistant", text: "已修改 theme.cjs", toolCalls: [{ name: "edit_file" }] },
    { role: "user", text: "第二步继续追加大量内容：" + "beta ".repeat(500) },
    { role: "assistant", text: "不应该被包含在分叉第 2 轮的结果里" },
  ];

  const sliced = buildForkSeedPrompt(turns, 1, {
    title: "Refactor Theme",
    branchName: "fork/chat-abc123",
    worktreePath: "/tmp/wt-abc123",
  });
  assert.equal(sliced.ok, true);
  assert.equal(sliced.turnCount, 2);
  assert.equal(sliced.totalTurns, 4);
  assert.match(sliced.seedPrompt, /Refactor Theme/);
  assert.match(sliced.seedPrompt, /fork\/chat-abc123/);
  assert.match(sliced.seedPrompt, /edit_file/);
  assert.doesNotMatch(sliced.seedPrompt, /不应该被包含/);

  const longTurns = Array.from({ length: 12 }, (_, i) => ({
    role: i % 2 === 0 ? "user" : "assistant",
    text: `Turn-${i}-` + "payload ".repeat(400),
  }));
  const truncRes = buildForkSeedPrompt(longTurns, -1, { maxChars: 3000 });
  assert.equal(truncRes.ok, true);
  assert.equal(truncRes.truncated, true);
  assert.ok(truncRes.charCount <= 3000);

  const compactPlan = buildEnhancedCompactPlan(turns, { focusNote: "只保留测试结论" });
  assert.equal(compactPlan.ok, true);
  assert.ok(compactPlan.compactPrompt.startsWith("/compact\n"));
  assert.match(compactPlan.compactPrompt, /只保留测试结论/);
  assert.ok(compactPlan.currentTokens > compactPlan.projectedTokens);
  assert.ok(compactPlan.savedPercent > 0);

  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e8-wt-"));
  const repoDir = path.join(tmpBase, "demo-repo");
  try {
    fs.mkdirSync(repoDir, { recursive: true });
    execFileSync("git", ["init"], { cwd: repoDir, stdio: "pipe", windowsHide: true });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: repoDir, stdio: "pipe", windowsHide: true });
    execFileSync("git", ["config", "user.name", "TestBot"], { cwd: repoDir, stdio: "pipe", windowsHide: true });
    fs.writeFileSync(path.join(repoDir, "README.md"), "# demo\n", "utf8");
    execFileSync("git", ["add", "README.md"], { cwd: repoDir, stdio: "pipe", windowsHide: true });
    execFileSync("git", ["commit", "-m", "init"], { cwd: repoDir, stdio: "pipe", windowsHide: true });

    const wt = createGitWorktreeForFork({ repoDir, label: "E8 Feature" });
    assert.equal(wt.ok, true, wt.error);
    assert.ok(wt.branchName.startsWith("fork/e8-feature-"));
    assert.equal(fs.existsSync(path.join(wt.worktreePath, "README.md")), true);

    const rm = removeGitWorktree({ repoDir, worktreePath: wt.worktreePath, branchName: wt.branchName });
    assert.equal(rm.ok, true, rm.error);
    assert.equal(fs.existsSync(wt.worktreePath), false);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

// ---------- 2. Opt-in app.asar Perf Patches + Guardian + Integrity Lock ----------

test("E8-2: perf-asar-patcher enforces consent, fuse lock, .bak preservation, drift check, and lossless restore", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e8-asar-"));
  try {
    const resDir = path.join(tmpDir, "resources");
    fs.mkdirSync(resDir, { recursive: true });
    const asarPath = path.join(resDir, "app.asar");
    const bakPath = path.join(resDir, "app.asar.bak");
    const manifestPath = path.join(tmpDir, "guardian.json");
    const exeName = process.platform === "win32" ? "Antigravity.exe" : (process.platform === "darwin" ? "Antigravity" : "antigravity");
    const exePath = path.join(tmpDir, exeName);

    const thirdPartyMain = [
      "const hostCore = 1;",
      "'__ANTIGRAVITY_CHINESE_LOCALIZATION_START__';",
      'globalThis.__L10N_KEEP__ = "kept";',
      "'__ANTIGRAVITY_CHINESE_LOCALIZATION_END__';",
    ].join("\n");
    const basePreload = "const preloadCore = 2;\n";

    AsarArchive.createArchive(asarPath, {
      "package.json": JSON.stringify({ name: "mock-host", main: "dist/main.js" }),
      "dist/main.js": thirdPartyMain,
      "dist/preload.js": basePreload,
    });
    const origBytes = fs.readFileSync(asarPath);

    // 1. Rejects without confirmed: true
    const noConsent = applyPerfAsarPatches({ resourcesDir: resDir, manifestPath, features: { coldBootCache: true } });
    assert.equal(noConsent.ok, false);
    assert.equal(noConsent.requiresConfirmation, true);
    assert.equal(fs.readFileSync(asarPath).equals(origBytes), true);

    // 2. Rejects when Electron ASAR integrity fuse is locked
    const lockedExe = Buffer.concat([
      Buffer.from("MZ\x00\x00ElectronAsar", "utf8"),
      Buffer.from(ELECTRON_FUSE_SENTINEL, "ascii"),
      Buffer.from([1, 6, 0x30, 0x30, 0x30, 0x30, 0x31, 0x30]),
      Buffer.from("TAIL", "ascii"),
    ]);
    fs.writeFileSync(exePath, lockedExe);
    const fuseBlocked = applyPerfAsarPatches({
      resourcesDir: resDir,
      exePath,
      manifestPath,
      confirmed: true,
      features: { coldBootCache: true },
    });
    assert.equal(fuseBlocked.ok, false);
    assert.equal(fuseBlocked.blockedByIntegrityLock, true);

    // Unlock fuse
    const unlockedExe = Buffer.from(lockedExe);
    unlockedExe[unlockedExe.indexOf(Buffer.from(ELECTRON_FUSE_SENTINEL, "ascii")) + ELECTRON_FUSE_SENTINEL.length + 2 + 4] = 0x30;
    fs.writeFileSync(exePath, unlockedExe);

    // 3. Apply all 3 perf patches
    const appRes = applyPerfAsarPatches({
      resourcesDir: resDir,
      exePath,
      manifestPath,
      confirmed: true,
      features: { coldBootCache: true, preExecScheduler: true, updateGuardian: true },
    });
    assert.equal(appRes.ok, true, appRes.error);
    assert.equal(fs.existsSync(bakPath), true);
    assert.equal(fs.readFileSync(bakPath).equals(origBytes), true);
    assert.equal(appRes.status.patches.coldBootCache, true);
    assert.equal(appRes.status.patches.preExecScheduler, true);
    assert.equal(appRes.status.patches.updateGuardian, true);

    const patchedMain = AsarArchive.readFile(asarPath, "dist/main.js").toString("utf8");
    const patchedPreload = AsarArchive.readFile(asarPath, "dist/preload.js").toString("utf8");
    assert.match(patchedMain, /__ANTIGRAVITY_CHINESE_LOCALIZATION_START__/);
    assert.doesNotThrow(() => new vm.Script(patchedMain));
    assert.doesNotThrow(() => new vm.Script(patchedPreload));

    // 4. Update guardian drift check
    const noDrift = checkUpdateDrift({ resourcesDir: resDir, manifestPath });
    assert.equal(noDrift.armed, true);
    assert.equal(noDrift.driftDetected, false);

    // Simulate Antigravity overwrite
    AsarArchive.createArchive(asarPath, {
      "package.json": JSON.stringify({ name: "mock-host", main: "dist/main.js" }),
      "dist/main.js": "console.log('updated');\n",
      "dist/preload.js": basePreload,
    });
    const drifted = checkUpdateDrift({ resourcesDir: resDir, manifestPath });
    assert.equal(drifted.armed, true);
    assert.equal(drifted.driftDetected, true);

    // 5. Re-apply then restore cleanly
    applyPerfAsarPatches({
      resourcesDir: resDir,
      exePath,
      manifestPath,
      confirmed: true,
      features: { coldBootCache: true, preExecScheduler: true, updateGuardian: true },
    });
    const rest = restorePerfAsarPatches({ resourcesDir: resDir, manifestPath });
    assert.equal(rest.ok, true);
    assert.equal(rest.status.anyPatched, false);
    assert.equal(fs.existsSync(manifestPath), false);
    const cleanMain = AsarArchive.readFile(asarPath, "dist/main.js").toString("utf8");
    assert.ok(!cleanMain.includes(PERF_MARKS.preExecScheduler.start));
    assert.ok(!cleanMain.includes(PERF_MARKS.updateGuardian.start));

    // 6. Anchor patch helper guard
    const srcPatch = applySourceAnchorPatches("const a = 1; const b = 2;", [
      { pluginId: "p1", patches: [{ find: "const a = 1", replace: [{ match: "1", with: "42" }] }] },
    ]);
    assert.equal(srcPatch.changed, true);
    assert.equal(srcPatch.source, "const a = 42; const b = 2;");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------- 3. Offline Horizon Orb + Web Audio Synthesizer + BYOK Store ----------

test("E8-3: HorizonByokStore redacts/persists keys & Horizon Orb 16x FBM texture, fifth-chords & mock DOM mount/destroy work offline", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e8-orb-"));
  try {
    assert.equal(validateGeminiApiKeyFormat("bad").ok, false);
    const fakeKey = "AIzaSy" + "DummyTestKey1234567890abcdef";
    assert.equal(validateGeminiApiKeyFormat(fakeKey).ok, true);
    assert.match(maskApiKey(fakeKey), /^AIza.*\.\.\.cdef$/);

    const storePath = path.join(tmpDir, "horizon-byok.json");
    const store = new HorizonByokStore(storePath);
    assert.equal(store.getPublicState().hasKey, false);
    const saveRes = store.setKey(fakeKey);
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.publicState.hasKey, true);
    assert.equal(saveRes.publicState.apiKey, undefined);

    const reloaded = new HorizonByokStore(storePath);
    assert.equal(reloaded.getPublicState().hasKey, true);
    assert.equal(reloaded.getRawKey(), fakeKey);

    const wsCfg = buildGeminiLiveWsConfig({ voice: "Kore" });
    assert.ok(wsCfg.endpoint.startsWith("wss://"));
    assert.equal(wsCfg.voice, "Kore");
    assert.equal(wsCfg.model, DEFAULT_BYOK_MODEL);
    assert.equal(wsCfg.headersRedacted, true);
    assert.ok(VALID_BYOK_VOICES.includes("Kore"));

    assert.equal(reloaded.clearKey().publicState.hasKey, false);
    assert.equal(HORIZON_ORB_PALETTES.length, 15);

    const noise = generateWatercolorNoisePixels(64);
    assert.equal(noise.length, 64 * 64 * 4);
    let nonZero = 0;
    for (let i = 0; i < noise.length; i += 4) {
      if (noise[i] > 0) nonZero++;
      assert.equal(noise[i + 3], 255);
    }
    assert.ok(nonZero > 100);

    assert.equal(computeOrbSupersampleSize(64, 1, false), 1024);
    assert.equal(computeOrbSupersampleSize(64, 2, false), 1024);
    assert.ok(computeOrbSupersampleSize(64, 2, true) <= 256);

    const connectCue = synthesizeHorizonCueSpec("connect");
    const hangupCue = synthesizeHorizonCueSpec("hangup");
    assert.equal(connectCue.kind, "connect");
    assert.equal(hangupCue.kind, "hangup");
    assert.ok(connectCue.partials.length >= 3);
    assert.ok(hangupCue.partials.length >= 3);

    const { doc } = createLightMockDom();
    const sandbox = {
      window: null,
      document: doc,
      requestAnimationFrame: () => 1,
      cancelAnimationFrame() {},
      addEventListener() {},
      removeEventListener() {},
      devicePixelRatio: 2,
      Uint8Array,
      Math,
      Number,
      String,
      Array,
      Object,
      Boolean,
      JSON,
      setTimeout,
      clearTimeout,
    };
    sandbox.window = sandbox;
    const ctx = vm.createContext(sandbox);
    const boot = buildHostHorizonOrbBootstrapScript({
      owner: "test-owner",
      enabled: true,
      palette: "workspace-teal",
      audioEnabled: true,
      performanceGuardEnabled: false,
    });
    const st = vm.runInContext(boot, ctx);
    assert.equal(st.installed, true);
    assert.equal(st.palette, "workspace-teal");
    assert.ok(doc.getElementById("agy-horizon-orb-root"));

    sandbox.window.__agyHorizonOrbV1.update({ enabled: false });
    assert.equal(doc.getElementById("agy-horizon-orb-root"), null);
    sandbox.window.__agyHorizonOrbV1.update({ enabled: true, palette: "pink" });
    assert.ok(doc.getElementById("agy-horizon-orb-root"));
    sandbox.window.__agyHorizonOrbV1.destroy();
    assert.equal(doc.getElementById("agy-horizon-orb-root"), null);
    assert.equal(sandbox.window.__agyHorizonOrbV1, undefined);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------- 4. Inline Meme Renderer + Media Server Triview & Meme Routes ----------

test("E8-4: host-meme-runtime extracts split spans, skips code, reverts textNodes 100%, and media-server serves /hive-triviews/ & /hive-memes/", async () => {
  assert.equal(BUILTIN_CATGIRL_MEMES.length, 15);
  assert.equal(parseMemeCaptionFromText("[表情: 开心贴贴]"), "开心贴贴");
  assert.equal(parseMemeCaptionFromText("普通文本"), null);

  const split = extractMemeMatchesFromSegments(["前面 ", "[贴纸:", " 转猫脑思考] 后面"]);
  assert.equal(split.matches.length, 1);
  assert.equal(split.matches[0].caption, "转猫脑思考");
  assert.equal(matchMemeEntry(BUILTIN_CATGIRL_MEMES, "转猫脑思考").sprite, "neon-thinking.png");

  const { doc, MockElement, MockText } = createLightMockDom();
  const bubble = new MockElement("DIV");
  bubble.setAttribute("data-markdown-root", "1");
  const p = new MockElement("P");
  const s1 = new MockElement("SPAN");
  s1.appendChild(new MockText("你好 [表情:"));
  const s2 = new MockElement("SPAN");
  s2.appendChild(new MockText(" 开心贴贴] 喵~"));
  const code = new MockElement("CODE");
  code.appendChild(new MockText("[表情: 代码里不要替换]"));
  p.append(s1, s2, code);
  bubble.appendChild(p);
  doc.body.appendChild(bubble);

  const sandbox = {
    window: null,
    document: doc,
    setTimeout,
    clearTimeout,
    Set,
    Array,
    RegExp,
    String,
    JSON,
    encodeURIComponent,
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  const boot = buildHostMemeBootstrapScript({
    owner: "test-owner",
    enabled: true,
    mediaOrigin: "http://127.0.0.1:19999",
    mediaToken: "tok123",
  });
  const res = vm.runInContext(boot, ctx);
  assert.equal(res.installed, true);
  assert.equal(doc.querySelectorAll('[data-agy-meme-rendered="1"]').length, 1);
  assert.equal(code.textContent, "[表情: 代码里不要替换]");

  sandbox.window.__agyHostMemeV1.destroy();
  assert.equal(doc.querySelectorAll('[data-agy-meme-rendered="1"]').length, 0);
  assert.equal(p.textContent, "你好 [表情: 开心贴贴] 喵~[表情: 代码里不要替换]");
  assert.equal(sandbox.window.__agyHostMemeV1, undefined);

  const hiveAssetsDir = path.join(ROOT, "Antigravity-Dream-Skin", "assets", "gemineko-hive");
  const srv = new LoopbackMediaServer({ hiveAssetsDir });
  try {
    await srv.start();
    const okTri = await httpGetRaw(srv.hiveTriviewUrl("q-neon.png"));
    assert.equal(okTri.statusCode, 200);
    assert.ok(okTri.body.length > 100);

    const okMeme = await httpGetRaw(srv.hiveMemeUrl("neon-idle.png"));
    assert.equal(okMeme.statusCode, 200);
    assert.ok(okMeme.body.length > 100);

    const unauth = await httpGetRaw(`http://127.0.0.1:${srv.port}/hive-triviews/q-neon.png`);
    assert.equal(unauth.statusCode, 403);

    const trav = await httpGetRaw(`http://127.0.0.1:${srv.port}/hive-triviews/..%2Fpackage.json?token=${srv.token}`);
    assert.ok(trav.statusCode === 403 || trav.statusCode === 404);
  } finally {
    await srv.close();
  }
});

// ---------- 5. Gemineko 18 Achievements, Lv.1-4 Intimacy, 5 Triviews ----------

test("E8-5: Gemineko 18 achievements, Lv.1-4 intimacy milestones & 5 triview PNGs validate and unlock cleanly", () => {
  assert.equal(ACHIEVEMENT_CATALOG.length, 18);
  assert.equal(INTIMACY_MILESTONES.length, 4);
  assert.equal(TRIVIEW_GALLERY.length, 5);

  const triDir = path.join(ROOT, "Antigravity-Dream-Skin", "assets", "gemineko-hive", "triviews");
  for (const item of TRIVIEW_GALLERY) {
    const p = path.join(triDir, item.file);
    assert.equal(fs.existsSync(p), true, `Missing triview PNG: ${item.file}`);
    assert.ok(fs.statSync(p).size > 500, `Empty triview PNG: ${item.file}`);
  }

  assert.equal(resolveIntimacyLevel(0).level, 0);
  assert.equal(resolveIntimacyLevel(10).level, 1);
  assert.equal(resolveIntimacyLevel(50).level, 2);
  assert.equal(resolveIntimacyLevel(150).level, 3);
  assert.equal(resolveIntimacyLevel(500).level, 4);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e8-ach-"));
  try {
    const storePath = path.join(tmpDir, "hive-achievements.json");
    const store = new HiveAchievementStore(storePath);
    for (let i = 0; i < 10; i++) {
      store.recordHeadpat("neon");
    }
    const afterPat = store.getSnapshot();
    assert.ok(afterPat.unlockedIds.includes("ach-intimacy-1"));
    assert.equal(afterPat.intimacy.level, 1);

    const wf = store.recordEvent("workflowActions", 1);
    assert.ok(wf.newlyUnlocked.includes("ach-workflow-pro"));

    const allRes = evaluateAchievements({
      conversations: 1000,
      streakDays: 30,
      hasSwarm: 1,
      hasAskQuestion: 1,
      seenRoles: ["neon", "hydrogen", "carbon", "claude", "gpt"],
      hasNightOwl: 1,
      intimacyTotal: 500,
      maxConsecutiveErrors: 10,
      seenKeywords: ["k1", "k2", "k3", "k4", "k5", "k6", "k7"],
      workflowActions: 1,
    });
    assert.equal(allRes.nextUnlocked.length, 18);
    assert.ok(allRes.nextUnlocked.includes("ach-platinum"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------- 6. Host theme.cjs Fork Chat & Enhanced /compact Lifecycle ----------

test("E8-6: theme.cjs mounts and cleanly removes Fork Chat buttons & Enhanced /compact bar", async () => {
  const { doc, MockElement, MockText } = createLightMockDom();
  const rootApp = new MockElement("DIV");
  rootApp.id = "root";
  rootApp.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 });
  const bubble = new MockElement("DIV");
  bubble.setAttribute("data-message-author-role", "assistant");
  bubble.appendChild(new MockText("这是一段助手回答内容"));
  const composerBox = new MockElement("DIV");
  composerBox.getBoundingClientRect = () => ({ left: 120, top: 680, right: 820, bottom: 760, width: 700, height: 80 });
  const editor = new MockElement("DIV");
  editor.setAttribute("contenteditable", "true");
  composerBox.appendChild(editor);
  rootApp.append(bubble, composerBox);
  doc.body.appendChild(rootApp);

  const gWindow = {
    document: doc,
    navigator: { userAgent: "Antigravity/1.0" },
    location: { protocol: "file:", href: "file:///index.html", hostname: "" },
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
    innerHeight: 800,
    devicePixelRatio: 1,
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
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
    Element: MockElement,
    HTMLElement: MockElement,
  };
  gWindow.window = gWindow;
  gWindow.globalThis = gWindow;

  const sandbox = vm.createContext(gWindow);
  const runInstallTheme = vm.runInNewContext("(" + installTheme.toString() + ")", sandbox);
  const loader = new DreamSkinThemeLoader();
  const baseCfg = loader.payload({
    enabled: true,
    wallpaperEnabled: false,
    forkChatEnabled: true,
    enhancedCompactEnabled: true,
    performanceGuardEnabled: true,
  });
  const st1 = await runInstallTheme({
    ...baseCfg,
    skinEnabled: true,
    owner: "e8-test",
  });
  assert.equal(st1.forkChatEnabled, true);
  assert.equal(st1.enhancedCompactEnabled, true);
  assert.ok(doc.querySelector(".agy-fork-turn-btn"));
  assert.ok(doc.getElementById("agy-compact-preview-bar"));

  await gWindow.__agyDreamSkinV2.update({
    ...baseCfg,
    skinEnabled: true,
    owner: "e8-test",
    forkChatEnabled: false,
    enhancedCompactEnabled: false,
  });
  assert.equal(doc.querySelector(".agy-fork-turn-btn"), null);
  assert.equal(doc.getElementById("agy-compact-preview-bar"), null);

  await gWindow.__agyDreamSkinV2.destroy();
  assert.equal(doc.querySelector(".agy-fork-turn-btn"), null);
  assert.equal(doc.getElementById("agy-compact-preview-bar"), null);
});

// ---------- 7. Defaults, Whitelist, Migration & Static Redlines ----------

test("E8-7: Epoch 8 opt-in toggles default OFF, pass migration & main.cjs whitelist, and uphold static redlines", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e8-cfg-"));
  try {
    const settings = new DreamSkinSettings(path.join(tmpDir, "skin.json"));
    const def = settings.getAll();
    assert.equal(def.forkChatEnabled, false);
    assert.equal(def.forkChatWorktreeDefault, false);
    assert.equal(def.enhancedCompactEnabled, false);
    assert.equal(def.hiveMemeEnabled, false);
    assert.equal(def.horizonOrbEnabled, false);
    assert.equal(def.horizonOrbByokEnabled, false);
    assert.equal(def.horizonOrbAudioEnabled, true);
    assert.equal(def.horizonOrbPalette, "default");
    assert.equal(def.horizonOrbByokVoice, "Puck");

    const zeroProfile = captureHostProfile(def, {});
    assert.equal(countActiveHostFeatures(zeroProfile), 0);

    settings.update({
      forkChatEnabled: true,
      horizonOrbEnabled: true,
      horizonOrbPalette: "workspace-teal",
      hiveMemeEnabled: true,
    });
    const prof = captureHostProfile(settings.getAll(), {});
    assert.equal(prof.skin.forkChatEnabled, true);
    assert.equal(prof.skin.horizonOrbEnabled, true);
    assert.equal(prof.skin.hiveMemeEnabled, true);
    const merged = mergeRestoredProfile(def, {}, prof);
    assert.equal(merged.skinPatch.forkChatEnabled, true);
    assert.equal(merged.skinPatch.horizonOrbEnabled, true);
    assert.equal(merged.skinPatch.hiveMemeEnabled, true);

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    assert.equal(pkg.version, "0.7.3");

    const mainSrc = fs.readFileSync(path.join(ROOT, "src-hub", "main.cjs"), "utf8");
    for (const k of [
      "forkChatEnabled",
      "forkChatWorktreeDefault",
      "enhancedCompactEnabled",
      "hiveMemeEnabled",
      "horizonOrbEnabled",
      "horizonOrbPalette",
      "horizonOrbAudioEnabled",
      "horizonOrbByokEnabled",
      "horizonOrbByokVoice",
    ]) {
      assert.ok(mainSrc.includes(`'${k}'`), `main.cjs whitelist missing ${k}`);
    }

    const badHasToken = ":" + "has(";
    const badTextPropRe = new RegExp("\\.\\s*" + "inner" + "Text\\b");
    const hostFiles = [
      path.join(ROOT, "Antigravity-Dream-Skin/src/host/horizon-orb-runtime.cjs"),
      path.join(ROOT, "Antigravity-Dream-Skin/src/host/host-meme-runtime.cjs"),
      path.join(ROOT, "Antigravity-Dream-Skin/src/host/theme.cjs"),
    ];
    for (const hf of hostFiles) {
      const txt = fs.readFileSync(hf, "utf8");
      assert.equal(txt.includes(badHasToken), false, `Forbidden selector in ${hf}`);
      assert.equal(badTextPropRe.test(txt), false, `Forbidden layout getter in ${hf}`);
      assert.equal(/data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]{100,}/.test(txt), false, `Large inline base64 in ${hf}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
