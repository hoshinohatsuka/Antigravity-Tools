/**
 * @file Antigravity-tools · L1 Desktop Live Conversation & Status Reader (zero external dependencies, CommonJS).
 * Adapted from AEmbers/gemineko-hive (`src/sidecar/desktop-live.mjs`) under MIT License.
 * Provides strictly validated, read-only, credential-redacted conversation inspection for Mobile Bridge.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CONVERSATION_ID_RE = /^[A-Za-z0-9._-]{4,128}$/;
const PROJECT_ID_RE = /^[A-Za-z0-9._-]{3,128}$/;
const TOOL_SUMMARY_MAX_CHARS = 600;
const DEFAULT_TRANSCRIPT_TAIL_BYTES = 512 * 1024;
const CONV_MESSAGES_RE = /^\/api\/mobile\/desktop\/conversations\/([^/]+)\/messages$/;

/**
 * Validate conversation ID (blocks slashes, `..`, and null bytes).
 * @param {string} rawId
 * @returns {boolean}
 */
function isValidConversationId(rawId) {
  if (typeof rawId !== 'string') return false;
  if (rawId === '.' || rawId === '..' || rawId.includes('..')) return false;
  return CONVERSATION_ID_RE.test(rawId);
}

/**
 * Validate project ID (blocks slashes, `..`, and null bytes).
 * @param {string} rawId
 * @returns {boolean}
 */
function isValidProjectId(rawId) {
  if (typeof rawId !== 'string') return false;
  if (rawId === '.' || rawId === '..' || rawId.includes('..')) return false;
  return PROJECT_ID_RE.test(rawId);
}

/**
 * Decode a `file://` URI into a readable filesystem path.
 * @param {string} uri
 * @returns {string}
 */
function fileUriToReadablePath(uri) {
  if (typeof uri !== 'string') return '';
  let raw = uri.trim();
  if (!raw || /[\0\r\n]/.test(raw) || !/^file:\/\//i.test(raw)) return '';

  const localhostMatch = /^file:\/\/localhost(\/.*)$/i.exec(raw);
  const tripleSlashMatch = /^file:\/\/\/(.*)$/i.exec(raw);
  const driveMatch = /^file:\/\/([a-zA-Z]:[\\/].*)$/i.exec(raw);
  if (localhostMatch) {
    raw = localhostMatch[1];
  } else if (tripleSlashMatch) {
    raw = `/${tripleSlashMatch[1]}`;
  } else if (driveMatch) {
    raw = driveMatch[1];
  } else {
    return '';
  }

  raw = raw.replace(/(?:%[0-9a-fA-F]{2})+/g, (seq) => {
    try {
      return decodeURIComponent(seq);
    } catch {
      return seq;
    }
  });

  if (/[\0\r\n]/.test(raw)) return '';
  raw = raw.replace(/\\/g, '/').replace(/\/+/g, '/');
  if (/^\/[a-zA-Z]:(?:\/|$)/.test(raw)) {
    raw = raw.slice(1);
  }

  const winMatch = /^([a-zA-Z]):(\/.*)?$/.exec(raw);
  if (winMatch) {
    const drive = winMatch[1].toUpperCase();
    let rest = winMatch[2] || '/';
    if (rest.length > 1) rest = rest.replace(/\/+$/, '');
    return `${drive}:${rest}`;
  }

  if (!raw.startsWith('/')) return '';
  return raw.length > 1 ? raw.replace(/\/+$/, '') : '/';
}

/**
 * Encode an absolute local filesystem path into a canonical `file:///` URI.
 * @param {string} resolvedPath
 * @returns {string}
 */
function readablePathToFileUri(resolvedPath) {
  const norm = String(resolvedPath || '').trim().replace(/\\/g, '/').replace(/\/+/g, '/');
  const winMatch = /^([a-zA-Z]):(\/.*)?$/.exec(norm);
  if (winMatch) {
    const drive = winMatch[1].toLowerCase();
    const rest = (winMatch[2] || '/').replace(/\/+$/, '');
    if (!rest || rest === '/') return `file:///${drive}%3A/`;
    const encoded = rest.split('/').filter(Boolean).map((seg) => encodeURIComponent(seg)).join('/');
    return `file:///${drive}%3A/${encoded}`;
  }
  const cleanPosix = norm.replace(/\/+$/, '');
  if (!cleanPosix || cleanPosix === '/') return 'file:///';
  const encoded = cleanPosix.split('/').filter(Boolean).map((seg) => encodeURIComponent(seg)).join('/');
  return `file:///${encoded}`;
}

/**
 * Redact CSRF tokens, Bearer tokens, API keys, and passwords from text/error outputs.
 * @param {unknown} rawText
 * @param {Record<string, string | undefined>} [env]
 * @returns {string}
 */
function redactSensitiveText(rawText, env = process.env) {
  let out = String(rawText ?? '');
  if (!out) return '';

  for (const key of ['ANTIGRAVITY_CSRF_TOKEN', 'CODEIUM_CSRF_TOKEN']) {
    const val = typeof env?.[key] === 'string' ? env[key].trim() : '';
    if (val && val.length >= 4 && out.includes(val)) {
      out = out.split(val).join('[REDACTED]');
    }
  }

  out = out
    .replace(/((?:x-(?:codeium|antigravity)-csrf-token|csrf_token|csrfToken)\s*[:=]\s*["']?)[^\s"'&;,\r\n]+(["']?)/gi, '$1[REDACTED]$2')
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/-]{8,}=*/gi, '$1[REDACTED]')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED]')
    .replace(/\bsk-[0-9A-Za-z_-]{16,}\b/g, '[REDACTED]')
    .replace(/\b(?:ghp|gho|ghu|ghs)_[0-9A-Za-z]{20,}\b/g, '[REDACTED]')
    .replace(/\bgithub_pat_[0-9A-Za-z_]{20,}\b/g, '[REDACTED]')
    .replace(/([?&]?(?:token|password|passwd|secret|api_key|apikey)=)[^&\s\r\n"']+/gi, '$1[REDACTED]')
    .replace(/("(?:password|csrfToken|csrf_token|apiKey|secret|token)"\s*:\s*")[^"]*(")/gi, '$1[REDACTED]$2');

  return out;
}

/**
 * Extract the quoted `.exe` path from Windows `agentapi.bat`.
 * @param {string} batContent
 * @returns {string}
 */
function parseAgentApiBatExe(batContent) {
  if (typeof batContent !== 'string' || !batContent) return '';
  const m = /"([^"\r\n]+\.exe)"/i.exec(batContent);
  if (!m || !m[1]) return '';
  const exe = m[1].trim();
  if (!exe || exe.includes('\0')) return '';
  return exe;
}

/**
 * Resolve native `agentapi` executable safely without shell invocation.
 * @param {object} [opts]
 * @returns {{ exe: string, prefixArgs: string[], source: string, batPath?: string } | null}
 */
function resolveAgentApiCommand(opts = {}) {
  const env = opts.env || process.env;
  const appDataDirs = Array.isArray(opts.appDataDirs) ? opts.appDataDirs : [];
  const fsExists = typeof opts.fsExists === 'function' ? opts.fsExists : fs.existsSync;
  const fsReadFile = typeof opts.fsReadFile === 'function' ? opts.fsReadFile : fs.readFileSync;
  const platform = opts.platform || process.platform;

  const envExe = typeof env?.ANTIGRAVITY_AGENTAPI_EXE === 'string' ? env.ANTIGRAVITY_AGENTAPI_EXE.trim() : '';
  if (envExe && !envExe.includes('\0')) {
    return { exe: envExe, prefixArgs: ['agentapi'], source: 'env' };
  }

  for (const dir of appDataDirs) {
    if (!dir || typeof dir !== 'string') continue;
    const isWinDir = platform === 'win32' && (process.platform === 'win32' || /^[A-Za-z]:[\\/]/.test(dir) || dir.includes('\\'));
    const dirPathMod = isWinDir ? path.win32 : path.posix;
    if (platform === 'win32') {
      const batPath = dirPathMod.join(dir, 'bin', 'agentapi.bat');
      try {
        if (!fsExists(batPath)) continue;
        const exe = parseAgentApiBatExe(fsReadFile(batPath, 'utf8'));
        if (exe) return { exe, prefixArgs: ['agentapi'], source: 'agentapi.bat', batPath };
      } catch {
        continue;
      }
    } else {
      const binPath = dirPathMod.join(dir, 'bin', 'agentapi');
      try {
        if (fsExists(binPath)) return { exe: binPath, prefixArgs: [], source: 'agentapi-bin' };
      } catch {
        continue;
      }
    }
  }

  return null;
}

function extractUserInputText(rawContent) {
  let text = String(rawContent || '');
  const reqMatch = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i.exec(text);
  if (reqMatch) text = reqMatch[1];
  text = text.replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '');
  return text.trim();
}

function extractAgentApiMessageText(rawContent) {
  const raw = String(rawContent || '');
  if (!raw.includes('[Message]') || !raw.includes('content=')) return '';
  if (/\[Message\][^\r\n]*\bsender=system\b/i.test(raw)) return '';
  const idx = raw.indexOf('content=');
  let body = raw.slice(idx + 'content='.length);
  const endIdx = body.indexOf('</SYSTEM_MESSAGE>');
  if (endIdx !== -1) body = body.slice(0, endIdx);
  body = body.trim();
  if (!body) return '';
  if (/^\[(?:swarm|quota)\]/i.test(body) || body.startsWith('Task id "')) return '';
  return body;
}

function truncateToolSummary(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return '';
  if (text.length <= TOOL_SUMMARY_MAX_CHARS) return text;
  return `${text.slice(0, TOOL_SUMMARY_MAX_CHARS - 3)}...`;
}

/**
 * Normalize a single `transcript.jsonl` JSON record into a safe mobile-readable message entry.
 * @param {any} row
 * @param {number} [fallbackStepIndex]
 * @returns {object | null}
 */
function normalizeTranscriptRow(row, fallbackStepIndex = 0) {
  if (!row || typeof row !== 'object') return null;

  const source = String(row.source || '').toUpperCase();
  const type = String(row.type || '').toUpperCase();
  const rawStep = row.step_index ?? row.stepIndex;
  const stepIndex = Number.isFinite(Number(rawStep)) ? Math.trunc(Number(rawStep)) : fallbackStepIndex;
  const createdAt = row.created_at || row.createdAt || null;

  if (source === 'SYSTEM_SDK') return null;

  if (source === 'USER_EXPLICIT' && type === 'USER_INPUT') {
    const text = redactSensitiveText(extractUserInputText(row.content));
    if (!text) return null;
    return { stepIndex, role: 'user', kind: 'text', text, createdAt };
  }

  if (source === 'SYSTEM' && type === 'SYSTEM_MESSAGE') {
    const text = redactSensitiveText(extractAgentApiMessageText(row.content));
    if (!text) return null;
    return { stepIndex, role: 'user', kind: 'text', text, source: 'agentapi', createdAt };
  }

  if (source === 'MODEL' && type === 'PLANNER_RESPONSE') {
    const content = redactSensitiveText(typeof row.content === 'string' ? row.content.trim() : '');
    if (!content) return null;
    return {
      stepIndex,
      role: 'assistant',
      kind: 'text',
      text: content,
      model: typeof row.model === 'string' && row.model ? row.model : null,
      inputTokens: Number.isFinite(Number(row.input_tokens)) ? Number(row.input_tokens) : 0,
      outputTokens: Number.isFinite(Number(row.output_tokens)) ? Number(row.output_tokens) : 0,
      cacheReadTokens: Number.isFinite(Number(row.cache_read_tokens)) ? Number(row.cache_read_tokens) : 0,
      createdAt,
    };
  }

  if (source === 'MODEL' && type === 'GENERIC') {
    const rawStr = String(row.content || '');
    const cleanedBody = rawStr
      .split(/\r?\n/)
      .filter((line) => !/^\s*(?:Created|Completed)\s+At\s*:/i.test(line))
      .join('\n')
      .trim();
    if (/^ok$/i.test(cleanedBody)) return null;
    const summary = redactSensitiveText(truncateToolSummary(rawStr));
    if (!summary) return null;
    return {
      stepIndex,
      role: 'assistant',
      kind: 'tool',
      status: typeof row.status === 'string' && row.status ? row.status : null,
      text: summary,
      createdAt,
    };
  }

  return null;
}

/**
 * Parse multiline JSONL transcript text into normalized, redacted entries.
 * @param {string} rawText
 * @param {number} [startLineIndex]
 * @returns {{ entries: object[], lastStepIndex: number }}
 */
function parseTranscriptText(rawText, startLineIndex = 0) {
  const lines = String(rawText || '').split(/\r?\n/);
  const entries = [];
  let lastStepIndex = -1;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    const entry = normalizeTranscriptRow(row, startLineIndex + i);
    if (!entry) continue;
    entries.push(entry);
    if (entry.stepIndex > lastStepIndex) lastStepIndex = entry.stepIndex;
  }

  return { entries, lastStepIndex };
}

/**
 * Read only the trailing slice (`maxBytes`) of a `transcript.jsonl` file and return at most `limit` entries.
 * @param {string} filePath
 * @param {{ limit?: number, maxBytes?: number }} [opts]
 * @returns {{ entries: object[], truncated: boolean, totalBytes: number }}
 */
function readTranscriptTail(filePath, { limit = 60, maxBytes = DEFAULT_TRANSCRIPT_TAIL_BYTES } = {}) {
  const safeLimit = Math.max(1, Math.min(500, Math.trunc(Number(limit) || 60)));
  const capBytes = Math.max(1024, Math.trunc(Number(maxBytes) || DEFAULT_TRANSCRIPT_TAIL_BYTES));
  const stat = fs.statSync(filePath);
  const totalBytes = stat.size;
  if (totalBytes <= 0) {
    return { entries: [], truncated: false, totalBytes: 0 };
  }

  const startPos = Math.max(0, totalBytes - capBytes);
  const readLen = totalBytes - startPos;
  const buf = Buffer.allocUnsafe(readLen);
  const fd = fs.openSync(filePath, 'r');
  let bytesRead = 0;
  try {
    while (bytesRead < readLen) {
      const n = fs.readSync(fd, buf, bytesRead, readLen - bytesRead, startPos + bytesRead);
      if (n <= 0) break;
      bytesRead += n;
    }
  } finally {
    fs.closeSync(fd);
  }

  let text = buf.subarray(0, bytesRead).toString('utf8');
  if (startPos > 0) {
    const firstNl = text.indexOf('\n');
    text = firstNl !== -1 ? text.slice(firstNl + 1) : '';
  }

  const parsed = parseTranscriptText(text, 0);
  const entries = parsed.entries.slice(-safeLimit);
  return {
    entries,
    truncated: startPos > 0 || parsed.entries.length > safeLimit,
    totalBytes,
  };
}

/**
 * Create L1 Desktop Live read-only bridge service.
 * @param {object} [deps]
 */
function createDesktopLiveService(deps = {}) {
  const {
    getAppDataDirs = null,
    getCandidateAppDataDirs = null,
    getActiveConversationId = null,
    getLiveActivity = () => null,
    env = process.env,
    sendJson = (res, status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    },
    nowFn = () => Date.now(),
  } = deps;

  function resolveAppDataDirs() {
    const raw = [];
    if (typeof getAppDataDirs === 'function') {
      raw.push(...(getAppDataDirs() || []));
    }
    if (typeof getCandidateAppDataDirs === 'function') {
      raw.push(...(getCandidateAppDataDirs() || []));
    }
    if (typeof env?.ANTIGRAVITY_APP_DATA_DIR === 'string' && env.ANTIGRAVITY_APP_DATA_DIR.trim()) {
      raw.push(env.ANTIGRAVITY_APP_DATA_DIR.trim());
    }
    if (raw.length === 0) {
      raw.push(path.join(os.homedir(), '.gemini', 'antigravity'));
    }
    const dedup = [];
    const seen = new Set();
    for (const d of raw) {
      if (typeof d !== 'string' || !d.trim()) continue;
      const abs = path.resolve(d.trim());
      if (!seen.has(abs)) {
        seen.add(abs);
        dedup.push(abs);
      }
    }
    return dedup;
  }

  function listConversations({ limit = 20 } = {}) {
    const safeLimit = Math.max(1, Math.min(100, Math.trunc(Number(limit) || 20)));
    const items = [];
    const seenIds = new Set();
    const dirs = resolveAppDataDirs();

    for (const appDir of dirs) {
      const brainDir = path.join(appDir, 'brain');
      if (!fs.existsSync(brainDir)) continue;
      let ents = [];
      try {
        ents = fs.readdirSync(brainDir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const ent of ents) {
        if (!ent || !ent.isDirectory()) continue;
        const cid = ent.name;
        if (!isValidConversationId(cid) || seenIds.has(cid)) continue;
        const transcriptPath = path.join(brainDir, cid, '.system_generated', 'logs', 'transcript.jsonl');
        if (!fs.existsSync(transcriptPath)) continue;
        try {
          const st = fs.statSync(transcriptPath);
          if (!st.isFile()) continue;
          seenIds.add(cid);
          items.push({
            conversationId: cid,
            sizeBytes: st.size,
            updatedAt: Math.trunc(st.mtimeMs),
          });
        } catch {
          continue;
        }
      }
    }

    items.sort((a, b) => b.updatedAt - a.updatedAt);
    return items.slice(0, safeLimit);
  }

  function findConversationTranscript(conversationId) {
    if (!isValidConversationId(conversationId)) return '';
    for (const appDir of resolveAppDataDirs()) {
      const brainDir = path.join(appDir, 'brain');
      if (!fs.existsSync(brainDir)) continue;
      let realBrain;
      try {
        realBrain = fs.realpathSync(brainDir);
      } catch {
        continue;
      }
      const candidate = path.join(realBrain, conversationId, '.system_generated', 'logs', 'transcript.jsonl');
      if (!fs.existsSync(candidate)) continue;
      try {
        const realTarget = fs.realpathSync(candidate);
        if (!realTarget.startsWith(realBrain + path.sep)) continue;
        if (fs.statSync(realTarget).isFile()) return realTarget;
      } catch {
        continue;
      }
    }
    return '';
  }

  function getConversationMessages(conversationId, { limit = 60 } = {}) {
    if (!isValidConversationId(conversationId)) {
      return { ok: false, status: 400, error: 'Invalid conversation ID' };
    }
    const transcriptPath = findConversationTranscript(conversationId);
    if (!transcriptPath) {
      return { ok: false, status: 404, error: 'Conversation transcript not found' };
    }
    try {
      const tail = readTranscriptTail(transcriptPath, { limit });
      return {
        ok: true,
        status: 200,
        conversationId,
        truncated: tail.truncated,
        totalBytes: tail.totalBytes,
        messages: tail.entries,
      };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: redactSensitiveText(err?.message || 'Failed to read conversation transcript', env),
      };
    }
  }

  function getSummary() {
    let live = null;
    try {
      live = typeof getLiveActivity === 'function' ? getLiveActivity() : null;
    } catch {
      live = null;
    }
    let activeConversationId = '';
    try {
      const cid = typeof getActiveConversationId === 'function' ? getActiveConversationId() : '';
      if (isValidConversationId(cid)) activeConversationId = cid;
    } catch {}
    if (!activeConversationId && isValidConversationId(live?.conversationId)) {
      activeConversationId = live.conversationId;
    }
    const conversations = listConversations({ limit: 20 });
    return {
      ok: true,
      online: Boolean(live?.active || conversations.length > 0),
      activeConversationId: activeConversationId || (conversations[0]?.conversationId || ''),
      conversationCount: conversations.length,
      phase: String(live?.phase || 'idle'),
      role: String(live?.role || 'neon'),
      updatedAt: nowFn(),
    };
  }

  async function getStatusSummary() {
    return getSummary();
  }

  async function handleRequest(req, res, urlObj) {
    const pathname = urlObj.pathname;
    if (req.method === 'GET' && pathname === '/api/mobile/desktop/status') {
      sendJson(res, 200, getSummary());
      return true;
    }
    if (req.method === 'GET' && pathname === '/api/mobile/desktop/conversations') {
      const rawLim = Number(urlObj.searchParams.get('limit') || 20);
      const conversations = listConversations({ limit: rawLim });
      sendJson(res, 200, { ok: true, conversations });
      return true;
    }
    const msgMatch = req.method === 'GET' ? CONV_MESSAGES_RE.exec(pathname) : null;
    if (msgMatch) {
      let cid = '';
      try {
        cid = decodeURIComponent(msgMatch[1] || '').trim();
      } catch {
        cid = '';
      }
      const rawLim = Number(urlObj.searchParams.get('limit') || 60);
      const out = getConversationMessages(cid, { limit: rawLim });
      if (!out.ok) {
        sendJson(res, out.status || 400, { ok: false, error: out.error });
        return true;
      }
      sendJson(res, 200, {
        ok: true,
        conversationId: out.conversationId,
        truncated: out.truncated,
        totalBytes: out.totalBytes,
        messages: out.messages,
      });
      return true;
    }
    return false;
  }

  return {
    getSummary,
    getStatusSummary,
    listConversations,
    getConversationMessages,
    handleRequest,
    handleDesktopRequest: handleRequest,
    close() {},
  };
}

module.exports = {
  CONVERSATION_ID_RE,
  PROJECT_ID_RE,
  TOOL_SUMMARY_MAX_CHARS,
  DEFAULT_TRANSCRIPT_TAIL_BYTES,
  isValidConversationId,
  isValidProjectId,
  fileUriToReadablePath,
  readablePathToFileUri,
  redactSensitiveText,
  parseAgentApiBatExe,
  resolveAgentApiCommand,
  normalizeTranscriptRow,
  parseTranscriptText,
  readTranscriptTail,
  createDesktopLiveService,
};
