/**
 * Safe assistant network & local file I/O:
 * - `fetchIcsSafe(url)`: http/https/webcal/webcals with pre-connect DNS resolution & pinned IP connect,
 *   blocking ALL private, loopback, link-local, CGNAT, ULA, multicast, and IPv4-mapped IPv6 targets across
 *   all redirects (max 5 redirects, 15s timeout, 20 MiB streaming byte cap).
 * - `pickIcsFile` & `readAllowlistedIcs`: maintains persisted user-picked `.ics` allowlist with symlink
 *   rejection, `.ics` suffix validation, and 20 MiB size cap.
 */

const dns = require('node:dns').promises;
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const path = require('node:path');
const { readJson, writeJson } = require('../../shared/storage.cjs');

const MAX_ICS_BYTES = 20 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;

function ipv4Bytes(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    nums.push(n);
  }
  return nums;
}

function isForbiddenIpv4Bytes(b) {
  if (!b || b.length !== 4) return true;
  const [a, x, c] = b;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && x >= 64 && x <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && x === 254) return true; // 169.254.0.0/16 link-local / IMDS
  if (a === 172 && x >= 16 && x <= 31) return true; // 172.16.0.0/12
  if (a === 192 && x === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && x === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET
  if (a === 192 && x === 168) return true; // 192.168.0.0/16
  if (a === 198 && (x === 18 || x === 19)) return true; // 198.18.0.0/15 benchmark
  if (a === 198 && x === 51 && c === 100) return true; // 198.51.100.0/24
  if (a === 203 && x === 0 && c === 113) return true; // 203.0.113.0/24
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function expandIpv6(ip) {
  let s = String(ip || '').trim().toLowerCase();
  const zoneIdx = s.indexOf('%');
  if (zoneIdx >= 0) s = s.slice(0, zoneIdx);
  // Extract trailing IPv4 in mapped addresses e.g. ::ffff:127.0.0.1
  const lastColon = s.lastIndexOf(':');
  if (lastColon >= 0 && s.slice(lastColon + 1).includes('.')) {
    const v4 = ipv4Bytes(s.slice(lastColon + 1));
    if (!v4) return null;
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    s = `${s.slice(0, lastColon + 1)}${hi}:${lo}`;
  }
  const dbl = s.split('::');
  if (dbl.length > 2) return null;
  const left = dbl[0] ? dbl[0].split(':').filter(Boolean) : [];
  const right = dbl.length === 2 && dbl[1] ? dbl[1].split(':').filter(Boolean) : [];
  const missing = 8 - left.length - right.length;
  if (dbl.length === 1 && left.length !== 8) return null;
  if (missing < 0) return null;
  const groups = [...left, ...Array(missing).fill('0'), ...right];
  if (groups.length !== 8) return null;
  return groups.map((g) => parseInt(g, 16));
}

function isForbiddenIp(rawIp) {
  const ip = String(rawIp || '').trim().replace(/^\[|\]$/g, '');
  const kind = net.isIP(ip);
  if (kind === 4) {
    return isForbiddenIpv4Bytes(ipv4Bytes(ip));
  }
  if (kind === 6) {
    const g = expandIpv6(ip);
    if (!g) return true;
    const isAllZero = g.slice(0, 7).every((x) => x === 0);
    if (isAllZero && (g[7] === 0 || g[7] === 1)) return true; // :: and ::1
    if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    // IPv4-mapped ::ffff:w.x.y.z (0:0:0:0:0:ffff:hi:lo) or IPv4-compatible (0:0:0:0:0:0:hi:lo)
    if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
      const b = [(g[6] >>> 8) & 255, g[6] & 255, (g[7] >>> 8) & 255, g[7] & 255];
      if (isForbiddenIpv4Bytes(b)) return true;
    }
    return false;
  }
  return true;
}

async function resolvePublicAddress(hostname, lookupFn = (h) => dns.lookup(h, { all: true, verbatim: true })) {
  const cleanHost = String(hostname || '').trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!cleanHost || cleanHost === 'localhost' || cleanHost.endsWith('.local') || cleanHost.endsWith('.internal')) {
    throw new Error(`Blocked local hostname: ${hostname}`);
  }
  if (net.isIP(cleanHost)) {
    if (isForbiddenIp(cleanHost)) throw new Error(`Blocked non-public IP address: ${cleanHost}`);
    return { address: cleanHost, family: net.isIP(cleanHost) };
  }
  const addrs = await lookupFn(cleanHost);
  if (!Array.isArray(addrs) || addrs.length === 0) {
    throw new Error(`DNS lookup returned no addresses for ${cleanHost}`);
  }
  for (const rec of addrs) {
    if (isForbiddenIp(rec.address)) {
      throw new Error(`Blocked DNS target IP (${rec.address}) for ${cleanHost}`);
    }
  }
  return addrs[0];
}

function normalizeSubscriptionUrl(rawUrl) {
  const normalized = String(rawUrl || '').trim().replace(/^webcals?:\/\//i, 'https://');
  const parsed = new URL(normalized);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  return parsed;
}

async function fetchIcsSafe(rawUrl, options = {}) {
  const lookupFn = options.lookup || undefined;
  let currentUrl = normalizeSubscriptionUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const resolved = await resolvePublicAddress(currentUrl.hostname, lookupFn);
    const mod = currentUrl.protocol === 'https:' ? https : http;
    const port = currentUrl.port ? Number(currentUrl.port) : currentUrl.protocol === 'https:' ? 443 : 80;

    const result = await new Promise((resolve, reject) => {
      const req = mod.request(
        {
          host: resolved.address,
          family: resolved.family,
          port,
          method: 'GET',
          path: `${currentUrl.pathname}${currentUrl.search}`,
          servername: currentUrl.hostname,
          headers: {
            Host: currentUrl.host,
            'User-Agent': 'Antigravity-Physics-Pet/0.7.8',
            Accept: 'text/calendar, text/plain, */*',
          },
          timeout: FETCH_TIMEOUT_MS,
        },
        (res) => {
          const code = res.statusCode || 0;
          if (code >= 300 && code < 400 && res.headers.location) {
            res.resume();
            resolve({ redirect: res.headers.location });
            return;
          }
          if (code < 200 || code >= 300) {
            res.resume();
            reject(new Error(`HTTP ${code}`));
            return;
          }
          const chunks = [];
          let total = 0;
          res.on('data', (chunk) => {
            total += chunk.length;
            if (total > MAX_ICS_BYTES) {
              res.destroy(new Error(`Calendar response exceeds ${MAX_ICS_BYTES} bytes`));
              return;
            }
            chunks.push(chunk);
          });
          res.on('end', () => resolve({ text: Buffer.concat(chunks).toString('utf8') }));
          res.on('error', reject);
        },
      );
      req.on('timeout', () => req.destroy(new Error('Calendar fetch timed out')));
      req.on('error', reject);
      req.end();
    });

    if (result.redirect) {
      const next = new URL(result.redirect, currentUrl);
      if (next.protocol !== 'http:' && next.protocol !== 'https:') {
        throw new Error(`Blocked redirect protocol: ${next.protocol}`);
      }
      currentUrl = next;
      continue;
    }
    return result.text;
  }
  throw new Error('Too many redirects while fetching calendar');
}

function normalizeIcsPath(filePath) {
  return path.resolve(String(filePath || ''));
}

function loadAllowlist(allowlistPath) {
  const data = readJson(allowlistPath, { files: [] });
  return Array.isArray(data?.files) ? data.files.map((p) => normalizeIcsPath(p)) : [];
}

function allowIcsPath(filePath, allowlistPath) {
  const norm = normalizeIcsPath(filePath);
  if (!norm.toLowerCase().endsWith('.ics')) {
    throw new Error('Only .ics calendar files are permitted');
  }
  const st = fs.lstatSync(norm);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error('Refusing symlink or non-regular .ics file');
  }
  const existing = new Set(loadAllowlist(allowlistPath));
  existing.add(norm);
  writeJson(allowlistPath, { files: [...existing].slice(-64) });
  return norm;
}

function readAllowlistedIcs(filePath, allowlistPath) {
  const norm = normalizeIcsPath(filePath);
  if (!norm.toLowerCase().endsWith('.ics')) {
    throw new Error('Only .ics files may be read');
  }
  const allowed = loadAllowlist(allowlistPath);
  if (!allowed.includes(norm)) {
    throw new Error('File is not in user-picked .ics allowlist');
  }
  const st = fs.lstatSync(norm);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error('Refusing symlink or non-regular file');
  }
  if (st.size > MAX_ICS_BYTES) {
    throw new Error(`.ics file exceeds ${MAX_ICS_BYTES} bytes`);
  }
  return fs.readFileSync(norm, 'utf8');
}

async function pickIcsFile({ dialog, parentWin, allowlistPath }) {
  if (!dialog || typeof dialog.showOpenDialog !== 'function') return null;
  const res = await dialog.showOpenDialog(parentWin || undefined, {
    properties: ['openFile'],
    filters: [{ name: 'iCalendar', extensions: ['ics'] }],
  });
  if (res.canceled || !Array.isArray(res.filePaths) || !res.filePaths[0]) return null;
  return allowIcsPath(res.filePaths[0], allowlistPath);
}

module.exports = {
  MAX_ICS_BYTES,
  isForbiddenIp,
  resolvePublicAddress,
  normalizeSubscriptionUrl,
  fetchIcsSafe,
  allowIcsPath,
  readAllowlistedIcs,
  pickIcsFile,
};
