const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { deflateRawSync } = require('node:zlib');

const ROOT = path.resolve(__dirname, '..');

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(p));
    else out.push(p);
  }
  return out;
}

function httpRequest(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
  });
}

test('G-001: CC BY-NC-SA 4.0 assets are physically isolated, zero inline base64, notices complete, and missing dir degrades cleanly', async () => {
  const hiveAssetsDir = path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive');
  const licenseTxt = path.join(hiveAssetsDir, 'LICENSE-CC-BY-NC-SA-4.0.txt');
  assert.equal(fs.existsSync(licenseTxt), true, 'LICENSE-CC-BY-NC-SA-4.0.txt must exist inside isolated assets dir');

  const allFiles = walkFiles(hiveAssetsDir);
  const mediaFiles = allFiles.filter((f) => path.basename(f) !== 'LICENSE-CC-BY-NC-SA-4.0.txt');
  assert.equal(mediaFiles.length, 174, `expected 174 isolated media assets, got ${mediaFiles.length}`);

  const codeToInspect = [
    'Antigravity-Dream-Skin/src/domain/theme-controls.cjs',
    'Antigravity-Dream-Skin/src/domain/css-theme-store.cjs',
    'Antigravity-Dream-Skin/src/domain/widget-store.cjs',
    'Antigravity-Dream-Skin/src/domain/media-server.cjs',
    'Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs',
    'shared/overlay-motion-tokens.cjs',
    'shared/canvas-perf-helpers.cjs',
    'shared/onboarding-fsm.cjs',
  ];
  for (const rel of codeToInspect) {
    const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/data:image\/|data:audio\//i.test(txt), false, `${rel} must not inline binary assets as data URLs`);
  }

  for (const docRel of ['NOTICE.md', 'ASSETS.md', 'README.md']) {
    const doc = fs.readFileSync(path.join(ROOT, docRel), 'utf8');
    assert.ok(doc.includes('CC BY-NC-SA 4.0'), `${docRel} must document CC BY-NC-SA 4.0 boundary`);
    assert.ok(doc.includes('AEmbers'), `${docRel} must credit AEmbers`);
  }

  const { LoopbackMediaServer } = require('../Antigravity-Dream-Skin/src/domain/media-server.cjs');
  const missingServer = new LoopbackMediaServer({ hiveAssetsDir: path.join(os.tmpdir(), 'definitely-missing-hive-' + Date.now()) });
  const port = await missingServer.start();
  try {
    const res = await httpRequest(`http://127.0.0.1:${port}/hive-sprites/neon-idle.png?token=${missingServer.token}`);
    assert.equal(res.status, 404);
  } finally {
    await missingServer.close();
  }
});

test('G-002: 17-slot widget store, CSS sanitizer, zero-:has(), share codes & theme loader integration', async () => {
  const {
    WIDGET_SLOT_CATALOG,
    NATIVE_WIDGET_SLOTS,
    OFFICIAL_BUILTIN_WIDGET_IDS,
    sanitizeWidgetSlots,
    sanitizeWidgetPack,
    encodeWidgetShareCode,
    decodeWidgetShareCode,
    compileActiveWidgetCss,
    createWidgetPackManager,
  } = require('../Antigravity-Dream-Skin/src/domain/widget-store.cjs');
  const {
    sanitizeCustomCss,
    encodeThemeShareCode,
    decodeThemeShareCode,
    createThemePackManager,
  } = require('../Antigravity-Dream-Skin/src/domain/css-theme-store.cjs');
  const { THEME_CONTROL_CATALOG, compileControlsToCss } = require('../Antigravity-Dream-Skin/src/domain/theme-controls.cjs');
  const { DreamSkinSettings } = require('../Antigravity-Dream-Skin/src/domain/settings.cjs');
  const { DreamSkinThemeLoader } = require('../Antigravity-Dream-Skin/src/domain/theme-loader.cjs');

  assert.equal(WIDGET_SLOT_CATALOG.length, 17);
  assert.equal(OFFICIAL_BUILTIN_WIDGET_IDS.size, 61);
  assert.equal(Object.values(NATIVE_WIDGET_SLOTS).every((v) => v === 'native'), true);
  assert.equal(THEME_CONTROL_CATALOG.some((c) => /:has\(/i.test(c.selector)), false, 'THEME_CONTROL_CATALOG must contain 0 :has()');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e1-g002-'));
  try {
    const wm = createWidgetPackManager({ widgetsDir: path.join(tmpRoot, 'widgets'), disableNetwork: true });
    const tm = createThemePackManager({ packsDir: path.join(tmpRoot, 'themes'), disableNetwork: true });
    const allWidgets = wm.listAllSync();
    const allThemes = tm.listAllSync();
    assert.equal(allWidgets.length, 61);
    assert.equal(allThemes.length, 5);

    const dirtyCss = [
      '@import url("https://evil.example/a.css");',
      '.x { background: url(http://evil.example/x.png); width: expression(1+1); }',
      'div:has(> .foo) { color: red; }',
      '[data-has-browser-hole="true"] { display: none; }',
      '</style><script>alert(1)</script>',
      '.ok { border-radius: 12px; color: #c4b5fd; }',
    ].join('\n');
    const cleanRes = sanitizeCustomCss(dirtyCss);
    assert.equal(/@import|<\/style|javascript:|expression\(|data-has-browser-hole|:has\(/i.test(cleanRes.css), false);
    assert.ok(cleanRes.css.includes('.ok { border-radius: 12px; color: #c4b5fd; }'));

    const ctrlCss = compileControlsToCss('my-pack', { 'overview.panel': { 'border-radius': '16px', backdropFilter: 'blur(10px)' } });
    assert.equal(/:has\(/i.test(ctrlCss), false);
    assert.ok(ctrlCss.includes('[data-agy-overview-wrap="1"]'));

    const customWidget = {
      schemaVersion: 1,
      kind: 'widget-pack',
      id: 'demo-star-nav',
      slot: 'turn-navigator',
      name: '星轨导航测试包',
      renderer: 'prism-capsule',
      tokens: { '--agy-nav-glow': '#a855f7' },
      customCss: '#agy-tools-timeline-rail { border-radius: 18px; }',
    };
    const encW = encodeWidgetShareCode(customWidget);
    assert.equal(encW.ok, true);
    assert.ok(encW.shareCode.startsWith('GWIDGET1:'));
    const decW = decodeWidgetShareCode(`分享口令：\n${encW.shareCode}`);
    assert.equal(decW.ok, true);
    assert.equal(decW.pack.id, 'demo-star-nav');

    const agywCode = encodeWidgetShareCode(customWidget, { prefix: 'AGYW1:' }).shareCode;
    assert.equal(decodeWidgetShareCode(agywCode).ok, true);

    const bombBuf = deflateRawSync(Buffer.alloc(100 * 1024, 65)).toString('base64url');
    assert.equal(decodeWidgetShareCode(`GWIDGET1:${bombBuf}`).ok, false);

    const customTheme = {
      schemaVersion: 1,
      id: 'star-sakura-test',
      name: '星樱测试主题',
      scheme: 'dark',
      basePreset: 'starry-night',
      controls: { 'overview.panel': { 'border-radius': '18px' } },
      customCss: '.surface-composer { border-radius: 20px; }',
    };
    const encT = encodeThemeShareCode(customTheme);
    assert.ok(encT.shareCode.startsWith('AGY1:'));
    assert.equal(decodeThemeShareCode(encT.shareCode).ok, true);
    const encGhive = encodeThemeShareCode(customTheme, { prefix: 'GHIVE1:' });
    assert.ok(encGhive.shareCode.startsWith('GHIVE1:'));
    assert.equal(decodeThemeShareCode(encGhive.shareCode).ok, true);

    const instRes = wm.installPack(customWidget);
    assert.equal(instRes.ok, true);
    assert.equal(wm.listInstalled().length, 1);

    const settingsMgr = new DreamSkinSettings(path.join(tmpRoot, 'skin-settings.json'));
    const updated = settingsMgr.update({
      widgetSlots: sanitizeWidgetSlots({ 'turn-navigator': 'demo-star-nav' }),
      translationLang: 'neko-zh',
    });
    assert.equal(updated.widgetSlots['turn-navigator'], 'demo-star-nav');
    assert.equal(updated.widgetSlots['model-selector'], 'native');
    assert.equal(updated.translationLang, 'neko-zh');

    const loader = new DreamSkinThemeLoader({
      rootDir: path.join(ROOT, 'Antigravity-Dream-Skin'),
      suiteRoot: ROOT,
      installedWidgetsDir: path.join(tmpRoot, 'widgets'),
      installedThemesDir: path.join(tmpRoot, 'themes'),
    });
    const payload = loader.paramsPayload(updated, { includeCssThemes: true });
    assert.ok(payload.cssThemesKey !== 'none');
    assert.ok(payload.compiledWidgetCss.includes('--agy-nav-glow: #a855f7'));
    assert.equal(/:has\(/i.test(payload.compiledWidgetCss), false);

    assert.equal(wm.uninstallPack('official-td-holo-cone').ok, false);
    assert.equal(wm.uninstallPack('demo-star-nav').ok, true);
    assert.equal(wm.resolveActiveWidgetPacks({ 'turn-navigator': 'demo-star-nav' })['turn-navigator'].renderer, 'native');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('G-003: overlay tokens, canvas perf helpers, onboarding FSM, neko-zh i18n & zero :has()', async () => {
  const {
    OVERLAY_Z_TOKENS,
    buildOverlayMotionTokenCss,
    computeFloatingPosition,
    createPausableTimer,
  } = require('../shared/overlay-motion-tokens.cjs');
  const {
    MAX_CANVAS_DPR,
    MAX_FRAME_DT_SEC,
    clampCanvasDpr,
    clampFrameDt,
    snapPixel,
    createObjectPool,
  } = require('../shared/canvas-perf-helpers.cjs');
  const { ONBOARDING_STATES, createOnboardingFsm } = require('../shared/onboarding-fsm.cjs');
  const { buildTranslationPayload, translateText, buildPreviewStrings, NEKO_ZH_OVERRIDES } = require('../Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs');

  assert.ok(
    OVERLAY_Z_TOKENS.drawer < OVERLAY_Z_TOKENS.popover &&
    OVERLAY_Z_TOKENS.popover < OVERLAY_Z_TOKENS.tooltip &&
    OVERLAY_Z_TOKENS.tooltip < OVERLAY_Z_TOKENS.toast &&
    OVERLAY_Z_TOKENS.toast < OVERLAY_Z_TOKENS.modal &&
    OVERLAY_Z_TOKENS.modal < OVERLAY_Z_TOKENS.stage
  );
  const motionCss = buildOverlayMotionTokenCss();
  assert.ok(motionCss.includes('--agy-z-modal') && motionCss.includes('prefers-reduced-motion'));
  assert.equal(/:has\(/i.test(motionCss), false);

  const pos = computeFloatingPosition({
    anchorRect: { left: 100, top: 5, width: 40, height: 20 },
    floatingRect: { width: 120, height: 80 },
    viewport: { width: 800, height: 600 },
    preferredPlacement: 'top',
  });
  assert.equal(pos.placement, 'bottom');
  assert.ok(pos.left >= 10 && pos.top >= 10);

  let fired = 0;
  const pt = createPausableTimer(() => { fired += 1; }, 40);
  assert.equal(pt.start(), true);
  pt.pause();
  const rem = pt.remaining();
  assert.ok(rem > 0 && rem <= 40);
  pt.cancel();
  assert.equal(pt.remaining(), 0);
  assert.equal(fired, 0);

  assert.equal(MAX_CANVAS_DPR, 2);
  assert.equal(MAX_FRAME_DT_SEC, 0.05);
  assert.equal(clampCanvasDpr(4), 2);
  assert.equal(clampCanvasDpr(-1), 1);
  assert.equal(clampFrameDt(0.5), 0.05);
  assert.equal(snapPixel(12.6), 13);

  const pool = createObjectPool(() => ({ x: 0 }), (o) => { o.x = 0; }, 2);
  const a = pool.acquire();
  const b = pool.acquire();
  const c = pool.acquire();
  assert.equal(pool.activeCount(), 3);
  pool.release(a);
  pool.release(b);
  pool.release(c);
  assert.equal(pool.size(), 2, 'pool must honor capacity=2');

  const storeMap = new Map();
  const memStorage = { getItem: (k) => storeMap.get(k) || null, setItem: (k, v) => storeMap.set(k, v) };
  const fsm1 = createOnboardingFsm({ storage: memStorage });
  assert.equal(fsm1.getState().state, ONBOARDING_STATES.IDLE);
  assert.equal(fsm1.start().state, ONBOARDING_STATES.SPOTLIGHT);
  assert.equal(fsm1.triggerContextualHint().state, ONBOARDING_STATES.CONTEXTUAL_HINT);
  assert.equal(fsm1.complete().state, ONBOARDING_STATES.DONE);
  const fsm2 = createOnboardingFsm({ storage: memStorage });
  assert.equal(fsm2.start().state, ONBOARDING_STATES.DONE, 'persisted DONE must not re-open onboarding');

  assert.ok(Object.keys(NEKO_ZH_OVERRIDES).length >= 450);
  const nekoPayload = buildTranslationPayload('neko-zh', 'Subagents = 专属小猫队\n');
  assert.equal(translateText('Settings', nekoPayload), '猫窝设置');
  assert.equal(translateText('Models & Usage', nekoPayload), '模型与猫粮配额');
  assert.equal(translateText('Enable telemetry', nekoPayload), '启用遥测数据收集');
  assert.equal(translateText('Subagents', nekoPayload), '专属小猫队');
  assert.equal(translateText('Thought for 14s', nekoPayload), '转猫脑 14 秒');
  assert.equal(translateText('3 files changed', nekoPayload), '啃了 3 个文件');
  assert.equal(translateText('https://example.com/Settings', nekoPayload), null);
  assert.ok(buildPreviewStrings('neko-zh').chatBody.includes('哈基米'));
});

test('G-004: LoopbackMediaServer serves isolated assets w/ Range 206, blocks traversal, evicts SSE FIFO, and manages runtime-endpoint.json', async () => {
  const { LoopbackMediaServer } = require('../Antigravity-Dream-Skin/src/domain/media-server.cjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-e1-g004-'));
  const epPath = path.join(tmpDir, 'runtime-endpoint.json');
  const hiveAssetsDir = path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive');
  const server = new LoopbackMediaServer({
    hiveAssetsDir,
    runtimeEndpointPath: epPath,
    maxHostSseClients: 2,
    maxHubSseClients: 1,
    sseHeartbeatMs: 60000,
  });

  const openReqs = [];
  try {
    const port = await server.start();
    assert.ok(port > 0);
    assert.equal(fs.existsSync(epPath), true);
    const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
    assert.equal(ep.port, port);
    assert.equal(ep.token, server.token);

    const unauth = await httpRequest(`http://127.0.0.1:${port}/hive-sprites/neon-idle.png`);
    assert.equal(unauth.status, 403);

    const traversalUrlNorm = await httpRequest(`http://127.0.0.1:${port}/gemineko-sprites/%2e%2e/LICENSE-CC-BY-NC-SA-4.0.txt?token=${server.token}`);
    assert.ok([403, 404].includes(traversalUrlNorm.status), `URL traversal must be blocked, got ${traversalUrlNorm.status}`);

    const traversalBackslash = await httpRequest(`http://127.0.0.1:${port}/hive-sprites/heroic/..%5c..%5cLICENSE-CC-BY-NC-SA-4.0.txt?token=${server.token}`);
    assert.equal(traversalBackslash.status, 404);

    const spriteRes = await httpRequest(server.hiveSpriteUrl('neon-idle.png'));
    assert.equal(spriteRes.status, 200);
    assert.match(spriteRes.headers['content-type'], /^image\/(png|webp)$/);
    assert.ok(spriteRes.body.length > 1000);

    const audioRange = await httpRequest(server.hiveAudioUrl('crystal-rattle.mp3'), { Range: 'bytes=0-63' });
    assert.equal(audioRange.status, 206);
    assert.equal(audioRange.body.length, 64);
    assert.ok(String(audioRange.headers['content-range'] || '').startsWith('bytes 0-63/'));

    // Connect 3 SSE host clients sequentially and verify FIFO eviction keeps active <= 2
    const connectSse = () => new Promise((resolve) => {
      const req = http.get(`http://127.0.0.1:${port}/api/host-events?role=host&token=${server.token}`, (res) => {
        const state = { req, res, buf: '', ended: false };
        res.on('data', (chunk) => {
          state.buf += chunk.toString('utf8');
          if (state.buf.includes('event: hello')) resolve(state);
        });
        res.on('end', () => { state.ended = true; });
      });
      openReqs.push(req);
    });

    const c1 = await connectSse();
    const c2 = await connectSse();
    assert.equal(server.getSseStats().hostClients, 2);

    const c3 = await connectSse();
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(server.getSseStats().hostClients, 2);
    assert.equal(c1.ended, true, 'oldest host SSE client must be FIFO-evicted');

    server.broadcastSse('skin-updated', { slotId: 'turn-navigator' }, 'host');
    await new Promise((r) => setTimeout(r, 40));
    assert.ok(c2.buf.includes('event: skin-updated') && c2.buf.includes('turn-navigator'));
    assert.ok(c3.buf.includes('event: skin-updated'));
  } finally {
    for (const r of openReqs) {
      try { r.destroy(); } catch {}
    }
    await server.close();
    assert.equal(fs.existsSync(epPath), false, 'runtime-endpoint.json must be cleaned on close()');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Epoch 1 migration: Hub remembers widgets tab, neko-zh language, and widgetSlots profile across detach/restore', () => {
  const { sanitizeHubConfig, captureHostProfile, mergeRestoredProfile } = require('../src-hub/migration.cjs');
  const hub = sanitizeHubConfig({ activeTab: 'widgets', hubTheme: 'light', navCompact: true });
  assert.equal(hub.activeTab, 'widgets');

  const prof = captureHostProfile(
    {
      enabled: true,
      translationEnabled: true,
      translationLang: 'neko-zh',
      widgetSlots: { 'turn-navigator': 'official-nav-subtle-tint', 'model-selector': 'invalid$$$' },
      activeThemePackId: 'star-sakura-test',
    },
    {}
  );
  assert.equal(prof.skin.translationLang, 'neko-zh');
  assert.equal(prof.skin.widgetSlots['turn-navigator'], 'official-nav-subtle-tint');
  assert.equal(prof.skin.widgetSlots['model-selector'], 'native');
  assert.equal(prof.skin.activeThemePackId, 'star-sakura-test');

  const restored = mergeRestoredProfile({ enabled: false, translationLang: 'off', widgetSlots: {} }, {}, prof, { forceSkinEnabled: true });
  assert.equal(restored.skinPatch.translationLang, 'neko-zh');
  assert.equal(restored.skinPatch.widgetSlots['turn-navigator'], 'official-nav-subtle-tint');
  assert.equal(restored.skinPatch.activeThemePackId, 'star-sakura-test');
});
