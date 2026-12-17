'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PET_ROOT = path.join(ROOT, 'Antigravity-Physics-Pet');

const {
  MAX_CONNECTIONS,
  TOKEN_RE,
  isValidHexToken,
  timingSafeTokenEqual,
  TcpBridgeServer,
} = require(path.join(PET_ROOT, 'electron', 'tcp-bridge.cjs'));
const {
  isForbiddenIp,
  resolvePublicAddress,
  normalizeSubscriptionUrl,
  allowIcsPath,
  readAllowlistedIcs,
} = require(path.join(PET_ROOT, 'electron', 'assist-io.cjs'));
const {
  ccStatus,
  ccInstall,
  ccUninstall,
  codexStatus,
  codexInstall,
  dshStatus,
  dshInstall,
  dshUninstall,
  agyStatus,
  agyInstall,
} = require(path.join(PET_ROOT, 'electron', 'hook-patchers.cjs'));
const {
  computeEffectiveScale,
  physicalRectToCss,
  pointInHitRects,
} = require(path.join(PET_ROOT, 'electron', 'desktop-watcher.cjs'));
const {
  DEFAULT_SKINS,
  createPhysicsPetService,
} = require(path.join(PET_ROOT, 'electron', 'pet-service.cjs'));
const {
  DEFAULT_HUB_CONFIG,
  sanitizeHubConfig,
  ensureToolsDataDir,
} = require(path.join(ROOT, 'src-hub', 'migration.cjs'));
const {
  computePresetApplication,
  computePresetRestore,
} = require(path.join(ROOT, 'shared', 'workspace-presets.cjs'));
const { buildTrayMenuTemplate } = require(path.join(ROOT, 'src-hub', 'domains', 'tray-menu.cjs'));
const { createPhysicsPetRuntime } = require(path.join(ROOT, 'src-hub', 'domains', 'physics-pet-ipc.cjs'));
const {
  SELF_UPDATE_SYNC_DIRS,
  PROTECTED_RELATIVE_PREFIXES,
} = require(path.join(ROOT, 'shared', 'self-updater.cjs'));

function makeTmpDir(prefix = 'agy-pp-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function canCreateSymlink(targetFile, linkFile) {
  try {
    fs.symlinkSync(targetFile, linkFile);
    return true;
  } catch {
    return false;
  }
}

test('PP-1: TcpBridgeServer enforces 64-hex CSPRNG token, CSRF rejection, connection cap, and fail-safe DND pass', async () => {
  const validTok = crypto.randomBytes(32).toString('hex');
  assert.equal(TOKEN_RE.test(validTok), true);
  assert.equal(isValidHexToken(validTok), true);
  assert.equal(isValidHexToken('short'), false);
  assert.equal(isValidHexToken(validTok.toUpperCase()), false);
  assert.equal(timingSafeTokenEqual(validTok, validTok), true);
  assert.equal(timingSafeTokenEqual(validTok, '0'.repeat(64)), false);
  assert.equal(MAX_CONNECTIONS, 32);

  const receivedEvents = [];
  const srv = new TcpBridgeServer({
    port: 0,
    token: validTok,
    maxConnections: 3,
    onEvent: (ev) => receivedEvents.push(ev),
  });
  const started = await srv.start();
  assert.ok(started.port > 0 && started.error === null);

  try {
    // 1. Reject raw HTTP/CSRF probe
    await new Promise((resolve) => {
      const sock = net.connect({ host: '127.0.0.1', port: started.port });
      let closed = false;
      sock.on('connect', () => sock.write('GET / HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n'));
      sock.on('close', () => { closed = true; resolve(); });
      sock.on('error', () => { closed = true; resolve(); });
      setTimeout(() => { if (!closed) { sock.destroy(); resolve(); } }, 500);
    });
    assert.equal(receivedEvents.length, 0);

    // 2. Reject wrong token
    await new Promise((resolve) => {
      const sock = net.connect({ host: '127.0.0.1', port: started.port });
      sock.on('connect', () => sock.write(JSON.stringify({ token: 'f'.repeat(64), event: 'Stop', session_id: 's1' }) + '\n'));
      sock.on('close', () => resolve());
      sock.on('error', () => resolve());
    });
    assert.equal(receivedEvents.length, 0);

    // 2b. Reject oversized line (>64 KiB)
    await new Promise((resolve) => {
      const sock = net.connect({ host: '127.0.0.1', port: started.port });
      sock.on('error', () => resolve());
      sock.on('close', () => resolve());
      sock.on('connect', () => sock.write('x'.repeat(70000) + '\n'));
    });

    // 3. Enforce maxConnections = 3 (4th idle socket destroyed immediately)
    const held = [];
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => {
        const s = net.connect({ host: '127.0.0.1', port: started.port }, resolve);
        s.on('error', () => {});
        held.push(s);
      });
    }
    const extraRejected = await new Promise((resolve) => {
      const s4 = net.connect({ host: '127.0.0.1', port: started.port });
      s4.on('close', () => resolve(true));
      s4.on('error', () => resolve(true));
      setTimeout(() => resolve(false), 600);
    });
    for (const s of held) {
      try { s.destroy(); } catch {}
    }
    assert.equal(extraRejected, true);

    // 4. DND / hidden overlay -> PermissionRequest fails-safe with empty line (`pass`), NEVER `allow`
    srv.setOverlayState({ ready: true, hidden: true });
    const permReply = await new Promise((resolve) => {
      const s = net.connect({ host: '127.0.0.1', port: started.port });
      let data = '';
      s.on('connect', () => s.write(JSON.stringify({ token: validTok, event: 'PermissionRequest', session_id: 's2' }) + '\n'));
      s.on('data', (c) => { data += c.toString('utf8'); });
      s.on('close', () => resolve(data));
      s.on('error', () => resolve(data));
    });
    assert.equal(permReply.trim(), '');
    assert.equal(permReply.includes('"allow"'), false);

    // 5. injectLocalEvent forwards Antigravity local telemetry cleanly when overlay is visible & ready
    srv.setOverlayState({ ready: true, hidden: false });
    srv.injectLocalEvent({ event: 'PreInvocation', provider: 'agy', session_id: 'agy:conv1', cwd: ROOT });
    assert.equal(receivedEvents.some((e) => e.provider === 'agy' && e.event === 'PreInvocation'), true);
  } finally {
    await srv.stop();
  }
});

test('PP-2: assist-io blocks SSRF IPv4/IPv6/mapped ranges and enforces .ics allowlist', async () => {
  const forbidden = [
    '127.0.0.1',
    '10.0.0.1',
    '172.16.5.1',
    '192.168.1.20',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '::1',
    'fc00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
    'not-an-ip',
  ];
  for (const ip of forbidden) {
    assert.equal(isForbiddenIp(ip), true, `Expected ${ip} to be forbidden`);
  }
  assert.equal(isForbiddenIp('8.8.8.8'), false);
  assert.equal(isForbiddenIp('2606:4700:4700::1111'), false);

  assert.equal(normalizeSubscriptionUrl('webcal://example.com/cal.ics').toString(), 'https://example.com/cal.ics');
  assert.throws(() => normalizeSubscriptionUrl('file:///etc/passwd'));
  assert.throws(() => normalizeSubscriptionUrl('ftp://example.com/cal.ics'));
  await assert.rejects(() => resolvePublicAddress('localhost'), /Blocked local hostname/);
  await assert.rejects(() => resolvePublicAddress('169.254.169.254'), /Blocked non-public/);
  await assert.rejects(
    () => resolvePublicAddress('rebind.example', async () => [{ address: '127.0.0.1', family: 4 }]),
    /Blocked DNS target/,
  );

  const tmp = makeTmpDir('agy-pp-ics-');
  try {
    const allowlist = path.join(tmp, 'allowlist.json');
    const txtFile = path.join(tmp, 'secret.txt');
    const icsFile = path.join(tmp, 'team.ics');
    const unallowedIcs = path.join(tmp, 'other.ics');
    fs.writeFileSync(txtFile, 'nope', 'utf8');
    fs.writeFileSync(icsFile, 'BEGIN:VCALENDAR\nEND:VCALENDAR\n', 'utf8');
    fs.writeFileSync(unallowedIcs, 'BEGIN:VCALENDAR\nEND:VCALENDAR\n', 'utf8');

    assert.throws(() => allowIcsPath(txtFile, allowlist), /\.ics/);
    assert.throws(() => readAllowlistedIcs(unallowedIcs, allowlist), /allowlist/);

    const norm = allowIcsPath(icsFile, allowlist);
    assert.equal(readAllowlistedIcs(norm, allowlist).includes('VCALENDAR'), true);

    const linkIcs = path.join(tmp, 'link.ics');
    if (canCreateSymlink(icsFile, linkIcs)) {
      assert.throws(() => allowIcsPath(linkIcs, allowlist), /symlink/i);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('PP-3: hook-patchers Default-OFF, install-only .clawd-backup, Codex direct Node, DSH fences & fail-safe agy PreToolUse pass', () => {
  const tmp = makeTmpDir('agy-pp-hooks-');
  try {
    const token = crypto.randomBytes(32).toString('hex');
    const tokFile = path.join(tmp, 'token.txt');
    fs.writeFileSync(tokFile, token + '\n', 'utf8');
    const opts = {
      homeDir: tmp,
      claudeDir: path.join(tmp, '.claude'),
      codexDir: path.join(tmp, '.codex'),
      dshDir: path.join(tmp, '.dsh'),
      geminiConfigDir: path.join(tmp, '.gemini', 'config'),
      dshPluginDir: path.join(tmp, 'dsh-plugin'),
    };

    // Default-OFF before explicit user opt-in
    assert.equal(ccStatus(opts).installed, false);
    assert.equal(codexStatus(opts).installed, false);
    assert.equal(dshStatus(opts).installed, false);
    assert.equal(agyStatus(opts).installed, false);

    // Claude install + backup once + clean uninstall
    fs.mkdirSync(opts.claudeDir, { recursive: true });
    const claudeSettingsPath = path.join(opts.claudeDir, 'settings.json');
    fs.writeFileSync(claudeSettingsPath, JSON.stringify({ theme: 'dark' }, null, 2), 'utf8');
    ccInstall({ ...opts, port: 47326, token, tokenFile: tokFile, permission: true });
    assert.equal(ccStatus(opts).installed, true);
    assert.equal(ccStatus(opts).permission, true);
    assert.equal(fs.existsSync(claudeSettingsPath + '.clawd-backup'), true);
    ccUninstall(opts);
    assert.equal(ccStatus(opts).installed, false);
    assert.equal(JSON.parse(fs.readFileSync(claudeSettingsPath, 'utf8')).theme, 'dark');

    // Codex uses direct node invocation (zero PowerShell)
    codexInstall({ ...opts, port: 47326, token, tokenFile: tokFile, permission: false });
    const codexRaw = fs.readFileSync(path.join(opts.codexDir, 'hooks.json'), 'utf8');
    assert.equal(codexStatus(opts).installed, true);
    assert.equal(/powershell/i.test(codexRaw), false);
    assert.equal(codexRaw.includes('hook-client.cjs'), true);

    // DSH paired fences preserve external YAML config
    fs.mkdirSync(opts.dshDir, { recursive: true });
    const patchYml = path.join(opts.dshDir, 'cordis.patch.yml');
    fs.writeFileSync(patchYml, 'plugins:\n  user-plugin:\n    enabled: true\n', 'utf8');
    dshInstall({ ...opts, port: 47326, token, tokenFile: tokFile, permission: false });
    assert.equal(dshStatus(opts).installed, true);
    const dshBody = fs.readFileSync(patchYml, 'utf8');
    assert.equal(dshBody.includes('# >>> antigravity-physics-pet'), true);
    assert.equal(dshBody.includes('# <<< antigravity-physics-pet'), true);
    dshUninstall(opts);
    assert.equal(dshStatus(opts).installed, false);
    assert.equal(fs.readFileSync(patchYml, 'utf8').includes('user-plugin:'), true);

    // Antigravity opt-in install & fail-safe PreToolUse when TCP port unreachable (`{"decision":"allow"}` = normal pass, NEVER `auto_approve`)
    agyInstall({ ...opts, port: 47326, token, tokenFile: tokFile, permission: true });
    assert.equal(agyStatus(opts).installed, true);
    assert.equal(agyStatus(opts).permission, true);

    const clientPath = path.join(PET_ROOT, 'electron', 'hook-client.cjs');
    const hookRun = spawnSync(
      process.execPath,
      [clientPath, '--provider', 'agy', '--port', '59997', '--token-file', tokFile, '--event', 'PreToolUse', '--ask'],
      {
        input: JSON.stringify({
          conversationId: 'c-1',
          toolCall: { name: 'run_command', id: 't-1', arguments: { command: 'rm -rf /tmp/test' } },
        }),
        encoding: 'utf8',
      },
    );
    assert.equal(hookRun.status, 0);
    const decisionObj = JSON.parse(String(hookRun.stdout || '{}').trim());
    assert.equal(decisionObj.decision, 'allow');
    assert.notEqual(decisionObj.decision, 'auto_approve');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('PP-4: Issue #11 computeEffectiveScale & physicalRectToCss eliminate TextScaleFactor clipping drift', () => {
  const scale = computeEffectiveScale(
    { width: 2560, height: 1528 },
    { cssWidth: 1600, cssHeight: 955, dpr: 1.5 },
    1.5,
  );
  assert.ok(Math.abs(scale.scaleX - 1.6) < 1e-6);
  assert.ok(Math.abs(scale.scaleY - 1.6) < 1e-6);

  const cssRect = physicalRectToCss(
    { left: 1920, top: 0, right: 3840, bottom: 1528, primary: true },
    { x: 0, y: 0 },
    scale,
  );
  assert.equal(cssRect.left, 1200);
  assert.equal(cssRect.right, 2400);
  assert.equal(cssRect.bottom, 955);
  assert.equal(pointInHitRects({ x: 150, y: 200 }, [[100, 150, 220, 260]]), true);
  assert.equal(pointInHitRects({ x: 50, y: 200 }, [[100, 150, 220, 260]]), false);
});

test('PP-5: Hub integration, presets, tray menu, preloads, packager whitelist & zero forbidden APIs', async () => {
  assert.equal(DEFAULT_SKINS.length, 10);
  assert.equal(DEFAULT_HUB_CONFIG.physicsPetEnabled, false);
  assert.equal(sanitizeHubConfig({}).physicsPetEnabled, false);

  const tmp = makeTmpDir('agy-pp-hub-');
  try {
    const paths = ensureToolsDataDir({ homeDir: tmp, targetDir: path.join(tmp, '.antigravity-tools') });
    assert.equal(fs.existsSync(paths.physicsPetDir), true);

    // Preset mute & lossless restore for physicsPetEnabled
    const appRes = computePresetApplication('claude-code-desktop', {
      currentSkin: { enabled: true },
      currentLabs: {},
      currentHub: { catPetEnabled: true, hachimiPetEnabled: true, physicsPetEnabled: true },
    });
    assert.equal(appRes.hubPatch.physicsPetEnabled, false);
    assert.equal(appRes.nextSnapshot.hub.physicsPetEnabled, true);
    const restoreRes = computePresetRestore({
      currentSkin: appRes.skinPatch,
      currentLabs: appRes.labsPatch,
      currentHub: { prePresetSnapshot: appRes.nextSnapshot },
    });
    assert.equal(restoreRes.hubPatch.physicsPetEnabled, true);

    // Zero windows/integration changes when enabled=false + zero-invasive Agy telemetry path
    const svc = createPhysicsPetService({
      dataDir: paths.physicsPetDir,
      homeDir: tmp,
      enabled: false,
    });
    const st = svc.getState();
    assert.equal(st.enabled, false);
    assert.equal(st.overlayRunning, false);
    assert.equal(st.integrations.agyTelemetry, false);
    svc.setAgyTelemetry(true);
    assert.equal(svc.getIntegrationsStatus().agyTelemetry, true);
    svc.feedAntigravityTelemetry({ hiveSnap: { conversationId: 'c1', active: true }, contextSnap: { compacted: false } });

    // Tray menu contains unified ⚡ 物理桌宠 submenu
    const tpl = buildTrayMenuTemplate({
      app: { quit() {} },
      dialog: { showMessageBox: async () => ({ response: 1 }) },
      shell: { openPath: async () => '' },
      paths,
      s: { enabled: true, activeCssThemes: [] },
      catSnap: { settings: {} },
      hachimiState: {},
      hs: {},
      actLabel: 'idle',
      ctxLabel: 'ctx',
      cssThemesList: [],
      activeCssSet: new Set(),
      promptList: [],
      skinSettings: { getAll: () => ({}), update: (x) => x },
      loader: { nextWallpaper: () => '' },
      cyberLabs: { get: () => false, update() {}, setCodeGalaxy() {} },
      stardustRpg: { getSnapshot: () => ({ balance: 0 }), rollGacha: () => ({}) },
      mobileConnectManager: { getBridgeSnapshot: () => ({}), getEffectiveBridgePort: () => 28016 },
      getHubCfg: () => ({ physicsPetEnabled: false }),
      setHubCfg() {},
      getHostController: () => null,
      getCatService: () => null,
      getHachimiService: () => null,
      getPhysicsPetService: () => svc,
      openHub() {},
      pushHubState() {},
      rebuildTrayMenu() {},
      toggleCssThemeById: async () => {},
      insertPromptTextOrCopy: async () => {},
      exportConversationWithDialog: async () => {},
      syncSpatialServices: async () => {},
      executePetStunt: async () => {},
      getRememberedHostProfile: () => null,
      restoreHostFromMemory: async () => {},
      persistBoundHostProfile() {},
      launchStartupManager: () => true,
      markQuitting() {},
    });
    const physicsMenu = tpl.find((item) => String(item.label || '').includes('物理桌宠'));
    assert.ok(physicsMenu && Array.isArray(physicsMenu.submenu));
    assert.equal(physicsMenu.submenu.some((i) => String(i.label || '').includes('78 项调教面板')), true);

    // IPC runtime routes telemetry & actions safely
    const handlers = new Map();
    const rt = createPhysicsPetRuntime({
      ipcMain: { handle(ch, fn) { handlers.set(ch, fn); } },
      paths,
      trustedHub: () => false,
      updateHubConfig: (p) => p,
      getHubCfg: () => ({ physicsPetEnabled: false, petsLowGpuIdle: false }),
      buildFullSnapshot: () => ({}),
    });
    assert.equal(typeof handlers.get('tools:physics-pet-action'), 'function');
    assert.equal(await handlers.get('tools:physics-pet-action')({}, 'get-state'), null);
    await rt.stop();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // Preloads must ONLY require('electron')
  for (const preloadFile of [
    path.join(ROOT, 'src-hub', 'preload.cjs'),
    path.join(PET_ROOT, 'electron', 'overlay-preload.cjs'),
  ]) {
    const src = fs.readFileSync(preloadFile, 'utf8');
    const reqs = [...src.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
    assert.deepEqual(reqs, ['electron'], `${path.basename(preloadFile)} must only require('electron')`);
  }

  // Packagers & self-updater whitelist guards
  assert.equal(SELF_UPDATE_SYNC_DIRS.includes('Antigravity-Physics-Pet'), true);
  assert.equal(PROTECTED_RELATIVE_PREFIXES.includes('Antigravity-Physics-Pet/skins/'), true);
  assert.equal(PROTECTED_RELATIVE_PREFIXES.includes('Antigravity-Physics-Pet/node_modules/'), true);
  for (const pkgScript of [
    path.join(ROOT, 'tools', 'build-installers.cjs'),
    path.join(ROOT, 'tools', 'lib', 'stage-app.cjs'),
  ]) {
    const src = fs.readFileSync(pkgScript, 'utf8');
    assert.equal(src.includes("'Antigravity-Physics-Pet'"), true);
    assert.equal(src.includes("['dist', 'electron', 'LICENSE']"), true);
    assert.equal(src.includes("['skins', 'src', 'node_modules', 'tests', 'scripts']"), true);
  }

  // Zero literal forbidden process-kill command across runtime/source files
  const forbiddenCmd = 'task' + 'kill';
  const checkDirs = [
    path.join(PET_ROOT, 'electron'),
    path.join(PET_ROOT, 'native'),
    path.join(PET_ROOT, 'src'),
    path.join(ROOT, 'src-hub', 'domains', 'physics-pet-ipc.cjs'),
    path.join(ROOT, 'src-hub', 'renderer', 'hub-physics-pet.cjs'),
  ];
  const walkAndCheck = (target) => {
    const st = fs.statSync(target);
    if (st.isDirectory()) {
      for (const ent of fs.readdirSync(target)) walkAndCheck(path.join(target, ent));
    } else if (/\.(c?js|mjs|ts|cs)$/i.test(target)) {
      const txt = fs.readFileSync(target, 'utf8').toLowerCase();
      assert.equal(txt.includes(forbiddenCmd), false, `Forbidden token found in ${target}`);
    }
  };
  for (const d of checkDirs) walkAndCheck(d);
});
