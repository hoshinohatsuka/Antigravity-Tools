/**
 * @file Read-Only Telemetry Aggregator, Incremental Transcript Scanner & Dual-Pool Quota Forecast Engine (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/telemetry/telemetry-aggregator.mjs:1-2219) under the MIT License (Copyright (c) 2026 AEmbers).
 * Features: incremental byte-offset transcript appending, 3s global overview/daily TTL cache,
 * multi-format token extraction, 18-week heatmap, 5-role MVP stats, and atomic quota persistence.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} = fs;
const {
  DEFAULT_ACTIVE_WINDOW_MS,
  classifyModelRole,
  normalizeToolName,
  getDefaultAppDataDirs,
} = require('./hive-activity-tracker.cjs');
const {
  normalizePlanTier,
  parseQuotaPanelSnapshot,
  resolveModelContextLimit,
  resolveModelQuotaGroup,
} = require('./quota-context-monitor.cjs');

const DEFAULT_CACHE_TTL_MS = 3_000;
const DEFAULT_MAX_SAMPLES = 48;
const MAX_FILE_CACHE_ENTRIES = 512;
const STREAM_CHUNK_BYTES = 256 * 1024;
const STALE_QUOTA_THRESHOLD_MS = 6 * 3_600_000;
const MIN_ETA_SPAN_MS = 30_000;
const MAX_ETA_MS = 30 * 86_400_000;
const QUOTA_GROUPS = Object.freeze(['gemini', 'claude_gpt', 'orchestrator']);
const ROLE_ORDER = Object.freeze(['neon', 'hydrogen', 'carbon', 'claude', 'gpt']);
const ROLE_LABELS = Object.freeze({
  neon: 'Neon',
  hydrogen: 'Hydrogen',
  carbon: 'Carbon',
  claude: 'Claude',
  gpt: 'GPT',
});

function resolveDefaultQuotaSnapshotPath(customPath) {
  if (customPath) return path.resolve(customPath);
  return path.join(os.homedir(), '.antigravity-tools', 'telemetry-quota-snapshot.json');
}

function resolveDefaultBrainDirs(appDataDirs = null) {
  const dirs = [];
  const seen = new Set();
  const pushIfDir = (p) => {
    const abs = path.resolve(p);
    if (seen.has(abs)) return;
    try {
      if (existsSync(abs) && statSync(abs).isDirectory()) {
        seen.add(abs);
        dirs.push(abs);
      }
    } catch {}
  };

  if (Array.isArray(appDataDirs) && appDataDirs.length > 0) {
    for (const d of appDataDirs) {
      pushIfDir(path.join(path.resolve(d), 'brain'));
    }
    return dirs;
  }

  for (const base of getDefaultAppDataDirs()) {
    pushIfDir(path.join(base, 'brain'));
  }

  const geminiRoot = path.join(os.homedir(), '.gemini');
  if (existsSync(geminiRoot)) {
    try {
      for (const ent of readdirSync(geminiRoot, { withFileTypes: true })) {
        if (!ent.isDirectory()) continue;
        pushIfDir(path.join(geminiRoot, ent.name, 'brain'));
      }
    } catch {}
  }

  return dirs;
}

function formatLocalDateKey(tsMs) {
  const d = new Date(tsMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function startOfLocalDay(tsMs) {
  const d = new Date(tsMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseQuotaPct(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'boolean') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 10) / 10;
}

function parseNonNegInt(raw) {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n);
}

function roundRatio(num, den, digits = 4) {
  if (!den || den <= 0 || !num || num <= 0) return 0;
  return Number(Math.max(0, Math.min(1, num / den)).toFixed(digits));
}

function readRangeLinesSync(filePath, startOffset, endOffset, initialLeftover, onLine) {
  if (endOffset <= startOffset) {
    return { bytesReadTotal: 0, leftover: initialLeftover };
  }
  let fd;
  let bytesReadTotal = 0;
  let leftover = initialLeftover || '';
  try {
    fd = openSync(filePath, 'r');
    const chunkLen = Math.min(STREAM_CHUNK_BYTES, Math.max(4096, endOffset - startOffset));
    const buf = Buffer.allocUnsafe(chunkLen);
    let pos = startOffset;
    let lineIdx = 0;
    while (pos < endOffset) {
      const toRead = Math.min(chunkLen, endOffset - pos);
      const bytesRead = readSync(fd, buf, 0, toRead, pos);
      if (bytesRead <= 0) break;
      pos += bytesRead;
      bytesReadTotal += bytesRead;
      const text = leftover + buf.subarray(0, bytesRead).toString('utf8');
      const parts = text.split(/\r?\n/);
      leftover = parts.pop() || '';
      for (let i = 0; i < parts.length; i += 1) {
        if (parts[i]) onLine(parts[i], lineIdx);
        lineIdx += 1;
      }
    }
    if (leftover && leftover.trim().endsWith('}')) {
      try {
        JSON.parse(leftover);
        onLine(leftover, lineIdx);
        leftover = '';
      } catch {}
    }
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch {}
    }
  }
  return { bytesReadTotal, leftover };
}

function extractNormalizedTools(obj, pr) {
  const list = Array.isArray(pr?.toolCalls)
    ? pr.toolCalls
    : Array.isArray(pr?.tool_calls)
      ? pr.tool_calls
      : Array.isArray(obj?.toolCalls)
        ? obj.toolCalls
        : Array.isArray(obj?.tool_calls)
          ? obj.tool_calls
          : [];
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    const tc = list[i];
    if (!tc || typeof tc !== 'object') continue;
    const rawName = tc.name || tc.tool_name || tc.toolName || tc.function?.name || '';
    const norm = normalizeToolName(rawName);
    if (norm) out.push(norm);
  }
  return out;
}

function extractRowTokenUsage(obj, pr = null) {
  const target = pr || obj?.plannerResponse || obj?.planner_response || null;

  const hasDirect =
    obj?.input_tokens !== undefined ||
    obj?.output_tokens !== undefined ||
    obj?.cache_read_tokens !== undefined ||
    obj?.cache_read_input_tokens !== undefined ||
    target?.input_tokens !== undefined ||
    target?.output_tokens !== undefined ||
    target?.cache_read_tokens !== undefined ||
    target?.cache_read_input_tokens !== undefined;

  if (hasDirect) {
    const inputTokens = parseNonNegInt(obj?.input_tokens ?? target?.input_tokens);
    const outputTokens = parseNonNegInt(obj?.output_tokens ?? target?.output_tokens);
    const cacheReadTokens = parseNonNegInt(
      obj?.cache_read_tokens ??
        obj?.cache_read_input_tokens ??
        target?.cache_read_tokens ??
        target?.cache_read_input_tokens,
    );
    const contextTokens = inputTokens + cacheReadTokens;
    const hasAny = inputTokens > 0 || outputTokens > 0 || cacheReadTokens > 0;
    return {
      hasUsage: hasAny,
      inputTokens,
      outputTokens,
      cacheReadTokens,
      contextTokens,
      explicitLimit: 0,
    };
  }

  const usage =
    obj?.usageMetadata ||
    obj?.usage ||
    target?.usageMetadata ||
    target?.usage ||
    obj?.metadata?.usageMetadata ||
    obj?.metadata?.usage ||
    null;

  if (!usage || typeof usage !== 'object') {
    return {
      hasUsage: false,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      contextTokens: 0,
      explicitLimit: 0,
    };
  }

  const explicitLimit = parseNonNegInt(usage.maxTokens || usage.contextWindow || usage.context_window);

  const hasGeminiPrompt = usage.promptTokenCount !== undefined || usage.candidatesTokenCount !== undefined || usage.cachedContentTokenCount !== undefined;
  if (hasGeminiPrompt) {
    const promptTotal = parseNonNegInt(usage.promptTokenCount);
    const cacheReadTokens = parseNonNegInt(
      usage.cachedContentTokenCount ?? usage.cacheReadTokens ?? usage.cache_read_input_tokens ?? usage.cache_read_tokens,
    );
    const outputTokens = parseNonNegInt(usage.candidatesTokenCount ?? usage.outputTokens ?? usage.output_tokens);
    const inputTokens = promptTotal > 0 ? Math.max(0, promptTotal - cacheReadTokens) : parseNonNegInt(usage.inputTokens ?? usage.input_tokens);
    const contextTokens = Math.max(promptTotal, inputTokens + cacheReadTokens);
    const hasAny = contextTokens > 0 || outputTokens > 0;
    return {
      hasUsage: hasAny,
      inputTokens,
      outputTokens,
      cacheReadTokens,
      contextTokens,
      explicitLimit,
    };
  }

  if (usage.prompt_tokens !== undefined || usage.completion_tokens !== undefined) {
    const promptTotal = parseNonNegInt(usage.prompt_tokens);
    const cacheReadTokens = parseNonNegInt(
      usage.prompt_tokens_details?.cached_tokens ??
        usage.cache_read_input_tokens ??
        usage.cache_read_tokens,
    );
    const outputTokens = parseNonNegInt(usage.completion_tokens ?? usage.output_tokens);
    const inputTokens = Math.max(0, promptTotal - cacheReadTokens);
    const contextTokens = Math.max(promptTotal, inputTokens + cacheReadTokens);
    const hasAny = contextTokens > 0 || outputTokens > 0;
    return {
      hasUsage: hasAny,
      inputTokens,
      outputTokens,
      cacheReadTokens,
      contextTokens,
      explicitLimit,
    };
  }

  const inputTokens = parseNonNegInt(usage.input_tokens ?? usage.inputTokens);
  const outputTokens = parseNonNegInt(usage.output_tokens ?? usage.outputTokens);
  const cacheReadTokens = parseNonNegInt(
    usage.cache_read_input_tokens ?? usage.cache_read_tokens ?? usage.cacheReadTokens,
  );
  const totalFallback = parseNonNegInt(usage.totalTokenCount ?? usage.totalTokens ?? usage.total_tokens);
  const contextTokens = inputTokens + cacheReadTokens > 0 ? inputTokens + cacheReadTokens : totalFallback;
  const effInput = inputTokens + cacheReadTokens > 0 ? inputTokens : totalFallback;
  const hasAny = contextTokens > 0 || outputTokens > 0;
  return {
    hasUsage: hasAny,
    inputTokens: effInput,
    outputTokens,
    cacheReadTokens,
    contextTokens,
    explicitLimit,
  };
}

function createInitialFileState(conversationId) {
  return {
    conversationId,
    maxRowTsMs: 0,
    lastModel: '',
    title: '',
    checkpointCount: 0,
    lastCheckpointStep: 0,
    currentContextTokens: 0,
    currentContextLimit: 0,
    lastTurnInputTokens: 0,
    lastTurnOutputTokens: 0,
    lastTurnCacheReadTokens: 0,
    lastTurnTokens: 0,
    sessionTurns: 0,
    sessionInputTokens: 0,
    sessionOutputTokens: 0,
    sessionCacheReadTokens: 0,
    sessionToolCalls: 0,
    lineOffset: 0,
    dailyMap: {},
    roleMap: {},
    slot5mMap: {},
  };
}

function parseTranscriptIncremental(logPath, conversationId, mtimeMs, fileSize, prevEntry = null) {
  const canAppend = Boolean(
    prevEntry &&
    prevEntry.state &&
    Number.isFinite(prevEntry.byteOffset) &&
    fileSize >= prevEntry.byteOffset &&
    fileSize >= prevEntry.size
  );

  const startOffset = canAppend ? prevEntry.byteOffset : 0;
  const initialLeftover = canAppend ? (prevEntry.leftover || '') : '';
  const state = canAppend ? prevEntry.state : createInitialFileState(conversationId);

  const ensureDay = (dateKey) => {
    if (!state.dailyMap[dateKey]) {
      state.dailyMap[dateKey] = {
        turns: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        toolCalls: 0,
        roles: { neon: 0, hydrogen: 0, carbon: 0, claude: 0, gpt: 0 },
      };
    }
    return state.dailyMap[dateKey];
  };

  const ensureRole = (role) => {
    if (!state.roleMap[role]) {
      state.roleMap[role] = {
        turns: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        toolCalls: 0,
        toolCounts: {},
        daily: {},
      };
    }
    return state.roleMap[role];
  };

  const readRes = readRangeLinesSync(logPath, startOffset, fileSize, initialLeftover, (line) => {
    const idx = state.lineOffset;
    state.lineOffset += 1;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      return;
    }
    if (!obj || typeof obj !== 'object') return;

    const pr =
      (obj.plannerResponse && typeof obj.plannerResponse === 'object' ? obj.plannerResponse : null) ||
      (obj.planner_response && typeof obj.planner_response === 'object' ? obj.planner_response : null);

    const tsRaw =
      pr?.createdAt ||
      pr?.created_at ||
      obj.created_at ||
      obj.createdAt ||
      obj.timestamp ||
      obj.metadata?.createdAt;
    const parsedTs = tsRaw ? Date.parse(tsRaw) : NaN;
    const rowTsMs = Number.isFinite(parsedTs) ? parsedTs : mtimeMs;
    if (Number.isFinite(parsedTs) && parsedTs > state.maxRowTsMs) {
      state.maxRowTsMs = parsedTs;
    }

    const rowType = String(obj.type || '').toUpperCase();
    const rowSource = String(obj.source || '').toUpperCase();

    if (!state.title && (rowType === 'USER_MESSAGE' || rowType === 'USER_INPUT' || rowSource === 'USER')) {
      const rawContent = typeof obj.content === 'string' ? obj.content : (typeof obj.text === 'string' ? obj.text : '');
      const stripped = rawContent
        .replace(/<SYSTEM_MESSAGE>[\s\S]*?<\/SYSTEM_MESSAGE>/gi, ' ')
        .replace(/<\/?(?:USER_REQUEST|SYSTEM_MESSAGE|ADDITIONAL_METADATA|CONTEXT|INSTRUCTIONS)[^>]*>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (stripped) {
        state.title = stripped.slice(0, 48);
      }
    }

    const rowModel = String(
      pr?.model ||
        pr?.modelName ||
        pr?.model_name ||
        obj.model ||
        obj.modelName ||
        obj.model_name ||
        obj.metadata?.model ||
        '',
    ).trim();
    if (rowModel) state.lastModel = rowModel;

    if (rowType === 'CHECKPOINT' || rowType === 'CONTEXT_CHECKPOINT') {
      state.checkpointCount += 1;
      state.lastCheckpointStep = Number(obj.step_index ?? obj.stepIndex ?? idx) || idx;
      state.currentContextTokens = Number(obj.output_tokens || 0) || 0;
      return;
    }

    const usage = extractRowTokenUsage(obj, pr);
    const tools = extractNormalizedTools(obj, pr);
    const isModelTurn =
      usage.hasUsage ||
      rowType === 'PLANNER_RESPONSE' ||
      rowType === 'CORTEX_STEP_TYPE_PLANNER_RESPONSE' ||
      Boolean(pr) ||
      (Boolean(rowModel) && (tools.length > 0 || obj.content !== undefined || obj.response !== undefined || obj.text !== undefined));

    if (!isModelTurn) return;

    const effectiveModel = rowModel || state.lastModel || 'gemini-4-neon';
    const role = classifyModelRole(effectiveModel);
    const dateKey = formatLocalDateKey(rowTsMs);
    const dayBucket = ensureDay(dateKey);
    const roleBucket = ensureRole(role);

    const rowTotalTokens = usage.inputTokens + usage.cacheReadTokens + usage.outputTokens;

    state.sessionTurns += 1;
    state.sessionInputTokens += usage.inputTokens;
    state.sessionOutputTokens += usage.outputTokens;
    state.sessionCacheReadTokens += usage.cacheReadTokens;
    state.sessionToolCalls += tools.length;

    dayBucket.turns += 1;
    dayBucket.inputTokens += usage.inputTokens;
    dayBucket.outputTokens += usage.outputTokens;
    dayBucket.cacheReadTokens += usage.cacheReadTokens;
    dayBucket.toolCalls += tools.length;
    dayBucket.roles[role] = (dayBucket.roles[role] || 0) + 1;

    roleBucket.turns += 1;
    roleBucket.inputTokens += usage.inputTokens;
    roleBucket.outputTokens += usage.outputTokens;
    roleBucket.cacheReadTokens += usage.cacheReadTokens;
    roleBucket.toolCalls += tools.length;
    if (!roleBucket.daily[dateKey]) {
      roleBucket.daily[dateKey] = { turns: 0, totalTokens: 0 };
    }
    roleBucket.daily[dateKey].turns += 1;
    roleBucket.daily[dateKey].totalTokens += rowTotalTokens;

    if (Number.isFinite(rowTsMs) && rowTsMs > 0 && (rowTotalTokens > 0 || isModelTurn)) {
      const slot5mKey = String(Math.floor(rowTsMs / 300_000));
      if (!state.slot5mMap[slot5mKey]) {
        state.slot5mMap[slot5mKey] = { tokens: 0, turns: 0 };
      }
      state.slot5mMap[slot5mKey].tokens += rowTotalTokens;
      state.slot5mMap[slot5mKey].turns += 1;
    }

    for (let t = 0; t < tools.length; t += 1) {
      const toolName = tools[t];
      roleBucket.toolCounts[toolName] = (roleBucket.toolCounts[toolName] || 0) + 1;
    }

    if (usage.contextTokens > 0) {
      state.currentContextTokens = usage.contextTokens;
      state.currentContextLimit = usage.explicitLimit || resolveModelContextLimit(effectiveModel);
    }
    if (usage.hasUsage) {
      state.lastTurnInputTokens = usage.inputTokens;
      state.lastTurnOutputTokens = usage.outputTokens;
      state.lastTurnCacheReadTokens = usage.cacheReadTokens;
      state.lastTurnTokens = rowTotalTokens;
    }
  });

  const latestTsVal = state.maxRowTsMs > 0 ? state.maxRowTsMs : mtimeMs;
  const minKeepSlot = Math.floor((latestTsVal - 8 * 86_400_000) / 300_000);
  const prunedSlot5m = {};
  for (const [k, v] of Object.entries(state.slot5mMap)) {
    if (Number(k) >= minKeepSlot) {
      prunedSlot5m[k] = v;
    }
  }
  state.slot5mMap = prunedSlot5m;

  const finalModel = state.lastModel || '';
  const finalRole = classifyModelRole(finalModel || 'gemini-4-neon');
  const finalLimit = state.currentContextLimit || resolveModelContextLimit(finalModel);

  const summary = {
    conversationId,
    title: state.title || conversationId.slice(0, 12),
    mtimeMs,
    latestTsMs: latestTsVal,
    model: finalModel,
    role: finalRole,
    quotaGroup: resolveModelQuotaGroup(finalModel),
    usedTokens: state.currentContextTokens,
    contextLimit: finalLimit,
    checkpointCount: state.checkpointCount,
    checkpointStep: state.lastCheckpointStep,
    lastTurnTokens: state.lastTurnTokens,
    lastTurnInputTokens: state.lastTurnInputTokens,
    lastTurnOutputTokens: state.lastTurnOutputTokens,
    lastTurnCacheReadTokens: state.lastTurnCacheReadTokens,
    sessionTurns: state.sessionTurns,
    sessionInputTokens: state.sessionInputTokens,
    sessionOutputTokens: state.sessionOutputTokens,
    sessionCacheReadTokens: state.sessionCacheReadTokens,
    sessionToolCalls: state.sessionToolCalls,
    dailyMap: state.dailyMap,
    roleMap: state.roleMap,
    slot5mMap: prunedSlot5m,
  };

  return {
    cacheEntry: {
      mtimeMs,
      size: fileSize,
      byteOffset: startOffset + readRes.bytesReadTotal,
      leftover: readRes.leftover,
      state,
      summary,
    },
    bytesParsed: readRes.bytesReadTotal,
  };
}

function normalizeQuotaGroupEntry(rawGroup) {
  if (!rawGroup || typeof rawGroup !== 'object') return null;
  const fiveHourRemainingPct = parseQuotaPct(
    rawGroup.fiveHourRemainingPct ?? rawGroup.fiveHourPct ?? rawGroup['5hPct'] ?? rawGroup.five_hour_pct,
  );
  const weeklyRemainingPct = parseQuotaPct(
    rawGroup.weeklyRemainingPct ?? rawGroup.weeklyPct ?? rawGroup.weekly_pct,
  );
  const explicitEffective = parseQuotaPct(
    rawGroup.effectiveRemainingPct ?? rawGroup.remainingPct ?? rawGroup.effectivePct,
  );

  const candidates = [];
  if (fiveHourRemainingPct !== null) candidates.push({ kind: '5h', pct: fiveHourRemainingPct });
  if (weeklyRemainingPct !== null) candidates.push({ kind: 'weekly', pct: weeklyRemainingPct });
  if (candidates.length === 0 && explicitEffective !== null) {
    candidates.push({ kind: 'single', pct: explicitEffective });
  }
  if (candidates.length === 0) return null;

  let effectiveRemainingPct = explicitEffective;
  let bottleneck = typeof rawGroup.bottleneck === 'string' && rawGroup.bottleneck ? rawGroup.bottleneck : null;
  if (candidates.length > 0) {
    let minItem = candidates[0];
    for (let i = 1; i < candidates.length; i += 1) {
      if (candidates[i].pct < minItem.pct) minItem = candidates[i];
    }
    if (fiveHourRemainingPct !== null || weeklyRemainingPct !== null) {
      effectiveRemainingPct = minItem.pct;
      bottleneck = minItem.kind;
    } else {
      if (effectiveRemainingPct === null) effectiveRemainingPct = minItem.pct;
      if (!bottleneck || bottleneck === 'unknown') bottleneck = minItem.kind;
    }
  }

  const limitWindow =
    typeof rawGroup.limitWindow === 'string' && rawGroup.limitWindow && rawGroup.limitWindow !== 'unknown'
      ? rawGroup.limitWindow
      : fiveHourRemainingPct !== null && weeklyRemainingPct !== null
        ? 'both'
        : fiveHourRemainingPct !== null
          ? '5h'
          : weeklyRemainingPct !== null
            ? 'weekly'
            : 'single';

  const fiveHourResetAtMs = Number(rawGroup.fiveHourResetAtMs) > 0 ? Math.round(Number(rawGroup.fiveHourResetAtMs)) : 0;
  const weeklyResetAtMs = Number(rawGroup.weeklyResetAtMs) > 0 ? Math.round(Number(rawGroup.weeklyResetAtMs)) : 0;
  const resetAtMs =
    Number(rawGroup.resetAtMs) > 0
      ? Math.round(Number(rawGroup.resetAtMs))
      : bottleneck === '5h' && fiveHourResetAtMs > 0
        ? fiveHourResetAtMs
        : bottleneck === 'weekly' && weeklyResetAtMs > 0
          ? weeklyResetAtMs
          : fiveHourResetAtMs || weeklyResetAtMs || 0;

  return {
    effectiveRemainingPct,
    fiveHourRemainingPct,
    weeklyRemainingPct,
    bottleneck,
    limitWindow,
    fiveHourResetAtMs: fiveHourResetAtMs || null,
    weeklyResetAtMs: weeklyResetAtMs || null,
    resetAtMs: resetAtMs || null,
  };
}

function computeLinearDepletionEta(points, nowMs = Date.now()) {
  if (!Array.isArray(points) || points.length < 2) {
    return { etaMs: null, burnRatePctPerHour: null };
  }

  const clean = points
    .filter((p) => p && Number.isFinite(Number(p.ts)) && parseQuotaPct(p.pct) !== null)
    .map((p) => ({ ts: Number(p.ts), pct: Number(p.pct) }))
    .sort((a, b) => a.ts - b.ts);

  if (clean.length < 2) return { etaMs: null, burnRatePctPerHour: null };

  let windowStartIdx = clean.length - 1;
  for (let i = clean.length - 2; i >= 0; i -= 1) {
    if (clean[i + 1].pct - clean[i].pct > 5) {
      break;
    }
    windowStartIdx = i;
  }

  const series = clean.slice(windowStartIdx);
  if (series.length < 2) return { etaMs: null, burnRatePctPerHour: null };

  const first = series[0];
  const last = series[series.length - 1];
  const spanMs = last.ts - first.ts;
  if (spanMs < MIN_ETA_SPAN_MS) {
    return { etaMs: null, burnRatePctPerHour: null };
  }

  const n = series.length;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    sumX += series[i].ts - first.ts;
    sumY += series[i].pct;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let covXY = 0;
  let varX = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = series[i].ts - first.ts - meanX;
    const dy = series[i].pct - meanY;
    covXY += dx * dy;
    varX += dx * dx;
  }
  if (varX <= 0) return { etaMs: null, burnRatePctPerHour: null };

  const slopePctPerMs = covXY / varX;
  if (!(slopePctPerMs < -1e-9) || first.pct - last.pct < 0.5) {
    return { etaMs: null, burnRatePctPerHour: null };
  }

  const burnRatePctPerHour = Number(((-slopePctPerMs) * 3_600_000).toFixed(2));
  if (last.pct <= 0) {
    return { etaMs: 0, burnRatePctPerHour };
  }

  const msFromLastSample = last.pct / (-slopePctPerMs);
  const elapsedSinceLast = Math.max(0, nowMs - last.ts);
  const remainingEta = Math.round(msFromLastSample - elapsedSinceLast);
  if (!Number.isFinite(remainingEta) || remainingEta > MAX_ETA_MS) {
    return { etaMs: null, burnRatePctPerHour: null };
  }

  return {
    etaMs: Math.max(0, remainingEta),
    burnRatePctPerHour,
  };
}

function computePoolUsageForecast({
  remainingPct = null,
  resetAtMs = null,
  sampleEtaMs = null,
  sampleBurnRatePctPerHour = null,
  windowDurationMs = 5 * 3_600_000,
  recentTokensInWindow = 0,
  recentTokens1h = 0,
  nowMs = Date.now(),
} = {}) {
  const rem = parseQuotaPct(remainingPct);
  if (rem === null) {
    return null;
  }

  const usedPct = Number(Math.max(0, Math.min(100, 100 - rem)).toFixed(1));
  const safeWindowMs = Math.max(3_600_000, Number(windowDurationMs) || 5 * 3_600_000);
  const rawResetMs = Number(resetAtMs) || 0;
  const hasReset = rawResetMs > nowMs && rawResetMs - nowMs <= safeWindowMs * 1.15;
  const remainingWindowMs = hasReset ? Math.max(0, rawResetMs - nowMs) : null;

  if (rem <= 0) {
    return {
      remainingPct: 0,
      usedPct: 100,
      burnRatePctPerHour: Number.isFinite(Number(sampleBurnRatePctPerHour)) && Number(sampleBurnRatePctPerHour) > 0
        ? Number(Number(sampleBurnRatePctPerHour).toFixed(2))
        : null,
      etaToEmptyMs: 0,
      remainingWindowMs,
      willExhaust: true,
      projectedTotalUsedPct: 100,
      projectedRemainingPct: 0,
      projectedOverPct: 0,
      basis: 'exhausted',
    };
  }

  let ratePctPerHour = null;
  let basis = 'unknown';

  if (Number.isFinite(Number(sampleBurnRatePctPerHour)) && Number(sampleBurnRatePctPerHour) > 0.01) {
    ratePctPerHour = Number(sampleBurnRatePctPerHour);
    basis = 'samples';
  }

  if (ratePctPerHour === null && usedPct > 0 && remainingWindowMs !== null) {
    const elapsedMs = safeWindowMs - remainingWindowMs;
    const minElapsedMs = safeWindowMs >= 86_400_000 ? 30 * 60_000 : 10 * 60_000;
    if (elapsedMs >= minElapsedMs) {
      const elapsedHours = elapsedMs / 3_600_000;
      ratePctPerHour = usedPct / elapsedHours;
      basis = 'window-avg';
    }
  }

  if (ratePctPerHour === null && usedPct > 0 && recentTokens1h > 0 && recentTokensInWindow > 0) {
    const share1h = Math.max(0.05, Math.min(1, recentTokens1h / Math.max(recentTokens1h, recentTokensInWindow)));
    ratePctPerHour = usedPct * share1h;
    basis = 'token-pace';
  }

  if (ratePctPerHour === null && usedPct <= 0) {
    return {
      remainingPct: rem,
      usedPct: 0,
      burnRatePctPerHour: 0,
      etaToEmptyMs: null,
      remainingWindowMs,
      willExhaust: false,
      projectedTotalUsedPct: 0,
      projectedRemainingPct: 100,
      projectedOverPct: 0,
      basis: 'idle',
    };
  }

  if (ratePctPerHour === null || !(ratePctPerHour > 0.01)) {
    return {
      remainingPct: rem,
      usedPct,
      burnRatePctPerHour: null,
      etaToEmptyMs: null,
      remainingWindowMs,
      willExhaust: false,
      projectedTotalUsedPct: Math.round(usedPct),
      projectedRemainingPct: Math.round(rem),
      projectedOverPct: 0,
      basis: 'idle',
    };
  }

  const normalizedRate = Number(ratePctPerHour.toFixed(2));
  const rawEtaMs =
    basis === 'samples' && Number.isFinite(Number(sampleEtaMs)) && Number(sampleEtaMs) > 0
      ? Number(sampleEtaMs)
      : Math.round((rem / ratePctPerHour) * 3_600_000);
  const etaToEmptyMs = Number.isFinite(rawEtaMs) && rawEtaMs <= MAX_ETA_MS ? Math.max(0, rawEtaMs) : null;

  const evalWindowMs = remainingWindowMs !== null
    ? remainingWindowMs
    : (safeWindowMs <= 6 * 3_600_000 ? Math.max(2 * 3_600_000, safeWindowMs - 3_600_000) : safeWindowMs * 0.5);
  const additionalUsedPct = ratePctPerHour * (evalWindowMs / 3_600_000);
  const projectedTotalUsedPct = Math.min(999, Math.round(usedPct + additionalUsedPct));
  const willExhaust = projectedTotalUsedPct > 100 || (etaToEmptyMs !== null && remainingWindowMs !== null && etaToEmptyMs < remainingWindowMs);
  const projectedRemainingPct = willExhaust ? 0 : Math.max(0, 100 - projectedTotalUsedPct);
  const projectedOverPct = willExhaust ? Math.max(1, projectedTotalUsedPct - 100) : 0;

  return {
    remainingPct: rem,
    usedPct,
    burnRatePctPerHour: normalizedRate,
    etaToEmptyMs,
    remainingWindowMs,
    willExhaust,
    projectedTotalUsedPct,
    projectedRemainingPct,
    projectedOverPct,
    basis,
  };
}

function createEmptyQuotaGroupView() {
  return {
    effectiveRemainingPct: null,
    fiveHourRemainingPct: null,
    weeklyRemainingPct: null,
    bottleneck: null,
    limitWindow: null,
    fiveHourResetAtMs: null,
    weeklyResetAtMs: null,
    resetAtMs: null,
    etaMs: null,
    fiveHourEtaMs: null,
    weeklyEtaMs: null,
    burnRatePctPerHour: null,
    fiveHourForecast: null,
    weeklyForecast: null,
  };
}

function createTelemetryAggregator(options = {}) {
  const quotaSnapshotPath = resolveDefaultQuotaSnapshotPath(options.quotaSnapshotPath);
  const cacheTtlMs =
    Number.isFinite(Number(options.cacheTtlMs)) && Number(options.cacheTtlMs) >= 0
      ? Number(options.cacheTtlMs)
      : DEFAULT_CACHE_TTL_MS;
  const maxSamples =
    Number.isFinite(Number(options.maxSamples)) && Number(options.maxSamples) >= 2
      ? Math.min(200, Math.round(Number(options.maxSamples)))
      : DEFAULT_MAX_SAMPLES;
  const activeWindowMs =
    Number.isFinite(Number(options.activeWindowMs)) && Number(options.activeWindowMs) > 0
      ? Number(options.activeWindowMs)
      : DEFAULT_ACTIVE_WINDOW_MS;
  const nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();

  const fileCache = new Map();
  let fileParseCount = 0;
  let fileCacheHits = 0;
  let totalBytesParsed = 0;

  let persistedQuotaCache = null;
  let persistedQuotaMtimeMs = -1;
  let quotaVersion = 0;

  let overviewCache = null;
  const dailyCache = new Map();

  function resolveBrainDirectories() {
    if (typeof options.resolveBrainDirs === 'function') {
      const list = options.resolveBrainDirs();
      return Array.isArray(list) ? list.map((d) => path.resolve(d)) : [];
    }
    if (typeof options.brainDir === 'string' && options.brainDir.trim()) {
      return [path.resolve(options.brainDir)];
    }
    if (Array.isArray(options.brainDirs) && options.brainDirs.length > 0) {
      return options.brainDirs.map((d) => path.resolve(d));
    }
    if (Array.isArray(options.appDataDirs) && options.appDataDirs.length > 0) {
      return resolveDefaultBrainDirs(options.appDataDirs);
    }
    return resolveDefaultBrainDirs();
  }

  function loadPersistedQuota() {
    if (!existsSync(quotaSnapshotPath)) {
      persistedQuotaCache = null;
      persistedQuotaMtimeMs = -1;
      return null;
    }
    try {
      const st = statSync(quotaSnapshotPath);
      if (persistedQuotaCache && persistedQuotaMtimeMs === st.mtimeMs) {
        return persistedQuotaCache;
      }
      const raw = JSON.parse(readFileSync(quotaSnapshotPath, 'utf8'));
      if (!raw || typeof raw !== 'object' || !raw.groups || typeof raw.groups !== 'object') {
        persistedQuotaCache = null;
        persistedQuotaMtimeMs = st.mtimeMs;
        return null;
      }
      const normalizedGroups = {};
      let validGroups = 0;
      for (const [gKey, gVal] of Object.entries(raw.groups)) {
        const norm = normalizeQuotaGroupEntry(gVal);
        if (norm) {
          normalizedGroups[gKey] = norm;
          validGroups += 1;
        }
      }
      if (validGroups === 0) {
        persistedQuotaCache = null;
        persistedQuotaMtimeMs = st.mtimeMs;
        return null;
      }
      const cleanSamples = Array.isArray(raw.samples)
        ? raw.samples
            .filter((s) => s && typeof s === 'object' && Number.isFinite(Number(s.ts)))
            .map((s) => ({
              ts: Math.round(Number(s.ts)),
              group: String(s.group || 'gemini'),
              fiveHourPct: parseQuotaPct(s.fiveHourPct),
              weeklyPct: parseQuotaPct(s.weeklyPct),
              effectivePct: parseQuotaPct(s.effectivePct),
            }))
            .filter((s) => s.fiveHourPct !== null || s.weeklyPct !== null || s.effectivePct !== null)
            .slice(-maxSamples)
        : [];
      persistedQuotaCache = {
        schemaVersion: 1,
        observedAtMs: Number(raw.observedAtMs) > 0 ? Math.round(Number(raw.observedAtMs)) : Math.round(st.mtimeMs),
        planTier: normalizePlanTier(raw.planTier || ''),
        aiCredits: Number.isFinite(Number(raw.aiCredits)) && raw.aiCredits !== null ? Number(raw.aiCredits) : null,
        source: String(raw.source || 'persisted'),
        groups: normalizedGroups,
        samples: cleanSamples,
      };
      persistedQuotaMtimeMs = st.mtimeMs;
      return persistedQuotaCache;
    } catch {
      return persistedQuotaCache;
    }
  }

  function saveQuotaSnapshot(rawPayload, nowMs = nowFn()) {
    const existing = loadPersistedQuota();

    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
      return {
        ok: false,
        ignored: true,
        preservedExisting: Boolean(existing),
        error: '配额快照必须是有效 JSON 对象',
        quota: buildQuotaView(existing, 'gemini', nowMs),
      };
    }

    let payload = rawPayload;
    if (typeof rawPayload.rawText === 'string' && rawPayload.rawText.trim()) {
      const parsedFromText = parseQuotaPanelSnapshot(rawPayload.rawText, nowMs);
      if (parsedFromText) {
        payload = { ...parsedFromText, ...rawPayload, groups: { ...(parsedFromText.groups || {}), ...(rawPayload.groups || {}) } };
      }
    }

    const incomingGroups = {};
    if (payload.groups && typeof payload.groups === 'object' && !Array.isArray(payload.groups)) {
      for (const [rawKey, rawVal] of Object.entries(payload.groups)) {
        const gKey = ['gemini', 'claude_gpt', 'orchestrator', 'default'].includes(rawKey)
          ? rawKey
          : resolveModelQuotaGroup(rawKey);
        const norm = normalizeQuotaGroupEntry(rawVal);
        if (norm) incomingGroups[gKey] = norm;
      }
    } else {
      const flatNorm = normalizeQuotaGroupEntry(payload);
      if (flatNorm) {
        const gKey = payload.group
          ? (['gemini', 'claude_gpt', 'orchestrator', 'default'].includes(String(payload.group))
              ? String(payload.group)
              : resolveModelQuotaGroup(String(payload.group)))
          : 'gemini';
        incomingGroups[gKey] = flatNorm;
      }
    }

    const incomingKeys = Object.keys(incomingGroups);
    if (incomingKeys.length === 0) {
      return {
        ok: false,
        ignored: true,
        preservedExisting: Boolean(existing),
        error: '配额快照不含有效百分比数据，已拦截以防覆盖已有快照',
        quota: buildQuotaView(existing, 'gemini', nowMs),
      };
    }

    const observedAtMs =
      Number.isFinite(Number(payload.observedAtMs)) && Number(payload.observedAtMs) > 0
        ? Math.round(Number(payload.observedAtMs))
        : Math.round(nowMs);

    const incomingPlan = normalizePlanTier(payload.planTier || '');
    const mergedPlanTier = incomingPlan !== 'unknown' ? incomingPlan : (existing?.planTier || 'unknown');

    const incomingCredits =
      payload.aiCredits !== null && payload.aiCredits !== undefined && payload.aiCredits !== '' && Number.isFinite(Number(payload.aiCredits))
        ? Number(payload.aiCredits)
        : null;
    const mergedCredits = incomingCredits !== null ? incomingCredits : (existing?.aiCredits ?? null);

    const mergedGroups = { ...(existing?.groups || {}) };
    const nextSamples = [...(existing?.samples || [])];

    for (let i = 0; i < incomingKeys.length; i += 1) {
      const gKey = incomingKeys[i];
      const nextG = incomingGroups[gKey];
      const prevG = mergedGroups[gKey] || null;
      const combined = normalizeQuotaGroupEntry({
        fiveHourRemainingPct: nextG.fiveHourRemainingPct ?? prevG?.fiveHourRemainingPct ?? null,
        weeklyRemainingPct: nextG.weeklyRemainingPct ?? prevG?.weeklyRemainingPct ?? null,
        effectiveRemainingPct:
          nextG.fiveHourRemainingPct !== null || nextG.weeklyRemainingPct !== null
            ? undefined
            : nextG.effectiveRemainingPct,
        fiveHourResetAtMs: nextG.fiveHourResetAtMs ?? prevG?.fiveHourResetAtMs ?? null,
        weeklyResetAtMs: nextG.weeklyResetAtMs ?? prevG?.weeklyResetAtMs ?? null,
        resetAtMs: nextG.resetAtMs ?? prevG?.resetAtMs ?? null,
      });
      mergedGroups[gKey] = combined || nextG;

      const sampleEntry = {
        ts: observedAtMs,
        group: gKey,
        fiveHourPct: mergedGroups[gKey].fiveHourRemainingPct,
        weeklyPct: mergedGroups[gKey].weeklyRemainingPct,
        effectivePct: mergedGroups[gKey].effectiveRemainingPct,
      };
      const prevSameIdx = (() => {
        for (let j = nextSamples.length - 1; j >= 0; j -= 1) {
          if (nextSamples[j].group === gKey) return j;
        }
        return -1;
      })();
      if (prevSameIdx >= 0) {
        const prevSample = nextSamples[prevSameIdx];
        const isDuplicateBurst =
          Math.abs(sampleEntry.ts - prevSample.ts) < 5_000 &&
          prevSample.fiveHourPct === sampleEntry.fiveHourPct &&
          prevSample.weeklyPct === sampleEntry.weeklyPct &&
          prevSample.effectivePct === sampleEntry.effectivePct;
        if (isDuplicateBurst) {
          nextSamples[prevSameIdx] = sampleEntry;
        } else {
          nextSamples.push(sampleEntry);
        }
      } else {
        nextSamples.push(sampleEntry);
      }
    }

    const trimmedSamples = nextSamples.slice(-maxSamples);
    const doc = {
      schemaVersion: 1,
      observedAtMs,
      planTier: mergedPlanTier,
      aiCredits: mergedCredits,
      source: String(payload.source || 'dom-panel').slice(0, 32),
      groups: mergedGroups,
      samples: trimmedSamples,
    };

    const dir = path.dirname(quotaSnapshotPath);
    mkdirSync(dir, { recursive: true });
    const tmpPath = `${quotaSnapshotPath}.${process.pid}.${Date.now()}.tmp`;
    const serialized = `${JSON.stringify(doc, null, 2)}\n`;
    writeFileSync(tmpPath, serialized, 'utf8');
    let renamed = false;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        renameSync(tmpPath, quotaSnapshotPath);
        renamed = true;
        break;
      } catch (err) {
        if ((err?.code !== 'EPERM' && err?.code !== 'EBUSY') || attempt === 3) {
          try { writeFileSync(quotaSnapshotPath, serialized, 'utf8'); renamed = true; } catch { throw err; }
          try { unlinkSync(tmpPath); } catch {}
          break;
        }
      }
    }
    if (!renamed) renameSync(tmpPath, quotaSnapshotPath);

    try {
      persistedQuotaMtimeMs = statSync(quotaSnapshotPath).mtimeMs;
    } catch {
      persistedQuotaMtimeMs = Date.now();
    }
    persistedQuotaCache = doc;
    quotaVersion += 1;
    overviewCache = null;
    dailyCache.clear();

    return {
      ok: true,
      saved: true,
      sampleCount: trimmedSamples.length,
      quota: buildQuotaView(doc, incomingKeys.includes('gemini') ? 'gemini' : incomingKeys[0], nowMs),
    };
  }

  function buildQuotaView(persisted, activeGroup = 'gemini', nowMs = nowFn(), velocity = null) {
    const safeActiveGroup = QUOTA_GROUPS.includes(activeGroup) ? activeGroup : 'gemini';
    const groupsOut = {
      gemini: createEmptyQuotaGroupView(),
      claude_gpt: createEmptyQuotaGroupView(),
      orchestrator: createEmptyQuotaGroupView(),
    };

    if (!persisted || !persisted.groups || Object.keys(persisted.groups).length === 0) {
      return {
        synced: false,
        stale: false,
        planTier: 'unknown',
        aiCredits: null,
        activeGroup: safeActiveGroup,
        effectiveRemainingPct: null,
        fiveHourRemainingPct: null,
        weeklyRemainingPct: null,
        bottleneck: null,
        limitWindow: null,
        fiveHourResetAtMs: null,
        weeklyResetAtMs: null,
        resetAtMs: null,
        etaMs: null,
        fiveHourEtaMs: null,
        weeklyEtaMs: null,
        burnRatePctPerHour: null,
        fiveHourForecast: null,
        weeklyForecast: null,
        status: 'unsynced',
        state: 'unsynced',
        observedAtMs: null,
        observedAt: null,
        source: 'none',
        sampleCount: 0,
        groups: groupsOut,
      };
    }

    const samples = Array.isArray(persisted.samples) ? persisted.samples : [];
    const velTokens1h = Number(velocity?.tokensLast1h) || 0;
    const velTokens5h = Number(velocity?.tokensLast5h) || 0;
    const velTokens7d = Number(velocity?.tokensLast7d) || 0;
    const buildGroupWithEta = (gKey, rawEntry) => {
      if (!rawEntry) return createEmptyQuotaGroupView();
      const gSamples = samples.filter((s) => s.group === gKey);
      const fiveHourEta = computeLinearDepletionEta(
        gSamples.filter((s) => s.fiveHourPct !== null).map((s) => ({ ts: s.ts, pct: s.fiveHourPct })),
        nowMs,
      );
      const weeklyEta = computeLinearDepletionEta(
        gSamples.filter((s) => s.weeklyPct !== null).map((s) => ({ ts: s.ts, pct: s.weeklyPct })),
        nowMs,
      );
      const effEta = computeLinearDepletionEta(
        gSamples.filter((s) => s.effectivePct !== null).map((s) => ({ ts: s.ts, pct: s.effectivePct })),
        nowMs,
      );

      const effFiveHourResetAtMs = rawEntry.fiveHourResetAtMs || (rawEntry.bottleneck === '5h' ? rawEntry.resetAtMs : null);
      const effWeeklyResetAtMs = rawEntry.weeklyResetAtMs || (rawEntry.bottleneck === 'weekly' ? rawEntry.resetAtMs : null);

      const fiveHourForecast = computePoolUsageForecast({
        remainingPct: rawEntry.fiveHourRemainingPct,
        resetAtMs: effFiveHourResetAtMs,
        sampleEtaMs: fiveHourEta.etaMs,
        sampleBurnRatePctPerHour: fiveHourEta.burnRatePctPerHour,
        windowDurationMs: 5 * 3_600_000,
        recentTokensInWindow: velTokens5h,
        recentTokens1h: velTokens1h,
        nowMs,
      });
      const weeklyForecast = computePoolUsageForecast({
        remainingPct: rawEntry.weeklyRemainingPct,
        resetAtMs: effWeeklyResetAtMs,
        sampleEtaMs: weeklyEta.etaMs,
        sampleBurnRatePctPerHour: weeklyEta.burnRatePctPerHour,
        windowDurationMs: 7 * 86_400_000,
        recentTokensInWindow: velTokens7d,
        recentTokens1h: velTokens1h,
        nowMs,
      });

      let chosenEtaMs = null;
      let chosenBurnRate = null;
      if (rawEntry.bottleneck === '5h' && fiveHourEta.etaMs !== null) {
        chosenEtaMs = fiveHourEta.etaMs;
        chosenBurnRate = fiveHourEta.burnRatePctPerHour;
      } else if (rawEntry.bottleneck === 'weekly' && weeklyEta.etaMs !== null) {
        chosenEtaMs = weeklyEta.etaMs;
        chosenBurnRate = weeklyEta.burnRatePctPerHour;
      } else if (fiveHourEta.etaMs !== null && weeklyEta.etaMs !== null) {
        if (fiveHourEta.etaMs <= weeklyEta.etaMs) {
          chosenEtaMs = fiveHourEta.etaMs;
          chosenBurnRate = fiveHourEta.burnRatePctPerHour;
        } else {
          chosenEtaMs = weeklyEta.etaMs;
          chosenBurnRate = weeklyEta.burnRatePctPerHour;
        }
      } else if (fiveHourEta.etaMs !== null) {
        chosenEtaMs = fiveHourEta.etaMs;
        chosenBurnRate = fiveHourEta.burnRatePctPerHour;
      } else if (weeklyEta.etaMs !== null) {
        chosenEtaMs = weeklyEta.etaMs;
        chosenBurnRate = weeklyEta.burnRatePctPerHour;
      } else if (effEta.etaMs !== null) {
        chosenEtaMs = effEta.etaMs;
        chosenBurnRate = effEta.burnRatePctPerHour;
      }

      return {
        effectiveRemainingPct: rawEntry.effectiveRemainingPct,
        fiveHourRemainingPct: rawEntry.fiveHourRemainingPct,
        weeklyRemainingPct: rawEntry.weeklyRemainingPct,
        bottleneck: rawEntry.bottleneck,
        limitWindow: rawEntry.limitWindow,
        fiveHourResetAtMs: rawEntry.fiveHourResetAtMs,
        weeklyResetAtMs: rawEntry.weeklyResetAtMs,
        resetAtMs: rawEntry.resetAtMs,
        etaMs: chosenEtaMs,
        fiveHourEtaMs: fiveHourEta.etaMs ?? fiveHourForecast?.etaToEmptyMs ?? null,
        weeklyEtaMs: weeklyEta.etaMs ?? weeklyForecast?.etaToEmptyMs ?? null,
        burnRatePctPerHour: chosenBurnRate ?? fiveHourForecast?.burnRatePctPerHour ?? weeklyForecast?.burnRatePctPerHour ?? null,
        fiveHourForecast,
        weeklyForecast,
      };
    };

    for (const gKey of QUOTA_GROUPS) {
      if (persisted.groups[gKey]) {
        groupsOut[gKey] = buildGroupWithEta(gKey, persisted.groups[gKey]);
      }
    }
    const defaultView = persisted.groups.default ? buildGroupWithEta('default', persisted.groups.default) : null;
    if (defaultView) {
      groupsOut.default = defaultView;
    }

    const activeView =
      (persisted.groups[safeActiveGroup] ? groupsOut[safeActiveGroup] : null) ||
      defaultView ||
      QUOTA_GROUPS.map((k) => (persisted.groups[k] ? groupsOut[k] : null)).find(Boolean) ||
      createEmptyQuotaGroupView();

    const observedAtMs = Number(persisted.observedAtMs) || 0;
    const resetPassed = Boolean(activeView.resetAtMs && nowMs >= activeView.resetAtMs);
    const stale = Boolean((observedAtMs > 0 && nowMs - observedAtMs > STALE_QUOTA_THRESHOLD_MS) || resetPassed);

    let status = 'unsynced';
    if (activeView.effectiveRemainingPct !== null) {
      if (activeView.effectiveRemainingPct <= 0) status = 'exhausted';
      else if (activeView.effectiveRemainingPct <= 20) status = 'low';
      else status = 'ok';
    }

    return {
      synced: activeView.effectiveRemainingPct !== null,
      stale,
      planTier: persisted.planTier || 'unknown',
      aiCredits: persisted.aiCredits ?? null,
      activeGroup: safeActiveGroup,
      effectiveRemainingPct: activeView.effectiveRemainingPct,
      fiveHourRemainingPct: activeView.fiveHourRemainingPct,
      weeklyRemainingPct: activeView.weeklyRemainingPct,
      bottleneck: activeView.bottleneck,
      limitWindow: activeView.limitWindow,
      fiveHourResetAtMs: activeView.fiveHourResetAtMs,
      weeklyResetAtMs: activeView.weeklyResetAtMs,
      resetAtMs: activeView.resetAtMs,
      etaMs: activeView.etaMs,
      fiveHourEtaMs: activeView.fiveHourEtaMs,
      weeklyEtaMs: activeView.weeklyEtaMs,
      burnRatePctPerHour: activeView.burnRatePctPerHour,
      fiveHourForecast: activeView.fiveHourForecast,
      weeklyForecast: activeView.weeklyForecast,
      status,
      state: status,
      observedAtMs: observedAtMs || null,
      observedAt: observedAtMs ? new Date(observedAtMs).toISOString() : null,
      source: persisted.source || 'persisted',
      sampleCount: samples.length,
      groups: groupsOut,
    };
  }

  function listTranscriptEntries() {
    const brainDirs = resolveBrainDirectories();
    const out = [];
    for (let b = 0; b < brainDirs.length; b += 1) {
      const brainDir = brainDirs[b];
      let entries;
      try {
        entries = readdirSync(brainDir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (let i = 0; i < entries.length; i += 1) {
        const ent = entries[i];
        if (!ent.isDirectory()) continue;
        const convDir = path.join(brainDir, ent.name);
        const candidates = [
          path.join(convDir, '.system_generated', 'logs', 'transcript_full.jsonl'),
          path.join(convDir, '.system_generated', 'logs', 'transcript.jsonl'),
          path.join(convDir, 'transcript_full.jsonl'),
          path.join(convDir, 'transcript.jsonl'),
        ];
        let logPath = '';
        for (const cand of candidates) {
          if (existsSync(cand)) {
            logPath = cand;
            break;
          }
        }
        if (!logPath) continue;
        out.push({ conversationId: ent.name, logPath });
      }
    }
    return out;
  }

  function scanSessions() {
    const entries = listTranscriptEntries();
    const seenPaths = new Set();
    const sessions = [];

    for (let i = 0; i < entries.length; i += 1) {
      const { conversationId, logPath } = entries[i];

      let st;
      try {
        st = statSync(logPath);
        if (!st.isFile() || st.size === 0) continue;
      } catch {
        continue;
      }

      seenPaths.add(logPath);
      const cached = fileCache.get(logPath);
      if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
        fileCacheHits += 1;
        sessions.push(cached.summary);
        continue;
      }

      try {
        const { cacheEntry, bytesParsed } = parseTranscriptIncremental(logPath, conversationId, st.mtimeMs, st.size, cached);
        fileParseCount += 1;
        totalBytesParsed += bytesParsed;
        fileCache.set(logPath, cacheEntry);
        sessions.push(cacheEntry.summary);
      } catch {}
    }

    for (const cachedPath of fileCache.keys()) {
      if (!seenPaths.has(cachedPath)) {
        fileCache.delete(cachedPath);
      }
    }
    if (fileCache.size > MAX_FILE_CACHE_ENTRIES) {
      const excess = fileCache.size - MAX_FILE_CACHE_ENTRIES;
      let removed = 0;
      for (const key of fileCache.keys()) {
        fileCache.delete(key);
        removed += 1;
        if (removed >= excess) break;
      }
    }

    return sessions;
  }

  function aggregateSessions(sessions, nowMs, preferredConversationId = '') {
    const todayDate = startOfLocalDay(nowMs);
    const todayKey = formatLocalDateKey(nowMs);

    const weekKeys = new Set();
    for (let d = 0; d < 7; d += 1) {
      const dt = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - d);
      weekKeys.add(formatLocalDateKey(dt.getTime()));
    }

    const dailyTotals = {};
    const ensureDailyTotal = (dateKey) => {
      if (!dailyTotals[dateKey]) {
        dailyTotals[dateKey] = {
          turns: 0,
          sessions: 0,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          toolCalls: 0,
          roles: { neon: 0, hydrogen: 0, carbon: 0, claude: 0, gpt: 0 },
        };
      }
      return dailyTotals[dateKey];
    };

    const roleAgg = {};
    for (const r of ROLE_ORDER) {
      roleAgg[r] = {
        role: r,
        label: ROLE_LABELS[r],
        turns: 0,
        weeklyTurns: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        totalTokens: 0,
        weeklyTokens: 0,
        toolCalls: 0,
        toolCounts: {},
      };
    }

    let currentSession = null;
    const cleanPreferred = String(preferredConversationId || '').trim();
    const globalSlot5m = new Map();
    const nowSlot5m = Math.floor(nowMs / 300_000);
    const min7dSlot5m = nowSlot5m - Math.ceil((7 * 86_400_000) / 300_000);

    for (let i = 0; i < sessions.length; i += 1) {
      const s = sessions[i];
      if (s.slot5mMap && typeof s.slot5mMap === 'object') {
        for (const [sk, sv] of Object.entries(s.slot5mMap)) {
          const slotIdx = Number(sk);
          if (!Number.isFinite(slotIdx) || slotIdx < min7dSlot5m || slotIdx > nowSlot5m + 1) continue;
          const prev = globalSlot5m.get(slotIdx);
          if (prev) {
            prev.tokens += sv.tokens || 0;
            prev.turns += sv.turns || 0;
          } else {
            globalSlot5m.set(slotIdx, { tokens: sv.tokens || 0, turns: sv.turns || 0 });
          }
        }
      }
      if (cleanPreferred && s.conversationId === cleanPreferred) {
        currentSession = s;
      } else if (!cleanPreferred) {
        if (!currentSession || s.latestTsMs > currentSession.latestTsMs) {
          currentSession = s;
        }
      }

      for (const [dateKey, dVal] of Object.entries(s.dailyMap)) {
        const bucket = ensureDailyTotal(dateKey);
        bucket.turns += dVal.turns;
        bucket.sessions += 1;
        bucket.inputTokens += dVal.inputTokens;
        bucket.outputTokens += dVal.outputTokens;
        bucket.cacheReadTokens += dVal.cacheReadTokens;
        bucket.toolCalls += dVal.toolCalls;
        for (const r of ROLE_ORDER) {
          bucket.roles[r] += dVal.roles[r] || 0;
        }
      }

      for (const [rKey, rVal] of Object.entries(s.roleMap)) {
        const target = roleAgg[rKey] || roleAgg.neon;
        target.turns += rVal.turns;
        target.inputTokens += rVal.inputTokens;
        target.outputTokens += rVal.outputTokens;
        target.cacheReadTokens += rVal.cacheReadTokens;
        target.totalTokens += rVal.inputTokens + rVal.cacheReadTokens + rVal.outputTokens;
        target.toolCalls += rVal.toolCalls;
        for (const [tName, tCnt] of Object.entries(rVal.toolCounts)) {
          target.toolCounts[tName] = (target.toolCounts[tName] || 0) + tCnt;
        }
        for (const [dKey, dStats] of Object.entries(rVal.daily)) {
          if (weekKeys.has(dKey)) {
            target.weeklyTurns += dStats.turns;
            target.weeklyTokens += dStats.totalTokens;
          }
        }
      }
    }

    if (!currentSession && sessions.length > 0) {
      currentSession = sessions.reduce((best, item) => (!best || item.latestTsMs > best.latestTsMs ? item : best), null);
    }

    const buildDayRow = (dateKey) => {
      const d = dailyTotals[dateKey] || {
        turns: 0,
        sessions: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        toolCalls: 0,
        roles: { neon: 0, hydrogen: 0, carbon: 0, claude: 0, gpt: 0 },
      };
      const totalInput = d.inputTokens + d.cacheReadTokens;
      const totalTokens = totalInput + d.outputTokens;
      const cacheHitRate = roundRatio(d.cacheReadTokens, totalInput, 4);
      const savedRatio = roundRatio(d.cacheReadTokens, totalTokens, 4);
      return {
        date: dateKey,
        turns: d.turns,
        sessions: d.sessions,
        inputTokens: d.inputTokens,
        outputTokens: d.outputTokens,
        cacheReadTokens: d.cacheReadTokens,
        totalTokens,
        cacheHitRate,
        cacheHitPct: Math.round(cacheHitRate * 100),
        savedRatio,
        savedPct: Math.round(savedRatio * 100),
        toolCalls: d.toolCalls,
        roles: { ...d.roles },
      };
    };

    const todayRow = buildDayRow(todayKey);

    const daily30d = [];
    for (let offset = 29; offset >= 0; offset -= 1) {
      const dt = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - offset);
      daily30d.push(buildDayRow(formatLocalDateKey(dt.getTime())));
    }

    const heatmapDays = 18 * 7;
    const rawCells = [];
    let maxDailyTokens = 0;
    let heatmapTotalTokens = 0;
    let heatmapTotalTurns = 0;
    let activeDays = 0;
    for (let offset = heatmapDays - 1; offset >= 0; offset -= 1) {
      const idx = heatmapDays - 1 - offset;
      const dt = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - offset);
      const key = formatLocalDateKey(dt.getTime());
      const row = buildDayRow(key);
      if (row.totalTokens > maxDailyTokens) maxDailyTokens = row.totalTokens;
      heatmapTotalTokens += row.totalTokens;
      heatmapTotalTurns += row.turns;
      if (row.totalTokens > 0 || row.turns > 0) activeDays += 1;
      rawCells.push({
        date: key,
        dayOfWeek: dt.getDay(),
        weekIndex: Math.floor(idx / 7),
        turns: row.turns,
        sessions: row.sessions,
        inputTokens: row.inputTokens,
        outputTokens: row.outputTokens,
        cacheReadTokens: row.cacheReadTokens,
        totalTokens: row.totalTokens,
        cacheHitRate: row.cacheHitRate,
        cacheHitPct: row.cacheHitPct,
      });
    }

    let longestStreakDays = 0;
    let runningStreak = 0;
    const cells = rawCells.map((cell) => {
      const active = cell.totalTokens > 0 || cell.turns > 0;
      if (active) {
        runningStreak += 1;
        if (runningStreak > longestStreakDays) longestStreakDays = runningStreak;
      } else {
        runningStreak = 0;
      }
      let level = 0;
      if (active) {
        const ratio = maxDailyTokens > 0 ? cell.totalTokens / maxDailyTokens : 1;
        if (ratio >= 0.75) level = 4;
        else if (ratio >= 0.45) level = 3;
        else if (ratio >= 0.15) level = 2;
        else level = 1;
      }
      return { ...cell, level };
    });

    let currentStreakDays = 0;
    for (let i = cells.length - 1; i >= 0; i -= 1) {
      if (cells[i].level > 0) {
        currentStreakDays += 1;
      } else if (i === cells.length - 1) {
        continue;
      } else {
        break;
      }
    }

    const weekGrid = [];
    for (let w = 0; w < 18; w += 1) {
      weekGrid.push(cells.slice(w * 7, w * 7 + 7));
    }

    const heatmap18w = {
      weekCount: 18,
      dayCount: heatmapDays,
      weeks: weekGrid,
      days: cells,
      startDate: cells[0]?.date || todayKey,
      endDate: cells[cells.length - 1]?.date || todayKey,
      activeDays,
      currentStreakDays,
      longestStreakDays,
      maxDailyTokens,
      totalTokens: heatmapTotalTokens,
      totalTurns: heatmapTotalTurns,
      cells,
    };

    const totalRoleTokens = ROLE_ORDER.reduce((sum, r) => sum + roleAgg[r].totalTokens, 0);
    const totalRoleTurns = ROLE_ORDER.reduce((sum, r) => sum + roleAgg[r].turns, 0);
    const hasWeeklyActivity = ROLE_ORDER.some((r) => roleAgg[r].weeklyTokens > 0 || roleAgg[r].weeklyTurns > 0);

    let mvpRole = null;
    if (totalRoleTurns > 0 || totalRoleTokens > 0) {
      let best = null;
      for (const r of ROLE_ORDER) {
        const item = roleAgg[r];
        const primaryScore = hasWeeklyActivity ? item.weeklyTokens : item.totalTokens;
        const secondaryScore = hasWeeklyActivity ? item.weeklyTurns : item.turns;
        if (primaryScore === 0 && secondaryScore === 0) continue;
        if (
          !best ||
          primaryScore > best.primaryScore ||
          (primaryScore === best.primaryScore && secondaryScore > best.secondaryScore)
        ) {
          best = { role: r, primaryScore, secondaryScore };
        }
      }
      mvpRole = best ? best.role : null;
    }

    const roleItems = ROLE_ORDER.map((r) => {
      const item = roleAgg[r];
      const topTools = Object.entries(item.toolCounts)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 5)
        .map(([name, count]) => ({ name, count }));
      const totalIn = item.inputTokens + item.cacheReadTokens;
      const cacheHitRate = roundRatio(item.cacheReadTokens, totalIn, 4);
      const tokenShare = roundRatio(item.totalTokens, totalRoleTokens, 4);
      const turnShare = roundRatio(item.turns, totalRoleTurns, 4);
      return {
        role: item.role,
        label: item.label,
        turns: item.turns,
        weeklyTurns: item.weeklyTurns,
        inputTokens: item.inputTokens,
        outputTokens: item.outputTokens,
        cacheReadTokens: item.cacheReadTokens,
        totalTokens: item.totalTokens,
        tokens: item.totalTokens,
        weeklyTokens: item.weeklyTokens,
        tokenShare,
        tokenSharePct: Math.round(tokenShare * 100),
        sharePct: Math.round(tokenShare * 100),
        turnShare,
        cacheHitRate,
        cacheHitPct: Math.round(cacheHitRate * 100),
        toolCalls: item.toolCalls,
        topTools,
        favoriteTool: topTools[0]?.name || '',
        isMvp: item.role === mvpRole,
      };
    }).sort((a, b) => b.totalTokens - a.totalTokens || b.turns - a.turns);

    const roleByKey = Object.fromEntries(roleItems.map((it) => [it.role, it]));
    const roles = {
      mvpRole,
      mvpWindowDays: 7,
      totalTurns: totalRoleTurns,
      totalTokens: totalRoleTokens,
      items: roleItems,
      ...roleByKey,
    };

    const current = (() => {
      if (!currentSession) {
        return {
          conversationId: '',
          title: '',
          active: false,
          model: '',
          role: 'neon',
          quotaGroup: 'gemini',
          usedTokens: 0,
          contextTokens: 0,
          contextLimit: resolveModelContextLimit(''),
          contextRatio: 0,
          contextPct: 0,
          nearCompact: false,
          checkpointCount: 0,
          checkpointStep: 0,
          lastTurnTokens: 0,
          lastTurnInputTokens: 0,
          lastTurnOutputTokens: 0,
          lastTurnCacheReadTokens: 0,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          sessionInputTokens: 0,
          sessionOutputTokens: 0,
          sessionCacheReadTokens: 0,
          sessionTotalTokens: 0,
          sessionTurns: 0,
          cacheHitRate: 0,
          cacheHitPct: 0,
          savedRatio: 0,
          savedPct: 0,
          updatedAt: '',
        };
      }
      const s = currentSession;
      const contextRatio = roundRatio(s.usedTokens, s.contextLimit, 4);
      const contextPct = Math.round(contextRatio * 100);
      const sTotalIn = s.sessionInputTokens + s.sessionCacheReadTokens;
      const sTotal = sTotalIn + s.sessionOutputTokens;
      const cacheHitRate = roundRatio(s.sessionCacheReadTokens, sTotalIn, 4);
      const savedRatio = roundRatio(s.sessionCacheReadTokens, sTotal, 4);
      const ageMs = Math.max(0, nowMs - s.latestTsMs);
      return {
        conversationId: s.conversationId,
        title: s.title,
        active: ageMs <= activeWindowMs,
        model: s.model,
        role: s.role,
        quotaGroup: s.quotaGroup,
        usedTokens: s.usedTokens,
        contextTokens: s.usedTokens,
        contextLimit: s.contextLimit,
        contextRatio,
        contextPct,
        nearCompact: contextRatio >= 0.85,
        checkpointCount: s.checkpointCount,
        checkpointStep: s.checkpointStep,
        lastTurnTokens: s.lastTurnTokens,
        lastTurnInputTokens: s.lastTurnInputTokens,
        lastTurnOutputTokens: s.lastTurnOutputTokens,
        lastTurnCacheReadTokens: s.lastTurnCacheReadTokens,
        inputTokens: s.sessionInputTokens,
        outputTokens: s.sessionOutputTokens,
        cacheReadTokens: s.sessionCacheReadTokens,
        sessionInputTokens: s.sessionInputTokens,
        sessionOutputTokens: s.sessionOutputTokens,
        sessionCacheReadTokens: s.sessionCacheReadTokens,
        sessionTotalTokens: sTotal,
        sessionTurns: s.sessionTurns,
        cacheHitRate,
        cacheHitPct: Math.round(cacheHitRate * 100),
        savedRatio,
        savedPct: Math.round(savedRatio * 100),
        updatedAt: new Date(s.latestTsMs).toISOString(),
      };
    })();

    const topSessions = sessions
      .map((s) => {
        const sTotalIn = s.sessionInputTokens + s.sessionCacheReadTokens;
        const totalTokens = sTotalIn + s.sessionOutputTokens;
        const contextRatio = roundRatio(s.usedTokens, s.contextLimit, 4);
        const cacheHitRate = roundRatio(s.sessionCacheReadTokens, sTotalIn, 4);
        return {
          conversationId: s.conversationId,
          title: s.title,
          model: s.model,
          role: s.role,
          turns: s.sessionTurns,
          usedTokens: s.usedTokens,
          contextLimit: s.contextLimit,
          contextRatio,
          contextPct: Math.round(contextRatio * 100),
          checkpointCount: s.checkpointCount,
          inputTokens: s.sessionInputTokens,
          outputTokens: s.sessionOutputTokens,
          cacheReadTokens: s.sessionCacheReadTokens,
          totalTokens,
          cacheHitRate,
          cacheHitPct: Math.round(cacheHitRate * 100),
          updatedAt: new Date(s.latestTsMs).toISOString(),
          _latestTsMs: s.latestTsMs,
        };
      })
      .sort((a, b) => b.totalTokens - a.totalTokens || b.usedTokens - a.usedTokens || b._latestTsMs - a._latestTsMs)
      .slice(0, 10)
      .map(({ _latestTsMs, ...rest }) => rest);

    const pad2 = (n) => String(n).padStart(2, '0');
    const formatClockHm = (tsMs) => {
      const d = new Date(tsMs);
      return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    };
    let tokensLast1h = 0;
    let tokensLast5h = 0;
    let tokensLast24h = 0;
    let tokensLast7d = 0;
    for (const [slotIdx, val] of globalSlot5m.entries()) {
      const ageSlots = nowSlot5m - slotIdx;
      if (ageSlots < 0) continue;
      tokensLast7d += val.tokens;
      if (ageSlots < 288) tokensLast24h += val.tokens;
      if (ageSlots < 60) tokensLast5h += val.tokens;
      if (ageSlots < 12) tokensLast1h += val.tokens;
    }

    const buildVelocitySeries = (bucketSlots, pointCount) => {
      const bucketMinutes = bucketSlots * 5;
      const out = [];
      let peakTokPerMin = 0;
      let sumActiveRate = 0;
      let activeBuckets = 0;
      for (let i = pointCount - 1; i >= 0; i -= 1) {
        const endSlot = nowSlot5m - i * bucketSlots;
        const startSlot = endSlot - bucketSlots + 1;
        let tok = 0;
        let trn = 0;
        for (let sIdx = startSlot; sIdx <= endSlot; sIdx += 1) {
          const hit = globalSlot5m.get(sIdx);
          if (hit) {
            tok += hit.tokens;
            trn += hit.turns;
          }
        }
        const rate = Math.round(tok / bucketMinutes);
        if (rate > peakTokPerMin) peakTokPerMin = rate;
        if (rate > 0) {
          sumActiveRate += rate;
          activeBuckets += 1;
        }
        const endTs = (endSlot + 1) * 300_000;
        out.push({
          ts: endTs,
          label: formatClockHm(endTs),
          tokens: tok,
          turns: trn,
          tokPerMin: rate,
        });
      }
      return {
        bucketMinutes,
        windowMinutes: bucketMinutes * pointCount,
        series: out,
        peakTokPerMin,
        avgTokPerMin: activeBuckets > 0 ? Math.round(sumActiveRate / activeBuckets) : 0,
        activeBuckets,
      };
    };

    let velWindow = buildVelocitySeries(1, 24);
    if (velWindow.activeBuckets === 0 && tokensLast24h > 0) {
      velWindow = buildVelocitySeries(6, 24);
    }
    let last15mTokens = 0;
    for (let sIdx = nowSlot5m - 2; sIdx <= nowSlot5m; sIdx += 1) {
      const hit = globalSlot5m.get(sIdx);
      if (hit) last15mTokens += hit.tokens;
    }
    let currentTokPerMin = Math.round(last15mTokens / 15);
    if (currentTokPerMin === 0 && velWindow.series.length > 0) {
      for (let i = velWindow.series.length - 1; i >= 0; i -= 1) {
        if (velWindow.series[i].tokPerMin > 0) {
          currentTokPerMin = velWindow.series[i].tokPerMin;
          break;
        }
      }
    }

    const velocity = {
      bucketMinutes: velWindow.bucketMinutes,
      windowMinutes: velWindow.windowMinutes,
      currentTokPerMin,
      peakTokPerMin: velWindow.peakTokPerMin,
      avgTokPerMin: velWindow.avgTokPerMin,
      tokensLast1h,
      tokensLast5h,
      tokensLast24h,
      tokensLast7d,
      series: velWindow.series,
    };

    return {
      current,
      today: todayRow,
      roles,
      heatmap18w,
      daily30d,
      topSessions,
      velocity,
      buildDayRow,
    };
  }

  function getOverview(params = {}) {
    const nowMs = Number.isFinite(Number(params.nowMs)) ? Number(params.nowMs) : nowFn();
    const convId = String(params.conversationId || '').trim();
    const forceRefresh = params.forceRefresh === true;

    const persistedQuota = loadPersistedQuota();
    const quotaDiskSig = `${quotaVersion}:${persistedQuotaMtimeMs}`;

    if (
      !forceRefresh &&
      cacheTtlMs > 0 &&
      overviewCache &&
      overviewCache.convId === convId &&
      overviewCache.quotaDiskSig === quotaDiskSig &&
      nowMs - overviewCache.cachedAtMs < cacheTtlMs
    ) {
      return overviewCache.data;
    }

    const sessions = scanSessions();
    const agg = aggregateSessions(sessions, nowMs, convId);
    const quota = buildQuotaView(persistedQuota, agg.current.quotaGroup || 'gemini', nowMs, agg.velocity);

    const data = {
      ok: true,
      generatedAt: new Date(nowMs).toISOString(),
      current: agg.current,
      quota,
      today: agg.today,
      roles: agg.roles,
      heatmap18w: agg.heatmap18w,
      daily30d: agg.daily30d,
      topSessions: agg.topSessions,
      velocity: agg.velocity,
    };

    overviewCache = {
      cachedAtMs: nowMs,
      convId,
      quotaDiskSig,
      data,
    };

    return data;
  }

  function getDaily(params = {}) {
    const nowMs = Number.isFinite(Number(params.nowMs)) ? Number(params.nowMs) : nowFn();
    const rawDays = Number(params.days);
    const days = Number.isFinite(rawDays) && rawDays > 0 ? Math.min(180, Math.max(1, Math.round(rawDays))) : 30;
    const forceRefresh = params.forceRefresh === true;

    if (!forceRefresh && cacheTtlMs > 0) {
      const hit = dailyCache.get(days);
      if (hit && nowMs - hit.cachedAtMs < cacheTtlMs) {
        return hit.data;
      }
    }

    const sessions = scanSessions();
    const agg = aggregateSessions(sessions, nowMs, '');
    const todayDate = startOfLocalDay(nowMs);
    const items = [];
    let totalInput = 0;
    let totalOutput = 0;
    let totalCacheRead = 0;
    let totalTurns = 0;
    let activeDays = 0;

    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const dt = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - offset);
      const row = agg.buildDayRow(formatLocalDateKey(dt.getTime()));
      totalInput += row.inputTokens;
      totalOutput += row.outputTokens;
      totalCacheRead += row.cacheReadTokens;
      totalTurns += row.turns;
      if (row.totalTokens > 0 || row.turns > 0) activeDays += 1;
      items.push(row);
    }

    const totalAllInput = totalInput + totalCacheRead;
    const totalTokens = totalAllInput + totalOutput;
    const cacheHitRate = roundRatio(totalCacheRead, totalAllInput, 4);
    const savedRatio = roundRatio(totalCacheRead, totalTokens, 4);

    const result = {
      ok: true,
      generatedAt: new Date(nowMs).toISOString(),
      days,
      summary: {
        totalTokens,
        inputTokens: totalInput,
        outputTokens: totalOutput,
        cacheReadTokens: totalCacheRead,
        turns: totalTurns,
        activeDays,
        cacheHitRate,
        cacheHitPct: Math.round(cacheHitRate * 100),
        savedRatio,
        savedPct: Math.round(savedRatio * 100),
      },
      daily: items,
      items,
    };
    if (dailyCache.size >= 16) {
      const firstKey = dailyCache.keys().next().value;
      if (firstKey !== undefined) dailyCache.delete(firstKey);
    }
    dailyCache.set(days, { cachedAtMs: nowMs, data: result });
    return result;
  }

  function clearCaches() {
    fileCache.clear();
    overviewCache = null;
    dailyCache.clear();
    persistedQuotaCache = null;
    persistedQuotaMtimeMs = -1;
  }

  function getCacheStats() {
    return {
      fileCacheSize: fileCache.size,
      fileParseCount,
      fileCacheHits,
      totalBytesParsed,
      hasOverviewCache: Boolean(overviewCache),
    };
  }

  return {
    quotaSnapshotPath,
    getOverview,
    getDaily,
    saveQuotaSnapshot,
    clearCaches,
    getCacheStats,
  };
}

module.exports = {
  resolveDefaultQuotaSnapshotPath,
  resolveDefaultBrainDirs,
  extractRowTokenUsage,
  computeLinearDepletionEta,
  computePoolUsageForecast,
  createTelemetryAggregator,
};
