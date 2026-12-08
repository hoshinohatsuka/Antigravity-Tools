const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.resolve(__dirname, '..');

function buildMaskedClientFrame(opcode, payloadBuf, { fin = true } = {}) {
  const mask = crypto.randomBytes(4);
  const len = payloadBuf.length;
  const header = len < 126
    ? Buffer.from([(fin ? 0x80 : 0x00) | opcode, 0x80 | len])
    : Buffer.from([(fin ? 0x80 : 0x00) | opcode, 0x80 | 126, (len >> 8) & 0xff, len & 0xff]);
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i += 1) masked[i] = payloadBuf[i] ^ mask[i & 3];
  return Buffer.concat([header, mask, masked]);
}

function readNextServerFrame(sock, state) {
  return new Promise((resolve, reject) => {
    const tryParse = () => {
      if (state.buf.length < 2) return false;
      const b0 = state.buf[0];
      const b1 = state.buf[1];
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (state.buf.length < 4) return false;
        len = state.buf.readUInt16BE(2);
        off = 4;
      }
      if (state.buf.length < off + len) return false;
      const payload = state.buf.subarray(off, off + len);
      state.buf = state.buf.subarray(off + len);
      resolve({ fin: (b0 & 0x80) !== 0, opcode: b0 & 0x0f, payload });
      return true;
    };
    if (tryParse()) return;
    const onData = (chunk) => {
      state.buf = Buffer.concat([state.buf, chunk]);
      if (tryParse()) {
        sock.off('data', onData);
        sock.off('error', onErr);
      }
    };
    const onErr = (err) => {
      sock.off('data', onData);
      reject(err);
    };
    sock.on('data', onData);
    sock.once('error', onErr);
  });
}

test('AR-1: self-updater drops third-party proxies and never fetches SHA256SUMS', async (t) => {
  const {
    FIXED_REPO_SLUG,
    buildReleaseArchiveCandidates,
    createSelfUpdaterService,
  } = require(path.join(ROOT, 'shared', 'self-updater.cjs'));

  const archiveUrls = buildReleaseArchiveCandidates(FIXED_REPO_SLUG, '0.7.4');
  assert.ok(archiveUrls.length >= 2);
  assert.equal(archiveUrls.some((u) => /ghfast\.top|gh-proxy\.com/i.test(u)), false);
  assert.equal(archiveUrls.every((u) => /^https:\/\/(?:codeload\.github\.com|github\.com|cnb\.cool)\//i.test(u)), true);

  const updaterSrc = fs.readFileSync(path.join(ROOT, 'shared', 'self-updater.cjs'), 'utf8');
  assert.equal(updaterSrc.includes('SHA256SUMS'), false);

  const archiveBuf = Buffer.alloc(2048, 0x42);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ar1-upd-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const appDir = path.join(tmpDir, 'app');
  const pkgSrcDir = path.join(tmpDir, 'pkg-src');
  for (const [dir, ver, marker] of [[appDir, '0.7.3', 'OLD'], [pkgSrcDir, '0.7.4', 'NEW']]) {
    fs.mkdirSync(path.join(dir, 'src-hub'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'shared'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'Antigravity-Dream-Skin', 'src', 'domain'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'antigravity-tools', version: ver }));
    fs.writeFileSync(path.join(dir, 'src-hub', 'main.cjs'), `// ${marker}\n`);
    fs.writeFileSync(path.join(dir, 'src-hub', 'preload.cjs'), `// ${marker}\n`);
    fs.writeFileSync(path.join(dir, 'shared', 'storage.cjs'), `// ${marker}\n`);
    fs.writeFileSync(path.join(dir, 'Antigravity-Dream-Skin', 'src', 'domain', 'settings.cjs'), `// ${marker}\n`);
  }

  const seenUrls = [];
  const srv = http.createServer((req, res) => {
    seenUrls.push(req.url);
    if (req.url === '/release-ok.tar.gz') {
      res.writeHead(200, { 'Content-Type': 'application/gzip' });
      res.end(archiveBuf);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => srv.close(r)));
  const baseUrl = `http://127.0.0.1:${srv.address().port}`;

  const updater = createSelfUpdaterService({ repoRoot: appDir, currentVersion: '0.7.3' });
  const goodRes = await updater.applyUpdate({
    targetVersion: '0.7.4',
    archiveCandidates: [`${baseUrl}/release-ok.tar.gz`],
    extractFn: async (_a, dir) => fs.cpSync(pkgSrcDir, dir, { recursive: true }),
  });
  assert.equal(goodRes.ok, true);
  assert.equal(goodRes.toVersion, '0.7.4');
  assert.deepEqual(seenUrls, ['/release-ok.tar.gz']);
  assert.equal(fs.readFileSync(path.join(appDir, 'src-hub', 'main.cjs'), 'utf8').includes('NEW'), true);
});

test('AR-2: mobile-bridge defaults capabilities fail-closed and uses async fs.promises for uploads & asset scans', async (t) => {
  const { createMobileBridge } = require(path.join(ROOT, 'shared', 'mobile-bridge.cjs'));
  const { createMobileConnectManager } = require(path.join(ROOT, 'shared', 'mobile-connect-manager.cjs'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ar2-mob-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
  const docFile = path.join(tmpDir, 'note.md');
  fs.writeFileSync(docFile, '# hello\n', 'utf8');

  let mgr = null;
  const bridge = createMobileBridge({
    uploadsBaseDir: tmpDir,
    getPort: () => mgr?.getEffectiveBridgePort?.() || 0,
    storePath: path.join(tmpDir, 'state.json'),
    getAppDataDirs: () => [tmpDir],
  });
  mgr = createMobileConnectManager({
    dataDir: tmpDir,
    mobileBridge: bridge,
    allowEphemeralPort: true,
    defaultBridgeEnabled: true,
    defaultBridgePort: 0,
  });
  t.after(async () => {
    bridge.close();
    await mgr.close();
  });

  const snap = await mgr.start();
  const baseUrl = `http://127.0.0.1:${snap.bridge.effectivePort}`;
  const startRes = await fetch(`${baseUrl}/api/mobile/pair/start`, { method: 'POST' });
  const { code } = await startRes.json();
  const exRes = await fetch(`${baseUrl}/api/mobile/pair/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, deviceId: 'dev-ar2' }),
  });
  const { token } = await exRes.json();
  const headers = { Authorization: `Bearer ${token}` };

  assert.equal((await fetch(`${baseUrl}/api/mobile/files/read?path=${encodeURIComponent(docFile)}`, { headers })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/mobile/desktop/rules`, { headers })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/mobile/theme/import`, { method: 'POST', headers, body: '{}' })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/mobile/acp/validate`, { method: 'POST', headers, body: '{}' })).status, 403);

  const src = fs.readFileSync(path.join(ROOT, 'shared', 'mobile-bridge.cjs'), 'utf8');
  assert.equal(src.includes('fs.promises.readdir'), true);
  assert.equal(src.includes('fs.promises.writeFile'), true);
});

test('AR-3: LoopbackMediaServer uses 256-bit token and blocks parent alias leakage on customSkinDir', async (t) => {
  const { LoopbackMediaServer } = require(path.join(ROOT, 'Antigravity-Dream-Skin', 'src', 'domain', 'media-server.cjs'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ar3-media-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const customParent = path.join(tmpDir, 'custom-parent');
  const customSkin = path.join(customParent, 'nested-skin');
  const hiveDir = path.join(tmpDir, 'hive-assets');
  fs.mkdirSync(customSkin, { recursive: true });
  fs.mkdirSync(path.join(hiveDir, 'sprites'), { recursive: true });
  fs.writeFileSync(path.join(customParent, 'secret.png'), 'TOP_SECRET');
  fs.writeFileSync(path.join(customParent, 'asset-aliases.json'), JSON.stringify({
    'nested-skin/escape.png': 'secret.png',
    'escape.png': 'secret.png',
  }));
  fs.writeFileSync(path.join(hiveDir, 'sprites', 'neon-thinking.webp'), 'HIVE_WEBP');
  fs.writeFileSync(path.join(hiveDir, 'asset-aliases.json'), JSON.stringify({
    'sprites/alias-test.png': 'sprites/neon-thinking.webp',
  }));

  const srv = new LoopbackMediaServer({ hiveAssetsDir: hiveDir, customSkinDir: customSkin });
  await srv.start();
  t.after(() => srv.close());

  assert.equal(srv.token.length, 64);

  const leakRes = await fetch(srv.hiveSpriteUrl('escape.png') + '&skin=custom');
  assert.equal(leakRes.status, 404);

  const hiveAliasRes = await fetch(srv.hiveSpriteUrl('alias-test.png'));
  assert.equal(hiveAliasRes.status, 200);
  assert.equal(await hiveAliasRes.text(), 'HIVE_WEBP');
});

test('AR-4: sanitizeCustomCss allows only HTTPS whitelist / loopback url() and blocks arbitrary external URLs', () => {
  const { sanitizeCustomCss } = require(path.join(ROOT, 'Antigravity-Dream-Skin', 'src', 'domain', 'css-theme-store.cjs'));
  const res = sanitizeCustomCss([
    '.ok1 { background: url("https://raw.githubusercontent.com/org/repo/main/bg.png"); }',
    '.ok2 { background: url(http://127.0.0.1:28016/bg.png); }',
    '.bad1 { background: url("https://evil.example/track.png"); }',
    '.bad2 { background: url(http://evil.example/x.png); }',
  ].join('\n'));
  assert.equal(res.css.includes('https://raw.githubusercontent.com/org/repo/main/bg.png'), true);
  assert.equal(res.css.includes('http://127.0.0.1:28016/bg.png'), true);
  assert.equal(res.css.includes('evil.example'), false);
});

test('AR-5: conversation-tools and fork-tree-store invoke git with shell: false', () => {
  for (const rel of ['shared/conversation-tools.cjs', 'shared/fork-tree-store.cjs']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const calls = src.match(/execFileSync\(\s*["']git["']/g) || [];
    const shellFalse = src.match(/shell:\s*false/g) || [];
    assert.ok(calls.length >= 1);
    assert.ok(shellFalse.length >= calls.length, `Missing shell: false in ${rel}`);
  }
});

test('AR-6: mini-ws enforces RFC 6455 upgrade headers, client masking (1002), continuation frames, and maxPayload (1009)', async (t) => {
  const { WebSocketServer } = require(path.join(ROOT, 'Antigravity-Hachimi-Pet', 'src-app', 'electron', 'mini-ws.cjs'));

  const httpSrv = http.createServer((_req, res) => { res.writeHead(404); res.end(); });
  const wss = new WebSocketServer({ server: httpSrv, maxPayload: 64 });
  const receivedMsgs = [];
  wss.on('connection', (ws) => {
    ws.on('message', (msg) => {
      receivedMsgs.push(msg.toString('utf8'));
      ws.send(`echo:${msg.toString('utf8')}`);
    });
  });

  await new Promise((r) => httpSrv.listen(0, '127.0.0.1', r));
  t.after(() => {
    wss.close();
    return new Promise((r) => httpSrv.close(r));
  });
  const port = httpSrv.address().port;

  // 1. Missing Sec-WebSocket-Version: 13 rejected with 400
  await new Promise((resolve, reject) => {
    const s = net.connect(port, '127.0.0.1', () => {
      s.write(
        'GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\n\r\n`
      );
    });
    let out = '';
    s.on('data', (d) => { out += d.toString('utf8'); });
    s.on('close', () => {
      try {
        assert.equal(out.startsWith('HTTP/1.1 400'), true);
        resolve();
      } catch (e) { reject(e); }
    });
    s.on('error', reject);
  });

  const connectAndHandshake = () => new Promise((resolve, reject) => {
    const s = net.connect(port, '127.0.0.1', () => {
      s.write(
        'GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        'Sec-WebSocket-Version: 13\r\n' +
        `Sec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\n\r\n`
      );
    });
    const st = { buf: Buffer.alloc(0) };
    const onData = (d) => {
      st.buf = Buffer.concat([st.buf, d]);
      const idx = st.buf.indexOf('\r\n\r\n');
      if (idx >= 0) {
        const hdr = st.buf.subarray(0, idx).toString('utf8');
        st.buf = st.buf.subarray(idx + 4);
        s.off('data', onData);
        assert.equal(hdr.startsWith('HTTP/1.1 101'), true);
        resolve({ sock: s, state: st });
      }
    };
    s.on('data', onData);
    s.once('error', reject);
  });

  // 2. Unmasked client frame -> Close 1002
  {
    const { sock, state } = await connectAndHandshake();
    sock.write(Buffer.from([0x81, 0x02, 0x68, 0x69]));
    const frame = await readNextServerFrame(sock, state);
    assert.equal(frame.opcode, 0x08);
    assert.equal(frame.payload.readUInt16BE(0), 1002);
    sock.destroy();
  }

  // 3. Fragmented text + continuation assembly & maxPayload 1009 rejection
  {
    const { sock, state } = await connectAndHandshake();
    sock.write(buildMaskedClientFrame(0x01, Buffer.from('hello '), { fin: false }));
    sock.write(buildMaskedClientFrame(0x00, Buffer.from('world'), { fin: true }));
    const echo = await readNextServerFrame(sock, state);
    assert.equal(echo.opcode, 0x01);
    assert.equal(echo.payload.toString('utf8'), 'echo:hello world');

    sock.write(buildMaskedClientFrame(0x01, Buffer.alloc(70, 0x61), { fin: true }));
    const tooBig = await readNextServerFrame(sock, state);
    assert.equal(tooBig.opcode, 0x08);
    assert.equal(tooBig.payload.readUInt16BE(0), 1009);
    sock.destroy();
  }
});

test('AR-7: Hachimi Pet PreToolUse gate, 90s hook timeout, EncodedCommand launch, node:sqlite catalog & mirror parity', async (t) => {
  const bridgeSrc = fs.readFileSync(path.join(ROOT, 'Antigravity-Hachimi-Pet', 'src-app', 'electron', 'bridge-server.cjs'), 'utf8');
  assert.equal((bridgeSrc.match(/settings\.safetyGateEnabled\)/g) || []).length >= 2, true);

  const forwarderSrc = fs.readFileSync(path.join(ROOT, 'Antigravity-Hachimi-Pet', 'plugin', 'scripts', 'hook-forwarder.mjs'), 'utf8');
  assert.equal(forwarderSrc.includes("ev === 'PreToolUse' ? 90000 : 3500"), true);
  assert.equal(forwarderSrc.includes('}, 75);'), true);

  const hooksCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'Antigravity-Hachimi-Pet', 'plugin', 'hooks.json'), 'utf8'));
  assert.equal(hooksCfg['hachimi-pet-lifecycle'].PreToolUse[0].hooks[0].timeout, 92);

  const launchSrc = fs.readFileSync(path.join(ROOT, 'Antigravity-Hachimi-Pet', 'plugin', 'scripts', 'launch-pet.mjs'), 'utf8');
  assert.equal(launchSrc.includes("'-EncodedCommand'"), true);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ar7-cat-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
  const dbPath = path.join(tmpDir, 'summaries.db');
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE conversation_summaries (
      conversation_id TEXT,
      title TEXT,
      project_id TEXT,
      workspace_uris TEXT,
      source TEXT,
      status TEXT,
      last_user_input_time INTEGER,
      last_modified_time INTEGER,
      parent_conversation_id TEXT,
      nesting_depth INTEGER,
      agent_name TEXT
    );
  `);
  db.prepare('INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    'c-1', 'Test Conv', 'p-1', '["file:///D:/repo"]', 'desktop', 'DONE', 100, 200, null, 0, null
  );
  db.close();

  const { querySummariesDb } = require(path.join(ROOT, 'Antigravity-Hachimi-Pet', 'src-app', 'electron', 'antigravity-catalog.cjs'));
  const rows = await querySummariesDb(dbPath);
  assert.equal(rows.length, 1);
  assert.equal(rows[0][0], 'c-1');
  assert.equal(rows[0][1], 'Test Conv');

  const srcElectron = path.join(ROOT, 'Antigravity-Hachimi-Pet', 'src-app', 'electron');
  const plugElectron = path.join(ROOT, 'Antigravity-Hachimi-Pet', 'plugin', 'app', 'electron');
  for (const name of fs.readdirSync(srcElectron)) {
    assert.deepEqual(
      fs.readFileSync(path.join(srcElectron, name)),
      fs.readFileSync(path.join(plugElectron, name)),
      `Mirror mismatch for ${name}`
    );
  }
});

test('AR-8: leak cleanup, timer unref, parkour proximity preservation, idle GPU backoff, wording & source hashes', () => {
  const { buildHostHorizonOrbBootstrapScript: buildHorizonOrbBootstrapScript } = require(path.join(ROOT, 'Antigravity-Dream-Skin', 'src', 'host', 'horizon-orb-runtime.cjs'));

  const winListeners = new Map();
  const dummyEl = () => ({
    style: {},
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute() {},
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    addEventListener() {},
    removeEventListener() {},
    append() {},
    appendChild() {},
    remove() {},
    getContext: () => null,
  });
  const docEl = dummyEl();
  const fakeWindow = {
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, new Set());
      winListeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      winListeners.get(ev)?.delete(fn);
    },
  };
  const fakeDocument = {
    head: docEl,
    body: docEl,
    documentElement: docEl,
    getElementById: () => null,
    createElement: () => dummyEl(),
  };
  const ctx = {
    window: fakeWindow,
    document: fakeDocument,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    performance: { now: () => 0 },
  };
  vm.runInNewContext(buildHorizonOrbBootstrapScript({ enabled: true }), ctx);
  assert.equal(winListeners.get('pointermove')?.size || 0, 1);
  assert.equal(winListeners.get('pointerup')?.size || 0, 1);
  fakeWindow.__agyHorizonOrbV1.destroy();
  assert.equal(winListeners.get('pointermove')?.size || 0, 0);
  assert.equal(winListeners.get('pointerup')?.size || 0, 0);

  const trackerSrc = fs.readFileSync(path.join(ROOT, 'shared', 'hive-activity-tracker.cjs'), 'utf8');
  assert.equal(trackerSrc.includes('const BRAIN_DIR_CACHE_TTL_MS = 10_000;'), true);

  const catWidgetSrc = fs.readFileSync(path.join(ROOT, 'Antigravity-Cat-Widget', 'src', 'main', 'widget-service.cjs'), 'utf8');
  assert.match(catWidgetSrc, /setParkourMode:\s*\(on\)\s*=>\s*\{\s*parkourEnabled = Boolean\(on\);\s*clearInterval\(parkourTimer\);\s*parkourTimer = null;/);

  for (const rel of ['shared/host.cjs', 'shared/theme-studio-mcp.cjs', 'shared/host-guard.cjs']) {
    assert.equal(fs.readFileSync(path.join(ROOT, rel), 'utf8').includes('.unref?.()'), true, `${rel} missing timer unref`);
  }

  assert.equal(fs.readFileSync(path.join(ROOT, 'src-hub', 'main.cjs'), 'utf8').includes('cachedWallpaperMeta.size >= 256'), true);
  assert.equal(fs.readFileSync(path.join(ROOT, 'shared', 'desktop-live.cjs'), 'utf8').includes('const REDACT_PATTERNS ='), true);
  assert.equal(fs.readFileSync(path.join(ROOT, 'src-labs', 'code-galaxy', 'galaxy-renderer.cjs'), 'utf8').includes('document.hidden ? 600 : 250'), true);
  assert.equal(fs.readFileSync(path.join(ROOT, 'src-labs', 'pixel-rts', 'rts-renderer.cjs'), 'utf8').includes('document.hidden ? 600 :'), true);
  assert.equal(fs.readFileSync(path.join(ROOT, 'tools', 'source-hashes.cjs'), 'utf8').includes('Antigravity-Hachimi-Pet/plugin/app/electron'), true);

  const { NEKO_ZH_OVERRIDES } = require(path.join(ROOT, 'Antigravity-Dream-Skin', 'src', 'domain', 'i18n-catalog.cjs'));
  assert.equal(NEKO_ZH_OVERRIDES.Turbo, undefined);
  assert.equal(fs.readFileSync(path.join(ROOT, 'src-hub', 'renderer', 'renderer.cjs'), 'utf8').includes('已展开全部 13 项功能菜单'), true);
});

test('AR-9: Linux locateLinuxHostExe & configureLinuxConnectEntry support portable Antigravity without StartupSettings.exe', (t) => {
  const { locateLinuxHostExe, configureLinuxConnectEntry, DEBUG_ARGS } = require(path.join(ROOT, 'shared', 'host-guard.cjs'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ar9-linux-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const fakeHome = path.join(tmpDir, 'home');
  const fakeAppSubdir = path.join(fakeHome, 'antigraviti', 'Antigravity-x64');
  const fakeExe = path.join(fakeAppSubdir, 'antigravity');
  const fakeAppsDir = path.join(tmpDir, 'applications');
  const fakeStateDir = path.join(tmpDir, 'state');

  fs.mkdirSync(fakeAppSubdir, { recursive: true });
  fs.mkdirSync(fakeAppsDir, { recursive: true });
  fs.writeFileSync(fakeExe, '#!/bin/sh\necho ok\n', { mode: 0o755 });
  fs.writeFileSync(
    path.join(fakeAppsDir, 'antigravity.desktop'),
    `[Desktop Entry]\nName=Antigravity\nExec="${fakeExe}" %U\nTerminal=false\n`,
    'utf8'
  );

  const located = locateLinuxHostExe({ stateDir: fakeStateDir, appsDir: fakeAppsDir, homeDir: fakeHome, skipProbe: true });
  assert.equal(located, path.resolve(fakeExe));

  const res = configureLinuxConnectEntry({
    hostExe: located,
    stateDir: fakeStateDir,
    appsDir: fakeAppsDir,
  });
  assert.equal(res.ok, true);
  assert.equal(res.repairedCount, 1);
  assert.equal(fs.readFileSync(path.join(fakeStateDir, 'host.txt'), 'utf8').trim(), path.resolve(fakeExe));
  assert.equal(fs.readFileSync(path.join(fakeAppsDir, 'antigravity.desktop'), 'utf8').includes(DEBUG_ARGS), true);
  assert.equal(fs.existsSync(path.join(fakeAppsDir, 'antigravity-tools-connected.desktop')), true);

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src-hub', 'main.cjs'), 'utf8');
  assert.equal(mainSrc.includes("if (process.platform === 'linux') return true;"), true);
  assert.equal(mainSrc.includes('connectLinuxHost()'), true);
});
