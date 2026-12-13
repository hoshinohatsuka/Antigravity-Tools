'use strict';

/**
 * @file Lightweight Composer Rail Hakimi perch widget for Antigravity IDE host.
 * Automatically yields when Hive/Muse widgets are active, uses zero innerHTML,
 * and cleans up cleanly on destroy().
 */

function buildHostHakimiRailCatBootstrapScript(payload = {}) {
  return `(function(init){
    var KEY = '__agyHakimiRailCatV1';
    var RAIL_ID = 'agy-hakimi-composer-rail-cat';
    var owner = (init && init.owner) ? String(init.owner) : 'agy-hakimi-rail';

    try {
      if (window[KEY] && window[KEY].owner === owner) {
        return window[KEY].update(init || {});
      }
      if (window[KEY] && typeof window[KEY].destroy === 'function') {
        window[KEY].destroy();
      }
    } catch {}

    var stopped = false;
    var state = {
      enabled: false,
      autoYieldBlocked: false,
      mediaOrigin: '',
      mediaToken: '',
    };

    function shouldMount() {
      return Boolean(state.enabled && !state.autoYieldBlocked);
    }

    function mountRail() {
      if (stopped || !document.body) return;
      var existing = document.getElementById(RAIL_ID);
      if (existing) return;

      var wrap = document.createElement('div');
      wrap.id = RAIL_ID;
      wrap.setAttribute('data-agy-hakimi-rail', '1');
      wrap.title = '哈基米滑轨伴侣 · 点击摸头互动';
      wrap.style.cssText = 'position:fixed;right:24px;bottom:88px;z-index:26;width:62px;height:48px;border-radius:12px;border:1px solid rgba(212,222,255,0.28);background:linear-gradient(135deg,rgba(15,27,64,0.82),rgba(48,22,58,0.80));box-shadow:0 6px 20px rgba(4,6,22,0.46);display:flex;align-items:center;justify-content:center;cursor:pointer;backdrop-filter:blur(16px);transition:transform 0.16s ease;';

      var origin = String(state.mediaOrigin || '').replace(/\\/+$|$/, '');
      var token = String(state.mediaToken || '');
      if (origin && token) {
        var img = document.createElement('img');
        img.src = origin + '/hakimi-theme/sheets/rest.png?token=' + encodeURIComponent(token);
        img.alt = 'Hakimi';
        img.style.cssText = 'width:54px;height:38px;object-fit:cover;pointer-events:none;';
        img.onerror = function() {
          img.remove();
          wrap.textContent = '🐱✦';
        };
        wrap.appendChild(img);
      } else {
        wrap.textContent = '🐱✦';
      }

      wrap.addEventListener('click', function() {
        wrap.style.transform = 'scale(0.92)';
        setTimeout(function() { if (wrap.isConnected) wrap.style.transform = ''; }, 140);
        try { window.__agyHostAction?.({ type: 'hakimi-loop-action', action: 'pat' }); } catch {}
      });
      wrap.addEventListener('contextmenu', function(e) {
        e.preventDefault();
        try { window.__agyHostAction?.({ type: 'hakimi-loop-action', action: 'openPanel', arg: 'care' }); } catch {}
      });

      document.body.appendChild(wrap);
    }

    function unmountRail() {
      document.getElementById(RAIL_ID)?.remove?.();
    }

    function update(next) {
      if (next && typeof next === 'object') {
        if (next.enabled !== undefined) state.enabled = Boolean(next.enabled);
        if (next.autoYieldBlocked !== undefined) state.autoYieldBlocked = Boolean(next.autoYieldBlocked);
        if (typeof next.mediaOrigin === 'string') state.mediaOrigin = next.mediaOrigin;
        if (typeof next.mediaToken === 'string') state.mediaToken = next.mediaToken;
      }
      if (shouldMount()) mountRail();
      else unmountRail();
      return status();
    }

    function status() {
      return {
        installed: !stopped,
        owner: owner,
        enabled: state.enabled,
        autoYieldBlocked: state.autoYieldBlocked,
        mounted: Boolean(document.getElementById(RAIL_ID))
      };
    }

    function destroy() {
      stopped = true;
      unmountRail();
      try { delete window[KEY]; } catch { window[KEY] = undefined; }
      return { destroyed: true };
    }

    window[KEY] = { owner: owner, update: update, status: status, destroy: destroy };
    return update(init || {});
  })(${JSON.stringify(payload || {})})`;
}

module.exports = {
  buildHostHakimiRailCatBootstrapScript,
};
