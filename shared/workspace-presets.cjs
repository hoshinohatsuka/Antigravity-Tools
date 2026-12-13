/**
 * Declarative Workspace Presets & Snapshot Restore Engine (Epoch 10).
 * Keeps existing creative features 100% intact while providing two flagship
 * presets (`Claude Code Desktop` & `Starlight Dream`) with non-destructive
 * pre-preset snapshot capture and lossless restoration.
 */

const WORKSPACE_PRESET_IDS = Object.freeze([
  'claude-code-desktop',
  'starlight-dream',
]);

const SNAPSHOT_SKIN_BOOL_KEYS = Object.freeze([
  'enabled',
  'wallpaperEnabled',
  'uiColorCustomEnabled',
  'greetingsEnabled',
  'welcomeCardsEnabled',
  'willowMaxWidthEnabled',
  'willowSlimScrollbar',
  'willowShortModelPillEnabled',
  'willowHomeGlowEnabled',
  'catppuccinAccentEnabled',
  'willowColorEnabled',
  'hiveHomeEmblemEnabled',
  'hiveNightLampEnabled',
  'hiveMemeEnabled',
  'horizonOrbEnabled',
  'forkChatEnabled',
  'enhancedCompactEnabled',
  'proStatuslineEnabled',
  'commandPaletteEnabled',
  'gitCheckpointAutoEnabled',
  'periodicTableModelPickerEnabled',
]);

const SNAPSHOT_LABS_BOOL_KEYS = Object.freeze([
  'composerGlowEnabled',
  'shaderEnabled',
  'pixelRtsEnabled',
  'petParkourEnabled',
  'codeGalaxyEnabled',
]);

const WORKSPACE_PRESETS = Object.freeze([
  {
    id: 'claude-code-desktop',
    name: 'Claude Code Desktop',
    subtitle: '纯白/中性暗色 · 740px 居中 · [💬|</>] 顶栏 · 冰蓝提问泡 · 两段式 ↵ 输入框',
    track: 'pro',
    autoClean: true,
    cssThemeId: 'builtin:claude-code-desktop',
    badge: '主推工程预设',
    swatches: {
      light: { bg: '#ffffff', sidebar: '#f7f7f7', accent: '#2563eb', card: '#e8f1fd', ink: '#1f2328' },
      dark: { bg: '#18181a', sidebar: '#131315', accent: '#3b82f6', card: '#1b2e4b', ink: '#ececef' },
    },
    highlights: [
      '浅灰 #F7F7F7 侧栏 + 顶部 ◫/←/→ 与 [💬 | </>] 分段模式切换',
      '左对齐冰蓝提问气泡 (#E8F1FD) + 纯白无框助手正文 + Edited +N/-N 紧凑行',
      '上下两段式极简输入框（回车 ↵ 提交 + 底部 Auto / 模型 / 环形上下文指示器）',
    ],
    skinPatch: {
      enabled: true,
      activeWorkspacePreset: 'claude-code-desktop',
      activeCssThemes: ['builtin:claude-code-desktop'],
      wallpaperEnabled: false,
      uiColorCustomEnabled: false,
      wallpaperAtmosphere: 'off',
      greetingsEnabled: false,
      welcomeCardsEnabled: false,
      willowMaxWidthEnabled: true,
      willowMaxWidthPx: 740,
      willowSlimScrollbar: true,
      willowShortModelPillEnabled: true,
      willowHomeGlowEnabled: false,
      catppuccinAccentEnabled: false,
      willowColorEnabled: false,
      hiveHomeEmblemEnabled: false,
      hiveNightLampEnabled: false,
      hiveMemeEnabled: false,
      horizonOrbEnabled: false,
      forkChatEnabled: true,
      enhancedCompactEnabled: false,
      proStatuslineEnabled: false,
      commandPaletteEnabled: true,
    },
    labsPatch: {
      composerGlowEnabled: false,
      shaderEnabled: false,
      pixelRtsEnabled: false,
      petParkourEnabled: false,
      codeGalaxyEnabled: false,
    },
    hubPatch: {
      catPetEnabled: false,
      hachimiPetEnabled: false,
      physicsPetEnabled: false,
    },
  },
  {
    id: 'starlight-dream',
    name: '星梦二次元 (Starlight Dream)',
    subtitle: '动态壁纸 · 谷歌四色流光 · 星语猫娘 & 哈基米双宠全开创意模式',
    track: 'dream',
    autoClean: false,
    cssThemeId: '',
    badge: '创意沉浸',
    swatches: {
      light: { bg: '#f4f0ff', sidebar: '#ebe4fc', accent: '#7c3aed', card: '#ffffff', ink: '#241a38' },
      dark: { bg: '#161224', sidebar: '#110d1b', accent: '#a78bfa', card: '#211c36', ink: '#ede9fe' },
    },
    highlights: [
      '优先从切换前快照无损恢复你的壁纸、流光、CSS 与桌宠开关',
      '首次体验时默认开启工作区流式壁纸、Google 彩光与双桌宠',
      '支持在左侧随时切回任意专业工程预设',
    ],
    skinPatch: {
      enabled: true,
      activeWorkspacePreset: 'starlight-dream',
      activeCssThemes: [],
      wallpaperEnabled: true,
      uiColorCustomEnabled: true,
      catppuccinAccentEnabled: false,
      willowColorEnabled: false,
      proStatuslineEnabled: false,
    },
    labsPatch: {
      composerGlowEnabled: true,
    },
    hubPatch: {
      catPetEnabled: true,
      hachimiPetEnabled: true,
    },
  },
]);

const PRESET_MAP = new Map(WORKSPACE_PRESETS.map((p) => [p.id, p]));

function isValidWorkspacePresetId(id) {
  return typeof id === 'string' && PRESET_MAP.has(id.trim());
}

function getWorkspacePreset(id) {
  if (typeof id !== 'string') return null;
  return PRESET_MAP.get(id.trim()) || null;
}

function listWorkspacePresets() {
  return WORKSPACE_PRESETS.map((p) => ({
    ...p,
    swatches: {
      light: { ...p.swatches.light },
      dark: { ...p.swatches.dark },
    },
    highlights: [...p.highlights],
  }));
}

function sanitizeThemeIdList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const t = item.trim();
    if (!/^(builtin|user):[^/\\]+$/.test(t) || t.includes('..') || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= 32) break;
  }
  return out;
}

function sanitizePrePresetSnapshot(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rawSkin = raw.skin && typeof raw.skin === 'object' ? raw.skin : {};
  const rawLabs = raw.labs && typeof raw.labs === 'object' ? raw.labs : {};
  const rawHub = raw.hub && typeof raw.hub === 'object' ? raw.hub : {};

  const skin = {};
  for (const k of SNAPSHOT_SKIN_BOOL_KEYS) {
    skin[k] = Boolean(rawSkin[k]);
  }
  skin.wallpaperAtmosphere = ['off', 'stardust', 'petals', 'fireflies', 'grid'].includes(rawSkin.wallpaperAtmosphere)
    ? rawSkin.wallpaperAtmosphere
    : 'off';
  skin.willowMaxWidthPx = Number.isFinite(Number(rawSkin.willowMaxWidthPx))
    ? Math.max(640, Math.min(1800, Math.round(Number(rawSkin.willowMaxWidthPx))))
    : 920;
  skin.activeCssThemes = sanitizeThemeIdList(rawSkin.activeCssThemes);
  skin.catppuccinFlavor = ['mocha', 'macchiato', 'frappe', 'latte'].includes(rawSkin.catppuccinFlavor)
    ? rawSkin.catppuccinFlavor
    : 'mocha';
  skin.catppuccinAccent = typeof rawSkin.catppuccinAccent === 'string' && /^[a-z]+$/.test(rawSkin.catppuccinAccent)
    ? rawSkin.catppuccinAccent
    : 'peach';

  const labs = {};
  for (const k of SNAPSHOT_LABS_BOOL_KEYS) {
    labs[k] = Boolean(rawLabs[k]);
  }

  const hub = {
    catPetEnabled: Boolean(rawHub.catPetEnabled),
    hachimiPetEnabled: Boolean(rawHub.hachimiPetEnabled),
    physicsPetEnabled: Boolean(rawHub.physicsPetEnabled),
    hubProfileMode: rawHub.hubProfileMode === 'pro' ? 'pro' : 'dream',
  };

  let capturedAt = null;
  if (typeof raw.capturedAt === 'string' && raw.capturedAt.trim()) {
    const t = Date.parse(raw.capturedAt);
    if (Number.isFinite(t)) capturedAt = new Date(t).toISOString();
  }

  return { capturedAt, skin, labs, hub };
}

function capturePrePresetSnapshot(skin = {}, labs = {}, hub = {}) {
  return sanitizePrePresetSnapshot({
    capturedAt: new Date().toISOString(),
    skin,
    labs,
    hub,
  });
}

function isAutoCleanPresetId(id) {
  const p = getWorkspacePreset(id);
  return Boolean(p && p.autoClean);
}

function computePresetApplication(presetId, { currentSkin = {}, currentLabs = {}, currentHub = {} } = {}) {
  const preset = getWorkspacePreset(presetId);
  if (!preset) {
    return { ok: false, error: `未知的界面预设: ${String(presetId || '')}` };
  }

  const existingSnapshot = sanitizePrePresetSnapshot(currentHub.prePresetSnapshot);
  const currentlyAutoClean = isAutoCleanPresetId(currentSkin.activeWorkspacePreset || currentHub.activeWorkspacePreset);

  let nextSnapshot = existingSnapshot;
  if (preset.autoClean) {
    // Only capture when transitioning from non-cleaned state (or if no snapshot exists yet)
    if (!currentlyAutoClean || !nextSnapshot) {
      nextSnapshot = capturePrePresetSnapshot(currentSkin, currentLabs, currentHub);
    }
    const existingCss = sanitizeThemeIdList(currentSkin.activeCssThemes);
    const nonPresetCss = existingCss.filter((id) => !id.startsWith('builtin:claude-code-desktop'));
    // Note: intentionally reset to the preset's exact CSS theme so styles never fight each other.
    void nonPresetCss;
    return {
      ok: true,
      preset,
      restoredFromSnapshot: false,
      skinPatch: { ...preset.skinPatch, activeCssThemes: [...preset.skinPatch.activeCssThemes] },
      labsPatch: { ...preset.labsPatch },
      hubPatch: {
        ...preset.hubPatch,
        activeWorkspacePreset: preset.id,
        prePresetSnapshot: nextSnapshot,
        skinEnabled: true,
      },
      nextSnapshot,
    };
  }

  // Applying creative preset (`starlight-dream`) restores prior snapshot if present
  if (existingSnapshot) {
    return {
      ok: true,
      preset,
      restoredFromSnapshot: true,
      skinPatch: {
        ...existingSnapshot.skin,
        enabled: true,
        activeWorkspacePreset: 'starlight-dream',
      },
      labsPatch: { ...existingSnapshot.labs },
      hubPatch: {
        catPetEnabled: existingSnapshot.hub.catPetEnabled,
        hachimiPetEnabled: existingSnapshot.hub.hachimiPetEnabled,
        physicsPetEnabled: existingSnapshot.hub.physicsPetEnabled,
        activeWorkspacePreset: 'starlight-dream',
        prePresetSnapshot: null,
        skinEnabled: true,
      },
      nextSnapshot: null,
    };
  }

  return {
    ok: true,
    preset,
    restoredFromSnapshot: false,
    skinPatch: { ...preset.skinPatch, activeCssThemes: [...preset.skinPatch.activeCssThemes] },
    labsPatch: { ...preset.labsPatch },
    hubPatch: {
      ...preset.hubPatch,
      activeWorkspacePreset: preset.id,
      prePresetSnapshot: null,
      skinEnabled: true,
    },
    nextSnapshot: null,
  };
}

function computePresetRestore({ currentSkin = {}, currentLabs = {}, currentHub = {} } = {}) {
  const existingSnapshot = sanitizePrePresetSnapshot(currentHub.prePresetSnapshot);
  if (!existingSnapshot) {
    return {
      ok: true,
      restored: false,
      skinPatch: {
        activeWorkspacePreset: '',
        activeCssThemes: [],
      },
      labsPatch: {},
      hubPatch: {
        activeWorkspacePreset: '',
        prePresetSnapshot: null,
      },
    };
  }

  return {
    ok: true,
    restored: true,
    skinPatch: {
      ...existingSnapshot.skin,
      activeWorkspacePreset: '',
    },
    labsPatch: { ...existingSnapshot.labs },
    hubPatch: {
      catPetEnabled: existingSnapshot.hub.catPetEnabled,
      hachimiPetEnabled: existingSnapshot.hub.hachimiPetEnabled,
      physicsPetEnabled: existingSnapshot.hub.physicsPetEnabled,
      skinEnabled: Boolean(existingSnapshot.skin.enabled),
      activeWorkspacePreset: '',
      prePresetSnapshot: null,
    },
  };
}

module.exports = {
  WORKSPACE_PRESET_IDS,
  WORKSPACE_PRESETS,
  isValidWorkspacePresetId,
  getWorkspacePreset,
  listWorkspacePresets,
  sanitizePrePresetSnapshot,
  capturePrePresetSnapshot,
  computePresetApplication,
  computePresetRestore,
};
