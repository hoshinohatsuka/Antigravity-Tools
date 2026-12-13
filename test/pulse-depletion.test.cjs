const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { HOUR, estimateDepletion, buildBrowserDepletionModuleSource } = require('../shared/pulse-depletion.cjs');
const {
  isValidConversationId,
  normalizeConvParam,
  sanitizePulseSettingsPatch,
  createCommunityPulseService,
} = require('../shared/community-pulse-service.cjs');
const { LoopbackMediaServer } = require('../Antigravity-Dream-Skin/src/domain/media-server.cjs');

test('estimateDepletion handles exhausted, draining, resetBound, and flat states accurately', () => {
  const now = 1_750_000_000_000;

  // 1. Exhausted state (remainingPct <= 0) must distinguish depletion: 0 & verdict: 'exhausted'
  const exhausted = estimateDepletion({ remainingPct: 0, resetInSec: 3600, samples: [], now });
  assert.equal(exhausted.depletion, 0);
  assert.equal(exhausted.verdict, 'exhausted');
  assert.equal(exhausted.resetBound, false);

  // 2. Active draining trend (~ -20%/hr)
  const draining = estimateDepletion({
    remainingPct: 40,
    resetInSec: 4 * 3600,
    samples: [
      { t: now - 3 * HOUR, r: 100 },
      { t: now - 2 * HOUR, r: 80 },
      { t: now - 1 * HOUR, r: 60 },
      { t: now, r: 40 },
    ],
    now,
  });
  assert.equal(draining.sampleN, 4);
  assert.ok(draining.slopePctPerHr < -19 && draining.slopePctPerHr > -21);
  assert.ok(draining.depletion > 1.9 * HOUR && draining.depletion < 2.1 * HOUR);
  assert.equal(draining.verdict, 'over');
  assert.equal(draining.resetBound, false);

  // 3. Slow drain that outlasts reset window -> resetBound = true & verdict = 'under'
  const slow = estimateDepletion({
    remainingPct: 80,
    resetInSec: 3600,
    samples: [
      { t: now - 2 * HOUR, r: 84 },
      { t: now - 1 * HOUR, r: 82 },
      { t: now, r: 80 },
    ],
    now,
  });
  assert.equal(slow.resetBound, true);
  assert.equal(slow.verdict, 'under');

  // 4. Browser ESM source contains valid estimateDepletion export
  const esm = buildBrowserDepletionModuleSource();
  assert.match(esm, /export\s+function\s+estimateDepletion/);
});

test('community-pulse-service validates conversation IDs, strips polluted settings keys, and returns hover summary', async () => {
  assert.equal(isValidConversationId('conv-abc12345'), true);
  assert.equal(isValidConversationId('auto'), false);
  assert.equal(isValidConversationId('..//etc/passwd'), false);
  assert.equal(normalizeConvParam(null).kind, 'auto');
  assert.equal(normalizeConvParam('blank').kind, 'blank');
  assert.equal(normalizeConvParam('../bad').kind, 'invalid');
  assert.equal(normalizeConvParam('valid-conv-99').kind, 'explicit');

  const clean = sanitizePulseSettingsPatch({ capMode: 'physical', themeHint: 'claude', conv: 'evil', extra: 1 });
  assert.deepEqual(clean, { capMode: 'physical', themeHint: 'claude' });
  assert.equal('conv' in clean, false);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-svc-'));
  try {
    const svc = createCommunityPulseService({
      appDataDirs: [tmpDir],
      pulseSettingsPath: path.join(tmpDir, 'pulse-settings.json'),
      quotaSnapshotPath: path.join(tmpDir, 'quota.json'),
      telemetryAggregator: {
        getOverview: () => ({ today: { totalTokens: 12345 }, quota: { activePool: { window5h: { remainingPct: 82 }, label: 'Gemini 3 Pro' } } }),
        getDaily: () => [],
      },
    });
    const saved = svc.savePulseSettings({ capMode: 'physical', conv: 'leak-attempt' });
    assert.equal(saved.capMode, 'physical');
    assert.equal('conv' in saved, false);

    const payload = await svc.buildFullTelemetryPayload({ convId: 'auto', compact: true });
    assert.ok(payload && typeof payload === 'object');
    const summary = svc.getQuotaHoverSummary();
    assert.ok(summary && typeof summary === 'object');
    assert.equal('todayTokens' in summary, true);
    svc.stop();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function httpReq(urlStr, opts = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(urlStr, opts, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

test('LoopbackMediaServer gates /api/pulse/* with token auth and removes /api/local-open & /api/kit-prefs', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-http-'));
  const pulseSvc = createCommunityPulseService({
    appDataDirs: [tmpDir],
    pulseSettingsPath: path.join(tmpDir, 'pulse-settings.json'),
    quotaSnapshotPath: path.join(tmpDir, 'quota.json'),
  });
  const srv = new LoopbackMediaServer({
    communityAssetsDir: path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'community-kit'),
    communityPulseService: pulseSvc,
  });

  try {
    await srv.start();
    const base = `http://127.0.0.1:${srv.port}`;

    // Unauthenticated must return 403
    const unauthMetrics = await httpReq(`${base}/api/pulse/metrics`);
    assert.equal(unauthMetrics.status, 403);
    const unauthUi = await httpReq(`${base}/api/pulse/ui`);
    assert.equal(unauthUi.status, 403);

    // Authenticated requests succeed
    const authMetrics = await httpReq(`${base}/api/pulse/metrics?token=${srv.token}`);
    assert.equal(authMetrics.status, 200);
    const parsed = JSON.parse(authMetrics.body);
    assert.ok(parsed && typeof parsed === 'object');

    const authUi = await httpReq(`${base}/api/pulse/ui?token=${srv.token}`);
    assert.equal(authUi.status, 200);
    assert.match(authUi.headers['content-type'] || '', /text\/html/i);
    assert.ok(authUi.body.includes('window.__AGY_PULSE_TOKEN__='));

    const depRes = await httpReq(`${base}/api/pulse/depletion.js?token=${srv.token}`);
    assert.equal(depRes.status, 200);
    assert.match(depRes.body, /estimateDepletion/);

    // Removed legacy community-kit attack surfaces must never serve 200 (GET -> 403/404, POST -> 405)
    const openGet = await httpReq(`${base}/api/local-open?token=${srv.token}`);
    assert.ok([403, 404].includes(openGet.status));
    const openPost = await httpReq(`${base}/api/local-open?token=${srv.token}`, { method: 'POST', body: '{}' });
    assert.equal(openPost.status, 405);
    const prefsGet = await httpReq(`${base}/api/kit-prefs?token=${srv.token}`);
    assert.ok([403, 404].includes(prefsGet.status));
    const prefsPost = await httpReq(`${base}/api/kit-prefs?token=${srv.token}`, { method: 'POST', body: '{}' });
    assert.equal(prefsPost.status, 405);
  } finally {
    await srv.close();
    pulseSvc.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
