/**
 * @file G-009 Single-Widget DOM Renderers: thinking-card (3 styles), home-emblem (3 styles), chrome-controls & turn-navigator normalizer (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/theme/theme-css-base.mjs & src/cdp/theme/theme-dom-sync.mjs) under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Enforces zero-blur when zeroBlur=true and uses explicit JS data-attributes instead of relational pseudo-selectors.
 */

function normalizeThinkingCardRenderer(raw) {
  const s = String(raw || '').trim().toLowerCase();
  const map = {
    'official-tc-astral-ribbon': 'astral-ribbon',
    'astral-ribbon': 'astral-ribbon',
    'official-tc-crystal-vault': 'crystal-vault',
    'crystal-vault': 'crystal-vault',
    'official-tc-terminal-log': 'terminal-log',
    'terminal-log': 'terminal-log',
    native: 'native',
  };
  return map[s] || 'native';
}

function normalizeHomeEmblemRenderer(raw) {
  const s = String(raw || '').trim().toLowerCase();
  const map = {
    'official-he-cat-crystal': 'cat-crystal',
    'cat-crystal': 'cat-crystal',
    'official-he-orbital-halo': 'orbital-halo',
    'orbital-halo': 'orbital-halo',
    'official-he-minimal-crest': 'minimal-crest',
    'minimal-crest': 'minimal-crest',
    native: 'native',
  };
  return map[s] || 'native';
}

function normalizeChromeControlsRenderer(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'official-cc-micro-crystal' || s === 'micro-crystal') return 'micro-crystal';
  return 'native';
}

function normalizeTurnNavigatorRenderer(raw) {
  const s = String(raw || '').trim().toLowerCase();
  const map = {
    'official-nav-prism-capsule': 'prism-capsule',
    'prism-capsule': 'prism-capsule',
    'official-nav-subtle-tint': 'subtle-tint',
    'subtle-tint': 'subtle-tint',
    'official-nav-minimal-line': 'minimal-line',
    'minimal-line': 'minimal-line',
    native: 'native',
  };
  return map[s] || 'native';
}

function buildWidgetRenderersCss({ thinkingCard, homeEmblem, chromeControls, zeroBlur = false } = {}) {
  const blurProp = zeroBlur ? 'backdrop-filter: none !important;' : 'backdrop-filter: blur(12px) saturate(145%);';
  const parts = [];

  if (thinkingCard && thinkingCard !== 'native') {
    parts.push(`
[data-agy-thinking-card="astral-ribbon"] {
  border-radius: 14px !important;
  border: 1px solid rgba(167, 139, 250, 0.42) !important;
  background: linear-gradient(95deg, rgba(139, 92, 246, 0.16), rgba(56, 189, 248, 0.12)) !important;
  ${blurProp}
}
[data-agy-thinking-card="crystal-vault"] {
  border-radius: 12px !important;
  border: 1px solid rgba(56, 189, 248, 0.46) !important;
  background: rgba(15, 23, 42, 0.56) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 8px 20px rgba(14, 165, 233, 0.16) !important;
  ${blurProp}
}
[data-agy-thinking-card="terminal-log"] {
  border-radius: 8px !important;
  border-left: 3px solid #34d399 !important;
  background: rgba(6, 14, 24, 0.68) !important;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
}
html[data-agy-tools-theme="light"] [data-agy-thinking-card="crystal-vault"],
html[data-agy-tools-theme="light"] [data-agy-thinking-card="terminal-log"] {
  background: rgba(248, 250, 252, 0.86) !important;
  color: #0f172a !important;
}`);
  }

  if (homeEmblem && homeEmblem !== 'native') {
    parts.push(`
#agy-home-emblem {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  margin-bottom: 8px;
  border-radius: 999px;
  border: 1px solid rgba(167, 139, 250, 0.44);
  background: rgba(24, 19, 44, 0.72);
  color: #f3ecff;
  font-size: 11.5px;
  font-weight: 700;
  ${blurProp}
}
#agy-home-emblem img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}
html[data-agy-tools-theme="light"] #agy-home-emblem {
  background: rgba(255, 255, 255, 0.88);
  color: #221d38;
}`);
  }

  if (chromeControls === 'micro-crystal') {
    parts.push(`
[data-agy-chrome-btn="1"]:not([data-has-browser-hole="true"]) {
  border-radius: 10px !important;
  border: 1px solid rgba(148, 163, 184, 0.28) !important;
  transition: transform 140ms ease, border-color 140ms ease;
}
[data-agy-chrome-btn="1"]:not([data-has-browser-hole="true"]):hover {
  transform: translateY(-1px);
  border-color: rgba(56, 189, 248, 0.55) !important;
}`);
  }

  return parts.join('\n');
}

function buildHostWidgetRenderersRuntimeSource() {
  return `(function initAgyWidgetRenderers(payload) {
  const KEY = '__agyWidgetRenderersV1';
  const STYLE_ID = 'agy-widget-renderers-style-v1';
  const EMBLEM_ID = 'agy-home-emblem';

  const initObj = payload && typeof payload === 'object' ? payload : {};
  if (window[KEY] && typeof window[KEY].update === 'function') {
    if (window[KEY].owner === initObj.owner) return window[KEY].update(initObj);
    try { window[KEY].destroy(); } catch {}
  }

  ${normalizeThinkingCardRenderer.toString()}
  ${normalizeHomeEmblemRenderer.toString()}
  ${normalizeChromeControlsRenderer.toString()}
  ${normalizeTurnNavigatorRenderer.toString()}
  ${buildWidgetRenderersCss.toString()}

  const owner = String(initObj.owner || 'agy-tools');
  let mediaOrigin = String(initObj.mediaOrigin || '');
  let mediaToken = String(initObj.mediaToken || '');
  let zeroBlur = Boolean(initObj.zeroBlur);
  let thinkingCard = normalizeThinkingCardRenderer(initObj.widgetSlots?.['thinking-card'] || initObj.thinkingCard);
  let homeEmblem = normalizeHomeEmblemRenderer(initObj.widgetSlots?.['home-emblem'] || initObj.homeEmblem);
  let chromeControls = normalizeChromeControlsRenderer(initObj.widgetSlots?.['chrome-controls'] || initObj.chromeControls);
  let turnNavigator = normalizeTurnNavigatorRenderer(initObj.widgetSlots?.['turn-navigator'] || initObj.turnNavigator);
  let stopped = false;

  const markedThinking = new Set();
  const markedChrome = new Set();

  function spriteUrl(file) {
    if (!mediaOrigin || !file) return '';
    return mediaToken
      ? mediaOrigin + '/hive-sprites/' + file + '?token=' + encodeURIComponent(mediaToken)
      : mediaOrigin + '/hive-sprites/' + file;
  }

  function clearAttributes() {
    for (const el of markedThinking) {
      try { el.removeAttribute?.('data-agy-thinking-card'); } catch {}
    }
    markedThinking.clear();
    for (const el of markedChrome) {
      try { el.removeAttribute?.('data-agy-chrome-btn'); } catch {}
    }
    markedChrome.clear();
  }

  function syncStyle() {
    let st = document.getElementById(STYLE_ID);
    const anyActive = thinkingCard !== 'native' || homeEmblem !== 'native' || chromeControls !== 'native';
    if (!anyActive) {
      st?.remove?.();
      return;
    }
    const css = buildWidgetRenderersCss({ thinkingCard, homeEmblem, chromeControls, zeroBlur });
    if (!st) {
      st = document.createElement('style');
      st.id = STYLE_ID;
      st.setAttribute('data-agy-wr-own', '1');
      (document.head || document.documentElement).appendChild(st);
    }
    if (st.textContent !== css) st.textContent = css;
  }

  function syncDomMarks() {
    clearAttributes();
    if (thinkingCard !== 'native') {
      document.querySelectorAll('[data-testid="thinking-collapsible-trigger"], [data-testid="worked-for-collapsible"], [data-testid="tool-group-collapsible"]').forEach((el) => {
        el.setAttribute('data-agy-thinking-card', thinkingCard);
        markedThinking.add(el);
      });
    }
    if (chromeControls === 'micro-crystal') {
      document.querySelectorAll('[data-testid="title-menu-bar"] button, [data-testid="automations-button"], [data-testid="settings-button"]').forEach((el) => {
        if (el.closest?.('[data-has-browser-hole="true"], [data-agy-tools-ui]')) return;
        el.setAttribute('data-agy-chrome-btn', '1');
        markedChrome.add(el);
      });
    }
    const existingEmblem = document.getElementById(EMBLEM_ID);
    if (homeEmblem === 'native') {
      existingEmblem?.remove?.();
      return;
    }
    const homeHost = document.querySelector('.agy-home, main, [data-testid="conversation-view"]');
    if (!homeHost) {
      existingEmblem?.remove?.();
      return;
    }
    const emblem = existingEmblem || document.createElement('div');
    emblem.id = EMBLEM_ID;
    emblem.setAttribute('data-agy-wr-own', '1');
    emblem.setAttribute('data-he-style', homeEmblem);
    emblem.replaceChildren();
    const isLight = document.documentElement.getAttribute('data-agy-tools-theme') === 'light';
    const url = spriteUrl(isLight ? 'home-star-gem-light.png' : 'home-star-gem-dark.png');
    if (url && homeEmblem === 'cat-crystal') {
      const img = document.createElement('img');
      img.alt = 'Star Gem';
      img.src = url;
      img.onerror = () => { try { img.style.display = 'none'; } catch {} };
      emblem.appendChild(img);
    }
    const label = document.createElement('span');
    label.textContent = homeEmblem === 'cat-crystal'
      ? '✦ Starlight Neko Gem'
      : (homeEmblem === 'orbital-halo' ? '◎ Orbital Halo Crest' : '◇ Minimal Star Crest');
    emblem.appendChild(label);
    if (!existingEmblem) {
      homeHost.insertBefore(emblem, homeHost.firstChild);
    }
  }

  function syncAll() {
    if (stopped) return;
    syncStyle();
    syncDomMarks();
  }

  function update(nextPayload) {
    const p = nextPayload && typeof nextPayload === 'object' ? nextPayload : {};
    if (typeof p.mediaOrigin === 'string') mediaOrigin = p.mediaOrigin;
    if (typeof p.mediaToken === 'string') mediaToken = p.mediaToken;
    if (p.zeroBlur !== undefined) zeroBlur = Boolean(p.zeroBlur);
    thinkingCard = normalizeThinkingCardRenderer(p.widgetSlots?.['thinking-card'] || p.thinkingCard);
    homeEmblem = normalizeHomeEmblemRenderer(p.widgetSlots?.['home-emblem'] || p.homeEmblem);
    chromeControls = normalizeChromeControlsRenderer(p.widgetSlots?.['chrome-controls'] || p.chromeControls);
    turnNavigator = normalizeTurnNavigatorRenderer(p.widgetSlots?.['turn-navigator'] || p.turnNavigator);
    syncAll();
    return status();
  }

  function status() {
    return {
      installed: !stopped,
      owner,
      thinkingCard,
      homeEmblem,
      chromeControls,
      turnNavigator,
      markedThinkingCount: markedThinking.size,
      markedChromeCount: markedChrome.size,
      hasHomeEmblem: Boolean(document.getElementById(EMBLEM_ID)),
    };
  }

  function destroy() {
    stopped = true;
    clearAttributes();
    document.getElementById(EMBLEM_ID)?.remove?.();
    document.getElementById(STYLE_ID)?.remove?.();
    document.querySelectorAll('[data-agy-wr-own="1"]').forEach((el) => el.remove?.());
    try { delete window[KEY]; } catch { window[KEY] = undefined; }
    return { destroyed: true };
  }

  syncAll();
  window[KEY] = { owner, update, status, destroy };
  return window[KEY].status();
})`;
}

function buildHostWidgetRenderersBootstrapScript(payload = {}) {
  return `(${buildHostWidgetRenderersRuntimeSource()})(${JSON.stringify(payload || {})})`;
}

module.exports = {
  normalizeThinkingCardRenderer,
  normalizeHomeEmblemRenderer,
  normalizeChromeControlsRenderer,
  normalizeTurnNavigatorRenderer,
  buildWidgetRenderersCss,
  buildHostWidgetRenderersRuntimeSource,
  buildHostWidgetRenderersBootstrapScript,
};
