const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const RELEASE_SCRIPT_PATH = path.join(PROJECT_ROOT, ".cnb/scripts/sync-github-release.mjs");

const mockState = {
  latestRelease: null,
  releasesByTag: new Map(),
  assetBuffers: new Map(),
};

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, "http://127.0.0.1");
  const pathname = reqUrl.pathname;

  if (pathname === "/repos/hoshinohatsuka/Antigravity-Tools/releases/latest") {
    if (!mockState.latestRelease) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Not Found" }));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(mockState.latestRelease));
    return;
  }

  const tagPrefix = "/repos/hoshinohatsuka/Antigravity-Tools/releases/tags/";
  if (pathname.startsWith(tagPrefix)) {
    const tag = decodeURIComponent(pathname.slice(tagPrefix.length));
    const release = mockState.releasesByTag.get(tag);
    if (!release) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Not Found" }));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(release));
    return;
  }

  if (pathname.startsWith("/assets/")) {
    const key = decodeURIComponent(pathname.slice("/assets/".length));
    const buf = mockState.assetBuffers.get(key);
    if (!buf) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(buf.length),
    });
    res.end(buf);
    return;
  }

  res.writeHead(404);
  res.end("Not Found");
});

let baseUrlPromise = null;
function getBaseUrl() {
  if (!baseUrlPromise) {
    baseUrlPromise = new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        resolve(`http://127.0.0.1:${addr.port}`);
      });
    });
  }
  return baseUrlPromise;
}

async function loadSyncModule() {
  return import(pathToFileURL(RELEASE_SCRIPT_PATH).href);
}

after(() => new Promise((resolve) => server.close(() => resolve())));

test("skips cleanly with hasRelease=false when GitHub Release returns 404", async () => {
  const apiBase = await getBaseUrl();
  const mod = await loadSyncModule();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cnb-sync-404-"));
  const outDir = path.join(tmpRoot, ".cnb-release");
  const logs = [];

  try {
    mockState.releasesByTag.delete("v0.2.9");
    const result = await mod.syncGithubRelease({
      targetTag: "v0.2.9",
      apiBase,
      outDir,
      token: "",
      logger: (msg) => logs.push(msg),
    });

    assert.deepEqual(result, { hasRelease: false });
    assert.equal(fs.existsSync(outDir), false);
    assert.ok(logs.includes("##[set-output hasRelease=false]"));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("downloads latest release notes, flags IS_LATEST/HAS_ASSETS and verifies bytes", async () => {
  const apiBase = await getBaseUrl();
  const mod = await loadSyncModule();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cnb-sync-latest-"));
  const outDir = path.join(tmpRoot, ".cnb-release");
  const logs = [];

  const exeBytes = Buffer.from("MZ-fake-installer-binary-payload-v0.5.6", "utf8");
  const sumBytes = Buffer.from("012924f9e199c1e596099276712e5be5  Antigravity-Tools-Setup-0.5.6-x64.exe\n", "utf8");

  try {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "STALE_MARKER"), "old", "utf8");

    mockState.assetBuffers.set("Antigravity-Tools-Setup-0.5.6-x64.exe", exeBytes);
    mockState.assetBuffers.set("SHA256SUMS.txt", sumBytes);
    mockState.latestRelease = {
      tag_name: "v0.5.6",
      name: "Antigravity-tools v0.5.6",
      html_url: "https://github.com/hoshinohatsuka/Antigravity-Tools/releases/tag/v0.5.6",
      body: "## 更新内容\n- 工作区壁纸全透",
      assets: [
        {
          name: "Antigravity-Tools-Setup-0.5.6-x64.exe",
          size: exeBytes.length,
          browser_download_url: `${apiBase}/assets/Antigravity-Tools-Setup-0.5.6-x64.exe`,
        },
        {
          name: "SHA256SUMS.txt",
          size: sumBytes.length,
          browser_download_url: `${apiBase}/assets/SHA256SUMS.txt`,
        },
      ],
    };
    mockState.releasesByTag.set("v0.5.6", mockState.latestRelease);

    const result = await mod.syncGithubRelease({
      targetTag: "latest",
      apiBase,
      outDir,
      token: "",
      logger: (msg) => logs.push(msg),
    });

    assert.equal(result.hasRelease, true);
    assert.equal(result.releaseTag, "v0.5.6");
    assert.equal(result.releaseTitle, "Antigravity-tools v0.5.6");
    assert.equal(result.isLatest, true);
    assert.equal(result.hasAssets, true);
    assert.equal(result.assets.length, 2);

    assert.equal(fs.existsSync(path.join(outDir, "STALE_MARKER")), false);
    assert.equal(fs.existsSync(path.join(outDir, "HAS_RELEASE")), true);
    assert.equal(fs.existsSync(path.join(outDir, "IS_LATEST")), true);
    assert.equal(fs.existsSync(path.join(outDir, "HAS_ASSETS")), true);

    const notes = fs.readFileSync(path.join(outDir, "RELEASE_NOTES.md"), "utf8");
    assert.match(notes, /工作区壁纸全透/);
    assert.match(notes, /https:\/\/github\.com\/hoshinohatsuka\/Antigravity-Tools\/releases\/tag\/v0\.5\.6/);

    assert.deepEqual(fs.readFileSync(path.join(outDir, "assets", "Antigravity-Tools-Setup-0.5.6-x64.exe")), exeBytes);
    assert.deepEqual(fs.readFileSync(path.join(outDir, "assets", "SHA256SUMS.txt")), sumBytes);

    assert.ok(logs.includes("##[set-output hasRelease=true]"));
    assert.ok(logs.includes("##[set-output releaseTag=v0.5.6]"));
    assert.ok(logs.includes("##[set-output isLatest=true]"));
    assert.ok(logs.includes("##[set-output hasAssets=true]"));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("marks non-latest release with HAS_RELEASE only and emits isLatest=false", async () => {
  const apiBase = await getBaseUrl();
  const mod = await loadSyncModule();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cnb-sync-older-"));
  const outDir = path.join(tmpRoot, ".cnb-release");
  const logs = [];
  const oldAsset = Buffer.from("old-v0.4.1-installer", "utf8");

  try {
    mockState.assetBuffers.set("old.exe", oldAsset);
    mockState.latestRelease = {
      tag_name: "v0.5.6",
      name: "Antigravity-tools v0.5.6",
      html_url: "https://github.com/hoshinohatsuka/Antigravity-Tools/releases/tag/v0.5.6",
      body: "Latest",
      assets: [],
    };
    mockState.releasesByTag.set("v0.4.1", {
      tag_name: "v0.4.1",
      name: "Antigravity-tools v0.4.1",
      html_url: "https://github.com/hoshinohatsuka/Antigravity-Tools/releases/tag/v0.4.1",
      body: "Legacy release",
      assets: [
        {
          name: "old.exe",
          size: oldAsset.length,
          browser_download_url: `${apiBase}/assets/old.exe`,
        },
      ],
    });

    const result = await mod.syncGithubRelease({
      targetTag: "v0.4.1",
      apiBase,
      outDir,
      token: "",
      logger: (msg) => logs.push(msg),
    });

    assert.equal(result.hasRelease, true);
    assert.equal(result.isLatest, false);
    assert.equal(result.hasAssets, true);
    assert.equal(fs.existsSync(path.join(outDir, "HAS_RELEASE")), true);
    assert.equal(fs.existsSync(path.join(outDir, "IS_LATEST")), false);
    assert.equal(fs.existsSync(path.join(outDir, "HAS_ASSETS")), true);
    assert.ok(logs.includes("##[set-output isLatest=false]"));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("rejects path traversal asset names so nothing escapes assets/", async () => {
  const apiBase = await getBaseUrl();
  const mod = await loadSyncModule();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cnb-sync-traversal-"));
  const outDir = path.join(tmpRoot, ".cnb-release");

  try {
    assert.throws(() => mod.sanitizeAssetName("../evil.exe"), /Unsafe release asset filename/);
    assert.throws(() => mod.sanitizeAssetName("sub\\evil.exe"), /Unsafe release asset filename/);
    assert.throws(() => mod.sanitizeAssetName(".."), /Unsafe release asset filename/);

    mockState.assetBuffers.set("evil.exe", Buffer.from("malicious", "utf8"));
    mockState.latestRelease = {
      tag_name: "v0.9.9",
      name: "Bad release",
      html_url: "https://github.com/hoshinohatsuka/Antigravity-Tools/releases/tag/v0.9.9",
      body: "",
      assets: [
        {
          name: "../evil.exe",
          size: 9,
          browser_download_url: `${apiBase}/assets/evil.exe`,
        },
      ],
    };

    await assert.rejects(
      () => mod.syncGithubRelease({ targetTag: "latest", apiBase, outDir, token: "", logger: () => {} }),
      /Unsafe release asset filename/,
    );

    assert.equal(fs.existsSync(path.join(tmpRoot, "evil.exe")), false);
    assert.equal(fs.existsSync(path.join(outDir, "evil.exe")), false);
    assert.equal(fs.existsSync(path.join(outDir, "assets", "evil.exe")), false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("CNB and GitHub sync configs enforce LF line endings and required settings", () => {
  const files = {
    cnbYml: path.join(PROJECT_ROOT, ".cnb.yml"),
    webTrigger: path.join(PROJECT_ROOT, ".cnb/web_trigger.yml"),
    syncShell: path.join(PROJECT_ROOT, ".cnb/scripts/sync-from-github.sh"),
    releaseMjs: path.join(PROJECT_ROOT, ".cnb/scripts/sync-github-release.mjs"),
    ghWorkflow: path.join(PROJECT_ROOT, ".github/workflows/sync-cnb.yml"),
  };

  const texts = {};
  for (const [key, filePath] of Object.entries(files)) {
    const raw = fs.readFileSync(filePath, "utf8");
    assert.equal(raw.includes("\r\n"), false, `${path.relative(PROJECT_ROOT, filePath)} must use LF line endings`);
    texts[key] = raw;
  }

  assert.match(texts.cnbYml, /type:\s*git:release/);
  assert.match(texts.cnbYml, /image:\s*cnbcool\/attachments:latest/);
  assert.match(texts.cnbYml, /tag:\s*"\$\{RELEASE_TAG\}"/);
  assert.match(texts.cnbYml, /crontab:\s*0 \*\/6 \* \* \*/);
  assert.match(texts.cnbYml, /web_trigger_sync_github:/);
  assert.match(texts.cnbYml, /web_trigger_sync_release:/);

  assert.match(texts.webTrigger, /event:\s*web_trigger_sync_github/);
  assert.match(texts.webTrigger, /event:\s*web_trigger_sync_release/);
  assert.match(texts.webTrigger, /hoshinohatsuka\/Antigravity-Tools/);

  assert.match(texts.syncShell, /muhestudio\/Antigravity-Tools/);
  assert.match(texts.syncShell, /hoshinohatsuka\/Antigravity-Tools/);
  assert.match(texts.syncShell, /-o ci\.skip/);
  assert.match(texts.syncShell, /CNB_TOKEN/);

  assert.match(texts.releaseMjs, /hoshinohatsuka\/Antigravity-Tools/);
  assert.match(texts.releaseMjs, /##\[set-output/);

  assert.match(texts.ghWorkflow, /muhestudio\/Antigravity-Tools/);
  assert.match(texts.ghWorkflow, /secrets\.CNB_TOKEN/);
});

test("D-03: parseReleaseBullets & tray menu show red-dot update summary without altering repo slug", async () => {
  const {
    FIXED_REPO_SLUG,
    parseReleaseBullets,
    createSelfUpdaterService,
  } = require("../shared/self-updater.cjs");
  const { buildTrayMenuTemplate } = require("../src-hub/domains/tray-menu.cjs");

  assert.equal(FIXED_REPO_SLUG, "hoshinohatsuka/Antigravity-Tools");
  const bullets = parseReleaseBullets([
    "# Release v0.8.0",
    "- **Perf**: faster widget [details](https://example.com)",
    "- `Fix`: Windows cropper `toDataURL` guard",
    "* New: Periodic Table `Ctrl+Alt+M` shortcut",
    "- Fourth ignored bullet",
  ].join("\n"), 3);
  assert.deepEqual(bullets, [
    "Perf: faster widget details",
    "Fix: Windows cropper toDataURL guard",
    "New: Periodic Table Ctrl+Alt+M shortcut",
  ]);

  const updater = createSelfUpdaterService({
    repoRoot: PROJECT_ROOT,
    currentVersion: "0.7.3",
    metadataCandidates: [{ source: "mock", url: "https://api.github.com/repos/hoshinohatsuka/Antigravity-Tools/releases/latest" }],
    fetchFn: async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          tag_name: "v0.8.0",
          html_url: "https://github.com/hoshinohatsuka/Antigravity-Tools/releases/tag/v0.8.0",
          body: "- First fix\n- Second fix\n- Third fix\n- Fourth",
        };
      },
    }),
  });
  const chk = await updater.checkForUpdates();
  assert.equal(chk.hasUpdate, true);
  assert.deepEqual(chk.status.releaseBullets, ["First fix", "Second fix", "Third fix"]);

  const tpl = buildTrayMenuTemplate({
    app: { quit() {} },
    dialog: {},
    shell: {},
    paths: { hubSettingsPath: "" },
    s: {},
    catSnap: {},
    hachimiState: {},
    hs: {},
    actLabel: "",
    ctxLabel: "",
    cssThemesList: [],
    activeCssSet: new Set(),
    promptList: [],
    skinSettings: { update: () => ({}) },
    loader: { listWallpapers: () => [] },
    cyberLabs: { get: () => false, getState: () => ({}), update: () => {} },
    stardustRpg: { getSnapshot: () => ({ balance: 42 }), getState: () => ({}), setState: () => {} },
    mobileConnectManager: { getBridgeSnapshot: () => ({ active: false }) },
    updater: chk.status,
    getHubCfg: () => ({}),
    setHubCfg: () => {},
    getHostController: () => null,
    getCatService: () => null,
    getHachimiService: () => null,
    openHub: () => {},
    pushHubState: () => {},
    rebuildTrayMenu: () => {},
    toggleCssThemeById: () => {},
    insertPromptTextOrCopy: () => {},
    exportConversationWithDialog: () => {},
    syncSpatialServices: () => {},
    executePetStunt: () => {},
    getRememberedHostProfile: () => null,
    restoreHostFromMemory: async () => {},
    persistBoundHostProfile: () => {},
    launchStartupManager: () => false,
    markQuitting: () => {},
  });
  assert.ok(tpl[0].label.startsWith("🔴 ") && tpl[0].label.includes("0.8.0"));
  assert.equal(tpl[0].submenu.filter((x) => x.label && x.label.startsWith("• ")).length, 3);
});
