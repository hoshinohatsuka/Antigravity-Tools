/**
 * @file Unified Cross-Tier Subscription Quota & Context Memory Monitor (zero external dependencies, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/theme/quota-context-monitor.mjs:1-732) under the MIT License (Copyright (c) 2026 AEmbers).
 * Supports Free / Plus / Pro / Ultra 5x / Ultra 20x / Business, 5h & Weekly bottleneck calculation,
 * Signal D preemptive reset override over stale panel cache, and 85%/65% hysteresis context warnings.
 */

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

function normalizePlanTier(rawText = '') {
  const s = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!s) return 'unknown';
  if (/ultra[^\n]{0,20}20\s*[x×倍]|20\s*[x×倍][^\n]{0,20}ultra/i.test(s)) return 'ultra-20x';
  if (/ultra[^\n]{0,20}5\s*[x×倍]|5\s*[x×倍][^\n]{0,20}ultra/i.test(s)) return 'ultra-5x';
  if (/\bultra\b/i.test(s)) return 'ultra';
  if (/(?:google\s+ai\s+)?\bpro\b/i.test(s)) return 'pro';
  if (/(?:google\s+ai\s+)?\bplus\b/i.test(s)) return 'plus';
  if (/\bbusiness\b|\benterprise\b|\bteam\b/i.test(s)) return 'business';
  if (/\bfree\b|\bindividual\b|免费|免費/i.test(s)) return 'free';
  return 'unknown';
}

function parseContextIndicatorText(rawText = '') {
  const s = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!s) return null;

  const parseTokenNum = (numStr, unitStr) => {
    const base = Number(String(numStr || '').replace(/,/g, ''));
    if (!Number.isFinite(base) || base < 0) return 0;
    const u = String(unitStr || '').toLowerCase();
    if (u === 'm') return Math.round(base * 1_000_000);
    if (u === 'k') return Math.round(base * 1_000);
    return Math.round(base);
  };

  const tokPair = s.match(/(\d+(?:,\d{3})*(?:\.\d+)?)\s*([kKmM])?\s*\/\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*([kKmM])?\s*(?:tokens?|tok|上下文|记忆|記憶)?/i);
  if (tokPair) {
    const used = parseTokenNum(tokPair[1], tokPair[2]);
    const limit = parseTokenNum(tokPair[3], tokPair[4]);
    if (limit >= 10_000 && used >= 0 && used <= limit * 1.5) {
      const ratio = Number(Math.max(0, Math.min(1, used / limit)).toFixed(2));
      return {
        ratio,
        pct: Math.round(ratio * 100),
        usedTokens: used,
        limitTokens: limit,
        source: 'dom-indicator',
      };
    }
  }

  const hasContextKeyword = /context|上下文|记忆容量|記憶容量|窗口占用|window/i.test(s);
  const looksLikeQuotaOnly = /(?:quota|weekly|5[\s-]?hour|five\s+hour|配额|配額|猫粮|貓糧|remaining|剩余|剩餘)/i.test(s) && !hasContextKeyword;
  if (!looksLikeQuotaOnly) {
    const pctMatch =
      s.match(/(?:context(?:\s+window)?|上下文(?:窗口)?|记忆(?:容量)?|窗口占用)[^\d%]{0,18}(\d{1,3}(?:\.\d+)?)\s*%/i) ||
      s.match(/(\d{1,3}(?:\.\d+)?)\s*%\s*(?:of\s+)?(?:context(?:\s+window)?|full|used|上下文|记忆|已用|占用)/i);
    if (pctMatch) {
      const pctRaw = Number(pctMatch[1]);
      if (Number.isFinite(pctRaw) && pctRaw >= 0 && pctRaw <= 100) {
        const ratio = Number((pctRaw / 100).toFixed(2));
        return {
          ratio,
          pct: Math.round(pctRaw),
          usedTokens: 0,
          limitTokens: 0,
          source: 'dom-indicator',
        };
      }
    }
  }

  return null;
}

function parseQuotaPanelSnapshot(rawText = '', nowMs = Date.now()) {
  const text = String(rawText || '').replace(/\r/g, '\n');
  if (!text.trim()) return null;

  const hasQuotaSurface =
    /(?:Models\s*&\s*Usage|Model\s+Quota|Weekly\s+Limit|Five\s+Hour\s+Limit|5[\s-]?hour\s+limit|Your\s+plan:|Available\s+AI\s+credits|\bUsage\b[\s\S]{0,160}\d{1,3}(?:\.\d+)?\s*%\s*left\b|(?:Gemini\s+Models|Claude\s+and\s+GPT\s+models|Orchestrator)[\s\S]{0,120}\d{1,3}(?:\.\d+)?\s*%\s*(?:left|remaining)|模型与配额|模型与猫粮配额|模型配额|每周剩余配额|本周剩余猫粮|5\s*小时剩余配额|5\s*小时剩余猫粮|当前方案：|当前猫窝方案：|可用\s*AI\s*额度)/i.test(text);
  if (!hasQuotaSurface) return null;

  let planTier = 'unknown';
  const planMatch = text.match(/(?:Your\s+plan:|当前方案：|当前猫窝方案：|Plan:?)\s*([^\n]{1,64})/i);
  if (planMatch) {
    planTier = normalizePlanTier(planMatch[1]);
  }
  if (planTier === 'unknown') {
    const fallbackPlan = text.match(/(?:Google\s+AI\s+(?:Ultra(?:\s*\(?(?:20|5)\s*[x×倍]\)?)?|Pro|Plus)|Antigravity\s+(?:Free|Individual|Pro|Ultra(?:\s*(?:20|5)\s*[x×倍])?|Business))/i);
    if (fallbackPlan) planTier = normalizePlanTier(fallbackPlan[0]);
  }

  let aiCredits = null;
  const creditsMatch = text.match(/(?:Available\s+AI\s+credits:|可用\s*AI\s*额度：)\s*([0-9][0-9,]*(?:\.\d+)?)/i);
  if (creditsMatch) {
    const parsedCredits = Number(creditsMatch[1].replace(/,/g, ''));
    if (Number.isFinite(parsedCredits)) aiCredits = parsedCredits;
  }

  const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const rawPools = {};
  let currentGroup = 'default';

  const ensurePool = (g) => {
    if (!rawPools[g]) {
      rawPools[g] = {
        fiveHourRemainingPct: null,
        weeklyRemainingPct: null,
        singleRemainingPct: null,
        fiveHourResetAtMs: 0,
        weeklyResetAtMs: 0,
        exhausted: false,
      };
    }
    return rawPools[g];
  };

  const extractPct = (line, isUsedHint = false) => {
    const m = line.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
    if (!m) return null;
    const val = Number(m[1]);
    if (!Number.isFinite(val) || val < 0 || val > 100) return null;
    const isUsed = isUsedHint || (/(?:\bused\b|已使用|已消耗|已用)/i.test(line) && !/(?:remaining|left|剩余|剩餘)/i.test(line));
    return Math.round(isUsed ? 100 - val : val);
  };

  const hasExplicitExhaustedWord = (str) =>
    /(?:exhausted|limit\s+reached|reached\s+your.*limit|no\s+remaining|已耗尽|已达上限|已达到.*上限|已用完)/i.test(str);

  let sawExplicitGroupHeader = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const nextLine = lines[i + 1] || '';

    const isStaticHelpCopy =
      /(?:when\s+toggled\s+on|enable\s+ai\s+credit\s+overages|use\s+your\s+ai\s+credits\s+to\s+fulfill|always\s+use\s+your\s+model\s+quota\s+first|manage\s+your\s+model\s+quota|for\s+antigravity\s+business\s+consumption|show\s+how\s+full\s+the\s+context|启用\s*ai\s*额度超额抵扣|开启后.*当模型配额耗尽时|始终优先消耗模型配额|管理你的模型配额|关于\s*antigravity\s*business\s*用量选项|在发送按钮旁显示上下文)/i.test(line);
    if (isStaticHelpCopy) continue;

    if (/^(?:Gemini\s+Models|Gemini\s*模型)(?=$|[\s:：·—-])/i.test(line)) {
      currentGroup = 'gemini';
      sawExplicitGroupHeader = true;
      ensurePool(currentGroup);
    } else if (/^(?:Claude\s+and\s+GPT\s+models|Claude\s*(?:与|和|&)\s*GPT\s*模型|Third[\s-]?party\s+models)(?=$|[\s:：·—-])/i.test(line)) {
      currentGroup = 'claude_gpt';
      sawExplicitGroupHeader = true;
      ensurePool(currentGroup);
    } else if (/^(?:Orchestrator(?:\s+Quota|\s+Models)?|编排器(?:配额|模型)?)(?=$|[\s:：·—-])/i.test(line) && !/settings|设置/i.test(line)) {
      currentGroup = 'orchestrator';
      sawExplicitGroupHeader = true;
      ensurePool(currentGroup);
    }

    const pool = ensurePool(currentGroup);
    const is5hLine = /(?:Five\s+Hour\s+Limit|5[\s-]?hour\s+limit|5\s*小时剩余|5\s*小时配额|5\s*小时猫粮)/i.test(line);
    const isWeeklyLine = /(?:Weekly\s+Limit|weekly\s+limit|每周剩余|本周剩余|每周配额|本周猫粮)/i.test(line);

    if (is5hLine) {
      let pct = extractPct(line);
      if (pct === null && /^\d{1,3}(?:\.\d+)?\s*%$/.test(nextLine)) {
        pct = extractPct(nextLine, false);
      }
      if (pct !== null) {
        pool.fiveHourRemainingPct = pct;
        if (pct === 0) pool.exhausted = true;
      } else if (hasExplicitExhaustedWord(line)) {
        pool.fiveHourRemainingPct = 0;
        pool.exhausted = true;
      }
      const dur = parseQuotaResetDurationMs(line) || parseQuotaResetDurationMs(nextLine);
      if (dur > 0) pool.fiveHourResetAtMs = nowMs + dur;
      continue;
    }

    if (isWeeklyLine) {
      let pct = extractPct(line);
      if (pct === null && /^\d{1,3}(?:\.\d+)?\s*%$/.test(nextLine)) {
        pct = extractPct(nextLine, false);
      }
      if (pct !== null) {
        pool.weeklyRemainingPct = pct;
        if (pct === 0) pool.exhausted = true;
      } else if (hasExplicitExhaustedWord(line)) {
        pool.weeklyRemainingPct = 0;
        pool.exhausted = true;
      }
      const dur = parseQuotaResetDurationMs(line) || parseQuotaResetDurationMs(nextLine);
      if (dur > 0) pool.weeklyResetAtMs = nowMs + dur;
      continue;
    }

    if (/(?:quota|配额|猫粮|remaining|\bleft\b|剩余|剩餘|limit)/i.test(line) && !/context|上下文|记忆/i.test(line)) {
      const pct = extractPct(line);
      if (pct !== null) {
        pool.singleRemainingPct = pct;
        if (pct === 0) pool.exhausted = true;
      } else if (
        !/(?:when|once|if\s+you|当.*时|开启后)/i.test(line) &&
        /(?:out\s+of\s+model\s+quota|quota\s+exhausted|limit\s+reached|reached\s+your.*limit|配额耗尽|配额已耗尽|已用完)/i.test(line)
      ) {
        pool.singleRemainingPct = 0;
        pool.exhausted = true;
      }
    }
  }

  const groups = {};
  let validGroupCount = 0;
  const groupKeys = Object.keys(rawPools);
  for (let i = 0; i < groupKeys.length; i += 1) {
    const key = groupKeys[i];
    if (key === 'default' && sawExplicitGroupHeader) continue;
    const p = rawPools[key];
    const candidates = [];
    if (p.fiveHourRemainingPct !== null) candidates.push({ kind: '5h', pct: p.fiveHourRemainingPct, resetAtMs: p.fiveHourResetAtMs });
    if (p.weeklyRemainingPct !== null) candidates.push({ kind: 'weekly', pct: p.weeklyRemainingPct, resetAtMs: p.weeklyResetAtMs });
    if (candidates.length === 0 && p.singleRemainingPct !== null) {
      candidates.push({ kind: 'single', pct: p.singleRemainingPct, resetAtMs: p.weeklyResetAtMs || p.fiveHourResetAtMs });
    }
    if (candidates.length === 0 && !p.exhausted) continue;

    let minPct = p.exhausted ? 0 : 100;
    let bottleneck = 'unknown';
    let resetAtMs = 0;
    for (let j = 0; j < candidates.length; j += 1) {
      const c = candidates[j];
      if (c.pct <= minPct) {
        minPct = c.pct;
        bottleneck = c.kind;
        if (c.resetAtMs > 0) resetAtMs = c.resetAtMs;
      }
    }
    if (!resetAtMs) {
      resetAtMs = p.fiveHourResetAtMs || p.weeklyResetAtMs || 0;
    }
    const limitWindow =
      p.fiveHourRemainingPct !== null && p.weeklyRemainingPct !== null
        ? 'both'
        : (p.fiveHourRemainingPct !== null ? '5h' : (p.weeklyRemainingPct !== null ? 'weekly' : 'single'));

    groups[key] = {
      effectiveRemainingPct: Math.max(0, Math.min(100, Math.round(minPct))),
      fiveHourRemainingPct: p.fiveHourRemainingPct,
      weeklyRemainingPct: p.weeklyRemainingPct,
      bottleneck,
      limitWindow,
      resetAtMs,
    };
    validGroupCount += 1;
  }

  if (validGroupCount === 0 && planTier === 'unknown' && aiCredits === null) {
    return null;
  }

  return {
    observedAtMs: nowMs,
    planTier,
    aiCredits,
    groups,
    source: 'dom-panel',
  };
}

function createContextQuotaEvaluator(opts = {}) {
  const contextWarnRatio = Number.isFinite(Number(opts.contextWarnRatio)) ? Number(opts.contextWarnRatio) : 0.85;
  const contextResetRatio = Number.isFinite(Number(opts.contextResetRatio)) ? Number(opts.contextResetRatio) : 0.65;
  const quotaLowPct = Number.isFinite(Number(opts.quotaLowPct)) ? Number(opts.quotaLowPct) : 20;
  const quotaResetPct = Number.isFinite(Number(opts.quotaResetPct)) ? Number(opts.quotaResetPct) : 80;

  let baselineSynced = false;
  let planTier = String(opts.initialPersisted?.planTier || 'unknown');
  let aiCredits = opts.initialPersisted?.aiCredits ?? null;
  let lastConvId = '';
  let contextWarnedForConv = false;

  const groupStates = {};
  if (opts.initialPersisted?.groupStates && typeof opts.initialPersisted.groupStates === 'object') {
    const keys = Object.keys(opts.initialPersisted.groupStates);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      const st = opts.initialPersisted.groupStates[k];
      if (st && typeof st === 'object') {
        const rawRem = st.remainingPct;
        const parsedRem = (rawRem !== null && rawRem !== undefined && rawRem !== '' && Number.isFinite(Number(rawRem))) ? Number(rawRem) : null;
        groupStates[k] = {
          state: st.state === 'low' ? 'low' : 'ok',
          remainingPct: parsedRem,
          limitWindow: String(st.limitWindow || 'unknown'),
          resetAtMs: Number(st.resetAtMs) || 0,
          lastResetAtMs: Number(st.lastResetAtMs) || 0,
          updatedAtMs: Number(st.updatedAtMs) || 0,
          source: String(st.source || 'persisted'),
        };
      }
    }
  }

  let lastDomQuota = null;

  function ensureGroupState(groupKey) {
    if (!groupStates[groupKey]) {
      groupStates[groupKey] = {
        state: 'ok',
        remainingPct: null,
        limitWindow: 'unknown',
        resetAtMs: 0,
        lastResetAtMs: 0,
        updatedAtMs: 0,
        source: 'none',
      };
    }
    return groupStates[groupKey];
  }

  function ingestQuotaSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return;
    lastDomQuota = snapshot;
    if (snapshot.planTier && snapshot.planTier !== 'unknown') {
      planTier = snapshot.planTier;
    }
    if (snapshot.aiCredits !== undefined && snapshot.aiCredits !== null) {
      aiCredits = snapshot.aiCredits;
    }
  }

  function evaluate({
    activity = {},
    domContext = null,
    domQuota = null,
    isHomePage = false,
    nowMs = Date.now(),
  } = {}) {
    if (domQuota) ingestQuotaSnapshot(domQuota);

    const convId = String(activity.conversationId || '');
    const activeGroup = activity.quotaGroup || resolveModelQuotaGroup(activity.model || '', activity.phase === 'planner' && /orchestrator/i.test(String(activity.model || '')));

    if (convId !== lastConvId) {
      lastConvId = convId;
      contextWarnedForConv = false;
    }

    let contextRatio = 0;
    let contextSource = 'none';
    if (domContext && Number.isFinite(Number(domContext.ratio)) && Number(domContext.ratio) >= 0) {
      contextRatio = Number(Math.max(0, Math.min(1, Number(domContext.ratio))).toFixed(2));
      contextSource = 'dom-indicator';
    } else if (Number.isFinite(Number(activity.tokenRatio)) && Number(activity.tokenRatio) > 0) {
      contextRatio = Number(Math.max(0, Math.min(1, Number(activity.tokenRatio))).toFixed(2));
      contextSource = 'transcript-tokens';
    } else if (Number.isFinite(Number(activity.contextRatio)) && Number(activity.contextRatio) > 0) {
      contextRatio = Number(Math.max(0, Math.min(1, Number(activity.contextRatio))).toFixed(2));
      contextSource = 'transcript-tokens';
    }

    const contextPct = Math.round(contextRatio * 100);

    const gState = ensureGroupState(activeGroup);
    const prevQuotaState = gState.state;

    const panelGroup = lastDomQuota?.groups?.[activeGroup] || lastDomQuota?.groups?.default || null;
    const panelObservedAtMs = Number(lastDomQuota?.observedAtMs) || 0;
    const effectiveResetAtMs = gState.resetAtMs || Number(panelGroup?.resetAtMs) || 0;
    const resetPointReached = effectiveResetAtMs > 0 && nowMs >= effectiveResetAtMs;
    const panelStaleBeforeReset = Boolean(
      (resetPointReached && panelObservedAtMs < effectiveResetAtMs) ||
      (gState.lastResetAtMs > 0 && panelObservedAtMs <= gState.lastResetAtMs)
    );
    const panelFresh = Boolean(
      panelGroup &&
      !panelStaleBeforeReset &&
      (nowMs - panelObservedAtMs <= 30 * 60_000)
    );

    let effectiveRemainingPct = gState.remainingPct;
    let effectiveLimitWindow = gState.limitWindow;
    let quotaSource = gState.source;
    let nextQuotaState = gState.state;
    let triggerReset = false;

    const actQuotaState = String(activity.quotaState || 'ok');
    const actResetAtMs = activity.quotaResetAt ? Date.parse(activity.quotaResetAt) : 0;
    const actGroupMatches = !activity.quotaGroup || activity.quotaGroup === activeGroup;

    // Signal A: API 429 rate-limit
    if (actGroupMatches && actQuotaState === 'low') {
      nextQuotaState = 'low';
      quotaSource = 'transcript-error';
      if (Number.isFinite(actResetAtMs) && actResetAtMs > nowMs) {
        gState.resetAtMs = actResetAtMs;
      }
      if (effectiveRemainingPct === null || effectiveRemainingPct > quotaLowPct) {
        effectiveRemainingPct = 0;
      }
    } else if (prevQuotaState === 'low' && resetPointReached && !panelFresh) {
      // Signal D (preemptive): past-due reset window overrides stale 30m panel cache
      nextQuotaState = 'ok';
      triggerReset = true;
      gState.resetAtMs = 0;
      gState.lastResetAtMs = nowMs;
      if (effectiveRemainingPct !== null && effectiveRemainingPct <= quotaLowPct) {
        effectiveRemainingPct = 100;
      }
    } else if (panelFresh && panelGroup) {
      // Signal B: fresh DOM quota panel snapshot
      effectiveRemainingPct = panelGroup.effectiveRemainingPct;
      effectiveLimitWindow = panelGroup.limitWindow || effectiveLimitWindow;
      quotaSource = 'dom-panel';
      if (panelGroup.resetAtMs > nowMs) {
        gState.resetAtMs = panelGroup.resetAtMs;
      }
      const prevLowRemaining = gState.remainingPct;
      const recoveredSignificantly =
        prevQuotaState === 'low' &&
        (effectiveRemainingPct >= quotaResetPct ||
          (effectiveRemainingPct >= 50 &&
            prevLowRemaining !== null &&
            effectiveRemainingPct - prevLowRemaining >= 35));
      if (effectiveRemainingPct <= quotaLowPct) {
        nextQuotaState = 'low';
      } else if (recoveredSignificantly) {
        nextQuotaState = 'ok';
        triggerReset = true;
        gState.resetAtMs = 0;
        gState.lastResetAtMs = nowMs;
      } else if (effectiveRemainingPct > quotaLowPct + 10) {
        nextQuotaState = 'ok';
      }
    } else if (actGroupMatches && actQuotaState === 'reset') {
      // Signal C: transcript log reset signal
      if (prevQuotaState === 'low') {
        triggerReset = true;
      }
      nextQuotaState = 'ok';
      gState.resetAtMs = 0;
      gState.lastResetAtMs = nowMs;
      effectiveRemainingPct = null;
      quotaSource = 'transcript-error';
    } else if (prevQuotaState === 'low' && gState.resetAtMs > 0 && nowMs >= gState.resetAtMs) {
      // Signal D fallback: reset timestamp reached
      nextQuotaState = 'ok';
      triggerReset = true;
      gState.resetAtMs = 0;
      gState.lastResetAtMs = nowMs;
      if (effectiveRemainingPct !== null && effectiveRemainingPct <= quotaLowPct) {
        effectiveRemainingPct = 100;
      }
    } else if (
      prevQuotaState === 'low' &&
      gState.source === 'transcript-error' &&
      actGroupMatches &&
      actQuotaState === 'ok' &&
      activity.active &&
      activity.quotaSource === 'transcript-recovered'
    ) {
      // Signal E: recovery response after 429
      nextQuotaState = 'ok';
      gState.resetAtMs = 0;
      gState.lastResetAtMs = nowMs;
      effectiveRemainingPct = null;
    } else if (
      gState.source === 'dom-panel' &&
      !panelFresh &&
      gState.resetAtMs <= 0 &&
      gState.updatedAtMs > 0 &&
      nowMs - gState.updatedAtMs >= 6 * 3_600_000
    ) {
      // Signal F: panel cache older than 6h without reset anchor expires
      nextQuotaState = 'ok';
      effectiveRemainingPct = null;
      quotaSource = 'none';
    } else if (
      prevQuotaState === 'low' &&
      gState.source === 'dom-panel' &&
      effectiveRemainingPct === 0 &&
      gState.resetAtMs <= 0 &&
      !panelFresh &&
      actGroupMatches &&
      actQuotaState === 'ok' &&
      activity.active &&
      activity.turnCompleted
    ) {
      // Signal G: normal completion lifts sticky 0% when reset anchor missing
      nextQuotaState = 'ok';
      effectiveRemainingPct = null;
      quotaSource = 'none';
    }

    if (!baselineSynced || isHomePage) {
      baselineSynced = true;
      if (contextRatio >= contextWarnRatio && convId) {
        contextWarnedForConv = true;
      } else if (contextRatio <= contextResetRatio) {
        contextWarnedForConv = false;
      }
      gState.state = nextQuotaState;
      gState.remainingPct = effectiveRemainingPct;
      gState.limitWindow = effectiveLimitWindow;
      gState.updatedAtMs = nowMs;
      gState.source = quotaSource;
      return {
        contextRatio,
        contextPct,
        contextSource,
        shouldSpeakContextHigh: false,
        quotaGroup: activeGroup,
        planTier,
        aiCredits,
        quotaState: nextQuotaState,
        quotaRemainingPct: effectiveRemainingPct,
        quotaLimitWindow: effectiveLimitWindow,
        quotaResetAtMs: gState.resetAtMs,
        quotaSource,
        shouldSpeakQuotaLow: false,
        shouldSpeakQuotaReset: false,
      };
    }

    let shouldSpeakContextHigh = false;
    if (contextRatio <= contextResetRatio) {
      contextWarnedForConv = false;
    } else if (contextRatio >= contextWarnRatio && convId && !contextWarnedForConv) {
      contextWarnedForConv = true;
      shouldSpeakContextHigh = true;
    }

    const shouldSpeakQuotaLow = prevQuotaState !== 'low' && nextQuotaState === 'low';
    const shouldSpeakQuotaReset = triggerReset;

    gState.state = nextQuotaState;
    gState.remainingPct = effectiveRemainingPct;
    gState.limitWindow = effectiveLimitWindow;
    gState.updatedAtMs = nowMs;
    gState.source = quotaSource;

    return {
      contextRatio,
      contextPct,
      contextSource,
      shouldSpeakContextHigh,
      quotaGroup: activeGroup,
      planTier,
      aiCredits,
      quotaState: shouldSpeakQuotaReset ? 'reset' : nextQuotaState,
      quotaRemainingPct: effectiveRemainingPct,
      quotaLimitWindow: effectiveLimitWindow,
      quotaResetAtMs: gState.resetAtMs,
      quotaSource,
      shouldSpeakQuotaLow,
      shouldSpeakQuotaReset,
    };
  }

  function serializeState() {
    return {
      planTier,
      aiCredits,
      groupStates,
    };
  }

  function reset() {
    baselineSynced = false;
    lastConvId = '';
    contextWarnedForConv = false;
    lastDomQuota = null;
    for (const k of Object.keys(groupStates)) delete groupStates[k];
  }

  return {
    ingestQuotaSnapshot,
    evaluate,
    serializeState,
    reset,
  };
}

function buildQuotaContextMonitorSnippet() {
  return [
    resolveModelQuotaGroup.toString(),
    resolveModelContextLimit.toString(),
    parseQuotaResetDurationMs.toString(),
    normalizePlanTier.toString(),
    parseContextIndicatorText.toString(),
    parseQuotaPanelSnapshot.toString(),
    createContextQuotaEvaluator.toString(),
  ].join('\n');
}

module.exports = {
  resolveModelQuotaGroup,
  resolveModelContextLimit,
  parseQuotaResetDurationMs,
  normalizePlanTier,
  parseContextIndicatorText,
  parseQuotaPanelSnapshot,
  createContextQuotaEvaluator,
  buildQuotaContextMonitorSnippet,
};
