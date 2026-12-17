/**
 * Declarative Workspace Presets & Snapshot Restore Engine (Epoch 10).
 * Keeps existing creative features 100% intact while providing two flagship
 * presets (`Claude Code Desktop` & `Starlight Dream`) with non-destructive
 * pre-preset snapshot capture and lossless restoration.
 */

const WORKSPACE_PRESET_IDS = Object.freeze([
  'claude-code-desktop',
  'starlight-dream',
  'community-kit-default',
  'hakimi-starlight-default',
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
  'communityThemeFxEnabled',
  'communityDialEnabled',
  'communityMuseEnabled',
  'communityClawdEnabled',
  'communityCodexQuoteEnabled',
  'communityModelPickerEnabled',
  'communityPulseRingEnabled',
  'communityPulseDrawerEnabled',
  'hakimiTextureEnabled',
  'hakimiSpecularEnabled',
  'hakimiVeilEnabled',
  'hakimiMonolithEnabled',
  'hakimiSnowfallEnabled',
  'hakimiRailCatEnabled',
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
      communityThemeId: 'off',
      communityMuseEnabled: false,
      hakimiThemePreset: 'off',
      hakimiRailCatEnabled: false,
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
      hakimi3dPetEnabled: false,
      hakimiLoopPetEnabled: false,
      mischiefCatPetEnabled: false,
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
      communityThemeId: 'off',
      hakimiThemePreset: 'off',
    },
    labsPatch: {
      composerGlowEnabled: true,
    },
    hubPatch: {
      catPetEnabled: true,
      hachimiPetEnabled: true,
    },
  },
  {
    id: 'community-kit-default',
    name: '🌐 社区套件 · Google Prism（社区默认主题）',
    subtitle: 'Google Prism 主题 · 动态 Pulse 环 · 快捷转盘 · 3D 哈基米伴宠',
    track: 'pro',
    autoClean: true,
    cssThemeId: '',
    badge: '社区默认',
    swatches: {
      light: { bg: '#f8fafc', sidebar: '#eef2f6', accent: '#1a73e8', card: '#ffffff', ink: '#1f2328' },
      dark: { bg: '#10141c', sidebar: '#0b0f16', accent: '#8ab4f8', card: '#18202c', ink: '#e8eaed' },
    },
    highlights: [
      '启用重建版 Google Prism 社区主题，并自动让位避开 Dream-Skin 冲突覆盖',
      '同步开启 Pulse 环/抽屉、Codex 引用高亮、模型快选卡与右下角快捷转盘',
      '默认启用 第 4 桌宠「3D 哈基米」伴宠，退出预设时无损还原原配置',
    ],
    skinPatch: {
      enabled: true,
      activeWorkspacePreset: 'community-kit-default',
      activeCssThemes: [],
      wallpaperEnabled: false,
      uiColorCustomEnabled: false,
      communityThemeId: 'google',
      communityThemeFxEnabled: true,
      communityDialEnabled: true,
      communityCodexQuoteEnabled: true,
      communityModelPickerEnabled: true,
      communityPulseRingEnabled: true,
      communityPulseDrawerEnabled: true,
      communityMuseEnabled: false,
      hakimiThemePreset: 'off',
      hakimiRailCatEnabled: false,
      hakimiMonolithEnabled: false,
      hakimiVeilEnabled: false,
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
      hakimi3dPetEnabled: true,
      hakimiLoopPetEnabled: false,
      mischiefCatPetEnabled: false,
    },
  },
  {
    id: 'hakimi-starlight-default',
    name: '🌌 哈基米星海 · Crystal（哈基米默认主题）',
    subtitle: '晶曜蓝粉玻璃 · 1080p 星海视频壁纸 · 滑轨伴宠 & 2D 精灵 59 彩蛋',
    track: 'dream',
    autoClean: true,
    cssThemeId: '',
    badge: '哈基米默认',
    swatches: {
      light: { bg: '#eff4ff', sidebar: '#e4ecfc', accent: '#6d9cff', card: '#f8f5ff', ink: '#17213d' },
      dark: { bg: '#0b1228', sidebar: '#0f1b40', accent: '#8ab8ff', card: '#1e163a', ink: '#eef3ff' },
    },
    highlights: [
      '启用 Crystal 晶曜蓝粉玻璃材质（7 枚物理铭牌纹理 + 14px 模糊 + 18% 暗场）',
      '联动转码 1080p 哈基米星海视频壁纸、28 切面开屏碎镜、侧栏水晶碑与共鸣纱幕',
      '唤醒第 5 桌宠「哈基米 2D 精灵（59 彩蛋）」与输入框滑轨挂件，防重叠自适应',
    ],
    skinPatch: {
      enabled: true,
      activeWorkspacePreset: 'hakimi-starlight-default',
      activeCssThemes: [],
      wallpaperEnabled: true,
      activeWallpaper: 'hakimi-starlight-video',
      uiColorCustomEnabled: false,
      communityThemeId: 'off',
      communityMuseEnabled: false,
      hakimiThemePreset: 'crystal',
      hakimiTextureEnabled: true,
      hakimiSpecularEnabled: true,
      hakimiVeilEnabled: true,
      hakimiVeilMode: 'default',
      hakimiBgDim: 0.18,
      hakimiBgBlur: 14,
      hakimiMonolithEnabled: true,
      hakimiSnowfallEnabled: false,
      hakimiRailCatEnabled: true,
      hiveStartupStyle: 'hakimi-live-coding',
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
      hakimi3dPetEnabled: false,
      hakimiLoopPetEnabled: true,
      mischiefCatPetEnabled: false,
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
  skin.communityThemeId = ['off', 'google', 'nebula', 'kanagawa', 'bauhaus', 'claude', 'edgerunners'].includes(String(rawSkin.communityThemeId || '').trim().toLowerCase())
    ? String(rawSkin.communityThemeId).trim().toLowerCase()
    : 'off';
  skin.communityEdgerunnersVariant = ['daybreak', 'nighttime'].includes(rawSkin.communityEdgerunnersVariant)
    ? rawSkin.communityEdgerunnersVariant
    : 'daybreak';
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
  skin.activeWallpaper = typeof rawSkin.activeWallpaper === 'string' && rawSkin.activeWallpaper.trim()
    ? rawSkin.activeWallpaper.trim().slice(0, 512)
    : 'builtin';
  skin.hiveStartupStyle = ['starlight-sketch', 'quick-flash', 'custom-video', 'hakimi-live-coding'].includes(rawSkin.hiveStartupStyle)
    ? rawSkin.hiveStartupStyle
    : 'starlight-sketch';

  const labs = {};
  for (const k of SNAPSHOT_LABS_BOOL_KEYS) {
    labs[k] = Boolean(rawLabs[k]);
  }

  const hub = {
    catPetEnabled: Boolean(rawHub.catPetEnabled),
    hachimiPetEnabled: Boolean(rawHub.hachimiPetEnabled),
    physicsPetEnabled: Boolean(rawHub.physicsPetEnabled),
    hakimi3dPetEnabled: Boolean(rawHub.hakimi3dPetEnabled),
    hakimiLoopPetEnabled: Boolean(rawHub.hakimiLoopPetEnabled),
    mischiefCatPetEnabled: Boolean(rawHub.mischiefCatPetEnabled),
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
        hakimi3dPetEnabled: existingSnapshot.hub.hakimi3dPetEnabled,
        hakimiLoopPetEnabled: existingSnapshot.hub.hakimiLoopPetEnabled,
        mischiefCatPetEnabled: existingSnapshot.hub.mischiefCatPetEnabled,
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
      hakimi3dPetEnabled: existingSnapshot.hub.hakimi3dPetEnabled,
      hakimiLoopPetEnabled: existingSnapshot.hub.hakimiLoopPetEnabled,
      mischiefCatPetEnabled: existingSnapshot.hub.mischiefCatPetEnabled,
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
