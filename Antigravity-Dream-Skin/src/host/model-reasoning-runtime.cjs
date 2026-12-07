/**
 * @file G-009 Model Selector (9 Panels) + 4-Paradigm Reasoning Control & Serial Native-Menu Queue (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/host-model-reasoning-runtime.mjs) under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Avoids relational pseudo-selectors and innerText; uses `.textContent` and `/hive-sprites/*` media URLs (zero base64).
 */

const { buildHostOverlayHelpersSnippet } = require('../../../shared/overlay-motion-tokens.cjs');

const EFFORT_ORDER = Object.freeze(['minimal', 'low', 'medium', 'high', 'xhigh', 'max']);

const MODEL_REASONING_STYLE_META = Object.freeze([
  {
    id: 'constellation',
    label: '北斗星穹',
    shortLabel: '北斗星',
    icon: '✧',
    triggerHint: '迷你北斗七星',
    desc: '经典北斗七星纯单链（一颗连一颗）：3 颗暗星逐级点亮 × 天枢常亮升华主星',
  },
  {
    id: 'astrolabe-arc',
    label: '星穹星盘弧',
    shortLabel: '星盘弧',
    icon: '✦',
    triggerHint: '迷你弧星钻',
    desc: '0 背板全息星盘弧 × 124° 弧线激光直连中央冰透彩钻',
  },
  {
    id: 'gravity-core',
    label: '引力共振环',
    shortLabel: '引力环',
    icon: '◎',
    triggerHint: '小圆引力核',
    desc: 'Antigravity 同心全息星轨引力环 × 居中冰透彩钻逐层充能',
  },
  {
    id: 'crystal-array',
    label: '算力晶簇阵',
    shortLabel: '晶簇阵',
    icon: '❖',
    triggerHint: '迷你多钻点数',
    desc: '彻底无轨道：尺寸递增悬浮冰透彩钻 × 流光光桥滑扫点亮',
  },
  {
    id: 'native',
    label: '原版原生',
    shortLabel: '原生',
    icon: '↺',
    triggerHint: '原版单按钮',
    desc: '恢复 Antigravity 原版原生菜单，不注入推理新形态',
  },
]);

const GACHA_MODEL_REASONING_POOL = Object.freeze([
  'constellation',
  'astrolabe-arc',
  'gravity-core',
  'crystal-array',
]);

const LEGACY_MODEL_STYLE_ALIASES = Object.freeze({
  'neko-astral': 'constellation',
  'crystal-glass': 'gravity-core',
  'tactical-card': 'crystal-array',
  'horology-vernier': 'crystal-array',
});

const CONSTELLATION_SLOT_POINTS = Object.freeze([
  { x: 106, y: 92 },
  { x: 122, y: 66 },
  { x: 162, y: 48 },
  { x: 208, y: 32 },
]);

const MODEL_SELECTOR_RENDERER_META = Object.freeze([
  { id: 'constellation-tree', packId: 'official-ms-constellation-tree', icon: '✶', label: '星座跃迁光树', short: '星光树', frameless: true },
  { id: 'celestial-arc', packId: 'official-ms-celestial-arc', icon: '⌒', label: '星穹光弧扇', short: '光弧扇', frameless: true },
  { id: 'floating-silk', packId: 'official-ms-floating-silk', icon: '〰', label: '悬浮光丝阶梯', short: '光丝梯', frameless: true },
  { id: 'orbital-halo', packId: 'official-ms-orbital-halo', icon: '◎', label: '环轨星穹舞台', short: '环轨台', frameless: true },
  { id: 'aurora-stream', packId: 'official-ms-aurora-stream', icon: '≈', label: '横向极光光羽带', short: '极光带', frameless: true },
  { id: 'character-roster', packId: 'official-ms-character-roster', icon: '🐾', label: '猫娘点将编队台', short: '点将台' },
  { id: 'element-matrix', packId: 'official-ms-element-matrix', icon: '◈', label: '星穹元素晶格舱', short: '元素舱' },
  { id: 'galaxy-map', packId: 'official-ms-galaxy-map', icon: '✦', label: '宇宙星系跃迁图', short: '星系图' },
  { id: 'prism-fan', packId: 'official-ms-prism-fan', icon: '🃏', label: '棱镜光卡扇', short: '光卡扇' },
  { id: 'native', packId: 'native', icon: '↺', label: '原版原生列表', short: '原生' },
]);

function normalizeModelReasoningStyle(raw) {
  const s = String(raw || '').trim().toLowerCase();
  const aliasMap = {
    'official-rc-constellation': 'constellation',
    'official-rc-astrolabe-arc': 'astrolabe-arc',
    'official-rc-gravity-core': 'gravity-core',
    'official-rc-crystal-array': 'crystal-array',
  };
  const unprefixed = aliasMap[s] || s;
  const mapped = LEGACY_MODEL_STYLE_ALIASES[unprefixed] || unprefixed;
  if (
    mapped === 'constellation' ||
    mapped === 'astrolabe-arc' ||
    mapped === 'gravity-core' ||
    mapped === 'crystal-array' ||
    mapped === 'native'
  ) {
    return mapped;
  }
  return 'native';
}

function normalizeModelSelectorRenderer(raw) {
  const s = String(raw || '').trim().toLowerCase();
  const map = {
    'official-ms-character-roster': 'character-roster',
    'character-roster': 'character-roster',
    'official-ms-element-matrix': 'element-matrix',
    'element-matrix': 'element-matrix',
    'official-ms-galaxy-map': 'galaxy-map',
    'galaxy-map': 'galaxy-map',
    'official-ms-prism-fan': 'prism-fan',
    'prism-fan': 'prism-fan',
    'official-ms-celestial-arc': 'celestial-arc',
    'celestial-arc': 'celestial-arc',
    'official-ms-constellation-tree': 'constellation-tree',
    'constellation-tree': 'constellation-tree',
    'official-ms-floating-silk': 'floating-silk',
    'floating-silk': 'floating-silk',
    'official-ms-orbital-halo': 'orbital-halo',
    'orbital-halo': 'orbital-halo',
    'official-ms-aurora-stream': 'aurora-stream',
    'aurora-stream': 'aurora-stream',
    'custom-css': 'custom-css',
    native: 'native',
  };
  return map[s] || 'native';
}

function classifyModelFamily(rawText) {
  const s = String(rawText || '').trim();
  if (!s) return '';
  const low = s.toLowerCase();
  if (/(?:using\s+your\b.*\bapi\s+key|manage\s+api\s+key|upgrade\s+for\s+access|upgrade\s+to\s+ai\s+(?:pro|ultra)|view\s+plans|not\s+available\s+on\s+your\s+plan|\bview\s+usage\b|context\s+window)/i.test(low)) {
    return '';
  }
  if (/(?:orchestrator|总管编排|编排模式|编排喵)/i.test(s)) return 'orchestrator';
  if (/\bneon\b|氖基米/i.test(low)) return 'neon';
  if (/\bcarbon\b|碳基米/i.test(low)) return 'carbon';
  if (/\bargon\b|氩基米/i.test(low)) return 'argon';
  if (/\bhydrogen\b|氢基米/i.test(low)) return 'hydrogen';
  if (/\bflash\b|闪基米/i.test(low)) return 'flash';
  if (/\bclaude\b|\bopus\b|\bsonnet\b|\bhaiku\b|克劳德/i.test(low)) return 'claude';
  if (/\bgpt\b|\bo1\b|\bo3\b|\bo4\b|\bsol\b|\bastra\b|小龙/i.test(low)) return 'gpt';
  if (/\bgemini\b/i.test(low)) return 'neon';
  return '';
}

function classifyEffortLevel(rawText, exactOnly = false) {
  const s = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (exactOnly) {
    if (/^(?:extra\s*high|xhigh|x-high|极高|超高)$/i.test(s)) return 'xhigh';
    if (/^(?:max|maximum|最高|满血)$/i.test(s)) return 'max';
    if (/^(?:high|高|深度)$/i.test(s)) return 'high';
    if (/^(?:medium|med|中|标准|均衡)$/i.test(s)) return 'medium';
    if (/^(?:low|低|轻量)$/i.test(s)) return 'low';
    if (/^(?:minimal|min|极低|关闭|无)$/i.test(s)) return 'minimal';
    return '';
  }
  if (/(?:extra\s*high|\bxhigh\b|\bx-high\b|(?:\s|^)极高(?:\s|$))/i.test(s)) return 'xhigh';
  if (/(?:\bmax\b|\bmaximum\b|(?:\s|^)最高(?:\s|$))/i.test(s)) return 'max';
  if (/(?:\bhigh\b|\(high\)|(?:\s|^)高(?:\s|$))/i.test(s)) return 'high';
  if (/(?:\bmedium\b|\(medium\)|(?:\s|^)中(?:\s|$))/i.test(s)) return 'medium';
  if (/(?:\bminimal\b|\(minimal\)|(?:\s|^)极低(?:\s|$))/i.test(s)) return 'minimal';
  if (/(?:\blow\b|\(low\)|(?:\s|^)低(?:\s|$))/i.test(s)) return 'low';
  return '';
}

function classifyModelStatusTag(rawText) {
  const s = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!s || s.length > 24) return '';
  if (/^(?:new|上新|新|新品)$/i.test(s)) return 'new';
  if (/^(?:leaving soon|deprecated|即将下线|即将退场|即将停用)$/i.test(s)) return 'leaving';
  if (/^(?:notice|beta|preview|提示|说明|测试版)$/i.test(s)) return 'notice';
  return '';
}

function formatEffortLabel(level, isZh = true) {
  const mapZh = { minimal: '极低', low: '低', medium: '中', high: '高', xhigh: '极高', max: '最高' };
  const mapEn = { minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra High', max: 'Max' };
  const k = String(level || '').toLowerCase();
  if (isZh) return mapZh[k] || '中';
  return mapEn[k] || 'Medium';
}

function parseModelTriggerInfo(rawText) {
  const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
  const family = classifyModelFamily(clean);
  let effort = classifyEffortLevel(clean, false);
  const isOrchestrator = family === 'orchestrator';
  const isFixedParenModel = /\b(?:gpt-oss|o1-mini|o3-mini)\b/i.test(clean) || /\((?:minimal|low|medium|high|max)\)/i.test(clean);

  let stripped = clean;
  for (let i = 0; i < 3; i++) {
    const before = stripped;
    stripped = stripped
      .replace(/\s*(?:leaving\s+soon|即将下线|即将退场|即将停用|上新|新品|notice|提示|\bnew\b)\s*$/i, '')
      .trim();
    if (!effort) {
      const mTail = stripped.match(/(?:extra\s*high|xhigh|x-high|minimal|low|medium|high|max|极高|超高|极低|最高|高|中|低)$/i);
      if (mTail) {
        const hit = classifyEffortLevel(mTail[0], true);
        if (hit) effort = hit;
      }
    }
    stripped = stripped
      .replace(/\s*(?:\((?:minimal|low|medium|high|extra\s*high|xhigh|max)\)|(?:extra\s*high|xhigh|minimal|low|medium|high|max)|(?:极低|低|中|极高|高|最高))\s*$/i, '')
      .trim();
    if (stripped === before) break;
  }

  const locked = isOrchestrator || isFixedParenModel || !effort;
  let lockReason = '';
  if (isOrchestrator) {
    lockReason = '编排模式自动调度推理，请点左侧切规划模型';
  } else if (isFixedParenModel) {
    lockReason = '该模型为固定推理档位';
  } else if (!effort) {
    lockReason = '当前模型暂不支持切换推理档位';
  }
  const modelBaseName = stripped || clean;
  return {
    modelBaseName,
    family,
    effort: effort || 'medium',
    locked,
    isOrchestrator,
    lockReason,
  };
}

function resolveDefaultModelLevels(info) {
  const key = String(info?.modelBaseName || '').toLowerCase();
  const isFourLevelModel = !info?.isOrchestrator && /gemini\s*4\s*neon/i.test(key);
  const base = isFourLevelModel ? ['low', 'medium', 'high', 'xhigh'] : ['low', 'medium', 'high'];
  if (info?.effort && !base.includes(info.effort) && EFFORT_ORDER.includes(info.effort)) {
    return [...base, info.effort].sort((a, b) => EFFORT_ORDER.indexOf(a) - EFFORT_ORDER.indexOf(b));
  }
  return base;
}

function resolveSliderRatio(levels, currentLevel) {
  const list = Array.isArray(levels) && levels.length > 0 ? levels : ['low', 'medium', 'high'];
  if (list.length === 1) return 100;
  const idx = list.indexOf(currentLevel);
  const safeIdx = idx >= 0 ? idx : Math.min(list.length - 1, Math.floor(list.length / 2));
  return Math.round((safeIdx / (list.length - 1)) * 1000) / 10;
}

function resolveEffortFromRatio(levels, ratio) {
  const list = Array.isArray(levels) && levels.length > 0 ? levels : ['low', 'medium', 'high'];
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0.5));
  const idx = Math.round(clamped * (list.length - 1));
  return list[Math.max(0, Math.min(list.length - 1, idx))] || list[0];
}

function stepEffortLevel(levels, currentLevel, delta) {
  const list = Array.isArray(levels) && levels.length > 0 ? levels : ['low', 'medium', 'high'];
  const idx = list.indexOf(currentLevel);
  const baseIdx = idx >= 0 ? idx : Math.min(list.length - 1, Math.floor(list.length / 2));
  const nextIdx = Math.max(0, Math.min(list.length - 1, baseIdx + (delta >= 0 ? 1 : -1)));
  return list[nextIdx] || list[baseIdx];
}

function resolveAstrolabeEffortFromPoint(levels, dx, dy) {
  const list = Array.isArray(levels) && levels.length > 0 ? levels : ['low', 'medium', 'high'];
  if (list.length === 1) return list[0];
  let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (deg > 0) deg = dx < 0 ? -180 : 0;
  const startDeg = -152;
  const endDeg = -28;
  const ratio = (deg - startDeg) / (endDeg - startDeg);
  return resolveEffortFromRatio(list, ratio);
}

function resolveConstellationEffortFromPoint(levels, x, y) {
  const list = Array.isArray(levels) && levels.length > 0 ? levels : ['low', 'medium', 'high'];
  const pts = [
    { x: 106, y: 92 },
    { x: 122, y: 66 },
    { x: 162, y: 48 },
    { x: 208, y: 32 },
  ];
  const activePts = list.length <= 3 ? pts.slice(0, list.length) : pts;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < Math.min(list.length, activePts.length); i++) {
    const dx = x - activePts[i].x;
    const dy = y - activePts[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist) {
      bestDist = d2;
      bestIdx = i;
    }
  }
  return list[bestIdx] || list[0];
}

function pickNextGachaModelStyle(currentStyle, rng = Math.random) {
  const norm = normalizeModelReasoningStyle(currentStyle);
  const pool = GACHA_MODEL_REASONING_POOL.filter((id) => id !== norm);
  const candidates = pool.length > 0 ? pool : GACHA_MODEL_REASONING_POOL;
  const r = Number(typeof rng === 'function' ? rng() : Math.random());
  const idx = Math.max(0, Math.min(candidates.length - 1, Math.floor((Number.isFinite(r) ? r : 0) * candidates.length)));
  return candidates[idx] || 'astrolabe-arc';
}

function computeSliderPopoverLayout(params) {
  const p = params || {};
  const compRect = p.compRect || { left: 0, top: 0, right: 0, bottom: 0 };
  const vw = Number(p.vw) || 1280;
  const vh = Number(p.vh) || 800;
  const popW = Number(p.popW) || 272;
  const popH = Number(p.popH) || 128;
  const convLeft = p.convRect && Number.isFinite(p.convRect.left) ? Math.max(0, p.convRect.left) : 0;
  const convRight = p.convRect && Number.isFinite(p.convRect.right) ? Math.min(vw, p.convRect.right) : vw;
  const leftSpace = compRect.left - convLeft;
  const rightSpace = convRight - compRect.right;
  const extraDrop = p.style === 'gravity-core' ? 14 : 4;
  const sideBottom = Math.max(4, vh - compRect.bottom - extraDrop);

  if (leftSpace >= popW + 16) {
    return {
      left: Math.round(Math.max(convLeft + 8, compRect.left - popW - 12)),
      bottom: Math.round(sideBottom),
      dock: 'left',
    };
  }
  if (rightSpace >= popW + 16) {
    return {
      left: Math.round(Math.min(convRight - popW - 8, compRect.right + 12)),
      bottom: Math.round(sideBottom),
      dock: 'right',
    };
  }
  const minLeft = convLeft + 8;
  const maxLeft = Math.max(minLeft, convRight - popW - 8);
  const baseBottom = Math.max(14, vh - compRect.top + 10);
  const dockRect = p.dockRect;
  const hasVisibleDock = Boolean(
    dockRect &&
    Number.isFinite(dockRect.left) &&
    Number.isFinite(dockRect.right) &&
    Number.isFinite(dockRect.top) &&
    Number.isFinite(dockRect.bottom) &&
    (dockRect.right - dockRect.left) > 20 &&
    (dockRect.bottom - dockRect.top) > 16 &&
    dockRect.bottom >= compRect.top - 48 &&
    dockRect.top <= compRect.bottom
  );

  if (hasVisibleDock) {
    const gap = 10;
    const compMid = (compRect.left + compRect.right) / 2;
    const dockMid = (dockRect.left + dockRect.right) / 2;
    const dockOnRight = dockMid > compMid;
    const rightSlotMin = Math.max(minLeft, dockRect.right + gap);
    const leftSlotMax = Math.min(maxLeft, dockRect.left - popW - gap);
    const canFitRightOfDock = rightSlotMin <= maxLeft;
    const canFitLeftOfDock = leftSlotMax >= minLeft;

    if (!dockOnRight && canFitRightOfDock) {
      const targetLeft = Math.min(maxLeft, Math.max(rightSlotMin, compRect.right - popW));
      return { left: Math.round(targetLeft), bottom: Math.round(baseBottom), dock: 'top' };
    }
    if (dockOnRight && canFitLeftOfDock) {
      const targetLeft = Math.max(minLeft, Math.min(leftSlotMax, compRect.left));
      return { left: Math.round(targetLeft), bottom: Math.round(baseBottom), dock: 'top' };
    }
    if (canFitRightOfDock) {
      const targetLeft = Math.min(maxLeft, Math.max(rightSlotMin, compRect.right - popW));
      return { left: Math.round(targetLeft), bottom: Math.round(baseBottom), dock: 'top' };
    }
    if (canFitLeftOfDock) {
      const targetLeft = Math.max(minLeft, Math.min(leftSlotMax, compRect.left));
      return { left: Math.round(targetLeft), bottom: Math.round(baseBottom), dock: 'top' };
    }
    const maxSafeBottom = Math.max(baseBottom, vh - popH - 12);
    const liftedBottom = Math.min(maxSafeBottom, Math.max(baseBottom, vh - dockRect.top + 8));
    const fallbackLeft = dockOnRight ? compRect.left : Math.max(compRect.left, compRect.right - popW);
    return { left: Math.round(Math.max(minLeft, Math.min(maxLeft, fallbackLeft))), bottom: Math.round(liftedBottom), dock: 'top' };
  }

  const anchorLeft = p.pillRect && Number.isFinite(p.pillRect.left) ? p.pillRect.left : compRect.left;
  return {
    left: Math.round(Math.max(minLeft, Math.min(maxLeft, anchorLeft))),
    bottom: Math.round(baseBottom),
    dock: 'top',
  };
}

function computeModelSelectorLayout(params) {
  const p = params || {};
  const vw = Number(p.vw) || 1280;
  const vh = Number(p.vh) || 800;
  const popW = Number(p.popW) || 556;
  const popH = Number(p.popH) || 420;
  const triggerRect = p.triggerRect || p.compRect || { left: 120, top: vh - 60, right: 260, bottom: vh - 24 };
  const compRect = p.compRect || triggerRect;
  const convLeft = p.convRect && Number.isFinite(p.convRect.left) ? Math.max(0, p.convRect.left) : 0;
  const convRight = p.convRect && Number.isFinite(p.convRect.right) ? Math.min(vw, p.convRect.right) : vw;
  const minSafeLeft = Math.max(12, convLeft + 10);
  const maxSafeLeft = Math.max(minSafeLeft, Math.min(vw - popW - 12, convRight - popW - 10));

  const anchorTop = Math.min(
    Number.isFinite(Number(triggerRect.top)) ? Number(triggerRect.top) : vh,
    Number.isFinite(Number(compRect.top)) ? Number(compRect.top) : vh,
  );
  let left = Math.max(minSafeLeft, Math.min(maxSafeLeft, compRect.left));
  let bottom = Math.max(16, vh - anchorTop + 12);
  let avoided = false;

  const dr = p.dockRect;
  const hasVisibleDock = Boolean(
    dr &&
    Number.isFinite(dr.left) &&
    Number.isFinite(dr.right) &&
    Number.isFinite(dr.top) &&
    Number.isFinite(dr.bottom) &&
    (dr.right - dr.left) > 20 &&
    (dr.bottom - dr.top) > 16 &&
    dr.top < anchorTop + 40
  );
  if (hasVisibleDock) {
    const dockOverlapsH = (left < dr.right + 8) && (left + popW > dr.left - 8);
    const popBottomY = vh - bottom;
    if (dockOverlapsH && popBottomY > dr.top - 8) {
      bottom = Math.max(bottom, vh - dr.top + 10);
      avoided = true;
    }
  }

  const sr = p.sliderRect;
  const hasVisibleSlider = Boolean(
    sr &&
    Number.isFinite(sr.left) &&
    Number.isFinite(sr.right) &&
    Number.isFinite(sr.top) &&
    Number.isFinite(sr.bottom) &&
    (sr.right - sr.left) > 20 &&
    (sr.bottom - sr.top) > 16
  );

  if (hasVisibleSlider) {
    const gap = 12;
    const dock = p.sliderDock || '';
    const overlapsHorizontally = (l) => (l < sr.right + 4) && (l + popW > sr.left - 4);
    const overlapsVertically = (b) => {
      const popBottomY = vh - b;
      const popTopY = popBottomY - popH;
      return popBottomY > sr.top - 4 && popTopY < sr.bottom + 4;
    };

    if (dock === 'left') {
      const avoidLeft = sr.right + gap;
      if (left < avoidLeft) {
        const pushed = Math.min(maxSafeLeft, avoidLeft);
        if (pushed !== left) { left = pushed; avoided = true; }
      }
      if (overlapsHorizontally(left) && overlapsVertically(bottom)) {
        bottom = Math.max(bottom, vh - sr.top + gap);
        avoided = true;
      }
    } else if (dock === 'right') {
      const avoidMaxLeft = sr.left - popW - gap;
      if (left > avoidMaxLeft) {
        const pulled = Math.max(minSafeLeft, avoidMaxLeft);
        if (pulled !== left) { left = pulled; avoided = true; }
      }
      if (overlapsHorizontally(left) && overlapsVertically(bottom)) {
        bottom = Math.max(bottom, vh - sr.top + gap);
        avoided = true;
      }
    } else if (overlapsHorizontally(left) && overlapsVertically(bottom)) {
      const rightCandidate = sr.right + gap;
      const leftCandidate = sr.left - popW - gap;
      if (rightCandidate <= maxSafeLeft) {
        left = rightCandidate;
        avoided = true;
      } else if (leftCandidate >= minSafeLeft) {
        left = leftCandidate;
        avoided = true;
      } else {
        bottom = Math.max(bottom, vh - sr.top + gap);
        avoided = true;
      }
    }
  }

  const maxSafeBottom = Math.max(16, vh - Math.min(popH, vh - 24) - 12);
  if (bottom > maxSafeBottom) bottom = maxSafeBottom;

  return { left: Math.round(left), bottom: Math.round(bottom), avoided };
}

function resolveModelSpriteUrl(serverOrigin, spriteFile, token = '') {
  const origin = String(serverOrigin || '').trim().replace(/\/+$/, '');
  const file = String(spriteFile || '').trim().replace(/^\/+/, '');
  if (!origin || !file) return '';
  const tok = String(token || '').trim();
  return tok ? `${origin}/hive-sprites/${file}?token=${encodeURIComponent(tok)}` : `${origin}/hive-sprites/${file}`;
}

function matchNativeModelRow(rows, targetItem) {
  if (!Array.isArray(rows) || rows.length === 0 || !targetItem) return null;
  const norm = (v) => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const wantBase = norm(targetItem.baseName);
  const wantRaw = norm(targetItem.rawName);
  const wantShort = norm(targetItem.short);
  const wantFam = norm(targetItem.family);
  const isOrch = Boolean(targetItem.isOrchestrator || wantFam === 'orchestrator');

  const entries = rows.map((r) => {
    const rawEl = r && r.el ? r.el : r;
    const baseAttr = typeof r?.dataModelBase === 'string'
      ? r.dataModelBase
      : String(
          rawEl?.getAttribute?.('data-model-label') ||
          rawEl?.querySelector?.('[data-model-label]')?.getAttribute?.('data-model-label') ||
          rawEl?.querySelector?.('[data-testid="model-selector-row-label"]')?.textContent ||
          rawEl?.getAttribute?.('data-model-base') ||
          rawEl?.querySelector?.('[data-model-base]')?.getAttribute?.('data-model-base') ||
          ''
        );
    const txt = typeof r?.text === 'string'
      ? r.text
      : String(rawEl?.textContent || '').replace(/\s+/g, ' ').trim();
    return {
      raw: rawEl,
      baseLow: norm(baseAttr),
      txtLow: norm(txt),
      fam: classifyModelFamily(baseAttr || txt),
    };
  });

  if (isOrch) {
    const hit = entries.find((e) => e.fam === 'orchestrator' || /(?:orchestrator|总管编排|编排模式)/i.test(e.txtLow));
    return hit ? hit.raw : null;
  }

  const nonOrch = entries.filter((e) => e.fam !== 'orchestrator');
  if (nonOrch.length === 0) return null;

  if (wantBase || wantRaw) {
    const exactBase = nonOrch.find((e) => e.baseLow && (e.baseLow === wantBase || (wantRaw && e.baseLow === wantRaw)));
    if (exactBase) return exactBase.raw;
  }
  if (wantBase) {
    const incBase = nonOrch.find((e) => (e.baseLow && (e.baseLow.includes(wantBase) || wantBase.includes(e.baseLow))) || e.txtLow.includes(wantBase));
    if (incBase) return incBase.raw;
  }
  if (wantRaw && wantRaw !== wantBase) {
    const incRaw = nonOrch.find((e) => (e.baseLow && (e.baseLow.includes(wantRaw) || wantRaw.includes(e.baseLow))) || e.txtLow.includes(wantRaw));
    if (incRaw) return incRaw.raw;
  }
  if (wantShort && wantShort.length >= 2) {
    const incShort = nonOrch.find((e) => (e.baseLow && e.baseLow.includes(wantShort)) || e.txtLow.includes(wantShort));
    if (incShort) return incShort.raw;
  }
  if (wantFam) {
    const famHits = nonOrch.filter((e) => e.fam === wantFam);
    if (famHits.length === 1) return famHits[0].raw;
  }
  return null;
}

function createSerialDriveQueue(options = {}) {
  const defaultTimeoutMs = Math.max(120, Math.round(Number(options.timeoutMs || 2400)));
  let tail = Promise.resolve();
  let busy = false;
  let completedCount = 0;
  let timedOutCount = 0;
  let abortedFlag = false;

  function enqueue(kind, taskFn, overrideTimeoutMs) {
    if (typeof taskFn !== 'function') return Promise.resolve({ ok: false, reason: 'invalid-task' });
    const limitMs = Math.max(50, Math.round(Number(overrideTimeoutMs || defaultTimeoutMs)));
    abortedFlag = false;
    const runTask = async () => {
      busy = true;
      let timedOut = false;
      let timer = null;
      const isAborted = () => timedOut || abortedFlag;
      try {
        const execPromise = Promise.resolve().then(() => taskFn(isAborted));
        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => {
            timedOut = true;
            timedOutCount += 1;
            reject(new Error(`serial-drive-timeout:${kind}:${limitMs}ms`));
          }, limitMs);
          timer.unref?.();
        });
        const res = await Promise.race([execPromise, timeoutPromise]);
        completedCount += 1;
        return { ok: true, timedOut: false, result: res };
      } catch (err) {
        return { ok: false, timedOut, error: err?.message || String(err) };
      } finally {
        if (timer) clearTimeout(timer);
        busy = false;
      }
    };
    const next = tail.then(runTask, runTask);
    tail = next.catch(() => {});
    return next;
  }

  return {
    enqueue,
    isBusy: () => busy,
    abortAll: () => { abortedFlag = true; },
    getStats: () => ({ busy, completedCount, timedOutCount }),
  };
}

const DEFAULT_FALLBACK_ROSTER = Object.freeze([
  { id: 'gemini-4-neon', baseName: 'Gemini 4 Neon', short: 'Neon 4', family: 'neon', sprite: 'neon-idle.png', statusTag: 'new', element: 'Ne', desc: '炫彩首席 · 支持低/中/高/极高 4 档推理' },
  { id: 'gemini-4-hydrogen', baseName: 'Gemini 4 Hydrogen', short: 'Hydrogen', family: 'hydrogen', sprite: 'hydrogen-idle.png', statusTag: '', element: 'H', desc: '轻快高响应 · 适合快速排障' },
  { id: 'gemini-4-carbon', baseName: 'Gemini 4 Carbon', short: 'Carbon', family: 'carbon', sprite: 'carbon-idle.png', statusTag: '', element: 'C', desc: '深邃稳重 · 架构重构首选' },
  { id: 'claude-5-5-opus', baseName: 'Claude 5.5 Opus', short: 'Claude Opus', family: 'claude', sprite: 'claude-idle.png', statusTag: '', element: 'Cl', desc: '精准审校 · 复杂推理推演' },
  { id: 'gpt-astra-codex', baseName: 'GPT Astra Codex', short: 'GPT Astra', family: 'gpt', sprite: 'gpt-idle.png', statusTag: '', element: 'G', desc: '逻辑锐利 · 工程协同专家' },
  { id: 'orchestrator', baseName: 'Orchestrator', short: '编排总管', family: 'orchestrator', sprite: 'neon-thinking.png', isOrchestrator: true, statusTag: '', element: 'Or', desc: '总管调度规划 · 自动分配子模型' },
]);

function harvestNativeModelCatalog(doc, fallbackRoster = DEFAULT_FALLBACK_ROSTER) {
  const roster = [];
  const seen = new Set();
  const elemMap = { neon: 'Ne', hydrogen: 'H', carbon: 'C', claude: 'Cl', gpt: 'G', argon: 'Ar', flash: 'Fl', orchestrator: 'Or' };
  const spriteMap = { neon: 'neon-idle.png', hydrogen: 'hydrogen-idle.png', carbon: 'carbon-idle.png', claude: 'claude-idle.png', gpt: 'gpt-idle.png', argon: 'hydrogen-idle.png', flash: 'hydrogen-idle.png', orchestrator: 'neon-thinking.png' };
  const descMap = { neon: '炫彩首席 · 全能高阶推演', hydrogen: '轻快高响应 · 适合快速排障', carbon: '深邃稳重 · 架构重构首选', claude: '精准审校 · 复杂推理推演', gpt: '逻辑锐利 · 工程协同专家', orchestrator: '总管调度规划 · 自动分配子模型' };

  try {
    const nodes = doc?.querySelectorAll?.('[role="menuitem"], [role="option"], [data-testid="model-selector-item"], [data-testid="model-selector-orchestrator"]') || [];
    for (const el of nodes) {
      if (el.closest?.('[data-agy-mr-own="1"], [data-agy-tools-ui="1"]')) continue;
      const rawText = String(el.getAttribute?.('data-model-base') || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!rawText || rawText.length > 90) continue;
      const info = parseModelTriggerInfo(rawText);
      const fam = info.family || classifyModelFamily(rawText);
      if (!fam) continue;
      const baseName = info.modelBaseName || rawText;
      const key = baseName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      roster.push({
        id: key.replace(/[^a-z0-9]+/g, '-'),
        baseName,
        short: baseName.replace(/^Gemini\s+/i, '').slice(0, 18),
        family: fam,
        sprite: spriteMap[fam] || 'neon-idle.png',
        isOrchestrator: fam === 'orchestrator',
        statusTag: classifyModelStatusTag(rawText),
        element: elemMap[fam] || 'Ai',
        desc: descMap[fam] || '原生探测模型',
        harvested: true,
      });
    }
  } catch {}

  if (roster.length >= 2) return roster;
  return Array.isArray(fallbackRoster) ? fallbackRoster : [];
}

function buildHostModelReasoningRuntimeSource() {
  const overlaySnippet = buildHostOverlayHelpersSnippet();
  return `(function initAgyModelReasoning(payload) {
  const KEY = '__agyModelReasoningV1';
  const STYLE_ID = 'agy-mr-style-v1';
  const TRIGGER_ID = 'agy-mr-trigger';
  const REASON_POP_ID = 'agy-mr-popover';
  const MODEL_POP_ID = 'agy-ms-popover';
  const EFFORT_STORAGE_KEY = 'agy_mr_selected_effort_v1';
  const MODEL_STORAGE_KEY = 'agy_mr_selected_model_v1';

  const initObj = payload && typeof payload === 'object' ? payload : {};
  if (window[KEY] && typeof window[KEY].update === 'function') {
    if (window[KEY].owner === initObj.owner) return window[KEY].update(initObj);
    try { window[KEY].destroy(); } catch {}
  }

  const EFFORT_ORDER = ${JSON.stringify(EFFORT_ORDER)};
  const MODEL_REASONING_STYLE_META = ${JSON.stringify(MODEL_REASONING_STYLE_META)};
  const GACHA_MODEL_REASONING_POOL = ${JSON.stringify(GACHA_MODEL_REASONING_POOL)};
  const LEGACY_MODEL_STYLE_ALIASES = ${JSON.stringify(LEGACY_MODEL_STYLE_ALIASES)};
  const CONSTELLATION_SLOT_POINTS = ${JSON.stringify(CONSTELLATION_SLOT_POINTS)};
  const MODEL_SELECTOR_RENDERER_META = ${JSON.stringify(MODEL_SELECTOR_RENDERER_META)};
  const DEFAULT_ROSTER = ${JSON.stringify(DEFAULT_FALLBACK_ROSTER)};

  ${normalizeModelReasoningStyle.toString()}
  ${normalizeModelSelectorRenderer.toString()}
  ${classifyModelFamily.toString()}
  ${classifyEffortLevel.toString()}
  ${classifyModelStatusTag.toString()}
  ${formatEffortLabel.toString()}
  ${parseModelTriggerInfo.toString()}
  ${resolveDefaultModelLevels.toString()}
  ${resolveSliderRatio.toString()}
  ${resolveEffortFromRatio.toString()}
  ${stepEffortLevel.toString()}
  ${resolveAstrolabeEffortFromPoint.toString()}
  ${resolveConstellationEffortFromPoint.toString()}
  ${pickNextGachaModelStyle.toString()}
  ${computeSliderPopoverLayout.toString()}
  ${computeModelSelectorLayout.toString()}
  ${resolveModelSpriteUrl.toString()}
  ${matchNativeModelRow.toString()}
  ${harvestNativeModelCatalog.toString()}
  ${createSerialDriveQueue.toString()}

${overlaySnippet}
  const overlayHelpers = window.__AGY_OVERLAY_HELPERS__ || createAgyOverlayHelpers();
  window.__AGY_OVERLAY_HELPERS__ = overlayHelpers;

  const owner = String(initObj.owner || 'agy-tools');
  let mediaOrigin = String(initObj.mediaOrigin || '');
  let mediaToken = String(initObj.mediaToken || '');
  let reasoningStyle = normalizeModelReasoningStyle(initObj.reasoningStyle || initObj.widgetSlots?.['reasoning-control']);
  let selectorRenderer = normalizeModelSelectorRenderer(initObj.selectorRenderer || initObj.widgetSlots?.['model-selector']);
  let stopped = false;
  let selectorOpen = false;
  let reasoningOpen = false;
  let fanOffset = 0;
  let currentEffort = (() => { try { return localStorage.getItem(EFFORT_STORAGE_KEY) || ''; } catch { return ''; } })();
  let selectedModelName = (() => { try { return localStorage.getItem(MODEL_STORAGE_KEY) || ''; } catch { return ''; } })();
  let wheelDebounceTimer = null;
  let docListenerBound = false;
  let triggerBoundEl = null;
  let triggerClickHandler = null;
  const driveQueue = createSerialDriveQueue({ timeoutMs: 2400 });

  function notifyHost(type, extra) {
    try {
      if (typeof window.__agyToolsSend === 'function') {
        window.__agyToolsSend(JSON.stringify({ owner, type, ...(extra || {}) }));
      }
    } catch {}
  }

  function isZhHost() {
    const lang = String(navigator.language || 'zh').toLowerCase();
    const t = String(document.querySelector('[data-testid="model-selector-trigger"]')?.textContent || '');
    return lang.startsWith('zh') || /[\\u4e00-\\u9fff]/.test(t);
  }

  function readActiveTriggerInfo() {
    const el = document.querySelector('[data-testid="model-selector-trigger"]');
    const rawText = String(el?.textContent || selectedModelName || 'Gemini 4 Neon High').trim();
    const info = parseModelTriggerInfo(rawText);
    const levels = resolveDefaultModelLevels(info);
    if (!currentEffort || !levels.includes(currentEffort)) {
      currentEffort = levels.includes(info.effort) ? info.effort : levels[Math.min(levels.length - 1, 1)] || 'medium';
    }
    return { ...info, levels, currentEffort: currentEffort || info.effort };
  }

  function findLayoutRects() {
    const trigger = document.querySelector('[data-testid="model-selector-trigger"]');
    const comp = document.getElementById('antigravity.agentSidePanelInputBox') || document.querySelector('[data-testid="agent-input-box"], .surface-composer');
    const conv = document.querySelector('[data-testid="conversation-view"], .agy-home, main');
    const dock = document.getElementById('agy-hive-composer-dock');
    const safeRect = (el) => {
      if (!el || !el.getBoundingClientRect) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    };
    return {
      triggerRect: safeRect(trigger),
      compRect: safeRect(comp),
      convRect: safeRect(conv),
      dockRect: safeRect(dock),
      vw: window.innerWidth || 1280,
      vh: window.innerHeight || 800,
    };
  }

  function ensureStyle() {
    let st = document.getElementById(STYLE_ID);
    const css = \`
#\${TRIGGER_ID} {
  position: fixed;
  z-index: 2147482420;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgba(167, 139, 250, 0.42);
  background: rgba(15, 23, 42, 0.88);
  color: #f8fafc;
  font-family: "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  user-select: none;
  box-shadow: 0 6px 18px rgba(10, 12, 28, 0.34);
  transition: transform 140ms ease, border-color 140ms ease;
}
#\${TRIGGER_ID}:hover { transform: translateY(-1px); border-color: rgba(56, 189, 248, 0.72); }
#\${TRIGGER_ID}[data-mr-style="astrolabe-arc"] { border-color: rgba(56, 189, 248, 0.48); }
#\${TRIGGER_ID}[data-mr-style="gravity-core"] { border-color: rgba(168, 85, 247, 0.56); }
#\${TRIGGER_ID}[data-mr-style="crystal-array"] { border-color: rgba(244, 114, 182, 0.48); }
#\${TRIGGER_ID} .agy-mr-dots { display: inline-flex; gap: 3px; align-items: center; }
#\${TRIGGER_ID} .agy-mr-dot { width: 5px; height: 5px; border-radius: 999px; background: rgba(148, 163, 184, 0.38); }
#\${TRIGGER_ID} .agy-mr-dot.on { background: #38bdf8; box-shadow: 0 0 6px rgba(56, 189, 248, 0.85); }
#\${REASON_POP_ID}, #\${MODEL_POP_ID} {
  position: fixed;
  z-index: 2147482440;
  border-radius: 16px;
  border: 1px solid rgba(167, 139, 250, 0.42);
  background: rgba(13, 16, 33, 0.94);
  color: #f8fafc;
  font-family: "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
  box-shadow: 0 18px 44px rgba(4, 7, 20, 0.54);
  padding: 12px;
  pointer-events: auto;
}
#\${REASON_POP_ID} { width: 326px; max-width: calc(100vw - 24px); background: rgba(11, 14, 30, 0.96); }
#\${MODEL_POP_ID} { width: 556px; max-width: calc(100vw - 24px); }
#\${MODEL_POP_ID}[data-ms-renderer="constellation-tree"],
#\${MODEL_POP_ID}[data-ms-renderer="celestial-arc"],
#\${MODEL_POP_ID}[data-ms-renderer="floating-silk"],
#\${MODEL_POP_ID}[data-ms-renderer="orbital-halo"],
#\${MODEL_POP_ID}[data-ms-renderer="aurora-stream"] {
  background: radial-gradient(circle at 50% 25%, rgba(28, 25, 68, 0.96), rgba(9, 11, 26, 0.98));
  border-color: rgba(56, 189, 248, 0.42);
}
#\${MODEL_POP_ID}[data-ms-renderer="aurora-stream"] {
  border-color: rgba(52, 211, 153, 0.45);
}
#\${MODEL_POP_ID}[data-ms-renderer="element-matrix"] .agy-ms-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
#\${MODEL_POP_ID}[data-ms-renderer="element-matrix"] .agy-ms-card {
  flex-direction: column;
  align-items: flex-start;
  border-color: rgba(56, 189, 248, 0.44);
  background: linear-gradient(155deg, rgba(14, 165, 233, 0.14), rgba(15, 23, 42, 0.88));
}
#\${MODEL_POP_ID}[data-ms-renderer="character-roster"] .agy-ms-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
#\${MODEL_POP_ID}[data-ms-renderer="aurora-stream"] .agy-ms-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
#\${MODEL_POP_ID}[data-ms-renderer="aurora-stream"] .agy-ms-card {
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(16, 185, 129, 0.18), rgba(56, 189, 248, 0.16), rgba(30, 41, 59, 0.65));
  border-color: rgba(52, 211, 153, 0.44);
}
#\${MODEL_POP_ID}[data-ms-renderer="floating-silk"] .agy-ms-grid {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
#\${MODEL_POP_ID}[data-ms-renderer="floating-silk"] .agy-ms-card {
  width: 82%;
  border-radius: 16px 4px 16px 4px;
  border-color: rgba(244, 114, 182, 0.42);
  background: linear-gradient(115deg, rgba(139, 92, 246, 0.22), rgba(236, 72, 153, 0.14));
}
#\${MODEL_POP_ID}[data-ms-renderer="prism-fan"] .agy-ms-grid {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 4px;
  padding: 12px 4px 6px;
  overflow-x: auto;
}
#\${MODEL_POP_ID}[data-ms-renderer="prism-fan"] .agy-ms-card {
  min-width: 112px;
  flex-direction: column;
  text-align: center;
  transform-origin: bottom center;
}
#\${MODEL_POP_ID}[data-ms-renderer="orbital-halo"] .agy-ms-orbit-stage,
#\${MODEL_POP_ID}[data-ms-renderer="celestial-arc"] .agy-ms-orbit-stage,
#\${MODEL_POP_ID}[data-ms-renderer="galaxy-map"] .agy-ms-orbit-stage,
#\${MODEL_POP_ID}[data-ms-renderer="constellation-tree"] .agy-ms-orbit-stage {
  position: relative;
  width: 100%;
  height: 212px;
  margin-top: 6px;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid rgba(56, 189, 248, 0.26);
  background: radial-gradient(circle at 50% 50%, rgba(30, 41, 82, 0.55), rgba(6, 9, 22, 0.88));
}
.agy-ms-orbit-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.agy-ms-orbit-node {
  position: absolute;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid rgba(167, 139, 250, 0.48);
  background: rgba(15, 23, 42, 0.88);
  color: #f8fafc;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.agy-ms-orbit-node:hover, .agy-ms-orbit-node[data-selected="1"] {
  border-color: #38bdf8;
  background: rgba(56, 189, 248, 0.26);
  box-shadow: 0 0 12px rgba(56, 189, 248, 0.45);
}
.agy-ms-orbit-node img { width: 22px; height: 22px; object-fit: contain; border-radius: 999px; }
.agy-mr-crystals {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 10px;
  height: 76px;
  padding: 6px 0;
}
.agy-mr-pillar {
  width: 34px;
  border-radius: 8px 8px 4px 4px;
  border: 1px solid rgba(244, 114, 182, 0.45);
  background: rgba(30, 41, 59, 0.72);
  color: #e2e8f0;
  font-size: 10px;
  font-weight: 800;
  cursor: pointer;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding-bottom: 5px;
  transition: transform 140ms ease, background 140ms ease;
}
.agy-mr-pillar[aria-pressed="true"] {
  background: linear-gradient(180deg, rgba(244, 114, 182, 0.65), rgba(139, 92, 246, 0.65));
  border-color: #f472b6;
  color: #ffffff;
  box-shadow: 0 0 14px rgba(244, 114, 182, 0.52);
}
.agy-ms-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  margin-top: 8px;
}
.agy-mr-hdr, .agy-ms-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 8px;
}
.agy-mr-title, .agy-ms-title { font-size: 12px; font-weight: 800; color: #e2e8f0; }
.agy-mr-btn, .agy-ms-tab {
  border: 1px solid rgba(148, 163, 184, 0.32);
  background: rgba(30, 41, 59, 0.78);
  color: #e2e8f0;
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11px;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
}
.agy-mr-btn:hover, .agy-ms-tab:hover, .agy-ms-tab[aria-pressed="true"] {
  border-color: rgba(56, 189, 248, 0.72);
  background: rgba(56, 189, 248, 0.22);
  color: #ffffff;
}
.agy-ms-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 6px;
}
.agy-ms-card {
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  padding: 8px 9px;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(30, 41, 59, 0.56);
  color: #f1f5f9;
  cursor: pointer;
  transition: transform 140ms ease, border-color 140ms ease;
}
.agy-ms-card:hover, .agy-ms-card[data-selected="1"] {
  transform: translateY(-1px);
  border-color: rgba(167, 139, 250, 0.78);
  background: rgba(99, 102, 241, 0.26);
}
.agy-ms-avatar {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  object-fit: contain;
  flex-shrink: 0;
  background: rgba(15, 23, 42, 0.75);
}
.agy-ms-name { font-size: 11.5px; font-weight: 800; line-height: 1.2; }
.agy-ms-desc { font-size: 10px; color: #94a3b8; line-height: 1.25; margin-top: 2px; }
.agy-mr-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 6px 4px;
}
.agy-mr-gem {
  width: 34px;
  height: 34px;
  object-fit: contain;
  filter: drop-shadow(0 0 10px rgba(56, 189, 248, 0.55));
}
.agy-mr-levels {
  display: flex;
  width: 100%;
  gap: 6px;
  justify-content: center;
}
.agy-mr-lvl-btn {
  flex: 1;
  padding: 6px 4px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(30, 41, 59, 0.65);
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}
.agy-mr-lvl-btn[aria-pressed="true"] {
  border-color: #38bdf8;
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.34), rgba(139, 92, 246, 0.36));
  color: #ffffff;
}
\`;
    if (!st) {
      st = document.createElement('style');
      st.id = STYLE_ID;
      st.setAttribute('data-agy-mr-own', '1');
      (document.head || document.documentElement).appendChild(st);
    }
    if (st.textContent !== css) st.textContent = css;
  }

  function removeEl(id) {
    const node = document.getElementById(id);
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }

  function applyEffortSelection(nextLevel, driveHost = true) {
    const info = readActiveTriggerInfo();
    if (info.locked && !nextLevel) return { ok: false, locked: true, reason: info.lockReason };
    currentEffort = String(nextLevel || 'medium');
    try { localStorage.setItem(EFFORT_STORAGE_KEY, currentEffort); } catch {}
    renderReasoningTrigger();
    if (reasoningOpen) renderReasoningPopover();
    if (driveHost) {
      driveQueue.enqueue('effort', async (isAborted) => {
        if (isAborted() || stopped) return false;
        const trigger = document.querySelector('[data-testid="model-selector-trigger"]');
        if (!trigger) return true;
        const rows = [...document.querySelectorAll('[data-testid="model-selector-effort-option"], [role="menuitemradio"], [role="option"]')];
        const hit = rows.find((r) => classifyEffortLevel(String(r.textContent || ''), false) === currentEffort);
        if (hit && typeof hit.click === 'function') hit.click();
        return Boolean(hit);
      });
    }
    return { ok: true, effort: currentEffort };
  }

  function applyModelChoice(item) {
    if (!item) return;
    selectedModelName = item.baseName || item.short || '';
    try { localStorage.setItem(MODEL_STORAGE_KEY, selectedModelName); } catch {}
    const trig = document.querySelector('[data-testid="model-selector-trigger"]');
    if (trig && trig.getAttribute('data-agy-mr-mock') === '1') {
      trig.textContent = selectedModelName + ' ' + formatEffortLabel(currentEffort || 'medium', isZhHost());
    }
    driveQueue.enqueue('model', async (isAborted) => {
      if (isAborted() || stopped) return false;
      const rows = [...document.querySelectorAll('[role="menuitem"], [role="option"], [data-testid="model-selector-item"], [data-testid="model-selector-orchestrator"]')];
      const matched = matchNativeModelRow(rows, item);
      if (matched && typeof matched.click === 'function') matched.click();
      return Boolean(matched);
    });
    selectorOpen = false;
    removeEl(MODEL_POP_ID);
    renderReasoningTrigger();
    notifyHost('hive-model-picked', { model: selectedModelName, family: item.family });
  }

  function renderReasoningTrigger() {
    if (reasoningStyle === 'native') {
      removeEl(TRIGGER_ID);
      removeEl(REASON_POP_ID);
      return;
    }
    ensureStyle();
    const info = readActiveTriggerInfo();
    const { triggerRect, compRect, vh, vw } = findLayoutRects();
    let btn = document.getElementById(TRIGGER_ID);
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = TRIGGER_ID;
      btn.setAttribute('data-agy-mr-own', '1');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        reasoningOpen = !reasoningOpen;
        if (reasoningOpen) selectorOpen = false;
        if (!selectorOpen) removeEl(MODEL_POP_ID);
        renderReasoningPopover();
      });
      btn.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 1 : -1;
        const curInfo = readActiveTriggerInfo();
        const nextLvl = stepEffortLevel(curInfo.levels, curInfo.currentEffort, delta);
        currentEffort = nextLvl;
        renderReasoningTrigger();
        if (wheelDebounceTimer) clearTimeout(wheelDebounceTimer);
        wheelDebounceTimer = setTimeout(() => { applyEffortSelection(nextLvl, true); }, 240);
      }, { passive: false });
      document.body.appendChild(btn);
    }
    btn.setAttribute('data-mr-style', reasoningStyle);
    const styleMeta = MODEL_REASONING_STYLE_META.find((m) => m.id === reasoningStyle) || MODEL_REASONING_STYLE_META[0];
    btn.replaceChildren();
    const iconSpan = document.createElement('span');
    iconSpan.textContent = styleMeta.icon + ' ' + formatEffortLabel(info.currentEffort, isZhHost());
    const dotsWrap = document.createElement('span');
    dotsWrap.className = 'agy-mr-dots';
    const activeIdx = Math.max(0, info.levels.indexOf(info.currentEffort));
    info.levels.forEach((lvl, idx) => {
      const d = document.createElement('span');
      d.className = 'agy-mr-dot' + (idx <= activeIdx ? ' on' : '');
      dotsWrap.appendChild(d);
    });
    btn.append(iconSpan, dotsWrap);
    const anchorRect = compRect || triggerRect;
    const left = anchorRect ? Math.max(12, Math.min(vw - 150, anchorRect.left)) : 24;
    const top = anchorRect ? Math.max(12, anchorRect.top - 36) : Math.max(24, vh - 96);
    btn.style.left = Math.round(left) + 'px';
    btn.style.top = Math.round(top) + 'px';
  }

  function renderReasoningPopover() {
    if (!reasoningOpen || reasoningStyle === 'native') {
      removeEl(REASON_POP_ID);
      return;
    }
    ensureStyle();
    const info = readActiveTriggerInfo();
    const { compRect, convRect, dockRect, triggerRect, vw, vh } = findLayoutRects();
    const layout = computeSliderPopoverLayout({
      compRect: compRect || triggerRect || { left: 140, top: vh - 90, right: 640, bottom: vh - 20 },
      convRect,
      dockRect,
      vw,
      vh,
      style: reasoningStyle,
      popW: 280,
      popH: 184,
    });
    let pop = document.getElementById(REASON_POP_ID);
    if (!pop) {
      pop = document.createElement('div');
      pop.id = REASON_POP_ID;
      pop.setAttribute('data-agy-mr-own', '1');
      document.body.appendChild(pop);
    }
    pop.setAttribute('data-mr-style', reasoningStyle);
    pop.style.left = layout.left + 'px';
    pop.style.bottom = layout.bottom + 'px';
    pop.replaceChildren();

    const hdr = document.createElement('div');
    hdr.className = 'agy-mr-hdr';
    const styleMeta = MODEL_REASONING_STYLE_META.find((m) => m.id === reasoningStyle) || MODEL_REASONING_STYLE_META[0];
    const title = document.createElement('span');
    title.className = 'agy-mr-title';
    title.textContent = styleMeta.icon + ' ' + styleMeta.label + ' · ' + (info.modelBaseName || 'Gemini');

    const actWrap = document.createElement('div');
    actWrap.style.display = 'flex';
    actWrap.style.gap = '4px';
    const gachaBtn = document.createElement('button');
    gachaBtn.type = 'button';
    gachaBtn.className = 'agy-mr-btn';
    gachaBtn.textContent = '🎲 换形态';
    gachaBtn.onclick = () => {
      const nextStyle = pickNextGachaModelStyle(reasoningStyle);
      reasoningStyle = nextStyle;
      notifyHost('hive-slot-change', { slotId: 'reasoning-control', packId: 'official-rc-' + nextStyle });
      renderReasoningTrigger();
      renderReasoningPopover();
    };
    const nativeBtn = document.createElement('button');
    nativeBtn.type = 'button';
    nativeBtn.className = 'agy-mr-btn';
    nativeBtn.textContent = '↺ 原生';
    nativeBtn.onclick = () => {
      reasoningStyle = 'native';
      reasoningOpen = false;
      notifyHost('hive-slot-change', { slotId: 'reasoning-control', packId: 'native' });
      renderReasoningTrigger();
      renderReasoningPopover();
    };
    actWrap.append(gachaBtn, nativeBtn);
    hdr.append(title, actWrap);

    const stage = document.createElement('div');
    stage.className = 'agy-mr-stage';
    stage.setAttribute('data-mr-diagram', reasoningStyle);
    const activeIdx = Math.max(0, info.levels.indexOf(info.currentEffort));
    const gemUrl = resolveModelSpriteUrl(mediaOrigin, 'reasoning-star-gem.png', mediaToken);

    if (reasoningStyle === 'constellation') {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 268 108');
      svg.setAttribute('width', '240');
      svg.setAttribute('height', '86');
      const pts = CONSTELLATION_SLOT_POINTS.slice(0, info.levels.length);
      for (let i = 0; i < pts.length - 1; i += 1) {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', String(pts[i].x));
        line.setAttribute('y1', String(pts[i].y));
        line.setAttribute('x2', String(pts[i + 1].x));
        line.setAttribute('y2', String(pts[i + 1].y));
        line.setAttribute('stroke', i < activeIdx ? '#38bdf8' : 'rgba(148,163,184,0.35)');
        line.setAttribute('stroke-width', '2.2');
        svg.appendChild(line);
      }
      pts.forEach((pt, idx) => {
        if (idx === activeIdx) {
          const halo = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          halo.setAttribute('cx', String(pt.x));
          halo.setAttribute('cy', String(pt.y));
          halo.setAttribute('r', '13');
          halo.setAttribute('fill', 'rgba(56, 189, 248, 0.24)');
          svg.appendChild(halo);
        }
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('cx', String(pt.x));
        c.setAttribute('cy', String(pt.y));
        c.setAttribute('r', idx === activeIdx ? '8' : '5.5');
        c.setAttribute('fill', idx <= activeIdx ? '#38bdf8' : '#334155');
        c.style.cursor = 'pointer';
        c.addEventListener('click', () => applyEffortSelection(info.levels[idx], true));
        svg.appendChild(c);
      });
      stage.appendChild(svg);
    } else if (reasoningStyle === 'astrolabe-arc') {
      if (gemUrl) {
        const gemImg = document.createElement('img');
        gemImg.className = 'agy-mr-gem';
        gemImg.alt = styleMeta.label;
        gemImg.src = gemUrl;
        gemImg.onerror = () => { try { gemImg.style.display = 'none'; } catch {} };
        stage.appendChild(gemImg);
      }
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 240 84');
      svg.setAttribute('width', '236');
      svg.setAttribute('height', '78');
      const arcPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      arcPath.setAttribute('d', 'M 32 72 A 104 104 0 0 1 208 72');
      arcPath.setAttribute('fill', 'none');
      arcPath.setAttribute('stroke', 'rgba(56, 189, 248, 0.42)');
      arcPath.setAttribute('stroke-width', '3');
      svg.appendChild(arcPath);
      const frac = info.levels.length > 1 ? activeIdx / (info.levels.length - 1) : 0.5;
      const degRad = ((-62 + frac * 124) * Math.PI) / 180;
      const nx = 120 + Math.sin(degRad) * 66;
      const ny = 78 - Math.cos(degRad) * 66;
      const needle = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      needle.setAttribute('x1', '120'); needle.setAttribute('y1', '78');
      needle.setAttribute('x2', String(Math.round(nx))); needle.setAttribute('y2', String(Math.round(ny)));
      needle.setAttribute('stroke', '#38bdf8');
      needle.setAttribute('stroke-width', '2.5');
      svg.appendChild(needle);
      info.levels.forEach((lvl, idx) => {
        const t = info.levels.length > 1 ? idx / (info.levels.length - 1) : 0.5;
        const rad = ((-62 + t * 124) * Math.PI) / 180;
        const px = 120 + Math.sin(rad) * 84;
        const py = 78 - Math.cos(rad) * 62;
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('cx', String(Math.round(px)));
        c.setAttribute('cy', String(Math.round(py)));
        c.setAttribute('r', idx === activeIdx ? '7' : '4.5');
        c.setAttribute('fill', idx <= activeIdx ? '#38bdf8' : '#334155');
        c.style.cursor = 'pointer';
        c.addEventListener('click', () => applyEffortSelection(lvl, true));
        svg.appendChild(c);
      });
      stage.appendChild(svg);
    } else if (reasoningStyle === 'gravity-core') {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 220 96');
      svg.setAttribute('width', '220');
      svg.setAttribute('height', '90');
      info.levels.forEach((lvl, idx) => {
        const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        ring.setAttribute('cx', '110');
        ring.setAttribute('cy', '48');
        ring.setAttribute('r', String(14 + idx * 9));
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', idx <= activeIdx ? 'rgba(168, 85, 247, 0.85)' : 'rgba(148, 163, 184, 0.25)');
        ring.setAttribute('stroke-width', idx === activeIdx ? '2.5' : '1.3');
        ring.style.cursor = 'pointer';
        ring.addEventListener('click', () => applyEffortSelection(lvl, true));
        svg.appendChild(ring);
      });
      const core = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      core.setAttribute('cx', '110');
      core.setAttribute('cy', '48');
      core.setAttribute('r', String(7 + activeIdx * 2));
      core.setAttribute('fill', '#a855f7');
      svg.appendChild(core);
      stage.appendChild(svg);
    } else if (reasoningStyle === 'crystal-array') {
      const box = document.createElement('div');
      box.className = 'agy-mr-crystals';
      info.levels.forEach((lvl, idx) => {
        const pillar = document.createElement('button');
        pillar.type = 'button';
        pillar.className = 'agy-mr-pillar';
        pillar.style.height = (26 + idx * 12) + 'px';
        pillar.setAttribute('aria-pressed', idx <= activeIdx ? 'true' : 'false');
        pillar.textContent = formatEffortLabel(lvl, isZhHost());
        pillar.onclick = () => applyEffortSelection(lvl, true);
        box.appendChild(pillar);
      });
      stage.appendChild(box);
    }

    const lvlBar = document.createElement('div');
    lvlBar.className = 'agy-mr-levels';
    info.levels.forEach((lvl) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'agy-mr-lvl-btn';
      b.setAttribute('aria-pressed', lvl === info.currentEffort ? 'true' : 'false');
      b.textContent = formatEffortLabel(lvl, isZhHost());
      b.onclick = () => applyEffortSelection(lvl, true);
      lvlBar.appendChild(b);
    });
    stage.appendChild(lvlBar);
    pop.append(hdr, stage);
  }

  function renderModelSelectorPopover() {
    if (!selectorOpen || selectorRenderer === 'native') {
      removeEl(MODEL_POP_ID);
      return;
    }
    ensureStyle();
    const { triggerRect, compRect, convRect, dockRect, vw, vh } = findLayoutRects();
    const reasonPop = document.getElementById(REASON_POP_ID);
    const sRect = reasonPop ? reasonPop.getBoundingClientRect() : null;
    const layout = computeModelSelectorLayout({
      triggerRect,
      compRect: compRect || { left: 160, top: vh - 90, right: 700, bottom: vh - 20 },
      convRect,
      dockRect,
      sliderRect: sRect ? { left: sRect.left, top: sRect.top, right: sRect.right, bottom: sRect.bottom } : null,
      vw,
      vh,
      popW: 540,
      popH: 360,
    });

    let pop = document.getElementById(MODEL_POP_ID);
    if (!pop) {
      pop = document.createElement('div');
      pop.id = MODEL_POP_ID;
      pop.setAttribute('data-agy-mr-own', '1');
      pop.addEventListener('wheel', (e) => {
        if (selectorRenderer === 'prism-fan' || selectorRenderer === 'orbital-halo') {
          e.preventDefault();
          fanOffset = (fanOffset + (e.deltaY > 0 ? 1 : -1) + 6) % 6;
          renderModelSelectorPopover();
        }
      }, { passive: false });
      document.body.appendChild(pop);
    }
    const layoutKindMap = {
      'character-roster': 'roster-cards',
      'element-matrix': 'periodic-grid',
      'galaxy-map': 'star-map',
      'prism-fan': 'fanned-cards',
      'celestial-arc': 'sundial-160',
      'constellation-tree': 'star-tree',
      'floating-silk': 'silk-stairs',
      'orbital-halo': 'saturn-ring',
      'aurora-stream': 'aurora-lanes',
    };
    pop.setAttribute('data-ms-renderer', selectorRenderer);
    pop.setAttribute('data-ms-layout', layoutKindMap[selectorRenderer] || 'roster-cards');
    pop.style.left = layout.left + 'px';
    pop.style.bottom = layout.bottom + 'px';
    pop.replaceChildren();

    const roster = harvestNativeModelCatalog(document, DEFAULT_ROSTER);

    const hdr = document.createElement('div');
    hdr.className = 'agy-ms-hdr';
    const meta = MODEL_SELECTOR_RENDERER_META.find((m) => m.id === selectorRenderer) || MODEL_SELECTOR_RENDERER_META[0];
    const title = document.createElement('span');
    title.className = 'agy-ms-title';
    title.textContent = meta.icon + ' 模型选择器 · ' + meta.label + (roster.some((r) => r.harvested) ? ' (原生实时捕获)' : '');
    const nativeBtn = document.createElement('button');
    nativeBtn.type = 'button';
    nativeBtn.className = 'agy-mr-btn';
    nativeBtn.textContent = '↺ 原生';
    nativeBtn.onclick = () => {
      selectorRenderer = 'native';
      selectorOpen = false;
      notifyHost('hive-slot-change', { slotId: 'model-selector', packId: 'native' });
      removeEl(MODEL_POP_ID);
    };
    hdr.append(title, nativeBtn);

    const tabs = document.createElement('div');
    tabs.className = 'agy-ms-tabs';
    MODEL_SELECTOR_RENDERER_META.filter((m) => m.id !== 'native').forEach((m) => {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'agy-ms-tab';
      tb.setAttribute('aria-pressed', m.id === selectorRenderer ? 'true' : 'false');
      tb.textContent = m.icon + ' ' + m.short;
      tb.onclick = () => {
        selectorRenderer = m.id;
        notifyHost('hive-slot-change', { slotId: 'model-selector', packId: m.packId });
        renderModelSelectorPopover();
      };
      tabs.appendChild(tb);
    });

    const isSpatial = selectorRenderer === 'orbital-halo'
      || selectorRenderer === 'celestial-arc'
      || selectorRenderer === 'galaxy-map'
      || selectorRenderer === 'constellation-tree';

    if (isSpatial) {
      const stage = document.createElement('div');
      stage.className = 'agy-ms-orbit-stage';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'agy-ms-orbit-svg');
      svg.setAttribute('viewBox', '0 0 520 212');
      const ns = 'http://www.w3.org/2000/svg';

      if (selectorRenderer === 'orbital-halo') {
        const ringOuter = document.createElementNS(ns, 'ellipse');
        ringOuter.setAttribute('cx', '260'); ringOuter.setAttribute('cy', '108');
        ringOuter.setAttribute('rx', '215'); ringOuter.setAttribute('ry', '66');
        ringOuter.setAttribute('transform', 'rotate(-8 260 108)');
        ringOuter.setAttribute('fill', 'none'); ringOuter.setAttribute('stroke', 'rgba(56, 189, 248, 0.48)'); ringOuter.setAttribute('stroke-width', '1.8');
        const ringInner = document.createElementNS(ns, 'ellipse');
        ringInner.setAttribute('cx', '260'); ringInner.setAttribute('cy', '108');
        ringInner.setAttribute('rx', '132'); ringInner.setAttribute('ry', '42');
        ringInner.setAttribute('transform', 'rotate(6 260 108)');
        ringInner.setAttribute('fill', 'none'); ringInner.setAttribute('stroke', 'rgba(167, 139, 250, 0.42)'); ringInner.setAttribute('stroke-width', '1.4');
        const core = document.createElementNS(ns, 'circle');
        core.setAttribute('cx', '260'); core.setAttribute('cy', '108'); core.setAttribute('r', '14');
        core.setAttribute('fill', 'rgba(56, 189, 248, 0.72)');
        svg.append(ringOuter, ringInner, core);
      } else if (selectorRenderer === 'celestial-arc') {
        const dial = document.createElementNS(ns, 'path');
        dial.setAttribute('d', 'M 52 178 A 212 162 0 0 1 468 178');
        dial.setAttribute('fill', 'none'); dial.setAttribute('stroke', 'rgba(250, 204, 21, 0.45)'); dial.setAttribute('stroke-width', '2.2');
        const innerDial = document.createElementNS(ns, 'path');
        innerDial.setAttribute('d', 'M 118 182 A 145 108 0 0 1 402 182');
        innerDial.setAttribute('fill', 'none'); innerDial.setAttribute('stroke', 'rgba(56, 189, 248, 0.32)'); innerDial.setAttribute('stroke-dasharray', '4 4');
        svg.append(dial, innerDial);
      } else if (selectorRenderer === 'constellation-tree') {
        const trunk = document.createElementNS(ns, 'path');
        trunk.setAttribute('d', 'M 260 28 L 260 182 M 260 66 L 112 94 M 260 66 L 408 94 M 260 130 L 112 158 M 260 130 L 408 158');
        trunk.setAttribute('fill', 'none'); trunk.setAttribute('stroke', 'rgba(167, 139, 250, 0.52)'); trunk.setAttribute('stroke-width', '2');
        svg.appendChild(trunk);
      } else {
        const spiral = document.createElementNS(ns, 'path');
        spiral.setAttribute('d', 'M 60 160 Q 170 40 260 106 T 460 52');
        spiral.setAttribute('fill', 'none'); spiral.setAttribute('stroke', 'rgba(56, 189, 248, 0.42)'); spiral.setAttribute('stroke-width', '2');
        svg.appendChild(spiral);
      }
      stage.appendChild(svg);

      const nItems = roster.length;
      roster.forEach((item, idx) => {
        let px = 50;
        let py = 50;
        if (selectorRenderer === 'orbital-halo') {
          const ang = ((idx + fanOffset) / Math.max(1, nItems)) * Math.PI * 2 - Math.PI / 2;
          px = 50 + Math.cos(ang) * 38;
          py = 50 + Math.sin(ang) * 32;
        } else if (selectorRenderer === 'celestial-arc') {
          const frac = nItems > 1 ? idx / (nItems - 1) : 0.5;
          const ang = ((-80 + frac * 160) * Math.PI) / 180;
          px = 50 + Math.sin(ang) * 39;
          py = 82 - Math.cos(ang) * 58;
        } else if (selectorRenderer === 'constellation-tree') {
          const slots = [[50, 18], [22, 44], [78, 44], [22, 74], [78, 74], [50, 86]];
          const p = slots[idx % slots.length];
          px = p[0]; py = p[1];
        } else {
          const slots = [[20, 74], [34, 34], [50, 52], [68, 28], [82, 66], [48, 84]];
          const p = slots[idx % slots.length];
          px = p[0]; py = p[1];
        }

        const node = document.createElement('button');
        node.type = 'button';
        node.className = 'agy-ms-orbit-node';
        node.style.left = Math.round(px) + '%';
        node.style.top = Math.round(py) + '%';
        node.setAttribute('data-selected', selectedModelName === item.baseName ? '1' : '0');
        const img = document.createElement('img');
        img.alt = item.short;
        const url = resolveModelSpriteUrl(mediaOrigin, item.sprite, mediaToken);
        if (url) img.src = url;
        img.onerror = () => { try { img.style.display = 'none'; } catch {} };
        const lb = document.createElement('span');
        lb.textContent = (selectorRenderer === 'galaxy-map' ? '[' + item.element + '] ' : '') + item.short;
        node.append(img, lb);
        node.onclick = () => applyModelChoice(item);
        stage.appendChild(node);
      });

      pop.append(hdr, tabs, stage);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'agy-ms-grid';
    roster.forEach((item, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'agy-ms-card';
      card.setAttribute('data-family', item.family);
      card.setAttribute('data-selected', selectedModelName === item.baseName ? '1' : '0');
      if (selectorRenderer === 'prism-fan') {
        const rel = ((idx - fanOffset + roster.length) % roster.length) - Math.floor(roster.length / 2);
        card.style.transform = 'rotate(' + (rel * 4) + 'deg) translateY(' + Math.abs(rel) * 3 + 'px)';
      } else if (selectorRenderer === 'floating-silk') {
        card.style.marginLeft = (idx % 3) * 24 + 'px';
      }
      const img = document.createElement('img');
      img.className = 'agy-ms-avatar';
      img.alt = item.short;
      const url = resolveModelSpriteUrl(mediaOrigin, item.sprite, mediaToken);
      if (url) img.src = url;
      img.onerror = () => { try { img.style.display = 'none'; } catch {} };

      const txtCol = document.createElement('div');
      const nm = document.createElement('div');
      nm.className = 'agy-ms-name';
      nm.textContent = (selectorRenderer === 'element-matrix' ? '[' + item.element + ' · #' + (idx + 1) + '] ' : (item.element ? '[' + item.element + '] ' : '')) + item.baseName;
      const ds = document.createElement('div');
      ds.className = 'agy-ms-desc';
      ds.textContent = item.desc;
      txtCol.append(nm, ds);
      card.append(img, txtCol);
      card.onclick = () => applyModelChoice(item);
      grid.appendChild(card);
    });

    pop.append(hdr, tabs, grid);
  }

  function bindHostTrigger() {
    const trig = document.querySelector('[data-testid="model-selector-trigger"]');
    if (trig && trig !== triggerBoundEl) {
      if (triggerBoundEl && triggerClickHandler) {
        triggerBoundEl.removeEventListener('click', triggerClickHandler);
      }
      triggerClickHandler = () => {
        if (selectorRenderer === 'native') return;
        selectorOpen = !selectorOpen;
        if (selectorOpen) reasoningOpen = false;
        if (!reasoningOpen) removeEl(REASON_POP_ID);
        renderModelSelectorPopover();
      };
      trig.addEventListener('click', triggerClickHandler);
      triggerBoundEl = trig;
    }
    if (!docListenerBound) {
      docListenerBound = true;
      document.addEventListener('keydown', onKeyDown);
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      if (selectorOpen || reasoningOpen) {
        selectorOpen = false;
        reasoningOpen = false;
        removeEl(MODEL_POP_ID);
        removeEl(REASON_POP_ID);
      }
    }
  }

  function syncAll() {
    if (stopped) return;
    bindHostTrigger();
    renderReasoningTrigger();
    if (reasoningOpen) renderReasoningPopover();
    else removeEl(REASON_POP_ID);
    if (selectorOpen && selectorRenderer !== 'native') renderModelSelectorPopover();
    else removeEl(MODEL_POP_ID);
  }

  function update(nextPayload) {
    const p = nextPayload && typeof nextPayload === 'object' ? nextPayload : {};
    if (typeof p.mediaOrigin === 'string') mediaOrigin = p.mediaOrigin;
    if (typeof p.mediaToken === 'string') mediaToken = p.mediaToken;
    const nextReason = normalizeModelReasoningStyle(p.reasoningStyle || p.widgetSlots?.['reasoning-control']);
    const nextSel = normalizeModelSelectorRenderer(p.selectorRenderer || p.widgetSlots?.['model-selector']);
    reasoningStyle = nextReason;
    selectorRenderer = nextSel;
    if (reasoningStyle === 'native') reasoningOpen = false;
    if (selectorRenderer === 'native') selectorOpen = false;
    syncAll();
    return status();
  }

  function status() {
    return {
      installed: !stopped,
      owner,
      reasoningStyle,
      selectorRenderer,
      selectorOpen,
      reasoningOpen,
      currentEffort: currentEffort || readActiveTriggerInfo().currentEffort,
      queueStats: driveQueue.getStats(),
    };
  }

  function destroy() {
    stopped = true;
    driveQueue.abortAll();
    if (wheelDebounceTimer) {
      clearTimeout(wheelDebounceTimer);
      wheelDebounceTimer = null;
    }
    if (triggerBoundEl && triggerClickHandler) {
      triggerBoundEl.removeEventListener('click', triggerClickHandler);
      triggerBoundEl = null;
      triggerClickHandler = null;
    }
    if (docListenerBound) {
      docListenerBound = false;
      document.removeEventListener('keydown', onKeyDown);
    }
    document.querySelectorAll('[data-agy-mr-own="1"], #' + STYLE_ID).forEach((el) => el.remove?.());
    try { delete window[KEY]; } catch { window[KEY] = undefined; }
    return { destroyed: true };
  }

  syncAll();

  window[KEY] = {
    owner,
    update,
    setStyle: (s) => { reasoningStyle = normalizeModelReasoningStyle(s); syncAll(); return status(); },
    setSelectorRenderer: (s) => { selectorRenderer = normalizeModelSelectorRenderer(s); syncAll(); return status(); },
    openSelector: () => { selectorOpen = selectorRenderer !== 'native'; syncAll(); return status(); },
    closeSelector: () => { selectorOpen = false; removeEl(MODEL_POP_ID); return status(); },
    openReasoning: () => { reasoningOpen = reasoningStyle !== 'native'; syncAll(); return status(); },
    closeReasoning: () => { reasoningOpen = false; removeEl(REASON_POP_ID); return status(); },
    stepWheelEffort: (delta) => applyEffortSelection(stepEffortLevel(readActiveTriggerInfo().levels, readActiveTriggerInfo().currentEffort, delta), true),
    status,
    destroy,
  };
  return window[KEY].status();
})`;
}

function buildHostModelReasoningBootstrapScript(payload = {}) {
  const fnSource = buildHostModelReasoningRuntimeSource();
  return `(${fnSource})(${JSON.stringify(payload || {})})`;
}

module.exports = {
  EFFORT_ORDER,
  MODEL_REASONING_STYLE_META,
  GACHA_MODEL_REASONING_POOL,
  LEGACY_MODEL_STYLE_ALIASES,
  CONSTELLATION_SLOT_POINTS,
  MODEL_SELECTOR_RENDERER_META,
  normalizeModelReasoningStyle,
  normalizeModelSelectorRenderer,
  classifyModelFamily,
  classifyEffortLevel,
  classifyModelStatusTag,
  formatEffortLabel,
  parseModelTriggerInfo,
  resolveDefaultModelLevels,
  resolveSliderRatio,
  resolveEffortFromRatio,
  stepEffortLevel,
  resolveAstrolabeEffortFromPoint,
  resolveConstellationEffortFromPoint,
  pickNextGachaModelStyle,
  computeSliderPopoverLayout,
  computeModelSelectorLayout,
  resolveModelSpriteUrl,
  matchNativeModelRow,
  harvestNativeModelCatalog,
  createSerialDriveQueue,
  buildHostModelReasoningRuntimeSource,
  buildHostModelReasoningBootstrapScript,
};
