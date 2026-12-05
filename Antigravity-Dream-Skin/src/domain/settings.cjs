const os = require("node:os");
const path = require("node:path");
const { readJson, writeJson, finite, bool } = require("../../../shared/storage.cjs");
const { FONT_PRESET_IDS, sanitizeFontName } = require("./font-catalog.cjs");

const TRANSLATION_LANG_IDS = ["off", "zh-CN", "zh-TW", "ja", "ko"];

const UI_PRESETS = {
  "dream-violet": {
    label: "星梦蓝紫（默认）",
    swatch: "#b99bea",
    dark: {
      sidebarBg: "#211e2d",
      sidebarAlpha: 96,
      workspaceBg: "#1c1926",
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
    swatch: "#38bdf8",
    dark: {
      sidebarBg: "#0f1c26",
      sidebarAlpha: 95,
      workspaceBg: "#0b141c",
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
    swatch: "#f472b6",
    dark: {
      sidebarBg: "#291c25",
      sidebarAlpha: 95,
      workspaceBg: "#21161e",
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
    swatch: "#34d399",
    dark: {
      sidebarBg: "#12241f",
      sidebarAlpha: 95,
      workspaceBg: "#0e1c18",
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
    swatch: "#9f6172",
    dark: {
      sidebarBg: "#24191d",
      sidebarAlpha: 95,
      workspaceBg: "#1c1417",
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
    swatch: "#f0a050",
    dark: {
      sidebarBg: "#261d14",
      sidebarAlpha: 95,
      workspaceBg: "#1d160f",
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
    swatch: "#87ceeb",
    dark: {
      sidebarBg: "#142029",
      sidebarAlpha: 95,
      workspaceBg: "#0f1820",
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
    swatch: "#ffcba4",
    dark: {
      sidebarBg: "#281e19",
      sidebarAlpha: 95,
      workspaceBg: "#1f1713",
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
    swatch: "#c3b091",
    dark: {
      sidebarBg: "#23201a",
      sidebarAlpha: 95,
      workspaceBg: "#1b1813",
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
    swatch: "#c68e17",
    dark: {
      sidebarBg: "#251e12",
      sidebarAlpha: 95,
      workspaceBg: "#1c160d",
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
    swatch: "#4e312d",
    dark: {
      sidebarBg: "#241816",
      sidebarAlpha: 95,
      workspaceBg: "#1b1210",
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
    swatch: "#7cfc00",
    dark: {
      sidebarBg: "#162412",
      sidebarAlpha: 95,
      workspaceBg: "#101b0d",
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
    swatch: "#7fffd4",
    dark: {
      sidebarBg: "#122420",
      sidebarAlpha: 95,
      workspaceBg: "#0d1c19",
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
    swatch: "#a0d8ef",
    dark: {
      sidebarBg: "#152128",
      sidebarAlpha: 95,
      workspaceBg: "#10191f",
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
    swatch: "#b57edc",
    dark: {
      sidebarBg: "#211929",
      sidebarAlpha: 95,
      workspaceBg: "#191320",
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
    swatch: "#f9c6d8",
    dark: {
      sidebarBg: "#2a2127",
      sidebarAlpha: 95,
      workspaceBg: "#211a1f",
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
    swatch: "#98e6cc",
    dark: {
      sidebarBg: "#162421",
      sidebarAlpha: 95,
      workspaceBg: "#101c19",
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
      composerBg: "#ffffff",
      composerAlpha: 82,
      readingBg: "#f9fefc",
      readingAlpha: 84,
      accentColor: "#3cb892",
      textColorEnabled: false,
      textColor: "#18362e",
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
  uiColorCustomEnabled: false,
  uiPreset: "dream-violet",
  uiPalettes: cloneDefaultPalettes(),
  greetingsEnabled: false,
  greetingsOrder: "random",
  greetingsList: [...DEFAULT_GREETINGS],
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
  willowMaxWidthEnabled: false,
  willowMaxWidthPx: 920,
  willowTopAccentLine: false,
  willowSlimScrollbar: false,
  timelineRailEnabled: false,
  composerQuickBtnEnabled: false,
  protectEditor: true,
  protectTerminal: true,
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
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= 32) break;
  }
  return out;
}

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
      const norm = path.resolve(rawActive);
      const hit = customWallpapers.find((item) =>
        process.platform === "win32" ? item.toLowerCase() === norm.toLowerCase() : item === norm
      );
      if (hit) activeWallpaper = hit;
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
      uiColorCustomEnabled: bool(v.uiColorCustomEnabled, false),
      uiPreset,
      uiPalettes: {
        dark: sanitizePalette(rawPalettes.dark, baseDark),
        light: sanitizePalette(rawPalettes.light, baseLight),
      },
      greetingsEnabled: bool(v.greetingsEnabled, false),
      greetingsOrder: v.greetingsOrder === "sequential" ? "sequential" : "random",
      greetingsList: sanitizeGreetings(v.greetingsList),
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
      willowMaxWidthEnabled: bool(v.willowMaxWidthEnabled, false),
      willowMaxWidthPx: Math.round(finite(v.willowMaxWidthPx, 920, 640, 1800)),
      willowTopAccentLine: bool(v.willowTopAccentLine, false),
      willowSlimScrollbar: bool(v.willowSlimScrollbar, false),
      timelineRailEnabled: bool(v.timelineRailEnabled, false),
      composerQuickBtnEnabled: bool(v.composerQuickBtnEnabled, false),
      protectEditor: true,
      protectTerminal: true,
    };
  }

  update(v) {
    this.data = this.sanitize({ ...this.data, ...v });
    writeJson(this.filePath, this.data);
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
  sanitizeHex,
};
