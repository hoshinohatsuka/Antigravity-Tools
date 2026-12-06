/**
 * @file G-011 Theater Startup Animation Runtime (Twin Constellation Sketch / Quick Flash / Custom Video, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/host-startup-runtime.mjs:18-2710) under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Enforces >= 420ms early-skip protection lock, dual-rail timeout fail-safe so workspace
 * is never blocked, zero base64 asset inlining (streams via media-server.cjs), and 100% destroy() cleanup.
 */

const { SISTER_GEM_ANCHOR, STARTUP_CONSTELLATION_MAP } = require('./startup-constellation-data.cjs');

const STARTUP_MIN_LOCK_MS = 420;
const STARTUP_HARD_TIMEOUT_MS = 7500;
const STARTUP_STYLES = Object.freeze(['starlight-sketch', 'quick-flash', 'custom-video']);

function normalizeStartupStyle(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'twin-goddess' || s === 'role-awakening' || s === 'official-ss-starlight-sketch') return 'starlight-sketch';
  if (s === 'official-ss-quick-flash') return 'quick-flash';
  return STARTUP_STYLES.includes(s) ? s : 'starlight-sketch';
}

function buildHostStartupRuntimeSource() {
  return `(function initAgyStartupRuntime(payload) {
  const KEY = '__agyStartupRuntimeV1';
  const STAGE_ID = 'agy-startup-stage';
  const STYLE_ID = 'agy-startup-style-v1';
  const SESSION_KEY = '__agy_tools_startup_played_v1__';

  const initObj = payload && typeof payload === 'object' ? payload : {};
  if (window[KEY] && typeof window[KEY].update === 'function') {
    if (window[KEY].owner === initObj.owner) return window[KEY].update(initObj);
    try { window[KEY].destroy(); } catch {}
  }

  const STARTUP_MIN_LOCK_MS = ${STARTUP_MIN_LOCK_MS};
  const STARTUP_HARD_TIMEOUT_MS = ${STARTUP_HARD_TIMEOUT_MS};
  const STARTUP_STYLES = ${JSON.stringify(STARTUP_STYLES)};
  const SISTER_GEM_ANCHOR = ${JSON.stringify(SISTER_GEM_ANCHOR)};
  const CONSTELLATION_MAP = ${JSON.stringify(STARTUP_CONSTELLATION_MAP)};
  ${normalizeStartupStyle.toString()}

  const owner = String(initObj.owner || 'agy-tools');
  let mediaOrigin = String(initObj.mediaOrigin || '');
  let mediaToken = String(initObj.mediaToken || '');
  let enabled = Boolean(initObj.enabled);
  let style = normalizeStartupStyle(initObj.style || initObj.renderer);
  let hasVideo = Boolean(initObj.startupVideoReady);
  let stopped = false;
  let activeRun = null;

  function spriteUrl(file) {
    if (!mediaOrigin || !file) return '';
    return mediaToken
      ? mediaOrigin + '/hive-sprites/' + file + '?token=' + encodeURIComponent(mediaToken)
      : mediaOrigin + '/hive-sprites/' + file;
  }

  function videoUrl() {
    if (!mediaOrigin) return '';
    return mediaToken
      ? mediaOrigin + '/api/startup/video?token=' + encodeURIComponent(mediaToken)
      : mediaOrigin + '/api/startup/video';
  }

  function ensureStyle() {
    let st = document.getElementById(STYLE_ID);
    const css = \`
#\${STAGE_ID} {
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  background: radial-gradient(72% 66% at 50% 48%, #0e132d 0%, #070a1a 56%, #03050d 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  user-select: none;
  cursor: pointer;
  color: #f8fafc;
  font-family: "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
  transition: opacity 240ms ease;
}
#\${STAGE_ID}.is-leaving { opacity: 0; pointer-events: none; }
#\${STAGE_ID} canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.agy-st-hero {
  position: relative;
  z-index: 2;
  width: min(420px, 68vh, 80vw);
  height: min(420px, 68vh, 80vw);
  display: flex;
  align-items: center;
  justify-content: center;
}
.agy-st-hero img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  transition: opacity 420ms ease;
}
.agy-st-caption {
  position: relative;
  z-index: 3;
  margin-top: 10px;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #e0f2fe;
}
.agy-st-skip-hint {
  position: relative;
  z-index: 3;
  margin-top: 4px;
  font-size: 11px;
  color: rgba(148, 163, 184, 0.85);
}
#\${STAGE_ID} video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
\`;
    if (!st) {
      st = document.createElement('style');
      st.id = STYLE_ID;
      st.setAttribute('data-agy-st-own', '1');
      (document.head || document.documentElement).appendChild(st);
    }
    if (st.textContent !== css) st.textContent = css;
  }

  function clearActiveRun() {
    const run = activeRun;
    activeRun = null;
    if (!run) return;
    if (run.raf) cancelAnimationFrame(run.raf);
    if (run.softTimer) clearTimeout(run.softTimer);
    if (run.hardTimer) clearTimeout(run.hardTimer);
    if (run.fadeTimer) clearTimeout(run.fadeTimer);
    document.getElementById(STAGE_ID)?.remove?.();
  }

  function finishRun(reason = 'done') {
    const run = activeRun;
    if (!run || run.finishing) return { ok: true, alreadyFinished: true };
    run.finishing = true;
    if (run.raf) { cancelAnimationFrame(run.raf); run.raf = 0; }
    if (run.softTimer) { clearTimeout(run.softTimer); run.softTimer = null; }
    if (run.hardTimer) { clearTimeout(run.hardTimer); run.hardTimer = null; }
    const stage = document.getElementById(STAGE_ID);
    if (stage) stage.classList.add('is-leaving');
    run.fadeTimer = setTimeout(() => {
      if (activeRun === run) activeRun = null;
      document.getElementById(STAGE_ID)?.remove?.();
    }, 180);
    return { ok: true, skipped: true, reason };
  }

  function skip(opts = {}) {
    if (!activeRun) return { ok: true, skipped: false, reason: 'not-running' };
    const elapsed = Date.now() - activeRun.startedAtMs;
    if (!opts.force && elapsed < STARTUP_MIN_LOCK_MS) {
      return {
        ok: false,
        skipped: false,
        locked: true,
        elapsedMs: elapsed,
        remainingMs: STARTUP_MIN_LOCK_MS - elapsed,
      };
    }
    return finishRun('user-skip');
  }

  function runConstellationCanvas(cvs, run) {
    const ctx2d = cvs?.getContext?.('2d');
    if (!ctx2d || !CONSTELLATION_MAP?.stars) return;
    const stars = CONSTELLATION_MAP.stars;
    const edges = CONSTELLATION_MAP.edges || [];
    const palette = CONSTELLATION_MAP.palette || ['132,198,255'];
    let lastDraw = 0;

    const draw = (ts) => {
      run.raf = 0;
      if (stopped || activeRun !== run || run.finishing || document.hidden) return;
      if (ts - lastDraw >= 33) {
        lastDraw = ts;
        const w = window.innerWidth || 1280;
        const h = window.innerHeight || 800;
        const dpr = Math.min(2, Math.max(1, Number(window.devicePixelRatio) || 1));
        if (cvs.width !== Math.round(w * dpr) || cvs.height !== Math.round(h * dpr)) {
          cvs.width = Math.round(w * dpr);
          cvs.height = Math.round(h * dpr);
        }
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx2d.clearRect(0, 0, w, h);
        const progress = Math.min(1, (Date.now() - run.startedAtMs) / Math.max(600, run.softMs * 0.72));
        const size = Math.min(w, h) * 0.72;
        const ox = (w - size) * 0.5;
        const oy = (h - size) * 0.44;
        ctx2d.lineWidth = 1;
        for (let i = 0; i < edges.length; i++) {
          const [a, b, kind] = edges[i];
          const sa = stars[a];
          const sb = stars[b];
          if (!sa || !sb || sa[3] > progress || sb[3] > progress) continue;
          ctx2d.strokeStyle = kind === 2 ? 'rgba(132,198,255,0.42)' : 'rgba(196,162,255,0.18)';
          ctx2d.beginPath();
          ctx2d.moveTo(ox + sa[0] * size, oy + sa[1] * size);
          ctx2d.lineTo(ox + sb[0] * size, oy + sb[1] * size);
          ctx2d.stroke();
        }
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          if (s[3] > progress) continue;
          const col = palette[s[4]] || '234,242,255';
          ctx2d.fillStyle = 'rgba(' + col + ',' + (s[2] <= 2 ? 0.92 : 0.6) + ')';
          ctx2d.beginPath();
          ctx2d.arc(ox + s[0] * size, oy + s[1] * size, s[2] <= 2 ? 2.4 : 1.3, 0, Math.PI * 2);
          ctx2d.fill();
        }
      }
      run.raf = requestAnimationFrame(draw);
    };
    run.raf = requestAnimationFrame(draw);
  }

  function play(opts = {}) {
    if (stopped) return { started: false, reason: 'destroyed' };
    clearActiveRun();
    ensureStyle();
    const effStyle = normalizeStartupStyle(opts.style || style);
    const softMs = Math.max(600, Math.min(8000, Number(opts.softMs || (effStyle === 'quick-flash' ? 950 : 2800))));
    const hardMs = Math.max(softMs + 300, Math.min(12000, Number(opts.maxDurationMs || STARTUP_HARD_TIMEOUT_MS)));

    const run = {
      style: effStyle,
      startedAtMs: Date.now(),
      softMs,
      hardMs,
      raf: 0,
      softTimer: null,
      hardTimer: null,
      fadeTimer: null,
      finishing: false,
    };
    activeRun = run;

    const stage = document.createElement('div');
    stage.id = STAGE_ID;
    stage.setAttribute('data-agy-st-own', '1');
    stage.setAttribute('data-startup-style', effStyle);
    stage.addEventListener('click', () => { skip({ force: false }); });

    const renderFallbackConstellation = () => {
      stage.replaceChildren();
      const cvs = document.createElement('canvas');
      stage.appendChild(cvs);
      const hero = document.createElement('div');
      hero.className = 'agy-st-hero';
      const lineUrl = spriteUrl('startup-twin-sister-lineart.png');
      const colorUrl = spriteUrl('startup-twin-sister.png');
      if (lineUrl) {
        const lineImg = document.createElement('img');
        lineImg.alt = 'Twin Constellation Lineart';
        lineImg.src = lineUrl;
        lineImg.onerror = () => { try { lineImg.style.display = 'none'; } catch {} };
        hero.appendChild(lineImg);
      }
      if (colorUrl) {
        const colorImg = document.createElement('img');
        colorImg.alt = 'Twin Goddess';
        colorImg.src = colorUrl;
        colorImg.onerror = () => { try { colorImg.style.display = 'none'; } catch {} };
        hero.appendChild(colorImg);
      }
      const cap = document.createElement('div');
      cap.className = 'agy-st-caption';
      cap.textContent = '✦ Antigravity-tools · 星穹双子星座觉醒';
      const hint = document.createElement('div');
      hint.className = 'agy-st-skip-hint';
      hint.textContent = '（420ms 后点击任意处跳过 · 超时自动关闭保护）';
      stage.append(hero, cap, hint);
      runConstellationCanvas(cvs, run);
    };

    if (effStyle === 'custom-video' && hasVideo && videoUrl()) {
      const vid = document.createElement('video');
      vid.src = videoUrl();
      vid.autoplay = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.addEventListener('ended', () => finishRun('video-ended'));
      vid.addEventListener('error', () => renderFallbackConstellation());
      stage.appendChild(vid);
    } else {
      renderFallbackConstellation();
    }

    document.body.appendChild(stage);
    if (!opts.manual) {
      try { sessionStorage.setItem(SESSION_KEY, '1'); } catch {}
    }

    run.softTimer = setTimeout(() => finishRun('soft-complete'), softMs);
    run.hardTimer = setTimeout(() => finishRun('hard-timeout-failsafe'), hardMs);
    return { started: true, style: effStyle, minLockMs: STARTUP_MIN_LOCK_MS, maxDurationMs: hardMs };
  }

  function update(nextPayload) {
    const p = nextPayload && typeof nextPayload === 'object' ? nextPayload : {};
    if (typeof p.mediaOrigin === 'string') mediaOrigin = p.mediaOrigin;
    if (typeof p.mediaToken === 'string') mediaToken = p.mediaToken;
    if (p.enabled !== undefined) enabled = Boolean(p.enabled);
    if (p.style !== undefined || p.renderer !== undefined) style = normalizeStartupStyle(p.style || p.renderer);
    if (p.startupVideoReady !== undefined) hasVideo = Boolean(p.startupVideoReady);
    if (!enabled && activeRun) {
      finishRun('disabled');
    } else if (enabled && p.autoPlay) {
      let alreadyPlayed = false;
      try { alreadyPlayed = sessionStorage.getItem(SESSION_KEY) === '1'; } catch {}
      if (!alreadyPlayed) play({});
    }
    return status();
  }

  function status() {
    return {
      installed: !stopped,
      owner,
      enabled,
      style,
      minLockMs: STARTUP_MIN_LOCK_MS,
      playing: Boolean(activeRun && !activeRun.finishing),
      stageMounted: Boolean(document.getElementById(STAGE_ID)),
    };
  }

  function destroy() {
    stopped = true;
    clearActiveRun();
    document.querySelectorAll('[data-agy-st-own="1"], #' + STYLE_ID).forEach((el) => el.remove?.());
    try { delete window[KEY]; } catch { window[KEY] = undefined; }
    return { destroyed: true };
  }

  window[KEY] = { owner, update, play, skip, status, destroy };
  if (enabled && initObj.autoPlay) {
    let alreadyPlayed = false;
    try { alreadyPlayed = sessionStorage.getItem(SESSION_KEY) === '1'; } catch {}
    if (!alreadyPlayed) play({});
  }
  return window[KEY].status();
})`;
}

function buildHostStartupBootstrapScript(payload = {}) {
  return `(${buildHostStartupRuntimeSource()})(${JSON.stringify(payload || {})})`;
}

module.exports = {
  STARTUP_MIN_LOCK_MS,
  STARTUP_HARD_TIMEOUT_MS,
  STARTUP_STYLES,
  SISTER_GEM_ANCHOR,
  normalizeStartupStyle,
  buildHostStartupRuntimeSource,
  buildHostStartupBootstrapScript,
};
