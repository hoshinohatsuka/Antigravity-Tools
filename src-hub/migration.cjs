const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readJson, writeJson, bool } = require('../shared/storage.cjs');

const DEFAULT_HUB_CONFIG = {
  skinEnabled: false,
  catPetEnabled: true,
  hachimiPetEnabled: true,
  activeTab: 'wallpaper',
  autoOpenHubOnLaunch: true,
};

function sanitizeHubConfig(input = {}) {
  const tabs = new Set(['wallpaper', 'colors', 'bettergravity', 'greetings', 'fonts', 'translation', 'enhance', 'labs', 'context', 'pets', 'system']);
  return {
    skinEnabled: bool(input.skinEnabled, DEFAULT_HUB_CONFIG.skinEnabled),
    catPetEnabled: bool(input.catPetEnabled, DEFAULT_HUB_CONFIG.catPetEnabled),
    hachimiPetEnabled: bool(input.hachimiPetEnabled, DEFAULT_HUB_CONFIG.hachimiPetEnabled),
    activeTab: tabs.has(input.activeTab) ? input.activeTab : DEFAULT_HUB_CONFIG.activeTab,
    autoOpenHubOnLaunch: bool(input.autoOpenHubOnLaunch, DEFAULT_HUB_CONFIG.autoOpenHubOnLaunch),
  };
}

function readHubConfig(hubSettingsPath) {
  return sanitizeHubConfig(readJson(hubSettingsPath, DEFAULT_HUB_CONFIG));
}

function updateHubConfig(patch, hubSettingsPath) {
  const current = readHubConfig(hubSettingsPath);
  const next = sanitizeHubConfig({ ...current, ...(patch || {}) });
  writeJson(hubSettingsPath, next);
  return next;
}

function copyIfMissing(src, dest) {
  if (!fs.existsSync(src) || fs.existsSync(dest)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  return true;
}

/**
 * Ensure ~/.antigravity-tools directory structure exists and perform a one-time
 * non-destructive migration from legacy Star Suite / Hachimi data directories.
 */
function ensureToolsDataDir(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const rootDir = path.resolve(options.targetDir || path.join(homeDir, '.antigravity-tools'));
  const skinDir = path.join(rootDir, 'skin');
  const themesDir = path.join(rootDir, 'themes');
  const catDir = path.join(rootDir, 'cat-widget');
  const hachimiDir = path.join(rootDir, 'hachimi');
  const runtimeDir = path.join(rootDir, 'runtime');

  const skinSettingsPath = path.join(skinDir, 'settings.json');
  const catSettingsPath = path.join(catDir, 'settings.json');
  const hachimiSettingsPath = path.join(hachimiDir, 'settings.json');
  const promptsPath = path.join(rootDir, 'prompts.json');
  const cyberLabsPath = path.join(rootDir, 'cyber-labs.json');
  const stardustPath = path.join(rootDir, 'stardust-rpg.json');
  const hubSettingsPath = path.join(rootDir, 'hub.json');
  const markerPath = path.join(rootDir, 'migrated.json');

  for (const dir of [rootDir, skinDir, themesDir, catDir, hachimiDir, runtimeDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const migratedFrom = [];
  if (!fs.existsSync(markerPath)) {
    const legacySkinDir = path.join(homeDir, '.antigravity-dream-skin');
    const legacyCatDir = path.join(homeDir, '.antigravity-cat-widget');
    const legacyHachimiDir = path.join(homeDir, '.agy-whale-pet');

    if (copyIfMissing(path.join(legacySkinDir, 'settings.json'), skinSettingsPath)) {
      migratedFrom.push('skin');
    }

    let catCopied = false;
    for (const file of ['settings.json', 'usage-v2.json', 'quota-cache.json']) {
      if (copyIfMissing(path.join(legacyCatDir, file), path.join(catDir, file))) {
        catCopied = true;
      }
    }
    if (catCopied) {
      migratedFrom.push('cat-widget');
    }

    if (copyIfMissing(path.join(legacyHachimiDir, 'settings.json'), hachimiSettingsPath)) {
      migratedFrom.push('hachimi');
    }

    // Stagger default cat pet placement to bottom-left on fresh install so Cat-Widget (left)
    // and Hachimi-Pet (right) coexist cleanly without overlapping on first launch.
    if (!fs.existsSync(catSettingsPath)) {
      writeJson(catSettingsPath, { hostDock: 'left', hostOffsetX: 18, hostOffsetY: 18 });
    }

    if (!fs.existsSync(hubSettingsPath)) {
      const skinData = readJson(skinSettingsPath, {});
      writeJson(hubSettingsPath, sanitizeHubConfig({
        skinEnabled: Boolean(skinData.enabled),
        catPetEnabled: true,
        hachimiPetEnabled: true,
      }));
    }

    writeJson(markerPath, {
      version: '0.4.0',
      migratedAt: new Date().toISOString(),
      migratedFrom,
    });
  } else if (!fs.existsSync(hubSettingsPath)) {
    writeJson(hubSettingsPath, sanitizeHubConfig({}));
  }

  return {
    rootDir,
    skinDir,
    themesDir,
    catDir,
    hachimiDir,
    runtimeDir,
    skinSettingsPath,
    catSettingsPath,
    hachimiSettingsPath,
    promptsPath,
    cyberLabsPath,
    stardustPath,
    hubSettingsPath,
    migratedFrom,
  };
}

module.exports = {
  DEFAULT_HUB_CONFIG,
  sanitizeHubConfig,
  readHubConfig,
  updateHubConfig,
  ensureToolsDataDir,
};
