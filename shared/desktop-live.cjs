/**
 * @file Antigravity-tools · L1 Desktop Live Conversation & Status Reader (zero external dependencies, CommonJS).
 * Adapted from AEmbers/gemineko-hive (`src/sidecar/desktop-live.mjs`) under MIT License.
 * Provides strictly validated, read-only, credential-redacted conversation inspection for Mobile Bridge.
 */

const { spawn: spawnChild } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CONVERSATION_ID_RE = /^[A-Za-z0-9._-]{4,128}$/;
const PROJECT_ID_RE = /^[A-Za-z0-9._-]{3,128}$/;
const MODEL_ID_RE = /^[A-Za-z0-9._:/-]{2,128}$/;
const TOOL_SUMMARY_MAX_CHARS = 600;
const DEFAULT_TRANSCRIPT_TAIL_BYTES = 512 * 1024;
const MAX_DESKTOP_BODY_BYTES = 256 * 1024;
const MAX_MESSAGE_BYTES = 64 * 1024;
const MAX_STREAM_CLIENTS = 16;
const CONV_MESSAGES_RE = /^\/api\/mobile\/desktop\/conversations\/([^/]+)\/messages$/;
const SESSION_ACTION_RE = /^\/api\/mobile\/desktop\/sessions\/([^/]+)\/(transcript|stream|message)$/;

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
const REDACT_PATTERNS = Object.freeze([
  [/((?:x-(?:codeium|antigravity)-csrf-token|csrf_token|csrfToken)\s*[:=]\s*["']?)[^\s"'&;,\r\n]+(["']?)/gi, '$1[REDACTED]$2'],
  [/\b(Bearer\s+)[A-Za-z0-9._~+/-]{8,}=*/gi, '$1[REDACTED]'],
  [/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED]'],
  [/\bsk-[0-9A-Za-z_-]{16,}\b/g, '[REDACTED]'],
  [/\b(?:ghp|gho|ghu|ghs)_[0-9A-Za-z]{20,}\b/g, '[REDACTED]'],
  [/\bgithub_pat_[0-9A-Za-z_]{20,}\b/g, '[REDACTED]'],
  [/([?&]?(?:token|password|passwd|secret|api_key|apikey)=)[^&\s\r\n"']+/gi, '$1[REDACTED]'],
  [/("(?:password|csrfToken|csrf_token|apiKey|secret|token)"\s*:\s*")[^"]*(")/gi, '$1[REDACTED]$2'],
]);

function redactSensitiveText(rawText, env = process.env) {
  let out = String(rawText ?? '');
  if (!out) return '';

  for (const key of ['ANTIGRAVITY_CSRF_TOKEN', 'CODEIUM_CSRF_TOKEN']) {
    const val = typeof env?.[key] === 'string' ? env[key].trim() : '';
    if (val && val.length >= 4 && out.includes(val)) {
      out = out.split(val).join('[REDACTED]');
    }
  }

  for (let i = 0; i < REDACT_PATTERNS.length; i += 1) {
    out = out.replace(REDACT_PATTERNS[i][0], REDACT_PATTERNS[i][1]);
  }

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
    onSendMessage = null,
    onSpawnSession = null,
    onBroadcast = null,
    spawnFn = spawnChild,
    fsExists = fs.existsSync,
    fsReadFile = fs.readFileSync,
    platform = process.platform,
    readJsonBody: injectedReadJsonBody = null,
    streamHeartbeatMs = 20_000,
    env = process.env,
    sendJson = (res, status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    },
    nowFn = () => Date.now(),
  } = deps;

  const streamClients = new Set();

  function readJsonBodyDefault(req, maxBytes = MAX_DESKTOP_BODY_BYTES) {
    if (typeof injectedReadJsonBody === 'function') {
      return injectedReadJsonBody(req, maxBytes);
    }
    const contentLen = Number(req?.headers?.['content-length']);
    if (Number.isFinite(contentLen) && contentLen > maxBytes) {
      const err = new Error(`Request body exceeds limit of ${maxBytes} bytes`);
      err.statusCode = 413;
      err.code = 'PAYLOAD_TOO_LARGE';
      return Promise.reject(err);
    }
    return new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      let done = false;
      const finish = () => {
        req.off?.('data', onData);
        req.off?.('end', onEnd);
        req.off?.('error', onErr);
      };
      const onData = (c) => {
        if (done) return;
        const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
        total += buf.length;
        if (total > maxBytes) {
          done = true;
          finish();
          const err = new Error(`Request body exceeds limit of ${maxBytes} bytes`);
          err.statusCode = 413;
          err.code = 'PAYLOAD_TOO_LARGE';
          reject(err);
          return;
        }
        chunks.push(buf);
      };
      const onEnd = () => {
        if (done) return;
        done = true;
        finish();
        if (!chunks.length) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          resolve({});
        }
      };
      const onErr = (err) => {
        if (done) return;
        done = true;
        finish();
        reject(err);
      };
      req.on('data', onData);
      req.on('end', onEnd);
      req.on('error', onErr);
    });
  }

  function sanitizeTitleForFlag(rawTitle) {
    return String(rawTitle || '')
      .replace(/[\0\r\n]+/g, ' ')
      .replace(/^[-]+/, '')
      .trim()
      .slice(0, 96);
  }

  function extractNewConversationId(stdoutText) {
    const raw = String(stdoutText || '').trim();
    if (!raw) return '';
    try {
      const parsed = JSON.parse(raw);
      const id = parsed?.conversationId || parsed?.id || '';
      if (isValidConversationId(id)) return id;
    } catch {}
    const m = /([A-Za-z0-9._-]{6,128})/.exec(raw);
    return m && isValidConversationId(m[1]) ? m[1] : '';
  }

  async function runAgentApiCommand(args = [], { timeoutMs = 15_000 } = {}) {
    const resolved = resolveAgentApiCommand({
      env,
      appDataDirs: resolveAppDataDirs(),
      fsExists,
      fsReadFile,
      platform,
    });
    if (!resolved) {
      return { ok: false, reason: 'agentapi binary unavailable' };
    }
    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let settled = false;
      let timer = null;
      let child = null;
      const done = (result) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(result);
      };
      try {
        child = spawnFn(resolved.exe, [...resolved.prefixArgs, ...args], {
          shell: false,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (err) {
        done({ ok: false, reason: err?.message || String(err) });
        return;
      }
      timer = setTimeout(() => {
        try { if (!child.killed) child.kill(); } catch {}
        done({ ok: false, reason: 'agentapi command timed out' });
      }, Math.max(500, timeoutMs));
      timer.unref?.();

      child.stdout?.on('data', (chunk) => {
        if (stdout.length < 65536) stdout += chunk.toString('utf8');
      });
      child.stderr?.on('data', (chunk) => {
        if (stderr.length < 16384) stderr += chunk.toString('utf8');
      });
      child.once('error', (err) => done({ ok: false, reason: err?.message || String(err) }));
      child.once('close', (code) => {
        done({
          ok: code === 0,
          code,
          stdout: stdout.trim(),
          reason: code === 0 ? '' : (stderr.trim() || `agentapi exit ${code}`),
        });
      });
    });
  }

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

  function getConversationMessages(conversationId, { limit = 60, afterStep = -1 } = {}) {
    if (!isValidConversationId(conversationId)) {
      return { ok: false, status: 400, error: 'Invalid conversation ID' };
    }
    const transcriptPath = findConversationTranscript(conversationId);
    if (!transcriptPath) {
      return { ok: false, status: 404, error: 'Conversation transcript not found' };
    }
    try {
      const tail = readTranscriptTail(transcriptPath, { limit });
      const filterAfter = Number.isFinite(afterStep) && afterStep >= 0 ? Math.trunc(afterStep) : -1;
      const entries = filterAfter >= 0
        ? tail.entries.filter((e) => Number(e?.stepIndex ?? -1) > filterAfter)
        : tail.entries;
      const lastStepIndex = tail.entries.reduce((m, e) => Math.max(m, Number(e?.stepIndex ?? -1)), -1);
      return {
        ok: true,
        status: 200,
        conversationId,
        truncated: tail.truncated,
        totalBytes: tail.totalBytes,
        lastStepIndex,
        totalEntries: tail.entries.length,
        messages: entries,
      };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: redactSensitiveText(err?.message || 'Failed to read conversation transcript', env),
      };
    }
  }

  function handleTranscriptStream(req, res, convId, afterStep = -1) {
    while (streamClients.size >= MAX_STREAM_CLIENTS) {
      const oldest = streamClients.values().next().value;
      if (!oldest) break;
      oldest.close();
    }

    res.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    let closed = false;
    let lastSentStep = Number.isFinite(afterStep) && afterStep >= 0 ? Math.trunc(afterStep) : -1;
    let lastSize = -1;
    let lastMtimeMs = -1;
    let watcher = null;

    const sendFrame = (eventName, payload) => {
      if (closed || res.destroyed || res.writableEnded) return false;
      try {
        res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
        return true;
      } catch {
        clientObj.close();
        return false;
      }
    };

    const pollUpdates = (initial = false) => {
      if (closed) return;
      const tp = findConversationTranscript(convId);
      if (!tp) {
        if (initial) {
          sendFrame('snapshot', {
            ok: true,
            conversationId: convId,
            entries: [],
            lastStepIndex: lastSentStep,
            ts: nowFn(),
          });
        }
        return;
      }
      try {
        const st = fs.statSync(tp);
        if (!initial && st.size === lastSize && Math.trunc(st.mtimeMs) === lastMtimeMs) {
          return;
        }
        lastSize = st.size;
        lastMtimeMs = Math.trunc(st.mtimeMs);
        const snap = readTranscriptTail(tp, { limit: initial ? 120 : 200 });
        const fresh = snap.entries.filter((e) => Number(e?.stepIndex ?? -1) > lastSentStep);
        if (initial) {
          for (const e of fresh) {
            lastSentStep = Math.max(lastSentStep, Number(e?.stepIndex ?? -1));
          }
          sendFrame('snapshot', {
            ok: true,
            conversationId: convId,
            entries: fresh,
            lastStepIndex: lastSentStep,
            ts: nowFn(),
          });
          return;
        }
        for (const e of fresh) {
          lastSentStep = Math.max(lastSentStep, Number(e?.stepIndex ?? -1));
          sendFrame('entry', {
            conversationId: convId,
            entry: e,
            lastStepIndex: lastSentStep,
            ts: nowFn(),
          });
        }
      } catch {}
    };

    const tpInitial = findConversationTranscript(convId);
    if (tpInitial) {
      try {
        watcher = fs.watch(path.dirname(tpInitial), () => pollUpdates(false));
        watcher.unref?.();
      } catch {
        watcher = null;
      }
    }

    const pollTimer = setInterval(() => pollUpdates(false), 800);
    pollTimer.unref?.();
    const hbTimer = setInterval(() => {
      if (!closed && !res.destroyed && !res.writableEnded) {
        try { res.write(': ping\n\n'); } catch { clientObj.close(); }
      }
    }, Math.max(1000, Number(streamHeartbeatMs) || 20_000));
    hbTimer.unref?.();

    const clientObj = {
      close() {
        if (closed) return;
        closed = true;
        streamClients.delete(clientObj);
        clearInterval(pollTimer);
        clearInterval(hbTimer);
        try { watcher?.close?.(); } catch {}
        watcher = null;
        try { if (!res.destroyed && !res.writableEnded) res.end(); } catch {}
      },
    };
    streamClients.add(clientObj);

    req.on('close', () => clientObj.close());
    res.on('close', () => clientObj.close());
    res.on('error', () => clientObj.close());

    pollUpdates(true);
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
    if (req.method === 'GET' && pathname === '/api/mobile/desktop/sessions') {
      const rawLim = Number(urlObj.searchParams.get('limit') || 50);
      const sessions = listConversations({ limit: rawLim });
      sendJson(res, 200, { ok: true, sessions });
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/mobile/desktop/sessions/new') {
      const body = await readJsonBodyDefault(req, MAX_DESKTOP_BODY_BYTES);
      const text = typeof body?.text === 'string' ? body.text : '';
      if (!text.trim()) {
        sendJson(res, 400, { ok: false, error: 'Prompt text must not be empty' });
        return true;
      }
      if (Buffer.byteLength(text, 'utf8') > MAX_MESSAGE_BYTES) {
        sendJson(res, 400, { ok: false, error: `Prompt text exceeds ${MAX_MESSAGE_BYTES} bytes` });
        return true;
      }
      const cleanTitle = sanitizeTitleForFlag(body?.title);
      let model = '';
      if (body?.model !== undefined && body?.model !== null && String(body.model).trim() !== '') {
        model = String(body.model).trim();
        if (!MODEL_ID_RE.test(model)) {
          sendJson(res, 400, { ok: false, error: 'Invalid model identifier' });
          return true;
        }
      }
      const rawProjectId = body?.projectId !== undefined && body?.projectId !== null ? String(body.projectId).trim() : '';
      if (rawProjectId && !isValidProjectId(rawProjectId)) {
        sendJson(res, 400, { ok: false, error: 'Invalid projectId' });
        return true;
      }

      if (typeof onSpawnSession === 'function') {
        const hookRes = await onSpawnSession({ text, title: cleanTitle, model, projectId: rawProjectId });
        if (hookRes?.ok) {
          const cid = hookRes.conversationId || `host-${nowFn().toString(36)}`;
          try { onBroadcast?.('session_created', { conversationId: cid, title: cleanTitle || '' }); } catch {}
          sendJson(res, 200, { ok: true, conversationId: cid, prompt: text, delivery: hookRes.delivery || 'host' });
          return true;
        }
      }

      const flags = [];
      if (cleanTitle) flags.push(`--title=${cleanTitle}`);
      if (model) flags.push(`--model=${model}`);
      const resRun = await runAgentApiCommand(['new-conversation', ...flags, '--', text]);
      if (!resRun.ok) {
        sendJson(res, 503, {
          ok: false,
          error: 'desktop_live_create_failed',
          reason: redactSensitiveText(resRun.reason || 'agentapi_failed', env),
        });
        return true;
      }
      const conversationId = extractNewConversationId(resRun.stdout) || `conv-${nowFn().toString(36)}`;
      try { onBroadcast?.('session_created', { conversationId, title: cleanTitle || '' }); } catch {}
      sendJson(res, 200, { ok: true, conversationId, prompt: text, delivery: 'agentapi' });
      return true;
    }

    const sessionMatch = SESSION_ACTION_RE.exec(pathname);
    if (sessionMatch) {
      let convId = '';
      try { convId = decodeURIComponent(sessionMatch[1] || '').trim(); } catch {}
      if (!isValidConversationId(convId)) {
        sendJson(res, 400, { ok: false, error: 'Invalid conversation id' });
        return true;
      }
      const action = sessionMatch[2];
      if (req.method === 'GET' && action === 'transcript') {
        const rawAfter = urlObj.searchParams.get('afterStep');
        const afterStep = rawAfter !== null && rawAfter.trim() !== '' ? Number(rawAfter) : -1;
        const rawLim = Number(urlObj.searchParams.get('limit') || 120);
        const out = getConversationMessages(convId, { limit: rawLim, afterStep });
        if (!out.ok) {
          sendJson(res, out.status || 400, { ok: false, error: out.error });
          return true;
        }
        sendJson(res, 200, {
          ok: true,
          conversationId: out.conversationId,
          entries: out.messages,
          lastStepIndex: out.lastStepIndex,
          totalEntries: out.totalEntries,
          truncated: out.truncated,
        });
        return true;
      }
      if (req.method === 'GET' && action === 'stream') {
        const rawAfter = urlObj.searchParams.get('afterStep');
        const afterStep = rawAfter !== null && rawAfter.trim() !== '' ? Number(rawAfter) : -1;
        handleTranscriptStream(req, res, convId, afterStep);
        return true;
      }
      if (req.method === 'POST' && action === 'message') {
        const body = await readJsonBodyDefault(req, MAX_DESKTOP_BODY_BYTES);
        const text = typeof body?.text === 'string' ? body.text : '';
        if (!text.trim()) {
          sendJson(res, 400, { ok: false, error: 'Message text must not be empty' });
          return true;
        }
        if (Buffer.byteLength(text, 'utf8') > MAX_MESSAGE_BYTES) {
          sendJson(res, 400, { ok: false, error: `Message text exceeds ${MAX_MESSAGE_BYTES} bytes` });
          return true;
        }
        let model = '';
        if (body?.model !== undefined && body?.model !== null && String(body.model).trim() !== '') {
          model = String(body.model).trim();
          if (!MODEL_ID_RE.test(model)) {
            sendJson(res, 400, { ok: false, error: 'Invalid model identifier' });
            return true;
          }
        }
        if (typeof onSendMessage === 'function') {
          const hookRes = await onSendMessage({ conversationId: convId, text, model });
          if (hookRes?.ok) {
            try { onBroadcast?.('message_sent', { conversationId: convId }); } catch {}
            sendJson(res, 200, { ok: true, conversationId: convId, delivery: hookRes.delivery || 'host' });
            return true;
          }
        }
        const args = ['send-message', '--as-user'];
        if (model) args.push(`--model=${model}`);
        args.push('--', convId, text);
        const resRun = await runAgentApiCommand(args);
        if (!resRun.ok) {
          sendJson(res, 503, {
            ok: false,
            error: 'desktop_live_send_failed',
            reason: redactSensitiveText(resRun.reason || 'agentapi_failed', env),
          });
          return true;
        }
        try { onBroadcast?.('message_sent', { conversationId: convId }); } catch {}
        sendJson(res, 200, { ok: true, conversationId: convId, delivery: 'agentapi' });
        return true;
      }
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
    close() {
      for (const client of Array.from(streamClients)) {
        try { client.close(); } catch {}
      }
      streamClients.clear();
    },
  };
}

module.exports = {
  CONVERSATION_ID_RE,
  PROJECT_ID_RE,
  MODEL_ID_RE,
  TOOL_SUMMARY_MAX_CHARS,
  DEFAULT_TRANSCRIPT_TAIL_BYTES,
  MAX_DESKTOP_BODY_BYTES,
  MAX_MESSAGE_BYTES,
  MAX_STREAM_CLIENTS,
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
