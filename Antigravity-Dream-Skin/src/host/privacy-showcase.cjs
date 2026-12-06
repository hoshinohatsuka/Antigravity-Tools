/**
 * @file G-011 One-Click Privacy Workspace Masking & Clean Showcase Placeholder Runtime (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/theme/theme-dom-sync.mjs:619-710 & theme-bridge-interactions.mjs:192-360)
 * under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Strictly exempts new-conversation-button, settings/automations, browser-hole, webview & iframe;
 * avoids relational pseudo-selectors and innerText.
 */

const PRIVACY_EXEMPT_SELECTORS = Object.freeze([
  '[data-testid="new-conversation-button"]',
  '[data-testid="automations-button"]',
  '[data-testid="settings-button"]',
  '[data-testid="app-icon-new-conversation-button"]',
  '[data-has-browser-hole="true"]',
  'webview',
  'iframe',
  '#agy-privacy-showcase',
  '#agy-privacy-quick-btn',
  '[data-agy-tools-ui]',
]);

const PRIVACY_SHOWCASE_ITEMS = Object.freeze([
  { title: 'Starlight Workspace', meta: 'Demo · Active' },
  { title: 'Gemini 4 Playground', meta: 'Demo · Clean' },
  { title: 'Holo UI Experiments', meta: 'Demo · Local' },
]);

function isPrivacyExemptElement(el) {
  if (!el) return true;
  if (el.id === 'agy-privacy-showcase' || el.id === 'agy-privacy-quick-btn') return true;
  if (el.getAttribute?.('data-agy-tools-ui')) return true;
  if (el.getAttribute?.('data-has-browser-hole') === 'true') return true;
  const tag = String(el.tagName || '').toLowerCase();
  if (tag === 'webview' || tag === 'iframe') return true;
  const tid = String(el.getAttribute?.('data-testid') || '');
  if (
    tid === 'new-conversation-button' ||
    tid === 'automations-button' ||
    tid === 'settings-button' ||
    tid === 'app-icon-new-conversation-button'
  ) {
    return true;
  }
  if (typeof el.matches === 'function') {
    for (let i = 0; i < PRIVACY_EXEMPT_SELECTORS.length; i += 1) {
      try {
        if (el.matches(PRIVACY_EXEMPT_SELECTORS[i])) return true;
      } catch {}
    }
  }
  if (typeof el.querySelector === 'function') {
    for (let i = 0; i < PRIVACY_EXEMPT_SELECTORS.length; i += 1) {
      try {
        if (el.querySelector(PRIVACY_EXEMPT_SELECTORS[i])) return true;
      } catch {}
    }
  }
  return false;
}

function buildHostPrivacyShowcaseRuntimeSource() {
  return `(function initAgyPrivacyShowcase(payload) {
  const KEY = '__agyPrivacyShowcaseV1';
  const STYLE_ID = 'agy-privacy-showcase-style-v1';
  const SHOWCASE_ID = 'agy-privacy-showcase';
  const BTN_ID = 'agy-privacy-quick-btn';

  const initObj = payload && typeof payload === 'object' ? payload : {};
  if (window[KEY] && typeof window[KEY].update === 'function') {
    if (window[KEY].owner === initObj.owner) return window[KEY].update(initObj);
    try { window[KEY].destroy(); } catch {}
  }

  const PRIVACY_EXEMPT_SELECTORS = ${JSON.stringify(PRIVACY_EXEMPT_SELECTORS)};
  const PRIVACY_SHOWCASE_ITEMS = ${JSON.stringify(PRIVACY_SHOWCASE_ITEMS)};
  ${isPrivacyExemptElement.toString()}

  const owner = String(initObj.owner || 'agy-tools');
  let enabled = Boolean(initObj.enabled);
  let stopped = false;
  const maskedEls = new Map();

  function notifyHost(type, extra) {
    try {
      if (typeof window.__agyToolsSend === 'function') {
        window.__agyToolsSend(JSON.stringify({ owner, type, ...(extra || {}) }));
      }
    } catch {}
  }

  function ensureStyle() {
    let st = document.getElementById(STYLE_ID);
    const css = \`
#\${SHOWCASE_ID} {
  margin: 8px 6px;
  padding: 10px;
  border-radius: 12px;
  border: 1px dashed rgba(167, 139, 250, 0.42);
  background: rgba(24, 20, 44, 0.56);
  color: #e9d5ff;
  font-family: "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
  font-size: 11.5px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.agy-ps-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 5px 8px;
  border-radius: 8px;
  background: rgba(139, 92, 246, 0.14);
}
.agy-ps-meta { font-size: 10px; opacity: 0.72; }
#\${BTN_ID} {
  position: fixed;
  z-index: 2147482405;
  left: 16px;
  bottom: 60px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid rgba(167, 139, 250, 0.42);
  background: rgba(20, 16, 36, 0.86);
  color: #e9d5ff;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}
#\${BTN_ID}[data-active="1"] {
  border-color: #38bdf8;
  background: rgba(14, 165, 233, 0.25);
  color: #f8fafc;
}
html[data-agy-tools-theme="light"] #\${SHOWCASE_ID} {
  background: rgba(245, 243, 255, 0.9);
  color: #2e1065;
}
html[data-agy-tools-theme="light"] #\${BTN_ID} {
  background: rgba(255, 255, 255, 0.92);
  color: #3b0764;
}
\`;
    if (!st) {
      st = document.createElement('style');
      st.id = STYLE_ID;
      st.setAttribute('data-agy-ps-own', '1');
      (document.head || document.documentElement).appendChild(st);
    }
    if (st.textContent !== css) st.textContent = css;
  }

  function restoreMasked() {
    for (const [el, prevDisplay] of maskedEls.entries()) {
      try {
        el.removeAttribute?.('data-agy-privacy-masked');
        if (prevDisplay) el.style.display = prevDisplay;
        else el.style.removeProperty?.('display');
      } catch {}
    }
    maskedEls.clear();
  }

  function syncDom() {
    restoreMasked();
    const existingShowcase = document.getElementById(SHOWCASE_ID);
    const sidebar =
      document.querySelector('[data-testid="new-conversation-button"], [data-testid="settings-button"]')?.closest?.('aside, nav, .bg-sidebar') ||
      document.querySelector('aside, .bg-sidebar');

    document.documentElement.setAttribute('data-agy-privacy', enabled ? '1' : '0');

    let btn = document.getElementById(BTN_ID);
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = BTN_ID;
      btn.setAttribute('data-agy-ps-own', '1');
      btn.onclick = () => {
        enabled = !enabled;
        syncDom();
        notifyHost('hive-privacy-toggle', { enabled });
      };
      document.body.appendChild(btn);
    }
    ensureStyle();
    btn.setAttribute('data-active', enabled ? '1' : '0');
    btn.textContent = enabled ? '🙈 隐私已脱敏' : '👁 隐私脱敏';

    if (!enabled) {
      existingShowcase?.remove?.();
      return;
    }

    if (sidebar && typeof sidebar.querySelectorAll === 'function') {
      const candidates = sidebar.querySelectorAll('[data-testid="section-header"], [data-testid="project-header"], [data-testid="conversation-row-sidebar"], .agy-sidebar-row, [data-index]');
      candidates.forEach((el) => {
        if (isPrivacyExemptElement(el)) return;
        if (el.closest?.('[data-has-browser-hole="true"], webview, iframe')) return;
        maskedEls.set(el, el.style?.display || '');
        el.setAttribute('data-agy-privacy-masked', '1');
        el.style.display = 'none';
      });

      const box = existingShowcase || document.createElement('div');
      box.id = SHOWCASE_ID;
      box.setAttribute('data-agy-ps-own', '1');
      box.replaceChildren();
      const hdr = document.createElement('strong');
      hdr.textContent = '🛡 隐私录屏占位工作区';
      box.appendChild(hdr);
      PRIVACY_SHOWCASE_ITEMS.forEach((it) => {
        const row = document.createElement('div');
        row.className = 'agy-ps-item';
        const nm = document.createElement('span');
        nm.textContent = it.title;
        const mt = document.createElement('span');
        mt.className = 'agy-ps-meta';
        mt.textContent = it.meta;
        row.append(nm, mt);
        box.appendChild(row);
      });
      if (!existingShowcase) {
        const settingsEl = sidebar.querySelector('[data-testid="settings-button"]');
        if (settingsEl && settingsEl.parentElement === sidebar) {
          sidebar.insertBefore(box, settingsEl);
        } else {
          sidebar.appendChild(box);
        }
      }
    }
  }

  function update(nextPayload) {
    const p = nextPayload && typeof nextPayload === 'object' ? nextPayload : {};
    if (p.enabled !== undefined) enabled = Boolean(p.enabled);
    if (!stopped) syncDom();
    return status();
  }

  function status() {
    return {
      installed: !stopped,
      owner,
      enabled,
      maskedCount: maskedEls.size,
      hasShowcase: Boolean(document.getElementById(SHOWCASE_ID)),
    };
  }

  function destroy() {
    stopped = true;
    restoreMasked();
    document.documentElement.removeAttribute('data-agy-privacy');
    document.querySelectorAll('[data-agy-ps-own="1"], #' + STYLE_ID).forEach((el) => el.remove?.());
    try { delete window[KEY]; } catch { window[KEY] = undefined; }
    return { destroyed: true };
  }

  syncDom();
  window[KEY] = {
    owner,
    update,
    setEnabled: (val) => { enabled = Boolean(val); syncDom(); return status(); },
    toggle: () => { enabled = !enabled; syncDom(); notifyHost('hive-privacy-toggle', { enabled }); return status(); },
    status,
    destroy,
  };
  return window[KEY].status();
})`;
}

function buildHostPrivacyShowcaseBootstrapScript(payload = {}) {
  return `(${buildHostPrivacyShowcaseRuntimeSource()})(${JSON.stringify(payload || {})})`;
}

module.exports = {
  PRIVACY_EXEMPT_SELECTORS,
  PRIVACY_SHOWCASE_ITEMS,
  isPrivacyExemptElement,
  buildHostPrivacyShowcaseRuntimeSource,
  buildHostPrivacyShowcaseBootstrapScript,
};
