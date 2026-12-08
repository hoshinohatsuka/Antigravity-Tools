/**
 * @file Hub preview atmosphere canvas particle controller, Horizon audio cue, and accent token themer (P5 modularization).
 * Loaded before renderer.cjs inside sandboxed Control Center window.
 */
(() => {
  function playHubHorizonFifthCue(kind) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const notes = kind === 'hangup'
        ? [[440, 293.66], [330, 220]]
        : [[330, 495], [440, 660]];
      notes.forEach(([startHz, endHz], idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t0 = ctx.currentTime + idx * 0.04;
        osc.frequency.setValueAtTime(startHz, t0);
        osc.frequency.exponentialRampToValueAtTime(endHz, t0 + 0.14);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.055, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.36);
      });
      setTimeout(() => { try { ctx.close(); } catch {} }, 650);
    } catch {}
  }

  function createHubAtmosphereController($) {
    let previewAtmoRaf = 0;
    let previewAtmoMode = 'off';
    let previewAtmoLastTs = 0;
    const previewAtmoParticles = [];

    function stopPreviewAtmo() {
      if (previewAtmoRaf) {
        cancelAnimationFrame(previewAtmoRaf);
        previewAtmoRaf = 0;
      }
      previewAtmoLastTs = 0;
    }

    function seedPreviewAtmo(mode) {
      previewAtmoParticles.length = 0;
      const n = mode === 'starlight' ? 24 : 20;
      for (let i = 0; i < n; i++) {
        previewAtmoParticles.push({
          x: Math.random(),
          y: Math.random(),
          r: 0.6 + Math.random() * 0.9,
          speed: 0.4 + Math.random() * 0.6,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          rotSpd: (Math.random() - 0.5) * 0.03,
        });
      }
    }

    function drawPreviewAtmoFrame(ts) {
      previewAtmoRaf = 0;
      const canvas = $('preview-atmosphere');
      if (!canvas || document.hidden || previewAtmoMode === 'off') return;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || canvas.clientWidth || 640));
      const h = Math.max(1, Math.round(rect.height || canvas.clientHeight || 480));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dt = previewAtmoLastTs ? Math.min(0.05, Math.max(0.008, (ts - previewAtmoLastTs) / 1000)) : 0.016;
      previewAtmoLastTs = ts;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < previewAtmoParticles.length; i++) {
        const p = previewAtmoParticles[i];
        if (previewAtmoMode === 'starlight') {
          p.y -= dt * 0.022 * p.speed;
          if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
          const tw = 0.25 + 0.72 * (0.5 + 0.5 * Math.sin(ts * 0.003 + p.phase));
          const px = p.x * w, py = p.y * h, rad = 2 + p.r * 2.2;
          ctx.save();
          ctx.globalAlpha = tw * 0.8;
          ctx.fillStyle = i % 3 === 0 ? '#fde68a' : i % 3 === 1 ? '#e9d5ff' : '#ffffff';
          ctx.beginPath();
          ctx.moveTo(px, py - rad * 1.6); ctx.lineTo(px + rad * 0.36, py - rad * 0.36);
          ctx.lineTo(px + rad * 1.6, py); ctx.lineTo(px + rad * 0.36, py + rad * 0.36);
          ctx.lineTo(px, py + rad * 1.6); ctx.lineTo(px - rad * 0.36, py + rad * 0.36);
          ctx.lineTo(px - rad * 1.6, py); ctx.lineTo(px - rad * 0.36, py - rad * 0.36);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (previewAtmoMode === 'sakura') {
          p.y += dt * 0.05 * p.speed;
          p.x += dt * 0.018 + Math.sin(ts * 0.0015 + p.phase) * dt * 0.016;
          p.rot += p.rotSpd;
          if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
          if (p.x > 1.05) p.x = -0.05;
          ctx.save();
          ctx.translate(p.x * w, p.y * h);
          ctx.rotate(p.rot);
          ctx.globalAlpha = 0.65;
          ctx.fillStyle = i % 2 === 0 ? '#fbcfe8' : '#f9a8d4';
          ctx.beginPath();
          ctx.ellipse(0, 0, 4 + p.r * 3, 2.4 + p.r * 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (previewAtmoMode === 'snow') {
          p.y += dt * 0.055 * p.speed;
          p.x += Math.sin(ts * 0.0013 + p.phase) * dt * 0.015;
          if (p.y > 1.05) { p.y = -0.04; p.x = Math.random(); }
          ctx.save();
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, 1.8 + p.r * 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (previewAtmoMode === 'mint') {
          p.y -= dt * 0.025 * p.speed;
          if (p.y < -0.08) { p.y = 1.08; p.x = Math.random(); }
          ctx.save();
          ctx.globalAlpha = 0.18 + 0.14 * (0.5 + 0.5 * Math.sin(ts * 0.002 + p.phase));
          ctx.fillStyle = i % 2 === 0 ? '#98e6cc' : '#7dd3fc';
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, 6 + p.r * 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      if (!document.hidden && previewAtmoMode !== 'off') {
        previewAtmoRaf = requestAnimationFrame(drawPreviewAtmoFrame);
      }
    }

    function syncPreviewAtmo(mode) {
      const valid = ['starlight', 'sakura', 'snow', 'mint'].includes(mode) ? mode : 'off';
      const canvas = $('preview-atmosphere');
      if (valid === 'off' || !canvas) {
        previewAtmoMode = 'off';
        stopPreviewAtmo();
        if (canvas) {
          const ctx = canvas.getContext('2d');
          ctx?.clearRect(0, 0, canvas.width, canvas.height);
          canvas.hidden = true;
        }
        return;
      }
      canvas.hidden = false;
      if (previewAtmoMode !== valid || !previewAtmoParticles.length) {
        previewAtmoMode = valid;
        seedPreviewAtmo(valid);
      }
      if (!previewAtmoRaf && !document.hidden) {
        previewAtmoRaf = requestAnimationFrame(drawPreviewAtmoFrame);
      }
    }

    return { stopPreviewAtmo, syncPreviewAtmo };
  }

  function parseHexRgb(hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return null;
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  }
  function rgbToHex(r, g, b) {
    const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + c(r) + c(g) + c(b);
  }
  function mixRgb(rgb, targetRgb, t) {
    return [
      rgb[0] + (targetRgb[0] - rgb[0]) * t,
      rgb[1] + (targetRgb[1] - rgb[1]) * t,
      rgb[2] + (targetRgb[2] - rgb[2]) * t,
    ];
  }
  function computeHubAccentTokens(rawHex, isLight) {
    const rgb = parseHexRgb(rawHex) || (isLight ? [99, 102, 241] : [167, 139, 250]);
    const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
    if (isLight) {
      const strongRgb = lum > 0.56 ? mixRgb(rgb, [32, 26, 62], Math.min(0.62, (lum - 0.42) * 1.15)) : rgb;
      const accentRgb = lum > 0.64 ? mixRgb(rgb, [32, 26, 62], 0.44) : rgb;
      return {
        accent: rgbToHex(...accentRgb),
        strong: rgbToHex(...strongRgb),
        soft: `rgba(${Math.round(strongRgb[0])},${Math.round(strongRgb[1])},${Math.round(strongRgb[2])},0.15)`,
        border: `rgba(${Math.round(strongRgb[0])},${Math.round(strongRgb[1])},${Math.round(strongRgb[2])},0.42)`,
      };
    }
    const accentRgb = lum < 0.36 ? mixRgb(rgb, [235, 226, 255], 0.45) : rgb;
    const strongRgb = lum > 0.65 ? mixRgb(rgb, [46, 28, 92], (lum - 0.5) * 0.95) : (lum < 0.25 ? mixRgb(rgb, [139, 92, 246], 0.55) : rgb);
    return {
      accent: rgbToHex(...accentRgb),
      strong: rgbToHex(...strongRgb),
      soft: `rgba(${Math.round(accentRgb[0])},${Math.round(accentRgb[1])},${Math.round(accentRgb[2])},0.22)`,
      border: `rgba(${Math.round(accentRgb[0])},${Math.round(accentRgb[1])},${Math.round(accentRgb[2])},0.45)`,
    };
  }

  function applyHubThemeAndAccent(data, $) {
    const hub = data?.hub || {};
    const profileMode = hub.hubProfileMode === 'pro' ? 'pro' : 'dream';
    document.body.dataset.hubMode = profileMode;
    if ($('hub-mode-pro-btn')) $('hub-mode-pro-btn').setAttribute('aria-pressed', String(profileMode === 'pro'));
    if ($('hub-mode-dream-btn')) $('hub-mode-dream-btn').setAttribute('aria-pressed', String(profileMode === 'dream'));

    const themeMode = hub.hubTheme === 'light' ? 'light' : 'dark';
    const isLight = themeMode === 'light';
    document.documentElement.dataset.hubTheme = themeMode;
    document.querySelectorAll('[data-hub-theme-btn]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.hubThemeBtn === themeMode));
    });
    const rail = document.querySelector('.rail');
    const compact = Boolean(hub.navCompact);
    if (rail) rail.classList.toggle('nav-compact', compact);
    const compactBtn = $('nav-compact-toggle');
    if (compactBtn) {
      compactBtn.setAttribute('aria-pressed', String(compact));
      compactBtn.textContent = compact ? '全部' : '精简';
    }
    const s = data?.skin?.settings || {};
    const activeWp = String(s.activeWorkspacePreset || hub.activeWorkspacePreset || '');
    const presetAccentMap = {
      'claude-code-desktop': '#2563eb',
    };
    const pal = s.uiColorCustomEnabled
      ? (isLight ? s.uiPalettes?.light : s.uiPalettes?.dark)
      : data?.skin?.presets?.[s.uiPreset]?.[isLight ? 'light' : 'dark'] || data?.skin?.presets?.['dream-violet']?.[isLight ? 'light' : 'dark'];
    const baseHex = presetAccentMap[activeWp] || pal?.accentColor || data?.skin?.presets?.[s.uiPreset]?.swatch || '#a78bfa';
    const tok = computeHubAccentTokens(baseHex, isLight);
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--accent', tok.accent);
    rootStyle.setProperty('--accent-strong', tok.strong);
    rootStyle.setProperty('--accent-soft', tok.soft);
    rootStyle.setProperty('--accent-border', tok.border);
  }

  const exported = {
    playHubHorizonFifthCue,
    createHubAtmosphereController,
    parseHexRgb,
    rgbToHex,
    mixRgb,
    computeHubAccentTokens,
    applyHubThemeAndAccent,
  };

  if (typeof window !== 'undefined') window.AgyHubAtmoTheme = exported;
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
})();
