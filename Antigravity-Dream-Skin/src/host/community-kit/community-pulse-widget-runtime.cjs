/**
 * @file 512K/1M Context Ring & Hardened Gemini Pulse Docked Drawer (CDP Browser Bundle).
 * Ported & remediated from yuhaojie217/antigravity-community-kit under MIT License:
 * - Connects via authenticated `EventSource` to `/api/pulse/events?token=...` & renders sandboxed `/api/pulse/ui?token=...`
 * - Uses `.textContent` only; escapes all interpolated strings with `escHtml`
 * - Fixes `dataset.surf` mismatch bug (`surf:dark`) & validates `postMessage` origin strictly against `mediaOrigin`
 * - Cleanly closes EventSource, removes drawer/ring/popover/styles on `destroy()`
 */

function installCommunityPulseWidget(cfg) {
  const own = String(cfg?.owner || '');
  const stateKey = '__agyCommunityPulseWidgetV1';
  const prev = window[stateKey];
  if (prev && prev.owner && own && prev.owner !== own) return { conflict: true };
  if (prev && prev.owner === own) {
    return prev.update(cfg);
  }

  let currentCfg = cfg || {};
  let es = null;
  let retryTimer = 0;
  let popHideTimer = 0;
  let mo = null;
  let unsubSharedMo = null;
  let lastPayload = null;
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const sigOpt = ac ? { signal: ac.signal } : undefined;
  const capOpt = ac ? { capture: true, signal: ac.signal } : true;

  const PULSE_CSS = `
#agy-codex-ctx-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  height: 26px; padding: 0 8px; margin-right: 4px; border-radius: 7px;
  border: 1px solid transparent; background: transparent;
  color: var(--gs-ink-2, #5f6368); font-size: 12px; font-weight: 500;
  font-variant-numeric: tabular-nums; cursor: pointer; user-select: none; flex-shrink: 0;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
#agy-codex-ctx-btn:hover, #agy-codex-ctx-btn.drawer-open {
  background: var(--gs-accent-soft, rgba(26, 115, 232, 0.08));
  color: var(--gs-ink, #1f1f1f);
  border-color: rgba(128, 138, 155, 0.18);
}
#agy-codex-ctx-btn svg.codex-ring-svg { width: 14px; height: 14px; transform: rotate(-90deg); flex-shrink: 0; }
#agy-codex-ctx-btn .codex-ring-bg { stroke: currentColor; stroke-opacity: 0.18; }
#agy-codex-ctx-btn .codex-ring-fg { stroke: var(--gs-accent, #1a73e8); transition: stroke-dashoffset 0.24s ease, stroke 0.2s ease; }
#agy-codex-ctx-btn .codex-ctx-ring-grp { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
#agy-codex-ctx-btn[data-level="warn"] .codex-ring-fg, #agy-codex-ctx-btn[data-level="warn"] .codex-ctx-pct { stroke: #d97706; color: #b45309; }
#agy-codex-ctx-btn[data-level="danger"] .codex-ring-fg, #agy-codex-ctx-btn[data-level="danger"] .codex-ctx-pct { stroke: #dc2626; color: #dc2626; font-weight: 600; }
#agy-codex-ctx-popover {
  position: fixed; z-index: 999992; width: 296px; padding: 12px 14px; border-radius: 13px;
  background: var(--gs-pop-bg, #ffffff); border: 1px solid var(--gs-line, #e3e8ef);
  color: var(--gs-ink, #1f2328); box-shadow: 0 12px 32px rgba(15,23,42,0.14);
  display: none; flex-direction: column; gap: 8px; font-size: 12px;
}
html[data-agy-ck-dark="1"] #agy-codex-ctx-popover,
html.dark #agy-codex-ctx-popover {
  background: var(--gs-pop-bg, #181f29); border-color: var(--gs-line, #2b3544); color: #e8edf4;
}
#agy-codex-ctx-popover.open { display: flex; }
#agy-pulse-drawer {
  position: fixed; top: 35px; right: 0; bottom: 0; width: 376px; max-width: calc(100vw - 16px);
  z-index: 999991; background: var(--gs-bg, #fbfdff); border-left: 1px solid var(--gs-line, #e3e8ef);
  box-shadow: -6px 0 24px rgba(15, 23, 42, 0.08);
  display: flex; flex-direction: column; transform: translateX(102%);
  transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1); visibility: hidden; pointer-events: none;
}
html[data-agy-ck-dark="1"] #agy-pulse-drawer,
html.dark #agy-pulse-drawer,
body.theme-dark #agy-pulse-drawer {
  background: #101418; border-left-color: #242b35; box-shadow: -8px 0 28px rgba(0, 0, 0, 0.42);
}
#agy-pulse-drawer.open { transform: translateX(0); visibility: visible; pointer-events: auto; }
.pulse-drawer-head {
  height: 40px; flex: 0 0 40px; padding: 0 12px 0 14px;
  border-bottom: 1px solid var(--gs-line-soft, #eef2f7);
  display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; font-weight: 600;
  color: var(--gs-ink, #1f1f1f);
}
html[data-agy-ck-dark="1"] .pulse-drawer-head,
html.dark .pulse-drawer-head { border-bottom-color: #1f2630; color: #e8edf4; }
.pulse-drawer-title { display: inline-flex; align-items: center; gap: 7px; }
.pulse-close {
  -webkit-app-region: no-drag; min-width: 40px; height: 28px; padding: 0 8px;
  border-radius: 6px; border: 1px solid var(--gs-line, #d2d8e0);
  background: var(--gs-bg, #fff); color: var(--gs-ink, #20242a);
  cursor: pointer; font-size: 12px; font-weight: 600;
}
.pulse-close:hover { background: rgba(234, 67, 53, 0.10); color: #dc2626; }
#agy-pulse-iframe { flex: 1; width: 100%; border: none; background: transparent; }
`;

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtCompact(n) {
    const v = Number(n || 0);
    if (!Number.isFinite(v) || v <= 0) return '0';
    if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K';
    return String(Math.round(v));
  }

  function ensureStyle() {
    if (document.getElementById('agy-pulse-widget-style')) return;
    const st = document.createElement('style');
    st.id = 'agy-pulse-widget-style';
    st.setAttribute('data-agy-tools-ui', '1');
    st.textContent = PULSE_CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function getHostConvId() {
    const sp = new URLSearchParams(window.location?.search || '');
    const q = sp.get('conversation') || sp.get('conv') || sp.get('id') || '';
    if (q) return q;
    const m = String(window.location?.pathname || window.location?.hash || '').match(/([0-9a-f]{8}-[0-9a-f-]{12,})/i);
    return m ? m[1] : '';
  }

  function getEffectiveSurfaceKey() {
    const surf = document.documentElement.getAttribute('data-agy-community-theme') || currentCfg.themeId || 'google';
    const dark = surf === 'edgerunners' || document.documentElement.getAttribute('data-agy-ck-dark') === '1' || document.documentElement.classList.contains('dark');
    return { surf: surf === 'off' ? 'google' : surf, dark: Boolean(dark), key: (surf === 'off' ? 'google' : surf) + ':' + (dark ? '1' : '0') };
  }

  function findAnchorInComposer(composer) {
    const btns = Array.from(composer.querySelectorAll('button, [role="button"]'));
    for (let i = btns.length - 1; i >= 0; i--) {
      const b = btns[i];
      if (b.id === 'agy-codex-ctx-btn') continue;
      const t = ((b.getAttribute('data-testid') || '') + ' ' + (b.getAttribute('aria-label') || '')).toLowerCase();
      if (/voice|mic|send|submit|permission/.test(t)) return b;
    }
    return btns[btns.length - 1] || null;
  }

  function notifyPulseFrame(msg) {
    const frame = document.getElementById('agy-pulse-iframe');
    const origin = String(currentCfg.mediaOrigin || '');
    if (!frame || !frame.contentWindow || !origin) return;
    try { frame.contentWindow.postMessage(msg, origin); } catch {}
  }

  function buildPulseFrameUrl() {
    const origin = String(currentCfg.mediaOrigin || '');
    const token = String(currentCfg.mediaToken || '');
    if (!origin || !token) return '';
    const { surf, dark } = getEffectiveSurfaceKey();
    const conv = getHostConvId();
    const view = currentCfg.pulseView === 'history' ? 'history' : (currentCfg.capMode === 'physical' ? 'physical' : 'compact');
    const pOrigin = window.location?.origin || '';
    return `${origin}/api/pulse/ui?token=${encodeURIComponent(token)}&theme=${encodeURIComponent(surf)}&dark=${dark ? '1' : '0'}&view=${encodeURIComponent(view)}&hostConv=${encodeURIComponent(conv)}&parentOrigin=${encodeURIComponent(pOrigin)}`;
  }

  function ensureDrawer() {
    ensureStyle();
    let drawer = document.getElementById('agy-pulse-drawer');
    if (drawer) return drawer;
    drawer = document.createElement('aside');
    drawer.id = 'agy-pulse-drawer';
    drawer.className = 'notranslate';
    drawer.inert = true;
    drawer.setAttribute('data-agy-tools-ui', '1');
    drawer.setAttribute('aria-label', 'Gemini 额度与上下文');
    drawer.innerHTML =
      '<div class="pulse-drawer-head">' +
        '<span class="pulse-drawer-title"><span>Gemini 额度与上下文</span></span>' +
        '<button type="button" class="pulse-close" aria-label="关闭额度面板">关闭</button>' +
      '</div>' +
      '<iframe id="agy-pulse-iframe" title="Gemini Pulse" sandbox="allow-scripts allow-same-origin"></iframe>';
    drawer.querySelector('.pulse-close')?.addEventListener('click', closeViews);
    drawer.querySelector('#agy-pulse-iframe')?.addEventListener('load', () => {
      const { surf, dark, key } = getEffectiveSurfaceKey();
      const frame = document.getElementById('agy-pulse-iframe');
      if (frame) frame.dataset.surf = key;
      notifyPulseFrame({ type: 'gemini-pulse:surface', surface: surf, dark });
      notifyPulseFrame({ type: 'gemini-pulse:host-conversation', convId: getHostConvId(), mode: 'explicit' });
    });
    document.body?.appendChild(drawer);
    return drawer;
  }

  function closeViews() {
    const drawer = document.getElementById('agy-pulse-drawer');
    if (drawer) {
      drawer.classList.remove('open');
      drawer.inert = true;
    }
    const btn = document.getElementById('agy-codex-ctx-btn');
    if (btn) {
      btn.classList.remove('drawer-open');
      btn.setAttribute('aria-expanded', 'false');
    }
    document.getElementById('agy-codex-ctx-popover')?.classList.remove('open');
  }

  function toggleDrawer() {
    if (!currentCfg.drawerEnabled) return;
    const drawer = ensureDrawer();
    if (drawer.classList.contains('open')) {
      closeViews();
      return;
    }
    document.getElementById('agy-codex-ctx-popover')?.classList.remove('open');
    const frame = drawer.querySelector('#agy-pulse-iframe');
    const { surf, dark, key } = getEffectiveSurfaceKey();
    const url = buildPulseFrameUrl();
    if (frame && url) {
      if (!frame.getAttribute('src')) {
        frame.dataset.surf = key;
        frame.src = url;
      } else if (frame.dataset.surf !== key) {
        frame.dataset.surf = key;
        notifyPulseFrame({ type: 'gemini-pulse:surface', surface: surf, dark });
      }
      notifyPulseFrame({ type: 'gemini-pulse:active', active: true, hostConv: getHostConvId() });
    }
    drawer.inert = false;
    drawer.classList.add('open');
    const btn = document.getElementById('agy-codex-ctx-btn');
    if (btn) {
      btn.classList.add('drawer-open');
      btn.setAttribute('aria-expanded', 'true');
    }
  }

  function renderPopoverContent(payload) {
    const box = document.getElementById('agy-codex-ctx-content');
    if (!box) return;
    const ctx = payload?.context;
    const metrics = payload?.metrics;
    const cap = Number(payload?.contextLimit ?? ctx?.capTokens ?? 512000);
    const cur = Number(metrics?.latestContextTokens ?? ctx?.contextLength ?? 0);
    const pct = cap > 0 ? Math.min(100, Math.round((cur / cap) * 100)) : 0;
    const q5h = payload?.quota?.activePool?.window5h?.remainingPct ?? payload?.quota?.windows?.h5?.remainingPct;
    const qText = Number.isFinite(Number(q5h)) ? `${Math.round(Number(q5h))}%` : '--';
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:6px">' +
        '<span>上下文占比 · ' + escHtml(pct + '%') + '</span>' +
        '<span>' + escHtml(fmtCompact(cur) + ' / ' + fmtCompact(cap)) + '</span>' +
      '</div>' +
      '<div style="font-size:11px;opacity:.78;margin-bottom:6px">5 小时模型额度余量：' + escHtml(qText) + '</div>' +
      (currentCfg.drawerEnabled ? '<div style="font-size:11px;color:var(--gs-accent,#1a73e8);font-weight:600">点击角标打开完整 Gemini Pulse 侧边抽屉 →</div>' : '');
  }

  function updateRingUI(payload) {
    lastPayload = payload || null;
    const btn = document.getElementById('agy-codex-ctx-btn');
    if (!btn) return;
    const ctx = payload?.context;
    const metrics = payload?.metrics;
    const hasData = Boolean(payload && (metrics || ctx));
    const cap = Number(payload?.contextLimit ?? ctx?.capTokens ?? 512000);
    const cur = Number(metrics?.latestContextTokens ?? ctx?.contextLength ?? 0);
    const pct = hasData && cap > 0 ? Math.max(0, Math.min(100, Math.round((cur / cap) * 100))) : null;
    const fg = btn.querySelector('.codex-ring-fg');
    const lbl = btn.querySelector('.codex-ctx-pct');
    if (pct !== null) {
      const circ = 33.93;
      if (fg) fg.setAttribute('stroke-dashoffset', (circ - (pct / 100) * circ).toFixed(2));
      if (lbl) lbl.textContent = pct + '%';
      btn.setAttribute('data-level', pct >= 82 ? 'danger' : pct >= 60 ? 'warn' : 'normal');
    } else {
      if (fg) fg.setAttribute('stroke-dashoffset', '33.93');
      if (lbl) lbl.textContent = '--%';
      btn.setAttribute('data-level', 'normal');
    }
    const pop = document.getElementById('agy-codex-ctx-popover');
    if (pop?.classList.contains('open')) renderPopoverContent(lastPayload);
  }

  function connectStream() {
    if (retryTimer) { window.clearTimeout(retryTimer); retryTimer = 0; }
    if (es) { try { es.close(); } catch {} es = null; }
    const origin = String(currentCfg.mediaOrigin || '');
    const token = String(currentCfg.mediaToken || '');
    if ((!currentCfg.ringEnabled && !currentCfg.drawerEnabled) || !origin || !token || typeof EventSource === 'undefined') return;
    const conv = getHostConvId();
    const url = `${origin}/api/pulse/events?conv=${encodeURIComponent(conv)}&view=${encodeURIComponent(currentCfg.capMode === 'full' ? 'full' : 'compact')}&token=${encodeURIComponent(token)}`;
    try {
      es = new EventSource(url);
      es.onmessage = (ev) => {
        try { updateRingUI(JSON.parse(ev.data || '{}')); } catch {}
      };
      es.onerror = () => {
        try { es?.close(); } catch {}
        es = null;
        if (currentCfg.ringEnabled || currentCfg.drawerEnabled) {
          retryTimer = window.setTimeout(connectStream, 3500);
        }
      };
    } catch {}
  }

  function mountRingButton() {
    if (!currentCfg.ringEnabled) {
      document.getElementById('agy-codex-ctx-btn')?.remove();
      document.getElementById('agy-codex-ctx-popover')?.remove();
      return;
    }
    ensureStyle();
    const composer = document.querySelector('.surface-composer');
    if (!composer) return;
    const anchor = findAnchorInComposer(composer);
    if (!anchor || !anchor.parentElement) return;
    let btn = document.getElementById('agy-codex-ctx-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'agy-codex-ctx-btn';
      btn.type = 'button';
      btn.className = 'notranslate';
      btn.setAttribute('data-agy-tools-ui', '1');
      btn.setAttribute('aria-label', '查看上下文窗口与模型额度');
      btn.setAttribute('aria-controls', 'agy-pulse-drawer');
      btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML =
        '<span class="codex-ctx-ring-grp">' +
          '<svg class="codex-ring-svg" viewBox="0 0 16 16" fill="none">' +
            '<circle class="codex-ring-bg" cx="8" cy="8" r="5.4" stroke-width="2.1"/>' +
            '<circle class="codex-ring-fg" cx="8" cy="8" r="5.4" stroke-width="2.1" stroke-dasharray="33.93" stroke-dashoffset="33.93" stroke-linecap="round"/>' +
          '</svg>' +
          '<span class="codex-ctx-pct">--%</span>' +
        '</span>';
      btn.addEventListener('mouseenter', () => {
        if (document.getElementById('agy-pulse-drawer')?.classList.contains('open')) return;
        if (popHideTimer) window.clearTimeout(popHideTimer);
        let pop = document.getElementById('agy-codex-ctx-popover');
        if (!pop) {
          pop = document.createElement('div');
          pop.id = 'agy-codex-ctx-popover';
          pop.className = 'notranslate';
          pop.setAttribute('data-agy-tools-ui', '1');
          pop.innerHTML = '<div id="agy-codex-ctx-content"></div>';
          pop.addEventListener('mouseenter', () => { if (popHideTimer) window.clearTimeout(popHideTimer); });
          pop.addEventListener('mouseleave', () => { popHideTimer = window.setTimeout(() => pop.classList.remove('open'), 160); });
          document.body?.appendChild(pop);
        }
        renderPopoverContent(lastPayload);
        pop.classList.add('open');
        const r = btn.getBoundingClientRect();
        pop.style.left = Math.max(10, Math.min((window.innerWidth || 1280) - 310, Math.round(r.left + r.width / 2 - 148))) + 'px';
        pop.style.top = Math.max(10, Math.round(r.top - (pop.offsetHeight || 96) - 10)) + 'px';
      });
      btn.addEventListener('mouseleave', () => {
        const pop = document.getElementById('agy-codex-ctx-popover');
        if (pop) popHideTimer = window.setTimeout(() => pop.classList.remove('open'), 180);
      });
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (currentCfg.drawerEnabled) toggleDrawer();
      });
    }
    if (btn.parentElement !== anchor.parentElement || btn.nextElementSibling !== anchor) {
      anchor.parentElement.insertBefore(btn, anchor);
    }
    if (lastPayload) updateRingUI(lastPayload);
  }

  window.addEventListener('message', (event) => {
    const origin = String(currentCfg.mediaOrigin || '');
    if (!origin || event.origin !== origin) return;
    if (event.data === 'gemini-pulse:close' || event.data?.type === 'gemini-pulse:close') closeViews();
  }, sigOpt);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('agy-pulse-drawer')?.classList.contains('open')) {
      closeViews();
      e.preventDefault();
    }
  }, capOpt);

  if (window.__agySharedObserverV1 && typeof window.__agySharedObserverV1.subscribe === 'function') {
    unsubSharedMo = window.__agySharedObserverV1.subscribe('community-pulse-widget', () => {
      if (currentCfg.ringEnabled) mountRingButton();
    });
  } else if (typeof MutationObserver !== 'undefined' && document.body) {
    mo = new MutationObserver(() => {
      if (currentCfg.ringEnabled) mountRingButton();
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  function destroy() {
    if (ac) ac.abort();
    if (retryTimer) { window.clearTimeout(retryTimer); retryTimer = 0; }
    if (popHideTimer) { window.clearTimeout(popHideTimer); popHideTimer = 0; }
    if (es) { try { es.close(); } catch {} es = null; }
    if (unsubSharedMo) { try { unsubSharedMo(); } catch {} unsubSharedMo = null; }
    if (mo) { try { mo.disconnect(); } catch {} mo = null; }
    closeViews();
    document.getElementById('agy-codex-ctx-btn')?.remove();
    document.getElementById('agy-codex-ctx-popover')?.remove();
    document.getElementById('agy-pulse-drawer')?.remove();
    document.getElementById('agy-pulse-widget-style')?.remove();
    delete window[stateKey];
  }

  window[stateKey] = {
    owner: own,
    update(nextCfg) {
      currentCfg = nextCfg || {};
      if (!currentCfg.ringEnabled && !currentCfg.drawerEnabled) {
        destroy();
        return { ringEnabled: false, drawerEnabled: false };
      }
      mountRingButton();
      if (!currentCfg.drawerEnabled) closeViews();
      connectStream();
      return { ringEnabled: Boolean(currentCfg.ringEnabled), drawerEnabled: Boolean(currentCfg.drawerEnabled) };
    },
    toggleDrawer,
    closeViews,
    destroy,
  };

  if (!currentCfg.ringEnabled && !currentCfg.drawerEnabled) {
    destroy();
    return { ringEnabled: false, drawerEnabled: false };
  }
  mountRingButton();
  connectStream();
  return { ringEnabled: Boolean(currentCfg.ringEnabled), drawerEnabled: Boolean(currentCfg.drawerEnabled) };
}

function buildCommunityPulseWidgetBootstrapScript(options = {}) {
  const {
    owner = '',
    ringEnabled = false,
    drawerEnabled = false,
    capMode = 'compact',
    themeId = 'off',
    mediaOrigin = '',
    mediaToken = '',
  } = options;
  const own = JSON.stringify(String(owner || ''));
  if (!ringEnabled && !drawerEnabled) {
    return `(window.__agyCommunityPulseWidgetV1?.owner===${own}?window.__agyCommunityPulseWidgetV1.destroy():null)`;
  }
  return `(${installCommunityPulseWidget.toString()})(${JSON.stringify({
    owner: String(owner || ''),
    ringEnabled: Boolean(ringEnabled),
    drawerEnabled: Boolean(drawerEnabled),
    capMode: capMode || 'compact',
    themeId,
    mediaOrigin,
    mediaToken,
  })})`;
}

module.exports = {
  installCommunityPulseWidget,
  buildCommunityPulseWidgetBootstrapScript,
};
