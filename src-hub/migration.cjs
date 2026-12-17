const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readJson, writeJson, bool } = require('../shared/storage.cjs');
const { NATIVE_WIDGET_SLOTS, sanitizeWidgetSlots } = require('../Antigravity-Dream-Skin/src/domain/widget-store.cjs');
const { ALLOWED_EASTER_EGG_IDS } = require('../Antigravity-Dream-Skin/src/host/easter-eggs-runtime.cjs');
const { isValidWorkspacePresetId, sanitizePrePresetSnapshot } = require('../shared/workspace-presets.cjs');

function normalizeHostKey(raw) {
  if (typeof raw !== 'string') return 'antigravity-default';
  const trimmed = raw.trim();
  if (!trimmed) return 'antigravity-default';
  if (!/[\\/:]/.test(trimmed) && /^[a-z0-9._-]{2,48}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  let canon = trimmed.replace(/\\/g, '/').replace(/\/+$/g, '').toLowerCase();
  canon = canon
    .replace(/\/resources\/app\.asar$/i, '')
    .replace(/\/app\.asar$/i, '')
    .replace(/\/antigravity\.exe$/i, '')
    .replace(/\/antigravity$/i, '')
    .replace(/\/+$/g, '');
  if (!canon) return 'antigravity-default';
  const digest = crypto.createHash('sha256').update(canon).digest('hex').slice(0, 10);
  return `host-${digest}`;
}

const DEFAULT_HUB_CONFIG = {
  skinEnabled: false,
  catPetEnabled: true,
  hachimiPetEnabled: true,
  physicsPetEnabled: false,
  hakimi3dPetEnabled: false,
  hakimiLoopPetEnabled: false,
  mischiefCatPetEnabled: false,
  hachimiShellMode: 'electron',
  petsLowGpuIdle: false,
  activeTab: 'wallpaper',
  hubProfileMode: 'dream',
  firstRunModeChosen: false,
  activeWorkspacePreset: '',
  prePresetSnapshot: null,
  autoOpenHubOnLaunch: true,
  destroyHubOnTrayClose: false,
  hostDetached: false,
  lastHostKey: 'antigravity-default',
  lastHostProfile: null,
  hostProfiles: {},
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
  'proStatuslineEnabled',
  'commandPaletteEnabled',
  'gitCheckpointAutoEnabled',
  'periodicTableModelPickerEnabled',
  'hiveMemeEnabled',
  'horizonOrbEnabled',
  'horizonOrbByokEnabled',
  'communityThemeFxEnabled',
  'communityDialEnabled',
  'communityMuseEnabled',
  'communityClawdEnabled',
  'communityCodexQuoteEnabled',
  'communityModelPickerEnabled',
  'communityPulseRingEnabled',
  'communityPulseDrawerEnabled',
  'communityFileOpenExtEnabled',
  'hakimiTextureEnabled',
  'hakimiSpecularEnabled',
  'hakimiVeilEnabled',
  'hakimiMonolithEnabled',
  'hakimiSnowfallEnabled',
  'hakimiRailCatEnabled',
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
const MAX_SAVED_HOST_PROFILES = 16;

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
  const rawHub = input.hub && typeof input.hub === 'object' && !Array.isArray(input.hub) ? input.hub : null;
  const skin = {};
  for (const k of HOST_PROFILE_SKIN_BOOL_KEYS) {
    const defVal = k === 'wallpaperEnabled' || k === 'uiColorCustomEnabled' || k === 'hakimiTextureEnabled' || k === 'hakimiSpecularEnabled';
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
  skin.hiveStartupStyle = ['starlight-sketch', 'quick-flash', 'custom-video', 'hakimi-live-coding'].includes(rawSkin.hiveStartupStyle) ? rawSkin.hiveStartupStyle : 'starlight-sketch';
  skin.hiveStartupVideoPath = typeof rawSkin.hiveStartupVideoPath === 'string' ? rawSkin.hiveStartupVideoPath.trim().slice(0, 512) : '';
  skin.activeWorkspacePreset = isValidWorkspacePresetId(rawSkin.activeWorkspacePreset) ? rawSkin.activeWorkspacePreset.trim() : '';
  skin.composerDragEnabled = bool(rawSkin.composerDragEnabled, true);
  skin.composerOffsetY = Number.isFinite(Number(rawSkin.composerOffsetY)) ? Math.max(0, Math.min(1200, Math.round(Number(rawSkin.composerOffsetY)))) : 0;

  // Extended visual, typography, wallpaper, and greeting fidelity
  if (typeof rawSkin.wallpaperId === 'string' && rawSkin.wallpaperId.trim()) {
    skin.wallpaperId = rawSkin.wallpaperId.trim().slice(0, 128);
  }
  if (typeof rawSkin.activeWallpaper === 'string' && rawSkin.activeWallpaper.trim()) {
    skin.activeWallpaper = rawSkin.activeWallpaper.trim().slice(0, 512);
  }
  if (Array.isArray(rawSkin.customWallpapers)) {
    skin.customWallpapers = rawSkin.customWallpapers.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 512)).slice(0, 200);
  }
  if (['transparent', 'glass', 'opaque'].includes(rawSkin.outputMode)) skin.outputMode = rawSkin.outputMode;
  if (['adaptive', 'cover', 'contain'].includes(rawSkin.fit)) skin.fit = rawSkin.fit;
  if (Number.isFinite(Number(rawSkin.opacity))) skin.opacity = Math.max(0, Math.min(100, Math.round(Number(rawSkin.opacity))));
  if (Number.isFinite(Number(rawSkin.scrim))) skin.scrim = Math.max(0, Math.min(90, Math.round(Number(rawSkin.scrim))));
  if (Number.isFinite(Number(rawSkin.zoom))) skin.zoom = Math.max(0.5, Math.min(3, Number(rawSkin.zoom)));
  if (Number.isFinite(Number(rawSkin.positionX))) skin.positionX = Math.max(0, Math.min(100, Math.round(Number(rawSkin.positionX))));
  if (Number.isFinite(Number(rawSkin.positionY))) skin.positionY = Math.max(0, Math.min(100, Math.round(Number(rawSkin.positionY))));
  if (['off', 'stardust', 'petals', 'fireflies', 'grid'].includes(rawSkin.wallpaperAtmosphere)) {
    skin.wallpaperAtmosphere = rawSkin.wallpaperAtmosphere;
  }
  if (typeof rawSkin.uiPreset === 'string' && rawSkin.uiPreset.trim()) {
    skin.uiPreset = rawSkin.uiPreset.trim().slice(0, 64);
  }
  if (rawSkin.uiPalettes && typeof rawSkin.uiPalettes === 'object' && !Array.isArray(rawSkin.uiPalettes)) {
    skin.uiPalettes = JSON.parse(JSON.stringify(rawSkin.uiPalettes));
  }
  if (typeof rawSkin.fontPreset === 'string' && rawSkin.fontPreset.trim()) skin.fontPreset = rawSkin.fontPreset.trim().slice(0, 64);
  if (typeof rawSkin.fontCustomFile === 'string') skin.fontCustomFile = rawSkin.fontCustomFile.trim().slice(0, 512);
  if (typeof rawSkin.fontCustomName === 'string') skin.fontCustomName = rawSkin.fontCustomName.trim().slice(0, 128);
  if (Number.isFinite(Number(rawSkin.fontScale))) skin.fontScale = Math.max(75, Math.min(160, Math.round(Number(rawSkin.fontScale))));
  if (typeof rawSkin.fontApplyToCode === 'boolean') skin.fontApplyToCode = rawSkin.fontApplyToCode;
  if (['random', 'sequential'].includes(rawSkin.greetingsOrder)) skin.greetingsOrder = rawSkin.greetingsOrder;
  if (Array.isArray(rawSkin.greetingsList) && rawSkin.greetingsList.length) {
    skin.greetingsList = rawSkin.greetingsList.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 120)).slice(0, 30);
  }
  if (Number.isFinite(Number(rawSkin.willowMaxWidthPx))) {
    skin.willowMaxWidthPx = Math.max(640, Math.min(1800, Math.round(Number(rawSkin.willowMaxWidthPx))));
  }
  if (typeof rawSkin.horizonOrbPalette === 'string' && /^[a-z0-9-]{2,32}$/.test(rawSkin.horizonOrbPalette.trim())) {
    skin.horizonOrbPalette = rawSkin.horizonOrbPalette.trim();
  }
  if (typeof rawSkin.horizonOrbAudioEnabled === 'boolean') skin.horizonOrbAudioEnabled = rawSkin.horizonOrbAudioEnabled;
  if (['Puck', 'Charon', 'Kore', 'Fenrir', 'Aoede'].includes(rawSkin.horizonOrbByokVoice)) {
    skin.horizonOrbByokVoice = rawSkin.horizonOrbByokVoice;
  }
  const rawCommunityTheme = typeof rawSkin.communityThemeId === 'string' ? rawSkin.communityThemeId.trim().toLowerCase() : '';
  const normCommunityTheme = rawCommunityTheme === 'everforest' ? 'kanagawa' : rawCommunityTheme;
  skin.communityThemeId = ['off', 'google', 'nebula', 'kanagawa', 'bauhaus', 'claude', 'edgerunners'].includes(normCommunityTheme)
    ? normCommunityTheme
    : 'off';
  skin.communityEdgerunnersVariant = ['daybreak', 'nighttime'].includes(rawSkin.communityEdgerunnersVariant)
    ? rawSkin.communityEdgerunnersVariant
    : 'daybreak';
  skin.communityPulseCapMode = ['compact', 'physical'].includes(rawSkin.communityPulseCapMode)
    ? rawSkin.communityPulseCapMode
    : 'compact';
  skin.hakimiThemePreset = ['off', 'crystal', 'velvet', 'aurora'].includes(String(rawSkin.hakimiThemePreset || '').trim().toLowerCase())
    ? String(rawSkin.hakimiThemePreset).trim().toLowerCase()
    : 'off';
  skin.hakimiBgDim = Number.isFinite(Number(rawSkin.hakimiBgDim))
    ? Math.round(Math.max(0, Math.min(0.85, Number(rawSkin.hakimiBgDim))) * 100) / 100
    : 0.18;
  skin.hakimiBgBlur = Number.isFinite(Number(rawSkin.hakimiBgBlur))
    ? Math.round(Math.max(0, Math.min(40, Number(rawSkin.hakimiBgBlur))))
    : 14;
  skin.hakimiVeilMode = ['default', 'twinstar', 'zerog', 'konami', 'midnight', 'gold', 'matrix', 'alert', 'sunset', 'deepsea', 'ojou'].includes(String(rawSkin.hakimiVeilMode || '').trim().toLowerCase())
    ? String(rawSkin.hakimiVeilMode).trim().toLowerCase()
    : 'default';

  const labs = {};
  for (const k of HOST_PROFILE_LABS_BOOL_KEYS) {
    labs[k] = bool(rawLabs[k], false);
  }
  if (labs.codeGalaxyEnabled && !labs.codeGalaxyConfirmed) {
    labs.codeGalaxyEnabled = false;
  }
  if (['google', 'gemini', 'prism'].includes(rawLabs.composerGlowStyle)) labs.composerGlowStyle = rawLabs.composerGlowStyle;
  if (Number.isFinite(Number(rawLabs.composerGlowIntensity))) {
    labs.composerGlowIntensity = Math.max(20, Math.min(100, Math.round(Number(rawLabs.composerGlowIntensity))));
  }
  if (typeof rawLabs.shaderComboParticles === 'boolean') labs.shaderComboParticles = rawLabs.shaderComboParticles;
  if (typeof rawLabs.shaderAtFieldAlert === 'boolean') labs.shaderAtFieldAlert = rawLabs.shaderAtFieldAlert;
  if (typeof rawLabs.shaderBlackHoleCompact === 'boolean') labs.shaderBlackHoleCompact = rawLabs.shaderBlackHoleCompact;
  if (typeof rawLabs.shaderEdgeVignette === 'boolean') labs.shaderEdgeVignette = rawLabs.shaderEdgeVignette;

  let hub = null;
  if (rawHub) {
    hub = {
      hubProfileMode: rawHub.hubProfileMode === 'pro' ? 'pro' : 'dream',
      activeWorkspacePreset: isValidWorkspacePresetId(rawHub.activeWorkspacePreset) ? rawHub.activeWorkspacePreset.trim() : '',
      prePresetSnapshot: sanitizePrePresetSnapshot(rawHub.prePresetSnapshot),
    };
    if (typeof rawHub.catPetEnabled === 'boolean') hub.catPetEnabled = rawHub.catPetEnabled;
    if (typeof rawHub.hachimiPetEnabled === 'boolean') hub.hachimiPetEnabled = rawHub.hachimiPetEnabled;
    if (typeof rawHub.physicsPetEnabled === 'boolean') hub.physicsPetEnabled = rawHub.physicsPetEnabled;
    if (typeof rawHub.hakimi3dPetEnabled === 'boolean') hub.hakimi3dPetEnabled = rawHub.hakimi3dPetEnabled;
    if (typeof rawHub.hakimiLoopPetEnabled === 'boolean') hub.hakimiLoopPetEnabled = rawHub.hakimiLoopPetEnabled;
    if (typeof rawHub.mischiefCatPetEnabled === 'boolean') hub.mischiefCatPetEnabled = rawHub.mischiefCatPetEnabled;
  }

  let savedAt = null;
  if (typeof input.savedAt === 'string' && input.savedAt.trim()) {
    const t = Date.parse(input.savedAt);
    if (Number.isFinite(t)) savedAt = new Date(t).toISOString();
  }

  return hub ? { savedAt, hostKey: input.hostKey ? normalizeHostKey(input.hostKey) : undefined, skin, labs, hub } : { savedAt, hostKey: input.hostKey ? normalizeHostKey(input.hostKey) : undefined, skin, labs };
}

function captureHostProfile(skinData = {}, labsData = {}, hubData = null) {
  return sanitizeHostProfile({
    savedAt: new Date().toISOString(),
    hostKey: hubData?.hostKey || hubData?.lastHostKey || undefined,
    skin: skinData || {},
    labs: labsData || {},
    ...(hubData && typeof hubData === 'object' ? { hub: hubData } : {}),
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
  if (p.skin.proStatuslineEnabled) count++;
  if (p.skin.commandPaletteEnabled) count++;
  if (p.skin.gitCheckpointAutoEnabled) count++;
  if (p.skin.periodicTableModelPickerEnabled) count++;
  if (p.skin.hiveMemeEnabled) count++;
  if (p.skin.horizonOrbEnabled) count++;
  if (p.skin.horizonOrbByokEnabled) count++;
  if (p.skin.communityThemeId && p.skin.communityThemeId !== 'off') count++;
  if (p.skin.communityThemeFxEnabled) count++;
  if (p.skin.communityDialEnabled) count++;
  if (p.skin.communityMuseEnabled) count++;
  if (p.skin.communityClawdEnabled) count++;
  if (p.skin.communityCodexQuoteEnabled) count++;
  if (p.skin.communityModelPickerEnabled) count++;
  if (p.skin.communityPulseRingEnabled) count++;
  if (p.skin.communityPulseDrawerEnabled) count++;
  if (p.skin.communityFileOpenExtEnabled) count++;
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
  const hubPatch = {};
  if (!p) {
    if (options.forceSkinEnabled) skinPatch.enabled = true;
    return { skinPatch, labsPatch, hubPatch, restoredCount: 0 };
  }

  for (const k of HOST_PROFILE_SKIN_BOOL_KEYS) {
    if (k === 'wallpaperEnabled' || k === 'uiColorCustomEnabled') {
      skinPatch[k] = Boolean(p.skin[k]);
    } else {
      skinPatch[k] = Boolean(curSkin[k] || p.skin[k]);
    }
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

  if (p.skin.wallpaperId) skinPatch.wallpaperId = p.skin.wallpaperId;
  if (p.skin.activeWallpaper) skinPatch.activeWallpaper = p.skin.activeWallpaper;
  if (Array.isArray(p.skin.customWallpapers) && p.skin.customWallpapers.length) {
    skinPatch.customWallpapers = Array.from(new Set([
      ...(Array.isArray(curSkin.customWallpapers) ? curSkin.customWallpapers : []),
      ...p.skin.customWallpapers,
    ])).slice(0, 200);
  }
  if (p.skin.outputMode) skinPatch.outputMode = p.skin.outputMode;
  if (p.skin.fit) skinPatch.fit = p.skin.fit;
  if (Number.isFinite(p.skin.opacity)) skinPatch.opacity = p.skin.opacity;
  if (Number.isFinite(p.skin.scrim)) skinPatch.scrim = p.skin.scrim;
  if (Number.isFinite(p.skin.zoom)) skinPatch.zoom = p.skin.zoom;
  if (Number.isFinite(p.skin.positionX)) skinPatch.positionX = p.skin.positionX;
  if (Number.isFinite(p.skin.positionY)) skinPatch.positionY = p.skin.positionY;
  if (p.skin.wallpaperAtmosphere) skinPatch.wallpaperAtmosphere = p.skin.wallpaperAtmosphere;
  if (p.skin.uiPreset) skinPatch.uiPreset = p.skin.uiPreset;
  if (p.skin.uiPalettes) skinPatch.uiPalettes = JSON.parse(JSON.stringify(p.skin.uiPalettes));
  if (p.skin.fontPreset) skinPatch.fontPreset = p.skin.fontPreset;
  if (typeof p.skin.fontCustomFile === 'string' && p.skin.fontCustomFile) skinPatch.fontCustomFile = p.skin.fontCustomFile;
  if (typeof p.skin.fontCustomName === 'string' && p.skin.fontCustomName) skinPatch.fontCustomName = p.skin.fontCustomName;
  if (Number.isFinite(p.skin.fontScale)) skinPatch.fontScale = p.skin.fontScale;
  if (typeof p.skin.fontApplyToCode === 'boolean') skinPatch.fontApplyToCode = p.skin.fontApplyToCode;
  if (p.skin.greetingsOrder) skinPatch.greetingsOrder = p.skin.greetingsOrder;
  if (Array.isArray(p.skin.greetingsList) && p.skin.greetingsList.length) skinPatch.greetingsList = [...p.skin.greetingsList];
  if (Number.isFinite(p.skin.willowMaxWidthPx)) skinPatch.willowMaxWidthPx = p.skin.willowMaxWidthPx;
  if (p.skin.horizonOrbPalette) skinPatch.horizonOrbPalette = p.skin.horizonOrbPalette;
  if (typeof p.skin.horizonOrbAudioEnabled === 'boolean') skinPatch.horizonOrbAudioEnabled = p.skin.horizonOrbAudioEnabled;
  if (p.skin.horizonOrbByokVoice) skinPatch.horizonOrbByokVoice = p.skin.horizonOrbByokVoice;
  if (p.skin.communityThemeId && p.skin.communityThemeId !== 'off') skinPatch.communityThemeId = p.skin.communityThemeId;
  if (p.skin.communityEdgerunnersVariant) skinPatch.communityEdgerunnersVariant = p.skin.communityEdgerunnersVariant;
  if (p.skin.communityPulseCapMode) skinPatch.communityPulseCapMode = p.skin.communityPulseCapMode;

  for (const k of HOST_PROFILE_LABS_BOOL_KEYS) {
    labsPatch[k] = Boolean(curLabs[k] || p.labs[k]);
  }
  if (labsPatch.codeGalaxyEnabled && !labsPatch.codeGalaxyConfirmed) {
    labsPatch.codeGalaxyEnabled = false;
  }
  if (p.labs.composerGlowStyle) labsPatch.composerGlowStyle = p.labs.composerGlowStyle;
  if (Number.isFinite(p.labs.composerGlowIntensity)) labsPatch.composerGlowIntensity = p.labs.composerGlowIntensity;
  if (typeof p.labs.shaderComboParticles === 'boolean') labsPatch.shaderComboParticles = p.labs.shaderComboParticles;
  if (typeof p.labs.shaderAtFieldAlert === 'boolean') labsPatch.shaderAtFieldAlert = p.labs.shaderAtFieldAlert;
  if (typeof p.labs.shaderBlackHoleCompact === 'boolean') labsPatch.shaderBlackHoleCompact = p.labs.shaderBlackHoleCompact;
  if (typeof p.labs.shaderEdgeVignette === 'boolean') labsPatch.shaderEdgeVignette = p.labs.shaderEdgeVignette;

  if (p.hub) {
    hubPatch.hubProfileMode = p.hub.hubProfileMode === 'pro' ? 'pro' : 'dream';
    hubPatch.activeWorkspacePreset = p.hub.activeWorkspacePreset || '';
    hubPatch.prePresetSnapshot = p.hub.prePresetSnapshot || null;
    if (typeof p.hub.catPetEnabled === 'boolean') hubPatch.catPetEnabled = p.hub.catPetEnabled;
    if (typeof p.hub.hachimiPetEnabled === 'boolean') hubPatch.hachimiPetEnabled = p.hub.hachimiPetEnabled;
    if (typeof p.hub.physicsPetEnabled === 'boolean') hubPatch.physicsPetEnabled = p.hub.physicsPetEnabled;
    if (typeof p.hub.hakimi3dPetEnabled === 'boolean') hubPatch.hakimi3dPetEnabled = p.hub.hakimi3dPetEnabled;
    if (typeof p.hub.hakimiLoopPetEnabled === 'boolean') hubPatch.hakimiLoopPetEnabled = p.hub.hakimiLoopPetEnabled;
    if (typeof p.hub.mischiefCatPetEnabled === 'boolean') hubPatch.mischiefCatPetEnabled = p.hub.mischiefCatPetEnabled;
  }

  return {
    skinPatch,
    labsPatch,
    hubPatch,
    restoredCount: countActiveHostFeatures(p),
  };
}

function sanitizeHostProfilesMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= MAX_SAVED_HOST_PROFILES) break;
    const nk = normalizeHostKey(k);
    const sp = sanitizeHostProfile(v);
    if (sp) {
      out[nk] = { ...sp, hostKey: nk };
      count++;
    }
  }
  return out;
}

function sanitizeHubConfig(input = {}) {
  const tabs = new Set(['presets', 'wallpaper', 'colors', 'widgets', 'bettergravity', 'greetings', 'fonts', 'translation', 'enhance', 'labs', 'context', 'pets', 'system']);
  const rawPort = Number.parseInt(String(input.mobileBridgePort ?? ''), 10);
  const mobileBridgePort = Number.isFinite(rawPort) && rawPort >= 1024 && rawPort <= 65535
    ? rawPort
    : DEFAULT_HUB_CONFIG.mobileBridgePort;
  const rawPreset = typeof input.activeWorkspacePreset === 'string' ? input.activeWorkspacePreset.trim() : '';
  const hostProfiles = sanitizeHostProfilesMap(input.hostProfiles);
  const lastHostKey = normalizeHostKey(input.lastHostKey || DEFAULT_HUB_CONFIG.lastHostKey);
  const lastHostProfile = sanitizeHostProfile(input.lastHostProfile) || hostProfiles[lastHostKey] || null;
  return {
    skinEnabled: bool(input.skinEnabled, DEFAULT_HUB_CONFIG.skinEnabled),
    catPetEnabled: bool(input.catPetEnabled, DEFAULT_HUB_CONFIG.catPetEnabled),
    hachimiPetEnabled: bool(input.hachimiPetEnabled, DEFAULT_HUB_CONFIG.hachimiPetEnabled),
    physicsPetEnabled: bool(input.physicsPetEnabled, DEFAULT_HUB_CONFIG.physicsPetEnabled),
    hakimi3dPetEnabled: bool(input.hakimi3dPetEnabled, DEFAULT_HUB_CONFIG.hakimi3dPetEnabled),
    hakimiLoopPetEnabled: bool(input.hakimiLoopPetEnabled, DEFAULT_HUB_CONFIG.hakimiLoopPetEnabled),
    mischiefCatPetEnabled: bool(input.mischiefCatPetEnabled, DEFAULT_HUB_CONFIG.mischiefCatPetEnabled),
    hachimiShellMode: input.hachimiShellMode === 'webview2' ? 'webview2' : 'electron',
    petsLowGpuIdle: bool(input.petsLowGpuIdle, DEFAULT_HUB_CONFIG.petsLowGpuIdle),
    activeTab: tabs.has(input.activeTab) ? input.activeTab : DEFAULT_HUB_CONFIG.activeTab,
    hubProfileMode: input.hubProfileMode === 'pro' ? 'pro' : 'dream',
    firstRunModeChosen: bool(input.firstRunModeChosen, DEFAULT_HUB_CONFIG.firstRunModeChosen),
    activeWorkspacePreset: isValidWorkspacePresetId(rawPreset) ? rawPreset : '',
    prePresetSnapshot: sanitizePrePresetSnapshot(input.prePresetSnapshot),
    autoOpenHubOnLaunch: bool(input.autoOpenHubOnLaunch, DEFAULT_HUB_CONFIG.autoOpenHubOnLaunch),
    destroyHubOnTrayClose: bool(input.destroyHubOnTrayClose, DEFAULT_HUB_CONFIG.destroyHubOnTrayClose),
    hostDetached: bool(input.hostDetached, DEFAULT_HUB_CONFIG.hostDetached),
    lastHostKey,
    lastHostProfile,
    hostProfiles,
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
  const physicsPetDir = path.join(rootDir, 'physics-pet');
  const hakimi3dPetDir = path.join(rootDir, 'hakimi3d-pet');
  const hakimiLoopPetDir = path.join(rootDir, 'hakimi-loop-pet');
  const mischiefCatPetDir = path.join(rootDir, 'mischief-cat-pet');
  const runtimeDir = path.join(rootDir, 'runtime');

  const skinSettingsPath = path.join(skinDir, 'settings.json');
  const catSettingsPath = path.join(catDir, 'settings.json');
  const hachimiSettingsPath = path.join(hachimiDir, 'settings.json');
  const promptsPath = path.join(rootDir, 'prompts.json');
  const cyberLabsPath = path.join(rootDir, 'cyber-labs.json');
  const stardustPath = path.join(rootDir, 'stardust-rpg.json');
  const hubSettingsPath = path.join(rootDir, 'hub.json');
  const markerPath = path.join(rootDir, 'migrated.json');

  for (const dir of [rootDir, skinDir, themesDir, installedWidgetsDir, installedThemesDir, catDir, hachimiDir, physicsPetDir, hakimi3dPetDir, hakimiLoopPetDir, mischiefCatPetDir, runtimeDir]) {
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
    physicsPetDir,
    hakimi3dPetDir,
    hakimiLoopPetDir,
    mischiefCatPetDir,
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
  normalizeHostKey,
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
