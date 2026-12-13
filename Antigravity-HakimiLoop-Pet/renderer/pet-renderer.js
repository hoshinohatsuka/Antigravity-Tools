'use strict';

/**
 * @file Native 2D sprite sheet animator, WebAudio SFX engine, 2nd-order spring physics,
 * 6-zone anatomical hitbox + hair brushing, 3D-depth Pomodoro ring, 25+ FX shaders,
 * and hidden-window RAF power saving for Antigravity-HakimiLoop-Pet.
 */

(function initHakimiPetRenderer(global) {
  const IS_PANEL_VIEW = new URLSearchParams(global.location.search).get('view') === 'panel';
  if (IS_PANEL_VIEW) return;

  const I18N = global.HAKIMI_I18N || null;
  const DB = global.HAKIMI_DIALOGUE || null;
  const bridge = global.hakimiLoopBridge;

  let prefs = {
    language: 'zh-CN',
    sizePx: 240,
    soundEnabled: true,
    showBubbles: true,
    autoStroll: false,
    themePreset: 'crystal',
    textureEnabled: true,
    specularGlow: true,
    unlockedEggs: [],
    affinity: 0,
    pats: 0,
    feeds: 0,
    care: { equippedAcc: 'none', exp: 0, energy: 88 },
  };
  let constants = {
    GROWTH_STAGES: [],
    BOND_RANKS: [],
    SNACKS: {},
    EASTER_EGGS: [],
    SPELL_ALIASES: [],
  };
  let manifest = null;
  let quotaInfo = null;
  let lowGpuIdle = true;
  let windowPaused = false;
  let rafId = 0;

  const stageEl = document.getElementById('pet-stage');
  const canvasBox = document.getElementById('canvas-box');
  const bgFxCanvas = document.getElementById('bg-fx-canvas');
  const bgFxCtx = bgFxCanvas.getContext('2d', { alpha: true });
  const canvas = document.getElementById('pet-canvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  const fxCanvas = document.getElementById('fx-canvas');
  const fxCtx = fxCanvas.getContext('2d', { alpha: true });
  const bubbleEl = document.getElementById('pet-bubble');
  const bubbleTextEl = document.getElementById('bubble-text');
  const pomoPill = document.getElementById('pomo-pill');
  const pomoTxt = document.getElementById('pomo-txt');
  const quotaPill = document.getElementById('quota-pill');
  const quotaHeadEl = document.getElementById('quota-head');
  const quotaSubEl = document.getElementById('quota-sub');
  const quotaBarFill = document.getElementById('quota-bar-fill');
  const btnWand = document.getElementById('btn-wand');
  const controlsEl = document.getElementById('pet-controls');

  const HIT_W = 120;
  const HIT_H = 80;
  const hitCanvas = document.createElement('canvas');
  hitCanvas.width = HIT_W;
  hitCanvas.height = HIT_H;
  const hitCtx = hitCanvas.getContext('2d', { alpha: true, willReadFrequently: true });
  const prevFrameCanvas = document.createElement('canvas');
  const prevFrameCtx = prevFrameCanvas.getContext('2d', { alpha: true });
  const curFrameCanvas = document.createElement('canvas');
  const curFrameCtx = curFrameCanvas.getContext('2d', { alpha: true });

  const HAS_PLUS_LIGHTER = (() => {
    try {
      ctx.globalCompositeOperation = 'plus-lighter';
      const ok = ctx.globalCompositeOperation === 'plus-lighter';
      ctx.globalCompositeOperation = 'source-over';
      return ok;
    } catch {
      return false;
    }
  })();

  let viewW = 360;
  let viewH = 240;
  let hasDrawnFrame = false;
  let clipXfade = { active: false, start: 0, duration: 110 };
  let hitCacheKey = '';

  function curLang() {
    return I18N ? I18N.normLang(prefs?.language) : 'zh-CN';
  }
  function tt(keyPath, vars) {
    return I18N ? I18N.t(curLang(), keyPath, vars) : keyPath;
  }
  function localizeEggItem(egg) {
    return I18N ? I18N.localizeEgg(egg, curLang()) : egg;
  }
  function applyMaterialAttrs(p) {
    const root = document.documentElement;
    if (!root) return;
    root.dataset.ghPreset = ['crystal', 'velvet', 'aurora'].includes(p?.themePreset) ? p.themePreset : 'crystal';
    root.dataset.ghTexture = p?.textureEnabled === false ? '0' : '1';
    root.dataset.ghSpecular = p?.specularGlow === false ? '0' : '1';
  }
  function applyPetSizeCss(sizePx) {
    const h = Math.max(180, Math.min(320, Number(sizePx) || 240));
    const w = Math.max(300, Math.round(h * 1.5));
    document.documentElement.style.setProperty('--pet-h', `${h}px`);
    document.documentElement.style.setProperty('--pet-w', `${w}px`);
    syncCanvasSize();
  }
  function updateStaticChromeLang() {
    const lang = curLang();
    if (document.documentElement) document.documentElement.lang = lang;
    if (DB && typeof DB.setLang === 'function') DB.setLang(lang);
    const setTitle = (id, key) => { const node = document.getElementById(id); if (node) node.title = tt(key); };
    setTitle('pet-stage', 'stageTooltip');
    setTitle('pomo-pill', 'pomoTitle');
    setTitle('quota-pill', 'quotaTitle');
    setTitle('btn-menu', 'dock.menu');
    setTitle('btn-quota', 'dock.quota');
    setTitle('btn-feed', 'dock.feed');
    setTitle('btn-wand', 'dock.wand');
    setTitle('btn-dock', 'dock.dock');
    setTitle('btn-close', 'dock.close');
  }

  // --- Audio Engine (7 WAV SFX via IPC + 30+ Crystal Chimes via WebAudio) ---
  let audioCtx = null;
  const soundRawBuffers = new Map();
  const soundBuffers = new Map();
  const soundInflight = new Map();

  function getAudioCtx() {
    if (!audioCtx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function playDecodedBuffer(ac, buf) {
    if (!ac || !buf) return;
    try {
      const src = ac.createBufferSource();
      const gain = ac.createGain();
      gain.gain.value = 0.42;
      src.buffer = buf;
      src.connect(gain);
      gain.connect(ac.destination);
      src.start();
    } catch {}
  }

  async function loadSoundBuffer(name, ac) {
    if (!ac || !bridge || soundBuffers.has(name)) return soundBuffers.get(name) || null;
    if (soundInflight.has(name)) return soundInflight.get(name);
    const p = (async () => {
      try {
        let raw = soundRawBuffers.get(name);
        if (!raw) {
          const u8 = await bridge.readSoundBytes(name);
          if (!u8 || !u8.byteLength) return null;
          raw = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
          soundRawBuffers.set(name, raw);
        }
        const buf = await ac.decodeAudioData(raw.slice(0));
        soundBuffers.set(name, buf);
        soundRawBuffers.delete(name);
        return buf;
      } catch {
        return null;
      } finally {
        soundInflight.delete(name);
      }
    })();
    soundInflight.set(name, p);
    return p;
  }

  function playSound(name) {
    if (prefs.soundEnabled === false || !name) return;
    const ac = getAudioCtx();
    if (!ac) return;
    const cached = soundBuffers.get(name);
    if (cached) {
      playDecodedBuffer(ac, cached);
      return;
    }
    loadSoundBuffer(name, ac).then((buf) => {
      if (buf && prefs.soundEnabled !== false) playDecodedBuffer(ac, buf);
    });
  }

  function playTone(freq, startOffset, dur, gainPeak = 0.075, type = 'sine', freqEnd = null) {
    const ac = getAudioCtx();
    if (!ac) return;
    const t0 = ac.currentTime + startOffset;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  const PURR_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  function synthPlay(kind, arg = 0) {
    if (prefs.soundEnabled === false || !kind) return;
    try {
      if (kind === 'starChime') {
        playTone(1318.5, 0, 0.26, 0.06, 'sine');
        playTone(1975.5, 0.06, 0.32, 0.05, 'triangle');
        playTone(2637.0, 0.12, 0.42, 0.045, 'sine');
      } else if (kind === 'purrNote') {
        const f = PURR_SCALE[Math.abs(arg) % PURR_SCALE.length];
        playTone(f, 0, 0.22, 0.045, 'sine');
        playTone(f * 2, 0.01, 0.16, 0.018, 'triangle');
      } else if (kind === 'zeroGWoosh') {
        playTone(280, 0, 0.75, 0.06, 'sine', 880);
        playTone(523.25, 0.18, 0.9, 0.045, 'triangle');
        playTone(783.99, 0.30, 0.95, 0.045, 'sine');
        playTone(1174.66, 0.42, 1.0, 0.04, 'sine');
      } else if (kind === 'konamiFanfare') {
        [523.25, 659.25, 783.99, 987.77, 1046.5, 783.99, 1318.5, 1567.98].forEach((n, idx, arr) => {
          playTone(n, idx * 0.075, idx === arr.length - 1 ? 0.55 : 0.18, 0.055, idx % 2 ? 'triangle' : 'sine');
        });
      } else if (kind === 'musicBoxMelody') {
        [[783.99, 0.0], [659.25, 0.30], [783.99, 0.60], [1046.5, 0.92], [880.0, 1.32], [783.99, 1.66], [659.25, 1.98], [587.33, 2.30], [659.25, 2.66], [783.99, 2.98], [880.0, 3.30], [1046.5, 3.66]].forEach(([f, t]) => {
          playTone(f, t, 0.45, 0.05, 'sine');
          playTone(f * 2, t, 0.25, 0.016, 'triangle');
        });
      } else if (kind === 'fortuneChime') {
        [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => playTone(f, i * 0.06, 0.38, 0.048, 'sine'));
      } else if (kind === 'dizzyWhirl') {
        playTone(620, 0, 0.22, 0.055, 'sine', 390);
        playTone(540, 0.20, 0.24, 0.055, 'sine', 320);
        playTone(460, 0.42, 0.28, 0.05, 'sine', 260);
      } else if (kind === 'twinStarChord') {
        playTone(523.25, 0, 0.8, 0.055, 'sine');
        playTone(783.99, 0.08, 0.85, 0.055, 'triangle');
        playTone(1046.5, 0.16, 0.95, 0.05, 'sine');
        playTone(1567.98, 0.24, 1.0, 0.04, 'sine');
      } else if (kind === 'pomodoroDone') {
        [659.25, 880.0, 1046.5, 1318.5].forEach((f, i) => playTone(f, i * 0.16, 0.65, 0.06, 'sine'));
      } else if (kind === 'midnightChime') {
        [523.25, 659.25, 783.99, 987.77].forEach((f, i) => playTone(f, i * 0.22, 0.75, 0.042, 'sine'));
      } else if (kind === 'radarPing') {
        playTone(1480, 0, 0.18, 0.05, 'sine', 1960);
        playTone(1480, 0.26, 0.22, 0.045, 'sine', 2100);
      } else if (kind === 'matrixPulse') {
        [440, 554.37, 659.25, 880, 659.25, 1108.73, 1318.5].forEach((f, i) => playTone(f, i * 0.055, 0.16, 0.04, 'triangle'));
      } else if (kind === 'alarmSiren') {
        playTone(880, 0, 0.14, 0.055, 'triangle', 620);
        playTone(940, 0.18, 0.16, 0.055, 'triangle', 640);
      } else if (kind === 'glitchZap') {
        playTone(780, 0, 0.08, 0.05, 'sawtooth', 240);
        playTone(320, 0.11, 0.09, 0.045, 'square', 920);
        playTone(620, 0.22, 0.12, 0.04, 'triangle', 180);
      } else if (kind === 'helloChime') {
        [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) => playTone(f, i * 0.08, 0.55, 0.048, 'sine'));
      } else if (kind === 'meowTriple') {
        playTone(680, 0, 0.18, 0.055, 'sine', 940);
        playTone(760, 0.22, 0.18, 0.055, 'sine', 1060);
        playTone(860, 0.44, 0.28, 0.055, 'sine', 1220);
      } else if (kind === 'zenBowl') {
        playTone(396, 0, 1.3, 0.055, 'sine');
        playTone(792, 0.04, 1.1, 0.025, 'triangle');
      } else if (kind === 'wishCascade') {
        [1567.98, 1318.5, 1174.66, 1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => playTone(f, i * 0.065, 0.42, 0.045, 'sine'));
      } else if (kind === 'prismHarp') {
        [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1318.5, 1567.98].forEach((f, i) => playTone(f, i * 0.048, 0.36, 0.042, 'sine'));
      } else if (kind === 'whaleSplash') {
        [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => playTone(f, i * 0.065, 0.36, 0.048, 'sine', f * 1.06));
      } else if (kind === 'royalTea') {
        [[659.25, 0.0], [783.99, 0.11], [987.77, 0.22], [1318.5, 0.34], [1174.66, 0.52], [987.77, 0.66], [1046.5, 0.80]].forEach(([f, t]) => playTone(f, t, 0.34, 0.048, 'triangle'));
      } else if (kind === 'conchChime') {
        playTone(880, 0, 0.09, 0.06, 'triangle', 1320);
        [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => playTone(f, 0.12 + i * 0.07, 0.34, 0.045, 'sine'));
      } else if (kind === 'wheelchairDrift') {
        playTone(220, 0, 0.28, 0.05, 'sawtooth', 480);
        playTone(523.25, 0.42, 0.35, 0.045, 'sine');
      } else if (kind === 'fennecPing') {
        playTone(1567.98, 0, 0.16, 0.05, 'sine', 2093.0);
        playTone(1760.0, 0.14, 0.22, 0.048, 'sine', 2349.3);
      } else if (kind === 'penguinCoin') {
        playTone(987.77, 0, 0.12, 0.055, 'sine');
        playTone(1318.5, 0.08, 0.38, 0.058, 'sine');
      } else if (kind === 'alpacaFuzz') {
        [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => playTone(f, i * 0.07, 0.26, 0.042, 'triangle'));
      } else if (kind === 'flashZip') {
        playTone(880, 0, 0.11, 0.052, 'sine', 1760);
        playTone(1318.5, 0.06, 0.16, 0.048, 'triangle', 2637.0);
      } else if (kind === 'overclockSynth') {
        [587.33, 783.99, 987.77, 1174.66, 1567.98, 1975.53].forEach((f, i) => playTone(f, 0.05 + i * 0.055, 0.32, 0.048, i % 2 === 0 ? 'sine' : 'triangle'));
      } else if (kind === 'rickrollSynth') {
        [[587.33, 0.00, 0.13], [659.25, 0.13, 0.13], [698.46, 0.26, 0.13], [587.33, 0.39, 0.13], [880.0, 0.53, 0.32], [880.0, 0.87, 0.32], [783.99, 1.21, 0.52]].forEach(([f, t, d], idx) => {
          playTone(f, t, d + 0.06, 0.052, idx % 2 === 0 ? 'triangle' : 'sine');
        });
      } else if (kind === 'haruhikageMelody') {
        [[659.25, 0.00, 0.28], [739.99, 0.26, 0.28], [830.61, 0.52, 0.42], [987.77, 0.94, 0.44], [880.0, 1.40, 0.34], [659.25, 2.44, 0.65]].forEach(([f, t, d]) => playTone(f, t, d, 0.048, 'sine'));
      } else if (kind === 'hakimiMambo') {
        [[783.99, 0.00, 0.14], [783.99, 0.16, 0.14], [880.0, 0.32, 0.16], [783.99, 0.50, 0.16], [659.25, 0.68, 0.18], [1046.5, 1.12, 0.46]].forEach(([f, t, d]) => playTone(f, t, d, 0.052, 'triangle'));
      } else if (kind === 'grandSymphony') {
        [523.25, 659.25, 783.99, 1046.5, 987.77, 1174.66, 1318.5, 1567.98, 1760, 2093].forEach((f, i) => playTone(f, i * 0.09, 0.45, 0.055, 'sine'));
      }
    } catch {}
  }

  // --- Bubble & Quota HUD ---
  let bubbleTimer = null;
  function showBubble(text, tone = '', durationMs = 3600) {
    if (bubbleTimer) { clearTimeout(bubbleTimer); bubbleTimer = null; }
    if (!text || (prefs.showBubbles === false && tone !== 'work' && tone !== 'error' && tone !== 'egg')) {
      bubbleEl.classList.remove('show');
      bubbleEl.removeAttribute('data-tone');
      return;
    }
    bubbleTextEl.textContent = text;
    if (tone) bubbleEl.dataset.tone = tone;
    else bubbleEl.removeAttribute('data-tone');
    bubbleEl.classList.add('show');
    if (durationMs > 0) {
      bubbleTimer = setTimeout(() => {
        bubbleEl.classList.remove('show');
        bubbleEl.removeAttribute('data-tone');
        bubbleTimer = null;
      }, durationMs);
    }
  }

  let quotaHideTimer = null;
  function renderQuotaPill(d, durationMs = 4600) {
    if (!quotaPill) return;
    clearTimeout(quotaHideTimer);
    const pct = typeof d?.remainingPct === 'number' && Number.isFinite(d.remainingPct) ? Math.max(0, Math.min(100, Math.round(d.remainingPct))) : null;
    quotaPill.dataset.level = pct === null ? 'info' : pct < 20 ? 'low' : pct < 50 ? 'mid' : 'ok';
    quotaHeadEl.textContent = pct !== null ? `${d.planName || 'Token 套餐'} · 剩余 ${pct}%` : (d?.headline || 'Token 套餐未连接');
    quotaSubEl.textContent = d?.subline || (DB ? DB.pickQuotaQuip(pct ?? 80) : '');
    quotaBarFill.style.width = `${pct !== null ? pct : 100}%`;
    quotaPill.classList.add('show');
    quotaHideTimer = setTimeout(() => quotaPill.classList.remove('show'), durationMs);
  }

  // --- FX Primitives & 2nd-Order Spring Physics ---
  const particles = [];
  const shockwaves = [];
  const floatingTexts = [];
  const wandTrail = [];
  let thrownTreat = null;
  let physLastNow = performance.now();
  let squashX = 1.0;
  let squashY = 1.0;
  let squashVx = 0.0;
  let squashVy = 0.0;
  let bodyOffX = 0.0;
  let bodyOffY = 0.0;
  let bodyVx = 0.0;
  let bodyVy = 0.0;
  let pivotNormY = 0.90;
  let tiltDeg = 0;
  let tiltVel = 0;
  let targetTilt = 0;
  let floatOffsetCur = 0;
  let microFloatBlend = 0;
  let entranceAnim = { active: false, start: 0, duration: 680 };
  let landAnim = { active: false, start: 0, dropDur: 162, totalDur: 780, poseDur: 230, impacted: false, vx: 0, vy: 0, startY: -12, startPivotY: 0.24, fromFrame: -1, blinkUntil: 0 };
  let dragLiftBlend = 0;
  let dragFeedVx = 0;
  let dragFeedVy = 0;
  let dragFeedAt = 0;
  let strokeBlissUntil = 0;
  let facingLeft = false;
  let fxDirty = false;
  let activeEggFx = { kind: '', start: 0, until: 0 };
  let activeBuff = { kind: '', until: 0 };
  let wandMode = false;
  const wandPos = { x: 0, y: 0, inside: false, near: false };
  let wandCatchAccum = 0;
  let wandLastCatchAt = 0;
  let wandCatchCount = 0;
  let wandLastDustAt = 0;
  let strollActive = false;
  let strollUntil = 0;
  let strollDirX = 1;
  let strollDirY = 0;
  let strollTurnUntil = 0;
  let strollNextDriftAt = 0;
  let strollLastStepAt = 0;
  let napUntil = 0;
  let napStartAt = 0;
  let napWasActive = false;
  let pomoEndAt = 0;
  let pomoTotalMs = 0;
  let nextBlinkAt = performance.now() + 2600;
  let blinkDouble = false;
  let lastZzzAt = 0;
  let lastChimeHour = new Date().getHours();
  let lastAuraMoteAt = performance.now();
  let fortuneDrawsSession = 0;

  const MATRIX_GLYPHS = '0123456789ABCDEF✦★';
  const CONSTELLATION_PTS = [[0.24, 0.34], [0.36, 0.24], [0.48, 0.30], [0.62, 0.20], [0.76, 0.30], [0.68, 0.44], [0.54, 0.38]];

  function impulseJelly(dx = 0, dy = 0, vx = 0, vy = 0) {
    squashX = Math.max(0.68, Math.min(1.40, squashX + dx));
    squashY = Math.max(0.65, Math.min(1.38, squashY + dy));
    squashVx = Math.max(-8.0, Math.min(8.0, squashVx + vx));
    squashVy = Math.max(-8.0, Math.min(8.0, squashVy + vy));
  }

  function spawnBurst(cx, cy, count = 10, colors = ['#93c5fd', '#ddd6fe', '#f5a6d8', '#fef3c7'], shape = 'bokeh', antiGrav = false) {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
      const spd = 0.85 + Math.random() * 2.2;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: antiGrav ? -(1.2 + Math.random() * 2.2) : Math.sin(ang) * spd - (shape === 'heart' || shape === 'note' ? 1.2 : 0.65),
        r: shape === 'bokeh' ? 1.8 + Math.random() * 2.8 : 4.2 + Math.random() * 3.5,
        alpha: 0.96,
        decay: shape === 'note' || antiGrav ? 0.013 : 0.019 + Math.random() * 0.013,
        color: colors[i % colors.length],
        shape,
        antiGrav,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.1,
        glyph: shape === 'note' ? (i % 2 === 0 ? '♪' : '♫') : '',
      });
    }
  }

  function spawnTextPopup(x, y, text, color = '#fef3c7') {
    floatingTexts.push({ x, y, vy: -0.78, text, color, alpha: 1.0, decay: 0.014 });
  }

  function spawnShockwave(cx, cy, maxR = 96, color = 'rgba(196, 218, 255, 0.58)', ground = false) {
    shockwaves.push({ x: cx, y: cy, r: 12, maxR, alpha: 0.78, color, ground });
  }

  function drawFourPointStar(c, x, y, r, rot = 0) {
    c.save();
    c.translate(x, y);
    if (rot) c.rotate(rot);
    c.beginPath();
    c.moveTo(0, -r);
    c.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
    c.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
    c.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
    c.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
    c.fill();
    c.restore();
  }

  function drawMiniHeart(c, x, y, r) {
    c.save();
    c.translate(x, y);
    const s = r * 0.65;
    c.beginPath();
    c.moveTo(0, s * 0.6);
    c.bezierCurveTo(-s * 1.4, -s * 0.6, -s * 0.8, -s * 1.7, 0, -s * 0.6);
    c.bezierCurveTo(s * 0.8, -s * 1.7, s * 1.4, -s * 0.6, 0, s * 0.6);
    c.fill();
    c.restore();
  }

  function forEachDepthEllipseSubArc(startAng, endAng, cb) {
    if (!(endAng > startAng)) return;
    const cuts = [startAng, endAng];
    const minK = Math.floor(startAng / Math.PI) - 1;
    const maxK = Math.ceil(endAng / Math.PI) + 1;
    for (let k = minK; k <= maxK; k += 1) {
      const b = k * Math.PI;
      if (b > startAng + 1e-6 && b < endAng - 1e-6) cuts.push(b);
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i < cuts.length - 1; i += 1) {
      const s = cuts[i], e = cuts[i + 1];
      if (e - s < 1e-6) continue;
      const mid = (s + e) * 0.5;
      const isFront = Math.sin(mid) >= 0;
      cb(isFront ? fxCtx : bgFxCtx, s, e, isFront);
    }
  }

  function renderFx(now) {
    const hasPomo = pomoEndAt > Date.now() && pomoTotalMs > 0;
    const hasEgg = Boolean(activeEggFx.kind && now < activeEggFx.until);
    if (activeEggFx.kind && now >= activeEggFx.until) activeEggFx.kind = '';
    const hasWand = Boolean(wandMode && wandPos.inside);
    const anyFx = hasPomo || hasEgg || Boolean(thrownTreat) || hasWand || wandTrail.length > 0 || shockwaves.length > 0 || particles.length > 0 || floatingTexts.length > 0;
    const W = viewW || Math.round(prefs.sizePx * 1.5);
    const H = viewH || prefs.sizePx;
    if (!anyFx) {
      if (fxDirty) {
        bgFxCtx.clearRect(0, 0, W, H);
        fxCtx.clearRect(0, 0, W, H);
        fxDirty = false;
      }
      return;
    }
    fxDirty = true;
    bgFxCtx.clearRect(0, 0, W, H);
    fxCtx.clearRect(0, 0, W, H);

    // 1. Focus Pomodoro 3D depth-split luminous floor ring
    if (hasPomo) {
      const remain = Math.max(0, pomoEndAt - Date.now());
      const frac = Math.max(0, Math.min(1, remain / pomoTotalMs));
      const cx = W / 2, cy = H * 0.926, rx = W * 0.215, ry = H * 0.044;

      bgFxCtx.save();
      bgFxCtx.translate(cx, cy);
      bgFxCtx.scale(1, ry / rx);
      const floorGlow = bgFxCtx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx * 1.16);
      floorGlow.addColorStop(0, 'rgba(154, 198, 255, 0.14)');
      floorGlow.addColorStop(0.58, 'rgba(245, 166, 216, 0.07)');
      floorGlow.addColorStop(1, 'rgba(148, 198, 255, 0)');
      bgFxCtx.fillStyle = floorGlow;
      bgFxCtx.beginPath();
      bgFxCtx.arc(0, 0, rx * 1.16, 0, Math.PI * 2);
      bgFxCtx.fill();
      bgFxCtx.restore();

      bgFxCtx.save();
      bgFxCtx.strokeStyle = 'rgba(210, 224, 255, 0.15)';
      bgFxCtx.lineWidth = 2.0;
      bgFxCtx.beginPath();
      bgFxCtx.ellipse(cx, cy, rx, ry, 0, Math.PI - 0.015, Math.PI * 2 + 0.015);
      bgFxCtx.stroke();
      bgFxCtx.restore();

      fxCtx.save();
      fxCtx.strokeStyle = 'rgba(210, 224, 255, 0.20)';
      fxCtx.lineWidth = 2.2;
      fxCtx.beginPath();
      fxCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
      fxCtx.stroke();
      fxCtx.restore();

      const startAng = -Math.PI / 2;
      const endAng = startAng + Math.PI * 2 * frac;
      forEachDepthEllipseSubArc(startAng, endAng, (c, segStart, segEnd, isFront) => {
        c.save();
        const grad = c.createLinearGradient(cx - rx, cy, cx + rx, cy);
        grad.addColorStop(0, '#8ab8ff');
        grad.addColorStop(0.5, '#f4d898');
        grad.addColorStop(1, '#f5a6d8');
        c.strokeStyle = grad;
        c.globalAlpha = isFront ? 1.0 : 0.84;
        c.lineWidth = isFront ? 2.7 : 2.2;
        c.shadowColor = isFront ? 'rgba(164, 202, 255, 0.72)' : 'rgba(164, 202, 255, 0.45)';
        c.shadowBlur = isFront ? 7 : 5;
        c.beginPath();
        c.ellipse(cx, cy, rx, ry, 0, segStart, segEnd);
        c.stroke();
        c.restore();
      });

      if (frac > 0.005) {
        const tipFront = Math.sin(endAng) >= 0;
        const tipCtx = tipFront ? fxCtx : bgFxCtx;
        const tipX = cx + Math.cos(endAng) * rx;
        const tipY = cy + Math.sin(endAng) * ry;
        tipCtx.save();
        tipCtx.globalAlpha = tipFront ? 0.96 : 0.78;
        tipCtx.shadowColor = '#fde68a';
        tipCtx.shadowBlur = tipFront ? 9 : 6;
        tipCtx.fillStyle = '#fff8dc';
        drawFourPointStar(tipCtx, tipX, tipY, tipFront ? 4.6 : 3.8, now * 0.003);
        tipCtx.restore();
      }
    }

    // 2. Easter Egg Shaders
    if (hasEgg) {
      const elapsed = (now - activeEggFx.start) / 1000;
      const fade = Math.min(1, (activeEggFx.until - now) / 650, elapsed * 3.0);
      const k = activeEggFx.kind;
      bgFxCtx.save();
      bgFxCtx.globalAlpha = Math.max(0, fade);
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, fade);

      if (k === 'zerog' || k === 'antigravity') {
        const cx = W / 2, cy = H * 0.54;
        for (let rIdx = 0; rIdx < 2; rIdx += 1) {
          const rot = (rIdx === 0 ? 1 : -1) * elapsed * 0.75 + rIdx * 0.8;
          const erx = W * (0.23 + rIdx * 0.045), ery = H * (0.12 + rIdx * 0.03);
          const col = rIdx === 0 ? 'rgba(148, 198, 255, 0.56)' : 'rgba(246, 174, 224, 0.50)';
          for (const [c, aS, aE] of [[bgFxCtx, Math.PI, Math.PI * 2], [fxCtx, 0, Math.PI]]) {
            c.save();
            c.translate(cx, cy);
            c.rotate(rot);
            c.strokeStyle = col;
            c.lineWidth = 1.25;
            c.setLineDash([4, 5]);
            c.beginPath();
            c.ellipse(0, 0, erx, ery, 0, aS, aE);
            c.stroke();
            c.restore();
          }
          const ang = elapsed * (rIdx === 0 ? 2.4 : -2.1);
          const sCtx = Math.sin(ang) >= 0 ? fxCtx : bgFxCtx;
          sCtx.save();
          sCtx.translate(cx, cy);
          sCtx.rotate(rot);
          sCtx.fillStyle = rIdx === 0 ? '#fde68a' : '#bae6fd';
          drawFourPointStar(sCtx, Math.cos(ang) * erx, Math.sin(ang) * ery, 6, elapsed * 3);
          sCtx.restore();
        }
      } else if (k === 'dizzy') {
        const cx = W * 0.5, cy = H * 0.24;
        for (let i = 0; i < 4; i += 1) {
          const a = elapsed * 4.8 + (i * Math.PI) / 2;
          fxCtx.fillStyle = i % 2 === 0 ? '#fde68a' : '#f5a6d8';
          drawFourPointStar(fxCtx, cx + Math.cos(a) * W * 0.14, cy + Math.sin(a) * H * 0.045, 5.5 + Math.sin(a) * 1.4, a);
        }
      } else if (k === 'midnight') {
        const mx = W * 0.72, my = H * 0.24;
        fxCtx.shadowColor = 'rgba(250, 232, 174, 0.7)';
        fxCtx.shadowBlur = 12;
        fxCtx.fillStyle = '#fef0c7';
        fxCtx.beginPath();
        fxCtx.arc(mx, my, 12, 0.35, Math.PI * 2 - 0.35);
        fxCtx.arc(mx + 5, my - 3, 10, Math.PI * 2 - 0.5, 0.5, true);
        fxCtx.fill();
      } else if (k === 'twinstar') {
        const cx = W / 2, cy = H * 0.52;
        const a1 = elapsed * 2.6, a2 = a1 + Math.PI;
        const rx = W * 0.22, ry = H * 0.15, tilt = -0.22;
        for (const [c, aS, aE] of [[bgFxCtx, Math.PI, Math.PI * 2], [fxCtx, 0, Math.PI]]) {
          c.strokeStyle = 'rgba(212, 224, 255, 0.34)';
          c.lineWidth = 1.1;
          c.beginPath();
          c.ellipse(cx, cy, rx, ry, tilt, aS, aE);
          c.stroke();
        }
        const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
        for (const [ang, sCol, fCol, rotMul] of [[a1, '#f472b6', '#f9a8d4', 2], [a2, '#fbbf24', '#fde68a', -2]]) {
          const lx = Math.cos(ang) * rx, ly = Math.sin(ang) * ry;
          const px = cx + lx * cosT - ly * sinT;
          const py = cy + lx * sinT + ly * cosT;
          const c = Math.sin(ang) >= 0 ? fxCtx : bgFxCtx;
          c.save();
          c.shadowBlur = 14;
          c.shadowColor = sCol;
          c.fillStyle = fCol;
          drawFourPointStar(c, px, py, 8.5, elapsed * rotMul);
          c.restore();
        }
      } else if (k === 'radar' || k === 'fennec') {
        const cx = W * 0.5, cy = H * 0.22;
        for (let i = 0; i < 3; i += 1) {
          const prog = (elapsed * 0.9 + i * 0.33) % 1;
          fxCtx.strokeStyle = `rgba(103, 232, 249, ${((1 - prog) * 0.72).toFixed(2)})`;
          fxCtx.lineWidth = 1.4;
          fxCtx.beginPath();
          fxCtx.arc(cx, cy, 8 + prog * H * 0.34, Math.PI * 1.15, Math.PI * 1.85);
          fxCtx.stroke();
        }
      } else if (k === 'heterochromia') {
        const pulse = 0.7 + 0.3 * Math.sin(elapsed * 5);
        fxCtx.lineWidth = 1.6;
        fxCtx.strokeStyle = `rgba(249, 168, 212, ${(0.75 * pulse).toFixed(2)})`;
        fxCtx.beginPath();
        fxCtx.arc(W * 0.465, H * 0.46, 13 + pulse * 4, 0, Math.PI * 2);
        fxCtx.stroke();
        fxCtx.strokeStyle = `rgba(253, 230, 138, ${(0.75 * pulse).toFixed(2)})`;
        fxCtx.beginPath();
        fxCtx.arc(W * 0.535, H * 0.46, 13 + pulse * 4, 0, Math.PI * 2);
        fxCtx.stroke();
      } else if (k === 'matrix') {
        fxCtx.font = '600 11px ui-monospace, monospace';
        for (let col = 0; col < 13; col += 1) {
          const x = W * (0.14 + col * 0.06);
          for (let row = 0; row < 5; row += 1) {
            const y = ((elapsed * 78 + col * 37 + row * 48) % (H * 0.92)) + 10;
            const g = MATRIX_GLYPHS[(col * 3 + row + Math.floor(elapsed * 6)) % MATRIX_GLYPHS.length];
            fxCtx.fillStyle = row === 0 ? 'rgba(209, 250, 229, 0.92)' : 'rgba(52, 211, 153, 0.56)';
            fxCtx.fillText(g, x, y);
          }
        }
      } else if (k === 'shield') {
        const cx = W * 0.5, cy = H * 0.56, r = H * 0.36;
        const pulse = 0.8 + 0.2 * Math.sin(elapsed * 10);
        fxCtx.strokeStyle = `rgba(251, 113, 133, ${(0.78 * pulse).toFixed(2)})`;
        fxCtx.fillStyle = 'rgba(251, 113, 133, 0.10)';
        fxCtx.lineWidth = 2;
        fxCtx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i * Math.PI) / 3 - Math.PI / 6;
          const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
          if (i === 0) fxCtx.moveTo(px, py);
          else fxCtx.lineTo(px, py);
        }
        fxCtx.closePath();
        fxCtx.fill();
        fxCtx.stroke();
      } else if (k === 'crown') {
        const cx = W * 0.5, cy = H * 0.17 + Math.sin(elapsed * 4) * 3;
        fxCtx.shadowColor = '#fbbf24';
        fxCtx.shadowBlur = 12;
        fxCtx.fillStyle = '#fde68a';
        fxCtx.strokeStyle = '#fffbeb';
        fxCtx.beginPath();
        fxCtx.moveTo(cx - 18, cy + 12);
        fxCtx.lineTo(cx - 21, cy - 4);
        fxCtx.lineTo(cx - 8, cy + 3);
        fxCtx.lineTo(cx, cy - 11);
        fxCtx.lineTo(cx + 8, cy + 3);
        fxCtx.lineTo(cx + 21, cy - 4);
        fxCtx.lineTo(cx + 18, cy + 12);
        fxCtx.closePath();
        fxCtx.fill();
        fxCtx.stroke();
      } else if (k === 'overclock' || k === 'aiparty' || k === 'dragon' || k === 'ojou') {
        const cx = W * 0.5, cy = H * 0.44;
        const cols = k === 'dragon' ? ['#6ee7b7', '#ffffff', '#93c5fd'] : ['#fde68a', '#f472b6', '#93c5fd', '#c084fc'];
        for (let i = 0; i < cols.length; i += 1) {
          const a = elapsed * 2.4 + (i * Math.PI * 2) / cols.length;
          fxCtx.fillStyle = cols[i];
          fxCtx.shadowColor = cols[i];
          fxCtx.shadowBlur = 10;
          drawFourPointStar(fxCtx, cx + Math.cos(a) * W * 0.24, cy + Math.sin(a) * H * 0.14, 6.2, a * 2);
        }
      } else if (k === 'constellation') {
        const visibleCount = Math.min(CONSTELLATION_PTS.length, Math.floor(elapsed * 5) + 2);
        fxCtx.strokeStyle = 'rgba(244, 224, 174, 0.42)';
        fxCtx.lineWidth = 1.1;
        fxCtx.beginPath();
        for (let i = 0; i < visibleCount; i += 1) {
          const [px, py] = CONSTELLATION_PTS[i];
          if (i === 0) fxCtx.moveTo(W * px, H * py);
          else fxCtx.lineTo(W * px, H * py);
        }
        fxCtx.stroke();
        for (let i = 0; i < visibleCount; i += 1) {
          const [px, py] = CONSTELLATION_PTS[i];
          fxCtx.fillStyle = i % 3 === 0 ? '#f9a8d4' : '#fef08a';
          drawFourPointStar(fxCtx, W * px, H * py, 5.5 + Math.sin(elapsed * 4 + i) * 1.5, elapsed);
        }
      } else if (k === 'zen') {
        const cx = W * 0.5, cy = H * 0.56;
        const breathe = 0.5 + 0.5 * Math.sin(elapsed * 2.2);
        bgFxCtx.strokeStyle = `rgba(244, 216, 152, ${(0.38 + breathe * 0.34).toFixed(2)})`;
        bgFxCtx.lineWidth = 1.6;
        bgFxCtx.beginPath();
        bgFxCtx.arc(cx, cy, H * (0.28 + breathe * 0.08), 0, Math.PI * 2);
        bgFxCtx.stroke();
      } else if (k === 'spotlight' || k === 'prism') {
        for (let i = 0; i < 2; i += 1) {
          const ang = (i === 0 ? -0.35 : 0.35) + Math.sin(elapsed * 4.5 + i * 2) * 0.25;
          fxCtx.save();
          fxCtx.translate(i === 0 ? W * 0.22 : W * 0.78, 0);
          fxCtx.rotate(ang);
          const g = fxCtx.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, i === 0 ? 'rgba(147,197,253,0.34)' : 'rgba(249,168,212,0.34)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          fxCtx.fillStyle = g;
          fxCtx.beginPath();
          fxCtx.moveTo(-6, 0);
          fxCtx.lineTo(-42, H);
          fxCtx.lineTo(42, H);
          fxCtx.lineTo(6, 0);
          fxCtx.closePath();
          fxCtx.fill();
          fxCtx.restore();
        }
      } else if (k === 'sunrise' || k === 'sunset') {
        const cx = W * 0.5, cy = H * 0.86;
        const g = bgFxCtx.createRadialGradient(cx, cy, 8, cx, cy, H * 0.55);
        g.addColorStop(0, k === 'sunrise' ? 'rgba(254, 240, 138, 0.36)' : 'rgba(244, 114, 182, 0.34)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        bgFxCtx.fillStyle = g;
        bgFxCtx.fillRect(0, 0, W, H);
      } else if (k === 'deepsea' || k === 'conch' || k === 'wheelchair' || k === 'fog' || k === 'skyhigh' || k === 'shootingstar' || k === 'gourmet' || k === 'contract' || k === 'compass' || k === 'scholar') {
        const cx = W * 0.5, cy = H * 0.5;
        for (let i = 0; i < 6; i += 1) {
          const a = elapsed * 2.0 + (i * Math.PI) / 3;
          fxCtx.fillStyle = k === 'deepsea' ? '#67e8f9' : '#fde68a';
          drawFourPointStar(fxCtx, cx + Math.cos(a) * W * 0.2, cy + Math.sin(a) * H * 0.14, 5.2, a);
        }
      }
      bgFxCtx.restore();
      fxCtx.restore();
    }

    // 3. Thrown Treat Projectile
    if (thrownTreat) {
      const p = Math.min(1, (now - thrownTreat.start) / thrownTreat.dur);
      const tx = thrownTreat.sx + (thrownTreat.ex - thrownTreat.sx) * p;
      const ty = thrownTreat.sy + (thrownTreat.ey - thrownTreat.sy) * p - Math.sin(p * Math.PI) * 58;
      fxCtx.save();
      fxCtx.shadowColor = thrownTreat.color;
      fxCtx.shadowBlur = 12;
      fxCtx.fillStyle = thrownTreat.color;
      drawFourPointStar(fxCtx, tx, ty, 7.5, p * 9);
      fxCtx.restore();
      if (p >= 1) {
        const cb = thrownTreat.onCatch;
        thrownTreat = null;
        if (cb) cb();
      }
    }

    // 4. Wand trail + cursor lure
    if (hasWand) {
      const lastPt = wandTrail[wandTrail.length - 1];
      const movedWand = !lastPt || Math.hypot(wandPos.x - lastPt.x, wandPos.y - lastPt.y) >= 1.2;
      if (movedWand || wandTrail.length === 0) {
        wandTrail.push({ x: wandPos.x, y: wandPos.y, a: 0.96 });
        if (wandTrail.length > 18) wandTrail.shift();
        if (movedWand && now - wandLastDustAt > 55) {
          wandLastDustAt = now;
          particles.push({ x: wandPos.x, y: wandPos.y, vx: (Math.random() - 0.5) * 0.6, vy: 0.35, r: 2.6, alpha: 0.85, decay: 0.028, color: '#fde68a', shape: 'star4', rot: 0, vrot: 0.08, glyph: '' });
        }
      }
    }
    for (let i = wandTrail.length - 1; i >= 0; i -= 1) {
      wandTrail[i].a -= 0.055;
      if (wandTrail[i].a <= 0) wandTrail.splice(i, 1);
    }
    if (wandTrail.length > 1) {
      fxCtx.save();
      for (let i = 1; i < wandTrail.length; i += 1) {
        const prev = wandTrail[i - 1], cur = wandTrail[i];
        fxCtx.strokeStyle = `rgba(248, 174, 226, ${(cur.a * 0.68).toFixed(2)})`;
        fxCtx.lineWidth = 1.4 + (i / wandTrail.length) * 3.0;
        fxCtx.lineCap = 'round';
        fxCtx.beginPath();
        fxCtx.moveTo(prev.x, prev.y);
        fxCtx.lineTo(cur.x, cur.y);
        fxCtx.stroke();
      }
      fxCtx.restore();
    }
    if (hasWand) {
      const tx = wandPos.x, ty = wandPos.y;
      fxCtx.save();
      fxCtx.shadowColor = '#93c5fd';
      fxCtx.shadowBlur = 14;
      fxCtx.fillStyle = '#ffffff';
      drawFourPointStar(fxCtx, tx, ty, 8.2 + Math.sin(now * 0.012) * 1.1, now * 0.006);
      fxCtx.restore();
    }

    // 5. Shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
      const sw = shockwaves[i];
      sw.r += (sw.maxR - sw.r) * 0.14 + 1.8;
      sw.alpha -= 0.030;
      if (sw.alpha <= 0 || sw.r >= sw.maxR) { shockwaves.splice(i, 1); continue; }
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, sw.alpha);
      fxCtx.strokeStyle = sw.color;
      fxCtx.lineWidth = 1.25;
      fxCtx.beginPath();
      if (sw.ground) fxCtx.ellipse(sw.x, sw.y, sw.r * 1.25, sw.r * 0.26, 0, 0, Math.PI * 2);
      else fxCtx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      fxCtx.stroke();
      fxCtx.restore();
    }

    // 6. Particles
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.antiGrav ? -0.025 : (p.shape === 'note' || p.shape === 'heart' ? -0.008 : 0.022);
      p.vx *= 0.97;
      p.rot += p.vrot || 0;
      p.alpha -= p.decay;
      if (p.alpha <= 0) { particles.splice(i, 1); continue; }
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, p.alpha);
      if (p.shape === 'star4') {
        fxCtx.fillStyle = p.color;
        drawFourPointStar(fxCtx, p.x, p.y, p.r, p.rot);
      } else if (p.shape === 'heart') {
        fxCtx.fillStyle = p.color;
        drawMiniHeart(fxCtx, p.x, p.y, p.r);
      } else if (p.shape === 'note') {
        fxCtx.font = `600 ${Math.round(p.r * 2.1)}px sans-serif`;
        fxCtx.fillStyle = p.color;
        fxCtx.fillText(p.glyph || '♪', p.x, p.y);
      } else {
        fxCtx.fillStyle = p.color;
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        fxCtx.fill();
      }
      fxCtx.restore();
    }

    // 7. Floating text popups
    for (let i = floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = floatingTexts[i];
      ft.y += ft.vy;
      ft.vy *= 0.96;
      ft.alpha -= ft.decay;
      if (ft.alpha <= 0) { floatingTexts.splice(i, 1); continue; }
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, ft.alpha);
      fxCtx.font = '600 11.5px -apple-system, "PingFang SC", sans-serif';
      fxCtx.textAlign = 'center';
      fxCtx.shadowColor = 'rgba(6, 8, 26, 0.88)';
      fxCtx.shadowBlur = 6;
      fxCtx.fillStyle = ft.color;
      fxCtx.fillText(ft.text, ft.x, ft.y);
      fxCtx.restore();
    }
  }

  // --- Canvas Sizing ---
  function syncCanvasSize() {
    const dpr = Math.min(2, global.devicePixelRatio || 2);
    const w = Math.max(1, canvasBox.clientWidth || Math.round(prefs.sizePx * 1.5));
    const h = Math.max(1, canvasBox.clientHeight || prefs.sizePx);
    viewW = w;
    viewH = h;
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    let mainResized = false;
    for (const [c, context] of [
      [bgFxCanvas, bgFxCtx],
      [canvas, ctx],
      [fxCanvas, fxCtx],
      [prevFrameCanvas, prevFrameCtx],
      [curFrameCanvas, curFrameCtx],
    ]) {
      if (c.width !== targetW || c.height !== targetH) {
        if (c === canvas) mainResized = true;
        c.width = targetW;
        c.height = targetH;
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
      }
    }
    if (mainResized) {
      clipXfade.active = false;
      hasDrawnFrame = false;
    }
  }
  global.addEventListener('resize', syncCanvasSize);
  if (typeof ResizeObserver === 'function' && canvasBox) {
    new ResizeObserver(() => syncCanvasSize()).observe(canvasBox);
  }
  syncCanvasSize();

  // --- Off-Thread Web Worker Sprite Sheet & Deduplicated Static Pose Decoding ---
  let decodeWorker = null;
  let decodeJobSeq = 0;
  const decodeJobs = new Map();
  if (typeof Worker === 'function' && typeof createImageBitmap === 'function') {
    try {
      decodeWorker = new Worker('./decode-worker.js');
      decodeWorker.onmessage = (e) => {
        const { id, bmp } = e.data || {};
        const resolver = decodeJobs.get(id);
        if (resolver) {
          decodeJobs.delete(id);
          resolver(bmp || null);
        } else if (bmp && typeof bmp.close === 'function') {
          try { bmp.close(); } catch {}
        }
      };
      decodeWorker.onerror = () => {
        for (const [, resolver] of decodeJobs) resolver(null);
        decodeJobs.clear();
        decodeWorker = null;
      };
    } catch {
      decodeWorker = null;
    }
  }

  function decodeBytesOffThread(u8, mimeType) {
    if (!u8 || !u8.byteLength || typeof createImageBitmap !== 'function') return Promise.resolve(null);
    const blob = new Blob([u8], { type: mimeType });
    if (decodeWorker) {
      return new Promise((resolve) => {
        const id = ++decodeJobSeq;
        decodeJobs.set(id, resolve);
        try {
          decodeWorker.postMessage({ id, blob });
        } catch {
          decodeJobs.delete(id);
          createImageBitmap(blob).then(resolve).catch(() => resolve(null));
        }
      });
    }
    return createImageBitmap(blob).catch(() => null);
  }

  let restBitmap = null;
  let drowsyBitmap = null;
  let sleepBitmap = null;

  const PINNED_SHEETS = new Set(['drag:0']);
  const MAX_LRU_SHEETS = 5;
  const sheetBitmaps = new Map();
  const sheetInflight = new Map();
  let mode = 'rest';
  let activeClip = null;
  let currentWorkState = 'idle';
  let frameIdx = 0;
  let prevFrameIdx = 0;
  let prevClip = null;
  let transitionSeq = 0;
  let pendingTransition = null;
  let lastTick = performance.now();
  let lastAmbientAt = performance.now();
  let lastLowGpuDrawAt = 0;

  function sheetKey(clipName, sheetIdx) {
    return `${clipName}:${sheetIdx}`;
  }

  function isSheetProtected(key) {
    if (PINNED_SHEETS.has(key)) return true;
    const sep = key.lastIndexOf(':');
    const clipName = sep >= 0 ? key.slice(0, sep) : key;
    const sIdx = sep >= 0 ? Number(key.slice(sep + 1)) : 0;
    if (activeClip && clipName === activeClip) return true;
    if (pendingTransition && pendingTransition.clip === clipName && sIdx === 0) return true;
    return false;
  }

  function evictLruSheets() {
    let unpinnedCount = 0;
    for (const entry of sheetBitmaps.values()) {
      if (!entry.pinned) unpinnedCount += 1;
    }
    while (unpinnedCount > MAX_LRU_SHEETS) {
      let victimKey = null;
      let oldestTs = Infinity;
      for (const [k, entry] of sheetBitmaps.entries()) {
        if (entry.pinned || isSheetProtected(k)) continue;
        if (entry.lastUsed < oldestTs) {
          oldestTs = entry.lastUsed;
          victimKey = k;
        }
      }
      if (!victimKey) break;
      const victim = sheetBitmaps.get(victimKey);
      sheetBitmaps.delete(victimKey);
      unpinnedCount -= 1;
      if (victim?.bitmap && typeof victim.bitmap.close === 'function') {
        try { victim.bitmap.close(); } catch {}
      }
    }
  }

  function getReadySheetBitmap(clipName, sheetIdx) {
    if (!clipName) return null;
    const entry = sheetBitmaps.get(sheetKey(clipName, sheetIdx));
    if (entry && entry.bitmap) {
      entry.lastUsed = performance.now();
      return entry.bitmap;
    }
    return null;
  }

  function requestSheetBitmap(clipName, sheetIdx) {
    const file = manifest?.clips?.[clipName]?.files?.[sheetIdx];
    if (!file || !bridge) return Promise.resolve(null);
    const key = sheetKey(clipName, sheetIdx);
    const existing = sheetBitmaps.get(key);
    if (existing && existing.bitmap) {
      existing.lastUsed = performance.now();
      return Promise.resolve(existing.bitmap);
    }
    if (sheetInflight.has(key)) return sheetInflight.get(key);

    const p = (async () => {
      try {
        const u8 = await bridge.readSheetBytes(file);
        if (!u8) return null;
        const bmp = await decodeBytesOffThread(u8, 'image/webp');
        if (!bmp) return null;
        const prev = sheetBitmaps.get(key);
        if (prev && prev.bitmap && prev.bitmap !== bmp && typeof prev.bitmap.close === 'function') {
          try { prev.bitmap.close(); } catch {}
        }
        sheetBitmaps.set(key, {
          bitmap: bmp,
          lastUsed: performance.now(),
          pinned: PINNED_SHEETS.has(key),
        });
        evictLruSheets();
        return bmp;
      } catch {
        return null;
      } finally {
        sheetInflight.delete(key);
      }
    })();
    sheetInflight.set(key, p);
    return p;
  }

  function snapshotCurrentCanvas(durationMs = 110) {
    if (!hasDrawnFrame || !canvas.width || !canvas.height) return;
    if (prevFrameCanvas.width !== canvas.width || prevFrameCanvas.height !== canvas.height) {
      prevFrameCanvas.width = canvas.width;
      prevFrameCanvas.height = canvas.height;
    }
    prevFrameCtx.save();
    prevFrameCtx.setTransform(1, 0, 0, 1, 0, 0);
    prevFrameCtx.clearRect(0, 0, prevFrameCanvas.width, prevFrameCanvas.height);
    prevFrameCtx.drawImage(canvas, 0, 0);
    prevFrameCtx.restore();
    clipXfade = { active: true, start: performance.now(), duration: Math.max(40, durationMs) };
  }

  function cancelPendingTransition() {
    transitionSeq += 1;
    pendingTransition = null;
  }

  function transitionToRest(xfadeMs = 120) {
    cancelPendingTransition();
    if (mode !== 'rest' || activeClip !== null) snapshotCurrentCanvas(xfadeMs);
    mode = 'rest';
    activeClip = null;
    prevClip = null;
    lastAmbientAt = performance.now();
  }

  function transitionToClip(nextMode, clipName, opts = {}) {
    if (!manifest?.clips?.[clipName]) return;
    const mySeq = ++transitionSeq;
    pendingTransition = { mode: nextMode, clip: clipName };
    const ready0 = getReadySheetBitmap(clipName, 0);
    const applyCommit = () => {
      if (mySeq !== transitionSeq) return;
      pendingTransition = null;
      snapshotCurrentCanvas(typeof opts.xfadeMs === 'number' ? opts.xfadeMs : 115);
      if (typeof opts.facingLeft === 'boolean') facingLeft = opts.facingLeft;
      mode = nextMode;
      activeClip = clipName;
      prevClip = null;
      frameIdx = Number.isInteger(opts.startFrame) ? Math.max(0, opts.startFrame) : 0;
      prevFrameIdx = frameIdx;
      lastTick = performance.now();
      lastAmbientAt = lastTick;
      if (typeof opts.onCommit === 'function') opts.onCommit(lastTick);
    };
    if (ready0) applyCommit();
    else requestSheetBitmap(clipName, 0).then((bmp) => { if (bmp && mySeq === transitionSeq) applyCommit(); });
  }

  function playClipOnce(clipName, opts = {}) {
    if (!manifest?.clips?.[clipName]) {
      if (opts.bubble) showBubble(opts.bubble, opts.tone || '', opts.durationMs || 3400);
      return;
    }
    if (!opts.silentSound) {
      const snd = { click_happy: 'nya', click_shy: 'nya', click_tickle: 'bonk', click_tsundere: 'hiss', click_wave: 'nya', eat_token: 'nom', work_wait: 'alert', work_success: 'palm', work_error: 'hiss' }[clipName];
      if (snd) playSound(snd);
    }
    if (opts.bubble !== false) showBubble(opts.bubble || (DB ? DB.pickAmbient() : ''), opts.tone || '', opts.durationMs || 3600);
    transitionToClip('oneshot', clipName, opts);
  }

  function applyWorkState(st) {
    currentWorkState = st || 'idle';
    if (dragging || strollActive || Date.now() < napUntil) return;
    if (currentWorkState === 'think') transitionToClip('workloop', 'work_think');
    else if (currentWorkState === 'tool') transitionToClip('workloop', 'work_tool');
    else if (currentWorkState === 'wait') { playSound('alert'); transitionToClip('workloop', 'work_wait'); }
    else if (currentWorkState === 'result') transitionToClip('workloop', 'work_result');
    else if (currentWorkState === 'error') playClipOnce('work_error', { bubble: tt('clips.work_error'), tone: 'error', durationMs: 4200 });
    else transitionToRest(120);
  }

  // --- Accessories & Transformation ---
  function drawAccessoryBehind(targetCtx, W, H, now) {
    if ((prefs.care?.equippedAcc || 'none') !== 'wings') return;
    const t = now / 1000;
    const flap = Math.sin(t * 4.2) * 0.14;
    targetCtx.save();
    for (const side of [-1, 1]) {
      targetCtx.save();
      targetCtx.translate(W * (0.5 + side * 0.08), H * 0.56);
      targetCtx.scale(side, 1);
      targetCtx.rotate(-0.18 + flap);
      const g = targetCtx.createLinearGradient(0, -18, W * 0.16, 22);
      g.addColorStop(0, 'rgba(147, 197, 253, 0.58)');
      g.addColorStop(1, 'rgba(249, 168, 212, 0.18)');
      targetCtx.fillStyle = g;
      targetCtx.strokeStyle = 'rgba(232, 240, 255, 0.55)';
      targetCtx.beginPath();
      targetCtx.moveTo(0, 0);
      targetCtx.bezierCurveTo(W * 0.07, -H * 0.14, W * 0.17, -H * 0.08, W * 0.16, H * 0.02);
      targetCtx.bezierCurveTo(W * 0.13, H * 0.06, W * 0.09, H * 0.12, W * 0.03, H * 0.09);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.restore();
    }
    targetCtx.restore();
  }

  function drawAccessoryFront(targetCtx, W, H, now) {
    const acc = prefs.care?.equippedAcc || 'none';
    if (acc === 'none' || acc === 'wings') return;
    const t = now / 1000;
    targetCtx.save();
    if (acc === 'halo') {
      const cx = W * 0.5, cy = H * 0.19 + Math.sin(t * 2.6) * 2.2;
      targetCtx.strokeStyle = '#fde68a';
      targetCtx.lineWidth = 2.0;
      targetCtx.beginPath();
      targetCtx.ellipse(cx, cy, W * 0.085, H * 0.024, 0, 0, Math.PI * 2);
      targetCtx.stroke();
    } else if (acc === 'crown') {
      const cx = W * 0.5, cy = H * 0.22 + Math.sin(t * 3.0) * 1.4;
      targetCtx.fillStyle = '#fde68a';
      targetCtx.beginPath();
      targetCtx.moveTo(cx - 13, cy + 7);
      targetCtx.lineTo(cx - 15, cy - 3);
      targetCtx.lineTo(cx - 5, cy + 2);
      targetCtx.lineTo(cx, cy - 8);
      targetCtx.lineTo(cx + 5, cy + 2);
      targetCtx.lineTo(cx + 15, cy - 3);
      targetCtx.lineTo(cx + 13, cy + 7);
      targetCtx.closePath();
      targetCtx.fill();
    } else if (acc === 'glasses') {
      const cy = H * 0.46;
      const r = W * 0.032;
      targetCtx.strokeStyle = 'rgba(186, 220, 255, 0.90)';
      targetCtx.lineWidth = 1.4;
      targetCtx.strokeRect(W * 0.432, cy - r * 0.7, r * 1.9, r * 1.4);
      targetCtx.strokeRect(W * 0.506, cy - r * 0.7, r * 1.9, r * 1.4);
    } else if (acc === 'orbit') {
      const cx = W * 0.5, cy = H * 0.52;
      const a1 = t * 1.4, a2 = a1 + Math.PI;
      const rx = W * 0.18, ry = H * 0.12;
      targetCtx.fillStyle = '#f9a8d4';
      drawFourPointStar(targetCtx, cx + Math.cos(a1) * rx, cy + Math.sin(a1) * ry, 5.2, t * 2);
      targetCtx.fillStyle = '#fde68a';
      drawFourPointStar(targetCtx, cx + Math.cos(a2) * rx, cy + Math.sin(a2) * ry, 5.2, -t * 2);
    }
    targetCtx.restore();
  }

  function drawTransformed(now, drawFn) {
    const W = viewW || Math.round(prefs.sizePx * 1.5);
    const H = viewH || prefs.sizePx;
    const dtTotal = Math.min(0.033, Math.max(0.001, (now - physLastNow) / 1000));
    physLastNow = now;

    const isDraggingPose = mode === 'drag' && !landAnim.active;
    if (isDraggingPose) {
      const staleMs = now - dragFeedAt;
      if (staleMs > 26) {
        const decay = Math.exp(-dtTotal * (staleMs > 70 ? 15.0 : 7.5));
        dragFeedVx *= decay;
        dragFeedVy *= decay;
      }
    } else {
      dragFeedVx *= Math.exp(-dtTotal * 18.0);
      dragFeedVy *= Math.exp(-dtTotal * 18.0);
    }

    let squashTargetX = 1.0, squashTargetY = 1.0, bodyTargetX = 0.0, bodyTargetY = 0.0, wantPivotY = 0.90;
    if (isDraggingPose) {
      wantPivotY = 0.24;
      const vyStretch = Math.max(-0.11, Math.min(0.14, -dragFeedVy * 0.0085));
      squashTargetY = 1.0 + vyStretch;
      squashTargetX = 1.0 / Math.max(0.84, Math.min(1.18, squashTargetY));
      targetTilt = Math.max(-22, Math.min(22, dragFeedVx * 1.15));
      bodyTargetX = Math.max(-8, Math.min(8, -dragFeedVx * 0.45));
      bodyTargetY = Math.max(-6, Math.min(6, -dragFeedVy * 0.35));
    } else if (!wandMode && !catHovered && !landAnim.active) {
      targetTilt *= Math.exp(-dtTotal * 11.0);
    }

    let entScale = 1.0, entY = 0, entAlpha = 1.0;
    if (entranceAnim.active) {
      const p = Math.min(1, (now - entranceAnim.start) / entranceAnim.duration);
      if (p >= 1) entranceAnim.active = false;
      else {
        const inv = 1 - p;
        entScale = 0.45 + 0.55 * (1 - Math.pow(inv, 3) * Math.cos(p * Math.PI * 2.2));
        entY = -36 * Math.pow(inv, 2.4);
        entAlpha = Math.min(1, p * 2.5);
      }
    }

    let extraRotDeg = 0, extraY = 0, extraX = 0, wantFloatY = 0;
    if (activeEggFx.kind === 'zerog' && now < activeEggFx.until) {
      const t = (now - activeEggFx.start) / 1000;
      extraRotDeg = 180 + Math.sin(t * 2.5) * 8;
      extraY = Math.sin(t * 2.1) * 6;
      wantFloatY = Math.round(32 + Math.sin(t * 2.0) * 8);
    } else if (activeEggFx.kind === 'glitch404' && now < activeEggFx.until) {
      entAlpha *= 0.32 + 0.52 * (Math.sin(now * 0.045) > 0 ? 1 : 0.25);
      extraX = (Math.random() - 0.5) * 6;
    } else if (activeBuff.kind === 'float' && now < activeBuff.until) {
      const t = now / 1000;
      extraY = Math.sin(t * 2.8) * 7;
      wantFloatY = Math.round(24 + Math.sin(t * 2.1) * 7);
    } else if (activeBuff.kind === 'zoomie' && now < activeBuff.until) {
      extraY = -Math.abs(Math.sin(now / 110)) * 5;
    }

    const subSteps = Math.max(1, Math.ceil(dtTotal / 0.0085));
    const sdt = dtTotal / subSteps;
    for (let s = 0; s < subSteps; s += 1) {
      squashVx += (-210 * (squashX - squashTargetX) - 13.4 * squashVx) * sdt;
      squashVy += (-210 * (squashY - squashTargetY) - 13.4 * squashVy) * sdt;
      squashX += squashVx * sdt;
      squashY += squashVy * sdt;
      tiltVel += (-160 * (tiltDeg - targetTilt) - 12.2 * tiltVel) * sdt;
      tiltDeg += tiltVel * sdt;
      bodyVx += (-200 * (bodyOffX - bodyTargetX) - 15.0 * bodyVx) * sdt;
      bodyVy += (-200 * (bodyOffY - bodyTargetY) - 15.0 * bodyVy) * sdt;
      bodyOffX += bodyVx * sdt;
      bodyOffY += bodyVy * sdt;
    }
    squashX = Math.max(0.68, Math.min(1.40, squashX));
    squashY = Math.max(0.65, Math.min(1.38, squashY));
    tiltDeg = Math.max(-28, Math.min(28, tiltDeg));
    bodyOffX = Math.max(-18, Math.min(18, bodyOffX));
    bodyOffY = Math.max(-16, Math.min(16, bodyOffY));
    pivotNormY += (wantPivotY - pivotNormY) * (1 - Math.exp(-dtTotal * 18.0));

    if (!dragging && !strollActive && Math.abs(wantFloatY - floatOffsetCur) >= 1) {
      floatOffsetCur += (wantFloatY - floatOffsetCur) * 0.14;
      bridge?.setFloatOffset(Math.round(floatOffsetCur));
    }

    let xfadeAlpha = 1;
    if (clipXfade.active) {
      const xp = (now - clipXfade.start) / clipXfade.duration;
      if (xp >= 1 || !hasDrawnFrame || prevFrameCanvas.width !== canvas.width) clipXfade.active = false;
      else xfadeAlpha = xp * xp * (3 - 2 * xp);
    }

    const targetCtx = clipXfade.active ? curFrameCtx : ctx;
    targetCtx.clearRect(0, 0, W, H);
    targetCtx.save();
    targetCtx.globalAlpha = entAlpha;
    const pivotX = W * 0.5, pivotY = H * pivotNormY;
    targetCtx.translate(pivotX + extraX + bodyOffX, pivotY + entY + extraY + bodyOffY);
    const totalRot = tiltDeg + extraRotDeg;
    if (Math.abs(totalRot) > 0.04) targetCtx.rotate((totalRot * Math.PI) / 180);
    targetCtx.scale(squashX * entScale * (facingLeft ? -1 : 1), squashY * entScale);
    targetCtx.translate(-pivotX, -pivotY);
    drawAccessoryBehind(targetCtx, W, H, now);
    drawFn(targetCtx, W, H, entAlpha);
    drawAccessoryFront(targetCtx, W, H, now);
    targetCtx.restore();

    if (clipXfade.active) {
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1 - xfadeAlpha;
      ctx.drawImage(prevFrameCanvas, 0, 0);
      if (HAS_PLUS_LIGHTER) ctx.globalCompositeOperation = 'plus-lighter';
      ctx.globalAlpha = xfadeAlpha;
      ctx.drawImage(curFrameCanvas, 0, 0);
      ctx.restore();
    }
    hasDrawnFrame = true;
  }

  function pickRestPoseSource(now) {
    const openSrc = restBitmap;
    const halfSrc = drowsyBitmap || openSrc;
    const closedSrc = sleepBitmap || halfSrc;
    if (Date.now() < napUntil) {
      const since = Date.now() - napStartAt;
      const remain = napUntil - Date.now();
      return { src: since < 260 || remain < 260 ? halfSrc : closedSrc, sleeping: true };
    }
    if (now < strokeBlissUntil) return { src: halfSrc, sleeping: false };
    const dtBlink = now - nextBlinkAt;
    if (dtBlink >= 0) {
      const totalDur = blinkDouble ? 340 : 150;
      if (dtBlink < 38) return { src: halfSrc, sleeping: false };
      if (dtBlink < 112) return { src: closedSrc, sleeping: false };
      if (dtBlink < 150) return { src: halfSrc, sleeping: false };
      if (dtBlink >= totalDur) {
        nextBlinkAt = now + 3200 + Math.random() * 3000;
        blinkDouble = Math.random() < 0.20;
      }
    }
    return { src: openSrc, sleeping: false };
  }

  function drawProceduralFallbackCat(targetCtx, W, H, now) {
    const cx = W * 0.5, cy = H * 0.56;
    const pulse = 0.5 + 0.5 * Math.sin(now / 700);
    targetCtx.save();
    targetCtx.fillStyle = 'rgba(130, 168, 255, 0.25)';
    targetCtx.strokeStyle = 'rgba(244, 216, 152, 0.8)';
    targetCtx.lineWidth = 2;
    targetCtx.beginPath();
    targetCtx.ellipse(cx, cy, W * 0.14, H * 0.22, 0, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();
    targetCtx.fillStyle = '#fde68a';
    drawFourPointStar(targetCtx, cx, cy, 12 + pulse * 3, now * 0.002);
    targetCtx.restore();
  }

  function drawRest(now) {
    const { src, sleeping } = pickRestPoseSource(now);
    if (sleeping && !wandMode && !catHovered && mode === 'rest') {
      targetTilt = Math.sin(now / 2600) * 2.4;
    }
    drawTransformed(now, (targetCtx, W, H) => {
      if (!src) {
        drawProceduralFallbackCat(targetCtx, W, H, now);
        return;
      }
      const period = sleeping ? 4800 : 3400;
      const breathWave = 0.5 - 0.5 * Math.cos((now / period) * Math.PI * 2);
      const sway = Math.sin(now / (sleeping ? 3100 : 2100)) * (sleeping ? 1.15 : 0.85);
      const breathScaleY = 1.0 + (sleeping ? 0.022 : 0.017) * breathWave;
      const breathY = (sleeping ? -1.4 : -2.2) * breathWave;
      const dh = H * breathScaleY;
      targetCtx.drawImage(src, 0, 0, src.width, src.height, sway, H - dh + breathY, W, dh);

      if (sleeping) {
        const rBub = Math.max(3.5, H * 0.016 + H * 0.016 * breathWave);
        const bx = sway + W * 0.535 + rBub * 0.55;
        const by = H * 0.482 + breathY - rBub * 0.45;
        targetCtx.fillStyle = 'rgba(186, 230, 253, 0.42)';
        targetCtx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
        targetCtx.beginPath();
        targetCtx.arc(bx, by, rBub, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
      }
    });
  }

  function updatePomodoroHud() {
    if (pomoEndAt > 0) {
      const remain = pomoEndAt - Date.now();
      if (remain <= 0) {
        pomoEndAt = 0;
        pomoTotalMs = 0;
        pomoPill.classList.remove('show');
        const W = viewW || Math.round(prefs.sizePx * 1.5);
        const H = viewH || prefs.sizePx;
        synthPlay('pomodoroDone');
        spawnBurst(W / 2, H * 0.42, 22, ['#6ee7b7', '#fde68a', '#93c5fd', '#f5a6d8'], 'star4');
        spawnTextPopup(W / 2, H * 0.28, '✦ 专注完成 +8 ♥', '#6ee7b7');
        playClipOnce('work_success', { bubble: tt('toast.pomoDone'), tone: 'success', durationMs: 6500, silentSound: true });
      } else {
        const sec = Math.ceil(remain / 1000);
        pomoTxt.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
        pomoPill.classList.add('show');
      }
    } else {
      pomoPill.classList.remove('show');
    }
  }

  function loop(now) {
    if (windowPaused) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(loop);

    const idleStatic = lowGpuIdle && mode === 'rest' && !pomoEndAt && !activeEggFx.kind && !wandMode && !dragging && !strollActive && particles.length === 0 && shockwaves.length === 0 && floatingTexts.length === 0 && !landAnim.active && !entranceAnim.active;
    if (idleStatic && now - lastLowGpuDrawAt < 55) return;
    lastLowGpuDrawAt = now;

    updatePomodoroHud();
    renderFx(now);

    const W = viewW || Math.round(prefs.sizePx * 1.5);
    const H = viewH || prefs.sizePx;
    const isNapping = Date.now() < napUntil;
    if (napWasActive && !isNapping) {
      napWasActive = false;
      if (currentWorkState && currentWorkState !== 'idle') applyWorkState(currentWorkState);
    }
    if (isNapping && now - lastZzzAt > 850) {
      lastZzzAt = now;
      particles.push({ x: W * (0.55 + Math.random() * 0.06), y: H * 0.28, vx: 0.25, vy: -0.55, r: 6.5, alpha: 0.85, decay: 0.011, color: '#bae6fd', shape: 'note', rot: 0, vrot: 0, glyph: 'Z' });
    }
    const curD = new Date();
    if (curD.getMinutes() === 0 && curD.getHours() !== lastChimeHour) {
      lastChimeHour = curD.getHours();
      if (mode === 'rest' && currentWorkState === 'idle') {
        synthPlay('starChime');
        showBubble(tt('toast.hourlyChime', { h: String(lastChimeHour).padStart(2, '0') }), '', 5200);
      }
    }

    if (strollActive && mode === 'stroll') {
      if (now >= strollUntil) { stopStroll(); drawRest(now); return; }
      if (now >= strollTurnUntil && now - strollLastStepAt >= 28) {
        strollLastStepAt = now;
        const speed = activeBuff.kind === 'zoomie' && activeBuff.until > now ? 3.4 : 2.1;
        bridge?.strollStep(strollDirX * speed, strollDirY * speed);
      }
    }

    if (wandMode && (wandPos.inside || wandPos.near) && mode !== 'drag') {
      const dx = wandPos.x - W * 0.5, dy = wandPos.y - H * 0.52;
      targetTilt = Math.max(-15, Math.min(15, dx * 0.11));
      facingLeft = dx < -14;
      if (wandPos.inside) {
        const dist = Math.hypot(dx, dy);
        if (dist < Math.max(54, H * 0.24)) {
          wandCatchAccum += 16;
          if (wandCatchAccum >= 320 && now - wandLastCatchAt > 1400) triggerWandCatch(wandPos.x, wandPos.y, now);
        } else {
          wandCatchAccum = Math.max(0, wandCatchAccum - 12);
        }
      }
    }

    if (mode === 'rest') {
      if (!isNapping && manifest && !pendingTransition && now - lastAmbientAt >= (prefs.autoStroll ? 11000 : 16000)) {
        lastAmbientAt = now;
        if (prefs.autoStroll && !wandMode && currentWorkState === 'idle' && Math.random() < 0.58) {
          startStroll(11000, false);
        } else {
          const wantWhisper = DB && prefs.showBubbles !== false && !bubbleEl.classList.contains('show') && Math.random() < 0.34;
          playClipOnce(Math.random() < 0.68 ? 'idle' : 'turn', { bubble: wantWhisper ? DB.pickAmbient() : false, durationMs: 4200, silentSound: true });
        }
      }
      if (mode === 'rest') {
        drawRest(now);
        return;
      }
    }

    if (!manifest || !activeClip) { transitionToRest(100); drawRest(now); return; }

    const perSheet = manifest.framesPerSheet;
    const meta = manifest.clips[activeClip];
    const speedMult = activeBuff.kind === 'zoomie' && activeBuff.until > now ? 1.38 : 1.0;
    const interval = 1000 / ((meta?.fps || 12.13) * speedMult);
    if (now - lastTick >= interval) {
      const nextFrameIdx = frameIdx + 1;
      if (nextFrameIdx === 10 && meta?.files?.length > 1) requestSheetBitmap(activeClip, 1);
      if (nextFrameIdx >= manifest.frames) {
        if (mode === 'workloop' || mode === 'drag' || mode === 'stroll') {
          if (getReadySheetBitmap(activeClip, 0)) {
            prevFrameIdx = frameIdx;
            prevClip = activeClip;
            frameIdx = 0;
            lastTick = now;
          } else {
            requestSheetBitmap(activeClip, 0);
            lastTick = now;
          }
        } else {
          if (currentWorkState && currentWorkState !== 'idle' && currentWorkState !== 'error') {
            applyWorkState(currentWorkState);
          } else {
            transitionToRest(120);
            if (!wandMode) facingLeft = false;
            drawRest(now);
            return;
          }
        }
      } else {
        const nextSheetIdx = Math.floor(nextFrameIdx / perSheet);
        if (getReadySheetBitmap(activeClip, nextSheetIdx)) {
          prevFrameIdx = frameIdx;
          prevClip = activeClip;
          frameIdx = nextFrameIdx;
          lastTick = now;
        } else {
          requestSheetBitmap(activeClip, nextSheetIdx);
          lastTick = now;
        }
      }
    }

    const curSheetIdx = Math.floor(frameIdx / perSheet);
    const curLocalIdx = frameIdx % perSheet;
    const curBmp = getReadySheetBitmap(activeClip, curSheetIdx);
    if (!curBmp) {
      requestSheetBitmap(activeClip, curSheetIdx);
      drawRest(now);
      return;
    }

    drawTransformed(now, (targetCtx, cw, ch) => {
      const col = curLocalIdx % manifest.cols;
      const row = Math.floor(curLocalIdx / manifest.cols);
      targetCtx.drawImage(curBmp, col * manifest.frameW, row * manifest.frameH, manifest.frameW, manifest.frameH, 0, 0, cw, ch);
    });
  }

  function ensureRafRunning() {
    if (!windowPaused && !rafId) {
      lastLowGpuDrawAt = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  // --- Interaction Handlers ---
  function startStroll(durationMs = 15000, announce = true) {
    if (Date.now() < napUntil) napUntil = 0;
    const ang = Math.random() < 0.5 ? (Math.random() - 0.5) * 0.45 : Math.PI + (Math.random() - 0.5) * 0.45;
    strollDirX = Math.cos(ang);
    strollDirY = Math.sin(ang);
    strollActive = true;
    strollUntil = performance.now() + durationMs;
    strollTurnUntil = 0;
    strollNextDriftAt = performance.now() + 2600;
    mode = 'stroll';
    transitionToClip('stroll', 'move_step', { facingLeft: strollDirX < 0 });
    if (announce) showBubble(DB ? DB.pickAction('strollStart') : tt('toast.strollStart'), '', 2400);
  }

  function stopStroll(silent = false) {
    if (!strollActive) return;
    strollActive = false;
    facingLeft = false;
    if (mode === 'stroll') transitionToRest(140);
    if (!silent) showBubble(tt('toast.strollPause'), '', 1600);
  }

  function toggleWandMode(forceVal = null) {
    wandMode = forceVal === null ? !wandMode : Boolean(forceVal);
    if (wandMode) {
      if (Date.now() < napUntil) napUntil = 0;
      stopStroll(true);
      wandCatchAccum = 0;
      stageEl.classList.add('wand-active');
      btnWand.classList.add('active-on');
      showBubble(tt('toast.wandOn'), '', 4200);
    } else {
      stageEl.classList.remove('wand-active');
      btnWand.classList.remove('active-on');
      wandPos.inside = false;
      wandCatchAccum = 0;
      facingLeft = false;
      showBubble(tt('toast.wandOff'), '', 1800);
    }
  }

  function triggerWandCatch(cx, cy, now = performance.now()) {
    wandCatchAccum = 0;
    wandLastCatchAt = now;
    wandCatchCount += 1;
    impulseJelly(0.18, -0.15, 1.45, -1.45);
    if (wandCatchCount >= 3 && !(prefs.unlockedEggs || []).includes('wand_master')) {
      bridge?.dispatchAction('egg', 'wand_master');
      return;
    }
    playSound('palm');
    synthPlay('starChime');
    spawnShockwave(cx, cy, 74, 'rgba(248, 174, 226, 0.82)');
    spawnBurst(cx, cy, 18, ['#f9a8d4', '#fde68a', '#93c5fd', '#ffffff'], 'star4');
    spawnTextPopup(cx, cy - 16, `★ (${Math.min(3, wandCatchCount)}/3) +2 ♥`, '#fde68a');
    bridge?.dispatchAction('pat', { aff: 2 });
    playClipOnce('click_happy', { bubble: DB ? DB.pickAction('wandCatch') : tt('toast.wandCatch'), durationMs: 2800, silentSound: true });
  }

  function performEasterEggVisuals(eggId, kwHint = '', isNew = false) {
    const egg = (constants.EASTER_EGGS || []).find((e) => e.id === eggId);
    if (!egg) return;
    const locEgg = localizeEggItem(egg);
    if (Date.now() < napUntil) napUntil = 0;
    stopStroll(true);
    const W = viewW || Math.round(prefs.sizePx * 1.5);
    const H = viewH || prefs.sizePx;
    if (egg.sfx) synthPlay(egg.sfx);
    if (egg.wav) playSound(egg.wav);
    if (egg.fxKind) {
      activeEggFx = { kind: egg.fxKind, start: performance.now(), until: performance.now() + (egg.fxDur || 5000) };
    }
    impulseJelly(0.18, -0.16, 1.4, -1.4);
    spawnShockwave(W / 2, H * 0.48, H * 0.42, 'rgba(248, 224, 166, 0.78)');
    spawnBurst(W / 2, H * 0.46, 18, ['#93c5fd', '#ddd6fe', '#f5a6d8', '#fde68a'], 'star4');
    if (locEgg.popup) spawnTextPopup(W / 2, H * 0.24, locEgg.popup, '#fde68a');
    const cameoLine = DB && typeof DB.pickAiCameo === 'function' ? DB.pickAiCameo(eggId, kwHint) : '';
    const prefix = isNew ? tt('toast.eggNewPrefix') : '';
    playClipOnce(egg.clip || 'click_happy', {
      bubble: `${prefix}${cameoLine || locEgg.line}`,
      tone: 'egg',
      durationMs: 6500,
      silentSound: true,
    });
  }

  function performFeedVisuals(flavor = 'token') {
    if (Date.now() < napUntil) napUntil = 0;
    stopStroll(true);
    const s = constants.SNACKS?.[flavor] || { name: '星光 Token', aff: 2, colors: ['#fef3c7', '#93c5fd'], dotColor: '#fde68a' };
    const W = viewW || Math.round(prefs.sizePx * 1.5);
    const H = viewH || prefs.sizePx;
    thrownTreat = {
      sx: Math.random() < 0.5 ? W * 0.14 : W * 0.86,
      sy: H * 0.16,
      ex: W * 0.5,
      ey: H * 0.54,
      start: performance.now(),
      dur: 340,
      color: s.dotColor || '#fde68a',
      onCatch: () => {
        impulseJelly(0.14, -0.12, 1.1, -1.1);
        spawnBurst(W / 2, H * 0.48, 14, s.colors || ['#fde68a', '#93c5fd'], flavor === 'matcha' ? 'heart' : 'star4');
        spawnTextPopup(W / 2, H * 0.34, `+${s.aff || 2} ♥`, s.dotColor || '#fde68a');
        if (s.buff === 'zoomie') { activeBuff = { kind: 'zoomie', until: performance.now() + 12000 }; synthPlay('starChime'); }
        else if (s.buff === 'float') { activeBuff = { kind: 'float', until: performance.now() + 10000 }; synthPlay('zeroGWoosh'); }
        playClipOnce('eat_token', { bubble: DB ? DB.pickSnack(flavor) : s.name, durationMs: 4000 });
      },
    };
  }

  // --- Hit Testing & Anatomical Poke / Hair Stroke ---
  let catHovered = false;
  let dragging = false;
  let moved = false;
  let downSX = 0;
  let downSY = 0;
  let downCX = 0;
  let downCY = 0;
  let tapStreak = 0;
  let lastTapAt = 0;
  let pokeCount = 0;
  let lastPokeAt = 0;
  let zoneStreak = { zone: '', count: 0, at: 0 };
  let recentZones = [];
  let strokeLastX = null;
  let strokeLastY = null;
  let strokeLastMoveAt = 0;
  let strokeDist = 0;
  let strokeNoteIdx = 0;
  let strokeSoundAt = 0;

  function isPointOnCat(cx, cy) {
    const W = viewW || Math.round(prefs.sizePx * 1.5);
    const H = viewH || prefs.sizePx;
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || cx < 0 || cx > W || cy < 0 || cy > H) return false;
    let nx = cx / W;
    let ny = cy / H;
    if (facingLeft) nx = 1 - nx;

    let srcImg = restBitmap;
    let sx = 0, sy = 0, sw = srcImg?.width || 0, sh = srcImg?.height || 0, key = 'rest';
    if (mode !== 'rest' && manifest && activeClip) {
      const sIdx = Math.floor(frameIdx / manifest.framesPerSheet);
      const lIdx = frameIdx % manifest.framesPerSheet;
      const cand = getReadySheetBitmap(activeClip, sIdx);
      if (cand) {
        srcImg = cand;
        sx = (lIdx % manifest.cols) * manifest.frameW;
        sy = Math.floor(lIdx / manifest.cols) * manifest.frameH;
        sw = manifest.frameW;
        sh = manifest.frameH;
        key = `${activeClip}:${frameIdx}`;
      }
    }
    if (!srcImg || !sw || !sh) return nx >= 0.34 && nx <= 0.66 && ny >= 0.22 && ny <= 0.96;
    try {
      if (hitCacheKey !== key) {
        hitCtx.clearRect(0, 0, HIT_W, HIT_H);
        hitCtx.drawImage(srcImg, sx, sy, sw, sh, 0, 0, HIT_W, HIT_H);
        hitCacheKey = key;
      }
      const x0 = Math.min(HIT_W - 1, Math.max(0, Math.floor(nx * HIT_W)));
      const y0 = Math.min(HIT_H - 1, Math.max(0, Math.floor(ny * HIT_H)));
      const data = hitCtx.getImageData(x0, y0, 1, 1).data;
      return data[3] >= 36;
    } catch {
      return nx >= 0.34 && nx <= 0.66 && ny >= 0.22 && ny <= 0.96;
    }
  }

  function detectHitZone(cx, cy) {
    const W = viewW || Math.round(prefs.sizePx * 1.5);
    const H = viewH || prefs.sizePx;
    let nx = cx / W;
    if (facingLeft) nx = 1 - nx;
    const ny = cy / H;
    if (nx >= 0.54 && nx <= 0.65 && ny >= 0.29 && ny <= 0.44) return 'hairpin';
    if (ny >= 0.18 && ny <= 0.29 && nx >= 0.44 && nx <= 0.56) return 'ahoge';
    if (ny >= 0.18 && ny <= 0.38 && nx >= 0.36 && nx <= 0.64) return 'head';
    if (ny > 0.38 && ny <= 0.54 && nx >= 0.40 && nx <= 0.58) return 'face';
    if (nx >= 0.53 && nx <= 0.67 && ny >= 0.70 && ny <= 0.96) return 'tail';
    return 'body';
  }

  function handleZonePoke(zone, cx, cy) {
    if (Date.now() < napUntil) { napUntil = 0; showBubble(DB ? DB.pickAction('wakeUp') : tt('toast.wakeUpBubble'), '', 3200); return; }
    stopStroll(true);
    const now = Date.now();
    pokeCount = now - lastPokeAt < 2600 ? pokeCount + 1 : 1;
    lastPokeAt = now;
    if (zoneStreak.zone === zone && now - zoneStreak.at < 2600) zoneStreak.count += 1;
    else zoneStreak = { zone, count: 1, at: now };

    recentZones.push({ zone, at: now });
    recentZones = recentZones.filter((z) => now - z.at < 5000);
    const distinct = new Set(recentZones.map((z) => z.zone));

    if (zone === 'hairpin' && zoneStreak.count >= 3) { zoneStreak.count = 0; bridge?.dispatchAction('egg', 'zerog'); return; }
    if (zone === 'ahoge' && zoneStreak.count >= 3) { zoneStreak.count = 0; bridge?.dispatchAction('egg', 'ahoge_radar'); return; }
    if (zone === 'tail' && zoneStreak.count >= 3) { zoneStreak.count = 0; bridge?.dispatchAction('egg', 'tail_alarm'); return; }
    if (zone === 'face' && zoneStreak.count >= 4) { zoneStreak.count = 0; bridge?.dispatchAction('egg', 'heterochromia'); return; }
    if (pokeCount >= 7) { pokeCount = 0; bridge?.dispatchAction('egg', 'tokentax'); return; }
    if (distinct.size >= 3 && !(prefs.unlockedEggs || []).includes('combo_fever')) {
      recentZones = [];
      bridge?.dispatchAction('egg', 'combo_fever');
      return;
    }

    const W = viewW || Math.round(prefs.sizePx * 1.5);
    const H = viewH || prefs.sizePx;
    const fxX = Number.isFinite(cx) ? cx : W / 2;
    const fxY = Number.isFinite(cy) ? cy : H * 0.44;
    impulseJelly(0.14, -0.13, 1.15, -1.15);
    tiltVel += ((fxX / W - 0.5) * 2) * 58;
    bridge?.dispatchAction('pat', { aff: 1 });
    if (quotaInfo) renderQuotaPill(quotaInfo, 4200);

    if (zone === 'hairpin') {
      synthPlay('starChime');
      spawnBurst(fxX, fxY, 10, ['#fde68a', '#93c5fd', '#ffffff'], 'star4');
      playClipOnce('click_wave', { bubble: DB ? DB.pickZone('hairpin') : '', silentSound: true });
    } else if (zone === 'ahoge') {
      synthPlay('radarPing');
      spawnBurst(fxX, fxY, 8, ['#67e8f9', '#93c5fd'], 'star4');
      playClipOnce('turn', { bubble: DB ? DB.pickZone('ahoge') : '', silentSound: true });
    } else if (zone === 'head') {
      spawnBurst(fxX, fxY, 8, ['#f9a8d4', '#ddd6fe', '#fde68a'], 'heart');
      spawnTextPopup(fxX, fxY - 12, '+1 ♥', '#f9a8d4');
      playClipOnce(Math.random() < 0.65 ? 'click_happy' : 'click_shy', { bubble: DB ? DB.pickZone('head') : '' });
    } else if (zone === 'face') {
      spawnBurst(fxX, fxY, 8, ['#f9a8d4', '#fda4af'], 'bokeh');
      playClipOnce('click_shy', { bubble: DB ? DB.pickZone('face') : '' });
    } else if (zone === 'tail') {
      impulseJelly(-0.13, 0.16, -1.25, 1.45);
      playClipOnce('click_tsundere', { bubble: DB ? DB.pickZone('tail') : '' });
    } else {
      spawnBurst(fxX, fxY, 8, ['#93c5fd', '#ddd6fe'], 'star4');
      playClipOnce(Math.random() < 0.55 ? 'click_tickle' : 'click_happy', { bubble: DB ? DB.pickZone('body') : '' });
    }
  }

  function processHairStroke(cx, cy, W, H, onCat, nowPerf) {
    if (!onCat || mode === 'drag' || Date.now() < napUntil) {
      strokeLastX = null; strokeLastY = null; strokeDist = 0; return;
    }
    const nx = facingLeft ? 1 - cx / W : cx / W;
    const ny = cy / H;
    if (!(ny >= 0.19 && ny <= 0.48 && nx >= 0.34 && nx <= 0.66)) {
      strokeLastX = null; strokeLastY = null; strokeDist = 0; return;
    }
    if (strokeLastX === null || nowPerf - strokeLastMoveAt > 1200) {
      strokeLastX = cx; strokeLastY = cy; strokeLastMoveAt = nowPerf; strokeDist = 0; return;
    }
    const dx = cx - strokeLastX, dy = cy - strokeLastY;
    const step = Math.hypot(dx, dy);
    if (step < 2.2 || step > 64) return;
    strokeLastX = cx; strokeLastY = cy; strokeLastMoveAt = nowPerf;
    strokeDist += step * (dy > 0.5 ? 1.25 : 1.0);
    if (strokeDist >= 18) {
      strokeBlissUntil = nowPerf + 560;
      if (nowPerf - strokeSoundAt >= 165) {
        strokeSoundAt = nowPerf;
        strokeNoteIdx += 1;
        impulseJelly(0.055, -0.048, 0.48, -0.48);
        particles.push({ x: cx, y: cy, vx: dx * 0.08, vy: -0.5, r: 4.2, alpha: 0.95, decay: 0.017, color: '#f9a8d4', shape: strokeNoteIdx >= 8 ? 'note' : 'heart', rot: 0, vrot: 0.04, glyph: '♪' });
        if (strokeNoteIdx % 2 === 1) synthPlay('purrNote', Math.floor(strokeNoteIdx / 2));
      }
      if (strokeNoteIdx >= 14) {
        strokeNoteIdx = 0;
        bridge?.dispatchAction('egg', 'musicbox');
      }
    }
  }

  function rectContains(r, x, y, pad = 3) {
    return Boolean(r && r.width > 0 && r.height > 0 && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad);
  }

  function setCatHover(on) {
    const next = Boolean(on);
    if (next === catHovered) return;
    catHovered = next;
    stageEl.classList.toggle('cat-hovered', catHovered);
    bridge?.setIgnoreMouseEvents(!catHovered && !wandMode && !dragging);
  }

  stageEl.addEventListener('mousemove', (e) => {
    if (dragging) return;
    const boxRect = canvasBox.getBoundingClientRect();
    const W = viewW || Math.round(prefs.sizePx * 1.5);
    const H = viewH || prefs.sizePx;
    const cx = e.clientX - boxRect.left;
    const cy = e.clientY - boxRect.top;
    if (wandMode) {
      wandPos.x = cx; wandPos.y = cy; wandPos.inside = cx >= 0 && cx <= W && cy >= 0 && cy <= H; wandPos.near = true;
      bridge?.setIgnoreMouseEvents(false);
      return;
    }
    const onCat = isPointOnCat(cx, cy);
    const onUi = rectContains(controlsEl?.getBoundingClientRect(), e.clientX, e.clientY)
      || (pomoPill?.classList.contains('show') && rectContains(pomoPill.getBoundingClientRect(), e.clientX, e.clientY))
      || (quotaPill?.classList.contains('show') && rectContains(quotaPill.getBoundingClientRect(), e.clientX, e.clientY));
    setCatHover(onCat || onUi);
    if (onCat) {
      targetTilt = Math.max(-3.6, Math.min(3.6, ((cx / W) - 0.5) * 18));
      processHairStroke(cx, cy, W, H, true, performance.now());
    }
  });

  stageEl.addEventListener('mouseleave', () => {
    if (!dragging && !wandMode) setCatHover(false);
  });

  stageEl.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('#pet-controls') || e.target.closest('#pomo-pill') || e.target.closest('#quota-pill')) return;
    const rect = canvasBox.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const W = viewW || Math.round(prefs.sizePx * 1.5);
    const H = viewH || prefs.sizePx;

    if (wandMode) {
      e.preventDefault();
      const dist = Math.hypot(cx - W * 0.5, cy - H * 0.52);
      if (dist < Math.max(88, H * 0.40) && performance.now() - wandLastCatchAt > 900) {
        triggerWandCatch(cx, cy, performance.now());
      } else {
        synthPlay('starChime');
        spawnBurst(cx, cy, 10, ['#fde68a', '#f9a8d4', '#93c5fd'], 'star4');
        playClipOnce('move_step', { bubble: DB ? DB.pickAction('wandMiss') : '', durationMs: 2000, silentSound: true });
      }
      return;
    }

    if (!isPointOnCat(cx, cy)) return;
    e.preventDefault();
    dragging = true;
    moved = false;
    downSX = e.screenX;
    downSY = e.screenY;
    downCX = cx;
    downCY = cy;
    impulseJelly(0.08, -0.075, 0.75, -0.75);
  });

  global.addEventListener('mousemove', (e) => {
    if (!dragging || moved) return;
    if (Math.hypot(e.screenX - downSX, e.screenY - downSY) >= 5) {
      moved = true;
      stopStroll(true);
      if (Date.now() < napUntil) napUntil = 0;
      stageEl.classList.add('cat-dragging');
      impulseJelly(-0.10, 0.13, -1.25, 1.65);
      transitionToClip('drag', 'drag', { xfadeMs: 95, facingLeft: false });
      showBubble(DB ? DB.pickAction('drag') : '', '', 2200);
      bridge?.dragStart({ grabX: downCX, grabY: downCY });
    }
  });

  function finishPointerInteraction() {
    if (!dragging) return;
    const wasMoved = moved;
    dragging = false;
    moved = false;
    stageEl.classList.remove('cat-dragging');
    if (wasMoved) {
      bridge?.dragEnd();
      transitionToRest(140);
      impulseJelly(-0.05, 0.06, -0.45, 0.55);
      showBubble(DB ? DB.pickAction('land') : tt('toast.safeLand'), '', 2000);
      return;
    }
    const nowTap = Date.now();
    tapStreak = nowTap - lastTapAt <= 260 ? tapStreak + 1 : 1;
    lastTapAt = nowTap;
    if (tapStreak === 2) {
      bridge?.openQuickPanel('care');
    } else {
      handleZonePoke(detectHitZone(downCX, downCY), downCX, downCY);
    }
  }

  global.addEventListener('mouseup', finishPointerInteraction);
  global.addEventListener('blur', finishPointerInteraction);

  stageEl.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (wandMode) { toggleWandMode(false); return; }
    bridge?.openContextMenu();
  });

  // Keyboard Secret Spells & Konami Code (with e.isComposing guard!)
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let konamiIdx = 0;
  let konamiAt = 0;
  let typedBuf = '';
  let lastGAt = 0;

  document.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'Escape') {
      if (wandMode) toggleWandMode(false);
      return;
    }
    const now = Date.now();
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'g') {
      if (now - lastGAt < 600) { lastGAt = 0; bridge?.dispatchAction('egg', 'zerog'); }
      else lastGAt = now;
    }
    if (k.length === 1 && /[a-z0-9]/.test(k)) {
      typedBuf = (typedBuf + k).slice(-28);
      for (const sp of constants.SPELL_ALIASES || []) {
        if (/^[a-z0-9]+$/.test(sp.kw) && typedBuf.endsWith(sp.kw)) {
          typedBuf = '';
          bridge?.dispatchAction('egg', { eggId: sp.eggId, kwHint: sp.kw });
          break;
        }
      }
    }
    if (now - konamiAt > 2500) konamiIdx = 0;
    if (k === KONAMI[konamiIdx]) {
      konamiIdx += 1; konamiAt = now;
      if (konamiIdx === KONAMI.length) { konamiIdx = 0; bridge?.dispatchAction('egg', 'konami'); }
    } else if (k === KONAMI[0]) { konamiIdx = 1; konamiAt = now; }
    else konamiIdx = 0;
  });

  // Control Dock Buttons
  const QUICK_SNACKS = ['token', 'matcha', 'marshmallow', 'espresso'];
  let snackCycle = 0;
  document.getElementById('btn-menu')?.addEventListener('click', (e) => { e.stopPropagation(); bridge?.openQuickPanel('care'); });
  document.getElementById('btn-quota')?.addEventListener('click', (e) => {
    e.stopPropagation();
    synthPlay('starChime');
    if (quotaInfo) renderQuotaPill(quotaInfo, 5000);
    else showBubble(tt('set.pendingSync'), '', 2400);
  });
  quotaPill?.addEventListener('click', (e) => {
    e.stopPropagation();
    bridge?.runHostShortcut('refresh_quota');
  });
  document.getElementById('btn-feed')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const flavor = QUICK_SNACKS[snackCycle++ % QUICK_SNACKS.length];
    bridge?.dispatchAction('feed', flavor);
  });
  btnWand?.addEventListener('click', (e) => { e.stopPropagation(); toggleWandMode(); });
  document.getElementById('btn-dock')?.addEventListener('click', (e) => { e.stopPropagation(); stopStroll(true); bridge?.dockToCorner(); });
  document.getElementById('btn-close')?.addEventListener('click', (e) => { e.stopPropagation(); bridge?.dispatchAction('hide'); });
  pomoPill?.addEventListener('click', (e) => { e.stopPropagation(); pomoEndAt = 0; pomoTotalMs = 0; pomoPill.classList.remove('show'); showBubble(tt('toast.pomoStop'), '', 2000); });

  function handleCommand({ cmd, arg }) {
    if (!cmd) return;
    if (cmd === 'pat') impulseJelly(0.14, -0.13, 1.15, -1.15);
    else if (cmd === 'feed') performFeedVisuals(arg || 'token');
    else if (cmd === 'wand') toggleWandMode(typeof arg === 'boolean' ? arg : null);
    else if (cmd === 'stroll') { if (strollActive) stopStroll(); else startStroll(18000, true); }
    else if (cmd === 'fortune') {
      const f = DB ? DB.pickFortune() : { tag: '大吉', text: 'Bug 全消！' };
      synthPlay('fortuneChime');
      const W = viewW || 360, H = viewH || 240;
      spawnBurst(W / 2, H * 0.42, 16, ['#fde68a', '#93c5fd', '#f5a6d8'], 'star4');
      playClipOnce('click_wave', { bubble: `【${f.tag}】${f.text}`, tone: 'egg', durationMs: 6000, silentSound: true });
    } else if (cmd === 'pomo') {
      const mins = Number(arg) || 0;
      if (mins <= 0) { pomoEndAt = 0; pomoTotalMs = 0; pomoPill.classList.remove('show'); showBubble(tt('toast.pomoStop'), '', 2000); }
      else {
        pomoTotalMs = mins * 60 * 1000;
        pomoEndAt = Date.now() + pomoTotalMs;
        synthPlay('zenBowl');
        playClipOnce('work_think', { bubble: tt('toast.pomoStart', { n: mins }), tone: 'work', durationMs: 3600, silentSound: true });
      }
    } else if (cmd === 'hint') {
      const unlocked = new Set(prefs.unlockedEggs || []);
      const locked = (constants.EASTER_EGGS || []).filter((e) => !unlocked.has(e.id));
      if (!locked.length) showBubble('👑 59/59 Full Codex!', 'egg', 4800);
      else showBubble(`🔮 ${localizeEggItem(locked[Math.floor(Math.random() * locked.length)]).hint}`, 'egg', 5800);
    } else if (cmd === 'nap') {
      if (Date.now() < napUntil) { napUntil = 0; showBubble(tt('toast.wakeUpBubble'), '', 3200); }
      else {
        napStartAt = Date.now();
        napUntil = napStartAt + 32000;
        napWasActive = true;
        synthPlay('zenBowl');
        transitionToRest(160);
        showBubble(DB ? DB.pickAction('nap') : tt('toast.napFallback'), '', 4200);
      }
    } else if (cmd === 'groom') {
      synthPlay('prismHarp');
      const W = viewW || 360, H = viewH || 240;
      spawnBurst(W / 2, H * 0.38, 14, ['#f9a8d4', '#fde68a'], 'heart');
      playClipOnce('click_happy', { bubble: DB ? DB.pickAction('groom') : tt('toast.groomFallback'), durationMs: 3600, silentSound: true });
    } else if (cmd === 'randomAi') {
      const id = DB && typeof DB.pickRandomAiCameoId === 'function' ? DB.pickRandomAiCameoId() : 'deepseek_fish';
      bridge?.dispatchAction('egg', id);
    } else if (cmd === 'modelCameo') {
      synthPlay('twinStarChord');
      playClipOnce('click_happy', { bubble: DB?.pickModelSwitch?.(arg) || '', tone: 'egg', durationMs: 4800, silentSound: true });
    } else if (cmd === 'effortCameo') {
      synthPlay('overclockSynth');
      playClipOnce('work_think', { bubble: DB?.pickEffortSwitch?.(arg) || '', tone: 'egg', durationMs: 4800, silentSound: true });
    } else if (cmd === 'play' && typeof arg === 'string') {
      playClipOnce(arg);
    } else if (cmd === 'entrance') {
      entranceAnim = { active: true, start: performance.now(), duration: 680 };
      playClipOnce('click_wave', { bubble: DB ? DB.pickTimeGreeting() : '', durationMs: 3600 });
    } else if (cmd === 'quota' && quotaInfo) {
      renderQuotaPill(quotaInfo, 5000);
    }
  }

  async function boot() {
    if (!bridge) {
      ensureRafRunning();
      return;
    }
    const data = await bridge.getBootstrap();
    if (data) {
      if (data.state) prefs = { ...prefs, ...data.state };
      if (data.constants) constants = { ...constants, ...data.constants };
      manifest = data.manifest || null;
      quotaInfo = data.quota || null;
      lowGpuIdle = Boolean(data.lowGpuIdle);
      applyMaterialAttrs(prefs);
      applyPetSizeCss(prefs.sizePx);
      updateStaticChromeLang();
    }

    bridge.onState((nextState) => {
      if (!nextState) return;
      prefs = { ...prefs, ...nextState };
      applyMaterialAttrs(prefs);
      applyPetSizeCss(prefs.sizePx);
      updateStaticChromeLang();
    });
    bridge.onCommand(handleCommand);
    bridge.onWorkState(applyWorkState);
    bridge.onDragTilt(({ vx, vy }) => {
      dragFeedVx = dragFeedVx * 0.38 + Math.max(-24, Math.min(24, Number(vx) || 0)) * 0.62;
      dragFeedVy = dragFeedVy * 0.38 + Math.max(-24, Math.min(24, Number(vy) || 0)) * 0.62;
      dragFeedAt = performance.now();
    });
    bridge.onDragEnd(() => finishPointerInteraction());
    bridge.onWallBounce(({ bounceX, bounceY }) => {
      if (bounceX) { strollDirX = -strollDirX; facingLeft = strollDirX < 0; }
      if (bounceY) strollDirY = -strollDirY;
    });
    bridge.onEasterEgg(({ eggId, kwHint, isNew }) => performEasterEggVisuals(eggId, kwHint, isNew));
    bridge.onWindowPaused((paused) => {
      windowPaused = Boolean(paused);
      if (windowPaused && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!windowPaused) {
        ensureRafRunning();
      }
    });
    bridge.onLowGpuIdle((on) => { lowGpuIdle = Boolean(on); });
    bridge.onQuota((q) => { quotaInfo = q; });

    // Load single deduplicated static poses via IPC -> Web Worker ImageBitmap
    for (const [fn, assign] of [
      ['rest.png', (b) => { restBitmap = b; }],
      ['drowsy.png', (b) => { drowsyBitmap = b; }],
      ['sleep.png', (b) => { sleepBitmap = b; }],
    ]) {
      bridge.readSheetBytes(fn).then((u8) => decodeBytesOffThread(u8, 'image/png')).then((bmp) => {
        if (bmp) assign(bmp);
      }).catch(() => {});
    }

    if (manifest?.clips?.drag) requestSheetBitmap('drag', 0);
    if (manifest?.clips?.click_wave) {
      setTimeout(() => {
        requestSheetBitmap('click_wave', 0);
        entranceAnim = { active: true, start: performance.now(), duration: 680 };
      }, 150);
    }

    ensureRafRunning();
  }

  void boot();
})(window);
