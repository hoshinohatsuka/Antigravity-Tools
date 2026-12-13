'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const {
  isPrivateOrReservedIp,
  assertSafeQuotaUrl,
  parseGenericQuotaJson,
  createCustomQuotaService,
} = require('../shared/custom-quota-service.cjs');
const {
  MAX_ISSUE_URL_LEN,
  sanitizeDiagnosticText,
  buildDiagnosticBundle,
  exportDiagnosticToFile,
} = require('../shared/diagnostic-bundle.cjs');
const { LoopbackMediaServer } = require('../Antigravity-Dream-Skin/src/domain/media-server.cjs');
const { DreamSkinThemeLoader } = require('../Antigravity-Dream-Skin/src/domain/theme-loader.cjs');
const { STARTUP_STYLES } = require('../Antigravity-Dream-Skin/src/host/startup-runtime.cjs');
const { buildHakimiThemeCss, buildHostHakimiThemeBootstrapScript } = require('../Antigravity-Dream-Skin/src/host/hakimi-theme/hakimi-theme-css.cjs');
const { buildHakimiSplashRendererSource } = require('../Antigravity-Dream-Skin/src/host/hakimi-theme/hakimi-splash-runtime.cjs');

test('custom-quota-service blocks SSRF (private/loopback/metadata/HTTP/DNS-rebinding) & defeats __KEEP__ API key theft', async () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:169.254.169.254']) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Must classify ${ip} as private/reserved`);
  }
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('2606:4700:4700::1111'), false);

  for (const badUrl of [
    'http://api.example.com/quota',
    'https://localhost/quota',
    'https://127.0.0.1/quota',
    'https://169.254.169.254/latest/meta-data',
    'https://[::1]/quota',
    'https://user:pass@api.example.com/quota',
  ]) {
    await assert.rejects(() => assertSafeQuotaUrl(badUrl, async () => [{ address: '1.1.1.1', family: 4 }]));
  }

  await assert.rejects(
    () => assertSafeQuotaUrl('https://rebind.example.com/quota', async () => [{ address: '10.0.0.8', family: 4 }]),
    /SSRF/
  );

  const okUrl = await assertSafeQuotaUrl('https://api.example.com/v1/quota', async () => [{ address: '93.184.216.34', family: 4 }]);
  assert.equal(okUrl, 'https://api.example.com/v1/quota');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakimi-quota-'));
  try {
    const authHeadersSeen = [];
    const svc = createCustomQuotaService({
      dataDir: tmpDir,
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      fetchFn: async (_url, opts) => {
        authHeadersSeen.push(opts.headers.Authorization || '');
        return { ok: true, status: 200, json: async () => ({ quota: 750000, used_quota: 250000 }) };
      },
    });

    await svc.saveConfig({ planName: 'NewAPI', apiUrl: 'https://good.example.com/quota', apiKey: 'sk-real-secret-9999' });
    const pub1 = svc.getPublicState();
    assert.equal(pub1.hasApiKey, true);
    assert.equal(JSON.stringify(pub1).includes('sk-real-secret-9999'), false, 'Public state must mask API key');

    const ref1 = await svc.refresh(true);
    assert.equal(ref1.ok, true);
    assert.equal(ref1.quota.remainingPct, 75);
    assert.equal(authHeadersSeen[0], 'Bearer sk-real-secret-9999');

    // Attacker tries changing apiUrl with __KEEP__ to steal old key!
    await svc.saveConfig({ apiUrl: 'https://evil.example.com/steal', apiKey: '__KEEP__' });
    const pub2 = svc.getPublicState();
    assert.equal(pub2.hasApiKey, false, 'Changing apiUrl with __KEEP__ must wipe stored API key');
    await svc.refresh(true);
    assert.equal(authHeadersSeen[1], '', 'Changed URL must receive empty Authorization header');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('parseGenericQuotaJson accurately handles NewAPI quota+used_quota and percentage fields', () => {
  const newApi = parseGenericQuotaJson({ data: { quota: 500000, used_quota: 500000 } });
  assert.equal(newApi.percent, 50);
  const ratio = parseGenericQuotaJson({ remaining: 30, total: 100 });
  assert.equal(ratio.percent, 30);
});

test('diagnostic-bundle sanitizes JSON secrets, escaped Windows paths, JWT, AKIA, Cookie & caps issueUrl <= 2048', () => {
  const dirty = [
    '{"apiKey":"sk-secret-1234567890abcdef","token":"ghp_1234567890abcdef1234"}',
    'Path: C:\\\\Users\\\\AliceDev\\\\.antigravity-tools\\\\secret.json',
    'Auth: Basic dXNlcjpwYXNzMTIz',
    'Cookie: session_id=abc123def; Path=/',
    'JWT: eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
    'AWS: AKIAIOSFODNN7EXAMPLE',
    'Proxy: https://admin:superpass@proxy.example.com/path',
  ].join('\n');

  const clean = sanitizeDiagnosticText(dirty);
  for (const leak of ['sk-secret', 'ghp_123456', 'AliceDev', 'dXNlcjpwYXNzMTIz', 'abc123def', 'SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c', 'AKIAIOSFODNN7EXAMPLE', 'superpass']) {
    assert.equal(clean.includes(leak), false, `Sanitizer leaked sensitive string: ${leak}\nGot:\n${clean}`);
  }

  const bundle = buildDiagnosticBundle({
    description: 'X'.repeat(5000) + ' C:\\Users\\BobUser\\logs',
    configSummary: { theme: 'crystal', apiKey: 'should-never-appear' },
  });
  assert.ok(bundle.issueUrl.length <= MAX_ISSUE_URL_LEN, `Issue URL exceeded cap: ${bundle.issueUrl.length}`);
  assert.equal(bundle.fullMarkdown.includes('BobUser'), false);
  assert.equal(bundle.fullMarkdown.includes('should-never-appear'), false);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakimi-diag-'));
  try {
    const exported = exportDiagnosticToFile(tmpDir, bundle);
    assert.equal(fs.existsSync(exported), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('media-server authenticates /hakimi-theme/* routes with ETag 304 and HTTP 206 Range streaming', async () => {
  const ms = new LoopbackMediaServer();
  await ms.start();
  try {
    const base = `http://127.0.0.1:${ms.port}`;

    // 1. Missing token -> 403
    const unauth = await fetch(`${base}/hakimi-theme/plates/grain-tile.png`);
    assert.equal(unauth.status, 403);

    // 2. Traversal attempt (encoded dots/slashes bypass client URL normalization so server containment check handles it) -> 404
    const trav = await fetch(`${base}/hakimi-theme/plates/..%2F..%2Fpackage.json?token=${ms.token}`);
    assert.equal(trav.status, 404);

    // 3. Valid plate request returns 200 + ETag -> conditional 304
    const okRes = await fetch(`${base}/hakimi-theme/plates/grain-tile.png?token=${ms.token}`);
    assert.equal(okRes.status, 200);
    const etag = okRes.headers.get('etag');
    assert.ok(etag, 'ETag header must be present');

    const condRes = await fetch(`${base}/hakimi-theme/plates/grain-tile.png?token=${ms.token}`, {
      headers: { 'If-None-Match': etag },
    });
    assert.equal(condRes.status, 304);

    // 4. Transcoded wallpaper supports HTTP 206 Range streaming
    const vidRange = await fetch(`${base}/hakimi-theme/wallpapers/hakimi-starlight-bg.mp4?token=${ms.token}`, {
      headers: { Range: 'bytes=0-31' },
    });
    assert.equal(vidRange.status, 206);
    const buf = await vidRange.arrayBuffer();
    assert.equal(buf.byteLength, 32);
  } finally {
    await ms.close();
  }
});

test('theme-loader resolves built-in Hakimi wallpapers & degrades gracefully when missing', () => {
  const loader = new DreamSkinThemeLoader({ rootDir: path.join(ROOT, 'Antigravity-Dream-Skin') });
  const vid = loader.resolveActive({ activeWallpaper: 'hakimi-starlight-video' }, { includeDataUrl: false });
  assert.equal(vid.id, 'hakimi-starlight-video');
  assert.equal(vid.mime, 'video/mp4');
  assert.equal(vid.mediaType, 'video');

  const still = loader.resolveActive({ activeWallpaper: 'hakimi-starlight-still' }, { includeDataUrl: false });
  assert.equal(still.id, 'hakimi-starlight-still');
  assert.equal(still.mime, 'image/jpeg');

  const missingLoader = new DreamSkinThemeLoader({
    rootDir: path.join(ROOT, 'Antigravity-Dream-Skin'),
    hakimiWallpapersDir: path.join(os.tmpdir(), 'nonexistent-hakimi-wp-' + Date.now()),
  });
  const fallback = missingLoader.resolveActive({ activeWallpaper: 'hakimi-starlight-video' }, { includeDataUrl: false });
  assert.equal(fallback.id, 'builtin', 'Must gracefully fall back to builtin when Hakimi wallpaper is missing');
});

test('Hakimi startup splash & CSS runtimes match contract and pass static security hygiene scan', () => {
  assert.ok(STARTUP_STYLES.includes('hakimi-live-coding'));
  const css = buildHakimiThemeCss({ preset: 'crystal', mediaOrigin: 'http://127.0.0.1:1234', mediaToken: 'tok' });
  assert.ok(css.includes('crystal') && css.includes('/hakimi-theme/plates/grain-tile.png?token=tok'));
  assert.equal(buildHostHakimiThemeBootstrapScript({ preset: 'off' }).includes('__agyHakimiThemeV1'), true);
  assert.ok(buildHakimiSplashRendererSource().includes('28-FACET CRYSTAL ENGINE READY'));

  const scanDirs = [
    path.join(ROOT, 'Antigravity-HakimiLoop-Pet'),
    path.join(ROOT, 'Antigravity-Dream-Skin/src/host/hakimi-theme'),
    path.join(ROOT, 'shared/custom-quota-service.cjs'),
    path.join(ROOT, 'shared/diagnostic-bundle.cjs'),
    path.join(ROOT, 'src-hub/domains/hakimi-loop-ipc.cjs'),
    path.join(ROOT, 'src-hub/renderer/hub-hakimi-loop.cjs'),
  ];
  const files = [];
  function collect(target) {
    const st = fs.statSync(target);
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(target)) collect(path.join(target, name));
    } else if (/\.(c?js|html|css|json)$/i.test(target)) {
      files.push(target);
    }
  }
  for (const d of scanDirs) collect(d);

  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(content.includes('CanvasRenderingContext2D.prototype'), false, `${f} must not patch CanvasRenderingContext2D.prototype`);
    assert.equal(/body:has\(/.test(content), false, `${f} must not use slow body:has() selectors`);
    assert.equal(content.includes('--remote-allow-origins=*'), false, `${f} must never re-enable remote-allow-origins`);
    assert.equal(/Access-Control-Allow-Origin.*null/i.test(content), false, `${f} must not allow Origin: null`);
    assert.equal(/\bhoshi\b/i.test(content), false, `${f} must not hardcode personal OS username`);
  }
});
