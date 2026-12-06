/**
 * @file Epoch 3 (G-009 ~ G-011) unit & integration test suite.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

const {
  MODEL_SELECTOR_RENDERER_META,
  MODEL_REASONING_STYLE_META,
  normalizeModelSelectorRenderer,
  normalizeModelReasoningStyle,
  stepEffortLevel,
  resolveSliderRatio,
  resolveEffortFromRatio,
  resolveAstrolabeEffortFromPoint,
  resolveConstellationEffortFromPoint,
  computeSliderPopoverLayout,
  computeModelSelectorLayout,
  createSerialDriveQueue,
  buildHostModelReasoningBootstrapScript,
} = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/model-reasoning-runtime.cjs'));

const {
  normalizeThinkingCardRenderer,
  normalizeHomeEmblemRenderer,
  normalizeChromeControlsRenderer,
  normalizeTurnNavigatorRenderer,
  buildWidgetRenderersCss,
  buildHostWidgetRenderersBootstrapScript,
} = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/widget-renderers.cjs'));

const { installTheme } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/theme.cjs'));

const {
  resolveModelQuotaGroup,
  resolveModelContextLimit,
  parseQuotaResetDurationMs,
  normalizePlanTier,
  parseContextIndicatorText,
  parseQuotaPanelSnapshot,
  createContextQuotaEvaluator,
} = require(path.join(ROOT, 'shared/quota-context-monitor.cjs'));

const {
  computeLinearDepletionEta,
  computePoolUsageForecast,
  createTelemetryAggregator,
} = require(path.join(ROOT, 'shared/telemetry-aggregator.cjs'));

const { LoopbackMediaServer } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/media-server.cjs'));

const {
  TELEMETRY_DECK_PACK_META,
  normalizeTelemetryDeckRenderer,
  formatCompactTokens,
  formatVelocityRate,
  formatDurationShort,
  pickNekoCommentary,
  buildBattleReportSpec,
  buildHostTelemetryDeckBootstrapScript,
} = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/telemetry-deck-runtime.cjs'));

const {
  PRIVACY_EXEMPT_SELECTORS,
  isPrivacyExemptElement,
  buildHostPrivacyShowcaseBootstrapScript,
} = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/privacy-showcase.cjs'));

const {
  LIGHT_CRYSTAL_LAB_MODES,
  normalizeLightCrystalMode,
  buildLightCrystalCss,
  buildHostLightCrystalBootstrapScript,
} = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/light-crystal-labs.cjs'));

const {
  STARTUP_MIN_LOCK_MS,
  STARTUP_HARD_TIMEOUT_MS,
  normalizeStartupStyle,
  buildHostStartupBootstrapScript,
} = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/startup-runtime.cjs'));

const { DreamSkinSettings, DEFAULT_SETTINGS } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/settings.cjs'));
const { captureHostProfile, mergeRestoredProfile, countActiveHostFeatures } = require(path.join(ROOT, 'src-hub/migration.cjs'));
const { DreamSkinThemeLoader } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/theme-loader.cjs'));

function httpRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, {
      method: options.method || 'GET',
      headers: options.headers || {},
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks),
        });
      });
    });
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

// ---------- G-009 Tests ----------

test('G-009: 9 model selector styles + 4 reasoning paradigms + layout/wheel math', () => {
  assert.equal(MODEL_SELECTOR_RENDERER_META.filter((x) => x.id !== 'native').length, 9);
  assert.equal(MODEL_REASONING_STYLE_META.filter((x) => x.id !== 'native').length, 4);
  assert.equal(normalizeModelSelectorRenderer('official-ms-prism-fan'), 'prism-fan');
  assert.equal(normalizeModelSelectorRenderer('invalid-unknown'), 'native');
  assert.equal(normalizeModelReasoningStyle('official-rc-astrolabe-arc'), 'astrolabe-arc');
  assert.equal(normalizeModelReasoningStyle('unknown'), 'native');

  const levels = ['low', 'medium', 'high', 'xhigh'];
  assert.equal(stepEffortLevel(levels, 'low', 1), 'medium');
  assert.equal(stepEffortLevel(levels, 'xhigh', 1), 'xhigh');
  assert.equal(stepEffortLevel(levels, 'medium', -1), 'low');

  assert.equal(resolveSliderRatio(levels, 'high'), 66.7);
  assert.equal(resolveEffortFromRatio(levels, resolveSliderRatio(levels, 'high') / 100), 'high');
  assert.equal(resolveEffortFromRatio(levels, 0), 'low');
  assert.equal(resolveEffortFromRatio(levels, 1), 'xhigh');

  const astroLeft = resolveAstrolabeEffortFromPoint(levels, -80, -35);
  const astroRight = resolveAstrolabeEffortFromPoint(levels, 80, -35);
  assert.equal(astroLeft, 'low');
  assert.equal(astroRight, 'xhigh');

  const constellationPick = resolveConstellationEffortFromPoint(levels, 208, 32);
  assert.equal(constellationPick, 'xhigh');

  const sliderPos = computeSliderPopoverLayout({
    vw: 1280,
    vh: 800,
    popW: 360,
    popH: 180,
    compRect: { left: 200, top: 680, right: 900, bottom: 780 },
    dockRect: { left: 740, top: 690, right: 890, bottom: 770 },
  });
  assert.ok(sliderPos.left >= 12 && sliderPos.bottom >= 16);

  const selPos = computeModelSelectorLayout({
    vw: 1280,
    vh: 800,
    popW: 520,
    popH: 400,
    compRect: { left: 200, top: 680, right: 900, bottom: 780 },
  });
  assert.ok(selPos.left >= 12 && selPos.bottom >= 16);
});

test('G-009: createSerialDriveQueue serializes concurrent tasks and recovers cleanly after timeout', async () => {
  const queue = createSerialDriveQueue({ timeoutMs: 250 });
  let concurrent = 0;
  let maxConcurrent = 0;
  const order = [];

  // 1. Concurrent normal tasks execute strictly serially
  const pA = queue.enqueue('task-a', async () => {
    concurrent += 1;
    maxConcurrent = Math.max(maxConcurrent, concurrent);
    await new Promise((r) => setTimeout(r, 25));
    order.push('A');
    concurrent -= 1;
    return 'A';
  });
  const pB = queue.enqueue('task-b', async () => {
    concurrent += 1;
    maxConcurrent = Math.max(maxConcurrent, concurrent);
    await new Promise((r) => setTimeout(r, 15));
    order.push('B');
    concurrent -= 1;
    return 'B';
  });
  const [resA, resB] = await Promise.all([pA, pB]);
  assert.equal(resA.ok, true);
  assert.equal(resB.ok, true);
  assert.equal(maxConcurrent, 1);
  assert.deepEqual(order, ['A', 'B']);

  // 2. Timeout aborts stuck task via isAborted() and subsequent task recovers cleanly
  let observedAborted = false;
  const slowTimeoutTask = queue.enqueue('slow-menu', async (isAborted) => {
    await new Promise((r) => setTimeout(r, 130));
    observedAborted = isAborted();
    return 'too-late';
  }, 60);

  const followUpTask = queue.enqueue('fast-switch', async (isAborted) => {
    assert.equal(isAborted(), false);
    order.push('fast-switch');
    return 'ok-fast';
  }, 300);

  const [res1, res2] = await Promise.all([slowTimeoutTask, followUpTask]);
  assert.equal(res1.ok, false);
  assert.equal(res1.timedOut, true);
  assert.equal(res2.ok, true);
  assert.equal(res2.result, 'ok-fast');
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(observedAborted, true);
  assert.deepEqual(order, ['A', 'B', 'fast-switch']);
  assert.equal(queue.isBusy(), false);
  const stats = queue.getStats();
  assert.equal(stats.timedOutCount, 1);
  assert.equal(stats.completedCount, 3);
});

test('G-009: widget-renderers & theme.cjs turnNavigatorStyle + zeroBlur enforcement', () => {
  assert.equal(normalizeThinkingCardRenderer('official-tc-crystal-vault'), 'crystal-vault');
  assert.equal(normalizeHomeEmblemRenderer('official-he-orbital-halo'), 'orbital-halo');
  assert.equal(normalizeChromeControlsRenderer('official-cc-micro-crystal'), 'micro-crystal');
  assert.equal(normalizeTurnNavigatorRenderer('official-nav-prism-capsule'), 'prism-capsule');

  const zeroBlurCss = buildWidgetRenderersCss({
    thinkingCard: 'astral-ribbon',
    homeEmblem: 'cat-crystal',
    chromeControls: 'micro-crystal',
    zeroBlur: true,
  });
  assert.ok(zeroBlurCss.includes('backdrop-filter: none !important'));
  assert.equal(/backdrop-filter\s*:\s*blur/i.test(zeroBlurCss), false);
  assert.equal(/:has\s*\(/.test(zeroBlurCss), false);

  const themeSrc = installTheme.toString();
  assert.ok(themeSrc.includes('#agy-tools-timeline-rail[data-agy-nav-style="prism-capsule"]'));
  assert.ok(themeSrc.includes('#agy-tools-timeline-rail[data-agy-nav-style="subtle-tint"]'));
  assert.ok(themeSrc.includes('#agy-tools-timeline-rail[data-agy-nav-style="minimal-line"]'));
  assert.doesNotThrow(() => new vm.Script(`(${themeSrc})`));

  assert.doesNotThrow(() => new vm.Script(buildHostModelReasoningBootstrapScript({ owner: 'test', widgetSlots: { 'model-selector': 'official-ms-galaxy-map', 'reasoning-control': 'official-rc-gravity-core' } })));
  assert.doesNotThrow(() => new vm.Script(buildHostWidgetRenderersBootstrapScript({ owner: 'test', zeroBlur: true, widgetSlots: { 'thinking-card': 'official-tc-terminal-log', 'home-emblem': 'official-he-cat-crystal', 'chrome-controls': 'official-cc-micro-crystal' } })));
});

// ---------- G-010 Tests ----------

test('G-010: quota-context-monitor cross-tier classification, panel parser & Signal D preemptive reset', () => {
  assert.equal(resolveModelQuotaGroup('Claude Opus 4.6'), 'claude_gpt');
  assert.equal(resolveModelQuotaGroup('GPT-5 Codex'), 'claude_gpt');
  assert.equal(resolveModelQuotaGroup('Gemini 4 Neon'), 'gemini');
  assert.equal(resolveModelQuotaGroup('Orchestrator', true), 'orchestrator');

  assert.equal(resolveModelContextLimit('Gemini 4.0 Pro 1M'), 1_000_000);
  assert.equal(resolveModelContextLimit('Claude Opus 4.6'), 200_000);
  assert.equal(resolveModelContextLimit('GPT-5 Codex'), 272_000);
  assert.equal(resolveModelContextLimit('Gemini 3 Flash'), 256_000);
  assert.ok(parseQuotaResetDurationMs('4h 30m') > 4 * 3_600_000);
  assert.equal(normalizePlanTier('Google AI Ultra'), 'ultra');

  const ctxParsed = parseContextIndicatorText('64.0k / 1M · 6%');
  assert.ok(ctxParsed && ctxParsed.usedTokens === 64000);

  const snap = parseQuotaPanelSnapshot([
    'Gemini Models',
    'Five Hour Limit: 82% remaining (resets in 2h 15m)',
    'Weekly Limit: 91% remaining (resets in 5d 3h)',
    'Claude and GPT models',
    'Five Hour Limit: 0% remaining (resets in 10m)',
    'Weekly Limit: 60% remaining (resets in 4d)',
  ].join('\n'), 1_000_000);
  assert.ok(snap);
  assert.equal(snap.groups.gemini.fiveHourRemainingPct, 82);
  assert.equal(snap.groups.claude_gpt.fiveHourRemainingPct, 0);

  // Signal D preemptive reset overrides stale 0% dom-panel cache once resetAtMs passes
  const evalInst = createContextQuotaEvaluator({ quotaLowPct: 10 });
  const t0 = 1_700_000_000_000;
  const resetAtMs = t0 + 60_000;
  const first = evalInst.evaluate({
    activity: { conversationId: 'conv-1', model: 'Gemini 4 Neon', quotaGroup: 'gemini', quotaState: 'low', quotaResetAt: new Date(resetAtMs).toISOString() },
    domQuota: {
      observedAtMs: t0,
      groups: { gemini: { effectiveRemainingPct: 0, limitWindow: '5h', resetAtMs } },
    },
    nowMs: t0 + 1000,
  });
  assert.equal(first.quotaState, 'low');

  const afterReset = evalInst.evaluate({
    activity: { conversationId: 'conv-1', model: 'Gemini 4 Neon', quotaGroup: 'gemini', quotaState: 'ok' },
    nowMs: resetAtMs + 5000,
  });
  assert.equal(afterReset.quotaState, 'reset');
  assert.equal(afterReset.shouldSpeakQuotaReset, true);
  assert.equal(afterReset.quotaRemainingPct, 100);
});

test('G-010: telemetry-aggregator incremental byte-offset read, 3s TTL cache, forecasts & atomic quota guard', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e3-tele-'));
  try {
    const brainDir = path.join(tmpRoot, 'brain');
    const logDir = path.join(brainDir, 'conv-alpha', '.system_generated', 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    const jsonlPath = path.join(logDir, 'transcript.jsonl');
    const quotaPath = path.join(tmpRoot, 'telemetry-quota-snapshot.json');

    const nowMs = new Date(2026, 5, 15, 14, 30, 0).getTime();
    const row1 = JSON.stringify({
      type: 'PLANNER_RESPONSE',
      model: 'gemini-4-neon',
      timestamp: new Date(nowMs - 600_000).toISOString(),
      usage: { input_tokens: 1200, output_tokens: 450, cache_read_input_tokens: 3000 },
    }) + '\n';
    fs.writeFileSync(jsonlPath, row1, 'utf8');

    let clock = nowMs;
    const agg = createTelemetryAggregator({
      brainDirs: [brainDir],
      quotaSnapshotPath: quotaPath,
      cacheTtlMs: 3000,
      nowFn: () => clock,
    });

    const ov1 = agg.getOverview({ conversationId: 'conv-alpha' });
    assert.equal(ov1.ok, true);
    assert.equal(ov1.today.totalTokens, 4650);
    const bytesAfterFirst = agg.getCacheStats().totalBytesParsed;
    assert.equal(bytesAfterFirst, Buffer.byteLength(row1, 'utf8'));

    // Within 3s TTL, returns cached reference without re-scanning
    clock += 1000;
    const ovCached = agg.getOverview({ conversationId: 'conv-alpha' });
    assert.equal(ovCached.generatedAt, ov1.generatedAt);

    // Append row2 -> advance past TTL -> incrementally parses ONLY row2 bytes
    const row2 = JSON.stringify({
      type: 'PLANNER_RESPONSE',
      model: 'claude-5-5-opus',
      timestamp: new Date(clock).toISOString(),
      usage: { input_tokens: 500, output_tokens: 250, cache_read_input_tokens: 1000 },
    }) + '\n';
    fs.appendFileSync(jsonlPath, row2, 'utf8');
    clock += 3500;

    const ov2 = agg.getOverview({ conversationId: 'conv-alpha' });
    assert.equal(ov2.today.totalTokens, 4650 + 1750);
    assert.equal(agg.getCacheStats().totalBytesParsed, bytesAfterFirst + Buffer.byteLength(row2, 'utf8'));

    // Empty / null snapshot must NOT overwrite existing valid snapshot
    const saveGood = agg.saveQuotaSnapshot({
      planTier: 'ultra',
      groups: {
        gemini: { fiveHourRemainingPct: 80, weeklyRemainingPct: 90, fiveHourResetAtMs: clock + 3_600_000 },
      },
    }, clock);
    assert.equal(saveGood.ok, true);

    const saveBad = agg.saveQuotaSnapshot({}, clock + 1000);
    assert.equal(saveBad.ok, false);
    assert.equal(saveBad.preservedExisting, true);
    assert.equal(saveBad.quota.fiveHourRemainingPct, 80);

    // Least-squares depletion ETA & 3-tier forecast
    const eta = computeLinearDepletionEta([
      { ts: clock - 3_600_000, pct: 90 },
      { ts: clock - 1_800_000, pct: 70 },
      { ts: clock, pct: 50 },
    ], clock);
    assert.ok(eta.burnRatePctPerHour > 39 && eta.burnRatePctPerHour < 41);
    assert.ok(eta.etaMs > 4_000_000);

    const fc = computePoolUsageForecast({
      remainingPct: 50,
      resetAtMs: clock + 4 * 3_600_000,
      sampleEtaMs: eta.etaMs,
      sampleBurnRatePctPerHour: eta.burnRatePctPerHour,
      windowDurationMs: 5 * 3_600_000,
      nowMs: clock,
    });
    assert.equal(fc.basis, 'samples');
    assert.equal(fc.willExhaust, true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('G-010 & G-011: media-server /api/telemetry/* + 64KB cap + /api/startup/video 206 Range', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e3-srv-'));
  const videoPath = path.join(tmpDir, 'intro.mp4');
  fs.writeFileSync(videoPath, Buffer.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'));
  let savedPayloads = [];

  const srv = new LoopbackMediaServer({
    startupVideoPath: videoPath,
    getTelemetryOverview: ({ conversationId }) => ({ ok: true, current: { conversationId }, today: { totalTokens: 12345 } }),
    getTelemetryDaily: ({ days }) => ({ ok: true, days, items: [] }),
    saveTelemetryQuota: (payload) => {
      savedPayloads.push(payload);
      return { ok: true, quota: { synced: true } };
    },
  });

  try {
    await srv.start();
    const base = `http://127.0.0.1:${srv.port}`;

    // Forbidden without token
    const unauth = await httpRequest(`${base}/api/telemetry/overview`);
    assert.equal(unauth.status, 403);

    // Overview + daily
    const ov = await httpRequest(`${base}/api/telemetry/overview?conversationId=abc`, {
      headers: { 'X-Agy-Token': srv.token },
    });
    assert.equal(ov.status, 200);
    assert.equal(JSON.parse(ov.body.toString('utf8')).today.totalTokens, 12345);

    const daily = await httpRequest(`${base}/api/telemetry/daily?days=14`, {
      headers: { 'X-Agy-Token': srv.token },
    });
    assert.equal(daily.status, 200);
    assert.equal(JSON.parse(daily.body.toString('utf8')).days, 14);

    // POST quota-snapshot + 64KB limit
    const postOk = await httpRequest(`${base}/api/telemetry/quota-snapshot`, {
      method: 'POST',
      headers: { 'X-Agy-Token': srv.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ planTier: 'pro', groups: { gemini: { fiveHourRemainingPct: 88 } } }),
    });
    assert.equal(postOk.status, 200);
    assert.equal(savedPayloads.length, 1);

    const postTooBig = await httpRequest(`${base}/api/telemetry/quota-snapshot`, {
      method: 'POST',
      headers: { 'X-Agy-Token': srv.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ junk: 'x'.repeat(70 * 1024) }),
    });
    assert.equal(postTooBig.status, 413);

    // Startup video 206 Range streaming
    const rangeRes = await httpRequest(`${base}/api/startup/video?token=${encodeURIComponent(srv.token)}`, {
      headers: { Range: 'bytes=0-15' },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers['content-type'], 'video/mp4');
    assert.equal(rangeRes.headers['content-range'], 'bytes 0-15/36');
    assert.equal(rangeRes.body.toString('utf8'), '0123456789ABCDEF');
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('G-010: telemetry-deck-runtime 4 paradigms, formatters & vm.Script compile', () => {
  assert.equal(TELEMETRY_DECK_PACK_META.filter((x) => x.id !== 'native').length, 4);
  assert.equal(normalizeTelemetryDeckRenderer('official-td-holo-prism'), 'holo-prism');
  assert.equal(normalizeTelemetryDeckRenderer('official-td-astral-orrery'), 'holo-cone');
  assert.equal(formatCompactTokens(2_540_000), '2.54M');
  assert.equal(formatVelocityRate(1250), '1.3K/m');
  assert.equal(formatDurationShort(3_660_000), '1h 1m');
  assert.ok(typeof pickNekoCommentary({ today: { totalTokens: 500_000 }, current: { cacheHitPct: 72 }, heatmap18w: { currentStreakDays: 4 } }) === 'string');

  const spec = buildBattleReportSpec({
    today: { totalTokens: 88000, turns: 12, cacheHitPct: 68 },
    heatmap18w: { currentStreakDays: 5 },
    current: { model: 'Gemini 4 Neon', contextPct: 42 },
    quota: { synced: true, fiveHourRemainingPct: 76, weeklyRemainingPct: 88 },
  }, 'neon');
  assert.equal(spec.todayTokensText, '88K');
  assert.equal(spec.fiveHourText, '76%');
  assert.equal(spec.weeklyText, '88%');
  assert.equal(spec.contextPct, 42);
  assert.ok(spec.subtitle.includes('Neon'));

  assert.doesNotThrow(() => new vm.Script(buildHostTelemetryDeckBootstrapScript({ owner: 'test', widgetSlots: { 'telemetry-deck': 'official-td-holo-cone' } })));
});

// ---------- G-011 Tests ----------

test('G-011: privacy-showcase exemptions, light-crystal zeroBlur invariant & startup lock/watchdog', () => {
  assert.ok(PRIVACY_EXEMPT_SELECTORS.includes('[data-testid="new-conversation-button"]'));
  assert.ok(PRIVACY_EXEMPT_SELECTORS.includes('[data-has-browser-hole="true"]'));
  assert.equal(isPrivacyExemptElement({ getAttribute: (k) => (k === 'data-testid' ? 'new-conversation-button' : '') }), true);
  assert.equal(isPrivacyExemptElement({ getAttribute: (k) => (k === 'data-has-browser-hole' ? 'true' : '') }), true);
  assert.equal(isPrivacyExemptElement({ tagName: 'webview', getAttribute: () => '' }), true);
  assert.equal(isPrivacyExemptElement({ tagName: 'div', getAttribute: (k) => (k === 'data-testid' ? 'conversation-row-sidebar' : '') }), false);
  assert.doesNotThrow(() => new vm.Script(buildHostPrivacyShowcaseBootstrapScript({ owner: 'test', enabled: true })));

  assert.deepEqual(LIGHT_CRYSTAL_LAB_MODES, ['off', 'liquid', 'prism', 'depth']);
  assert.equal(normalizeLightCrystalMode('liquid'), 'liquid');
  const lcZeroBlurCss = buildLightCrystalCss('liquid', { zeroBlur: true });
  assert.ok(lcZeroBlurCss.includes('backdrop-filter: none !important'));
  assert.equal(/backdrop-filter\s*:\s*blur/i.test(lcZeroBlurCss), false);
  const lcNormalCss = buildLightCrystalCss('prism', { zeroBlur: false });
  assert.ok(/backdrop-filter\s*:\s*blur/i.test(lcNormalCss));
  assert.doesNotThrow(() => new vm.Script(buildHostLightCrystalBootstrapScript({ owner: 'test', mode: 'depth', zeroBlur: true })));

  assert.ok(STARTUP_MIN_LOCK_MS >= 420);
  assert.ok(STARTUP_HARD_TIMEOUT_MS >= 7000);
  assert.equal(normalizeStartupStyle('official-ss-starlight-sketch'), 'starlight-sketch');
  assert.equal(normalizeStartupStyle('custom-video'), 'custom-video');
  assert.doesNotThrow(() => new vm.Script(buildHostStartupBootstrapScript({ owner: 'test', enabled: true, style: 'starlight-sketch' })));
  assert.doesNotThrow(() => new vm.Script(buildHostStartupBootstrapScript({ owner: 'test', enabled: true, style: 'custom-video', startupVideoReady: true })));
});

// ---------- Domain / Migration / Redlines ----------

test('Epoch 3 settings, themeLoader zeroBlur flag & migration detach/restore round-trip', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e3-set-'));
  try {
    const store = new DreamSkinSettings(path.join(tmpDir, 'skin-settings.json'));
    const s = store.update({
      enabled: true,
      wallpaperEnabled: true,
      opacity: 0,
      hivePrivacyMode: true,
      hiveLightCrystalMode: 'prism',
      hiveStartupEnabled: true,
      hiveStartupStyle: 'quick-flash',
      turnNavigatorStyle: 'minimal-line',
      widgetSlots: {
        'model-selector': 'official-ms-aurora-stream',
        'telemetry-deck': 'official-td-holo-nebula',
      },
    });
    assert.equal(s.hivePrivacyMode, true);
    assert.equal(s.hiveLightCrystalMode, 'prism');
    assert.equal(s.hiveStartupEnabled, true);
    assert.equal(s.hiveStartupStyle, 'quick-flash');

    const loader = new DreamSkinThemeLoader();
    const zeroBlurSettings = {
      ...s,
      outputMode: 'wallpaper',
      uiPalettes: {
        ...s.uiPalettes,
        dark: { ...s.uiPalettes.dark, workspaceVeilAlpha: 0, readingAlpha: 0, composerAlpha: 0 },
      },
    };
    const paramsZeroBlur = loader.paramsPayload(zeroBlurSettings);
    assert.equal(paramsZeroBlur.hiveEpoch3.zeroBlur, true);
    const paramsOpaque = loader.paramsPayload({
      ...s,
      outputMode: 'wallpaper',
      uiPalettes: {
        dark: { ...s.uiPalettes.dark, workspaceVeilAlpha: 20, readingAlpha: 78, composerAlpha: 72 },
        light: { ...s.uiPalettes.light, workspaceVeilAlpha: 20, readingAlpha: 78, composerAlpha: 72 },
      },
    });
    assert.equal(paramsOpaque.hiveEpoch3.zeroBlur, false);

    const profile = captureHostProfile(s, {});
    assert.ok(countActiveHostFeatures(profile) > 0);
    const restored = mergeRestoredProfile({ ...DEFAULT_SETTINGS }, {}, profile, { forceSkinEnabled: false });
    assert.equal(restored.skinPatch.hivePrivacyMode, true);
    assert.equal(restored.skinPatch.hiveLightCrystalMode, 'prism');
    assert.equal(restored.skinPatch.hiveStartupEnabled, true);
    assert.equal(restored.skinPatch.widgetSlots['telemetry-deck'], 'official-td-holo-nebula');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Static Redlines: zero :has(, zero .innerText, zero inline base64 images across Epoch 3 runtimes', () => {
  const targetFiles = [
    'Antigravity-Dream-Skin/src/host/model-reasoning-runtime.cjs',
    'Antigravity-Dream-Skin/src/host/widget-renderers.cjs',
    'Antigravity-Dream-Skin/src/host/telemetry-deck-runtime.cjs',
    'Antigravity-Dream-Skin/src/host/privacy-showcase.cjs',
    'Antigravity-Dream-Skin/src/host/light-crystal-labs.cjs',
    'Antigravity-Dream-Skin/src/host/startup-constellation-data.cjs',
    'Antigravity-Dream-Skin/src/host/startup-runtime.cjs',
    'Antigravity-Dream-Skin/src/host/theme.cjs',
  ];
  for (const rel of targetFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/:has\s*\(/.test(content), false, `${rel} must not contain :has(`);
    assert.equal(/\.innerText\b/.test(content), false, `${rel} must not reference .innerText`);
    assert.equal(/data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]{100,}/.test(content), false, `${rel} must not inline base64 raster images`);
  }
});
