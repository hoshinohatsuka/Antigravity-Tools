/**
 * @file Open theme pack engine & community theme store (zero external dependencies, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/theme/theme-store.mjs:1-685) under the MIT License.
 * Supports both `AGY1:` and `GHIVE1:` share codes, strips unsafe CSS + `:has()` selectors,
 * defaults remote network fetch to disabled unless opted in, and provides synchronous listing
 * for src-hub snapshot hydration.
 */

const fs = require('node:fs');
const { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } = fs;
const os = require('node:os');
const path = require('node:path');
const { deflateRawSync, inflateRawSync } = require('node:zlib');
const { sanitizeThemeControls, compileControlsToCss } = require('./theme-controls.cjs');

const BRAND_REPO_URL = 'https://github.com/hoshinohatsuka/Antigravity-Tools';
const BRAND_ENGINE_NAME = 'Antigravity-tools';
const BRAND_ENGINE_VERSION = '0.7.4';
const DEFAULT_BUNDLED_REGISTRY_PATH = path.resolve(__dirname, '../../assets/registries/themes.json');

const PACK_ID_RE = /^[a-z0-9][a-z0-9-]{1,47}$/;
const OFFICIAL_BUILTIN_IDS = new Set(['official-gemineko', 'official-carbon-obsidian']);
const TOKEN_KEY_RE = /^--[a-zA-Z0-9-]{1,48}$/;
const SAFE_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*[\d.\s,%\/]+\)|hsla?\(\s*[\d.\s,%deg\/]+\))$/;
const ALLOWED_SCHEMES = new Set(['light', 'dark', 'auto']);
const ALLOWED_THEME_PRESETS = new Set([
  'auto',
  'nebula-day',
  'cream-paper',
  'starry-night',
  'carbon-obsidian',
  'neon-cream',
  'star-twilight',
  'amber-stage',
  'berry-milk',
  'red-alert',
  'cyber-cyan',
]);
const ALLOWED_THEME_INTENSITIES = new Set(['optical-neko', 'vivid', 'minimal']);
const ALLOWED_REMOTE_HOSTS = new Set([
  'raw.githubusercontent.com',
  'gist.githubusercontent.com',
  'github.com',
]);
const ALLOWED_LOOPBACK_HOSTS = new Set([
  '127.0.0.1',
  'localhost',
  '::1',
  '[::1]',
]);

function isAllowedCssAssetUrl(rawUrl) {
  let u;
  try {
    u = new URL(String(rawUrl || '').trim());
  } catch {
    return false;
  }
  if (u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  if (u.protocol === 'https:') {
    return ALLOWED_REMOTE_HOSTS.has(host) || ALLOWED_LOOPBACK_HOSTS.has(host);
  }
  if (u.protocol === 'http:') {
    return ALLOWED_LOOPBACK_HOSTS.has(host);
  }
  return false;
}

const MAX_CUSTOM_CSS_LEN = 12_288;
const MAX_REMOTE_JSON_BYTES = 256 * 1024;
const REGISTRY_CACHE_TTL_MS = 6 * 3600 * 1000;
const SHARE_CODE_PREFIX_DEFAULT = 'AGY1:';
const SHARE_CODE_RE = /(?:AGY1|GHIVE1):([A-Za-z0-9_-]{16,16000})/;
const MAX_SHARE_INFLATE_BYTES = 64 * 1024;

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

function isSafeTokenOrCssValue(val) {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  if (!s || s.length > 360) return false;
  if (/[;{}]/.test(s)) return false;
  if (/(?:<\/style|javascript:|expression\s*\(|@import|behavior\s*:|-moz-binding|data-has-browser-hole|:has\s*\()/i.test(s)) {
    return false;
  }
  const urlMatches = s.match(/url\s*\([^)]*\)/gi) || [];
  for (const m of urlMatches) {
    if (!/^url\s*\(\s*['"]?https:\/\//i.test(m)) return false;
  }
  return true;
}

/**
 * Strip balanced `:has(...)` blocks/tokens while keeping surrounding rules safe (0 `:has()` invariant).
 */
function stripHasPseudoSelectors(cssText) {
  const src = String(cssText || '');
  if (!/:has\s*\(/i.test(src)) return { css: src, stripped: false };
  // Replace complete rule blocks containing `:has(` first, then any leftover `:has(...)` tokens.
  let stripped = false;
  const cleanedRules = src.replace(/[^{}]*:has\s*\([^{}]*\)\s*\{[^}]*\}/gi, () => {
    stripped = true;
    return '';
  });
  const finalCss = cleanedRules.replace(/:has\s*\([^)]*\)/gi, () => {
    stripped = true;
    return '[data-agy-has-stripped="1"]';
  });
  return { css: finalCss, stripped };
}

/**
 * Strict XSS, CSP, browser-hole & `:has()` sanitization for third-party customCss.
 * @param {string} rawCss
 * @returns {{ css: string, warnings: string[] }}
 */
function sanitizeCustomCss(rawCss) {
  const warnings = [];
  if (typeof rawCss !== 'string' || !rawCss.trim()) {
    return { css: '', warnings };
  }
  let css = rawCss.replace(/\0/g, '');
  if (css.length > MAX_CUSTOM_CSS_LEN) {
    css = css.slice(0, MAX_CUSTOM_CSS_LEN);
    warnings.push(`customCss 超过 ${MAX_CUSTOM_CSS_LEN} 字符限制，已安全截断`);
  }

  const rules = [
    { re: /@import\b[^;\n]*;?/gi, msg: '已拦截并移除 @import 规则', rep: '' },
    { re: /<\/style[^>]*>/gi, msg: '已拦截并移除 </style> 闭合标签', rep: '' },
    { re: /javascript\s*:/gi, msg: '已拦截 javascript: 伪协议', rep: 'blocked:' },
    { re: /expression\s*\([^)]*\)/gi, msg: '已拦截 IE expression() 动态脚本', rep: 'none' },
    { re: /(?:-moz-binding|behavior)\s*:[^;}\n]*;?/gi, msg: '已拦截行为绑定规则', rep: '' },
    { re: /\[[^\]]*data-has-browser-hole[^\]]*\][^{}]*\{[^}]*\}/gi, msg: '已拦截触及 browser-hole 透明窗格的选择器', rep: '' },
    { re: /data-has-browser-hole/gi, msg: '已移除敏感属性名 data-has-browser-hole', rep: 'data-agy-ignored' },
  ];

  for (const rule of rules) {
    if (rule.re.test(css)) {
      css = css.replace(rule.re, rule.rep);
      warnings.push(rule.msg);
    }
  }

  const hasRes = stripHasPseudoSelectors(css);
  if (hasRes.stripped) {
    css = hasRes.css;
    warnings.push('已移除破坏渲染性能的 :has() 选择器');
  }

  let strippedUrl = false;
  css = css.replace(/url\s*\(([^)]*)\)/gi, (_full, inner) => {
    const cleaned = String(inner || '').trim().replace(/^['"]|['"]$/g, '');
    if (isAllowedCssAssetUrl(cleaned)) {
      return `url("${new URL(cleaned).toString()}")`;
    }
    strippedUrl = true;
    return 'none';
  });
  if (strippedUrl) {
    warnings.push('已拦截非白名单域名或非 HTTPS 的 url() 资源引用');
  }

  return { css: css.trim(), warnings };
}

/**
 * Validate & sanitize a third-party theme pack JSON (Schema v1).
 * @param {any} rawPack
 * @param {{ allowOfficial?: boolean }} [options]
 * @returns {{ ok: boolean, pack?: any, warnings?: string[], error?: string }}
 */
function sanitizeThemePack(rawPack, options = {}) {
  const { allowOfficial = false } = options;
  if (!rawPack || typeof rawPack !== 'object' || Array.isArray(rawPack)) {
    return { ok: false, error: '主题包必须是合法 JSON 对象' };
  }

  const schemaVer = rawPack.schemaVersion === undefined ? 1 : Number(rawPack.schemaVersion);
  if (schemaVer !== 1) {
    return { ok: false, error: `不支持的 schemaVersion: ${rawPack.schemaVersion}（当前仅支持 1）` };
  }

  const id = String(rawPack.id || '').trim().toLowerCase();
  if (!PACK_ID_RE.test(id)) {
    return { ok: false, error: '主题 ID 须为 2~48 位小写字母、数字或连字符（如 kyoto-sakura-glass）' };
  }
  if (!allowOfficial && OFFICIAL_BUILTIN_IDS.has(id)) {
    return { ok: false, error: `${id} 为官方保留主题 ID，请更换自定义 ID` };
  }

  const name = String(rawPack.name || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 64);
  if (!name) {
    return { ok: false, error: '主题包缺少有效的 name 名称' };
  }

  const warnings = [];
  const scheme = ALLOWED_SCHEMES.has(rawPack.scheme) ? rawPack.scheme : 'auto';
  const rawIntensity = rawPack.themeIntensity === 'balanced' ? 'optical-neko' : rawPack.themeIntensity;
  const themeIntensity = ALLOWED_THEME_INTENSITIES.has(rawIntensity) ? rawIntensity : 'optical-neko';
  const basePreset = ALLOWED_THEME_PRESETS.has(rawPack.basePreset)
    ? rawPack.basePreset
    : (scheme === 'dark' ? 'carbon-obsidian' : scheme === 'light' ? 'nebula-day' : 'auto');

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
    ? rawPack.swatches.map((c) => String(c || '').trim()).filter((c) => SAFE_COLOR_RE.test(c)).slice(0, 6)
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

  const aurora = Array.isArray(rawPack.aurora)
    ? rawPack.aurora.map((c) => String(c || '').trim()).filter((c) => isSafeTokenOrCssValue(c)).slice(0, 3)
    : [];

  const rawAcc = rawPack.accent && typeof rawPack.accent === 'object' ? rawPack.accent : {};
  const accent = {};
  for (const key of ['primary', 'accent2', 'accent3', 'glow', 'gradient']) {
    if (typeof rawAcc[key] === 'string' && rawAcc[key].trim()) {
      if (isSafeTokenOrCssValue(rawAcc[key])) {
        accent[key] = rawAcc[key].trim();
      } else {
        warnings.push(`已拦截不安全的 accent.${key} 值`);
      }
    }
  }

  const cssRes = sanitizeCustomCss(rawPack.customCss || '');
  if (cssRes.warnings.length > 0) {
    warnings.push(...cssRes.warnings);
  }

  const ctrlRes = sanitizeThemeControls(rawPack.controls, isSafeTokenOrCssValue);
  if (ctrlRes.warnings.length > 0) {
    warnings.push(...ctrlRes.warnings);
  }

  const homepage = rawPack.homepage ? sanitizeHttpsUrl(rawPack.homepage) : '';
  if (rawPack.homepage && !homepage) {
    warnings.push('homepage 非有效 HTTPS 链接，已忽略');
  }

  const pack = {
    schemaVersion: 1,
    id,
    name,
    version: String(rawPack.version || '1.0.0').trim().slice(0, 24) || '1.0.0',
    scheme,
    ...(allowOfficial && rawPack.builtin ? { builtin: true } : {}),
    ...(allowOfficial && rawPack.official ? { official: true } : {}),
    author: {
      name: authorName,
      ...(authorUrl ? { url: authorUrl } : {}),
    },
    license: String(rawPack.license || 'MIT').trim().slice(0, 32) || 'MIT',
    description: String(rawPack.description || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 240),
    tags,
    swatches: swatches.length > 0
      ? swatches
      : [accent.primary || '#8B5CF6', accent.accent2 || '#EC4899', accent.accent3 || '#38BDF8', scheme === 'dark' ? '#0F101A' : '#FFFFFF'],
    basePreset,
    themeIntensity,
    tokens,
    aurora,
    accent,
    controls: ctrlRes.controls,
    customCss: cssRes.css,
    watermarkText: String(rawPack.watermarkText || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 48),
    ...(homepage ? { homepage } : {}),
  };

  return { ok: true, pack, warnings };
}

/**
 * Encode a sanitized theme pack into an `AGY1:...` (or `GHIVE1:...`) share code.
 * @param {any} rawPack
 * @param {{ prefix?: 'AGY1:'|'GHIVE1:' }} [options]
 * @returns {{ ok: boolean, shareCode?: string, shareText?: string, pack?: any, error?: string }}
 */
function encodeThemeShareCode(rawPack, options = {}) {
  const prefix = options.prefix === 'GHIVE1:' ? 'GHIVE1:' : SHARE_CODE_PREFIX_DEFAULT;
  const rawId = String(rawPack?.id || '').trim().toLowerCase();
  const isOfficial = OFFICIAL_BUILTIN_IDS.has(rawId);
  const res = sanitizeThemePack(
    isOfficial ? { ...rawPack, id: rawId.replace(/^official-/, 'remix-'), builtin: false, official: false } : rawPack,
    { allowOfficial: false },
  );
  if (!res.ok) return { ok: false, error: res.error };

  const p = res.pack;
  const compact = {
    schemaVersion: 1,
    id: p.id,
    name: p.name,
    version: p.version,
    scheme: p.scheme,
    author: p.author,
    basePreset: p.basePreset,
    themeIntensity: p.themeIntensity,
  };
  if (p.description) compact.description = p.description;
  if (Array.isArray(p.tags) && p.tags.length > 0) compact.tags = p.tags;
  if (Array.isArray(p.swatches) && p.swatches.length > 0) compact.swatches = p.swatches;
  if (p.tokens && Object.keys(p.tokens).length > 0) compact.tokens = p.tokens;
  if (Array.isArray(p.aurora) && p.aurora.length > 0) compact.aurora = p.aurora;
  if (p.accent && Object.keys(p.accent).length > 0) compact.accent = p.accent;
  if (p.controls && Object.keys(p.controls).length > 0) compact.controls = p.controls;
  if (p.customCss) compact.customCss = p.customCss;
  if (p.watermarkText) compact.watermarkText = p.watermarkText;

  const compressed = deflateRawSync(Buffer.from(JSON.stringify(compact), 'utf8'), { level: 9 }).toString('base64url');
  const shareCode = `${prefix}${compressed}`;
  const shareText = `✨ 分享 Antigravity-tools 主题皮肤「${p.name}」！复制整段到「主控台 → 17 槽位控件商店 → 口令导入」即可 1 秒换上：\n${shareCode}`;

  return {
    ok: true,
    shareCode,
    shareText,
    pack: p,
  };
}

/**
 * Decode and sanitize an `AGY1:` or `GHIVE1:` theme share code.
 * @param {string} rawInput
 * @returns {{ ok: boolean, pack?: any, warnings?: string[], error?: string }}
 */
function decodeThemeShareCode(rawInput) {
  const input = String(rawInput || '').trim();
  const matched = input.match(SHARE_CODE_RE);
  if (!matched) {
    return { ok: false, error: '未识别到有效的主题皮肤口令（应包含 AGY1: 或 GHIVE1: 开头字符）' };
  }

  let jsonText = '';
  try {
    const rawBuf = Buffer.from(matched[1], 'base64url');
    const inflated = inflateRawSync(rawBuf, { maxOutputLength: MAX_SHARE_INFLATE_BYTES });
    jsonText = inflated.toString('utf8');
  } catch {
    return { ok: false, error: '皮肤口令已损坏、超限或被截断，请重新完整复制整段口令' };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: '皮肤口令解析失败：数据格式无效' };
  }

  return sanitizeThemePack(parsed, { allowOfficial: false });
}

/**
 * Validate remote theme JSON URL (HTTPS + GitHub/Gist Raw whitelist only).
 * @param {string} rawUrl
 * @returns {{ ok: boolean, url?: string, error?: string }}
 */
function normalizeRemoteThemeUrl(rawUrl) {
  const input = String(rawUrl || '').trim();
  if (!input) {
    return { ok: false, error: '请输入主题包 GitHub Raw JSON URL' };
  }
  let u;
  try {
    u = new URL(input);
  } catch {
    return { ok: false, error: 'URL 格式无效' };
  }
  if (u.protocol !== 'https:') {
    return { ok: false, error: '安全限制：仅允许 HTTPS 协议的主题链接' };
  }
  if (u.username || u.password || (u.port && u.port !== '443')) {
    return { ok: false, error: '安全限制：禁止携带认证信息或非标准端口' };
  }
  const host = u.hostname.toLowerCase();
  if (!ALLOWED_REMOTE_HOSTS.has(host)) {
    return { ok: false, error: `安全限制：仅允许 raw.githubusercontent.com、gist.githubusercontent.com 或 github.com，拒绝 ${host}` };
  }
  if (host === 'github.com') {
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length >= 5 && parts[2] === 'blob') {
      const [owner, repo, , branch, ...rest] = parts;
      return {
        ok: true,
        url: `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${rest.join('/')}`,
      };
    }
    return { ok: false, error: 'github.com 链接须指向具体的 /blob/<branch>/<file>.json 文件' };
  }
  return { ok: true, url: u.toString() };
}

function resolveThemePacksDir(customDir) {
  if (customDir) return path.resolve(customDir);
  return path.join(os.homedir(), '.antigravity-tools', 'installed-themes');
}

/**
 * Create theme pack manager (supports offline-first bundled + local packs & optional remote fetch).
 * @param {{ packsDir?: string, registryPath?: string, remoteRegistryUrl?: string, fetchImpl?: Function, disableNetwork?: boolean }} [options]
 */
function createThemePackManager(options = {}) {
  const packsDir = resolveThemePacksDir(options.packsDir);
  const registryPath = options.registryPath ? path.resolve(options.registryPath) : DEFAULT_BUNDLED_REGISTRY_PATH;
  const remoteRegistryUrl = options.remoteRegistryUrl || '';
  const fetchFn = options.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  const disableNetwork = options.disableNetwork !== false;

  let remoteRegistryCache = {
    fetchedAt: 0,
    themes: null,
    source: 'bundled',
  };

  function loadBundledRegistry() {
    if (!existsSync(registryPath)) return [];
    try {
      const raw = JSON.parse(readFileSync(registryPath, 'utf8'));
      const list = Array.isArray(raw?.themes) ? raw.themes : [];
      const out = [];
      for (const item of list) {
        const res = sanitizeThemePack(item, { allowOfficial: true });
        if (res.ok) out.push(res.pack);
      }
      return out;
    } catch {
      return [];
    }
  }

  function listInstalled() {
    if (!existsSync(packsDir)) return [];
    const out = [];
    for (const fileName of readdirSync(packsDir)) {
      if (!fileName.endsWith('.json')) continue;
      const fullPath = path.join(packsDir, fileName);
      try {
        const raw = JSON.parse(readFileSync(fullPath, 'utf8'));
        const res = sanitizeThemePack(raw, { allowOfficial: false });
        if (res.ok) {
          out.push({ ...res.pack, installed: true, source: 'local' });
        }
      } catch {
        continue;
      }
    }
    return out;
  }

  function mergeLists(baseList, installedList, sourceLabel) {
    const installedMap = new Map(installedList.map((p) => [p.id, p]));
    const mergedMap = new Map();
    for (const item of baseList) {
      const isOfficial = OFFICIAL_BUILTIN_IDS.has(item.id);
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
    return mergeLists(bundled, installed, 'bundled');
  }

  async function getCommunityRegistry({ forceRefresh = false } = {}) {
    const bundled = loadBundledRegistry();
    const now = Date.now();
    let remoteThemes = null;
    let source = 'bundled';

    if (!disableNetwork && fetchFn && remoteRegistryUrl) {
      const cacheFresh = !forceRefresh && remoteRegistryCache.themes && (now - remoteRegistryCache.fetchedAt < REGISTRY_CACHE_TTL_MS);
      if (cacheFresh) {
        remoteThemes = remoteRegistryCache.themes;
        source = 'github-cache';
      } else {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4000);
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
              const rawList = Array.isArray(parsed?.themes) ? parsed.themes : [];
              const validated = [];
              for (const item of rawList) {
                const res = sanitizeThemePack(item, { allowOfficial: true });
                if (res.ok) validated.push(res.pack);
              }
              if (validated.length > 0) {
                remoteThemes = validated;
                source = 'github-live';
                remoteRegistryCache = { fetchedAt: now, themes: validated, source };
              }
            }
          }
        } catch {
          if (remoteRegistryCache.themes) {
            remoteThemes = remoteRegistryCache.themes;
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
      registry: mergeLists(remoteThemes || bundled, installedList, source),
      installed: installedList,
    };
  }

  function getPackById(packId) {
    const id = String(packId || '').trim().toLowerCase();
    if (!id) return null;
    if (!OFFICIAL_BUILTIN_IDS.has(id) && PACK_ID_RE.test(id)) {
      const localPath = path.join(packsDir, `${id}.json`);
      if (existsSync(localPath)) {
        try {
          const parsed = JSON.parse(readFileSync(localPath, 'utf8'));
          const res = sanitizeThemePack(parsed, { allowOfficial: false });
          if (res.ok) return { ...res.pack, installed: true };
        } catch {}
      }
    }
    const cachedList = remoteRegistryCache.themes || [];
    const fromCache = cachedList.find((t) => t.id === id);
    if (fromCache) return fromCache;
    return loadBundledRegistry().find((t) => t.id === id) || null;
  }

  function installPack(rawPack) {
    const res = sanitizeThemePack(rawPack, { allowOfficial: false });
    if (!res.ok) return res;
    const targetPath = path.join(packsDir, `${res.pack.id}.json`);
    writeAtomicUtf8(targetPath, `${JSON.stringify(res.pack, null, 2)}\n`);
    return {
      ok: true,
      pack: { ...res.pack, installed: true, source: 'local' },
      warnings: res.warnings || [],
    };
  }

  async function installFromUrl(rawUrl) {
    const norm = normalizeRemoteThemeUrl(rawUrl);
    if (!norm.ok) return norm;
    if (disableNetwork || !fetchFn) {
      return { ok: false, error: '当前处于离线模式或 fetch 不可用，无法拉取远程主题包' };
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const resp = await fetchFn(norm.url, {
        signal: ctrl.signal,
        headers: {
          Accept: 'application/json, text/plain',
          'User-Agent': `${BRAND_ENGINE_NAME}/${BRAND_ENGINE_VERSION}`,
        },
      });
      if (!resp.ok) {
        return { ok: false, error: `拉取主题失败（HTTP ${resp.status}）` };
      }
      const text = await resp.text();
      if (Buffer.byteLength(text, 'utf8') > MAX_REMOTE_JSON_BYTES) {
        return { ok: false, error: '安全限制：远程主题 JSON 体积超过 256 KB 上限' };
      }
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        return { ok: false, error: '远程文件内容不是合法 JSON' };
      }
      const installed = installPack(parsed);
      if (!installed.ok) return installed;
      return { ...installed, fetchedUrl: norm.url };
    } catch (err) {
      return { ok: false, error: `拉取远程主题异常: ${err?.message || err}` };
    } finally {
      clearTimeout(timer);
    }
  }

  function uninstallPack(packId) {
    const id = String(packId || '').trim().toLowerCase();
    if (!PACK_ID_RE.test(id)) {
      return { ok: false, error: '非法的主题 ID' };
    }
    if (OFFICIAL_BUILTIN_IDS.has(id)) {
      return { ok: false, error: '官方内置主题不允许卸载' };
    }
    const targetPath = path.join(packsDir, `${id}.json`);
    if (!existsSync(targetPath)) {
      return { ok: false, error: `本地未安装主题 ${id}` };
    }
    rmSync(targetPath, { force: true });
    return { ok: true, id };
  }

  function compileThemePackCss(packId) {
    const p = getPackById(packId);
    if (!p) return '';
    const chunks = [];
    if (p.tokens && Object.keys(p.tokens).length > 0) {
      const decls = Object.entries(p.tokens)
        .filter(([k, v]) => TOKEN_KEY_RE.test(k) && isSafeTokenOrCssValue(String(v)))
        .map(([k, v]) => `${k}: ${String(v).trim()};`)
        .join(' ');
      if (decls) chunks.push(`:root { ${decls} }`);
    }
    if (p.controls && Object.keys(p.controls).length > 0) {
      const ctrlCss = compileControlsToCss(p.id, p.controls);
      if (ctrlCss) chunks.push(ctrlCss);
    }
    if (p.customCss) chunks.push(p.customCss);
    return chunks.join('\n');
  }

  function exportThemePack(currentConfig, meta = {}) {
    const cfg = currentConfig && typeof currentConfig === 'object' ? currentConfig : {};
    const rawId = String(meta.id || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    const id = PACK_ID_RE.test(rawId) && !OFFICIAL_BUILTIN_IDS.has(rawId)
      ? rawId
      : `my-agy-theme-${Date.now().toString(36).slice(-4)}`;

    const candidate = {
      schemaVersion: 1,
      id,
      name: String(meta.name || `${cfg.uiPreset || 'Dream'} 定制主题`).trim().slice(0, 64),
      version: String(meta.version || '1.0.0').trim().slice(0, 24) || '1.0.0',
      scheme: ALLOWED_SCHEMES.has(meta.scheme) ? meta.scheme : 'dark',
      author: {
        name: String(meta.authorName || 'Antigravity-tools').trim().slice(0, 48) || 'Community',
        ...(meta.authorUrl ? { url: meta.authorUrl } : {}),
      },
      license: String(meta.license || 'MIT').trim().slice(0, 32) || 'MIT',
      description: String(meta.description || '基于 Antigravity-tools 导出。').trim().slice(0, 240),
      tags: Array.isArray(meta.tags) && meta.tags.length > 0 ? meta.tags : ['社区创作'],
      basePreset: ALLOWED_THEME_PRESETS.has(cfg.preset) ? cfg.preset : 'auto',
      themeIntensity: ALLOWED_THEME_INTENSITIES.has(cfg.themeIntensity) ? cfg.themeIntensity : 'optical-neko',
      tokens: cfg.activeThemePack?.tokens || {},
      controls: meta.controls && typeof meta.controls === 'object'
        ? { ...(cfg.activeThemePack?.controls || {}), ...meta.controls }
        : (cfg.activeThemePack?.controls || {}),
      customCss: typeof meta.customCss === 'string' ? meta.customCss : (cfg.activeThemePack?.customCss || ''),
      watermarkText: String(meta.watermarkText || `${id} · Antigravity-tools`).slice(0, 48),
      homepage: BRAND_REPO_URL,
    };

    const res = sanitizeThemePack(candidate, { allowOfficial: false });
    if (!res.ok) return res;

    const exportedPack = {
      ...res.pack,
      engine: BRAND_ENGINE_NAME,
      engineVersion: BRAND_ENGINE_VERSION,
      engineUrl: BRAND_REPO_URL,
    };
    const encoded = encodeThemeShareCode(exportedPack);
    return {
      ok: true,
      pack: exportedPack,
      filename: `${exportedPack.id}.agy-theme.json`,
      shareCode: encoded.ok ? encoded.shareCode : '',
      shareText: encoded.ok ? encoded.shareText : '',
      warnings: res.warnings || [],
    };
  }

  return {
    packsDir,
    registryPath,
    loadBundledRegistry,
    listInstalled,
    listAllSync,
    getCommunityRegistry,
    getPackById,
    installPack,
    installFromUrl,
    uninstallPack,
    compileThemePackCss,
    exportThemePack,
  };
}

module.exports = {
  isSafeTokenOrCssValue,
  sanitizeCustomCss,
  sanitizeThemePack,
  encodeThemeShareCode,
  decodeThemeShareCode,
  normalizeRemoteThemeUrl,
  resolveThemePacksDir,
  createThemePackManager,
};
