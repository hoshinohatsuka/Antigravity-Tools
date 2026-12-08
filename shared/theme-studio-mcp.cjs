#!/usr/bin/env node
/**
 * @file G-012 Antigravity-tools Theme Studio MCP Server (zero external dependencies, CommonJS Stdio JSON-RPC 2.0).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/mcp/theme-studio-server.mjs:1-1634) under the MIT License (Copyright (c) 2026 AEmbers).
 * Supports all 11 tools, ~/.antigravity-tools persistence, AGY1:/GHIVE1:/GWIDGET1:/AGYW1: codes,
 * strict CSS/browser-hole/zero-relational-selector sanitization, and live loopback SSE reload.
 */

const { execFile } = require('node:child_process');
const fs = require('node:fs');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = fs;
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');

const {
  DreamSkinSettings,
  DEFAULT_SETTINGS,
  UI_PRESETS,
} = require('../Antigravity-Dream-Skin/src/domain/settings.cjs');
const {
  ALLOWED_CONTROL_CSS_PROPS,
  THEME_CONTROL_CATALOG,
  compileControlsToCss,
} = require('../Antigravity-Dream-Skin/src/domain/theme-controls.cjs');
const {
  sanitizeThemePack,
  encodeThemeShareCode,
  decodeThemeShareCode,
  createThemePackManager,
} = require('../Antigravity-Dream-Skin/src/domain/css-theme-store.cjs');
const {
  WIDGET_SLOT_CATALOG,
  ALLOWED_WIDGET_SLOTS,
  DEFAULT_WIDGET_SLOTS,
  NATIVE_WIDGET_SLOTS,
  OFFICIAL_BUILTIN_WIDGET_IDS,
  normalizeTelemetryDeckPackId,
  sanitizeWidgetSlots,
  sanitizeWidgetPack,
  encodeWidgetShareCode,
  decodeWidgetShareCode,
  createWidgetPackManager,
} = require('../Antigravity-Dream-Skin/src/domain/widget-store.cjs');

const execFileAsync = promisify(execFile);
const BRAND_REPO = 'hoshinohatsuka/Antigravity-Tools';
const BRAND_REPO_URL = `https://github.com/${BRAND_REPO}`;
const ALLOWED_SCHEMES = new Set(['light', 'dark', 'auto']);

function resolveStudioVersion() {
  try {
    const pkgPath = path.resolve(__dirname, '..', 'package.json');
    const raw = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (raw && typeof raw.version === 'string' && raw.version.trim()) {
      return raw.version.trim();
    }
  } catch {}
  return '0.7.3';
}

const STUDIO_VERSION = resolveStudioVersion();

function resolveToolsPaths(options = {}) {
  const dataDir = path.resolve(
    options.dataDir ||
      process.env.ANTIGRAVITY_TOOLS_DATA_DIR ||
      path.join(os.homedir(), '.antigravity-tools'),
  );
  return {
    dataDir,
    skinSettingsPath: path.resolve(options.skinSettingsPath || path.join(dataDir, 'skin', 'settings.json')),
    themePacksDir: path.resolve(options.themePacksDir || path.join(dataDir, 'installed-themes')),
    widgetsDir: path.resolve(options.widgetsDir || path.join(dataDir, 'installed-widgets')),
    endpointPath: path.resolve(
      options.endpointPath ||
        process.env.AGY_TOOLS_RUNTIME_ENDPOINT ||
        path.join(dataDir, 'runtime', 'runtime-endpoint.json'),
    ),
  };
}

const THEME_STUDIO_TOOLS = [
  {
    name: 'theme_studio_get_spec',
    description: '获取 Antigravity-tools 主题与控件商店完整规范：14 个 CSS 视觉控件槽位、17 大控件商店交互槽位、22 项 CSS 属性白名单、基底预设枚举、安全红线及实时热预览连接状态。',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'theme_studio_inspect_current',
    description: '读取当前生效的 Antigravity-tools 皮肤配置、当前主题包详细参数（accent/aurora/tokens/controls/customCss）、17 大控件商店激活映射，以及本地已安装主题列表。',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'theme_studio_patch_theme',
    description: '创建或增量更新全控件主题包并实时热预览到 Antigravity 主窗口。支持 14 个 UI 视觉控件增量修改（传 null 移除）及可选同步调整 widgetSlots，自动消毒并落盘。',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '主题包英文 ID（2~48位小写字母/数字/连字符；留空优先复用当前自定义皮肤或按 name 自动生成）' },
        name: { type: 'string', description: '皮肤名称' },
        authorName: { type: 'string', description: '作者署名' },
        description: { type: 'string', description: '主题简介' },
        scheme: { type: 'string', enum: ['light', 'dark', 'auto'] },
        basePreset: { type: 'string' },
        themeIntensity: { type: 'string', enum: ['optical-neko', 'vivid', 'minimal'] },
        accent: { type: 'object' },
        aurora: { type: 'array', items: { type: 'string' } },
        tokens: { type: 'object' },
        controls: { type: 'object' },
        mergeControls: { type: 'boolean', default: true },
        customCss: { type: 'string' },
        watermarkText: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        widgetSlots: { type: 'object' },
        strict: { type: 'boolean', default: false },
        activate: { type: 'boolean', default: true },
      },
    },
  },
  {
    name: 'theme_studio_validate_pack',
    description: '对指定的主题包对象、AGY1:/GHIVE1: 皮肤口令或当前已激活主题执行安全消毒校验，拦截危险规则并给出检测报告。',
    inputSchema: {
      type: 'object',
      properties: {
        pack: { type: 'object' },
        shareCode: { type: 'string' },
      },
    },
  },
  {
    name: 'theme_studio_export_share',
    description: '将指定或当前主题打包导出为可分享的「AGY1:...」（或 GHIVE1:）口令与中文安利文案，可选写入本地 JSON 文件。',
    inputSchema: {
      type: 'object',
      properties: {
        packId: { type: 'string' },
        prefix: { type: 'string', enum: ['AGY1:', 'GHIVE1:'] },
        name: { type: 'string' },
        authorName: { type: 'string' },
        description: { type: 'string' },
        saveToFile: { type: 'boolean', default: false },
        outputDir: { type: 'string' },
      },
    },
  },
  {
    name: 'theme_studio_submit_to_wall',
    description: '生成社区主题投稿摘要与预填 GitHub Issue 链接（mode="prepare"）；仅当用户明确确认并传 confirmPublish=true 且 mode="gh_issue" 时才调用 gh CLI 提交。',
    inputSchema: {
      type: 'object',
      properties: {
        packId: { type: 'string' },
        authorName: { type: 'string' },
        highlights: { type: 'string' },
        mode: { type: 'string', enum: ['prepare', 'gh_issue'], default: 'prepare' },
        confirmPublish: { type: 'boolean', default: false },
      },
    },
  },
  {
    name: 'theme_studio_reset_or_switch',
    description: '一键切回官方主题、原生（""/"native"）或已安装的社区皮肤包，立即落盘并触发宿主热更新。',
    inputSchema: {
      type: 'object',
      properties: {
        packId: { type: 'string', default: 'official-gemineko' },
        syncBasePreset: { type: 'boolean', default: true },
      },
    },
  },
  {
    name: 'theme_studio_list_widgets',
    description: '查询 17 大控件商店槽位（含模型选择器、推理仪、全息观测台、开屏、语音等）、可用内置与已安装控件包及当前激活状态。',
    inputSchema: {
      type: 'object',
      properties: {
        slot: { type: 'string' },
        installedOnly: { type: 'boolean', default: false },
      },
    },
  },
  {
    name: 'theme_studio_set_widget_slot',
    description: '切换 17 大控件商店指定槽位为目标控件包 ID 或 "native"（拒绝未验证的幽灵 ID），落盘并实时通知主控台与宿主热生效。',
    inputSchema: {
      type: 'object',
      required: ['slot'],
      properties: {
        slot: { type: 'string' },
        widgetId: { type: 'string' },
      },
    },
  },
  {
    name: 'theme_studio_validate_widget_pack',
    description: '对单控件包 JSON 对象、JSON 字符串或 GWIDGET1:/AGYW1: 口令执行结构化安全消毒校验，拦截不安全 CSS 与 browser-hole 越界规则。',
    inputSchema: {
      type: 'object',
      properties: {
        pack: { type: 'object' },
        shareCode: { type: 'string' },
        input: { type: 'string' },
      },
    },
  },
  {
    name: 'theme_studio_export_widget_share',
    description: '将本地/内置单控件导出为 AGYW1:/GWIDGET1: 分享口令与引导文案（可选导出 .agy-widget.json 文件）。',
    inputSchema: {
      type: 'object',
      properties: {
        widgetId: { type: 'string' },
        slot: { type: 'string' },
        prefix: { type: 'string', enum: ['AGYW1:', 'GWIDGET1:'] },
        name: { type: 'string' },
        authorName: { type: 'string' },
        description: { type: 'string' },
        saveToFile: { type: 'boolean', default: false },
        outputDir: { type: 'string' },
      },
    },
  },
];

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function slugifyThemeId(rawName, fallbackPrefix = 'studio-theme') {
  const ascii = String(rawName || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const suffix = Date.now().toString(36).slice(-4);
  if (ascii.length >= 2 && /^[a-z0-9]/.test(ascii)) {
    return `${ascii}-${suffix}`.slice(0, 48);
  }
  return `${fallbackPrefix}-${suffix}`;
}

function scanDangerousCss(cssText) {
  const text = String(cssText || '');
  const hits = [];
  if (/@import\b/i.test(text)) hits.push('@import');
  if (/javascript\s*:/i.test(text)) hits.push('javascript:');
  if (/expression\s*\(/i.test(text)) hits.push('expression(');
  if (/<\/style/i.test(text)) hits.push('</style>');
  if (/data-has-browser-hole/i.test(text)) hits.push('data-has-browser-hole');
  const hasFn = ':has' + '(';
  if (text.toLowerCase().includes(hasFn)) hits.push(hasFn + ')');
  return hits;
}

function scanPackDangerousContent(rawPack) {
  const hits = new Set();
  if (!rawPack || typeof rawPack !== 'object') return [];
  for (const h of scanDangerousCss(rawPack.customCss)) hits.add(h);
  for (const h of scanDangerousCss(rawPack.darkCss)) hits.add(h);
  for (const h of scanDangerousCss(rawPack.lightCss)) hits.add(h);
  if (isPlainObject(rawPack.tokens)) {
    for (const v of Object.values(rawPack.tokens)) {
      for (const h of scanDangerousCss(v)) hits.add(h);
    }
  }
  if (isPlainObject(rawPack.controls)) {
    for (const props of Object.values(rawPack.controls)) {
      if (isPlainObject(props)) {
        for (const v of Object.values(props)) {
          for (const h of scanDangerousCss(v)) hits.add(h);
        }
      }
    }
  }
  return Array.from(hits);
}

function mergeControlDicts(baseControls, patchControls) {
  const next = {};
  if (isPlainObject(baseControls)) {
    for (const [k, v] of Object.entries(baseControls)) {
      if (isPlainObject(v)) next[k] = { ...v };
    }
  }
  if (!isPlainObject(patchControls)) return next;
  for (const [ctrlId, propPatch] of Object.entries(patchControls)) {
    if (propPatch === null) {
      delete next[ctrlId];
      continue;
    }
    if (!isPlainObject(propPatch)) continue;
    const mergedProps = { ...(next[ctrlId] || {}) };
    for (const [pKey, pVal] of Object.entries(propPatch)) {
      if (pVal === null || pVal === undefined || String(pVal).trim() === '') {
        delete mergedProps[pKey];
      } else {
        mergedProps[pKey] = String(pVal).trim();
      }
    }
    if (Object.keys(mergedProps).length > 0) next[ctrlId] = mergedProps;
    else delete next[ctrlId];
  }
  return next;
}

function createThemeStudioHandler(options = {}) {
  const paths = resolveToolsPaths(options);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const execGhFn = options.execGhImpl || (async (args) => execFileAsync('gh', args, { timeout: 15000, windowsHide: true }));

  function getSettingsStore() {
    return new DreamSkinSettings(paths.skinSettingsPath);
  }

  function getThemeMgr() {
    return createThemePackManager({ packsDir: paths.themePacksDir, disableNetwork: true });
  }

  function getWidgetMgr() {
    return createWidgetPackManager({ widgetsDir: paths.widgetsDir, disableNetwork: true });
  }

  function readLiveEndpoint() {
    try {
      if (!existsSync(paths.endpointPath)) return null;
      const parsed = JSON.parse(readFileSync(paths.endpointPath, 'utf8'));
      if (parsed && typeof parsed.origin === 'string' && parsed.origin.startsWith('http://127.0.0.1:')) {
        return {
          origin: parsed.origin.replace(/\/+$/, ''),
          token: String(parsed.token || ''),
          version: String(parsed.version || ''),
        };
      }
    } catch {}
    return null;
  }

  async function notifyHotReload() {
    const ep = readLiveEndpoint();
    if (!ep || typeof fetchFn !== 'function') {
      return { hotReloaded: false, offline: true };
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    timer.unref?.();
    try {
      const headers = {};
      if (ep.token) headers['X-Agy-Token'] = ep.token;
      const resp = await fetchFn(`${ep.origin}/api/theme-studio/reload`, {
        method: 'POST',
        headers,
        signal: ctrl.signal,
      });
      const data = await resp.json().catch(() => null);
      return {
        hotReloaded: Boolean(resp.ok && data?.ok),
        offline: false,
        status: resp.status,
      };
    } catch (err) {
      return { hotReloaded: false, offline: false, error: err?.message || String(err) };
    } finally {
      clearTimeout(timer);
    }
  }

  async function handleGetSpec() {
    const ep = readLiveEndpoint();
    return {
      ok: true,
      engine: 'antigravity-theme-studio',
      version: STUDIO_VERSION,
      dataDir: paths.dataDir,
      liveConnection: ep ? { online: true, origin: ep.origin, version: ep.version } : { online: false },
      presets: Object.keys(UI_PRESETS),
      allowedCssProps: Array.from(ALLOWED_CONTROL_CSS_PROPS),
      controls: THEME_CONTROL_CATALOG,
      widgetSlots: WIDGET_SLOT_CATALOG.map((s) => ({
        id: s.id,
        label: s.label,
        defaultPackId: s.defaultPackId,
        builtInPacks: s.builtInPacks || [],
      })),
      sharePrefixes: {
        theme: ['AGY1:', 'GHIVE1:'],
        widget: ['AGYW1:', 'GWIDGET1:'],
      },
      securityRedlines: [
        '禁止 @import、javascript:、expression()、</style>、触及 [data-has-browser-hole="true"] 或关系伪类选择器。',
        'theme_studio_submit_to_wall 默认仅作 prepare 预览，必须 confirmPublish=true 才执行远端提交。',
      ],
    };
  }

  async function handleInspectCurrent() {
    const store = getSettingsStore();
    const s = store.getAll();
    const themeMgr = getThemeMgr();
    const widgetMgr = getWidgetMgr();
    const activePack = s.activeThemePackId ? themeMgr.getPackById(s.activeThemePackId) : null;
    const allThemes = themeMgr.listAllSync();
    const activeWidgets = widgetMgr.resolveActiveWidgetPacks(s.widgetSlots || NATIVE_WIDGET_SLOTS);
    return {
      ok: true,
      settings: {
        enabled: s.enabled,
        uiPreset: s.uiPreset,
        activeThemePackId: s.activeThemePackId || '',
        translationLang: s.translationLang,
        hiveRoleMode: s.hiveRoleMode,
        hivePrivacyMode: s.hivePrivacyMode,
        hiveLightCrystalMode: s.hiveLightCrystalMode,
        hiveStartupEnabled: s.hiveStartupEnabled,
        hiveStartupStyle: s.hiveStartupStyle,
      },
      activeThemePack: activePack,
      widgetSlots: s.widgetSlots || { ...NATIVE_WIDGET_SLOTS },
      activeWidgetsSummary: Object.fromEntries(
        Object.entries(activeWidgets).map(([slot, p]) => [slot, { id: p.id, name: p.name || p.id, renderer: p.renderer || 'native' }]),
      ),
      installedThemesCount: allThemes.length,
      installedThemes: allThemes.map((t) => ({ id: t.id, name: t.name, scheme: t.scheme, builtin: Boolean(t.builtin) })),
    };
  }

  async function handlePatchTheme(args) {
    const themeMgr = getThemeMgr();
    const widgetMgr = getWidgetMgr();
    const store = getSettingsStore();
    const curSettings = store.getAll();

    const blockedPatterns = scanPackDangerousContent(args);
    if (args.strict === true && blockedPatterns.length > 0) {
      return {
        ok: false,
        blockedDangerousCss: true,
        blockedPatterns,
        error: `检测到被安全策略禁止的规则: ${blockedPatterns.join(', ')}`,
      };
    }

    const curActive = curSettings.activeThemePackId ? themeMgr.getPackById(curSettings.activeThemePackId) : null;
    let targetId = String(args.id || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!targetId) {
      targetId = curActive && !curActive.builtin
        ? curActive.id
        : slugifyThemeId(args.name || 'studio-theme');
    }
    if (targetId.startsWith('official-')) {
      targetId = slugifyThemeId(targetId.replace(/^official-/, 'studio-'));
    }

    const existing = themeMgr.getPackById(targetId);
    const mergeControls = args.mergeControls !== false;
    const baseControls = mergeControls && existing?.controls ? existing.controls : {};
    const nextControls = args.controls !== undefined
      ? (mergeControls ? mergeControlDicts(baseControls, args.controls) : mergeControlDicts({}, args.controls))
      : baseControls;

    const mergedTokens = {
      ...(existing?.tokens || {}),
      ...(isPlainObject(args.tokens) ? args.tokens : {}),
    };
    for (const [tk, tv] of Object.entries(mergedTokens)) {
      if (tv === null || tv === undefined || String(tv).trim() === '') delete mergedTokens[tk];
    }

    const candidate = {
      schemaVersion: 1,
      id: targetId,
      name: String(args.name || existing?.name || '星穹对话工坊主题').trim().slice(0, 64),
      version: existing?.version || '1.0.0',
      scheme: ALLOWED_SCHEMES.has(args.scheme) ? args.scheme : (existing?.scheme || 'dark'),
      author: { name: String(args.authorName || existing?.author?.name || 'Antigravity Theme Studio').trim().slice(0, 48) },
      description: String(args.description || existing?.description || '由 Theme Studio MCP 定制。').trim().slice(0, 240),
      tags: Array.isArray(args.tags) ? args.tags : (existing?.tags || ['MCP创作']),
      basePreset: String(args.basePreset || existing?.basePreset || 'auto'),
      themeIntensity: String(args.themeIntensity || existing?.themeIntensity || 'optical-neko'),
      accent: isPlainObject(args.accent) ? { ...(existing?.accent || {}), ...args.accent } : (existing?.accent || {}),
      aurora: Array.isArray(args.aurora) ? args.aurora : (existing?.aurora || []),
      tokens: mergedTokens,
      controls: nextControls,
      customCss: typeof args.customCss === 'string' ? args.customCss : (existing?.customCss || ''),
      watermarkText: typeof args.watermarkText === 'string' ? args.watermarkText : (existing?.watermarkText || ''),
    };

    const installed = themeMgr.installPack(candidate);
    if (!installed.ok) return installed;

    const settingsPatch = {};
    if (args.activate !== false) {
      settingsPatch.activeThemePackId = installed.pack.id;
    }

    if (isPlainObject(args.widgetSlots)) {
      const nextSlots = { ...(curSettings.widgetSlots || NATIVE_WIDGET_SLOTS) };
      for (const [slotRaw, rawWidgetId] of Object.entries(args.widgetSlots)) {
        const slot = String(slotRaw || '').trim().toLowerCase();
        if (!ALLOWED_WIDGET_SLOTS.has(slot)) continue;
        if (rawWidgetId === null || rawWidgetId === '') {
          nextSlots[slot] = DEFAULT_WIDGET_SLOTS[slot] || 'native';
          continue;
        }
        const wid = String(rawWidgetId).trim().toLowerCase();
        if (wid === 'native') {
          nextSlots[slot] = 'native';
          continue;
        }
        const resolvedId = slot === 'telemetry-deck' ? normalizeTelemetryDeckPackId(wid) : wid;
        const foundWidget = widgetMgr.getPackById(resolvedId);
        if (foundWidget && foundWidget.slot === slot) {
          nextSlots[slot] = foundWidget.id;
        }
      }
      settingsPatch.widgetSlots = sanitizeWidgetSlots(nextSlots);
    }

    if (Object.keys(settingsPatch).length > 0) {
      store.update(settingsPatch);
    }
    const reload = args.activate !== false || settingsPatch.widgetSlots ? await notifyHotReload() : { hotReloaded: false };

    return {
      ok: true,
      pack: installed.pack,
      activated: args.activate !== false,
      warnings: installed.warnings || [],
      blockedPatterns,
      compiledCssLength: themeMgr.compileThemePackCss(installed.pack.id).length,
      reload,
    };
  }

  async function handleValidatePack(args) {
    let targetPack = null;
    const rawInput = args.pack || null;
    if (typeof args.shareCode === 'string' && args.shareCode.trim()) {
      const dec = decodeThemeShareCode(args.shareCode);
      if (!dec.ok) return { ok: false, safe: false, error: dec.error };
      targetPack = dec.pack;
      return {
        ok: true,
        safe: (dec.warnings || []).length === 0,
        warnings: dec.warnings || [],
        blockedPatterns: [],
        controlCount: Object.keys(targetPack.controls || {}).length,
        pack: targetPack,
      };
    }

    if (rawInput) {
      const blockedPatterns = scanPackDangerousContent(rawInput);
      const checked = sanitizeThemePack(rawInput, { allowOfficial: false });
      if (!checked.ok) {
        return { ok: false, safe: false, blockedPatterns, error: checked.error };
      }
      const warnings = checked.warnings || [];
      return {
        ok: true,
        safe: blockedPatterns.length === 0 && warnings.length === 0,
        blockedPatterns,
        warnings,
        controlCount: Object.keys(checked.pack.controls || {}).length,
        compiledCssLength: compileControlsToCss(checked.pack.id, checked.pack.controls).length + (checked.pack.customCss || '').length,
        pack: checked.pack,
      };
    }

    const s = getSettingsStore().getAll();
    const themeMgr = getThemeMgr();
    const active = s.activeThemePackId ? themeMgr.getPackById(s.activeThemePackId) : null;
    if (!active) {
      return { ok: true, safe: true, note: '当前未激活自定义主题包，使用宿主原生调色方案。', warnings: [], blockedPatterns: [] };
    }
    const checked = sanitizeThemePack(active, { allowOfficial: Boolean(active.builtin) });
    return {
      ok: true,
      safe: checked.ok && (checked.warnings || []).length === 0,
      warnings: checked.warnings || [],
      blockedPatterns: [],
      controlCount: Object.keys(active.controls || {}).length,
      pack: active,
    };
  }

  async function handleExportShare(args) {
    const themeMgr = getThemeMgr();
    const s = getSettingsStore().getAll();
    const targetId = String(args.packId || s.activeThemePackId || '').trim().toLowerCase();
    let pack = targetId ? themeMgr.getPackById(targetId) : null;
    if (!pack) {
      const exported = themeMgr.exportThemePack(s, {
        name: args.name,
        authorName: args.authorName,
        description: args.description,
      });
      if (!exported.ok) return exported;
      pack = exported.pack;
    } else {
      pack = {
        ...pack,
        ...(args.name ? { name: String(args.name).trim().slice(0, 64) } : {}),
        ...(args.description ? { description: String(args.description).trim().slice(0, 240) } : {}),
        ...(args.authorName ? { author: { ...(pack.author || {}), name: String(args.authorName).trim().slice(0, 48) } } : {}),
      };
    }

    const encoded = encodeThemeShareCode(pack, { prefix: args.prefix === 'GHIVE1:' ? 'GHIVE1:' : 'AGY1:' });
    if (!encoded.ok) return encoded;

    let savedFilePath = '';
    if (args.saveToFile) {
      const outDir = path.resolve(args.outputDir || path.join(os.homedir(), 'Downloads'));
      mkdirSync(outDir, { recursive: true });
      savedFilePath = path.join(outDir, `${encoded.pack.id}.antigravity-theme.json`);
      writeFileSync(savedFilePath, `${JSON.stringify(encoded.pack, null, 2)}\n`, 'utf8');
    }

    return {
      ok: true,
      shareCode: encoded.shareCode,
      shareText: encoded.shareText,
      pack: encoded.pack,
      ...(savedFilePath ? { savedFilePath } : {}),
    };
  }

  async function handleSubmitToWall(args) {
    const themeMgr = getThemeMgr();
    const s = getSettingsStore().getAll();
    const targetId = String(args.packId || s.activeThemePackId || '').trim().toLowerCase();
    const rawPack = targetId ? themeMgr.getPackById(targetId) : themeMgr.exportThemePack(s).pack;
    if (!rawPack) {
      return { ok: false, error: '未找到可投稿的主题包' };
    }
    const encoded = encodeThemeShareCode(rawPack);
    if (!encoded.ok) return encoded;

    const title = `[Theme Submission] ${encoded.pack.name} (${encoded.pack.id})`;
    const body = [
      `### 主题名称: ${encoded.pack.name}`,
      `- ID: \`${encoded.pack.id}\``,
      `- 作者: ${args.authorName || encoded.pack.author?.name || 'Community'}`,
      `- 亮点: ${args.highlights || encoded.pack.description || 'Antigravity-tools Theme Studio 创作'}`,
      '',
      '### 一键导入分享口令',
      '```text',
      encoded.shareCode,
      '```',
    ].join('\n');

    const issueUrl = `${BRAND_REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
    const mode = args.mode === 'gh_issue' ? 'gh_issue' : 'prepare';

    if (mode !== 'gh_issue') {
      return {
        ok: true,
        mode: 'prepare',
        published: false,
        title,
        issueUrl,
        shareCode: encoded.shareCode,
        message: '已生成投稿预览与预填链接；仅当用户明确确认后，才应以 mode="gh_issue" 且 confirmPublish=true 正式提交。',
      };
    }

    if (args.confirmPublish !== true) {
      return {
        ok: false,
        requiresConfirmPublish: true,
        title,
        issueUrl,
        error: '安全门禁：mode="gh_issue" 需要显式传入 confirmPublish=true 并由用户确认。',
      };
    }

    const out = await execGhFn(['issue', 'create', '--repo', BRAND_REPO, '--title', title, '--body', body]);
    return {
      ok: true,
      mode: 'gh_issue',
      published: true,
      title,
      stdout: String(out?.stdout || '').trim(),
    };
  }

  async function handleResetOrSwitch(args) {
    const store = getSettingsStore();
    const themeMgr = getThemeMgr();
    const rawId = String(args.packId ?? 'official-gemineko').trim().toLowerCase();

    if (!rawId || rawId === 'native' || rawId === 'off') {
      store.update({ activeThemePackId: '' });
      const reload = await notifyHotReload();
      return { ok: true, activeThemePackId: '', pack: null, reload };
    }

    const target = themeMgr.getPackById(rawId);
    if (!target) {
      return { ok: false, error: `未找到目标主题包: ${rawId}` };
    }
    const patch = { activeThemePackId: target.id };
    if (args.syncBasePreset !== false && target.basePreset && UI_PRESETS[target.basePreset]) {
      patch.uiPreset = target.basePreset;
    }
    store.update(patch);
    const reload = await notifyHotReload();
    return { ok: true, activeThemePackId: target.id, pack: target, reload };
  }

  async function handleListWidgets(args) {
    const widgetMgr = getWidgetMgr();
    const s = getSettingsStore().getAll();
    const curSlots = s.widgetSlots || { ...NATIVE_WIDGET_SLOTS };
    const slotFilter = String(args.slot || '').trim().toLowerCase();
    const installedOnly = Boolean(args.installedOnly);

    if (slotFilter && !ALLOWED_WIDGET_SLOTS.has(slotFilter)) {
      return { ok: false, error: `未知的控件槽位: ${slotFilter}` };
    }

    const allPacks = widgetMgr.listAllSync();
    const filteredPacks = allPacks.filter((p) => {
      if (slotFilter && p.slot !== slotFilter) return false;
      if (installedOnly && !p.builtin && !p.installed && !OFFICIAL_BUILTIN_WIDGET_IDS.has(p.id)) return false;
      return true;
    });

    const slotsOut = WIDGET_SLOT_CATALOG
      .filter((m) => !slotFilter || m.id === slotFilter)
      .map((m) => ({
        id: m.id,
        label: m.label,
        defaultPackId: m.defaultPackId,
        activePackId: curSlots[m.id] || 'native',
        packs: filteredPacks.filter((p) => p.slot === m.id).map((p) => ({
          id: p.id,
          name: p.name,
          renderer: p.renderer || 'native',
          builtin: Boolean(p.builtin || OFFICIAL_BUILTIN_WIDGET_IDS.has(p.id)),
          active: (curSlots[m.id] || 'native') === p.id,
        })),
      }));

    return {
      ok: true,
      slotCount: slotsOut.length,
      slots: slotsOut,
      activeWidgetSlots: curSlots,
    };
  }

  async function handleSetWidgetSlot(args) {
    const slot = String(args.slot || '').trim().toLowerCase();
    if (!ALLOWED_WIDGET_SLOTS.has(slot)) {
      return { ok: false, error: `非法控件槽位: ${args.slot}` };
    }
    const store = getSettingsStore();
    const widgetMgr = getWidgetMgr();
    const curSlots = { ...(store.getAll().widgetSlots || NATIVE_WIDGET_SLOTS) };

    let nextId;
    if (args.widgetId === undefined || args.widgetId === null || String(args.widgetId).trim() === '') {
      nextId = DEFAULT_WIDGET_SLOTS[slot] || 'native';
    } else {
      const rawWid = String(args.widgetId).trim().toLowerCase();
      if (rawWid === 'native') {
        nextId = 'native';
      } else {
        const candidateId = slot === 'telemetry-deck' ? normalizeTelemetryDeckPackId(rawWid) : rawWid;
        const found = widgetMgr.getPackById(candidateId);
        if (!found || found.slot !== slot) {
          return {
            ok: false,
            error: `控件包 "${rawWid}" 不存在于槽位 "${slot}"，已拒绝幽灵 ID。请先调用 theme_studio_list_widgets 查询可用控件。`,
          };
        }
        nextId = found.id;
      }
    }

    curSlots[slot] = nextId;
    store.update({ widgetSlots: sanitizeWidgetSlots(curSlots) });
    const reload = await notifyHotReload();
    return {
      ok: true,
      slot,
      widgetId: nextId,
      widgetSlots: store.getAll().widgetSlots,
      reload,
    };
  }

  async function handleValidateWidgetPack(args) {
    let rawObj = isPlainObject(args.pack) ? args.pack : null;
    const rawStr = typeof args.shareCode === 'string' && args.shareCode.trim()
      ? args.shareCode.trim()
      : (typeof args.input === 'string' ? args.input.trim() : '');

    if (!rawObj && rawStr) {
      if (/(?:GWIDGET1|AGYW1):/.test(rawStr)) {
        const dec = decodeWidgetShareCode(rawStr);
        if (!dec.ok) return { ok: false, safe: false, error: dec.error };
        return {
          ok: true,
          safe: (dec.warnings || []).length === 0,
          warnings: dec.warnings || [],
          blockedPatterns: [],
          pack: dec.pack,
        };
      }
      try {
        rawObj = JSON.parse(rawStr);
      } catch {
        return { ok: false, safe: false, error: '无法解析单控件 JSON 或分享口令' };
      }
    }

    if (!rawObj) {
      return { ok: false, safe: false, error: '请提供 pack 对象、shareCode 或 input' };
    }

    const blockedPatterns = scanPackDangerousContent(rawObj);
    const checked = sanitizeWidgetPack(rawObj, { allowOfficial: false });
    if (!checked.ok) {
      return { ok: false, safe: false, blockedPatterns, error: checked.error };
    }
    const warnings = checked.warnings || [];
    return {
      ok: true,
      safe: blockedPatterns.length === 0 && warnings.length === 0,
      blockedPatterns,
      warnings,
      pack: checked.pack,
    };
  }

  async function handleExportWidgetShare(args) {
    const widgetMgr = getWidgetMgr();
    const s = getSettingsStore().getAll();
    let targetId = String(args.widgetId || '').trim().toLowerCase();
    if (!targetId && args.slot) {
      const slot = String(args.slot).trim().toLowerCase();
      targetId = s.widgetSlots?.[slot] || DEFAULT_WIDGET_SLOTS[slot] || '';
    }
    if (!targetId || targetId === 'native') {
      return { ok: false, error: '未指定或当前槽位为原生状态，无法导出控件口令' };
    }
    const found = widgetMgr.getPackById(targetId);
    if (!found) {
      return { ok: false, error: `未找到控件包: ${targetId}` };
    }

    const customMeta = {
      ...found,
      ...(args.name ? { name: String(args.name).trim().slice(0, 64) } : {}),
      ...(args.description ? { description: String(args.description).trim().slice(0, 240) } : {}),
      ...(args.authorName ? { author: { ...(found.author || {}), name: String(args.authorName).trim().slice(0, 48) } } : {}),
    };
    const encoded = encodeWidgetShareCode(customMeta, { prefix: args.prefix === 'GWIDGET1:' ? 'GWIDGET1:' : 'AGYW1:' });
    if (!encoded.ok) return encoded;

    let savedFilePath = '';
    if (args.saveToFile) {
      const outDir = path.resolve(args.outputDir || path.join(os.homedir(), 'Downloads'));
      mkdirSync(outDir, { recursive: true });
      savedFilePath = path.join(outDir, `${encoded.pack.id}.agy-widget.json`);
      writeFileSync(savedFilePath, `${JSON.stringify(encoded.pack, null, 2)}\n`, 'utf8');
    }

    return {
      ok: true,
      shareCode: encoded.shareCode,
      shareText: encoded.shareText,
      pack: encoded.pack,
      ...(savedFilePath ? { savedFilePath } : {}),
    };
  }

  async function callTool(name, args = {}) {
    if (args !== null && args !== undefined && !isPlainObject(args)) {
      return { ok: false, error: '工具参数 arguments 必须是 JSON 对象' };
    }
    const safeArgs = args || {};
    try {
      if (name === 'theme_studio_get_spec') return await handleGetSpec();
      if (name === 'theme_studio_inspect_current') return await handleInspectCurrent();
      if (name === 'theme_studio_patch_theme') return await handlePatchTheme(safeArgs);
      if (name === 'theme_studio_validate_pack') return await handleValidatePack(safeArgs);
      if (name === 'theme_studio_export_share') return await handleExportShare(safeArgs);
      if (name === 'theme_studio_submit_to_wall') return await handleSubmitToWall(safeArgs);
      if (name === 'theme_studio_reset_or_switch') return await handleResetOrSwitch(safeArgs);
      if (name === 'theme_studio_list_widgets') return await handleListWidgets(safeArgs);
      if (name === 'theme_studio_set_widget_slot') return await handleSetWidgetSlot(safeArgs);
      if (name === 'theme_studio_validate_widget_pack') return await handleValidateWidgetPack(safeArgs);
      if (name === 'theme_studio_export_widget_share') return await handleExportWidgetShare(safeArgs);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    throw new Error(`Unknown tool: ${name}`);
  }

  return { tools: THEME_STUDIO_TOOLS, callTool, paths };
}

function startStdioServer(options = {}) {
  const handler = createThemeStudioHandler(options);
  const input = options.stdin || process.stdin;
  const output = options.stdout || process.stdout;
  const exitOnEnd = options.exitOnEnd !== false;
  let useContentLength = false;

  const sendRpc = (obj) => {
    const json = JSON.stringify(obj);
    if (useContentLength) {
      const bytes = Buffer.byteLength(json, 'utf8');
      output.write(`Content-Length: ${bytes}\r\n\r\n${json}`);
    } else {
      output.write(`${json}\n`);
    }
  };

  async function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    const { id, method, params } = msg;
    if (method === 'notifications/initialized' || id === undefined || id === null) return;

    try {
      if (method === 'initialize') {
        const clientProto = typeof params?.protocolVersion === 'string' ? params.protocolVersion : '2024-11-05';
        sendRpc({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: clientProto,
            capabilities: { tools: {} },
            serverInfo: { name: 'antigravity-theme-studio', version: STUDIO_VERSION },
          },
        });
        return;
      }
      if (method === 'ping') {
        sendRpc({ jsonrpc: '2.0', id, result: {} });
        return;
      }
      if (method === 'tools/list') {
        sendRpc({ jsonrpc: '2.0', id, result: { tools: handler.tools } });
        return;
      }
      if (method === 'tools/call') {
        const toolName = String(params?.name || '');
        const toolArgs = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
        try {
          const resultObj = await handler.callTool(toolName, toolArgs);
          const isError = Boolean(resultObj && resultObj.ok === false);
          sendRpc({
            jsonrpc: '2.0',
            id,
            result: {
              ...(isError ? { isError: true } : {}),
              content: [{ type: 'text', text: JSON.stringify(resultObj, null, 2) }],
            },
          });
        } catch (err) {
          sendRpc({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
            },
          });
        }
        return;
      }
      sendRpc({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    } catch (err) {
      sendRpc({ jsonrpc: '2.0', id, error: { code: -32603, message: err instanceof Error ? err.message : String(err) } });
    }
  }

  let rawBuf = Buffer.alloc(0);
  const queue = [];
  let draining = false;

  const drainQueue = async () => {
    if (draining) return;
    draining = true;
    while (queue.length > 0) {
      const msg = queue.shift();
      await handleMessage(msg);
    }
    draining = false;
  };

  const tryParseBuffer = () => {
    while (rawBuf.length > 0) {
      const probe = rawBuf.subarray(0, 64).toString('utf8');
      if (/^Content-Length:\s*\d+/i.test(probe)) {
        const crlfIdx = rawBuf.indexOf('\r\n\r\n');
        const lfIdx = crlfIdx === -1 ? rawBuf.indexOf('\n\n') : -1;
        const headerEnd = crlfIdx !== -1 ? crlfIdx : lfIdx;
        const gap = crlfIdx !== -1 ? 4 : (lfIdx !== -1 ? 2 : 0);
        if (headerEnd === -1) break;
        const lenMatch = rawBuf.subarray(0, headerEnd).toString('utf8').match(/Content-Length:\s*(\d+)/i);
        if (!lenMatch) break;
        const bodyLen = Number(lenMatch[1]);
        const bodyStart = headerEnd + gap;
        if (rawBuf.length < bodyStart + bodyLen) break;
        useContentLength = true;
        const bodyStr = rawBuf.subarray(bodyStart, bodyStart + bodyLen).toString('utf8');
        rawBuf = rawBuf.subarray(bodyStart + bodyLen);
        try { queue.push(JSON.parse(bodyStr)); } catch {}
        continue;
      }
      const nlIdx = rawBuf.indexOf('\n');
      if (nlIdx === -1) break;
      const line = rawBuf.subarray(0, nlIdx).toString('utf8').trim();
      rawBuf = rawBuf.subarray(nlIdx + 1);
      if (!line) continue;
      try { queue.push(JSON.parse(line)); } catch {}
    }
    if (queue.length > 0) void drainQueue();
  };

  input.on('data', (chunk) => {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
    rawBuf = Buffer.concat([rawBuf, buf]);
    tryParseBuffer();
  });

  input.on('end', () => {
    const rest = rawBuf.toString('utf8').trim();
    if (rest && !/^Content-Length:/i.test(rest)) {
      try { queue.push(JSON.parse(rest)); } catch {}
    }
    void drainQueue().then(() => {
      if (exitOnEnd) process.exit(0);
    });
  });

  return { handler };
}

if (require.main === module) {
  startStdioServer();
}

module.exports = {
  STUDIO_VERSION,
  THEME_STUDIO_TOOLS,
  resolveToolsPaths,
  createThemeStudioHandler,
  startStdioServer,
};
