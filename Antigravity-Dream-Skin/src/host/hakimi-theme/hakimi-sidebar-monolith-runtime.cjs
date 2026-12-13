'use strict';

/**
 * @file Sidebar BSP Crystal Monolith & optional Safe Starlight Snowfall host runtime.
 * Uses pure DOM creation (zero innerHTML), pauses snowfall on document.hidden,
 * and NEVER monkey-patches global 2D canvas prototypes.
 */

function buildHostHakimiMonolithBootstrapScript(payload = {}) {
  return `(function(init){
    var KEY = '__agyHakimiMonolithV1';
    var MONOLITH_ID = 'agy-hakimi-bsp-monolith';
    var SNOW_ID = 'agy-hakimi-safe-snowfall';
    var owner = (init && init.owner) ? String(init.owner) : 'agy-hakimi-monolith';

    try {
      if (window[KEY] && window[KEY].owner === owner) {
        return window[KEY].update(init || {});
      }
      if (window[KEY] && typeof window[KEY].destroy === 'function') {
        window[KEY].destroy();
      }
    } catch {}

    var stopped = false;
    var state = { monolithEnabled: false, snowfallEnabled: false };
    var monoRaf = 0;
    var snowRaf = 0;
    var lastSnowAt = 0;

    function mountMonolith() {
      if (stopped || !document.body) return;
      var sidebar = document.querySelector('.monolith-workbench .part.sidebar') || document.body;
      var wrap = document.getElementById(MONOLITH_ID);
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = MONOLITH_ID;
        wrap.setAttribute('data-agy-hakimi-own', '1');
        wrap.style.cssText = 'position:relative;margin:8px auto;width:136px;height:122px;border-radius:12px;border:1px solid rgba(212,222,255,0.22);background:linear-gradient(145deg,rgba(15,27,64,0.58),rgba(48,22,58,0.52));box-shadow:0 6px 18px rgba(4,8,28,0.36);overflow:hidden;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;';
        var cvs = document.createElement('canvas');
        cvs.width = 240;
        cvs.height = 176;
        cvs.style.cssText = 'width:120px;height:88px;display:block;pointer-events:none;';
        var cap = document.createElement('div');
        cap.textContent = 'STARLIGHT PRISM';
        cap.style.cssText = 'font-size:9.5px;letter-spacing:0.12em;color:rgba(244,216,152,0.88);margin-top:2px;pointer-events:none;';
        wrap.append(cvs, cap);
        wrap.addEventListener('click', function() {
          try { window.__agyHostAction?.({ type: 'hakimi-loop-action', action: 'egg', arg: 'twinstar' }); } catch {}
        });
        if (sidebar === document.body) {
          wrap.style.position = 'fixed';
          wrap.style.left = '14px';
          wrap.style.bottom = '46px';
          wrap.style.zIndex = '24';
        }
        sidebar.appendChild(wrap);

        var cctx = cvs.getContext('2d');
        function drawMonolith(now) {
          if (stopped || !state.monolithEnabled || !wrap.isConnected) { monoRaf = 0; return; }
          monoRaf = requestAnimationFrame(drawMonolith);
          if (document.hidden) return;
          if (!cctx) return;
          var t = now / 1000;
          cctx.clearRect(0, 0, 240, 176);
          cctx.save();
          cctx.translate(120, 96);
          var pulse = 0.8 + 0.2 * Math.sin(t * 2.1);
          var g = cctx.createLinearGradient(0, -56, 0, 56);
          g.addColorStop(0, 'rgba(138, 184, 255, 0.85)');
          g.addColorStop(0.55, 'rgba(244, 216, 152, 0.75)');
          g.addColorStop(1, 'rgba(245, 166, 216, 0.72)');
          cctx.fillStyle = g;
          cctx.strokeStyle = 'rgba(255,255,255,0.68)';
          cctx.lineWidth = 1.6;
          cctx.beginPath();
          cctx.moveTo(0, -52);
          cctx.lineTo(36, 42);
          cctx.lineTo(14, 42);
          cctx.lineTo(0, -10);
          cctx.lineTo(-14, 42);
          cctx.lineTo(-36, 42);
          cctx.closePath();
          cctx.globalAlpha = 0.72 * pulse;
          cctx.fill();
          cctx.stroke();
          cctx.restore();
        }
        monoRaf = requestAnimationFrame(drawMonolith);
      }
    }

    function unmountMonolith() {
      if (monoRaf) { cancelAnimationFrame(monoRaf); monoRaf = 0; }
      document.getElementById(MONOLITH_ID)?.remove?.();
    }

    function mountSnowfall() {
      if (stopped || !document.body) return;
      if (document.getElementById(SNOW_ID)) return;
      var cvs = document.createElement('canvas');
      cvs.id = SNOW_ID;
      cvs.setAttribute('data-agy-hakimi-own', '1');
      cvs.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;';
      document.body.appendChild(cvs);

      var sctx = cvs.getContext('2d', { alpha: true });
      var flakes = [];
      for (var i = 0; i < 42; i++) {
        flakes.push({
          x: Math.random(),
          y: Math.random(),
          r: 1.2 + Math.random() * 2.1,
          vy: 0.00018 + Math.random() * 0.00028,
          vx: (Math.random() - 0.5) * 0.00014,
          col: i % 3 === 0 ? 'rgba(138,184,255,0.45)' : i % 3 === 1 ? 'rgba(244,216,152,0.42)' : 'rgba(245,166,216,0.42)'
        });
      }

      function tickSnow(now) {
        if (stopped || !state.snowfallEnabled || !cvs.isConnected) { snowRaf = 0; return; }
        snowRaf = requestAnimationFrame(tickSnow);
        if (document.hidden || now - lastSnowAt < 40) return;
        lastSnowAt = now;
        if (!sctx) return;
        var w = window.innerWidth || 1280;
        var h = window.innerHeight || 720;
        if (cvs.width !== w || cvs.height !== h) { cvs.width = w; cvs.height = h; }
        sctx.clearRect(0, 0, w, h);
        for (var i = 0; i < flakes.length; i++) {
          var f = flakes[i];
          f.y += f.vy * 40;
          f.x += f.vx * 40 + Math.sin(now * 0.001 + i) * 0.0002;
          if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
          if (f.x < 0) f.x = 1;
          if (f.x > 1) f.x = 0;
          sctx.fillStyle = f.col;
          sctx.beginPath();
          sctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
          sctx.fill();
        }
      }
      snowRaf = requestAnimationFrame(tickSnow);
    }

    function unmountSnowfall() {
      if (snowRaf) { cancelAnimationFrame(snowRaf); snowRaf = 0; }
      document.getElementById(SNOW_ID)?.remove?.();
    }

    function update(next) {
      if (next && typeof next === 'object') {
        if (next.monolithEnabled !== undefined) state.monolithEnabled = Boolean(next.monolithEnabled);
        if (next.snowfallEnabled !== undefined) state.snowfallEnabled = Boolean(next.snowfallEnabled);
      }
      if (state.monolithEnabled) mountMonolith();
      else unmountMonolith();
      if (state.snowfallEnabled) mountSnowfall();
      else unmountSnowfall();
      return status();
    }

    function status() {
      return {
        installed: !stopped,
        owner: owner,
        monolithEnabled: state.monolithEnabled,
        snowfallEnabled: state.snowfallEnabled
      };
    }

    function destroy() {
      stopped = true;
      unmountMonolith();
      unmountSnowfall();
      try { delete window[KEY]; } catch { window[KEY] = undefined; }
      return { destroyed: true };
    }

    window[KEY] = { owner: owner, update: update, status: status, destroy: destroy };
    return update(init || {});
  })(${JSON.stringify(payload || {})})`;
}

module.exports = {
  buildHostHakimiMonolithBootstrapScript,
};
