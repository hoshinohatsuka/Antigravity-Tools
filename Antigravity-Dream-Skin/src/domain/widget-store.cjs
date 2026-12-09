/**
 * @file 17-Slot Open Widget Store & Single-Widget Sanitization Engine (zero external dependencies, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/theme/widget-store.mjs:1-935) under the MIT License.
 * Supports all 17 independent slots & 61 official packs, `GWIDGET1:` / `AGYW1:` share codes,
 * strict CSS & `:has()` sanitization, and compiles active non-native widget packs into host CSS.
 */

const fs = require('node:fs');
const { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } = fs;
const os = require('node:os');
const path = require('node:path');
const { deflateRawSync, inflateRawSync } = require('node:zlib');
const {
  isSafeTokenOrCssValue,
  normalizeRemoteThemeUrl,
  sanitizeCustomCss,
} = require('./css-theme-store.cjs');

const BRAND_ENGINE_NAME = 'Antigravity-tools';
const BRAND_ENGINE_VERSION = '0.7.4';
const DEFAULT_BUNDLED_WIDGET_REGISTRY_PATH = path.resolve(__dirname, '../../assets/registries/widgets.json');

const WIDGET_ID_RE = /^[a-z0-9][a-z0-9-]{1,55}$/;
const TOKEN_KEY_RE = /^--[a-zA-Z0-9-]{1,48}$/;
const SAFE_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*[\d.\s,%\/]+\)|hsla?\(\s*[\d.\s,%deg\/]+\))$/;
const ALLOWED_SCHEMES = new Set(['light', 'dark', 'auto']);
const MAX_REMOTE_JSON_BYTES = 192 * 1024;
const REGISTRY_CACHE_TTL_MS = 6 * 3600 * 1000;
const WIDGET_SHARE_PREFIX = 'GWIDGET1:';
const WIDGET_SHARE_RE = /(?:GWIDGET1|AGYW1):([A-Za-z0-9_-]{16,16000})/;
const MAX_SHARE_INFLATE_BYTES = 48 * 1024;

function writeAtomicUtf8(targetPath, text) {
  mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpPath, text, 'utf8');
  try {
    renameSync(tmpPath, targetPath);
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY')) {
      writeFileSync(targetPath, text, 'utf8');
      try { rmSync(tmpPath, { force: true }); } catch {}
    } else {
      try { rmSync(tmpPath, { force: true }); } catch {}
      throw err;
    }
  }
}

/** @type {ReadonlyArray<{ id: string, label: string, icon: string, desc: string, defaultPackId: string, allowedRenderers: readonly string[] }>} */
const WIDGET_SLOT_CATALOG = Object.freeze([
  {
    id: 'model-selector',
    label: '模型选择器',
    icon: '🤖',
    desc: '底栏模型按钮点击弹出的交互式模型选择面板（支持北斗共鸣与一步切档）',
    defaultPackId: 'official-ms-constellation-tree',
    allowedRenderers: Object.freeze(['constellation-tree', 'celestial-arc', 'floating-silk', 'orbital-halo', 'aurora-stream', 'character-roster', 'element-matrix', 'galaxy-map', 'prism-fan', 'custom-css', 'native']),
  },
  {
    id: 'reasoning-control',
    label: '推理档位仪',
    icon: '✧',
    desc: '输入框左侧悬浮与底栏联动触发的思考深度 / 推理星等控件',
    defaultPackId: 'official-rc-constellation',
    allowedRenderers: Object.freeze(['constellation', 'astrolabe-arc', 'gravity-core', 'crystal-array', 'custom-css', 'native']),
  },
  {
    id: 'turn-navigator',
    label: '轮次导航栏',
    icon: '🧭',
    desc: '对话流右侧/左侧快速跳转轮次的悬浮轨迹与预览卡外观',
    defaultPackId: 'official-nav-prism-capsule',
    allowedRenderers: Object.freeze(['prism-capsule', 'subtle-tint', 'minimal-line', 'custom-css', 'native']),
  },
  {
    id: 'thinking-card',
    label: '思考折叠卡',
    icon: '💭',
    desc: '对话流内模型思考 / 推理过程的折叠触发条与展开面板质感',
    defaultPackId: 'official-tc-astral-ribbon',
    allowedRenderers: Object.freeze(['astral-ribbon', 'crystal-vault', 'terminal-log', 'custom-css', 'native']),
  },
  {
    id: 'home-emblem',
    label: '首页星钻图腾',
    icon: '💎',
    desc: '主窗口首页迎宾星钻图腾、轨环光晕与极简星徽形态',
    defaultPackId: 'official-he-cat-crystal',
    allowedRenderers: Object.freeze(['cat-crystal', 'orbital-halo', 'minimal-crest', 'custom-css', 'native']),
  },
  {
    id: 'chrome-controls',
    label: '外框微控件',
    icon: '🎛️',
    desc: '顶栏菜单芯片、侧栏工具键帽、功能入口条与右上角操作微键（默认保持原生）',
    defaultPackId: 'native',
    allowedRenderers: Object.freeze(['micro-crystal', 'custom-css', 'native']),
  },
  {
    id: 'composer-dock',
    label: '输入栏小猫',
    icon: '🐱',
    desc: '停靠在输入框上方的主窗口实时状态哈基米立绘与交互徽章（支持经典萌态 / 纯迷你小猫 / 原生）',
    defaultPackId: 'official-dock-classic',
    allowedRenderers: Object.freeze(['classic-dock', 'mini-cat', 'custom-css', 'native']),
  },
  {
    id: 'inline-cat',
    label: '行内活跃小猫',
    icon: '🐾',
    desc: 'AI 思考或执行工具时伴随当前活跃状态行浮现的行内哈基米动态小猫',
    defaultPackId: 'official-ic-sprite-badge',
    allowedRenderers: Object.freeze(['sprite-badge', 'minimal-avatar', 'custom-css', 'native']),
  },
  {
    id: 'home-stage',
    label: '首页迎宾舞台',
    icon: '🎭',
    desc: '空白首页输入框上方的 5 位哈基米集结迎宾立绘舞台',
    defaultPackId: 'official-hs-five-cats',
    allowedRenderers: Object.freeze(['five-cats', 'compact-roster', 'custom-css', 'native']),
  },
  {
    id: 'corner-watermark',
    label: '角落立绘水印',
    icon: '🌸',
    desc: '对话区与首页右下角半透明柔焦角色立绘、星穹飒影 2.5D 立绘与矢量纹章',
    defaultPackId: 'official-wm-crest-sprite',
    allowedRenderers: Object.freeze(['crest-sprite', 'heroic-live', 'crest-only', 'custom-css', 'native']),
  },
  {
    id: 'ask-stage',
    label: '提问沉思舞台',
    icon: '❓',
    desc: '多选提问面板左侧抱臂沉思的哈基米动态立绘与 A?/B?/C? 轮盘思考气泡',
    defaultPackId: 'official-as-ponder-stage',
    allowedRenderers: Object.freeze(['ponder-stage', 'compact-bubble', 'custom-css', 'native']),
  },
  {
    id: 'startup-stage',
    label: '开屏启动立绘',
    icon: '🌌',
    desc: '冷启动时的星穹双子星座觉醒与无损立绘显影开屏动画',
    defaultPackId: 'official-ss-starlight-sketch',
    allowedRenderers: Object.freeze(['starlight-sketch', 'quick-flash', 'custom-css', 'native']),
  },
  {
    id: 'voice-pack',
    label: '哈基米语音包',
    icon: '🎙️',
    desc: '5 角色情境语音、关键词接话、摸头反馈与彩蛋声音总控',
    defaultPackId: 'official-vp-full-cast',
    allowedRenderers: Object.freeze(['full-cast', 'interactive-only', 'subtitle-only', 'custom-audio', 'custom-css', 'native']),
  },
  {
    id: 'telemetry-deck',
    label: '数据观测台',
    icon: '📊',
    desc: '底栏微缩全息发射晶座与无框光学观测台（光锥投影仪 / 棱锥 / 星云场 / 档案馆）',
    defaultPackId: 'official-td-holo-cone',
    allowedRenderers: Object.freeze(['holo-cone', 'holo-prism', 'holo-nebula', 'archive-console', 'custom-css', 'native']),
  },
  {
    id: 'character-skin',
    label: '立绘皮肤',
    icon: '👗',
    desc: '全窗口 5 角色×7 动作立绘换装皮肤包（经典 / 星冕礼服 / 睡衣派对 / 星钻形态 / 自定义目录）',
    defaultPackId: 'official-skin-default',
    allowedRenderers: Object.freeze(['default', 'crown', 'pajama', 'ultimate', 'custom-skin', 'custom-css', 'native']),
  },
  {
    id: 'stage-wallpaper',
    label: '背景壁纸',
    icon: '🖼️',
    desc: '主窗口全局背景壁纸控件（星夜猫窝 / 五星星环 / 小夜灯 / 粉金星海 / 星轨 / 极光）',
    defaultPackId: 'native',
    allowedRenderers: Object.freeze(['builtin-night-nest', 'builtin-five-rings', 'builtin-midnight-lamp', 'builtin-rose-gold', 'builtin-starry', 'builtin-aurora', 'custom-media', 'custom-css', 'native']),
  },
  {
    id: 'theme-atmosphere',
    label: '专属配色氛围',
    icon: '🎨',
    desc: '开放自由切换的 6 套专属配色氛围控件与自定义调色板',
    defaultPackId: 'native',
    allowedRenderers: Object.freeze(['neon-cream', 'star-twilight', 'amber-stage', 'berry-milk', 'red-alert', 'cyber-cyan', 'custom-palette', 'custom-css', 'native']),
  },
]);

const WIDGET_SLOT_MAP = new Map(WIDGET_SLOT_CATALOG.map((item) => [item.id, item]));
const ALLOWED_WIDGET_SLOTS = new Set(WIDGET_SLOT_CATALOG.map((item) => item.id));
const DEFAULT_WIDGET_SLOTS = Object.freeze(
  Object.fromEntries(WIDGET_SLOT_CATALOG.map((item) => [item.id, item.defaultPackId])),
);
/** All 17 slots initialized to `'native'` so existing Antigravity-tools setups stay untouched by default */
const NATIVE_WIDGET_SLOTS = Object.freeze(
  Object.fromEntries(WIDGET_SLOT_CATALOG.map((item) => [item.id, 'native'])),
);

const OFFICIAL_BUILTIN_WIDGET_IDS = new Set([
  'official-ms-constellation-tree',
  'official-ms-celestial-arc',
  'official-ms-floating-silk',
  'official-ms-orbital-halo',
  'official-ms-aurora-stream',
  'official-ms-character-roster',
  'official-ms-element-matrix',
  'official-ms-galaxy-map',
  'official-ms-prism-fan',
  'official-rc-constellation',
  'official-rc-astrolabe-arc',
  'official-rc-gravity-core',
  'official-rc-crystal-array',
  'official-nav-prism-capsule',
  'official-nav-subtle-tint',
  'official-nav-minimal-line',
  'official-tc-astral-ribbon',
  'official-tc-crystal-vault',
  'official-tc-terminal-log',
  'official-he-cat-crystal',
  'official-he-orbital-halo',
  'official-he-minimal-crest',
  'official-cc-micro-crystal',
  'official-dock-classic',
  'official-dock-mini-cat',
  'official-ic-sprite-badge',
  'official-ic-minimal-avatar',
  'official-hs-five-cats',
  'official-hs-compact-roster',
  'official-wm-crest-sprite',
  'official-wm-heroic-live',
  'official-wm-crest-only',
  'official-as-ponder-stage',
  'official-as-compact-bubble',
  'official-ss-starlight-sketch',
  'official-ss-quick-flash',
  'official-vp-full-cast',
  'official-vp-interactive-only',
  'official-vp-subtitle-only',
  'official-td-holo-cone',
  'official-td-holo-prism',
  'official-td-holo-nebula',
  'official-td-archive-console',
  'official-skin-default',
  'official-skin-crown',
  'official-skin-pajama',
  'official-skin-ultimate',
  'official-skin-custom',
  'official-wp-night-nest',
  'official-wp-five-rings',
  'official-wp-midnight-lamp',
  'official-wp-rose-gold',
  'official-wp-starry',
  'official-wp-aurora',
  'official-wp-custom',
  'official-at-neon-cream',
  'official-at-star-twilight',
  'official-at-amber-stage',
  'official-at-berry-milk',
  'official-at-red-alert',
  'official-at-cyber-cyan',
]);

const TELEMETRY_DECK_LEGACY_PACK_ALIASES = Object.freeze({
  'official-td-astral-orrery': 'official-td-holo-cone',
  'astral-orrery': 'official-td-holo-cone',
  'holo-cone': 'official-td-holo-cone',
  'official-td-neko-bridge': 'official-td-holo-prism',
  'neko-bridge': 'official-td-holo-prism',
  'holo-prism': 'official-td-holo-prism',
  'official-td-chronograph-hud': 'official-td-holo-nebula',
  'chronograph-hud': 'official-td-holo-nebula',
  'holo-nebula': 'official-td-holo-nebula',
  'archive-console': 'official-td-archive-console',
});

const TELEMETRY_DECK_LEGACY_RENDERER_ALIASES = Object.freeze({
  'official-td-astral-orrery': 'holo-cone',
  'astral-orrery': 'holo-cone',
  'official-td-holo-cone': 'holo-cone',
  'official-td-neko-bridge': 'holo-prism',
  'neko-bridge': 'holo-prism',
  'official-td-holo-prism': 'holo-prism',
  'official-td-chronograph-hud': 'holo-nebula',
  'chronograph-hud': 'holo-nebula',
  'official-td-holo-nebula': 'holo-nebula',
  'official-td-archive-console': 'archive-console',
});

const TELEMETRY_DECK_LEGACY_OFFICIAL_IDS = new Set([
  'official-td-astral-orrery',
  'official-td-neko-bridge',
  'official-td-chronograph-hud',
]);

function normalizeTelemetryDeckPackId(rawId) {
  const clean = String(rawId || '').trim().toLowerCase();
  if (!clean) return '';
  return TELEMETRY_DECK_LEGACY_PACK_ALIASES[clean] || clean;
}

function normalizeTelemetryDeckRenderer(rawRenderer) {
  const clean = String(rawRenderer || '').trim().toLowerCase();
  if (!clean) return '';
  return TELEMETRY_DECK_LEGACY_RENDERER_ALIASES[clean] || clean;
}

const REASONING_PACK_TO_LEGACY_STYLE = Object.freeze({
  'official-rc-constellation': 'constellation',
  'official-rc-astrolabe-arc': 'astrolabe-arc',
  'official-rc-gravity-core': 'gravity-core',
  'official-rc-crystal-array': 'crystal-array',
  native: 'native',
});
const LEGACY_STYLE_TO_REASONING_PACK = Object.freeze({
  constellation: 'official-rc-constellation',
  'astrolabe-arc': 'official-rc-astrolabe-arc',
  'gravity-core': 'official-rc-gravity-core',
  'crystal-array': 'official-rc-crystal-array',
  native: 'native',
});
const NAV_PACK_TO_LEGACY_STYLE = Object.freeze({
  'official-nav-prism-capsule': 'prism-capsule',
  'official-nav-subtle-tint': 'subtle-tint',
  'official-nav-minimal-line': 'minimal-line',
  native: 'native',
});
const LEGACY_STYLE_TO_NAV_PACK = Object.freeze({
  'prism-capsule': 'official-nav-prism-capsule',
  'subtle-tint': 'official-nav-subtle-tint',
  'minimal-line': 'official-nav-minimal-line',
  native: 'native',
});

const CHARACTER_SKIN_PACK_TO_ID = Object.freeze({
  'official-skin-default': 'default',
  'official-skin-crown': 'crown',
  'official-skin-pajama': 'pajama',
  'official-skin-ultimate': 'ultimate',
  'official-skin-custom': 'custom',
  native: 'default',
});
const CHARACTER_SKIN_ID_TO_PACK = Object.freeze({
  default: 'official-skin-default',
  crown: 'official-skin-crown',
  pajama: 'official-skin-pajama',
  ultimate: 'official-skin-ultimate',
  custom: 'official-skin-custom',
});

const WALLPAPER_PACK_TO_MODE = Object.freeze({
  'official-wp-night-nest': 'builtin-night-nest',
  'official-wp-five-rings': 'builtin-five-rings',
  'official-wp-midnight-lamp': 'builtin-midnight-lamp',
  'official-wp-rose-gold': 'builtin-rose-gold',
  'official-wp-starry': 'builtin-starry',
  'official-wp-aurora': 'builtin-aurora',
  'official-wp-custom': 'custom',
  native: 'off',
});
const WALLPAPER_MODE_TO_PACK = Object.freeze({
  'builtin-night-nest': 'official-wp-night-nest',
  'builtin-five-rings': 'official-wp-five-rings',
  'builtin-midnight-lamp': 'official-wp-midnight-lamp',
  'builtin-rose-gold': 'official-wp-rose-gold',
  'builtin-starry': 'official-wp-starry',
  'builtin-aurora': 'official-wp-aurora',
  custom: 'official-wp-custom',
  off: 'native',
});

const ATMOSPHERE_PACK_TO_PRESET = Object.freeze({
  'official-at-neon-cream': 'neon-cream',
  'official-at-star-twilight': 'star-twilight',
  'official-at-amber-stage': 'amber-stage',
  'official-at-berry-milk': 'berry-milk',
  'official-at-red-alert': 'red-alert',
  'official-at-cyber-cyan': 'cyber-cyan',
});
const PRESET_TO_ATMOSPHERE_PACK = Object.freeze({
  'neon-cream': 'official-at-neon-cream',
  'star-twilight': 'official-at-star-twilight',
  'amber-stage': 'official-at-amber-stage',
  'berry-milk': 'official-at-berry-milk',
  'red-alert': 'official-at-red-alert',
  'cyber-cyan': 'official-at-cyber-cyan',
});

function sanitizeHttpsUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return '';
    if (u.username || u.password) return '';
    return u.toString();
  } catch {
    return '';
  }
}

function sanitizeSafeOptions(rawOptions, warnings = []) {
  const out = {};
  if (!rawOptions || typeof rawOptions !== 'object' || Array.isArray(rawOptions)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(rawOptions)) {
    if (count >= 16) break;
    if (!/^[a-zA-Z0-9_-]{1,32}$/.test(k)) continue;
    if (k === 'audioBaseUrl' || k === 'mediaUrl' || k === 'spriteBaseUrl') {
      const safeUrl = sanitizeHttpsUrl(v);
      if (safeUrl && safeUrl.length <= 260) {
        out[k] = safeUrl.replace(/\/+$/, '');
        count += 1;
      } else if (String(v || '').trim()) {
        warnings.push(`options.${k} 必须是无凭据的有效 HTTPS 链接（<=260 字符），已忽略`);
      }
      continue;
    }
    if (k === 'customSkinDir' || k === 'customSkinFilePath' || k === 'filePath' || k === 'customFilePath') {
      if (String(v || '').trim()) {
        warnings.push(`出于安全隔离限制，远程/口令控件包不允许携带本机路径 options.${k}，已忽略`);
      }
      continue;
    }
    if (k === 'volumeScale') {
      const n = Number(v);
      if (Number.isFinite(n)) {
        out[k] = Number(Math.max(0.1, Math.min(1.5, n)).toFixed(2));
        count += 1;
      }
      continue;
    }
    if (typeof v === 'boolean') {
      out[k] = v;
      count += 1;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = Math.max(-10000, Math.min(10000, v));
      count += 1;
    } else if (typeof v === 'string') {
      out[k] = v.replace(/[\r\n\t\0]/g, ' ').trim().slice(0, 120);
      count += 1;
    }
  }
  return out;
}

/**
 * Sanitize & normalize a full 17-slot selection map (defaults invalid/missing to `'native'`).
 * @param {any} rawSlots
 * @returns {Record<string, string>}
 */
function sanitizeWidgetSlots(rawSlots) {
  const src = rawSlots && typeof rawSlots === 'object' && !Array.isArray(rawSlots) ? rawSlots : {};
  const out = {};
  for (const slotMeta of WIDGET_SLOT_CATALOG) {
    let val = typeof src[slotMeta.id] === 'string' ? src[slotMeta.id].trim().toLowerCase() : '';
    if (slotMeta.id === 'telemetry-deck' && val && val !== 'native') {
      val = normalizeTelemetryDeckPackId(val);
    }
    if (!val || val === 'native' || !WIDGET_ID_RE.test(val)) {
      out[slotMeta.id] = 'native';
    } else {
      out[slotMeta.id] = val;
    }
  }
  return out;
}

/**
 * Validate & sanitize a single-widget pack JSON (Schema v1).
 * @param {any} rawPack
 * @param {{ allowOfficial?: boolean }} [options]
 * @returns {{ ok: boolean, pack?: any, warnings?: string[], error?: string }}
 */
function sanitizeWidgetPack(rawPack, options = {}) {
  const { allowOfficial = false } = options;
  if (!rawPack || typeof rawPack !== 'object' || Array.isArray(rawPack)) {
    return { ok: false, error: '控件包必须是合法 JSON 对象' };
  }

  const schemaVer = rawPack.schemaVersion === undefined ? 1 : Number(rawPack.schemaVersion);
  if (schemaVer !== 1) {
    return { ok: false, error: `不支持的 schemaVersion: ${rawPack.schemaVersion}（当前仅支持 1）` };
  }

  if (rawPack.kind && String(rawPack.kind) !== 'widget-pack') {
    return { ok: false, error: `不支持的包类型 kind: ${rawPack.kind}（应为 widget-pack）` };
  }

  const slot = String(rawPack.slot || '').trim().toLowerCase();
  const slotMeta = WIDGET_SLOT_MAP.get(slot);
  if (!slotMeta) {
    return { ok: false, error: `未知控件槽位 slot: ${rawPack.slot || '(空)'}，仅支持 ${[...ALLOWED_WIDGET_SLOTS].join(' / ')}` };
  }

  let id = String(rawPack.id || '').trim().toLowerCase();
  if (!WIDGET_ID_RE.test(id) || id === 'native') {
    return { ok: false, error: '控件包 ID 须为 2~56 位小写字母、数字或连字符，且不可为 native' };
  }
  const isReservedOfficial = OFFICIAL_BUILTIN_WIDGET_IDS.has(id) || TELEMETRY_DECK_LEGACY_OFFICIAL_IDS.has(id);
  if (!allowOfficial && isReservedOfficial) {
    return { ok: false, error: `${id} 为官方保留控件包 ID，请更换自定义 ID` };
  }
  if (allowOfficial && slot === 'telemetry-deck') {
    id = normalizeTelemetryDeckPackId(id);
  }

  const name = String(rawPack.name || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 64);
  if (!name) {
    return { ok: false, error: '控件包缺少有效的 name 名称' };
  }

  const warnings = [];
  const scheme = ALLOWED_SCHEMES.has(rawPack.scheme) ? rawPack.scheme : 'auto';
  const rawRenderer = String(rawPack.renderer || '').trim().toLowerCase();
  const resolvedRawRenderer = slot === 'telemetry-deck' ? normalizeTelemetryDeckRenderer(rawRenderer) : rawRenderer;
  const defaultRenderer = slotMeta.allowedRenderers[0] || 'custom-css';
  let renderer = defaultRenderer;
  if (resolvedRawRenderer) {
    if (slotMeta.allowedRenderers.includes(resolvedRawRenderer) && resolvedRawRenderer !== 'native') {
      renderer = resolvedRawRenderer;
    } else {
      warnings.push(`未识别的 renderer "${rawRenderer}"，已安全回退为 ${defaultRenderer}`);
    }
  }

  let authorName = 'Antigravity-tools';
  let authorUrl = '';
  if (typeof rawPack.author === 'string') {
    authorName = rawPack.author.trim().slice(0, 48) || 'Community';
  } else if (rawPack.author && typeof rawPack.author === 'object') {
    authorName = String(rawPack.author.name || '').trim().slice(0, 48) || 'Community';
    if (rawPack.author.url) {
      authorUrl = sanitizeHttpsUrl(rawPack.author.url);
      if (!authorUrl) warnings.push('author.url 非有效 HTTPS 链接，已忽略');
    }
  }

  const tags = Array.isArray(rawPack.tags)
    ? rawPack.tags.map((t) => String(t || '').trim().slice(0, 20)).filter(Boolean).slice(0, 6)
    : [];

  const swatches = Array.isArray(rawPack.swatches)
    ? rawPack.swatches.map((c) => String(c || '').trim()).filter((c) => SAFE_COLOR_RE.test(c)).slice(0, 5)
    : [];

  const tokens = {};
  if (rawPack.tokens && typeof rawPack.tokens === 'object' && !Array.isArray(rawPack.tokens)) {
    for (const [k, v] of Object.entries(rawPack.tokens)) {
      if (!TOKEN_KEY_RE.test(k)) {
        warnings.push(`已跳过非法 CSS 变量名: ${k}`);
        continue;
      }
      if (!isSafeTokenOrCssValue(String(v ?? ''))) {
        warnings.push(`已拦截不安全的变量值: ${k}`);
        continue;
      }
      tokens[k] = String(v).trim();
    }
  }

  const cssRes = sanitizeCustomCss(rawPack.customCss || '');
  const darkCssRes = sanitizeCustomCss(rawPack.darkCss || '');
  const lightCssRes = sanitizeCustomCss(rawPack.lightCss || '');
  warnings.push(...cssRes.warnings, ...darkCssRes.warnings, ...lightCssRes.warnings);

  const homepage = rawPack.homepage ? sanitizeHttpsUrl(rawPack.homepage) : '';
  if (rawPack.homepage && !homepage) {
    warnings.push('homepage 非有效 HTTPS 链接，已忽略');
  }

  const pack = {
    schemaVersion: 1,
    kind: 'widget-pack',
    id,
    slot,
    name,
    version: String(rawPack.version || '1.0.0').trim().slice(0, 24) || '1.0.0',
    scheme,
    renderer,
    ...(allowOfficial && rawPack.builtin ? { builtin: true } : {}),
    ...(allowOfficial && rawPack.official ? { official: true } : {}),
    author: {
      name: authorName,
      ...(authorUrl ? { url: authorUrl } : {}),
    },
    license: String(rawPack.license || 'MIT').trim().slice(0, 32) || 'MIT',
    description: String(rawPack.description || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 240),
    tags,
    swatches: swatches.length > 0 ? swatches : ['#8B5CF6', '#38BDF8', '#EC4899'],
    tokens,
    customCss: cssRes.css,
    darkCss: darkCssRes.css,
    lightCss: lightCssRes.css,
    options: sanitizeSafeOptions(rawPack.options, warnings),
    ...(homepage ? { homepage } : {}),
  };

  return { ok: true, pack, warnings };
}

/**
 * Encode a single widget pack into `GWIDGET1:...` (or `AGYW1:...`) share code.
 * @param {any} rawPack
 * @param {{ prefix?: 'GWIDGET1:'|'AGYW1:' }} [options]
 */
function encodeWidgetShareCode(rawPack, options = {}) {
  const prefix = options.prefix === 'AGYW1:' ? 'AGYW1:' : WIDGET_SHARE_PREFIX;
  const rawId = String(rawPack?.id || '').trim().toLowerCase();
  const isOfficialInput = Boolean(
    rawPack && (OFFICIAL_BUILTIN_WIDGET_IDS.has(rawId) || TELEMETRY_DECK_LEGACY_OFFICIAL_IDS.has(rawId)),
  );
  const normalizedIdForRemix = rawPack?.slot === 'telemetry-deck'
    ? normalizeTelemetryDeckPackId(rawId)
    : rawId;
  const res = sanitizeWidgetPack(
    isOfficialInput
      ? { ...rawPack, id: `${String(normalizedIdForRemix).replace(/^official-/, 'remix-')}`, builtin: false, official: false }
      : rawPack,
    { allowOfficial: false },
  );
  if (!res.ok) return { ok: false, error: res.error };

  const p = res.pack;
  const compact = {
    schemaVersion: 1,
    kind: 'widget-pack',
    id: p.id,
    slot: p.slot,
    name: p.name,
    version: p.version,
    scheme: p.scheme,
    renderer: p.renderer,
    author: p.author,
  };
  if (p.description) compact.description = p.description;
  if (p.tags.length > 0) compact.tags = p.tags;
  if (p.swatches.length > 0) compact.swatches = p.swatches;
  if (Object.keys(p.tokens).length > 0) compact.tokens = p.tokens;
  if (p.customCss) compact.customCss = p.customCss;
  if (p.darkCss) compact.darkCss = p.darkCss;
  if (p.lightCss) compact.lightCss = p.lightCss;
  if (Object.keys(p.options).length > 0) compact.options = p.options;

  const compressed = deflateRawSync(Buffer.from(JSON.stringify(compact), 'utf8'), { level: 9 }).toString('base64url');
  const shareCode = `${prefix}${compressed}`;
  const slotLabel = WIDGET_SLOT_MAP.get(p.slot)?.label || p.slot;
  const shareText = `🧩 分享一个 Antigravity-tools「${slotLabel}」控件「${p.name}」！复制整段到「主控台 → 🧩 17 槽位控件商店 → 口令导入」即可 1 秒装上：\n${shareCode}`;

  return { ok: true, shareCode, shareText, pack: p };
}

/**
 * Decode & sanitize `GWIDGET1:...` or `AGYW1:...` share code.
 * @param {string} rawInput
 * @returns {{ ok: boolean, pack?: any, warnings?: string[], error?: string }}
 */
function decodeWidgetShareCode(rawInput) {
  const input = String(rawInput || '').trim();
  const matched = input.match(WIDGET_SHARE_RE);
  if (!matched) {
    return { ok: false, error: '未识别到有效的控件包口令（应包含 GWIDGET1: 或 AGYW1: 开头字符）' };
  }

  let jsonText = '';
  try {
    const rawBuf = Buffer.from(matched[1], 'base64url');
    const inflated = inflateRawSync(rawBuf, { maxOutputLength: MAX_SHARE_INFLATE_BYTES });
    jsonText = inflated.toString('utf8');
  } catch {
    return { ok: false, error: '控件包口令已损坏、超限或被截断，请重新完整复制整段口令' };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: '控件包口令解析失败：JSON 格式无效' };
  }

  return sanitizeWidgetPack(parsed, { allowOfficial: false });
}

function resolveWidgetPacksDir(customDir) {
  if (customDir) return path.resolve(customDir);
  return path.join(os.homedir(), '.antigravity-tools', 'installed-widgets');
}

/**
 * Compile sanitized tokens & CSS across all active non-native widget packs (guaranteed 0 `:has()`).
 * @param {Record<string, any>} activePacks
 * @param {'dark'|'light'} [scheme='dark']
 * @returns {string}
 */
function compileActiveWidgetCss(activePacks = {}, scheme = 'dark') {
  const tokenDecls = [];
  const cssBlocks = [];
  const isDark = scheme !== 'light';

  for (const slotMeta of WIDGET_SLOT_CATALOG) {
    const pack = activePacks?.[slotMeta.id];
    if (!pack || pack.renderer === 'native' || pack.id === 'native') continue;

    if (pack.tokens && typeof pack.tokens === 'object') {
      for (const [k, v] of Object.entries(pack.tokens)) {
        if (TOKEN_KEY_RE.test(k) && isSafeTokenOrCssValue(String(v ?? ''))) {
          tokenDecls.push(`${k}: ${String(v).trim()};`);
        }
      }
    }
    if (pack.customCss) {
      const safe = sanitizeCustomCss(pack.customCss);
      if (safe.css) cssBlocks.push(`/* slot:${slotMeta.id} pack:${pack.id} */\n${safe.css}`);
    }
    const modeCss = isDark ? pack.darkCss : pack.lightCss;
    if (modeCss) {
      const safeMode = sanitizeCustomCss(modeCss);
      if (safeMode.css) cssBlocks.push(safeMode.css);
    }
  }

  const out = [];
  if (tokenDecls.length > 0) {
    out.push(`:root {\n  ${tokenDecls.join('\n  ')}\n}`);
  }
  if (cssBlocks.length > 0) {
    out.push(cssBlocks.join('\n'));
  }
  return out.join('\n');
}

/**
 * Create 17-slot widget pack manager (offline-first + optional remote registry fetch).
 * @param {{ widgetsDir?: string, registryPath?: string, remoteRegistryUrl?: string, fetchImpl?: Function, disableNetwork?: boolean }} [options]
 */
function createWidgetPackManager(options = {}) {
  const widgetsDir = resolveWidgetPacksDir(options.widgetsDir);
  const registryPath = options.registryPath ? path.resolve(options.registryPath) : DEFAULT_BUNDLED_WIDGET_REGISTRY_PATH;
  const remoteRegistryUrl = options.remoteRegistryUrl || '';
  const fetchFn = options.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  const disableNetwork = options.disableNetwork !== false;

  let remoteCache = {
    fetchedAt: 0,
    widgets: null,
    source: 'bundled',
  };

  function loadBundledRegistry() {
    if (!existsSync(registryPath)) return [];
    try {
      const raw = JSON.parse(readFileSync(registryPath, 'utf8'));
      const list = Array.isArray(raw?.widgets) ? raw.widgets : [];
      const out = [];
      for (const item of list) {
        const res = sanitizeWidgetPack(item, { allowOfficial: true });
        if (res.ok) out.push(res.pack);
      }
      return out;
    } catch {
      return [];
    }
  }

  function listInstalled() {
    if (!existsSync(widgetsDir)) return [];
    const out = [];
    for (const fileName of readdirSync(widgetsDir)) {
      if (!fileName.endsWith('.json')) continue;
      const fullPath = path.join(widgetsDir, fileName);
      try {
        const raw = JSON.parse(readFileSync(fullPath, 'utf8'));
        const res = sanitizeWidgetPack(raw, { allowOfficial: false });
        if (res.ok) {
          out.push({ ...res.pack, installed: true, source: 'local' });
        }
      } catch {
        continue;
      }
    }
    return out;
  }

  function mergeLists(bundled, baseList, installedList, sourceLabel) {
    const installedMap = new Map(installedList.map((p) => [p.id, p]));
    const mergedMap = new Map();
    const bundledOfficialIds = new Set(
      bundled.filter((item) => OFFICIAL_BUILTIN_WIDGET_IDS.has(item.id)).map((item) => item.id),
    );
    for (const item of [...bundled, ...baseList]) {
      if (mergedMap.has(item.id) && bundledOfficialIds.has(item.id)) continue;
      const isOfficial = OFFICIAL_BUILTIN_WIDGET_IDS.has(item.id);
      const installedLocal = installedMap.get(item.id);
      mergedMap.set(item.id, {
        ...(installedLocal || item),
        official: Boolean(item.official || isOfficial),
        builtin: Boolean(item.builtin || isOfficial),
        installed: Boolean(isOfficial || installedLocal),
        inRegistry: true,
        source: isOfficial ? 'official' : (installedLocal ? 'installed' : sourceLabel),
      });
    }
    for (const localItem of installedList) {
      if (!mergedMap.has(localItem.id)) {
        mergedMap.set(localItem.id, {
          ...localItem,
          official: false,
          builtin: false,
          installed: true,
          inRegistry: false,
          source: 'local',
        });
      }
    }
    return [...mergedMap.values()];
  }

  function listAllSync() {
    const bundled = loadBundledRegistry();
    const installed = listInstalled();
    return mergeLists(bundled, bundled, installed, 'bundled');
  }

  async function getWidgetRegistry({ forceRefresh = false } = {}) {
    const bundled = loadBundledRegistry();
    const now = Date.now();
    let remoteWidgets = null;
    let source = 'bundled';

    if (!disableNetwork && fetchFn && remoteRegistryUrl) {
      const fresh = !forceRefresh && remoteCache.widgets && (now - remoteCache.fetchedAt < REGISTRY_CACHE_TTL_MS);
      if (fresh) {
        remoteWidgets = remoteCache.widgets;
        source = 'github-cache';
      } else {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3800);
        try {
          const resp = await fetchFn(remoteRegistryUrl, {
            signal: ctrl.signal,
            headers: {
              Accept: 'application/json',
              'User-Agent': `${BRAND_ENGINE_NAME}/${BRAND_ENGINE_VERSION}`,
            },
          });
          if (resp.ok) {
            const text = await resp.text();
            if (Buffer.byteLength(text, 'utf8') <= MAX_REMOTE_JSON_BYTES * 2) {
              const parsed = JSON.parse(text);
              const rawList = Array.isArray(parsed?.widgets) ? parsed.widgets : [];
              const validated = [];
              for (const item of rawList) {
                const res = sanitizeWidgetPack(item, { allowOfficial: true });
                if (res.ok) validated.push(res.pack);
              }
              if (validated.length > 0) {
                remoteWidgets = validated;
                source = 'github-live';
                remoteCache = { fetchedAt: now, widgets: validated, source };
              }
            }
          }
        } catch {
          if (remoteCache.widgets) {
            remoteWidgets = remoteCache.widgets;
            source = 'github-stale-cache';
          }
        } finally {
          clearTimeout(timer);
        }
      }
    }

    const installedList = listInstalled();
    return {
      ok: true,
      source,
      slots: WIDGET_SLOT_CATALOG,
      registry: mergeLists(bundled, remoteWidgets || bundled, installedList, source),
      installed: installedList,
    };
  }

  function getPackById(packId) {
    const rawId = String(packId || '').trim().toLowerCase();
    if (!rawId || rawId === 'native') return null;
    const id = TELEMETRY_DECK_LEGACY_PACK_ALIASES[rawId] || rawId;
    const localHit = listInstalled().find((p) => p.id === id || p.id === rawId);
    if (localHit) return localHit;
    const bundledHit = loadBundledRegistry().find((p) => p.id === id);
    if (bundledHit) return { ...bundledHit, installed: Boolean(bundledHit.builtin), source: bundledHit.builtin ? 'official' : 'bundled' };
    if (Array.isArray(remoteCache.widgets)) {
      const remoteHit = remoteCache.widgets.find((p) => p.id === id);
      if (remoteHit) return { ...remoteHit, installed: false, source: remoteCache.source };
    }
    return null;
  }

  function installPack(rawPack) {
    const res = sanitizeWidgetPack(rawPack, { allowOfficial: false });
    if (!res.ok) return res;
    const targetPath = path.join(widgetsDir, `${res.pack.id}.json`);
    writeAtomicUtf8(targetPath, `${JSON.stringify(res.pack, null, 2)}\n`);
    return {
      ok: true,
      pack: { ...res.pack, installed: true, source: 'local' },
      warnings: res.warnings || [],
    };
  }

  async function installFromUrl(rawUrl) {
    if (disableNetwork || !fetchFn) {
      return { ok: false, error: '当前处于离线模式或 fetch 不可用，无法拉取远端控件包' };
    }
    const norm = normalizeRemoteThemeUrl(rawUrl);
    if (!norm.ok) return norm;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const resp = await fetchFn(norm.url, {
        signal: ctrl.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': `${BRAND_ENGINE_NAME}/${BRAND_ENGINE_VERSION}`,
        },
      });
      if (!resp.ok) {
        return { ok: false, error: `拉取远端控件包失败（HTTP ${resp.status}）` };
      }
      const text = await resp.text();
      if (Buffer.byteLength(text, 'utf8') > MAX_REMOTE_JSON_BYTES) {
        return { ok: false, error: `控件包体积超过 ${Math.round(MAX_REMOTE_JSON_BYTES / 1024)}KB 安全上限` };
      }
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        return { ok: false, error: '远端返回内容不是合法 JSON' };
      }
      return installPack(parsed);
    } catch (err) {
      return { ok: false, error: `拉取远端控件包异常：${err?.message || String(err)}` };
    } finally {
      clearTimeout(timer);
    }
  }

  function uninstallPack(packId) {
    const id = String(packId || '').trim().toLowerCase();
    if (!WIDGET_ID_RE.test(id)) {
      return { ok: false, error: '无效的控件包 ID' };
    }
    if (OFFICIAL_BUILTIN_WIDGET_IDS.has(id) || TELEMETRY_DECK_LEGACY_OFFICIAL_IDS.has(id)) {
      return { ok: false, error: '官方内置控件包不可卸载（可直接切换为原生或其他包）' };
    }
    const targetPath = path.join(widgetsDir, `${id}.json`);
    if (existsSync(targetPath)) {
      rmSync(targetPath, { force: true });
    }
    return { ok: true, id };
  }

  /**
   * Expand persisted `widgetSlots` into resolved pack objects for runtime injection.
   * Unspecified / native slots resolve cleanly to `{ id: 'native', renderer: 'native', ... }`.
   * @param {Record<string, string>} widgetSlots
   * @param {{ useCatalogDefaults?: boolean }} [opts]
   * @returns {Record<string, any>}
   */
  function resolveActiveWidgetPacks(widgetSlots = {}, opts = {}) {
    const out = {};
    const useDefaults = Boolean(opts.useCatalogDefaults);
    for (const slotMeta of WIDGET_SLOT_CATALOG) {
      const rawVal = widgetSlots?.[slotMeta.id];
      const rawActiveId = typeof rawVal === 'string' && rawVal.trim()
        ? rawVal.trim().toLowerCase()
        : (useDefaults ? slotMeta.defaultPackId : 'native');
      const activeId = slotMeta.id === 'telemetry-deck'
        ? normalizeTelemetryDeckPackId(rawActiveId)
        : rawActiveId;
      if (!activeId || activeId === 'native') {
        out[slotMeta.id] = { id: 'native', slot: slotMeta.id, renderer: 'native', tokens: {}, customCss: '', darkCss: '', lightCss: '', options: {} };
        continue;
      }
      const found = getPackById(activeId) || (useDefaults ? getPackById(slotMeta.defaultPackId) : null);
      if (found && found.slot === slotMeta.id) {
        out[slotMeta.id] = found;
      } else {
        out[slotMeta.id] = { id: 'native', slot: slotMeta.id, renderer: 'native', tokens: {}, customCss: '', darkCss: '', lightCss: '', options: {} };
      }
    }
    return out;
  }

  return {
    widgetsDir,
    registryPath,
    slots: WIDGET_SLOT_CATALOG,
    getWidgetRegistry,
    listInstalled,
    listAllSync,
    getPackById,
    installPack,
    installFromUrl,
    uninstallPack,
    resolveActiveWidgetPacks,
    encodeWidgetShareCode,
    decodeWidgetShareCode,
  };
}

module.exports = {
  WIDGET_SLOT_CATALOG,
  WIDGET_SLOT_MAP,
  ALLOWED_WIDGET_SLOTS,
  DEFAULT_WIDGET_SLOTS,
  NATIVE_WIDGET_SLOTS,
  OFFICIAL_BUILTIN_WIDGET_IDS,
  TELEMETRY_DECK_LEGACY_PACK_ALIASES,
  TELEMETRY_DECK_LEGACY_RENDERER_ALIASES,
  normalizeTelemetryDeckPackId,
  normalizeTelemetryDeckRenderer,
  REASONING_PACK_TO_LEGACY_STYLE,
  LEGACY_STYLE_TO_REASONING_PACK,
  NAV_PACK_TO_LEGACY_STYLE,
  LEGACY_STYLE_TO_NAV_PACK,
  CHARACTER_SKIN_PACK_TO_ID,
  CHARACTER_SKIN_ID_TO_PACK,
  WALLPAPER_PACK_TO_MODE,
  WALLPAPER_MODE_TO_PACK,
  ATMOSPHERE_PACK_TO_PRESET,
  PRESET_TO_ATMOSPHERE_PACK,
  sanitizeWidgetSlots,
  sanitizeWidgetPack,
  encodeWidgetShareCode,
  decodeWidgetShareCode,
  resolveWidgetPacksDir,
  compileActiveWidgetCss,
  createWidgetPackManager,
};
