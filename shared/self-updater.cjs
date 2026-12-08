/**
 * @file Antigravity-tools · In-App Atomic Self-Updater (zero external dependencies, CommonJS).
 * Adapted from AEmbers/gemineko-hive (`src/sidecar/self-updater.mjs`) under MIT License.
 * Guarantees:
 * 1. Manual check trigger by default (`backgroundPolling: false`, zero background timers);
 * 2. Fixed trusted slug `hoshinohatsuka/Antigravity-Tools` with GitHub Releases + CNB mirror fallback;
 * 3. Strict 200 MiB size cap, path-traversal & symlink rejection, core file & package integrity check;
 * 4. Atomic file sync with full rollback on error, strictly preserving `~/.antigravity-tools/` and `Antigravity-Dream-Skin/assets/gemineko-hive/`.
 */

const { execFile } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const FIXED_REPO_SLUG = 'hoshinohatsuka/Antigravity-Tools';
const MAX_ARCHIVE_BYTES = 200 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 120_000;
const METADATA_TIMEOUT_MS = 12_000;

const SELF_UPDATE_ROOT_FILES = Object.freeze([
  'package.json',
  'LICENSE',
  'README.md',
  'CHANGELOG.md',
]);

const SELF_UPDATE_SYNC_DIRS = Object.freeze([
  'shared',
  'src-hub',
  'src-labs',
  'tools',
  'Antigravity-Dream-Skin',
  'Antigravity-Cat-Widget',
  'Antigravity-Hachimi-Pet',
]);

const PROTECTED_RELATIVE_PREFIXES = Object.freeze([
  'Antigravity-Dream-Skin/assets/gemineko-hive/',
  '.antigravity-tools/',
  '.git/',
  'node_modules/',
]);

/**
 * Normalize semver string by stripping optional leading `v` and validating allowed semver syntax.
 * @param {string} raw
 * @returns {string}
 */
function normalizeReleaseVersion(raw) {
  const clean = String(raw || '').trim().replace(/^v/i, '');
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(clean)) return '';
  return clean;
}

/**
 * Strict semver comparison returning `1` (a > b), `-1` (a < b), or `0` (equal).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function compareSemver(a, b) {
  const na = normalizeReleaseVersion(a);
  const nb = normalizeReleaseVersion(b);
  if (!na && !nb) return 0;
  if (!na) return -1;
  if (!nb) return 1;

  const [coreA, preA = ''] = na.split('-', 2);
  const [coreB, preB = ''] = nb.split('-', 2);
  const partsA = coreA.split('.').map(Number);
  const partsB = coreB.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (partsA[i] > partsB[i]) return 1;
    if (partsA[i] < partsB[i]) return -1;
  }

  if (!preA && !preB) return 0;
  if (!preA) return 1;
  if (!preB) return -1;

  const idsA = preA.split('.');
  const idsB = preB.split('.');
  const maxLen = Math.max(idsA.length, idsB.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (i >= idsA.length) return -1;
    if (i >= idsB.length) return 1;
    const x = idsA[i];
    const y = idsB[i];
    const nx = /^\d+$/.test(x) ? Number(x) : null;
    const ny = /^\d+$/.test(y) ? Number(y) : null;
    if (nx !== null && ny !== null) {
      if (nx > ny) return 1;
      if (nx < ny) return -1;
    } else if (nx !== null) {
      return -1;
    } else if (ny !== null) {
      return 1;
    } else if (x !== y) {
      return x > y ? 1 : -1;
    }
  }
  return 0;
}

function validateRepoSlug(repoSlug) {
  const slug = String(repoSlug || FIXED_REPO_SLUG).trim();
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug) ? slug : '';
}

/**
 * Build release metadata API endpoints (GitHub official + CNB mirror).
 * @param {string} [repoSlug]
 * @returns {Array<{ source: string, url: string }>}
 */
function buildReleaseMetadataCandidates(repoSlug = FIXED_REPO_SLUG) {
  const slug = validateRepoSlug(repoSlug);
  if (!slug) return [];
  return [
    { source: 'github', url: `https://api.github.com/repos/${slug}/releases/latest` },
    { source: 'cnb', url: `https://api.cnb.cool/${slug}/-/releases/latest` },
  ];
}

/**
 * Build trusted archive download URL candidates (GitHub official + CNB mirror only).
 * @param {string} [repoSlug]
 * @param {string} version
 * @returns {string[]}
 */
function buildReleaseArchiveCandidates(repoSlug = FIXED_REPO_SLUG, version = '') {
  const ver = normalizeReleaseVersion(version);
  const slug = validateRepoSlug(repoSlug);
  if (!ver || !slug) return [];
  const tag = `v${ver}`;
  const ghArchive = `https://github.com/${slug}/archive/refs/tags/${tag}.tar.gz`;
  return [
    `https://codeload.github.com/${slug}/tar.gz/refs/tags/${tag}`,
    ghArchive,
    `https://cnb.cool/${slug}/-/releases/download/${tag}/Antigravity-Tools-${tag}.tar.gz`,
  ];
}

/**
 * Build trusted release checksum URL candidates (GitHub official + CNB mirror only).
 * @param {string} [repoSlug]
 * @param {string} version
 * @returns {string[]}
 */
function buildReleaseChecksumCandidates(repoSlug = FIXED_REPO_SLUG, version = '') {
  const ver = normalizeReleaseVersion(version);
  const slug = validateRepoSlug(repoSlug);
  if (!ver || !slug) return [];
  const tag = `v${ver}`;
  return [
    `https://github.com/${slug}/releases/download/${tag}/SHA256SUMS`,
    `https://github.com/${slug}/releases/download/${tag}/SHA256SUMS.txt`,
    `https://cnb.cool/${slug}/-/releases/download/${tag}/SHA256SUMS`,
    `https://cnb.cool/${slug}/-/releases/download/${tag}/Antigravity-Tools-${tag}.tar.gz.sha256`,
  ];
}

function normalizeSha256Hex(raw) {
  const hex = String(raw || '').trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(hex) ? hex : '';
}

function parseSha256Sums(text) {
  const entries = new Map();
  let singleHash = '';
  const lines = String(text || '').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const bare = normalizeSha256Hex(line);
    if (bare) {
      if (!singleHash) singleHash = bare;
      continue;
    }
    const match = /^([a-fA-F0-9]{64})\s+[* ]?(.+)$/.exec(line);
    if (!match) continue;
    const hex = match[1].toLowerCase();
    const rawName = match[2].trim().replace(/\\/g, '/');
    const baseName = path.posix.basename(rawName).toLowerCase();
    if (baseName) entries.set(baseName, hex);
    if (!singleHash) singleHash = hex;
  }
  return {
    entries,
    singleHash: entries.size <= 1 ? singleHash : '',
  };
}

function verifyFileSha256(filePath, expectedHex) {
  const normalizedExpected = normalizeSha256Hex(expectedHex);
  if (!normalizedExpected) {
    return Promise.resolve({ ok: false, expected: '', actual: '' });
  }
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const rs = fs.createReadStream(filePath);
    rs.on('error', reject);
    rs.on('data', (chunk) => hash.update(chunk));
    rs.on('end', () => {
      const actual = hash.digest('hex');
      const bufA = Buffer.from(actual, 'hex');
      const bufB = Buffer.from(normalizedExpected, 'hex');
      const ok = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
      resolve({ ok, expected: normalizedExpected, actual });
    });
  });
}

/**
 * Recursively reject symlinks anywhere inside the extracted tree.
 * @param {string} dir
 */
function assertNoSymlinks(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    const lst = fs.lstatSync(full);
    if (lst.isSymbolicLink()) {
      throw new Error(`安全拦截：更新包包含不受支持的符号链接 (${ent.name})`);
    }
    if (lst.isDirectory()) {
      assertNoSymlinks(full);
    }
  }
}

/**
 * Validate archive member entry names before extraction to reject path traversal and absolute paths.
 * @param {string[]} entryPaths
 */
function assertSafeArchiveEntries(entryPaths) {
  if (!Array.isArray(entryPaths)) return;
  for (const raw of entryPaths) {
    const entry = String(raw || '').replace(/\\/g, '/').trim();
    if (!entry) continue;
    if (
      entry.includes('\0') ||
      entry.startsWith('/') ||
      /^[A-Za-z]:/.test(entry)
    ) {
      throw new Error(`安全拦截：更新包包含非法绝对路径 (${entry})`);
    }
    const segments = entry.split('/');
    if (segments.some((seg) => seg === '..')) {
      throw new Error(`安全拦截：更新包包含路径穿越片段 (${entry})`);
    }
  }
}

/**
 * Verify extracted update directory contains valid `package.json`, no symlinks, and core suite files.
 * @param {string} extractRoot
 * @returns {{ ok: boolean, rootDir?: string, version?: string, error?: string }}
 */
function verifyExtractedAppTree(extractRoot) {
  if (!extractRoot || !fs.existsSync(extractRoot)) {
    return { ok: false, error: '解压目录不存在' };
  }
  let candidateRoot = extractRoot;
  if (!fs.existsSync(path.join(candidateRoot, 'package.json'))) {
    const subs = fs.readdirSync(extractRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.'));
    if (subs.length === 1) {
      const inner = path.join(extractRoot, subs[0].name);
      if (fs.existsSync(path.join(inner, 'package.json'))) {
        candidateRoot = inner;
      } else if (fs.existsSync(path.join(inner, 'project', 'package.json'))) {
        candidateRoot = path.join(inner, 'project');
      }
    }
  } else if (fs.existsSync(path.join(candidateRoot, 'project', 'package.json')) && !fs.existsSync(path.join(candidateRoot, 'src-hub', 'main.cjs'))) {
    candidateRoot = path.join(candidateRoot, 'project');
  }

  try {
    assertNoSymlinks(candidateRoot);
  } catch (err) {
    return { ok: false, error: err?.message || '更新包安全校验失败' };
  }

  const requiredFiles = [
    'package.json',
    'src-hub/main.cjs',
    'src-hub/preload.cjs',
    'shared/storage.cjs',
    'Antigravity-Dream-Skin/src/domain/settings.cjs',
  ];
  for (const rel of requiredFiles) {
    const full = path.join(candidateRoot, ...rel.split('/'));
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
      return { ok: false, error: `更新包不完整，缺少核心文件：${rel}` };
    }
  }

  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(candidateRoot, 'package.json'), 'utf8'));
  } catch {
    return { ok: false, error: '更新包 package.json 解析失败' };
  }
  if (pkg?.name !== 'antigravity-tools') {
    return { ok: false, error: `更新包标识不匹配（期望 antigravity-tools，实际 ${String(pkg?.name || '')}）` };
  }
  const version = normalizeReleaseVersion(pkg?.version);
  if (!version) {
    return { ok: false, error: '更新包版本号格式非法' };
  }

  return { ok: true, rootDir: candidateRoot, version };
}

function isProtectedRelativePath(normPosixRel) {
  const clean = String(normPosixRel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const low = clean.toLowerCase();
  if (low.endsWith('local.config.json') || low.endsWith('.env') || low.startsWith('.env.')) {
    return true;
  }
  for (const prefix of PROTECTED_RELATIVE_PREFIXES) {
    if (low.startsWith(prefix.toLowerCase())) return true;
  }
  return false;
}

function collectFilesRecursive(baseDir, dirName, currentDir = baseDir, out = []) {
  if (!fs.existsSync(currentDir)) return out;
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(currentDir, ent.name);
    const rel = path.relative(baseDir, full);
    const fullPosix = path.posix.join(dirName, rel.replace(/\\/g, '/'));
    if (isProtectedRelativePath(fullPosix)) continue;
    if (ent.isDirectory()) {
      collectFilesRecursive(baseDir, dirName, full, out);
    } else if (ent.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

/**
 * Atomically sync validated update files onto `targetRoot` with full backup & rollback on failure.
 * Strictly preserves protected paths (`Antigravity-Dream-Skin/assets/gemineko-hive/`, `local.config.json`, `.env`).
 * @param {string} sourceRoot
 * @param {string} targetRoot
 * @param {string} backupDir
 * @param {{ injectFailureAtRelPath?: string }} [options]
 * @returns {{ updatedFiles: number, removedFiles: number }}
 */
function syncAppFilesWithRollback(sourceRoot, targetRoot, backupDir, options = {}) {
  fs.mkdirSync(targetRoot, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });

  const injectRel = options?.injectFailureAtRelPath
    ? String(options.injectFailureAtRelPath).replace(/\\/g, '/')
    : '';
  const backedUp = new Map();
  const createdNew = [];
  const createdDirs = [];

  const ensureBackup = (relPath) => {
    if (backedUp.has(relPath)) return;
    const dst = path.join(targetRoot, relPath);
    if (fs.existsSync(dst)) {
      const bak = path.join(backupDir, relPath);
      fs.mkdirSync(path.dirname(bak), { recursive: true });
      fs.copyFileSync(dst, bak);
      backedUp.set(relPath, bak);
    } else {
      createdNew.push(relPath);
    }
  };

  let updatedFiles = 0;
  let removedFiles = 0;

  try {
    for (const file of SELF_UPDATE_ROOT_FILES) {
      const src = path.join(sourceRoot, file);
      if (!fs.existsSync(src)) continue;
      if (isProtectedRelativePath(file)) continue;
      ensureBackup(file);
      if (injectRel && file === injectRel) {
        throw new Error(`Simulated failure at ${file}`);
      }
      fs.copyFileSync(src, path.join(targetRoot, file));
      updatedFiles += 1;
    }

    for (const dirName of SELF_UPDATE_SYNC_DIRS) {
      const srcSub = path.join(sourceRoot, dirName);
      if (!fs.existsSync(srcSub)) continue;
      const dstSub = path.join(targetRoot, dirName);
      if (!fs.existsSync(dstSub)) {
        fs.mkdirSync(dstSub, { recursive: true });
        createdDirs.push(dstSub);
      }

      const srcRels = collectFilesRecursive(srcSub, dirName);
      const expectedSet = new Set(srcRels.map((r) => r.replace(/\\/g, '/').toLowerCase()));

      for (const rel of srcRels) {
        const fullRel = path.join(dirName, rel);
        const normPosix = fullRel.replace(/\\/g, '/');
        if (isProtectedRelativePath(normPosix)) continue;
        ensureBackup(fullRel);
        if (injectRel && (normPosix === injectRel || path.posix.basename(normPosix) === injectRel)) {
          throw new Error(`Simulated failure at ${normPosix}`);
        }
        const dstFile = path.join(dstSub, rel);
        fs.mkdirSync(path.dirname(dstFile), { recursive: true });
        fs.copyFileSync(path.join(srcSub, rel), dstFile);
        updatedFiles += 1;
      }

      const existingDstRels = collectFilesRecursive(dstSub, dirName);
      for (const rel of existingDstRels) {
        const normLow = rel.replace(/\\/g, '/').toLowerCase();
        const fullPosix = `${dirName}/${rel.replace(/\\/g, '/')}`;
        if (isProtectedRelativePath(fullPosix)) continue;
        if (!expectedSet.has(normLow)) {
          const fullRel = path.join(dirName, rel);
          ensureBackup(fullRel);
          try {
            fs.rmSync(path.join(dstSub, rel), { force: true });
            removedFiles += 1;
          } catch {}
        }
      }
    }

    return { updatedFiles, removedFiles };
  } catch (err) {
    for (const rel of createdNew) {
      try { fs.rmSync(path.join(targetRoot, rel), { force: true }); } catch {}
    }
    for (const [rel, bak] of backedUp.entries()) {
      try {
        const dst = path.join(targetRoot, rel);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(bak, dst);
      } catch {}
    }
    for (const dir of createdDirs.reverse()) {
      try {
        if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
      } catch {}
    }
    throw err;
  }
}

/**
 * Create an in-app manual self-updater service (`backgroundPolling` is strictly `false`).
 * @param {object} options
 */
function createSelfUpdaterService(options = {}) {
  const repoRoot = path.resolve(options.repoRoot || process.cwd());
  const currentVersion = normalizeReleaseVersion(options.currentVersion) || String(options.currentVersion || '0.7.3');
  const fetchFn = typeof options.fetchFn === 'function'
    ? options.fetchFn
    : (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  const nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();
  const isGitRepo = fs.existsSync(path.join(repoRoot, '.git'));
  const maxArchiveBytes = Number.isFinite(Number(options.maxArchiveBytes)) && Number(options.maxArchiveBytes) > 0
    ? Math.trunc(Number(options.maxArchiveBytes))
    : MAX_ARCHIVE_BYTES;

  let inFlightUpdate = null;
  let status = {
    state: 'idle', // idle | checking | up-to-date | update-available | downloading | verifying | applying | done | error
    backgroundPolling: false,
    repoSlug: FIXED_REPO_SLUG,
    currentVersion,
    latestVersion: '',
    hasUpdate: false,
    releaseUrl: '',
    releaseNotes: '',
    sourceLabel: '',
    message: '手动检查更新就绪（后台轮询默认关闭）',
    lastCheckedAt: 0,
    lastUpdatedAt: 0,
    lastError: '',
    updatedFiles: 0,
    isGitRepo,
    canApplyInPlace: !isGitRepo || Boolean(options.allowGitRepo),
    protectedPaths: Object.freeze([
      '~/.antigravity-tools/',
      'Antigravity-Dream-Skin/assets/gemineko-hive/',
    ]),
  };

  function emit(patch) {
    status = { ...status, ...patch, backgroundPolling: false, repoSlug: FIXED_REPO_SLUG };
    try { options.onProgress?.({ ...status }); } catch {}
    return { ...status };
  }

  async function checkForUpdates(checkOpts = {}) {
    if (!fetchFn) {
      const msg = '当前运行时不支持网络检查，请稍后重试';
      emit({ state: 'error', lastError: msg, message: msg, lastCheckedAt: nowFn() });
      return { ok: false, error: msg, status: getStatus() };
    }

    const candidates = Array.isArray(checkOpts.metadataCandidates) && checkOpts.metadataCandidates.length > 0
      ? checkOpts.metadataCandidates
      : (Array.isArray(options.metadataCandidates) && options.metadataCandidates.length > 0
          ? options.metadataCandidates
          : buildReleaseMetadataCandidates(FIXED_REPO_SLUG));

    emit({ state: 'checking', message: '正在从 GitHub / CNB 检查最新版本…', lastError: '' });

    const errors = [];
    for (const item of candidates) {
      const url = typeof item === 'string' ? item : item?.url;
      const sourceLabel = (typeof item === 'object' && item?.source) ? item.source : 'release-api';
      if (!url) continue;

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), METADATA_TIMEOUT_MS);
      timer.unref?.();
      try {
        const res = await fetchFn(url, {
          signal: ctrl.signal,
          headers: {
            'User-Agent': `Antigravity-Tools/${currentVersion}`,
            Accept: 'application/vnd.github+json, application/json',
          },
        });
        if (!res || !res.ok) {
          errors.push(`${sourceLabel} -> HTTP ${res?.status || 'ERR'}`);
          continue;
        }
        const json = await res.json();
        const rawVer = json?.tag_name || json?.version || json?.name || '';
        const latestVersion = normalizeReleaseVersion(rawVer);
        if (!latestVersion) {
          errors.push(`${sourceLabel} -> invalid version (${String(rawVer).slice(0, 32)})`);
          continue;
        }
        const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
        const releaseUrl = typeof json?.html_url === 'string' && json.html_url.trim()
          ? json.html_url.trim()
          : `https://github.com/${FIXED_REPO_SLUG}/releases/tag/v${latestVersion}`;
        const releaseNotes = String(json?.body || '').replace(/\r\n/g, '\n').trim().slice(0, 600);
        emit({
          state: hasUpdate ? 'update-available' : 'up-to-date',
          latestVersion,
          hasUpdate,
          releaseUrl,
          releaseNotes,
          sourceLabel,
          lastCheckedAt: nowFn(),
          lastError: '',
          message: hasUpdate
            ? `发现新版本 v${latestVersion}（当前 v${currentVersion} · 来源 ${sourceLabel}）`
            : `当前已是最新版本 v${currentVersion}（来源 ${sourceLabel}）`,
        });
        return {
          ok: true,
          hasUpdate,
          currentVersion,
          latestVersion,
          releaseUrl,
          source: sourceLabel,
          status: getStatus(),
        };
      } catch (err) {
        errors.push(`${sourceLabel} -> ${err?.name === 'AbortError' ? '超时' : (err?.message || String(err))}`);
      } finally {
        clearTimeout(timer);
      }
    }

    const msg = `版本检查失败：${errors[0] || '所有源均不可达'}`;
    emit({ state: 'error', lastError: msg, message: msg, lastCheckedAt: nowFn() });
    return { ok: false, error: msg, errors, status: getStatus() };
  }

  async function downloadArchiveWithFallback(candidates, destPath) {
    if (!fetchFn) throw new Error('fetch 不可用，无法下载更新包');
    const errors = [];
    for (let i = 0; i < candidates.length; i += 1) {
      const url = candidates[i];
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), DOWNLOAD_TIMEOUT_MS);
      timer.unref?.();
      try {
        const res = await fetchFn(url, {
          signal: ctrl.signal,
          redirect: 'follow',
          headers: { 'User-Agent': `Antigravity-Tools/${currentVersion}` },
        });
        if (!res || !res.ok) {
          errors.push(`${url} -> HTTP ${res?.status || 'ERR'}`);
          continue;
        }

        const headerLen = Number(res.headers?.get?.('content-length') || 0);
        if (Number.isFinite(headerLen) && headerLen > maxArchiveBytes) {
          errors.push(`${url} -> Content-Length 超出 ${Math.round(maxArchiveBytes / 1024 / 1024)}MB 安全上限`);
          continue;
        }

        let buf;
        if (res.body && typeof res.body.getReader === 'function') {
          const reader = res.body.getReader();
          const chunks = [];
          let totalBytes = 0;
          let exceeded = false;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const part = Buffer.from(value);
            totalBytes += part.length;
            if (totalBytes > maxArchiveBytes) {
              exceeded = true;
              try { await reader.cancel(); } catch {}
              break;
            }
            chunks.push(part);
          }
          if (exceeded) {
            errors.push(`${url} -> 超出 ${Math.round(maxArchiveBytes / 1024 / 1024)}MB 安全上限`);
            continue;
          }
          buf = Buffer.concat(chunks, totalBytes);
        } else {
          const ab = await res.arrayBuffer();
          buf = Buffer.from(ab);
        }

        if (buf.length < 1024) {
          errors.push(`${url} -> 响应体积过小 (${buf.length}B)`);
          continue;
        }
        if (buf.length > maxArchiveBytes) {
          errors.push(`${url} -> 超出 ${Math.round(maxArchiveBytes / 1024 / 1024)}MB 安全上限`);
          continue;
        }

        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.writeFileSync(destPath, buf);
        return { url, bytes: buf.length };
      } catch (err) {
        try { fs.rmSync(destPath, { force: true }); } catch {}
        errors.push(`${url} -> ${err?.name === 'AbortError' ? '下载超时' : (err?.message || String(err))}`);
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error(`更新包下载失败：${errors[0] || '网络不可达'}`);
  }

  async function defaultExtractTarGz(archivePath, extractDir) {
    const listed = await execFileAsync('tar', ['-tzf', archivePath], {
      windowsHide: true,
      timeout: 20_000,
    });
    const entryLines = String(listed?.stdout || '').split(/\r?\n/).filter(Boolean);
    assertSafeArchiveEntries(entryLines);
    fs.mkdirSync(extractDir, { recursive: true });
    await execFileAsync('tar', ['-xzf', archivePath, '-C', extractDir], {
      windowsHide: true,
      timeout: 30_000,
    });
  }

  async function fetchExpectedSha256(checksumCandidates, archiveUrl, requireChecksum) {
    if (!fetchFn || !Array.isArray(checksumCandidates) || checksumCandidates.length === 0) {
      if (requireChecksum) {
        throw new Error('缺少官方 SHA-256 校验清单地址，已中止更新');
      }
      return '';
    }
    let archiveBaseName = '';
    try {
      archiveBaseName = path.posix.basename(new URL(archiveUrl).pathname).toLowerCase();
    } catch {
      archiveBaseName = '';
    }
    const errors = [];
    for (const url of checksumCandidates) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), METADATA_TIMEOUT_MS);
      timer.unref?.();
      try {
        const res = await fetchFn(url, {
          signal: ctrl.signal,
          redirect: 'follow',
          headers: { 'User-Agent': `Antigravity-Tools/${currentVersion}` },
        });
        if (!res || !res.ok) {
          errors.push(`${url} -> HTTP ${res?.status || 'ERR'}`);
          continue;
        }
        const text = await res.text();
        if (Buffer.byteLength(text, 'utf8') > 128 * 1024) {
          errors.push(`${url} -> 校验清单体积异常`);
          continue;
        }
        const parsed = parseSha256Sums(text);
        if (archiveBaseName && parsed.entries.has(archiveBaseName)) {
          return parsed.entries.get(archiveBaseName);
        }
        if (parsed.singleHash) {
          return parsed.singleHash;
        }
        throw new Error(`校验清单 (${url}) 中未找到有效的 SHA-256 摘要`);
      } catch (err) {
        if (/校验清单/.test(err?.message || '')) throw err;
        errors.push(`${url} -> ${err?.name === 'AbortError' ? '超时' : (err?.message || String(err))}`);
      } finally {
        clearTimeout(timer);
      }
    }
    if (requireChecksum) {
      throw new Error(`无法获取官方 SHA-256 校验清单：${errors[0] || '网络不可达'}`);
    }
    return '';
  }

  async function executeApplyUpdate(applyOpts = {}) {
    if (isGitRepo && !options.allowGitRepo) {
      const msg = '当前处于 Git 开发源码仓库，为保护未提交代码已拦截覆盖安装；请使用 git pull 更新。';
      emit({ state: 'error', message: msg, lastError: msg });
      return { ok: false, blockedByGitRepo: true, error: msg, status: getStatus() };
    }

    const workDir = path.join(os.tmpdir(), `agy-tools-self-update-${process.pid}-${nowFn()}`);
    const archivePath = path.join(workDir, 'release.tar.gz');
    const extractDir = path.join(workDir, 'extracted');
    const backupDir = path.join(workDir, 'backup');

    try {
      let targetVersion = normalizeReleaseVersion(applyOpts.targetVersion);
      if (!targetVersion) {
        const chk = await checkForUpdates(applyOpts);
        if (!chk.ok) throw new Error(chk.error || '版本检查失败');
        targetVersion = chk.latestVersion;
      }

      if (!applyOpts.force && compareSemver(targetVersion, currentVersion) <= 0) {
        emit({ state: 'up-to-date', message: `当前已是最新版本 v${currentVersion}`, latestVersion: targetVersion, hasUpdate: false });
        return { ok: true, alreadyLatest: true, currentVersion, latestVersion: targetVersion, status: getStatus() };
      }

      const candidates = Array.isArray(applyOpts.archiveCandidates) && applyOpts.archiveCandidates.length > 0
        ? applyOpts.archiveCandidates
        : buildReleaseArchiveCandidates(FIXED_REPO_SLUG, targetVersion);
      if (!candidates.length) {
        throw new Error(`无法为 v${targetVersion} 构造合法下载地址`);
      }

      emit({ state: 'downloading', message: `正在下载 v${targetVersion} 更新包…`, lastError: '' });
      const dlRes = await downloadArchiveWithFallback(candidates, archivePath);

      const requireChecksum = Boolean(applyOpts.requireChecksum ?? options.requireChecksum);
      let expectedSha256 = normalizeSha256Hex(applyOpts.expectedSha256 ?? options.expectedSha256);
      if (!expectedSha256) {
        const checksumCandidates = Array.isArray(applyOpts.checksumCandidates)
          ? applyOpts.checksumCandidates
          : (Array.isArray(applyOpts.archiveCandidates) || applyOpts.checksumCandidates === false
            ? []
            : buildReleaseChecksumCandidates(FIXED_REPO_SLUG, targetVersion));
        if (checksumCandidates.length > 0) {
          expectedSha256 = await fetchExpectedSha256(checksumCandidates, dlRes.url, requireChecksum);
        } else if (requireChecksum) {
          throw new Error('缺少官方 SHA-256 校验摘要，已拒绝安装未校验更新包');
        }
      }

      let checksumVerified = false;
      let archiveSha256 = '';
      if (expectedSha256) {
        emit({ state: 'verifying', message: `正在校验 v${targetVersion} SHA-256 数字摘要与完整性…` });
        const sumCheck = await verifyFileSha256(archivePath, expectedSha256);
        archiveSha256 = sumCheck.actual;
        if (!sumCheck.ok) {
          throw new Error(`安全拦截：更新包 SHA-256 校验不匹配（预期 ${sumCheck.expected.slice(0, 12)}…，实际 ${sumCheck.actual.slice(0, 12)}…）`);
        }
        checksumVerified = true;
      } else {
        emit({ state: 'verifying', message: `正在校验 v${targetVersion} 压缩包与完整性…` });
      }
      const extractFn = typeof applyOpts.extractFn === 'function'
        ? applyOpts.extractFn
        : (typeof options.extractFn === 'function' ? options.extractFn : defaultExtractTarGz);
      await extractFn(archivePath, extractDir);

      const verified = verifyExtractedAppTree(extractDir);
      if (!verified.ok || !verified.rootDir) {
        throw new Error(verified.error || '更新包完整性校验失败');
      }
      if (!applyOpts.force && compareSemver(verified.version, currentVersion) <= 0) {
        emit({ state: 'up-to-date', message: `包版本 v${verified.version} 不高于当前版本 v${currentVersion}` });
        return { ok: true, alreadyLatest: true, currentVersion, latestVersion: verified.version, status: getStatus() };
      }

      emit({ state: 'applying', message: `正在原子安装 v${verified.version}（保留全部用户数据与隔离资产）…` });
      const syncRes = syncAppFilesWithRollback(verified.rootDir, repoRoot, backupDir, {
        injectFailureAtRelPath: applyOpts.injectFailureAtRelPath || options.injectFailureAtRelPath,
      });

      emit({
        state: 'done',
        latestVersion: verified.version,
        hasUpdate: false,
        updatedFiles: syncRes.updatedFiles,
        lastUpdatedAt: nowFn(),
        message: `已完成原子更新至 v${verified.version}（更新 ${syncRes.updatedFiles} 个文件）`,
      });
      return {
        ok: true,
        updated: true,
        checksumVerified,
        ...(archiveSha256 ? { sha256: archiveSha256 } : {}),
        fromVersion: currentVersion,
        toVersion: verified.version,
        updatedFiles: syncRes.updatedFiles,
        removedFiles: syncRes.removedFiles,
        status: getStatus(),
      };
    } catch (err) {
      const msg = err?.message || String(err);
      emit({ state: 'error', message: `更新失败（已自动回滚）：${msg}`, lastError: msg });
      return { ok: false, error: msg, status: getStatus() };
    } finally {
      try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
    }
  }

  function getStatus() {
    return { ...status };
  }

  return {
    getStatus,
    checkForUpdates,
    downloadArchiveWithFallback,
    applyUpdate(opts = {}) {
      if (inFlightUpdate) return inFlightUpdate;
      inFlightUpdate = executeApplyUpdate(opts).finally(() => {
        inFlightUpdate = null;
      });
      return inFlightUpdate;
    },
  };
}

module.exports = {
  FIXED_REPO_SLUG,
  MAX_ARCHIVE_BYTES,
  DOWNLOAD_TIMEOUT_MS,
  METADATA_TIMEOUT_MS,
  SELF_UPDATE_ROOT_FILES,
  SELF_UPDATE_SYNC_DIRS,
  PROTECTED_RELATIVE_PREFIXES,
  normalizeReleaseVersion,
  compareSemver,
  buildReleaseMetadataCandidates,
  buildReleaseArchiveCandidates,
  buildReleaseChecksumCandidates,
  parseSha256Sums,
  verifyFileSha256,
  assertNoSymlinks,
  assertSafeArchiveEntries,
  verifyExtractedAppTree,
  syncAppFilesWithRollback,
  createSelfUpdaterService,
};
