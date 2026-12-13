'use strict';

/**
 * @file Hardened Custom HTTP Quota API & Manual Quota service.
 * Enforces HTTPS-only external URLs, strict IPv4/IPv6 SSRF blocking (including DNS lookups & mapped IPs),
 * clears stored API keys whenever apiUrl changes to defeat __KEEP__ exfiltration, and stores secrets
 * separately via Electron safeStorage (or isolated 0o600 file fallback).
 */

const dns = require('node:dns');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { readJson, writeJson, finite } = require('./storage.cjs');

const CACHE_TTL_MS = 15000;
const REQUEST_TIMEOUT_MS = 5000;

function ipv4ToInt(ip) {
  const parts = String(ip || '').split('.');
  if (parts.length !== 4) return null;
  let val = 0;
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    val = ((val << 8) | n) >>> 0;
  }
  return val;
}

function isPrivateOrReservedIpv4(ip) {
  const n = ipv4ToInt(ip);
  if (n === null) return true;
  const b0 = (n >>> 24) & 0xff;
  const b1 = (n >>> 16) & 0xff;
  const b2 = (n >>> 8) & 0xff;
  if (b0 === 0) return true; // 0.0.0.0/8 current network
  if (b0 === 10) return true; // 10.0.0.0/8 RFC1918
  if (b0 === 100 && b1 >= 64 && b1 <= 127) return true; // 100.64.0.0/10 CGNAT
  if (b0 === 127) return true; // 127.0.0.0/8 loopback
  if (b0 === 169 && b1 === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (b0 === 172 && b1 >= 16 && b1 <= 31) return true; // 172.16.0.0/12 RFC1918
  if (b0 === 192 && b1 === 0 && (b2 === 0 || b2 === 2)) return true; // 192.0.0.0/24, TEST-NET-1
  if (b0 === 192 && b1 === 168) return true; // 192.168.0.0/16 RFC1918
  if (b0 === 198 && (b1 === 18 || b1 === 19)) return true; // benchmark
  if (b0 === 198 && b1 === 51 && b2 === 100) return true; // TEST-NET-2
  if (b0 === 203 && b1 === 0 && b2 === 113) return true; // TEST-NET-3
  if (b0 >= 224) return true; // multicast & reserved 240.0.0.0/4
  return false;
}

function extractMappedIpv4(ip6) {
  const s = String(ip6 || '').toLowerCase();
  const dotted = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (dotted) return dotted[1];
  const hexPair = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(s);
  if (hexPair) {
    const hi = parseInt(hexPair[1], 16);
    const lo = parseInt(hexPair[2], 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }
  return null;
}

function isPrivateOrReservedIp(rawIp) {
  const clean = String(rawIp || '').trim().replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  if (!clean) return true;
  const kind = net.isIP(clean);
  if (kind === 4) return isPrivateOrReservedIpv4(clean);
  if (kind !== 6) return true;

  const mappedV4 = extractMappedIpv4(clean);
  if (mappedV4) return isPrivateOrReservedIpv4(mappedV4);

  if (clean === '::' || clean === '::1') return true;
  if (/^(?:0+:){7}0+[01]?$/.test(clean)) return true;
  const firstHextet = clean.split(':')[0] || '';
  const firstNum = /^[0-9a-f]{1,4}$/.test(firstHextet) ? parseInt(firstHextet, 16) : -1;
  if (firstNum >= 0xfc00 && firstNum <= 0xfdff) return true; // ULA fc00::/7
  if (firstNum >= 0xfe80 && firstNum <= 0xfebf) return true; // Link-local fe80::/10
  if (firstNum >= 0xfec0 && firstNum <= 0xfeff) return true; // Site-local
  if (firstNum >= 0xff00 && firstNum <= 0xffff) return true; // Multicast
  if (clean.startsWith('2001:db8:')) return true; // Documentation
  return false;
}

async function assertSafeQuotaUrl(rawUrl, lookupFn = dns.promises.lookup) {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  let u;
  try {
    u = new URL(str);
  } catch {
    throw new Error('无效的配额接口 URL');
  }
  if (u.protocol !== 'https:') {
    throw new Error('安全限制：自定义配额接口仅允许 HTTPS 协议');
  }
  if (u.username || u.password) {
    throw new Error('安全限制：URL 中禁止携带明文账号密码');
  }
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host) {
    throw new Error('无效的主机名');
  }
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa') ||
    host.endsWith('.localdomain')
  ) {
    throw new Error('安全限制：禁止请求本机或内网域名');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('安全限制：禁止请求私有网络、回环或云元数据 IP');
    }
    return u.toString();
  }

  let resolved;
  try {
    resolved = await lookupFn(host, { all: true });
  } catch {
    throw new Error(`DNS 解析失败: ${host}`);
  }
  const list = Array.isArray(resolved) ? resolved : [resolved];
  if (!list.length) {
    throw new Error(`DNS 无有效解析记录: ${host}`);
  }
  for (const item of list) {
    const ip = typeof item === 'string' ? item : item?.address;
    if (!ip || isPrivateOrReservedIp(ip)) {
      throw new Error('安全限制：目标域名解析到内网或保留地址 (SSRF 拦截)');
    }
  }
  return u.toString();
}

function parseGenericQuotaJson(json, fallbackUnit = 'tokens') {
  const root = json?.data && typeof json.data === 'object' && !Array.isArray(json.data) ? json.data : json;
  if (!root || typeof root !== 'object') return null;

  const pickNum = (...keys) => {
    for (const k of keys) {
      const v = root[k];
      if (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v))) return Number(v);
    }
    return null;
  };
  const pickStr = (...keys) => {
    for (const k of keys) {
      if (typeof root[k] === 'string' && root[k].trim()) return root[k].trim();
    }
    return '';
  };

  let remaining = pickNum(
    'remaining', 'remaining_tokens', 'remain_quota', 'remaining_quota',
    'credits_remaining', 'total_available', 'balance', 'quota',
  );
  let total = pickNum(
    'total', 'total_tokens', 'total_quota', 'quota_limit',
    'limit', 'credits_total', 'total_granted', 'hard_limit_usd',
  );
  let used = pickNum('used', 'used_tokens', 'used_quota', 'total_used', 'credits_used');
  let percent = pickNum('remaining_percent', 'remain_percent', 'percent_remaining', 'percentage', 'percent');

  // NewAPI / OneAPI convention when both quota and used_quota exist
  if (root.quota !== undefined && root.used_quota !== undefined && total === null) {
    const q = Number(root.quota);
    const u = Number(root.used_quota);
    if (Number.isFinite(q) && Number.isFinite(u) && q >= 0 && u >= 0) {
      remaining = q;
      used = u;
      total = q + u;
    }
  }

  if (remaining === null && total !== null && used !== null) {
    remaining = Math.max(0, total - used);
  }
  if (total === null && remaining !== null && used !== null && remaining + used > 0) {
    total = remaining + used;
  }
  if (percent === null && remaining !== null && total !== null && total > 0) {
    percent = Math.max(0, Math.min(100, Math.round((remaining / total) * 100)));
  } else if (percent !== null && percent <= 1 && percent >= 0 && !String(root.percent || '').includes('%')) {
    percent = Math.round(percent * 100);
  } else if (percent !== null) {
    percent = Math.max(0, Math.min(100, Math.round(percent)));
  }

  const currency = pickStr('currency', 'unit') || fallbackUnit;
  const resetText = pickStr('reset_text', 'resetText', 'reset_at', 'resetAt', 'next_reset', 'expires_at');
  const planName = pickStr('plan', 'plan_name', 'planName', 'tier', 'group', 'name');
  if (remaining === null && percent === null) return null;

  return { remaining, total, used, percent, currency, resetText, planName };
}

function maskKey(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.length <= 8) return `${s.slice(0, 2)}****`;
  return `${s.slice(0, 4)}...${s.slice(-4)}`;
}

function createCustomQuotaService(options = {}) {
  const dataDir = options.dataDir ? path.resolve(options.dataDir) : path.resolve(process.cwd(), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const configPath = path.join(dataDir, 'hakimi-quota-config.json');
  const secretPath = path.join(dataDir, 'hakimi-quota-secret.json');
  const safeStorage = options.safeStorage || null;
  const fetchFn = options.fetchFn || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  const lookupFn = options.lookupFn || dns.promises.lookup;

  function loadSecretKey() {
    const rec = readJson(secretPath, null);
    if (!rec || typeof rec !== 'object') return '';
    try {
      if (rec.encrypted && rec.ciphertext && safeStorage && typeof safeStorage.decryptString === 'function') {
        if (!safeStorage.isEncryptionAvailable || safeStorage.isEncryptionAvailable()) {
          return safeStorage.decryptString(Buffer.from(rec.ciphertext, 'base64'));
        }
      }
      if (typeof rec.valueB64 === 'string' && rec.valueB64) {
        return Buffer.from(rec.valueB64, 'base64').toString('utf8');
      }
    } catch {}
    return '';
  }

  function saveSecretKey(rawKey) {
    const clean = String(rawKey || '').trim();
    if (!clean) {
      writeJson(secretPath, { encrypted: false, valueB64: '' }, { mode: 0o600 });
      return;
    }
    if (safeStorage && typeof safeStorage.encryptString === 'function' && (!safeStorage.isEncryptionAvailable || safeStorage.isEncryptionAvailable())) {
      const cipherBuf = safeStorage.encryptString(clean);
      writeJson(secretPath, { encrypted: true, ciphertext: cipherBuf.toString('base64') }, { mode: 0o600 });
      return;
    }
    writeJson(secretPath, { encrypted: false, valueB64: Buffer.from(clean, 'utf8').toString('base64') }, { mode: 0o600 });
  }

  const rawCfg = readJson(configPath, {});
  let config = {
    planName: String(rawCfg.planName || '').trim().slice(0, 64),
    apiUrl: String(rawCfg.apiUrl || '').trim().slice(0, 512),
    manualRemain: finite(rawCfg.manualRemain, 0, 0, 1e12),
    manualTotal: finite(rawCfg.manualTotal, 0, 0, 1e12),
    unit: String(rawCfg.unit || 'tokens').trim().slice(0, 24) || 'tokens',
  };
  let secretKey = loadSecretKey();
  let lastResult = null;
  let inflightRefresh = null;

  function persistConfig() {
    writeJson(configPath, config, { mode: 0o600 });
  }

  function buildManualSummary() {
    if (!(config.manualTotal > 0)) return null;
    const rem = Math.max(0, Math.min(config.manualTotal, config.manualRemain));
    const pct = Math.max(0, Math.min(100, Math.round((rem / config.manualTotal) * 100)));
    return {
      ok: true,
      source: 'manual',
      planName: config.planName || '手动配额',
      remainingPct: pct,
      remaining: rem,
      total: config.manualTotal,
      used: Math.max(0, config.manualTotal - rem),
      currency: config.unit,
      headline: `${config.planName || '手动配额'} · 剩余 ${pct}%`,
      subline: `${rem} / ${config.manualTotal} ${config.unit}`,
      updatedAt: Date.now(),
    };
  }

  async function saveConfig(patch = {}) {
    const p = patch && typeof patch === 'object' ? patch : {};
    const prevUrl = config.apiUrl;
    let nextUrl = prevUrl;
    if ('apiUrl' in p) {
      const candidate = String(p.apiUrl || '').trim().slice(0, 512);
      nextUrl = candidate ? await assertSafeQuotaUrl(candidate, lookupFn) : '';
    }

    const incomingKey = 'apiKey' in p ? String(p.apiKey ?? '').trim() : '__KEEP__';
    // Critical security rule: if apiUrl changes without an explicit new apiKey, clear stored key immediately!
    if (nextUrl !== prevUrl && (!incomingKey || incomingKey === '__KEEP__')) {
      secretKey = '';
      saveSecretKey('');
      lastResult = null;
    } else if (incomingKey !== '__KEEP__') {
      secretKey = incomingKey;
      saveSecretKey(secretKey);
    }

    config = {
      planName: 'planName' in p ? String(p.planName || '').trim().slice(0, 64) : config.planName,
      apiUrl: nextUrl,
      manualRemain: 'manualRemain' in p ? finite(p.manualRemain, 0, 0, 1e12) : config.manualRemain,
      manualTotal: 'manualTotal' in p ? finite(p.manualTotal, 0, 0, 1e12) : config.manualTotal,
      unit: 'unit' in p ? (String(p.unit || 'tokens').trim().slice(0, 24) || 'tokens') : config.unit,
    };
    persistConfig();
    if (!config.apiUrl) {
      lastResult = buildManualSummary();
    }
    return getPublicState();
  }

  async function clearConfig() {
    config = { planName: '', apiUrl: '', manualRemain: 0, manualTotal: 0, unit: 'tokens' };
    secretKey = '';
    lastResult = null;
    persistConfig();
    saveSecretKey('');
    return getPublicState();
  }

  async function refresh(force = false) {
    if (!config.apiUrl) {
      lastResult = buildManualSummary();
      return { ok: true, state: getPublicState(), quota: lastResult };
    }
    const now = Date.now();
    if (!force && lastResult && lastResult.ok && lastResult.updatedAt && now - lastResult.updatedAt < CACHE_TTL_MS) {
      return { ok: true, state: getPublicState(), quota: lastResult };
    }
    if (inflightRefresh) return inflightRefresh;

    inflightRefresh = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const verifiedUrl = await assertSafeQuotaUrl(config.apiUrl, lookupFn);
        if (!fetchFn) throw new Error('fetch 不可用');
        const headers = { Accept: 'application/json' };
        if (secretKey) {
          headers.Authorization = secretKey.startsWith('Bearer ') ? secretKey : `Bearer ${secretKey}`;
        }
        const res = await fetchFn(verifiedUrl, {
          headers,
          signal: controller.signal,
          redirect: 'error',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const parsed = parseGenericQuotaJson(json, config.unit);
        if (!parsed) throw new Error('无法识别配额响应字段');
        const pct = parsed.percent !== null ? parsed.percent : null;
        lastResult = {
          ok: true,
          source: 'custom-api',
          planName: config.planName || parsed.planName || 'Custom Quota',
          remainingPct: pct,
          remaining: parsed.remaining,
          total: parsed.total,
          used: parsed.used,
          currency: parsed.currency,
          resetText: parsed.resetText,
          headline: pct !== null ? `${config.planName || parsed.planName || 'Custom Quota'} · 剩余 ${pct}%` : (config.planName || 'Custom Quota'),
          subline: parsed.resetText || (parsed.remaining !== null && parsed.total !== null ? `${parsed.remaining} / ${parsed.total} ${parsed.currency}` : ''),
          updatedAt: Date.now(),
        };
        return { ok: true, state: getPublicState(), quota: lastResult };
      } catch (err) {
        const manualFallback = buildManualSummary();
        lastResult = {
          ...(manualFallback || {}),
          ok: false,
          source: manualFallback ? 'manual-fallback' : 'error',
          error: err ? err.message : '请求失败',
          updatedAt: Date.now(),
        };
        return { ok: false, error: lastResult.error, state: getPublicState(), quota: lastResult };
      } finally {
        clearTimeout(timer);
        inflightRefresh = null;
      }
    })();

    return inflightRefresh;
  }

  function getPublicState() {
    return {
      planName: config.planName,
      apiUrl: config.apiUrl,
      hasApiKey: Boolean(secretKey),
      maskedKey: maskKey(secretKey),
      manualRemain: config.manualRemain,
      manualTotal: config.manualTotal,
      unit: config.unit,
      lastResult: lastResult ? { ...lastResult } : buildManualSummary(),
    };
  }

  return {
    configPath,
    secretPath,
    saveConfig,
    clearConfig,
    refresh,
    getPublicState,
    getQuotaSummary: () => (lastResult && lastResult.ok ? lastResult : buildManualSummary()),
  };
}

module.exports = {
  isPrivateOrReservedIp,
  assertSafeQuotaUrl,
  parseGenericQuotaJson,
  createCustomQuotaService,
};
