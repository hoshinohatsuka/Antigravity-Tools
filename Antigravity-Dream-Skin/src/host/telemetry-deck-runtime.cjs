/**
 * @file G-010 Frameless Holographic Telemetry Deck Runtime (holo-cone / holo-prism / holo-nebula / archive-console, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/host-telemetry-deck-runtime.mjs & src/cdp/telemetry-holo/holo-optics-css.mjs & holo-renderers.mjs)
 * under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Uses 30fps & DPR<=2 gated Canvas via createAgyCanvasPerfHelpers(), `.textContent` only,
 * zero external image tainting on PNG export, and pauses polling/animation when collapsed or hidden.
 */

const { buildCanvasPerfHelpersSnippet } = require('../../../shared/canvas-perf-helpers.cjs');
const { computeFloatingPosition } = require('../../../shared/overlay-motion-tokens.cjs');
const { buildQuotaContextMonitorSnippet } = require('../../../shared/quota-context-monitor.cjs');

const TELEMETRY_DECK_PACK_META = Object.freeze([
  { id: 'holo-cone', packId: 'official-td-holo-cone', icon: '△', label: '光锥悬浮投影仪', short: '光锥' },
  { id: 'holo-prism', packId: 'official-td-holo-prism', icon: '◇', label: '佩珀尔全息棱锥', short: '棱锥' },
  { id: 'holo-nebula', packId: 'official-td-holo-nebula', icon: '✦', label: '激光干涉星云场', short: '星云' },
  { id: 'archive-console', packId: 'official-td-archive-console', icon: '📜', label: '猫窝星穹档案馆', short: '档案馆' },
  { id: 'native', packId: 'native', icon: '↺', label: '原版原生', short: '原生' },
]);

const TELEMETRY_ROLE_META = Object.freeze({
  neon: { id: 'neon', name: '氖基米', en: 'Neon', symbol: 'Ne', c1: '#8B5CF6', c2: '#38BDF8', sprite: 'neon-idle.png', holo: 'holo/neon.png' },
  hydrogen: { id: 'hydrogen', name: '氢基米', en: 'Hydrogen', symbol: 'H', c1: '#0EA5E9', c2: '#67E8F9', sprite: 'hydrogen-idle.png', holo: 'holo/hydrogen.png' },
  carbon: { id: 'carbon', name: '碳基米', en: 'Carbon', symbol: 'C', c1: '#3B82F6', c2: '#818CF8', sprite: 'carbon-idle.png', holo: 'holo/carbon.png' },
  claude: { id: 'claude', name: '克劳德', en: 'Claude', symbol: 'Cl', c1: '#F97316', c2: '#FBBF24', sprite: 'claude-idle.png', holo: 'holo/claude.png' },
  gpt: { id: 'gpt', name: 'GPT小龙', en: 'GPT', symbol: 'G', c1: '#10B981', c2: '#34D399', sprite: 'gpt-idle.png', holo: 'holo/gpt.png' },
});

const TELEMETRY_LEGACY_ALIASES = Object.freeze({
  'official-td-astral-orrery': 'holo-cone',
  'astral-orrery': 'holo-cone',
  'official-td-neko-bridge': 'holo-prism',
  'neko-bridge': 'holo-prism',
  'official-td-chronograph-hud': 'holo-nebula',
  'chronograph-hud': 'holo-nebula',
});

function normalizeTelemetryDeckRenderer(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (TELEMETRY_LEGACY_ALIASES[s]) {
    return TELEMETRY_LEGACY_ALIASES[s];
  }
  const map = {
    'official-td-holo-cone': 'holo-cone',
    'holo-cone': 'holo-cone',
    'official-td-holo-prism': 'holo-prism',
    'holo-prism': 'holo-prism',
    'official-td-holo-nebula': 'holo-nebula',
    'holo-nebula': 'holo-nebula',
    'official-td-archive-console': 'archive-console',
    'archive-console': 'archive-console',
    native: 'native',
  };
  return map[s] || 'native';
}

function formatCompactTokens(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return '0';
  if (v >= 1_000_000_000) return (v / 1_000_000_000).toFixed(2).replace(/\.00$/, '') + 'B';
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(v >= 10_000_000 ? 1 : 2).replace(/\.0+$/, '') + 'M';
  if (v >= 1_000) return (v / 1_000).toFixed(v >= 100_000 ? 0 : 1).replace(/\.0$/, '') + 'K';
  return String(Math.round(v));
}

function formatVelocityRate(tokPerMin, unit = 'm') {
  const raw = Math.max(0, Number(tokPerMin) || 0);
  if (unit === 's') {
    const perSec = raw / 60;
    if (!Number.isFinite(perSec) || perSec <= 0) return '0/s';
    if (perSec >= 1_000_000_000) return (perSec / 1_000_000_000).toFixed(2).replace(/\.00$/, '') + 'B/s';
    if (perSec >= 1_000_000) return (perSec / 1_000_000).toFixed(perSec >= 10_000_000 ? 1 : 2).replace(/\.0+$/, '') + 'M/s';
    if (perSec >= 1_000) return (perSec / 1_000).toFixed(perSec >= 100_000 ? 0 : 1).replace(/\.0$/, '') + 'K/s';
    if (perSec >= 10) return Math.round(perSec) + '/s';
    return perSec.toFixed(1).replace(/\.0$/, '') + '/s';
  }
  return formatCompactTokens(raw) + '/m';
}

function formatDurationShort(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '';
  const val = Number(ms);
  if (val <= 0) return '即将刷新';
  const totalSec = Math.floor(val / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return days + 'd ' + hours + 'h';
  if (hours > 0) return hours + 'h ' + mins + 'm';
  if (mins > 0) return mins + 'm';
  return '<1m';
}

function pickNekoCommentary(model, roleId = 'neon', isZh = true) {
  const role = /^(neon|hydrogen|carbon|claude|gpt)$/.test(String(roleId || '')) ? String(roleId) : 'neon';
  const ctxPct = Number(model?.current?.contextPct) || 0;
  const cachePct = Number(model?.today?.cacheHitPct || model?.current?.cacheHitPct) || 0;
  const quota = model?.quota || {};
  const isLowQuota = Boolean(quota.synced) && (quota.state === 'low' || (quota.effectiveRemainingPct !== null && quota.effectiveRemainingPct <= 20));
  const unsynced = !quota.synced;
  const todayTokens = Number(model?.today?.totalTokens) || 0;

  if (!isZh) {
    if (ctxPct >= 85) return 'Context window is nearing compaction — consider summarizing or starting a fresh thread soon.';
    if (isLowQuota) return 'Quota pool is running tight; switching to a lighter model keeps your streak smooth.';
    if (unsynced) return 'Local metrics are live; click Sync to capture your official 5h & weekly quota pools.';
    if (cachePct >= 65) return 'Strong cache refraction (' + cachePct + '%) — your prompts are reusing context efficiently.';
    if (todayTokens >= 1_000_000) return 'High throughput today (' + formatCompactTokens(todayTokens) + ' tokens) — remember to take a short break.';
    return 'All optical instruments nominal. Ready for the next mission.';
  }

  const linesByRole = {
    neon: {
      ctxHigh: '上下文光核已逼近 ' + ctxPct + '% 压缩线，趁现在收个尾或开新会话更稳喵～',
      quotaLow: '5h/周配额进入低余量预警，切氢基米轻装跑两轮能省下不少配额喵！',
      unsynced: '本地上下文与星云数据已就绪，点一下「同步」即可接入官方 5h/周配额环喵✦',
      cacheHigh: '今天缓存折射率达到 ' + cachePct + '%，省下不少重复 Token 喵～',
      heavy: '今日累计吞吐突破 ' + formatCompactTokens(todayTokens) + '，记得稍微歇口气喵！',
      normal: '全息光学轨道平稳运行，霓虹猫耳随时待命喵✦',
    },
    hydrogen: {
      ctxHigh: '记忆舱飙到 ' + ctxPct + '% 了，给本喵腾点空间免得自动折叠啦！',
      quotaLow: '配额仓余量偏紧，不如派轻快的氢基米先上场顶一顶喵⚡',
      unsynced: '本地星云已经点亮啦，点一下同步把 5h 和周配额环也锁上相位吧！',
      cacheHigh: '缓存命中 ' + cachePct + '%！上下文复用轻快又省流量喵～',
      heavy: '今天一起处理了 ' + formatCompactTokens(todayTokens) + ' tokens，节奏很稳喵！',
      normal: '光束稳定、响应轻盈，随时准备下一轮推进喵⚡',
    },
    carbon: {
      ctxHigh: '上下文占用已达 ' + ctxPct + '%，接近自动压缩阈值，建议适时整理阶段结论。',
      quotaLow: '配额余量进入警戒区，建议收敛改动范围、减少重复尝试。',
      unsynced: '本地会话与 18 周星云记录已汇总，点击「同步」即可校准官方双池余量。',
      cacheHigh: '缓存命中率保持在 ' + cachePct + '%，上下文结构清晰高效。',
      heavy: '今日累计吞吐 ' + formatCompactTokens(todayTokens) + ' tokens，推进沉稳扎实。',
      normal: '各项遥测读数均在正常区间，按计划继续即可。',
    },
    claude: {
      ctxHigh: '上下文已经累积到 ' + ctxPct + '%，继续堆叠容易触发压缩，整理一下再继续吧。',
      quotaLow: '额度略显紧张，把算力集中在关键审校与架构推演上会更划算～',
      unsynced: '本地数据已汇总完毕；需要查看 5h 和周配额的话，点击同步即可捕获。',
      cacheHigh: '缓存折射率达到 ' + cachePct + '%，上下文复用得很顺畅✨',
      heavy: '今天已经并肩处理了 ' + formatCompactTokens(todayTokens) + ' tokens，辛苦了，休息片刻吧。',
      normal: '光学仪表一切平稳，需要审校或推演时随时叫我。',
    },
    gpt: {
      ctxHigh: '上下文已达 ' + ctxPct + '%，差不多该提炼摘要开新对话了～',
      quotaLow: '配额环余量偏低，优先把额度留给核心难点任务！',
      unsynced: '本地战绩已入库，顺手点一下同步即可接通官方 5h / 周配额池～',
      cacheHigh: '缓存折射率 ' + cachePct + '%，省流表现相当不错！',
      heavy: '今日已累计输出 ' + formatCompactTokens(todayTokens) + ' tokens，战绩扎实！',
      normal: '全息遥测在线，随时配合攻克下一个问题！',
    },
  };

  const bank = linesByRole[role] || linesByRole.neon;
  if (ctxPct >= 85) return bank.ctxHigh;
  if (isLowQuota) return bank.quotaLow;
  if (unsynced) return bank.unsynced;
  if (cachePct >= 65) return bank.cacheHigh;
  if (todayTokens >= 500_000) return bank.heavy;
  return bank.normal;
}

function buildBattleReportSpec(model, roleId = 'neon') {
  const m = model || {};
  const today = m.today || {};
  const quota = m.quota || {};
  const cur = m.current || {};
  const heat = m.heatmap18w || {};
  const roleMeta = TELEMETRY_ROLE_META[roleId] || TELEMETRY_ROLE_META.neon;
  return {
    title: 'ANTIGRAVITY-TOOLS · 全息算力战报卡',
    subtitle: `${roleMeta.name} (${roleMeta.en}) · ${cur.model || 'Gemini 4'}`,
    contextPct: Number(cur.contextPct || 0),
    todayTokensText: formatCompactTokens(today.totalTokens || 0),
    cacheHitPct: Number(today.cacheHitPct || cur.cacheHitPct || 0),
    turns: Number(today.turns || 0),
    streakDays: Number(heat.currentStreakDays || 0),
    fiveHourText: quota.synced && quota.fiveHourRemainingPct !== null ? `${quota.fiveHourRemainingPct}%` : '未同步',
    weeklyText: quota.synced && quota.weeklyRemainingPct !== null ? `${quota.weeklyRemainingPct}%` : '未同步',
    commentary: pickNekoCommentary(m, roleId, true),
    accentHex: roleMeta.c1,
    secondaryHex: roleMeta.c2,
  };
}

function buildHostTelemetryDeckRuntimeSource() {
  const canvasPerfSnippet = buildCanvasPerfHelpersSnippet();
  const quotaSnippet = buildQuotaContextMonitorSnippet();
  return `(function initAgyTelemetryDeck(payload) {
  const KEY = '__agyTelemetryDeckV1';
  const STYLE_ID = 'agy-td-style-v1';
  const TRIGGER_ID = 'agy-td-trigger';
  const PANEL_ID = 'agy-td-panel';
  const CONE_CANVAS_ID = 'agy-td-beam-canvas';

  const initObj = payload && typeof payload === 'object' ? payload : {};
  if (window[KEY] && typeof window[KEY].update === 'function') {
    if (window[KEY].owner === initObj.owner) return window[KEY].update(initObj);
    try { window[KEY].destroy(); } catch {}
  }

  const TELEMETRY_DECK_PACK_META = ${JSON.stringify(TELEMETRY_DECK_PACK_META)};
  const TELEMETRY_ROLE_META = ${JSON.stringify(TELEMETRY_ROLE_META)};
  const TELEMETRY_LEGACY_ALIASES = ${JSON.stringify(TELEMETRY_LEGACY_ALIASES)};

  ${normalizeTelemetryDeckRenderer.toString()}
  ${formatCompactTokens.toString()}
  ${formatVelocityRate.toString()}
  ${formatDurationShort.toString()}
  ${pickNekoCommentary.toString()}
  ${buildBattleReportSpec.toString()}
  ${computeFloatingPosition.toString()}
${canvasPerfSnippet}
${quotaSnippet}
  const canvasPerf = createAgyCanvasPerfHelpers();

  const owner = String(initObj.owner || 'agy-tools');
  let mediaOrigin = String(initObj.mediaOrigin || '');
  let mediaToken = String(initObj.mediaToken || '');
  let renderer = normalizeTelemetryDeckRenderer(initObj.renderer || initObj.widgetSlots?.['telemetry-deck']);
  let roleId = /^(neon|hydrogen|carbon|claude|gpt)$/.test(String(initObj.role || '')) ? String(initObj.role) : 'neon';
  let performanceGuardEnabled = Boolean(initObj.performanceGuardEnabled);
  let panelOpen = false;
  let prismFacet = 0;
  let prismYaw = 0;
  let prismPitch = 0;
  let prismDrag = null;
  let stopped = false;
  let pollTimer = null;
  let coneRaf = 0;
  let coneLastDraw = 0;
  let particles = [];
  let model = initObj.overview || {
    ok: true,
    current: { model: 'gemini-4-neon', role: 'neon', contextPct: 24, usedTokens: 120000, contextLimit: 500000 },
    quota: { synced: false, fiveHourRemainingPct: null, weeklyRemainingPct: null, status: 'unsynced' },
    today: { totalTokens: 0, turns: 0, cacheHitPct: 0 },
    roles: { items: [], mvpRole: 'neon' },
    heatmap18w: { weeks: [], days: [], currentStreakDays: 0, activeDays: 0 },
    topSessions: [],
    velocity: { currentTokPerMin: 0, peakTokPerMin: 0, series: [] },
  };

  function notifyHost(type, extra) {
    try {
      if (typeof window.__agyToolsSend === 'function') {
        window.__agyToolsSend(JSON.stringify({ owner, type, ...(extra || {}) }));
      }
    } catch {}
  }

  function holoSpriteUrl(file) {
    if (!mediaOrigin || !file) return '';
    return mediaToken
      ? mediaOrigin + '/hive-sprites/' + file + '?token=' + encodeURIComponent(mediaToken)
      : mediaOrigin + '/hive-sprites/' + file;
  }

  function stopConeLoop() {
    if (coneRaf) {
      cancelAnimationFrame(coneRaf);
      coneRaf = 0;
    }
  }

  function stopPollTimer() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function removeEl(id) {
    const node = document.getElementById(id);
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }

  function ensureStyle() {
    let st = document.getElementById(STYLE_ID);
    const css = \`
#\${TRIGGER_ID} {
  position: fixed;
  z-index: 2147482410;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid rgba(56, 189, 248, 0.48);
  background: rgba(11, 16, 34, 0.88);
  color: #e0f2fe;
  font-family: "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  user-select: none;
  box-shadow: 0 6px 20px rgba(14, 165, 233, 0.25);
}
#\${TRIGGER_ID}:hover { border-color: #38bdf8; transform: translateY(-1px); }
#\${PANEL_ID} {
  position: fixed;
  z-index: 2147482430;
  width: 610px;
  max-width: calc(100vw - 24px);
  border-radius: 18px;
  border: 1px solid rgba(56, 189, 248, 0.42);
  background: radial-gradient(circle at 50% 96%, rgba(56, 189, 248, 0.16), rgba(9, 13, 28, 0.94) 68%);
  color: #f8fafc;
  font-family: "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
  padding: 12px 14px;
  box-shadow: 0 22px 54px rgba(4, 7, 20, 0.58);
  overflow: hidden;
}
#\${PANEL_ID}[data-td-renderer="holo-prism"] {
  border-color: rgba(167, 139, 250, 0.52);
  background: radial-gradient(circle at 50% 18%, rgba(167, 139, 250, 0.18), rgba(11, 15, 32, 0.94) 72%);
}
#\${PANEL_ID}[data-td-renderer="holo-nebula"] {
  border-color: rgba(52, 211, 153, 0.48);
  background: radial-gradient(circle at 50% 50%, rgba(16, 185, 129, 0.14), rgba(8, 12, 26, 0.95) 75%);
}
#\${PANEL_ID}[data-td-renderer="archive-console"] {
  width: 440px;
  border-color: rgba(250, 204, 21, 0.45);
}
#\${CONE_CANVAS_ID} {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
}
.agy-td-inner { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 9px; }
.agy-td-hdr { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.agy-td-title { font-size: 13px; font-weight: 800; color: #e0f2fe; }
.agy-td-tabs { display: flex; gap: 4px; flex-wrap: wrap; }
.agy-td-btn {
  border: 1px solid rgba(148, 163, 184, 0.32);
  background: rgba(30, 41, 59, 0.72);
  color: #e2e8f0;
  border-radius: 999px;
  padding: 3px 8px;
  font-size: 11px;
  cursor: pointer;
}
.agy-td-btn[aria-pressed="true"], .agy-td-btn:hover {
  border-color: #38bdf8;
  background: rgba(56, 189, 248, 0.24);
  color: #ffffff;
}
.agy-td-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.agy-td-stat {
  padding: 8px 9px;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(15, 23, 42, 0.56);
}
.agy-td-stat span { display: block; font-size: 10px; color: #94a3b8; }
.agy-td-stat strong { display: block; font-size: 14px; font-weight: 800; color: #f8fafc; margin-top: 2px; }
.agy-td-stat small { display: block; font-size: 9.5px; color: #7dd3fc; margin-top: 2px; }
.agy-td-roles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.agy-td-role {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 6px 4px;
  border-radius: 11px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(15, 23, 42, 0.5);
  text-align: center;
}
.agy-td-role img { width: 32px; height: 32px; object-fit: contain; }
.agy-td-role strong { font-size: 10.5px; color: #f1f5f9; }
.agy-td-role small { font-size: 9.5px; color: #94a3b8; }
.agy-td-heatmap {
  display: grid;
  grid-template-columns: repeat(18, minmax(0, 1fr));
  gap: 3px;
  padding: 7px 8px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.52);
  border: 1px solid rgba(148, 163, 184, 0.2);
}
.agy-td-hm-col { display: grid; grid-template-rows: repeat(7, 8px); gap: 3px; }
.agy-td-hm-cell { border-radius: 2px; background: rgba(148, 163, 184, 0.14); }
.agy-td-hm-cell[data-lv="1"] { background: rgba(56, 189, 248, 0.34); }
.agy-td-hm-cell[data-lv="2"] { background: rgba(56, 189, 248, 0.58); }
.agy-td-hm-cell[data-lv="3"] { background: rgba(167, 139, 250, 0.78); }
.agy-td-hm-cell[data-lv="4"] { background: #f472b6; }
.agy-td-commentary {
  padding: 7px 10px;
  border-radius: 10px;
  background: rgba(56, 189, 248, 0.1);
  border: 1px solid rgba(56, 189, 248, 0.28);
  font-size: 11.5px;
  color: #e0f2fe;
}
\`;
    if (!st) {
      st = document.createElement('style');
      st.id = STYLE_ID;
      st.setAttribute('data-agy-td-own', '1');
      (document.head || document.documentElement).appendChild(st);
    }
    if (st.textContent !== css) st.textContent = css;
  }

  function findTriggerPos() {
    const comp = document.getElementById('antigravity.agentSidePanelInputBox') || document.querySelector('[data-testid="agent-input-box"], .surface-composer');
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    if (comp && comp.getBoundingClientRect) {
      const r = comp.getBoundingClientRect();
      if (r.width > 0) {
        return { left: Math.max(12, Math.min(vw - 180, r.right - 160)), top: Math.max(12, r.top - 36) };
      }
    }
    return { left: Math.max(12, vw - 188), top: Math.max(24, vh - 96) };
  }

  const isHoloCanvasParadigm = (r) => r === 'holo-cone' || r === 'holo-prism' || r === 'holo-nebula';

  function startConeAnimation() {
    stopConeLoop();
    const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || performanceGuardEnabled;
    if (!panelOpen || document.hidden || !isHoloCanvasParadigm(renderer)) return;
    const canvas = document.getElementById(CONE_CANVAS_ID);
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;
    if (particles.length === 0) {
      for (let i = 0; i < 24; i += 1) {
        particles.push({ x: (i * 0.043) % 1, y: (i * 0.13) % 1, vy: 0.004 + (i % 4) * 0.0015, r: 1.3 + (i % 3) * 0.7 });
      }
    }

    const drawFrame = (tsSec) => {
      const w = canvas.clientWidth || 580;
      const h = canvas.clientHeight || 360;
      const dprMax = performanceGuardEnabled ? 1.25 : 2;
      const dpr = canvasPerf.clampDpr ? canvasPerf.clampDpr(window.devicePixelRatio || 1, dprMax) : Math.min(dprMax, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.clearRect(0, 0, w, h);

      if (renderer === 'holo-cone') {
        const grad = ctx2d.createLinearGradient(w * 0.5, h, w * 0.5, 0);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
        grad.addColorStop(0.55, 'rgba(139, 92, 246, 0.10)');
        grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx2d.fillStyle = grad;
        ctx2d.beginPath();
        ctx2d.moveTo(w * 0.34, h);
        ctx2d.lineTo(w * 0.66, h);
        ctx2d.lineTo(w * 0.94, 0);
        ctx2d.lineTo(w * 0.06, 0);
        ctx2d.closePath();
        ctx2d.fill();

        // Interference horizontal scanlines
        ctx2d.strokeStyle = 'rgba(125, 211, 252, 0.10)';
        ctx2d.lineWidth = 1;
        for (let sy = 14; sy < h; sy += 18) {
          ctx2d.beginPath();
          ctx2d.moveTo(w * 0.08, sy);
          ctx2d.lineTo(w * 0.92, sy);
          ctx2d.stroke();
        }

        ctx2d.fillStyle = 'rgba(125, 211, 252, 0.58)';
        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          if (!reduced) {
            p.y -= p.vy;
            if (p.y < 0) p.y = 1;
          }
          ctx2d.beginPath();
          ctx2d.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
          ctx2d.fill();
        }
      } else if (renderer === 'holo-prism') {
        // 3D wireframe Pepper's Ghost 4-sided crystal prism rotated by prismYaw & prismPitch + auto drift
        const yaw = ((prismYaw || 0) * Math.PI) / 180 + (reduced ? 0 : tsSec * 0.45);
        const pitch = ((prismPitch || 14) * Math.PI) / 180;
        const cx = w * 0.5;
        const cy = h * 0.52;
        const size = Math.min(w, h) * 0.38;
        const verts = [
          [0, -1.05, 0],
          [0, 1.05, 0],
          [0.95, 0, 0],
          [0, 0, 0.95],
          [-0.95, 0, 0],
          [0, 0, -0.95],
        ].map(([vx, vy, vz]) => {
          const cosY = Math.cos(yaw);
          const sinY = Math.sin(yaw);
          const rx = vx * cosY - vz * sinY;
          const rz = vx * sinY + vz * cosY;
          const cosP = Math.cos(pitch);
          const sinP = Math.sin(pitch);
          const ry = vy * cosP - rz * sinP;
          const rz2 = vy * sinP + rz * cosP;
          const persp = 3.2 / Math.max(1.2, 3.2 - rz2 * 0.8);
          return [cx + rx * size * persp, cy + ry * size * persp];
        });
        const edges = [
          [0, 2], [0, 3], [0, 4], [0, 5],
          [1, 2], [1, 3], [1, 4], [1, 5],
          [2, 3], [3, 4], [4, 5], [5, 2],
        ];
        ctx2d.strokeStyle = 'rgba(196, 181, 253, 0.34)';
        ctx2d.lineWidth = 1.4;
        for (let i = 0; i < edges.length; i += 1) {
          const [a, b] = edges[i];
          ctx2d.beginPath();
          ctx2d.moveTo(verts[a][0], verts[a][1]);
          ctx2d.lineTo(verts[b][0], verts[b][1]);
          ctx2d.stroke();
        }
        const facetGlow = ctx2d.createRadialGradient(cx, cy, 8, cx, cy, size * 1.1);
        facetGlow.addColorStop(0, 'rgba(167, 139, 250, 0.16)');
        facetGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx2d.fillStyle = facetGlow;
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, size * 1.1, 0, Math.PI * 2);
        ctx2d.fill();
      } else if (renderer === 'holo-nebula') {
        // Laser tether beam from bottom-right trigger corner to orbital nebula field
        const cx = w * 0.5;
        const cy = h * 0.5;
        const anchorX = w * 0.84;
        const anchorY = h;
        const tetherGrad = ctx2d.createLinearGradient(anchorX, anchorY, cx, cy);
        tetherGrad.addColorStop(0, 'rgba(52, 211, 153, 0.52)');
        tetherGrad.addColorStop(1, 'rgba(56, 189, 248, 0.08)');
        ctx2d.strokeStyle = tetherGrad;
        ctx2d.lineWidth = 2;
        ctx2d.beginPath();
        ctx2d.moveTo(anchorX, anchorY);
        ctx2d.lineTo(cx, cy);
        ctx2d.stroke();

        for (let rIdx = 0; rIdx < 2; rIdx += 1) {
          const rx = w * (0.28 + rIdx * 0.14);
          const ry = h * (0.22 + rIdx * 0.12);
          ctx2d.save();
          ctx2d.translate(cx, cy);
          ctx2d.rotate((reduced ? 0 : tsSec * (rIdx ? -0.18 : 0.24)) + rIdx * 0.4);
          ctx2d.strokeStyle = rIdx ? 'rgba(52, 211, 153, 0.28)' : 'rgba(56, 189, 248, 0.26)';
          ctx2d.lineWidth = 1.2;
          ctx2d.beginPath();
          ctx2d.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx2d.stroke();
          ctx2d.restore();
        }
      }
    };

    drawFrame(0);
    if (reduced) return;

    const draw = (ts) => {
      coneRaf = 0;
      if (stopped || !panelOpen || document.hidden || !isHoloCanvasParadigm(renderer) || performanceGuardEnabled) return;
      if (ts - coneLastDraw >= 33) {
        coneLastDraw = ts;
        drawFrame(ts * 0.001);
      }
      coneRaf = requestAnimationFrame(draw);
    };
    coneRaf = requestAnimationFrame(draw);
  }

  function exportBattleReportPng() {
    const spec = buildBattleReportSpec(model, roleId);
    const canvas = document.createElement('canvas');
    const dpr = canvasPerf.clampDpr ? canvasPerf.clampDpr(window.devicePixelRatio || 1, 2) : Math.min(2, window.devicePixelRatio || 1);
    const W = 960;
    const H = 540;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.55, '#1e1b4b');
    bg.addColorStop(1, '#090d16');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = spec.secondaryHex || '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px "Microsoft YaHei UI", sans-serif';
    ctx.fillText(spec.title, 48, 74);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '18px "Microsoft YaHei UI", sans-serif';
    ctx.fillText(spec.subtitle, 48, 108);
    const boxes = [
      { k: '上下文占用', v: spec.contextPct + '%' },
      { k: '今日吞吐', v: spec.todayTokensText },
      { k: '缓存折射', v: spec.cacheHitPct + '%' },
      { k: '5h / 周配额', v: spec.fiveHourText + ' / ' + spec.weeklyText },
    ];
    boxes.forEach((b, idx) => {
      const bx = 48 + idx * 220;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.fillRect(bx, 150, 200, 110);
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, 150, 200, 110);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '15px "Microsoft YaHei UI", sans-serif';
      ctx.fillText(b.k, bx + 16, 184);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px "Microsoft YaHei UI", sans-serif';
      ctx.fillText(b.v, bx + 16, 228);
    });
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '19px "Microsoft YaHei UI", sans-serif';
    ctx.fillText('“' + spec.commentary + '”', 48, 340);
    return canvas.toDataURL('image/png');
  }

  async function fetchOverview(force = false) {
    if (!mediaOrigin || stopped || (!panelOpen && !force)) return;
    try {
      const url = mediaOrigin + '/api/telemetry/overview?token=' + encodeURIComponent(mediaToken) + (force ? '&refresh=1' : '');
      const resp = await fetch(url);
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.ok) {
          model = data;
          renderTrigger();
          if (panelOpen) renderPanel();
        }
      }
    } catch {}
  }

  function renderTrigger() {
    if (renderer === 'native') {
      removeEl(TRIGGER_ID);
      return;
    }
    ensureStyle();
    let btn = document.getElementById(TRIGGER_ID);
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = TRIGGER_ID;
      btn.setAttribute('data-agy-td-own', '1');
      btn.onclick = () => {
        panelOpen = !panelOpen;
        if (panelOpen) fetchOverview(true);
        renderPanel();
      };
      document.body.appendChild(btn);
    }
    const meta = TELEMETRY_DECK_PACK_META.find((m) => m.id === renderer) || TELEMETRY_DECK_PACK_META[0];
    const ctxPct = Number(model?.current?.contextPct || 0);
    const qText = model?.quota?.synced && model?.quota?.effectiveRemainingPct !== null
      ? model.quota.effectiveRemainingPct + '%'
      : formatCompactTokens(model?.today?.totalTokens || 0);
    btn.textContent = meta.icon + ' 上下文 ' + ctxPct + '% · ' + qText;
    const pos = findTriggerPos();
    btn.style.left = Math.round(pos.left) + 'px';
    btn.style.top = Math.round(pos.top) + 'px';
  }

  function buildHeatmapNode() {
    const wrap = document.createElement('div');
    wrap.className = 'agy-td-heatmap';
    const weeks = Array.isArray(model?.heatmap18w?.weeks) ? model.heatmap18w.weeks : [];
    for (let w = 0; w < 18; w++) {
      const col = document.createElement('div');
      col.className = 'agy-td-hm-col';
      const days = weeks[w] || [];
      for (let d = 0; d < 7; d++) {
        const cell = document.createElement('span');
        cell.className = 'agy-td-hm-cell';
        const lv = days[d]?.level || 0;
        cell.setAttribute('data-lv', String(lv));
        if (days[d]?.date) cell.title = days[d].date + ' · ' + formatCompactTokens(days[d].totalTokens || 0);
        col.appendChild(cell);
      }
      wrap.appendChild(col);
    }
    return wrap;
  }

  function buildRolesNode() {
    const wrap = document.createElement('div');
    wrap.className = 'agy-td-roles';
    const itemMap = model?.roles || {};
    ['neon', 'hydrogen', 'carbon', 'claude', 'gpt'].forEach((rk) => {
      const rm = TELEMETRY_ROLE_META[rk];
      const stats = itemMap[rk] || { totalTokens: 0, turns: 0 };
      const card = document.createElement('div');
      card.className = 'agy-td-role';
      const img = document.createElement('img');
      img.alt = rm.en;
      const url = holoSpriteUrl(rm.holo);
      if (url) img.src = url;
      img.onerror = () => { try { img.style.display = 'none'; } catch {} };
      const stName = document.createElement('strong');
      stName.textContent = rm.symbol + ' ' + rm.name + (itemMap.mvpRole === rk ? ' 👑' : '');
      const stTok = document.createElement('small');
      stTok.textContent = formatCompactTokens(stats.totalTokens || 0) + ' · ' + (stats.turns || 0) + '轮';
      card.append(img, stName, stTok);
      wrap.appendChild(card);
    });
    return wrap;
  }

  function renderPanel() {
    if (!panelOpen || renderer === 'native') {
      stopConeLoop();
      removeEl(PANEL_ID);
      return;
    }
    ensureStyle();
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = document.createElement('div');
      panel.id = PANEL_ID;
      panel.setAttribute('data-agy-td-own', '1');
      panel.addEventListener('wheel', (e) => {
        if (renderer === 'holo-prism') {
          e.preventDefault();
          prismFacet = (prismFacet + (e.deltaY > 0 ? 1 : 3)) % 4;
          renderPanel();
        }
      }, { passive: false });
      panel.addEventListener('pointerdown', (e) => {
        if (renderer !== 'holo-prism' || e.target?.closest?.('button')) return;
        prismDrag = { x: Number(e.clientX) || 0, y: Number(e.clientY) || 0, startYaw: prismYaw, startPitch: prismPitch };
      });
      panel.addEventListener('pointermove', (e) => {
        if (!prismDrag || renderer !== 'holo-prism') return;
        const dx = (Number(e.clientX) || 0) - prismDrag.x;
        const dy = (Number(e.clientY) || 0) - prismDrag.y;
        prismYaw = Math.max(-42, Math.min(42, Math.round(prismDrag.startYaw + dx * 0.28)));
        prismPitch = Math.max(-18, Math.min(18, Math.round(prismDrag.startPitch - dy * 0.16)));
        panel.style.transform = 'perspective(860px) rotateX(' + prismPitch + 'deg) rotateY(' + prismYaw + 'deg)';
      });
      const finishPrismDrag = (e) => {
        if (!prismDrag) return;
        const dx = (Number(e?.clientX) || prismDrag.x) - prismDrag.x;
        prismDrag = null;
        if (Math.abs(dx) >= 48) {
          prismFacet = (prismFacet + (dx < 0 ? 1 : 3)) % 4;
          renderPanel();
        }
      };
      panel.addEventListener('pointerup', finishPrismDrag);
      panel.addEventListener('pointercancel', () => { prismDrag = null; });
      document.body.appendChild(panel);
    }
    panel.setAttribute('data-td-renderer', renderer);
    panel.style.transform = renderer === 'holo-prism'
      ? ('perspective(860px) rotateX(' + prismPitch + 'deg) rotateY(' + prismYaw + 'deg)')
      : '';
    const trig = document.getElementById(TRIGGER_ID);
    const tRect = trig ? trig.getBoundingClientRect() : { left: 620, top: 680, right: 780, bottom: 710, width: 160, height: 30 };
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const estW = renderer === 'archive-console' ? 440 : 610;
    const estH = renderer === 'archive-console' ? 190 : 410;
    const pos = computeFloatingPosition({
      anchorRect: tRect,
      floatingRect: { width: estW, height: estH },
      viewport: { width: vw, height: vh },
      preferredPlacement: 'top',
      offset: 12,
      padding: 14,
    });
    panel.style.left = pos.left + 'px';
    panel.style.top = pos.top + 'px';
    panel.replaceChildren();

    if (isHoloCanvasParadigm(renderer)) {
      const cvs = document.createElement('canvas');
      cvs.id = CONE_CANVAS_ID;
      panel.appendChild(cvs);
    }

    const inner = document.createElement('div');
    inner.className = 'agy-td-inner';

    const hdr = document.createElement('div');
    hdr.className = 'agy-td-hdr';
    const meta = TELEMETRY_DECK_PACK_META.find((m) => m.id === renderer) || TELEMETRY_DECK_PACK_META[0];
    const title = document.createElement('span');
    title.className = 'agy-td-title';
    title.textContent = meta.icon + ' ' + meta.label + ' · 全息遥测观测台';

    const tabs = document.createElement('div');
    tabs.className = 'agy-td-tabs';
    TELEMETRY_DECK_PACK_META.forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'agy-td-btn';
      b.setAttribute('aria-pressed', m.id === renderer ? 'true' : 'false');
      b.textContent = m.icon + ' ' + m.short;
      b.onclick = () => {
        renderer = m.id;
        notifyHost('hive-slot-change', { slotId: 'telemetry-deck', packId: m.packId });
        if (renderer === 'native') panelOpen = false;
        renderTrigger();
        renderPanel();
      };
      tabs.appendChild(b);
    });
    const pngBtn = document.createElement('button');
    pngBtn.type = 'button';
    pngBtn.className = 'agy-td-btn';
    pngBtn.textContent = '📸 战报PNG';
    pngBtn.onclick = () => {
      const url = exportBattleReportPng();
      const note = panel.querySelector('.agy-td-commentary');
      if (!url) {
        if (note) note.textContent = '战报生成失败';
        return;
      }
      const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
      const filename = 'antigravity-battle-report-' + stamp + '.png';
      let downloaded = false;
      try {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
        downloaded = true;
      } catch {}
      const kb = Math.round(url.length / 1024);
      if (note) {
        note.textContent = downloaded
          ? '✦ 战报 PNG 已下载：' + filename + ' (' + kb + ' KB)'
          : '✦ 战报 PNG 已生成 (' + kb + ' KB)';
      }
    };
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'agy-td-btn';
    closeBtn.textContent = '✕';
    closeBtn.onclick = () => { panelOpen = false; renderPanel(); };
    tabs.append(pngBtn, closeBtn);
    hdr.append(title, tabs);
    inner.appendChild(hdr);

    if (renderer === 'archive-console') {
      const card = document.createElement('div');
      card.className = 'agy-td-commentary';
      card.textContent = '今日累计 ' + formatCompactTokens(model?.today?.totalTokens || 0) + ' tokens · 缓存率 ' + (model?.today?.cacheHitPct || 0) + '% · 上下文 ' + (model?.current?.contextPct || 0) + '%';
      const hubBtn = document.createElement('button');
      hubBtn.type = 'button';
      hubBtn.className = 'agy-td-btn';
      hubBtn.textContent = '↗ 打开 Antigravity-tools 上下文与配额控制台';
      hubBtn.onclick = () => notifyHost('hive-open-hub-tab', { tab: 'context' });
      inner.append(card, hubBtn);
      panel.appendChild(inner);
      return;
    }

    const quota = model?.quota || {};
    const f5 = quota.fiveHourForecast;
    const fw = quota.weeklyForecast;
    const metrics = document.createElement('div');
    metrics.className = 'agy-td-metrics';
    const statItems = [
      { k: '上下文占用', v: (model?.current?.contextPct || 0) + '%', s: formatCompactTokens(model?.current?.usedTokens || 0) + ' / ' + formatCompactTokens(model?.current?.contextLimit || 500000) },
      { k: '5h 配额 & 预测', v: quota.synced && quota.fiveHourRemainingPct !== null ? quota.fiveHourRemainingPct + '%' : '未同步', s: f5?.etaToEmptyMs ? ('预计 ' + formatDurationShort(f5.etaToEmptyMs)) : '点击同步宿主面板' },
      { k: '周配额 & 预测', v: quota.synced && quota.weeklyRemainingPct !== null ? quota.weeklyRemainingPct + '%' : '未同步', s: fw?.etaToEmptyMs ? ('预计 ' + formatDurationShort(fw.etaToEmptyMs)) : ('吞吐 ' + formatVelocityRate(model?.velocity?.currentTokPerMin || 0)) },
      { k: '今日算力 & 缓存', v: formatCompactTokens(model?.today?.totalTokens || 0), s: '缓存折射 ' + (model?.today?.cacheHitPct || 0) + '% · 连续 ' + (model?.heatmap18w?.currentStreakDays || 0) + '天' },
    ];
    statItems.forEach((it) => {
      const box = document.createElement('div');
      box.className = 'agy-td-stat';
      const sp = document.createElement('span'); sp.textContent = it.k;
      const st = document.createElement('strong'); st.textContent = it.v;
      const sm = document.createElement('small'); sm.textContent = it.s;
      box.append(sp, st, sm);
      metrics.appendChild(box);
    });
    inner.appendChild(metrics);

    if (renderer === 'holo-prism') {
      const facetNames = ['01 概览与双池预测', '02 五大角色星轨光雕', '03 十八周星海热力图', '04 双池战报点评'];
      const facetBar = document.createElement('div');
      facetBar.className = 'agy-td-tabs';
      facetNames.forEach((fn, idx) => {
        const fb = document.createElement('button');
        fb.type = 'button';
        fb.className = 'agy-td-btn';
        fb.setAttribute('aria-pressed', prismFacet === idx ? 'true' : 'false');
        fb.textContent = fn;
        fb.onclick = () => { prismFacet = idx; renderPanel(); };
        facetBar.appendChild(fb);
      });
      inner.appendChild(facetBar);
    }

    if (renderer === 'holo-nebula') {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 560 72');
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '64');
      const r1 = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      r1.setAttribute('cx', '280'); r1.setAttribute('cy', '36'); r1.setAttribute('rx', '220'); r1.setAttribute('ry', '26');
      r1.setAttribute('fill', 'none'); r1.setAttribute('stroke', 'rgba(52,211,153,0.45)'); r1.setAttribute('stroke-width', '1.5');
      const r2 = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      r2.setAttribute('cx', '280'); r2.setAttribute('cy', '36'); r2.setAttribute('rx', '145'); r2.setAttribute('ry', '18');
      r2.setAttribute('fill', 'none'); r2.setAttribute('stroke', 'rgba(56,189,248,0.55)'); r2.setAttribute('stroke-width', '1.5');
      svg.append(r1, r2);
      inner.appendChild(svg);
    }

    if (renderer !== 'holo-prism' || prismFacet === 1 || prismFacet === 0) inner.appendChild(buildRolesNode());
    if (renderer !== 'holo-prism' || prismFacet === 2 || prismFacet === 0) inner.appendChild(buildHeatmapNode());

    const comm = document.createElement('div');
    comm.className = 'agy-td-commentary';
    comm.textContent = pickNekoCommentary(model, model?.current?.role || roleId, true);
    inner.appendChild(comm);
    panel.appendChild(inner);

    try {
      const pr = panel.getBoundingClientRect();
      const maxL = Math.max(14, (window.innerWidth || 1280) - pr.width - 14);
      const maxT = Math.max(14, Math.min(tRect.top - pr.height - 10, (window.innerHeight || 800) - pr.height - 14));
      const clampedL = Math.max(14, Math.min(maxL, parseFloat(panel.style.left) || 14));
      const clampedT = Math.max(14, Math.min(maxT, parseFloat(panel.style.top) || 14));
      panel.style.left = Math.round(clampedL) + 'px';
      panel.style.top = Math.round(clampedT) + 'px';
    } catch {}

    if (isHoloCanvasParadigm(renderer)) startConeAnimation();
    else stopConeLoop();
  }

  function syncPolling() {
    stopPollTimer();
    if (!stopped && renderer !== 'native' && panelOpen && !document.hidden) {
      pollTimer = setInterval(() => fetchOverview(false), 10000);
    }
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stopConeLoop();
      stopPollTimer();
    } else {
      syncPolling();
      if (panelOpen && isHoloCanvasParadigm(renderer)) startConeAnimation();
    }
  }

  function update(nextPayload) {
    const p = nextPayload && typeof nextPayload === 'object' ? nextPayload : {};
    if (typeof p.mediaOrigin === 'string') mediaOrigin = p.mediaOrigin;
    if (typeof p.mediaToken === 'string') mediaToken = p.mediaToken;
    if (p.overview && typeof p.overview === 'object') model = p.overview;
    if (p.performanceGuardEnabled !== undefined) performanceGuardEnabled = Boolean(p.performanceGuardEnabled);
    renderer = normalizeTelemetryDeckRenderer(p.renderer || p.widgetSlots?.['telemetry-deck']);
    if (/^(neon|hydrogen|carbon|claude|gpt)$/.test(String(p.role || ''))) roleId = String(p.role);
    if (renderer === 'native') panelOpen = false;
    renderTrigger();
    renderPanel();
    syncPolling();
    return status();
  }

  function status() {
    return {
      installed: !stopped,
      owner,
      renderer,
      panelOpen,
      prismFacet,
      prismYaw,
      prismPitch,
      performanceGuardEnabled,
      triggerMounted: Boolean(document.getElementById(TRIGGER_ID)),
      panelMounted: Boolean(document.getElementById(PANEL_ID)),
      pollingActive: Boolean(pollTimer),
    };
  }

  function destroy() {
    stopped = true;
    panelOpen = false;
    prismDrag = null;
    stopConeLoop();
    stopPollTimer();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    document.querySelectorAll('[data-agy-td-own="1"], #' + STYLE_ID).forEach((el) => el.remove?.());
    try { delete window[KEY]; } catch { window[KEY] = undefined; }
    return { destroyed: true };
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  renderTrigger();

  window[KEY] = {
    owner,
    update,
    setRenderer: (r) => { renderer = normalizeTelemetryDeckRenderer(r); if (renderer === 'native') panelOpen = false; renderTrigger(); renderPanel(); syncPolling(); return status(); },
    setPrismAngles: (yaw, pitch) => {
      prismYaw = Math.max(-42, Math.min(42, Math.round(Number(yaw) || 0)));
      prismPitch = Math.max(-18, Math.min(18, Math.round(Number(pitch) || 0)));
      if (panelOpen && renderer === 'holo-prism') renderPanel();
      return status();
    },
    openPanel: () => { if (renderer === 'native') renderer = 'holo-cone'; panelOpen = true; renderTrigger(); renderPanel(); syncPolling(); return status(); },
    closePanel: () => { panelOpen = false; renderPanel(); syncPolling(); return status(); },
    togglePanel: () => { panelOpen = !panelOpen; if (panelOpen && renderer === 'native') renderer = 'holo-cone'; renderTrigger(); renderPanel(); syncPolling(); return status(); },
    setOverviewData: (data) => { if (data && typeof data === 'object') { model = data; renderTrigger(); if (panelOpen) renderPanel(); } return status(); },
    exportBattleReportPng,
    status,
    destroy,
  };
  return window[KEY].status();
})`;
}

function buildHostTelemetryDeckBootstrapScript(payload = {}) {
  return `(${buildHostTelemetryDeckRuntimeSource()})(${JSON.stringify(payload || {})})`;
}

module.exports = {
  TELEMETRY_DECK_PACK_META,
  TELEMETRY_ROLE_META,
  TELEMETRY_LEGACY_ALIASES,
  normalizeTelemetryDeckRenderer,
  formatCompactTokens,
  formatVelocityRate,
  formatDurationShort,
  pickNekoCommentary,
  buildBattleReportSpec,
  buildHostTelemetryDeckRuntimeSource,
  buildHostTelemetryDeckBootstrapScript,
};
