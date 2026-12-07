const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readJson, writeJson, bool } = require('../shared/storage.cjs');
const { NATIVE_WIDGET_SLOTS, sanitizeWidgetSlots } = require('../Antigravity-Dream-Skin/src/domain/widget-store.cjs');
const { ALLOWED_EASTER_EGG_IDS } = require('../Antigravity-Dream-Skin/src/host/easter-eggs-runtime.cjs');
const { isValidWorkspacePresetId, sanitizePrePresetSnapshot } = require('../shared/workspace-presets.cjs');

const DEFAULT_HUB_CONFIG = {
  skinEnabled: false,
  catPetEnabled: true,
  hachimiPetEnabled: true,
  hachimiShellMode: 'electron',
  activeTab: 'wallpaper',
  hubProfileMode: 'dream',
  firstRunModeChosen: false,
  activeWorkspacePreset: '',
  prePresetSnapshot: null,
  autoOpenHubOnLaunch: true,
  hostDetached: false,
  lastHostProfile: null,
  hubTheme: 'dark',
  navCompact: false,
  mobileBridgeEnabled: false,
  mobileBridgeLan: false,
  mobileBridgePort: 28016,
  mobileSyncReadOnly: false,
  mobileBidirectionalChat: false,
  mobileRemoteControl: false,
  mobileReverseTunnel: false,
  onboardingStatus: '',
};

const HOST_PROFILE_SKIN_BOOL_KEYS = [
  'enabled',
  'wallpaperEnabled',
  'uiColorCustomEnabled',
  'greetingsEnabled',
  'welcomeCardsEnabled',
  'fontEnabled',
  'translationEnabled',
  'performanceGuardEnabled',
  'catppuccinAccentEnabled',
  'willowColorEnabled',
  'willowHomeGlowEnabled',
  'willowStreamRevealEnabled',
  'willowMaxWidthEnabled',
  'willowTopAccentLine',
  'willowSlimScrollbar',
  'timelineRailEnabled',
  'composerQuickBtnEnabled',
  'hivePrivacyMode',
  'hiveStartupEnabled',
  'hiveStartupAudioEnabled',
  'hiveHomeEmblemEnabled',
  'hiveNightLampEnabled',
  'hiveCodeFoldEnabled',
  'willowShortModelPillEnabled',
  'forkChatEnabled',
  'forkChatWorktreeDefault',
  'enhancedCompactEnabled',
  'hiveMemeEnabled',
  'horizonOrbEnabled',
  'horizonOrbByokEnabled',
];

const HOST_PROFILE_LABS_BOOL_KEYS = [
  'shaderEnabled',
  'pixelRtsEnabled',
  'pixelRtsExpanded',
  'petParkourEnabled',
  'codeGalaxyEnabled',
  'codeGalaxyConfirmed',
  'composerGlowEnabled',
];

const VALID_PROFILE_LANGS = new Set(['off', 'zh-CN', 'neko-zh', 'zh-TW', 'ja', 'ko']);

function sanitizeProfileCssThemes(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!/^(builtin|user):[^/\\]+$/.test(trimmed)) continue;
    if (trimmed.includes('..')) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= 32) break;
  }
  return out;
}

function sanitizeHostProfile(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const rawSkin = input.skin && typeof input.skin === 'object' ? input.skin : {};
  const rawLabs = input.labs && typeof input.labs === 'object' ? input.labs : {};
  const skin = {};
  for (const k of HOST_PROFILE_SKIN_BOOL_KEYS) {
    const defVal = k === 'wallpaperEnabled' || k === 'uiColorCustomEnabled';
    skin[k] = bool(rawSkin[k], defVal);
  }
  skin.translationLang = VALID_PROFILE_LANGS.has(rawSkin.translationLang) ? rawSkin.translationLang : 'zh-CN';
  skin.activeCssThemes = sanitizeProfileCssThemes(rawSkin.activeCssThemes);
  skin.widgetSlots = sanitizeWidgetSlots(rawSkin.widgetSlots);
  skin.activeThemePackId = typeof rawSkin.activeThemePackId === 'string' && /^[a-z0-9][a-z0-9-]{1,47}$/.test(rawSkin.activeThemePackId.trim().toLowerCase())
    ? rawSkin.activeThemePackId.trim().toLowerCase()
    : '';
  skin.catppuccinFlavor = ['mocha', 'macchiato', 'frappe', 'latte'].includes(rawSkin.catppuccinFlavor) ? rawSkin.catppuccinFlavor : 'mocha';
  skin.catppuccinAccent = ['rosewater', 'flamingo', 'pink', 'mauve', 'red', 'maroon', 'peach', 'yellow', 'green', 'teal', 'sky', 'sapphire', 'blue', 'lavender'].includes(rawSkin.catppuccinAccent)
    ? rawSkin.catppuccinAccent
    : 'peach';
  skin.willowWorkspaceColor = ['green', 'blue', 'pink', 'yellow', 'orange', 'purple', 'lilac', 'coral', 'teal'].includes(rawSkin.willowWorkspaceColor)
    ? rawSkin.willowWorkspaceColor
    : 'blue';
  skin.hiveRoleMode = ['auto', 'neon', 'hydrogen', 'carbon', 'claude', 'gpt'].includes(rawSkin.hiveRoleMode) ? rawSkin.hiveRoleMode : 'auto';
  skin.hiveCharacterSkin = ['default', 'crown', 'pajama', 'ultimate', 'custom'].includes(rawSkin.hiveCharacterSkin) ? rawSkin.hiveCharacterSkin : 'default';
  skin.hiveCustomSkinDir = typeof rawSkin.hiveCustomSkinDir === 'string' ? rawSkin.hiveCustomSkinDir.trim().slice(0, 512) : '';
  skin.hiveDockSide = rawSkin.hiveDockSide === 'right' ? 'right' : 'left';
  skin.hiveDockLocked = bool(rawSkin.hiveDockLocked, false);
  skin.hiveDockPosition = rawSkin.hiveDockPosition && typeof rawSkin.hiveDockPosition === 'object' && !Array.isArray(rawSkin.hiveDockPosition) && ['composer', 'viewport'].includes(rawSkin.hiveDockPosition.anchor)
    ? rawSkin.hiveDockPosition
    : null;
  skin.hiveVoiceVolume = Number.isFinite(Number(rawSkin.hiveVoiceVolume)) ? Math.max(0, Math.min(100, Math.round(Number(rawSkin.hiveVoiceVolume)))) : 75;
  skin.hiveVoiceMuted = bool(rawSkin.hiveVoiceMuted, false);
  skin.hiveSfxMuted = bool(rawSkin.hiveSfxMuted, false);
  skin.hiveEasterEggsEnabled = bool(rawSkin.hiveEasterEggsEnabled, true);
  skin.hiveUnlockedEggs = Array.isArray(rawSkin.hiveUnlockedEggs)
    ? Array.from(new Set(rawSkin.hiveUnlockedEggs.map((x) => String(x || '').trim()).filter((id) => ALLOWED_EASTER_EGG_IDS.has(id))))
    : [];
  skin.hiveAutoAvoidCatOverlap = bool(rawSkin.hiveAutoAvoidCatOverlap, true);
  skin.hiveLightCrystalMode = ['off', 'liquid', 'prism', 'depth'].includes(rawSkin.hiveLightCrystalMode) ? rawSkin.hiveLightCrystalMode : 'off';
  skin.hiveStartupStyle = ['starlight-sketch', 'quick-flash', 'custom-video'].includes(rawSkin.hiveStartupStyle) ? rawSkin.hiveStartupStyle : 'starlight-sketch';
  skin.hiveStartupVideoPath = typeof rawSkin.hiveStartupVideoPath === 'string' ? rawSkin.hiveStartupVideoPath.trim().slice(0, 512) : '';
  skin.activeWorkspacePreset = isValidWorkspacePresetId(rawSkin.activeWorkspacePreset) ? rawSkin.activeWorkspacePreset.trim() : '';
  skin.composerDragEnabled = bool(rawSkin.composerDragEnabled, true);
  skin.composerOffsetY = Number.isFinite(Number(rawSkin.composerOffsetY)) ? Math.max(0, Math.min(1200, Math.round(Number(rawSkin.composerOffsetY)))) : 0;

  const labs = {};
  for (const k of HOST_PROFILE_LABS_BOOL_KEYS) {
    labs[k] = bool(rawLabs[k], false);
  }
  if (labs.codeGalaxyEnabled && !labs.codeGalaxyConfirmed) {
    labs.codeGalaxyEnabled = false;
  }

  let savedAt = null;
  if (typeof input.savedAt === 'string' && input.savedAt.trim()) {
    const t = Date.parse(input.savedAt);
    if (Number.isFinite(t)) savedAt = new Date(t).toISOString();
  }

  return { savedAt, skin, labs };
}

function captureHostProfile(skinData = {}, labsData = {}) {
  return sanitizeHostProfile({
    savedAt: new Date().toISOString(),
    skin: skinData || {},
    labs: labsData || {},
  });
}

function countActiveHostFeatures(profile) {
  const p = sanitizeHostProfile(profile);
  if (!p) return 0;
  let count = 0;
  if (p.skin.enabled) count++;
  if (p.skin.greetingsEnabled) count++;
  if (p.skin.welcomeCardsEnabled) count++;
  if (p.skin.fontEnabled) count++;
  if (p.skin.translationEnabled && p.skin.translationLang !== 'off') count++;
  if (p.skin.activeCssThemes.length > 0) count++;
  for (const val of Object.values(p.skin.widgetSlots || {})) {
    if (val && val !== 'native') count++;
  }
  if (p.skin.activeThemePackId) count++;
  if (p.skin.catppuccinAccentEnabled) count++;
  if (p.skin.willowColorEnabled) count++;
  if (p.skin.willowHomeGlowEnabled) count++;
  if (p.skin.willowStreamRevealEnabled) count++;
  if (p.skin.willowMaxWidthEnabled) count++;
  if (p.skin.willowTopAccentLine) count++;
  if (p.skin.willowSlimScrollbar) count++;
  if (p.skin.timelineRailEnabled) count++;
  if (p.skin.composerQuickBtnEnabled) count++;
  if (p.skin.hivePrivacyMode) count++;
  if (p.skin.hiveLightCrystalMode && p.skin.hiveLightCrystalMode !== 'off') count++;
  if (p.skin.hiveStartupEnabled) count++;
  if (p.skin.hiveStartupAudioEnabled) count++;
  if (p.skin.hiveHomeEmblemEnabled) count++;
  if (p.skin.hiveNightLampEnabled) count++;
  if (p.skin.hiveCodeFoldEnabled) count++;
  if (p.skin.willowShortModelPillEnabled) count++;
  if (p.skin.forkChatEnabled) count++;
  if (p.skin.forkChatWorktreeDefault) count++;
  if (p.skin.enhancedCompactEnabled) count++;
  if (p.skin.hiveMemeEnabled) count++;
  if (p.skin.horizonOrbEnabled) count++;
  if (p.skin.horizonOrbByokEnabled) count++;
  if (p.labs.shaderEnabled) count++;
  if (p.labs.pixelRtsEnabled) count++;
  if (p.labs.petParkourEnabled) count++;
  if (p.labs.codeGalaxyEnabled && p.labs.codeGalaxyConfirmed) count++;
  if (p.labs.composerGlowEnabled) count++;
  return count;
}

function hasActiveHostFeatures(profile) {
  return countActiveHostFeatures(profile) > 0;
}

function mergeRestoredProfile(curSkin = {}, curLabs = {}, profile = null, options = {}) {
  const p = sanitizeHostProfile(profile);
  const skinPatch = {};
  const labsPatch = {};
  if (!p) {
    if (options.forceSkinEnabled) skinPatch.enabled = true;
    return { skinPatch, labsPatch, restoredCount: 0 };
  }

  for (const k of HOST_PROFILE_SKIN_BOOL_KEYS) {
    skinPatch[k] = Boolean(curSkin[k] || p.skin[k]);
  }
  if (options.forceSkinEnabled) skinPatch.enabled = true;

  const curLang = VALID_PROFILE_LANGS.has(curSkin.translationLang) ? curSkin.translationLang : 'off';
  skinPatch.translationLang = curLang !== 'off' ? curLang : p.skin.translationLang;

  const mergedThemes = sanitizeProfileCssThemes([
    ...(Array.isArray(curSkin.activeCssThemes) ? curSkin.activeCssThemes : []),
    ...p.skin.activeCssThemes,
  ]);
  skinPatch.activeCssThemes = mergedThemes;

  const curSlots = sanitizeWidgetSlots(curSkin.widgetSlots);
  const savedSlots = sanitizeWidgetSlots(p.skin.widgetSlots);
  const mergedSlots = { ...NATIVE_WIDGET_SLOTS };
  for (const slotKey of Object.keys(mergedSlots)) {
    mergedSlots[slotKey] = curSlots[slotKey] !== 'native' ? curSlots[slotKey] : savedSlots[slotKey];
  }
  skinPatch.widgetSlots = mergedSlots;
  skinPatch.activeThemePackId = (typeof curSkin.activeThemePackId === 'string' && curSkin.activeThemePackId.trim())
    ? curSkin.activeThemePackId.trim().toLowerCase()
    : (p.skin.activeThemePackId || '');
  skinPatch.catppuccinFlavor = p.skin.catppuccinFlavor || 'mocha';
  skinPatch.catppuccinAccent = p.skin.catppuccinAccent || 'peach';
  skinPatch.willowWorkspaceColor = p.skin.willowWorkspaceColor || 'blue';
  skinPatch.hiveRoleMode = p.skin.hiveRoleMode || 'auto';
  skinPatch.hiveCharacterSkin = p.skin.hiveCharacterSkin || 'default';
  skinPatch.hiveCustomSkinDir = p.skin.hiveCustomSkinDir || '';
  skinPatch.hiveDockSide = p.skin.hiveDockSide || 'left';
  skinPatch.hiveDockLocked = Boolean(p.skin.hiveDockLocked);
  skinPatch.hiveDockPosition = p.skin.hiveDockPosition || null;
  skinPatch.hiveVoiceVolume = p.skin.hiveVoiceVolume ?? 75;
  skinPatch.hiveVoiceMuted = Boolean(p.skin.hiveVoiceMuted);
  skinPatch.hiveSfxMuted = Boolean(p.skin.hiveSfxMuted);
  skinPatch.hiveEasterEggsEnabled = p.skin.hiveEasterEggsEnabled !== false;
  skinPatch.hiveUnlockedEggs = Array.from(new Set([
    ...(Array.isArray(curSkin.hiveUnlockedEggs) ? curSkin.hiveUnlockedEggs : []),
    ...(Array.isArray(p.skin.hiveUnlockedEggs) ? p.skin.hiveUnlockedEggs : []),
  ]));
  skinPatch.hiveAutoAvoidCatOverlap = p.skin.hiveAutoAvoidCatOverlap !== false;
  skinPatch.hiveLightCrystalMode = (curSkin.hiveLightCrystalMode && curSkin.hiveLightCrystalMode !== 'off')
    ? curSkin.hiveLightCrystalMode
    : (p.skin.hiveLightCrystalMode || 'off');
  skinPatch.hiveStartupStyle = p.skin.hiveStartupStyle || 'starlight-sketch';
  skinPatch.hiveStartupVideoPath = curSkin.hiveStartupVideoPath || p.skin.hiveStartupVideoPath || '';
  skinPatch.activeWorkspacePreset = curSkin.activeWorkspacePreset || p.skin.activeWorkspacePreset || '';
  skinPatch.composerDragEnabled = p.skin.composerDragEnabled !== false;
  skinPatch.composerOffsetY = curSkin.composerOffsetY || p.skin.composerOffsetY || 0;

  for (const k of HOST_PROFILE_LABS_BOOL_KEYS) {
    labsPatch[k] = Boolean(curLabs[k] || p.labs[k]);
  }
  if (labsPatch.codeGalaxyEnabled && !labsPatch.codeGalaxyConfirmed) {
    labsPatch.codeGalaxyEnabled = false;
  }

  return {
    skinPatch,
    labsPatch,
    restoredCount: countActiveHostFeatures(p),
  };
}

function sanitizeHubConfig(input = {}) {
  const tabs = new Set(['presets', 'wallpaper', 'colors', 'widgets', 'bettergravity', 'greetings', 'fonts', 'translation', 'enhance', 'labs', 'context', 'pets', 'system']);
  const rawPort = Number.parseInt(String(input.mobileBridgePort ?? ''), 10);
  const mobileBridgePort = Number.isFinite(rawPort) && rawPort >= 1024 && rawPort <= 65535
    ? rawPort
    : DEFAULT_HUB_CONFIG.mobileBridgePort;
  const rawPreset = typeof input.activeWorkspacePreset === 'string' ? input.activeWorkspacePreset.trim() : '';
  return {
    skinEnabled: bool(input.skinEnabled, DEFAULT_HUB_CONFIG.skinEnabled),
    catPetEnabled: bool(input.catPetEnabled, DEFAULT_HUB_CONFIG.catPetEnabled),
    hachimiPetEnabled: bool(input.hachimiPetEnabled, DEFAULT_HUB_CONFIG.hachimiPetEnabled),
    hachimiShellMode: input.hachimiShellMode === 'webview2' ? 'webview2' : 'electron',
    activeTab: tabs.has(input.activeTab) ? input.activeTab : DEFAULT_HUB_CONFIG.activeTab,
    hubProfileMode: input.hubProfileMode === 'pro' ? 'pro' : 'dream',
    firstRunModeChosen: bool(input.firstRunModeChosen, DEFAULT_HUB_CONFIG.firstRunModeChosen),
    activeWorkspacePreset: isValidWorkspacePresetId(rawPreset) ? rawPreset : '',
    prePresetSnapshot: sanitizePrePresetSnapshot(input.prePresetSnapshot),
    autoOpenHubOnLaunch: bool(input.autoOpenHubOnLaunch, DEFAULT_HUB_CONFIG.autoOpenHubOnLaunch),
    hostDetached: bool(input.hostDetached, DEFAULT_HUB_CONFIG.hostDetached),
    lastHostProfile: sanitizeHostProfile(input.lastHostProfile),
    hubTheme: input.hubTheme === 'light' ? 'light' : 'dark',
    navCompact: bool(input.navCompact, DEFAULT_HUB_CONFIG.navCompact),
    mobileBridgeEnabled: bool(input.mobileBridgeEnabled, DEFAULT_HUB_CONFIG.mobileBridgeEnabled),
    mobileBridgeLan: bool(input.mobileBridgeLan, DEFAULT_HUB_CONFIG.mobileBridgeLan),
    mobileBridgePort,
    mobileSyncReadOnly: bool(input.mobileSyncReadOnly, DEFAULT_HUB_CONFIG.mobileSyncReadOnly),
    mobileBidirectionalChat: bool(input.mobileBidirectionalChat, DEFAULT_HUB_CONFIG.mobileBidirectionalChat),
    mobileRemoteControl: bool(input.mobileRemoteControl, DEFAULT_HUB_CONFIG.mobileRemoteControl),
    mobileReverseTunnel: bool(input.mobileReverseTunnel, DEFAULT_HUB_CONFIG.mobileReverseTunnel),
    onboardingStatus: ['done', 'skipped'].includes(input.onboardingStatus)
      ? input.onboardingStatus
      : DEFAULT_HUB_CONFIG.onboardingStatus,
  };
}

function readHubConfig(hubSettingsPath) {
  if (fs.existsSync(hubSettingsPath)) {
    const raw = readJson(hubSettingsPath, null);
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      if (!Object.prototype.hasOwnProperty.call(raw, 'firstRunModeChosen')) {
        return sanitizeHubConfig({ ...raw, firstRunModeChosen: true });
      }
      return sanitizeHubConfig(raw);
    }
  }
  return sanitizeHubConfig(DEFAULT_HUB_CONFIG);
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
  const installedWidgetsDir = path.join(rootDir, 'installed-widgets');
  const installedThemesDir = path.join(rootDir, 'installed-themes');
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

  for (const dir of [rootDir, skinDir, themesDir, installedWidgetsDir, installedThemesDir, catDir, hachimiDir, runtimeDir]) {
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
        firstRunModeChosen: migratedFrom.length > 0,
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
    installedWidgetsDir,
    installedThemesDir,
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
  HOST_PROFILE_SKIN_BOOL_KEYS,
  HOST_PROFILE_LABS_BOOL_KEYS,
  sanitizeHostProfile,
  captureHostProfile,
  countActiveHostFeatures,
  hasActiveHostFeatures,
  mergeRestoredProfile,
  sanitizeHubConfig,
  readHubConfig,
  updateHubConfig,
  ensureToolsDataDir,
};
