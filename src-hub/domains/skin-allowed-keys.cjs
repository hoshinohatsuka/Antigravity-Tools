'use strict';

const SKIN_SAVE_ALLOWED_KEYS = Object.freeze([
  'enabled', 'wallpaperEnabled', 'outputMode', 'fit', 'scrim', 'opacity',
  'positionX', 'positionY', 'zoom', 'customWallpapers', 'activeWallpaper',
  'includeBuiltinInRotation', 'rotationEnabled', 'rotationIntervalMinutes',
  'rotationOrder', 'carouselVideoAdvance', 'videoMuted', 'videoVolume',
  'videoPauseWhenHidden', 'wallpaperAtmosphere', 'uiColorCustomEnabled', 'uiPreset', 'uiPalettes',
  'greetingsEnabled', 'greetingsOrder', 'greetingsList', 'welcomeCardsEnabled',
  'fontEnabled', 'fontPreset', 'fontCustomFile', 'fontCustomName',
  'fontScale', 'fontApplyToCode',
  'translationEnabled', 'translationLang', 'translationTranslateAttrs', 'translationCustomGlossary',
  'activeCssThemes', 'activeWorkspacePreset', 'widgetSlots', 'activeThemePackId',
  'performanceGuardEnabled', 'catppuccinAccentEnabled', 'catppuccinFlavor', 'catppuccinAccent',
  'willowColorEnabled', 'willowWorkspaceColor', 'willowHomeGlowEnabled', 'willowStreamRevealEnabled',
  'willowMaxWidthEnabled', 'willowMaxWidthPx', 'willowTopAccentLine',
  'willowSlimScrollbar', 'timelineRailEnabled', 'composerQuickBtnEnabled',
  'composerDragEnabled', 'composerOffsetY',
  'hiveRoleMode', 'hiveCharacterSkin', 'hiveCustomSkinDir', 'hiveDockSide',
  'hiveDockLocked', 'hiveDockPosition', 'hiveVoiceVolume', 'hiveVoiceMuted',
  'hiveSfxMuted', 'hiveEasterEggsEnabled', 'hiveUnlockedEggs', 'hiveAutoAvoidCatOverlap',
  'hivePrivacyMode', 'hiveLightCrystalMode', 'hiveStartupEnabled', 'hiveStartupAudioEnabled',
  'hiveHomeEmblemEnabled', 'hiveNightLampEnabled', 'hiveCodeFoldEnabled', 'willowShortModelPillEnabled',
  'hiveStartupStyle', 'hiveStartupVideoPath',
  'forkChatEnabled', 'forkChatWorktreeDefault', 'enhancedCompactEnabled',
  'proStatuslineEnabled', 'commandPaletteEnabled', 'gitCheckpointAutoEnabled',
  'periodicTableModelPickerEnabled', 'wallpaperId', 'hostScanMode',
  'protectEditor', 'protectTerminal', 'filePreviewEnabled', 'replyStickersEnabled',
  'hiveMemeEnabled', 'horizonOrbEnabled', 'horizonOrbPalette',
  'horizonOrbAudioEnabled', 'horizonOrbByokEnabled', 'horizonOrbByokVoice',
  'communityThemeId', 'communityEdgerunnersVariant', 'communityThemeFxEnabled',
  'communityDialEnabled', 'communityMuseEnabled', 'communityClawdEnabled',
  'communityCodexQuoteEnabled', 'communityModelPickerEnabled',
  'communityPulseRingEnabled', 'communityPulseDrawerEnabled',
  'communityPulseCapMode', 'communityFileOpenExtEnabled',
  'hakimiThemePreset', 'hakimiTextureEnabled', 'hakimiSpecularEnabled',
  'hakimiVeilEnabled', 'hakimiMonolithEnabled', 'hakimiSnowfallEnabled', 'hakimiRailCatEnabled',
  'hakimiBgDim', 'hakimiBgBlur', 'hakimiVeilMode',
]);

const SKIN_SAVE_ALLOWED_SET = new Set(SKIN_SAVE_ALLOWED_KEYS);

function filterSkinSavePatch(partial, extraKeys = []) {
  const extra = Array.isArray(extraKeys) && extraKeys.length ? new Set(extraKeys) : null;
  return Object.fromEntries(
    Object.entries(partial && typeof partial === 'object' ? partial : {}).filter(([k]) => SKIN_SAVE_ALLOWED_SET.has(k) || Boolean(extra && extra.has(k)))
  );
}

module.exports = {
  SKIN_SAVE_ALLOWED_KEYS,
  filterSkinSavePatch,
};
