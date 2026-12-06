/**
 * @file Epoch 4 (G-012 ~ G-013) Unit & Integration Test Suite.
 * Covers all 11 Theme Studio MCP tools (NDJSON & Content-Length Stdio E2E, malicious CSS blocking,
 * live loopback reload, MCP installer) + consent-gated app.asar & 0ms startup patchers
 * (Electron integrity fuse lock, third-party marker & `.bak` preservation, rollback on error).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

const { LoopbackMediaServer } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/media-server.cjs'));
const { THEME_STUDIO_TOOLS, createThemeStudioHandler } = require(path.join(ROOT, 'shared/theme-studio-mcp.cjs'));
const {
  MCP_SERVER_KEY,
  getThemeStudioMcpStatus,
  installThemeStudioMcp,
  uninstallThemeStudioMcp,
} = require(path.join(ROOT, 'shared/theme-studio-mcp-installer.cjs'));

const {
  HOST_ASAR_MARK_START,
  HOST_ASAR_MARK_END,
  ELECTRON_FUSE_SENTINEL,
  AsarArchive,
  detectAsarIntegrityLock,
  getHostAsarStatus,
  applyHostAsarPatch,
  restoreHostAsarPatch,
} = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/asar-patcher.cjs'));

const {
  STARTUP_ASAR_MARK_START,
  STARTUP_ASAR_MARK_END,
  getStartupAsarStatus,
  applyStartupAsarPatch,
  restoreStartupAsarPatch,
} = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/startup-asar-patcher.cjs'));

function createMcpClientProcess(dataDir, framing = 'ndjson') {
  const mcpScript = path.join(ROOT, 'shared', 'theme-studio-mcp.cjs');
  const child = spawn(process.execPath, [mcpScript], {
    env: {
      ...process.env,
      ANTIGRAVITY_TOOLS_DATA_DIR: dataDir,
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  let raw = Buffer.alloc(0);
  const pending = new Map();
  let seq = 0;

  child.stdout.on('data', (chunk) => {
    raw = Buffer.concat([raw, chunk]);
    while (raw.length > 0) {
      if (framing === 'content-length') {
        const idx = raw.indexOf('\r\n\r\n');
        if (idx === -1) break;
        const hdr = raw.subarray(0, idx).toString('utf8');
        const m = hdr.match(/Content-Length:\s*(\d+)/i);
        if (!m) break;
        const len = Number(m[1]);
        const bodyStart = idx + 4;
        if (raw.length < bodyStart + len) break;
        const jsonStr = raw.subarray(bodyStart, bodyStart + len).toString('utf8');
        raw = raw.subarray(bodyStart + len);
        try {
          const msg = JSON.parse(jsonStr);
          const cb = pending.get(msg.id);
          if (cb) {
            pending.delete(msg.id);
            cb(msg);
          }
        } catch {}
      } else {
        const nl = raw.indexOf('\n');
        if (nl === -1) break;
        const line = raw.subarray(0, nl).toString('utf8').trim();
        raw = raw.subarray(nl + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          const cb = pending.get(msg.id);
          if (cb) {
            pending.delete(msg.id);
            cb(msg);
          }
        } catch {}
      }
    }
  });

  function request(method, params = {}) {
    seq += 1;
    const id = seq;
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`MCP stdio timeout waiting for ${method} (id=${id})`));
      }, 6000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      if (framing === 'content-length') {
        const bytes = Buffer.byteLength(payload, 'utf8');
        child.stdin.write(`Content-Length: ${bytes}\r\n\r\n${payload}`);
      } else {
        child.stdin.write(`${payload}\n`);
      }
    });
  }

  async function callTool(name, args = {}) {
    const resp = await request('tools/call', { name, arguments: args });
    const txt = resp?.result?.content?.[0]?.text || '{}';
    return { rpc: resp, data: JSON.parse(txt) };
  }

  async function close() {
    child.stdin.end();
    await new Promise((resolve) => {
      const t = setTimeout(() => {
        try { child.kill(); } catch {}
        resolve();
      }, 1500);
      child.once('exit', () => {
        clearTimeout(t);
        resolve();
      });
    });
  }

  return { request, callTool, close };
}

// ---------- G-012 Tests ----------

test('G-012: Stdio MCP server handles Content-Length & NDJSON and executes all 11 tools E2E + live reload', async () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e4-mcp-'));
  let reloadHits = 0;
  const mediaSrv = new LoopbackMediaServer({
    runtimeEndpointPath: path.join(tmpData, 'runtime', 'runtime-endpoint.json'),
    onThemeStudioReload: async () => {
      reloadHits += 1;
      return { synced: true };
    },
  });

  // 1. Test Content-Length framing initialize + ping + tools/list
  const clClient = createMcpClientProcess(tmpData, 'content-length');
  try {
    const initResp = await clClient.request('initialize', { protocolVersion: '2024-11-05' });
    assert.equal(initResp.result.serverInfo.name, 'antigravity-theme-studio');
    const pingResp = await clClient.request('ping');
    assert.deepEqual(pingResp.result, {});
    const listResp = await clClient.request('tools/list');
    assert.equal(listResp.result.tools.length, 11);
    const unknownResp = await clClient.request('nonexistent/method');
    assert.equal(unknownResp.error.code, -32601);
  } finally {
    await clClient.close();
  }

  // 2. Test NDJSON full workflow across all 11 tools with live LoopbackMediaServer reload
  await mediaSrv.start();
  const client = createMcpClientProcess(tmpData, 'ndjson');
  try {
    await client.request('initialize', {});

    // Tool 1: get_spec
    const spec = (await client.callTool('theme_studio_get_spec')).data;
    assert.equal(spec.ok, true);
    assert.equal(spec.controls.length, 14);
    assert.equal(spec.widgetSlots.length, 17);
    assert.equal(spec.liveConnection.online, true);

    // Tool 2: inspect_current
    const inspected = (await client.callTool('theme_studio_inspect_current')).data;
    assert.equal(inspected.ok, true);
    assert.equal(inspected.installedThemesCount >= 2, true);

    // Tool 3: patch_theme (strict mode rejects dangerous CSS; normal mode sanitizes & triggers live reload)
    const hasPseudo = ':' + 'has(.foo)';
    const blocked = (await client.callTool('theme_studio_patch_theme', {
      strict: true,
      name: 'Blocked Bad Theme',
      customCss: `@import url("https://evil.test/x.css"); [data-has-browser-hole="true"] { display: none; } div${hasPseudo} { color: red; }`,
    })).data;
    assert.equal(blocked.ok, false);
    assert.equal(blocked.blockedDangerousCss, true);
    assert.ok(blocked.blockedPatterns.includes('@import'));
    assert.ok(blocked.blockedPatterns.includes('data-has-browser-hole'));

    const patched = (await client.callTool('theme_studio_patch_theme', {
      id: 'starlight-mint-test',
      name: 'Starlight Mint Studio',
      scheme: 'dark',
      controls: {
        'composer.card': { 'border-radius': '20px', border: '1px solid #38bdf8' },
      },
      customCss: 'body { color: #e2e8f0; }',
      widgetSlots: { 'model-selector': 'official-ms-galaxy-map' },
    })).data;
    assert.equal(patched.ok, true);
    assert.equal(patched.activated, true);
    assert.equal(patched.reload.hotReloaded, true);
    assert.equal(reloadHits, 1);

    // Tool 4: validate_pack (malicious input yields safe: false)
    const valBad = (await client.callTool('theme_studio_validate_pack', {
      pack: {
        id: 'bad-pack-test',
        name: 'Bad',
        scheme: 'dark',
        customCss: 'a { background: javascript:alert(1); }',
      },
    })).data;
    assert.equal(valBad.safe, false);
    assert.ok(valBad.blockedPatterns.includes('javascript:'));

    const valGood = (await client.callTool('theme_studio_validate_pack', {})).data;
    assert.equal(valGood.ok, true);
    assert.equal(valGood.safe, true);

    // Tool 5: export_share
    const exported = (await client.callTool('theme_studio_export_share', {
      packId: 'starlight-mint-test',
      saveToFile: true,
      outputDir: tmpData,
    })).data;
    assert.equal(exported.ok, true);
    assert.ok(exported.shareCode.startsWith('AGY1:'));
    assert.ok(fs.existsSync(exported.savedFilePath));

    // Tool 6: submit_to_wall (prepare & confirmPublish guard)
    const prep = (await client.callTool('theme_studio_submit_to_wall', {
      packId: 'starlight-mint-test',
      mode: 'prepare',
    })).data;
    assert.equal(prep.ok, true);
    assert.equal(prep.published, false);
    assert.ok(prep.issueUrl.includes('hoshinohatsuka/Antigravity-Tools/issues/new'));

    const unconfirmedPub = (await client.callTool('theme_studio_submit_to_wall', {
      packId: 'starlight-mint-test',
      mode: 'gh_issue',
      confirmPublish: false,
    })).data;
    assert.equal(unconfirmedPub.ok, false);
    assert.equal(unconfirmedPub.requiresConfirmPublish, true);

    // Tool 7: reset_or_switch
    const switched = (await client.callTool('theme_studio_reset_or_switch', { packId: 'native' })).data;
    assert.equal(switched.ok, true);
    assert.equal(switched.activeThemePackId, '');

    // Tool 8: list_widgets
    const wList = (await client.callTool('theme_studio_list_widgets', { slot: 'model-selector' })).data;
    assert.equal(wList.ok, true);
    assert.equal(wList.slotCount, 1);
    assert.ok(wList.slots[0].packs.some((p) => p.id === 'official-ms-galaxy-map' && p.active));

    // Tool 9: set_widget_slot (reject ghost ID, accept native & official)
    const ghostRes = (await client.callTool('theme_studio_set_widget_slot', {
      slot: 'model-selector',
      widgetId: 'nonexistent-ghost-id',
    })).data;
    assert.equal(ghostRes.ok, false);

    const setRes = (await client.callTool('theme_studio_set_widget_slot', {
      slot: 'telemetry-deck',
      widgetId: 'official-td-holo-prism',
    })).data;
    assert.equal(setRes.ok, true);
    assert.equal(setRes.widgetId, 'official-td-holo-prism');
    assert.ok(reloadHits >= 2);

    // Tool 10: validate_widget_pack
    const wValBad = (await client.callTool('theme_studio_validate_widget_pack', {
      pack: {
        schemaVersion: 1,
        id: 'custom-w-bad',
        slot: 'thinking-card',
        name: 'Unsafe Card',
        renderer: 'astral-ribbon',
        customCss: '</style><script>alert(1)</script>',
      },
    })).data;
    assert.equal(wValBad.safe, false);
    assert.ok(wValBad.blockedPatterns.includes('</style>'));

    // Tool 11: export_widget_share
    const wExport = (await client.callTool('theme_studio_export_widget_share', {
      slot: 'telemetry-deck',
      prefix: 'AGYW1:',
    })).data;
    assert.equal(wExport.ok, true);
    assert.ok(wExport.shareCode.startsWith('AGYW1:'));
  } finally {
    await client.close();
    await mediaSrv.close();
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
  assert.equal(THEME_STUDIO_TOOLS.length, 11);
});

test('G-012: theme-studio-mcp-installer merges without clobbering sibling servers or existing .agy-bak', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e4-inst-'));
  try {
    const mcpPath = path.join(tmpRoot, 'mcp_config.json');
    const skillDir = path.join(tmpRoot, 'skills', 'antigravity-theme-studio');
    const originalDoc = {
      mcpServers: {
        'existing-server': { command: 'python', args: ['server.py'] },
      },
    };
    const originalRaw = JSON.stringify(originalDoc, null, 2);
    fs.writeFileSync(mcpPath, originalRaw, 'utf8');

    const pre = getThemeStudioMcpStatus({ mcpConfigPath: mcpPath, skillTargetDir: skillDir, suiteRoot: ROOT });
    assert.equal(pre.registered, false);
    assert.equal(pre.siblingServersCount, 1);

    const inst1 = installThemeStudioMcp({ mcpConfigPath: mcpPath, skillTargetDir: skillDir, suiteRoot: ROOT, dataDir: path.join(tmpRoot, 'data') });
    assert.equal(inst1.ok, true);
    assert.equal(inst1.skillCopied, true);
    assert.equal(inst1.status.registered, true);
    assert.equal(inst1.status.skillInstalled, true);
    assert.equal(inst1.status.backupExists, true);

    const bak1 = fs.readFileSync(`${mcpPath}.agy-bak`, 'utf8');
    assert.equal(bak1, originalRaw);

    // Mutate config and re-install: backup must remain untouched!
    installThemeStudioMcp({ mcpConfigPath: mcpPath, skillTargetDir: skillDir, suiteRoot: ROOT, dataDir: path.join(tmpRoot, 'data2') });
    const bak2 = fs.readFileSync(`${mcpPath}.agy-bak`, 'utf8');
    assert.equal(bak2, originalRaw);

    const merged = JSON.parse(fs.readFileSync(mcpPath, 'utf8'));
    assert.deepEqual(merged.mcpServers['existing-server'], originalDoc.mcpServers['existing-server']);
    assert.ok(merged.mcpServers[MCP_SERVER_KEY]);

    const uninst = uninstallThemeStudioMcp({ mcpConfigPath: mcpPath, skillTargetDir: skillDir, suiteRoot: ROOT });
    assert.equal(uninst.ok, true);
    assert.equal(uninst.status.registered, false);
    assert.equal(uninst.status.skillInstalled, false);

    const afterUninst = JSON.parse(fs.readFileSync(mcpPath, 'utf8'));
    assert.deepEqual(afterUninst.mcpServers['existing-server'], originalDoc.mcpServers['existing-server']);
    assert.equal(afterUninst.mcpServers[MCP_SERVER_KEY], undefined);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

// ---------- G-013 Tests ----------

test('G-013: ASAR integrity fuse detector blocks locked executables and allows unlocked executables', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e4-fuse-'));
  try {
    const exeName = process.platform === 'win32' ? 'Antigravity.exe' : (process.platform === 'darwin' ? 'Antigravity' : 'antigravity');
    const appDir = process.platform === 'darwin' ? path.join(tmpDir, 'Contents') : tmpDir;
    const resDir = process.platform === 'darwin' ? path.join(appDir, 'Resources') : path.join(appDir, 'resources');
    const exeDir = process.platform === 'darwin' ? path.join(appDir, 'MacOS') : appDir;
    fs.mkdirSync(resDir, { recursive: true });
    fs.mkdirSync(exeDir, { recursive: true });

    const asarPath = path.join(resDir, 'app.asar');
    AsarArchive.createArchive(asarPath, {
      'package.json': JSON.stringify({ name: 'mock-host', main: 'dist/main.js' }),
      'dist/main.js': 'console.log("host");\n',
      'dist/preload.js': 'console.log("preload");\n',
    });

    const exePath = path.join(exeDir, exeName);
    const lockedExe = Buffer.concat([
      Buffer.from('MZ\x00\x00MOCK_EXE_HEADER_ElectronAsar', 'utf8'),
      Buffer.from(ELECTRON_FUSE_SENTINEL, 'ascii'),
      Buffer.from([1, 6, 0x30, 0x30, 0x30, 0x30, 0x31, 0x30]), // index 4 == '1'
      Buffer.from('TAIL', 'ascii'),
    ]);
    fs.writeFileSync(exePath, lockedExe);

    const detLocked = detectAsarIntegrityLock({ resourcesDir: resDir });
    assert.equal(detLocked.fuseFound, true);
    assert.equal(detLocked.integrityEnabled, true);
    assert.equal(detLocked.hasElectronAsarResource, true);
    assert.equal(detLocked.blocked, true);

    const blockedHost = applyHostAsarPatch({ resourcesDir: resDir, confirmed: true });
    assert.equal(blockedHost.ok, false);
    assert.equal(blockedHost.blockedByIntegrityLock, true);

    const blockedStartup = applyStartupAsarPatch({ resourcesDir: resDir, confirmed: true });
    assert.equal(blockedStartup.ok, false);
    assert.equal(blockedStartup.blockedByIntegrityLock, true);

    // Now set fuse index 4 == '0' -> unlocked
    const unlockedExe = Buffer.from(lockedExe);
    unlockedExe[unlockedExe.indexOf(Buffer.from(ELECTRON_FUSE_SENTINEL, 'ascii')) + ELECTRON_FUSE_SENTINEL.length + 2 + 4] = 0x30;
    fs.writeFileSync(exePath, unlockedExe);

    const detUnlocked = detectAsarIntegrityLock({ resourcesDir: resDir });
    assert.equal(detUnlocked.fuseFound, true);
    assert.equal(detUnlocked.integrityEnabled, false);
    assert.equal(detUnlocked.blocked, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('G-013: Synthetic app.asar consent gate, third-party & .bak preservation, dual patch apply/restore, and rollback', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e4-asar-'));
  try {
    const resDir = path.join(tmpDir, 'resources');
    fs.mkdirSync(resDir, { recursive: true });
    const asarPath = path.join(resDir, 'app.asar');
    const bakPath = path.join(resDir, 'app.asar.bak');

    const thirdPartyMain = [
      'const host = 1;',
      "'__ANTIGRAVITY_CHINESE_LOCALIZATION_START__';",
      'globalThis.__L10N_KEEP__ = "chinese-toolkit-ok";',
      "'__ANTIGRAVITY_CHINESE_LOCALIZATION_END__';",
    ].join('\n');

    const thirdPartyPreload = [
      'const preloadBase = 2;',
      "'__ANTIGRAVITY_MEME_RENDERER_START__';",
      'globalThis.__MEME_KEEP__ = "meme-ok";',
      "'__ANTIGRAVITY_MEME_RENDERER_END__';",
    ].join('\n');

    const binaryBlob = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xfe, 0xed, 0xfa, 0xce]);
    AsarArchive.createArchive(asarPath, {
      'package.json': JSON.stringify({ name: 'mock-antigravity', main: 'dist/main.js' }),
      'dist/main.js': thirdPartyMain,
      'dist/preload.js': thirdPartyPreload,
      'assets/sample.bin': binaryBlob,
    });
    const originalAsarBytes = fs.readFileSync(asarPath);
    const customExistingBak = Buffer.from('ORIGINAL_UPSTREAM_BACKUP_SENTINEL');
    fs.writeFileSync(bakPath, customExistingBak);

    // 1. Consent gate rejects when confirmed !== true
    const noConsentHost = applyHostAsarPatch({ resourcesDir: resDir });
    assert.equal(noConsentHost.ok, false);
    assert.equal(noConsentHost.requiresConfirmation, true);
    assert.equal(fs.readFileSync(asarPath).equals(originalAsarBytes), true);

    const noConsentStartup = applyStartupAsarPatch({ resourcesDir: resDir, confirmed: false });
    assert.equal(noConsentStartup.ok, false);
    assert.equal(noConsentStartup.requiresConfirmation, true);
    assert.equal(fs.readFileSync(asarPath).equals(originalAsarBytes), true);

    // 2. Rollback fault leaves ASAR intact
    const rollbackRes = applyHostAsarPatch({ resourcesDir: resDir, confirmed: true, _failAfterStage: true });
    assert.equal(rollbackRes.ok, false);
    assert.equal(rollbackRes.rolledBack, true);
    assert.equal(fs.readFileSync(asarPath).equals(originalAsarBytes), true);

    // 3. Apply Host Loader & 0ms Startup patches cleanly
    const apHost = applyHostAsarPatch({ resourcesDir: resDir, confirmed: true });
    assert.equal(apHost.ok, true);
    assert.equal(apHost.status.patched, true);
    assert.equal(apHost.status.hasLocalization, true);
    assert.equal(apHost.status.hasMemeRenderer, true);
    assert.equal(fs.readFileSync(bakPath).equals(customExistingBak), true);

    const apStart = applyStartupAsarPatch({ resourcesDir: resDir, confirmed: true });
    assert.equal(apStart.ok, true);
    assert.equal(apStart.status.patched, true);
    assert.equal(fs.readFileSync(bakPath).equals(customExistingBak), true);

    // Both patched scripts must remain valid JS and retain third-party blocks + binary blob
    const mainPatched = AsarArchive.readFile(asarPath, 'dist/main.js').toString('utf8');
    const preloadPatched = AsarArchive.readFile(asarPath, 'dist/preload.js').toString('utf8');
    assert.doesNotThrow(() => new vm.Script(mainPatched));
    assert.doesNotThrow(() => new vm.Script(preloadPatched));
    assert.ok(mainPatched.includes(HOST_ASAR_MARK_START) && mainPatched.includes(HOST_ASAR_MARK_END));
    assert.ok(mainPatched.includes("'__ANTIGRAVITY_CHINESE_LOCALIZATION_START__'"));
    assert.ok(preloadPatched.includes(STARTUP_ASAR_MARK_START) && preloadPatched.includes(STARTUP_ASAR_MARK_END));
    assert.ok(preloadPatched.includes("'__ANTIGRAVITY_MEME_RENDERER_START__'"));
    assert.equal(AsarArchive.readFile(asarPath, 'assets/sample.bin').equals(binaryBlob), true);

    // 4. Re-apply idempotency check (single marked block, not duplicated)
    const apHostAgain = applyHostAsarPatch({ resourcesDir: resDir, confirmed: true });
    assert.equal(apHostAgain.ok, true);
    const mainRe = AsarArchive.readFile(asarPath, 'dist/main.js').toString('utf8');
    assert.equal(mainRe.split(HOST_ASAR_MARK_START).length - 1, 1);

    // 5. Lossless restore preserves third-party markers, binary blob & `.bak`
    const rsHost = restoreHostAsarPatch({ resourcesDir: resDir });
    const rsStart = restoreStartupAsarPatch({ resourcesDir: resDir });
    assert.equal(rsHost.ok, true);
    assert.equal(rsHost.action, 'restored');
    assert.equal(rsStart.ok, true);
    assert.equal(rsStart.action, 'restored');

    const finalMain = AsarArchive.readFile(asarPath, 'dist/main.js').toString('utf8');
    const finalPreload = AsarArchive.readFile(asarPath, 'dist/preload.js').toString('utf8');
    assert.equal(finalMain.includes(HOST_ASAR_MARK_START), false);
    assert.equal(finalPreload.includes(STARTUP_ASAR_MARK_START), false);
    assert.ok(finalMain.includes('globalThis.__L10N_KEEP__ = "chinese-toolkit-ok";'));
    assert.ok(finalPreload.includes('globalThis.__MEME_KEEP__ = "meme-ok";'));
    assert.equal(AsarArchive.readFile(asarPath, 'assets/sample.bin').equals(binaryBlob), true);
    assert.equal(fs.readFileSync(bakPath).equals(customExistingBak), true);
    assert.equal(getHostAsarStatus({ resourcesDir: resDir }).patched, false);
    assert.equal(getStartupAsarStatus({ resourcesDir: resDir }).patched, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Epoch 4 Static Redlines: zero :has(, zero .innerText, zero taskkill across G-012 & G-013 modules', () => {
  const files = [
    'shared/theme-studio-mcp.cjs',
    'shared/theme-studio-mcp-installer.cjs',
    'Antigravity-Dream-Skin/src/domain/asar-patcher.cjs',
    'Antigravity-Dream-Skin/src/domain/startup-asar-patcher.cjs',
  ];
  const hasRe = new RegExp(':' + 'has\\s*\\(');
  const innerRe = new RegExp('\\.inner' + 'Text\\b');
  const killRe = new RegExp('\\btask' + 'kill\\b', 'i');
  for (const rel of files) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(hasRe.test(content), false, `${rel} must not contain relational pseudo-selector`);
    assert.equal(innerRe.test(content), false, `${rel} must not reference innerText`);
    if (rel.includes('asar-patcher')) {
      assert.equal(killRe.test(content), false, `${rel} must never call taskkill`);
    }
  }
});
