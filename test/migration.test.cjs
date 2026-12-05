const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  ensureToolsDataDir,
  readHubConfig,
  updateHubConfig,
  sanitizeHubConfig,
  sanitizeHostProfile,
  captureHostProfile,
  countActiveHostFeatures,
  hasActiveHostFeatures,
  mergeRestoredProfile,
} = require('../src-hub/migration.cjs');
const { buildIcons } = require('../tools/build-icons.cjs');

test('ensureToolsDataDir migrates legacy skin, cat-widget, and hachimi settings non-destructively and idempotently', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tools-migrate-'));
  const oldSkinDir = path.join(home, '.antigravity-dream-skin');
  const oldCatDir = path.join(home, '.antigravity-cat-widget');
  const oldHachimiDir = path.join(home, '.agy-whale-pet');

  fs.mkdirSync(oldSkinDir, { recursive: true });
  fs.mkdirSync(oldCatDir, { recursive: true });
  fs.mkdirSync(oldHachimiDir, { recursive: true });

  fs.writeFileSync(path.join(oldSkinDir, 'settings.json'), JSON.stringify({ enabled: true, opacity: 72, customWallpapers: ['C:/wall.png'] }));
  fs.writeFileSync(path.join(oldCatDir, 'settings.json'), JSON.stringify({ scale: 260, multiDayOn: true }));
  fs.writeFileSync(path.join(oldCatDir, 'usage-v2.json'), JSON.stringify({ records: [{ id: 's1' }] }));
  fs.writeFileSync(path.join(oldCatDir, 'quota-cache.json'), JSON.stringify({ fiveHour: 88 }));
  fs.writeFileSync(path.join(oldHachimiDir, 'settings.json'), JSON.stringify({ scheme: 'sakura', scale: 0.9 }));

  const targetDir = path.join(home, '.antigravity-tools');
  const first = ensureToolsDataDir({ homeDir: home, targetDir });

  assert.equal(first.rootDir, targetDir);
  assert.deepEqual(first.migratedFrom.sort(), ['cat-widget', 'hachimi', 'skin']);

  // Original files remain untouched
  assert.ok(fs.existsSync(path.join(oldSkinDir, 'settings.json')));
  assert.ok(fs.existsSync(path.join(oldCatDir, 'usage-v2.json')));
  assert.ok(fs.existsSync(path.join(oldHachimiDir, 'settings.json')));

  // Migrated data preserved
  const skinCfg = JSON.parse(fs.readFileSync(first.skinSettingsPath, 'utf8'));
  assert.equal(skinCfg.opacity, 72);
  assert.deepEqual(skinCfg.customWallpapers, ['C:/wall.png']);

  const catUsage = JSON.parse(fs.readFileSync(path.join(first.catDir, 'usage-v2.json'), 'utf8'));
  assert.equal(catUsage.records.length, 1);

  const hachimiCfg = JSON.parse(fs.readFileSync(path.join(first.hachimiDir, 'settings.json'), 'utf8'));
  assert.equal(hachimiCfg.scheme, 'sakura');

  // Dual pets enabled by default
  const hubCfg = readHubConfig(first.hubSettingsPath);
  assert.equal(hubCfg.catPetEnabled, true);
  assert.equal(hubCfg.hachimiPetEnabled, true);

  // User modifies new skin settings -> subsequent call must NOT overwrite with old files
  fs.writeFileSync(first.skinSettingsPath, JSON.stringify({ opacity: 33 }));
  updateHubConfig({ catPetEnabled: false }, first.hubSettingsPath);

  const second = ensureToolsDataDir({ homeDir: home, targetDir });
  assert.deepEqual(second.migratedFrom, []);
  assert.equal(JSON.parse(fs.readFileSync(first.skinSettingsPath, 'utf8')).opacity, 33);
  assert.equal(readHubConfig(first.hubSettingsPath).catPetEnabled, false);
});

test('fresh install defaults cat widget dock to left so dual pets do not overlap on first launch', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tools-fresh-'));
  const targetDir = path.join(home, '.antigravity-tools');
  const res = ensureToolsDataDir({ homeDir: home, targetDir });
  const catCfg = JSON.parse(fs.readFileSync(path.join(res.catDir, 'settings.json'), 'utf8'));
  assert.equal(catCfg.hostDock, 'left');
  const hubCfg = readHubConfig(res.hubSettingsPath);
  assert.equal(hubCfg.catPetEnabled, true);
  assert.equal(hubCfg.hachimiPetEnabled, true);
});

test('buildIcons produces a valid 7-frame Windows ICO and crisp PNGs from the brand source image', async () => {
  const srcPath = path.resolve(__dirname, '../assets/brand/antigravity-tools-source.jpg');
  assert.ok(fs.existsSync(srcPath), 'brand source image must exist');
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tools-icons-'));
  const res = await buildIcons({ srcPath, outDir, mirrorTargets: [] });

  assert.ok(fs.existsSync(res.icoPath));
  assert.ok(fs.existsSync(res.png256Path));
  assert.ok(fs.existsSync(res.tray32Path));

  const ico = fs.readFileSync(res.icoPath);
  assert.equal(ico.readUInt16LE(0), 0); // reserved
  assert.equal(ico.readUInt16LE(2), 1); // type = ICO
  assert.equal(ico.readUInt16LE(4), 7); // 7 frames: 16,24,32,48,64,128,256
  // Verify first PNG signature at entry offset
  const firstOffset = ico.readUInt32LE(6 + 12);
  assert.deepEqual(ico.subarray(firstOffset, firstOffset + 4), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
});

test('sanitizeHubConfig accepts all 11 tabs including bettergravity, enhance & labs, and ensureToolsDataDir prepares themes, prompts & labs paths', () => {
  for (const tab of ['wallpaper', 'colors', 'bettergravity', 'greetings', 'fonts', 'translation', 'enhance', 'labs', 'context', 'pets', 'system']) {
    assert.equal(sanitizeHubConfig({ activeTab: tab }).activeTab, tab);
  }
  assert.equal(sanitizeHubConfig({ activeTab: 'nonexistent-tab' }).activeTab, 'wallpaper');
  assert.equal(sanitizeHubConfig({ hubTheme: 'light', navCompact: true }).hubTheme, 'light');
  assert.equal(sanitizeHubConfig({ hubTheme: 'light', navCompact: true }).navCompact, true);
  assert.equal(sanitizeHubConfig({ hubTheme: 'invalid' }).hubTheme, 'dark');

  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tools-paths-'));
  const targetDir = path.join(home, '.antigravity-tools');
  const res = ensureToolsDataDir({ homeDir: home, targetDir });
  assert.equal(res.themesDir, path.join(targetDir, 'themes'));
  assert.equal(res.promptsPath, path.join(targetDir, 'prompts.json'));
  assert.equal(res.cyberLabsPath, path.join(targetDir, 'cyber-labs.json'));
  assert.equal(res.stardustPath, path.join(targetDir, 'stardust-rpg.json'));
  assert.ok(fs.existsSync(res.themesDir));
});

test('host profile capture, sanitize, merge restore, double-detach guard, and hub.json persistence work reliably', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tools-profile-'));
  const hubPath = path.join(tmp, 'hub.json');

  const skinBefore = {
    enabled: true,
    wallpaperEnabled: false,
    uiColorCustomEnabled: true,
    greetingsEnabled: true,
    welcomeCardsEnabled: true,
    fontEnabled: true,
    translationEnabled: true,
    translationLang: 'ja',
    activeCssThemes: ['builtin:catppuccin-turbo'],
    willowMaxWidthEnabled: true,
    willowTopAccentLine: false,
    willowSlimScrollbar: true,
    timelineRailEnabled: true,
    composerQuickBtnEnabled: false,
  };
  const labsBefore = {
    shaderEnabled: true,
    pixelRtsEnabled: false,
    pixelRtsExpanded: false,
    petParkourEnabled: true,
    codeGalaxyEnabled: true,
    codeGalaxyConfirmed: true,
    composerGlowEnabled: true,
  };

  const captured = captureHostProfile(skinBefore, labsBefore);
  assert.equal(hasActiveHostFeatures(captured), true);
  assert.equal(countActiveHostFeatures(captured), 13);
  assert.equal(captured.labs.codeGalaxyEnabled, true);

  // Security gate: unconfirmed codeGalaxy cannot stay enabled in sanitized profile
  const spoofed = sanitizeHostProfile({ labs: { codeGalaxyEnabled: true, codeGalaxyConfirmed: false } });
  assert.equal(spoofed.labs.codeGalaxyEnabled, false);

  // Persist detached state + profile in hub.json and reload
  updateHubConfig({ skinEnabled: false, hostDetached: true, lastHostProfile: captured, hubTheme: 'light', navCompact: true }, hubPath);
  const reloaded = readHubConfig(hubPath);
  assert.equal(reloaded.hostDetached, true);
  assert.equal(reloaded.hubTheme, 'light');
  assert.equal(reloaded.navCompact, true);
  assert.equal(countActiveHostFeatures(reloaded.lastHostProfile), 13);
  assert.deepEqual(reloaded.lastHostProfile.skin.activeCssThemes, ['builtin:catppuccin-turbo']);

  // Second detach while all host features are off must NOT produce an active profile (so caller retains previous memory)
  const emptyCandidate = captureHostProfile(
    { enabled: false, translationEnabled: false, activeCssThemes: [] },
    { shaderEnabled: false, composerGlowEnabled: false }
  );
  assert.equal(hasActiveHostFeatures(emptyCandidate), false);

  // If user manually turned on composerQuickBtnEnabled while detached, restore preserves both old & new
  const { skinPatch, labsPatch, restoredCount } = mergeRestoredProfile(
    { enabled: false, composerQuickBtnEnabled: true, translationLang: 'off', activeCssThemes: ['builtin:midnight'] },
    { shaderEnabled: false },
    reloaded.lastHostProfile
  );
  assert.equal(restoredCount, 13);
  assert.equal(skinPatch.enabled, true);
  assert.equal(skinPatch.greetingsEnabled, true);
  assert.equal(skinPatch.welcomeCardsEnabled, true);
  assert.equal(skinPatch.fontEnabled, true);
  assert.equal(skinPatch.translationEnabled, true);
  assert.equal(skinPatch.translationLang, 'ja');
  assert.equal(skinPatch.composerQuickBtnEnabled, true);
  assert.deepEqual(skinPatch.activeCssThemes.sort(), ['builtin:catppuccin-turbo', 'builtin:midnight']);
  assert.equal(labsPatch.shaderEnabled, true);
  assert.equal(labsPatch.composerGlowEnabled, true);
  assert.equal(labsPatch.codeGalaxyEnabled, true);
});
