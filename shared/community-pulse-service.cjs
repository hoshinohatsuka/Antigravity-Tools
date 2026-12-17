/**
 * @file Native authenticated Gemini Pulse telemetry & forecast service (CommonJS).
 * Adapted from yuhaojie217/antigravity-community-kit (`telemetry.mjs` & `server.mjs`) under MIT License,
 * fused with `shared/telemetry-aggregator.cjs` to eliminate:
 * - Unbounded `perFileDayMemo` memory leaks and full-file rescan on hot JSONL files
 * - Streaming JSONL single-loop truncation bug
 * - Repeated `node:sqlite` reopen without `PRAGMA busy_timeout`
 * - Overlapping SSE client polling timers (replaced by shared single poller + `inFlight` mutex)
 * - Unfiltered settings persistence (`conv` key pollution)
 */

const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { readJson, writeJson } = require('./storage.cjs');

let DatabaseSyncCtor = null;
try {
  ({ DatabaseSync: DatabaseSyncCtor } = require('node:sqlite'));
} catch {}

const RESERVED_CONV_IDS = new Set(['auto', 'blank', '__blank__', 'none', 'null', 'undefined', 'invalid']);
const CONV_ID_RX = /^[a-z0-9][a-z0-9_-]{3,127}$/i;
const MAX_QUOTA_SAMPLES = 96;
const QUOTA_SAMPLE_MIN_GAP_MS = 5 * 60 * 1000;
const STATIC_META_TTL_MS = 60 * 60 * 1000;
const STATIC_META_RETRY_MS = 5 * 60 * 1000;
const QUOTA_POLL_TTL_MS = 10 * 1000;
const QUOTA_AUTO_FORCE_TTL_MS = 45 * 1000;
const QUOTA_ACTIVITY_FORCE_GAP_MS = 15 * 1000;
const MAX_TRANSCRIPT_MEMO = 40;

const DEFAULT_PULSE_SETTINGS = Object.freeze({
  capMode: 'compact',
  themeHint: 'auto',
  quotaSamples: {},
});

function isValidConversationId(raw) {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!s || s.length < 4 || s.length > 128) return false;
  if (RESERVED_CONV_IDS.has(s.toLowerCase())) return false;
  if (s.includes('..') || s.includes('/') || s.includes('\\')) return false;
  return CONV_ID_RX.test(s);
}

function normalizeConvParam(raw) {
  if (raw === null || raw === undefined) return { kind: 'auto', convId: 'auto' };
  const s = String(raw).trim();
  if (!s || s.toLowerCase() === 'auto') return { kind: 'auto', convId: 'auto' };
  const low = s.toLowerCase();
  if (low === 'blank' || low === '__blank__' || low === 'none') {
    return { kind: 'blank', convId: 'blank' };
  }
  if (isValidConversationId(s)) {
    return { kind: 'explicit', convId: s };
  }
  return { kind: 'invalid', convId: 'invalid' };
}

function sanitizePulseSettingsPatch(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const out = {};
  if (src.capMode === 'compact' || src.capMode === 'physical') {
    out.capMode = src.capMode;
  }
  if (typeof src.themeHint === 'string' && /^[a-z0-9-]{2,32}$/i.test(src.themeHint.trim())) {
    out.themeHint = src.themeHint.trim().toLowerCase();
  }
  return out;
}

function normalizeLoopbackBaseUrl(rawAddr) {
  const s = String(rawAddr || '').trim().replace(/\/+$/, '');
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      const h = u.hostname.toLowerCase();
      if (h === '127.0.0.1' || h === 'localhost' || h === '::1' || h === '[::1]') return s;
    } catch {}
    return '';
  }
  if (/^(127\.0\.0\.1|localhost|\[::1\]):\d{1,5}$/i.test(s)) {
    return `http://${s}`;
  }
  return '';
}

function postLoopbackJson(fullUrl, csrfToken, bodyObj, timeoutMs = 4500) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(fullUrl);
    } catch (e) {
      reject(e);
      return;
    }
    const isHttps = parsed.protocol === 'https:';
    const mod = isHttps ? https : http;
    const payload = Buffer.from(JSON.stringify(bodyObj || {}), 'utf8');
    const req = mod.request(
      {
        hostname: parsed.hostname.replace(/^\[|\]$/g, ''),
        port: Number(parsed.port || (isHttps ? 443 : 80)),
        path: parsed.pathname + parsed.search,
        method: 'POST',
        rejectUnauthorized: false,
        headers: {
          'Content-Type': 'application/json',
          'Connect-Protocol-Version': '1',
          'Content-Length': payload.length,
          ...(csrfToken
            ? {
                'x-codeium-csrf-token': csrfToken,
                'x-antigravity-csrf-token': csrfToken,
              }
            : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(text || '{}'));
            } catch (err) {
              reject(err);
            }
          } else {
            reject(new Error(`HTTP ${res.statusCode}`));
          }
        });
      }
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function parseIsoMs(iso) {
  if (!iso || typeof iso !== 'string') return 0;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

function quotaWindow(bucket) {
  const period = [bucket.window, bucket.windowType, bucket.displayName, bucket.bucketId, bucket.name]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (/weekly|\bweek\b|7[-_ ]?(?:d\b|days?)|604800s|每周|周限/.test(period)) return 'windowWeekly';
  if (/5\s*[-_]?\s*h(?:ours?)?\b|five[-_ ]?hours?|18000s|5\s*小时/.test(period)) return 'window5h';
  return null;
}

function normalizeQuotaBucket(bucket, now) {
  const remaining = bucket.remaining;
  const fraction =
    bucket.remainingFraction ??
    remaining?.remainingFraction ??
    (remaining?.case === 'remainingFraction' ? remaining.value : undefined);
  let value =
    typeof fraction === 'number'
      ? fraction
      : typeof bucket.remainingPercentage === 'number'
        ? bucket.remainingPercentage / 100
        : null;
  if (bucket.disabled || !Number.isFinite(value)) value = null;
  if (value !== null) value = Math.max(0, Math.min(1, value));
  const stamp = bucket.resetTime ?? bucket.refreshTime ?? bucket.expiresAt;
  const resetMs =
    typeof stamp === 'object' && stamp?.seconds != null ? 1000 * Number(stamp.seconds) : parseIsoMs(stamp);
  const remainingPct = value === null ? null : Math.round(100 * value);
  return {
    remainingFraction: value,
    remainingPct,
    usedPct: remainingPct === null ? null : 100 - remainingPct,
    resetTime: resetMs > 0 ? new Date(resetMs).toISOString() : null,
    resetInSec: resetMs > now ? Math.round((resetMs - now) / 1000) : null,
    disabled: Boolean(bucket.disabled),
  };
}

function quotaFamily(label) {
  if (/claude|gpt|anthropic|third[-_ ]?party|non[-_ ]?gemini|sonnet|opus/i.test(label)) return 'claude_gpt';
  if (/carbon/i.test(label)) return 'carbon';
  if (/argon/i.test(label)) return 'argon';
  if (/gemini|google|orchestrat/i.test(label)) return 'gemini';
  return '';
}

function readQuotaGroups(summary, now) {
  const groups = Array.isArray(summary?.groups) ? summary.groups : [];
  let source = groups;
  if (!groups.length && Array.isArray(summary?.buckets)) {
    const byGroup = new Map();
    for (const bucket of summary.buckets) {
      const id = bucket.groupId || bucket.groupName || quotaFamily(bucket.bucketId || bucket.name || '') || 'quota';
      if (!byGroup.has(id)) byGroup.set(id, { groupId: id, displayName: bucket.groupName || id, buckets: [] });
      byGroup.get(id).buckets.push(bucket);
    }
    source = [...byGroup.values()];
  }
  return source
    .map((group, i) => {
      const label = group.displayName || group.name || group.title || group.groupId || '模型额度';
      const family = quotaFamily(label) || quotaFamily(group.groupId || group.id || '');
      const key = String(group.groupId || group.id || family || label || i);
      const pool = {
        key,
        label,
        family,
        accent: family === 'claude_gpt' ? 'amber' : 'blue',
        models: [],
        window5h: null,
        windowWeekly: null,
      };
      for (const bucket of Array.isArray(group.buckets) ? group.buckets : [group]) {
        const win = quotaWindow(bucket);
        if (win) pool[win] = normalizeQuotaBucket(bucket, now);
      }
      return pool;
    })
    .filter((pool) => pool.window5h || pool.windowWeekly);
}

function resolveModelLimits(modelId, modelCaps = {}, capMode = 'compact') {
  const id = String(modelId || '').toLowerCase();
  let physicalCap = modelCaps[id] || 1048576;
  if (/gpt-oss-120b/i.test(id)) physicalCap = modelCaps[id] || 131072;
  else if (/claude|sonnet|opus/i.test(id)) physicalCap = modelCaps[id] || 1000000;
  else if (/gpt/i.test(id)) physicalCap = modelCaps[id] || 256000;
  const compactCap = Math.min(524288, physicalCap);
  const effectiveLimit = capMode === 'physical' ? physicalCap : compactCap;
  return { effectiveLimit, compactCap, physicalCap, capMode };
}

function humanizeModelName(modelId) {
  const s = String(modelId || '').trim();
  if (!s || s === 'unknown') return '上下文自动压缩';
  if (/flash-worker/i.test(s)) return 'Gemini Flash · 子任务';
  return s
    .replace(
      /^gemini-(\d(?:\.\d)?)-([a-z]+)-([a-z]+)$/i,
      (_, v, tier, eff) => `Gemini ${v} ${tier.charAt(0).toUpperCase() + tier.slice(1)} · ${eff.toUpperCase()}`
    )
    .replace(
      /^claude-([a-z]+)-(\d+)-(\d+)-([a-z]+)$/i,
      (_, t, a, b, eff) => `Claude ${t.charAt(0).toUpperCase() + t.slice(1)} ${a}.${b} · ${eff.toUpperCase()}`
    );
}

function activeQuotaPool(pools, model) {
  const family = quotaFamily(model || '');
  return (
    pools.find((pool) => family && pool.family === family) ||
    (['carbon', 'argon'].includes(family) ? pools.find((pool) => pool.family === 'gemini') : null) ||
    (pools.length === 1 ? pools[0] : null)
  );
}

function toLocalDateKey(dt) {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function createCommunityPulseService(options = {}) {
  const telemetryAggregator = options.telemetryAggregator || null;
  const contextMonitor = options.contextMonitor || null;
  const lsEnv = options.lsEnv || process.env;
  const home = options.homeDir || os.homedir();
  const agyDir = options.agyDir || path.join(home, '.gemini', 'antigravity');
  const brainDir = options.brainDir || path.join(agyDir, 'brain');
  const dbPath = options.dbPath || path.join(agyDir, 'conversation_summaries.db');
  const configDir = options.configDir || path.join(home, '.gemini', 'config');
  const settingsPath =
    options.settingsPath || path.join(home, '.antigravity-tools', 'community-pulse-settings.json');
  const getCapModeOverride = typeof options.getCapMode === 'function' ? options.getCapMode : null;
  const onCapModePersist = typeof options.onCapModeChange === 'function' ? options.onCapModeChange : null;

  let cachedDb = null;
  let cachedDbPath = '';
  const transcriptMemo = new Map();
  let pulseSettingsCache = { sig: '', data: null };
  let historyViewCache = { ts: 0, sig: '', value: null };
  const readStats = { fullReads: 0, incrementalReads: 0, cacheHits: 0, bytesRead: 0 };
  const MAX_SSE_CLIENTS = 8;
  let staticOverheadCache = { ts: 0, key: '', rulesTokens: 1200, skillsTokens: 2400, mcpTokens: 2800 };
  let staticMetaCache = { ts: 0, lastTryTs: 0, modelCaps: {}, account: '' };
  let quotaCache = { ts: 0, lastTryTs: 0, lastForceTryTs: 0, pools: [], modelCaps: {}, account: '', error: null };
  let pendingStaticMeta = null;
  let pendingQuota = null;
  let pendingForcedQuota = null;
  let lastSeenActivityKey = '';

  const sseClients = new Set();
  let pollTimer = null;
  let pollInFlight = false;

  function loadPulseSettings() {
    let raw = null;
    try {
      const st = fs.statSync(settingsPath);
      const sig = `${st.mtimeMs}:${st.size}`;
      if (pulseSettingsCache.sig === sig && pulseSettingsCache.data) {
        raw = pulseSettingsCache.data;
      } else {
        raw = readJson(settingsPath, {});
        pulseSettingsCache = { sig, data: raw };
      }
    } catch {
      raw = {};
    }
    const capMode = raw?.capMode === 'physical' ? 'physical' : 'compact';
    const overrideCap = getCapModeOverride ? getCapModeOverride() : null;
    const effectiveCap = overrideCap === 'physical' || overrideCap === 'compact' ? overrideCap : capMode;
    return {
      capMode: effectiveCap,
      themeHint: typeof raw?.themeHint === 'string' && raw.themeHint ? raw.themeHint : 'auto',
      quotaSamples: raw?.quotaSamples && typeof raw.quotaSamples === 'object' && !Array.isArray(raw.quotaSamples)
        ? raw.quotaSamples
        : {},
    };
  }

  function savePulseSettings(patch) {
    const current = readJson(settingsPath, {});
    const cleanPatch = sanitizePulseSettingsPatch(patch);
    const next = {
      capMode: current?.capMode === 'physical' ? 'physical' : 'compact',
      themeHint: typeof current?.themeHint === 'string' ? current.themeHint : 'auto',
      quotaSamples:
        current?.quotaSamples && typeof current.quotaSamples === 'object' && !Array.isArray(current.quotaSamples)
          ? current.quotaSamples
          : {},
      ...cleanPatch,
    };
    if (patch && typeof patch.quotaSamples === 'object' && !Array.isArray(patch.quotaSamples)) {
      next.quotaSamples = patch.quotaSamples;
    }
    writeJson(settingsPath, next);
    pulseSettingsCache = { sig: '', data: null };
    if (cleanPatch.capMode && onCapModePersist) {
      try {
        onCapModePersist(cleanPatch.capMode);
      } catch {}
    }
    return loadPulseSettings();
  }

  function recordQuotaSamples(pools, now) {
    if (!Array.isArray(pools) || !pools.length) return;
    const cur = loadPulseSettings();
    const prevMap = cur.quotaSamples || {};
    const nextMap = { ...prevMap };
    let changed = false;
    for (const pool of pools) {
      if (!pool || !pool.key) continue;
      const win =
        pool.windowWeekly && Number.isFinite(pool.windowWeekly.remainingPct)
          ? pool.windowWeekly
          : pool.window5h && Number.isFinite(pool.window5h.remainingPct)
            ? pool.window5h
            : null;
      if (!win) continue;
      const r = Number(win.remainingPct);
      const resetInSec = Number.isFinite(win.resetInSec) ? Number(win.resetInSec) : null;
      const rawList = Array.isArray(prevMap[pool.key]) ? prevMap[pool.key] : [];
      let list = rawList.filter((s) => s && Number.isFinite(Number(s.t)) && Number(s.t) > 0 && Number.isFinite(Number(s.r)));
      if (list.length > 0) {
        const last = list[list.length - 1];
        const jumpedUp = r - Number(last.r) > 5;
        const resetExpanded =
          resetInSec !== null &&
          Number.isFinite(Number(last.resetInSec)) &&
          resetInSec - Number(last.resetInSec) > 3600;
        if (jumpedUp || resetExpanded) {
          list = [];
          changed = true;
        }
      }
      const last = list.length > 0 ? list[list.length - 1] : null;
      if (!last || Math.abs(r - Number(last.r)) >= 0.5 || now - Number(last.t) >= QUOTA_SAMPLE_MIN_GAP_MS) {
        list = [...list, { t: now, r, resetInSec }];
        if (list.length > MAX_QUOTA_SAMPLES) list = list.slice(list.length - MAX_QUOTA_SAMPLES);
        nextMap[pool.key] = list;
        changed = true;
      } else if (changed) {
        nextMap[pool.key] = list;
      }
    }
    if (changed) {
      savePulseSettings({ quotaSamples: nextMap });
    }
  }

  function closeDb() {
    if (cachedDb) {
      try {
        cachedDb.close();
      } catch {}
      cachedDb = null;
      cachedDbPath = '';
    }
  }

  function getDbHandle() {
    if (!DatabaseSyncCtor || !fs.existsSync(dbPath)) return null;
    if (cachedDb && cachedDbPath === dbPath) return cachedDb;
    closeDb();
    try {
      const db = new DatabaseSyncCtor(dbPath, { readOnly: true });
      try {
        db.exec('PRAGMA busy_timeout = 1500;');
      } catch {}
      cachedDb = db;
      cachedDbPath = dbPath;
      return db;
    } catch {
      closeDb();
      return null;
    }
  }

  function lookupConversationTitleInDb(convId) {
    if (!convId) return '';
    const db = getDbHandle();
    if (!db) return '';
    try {
      const row = db
        .prepare('SELECT title FROM conversation_summaries WHERE conversation_id = ? LIMIT 1')
        .get(convId);
      return row && row.title ? String(row.title) : '';
    } catch {
      closeDb();
      return '';
    }
  }

  function listConversations(limit = 16) {
    const items = [];
    const db = getDbHandle();
    if (db) {
      try {
        const rows = db
          .prepare(
            `SELECT conversation_id, title, last_user_input_time, last_modified_time
             FROM conversation_summaries
             WHERE nesting_depth = 0 AND source != 'CORTEX_TRAJECTORY_SOURCE_CLI'
             ORDER BY last_modified_time DESC, last_user_input_time DESC
             LIMIT ?`
          )
          .all(limit * 2);
        for (const row of rows) {
          const id = row.conversation_id;
          if (!isValidConversationId(id)) continue;
          const logPath = path.join(brainDir, id, '.system_generated', 'logs', 'transcript.jsonl');
          if (!fs.existsSync(logPath)) continue;
          try {
            const st = fs.statSync(logPath);
            items.push({ id, title: row.title || '', logPath, mtimeMs: st.mtimeMs, size: st.size, hasLog: true });
            if (items.length >= limit) break;
          } catch {}
        }
      } catch {
        closeDb();
      }
    }
    if (items.length === 0 && fs.existsSync(brainDir)) {
      try {
        for (const ent of fs.readdirSync(brainDir, { withFileTypes: true })) {
          if (!ent.isDirectory() || !isValidConversationId(ent.name)) continue;
          const logPath = path.join(brainDir, ent.name, '.system_generated', 'logs', 'transcript.jsonl');
          if (!fs.existsSync(logPath)) continue;
          try {
            const st = fs.statSync(logPath);
            items.push({ id: ent.name, title: '', logPath, mtimeMs: st.mtimeMs, size: st.size, hasLog: true });
          } catch {}
        }
      } catch {}
    }
    items.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return items.slice(0, limit);
  }

  function resolveExplicitConversation(convId) {
    if (!isValidConversationId(convId)) return null;
    const rootAbs = path.resolve(brainDir);
    const convAbs = path.resolve(rootAbs, convId);
    if (convAbs !== rootAbs && !convAbs.startsWith(rootAbs + path.sep)) return null;
    const logPath = path.join(convAbs, '.system_generated', 'logs', 'transcript.jsonl');
    const title = lookupConversationTitleInDb(convId);
    if (fs.existsSync(logPath)) {
      try {
        const st = fs.statSync(logPath);
        return { id: convId, title, logPath, mtimeMs: st.mtimeMs, size: st.size, hasLog: true };
      } catch {}
    }
    return { id: convId, title, logPath, mtimeMs: 0, size: 0, hasLog: false };
  }

  function getStaticPromptOverhead() {
    const now = Date.now();
    const key = `${home}|${agyDir}|${configDir}`;
    if (staticOverheadCache.key === key && now - staticOverheadCache.ts < 30000) return staticOverheadCache;
    let rulesChars = 0;
    let skillsCount = 0;
    let mcpToolsCount = 0;
    try {
      const geminiMd = path.join(home, '.gemini', 'GEMINI.md');
      if (fs.existsSync(geminiMd)) rulesChars += fs.statSync(geminiMd).size;
      const rulesDir = path.join(configDir, 'rules');
      if (fs.existsSync(rulesDir)) {
        for (const f of fs.readdirSync(rulesDir)) {
          try { rulesChars += fs.statSync(path.join(rulesDir, f)).size; } catch {}
        }
      }
      const skillsDir = path.join(configDir, 'skills');
      if (fs.existsSync(skillsDir)) skillsCount += fs.readdirSync(skillsDir).length;
      const pluginsDir = path.join(configDir, 'plugins');
      if (fs.existsSync(pluginsDir)) skillsCount += fs.readdirSync(pluginsDir).length * 2;
      const mcpRoot = path.join(agyDir, 'mcp');
      if (fs.existsSync(mcpRoot)) {
        for (const srv of fs.readdirSync(mcpRoot)) {
          try { mcpToolsCount += fs.readdirSync(path.join(mcpRoot, srv)).filter((x) => x.endsWith('.json')).length; } catch {}
        }
      }
    } catch {}
    staticOverheadCache = {
      ts: now,
      key,
      rulesTokens: Math.max(600, Math.round(rulesChars / 3.2)),
      skillsTokens: Math.max(900, skillsCount * 115),
      mcpTokens: Math.max(1200, 2200 + mcpToolsCount * 55),
    };
    return staticOverheadCache;
  }

  function parseConversationTranscript(logPath, modelCaps = {}, capMode = 'compact') {
    let st;
    try {
      st = fs.statSync(logPath);
    } catch {
      return null;
    }
    const memoKey = `${logPath}:${capMode}`;
    const capsSig = Object.keys(modelCaps || {}).sort().map((k) => `${k}=${modelCaps[k]?.contextLength || 0}`).join('|');
    const hit = transcriptMemo.get(memoKey);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.ctimeMs === st.ctimeMs && hit.size === st.size && hit.capsSig === capsSig) {
      readStats.cacheHits += 1;
      return hit.data;
    }

    const canIncremental = Boolean(
      hit &&
      hit.acc &&
      hit.ino === (st.ino || 0) &&
      hit.capsSig === capsSig &&
      st.size >= hit.offset
    );

    const acc = canIncremental
      ? hit.acc
      : {
          offset: 0,
          partialLine: '',
          prevCreatedAt: 0,
          pendingDurationStep: null,
          turns: 0,
          steps: 0,
          totalInput: 0,
          totalCacheRead: 0,
          totalOutput: 0,
          validDurationSec: 0,
          validOutputTokens: 0,
          latestContextTokens: 0,
          latestInputTokens: 0,
          latestCacheTokens: 0,
          latestOutputTokens: 0,
          latestCacheHitPct: 0,
          latestStepTokPerSec: 0,
          activeModel: '',
          titlePreview: '',
          userReplyChars: 0,
          toolIoChars: 0,
          thinkingChars: 0,
          stepHistory: [],
        };

    const startOffset = canIncremental ? hit.offset : 0;
    const toRead = Math.max(0, st.size - startOffset);
    let appended = '';
    if (toRead > 0) {
      let fd = null;
      try {
        fd = fs.openSync(logPath, 'r');
        const buf = Buffer.allocUnsafe(toRead);
        let got = 0;
        while (got < toRead) {
          const n = fs.readSync(fd, buf, got, toRead - got, startOffset + got);
          if (n <= 0) break;
          got += n;
        }
        readStats.bytesRead += got;
        acc.offset = startOffset + got;
        appended = buf.subarray(0, got).toString('utf8');
      } catch {
        return null;
      } finally {
        if (fd !== null) {
          try { fs.closeSync(fd); } catch {}
        }
      }
      if (canIncremental) readStats.incrementalReads += 1;
      else readStats.fullReads += 1;
    } else if (!canIncremental) {
      readStats.fullReads += 1;
    } else {
      readStats.cacheHits += 1;
    }

    const combined = acc.partialLine + appended;
    const lines = combined.split(/\r?\n/);
    acc.partialLine = combined.endsWith('\n') ? '' : (lines.pop() || '');

    for (let li = 0; li < lines.length; li += 1) {
      const t = lines[li].trim();
      if (!t) continue;
      let ev;
      try {
        ev = JSON.parse(t);
      } catch {
        continue;
      }
      if (!ev || typeof ev !== 'object') continue;
      const currTs = parseIsoMs(ev.created_at);

      if (acc.pendingDurationStep && currTs > 0 && ev.type !== 'USER_INPUT') {
        const dNext = (currTs - acc.pendingDurationStep.currTs) / 1000;
        if (dNext >= 0.35 && dNext <= 180) {
          const stepRec = acc.pendingDurationStep.stepRec;
          const outTokPrev = stepRec.outputTokens;
          if (dNext >= 1.2 && outTokPrev > 0) {
            const cand = outTokPrev / dNext;
            if (cand <= 320) {
              stepRec.durationSec = Number(dNext.toFixed(1));
              stepRec.tokPerSec = Number(cand.toFixed(1));
              acc.validDurationSec += dNext;
              acc.validOutputTokens += outTokPrev;
              acc.latestStepTokPerSec = cand;
            }
          }
        }
      }
      acc.pendingDurationStep = null;

      if (ev.source === 'USER_EXPLICIT' && ev.type === 'USER_INPUT') {
        acc.turns += 1;
        const cLen = typeof ev.content === 'string' ? ev.content.length : Math.min(8192, t.length);
        acc.userReplyChars += cLen;
        if (!acc.titlePreview && typeof ev.content === 'string') {
          const m = ev.content.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
          acc.titlePreview = (m ? m[1] : ev.content).replace(/\s+/g, ' ').trim().slice(0, 44);
        }
        if (currTs > 0) acc.prevCreatedAt = currTs;
        continue;
      }
      if (ev.type === 'TOOL_RESULT' || ev.type === 'OBSERVATION' || ev.source === 'TOOL') {
        acc.toolIoChars += t.length;
      }
      if (ev.type === 'PLANNER_RESPONSE') {
        acc.steps += 1;
        const inTok = Number(ev.input_tokens || 0);
        const cacheTok = Number(ev.cache_read_tokens || 0);
        const outTok = Number(ev.output_tokens || 0);
        if (ev.model) acc.activeModel = String(ev.model);
        if (ev.thinking) acc.thinkingChars += String(ev.thinking).length;
        if (ev.response || ev.content) acc.userReplyChars += String(ev.response || ev.content).length;
        if (ev.tool_calls) acc.toolIoChars += Math.min(8192, t.length) * 2.2;
        acc.totalInput += inTok;
        acc.totalCacheRead += cacheTok;
        acc.totalOutput += outTok;
        const promptTok = inTok + cacheTok;
        const stepCachePct = promptTok > 0 ? (cacheTok / promptTok) * 100 : 0;
        if (promptTok + outTok > 0) {
          acc.latestContextTokens = promptTok + outTok;
          acc.latestInputTokens = inTok;
          acc.latestCacheTokens = cacheTok;
          acc.latestOutputTokens = outTok;
          acc.latestCacheHitPct = stepCachePct;
        }
        let durationSec = 0;
        if (currTs > 0 && acc.prevCreatedAt > 0) {
          const d = (currTs - acc.prevCreatedAt) / 1000;
          if (d >= 0.35 && d <= 180) durationSec = d;
        }
        let stepTokPerSec = 0;
        if (durationSec >= 1.2 && outTok > 0) {
          const cand = outTok / durationSec;
          if (cand <= 320) {
            stepTokPerSec = cand;
            acc.validDurationSec += durationSec;
            acc.validOutputTokens += outTok;
            acc.latestStepTokPerSec = stepTokPerSec;
          }
        }
        const stepRec = {
          step: acc.steps,
          model: ev.model || acc.activeModel || '',
          modelShort: humanizeModelName(ev.model || acc.activeModel || ''),
          inputTokens: inTok,
          cacheReadTokens: cacheTok,
          outputTokens: outTok,
          contextTokens: promptTok + outTok,
          cacheHitPct: Number(stepCachePct.toFixed(1)),
          durationSec: Number(durationSec.toFixed(1)),
          tokPerSec: Number(stepTokPerSec.toFixed(1)),
          createdAt: ev.created_at || null,
        };
        acc.stepHistory.push(stepRec);
        if (acc.stepHistory.length > 64) {
          acc.stepHistory = acc.stepHistory.slice(-24);
        }
        if (durationSec === 0 && currTs > 0) {
          acc.pendingDurationStep = { currTs, stepRec };
        }
      }
      if (currTs > 0) acc.prevCreatedAt = currTs;
    }

    const {
      turns,
      steps,
      totalInput,
      totalCacheRead,
      totalOutput,
      validDurationSec,
      validOutputTokens,
      latestContextTokens,
      latestInputTokens,
      latestCacheTokens,
      latestOutputTokens,
      latestCacheHitPct,
      latestStepTokPerSec,
      activeModel,
      titlePreview,
      userReplyChars,
      toolIoChars,
      thinkingChars,
      stepHistory,
    } = acc;

    const limits = resolveModelLimits(activeModel, modelCaps, capMode);
    const contextLimit = limits.effectiveLimit;
    const contextPct = contextLimit > 0 ? Math.min(100, (latestContextTokens / contextLimit) * 100) : 0;
    const cumulativeTokens = totalInput + totalCacheRead + totalOutput;
    const totalPromptAll = totalInput + totalCacheRead;
    const avgCacheHitPct = totalPromptAll > 0 ? (totalCacheRead / totalPromptAll) * 100 : 0;
    const avgTokPerSec = validDurationSec > 0 ? validOutputTokens / validDurationSec : 0;
    const overhead = getStaticPromptOverhead();
    let breakdown = [];
    if (latestContextTokens > 0) {
      const fixedSys = Math.min(Math.round(latestContextTokens * 0.42), overhead.mcpTokens + 3200);
      const fixedRules = Math.min(Math.round(latestContextTokens * 0.26), overhead.rulesTokens + overhead.skillsTokens);
      const dynamicBudget = Math.max(0, latestContextTokens - fixedSys - fixedRules);
      const wMsg = Math.max(200, userReplyChars);
      const wTool = Math.max(200, toolIoChars * 1.4);
      const wThink = Math.max(80, thinkingChars * 0.7);
      const wSum = wMsg + wTool + wThink;
      const tokMsg = Math.round((dynamicBudget * wMsg) / wSum);
      const tokThink = Math.round((dynamicBudget * wThink) / wSum);
      const tokTool = Math.max(0, dynamicBudget - tokMsg - tokThink);
      breakdown = [
        { key: 'tools', label: '工具与终端输出', tokens: tokTool },
        { key: 'messages', label: '对话与回复正文', tokens: tokMsg },
        { key: 'system', label: '系统底座与 MCP', tokens: fixedSys },
        { key: 'rules', label: '全局规则与技能', tokens: fixedRules },
        { key: 'thinking', label: '模型思考链', tokens: tokThink },
      ].map((it) => ({ ...it, pct: Number(((it.tokens / latestContextTokens) * 100).toFixed(1)) }));
    }

    const result = {
      turns,
      steps,
      activeModel,
      activeModelLabel: humanizeModelName(activeModel),
      titlePreview,
      totalInput,
      totalCacheRead,
      totalOutput,
      cumulativeTokens,
      avgCacheHitPct: Number(avgCacheHitPct.toFixed(1)),
      latestCacheHitPct: Number(latestCacheHitPct.toFixed(1)),
      avgTokPerSec: Number(avgTokPerSec.toFixed(1)),
      latestStepTokPerSec: Number(latestStepTokPerSec.toFixed(1)),
      latestContextTokens,
      latestInputTokens,
      latestCacheTokens,
      latestOutputTokens,
      contextLimit,
      compactCap: limits.compactCap,
      physicalCap: limits.physicalCap,
      capMode: limits.capMode,
      contextPct: Number(contextPct.toFixed(1)),
      remainingPct: Number(Math.max(0, 100 - contextPct).toFixed(1)),
      breakdown,
      recentSteps: stepHistory.slice(-20).reverse(),
      updatedAt: new Date().toISOString(),
    };
    if (transcriptMemo.size >= MAX_TRANSCRIPT_MEMO) {
      const oldestKey = transcriptMemo.keys().next().value;
      if (oldestKey !== undefined) transcriptMemo.delete(oldestKey);
    }
    transcriptMemo.set(memoKey, {
      ino: st.ino || 0,
      offset: acc.offset,
      mtimeMs: st.mtimeMs,
      ctimeMs: st.ctimeMs,
      size: st.size,
      capsSig,
      acc,
      data: result,
    });
    return result;
  }

  async function callLsMethod(method, body = {}, timeoutMs = 4500) {
    const baseUrl = normalizeLoopbackBaseUrl(lsEnv.ANTIGRAVITY_LS_ADDRESS);
    const csrf = String(lsEnv.ANTIGRAVITY_CSRF_TOKEN || '').trim();
    if (!baseUrl) throw new Error('LS address unavailable');
    const url = `${baseUrl}/exa.language_server_pb.LanguageServerService/${method}`;
    try {
      return await postLoopbackJson(url, csrf, body, timeoutMs);
    } catch (err) {
      if (url.startsWith('http://')) {
        return await postLoopbackJson('https://' + url.slice('http://'.length), csrf, body, timeoutMs);
      }
      throw err;
    }
  }

  async function ensureStaticMeta(force = false) {
    const now = Date.now();
    if (pendingStaticMeta) return pendingStaticMeta;
    const hasCaps = Object.keys(staticMetaCache.modelCaps).length > 0;
    if (!force && staticMetaCache.ts > 0 && now - staticMetaCache.ts < STATIC_META_TTL_MS && hasCaps) {
      return staticMetaCache;
    }
    if (!force && staticMetaCache.lastTryTs > 0 && now - staticMetaCache.lastTryTs < STATIC_META_RETRY_MS) {
      return staticMetaCache;
    }
    pendingStaticMeta = (async () => {
      staticMetaCache.lastTryTs = Date.now();
      const [status, models] = await Promise.allSettled([
        callLsMethod('GetUserStatus', {}, 3500),
        callLsMethod('GetAvailableModels', {}, 4000),
      ]);
      const caps = { ...staticMetaCache.modelCaps };
      if (models.status === 'fulfilled' && models.value) {
        const catalog = models.value?.response?.models ?? models.value?.models ?? {};
        for (const [key, info] of Object.entries(catalog)) {
          if (Number(info?.maxTokens) > 0) {
            caps[key.toLowerCase()] = Number(info.maxTokens);
            if (info.model) caps[String(info.model).toLowerCase()] = Number(info.maxTokens);
          }
        }
      }
      let account = staticMetaCache.account;
      if (status.status === 'fulfilled' && status.value) {
        const user = status.value?.userStatus || status.value?.response?.userStatus || {};
        const plan = user.planStatus?.planInfo?.planName || user.tierName || user.planName || '';
        if (plan) account = String(plan);
      }
      staticMetaCache = {
        ts: Object.keys(caps).length > 0 ? Date.now() : staticMetaCache.ts,
        lastTryTs: staticMetaCache.lastTryTs,
        modelCaps: caps,
        account,
      };
      return staticMetaCache;
    })().finally(() => {
      pendingStaticMeta = null;
    });
    return pendingStaticMeta;
  }

  function buildFallbackPoolsFromHost() {
    const pools = [];
    const snap = contextMonitor?.snapshot;
    const q5 = snap?.quotaWindows?.fiveHour;
    const qw = snap?.quotaWindows?.weekly;
    const now = Date.now();
    const aggOv = telemetryAggregator?.getOverview?.({})?.quota;
    if (Array.isArray(aggOv?.pools) && aggOv.pools.length) {
      for (const p of aggOv.pools) {
        const rem5 = Number.isFinite(p?.window5h?.remainingPct) ? Math.round(p.window5h.remainingPct) : null;
        const remW = Number.isFinite(p?.windowWeekly?.remainingPct) ? Math.round(p.windowWeekly.remainingPct) : null;
        if (rem5 === null && remW === null) continue;
        pools.push({
          key: String(p.key || 'gemini'),
          label: p.label || 'Gemini 配额池',
          family: p.family || (String(p.key).includes('claude') ? 'claude_gpt' : 'gemini'),
          accent: String(p.key).includes('claude') ? 'amber' : 'blue',
          models: [],
          window5h: rem5 !== null ? { remainingFraction: rem5 / 100, remainingPct: rem5, usedPct: 100 - rem5, resetTime: p.window5h.resetAt || null, resetInSec: p.window5h.resetAt ? Math.max(0, Math.round((Date.parse(p.window5h.resetAt) - now) / 1000)) : null, disabled: false } : null,
          windowWeekly: remW !== null ? { remainingFraction: remW / 100, remainingPct: remW, usedPct: 100 - remW, resetTime: p.windowWeekly.resetAt || null, resetInSec: p.windowWeekly.resetAt ? Math.max(0, Math.round((Date.parse(p.windowWeekly.resetAt) - now) / 1000)) : null, disabled: false } : null,
        });
      }
    }
    if (!pools.length && (Number.isFinite(q5) || Number.isFinite(qw))) {
      pools.push({
        key: 'gemini',
        label: 'Gemini 主配额池',
        family: 'gemini',
        accent: 'blue',
        models: [],
        window5h: Number.isFinite(q5) ? { remainingFraction: q5 / 100, remainingPct: Math.round(q5), usedPct: Math.round(100 - q5), resetTime: null, resetInSec: null, disabled: false } : null,
        windowWeekly: Number.isFinite(qw) ? { remainingFraction: qw / 100, remainingPct: Math.round(qw), usedPct: Math.round(100 - qw), resetTime: null, resetInSec: null, disabled: false } : null,
      });
    }
    return pools;
  }

  async function loadQuota(force) {
    const tryTs = Date.now();
    quotaCache.lastTryTs = tryTs;
    if (force) quotaCache.lastForceTryTs = tryTs;
    if (!normalizeLoopbackBaseUrl(lsEnv.ANTIGRAVITY_LS_ADDRESS)) {
      const fbPools = buildFallbackPoolsFromHost();
      if (fbPools.length) {
        quotaCache = { ...quotaCache, pools: fbPools, ts: tryTs, error: null };
        try { recordQuotaSamples(fbPools, tryTs); } catch {}
        return { ...quotaCache, stale: false };
      }
      quotaCache.error = null;
      return { ...quotaCache, pools: [], stale: false };
    }
    const [quota, meta] = await Promise.allSettled([
      callLsMethod('RetrieveUserQuotaSummary', { forceRefresh: force }, 5000),
      ensureStaticMeta(false),
    ]);
    const resolvedMeta = meta.status === 'fulfilled' ? meta.value : staticMetaCache;
    quotaCache.modelCaps = resolvedMeta.modelCaps;
    quotaCache.account = resolvedMeta.account || quotaCache.account;
    const summary = quota.status === 'fulfilled' ? (quota.value?.response ?? quota.value) : null;
    const now = Date.now();
    const pools = readQuotaGroups(summary, now);
    if (pools.length) {
      quotaCache = { ...quotaCache, pools, ts: now, error: null };
      try { recordQuotaSamples(pools, now); } catch {}
      return { ...quotaCache, stale: false };
    }
    const fbPools = buildFallbackPoolsFromHost();
    if (fbPools.length) {
      quotaCache = { ...quotaCache, pools: fbPools, ts: now, error: null };
      return { ...quotaCache, stale: true };
    }
    quotaCache.error = quota.status === 'rejected' ? '宿主额度接口暂时不可用' : '宿主未返回五小时或每周额度';
    return { ...quotaCache, stale: true };
  }

  async function fetchQuotaSnapshot(force = false, opts = {}) {
    const now = Date.now();
    const activityChanged = Boolean(opts && opts.activityChanged);
    if (pendingForcedQuota) return pendingForcedQuota;
    if (pendingQuota && !force) return pendingQuota;
    const sinceForce = quotaCache.lastForceTryTs ? now - quotaCache.lastForceTryTs : Infinity;
    const dueIdleForce = sinceForce >= QUOTA_AUTO_FORCE_TTL_MS;
    const dueActivityForce = activityChanged && sinceForce >= QUOTA_ACTIVITY_FORCE_GAP_MS;
    if (!force && !dueIdleForce && !dueActivityForce) {
      if (!quotaCache.error && quotaCache.ts && now - quotaCache.ts < QUOTA_POLL_TTL_MS) {
        return { ...quotaCache, stale: false };
      }
      if (quotaCache.error && now - quotaCache.lastTryTs < 5000) {
        return { ...quotaCache, stale: true };
      }
    }
    if (force) {
      pendingForcedQuota = (pendingQuota || Promise.resolve())
        .then(() => loadQuota(true))
        .finally(() => { pendingForcedQuota = null; });
      return pendingForcedQuota;
    }
    pendingQuota = loadQuota(dueIdleForce || dueActivityForce).finally(() => { pendingQuota = null; });
    return pendingQuota;
  }

  function buildHistoryViewsFromAggregator() {
    if (!telemetryAggregator?.getOverview) {
      return {
        trend7d: { days: [], models: [], totals: { tokens: 0, output: 0, cacheHitPct: 0 } },
        calendar: { weeksCount: 14, cells: [], weeks: [], cumulative: { totalTokens: 0, totalOutput: 0, cacheHitPct: 0, activeDays: 0, totalDaysSpan: 1, currentStreak: 0, longestStreak: 0, peakDay: null, firstDate: toLocalDateKey(new Date()), series: [] } },
        todayTokens: 0,
      };
    }
    const now = Date.now();
    if (historyViewCache.value && now - historyViewCache.ts < 10000) {
      return historyViewCache.value;
    }
    const ov = telemetryAggregator.getOverview({});
    const dailyRes = telemetryAggregator.getDaily ? telemetryAggregator.getDaily({ days: 7 }) : null;
    const daily7 = Array.isArray(dailyRes?.daily) ? dailyRes.daily : [];
    const dowLabels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const days = daily7.map((r) => {
      const dt = new Date(`${r.date}T12:00:00`);
      const prompt = (r.inputTokens || 0) + (r.cacheReadTokens || 0);
      return {
        date: r.date,
        label: dowLabels[dt.getDay()] || r.date.slice(5),
        input: r.inputTokens || 0,
        cache: r.cacheReadTokens || 0,
        output: r.outputTokens || 0,
        total: r.totalTokens || 0,
        cacheHitPct: prompt > 0 ? Number((((r.cacheReadTokens || 0) / prompt) * 100).toFixed(1)) : 0,
      };
    });
    const total7 = days.reduce((a, b) => a + b.total, 0);
    const out7 = days.reduce((a, b) => a + b.output, 0);
    const inAll7 = days.reduce((a, b) => a + b.input + b.cache, 0);
    const cacheAll7 = days.reduce((a, b) => a + b.cache, 0);
    const models = Array.isArray(ov?.roles?.items)
      ? ov.roles.items
          .filter((r) => r.totalTokens > 0)
          .map((r) => ({
            model: r.role,
            label: r.label || r.role,
            total: r.totalTokens,
            sharePct: total7 > 0 ? Number(((r.totalTokens / total7) * 100).toFixed(1)) : 0,
          }))
      : [];

    const hm = ov?.heatmap18w || { weeks: [], days: [] };
    const weeksSlice = (hm.weeks || []).slice(-14);
    const calWeeks = weeksSlice.map((w) => {
      const prompt = (w.inputTokens || 0) + (w.cacheReadTokens || 0);
      const start = (w.days && w.days[0]?.date) || '';
      const end = (w.days && w.days[w.days.length - 1]?.date) || start;
      const parts = start.split('-');
      return {
        start,
        end,
        label: parts.length === 3 ? `${Number(parts[1])}/${Number(parts[2])}` : '',
        total: w.totalTokens || 0,
        output: w.outputTokens || 0,
        cacheHitPct: prompt > 0 ? Number((((w.cacheReadTokens || 0) / prompt) * 100).toFixed(1)) : 0,
        activeDays: (w.days || []).filter((d) => !d.isFuture && d.totalTokens > 0).length,
        level: w.level || 0,
      };
    });
    const cells = [];
    weeksSlice.forEach((w, wIdx) => {
      (w.days || []).forEach((d, dIdx) => {
        const [, mm, dd] = String(d.date || '--').split('-');
        cells.push({
          date: d.date,
          month: Number(mm || 1),
          day: Number(dd || 1),
          dow: dIdx,
          weekIdx: wIdx,
          total: d.totalTokens || 0,
          input: d.inputTokens || 0,
          cache: d.cacheReadTokens || 0,
          output: d.outputTokens || 0,
          cacheHitPct: d.cacheHitPct || 0,
          level: d.isFuture ? 0 : d.level || 0,
          isToday: Boolean(d.isToday),
          future: Boolean(d.isFuture),
        });
      });
    });

    const daily30 = Array.isArray(ov?.daily30d) ? ov.daily30d : [];
    let runCum = 0;
    const series = daily30.map((d) => {
      runCum += d.totalTokens || 0;
      const p = String(d.date || '').split('-');
      return {
        date: d.date,
        label: p.length === 3 ? `${Number(p[1])}/${Number(p[2])}` : d.date,
        daily: d.totalTokens || 0,
        cum: runCum,
      };
    });
    const nonFutureCells = cells.filter((c) => !c.future && c.total > 0);
    const totalCumTok = nonFutureCells.reduce((s, c) => s + c.total, 0);
    const totalCumOut = nonFutureCells.reduce((s, c) => s + c.output, 0);
    const totalCumPrompt = nonFutureCells.reduce((s, c) => s + c.input + c.cache, 0);
    const totalCumCache = nonFutureCells.reduce((s, c) => s + c.cache, 0);
    const peakCell = nonFutureCells.reduce((best, c) => (c.total > (best?.total || 0) ? c : best), null);
    let curStreak = 0;
    const revNonFuture = [...cells].filter((c) => !c.future).reverse();
    for (let i = 0; i < revNonFuture.length; i += 1) {
      if (i === 0 && revNonFuture[i].total === 0) continue;
      if (revNonFuture[i].total > 0) curStreak += 1;
      else break;
    }

    const outHistory = {
      trend7d: {
        days,
        models,
        totals: {
          tokens: total7,
          output: out7,
          cacheHitPct: inAll7 > 0 ? Number(((cacheAll7 / inAll7) * 100).toFixed(1)) : 0,
        },
      },
      calendar: {
        weeksCount: 14,
        startDate: calWeeks[0]?.start || toLocalDateKey(new Date()),
        endDate: toLocalDateKey(new Date()),
        cells,
        weeks: calWeeks,
        cumulative: {
          totalTokens: totalCumTok,
          totalOutput: totalCumOut,
          totalCache: totalCumCache,
          cacheHitPct: totalCumPrompt > 0 ? Number(((totalCumCache / totalCumPrompt) * 100).toFixed(1)) : 0,
          activeDays: nonFutureCells.length,
          totalDaysSpan: Math.max(1, cells.filter((c) => !c.future).length),
          currentStreak: curStreak,
          longestStreak: curStreak,
          peakDay: peakCell ? { date: peakCell.date, total: peakCell.total } : null,
          firstDate: cells[0]?.date || toLocalDateKey(new Date()),
          series,
        },
      },
      todayTokens: ov?.today?.totalTokens || 0,
    };
    historyViewCache = { ts: Date.now(), sig: '', value: outHistory };
    return outHistory;
  }

  async function buildFullTelemetryPayload({ convId = 'auto', forceQuota = false, compact = false } = {}) {
    const settings = loadPulseSettings();
    const quota = await fetchQuotaSnapshot(forceQuota);
    const parsedConv = normalizeConvParam(convId);
    const needListLimit = compact ? (parsedConv.kind === 'auto' ? 1 : 0) : 15;
    const conversations = needListLimit > 0 ? listConversations(needListLimit) : [];

    let target = null;
    let parsedMetrics = null;
    let fullMetrics = null;
    let conversationState = 'empty';

    if (parsedConv.kind === 'blank') {
      conversationState = 'blank';
    } else if (parsedConv.kind === 'invalid') {
      conversationState = 'invalid';
    } else if (parsedConv.kind === 'explicit') {
      target = conversations.find((c) => c.id === parsedConv.convId) || resolveExplicitConversation(parsedConv.convId);
      if (target && target.hasLog !== false && target.logPath) {
        parsedMetrics = parseConversationTranscript(target.logPath, quota.modelCaps, settings.capMode);
      }
      if (parsedMetrics && (parsedMetrics.steps > 0 || parsedMetrics.latestContextTokens > 0)) {
        fullMetrics = parsedMetrics;
        conversationState = 'ready';
      } else {
        conversationState = 'waiting';
      }
    } else {
      target = conversations[0] || null;
      if (target && target.logPath) {
        parsedMetrics = parseConversationTranscript(target.logPath, quota.modelCaps, settings.capMode);
        if (parsedMetrics && (parsedMetrics.steps > 0 || parsedMetrics.latestContextTokens > 0)) {
          fullMetrics = parsedMetrics;
          conversationState = 'ready';
        } else {
          conversationState = 'waiting';
        }
      }
    }

    const activeConversationId = target ? target.id : null;
    if (activeConversationId && fullMetrics && Number(fullMetrics.steps) > 0) {
      const nextActivityKey = `${activeConversationId}|${fullMetrics.steps}|${fullMetrics.cumulativeTokens || 0}`;
      if (lastSeenActivityKey && nextActivityKey !== lastSeenActivityKey && !forceQuota) {
        void fetchQuotaSnapshot(false, { activityChanged: true });
      }
      lastSeenActivityKey = nextActivityKey;
    }
    const activeTitle = (target && target.title) || parsedMetrics?.titlePreview || '';
    const activePool = activeQuotaPool(
      quota.pools,
      [fullMetrics?.activeModelLabel, fullMetrics?.activeModel].filter(Boolean).join(' ')
    );
    const latestSettings = settings;
    const samplesByPool = latestSettings.quotaSamples || {};

    if (compact) {
      let metrics = null;
      if (fullMetrics) {
        const { recentSteps: _omitted, ...lite } = fullMetrics;
        metrics = lite;
      }
      return {
        requestedConv: parsedConv.convId,
        conversationState,
        activeConversationId,
        activeTitle,
        settings: latestSettings,
        quota: {
          activePool,
          samplesByPool,
          account: quota.account,
          stale: quota.stale,
          error: quota.error,
          fetchedAt: quota.ts ? new Date(quota.ts).toISOString() : null,
        },
        metrics,
      };
    }

    const hist = buildHistoryViewsFromAggregator();
    return {
      requestedConv: parsedConv.convId,
      conversationState,
      activeConversationId,
      activeTitle,
      mode: parsedConv.kind === 'explicit' ? 'pinned' : parsedConv.kind,
      conversations: conversations.map((c) => ({
        id: c.id,
        title: c.title || '',
        mtimeMs: c.mtimeMs,
        size: c.size,
      })),
      settings: latestSettings,
      quota: {
        pools: quota.pools,
        activePool,
        samplesByPool,
        account: quota.account,
        stale: quota.stale,
        error: quota.error,
        fetchedAt: quota.ts ? new Date(quota.ts).toISOString() : null,
      },
      metrics: fullMetrics,
      trend7d: hist.trend7d,
      calendar: hist.calendar,
      todayTokens: hist.todayTokens,
    };
  }

  function buildStructuralSignature(payload) {
    if (!payload || typeof payload !== 'object') return '';
    return JSON.stringify({
      requestedConv: payload.requestedConv,
      conversationState: payload.conversationState,
      activeConversationId: payload.activeConversationId,
      activeTitle: payload.activeTitle,
      capMode: payload.settings?.capMode,
      themeHint: payload.settings?.themeHint,
      pools: (payload.quota?.pools || []).map((p) => ({
        k: p.key,
        r5: p.window5h?.remainingPct,
        rw: p.windowWeekly?.remainingPct,
        d5: p.window5h?.disabled,
        dw: p.windowWeekly?.disabled,
      })),
      activePoolRem5: payload.quota?.activePool?.window5h?.remainingPct,
      steps: payload.metrics?.steps,
      turns: payload.metrics?.turns,
      ctx: payload.metrics?.latestContextTokens,
      cum: payload.metrics?.cumulativeTokens,
      todayTokens: payload.todayTokens,
    });
  }

  function startSharedPollIfNeeded() {
    if (pollTimer || sseClients.size === 0) return;
    pollTimer = setInterval(async () => {
      if (sseClients.size === 0) {
        clearInterval(pollTimer);
        pollTimer = null;
        return;
      }
      if (pollInFlight) return;
      pollInFlight = true;
      try {
        for (const client of Array.from(sseClients)) {
          if (client.res.writableEnded || client.res.destroyed) {
            sseClients.delete(client);
            continue;
          }
          const payload = await buildFullTelemetryPayload({
            convId: client.convId,
            compact: client.compact,
          });
          const sig = buildStructuralSignature(payload);
          if (sig !== client.lastSig) {
            client.lastSig = sig;
            client.res.write(`data: ${JSON.stringify(payload)}\n\n`);
          }
        }
      } catch {} finally {
        pollInFlight = false;
      }
    }, 1500);
    pollTimer.unref?.();
  }

  async function addSseClient(res, { convId = 'auto', compact = false } = {}) {
    while (sseClients.size >= MAX_SSE_CLIENTS) {
      const oldest = sseClients.values().next().value;
      if (!oldest) break;
      sseClients.delete(oldest);
      try { oldest.res.end(); } catch {}
    }
    const client = { res, convId, compact, lastSig: '' };
    sseClients.add(client);
    res.on('close', () => {
      sseClients.delete(client);
      if (sseClients.size === 0 && pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    });
    try {
      const payload = await buildFullTelemetryPayload({ convId, compact });
      client.lastSig = buildStructuralSignature(payload);
      if (!res.writableEnded && !res.destroyed) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    } catch {}
    startSharedPollIfNeeded();
    return client;
  }

  function getQuotaHoverSummary() {
    const fb = quotaCache.pools?.length ? quotaCache.pools : buildFallbackPoolsFromHost();
    const active = fb[0] || null;
    const remaining5hPct = Number.isFinite(active?.window5h?.remainingPct) ? active.window5h.remainingPct : null;
    const hist = buildHistoryViewsFromAggregator();
    return {
      remaining5hPct,
      todayTokens: hist.todayTokens || 0,
      modelLabel: active?.label || 'Gemini',
    };
  }

  function resetCaches() {
    transcriptMemo.clear();
    pulseSettingsCache = { sig: '', data: null };
    historyViewCache = { ts: 0, sig: '', value: null };
    readStats.fullReads = 0;
    readStats.incrementalReads = 0;
    readStats.cacheHits = 0;
    readStats.bytesRead = 0;
    staticOverheadCache = { ts: 0, key: '', rulesTokens: 1200, skillsTokens: 2400, mcpTokens: 2800 };
    staticMetaCache = { ts: 0, lastTryTs: 0, modelCaps: {}, account: '' };
    quotaCache = { ts: 0, lastTryTs: 0, lastForceTryTs: 0, pools: [], modelCaps: {}, account: '', error: null };
  }

  function _getReadStats() {
    return { ...readStats };
  }

  function stop() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    for (const c of Array.from(sseClients)) {
      try { c.res.end(); } catch {}
    }
    sseClients.clear();
    closeDb();
  }

  return {
    isValidConversationId,
    normalizeConvParam,
    sanitizePulseSettingsPatch,
    loadPulseSettings,
    savePulseSettings,
    buildFullTelemetryPayload,
    buildStructuralSignature,
    addSseClient,
    getQuotaHoverSummary,
    parseConversationTranscript,
    _getReadStats,
    resetCaches,
    stop,
  };
}

module.exports = {
  isValidConversationId,
  normalizeConvParam,
  sanitizePulseSettingsPatch,
  resolveModelLimits,
  humanizeModelName,
  createCommunityPulseService,
};
