/**
 * @file Codex x Claude Structured Multi-Annotation Quotes (CDP Browser Bundle).
 * Ported & remediated from yuhaojie217/antigravity-community-kit (`theme/dist/renderer.js:8249-9450`) under MIT License:
 * - Uses `.textContent` consistently across editor/DOM reads
 * - Verifies Lexical accepted pasted `[引用注释]` payload before clearing `cqState.items`
 * - Injects self-contained style (`#agy-cq-style`) so it renders properly even when community theme is `off`
 * - Cleanly tears down all listeners, styles, DOM nodes & globals on `destroy()`
 */

function installCommunityCodexQuote(cfg) {
  const own = String(cfg?.owner || '');
  const stateKey = '__agyCommunityCodexQuoteV1';
  const prev = window[stateKey];
  if (prev && prev.owner && own && prev.owner !== own) return { conflict: true };
  if (prev && prev.owner === own) {
    return prev.update(cfg);
  }

  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const sigOpt = ac ? { signal: ac.signal } : undefined;
  const capOpt = ac ? { capture: true, signal: ac.signal } : true;

  let enabled = Boolean(cfg?.enabled);
  const timers = new Set();

  const cqState = {
    items: [],
    nextId: 1,
    cardOpen: false,
    editingId: null,
    pendingQuote: '',
    pendingAnchorRect: null,
    replaying: false,
  };
  let activeSentPopPill = null;
  let mo = null;
  let unsubSharedMo = null;
  let enhanceRaf = 0;
  const nonQuoteBubbleLen = new WeakMap();

  const CQ_EXCLUDED_SEL_ROOT =
    '.surface-composer, [contenteditable="true"], textarea, input, select, ' +
    '[role="navigation"], [role="dialog"], [role="menu"], [role="listbox"], ' +
    '#agy-art-layer, #agy-cq-bar, #agy-cq-sel-pop, #agy-cq-note-pop, #agy-cq-card, ' +
    '#agy-cq-sent-pop, #agy-cc-backdrop, #agy-cc-modal, #agy-pulse-drawer, #agy-model-picker, #hakimi-muse-stage';

  const CQ_ICO_BUBBLE =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>' +
    '<line x1="8" y1="9" x2="16" y2="9"></line><line x1="8" y1="13" x2="13" y2="13"></line></svg>';
  const CQ_ICO_X =
    '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">' +
    '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
  const CQ_ICO_CHECK =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
    '<polyline points="20 6 9 17 4 12"></polyline></svg>';
  const CQ_ICO_EDIT =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>';
  const CQ_ICO_TRASH =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
    '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>' +
    '<path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>';

  const CQ_AUTHOR_CSS = `
html[data-agy-codex-quote="1"] .selection-quote-popup,
html[data-agy-codex-quote="1"] .agy-selection-pill {
  opacity: 0 !important;
  pointer-events: none !important;
}
#agy-cq-bar, #agy-cq-sel-pop, #agy-cq-note-pop, #agy-cq-card, #agy-cq-sent-pop, .agy-cq-sent-row {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  box-sizing: border-box;
  -webkit-font-smoothing: antialiased;
}
#agy-cq-bar *, #agy-cq-sel-pop *, #agy-cq-note-pop *, #agy-cq-card *, #agy-cq-sent-pop *, .agy-cq-sent-row * {
  box-sizing: border-box;
}
#agy-cq-bar {
  display: none;
  align-items: center;
  gap: 8px;
  padding: 0 2px 10px 2px;
  margin: 0;
  pointer-events: auto;
  user-select: none;
  z-index: 30;
}
#agy-cq-bar.has-items { display: flex; }
#agy-cq-bar .agy-cq-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 7px 0 13px;
  border-radius: 999px;
  background: var(--gs-pop-bg, #ffffff);
  color: var(--gs-ink, #1f2328);
  border: 1px solid var(--gs-line, rgba(15, 23, 42, 0.13));
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04);
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
}
#agy-cq-bar .agy-cq-pill:hover {
  background: var(--gs-side-hover, #f8f9fb);
  border-color: rgba(15, 23, 42, 0.22);
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.1);
}
#agy-cq-bar .agy-cq-pill-ico { display: inline-flex; align-items: center; color: #57606a; }
#agy-cq-bar .agy-cq-pill-txt { color: inherit; font-size: 13px; font-weight: 500; }
#agy-cq-bar .agy-cq-pill-clear {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: #14161a;
  color: #ffffff;
  cursor: pointer;
  transition: transform 120ms ease, background-color 120ms ease;
}
#agy-cq-bar .agy-cq-pill-clear:hover { background: #d93838; transform: scale(1.06); }
#agy-cq-sel-pop {
  position: fixed;
  z-index: 999992;
  display: none;
  align-items: center;
  height: 38px;
  padding: 4px;
  border-radius: 999px;
  background: var(--gs-pop-bg, #ffffff);
  color: var(--gs-ink, #1f2328);
  border: 1px solid var(--gs-line, rgba(15, 23, 42, 0.11));
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.13), 0 2px 6px rgba(15, 23, 42, 0.05);
  user-select: none;
  white-space: nowrap;
}
#agy-cq-sel-pop.open { display: inline-flex; }
#agy-cq-sel-pop .agy-cq-sel-btn {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 30px;
  padding: 0 14px;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease;
}
#agy-cq-sel-pop .agy-cq-sel-btn:hover { background: rgba(15, 23, 42, 0.065); }
#agy-cq-sel-pop .agy-cq-sel-sep {
  width: 1px;
  height: 16px;
  background: rgba(15, 23, 42, 0.12);
  margin: 0 2px;
}
#agy-cq-note-pop {
  position: fixed;
  z-index: 999993;
  display: none;
  flex-direction: column;
  gap: 10px;
  width: 380px;
  max-width: calc(100vw - 24px);
  padding: 14px 14px 12px 16px;
  border-radius: 20px;
  background: var(--gs-pop-bg, #ffffff);
  color: var(--gs-ink, #1f2328);
  border: 1px solid var(--gs-line, rgba(15, 23, 42, 0.11));
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.15), 0 2px 8px rgba(15, 23, 42, 0.06);
}
#agy-cq-note-pop.open { display: flex; }
#agy-cq-note-pop .agy-cq-note-preview {
  padding: 1px 0 1px 10px;
  border-left: 2px solid rgba(15, 23, 42, 0.22);
  font-size: 12.5px;
  line-height: 1.5;
  color: #57606a;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
#agy-cq-note-pop .agy-cq-note-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 4px 3px 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.045);
  border: 1px solid rgba(15, 23, 42, 0.08);
  transition: background-color 140ms ease, border-color 140ms ease;
}
#agy-cq-note-pop .agy-cq-note-row:focus-within {
  background: #ffffff;
  border-color: rgba(15, 23, 42, 0.22);
}
#agy-cq-note-pop .agy-cq-note-input {
  all: unset;
  box-sizing: border-box;
  flex: 1 1 auto;
  min-width: 0;
  height: 32px;
  padding: 0 4px;
  color: inherit;
  font-size: 13.5px;
  line-height: 32px;
}
#agy-cq-note-pop .agy-cq-note-input::placeholder { color: #8c959f; }
#agy-cq-note-pop .agy-cq-note-ok {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border-radius: 999px;
  background: #14161a;
  color: #ffffff;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.16);
  transition: transform 120ms ease, opacity 120ms ease;
}
#agy-cq-note-pop .agy-cq-note-ok:hover { opacity: 0.88; transform: scale(1.04); }
#agy-cq-card, #agy-cq-sent-pop {
  position: fixed;
  z-index: 999991;
  display: none;
  flex-direction: column;
  width: 440px;
  max-width: calc(100vw - 32px);
  max-height: min(380px, 52vh);
  border-radius: 18px;
  background: var(--gs-pop-bg, #ffffff);
  color: var(--gs-ink, #1f2328);
  border: 1px solid var(--gs-line, rgba(15, 23, 42, 0.12));
  box-shadow: 0 18px 44px rgba(15, 23, 42, 0.15), 0 2px 8px rgba(15, 23, 42, 0.05);
  overflow: hidden;
}
#agy-cq-sent-pop { z-index: 999994; }
#agy-cq-card.open, #agy-cq-sent-pop.open { display: flex; }
#agy-cq-card .agy-cq-list, #agy-cq-sent-pop .agy-cq-list {
  overflow-y: auto;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
#agy-cq-card .agy-cq-item {
  display: grid;
  grid-template-columns: 24px 1fr auto;
  gap: 4px 8px;
  align-items: start;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
}
#agy-cq-sent-pop .agy-cq-item {
  display: grid;
  grid-template-columns: 24px 1fr;
  gap: 4px 8px;
  align-items: start;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
}
#agy-cq-card .agy-cq-item:last-child, #agy-cq-sent-pop .agy-cq-item:last-child {
  padding-bottom: 0;
  border-bottom: none;
}
.agy-cq-idx { font-size: 13px; color: #6e7781; line-height: 1.55; font-variant-numeric: tabular-nums; }
.agy-cq-body { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.agy-cq-lbl { font-size: 12.5px; color: #6e7781; line-height: 1.4; }
.agy-cq-quote { font-size: 13.5px; line-height: 1.55; color: inherit; white-space: pre-wrap; word-break: break-word; }
.agy-cq-comment {
  margin-top: 2px;
  padding: 7px 10px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.045);
  font-size: 12.5px;
  line-height: 1.5;
  color: #24292f;
  white-space: pre-wrap;
  word-break: break-word;
}
.agy-cq-actions { display: inline-flex; align-items: center; gap: 4px; }
.agy-cq-act-btn {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: #6e7781;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.agy-cq-act-btn:hover { background: rgba(15, 23, 42, 0.07); color: #1f2328; }
.agy-cq-act-btn[data-act="del"]:hover { background: rgba(217, 56, 56, 0.12); color: #d93838; }
.agy-cq-edit-box { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; }
.agy-cq-edit-ta {
  all: unset;
  box-sizing: border-box;
  width: 100%;
  min-height: 58px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.18);
  background: #f8f9fb;
  color: #1f2328;
  font-size: 12.5px;
  line-height: 1.5;
  white-space: pre-wrap;
  resize: vertical;
}
.agy-cq-edit-ta:focus { border-color: rgba(15, 23, 42, 0.35); background: #ffffff; }
.agy-cq-edit-ops { display: flex; justify-content: flex-end; gap: 6px; }
.agy-cq-mini-btn {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  color: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.agy-cq-mini-btn.primary { background: #14161a; color: #ffffff; border-color: #14161a; }
.agy-cq-raw-hidden { display: none !important; }
[data-agy-cq-sent="1"] { font-size: 0 !important; line-height: 0 !important; }
[data-agy-cq-sent="1"] > :not(.agy-cq-sent-main):not(.agy-cq-sent-row) { display: none !important; }
[data-agy-cq-sent="1"] .agy-cq-sent-main { font-size: 14px !important; line-height: 1.6 !important; white-space: pre-wrap; }
.agy-cq-sent-host { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
.agy-cq-sent-row { display: flex; justify-content: flex-end; width: 100%; margin: 0 0 6px 0; }
.agy-cq-sent-pill {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 13px;
  border-radius: 999px;
  background: var(--gs-pop-bg, #ffffff);
  color: var(--gs-ink, #1f2328);
  border: 1px solid var(--gs-line, rgba(15, 23, 42, 0.13));
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  user-select: none;
  transition: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
}
.agy-cq-sent-pill:hover {
  background: #f8f9fb;
  border-color: rgba(15, 23, 42, 0.24);
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.1);
}
.agy-cq-sent-pill .agy-cq-pill-ico { display: inline-flex; align-items: center; color: #57606a; }
.agy-cq-sent-main { white-space: pre-wrap; word-break: break-word; line-height: 1.55; }
.agy-cq-sent-empty-bubble { display: none !important; }
html[data-agy-ck-dark="1"] #agy-cq-bar .agy-cq-pill,
html[data-agy-ck-dark="1"] #agy-cq-sel-pop,
html[data-agy-ck-dark="1"] #agy-cq-note-pop,
html[data-agy-ck-dark="1"] #agy-cq-card,
html[data-agy-ck-dark="1"] #agy-cq-sent-pop,
html[data-agy-ck-dark="1"] .agy-cq-sent-pill,
html.dark #agy-cq-bar .agy-cq-pill,
html.dark #agy-cq-sel-pop,
html.dark #agy-cq-note-pop,
html.dark #agy-cq-card,
html.dark #agy-cq-sent-pop,
html.dark .agy-cq-sent-pill,
body.theme-dark #agy-cq-bar .agy-cq-pill,
body.theme-dark #agy-cq-sel-pop,
body.theme-dark #agy-cq-note-pop,
body.theme-dark #agy-cq-card,
body.theme-dark #agy-cq-sent-pop,
body.theme-dark .agy-cq-sent-pill {
  background: #1e2028;
  color: #e6e9f0;
  border-color: rgba(255, 255, 255, 0.13);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.48);
}
html[data-agy-ck-dark="1"] #agy-cq-bar .agy-cq-pill:hover,
html[data-agy-ck-dark="1"] .agy-cq-sent-pill:hover,
html.dark #agy-cq-bar .agy-cq-pill:hover,
html.dark .agy-cq-sent-pill:hover,
body.theme-dark #agy-cq-bar .agy-cq-pill:hover,
body.theme-dark .agy-cq-sent-pill:hover {
  background: #252833;
  border-color: rgba(255, 255, 255, 0.24);
}
html[data-agy-ck-dark="1"] #agy-cq-bar .agy-cq-pill-ico,
html[data-agy-ck-dark="1"] .agy-cq-sent-pill .agy-cq-pill-ico,
html[data-agy-ck-dark="1"] .agy-cq-idx,
html[data-agy-ck-dark="1"] .agy-cq-lbl,
html[data-agy-ck-dark="1"] .agy-cq-act-btn,
html.dark #agy-cq-bar .agy-cq-pill-ico,
html.dark .agy-cq-sent-pill .agy-cq-pill-ico,
html.dark .agy-cq-idx,
html.dark .agy-cq-lbl,
html.dark .agy-cq-act-btn { color: #9aa2b1; }
html[data-agy-ck-dark="1"] #agy-cq-bar .agy-cq-pill-clear,
html[data-agy-ck-dark="1"] #agy-cq-note-pop .agy-cq-note-ok,
html[data-agy-ck-dark="1"] .agy-cq-mini-btn.primary,
html.dark #agy-cq-bar .agy-cq-pill-clear,
html.dark #agy-cq-note-pop .agy-cq-note-ok,
html.dark .agy-cq-mini-btn.primary {
  background: #e6e9f0;
  color: #14161a;
  border-color: #e6e9f0;
}
html[data-agy-ck-dark="1"] #agy-cq-bar .agy-cq-pill-clear:hover,
html.dark #agy-cq-bar .agy-cq-pill-clear:hover { background: #ef5350; color: #ffffff; }
html[data-agy-ck-dark="1"] #agy-cq-sel-pop .agy-cq-sel-btn:hover,
html[data-agy-ck-dark="1"] .agy-cq-act-btn:hover,
html.dark #agy-cq-sel-pop .agy-cq-sel-btn:hover,
html.dark .agy-cq-act-btn:hover { background: rgba(255, 255, 255, 0.09); color: #ffffff; }
html[data-agy-ck-dark="1"] #agy-cq-sel-pop .agy-cq-sel-sep,
html.dark #agy-cq-sel-pop .agy-cq-sel-sep { background: rgba(255, 255, 255, 0.14); }
html[data-agy-ck-dark="1"] #agy-cq-note-pop .agy-cq-note-preview,
html.dark #agy-cq-note-pop .agy-cq-note-preview { border-left-color: rgba(255, 255, 255, 0.28); color: #a6aebc; }
html[data-agy-ck-dark="1"] #agy-cq-note-pop .agy-cq-note-row,
html.dark #agy-cq-note-pop .agy-cq-note-row { background: rgba(255, 255, 255, 0.06); border-color: rgba(255, 255, 255, 0.1); }
html[data-agy-ck-dark="1"] #agy-cq-note-pop .agy-cq-note-row:focus-within,
html.dark #agy-cq-note-pop .agy-cq-note-row:focus-within { background: rgba(255, 255, 255, 0.09); border-color: rgba(255, 255, 255, 0.24); }
html[data-agy-ck-dark="1"] .agy-cq-comment,
html.dark .agy-cq-comment { background: rgba(255, 255, 255, 0.07); color: #d7dce6; }
html[data-agy-ck-dark="1"] #agy-cq-card .agy-cq-item,
html[data-agy-ck-dark="1"] #agy-cq-sent-pop .agy-cq-item,
html.dark #agy-cq-card .agy-cq-item,
html.dark #agy-cq-sent-pop .agy-cq-item { border-bottom-color: rgba(255, 255, 255, 0.09); }
html[data-agy-ck-dark="1"] .agy-cq-edit-ta,
html.dark .agy-cq-edit-ta { background: #15171e; border-color: rgba(255, 255, 255, 0.16); color: #edf0f7; }
`;

  function setTimer(fn, ms) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCodexQuotePrompt(items, hasUserText) {
    if (!Array.isArray(items) || !items.length) return '';
    const lines = ['[引用注释]'];
    items.forEach((item, idx) => {
      const q = String(item.quote || '').replace(/\r\n?/g, '\n').trim();
      const n = String(item.note || '').replace(/\r\n?/g, '\n').trim();
      lines.push((idx + 1) + '. 引用：“' + q + '”');
      if (n) lines.push('   批注：' + n);
    });
    return hasUserText ? (lines.join('\n') + '\n\n[补充说明]\n') : (lines.join('\n') + '\n');
  }

  function clampPopoverPos(left, top, width, height) {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    return {
      left: Math.max(12, Math.min(vw - width - 12, Math.round(left))),
      top: Math.max(48, Math.min(vh - height - 12, Math.round(top))),
    };
  }

  function ensureStyle() {
    if (!enabled) return;
    let st = document.getElementById('agy-cq-style');
    if (!st) {
      st = document.createElement('style');
      st.id = 'agy-cq-style';
      st.setAttribute('data-agy-tools-ui', '1');
      st.textContent = CQ_AUTHOR_CSS;
      (document.head || document.documentElement).appendChild(st);
    }
    document.documentElement.setAttribute('data-agy-codex-quote', '1');
  }

  function hideCodexSelPop() {
    document.getElementById('agy-cq-sel-pop')?.classList.remove('open');
  }

  function hideCodexNotePop() {
    document.getElementById('agy-cq-note-pop')?.classList.remove('open');
    cqState.pendingQuote = '';
    cqState.pendingAnchorRect = null;
  }

  function closeCodexQuoteCard() {
    cqState.cardOpen = false;
    cqState.editingId = null;
    document.getElementById('agy-cq-card')?.classList.remove('open');
  }

  function closeSentCodexQuotePop() {
    activeSentPopPill = null;
    document.getElementById('agy-cq-sent-pop')?.classList.remove('open');
  }

  function positionCodexQuoteCard() {
    const card = document.getElementById('agy-cq-card');
    const pill = document.getElementById('agy-cq-pill');
    if (!card || !pill || !card.classList.contains('open')) return;
    const rect = pill.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const cardW = Math.min(440, vw - 32);
    const left = Math.max(12, Math.min(vw - cardW - 12, Math.round(rect.left)));
    const bottom = Math.max(12, Math.round(vh - rect.top + 8));
    card.style.left = left + 'px';
    card.style.bottom = bottom + 'px';
    card.style.top = 'auto';
  }

  function syncCodexQuoteBarUI() {
    const bar = document.getElementById('agy-cq-bar');
    if (!bar) return;
    const count = cqState.items.length;
    const txt = bar.querySelector('#agy-cq-pill-txt');
    if (txt) txt.textContent = count + ' 条注释';
    if (enabled && count > 0) {
      bar.classList.add('has-items');
    } else {
      bar.classList.remove('has-items');
      closeCodexQuoteCard();
    }
    if (cqState.cardOpen) positionCodexQuoteCard();
  }

  function renderCodexQuoteCard() {
    const { card } = ensureElements();
    const list = card.querySelector('#agy-cq-list');
    if (!list) return;
    if (!cqState.items.length) {
      closeCodexQuoteCard();
      return;
    }
    list.innerHTML = cqState.items.map((item, idx) => {
      const editing = cqState.editingId === item.id;
      const noteBlock = editing
        ? '<div class="agy-cq-edit-box">' +
            '<textarea class="agy-cq-edit-ta" data-edit-id="' + item.id + '" placeholder="输入这条引用的批注（留空则为纯引用）...">' + escHtml(item.note || '') + '</textarea>' +
            '<div class="agy-cq-edit-ops">' +
              '<button type="button" class="agy-cq-mini-btn" data-act="cancel-edit" data-id="' + item.id + '">取消</button>' +
              '<button type="button" class="agy-cq-mini-btn primary" data-act="save-edit" data-id="' + item.id + '">保存</button>' +
            '</div>' +
          '</div>'
        : (item.note ? '<div class="agy-cq-comment">批注：' + escHtml(item.note) + '</div>' : '');
      return (
        '<div class="agy-cq-item">' +
          '<div class="agy-cq-idx">' + (idx + 1) + '。</div>' +
          '<div class="agy-cq-body">' +
            '<div class="agy-cq-lbl">所选文本:</div>' +
            '<div class="agy-cq-quote">' + escHtml(item.quote) + '</div>' +
            noteBlock +
          '</div>' +
          '<div class="agy-cq-actions">' +
            '<button type="button" class="agy-cq-act-btn" data-act="edit" data-id="' + item.id + '" title="编辑批注">' + CQ_ICO_EDIT + '</button>' +
            '<button type="button" class="agy-cq-act-btn" data-act="del" data-id="' + item.id + '" title="删除此条">' + CQ_ICO_TRASH + '</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
    positionCodexQuoteCard();
    if (cqState.editingId !== null) {
      const ta = card.querySelector('textarea[data-edit-id="' + cqState.editingId + '"]');
      if (ta) setTimer(() => { ta.focus(); ta.setSelectionRange?.(ta.value.length, ta.value.length); }, 0);
    }
  }

  function openCodexQuoteCard() {
    if (!enabled || !cqState.items.length) return;
    const { card } = ensureElements();
    cqState.cardOpen = true;
    card.classList.add('open');
    renderCodexQuoteCard();
  }

  function toggleCodexQuoteCard() {
    if (cqState.cardOpen) closeCodexQuoteCard();
    else openCodexQuoteCard();
  }

  function clearCodexAnnotations() {
    cqState.items = [];
    cqState.editingId = null;
    closeCodexQuoteCard();
    syncCodexQuoteBarUI();
  }

  function addCodexAnnotation(quote, note) {
    const cleanQuote = String(quote || '').trim();
    if (!cleanQuote) return null;
    const item = {
      id: cqState.nextId++,
      quote: cleanQuote,
      note: String(note || '').trim(),
      timestamp: Date.now(),
    };
    cqState.items.push(item);
    mountCodexQuoteBar();
    syncCodexQuoteBarUI();
    if (cqState.cardOpen) renderCodexQuoteCard();
    return item;
  }

  function updateCodexAnnotation(id, patch) {
    const target = cqState.items.find((x) => x.id === id);
    if (!target || !patch) return false;
    if (typeof patch.quote === 'string' && patch.quote.trim()) target.quote = patch.quote.trim();
    if (typeof patch.note === 'string') target.note = patch.note.trim();
    syncCodexQuoteBarUI();
    if (cqState.cardOpen) renderCodexQuoteCard();
    return true;
  }

  function removeCodexAnnotation(id) {
    const before = cqState.items.length;
    cqState.items = cqState.items.filter((x) => x.id !== id);
    if (cqState.editingId === id) cqState.editingId = null;
    syncCodexQuoteBarUI();
    if (cqState.cardOpen) renderCodexQuoteCard();
    return cqState.items.length !== before;
  }

  function openCodexNotePop(quote, anchorRect) {
    const { notePop } = ensureElements();
    cqState.pendingQuote = quote;
    const preview = notePop.querySelector('#agy-cq-note-preview');
    const input = notePop.querySelector('#agy-cq-note-input');
    if (preview) preview.textContent = quote;
    if (input) input.value = '';
    notePop.classList.add('open');
    const w = Math.min(360, (window.innerWidth || 1280) - 24);
    const h = notePop.offsetHeight || 96;
    const r = anchorRect || { left: ((window.innerWidth || 1280) - w) / 2, top: 180, width: 0, height: 24 };
    let top = r.top - h - 10;
    if (top < 52) top = (r.bottom || (r.top + (r.height || 24))) + 10;
    const pos = clampPopoverPos(r.left + (r.width || 0) / 2 - w / 2, top, w, h);
    notePop.style.left = pos.left + 'px';
    notePop.style.top = pos.top + 'px';
    setTimer(() => { if (input) input.focus(); }, 0);
  }

  function ensureElements() {
    ensureStyle();
    let selPop = document.getElementById('agy-cq-sel-pop');
    if (!selPop) {
      selPop = document.createElement('div');
      selPop.id = 'agy-cq-sel-pop';
      selPop.setAttribute('data-agy-tools-ui', '1');
      selPop.innerHTML =
        '<button type="button" class="agy-cq-sel-btn" data-cq-act="quote">引用</button>' +
        '<span class="agy-cq-sel-sep"></span>' +
        '<button type="button" class="agy-cq-sel-btn" data-cq-act="side">侧边对话</button>';
      selPop.addEventListener('mousedown', (e) => { e.preventDefault(); });
      selPop.addEventListener('click', (e) => {
        const btn = e.target?.closest?.('button[data-cq-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-cq-act');
        const quote = cqState.pendingQuote;
        const rect = cqState.pendingAnchorRect;
        hideCodexSelPop();
        if (!quote) return;
        if (act === 'side') {
          const nativeBtw = document.querySelector('button[data-testid="selection-btw-button"]');
          if (nativeBtw) {
            nativeBtw.click();
          } else {
            document.dispatchEvent(new KeyboardEvent('keydown', {
              key: 'e',
              code: 'KeyE',
              ctrlKey: true,
              bubbles: true,
              cancelable: true,
            }));
          }
        } else {
          openCodexNotePop(quote, rect);
        }
      });
      document.body?.appendChild(selPop);
    }

    let notePop = document.getElementById('agy-cq-note-pop');
    if (!notePop) {
      notePop = document.createElement('div');
      notePop.id = 'agy-cq-note-pop';
      notePop.setAttribute('data-agy-tools-ui', '1');
      notePop.innerHTML =
        '<div class="agy-cq-note-preview" id="agy-cq-note-preview"></div>' +
        '<div class="agy-cq-note-row">' +
          '<input type="text" class="agy-cq-note-input" id="agy-cq-note-input" placeholder="添加可选评论..." autocomplete="off" />' +
          '<button type="button" class="agy-cq-note-ok" id="agy-cq-note-ok" title="确认添加 (Enter)">' + CQ_ICO_CHECK + '</button>' +
        '</div>';
      const input = notePop.querySelector('#agy-cq-note-input');
      const okBtn = notePop.querySelector('#agy-cq-note-ok');
      const commit = () => {
        const q = cqState.pendingQuote;
        const n = input ? input.value.trim() : '';
        hideCodexNotePop();
        if (q) addCodexAnnotation(q, n);
        try { window.getSelection()?.removeAllRanges(); } catch {}
      };
      okBtn?.addEventListener('click', commit);
      input?.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          hideCodexNotePop();
          return;
        }
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          commit();
        }
      });
      document.body?.appendChild(notePop);
    }

    let card = document.getElementById('agy-cq-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'agy-cq-card';
      card.setAttribute('data-agy-tools-ui', '1');
      card.innerHTML = '<div class="agy-cq-list" id="agy-cq-list"></div>';
      card.addEventListener('click', (e) => {
        const btn = e.target?.closest?.('button[data-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-act');
        const id = Number(btn.getAttribute('data-id'));
        if (!id) return;
        if (act === 'del') removeCodexAnnotation(id);
        else if (act === 'edit') {
          cqState.editingId = cqState.editingId === id ? null : id;
          renderCodexQuoteCard();
        } else if (act === 'cancel-edit') {
          cqState.editingId = null;
          renderCodexQuoteCard();
        } else if (act === 'save-edit') {
          const ta = card.querySelector('textarea[data-edit-id="' + id + '"]');
          updateCodexAnnotation(id, { note: ta ? ta.value.trim() : '' });
          cqState.editingId = null;
          renderCodexQuoteCard();
        }
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (cqState.editingId !== null) {
            cqState.editingId = null;
            renderCodexQuoteCard();
          } else {
            closeCodexQuoteCard();
          }
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && cqState.editingId !== null) {
          const ta = card.querySelector('textarea[data-edit-id="' + cqState.editingId + '"]');
          if (ta) {
            e.preventDefault();
            updateCodexAnnotation(cqState.editingId, { note: ta.value.trim() });
            cqState.editingId = null;
            renderCodexQuoteCard();
          }
        }
      });
      document.body?.appendChild(card);
    }

    return { selPop, notePop, card };
  }

  function mountCodexQuoteBar() {
    if (!enabled) return null;
    const composer = document.querySelector('.surface-composer');
    if (!composer || !composer.parentElement) return null;
    let bar = document.getElementById('agy-cq-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'agy-cq-bar';
      bar.setAttribute('data-agy-tools-ui', '1');
      bar.innerHTML =
        '<div class="agy-cq-pill" id="agy-cq-pill" role="button" tabindex="0" title="点击展开或收起批注列表">' +
          '<span class="agy-cq-pill-ico">' + CQ_ICO_BUBBLE + '</span>' +
          '<span class="agy-cq-pill-txt" id="agy-cq-pill-txt">0 条注释</span>' +
          '<button type="button" class="agy-cq-pill-clear" id="agy-cq-pill-clear" title="清空全部注释">' + CQ_ICO_X + '</button>' +
        '</div>';
      bar.querySelector('#agy-cq-pill-clear')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        clearCodexAnnotations();
      });
      const pill = bar.querySelector('#agy-cq-pill');
      pill?.addEventListener('click', (e) => {
        if (e.target?.closest?.('#agy-cq-pill-clear')) return;
        toggleCodexQuoteCard();
      });
      pill?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleCodexQuoteCard();
        }
      });
    }
    if (bar.parentElement !== composer.parentElement || bar.nextElementSibling !== composer) {
      composer.parentElement.insertBefore(bar, composer);
    }
    syncCodexQuoteBarUI();
    return bar;
  }

  function findLexicalComposerEditor() {
    const composer = document.querySelector('.surface-composer');
    if (!composer) return null;
    return composer.querySelector('[data-lexical-editor="true"], [contenteditable="true"], textarea');
  }

  function findComposerSendButton() {
    const composer = document.querySelector('.surface-composer');
    if (!composer) return null;
    const direct = composer.querySelector('button[data-testid="input-send-button"]');
    if (direct && !direct.disabled) return direct;
    const btns = Array.from(composer.querySelectorAll('button'));
    for (let i = btns.length - 1; i >= 0; i--) {
      const b = btns[i];
      if (b.disabled) continue;
      const label = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '') + ' ' + (b.getAttribute('data-testid') || '')).toLowerCase();
      if (/stop|cancel|voice|mic|record|attach|upload|model|permission|停止|语音|上传/.test(label)) continue;
      if (/send|submit|发送|提交/.test(label) || b.type === 'submit') return b;
    }
    return null;
  }

  function readEditorPlainText(editor) {
    if (!editor) return '';
    return String(editor.tagName === 'TEXTAREA' ? editor.value : (editor.textContent || ''));
  }

  function moveCaretToEditorEnd(editor) {
    if (!editor) return;
    try {
      editor.focus?.();
      if (editor.tagName === 'TEXTAREA') {
        const end = editor.value.length;
        editor.setSelectionRange?.(end, end);
        return;
      }
      const sel = window.getSelection?.();
      if (!sel) return;
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    } catch {}
  }

  function replaceComposerWithFullText(editor, fullText) {
    if (!editor || !fullText) return false;
    try {
      if (editor.tagName === 'TEXTAREA') {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
        if (setter) setter.call(editor, fullText);
        else editor.value = fullText;
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      moveCaretToEditorEnd(editor);
      if (typeof DataTransfer === 'function' && typeof ClipboardEvent === 'function') {
        const dt = new DataTransfer();
        dt.setData('text/plain', fullText);
        editor.dispatchEvent(new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: dt,
        }));
        return true;
      }
      if (typeof document.execCommand === 'function') {
        return Boolean(document.execCommand('insertText', false, fullText));
      }
      return false;
    } catch {
      return false;
    }
  }

  function verifyPasteAndFinalize(editor, payload, beforeText, triggerType, originTarget) {
    const checkAccepted = () => {
      const nowText = readEditorPlainText(editor);
      return nowText.includes('[引用注释]') || nowText.length > beforeText.length;
    };

    const dispatchSend = () => {
      try {
        const sendBtn = (triggerType === 'click' && originTarget && originTarget.isConnected && !originTarget.disabled)
          ? originTarget
          : findComposerSendButton();
        if (sendBtn) {
          sendBtn.click();
        } else {
          editor.focus?.();
          editor.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true,
          }));
        }
      } finally {
        setTimer(() => { cqState.replaying = false; }, 260);
      }
    };

    // Wait 24ms for Lexical's synchronous/microtask paste handler, then verify acceptance
    setTimer(() => {
      if (!checkAccepted() && editor.tagName !== 'TEXTAREA') {
        try {
          moveCaretToEditorEnd(editor);
          if (typeof document.execCommand === 'function') {
            document.execCommand('insertText', false, payload);
          }
        } catch {}
      }
      if (!checkAccepted()) {
        // Fallback: keep user annotations intact rather than silently discarding them!
        cqState.replaying = false;
        return;
      }
      clearCodexAnnotations();
      setTimer(dispatchSend, 45);
    }, 24);
  }

  function flushCodexQuotesAndSubmit(triggerType, originTarget) {
    if (!enabled || !cqState.items.length || cqState.replaying) return false;
    const editor = findLexicalComposerEditor();
    if (!editor) return false;
    const existing = readEditorPlainText(editor).trim();
    const block = formatCodexQuotePrompt(cqState.items, false).trimEnd();
    if (!block) return false;
    const payload = editor.tagName === 'TEXTAREA'
      ? (existing.length > 0 ? (existing + '\n\n' + block) : block)
      : (existing.length > 0 ? ('\n\n' + block) : block);

    cqState.replaying = true;
    const beforeText = readEditorPlainText(editor);

    const runPaste = () => {
      const ok = replaceComposerWithFullText(editor, payload);
      if (!ok) {
        cqState.replaying = false;
        return;
      }
      verifyPasteAndFinalize(editor, payload, beforeText, triggerType, originTarget);
    };

    if (editor.tagName === 'TEXTAREA') {
      runPaste();
    } else {
      moveCaretToEditorEnd(editor);
      setTimer(runPaste, 18);
    }
    return true;
  }

  function isQuotableSelectionNode(node) {
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!el || !el.closest) return false;
    if (el.closest(CQ_EXCLUDED_SEL_ROOT)) return false;
    return !!el.closest('[data-quotable], [data-testid="planner-response-text"], .markdown-body, .prose, [class*="markdown"], main');
  }

  function handleCodexSelectionRelease() {
    if (!enabled) return;
    const notePop = document.getElementById('agy-cq-note-pop');
    if (notePop && notePop.classList.contains('open')) return;
    const sel = window.getSelection?.();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      hideCodexSelPop();
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2) {
      hideCodexSelPop();
      return;
    }
    if (!isQuotableSelectionNode(sel.anchorNode) || !isQuotableSelectionNode(sel.focusNode)) {
      hideCodexSelPop();
      return;
    }
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      hideCodexSelPop();
      return;
    }
    const { selPop } = ensureElements();
    cqState.pendingQuote = text;
    cqState.pendingAnchorRect = {
      left: rect.left,
      top: rect.top,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    };
    selPop.classList.add('open');
    const w = selPop.offsetWidth || 186;
    const h = selPop.offsetHeight || 36;
    let top = rect.top - h - 10;
    if (top < 52) top = rect.bottom + 10;
    const pos = clampPopoverPos(rect.left + rect.width / 2 - w / 2, top, w, h);
    selPop.style.left = pos.left + 'px';
    selPop.style.top = pos.top + 'px';
  }

  function parseSentCodexQuoteText(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const text = raw.replace(/\r\n?/g, '\n');
    const startIdx = text.indexOf('[引用注释]');
    if (startIdx === -1) return null;

    const before = text.slice(0, startIdx).trim();
    const afterMarker = text.slice(startIdx + '[引用注释]'.length);
    const suppIdx = afterMarker.indexOf('[补充说明]');
    const bodyPart = (suppIdx !== -1 ? afterMarker.slice(0, suppIdx) : afterMarker).trim();
    const afterPart = suppIdx !== -1 ? afterMarker.slice(suppIdx + '[补充说明]'.length).trim() : '';

    const items = [];
    const entryStarts = [];
    const startRx = /(?:^|\n)\s*(\d+)\.\s*引用：[“"]/g;
    let sm;
    while ((sm = startRx.exec(bodyPart)) !== null) {
      entryStarts.push({
        blockStart: sm.index,
        quoteStart: sm.index + sm[0].length,
      });
    }
    for (let i = 0; i < entryStarts.length; i++) {
      const segEnd = i + 1 < entryStarts.length ? entryStarts[i + 1].blockStart : bodyPart.length;
      const seg = bodyPart.slice(entryStarts[i].quoteStart, segEnd);
      const noteMatch = seg.match(/^([\s\S]*)[”"]\s*(?:\n[ \t]*|[ \t]+)批注：([\s\S]*)$/);
      let q = '';
      let n = '';
      if (noteMatch) {
        q = (noteMatch[1] || '').trim();
        n = (noteMatch[2] || '').trim();
      } else {
        const endQuoteIdx = Math.max(seg.lastIndexOf('”'), seg.lastIndexOf('"'));
        q = (endQuoteIdx >= 0 ? seg.slice(0, endQuoteIdx) : seg).trim();
      }
      if (q) items.push({ quote: q, note: n });
    }
    if (!items.length) return null;

    let cleanedAfter = afterPart;
    if (cleanedAfter.startsWith('[引用注释]')) {
      const lastSupp = cleanedAfter.lastIndexOf('[补充说明]');
      cleanedAfter = lastSupp !== -1 ? cleanedAfter.slice(lastSupp + '[补充说明]'.length).trim() : '';
    }
    const mainText = [before, cleanedAfter].filter(Boolean).join('\n').trim();
    return { items, mainText };
  }

  function toggleSentCodexQuotePop(pillEl, items) {
    let pop = document.getElementById('agy-cq-sent-pop');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'agy-cq-sent-pop';
      pop.setAttribute('data-agy-tools-ui', '1');
      pop.innerHTML = '<div class="agy-cq-list"></div>';
      document.body?.appendChild(pop);
    }
    if (activeSentPopPill === pillEl && pop.classList.contains('open')) {
      closeSentCodexQuotePop();
      return;
    }
    activeSentPopPill = pillEl;
    const list = pop.querySelector('.agy-cq-list');
    if (list) {
      list.innerHTML = items.map((item, idx) => (
        '<div class="agy-cq-item">' +
          '<div class="agy-cq-idx">' + (idx + 1) + '。</div>' +
          '<div class="agy-cq-body">' +
            '<div class="agy-cq-lbl">所选文本:</div>' +
            '<div class="agy-cq-quote">' + escHtml(item.quote) + '</div>' +
            (item.note ? '<div class="agy-cq-comment">批注：' + escHtml(item.note) + '</div>' : '') +
          '</div>' +
        '</div>'
      )).join('');
    }
    pop.classList.add('open');
    const rect = pillEl.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const w = Math.min(440, vw - 32);
    const h = pop.offsetHeight || 180;
    const left = Math.max(12, Math.min(vw - w - 12, Math.round(rect.right - w)));
    let top = rect.top - h - 8;
    if (top < 52) top = Math.min(vh - h - 12, Math.round(rect.bottom + 8));
    pop.style.left = left + 'px';
    pop.style.top = Math.max(48, Math.round(top)) + 'px';
  }

  function enhanceSentCodexQuoteBubbles(root) {
    if (!enabled) return;
    const scope = root && root.querySelectorAll ? root : document;
    const bubbles = scope.querySelectorAll('[data-testid="user-message-bubble"]');
    for (let i = 0; i < bubbles.length; i++) {
      const bubble = bubbles[i];
      if (!bubble || bubble.getAttribute('data-agy-cq-sent') === '1') continue;
      const rawText = bubble.textContent || '';
      if (nonQuoteBubbleLen.get(bubble) === rawText.length) continue;
      const raw = rawText.trim();
      if (!raw.includes('[引用注释]')) {
        nonQuoteBubbleLen.set(bubble, rawText.length);
        continue;
      }
      const parsed = parseSentCodexQuoteText(raw);
      if (!parsed) continue;

      bubble.setAttribute('data-agy-cq-sent', '1');
      Array.from(bubble.children).forEach((ch) => {
        if (ch.classList && (ch.classList.contains('agy-cq-sent-main') || ch.classList.contains('agy-cq-sent-row'))) return;
        const t = ch.textContent || '';
        if (t.includes('[引用注释]')) {
          ch.classList.add('agy-cq-raw-hidden');
        }
      });

      const frame = bubble.closest('.agy-user-bubble-frame') || bubble;
      const hostParent = frame.parentElement;
      const row = document.createElement('div');
      row.className = 'agy-cq-sent-row';
      row.setAttribute('data-agy-tools-ui', '1');
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'agy-cq-sent-pill';
      pill.title = '点击查看已发送的引用与批注';
      pill.innerHTML =
        '<span class="agy-cq-pill-ico">' + CQ_ICO_BUBBLE + '</span>' +
        '<span>' + parsed.items.length + ' 条注释</span>';
      pill.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleSentCodexQuotePop(pill, parsed.items);
      });
      row.appendChild(pill);

      if (hostParent) {
        hostParent.classList.add('agy-cq-sent-host');
        hostParent.insertBefore(row, frame);
      } else {
        bubble.insertBefore(row, bubble.firstChild);
      }

      if (parsed.mainText) {
        const mainDiv = document.createElement('div');
        mainDiv.className = 'agy-cq-sent-main';
        mainDiv.textContent = parsed.mainText;
        bubble.appendChild(mainDiv);
      } else {
        frame.classList.add('agy-cq-sent-empty-bubble');
      }
    }
  }

  function scheduleEnhance() {
    if (!enabled || enhanceRaf) return;
    enhanceRaf = window.requestAnimationFrame(() => {
      enhanceRaf = 0;
      if (!enabled) return;
      mountCodexQuoteBar();
      enhanceSentCodexQuoteBubbles(document);
    });
  }

  document.addEventListener('mouseup', (e) => {
    if (!enabled) return;
    if (e.target?.closest?.('#agy-cq-sel-pop, #agy-cq-note-pop, #agy-cq-card, #agy-cq-bar')) return;
    setTimer(handleCodexSelectionRelease, 16);
  }, capOpt);

  document.addEventListener('mousedown', (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    if (!t.closest('#agy-cq-sel-pop')) hideCodexSelPop();
    if (!t.closest('#agy-cq-note-pop, #agy-cq-sel-pop')) {
      const np = document.getElementById('agy-cq-note-pop');
      if (np && np.classList.contains('open')) hideCodexNotePop();
    }
    if (!t.closest('#agy-cq-card, #agy-cq-bar') && cqState.cardOpen) {
      closeCodexQuoteCard();
    }
    if (!t.closest('#agy-cq-sent-pop, .agy-cq-sent-pill')) {
      closeSentCodexQuotePop();
    }
  }, capOpt);

  document.addEventListener('keydown', (e) => {
    if (!enabled || !cqState.items.length || cqState.replaying) return;
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.isComposing || e.keyCode === 229) return;
    const t = e.target;
    if (!(t instanceof Element)) return;
    const editor = t.closest('[data-lexical-editor="true"], .surface-composer [contenteditable="true"], .surface-composer textarea');
    if (!editor) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    flushCodexQuotesAndSubmit('enter', null);
  }, capOpt);

  document.addEventListener('click', (e) => {
    if (!enabled || !cqState.items.length || cqState.replaying) return;
    const t = e.target;
    if (!(t instanceof Element)) return;
    const btn = t.closest('.surface-composer button');
    if (!btn || btn.disabled) return;
    const sendBtn = findComposerSendButton();
    if (!sendBtn || (btn !== sendBtn && !sendBtn.contains(btn))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    flushCodexQuotesAndSubmit('click', sendBtn);
  }, capOpt);

  window.addEventListener('resize', () => {
    if (cqState.cardOpen) positionCodexQuoteCard();
  }, sigOpt);

  if (window.__agySharedObserverV1 && typeof window.__agySharedObserverV1.subscribe === 'function') {
    unsubSharedMo = window.__agySharedObserverV1.subscribe('community-codex-quote', () => {
      if (enabled) scheduleEnhance();
    });
  } else if (typeof MutationObserver !== 'undefined' && document.body) {
    mo = new MutationObserver(() => {
      if (enabled) scheduleEnhance();
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  function applyEnabledState(nextEnabled) {
    enabled = Boolean(nextEnabled);
    if (!enabled) {
      document.documentElement.removeAttribute('data-agy-codex-quote');
      hideCodexSelPop();
      hideCodexNotePop();
      closeSentCodexQuotePop();
      closeCodexQuoteCard();
      document.getElementById('agy-cq-bar')?.classList.remove('has-items');
      return { enabled: false, count: cqState.items.length };
    }
    ensureElements();
    mountCodexQuoteBar();
    enhanceSentCodexQuoteBubbles(document);
    return { enabled: true, count: cqState.items.length };
  }

  function destroy() {
    enabled = false;
    if (ac) ac.abort();
    if (enhanceRaf) {
      window.cancelAnimationFrame(enhanceRaf);
      enhanceRaf = 0;
    }
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    if (unsubSharedMo) {
      try { unsubSharedMo(); } catch {}
      unsubSharedMo = null;
    }
    if (mo) {
      try { mo.disconnect(); } catch {}
      mo = null;
    }
    hideCodexSelPop();
    hideCodexNotePop();
    closeSentCodexQuotePop();
    closeCodexQuoteCard();
    document.documentElement.removeAttribute('data-agy-codex-quote');
    ['agy-cq-style', 'agy-cq-bar', 'agy-cq-sel-pop', 'agy-cq-note-pop', 'agy-cq-card', 'agy-cq-sent-pop'].forEach((id) => {
      document.getElementById(id)?.remove();
    });
    document.querySelectorAll('.agy-cq-sent-row, .agy-cq-sent-main').forEach((el) => el.remove());
    document.querySelectorAll('.agy-cq-raw-hidden').forEach((el) => el.classList.remove('agy-cq-raw-hidden'));
    document.querySelectorAll('.agy-cq-sent-empty-bubble').forEach((el) => el.classList.remove('agy-cq-sent-empty-bubble'));
    document.querySelectorAll('.agy-cq-sent-host').forEach((el) => el.classList.remove('agy-cq-sent-host'));
    document.querySelectorAll('[data-agy-cq-sent="1"]').forEach((el) => el.removeAttribute('data-agy-cq-sent'));
    delete window[stateKey];
    if (window.__AGY_CODEX_QUOTE__?.owner === own) delete window.__AGY_CODEX_QUOTE__;
  }

  const handle = {
    owner: own,
    update(nextCfg) {
      return applyEnabledState(nextCfg?.enabled);
    },
    destroy,
  };
  window[stateKey] = handle;

  window.__AGY_CODEX_QUOTE__ = {
    owner: own,
    add: addCodexAnnotation,
    update: updateCodexAnnotation,
    remove: removeCodexAnnotation,
    clear: clearCodexAnnotations,
    list: () => cqState.items.map((x) => ({ ...x })),
    formatPrompt: formatCodexQuotePrompt,
    openCard: openCodexQuoteCard,
    closeCard: closeCodexQuoteCard,
    mountBar: mountCodexQuoteBar,
    parseSent: parseSentCodexQuoteText,
    enhanceSent: enhanceSentCodexQuoteBubbles,
    flushAndSubmit: flushCodexQuotesAndSubmit,
    destroy,
  };

  return applyEnabledState(cfg?.enabled);
}

function buildCommunityCodexQuoteBootstrapScript(options = {}) {
  const { owner = '', enabled = false } = options;
  const own = JSON.stringify(String(owner || ''));
  if (!enabled) {
    return `(window.__agyCommunityCodexQuoteV1?.owner===${own}?window.__agyCommunityCodexQuoteV1.destroy():null)`;
  }
  return `(${installCommunityCodexQuote.toString()})(${JSON.stringify({ owner: String(owner || ''), enabled: true })})`;
}

module.exports = {
  installCommunityCodexQuote,
  buildCommunityCodexQuoteBootstrapScript,
};
