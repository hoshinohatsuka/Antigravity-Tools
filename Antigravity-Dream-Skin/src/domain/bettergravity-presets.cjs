/**
 * @file BetterGravity Catppuccin 56-Preset (4 Flavors x 14 Accents) & Willow OKLCh 9-Color Palettes.
 * Exact hex values matched to Catppuccin official flavors & Willow measured workspace tokens.
 */

const CATPPUCCIN_FLAVORS = {
  mocha: {
    id: "mocha",
    name: "Mocha",
    label: "Mocha (深邃)",
    isLight: false,
    colors: {
      base: "#1e1e2e", mantle: "#181825", crust: "#11111b",
      surface0: "#313244", surface1: "#45475a", surface2: "#585b70",
      overlay0: "#6c7086", overlay1: "#7f849c", overlay2: "#9399b2",
      subtext0: "#a6adc8", subtext1: "#bac2de", text: "#cdd6f4",
      rosewater: "#f5e0dc", flamingo: "#f2cdcd", pink: "#f5c2e7",
      mauve: "#cba6f7", red: "#f38ba8", maroon: "#eba0ac",
      peach: "#fab387", yellow: "#f9e2af", green: "#a6e3a1",
      teal: "#94e2d5", sky: "#89dceb", sapphire: "#74c7ec",
      blue: "#89b4fa", lavender: "#b4befe",
    },
  },
  macchiato: {
    id: "macchiato",
    name: "Macchiato",
    label: "Macchiato (柔和)",
    isLight: false,
    colors: {
      base: "#24273a", mantle: "#1e2030", crust: "#181926",
      surface0: "#363a4f", surface1: "#494d64", surface2: "#5b6078",
      overlay0: "#6e738d", overlay1: "#8087a2", overlay2: "#939ab7",
      subtext0: "#a5adcb", subtext1: "#b8c0e0", text: "#cad3f5",
      rosewater: "#f4dbd6", flamingo: "#f0c6c6", pink: "#f5bde6",
      mauve: "#c6a0f6", red: "#ed8796", maroon: "#ee99a0",
      peach: "#f5a97f", yellow: "#eed49f", green: "#a6da95",
      teal: "#8bd5ca", sky: "#91d7e3", sapphire: "#7dc4e4",
      blue: "#8aadf4", lavender: "#b7bdf8",
    },
  },
  frappe: {
    id: "frappe",
    name: "Frappé",
    label: "Frappé (暮蓝)",
    isLight: false,
    colors: {
      base: "#303446", mantle: "#292c3c", crust: "#232634",
      surface0: "#414559", surface1: "#51576d", surface2: "#626880",
      overlay0: "#737994", overlay1: "#838ba7", overlay2: "#949cbb",
      subtext0: "#a5adce", subtext1: "#b5bfe2", text: "#c6d0f5",
      rosewater: "#f2d5cf", flamingo: "#eebebe", pink: "#f4b8e4",
      mauve: "#ca9ee6", red: "#e78284", maroon: "#ea999c",
      peach: "#ef9f76", yellow: "#e5c890", green: "#a6d189",
      teal: "#81c8be", sky: "#99d1db", sapphire: "#85c1dc",
      blue: "#8caaee", lavender: "#babbf1",
    },
  },
  latte: {
    id: "latte",
    name: "Latte",
    label: "Latte (浅色)",
    isLight: true,
    colors: {
      base: "#eff1f5", mantle: "#e6e9ef", crust: "#dce0e8",
      surface0: "#ccd0da", surface1: "#bcc0cc", surface2: "#acb0be",
      overlay0: "#9ca0b0", overlay1: "#8c8fa1", overlay2: "#7c7f93",
      subtext0: "#6c6f85", subtext1: "#5c5f77", text: "#4c4f69",
      rosewater: "#dc8a78", flamingo: "#dd7878", pink: "#ea76cb",
      mauve: "#8839ef", red: "#d20f39", maroon: "#e64553",
      peach: "#fe640b", yellow: "#df8e1d", green: "#40a02b",
      teal: "#179299", sky: "#04a5e5", sapphire: "#209fb5",
      blue: "#1e66f5", lavender: "#7287fd",
    },
  },
};

const CATPPUCCIN_ACCENTS = [
  { id: "rosewater", label: "Rosewater 玫瑰露" },
  { id: "flamingo", label: "Flamingo 火烈鸟" },
  { id: "pink", label: "Pink 樱花粉" },
  { id: "mauve", label: "Mauve 淡紫罗兰" },
  { id: "red", label: "Red 绯红" },
  { id: "maroon", label: "Maroon 绛红" },
  { id: "peach", label: "Peach 蜜桃橙" },
  { id: "yellow", label: "Yellow 奶油黄" },
  { id: "green", label: "Green 森林绿" },
  { id: "teal", label: "Teal 水鸭青" },
  { id: "sky", label: "Sky 天空蓝" },
  { id: "sapphire", label: "Sapphire 蓝宝石" },
  { id: "blue", label: "Blue 星海蓝" },
  { id: "lavender", label: "Lavender 薰衣草" },
];

const CATPPUCCIN_FLAVOR_IDS = Object.keys(CATPPUCCIN_FLAVORS);
const CATPPUCCIN_ACCENT_IDS = CATPPUCCIN_ACCENTS.map((a) => a.id);

const WILLOW_WORKSPACE_COLORS = {
  green: {
    id: "green",
    label: "Willow 翠绿",
    swatch: "#4a7c59",
    homeGlowAccent: "rgb(6, 78, 59)",
    sendBg: "#127352",
    sendHover: "#0d5c41",
    selectionTint: "rgba(156, 228, 179, 0.35)",
  },
  blue: {
    id: "blue",
    label: "Willow 蔚蓝",
    swatch: "#3b82f6",
    homeGlowAccent: "rgb(20, 32, 79)",
    sendBg: "#1b3f95",
    sendHover: "#153277",
    selectionTint: "rgba(168, 199, 250, 0.35)",
  },
  pink: {
    id: "pink",
    label: "Willow 玫粉",
    swatch: "#ec4899",
    homeGlowAccent: "rgb(76, 9, 35)",
    sendBg: "#8c064b",
    sendHover: "#70053c",
    selectionTint: "rgba(250, 178, 205, 0.35)",
  },
  yellow: {
    id: "yellow",
    label: "Willow 暖黄",
    swatch: "#eab308",
    homeGlowAccent: "rgb(66, 54, 0)",
    sendBg: "#7c6100",
    sendHover: "#634e00",
    selectionTint: "rgba(253, 221, 65, 0.35)",
  },
  orange: {
    id: "orange",
    label: "Willow 琥珀橙",
    swatch: "#f97316",
    homeGlowAccent: "rgb(72, 34, 0)",
    sendBg: "#863e00",
    sendHover: "#6b3200",
    selectionTint: "rgba(255, 202, 138, 0.35)",
  },
  purple: {
    id: "purple",
    label: "Willow 魅紫",
    swatch: "#8b5cf6",
    homeGlowAccent: "rgb(45, 17, 75)",
    sendBg: "#512192",
    sendHover: "#450e83",
    selectionTint: "rgba(188, 149, 250, 0.35)",
  },
  lilac: {
    id: "lilac",
    label: "Willow 丁香紫",
    swatch: "#c084fc",
    homeGlowAccent: "rgb(62, 32, 76)",
    sendBg: "#6f3c92",
    sendHover: "#5f2c81",
    selectionTint: "rgba(215, 175, 252, 0.35)",
  },
  coral: {
    id: "coral",
    label: "Willow 珊瑚红",
    swatch: "#f43f5e",
    homeGlowAccent: "rgb(78, 7, 10)",
    sendBg: "#900021",
    sendHover: "#78001a",
    selectionTint: "rgba(255, 140, 160, 0.35)",
  },
  teal: {
    id: "teal",
    label: "Willow 青碧",
    swatch: "#14b8a6",
    homeGlowAccent: "rgb(0, 53, 52)",
    sendBg: "#00625c",
    sendHover: "#00514c",
    selectionTint: "rgba(130, 230, 220, 0.35)",
  },
};

const WILLOW_COLOR_IDS = Object.keys(WILLOW_WORKSPACE_COLORS);

function resolveCatppuccinPreset(flavorId = "mocha", accentId = "peach") {
  const flavor = CATPPUCCIN_FLAVORS[flavorId] || CATPPUCCIN_FLAVORS.mocha;
  const validAccent = CATPPUCCIN_ACCENT_IDS.includes(accentId) ? accentId : "peach";
  const c = flavor.colors;
  const accentHex = c[validAccent] || c.peach;
  return {
    flavorId: flavor.id,
    accentId: validAccent,
    isLight: flavor.isLight,
    accentHex,
    colors: c,
  };
}

function buildCatppuccinAccentCss(flavorId = "mocha", accentId = "peach") {
  const preset = resolveCatppuccinPreset(flavorId, accentId);
  const c = preset.colors;
  const accentHex = preset.accentHex;
  const glow = `${accentHex}38`;
  const primaryFg = preset.isLight ? c.base : c.crust;
  const accentLines = CATPPUCCIN_ACCENTS.map((a) => `--ctp-${a.id}: ${c[a.id]};`).join(" ");
  return [
    `:root, :root:root {`,
    `  --ctp-base: ${c.base}; --ctp-mantle: ${c.mantle}; --ctp-crust: ${c.crust};`,
    `  --ctp-surface0: ${c.surface0}; --ctp-surface1: ${c.surface1}; --ctp-surface2: ${c.surface2};`,
    `  --ctp-overlay0: ${c.overlay0}; --ctp-subtext0: ${c.subtext0}; --ctp-text: ${c.text};`,
    `  ${accentLines}`,
    `  --catppuccin-accent: ${accentHex}; --catppuccin-button-accent: ${accentHex}; --catppuccin-accent-glow: ${glow};`,
    `  --bettergravity-accent: ${accentHex} !important; --bettergravity-accent-soft: ${glow} !important;`,
    `  --primary: ${accentHex} !important; --primary-foreground: ${primaryFg} !important;`,
    `  --ring: ${accentHex} !important; --focus-ring-color: ${accentHex} !important;`,
    `  --agy-ui-accent: ${accentHex}; --agy-ui-accent-soft: ${glow};`,
    `  --gemini-send-bg: ${accentHex}; --gemini-send-bg-hover: ${accentHex};`,
    `  --gemini-inline-code-text: ${accentHex}; --gemini-home-glow-accent: ${glow};`,
    `}`,
  ].join("\n");
}

function resolveWillowColorPreset(colorId = "blue") {
  return WILLOW_WORKSPACE_COLORS[colorId] || WILLOW_WORKSPACE_COLORS.blue;
}

function buildWillowColorCss(colorId = "blue") {
  const w = resolveWillowColorPreset(colorId);
  return [
    `html.agy-willow-color-on {`,
    `  --agy-willow-accent: ${w.swatch};`,
    `  --agy-willow-glow: ${w.homeGlowAccent};`,
    `  --agy-willow-send: ${w.sendBg};`,
    `  --agy-willow-send-hover: ${w.sendHover};`,
    `  --agy-willow-selection: ${w.selectionTint};`,
    `  --gemini-home-glow-accent: ${w.homeGlowAccent};`,
    `}`,
    `html.agy-willow-color-on :is(.surface-composer,[data-testid="agent-input-box"]) button[type="submit"]:not(:disabled),`,
    `html.agy-willow-color-on [data-testid*="send" i]:not(:disabled) {`,
    `  background-color: var(--agy-willow-send, ${w.sendBg}) !important;`,
    `  color: #ffffff !important;`,
    `}`,
    `html.agy-willow-color-on :is(.surface-composer,[data-testid="agent-input-box"]) button[type="submit"]:not(:disabled):hover,`,
    `html.agy-willow-color-on [data-testid*="send" i]:not(:disabled):hover {`,
    `  background-color: var(--agy-willow-send-hover, ${w.sendHover}) !important;`,
    `}`,
    `html.agy-willow-color-on ::selection { background: ${w.selectionTint} !important; }`,
  ].join("\n");
}

function buildCompiledBetterGravityPresetsCss(settings = {}) {
  const parts = [];
  if (settings.catppuccinAccentEnabled) {
    parts.push(buildCatppuccinAccentCss(settings.catppuccinFlavor, settings.catppuccinAccent));
  }
  if (settings.willowColorEnabled) {
    parts.push(buildWillowColorCss(settings.willowWorkspaceColor));
  } else if (settings.willowHomeGlowEnabled) {
    const w = resolveWillowColorPreset(settings.willowWorkspaceColor);
    parts.push(`:root { --agy-willow-glow: ${w.homeGlowAccent}; }`);
  }
  return parts.join("\n\n");
}

module.exports = {
  CATPPUCCIN_FLAVORS,
  CATPPUCCIN_ACCENTS,
  CATPPUCCIN_FLAVOR_IDS,
  CATPPUCCIN_ACCENT_IDS,
  WILLOW_WORKSPACE_COLORS,
  WILLOW_COLOR_IDS,
  resolveCatppuccinPreset,
  buildCatppuccinAccentCss,
  resolveWillowColorPreset,
  buildWillowColorCss,
  buildCompiledBetterGravityPresetsCss,
};
