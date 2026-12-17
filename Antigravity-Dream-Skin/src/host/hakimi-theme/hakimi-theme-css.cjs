'use strict';

/**
 * @file Safe Hakimi Glass Material theme preset CSS & runtime injector
 * (Crystal / Velvet / Aurora presets, 7 physical micro-texture plates, bgDim/bgBlur glass engine,
 * leaf-node CSS specular pointer glow, and 10-mode Resonance Veil overlay).
 * Targets real Antigravity host selectors cleanly without document-level relational selectors
 * or global 2D canvas prototype hijacking.
 */

const HAKIMI_THEME_PRESETS = Object.freeze(['off', 'crystal', 'velvet', 'aurora']);
const HAKIMI_VEIL_MODES = Object.freeze([
  'default',
  'twinstar',
  'zerog',
  'konami',
  'midnight',
  'gold',
  'matrix',
  'alert',
  'sunset',
  'deepsea',
  'ojou',
]);

function normalizeHakimiPreset(val) {
  const s = String(val || '').trim().toLowerCase();
  return HAKIMI_THEME_PRESETS.includes(s) ? s : 'off';
}

function normalizeHakimiVeilMode(val) {
  const raw = String(val || '').trim().toLowerCase();
  const alias = {
    dawn_chorus: 'sunset',
    sunset_glow: 'sunset',
    prism_trinity: 'twinstar',
    lucky_jackpot: 'gold',
    bond_contract: 'twinstar',
    grand_constellation: 'konami',
    musicbox: 'twinstar',
  }[raw] || raw;
  return HAKIMI_VEIL_MODES.includes(alias) ? alias : 'default';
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
  const bgDimNum = Number.isFinite(Number(opts.bgDim)) ? Math.max(0, Math.min(0.85, Number(opts.bgDim))) : 0.18;
  const bgBlurNum = Number.isFinite(Number(opts.bgBlur)) ? Math.round(Math.max(0, Math.min(40, Number(opts.bgBlur)))) : 14;

  const presetVars = preset === 'velvet'
    ? `
      --gh-grain-img: ${textureOn ? plateUrl('silk-weave-tile.png') : 'linear-gradient(transparent, transparent)'};
      --gh-grain-size: 64px 64px;
      --gh-spec-core: ${specOn ? 'rgba(252, 232, 192, 0.12)' : 'transparent'};
      --gh-spec-mid: ${specOn ? 'rgba(196, 178, 255, 0.05)' : 'transparent'};
      --gh-glass-a: rgba(11, 17, 40, 0.84);
      --gh-glass-b: rgba(20, 16, 40, 0.82);
      --gh-glass-c: rgba(34, 16, 42, 0.82);
      --gh-line: rgba(236, 218, 180, 0.28);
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

  const plateSidebar = textureOn ? plateUrl('sidebar-plate.png') : 'linear-gradient(transparent, transparent)';
  const plateComposer = textureOn ? plateUrl('composer-plate.png') : 'linear-gradient(transparent, transparent)';
  const plateBubble = textureOn ? plateUrl('bubble-plate.png') : 'linear-gradient(transparent, transparent)';
  const plateCard = textureOn ? plateUrl('card-plate.png') : 'linear-gradient(transparent, transparent)';
  const platePanel = textureOn ? plateUrl('panel-plate.png') : 'linear-gradient(transparent, transparent)';

  const sidebarSel = [
    `html[data-agy-hakimi-preset="${preset}"] aside`,
    `html[data-agy-hakimi-preset="${preset}"] [role="navigation"]`,
    `html[data-agy-hakimi-preset="${preset}"] [data-testid="conversation-list-sidebar"]`,
    `html[data-agy-hakimi-preset="${preset}"] .bg-sidebar`,
    `html[data-agy-hakimi-preset="${preset}"] .monolith-workbench .part.sidebar`,
    `html[data-agy-hakimi-preset="${preset}"] .monolith-workbench .part.auxiliarybar`,
  ].join(',\n    ');

  const composerSel = [
    `html[data-agy-hakimi-preset="${preset}"] .surface-composer`,
    `html[data-agy-hakimi-preset="${preset}"] [data-testid="agent-input-box"]`,
    `html[data-agy-hakimi-preset="${preset}"] .monolith-workbench [class*="composer"]`,
    `html[data-agy-hakimi-preset="${preset}"] .monolith-workbench textarea[data-testid]`,
  ].join(',\n    ');

  const bubbleSel = [
    `html[data-agy-hakimi-preset="${preset}"] .agy-user-bubble-frame`,
    `html[data-agy-hakimi-preset="${preset}"] [data-testid="user-message-bubble"]`,
  ].join(',\n    ');

  const cardSel = [
    `html[data-agy-hakimi-preset="${preset}"] [data-agy-dream-card]`,
    `html[data-agy-hakimi-preset="${preset}"] [data-agy-dream-segment]`,
    `html[data-agy-hakimi-preset="${preset}"] .agy-sheet pre`,
  ].join(',\n    ');

  const panelSel = [
    `html[data-agy-hakimi-preset="${preset}"] [role="dialog"]:not([data-agy-tools-ui])`,
    `html[data-agy-hakimi-preset="${preset}"] [role="menu"]:not([data-agy-tools-ui])`,
    `html[data-agy-hakimi-preset="${preset}"] [role="listbox"]:not([data-agy-tools-ui])`,
  ].join(',\n    ');

  return `
    html[data-agy-hakimi-preset="${preset}"] {
      ${presetVars}
      --gh-bg-dim: ${bgDimNum.toFixed(2)};
      --gh-bg-blur: ${bgBlurNum}px;
      --gh-veil-a: rgba(132, 178, 255, 0.10);
      --gh-veil-b: rgba(248, 160, 218, 0.09);
      --gh-veil-ring: rgba(154, 198, 255, 0.14);
    }
    html[data-agy-hakimi-veil="twinstar"] {
      --gh-veil-a: rgba(138, 184, 255, 0.18);
      --gh-veil-b: rgba(245, 166, 216, 0.16);
      --gh-veil-ring: rgba(244, 216, 152, 0.16);
    }
    html[data-agy-hakimi-veil="zerog"] {
      --gh-veil-a: rgba(96, 165, 250, 0.18);
      --gh-veil-b: rgba(196, 181, 253, 0.14);
      --gh-veil-ring: rgba(125, 211, 252, 0.20);
    }
    html[data-agy-hakimi-veil="konami"] {
      --gh-veil-a: rgba(129, 140, 248, 0.22);
      --gh-veil-b: rgba(244, 114, 182, 0.20);
      --gh-veil-ring: rgba(251, 191, 36, 0.20);
    }
    html[data-agy-hakimi-veil="midnight"] {
      --gh-veil-a: rgba(49, 46, 129, 0.24);
      --gh-veil-b: rgba(88, 28, 135, 0.20);
      --gh-veil-ring: rgba(165, 180, 252, 0.16);
    }
    html[data-agy-hakimi-veil="gold"] {
      --gh-veil-a: rgba(251, 191, 36, 0.18);
      --gh-veil-b: rgba(245, 158, 11, 0.14);
      --gh-veil-ring: rgba(254, 240, 138, 0.20);
    }
    html[data-agy-hakimi-veil="matrix"] {
      --gh-veil-a: rgba(16, 185, 129, 0.20);
      --gh-veil-b: rgba(6, 95, 70, 0.18);
      --gh-veil-ring: rgba(110, 231, 183, 0.20);
    }
    html[data-agy-hakimi-veil="alert"] {
      --gh-veil-a: rgba(244, 63, 94, 0.22);
      --gh-veil-b: rgba(225, 29, 72, 0.16);
      --gh-veil-ring: rgba(253, 164, 175, 0.22);
    }
    html[data-agy-hakimi-veil="sunset"] {
      --gh-veil-a: rgba(251, 146, 60, 0.18);
      --gh-veil-b: rgba(244, 114, 182, 0.18);
      --gh-veil-ring: rgba(253, 186, 116, 0.18);
    }
    html[data-agy-hakimi-veil="deepsea"] {
      --gh-veil-a: rgba(14, 165, 233, 0.20);
      --gh-veil-b: rgba(29, 78, 216, 0.20);
      --gh-veil-ring: rgba(103, 232, 249, 0.18);
    }
    html[data-agy-hakimi-veil="ojou"] {
      --gh-veil-a: rgba(249, 115, 22, 0.17);
      --gh-veil-b: rgba(217, 119, 6, 0.16);
      --gh-veil-ring: rgba(253, 230, 138, 0.20);
    }

    ${sidebarSel} {
      background-color: transparent !important;
      background-image:
        var(--gh-grain-img),
        ${plateSidebar},
        linear-gradient(150deg, var(--gh-glass-a) 0%, var(--gh-glass-b) 54%, var(--gh-glass-c) 100%) !important;
      background-size: var(--gh-grain-size), cover, 100% 100% !important;
      border-color: var(--gh-line) !important;
      backdrop-filter: blur(var(--gh-bg-blur, 14px)) !important;
      box-shadow: inset -1px 0 0 var(--gh-line);
    }

    ${composerSel} {
      background-color: transparent !important;
      background-image:
        var(--gh-grain-img),
        ${plateComposer},
        linear-gradient(145deg, var(--gh-glass-a) 0%, var(--gh-glass-b) 58%, var(--gh-glass-c) 100%) !important;
      background-size: var(--gh-grain-size), cover, 100% 100% !important;
      border: 1px solid var(--gh-line) !important;
      border-radius: 20px !important;
      backdrop-filter: blur(var(--gh-bg-blur, 14px)) !important;
      box-shadow: 0 8px 26px rgba(4, 8, 24, 0.30), inset 0 1px 0 var(--gh-rim-cool), inset 0 0 0 1px rgba(232, 240, 255, 0.10) !important;
    }

    ${bubbleSel} {
      background-image:
        var(--gh-grain-img),
        ${plateBubble},
        linear-gradient(135deg, var(--gh-glass-b), var(--gh-glass-c)) !important;
      background-size: var(--gh-grain-size), cover, 100% 100% !important;
      border-color: var(--gh-line) !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 4px 16px rgba(6, 10, 28, 0.22);
    }

    ${cardSel} {
      background-image:
        var(--gh-grain-img),
        ${plateCard},
        linear-gradient(155deg, rgba(14, 22, 52, 0.72), rgba(34, 20, 52, 0.68)) !important;
      background-size: var(--gh-grain-size), cover, 100% 100% !important;
      border-color: var(--gh-line) !important;
    }

    ${panelSel} {
      background-color: transparent !important;
      background-image:
        var(--gh-grain-img),
        ${platePanel},
        linear-gradient(155deg, var(--gh-glass-a), var(--gh-glass-c)) !important;
      background-size: var(--gh-grain-size), cover, 100% 100% !important;
      border: 1px solid var(--gh-line) !important;
      backdrop-filter: blur(var(--gh-bg-blur, 14px)) !important;
      box-shadow: 0 14px 36px rgba(4, 8, 28, 0.42), inset 0 1px 0 var(--gh-rim-warm) !important;
    }

    #agy-hakimi-specular-layer {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2;
      mix-blend-mode: screen;
      background: radial-gradient(360px circle at var(--gh-mx, -999px) var(--gh-my, -999px), var(--gh-spec-core), var(--gh-spec-mid) 48%, transparent 74%);
      transition: opacity 0.2s ease;
    }

    #agy-hakimi-resonance-veil {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2;
      background:
        linear-gradient(180deg, rgba(6, 10, 26, var(--gh-bg-dim, 0.18)), rgba(8, 12, 30, calc(var(--gh-bg-dim, 0.18) * 1.15))),
        radial-gradient(480px circle at var(--gh-mx, 50%) var(--gh-my, 35%), var(--gh-veil-ring), transparent 68%),
        radial-gradient(ellipse 68% 52% at 10% 0%, var(--gh-veil-a), transparent 65%),
        radial-gradient(ellipse 64% 52% at 92% 100%, var(--gh-veil-b), transparent 65%);
      mix-blend-mode: screen;
      transition: opacity 0.25s ease;
    }
  `;
}

function buildHostHakimiThemeBootstrapScript(payload = {}) {
  return `(function(init){
    var KEY = '__agyHakimiThemeV1';
    var STYLE_ID = 'agy-hakimi-theme-style';
    var SPEC_ID = 'agy-hakimi-specular-layer';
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
      veilMode: 'default',
      bgDim: 0.18,
      bgBlur: 14,
      mediaOrigin: '',
      mediaToken: '',
    };
    var stopped = false;
    var lastMoveAt = 0;
    var fxTimer = null;
    var transientFx = '';

    var normPreset = ${normalizeHakimiPreset.toString()};
    var HAKIMI_THEME_PRESETS = ${JSON.stringify(HAKIMI_THEME_PRESETS)};
    var normVeil = ${normalizeHakimiVeilMode.toString()};
    var HAKIMI_VEIL_MODES = ${JSON.stringify(HAKIMI_VEIL_MODES)};
    function normalizeHakimiPreset(v) { return normPreset(v); }
    function normalizeHakimiVeilMode(v) { return normVeil(v); }
    var buildCss = ${buildHakimiThemeCss.toString()};

    function onPointerMove(e) {
      if (stopped || !cur.specularEnabled || cur.preset === 'off') return;
      var now = performance.now();
      if (now - lastMoveAt < 32) return;
      lastMoveAt = now;
      var mx = Math.round(e.clientX) + 'px';
      var my = Math.round(e.clientY) + 'px';
      var specEl = document.getElementById(SPEC_ID);
      if (specEl) {
        specEl.style.setProperty('--gh-mx', mx);
        specEl.style.setProperty('--gh-my', my);
      }
      var veilEl = document.getElementById(VEIL_ID);
      if (veilEl) {
        veilEl.style.setProperty('--gh-mx', mx);
        veilEl.style.setProperty('--gh-my', my);
      }
    }

    function applyDom() {
      if (stopped || !document.head || !document.body) return status();
      var root = document.documentElement;
      if (cur.preset === 'off') {
        delete root.dataset.agyHakimiPreset;
        delete root.dataset.agyHakimiVeil;
        document.getElementById(STYLE_ID)?.remove?.();
        document.getElementById(SPEC_ID)?.remove?.();
        document.getElementById(VEIL_ID)?.remove?.();
        return status();
      }
      root.dataset.agyHakimiPreset = cur.preset;
      var activeVeil = transientFx || cur.veilMode || 'default';
      if (activeVeil && activeVeil !== 'default') root.dataset.agyHakimiVeil = activeVeil;
      else delete root.dataset.agyHakimiVeil;

      var styleEl = document.getElementById(STYLE_ID);
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = STYLE_ID;
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = buildCss(cur);

      var specEl = document.getElementById(SPEC_ID);
      if (cur.specularEnabled) {
        if (!specEl) {
          specEl = document.createElement('div');
          specEl.id = SPEC_ID;
          specEl.setAttribute('data-agy-hakimi-own', '1');
          document.body.appendChild(specEl);
        }
      } else if (specEl) {
        specEl.remove();
      }

      var veilEl = document.getElementById(VEIL_ID);
      if (cur.veilEnabled || Boolean(transientFx)) {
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
      if (next.veilMode !== undefined) cur.veilMode = normVeil(next.veilMode);
      if (next.bgDim !== undefined && Number.isFinite(Number(next.bgDim))) {
        cur.bgDim = Math.round(Math.max(0, Math.min(0.85, Number(next.bgDim))) * 100) / 100;
      }
      if (next.bgBlur !== undefined && Number.isFinite(Number(next.bgBlur))) {
        cur.bgBlur = Math.round(Math.max(0, Math.min(40, Number(next.bgBlur))));
      }
      if (typeof next.mediaOrigin === 'string') cur.mediaOrigin = next.mediaOrigin;
      if (typeof next.mediaToken === 'string') cur.mediaToken = next.mediaToken;
      return applyDom();
    }

    function triggerFx(fxKind, durMs) {
      if (stopped || cur.preset === 'off') return { ok: false, reason: 'preset-off' };
      if (fxTimer) { clearTimeout(fxTimer); fxTimer = null; }
      transientFx = normVeil(fxKind);
      applyDom();
      var ttl = Math.max(1200, Math.min(12000, Math.round(Number(durMs) || 5200)));
      fxTimer = setTimeout(function() {
        fxTimer = null;
        transientFx = '';
        if (!stopped) applyDom();
      }, ttl);
      return { ok: true, veil: transientFx, durMs: ttl };
    }

    function status() {
      return {
        installed: !stopped,
        owner: owner,
        preset: cur.preset,
        veilMode: transientFx || cur.veilMode,
        bgDim: cur.bgDim,
        bgBlur: cur.bgBlur,
        specularMounted: Boolean(document.getElementById(SPEC_ID)),
        veilMounted: Boolean(document.getElementById(VEIL_ID)),
      };
    }

    function destroy() {
      stopped = true;
      if (fxTimer) { clearTimeout(fxTimer); fxTimer = null; }
      transientFx = '';
      window.removeEventListener('pointermove', onPointerMove);
      delete document.documentElement.dataset.agyHakimiPreset;
      delete document.documentElement.dataset.agyHakimiVeil;
      document.getElementById(STYLE_ID)?.remove?.();
      document.getElementById(SPEC_ID)?.remove?.();
      document.getElementById(VEIL_ID)?.remove?.();
      try { delete window[KEY]; } catch { window[KEY] = undefined; }
      return { destroyed: true };
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window[KEY] = { owner: owner, update: update, triggerFx: triggerFx, status: status, destroy: destroy };
    return update(init || {});
  })(${JSON.stringify(payload || {})})`;
}

module.exports = {
  HAKIMI_THEME_PRESETS,
  HAKIMI_VEIL_MODES,
  normalizeHakimiPreset,
  normalizeHakimiVeilMode,
  buildHakimiThemeCss,
  buildHostHakimiThemeBootstrapScript,
};
