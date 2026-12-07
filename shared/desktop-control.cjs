/**
 * @file Antigravity-tools · Remote Desktop Control & Rule Sync (zero external dependencies, CommonJS).
 * Provides:
 * - Global & Workspace `AGENTS.md` read/write (256 KiB cap, SHA-256 optimistic concurrency lock, `.bak` backup, atomic write)
 * - Strictly whitelisted remote theme/preset toggle (strips filesystem path keys)
 */

const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const GLOBAL_RULES_MAX_BYTES = 256 * 1024;
const ALLOWED_REMOTE_THEME_KEYS = new Set([
  'enabled',
  'wallpaperEnabled',
  'uiPreset',
  'activeThemePackId',
  'catppuccinAccentEnabled',
  'catppuccinFlavor',
  'catppuccinAccent',
  'willowColorEnabled',
  'willowWorkspaceColor',
]);

function makeHttpError(statusCode, message, extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  Object.assign(err, extra);
  return err;
}

function computeSha256Hex(input) {
  return createHash('sha256').update(input).digest('hex');
}

function writeFileAtomic(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES')) {
      fs.writeFileSync(filePath, content, { encoding: 'utf8', mode: 0o600 });
      try { fs.unlinkSync(tmpPath); } catch {}
      return;
    }
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

function readRulesAt(targetPath, scope) {
  if (!fs.existsSync(targetPath)) {
    return {
      ok: true,
      scope,
      path: targetPath,
      exists: false,
      content: '',
      sizeBytes: 0,
      mtimeMs: 0,
      sha256: null,
      maxBytes: GLOBAL_RULES_MAX_BYTES,
    };
  }
  const stat = fs.statSync(targetPath);
  if (stat.size > GLOBAL_RULES_MAX_BYTES) {
    throw makeHttpError(413, `AGENTS.md exceeds max size of ${GLOBAL_RULES_MAX_BYTES} bytes`);
  }
  const content = fs.readFileSync(targetPath, 'utf8');
  return {
    ok: true,
    scope,
    path: targetPath,
    exists: true,
    content,
    sizeBytes: Buffer.byteLength(content, 'utf8'),
    mtimeMs: Math.trunc(stat.mtimeMs),
    sha256: computeSha256Hex(content),
    maxBytes: GLOBAL_RULES_MAX_BYTES,
  };
}

function writeRulesAt(targetPath, scope, { content, expectedSha256 = null } = {}) {
  if (typeof content !== 'string') {
    throw makeHttpError(400, 'Missing string field: content');
  }
  const sizeBytes = Buffer.byteLength(content, 'utf8');
  if (sizeBytes > GLOBAL_RULES_MAX_BYTES) {
    throw makeHttpError(413, `AGENTS.md exceeds max size of ${GLOBAL_RULES_MAX_BYTES} bytes`);
  }

  const existsBefore = fs.existsSync(targetPath);
  let backupCreated = false;
  const backupPath = `${targetPath}.bak`;

  if (existsBefore) {
    const existingContent = fs.readFileSync(targetPath, 'utf8');
    const currentSha = computeSha256Hex(existingContent);
    if (typeof expectedSha256 === 'string' && expectedSha256.trim()) {
      if (currentSha !== expectedSha256.trim().toLowerCase()) {
        throw makeHttpError(409, 'AGENTS.md changed on disk since last read', {
          currentSha256: currentSha,
        });
      }
    }
    writeFileAtomic(backupPath, existingContent);
    backupCreated = true;
  } else if (typeof expectedSha256 === 'string' && expectedSha256.trim()) {
    throw makeHttpError(409, 'AGENTS.md does not exist on disk yet', { currentSha256: null });
  }

  writeFileAtomic(targetPath, content);
  const stat = fs.statSync(targetPath);
  return {
    ok: true,
    scope,
    path: targetPath,
    exists: true,
    content,
    sizeBytes,
    mtimeMs: Math.trunc(stat.mtimeMs),
    sha256: computeSha256Hex(content),
    backupCreated,
    backupPath: backupCreated ? backupPath : null,
    maxBytes: GLOBAL_RULES_MAX_BYTES,
  };
}

function createDesktopControl(options = {}) {
  const globalRulesPath = options.globalRulesPath
    ? path.resolve(options.globalRulesPath)
    : path.join(os.homedir(), '.gemini', 'AGENTS.md');
  const getWorkspaceRoot = typeof options.getWorkspaceRoot === 'function' ? options.getWorkspaceRoot : null;
  const skinSettings = options.skinSettings || null;
  const onSettingsUpdated = typeof options.onSettingsUpdated === 'function' ? options.onSettingsUpdated : null;

  function resolveWorkspaceRulesPath() {
    const rawWs = getWorkspaceRoot ? getWorkspaceRoot() : '';
    if (!rawWs || typeof rawWs !== 'string' || !fs.existsSync(rawWs)) {
      throw makeHttpError(404, 'Active workspace directory unavailable');
    }
    let realWs;
    try {
      realWs = fs.realpathSync(path.resolve(rawWs));
    } catch {
      throw makeHttpError(404, 'Active workspace directory unavailable');
    }
    const candidate = path.resolve(realWs, 'AGENTS.md');
    const rel = path.relative(realWs, candidate);
    if (rel !== 'AGENTS.md') {
      throw makeHttpError(403, 'Invalid workspace rules target path');
    }
    return candidate;
  }

  function resolveTarget(scope = 'global') {
    const norm = scope === 'workspace' ? 'workspace' : 'global';
    const targetPath = norm === 'workspace' ? resolveWorkspaceRulesPath() : globalRulesPath;
    return { scope: norm, targetPath };
  }

  function readGlobalRules(scope = 'global') {
    const { scope: s, targetPath } = resolveTarget(scope);
    return readRulesAt(targetPath, s);
  }

  function writeGlobalRules(payload = {}, scope = 'global') {
    const targetScope = payload?.scope || scope;
    const { scope: s, targetPath } = resolveTarget(targetScope);
    return writeRulesAt(targetPath, s, payload);
  }

  function readWorkspaceRules() {
    return readRulesAt(resolveWorkspaceRulesPath(), 'workspace');
  }

  function writeWorkspaceRules(payload = {}) {
    return writeRulesAt(resolveWorkspaceRulesPath(), 'workspace', payload);
  }

  function applyRemoteThemePreset(body = {}) {
    if (!skinSettings || typeof skinSettings.update !== 'function') {
      throw makeHttpError(503, 'Skin settings manager unavailable');
    }
    const src = body?.patch && typeof body.patch === 'object' && !Array.isArray(body.patch)
      ? body.patch
      : (body && typeof body === 'object' && !Array.isArray(body) ? body : {});
    const patch = {};
    for (const [k, v] of Object.entries(src)) {
      if (!ALLOWED_REMOTE_THEME_KEYS.has(k)) continue;
      if (typeof v === 'boolean' || typeof v === 'string') {
        patch[k] = typeof v === 'string' ? v.trim().slice(0, 128) : v;
      }
    }
    const appliedKeys = Object.keys(patch);
    if (appliedKeys.length === 0) {
      throw makeHttpError(400, 'No valid remote theme/preset keys supplied');
    }
    const next = skinSettings.update(patch);
    if (onSettingsUpdated) {
      try { onSettingsUpdated(next); } catch {}
    }
    return {
      ok: true,
      appliedKeys,
      settings: {
        enabled: Boolean(next.enabled),
        wallpaperEnabled: next.wallpaperEnabled !== false,
        uiPreset: String(next.uiPreset || ''),
        activeThemePackId: String(next.activeThemePackId || ''),
        catppuccinAccentEnabled: Boolean(next.catppuccinAccentEnabled),
        catppuccinFlavor: String(next.catppuccinFlavor || 'mocha'),
        catppuccinAccent: String(next.catppuccinAccent || 'peach'),
        willowColorEnabled: Boolean(next.willowColorEnabled),
        willowWorkspaceColor: String(next.willowWorkspaceColor || 'blue'),
      },
    };
  }

  return {
    readGlobalRules,
    writeGlobalRules,
    readWorkspaceRules,
    writeWorkspaceRules,
    applyRemoteThemePreset,
  };
}

module.exports = {
  GLOBAL_RULES_MAX_BYTES,
  ALLOWED_REMOTE_THEME_KEYS,
  computeSha256Hex,
  createDesktopControl,
};
