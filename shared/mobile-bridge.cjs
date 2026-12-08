/**
 * @file Antigravity-tools · Desktop Mobile Bridge (`/api/mobile/*`, zero external dependencies, CommonJS).
 * Adapted from AEmbers/gemineko-hive (`src/sidecar/mobile-bridge.mjs`) under MIT License.
 * Security & performance hardened:
 * 1. Loopback-only admin routes (no wildcard CORS) + 6-digit single-use pairing code + 5-failure lockout + 256-bit constant-time Bearer Token;
 * 2. Isolated mobile SSE pool (max 16 clients, 20s heartbeat) + bounded ACP tunnels (max 4, zero shell injection);
 * 3. Async streaming SHA-256 (`fs.createReadStream`) + 1024-entry FIFO `fileHashCache` + Range 206 / 416 / 304 ETag delivery;
 * 4. Remote read-only file endpoint blocking path traversal, symlink escape, system dirs, `.env`, SSH keys, and `mcp_config.json`.
 */

const { spawn: spawnChild } = require('node:child_process');
const { createHash, randomBytes, randomInt, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  decodeThemeShareCode,
  encodeThemeShareCode,
} = require('../Antigravity-Dream-Skin/src/domain/css-theme-store.cjs');
const {
  WIDGET_SLOT_CATALOG,
  WIDGET_SLOT_MAP,
  createWidgetPackManager,
  decodeWidgetShareCode,
  encodeWidgetShareCode,
  sanitizeWidgetPack,
} = require('../Antigravity-Dream-Skin/src/domain/widget-store.cjs');
const {
  PUBLIC_EASTER_EGG_CATALOG,
  PUBLIC_EASTER_EGG_IDS,
  ALLOWED_EASTER_EGG_IDS,
} = require('../Antigravity-Dream-Skin/src/host/easter-eggs-runtime.cjs');
const {
  createDesktopLiveService,
  redactSensitiveText,
} = require('./desktop-live.cjs');

const MOBILE_BRIDGE_PROTOCOL = 1;
const MAX_MOBILE_SSE_CLIENTS = 16;
const MAX_ACP_TUNNELS = 4;
const MAX_FILE_HASH_CACHE_ENTRIES = 1024;
const DEFAULT_ACP_APP_DATA_DIR = 'antigravity';
const DEFAULT_PAIR_CODE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_ACTIVE_PAIR_CODES = 3;
const DEFAULT_MAX_PAIR_FAILURES = 5;
const DEFAULT_MOBILE_HEARTBEAT_MS = 20_000;
const DEFAULT_MOBILE_MAX_BODY_BYTES = 1024 * 1024;
const PAIR_EXCHANGE_MAX_BODY_BYTES = 16 * 1024;
const READABLE_TEXT_MAX_BYTES = 512 * 1024;
const READABLE_TEXT_TRUNCATED_BYTES = 512 * 1024;
const READABLE_BINARY_PROBE_BYTES = 8 * 1024;
const READABLE_IMAGE_MAX_BYTES = 15 * 1024 * 1024;
const MOBILE_UPLOAD_MAX_BYTES = 15 * 1024 * 1024;
const MAX_WIDGET_DOWNLOAD_BYTES = 64 * 1024;

const MOBILE_UPLOAD_ALLOWED_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp',
  '.txt', '.md', '.json', '.log', '.pdf',
]);

const MOBILE_ASSET_MIME_MAP = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
});

const READABLE_IMAGE_MIME_MAP = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
});

const READABLE_MARKDOWN_EXTS = new Set(['.md', '.markdown', '.mdx']);

const MOBILE_CORS_HEADERS = Object.freeze({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Sidecar-Token, X-File-Name, Range, If-None-Match',
  'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, ETag, Content-Length',
});

const LOCAL_PAIR_ADMIN_PATHS = new Set([
  '/api/mobile/pair/start',
  '/api/mobile/pair/devices',
  '/api/mobile/pair/revoke',
]);

const DEVICE_ROLE_UPDATE_RE = /^\/api\/mobile\/devices\/([^/]+)\/role$/;
const DESKTOP_SESSION_WRITE_RE = /^\/api\/mobile\/desktop\/sessions\/([^/]+)\/(?:message|stream)$/;
const DESKTOP_SESSION_READ_RE = /^\/api\/mobile\/desktop\/sessions\/([^/]+)\/transcript$/;
const CAPABILITY_NAMES = Object.freeze([
  'mobileSyncReadOnly',
  'mobileBidirectionalChat',
  'mobileRemoteControl',
  'mobileReverseTunnel',
]);
const EXTRA_VOICE_ROLES = new Set(['hydrogen', 'carbon', 'claude', 'gpt']);
const VOICE_PACK_FILE_RE = /^audio\/voices\/(hydrogen|carbon|claude|gpt)\/([a-z0-9][a-z0-9_-]{0,60})\.mp3$/i;
const DEVICE_ID_RE = /^[a-zA-Z0-9._:-]{2,80}$/;
const PAIR_CODE_RE = /^\d{6}$/;
const ACP_APP_DATA_DIR_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const WIDGET_DOWNLOAD_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,63}$/;

const SENSITIVE_EXACT_SEGMENTS = new Set([
  '.env',
  '.ssh',
  '.gnupg',
  '.aws',
  '.kube',
  'id_rsa',
  'id_ed25519',
  'id_ecdsa',
  'id_dsa',
  'antigravity-oauth-token',
  'auth.json',
  'credentials.json',
  '.credentials.json',
  'oauth_creds.json',
  'secrets.json',
  'mcp_config.json',
  'runtime-endpoint.json',
  'mobile-bridge-state.json',
  'state.vscdb',
  '.netrc',
  '.npmrc',
  '.pypirc',
  'cookies',
  'login data',
  'web data',
  'local state',
  '.git-credentials',
  'token.json',
  'tokens.json',
]);

const SENSITIVE_EXT_RE = /\.(pem|key|p12|pfx|kdbx|jks)$/i;
const SENSITIVE_SECRET_FILE_RE = /^(?:\.?credentials|secrets?|oauth[_-]?creds?|auth-?token|tokens?)s?\.(?:json|ya?ml|txt|ini|toml|env)$/i;

function normalizeDeviceRole(rawRole) {
  return rawRole === 'member' ? 'member' : 'admin';
}

function isLocalAdminPath(pathname) {
  return LOCAL_PAIR_ADMIN_PATHS.has(pathname) || DEVICE_ROLE_UPDATE_RE.test(pathname);
}

function sha256Hex(input) {
  return createHash('sha256').update(input).digest('hex');
}

/**
 * Compute SHA-256 digest asynchronously using streaming `fs.createReadStream` (never blocks event loop).
 * @param {string} absPath
 * @returns {Promise<string>}
 */
function computeFileSha256Async(absPath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = fs.createReadStream(absPath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', (err) => reject(err));
  });
}

function safeEqualStrings(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

function safeEqualHexDigests(hexA, hexB) {
  if (typeof hexA !== 'string' || typeof hexB !== 'string') return false;
  if (hexA.length !== 64 || hexB.length !== 64) return false;
  try {
    const ba = Buffer.from(hexA, 'hex');
    const bb = Buffer.from(hexB, 'hex');
    if (ba.length !== 32 || bb.length !== 32) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

/**
 * Determine whether client address is a strict loopback address (`127.*`, `::1`, `::ffff:127.*`).
 * @param {string} rawAddr
 * @returns {boolean}
 */
function isLoopbackAddress(rawAddr) {
  const cleaned = String(rawAddr || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/%.+$/, '');
  if (!cleaned) return false;
  if (cleaned === '127.0.0.1' || cleaned === '::1' || cleaned === '::ffff:127.0.0.1') return true;
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(cleaned)) return true;
  if (/^::ffff:127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(cleaned)) return true;
  return false;
}

/**
 * Validate HTTP `Host` header is loopback (`127.0.0.1`, `localhost`, `[::1]` with optional valid port).
 * @param {string} rawHost
 * @returns {boolean}
 */
function isLoopbackHostHeader(rawHost) {
  const val = String(rawHost || '').trim().toLowerCase();
  if (!val) return false;
  const m = /^(127\.0\.0\.1|localhost|\[::1\])(?::(\d{1,5}))?$/.exec(val);
  if (!m) return false;
  if (m[2] !== undefined) {
    const port = Number(m[2]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
  }
  return true;
}

/**
 * Validate HTTP `Origin` header for local admin routes (absent is allowed for non-browser calls; present must be loopback HTTP).
 * @param {string | undefined} rawOrigin
 * @returns {boolean}
 */
function isAllowedLoopbackOriginHeader(rawOrigin) {
  if (rawOrigin === undefined) return true;
  const val = String(rawOrigin).trim().toLowerCase();
  if (!val) return false;
  const m = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::(\d{1,5}))?$/.exec(val);
  if (!m) return false;
  if (m[2] !== undefined) {
    const port = Number(m[2]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
  }
  return true;
}

function isValidWidgetDownloadId(val) {
  return typeof val === 'string' && WIDGET_DOWNLOAD_ID_RE.test(val);
}

/**
 * Validate `app_data_dir` query parameter for ACP tunnels (blocks injection/traversal).
 * @param {string} val
 * @returns {boolean}
 */
function isValidAcpAppDataDir(val) {
  if (typeof val !== 'string') return false;
  if (val === '.' || val === '..' || val.includes('..')) return false;
  return ACP_APP_DATA_DIR_RE.test(val);
}

/**
 * Resolve local `agy` executable path without shell expansion.
 */
function resolveAgyBinary(env = process.env, fsExists = fs.existsSync, platform = process.platform) {
  const fromEnv = typeof env?.AGY_BIN === 'string' ? env.AGY_BIN.trim() : '';
  if (fromEnv && !fromEnv.includes('\0')) return fromEnv;
  if (platform === 'win32') {
    const localAppData = typeof env?.LOCALAPPDATA === 'string' ? env.LOCALAPPDATA.trim() : '';
    if (localAppData) {
      const winCandidate = path.win32.join(localAppData, 'agy', 'bin', 'agy.exe');
      try {
        if (fsExists(winCandidate)) return winCandidate;
      } catch {}
    }
  }
  return 'agy';
}

/**
 * Spawn official `agy acp --stdio` safely with `shell: false`.
 */
function spawnAgyProcess(appDataDir, opts = {}) {
  if (!isValidAcpAppDataDir(appDataDir)) {
    throw new Error('Invalid app_data_dir');
  }
  const env = opts.env || process.env;
  const fsExists = typeof opts.fsExists === 'function' ? opts.fsExists : fs.existsSync;
  const platform = opts.platform || process.platform;
  const spawnFn = typeof opts.spawnFn === 'function' ? opts.spawnFn : spawnChild;
  const agyBin = resolveAgyBinary(env, fsExists, platform);
  return spawnFn(agyBin, ['acp', '--stdio', '--app-data-dir', appDataDir], {
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function normalizeReadableFilePath(rawInput, platform = process.platform) {
  if (typeof rawInput !== 'string') return '';
  let raw = rawInput.trim();
  if (!raw || /[\0\r\n]/.test(raw)) return '';

  if (/^file:\/\//i.test(raw)) {
    const localhostMatch = /^file:\/\/localhost(\/.*)$/i.exec(raw);
    const tripleSlashMatch = /^file:\/\/\/(.*)$/i.exec(raw);
    const driveMatch = /^file:\/\/([a-zA-Z]:[\\/].*)$/i.exec(raw);
    if (localhostMatch) raw = localhostMatch[1];
    else if (tripleSlashMatch) raw = `/${tripleSlashMatch[1]}`;
    else if (driveMatch) raw = driveMatch[1];
    else return '';
  }

  raw = raw.replace(/(?:%[0-9a-fA-F]{2})+/g, (seq) => {
    try {
      return decodeURIComponent(seq);
    } catch {
      return seq;
    }
  });

  raw = raw.trim();
  if (!raw || /[\0\r\n]/.test(raw)) return '';
  if (/^[\\/]{2}/.test(raw)) return '';
  if (raw.split(/[\\/]/).some((seg) => seg === '..')) return '';

  if (/^\/[a-zA-Z]:(?:[\\/]|$)/.test(raw)) {
    raw = raw.slice(1);
  }

  const isWinDrive = /^[a-zA-Z]:[\\/]/.test(raw);
  if (platform === 'win32' || isWinDrive) {
    if (!/^[a-zA-Z]:[\\/]/.test(raw) || !path.win32.isAbsolute(raw)) return '';
    const resolved = path.win32.resolve(raw);
    if (resolved.startsWith('\\\\') || !/^[a-zA-Z]:\\/.test(resolved)) return '';
    return resolved;
  }

  if (!path.posix.isAbsolute(raw)) return '';
  return path.posix.resolve(raw);
}

/**
 * Enforce strict blocklist against credentials, private keys, MCP configs, and protected system dirs.
 * @param {string} targetPath
 * @returns {boolean}
 */
function isSensitiveReadablePath(targetPath) {
  const raw = String(targetPath || '').trim();
  if (!raw) return false;
  const norm = raw.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
  const segments = norm.split('/').filter(Boolean);
  for (const seg of segments) {
    if (
      SENSITIVE_EXACT_SEGMENTS.has(seg) ||
      seg.startsWith('.env.') ||
      seg.startsWith('antigravity-oauth-token.') ||
      seg.startsWith('state.vscdb.') ||
      seg.startsWith('state.vscdb-') ||
      SENSITIVE_EXT_RE.test(seg) ||
      SENSITIVE_SECRET_FILE_RE.test(seg)
    ) {
      return true;
    }
  }
  const posixPath = norm.replace(/^[a-z]:(?=\/)/, '');
  if (
    /(?:^|\/)windows\/(?:system32|syswow64|ntds)(?:\/|$)/.test(posixPath) ||
    /^\/etc\/(?:shadow|gshadow|sudoers)(?:$|\/|\.|-)/.test(posixPath) ||
    /^\/(?:proc|sys)(?:\/|$)/.test(posixPath)
  ) {
    return true;
  }
  return false;
}

function parseMultipartFileUpload(contentType, bodyBuf) {
  const ct = String(contentType || '');
  const bm = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(ct);
  if (!bm) {
    return { ok: false, error: 'Missing multipart boundary' };
  }
  const boundary = (bm[1] || bm[2] || '').trim();
  if (!boundary || !Buffer.isBuffer(bodyBuf) || bodyBuf.length === 0) {
    return { ok: false, error: 'Invalid multipart upload body' };
  }
  const delim = Buffer.from(`--${boundary}`, 'latin1');
  const crlfcrlf = Buffer.from('\r\n\r\n', 'latin1');

  let pos = bodyBuf.indexOf(delim);
  while (pos !== -1) {
    pos += delim.length;
    if (bodyBuf[pos] === 0x2d && bodyBuf[pos + 1] === 0x2d) break; // -- closing
    if (bodyBuf[pos] === 0x0d && bodyBuf[pos + 1] === 0x0a) pos += 2;
    else if (bodyBuf[pos] === 0x0a) pos += 1;

    const headerEnd = bodyBuf.indexOf(crlfcrlf, pos);
    if (headerEnd === -1) break;
    const headerText = bodyBuf.subarray(pos, headerEnd).toString('utf8');
    const dataStart = headerEnd + crlfcrlf.length;
    const nextDelim = bodyBuf.indexOf(delim, dataStart);
    if (nextDelim === -1) break;

    let dataEnd = nextDelim;
    if (dataEnd >= 2 && bodyBuf[dataEnd - 2] === 0x0d && bodyBuf[dataEnd - 1] === 0x0a) {
      dataEnd -= 2;
    } else if (dataEnd >= 1 && bodyBuf[dataEnd - 1] === 0x0a) {
      dataEnd -= 1;
    }

    const starMatch = /filename\*\s*=\s*(?:utf-8''|UTF-8'')([^;\r\n]+)/i.exec(headerText);
    const plainMatch = /filename\s*=\s*"([^"\r\n]+)"/i.exec(headerText) || /filename\s*=\s*([^;\r\n\s]+)/i.exec(headerText);
    let rawName = '';
    if (starMatch && starMatch[1]) {
      try { rawName = decodeURIComponent(starMatch[1].trim()); } catch { rawName = starMatch[1].trim(); }
    } else if (plainMatch && plainMatch[1]) {
      rawName = plainMatch[1].trim();
    }
    if (rawName) {
      return {
        ok: true,
        filename: rawName,
        buffer: bodyBuf.subarray(dataStart, dataEnd),
      };
    }
    pos = nextDelim;
  }
  return { ok: false, error: 'Multipart payload contains no file part' };
}

function sanitizeUploadFileName(rawName) {
  const raw = String(rawName || '').trim();
  if (!raw || /[\0\r\n]/.test(raw)) {
    return { ok: false, error: 'Missing or invalid upload file name' };
  }
  const base = path.posix.basename(raw.replace(/\\/g, '/'));
  let safe = base
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]+/g, '_')
    .replace(/\.{2,}/g, '.')
    .trim();
  if (!safe || safe === '.' || safe === '..') {
    return { ok: false, error: 'Invalid upload file name' };
  }
  const ext = path.extname(safe).toLowerCase();
  if (!ext || !MOBILE_UPLOAD_ALLOWED_EXTS.has(ext)) {
    return { ok: false, error: `Unsupported upload file extension: ${ext || '(none)'}` };
  }
  const stem = safe.slice(0, safe.length - ext.length);
  if (!stem || stem === '.' || stem === '..') {
    return { ok: false, error: 'Invalid upload file name' };
  }
  if (Array.from(stem).length > 120) {
    safe = `${Array.from(stem).slice(0, 120).join('')}${ext}`;
  }
  return { ok: true, safeName: safe, ext };
}

function isPrivateLanIpv4(ip) {
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(ip)) return 3;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip)) return 2;
  const m172 = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(ip);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return 1;
  return 0;
}

function discoverLanIpv4Addresses(getInterfaces = os.networkInterfaces) {
  let ifaces = {};
  try {
    ifaces = getInterfaces() || {};
  } catch {
    ifaces = {};
  }
  const candidates = [];
  const seen = new Set();
  for (const [ifaceName, entries] of Object.entries(ifaces)) {
    if (!Array.isArray(entries)) continue;
    const lowName = String(ifaceName || '').toLowerCase();
    if (/(singbox|tun\d*|tap\d*|clash|mihomo|utun|wireguard|wg\d+)/.test(lowName)) continue;
    const looksVirtual = /(vethernet|wsl|docker|virtualbox|vmware|hyper-v|tailscale|zerotier|loopback)/.test(lowName);
    for (const ent of entries) {
      if (!ent || ent.internal) continue;
      const isV4 = ent.family === 'IPv4' || ent.family === 4;
      if (!isV4 || !ent.address) continue;
      const ip = String(ent.address).trim();
      if (!ip || ip.startsWith('127.') || ip.startsWith('169.254.') || seen.has(ip)) continue;
      seen.add(ip);
      const privRank = isPrivateLanIpv4(ip);
      candidates.push({ ip, score: (looksVirtual ? 0 : 10) + privRank });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates.map((c) => c.ip);
}

/**
 * Parse a single HTTP `Range: bytes=...` header safely.
 * @param {string} rawHeader
 * @param {number} totalSize
 * @returns {{ ok: boolean, start?: number, end?: number }}
 */
function parseByteRangeHeader(rawHeader, totalSize) {
  if (!Number.isFinite(totalSize) || totalSize <= 0) return { ok: false };
  const m = /^bytes=(\d*)-(\d*)$/i.exec(String(rawHeader || '').trim());
  if (!m) return { ok: false };
  const rawStart = m[1];
  const rawEnd = m[2];
  if (!rawStart && !rawEnd) return { ok: false };

  let start;
  let end;
  if (!rawStart) {
    const suffixLen = Number(rawEnd);
    if (!Number.isInteger(suffixLen) || suffixLen <= 0) return { ok: false };
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Number(rawEnd) : totalSize - 1;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= totalSize) {
      return { ok: false };
    }
    end = Math.min(end, totalSize - 1);
    if (start > end) return { ok: false };
  }
  return { ok: true, start, end };
}

function readExactUpTo(fd, buf, offset, length, position) {
  let totalRead = 0;
  while (totalRead < length) {
    const n = fs.readSync(fd, buf, offset + totalRead, length - totalRead, position + totalRead);
    if (n <= 0) break;
    totalRead += n;
  }
  return totalRead;
}

function readBodyBufferWithLimit(req, maxBytes = DEFAULT_MOBILE_MAX_BODY_BYTES, { rejectOnAbort = false } = {}) {
  const limit = Number.isFinite(maxBytes) && maxBytes > 0 ? Math.floor(maxBytes) : DEFAULT_MOBILE_MAX_BODY_BYTES;
  const makeErr = () => {
    const err = new Error(`Request body exceeds limit of ${limit} bytes`);
    err.code = 'PAYLOAD_TOO_LARGE';
    err.statusCode = 413;
    err.limit = limit;
    return err;
  };
  const contentLength = Number(req?.headers?.['content-length']);
  if (Number.isFinite(contentLength) && contentLength > limit) {
    req?.pause?.();
    return Promise.reject(makeErr());
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;
    const cleanup = () => {
      req.off?.('data', onData);
      req.off?.('end', onEnd);
      req.off?.('error', onError);
      req.off?.('aborted', onAborted);
    };
    const onData = (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > limit) {
        settled = true;
        chunks.length = 0;
        cleanup();
        req.pause?.();
        reject(makeErr());
        return;
      }
      chunks.push(buf);
    };
    const onEnd = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(chunks.length ? Buffer.concat(chunks) : Buffer.alloc(0));
    };
    const onError = (err) => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      cleanup();
      reject(err);
    };
    const onAborted = () => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      cleanup();
      if (rejectOnAbort) {
        const err = new Error('Request stream aborted');
        err.code = 'UPLOAD_ABORTED';
        err.statusCode = 400;
        reject(err);
        return;
      }
      resolve(Buffer.alloc(0));
    };
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
    req.on('aborted', onAborted);
  });
}

async function defaultReadJsonBodyWithLimit(req, maxBytes = DEFAULT_MOBILE_MAX_BODY_BYTES) {
  const buf = await readBodyBufferWithLimit(req, maxBytes, { rejectOnAbort: false });
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    return {};
  }
}

function writeFileAtomicSafe(filePath, content) {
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

function normalizeTimestampMap(rawMap, allowedIds) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return out;
  for (const [k, v] of Object.entries(rawMap)) {
    const id = String(k || '').trim();
    if (!id || (allowedIds && !allowedIds.has(id))) continue;
    const ts = Number(v);
    if (Number.isFinite(ts) && ts > 0) out[id] = Math.trunc(ts);
  }
  return out;
}

function mergeEarlierTimestamps(baseMap, incomingMap, activeIds, fallbackNow) {
  const merged = {};
  for (const id of activeIds) {
    const a = Number(baseMap?.[id]);
    const b = Number(incomingMap?.[id]);
    const hasA = Number.isFinite(a) && a > 0;
    const hasB = Number.isFinite(b) && b > 0;
    if (hasA && hasB) merged[id] = Math.min(Math.trunc(a), Math.trunc(b));
    else if (hasA) merged[id] = Math.trunc(a);
    else if (hasB) merged[id] = Math.trunc(b);
    else merged[id] = fallbackNow;
  }
  return merged;
}

function classifyAssetCategory(relPosixPath) {
  if (relPosixPath.startsWith('sprites/heroic/')) return 'sprites/heroic';
  if (relPosixPath.startsWith('sprites/')) return 'sprites';
  if (relPosixPath.startsWith('triviews/')) return 'triviews';
  if (relPosixPath.startsWith('audio/voices/')) return 'audio/voices';
  if (relPosixPath.startsWith('audio/headpat/')) return 'audio/headpat';
  if (relPosixPath.startsWith('audio/startup-relay/')) return 'audio/startup-relay';
  if (relPosixPath.startsWith('audio/')) return 'audio';
  return 'misc';
}

function guessReadableMime(ext, isBinary) {
  const imageMime = READABLE_IMAGE_MIME_MAP[ext];
  if (imageMime) return imageMime;
  if (isBinary) return 'application/octet-stream';
  if (READABLE_MARKDOWN_EXTS.has(ext)) return 'text/markdown; charset=utf-8';
  if (ext === '.json' || ext === '.jsonl') return 'application/json; charset=utf-8';
  if (ext === '.html' || ext === '.htm') return 'text/html; charset=utf-8';
  if (ext === '.css') return 'text/css; charset=utf-8';
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return 'text/javascript; charset=utf-8';
  if (ext === '.xml') return 'application/xml; charset=utf-8';
  if (ext === '.csv') return 'text/csv; charset=utf-8';
  return 'text/plain; charset=utf-8';
}

function stripUnsafeDesktopPathsFromPatch(rawPatch) {
  if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) return {};
  const out = { ...rawPatch };
  delete out.hiveCustomSkinDir;
  delete out.hiveStartupVideoPath;
  delete out.customWallpapers;
  delete out.fontCustomPath;
  delete out.__proto__;
  delete out.constructor;
  delete out.prototype;
  return out;
}

function normalizeWidgetPackForMobile(rawPack) {
  if (!rawPack || typeof rawPack !== 'object' || Array.isArray(rawPack)) return null;
  const res = sanitizeWidgetPack(rawPack, { allowOfficial: true });
  return res.ok && res.pack ? res.pack : null;
}

function serializeWidgetCatalogEntry(pack) {
  const sizeBytes = Buffer.byteLength(JSON.stringify(pack), 'utf8');
  return {
    id: String(pack.id),
    slot: String(pack.slot),
    name: String(pack.name || pack.id),
    description: String(pack.description || ''),
    version: String(pack.version || '1.0.0'),
    sizeBytes,
  };
}

/**
 * Create Desktop Mobile Bridge HTTP + Upgrade handler.
 * @param {object} [deps]
 */
function createMobileBridge(deps = {}) {
  const {
    skinSettings = null,
    packManager = null,
    widgetPackManager = null,
    onSettingsUpdated = null,
    getLiveActivity = () => null,
    getSwarmSnapshot = () => null,
    getQuotaOverview = () => null,
    getPort = () => 0,
    isLanBound = () => false,
    serverVersion = '0.7.3',
    hostName = os.hostname(),
    assetsDir = '',
    voicePackDir = '',
    storePath = '',
    pairCodeTtlMs = DEFAULT_PAIR_CODE_TTL_MS,
    maxActivePairCodes = DEFAULT_MAX_ACTIVE_PAIR_CODES,
    maxPairFailures = DEFAULT_MAX_PAIR_FAILURES,
    heartbeatMs = DEFAULT_MOBILE_HEARTBEAT_MS,
    maxFileHashCacheEntries = MAX_FILE_HASH_CACHE_ENTRIES,
    resolveClientIp = (req) => req?.socket?.remoteAddress || '',
    getNetworkInterfaces = os.networkInterfaces,
    readJsonBody = defaultReadJsonBodyWithLimit,
    nowFn = () => Date.now(),
    maxAcpTunnels = MAX_ACP_TUNNELS,
    resolveAgyBinary: resolveAgyBinaryFn = resolveAgyBinary,
    spawnAgyProcess: customSpawnAgyProcess = null,
    getAppDataDirs = null,
    getCandidateAppDataDirs = null,
    getActiveConversationId = null,
    desktopLiveOptions = null,
    desktopLive: injectedDesktopLive = null,
    desktopControl = null,
    getCapabilities = null,
    capabilities = null,
    uploadsBaseDir = null,
  } = deps;

  const effectiveWidgetPackManager = widgetPackManager || createWidgetPackManager({ disableNetwork: true });
  const resolvedAssetsDir = assetsDir ? path.resolve(assetsDir) : '';
  const resolvedVoicePackDir = voicePackDir ? path.resolve(voicePackDir) : '';
  const resolvedStorePath = storePath ? path.resolve(storePath) : '';

  let persisted = {
    version: MOBILE_BRIDGE_PROTOCOL,
    devices: [],
    easterEggUnlockedAt: {},
  };

  function loadPersistedState() {
    if (!resolvedStorePath || !fs.existsSync(resolvedStorePath)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(resolvedStorePath, 'utf8'));
      const rawDevices = Array.isArray(raw?.devices) ? raw.devices : [];
      persisted = {
        version: MOBILE_BRIDGE_PROTOCOL,
        devices: rawDevices
          .filter((d) => d && typeof d.deviceId === 'string' && typeof d.tokenHash === 'string' && d.tokenHash.length === 64)
          .map((d) => ({
            deviceId: String(d.deviceId).slice(0, 80),
            deviceName: String(d.deviceName || 'Antigravity Mobile').slice(0, 64),
            tokenHash: String(d.tokenHash).toLowerCase(),
            pairedAt: Number(d.pairedAt) || 0,
            lastSeenAt: Number(d.lastSeenAt) || 0,
            remoteAddress: String(d.remoteAddress || '').slice(0, 64),
            role: normalizeDeviceRole(d.role),
          })),
        easterEggUnlockedAt: normalizeTimestampMap(raw?.easterEggUnlockedAt, ALLOWED_EASTER_EGG_IDS),
      };
    } catch {}
  }

  function savePersistedState() {
    if (!resolvedStorePath) return;
    try {
      writeFileAtomicSafe(resolvedStorePath, `${JSON.stringify(persisted, null, 2)}\n`);
    } catch {}
  }

  loadPersistedState();

  const activePairCodes = new Map();

  function purgeExpiredPairCodes(now = nowFn()) {
    for (const [pairId, entry] of activePairCodes.entries()) {
      if (entry.expiresAt <= now) {
        activePairCodes.delete(pairId);
      }
    }
  }

  function createPairCodeEntry() {
    const now = nowFn();
    purgeExpiredPairCodes(now);
    const maxActive = Math.max(1, Number(maxActivePairCodes) || DEFAULT_MAX_ACTIVE_PAIR_CODES);
    while (activePairCodes.size >= maxActive) {
      const oldestKey = activePairCodes.keys().next().value;
      if (!oldestKey) break;
      activePairCodes.delete(oldestKey);
    }
    const pairId = randomBytes(8).toString('hex');
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const ttl = Math.max(5_000, Number(pairCodeTtlMs) || DEFAULT_PAIR_CODE_TTL_MS);
    const expiresAt = now + ttl;
    const entry = { pairId, code, createdAt: now, expiresAt, ttlMs: ttl, failedAttempts: 0 };
    activePairCodes.set(pairId, entry);
    return entry;
  }

  function extractBearerToken(req, urlObj = null, allowQueryToken = false) {
    const authHeader = typeof req.headers?.authorization === 'string' ? req.headers.authorization.trim() : '';
    const bearerMatch = /^Bearer\s+([^\s]+)$/i.exec(authHeader);
    if (bearerMatch && bearerMatch[1]) return bearerMatch[1].trim();
    if (allowQueryToken && urlObj) {
      const qTok = String(urlObj.searchParams.get('token') || '').trim();
      if (qTok) return qTok;
    }
    return '';
  }

  function verifyMobileBearerToken(rawToken) {
    const tok = String(rawToken || '').trim();
    if (!tok || tok.length < 16 || tok.length > 256) return null;
    const candidateHash = sha256Hex(tok);
    let matchedDevice = null;
    // Always iterate all devices without short-circuiting so device count/order is never leaked by timing
    for (const dev of persisted.devices) {
      if (safeEqualHexDigests(candidateHash, dev.tokenHash)) {
        matchedDevice = dev;
      }
    }
    if (matchedDevice) matchedDevice.lastSeenAt = nowFn();
    return matchedDevice;
  }

  function authenticateRequest(req, urlObj = null, allowQueryToken = false) {
    const token = extractBearerToken(req, urlObj, allowQueryToken);
    if (!token) return null;
    return verifyMobileBearerToken(token);
  }

  function isRequestLoopback(req) {
    return isLoopbackAddress(resolveClientIp(req));
  }

  function validateLocalAdminHeaders(req) {
    if (!isLoopbackHostHeader(req?.headers?.host)) {
      return { ok: false, error: 'Forbidden: Host header must be loopback' };
    }
    if (!isAllowedLoopbackOriginHeader(req?.headers?.origin)) {
      return { ok: false, error: 'Forbidden: cross-origin request rejected' };
    }
    return { ok: true };
  }

  const mobileSseClients = new Map();
  let mobileEventSeq = 0;

  function writeMobileSseRaw(frame, filterFn = null) {
    for (const [client, meta] of Array.from(mobileSseClients.entries())) {
      if (filterFn && !filterFn(meta)) continue;
      if (client.destroyed || client.writableEnded) {
        mobileSseClients.delete(client);
        try { meta?.closeStream?.(); } catch {}
        continue;
      }
      try {
        client.write(frame);
      } catch {
        mobileSseClients.delete(client);
        try { meta?.closeStream?.(); } catch {}
      }
    }
  }

  function broadcast(eventName, payload) {
    if (mobileSseClients.size === 0) return;
    mobileEventSeq += 1;
    const envelope = {
      seq: mobileEventSeq,
      ts: nowFn(),
      ...(payload && typeof payload === 'object' ? payload : { value: payload }),
    };
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(envelope)}\n\n`;
    writeMobileSseRaw(frame, (meta) => meta?.kind !== 'desktop-stream');
  }

  function disconnectMobileSseByDeviceIds(deviceIdSet) {
    for (const [client, meta] of Array.from(mobileSseClients.entries())) {
      if (!deviceIdSet.has(meta.deviceId)) continue;
      mobileSseClients.delete(client);
      try {
        if (!client.destroyed && !client.writableEnded) {
          client.write('event: revoked\ndata: {"reason":"token-revoked"}\n\n');
          client.end();
        }
      } catch {}
      try { meta?.closeStream?.(); } catch {}
    }
  }

  function evictExcessMobileSseClients() {
    while (mobileSseClients.size >= MAX_MOBILE_SSE_CLIENTS) {
      const oldest = mobileSseClients.keys().next().value;
      if (!oldest) break;
      const meta = mobileSseClients.get(oldest);
      mobileSseClients.delete(oldest);
      try {
        if (!oldest.destroyed && !oldest.writableEnded) {
          oldest.write('event: superseded\ndata: {"reason":"max-mobile-clients"}\n\n');
          oldest.end();
        }
      } catch {}
      try { meta?.closeStream?.(); } catch {}
    }
  }

  const mobileHeartbeatTimer = setInterval(() => {
    writeMobileSseRaw(': ping\n\n');
  }, Math.max(1000, Number(heartbeatMs) || DEFAULT_MOBILE_HEARTBEAT_MS));
  mobileHeartbeatTimer.unref?.();

  const activeAcpTunnels = new Set();

  function spawnAgyForTunnel(appDataDir) {
    if (!isValidAcpAppDataDir(appDataDir)) {
      throw new Error('Invalid app_data_dir');
    }
    if (typeof customSpawnAgyProcess === 'function') {
      return customSpawnAgyProcess(appDataDir);
    }
    const agyBin = resolveAgyBinaryFn(process.env, fs.existsSync, process.platform);
    return spawnChild(agyBin, ['acp', '--stdio', '--app-data-dir', appDataDir], {
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  }

  function disconnectAcpTunnelsByDeviceIds(deviceIdSet) {
    for (const tunnel of Array.from(activeAcpTunnels)) {
      if (!deviceIdSet.has(tunnel.deviceId)) continue;
      try { tunnel.close(); } catch {}
    }
  }

  // ==================== Streaming SHA-256 + 1024 FIFO Hash Cache ====================
  const cacheLimit = Math.max(1, Number(maxFileHashCacheEntries) || MAX_FILE_HASH_CACHE_ENTRIES);
  /** @type {Map<string, { size: number, mtimeMs: number, sha256: string }>} */
  const fileHashCache = new Map();
  let cachedManifestSignature = '';
  let cachedManifestPayload = null;

  async function computeCachedSha256Async(absPath, statObj) {
    const mtimeKey = Math.trunc(statObj.mtimeMs);
    const hit = fileHashCache.get(absPath);
    if (hit && hit.size === statObj.size && hit.mtimeMs === mtimeKey) {
      return hit.sha256;
    }
    const sha256 = await computeFileSha256Async(absPath);
    if (fileHashCache.size >= cacheLimit) {
      const oldestKey = fileHashCache.keys().next().value;
      if (oldestKey !== undefined) fileHashCache.delete(oldestKey);
    }
    fileHashCache.set(absPath, { size: statObj.size, mtimeMs: mtimeKey, sha256 });
    return sha256;
  }

  async function scanAssetManifestAsync(categoryFilter = '') {
    const entries = [];
    const seenRelPaths = new Set();
    const seenAbsPaths = new Set();

    const walkDir = (absRoot, dirAbs, relPrefix, allowedExts = MOBILE_ASSET_MIME_MAP) => {
      if (!dirAbs || !fs.existsSync(dirAbs)) return;
      let dirEntries;
      try {
        dirEntries = fs.readdirSync(dirAbs, { withFileTypes: true });
      } catch {
        return;
      }
      for (const ent of dirEntries) {
        if (!ent || ent.name.startsWith('.')) continue;
        const fullAbs = path.join(dirAbs, ent.name);
        const relPosix = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
        if (ent.isDirectory()) {
          walkDir(absRoot, fullAbs, relPosix, allowedExts);
          continue;
        }
        if (!ent.isFile()) continue;
        const ext = path.extname(ent.name).toLowerCase();
        const mime = allowedExts[ext];
        if (!mime || seenRelPaths.has(relPosix)) continue;
        let realAbs;
        let st;
        try {
          realAbs = fs.realpathSync(fullAbs);
          if (!realAbs.startsWith(absRoot + path.sep)) continue;
          st = fs.statSync(realAbs);
          if (!st.isFile()) continue;
        } catch {
          continue;
        }
        seenRelPaths.add(relPosix);
        seenAbsPaths.add(realAbs);
        entries.push({
          relPosix,
          absPath: realAbs,
          category: classifyAssetCategory(relPosix),
          size: st.size,
          mtimeMs: Math.trunc(st.mtimeMs),
          mime,
        });
      }
    };

    if (resolvedAssetsDir && fs.existsSync(resolvedAssetsDir)) {
      let realAssetsRoot = '';
      try {
        realAssetsRoot = fs.realpathSync(resolvedAssetsDir);
      } catch {
        realAssetsRoot = '';
      }
      if (realAssetsRoot) {
        const scanTargets = [
          'sprites/heroic',
          'sprites',
          'triviews',
          'audio/voices',
          'audio/headpat',
          'audio/startup-relay',
          'audio',
        ];
        for (const sub of scanTargets) {
          walkDir(realAssetsRoot, path.join(realAssetsRoot, ...sub.split('/')), sub);
        }
      }
    }

    if (resolvedVoicePackDir && fs.existsSync(resolvedVoicePackDir)) {
      let realVpRoot = '';
      try {
        realVpRoot = fs.realpathSync(resolvedVoicePackDir);
      } catch {
        realVpRoot = '';
      }
      if (realVpRoot) {
        for (const role of EXTRA_VOICE_ROLES) {
          walkDir(realVpRoot, path.join(realVpRoot, role), `audio/voices/${role}`, { '.mp3': 'audio/mpeg' });
        }
      }
    }

    entries.sort((a, b) => a.relPosix.localeCompare(b.relPosix));

    for (const cachedAbs of Array.from(fileHashCache.keys())) {
      if (!seenAbsPaths.has(cachedAbs)) fileHashCache.delete(cachedAbs);
    }

    const signature = entries.map((e) => `${e.relPosix}|${e.size}|${e.mtimeMs}`).join('\n');
    if (signature !== cachedManifestSignature || !cachedManifestPayload) {
      let totalBytes = 0;
      const categories = {};
      const items = [];
      for (const e of entries) {
        const sha256 = await computeCachedSha256Async(e.absPath, { size: e.size, mtimeMs: e.mtimeMs });
        totalBytes += e.size;
        if (!categories[e.category]) categories[e.category] = { count: 0, bytes: 0 };
        categories[e.category].count += 1;
        categories[e.category].bytes += e.size;
        items.push({ path: e.relPosix, category: e.category, size: e.size, sha256, mime: e.mime });
      }
      cachedManifestSignature = signature;
      cachedManifestPayload = {
        ok: true,
        totalBytes,
        itemCount: items.length,
        categories,
        items,
      };
    }

    const filter = String(categoryFilter || '').trim();
    if (!filter) return cachedManifestPayload;
    const filteredItems = cachedManifestPayload.items.filter((it) => it.category === filter);
    const filteredBytes = filteredItems.reduce((sum, it) => sum + it.size, 0);
    return {
      ok: true,
      category: filter,
      totalBytes: filteredBytes,
      itemCount: filteredItems.length,
      items: filteredItems,
    };
  }

  function resolveSafeAssetFile(rawRelPath) {
    const raw = String(rawRelPath || '').trim();
    if (!raw) return { ok: false, status: 400, error: 'Missing path parameter' };
    if (
      raw.includes('\0') ||
      raw.includes('\\') ||
      raw.includes('..') ||
      raw.startsWith('/') ||
      /^[a-z]:/i.test(raw) ||
      /%2e/i.test(raw) ||
      /%2f/i.test(raw) ||
      /%5c/i.test(raw)
    ) {
      return { ok: false, status: 403, error: 'Forbidden asset path' };
    }

    const ext = path.extname(raw).toLowerCase();
    const mime = MOBILE_ASSET_MIME_MAP[ext];
    if (!mime) return { ok: false, status: 403, error: `Disallowed asset extension: ${ext || '(none)'}` };

    if (resolvedAssetsDir && fs.existsSync(resolvedAssetsDir)) {
      const realAssetsRoot = fs.realpathSync(resolvedAssetsDir);
      const tryRels = [{ rel: raw, mime }];
      if (ext === '.png' && MOBILE_ASSET_MIME_MAP['.webp']) {
        tryRels.push({ rel: raw.slice(0, -4) + '.webp', mime: MOBILE_ASSET_MIME_MAP['.webp'] });
      }
      let aliases = null;
      try {
        const aliasPath = path.join(realAssetsRoot, 'asset-aliases.json');
        if (fs.existsSync(aliasPath)) aliases = JSON.parse(fs.readFileSync(aliasPath, 'utf8'));
      } catch {}
      for (const item of tryRels) {
        let candidate = path.resolve(realAssetsRoot, item.rel);
        if (!candidate.startsWith(realAssetsRoot + path.sep)) {
          return { ok: false, status: 403, error: 'Forbidden asset path escape' };
        }
        if (!fs.existsSync(candidate) && aliases && typeof aliases[item.rel] === 'string' && !aliases[item.rel].includes('..')) {
          const mapped = path.resolve(realAssetsRoot, aliases[item.rel]);
          if (mapped.startsWith(realAssetsRoot + path.sep)) candidate = mapped;
        }
        if (fs.existsSync(candidate)) {
          let realTarget;
          try {
            realTarget = fs.realpathSync(candidate);
          } catch {
            return { ok: false, status: 404, error: 'Asset not accessible' };
          }
          if (!realTarget.startsWith(realAssetsRoot + path.sep)) {
            return { ok: false, status: 403, error: 'Forbidden symlink escape' };
          }
          const st = fs.statSync(realTarget);
          if (!st.isFile()) return { ok: false, status: 403, error: 'Asset path is not a file' };
          const actualMime = MOBILE_ASSET_MIME_MAP[path.extname(realTarget).toLowerCase()] || item.mime;
          return { ok: true, absPath: realTarget, stat: st, mime: actualMime };
        }
      }
    }

    const vm = VOICE_PACK_FILE_RE.exec(raw);
    if (vm && resolvedVoicePackDir && fs.existsSync(resolvedVoicePackDir)) {
      const realVpRoot = fs.realpathSync(resolvedVoicePackDir);
      const candidate = path.resolve(realVpRoot, vm[1].toLowerCase(), `${vm[2]}.mp3`);
      if (!candidate.startsWith(realVpRoot + path.sep)) {
        return { ok: false, status: 403, error: 'Forbidden voice pack path escape' };
      }
      if (fs.existsSync(candidate)) {
        let realTarget;
        try {
          realTarget = fs.realpathSync(candidate);
        } catch {
          return { ok: false, status: 404, error: 'Voice asset not accessible' };
        }
        if (!realTarget.startsWith(realVpRoot + path.sep)) {
          return { ok: false, status: 403, error: 'Forbidden voice symlink escape' };
        }
        const st = fs.statSync(realTarget);
        if (!st.isFile()) return { ok: false, status: 403, error: 'Voice asset path is not a file' };
        return { ok: true, absPath: realTarget, stat: st, mime: 'audio/mpeg' };
      }
    }

    return { ok: false, status: 404, error: 'Asset not found' };
  }

  function resolveSafeReadableFile(rawPath) {
    const raw = String(rawPath || '').trim();
    if (!raw) return { ok: false, status: 400, error: 'Missing path parameter' };
    if (isSensitiveReadablePath(raw)) {
      return { ok: false, status: 403, error: 'Access denied: sensitive file or system path' };
    }
    const normalized = normalizeReadableFilePath(raw);
    if (!normalized) return { ok: false, status: 403, error: 'Forbidden or invalid file path' };
    if (isSensitiveReadablePath(normalized)) {
      return { ok: false, status: 403, error: 'Access denied: sensitive file or system path' };
    }

    let realPath;
    try {
      realPath = fs.realpathSync(normalized);
    } catch (err) {
      if (err && (err.code === 'EACCES' || err.code === 'EPERM')) {
        return { ok: false, status: 403, error: 'Access denied: permission denied' };
      }
      return { ok: false, status: 404, error: 'File not found' };
    }

    if (isSensitiveReadablePath(realPath)) {
      return { ok: false, status: 403, error: 'Access denied: sensitive file or system path' };
    }

    let stat;
    try {
      stat = fs.statSync(realPath);
    } catch {
      return { ok: false, status: 404, error: 'File not found' };
    }
    if (!stat.isFile()) return { ok: false, status: 400, error: 'Path is not a regular file' };

    return { ok: true, absPath: realPath, stat };
  }

  function getSkinState() {
    if (skinSettings && typeof skinSettings.getAll === 'function') {
      return skinSettings.getAll();
    }
    return {};
  }

  function updateSkinState(patch) {
    if (skinSettings && typeof skinSettings.update === 'function') {
      const next = skinSettings.update(patch);
      try { onSettingsUpdated?.(next); } catch {}
      return next;
    }
    return { ...getSkinState(), ...patch };
  }

  function buildThemeSyncPayload(cfg = getSkinState()) {
    let shareCode = '';
    const activePack = packManager?.getPackById?.(cfg?.activeThemePackId || '');
    if (activePack) {
      const enc = encodeThemeShareCode(activePack);
      if (enc.ok) shareCode = enc.shareCode;
    }
    return {
      ok: true,
      activeThemeId: String(cfg?.activeThemePackId || ''),
      preset: String(cfg?.uiPreset || 'dream-violet'),
      activeCssThemes: Array.isArray(cfg?.activeCssThemes) ? cfg.activeCssThemes : [],
      shareCode,
      updatedAt: nowFn(),
    };
  }

  function buildWidgetSyncPayload(cfg = getSkinState(), preferredSlot = '') {
    const slots = { ...(cfg?.widgetSlots || {}) };
    const activePacks = effectiveWidgetPackManager?.resolveActiveWidgetPacks?.(slots) || {};
    let shareCode = '';
    const candidateSlots = preferredSlot && WIDGET_SLOT_MAP.has(preferredSlot)
      ? [preferredSlot]
      : WIDGET_SLOT_CATALOG.map((s) => s.id);
    for (const slotId of candidateSlots) {
      const pack = activePacks[slotId];
      if (pack && pack.id && pack.id !== 'native') {
        const enc = encodeWidgetShareCode(pack);
        if (enc.ok && enc.shareCode) {
          shareCode = enc.shareCode;
          break;
        }
      }
    }
    return {
      ok: true,
      slots,
      slotCount: Object.keys(slots).length || WIDGET_SLOT_CATALOG.length,
      shareCode,
      updatedAt: nowFn(),
    };
  }

  function buildEggsSnapshot(cfg = getSkinState()) {
    const unlocked = Array.isArray(cfg?.hiveUnlockedEggs) ? cfg.hiveUnlockedEggs : [];
    const unlockedAt = {};
    for (const id of unlocked) {
      if (persisted.easterEggUnlockedAt[id]) unlockedAt[id] = persisted.easterEggUnlockedAt[id];
    }
    return {
      ok: true,
      unlocked,
      unlockedAt,
      publicTotal: PUBLIC_EASTER_EGG_IDS.size,
      catalog: PUBLIC_EASTER_EGG_CATALOG,
      updatedAt: nowFn(),
    };
  }

  function buildSanitizedStatus(desktopLiveSummary = null, authedDevice = null) {
    const cfg = getSkinState();
    let live = null;
    try { live = getLiveActivity(); } catch { live = null; }
    let swarmSnap = null;
    try { swarmSnap = getSwarmSnapshot(); } catch { swarmSnap = null; }

    const listenPort = Number(getPort() || 0);
    const lanUrls = listenPort > 0 && isLanBound()
      ? discoverLanIpv4Addresses(getNetworkInterfaces).map((ip) => `http://${ip}:${listenPort}`)
      : [];
    const resolvedRole = authedDevice ? normalizeDeviceRole(authedDevice.role) : 'member';

    let quotaPools = null;
    try {
      const qOverview = typeof getQuotaOverview === 'function' ? getQuotaOverview() : null;
      if (qOverview && typeof qOverview === 'object') {
        quotaPools = qOverview;
      }
    } catch {}

    const caps = resolveCapabilities();
    return {
      ok: true,
      version: String(serverVersion),
      hostName: String(hostName),
      lanBound: Boolean(isLanBound()),
      lanUrls,
      bridgeProtocol: MOBILE_BRIDGE_PROTOCOL,
      acpTunnelSupported: Boolean(caps.mobileBidirectionalChat),
      capabilities: caps,
      activeCharacter: String(live?.role || cfg?.hiveRoleMode || 'neon'),
      activeMood: String(live?.action || 'idle'),
      activeThemeId: String(cfg?.activeThemePackId || ''),
      activePreset: String(cfg?.uiPreset || 'dream-violet'),
      widgetSlotCount: Object.keys(cfg?.widgetSlots || {}).length || WIDGET_SLOT_CATALOG.length,
      swarm: swarmSnap || null,
      deviceRole: resolvedRole,
      isAdmin: resolvedRole === 'admin',
      ...(quotaPools ? { quotaPools } : {}),
      ...(desktopLiveSummary ? { desktopLive: desktopLiveSummary } : {}),
    };
  }

  function resolveCapabilities() {
    const raw = typeof getCapabilities === 'function'
      ? (getCapabilities() || {})
      : (capabilities && typeof capabilities === 'object' ? capabilities : {});
    return {
      mobileSyncReadOnly: Boolean(raw.mobileSyncReadOnly),
      mobileBidirectionalChat: Boolean(raw.mobileBidirectionalChat),
      mobileRemoteControl: Boolean(raw.mobileRemoteControl),
      mobileReverseTunnel: Boolean(raw.mobileReverseTunnel),
    };
  }

  function isCapEnabled(capName, legacyFallback = false) {
    if (typeof getCapabilities === 'function') {
      return Boolean(getCapabilities()?.[capName]);
    }
    if (capabilities && typeof capabilities === 'object' && capName in capabilities) {
      return Boolean(capabilities[capName]);
    }
    return legacyFallback;
  }

  function sendCapabilityDenied(res, capName) {
    sendJson(res, 403, {
      ok: false,
      error: `Capability disabled: ${capName}`,
      capability: capName,
    });
  }

  function sendDesktopControlError(res, err) {
    const status = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
    const message = err?.message ? String(err.message) : 'Desktop control error';
    sendJson(res, status, {
      ok: false,
      error: redactSensitiveText(message),
      ...(err?.currentSha256 !== undefined ? { currentSha256: err.currentSha256 } : {}),
    });
  }

  function sendJson(res, status, data) {
    const body = JSON.stringify(data);
    res.writeHead(status, {
      ...MOBILE_CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  // Loopback admin routes never emit Access-Control-Allow-Origin: *
  function sendLocalJson(res, status, data) {
    const body = JSON.stringify(data);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  const desktopLive = injectedDesktopLive || createDesktopLiveService({
    getAppDataDirs,
    getCandidateAppDataDirs,
    getActiveConversationId,
    getLiveActivity,
    sendJson,
    nowFn,
    ...(desktopLiveOptions && typeof desktopLiveOptions === 'object' ? desktopLiveOptions : {}),
  });

  function listPublicDevices() {
    return persisted.devices.map((d) => ({
      deviceId: d.deviceId,
      deviceName: d.deviceName,
      role: normalizeDeviceRole(d.role),
      pairedAt: d.pairedAt,
      lastSeenAt: d.lastSeenAt,
      remoteAddress: d.remoteAddress,
    }));
  }

  function revokeDevicesByTarget(requestedDeviceId = '', revokeAll = false) {
    let revokedIds = [];
    if (revokeAll || !requestedDeviceId) {
      revokedIds = persisted.devices.map((d) => d.deviceId);
      persisted.devices = [];
    } else {
      const hit = persisted.devices.find((d) => d.deviceId === requestedDeviceId);
      if (hit) {
        revokedIds = [hit.deviceId];
        persisted.devices = persisted.devices.filter((d) => d.deviceId !== requestedDeviceId);
      }
    }
    if (revokedIds.length > 0) {
      disconnectMobileSseByDeviceIds(new Set(revokedIds));
      disconnectAcpTunnelsByDeviceIds(new Set(revokedIds));
      savePersistedState();
    }
    return {
      ok: true,
      revokedCount: revokedIds.length,
      revokedDeviceIds: revokedIds,
      remainingDevices: persisted.devices.length,
    };
  }

  async function handleRequest(req, res, urlObj) {
    const pathname = urlObj.pathname;
    if (!pathname.startsWith('/api/mobile/')) return false;

    try {
      return await dispatchMobileRequest(req, res, urlObj, pathname);
    } catch (err) {
      if (err?.statusCode === 413 || err?.code === 'PAYLOAD_TOO_LARGE') {
        if (!res.headersSent) {
          req.pause?.();
          const payload = JSON.stringify({ ok: false, error: 'Payload Too Large' });
          const baseHeaders = isLocalAdminPath(pathname)
            ? {
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Length': String(Buffer.byteLength(payload)),
                'Cache-Control': 'no-store',
                Connection: 'close',
              }
            : {
                ...MOBILE_CORS_HEADERS,
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Length': String(Buffer.byteLength(payload)),
                'Cache-Control': 'no-store',
                Connection: 'close',
              };
          res.writeHead(413, baseHeaders);
          res.end(payload, () => {
            try { req.destroy(); } catch {}
          });
        }
        return true;
      }
      throw err;
    }
  }

  async function dispatchMobileRequest(req, res, urlObj, pathname) {
    if (req.method === 'OPTIONS') {
      if (isLocalAdminPath(pathname)) {
        if (!isRequestLoopback(req)) {
          sendLocalJson(res, 403, { ok: false, error: `Forbidden: ${pathname} is restricted to localhost` });
          return true;
        }
        const hdrCheck = validateLocalAdminHeaders(req);
        if (!hdrCheck.ok) {
          sendLocalJson(res, 403, { ok: false, error: hdrCheck.error });
          return true;
        }
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        res.end();
        return true;
      }
      res.writeHead(204, MOBILE_CORS_HEADERS);
      res.end();
      return true;
    }

    // 1. POST /api/mobile/pair/start (strict loopback)
    if (req.method === 'POST' && pathname === '/api/mobile/pair/start') {
      if (!isRequestLoopback(req)) {
        sendLocalJson(res, 403, { ok: false, error: 'Forbidden: /api/mobile/pair/start is restricted to localhost' });
        return true;
      }
      const hdrCheck = validateLocalAdminHeaders(req);
      if (!hdrCheck.ok) {
        sendLocalJson(res, 403, { ok: false, error: hdrCheck.error });
        return true;
      }
      const entry = createPairCodeEntry();
      const port = Number(getPort() || 0);
      const lanIps = discoverLanIpv4Addresses(getNetworkInterfaces);
      const effectiveHosts = lanIps.length > 0 ? lanIps : ['127.0.0.1'];
      const lanUrls = port > 0 ? effectiveHosts.map((ip) => `http://${ip}:${port}`) : [];
      const pairUri = `antigravity-bridge://pair?host=${encodeURIComponent(effectiveHosts[0])}&port=${port}&code=${entry.code}`;
      sendLocalJson(res, 200, {
        ok: true,
        pairId: entry.pairId,
        code: entry.code,
        expiresAt: entry.expiresAt,
        ttlMs: entry.ttlMs,
        lanBound: Boolean(isLanBound()),
        lanUrls,
        pairUri,
      });
      return true;
    }

    // 2. POST /api/mobile/pair/exchange
    if (req.method === 'POST' && pathname === '/api/mobile/pair/exchange') {
      const body = await readJsonBody(req, PAIR_EXCHANGE_MAX_BODY_BYTES);
      const rawCode = String(body?.code || '').trim();
      const now = nowFn();
      purgeExpiredPairCodes(now);

      if (activePairCodes.size === 0) {
        sendJson(res, 401, { ok: false, error: 'Invalid or expired pairing code' });
        return true;
      }

      let matchedEntry = null;
      if (PAIR_CODE_RE.test(rawCode)) {
        for (const entry of activePairCodes.values()) {
          if (safeEqualStrings(rawCode, entry.code)) matchedEntry = entry;
        }
      }

      if (!matchedEntry) {
        const limit = Math.max(1, Number(maxPairFailures) || DEFAULT_MAX_PAIR_FAILURES);
        let invalidatedAny = false;
        let minRemaining = limit;
        for (const [pairId, entry] of Array.from(activePairCodes.entries())) {
          entry.failedAttempts += 1;
          const remaining = Math.max(0, limit - entry.failedAttempts);
          if (remaining < minRemaining) minRemaining = remaining;
          if (entry.failedAttempts >= limit) {
            activePairCodes.delete(pairId);
            invalidatedAny = true;
          }
        }
        if (invalidatedAny) {
          sendJson(res, 429, {
            ok: false,
            locked: true,
            invalidated: true,
            remainingAttempts: 0,
            error: 'Too many failed pairing attempts; active pairing code invalidated',
          });
          return true;
        }
        sendJson(res, 401, {
          ok: false,
          error: 'Invalid or expired pairing code',
          remainingAttempts: minRemaining,
        });
        return true;
      }

      activePairCodes.delete(matchedEntry.pairId);

      const rawDevName = String(body?.deviceName || '').replace(/[\r\n\t\0]/g, ' ').trim().slice(0, 64);
      const deviceName = rawDevName || 'Antigravity Mobile';
      const rawDevId = String(body?.deviceId || '').trim();
      const deviceId = DEVICE_ID_RE.test(rawDevId) ? rawDevId : `mob-${randomBytes(8).toString('hex')}`;

      const token = randomBytes(32).toString('base64url');
      const tokenHash = sha256Hex(token);
      const clientIp = String(resolveClientIp(req) || '').slice(0, 64);

      const existingIdx = persisted.devices.findIndex((d) => d.deviceId === deviceId);
      const assignedRole = existingIdx >= 0
        ? normalizeDeviceRole(persisted.devices[existingIdx].role)
        : (persisted.devices.length === 0 ? 'admin' : 'member');
      const record = {
        deviceId,
        deviceName,
        tokenHash,
        pairedAt: now,
        lastSeenAt: now,
        remoteAddress: clientIp,
        role: assignedRole,
      };
      if (existingIdx >= 0) {
        persisted.devices[existingIdx] = record;
        disconnectMobileSseByDeviceIds(new Set([deviceId]));
        disconnectAcpTunnelsByDeviceIds(new Set([deviceId]));
      } else {
        persisted.devices.push(record);
      }
      savePersistedState();

      sendJson(res, 200, {
        ok: true,
        token,
        deviceId,
        deviceName,
        deviceRole: record.role,
        isAdmin: record.role === 'admin',
        serverName: String(hostName),
        serverVersion: String(serverVersion),
        bridgeProtocol: MOBILE_BRIDGE_PROTOCOL,
        acpTunnelSupported: true,
      });
      return true;
    }

    // 3. GET /api/mobile/pair/devices (strict loopback)
    if (req.method === 'GET' && pathname === '/api/mobile/pair/devices') {
      if (!isRequestLoopback(req)) {
        sendLocalJson(res, 403, { ok: false, error: 'Forbidden: /api/mobile/pair/devices is restricted to localhost' });
        return true;
      }
      const hdrCheck = validateLocalAdminHeaders(req);
      if (!hdrCheck.ok) {
        sendLocalJson(res, 403, { ok: false, error: hdrCheck.error });
        return true;
      }
      sendLocalJson(res, 200, { ok: true, devices: listPublicDevices() });
      return true;
    }

    // 3b. POST | PATCH /api/mobile/devices/:deviceId/role (strict loopback)
    const roleMatch = (req.method === 'POST' || req.method === 'PATCH') ? DEVICE_ROLE_UPDATE_RE.exec(pathname) : null;
    if (roleMatch) {
      if (!isRequestLoopback(req)) {
        sendLocalJson(res, 403, { ok: false, error: 'Forbidden: device role management is restricted to localhost' });
        return true;
      }
      const hdrCheck = validateLocalAdminHeaders(req);
      if (!hdrCheck.ok) {
        sendLocalJson(res, 403, { ok: false, error: hdrCheck.error });
        return true;
      }
      let targetDeviceId = '';
      try { targetDeviceId = decodeURIComponent(roleMatch[1] || '').trim(); } catch {}
      const body = await readJsonBody(req, PAIR_EXCHANGE_MAX_BODY_BYTES);
      const nextRole = body?.role === 'admin' || body?.role === 'member' ? body.role : '';
      if (!nextRole || !DEVICE_ID_RE.test(targetDeviceId)) {
        sendLocalJson(res, 400, { ok: false, error: 'Invalid deviceId or role' });
        return true;
      }
      const target = persisted.devices.find((d) => d.deviceId === targetDeviceId);
      if (!target) {
        sendLocalJson(res, 404, { ok: false, error: `Device not found: ${targetDeviceId}` });
        return true;
      }
      target.role = nextRole;
      savePersistedState();
      sendLocalJson(res, 200, { ok: true, deviceId: target.deviceId, deviceName: target.deviceName, role: target.role });
      return true;
    }

    // 4. POST /api/mobile/pair/revoke
    if (req.method === 'POST' && pathname === '/api/mobile/pair/revoke') {
      const isLocal = isRequestLoopback(req);
      const authedDevice = authenticateRequest(req, urlObj, false);
      if (!isLocal && !authedDevice) {
        sendLocalJson(res, 401, { ok: false, error: 'Unauthorized: missing or invalid mobile bearer token' });
        return true;
      }
      if (isLocal) {
        const hdrCheck = validateLocalAdminHeaders(req);
        if (!hdrCheck.ok) {
          sendLocalJson(res, 403, { ok: false, error: hdrCheck.error });
          return true;
        }
      }

      const body = await readJsonBody(req, PAIR_EXCHANGE_MAX_BODY_BYTES);
      const requestedDeviceId = typeof body?.deviceId === 'string' ? body.deviceId.trim() : '';
      const revokeAll = body?.all === true;

      if (!isLocal && authedDevice) {
        if (revokeAll || (requestedDeviceId && requestedDeviceId !== authedDevice.deviceId)) {
          sendJson(res, 403, { ok: false, error: 'Forbidden: remote device may only revoke its own token' });
          return true;
        }
        sendJson(res, 200, revokeDevicesByTarget(authedDevice.deviceId, false));
        return true;
      }

      sendLocalJson(res, 200, revokeDevicesByTarget(requestedDeviceId, revokeAll));
      return true;
    }

    // ==================== Authenticated Bearer Token Endpoints ====================
    const allowQueryTok = req.method === 'GET' && pathname === '/api/mobile/events';
    const authedDevice = authenticateRequest(req, urlObj, allowQueryTok);
    if (!authedDevice) {
      sendJson(res, 401, { ok: false, error: 'Unauthorized: missing or invalid mobile bearer token' });
      return true;
    }

    // 5. GET /api/mobile/status
    if (req.method === 'GET' && pathname === '/api/mobile/status') {
      const desktopLiveSummary = isCapEnabled('mobileSyncReadOnly', true)
        ? await desktopLive.getStatusSummary()
        : null;
      sendJson(res, 200, buildSanitizedStatus(desktopLiveSummary, authedDevice));
      return true;
    }

    // 5a. Capability 3: Remote Rules & Theme/Preset Control (/api/mobile/desktop/rules, /api/mobile/desktop/control/preset)
    if (pathname === '/api/mobile/desktop/rules') {
      if (!isCapEnabled('mobileRemoteControl', false)) {
        sendCapabilityDenied(res, 'mobileRemoteControl');
        return true;
      }
      if (!desktopControl) {
        sendJson(res, 503, { ok: false, error: 'Desktop control unavailable' });
        return true;
      }
      const scope = urlObj.searchParams.get('scope') === 'workspace' ? 'workspace' : 'global';
      if (req.method === 'GET') {
        try {
          sendJson(res, 200, desktopControl.readGlobalRules(scope));
        } catch (err) {
          sendDesktopControlError(res, err);
        }
        return true;
      }
      if (req.method === 'PUT') {
        if (authedDevice.role !== 'admin') {
          sendJson(res, 403, { ok: false, error: 'Forbidden: admin device role required' });
          return true;
        }
        const body = await readJsonBody(req, DEFAULT_MOBILE_MAX_BODY_BYTES);
        try {
          sendJson(res, 200, desktopControl.writeGlobalRules(body || {}, scope));
        } catch (err) {
          sendDesktopControlError(res, err);
        }
        return true;
      }
    }

    if (req.method === 'POST' && pathname === '/api/mobile/desktop/control/preset') {
      if (!isCapEnabled('mobileRemoteControl', false)) {
        sendCapabilityDenied(res, 'mobileRemoteControl');
        return true;
      }
      if (authedDevice.role !== 'admin') {
        sendJson(res, 403, { ok: false, error: 'Forbidden: admin device role required' });
        return true;
      }
      if (!desktopControl) {
        sendJson(res, 503, { ok: false, error: 'Desktop control unavailable' });
        return true;
      }
      const body = await readJsonBody(req, DEFAULT_MOBILE_MAX_BODY_BYTES);
      try {
        const result = desktopControl.applyRemoteThemePreset(body || {});
        broadcast('theme', buildThemeSyncPayload());
        sendJson(res, 200, result);
      } catch (err) {
        sendDesktopControlError(res, err);
      }
      return true;
    }

    // 5b. L1/L2 Desktop Live endpoints
    if (pathname.startsWith('/api/mobile/desktop/')) {
      const isBidirRoute =
        (req.method === 'POST' && pathname === '/api/mobile/desktop/sessions/new') ||
        ((req.method === 'POST' || req.method === 'GET') && DESKTOP_SESSION_WRITE_RE.test(pathname));
      if (isBidirRoute) {
        if (!isCapEnabled('mobileBidirectionalChat', false)) {
          sendCapabilityDenied(res, 'mobileBidirectionalChat');
          return true;
        }
      } else {
        const isSessionRead = pathname === '/api/mobile/desktop/sessions' || DESKTOP_SESSION_READ_RE.test(pathname);
        if (!isCapEnabled('mobileSyncReadOnly', !isSessionRead)) {
          sendCapabilityDenied(res, 'mobileSyncReadOnly');
          return true;
        }
      }
      return desktopLive.handleRequest(req, res, urlObj, { deviceId: authedDevice.deviceId });
    }

    // 6. GET /api/mobile/events (isolated SSE pool)
    if (req.method === 'GET' && pathname === '/api/mobile/events') {
      if (!isCapEnabled('mobileSyncReadOnly', true) && !isCapEnabled('mobileBidirectionalChat', false)) {
        sendCapabilityDenied(res, 'mobileSyncReadOnly');
        return true;
      }
      evictExcessMobileSseClients();
      res.writeHead(200, {
        ...MOBILE_CORS_HEADERS,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      mobileSseClients.set(res, { deviceId: authedDevice.deviceId, connectedAt: nowFn() });
      const statusSnap = buildSanitizedStatus();
      res.write(
        `event: hello\ndata: ${JSON.stringify({
          ok: true,
          bridgeProtocol: MOBILE_BRIDGE_PROTOCOL,
          deviceId: authedDevice.deviceId,
          seq: mobileEventSeq,
          version: statusSnap.version,
          activeCharacter: statusSnap.activeCharacter,
          activeMood: statusSnap.activeMood,
          activeThemeId: statusSnap.activeThemeId,
          ts: nowFn(),
        })}\n\n`,
      );
      const cleanup = () => { mobileSseClients.delete(res); };
      req.on('close', cleanup);
      res.on('close', cleanup);
      res.on('error', cleanup);
      return true;
    }

    // 7. Theme sync (/api/mobile/theme & /api/mobile/sync/theme)
    if (req.method === 'GET' && (pathname === '/api/mobile/theme' || pathname === '/api/mobile/sync/theme')) {
      sendJson(res, 200, buildThemeSyncPayload());
      return true;
    }
    if (
      (req.method === 'POST' && pathname === '/api/mobile/theme/import') ||
      (req.method === 'PUT' && pathname === '/api/mobile/sync/theme')
    ) {
      if (!isCapEnabled('mobileRemoteControl', true)) {
        sendCapabilityDenied(res, 'mobileRemoteControl');
        return true;
      }
      const body = await readJsonBody(req, DEFAULT_MOBILE_MAX_BODY_BYTES);
      let nextPatch = null;
      let warnings = [];
      if (typeof body?.shareCode === 'string' && body.shareCode.trim()) {
        const decoded = decodeThemeShareCode(body.shareCode);
        if (!decoded.ok) {
          sendJson(res, 400, { ok: false, error: decoded.error || 'Invalid theme shareCode' });
          return true;
        }
        const installed = packManager?.installPack?.(decoded.pack);
        if (installed && !installed.ok) {
          sendJson(res, 400, { ok: false, error: installed.error || 'Failed to install theme pack' });
          return true;
        }
        const packObj = installed?.pack || decoded.pack;
        warnings = [...(decoded.warnings || []), ...(installed?.warnings || [])];
        nextPatch = {
          enabled: true,
          activeThemePackId: packObj.id,
          ...(packObj.basePreset ? { uiPreset: packObj.basePreset } : {}),
        };
      } else if (body?.patch && typeof body.patch === 'object' && !Array.isArray(body.patch)) {
        nextPatch = stripUnsafeDesktopPathsFromPatch(body.patch);
      } else {
        sendJson(res, 400, { ok: false, error: 'Request body must provide shareCode or patch' });
        return true;
      }
      const nextCfg = updateSkinState(nextPatch);
      const payload = buildThemeSyncPayload(nextCfg);
      broadcast('theme', payload);
      sendJson(res, 200, warnings.length > 0 ? { ...payload, warnings } : payload);
      return true;
    }

    // 8. Widgets sync (/api/mobile/widgets & /api/mobile/sync/widgets)
    if (req.method === 'GET' && (pathname === '/api/mobile/widgets' || pathname === '/api/mobile/sync/widgets')) {
      const slotParam = String(urlObj.searchParams.get('slot') || '').trim().toLowerCase();
      sendJson(res, 200, buildWidgetSyncPayload(getSkinState(), slotParam));
      return true;
    }
    if (
      (req.method === 'POST' && pathname === '/api/mobile/widgets/import') ||
      (req.method === 'PUT' && pathname === '/api/mobile/sync/widgets')
    ) {
      if (!isCapEnabled('mobileRemoteControl', true)) {
        sendCapabilityDenied(res, 'mobileRemoteControl');
        return true;
      }
      const body = await readJsonBody(req, DEFAULT_MOBILE_MAX_BODY_BYTES);
      const curSlots = { ...(getSkinState().widgetSlots || {}) };
      let preferredSlot = '';
      let warnings = [];
      if (typeof body?.shareCode === 'string' && body.shareCode.trim()) {
        const decoded = decodeWidgetShareCode(body.shareCode);
        if (!decoded.ok) {
          sendJson(res, 400, { ok: false, error: decoded.error || 'Invalid widget shareCode' });
          return true;
        }
        const installed = effectiveWidgetPackManager.installPack(decoded.pack);
        if (!installed?.ok) {
          sendJson(res, 400, { ok: false, error: installed?.error || 'Failed to install widget pack' });
          return true;
        }
        warnings = [...(decoded.warnings || []), ...(installed.warnings || [])];
        curSlots[installed.pack.slot] = installed.pack.id;
        preferredSlot = installed.pack.slot;
      } else if (typeof body?.slotId === 'string' || typeof body?.slot === 'string') {
        const slotId = String(body.slotId || body.slot || '').trim().toLowerCase();
        const slotMeta = WIDGET_SLOT_MAP.get(slotId);
        if (!slotMeta) {
          sendJson(res, 400, { ok: false, error: `Unknown widget slot: ${slotId || '(empty)'}` });
          return true;
        }
        const packId = String(body?.packId || slotMeta.defaultPackId).trim().toLowerCase();
        if (packId !== 'native') {
          const found = effectiveWidgetPackManager.getPackById(packId);
          if (!found || found.slot !== slotId) {
            sendJson(res, 404, { ok: false, error: `Widget pack ${packId} not found for slot ${slotId}` });
            return true;
          }
        }
        curSlots[slotId] = packId;
        preferredSlot = slotId;
      } else {
        sendJson(res, 400, { ok: false, error: 'Request body must provide shareCode or { slotId, packId }' });
        return true;
      }
      const nextCfg = updateSkinState({ widgetSlots: curSlots });
      const payload = buildWidgetSyncPayload(nextCfg, preferredSlot);
      broadcast('widgets', payload);
      sendJson(res, 200, warnings.length > 0 ? { ...payload, warnings } : payload);
      return true;
    }

    if (req.method === 'GET' && pathname === '/api/mobile/widgets/catalog') {
      const packages = effectiveWidgetPackManager.listAllSync()
        .map((it) => normalizeWidgetPackForMobile(it))
        .filter((p) => p && p.id !== 'native')
        .map(serializeWidgetCatalogEntry);
      sendJson(res, 200, { ok: true, packages });
      return true;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/mobile/widgets/download/')) {
      const rawIdSeg = pathname.slice('/api/mobile/widgets/download/'.length);
      let packId = '';
      try { packId = decodeURIComponent(rawIdSeg); } catch {}
      if (!isValidWidgetDownloadId(packId)) {
        sendJson(res, 400, { ok: false, error: 'invalid_widget_pack_id' });
        return true;
      }
      const pack = normalizeWidgetPackForMobile(effectiveWidgetPackManager.getPackById(packId));
      if (!pack) {
        sendJson(res, 404, { ok: false, error: 'widget_pack_not_found' });
        return true;
      }
      const sizeBytes = Buffer.byteLength(JSON.stringify(pack), 'utf8');
      if (sizeBytes > MAX_WIDGET_DOWNLOAD_BYTES) {
        sendJson(res, 413, { ok: false, error: 'widget_pack_too_large' });
        return true;
      }
      const encoded = encodeWidgetShareCode(pack);
      if (!encoded?.ok) {
        sendJson(res, 500, { ok: false, error: encoded?.error || 'widget_share_encode_failed' });
        return true;
      }
      sendJson(res, 200, {
        ok: true,
        package: {
          id: String(pack.id),
          slot: String(pack.slot),
          name: String(pack.name || pack.id),
          version: String(pack.version || '1.0.0'),
          sizeBytes,
          shareCode: encoded.shareCode,
          pack,
        },
      });
      return true;
    }

    // 9. Eggs progress (/api/mobile/eggs & /api/mobile/sync/achievements)
    if (req.method === 'GET' && (pathname === '/api/mobile/eggs' || pathname === '/api/mobile/sync/achievements')) {
      sendJson(res, 200, buildEggsSnapshot());
      return true;
    }
    if (req.method === 'POST' && (pathname === '/api/mobile/eggs' || pathname === '/api/mobile/sync/achievements')) {
      if (!isCapEnabled('mobileRemoteControl', true)) {
        sendCapabilityDenied(res, 'mobileRemoteControl');
        return true;
      }
      const body = await readJsonBody(req, PAIR_EXCHANGE_MAX_BODY_BYTES);
      const rawInEggs = Array.isArray(body?.unlocked)
        ? body.unlocked
        : (Array.isArray(body?.achievements?.easterEggs?.unlocked) ? body.achievements.easterEggs.unlocked : []);
      const curUnlocked = Array.isArray(getSkinState().hiveUnlockedEggs) ? getSkinState().hiveUnlockedEggs : [];
      const nextEggUnlocked = Array.from(new Set([...curUnlocked, ...rawInEggs].filter((id) => ALLOWED_EASTER_EGG_IDS.has(id))));
      const now = nowFn();
      const inTimestamps = normalizeTimestampMap(body?.unlockedAt || body?.easterEggUnlockedAt, ALLOWED_EASTER_EGG_IDS);
      persisted.easterEggUnlockedAt = mergeEarlierTimestamps(persisted.easterEggUnlockedAt, inTimestamps, nextEggUnlocked, now);
      savePersistedState();
      const nextCfg = updateSkinState({ hiveUnlockedEggs: nextEggUnlocked });
      const snap = buildEggsSnapshot(nextCfg);
      broadcast('eggs', snap);
      sendJson(res, 200, snap);
      return true;
    }

    // 10. GET /api/mobile/assets/manifest (async streaming SHA-256 + FIFO cache)
    if (req.method === 'GET' && pathname === '/api/mobile/assets/manifest') {
      const cat = String(urlObj.searchParams.get('category') || '').trim();
      const manifest = await scanAssetManifestAsync(cat);
      sendJson(res, 200, manifest);
      return true;
    }

    // 11. GET | HEAD /api/mobile/assets/file?path=... (Range 206 / 416 / ETag / traversal guard)
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/api/mobile/assets/file') {
      const relPath = urlObj.searchParams.get('path') || '';
      const resolved = resolveSafeAssetFile(relPath);
      if (!resolved.ok) {
        sendJson(res, resolved.status, { ok: false, error: resolved.error });
        return true;
      }

      const { absPath, stat, mime } = resolved;
      const totalSize = stat.size;
      const sha256 = await computeCachedSha256Async(absPath, stat);
      const etag = `"${sha256}"`;
      const rangeHeader = String(req.headers.range || '').trim();

      if (!rangeHeader && req.headers['if-none-match'] === etag) {
        res.writeHead(304, {
          ...MOBILE_CORS_HEADERS,
          ETag: etag,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'private, max-age=3600',
        });
        res.end();
        return true;
      }

      if (rangeHeader) {
        const parsedRange = parseByteRangeHeader(rangeHeader, totalSize);
        if (!parsedRange.ok) {
          res.writeHead(416, {
            ...MOBILE_CORS_HEADERS,
            'Content-Range': `bytes */${totalSize}`,
            'Accept-Ranges': 'bytes',
            ETag: etag,
          });
          res.end();
          return true;
        }
        const { start, end } = parsedRange;
        res.writeHead(206, {
          ...MOBILE_CORS_HEADERS,
          'Content-Type': mime,
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          'Accept-Ranges': 'bytes',
          ETag: etag,
          'Cache-Control': 'private, max-age=3600',
        });
        if (req.method === 'HEAD') {
          res.end();
          return true;
        }
        fs.createReadStream(absPath, { start, end }).pipe(res);
        return true;
      }

      res.writeHead(200, {
        ...MOBILE_CORS_HEADERS,
        'Content-Type': mime,
        'Content-Length': totalSize,
        'Accept-Ranges': 'bytes',
        ETag: etag,
        'Cache-Control': 'private, max-age=3600',
      });
      if (req.method === 'HEAD') {
        res.end();
        return true;
      }
      fs.createReadStream(absPath).pipe(res);
      return true;
    }

    // 12. GET /api/mobile/files/read | /api/mobile/fs/read
    if (req.method === 'GET' && (pathname === '/api/mobile/files/read' || pathname === '/api/mobile/fs/read')) {
      if (!isCapEnabled('mobileSyncReadOnly', true)) {
        sendCapabilityDenied(res, 'mobileSyncReadOnly');
        return true;
      }
      const rawPath = urlObj.searchParams.get('path') || '';
      const resolved = resolveSafeReadableFile(rawPath);
      if (!resolved.ok) {
        sendJson(res, resolved.status, { ok: false, error: resolved.error });
        return true;
      }

      const { absPath, stat } = resolved;
      const name = path.basename(absPath);
      const ext = path.extname(name).toLowerCase();
      const size = stat.size;
      const mtimeMs = Math.trunc(stat.mtimeMs);
      const isMarkdown = READABLE_MARKDOWN_EXTS.has(ext);
      const isImage = Boolean(READABLE_IMAGE_MIME_MAP[ext]);

      if (size === 0) {
        sendJson(res, 200, {
          ok: true,
          path: absPath,
          name,
          size: 0,
          mtimeMs,
          isMarkdown,
          isImage,
          isBinary: false,
          mime: guessReadableMime(ext, false),
          totalLines: 0,
          startLine: 0,
          endLine: 0,
          truncated: false,
          content: '',
        });
        return true;
      }

      let isBinary = false;
      let truncated = false;
      let totalLines = 0;
      let startLine = 0;
      let endLine = 0;
      let content = '';

      const fd = fs.openSync(absPath, 'r');
      try {
        const probeLen = Math.min(size, READABLE_BINARY_PROBE_BYTES);
        const probeBuf = Buffer.allocUnsafe(probeLen);
        const probeRead = readExactUpTo(fd, probeBuf, 0, probeLen, 0);
        isBinary = probeBuf.subarray(0, probeRead).includes(0);

        if (!isImage && !isBinary) {
          truncated = size > READABLE_TEXT_MAX_BYTES;
          const targetBytes = truncated ? READABLE_TEXT_TRUNCATED_BYTES : size;
          let textBuf;
          if (targetBytes <= probeRead) {
            textBuf = probeBuf.subarray(0, targetBytes);
          } else {
            textBuf = Buffer.allocUnsafe(targetBytes);
            probeBuf.subarray(0, probeRead).copy(textBuf, 0);
            const restRead = readExactUpTo(fd, textBuf, probeRead, targetBytes - probeRead, probeRead);
            textBuf = textBuf.subarray(0, probeRead + restRead);
          }

          const normalizedText = textBuf.toString('utf8').replace(/\r\n/g, '\n');
          if (normalizedText.length > 0) {
            const lines = normalizedText.split('\n');
            if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
            totalLines = lines.length;
            if (totalLines > 0) {
              const rawStart = urlObj.searchParams.get('startLine');
              const rawEnd = urlObj.searchParams.get('endLine');
              let reqStart = 1;
              let reqEnd = totalLines;
              if (rawStart !== null && rawStart.trim() !== '') {
                const parsedStart = Number(rawStart);
                if (Number.isFinite(parsedStart)) reqStart = Math.trunc(parsedStart);
              }
              if (rawEnd !== null && rawEnd.trim() !== '') {
                const parsedEnd = Number(rawEnd);
                if (Number.isFinite(parsedEnd)) reqEnd = Math.trunc(parsedEnd);
              }
              startLine = Math.max(1, Math.min(totalLines, reqStart));
              endLine = Math.max(startLine, Math.min(totalLines, reqEnd));
              content = redactSensitiveText(lines.slice(startLine - 1, endLine).join('\n'));
            }
          }
        }
      } finally {
        fs.closeSync(fd);
      }

      sendJson(res, 200, {
        ok: true,
        path: absPath,
        name,
        size,
        mtimeMs,
        isMarkdown,
        isImage,
        isBinary,
        mime: guessReadableMime(ext, isBinary),
        totalLines,
        startLine,
        endLine,
        truncated,
        content,
      });
      return true;
    }

    // 13. GET | HEAD /api/mobile/fs/raw
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/api/mobile/fs/raw') {
      if (!isCapEnabled('mobileSyncReadOnly', true)) {
        sendCapabilityDenied(res, 'mobileSyncReadOnly');
        return true;
      }
      const rawPath = urlObj.searchParams.get('path') || '';
      const resolved = resolveSafeReadableFile(rawPath);
      if (!resolved.ok) {
        sendJson(res, resolved.status, { ok: false, error: resolved.error });
        return true;
      }
      const { absPath, stat } = resolved;
      const ext = path.extname(absPath).toLowerCase();
      const mime = READABLE_IMAGE_MIME_MAP[ext];
      if (!mime) {
        sendJson(res, 415, { ok: false, error: `Unsupported media type: ${ext || '(none)'}` });
        return true;
      }
      if (stat.size > READABLE_IMAGE_MAX_BYTES) {
        sendJson(res, 413, { ok: false, error: `Image exceeds limit of ${READABLE_IMAGE_MAX_BYTES} bytes` });
        return true;
      }
      const sha256 = await computeCachedSha256Async(absPath, stat);
      const etag = `"${sha256}"`;
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { ...MOBILE_CORS_HEADERS, ETag: etag, 'Cache-Control': 'private, max-age=60' });
        res.end();
        return true;
      }
      res.writeHead(200, {
        ...MOBILE_CORS_HEADERS,
        'Content-Type': mime,
        'Content-Length': stat.size,
        ETag: etag,
        'Cache-Control': 'private, max-age=60',
      });
      if (req.method === 'HEAD') {
        res.end();
        return true;
      }
      fs.createReadStream(absPath).pipe(res);
      return true;
    }

    // 13b. POST /api/mobile/fs/upload (15 MiB multipart or raw file upload)
    if (req.method === 'POST' && pathname === '/api/mobile/fs/upload') {
      if (!isCapEnabled('mobileBidirectionalChat', false)) {
        sendCapabilityDenied(res, 'mobileBidirectionalChat');
        return true;
      }
      const rawBody = await readBodyBufferWithLimit(req, MOBILE_UPLOAD_MAX_BYTES, { rejectOnAbort: true });
      const contentType = String(req.headers['content-type'] || '');
      let rawName = '';
      let payloadBuf = rawBody;
      if (/^multipart\/form-data/i.test(contentType)) {
        const parsed = parseMultipartFileUpload(contentType, rawBody);
        if (!parsed.ok) {
          sendJson(res, 400, { ok: false, error: parsed.error });
          return true;
        }
        rawName = parsed.filename;
        payloadBuf = parsed.buffer;
      } else {
        const hdrName = typeof req.headers['x-file-name'] === 'string'
          ? req.headers['x-file-name']
          : (Array.isArray(req.headers['x-file-name']) ? req.headers['x-file-name'][0] : '');
        rawName = urlObj.searchParams.get('name') ?? hdrName ?? '';
      }

      const clean = sanitizeUploadFileName(rawName);
      if (!clean.ok) {
        sendJson(res, 400, { ok: false, error: clean.error });
        return true;
      }

      const brainDirs = typeof getAppDataDirs === 'function' ? (getAppDataDirs() || []).filter(Boolean) : [];
      const candidateDirs = typeof getCandidateAppDataDirs === 'function' ? (getCandidateAppDataDirs() || []).filter(Boolean) : [];
      const envAppData = typeof process.env.ANTIGRAVITY_APP_DATA_DIR === 'string' ? process.env.ANTIGRAVITY_APP_DATA_DIR.trim() : '';
      const rootDir = uploadsBaseDir || brainDirs[0] || candidateDirs[0] || envAppData || path.join(os.homedir(), '.antigravity-tools');
      const uploadsRoot = path.resolve(rootDir, 'mobile_uploads');
      fs.mkdirSync(uploadsRoot, { recursive: true });
      const realUploadsRoot = fs.realpathSync(uploadsRoot);
      const targetName = `${nowFn()}_${randomBytes(3).toString('hex')}_${clean.safeName}`;
      const resolvedAbsPath = path.resolve(realUploadsRoot, targetName);
      if (!resolvedAbsPath.startsWith(realUploadsRoot + path.sep)) {
        sendJson(res, 403, { ok: false, error: 'Forbidden upload target path' });
        return true;
      }
      fs.writeFileSync(resolvedAbsPath, payloadBuf, { mode: 0o600 });
      const sha256 = createHash('sha256').update(payloadBuf).digest('hex');
      sendJson(res, 201, {
        ok: true,
        path: resolvedAbsPath,
        displayName: clean.safeName,
        sizeBytes: payloadBuf.length,
        sha256,
      });
      return true;
    }

    // 14. POST /api/mobile/acp/validate
    if (req.method === 'POST' && pathname === '/api/mobile/acp/validate') {
      if (!isCapEnabled('mobileBidirectionalChat', true)) {
        sendCapabilityDenied(res, 'mobileBidirectionalChat');
        return true;
      }
      const body = await readJsonBody(req, PAIR_EXCHANGE_MAX_BODY_BYTES);
      const appDataDir = body?.appDataDir !== undefined ? String(body.appDataDir) : DEFAULT_ACP_APP_DATA_DIR;
      if (!isValidAcpAppDataDir(appDataDir)) {
        sendJson(res, 400, { ok: false, error: 'Invalid app_data_dir parameter' });
        return true;
      }
      sendJson(res, 200, { ok: true, appDataDir, maxTunnels: MAX_ACP_TUNNELS, activeTunnels: activeAcpTunnels.size });
      return true;
    }

    // 15. GET /api/mobile/acp/tunnel (hint when missing Upgrade header)
    if (req.method === 'GET' && pathname === '/api/mobile/acp/tunnel') {
      sendJson(res, 400, { ok: false, error: 'Upgrade: gemineko-acp header required' });
      return true;
    }

    sendJson(res, 404, { ok: false, error: `Unknown mobile bridge endpoint: ${req.method} ${pathname}` });
    return true;
  }

  function writeUpgradeErrorAndDestroy(socket, statusLine, bodyText, contentType = '') {
    if (!socket || socket.destroyed) return;
    const lines = [`HTTP/1.1 ${statusLine}`];
    if (contentType) lines.push(`Content-Type: ${contentType}`);
    lines.push('Connection: close', '', bodyText);
    try {
      socket.end(lines.join('\r\n'), () => {
        try { socket.destroy(); } catch {}
      });
    } catch {
      try { socket.destroy(); } catch {}
    }
  }

  function handleUpgrade(req, socket, head = Buffer.alloc(0), parsedUrl = null) {
    if (!socket) return;
    try { socket.on('error', () => {}); } catch {}

    let urlObj = parsedUrl;
    if (!urlObj) {
      try {
        urlObj = new URL(req?.url || '/', 'http://127.0.0.1');
      } catch {
        writeUpgradeErrorAndDestroy(socket, '400 Bad Request', 'Bad Request');
        return;
      }
    }

    if (urlObj.pathname !== '/api/mobile/acp/tunnel') {
      writeUpgradeErrorAndDestroy(socket, '403 Forbidden', 'Forbidden');
      return;
    }

    const authedDevice = authenticateRequest(req, urlObj, false);
    if (!authedDevice) {
      writeUpgradeErrorAndDestroy(socket, '401 Unauthorized', 'Unauthorized', 'text/plain');
      return;
    }

    if (!isCapEnabled('mobileBidirectionalChat', true)) {
      writeUpgradeErrorAndDestroy(socket, '403 Forbidden', 'Capability disabled: mobileBidirectionalChat', 'text/plain');
      return;
    }

    const upgradeHeader = String(req?.headers?.upgrade || '').trim().toLowerCase();
    if (upgradeHeader !== 'gemineko-acp') {
      writeUpgradeErrorAndDestroy(socket, '400 Bad Request', 'Bad Upgrade');
      return;
    }

    const rawAppDataDir = urlObj.searchParams.get('app_data_dir');
    const appDataDir = rawAppDataDir === null || rawAppDataDir === '' ? DEFAULT_ACP_APP_DATA_DIR : rawAppDataDir;
    if (!isValidAcpAppDataDir(appDataDir)) {
      writeUpgradeErrorAndDestroy(socket, '400 Bad Request', 'Invalid app_data_dir');
      return;
    }

    const tunnelLimit = Math.max(1, Number(maxAcpTunnels) || MAX_ACP_TUNNELS);
    if (activeAcpTunnels.size >= tunnelLimit) {
      writeUpgradeErrorAndDestroy(socket, '429 Too Many Requests', 'Too many active ACP tunnels');
      return;
    }

    try { socket.pause?.(); } catch {}

    let child = null;
    let settledStart = false;
    let upgradeWritten = false;
    let cleanedUp = false;

    const tunnelEntry = {
      deviceId: authedDevice.deviceId,
      appDataDir,
      createdAt: nowFn(),
      close: () => cleanup(true),
    };
    activeAcpTunnels.add(tunnelEntry);

    const cleanup = (forceKill = true) => {
      if (cleanedUp) return;
      cleanedUp = true;
      activeAcpTunnels.delete(tunnelEntry);
      if (child) {
        try { socket.unpipe?.(child.stdin); } catch {}
        try { child.stdout?.unpipe?.(socket); } catch {}
        try { child.stdin?.destroy?.(); } catch {}
        try { child.stdout?.destroy?.(); } catch {}
        try { child.stderr?.destroy?.(); } catch {}
        if (forceKill) {
          try { if (!child.killed) child.kill(); } catch {}
        }
      }
      if (!socket.destroyed) {
        try { socket.end(); } catch {}
      }
    };

    const onSocketTerminate = () => cleanup(true);
    socket.on('close', onSocketTerminate);
    socket.on('end', onSocketTerminate);
    socket.on('error', onSocketTerminate);

    try {
      child = spawnAgyForTunnel(appDataDir);
    } catch {
      activeAcpTunnels.delete(tunnelEntry);
      writeUpgradeErrorAndDestroy(socket, '503 Service Unavailable', 'agy binary unavailable', 'text/plain');
      return;
    }

    if (!child || !child.stdin || !child.stdout) {
      cleanup(true);
      writeUpgradeErrorAndDestroy(socket, '503 Service Unavailable', 'agy binary unavailable', 'text/plain');
      return;
    }

    child.stderr?.on('data', () => {});
    child.stderr?.on('error', () => {});
    child.stdin.on('error', () => cleanup(true));
    child.stdout.on('error', () => cleanup(true));

    const completeUpgrade = () => {
      if (settledStart || cleanedUp || socket.destroyed) return;
      settledStart = true;
      upgradeWritten = true;
      try {
        socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: gemineko-acp\r\nConnection: Upgrade\r\n\r\n');
        if (head && head.length > 0 && child.stdin.writable) child.stdin.write(head);
        child.stdout.pipe(socket);
        socket.pipe(child.stdin);
      } catch {
        cleanup(true);
      }
    };

    child.once('error', () => {
      if (!upgradeWritten) {
        cleanup(true);
        writeUpgradeErrorAndDestroy(socket, '503 Service Unavailable', 'agy binary unavailable', 'text/plain');
      } else {
        cleanup(true);
      }
    });
    child.once('close', () => cleanup(false));
    child.once('spawn', completeUpgrade);
    if (!Array.isArray(child.spawnargs) && typeof child.pid !== 'number') {
      setTimeout(completeUpgrade, 10).unref?.();
    }
  }

  function close() {
    clearInterval(mobileHeartbeatTimer);
    try { desktopLive.close(); } catch {}
    for (const [client, meta] of Array.from(mobileSseClients.entries())) {
      try { meta?.closeStream?.(); } catch {}
      try { client.end(); } catch {}
    }
    mobileSseClients.clear();
    for (const tunnel of Array.from(activeAcpTunnels)) {
      try { tunnel.close(); } catch {}
    }
    activeAcpTunnels.clear();
  }

  return {
    handleRequest,
    handleUpgrade,
    broadcast,
    desktopLive,
    startPairing: createPairCodeEntry,
    listActivePairCodes: () => {
      purgeExpiredPairCodes();
      return Array.from(activePairCodes.values()).map((c) => ({ pairId: c.pairId, code: c.code, expiresAt: c.expiresAt }));
    },
    listDevices: listPublicDevices,
    revokeDevice: (deviceId) => revokeDevicesByTarget(String(deviceId || ''), false),
    revokeAllDevices: () => revokeDevicesByTarget('', true),
    getSseClientCount: () => mobileSseClients.size,
    getActiveAcpTunnelCount: () => activeAcpTunnels.size,
    getPairedDeviceCount: () => persisted.devices.length,
    getFileHashCacheSize: () => fileHashCache.size,
    getStats: () => ({
      pairedDeviceCount: persisted.devices.length,
      sseClientCount: mobileSseClients.size,
      activeAcpTunnelCount: activeAcpTunnels.size,
      fileHashCacheSize: fileHashCache.size,
      activePairCodeCount: activePairCodes.size,
    }),
    close,
  };
}

module.exports = {
  MOBILE_BRIDGE_PROTOCOL,
  MAX_MOBILE_SSE_CLIENTS,
  MAX_ACP_TUNNELS,
  MAX_FILE_HASH_CACHE_ENTRIES,
  DEFAULT_ACP_APP_DATA_DIR,
  DEFAULT_PAIR_CODE_TTL_MS,
  DEFAULT_MAX_ACTIVE_PAIR_CODES,
  DEFAULT_MAX_PAIR_FAILURES,
  DEFAULT_MOBILE_HEARTBEAT_MS,
  DEFAULT_MOBILE_MAX_BODY_BYTES,
  PAIR_EXCHANGE_MAX_BODY_BYTES,
  MOBILE_UPLOAD_MAX_BYTES,
  MOBILE_UPLOAD_ALLOWED_EXTS,
  MOBILE_ASSET_MIME_MAP,
  WIDGET_DOWNLOAD_ID_RE,
  MAX_WIDGET_DOWNLOAD_BYTES,
  CAPABILITY_NAMES,
  parseMultipartFileUpload,
  isValidWidgetDownloadId,
  isValidAcpAppDataDir,
  resolveAgyBinary,
  spawnAgyProcess,
  isLoopbackAddress,
  isLoopbackHostHeader,
  isAllowedLoopbackOriginHeader,
  sanitizeUploadFileName,
  discoverLanIpv4Addresses,
  normalizeReadableFilePath,
  isSensitiveReadablePath,
  parseByteRangeHeader,
  computeFileSha256Async,
  createMobileBridge,
};
