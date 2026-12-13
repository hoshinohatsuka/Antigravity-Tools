/**
 * @file G-011 / Epoch 7 Theater Startup Animation Runtime (3D Log Zoom, 1250 Parallax Stars,
 * 8-Seed BFS Wavefront, Gem Flight Optical Ripples & 8-Track Bilingual Audio Sequence, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/host-startup-runtime.mjs:18-2710) under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Enforces >= 420ms early-skip protection lock, dual-rail timeout fail-safe so workspace
 * is never blocked, zero base64 asset inlining (streams via media-server.cjs), and 100% destroy() cleanup.
 */

const { SISTER_GEM_ANCHOR, STARTUP_CONSTELLATION_MAP } = require('./startup-constellation-data.cjs');
const { STARTUP_RELAY_VOICES } = require('./voice-catalog-data.cjs');
const { buildHakimiSplashRendererSource } = require('./hakimi-theme/hakimi-splash-runtime.cjs');

const STARTUP_MIN_LOCK_MS = 420;
const STARTUP_HARD_TIMEOUT_MS = 7500;
const STARTUP_STYLES = Object.freeze(['starlight-sketch', 'quick-flash', 'custom-video', 'hakimi-live-coding']);
const STARTUP_AUDIO_MANIFEST = Object.freeze([
  'startup-awakening-bgm.mp3',
  'startup-chime.mp3',
  'startup-welcome.mp3',
  'startup-relay/neon.mp3',
  'startup-relay/hydrogen.mp3',
  'startup-relay/carbon.mp3',
  'startup-relay/claude.mp3',
  'startup-relay/gpt.mp3',
]);
const STARTUP_SUBTITLES = Object.freeze({
  zh: '双星，再临。',
  en: 'Twin Stars, Descend Again.',
});

function normalizeStartupStyle(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'twin-goddess' || s === 'role-awakening' || s === 'official-ss-starlight-sketch') return 'starlight-sketch';
  if (s === 'official-ss-quick-flash') return 'quick-flash';
  return STARTUP_STYLES.includes(s) ? s : 'starlight-sketch';
}

function computeBfsWavefront(stars = [], edges = [], focus = { x: 0.562, y: 0.102 }) {
  const n = Array.isArray(stars) ? stars.length : 0;
  if (n === 0) {
    return { hops: new Int16Array(0), maxHop: 1, progressByStar: new Float32Array(0), seedCount: 0 };
  }
  const adj = Array.from({ length: n }, () => []);
  for (let i = 0; i < (edges?.length || 0); i += 1) {
    const [a, b] = edges[i];
    if (a >= 0 && a < n && b >= 0 && b < n) {
      adj[a].push(b);
      adj[b].push(a);
    }
  }
  let focusIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < n; i += 1) {
    const dx = Number(stars[i][0]) - Number(focus?.x ?? 0.562);
    const dy = Number(stars[i][1]) - Number(focus?.y ?? 0.102);
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist) {
      bestDist = d2;
      focusIdx = i;
    }
  }
  const seeds = [focusIdx];
  const desiredHubs = [
    [0.5, 0.25], [0.34, 0.36], [0.66, 0.36], [0.22, 0.56],
    [0.78, 0.56], [0.48, 0.52], [0.36, 0.78],
  ];
  for (const [hx, hy] of desiredHubs) {
    let pick = -1;
    let dBest = Infinity;
    for (let i = 0; i < n; i += 1) {
      if (seeds.includes(i)) continue;
      const dx = Number(stars[i][0]) - hx;
      const dy = Number(stars[i][1]) - hy;
      const d2 = dx * dx + dy * dy;
      if (d2 < dBest) {
        dBest = d2;
        pick = i;
      }
    }
    if (pick >= 0) seeds.push(pick);
  }
  const hops = new Int16Array(n);
  hops.fill(-1);
  const queue = [];
  for (const s of seeds) {
    if (hops[s] === -1) {
      hops[s] = 0;
      queue.push(s);
    }
  }
  let head = 0;
  let maxHop = 1;
  while (head < queue.length) {
    const u = queue[head++];
    const nextHop = hops[u] + 1;
    const nbrs = adj[u];
    for (let k = 0; k < nbrs.length; k += 1) {
      const v = nbrs[k];
      if (hops[v] !== -1) continue;
      hops[v] = nextHop;
      if (nextHop > maxHop) maxHop = nextHop;
      queue.push(v);
    }
  }
  const progressByStar = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    if (hops[i] >= 0) {
      progressByStar[i] = Math.min(1, (hops[i] / Math.max(1, maxHop)) * 0.84 + Number(stars[i][3] || 0) * 0.16);
    } else {
      progressByStar[i] = Math.min(1, Number(stars[i][3] || 0));
    }
  }
  return { hops, maxHop, progressByStar, seedCount: seeds.length };
}

function computeLogZoomCamera(elapsedSec, opts = {}) {
  const startZoom = Math.max(2.2, Math.min(6.5, Number(opts.startZoom) || 4.5));
  const earHoldSec = Math.max(0.15, Number(opts.earHoldSec) || 0.55);
  const pullDurSec = Math.max(0.3, Number(opts.pullDurSec) || 1.05);
  const focusX = Number(opts.focusX ?? 0.562);
  const focusY = Number(opts.focusY ?? 0.102);

  if (elapsedSec <= earHoldSec) {
    return { zoom: startZoom, panX: focusX, panY: focusY, phase: 'ear-hold' };
  }
  const pullT = Math.max(0, Math.min(1, (elapsedSec - earHoldSec) / pullDurSec));
  const easeOut = 1 - Math.pow(1 - pullT, 3);
  const zoom = Number(Math.exp(Math.log(startZoom) * (1 - easeOut)).toFixed(4));
  const panX = Number((focusX + (0.5 - focusX) * easeOut).toFixed(4));
  const panY = Number((focusY + (0.48 - focusY) * easeOut).toFixed(4));
  return { zoom, panX, panY, phase: pullT < 1 ? 'log-zoom-out' : 'panorama' };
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
  const STARTUP_AUDIO_MANIFEST = ${JSON.stringify(STARTUP_AUDIO_MANIFEST)};
  const STARTUP_RELAY_VOICES = ${JSON.stringify(STARTUP_RELAY_VOICES)};
  const STARTUP_SUBTITLES = ${JSON.stringify(STARTUP_SUBTITLES)};
  const SISTER_GEM_ANCHOR = ${JSON.stringify(SISTER_GEM_ANCHOR)};
  const CONSTELLATION_MAP = ${JSON.stringify(STARTUP_CONSTELLATION_MAP)};
  ${normalizeStartupStyle.toString()}
  ${computeBfsWavefront.toString()}
  ${computeLogZoomCamera.toString()}

  const owner = String(initObj.owner || 'agy-tools');
  let mediaOrigin = String(initObj.mediaOrigin || '');
  let mediaToken = String(initObj.mediaToken || '');
  let enabled = Boolean(initObj.enabled);
  let audioEnabled = Boolean(initObj.audioEnabled);
  let voiceMuted = Boolean(initObj.voiceMuted);
  let sfxMuted = Boolean(initObj.sfxMuted);
  let voiceVolume = Number.isFinite(Number(initObj.voiceVolume)) ? Math.max(0, Math.min(100, Number(initObj.voiceVolume))) : 75;
  let performanceGuardEnabled = Boolean(initObj.performanceGuardEnabled);
  let activeRole = /^(neon|hydrogen|carbon|claude|gpt)$/.test(String(initObj.role || '')) ? String(initObj.role) : 'neon';
  let style = normalizeStartupStyle(initObj.style || initObj.renderer);
  let hasVideo = Boolean(initObj.startupVideoReady);
  let stopped = false;
  let activeRun = null;
  const transientTimers = new Set();

  const wavefront = computeBfsWavefront(
    CONSTELLATION_MAP?.stars || [],
    CONSTELLATION_MAP?.edges || [],
    CONSTELLATION_MAP?.focus || { x: 0.562, y: 0.102 }
  );

  // Deterministic 1,250 parallax starfield (zero flicker per frame)
  const BG_STARS = (() => {
    let seed = 20260917;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const arr = [];
    for (let i = 0; i < 1250; i += 1) {
      arr.push({
        x: rnd(),
        y: rnd(),
        z: 0.35 + rnd() * 1.45,
        r: 0.45 + rnd() * 1.25,
        a: 0.18 + rnd() * 0.65,
        hue: i % 3 === 0 ? '132,198,255' : (i % 3 === 1 ? '196,162,255' : '234,242,255'),
      });
    }
    return arr;
  })();

  function spriteUrl(file) {
    if (!mediaOrigin || !file) return '';
    return mediaToken
      ? mediaOrigin + '/hive-sprites/' + file + '?token=' + encodeURIComponent(mediaToken)
      : mediaOrigin + '/hive-sprites/' + file;
  }

  function audioUrl(rel) {
    if (!mediaOrigin || !rel) return '';
    return mediaToken
      ? mediaOrigin + '/hive-audio/' + rel + '?token=' + encodeURIComponent(mediaToken)
      : mediaOrigin + '/hive-audio/' + rel;
  }

  function videoUrl() {
    if (!mediaOrigin) return '';
    return mediaToken
      ? mediaOrigin + '/api/startup/video?token=' + encodeURIComponent(mediaToken)
      : mediaOrigin + '/api/startup/video';
  }

  function isLateNightHour() {
    const h = new Date().getHours();
    return h >= 23 || h < 5;
  }

  function computeEffectiveVol(scale = 1) {
    const raw = Math.max(0, Math.min(1, voiceVolume / 100));
    const nightMul = isLateNightHour() ? 0.45 : 1;
    return Math.max(0, Math.min(1, Number((raw * nightMul * scale).toFixed(2))));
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
  transition: opacity 280ms ease;
}
#\${STAGE_ID}.is-leaving { opacity: 0; pointer-events: none; }
#\${STAGE_ID} canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
#\${STAGE_ID} .agy-st-bg-canvas { z-index: 1; }
#\${STAGE_ID} .agy-st-canvas { z-index: 2; }
.agy-st-hero {
  position: relative;
  z-index: 3;
  width: min(440px, 68vh, 80vw);
  height: min(440px, 68vh, 80vw);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.agy-st-hero img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  transition: opacity 420ms ease, transform 480ms cubic-bezier(0.22, 1, 0.36, 1);
}
.agy-st-hero .agy-st-color { opacity: 0; }
#\${STAGE_ID}.is-illuminated .agy-st-hero .agy-st-color { opacity: 1; }
#\${STAGE_ID}.is-illuminated .agy-st-hero .agy-st-lineart { opacity: 0.18; }
.agy-st-gem-fly {
  position: absolute;
  left: 50%;
  top: 48%;
  width: 72px;
  height: 72px;
  transform: translate(-50%, -50%) scale(1);
  z-index: 4;
  opacity: 0;
  pointer-events: none;
  transition: transform 520ms cubic-bezier(0.32, 0.08, 0.24, 1), opacity 220ms ease;
}
#\${STAGE_ID}.is-illuminated .agy-st-gem-fly { opacity: 1; }
#\${STAGE_ID}.is-docking .agy-st-gem-fly { opacity: 1; }
.agy-st-dock-ripple {
  position: fixed;
  z-index: 2147483646;
  width: 36px;
  height: 36px;
  margin-left: -18px;
  margin-top: -18px;
  border-radius: 999px;
  border: 2px solid rgba(125, 211, 252, 0.85);
  box-shadow: 0 0 18px rgba(167, 139, 250, 0.65);
  pointer-events: none;
  animation: agyDockRipple 0.78s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
@keyframes agyDockRipple {
  0% { transform: scale(0.4); opacity: 0.92; }
  100% { transform: scale(4.2); opacity: 0; }
}
.agy-st-subtitles {
  position: relative;
  z-index: 5;
  margin-top: 12px;
  text-align: center;
  opacity: 0;
  transform: translateY(8px);
  transition: opacity 420ms ease, transform 420ms ease;
}
#\${STAGE_ID}.is-sub-on .agy-st-subtitles {
  opacity: 1;
  transform: translateY(0);
}
.agy-st-sub-zh {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #f8fafc;
  text-shadow: 0 0 18px rgba(132, 198, 255, 0.65);
}
.agy-st-sub-en {
  margin-top: 3px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.18em;
  color: rgba(186, 230, 253, 0.85);
  text-transform: uppercase;
}
.agy-st-skip-hint {
  position: relative;
  z-index: 5;
  margin-top: 8px;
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

  function stopRunAudio(run) {
    if (!run || !Array.isArray(run.audios)) return;
    while (run.audios.length) {
      const a = run.audios.pop();
      try { a.pause(); a.currentTime = 0; } catch {}
    }
  }

  function clearRunTimers(run) {
    if (!run) return;
    if (run.raf) { cancelAnimationFrame(run.raf); run.raf = 0; }
    if (run.hakimiRafId) { cancelAnimationFrame(run.hakimiRafId); run.hakimiRafId = 0; }
    for (const k of ['subTimer', 'illuminateTimer', 'audioTimer', 'dockTimer', 'softTimer', 'hardTimer', 'fadeTimer']) {
      if (run[k]) {
        clearTimeout(run[k]);
        run[k] = null;
      }
    }
  }

  function clearActiveRun() {
    const run = activeRun;
    activeRun = null;
    if (!run) return;
    clearRunTimers(run);
    stopRunAudio(run);
    document.getElementById(STAGE_ID)?.remove?.();
  }

  function spawnDockOpticalRipples(cx, cy) {
    if (!document.body || performanceGuardEnabled) return;
    const bx = Number.isFinite(Number(cx)) ? Number(cx) : ((window.innerWidth || 1280) * 0.5);
    const by = Number.isFinite(Number(cy)) ? Number(cy) : ((window.innerHeight || 800) * 0.35);
    for (let i = 0; i < 2; i += 1) {
      const ring = document.createElement('div');
      ring.className = 'agy-st-dock-ripple';
      ring.setAttribute('data-agy-st-own', '1');
      ring.style.left = Math.round(bx) + 'px';
      ring.style.top = Math.round(by) + 'px';
      ring.style.animationDelay = (i * 120) + 'ms';
      document.body.appendChild(ring);
      const t = setTimeout(() => {
        transientTimers.delete(t);
        if (ring.isConnected) ring.remove();
      }, 950);
      transientTimers.add(t);
    }
  }

  function finishRun(reason = 'done') {
    const run = activeRun;
    if (!run || run.finishing) return { ok: true, alreadyFinished: true };
    run.finishing = true;
    clearRunTimers(run);
    stopRunAudio(run);
    const stage = document.getElementById(STAGE_ID);
    if (stage) stage.classList.add('is-leaving');
    run.fadeTimer = setTimeout(() => {
      if (activeRun === run) activeRun = null;
      document.getElementById(STAGE_ID)?.remove?.();
    }, 220);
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

  function playStartupAudioRel(run, relPath, isVoice = false, volScale = 1) {
    if (!run || run.finishing || stopped || !audioEnabled || document.hidden) return false;
    if (isVoice && voiceMuted) return false;
    if (!isVoice && sfxMuted) return false;
    const url = audioUrl(relPath);
    if (!url || typeof Audio !== 'function') return false;
    try {
      const audio = new Audio(url);
      audio.playbackRate = 1;
      audio.volume = computeEffectiveVol(volScale);
      run.audios.push(audio);
      audio.addEventListener('error', () => {
        if (!isVoice && relPath === 'startup-awakening-bgm.mp3') {
          playStartupAudioRel(run, 'startup-chime.mp3', false, volScale);
        }
      }, { once: true });
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  function runConstellationCanvas(bgCvs, cvs, run) {
    const bgCtx = bgCvs?.getContext?.('2d');
    const ctx2d = cvs?.getContext?.('2d');
    if (!ctx2d || !CONSTELLATION_MAP?.stars) return;
    const stars = CONSTELLATION_MAP.stars;
    const edges = CONSTELLATION_MAP.edges || [];
    const palette = CONSTELLATION_MAP.palette || ['132,198,255'];
    const focus = CONSTELLATION_MAP.focus || { x: 0.562, y: 0.102 };
    const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || performanceGuardEnabled;
    let lastDraw = 0;

    const drawFrame = () => {
      const w = window.innerWidth || 1280;
      const h = window.innerHeight || 800;
      const dpr = Math.min(performanceGuardEnabled ? 1.25 : 2, Math.max(1, Number(window.devicePixelRatio) || 1));
      for (const el of [bgCvs, cvs]) {
        if (el && (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr))) {
          el.width = Math.round(w * dpr);
          el.height = Math.round(h * dpr);
        }
      }
      const elapsedSec = reduced ? 2.4 : Math.max(0, (Date.now() - run.startedAtMs) / 1000);
      const scaleMul = run.style === 'quick-flash' ? 0.45 : 1.0;
      const cam = computeLogZoomCamera(elapsedSec, {
        startZoom: reduced ? 1.0 : 4.5,
        earHoldSec: 0.52 * scaleMul,
        pullDurSec: 1.08 * scaleMul,
        focusX: focus.x,
        focusY: focus.y,
      });

      if (bgCtx) {
        bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bgCtx.clearRect(0, 0, w, h);
        // Nebula + aurora soft wash
        const neb1 = bgCtx.createRadialGradient(w * (0.42 + (0.5 - cam.panX) * 0.2), h * 0.36, 0, w * 0.42, h * 0.36, Math.max(w, h) * 0.55);
        neb1.addColorStop(0, 'rgba(99, 102, 241, 0.22)');
        neb1.addColorStop(0.5, 'rgba(56, 189, 248, 0.10)');
        neb1.addColorStop(1, 'rgba(3, 5, 13, 0)');
        bgCtx.fillStyle = neb1;
        bgCtx.fillRect(0, 0, w, h);

        // Parallax starfield (1250 stars normally, 280 in perf guard)
        const starLimit = performanceGuardEnabled ? 280 : BG_STARS.length;
        const parallaxOffsetX = (cam.panX - 0.5) * 90;
        const parallaxOffsetY = (cam.panY - 0.48) * 90;
        for (let i = 0; i < starLimit; i += 1) {
          const st = BG_STARS[i];
          const sx = ((st.x * w + parallaxOffsetX * st.z) % w + w) % w;
          const sy = ((st.y * h + parallaxOffsetY * st.z) % h + h) % h;
          bgCtx.fillStyle = 'rgba(' + st.hue + ',' + st.a.toFixed(2) + ')';
          bgCtx.beginPath();
          bgCtx.arc(sx, sy, st.r * (cam.zoom > 1.5 ? 1.15 : 1), 0, Math.PI * 2);
          bgCtx.fill();
        }
      }

      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.clearRect(0, 0, w, h);
      const progress = reduced ? 1 : Math.min(1, (Date.now() - run.startedAtMs) / Math.max(500, run.softMs * 0.68));
      const baseSize = Math.min(w, h) * 0.72 * cam.zoom;
      const cx = w * 0.5;
      const cy = h * 0.46;
      const ox = cx - cam.panX * baseSize;
      const oy = cy - cam.panY * baseSize;

      ctx2d.lineWidth = Math.max(0.8, Math.min(2.2, 1.1 * Math.sqrt(cam.zoom)));
      for (let i = 0; i < edges.length; i += 1) {
        const [a, b, kind] = edges[i];
        const sa = stars[a];
        const sb = stars[b];
        const pa = wavefront.progressByStar[a] ?? 0;
        const pb = wavefront.progressByStar[b] ?? 0;
        if (!sa || !sb || pa > progress || pb > progress) continue;
        ctx2d.strokeStyle = kind === 2 ? 'rgba(132,198,255,0.48)' : 'rgba(196,162,255,0.22)';
        ctx2d.beginPath();
        ctx2d.moveTo(ox + sa[0] * baseSize, oy + sa[1] * baseSize);
        ctx2d.lineTo(ox + sb[0] * baseSize, oy + sb[1] * baseSize);
        ctx2d.stroke();
      }
      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        const pStar = wavefront.progressByStar[i] ?? s[3];
        if (pStar > progress) continue;
        const col = palette[s[4]] || '234,242,255';
        const rx = ox + s[0] * baseSize;
        const ry = oy + s[1] * baseSize;
        const rad = s[2] <= 2 ? 2.6 : 1.4;
        ctx2d.fillStyle = 'rgba(' + col + ',' + (s[2] <= 2 ? 0.94 : 0.62) + ')';
        ctx2d.beginPath();
        ctx2d.arc(rx, ry, rad, 0, Math.PI * 2);
        ctx2d.fill();
      }
    };

    drawFrame();
    if (reduced) return;

    const tick = (ts) => {
      run.raf = 0;
      if (stopped || activeRun !== run || run.finishing || document.hidden) return;
      if (ts - lastDraw >= 33) {
        lastDraw = ts;
        drawFrame();
      }
      run.raf = requestAnimationFrame(tick);
    };
    run.raf = requestAnimationFrame(tick);
  }

  function play(opts = {}) {
    if (stopped) return { started: false, reason: 'destroyed' };
    clearActiveRun();
    ensureStyle();
    const effStyle = normalizeStartupStyle(opts.style || style);
    const softMs = Math.max(600, Math.min(8000, Number(opts.softMs || (effStyle === 'quick-flash' ? 1200 : effStyle === 'hakimi-live-coding' ? 5350 : 3400))));
    const hardMs = Math.max(softMs + 300, Math.min(12000, Number(opts.maxDurationMs || STARTUP_HARD_TIMEOUT_MS)));

    const run = {
      style: effStyle,
      startedAtMs: Date.now(),
      softMs,
      hardMs,
      raf: 0,
      hakimiRafId: 0,
      audios: [],
      subTimer: null,
      illuminateTimer: null,
      audioTimer: null,
      dockTimer: null,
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

    const renderTheaterConstellation = () => {
      stage.replaceChildren();
      const bgCvs = document.createElement('canvas');
      bgCvs.className = 'agy-st-bg-canvas';
      const cvs = document.createElement('canvas');
      cvs.className = 'agy-st-canvas';
      stage.append(bgCvs, cvs);

      const hero = document.createElement('div');
      hero.className = 'agy-st-hero';
      const lineUrl = spriteUrl('startup-twin-sister-lineart.png');
      const colorUrl = spriteUrl('startup-twin-sister.png');
      const isDark = document.documentElement.getAttribute('data-agy-tools-theme') !== 'light';
      const gemUrl = spriteUrl(isDark ? 'home-star-gem-dark.png' : 'home-star-gem-light.png');

      if (lineUrl) {
        const lineImg = document.createElement('img');
        lineImg.className = 'agy-st-lineart';
        lineImg.alt = 'Twin Constellation Lineart';
        lineImg.src = lineUrl;
        lineImg.onerror = () => { try { lineImg.style.display = 'none'; } catch {} };
        hero.appendChild(lineImg);
      }
      if (colorUrl) {
        const colorImg = document.createElement('img');
        colorImg.className = 'agy-st-color';
        colorImg.alt = 'Twin Goddess';
        colorImg.src = colorUrl;
        colorImg.onerror = () => { try { colorImg.style.display = 'none'; } catch {} };
        hero.appendChild(colorImg);
      }
      if (gemUrl) {
        const gemImg = document.createElement('img');
        gemImg.className = 'agy-st-gem-fly';
        gemImg.alt = 'Starlight Gem';
        gemImg.src = gemUrl;
        gemImg.onerror = () => { try { gemImg.style.display = 'none'; } catch {} };
        stage.appendChild(gemImg);
      }

      const relayMeta = STARTUP_RELAY_VOICES[activeRole] || STARTUP_SUBTITLES;
      const subs = document.createElement('div');
      subs.className = 'agy-st-subtitles';
      const subZh = document.createElement('div');
      subZh.className = 'agy-st-sub-zh';
      subZh.textContent = relayMeta.zh || STARTUP_SUBTITLES.zh;
      const subEn = document.createElement('div');
      subEn.className = 'agy-st-sub-en';
      subEn.textContent = relayMeta.en || STARTUP_SUBTITLES.en;
      subs.append(subZh, subEn);

      const hint = document.createElement('div');
      hint.className = 'agy-st-skip-hint';
      hint.textContent = '✦ 点击任意处或按 Esc 跳过（420ms 锁定保护）';

      stage.append(hero, subs, hint);
      runConstellationCanvas(bgCvs, cvs, run);

      if (audioEnabled) {
        playStartupAudioRel(run, effStyle === 'quick-flash' ? 'startup-chime.mp3' : 'startup-awakening-bgm.mp3', false, 0.85);
      }
      run.subTimer = setTimeout(() => {
        if (!run.finishing && stage.isConnected) stage.classList.add('is-sub-on');
      }, Math.round(softMs * 0.24));
      run.illuminateTimer = setTimeout(() => {
        if (run.finishing || !stage.isConnected) return;
        stage.classList.add('is-illuminated');
        if (audioEnabled) {
          const relayFile = relayMeta.file || ('startup-relay/' + activeRole + '.mp3');
          if (!playStartupAudioRel(run, relayFile, true, 0.95)) {
            playStartupAudioRel(run, 'startup-welcome.mp3', true, 0.9);
          }
        }
      }, Math.round(softMs * 0.42));
      run.dockTimer = setTimeout(() => {
        if (run.finishing || !stage.isConnected) return;
        stage.classList.add('is-docking');
        const gemFly = stage.querySelector('.agy-st-gem-fly');
        const target = document.getElementById('agy-home-crystal-emblem') || document.getElementById('agy-home-emblem');
        if (gemFly && target && typeof target.getBoundingClientRect === 'function') {
          const sr = gemFly.getBoundingClientRect();
          const tr = target.getBoundingClientRect();
          if (tr.width > 12) {
            const dx = Math.round((tr.left + tr.width / 2) - (sr.left + sr.width / 2));
            const dy = Math.round((tr.top + tr.height / 2) - (sr.top + sr.height / 2));
            gemFly.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(0.56)';
            spawnDockOpticalRipples(tr.left + tr.width / 2, tr.top + tr.height / 2);
          }
        }
      }, Math.max(500, softMs - 480));
    };

    if (effStyle === 'hakimi-live-coding') {
      const hCvs = document.createElement('canvas');
      hCvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:2;';
      stage.appendChild(hCvs);
      const runHakimiSplash = (${buildHakimiSplashRendererSource()});
      runHakimiSplash(hCvs, run, finishRun, { preset: opts.preset || 'crystal' });
    } else if (effStyle === 'custom-video' && hasVideo && videoUrl()) {
      const vid = document.createElement('video');
      vid.src = videoUrl();
      vid.autoplay = true;
      vid.muted = !audioEnabled || sfxMuted;
      vid.playsInline = true;
      vid.addEventListener('ended', () => finishRun('video-ended'));
      vid.addEventListener('error', () => renderTheaterConstellation());
      stage.appendChild(vid);
    } else {
      renderTheaterConstellation();
    }

    document.body.appendChild(stage);
    if (!opts.manual) {
      try { sessionStorage.setItem(SESSION_KEY, '1'); } catch {}
    }

    run.softTimer = setTimeout(() => finishRun('soft-complete'), softMs);
    run.hardTimer = setTimeout(() => finishRun('hard-timeout-failsafe'), hardMs);
    return {
      started: true,
      style: effStyle,
      minLockMs: STARTUP_MIN_LOCK_MS,
      maxDurationMs: hardMs,
      audioEnabled,
      wavefrontSeeds: wavefront.seedCount,
    };
  }

  function update(nextPayload) {
    const p = nextPayload && typeof nextPayload === 'object' ? nextPayload : {};
    if (typeof p.mediaOrigin === 'string') mediaOrigin = p.mediaOrigin;
    if (typeof p.mediaToken === 'string') mediaToken = p.mediaToken;
    if (p.enabled !== undefined) enabled = Boolean(p.enabled);
    if (p.audioEnabled !== undefined) audioEnabled = Boolean(p.audioEnabled);
    if (p.voiceMuted !== undefined) voiceMuted = Boolean(p.voiceMuted);
    if (p.sfxMuted !== undefined) sfxMuted = Boolean(p.sfxMuted);
    if (p.voiceVolume !== undefined && Number.isFinite(Number(p.voiceVolume))) {
      voiceVolume = Math.max(0, Math.min(100, Number(p.voiceVolume)));
    }
    if (p.performanceGuardEnabled !== undefined) performanceGuardEnabled = Boolean(p.performanceGuardEnabled);
    if (/^(neon|hydrogen|carbon|claude|gpt)$/.test(String(p.role || ''))) activeRole = String(p.role);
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
      audioEnabled,
      style,
      minLockMs: STARTUP_MIN_LOCK_MS,
      wavefrontSeeds: wavefront.seedCount,
      playing: Boolean(activeRun && !activeRun.finishing),
      stageMounted: Boolean(document.getElementById(STAGE_ID)),
    };
  }

  function destroy() {
    stopped = true;
    clearActiveRun();
    for (const tid of transientTimers) clearTimeout(tid);
    transientTimers.clear();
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
  STARTUP_AUDIO_MANIFEST,
  STARTUP_SUBTITLES,
  SISTER_GEM_ANCHOR,
  normalizeStartupStyle,
  computeBfsWavefront,
  computeLogZoomCamera,
  buildHostStartupRuntimeSource,
  buildHostStartupBootstrapScript,
};
