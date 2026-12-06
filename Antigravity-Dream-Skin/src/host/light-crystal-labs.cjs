/**
 * @file G-011 Light Crystal Optical Cards Lab (liquid / prism / depth) Runtime (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/light-crystal-labs/card-liquid.mjs, card-prism.mjs & card-depth.mjs)
 * under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Strictly enforces zero-blur invariant when zeroBlur=true, skips browser-hole/webview/iframe,
 * avoids relational pseudo-selectors and innerText, and caps Canvas DPR <= 1.25.
 */

const LIGHT_CRYSTAL_LAB_MODES = Object.freeze(['off', 'liquid', 'prism', 'depth']);

const LIGHT_CRYSTAL_CARDS = Object.freeze({
  liquid: {
    id: 'liquid',
    label: '① A+C 液态棱镜',
    subtitle: '高折射锐利水晶 × 边缘折射聚焦光泽 × 三棱镜焦散',
  },
  prism: {
    id: 'prism',
    label: '② 厚晶棱脊',
    subtitle: '整切光学玻璃侧栏 × 立体折射棱脊',
  },
  depth: {
    id: 'depth',
    label: '③ 极光晶柱',
    subtitle: '冷玉极光锚点侧栏 × 空明主区反差',
  },
});

function normalizeLightCrystalMode(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return LIGHT_CRYSTAL_LAB_MODES.includes(s) ? s : 'off';
}

function buildLightCrystalCss(mode, options = {}) {
  const m = normalizeLightCrystalMode(mode);
  if (m === 'off') return '';
  const zeroBlur = Boolean(options.zeroBlur);
  const blurLine = (px, sat) =>
    zeroBlur
      ? 'backdrop-filter: none !important; -webkit-backdrop-filter: none !important;'
      : `backdrop-filter: blur(${px}px) saturate(${sat}%) !important; -webkit-backdrop-filter: blur(${px}px) saturate(${sat}%) !important;`;

  const cardSelector = '.surface-composer-card, [data-testid="user-message-bubble"], .agy-user-bubble, [data-testid="changed-files-card"], [data-testid="artifact-card"], .artifact-card';
  const ctrlSelector = '[data-testid="worked-for-collapsible"], [data-testid="tool-group-collapsible"], [data-testid="thinking-collapsible-trigger"], [data-testid="model-selector-trigger"]';

  if (m === 'liquid') {
    return `
html[data-agy-crystal-lab="liquid"] #agy-light-crystal-canvas {
  position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0;
}
html[data-agy-crystal-lab="liquid"] :is(${cardSelector}) {
  border: 1px solid rgba(56, 189, 248, 0.34) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), -1px 0 0 rgba(255, 60, 120, 0.24), 1px 0 0 rgba(40, 170, 255, 0.26), 0 14px 28px -12px rgba(14, 165, 233, 0.28) !important;
  ${blurLine(18, 165)}
}
html[data-agy-crystal-lab="liquid"] :is(${ctrlSelector}) {
  border-color: rgba(14, 165, 233, 0.32) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.52), 0 4px 12px -6px rgba(14, 165, 233, 0.24) !important;
  ${blurLine(14, 160)}
}
html[data-agy-crystal-lab="liquid"] [data-agy-side-panel-glass="1"]:not([data-has-browser-hole="true"]) {
  border-left: 1px solid rgba(56, 189, 248, 0.32) !important;
  ${blurLine(18, 175)}
}`;
  }

  if (m === 'prism') {
    return `
html[data-agy-crystal-lab="prism"] #agy-light-crystal-canvas {
  position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0;
}
html[data-agy-crystal-lab="prism"] :is(${cardSelector}, ${ctrlSelector}) {
  border: 1.5px solid rgba(255, 255, 255, 0.56) !important;
  box-shadow: inset 1.5px 0 0 rgba(56, 189, 248, 0.45), inset -1.5px 0 0 rgba(167, 139, 250, 0.42), inset 0 1.5px 0 rgba(255, 255, 255, 0.7), 0 12px 28px -10px rgba(14, 165, 233, 0.24) !important;
  ${blurLine(18, 155)}
}`;
  }

  return `
html[data-agy-crystal-lab="depth"] #agy-light-crystal-canvas {
  position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0;
}
html[data-agy-crystal-lab="depth"] :is(${cardSelector}, ${ctrlSelector}) {
  border: 1px solid rgba(255, 255, 255, 0.45) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 14px 28px -10px rgba(24, 52, 102, 0.22) !important;
  ${blurLine(18, 155)}
}`;
}

function buildHostLightCrystalRuntimeSource() {
  return `(function initAgyLightCrystal(payload) {
  const KEY = '__agyLightCrystalV1';
  const STYLE_ID = 'agy-light-crystal-style-v1';
  const CANVAS_ID = 'agy-light-crystal-canvas';

  const initObj = payload && typeof payload === 'object' ? payload : {};
  if (window[KEY] && typeof window[KEY].update === 'function') {
    if (window[KEY].owner === initObj.owner) return window[KEY].update(initObj);
    try { window[KEY].destroy(); } catch {}
  }

  const LIGHT_CRYSTAL_LAB_MODES = ${JSON.stringify(LIGHT_CRYSTAL_LAB_MODES)};
  ${normalizeLightCrystalMode.toString()}
  ${buildLightCrystalCss.toString()}

  const owner = String(initObj.owner || 'agy-tools');
  let mode = normalizeLightCrystalMode(initObj.mode);
  let zeroBlur = Boolean(initObj.zeroBlur);
  let stopped = false;
  let raf = 0;
  let lastDraw = 0;
  let simTime = 0;
  const markedPanels = new Set();

  function stopCanvas() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function clearMarks() {
    for (const el of markedPanels) {
      try { el.removeAttribute?.('data-agy-side-panel-glass'); } catch {}
    }
    markedPanels.clear();
  }

  function markSafeSidePanels() {
    clearMarks();
    if (mode === 'off') return;
    document.querySelectorAll('[data-side-panel-body], [data-testid="side-panel"]').forEach((el) => {
      if (el.getAttribute?.('data-has-browser-hole') === 'true') return;
      if (el.querySelector?.('[data-has-browser-hole="true"], webview, iframe')) return;
      el.setAttribute('data-agy-side-panel-glass', '1');
      markedPanels.add(el);
    });
  }

  function renderCanvas() {
    stopCanvas();
    const existing = document.getElementById(CANVAS_ID);
    if (stopped || mode === 'off') {
      existing?.remove?.();
      return;
    }
    let cvs = existing;
    if (!cvs) {
      cvs = document.createElement('canvas');
      cvs.id = CANVAS_ID;
      cvs.setAttribute('data-agy-lc-own', '1');
      document.body.prepend(cvs);
    }
    const ctx2d = cvs.getContext('2d');
    if (!ctx2d) return;

    const reducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const drawFrame = (tSec) => {
      const w = window.innerWidth || 1280;
      const h = window.innerHeight || 800;
      const dpr = Math.min(1.25, Math.max(1, Number(window.devicePixelRatio) || 1));
      if (cvs.width !== Math.round(w * dpr) || cvs.height !== Math.round(h * dpr)) {
        cvs.width = Math.round(w * dpr);
        cvs.height = Math.round(h * dpr);
      }
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.clearRect(0, 0, w, h);
      const px = w * (0.5 + Math.sin(tSec * 0.2) * 0.04);
      const py = h * 0.96;
      const rad = ctx2d.createRadialGradient(px, py, 0, px, py, Math.max(w, h) * 0.36);
      if (mode === 'prism') {
        rad.addColorStop(0, 'rgba(139, 92, 246, 0.16)');
        rad.addColorStop(0.5, 'rgba(56, 189, 248, 0.10)');
        rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      } else if (mode === 'depth') {
        rad.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
        rad.addColorStop(0.5, 'rgba(167, 139, 250, 0.08)');
        rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      } else {
        rad.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
        rad.addColorStop(0.45, 'rgba(244, 114, 182, 0.08)');
        rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      }
      ctx2d.fillStyle = rad;
      ctx2d.fillRect(0, h * 0.48, w, h * 0.52);
    };

    if (document.hidden || reducedMotion) {
      if (!document.hidden) drawFrame(0);
      return;
    }

    const tick = (now) => {
      raf = 0;
      if (stopped || mode === 'off' || document.hidden) return;
      if (now - lastDraw >= 66) {
        const dt = lastDraw ? Math.min(0.05, (now - lastDraw) / 1000) : 0.016;
        lastDraw = now;
        simTime += dt;
        drawFrame(simTime);
      }
      raf = requestAnimationFrame(tick);
    };
    drawFrame(simTime);
    raf = requestAnimationFrame(tick);
  }

  function syncAll() {
    if (stopped) return;
    if (mode === 'off') {
      document.documentElement.removeAttribute('data-agy-crystal-lab');
      document.getElementById(STYLE_ID)?.remove?.();
      clearMarks();
      stopCanvas();
      document.getElementById(CANVAS_ID)?.remove?.();
      return;
    }
    document.documentElement.setAttribute('data-agy-crystal-lab', mode);
    let st = document.getElementById(STYLE_ID);
    const css = buildLightCrystalCss(mode, { zeroBlur });
    if (!st) {
      st = document.createElement('style');
      st.id = STYLE_ID;
      st.setAttribute('data-agy-lc-own', '1');
      (document.head || document.documentElement).appendChild(st);
    }
    if (st.textContent !== css) st.textContent = css;
    markSafeSidePanels();
    renderCanvas();
  }

  function onVisibility() {
    if (document.hidden) stopCanvas();
    else renderCanvas();
  }

  function update(nextPayload) {
    const p = nextPayload && typeof nextPayload === 'object' ? nextPayload : {};
    if (p.mode !== undefined) mode = normalizeLightCrystalMode(p.mode);
    if (p.zeroBlur !== undefined) zeroBlur = Boolean(p.zeroBlur);
    syncAll();
    return status();
  }

  function status() {
    return {
      installed: !stopped,
      owner,
      mode,
      zeroBlur,
      canvasMounted: Boolean(document.getElementById(CANVAS_ID)),
      markedSidePanels: markedPanels.size,
    };
  }

  function destroy() {
    stopped = true;
    stopCanvas();
    clearMarks();
    document.removeEventListener('visibilitychange', onVisibility);
    document.documentElement.removeAttribute('data-agy-crystal-lab');
    document.querySelectorAll('[data-agy-lc-own="1"], #' + STYLE_ID).forEach((el) => el.remove?.());
    try { delete window[KEY]; } catch { window[KEY] = undefined; }
    return { destroyed: true };
  }

  document.addEventListener('visibilitychange', onVisibility);
  syncAll();
  window[KEY] = { owner, update, status, destroy };
  return window[KEY].status();
})`;
}

function buildHostLightCrystalBootstrapScript(payload = {}) {
  return `(${buildHostLightCrystalRuntimeSource()})(${JSON.stringify(payload || {})})`;
}

module.exports = {
  LIGHT_CRYSTAL_LAB_MODES,
  LIGHT_CRYSTAL_CARDS,
  normalizeLightCrystalMode,
  buildLightCrystalCss,
  buildHostLightCrystalRuntimeSource,
  buildHostLightCrystalBootstrapScript,
};
