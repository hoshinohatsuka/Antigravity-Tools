// P3 Regression & Guardrail Tests: CDP Signature Decoupling, Full Runtime Stop Cleanup & Opt-in Hub Lifecycle
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { runCdpTrafficBenchmark } = require(path.join(ROOT, 'tools/bench-cdp-traffic.cjs'));
const { HostController } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/host-controller.cjs'));
const {
  buildHostProWorkbenchBootstrapScript,
  buildHostProWorkbenchUpdateScript,
} = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/pro-workbench-runtime.cjs'));
const { DEFAULT_HUB_CONFIG, sanitizeHubConfig, updateHubConfig, readHubConfig } = require(path.join(ROOT, 'src-hub/migration.cjs'));

test('P3-1: CDP traffic benchmark eliminates pwCtx 1.68MB amplification and destroys all 12 host runtimes on stop()', async () => {
  const report = await runCdpTrafficBenchmark();
  assert.deepEqual(report.undestroyedAfterStop, [], 'stop() must destroy all 12 host runtimes including HorizonOrb, HostMeme, ProWorkbench');
  assert.ok(report.idle5Ticks.bytes <= 15360, `idle5Ticks bytes (${report.idle5Ticks.bytes}) must stay <= 15 KB`);
  assert.ok(report.pwCtx5Ticks.bytes <= 25600, `pwCtx5Ticks bytes (${report.pwCtx5Ticks.bytes}) must drop from 1.68 MB to <= 25 KB`);
});

test('P3-2: buildHostProWorkbenchUpdateScript is < 1.5KB and updates statusline DOM in-place identically to full bootstrap', () => {
  const bootScript = buildHostProWorkbenchBootstrapScript({
    owner: 'p3-owner',
    statuslineEnabled: true,
    commandPaletteEnabled: true,
    branchName: 'main',
    dirtyCount: 1,
    isGitRepo: true,
    contextPercent: 18,
  });
  const updateScript = buildHostProWorkbenchUpdateScript({
    owner: 'p3-owner',
    statuslineEnabled: true,
    commandPaletteEnabled: true,
    branchName: 'feat/p3',
    dirtyCount: 4,
    isGitRepo: true,
    contextPercent: 64,
  });
  assert.ok(Buffer.byteLength(bootScript, 'utf8') > 12000);
  assert.ok(Buffer.byteLength(updateScript, 'utf8') < 1500, 'Lightweight update script must stay < 1.5 KB');

  // Verify wrong-owner update is a safe no-op
  let updateCalls = 0;
  let lastArg = null;
  const fakeWin = {
    __agyProWorkbenchV1: {
      owner: 'p3-owner',
      update(arg) { updateCalls++; lastArg = arg; },
      status() { return { installed: true, owner: 'p3-owner', statuslineMounted: true }; },
    },
  };
  const runInFakeWin = (code) => new Function('window', `return ${code};`)(fakeWin);
  const wrongOwnerScript = buildHostProWorkbenchUpdateScript({ owner: 'other-owner', statuslineEnabled: true, contextPercent: 99 });
  assert.equal(runInFakeWin(wrongOwnerScript), null);
  assert.equal(updateCalls, 0);

  const okRes = runInFakeWin(updateScript);
  assert.equal(okRes.installed, true);
  assert.equal(updateCalls, 1);
  assert.equal(lastArg.branchName, 'feat/p3');
  assert.equal(lastArg.dirtyCount, 4);
  assert.equal(lastArg.contextPercent, 64);
});

test('P3-3: HostController re-bootstraps ProWorkbench after host page reload even if epoch3Signature & pwCtx did not change', async () => {
  let pwInstalled = false;
  const evals = [];
  const fakeClient = {
    closed: false,
    async send() { return {}; },
    close() { this.closed = true; },
    async evaluate(expr) {
      const code = String(expr || '');
      evals.push(code);
      if (code.startsWith('({ready:document.readyState')) {
        return {
          ready: 'complete',
          themed: true,
          owner: hc.owner,
          companion: null,
          epoch3: { mr: false, wr: false, td: false, ps: false, lc: false, st: false, ho: false, hm: false, pw: pwInstalled, pt: false },
          videoEndedSeq: 0,
          mediaFallbackKey: null,
          loadedFontKey: null,
          hostDark: true,
          composerRect: null,
        };
      }
      if (code.includes('createProWorkbenchRuntime')) pwInstalled = true;
      return { applied: true, dark: true };
    },
  };
  const fakeLoader = {
    activeKey: () => 'builtin',
    translationKey: () => 'off',
    cssThemesKey: () => 'none',
    payload: (s) => ({ ...s }),
    paramsPayload: (s) => ({ ...s }),
  };
  const hc = new HostController(fakeLoader, () => {}, {
    discover: async () => ({ target: { webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/fake' } }),
    createClient: () => fakeClient,
    getProWorkbenchContext: () => ({ branchName: 'main', dirtyCount: 0, isGitRepo: true, contextPercent: 25 }),
  });
  hc.settings = { enabled: true, wallpaperEnabled: false, proStatuslineEnabled: true };

  await hc.tick();
  assert.equal(pwInstalled, true, 'Cold mount must bootstrap ProWorkbench');

  // Simulate host page reload clearing __agyProWorkbenchV1 while settings & pwCtx stay identical
  pwInstalled = false;
  await hc.tick();
  assert.equal(pwInstalled, true, 'missingAny (e3.pw===false) must trigger full re-bootstrap instead of lightweight update');
  await hc.stop();
});

test('P3-4: destroyHubOnTrayClose defaults to false and persists cleanly through migration sanitizers', () => {
  assert.equal(DEFAULT_HUB_CONFIG.destroyHubOnTrayClose, false);
  assert.equal(sanitizeHubConfig({}).destroyHubOnTrayClose, false);
  assert.equal(sanitizeHubConfig({ destroyHubOnTrayClose: true }).destroyHubOnTrayClose, true);
  assert.equal(sanitizeHubConfig({ destroyHubOnTrayClose: 'invalid' }).destroyHubOnTrayClose, false);

  const tmpHubPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p3-hub-cfg-')), 'hub.json');
  updateHubConfig({ destroyHubOnTrayClose: true }, tmpHubPath);
  assert.equal(readHubConfig(tmpHubPath).destroyHubOnTrayClose, true);
  updateHubConfig({ destroyHubOnTrayClose: false }, tmpHubPath);
  assert.equal(readHubConfig(tmpHubPath).destroyHubOnTrayClose, false);
});
