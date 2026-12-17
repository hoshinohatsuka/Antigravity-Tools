/**
 * @file 0-Flicker Categorized Model Picker + Dynamic Thinking Effort Slider (CDP Browser Bundle).
 * Ported & remediated from yuhaojie217/antigravity-community-kit (`theme/dist/renderer.js:1938-2613, 5002-6225`) under MIT License:
 * - Uses `.textContent` consistently across all DOM probes & renders
 * - Strict `try/finally` + 3,000 ms watchdog guarantees `data-agy-mp-capturing="1"` can never wedge native Radix popovers
 * - Coexists cleanly with `periodic-table-picker-runtime.cjs` (yields when periodic modal is open or long-press charging)
 * - Self-contained CSS (`#agy-mp-style`) aligned to `data-agy-community-theme` / `data-agy-ck-dark` / `data-agy-ck-motion`
 */

function installCommunityModelPicker(cfg) {
  const own = String(cfg?.owner || '');
  const stateKey = '__agyCommunityModelPickerV1';
  const prev = window[stateKey];
  if (prev && prev.owner && own && prev.owner !== own) return { conflict: true };
  if (prev && prev.owner === own) {
    return prev.update(cfg);
  }

  let enabled = Boolean(cfg?.enabled);
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const sigOpt = ac ? { signal: ac.signal } : undefined;
  const capOpt = ac ? { capture: true, signal: ac.signal } : true;

  const MODEL_NAME_RX = /\b(Gemini|Claude|GPT|Orchestrator|Opus|Sonnet|Flash|Neon|Carbon|Argon|Hydrogen)\b/i;
  const EFFORT_TAIL_RX = /^(.*?)\s+(Minimal|Low|Medium|High|X-?High|Ex\s*High|Extra\s*High|Max)\s*$/i;
  const EFFORT_WORD_RX = /^(Minimal|Low|Medium|High|X-?High|Ex\s*High|Extra\s*High|Max)$/i;
  const MP_EFFORT_STORE = 'agy-mp-effort-cache:v3';

  const AMP_BOLT_ICO =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' +
    '</svg>';
  const AMP_RESET_ICO =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>' +
    '</svg>';

  const MP_CSS = `
html[data-agy-ck-motion="off"] #agy-model-picker,
html[data-agy-ck-motion="off"] #agy-model-picker * {
  animation-duration: 0.001ms !important;
  transition-duration: 0.001ms !important;
}
html[data-agy-mp-capturing="1"] [role="menu"],
html[data-agy-mp-capturing="1"] [role="listbox"],
html[data-agy-mp-capturing="1"] [data-radix-menu-content],
html[data-agy-mp-capturing="1"] [data-floating-ui-portal] > *,
html:not(#_) .agy-native-model-stealth,
html:not(#_) [role="menu"].agy-native-model-stealth,
html:not(#_) [role="listbox"].agy-native-model-stealth {
  opacity: 0 !important;
  pointer-events: none !important;
  box-shadow: none !important;
  transition: none !important;
  animation: none !important;
}
#agy-model-picker {
  position: fixed;
  z-index: 9999996;
  width: 304px;
  max-width: calc(100vw - 16px);
  border-radius: 13px;
  background: var(--gs-pop-bg, #ffffff);
  border: 1px solid var(--gs-line, #dde5f0);
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.13), 0 2px 6px rgba(15, 23, 42, 0.04);
  color: var(--gs-ink, #1b1f24);
  font-size: 12.5px;
  display: none;
  flex-direction: column;
  overflow: hidden;
  user-select: none;
  pointer-events: auto !important;
}
body.theme-dark #agy-model-picker,
html.dark #agy-model-picker,
html[data-agy-ck-dark="1"] #agy-model-picker {
  background: var(--gs-pop-bg, #181f29);
  border-color: var(--gs-line, #2a3342);
  color: var(--gs-ink, #e8edf4);
  box-shadow: 0 16px 42px rgba(0, 0, 0, 0.54);
}
#agy-model-picker.open { display: flex; }
.amp-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
  border-bottom: 1px solid var(--gs-line-soft, #eef2f7);
}
.amp-tabs {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: var(--gs-side, #eef3fa);
  border-radius: 8px;
  padding: 2px;
  flex: 1;
}
body.theme-dark .amp-tabs,
html.dark .amp-tabs,
html[data-agy-ck-dark="1"] .amp-tabs {
  background: var(--gs-side, #212936);
}
.amp-tab-glider {
  position: absolute;
  top: 2px;
  left: 2px;
  width: calc(50% - 2px);
  height: calc(100% - 4px);
  border-radius: 6px;
  background: var(--gs-pop-bg, #ffffff);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}
body.theme-dark .amp-tab-glider,
html.dark .amp-tab-glider,
html[data-agy-ck-dark="1"] .amp-tab-glider {
  background: var(--gs-pop-bg, #2b3545);
}
.amp-tabs[data-tab="other"] .amp-tab-glider { transform: translateX(100%); }
.amp-tab {
  position: relative;
  z-index: 1;
  border: none;
  background: transparent;
  color: var(--gs-ink-2, #525d6d);
  font-size: 12px;
  font-weight: 600;
  padding: 4px 6px;
  border-radius: 6px;
  cursor: pointer;
  text-align: center;
  transition: color 0.12s ease;
}
.amp-tab.active { color: var(--gs-ink, #1b1f24); font-weight: 700; }
body.theme-dark .amp-tab.active,
html.dark .amp-tab.active,
html[data-agy-ck-dark="1"] .amp-tab.active { color: var(--gs-ink, #edf0f7); }
.amp-raw-btn {
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  color: var(--gs-ink-3, #8c96a6);
  border-radius: 6px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color 0.12s ease, color 0.12s ease;
}
.amp-raw-btn:hover { background: var(--gs-side-hover, rgba(26, 115, 232, 0.08)); color: var(--gs-ink, #1b1f24); }
.amp-list {
  padding: 5px 6px;
  max-height: 276px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.amp-hairline { height: 1px; margin: 4px 8px; background: var(--gs-line-soft, #eef2f7); }
.amp-row {
  width: 100%;
  border: none;
  background: transparent;
  color: var(--gs-ink, #1b1f24);
  padding: 6.5px 9px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.10s ease;
}
body.theme-dark .amp-row,
html.dark .amp-row,
html[data-agy-ck-dark="1"] .amp-row { color: var(--gs-ink, #e8edf4); }
.amp-row:hover { background: var(--gs-side-hover, rgba(26, 115, 232, 0.08)); }
.amp-row.active { background: var(--gs-row-selected, #dfebfc); color: var(--gs-accent-strong, #124eb3); }
.amp-row.leaving { opacity: 0.56; }
.amp-row.leaving:hover, .amp-row.leaving.active { opacity: 0.95; }
.amp-name { font-weight: 500; font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.amp-row.active .amp-name { font-weight: 600; }
.amp-row-r { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.amp-eff-txt { font-size: 11px; font-weight: 500; color: var(--gs-ink-3, #7c8798); }
.amp-row.active .amp-eff-txt { color: var(--gs-accent, #1a73e8); font-weight: 600; }
.amp-check { color: var(--gs-accent, #1a73e8); font-weight: 700; font-size: 12px; width: 12px; text-align: center; }
.amp-effort-box {
  padding: 11px 14px 13px;
  border-top: 1px solid var(--gs-line-soft, #eef2f7);
  background: var(--gs-pop-bg, #ffffff);
}
body.theme-dark .amp-effort-box,
html.dark .amp-effort-box,
html[data-agy-ck-dark="1"] .amp-effort-box {
  background: var(--gs-pop-bg, #181f29);
  border-top-color: var(--gs-line, #2a3342);
}
.amp-effort-box.is-hidden { display: none; }
.amp-cx-top { display: grid; grid-template-columns: 26px 1fr 26px; align-items: start; margin-bottom: 11px; }
.amp-cx-iconbtn {
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  color: var(--gs-ink-3, #7c8798);
  border-radius: 7px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  transition: background-color 0.12s ease, color 0.12s ease;
}
.amp-cx-iconbtn:hover { background: var(--gs-side-hover, rgba(26, 115, 232, 0.08)); color: var(--gs-ink, #1b1f24); }
.amp-cx-center { text-align: center; line-height: 1.25; min-width: 0; }
.amp-cx-big { font-size: 16.5px; font-weight: 700; color: var(--gs-accent, #1a73e8); letter-spacing: 0.01em; }
.amp-cx-model { margin-top: 2px; font-size: 11.5px; font-weight: 500; color: var(--gs-ink-3, #707a8a); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.amp-cx-pill-track {
  --amp-r: 0.5;
  position: relative;
  height: 26px;
  border-radius: 999px;
  background: var(--gs-side, #e6e9ef);
  cursor: pointer;
  touch-action: none;
  overflow: visible;
}
body.theme-dark .amp-cx-pill-track,
html.dark .amp-cx-pill-track,
html[data-agy-ck-dark="1"] .amp-cx-pill-track { background: #272f3b; }
.amp-cx-pill-fill {
  position: absolute;
  left: 0; top: 0; bottom: 0;
  width: calc(26px + (100% - 26px) * var(--amp-r));
  border-radius: 999px;
  background: var(--gs-accent, #1a73e8);
  transition: width 0.18s cubic-bezier(0.22, 1.14, 0.36, 1);
  pointer-events: none;
}
.amp-cx-pill-dot {
  position: absolute;
  top: 50%;
  width: 4.5px; height: 4.5px;
  border-radius: 50%;
  background: rgba(110, 120, 136, 0.48);
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 2;
}
.amp-cx-pill-dot.passed { background: rgba(255, 255, 255, 0.48); }
.amp-cx-pill-thumb {
  position: absolute;
  top: 1px;
  left: calc(13px + (100% - 26px) * var(--amp-r));
  width: 24px; height: 24px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.24), 0 0 0 1px rgba(15, 23, 42, 0.05);
  transform: translateX(-50%);
  transition: left 0.18s cubic-bezier(0.22, 1.14, 0.36, 1), transform 0.12s ease;
  pointer-events: none;
  z-index: 3;
}
.amp-cx-pill-track.dragging .amp-cx-pill-fill,
.amp-cx-pill-track.dragging .amp-cx-pill-thumb { transition: none; }
.amp-cx-pill-track.dragging .amp-cx-pill-thumb { transform: translateX(-50%) scale(1.06); }
html[data-agy-community-theme="google"] .amp-cx-pill-fill { background: linear-gradient(90deg, #4285F4 0%, #34A853 38%, #FBBC04 72%, #EA4335 100%); }
html[data-agy-community-theme="nebula"] .amp-cx-pill-fill { background: linear-gradient(90deg, #5232BE 0%, #7C5CE6 42%, #B48CFF 76%, #E8C56B 100%); }
html[data-agy-community-theme="kanagawa"] .amp-cx-pill-fill { background: linear-gradient(90deg, #16324F 0%, #24527A 58%, #3B739A 100%); }
html[data-agy-community-theme="claude"] .amp-cx-pill-fill { background: linear-gradient(90deg, #C15F3C 0%, #D97757 58%, #E08A6B 100%); }
html[data-agy-community-theme="bauhaus"] .amp-cx-pill-track { border-radius: 4px; background: #EBE7DD; border: 2px solid #1E1E1E; box-shadow: 2px 2px 0 #1E1E1E; }
html[data-agy-community-theme="bauhaus"] .amp-cx-pill-fill { border-radius: 2px; background: linear-gradient(90deg, #1E56A0 0%, #1E56A0 42%, #E8B931 42%, #E8B931 74%, #D93829 74%, #D93829 100%); }
html[data-agy-community-theme="edgerunners"] .amp-cx-big { color: var(--er-y, #F2F400); }
html[data-agy-community-theme="edgerunners"] .amp-cx-pill-track { border-radius: 3px; background: #0D0E18; border: 1px solid rgba(0, 229, 255, 0.48); }
html[data-agy-community-theme="edgerunners"] .amp-cx-pill-fill { border-radius: 2px; background: linear-gradient(90deg, var(--er-c, #00E5FF) 0%, var(--er-y, #F2F400) 100%); }
.amp-sub-pills { display: flex; flex-direction: column; gap: 2px; max-height: 186px; overflow-y: auto; }
.amp-sub-pill {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  border: 1px solid transparent;
  background: transparent;
  color: var(--gs-ink, #1b1f24);
  font-size: 12px;
  font-weight: 500;
  padding: 6px 10px;
  border-radius: 8px;
  cursor: pointer;
  text-align: left;
}
.amp-sub-pill:hover { background: var(--gs-side-hover, rgba(26, 115, 232, 0.08)); }
.amp-sub-pill.active {
  background: var(--gs-row-selected, rgba(26, 115, 232, 0.14));
  border-color: rgba(26, 115, 232, 0.28);
  color: var(--gs-accent-strong, #124eb3);
  font-weight: 600;
}
body.theme-dark .amp-sub-pill,
html.dark .amp-sub-pill,
html[data-agy-ck-dark="1"] .amp-sub-pill { color: #e6edf3; }
body.theme-dark .amp-sub-pill.active,
html.dark .amp-sub-pill.active,
html[data-agy-ck-dark="1"] .amp-sub-pill.active { color: #93c5fd; }
`;

  function loadPersistedEffortCache() {
    const out = Object.create(null);
    try {
      const raw = localStorage.getItem(MP_EFFORT_STORE);
      if (!raw) return out;
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') {
        Object.keys(obj).forEach((k) => {
          if (Array.isArray(obj[k]) && obj[k].length >= 2) out[k] = obj[k];
        });
      }
    } catch {}
    return out;
  }

  function savePersistedEffortCache(cache) {
    try { localStorage.setItem(MP_EFFORT_STORE, JSON.stringify(cache)); } catch {}
  }

  const mpState = {
    open: false,
    tab: 'gemini',
    items: [],
    usageEl: null,
    nativeRoot: null,
    focusedName: '',
    orchSubBase: '',
    rawBypassUntil: 0,
    busySwitching: false,
    suppressAutoProbe: false,
    probingModel: '',
    pendingSwitch: null,
    effortCache: loadPersistedEffortCache(),
    captureTimer: 0,
    stealthWatchdogTimer: 0,
    captureObs: null,
    composerObs: null,
    unsubSharedObs: null,
  };

  function ensureStyle() {
    if (!enabled) return;
    if (document.getElementById('agy-mp-style')) return;
    const st = document.createElement('style');
    st.id = 'agy-mp-style';
    st.setAttribute('data-agy-tools-ui', '1');
    st.textContent = MP_CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function isPeriodicConflictActive(anchorBtn) {
    if (document.getElementById('agy-pt-backdrop')) return true;
    const btn = anchorBtn || findModelTriggerInComposer();
    if (btn && btn.getAttribute('data-agy-pt-charging') === '1') return true;
    return false;
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function detectModelFamily(name) {
    const s = String(name || '');
    if (/^Orchestrator\b/i.test(s)) return 'orch';
    if (/\bClaude\b|Opus|Sonnet/i.test(s)) return 'claude';
    if (/\bGPT\b|\bo[134]\b/i.test(s)) return 'gpt';
    return 'gemini';
  }

  function shortEffortLabel(raw) {
    const s = String(raw || '').trim();
    if (/^Medium$/i.test(s)) return 'Med';
    if (/^Extra\s*High$/i.test(s)) return 'Ex High';
    if (/^Minimal$/i.test(s)) return 'Min';
    return s;
  }

  function displayEffortWord(raw) {
    const s = String(raw || '').trim();
    if (/^Minimal$/i.test(s)) return '极低';
    if (/^Low$/i.test(s)) return '低';
    if (/^Medium$/i.test(s)) return '中';
    if (/^High$/i.test(s)) return '高';
    if (/^XHigh$/i.test(s)) return 'XHigh';
    if (/^Ex\s*High$|^Extra\s*High$/i.test(s)) return '超高';
    if (/^Max$/i.test(s)) return '极限';
    return s;
  }

  function splitModelAndEffort(raw) {
    const s = String(raw || '').replace(/\s+/g, ' ').trim();
    const m = s.match(EFFORT_TAIL_RX);
    if (m) return { base: m[1].trim(), effort: m[2].trim() };
    return { base: s, effort: '' };
  }

  function findModelTriggerInComposer(composer) {
    const root = composer || document.querySelector('.surface-composer');
    if (!root) return null;
    const explicit = root.querySelector('[data-testid="model-selector-trigger"], [data-model-label]');
    if (explicit) return explicit;
    const buttons = root.querySelectorAll('button, [role="button"]');
    for (let i = 0; i < buttons.length; i++) {
      const b = buttons[i];
      if (b.id === 'agy-codex-ctx-btn') continue;
      const tid = b.getAttribute('data-testid') || '';
      if (/project|permission|voice|mic/i.test(tid)) continue;
      const txt = (b.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt.length >= 3 && txt.length <= 64 && MODEL_NAME_RX.test(txt)) return b;
    }
    return null;
  }

  function collectLeafTexts(el) {
    const out = [];
    if (!el) return out;
    const walk = (node) => {
      if (!node) return;
      if (node.nodeType === 3) {
        const t = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (t) out.push(t);
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (tag === 'SVG' || tag === 'STYLE' || tag === 'SCRIPT') return;
      let c = node.firstChild;
      while (c) {
        walk(c);
        c = c.nextSibling;
      }
    };
    walk(el);
    return out;
  }

  function getSpacedText(el) {
    return collectLeafTexts(el).join(' ').replace(/\s+/g, ' ').trim();
  }

  function isMainAppShell(el) {
    if (!el || el === document.body || el === document.documentElement) return true;
    if (el.id === 'root' || el.id === 'app') return true;
    if (el.querySelector?.('.surface-composer, [data-testid="title-menu-bar"], [data-testid="app-logo-menu-trigger"], [role="navigation"], main')) return true;
    const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    if (r && (r.width > 560 || r.height > Math.max(680, (window.innerHeight || 720) * 0.88))) return true;
    return false;
  }

  function getModelClickableRows(rootEl) {
    if (!rootEl) return [];
    const ariaItems = Array.from(rootEl.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"]'));
    if (ariaItems.length >= 2) return ariaItems;
    const btns = Array.from(rootEl.querySelectorAll('button')).filter((b) => {
      const t = (b.textContent || '').trim();
      return t.length >= 2 && t.length <= 120;
    });
    if (btns.length >= 2) return btns;
    const allDivs = Array.from(rootEl.querySelectorAll('div, li'));
    const rows = [];
    for (let i = 0; i < allDivs.length; i++) {
      const d = allDivs[i];
      const t = (d.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t || t.length > 100) continue;
      if (!MODEL_NAME_RX.test(t) && !/查看用量统计|View\s*Usage/i.test(t)) continue;
      const childMatches = Array.from(d.children).filter((c) => MODEL_NAME_RX.test(c.textContent || '')).length;
      if (childMatches >= 2) continue;
      const hasChildDivWithModel = Array.from(d.querySelectorAll('div')).some(
        (sub) => sub !== d && (sub.textContent || '').trim().length >= 6 && MODEL_NAME_RX.test(sub.textContent || '') && sub.getBoundingClientRect().height >= 26
      );
      if (hasChildDivWithModel) continue;
      const rect = d.getBoundingClientRect();
      if (rect.height >= 24 && rect.height <= 64 && rect.width >= 120) rows.push(d);
    }
    return rows;
  }

  function isModelPopupContainer(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.id === 'agy-model-picker' || el.id === 'agy-pt-backdrop' || el.closest('#agy-model-picker, #agy-pt-backdrop, .surface-composer, [role="navigation"]')) return false;
    if (isMainAppShell(el)) return false;
    const txt = getSpacedText(el);
    if (txt.length < 18 || txt.length > 3000) return false;
    const rows = getModelClickableRows(el);
    let hits = 0;
    for (let i = 0; i < rows.length; i++) {
      if (MODEL_NAME_RX.test(getSpacedText(rows[i]))) hits++;
    }
    return hits >= 2;
  }

  function getStealthTargetRoot(el) {
    if (!el) return null;
    const popper = el.closest('[data-radix-popper-content-wrapper], [data-floating-ui-portal]');
    if (popper && popper !== document.body && !isMainAppShell(popper)) return popper;
    let cur = el;
    while (cur.parentElement && cur.parentElement !== document.body && !isMainAppShell(cur.parentElement)) {
      cur = cur.parentElement;
    }
    return cur;
  }

  function armStealthCapture() {
    document.documentElement.setAttribute('data-agy-mp-capturing', '1');
    if (mpState.stealthWatchdogTimer) window.clearTimeout(mpState.stealthWatchdogTimer);
    mpState.stealthWatchdogTimer = window.setTimeout(() => {
      mpState.stealthWatchdogTimer = 0;
      document.documentElement.removeAttribute('data-agy-mp-capturing');
    }, 3000);
  }

  function releaseStealthCapture() {
    if (mpState.stealthWatchdogTimer) {
      window.clearTimeout(mpState.stealthWatchdogTimer);
      mpState.stealthWatchdogTimer = 0;
    }
    document.documentElement.removeAttribute('data-agy-mp-capturing');
  }

  function markStealth(el) {
    if (!el || el.id === 'agy-model-picker' || isMainAppShell(el)) return;
    el.classList.add('agy-native-model-stealth');
    const root = getStealthTargetRoot(el);
    if (root && root !== document.body && root.id !== 'agy-model-picker' && !isMainAppShell(root)) {
      root.classList.add('agy-native-model-stealth');
    }
  }

  function clearAllStealth() {
    releaseStealthCapture();
    document.querySelectorAll('.agy-native-model-stealth').forEach((el) => {
      el.classList.remove('agy-native-model-stealth');
    });
  }

  function findNativeModelRoot() {
    const candidates = document.querySelectorAll(
      '[data-radix-popper-content-wrapper], [role="menu"], [role="listbox"], [data-radix-menu-content], [role="dialog"], [data-floating-ui-portal], body > div'
    );
    for (let i = candidates.length - 1; i >= 0; i--) {
      const c = candidates[i];
      if (isModelPopupContainer(c)) return c;
    }
    return null;
  }

  function parseNativeModelMenu(menuEl, triggerText) {
    const rows = getModelClickableRows(menuEl);
    const items = [];
    const seenNames = new Set();
    let usageEl = null;
    const trigClean = (triggerText || '').replace(/\s+/g, ' ').trim();

    for (let i = 0; i < rows.length; i++) {
      const el = rows[i];
      const parts = collectLeafTexts(el).filter((p) => !/^[✓✔>›ⓘ•·]$/.test(p));
      if (!parts.length) continue;
      const rawSpaced = parts.join(' ');
      if (/查看用量统计|用量统计|View\s*Usage/i.test(rawSpaced)) {
        usageEl = el;
        continue;
      }
      if (!MODEL_NAME_RX.test(rawSpaced)) continue;

      const isLeaving = parts.some((p) => /Leaving\s*Soon|即将下线|即将停用/i.test(p));
      const coreParts = parts.filter((p) => !/^(New|Leaving\s*Soon|即将下线|即将停用|Notice|Hint|提示)$/i.test(p));
      if (!coreParts.length) continue;

      let baseName = coreParts[0];
      let effortLabel = '';
      let subLabel = '';
      let hasSubmenu = false;
      const fam = detectModelFamily(baseName);

      if (fam === 'orch') {
        baseName = 'Orchestrator';
        subLabel = coreParts.slice(1).join(' ').trim() || coreParts[0].replace(/^Orchestrator\s*/i, '').trim();
        hasSubmenu = true;
      } else if (coreParts.length >= 2 && EFFORT_WORD_RX.test(coreParts[coreParts.length - 1])) {
        effortLabel = coreParts[coreParts.length - 1];
        baseName = coreParts.slice(0, -1).join(' ').trim();
        hasSubmenu = true;
      } else {
        const joined = coreParts.join(' ');
        const em = joined.match(EFFORT_TAIL_RX);
        if (em) {
          baseName = em[1].trim();
          effortLabel = em[2].trim();
          hasSubmenu = true;
        } else {
          baseName = joined;
          const parenM = joined.match(/\((Minimal|Low|Medium|High|XHigh|Ex\s*High|Extra\s*High|Max)\)/i);
          if (parenM) effortLabel = parenM[1].trim();
          hasSubmenu = el.getAttribute('aria-haspopup') === 'menu' || !!el.querySelector('svg.lucide-chevron-right');
        }
      }

      const dedupeKey = baseName.toLowerCase();
      if (!baseName || seenNames.has(dedupeKey)) continue;
      seenNames.add(dedupeKey);

      const isSelected =
        el.getAttribute('aria-checked') === 'true' ||
        el.getAttribute('data-state') === 'checked' ||
        !!el.querySelector('svg.lucide-check') ||
        (trigClean && trigClean.toLowerCase().startsWith(baseName.toLowerCase()));

      items.push({
        el,
        baseName,
        family: fam,
        tab: (fam === 'gemini' || fam === 'orch') ? 'gemini' : 'other',
        effortLabel,
        subLabel,
        hasSubmenu,
        isLeaving,
        isSelected,
      });
    }
    return { items, usageEl };
  }

  function dispatchRadixClick(el) {
    if (!el) return;
    try {
      const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 10, top: 10, width: 40, height: 24 };
      const cx = Math.round(r.left + r.width * 0.5);
      const cy = Math.round(r.top + r.height * 0.5);
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, buttons: 1, pointerType: 'mouse', isPrimary: true, clientX: cx, clientY: cy }));
      el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: cx, clientY: cy }));
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, buttons: 0, pointerType: 'mouse', isPrimary: true, clientX: cx, clientY: cy }));
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0, buttons: 0, clientX: cx, clientY: cy }));
      el.click();
    } catch {
      try { el.click(); } catch {}
    }
  }

  function waitMs(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function findVisibleSubmenuOptions(excludeRoots, mode) {
    const isOrch = mode === 'orch' || mode === true;
    const effortOnly = mode === 'effort';
    const excludes = Array.isArray(excludeRoots) ? excludeRoots.filter(Boolean) : (excludeRoots ? [excludeRoots] : []);
    const pools = document.querySelectorAll(
      '[role="menu"], [data-radix-menu-content], [role="listbox"], [data-radix-popper-content-wrapper], [data-floating-ui-portal] > div, body > div'
    );
    const maxW = isOrch ? 480 : 380;
    const maxH = isOrch ? 580 : 460;
    for (let i = pools.length - 1; i >= 0; i--) {
      const p = pools[i];
      if (!p || p.id === 'agy-model-picker' || p.id === 'agy-pt-backdrop' || p.closest('#agy-model-picker, #agy-pt-backdrop')) continue;
      if (isMainAppShell(p)) continue;
      let skip = false;
      for (let eIdx = 0; eIdx < excludes.length; eIdx++) {
        const ex = excludes[eIdx];
        if (p === ex || p.contains(ex)) {
          skip = true;
          break;
        }
      }
      if (skip) continue;

      const rc = p.getBoundingClientRect();
      if (rc.width < 50 || rc.width > maxW || rc.height < 40 || rc.height > maxH) continue;
      const rawTxt = getSpacedText(p);
      if (!rawTxt || rawTxt.length > (isOrch ? 1800 : 600)) continue;
      if (/模型选择|查看用量统计|View\s*Usage/i.test(rawTxt)) continue;

      const looksEffort = !isOrch && (/Thinking\s*effort|思考强度/i.test(rawTxt) || (/\bLow\b/i.test(rawTxt) && /\bHigh\b/i.test(rawTxt)));
      let candEls = Array.from(p.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], button'));
      if (candEls.length < 2) {
        candEls = Array.from(p.querySelectorAll('div, li')).filter((d) => {
          if (d.children.length > 4) return false;
          const t = getSpacedText(d).replace(/[✓✔ⓘ>›]/g, '').trim();
          if (!t || t.length > (isOrch ? 80 : 48) || /^Thinking\s*effort$|^思考强度$/i.test(t)) return false;
          const dr = d.getBoundingClientRect();
          return dr.height >= 18 && dr.height <= 64 && (isOrch || EFFORT_WORD_RX.test(t) || (!effortOnly && MODEL_NAME_RX.test(t)));
        });
      }

      const opts = [];
      const seen = new Set();
      for (let j = 0; j < candEls.length; j++) {
        const el = candEls[j];
        const parts = collectLeafTexts(el).filter(
          (pt) => !/^[✓✔>›ⓘ•·]$/.test(pt) && !/^(New|Leaving\s*Soon|即将下线|即将停用|Notice|Hint|提示)$/i.test(pt)
        );
        const lbl = parts.join(' ').replace(/\s+/g, ' ').trim();
        if (!lbl || lbl.length > (isOrch ? 80 : 48) || /^Thinking\s*effort$|^思考强度$/i.test(lbl)) continue;
        const isEff = EFFORT_WORD_RX.test(lbl);
        const isMod = MODEL_NAME_RX.test(lbl);
        if (effortOnly) {
          if (!isEff) continue;
        } else if (!isOrch && !isEff && !isMod) {
          continue;
        }
        const k = lbl.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        const sp = isOrch ? splitModelAndEffort(lbl) : { base: lbl, effort: '' };
        const hasNestedSub = isOrch && (el.getAttribute('aria-haspopup') === 'menu' || !!el.querySelector('svg.lucide-chevron-right') || !!sp.effort);
        opts.push({
          label: lbl,
          base: sp.base,
          effort: sp.effort,
          hasNestedSub,
          short: shortEffortLabel(lbl),
          el,
          isEffort: isOrch ? false : isEff,
        });
      }
      if (effortOnly) {
        if (opts.length >= 2 && opts.every((o) => o.isEffort)) {
          markStealth(p);
          return { root: p, opts, isEffort: true };
        }
      } else if (opts.length >= 2 && (isOrch || looksEffort || opts.every((o) => o.isEffort || MODEL_NAME_RX.test(o.label)))) {
        markStealth(p);
        return { root: p, opts, isEffort: isOrch ? false : (opts.every((o) => o.isEffort) || looksEffort) };
      }
    }
    return null;
  }

  function waitForDomMatch(finder, timeoutMs, retryStepFn) {
    return new Promise((resolve) => {
      const first = finder();
      if (first) { resolve(first); return; }
      let done = false;
      let obs = null;
      let timer = 0;
      let retryTimer = 0;
      let step = 0;
      const finish = (val) => {
        if (done) return;
        done = true;
        if (obs) try { obs.disconnect(); } catch {}
        if (timer) window.clearTimeout(timer);
        if (retryTimer) window.clearInterval(retryTimer);
        resolve(val || null);
      };
      if (typeof MutationObserver !== 'undefined' && document.body) {
        obs = new MutationObserver(() => {
          const hit = finder();
          if (hit) finish(hit);
        });
        obs.observe(document.body, { childList: true, subtree: true });
      }
      if (retryStepFn) {
        retryTimer = window.setInterval(() => {
          step += 1;
          const hit = finder();
          if (hit) { finish(hit); return; }
          retryStepFn(step);
        }, 36);
      }
      timer = window.setTimeout(() => finish(finder()), timeoutMs);
    });
  }

  async function ensureStealthNativeMenuOpen() {
    if (!enabled || isPeriodicConflictActive()) return null;
    let root = findNativeModelRoot();
    if (root) {
      markStealth(root);
      mpState.nativeRoot = root;
      return root;
    }
    const trig = findModelTriggerInComposer();
    if (!trig) return null;
    armStealthCapture();
    try {
      mpState.rawBypassUntil = Date.now() + 450;
      dispatchRadixClick(trig);
      root = await waitForDomMatch(() => findNativeModelRoot(), 260);
      if (root) {
        markStealth(root);
        mpState.nativeRoot = root;
      }
      return root;
    } finally {
      releaseStealthCapture();
    }
  }

  async function hoverElementForSubmenu(rowEl, excludeRoots, isOrch) {
    if (!rowEl || !enabled) return null;
    const trigEl =
      rowEl.closest('[role="menuitem"][aria-haspopup="menu"]') ||
      rowEl.closest('[aria-haspopup="menu"]') ||
      rowEl.closest('[role="menuitem"]') ||
      rowEl.querySelector('[aria-haspopup="menu"]') ||
      rowEl;

    const isNested3 = Array.isArray(excludeRoots) && excludeRoots.length >= 2;
    if (isNested3) {
      await waitMs(18);
      if (!document.contains(trigEl)) return null;
    }

    const r = trigEl.getBoundingClientRect();
    const cx = Math.round(r.left + Math.max(12, r.width * 0.65));
    const cy = Math.round(r.top + Math.max(8, r.height * 0.5));

    armStealthCapture();
    try {
      const pOpts = { bubbles: true, cancelable: true, pointerType: 'mouse', isPrimary: true, clientX: cx, clientY: cy };
      const mOpts = { bubbles: true, cancelable: true, clientX: cx, clientY: cy };
      const fireHover = (dx) => {
        try { trigEl.focus({ preventScroll: true }); } catch {}
        trigEl.dispatchEvent(new PointerEvent('pointerover', { ...pOpts, clientX: cx + dx }));
        trigEl.dispatchEvent(new PointerEvent('pointerenter', { ...pOpts, bubbles: false, clientX: cx + dx }));
        trigEl.dispatchEvent(new PointerEvent('pointermove', { ...pOpts, clientX: cx + dx }));
        trigEl.dispatchEvent(new MouseEvent('mouseover', { ...mOpts, clientX: cx + dx }));
        trigEl.dispatchEvent(new MouseEvent('mousemove', { ...mOpts, clientX: cx + dx }));
      };
      const fireRight = () => {
        try { trigEl.focus({ preventScroll: true }); } catch {}
        trigEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true, cancelable: true }));
      };

      fireHover(0);
      fireRight();

      return await waitForDomMatch(
        () => (document.contains(trigEl) ? findVisibleSubmenuOptions(excludeRoots, isOrch) : null),
        isNested3 ? 360 : 280,
        (step) => {
          if (!document.contains(trigEl)) return;
          if (step === 1 || step === 3) fireHover(step + 1);
          if (step === 2 || step === 5) fireRight();
          if (step === 6 && trigEl.getAttribute('aria-haspopup') === 'menu') {
            try { trigEl.focus({ preventScroll: true }); } catch {}
            trigEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
          }
        }
      );
    } finally {
      releaseStealthCapture();
    }
  }

  async function openSubmenuForModel(mainRoot, modelBaseName) {
    const parsed = parseNativeModelMenu(mainRoot, '');
    const row = parsed.items.find((x) => x.baseName.toLowerCase() === modelBaseName.toLowerCase());
    if (!row || !row.el) return null;
    const isOrch = row.family === 'orch' || /^Orchestrator\b/i.test(modelBaseName);
    return hoverElementForSubmenu(row.el, [mainRoot], isOrch ? 'orch' : 'effort');
  }

  async function probeModelOptionsLive(modelBaseName) {
    if (!enabled || !modelBaseName || mpState.suppressAutoProbe || mpState.probingModel === modelBaseName) return;
    const item = mpState.items.find((x) => x.baseName.toLowerCase() === modelBaseName.toLowerCase());
    if (!item || !item.hasSubmenu) return;
    if (mpState.effortCache[modelBaseName] && mpState.effortCache[modelBaseName].length >= 2) return;

    mpState.probingModel = modelBaseName;
    try {
      const mainRoot = await ensureStealthNativeMenuOpen();
      if (!mainRoot) return;
      const sub = await openSubmenuForModel(mainRoot, modelBaseName);
      if (sub && sub.opts.length >= 2) {
        mpState.effortCache[modelBaseName] = sub.opts.map((o) => ({
          label: o.label,
          base: o.base || o.label,
          effort: o.effort || '',
          hasNestedSub: !!o.hasNestedSub,
          short: o.short,
          isEffort: o.isEffort,
        }));
        savePersistedEffortCache(mpState.effortCache);
        if (mpState.open && mpState.focusedName.toLowerCase() === modelBaseName.toLowerCase()) {
          renderModelPickerBody();
        }
      }
    } finally {
      releaseStealthCapture();
      if (mpState.probingModel === modelBaseName) mpState.probingModel = '';
    }
  }

  async function probeOrchSubEffortLive(orchName, subBase) {
    const cacheKey = orchName + '::' + subBase;
    if (!enabled || !subBase || mpState.suppressAutoProbe || mpState.probingModel === cacheKey) return;
    if (mpState.effortCache[cacheKey] && mpState.effortCache[cacheKey].length >= 2) return;

    mpState.probingModel = cacheKey;
    try {
      const mainRoot = await ensureStealthNativeMenuOpen();
      if (!mainRoot) return;
      const sub2 = await openSubmenuForModel(mainRoot, orchName);
      if (!sub2) return;
      const row2 = sub2.opts.find((o) => (o.base || o.label).toLowerCase() === subBase.toLowerCase() || o.label.toLowerCase() === subBase.toLowerCase());
      if (!row2 || !row2.el) return;
      const sub3 = await hoverElementForSubmenu(row2.el, [mainRoot, sub2.root], 'effort');
      if (sub3 && sub3.opts.length >= 2) {
        mpState.effortCache[cacheKey] = sub3.opts.map((o) => ({
          label: o.label,
          short: o.short,
          isEffort: true,
        }));
        savePersistedEffortCache(mpState.effortCache);
        if (mpState.open && mpState.focusedName.toLowerCase() === orchName.toLowerCase()) {
          renderModelPickerBody();
        }
      }
    } finally {
      releaseStealthCapture();
      if (mpState.probingModel === cacheKey) mpState.probingModel = '';
    }
  }

  function applyOptimisticSelection(modelBaseName, nextEffortOrSub, isOrchSub) {
    for (let i = 0; i < mpState.items.length; i++) {
      const it = mpState.items[i];
      it.isSelected = it.baseName.toLowerCase() === modelBaseName.toLowerCase();
      if (it.isSelected && nextEffortOrSub) {
        if (isOrchSub || it.family === 'orch') it.subLabel = nextEffortOrSub;
        else it.effortLabel = nextEffortOrSub;
      }
    }
    const pop = document.getElementById('agy-model-picker');
    if (pop) {
      pop.querySelectorAll('.amp-row').forEach((row) => {
        const m = (row.getAttribute('data-model') || '').toLowerCase();
        const it = mpState.items.find((x) => x.baseName.toLowerCase() === m);
        if (!it) return;
        const chk = row.querySelector('.amp-check');
        if (chk) chk.textContent = it.isSelected ? '✓' : '';
        const eff = row.querySelector('.amp-eff-txt');
        const txt = it.subLabel || it.effortLabel || '';
        if (eff && txt) eff.textContent = txt;
      });
    }
  }

  async function flushPendingSwitch() {
    const next = mpState.pendingSwitch;
    if (!next) return;
    mpState.pendingSwitch = null;
    if (next.type === 'orch3') {
      await triggerOrchSubEffortSelection(next.orchName, next.subBase, next.targetEffort);
    } else if (next.type === 'sub2') {
      await triggerSubOptionSelection(next.modelBaseName, next.targetLabel);
    }
  }

  async function triggerOrchSubEffortSelection(orchName, subBase, targetEffort) {
    applyOptimisticSelection(orchName, subBase + ' ' + targetEffort, true);
    if (mpState.busySwitching) {
      mpState.pendingSwitch = { type: 'orch3', orchName, subBase, targetEffort };
      return;
    }
    mpState.busySwitching = true;
    try {
      const mainRoot = await ensureStealthNativeMenuOpen();
      if (!mainRoot) return;
      const sub2 = await openSubmenuForModel(mainRoot, orchName);
      if (!sub2) return;
      const row2 = sub2.opts.find((o) => (o.base || o.label).toLowerCase() === subBase.toLowerCase() || o.label.toLowerCase() === subBase.toLowerCase());
      if (!row2 || !row2.el) return;
      const sub3 = await hoverElementForSubmenu(row2.el, [mainRoot, sub2.root], 'effort');
      if (!sub3) return;
      const cacheKey = orchName + '::' + subBase;
      mpState.effortCache[cacheKey] = sub3.opts.map((o) => ({ label: o.label, short: o.short, isEffort: true }));
      savePersistedEffortCache(mpState.effortCache);
      const match3 = sub3.opts.find((o) => o.label.toLowerCase() === targetEffort.toLowerCase());
      if (match3 && match3.el) {
        dispatchRadixClick(match3.el);
        applyOptimisticSelection(orchName, subBase + ' ' + match3.label, true);
        window.setTimeout(() => enhanceModelTriggerButton(), 50);
      }
    } finally {
      releaseStealthCapture();
      mpState.busySwitching = false;
      void flushPendingSwitch();
    }
  }

  async function triggerSubOptionSelection(modelBaseName, targetLabel) {
    applyOptimisticSelection(modelBaseName, targetLabel, false);
    if (mpState.busySwitching) {
      mpState.pendingSwitch = { type: 'sub2', modelBaseName, targetLabel };
      return;
    }
    mpState.busySwitching = true;
    try {
      const mainRoot = await ensureStealthNativeMenuOpen();
      if (!mainRoot) return;
      const sub = await openSubmenuForModel(mainRoot, modelBaseName);
      if (!sub) return;
      mpState.effortCache[modelBaseName] = sub.opts.map((o) => ({
        label: o.label,
        base: o.base || o.label,
        effort: o.effort || '',
        hasNestedSub: !!o.hasNestedSub,
        short: o.short,
        isEffort: o.isEffort,
      }));
      savePersistedEffortCache(mpState.effortCache);
      const match = sub.opts.find((o) => o.label.toLowerCase() === targetLabel.toLowerCase() || (o.base && o.base.toLowerCase() === targetLabel.toLowerCase()));
      if (match && match.el) {
        dispatchRadixClick(match.el);
        applyOptimisticSelection(modelBaseName, match.label, false);
        if (mpState.items.some((x) => x.baseName.toLowerCase() === modelBaseName.toLowerCase() && x.family === 'orch')) {
          renderModelPickerBody();
        }
        window.setTimeout(() => enhanceModelTriggerButton(), 50);
      }
    } finally {
      releaseStealthCapture();
      mpState.busySwitching = false;
      void flushPendingSwitch();
    }
  }

  async function triggerModelSelection(item) {
    if (mpState.busySwitching) return;
    if (item.family === 'orch') {
      mpState.focusedName = item.baseName;
      renderModelPickerBody();
      if (!mpState.effortCache[item.baseName] || mpState.effortCache[item.baseName].length < 2) {
        void probeModelOptionsLive(item.baseName);
      }
      return;
    }
    mpState.busySwitching = true;
    mpState.suppressAutoProbe = true;
    try {
      mpState.focusedName = item.baseName;
      for (let i = 0; i < mpState.items.length; i++) {
        mpState.items[i].isSelected = mpState.items[i].baseName.toLowerCase() === item.baseName.toLowerCase();
      }
      renderModelPickerBody();

      const mainRoot = await ensureStealthNativeMenuOpen();
      if (!mainRoot) return;
      const parsed = parseNativeModelMenu(mainRoot, '');
      const live = parsed.items.find((x) => x.baseName.toLowerCase() === item.baseName.toLowerCase());
      if (live && live.el) {
        dispatchRadixClick(live.el);
      }
      window.setTimeout(() => enhanceModelTriggerButton(), 60);
    } finally {
      releaseStealthCapture();
      mpState.busySwitching = false;
    }
    window.setTimeout(() => {
      mpState.suppressAutoProbe = false;
      if (item.hasSubmenu && !mpState.effortCache[item.baseName] && mpState.open && mpState.focusedName.toLowerCase() === item.baseName.toLowerCase()) {
        void probeModelOptionsLive(item.baseName);
      }
    }, 110);
  }

  function stopCaptureWatch() {
    if (mpState.captureObs) {
      mpState.captureObs.disconnect();
      mpState.captureObs = null;
    }
    if (mpState.captureTimer) {
      window.clearTimeout(mpState.captureTimer);
      mpState.captureTimer = 0;
    }
    releaseStealthCapture();
  }

  function closeModelPicker(dismissNative) {
    stopCaptureWatch();
    mpState.open = false;
    const pop = document.getElementById('agy-model-picker');
    if (pop) pop.classList.remove('open');
    if (dismissNative) {
      const root = findNativeModelRoot();
      if (root) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      }
    }
    clearAllStealth();
  }

  function positionModelPicker(anchorBtn) {
    const pop = document.getElementById('agy-model-picker');
    const btn = anchorBtn || findModelTriggerInComposer();
    if (!pop || !btn || !pop.classList.contains('open')) return;
    const r = btn.getBoundingClientRect();
    const w = pop.offsetWidth || 320;
    const h = pop.offsetHeight || 390;
    const left = Math.max(10, Math.min((window.innerWidth || 1280) - w - 10, r.left));
    let top = r.top - h - 8;
    if (top < 12) top = Math.max(10, (window.innerHeight || 720) - h - 12);
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
  }

  function renderModelRowHtml(item) {
    const isFocused = item.baseName.toLowerCase() === (mpState.focusedName || '').toLowerCase();
    const rightTxt = item.subLabel || item.effortLabel || '';
    return (
      '<button type="button" class="amp-row' + (isFocused ? ' active' : '') + (item.isLeaving ? ' leaving' : '') + '" data-model="' + escHtml(item.baseName) + '">' +
        '<span class="amp-name">' + escHtml(item.baseName) + '</span>' +
        '<span class="amp-row-r">' +
          (rightTxt ? '<span class="amp-eff-txt">' + escHtml(rightTxt) + '</span>' : '') +
          '<span class="amp-check">' + (item.isSelected ? '✓' : '') + '</span>' +
        '</span>' +
      '</button>'
    );
  }

  function mountCodexEffortSlider(container, cached, curEffRaw, titleText, onCommit) {
    const n = cached.length;
    const curEff = String(curEffRaw || '').toLowerCase();
    let curIdx = cached.findIndex((o) => o.label.toLowerCase() === curEff);
    if (curIdx < 0) curIdx = Math.floor(n / 2);
    const ratio = n > 1 ? curIdx / (n - 1) : 1;

    const dotsHtml = cached.map((o, i) => {
      const r = n > 1 ? i / (n - 1) : 0;
      return '<span class="amp-cx-pill-dot' + (i < curIdx ? ' passed' : '') + '" data-eff-idx="' + i + '" data-eff-lbl="' + escHtml(o.label) + '" style="left:calc(13px + (100% - 26px) * ' + r.toFixed(4) + ')"></span>';
    }).join('');

    container.innerHTML =
      '<div class="amp-cx-top">' +
        '<button type="button" class="amp-cx-iconbtn" id="amp-cx-bolt" title="快速切至最低档">' + AMP_BOLT_ICO + '</button>' +
        '<div class="amp-cx-center">' +
          '<div class="amp-cx-big" id="amp-cx-big" data-eff-lbl="' + escHtml(cached[curIdx].label) + '">' + escHtml(displayEffortWord(cached[curIdx].label)) + '</div>' +
          '<div class="amp-cx-model">' + escHtml(titleText) + '</div>' +
        '</div>' +
        '<button type="button" class="amp-cx-iconbtn" id="amp-cx-reset" title="重置为均衡档">' + AMP_RESET_ICO + '</button>' +
      '</div>' +
      '<div class="amp-cx-pill-track" id="amp-cx-track" style="--amp-r:' + ratio.toFixed(4) + '">' +
        '<div class="amp-cx-pill-fill"></div>' +
        dotsHtml +
        '<div class="amp-cx-pill-thumb"></div>' +
      '</div>';

    const track = container.querySelector('#amp-cx-track');
    const bigEl = container.querySelector('#amp-cx-big');
    const dots = Array.from(container.querySelectorAll('.amp-cx-pill-dot'));
    let sliding = false;
    let lastIdx = curIdx;
    let cachedRect = null;
    let rafId = 0;
    let pendingR = ratio;
    let pendingIdx = curIdx;

    function ratioFromX(clientX) {
      const rc = cachedRect || track.getBoundingClientRect();
      const usable = Math.max(1, rc.width - 26);
      return Math.max(0, Math.min(1, (clientX - rc.left - 13) / usable));
    }
    function paintTrack(r, idx, forceText) {
      track.style.setProperty('--amp-r', r.toFixed(4));
      if (forceText || idx !== lastIdx) {
        dots.forEach((d, i) => d.classList.toggle('passed', i < idx));
        if (bigEl && cached[idx]) {
          bigEl.textContent = displayEffortWord(cached[idx].label);
          bigEl.setAttribute('data-eff-lbl', cached[idx].label);
        }
      }
    }
    function commitIdx(idx) {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      const snapR = n > 1 ? idx / (n - 1) : 1;
      paintTrack(snapR, idx, true);
      lastIdx = idx;
      const chosen = cached[idx];
      if (chosen) onCommit(chosen.label);
    }

    track?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      sliding = true;
      cachedRect = track.getBoundingClientRect();
      track.classList.add('dragging');
      try { track.setPointerCapture(e.pointerId); } catch {}
      const r = ratioFromX(e.clientX);
      const idx = Math.round(r * (n - 1));
      paintTrack(r, idx, true);
      lastIdx = idx;
    });
    track?.addEventListener('pointermove', (e) => {
      if (!sliding) return;
      pendingR = ratioFromX(e.clientX);
      pendingIdx = Math.round(pendingR * (n - 1));
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          if (!sliding) return;
          const changed = pendingIdx !== lastIdx;
          paintTrack(pendingR, pendingIdx, changed);
          if (changed) lastIdx = pendingIdx;
        });
      }
    });
    track?.addEventListener('pointerup', (e) => {
      if (!sliding) return;
      sliding = false;
      track.classList.remove('dragging');
      try { track.releasePointerCapture(e.pointerId); } catch {}
      const idx = Math.round(ratioFromX(e.clientX) * (n - 1));
      cachedRect = null;
      commitIdx(idx);
    });

    container.querySelector('#amp-cx-bolt')?.addEventListener('click', (e) => {
      e.stopPropagation();
      commitIdx(0);
    });
    container.querySelector('#amp-cx-reset')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const medIdx = cached.findIndex((o) => /^Medium$/i.test(o.label));
      commitIdx(medIdx >= 0 ? medIdx : Math.floor(n / 2));
    });
  }

  function renderEffortArea(pop, focused) {
    const box = pop.querySelector('.amp-effort-box');
    if (!box) return;
    if (!focused || !focused.hasSubmenu) {
      box.classList.add('is-hidden');
      box.innerHTML = '';
      return;
    }
    box.classList.remove('is-hidden');

    const cached = mpState.effortCache[focused.baseName];
    if (!cached || cached.length < 2) {
      box.innerHTML =
        '<div class="amp-cx-top">' +
          '<span></span>' +
          '<div class="amp-cx-center">' +
            '<div class="amp-cx-big">' + escHtml(displayEffortWord(focused.effortLabel || focused.subLabel || '…')) + '</div>' +
            '<div class="amp-cx-model">' + escHtml(focused.baseName) + '</div>' +
          '</div>' +
          '<span></span>' +
        '</div>' +
        '<div class="amp-cx-pill-track" style="--amp-r:0.5;opacity:0.45"><div class="amp-cx-pill-fill"></div><div class="amp-cx-pill-thumb"></div></div>';
      void probeModelOptionsLive(focused.baseName);
      return;
    }

    const allEffort = focused.family !== 'orch' && cached.every((o) => o.isEffort);
    if (!allEffort) {
      const curParsed = splitModelAndEffort(focused.subLabel || '');
      const curSubBase = (mpState.orchSubBase || curParsed.base || splitModelAndEffort(cached[0].label).base).trim();
      const curSubEffort = (curSubBase.toLowerCase() === curParsed.base.toLowerCase() && curParsed.effort)
        ? curParsed.effort
        : (splitModelAndEffort((cached.find((o) => splitModelAndEffort(o.label).base.toLowerCase() === curSubBase.toLowerCase()) || cached[0]).label).effort || 'Medium');

      box.innerHTML =
        '<div class="amp-cx-top" style="margin-bottom:6px">' +
          '<span></span>' +
          '<div class="amp-cx-center"><div class="amp-cx-model" style="margin-top:0">' + escHtml(focused.baseName) + ' 子模型</div></div>' +
          '<span></span>' +
        '</div>' +
        '<div class="amp-sub-pills">' +
          cached.map((o) => {
            const sp = splitModelAndEffort(o.label);
            const isCur = sp.base.toLowerCase() === curSubBase.toLowerCase();
            const showEff = isCur ? curSubEffort : sp.effort;
            return '<button type="button" class="amp-sub-pill' + (isCur ? ' active' : '') + '" data-sub-lbl="' + escHtml(o.label) + '" data-sub-base="' + escHtml(sp.base) + '"><span>' + escHtml(sp.base) + '</span><span style="opacity:0.78;font-size:11px">' + escHtml(showEff) + (isCur ? ' ✓' : '') + '</span></button>';
          }).join('') +
        '</div>' +
        '<div id="amp-orch-effort-slot" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--gs-line,rgba(128,128,128,0.16))"></div>';

      box.querySelectorAll('.amp-sub-pill').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const subBase = btn.getAttribute('data-sub-base') || '';
          const rawLbl = btn.getAttribute('data-sub-lbl') || '';
          mpState.orchSubBase = subBase;
          void triggerSubOptionSelection(focused.baseName, rawLbl).then(() => {
            const k = focused.baseName + '::' + subBase;
            if (!mpState.effortCache[k]) {
              window.setTimeout(() => {
                if (mpState.open && mpState.focusedName.toLowerCase() === focused.baseName.toLowerCase()) {
                  void probeOrchSubEffortLive(focused.baseName, subBase);
                }
              }, 120);
            }
          });
        });
      });

      const slot = box.querySelector('#amp-orch-effort-slot');
      const sub3Key = focused.baseName + '::' + curSubBase;
      const sub3Cached = mpState.effortCache[sub3Key] || mpState.effortCache[curSubBase];
      if (sub3Cached && sub3Cached.length >= 2) {
        mountCodexEffortSlider(slot, sub3Cached, curSubEffort, curSubBase, (chosenEffort) => {
          mpState.orchSubBase = curSubBase;
          void triggerOrchSubEffortSelection(focused.baseName, curSubBase, chosenEffort);
        });
        if (!mpState.effortCache[sub3Key]) void probeOrchSubEffortLive(focused.baseName, curSubBase);
      } else if (slot) {
        slot.innerHTML =
          '<div class="amp-cx-top">' +
            '<span></span>' +
            '<div class="amp-cx-center">' +
              '<div class="amp-cx-big">' + escHtml(displayEffortWord(curSubEffort || '…')) + '</div>' +
              '<div class="amp-cx-model">' + escHtml(curSubBase) + ' · 加载档位中</div>' +
            '</div>' +
            '<span></span>' +
          '</div>' +
          '<div class="amp-cx-pill-track" style="--amp-r:0.5;opacity:0.45"><div class="amp-cx-pill-fill"></div><div class="amp-cx-pill-thumb"></div></div>';
        void probeOrchSubEffortLive(focused.baseName, curSubBase);
      }
      return;
    }

    mountCodexEffortSlider(box, cached, focused.effortLabel, focused.baseName, (chosenEffort) => {
      if (chosenEffort.toLowerCase() !== (focused.effortLabel || '').toLowerCase()) {
        void triggerSubOptionSelection(focused.baseName, chosenEffort);
      }
    });
  }

  function renderModelPickerBody() {
    const pop = document.getElementById('agy-model-picker');
    if (!pop) return;

    const tabsEl = pop.querySelector('.amp-tabs');
    if (tabsEl) tabsEl.setAttribute('data-tab', mpState.tab);
    pop.querySelectorAll('.amp-tab').forEach((tb) => {
      tb.classList.toggle('active', tb.getAttribute('data-amp-tab') === mpState.tab);
    });

    const listEl = pop.querySelector('.amp-list');
    if (listEl) {
      const shown = mpState.items.filter((x) => x.tab === mpState.tab);
      const blocks = [];
      if (mpState.tab === 'gemini') {
        const mainGem = shown.filter((x) => x.family === 'gemini' && !x.isLeaving);
        const orch = shown.filter((x) => x.family === 'orch');
        const leaving = shown.filter((x) => x.family === 'gemini' && x.isLeaving);
        if (mainGem.length) blocks.push(mainGem.map(renderModelRowHtml).join(''));
        if (orch.length) blocks.push(orch.map(renderModelRowHtml).join(''));
        if (leaving.length) blocks.push(leaving.map(renderModelRowHtml).join(''));
      } else {
        const claudes = shown.filter((x) => x.family === 'claude');
        const others = shown.filter((x) => x.family !== 'claude');
        if (claudes.length) blocks.push(claudes.map(renderModelRowHtml).join(''));
        if (others.length) blocks.push(others.map(renderModelRowHtml).join(''));
      }
      listEl.innerHTML = blocks.join('<div class="amp-hairline"></div>');
      listEl.querySelectorAll('.amp-row').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const name = btn.getAttribute('data-model');
          const target = mpState.items.find((x) => x.baseName === name);
          if (!target) return;
          void triggerModelSelection(target);
        });
      });
    }

    const focused = mpState.items.find((x) => x.baseName.toLowerCase() === (mpState.focusedName || '').toLowerCase()) || mpState.items[0];
    renderEffortArea(pop, focused);
    if (mpState.open) positionModelPicker();
  }

  function ensureModelPickerPop() {
    ensureStyle();
    let pop = document.getElementById('agy-model-picker');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.id = 'agy-model-picker';
    pop.className = 'notranslate';
    pop.setAttribute('data-agy-tools-ui', '1');
    pop.innerHTML =
      '<div class="amp-head">' +
        '<div class="amp-tabs" data-tab="gemini">' +
          '<div class="amp-tab-glider"></div>' +
          '<button type="button" class="amp-tab active" data-amp-tab="gemini">Gemini</button>' +
          '<button type="button" class="amp-tab" data-amp-tab="other">其他模型</button>' +
        '</div>' +
        '<button type="button" class="amp-raw-btn" id="amp-raw-btn" title="临时切回原生菜单">' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="amp-list"></div>' +
      '<div class="amp-effort-box"></div>';
    document.body?.appendChild(pop);

    pop.addEventListener('pointerdown', (e) => e.stopPropagation());
    pop.addEventListener('mousedown', (e) => e.stopPropagation());

    pop.querySelectorAll('.amp-tab').forEach((tb) => {
      tb.addEventListener('click', (e) => {
        e.stopPropagation();
        const next = tb.getAttribute('data-amp-tab');
        if (next && next !== mpState.tab) {
          mpState.tab = next;
          renderModelPickerBody();
        }
      });
    });

    pop.querySelector('#amp-raw-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      mpState.rawBypassUntil = Date.now() + 2000;
      const hadNative = !!findNativeModelRoot();
      closeModelPicker(false);
      if (!hadNative) {
        const trig = findModelTriggerInComposer();
        if (trig) dispatchRadixClick(trig);
      }
    });

    return pop;
  }

  function attachModelPickerFromRoot(menuRoot, anchorBtn) {
    if (!menuRoot || !enabled || isPeriodicConflictActive(anchorBtn)) {
      stopCaptureWatch();
      return false;
    }
    markStealth(menuRoot);
    const parsed = parseNativeModelMenu(menuRoot, anchorBtn ? anchorBtn.textContent : '');
    if (!parsed.items.length) return false;

    stopCaptureWatch();
    mpState.nativeRoot = menuRoot;
    mpState.items = parsed.items;
    mpState.usageEl = parsed.usageEl;
    const sel = parsed.items.find((x) => x.isSelected) || parsed.items[0];
    mpState.focusedName = sel.baseName;
    mpState.tab = sel.tab;
    mpState.open = true;

    const pop = ensureModelPickerPop();
    renderModelPickerBody();
    pop.classList.add('open');
    positionModelPicker(anchorBtn);

    void probeModelOptionsLive(sel.baseName);
    return true;
  }

  function armZeroFrameModelCapture(anchorBtn) {
    if (!enabled || Date.now() < mpState.rawBypassUntil || isPeriodicConflictActive(anchorBtn)) return;
    stopCaptureWatch();
    armStealthCapture();

    if (typeof MutationObserver !== 'undefined' && document.body) {
      const obs = new MutationObserver(() => {
        if (isPeriodicConflictActive(anchorBtn)) {
          closeModelPicker(false);
          return;
        }
        const root = findNativeModelRoot();
        if (root) attachModelPickerFromRoot(root, anchorBtn);
      });
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-agy-pt-charging'] });
      mpState.captureObs = obs;
    }
    mpState.captureTimer = window.setTimeout(() => {
      if (isPeriodicConflictActive(anchorBtn)) {
        stopCaptureWatch();
        return;
      }
      const root = findNativeModelRoot();
      if (!root || !attachModelPickerFromRoot(root, anchorBtn)) stopCaptureWatch();
    }, 450);
  }

  function enhanceModelTriggerButton(composer) {
    if (!enabled) return null;
    const btn = findModelTriggerInComposer(composer);
    if (!btn) return null;
    if (!btn.classList.contains('agy-model-trigger')) btn.classList.add('agy-model-trigger');
    const fam = detectModelFamily(btn.textContent || '');
    if (btn.getAttribute('data-agy-mfamily') !== fam) btn.setAttribute('data-agy-mfamily', fam);
    if (!btn.__agyModelBound) {
      btn.__agyModelBound = true;
      btn.addEventListener('pointerdown', (e) => {
        if (!enabled || e.button !== 0 || Date.now() < mpState.rawBypassUntil) return;
        if (isPeriodicConflictActive(btn)) {
          stopCaptureWatch();
          return;
        }
        if (mpState.open) {
          closeModelPicker(true);
          return;
        }
        armZeroFrameModelCapture(btn);
      }, capOpt);
      btn.addEventListener('click', () => {
        if (!enabled || Date.now() < mpState.rawBypassUntil || mpState.open) return;
        if (isPeriodicConflictActive(btn)) {
          stopCaptureWatch();
          return;
        }
        const root = findNativeModelRoot();
        if (root) attachModelPickerFromRoot(root, btn);
      }, capOpt);
    }
    return btn;
  }

  document.addEventListener('pointerdown', (e) => {
    if (!mpState.open || mpState.busySwitching || !e.isTrusted) return;
    if (e.target instanceof Element && e.target.closest('#agy-model-picker, .agy-model-trigger')) return;
    closeModelPicker(true);
  }, capOpt);
  document.addEventListener('keydown', (e) => {
    if (mpState.open && e.key === 'Escape') {
      closeModelPicker(true);
      e.preventDefault();
    }
  }, capOpt);
  window.addEventListener('resize', () => {
    if (mpState.open) positionModelPicker();
  }, sigOpt);

  const handleModelPickerMutation = () => {
    if (!enabled) return;
    if (mpState.open && isPeriodicConflictActive()) {
      closeModelPicker(false);
      return;
    }
    enhanceModelTriggerButton();
  };
  if (window.__agySharedObserverV1 && typeof window.__agySharedObserverV1.subscribe === 'function') {
    mpState.unsubSharedObs = window.__agySharedObserverV1.subscribe('community-model-picker', handleModelPickerMutation);
  } else if (typeof MutationObserver !== 'undefined' && document.body) {
    mpState.composerObs = new MutationObserver(handleModelPickerMutation);
    mpState.composerObs.observe(document.body, { childList: true, subtree: true });
  }

  function applyEnabledState(nextEnabled) {
    enabled = Boolean(nextEnabled);
    if (!enabled) {
      closeModelPicker(false);
      document.getElementById('agy-mp-style')?.remove();
      return { enabled: false };
    }
    ensureStyle();
    enhanceModelTriggerButton();
    return { enabled: true };
  }

  function destroy() {
    enabled = false;
    closeModelPicker(false);
    if (ac) ac.abort();
    if (mpState.unsubSharedObs) {
      try { mpState.unsubSharedObs(); } catch {}
      mpState.unsubSharedObs = null;
    }
    if (mpState.composerObs) {
      try { mpState.composerObs.disconnect(); } catch {}
      mpState.composerObs = null;
    }
    document.querySelectorAll('.agy-model-trigger').forEach((btn) => {
      btn.classList.remove('agy-model-trigger');
      btn.removeAttribute('data-agy-mfamily');
      delete btn.__agyModelBound;
    });
    document.getElementById('agy-model-picker')?.remove();
    document.getElementById('agy-mp-style')?.remove();
    clearAllStealth();
    delete window[stateKey];
  }

  window[stateKey] = {
    owner: own,
    update(nextCfg) {
      return applyEnabledState(nextCfg?.enabled);
    },
    attachFromRoot: attachModelPickerFromRoot,
    parseMenu: parseNativeModelMenu,
    destroy,
  };

  return applyEnabledState(cfg?.enabled);
}

function buildCommunityModelPickerBootstrapScript(options = {}) {
  const { owner = '', enabled = false } = options;
  const own = JSON.stringify(String(owner || ''));
  if (!enabled) {
    return `(window.__agyCommunityModelPickerV1?.owner===${own}?window.__agyCommunityModelPickerV1.destroy():null)`;
  }
  return `(${installCommunityModelPicker.toString()})(${JSON.stringify({ owner: String(owner || ''), enabled: true })})`;
}

module.exports = {
  installCommunityModelPicker,
  buildCommunityModelPickerBootstrapScript,
};
