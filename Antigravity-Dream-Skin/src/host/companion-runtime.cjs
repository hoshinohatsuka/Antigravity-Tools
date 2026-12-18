/**
 * @file Unified In-DOM 5-Role Companion Orchestrator (5 Stages + 16px Snap Drag Dock + Voice + 12 Eggs, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/host-injector.mjs & src/cdp/theme/theme-visual-stages.mjs & theme-css-stages.mjs)
 * under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Avoids relational has-selectors and innerText, uses `.textContent` and `<img>` APNGs (zero `<canvas>` redraw), and cleans up 100% on destroy().
 */

const { OVERLAY_Z_TOKENS, MOTION_TOKENS, buildHostOverlayHelpersSnippet } = require('../../../shared/overlay-motion-tokens.cjs');
const { buildHostAudioHelpersSnippet } = require('../../../shared/audio-engine-helpers.cjs');
const { buildHostDockGeometrySnippet } = require('./dock-drag-geometry.cjs');
const { buildHostVoiceRuntimeSnippet } = require('./voice-runtime.cjs');
const { ROLE_PALETTES, buildHostEasterEggsRuntimeSnippet } = require('./easter-eggs-runtime.cjs');

const COMPANION_SLOT_IDS = Object.freeze([
  'composer-dock',
  'inline-cat',
  'corner-watermark',
  'home-stage',
  'ask-stage',
  'voice-pack',
  'character-skin',
]);

const ROLE_CREST_SVGS = Object.freeze({
  neon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z"/></svg>',
  hydrogen: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="7"/><path d="M13 6l-4 7h4l-2 5"/></svg>',
  carbon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="12 2 20 7 20 17 12 22 4 17 4 7"/></svg>',
  claude: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 12c-3-4-7-3-7 0s4 4 7 0zm0 0c3-4 7-3 7 0s-4 4-7 0z"/></svg>',
  gpt: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 17l4-10 4 4 4-4 4 10H4z"/></svg>',
});

const HOME_ROLES = Object.freeze([
  { id: 'neon', name: 'Neon', sprite: 'neon-thinking.png', tip: 'Neon · 炫彩哈基米（点击摸头）' },
  { id: 'hydrogen', name: 'Hydrogen', sprite: 'hydrogen-idle.png', tip: 'Hydrogen · 星穹闪电猫（点击摸头）' },
  { id: 'carbon', name: 'Carbon', sprite: 'carbon-thinking.png', tip: 'Carbon · 五彩斑斓的黑（点击摸头）' },
  { id: 'claude', name: 'Claude', sprite: 'claude-thinking.png', tip: 'Claude · 橘发大小姐（点击摸头）' },
  { id: 'gpt', name: 'GPT', sprite: 'gpt-thinking.png', tip: 'GPT · 白紫小龙娘（点击摸头）' },
]);

function buildHostCompanionFactorySource() {
  const overlaySnippet = buildHostOverlayHelpersSnippet();
  const audioSnippet = buildHostAudioHelpersSnippet();
  const dockGeoSnippet = buildHostDockGeometrySnippet();
  const voiceSnippet = buildHostVoiceRuntimeSnippet();
  const eggsSnippet = buildHostEasterEggsRuntimeSnippet();

  return `(function initAgyHiveCompanion(payload) {
  const KEY = '__agyHiveCompanionV1';
  const STYLE_ID = 'agy-hive-companion-style-v1';
  const DOCK_ID = 'agy-hive-composer-dock';
  const SNAP_OVERLAY_ID = 'agy-hive-snap-overlay';
  const DOCK_CTX_MENU_ID = 'agy-hive-dock-ctx-menu';
  const WATERMARK_ID = 'agy-hive-corner-watermark';
  const HOME_STAGE_ID = 'agy-hive-home-stage';
  const INLINE_ID = 'agy-hive-inline-cat';
  const BUBBLE_ID = 'agy-hive-voice-subtitle';

  const initObj = payload && typeof payload === 'object' ? payload : {};
  if (window[KEY] && typeof window[KEY].update === 'function') {
    if (window[KEY].owner === initObj.owner) {
      return window[KEY].update(initObj);
    }
    try { window[KEY].destroy(); } catch {}
  }

  const ROLE_PALETTES = ${JSON.stringify(ROLE_PALETTES)};
  const ROLE_CREST_SVGS = ${JSON.stringify(ROLE_CREST_SVGS)};
  const HOME_ROLES = ${JSON.stringify(HOME_ROLES)};
  const ACTION_LABELS = {
    thinking: '思考中',
    reading: '读代码中',
    editing: '改文件中',
    running: '跑终端中',
    asking: '等你拍板',
    ponder: '沉思推演',
    idle: '待命休息',
  };

${overlaySnippet}
  const overlayHelpers = window.__AGY_OVERLAY_HELPERS__ || window.__GEMINEKO_OVERLAY_HELPERS__ || createAgyOverlayHelpers();
  window.__AGY_OVERLAY_HELPERS__ = overlayHelpers;

${audioSnippet}
  const audioHelpers = (window.__AGY_AUDIO_HELPERS__ || window.__GEMINEKO_AUDIO_HELPERS__ || createAgyAudioHelpers()).retain('agy-hive-companion');

${dockGeoSnippet}
  const dockGeo = createAgyDockGeometry();

${voiceSnippet}
${eggsSnippet}

  const owner = String(initObj.owner || 'agy-tools');
  let mediaOrigin = String(initObj.mediaOrigin || '');
  let mediaToken = String(initObj.mediaToken || '');
  let cfg = normalizeConfig(initObj.config);
  let activity = normalizeActivity(initObj.activity);
  let stopped = false;
  let collapsed = false;
  let sseSource = null;
  let dragState = null;
  let dragMoveRaf = 0;
  let suppressNextClickUntil = 0;
  let dockCtxMenuOpen = false;
  let inlineClickCount = 0;
  let inlineClickTimer = 0;
  let menuTitleClickCount = 0;
  let menuTitleClickAt = 0;
  let bubbleTimer = 0;
  let syncTimer = 0;
  let kwDebounceTimer = 0;
  let timeCheckTimer = 0;
  const transientTimers = new Set();
  function trackTimeout(fn, delayMs) {
    const tid = setTimeout(() => {
      transientTimers.delete(tid);
      if (!stopped) fn();
    }, delayMs);
    transientTimers.add(tid);
    return tid;
  }

  let askStageRef = null;
  let askOptListRef = null;
  let askLabelsSig = '';
  let askRouletteTimer = 0;
  let askHoveredIdx = -1;
  let askLitIdx = 0;
  let askOptCount = 2;

  let composerObs = null;
  let observedComposerAnchor = null;
  let stagePosRaf = 0;

  const docControllers = [];
  let mutatingOwnDom = false;
  let domObserver = null;
  let unsubSharedDomObserver = null;

  function normalizeConfig(raw) {
    const c = raw && typeof raw === 'object' ? raw : {};
    return {
      enabled: c.enabled !== false,
      focusMode: Boolean(c.focusMode),
      roleMode: ['auto', 'neon', 'hydrogen', 'carbon', 'claude', 'gpt'].includes(c.roleMode) ? c.roleMode : 'auto',
      characterSkin: ['default', 'crown', 'pajama', 'ultimate', 'custom'].includes(c.characterSkin) ? c.characterSkin : 'default',
      customSkinDir: typeof c.customSkinDir === 'string' ? c.customSkinDir : '',
      dockSide: c.dockSide === 'right' ? 'right' : 'left',
      dockLocked: Boolean(c.dockLocked),
      dockPosition: dockGeo.normalizeDockPosition(c.dockPosition),
      widgetSlots: c.widgetSlots && typeof c.widgetSlots === 'object' ? { ...c.widgetSlots } : {},
      voice: {
        enabled: c.voice?.enabled !== false && c.voiceMuted !== true,
        volume: Number.isFinite(Number(c.voiceVolume)) ? Math.max(0, Math.min(1, Number(c.voiceVolume) / 100)) : 0.75,
        lastRole: c.roleMode && c.roleMode !== 'auto' ? c.roleMode : 'neon',
      },
      audio: {
        voiceMuted: Boolean(c.voiceMuted),
        sfxMuted: Boolean(c.sfxMuted),
        sfxEnabled: c.sfxMuted !== true,
      },
      easterEggs: {
        enabled: c.easterEggsEnabled !== false,
        soundEnabled: c.sfxMuted !== true,
        unlocked: Array.isArray(c.unlockedEggs) ? c.unlockedEggs : [],
      },
      updatedAt: Number(c.updatedAt || 1),
    };
  }

  function normalizeActivity(raw) {
    const a = raw && typeof raw === 'object' ? raw : {};
    const role = ROLE_PALETTES[a.role] ? a.role : 'neon';
    const actRaw = String(a.action || 'idle').toLowerCase();
    const action = ['thinking', 'reading', 'editing', 'running', 'asking', 'idle', 'ponder'].includes(actRaw) ? actRaw : 'idle';
    return {
      active: Boolean(a.active),
      role,
      action,
      actionLabel: String(a.actionLabel || ACTION_LABELS[action] || '待命休息'),
      phase: String(a.phase || 'idle'),
      phaseLabel: String(a.phaseLabel || (a.phase === 'executor' ? '执行模式' : a.phase === 'planner' ? '编排模式' : '待机中')),
      model: String(a.model || 'gemini-4-neon'),
      lastTool: String(a.lastTool || ''),
      hasError: Boolean(a.hasError),
      contextPct: Number(a.contextPct || 0),
      quotaState: String(a.quotaState || 'ok'),
    };
  }

  function sendHostAction(actionPayload) {
    try {
      if (typeof window.__agyToolsSend === 'function') {
        window.__agyToolsSend(JSON.stringify({ ...actionPayload, owner }));
      }
    } catch {}
  }

  function resolveSlotRenderer(slotKey, fallbackRenderer) {
    const rawId = String(cfg.widgetSlots?.[slotKey] || 'native').trim().toLowerCase();
    if (!rawId || rawId === 'native') return 'native';
    const table = {
      'official-dock-classic': 'classic-dock',
      'official-dock-mini-cat': 'mini-cat',
      'official-ic-sprite-badge': 'sprite-badge',
      'official-ic-minimal-avatar': 'minimal-avatar',
      'official-wm-crest-sprite': 'crest-sprite',
      'official-wm-heroic-live': 'heroic-live',
      'official-wm-crest-only': 'crest-only',
      'official-hs-five-cats': 'five-cats',
      'official-hs-compact-roster': 'compact-roster',
      'official-as-ponder-stage': 'ponder-stage',
      'official-as-compact-bubble': 'compact-bubble',
    };
    return table[rawId] || fallbackRenderer;
  }

  function resolveActiveRole() {
    if (cfg.roleMode && cfg.roleMode !== 'auto' && ROLE_PALETTES[cfg.roleMode]) {
      return cfg.roleMode;
    }
    return ROLE_PALETTES[activity.role] ? activity.role : 'neon';
  }

  function resolveActiveAction() {
    if (activity.active) return activity.action === 'ponder' ? 'thinking' : activity.action;
    return 'idle';
  }

  const cdpBlobCache = new Map();
  const pendingCdpAssets = new Map();
  const blobUrlsToRevoke = new Set();
  let assetReqSeq = 0;

  function makeAssetKey(kind, relPath, pack, skin) {
    return (kind || 'sprite') + '|' + (relPath || '') + '|' + (pack || '') + '|' + (skin || '');
  }

  function dataUrlToBlobUrl(dataUrl, mimeHint) {
    try {
      const s = String(dataUrl || '');
      if (!s.startsWith('data:')) return '';
      const marker = ';base64,';
      const markerIdx = s.indexOf(marker);
      if (markerIdx < 5) return '';
      const headerMime = s.slice(5, markerIdx);
      const b64 = s.slice(markerIdx + marker.length);
      const raw = atob(b64);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const blob = new Blob([bytes], { type: mimeHint || headerMime || 'application/octet-stream' });
      const blobUrl = URL.createObjectURL(blob);
      blobUrlsToRevoke.add(blobUrl);
      return blobUrl;
    } catch {
      return String(dataUrl || '');
    }
  }

  function requestCdpAsset(kind, relPath, opts, cb) {
    const o = opts && typeof opts === 'object' ? opts : {};
    if (stopped || !relPath) {
      try { cb(''); } catch {}
      return;
    }
    const pack = String(o.pack || '');
    const skin = String(o.skin || '');
    const cacheKey = makeAssetKey(kind, relPath, pack, skin);
    const cached = cdpBlobCache.get(cacheKey);
    if (cached) {
      try { cb(cached); } catch {}
      return;
    }
    if (typeof window.__agyToolsSend !== 'function') {
      try { cb(''); } catch {}
      return;
    }
    const reqId = 'hive-' + (++assetReqSeq);
    const timer = setTimeout(() => {
      const p = pendingCdpAssets.get(reqId);
      if (!p) return;
      pendingCdpAssets.delete(reqId);
      p.cbs.forEach((fn) => { try { fn(''); } catch {} });
    }, 3500);
    pendingCdpAssets.set(reqId, { cacheKey, timer, cbs: [cb] });
    sendHostAction({
      type: 'hive-fetch-asset',
      target: 'companion',
      reqId,
      kind,
      relPath,
      pack,
      skin,
    });
  }

  function deliverAsset(reqId, dataUrl, mime) {
    const entry = pendingCdpAssets.get(reqId);
    if (!entry) return;
    clearTimeout(entry.timer);
    pendingCdpAssets.delete(reqId);
    let url = '';
    if (dataUrl) {
      url = dataUrlToBlobUrl(dataUrl, mime) || String(dataUrl);
      if (cdpBlobCache.size >= 40) {
        const firstKey = cdpBlobCache.keys().next().value;
        if (firstKey !== undefined) {
          const oldUrl = cdpBlobCache.get(firstKey);
          cdpBlobCache.delete(firstKey);
          if (typeof oldUrl === 'string' && oldUrl.startsWith('blob:')) {
            blobUrlsToRevoke.delete(oldUrl);
            try { URL.revokeObjectURL(oldUrl); } catch {}
          }
        }
      }
      cdpBlobCache.set(entry.cacheKey, url);
    }
    entry.cbs.forEach((fn) => { try { fn(url); } catch {} });
  }

  function parseSpriteRequestMeta(url) {
    const s = String(url || '');
    const prefix = '/hive-sprites/';
    const idx = s.indexOf(prefix);
    if (idx < 0) return null;
    const tail = s.slice(idx + prefix.length);
    const qIdx = tail.indexOf('?');
    const rawRel = qIdx >= 0 ? tail.slice(0, qIdx) : tail;
    const rawQuery = qIdx >= 0 ? tail.slice(qIdx + 1) : '';
    let relPath = rawRel;
    try { relPath = decodeURIComponent(rawRel); } catch {}
    try {
      const qs = new URLSearchParams(rawQuery);
      return {
        relPath,
        pack: qs.get('pack') || '',
        skin: qs.get('skin') || '',
      };
    } catch {
      return { relPath, pack: '', skin: '' };
    }
  }

  function spriteUrlFor(role, action, opts = {}) {
    if (!mediaOrigin) return '';
    const r = ROLE_PALETTES[role] ? role : 'neon';
    const act = ['thinking', 'reading', 'editing', 'running', 'asking', 'ponder', 'idle'].includes(action) ? action : 'thinking';
    const qs = [];
    if (mediaToken) qs.push('token=' + encodeURIComponent(mediaToken));
    if (opts.pack) qs.push('pack=' + encodeURIComponent(opts.pack));
    if (cfg.characterSkin && cfg.characterSkin !== 'default') {
      qs.push('skin=' + encodeURIComponent(cfg.characterSkin));
      if (cfg.characterSkin === 'custom' && cfg.updatedAt) {
        qs.push('sv=' + encodeURIComponent(String(cfg.updatedAt)));
      }
    }
    qs.push('v=2');
    return mediaOrigin + '/hive-sprites/' + r + '-' + act + '.png?' + qs.join('&');
  }

  function bindSpriteImage(imgEl, url, fallbackRole) {
    if (!imgEl) return;
    imgEl.dataset.agyRole = fallbackRole || 'neon';
    if (imgEl.dataset.agyErrBound !== '1') {
      imgEl.dataset.agyErrBound = '1';
      const fallbackToThinking = () => {
        if (imgEl.dataset.agyFb === '1' || imgEl.dataset.agyFb === '2') {
          imgEl.dataset.agyFb = '2';
          imgEl.style.display = 'none';
          return;
        }
        imgEl.dataset.agyFb = '1';
        const r = imgEl.dataset.agyRole || 'neon';
        const fbUrl = spriteUrlFor(r, 'thinking');
        if (fbUrl && fbUrl !== imgEl.src) {
          imgEl.src = fbUrl;
        } else {
          imgEl.style.display = 'none';
        }
      };
      imgEl.addEventListener('error', () => {
        if (imgEl.dataset.agyFb === '2') {
          imgEl.style.display = 'none';
          return;
        }
        const meta = parseSpriteRequestMeta(imgEl.getAttribute('data-agy-src') || imgEl.src);
        if (meta && imgEl.dataset.agyFb === '0') {
          imgEl.dataset.agyFb = 'cdp';
          const expectSrc = imgEl.getAttribute('data-agy-src') || '';
          requestCdpAsset('sprite', meta.relPath, { pack: meta.pack, skin: meta.skin }, (blobUrl) => {
            if (stopped || !imgEl.isConnected || imgEl.getAttribute('data-agy-src') !== expectSrc) return;
            if (blobUrl) {
              imgEl.style.display = '';
              imgEl.src = blobUrl;
              return;
            }
            fallbackToThinking();
          });
          return;
        }
        fallbackToThinking();
      });
    }
    if (!url) {
      imgEl.style.display = 'none';
      return;
    }
    if (imgEl.getAttribute('data-agy-src') !== url) {
      imgEl.dataset.agyFb = '0';
      imgEl.style.display = '';
      imgEl.setAttribute('data-agy-src', url);
      const meta = parseSpriteRequestMeta(url);
      const cached = meta ? cdpBlobCache.get(makeAssetKey('sprite', meta.relPath, meta.pack, meta.skin)) : '';
      imgEl.src = cached || url;
    }
  }

  function isHostDarkTheme() {
    const htmlCls = (document.documentElement.className || '') + ' ' + (document.body?.className || '');
    if (/\\bdark\\b|vs-dark/i.test(htmlCls)) return true;
    if (/\\blight\\b/i.test(htmlCls)) return false;
    return true;
  }

  function showBubble(text, ttlMs = 3400, opts = {}) {
    if (!text || !document.body) return;
    ensureStyle();
    let el = document.getElementById(BUBBLE_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = BUBBLE_ID;
      el.setAttribute('data-agy-hive-own', '1');
      el.title = '连点三次触发哈基米曼波彩蛋~';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        eggsRuntime.onQuoteBubbleTap(resolveActiveRole());
      });
      document.body.appendChild(el);
    }
    const pal = ROLE_PALETTES[opts.role || resolveActiveRole()] || ROLE_PALETTES.neon;
    el.style.setProperty('--agy-role-primary', pal.primary);
    el.textContent = String(text);
    const dock = document.getElementById(DOCK_ID);
    const anchorRect = dock && dock.isConnected && !dock.classList.contains('is-hidden')
      ? dock.getBoundingClientRect()
      : { left: 24, top: window.innerHeight - 90, width: 120, height: 60, right: 144, bottom: window.innerHeight - 30 };
    const pos = overlayHelpers.computeFloatingPosition({
      anchorRect,
      floatingRect: { width: Math.min(300, Math.max(160, el.offsetWidth || 220)), height: Math.max(36, el.offsetHeight || 42) },
      viewport: { width: window.innerWidth || 1280, height: window.innerHeight || 800 },
      preferredPlacement: 'top',
      offset: 10,
      padding: 12,
    });
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
    el.classList.add('is-open');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => {
      if (el && el.isConnected) el.remove();
    }, Math.max(1200, Number(ttlMs) || 3400));
  }

  function spawnHeart(x, y) {
    if (!document.body) return;
    const h = document.createElement('div');
    h.className = 'agy-hive-heart';
    h.setAttribute('data-agy-hive-own', '1');
    h.textContent = '💖';
    h.style.left = Math.round(x) + 'px';
    h.style.top = Math.round(y) + 'px';
    document.body.appendChild(h);
    trackTimeout(() => h.remove(), 880);
  }

  const voiceRuntime = createAgyVoiceRuntime({
    owner,
    mediaOrigin,
    mediaToken,
    config: cfg,
    showBubble,
    requestAudioAsset: (relPath, cb) => requestCdpAsset('audio', relPath, {}, cb),
    playAudioFallback: (relPath, volume) => {
      if (!relPath) return;
      sendHostAction({ type: 'hive-play-audio', kind: 'audio', relPath, volume });
    },
  }, audioHelpers);
  const eggsRuntime = createAgyEasterEggsRuntime({
    mediaOrigin,
    mediaToken,
    config: cfg,
    showBubble,
    playVoice: (voiceOpts) => voiceRuntime.playVoice(voiceOpts),
    onUnlockEgg: (eggId, unlocked) => {
      cfg.easterEggs.unlocked = unlocked;
      sendHostAction({ type: 'hive-egg-unlock', eggId, unlocked });
    },
  }, audioHelpers);

  window.__AGY_HIVE_EGG_API__ = {
    owner,
    onHomeEmblemTap: (info) => eggsRuntime.onHomeEmblemTap(info),
    onQuoteBubbleTap: () => eggsRuntime.onQuoteBubbleTap(resolveActiveRole()),
    onComposerFocusCombo: () => eggsRuntime.onComposerFocusCombo(resolveActiveRole()),
    triggerById: (eggId, anchorEl, opts) => eggsRuntime.triggerById(eggId, anchorEl, opts),
    triggerSupremeParade: (src) => eggsRuntime.triggerSupremeParade(src),
  };

  function ensureStyle() {
    if (!document.head) return;
    let st = document.getElementById(STYLE_ID);
    if (st) return;
    st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = \`
#\${DOCK_ID} {
  position: fixed;
  z-index: 18;
  display: inline-flex;
  align-items: flex-end;
  gap: 8px;
  pointer-events: auto;
  user-select: none;
  touch-action: none;
  transition: opacity 0.16s ease, transform 0.16s ease;
}
#\${DOCK_ID}.is-hidden { display: none !important; }
#\${DOCK_ID}.is-right { flex-direction: row-reverse; }
#\${DOCK_ID}.is-dragging { opacity: 0.94; cursor: grabbing !important; }
#\${DOCK_ID}[data-agy-dock-mode="mini-cat"] .agy-hive-dock-badge { display: none !important; }
#\${DOCK_ID} .agy-hive-dock-cat {
  width: 72px;
  height: 72px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
  transition: transform 0.18s cubic-bezier(.22,1.5,.4,1);
}
#\${DOCK_ID} .agy-hive-dock-cat:active { transform: scale(1.06, 0.90); cursor: grabbing; }
#\${DOCK_ID} .agy-hive-dock-sprite {
  width: 68px;
  height: 68px;
  object-fit: contain;
  pointer-events: none;
}
#\${DOCK_ID}.is-right .agy-hive-dock-sprite { transform: scaleX(-1); }
#\${DOCK_ID} .agy-hive-dock-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px;
  border-radius: 14px;
  background: rgba(18, 19, 34, 0.88);
  color: #f8fafc;
  border: 1px solid rgba(167, 139, 250, 0.38);
  box-shadow: 0 10px 26px rgba(10, 12, 24, 0.34);
  font-size: 11.5px;
  backdrop-filter: blur(12px);
}
#\${DOCK_ID}.is-collapsed .agy-hive-dock-badge-body { display: none; }
#\${DOCK_ID} .agy-hive-dock-top { display: flex; align-items: center; gap: 6px; font-weight: 700; }
#\${DOCK_ID} .agy-hive-phase {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(139, 92, 246, 0.25);
  color: #ddd6fe;
  font-size: 10px;
}
#\${DOCK_ID} .agy-hive-sub { font-size: 10.5px; color: #cbd5e1; margin-top: 2px; }
#\${DOCK_ID} .agy-hive-dock-btn {
  border: none;
  background: rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  border-radius: 8px;
  padding: 2px 6px;
  font-size: 11px;
  cursor: pointer;
}
#\${SNAP_OVERLAY_ID} {
  position: fixed;
  inset: 0;
  z-index: var(--agy-z-drawer, ${OVERLAY_Z_TOKENS.drawer});
  pointer-events: none;
  display: none;
}
#\${SNAP_OVERLAY_ID}.is-visible { display: block; }
#\${SNAP_OVERLAY_ID} .agy-snap-grid {
  position: absolute;
  inset: 0;
  background-image: linear-gradient(to right, rgba(139, 92, 246, 0.14) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(139, 92, 246, 0.14) 1px, transparent 1px);
  background-size: 16px 16px;
}
#\${SNAP_OVERLAY_ID} .agy-snap-guide-v,
#\${SNAP_OVERLAY_ID} .agy-snap-guide-h {
  position: fixed;
  display: none;
  background: rgba(236, 72, 153, 0.78);
}
#\${SNAP_OVERLAY_ID} .agy-snap-guide-v.is-active { display: block; top: 0; bottom: 0; width: 1.5px; }
#\${SNAP_OVERLAY_ID} .agy-snap-guide-h.is-active { display: block; left: 0; right: 0; height: 1.5px; }
#\${SNAP_OVERLAY_ID} .agy-snap-hud {
  position: fixed;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(18, 20, 38, 0.92);
  color: #f8fafc;
  border: 1px solid rgba(167, 139, 250, 0.45);
  font-size: 11px;
}
#\${DOCK_CTX_MENU_ID} {
  position: fixed;
  z-index: var(--agy-z-tooltip, ${OVERLAY_Z_TOKENS.tooltip});
  min-width: 196px;
  padding: 6px;
  border-radius: 12px;
  background: rgba(20, 18, 36, 0.96);
  color: #f8fafc;
  border: 1px solid rgba(167, 139, 250, 0.42);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.48);
  display: none;
  flex-direction: column;
  gap: 3px;
}
#\${DOCK_CTX_MENU_ID}.is-open { display: flex; }
#\${DOCK_CTX_MENU_ID} .agy-dock-menu-title {
  padding: 4px 8px;
  font-size: 11px;
  font-weight: 800;
  color: #c4b5fd;
  cursor: pointer;
}
#\${DOCK_CTX_MENU_ID} button {
  text-align: left;
  border: none;
  background: transparent;
  color: inherit;
  border-radius: 8px;
  padding: 6px 8px;
  font-size: 12px;
  cursor: pointer;
}
#\${DOCK_CTX_MENU_ID} button:hover { background: rgba(139, 92, 246, 0.22); }
#\${INLINE_ID} {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-right: 6px;
  padding: 1px 7px 1px 3px;
  border-radius: 999px;
  background: rgba(139, 92, 246, 0.14);
  border: 1px solid rgba(167, 139, 250, 0.34);
  font-size: 11px;
  font-weight: 700;
  color: #e9d5ff;
  vertical-align: middle;
  cursor: pointer;
}
#\${INLINE_ID} img { width: 22px; height: 22px; object-fit: contain; }
#\${INLINE_ID}[data-agy-inline-mode="minimal-avatar"] .agy-inline-label { display: none; }
#\${WATERMARK_ID} {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 3;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  opacity: 0.72;
  pointer-events: auto;
  cursor: pointer;
  user-select: none;
  transition: opacity 0.2s ease, transform 0.2s ease;
}
#\${WATERMARK_ID}:hover { opacity: 0.96; transform: translateY(-2px); }
#\${WATERMARK_ID} .agy-wm-crest { color: var(--agy-role-primary, #a78bfa); opacity: 0.85; }
#\${WATERMARK_ID} img.agy-wm-sprite { width: 88px; height: 88px; object-fit: contain; }
#\${WATERMARK_ID}[data-agy-wm-mode="heroic-live"] img.agy-wm-sprite { width: 118px; height: 148px; }
#\${WATERMARK_ID}[data-agy-wm-mode="crest-only"] img.agy-wm-sprite { display: none; }
#\${WATERMARK_ID} .agy-wm-tag { font-size: 10px; font-weight: 800; color: #cbd5e1; letter-spacing: 0.05em; }
#\${HOME_STAGE_ID} {
  position: fixed;
  left: 50%;
  bottom: 112px;
  z-index: 12;
  padding: 5px 10px;
  border-radius: 12px;
  background: rgba(22, 18, 40, 0.72);
  border: 1px solid rgba(167, 139, 250, 0.36);
  box-shadow: 0 8px 24px rgba(10, 12, 26, 0.28);
  backdrop-filter: blur(14px) saturate(1.25);
  -webkit-backdrop-filter: blur(14px) saturate(1.25);
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  pointer-events: auto;
  user-select: none;
  box-sizing: border-box;
  overflow: hidden;
}
#\${HOME_STAGE_ID}.is-light,
html[data-agy-tools-theme="light"] #\${HOME_STAGE_ID} {
  background: rgba(255, 253, 255, 0.78);
  border-color: rgba(124, 58, 237, 0.24);
  box-shadow: 0 6px 18px rgba(36, 25, 56, 0.12);
}
#\${HOME_STAGE_ID} .agy-home-stage-sub {
  font-size: 11px;
  font-weight: 800;
  color: #ddd6fe;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
#\${HOME_STAGE_ID}.is-light .agy-home-stage-sub,
html[data-agy-tools-theme="light"] #\${HOME_STAGE_ID} .agy-home-stage-sub {
  color: #4c1d95;
}
#\${HOME_STAGE_ID} .agy-home-cast {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: nowrap;
  min-width: 0;
}
#\${HOME_STAGE_ID} .agy-home-actor {
  border: none;
  background: transparent;
  color: #f8fafc;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  padding: 3px 6px;
  border-radius: 8px;
  white-space: nowrap;
  transition: background-color 140ms ease, transform 140ms ease;
}
#\${HOME_STAGE_ID}.is-light .agy-home-actor,
html[data-agy-tools-theme="light"] #\${HOME_STAGE_ID} .agy-home-actor {
  color: #241938;
}
#\${HOME_STAGE_ID} .agy-home-actor:hover { background: rgba(139, 92, 246, 0.18); transform: translateY(-1px); }
#\${HOME_STAGE_ID} .agy-home-actor img { width: 30px; height: 30px; object-fit: contain; }
#\${HOME_STAGE_ID}[data-agy-hs-mode="compact-roster"] .agy-home-actor img { width: 24px; height: 24px; }
#\${HOME_STAGE_ID} .agy-home-actor span { font-size: 10.5px; font-weight: 700; }
.agy-ask-mascot-col {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px 8px;
  cursor: pointer;
  user-select: none;
}
.agy-ask-thought-bubble {
  display: inline-flex;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 12px;
  background: rgba(20, 18, 38, 0.92);
  border: 1px solid rgba(167, 139, 250, 0.45);
  color: #94a3b8;
  font-size: 12px;
  font-weight: 800;
}
.agy-ask-opt-letter.is-lit { color: #f472b6; transform: scale(1.15); }
.agy-ask-ponder-img { width: 80px; height: 80px; object-fit: contain; }
[data-agy-as-mode="compact-bubble"] .agy-ask-ponder-img { width: 52px; height: 52px; }
#\${HOME_STAGE_ID}.is-hidden { display: none !important; }
#\${DOCK_ID}.is-dragging { z-index: 48; }
#\${BUBBLE_ID} {
  position: fixed;
  z-index: 25;
  max-width: min(300px, calc(100vw - 24px));
  padding: 8px 12px;
  border-radius: 14px;
  background: rgba(18, 20, 38, 0.94);
  color: #f8fafc;
  border: 1.5px solid var(--agy-role-primary, #8b5cf6);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.35);
  font-size: 12px;
  font-weight: 600;
  pointer-events: auto;
  cursor: pointer;
}
.agy-hive-heart {
  position: fixed;
  z-index: var(--agy-z-toast, ${OVERLAY_Z_TOKENS.toast});
  font-size: 16px;
  pointer-events: none;
  animation: agyHeartFloat 0.85s ease-out forwards;
}
@keyframes agyHeartFloat {
  0% { opacity: 1; transform: translateY(0) scale(0.8); }
  100% { opacity: 0; transform: translateY(-32px) scale(1.2); }
}
html[data-agy-hidden="1"] *, html[data-agy-hidden="1"] *::before, html[data-agy-hidden="1"] *::after {
  animation-play-state: paused !important;
}
    \`;
    document.head.appendChild(st);
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 120 || r.height < 36) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
  }

  function findComposerAnchor() {
    const selectors = [
      '#antigravity\\\\.agentSidePanelInputBox',
      '.surface-composer-card',
      '[data-testid="agent-input-box"]',
      '.surface-composer',
      '.composer-box',
    ];
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (isElementVisible(el)) return el;
      }
    }
    const fallbacks = [
      '[contenteditable="true"][role="textbox"]',
      'textarea[placeholder*="Ask" i]',
      'textarea[placeholder*="Antigravity" i]',
      'textarea[placeholder*="输入" i]',
      'textarea[placeholder*="发送" i]',
      '.part.auxiliarybar textarea',
      '.part.sidebar textarea',
    ];
    for (const sel of fallbacks) {
      try {
        const list = document.querySelectorAll(sel);
        for (const el of list) {
          if (!isElementVisible(el)) continue;
          const parentFallback = (el.parentElement && el.parentElement !== document.body && el.parentElement !== document.documentElement)
            ? el.parentElement
            : el;
          let card = el.closest?.('.surface-composer-card, .surface-composer, [data-testid*="composer" i], form') || parentFallback;
          const vh = Number(window.innerHeight || 720);
          let rect = card.getBoundingClientRect?.();
          if (rect && rect.height > vh * 0.6) {
            card = el;
            rect = el.getBoundingClientRect?.();
          }
          if (rect && rect.width >= 160 && rect.height >= 28 && rect.bottom > vh * 0.45) {
            return card;
          }
        }
      } catch {}
    }
    return null;
  }

  function isVisibleBlockingEl(el) {
    if (!el || !el.isConnected || el.closest('[data-agy-hive-own="1"]')) return false;
    try {
      const cs = window.getComputedStyle?.(el);
      if (cs) {
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none') return false;
        if (cs.opacity !== '' && cs.opacity !== undefined && Number(cs.opacity) <= 0.02) return false;
      }
    } catch {}
    return true;
  }

  const OWN_OVERLAY_SEL = '#agy-pro-statusline,#agy-hive-home-stage,#agy-hive-composer-dock,[data-agy-hive-own="1"],[data-agy-tools-ui]';

  function boxesOverlap(a, b, pad = 8) {
    if (!a || !b) return false;
    return b.left < a.right + pad && b.right > a.left - pad && b.top < a.bottom + pad && b.bottom > a.top - pad;
  }

  function isOverlapCardForStage(el, box, anchorEl) {
    if (!el || el.closest?.(OWN_OVERLAY_SEL)) return false;
    if (anchorEl && (el === anchorEl || el.contains?.(anchorEl) || anchorEl.contains?.(el))) return false;
    if (!isVisibleBlockingEl(el)) return false;
    const r = el.getBoundingClientRect?.();
    if (!r || r.width < 140 || r.height < 24 || !boxesOverlap(box, r, 8)) return false;
    if (el.matches?.('[role="alertdialog"],[role="dialog"],[data-testid*="approval" i],[data-testid*="permission" i],[data-testid*="question" i],[data-testid*="confirm" i]')) {
      return true;
    }
    const maxCardH = Math.min(360, (window.innerHeight || 800) * 0.45);
    if (r.height > maxCardH) return false;
    try {
      const cs = window.getComputedStyle?.(el);
      if (cs && (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && Number(el.scrollHeight || 0) > Number(el.clientHeight || 0) + 24) {
        return false;
      }
    } catch {}
    if (el.querySelector?.('[data-message-author-role],[role="article"],article')) return false;
    return Boolean(el.querySelector?.('button,[role="button"],[role="option"],[role="radio"],input,textarea'));
  }

  function hasBlockingNativeOverlay(box, anchorEl) {
    const modals = document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"], [data-testid*="settings" i], [data-testid*="modal" i], #agy-cmd-palette-backdrop, #agy-periodic-modal-backdrop');
    for (const d of modals) {
      if (!isVisibleBlockingEl(d) || d.closest?.(OWN_OVERLAY_SEL)) continue;
      const r = d.getBoundingClientRect();
      if (r.width >= 180 && r.height >= 120) {
        return true;
      }
      if (d.getAttribute?.('role') === 'alertdialog' && box && r.width >= 120 && r.height >= 24 && boxesOverlap(box, r, 10)) {
        return true;
      }
    }
    if (!box) return false;
    const menus = document.querySelectorAll('[role="menu"], [role="listbox"], [role="alertdialog"], [data-radix-popper-content-wrapper], [data-floating-ui-portal], [data-base-ui-portal], [data-testid*="approval" i], [data-testid*="permission" i], [data-testid*="question" i], [data-testid*="confirm" i], #agy-ms-popover, #agy-mr-popover, #agy-fork-popover, #agy-tools-composer-pop');
    for (const m of menus) {
      if (!isVisibleBlockingEl(m) || m.closest?.(OWN_OVERLAY_SEL)) continue;
      const r = m.getBoundingClientRect();
      if (r.width < 20 || r.height < 20) continue;
      if (boxesOverlap(box, r, 8)) {
        return true;
      }
    }
    if (anchorEl) {
      const sibs = [anchorEl.previousElementSibling, anchorEl.parentElement?.previousElementSibling];
      for (const sib of sibs) {
        if (isOverlapCardForStage(sib, box, anchorEl)) return true;
      }
    }
    try {
      if (typeof document.elementsFromPoint === 'function') {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const maxX = Math.max(0, vw - 1);
        const maxY = Math.max(0, vh - 1);
        const rawXs = (box.right - box.left) < 48
          ? [(box.left + box.right) / 2]
          : [box.left + 24, (box.left + box.right) / 2, box.right - 24];
        const y = Math.max(0, Math.min(maxY, Math.round((box.top + box.bottom) / 2)));
        for (const rawX of rawXs) {
          const x = Math.max(0, Math.min(maxX, Math.round(rawX)));
          const hits = document.elementsFromPoint(x, y) || [];
          for (const hit of hits) {
            if (!hit || hit.closest?.(OWN_OVERLAY_SEL)) continue;
            if (hit.closest?.('[data-message-author-role],[role="article"],article')) continue;
            const ctrl = hit.matches?.('button,[role="button"],[role="option"],[role="radio"],input,textarea,[role="alertdialog"],[role="dialog"]')
              ? hit
              : hit.closest?.('button,[role="button"],[role="option"],[role="radio"],input,textarea,[role="alertdialog"],[role="dialog"]');
            if (ctrl && !ctrl.closest?.(OWN_OVERLAY_SEL) && !(anchorEl && (anchorEl.contains?.(ctrl) || ctrl.contains?.(anchorEl)))) {
              return true;
            }
          }
        }
      }
    } catch {}
    return false;
  }

  function ensureSnapOverlay() {
    let overlay = document.getElementById(SNAP_OVERLAY_ID);
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = SNAP_OVERLAY_ID;
    overlay.setAttribute('data-agy-hive-own', '1');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML =
      '<div class="agy-snap-grid"></div>' +
      '<div class="agy-snap-guide-v"></div>' +
      '<div class="agy-snap-guide-h"></div>' +
      '<div class="agy-snap-hud"><span class="agy-snap-hud-state"></span><span class="agy-snap-hud-coords"></span></div>';
    document.body?.appendChild(overlay);
    return overlay;
  }

  function hideSnapOverlay() {
    const ov = document.getElementById(SNAP_OVERLAY_ID);
    if (!ov) return;
    ov.classList.remove('is-visible');
    ov.querySelector('.agy-snap-guide-v')?.classList.remove('is-active');
    ov.querySelector('.agy-snap-guide-h')?.classList.remove('is-active');
  }

  function updateSnapOverlay(snapped, drag) {
    const ov = ensureSnapOverlay();
    ov.classList.add('is-visible');
    const gv = ov.querySelector('.agy-snap-guide-v');
    const gh = ov.querySelector('.agy-snap-guide-h');
    if (gv) {
      if (snapped.snappedX) {
        gv.style.left = Math.round(snapped.snappedX.linePos) + 'px';
        gv.classList.add('is-active');
      } else {
        gv.classList.remove('is-active');
      }
    }
    if (gh) {
      if (snapped.snappedY) {
        gh.style.top = Math.round(snapped.snappedY.linePos) + 'px';
        gh.classList.add('is-active');
      } else {
        gh.classList.remove('is-active');
      }
    }
    const hud = ov.querySelector('.agy-snap-hud');
    const st = ov.querySelector('.agy-snap-hud-state');
    const co = ov.querySelector('.agy-snap-hud-coords');
    if (hud && st && co) {
      st.textContent = snapped.mode === 'free' ? '✨ 自由微调' : snapped.mode === 'guide' ? '🧲 参考线对齐' : '🧲 16px 网格';
      co.textContent = 'X:' + snapped.left + ' Y:' + snapped.top;
      hud.style.left = Math.max(8, Math.min((window.innerWidth || 1280) - 180, snapped.left)) + 'px';
      hud.style.top = Math.max(8, snapped.top - 34) + 'px';
    }
  }

  function closeDockContextMenu() {
    dockCtxMenuOpen = false;
    const menu = document.getElementById(DOCK_CTX_MENU_ID);
    if (menu) menu.classList.remove('is-open');
  }

  function openDockContextMenu(clientX, clientY) {
    ensureStyle();
    let menu = document.getElementById(DOCK_CTX_MENU_ID);
    if (!menu) {
      menu = document.createElement('div');
      menu.id = DOCK_CTX_MENU_ID;
      menu.setAttribute('data-agy-hive-own', '1');
      menu.addEventListener('click', (ev) => {
        const titleEl = ev.target?.closest?.('.agy-dock-menu-title');
        if (titleEl) {
          ev.stopPropagation();
          const now = Date.now();
          if (now - menuTitleClickAt > 2000) menuTitleClickCount = 0;
          menuTitleClickAt = now;
          menuTitleClickCount += 1;
          if (menuTitleClickCount >= 3) {
            menuTitleClickCount = 0;
            closeDockContextMenu();
            eggsRuntime.triggerById('minibar-cyber-rave');
          }
          return;
        }
        const btn = ev.target?.closest?.('button[data-dock-act]');
        if (!btn) return;
        ev.preventDefault();
        ev.stopPropagation();
        const act = btn.getAttribute('data-dock-act');
        closeDockContextMenu();
        if (act === 'toggle-lock') {
          cfg.dockLocked = !cfg.dockLocked;
          sendHostAction({ type: 'hive-dock-patch', patch: { hiveDockLocked: cfg.dockLocked } });
          syncAllStages();
        } else if (act === 'reset-pos') {
          cfg.dockPosition = null;
          cfg.dockLocked = false;
          sendHostAction({ type: 'hive-dock-patch', patch: { hiveDockPosition: null, hiveDockLocked: false } });
          syncAllStages();
        } else if (act === 'flip-side') {
          cfg.dockSide = cfg.dockSide === 'right' ? 'left' : 'right';
          cfg.dockPosition = null;
          sendHostAction({ type: 'hive-dock-patch', patch: { hiveDockSide: cfg.dockSide, hiveDockPosition: null } });
          syncAllStages();
        } else if (act === 'fortune') {
          eggsRuntime.triggerById('ctx-dingdong-box');
        } else if (act === 'open-hub') {
          sendHostAction({ type: 'open-hub', tab: 'pets' });
        }
      });
      document.body?.appendChild(menu);
    }
    menu.innerHTML =
      '<div class="agy-dock-menu-title">🐾 星穹伴侣台快捷菜单</div>' +
      '<button type="button" data-dock-act="toggle-lock">' + (cfg.dockLocked ? '🔓 解锁自由拖动' : '🔒 锁定当前位置') + '</button>' +
      '<button type="button" data-dock-act="flip-side">⇄ 切换左右停靠</button>' +
      '<button type="button" data-dock-act="reset-pos">↺ 归位默认位置</button>' +
      '<button type="button" data-dock-act="fortune">🫛 叮咚鸡运势签（彩蛋）</button>' +
      '<button type="button" data-dock-act="open-hub">⚙ 打开控制中心设置…</button>';
    menu.classList.add('is-open');
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    menu.style.left = Math.max(8, Math.min(vw - 210, Math.round(clientX))) + 'px';
    menu.style.top = Math.max(8, Math.min(vh - 180, Math.round(clientY))) + 'px';
    dockCtxMenuOpen = true;
  }

  function setDockDragShield(on) {
    const prev = document.getElementById('agy-hive-drag-shield');
    if (!on) {
      prev?.remove();
      return;
    }
    if (!prev) {
      const sh = document.createElement('div');
      sh.id = 'agy-hive-drag-shield';
      sh.setAttribute('data-agy-hive-own', '1');
      Object.assign(sh.style, {
        position: 'fixed',
        inset: '0',
        zIndex: '2147483630',
        background: 'transparent',
        cursor: 'grabbing',
        pointerEvents: 'auto',
      });
      document.body?.appendChild(sh);
    }
  }

  function resolveSafeDockViewport() {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    let safeRight = vw;
    try {
      const holes = document.querySelectorAll('[data-agy-browser-hole-el="1"], [data-testid*="browser-pane-viewport"], webview, iframe');
      for (const h of holes) {
        const r = h.getBoundingClientRect?.();
        if (r && r.width >= 180 && r.height >= 180 && r.right >= vw - 80 && r.left > 160 && r.left < safeRight) {
          safeRight = Math.max(260, Math.round(r.left - 8));
        }
      }
    } catch {}
    return { width: safeRight, height: vh };
  }

  function updateActiveDragPosition() {
    if (!dragState || !dragState.dragging) return;
    const dock = document.getElementById(DOCK_ID);
    if (!dock || !dock.isConnected) return;
    const safeVp = resolveSafeDockViewport();
    const rawLeft = dragState.startDockLeft + (dragState.lastClientX - dragState.startClientX);
    const rawTop = dragState.startDockTop + (dragState.lastClientY - dragState.startClientY);
    const snapped = dockGeo.computeSnappedDockPosition({
      rawLeft,
      rawTop,
      dockSize: { width: dragState.dockW, height: dragState.dockH },
      viewport: safeVp,
      composerRect: dragState.composerRect,
      altKey: Boolean(dragState.altKey),
    });
    const nextIsRight = dockGeo.shouldDockFlipRight({
      left: snapped.left,
      dockWidth: dragState.dockW,
      viewportWidth: safeVp.width,
      composerRect: dragState.composerRect,
      currentIsRight: dragState.currentIsRight,
    });
    dragState.currentLeft = snapped.left;
    dragState.currentTop = snapped.top;
    dragState.lastSnapped = snapped;
    dragState.currentIsRight = nextIsRight;
    dock.style.left = snapped.left + 'px';
    dock.style.top = snapped.top + 'px';
    dock.classList.toggle('is-right', nextIsRight);
    updateSnapOverlay(snapped, dragState);
  }

  function finishOrCancelDrag(commit) {
    if (dragMoveRaf) {
      cancelAnimationFrame(dragMoveRaf);
      dragMoveRaf = 0;
    }
    setDockDragShield(false);
    const st = dragState;
    dragState = null;
    hideSnapOverlay();
    const dock = document.getElementById(DOCK_ID);
    if (dock) dock.classList.remove('is-dragging');
    if (!st || !st.dragging) return;
    suppressNextClickUntil = Date.now() + 250;
    if (commit) {
      const encoded = dockGeo.encodeDockPosition({
        left: st.currentLeft,
        top: st.currentTop,
        dockSize: { width: st.dockW, height: st.dockH },
        viewport: { width: window.innerWidth || 1280, height: window.innerHeight || 800 },
        composerRect: st.composerRect,
        snappedX: st.lastSnapped?.snappedX || null,
        snappedY: st.lastSnapped?.snappedY || null,
      });
      cfg.dockPosition = encoded;
      cfg.dockSide = st.currentIsRight ? 'right' : 'left';
      sendHostAction({ type: 'hive-dock-patch', patch: { hiveDockPosition: encoded, hiveDockSide: cfg.dockSide } });
      syncComposerDock();
    } else if (dock) {
      dock.style.left = st.startDockLeft + 'px';
      dock.style.top = st.startDockTop + 'px';
      dock.classList.toggle('is-right', st.startIsRight);
    }
  }

  function ensureDock() {
    ensureStyle();
    let dock = document.getElementById(DOCK_ID);
    if (dock) return dock;

    dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.setAttribute('data-agy-hive-own', '1');
    dock.innerHTML =
      '<div class="agy-hive-dock-cat" title="点击摸头 · 拖拽可磁吸定位 · 右键打开菜单">' +
        '<img class="agy-hive-dock-sprite" alt="companion" />' +
      '</div>' +
      '<div class="agy-hive-dock-badge">' +
        '<div class="agy-hive-dock-badge-body">' +
          '<div class="agy-hive-dock-top"><span class="agy-hive-phase">待机中</span><span class="agy-hive-action">待命休息</span></div>' +
          '<div class="agy-hive-sub"><span class="agy-hive-model">gemini-4-neon</span> <span class="agy-hive-tool"></span></div>' +
        '</div>' +
        '<button type="button" class="agy-hive-dock-btn agy-hive-collapse-btn" title="折叠/展开">‹</button>' +
      '</div>';

    const catEl = dock.querySelector('.agy-hive-dock-cat');
    const collapseBtn = dock.querySelector('.agy-hive-collapse-btn');

    catEl.addEventListener('click', (e) => {
      if (Date.now() < suppressNextClickUntil) return;
      e.stopPropagation();
      const role = resolveActiveRole();
      spawnHeart(e.clientX - 8, e.clientY - 12);
      voiceRuntime.playHeadpat(role, { isSpinosaurusActive: dock.classList.contains('agy-egg-spino-active') });
      sendHostAction({ type: 'hive-headpat', role });
    });

    catEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      eggsRuntime.triggerById('dock-spinosaurus', dock);
    });

    collapseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      collapsed = !collapsed;
      dock.classList.toggle('is-collapsed', collapsed);
      collapseBtn.textContent = collapsed ? '›' : '‹';
      syncComposerDock();
    });

    dock.addEventListener('pointerdown', (e) => {
      if (stopped || e.button !== 0 || cfg.dockLocked) return;
      if (e.target?.closest?.('button, a')) return;
      closeDockContextMenu();
      try { dock.setPointerCapture?.(e.pointerId); } catch {}
      setDockDragShield(true);
      const dr = dock.getBoundingClientRect();
      const anchor = findComposerAnchor();
      const cr = anchor ? anchor.getBoundingClientRect() : null;
      dragState = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        lastClientX: e.clientX,
        lastClientY: e.clientY,
        startDockLeft: Math.round(dr.left),
        startDockTop: Math.round(dr.top),
        startIsRight: dock.classList.contains('is-right'),
        currentLeft: Math.round(dr.left),
        currentTop: Math.round(dr.top),
        currentIsRight: dock.classList.contains('is-right'),
        dockW: Math.max(80, Math.ceil(dr.width || 180)),
        dockH: Math.max(60, Math.ceil(dr.height || 76)),
        composerRect: cr && cr.width >= 120 && cr.height >= 36
          ? { left: cr.left, top: cr.top, right: cr.right, bottom: cr.bottom, width: cr.width, height: cr.height }
          : null,
        dragging: false,
        lastSnapped: null,
        altKey: Boolean(e.altKey),
      };
    });

    dock.addEventListener('contextmenu', (e) => {
      if (stopped) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.altKey) {
        eggsRuntime.triggerById('ctx-dingdong-box', dock);
        return;
      }
      openDockContextMenu(e.clientX, e.clientY);
    });

    document.body?.appendChild(dock);
    return dock;
  }

  function syncComposerDock() {
    const renderer = resolveSlotRenderer('composer-dock', 'classic-dock');
    const oldDock = document.getElementById(DOCK_ID);
    if (stopped || !cfg.enabled || cfg.focusMode || renderer === 'native') {
      if (oldDock) oldDock.remove();
      return;
    }
    const anchor = findComposerAnchor();
    if (!anchor) {
      if (oldDock) oldDock.classList.add('is-hidden');
      return;
    }
    const dock = ensureDock();
    dock.setAttribute('data-agy-dock-mode', renderer);
    dock.classList.toggle('is-dark', isHostDarkTheme());

    const role = resolveActiveRole();
    const act = resolveActiveAction();
    const img = dock.querySelector('img.agy-hive-dock-sprite');
    bindSpriteImage(img, spriteUrlFor(role, act), role);

    const phaseEl = dock.querySelector('.agy-hive-phase');
    const actEl = dock.querySelector('.agy-hive-action');
    const modelEl = dock.querySelector('.agy-hive-model');
    const toolEl = dock.querySelector('.agy-hive-tool');
    if (phaseEl) phaseEl.textContent = activity.phaseLabel || '待机中';
    if (actEl) actEl.textContent = activity.actionLabel || ACTION_LABELS[act] || '思考中';
    if (modelEl) modelEl.textContent = activity.model || 'gemini-4-neon';
    if (toolEl) toolEl.textContent = activity.lastTool ? '· ' + activity.lastTool : '';

    if (dragState && dragState.dragging) return;

    const r = anchor.getBoundingClientRect();
    const dr = dock.getBoundingClientRect();
    const dw = Math.max(76, Math.ceil(dr.width || dock.offsetWidth || (renderer === 'mini-cat' ? 76 : 210)));
    const dh = Math.max(60, Math.ceil(dr.height || dock.offsetHeight || 74));
    const safeVp = resolveSafeDockViewport();
    const vw = safeVp.width;
    const vh = safeVp.height;
    const compRect = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };

    const decoded = dockGeo.decodeDockPosition({
      position: cfg.dockPosition,
      side: cfg.dockSide,
      dockSize: { width: dw, height: dh },
      viewport: { width: vw, height: vh },
      composerRect: compRect,
      padding: 8,
    });
    if (!decoded) {
      dock.classList.add('is-hidden');
      return;
    }

    const box = { left: decoded.left, top: decoded.top, right: decoded.left + dw, bottom: decoded.top + dh };
    if (hasBlockingNativeOverlay(box, anchor)) {
      dock.classList.add('is-hidden');
      return;
    }

    const isRight = decoded.isDefault
      ? cfg.dockSide === 'right'
      : dockGeo.shouldDockFlipRight({
          left: decoded.left,
          dockWidth: dw,
          viewportWidth: vw,
          composerRect: compRect,
          currentIsRight: dock.classList.contains('is-right'),
        });
    dock.classList.toggle('is-right', isRight);
    dock.style.left = decoded.left + 'px';
    dock.style.top = decoded.top + 'px';
    dock.classList.remove('is-hidden');
  }

  function syncInlineCat() {
    const renderer = resolveSlotRenderer('inline-cat', 'sprite-badge');
    const existing = document.getElementById(INLINE_ID);
    if (stopped || !cfg.enabled || cfg.focusMode || renderer === 'native') {
      if (existing) existing.remove();
      return;
    }
    const target = document.querySelector('[data-testid="status-loading-spinner"], [data-testid="tool-group-collapsible"], [data-testid="thinking-collapsible-trigger"], [data-testid="inline-status-anchor"]');
    if (!target) {
      if (existing) existing.remove();
      return;
    }
    ensureStyle();
    let wrap = existing;
    if (!wrap) {
      wrap = document.createElement('span');
      wrap.id = INLINE_ID;
      wrap.setAttribute('data-agy-hive-own', '1');
      wrap.innerHTML = '<img class="agy-inline-sprite" alt="inline-cat" /><span class="agy-inline-label"></span>';
      wrap.addEventListener('click', (e) => {
        e.stopPropagation();
        clearTimeout(inlineClickTimer);
        inlineClickCount += 1;
        if (inlineClickCount >= 3) {
          inlineClickCount = 0;
          eggsRuntime.triggerById('meme-chubby-pop', wrap);
        } else {
          inlineClickTimer = setTimeout(() => { inlineClickCount = 0; }, 1200);
        }
      });
    }
    wrap.setAttribute('data-agy-inline-mode', renderer);
    if (wrap.parentElement !== target) {
      target.prepend(wrap);
    }
    const role = resolveActiveRole();
    const act = resolveActiveAction();
    bindSpriteImage(wrap.querySelector('img.agy-inline-sprite'), spriteUrlFor(role, act), role);
    const labelEl = wrap.querySelector('.agy-inline-label');
    if (labelEl) labelEl.textContent = ACTION_LABELS[act] || '思考中';
  }

  function syncCornerWatermark() {
    const renderer = resolveSlotRenderer('corner-watermark', 'crest-sprite');
    const existing = document.getElementById(WATERMARK_ID);
    if (stopped || !cfg.enabled || cfg.focusMode || renderer === 'native') {
      if (existing) existing.remove();
      return;
    }
    const host = document.querySelector('[data-testid="conversation-view"]:not([data-has-browser-hole="true"])')
      || document.querySelector('.agy-home:not([data-has-browser-hole="true"])')
      || document.body;
    if (!host) return;
    ensureStyle();
    let wm = existing;
    if (!wm) {
      wm = document.createElement('div');
      wm.id = WATERMARK_ID;
      wm.setAttribute('data-agy-hive-own', '1');
      wm.innerHTML = '<div class="agy-wm-crest"></div><img class="agy-wm-sprite" alt="watermark" /><div class="agy-wm-tag"></div>';
      wm.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        eggsRuntime.triggerById('watermark-maodie', wm);
      });
    }
    if (wm.parentElement !== host) host.appendChild(wm);
    wm.setAttribute('data-agy-wm-mode', renderer);
    const role = resolveActiveRole();
    const rawAct = resolveActiveAction();
    const HEROIC_ACTS = new Set(['idle', 'asking', 'editing', 'reading', 'running', 'thinking']);
    const act = renderer === 'heroic-live' ? (HEROIC_ACTS.has(rawAct) ? rawAct : 'idle') : (rawAct === 'idle' ? 'thinking' : rawAct);
    const pal = ROLE_PALETTES[role] || ROLE_PALETTES.neon;
    wm.style.setProperty('--agy-role-primary', pal.primary);
    const crestEl = wm.querySelector('.agy-wm-crest');
    if (crestEl && crestEl.getAttribute('data-role') !== role) {
      crestEl.setAttribute('data-role', role);
      crestEl.innerHTML = ROLE_CREST_SVGS[role] || ROLE_CREST_SVGS.neon;
    }
    const imgEl = wm.querySelector('img.agy-wm-sprite');
    if (imgEl && renderer !== 'crest-only') {
      bindSpriteImage(imgEl, spriteUrlFor(role, act, { pack: renderer === 'heroic-live' ? 'heroic' : '' }), role);
    }
    const tagEl = wm.querySelector('.agy-wm-tag');
    if (tagEl && tagEl.textContent !== pal.crestTitle) {
      tagEl.textContent = pal.crestTitle;
    }
    try {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      let holeOverlap = false;
      const holes = document.querySelectorAll('[data-has-browser-hole="true"]');
      for (const holeEl of holes) {
        const r = holeEl.getBoundingClientRect?.();
        if (r && r.width > 40 && r.height > 40 && r.right >= vw - 220 && r.bottom >= vh - 160) {
          holeOverlap = true;
          wm.style.bottom = Math.max(16, Math.round(vh - r.top + 14)) + 'px';
          wm.style.right = '18px';
          break;
        }
      }
      if (!holeOverlap) {
        wm.style.bottom = '';
        wm.style.right = '';
      }
    } catch {}
  }

  function positionHomeStage() {
    const stage = document.getElementById(HOME_STAGE_ID);
    if (!stage || stopped) return;
    stage.classList.toggle('is-light', !isHostDarkTheme());
    const anchor = findComposerAnchor();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    if (!anchor || typeof anchor.getBoundingClientRect !== 'function') {
      const fallbackW = Math.min(540, vw - 24);
      const fallbackLeft = Math.max(12, Math.round((vw - fallbackW) / 2));
      stage.style.width = fallbackW + 'px';
      stage.style.left = fallbackLeft + 'px';
      stage.style.top = 'auto';
      stage.style.bottom = '112px';
      stage.classList.toggle('is-hidden', hasBlockingNativeOverlay({
        left: fallbackLeft,
        top: Math.max(8, vh - 160),
        right: fallbackLeft + fallbackW,
        bottom: Math.max(48, vh - 112),
      }));
      return;
    }
    if (observedComposerAnchor !== anchor && typeof ResizeObserver === 'function') {
      try { composerObs?.disconnect?.(); } catch {}
      composerObs = new ResizeObserver(() => scheduleStageReposition());
      try { composerObs.observe(anchor); } catch {}
      observedComposerAnchor = anchor;
    }
    const r = anchor.getBoundingClientRect();
    const barW = Math.max(260, Math.min(vw - 24, Math.round(r.width || 560)));
    const clampedLeft = Math.max(12, Math.min(vw - barW - 12, Math.round(r.left || 12)));
    const stageH = Math.max(38, Math.ceil(stage.getBoundingClientRect?.().height || stage.offsetHeight || 44));
    let anchorTop = Number(r.top || (vh - 140));
    const statusBar = document.getElementById('agy-pro-statusline');
    if (statusBar && statusBar.isConnected && !statusBar.classList.contains('is-hidden') && typeof statusBar.getBoundingClientRect === 'function') {
      const sr = statusBar.getBoundingClientRect();
      if (sr.width > 0 && sr.height > 0 && sr.top < anchorTop + 4) {
        anchorTop = Math.min(anchorTop, sr.top);
      }
    }
    const topPx = Math.max(8, Math.round(anchorTop - stageH - 6));
    const stageHidden = hasBlockingNativeOverlay({
      left: clampedLeft,
      top: topPx,
      right: clampedLeft + barW,
      bottom: topPx + stageH,
    }, anchor);

    const subEl = stage.querySelector('.agy-home-stage-sub');
    if (subEl) subEl.style.display = barW < 470 ? 'none' : '';
    const labels = stage.querySelectorAll('.agy-home-actor span');
    for (const sp of labels) sp.style.display = barW < 340 ? 'none' : '';

    stage.style.width = barW + 'px';
    stage.style.left = clampedLeft + 'px';
    stage.style.bottom = 'auto';
    stage.style.top = topPx + 'px';
    stage.classList.toggle('is-hidden', stageHidden);
  }

  function scheduleStageReposition() {
    if (stopped || stagePosRaf) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
    stagePosRaf = raf(() => {
      stagePosRaf = 0;
      if (!stopped) {
        positionHomeStage();
        syncComposerDock();
      }
    });
  }

  function syncHomeStage() {
    const renderer = resolveSlotRenderer('home-stage', 'five-cats');
    const existing = document.getElementById(HOME_STAGE_ID);
    const homeHost = document.querySelector('.agy-home, [data-testid="home-greeting"]');
    const inputBox = findComposerAnchor();
    if (stopped || !cfg.enabled || cfg.focusMode || renderer === 'native' || (!homeHost && !inputBox)) {
      if (existing) existing.remove();
      return;
    }
    ensureStyle();
    let stage = existing;
    if (!stage) {
      stage = document.createElement('div');
      stage.id = HOME_STAGE_ID;
      stage.setAttribute('data-agy-hive-own', '1');
      stage.innerHTML =
        '<div class="agy-home-stage-sub">✦ 5 位星穹伙伴</div>' +
        '<div class="agy-home-cast">' +
          HOME_ROLES.map((r) =>
            '<button type="button" class="agy-home-actor" data-home-role="' + r.id + '" title="' + r.tip + '">' +
              '<img alt="' + r.name + '" /><span>' + r.name + '</span>' +
            '</button>'
          ).join('') +
        '</div>';
      stage.addEventListener('dblclick', (e) => {
        if (e.target?.closest?.('.agy-home-stage-sub')) {
          e.stopPropagation();
          eggsRuntime.triggerById('stage-mambo-choir', stage);
        }
      });
      stage.addEventListener('click', (e) => {
        const btn = e.target?.closest?.('[data-home-role]');
        if (!btn) return;
        e.stopPropagation();
        const roleId = btn.getAttribute('data-home-role') || 'neon';
        spawnHeart(e.clientX - 8, e.clientY - 12);
        voiceRuntime.playHeadpat(roleId);
        eggsRuntime.recordHomeStageHit(roleId);
      });
    }
    stage.setAttribute('data-agy-hs-mode', renderer);
    if (document.body && stage.parentElement !== document.body) {
      document.body.appendChild(stage);
    }
    stage.querySelectorAll('.agy-home-actor').forEach((btn, idx) => {
      const r = HOME_ROLES[idx];
      if (!r) return;
      const im = btn.querySelector('img');
      bindSpriteImage(im, spriteUrlFor(r.id, 'thinking'), r.id);
    });
    positionHomeStage();
  }

  let askOptListeners = [];
  function detachAskOptListeners() {
    while (askOptListeners.length) {
      const item = askOptListeners.pop();
      try { item.el.removeEventListener(item.type, item.fn); } catch {}
    }
  }

  function clearAskStage() {
    detachAskOptListeners();
    if (askRouletteTimer) {
      clearInterval(askRouletteTimer);
      askRouletteTimer = 0;
    }
    if (askStageRef && askStageRef.isConnected) {
      askStageRef.removeAttribute('data-agy-ask-stage');
      askStageRef.removeAttribute('data-agy-as-mode');
      askStageRef.querySelectorAll('.agy-ask-mascot-col').forEach((n) => n.remove());
    }
    askStageRef = null;
    askOptListRef = null;
    askLabelsSig = '';
    askHoveredIdx = -1;
  }

  function bindAskOptionHover(opts, panel) {
    detachAskOptListeners();
    opts.forEach((optEl, idx) => {
      if (!optEl || typeof optEl.addEventListener !== 'function') return;
      const enterFn = () => {
        askHoveredIdx = idx;
        panel.querySelectorAll('.agy-ask-opt-letter').forEach((el, i) => {
          el.classList.toggle('is-lit', i === idx);
        });
      };
      const leaveFn = () => {
        if (askHoveredIdx === idx) askHoveredIdx = -1;
      };
      optEl.addEventListener('mouseenter', enterFn);
      optEl.addEventListener('focusin', enterFn);
      optEl.addEventListener('mouseleave', leaveFn);
      optEl.addEventListener('focusout', leaveFn);
      askOptListeners.push(
        { el: optEl, type: 'mouseenter', fn: enterFn },
        { el: optEl, type: 'focusin', fn: enterFn },
        { el: optEl, type: 'mouseleave', fn: leaveFn },
        { el: optEl, type: 'focusout', fn: leaveFn }
      );
    });
  }

  function syncAskStage() {
    const renderer = resolveSlotRenderer('ask-stage', 'ponder-stage');
    if (stopped || !cfg.enabled || cfg.focusMode || renderer === 'native') {
      clearAskStage();
      return;
    }
    const seed = document.querySelector('[data-testid="ask-question-option"], [data-testid="question-panel"], [role="radiogroup"]');
    if (!seed) {
      clearAskStage();
      return;
    }
    const panel = seed.closest('[data-testid="question-panel"], form, section, [class*="card"]') || seed.parentElement || seed;
    const opts = Array.from(panel.querySelectorAll('[data-testid="ask-question-option"], [role="radio"], button'))
      .filter((el) => !el.closest('[data-agy-hive-own="1"]'))
      .slice(0, 6);
    const labels = opts.length >= 2 ? opts.map((el, i) => 'ABCDEF'[i] || String(i + 1)) : ['A', 'B'];
    const labelsSig = labels.join('|');
    askOptCount = labels.length;
    ensureStyle();

    let mascotCol = panel.querySelector('.agy-ask-mascot-col');
    if (askStageRef !== panel || askLabelsSig !== labelsSig || !mascotCol) {
      if (askStageRef && askStageRef !== panel) clearAskStage();
      askStageRef = panel;
      askOptListRef = panel;
      askLabelsSig = labelsSig;
      panel.setAttribute('data-agy-ask-stage', '1');
      panel.setAttribute('data-agy-as-mode', renderer);

      if (!mascotCol) {
        mascotCol = document.createElement('div');
        mascotCol.className = 'agy-ask-mascot-col';
        mascotCol.setAttribute('data-agy-hive-own', '1');
        mascotCol.innerHTML = '<div class="agy-ask-thought-bubble"></div><img class="agy-ask-ponder-img" alt="pondering" />';
        mascotCol.addEventListener('click', (e) => {
          e.stopPropagation();
          eggsRuntime.triggerById('ask-claw-lottery', panel);
        });
        panel.prepend(mascotCol);
      }
      const bubble = mascotCol.querySelector('.agy-ask-thought-bubble');
      if (bubble) {
        bubble.textContent = '';
        labels.forEach((lbl, idx) => {
          const sp = document.createElement('span');
          sp.className = 'agy-ask-opt-letter' + (idx === 0 ? ' is-lit' : '');
          sp.textContent = lbl + '?';
          bubble.appendChild(sp);
        });
      }
      bindAskOptionHover(opts, panel);
      if (!askRouletteTimer) {
        askRouletteTimer = setInterval(() => {
          if (stopped || document.hidden || !askStageRef || !askStageRef.isConnected) return;
          askLitIdx = (askLitIdx + 1) % Math.max(1, askOptCount);
          const idx = askHoveredIdx >= 0 && askHoveredIdx < askOptCount ? askHoveredIdx : askLitIdx;
          askStageRef.querySelectorAll('.agy-ask-opt-letter').forEach((el, i) => {
            el.classList.toggle('is-lit', i === idx);
          });
        }, 950);
      }
    }
    panel.setAttribute('data-agy-as-mode', renderer);
    const role = resolveActiveRole();
    bindSpriteImage(mascotCol.querySelector('img.agy-ask-ponder-img'), spriteUrlFor(role, 'ponder'), role);
  }

  function syncAllStages() {
    if (stopped) return;
    mutatingOwnDom = true;
    try {
      syncHomeStage();
      syncComposerDock();
      syncInlineCat();
      syncCornerWatermark();
      syncAskStage();
    } finally {
      try { domObserver?.takeRecords?.(); } catch {}
      mutatingOwnDom = false;
    }
  }

  function scheduleSync() {
    if (stopped || syncTimer) return;
    syncTimer = setTimeout(() => {
      syncTimer = 0;
      syncAllStages();
    }, 260);
  }

  function applyNextActivity(parsed) {
    const prev = activity;
    activity = normalizeActivity(parsed);
    voiceRuntime.checkActivityTransition(prev, activity, resolveActiveRole());
    syncAllStages();
  }

  function connectSse() {
    if (sseSource || typeof EventSource !== 'function' || !mediaOrigin || !mediaToken) return;
    try {
      const es = new EventSource(mediaOrigin + '/api/host-events?role=host&token=' + encodeURIComponent(mediaToken));
      es.addEventListener('activity', (ev) => {
        if (stopped) return;
        try {
          const parsed = JSON.parse(ev.data || '{}');
          applyNextActivity(parsed);
        } catch {}
      });
      es.onerror = () => {};
      sseSource = es;
    } catch {}
  }

  function startTimeCheckLoop() {
    if (timeCheckTimer) return;
    timeCheckTimer = setInterval(() => {
      if (stopped || document.hidden) return;
      voiceRuntime.checkTimeAndFestival(new Date(), resolveActiveRole());
    }, 900_000);
  }

  function bindGlobalListeners() {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const opts = ctrl ? { signal: ctrl.signal, capture: true } : true;

    window.addEventListener('pointerdown', (e) => {
      trackTimeout(() => {
        positionHomeStage();
        syncComposerDock();
      }, 40);
      if (!dockCtxMenuOpen) return;
      const menu = document.getElementById(DOCK_CTX_MENU_ID);
      if (!menu || !e.target?.closest?.('#' + DOCK_CTX_MENU_ID)) {
        closeDockContextMenu();
      }
    }, opts);

    window.addEventListener('pointermove', (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      dragState.lastClientX = e.clientX;
      dragState.lastClientY = e.clientY;
      dragState.altKey = Boolean(e.altKey);
      if (!dragState.dragging) {
        if (!dockGeo.hasExceededDragThreshold(dragState.startClientX, dragState.startClientY, e.clientX, e.clientY, 6)) {
          return;
        }
        dragState.dragging = true;
        document.getElementById(DOCK_ID)?.classList.add('is-dragging');
      }
      e.preventDefault();
      if (!dragMoveRaf) {
        dragMoveRaf = requestAnimationFrame(() => {
          dragMoveRaf = 0;
          updateActiveDragPosition();
        });
      }
    }, opts);

    window.addEventListener('pointerup', (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      if (dragState.dragging) updateActiveDragPosition();
      finishOrCancelDrag(true);
    }, opts);

    window.addEventListener('pointercancel', (e) => {
      if (dragState && e.pointerId === dragState.pointerId) finishOrCancelDrag(false);
    }, opts);

    window.addEventListener('blur', () => {
      if (dragState) finishOrCancelDrag(Boolean(dragState.dragging));
    }, opts);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (dockCtxMenuOpen) closeDockContextMenu();
        if (dragState) finishOrCancelDrag(false);
        trackTimeout(() => {
          positionHomeStage();
          syncComposerDock();
        }, 40);
      } else if (e.key === 'Alt' && dragState) {
        dragState.altKey = true;
        if (dragState.dragging) updateActiveDragPosition();
      }
    }, opts);

    window.addEventListener('keyup', (e) => {
      if (e.key === 'Alt' && dragState) {
        dragState.altKey = false;
        if (dragState.dragging) updateActiveDragPosition();
      }
    }, opts);

    document.addEventListener('input', (e) => {
      if (stopped) return;
      const comp = e.target?.closest?.('#antigravity\\.agentSidePanelInputBox, [data-testid="agent-input-box"], .surface-composer');
      if (!comp) return;
      const textVal = String(e.target?.value !== undefined ? e.target.value : (e.target?.textContent || '')).trim();
      if (!textVal || textVal.length > 400) return;
      clearTimeout(kwDebounceTimer);
      kwDebounceTimer = setTimeout(() => {
        if (!stopped) voiceRuntime.playKeywordCheck(textVal, resolveActiveRole());
      }, 420);
    }, opts);

    document.addEventListener('focusin', (e) => {
      if (stopped) return;
      if (e.target?.closest?.('#antigravity\\.agentSidePanelInputBox, [data-testid="agent-input-box"], .surface-composer')) {
        eggsRuntime.onComposerFocusCombo(resolveActiveRole());
      }
    }, opts);

    document.addEventListener('dblclick', (e) => {
      if (stopped || !e.target?.closest) return;
      if (e.target.closest('#agy-tools-timeline-rail, [data-testid="conversation-navigator"]')) {
        eggsRuntime.triggerById('outline-liquid-cat', e.target.closest('#agy-tools-timeline-rail, [data-testid="conversation-navigator"]'));
      } else if (e.target.closest('pre, .agy-code-sticky-bar')) {
        eggsRuntime.triggerById('code-knead-stamp', e.target.closest('pre'));
      }
    }, opts);

    document.addEventListener('visibilitychange', () => {
      if (stopped) return;
      document.documentElement.setAttribute('data-agy-hidden', document.hidden ? '1' : '0');
      if (!document.hidden) syncAllStages();
    }, ctrl ? { signal: ctrl.signal } : false);

    window.addEventListener('resize', () => scheduleSync(), ctrl ? { signal: ctrl.signal } : false);
    window.addEventListener('agy-composer-moved', () => {
      if (!stopped) {
        positionHomeStage();
        syncComposerDock();
        scheduleStageReposition();
      }
    }, ctrl ? { signal: ctrl.signal } : false);

    if (ctrl) docControllers.push(ctrl);

    if (typeof window.__agySharedObserverV1?.subscribe === 'function') {
      try {
        unsubSharedDomObserver = window.__agySharedObserverV1.subscribe('hive-companion:' + owner, () => {
          if (mutatingOwnDom || stopped) return;
          scheduleStageReposition();
          scheduleSync();
        });
      } catch {}
    } else if (typeof MutationObserver === 'function' && document.body) {
      const IGNORE_SEL = '[data-agy-hive-own="1"],[data-agy-tools-ui="1"],#agy-dream-wallpaper-v2,[data-agy-mr-own="1"],[data-agy-td-own="1"],[data-agy-ps-own="1"]';
      domObserver = new MutationObserver((muts) => {
        if (mutatingOwnDom || stopped) return;
        const ownOnly = muts.every((m) => m.target?.closest?.(IGNORE_SEL));
        if (!ownOnly) {
          scheduleStageReposition();
          scheduleSync();
        }
      });
      domObserver.observe(document.body, { childList: true, subtree: true });
    }
  }

  function update(nextPayload) {
    const p = nextPayload && typeof nextPayload === 'object' ? nextPayload : {};
    if (typeof p.mediaOrigin === 'string') mediaOrigin = p.mediaOrigin;
    if (typeof p.mediaToken === 'string') mediaToken = p.mediaToken;
    if (p.config) cfg = normalizeConfig(p.config);
    if (p.activity) applyNextActivity(p.activity);
    voiceRuntime.updateConfig(cfg);
    eggsRuntime.updateConfig(cfg);
    syncAllStages();
    return status();
  }

  function setActivity(nextAct) {
    applyNextActivity(nextAct);
    return status();
  }

  function triggerEgg(eggId) {
    return eggsRuntime.triggerById(eggId);
  }

  function status() {
    const dock = document.getElementById(DOCK_ID);
    const wm = document.getElementById(WATERMARK_ID);
    const inline = document.getElementById(INLINE_ID);
    const home = document.getElementById(HOME_STAGE_ID);
    const ask = document.querySelector('[data-agy-ask-stage="1"]');
    const activeStages = [];
    let domDockActive = false;
    let domDockRect = null;
    if (dock && dock.isConnected && !dock.classList.contains('is-hidden')) {
      activeStages.push('composer-dock');
      domDockActive = true;
      const r = dock.getBoundingClientRect();
      domDockRect = {
        left: Math.round(r.left),
        top: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
        innerWidth: window.innerWidth || 1280,
        innerHeight: window.innerHeight || 800,
      };
    }
    if (inline && inline.isConnected) activeStages.push('inline-cat');
    if (wm && wm.isConnected) activeStages.push('corner-watermark');
    if (home && home.isConnected) activeStages.push('home-stage');
    if (ask && ask.isConnected) activeStages.push('ask-stage');
    return {
      installed: !stopped,
      owner,
      activeStages,
      domDockActive,
      domDockRect,
      activeRole: resolveActiveRole(),
      activeAction: resolveActiveAction(),
      unlockedEggs: eggsRuntime.getState().unlocked,
      voiceCatalogCount: voiceRuntime.getCatalogCount(),
    };
  }

  function destroy() {
    stopped = true;
    clearTimeout(syncTimer); syncTimer = 0;
    clearTimeout(bubbleTimer); bubbleTimer = 0;
    clearTimeout(inlineClickTimer); inlineClickTimer = 0;
    clearTimeout(kwDebounceTimer); kwDebounceTimer = 0;
    for (const tid of transientTimers) clearTimeout(tid);
    transientTimers.clear();
    if (timeCheckTimer) { clearInterval(timeCheckTimer); timeCheckTimer = 0; }
    if (dragMoveRaf) { cancelAnimationFrame(dragMoveRaf); dragMoveRaf = 0; }
    dragState = null;
    clearAskStage();
    for (const c of docControllers) {
      try { c.abort(); } catch {}
    }
    docControllers.length = 0;
    try { unsubSharedDomObserver?.(); } catch {}
    unsubSharedDomObserver = null;
    try { domObserver?.disconnect(); } catch {}
    domObserver = null;
    try { composerObs?.disconnect(); } catch {}
    composerObs = null;
    observedComposerAnchor = null;
    if (stagePosRaf && typeof cancelAnimationFrame === 'function') {
      try { cancelAnimationFrame(stagePosRaf); } catch {}
    }
    stagePosRaf = 0;
    try { sseSource?.close(); } catch {}
    sseSource = null;
    voiceRuntime.destroy();
    eggsRuntime.unmount();
    audioHelpers.releaseOwner('agy-hive-companion');
    for (const p of pendingCdpAssets.values()) {
      clearTimeout(p.timer);
    }
    pendingCdpAssets.clear();
    cdpBlobCache.clear();
    for (const u of blobUrlsToRevoke) {
      try { URL.revokeObjectURL(u); } catch {}
    }
    blobUrlsToRevoke.clear();
    [STYLE_ID, DOCK_ID, SNAP_OVERLAY_ID, DOCK_CTX_MENU_ID, WATERMARK_ID, HOME_STAGE_ID, INLINE_ID, BUBBLE_ID].forEach((id) => {
      document.getElementById(id)?.remove();
    });
    document.querySelectorAll('[data-agy-hive-own="1"]').forEach((el) => el.remove());
    document.documentElement.removeAttribute('data-agy-hidden');
    if (window.__AGY_HIVE_EGG_API__?.owner === owner) {
      try { delete window.__AGY_HIVE_EGG_API__; } catch { window.__AGY_HIVE_EGG_API__ = undefined; }
    }
    if (window[KEY]?.owner === owner) {
      delete window[KEY];
    }
    return { removed: true };
  }

  bindGlobalListeners();
  connectSse();
  startTimeCheckLoop();
  syncAllStages();

  const api = {
    owner,
    update,
    setActivity,
    triggerEgg,
    playVoice: (opts) => voiceRuntime.playVoice({ role: resolveActiveRole(), ...(opts || {}) }),
    onHomeEmblemTap: (info) => eggsRuntime.onHomeEmblemTap(info),
    triggerSupremeParade: (src) => eggsRuntime.triggerSupremeParade(src),
    headpat: (role) => voiceRuntime.playHeadpat(role || resolveActiveRole()),
    reposition: () => {
      if (stopped) return;
      positionHomeStage();
      syncComposerDock();
    },
    __deliverAsset: deliverAsset,
    status,
    destroy,
  };
  window[KEY] = api;
  return status();
})`;
}

function buildHostCompanionBootstrapScript(initPayload = {}) {
  return `(${buildHostCompanionFactorySource()})(${JSON.stringify(initPayload)})`;
}

module.exports = {
  COMPANION_SLOT_IDS,
  ROLE_CREST_SVGS,
  HOME_ROLES,
  buildHostCompanionFactorySource,
  buildHostCompanionBootstrapScript,
};
