/**
 * @file Auto-sleeping 6-theme Interactive Cursor FX Canvas (CDP Browser Bundle).
 * Ported & remediated from yuhaojie217/antigravity-community-kit (`renderer.js:6792-7615`) under MIT License:
 * - Caches bounding rect via ResizeObserver + window resize (ZERO per-frame or per-mousemove getBoundingClientRect reflows!)
 * - Implements true 2,000 ms stationary pointer auto-sleep (stops requestAnimationFrame at 0% idle GPU/CPU)
 * - Cleans up all window/document/visibility listeners & ResizeObserver cleanly on destroy()
 */

function installCommunityFx(cfg) {
  const own = String(cfg?.owner || '');
  const stateKey = '__agyCommunityFxV1';
  const prev = window[stateKey];
  if (prev && prev.owner && own && prev.owner !== own) return { conflict: true };
  if (prev && prev.owner === own) {
    return prev.update(cfg);
  }

  const VALID_FX = new Set(['claude', 'edgerunners', 'google', 'nebula', 'kanagawa', 'bauhaus']);
  const IDLE_SLEEP_MS = 2000;
  let currentCfg = cfg || {};
  let c = null;
  let ctx = null;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = 0;
  let h = 0;
  let cachedRect = { left: 0, top: 0, width: 0, height: 0 };
  let rafId = 0;
  let activeTheme = '';
  let activeDark = false;
  let resizeObs = null;
  let lastPointerActivityAt = performance.now();
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const sigOpt = ac ? { signal: ac.signal } : undefined;

  const mouse = {
    x: -9999,
    y: -9999,
    sx: -9999,
    sy: -9999,
    speed: 0,
    inside: false,
    alpha: 0,
    distRipple: 0,
    lastRippleAt: 0,
  };

  let claudePs = [];
  let cyberRings = [];
  let googlePrisms = [];
  let nebulaStars = [];
  let kanaRipples = [];
  let kanaMotes = [];
  let kanaRippleSeq = 0;
  let bauhausNeedles = [];

  function ensureCanvas() {
    const layer = document.getElementById('agy-art-layer') || document.querySelector('main');
    if (!layer) return null;
    if (!c) {
      c = document.getElementById('agy-theme-fx');
      if (!c) {
        c = document.createElement('canvas');
        c.id = 'agy-theme-fx';
        c.className = 'agy-theme-fx';
        c.setAttribute('aria-hidden', 'true');
        Object.assign(c.style, {
          position: 'absolute',
          inset: '0',
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: '1',
        });
      }
      ctx = c.getContext('2d');
    }
    if (c.parentElement !== layer) {
      layer.appendChild(c);
    }
    if (typeof ResizeObserver !== 'undefined' && !resizeObs) {
      resizeObs = new ResizeObserver(() => {
        refreshCachedRect(true);
        wake();
      });
      resizeObs.observe(c);
    }
    return c;
  }

  function refreshCachedRect(reinitOnChange = false) {
    if (!c || !c.isConnected) return false;
    const rect = c.getBoundingClientRect();
    cachedRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    const nw = Math.round(rect.width);
    const nh = Math.round(rect.height);
    if (nw < 20 || nh < 20) return false;
    const changed = Math.abs(nw - w) > 2 || Math.abs(nh - h) > 2;
    if (changed || reinitOnChange) {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = nw;
      h = nh;
      c.width = w * dpr;
      c.height = h * dpr;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      initThemeData(activeTheme, activeDark);
    }
    return true;
  }

  function getThemeState() {
    const html = document.documentElement;
    const theme = html.getAttribute('data-agy-community-theme') || currentCfg.themeId || 'off';
    const valid = VALID_FX.has(theme) ? theme : 'off';
    const dark = valid === 'edgerunners' || html.getAttribute('data-agy-ck-dark') === '1';
    const chat = html.getAttribute('data-agy-ck-chat') === '1';
    const reduce = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const enabled =
      Boolean(currentCfg.enabled) &&
      valid !== 'off' &&
      !currentCfg.performanceGuardEnabled &&
      !reduce &&
      html.getAttribute('data-agy-ck-motion') !== 'off' &&
      html.getAttribute('data-agy-ck-browser-hole') !== '1' &&
      !document.hidden;
    return { theme: valid, dark, chat, enabled };
  }

  function initThemeData(theme, dark) {
    if (w < 20 || h < 20) return;
    if (theme === 'claude') {
      const cols = dark ? ['236,162,130', '217,119,87', '232,196,148'] : ['217,119,87', '196,85,61', '201,160,110'];
      const n = Math.min(240, Math.max(60, Math.floor((w * h) / 7200)));
      claudePs = Array.from({ length: n }, () => {
        const x = Math.random() * w;
        const y = Math.random() * h;
        return { hx: x, hy: y, x, y, vx: 0, vy: 0, a: 0.08, r: 1.35 + Math.random() * 1.85, col: cols[(Math.random() * cols.length) | 0] };
      });
    } else if (theme === 'edgerunners') {
      cyberRings = [];
    } else if (theme === 'google') {
      const n = Math.min(26, Math.max(14, Math.floor((w * h) / 40000)));
      googlePrisms = Array.from({ length: n }, (_, i) => {
        const x = (0.07 + Math.random() * 0.86) * w;
        const y = (0.07 + Math.random() * 0.86) * h;
        return { hx: x, hy: y, x, y, vx: 0, vy: 0, size: 9 + Math.random() * 11, shape: i % 3, baseAngle: Math.random() * Math.PI * 2, angle: Math.random() * Math.PI * 2, phase: Math.random() * Math.PI * 2, split: 0 };
      });
    } else if (theme === 'nebula') {
      const n = Math.min(60, Math.max(30, Math.floor((w * h) / 18000)));
      nebulaStars = Array.from({ length: n }, (_, i) => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.16, vy: (Math.random() - 0.5) * 0.16,
        r: i % 7 === 0 ? 2.5 + Math.random() * 1.0 : 1.1 + Math.random() * 1.2,
        star4: i % 7 === 0, gold: i % 3 === 0, phase: Math.random() * Math.PI * 2, glow: 0,
      }));
    } else if (theme === 'kanagawa') {
      kanaRipples = [];
      const n = Math.min(22, Math.max(12, Math.floor((w * h) / 45000)));
      kanaMotes = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: 0.14 + Math.random() * 0.18, vy: -0.05 - Math.random() * 0.08,
        r: 1.3 + Math.random() * 1.6, phase: Math.random() * Math.PI * 2,
      }));
    } else if (theme === 'bauhaus') {
      const step = 62;
      const cols = Math.max(4, Math.floor((w - 48) / step));
      const rows = Math.max(3, Math.floor((h - 48) / step));
      const offX = (w - (cols - 1) * step) * 0.5;
      const offY = (h - (rows - 1) * step) * 0.5;
      const palette = ['red', 'yellow', 'blue'];
      bauhausNeedles = [];
      for (let r = 0; r < rows; r += 1) {
        for (let col = 0; col < cols; col += 1) {
          const idx = r * cols + col;
          bauhausNeedles.push({
            x: offX + col * step, y: offY + r * step,
            angle: Math.PI * 0.25, baseAngle: Math.PI * 0.25,
            energy: 0, accent: palette[(r + col) % 3], geom: idx % 5 === 0 ? ((idx / 5) | 0) % 3 : -1,
          });
        }
      }
    }
  }

  function spawnCyberRing(x, y, strong) {
    if (cyberRings.length >= 6) cyberRings.shift();
    cyberRings.push({ x, y, r: strong ? 14 : 18, maxR: strong ? 132 : 88, alpha: strong ? 0.58 : 0.34, yellow: strong || cyberRings.length % 2 === 1 });
  }

  function spawnKanaRipple(x, y, doubleRing) {
    if (kanaRipples.length >= 4) kanaRipples.shift();
    kanaRippleSeq += 1;
    const baseAngle = Math.random() * Math.PI * 2;
    kanaRipples.push({ x, y, r: 8, maxR: doubleRing ? 116 : 92, alpha: doubleRing ? 0.36 : 0.25, vermilion: doubleRing || kanaRippleSeq % 4 === 0, a0: baseAngle, arc: Math.PI * 1.4 });
  }

  function drawClaude(dark, chat) {
    const R = 148;
    const chatK = chat ? 0.65 : 1;
    for (let i = 0; i < claudePs.length; i += 1) {
      const p = claudePs[i];
      let near = 0;
      if (mouse.inside) {
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < R) {
          near = 1 - d / R;
          p.vx += (dx / d) * near * 0.14;
          p.vy += (dy / d) * near * 0.14;
        }
      }
      const targetA = Math.min(0.92, (near * 0.8 + (dark ? 0.09 : 0.1)) * chatK);
      p.a += (targetA - p.a) * 0.085;
      p.vx = (p.vx + (p.hx - p.x) * 0.011) * 0.9;
      p.vy = (p.vy + (p.hy - p.y) * 0.011) * 0.9;
      p.x += p.vx;
      p.y += p.vy;
      if (p.a < 0.01) continue;
      ctx.fillStyle = `rgba(${p.col},${p.a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1 + near * 0.85), 0, 6.283);
      ctx.fill();
    }
  }

  function drawEdgerunners(t, chat) {
    const k = chat ? 0.6 : 1;
    for (let i = 0; i < 3; i += 1) {
      const cx = (0.18 + i * 0.32 + Math.sin(t * (0.14 + i * 0.04) + i * 2.1) * 0.09) * w;
      const bw = Math.min(250, w * 0.25);
      const grad = ctx.createLinearGradient(cx - bw, 0, cx + bw, 0);
      const col = i === 1 ? '242,244,0' : i === 2 ? '255,47,176' : '0,229,255';
      const peak = (i === 1 ? 0.032 : 0.044) * k;
      grad.addColorStop(0, `rgba(${col},0)`);
      grad.addColorStop(0.5, `rgba(${col},${peak.toFixed(4)})`);
      grad.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(cx - bw, 0, bw * 2, h);
    }
    if (mouse.alpha > 0.02) {
      const auraR = 122 + Math.min(14, mouse.speed * 0.42) * 1.4;
      const aura = ctx.createRadialGradient(mouse.sx, mouse.sy, 4, mouse.sx, mouse.sy, auraR);
      aura.addColorStop(0, `rgba(0,229,255,${(0.16 * mouse.alpha * k).toFixed(3)})`);
      aura.addColorStop(0.45, `rgba(242,244,0,${(0.065 * mouse.alpha * k).toFixed(3)})`);
      aura.addColorStop(1, 'rgba(0,229,255,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(mouse.sx, mouse.sy, auraR, 0, 6.283);
      ctx.fill();
    }
    for (let i = cyberRings.length - 1; i >= 0; i -= 1) {
      const rg = cyberRings[i];
      rg.r += (rg.maxR - rg.r) * 0.065 + 0.7;
      rg.alpha *= 0.935;
      if (rg.alpha < 0.012 || rg.r >= rg.maxR) { cyberRings.splice(i, 1); continue; }
      ctx.strokeStyle = `${rg.yellow ? 'rgba(242,244,0,' : 'rgba(0,229,255,'}${(rg.alpha * k).toFixed(3)})`;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, 6.283);
      ctx.stroke();
    }
  }

  function drawGoogle(t, dark, chat) {
    const k = chat ? 0.56 : 1;
    const R = 195;
    for (let i = 0; i < googlePrisms.length; i += 1) {
      const p = googlePrisms[i];
      const fx = p.hx + Math.cos(t * 0.45 + p.phase) * 7;
      const fy = p.hy + Math.sin(t * 0.38 + p.phase) * 6;
      let near = 0;
      if (mouse.inside) {
        const dx = p.x - mouse.sx;
        const dy = p.y - mouse.sy;
        const d = Math.hypot(dx, dy) || 1;
        if (d < R) { near = 1 - d / R; p.vx += (dx / d) * near * 0.14; p.vy += (dy / d) * near * 0.14; }
      }
      p.vx = (p.vx + (fx - p.x) * 0.02) * 0.88;
      p.vy = (p.vy + (fy - p.y) * 0.02) * 0.88;
      p.x += p.vx;
      p.y += p.vy;
      p.split += (near - p.split) * 0.1;
      ctx.strokeStyle = dark ? `rgba(210,224,250,${((0.12 + p.split * 0.28) * k).toFixed(3)})` : `rgba(66,133,244,${((0.12 + p.split * 0.28) * k).toFixed(3)})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.72 * (1 + p.split * 0.14), 0, 6.283);
      ctx.stroke();
    }
  }

  function drawNebula(t, dark, chat) {
    const k = chat ? 0.58 : 1;
    const R = 180;
    const nearList = [];
    for (let i = 0; i < nebulaStars.length; i += 1) {
      const s = nebulaStars[i];
      s.x = (s.x + s.vx + w + 24) % (w + 24) - 12;
      s.y = (s.y + s.vy + h + 24) % (h + 24) - 12;
      const d = mouse.alpha > 0.02 ? Math.hypot(mouse.sx - s.x, mouse.sy - s.y) : 9999;
      if (d < R) nearList.push({ s, d });
      s.glow += ((d < R ? (1 - d / R) * mouse.alpha : 0) - s.glow) * 0.11;
    }
    if (nearList.length && mouse.alpha > 0.02) {
      nearList.sort((a, b) => a.d - b.d);
      const goldRgb = dark ? '238,212,155' : '184,143,60';
      ctx.lineWidth = 0.95;
      for (const item of nearList.slice(0, 6)) {
        const a = (1 - item.d / R) * 0.4 * mouse.alpha * k;
        ctx.strokeStyle = `rgba(${goldRgb},${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(mouse.sx, mouse.sy);
        ctx.lineTo(item.s.x, item.s.y);
        ctx.stroke();
      }
    }
    for (const s of nebulaStars) {
      const a = Math.min(0.92, (0.17 * (0.65 + 0.35 * Math.sin(t * 1.4 + s.phase)) + s.glow * 0.72) * k);
      const col = s.gold ? (dark ? '244,223,174' : '184,143,60') : (dark ? '184,160,255' : '124,92,230');
      ctx.fillStyle = `rgba(${col},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (1 + s.glow * 0.7), 0, 6.283);
      ctx.fill();
    }
  }

  function drawKanagawa(t, dark, chat) {
    const k = chat ? 0.6 : 1;
    const inkCol = dark ? '126,156,216' : '29,62,94';
    const vermCol = dark ? '228,104,118' : '200,75,49';
    for (const m of kanaMotes) {
      m.x += m.vx;
      m.y += m.vy + Math.sin(t * 0.9 + m.phase) * 0.08;
      if (m.x > w + 10) m.x = -10;
      if (m.y < -10) m.y = h + 10;
      ctx.fillStyle = `rgba(${inkCol},${((0.09 + 0.05 * Math.sin(t * 1.2 + m.phase)) * k).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, 6.283);
      ctx.fill();
    }
    for (let i = kanaRipples.length - 1; i >= 0; i -= 1) {
      const rp = kanaRipples[i];
      rp.r += (rp.maxR - rp.r) * 0.028 + 0.28;
      rp.alpha *= 0.968;
      if (rp.alpha < 0.01 || rp.r >= rp.maxR) { kanaRipples.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(${rp.vermilion ? vermCol : inkCol},${(rp.alpha * k).toFixed(3)})`;
      ctx.lineWidth = 1.35 * (1 - rp.r / (rp.maxR * 1.45));
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, rp.a0, rp.a0 + rp.arc);
      ctx.stroke();
    }
  }

  function drawBauhaus(dark, chat) {
    const k = chat ? 0.58 : 1;
    const R = 180;
    const baseRgb = dark ? '244,241,234' : '26,26,26';
    const accentMap = dark
      ? { red: '229,83,63', yellow: '232,185,49', blue: '91,143,214' }
      : { red: '217,56,41', yellow: '218,165,32', blue: '30,86,160' };
    for (const nd of bauhausNeedles) {
      let targetA = nd.baseAngle;
      let targetE = 0;
      if (mouse.inside) {
        const dx = mouse.sx - nd.x;
        const dy = mouse.sy - nd.y;
        const d = Math.hypot(dx, dy);
        if (d < R && d > 1) { targetE = 1 - d / R; targetA = Math.atan2(dy, dx); }
      }
      let diff = targetA - nd.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      nd.angle += diff * 0.12;
      nd.energy += (targetE - nd.energy) * 0.12;
      const len = 6 + nd.energy * 7;
      const useAccent = nd.energy > 0.2;
      ctx.save();
      ctx.translate(nd.x, nd.y);
      ctx.rotate(nd.angle);
      ctx.strokeStyle = `rgba(${useAccent ? accentMap[nd.accent] : baseRgb},${((0.085 + nd.energy * (useAccent ? 0.62 : 0.28)) * k).toFixed(3)})`;
      ctx.lineWidth = useAccent ? 1.6 : 1.05;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.lineTo(len * 0.5, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  function stopLoop(clearCanvas) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (clearCanvas && ctx && w > 0 && h > 0) {
      ctx.clearRect(0, 0, w, h);
    }
  }

  function hasActiveTransientRings() {
    return cyberRings.length > 0 || kanaRipples.length > 0;
  }

  function tick(ts) {
    rafId = 0;
    const st = getThemeState();
    if (!st.enabled) {
      stopLoop(true);
      return;
    }
    if (!c || !c.isConnected) {
      if (!ensureCanvas() || !refreshCachedRect(false)) return;
    }
    if (w < 20 || h < 20) {
      refreshCachedRect(false);
      if (w < 20 || h < 20) return;
    }
    if (st.theme !== activeTheme || st.dark !== activeDark) {
      activeTheme = st.theme;
      activeDark = st.dark;
      initThemeData(activeTheme, activeDark);
    }

    // Mode A performance fix: auto-sleep after 2000 ms without pointer motion (unless rings still fading)
    const nowPerf = performance.now();
    if (nowPerf - lastPointerActivityAt >= IDLE_SLEEP_MS && mouse.alpha < 0.02 && !hasActiveTransientRings()) {
      mouse.inside = false;
      stopLoop(false);
      return;
    }

    if (mouse.inside && nowPerf - lastPointerActivityAt < IDLE_SLEEP_MS) {
      mouse.sx = mouse.sx < -5000 ? mouse.x : mouse.sx + (mouse.x - mouse.sx) * 0.22;
      mouse.sy = mouse.sy < -5000 ? mouse.y : mouse.sy + (mouse.y - mouse.sy) * 0.22;
      mouse.alpha += (1 - mouse.alpha) * 0.14;
    } else {
      mouse.alpha += (0 - mouse.alpha) * 0.08;
    }
    mouse.speed *= 0.86;

    const t = ts * 0.001;
    ctx.clearRect(0, 0, w, h);
    if (activeTheme === 'claude') drawClaude(st.dark, st.chat);
    else if (activeTheme === 'edgerunners') drawEdgerunners(t, st.chat);
    else if (activeTheme === 'google') drawGoogle(t, st.dark, st.chat);
    else if (activeTheme === 'nebula') drawNebula(t, st.dark, st.chat);
    else if (activeTheme === 'kanagawa') drawKanagawa(t, st.dark, st.chat);
    else if (activeTheme === 'bauhaus') drawBauhaus(st.dark, st.chat);

    rafId = requestAnimationFrame(tick);
  }

  function wake() {
    const st = getThemeState();
    if (!st.enabled) {
      stopLoop(true);
      return;
    }
    ensureCanvas();
    if (w < 20 || h < 20) refreshCachedRect(true);
    if (!rafId) {
      rafId = requestAnimationFrame(tick);
    }
  }

  // Zero getBoundingClientRect inside mousemove — uses cachedRect maintained by ResizeObserver!
  document.addEventListener('mousemove', (e) => {
    lastPointerActivityAt = performance.now();
    if (cachedRect.width < 20 || cachedRect.height < 20) return;
    const nx = e.clientX - cachedRect.left;
    const ny = e.clientY - cachedRect.top;
    const inBounds = nx >= 0 && ny >= 0 && nx <= cachedRect.width && ny <= cachedRect.height;
    mouse.inside = inBounds;
    if (!inBounds) return;
    const step = mouse.x > -5000 ? Math.hypot(nx - mouse.x, ny - mouse.y) : 0;
    mouse.x = nx;
    mouse.y = ny;
    mouse.speed = Math.min(45, mouse.speed * 0.55 + step * 0.55);
    if (activeTheme === 'kanagawa') {
      mouse.distRipple += step;
      if (mouse.distRipple >= 135 && lastPointerActivityAt - mouse.lastRippleAt >= 340) {
        mouse.distRipple = 0;
        mouse.lastRippleAt = lastPointerActivityAt;
        spawnKanaRipple(nx, ny, false);
      }
    } else if (activeTheme === 'edgerunners') {
      mouse.distRipple += step;
      if (mouse.distRipple >= 150 && lastPointerActivityAt - mouse.lastRippleAt >= 360) {
        mouse.distRipple = 0;
        mouse.lastRippleAt = lastPointerActivityAt;
        spawnCyberRing(nx, ny, false);
      }
    }
    wake();
  }, sigOpt);

  document.addEventListener('pointerdown', (e) => {
    lastPointerActivityAt = performance.now();
    if (cachedRect.width < 20 || cachedRect.height < 20) return;
    const nx = e.clientX - cachedRect.left;
    const ny = e.clientY - cachedRect.top;
    if (nx >= 0 && ny >= 0 && nx <= cachedRect.width && ny <= cachedRect.height) {
      if (activeTheme === 'edgerunners') spawnCyberRing(nx, ny, true);
      else if (activeTheme === 'kanagawa') spawnKanaRipple(nx, ny, true);
      wake();
    }
  }, sigOpt);

  window.addEventListener('resize', () => refreshCachedRect(false), sigOpt);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop(false);
    else {
      lastPointerActivityAt = performance.now();
      wake();
    }
  }, sigOpt);

  function update(nextCfg) {
    currentCfg = nextCfg || {};
    lastPointerActivityAt = performance.now();
    const st = getThemeState();
    if (!st.enabled) {
      stopLoop(true);
      return { enabled: false };
    }
    ensureCanvas();
    refreshCachedRect(true);
    wake();
    return { enabled: true, theme: st.theme };
  }

  function destroy() {
    stopLoop(true);
    if (ac) try { ac.abort(); } catch {}
    if (resizeObs) {
      try { resizeObs.disconnect(); } catch {}
      resizeObs = null;
    }
    if (c) {
      try { c.remove(); } catch {}
      c = null;
    }
    delete window[stateKey];
  }

  const handle = { owner: own, update, wake, destroy, getState: () => ({ activeTheme, rafId, w, h, idleSleepMs: IDLE_SLEEP_MS }) };
  window[stateKey] = handle;
  update(currentCfg);
  return handle;
}

function buildCommunityFxBootstrapScript(options = {}) {
  const { owner = '', enabled = false, themeId = 'off', performanceGuardEnabled = false } = options;
  const own = JSON.stringify(String(owner || ''));
  if (!enabled || !themeId || themeId === 'off' || performanceGuardEnabled) {
    return `(window.__agyCommunityFxV1?.owner===${own}?window.__agyCommunityFxV1.destroy():null)`;
  }
  return `(${installCommunityFx.toString()})(${JSON.stringify({
    owner: String(owner || ''),
    enabled: Boolean(enabled),
    themeId,
    performanceGuardEnabled: Boolean(performanceGuardEnabled),
  })})`;
}

module.exports = {
  installCommunityFx,
  buildCommunityFxBootstrapScript,
};
