/**
 * @file Loopback static media, isolated Gemineko assets & concurrency-capped SSE event bus.
 * SSE eviction, custom skin dir validation, sprite pack routing & runtime endpoint discovery adapted
 * from AEmbers/gemineko-hive (commit 119ed751, src/sidecar/server.mjs & src/theme/host-theme-config.mjs)
 * under the MIT License (Copyright (c) 2026 AEmbers).
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { buildBrowserDepletionModuleSource } = require('../../../shared/pulse-depletion.cjs');

const ALLOWED_SPRITE_PACKS = new Set(['heroic', 'holo']);
const ALLOWED_NAMED_SKINS = new Set(['crown', 'pajama', 'ultimate']);
const CUSTOM_SKIN_EXTS = ['.png', '.webp', '.gif', '.jpg', '.jpeg'];

function validateCustomSkinDir(rawPath) {
  const trimmed = String(rawPath || '').trim().replace(/^["']+|["']+$/g, '');
  if (!trimmed) {
    return { ok: false, path: '', error: '立绘皮肤目录路径为空' };
  }
  if (trimmed.startsWith('\\\\') || trimmed.startsWith('//')) {
    return { ok: false, path: '', error: '安全限制：拒绝 UNC 网络路径或设备路径' };
  }
  if (/[\0<>|?*]/.test(trimmed)) {
    return { ok: false, path: '', error: '目录路径包含非法字符' };
  }
  if (!path.isAbsolute(trimmed)) {
    return { ok: false, path: '', error: '自定义立绘目录必须使用本机绝对路径' };
  }
  const normalized = path.normalize(trimmed);
  const segs = normalized.split(/[\\/]+/).filter(Boolean).map((s) => s.toLowerCase());
  if (segs.includes('..')) {
    return { ok: false, path: '', error: '安全限制：禁止目录穿越路径' };
  }
  let real = normalized;
  try {
    if (!fs.existsSync(normalized)) {
      return { ok: false, path: '', error: '指定的立绘目录不存在' };
    }
    real = fs.realpathSync(normalized);
  } catch (err) {
    return { ok: false, path: '', error: err?.message || '无法访问立绘目录' };
  }
  const realLow = real.toLowerCase().replace(/\\/g, '/');
  const blockedPatterns = [
    '/.ssh/', '/.ssh',
    '/.aws/', '/.aws',
    '/.gnupg/', '/.gnupg',
    '/.kube/', '/.kube',
    '/.config/gcloud',
    '/.gemini/antigravity/',
    '/appdata/roaming/antigravity/',
    '/appdata/roaming/microsoft/protect',
    '/windows/system32/',
  ];
  if (blockedPatterns.some((pat) => realLow === pat || realLow.includes(pat) || realLow.endsWith(pat.replace(/\/$/, '')))) {
    return { ok: false, path: '', error: '安全限制：禁止读取受保护系统或凭据目录' };
  }
  try {
    const st = fs.statSync(real);
    if (!st.isDirectory()) {
      return { ok: false, path: '', error: '目标路径不是目录' };
    }
    return { ok: true, path: real };
  } catch (err) {
    return { ok: false, path: '', error: err?.message || '读取立绘目录元信息失败' };
  }
}

const SPRITE_MIMES = Object.freeze({
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
});

const AUDIO_MIMES = Object.freeze({
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.webm': 'audio/webm',
});

const VIDEO_MIMES = Object.freeze({
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
});

const H5_MIMES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.webp': 'image/webp',
});

const H5_CSP_HEADER = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src data:";
const H5_CSP_META =
  '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; script-src &apos;unsafe-inline&apos;; style-src &apos;unsafe-inline&apos;; img-src data: blob:; media-src data: blob:; connect-src data:">';
const H5_RELAY_SCRIPT =
  '<script>addEventListener("message",e=>{if(e.source===parent&&e.data?.type==="star-wallpaper-move")dispatchEvent(new MouseEvent("mousemove",{clientX:e.data.x,clientY:e.data.y}));});(()=>{const n=window.requestAnimationFrame.bind(window);let d=false;window.requestAnimationFrame=cb=>n(t=>{const r=cb(t);if(!d){d=true;window.requestAnimationFrame=n;try{parent.postMessage({type:"star-wallpaper-ready"},"*");}catch{}}return r;});})();<\/script>';

function injectHeadHtml(raw) {
  const text = String(raw || '');
  if (/<head(?:\s[^>]*)?>/i.test(text)) {
    return text.replace(/<head(?:\s[^>]*)?>/i, (head) => head + H5_CSP_META + H5_RELAY_SCRIPT);
  }
  return H5_CSP_META + H5_RELAY_SCRIPT + text;
}

function listH5WallpapersInDir(baseDir) {
  if (!baseDir) return [];
  let rootReal;
  try {
    rootReal = fs.realpathSync(path.resolve(baseDir));
  } catch {
    return [];
  }
  let entries;
  try {
    entries = fs.readdirSync(rootReal, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const ent of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!ent.isDirectory() || !/^[a-z0-9-]+$/i.test(ent.name)) continue;
    const slug = ent.name.toLowerCase();
    const indexRes = resolveContainedAssetPath(rootReal, `${ent.name}/index.html`, H5_MIMES);
    if (!indexRes) continue;
    const previewRes = resolveContainedAssetPath(rootReal, `${ent.name}/preview.webp`, H5_MIMES);
    out.push({
      id: `h5:${slug}`,
      slug,
      hasPreview: Boolean(previewRes),
    });
  }
  return out;
}

function listReplyStickersInDir(baseDir) {
  if (!baseDir) return [];
  let rootReal;
  try {
    rootReal = fs.realpathSync(path.resolve(baseDir));
  } catch {
    return [];
  }
  try {
    return fs
      .readdirSync(rootReal, { withFileTypes: true })
      .filter((ent) => ent.isFile() && /^\d{2}\.webp$/i.test(ent.name))
      .map((ent) => ent.name)
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

function validateStartupVideoPath(rawPath) {
  const trimmed = String(rawPath || '').trim().replace(/^["']+|["']+$/g, '');
  if (!trimmed) return { ok: false, path: '', mime: '', error: '开屏视频路径为空' };
  if (trimmed.startsWith('\\\\') || trimmed.startsWith('//')) {
    return { ok: false, path: '', mime: '', error: '安全限制：拒绝 UNC 网络路径或设备路径' };
  }
  if (/[\0<>|?*]/.test(trimmed) || !path.isAbsolute(trimmed)) {
    return { ok: false, path: '', mime: '', error: '开屏视频必须使用本机绝对路径' };
  }
  const normalized = path.normalize(trimmed);
  const segs = normalized.split(/[\\/]+/).filter(Boolean);
  if (segs.includes('..')) return { ok: false, path: '', mime: '', error: '禁止目录穿越路径' };
  const ext = path.extname(normalized).toLowerCase();
  const mime = VIDEO_MIMES[ext];
  if (!mime) return { ok: false, path: '', mime: '', error: '仅支持 mp4 / webm / mov / m4v 视频文件' };
  try {
    if (!fs.existsSync(normalized)) return { ok: false, path: '', mime: '', error: '开屏视频文件不存在' };
    const real = fs.realpathSync(normalized);
    const st = fs.statSync(real);
    if (!st.isFile()) return { ok: false, path: '', mime: '', error: '目标不是有效视频文件' };
    return { ok: true, path: real, mime };
  } catch (err) {
    return { ok: false, path: '', mime: '', error: err?.message || '无法读取开屏视频文件' };
  }
}

function isLoopbackHost(hostHeader) {
  const h = String(hostHeader || '').trim();
  return !h || /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(h);
}

function isLoopbackOrigin(originHeader) {
  const raw = String(originHeader || '').trim();
  if (!raw) return false;
  try {
    const u = new URL(raw);
    if (!['http:', 'https:'].includes(u.protocol)) return false;
    return /^(127\.0\.0\.1|localhost|\[::1\]|::1)$/i.test(u.hostname);
  } catch {
    return false;
  }
}

function safeTimingEqual(a, b) {
  const ab = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ab.length === 0 || ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

function isSubPath(parentReal, childReal) {
  const rel = path.relative(parentReal, childReal);
  return Boolean(rel && !rel.startsWith('..') && !path.isAbsolute(rel));
}

const aliasManifestCache = new Map();

function loadAssetAliasManifest(aliasRootReal) {
  if (!aliasRootReal) return null;
  const manifestPath = path.join(aliasRootReal, 'asset-aliases.json');
  try {
    const st = fs.statSync(manifestPath);
    if (!st.isFile()) return null;
    const cached = aliasManifestCache.get(manifestPath);
    if (cached && cached.mtimeMs === st.mtimeMs) {
      return { rootDir: aliasRootReal, aliases: cached.aliases };
    }
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const aliases = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    aliasManifestCache.set(manifestPath, { mtimeMs: st.mtimeMs, aliases });
    return { rootDir: aliasRootReal, aliases };
  } catch {
    return null;
  }
}

function resolveContainedAssetPath(baseDir, rawRelPath, mimeMap, options = {}) {
  if (!baseDir) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(String(rawRelPath || ''));
  } catch {
    return null;
  }
  if (!decoded || decoded.includes('\0') || decoded.includes('\\') || decoded.includes('..')) {
    return null;
  }
  const cleanRel = decoded.replace(/^\/+/, '');
  if (!cleanRel || cleanRel.split('/').some((seg) => !seg || seg === '.' || seg === '..')) {
    return null;
  }
  const ext = path.extname(cleanRel).toLowerCase();
  const mime = mimeMap[ext];
  if (!mime) return null;

  let rootReal;
  try {
    rootReal = fs.realpathSync(path.resolve(baseDir));
  } catch {
    return null;
  }

  let aliasInfo = null;
  if (options && options.aliasRootDir) {
    try {
      const aliasRootReal = fs.realpathSync(path.resolve(options.aliasRootDir));
      if (rootReal === aliasRootReal || isSubPath(aliasRootReal, rootReal)) {
        aliasInfo = loadAssetAliasManifest(aliasRootReal);
      }
    } catch {
      aliasInfo = null;
    }
  }

  const candidateRels = [{ rel: cleanRel, mime }];
  if (ext === '.png' && mimeMap['.webp']) {
    candidateRels.push({ rel: cleanRel.slice(0, -4) + '.webp', mime: mimeMap['.webp'] });
  }

  for (const item of candidateRels) {
    let candidate = path.resolve(rootReal, item.rel);
    if (!isSubPath(rootReal, candidate)) continue;
    if (!fs.existsSync(candidate) && aliasInfo) {
      const relFromAliasRoot = path.relative(aliasInfo.rootDir, candidate).replace(/\\/g, '/');
      const mappedRel = aliasInfo.aliases[relFromAliasRoot];
      if (typeof mappedRel === 'string' && mappedRel && !mappedRel.includes('..') && !path.isAbsolute(mappedRel)) {
        const mappedAbs = path.resolve(aliasInfo.rootDir, mappedRel);
        if (isSubPath(aliasInfo.rootDir, mappedAbs)) {
          candidate = mappedAbs;
        }
      }
    }
    let targetReal;
    try {
      targetReal = fs.realpathSync(candidate);
    } catch {
      continue;
    }
    const allowedRoot = aliasInfo ? aliasInfo.rootDir : rootReal;
    if (targetReal !== allowedRoot && !isSubPath(allowedRoot, targetReal)) {
      continue;
    }
    const actualExt = path.extname(targetReal).toLowerCase();
    return { absPath: targetReal, mime: mimeMap[actualExt] || item.mime };
  }
  return null;
}

class LoopbackMediaServer {
  constructor(options = {}) {
    this.token = crypto.randomBytes(32).toString('hex');
    this.entries = new Map();
    this.byPath = new Map();
    this.server = null;
    this.port = 0;

    this.hiveAssetsDir = options.hiveAssetsDir ? path.resolve(options.hiveAssetsDir) : '';
    this.catAssetsDir = options.catAssetsDir ? path.resolve(options.catAssetsDir) : '';
    this.hachimiAssetsDir = options.hachimiAssetsDir ? path.resolve(options.hachimiAssetsDir) : '';
    this.h5WallpapersDir = options.h5WallpapersDir
      ? path.resolve(options.h5WallpapersDir)
      : path.resolve(__dirname, '../../assets/wallpapers/h5-wallpapers');
    this.replyStickersDir = options.replyStickersDir
      ? path.resolve(options.replyStickersDir)
      : path.resolve(__dirname, '../../assets/reply-stickers');
    this.communityAssetsDir = options.communityAssetsDir
      ? path.resolve(options.communityAssetsDir)
      : path.resolve(__dirname, '../../assets/community-kit');
    this.hakimiThemeAssetsDir = options.hakimiThemeAssetsDir
      ? path.resolve(options.hakimiThemeAssetsDir)
      : path.resolve(__dirname, '../../assets/hakimi-theme');
    this.hakimiLoopSheetsDir = options.hakimiLoopSheetsDir
      ? path.resolve(options.hakimiLoopSheetsDir)
      : path.resolve(__dirname, '../../../Antigravity-HakimiLoop-Pet/assets/sheets');
    this.communityPulseService = options.communityPulseService || null;
    this._h5HtmlCache = new Map();
    this.customSkinDir = '';
    if (options.customSkinDir) this.setCustomSkinDir(options.customSkinDir);
    this.startupVideoPath = '';
    this.startupVideoMime = '';
    if (options.startupVideoPath) this.setStartupVideoPath(options.startupVideoPath);
    this.getActivity = typeof options.getActivity === 'function' ? options.getActivity : null;
    this.getTelemetryOverview = typeof options.getTelemetryOverview === 'function' ? options.getTelemetryOverview : null;
    this.getTelemetryDaily = typeof options.getTelemetryDaily === 'function' ? options.getTelemetryDaily : null;
    this.saveTelemetryQuota = typeof options.saveTelemetryQuota === 'function' ? options.saveTelemetryQuota : null;
    this.onThemeStudioReload = typeof options.onThemeStudioReload === 'function' ? options.onThemeStudioReload : null;
    this.runtimeEndpointPath = options.runtimeEndpointPath ? path.resolve(options.runtimeEndpointPath) : '';
    this.maxHostSseClients = Math.max(1, Number(options.maxHostSseClients || 2));
    this.maxHubSseClients = Math.max(1, Number(options.maxHubSseClients || 1));
    this.sseHeartbeatMs = Math.max(5000, Number(options.sseHeartbeatMs || 25000));

    this.hostSseClients = new Set();
    this.hubSseClients = new Set();
    this.sseSeq = 0;
    this._heartbeatTimer = null;
  }

  setCustomSkinDir(rawDirPath) {
    if (!rawDirPath || !String(rawDirPath).trim()) {
      this.customSkinDir = '';
      return { ok: true, path: '' };
    }
    const check = validateCustomSkinDir(rawDirPath);
    this.customSkinDir = check.ok ? check.path : '';
    return check;
  }

  setStartupVideoPath(rawVideoPath) {
    if (!rawVideoPath || !String(rawVideoPath).trim()) {
      this.startupVideoPath = '';
      this.startupVideoMime = '';
      return { ok: true, path: '', mime: '' };
    }
    const check = validateStartupVideoPath(rawVideoPath);
    this.startupVideoPath = check.ok ? check.path : '';
    this.startupVideoMime = check.ok ? check.mime : '';
    return check;
  }

  _resolveHiveSpriteRequest(rawRel, url) {
    let decoded;
    try {
      decoded = decodeURIComponent(String(rawRel || ''));
    } catch {
      return null;
    }
    if (!decoded || decoded.includes('\0') || decoded.includes('\\') || decoded.includes('..')) {
      return null;
    }
    const cleanRel = decoded.replace(/^\/+/, '');
    if (!cleanRel || cleanRel.split('/').some((seg) => !seg || seg === '.' || seg === '..')) {
      return null;
    }

    const baseSpritesDir = this.hiveAssetsDir ? path.join(this.hiveAssetsDir, 'sprites') : '';
    const fileName = path.basename(cleanRel);
    const isEggAsset = fileName.startsWith('egg-') || /^home-star-gem-|^reasoning-star-gem\.png$|^startup-twin-sister/i.test(fileName);
    const rawPack = String(url?.searchParams?.get('pack') || '').trim().toLowerCase();
    const requestedPack = ALLOWED_SPRITE_PACKS.has(rawPack) ? rawPack : '';
    const rawSkin = String(url?.searchParams?.get('skin') || '').trim().toLowerCase();

    const hiveAliasOpt = this.hiveAssetsDir ? { aliasRootDir: this.hiveAssetsDir } : undefined;
    if (baseSpritesDir && requestedPack && !isEggAsset && !cleanRel.includes('/')) {
      if (requestedPack === 'holo') {
        const holoDir = path.join(baseSpritesDir, 'holo');
        const m = /^(neon|hydrogen|carbon|claude|gpt)(?:-[a-z0-9_-]+)?\.png$/i.exec(fileName);
        const role = m ? m[1].toLowerCase() : 'neon';
        const hit = resolveContainedAssetPath(holoDir, `${role}.png`, SPRITE_MIMES, hiveAliasOpt)
          || resolveContainedAssetPath(holoDir, 'neon.png', SPRITE_MIMES, hiveAliasOpt);
        if (hit) return hit;
      } else if (requestedPack === 'heroic') {
        const heroicDir = path.join(baseSpritesDir, 'heroic');
        const m = /^(neon|hydrogen|carbon|claude|gpt)-([a-z0-9_-]+)\.png$/i.exec(fileName);
        const role = m ? m[1].toLowerCase() : '';
        const act = m ? m[2].toLowerCase() : '';
        const candidates = [fileName];
        if (role) candidates.push(`${role}-heroic.png`);
        if (act) candidates.push(`neon-${act}.png`);
        candidates.push('neon-idle.png');
        for (const cand of candidates) {
          const hit = resolveContainedAssetPath(heroicDir, cand, SPRITE_MIMES, hiveAliasOpt);
          if (hit) return hit;
        }
      }
    }

    if (!isEggAsset && !cleanRel.includes('/') && rawSkin === 'custom' && this.customSkinDir) {
      const stem = path.parse(fileName).name;
      const roleMatch = /^(neon|hydrogen|carbon|claude|gpt)-([a-z0-9_-]+)/i.exec(stem);
      const rolePrefix = roleMatch ? roleMatch[1].toLowerCase() : '';
      for (const ext of CUSTOM_SKIN_EXTS) {
        const exact = resolveContainedAssetPath(this.customSkinDir, `${stem}${ext}`, SPRITE_MIMES);
        if (exact) return exact;
      }
      if (rolePrefix) {
        for (const ext of CUSTOM_SKIN_EXTS) {
          const roleFallback = resolveContainedAssetPath(this.customSkinDir, `${rolePrefix}-thinking${ext}`, SPRITE_MIMES)
            || resolveContainedAssetPath(this.customSkinDir, `${rolePrefix}${ext}`, SPRITE_MIMES);
          if (roleFallback) return roleFallback;
        }
      }
    }

    if (baseSpritesDir && !isEggAsset && !cleanRel.includes('/') && ALLOWED_NAMED_SKINS.has(rawSkin)) {
      const skinHit = resolveContainedAssetPath(path.join(baseSpritesDir, 'skins', rawSkin), fileName, SPRITE_MIMES, hiveAliasOpt);
      if (skinHit) return skinHit;
    }

    if (!baseSpritesDir) return null;
    const direct = resolveContainedAssetPath(baseSpritesDir, cleanRel, SPRITE_MIMES, hiveAliasOpt);
    if (direct) return direct;

    // Graceful action fallback (<role>-<action>.png -> <role>-thinking.png) when cleanRel is a safe sprite name
    const roleMatch = /^(neon|hydrogen|carbon|claude|gpt)-[a-z0-9_-]+\.png$/i.exec(cleanRel);
    if (roleMatch) {
      return resolveContainedAssetPath(baseSpritesDir, `${roleMatch[1].toLowerCase()}-thinking.png`, SPRITE_MIMES, hiveAliasOpt);
    }
    return null;
  }

  resolveHiveAudioFile(rawRel) {
    const audioRoot = this.hiveAssetsDir ? path.join(this.hiveAssetsDir, 'audio') : '';
    if (!audioRoot) return null;
    const hiveAliasOpt = { aliasRootDir: this.hiveAssetsDir };
    const direct = resolveContainedAssetPath(audioRoot, rawRel, AUDIO_MIMES, hiveAliasOpt);
    if (direct) return direct;
    const roleMatch = String(rawRel || '').replace(/^\/+/, '').match(/^voices\/(?:hydrogen|carbon|claude|gpt)\/([a-z0-9-]+\.mp3)$/i);
    if (roleMatch) {
      return resolveContainedAssetPath(audioRoot, `voices/neon/${roleMatch[1]}`, AUDIO_MIMES, hiveAliasOpt);
    }
    return null;
  }

  resolvePetAssetFile(kind, rawRel) {
    const baseDir = kind === 'cat' ? this.catAssetsDir : (kind === 'hachimi' ? this.hachimiAssetsDir : '');
    if (!baseDir) return null;
    return resolveContainedAssetPath(baseDir, rawRel, { ...SPRITE_MIMES, ...AUDIO_MIMES });
  }

  register(filePath, mime) {
    const abs = path.resolve(String(filePath || ''));
    const key = process.platform === 'win32' ? abs.toLowerCase() : abs;
    const existingId = this.byPath.get(key);
    if (existingId) {
      const entry = this.entries.get(existingId);
      if (entry) {
        entry.mime = mime;
        return existingId;
      }
    }
    const id = crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
    this.byPath.set(key, id);
    this.entries.set(id, { filePath: abs, mime });
    return id;
  }

  urlFor(filePath, mime, versionTag = '') {
    if (!this.port) return null;
    const id = this.register(filePath, mime);
    const suffix = versionTag ? `?v=${encodeURIComponent(String(versionTag))}` : '';
    return `http://127.0.0.1:${this.port}/media/${this.token}/${id}${suffix}`;
  }

  hiveSpriteUrl(relPath) {
    if (!this.port || !this.hiveAssetsDir) return null;
    const clean = String(relPath || '').replace(/^\/+/, '');
    if (!clean) return null;
    return `http://127.0.0.1:${this.port}/hive-sprites/${clean}?token=${this.token}`;
  }

  hiveAudioUrl(relPath) {
    if (!this.port || !this.hiveAssetsDir) return null;
    const clean = String(relPath || '').replace(/^\/+/, '');
    if (!clean) return null;
    return `http://127.0.0.1:${this.port}/hive-audio/${clean}?token=${this.token}`;
  }

  hiveTriviewUrl(relPath) {
    if (!this.port || !this.hiveAssetsDir) return null;
    const clean = String(relPath || '').replace(/^\/+/, '');
    if (!clean) return null;
    return `http://127.0.0.1:${this.port}/hive-triviews/${clean}?token=${this.token}`;
  }

  hiveMemeUrl(relPath) {
    if (!this.port) return null;
    const clean = String(relPath || '').replace(/^\/+/, '');
    if (!clean) return null;
    return `http://127.0.0.1:${this.port}/hive-memes/${clean}?token=${this.token}`;
  }

  listH5Wallpapers() {
    return listH5WallpapersInDir(this.h5WallpapersDir);
  }

  h5IndexUrl(slug) {
    const clean = String(slug || '').trim().toLowerCase();
    if (!this.port || !/^[a-z0-9-]+$/.test(clean)) return null;
    return `http://127.0.0.1:${this.port}/h5/${clean}/index.html?token=${this.token}`;
  }

  h5PreviewUrl(slug) {
    const clean = String(slug || '').trim().toLowerCase();
    if (!this.port || !/^[a-z0-9-]+$/.test(clean)) return null;
    return `http://127.0.0.1:${this.port}/h5/${clean}/preview.webp?token=${this.token}`;
  }

  listReplyStickers() {
    return listReplyStickersInDir(this.replyStickersDir);
  }

  getReplyStickerUrls() {
    if (!this.port) return [];
    return this.listReplyStickers().map((name) => `http://127.0.0.1:${this.port}/stickers/${name}?token=${this.token}`);
  }

  _verifyToken(req, url) {
    const queryTok = url?.searchParams?.get('token') || '';
    const headerTok = req?.headers?.['x-agy-token'] || req?.headers?.['x-agy-pulse-token'] || '';
    return safeTimingEqual(queryTok, this.token) || safeTimingEqual(headerTok, this.token);
  }

  _corsHeaders(req) {
    const origin = req?.headers?.origin;
    if (isLoopbackOrigin(origin)) {
      return {
        'Access-Control-Allow-Origin': String(origin).trim(),
        'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Agy-Token, X-Agy-Pulse-Token',
        Vary: 'Origin',
      };
    }
    return {};
  }

  communityArtUrl(relPath) {
    if (!this.port) return null;
    const clean = String(relPath || '').replace(/^\/+/, '');
    if (!clean) return null;
    return `http://127.0.0.1:${this.port}/community-art/${clean}?token=${this.token}`;
  }

  communityOutfitUrl(relPath) {
    if (!this.port) return null;
    const clean = String(relPath || '').replace(/^\/+/, '');
    if (!clean) return null;
    return `http://127.0.0.1:${this.port}/community-outfits/${clean}?token=${this.token}`;
  }

  pulseUiUrl(extra = {}) {
    if (!this.port) return null;
    const params = new URLSearchParams({ token: this.token, embedded: '1' });
    if (extra.theme) params.set('theme', String(extra.theme));
    if (extra.dark !== undefined) params.set('dark', extra.dark ? '1' : '0');
    if (extra.hostConv) params.set('hostConv', String(extra.hostConv));
    if (extra.parentOrigin) params.set('parentOrigin', String(extra.parentOrigin));
    return `http://127.0.0.1:${this.port}/api/pulse/ui?${params.toString()}`;
  }

  _evictExcessSseClients(targetSet, maxClients) {
    while (targetSet.size >= maxClients) {
      const oldest = targetSet.values().next().value;
      if (!oldest) break;
      targetSet.delete(oldest);
      try { oldest.end(); } catch {}
    }
  }

  broadcastSse(eventName, payload = {}, target = 'all') {
    this.sseSeq += 1;
    const body = payload && typeof payload === 'object' && !Array.isArray(payload)
      ? { ...payload, seq: this.sseSeq }
      : { value: payload, seq: this.sseSeq };
    const frame = `event: ${String(eventName || 'update')}\ndata: ${JSON.stringify(body)}\n\n`;
    const sets = target === 'host'
      ? [this.hostSseClients]
      : target === 'hub'
        ? [this.hubSseClients]
        : [this.hostSseClients, this.hubSseClients];
    let delivered = 0;
    for (const set of sets) {
      for (const clientRes of Array.from(set)) {
        try {
          if (clientRes.writableEnded || clientRes.destroyed) {
            set.delete(clientRes);
            continue;
          }
          clientRes.write(frame);
          delivered += 1;
        } catch {
          set.delete(clientRes);
          try { clientRes.destroy(); } catch {}
        }
      }
    }
    return delivered;
  }

  getSseStats() {
    return {
      hostClients: this.hostSseClients.size,
      hubClients: this.hubSseClients.size,
      seq: this.sseSeq,
    };
  }

  _writeRuntimeEndpoint() {
    if (!this.runtimeEndpointPath || !this.port) return;
    try {
      fs.mkdirSync(path.dirname(this.runtimeEndpointPath), { recursive: true });
      const data = {
        version: '0.7.9',
        port: this.port,
        origin: `http://127.0.0.1:${this.port}`,
        token: this.token,
        pid: process.pid,
        updatedAt: new Date().toISOString(),
      };
      const tmp = `${this.runtimeEndpointPath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
      try {
        fs.renameSync(tmp, this.runtimeEndpointPath);
      } catch {
        fs.writeFileSync(this.runtimeEndpointPath, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
        try { fs.rmSync(tmp, { force: true }); } catch {}
      }
    } catch {}
  }

  _removeRuntimeEndpoint() {
    if (!this.runtimeEndpointPath) return;
    try {
      fs.rmSync(this.runtimeEndpointPath, { force: true });
    } catch {}
  }

  async start() {
    if (this.server) return this.port;
    this.server = http.createServer((req, res) => this._handle(req, res));
    await new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(0, '127.0.0.1', () => {
        const addr = this.server.address();
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
    this._writeRuntimeEndpoint();
    if (!this._heartbeatTimer) {
      this._heartbeatTimer = setInterval(() => {
        const ping = `: ping ${Date.now()}\n\n`;
        for (const set of [this.hostSseClients, this.hubSseClients]) {
          for (const clientRes of Array.from(set)) {
            try {
              if (clientRes.writableEnded || clientRes.destroyed) {
                set.delete(clientRes);
                continue;
              }
              clientRes.write(ping);
            } catch {
              set.delete(clientRes);
            }
          }
        }
      }, this.sseHeartbeatMs);
      this._heartbeatTimer.unref?.();
    }
    return this.port;
  }

  _serveFile(req, res, filePath, mime, extraHeaders = {}) {
    let stat;
    try {
      stat = fs.statSync(filePath);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }
    if (!stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    const total = stat.size;
    const etag = `"${total}-${Math.floor(stat.mtimeMs)}"`;
    const baseHeaders = {
      'Content-Type': mime || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      ETag: etag,
      ...extraHeaders,
    };

    const rangeHeader = req.headers.range;
    if (!rangeHeader && req.headers['if-none-match'] === etag) {
      res.writeHead(304, baseHeaders);
      res.end();
      return;
    }
    if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
      const [, rawStart, rawEnd] = rangeHeader.trim().match(/^bytes=(\d*)-(\d*)$/i) || [];
      let start = rawStart ? Number(rawStart) : 0;
      let end = rawEnd ? Number(rawEnd) : total - 1;
      if (!rawStart && rawEnd) {
        const suffixLen = Number(rawEnd);
        start = Math.max(0, total - suffixLen);
        end = total - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      end = Math.min(end, total - 1);
      const chunkLen = end - start + 1;
      res.writeHead(206, {
        ...baseHeaders,
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Content-Length': chunkLen,
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(filePath, { start, end });
      res.on('close', () => { if (!stream.destroyed) stream.destroy(); });
      stream.on('error', () => { if (!res.writableEnded) res.destroy(); });
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      ...baseHeaders,
      'Content-Length': total,
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    res.on('close', () => { if (!stream.destroyed) stream.destroy(); });
    stream.on('error', () => { if (!res.writableEnded) res.destroy(); });
    stream.pipe(res);
  }

  _handleSse(req, res, url) {
    if (!this._verifyToken(req, url)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }
    const sseRole = String(url.searchParams.get('role') || 'host').trim().toLowerCase() === 'hub' ? 'hub' : 'host';
    const targetSet = sseRole === 'hub' ? this.hubSseClients : this.hostSseClients;
    const maxClients = sseRole === 'hub' ? this.maxHubSseClients : this.maxHostSseClients;
    this._evictExcessSseClients(targetSet, maxClients);

    res.writeHead(200, {
      ...this._corsHeaders(req),
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
    });
    targetSet.add(res);
    const origin = `http://127.0.0.1:${this.port}`;
    res.write(`event: hello\ndata: ${JSON.stringify({ ok: true, origin, seq: this.sseSeq, role: sseRole })}\n\n`);

    const cleanupClient = () => targetSet.delete(res);
    req.on('close', cleanupClient);
    res.on('close', cleanupClient);
    res.on('error', cleanupClient);
  }

  _handle(req, res) {
    try {
      if (!isLoopbackHost(req.headers.host)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }
      if (req.headers.origin !== undefined && !isLoopbackOrigin(req.headers.origin) && !/^(file|app|antigravity|vscode-file|vscode-webview):\/\//i.test(String(req.headers.origin || ''))) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden Origin');
        return;
      }
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { ...this._corsHeaders(req), 'Content-Length': '0' });
        res.end();
        return;
      }

      const url = new URL(req.url || '/', `http://127.0.0.1:${this.port || 80}`);

      if (req.method === 'POST' && url.pathname === '/api/pulse/settings') {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const ctype = String(req.headers['content-type'] || '').toLowerCase();
        if (!ctype.includes('application/json')) {
          res.writeHead(415, { ...this._corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'Unsupported Media Type' }));
          return;
        }
        const MAX_JSON_BYTES = 32 * 1024;
        const chunks = [];
        let total = 0;
        let aborted = false;
        req.on('data', (chunk) => {
          if (aborted) return;
          total += chunk.length;
          if (total > MAX_JSON_BYTES) {
            aborted = true;
            if (!res.headersSent) {
              res.writeHead(413, { ...this._corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, error: 'Payload Too Large' }));
            }
            return;
          }
          chunks.push(chunk);
        });
        req.on('end', async () => {
          if (aborted || res.writableEnded) return;
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
            const svc = this.communityPulseService;
            if (!svc) {
              res.writeHead(503, { ...this._corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, error: 'Pulse service unavailable' }));
              return;
            }
            const settings = svc.savePulseSettings(parsed);
            const payload = await svc.buildFullTelemetryPayload({ convId: parsed?.conv || 'auto' });
            res.writeHead(200, {
              ...this._corsHeaders(req),
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
            });
            res.end(JSON.stringify({ ok: true, settings, payload }));
          } catch {
            res.writeHead(400, { ...this._corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
          }
        });
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/telemetry/quota-snapshot') {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const MAX_JSON_BYTES = 64 * 1024;
        const chunks = [];
        let total = 0;
        let aborted = false;
        req.on('data', (chunk) => {
          if (aborted) return;
          total += chunk.length;
          if (total > MAX_JSON_BYTES) {
            aborted = true;
            try { req.pause(); } catch {}
            if (!res.headersSent) {
              res.writeHead(413, {
                ...this._corsHeaders(req),
                'Content-Type': 'application/json; charset=utf-8',
                Connection: 'close',
              });
              res.end(JSON.stringify({ ok: false, error: 'Payload Too Large' }), () => {
                try { req.destroy(); } catch {}
              });
            }
            return;
          }
          chunks.push(chunk);
        });
        req.on('end', () => {
          if (aborted || res.writableEnded) return;
          try {
            const rawText = Buffer.concat(chunks).toString('utf8');
            const parsed = rawText ? JSON.parse(rawText) : null;
            const out = this.saveTelemetryQuota
              ? this.saveTelemetryQuota(parsed)
              : { ok: false, error: 'Telemetry store unavailable' };
            if (out && out.ok) {
              this.broadcastSse('telemetry-quota', { observedAtMs: Date.now() }, 'all');
            }
            res.writeHead(out && out.ok ? 200 : 400, {
              ...this._corsHeaders(req),
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
            });
            res.end(JSON.stringify(out || { ok: false }));
          } catch (err) {
            res.writeHead(400, {
              ...this._corsHeaders(req),
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
            });
            res.end(JSON.stringify({ ok: false, error: err?.message || 'Invalid JSON' }));
          }
        });
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/theme-studio/reload') {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        req.resume();
        Promise.resolve(this.onThemeStudioReload ? this.onThemeStudioReload() : null)
          .then((result) => {
            this.broadcastSse('skin-updated', { ts: Date.now(), source: 'theme-studio-mcp' }, 'all');
            res.writeHead(200, {
              ...this._corsHeaders(req),
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
            });
            res.end(JSON.stringify({ ok: true, reloadedAt: Date.now(), result: result || null }));
          })
          .catch((err) => {
            res.writeHead(500, {
              ...this._corsHeaders(req),
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
            });
            res.end(JSON.stringify({ ok: false, error: err?.message || 'Reload failed' }));
          });
        return;
      }

      if (!['GET', 'HEAD'].includes(req.method || '')) {
        res.writeHead(405, { 'Content-Type': 'text/plain' });
        res.end('Method Not Allowed');
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/host-events') {
        this._handleSse(req, res, url);
        return;
      }

      if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/api/pulse/ui') {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const uiPath = path.join(this.communityAssetsDir, 'pulse-ui.html');
        if (!fs.existsSync(uiPath)) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        const rawHtml = fs.readFileSync(uiPath, 'utf8');
        const injected = rawHtml.replace(
          '<script type="module">',
          `<script>window.__AGY_PULSE_TOKEN__=${JSON.stringify(this.token)};<\/script>\n  <script type="module">`
        );
        const buf = Buffer.from(injected, 'utf8');
        res.writeHead(200, {
          ...this._corsHeaders(req),
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self' http://127.0.0.1:* http://localhost:* file: app: vscode-webview:;",
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Length': buf.length,
        });
        if (req.method === 'HEAD') res.end();
        else res.end(buf);
        return;
      }

      if ((req.method === 'GET' || req.method === 'HEAD') && (url.pathname === '/api/pulse/depletion.js' || url.pathname === '/api/pulse/pulse-depletion.js')) {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const src = Buffer.from(buildBrowserDepletionModuleSource(), 'utf8');
        res.writeHead(200, {
          ...this._corsHeaders(req),
          'Content-Type': 'text/javascript; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Length': src.length,
        });
        if (req.method === 'HEAD') res.end();
        else res.end(src);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/pulse/metrics') {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        if (!this.communityPulseService) {
          res.writeHead(503, { ...this._corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'Pulse service unavailable' }));
          return;
        }
        Promise.resolve(
          this.communityPulseService.buildFullTelemetryPayload({
            convId: url.searchParams.get('conv') || 'auto',
            forceQuota: url.searchParams.get('refresh') === '1',
            compact: url.searchParams.get('view') === 'compact',
          })
        ).then((payload) => {
          res.writeHead(200, {
            ...this._corsHeaders(req),
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(JSON.stringify(payload));
        }).catch(() => {
          if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' });
          if (!res.writableEnded) res.end('Internal Error');
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/pulse/events') {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        if (!this.communityPulseService) {
          res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'Pulse service unavailable' }));
          return;
        }
        res.writeHead(200, {
          ...this._corsHeaders(req),
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
          'X-Content-Type-Options': 'nosniff',
        });
        this.communityPulseService.addSseClient(res, {
          convId: url.searchParams.get('conv') || 'auto',
          compact: url.searchParams.get('view') === 'compact',
        });
        return;
      }

      if ((req.method === 'GET' || req.method === 'HEAD') && (url.pathname.startsWith('/community-art/') || url.pathname.startsWith('/community-outfits/'))) {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const isOutfits = url.pathname.startsWith('/community-outfits/');
        const rawRel = url.pathname.slice(isOutfits ? '/community-outfits/'.length : '/community-art/'.length);
        const subRoot = path.join(this.communityAssetsDir, isOutfits ? 'outfits' : 'art');
        const resolved = resolveContainedAssetPath(subRoot, rawRel, SPRITE_MIMES, { aliasRootDir: this.communityAssetsDir });
        if (!resolved) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        this._serveFile(req, res, resolved.absPath, resolved.mime, this._corsHeaders(req));
        return;
      }

      if ((req.method === 'GET' || req.method === 'HEAD') && (url.pathname.startsWith('/hakimi-theme/plates/') || url.pathname.startsWith('/hakimi-theme/wallpapers/') || url.pathname.startsWith('/hakimi-theme/sheets/'))) {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        let subRoot = '';
        let rawRel = '';
        let mimes = SPRITE_MIMES;
        if (url.pathname.startsWith('/hakimi-theme/plates/')) {
          subRoot = path.join(this.hakimiThemeAssetsDir, 'plates');
          rawRel = url.pathname.slice('/hakimi-theme/plates/'.length);
        } else if (url.pathname.startsWith('/hakimi-theme/wallpapers/')) {
          subRoot = path.join(this.hakimiThemeAssetsDir, 'wallpapers');
          rawRel = url.pathname.slice('/hakimi-theme/wallpapers/'.length);
          mimes = { ...SPRITE_MIMES, ...VIDEO_MIMES };
        } else {
          subRoot = this.hakimiLoopSheetsDir;
          rawRel = url.pathname.slice('/hakimi-theme/sheets/'.length);
        }
        const resolved = resolveContainedAssetPath(subRoot, rawRel, mimes, {});
        if (!resolved) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        this._serveFile(req, res, resolved.absPath, resolved.mime, this._corsHeaders(req));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/telemetry/overview') {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const convId = url.searchParams.get('conversationId') || '';
        const forceRefresh = url.searchParams.get('refresh') === '1';
        const data = this.getTelemetryOverview
          ? this.getTelemetryOverview({ conversationId: convId, forceRefresh })
          : { ok: true, empty: true, current: { usedTokens: 0, contextPct: 0 }, quota: { synced: false, status: 'unsynced' }, today: { totalTokens: 0 }, roles: { items: [] }, heatmap18w: { weeks: [], days: [] }, daily30d: [], topSessions: [], velocity: { currentTokPerMin: 0, series: [] } };
        res.writeHead(200, {
          ...this._corsHeaders(req),
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(JSON.stringify(data));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/telemetry/daily') {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const days = Number(url.searchParams.get('days') || 30);
        const data = this.getTelemetryDaily
          ? this.getTelemetryDaily({ days })
          : { ok: true, days: 30, summary: { totalTokens: 0 }, daily: [], items: [] };
        res.writeHead(200, {
          ...this._corsHeaders(req),
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(JSON.stringify(data));
        return;
      }

      if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/api/startup/video') {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        if (!this.startupVideoPath || !this.startupVideoMime) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        this._serveFile(req, res, this.startupVideoPath, this.startupVideoMime, this._corsHeaders(req));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/activity') {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const activity = this.getActivity ? this.getActivity() : null;
        const body = JSON.stringify({ ok: true, activity });
        res.writeHead(200, {
          ...this._corsHeaders(req),
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(body);
        return;
      }

      if (url.pathname.startsWith('/hive-sprites/') || url.pathname.startsWith('/gemineko-sprites/')) {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const rawRel = url.pathname.replace(/^\/(?:hive-sprites|gemineko-sprites)\//, '');
        const resolved = this._resolveHiveSpriteRequest(rawRel, url);
        if (!resolved) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        this._serveFile(req, res, resolved.absPath, resolved.mime, this._corsHeaders(req));
        return;
      }

      if (url.pathname.startsWith('/hive-audio/') || url.pathname.startsWith('/gemineko-audio/')) {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const rawRel = url.pathname.replace(/^\/(?:hive-audio|gemineko-audio)\//, '');
        const resolved = this.resolveHiveAudioFile(rawRel);
        if (!resolved) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        this._serveFile(req, res, resolved.absPath, resolved.mime, this._corsHeaders(req));
        return;
      }

      if (url.pathname.startsWith('/pet-cat/') || url.pathname.startsWith('/pet-hachimi/')) {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const isCat = url.pathname.startsWith('/pet-cat/');
        const rawRel = url.pathname.replace(/^\/pet-(?:cat|hachimi)\//, '');
        const resolved = this.resolvePetAssetFile(isCat ? 'cat' : 'hachimi', rawRel);
        if (!resolved) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        this._serveFile(req, res, resolved.absPath, resolved.mime, this._corsHeaders(req));
        return;
      }

      if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/h5/')) {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const rest = url.pathname.slice('/h5/'.length);
        const h5Parts = rest.split('/');
        const slug = h5Parts.length === 2 ? h5Parts[0] : '';
        const fileName = h5Parts.length === 2 ? h5Parts[1] : '';
        if (!/^[a-z0-9-]+$/i.test(slug) || (fileName !== 'index.html' && fileName !== 'preview.webp')) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        const resolved = resolveContainedAssetPath(this.h5WallpapersDir, `${slug}/${fileName}`, H5_MIMES);
        if (!resolved) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        if (fileName === 'preview.webp') {
          this._serveFile(req, res, resolved.absPath, 'image/webp', this._corsHeaders(req));
          return;
        }
        const st = fs.statSync(resolved.absPath);
        const cacheKey = `${resolved.absPath}|${st.mtimeMs}|${st.size}`;
        let htmlBuf = this._h5HtmlCache.get(cacheKey);
        if (!htmlBuf) {
          htmlBuf = Buffer.from(injectHeadHtml(fs.readFileSync(resolved.absPath, 'utf8')), 'utf8');
          if (this._h5HtmlCache.size >= 8) {
            const oldestKey = this._h5HtmlCache.keys().next().value;
            this._h5HtmlCache.delete(oldestKey);
          }
          this._h5HtmlCache.set(cacheKey, htmlBuf);
        }
        res.writeHead(200, {
          ...this._corsHeaders(req),
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': H5_CSP_HEADER,
          'Content-Length': htmlBuf.length,
          'Cache-Control': 'private, max-age=3600',
          'X-Content-Type-Options': 'nosniff',
        });
        if (req.method === 'HEAD') res.end();
        else res.end(htmlBuf);
        return;
      }

      if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/stickers/')) {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const stickerName = url.pathname.slice('/stickers/'.length);
        if (!/^\d{2}\.webp$/i.test(stickerName)) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        const resolved = resolveContainedAssetPath(this.replyStickersDir, stickerName, { '.webp': 'image/webp' });
        if (!resolved) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        this._serveFile(req, res, resolved.absPath, 'image/webp', this._corsHeaders(req));
        return;
      }

      if (url.pathname.startsWith('/hive-triviews/')) {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const rawRel = url.pathname.replace(/^\/hive-triviews\//, '');
        const triviewRoot = this.hiveAssetsDir ? path.join(this.hiveAssetsDir, 'triviews') : '';
        const hiveAliasOpt = this.hiveAssetsDir ? { aliasRootDir: this.hiveAssetsDir } : undefined;
        const resolved = triviewRoot
          ? resolveContainedAssetPath(triviewRoot, rawRel, SPRITE_MIMES, hiveAliasOpt)
          : null;
        if (!resolved) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        this._serveFile(req, res, resolved.absPath, resolved.mime, this._corsHeaders(req));
        return;
      }

      if (url.pathname.startsWith('/hive-memes/')) {
        if (!this._verifyToken(req, url)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden');
          return;
        }
        const rawRel = url.pathname.replace(/^\/hive-memes\//, '');
        const localPackDir = path.join(os.homedir(), '.gemini', 'meme-packs', 'gemini-neko');
        const fallbackSpritesDir = this.hiveAssetsDir ? path.join(this.hiveAssetsDir, 'sprites') : '';
        const hiveAliasOpt = this.hiveAssetsDir ? { aliasRootDir: this.hiveAssetsDir } : undefined;
        let resolved = fs.existsSync(localPackDir)
          ? resolveContainedAssetPath(localPackDir, rawRel, SPRITE_MIMES)
          : null;
        if (!resolved && fallbackSpritesDir) {
          resolved = resolveContainedAssetPath(fallbackSpritesDir, rawRel, SPRITE_MIMES, hiveAliasOpt);
        }
        if (!resolved) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        this._serveFile(req, res, resolved.absPath, resolved.mime, this._corsHeaders(req));
        return;
      }

      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length !== 3 || parts[0] !== 'media' || !safeTimingEqual(parts[1], this.token)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }

      const entry = this.entries.get(parts[2]);
      if (!entry) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }
      this._serveFile(req, res, entry.filePath, entry.mime);
    } catch {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
      }
      if (!res.writableEnded) res.end();
    }
  }

  async close() {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
    for (const set of [this.hostSseClients, this.hubSseClients]) {
      for (const clientRes of Array.from(set)) {
        try { clientRes.end(); } catch {}
      }
      set.clear();
    }
    this._removeRuntimeEndpoint();
    if (!this.server) return;
    const srv = this.server;
    this.server = null;
    this.port = 0;
    try { srv.closeAllConnections?.(); } catch {}
    await new Promise((resolve) => srv.close(() => resolve()));
  }
}

module.exports = {
  LoopbackMediaServer,
  isLoopbackHost,
  isLoopbackOrigin,
  validateCustomSkinDir,
  resolveContainedAssetPath,
  H5_CSP_HEADER,
  H5_CSP_META,
  H5_RELAY_SCRIPT,
  injectHeadHtml,
  listH5WallpapersInDir,
  listReplyStickersInDir,
};
