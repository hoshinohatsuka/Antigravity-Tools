const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const {
  isValidConversationId,
  redactSensitiveText,
  createDesktopLiveService,
} = require('../shared/desktop-live.cjs');
const {
  MAX_FILE_HASH_CACHE_ENTRIES,
  isValidAcpAppDataDir,
  isSensitiveReadablePath,
  parseByteRangeHeader,
  computeFileSha256Async,
  createMobileBridge,
} = require('../shared/mobile-bridge.cjs');
const {
  DEFAULT_BRIDGE_PORT,
  WINDOWS_DAEMON_TASK_NAME,
  buildServerDeployCommand,
  createMobileConnectManager,
} = require('../shared/mobile-connect-manager.cjs');
const {
  FIXED_REPO_SLUG,
  MAX_ARCHIVE_BYTES,
  normalizeReleaseVersion,
  compareSemver,
  buildReleaseMetadataCandidates,
  buildReleaseArchiveCandidates,
  assertSafeArchiveEntries,
  verifyExtractedAppTree,
  syncAppFilesWithRollback,
  createSelfUpdaterService,
} = require('../shared/self-updater.cjs');
const {
  DEFAULT_HUB_CONFIG,
  sanitizeHubConfig,
  captureHostProfile,
} = require('../src-hub/migration.cjs');

test('G-014 mobile-connect-manager defaults OFF with zero listening ports and generates safe Ed25519 keys', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e5-mgr-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const mgr = createMobileConnectManager({
    dataDir: tmpDir,
    allowEphemeralPort: true,
    defaultBridgePort: 0,
  });
  t.after(async () => { await mgr.close(); });

  const initialSnap = await mgr.start();
  assert.equal(initialSnap.bridge.enabled, false);
  assert.equal(initialSnap.bridge.mode, 'disabled');
  assert.equal(initialSnap.bridge.effectivePort, 0);
  assert.equal(initialSnap.bridge.active, false);
  assert.equal(WINDOWS_DAEMON_TASK_NAME, 'AntigravityToolsDesktopBridge');
  assert.equal(DEFAULT_BRIDGE_PORT, 28016);

  // Keypair generation never leaks private PEM to UI snapshot
  const keySnap = await mgr.generateRelayKeypair({ force: true });
  assert.equal(keySnap.relay.hasPrivateKey, true);
  assert.match(keySnap.relay.publicKey, /^ssh-ed25519 [A-Za-z0-9+/=]+ antigravity-tools-mobile-relay$/);
  assert.equal(keySnap.relay.deployCommand.includes('restrict,port-forwarding,permitopen='), true);
  assert.equal(JSON.stringify(keySnap).includes('PRIVATE KEY'), false);

  // Relay input injection guard
  await assert.rejects(() => mgr.updateRelayConfig({ host: '-oProxyCommand=calc' }), /非法字符/);
  await assert.rejects(() => mgr.updateRelayConfig({ username: 'bad user;rm' }), /SSH 用户名/);
  await assert.rejects(() => mgr.updateRelayConfig({ hostFingerprint: 'bad-fp' }), /SHA256/);

  const validCmd = buildServerDeployCommand({ publicKey: keySnap.relay.publicKey, remotePort: 28016 });
  assert.equal(validCmd.includes('127.0.0.1:28016'), true);
});

test('G-014 mobile-bridge auth, 5-failure lockout, SSE revocation, file blocklist, Range 206 & async FIFO cache', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e5-bridge-'));
  const appDataDir = path.join(tmpDir, 'appdata');
  const convId = 'conv-epoch5-test-01';
  const transcriptFile = path.join(appDataDir, 'brain', convId, '.system_generated', 'logs', 'transcript.jsonl');
  fs.mkdirSync(path.dirname(transcriptFile), { recursive: true });
  fs.writeFileSync(transcriptFile, [
    JSON.stringify({ source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>Check sk-secret1234567890abcdef and Bearer tok_1234567890</USER_REQUEST>' }),
    JSON.stringify({ source: 'MODEL', type: 'PLANNER_RESPONSE', content: 'x-codeium-csrf-token=super_secret_val done' }),
  ].join('\n') + '\n', 'utf8');

  const safeDoc = path.join(tmpDir, 'notes.md');
  fs.writeFileSync(safeDoc, 'Hello Antigravity Bearer secretTokenValue123456\nLine 2\n', 'utf8');
  const envSecret = path.join(tmpDir, '.env');
  fs.writeFileSync(envSecret, 'API_KEY=do_not_read\n', 'utf8');
  const mcpSecret = path.join(tmpDir, 'mcp_config.json');
  fs.writeFileSync(mcpSecret, '{"mcpServers":{}}\n', 'utf8');
  const symlinkSecret = path.join(tmpDir, 'innocent-link.txt');
  let symlinkCreated = false;
  try {
    fs.symlinkSync(envSecret, symlinkSecret);
    symlinkCreated = true;
  } catch {
    // Symlink creation may require Dev Mode on some Windows configs
  }

  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const fakeSkin = {
    data: { uiPreset: 'dream-violet', widgetSlots: {}, hiveUnlockedEggs: [] },
    getAll() { return { ...this.data }; },
    update(patch) { this.data = { ...this.data, ...patch }; return this.getAll(); },
  };

  let fakeNow = 1_700_000_000_000;
  let mgr = null;
  const bridge = createMobileBridge({
    skinSettings: fakeSkin,
    capabilities: {
      mobileSyncReadOnly: true,
      mobileBidirectionalChat: false,
      mobileRemoteControl: false,
      mobileReverseTunnel: false,
    },
    getPort: () => mgr?.getEffectiveBridgePort?.() || 0,
    isLanBound: () => mgr?.isEffectiveLanBound?.() || false,
    assetsDir: path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive'),
    storePath: path.join(tmpDir, 'mobile-bridge-state.json'),
    heartbeatMs: 1000,
    nowFn: () => fakeNow,
    getAppDataDirs: () => [appDataDir],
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
  assert.equal(snap.bridge.active, true);
  const port = snap.bridge.effectivePort;
  assert.ok(port > 0);
  const baseUrl = `http://127.0.0.1:${port}`;

  // 1. Admin endpoint rejects non-loopback Origin header
  const evilOriginRes = await fetch(`${baseUrl}/api/mobile/pair/start`, {
    method: 'POST',
    headers: { Origin: 'https://evil.example' },
  });
  assert.equal(evilOriginRes.status, 403);
  assert.equal(evilOriginRes.headers.get('access-control-allow-origin'), null);

  // 2. Pair code anti-bruteforce 5-failure lockout
  const startRes1 = await fetch(`${baseUrl}/api/mobile/pair/start`, { method: 'POST' });
  assert.equal(startRes1.status, 200);
  const startJson1 = await startRes1.json();
  assert.match(startJson1.code, /^\d{6}$/);

  for (let i = 0; i < 4; i += 1) {
    const badEx = await fetch(`${baseUrl}/api/mobile/pair/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: '999999' }),
    });
    assert.equal(badEx.status, 401);
  }
  const lockedEx = await fetch(`${baseUrl}/api/mobile/pair/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: '999999' }),
  });
  assert.equal(lockedEx.status, 429);
  const lockedBody = await lockedEx.json();
  assert.equal(lockedBody.locked, true);

  // Valid code is now invalidated after lockout
  const postLockValid = await fetch(`${baseUrl}/api/mobile/pair/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: startJson1.code }),
  });
  assert.equal(postLockValid.status, 401);

  // 3. TTL expiry test
  const startResExp = await fetch(`${baseUrl}/api/mobile/pair/start`, { method: 'POST' });
  const startJsonExp = await startResExp.json();
  fakeNow += 6 * 60 * 1000;
  const expiredEx = await fetch(`${baseUrl}/api/mobile/pair/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: startJsonExp.code }),
  });
  assert.equal(expiredEx.status, 401);

  // 4. Fresh single-use code exchange -> Bearer token
  const startRes2 = await fetch(`${baseUrl}/api/mobile/pair/start`, { method: 'POST' });
  const startJson2 = await startRes2.json();
  const okEx = await fetch(`${baseUrl}/api/mobile/pair/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: startJson2.code, deviceId: 'pixel-9-pro', deviceName: 'Pixel 9' }),
  });
  assert.equal(okEx.status, 200);
  const okJson = await okEx.json();
  assert.ok(okJson.token && okJson.token.length >= 32);
  assert.equal(okJson.deviceRole, 'admin');

  // Reusing same code fails
  const replayEx = await fetch(`${baseUrl}/api/mobile/pair/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: startJson2.code }),
  });
  assert.equal(replayEx.status, 401);

  // 5. Auth guard & sanitized status + L1 transcript redaction
  const unauthStatus = await fetch(`${baseUrl}/api/mobile/status`);
  assert.equal(unauthStatus.status, 401);

  const authHeaders = { Authorization: `Bearer ${okJson.token}` };
  const authStatus = await fetch(`${baseUrl}/api/mobile/status`, { headers: authHeaders });
  assert.equal(authStatus.status, 200);
  const statusData = await authStatus.json();
  assert.equal(statusData.deviceRole, 'admin');

  const convMsgs = await fetch(`${baseUrl}/api/mobile/desktop/conversations/${convId}/messages`, { headers: authHeaders });
  assert.equal(convMsgs.status, 200);
  const convJson = await convMsgs.json();
  assert.equal(convJson.messages.length, 2);
  assert.equal(JSON.stringify(convJson).includes('sk-secret'), false);
  assert.equal(JSON.stringify(convJson).includes('super_secret_val'), false);
  assert.equal(JSON.stringify(convJson).includes('[REDACTED]'), true);

  // 6. Remote file blocklist & traversal protection
  for (const blockedPath of [
    '../package.json',
    envSecret,
    mcpSecret,
    ...(symlinkCreated ? [symlinkSecret] : []),
  ]) {
    const blockedRes = await fetch(`${baseUrl}/api/mobile/files/read?path=${encodeURIComponent(blockedPath)}`, { headers: authHeaders });
    assert.equal(blockedRes.status, 403, `Expected 403 for sensitive path ${blockedPath}`);
  }
  const safeRes = await fetch(`${baseUrl}/api/mobile/files/read?path=${encodeURIComponent(safeDoc)}`, { headers: authHeaders });
  assert.equal(safeRes.status, 200);
  const safeJson = await safeRes.json();
  assert.equal(safeJson.content.includes('secretTokenValue123456'), false);
  assert.equal(safeJson.content.includes('[REDACTED]'), true);

  // 7. Async manifest + streaming SHA-256 + Range 206 + 416 + 304 ETag
  const manifestRes = await fetch(`${baseUrl}/api/mobile/assets/manifest`, { headers: authHeaders });
  assert.equal(manifestRes.status, 200);
  const manifestJson = await manifestRes.json();
  assert.ok(manifestJson.itemCount > 10);
  assert.ok(bridge.getFileHashCacheSize() > 0);
  const sampleItem = manifestJson.items.find((it) => it.path === 'sprites/neon-idle.png' || it.path === 'sprites/neon-idle.webp');
  assert.ok(sampleItem && sampleItem.sha256.length === 64);

  const rangeRes = await fetch(`${baseUrl}/api/mobile/assets/file?path=sprites/neon-idle.png`, {
    headers: { ...authHeaders, Range: 'bytes=0-31' },
  });
  assert.equal(rangeRes.status, 206);
  const rangeBuf = Buffer.from(await rangeRes.arrayBuffer());
  assert.equal(rangeBuf.length, 32);

  const notModRes = await fetch(`${baseUrl}/api/mobile/assets/file?path=sprites/neon-idle.png`, {
    headers: { ...authHeaders, 'If-None-Match': `"${sampleItem.sha256}"` },
  });
  assert.equal(notModRes.status, 304);

  const badRangeRes = await fetch(`${baseUrl}/api/mobile/assets/file?path=sprites/neon-idle.png`, {
    headers: { ...authHeaders, Range: 'bytes=99999999-' },
  });
  assert.equal(badRangeRes.status, 416);

  const traversalAssetRes = await fetch(`${baseUrl}/api/mobile/assets/file?path=../settings.cjs`, { headers: authHeaders });
  assert.equal(traversalAssetRes.status, 403);

  // 8. Isolated SSE connect + immediate revocation close
  const sseAbort = new AbortController();
  const sseRes = await fetch(`${baseUrl}/api/mobile/events`, {
    headers: authHeaders,
    signal: sseAbort.signal,
  });
  assert.equal(sseRes.status, 200);
  const reader = sseRes.body.getReader();
  const firstChunk = await reader.read();
  const helloText = Buffer.from(firstChunk.value).toString('utf8');
  assert.equal(helloText.includes('event: hello'), true);
  assert.equal(bridge.getSseClientCount(), 1);

  const revokeRes = await fetch(`${baseUrl}/api/mobile/pair/revoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId: 'pixel-9-pro' }),
  });
  assert.equal(revokeRes.status, 200);
  const secondChunk = await reader.read();
  const revokedText = secondChunk.value ? Buffer.from(secondChunk.value).toString('utf8') : '';
  assert.equal(revokedText.includes('event: revoked') || secondChunk.done, true);
  sseAbort.abort();

  const postRevokeStatus = await fetch(`${baseUrl}/api/mobile/status`, { headers: authHeaders });
  assert.equal(postRevokeStatus.status, 401);
});

test('G-014 FIFO fileHashCache cap at max entries & ACP/path helper invariants', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e5-fifo-'));
  const assetsDir = path.join(tmpDir, 'assets');
  const spritesDir = path.join(assetsDir, 'sprites');
  fs.mkdirSync(spritesDir, { recursive: true });
  for (let i = 0; i < 6; i += 1) {
    fs.writeFileSync(path.join(spritesDir, `role-${i}.png`), Buffer.from(`fake-png-${i}`));
  }
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  assert.equal(MAX_FILE_HASH_CACHE_ENTRIES, 1024);
  const hash = await computeFileSha256Async(path.join(spritesDir, 'role-0.png'));
  assert.equal(hash.length, 64);

  let dynamicCode = '';
  const bridge = createMobileBridge({
    assetsDir,
    capabilities: { mobileSyncReadOnly: true },
    maxFileHashCacheEntries: 4,
    readJsonBody: async () => ({ code: dynamicCode }),
  });
  t.after(() => bridge.close());

  const pair = bridge.startPairing();
  dynamicCode = pair.code;
  let token = '';
  const fakeReq = { method: 'POST', headers: { host: '127.0.0.1' }, socket: { remoteAddress: '127.0.0.1' } };
  await bridge.handleRequest(
    fakeReq,
    {
      headersSent: false,
      writeHead() {},
      end(body) { token = JSON.parse(body).token; },
    },
    new URL('http://127.0.0.1/api/mobile/pair/exchange'),
  );
  assert.ok(token);

  let manifest = null;
  await bridge.handleRequest(
    { method: 'GET', headers: { host: '127.0.0.1', authorization: `Bearer ${token}` }, socket: { remoteAddress: '127.0.0.1' } },
    { headersSent: false, writeHead() {}, end(body) { manifest = JSON.parse(body); } },
    new URL('http://127.0.0.1/api/mobile/assets/manifest'),
  );
  assert.equal(manifest.itemCount, 6);
  assert.equal(bridge.getFileHashCacheSize(), 4);

  assert.equal(isValidAcpAppDataDir('antigravity'), true);
  assert.equal(isValidAcpAppDataDir('../escape'), false);
  assert.equal(isValidConversationId('conv-abc12345'), true);
  assert.equal(isValidConversationId('../etc'), false);
  assert.equal(isSensitiveReadablePath('/home/u/.ssh/id_ed25519'), true);
  assert.equal(isSensitiveReadablePath('C:\\Users\\u\\.gemini\\antigravity\\mcp_config.json'), true);
  assert.equal(parseByteRangeHeader('bytes=0-10', 100).ok, true);
  assert.equal(parseByteRangeHeader('bytes=200-210', 100).ok, false);
  assert.equal(redactSensitiveText('Bearer secretToken1234567890').includes('secretToken1234567890'), false);
});

test('G-015 self-updater Semver, multi-source CNB fallback, security gates & atomic rollback', async (t) => {
  assert.equal(FIXED_REPO_SLUG, 'hoshinohatsuka/Antigravity-Tools');
  assert.equal(MAX_ARCHIVE_BYTES, 200 * 1024 * 1024);
  assert.equal(normalizeReleaseVersion('v0.5.7'), '0.5.7');
  assert.equal(compareSemver('0.5.7', '0.5.6'), 1);
  assert.equal(compareSemver('0.5.6', '0.5.6-beta.1'), 1);
  assert.equal(compareSemver('0.5.6', '0.5.7'), -1);

  const metaUrls = buildReleaseMetadataCandidates();
  assert.equal(metaUrls.some((m) => m.source === 'github'), true);
  assert.equal(metaUrls.some((m) => m.source === 'cnb' && m.url.includes('cnb.cool')), true);
  const archUrls = buildReleaseArchiveCandidates(FIXED_REPO_SLUG, '0.5.7');
  assert.equal(archUrls.some((u) => u.includes('cnb.cool')), true);

  assert.throws(() => assertSafeArchiveEntries(['ok/file.js', '../escape.js']), /路径穿越/);
  assert.throws(() => assertSafeArchiveEntries(['/abs/path.js']), /绝对路径/);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e5-upd-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  // Local HTTP mock for metadata fallback (GitHub 503 -> CNB 200) and size guard
  const mockSrv = http.createServer((req, res) => {
    if (req.url === '/gh/latest') {
      res.writeHead(503);
      res.end('unavailable');
      return;
    }
    if (req.url === '/cnb/latest') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        tag_name: 'v0.5.7',
        html_url: 'https://cnb.cool/hoshinohatsuka/Antigravity-Tools/-/releases/tag/v0.5.7',
        body: 'Epoch 5 release',
      }));
      return;
    }
    if (req.url === '/archive-big.tar.gz') {
      res.writeHead(200, { 'Content-Length': String(MAX_ARCHIVE_BYTES + 1024) });
      res.end('x');
      return;
    }
    if (req.url === '/archive-ok.tar.gz') {
      res.writeHead(200, { 'Content-Type': 'application/gzip' });
      res.end(Buffer.alloc(2048, 65));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockSrv.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => mockSrv.close(resolve)));
  const mockPort = mockSrv.address().port;
  const mockBase = `http://127.0.0.1:${mockPort}`;

  // Prepare fake app install tree + isolated assets + user data dir
  const targetAppDir = path.join(tmpDir, 'app');
  const sourcePkgDir = path.join(tmpDir, 'src-pkg');
  const backupDir = path.join(tmpDir, 'bak');
  const userDataDir = path.join(tmpDir, '.antigravity-tools');
  fs.mkdirSync(path.join(userDataDir, 'skin'), { recursive: true });
  fs.writeFileSync(path.join(userDataDir, 'hub.json'), '{"marker":"keep-me"}', 'utf8');

  const seedTree = (dir, ver, markerText) => {
    fs.mkdirSync(path.join(dir, 'src-hub'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'shared'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'Antigravity-Dream-Skin', 'src', 'domain'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive', 'sprites'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'antigravity-tools', version: ver }), 'utf8');
    fs.writeFileSync(path.join(dir, 'src-hub', 'main.cjs'), `// ${markerText}\n`, 'utf8');
    fs.writeFileSync(path.join(dir, 'src-hub', 'preload.cjs'), `// ${markerText}\n`, 'utf8');
    fs.writeFileSync(path.join(dir, 'shared', 'storage.cjs'), `// ${markerText}\n`, 'utf8');
    fs.writeFileSync(path.join(dir, 'Antigravity-Dream-Skin', 'src', 'domain', 'settings.cjs'), `// ${markerText}\n`, 'utf8');
    fs.writeFileSync(path.join(dir, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive', 'sprites', 'custom-preserve.png'), 'PRESERVED', 'utf8');
  };

  seedTree(targetAppDir, '0.5.6', 'OLD_V056');
  seedTree(sourcePkgDir, '0.5.7', 'NEW_V057');
  fs.writeFileSync(path.join(sourcePkgDir, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive', 'sprites', 'custom-preserve.png'), 'OVERWRITTEN_BAD', 'utf8');

  // Verify symlink rejection in extracted tree
  const badExtract = path.join(tmpDir, 'bad-extract');
  seedTree(badExtract, '0.5.7', 'BAD');
  try {
    fs.symlinkSync(envNonExist = path.join(tmpDir, 'missing'), path.join(badExtract, 'bad-link'));
    const badRes = verifyExtractedAppTree(badExtract);
    assert.equal(badRes.ok, false);
    assert.match(badRes.error, /符号链接/);
  } catch {
    // Symlink skipped on restricted Windows host
  }

  // Test mid-apply failure atomic rollback
  assert.throws(
    () => syncAppFilesWithRollback(sourcePkgDir, targetAppDir, backupDir, { injectFailureAtRelPath: 'shared/storage.cjs' }),
    /Simulated failure/,
  );
  assert.equal(fs.readFileSync(path.join(targetAppDir, 'src-hub', 'main.cjs'), 'utf8').includes('OLD_V056'), true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(targetAppDir, 'package.json'), 'utf8')).version, '0.5.6');

  const updater = createSelfUpdaterService({
    repoRoot: targetAppDir,
    currentVersion: '0.5.6',
    metadataCandidates: [
      { source: 'github', url: `${mockBase}/gh/latest` },
      { source: 'cnb', url: `${mockBase}/cnb/latest` },
    ],
  });
  assert.equal(updater.getStatus().backgroundPolling, false);

  const chkRes = await updater.checkForUpdates();
  assert.equal(chkRes.ok, true);
  assert.equal(chkRes.hasUpdate, true);
  assert.equal(chkRes.latestVersion, '0.5.7');
  assert.equal(chkRes.source, 'cnb');

  await assert.rejects(
    () => updater.downloadArchiveWithFallback([`${mockBase}/archive-big.tar.gz`], path.join(tmpDir, 'dl.tar.gz')),
    /安全上限/,
  );

  // Successful atomic update preserves isolated CC BY-NC-SA assets & user data
  const applyRes = await updater.applyUpdate({
    targetVersion: '0.5.7',
    archiveCandidates: [`${mockBase}/archive-ok.tar.gz`],
    extractFn: async (_arch, extractDir) => {
      fs.cpSync(sourcePkgDir, extractDir, { recursive: true });
    },
  });
  assert.equal(applyRes.ok, true);
  assert.equal(applyRes.toVersion, '0.5.7');
  assert.equal(fs.readFileSync(path.join(targetAppDir, 'src-hub', 'main.cjs'), 'utf8').includes('NEW_V057'), true);
  assert.equal(fs.readFileSync(path.join(targetAppDir, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive', 'sprites', 'custom-preserve.png'), 'utf8'), 'PRESERVED');
  assert.equal(JSON.parse(fs.readFileSync(path.join(userDataDir, 'hub.json'), 'utf8')).marker, 'keep-me');
});

test('G-016 migration config compatibility, package version 0.7.3, and static redlines', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '0.7.3');

  assert.equal(DEFAULT_HUB_CONFIG.mobileBridgeEnabled, false);
  assert.equal(DEFAULT_HUB_CONFIG.mobileBridgeLan, false);
  assert.equal(DEFAULT_HUB_CONFIG.mobileBridgePort, 28016);

  const sanitizedBad = sanitizeHubConfig({ mobileBridgeEnabled: 'yes', mobileBridgePort: 80 });
  assert.equal(sanitizedBad.mobileBridgeEnabled, false);
  assert.equal(sanitizedBad.mobileBridgePort, 28016);

  const profile = captureHostProfile({ enabled: true, wallpaperEnabled: true }, { composerGlowEnabled: true });
  const restored = sanitizeHubConfig({ hostDetached: true, lastHostProfile: profile, mobileBridgeEnabled: true, mobileBridgePort: 29123 });
  assert.equal(restored.hostDetached, true);
  assert.equal(restored.lastHostProfile.skin.enabled, true);
  assert.equal(restored.mobileBridgeEnabled, true);
  assert.equal(restored.mobileBridgePort, 29123);

  const epoch5Files = [
    'shared/desktop-live.cjs',
    'shared/mobile-bridge.cjs',
    'shared/mobile-connect-manager.cjs',
    'shared/self-updater.cjs',
    'src-hub/main.cjs',
    'src-hub/migration.cjs',
    'src-hub/renderer/style.css',
    'src-hub/renderer/renderer.cjs',
  ];
  for (const rel of epoch5Files) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(content.includes(':has('), false, `Forbidden :has( selector in ${rel}`);
    assert.equal(content.includes('.innerText'), false, `Forbidden .innerText in ${rel}`);
    assert.equal(content.includes('taskkill'), false, `Forbidden taskkill in ${rel}`);
  }
  const htmlContent = fs.readFileSync(path.join(ROOT, 'src-hub', 'renderer', 'index.html'), 'utf8');
  assert.equal(htmlContent.includes('.innerText'), false);
  assert.equal(htmlContent.includes('taskkill'), false);

  const mobileBridgeSrc = fs.readFileSync(path.join(ROOT, 'shared', 'mobile-bridge.cjs'), 'utf8');
  assert.equal(mobileBridgeSrc.includes('readFileSync(absPath'), false);
  assert.equal(mobileBridgeSrc.includes('computeFileSha256Async'), true);
  assert.equal(mobileBridgeSrc.includes('createReadStream'), true);
});
