'use strict';

/**
 * @file Composer Rail Hakimi perch widget for Antigravity IDE host.
 * Dynamically anchors onto the real `.surface-composer` / `[data-testid="agent-input-box"]` element,
 * renders animated WebP sprite frames (`idle_0.webp` / `move_step_0.webp`) with `rest.png` fallback,
 * supports horizontal rail dragging & single-pet desktop handoff, watches model/effort pills cleanly,
 * uses `__agyToolsSend` bridge, and cleans up all observers/timers on destroy().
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
    var SPRITE_W = 66;
    var SPRITE_H = 44;
    var COLS = 8;
    var ROWS = 6;
    var FRAMES_PER_SHEET = 48;

    var state = {
      enabled: false,
      autoYieldBlocked: false,
      desktopPetDocked: false,
      railRatio: 0.86,
      mediaOrigin: '',
      mediaToken: '',
    };

    var wrapEl = null;
    var spriteEl = null;
    var resizeObs = null;
    var anchorTarget = null;
    var unsubSharedObs = null;
    var fallbackMutObs = null;
    var animTimer = null;
    var frameIdx = 0;
    var sheetMode = 'idle'; // 'idle' | 'walk' | 'rest'
    var sheetFailed = new Set();
    var dragState = null;
    var repositionRaf = 0;
    var lastModelEffortCheckAt = 0;
    var lastModelSig = '';
    var lastEffortSig = '';

    function sendToolsAction(obj) {
      try {
        if (typeof window.__agyToolsSend === 'function') {
          window.__agyToolsSend(JSON.stringify(obj));
          return true;
        }
      } catch {}
      try {
        if (typeof window.__agyHostAction === 'function') {
          window.__agyHostAction(obj);
          return true;
        }
      } catch {}
      return false;
    }

    function shouldMount() {
      return Boolean(state.enabled && !state.autoYieldBlocked);
    }

    function findComposerTarget() {
      return document.querySelector('.surface-composer, [data-testid="agent-input-box"], .monolith-workbench [class*="composer"]');
    }

    function buildAssetUrl(rel) {
      var origin = String(state.mediaOrigin || '').replace(/\\/+$/, '');
      var token = String(state.mediaToken || '');
      if (!origin || !token) return '';
      return origin + '/hakimi-theme/sheets/' + rel + '?token=' + encodeURIComponent(token);
    }

    function applySpriteFrame() {
      if (!spriteEl || !spriteEl.isConnected) return;
      var wantFile = sheetMode === 'walk' ? 'move_step_0.webp' : 'idle_0.webp';
      var useRest = sheetFailed.has(wantFile);
      var rel = useRest ? 'rest.png' : wantFile;
      var url = buildAssetUrl(rel);
      if (!url || sheetFailed.has('rest.png')) {
        spriteEl.style.backgroundImage = 'none';
        spriteEl.textContent = state.desktopPetDocked ? '🐱📌' : '🐱✦';
        return;
      }
      spriteEl.textContent = '';
      if (spriteEl.dataset.srcRel !== rel) {
        spriteEl.dataset.srcRel = rel;
        var probe = new Image();
        probe.onerror = function() {
          sheetFailed.add(rel);
          applySpriteFrame();
        };
        probe.src = url;
      }
      spriteEl.style.backgroundImage = 'url("' + url + '")';
      if (useRest) {
        spriteEl.style.backgroundSize = SPRITE_W + 'px ' + SPRITE_H + 'px';
        spriteEl.style.backgroundPosition = '0px 0px';
      } else {
        var idx = frameIdx % FRAMES_PER_SHEET;
        var col = idx % COLS;
        var row = Math.floor(idx / COLS);
        spriteEl.style.backgroundSize = (SPRITE_W * COLS) + 'px ' + (SPRITE_H * ROWS) + 'px';
        spriteEl.style.backgroundPosition = (-col * SPRITE_W) + 'px ' + (-row * SPRITE_H) + 'px';
      }
    }

    function positionOnComposer() {
      repositionRaf = 0;
      if (stopped || !wrapEl || !wrapEl.isConnected) return;
      var target = findComposerTarget();
      if (target && target !== anchorTarget) {
        bindResizeObserver(target);
      }
      if (target && typeof target.getBoundingClientRect === 'function') {
        var rect = target.getBoundingClientRect();
        if (rect && rect.width >= 120 && rect.height >= 24) {
          var minLeft = rect.left + 12;
          var maxLeft = Math.max(minLeft, rect.right - SPRITE_W - 12);
          var leftPx = Math.round(minLeft + (maxLeft - minLeft) * state.railRatio);
          var topPx = Math.round(Math.max(8, rect.top - SPRITE_H + 6));
          wrapEl.style.left = leftPx + 'px';
          wrapEl.style.top = topPx + 'px';
          wrapEl.style.right = 'auto';
          wrapEl.style.bottom = 'auto';
          return;
        }
      }
      wrapEl.style.left = 'auto';
      wrapEl.style.top = 'auto';
      wrapEl.style.right = '24px';
      wrapEl.style.bottom = '88px';
    }

    function scheduleReposition() {
      if (stopped || repositionRaf) return;
      repositionRaf = requestAnimationFrame(positionOnComposer);
    }

    function checkModelEffortChanges() {
      if (stopped || !shouldMount()) return;
      var now = performance.now();
      if (now - lastModelEffortCheckAt < 850) return;
      lastModelEffortCheckAt = now;
      var composer = findComposerTarget();
      var scope = composer || document.body;
      if (!scope || typeof scope.querySelectorAll !== 'function') return;
      var modelText = '';
      var effortText = '';
      var pills = scope.querySelectorAll('button, [role="button"], [data-testid*="model"], [data-testid*="reasoning"]');
      for (var i = 0; i < pills.length && i < 24; i++) {
        var txt = String(pills[i].textContent || '').trim();
        if (!txt || txt.length > 48) continue;
        if (!modelText && /(claude|gpt|gemini|deepseek|o[134]-|sonnet|opus)/i.test(txt)) {
          modelText = txt;
        } else if (!effortText && /\\b(low|medium|high|xhigh|max)\\b/i.test(txt)) {
          effortText = txt;
        }
      }
      if ((modelText && modelText !== lastModelSig) || (effortText && effortText !== lastEffortSig)) {
        lastModelSig = modelText || lastModelSig;
        lastEffortSig = effortText || lastEffortSig;
        sendToolsAction({
          type: 'hakimi-loop-action',
          action: 'hostModelEffort',
          arg: { model: modelText, effort: effortText },
        });
      }
    }

    function onDomChanged() {
      scheduleReposition();
      checkModelEffortChanges();
    }

    function bindResizeObserver(target) {
      anchorTarget = target || null;
      if (resizeObs) {
        try { resizeObs.disconnect(); } catch {}
      }
      if (anchorTarget && typeof ResizeObserver === 'function') {
        try {
          resizeObs = new ResizeObserver(function() { scheduleReposition(); });
          resizeObs.observe(anchorTarget);
        } catch {}
      }
    }

    function bindObservers() {
      if (typeof window.__agySharedObserverV1 === 'object' && typeof window.__agySharedObserverV1.subscribe === 'function') {
        if (!unsubSharedObs) {
          unsubSharedObs = window.__agySharedObserverV1.subscribe('hakimi-rail-cat:' + owner, onDomChanged);
        }
      } else if (!fallbackMutObs && typeof MutationObserver === 'function' && document.body) {
        fallbackMutObs = new MutationObserver(onDomChanged);
        fallbackMutObs.observe(document.body, { childList: true, subtree: true });
      }
      window.addEventListener('resize', scheduleReposition, { passive: true });
    }

    function unbindObservers() {
      if (unsubSharedObs) { try { unsubSharedObs(); } catch {} unsubSharedObs = null; }
      if (fallbackMutObs) { try { fallbackMutObs.disconnect(); } catch {} fallbackMutObs = null; }
      if (resizeObs) { try { resizeObs.disconnect(); } catch {} resizeObs = null; }
      anchorTarget = null;
      window.removeEventListener('resize', scheduleReposition);
    }

    function startAnimLoop() {
      if (animTimer) return;
      animTimer = setInterval(function() {
        if (stopped || document.hidden || !wrapEl || !wrapEl.isConnected) return;
        frameIdx = (frameIdx + 1) % FRAMES_PER_SHEET;
        applySpriteFrame();
      }, 95);
    }

    function stopAnimLoop() {
      if (animTimer) { clearInterval(animTimer); animTimer = null; }
    }

    function mountRail() {
      if (stopped || !document.body) return;
      var existing = document.getElementById(RAIL_ID);
      if (existing) {
        wrapEl = existing;
        scheduleReposition();
        return;
      }

      var wrap = document.createElement('div');
      wrap.id = RAIL_ID;
      wrap.setAttribute('data-agy-hakimi-rail', '1');
      wrap.setAttribute('data-agy-hakimi-own', '1');
      wrap.setAttribute('data-agy-tools-ui', '1');
      wrap.title = '哈基米滑轨伴侣 · 点击摸头 · 左右拖移轨位 · 双击桌面/滑轨交接 · 右键快捷面板';
      wrap.style.cssText = 'position:fixed;right:24px;bottom:88px;z-index:26;width:' + (SPRITE_W + 8) + 'px;height:' + (SPRITE_H + 6) + 'px;border-radius:12px;border:1px solid rgba(212,222,255,0.30);background:linear-gradient(135deg,rgba(15,27,64,0.82),rgba(48,22,58,0.78));box-shadow:0 6px 20px rgba(4,6,22,0.44);display:flex;align-items:center;justify-content:center;cursor:grab;user-select:none;backdrop-filter:blur(12px);transition:transform 0.14s ease;';

      var sp = document.createElement('div');
      sp.style.cssText = 'width:' + SPRITE_W + 'px;height:' + SPRITE_H + 'px;background-repeat:no-repeat;display:flex;align-items:center;justify-content:center;pointer-events:none;font-size:18px;transition:transform 0.12s ease;';
      wrap.appendChild(sp);
      wrapEl = wrap;
      spriteEl = sp;

      wrap.addEventListener('pointerdown', function(e) {
        if (e.button !== 0) return;
        var comp = findComposerTarget();
        var compRect = comp ? comp.getBoundingClientRect() : null;
        dragState = {
          startX: e.clientX,
          startRatio: state.railRatio,
          moved: false,
          width: compRect && compRect.width >= 120 ? Math.max(80, compRect.width - SPRITE_W - 24) : 280,
        };
        wrap.style.cursor = 'grabbing';
        try { wrap.setPointerCapture(e.pointerId); } catch {}
      });

      wrap.addEventListener('pointermove', function(e) {
        if (!dragState) return;
        var dx = e.clientX - dragState.startX;
        if (!dragState.moved && Math.abs(dx) > 4) {
          dragState.moved = true;
          sheetMode = 'walk';
        }
        if (dragState.moved) {
          state.railRatio = Math.max(0, Math.min(1, dragState.startRatio + dx / dragState.width));
          if (spriteEl) spriteEl.style.transform = dx < 0 ? 'scaleX(-1)' : 'scaleX(1)';
          scheduleReposition();
        }
      });

      function endDrag(e) {
        if (!dragState) return;
        var wasMoved = dragState.moved;
        dragState = null;
        sheetMode = 'idle';
        wrap.style.cursor = 'grab';
        try { wrap.releasePointerCapture(e.pointerId); } catch {}
        if (!wasMoved) {
          wrap.style.transform = 'scale(0.92)';
          setTimeout(function() { if (wrap.isConnected) wrap.style.transform = ''; }, 140);
          sendToolsAction({ type: 'hakimi-loop-action', action: 'pat' });
        }
      }
      wrap.addEventListener('pointerup', endDrag);
      wrap.addEventListener('pointercancel', endDrag);

      wrap.addEventListener('dblclick', function(e) {
        e.preventDefault();
        state.desktopPetDocked = !state.desktopPetDocked;
        sendToolsAction({ type: 'hakimi-loop-action', action: 'railToggleDesktop' });
      });

      wrap.addEventListener('contextmenu', function(e) {
        e.preventDefault();
        sendToolsAction({ type: 'hakimi-loop-action', action: 'openPanel', arg: 'care' });
      });

      document.body.appendChild(wrap);
      applySpriteFrame();
      bindObservers();
      startAnimLoop();
      scheduleReposition();
    }

    function unmountRail() {
      stopAnimLoop();
      unbindObservers();
      if (repositionRaf) { cancelAnimationFrame(repositionRaf); repositionRaf = 0; }
      document.getElementById(RAIL_ID)?.remove?.();
      wrapEl = null;
      spriteEl = null;
    }

    function update(next) {
      if (next && typeof next === 'object') {
        if (next.enabled !== undefined) state.enabled = Boolean(next.enabled);
        if (next.autoYieldBlocked !== undefined) state.autoYieldBlocked = Boolean(next.autoYieldBlocked);
        if (typeof next.mediaOrigin === 'string') state.mediaOrigin = next.mediaOrigin;
        if (typeof next.mediaToken === 'string') state.mediaToken = next.mediaToken;
      }
      if (shouldMount()) {
        mountRail();
        applySpriteFrame();
      } else {
        unmountRail();
      }
      return status();
    }

    function status() {
      return {
        installed: !stopped,
        owner: owner,
        enabled: state.enabled,
        autoYieldBlocked: state.autoYieldBlocked,
        mounted: Boolean(document.getElementById(RAIL_ID)),
        anchoredToComposer: Boolean(anchorTarget && anchorTarget.isConnected),
        railRatio: Number(state.railRatio.toFixed(3)),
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
