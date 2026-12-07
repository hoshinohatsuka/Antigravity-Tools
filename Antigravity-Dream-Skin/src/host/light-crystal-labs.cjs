/**
 * @file G-011 / Epoch 7 Light Crystal Optical Cards Lab (SVG feDisplacementMap Liquid Lens / Prism / 8-Slot Depth Ripples, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/light-crystal-labs/card-liquid.mjs, card-prism.mjs, card-depth.mjs & theme-dom-sync.mjs)
 * under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Strictly enforces zero-blur invariant when zeroBlur=true, skips browser-hole/webview/iframe,
 * avoids relational pseudo-selectors and innerText, performs zero inline base64 image literals, and caps Canvas DPR <= 1.25.
 */

const LIGHT_CRYSTAL_LAB_MODES = Object.freeze(['off', 'liquid', 'prism', 'depth']);

const LIGHT_CRYSTAL_CARDS = Object.freeze({
  liquid: {
    id: 'liquid',
    label: '① A+C 液态棱镜',
    subtitle: '真·SVG 法线位移液态折射透镜 × 三棱镜焦散光学奇观',
  },
  prism: {
    id: 'prism',
    label: '② 厚晶棱脊',
    subtitle: '整切光学玻璃侧栏 × 三束色散光棱与菲涅尔切边',
  },
  depth: {
    id: 'depth',
    label: '③ 极光晶柱',
    subtitle: '冷玉极光锚点侧栏 × 8 槽位指针/点击实时水波涟漪',
  },
});

function normalizeLightCrystalMode(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return LIGHT_CRYSTAL_LAB_MODES.includes(s) ? s : 'off';
}

function generateNormalMapPixels(size = 128, rim = 0.16) {
  const n = Math.max(16, Math.min(256, Math.round(Number(size) || 128)));
  const r = Math.max(0.04, Math.min(0.45, Number(rim) || 0.16));
  const data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y += 1) {
    const ny = (y + 0.5) / n;
    const tT = Math.max(0, 1 - ny / r);
    const tB = Math.max(0, 1 - (1 - ny) / r);
    const gy = (tT * tT * (3 - 2 * tT)) - (tB * tB * (3 - 2 * tB));
    for (let x = 0; x < n; x += 1) {
      const nx = (x + 0.5) / n;
      const tL = Math.max(0, 1 - nx / r);
      const tR = Math.max(0, 1 - (1 - nx) / r);
      const gx = (tL * tL * (3 - 2 * tL)) - (tR * tR * (3 - 2 * tR));
      const idx = (y * n + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(128 + gx * 112)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + gy * 112)));
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }
  return data;
}

function createRippleRingBuffer(slotCount = 8) {
  const cap = Math.max(1, Math.min(16, Math.round(Number(slotCount) || 8)));
  const slots = Array.from({ length: cap }, () => ({ a: 0, x: 0, y: 0, t: 0, d: 0, r: 0, al: 0 }));
  let cursor = 0;

  function push(x, y, nowMs, isClick = false) {
    let target = null;
    for (let i = 0; i < cap; i += 1) {
      if (!slots[i].a) {
        target = slots[i];
        break;
      }
    }
    if (!target) {
      target = slots[cursor];
      cursor = (cursor + 1) % cap;
    }
    target.a = 1;
    target.x = Number(x) || 0;
    target.y = Number(y) || 0;
    target.t = Number(nowMs) || 0;
    target.d = isClick ? 1350 : 960;
    target.r = isClick ? 202 : 107;
    target.al = isClick ? 0.38 : 0.22;
    return target;
  }

  function advance(nowMs) {
    let active = 0;
    for (let i = 0; i < cap; i += 1) {
      const s = slots[i];
      if (!s.a) continue;
      const u = (nowMs - s.t) / Math.max(1, s.d);
      if (u >= 1) {
        s.a = 0;
      } else {
        active += 1;
      }
    }
    return active;
  }

  function clear() {
    for (let i = 0; i < cap; i += 1) slots[i].a = 0;
    cursor = 0;
  }

  return {
    capacity: cap,
    slots,
    push,
    advance,
    clear,
    activeCount: (nowMs = null) => (nowMs !== null ? advance(nowMs) : slots.filter((s) => s.a).length),
  };
}

function buildLightCrystalCss(mode, options = {}) {
  const m = normalizeLightCrystalMode(mode);
  if (m === 'off') return '';
  const zeroBlur = Boolean(options.zeroBlur);
  const perfGuard = Boolean(options.performanceGuardEnabled);
  const blurLine = (px, sat, filterId = '') => {
    if (zeroBlur) {
      return 'backdrop-filter: none !important; -webkit-backdrop-filter: none !important;';
    }
    const base = `backdrop-filter: blur(${px}px) saturate(${sat}%) !important; -webkit-backdrop-filter: blur(${px}px) saturate(${sat}%) !important;`;
    if (filterId && !perfGuard) {
      const softBlur = Math.max(7, px - 10);
      return `${base} backdrop-filter: url(#${filterId}) blur(${softBlur}px) saturate(${sat}%) !important;`;
    }
    return base;
  };

  const cardSelector = '.surface-composer-card, [data-testid="user-message-bubble"], .agy-user-bubble, [data-testid="changed-files-card"], [data-testid="artifact-card"], .artifact-card';
  const ctrlSelector = '[data-testid="worked-for-collapsible"], [data-testid="tool-group-collapsible"], [data-testid="thinking-collapsible-trigger"], [data-testid="model-selector-trigger"]';

  if (m === 'liquid') {
    return `
html[data-agy-crystal-lab="liquid"] #agy-light-crystal-canvas {
  position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0;
}
html[data-agy-crystal-lab="liquid"]:not([data-agy-has-browser-hole="1"]) :is(${cardSelector}) {
  border: 1px solid rgba(56, 189, 248, 0.34) !important;
  box-shadow: inset 0 1.5px 0 rgba(255, 255, 255, 0.72), -1px 0 0 rgba(255, 60, 120, 0.24), 1px 0 0 rgba(40, 170, 255, 0.26), 0 14px 28px -12px rgba(14, 165, 233, 0.28) !important;
  ${blurLine(20, 185, 'agy-liquid-lens')}
}
html[data-agy-crystal-lab="liquid"]:not([data-agy-has-browser-hole="1"]) :is(${ctrlSelector}) {
  border-color: rgba(14, 165, 233, 0.32) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.56), 0 4px 12px -6px rgba(14, 165, 233, 0.24) !important;
  ${blurLine(16, 175, 'agy-liquid-lens-soft')}
}
html[data-agy-crystal-lab="liquid"] [data-agy-side-panel-glass="1"]:not([data-has-browser-hole="true"]) {
  border-left: 1px solid rgba(56, 189, 248, 0.34) !important;
  ${blurLine(18, 175, 'agy-liquid-lens-soft')}
}`;
  }

  if (m === 'prism') {
    return `
html[data-agy-crystal-lab="prism"] #agy-light-crystal-canvas {
  position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0;
}
html[data-agy-crystal-lab="prism"]:not([data-agy-has-browser-hole="1"]) :is(${cardSelector}, ${ctrlSelector}) {
  border: 1.5px solid rgba(255, 255, 255, 0.56) !important;
  box-shadow: inset 1.5px 0 0 rgba(56, 189, 248, 0.45), inset -1.5px 0 0 rgba(167, 139, 250, 0.42), inset 0 1.5px 0 rgba(255, 255, 255, 0.7), 0 12px 28px -10px rgba(14, 165, 233, 0.24) !important;
  ${blurLine(18, 155)}
}`;
  }

  return `
html[data-agy-crystal-lab="depth"] #agy-light-crystal-canvas {
  position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0;
}
html[data-agy-crystal-lab="depth"]:not([data-agy-has-browser-hole="1"]) :is(${cardSelector}, ${ctrlSelector}) {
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
  const LENS_SVG_ID = 'agy-liquid-lens-svg';

  const initObj = payload && typeof payload === 'object' ? payload : {};
  if (window[KEY] && typeof window[KEY].update === 'function') {
    if (window[KEY].owner === initObj.owner) return window[KEY].update(initObj);
    try { window[KEY].destroy(); } catch {}
  }

  const LIGHT_CRYSTAL_LAB_MODES = ${JSON.stringify(LIGHT_CRYSTAL_LAB_MODES)};
  ${normalizeLightCrystalMode.toString()}
  ${generateNormalMapPixels.toString()}
  ${createRippleRingBuffer.toString()}
  ${buildLightCrystalCss.toString()}

  const owner = String(initObj.owner || 'agy-tools');
  let mode = normalizeLightCrystalMode(initObj.mode);
  let zeroBlur = Boolean(initObj.zeroBlur);
  let performanceGuardEnabled = Boolean(initObj.performanceGuardEnabled);
  let stopped = false;
  let raf = 0;
  let lastDraw = 0;
  let simTime = 0;
  let ptrBound = false;
  let ptrX = 0;
  let ptrY = 0;
  let lastRippleMoveMs = 0;
  let lastRippleClickMs = 0;
  let lastRippleMoveX = -999;
  let lastRippleMoveY = -999;
  const rippleBuf = createRippleRingBuffer(8);
  const markedPanels = new Set();

  function hasBrowserHole() {
    const hole = document.querySelector('[data-has-browser-hole="true"]');
    document.documentElement.setAttribute('data-agy-has-browser-hole', hole ? '1' : '0');
    return Boolean(hole);
  }

  function removeLiquidSvg() {
    document.getElementById(LENS_SVG_ID)?.remove?.();
  }

  function ensureLiquidRefractionSvg() {
    if (stopped || mode !== 'liquid' || zeroBlur || performanceGuardEnabled || !document.body) {
      removeLiquidSvg();
      return false;
    }
    if (document.getElementById(LENS_SVG_ID)) return true;

    let normalMapUrl = '';
    try {
      const N = 128;
      const off = document.createElement('canvas');
      off.width = N;
      off.height = N;
      const ctx2 = off.getContext ? off.getContext('2d') : null;
      if (ctx2 && typeof ctx2.createImageData === 'function' && typeof ctx2.putImageData === 'function') {
        const img = ctx2.createImageData(N, N);
        const px = generateNormalMapPixels(N, 0.16);
        img.data.set(px);
        ctx2.putImageData(img, 0, 0);
        normalMapUrl = typeof off.toDataURL === 'function' ? off.toDataURL('image/png') : '';
      }
    } catch {}
    if (!normalMapUrl) return false;

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.id = LENS_SVG_ID;
    svg.setAttribute('data-agy-lc-own', '1');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'fixed';
    svg.style.width = '0px';
    svg.style.height = '0px';
    svg.style.pointerEvents = 'none';
    svg.style.visibility = 'hidden';

    const defs = document.createElementNS(ns, 'defs');
    const makeFilter = (id, scale, resName) => {
      const fl = document.createElementNS(ns, 'filter');
      fl.setAttribute('id', id);
      fl.setAttribute('x', '0%');
      fl.setAttribute('y', '0%');
      fl.setAttribute('width', '100%');
      fl.setAttribute('height', '100%');
      fl.setAttribute('color-interpolation-filters', 'sRGB');
      const feImg = document.createElementNS(ns, 'feImage');
      feImg.setAttribute('preserveAspectRatio', 'none');
      feImg.setAttribute('result', resName);
      feImg.setAttribute('href', normalMapUrl);
      const feDisp = document.createElementNS(ns, 'feDisplacementMap');
      feDisp.setAttribute('in', 'SourceGraphic');
      feDisp.setAttribute('in2', resName);
      feDisp.setAttribute('scale', String(scale));
      feDisp.setAttribute('xChannelSelector', 'R');
      feDisp.setAttribute('yChannelSelector', 'G');
      fl.appendChild(feImg);
      fl.appendChild(feDisp);
      return fl;
    };
    defs.appendChild(makeFilter('agy-liquid-lens', 16, 'dm'));
    defs.appendChild(makeFilter('agy-liquid-lens-soft', 9, 'dm2'));
    svg.appendChild(defs);
    document.body.appendChild(svg);
    return true;
  }

  function onPointerMove(e) {
    if (stopped || document.hidden || performanceGuardEnabled) return;
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 800;
    ptrX = Math.max(-1, Math.min(1, ((Number(e.clientX) || 0) / w - 0.5) * 2));
    ptrY = Math.max(-1, Math.min(1, ((Number(e.clientY) || 0) / h - 0.5) * 2));
    if (mode === 'depth') {
      const now = performance.now();
      const x = Number(e.clientX) || 0;
      const y = Number(e.clientY) || 0;
      if (now - lastRippleMoveMs >= 75 && Math.hypot(x - lastRippleMoveX, y - lastRippleMoveY) >= 28) {
        lastRippleMoveMs = now;
        lastRippleMoveX = x;
        lastRippleMoveY = y;
        rippleBuf.push(x, y, simTime * 1000, false);
      }
    }
  }

  function onPointerDown(e) {
    if (stopped || document.hidden || performanceGuardEnabled || mode !== 'depth') return;
    const now = performance.now();
    if (now - lastRippleClickMs < 45) return;
    lastRippleClickMs = now;
    rippleBuf.push(Number(e.clientX) || 0, Number(e.clientY) || 0, simTime * 1000, true);
  }

  function setPointerListening(on) {
    if (on && !ptrBound) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerdown', onPointerDown, { passive: true });
      ptrBound = true;
    } else if (!on && ptrBound) {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      ptrBound = false;
    }
  }

  function stopCanvas() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    setPointerListening(false);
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
      rippleBuf.clear();
      return;
    }
    if (hasBrowserHole()) {
      if (existing) {
        const g = existing.getContext?.('2d');
        g?.clearRect?.(0, 0, existing.width, existing.height);
      }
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

    const reducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || performanceGuardEnabled;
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
      const ox = reducedMotion ? 0 : ptrX * 16;
      const oy = reducedMotion ? 0 : ptrY * 12;

      if (mode === 'prism') {
        const beamXs = [0.14, 0.54, 0.86];
        for (let i = 0; i < beamXs.length; i += 1) {
          const bx = w * beamXs[i] + Math.sin(tSec * 0.14 + i * 2) * 32;
          const grad = ctx2d.createLinearGradient(bx - 60, 0, bx + 60, h);
          grad.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
          grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.22)');
          grad.addColorStop(1, 'rgba(167, 139, 250, 0.08)');
          ctx2d.fillStyle = grad;
          ctx2d.save();
          ctx2d.translate(bx, h * 0.5);
          ctx2d.rotate(0.45);
          ctx2d.fillRect(-52, -h * 0.7, 104, h * 1.4);
          ctx2d.restore();
        }
      } else if (mode === 'depth') {
        const px = w * (0.46 + Math.sin(tSec * 0.22) * 0.05);
        const rad = ctx2d.createRadialGradient(px, h * 0.98, 0, px, h * 0.98, Math.max(w, h) * 0.42);
        rad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
        rad.addColorStop(0.5, 'rgba(139, 92, 246, 0.12)');
        rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx2d.fillStyle = rad;
        ctx2d.fillRect(0, h * 0.45, w, h * 0.55);

        // 8-slot interactive water ripples
        const nowMs = tSec * 1000;
        rippleBuf.advance(nowMs);
        for (let j = 0; j < rippleBuf.slots.length; j += 1) {
          const rp = rippleBuf.slots[j];
          if (!rp.a) continue;
          const u = Math.max(0, Math.min(1, (nowMs - rp.t) / rp.d));
          const v = 1 - u;
          const radR = 8 + rp.r * (1 - v * v);
          const alpha = rp.al * Math.min(1, u * 5.5) * v * v;
          const rg = ctx2d.createRadialGradient(rp.x, rp.y, Math.max(0, radR - 12), rp.x, rp.y, radR + 12);
          rg.addColorStop(0, 'rgba(255,255,255,0)');
          rg.addColorStop(0.5, 'rgba(56,189,248,' + alpha.toFixed(3) + ')');
          rg.addColorStop(0.75, 'rgba(139,92,246,' + (alpha * 0.55).toFixed(3) + ')');
          rg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx2d.fillStyle = rg;
          ctx2d.beginPath();
          ctx2d.arc(rp.x, rp.y, radR + 12, 0, Math.PI * 2);
          ctx2d.fill();
        }
      } else {
        const px = w * (0.5 + Math.sin(tSec * 0.2) * 0.04) + ox;
        const py = h * 0.96 + oy;
        const rad = ctx2d.createRadialGradient(px, py, 0, px, py, Math.max(w, h) * 0.36);
        rad.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
        rad.addColorStop(0.45, 'rgba(244, 114, 182, 0.09)');
        rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx2d.fillStyle = rad;
        ctx2d.fillRect(0, h * 0.48, w, h * 0.52);

        // Specular optical glints
        const glints = [
          [w * 0.34 + ox * 0.4, h * 0.84 + oy * 0.3, 5],
          [w * 0.66 + ox * 0.35, h * 0.87 + oy * 0.3, 4],
        ];
        for (const [gx, gy, gr] of glints) {
          ctx2d.strokeStyle = 'rgba(255, 255, 255, 0.65)';
          ctx2d.lineWidth = 1;
          ctx2d.beginPath();
          ctx2d.moveTo(gx - gr * 2, gy);
          ctx2d.lineTo(gx + gr * 2, gy);
          ctx2d.moveTo(gx, gy - gr * 2);
          ctx2d.lineTo(gx, gy + gr * 2);
          ctx2d.stroke();
        }
      }
    };

    if (document.hidden || reducedMotion) {
      if (!document.hidden) drawFrame(0);
      return;
    }

    setPointerListening(mode === 'liquid' || mode === 'depth');
    const tick = (now) => {
      raf = 0;
      if (stopped || mode === 'off' || document.hidden) return;
      const gap = mode === 'depth' && rippleBuf.activeCount(simTime * 1000) > 0 ? 42 : 66;
      if (now - lastDraw >= gap) {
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
      document.documentElement.removeAttribute('data-agy-has-browser-hole');
      document.getElementById(STYLE_ID)?.remove?.();
      clearMarks();
      removeLiquidSvg();
      stopCanvas();
      document.getElementById(CANVAS_ID)?.remove?.();
      return;
    }
    hasBrowserHole();
    document.documentElement.setAttribute('data-agy-crystal-lab', mode);
    ensureLiquidRefractionSvg();
    let st = document.getElementById(STYLE_ID);
    const css = buildLightCrystalCss(mode, { zeroBlur, performanceGuardEnabled });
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
    if (p.performanceGuardEnabled !== undefined) performanceGuardEnabled = Boolean(p.performanceGuardEnabled);
    syncAll();
    return status();
  }

  function status() {
    return {
      installed: !stopped,
      owner,
      mode,
      zeroBlur,
      performanceGuardEnabled,
      canvasMounted: Boolean(document.getElementById(CANVAS_ID)),
      liquidSvgMounted: Boolean(document.getElementById(LENS_SVG_ID)),
      markedSidePanels: markedPanels.size,
      activeRipples: rippleBuf.activeCount(simTime * 1000),
    };
  }

  function destroy() {
    stopped = true;
    stopCanvas();
    clearMarks();
    rippleBuf.clear();
    removeLiquidSvg();
    document.removeEventListener('visibilitychange', onVisibility);
    document.documentElement.removeAttribute('data-agy-crystal-lab');
    document.documentElement.removeAttribute('data-agy-has-browser-hole');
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
  generateNormalMapPixels,
  createRippleRingBuffer,
  buildLightCrystalCss,
  buildHostLightCrystalRuntimeSource,
  buildHostLightCrystalBootstrapScript,
};
