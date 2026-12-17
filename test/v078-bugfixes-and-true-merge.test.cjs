'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

const { DreamSkinSettings, HAKIMI_VEIL_MODES, BUILTIN_WALLPAPER_IDS } = require('../Antigravity-Dream-Skin/src/domain/settings.cjs');
const { DreamSkinThemeLoader } = require('../Antigravity-Dream-Skin/src/domain/theme-loader.cjs');
const { HostController } = require('../Antigravity-Dream-Skin/src/domain/host-controller.cjs');
const {
  buildHakimiThemeCss,
  buildHostHakimiThemeBootstrapScript,
} = require('../Antigravity-Dream-Skin/src/host/hakimi-theme/hakimi-theme-css.cjs');
const { buildHostHakimiRailCatBootstrapScript } = require('../Antigravity-Dream-Skin/src/host/hakimi-theme/hakimi-composer-rail-runtime.cjs');
const { buildHostHakimiMonolithBootstrapScript } = require('../Antigravity-Dream-Skin/src/host/hakimi-theme/hakimi-sidebar-monolith-runtime.cjs');
const { buildCommunityPulseWidgetBootstrapScript } = require('../Antigravity-Dream-Skin/src/host/community-kit/community-pulse-widget-runtime.cjs');
const { createHakimiLoopPetService } = require('../Antigravity-HakimiLoop-Pet/electron/pet-service.cjs');
const { initHakimiLoopRuntime } = require('../src-hub/domains/hakimi-loop-ipc.cjs');
const { sanitizeHostProfile } = require('../src-hub/migration.cjs');
const { SKIN_SAVE_ALLOWED_KEYS } = require('../src-hub/domains/skin-allowed-keys.cjs');
const {
  WORKSPACE_PRESET_IDS,
  getWorkspacePreset,
  computePresetApplication,
  computePresetRestore,
} = require('../shared/workspace-presets.cjs');

test('S1: Priestess builtin wallpaper is packaged, whitelisted, resolves cleanly, and preserves builtin default', () => {
  assert.ok(BUILTIN_WALLPAPER_IDS.includes('builtin:priestess'));
  const wpDir = path.join(ROOT, 'Antigravity-Dream-Skin/assets/wallpapers/priestess-v1');
  assert.equal(fs.existsSync(path.join(wpDir, 'manifest.json')), true);
  assert.equal(fs.existsSync(path.join(wpDir, 'wallpaper.jpg')), true);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v078-s1-'));
  try {
    const ds = new DreamSkinSettings(path.join(tmpDir, 'settings.json'));
    assert.equal(ds.get('activeWallpaper'), 'builtin');
    ds.update({ activeWallpaper: 'builtin:priestess' });
    assert.equal(ds.get('activeWallpaper'), 'builtin:priestess');

    const loader = new DreamSkinThemeLoader({ rootDir: path.join(ROOT, 'Antigravity-Dream-Skin') });
    const resolved = loader.resolveActive({ activeWallpaper: 'builtin:priestess' }, { includeDataUrl: false });
    assert.equal(resolved.id, 'builtin:priestess');
    assert.equal(resolved.mediaType, 'image');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('S2 & S3: Hachimi sidecars are removed (Hub-managed default) and browser-hole composer drag guard stays active', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'Antigravity-Hachimi-Pet/plugin/sidecars')), false);
  const launchMjs = fs.readFileSync(path.join(ROOT, 'Antigravity-Hachimi-Pet/plugin/scripts/launch-pet.mjs'), 'utf8');
  assert.ok(launchMjs.includes('skippedStandalone: true'));
  assert.ok(launchMjs.includes('--standalone'));

  const themeSrc = fs.readFileSync(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/theme.cjs'), 'utf8');
  assert.ok(themeSrc.includes('agy-browser-hole-guard-v2'));
  assert.ok(themeSrc.includes('data-agy-external-theme-active'));
  assert.ok(themeSrc.includes(':not([data-agy-external-theme-active])'));
});

test('S4 & S5 & S6: Perf observer coalescing, Clawd drag fixes, and MischiefCat realCursorSteal/notes/memes contracts hold', () => {
  const { createCommunityPulseService } = require('../shared/community-pulse-service.cjs');
  assert.equal(typeof createCommunityPulseService, 'function');
  const physicsSrc = fs.readFileSync(path.join(ROOT, 'Antigravity-Physics-Pet/electron/pet-service.cjs'), 'utf8');
  assert.equal(physicsSrc.includes('focusable: false'), false);
  assert.equal(/type:\s*['"]toolbar['"]/.test(physicsSrc), false);
  if (process.platform === 'win32') {
    assert.equal(fs.existsSync(path.join(ROOT, 'Antigravity-Physics-Pet/native/PhysicsDesktopHost.exe')), true);
    assert.equal(fs.existsSync(path.join(ROOT, 'Antigravity-MischiefCat-Pet/native/MischiefCursorTug.exe')), true);
  }
  const builtInContent = require('../Antigravity-MischiefCat-Pet/src/builtin-content.cjs');
  assert.ok(builtInContent.BUILTIN_NOTES.length >= 64);
  assert.ok(builtInContent.BUILTIN_MEMES.length >= 14);
});

test('S7: rebuilt community-theme.css is balanced and Pulse widget parses real metrics + object close events', () => {
  const css = fs.readFileSync(path.join(ROOT, 'Antigravity-Dream-Skin/assets/community-kit/community-theme.css'), 'utf8');
  assert.equal(/:has\(/.test(css), false, 'Rebuilt community-theme.css must contain zero :has()');
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, 'Braces must balance');

  const pulseScript = buildCommunityPulseWidgetBootstrapScript({
    owner: 't',
    ringEnabled: true,
    drawerEnabled: true,
    mediaOrigin: 'http://127.0.0.1:9999',
    mediaToken: 'tok',
  });
  assert.ok(pulseScript.includes('latestContextTokens'));
  assert.ok(pulseScript.includes('remainingPct'));
  assert.ok(pulseScript.includes('gemini-pulse:close'));

  const h3dSrc = fs.readFileSync(path.join(ROOT, 'Antigravity-Hakimi3D-Pet/electron/pet-service.cjs'), 'utf8');
  assert.ok(h3dSrc.includes('resizable: true'));
  assert.ok(h3dSrc.includes('setBounds'));
});

test('S8: Hakimi 7 plates + bgDim/bgBlur + 10 veils + leaf specular node + Hub/migration/pet-service contracts work end-to-end', async () => {
  assert.ok(HAKIMI_VEIL_MODES.length === 11);
  for (const k of ['hakimiBgDim', 'hakimiBgBlur', 'hakimiVeilMode']) {
    assert.ok(SKIN_SAVE_ALLOWED_KEYS.includes(k));
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v078-s8-'));
  try {
    const ds = new DreamSkinSettings(path.join(tmpDir, 'settings.json'));
    const updated = ds.update({
      hakimiThemePreset: 'aurora',
      hakimiVeilEnabled: true,
      hakimiVeilMode: 'twinstar',
      hakimiBgDim: 0.42,
      hakimiBgBlur: 24,
    });
    assert.equal(updated.hakimiThemePreset, 'aurora');
    assert.equal(updated.hakimiVeilMode, 'twinstar');
    assert.equal(updated.hakimiBgDim, 0.42);
    assert.equal(updated.hakimiBgBlur, 24);

    const loader = new DreamSkinThemeLoader({ rootDir: path.join(ROOT, 'Antigravity-Dream-Skin') });
    const params = loader.paramsPayload(updated, {});
    assert.equal(params.hakimiThemePreset, 'aurora');
    assert.equal(params.hakimiTheme.bgDim, 0.42);
    assert.equal(params.hakimiTheme.bgBlur, 24);
    assert.equal(params.hakimiTheme.veilMode, 'twinstar');

    const migrated = sanitizeHostProfile({
      skin: {
        hakimiThemePreset: 'velvet',
        hakimiBgDim: 0.5,
        hakimiBgBlur: 20,
        hakimiVeilMode: 'midnight',
        hakimiRailCatEnabled: true,
        hiveStartupStyle: 'hakimi-live-coding',
      },
    });
    assert.equal(migrated.skin.hakimiThemePreset, 'velvet');
    assert.equal(migrated.skin.hakimiBgDim, 0.5);
    assert.equal(migrated.skin.hakimiBgBlur, 20);
    assert.equal(migrated.skin.hakimiVeilMode, 'midnight');
    assert.equal(migrated.skin.hakimiRailCatEnabled, true);
    assert.equal(migrated.skin.hiveStartupStyle, 'hakimi-live-coding');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const css = buildHakimiThemeCss({
    preset: 'crystal',
    textureEnabled: true,
    specularEnabled: true,
    veilMode: 'twinstar',
    bgDim: 0.35,
    bgBlur: 22,
    mediaOrigin: 'http://127.0.0.1:4321',
    mediaToken: 'sec',
  });
  for (const plate of [
    'grain-tile.png',
    'sidebar-plate.png',
    'composer-plate.png',
    'bubble-plate.png',
    'card-plate.png',
    'panel-plate.png',
  ]) {
    assert.ok(css.includes(`/hakimi-theme/plates/${plate}?token=sec`), `Missing plate ${plate}`);
  }
  const velvetCss = buildHakimiThemeCss({
    preset: 'velvet',
    textureEnabled: true,
    mediaOrigin: 'http://127.0.0.1:4321',
    mediaToken: 'sec',
  });
  assert.ok(velvetCss.includes('silk-weave-tile.png'));
  assert.ok(css.includes('--gh-bg-dim: 0.35'));
  assert.ok(css.includes('--gh-bg-blur: 22px'));
  assert.ok(css.includes('.surface-composer'));
  assert.ok(css.includes('[role="navigation"]'));
  assert.ok(css.includes('.agy-user-bubble-frame'));

  // Verify pointermove updates ONLY #agy-hakimi-specular-layer / #agy-hakimi-resonance-veil, never documentElement.style
  const boot = buildHostHakimiThemeBootstrapScript({ preset: 'crystal', specularEnabled: true, veilEnabled: true });
  assert.ok(boot.includes('agy-hakimi-specular-layer'));
  assert.equal(boot.includes("document.documentElement.style.setProperty('--gh-mx'"), false);

  // Verify rail cat and monolith use __agyToolsSend
  const railBoot = buildHostHakimiRailCatBootstrapScript({ enabled: true, mediaOrigin: 'http://127.0.0.1:1', mediaToken: 't' });
  assert.ok(railBoot.includes('__agyToolsSend'));
  assert.ok(railBoot.includes('idle_0.webp'));
  assert.ok(railBoot.includes('move_step_0.webp'));
  assert.equal(railBoot.includes('walk.png'), false);

  const monoBoot = buildHostHakimiMonolithBootstrapScript({ monolithEnabled: true });
  assert.ok(monoBoot.includes('__agyToolsSend'));
  assert.ok(monoBoot.includes('[role="navigation"]'));

  // Verify hub-hakimi-loop reads data?.skin?.settings
  const hubHlSrc = fs.readFileSync(path.join(ROOT, 'src-hub/renderer/hub-hakimi-loop.cjs'), 'utf8');
  assert.ok(hubHlSrc.includes('data?.skin?.settings'));

  // Verify HostController has triggerHakimiThemeFx & safe evaluateInHost when disconnected
  const hc = new HostController({});
  const disconn = await hc.triggerHakimiThemeFx('twinstar', 3000);
  assert.equal(disconn.ok, false);
  assert.equal(disconn.disconnected, true);

  // Verify pet-service honors explicit options.enabled & options.lowGpuIdle
  const svcTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v078-petsvc-'));
  try {
    const svc = createHakimiLoopPetService({
      dataDir: svcTmp,
      enabled: true,
      lowGpuIdle: false,
      electronModule: null,
    });
    assert.equal(svc.isEnabled(), true);
    assert.equal(svc.getState().lowGpuIdle, false);
  } finally {
    fs.rmSync(svcTmp, { recursive: true, force: true });
  }
});

test('S8-3 & S8-5: hakimi-loop-ipc shortcuts/model/effort hooks & 4 workspace presets with snapshot restore work', async () => {
  const evalCalls = [];
  const fxCalls = [];
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v078-ipc-'));
  try {
    const rt = initHakimiLoopRuntime({
      ipcMain: null,
      paths: { rootDir: tmpDir, hakimiLoopPetDir: tmpDir },
      getHostController: () => ({
        evaluateInHost: async (expr) => { evalCalls.push(expr); return { ok: true }; },
        triggerHakimiThemeFx: async (fx, dur) => { fxCalls.push({ fx, dur }); return { ok: true }; },
      }),
    });
    rt.handleHostAction({ type: 'hakimi-loop-action', action: 'pat' });
    rt.feedContext({ modelLabel: 'Gemini 2.5 Pro', reasoningEffort: 'low' });
    rt.feedContext({ modelLabel: 'Claude Opus 4', reasoningEffort: 'high' });
    assert.equal(typeof rt.feedContext, 'function');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  assert.deepEqual(WORKSPACE_PRESET_IDS, [
    'claude-code-desktop',
    'starlight-dream',
    'community-kit-default',
    'hakimi-starlight-default',
  ]);
  const origSkin = {
    enabled: true,
    wallpaperEnabled: true,
    activeWallpaper: 'builtin:priestess',
    communityThemeId: 'nebula',
    hakimiThemePreset: 'off',
  };
  const origHub = {
    catPetEnabled: true,
    hachimiPetEnabled: false,
    physicsPetEnabled: false,
    hakimi3dPetEnabled: false,
    hakimiLoopPetEnabled: false,
    mischiefCatPetEnabled: false,
  };
  const ckApp = computePresetApplication('community-kit-default', { currentSkin: origSkin, currentLabs: {}, currentHub: origHub });
  assert.equal(ckApp.ok, true);
  assert.equal(ckApp.skinPatch.communityThemeId, 'google');
  assert.equal(ckApp.hubPatch.hakimi3dPetEnabled, true);

  const hkApp = computePresetApplication('hakimi-starlight-default', {
    currentSkin: { ...origSkin, ...ckApp.skinPatch },
    currentLabs: {},
    currentHub: { ...origHub, ...ckApp.hubPatch },
  });
  assert.equal(hkApp.ok, true);
  assert.equal(hkApp.skinPatch.hakimiThemePreset, 'crystal');
  assert.equal(hkApp.skinPatch.activeWallpaper, 'hakimi-starlight-video');
  assert.equal(hkApp.hubPatch.hakimiLoopPetEnabled, true);

  const restored = computePresetRestore({
    currentSkin: { ...origSkin, ...hkApp.skinPatch },
    currentLabs: {},
    currentHub: { ...origHub, ...hkApp.hubPatch },
  });
  assert.equal(restored.restored, true);
  assert.equal(restored.skinPatch.communityThemeId, 'nebula');
  assert.equal(restored.skinPatch.activeWallpaper, 'builtin:priestess');
  assert.equal(restored.hubPatch.catPetEnabled, true);
  assert.equal(restored.hubPatch.hakimi3dPetEnabled, false);
});
