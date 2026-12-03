const os = require("node:os");
const path = require("node:path");
const { readJson, writeJson, finite, bool } = require("../../../shared/storage.cjs");

const UI_PRESETS = {
  "dream-violet": {
    label: "星梦蓝紫（默认）",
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
    sidebarAlpha: Math.round(finite(src.sidebarAlpha, defaults.sidebarAlpha, 10, 100)),
    workspaceBg: sanitizeHex(src.workspaceBg, defaults.workspaceBg),
    composerBg: sanitizeHex(src.composerBg, defaults.composerBg),
    composerAlpha: Math.round(finite(src.composerAlpha, defaults.composerAlpha, 10, 100)),
    readingBg: sanitizeHex(src.readingBg, defaults.readingBg),
    readingAlpha: Math.round(finite(src.readingAlpha, defaults.readingAlpha, 10, 100)),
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
    const baseDark = UI_PRESETS["dream-violet"].dark;
    const baseLight = UI_PRESETS["dream-violet"].light;
    const rawPalettes = v.uiPalettes && typeof v.uiPalettes === "object" ? v.uiPalettes : {};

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
      uiPalettes: {
        dark: { ...this.data.uiPalettes.dark },
        light: { ...this.data.uiPalettes.light },
      },
    };
  }
}

module.exports = { DreamSkinSettings, DEFAULT_SETTINGS, UI_PRESETS, DEFAULT_GREETINGS, sanitizeHex };
