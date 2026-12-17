const os = require("node:os");
const path = require("node:path");
const { readJson, writeJson, finite, bool } = require("../../../shared/storage.cjs");
const { FONT_PRESET_IDS, sanitizeFontName } = require("./font-catalog.cjs");
const { NATIVE_WIDGET_SLOTS, sanitizeWidgetSlots } = require("./widget-store.cjs");
const { ALLOWED_EASTER_EGG_IDS } = require("../host/easter-eggs-runtime.cjs");
const {
  CATPPUCCIN_FLAVOR_IDS,
  CATPPUCCIN_ACCENT_IDS,
  WILLOW_COLOR_IDS,
} = require("./bettergravity-presets.cjs");

const TRANSLATION_LANG_IDS = ["off", "zh-CN", "neko-zh", "zh-TW", "ja", "ko"];
const WALLPAPER_ATMOSPHERE_IDS = ["off", "starlight", "sakura", "snow", "mint"];
const HIVE_ROLE_MODE_IDS = ["auto", "neon", "hydrogen", "carbon", "claude", "gpt"];
const HIVE_CHARACTER_SKIN_IDS = ["default", "crown", "pajama", "ultimate", "custom"];
const HIVE_CRYSTAL_MODE_IDS = ["off", "liquid", "prism", "depth"];
const HIVE_STARTUP_STYLE_IDS = ["starlight-sketch", "quick-flash", "custom-video", "hakimi-live-coding"];
const HAKIMI_THEME_PRESET_IDS = ["off", "crystal", "velvet", "aurora"];
const HAKIMI_VEIL_MODES = ["default", "twinstar", "zerog", "konami", "midnight", "gold", "matrix", "alert", "sunset", "deepsea", "ojou"];
const COMMUNITY_THEME_IDS = ["off", "google", "nebula", "kanagawa", "bauhaus", "claude", "edgerunners"];
const COMMUNITY_EDGERUNNERS_VARIANTS = ["daybreak", "nighttime"];
const COMMUNITY_PULSE_CAP_MODES = ["compact", "physical"];

const UI_PRESETS = {
  "dream-violet": {
    label: "星梦蓝紫（默认）",
    subtitle: "默认 · 星梦双子",
    swatch: "#b99bea",
    dark: {
      sidebarBg: "#211e2d",
      sidebarAlpha: 96,
      workspaceBg: "#1c1926",
      workspaceVeilAlpha: 0,
      composerBg: "#312842",
      composerAlpha: 72,
      readingBg: "#211e2d",
      readingAlpha: 78,
      accentColor: "#b99bea",
      textColorEnabled: false,
      textColor: "#f3ecff",
    },
    light: {
      sidebarBg: "#f3edfc",
      sidebarAlpha: 96,
      workspaceBg: "#faf7ff",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 76,
      readingBg: "#fffaff",
      readingAlpha: 82,
      accentColor: "#8f6bd1",
      textColorEnabled: false,
      textColor: "#241938",
    },
  },
  "cyber-cyan": {
    label: "赛博霓虹青",
    subtitle: "赛博 · 霓虹青",
    swatch: "#38bdf8",
    dark: {
      sidebarBg: "#0f1c26",
      sidebarAlpha: 95,
      workspaceBg: "#0b141c",
      workspaceVeilAlpha: 0,
      composerBg: "#142938",
      composerAlpha: 74,
      readingBg: "#10222f",
      readingAlpha: 76,
      accentColor: "#38bdf8",
      textColorEnabled: false,
      textColor: "#e6f6ff",
    },
    light: {
      sidebarBg: "#e9f6fc",
      sidebarAlpha: 96,
      workspaceBg: "#f4fbff",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#f8fdff",
      readingAlpha: 84,
      accentColor: "#0284c7",
      textColorEnabled: false,
      textColor: "#0c2536",
    },
  },
  "sakura-mist": {
    label: "樱花云雾粉",
    subtitle: "云雾 · 樱花粉",
    swatch: "#f472b6",
    dark: {
      sidebarBg: "#291c25",
      sidebarAlpha: 95,
      workspaceBg: "#21161e",
      workspaceVeilAlpha: 0,
      composerBg: "#3d2636",
      composerAlpha: 72,
      readingBg: "#2c1d28",
      readingAlpha: 78,
      accentColor: "#f472b6",
      textColorEnabled: false,
      textColor: "#ffeef7",
    },
    light: {
      sidebarBg: "#fdf0f6",
      sidebarAlpha: 96,
      workspaceBg: "#fff7fa",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#fff9fc",
      readingAlpha: 84,
      accentColor: "#db2777",
      textColorEnabled: false,
      textColor: "#3a1829",
    },
  },
  "emerald-glass": {
    label: "森灵翡翠绿",
    subtitle: "森灵 · 翡翠绿",
    swatch: "#34d399",
    dark: {
      sidebarBg: "#12241f",
      sidebarAlpha: 95,
      workspaceBg: "#0e1c18",
      workspaceVeilAlpha: 0,
      composerBg: "#1a342c",
      composerAlpha: 74,
      readingBg: "#142922",
      readingAlpha: 78,
      accentColor: "#34d399",
      textColorEnabled: false,
      textColor: "#e8fff5",
    },
    light: {
      sidebarBg: "#ecfaf4",
      sidebarAlpha: 96,
      workspaceBg: "#f5fdf9",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#f7fdfa",
      readingAlpha: 84,
      accentColor: "#059669",
      textColorEnabled: false,
      textColor: "#103025",
    },
  },
  "rose": {
    label: "玫瑰",
    subtitle: "古典 · 暮玫瑰",
    swatch: "#9f6172",
    dark: {
      sidebarBg: "#24191d",
      sidebarAlpha: 95,
      workspaceBg: "#1c1417",
      workspaceVeilAlpha: 0,
      composerBg: "#36232a",
      composerAlpha: 74,
      readingBg: "#281b20",
      readingAlpha: 78,
      accentColor: "#9f6172",
      textColorEnabled: false,
      textColor: "#fceef2",
    },
    light: {
      sidebarBg: "#f9eff2",
      sidebarAlpha: 96,
      workspaceBg: "#fff8fa",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#fff9fb",
      readingAlpha: 84,
      accentColor: "#9f6172",
      textColorEnabled: false,
      textColor: "#381c25",
    },
  },
  "amber": {
    label: "琥珀",
    subtitle: "暖阳 · 琥珀金",
    swatch: "#f0a050",
    dark: {
      sidebarBg: "#261d14",
      sidebarAlpha: 95,
      workspaceBg: "#1d160f",
      workspaceVeilAlpha: 0,
      composerBg: "#382a1c",
      composerAlpha: 74,
      readingBg: "#2a2015",
      readingAlpha: 78,
      accentColor: "#f0a050",
      textColorEnabled: false,
      textColor: "#fff4e6",
    },
    light: {
      sidebarBg: "#fdf4ea",
      sidebarAlpha: 96,
      workspaceBg: "#fffaf4",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#fffbf6",
      readingAlpha: 84,
      accentColor: "#d9822b",
      textColorEnabled: false,
      textColor: "#3b240b",
    },
  },
  "light-blue": {
    label: "浅蓝色",
    subtitle: "晴岚 · 浅水蓝",
    swatch: "#87ceeb",
    dark: {
      sidebarBg: "#142029",
      sidebarAlpha: 95,
      workspaceBg: "#0f1820",
      workspaceVeilAlpha: 0,
      composerBg: "#1c2e3b",
      composerAlpha: 74,
      readingBg: "#162430",
      readingAlpha: 78,
      accentColor: "#87ceeb",
      textColorEnabled: false,
      textColor: "#eaf7ff",
    },
    light: {
      sidebarBg: "#edf7fc",
      sidebarAlpha: 96,
      workspaceBg: "#f6fbff",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#f9fdff",
      readingAlpha: 84,
      accentColor: "#4ba3c7",
      textColorEnabled: false,
      textColor: "#0e2938",
    },
  },
  "peach": {
    label: "桃色",
    subtitle: "甜润 · 蜜桃奶",
    swatch: "#ffcba4",
    dark: {
      sidebarBg: "#281e19",
      sidebarAlpha: 95,
      workspaceBg: "#1f1713",
      workspaceVeilAlpha: 0,
      composerBg: "#3b2c24",
      composerAlpha: 74,
      readingBg: "#2d211b",
      readingAlpha: 78,
      accentColor: "#ffcba4",
      textColorEnabled: false,
      textColor: "#fff4eb",
    },
    light: {
      sidebarBg: "#fdf3eb",
      sidebarAlpha: 96,
      workspaceBg: "#fff9f4",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#fffaf6",
      readingAlpha: 84,
      accentColor: "#e8965e",
      textColorEnabled: false,
      textColor: "#3d2416",
    },
  },
  "khaki": {
    label: "卡其色",
    subtitle: "温柔 · 奶茶棕",
    swatch: "#c3b091",
    dark: {
      sidebarBg: "#23201a",
      sidebarAlpha: 95,
      workspaceBg: "#1b1813",
      workspaceVeilAlpha: 0,
      composerBg: "#342f26",
      composerAlpha: 74,
      readingBg: "#27231c",
      readingAlpha: 78,
      accentColor: "#c3b091",
      textColorEnabled: false,
      textColor: "#f7f3eb",
    },
    light: {
      sidebarBg: "#f6f3ec",
      sidebarAlpha: 96,
      workspaceBg: "#fbf9f5",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#fcfbf8",
      readingAlpha: 84,
      accentColor: "#9c8765",
      textColorEnabled: false,
      textColor: "#332c20",
    },
  },
  "caramel": {
    label: "焦糖色",
    subtitle: "烘焙 · 焦糖金",
    swatch: "#c68e17",
    dark: {
      sidebarBg: "#251e12",
      sidebarAlpha: 95,
      workspaceBg: "#1c160d",
      workspaceVeilAlpha: 0,
      composerBg: "#382c19",
      composerAlpha: 74,
      readingBg: "#2a2113",
      readingAlpha: 78,
      accentColor: "#c68e17",
      textColorEnabled: false,
      textColor: "#fff6e0",
    },
    light: {
      sidebarBg: "#fbf4e4",
      sidebarAlpha: 96,
      workspaceBg: "#fffaf0",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#fffcf4",
      readingAlpha: 84,
      accentColor: "#c68e17",
      textColorEnabled: false,
      textColor: "#3b2908",
    },
  },
  "coffee": {
    label: "咖啡色",
    subtitle: "醇厚 · 摩卡褐",
    swatch: "#4e312d",
    dark: {
      sidebarBg: "#241816",
      sidebarAlpha: 95,
      workspaceBg: "#1b1210",
      workspaceVeilAlpha: 0,
      composerBg: "#4e312d",
      composerAlpha: 78,
      readingBg: "#2d1e1b",
      readingAlpha: 80,
      accentColor: "#b57c72",
      textColorEnabled: false,
      textColor: "#f7ecea",
    },
    light: {
      sidebarBg: "#f3eae8",
      sidebarAlpha: 96,
      workspaceBg: "#faf6f5",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#fcf8f7",
      readingAlpha: 84,
      accentColor: "#4e312d",
      textColorEnabled: false,
      textColor: "#2e1b18",
    },
  },
  "grass-green": {
    label: "草绿色",
    subtitle: "清新 · 嫩草绿",
    swatch: "#7cfc00",
    dark: {
      sidebarBg: "#162412",
      sidebarAlpha: 95,
      workspaceBg: "#101b0d",
      workspaceVeilAlpha: 0,
      composerBg: "#203618",
      composerAlpha: 74,
      readingBg: "#182913",
      readingAlpha: 78,
      accentColor: "#7cfc00",
      textColorEnabled: false,
      textColor: "#efffdf",
    },
    light: {
      sidebarBg: "#f1fbe6",
      sidebarAlpha: 96,
      workspaceBg: "#f8fef2",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#fafff5",
      readingAlpha: 84,
      accentColor: "#4ea800",
      textColorEnabled: false,
      textColor: "#1b3306",
    },
  },
  "aquamarine": {
    label: "蓝晶色",
    subtitle: "晶透 · 海蓝宝",
    swatch: "#7fffd4",
    dark: {
      sidebarBg: "#122420",
      sidebarAlpha: 95,
      workspaceBg: "#0d1c19",
      workspaceVeilAlpha: 0,
      composerBg: "#19352f",
      composerAlpha: 74,
      readingBg: "#142925",
      readingAlpha: 78,
      accentColor: "#7fffd4",
      textColorEnabled: false,
      textColor: "#e6fff7",
    },
    light: {
      sidebarBg: "#eafcf6",
      sidebarAlpha: 96,
      workspaceBg: "#f4fffb",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#f7fffc",
      readingAlpha: 84,
      accentColor: "#24b589",
      textColorEnabled: false,
      textColor: "#0e3328",
    },
  },
  "sky-blue": {
    label: "天蓝色",
    subtitle: "澄澈 · 天空蓝",
    swatch: "#a0d8ef",
    dark: {
      sidebarBg: "#152128",
      sidebarAlpha: 95,
      workspaceBg: "#10191f",
      workspaceVeilAlpha: 0,
      composerBg: "#1e303b",
      composerAlpha: 74,
      readingBg: "#17252e",
      readingAlpha: 78,
      accentColor: "#a0d8ef",
      textColorEnabled: false,
      textColor: "#edf8fd",
    },
    light: {
      sidebarBg: "#eef8fc",
      sidebarAlpha: 96,
      workspaceBg: "#f7fcff",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#f9fdff",
      readingAlpha: 84,
      accentColor: "#53a7ca",
      textColorEnabled: false,
      textColor: "#122d3a",
    },
  },
  "lavender": {
    label: "薰衣草色",
    subtitle: "微醺 · 薰衣草",
    swatch: "#b57edc",
    dark: {
      sidebarBg: "#211929",
      sidebarAlpha: 95,
      workspaceBg: "#191320",
      workspaceVeilAlpha: 0,
      composerBg: "#31243e",
      composerAlpha: 74,
      readingBg: "#251c2f",
      readingAlpha: 78,
      accentColor: "#b57edc",
      textColorEnabled: false,
      textColor: "#f6ecff",
    },
    light: {
      sidebarBg: "#f5eefb",
      sidebarAlpha: 96,
      workspaceBg: "#fbf7ff",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 80,
      readingBg: "#fcf9ff",
      readingAlpha: 84,
      accentColor: "#985bc4",
      textColorEnabled: false,
      textColor: "#2b163b",
    },
  },
  "sakura-snow-cream": {
    label: "樱雪奶霜",
    subtitle: "软绵 · 樱雪粉",
    swatch: "#f9c6d8",
    dark: {
      sidebarBg: "#2a2127",
      sidebarAlpha: 95,
      workspaceBg: "#211a1f",
      workspaceVeilAlpha: 0,
      composerBg: "#3b2d36",
      composerAlpha: 74,
      readingBg: "#2e232a",
      readingAlpha: 78,
      accentColor: "#f9c6d8",
      textColorEnabled: false,
      textColor: "#fff6f9",
    },
    light: {
      sidebarBg: "#fff2f6",
      sidebarAlpha: 96,
      workspaceBg: "#fffafb",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 82,
      readingBg: "#fffbfd",
      readingAlpha: 84,
      accentColor: "#e58aa8",
      textColorEnabled: false,
      textColor: "#422530",
    },
  },
  "mint-milk-cat": {
    label: "薄荷奶猫",
    subtitle: "冰凉 · 薄荷绿",
    swatch: "#98e6cc",
    dark: {
      sidebarBg: "#162421",
      sidebarAlpha: 95,
      workspaceBg: "#101c19",
      workspaceVeilAlpha: 0,
      composerBg: "#1f332f",
      composerAlpha: 74,
      readingBg: "#182926",
      readingAlpha: 78,
      accentColor: "#98e6cc",
      textColorEnabled: false,
      textColor: "#f0fff9",
    },
    light: {
      sidebarBg: "#eefbf6",
      sidebarAlpha: 96,
      workspaceBg: "#f7fdfa",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 82,
      readingBg: "#f9fefc",
      readingAlpha: 84,
      accentColor: "#3cb892",
      textColorEnabled: false,
      textColor: "#18362e",
    },
  },
  "clear-sky-glaze": {
    label: "晴空琉璃",
    subtitle: "澄澈 · 冰蓝",
    swatch: "#7dd3fc",
    dark: {
      sidebarBg: "#121f2b",
      sidebarAlpha: 95,
      workspaceBg: "#0d1720",
      workspaceVeilAlpha: 0,
      composerBg: "#1a2f42",
      composerAlpha: 74,
      readingBg: "#142433",
      readingAlpha: 78,
      accentColor: "#7dd3fc",
      textColorEnabled: false,
      textColor: "#eef8ff",
    },
    light: {
      sidebarBg: "#edf7ff",
      sidebarAlpha: 96,
      workspaceBg: "#f6fbff",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 82,
      readingBg: "#f9fdff",
      readingAlpha: 84,
      accentColor: "#0ea5e9",
      textColorEnabled: false,
      textColor: "#0f2c42",
    },
  },
  "sunset-peach-mist": {
    label: "晚霞桃雾",
    subtitle: "晚霞 · 暖粉",
    swatch: "#fda4af",
    dark: {
      sidebarBg: "#2a1b22",
      sidebarAlpha: 95,
      workspaceBg: "#21141a",
      workspaceVeilAlpha: 0,
      composerBg: "#3d2530",
      composerAlpha: 74,
      readingBg: "#2f1c25",
      readingAlpha: 78,
      accentColor: "#fda4af",
      textColorEnabled: false,
      textColor: "#fff1f3",
    },
    light: {
      sidebarBg: "#fff1f3",
      sidebarAlpha: 96,
      workspaceBg: "#fff8f9",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 82,
      readingBg: "#fffafb",
      readingAlpha: 84,
      accentColor: "#f43f5e",
      textColorEnabled: false,
      textColor: "#401924",
    },
  },
  "starlight-gold": {
    label: "星月流金",
    subtitle: "星辉 · 琥珀",
    swatch: "#fbbf24",
    dark: {
      sidebarBg: "#241e15",
      sidebarAlpha: 95,
      workspaceBg: "#1b160f",
      workspaceVeilAlpha: 0,
      composerBg: "#362c1c",
      composerAlpha: 74,
      readingBg: "#292116",
      readingAlpha: 78,
      accentColor: "#fbbf24",
      textColorEnabled: false,
      textColor: "#fffbeb",
    },
    light: {
      sidebarBg: "#fef7e6",
      sidebarAlpha: 96,
      workspaceBg: "#fffcf2",
      workspaceVeilAlpha: 0,
      composerBg: "#ffffff",
      composerAlpha: 82,
      readingBg: "#fffdf6",
      readingAlpha: 84,
      accentColor: "#d97706",
      textColorEnabled: false,
      textColor: "#3b2806",
    },
  },
};

const DEFAULT_GREETINGS = [
  "{time}，{user}！今天想构建点什么？",
  "欢迎回到 Antigravity，{user} ✨",
  "{user}，灵感已就位，下一步做什么？",
];

function cloneDefaultPalettes() {
  return {
    dark: { ...UI_PRESETS["dream-violet"].dark },
    light: { ...UI_PRESETS["dream-violet"].light },
  };
}

const DEFAULT_SETTINGS = {
  enabled: false,
  wallpaperEnabled: true,
  outputMode: "transparent",
  positionX: 50,
  positionY: 50,
  zoom: 1,
  fit: "adaptive",
  scrim: 12,
  opacity: 55,
  wallpaperId: "gemini-character-sheet-v1",
  customWallpapers: [],
  activeWallpaper: "builtin",
  includeBuiltinInRotation: true,
  rotationEnabled: false,
  rotationIntervalMinutes: 15,
  rotationOrder: "sequential",
  carouselVideoAdvance: "ended",
  videoMuted: true,
  videoVolume: 40,
  videoPauseWhenHidden: true,
  wallpaperAtmosphere: "off",
  uiColorCustomEnabled: false,
  uiPreset: "dream-violet",
  uiPalettes: cloneDefaultPalettes(),
  greetingsEnabled: false,
  greetingsOrder: "random",
  greetingsList: [...DEFAULT_GREETINGS],
  welcomeCardsEnabled: false,
  fontEnabled: false,
  fontPreset: "lxgw-neoxihei",
  fontCustomFile: "",
  fontCustomName: "",
  fontScale: 100,
  fontApplyToCode: false,
  translationEnabled: false,
  translationLang: "zh-CN",
  translationTranslateAttrs: true,
  translationCustomGlossary: "",
  activeCssThemes: [],
  activeWorkspacePreset: "",
  widgetSlots: { ...NATIVE_WIDGET_SLOTS },
  activeThemePackId: "",
  performanceGuardEnabled: false,
  hostScanMode: "incremental",
  catppuccinAccentEnabled: false,
  catppuccinFlavor: "mocha",
  catppuccinAccent: "peach",
  willowColorEnabled: false,
  willowWorkspaceColor: "blue",
  willowHomeGlowEnabled: false,
  willowStreamRevealEnabled: false,
  willowMaxWidthEnabled: false,
  willowMaxWidthPx: 920,
  willowTopAccentLine: false,
  willowSlimScrollbar: false,
  timelineRailEnabled: false,
  composerQuickBtnEnabled: false,
  composerDragEnabled: true,
  composerOffsetY: 0,
  hiveRoleMode: "auto",
  hiveCharacterSkin: "default",
  hiveCustomSkinDir: "",
  hiveDockSide: "left",
  hiveDockLocked: false,
  hiveDockPosition: null,
  hiveVoiceVolume: 75,
  hiveVoiceMuted: false,
  hiveSfxMuted: false,
  hiveEasterEggsEnabled: true,
  hiveUnlockedEggs: [],
  hiveAutoAvoidCatOverlap: true,
  hivePrivacyMode: false,
  hiveLightCrystalMode: "off",
  hiveStartupEnabled: false,
  hiveStartupAudioEnabled: false,
  hiveHomeEmblemEnabled: false,
  hiveNightLampEnabled: false,
  hiveCodeFoldEnabled: false,
  willowShortModelPillEnabled: false,
  forkChatEnabled: false,
  forkChatWorktreeDefault: false,
  enhancedCompactEnabled: false,
  proStatuslineEnabled: false,
  commandPaletteEnabled: false,
  gitCheckpointAutoEnabled: false,
  periodicTableModelPickerEnabled: false,
  hiveMemeEnabled: false,
  horizonOrbEnabled: false,
  horizonOrbPalette: "default",
  horizonOrbAudioEnabled: true,
  horizonOrbByokEnabled: false,
  horizonOrbByokVoice: "Puck",
  hiveStartupStyle: "starlight-sketch",
  hiveStartupVideoPath: "",
  protectEditor: true,
  protectTerminal: true,
  filePreviewEnabled: true,
  replyStickersEnabled: false,
  communityThemeId: "off",
  communityEdgerunnersVariant: "daybreak",
  communityThemeFxEnabled: false,
  communityDialEnabled: false,
  communityMuseEnabled: false,
  communityClawdEnabled: false,
  communityCodexQuoteEnabled: false,
  communityModelPickerEnabled: false,
  communityPulseRingEnabled: false,
  communityPulseDrawerEnabled: false,
  communityPulseCapMode: "compact",
  communityFileOpenExtEnabled: false,
  hakimiThemePreset: "off",
  hakimiTextureEnabled: true,
  hakimiSpecularEnabled: true,
  hakimiVeilEnabled: false,
  hakimiVeilMode: "default",
  hakimiBgDim: 0.18,
  hakimiBgBlur: 14,
  hakimiMonolithEnabled: false,
  hakimiSnowfallEnabled: false,
  hakimiRailCatEnabled: false,
};

function sanitizeHex(val, fallback) {
  if (typeof val === "string") {
    const t = val.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(t)) return t.toLowerCase();
  }
  return fallback;
}

function sanitizePalette(input, defaults) {
  const src = input && typeof input === "object" ? input : {};
  return {
    sidebarBg: sanitizeHex(src.sidebarBg, defaults.sidebarBg),
    sidebarAlpha: Math.round(finite(src.sidebarAlpha, defaults.sidebarAlpha, 0, 100)),
    workspaceBg: sanitizeHex(src.workspaceBg, defaults.workspaceBg),
    workspaceVeilAlpha: Math.round(finite(src.workspaceVeilAlpha, defaults.workspaceVeilAlpha ?? 0, 0, 60)),
    composerBg: sanitizeHex(src.composerBg, defaults.composerBg),
    composerAlpha: Math.round(finite(src.composerAlpha, defaults.composerAlpha, 0, 100)),
    readingBg: sanitizeHex(src.readingBg, defaults.readingBg),
    readingAlpha: Math.round(finite(src.readingAlpha, defaults.readingAlpha, 0, 100)),
    accentColor: sanitizeHex(src.accentColor, defaults.accentColor),
    textColorEnabled: bool(src.textColorEnabled, defaults.textColorEnabled),
    textColor: sanitizeHex(src.textColor, defaults.textColor),
  };
}

function sanitizeGreetings(list) {
  if (!Array.isArray(list)) return [...DEFAULT_GREETINGS];
  const out = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const cleaned = item.replace(/[\r\n]+/g, " ").trim().slice(0, 120);
    if (cleaned) out.push(cleaned);
    if (out.length >= 30) break;
  }
  return out.length ? out : [...DEFAULT_GREETINGS];
}

function sanitizeWallpapers(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const normalized = path.resolve(trimmed);
    const key = process.platform === "win32" ? normalized.toLowerCase() : normalized;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(normalized);
    if (out.length >= 200) break;
  }
  return out;
}

function sanitizeCssThemeIds(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!/^(builtin|user):[^/\\]+$/.test(trimmed)) continue;
    if (trimmed.includes("..")) continue;
    if (trimmed === "builtin:linear-cursor-minimal") continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= 32) break;
  }
  return out;
}

const BUILTIN_WALLPAPER_IDS = Object.freeze([
  "builtin",
  "builtin:priestess",
  "hakimi-starlight-video",
  "hakimi-starlight-still",
]);

class DreamSkinSettings {
  constructor(file = path.join(os.homedir(), ".antigravity-dream-skin/settings.json")) {
    this.filePath = file;
    this.data = this.sanitize(readJson(file, DEFAULT_SETTINGS));
  }

  sanitize(v = {}) {
    const customWallpapers = sanitizeWallpapers(v.customWallpapers);
    const rawActive = typeof v.activeWallpaper === "string" ? v.activeWallpaper.trim() : "";
    let activeWallpaper = "builtin";
    if (rawActive && rawActive !== "builtin") {
      if (BUILTIN_WALLPAPER_IDS.includes(rawActive)) {
        activeWallpaper = rawActive;
      } else if (/^h5:[a-z0-9-]+$/i.test(rawActive)) {
        activeWallpaper = `h5:${rawActive.slice(3).toLowerCase()}`;
      } else {
        const norm = path.resolve(rawActive);
        const hit = customWallpapers.find((item) =>
          process.platform === "win32" ? item.toLowerCase() === norm.toLowerCase() : item === norm
        );
        if (hit) activeWallpaper = hit;
      }
    }

    const presetKeys = [...Object.keys(UI_PRESETS), "custom"];
    const uiPreset = presetKeys.includes(v.uiPreset) ? v.uiPreset : "dream-violet";
    const baseDark = (UI_PRESETS[uiPreset] && UI_PRESETS[uiPreset].dark) || UI_PRESETS["dream-violet"].dark;
    const baseLight = (UI_PRESETS[uiPreset] && UI_PRESETS[uiPreset].light) || UI_PRESETS["dream-violet"].light;
    const rawPalettes = v.uiPalettes && typeof v.uiPalettes === "object" ? v.uiPalettes : {};

    const validFontPresets = [...FONT_PRESET_IDS, "custom-file", "custom-name"];
    const fontPreset = validFontPresets.includes(v.fontPreset) ? v.fontPreset : "lxgw-neoxihei";
    const rawFontFile = typeof v.fontCustomFile === "string" ? v.fontCustomFile.trim() : "";
    const fontCustomFile = rawFontFile ? path.resolve(rawFontFile) : "";

    const translationLang = TRANSLATION_LANG_IDS.includes(v.translationLang) ? v.translationLang : "zh-CN";

    return {
      ...DEFAULT_SETTINGS,
      outputMode: v.outputMode === "glass" ? "glass" : "transparent",
      enabled: bool(v.enabled, false),
      wallpaperEnabled: bool(v.wallpaperEnabled, true),
      positionX: finite(v.positionX, 50, 0, 100),
      positionY: finite(v.positionY, 50, 0, 100),
      zoom: finite(v.zoom, 1, 1, 2),
      fit: ["cover", "contain", "adaptive"].includes(v.fit) ? v.fit : "adaptive",
      scrim: finite(v.scrim, 12, 0, 60),
      opacity: finite(v.opacity, 55, 0, 100),
      customWallpapers,
      activeWallpaper,
      includeBuiltinInRotation: bool(v.includeBuiltinInRotation, true),
      rotationEnabled: bool(v.rotationEnabled, false),
      rotationIntervalMinutes: Math.round(finite(v.rotationIntervalMinutes, 15, 1, 240)),
      rotationOrder: v.rotationOrder === "random" ? "random" : "sequential",
      carouselVideoAdvance: v.carouselVideoAdvance === "timer" ? "timer" : "ended",
      videoMuted: bool(v.videoMuted, true),
      videoVolume: Math.round(finite(v.videoVolume, 40, 0, 100)),
      videoPauseWhenHidden: bool(v.videoPauseWhenHidden, true),
      wallpaperAtmosphere: WALLPAPER_ATMOSPHERE_IDS.includes(v.wallpaperAtmosphere) ? v.wallpaperAtmosphere : "off",
      uiColorCustomEnabled: bool(v.uiColorCustomEnabled, false),
      uiPreset,
      uiPalettes: {
        dark: sanitizePalette(rawPalettes.dark, baseDark),
        light: sanitizePalette(rawPalettes.light, baseLight),
      },
      greetingsEnabled: bool(v.greetingsEnabled, false),
      greetingsOrder: v.greetingsOrder === "sequential" ? "sequential" : "random",
      greetingsList: sanitizeGreetings(v.greetingsList),
      welcomeCardsEnabled: bool(v.welcomeCardsEnabled, false),
      fontEnabled: bool(v.fontEnabled, false),
      fontPreset,
      fontCustomFile,
      fontCustomName: sanitizeFontName(v.fontCustomName || ""),
      fontScale: Math.round(finite(v.fontScale, 100, 85, 125)),
      fontApplyToCode: bool(v.fontApplyToCode, false),
      translationEnabled: bool(v.translationEnabled, false),
      translationLang,
      translationTranslateAttrs: bool(v.translationTranslateAttrs, true),
      translationCustomGlossary: typeof v.translationCustomGlossary === "string"
        ? v.translationCustomGlossary.slice(0, 20000)
        : "",
      activeCssThemes: sanitizeCssThemeIds(v.activeCssThemes),
      widgetSlots: sanitizeWidgetSlots(v.widgetSlots),
      activeThemePackId: typeof v.activeThemePackId === "string" && /^[a-z0-9][a-z0-9-]{1,47}$/.test(v.activeThemePackId.trim().toLowerCase())
        ? v.activeThemePackId.trim().toLowerCase()
        : "",
      performanceGuardEnabled: bool(v.performanceGuardEnabled, false),
      hostScanMode: v.hostScanMode === "full" ? "full" : "incremental",
      catppuccinAccentEnabled: bool(v.catppuccinAccentEnabled, false),
      catppuccinFlavor: CATPPUCCIN_FLAVOR_IDS.includes(v.catppuccinFlavor) ? v.catppuccinFlavor : "mocha",
      catppuccinAccent: CATPPUCCIN_ACCENT_IDS.includes(v.catppuccinAccent) ? v.catppuccinAccent : "peach",
      willowColorEnabled: bool(v.willowColorEnabled, false),
      willowWorkspaceColor: WILLOW_COLOR_IDS.includes(v.willowWorkspaceColor) ? v.willowWorkspaceColor : "blue",
      willowHomeGlowEnabled: bool(v.willowHomeGlowEnabled, false),
      willowStreamRevealEnabled: bool(v.willowStreamRevealEnabled, false),
      willowMaxWidthEnabled: bool(v.willowMaxWidthEnabled, false),
      willowMaxWidthPx: Math.round(finite(v.willowMaxWidthPx, 920, 640, 1800)),
      willowTopAccentLine: bool(v.willowTopAccentLine, false),
      willowSlimScrollbar: bool(v.willowSlimScrollbar, false),
      timelineRailEnabled: bool(v.timelineRailEnabled, false),
      composerQuickBtnEnabled: bool(v.composerQuickBtnEnabled, false),
      composerDragEnabled: bool(v.composerDragEnabled, true),
      composerOffsetY: Math.round(finite(v.composerOffsetY, 0, 0, 1200)),
      hiveRoleMode: HIVE_ROLE_MODE_IDS.includes(v.hiveRoleMode) ? v.hiveRoleMode : "auto",
      hiveCharacterSkin: HIVE_CHARACTER_SKIN_IDS.includes(v.hiveCharacterSkin) ? v.hiveCharacterSkin : "default",
      hiveCustomSkinDir: typeof v.hiveCustomSkinDir === "string" ? v.hiveCustomSkinDir.trim().slice(0, 512) : "",
      hiveDockSide: v.hiveDockSide === "right" ? "right" : "left",
      hiveDockLocked: bool(v.hiveDockLocked, false),
      hiveDockPosition: v.hiveDockPosition && typeof v.hiveDockPosition === "object" && !Array.isArray(v.hiveDockPosition) && ["composer", "viewport"].includes(v.hiveDockPosition.anchor)
        ? {
            anchor: v.hiveDockPosition.anchor,
            offsetX: Math.round(finite(v.hiveDockPosition.offsetX, 0, -4000, 4000)),
            offsetY: Math.round(finite(v.hiveDockPosition.offsetY, 0, -4000, 4000)),
            edgeX: v.hiveDockPosition.edgeX === "right" ? "right" : "left",
            edgeY: v.hiveDockPosition.edgeY === "top" ? "top" : "bottom",
            marginX: Math.round(finite(v.hiveDockPosition.marginX, 0, 0, 4000)),
            marginY: Math.round(finite(v.hiveDockPosition.marginY, 0, 0, 4000)),
          }
        : null,
      hiveVoiceVolume: Math.round(finite(v.hiveVoiceVolume, 75, 0, 100)),
      hiveVoiceMuted: bool(v.hiveVoiceMuted, false),
      hiveSfxMuted: bool(v.hiveSfxMuted, false),
      hiveEasterEggsEnabled: bool(v.hiveEasterEggsEnabled, true),
      hiveUnlockedEggs: Array.isArray(v.hiveUnlockedEggs)
        ? Array.from(new Set(v.hiveUnlockedEggs.map((x) => String(x || "").trim()).filter((id) => ALLOWED_EASTER_EGG_IDS.has(id))))
        : [],
      hiveAutoAvoidCatOverlap: bool(v.hiveAutoAvoidCatOverlap, true),
      hivePrivacyMode: bool(v.hivePrivacyMode, false),
      hiveLightCrystalMode: HIVE_CRYSTAL_MODE_IDS.includes(v.hiveLightCrystalMode) ? v.hiveLightCrystalMode : "off",
      hiveStartupEnabled: bool(v.hiveStartupEnabled, false),
      hiveStartupAudioEnabled: bool(v.hiveStartupAudioEnabled, false),
      hiveHomeEmblemEnabled: bool(v.hiveHomeEmblemEnabled, false),
      hiveNightLampEnabled: bool(v.hiveNightLampEnabled, false),
      hiveCodeFoldEnabled: bool(v.hiveCodeFoldEnabled, false),
      willowShortModelPillEnabled: bool(v.willowShortModelPillEnabled, false),
      forkChatEnabled: bool(v.forkChatEnabled, false),
      forkChatWorktreeDefault: bool(v.forkChatWorktreeDefault, false),
      enhancedCompactEnabled: bool(v.enhancedCompactEnabled, false),
      proStatuslineEnabled: bool(v.proStatuslineEnabled, false),
      commandPaletteEnabled: bool(v.commandPaletteEnabled, false),
      gitCheckpointAutoEnabled: bool(v.gitCheckpointAutoEnabled, false),
      periodicTableModelPickerEnabled: bool(v.periodicTableModelPickerEnabled, false),
      hiveMemeEnabled: bool(v.hiveMemeEnabled, false),
      horizonOrbEnabled: bool(v.horizonOrbEnabled, false),
      horizonOrbPalette: typeof v.horizonOrbPalette === "string" && /^[a-z0-9-]{2,32}$/.test(v.horizonOrbPalette.trim())
        ? v.horizonOrbPalette.trim()
        : "default",
      horizonOrbAudioEnabled: bool(v.horizonOrbAudioEnabled, true),
      horizonOrbByokEnabled: bool(v.horizonOrbByokEnabled, false),
      horizonOrbByokVoice: ["Puck", "Charon", "Kore", "Fenrir", "Aoede"].includes(v.horizonOrbByokVoice)
        ? v.horizonOrbByokVoice
        : "Puck",
      hiveStartupStyle: HIVE_STARTUP_STYLE_IDS.includes(v.hiveStartupStyle) ? v.hiveStartupStyle : "starlight-sketch",
      hiveStartupVideoPath: typeof v.hiveStartupVideoPath === "string" ? v.hiveStartupVideoPath.trim().slice(0, 512) : "",
      activeWorkspacePreset: ["", "claude-code-desktop", "starlight-dream"].includes(String(v.activeWorkspacePreset || "").trim())
        ? String(v.activeWorkspacePreset || "").trim()
        : "",
      protectEditor: true,
      protectTerminal: true,
      filePreviewEnabled: v.filePreviewEnabled !== false,
      replyStickersEnabled: Boolean(v.replyStickersEnabled),
      communityThemeId: (() => {
        const raw = typeof v.communityThemeId === "string" ? v.communityThemeId.trim().toLowerCase() : "";
        const mapped = raw === "everforest" ? "kanagawa" : raw;
        return COMMUNITY_THEME_IDS.includes(mapped) ? mapped : "off";
      })(),
      communityEdgerunnersVariant: COMMUNITY_EDGERUNNERS_VARIANTS.includes(v.communityEdgerunnersVariant)
        ? v.communityEdgerunnersVariant
        : "daybreak",
      communityThemeFxEnabled: bool(v.communityThemeFxEnabled, false),
      communityDialEnabled: bool(v.communityDialEnabled, false),
      communityMuseEnabled: bool(v.communityMuseEnabled, false),
      communityClawdEnabled: bool(v.communityClawdEnabled, false),
      communityCodexQuoteEnabled: bool(v.communityCodexQuoteEnabled, false),
      communityModelPickerEnabled: bool(v.communityModelPickerEnabled, false),
      communityPulseRingEnabled: bool(v.communityPulseRingEnabled, false),
      communityPulseDrawerEnabled: bool(v.communityPulseDrawerEnabled, false),
      communityPulseCapMode: COMMUNITY_PULSE_CAP_MODES.includes(v.communityPulseCapMode)
        ? v.communityPulseCapMode
        : "compact",
      communityFileOpenExtEnabled: bool(v.communityFileOpenExtEnabled, false),
      hakimiThemePreset: (() => {
        const raw = typeof v.hakimiThemePreset === "string" ? v.hakimiThemePreset.trim().toLowerCase() : "";
        return HAKIMI_THEME_PRESET_IDS.includes(raw) ? raw : "off";
      })(),
      hakimiTextureEnabled: bool(v.hakimiTextureEnabled, true),
      hakimiSpecularEnabled: bool(v.hakimiSpecularEnabled, true),
      hakimiVeilEnabled: bool(v.hakimiVeilEnabled, false),
      hakimiVeilMode: (() => {
        const raw = typeof v.hakimiVeilMode === "string" ? v.hakimiVeilMode.trim().toLowerCase() : "";
        return HAKIMI_VEIL_MODES.includes(raw) ? raw : "default";
      })(),
      hakimiBgDim: Math.round(finite(v.hakimiBgDim, 0.18, 0, 0.85) * 100) / 100,
      hakimiBgBlur: Math.round(finite(v.hakimiBgBlur, 14, 0, 40)),
      hakimiMonolithEnabled: bool(v.hakimiMonolithEnabled, false),
      hakimiSnowfallEnabled: bool(v.hakimiSnowfallEnabled, false),
      hakimiRailCatEnabled: bool(v.hakimiRailCatEnabled, false),
    };
  }

  update(v) {
    const patch = v && typeof v === "object" ? { ...v } : {};
    const merged = { ...this.data, ...patch };
    // Automatic mutual exclusion between Hakimi glass theme & Community 6 themes
    if (patch.hakimiThemePreset && patch.hakimiThemePreset !== "off") {
      merged.communityThemeId = "off";
    } else if (patch.communityThemeId && patch.communityThemeId !== "off") {
      merged.hakimiThemePreset = "off";
    }
    // Automatic mutual exclusion between Hakimi rail cat & Community Muse composer companion
    if (patch.hakimiRailCatEnabled === true) {
      merged.communityMuseEnabled = false;
    } else if (patch.communityMuseEnabled === true) {
      merged.hakimiRailCatEnabled = false;
    }
    this.data = this.sanitize(merged);
    writeJson(this.filePath, this.data);
    return this.getAll();
  }

  reloadFromDisk() {
    this.data = this.sanitize(readJson(this.filePath, DEFAULT_SETTINGS));
    return this.getAll();
  }

  get(k) {
    return this.data[k];
  }

  getAll() {
    return {
      ...this.data,
      customWallpapers: [...this.data.customWallpapers],
      greetingsList: [...this.data.greetingsList],
      activeCssThemes: [...this.data.activeCssThemes],
      hiveUnlockedEggs: [...(this.data.hiveUnlockedEggs || [])],
      hiveDockPosition: this.data.hiveDockPosition ? { ...this.data.hiveDockPosition } : null,
      widgetSlots: { ...(this.data.widgetSlots || NATIVE_WIDGET_SLOTS) },
      uiPalettes: {
        dark: { ...this.data.uiPalettes.dark },
        light: { ...this.data.uiPalettes.light },
      },
    };
  }
}

module.exports = {
  DreamSkinSettings,
  DEFAULT_SETTINGS,
  UI_PRESETS,
  DEFAULT_GREETINGS,
  TRANSLATION_LANG_IDS,
  WALLPAPER_ATMOSPHERE_IDS,
  HIVE_ROLE_MODE_IDS,
  HIVE_CHARACTER_SKIN_IDS,
  HIVE_CRYSTAL_MODE_IDS,
  HIVE_STARTUP_STYLE_IDS,
  HAKIMI_THEME_PRESET_IDS,
  HAKIMI_VEIL_MODES,
  COMMUNITY_THEME_IDS,
  COMMUNITY_EDGERUNNERS_VARIANTS,
  COMMUNITY_PULSE_CAP_MODES,
  BUILTIN_WALLPAPER_IDS,
  sanitizeHex,
};
