/**
 * @file 5-Role x 6-Action Live Activity Tracker for Antigravity transcripts (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/activity-tracker.mjs:1-809 & src/theme/quota-context-monitor.mjs:15-90)
 * under the MIT License (Copyright (c) 2026 AEmbers).
 */

const fs = require('node:fs');
const { existsSync, openSync, readSync, closeSync, readdirSync, statSync } = fs;
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const DEFAULT_SPRITES_DIR = path.resolve(__dirname, '../Antigravity-Dream-Skin/assets/gemineko-hive/sprites');

const ALLOWED_SPRITE_ROLES = new Set(['neon', 'hydrogen', 'carbon', 'claude', 'gpt']);
const ALLOWED_SPRITE_ACTIONS = new Set(['thinking', 'reading', 'editing', 'running', 'asking', 'ponder', 'idle']);

const ROLE_META = Object.freeze({
  neon: Object.freeze({ id: 'neon', name: 'Neon', title: 'Neon · 炫彩哈基米', color: '#3b82f6' }),
  hydrogen: Object.freeze({ id: 'hydrogen', name: 'Hydrogen', title: 'Hydrogen · 星穹闪电猫', color: '#8b5cf6' }),
  carbon: Object.freeze({ id: 'carbon', name: 'Carbon', title: 'Carbon · 五彩斑斓黑', color: '#6366f1' }),
  claude: Object.freeze({ id: 'claude', name: 'Claude', title: 'Claude · 橘发大小姐', color: '#f97316' }),
  gpt: Object.freeze({ id: 'gpt', name: 'GPT', title: 'GPT · 白紫小龙娘', color: '#a855f7' }),
});

const ACTION_LABELS = Object.freeze({
  thinking: '思考中',
  reading: '读代码中',
  editing: '改文件中',
  running: '跑终端中',
  asking: '等你拍板',
  ponder: '沉思推演',
  idle: '打盹摸鱼',
});

const ACTION_META = Object.freeze({
  thinking: Object.freeze({ id: 'thinking', label: '思考中', badge: '💭 思考中' }),
  reading: Object.freeze({ id: 'reading', label: '读代码中', badge: '📖 读代码中' }),
  editing: Object.freeze({ id: 'editing', label: '改文件中', badge: '✏️ 改文件中' }),
  running: Object.freeze({ id: 'running', label: '跑终端中', badge: '⚡ 跑终端中' }),
  asking: Object.freeze({ id: 'asking', label: '等你拍板', badge: '❓ 等你拍板' }),
  ponder: Object.freeze({ id: 'ponder', label: '沉思推演', badge: '🌀 沉思推演' }),
  idle: Object.freeze({ id: 'idle', label: '打盹摸鱼', badge: '💤 打盹摸鱼' }),
});

const PHASE_LABELS = Object.freeze({
  planner: '编排模式',
  executor: '执行模式',
  idle: '待机中',
});

const DEFAULT_ACTIVE_WINDOW_MS = 45_000;
const TAIL_BYTES = 65_536;
const BRAIN_DIR_CACHE_TTL_MS = 10_000;
const MAX_BRAIN_DIR_CACHE = 64;
const MAX_TRANSCRIPT_CACHE = 128;

const brainDirCache = new Map();
const transcriptParseCache = new Map();

function trimMapCache(map, maxSize) {
  if (map.size <= maxSize) return;
  const excess = map.size - maxSize;
  let removed = 0;
  for (const key of map.keys()) {
    map.delete(key);
    removed += 1;
    if (removed >= excess) break;
  }
}

function clearActivityTrackerCaches() {
  brainDirCache.clear();
  transcriptParseCache.clear();
}

function resolveModelQuotaGroup(modelName = '', isOrchestrator = false) {
  const s = String(modelName || '').toLowerCase();
  if (isOrchestrator || /\borchestrator\b|编排器|总管编排/.test(s)) return 'orchestrator';
  if (/claude|sonnet|opus|haiku|克劳德|gpt|codex|\bsol\b|\bastra\b|\bo1\b|\bo3\b|\bo4\b/.test(s)) {
    return 'claude_gpt';
  }
  return 'gemini';
}

function resolveModelContextLimit(modelName = '') {
  const s = String(modelName || '').toLowerCase();
  if (!s) return 500_000;
  if (/\b1m\b|1000k|1_000_000/.test(s)) return 1_000_000;
  if (/claude|sonnet|opus|haiku/.test(s)) {
    if (/(?:sonnet|opus)[-_.\s]?5/.test(s)) return 500_000;
    return 200_000;
  }
  if (/gpt|codex|\bsol\b|\bastra\b|\bo1\b|\bo3\b|\bo4\b/.test(s)) {
    return 272_000;
  }
  if (/gemini[-_.\s]?3|flash[-_.\s]?lite/.test(s)) {
    return 256_000;
  }
  return 500_000;
}

function parseQuotaResetDurationMs(rawText = '') {
  const text = String(rawText || '').trim();
  if (!text) return 0;

  let totalMs = 0;
  let matched = false;
  const patterns = [
    { re: /(\d+(?:\.\d+)?)\s*(?:weeks?|wks?|w|周|星期)/gi, unitMs: 7 * 86_400_000 },
    { re: /(\d+(?:\.\d+)?)\s*(?:days?|d|天|日)/gi, unitMs: 86_400_000 },
    { re: /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|h|小时|小時|时)/gi, unitMs: 3_600_000 },
    { re: /(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|min|m(?!s\b)|分钟|分鐘|分)/gi, unitMs: 60_000 },
    { re: /(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|sec|s|秒)/gi, unitMs: 1_000 },
  ];

  const clauseMatch = text.match(/(?:reset(?:s)?\s+(?:after|in)|refresh(?:es)?\s+in|将在|將於)\s*([^.,;。\n!?]{1,48})/i);
  const target = clauseMatch
    ? clauseMatch[1]
    : text.replace(/(?:five[\s-]?hour|5[\s-]?hour|5\s*小时(?:剩余|配额|猫粮)?|weekly|每周(?:剩余|配额|猫粮)?|本周(?:剩余|配额|猫粮)?)\s*(?:limit|quota|remaining|配额|猫粮)?/gi, ' ');

  for (let i = 0; i < patterns.length; i += 1) {
    const p = patterns[i];
    p.re.lastIndex = 0;
    let m;
    while ((m = p.re.exec(target)) !== null) {
      const val = Number(m[1]);
      if (Number.isFinite(val) && val > 0) {
        totalMs += val * p.unitMs;
        matched = true;
      }
    }
  }
  return matched ? Math.round(totalMs) : 0;
}

/**
 * Resolve sprite filename with whitelist validation & graceful missing-dir fallback.
 */
function resolveSpriteFile(role = 'neon', action = 'thinking', spritesDir = DEFAULT_SPRITES_DIR) {
  const safeRole = ALLOWED_SPRITE_ROLES.has(role) ? role : 'neon';
  const safeAction = ALLOWED_SPRITE_ACTIONS.has(action) ? action : 'thinking';
  const candidate = `${safeRole}-${safeAction}.png`;
  const hasOnDisk = (stem) => existsSync(path.join(spritesDir, `${stem}.png`)) || existsSync(path.join(spritesDir, `${stem}.webp`));
  if (spritesDir && existsSync(spritesDir) && !hasOnDisk(`${safeRole}-${safeAction}`)) {
    const thinkingFile = `${safeRole}-thinking.png`;
    if (hasOnDisk(`${safeRole}-thinking`)) {
      return thinkingFile;
    }
    return candidate;
  }
  return candidate;
}

const READ_TOOLS = new Set([
  'read_file', 'read_slices', 'batch_search', 'list_dir', 'find_by_name',
  'grep_search', 'search_web', 'view_file', 'view_file_outline', 'view_code_item',
  'ctx_search', 'ctx_index', 'ctx_batch', 'gemini_search_docs', 'gemini_get_doc',
  'list_resources', 'read_resource',
]);

const EDIT_TOOLS = new Set([
  'write_file', 'edit_file', 'apply_edits', 'replace_file_content',
  'multi_replace_file_content', 'write_to_file',
]);

const RUN_TOOLS = new Set([
  'run_command', 'run_checks', 'ctx_execute', 'command_status',
  'send_command_input', 'run_workflow', 'colab_exec', 'colab_run', 'colab_job',
]);

const ASK_TOOLS = new Set(['ask_question']);

function classifyModelRole(modelName = '') {
  const s = String(modelName || '').toLowerCase();
  if (/claude|sonnet|opus|haiku/.test(s)) return 'claude';
  if (/gpt|codex|\bsol\b|\bastra\b|\bo1\b|\bo3\b|\bo4\b/.test(s)) return 'gpt';
  if (/carbon|ultra|argon/.test(s)) return 'carbon';
  if (/hydrogen|flash|lite/.test(s)) return 'hydrogen';
  if (/neon|\bpro\b|gemini/.test(s)) return 'neon';
  return 'neon';
}

function normalizeToolName(rawToolName = '') {
  const raw = String(rawToolName || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.startsWith('mcp_agy-dart_fast_')) return raw.slice('mcp_agy-dart_fast_'.length);
  if (raw.startsWith('mcp_agy-dart_context_')) return raw.slice('mcp_agy-dart_context_'.length);
  return raw;
}

function classifyToolAction(toolName = '', hasThinking = false, isActive = true) {
  if (!isActive) return 'idle';
  const name = normalizeToolName(toolName);
  if (ASK_TOOLS.has(name) || /ask_question/.test(name)) return 'asking';
  if (EDIT_TOOLS.has(name) || /write_file|edit_file|apply_edits|replace_file/.test(name)) return 'editing';
  if (RUN_TOOLS.has(name) || /run_command|run_checks|ctx_execute|colab_run|colab_exec|workflow/.test(name)) return 'running';
  if (READ_TOOLS.has(name) || /read_file|read_slices|search|list_|find_|view_|ctx_/.test(name)) return 'reading';
  if (hasThinking) return 'thinking';
  return 'thinking';
}

function readTailUtf8(filePath, maxBytes = TAIL_BYTES, knownSize = null) {
  let fd;
  try {
    let size = knownSize;
    if (typeof size !== 'number' || size < 0) {
      const st = statSync(filePath);
      if (!st.isFile() || st.size === 0) return '';
      size = st.size;
    } else if (size === 0) {
      return '';
    }
    const readLen = Math.min(size, maxBytes);
    const start = Math.max(0, size - readLen);
    const buf = Buffer.allocUnsafe(readLen);
    fd = openSync(filePath, 'r');
    const bytesRead = readSync(fd, buf, 0, readLen, start);
    let text = buf.subarray(0, bytesRead).toString('utf-8');
    if (start > 0) {
      const nl = text.indexOf('\n');
      if (nl !== -1) text = text.slice(nl + 1);
    }
    return text;
  } catch {
    return '';
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch {}
    }
  }
}

function extractPlannerResponse(row) {
  if (!row || typeof row !== 'object') return null;
  if (row.plannerResponse && typeof row.plannerResponse === 'object') return row.plannerResponse;
  if (row.type === 'CORTEX_STEP_TYPE_PLANNER_RESPONSE' || row.type === 'PLANNER_RESPONSE' || row.planner_response) {
    return row.planner_response || row;
  }
  if (
    row.model &&
    (row.toolCalls || row.tool_calls || row.thinking !== undefined ||
      row.content !== undefined || row.response !== undefined || row.text !== undefined)
  ) {
    return row;
  }
  return null;
}

function extractToolNames(pr) {
  const list = Array.isArray(pr?.toolCalls)
    ? pr.toolCalls
    : Array.isArray(pr?.tool_calls)
      ? pr.tool_calls
      : [];
  const names = [];
  for (const tc of list) {
    if (!tc || typeof tc !== 'object') continue;
    const n = tc.name || tc.tool_name || tc.toolName || tc.function?.name || '';
    if (n) names.push(String(n));
  }
  return names;
}

function inferPhase(recentResponses, isActive) {
  if (!isActive || recentResponses.length === 0) return 'idle';
  let planSignal = null;
  for (const item of recentResponses) {
    for (const t of item.tools) {
      const nt = normalizeToolName(t);
      if (nt === 'enter_plan_mode') planSignal = 'planner';
      else if (nt === 'exit_plan_mode') planSignal = 'executor';
    }
  }
  const latest = recentResponses[recentResponses.length - 1];
  const role = classifyModelRole(latest.model);
  if (planSignal === 'planner') return 'planner';
  if (role === 'hydrogen') return 'executor';
  if (planSignal === 'executor') return 'executor';
  if (role === 'neon' || role === 'carbon') return 'planner';
  return 'executor';
}

function detectTranscriptQuotaSignal(row) {
  if (!row || typeof row !== 'object') return { state: 'none', resetAfterMs: 0 };
  const rowType = String(row.type || '').toUpperCase();
  const hasExplicitQuotaField = Boolean(row.quota || row.rateLimit);
  const isModelErrorRow = rowType === 'ERROR_MESSAGE' || rowType === 'API_ERROR' || rowType === 'QUOTA_ERROR' || (!rowType && Boolean(row.error));
  if (!hasExplicitQuotaField && !isModelErrorRow) return { state: 'none', resetAfterMs: 0 };

  const errRawStr = [
    typeof row.error === 'string' ? row.error : (row.error ? JSON.stringify(row.error) : ''),
    typeof row.quota === 'string' ? row.quota : (row.quota ? JSON.stringify(row.quota) : ''),
    typeof row.rateLimit === 'string' ? row.rateLimit : (row.rateLimit ? JSON.stringify(row.rateLimit) : ''),
    typeof row.content === 'string' && isModelErrorRow ? row.content : '',
  ].filter(Boolean).join(' ');

  if (!errRawStr) return { state: 'none', resetAfterMs: 0 };
  if (/image\s+generation\s+quota|pre-tool\s+hook|agy-dart\s+protection|exceeding\s+the\s+\d+\s*kb\s+context\s+limit/i.test(errRawStr)) {
    return { state: 'none', resetAfterMs: 0 };
  }
  if (/quota[_\s-]?reset|quota[_\s-]?restored/i.test(errRawStr)) {
    return { state: 'reset', resetAfterMs: 0 };
  }

  const isRealQuotaHit =
    /resource[_\s-]?exhausted|exhausted\s+your\s+capacity|model\s+quota|quota\s*(?:exceeded|limit|exhausted|depleted)|(?:http|code|status)\s*[:=]?\s*429\b|\b429\b.*(?:quota|rate|limit|exhausted|capacity)|rate[_\s-]?limit.*(?:exceeded|reached|429|model|quota)|(?:weekly|5[\s-]?hour)\s+limit\s+(?:reached|exceeded)/i.test(errRawStr) ||
    (hasExplicitQuotaField && /quota|rate[_\s-]?limit|exhausted|low|429/i.test(errRawStr));

  if (isRealQuotaHit) {
    return { state: 'low', resetAfterMs: parseQuotaResetDurationMs(errRawStr) };
  }
  return { state: 'none', resetAfterMs: 0 };
}

function detectRowError(row) {
  if (!row || typeof row !== 'object') return false;
  if (row.isError === true || row.is_error === true || row.status === 'ERROR') return true;
  const errObj = row.error || row.toolResponse?.error || row.tool_response?.error || row.runCommand?.error;
  if (errObj) return true;
  const out = String(
    row.runCommand?.commandOutput ||
    row.runCommand?.output ||
    row.toolResponse?.output ||
    row.toolResponse?.content ||
    ''
  );
  if (/Command exited with code [1-9]\d*/i.test(out)) return true;
  if (/Encountered error in tool execution/i.test(out)) return true;
  return false;
}

function getParsedTranscriptCached(logPath, mtimeMs, size) {
  const cached = transcriptParseCache.get(logPath);
  if (cached && cached.mtimeMs === mtimeMs && cached.size === size) {
    return cached.parsed;
  }

  const tailText = readTailUtf8(logPath, TAIL_BYTES, size);
  if (!tailText) return null;

  const lines = tailText.split(/\r?\n/).filter(Boolean);
  const parsedResponses = [];
  let latestTimestampMs = mtimeMs;
  let lastErrorSeq = '';
  let lastErrorLineIdx = -1;
  let turnCompletedAtMs = 0;
  let quotaState = 'ok';
  let quotaSource = 'none';
  let quotaResetAtMs = 0;
  let quotaErrorLineIdx = -1;
  let quotaErrorTsMs = 0;
  let quotaErrorGroup = '';
  let contextTokens = 0;
  let contextLimit = 0;
  let tokenRatio = 0;
  let lastModelSeen = '';
  let lastCheckpointStep = 0;

  for (let i = 0; i < lines.length; i++) {
    let obj;
    try {
      obj = JSON.parse(lines[i]);
    } catch {
      continue;
    }
    const tsRawAll = obj.createdAt || obj.created_at || obj.timestamp || obj.metadata?.createdAt;
    const parsedTsAll = tsRawAll ? Date.parse(tsRawAll) : NaN;
    if (Number.isFinite(parsedTsAll)) {
      latestTimestampMs = Math.max(latestTimestampMs, parsedTsAll);
    }

    const rowTypeUpper = String(obj.type || '').toUpperCase();
    const rowModelStr = String(obj.model || obj.modelName || obj.model_name || obj.plannerResponse?.model || '');
    if (rowModelStr) lastModelSeen = rowModelStr;

    if (rowTypeUpper === 'CHECKPOINT') {
      lastCheckpointStep = Number(obj.step_index ?? obj.stepIndex ?? i) || i;
      contextTokens = 0;
      tokenRatio = 0;
    }

    const qSig = detectTranscriptQuotaSignal(obj);
    if (qSig.state === 'low') {
      quotaState = 'low';
      quotaSource = 'transcript-error';
      quotaErrorLineIdx = i;
      quotaErrorTsMs = Number.isFinite(parsedTsAll) ? parsedTsAll : mtimeMs;
      quotaErrorGroup = resolveModelQuotaGroup(rowModelStr || lastModelSeen);
      quotaResetAtMs = qSig.resetAfterMs > 0 ? quotaErrorTsMs + qSig.resetAfterMs : 0;
    } else if (qSig.state === 'reset') {
      quotaState = 'reset';
      quotaSource = 'transcript-error';
      quotaResetAtMs = 0;
    }

    if (rowTypeUpper !== 'CHECKPOINT') {
      const hasDirectTokens =
        obj.input_tokens !== undefined ||
        obj.cache_read_tokens !== undefined ||
        obj.plannerResponse?.input_tokens !== undefined;
      if (hasDirectTokens) {
        const inTok = Number(obj.input_tokens ?? obj.plannerResponse?.input_tokens ?? 0) || 0;
        const cacheTok = Number(obj.cache_read_tokens ?? obj.plannerResponse?.cache_read_tokens ?? 0) || 0;
        const totalIn = inTok + cacheTok;
        if (totalIn > 0) {
          const effLimit = resolveModelContextLimit(rowModelStr || lastModelSeen);
          contextTokens = totalIn;
          contextLimit = effLimit;
          tokenRatio = Math.min(1, totalIn / effLimit);
        }
      } else {
        const usage = obj.usageMetadata || obj.usage || obj.plannerResponse?.usageMetadata;
        if (usage && typeof usage === 'object') {
          const promptTok = Number(usage.promptTokenCount || usage.inputTokens || 0) || 0;
          const cachedTok = Number(usage.cachedContentTokenCount || usage.cacheReadTokens || 0) || 0;
          const totalTok = promptTok > 0
            ? (promptTok + (usage.promptTokenCount ? 0 : cachedTok))
            : Number(usage.totalTokenCount || usage.totalTokens || 0);
          const limitTok = Number(usage.maxTokens || usage.contextWindow || resolveModelContextLimit(rowModelStr || lastModelSeen));
          if (totalTok > 0 && limitTok > 0) {
            contextTokens = totalTok;
            contextLimit = limitTok;
            tokenRatio = Math.min(1, totalTok / limitTok);
          }
        }
      }
    }

    if (detectRowError(obj)) {
      lastErrorLineIdx = i;
      lastErrorSeq = String(obj.step_index ?? obj.stepIndex ?? (Number.isFinite(parsedTsAll) ? parsedTsAll : i));
    }

    const pr = extractPlannerResponse(obj);
    if (!pr) continue;
    const prModel = String(pr.model || pr.modelName || pr.model_name || lastModelSeen || '');
    if (prModel) lastModelSeen = prModel;
    const tools = extractToolNames(pr);
    const tsRaw = pr.createdAt || pr.created_at || tsRawAll;
    const parsedTs = tsRaw ? Date.parse(tsRaw) : NaN;
    if (Number.isFinite(parsedTs)) {
      latestTimestampMs = Math.max(latestTimestampMs, parsedTs);
    }
    const hasFinalText = Boolean(tools.length === 0 && (pr.response || pr.text || pr.content));
    if (hasFinalText) {
      turnCompletedAtMs = Number.isFinite(parsedTs) ? parsedTs : mtimeMs;
    }

    if (quotaState === 'low' && quotaErrorLineIdx >= 0 && i > quotaErrorLineIdx) {
      const prGroup = resolveModelQuotaGroup(prModel);
      if (!quotaErrorGroup || prGroup === quotaErrorGroup) {
        const prTs = Number.isFinite(parsedTs) ? parsedTs : mtimeMs;
        if ((quotaResetAtMs > 0 && prTs >= quotaResetAtMs) || (quotaErrorTsMs > 0 && prTs - quotaErrorTsMs >= 600_000)) {
          quotaState = 'reset';
          quotaSource = 'transcript-error';
        } else {
          quotaState = 'ok';
          quotaSource = 'transcript-recovered';
        }
        quotaResetAtMs = 0;
      }
    }

    parsedResponses.push({
      model: prModel,
      thinking: Boolean(pr.thinking && String(pr.thinking).trim().length > 0),
      tools,
      hasFinalText,
      lineIdx: i,
      tsMs: Number.isFinite(parsedTs) ? parsedTs : mtimeMs,
    });
  }

  const parsed = {
    recent: parsedResponses.slice(-10),
    lineCount: lines.length,
    latestTimestampMs,
    lastErrorSeq,
    lastErrorLineIdx,
    turnCompletedAtMs,
    quotaState,
    quotaSource,
    quotaResetAtMs,
    quotaErrorGroup,
    contextTokens,
    contextLimit,
    tokenRatio,
    lastCheckpointStep,
  };
  transcriptParseCache.set(logPath, { mtimeMs, size, parsed });
  trimMapCache(transcriptParseCache, MAX_TRANSCRIPT_CACHE);
  return parsed;
}

function resolveTranscriptFileInConvDir(convDir) {
  const candidates = [
    path.join(convDir, '.system_generated', 'logs', 'transcript.jsonl'),
    path.join(convDir, '.system_generated', 'logs', 'transcript_full.jsonl'),
  ];
  for (const logPath of candidates) {
    try {
      const st = statSync(logPath);
      if (st.isFile() && st.size > 0) {
        return { logPath, mtimeMs: st.mtimeMs, size: st.size };
      }
    } catch {}
  }
  return null;
}

function readConversationLiveActivity(
  convDir,
  nowMs = Date.now(),
  activeWindowMs = DEFAULT_ACTIVE_WINDOW_MS,
  spritesDir = DEFAULT_SPRITES_DIR
) {
  if (!convDir) return null;
  const resolved = resolveTranscriptFileInConvDir(convDir);
  if (!resolved) return null;

  const { logPath, mtimeMs, size } = resolved;
  const parsed = getParsedTranscriptCached(logPath, mtimeMs, size);
  if (!parsed) return null;

  const {
    recent,
    lineCount,
    latestTimestampMs,
    lastErrorSeq,
    lastErrorLineIdx,
    turnCompletedAtMs,
    quotaResetAtMs,
    quotaErrorGroup,
    contextTokens,
    contextLimit,
    tokenRatio,
    lastCheckpointStep,
  } = parsed;
  let quotaState = parsed.quotaState;
  let quotaSource = parsed.quotaSource;

  const latest = recent[recent.length - 1] || {
    model: 'gemini-4-neon',
    thinking: true,
    tools: [],
    hasFinalText: false,
    lineIdx: -1,
    tsMs: mtimeMs,
  };
  const updatedAt = Math.max(mtimeMs, latestTimestampMs);
  const ageMs = Math.max(0, nowMs - updatedAt);
  const active = ageMs <= activeWindowMs;
  const lastTool = active && latest.tools.length ? latest.tools[latest.tools.length - 1] : '';
  const role = classifyModelRole(latest.model);
  const action = classifyToolAction(lastTool, latest.thinking, active);
  const phase = inferPhase(recent, active);
  const conversationId = convDir.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || '';
  const hasError = lastErrorLineIdx >= 0 && lastErrorLineIdx >= Math.max(0, lineCount - 6);
  const hasAskQuestion = action === 'asking' || latest.tools.some((t) => /ask_question/i.test(t));

  let thinkingStartedAtMs = 0;
  if (active && action === 'thinking') {
    for (let j = recent.length - 1; j >= 0; j--) {
      if (recent[j].thinking && recent[j].tools.length === 0) {
        thinkingStartedAtMs = recent[j].tsMs || updatedAt;
      } else {
        break;
      }
    }
  }
  const thinkingDurationMs = thinkingStartedAtMs > 0 ? Math.max(0, nowMs - thinkingStartedAtMs) : 0;
  if (quotaState === 'low' && quotaResetAtMs > 0 && nowMs >= quotaResetAtMs) {
    quotaState = 'reset';
    quotaSource = 'transcript-error';
  }
  const activeModelName = latest.model || 'gemini-4-neon';
  const quotaGroup = quotaState === 'low' && quotaErrorGroup
    ? quotaErrorGroup
    : resolveModelQuotaGroup(activeModelName);
  const normalizedTokenRatio = Number(Math.max(0, Math.min(1, tokenRatio)).toFixed(2));
  const resolvedContextLimit = contextLimit || resolveModelContextLimit(activeModelName);
  const turnSignature = turnCompletedAtMs > 0 ? `${conversationId}:${turnCompletedAtMs}` : '';

  return {
    conversationId,
    updatedAt: new Date(updatedAt).toISOString(),
    ageMs,
    active,
    phase,
    phaseLabel: PHASE_LABELS[phase] || PHASE_LABELS.idle,
    model: activeModelName,
    role,
    roleLabel: (ROLE_META[role] && ROLE_META[role].name) || 'Neon',
    action,
    actionLabel: ACTION_LABELS[action] || ACTION_LABELS.thinking,
    lastTool,
    hasError,
    errorSeq: hasError ? lastErrorSeq : '',
    hasAskQuestion,
    thinkingStartedAt: thinkingStartedAtMs > 0 ? new Date(thinkingStartedAtMs).toISOString() : '',
    thinkingDurationMs,
    contextTokens,
    contextLimit: resolvedContextLimit,
    tokenRatio: normalizedTokenRatio,
    contextRatio: normalizedTokenRatio,
    checkpointStep: lastCheckpointStep,
    quotaGroup,
    quotaState,
    quotaSource,
    quotaResetAt: quotaResetAtMs > 0 ? new Date(quotaResetAtMs).toISOString() : '',
    turnSignature,
    turnCompleted: Boolean(latest.hasFinalText),
    turnCompletedAt: turnCompletedAtMs > 0 ? new Date(turnCompletedAtMs).toISOString() : '',
    spriteFile: resolveSpriteFile(role, action, spritesDir),
  };
}

function listBrainCandidatesCached(brainDir) {
  let dirMtimeMs = 0;
  try {
    dirMtimeMs = statSync(brainDir).mtimeMs;
  } catch {
    brainDirCache.delete(brainDir);
    return [];
  }

  const wallNow = Date.now();
  const cached = brainDirCache.get(brainDir);
  if (cached && cached.dirMtimeMs === dirMtimeMs && wallNow - cached.scannedAt < BRAIN_DIR_CACHE_TTL_MS) {
    const refreshed = [];
    for (let i = 0; i < Math.min(6, cached.candidates.length); i++) {
      const item = cached.candidates[i];
      try {
        const st = statSync(item.logPath);
        refreshed.push({ convDir: item.convDir, logPath: item.logPath, mtimeMs: st.mtimeMs });
      } catch {
        continue;
      }
    }
    refreshed.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return refreshed;
  }

  let entries;
  try {
    entries = readdirSync(brainDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const candidates = [];
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const convDir = path.join(brainDir, ent.name);
    const resolved = resolveTranscriptFileInConvDir(convDir);
    if (resolved) {
      candidates.push({ convDir, logPath: resolved.logPath, mtimeMs: resolved.mtimeMs });
    }
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  brainDirCache.set(brainDir, { scannedAt: wallNow, dirMtimeMs, candidates });
  trimMapCache(brainDirCache, MAX_BRAIN_DIR_CACHE);
  return candidates.slice(0, 6);
}

function findActiveConversationActivity(
  appDataDirs = [],
  nowMs = Date.now(),
  activeWindowMs = DEFAULT_ACTIVE_WINDOW_MS,
  preferredConversationId = '',
  spritesDir = DEFAULT_SPRITES_DIR
) {
  const cleanPreferred = String(preferredConversationId || '').trim();
  if (cleanPreferred && /^[0-9a-f-]{8,}$/i.test(cleanPreferred)) {
    for (const appDir of appDataDirs) {
      if (!appDir) continue;
      const directDir = path.join(appDir, 'brain', cleanPreferred);
      if (existsSync(directDir)) {
        const directInfo = readConversationLiveActivity(directDir, nowMs, activeWindowMs, spritesDir);
        if (directInfo) return directInfo;
      }
    }
  }

  let best = null;
  for (const appDir of appDataDirs) {
    if (!appDir) continue;
    const brainDir = path.join(appDir, 'brain');
    const topCandidates = listBrainCandidatesCached(brainDir);
    for (const item of topCandidates) {
      const info = readConversationLiveActivity(item.convDir, nowMs, activeWindowMs, spritesDir);
      if (!info) continue;
      if (!best || Date.parse(info.updatedAt) > Date.parse(best.updatedAt)) {
        best = info;
      }
      break;
    }
  }
  return best;
}

function getDefaultAppDataDirs() {
  const home = os.homedir();
  const dirs = [];
  if (process.env.AGY_APPDATA_DIR) dirs.push(path.resolve(process.env.AGY_APPDATA_DIR));
  dirs.push(path.join(home, '.gemini', 'antigravity'));
  if (process.platform === 'win32' && process.env.APPDATA) {
    dirs.push(path.join(process.env.APPDATA, 'Antigravity', 'User', 'globalStorage', 'antigravity'));
  } else if (process.platform === 'linux') {
    const xdgConfig = process.env.XDG_CONFIG_HOME || path.posix.join(String(home).replace(/\\/g, '/'), '.config');
    dirs.push(path.posix.join(String(xdgConfig).replace(/\\/g, '/'), 'Antigravity', 'User', 'globalStorage', 'antigravity'));
  }
  return Array.from(new Set(dirs));
}

function getLatestActivity(options = {}) {
  const appDataDirs = Array.isArray(options.appDataDirs) && options.appDataDirs.length
    ? options.appDataDirs
    : getDefaultAppDataDirs();
  const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();
  const activeWindowMs = typeof options.activeWindowMs === 'number' ? options.activeWindowMs : DEFAULT_ACTIVE_WINDOW_MS;
  const preferredConversationId = String(options.preferredConversationId || '');
  const spritesDir = options.spritesDir !== undefined ? options.spritesDir : DEFAULT_SPRITES_DIR;
  const live = findActiveConversationActivity(appDataDirs, nowMs, activeWindowMs, preferredConversationId, spritesDir);
  if (live) return live;
  return {
    conversationId: '',
    updatedAt: new Date(nowMs).toISOString(),
    ageMs: activeWindowMs + 1,
    active: false,
    phase: 'idle',
    phaseLabel: PHASE_LABELS.idle,
    model: 'gemini-4-neon',
    role: 'neon',
    roleLabel: ROLE_META.neon.name,
    action: 'idle',
    actionLabel: ACTION_LABELS.idle,
    lastTool: '',
    hasError: false,
    errorSeq: '',
    hasAskQuestion: false,
    thinkingStartedAt: '',
    thinkingDurationMs: 0,
    contextTokens: 0,
    contextLimit: 500_000,
    tokenRatio: 0,
    contextRatio: 0,
    checkpointStep: 0,
    quotaGroup: 'gemini',
    quotaState: 'ok',
    quotaSource: 'none',
    quotaResetAt: '',
    turnSignature: '',
    turnCompleted: false,
    turnCompletedAt: '',
    spriteFile: resolveSpriteFile('neon', 'idle', spritesDir),
  };
}

function inferActionFromMemberText(member) {
  const status = String(member?.status || '').toLowerCase();
  if (status === 'waiting' || status === 'stopped' || status === 'killed') return 'idle';
  const text = `${member?.currentTask || ''} ${member?.note || ''}`.toLowerCase();
  if (/ask_question|等待|确认|请示|clarif/.test(text)) return 'asking';
  if (/npm test|cargo test|run_command|run_checks|构建|测试|运行|shell|exec/.test(text)) return 'running';
  if (/write|edit|apply_edits|修改|编写|重构|修复|补全|fix/.test(text)) return 'editing';
  if (/read|inspect|audit|scout|wiki|search|查阅|侦察|审查|分析/.test(text)) return 'reading';
  return 'thinking';
}

function enrichSwarmMembersWithActivity(snapshot, appDataDirs = [], nowMs = Date.now(), spritesDir = DEFAULT_SPRITES_DIR) {
  if (!snapshot || !Array.isArray(snapshot.members)) return snapshot;
  const enrichedMembers = snapshot.members.map((member) => {
    const role = member.role === 'coordinator' || member.agent === 'coordinator'
      ? classifyModelRole(member.model || 'gemini-4-neon')
      : classifyModelRole(member.model || member.agent || '');

    let live = null;
    if (member.conversationId) {
      for (const appDir of appDataDirs) {
        const convDir = path.join(appDir, 'brain', String(member.conversationId));
        if (existsSync(convDir)) {
          live = readConversationLiveActivity(convDir, nowMs, DEFAULT_ACTIVE_WINDOW_MS, spritesDir);
          if (live) break;
        }
      }
    }

    const action = live?.action || member.action || inferActionFromMemberText(member);
    const phase = live?.phase || (member.agent === 'coordinator' ? 'planner' : action === 'idle' ? 'idle' : 'executor');
    return {
      ...member,
      geminekoRole: role,
      action,
      actionLabel: ACTION_LABELS[action] || ACTION_LABELS.thinking,
      phase,
      phaseLabel: PHASE_LABELS[phase] || PHASE_LABELS.idle,
      lastTool: live?.lastTool || member.lastTool || '',
      spriteFile: resolveSpriteFile(role, action, spritesDir),
    };
  });

  return {
    ...snapshot,
    members: enrichedMembers,
  };
}

class HiveActivityMonitor extends EventEmitter {
  constructor(options = {}) {
    super();
    this.appDataDirs = Array.isArray(options.appDataDirs) ? options.appDataDirs : null;
    this.spritesDir = options.spritesDir !== undefined ? options.spritesDir : DEFAULT_SPRITES_DIR;
    this.activeWindowMs = typeof options.activeWindowMs === 'number' ? options.activeWindowMs : DEFAULT_ACTIVE_WINDOW_MS;
    this.nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();
    this._snapshot = null;
    this._lastSig = '';
    this._timer = null;
  }

  get snapshot() {
    if (!this._snapshot) this.scan();
    return this._snapshot;
  }

  scan() {
    const snap = getLatestActivity({
      appDataDirs: this.appDataDirs || getDefaultAppDataDirs(),
      nowMs: this.nowFn(),
      activeWindowMs: this.activeWindowMs,
      spritesDir: this.spritesDir,
    });
    const sig = [
      snap.conversationId,
      snap.active,
      snap.role,
      snap.action,
      snap.phase,
      snap.model,
      snap.lastTool,
      snap.hasAskQuestion,
      snap.hasError,
      snap.turnSignature,
      snap.spriteFile,
    ].join('|');
    this._snapshot = snap;
    if (sig !== this._lastSig) {
      this._lastSig = sig;
      this.emit('change', snap);
    }
    return snap;
  }

  start(intervalMs = 2500) {
    if (this._timer) return;
    this.scan();
    const safeMs = Math.max(500, Number(intervalMs) || 2500);
    this._timer = setInterval(() => {
      try { this.scan(); } catch {}
    }, safeMs);
    this._timer.unref?.();
  }

  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }
}

module.exports = {
  DEFAULT_SPRITES_DIR,
  ALLOWED_SPRITE_ROLES,
  ALLOWED_SPRITE_ACTIONS,
  DEFAULT_ACTIVE_WINDOW_MS,
  ROLE_META,
  ACTION_LABELS,
  ACTION_META,
  PHASE_LABELS,
  resolveModelQuotaGroup,
  resolveModelContextLimit,
  parseQuotaResetDurationMs,
  resolveSpriteFile,
  classifyModelRole,
  resolveRoleFromModel: classifyModelRole,
  normalizeToolName,
  classifyToolAction,
  detectTranscriptQuotaSignal,
  readConversationLiveActivity,
  findActiveConversationActivity,
  getDefaultAppDataDirs,
  getLatestActivity,
  enrichSwarmMembersWithActivity,
  clearActivityTrackerCaches,
  HiveActivityMonitor,
};
