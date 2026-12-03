const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const DAEMON_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'daemon');
let cachedEndpoint = null;

function parseResetTime(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const ms = Date.parse(raw);
    return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null;
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    return raw < 1e11 ? Math.round(raw * 1000) : Math.round(raw);
  }
  if (typeof raw?.toDate === 'function') {
    const ms = raw.toDate()?.getTime?.();
    return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null;
  }
  if (typeof raw === 'object' && raw.seconds !== undefined) {
    const sec = Number(raw.seconds);
    const nanos = Number(raw.nanos || 0);
    if (!Number.isFinite(sec) || sec <= 0) return null;
    return Math.round(sec * 1000 + (Number.isFinite(nanos) ? nanos / 1e6 : 0));
  }
  return null;
}

function formatResetCountdown(resetAt, nowMs = Date.now()) {
  if (typeof resetAt !== 'number' || !Number.isFinite(resetAt) || resetAt <= 0) return '';
  const diff = resetAt - nowMs;
  if (diff <= 0) return '即将重置';
  if (diff < 60000) return '<1分钟后重置';
  const mins = Math.floor(diff / 60000);
  if (mins >= 1440) {
    const days = Math.floor(mins / 1440);
    const hours = Math.floor((mins % 1440) / 60);
    return hours > 0 ? `${days}天${hours}小时后重置` : `${days}天后重置`;
  }
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    return remMins > 0 ? `${hours}小时${remMins}分后重置` : `${hours}小时后重置`;
  }
  return `${mins}分钟后重置`;
}

function isPidAlive(pid) {
  const n = Number(pid || 0);
  if (!Number.isInteger(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

function isLoopbackHost(host) {
  return host === '127.0.0.1' || host === 'localhost' || host === '::1';
}

function listCandidateEndpoints(daemonDir = DAEMON_DIR) {
  const candidates = [];
  if (cachedEndpoint && (!cachedEndpoint.pid || isPidAlive(cachedEndpoint.pid))) {
    candidates.push(cachedEndpoint);
  } else {
    cachedEndpoint = null;
  }

  const envAddr = String(process.env.ANTIGRAVITY_LS_ADDRESS || '').trim();
  const envToken = String(process.env.ANTIGRAVITY_CSRF_TOKEN || '').trim();
  if (envAddr && envToken) {
    const clean = envAddr.replace(/^https?:\/\//i, '');
    const [host, portStr] = clean.split(':');
    const port = Number(portStr || 0);
    if (isLoopbackHost(host) && Number.isInteger(port) && port > 0 && port <= 65535) {
      candidates.push({ host, port, csrfToken: envToken, pid: 0 });
    }
  }

  try {
    if (fs.existsSync(daemonDir)) {
      const files = fs
        .readdirSync(daemonDir)
        .filter((f) => /^hub_\d+\.json$/i.test(f))
        .map((f) => {
          const full = path.join(daemonDir, f);
          let mtimeMs = 0;
          try { mtimeMs = fs.statSync(full).mtimeMs || 0; } catch {}
          return { full, mtimeMs };
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs);

      for (const item of files) {
        try {
          const data = JSON.parse(fs.readFileSync(item.full, 'utf8'));
          const port = Number(data?.httpPort || 0);
          const csrfToken = String(data?.csrfToken || '').trim();
          const pid = Number(data?.pid || 0);
          if (!Number.isInteger(port) || port < 1 || port > 65535 || !csrfToken || (pid && !isPidAlive(pid))) continue;
          if (!candidates.some((c) => c.port === port && c.csrfToken === csrfToken)) {
            candidates.push({ host: '127.0.0.1', port, csrfToken, pid });
          }
        } catch { /* ignore malformed hub json */ }
      }
    }
  } catch { /* ignore */ }

  return candidates;
}

function postLsRpc(endpoint, methodName, body = {}, timeoutMs = 2000) {
  const payload = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: endpoint.host || '127.0.0.1',
        port: endpoint.port,
        path: `/exa.language_server_pb.LanguageServerService/${methodName}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          'x-codeium-csrf-token': endpoint.csrfToken,
        },
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
          if (raw.length > 2 * 1024 * 1024) req.destroy(new Error('Response too large'));
        });
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}`));
            return;
          }
          try { resolve(JSON.parse(raw)); } catch (err) { reject(err); }
        });
      }
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error('LS RPC timeout')));
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function extractGeminiFromLsResponse(rpcJson) {
  const resp = rpcJson?.response || rpcJson;
  const groups = Array.isArray(resp?.groups) ? resp.groups : [];
  const group = groups.find((g) => g?.displayName === 'Gemini Models')
    || groups.find((g) => /gemini/i.test(String(g?.displayName || '')));
  if (!group) return null;

  const result = {
    cacheAvailable: true,
    fiveHour: null,
    weekly: null,
    fiveHourResetAt: null,
    weeklyResetAt: null,
    fetchedAt: Date.now(),
    source: 'ls',
  };

  for (const b of group.buckets || []) {
    if (!b || typeof b !== 'object' || b.disabled) continue;
    const bid = String(b.bucketId || '');
    const win = String(b.window || '').toLowerCase();
    const is5h = bid === 'gemini-5h' || win === '5h' || /5h/i.test(bid);
    const isWk = !is5h && (bid === 'gemini-weekly' || win === 'weekly' || /weekly/i.test(bid));
    if (!is5h && !isWk) continue;

    const fracRaw = b.remaining?.case === 'remainingFraction'
      ? b.remaining.value
      : (typeof b.remainingFraction === 'number' ? b.remainingFraction : Number(b.remainingFraction));
    if (typeof fracRaw === 'number' && Number.isFinite(fracRaw) && fracRaw >= 0 && fracRaw <= 1) {
      result[is5h ? 'fiveHour' : 'weekly'] = fracRaw * 100;
    }
    const resetAt = parseResetTime(b.resetTime ?? b.resetAt);
    if (resetAt !== null) {
      result[is5h ? 'fiveHourResetAt' : 'weeklyResetAt'] = resetAt;
    }
  }
  return result;
}

async function readLsGeminiQuota(options = {}) {
  const daemonDir = options.daemonDir || DAEMON_DIR;
  const rpc = options.postRpc || postLsRpc;
  for (const ep of listCandidateEndpoints(daemonDir)) {
    try {
      const json = await rpc(ep, 'RetrieveUserQuotaSummary', {});
      const parsed = extractGeminiFromLsResponse(json);
      if (parsed) {
        cachedEndpoint = ep;
        return parsed;
      }
    } catch {
      if (cachedEndpoint && cachedEndpoint.port === ep.port) {
        cachedEndpoint = null;
      }
    }
  }
  return null;
}

module.exports = {
  readLsGeminiQuota,
  extractGeminiFromLsResponse,
  parseResetTime,
  formatResetCountdown,
};
