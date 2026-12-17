'use strict';

/**
 * @file Zero-innerHTML sandboxed pet renderer for Antigravity-MischiefCat-Pet.
 * Handles sprite frame caching, throttled hit-through toggling (25Hz),
 * WebAudio synthesized cat SFX, hats, nametag, pawprints, toys, confetti,
 * phantom cursor overlay, and focus-scoped 2s ESC hold banish ring.
 */

(function initMischiefCatRenderer(global) {
  const bridge = global.mischiefCatBridge;
  if (!bridge) return;

  const SPRITE_FILES = {
    idle_sit: 'idle_sit.png',
    walk_1: 'walk_1.png',
    walk_2: 'walk_2.png',
    run_pounce: 'run_pounce.png',
    drag_carry: 'drag_carry.png',
    nap_sleep: 'nap_sleep.png',
    angry_puffed: 'angry_puffed.png',
    box_peek: 'box_peek.png',
  };

  const HAT_ICONS = {
    none: '',
    star_beret: '🎨',
    astro_helmet: '🫧',
    royal_crown: '👑',
    ribbon_bow: '🎀',
    santa_hat: '🎅',
  };

  const stage = document.getElementById('pet-stage');
  const canvas = document.getElementById('fx-canvas');
  const ctx = canvas.getContext('2d');
  const catAnchor = document.getElementById('cat-anchor');
  const catSprite = document.getElementById('cat-sprite');
  const catFallback = document.getElementById('cat-fallback');
  const hatOverlay = document.getElementById('hat-overlay');
  const nameTag = document.getElementById('name-tag');
  const bubbleWrap = document.getElementById('bubble-wrap');
  const bubbleText = document.getElementById('bubble-text');
  const phantomCursor = document.getElementById('phantom-cursor');
  const escRingWrap = document.getElementById('esc-ring-wrap');
  const escRingFg = document.getElementById('esc-ring-fg');

  const spriteUrlCache = new Map();
  let currentPose = '';
  let state = null;
  let dragging = false;
  let dragStartPos = null;
  let movedSinceDown = false;
  let lastIgnore = null;
  let lastHitCheckAt = 0;
  let bubbleTimer = null;

  // Lightweight local particle effects rendered on 320x320 canvas
  const particles = [];
  let rafId = 0;
  let audioCtx = null;

  function playProceduralSfx(kind) {
    if (state && state.soundEnabled === false) return;
    const AudioCtor = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtor) return;
    try {
      if (!audioCtx) audioCtx = new AudioCtor();
      if (audioCtx.state === 'suspended') void audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (kind === 'purr') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.linearRampToValueAtTime(168, now + 0.14);
        osc.frequency.linearRampToValueAtTime(132, now + 0.28);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.31);
      } else if (kind === 'nom') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.08);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (kind === 'angry') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.18);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.21);
      } else if (kind === 'confetti') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.07);
        osc.frequency.setValueAtTime(784, now + 0.14);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.36);
      } else if (kind === 'pat') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(510, now + 0.07);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.1);
      } else if (kind === 'mischief') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(480, now);
        osc.frequency.exponentialRampToValueAtTime(720, now + 0.1);
        osc.frequency.exponentialRampToValueAtTime(590, now + 0.22);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
      } else {
        // Soft meow
        osc.type = 'sine';
        osc.frequency.setValueAtTime(560, now);
        osc.frequency.exponentialRampToValueAtTime(790, now + 0.09);
        osc.frequency.exponentialRampToValueAtTime(480, now + 0.24);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.start(now);
        osc.stop(now + 0.27);
      }
    } catch {}
  }

  async function ensureSpriteUrl(pose) {
    const fileName = SPRITE_FILES[pose] || SPRITE_FILES.idle_sit;
    if (spriteUrlCache.has(fileName)) return spriteUrlCache.get(fileName);
    const bytes = await bridge.spriteBytes(fileName);
    if (!bytes || !bytes.byteLength) return '';
    const blob = new Blob([bytes], { type: 'image/png' });
    const url = URL.createObjectURL(blob);
    spriteUrlCache.set(fileName, url);
    return url;
  }

  async function applyPoseSprite(pose) {
    if (pose === currentPose && catSprite.src) return;
    currentPose = pose;
    const url = await ensureSpriteUrl(pose);
    if (url) {
      catSprite.src = url;
      catSprite.hidden = false;
      catFallback.hidden = true;
    } else {
      catSprite.hidden = true;
      catFallback.hidden = false;
    }
  }

  function showBubble(text, durationMs = 3000) {
    const clean = String(text || '').trim();
    clearTimeout(bubbleTimer);
    if (!clean) {
      bubbleWrap.hidden = true;
      return;
    }
    bubbleText.textContent = clean;
    bubbleWrap.hidden = false;
    bubbleTimer = setTimeout(() => {
      bubbleWrap.hidden = true;
    }, Math.max(800, durationMs));
  }

  function spawnConfettiBurst() {
    const colors = ['#ffb347', '#60a5fa', '#f472b6', '#fde047', '#6ee7b7'];
    for (let i = 0; i < 36; i += 1) {
      const ang = (Math.PI * 2 * i) / 36 + Math.random() * 0.2;
      const spd = 80 + Math.random() * 140;
      particles.push({
        kind: 'confetti',
        x: 160,
        y: 190,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        color: colors[i % colors.length],
        size: 4 + Math.random() * 4,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.25,
      });
    }
    ensureFxLoop();
  }

  function spawnPawprint(facingRight) {
    particles.push({
      kind: 'paw',
      x: facingRight ? 132 : 188,
      y: 286 + (Math.random() - 0.5) * 8,
      life: 0,
      maxLife: 1.6,
    });
    ensureFxLoop();
  }

  function spawnZzzParticle() {
    particles.push({
      kind: 'zzz',
      x: 198 + (Math.random() - 0.5) * 14,
      y: 175,
      vx: 10,
      vy: -28,
      life: 0,
      maxLife: 1.4,
    });
    ensureFxLoop();
  }

  function ensureFxLoop() {
    if (rafId || document.hidden) return;
    let prev = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;
      ctx.clearRect(0, 0, 320, 320);

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        const alpha = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        if (p.kind === 'confetti') {
          p.vy += 260 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, p.size, p.size * 0.7);
        } else if (p.kind === 'paw') {
          ctx.fillStyle = 'rgba(255, 198, 125, 0.85)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
          ctx.arc(p.x - 5, p.y - 6, 2, 0, Math.PI * 2);
          ctx.arc(p.x, p.y - 7.5, 2, 0, Math.PI * 2);
          ctx.arc(p.x + 5, p.y - 6, 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'zzz') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          ctx.fillStyle = '#bae6fd';
          ctx.font = 'bold 14px sans-serif';
          ctx.fillText('Z', p.x, p.y);
        } else if (p.kind === 'toy') {
          ctx.font = '20px sans-serif';
          ctx.fillText(p.glyph, p.x, p.y);
        }
        ctx.restore();
      }

      // Draw local active toy visual if ball/laser/stick near cat
      if (state?.activeToy === 'ball') {
        ctx.save();
        ctx.fillStyle = '#f472b6';
        ctx.strokeStyle = '#3b2417';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(250, 272, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (state?.activeToy === 'laser') {
        ctx.save();
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(258, 266, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (state?.activeToy === 'stick') {
        ctx.save();
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(234, 286);
        ctx.lineTo(276, 256);
        ctx.stroke();
        ctx.restore();
      }

      if (particles.length > 0 || ['ball', 'laser', 'stick'].includes(state?.activeToy)) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  function applyState(next) {
    if (!next) return;
    state = next;
    const sz = Number(next.sizePx) || 180;
    catAnchor.style.width = `${sz}px`;
    catAnchor.style.height = `${sz}px`;

    const pose = next.sim?.pose || (next.jailed ? 'box_peek' : 'idle_sit');
    void applyPoseSprite(pose);

    if (next.sim?.facingRight === false) {
      catSprite.classList.add('flip-left');
    } else {
      catSprite.classList.remove('flip-left');
    }

    const hatGlyph = HAT_ICONS[next.hatId] || '';
    hatOverlay.textContent = hatGlyph;
    hatOverlay.hidden = !hatGlyph || next.jailed;

    if (next.nameTag) {
      nameTag.textContent = next.nameTag;
      nameTag.style.background = next.nameTagColor || '#ff9e44';
      nameTag.hidden = false;
    } else {
      nameTag.hidden = true;
    }

    phantomCursor.hidden = !next.sim?.phantomCursorActive;
    phantomCursor.classList.toggle('facing-left', next.sim?.facingRight === false);
    if (next.sim?.phantomCursorActive && Math.random() < 0.35) {
      spawnPawprint(next.sim?.facingRight !== false);
    }

    if (next.sim?.pose === 'nap_sleep' && Math.random() < 0.28) {
      spawnZzzParticle();
    }
    if (['ball', 'laser', 'stick'].includes(next.activeToy)) {
      ensureFxLoop();
    }
  }

  // Throttled pixel hit-through toggle (~25Hz)
  function updateHitPass(clientX, clientY) {
    if (dragging) {
      if (lastIgnore !== false) {
        lastIgnore = false;
        bridge.setIgnoreMouse(false, true);
      }
      return;
    }
    const now = performance.now();
    if (now - lastHitCheckAt < 38) return;
    lastHitCheckAt = now;

    const r = catAnchor.getBoundingClientRect();
    const inCat = clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    let inBubble = false;
    if (!bubbleWrap.hidden) {
      const br = bubbleWrap.getBoundingClientRect();
      inBubble = clientX >= br.left && clientX <= br.right && clientY >= br.top && clientY <= br.bottom;
    }
    const ignore = !(inCat || inBubble);
    if (ignore !== lastIgnore) {
      lastIgnore = ignore;
      bridge.setIgnoreMouse(ignore, true);
    }
  }

  stage.addEventListener('mousemove', (e) => updateHitPass(e.clientX, e.clientY));
  stage.addEventListener('mouseleave', () => {
    if (!dragging && lastIgnore !== true) {
      lastIgnore = true;
      bridge.setIgnoreMouse(true, true);
    }
  });

  catAnchor.addEventListener('pointerdown', (e) => {
    if (e.button === 2) {
      bridge.openContextMenu();
      return;
    }
    if (e.button !== 0) return;
    dragging = true;
    movedSinceDown = false;
    dragStartPos = { x: e.screenX, y: e.screenY };
    catAnchor.classList.add('dragging');
    bridge.setIgnoreMouse(false, true);
    bridge.dragStart({ screenX: e.screenX, screenY: e.screenY });
    try { catAnchor.setPointerCapture(e.pointerId); } catch {}
  });

  catAnchor.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    if (dragStartPos && Math.hypot(e.screenX - dragStartPos.x, e.screenY - dragStartPos.y) > 6) {
      movedSinceDown = true;
    }
    bridge.dragMove({ screenX: e.screenX, screenY: e.screenY });
  });

  catAnchor.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    catAnchor.classList.remove('dragging');
    bridge.dragEnd();
    if (!movedSinceDown) {
      const rect = catAnchor.getBoundingClientRect();
      const area = e.clientY < rect.top + rect.height * 0.45 ? 'head' : 'body';
      bridge.notifyPetClick(area);
    }
  });

  catAnchor.addEventListener('pointercancel', () => {
    if (!dragging) return;
    dragging = false;
    catAnchor.classList.remove('dragging');
    bridge.dragEnd();
  });

  // 2-second ESC hold ring when pet window is focused
  let escTimer = null;
  let escRaf = 0;
  let escStart = 0;

  function cancelEscHold() {
    clearTimeout(escTimer);
    escTimer = null;
    cancelAnimationFrame(escRaf);
    escRaf = 0;
    escRingWrap.hidden = true;
    escRingFg.style.strokeDashoffset = '113.1';
  }

  function startEscHold() {
    if (escTimer) return;
    escStart = performance.now();
    escRingWrap.hidden = false;
    const step = () => {
      const p = Math.min(1, (performance.now() - escStart) / 2000);
      escRingFg.style.strokeDashoffset = String(113.1 * (1 - p));
      if (p < 1 && escTimer) escRaf = requestAnimationFrame(step);
    };
    escRaf = requestAnimationFrame(step);
    escTimer = setTimeout(() => {
      cancelEscHold();
      bridge.requestBanish('pet-esc');
    }, 2000);
  }

  global.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.repeat) startEscHold();
  });
  global.addEventListener('keyup', (e) => {
    if (e.key === 'Escape') cancelEscHold();
  });
  global.addEventListener('blur', cancelEscHold);

  bridge.onState(applyState);
  bridge.onCommand((msg) => {
    if (!msg) return;
    if (msg.cmd === 'bubble') showBubble(msg.text, msg.durationMs);
    else if (msg.cmd === 'sfx') playProceduralSfx(msg.kind);
    else if (msg.cmd === 'pawprint') spawnPawprint(msg.facingRight);
    else if (msg.cmd === 'confetti-banish') {
      spawnConfettiBurst();
      playProceduralSfx('confetti');
    } else if (msg.cmd === 'crumbs') {
      particles.push({
        kind: 'toy',
        glyph: '🐟',
        x: Math.max(30, Math.min(270, 160 + (Number(msg.targetDx) || 0))),
        y: Math.max(40, Math.min(280, 210 + (Number(msg.targetDy) || 0))),
        life: 0,
        maxLife: 1.5,
      });
      ensureFxLoop();
    }
  });

  global.addEventListener('beforeunload', () => {
    for (const url of spriteUrlCache.values()) {
      try { URL.revokeObjectURL(url); } catch {}
    }
    spriteUrlCache.clear();
  });

  void bridge.bootstrap().then((snap) => {
    if (snap) applyState(snap);
    bridge.setIgnoreMouse(true, true);
  });
})(window);
