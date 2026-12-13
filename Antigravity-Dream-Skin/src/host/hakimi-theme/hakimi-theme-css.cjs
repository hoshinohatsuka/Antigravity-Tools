'use strict';

/**
 * @file Safe Hakimi Glass Material theme preset CSS & runtime injector
 * (Crystal / Velvet / Aurora presets, grain/silk micro-texture, specular CSS pointer glow, resonance veil).
 * Eliminates expensive document-level relational pseudo-selectors and global 2D canvas prototype hijacking from upstream.
 */

const HAKIMI_THEME_PRESETS = Object.freeze(['off', 'crystal', 'velvet', 'aurora']);

function normalizeHakimiPreset(val) {
  const s = String(val || '').trim().toLowerCase();
  return HAKIMI_THEME_PRESETS.includes(s) ? s : 'off';
}

function buildHakimiThemeCss(opts = {}) {
  const preset = normalizeHakimiPreset(opts.preset);
  if (preset === 'off') return '';

  const origin = String(opts.mediaOrigin || '').replace(/\/+$/, '');
  const token = String(opts.mediaToken || '');
  const q = token ? `?token=${encodeURIComponent(token)}` : '';
  const plateUrl = (name) => (origin ? `url("${origin}/hakimi-theme/plates/${name}${q}")` : 'none');

  const textureOn = opts.textureEnabled !== false;
  const specOn = opts.specularEnabled !== false;

  const presetVars = preset === 'velvet'
    ? `
      --gh-grain-img: ${textureOn ? plateUrl('silk-weave-tile.png') : 'linear-gradient(transparent, transparent)'};
      --gh-grain-size: 64px 64px;
      --gh-spec-core: ${specOn ? 'rgba(252, 232, 192, 0.12)' : 'transparent'};
      --gh-spec-mid: ${specOn ? 'rgba(196, 178, 255, 0.05)' : 'transparent'};
      --gh-glass-a: rgba(11, 17, 40, 0.84);
      --gh-glass-b: rgba(20, 16, 40, 0.82);
      --gh-glass-c: rgba(34, 16, 42, 0.82);
      --gh-line: rgba(236, 218, 180, 0.26);
      --gh-rim-cool: rgba(166, 188, 244, 0.56);
      --gh-rim-warm: rgba(232, 166, 208, 0.52);
    `
    : preset === 'aurora'
      ? `
      --gh-grain-img: ${textureOn ? plateUrl('grain-tile.png') : 'linear-gradient(transparent, transparent)'};
      --gh-grain-size: 128px 128px;
      --gh-spec-core: ${specOn ? 'rgba(190, 230, 255, 0.18)' : 'transparent'};
      --gh-spec-mid: ${specOn ? 'rgba(255, 174, 232, 0.09)' : 'transparent'};
      --gh-glass-a: rgba(16, 32, 76, 0.68);
      --gh-glass-b: rgba(34, 24, 72, 0.64);
      --gh-glass-c: rgba(62, 24, 72, 0.66);
      --gh-line: rgba(214, 228, 255, 0.34);
      --gh-rim-cool: rgba(124, 208, 255, 0.72);
      --gh-rim-warm: rgba(255, 158, 226, 0.68);
    `
      : `
      --gh-grain-img: ${textureOn ? plateUrl('grain-tile.png') : 'linear-gradient(transparent, transparent)'};
      --gh-grain-size: 128px 128px;
      --gh-spec-core: ${specOn ? 'rgba(220, 234, 255, 0.14)' : 'transparent'};
      --gh-spec-mid: ${specOn ? 'rgba(246, 182, 228, 0.06)' : 'transparent'};
      --gh-glass-a: rgba(15, 27, 64, 0.72);
      --gh-glass-b: rgba(28, 22, 58, 0.68);
      --gh-glass-c: rgba(48, 22, 58, 0.70);
      --gh-line: rgba(212, 222, 255, 0.25);
      --gh-rim-cool: rgba(154, 198, 255, 0.62);
      --gh-rim-warm: rgba(248, 170, 222, 0.58);
    `;

  return `
    html[data-agy-hakimi-preset="${preset}"] {
      ${presetVars}
    }
    html[data-agy-hakimi-preset="${preset}"] .monolith-workbench .part.sidebar,
    html[data-agy-hakimi-preset="${preset}"] .monolith-workbench .part.auxiliarybar {
      background-image:
        radial-gradient(320px circle at var(--gh-mx, -999px) var(--gh-my, -999px), var(--gh-spec-core), var(--gh-spec-mid) 46%, transparent 74%),
        var(--gh-grain-img),
        linear-gradient(150deg, var(--gh-glass-a) 0%, var(--gh-glass-b) 54%, var(--gh-glass-c) 100%) !important;
      background-size: 100% 100%, var(--gh-grain-size), 100% 100%;
      border-color: var(--gh-line) !important;
    }
    html[data-agy-hakimi-preset="${preset}"] .monolith-workbench [class*="composer"],
    html[data-agy-hakimi-preset="${preset}"] .monolith-workbench textarea[data-testid] {
      border-color: var(--gh-line) !important;
      box-shadow: 0 4px 18px rgba(4, 8, 24, 0.26), inset 0 1px 0 rgba(232, 240, 255, 0.14);
    }
    #agy-hakimi-resonance-veil {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2;
      background:
        radial-gradient(480px circle at var(--gh-mx, 50%) var(--gh-my, 35%), var(--gh-spec-core), transparent 68%),
        radial-gradient(ellipse 68% 52% at 10% 0%, rgba(132, 178, 255, 0.08), transparent 65%),
        radial-gradient(ellipse 64% 52% at 92% 100%, rgba(248, 160, 218, 0.08), transparent 65%);
      mix-blend-mode: screen;
      transition: opacity 0.25s ease;
    }
  `;
}

function buildHostHakimiThemeBootstrapScript(payload = {}) {
  return `(function(init){
    var KEY = '__agyHakimiThemeV1';
    var STYLE_ID = 'agy-hakimi-theme-style';
    var VEIL_ID = 'agy-hakimi-resonance-veil';
    var owner = (init && init.owner) ? String(init.owner) : 'agy-hakimi-theme';

    try {
      if (window[KEY] && window[KEY].owner === owner) {
        return window[KEY].update(init || {});
      }
      if (window[KEY] && typeof window[KEY].destroy === 'function') {
        window[KEY].destroy();
      }
    } catch {}

    var cur = {
      preset: 'off',
      textureEnabled: true,
      specularEnabled: true,
      veilEnabled: false,
      mediaOrigin: '',
      mediaToken: '',
    };
    var stopped = false;
    var lastMoveAt = 0;

    function normPreset(v) {
      var s = String(v || '').trim().toLowerCase();
      return (s === 'crystal' || s === 'velvet' || s === 'aurora') ? s : 'off';
    }

    var buildCss = ${buildHakimiThemeCss.toString()};

    function onPointerMove(e) {
      if (stopped || !cur.specularEnabled || cur.preset === 'off') return;
      var now = performance.now();
      if (now - lastMoveAt < 32) return;
      lastMoveAt = now;
      document.documentElement.style.setProperty('--gh-mx', Math.round(e.clientX) + 'px');
      document.documentElement.style.setProperty('--gh-my', Math.round(e.clientY) + 'px');
    }

    function applyDom() {
      if (stopped || !document.head || !document.body) return status();
      var root = document.documentElement;
      if (cur.preset === 'off') {
        delete root.dataset.agyHakimiPreset;
        var oldStyle = document.getElementById(STYLE_ID);
        if (oldStyle) oldStyle.remove();
        var oldVeil = document.getElementById(VEIL_ID);
        if (oldVeil) oldVeil.remove();
        return status();
      }
      root.dataset.agyHakimiPreset = cur.preset;
      var styleEl = document.getElementById(STYLE_ID);
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = STYLE_ID;
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = buildCss(cur);

      var veilEl = document.getElementById(VEIL_ID);
      if (cur.veilEnabled) {
        if (!veilEl) {
          veilEl = document.createElement('div');
          veilEl.id = VEIL_ID;
          veilEl.setAttribute('data-agy-hakimi-own', '1');
          document.body.appendChild(veilEl);
        }
      } else if (veilEl) {
        veilEl.remove();
      }
      return status();
    }

    function update(next) {
      if (!next || typeof next !== 'object') return status();
      if (next.preset !== undefined) cur.preset = normPreset(next.preset);
      if (next.textureEnabled !== undefined) cur.textureEnabled = Boolean(next.textureEnabled);
      if (next.specularEnabled !== undefined) cur.specularEnabled = Boolean(next.specularEnabled);
      if (next.veilEnabled !== undefined) cur.veilEnabled = Boolean(next.veilEnabled);
      if (typeof next.mediaOrigin === 'string') cur.mediaOrigin = next.mediaOrigin;
      if (typeof next.mediaToken === 'string') cur.mediaToken = next.mediaToken;
      return applyDom();
    }

    function status() {
      return {
        installed: !stopped,
        owner: owner,
        preset: cur.preset,
        veilMounted: Boolean(document.getElementById(VEIL_ID)),
      };
    }

    function destroy() {
      stopped = true;
      window.removeEventListener('pointermove', onPointerMove);
      delete document.documentElement.dataset.agyHakimiPreset;
      document.documentElement.style.removeProperty('--gh-mx');
      document.documentElement.style.removeProperty('--gh-my');
      document.getElementById(STYLE_ID)?.remove?.();
      document.getElementById(VEIL_ID)?.remove?.();
      try { delete window[KEY]; } catch { window[KEY] = undefined; }
      return { destroyed: true };
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window[KEY] = { owner: owner, update: update, status: status, destroy: destroy };
    return update(init || {});
  })(${JSON.stringify(payload || {})})`;
}

module.exports = {
  HAKIMI_THEME_PRESETS,
  normalizeHakimiPreset,
  buildHakimiThemeCss,
  buildHostHakimiThemeBootstrapScript,
};
