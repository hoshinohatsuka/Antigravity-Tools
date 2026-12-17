'use strict';

/**
 * @file Consolidated host-renderer MutationObserver hub (`window.__agySharedObserverV1`).
 * Replaces 7+ duplicate `document.body { subtree: true }` MutationObservers with a single
 * batched/throttled observer so AI token streaming causes O(1) coalesced wakeups.
 */

function installSharedDomObserver(owner = 'agy-tools') {
  const key = '__agySharedObserverV1';
  if (typeof document === 'undefined' || typeof MutationObserver !== 'function') return null;
  if (window[key] && typeof window[key].subscribe === 'function') {
    return window[key];
  }

  const subs = new Map();
  let timer = 0;
  let rafId = 0;
  let mo = null;

  function flush() {
    timer = 0;
    rafId = 0;
    if (subs.size === 0) return;
    for (const entry of Array.from(subs.values())) {
      try {
        entry.fn();
      } catch {}
    }
  }

  function scheduleFlush() {
    if (timer || rafId || subs.size === 0) return;
    const minDelay = 180;
    timer = window.setTimeout(() => {
      timer = 0;
      if (typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(flush);
      } else {
        flush();
      }
    }, minDelay);
  }

  function ensureStarted() {
    if (mo || !document.body) return;
    mo = new MutationObserver(() => {
      if (subs.size > 0) scheduleFlush();
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  function subscribe(subId, fn) {
    if (typeof subId === 'function') {
      fn = subId;
      subId = '';
    }
    if (typeof fn !== 'function') return () => {};
    const id = String(subId || `sub-${subs.size + 1}`);
    subs.set(id, { id, fn });
    ensureStarted();
    return () => {
      subs.delete(id);
      if (subs.size === 0 && mo) {
        try { mo.disconnect(); } catch {}
        mo = null;
        if (timer) { window.clearTimeout(timer); timer = 0; }
        if (rafId && typeof window.cancelAnimationFrame === 'function') {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }
    };
  }

  function teardown() {
    subs.clear();
    if (timer) { window.clearTimeout(timer); timer = 0; }
    if (rafId && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (mo) {
      try { mo.disconnect(); } catch {}
      mo = null;
    }
    if (window[key]?.owner === owner) {
      try { delete window[key]; } catch { window[key] = undefined; }
    }
  }

  const api = { owner, subscribe, destroy: teardown, subscriberCount: () => subs.size };
  window[key] = api;
  return api;
}

function buildSharedObserverBootstrapSnippet(owner = 'agy-tools') {
  return `if (!window.__agySharedObserverV1 && typeof MutationObserver === "function" && document.body) { try { (${installSharedDomObserver.toString()})(${JSON.stringify(String(owner || 'agy-tools'))}); } catch {} }`;
}

module.exports = {
  installSharedDomObserver,
  buildSharedObserverBootstrapSnippet,
};
