(async () => {
  const api = window.toolsApi;
  const $ = (id) => document.getElementById(id);

  let state = null;
  let editColorMode = 'dark';
  let previewTheme = 'dark';
  let previewView = 'welcome';
  let toastTimer = null;
  let saveDebounce = null;
  let dragging = null;
  let lastFontFaceSig = '';
  let activeTab = 'wallpaper';
  let editingPromptId = null;
  let fusionSelectedIds = [];
  let lastPresetsSig = '';
  let lastFontsSig = '';
  let lastWallpapersSig = '';
  let lastCssThemesSig = '';
  let lastWidgetsSig = '';
  let lastPromptsSig = '';
  let lastRpgSig = '';
  let lastRtsSig = '';
  let lastSelectedRtsDistrict = '';
  let rpgFilterMode = 'all';
  let rollingGacha = false;
  let perfAsarBoxesInitialized = false;
  let lastHiveProgressSig = '';
  let lastSchedTasksSig = '';
  let lastForkTreeSig = '';
  let lastCheckpointsSig = '';
  let lastWorkspacePresetsSig = '';
  let selectedTriviewRole = 'neon';
  let previewAtmoRaf = 0;
  let previewAtmoMode = 'off';
  let previewAtmoLastTs = 0;
  const previewAtmoParticles = [];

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

  function applyHubThemeAndAccent(data) {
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

  function openComposerConflictModal({ prompt, title, existingPreview, existingLength, onAppend, onReplace }) {
    const modal = $('composer-conflict-modal');
    if (!modal) return;
    if ($('conflict-title')) {
      $('conflict-title').textContent = `⚠ 检测到输入框内已有内容（${existingLength || (existingPreview || '').length} 字）· ${title || '提示词填入确认'}`;
    }
    if ($('conflict-existing-preview')) {
      $('conflict-existing-preview').textContent = existingPreview || '（输入框非空）';
    }
    const cancelBtn = $('conflict-cancel');
    const copyBtn = $('conflict-copy');
    const appendBtn = $('conflict-append');
    const replaceBtn = $('conflict-replace');
    if (cancelBtn) cancelBtn.onclick = () => { modal.hidden = true; };
    if (copyBtn) {
      copyBtn.onclick = async () => {
        modal.hidden = true;
        await api.copyText(prompt);
        toast('已将指令复制到剪贴板，未改动原输入框');
      };
    }
    if (appendBtn) {
      appendBtn.onclick = async () => {
        modal.hidden = true;
        if (typeof onAppend === 'function') await onAppend();
      };
    }
    if (replaceBtn) {
      replaceBtn.onclick = async () => {
        modal.hidden = true;
        if (typeof onReplace === 'function') await onReplace();
      };
    }
    modal.hidden = false;
  }

  function formatDurationShort(ms) {
    const sec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    if (sec < 60) return `${sec}秒`;
    if (sec < 3600) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${m}分${s}秒`;
    }
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return m > 0 ? `${h}小时${m}分` : `${h}小时`;
  }

  function toast(msg) {
    const el = $('saved-toast');
    if (!el) return;
    el.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.textContent = ''; }, 2400);
  }

  function hexToRgba(hex, alphaPct) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return hex;
    const raw = Number(alphaPct ?? 100);
    if (Number.isFinite(raw) && raw <= 0) return 'transparent';
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const a = Math.max(0, Math.min(1, raw / 100));
    return `rgba(${r},${g},${b},${a.toFixed(2)})`;
  }

  function formatK(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
    if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return String(Math.round(n));
  }

  function formatReset(resetAt) {
    if (typeof resetAt !== 'number' || !Number.isFinite(resetAt) || resetAt <= 0) return '';
    const diff = resetAt - Date.now();
    if (diff <= 0) return '即将重置';
    if (diff < 60000) return '<1分钟后重置';
    const mins = Math.floor(diff / 60000);
    if (mins >= 1440) {
      const d = Math.floor(mins / 1440);
      const h = Math.floor((mins % 1440) / 60);
      return h > 0 ? `${d}天${h}小时后重置` : `${d}天后重置`;
    }
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m > 0 ? `${h}小时${m}分后重置` : `${h}小时后重置`;
    }
    return `${mins}分钟后重置`;
  }

  function setTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    });
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.hidden = p.dataset.panel !== tab;
    });
  }

  function renderPresets(skin) {
    const grid = $('preset-grid');
    if (!grid || !skin.presets) return;
    const sig = JSON.stringify({ active: skin.settings.uiPreset, keys: Object.keys(skin.presets) });
    if (sig === lastPresetsSig) return;
    lastPresetsSig = sig;
    grid.innerHTML = '';
    for (const [id, preset] of Object.entries(skin.presets)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn' + (skin.settings.uiPreset === id ? ' active' : '');
      const hex = (preset.swatch || preset.dark.accentColor || '#b99bea').toUpperCase();
      const sw = document.createElement('span');
      sw.className = 'preset-swatch';
      sw.style.background = hex;
      const textWrap = document.createElement('span');
      textWrap.className = 'preset-text';
      const lbl = document.createElement('span');
      lbl.className = 'preset-label';
      lbl.textContent = preset.label;
      const sub = document.createElement('span');
      sub.className = 'preset-sub';
      sub.textContent = preset.subtitle || hex;
      textWrap.append(lbl, sub);
      const hexEl = document.createElement('span');
      hexEl.className = 'preset-hex';
      hexEl.textContent = hex;
      btn.append(sw, textWrap, hexEl);
      btn.onclick = async () => {
        const next = await api.saveSkin({
          enabled: true,
          uiColorCustomEnabled: true,
          uiPreset: id,
          uiPalettes: { dark: { ...preset.dark }, light: { ...preset.light } },
        });
        applyState(next);
        toast('已应用主题色：' + preset.label);
      };
      grid.append(btn);
    }
  }

  function ensureHubFontFaces(skin) {
    const styleEl = $('hub-font-faces');
    if (!styleEl || !skin) return;
    const items = [];
    for (const preset of skin.fontPresets || []) {
      if (preset.faceFamily && preset.previewUrl) {
        items.push([preset.faceFamily, preset.previewUrl]);
      }
    }
    if (skin.activeFont?.fontFaceFamily && skin.activeFont?.previewUrl) {
      if (!items.some(([fam]) => fam === skin.activeFont.fontFaceFamily)) {
        items.push([skin.activeFont.fontFaceFamily, skin.activeFont.previewUrl]);
      }
    }
    const sig = JSON.stringify(items);
    if (sig === lastFontFaceSig) return;
    lastFontFaceSig = sig;
    styleEl.textContent = items
      .map(([fam, url]) => `@font-face { font-family: ${JSON.stringify(fam)}; src: url(${JSON.stringify(url)}); font-display: swap; }`)
      .join('\n');
  }

  function renderFontGrid(skin) {
    const grid = $('font-grid');
    if (!grid || !skin.fontPresets) return;
    const activeId = skin.settings.fontPreset || 'lxgw-neoxihei';
    const sig = JSON.stringify({ activeId, ids: skin.fontPresets.map((p) => p.id) });
    if (sig === lastFontsSig) return;
    lastFontsSig = sig;
    grid.innerHTML = '';
    for (const preset of skin.fontPresets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'font-btn' + (activeId === preset.id ? ' active' : '');
      btn.dataset.fontPreset = preset.id;

      const head = document.createElement('div');
      head.className = 'font-btn-head';
      const title = document.createElement('strong');
      title.textContent = preset.label;
      const badge = document.createElement('span');
      badge.className = 'badge' + (preset.bundledFile ? ' gif' : '');
      badge.textContent = preset.bundledFile ? '内置' : '系统';
      head.append(title, badge);

      const sample = document.createElement('div');
      sample.className = 'font-btn-sample';
      sample.style.fontFamily = preset.cssStack;
      sample.textContent = preset.sample || 'Antigravity 字体效果预览';

      btn.append(head, sample);
      btn.onclick = async () => {
        const next = await api.saveSkin({ fontEnabled: true, fontPreset: preset.id });
        applyState(next);
        toast('已切换字体：' + preset.label);
      };
      grid.append(btn);
    }
  }

  function renderWallpaperList(skin) {
    const list = $('wallpaper-list');
    if (!list) return;
    const activeId = skin.activeResolvedId || skin.settings.activeWallpaper || 'builtin';
    const sig = JSON.stringify({ activeId, items: (skin.wallpapers || []).map((w) => [w.id, w.exists, w.mediaType, w.label]) });
    if (sig === lastWallpapersSig) return;
    lastWallpapersSig = sig;
    list.innerHTML = '';
    for (const item of skin.wallpapers || []) {
      const row = document.createElement('div');
      row.className = 'media-item' + (item.id === activeId ? ' active' : '');
      row.setAttribute('role', 'listitem');

      const left = document.createElement('div');
      left.className = 'media-item-left';
      const badge = document.createElement('span');
      badge.className = 'badge' + (!item.exists ? ' miss' : item.mediaType === 'video' ? ' vid' : item.isAnimated ? ' gif' : '');
      badge.textContent = !item.exists ? '失联' : item.mediaType === 'video' ? 'VID' : item.isAnimated ? 'GIF' : 'IMG';
      const name = document.createElement('span');
      name.className = 'media-name';
      name.textContent = item.label;
      name.title = item.path || item.label;
      left.append(badge, name);
      left.onclick = async () => {
        const next = await api.saveSkin({ activeWallpaper: item.id });
        applyState(next);
      };

      row.append(left);
      if (!item.builtin) {
        const del = document.createElement('button');
        del.className = 'btn-sm';
        del.textContent = '移除';
        del.onclick = async (ev) => {
          ev.stopPropagation();
          const next = await api.removeWallpaper(item.id);
          applyState(next);
          toast('已移除');
        };
        row.append(del);
      }
      list.append(row);
    }
  }

  function renderCssThemes(skin) {
    const list = $('css-theme-list');
    if (!list) return;
    const activeSet = new Set(skin.settings.activeCssThemes || []);
    const items = Array.isArray(skin.cssThemes) ? skin.cssThemes : [];
    const sig = JSON.stringify({ active: [...activeSet], items: items.map((t) => [t.id, t.valid, t.name, t.version, t.error]) });
    if (sig === lastCssThemesSig) return;
    lastCssThemesSig = sig;
    list.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = '暂无可用 .css 主题，点击上方按钮导入。';
      list.append(empty);
      return;
    }
    for (const theme of items) {
      const row = document.createElement('div');
      row.className = 'theme-row' + (activeSet.has(theme.id) ? ' active' : '');
      row.setAttribute('role', 'listitem');
      row.dataset.themeId = theme.id;

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = activeSet.has(theme.id);
      cb.disabled = !theme.valid;
      cb.onchange = async (ev) => {
        const next = await api.toggleCssTheme(theme.id, ev.target.checked);
        applyState(next);
        toast((ev.target.checked ? '已启用主题：' : '已停用主题：') + theme.name);
      };

      const main = document.createElement('div');
      main.className = 'theme-row-main';
      const titleRow = document.createElement('div');
      titleRow.className = 'theme-row-title';
      const nameEl = document.createElement('span');
      nameEl.textContent = theme.name;
      titleRow.append(nameEl);

      const badge = document.createElement('span');
      badge.className = 'badge' + (!theme.valid ? ' miss' : theme.builtin ? ' gif' : ' vid');
      badge.textContent = !theme.valid ? '异常' : theme.builtin ? '内置 MIT' : (theme.kind === 'folder' ? '文件夹' : '.CSS');
      titleRow.append(badge);

      if (theme.author || theme.version) {
        const metaTag = document.createElement('small');
        metaTag.style.color = 'var(--muted)';
        metaTag.style.fontWeight = '400';
        metaTag.textContent = [theme.author, theme.version ? `v${theme.version}` : ''].filter(Boolean).join(' · ');
        titleRow.append(metaTag);
      }

      const desc = document.createElement('div');
      desc.className = 'theme-row-desc';
      desc.textContent = theme.valid ? (theme.description || theme.path) : (theme.error || '解析失败');
      desc.title = desc.textContent;
      main.append(titleRow, desc);

      row.append(cb, main);
      if (!theme.builtin) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn-sm';
        del.textContent = '移除';
        del.onclick = async () => {
          const res = await api.removeCssTheme(theme.id);
          applyState(res);
          toast('已移除主题：' + theme.name);
        };
        row.append(del);
      }
      list.append(row);
    }
  }

  function renderWidgetSlots(skin) {
    const list = $('widget-slots-list');
    const summaryEl = $('widget-active-summary');
    const assetsBadge = $('hive-assets-badge');
    if (assetsBadge) {
      const hasAssets = Boolean(skin?.hiveAssetsAvailable);
      assetsBadge.className = 'badge ' + (hasAssets ? 'vid' : 'miss');
      assetsBadge.textContent = hasAssets ? 'CC BY-NC-SA 4.0 · 174 文件已隔离就绪' : '未加载（优雅降级运行）';
    }
    if (!list) return;
    const catalog = Array.isArray(skin?.widgetCatalog) ? skin.widgetCatalog : [];
    const registry = Array.isArray(skin?.widgetRegistry) ? skin.widgetRegistry : [];
    const slotsState = skin?.settings?.widgetSlots || {};
    const activeCount = catalog.filter((c) => slotsState[c.id] && slotsState[c.id] !== 'native').length;
    if (summaryEl) {
      summaryEl.className = 'badge' + (activeCount > 0 ? ' vid' : '');
      summaryEl.textContent = `已启用 ${activeCount} / ${catalog.length}`;
    }
    const sig = JSON.stringify({
      slotsState,
      catalogIds: catalog.map((c) => c.id),
      regIds: registry.map((p) => [p.id, p.slot, p.name, Boolean(p.builtin)]),
    });
    if (sig === lastWidgetsSig) return;
    lastWidgetsSig = sig;
    list.innerHTML = '';

    for (const slotMeta of catalog) {
      const activeId = slotsState[slotMeta.id] || 'native';
      const isCustomActive = Boolean(activeId && activeId !== 'native');
      const slotPacks = registry.filter((p) => p.slot === slotMeta.id);

      const row = document.createElement('div');
      row.className = 'widget-slot-row' + (isCustomActive ? ' active' : '');
      row.setAttribute('role', 'listitem');
      row.dataset.widgetSlot = slotMeta.id;

      const head = document.createElement('div');
      head.className = 'widget-slot-head';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = `${slotMeta.icon || '🧩'} ${slotMeta.label} (${slotMeta.id})`;
      const badge = document.createElement('span');
      badge.className = 'badge' + (isCustomActive ? ' gif' : '');
      badge.textContent = isCustomActive ? '已启用' : '原生';
      head.append(titleSpan, badge);

      const desc = document.createElement('p');
      desc.className = 'widget-slot-desc';
      desc.textContent = slotMeta.desc || '';

      const controls = document.createElement('div');
      controls.className = 'widget-slot-controls';

      const sel = document.createElement('select');
      sel.setAttribute('aria-label', slotMeta.label);
      const nativeOpt = document.createElement('option');
      nativeOpt.value = 'native';
      nativeOpt.textContent = '原生外观（未启用控件）';
      sel.append(nativeOpt);
      for (const pack of slotPacks) {
        const opt = document.createElement('option');
        opt.value = pack.id;
        opt.textContent = `${pack.name}${pack.builtin ? '' : ' [导入]'}`;
        sel.append(opt);
      }
      sel.value = slotPacks.some((p) => p.id === activeId) ? activeId : 'native';
      sel.onchange = async (ev) => {
        const nextPack = ev.target.value;
        const next = await api.setWidgetSlot(slotMeta.id, nextPack);
        if (next) applyState(next);
        toast(nextPack === 'native' ? `已将「${slotMeta.label}」退回原生` : `已为「${slotMeta.label}」切换控件`);
      };
      controls.append(sel);

      if (isCustomActive) {
        const exportBtn = document.createElement('button');
        exportBtn.type = 'button';
        exportBtn.className = 'btn-sm';
        exportBtn.textContent = '复制口令';
        exportBtn.onclick = async () => {
          const res = await api.exportWidgetCode(slotMeta.id);
          if (res?.ok && res.shareCode) {
            if ($('widget-share-input')) $('widget-share-input').value = res.shareCode;
            toast(`已复制「${slotMeta.label}」口令`);
          } else {
            toast(res?.error || '导出失败');
          }
        };
        controls.append(exportBtn);

        const activePackObj = slotPacks.find((p) => p.id === activeId);
        if (activePackObj && !activePackObj.builtin) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn-sm danger';
          delBtn.textContent = '卸载';
          delBtn.onclick = async () => {
            const next = await api.uninstallWidgetPack(activePackObj.id);
            if (next) applyState(next);
            toast('已卸载自定义控件包');
          };
          controls.append(delBtn);
        }
      }

      row.append(head, desc, controls);
      list.append(row);
    }
  }

  function renderFusionAltar(cards) {
    const items = Array.isArray(cards) ? cards : [];
    const validIds = new Set(items.map((c) => c.id));
    fusionSelectedIds = fusionSelectedIds.filter((id) => validIds.has(id)).slice(0, 3);
    const badge = $('fusion-rank-badge');
    const chips = $('fusion-slot-chips');
    const fuseBtn = $('fuse-insert-btn');
    const clearBtn = $('fuse-clear-btn');
    if (!chips || !badge || !fuseBtn) return;

    const n = fusionSelectedIds.length;
    badge.textContent = n === 3 ? 'SSR · 三位一体超必杀 (3/3)' : n === 2 ? 'SR · 双星聚变就绪 (2/3)' : `已选 ${n} / 3`;
    fuseBtn.disabled = n < 2;
    if (clearBtn) clearBtn.hidden = n === 0;

    chips.innerHTML = '';
    if (!n) {
      const hint = document.createElement('span');
      hint.className = 'hint';
      hint.style.margin = '0';
      hint.textContent = '在下方手牌点击「⚗️ +合体」装填 2~3 张法术牌，碰撞生成复合超必杀指令…';
      chips.append(hint);
      return;
    }
    for (const id of fusionSelectedIds) {
      const card = items.find((c) => c.id === id);
      if (!card) continue;
      const chip = document.createElement('span');
      chip.className = 'fusion-chip';
      const txt = document.createElement('span');
      txt.textContent = card.title;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.textContent = '×';
      rm.setAttribute('aria-label', '移除合体卡');
      rm.onclick = () => {
        fusionSelectedIds = fusionSelectedIds.filter((x) => x !== id);
        lastPromptsSig = '';
        if (state) renderPromptCards(state.prompts, state.rpg?.equippedDetails?.foil?.foilStyle);
      };
      chip.append(txt, rm);
      chips.append(chip);
    }
  }

  function renderPromptCards(cards, defaultEquippedFoil = null) {
    const list = $('prompt-card-list');
    if (!list) return;
    const items = Array.isArray(cards) ? cards : [];
    const sig = JSON.stringify({ items, fusionSelectedIds, defaultEquippedFoil });
    if (sig === lastPromptsSig) return;
    lastPromptsSig = sig;
    list.innerHTML = '';
    renderFusionAltar(items);
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = '暂无常用提示词卡片，可在上方添加。';
      list.append(empty);
      return;
    }
    const foilLabels = { polychrome: '🌈 幻彩', negative: '🌌 负片', gold: '✨ 鎏金', holo: '💎 镭射', standard: '素面' };
    for (const card of items) {
      const inFusion = fusionSelectedIds.includes(card.id);
      const effectiveFoil = card.foil === 'standard' && defaultEquippedFoil ? defaultEquippedFoil : (card.foil || defaultEquippedFoil || 'holo');
      const box = document.createElement('div');
      box.className = 'prompt-card' + (inFusion ? ' in-fusion' : '');
      box.dataset.foil = effectiveFoil;
      box.setAttribute('role', 'listitem');

      box.addEventListener('pointermove', (ev) => {
        const r = box.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const px = (ev.clientX - r.left) / r.width;
        const py = (ev.clientY - r.top) / r.height;
        box.style.setProperty('--ry', `${((px - 0.5) * 10).toFixed(2)}deg`);
        box.style.setProperty('--rx', `${((0.5 - py) * 8).toFixed(2)}deg`);
        box.style.setProperty('--gx', `${Math.round(px * 100)}%`);
        box.style.setProperty('--gy', `${Math.round(py * 100)}%`);
      });
      box.addEventListener('pointerleave', () => {
        box.style.setProperty('--ry', '0deg');
        box.style.setProperty('--rx', '0deg');
      });

      const head = document.createElement('div');
      head.className = 'prompt-card-head';
      const title = document.createElement('strong');
      title.textContent = card.title;
      const metaBadges = document.createElement('div');
      metaBadges.className = 'row-inline';
      const foilTag = document.createElement('span');
      foilTag.className = 'badge vid';
      foilTag.textContent = foilLabels[effectiveFoil] || '💎 镭射';
      const cat = document.createElement('span');
      cat.className = 'badge';
      cat.textContent = card.category || '通用';
      metaBadges.append(foilTag, cat);
      head.append(title, metaBadges);

      const preview = document.createElement('p');
      preview.className = 'prompt-card-preview';
      preview.textContent = card.content;

      const row = document.createElement('div');
      row.className = 'row-inline';
      const insertBtn = document.createElement('button');
      insertBtn.type = 'button';
      insertBtn.className = 'btn-sm btn-primary';
      insertBtn.textContent = '填入 Antigravity';
      insertBtn.onclick = async () => {
        const res = await api.insertPromptCard(card.content, 'check');
        if (res?.conflict) {
          openComposerConflictModal({
            prompt: card.content,
            title: card.title,
            existingPreview: res.existingPreview,
            existingLength: res.existingLength,
            onAppend: async () => {
              const r2 = await api.insertPromptCard(card.content, 'append');
              toast(r2?.method === 'host' ? '已追加到 Antigravity 输入框末尾' : '已复制到剪贴板');
            },
            onReplace: async () => {
              const r2 = await api.insertPromptCard(card.content, 'replace');
              toast(r2?.method === 'host' ? '已替换 Antigravity 输入框内容' : '已复制到剪贴板');
            },
          });
          return;
        }
        if (res?.method === 'host') toast('已直接填入 Antigravity 输入框');
        else if (res?.disconnected) {
          await api.copyText(card.content);
          toast('宿主未连接，已复制提示词到剪贴板');
        } else toast(res?.error || '填入失败');
      };

      const fuseToggleBtn = document.createElement('button');
      fuseToggleBtn.type = 'button';
      fuseToggleBtn.className = 'btn-sm';
      fuseToggleBtn.dataset.fuseId = card.id;
      fuseToggleBtn.textContent = inFusion ? '✓ 已装填' : '⚗️ +合体';
      fuseToggleBtn.onclick = () => {
        if (fusionSelectedIds.includes(card.id)) {
          fusionSelectedIds = fusionSelectedIds.filter((x) => x !== card.id);
        } else {
          if (fusionSelectedIds.length >= 3) {
            toast('合体阵最多同时融合 3 张法术牌');
            return;
          }
          fusionSelectedIds.push(card.id);
        }
        lastPromptsSig = '';
        if (state) renderPromptCards(state.prompts, state.rpg?.equippedDetails?.foil?.foilStyle);
      };

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn-sm';
      copyBtn.textContent = '复制';
      copyBtn.onclick = async () => {
        const ok = await api.copyText(card.content);
        toast(ok ? '已复制到剪贴板' : '复制失败');
      };

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-sm';
      editBtn.textContent = '编辑';
      editBtn.onclick = () => {
        editingPromptId = card.id;
        $('prompt-title-input').value = card.title || '';
        $('prompt-cat-input').value = card.category || '';
        if ($('prompt-foil-select')) $('prompt-foil-select').value = card.foil || 'holo';
        $('prompt-content-input').value = card.content || '';
        $('cancel-prompt-btn').hidden = false;
        $('prompt-title-input').focus();
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-sm';
      delBtn.textContent = '删除';
      delBtn.onclick = async () => {
        const res = await api.deletePromptCard(card.id);
        fusionSelectedIds = fusionSelectedIds.filter((x) => x !== card.id);
        if (editingPromptId === card.id) {
          editingPromptId = null;
          $('cancel-prompt-btn').hidden = true;
        }
        applyState(res);
        toast('已删除卡片');
      };

      row.append(insertBtn, fuseToggleBtn, copyBtn, editBtn, delBtn);
      box.append(head, preview, row);
      list.append(box);
    }
  }

  function updateRtsPreview(missions) {
    const distSel = $('rts-hub-district');
    const missSel = $('rts-hub-mission');
    const pre = $('rts-hub-preview');
    if (!distSel || !missSel || !pre) return;
    const dist = distSel.value === '(root)' ? './ (项目根目录)' : (distSel.value || './ (项目根目录)');
    const list = Array.isArray(missions) ? missions : (state?.rts?.missions || []);
    const mission = list.find((m) => m.id === missSel.value) || list[0];
    pre.textContent = mission ? mission.template.replace(/\{district\}/g, dist) : '';
  }

  function renderRtsHub(data) {
    const rts = data.rts || {};
    if ($('rts-hub-ws-name')) {
      $('rts-hub-ws-name').textContent = rts.workspaceName || '当前工作区';
    }
    const districts = Array.isArray(rts.districts) && rts.districts.length
      ? rts.districts
      : [{ id: '(root)', label: './ (项目根目录)', fileCount: 0, hotScore: 0 }];
    const missions = Array.isArray(rts.missions) ? rts.missions : [];
    const rtsSig = JSON.stringify({
      workspaceDir: rts.workspaceDir,
      selectedDistrict: rts.selectedDistrict || '',
      districts: districts.map((d) => [d.id, d.label, d.fileCount, d.hotScore]),
      missions: missions.map((m) => m.id),
    });
    if (rtsSig !== lastRtsSig) {
      lastRtsSig = rtsSig;
      const distSel = $('rts-hub-district');
      const missSel = $('rts-hub-mission');
      if (distSel) {
        const prevDist = distSel.value;
        distSel.innerHTML = '';
        for (const d of districts) {
          const opt = document.createElement('option');
          opt.value = d.id;
          opt.textContent = `${d.label} (${d.fileCount || 0} 文件 · 热度 ${d.hotScore || 0})`;
          distSel.append(opt);
        }
        const incoming = rts.selectedDistrict && rts.selectedDistrict !== lastSelectedRtsDistrict && districts.some((d) => d.id === rts.selectedDistrict)
          ? rts.selectedDistrict
          : '';
        if (incoming) {
          distSel.value = incoming;
        } else if (prevDist && districts.some((d) => d.id === prevDist)) {
          distSel.value = prevDist;
        } else if (rts.selectedDistrict && districts.some((d) => d.id === rts.selectedDistrict)) {
          distSel.value = rts.selectedDistrict;
        } else if (districts[0]) {
          distSel.value = districts[0].id;
        }
        lastSelectedRtsDistrict = rts.selectedDistrict || '';
      }
      if (missSel) {
        const prevMiss = missSel.value;
        missSel.innerHTML = '';
        for (const m of missions) {
          const opt = document.createElement('option');
          opt.value = m.id;
          opt.textContent = `${m.icon} ${m.label}`;
          missSel.append(opt);
        }
        if (prevMiss && missions.some((m) => m.id === prevMiss)) {
          missSel.value = prevMiss;
        } else if (missions[0]) {
          missSel.value = missions[0].id;
        }
      }
      updateRtsPreview(missions);
    }
  }

  function renderCyberLabs(data) {
    const labs = data.labs || {};
    const rpg = data.rpg || { balance: 0, unlockedCount: 0, totalPoolCount: 24, pityRemaining: 10, equipped: {}, equippedDetails: {}, catalog: [], recentHistory: [] };

    if ($('rpg-balance')) $('rpg-balance').textContent = `${rpg.balance} ✦`;
    if ($('rpg-unlocked')) $('rpg-unlocked').textContent = `图鉴收集：${rpg.unlockedCount} / ${rpg.totalPoolCount}`;
    if ($('rpg-pity')) $('rpg-pity').textContent = `保底进度：距必出 SR/SSR 还有 ${rpg.pityRemaining} 抽`;
    if ($('rpg-roll-btn')) {
      $('rpg-roll-btn').disabled = rollingGacha || rpg.balance < (rpg.gachaCost || 100);
      $('rpg-roll-btn').textContent = rollingGacha
        ? '🎰 祈愿召唤中…'
        : rpg.balance >= (rpg.gachaCost || 100)
          ? `🎰 消耗 ${rpg.gachaCost || 100}✦ 祈愿扭蛋（剩余 ${rpg.balance}✦）`
          : `✦ 星尘不足（当前 ${rpg.balance}✦ / 需 ${rpg.gachaCost || 100}✦）`;
    }

    const rpgSig = JSON.stringify({
      filter: rpgFilterMode,
      unlockedIds: rpg.unlockedIds || [],
      equipped: rpg.equipped || {},
      history: rpg.recentHistory || [],
    });

    if (rpgSig !== lastRpgSig) {
      lastRpgSig = rpgSig;
      const eqBar = $('rpg-equipped-bar');
      if (eqBar) {
        eqBar.innerHTML = '';
        const slotDefs = [
          ['aura', '👑 桌宠悬浮光环'],
          ['furniture', '🪴 桌边微缩家具'],
          ['foil', '🌈 全局闪膜加成'],
          ['badge', '🏆 陪伴荣誉称号'],
        ];
        const catalogList = Array.isArray(rpg.catalog) ? rpg.catalog : [];
        for (const [slot, label] of slotDefs) {
          const item = rpg.equippedDetails?.[slot];
          const unlockedForSlot = catalogList.filter((x) => x.slot === slot && x.unlocked);
          const cell = document.createElement('div');
          cell.className = 'equip-slot';

          const top = document.createElement('div');
          top.className = 'equip-slot-label';
          const lblSpan = document.createElement('span');
          lblSpan.textContent = label;
          const badgeSpan = document.createElement('span');
          badgeSpan.textContent = item ? `${item.glyph} ${item.rarity}` : `已解锁 ${unlockedForSlot.length}`;
          top.append(lblSpan, badgeSpan);

          const sel = document.createElement('select');
          sel.className = 'equip-select';
          sel.dataset.slot = slot;
          sel.setAttribute('aria-label', label);
          const noneOpt = document.createElement('option');
          noneOpt.value = '';
          noneOpt.textContent = unlockedForSlot.length ? '— 未穿戴（选择立即穿戴）—' : '— 暂未解锁（抽卡解锁）—';
          sel.append(noneOpt);
          for (const optItem of unlockedForSlot) {
            const opt = document.createElement('option');
            opt.value = optItem.id;
            opt.textContent = `${optItem.glyph} [${optItem.rarity}] ${optItem.name}`;
            sel.append(opt);
          }
          sel.value = rpg.equipped?.[slot] || '';
          sel.onchange = async () => {
            const nextId = sel.value || null;
            const res = await api.equipRpgItem(slot, nextId);
            if (res?.equipResult && !res.equipResult.ok) {
              toast(res.equipResult.error || '穿戴失败');
              return;
            }
            lastRpgSig = '';
            applyState(res);
            const picked = unlockedForSlot.find((x) => x.id === nextId);
            toast(picked ? `已穿戴：${picked.glyph} ${picked.name}` : `已卸下 ${label}`);
          };
          cell.append(top, sel);
          eqBar.append(cell);
        }
      }

      const grid = $('rpg-catalog-grid');
      if (grid) {
        const prevScroll = grid.scrollTop;
        grid.innerHTML = '';
        const indexed = (rpg.catalog || []).map((item, idx) => ({ item, idx }));
        indexed.sort((a, b) => {
          const score = (x) => (x.equipped ? 0 : x.unlocked ? 1 : 2);
          const diff = score(a.item) - score(b.item);
          return diff !== 0 ? diff : a.idx - b.idx;
        });
        const displayed = rpgFilterMode === 'unlocked'
          ? indexed.filter((x) => x.item.unlocked)
          : indexed;

        if (!displayed.length) {
          const empty = document.createElement('p');
          empty.className = 'hint';
          empty.style.gridColumn = '1 / -1';
          empty.textContent = '尚未解锁任何藏品，点击上方「祈愿扭蛋」开启第一次抽取✦';
          grid.append(empty);
        } else {
          for (const { item } of displayed) {
            const card = document.createElement('div');
            card.className = 'rpg-item' + (item.unlocked ? '' : ' locked') + (item.equipped ? ' equipped' : '');
            card.dataset.rarity = item.rarity;
            card.dataset.itemId = item.id;
            card.setAttribute('role', 'listitem');

            const head = document.createElement('div');
            head.className = 'rpg-item-head';
            const nameSpan = document.createElement('span');
            nameSpan.textContent = `${item.glyph} ${item.unlocked ? item.name : '？？？未解锁'}`;
            const rar = document.createElement('span');
            rar.className = 'badge' + (item.rarity === 'SSR' ? ' gif' : item.rarity === 'SR' ? ' vid' : '');
            rar.textContent = item.rarity;
            head.append(nameSpan, rar);

            const desc = document.createElement('small');
            desc.style.color = 'var(--muted)';
            desc.textContent = item.unlocked ? item.desc : '通过星尘扭蛋机祈愿解锁';
            card.append(head, desc);

            if (item.unlocked) {
              const actBtn = document.createElement('button');
              actBtn.type = 'button';
              actBtn.className = 'btn-sm' + (item.equipped ? '' : ' btn-primary');
              actBtn.textContent = item.equipped ? '✓ 已穿戴（点击卸下）' : '✨ 立即穿戴';
              actBtn.onclick = async () => {
                const nextId = item.equipped ? null : item.id;
                const res = await api.equipRpgItem(item.slot, nextId);
                if (res?.equipResult && !res.equipResult.ok) {
                  toast(res.equipResult.error || '操作失败');
                  return;
                }
                lastRpgSig = '';
                applyState(res);
                toast(nextId ? `已穿戴：${item.glyph} ${item.name}` : `已卸下：${item.name}`);
              };
              card.append(actBtn);
            }
            grid.append(card);
          }
        }
        grid.scrollTop = prevScroll;
      }

      const histEl = $('rpg-history-list');
      if (histEl) {
        histEl.innerHTML = '';
        const history = Array.isArray(rpg.recentHistory) ? rpg.recentHistory.slice(0, 12) : [];
        if (!history.length) {
          const empty = document.createElement('span');
          empty.className = 'hint';
          empty.textContent = '暂无星尘流水记录（完成对话推理步骤、高缓存省流或合体会自动掉落）';
          histEl.append(empty);
        } else {
          for (const entry of history) {
            const row = document.createElement('div');
            row.className = 'rpg-history-row';
            const left = document.createElement('span');
            const dt = entry.ts ? new Date(entry.ts) : null;
            const hhmm = dt && !Number.isNaN(dt.getTime())
              ? `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
              : '--:--';
            left.textContent = `[${hhmm}] ${entry.reason || '星尘变动'}`;
            const right = document.createElement('span');
            const delta = Number(entry.delta || 0);
            right.className = 'rpg-history-delta ' + (delta >= 0 ? 'pos' : 'neg');
            right.textContent = `${delta >= 0 ? '+' : ''}${delta}✦`;
            row.append(left, right);
            histEl.append(row);
          }
        }
      }
    }

    if ($('labs-shader-enabled')) $('labs-shader-enabled').checked = Boolean(labs.shaderEnabled);
    if ($('labs-shader-combo')) $('labs-shader-combo').checked = labs.shaderComboParticles !== false;
    if ($('labs-shader-atfield')) $('labs-shader-atfield').checked = labs.shaderAtFieldAlert !== false;
    if ($('labs-shader-blackhole')) $('labs-shader-blackhole').checked = labs.shaderBlackHoleCompact !== false;
    if ($('labs-shader-vignette')) $('labs-shader-vignette').checked = labs.shaderEdgeVignette !== false;

    if ($('labs-pixel-rts')) $('labs-pixel-rts').checked = Boolean(labs.pixelRtsEnabled);
    if ($('labs-pet-parkour')) $('labs-pet-parkour').checked = Boolean(labs.petParkourEnabled);
    if ($('labs-code-galaxy')) $('labs-code-galaxy').checked = Boolean(labs.codeGalaxyEnabled);

    if ($('labs-composer-glow')) $('labs-composer-glow').checked = Boolean(labs.composerGlowEnabled);
    const glowStyle = labs.composerGlowStyle || 'google';
    document.querySelectorAll('[data-glow-style]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.glowStyle === glowStyle));
    });
    const glowPct = Number(labs.composerGlowIntensity ?? 70);
    if ($('labs-composer-glow-intensity') && document.activeElement !== $('labs-composer-glow-intensity')) {
      $('labs-composer-glow-intensity').value = glowPct;
    }
    if ($('labs-composer-glow-out')) {
      $('labs-composer-glow-out').textContent = `${glowPct}%`;
    }
    const skinSettings = data.skin?.settings || {};
    if ($('composer-drag-enabled')) $('composer-drag-enabled').checked = skinSettings.composerDragEnabled !== false;
    const dragOffset = Math.max(0, Math.round(Number(skinSettings.composerOffsetY || 0)));
    if ($('composer-drag-offset-label')) {
      $('composer-drag-offset-label').textContent = dragOffset > 0
        ? `当前位置：向上偏移 +${dragOffset}px`
        : '当前位置：底部原生 (0px)';
    }
    if ($('composer-drag-reset')) {
      $('composer-drag-reset').disabled = dragOffset <= 0;
    }

    renderRtsHub(data);
    renderHiveEpoch3Controls(data);
  }

  function formatForecastCell(fc) {
    if (!fc || fc.remainingPct === null || fc.remainingPct === undefined) return '—';
    const remPct = Math.round(fc.remainingPct);
    if (fc.willExhaust && Number.isFinite(fc.etaToEmptyMs) && fc.etaToEmptyMs > 0) {
      const totalMins = Math.max(1, Math.round(fc.etaToEmptyMs / 60000));
      const h = Math.floor(totalMins / 60);
      const m = totalMins % 60;
      const etaLabel = h > 0 ? `${h}h${m}m` : `${m}m`;
      return `余 ${remPct}% · 约 ${etaLabel} 耗尽`;
    }
    return `余 ${remPct}% · 充裕`;
  }

  function renderHiveEpoch3Controls(data) {
    const s = data.skin?.settings || {};
    if ($('hive-privacy-mode')) $('hive-privacy-mode').checked = Boolean(s.hivePrivacyMode);
    const crystalMode = s.hiveLightCrystalMode || 'off';
    document.querySelectorAll('[data-crystal-mode]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.crystalMode === crystalMode));
    });
    if ($('hive-startup-enabled')) $('hive-startup-enabled').checked = Boolean(s.hiveStartupEnabled);
    if ($('hive-startup-audio')) $('hive-startup-audio').checked = Boolean(s.hiveStartupAudioEnabled);
    if ($('hive-home-emblem')) $('hive-home-emblem').checked = Boolean(s.hiveHomeEmblemEnabled);
    if ($('hive-night-lamp')) $('hive-night-lamp').checked = Boolean(s.hiveNightLampEnabled);
    if ($('horizon-orb-enabled')) $('horizon-orb-enabled').checked = Boolean(s.horizonOrbEnabled);
    if ($('horizon-orb-audio')) $('horizon-orb-audio').checked = s.horizonOrbAudioEnabled !== false;
    if ($('horizon-byok-enabled')) $('horizon-byok-enabled').checked = Boolean(s.horizonOrbByokEnabled);
    if ($('horizon-orb-palette') && document.activeElement !== $('horizon-orb-palette')) {
      $('horizon-orb-palette').value = s.horizonOrbPalette || 'default';
    }
    if ($('horizon-byok-voice') && document.activeElement !== $('horizon-byok-voice')) {
      $('horizon-byok-voice').value = s.horizonOrbByokVoice || 'Puck';
    }
    if ($('horizon-byok-status')) {
      const b = data.byok || {};
      $('horizon-byok-status').textContent = b.hasKey
        ? `已本机保存 Key (${b.maskedKey}) · 可随时清除`
        : '当前为纯离线模式（未保存 Key）';
    }
    const stSel = $('hive-startup-style');
    if (stSel && document.activeElement !== stSel) {
      stSel.value = s.hiveStartupStyle || 'starlight-sketch';
    }
    if ($('hive-startup-video-label')) {
      const vp = String(s.hiveStartupVideoPath || '').trim();
      $('hive-startup-video-label').textContent = vp ? (vp.split(/[\\/]/).pop() || vp) : '默认双生星轨星座';
    }
  }

  function renderTelemetrySummary(data) {
    const slots = data.skin?.settings?.widgetSlots || {};
    const deckSel = $('tele-deck-renderer');
    if (deckSel && document.activeElement !== deckSel) {
      deckSel.value = slots['telemetry-deck'] || 'native';
    }
    const tele = data.telemetry || null;
    const today = tele?.today || null;
    const q = tele?.quota || null;
    const hm = tele?.heatmap18w || null;
    const roles = tele?.roles || null;
    if ($('tele-today-tokens')) {
      $('tele-today-tokens').textContent = today && today.totalTokens > 0 ? formatK(today.totalTokens) : '0';
    }
    if ($('tele-cache-hit')) {
      const hitText = (today && today.turns > 0)
        ? `${today.cacheHitPct ?? 0}%`
        : (tele?.current?.sessionTurns > 0 ? `${tele.current.cacheHitPct ?? 0}%` : '—');
      $('tele-cache-hit').textContent = hitText;
    }
    if ($('tele-5h-forecast')) {
      $('tele-5h-forecast').textContent = formatForecastCell(q?.fiveHourForecast);
    }
    if ($('tele-weekly-forecast')) {
      $('tele-weekly-forecast').textContent = formatForecastCell(q?.weeklyForecast);
    }
    if ($('tele-streak-days')) {
      $('tele-streak-days').textContent = hm ? `${hm.currentStreakDays || 0} 天` : '0 天';
    }
    if ($('tele-mvp-role')) {
      const mvpKey = roles?.mvpRole;
      const mvpObj = mvpKey ? roles?.[mvpKey] : null;
      $('tele-mvp-role').textContent = mvpObj?.label || mvpKey || '—';
    }
  }

  function renderPreview(data) {
    const skin = data.skin;
    const s = skin.settings;
    const mockApp = $('mock-app');
    mockApp.dataset.theme = previewTheme;
    mockApp.dataset.view = previewView;

    const showWelcome = previewView === 'welcome' || previewView === 'companion';
    $('mock-welcome').hidden = !showWelcome;
    $('mock-chat').hidden = previewView !== 'chat';
    if ($('mock-welcome-cards')) $('mock-welcome-cards').hidden = !(s.welcomeCardsEnabled || previewView === 'companion');
    if ($('mock-companion-pets')) $('mock-companion-pets').hidden = previewView !== 'companion';
    if ($('mock-sidebar-foot')) $('mock-sidebar-foot').hidden = previewView !== 'companion';

    // Media preview (image/GIF vs video)
    const imgEl = $('preview-img');
    const vidEl = $('preview-video');
    const wallVisible = s.wallpaperEnabled !== false;
    const objFit = s.fit === 'cover' ? 'cover' : 'contain';
    const objPos = `${s.positionX ?? 50}% ${s.positionY ?? 50}%`;
    const scaleCss = `scale(${s.zoom ?? 1})`;
    const opacityCss = String((s.opacity ?? 55) / 100);

    if (!wallVisible || !skin.previewUrl) {
      imgEl.hidden = true;
      vidEl.hidden = true;
      try { vidEl.pause(); } catch {}
    } else if (skin.activeMediaType === 'video') {
      imgEl.hidden = true;
      vidEl.hidden = false;
      if (vidEl.dataset.src !== skin.previewUrl) {
        vidEl.dataset.src = skin.previewUrl;
        vidEl.src = skin.previewUrl;
      }
      vidEl.muted = true; // Keep preview window quiet while editing
      vidEl.style.objectFit = objFit;
      vidEl.style.objectPosition = objPos;
      vidEl.style.transform = scaleCss;
      vidEl.style.opacity = opacityCss;
      vidEl.play?.().catch(() => {});
    } else {
      vidEl.hidden = true;
      try { vidEl.pause(); } catch {}
      imgEl.hidden = false;
      if (imgEl.dataset.src !== skin.previewUrl) {
        imgEl.dataset.src = skin.previewUrl;
        imgEl.src = skin.previewUrl;
      }
      imgEl.style.objectFit = objFit;
      imgEl.style.objectPosition = objPos;
      imgEl.style.transform = scaleCss;
      imgEl.style.opacity = opacityCss;
    }

    $('preview-scrim').style.background = wallVisible
      ? `rgba(18,13,30,${((s.scrim ?? 12) / 100).toFixed(2)})`
      : 'none';
    syncPreviewAtmo(wallVisible ? (s.wallpaperAtmosphere || 'off') : 'off');

    // Palette preview (workspace preset aware)
    const activePresetId = String(s.activeWorkspacePreset || data.hub?.activeWorkspacePreset || '');
    mockApp.dataset.preset = activePresetId;
    const wpList = Array.isArray(data.workspacePresets) ? data.workspacePresets : [];
    const activeWpObj = wpList.find((p) => p.id === activePresetId);
    const isClaudeDesktop = activePresetId === 'claude-code-desktop';
    if ($('mock-user-bubble')) $('mock-user-bubble').hidden = !isClaudeDesktop;
    if ($('mock-tool-chip')) $('mock-tool-chip').hidden = !isClaudeDesktop;
    if ($('mock-cc-topbar')) $('mock-cc-topbar').hidden = !isClaudeDesktop;
    if ($('mock-cc-breadcrumb')) $('mock-cc-breadcrumb').hidden = !isClaudeDesktop;
    if ($('mock-cc-edit-chip')) $('mock-cc-edit-chip').hidden = !isClaudeDesktop;
    if ($('mock-cc-composer-bar')) $('mock-cc-composer-bar').hidden = !isClaudeDesktop;
    if ($('mock-send')) $('mock-send').textContent = isClaudeDesktop ? '↵' : '↑';
    if ($('mock-tool-chip')) {
      $('mock-tool-chip').textContent = 'Read 3 files, searched the checkout flow  ›';
    }

    if (activeWpObj && activeWpObj.autoClean && activeWpObj.swatches) {
      const sw = previewTheme === 'dark' ? activeWpObj.swatches.dark : activeWpObj.swatches.light;
      mockApp.style.setProperty('--p-sidebar', sw.sidebar);
      mockApp.style.setProperty('--p-sidebar-blur', 'none');
      mockApp.style.setProperty('--p-workspace', sw.bg);
      mockApp.style.setProperty('--p-composer', sw.card);
      mockApp.style.setProperty('--p-composer-blur', 'none');
      mockApp.style.setProperty('--p-reading', 'transparent');
      mockApp.style.setProperty('--p-reading-blur', 'none');
      mockApp.style.setProperty('--p-accent', sw.accent);
      mockApp.style.setProperty('--p-selected', hexToRgba(sw.accent, 0.2));
      mockApp.style.setProperty('--p-border', hexToRgba(sw.accent, 0.32));
      mockApp.style.color = sw.ink || '';
      if ($('preview-veil')) $('preview-veil').style.background = 'none';
    } else {
      const pal = s.uiColorCustomEnabled
        ? (previewTheme === 'dark' ? s.uiPalettes.dark : s.uiPalettes.light)
        : (previewTheme === 'dark' ? skin.presets['dream-violet'].dark : skin.presets['dream-violet'].light);
      const sA = Number(pal.sidebarAlpha ?? 96);
      const cA = Number(pal.composerAlpha ?? 72);
      const rA = Number(pal.readingAlpha ?? 78);
      const vA = Number(pal.workspaceVeilAlpha ?? 0);

      if ($('preview-veil')) {
        if (vA <= 0 || !wallVisible) {
          $('preview-veil').style.background = 'none';
        } else {
          const edge = hexToRgba(pal.workspaceBg, Math.min(60, vA));
          const mid = hexToRgba(pal.workspaceBg, Math.max(2, Math.round(vA * 0.58)));
          $('preview-veil').style.background = `radial-gradient(ellipse 88% 76% at 50% 45%, ${mid}, ${edge})`;
        }
      }

      mockApp.style.setProperty('--p-sidebar', hexToRgba(pal.sidebarBg, sA));
      mockApp.style.setProperty('--p-sidebar-blur', sA <= 0 ? 'none' : 'blur(14px)');
      mockApp.style.setProperty('--p-workspace', (wallVisible && skin.previewUrl) ? 'transparent' : pal.workspaceBg);
      mockApp.style.setProperty('--p-composer', hexToRgba(pal.composerBg, cA));
      mockApp.style.setProperty('--p-composer-blur', cA <= 0 ? 'none' : 'blur(18px)');
      mockApp.style.setProperty('--p-reading', (s.outputMode === 'glass' && rA > 0) ? hexToRgba(pal.readingBg, rA) : 'transparent');
      mockApp.style.setProperty('--p-reading-blur', (s.outputMode === 'glass' && rA > 0) ? 'blur(14px)' : 'none');
      mockApp.style.setProperty('--p-accent', pal.accentColor);
      mockApp.style.setProperty('--p-selected', hexToRgba(pal.accentColor, 0.25));
      mockApp.style.setProperty('--p-border', hexToRgba(pal.accentColor, 0.3));
      if (s.uiColorCustomEnabled && pal.textColorEnabled && pal.textColor) {
        mockApp.style.color = pal.textColor;
      } else {
        mockApp.style.color = '';
      }
    }

    // Companion dual pets + 5-role dynamic sprite + live telemetry badge preview
    const catOn = data.hub?.catPetEnabled !== false;
    const hachimiOn = data.hub?.hachimiPetEnabled !== false;
    const catDock = data.cat?.settings?.dockLock || 'left';
    const packStr = String(data.cat?.settings?.characterPack || 'gemini-star-v1');
    const validHiveRoles = new Set(['neon', 'hydrogen', 'carbon', 'claude', 'gpt']);
    let resolvedHiveRole = '';
    if (packStr.startsWith('hive-')) {
      const candidate = packStr.slice(5);
      if (validHiveRoles.has(candidate)) resolvedHiveRole = candidate;
    } else if (s.widgetSlots?.['composer-dock'] && s.widgetSlots['composer-dock'] !== 'native') {
      if (validHiveRoles.has(s.hiveRoleMode)) resolvedHiveRole = s.hiveRoleMode;
      else resolvedHiveRole = (data.hiveActivity?.role && validHiveRoles.has(data.hiveActivity.role)) ? data.hiveActivity.role : 'neon';
    }
    if ($('mock-pet-cat')) {
      $('mock-pet-cat').hidden = !catOn;
      $('mock-pet-cat').dataset.dock = catDock;
      const targetCatSrc = resolvedHiveRole
        ? `../../Antigravity-Dream-Skin/assets/gemineko-hive/sprites/${resolvedHiveRole}-idle.png`
        : '../../Antigravity-Cat-Widget/assets/character-packs/gemini-star-v1/frames/idle.png';
      if ($('mock-pet-cat').dataset.roleSrc !== targetCatSrc) {
        $('mock-pet-cat').dataset.roleSrc = targetCatSrc;
        $('mock-pet-cat').src = targetCatSrc;
      }
    }
    if ($('mock-tele-pill')) {
      const roleTag = resolvedHiveRole ? resolvedHiveRole.toUpperCase() : 'STAR';
      const teleTokens = data.telemetry?.today?.totalTokens > 0 ? formatK(data.telemetry.today.totalTokens) : '0';
      const cachePct = data.telemetry?.today?.cacheHitPct ?? data.telemetry?.current?.cacheHitPct;
      const deckOn = Boolean(s.widgetSlots?.['telemetry-deck'] && s.widgetSlots['telemetry-deck'] !== 'native');
      const cacheLabel = cachePct !== null && cachePct !== undefined ? ` · 缓存 ${cachePct}%` : '';
      $('mock-tele-pill').textContent = `${deckOn ? '◈ 全息观测台' : '✦ 伴随遥测'} · ${roleTag} · 今日 ${teleTokens}${cacheLabel}`;
    }
    if ($('mock-pet-hachimi-wrap')) {
      $('mock-pet-hachimi-wrap').hidden = !hachimiOn;
      const rawScheme = data.hachimi?.settings?.scheme || 'astral';
      const thumbName = ['amber', 'arctic', 'astral', 'azure', 'crimson', 'emerald', 'obsidian', 'sakura'].includes(rawScheme) ? rawScheme : 'astral';
      const targetSrc = `../../Antigravity-Hachimi-Pet/plugin/app/dist/coopanion/whale/thumbs/${thumbName}.png`;
      if ($('mock-pet-hachimi') && $('mock-pet-hachimi').dataset.scheme !== thumbName) {
        $('mock-pet-hachimi').dataset.scheme = thumbName;
        $('mock-pet-hachimi').src = targetSrc;
      }
    }
    const statusText = catOn && hachimiOn ? '✦ 双子星在线' : catOn ? '🐱 星语在线' : hachimiOn ? '🐳 哈基米在线' : '⏸ 双宠未开启';
    if ($('mock-twin-badge')) $('mock-twin-badge').textContent = statusText;
    if ($('mock-sidebar-foot-sub')) {
      $('mock-sidebar-foot-sub').textContent = catOn && hachimiOn ? '星语 + 哈基米守护中' : catOn ? '星语守护中…' : hachimiOn ? '哈基米伴飞中…' : '双宠已暂停';
    }

    // Font preview
    const af = skin.activeFont;
    const mockCode = mockApp.querySelector('.mock-code');
    if (s.fontEnabled && af?.fontFamilyCss) {
      mockApp.style.fontFamily = af.fontFamilyCss;
      mockApp.style.fontSize = Math.round((13 * (af.fontScale || 100)) / 100) + 'px';
      if (mockCode) mockCode.style.fontFamily = s.fontApplyToCode ? (af.codeFontCss || af.fontFamilyCss) : '';
    } else {
      mockApp.style.fontFamily = '';
      mockApp.style.fontSize = '';
      if (mockCode) mockCode.style.fontFamily = '';
    }

    // Translation & Greeting preview
    const tp = skin.translationPreview || {};
    if ($('mock-active-item') && tp.newChat) $('mock-active-item').textContent = '✦ ' + tp.newChat;
    if ($('mock-nav-projects') && tp.projects) $('mock-nav-projects').textContent = '📁 ' + tp.projects;
    if ($('mock-nav-scheduled') && tp.scheduled) $('mock-nav-scheduled').textContent = '⚡ ' + tp.scheduled;
    if ($('mock-nav-settings') && tp.settings) $('mock-nav-settings').textContent = '⚙ ' + tp.settings;
    if ($('mock-composer-text') && tp.composerPlaceholder) $('mock-composer-text').textContent = tp.composerPlaceholder;
    if ($('mock-chat-body') && tp.chatBody) $('mock-chat-body').textContent = tp.chatBody;

    const greetEl = $('mock-greeting');
    if (s.greetingsEnabled && Array.isArray(s.greetingsList) && s.greetingsList.length) {
      const hr = new Date().getHours();
      const tod = hr >= 5 && hr < 11 ? '早上好' : hr < 14 ? '中午好' : hr < 18 ? '下午好' : '晚上好';
      greetEl.textContent = s.greetingsList[0].replace(/\{user\}/g, 'hoshi').replace(/\{time\}/g, tod);
    } else {
      greetEl.textContent = tp.greeting || "Good to see you, hoshi. What's next?";
    }

    mockApp.classList.toggle('willow-topline', Boolean(s.willowTopAccentLine));
    mockApp.classList.toggle('cyber-vignette', Boolean(data.labs?.shaderEnabled && data.labs?.shaderEdgeVignette !== false));
    const mockComposer = $('mock-composer');
    if (mockComposer) {
      mockComposer.classList.toggle('glow-on', Boolean(data.labs?.composerGlowEnabled));
      mockComposer.dataset.glowStyle = data.labs?.composerGlowStyle || 'google';
      mockComposer.style.setProperty('--mock-glow-intensity', String((Number(data.labs?.composerGlowIntensity ?? 70)) / 100));
    }
    const chatEl = $('mock-chat');
    if (chatEl) {
      chatEl.style.maxWidth = s.willowMaxWidthEnabled ? `${Math.round((s.willowMaxWidthPx || 920) * 0.56)}px` : '';
      chatEl.style.margin = s.willowMaxWidthEnabled ? '0 auto' : '';
    }

    $('preview-media-name').textContent = skin.wallpaper || '内置默认壁纸';
    const b = $('preview-media-badge');
    b.textContent = skin.activeMediaType === 'video' ? 'VIDEO' : skin.activeMime === 'image/gif' ? 'GIF' : 'IMAGE';
    b.className = 'badge' + (skin.activeMediaType === 'video' ? ' vid' : skin.activeMime === 'image/gif' ? ' gif' : '');
  }

  function applyState(data) {
    if (!data) return;
    state = data;
    const s = data.skin.settings;
    const st = data.skin.status || {};

    applyHubThemeAndAccent(data);
    $('version-badge').textContent = 'v' + (data.version || '0.7.2');
    ensureHubFontFaces(data.skin);
    $('host-dot').className = 'dot' + (st.connected ? ' ok' : '');
    $('host-title').textContent = st.connected ? (st.applied ? '已接入 Antigravity' : '宿主已连接') : '未检测到宿主';
    $('host-status').textContent = st.message || '等待 Antigravity';
    $('host-theme-note').textContent = '宿主当前主题：' + (st.connected ? (st.hostDark ? '🌙 深色模式（自动同步中）' : '☀ 浅色模式（自动同步中）') : '待连接检测');

    // Quick switches
    $('quick-skin').checked = Boolean(s.enabled);
    $('quick-cat').checked = Boolean(data.hub.catPetEnabled);
    $('quick-hachimi').checked = Boolean(data.hub.hachimiPetEnabled);
    if ($('quick-glow')) $('quick-glow').checked = Boolean(data.labs?.composerGlowEnabled);

    // Tab 1: Wallpaper & Video
    $('skin-enabled').checked = Boolean(s.enabled);
    $('wallpaper-enabled').checked = s.wallpaperEnabled !== false;
    $('include-builtin').checked = s.includeBuiltinInRotation !== false;
    $('rotation-enabled').checked = Boolean(s.rotationEnabled);
    $('rotation-interval').value = s.rotationIntervalMinutes ?? 15;
    $('video-muted').checked = s.videoMuted !== false;
    $('video-volume').value = s.videoVolume ?? 40;
    $('video-vol-out').textContent = (s.videoVolume ?? 40) + '%';
    $('video-pause-hidden').checked = s.videoPauseWhenHidden !== false;
    $('pos-x').value = s.positionX ?? 50;
    $('pos-y').value = s.positionY ?? 50;
    $('zoom').value = Math.round((s.zoom ?? 1) * 100);
    $('zoom-out').textContent = Math.round((s.zoom ?? 1) * 100) + '%';
    $('opacity').value = s.opacity ?? 55;
    $('opacity-out').textContent = (s.opacity ?? 55) + '%';
    $('scrim').value = s.scrim ?? 12;
    $('scrim-out').textContent = (s.scrim ?? 12) + '%';
    const atmo = s.wallpaperAtmosphere || 'off';
    document.querySelectorAll('[data-atmosphere]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.atmosphere === atmo)));
    document.querySelectorAll('[data-rotation-order]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rotationOrder === s.rotationOrder)));
    document.querySelectorAll('[data-video-advance]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.videoAdvance === s.carouselVideoAdvance)));
    document.querySelectorAll('[data-output-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.outputMode === s.outputMode)));
    document.querySelectorAll('[data-fit]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fit === s.fit)));
    renderWallpaperList(data.skin);

    // Tab 2: Colors
    $('ui-color-enabled').checked = Boolean(s.uiColorCustomEnabled);
    renderPresets(data.skin);
    const activePal = editColorMode === 'dark' ? s.uiPalettes.dark : s.uiPalettes.light;
    $('col-sidebarBg').value = activePal.sidebarBg;
    $('col-sidebarAlpha').value = activePal.sidebarAlpha;
    $('out-sidebarAlpha').textContent = activePal.sidebarAlpha + '%';
    $('col-workspaceBg').value = activePal.workspaceBg;
    const veilPct = Number(activePal.workspaceVeilAlpha ?? 0);
    if ($('col-workspaceVeilAlpha')) $('col-workspaceVeilAlpha').value = veilPct;
    if ($('out-workspaceVeilAlpha')) $('out-workspaceVeilAlpha').textContent = veilPct + '%';
    $('col-composerBg').value = activePal.composerBg;
    $('col-composerAlpha').value = activePal.composerAlpha;
    $('out-composerAlpha').textContent = activePal.composerAlpha + '%';
    $('col-readingBg').value = activePal.readingBg;
    $('col-readingAlpha').value = activePal.readingAlpha;
    $('out-readingAlpha').textContent = activePal.readingAlpha + '%';
    $('col-accentColor').value = activePal.accentColor;
    $('col-textColorEnabled').checked = Boolean(activePal.textColorEnabled);
    $('col-textColor').value = activePal.textColor;
    renderCssThemes(data.skin);
    renderWidgetSlots(data.skin);
    $('willow-maxwidth-enabled').checked = Boolean(s.willowMaxWidthEnabled);
    $('willow-maxwidth-px').value = s.willowMaxWidthPx ?? 920;
    $('willow-maxwidth-out').textContent = (s.willowMaxWidthPx ?? 920) + 'px';
    $('willow-topline').checked = Boolean(s.willowTopAccentLine);
    $('willow-scrollbar').checked = Boolean(s.willowSlimScrollbar);
    if ($('bg-performance-guard')) $('bg-performance-guard').checked = Boolean(s.performanceGuardEnabled);
    if ($('catppuccin-accent-enabled')) $('catppuccin-accent-enabled').checked = Boolean(s.catppuccinAccentEnabled);
    if ($('willow-color-enabled')) $('willow-color-enabled').checked = Boolean(s.willowColorEnabled);
    if ($('willow-home-glow')) $('willow-home-glow').checked = Boolean(s.willowHomeGlowEnabled);
    if ($('willow-stream-reveal')) $('willow-stream-reveal').checked = Boolean(s.willowStreamRevealEnabled);
    if ($('hive-code-fold')) $('hive-code-fold').checked = Boolean(s.hiveCodeFoldEnabled);
    if ($('willow-short-model-pill')) $('willow-short-model-pill').checked = Boolean(s.willowShortModelPillEnabled);

    const bgPresets = data.bettergravityPresets || {};
    const flavors = bgPresets.catppuccinFlavors || {};
    const accents = Array.isArray(bgPresets.catppuccinAccents) ? bgPresets.catppuccinAccents : [];
    const willowColors = bgPresets.willowColors || {};
    const activeFlavorId = flavors[s.catppuccinFlavor] ? s.catppuccinFlavor : 'mocha';
    const activeAccentId = s.catppuccinAccent || 'peach';
    const activeFlavorObj = flavors[activeFlavorId] || { colors: {} };

    const flavorGrid = $('catppuccin-flavor-grid');
    if (flavorGrid && Object.keys(flavors).length) {
      flavorGrid.innerHTML = '';
      for (const fl of Object.values(flavors)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'flavor-pill-btn';
        btn.setAttribute('aria-pressed', String(fl.id === activeFlavorId));
        btn.dataset.ctpFlavor = fl.id;
        const dot = document.createElement('span');
        dot.className = 'preset-swatch';
        dot.style.width = '11px';
        dot.style.height = '11px';
        dot.style.background = fl.colors?.base || '#1e1e2e';
        const lbl = document.createElement('span');
        lbl.textContent = fl.name || fl.id;
        btn.append(dot, lbl);
        btn.onclick = async () => {
          applyState(await api.saveSkin({ catppuccinAccentEnabled: true, catppuccinFlavor: fl.id }));
          toast('已切换 Catppuccin 底色：' + (fl.label || fl.id));
        };
        flavorGrid.append(btn);
      }
    }

    const accentGrid = $('catppuccin-accent-grid');
    if (accentGrid && accents.length) {
      accentGrid.innerHTML = '';
      for (const acc of accents) {
        const hex = activeFlavorObj.colors?.[acc.id] || '#fab387';
        const dotBtn = document.createElement('button');
        dotBtn.type = 'button';
        dotBtn.className = 'swatch-dot';
        dotBtn.style.background = hex;
        dotBtn.setAttribute('aria-pressed', String(acc.id === activeAccentId && Boolean(s.catppuccinAccentEnabled)));
        dotBtn.setAttribute('title', `${acc.label} (${hex})`);
        dotBtn.setAttribute('aria-label', `${acc.label} ${hex}`);
        dotBtn.onclick = async () => {
          applyState(await api.saveSkin({ catppuccinAccentEnabled: true, catppuccinAccent: acc.id }));
          toast('已切换 Catppuccin 强调色：' + acc.id);
        };
        accentGrid.append(dotBtn);
      }
    }

    const willowGrid = $('willow-color-grid');
    const activeWillowId = willowColors[s.willowWorkspaceColor] ? s.willowWorkspaceColor : 'blue';
    if (willowGrid && Object.keys(willowColors).length) {
      willowGrid.innerHTML = '';
      for (const wc of Object.values(willowColors)) {
        const dotBtn = document.createElement('button');
        dotBtn.type = 'button';
        dotBtn.className = 'swatch-dot';
        dotBtn.style.background = wc.swatch || '#3b82f6';
        dotBtn.setAttribute('aria-pressed', String(wc.id === activeWillowId && Boolean(s.willowColorEnabled)));
        dotBtn.setAttribute('title', wc.label || wc.id);
        dotBtn.setAttribute('aria-label', wc.label || wc.id);
        dotBtn.onclick = async () => {
          applyState(await api.saveSkin({ willowColorEnabled: true, willowWorkspaceColor: wc.id }));
          toast('已切换 Willow 主题色：' + (wc.label || wc.id));
        };
        willowGrid.append(dotBtn);
      }
    }

    // Tab 2.5: BetterGravity synced summary & toggles
    if ($('bg-timeline-enabled')) $('bg-timeline-enabled').checked = Boolean(s.timelineRailEnabled);
    if ($('bg-composer-btn')) $('bg-composer-btn').checked = Boolean(s.composerQuickBtnEnabled);
    const bgBadges = $('bg-summary-badges');
    if (bgBadges) {
      const cssCount = (s.activeCssThemes || []).length;
      const willowActive = Boolean(s.willowMaxWidthEnabled || s.willowTopAccentLine || s.willowSlimScrollbar || s.willowColorEnabled || s.willowHomeGlowEnabled || s.willowStreamRevealEnabled || s.hiveCodeFoldEnabled || s.willowShortModelPillEnabled);
      bgBadges.innerHTML = '';
      const specs = [
        [`🎨 .css 主题已启用 ${cssCount} 个`, cssCount > 0 ? 'vid' : ''],
        [`🍓 Catppuccin 56色：${s.catppuccinAccentEnabled ? `${activeFlavorId}/${activeAccentId}` : '未开启'}`, s.catppuccinAccentEnabled ? 'vid' : ''],
        [`📐 Willow 精修：${willowActive ? '已开启' : '未开启'}`, willowActive ? 'vid' : ''],
        [`⚡ 导轨/浮窗：${s.timelineRailEnabled || s.composerQuickBtnEnabled ? '运行中' : '未开启'}`, (s.timelineRailEnabled || s.composerQuickBtnEnabled) ? 'gif' : ''],
      ];
      if (s.performanceGuardEnabled) {
        specs.unshift(['🚀 低开销流畅模式', 'gif']);
      }
      if (data.accountProfile && (data.accountProfile.firstName || data.accountProfile.email)) {
        specs.push([`👤 账号：${data.accountProfile.firstName || data.accountProfile.email}`, '']);
      }
      for (const [label, cls] of specs) {
        const sp = document.createElement('span');
        sp.className = 'badge' + (cls ? ' ' + cls : '');
        sp.textContent = label;
        bgBadges.append(sp);
      }
    }

    // Tab 6: Enhance & Prompts + Tab 7: Cyber Labs
    $('enhance-timeline-enabled').checked = Boolean(s.timelineRailEnabled);
    $('enhance-composer-btn').checked = Boolean(s.composerQuickBtnEnabled);
    if ($('enhance-fork-chat')) $('enhance-fork-chat').checked = Boolean(s.forkChatEnabled);
    if ($('enhance-fork-worktree')) $('enhance-fork-worktree').checked = Boolean(s.forkChatWorktreeDefault);
    if ($('enhance-compact-enabled')) $('enhance-compact-enabled').checked = Boolean(s.enhancedCompactEnabled);
    if ($('enhance-pro-statusline')) $('enhance-pro-statusline').checked = Boolean(s.proStatuslineEnabled);
    if ($('enhance-cmd-palette')) $('enhance-cmd-palette').checked = Boolean(s.commandPaletteEnabled);
    if ($('enhance-git-cp-auto')) $('enhance-git-cp-auto').checked = Boolean(s.gitCheckpointAutoEnabled);
    if ($('enhance-periodic-model-picker')) $('enhance-periodic-model-picker').checked = Boolean(s.periodicTableModelPickerEnabled);
    renderPromptCards(data.prompts, data.rpg?.equippedDetails?.foil?.foilStyle);
    renderCyberLabs(data);

    // Tab 3: Greetings & Welcome Quick Cards / Daily Fortune
    $('greetings-enabled').checked = Boolean(s.greetingsEnabled);
    if ($('welcome-cards-enabled')) $('welcome-cards-enabled').checked = Boolean(s.welcomeCardsEnabled);
    const fortune = data.rpg?.lastFortune;
    const claimedToday = Boolean(data.rpg?.todayFortuneClaimed);
    if ($('daily-fortune-title')) {
      $('daily-fortune-title').textContent = fortune
        ? `🌸 ${fortune.rank} · ${fortune.headline}${claimedToday ? '（今日已签）' : ''}`
        : '🌸 今日星语签文 · 等待抽取';
    }
    if ($('daily-fortune-body')) {
      $('daily-fortune-body').textContent = fortune
        ? `${fortune.advice} · 幸运标签：${fortune.luckyTag}`
        : '每日可抽取一次星语猫娘运势签文，并领取代谢奖励 +20✦ 星尘！';
    }
    if ($('draw-fortune-btn')) {
      $('draw-fortune-btn').textContent = claimedToday ? '🌸 查看今日签文（已领 +20✦）' : '🌸 抽取今日星语签文 (+20✦)';
    }
    document.querySelectorAll('[data-greetings-order]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.greetingsOrder === s.greetingsOrder)));
    if (document.activeElement !== $('greetings-textarea')) {
      $('greetings-textarea').value = (s.greetingsList || []).join('\n');
    }

    // Tab 4: Global Fonts
    $('font-enabled').checked = Boolean(s.fontEnabled);
    $('font-scale').value = s.fontScale ?? 100;
    $('font-scale-out').textContent = (s.fontScale ?? 100) + '%';
    $('font-apply-code').checked = Boolean(s.fontApplyToCode);
    renderFontGrid(data.skin);
    if (document.activeElement !== $('font-custom-name')) {
      $('font-custom-name').value = s.fontCustomName || '';
    }
    const fontNote = $('font-custom-file-note');
    if (fontNote) {
      if (data.skin.activeFont?.fallbackWarning) {
        fontNote.textContent = '提示：' + data.skin.activeFont.fallbackWarning;
      } else if (s.fontPreset === 'custom-file' && s.fontCustomFile) {
        fontNote.textContent = '当前本地字体文件：' + s.fontCustomFile;
      } else {
        fontNote.textContent = '支持零拷贝分块注入至 Antigravity（≤ 30MB，不修改安装目录）。';
      }
    }

    // Tab 5: Global Translation
    const effectiveLang = s.translationEnabled ? (s.translationLang || 'off') : 'off';
    $('translation-enabled').checked = Boolean(s.translationEnabled && effectiveLang !== 'off');
    $('translation-attrs').checked = s.translationTranslateAttrs !== false;
    document.querySelectorAll('[data-trans-lang]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.transLang === effectiveLang));
    });
    if (document.activeElement !== $('trans-glossary')) {
      $('trans-glossary').value = s.translationCustomGlossary || '';
    }
    const tStats = data.skin.translationStats || {};
    $('trans-stats-line').textContent = `内置词库 ${tStats.entryCount || 0} 条 · 动态正则 ${tStats.patternCount || 0} 条 · 自定义词条 ${tStats.customCount || 0} 条`;
    $('trans-host-line').textContent = st.connected
      ? (st.translationLang && st.translationLang !== 'off'
          ? `宿主已启用【${data.skin.translationLangs?.[st.translationLang]?.label || st.translationLang}】实时翻译（已覆盖 ${st.translatedNodes || 0} 处文本）`
          : '宿主已连接 · 当前显示英文原版')
      : '打开 Antigravity 后将自动实时翻译全部 UI 菜单与提示';

    // Tab 4: Context & Quota
    const ctx = data.context || {};
    $('ctx-hub-model').textContent = ctx.online ? `${ctx.modelLabel}（原生 ${ctx.nativeModelLimit >= 2000000 ? '2M' : '1M'}）` : '等待 Antigravity 活跃会话';
    $('ctx-hub-pct').textContent = ctx.online ? `${ctx.contextPercent.toFixed(1)}%` : '—';
    const fill = $('ctx-hub-fill');
    fill.style.width = ctx.online ? Math.min(100, ctx.contextPercent) + '%' : '0%';
    fill.className = 'meter-fill' + (ctx.level === 'critical' ? ' critical' : ctx.level === 'warn' ? ' warn' : '');
    $('ctx-hub-detail').textContent = ctx.online
      ? `已用 ${formatK(ctx.contextUsed)} / 当前工作窗口 ${formatK(ctx.contextLimit)}${ctx.cacheHitPercent !== null ? ` · 缓存命中 ${ctx.cacheHitPercent}%` : ''}${ctx.compacted ? ' · 刚完成压缩' : ''}`
      : '打开任意 Antigravity 对话后自动通过内置 node:sqlite 实时监控。';

    const qw = data.cat?.quotaWindows || {};
    $('hub-q5').textContent = typeof qw.fiveHour === 'number' ? Math.round(qw.fiveHour) + '%' : '—';
    $('hub-q5-reset').textContent = formatReset(qw.fiveHourResetAt);
    $('hub-qw').textContent = typeof qw.weekly === 'number' ? Math.round(qw.weekly) + '%' : '—';
    $('hub-qw-reset').textContent = formatReset(qw.weeklyResetAt);
    renderTelemetrySummary(data);

    if (data.cat?.settings) {
      const cs = data.cat.settings;
      $('ctx-alert-on').checked = Boolean(cs.contextAlertOn);
      $('ctx-warn-pct').value = cs.contextWarnPercent ?? 70;
      $('ctx-crit-pct').value = cs.contextCritPercent ?? 85;
      if (document.activeElement !== $('compact-template')) {
        $('compact-template').value = cs.compactPromptTemplate || '';
      }

      // Tab 5: Cat Widget
      $('pet-cat-enabled').checked = Boolean(data.hub.catPetEnabled);
      $('cat-scale').value = cs.scale ?? 220;
      $('cat-scale-out').textContent = (cs.scale ?? 220) + 'px';
      $('cat-host-only').checked = Boolean(cs.hostWindowOnly);
      $('cat-always-top').checked = Boolean(cs.alwaysOnTop);
      $('cat-bubble-on').checked = Boolean(cs.bubbleOn);
      $('cat-click-through').checked = Boolean(cs.clickThrough);
      $('cat-multiday-on').checked = Boolean(cs.multiDayOn);
      $('cat-multiday-days').value = cs.multiDayDays ?? 7;
      if (document.activeElement !== $('cat-multiday-end')) $('cat-multiday-end').value = cs.multiDayEndDate || '';
      $('cat-sound').checked = Boolean(cs.sound);
      $('cat-volume').value = Math.round((cs.volume ?? 0.35) * 100);
      $('cat-vol-out').textContent = Math.round((cs.volume ?? 0.35) * 100) + '%';
      if ($('cat-character-pack')) $('cat-character-pack').value = cs.characterPack || 'gemini-star-v1';
      if ($('cat-headpat-voice')) $('cat-headpat-voice').checked = Boolean(cs.headpatVoice);
      const lock = cs.dockLock || '';
      $('cat-dock-left')?.setAttribute('aria-pressed', String(lock === 'left'));
      $('cat-dock-right')?.setAttribute('aria-pressed', String(lock === 'right'));
      $('cat-dock-composer')?.setAttribute('aria-pressed', String(lock === 'composer'));
      if ($('cat-undock')) $('cat-undock').disabled = !lock;
      if ($('cat-dock-lock-note')) {
        $('cat-dock-lock-note').textContent =
          lock === 'left'
            ? '📌 当前已永久停靠左下角，不会乱动（点“取消停靠”后恢复 5~10 分钟轻度移动）'
            : lock === 'right'
              ? '📌 当前已永久停靠右下角，不会乱动（点“取消停靠”后恢复 5~10 分钟轻度移动）'
              : lock === 'composer'
                ? '📌 当前已锁定趴在输入框上沿（贴合宿主输入框并自动钳制在任务栏上方，轻戳猫耳可触发彩蛋）'
                : '🐾 当前未停靠锁定：每 5~10 分钟自由轻度移动一次，且始终位于任务栏上方';
      }
    }
    const act = data.cat?.agentActivity;
    if (act) {
      const labels = { thinking: '⚡ Agent 正在思考中', idle: '💤 Agent 空闲待命', error: '⚠ 执行出现异常', offline: '🔌 等待宿主会话' };
      const phaseTxt = `${labels[act.phase] || labels.offline} (${formatDurationShort(act.phaseElapsedMs)})`;
      const detailTxt = `今日思考陪伴 ${formatDurationShort(act.todayThinkingMs)} · 完成 ${act.todayCompletedTurns || 0} 步`;
      if ($('cat-activity-phase')) $('cat-activity-phase').textContent = phaseTxt;
      if ($('cat-activity-detail')) $('cat-activity-detail').textContent = detailTxt;
      if ($('bg-activity-phase')) $('bg-activity-phase').textContent = phaseTxt;
      if ($('bg-activity-detail')) $('bg-activity-detail').textContent = detailTxt;
    }

    // Tab 5: Hachimi
    $('pet-hachimi-enabled').checked = Boolean(data.hub.hachimiPetEnabled);
    renderHiveCompanionPanel(data);
    if (data.hachimi?.settings) {
      const hs = data.hachimi.settings;
      $('hachimi-scheme').value = hs.scheme || 'astral';
      $('hachimi-scale').value = Math.round((hs.scale ?? 0.95) * 100);
      $('hachimi-scale-out').textContent = Math.round((hs.scale ?? 0.95) * 100) + '%';
      $('hachimi-opacity').value = Math.round((hs.opacity ?? 1) * 100);
      $('hachimi-opacity-out').textContent = Math.round((hs.opacity ?? 1) * 100) + '%';
      if ($('hachimi-hud-scale')) {
        const hudPct = Math.round((hs.hudScale ?? 1) * 100);
        $('hachimi-hud-scale').value = hudPct;
        $('hachimi-hud-scale-out').textContent = hudPct + '%';
      }
      if ($('hachimi-hud-gap')) {
        const gapPx = Math.round(hs.hudGap ?? 6);
        $('hachimi-hud-gap').value = gapPx;
        $('hachimi-hud-gap-out').textContent = gapPx + 'px';
      }
      if ($('hachimi-auto-scheme')) $('hachimi-auto-scheme').checked = Boolean(hs.autoSchemeByModel);
      $('hachimi-roam').checked = hs.roam === 'free';
      $('hachimi-sound').checked = hs.soundOn !== false;
      $('hachimi-click-through').checked = Boolean(data.hachimi.clickThroughLocked);
      if ($('hachimi-safety-gate')) $('hachimi-safety-gate').checked = Boolean(hs.safetyGateEnabled);
      if ($('hachimi-intercept-risky')) $('hachimi-intercept-risky').checked = hs.interceptRiskyOnly !== false;
      if ($('hachimi-shell-mode')) $('hachimi-shell-mode').value = data.hachimi.shellMode === 'webview2' ? 'webview2' : 'electron';
      if ($('hachimi-shell-note')) {
        const avail = Boolean(data.hachimi.webview2Available);
        const fb = data.hachimi.shellFallbackReason;
        $('hachimi-shell-note').textContent = fb
          || (avail
            ? `已检测到 HachimiPetShell.exe · 当前运行：${data.hachimi.effectiveShellMode === 'webview2' ? 'Win32 WebView2 轻量壳' : 'Electron 窗口'}`
            : '当前未检测到 HachimiPetShell.exe（将自动使用 Electron 透明窗口）');
      }
    }
    $('plugin-status-text').textContent = data.pluginStatus?.installed
      ? `Antigravity 哈基米插件已安装 (v${data.pluginStatus.version})`
      : '尚未同步到 ~/.gemini/config/plugins/hachimi-pet';

    // Tab 6: System
    $('sys-data-dir').textContent = data.dataDir || '~/.antigravity-tools';
    $('sys-migrate-info').textContent =
      Array.isArray(data.migratedFrom) && data.migratedFrom.length
        ? `已自动无损导入旧版配置：${data.migratedFrom.join('、')}`
        : '所有设置与用量均集中保存在 ~/.antigravity-tools。';
    const hm = data.hostMemory || {};
    const restoreBtn = $('sys-restore-host');
    const memoryNote = $('sys-host-memory-note');
    if (restoreBtn) {
      restoreBtn.disabled = !hm.hasProfile;
      restoreBtn.textContent = hm.hasProfile
        ? `🔗 重新绑定并恢复上次配置（${hm.rememberedCount} 项）`
        : '🔗 重新绑定并恢复上次配置';
    }
    if (memoryNote) {
      const hostTag = hm.hostKey ? `（宿主档案 ${hm.hostKey}）` : '';
      if (hm.detached && hm.hasProfile) {
        memoryNote.textContent = `📌 当前已取消绑定宿主${hostTag}，已完整保存全部 ${hm.rememberedCount} 项配置（壁纸/配色/预设/字体/实验室/Epoch 6–12/桌宠状态；重新绑定同一宿主即可一键无损恢复）。`;
      } else if (hm.hasProfile) {
        memoryNote.textContent = `💾 已按宿主身份保存完整配置记忆${hostTag}（${hm.rememberedCount} 项配置，解绑后重新绑定同一宿主免重配）。`;
      } else {
        memoryNote.textContent = '取消绑定并还原宿主时，会自动按宿主保存当前全部配置（壁纸、配色、预设、字体、翻译、实验室、桌宠与输入框位置等细节，重新绑定同一宿主时自动恢复）。';
      }
    }

    renderPreview(data);
    renderWorkspacePresets(data);
    renderFirstRunModeModal(data);
    renderEpoch4System(data);
    renderEpoch5System(data);
    renderScheduledTasks(data);
    renderForkTree(data);
    renderGitCheckpoints(data);
    renderOnboardingCard(data.onboarding);
  }

  function renderWorkspacePresets(data) {
    const presets = Array.isArray(data?.workspacePresets) ? data.workspacePresets : [];
    const s = data?.skin?.settings || {};
    const activeId = String(s.activeWorkspacePreset || data?.hub?.activeWorkspacePreset || '');
    const activeObj = presets.find((p) => p.id === activeId);
    const hasSnapshot = Boolean(data?.hub?.prePresetSnapshot);

    if ($('preset-active-badge')) {
      $('preset-active-badge').textContent = activeObj ? activeObj.name : '自定义配置';
    }
    if ($('preset-fork-tree-count')) {
      const activeBranches = Number(data?.forkTree?.activeCount || 0);
      $('preset-fork-tree-count').textContent = `${activeBranches} 条活跃分支`;
    }
    if ($('preset-checkpoint-count')) {
      const cpCount = Number(data?.gitCheckpoints?.totalCount || 0);
      $('preset-checkpoint-count').textContent = `${cpCount} 个检查点`;
    }
    if ($('preset-restore-btn')) {
      $('preset-restore-btn').hidden = !hasSnapshot;
    }
    if ($('preset-active-note')) {
      $('preset-active-note').textContent = activeObj
        ? `当前启用「${activeObj.name}」· ${activeObj.subtitle}`
        : '选择「Claude Code Desktop」将自动静音壁纸、流光与双桌宠，专注于清晰代码对话；退出预设可随时无损还原原开关。';
    }
    if ($('preset-quick-statusline-toggle')) $('preset-quick-statusline-toggle').checked = Boolean(s.proStatuslineEnabled);
    if ($('preset-quick-palette-toggle')) $('preset-quick-palette-toggle').checked = Boolean(s.commandPaletteEnabled);
    if ($('preset-quick-fork-toggle')) $('preset-quick-fork-toggle').checked = Boolean(s.forkChatEnabled);
    if ($('preset-quick-compact-toggle')) $('preset-quick-compact-toggle').checked = Boolean(s.enhancedCompactEnabled);
    if ($('preset-quick-periodic-toggle')) $('preset-quick-periodic-toggle').checked = Boolean(s.periodicTableModelPickerEnabled);

    const grid = $('workspace-presets-grid');
    if (!grid) return;
    const sig = JSON.stringify({ activeId, ids: presets.map((p) => p.id) });
    if (sig === lastWorkspacePresetsSig) return;
    lastWorkspacePresetsSig = sig;
    grid.innerHTML = '';

    for (const p of presets) {
      const card = document.createElement('div');
      card.className = 'preset-showcase-card' + (activeId === p.id ? ' active' : '');
      card.dataset.workspacePresetCard = p.id;

      const head = document.createElement('div');
      head.className = 'row-between';
      const titleWrap = document.createElement('div');
      const strong = document.createElement('strong');
      strong.style.fontSize = '13px';
      strong.textContent = p.name;
      titleWrap.appendChild(strong);
      const badge = document.createElement('span');
      badge.className = 'badge' + (p.track === 'pro' ? ' gif' : '');
      badge.textContent = activeId === p.id ? '当前生效' : (p.badge || (p.track === 'pro' ? '工程' : '创意'));
      head.append(titleWrap, badge);

      const sub = document.createElement('p');
      sub.className = 'hint';
      sub.style.margin = '0';
      sub.textContent = p.subtitle;

      const swatches = document.createElement('div');
      swatches.className = 'preset-dual-swatch';
      for (const [label, sw] of [['☀ 浅色', p.swatches?.light], ['🌙 深色', p.swatches?.dark]]) {
        const strip = document.createElement('div');
        strip.className = 'preset-swatch-strip';
        strip.style.background = sw?.bg || '#1f1e1d';
        strip.style.color = sw?.ink || '#eceae4';
        const lbl = document.createElement('span');
        lbl.textContent = label;
        const dots = document.createElement('span');
        dots.className = 'preset-swatch-dots';
        for (const c of [sw?.sidebar, sw?.card, sw?.accent]) {
          const d = document.createElement('span');
          d.className = 'preset-swatch-dot';
          d.style.background = c || '#888';
          dots.appendChild(d);
        }
        strip.append(lbl, dots);
        swatches.appendChild(strip);
      }

      const ul = document.createElement('ul');
      ul.className = 'preset-highlights';
      for (const h of p.highlights || []) {
        const li = document.createElement('li');
        li.textContent = h;
        ul.appendChild(li);
      }

      const foot = document.createElement('div');
      foot.className = 'row-between';
      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = activeId === p.id ? 'btn-sm' : 'btn-primary';
      applyBtn.dataset.applyWorkspacePreset = p.id;
      applyBtn.textContent = activeId === p.id ? '✓ 已应用（点击重刷）' : `⚡ 一键应用 ${p.name}`;
      applyBtn.onclick = async () => {
        const res = await api.applyWorkspacePreset(p.id, { switchTrack: true });
        if (res) applyState(res);
        toast(`已应用界面预设：${p.name}`);
      };
      foot.appendChild(applyBtn);

      card.append(head, sub, swatches, ul, foot);
      grid.appendChild(card);
    }
  }

  function renderFirstRunModeModal(data) {
    const modal = $('first-run-mode-modal');
    if (!modal) return;
    const chosen = data?.hub?.firstRunModeChosen !== false;
    modal.hidden = chosen;
  }

  function renderEpoch4System(data) {
    const mcp = data.epoch4?.mcp;
    if (mcp) {
      if ($('mcp-status-badge')) {
        $('mcp-status-badge').textContent = mcp.registered && mcp.skillInstalled
          ? '已注册 · Skill 就绪'
          : mcp.registered
            ? '已注册 MCP'
            : '未注册';
      }
      if ($('mcp-config-path')) {
        $('mcp-config-path').textContent = mcp.mcpConfigPath || '~/.gemini/antigravity/mcp_config.json';
      }
    }
    const asar = data.asarStatus || data.epoch4?.asar;
    if (asar) {
      const host = asar.host || {};
      const startup = asar.startup || {};
      if ($('asar-status-badge')) {
        if (!host.found) {
          $('asar-status-badge').textContent = '纯 CDP（未发现 ASAR）';
        } else if (host.integrity?.blocked) {
          $('asar-status-badge').textContent = '完整性锁已拦截';
        } else if (host.patched && startup.patched) {
          $('asar-status-badge').textContent = '双补丁已激活';
        } else if (host.patched) {
          $('asar-status-badge').textContent = '主进程引导已激活';
        } else if (startup.patched) {
          $('asar-status-badge').textContent = '0ms 首帧已激活';
        } else {
          $('asar-status-badge').textContent = '纯 CDP 零侵入';
        }
      }
      if ($('asar-target-path')) {
        $('asar-target-path').textContent = host.found ? host.asarPath : '未检测到本地 Antigravity resources/app.asar';
      }
      if ($('asar-integrity-note')) {
        if (!host.found) {
          $('asar-integrity-note').textContent = '当前工作机未检测到本地 Antigravity 安装目录，将继续以纯 CDP 模式无损运行。';
        } else if (host.integrity?.blocked) {
          $('asar-integrity-note').textContent = '⚠ 检测到宿主开启了 Electron ASAR 完整性校验锁，直接写入将闪退，本工具已自动禁止写入。';
        } else {
          const thirdParty = [
            host.hasLocalization ? '汉化补丁' : '',
            host.hasMemeRenderer ? '表情包渲染' : '',
          ].filter(Boolean).join('、');
          $('asar-integrity-note').textContent = thirdParty
            ? `已通过完整性安全预检 · 检测到第三方共存补丁：${thirdParty}（增量写入/还原均完整保留）`
            : '已通过完整性安全预检 · 修改前强制弹窗确认并保留 app.asar.bak。';
        }
      }
      const perf = asar.perf || {};
      const pp = perf.patches || {};
      if (!perfAsarBoxesInitialized) {
        perfAsarBoxesInitialized = true;
        if ($('asar-perf-coldboot')) $('asar-perf-coldboot').checked = Boolean(pp.coldBootCache);
        if ($('asar-perf-preexec')) $('asar-perf-preexec').checked = Boolean(pp.preExecScheduler);
        if ($('asar-perf-guardian')) $('asar-perf-guardian').checked = Boolean(pp.updateGuardian);
      }
      if ($('asar-perf-status-note')) {
        if (!perf.found) {
          $('asar-perf-status-note').textContent = '未检测到本地 app.asar，将继续使用纯 CDP 模式。';
        } else if (perf.driftDetected) {
          $('asar-perf-status-note').textContent = '⚠ 更新守护检测到宿主 ASAR 已变化/漂移，建议核验并重新应用或还原。';
        } else if (perf.anyPatched) {
          const activeLabels = [
            pp.coldBootCache ? '冷启动缓存' : '',
            pp.preExecScheduler ? 'JS 预执行调度' : '',
            pp.updateGuardian ? '更新守护' : '',
          ].filter(Boolean).join(' + ');
          $('asar-perf-status-note').textContent = `已激活高级性能补丁：${activeLabels}`;
        } else {
          $('asar-perf-status-note').textContent = '当前未写入高级性能补丁，保持纯 CDP 零侵入。';
        }
      }
    }
  }

  function renderEpoch5System(data) {
    const mobile = data.epoch5?.mobile;
    if (mobile) {
      const bridge = mobile.bridge || {};
      const relay = mobile.relay || {};
      const devices = Array.isArray(mobile.devices) ? mobile.devices : [];
      const pairCodes = Array.isArray(mobile.activePairCodes) ? mobile.activePairCodes : [];

      if ($('mobile-status-badge')) {
        if (!bridge.enabled) {
          $('mobile-status-badge').textContent = '默认关闭';
        } else if (bridge.mode === 'port-conflict') {
          $('mobile-status-badge').textContent = '端口冲突';
        } else if (bridge.active) {
          $('mobile-status-badge').textContent = bridge.lanEnabled ? `局域网运行中 :${bridge.effectivePort}` : `本机回环 :${bridge.effectivePort}`;
        } else {
          $('mobile-status-badge').textContent = '启动中';
        }
      }
      if ($('mobile-bridge-enabled')) $('mobile-bridge-enabled').checked = Boolean(bridge.enabled);
      if ($('mobile-bridge-lan')) $('mobile-bridge-lan').checked = Boolean(bridge.lanEnabled);
      const caps = bridge.capabilities || data.hub || {};
      if ($('mobile-cap-sync-readonly')) $('mobile-cap-sync-readonly').checked = Boolean(caps.mobileSyncReadOnly);
      if ($('mobile-cap-bidir-chat')) $('mobile-cap-bidir-chat').checked = Boolean(caps.mobileBidirectionalChat);
      if ($('mobile-cap-remote-ctrl')) $('mobile-cap-remote-ctrl').checked = Boolean(caps.mobileRemoteControl);
      if ($('mobile-cap-reverse-tunnel')) $('mobile-cap-reverse-tunnel').checked = Boolean(caps.mobileReverseTunnel);
      if ($('mobile-bridge-port') && document.activeElement !== $('mobile-bridge-port')) {
        $('mobile-bridge-port').value = bridge.port || 28016;
      }
      if ($('mobile-bridge-urls')) {
        if (!bridge.enabled) {
          $('mobile-bridge-urls').textContent = '默认关闭 · 零端口监听';
        } else if (bridge.error) {
          $('mobile-bridge-urls').textContent = bridge.error;
        } else if (bridge.active) {
          const urls = bridge.lanEnabled && bridge.lanUrls?.length
            ? bridge.lanUrls.join(' · ')
            : `http://127.0.0.1:${bridge.effectivePort}`;
          $('mobile-bridge-urls').textContent = urls;
        } else {
          $('mobile-bridge-urls').textContent = '未监听';
        }
      }

      const latestPair = pairCodes.length ? pairCodes[pairCodes.length - 1] : null;
      if ($('mobile-pair-code')) {
        $('mobile-pair-code').textContent = latestPair?.code || '------';
      }
      if ($('mobile-pair-expiry')) {
        if (latestPair?.expiresAt) {
          const remSec = Math.max(0, Math.round((latestPair.expiresAt - Date.now()) / 1000));
          $('mobile-pair-expiry').textContent = `一次性配对码有效（剩余约 ${Math.floor(remSec / 60)}分${remSec % 60}秒 · 输错 5 次锁定）`;
        } else {
          $('mobile-pair-expiry').textContent = '点击右侧按钮签发一次性配对码（有效期 5 分钟，连续输错 5 次自动锁定）';
        }
      }

      if ($('mobile-devices-summary')) {
        $('mobile-devices-summary').textContent = `已配对设备 (${devices.length})`;
      }
      if ($('mobile-revoke-all-btn')) {
        $('mobile-revoke-all-btn').disabled = devices.length === 0;
      }
      const listEl = $('mobile-devices-list');
      if (listEl) {
        listEl.innerHTML = '';
        if (!devices.length) {
          const empty = document.createElement('span');
          empty.className = 'hint';
          empty.textContent = '暂无已配对移动设备';
          listEl.append(empty);
        } else {
          for (const dev of devices) {
            const row = document.createElement('div');
            row.className = 'mobile-device-row';
            const meta = document.createElement('span');
            meta.textContent = `${dev.deviceName || dev.deviceId} (${dev.role === 'admin' ? '管理员' : '成员'}) · ${dev.remoteAddress || 'loopback'}`;
            const revBtn = document.createElement('button');
            revBtn.type = 'button';
            revBtn.className = 'btn-sm';
            revBtn.textContent = '吊销';
            revBtn.onclick = async () => {
              const next = await api.revokeMobileDevice(dev.deviceId, false);
              if (next) applyState(next);
              toast(`已吊销设备：${dev.deviceName || dev.deviceId}`);
            };
            row.append(meta, revBtn);
            listEl.append(row);
          }
        }
      }

      if ($('mobile-relay-host') && document.activeElement !== $('mobile-relay-host')) {
        $('mobile-relay-host').value = relay.host || '';
      }
      if ($('mobile-relay-user') && document.activeElement !== $('mobile-relay-user')) {
        $('mobile-relay-user').value = relay.username || 'ubuntu';
      }
      if ($('mobile-relay-port') && document.activeElement !== $('mobile-relay-port')) {
        $('mobile-relay-port').value = relay.port || 22;
      }
      if ($('mobile-relay-remote-port') && document.activeElement !== $('mobile-relay-remote-port')) {
        $('mobile-relay-remote-port').value = relay.remotePort || 28016;
      }
      if ($('mobile-relay-fingerprint') && document.activeElement !== $('mobile-relay-fingerprint')) {
        $('mobile-relay-fingerprint').value = relay.hostFingerprint || '';
      }
      const tunnel = relay.tunnel || {};
      if ($('mobile-relay-tunnel-badge')) {
        const tLabels = {
          connected: '隧道已连接',
          connecting: '握手中…',
          reconnecting: `重连中 (${tunnel.reconnectAttempts || 0})`,
          error: '连接异常',
          stopped: '未连接',
        };
        $('mobile-relay-tunnel-badge').textContent = tLabels[tunnel.state] || '未连接';
        $('mobile-relay-tunnel-badge').className = 'badge' + (tunnel.state === 'connected' ? ' vid' : '');
      }
      if ($('mobile-relay-tunnel-note')) {
        if (tunnel.error) {
          $('mobile-relay-tunnel-note').textContent = tunnel.error;
        } else if (tunnel.state === 'connected') {
          $('mobile-relay-tunnel-note').textContent = `SSH 反向穿透运行中 · 已验证指纹：${relay.hostFingerprint || 'known_hosts'}`;
        } else if (relay.hostFingerprint && relay.hasKnownHost) {
          $('mobile-relay-tunnel-note').textContent = `已信任主机指纹 (${relay.hostFingerprint})，点击「核验指纹并连接隧道」可启动 ssh -R。`;
        } else {
          $('mobile-relay-tunnel-note').textContent = 'SSH 隧道未启动；连接前强制弹窗核验远程主机 SHA256 指纹（StrictHostKeyChecking=yes）。';
        }
      }
      if ($('mobile-relay-pubkey')) {
        $('mobile-relay-pubkey').textContent = relay.publicKey || '尚未生成 Ed25519 密钥对（私钥仅保存在本机 0600 文件，绝不显示）';
      }
    }

    const updater = data.epoch5?.updater;
    if (updater) {
      if ($('updater-status-badge')) {
        const badgeLabels = {
          idle: '手动触发',
          checking: '检查中…',
          'up-to-date': '已是最新',
          'update-available': '有新版本',
          done: '更新完成',
          error: '检查异常',
        };
        $('updater-status-badge').textContent = badgeLabels[updater.state] || '手动触发';
      }
      if ($('updater-current-ver')) $('updater-current-ver').textContent = `v${updater.currentVersion || '0.7.2'}`;
      if ($('updater-latest-ver')) $('updater-latest-ver').textContent = updater.latestVersion ? `v${updater.latestVersion}` : '待检查';
      if ($('updater-source-label')) $('updater-source-label').textContent = updater.sourceLabel || '—';
      if ($('updater-message')) $('updater-message').textContent = updater.message || '';
    }
  }

  function renderScheduledTasks(data) {
    const sched = data?.scheduledTasks;
    if (!sched) return;
    const badge = $('sched-tasks-badge');
    if (badge) {
      const pauseNote = sched.pausedCount > 0 ? ' · 宿主离线暂停' : '';
      badge.textContent = `${sched.enabledCount || 0} / ${sched.totalCount || 0} 启用${pauseNote}`;
      badge.className = 'badge' + (sched.enabledCount > 0 && sched.pausedCount === 0 ? ' vid' : '');
    }
    const listEl = $('sched-tasks-list');
    if (!listEl) return;
    const tasks = Array.isArray(sched.tasks) ? sched.tasks : [];
    const sig = JSON.stringify(tasks.map((t) => [t.id, t.name, t.prompt, t.mode, t.intervalMinutes, t.cronExpr, t.enabled, t.lastStatus, t.pausedByOffline, t.runCount]));
    if (sig === lastSchedTasksSig) return;
    lastSchedTasksSig = sig;

    listEl.textContent = '';
    if (!tasks.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.style.marginTop = '8px';
      empty.textContent = '暂无定时任务；添加后仅在启用至少 1 个任务且宿主在线时自动投递。';
      listEl.appendChild(empty);
      return;
    }

    for (const task of tasks) {
      const card = document.createElement('div');
      card.className = 'sched-task-item';
      card.dataset.taskId = task.id;

      const head = document.createElement('div');
      head.className = 'sched-task-head';

      const title = document.createElement('span');
      title.className = 'sched-task-title';
      title.textContent = task.name || '定时任务';

      const ctrlRow = document.createElement('div');
      ctrlRow.className = 'row';
      ctrlRow.style.gap = '6px';

      const swWrap = document.createElement('label');
      swWrap.className = 'toggle compact';
      swWrap.style.margin = '0';
      const swTxt = document.createElement('span');
      swTxt.textContent = task.enabled ? '启用' : '停用';
      const sw = document.createElement('input');
      sw.type = 'checkbox';
      sw.checked = Boolean(task.enabled);
      sw.onchange = async (e) => {
        const res = await api.toggleScheduledTask(task.id, e.target.checked);
        if (res) applyState(res);
        toast(e.target.checked ? `已启用定时任务「${task.name}」` : `已停用定时任务「${task.name}」`);
      };
      swWrap.append(swTxt, sw);

      const runBtn = document.createElement('button');
      runBtn.type = 'button';
      runBtn.className = 'btn-sm';
      runBtn.textContent = '▶ 立即执行';
      runBtn.onclick = async () => {
        const res = await api.runScheduledTaskNow(task.id);
        if (res) applyState(res);
        const r = res?.schedResult;
        toast(r?.ok ? `已投递定时任务「${task.name}」` : (r?.error || '投递失败'));
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-sm';
      delBtn.textContent = '删除';
      delBtn.onclick = async () => {
        const res = await api.deleteScheduledTask(task.id);
        if (res) applyState(res);
        toast(`已删除定时任务「${task.name}」`);
      };

      ctrlRow.append(swWrap, runBtn, delBtn);
      head.append(title, ctrlRow);

      const promptEl = document.createElement('div');
      promptEl.className = 'sched-task-prompt';
      promptEl.textContent = task.prompt || '';

      const metaEl = document.createElement('div');
      metaEl.className = 'sched-task-meta';
      const cycleText = task.mode === 'cron' ? `Cron: ${task.cronExpr}` : `每 ${task.intervalMinutes} 分钟`;
      const stateText = task.pausedByOffline
        ? '状态：宿主未连接（已暂停）'
        : `状态：${task.lastStatus || (task.enabled ? '待触发' : '已停用')}`;
      const countText = `已执行 ${task.runCount || 0} 次`;
      for (const piece of [cycleText, stateText, countText]) {
        const sp = document.createElement('span');
        sp.textContent = piece;
        metaEl.appendChild(sp);
      }

      card.append(head, promptEl, metaEl);
      listEl.appendChild(card);
    }
  }

  function renderForkTree(data) {
    const ft = data?.forkTree;
    if (!ft) return;
    const badge = $('fork-tree-badge');
    if (badge) {
      const wtNote = ft.worktreeCount > 0 ? ` · ${ft.worktreeCount} Worktree` : '';
      badge.textContent = `${ft.activeCount || 0} 活跃 / ${ft.totalCount || 0} 总计${wtNote}`;
      badge.className = 'badge' + (ft.activeCount > 0 ? ' vid' : '');
    }
    const listEl = $('fork-tree-list');
    if (!listEl) return;
    const nodes = Array.isArray(ft.nodes) ? ft.nodes : [];
    const sig = JSON.stringify(nodes.map((n) => [
      n.id, n.parentNodeId, n.label, n.strategy, n.source,
      n.turnIndex, n.totalTurns, n.branchName, n.worktreePath,
      n.worktreeExists, n.status, n.savedPercent, n.estimatedTokens,
    ]));
    if (sig === lastForkTreeSig) return;
    lastForkTreeSig = sig;

    const diffBox = $('fork-tree-diff-box');
    listEl.textContent = '';
    if (!nodes.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = '暂无分叉记录；可在上方选择策略点击「立即分叉当前对话」，或在宿主回答旁点击「🌿 分叉至此」。';
      listEl.appendChild(empty);
      if (diffBox) {
        diffBox.hidden = true;
        diffBox.textContent = '';
        delete diffBox.dataset.nodeId;
      }
      return;
    }

    const flatRows = [];
    const visited = new Set();
    function walkRoots(items, depth) {
      if (!Array.isArray(items)) return;
      for (const item of items) {
        if (!item || visited.has(item.id)) continue;
        visited.add(item.id);
        flatRows.push({ node: item, depth });
        if (Array.isArray(item.children) && item.children.length) {
          walkRoots(item.children, depth + 1);
        }
      }
    }
    walkRoots(ft.roots, 0);
    for (const item of nodes) {
      if (!visited.has(item.id)) {
        visited.add(item.id);
        flatRows.push({ node: item, depth: 0 });
      }
    }

    const strategyLabels = {
      verbatim: '原样继承',
      'compact-checkpoint': '省流检查点',
      worktree: 'Git Worktree',
    };

    for (const { node, depth } of flatRows) {
      const card = document.createElement('div');
      card.className = 'fork-tree-node' + (node.status === 'archived' ? ' is-archived' : '');
      card.dataset.forkNodeId = node.id;
      if (depth > 0) {
        card.style.marginLeft = Math.min(depth, 4) * 18 + 'px';
      }

      const head = document.createElement('div');
      head.className = 'fork-tree-node-head';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'fork-tree-node-title';
      titleWrap.textContent = `${depth > 0 ? '↳ ' : '🌿 '}${node.label || '分支会话'}`;

      const badgeRow = document.createElement('div');
      badgeRow.className = 'row';
      badgeRow.style.gap = '6px';

      const stratBadge = document.createElement('span');
      stratBadge.className = 'badge' + (node.strategy === 'worktree' ? ' vid' : '');
      const saveTag = node.savedPercent > 0 ? ` -${node.savedPercent}%` : '';
      stratBadge.textContent = (strategyLabels[node.strategy] || node.strategy || '原样继承') + saveTag;
      badgeRow.appendChild(stratBadge);

      if (node.status === 'archived') {
        const archBadge = document.createElement('span');
        archBadge.className = 'badge';
        archBadge.textContent = '已归档';
        badgeRow.appendChild(archBadge);
      }

      head.append(titleWrap, badgeRow);

      const metaEl = document.createElement('div');
      metaEl.className = 'fork-tree-meta';
      const parts = [
        node.source === 'transcript' ? 'Transcript 无损' : 'DOM 回退',
        `第 ${node.turnIndex || 0}/${node.totalTurns || 0} 轮`,
        `~${node.estimatedTokens || 0} tokens`,
      ];
      if (node.branchName) parts.push(`分支 ${node.branchName}`);
      if (Array.isArray(node.touchedFiles) && node.touchedFiles.length) {
        parts.push(`关联 ${node.touchedFiles.length} 个文件`);
      }
      metaEl.textContent = parts.join(' · ');

      const actions = document.createElement('div');
      actions.className = 'fork-tree-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn-sm';
      copyBtn.textContent = '📋 复制';
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard?.writeText(node.seedPrompt || '');
          toast(`已复制分支「${node.label}」上下文`);
        } catch {
          toast('剪贴板写入失败');
        }
      };

      const reseedBtn = document.createElement('button');
      reseedBtn.type = 'button';
      reseedBtn.className = 'btn-sm';
      reseedBtn.textContent = '♻ 重新填入';
      reseedBtn.onclick = async () => {
        const res = await api.reseedForkNode(node.id);
        if (res) applyState(res);
        const r = res?.forkTreeResult;
        if (r?.ok) {
          toast(r.method === 'host'
            ? `已重新注入分支「${node.label}」到宿主新对话`
            : `宿主离线，已将「${node.label}」复制到剪贴板`);
        } else {
          toast(r?.error || '重新填入失败');
        }
      };

      actions.append(copyBtn, reseedBtn);

      if (node.worktreePath && node.worktreeExists) {
        const diffBtn = document.createElement('button');
        diffBtn.type = 'button';
        diffBtn.className = 'btn-sm';
        diffBtn.textContent = '🔍 查看 Diff';
        diffBtn.onclick = async () => {
          const res = await api.previewForkDiff(node.id);
          if (res) applyState(res);
          const r = res?.forkTreeResult;
          if (r?.ok && diffBox) {
            diffBox.dataset.nodeId = node.id;
            diffBox.textContent = `[${r.branchName || node.branchName}] ${r.worktreePath}\n${r.statusShort}\n\n${r.diffStat}`;
            diffBox.hidden = false;
            toast(`已加载「${node.label}」只读 Diff 预览`);
          } else {
            toast(r?.error || '查看 Diff 失败');
          }
        };

        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'btn-sm';
        openBtn.textContent = '📁 打开目录';
        openBtn.onclick = async () => {
          const res = await api.openForkWorktree(node.id);
          if (res) applyState(res);
          toast(res?.forkTreeResult?.ok ? `已打开目录：${node.worktreePath}` : (res?.forkTreeResult?.error || '打开目录失败'));
        };

        const cleanBtn = document.createElement('button');
        cleanBtn.type = 'button';
        cleanBtn.className = 'btn-sm';
        cleanBtn.textContent = '🧹 清理 Worktree';
        cleanBtn.onclick = async () => {
          const res = await api.cleanupForkWorktree(node.id, {});
          if (res) applyState(res);
          if (res?.forkTreeResult?.ok && diffBox && diffBox.dataset.nodeId === node.id) {
            diffBox.hidden = true;
            diffBox.textContent = '';
            delete diffBox.dataset.nodeId;
          }
          toast(res?.forkTreeResult?.ok ? `已归档并清理 Worktree：${node.branchName || node.label}` : (res?.forkTreeResult?.error || '清理失败'));
        };

        actions.append(diffBtn, openBtn, cleanBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-sm';
      delBtn.textContent = '🗑 删除';
      delBtn.onclick = async () => {
        const res = await api.deleteForkNode(node.id);
        if (res) applyState(res);
        if (res?.forkTreeResult?.ok && diffBox && diffBox.dataset.nodeId === node.id) {
          diffBox.hidden = true;
          diffBox.textContent = '';
          delete diffBox.dataset.nodeId;
        }
        toast(res?.forkTreeResult?.ok ? `已删除分支记录「${node.label}」` : (res?.forkTreeResult?.error || '删除失败'));
      };

      actions.appendChild(delBtn);
      card.append(head, metaEl, actions);
      listEl.appendChild(card);
    }
  }

  function renderGitCheckpoints(data) {
    const gitSt = data?.workspaceGit;
    const cpSnap = data?.gitCheckpoints;
    const gitBadge = $('checkpoint-git-badge');
    if (gitBadge) {
      if (gitSt?.isGitRepo) {
        const dirty = Number(gitSt.dirtyCount || 0);
        gitBadge.textContent = `🌿 ${gitSt.branchName || 'HEAD'}${dirty > 0 ? ` · ● ${dirty}` : ' · ✓ 干净'}`;
        gitBadge.className = 'badge' + (dirty > 0 ? ' vid' : '');
      } else {
        gitBadge.textContent = '非 Git 目录';
        gitBadge.className = 'badge';
      }
    }
    const countBadge = $('checkpoint-count-badge');
    if (countBadge) {
      const total = Number(cpSnap?.totalCount || 0);
      countBadge.textContent = `${total} 个检查点`;
      countBadge.className = 'badge' + (total > 0 ? ' vid' : '');
    }

    const listEl = $('checkpoint-list');
    if (!listEl || !cpSnap) return;
    const cps = Array.isArray(cpSnap.checkpoints) ? cpSnap.checkpoints : [];
    const sig = JSON.stringify(cps.map((c) => [c.id, c.label, c.branchName, c.commitHash, c.dirtyCount, c.autoGuard, (c.changedFiles || []).length]));
    if (sig === lastCheckpointsSig) return;
    lastCheckpointsSig = sig;

    const diffBox = $('checkpoint-diff-box');
    listEl.textContent = '';
    if (!cps.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = '暂无 Git 检查点；点击上方「立即创建 Git 检查点」或开启每轮自动快照即可零污染记录工作区状态。';
      listEl.appendChild(empty);
      if (diffBox) {
        diffBox.hidden = true;
        diffBox.textContent = '';
        delete diffBox.dataset.checkpointId;
      }
      return;
    }

    for (const cp of cps) {
      const card = document.createElement('div');
      card.className = 'fork-tree-node';
      card.dataset.checkpointId = cp.id;

      const head = document.createElement('div');
      head.className = 'fork-tree-node-head';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'fork-tree-node-title';
      titleWrap.textContent = `${cp.autoGuard ? '🤖 ' : '📸 '}${cp.label || cp.id}`;

      const badgeRow = document.createElement('div');
      badgeRow.className = 'row';
      badgeRow.style.gap = '6px';

      const hashBadge = document.createElement('span');
      hashBadge.className = 'badge';
      hashBadge.textContent = (cp.commitHash || '').slice(0, 7) || 'ref';
      badgeRow.appendChild(hashBadge);

      if (cp.autoGuard) {
        const autoBadge = document.createElement('span');
        autoBadge.className = 'badge vid';
        autoBadge.textContent = '自动守护';
        badgeRow.appendChild(autoBadge);
      }
      head.append(titleWrap, badgeRow);

      const metaEl = document.createElement('div');
      metaEl.className = 'fork-tree-meta';
      const filesCount = Array.isArray(cp.changedFiles) ? cp.changedFiles.length : 0;
      const metaParts = [
        cp.branchName ? `分支 ${cp.branchName}` : 'Git',
        `相对 HEAD ${filesCount} 个变更文件`,
      ];
      if (cp.turnIndex > 0) metaParts.push(`第 ${cp.turnIndex} 轮`);
      metaEl.textContent = metaParts.join(' · ');

      const actions = document.createElement('div');
      actions.className = 'fork-tree-actions';

      const diffBtn = document.createElement('button');
      diffBtn.type = 'button';
      diffBtn.className = 'btn-sm';
      diffBtn.textContent = '🔍 查看 Diff';
      diffBtn.onclick = async () => {
        const res = await api.previewGitCheckpointDiff(cp.id);
        if (res) applyState(res);
        const r = res?.checkpointResult;
        if (r?.ok && diffBox) {
          diffBox.dataset.checkpointId = cp.id;
          diffBox.textContent = `[检查点 ${r.label} · ${r.commitHash} · ${r.branchName}]\n--- 相对 HEAD ---\n${r.vsBaseStat}\n\n--- 相对当前工作区 ---\n${r.vsCurrentStat}\n\n${r.vsCurrentDiff}`;
          diffBox.hidden = false;
          toast(`已加载检查点「${cp.label}」Diff`);
        } else {
          toast(r?.error || '生成检查点 Diff 失败');
        }
      };

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'btn-sm';
      restoreBtn.textContent = '⏪ 安全回滚';
      restoreBtn.onclick = async () => {
        const res = await api.restoreGitCheckpoint(cp.id, { createBackup: true });
        if (res) applyState(res);
        const r = res?.checkpointResult;
        if (r?.ok) {
          toast(`已安全回滚至「${cp.label}」（回滚前已自动创建保护备份）`);
        } else {
          toast(r?.error || '回滚检查点失败');
        }
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-sm';
      delBtn.textContent = '🗑 删除';
      delBtn.onclick = async () => {
        const res = await api.deleteGitCheckpoint(cp.id);
        if (res) applyState(res);
        if (res?.checkpointResult?.ok && diffBox && diffBox.dataset.checkpointId === cp.id) {
          diffBox.hidden = true;
          diffBox.textContent = '';
          delete diffBox.dataset.checkpointId;
        }
        toast(res?.checkpointResult?.ok ? `已删除检查点「${cp.label}」` : (res?.checkpointResult?.error || '删除检查点失败'));
      };

      actions.append(diffBtn, restoreBtn, delBtn);

      if (filesCount > 0) {
        const filesEl = document.createElement('div');
        filesEl.className = 'checkpoint-files-line';
        const preview = cp.changedFiles.slice(0, 5).map((f) => `${f.status} ${f.path}`).join(' | ');
        filesEl.textContent = filesCount > 5 ? `${preview} (+${filesCount - 5})` : preview;
        card.append(head, metaEl, filesEl, actions);
      } else {
        card.append(head, metaEl, actions);
      }

      listEl.appendChild(card);
    }
  }

  function saveSkinDebounced(patch) {
    clearTimeout(saveDebounce);
    saveDebounce = setTimeout(async () => {
      const next = await api.saveSkin(patch);
      applyState(next);
      toast('已实时同步');
    }, 90);
  }

  // Navigation tabs
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.onclick = () => {
      setTab(btn.dataset.tab);
      api.setTab(btn.dataset.tab);
    };
  });

  // Preview mode & theme controls
  document.querySelectorAll('[data-preview-theme]').forEach((b) => {
    b.onclick = () => {
      previewTheme = b.dataset.previewTheme;
      document.querySelectorAll('[data-preview-theme]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      if (state) renderPreview(state);
    };
  });
  document.querySelectorAll('[data-preview-view]').forEach((b) => {
    b.onclick = () => {
      previewView = b.dataset.previewView;
      document.querySelectorAll('[data-preview-view]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      if (state) renderPreview(state);
    };
  });

  async function handleMasterSkinToggle(checked) {
    const next = await api.saveSkin({ enabled: checked });
    applyState(next);
    if (next?.hostMemoryResult?.action === 'auto-restore' && next.hostMemoryResult.restoredCount > 0) {
      toast(`已重新绑定宿主并恢复 ${next.hostMemoryResult.restoredCount} 项功能配置`);
    }
  }

  // Quick switches & Hub dual theme / dual-track mode / nav compact controls
  if ($('hub-mode-pro-btn')) {
    $('hub-mode-pro-btn').onclick = async () => {
      const next = await api.chooseProfileMode('pro', { fromFirstRun: false });
      if (next) applyState(next);
      if (next?.hub?.activeTab && next.hub.activeTab !== activeTab) setTab(next.hub.activeTab);
      toast('⚡ 已切换至「专注工程模式」');
    };
  }
  if ($('hub-mode-dream-btn')) {
    $('hub-mode-dream-btn').onclick = async () => {
      const next = await api.chooseProfileMode('dream', { fromFirstRun: false });
      if (next) applyState(next);
      toast('✦ 已切换至「星梦二次元模式」');
    };
  }
  if ($('first-run-choose-pro')) {
    $('first-run-choose-pro').onclick = async () => {
      const next = await api.chooseProfileMode('pro', { fromFirstRun: true });
      if (next) applyState(next);
      setTab(next?.hub?.activeTab || 'presets');
      toast('⚡ 已选择专注工程模式并自动配置 Claude Code Desktop 预设');
    };
  }
  if ($('first-run-choose-dream')) {
    $('first-run-choose-dream').onclick = async () => {
      const next = await api.chooseProfileMode('dream', { fromFirstRun: true });
      if (next) applyState(next);
      setTab(next?.hub?.activeTab || 'wallpaper');
      toast('✦ 欢迎开启星梦二次元模式');
    };
  }
  if ($('preset-restore-btn')) {
    $('preset-restore-btn').onclick = async () => {
      const next = await api.restoreWorkspacePreset();
      if (next) applyState(next);
      toast('↩ 已无损恢复进入预设前的装饰开关');
    };
  }
  if ($('preset-quick-statusline-toggle')) {
    $('preset-quick-statusline-toggle').onchange = async (e) => {
      const next = await api.saveSkin({ proStatuslineEnabled: e.target.checked });
      if (next) applyState(next);
    };
  }
  if ($('preset-quick-palette-toggle')) {
    $('preset-quick-palette-toggle').onchange = async (e) => {
      const next = await api.saveSkin({ commandPaletteEnabled: e.target.checked });
      if (next) applyState(next);
    };
  }
  if ($('preset-quick-fork-toggle')) {
    $('preset-quick-fork-toggle').onchange = async (e) => {
      const next = await api.saveSkin({ forkChatEnabled: e.target.checked });
      if (next) applyState(next);
    };
  }
  if ($('preset-quick-compact-toggle')) {
    $('preset-quick-compact-toggle').onchange = async (e) => {
      const next = await api.saveSkin({ enhancedCompactEnabled: e.target.checked });
      if (next) applyState(next);
    };
  }
  if ($('preset-quick-periodic-toggle')) {
    $('preset-quick-periodic-toggle').onchange = async (e) => {
      const next = await api.saveSkin({ periodicTableModelPickerEnabled: e.target.checked });
      if (next) applyState(next);
      toast(e.target.checked ? '已开启 Gemini「元素周期表」长按模型选择器' : '已关闭元素周期表模型选择器');
    };
  }
  if ($('preset-open-enhance-btn')) {
    $('preset-open-enhance-btn').onclick = async () => {
      setTab('enhance');
      await api.setTab('enhance');
    };
  }
  if ($('preset-open-bg-btn')) {
    $('preset-open-bg-btn').onclick = async () => {
      setTab('bettergravity');
      await api.setTab('bettergravity');
    };
  }
  if ($('sys-reopen-mode-chooser')) {
    $('sys-reopen-mode-chooser').onclick = async () => {
      const next = await api.saveHubPrefs({ firstRunModeChosen: false });
      if (next) applyState(next);
    };
  }

  document.querySelectorAll('[data-hub-theme-btn]').forEach((b) => {
    b.onclick = async () => {
      const next = await api.saveHubPrefs({ hubTheme: b.dataset.hubThemeBtn });
      applyState(next);
      toast(b.dataset.hubThemeBtn === 'light' ? '已切换至「晨光晴空」柔光主控台' : '已切换至「星月夜语」深色主控台');
    };
  });
  if ($('nav-compact-toggle')) {
    $('nav-compact-toggle').onclick = async () => {
      const nextCompact = !Boolean(state?.hub?.navCompact);
      const next = await api.saveHubPrefs({ navCompact: nextCompact });
      applyState(next);
      toast(nextCompact ? '已收起次要菜单（精简高频视图）' : '已展开全部 11 项功能菜单');
    };
  }
  $('quick-skin').onchange = (e) => handleMasterSkinToggle(e.target.checked);
  $('quick-cat').onchange = async (e) => applyState(await api.toggleCat(e.target.checked));
  $('quick-hachimi').onchange = async (e) => applyState(await api.toggleHachimi(e.target.checked));
  if ($('quick-glow')) {
    $('quick-glow').onchange = async (e) => {
      applyState(await api.saveLabs({ composerGlowEnabled: e.target.checked }));
      toast(e.target.checked ? '🌈 已开启输入框流光光晕' : '已关闭输入框流光光晕');
    };
  }

  // Tab 1 bindings
  $('skin-enabled').onchange = (e) => handleMasterSkinToggle(e.target.checked);
  $('wallpaper-enabled').onchange = async (e) => applyState(await api.saveSkin({ wallpaperEnabled: e.target.checked }));
  $('include-builtin').onchange = async (e) => applyState(await api.saveSkin({ includeBuiltinInRotation: e.target.checked }));
  $('rotation-enabled').onchange = async (e) => applyState(await api.saveSkin({ rotationEnabled: e.target.checked }));
  $('rotation-interval').onchange = async (e) => applyState(await api.saveSkin({ rotationIntervalMinutes: Number(e.target.value) }));
  $('video-muted').onchange = async (e) => applyState(await api.saveSkin({ videoMuted: e.target.checked }));
  $('video-volume').oninput = (e) => {
    $('video-vol-out').textContent = e.target.value + '%';
    saveSkinDebounced({ videoVolume: Number(e.target.value), videoMuted: Number(e.target.value) === 0 ? true : false });
  };
  $('video-pause-hidden').onchange = async (e) => applyState(await api.saveSkin({ videoPauseWhenHidden: e.target.checked }));
  $('add-path').onclick = async () => {
    const raw = $('wallpaper-path-input').value.trim();
    if (!raw) return;
    const res = await api.importPath(raw);
    $('wallpaper-path-input').value = '';
    applyState(res);
    toast(`已导入 ${res.importResult?.added?.length || 0} 项`);
  };
  $('pick-files').onclick = async () => {
    const res = await api.pickFiles();
    applyState(res);
    if (res.importResult?.added?.length) toast(`已导入 ${res.importResult.added.length} 项`);
  };
  $('pick-folder').onclick = async () => {
    const res = await api.pickFolder();
    applyState(res);
    if (res.importResult?.added?.length) toast(`已导入 ${res.importResult.added.length} 项`);
  };
  $('prev-wallpaper').onclick = async () => applyState(await api.stepWallpaper(-1));
  $('next-wallpaper').onclick = async () => applyState(await api.stepWallpaper(1));
  document.querySelectorAll('[data-rotation-order]').forEach((b) => {
    b.onclick = async () => applyState(await api.saveSkin({ rotationOrder: b.dataset.rotationOrder }));
  });
  document.querySelectorAll('[data-video-advance]').forEach((b) => {
    b.onclick = async () => applyState(await api.saveSkin({ carouselVideoAdvance: b.dataset.videoAdvance }));
  });
  document.querySelectorAll('[data-output-mode]').forEach((b) => {
    b.onclick = async () => applyState(await api.saveSkin({ outputMode: b.dataset.outputMode }));
  });
  document.querySelectorAll('[data-fit]').forEach((b) => {
    b.onclick = async () => applyState(await api.saveSkin({ fit: b.dataset.fit }));
  });
  $('center-wallpaper').onclick = async () => applyState(await api.saveSkin({ positionX: 50, positionY: 50, zoom: 1 }));
  $('pos-x').oninput = (e) => saveSkinDebounced({ positionX: Number(e.target.value) });
  $('pos-y').oninput = (e) => saveSkinDebounced({ positionY: Number(e.target.value) });
  $('zoom').oninput = (e) => {
    $('zoom-out').textContent = e.target.value + '%';
    saveSkinDebounced({ zoom: Number(e.target.value) / 100 });
  };
  $('opacity').oninput = (e) => {
    $('opacity-out').textContent = e.target.value + '%';
    saveSkinDebounced({ opacity: Number(e.target.value) });
  };
  $('scrim').oninput = (e) => {
    $('scrim-out').textContent = e.target.value + '%';
    saveSkinDebounced({ scrim: Number(e.target.value) });
  };
  document.querySelectorAll('[data-atmosphere]').forEach((b) => {
    b.onclick = async () => {
      const mode = b.dataset.atmosphere || 'off';
      applyState(await api.saveSkin({ wallpaperAtmosphere: mode }));
      toast(mode === 'off' ? '已关闭壁纸动态氛围叠层' : `已开启氛围叠层：${b.textContent.trim()}`);
    };
  });

  // Drag preview to pan wallpaper
  const stage = $('preview-stage');
  stage.addEventListener('pointerdown', (e) => {
    if (!state) return;
    dragging = { x: e.clientX, y: e.clientY, px: state.skin.settings.positionX, py: state.skin.settings.positionY };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!dragging || !state) return;
    const rect = stage.getBoundingClientRect();
    const nx = Math.max(0, Math.min(100, Math.round(dragging.px - ((e.clientX - dragging.x) / Math.max(1, rect.width)) * 100)));
    const ny = Math.max(0, Math.min(100, Math.round(dragging.py - ((e.clientY - dragging.y) / Math.max(1, rect.height)) * 100)));
    state.skin.settings.positionX = nx;
    state.skin.settings.positionY = ny;
    $('pos-x').value = nx;
    $('pos-y').value = ny;
    renderPreview(state);
    saveSkinDebounced({ positionX: nx, positionY: ny });
  });
  stage.addEventListener('pointerup', () => { dragging = null; });
  stage.addEventListener('pointercancel', () => { dragging = null; });

  // Tab 2: Colors
  $('ui-color-enabled').onchange = async (e) => applyState(await api.saveSkin({ uiColorCustomEnabled: e.target.checked }));
  document.querySelectorAll('[data-edit-mode]').forEach((b) => {
    b.onclick = () => {
      editColorMode = b.dataset.editMode;
      previewTheme = editColorMode;
      document.querySelectorAll('[data-edit-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      document.querySelectorAll('[data-preview-theme]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.previewTheme === previewTheme)));
      if (state) applyState(state);
    };
  });

  function updatePaletteField(field, value) {
    if (!state) return;
    const nextPalettes = {
      dark: { ...state.skin.settings.uiPalettes.dark },
      light: { ...state.skin.settings.uiPalettes.light },
    };
    nextPalettes[editColorMode][field] = value;
    state.skin.settings.uiPalettes = nextPalettes;
    state.skin.settings.uiColorCustomEnabled = true;
    renderPreview(state);
    saveSkinDebounced({ uiColorCustomEnabled: true, uiPreset: 'custom', uiPalettes: nextPalettes });
  }
  for (const id of ['sidebarBg', 'workspaceBg', 'composerBg', 'readingBg', 'accentColor', 'textColor']) {
    $('col-' + id).oninput = (e) => updatePaletteField(id, e.target.value);
  }
  for (const id of ['sidebarAlpha', 'workspaceVeilAlpha', 'composerAlpha', 'readingAlpha']) {
    if (!$('col-' + id)) continue;
    $('col-' + id).oninput = (e) => {
      $('out-' + id).textContent = e.target.value + '%';
      updatePaletteField(id, Number(e.target.value));
    };
  }
  async function applyTexturePreset(kind) {
    if (!state) return;
    const nextPalettes = {
      dark: { ...state.skin.settings.uiPalettes.dark },
      light: { ...state.skin.settings.uiPalettes.light },
    };
    let outputMode = state.skin.settings.outputMode;
    let label = '';
    if (kind === 'pure') {
      for (const m of ['dark', 'light']) {
        nextPalettes[m].sidebarAlpha = 0;
        nextPalettes[m].workspaceVeilAlpha = 0;
        nextPalettes[m].composerAlpha = 0;
        nextPalettes[m].readingAlpha = 0;
      }
      outputMode = 'transparent';
      label = '极致全透 (0%)';
    } else if (kind === 'mist') {
      for (const m of ['dark', 'light']) {
        nextPalettes[m].sidebarAlpha = 82;
        nextPalettes[m].workspaceVeilAlpha = 24;
        nextPalettes[m].composerAlpha = 86;
        nextPalettes[m].readingAlpha = 84;
      }
      outputMode = 'glass';
      label = '晨光柔雾';
    } else if (kind === 'frost') {
      for (const m of ['dark', 'light']) {
        nextPalettes[m].sidebarAlpha = 92;
        nextPalettes[m].workspaceVeilAlpha = 14;
        nextPalettes[m].composerAlpha = 74;
        nextPalettes[m].readingAlpha = 80;
      }
      outputMode = 'glass';
      label = '赛博磨砂';
    }
    const next = await api.saveSkin({ enabled: true, uiColorCustomEnabled: true, uiPalettes: nextPalettes, outputMode });
    applyState(next);
    toast('已应用质感预设：' + label);
  }
  if ($('texture-preset-pure')) $('texture-preset-pure').onclick = () => applyTexturePreset('pure');
  if ($('texture-preset-mist')) $('texture-preset-mist').onclick = () => applyTexturePreset('mist');
  if ($('texture-preset-frost')) $('texture-preset-frost').onclick = () => applyTexturePreset('frost');
  $('col-textColorEnabled').onchange = (e) => updatePaletteField('textColorEnabled', e.target.checked);
  $('reset-colors').onclick = async () => {
    if (!state) return;
    const curId = state.skin.settings.uiPreset;
    const targetId = curId && state.skin.presets[curId] ? curId : 'dream-violet';
    const p = state.skin.presets[targetId];
    applyState(await api.saveSkin({ uiPreset: targetId, uiPalettes: { dark: { ...p.dark }, light: { ...p.light } } }));
    toast('已恢复「' + p.label + '」默认配色');
  };

  // Portable .css Themes & Willow Polish
  const cssDrop = $('css-drop-zone');
  cssDrop?.addEventListener('dragover', (e) => { e.preventDefault(); cssDrop.classList.add('drag-over'); });
  cssDrop?.addEventListener('dragleave', () => cssDrop.classList.remove('drag-over'));
  cssDrop?.addEventListener('drop', async (e) => {
    e.preventDefault();
    cssDrop.classList.remove('drag-over');
    const files = [...(e.dataTransfer?.files || [])];
    for (const f of files) {
      const p = api.getPathForFile(f);
      if (!p) continue;
      const res = await api.importCssThemePath(p);
      if (res) applyState(res);
      toast(res?.cssThemeResult?.ok ? ('已导入并启用主题：' + res.cssThemeResult.theme?.name) : ('导入失败：' + (res?.cssThemeResult?.error || '')));
    }
  });
  $('pick-css-file').onclick = async () => {
    const res = await api.pickCssThemeFile();
    if (res && !res.cssThemeResult?.canceled) {
      applyState(res);
      toast(res.cssThemeResult?.ok ? ('已导入并启用主题：' + res.cssThemeResult.theme?.name) : ('导入失败：' + (res.cssThemeResult?.error || '')));
    }
  };
  $('pick-css-folder').onclick = async () => {
    const res = await api.pickCssThemeFolder();
    if (res && !res.cssThemeResult?.canceled) {
      applyState(res);
      toast(res.cssThemeResult?.ok ? ('已导入文件夹主题：' + res.cssThemeResult.theme?.name) : ('导入失败：' + (res.cssThemeResult?.error || '')));
    }
  };
  $('open-themes-dir').onclick = () => api.openThemesDir();

  $('willow-maxwidth-enabled').onchange = async (e) => applyState(await api.saveSkin({ willowMaxWidthEnabled: e.target.checked }));
  $('willow-maxwidth-px').oninput = (e) => {
    $('willow-maxwidth-out').textContent = e.target.value + 'px';
    saveSkinDebounced({ willowMaxWidthEnabled: true, willowMaxWidthPx: Number(e.target.value) });
  };
  $('willow-topline').onchange = async (e) => applyState(await api.saveSkin({ willowTopAccentLine: e.target.checked }));
  $('willow-scrollbar').onchange = async (e) => applyState(await api.saveSkin({ willowSlimScrollbar: e.target.checked }));
  if ($('bg-performance-guard')) {
    $('bg-performance-guard').onchange = async (e) => {
      applyState(await api.saveSkin({ performanceGuardEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启低开销流畅优先模式' : '已恢复标准视觉特效渲染');
    };
  }
  if ($('catppuccin-accent-enabled')) {
    $('catppuccin-accent-enabled').onchange = async (e) => {
      applyState(await api.saveSkin({ catppuccinAccentEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启 Catppuccin 56 色实时配色' : '已关闭 Catppuccin 配色覆盖');
    };
  }
  if ($('willow-color-enabled')) {
    $('willow-color-enabled').onchange = async (e) => {
      applyState(await api.saveSkin({ willowColorEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启 Willow OKLCh 主题色' : '已关闭 Willow 主题色');
    };
  }
  if ($('willow-home-glow')) {
    $('willow-home-glow').onchange = async (e) => {
      applyState(await api.saveSkin({ willowHomeGlowEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启 Willow 首页极光光晕' : '已关闭首页极光光晕');
    };
  }
  if ($('willow-stream-reveal')) {
    $('willow-stream-reveal').onchange = async (e) => {
      applyState(await api.saveSkin({ willowStreamRevealEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启流式回复 610ms 渐显动效' : '已关闭流式回复渐显动效');
    };
  }
  if ($('hive-code-fold')) {
    $('hive-code-fold').onchange = async (e) => {
      applyState(await api.saveSkin({ hiveCodeFoldEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启长代码块吸顶折叠 / 复制条' : '已关闭长代码块折叠条');
    };
  }
  if ($('willow-short-model-pill')) {
    $('willow-short-model-pill').onchange = async (e) => {
      applyState(await api.saveSkin({ willowShortModelPillEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启 Willow 精简模型胶囊名称' : '已还原完整模型名称');
    };
  }

  if ($('colors-jump-bg')) {
    $('colors-jump-bg').onclick = () => {
      setTab('bettergravity');
      api.setTab('bettergravity');
    };
  }
  if ($('bg-timeline-enabled')) {
    $('bg-timeline-enabled').onchange = async (e) => {
      applyState(await api.saveSkin({ timelineRailEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启右侧时间线导轨' : '已关闭右侧时间线导轨');
    };
  }
  if ($('bg-composer-btn')) {
    $('bg-composer-btn').onchange = async (e) => {
      applyState(await api.saveSkin({ composerQuickBtnEnabled: e.target.checked }));
      toast(e.target.checked ? '已在输入框旁挂载快捷助手按钮' : '已隐藏输入框快捷按钮');
    };
  }
  if ($('bg-jump-enhance')) {
    $('bg-jump-enhance').onclick = () => {
      setTab('enhance');
      api.setTab('enhance');
    };
  }
  if ($('bg-open-cat-status')) {
    $('bg-open-cat-status').onclick = () => api.catCommand('open-status');
  }

  // Tab 6: Enhance & Prompts
  $('enhance-timeline-enabled').onchange = async (e) => {
    applyState(await api.saveSkin({ timelineRailEnabled: e.target.checked }));
    toast(e.target.checked ? '已开启右侧时间线导轨' : '已关闭右侧时间线导轨');
  };
  $('enhance-composer-btn').onchange = async (e) => {
    applyState(await api.saveSkin({ composerQuickBtnEnabled: e.target.checked }));
    toast(e.target.checked ? '已在输入框旁挂载快捷助手按钮' : '已隐藏输入框快捷按钮');
  };
  if ($('enhance-fork-chat')) {
    $('enhance-fork-chat').onchange = async (e) => {
      applyState(await api.saveSkin({ forkChatEnabled: e.target.checked }));
      toast(e.target.checked ? '已在对话气泡旁显示「🌿 分叉至此」按钮' : '已隐藏对话分叉按钮');
    };
  }
  if ($('enhance-fork-worktree')) {
    $('enhance-fork-worktree').onchange = async (e) => {
      applyState(await api.saveSkin({ forkChatWorktreeDefault: e.target.checked }));
      if ($('enhance-fork-strategy')) {
        if (e.target.checked) $('enhance-fork-strategy').value = 'worktree';
        else if ($('enhance-fork-strategy').value === 'worktree') $('enhance-fork-strategy').value = 'verbatim';
      }
      toast(e.target.checked ? '分叉编程对话时将默认创建隔离 Git Worktree' : '分叉对话将不再默认新建 Git Worktree');
    };
  }
  if ($('enhance-compact-enabled')) {
    $('enhance-compact-enabled').onchange = async (e) => {
      applyState(await api.saveSkin({ enhancedCompactEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启宿主底部 /compact 省流浮条' : '已关闭宿主 /compact 省流浮条');
    };
  }
  if ($('enhance-fork-now-btn')) {
    $('enhance-fork-now-btn').onclick = async () => {
      const strategyEl = $('enhance-fork-strategy');
      const labelEl = $('enhance-fork-label');
      const noteEl = $('enhance-fork-result-note');
      const strategy = strategyEl?.value || ($('enhance-fork-worktree')?.checked ? 'worktree' : 'verbatim');
      const label = labelEl?.value?.trim() || '';
      const res = await api.forkChat({ strategy, useWorktree: strategy === 'worktree', label });
      if (res) applyState(res);
      const fr = res?.forkResult;
      if (fr?.ok) {
        const srcText = fr.source === 'transcript' ? 'Transcript 无损' : 'DOM 回退';
        const saveText = fr.savedPercent > 0 ? ` · 省流 ${fr.savedPercent}%` : '';
        const wtNote = fr.worktree?.branchName ? ` · Worktree: ${fr.worktree.branchName}` : '';
        if (noteEl) {
          noteEl.textContent = `已创建分支「${fr.label || label || '分支会话'}」（${fr.strategy || strategy} · ${srcText} · ${fr.turnIndex || fr.turnCount || 0}/${fr.totalTurns || fr.turnCount || 0} 轮 · ~${fr.estimatedTokens || 0} tokens${saveText}${wtNote}）`;
        }
        toast(`已分叉当前对话 (${fr.turnIndex || fr.turnCount || 0} 轮)${wtNote}`);
      } else {
        if (noteEl) noteEl.textContent = fr?.error || '未检测到可分叉的活跃对话，请先在 Antigravity 中至少发起 1 轮对话。';
        toast(fr?.error || '未检测到可分叉的活跃对话');
      }
    };
  }
  if ($('enhance-compact-preview-btn')) {
    $('enhance-compact-preview-btn').onclick = async () => {
      const res = await api.previewCompact({});
      if (res) applyState(res);
      const plan = res?.compactPlan;
      if (plan?.ok && $('enhance-compact-stats')) {
        $('enhance-compact-stats').textContent = `估算原上下文 ${plan.currentTokens} tokens → 压缩后 ${plan.projectedTokens} tokens（预计省流 ${plan.savedPercent}% · 覆盖 ${plan.turnCount} 轮对话）`;
        toast(`预计可节省 ${plan.savedPercent}% Token`);
      } else if ($('enhance-compact-stats')) {
        $('enhance-compact-stats').textContent = plan?.error || '未采集到对话，使用通用结构化 /compact 模板。';
      }
    };
  }
  if ($('enhance-compact-inject-btn')) {
    $('enhance-compact-inject-btn').onclick = async () => {
      const res = await api.injectCompact({});
      if (res) applyState(res);
      const cr = res?.compactResult;
      if (cr?.ok && $('enhance-compact-stats')) {
        $('enhance-compact-stats').textContent = `已注入结构化 /compact（原约 ${cr.currentTokens} → 压缩后 ${cr.projectedTokens} tokens，预计省流 ${cr.savedPercent}%）`;
      }
      toast(cr?.ok ? '已生成并注入结构化 /compact 指令' : (cr?.error || '注入失败'));
    };
  }
  if ($('enhance-pro-statusline')) {
    $('enhance-pro-statusline').onchange = async (e) => {
      applyState(await api.saveSkin({ proStatuslineEnabled: e.target.checked }));
      toast(e.target.checked ? '已在宿主输入框上方挂载工程状态细条' : '已隐藏工程状态细条');
    };
  }
  if ($('enhance-cmd-palette')) {
    $('enhance-cmd-palette').onchange = async (e) => {
      applyState(await api.saveSkin({ commandPaletteEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启宿主 Alt+K / Ctrl+Shift+K 快速命令面板' : '已关闭快速命令面板');
    };
  }
  if ($('enhance-git-cp-auto')) {
    $('enhance-git-cp-auto').onchange = async (e) => {
      applyState(await api.saveSkin({ gitCheckpointAutoEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启每轮完成自动创建隔离索引 Git 检查点' : '已关闭自动轮次 Git 检查点');
    };
  }
  if ($('checkpoint-create-btn')) {
    $('checkpoint-create-btn').onclick = async () => {
      const label = $('checkpoint-label-input')?.value?.trim() || '';
      const res = await api.createGitCheckpoint({ label });
      if (res) applyState(res);
      const r = res?.checkpointResult;
      if (r?.ok) {
        if ($('checkpoint-label-input')) $('checkpoint-label-input').value = '';
        toast(`已创建检查点「${r.checkpoint?.label || label}」`);
      } else {
        toast(r?.error || '创建 Git 检查点失败');
      }
    };
  }
  if ($('workbench-open-palette-btn')) {
    $('workbench-open-palette-btn').onclick = async () => {
      const res = await api.toggleHostCommandPalette();
      if (res) applyState(res);
      toast(res?.workbenchResult?.ok ? '已呼出宿主命令面板（也可直接在宿主按 Alt+K）' : '宿主未连接或未启用命令面板');
    };
  }
  if ($('enhance-periodic-model-picker')) {
    $('enhance-periodic-model-picker').onchange = async (e) => {
      applyState(await api.saveSkin({ periodicTableModelPickerEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启「元素周期表」长按模型选择器（长按模型钮 1.2s）' : '已关闭元素周期表模型选择器');
    };
  }
  if ($('enhance-periodic-preview-btn')) {
    $('enhance-periodic-preview-btn').onclick = async () => {
      const res = await api.openPeriodicModelPicker();
      if (res) applyState(res);
      toast(res?.periodicResult?.ok ? '已在宿主呼出「The Periodic Table of Gemini」预览' : '宿主未连接，请先运行并绑定 Antigravity');
    };
  }
  if ($('sched-task-mode')) {
    $('sched-task-mode').onchange = (e) => {
      const isCron = e.target.value === 'cron';
      if ($('sched-interval-wrap')) $('sched-interval-wrap').hidden = isCron;
      if ($('sched-cron-wrap')) $('sched-cron-wrap').hidden = !isCron;
    };
  }
  if ($('sched-task-add-btn')) {
    $('sched-task-add-btn').onclick = async () => {
      const name = ($('sched-task-name')?.value || '').trim();
      const mode = $('sched-task-mode')?.value === 'cron' ? 'cron' : 'interval';
      const intervalMinutes = Number($('sched-task-interval')?.value || 30);
      const cronExpr = ($('sched-task-cron')?.value || '').trim();
      const prompt = ($('sched-task-prompt')?.value || '').trim();
      if (!prompt) {
        toast('请先输入定时任务提示词');
        return;
      }
      const res = await api.addScheduledTask({ name, mode, intervalMinutes, cronExpr, prompt, enabled: true });
      if (res) applyState(res);
      if (res?.schedResult?.ok) {
        if ($('sched-task-name')) $('sched-task-name').value = '';
        if ($('sched-task-prompt')) $('sched-task-prompt').value = '';
        toast('已添加并启用定时任务');
      } else {
        toast(res?.schedResult?.error || '添加定时任务失败');
      }
    };
  }
  async function runExport(format) {
    const includeThinking = $('export-include-thinking').checked;
    const includeTools = $('export-include-tools').checked;
    const res = await api.exportConversation({ format, includeThinking, includeTools });
    if (res?.canceled) return;
    if (res?.ok) {
      $('export-status-note').textContent = `最近导出成功：共 ${res.turnCount} 轮对话 (${res.filePath})`;
      toast(`导出成功 (${res.turnCount} 轮)`);
    } else {
      toast(res?.error || '未找到可导出的对话');
    }
  }
  $('export-md-btn').onclick = () => runExport('markdown');
  $('export-json-btn').onclick = () => runExport('json');

  $('save-prompt-btn').onclick = async () => {
    const title = $('prompt-title-input').value.trim();
    const category = $('prompt-cat-input').value.trim();
    const foil = $('prompt-foil-select') ? $('prompt-foil-select').value : 'holo';
    const content = $('prompt-content-input').value.trim();
    if (!content) { toast('请先输入提示词内容'); return; }
    const res = await api.savePromptCard({ id: editingPromptId, title: title || '未命名卡片', category: category || '通用', foil, content });
    if (res?.promptResult?.ok) {
      editingPromptId = null;
      $('prompt-title-input').value = '';
      $('prompt-cat-input').value = '';
      $('prompt-content-input').value = '';
      $('cancel-prompt-btn').hidden = true;
      applyState(res);
      toast('已保存提示词卡片');
    } else {
      toast(res?.promptResult?.error || '保存失败');
    }
  };
  if ($('fuse-insert-btn')) {
    $('fuse-insert-btn').onclick = async () => {
      if (fusionSelectedIds.length < 2) {
        toast('请先选择 2~3 张卡片加入合体槽');
        return;
      }
      const res = await api.fusePromptCards(fusionSelectedIds, true, 'check');
      if (res?.conflict && res?.insertRes) {
        openComposerConflictModal({
          prompt: res.fused.fusedPrompt,
          title: res.fused.comboRank,
          existingPreview: res.insertRes.existingPreview,
          existingLength: res.insertRes.existingLength,
          onAppend: async () => {
            const r2 = await api.fusePromptCards(fusionSelectedIds, true, 'append');
            if (r2?.state) applyState(r2.state);
            toast(r2?.ok ? `✦ ${r2.fused.comboRank} 合体成功（+15✦）· 已追加至输入框` : (r2?.error || '法术合体失败'));
          },
          onReplace: async () => {
            const r2 = await api.fusePromptCards(fusionSelectedIds, true, 'replace');
            if (r2?.state) applyState(r2.state);
            toast(r2?.ok ? `✦ ${r2.fused.comboRank} 合体成功（+15✦）· 已替换输入框` : (r2?.error || '法术合体失败'));
          },
        });
        return;
      }
      if (res?.ok) {
        if (res.state) applyState(res.state);
        if (res.insertRes?.disconnected && res.fused?.fusedPrompt) {
          await api.copyText(res.fused.fusedPrompt);
          toast(`✦ ${res.fused.comboRank} 合体成功（+15✦）· 宿主未打开，已自动复制指令`);
        } else {
          const via = res.insertRes?.method === 'host' ? '已注入 Antigravity 输入框' : '已复制超必杀指令到剪贴板';
          toast(`✦ ${res.fused.comboRank} 合体成功（+15✦）· ${via}`);
        }
      } else {
        toast(res?.error || '法术合体失败');
      }
    };
  }
  if ($('fuse-clear-btn')) {
    $('fuse-clear-btn').onclick = () => {
      fusionSelectedIds = [];
      lastPromptsSig = '';
      if (state) renderPromptCards(state.prompts, state.rpg?.equippedDetails?.foil?.foilStyle);
    };
  }

  // Tab 7: Cyber Labs & Gacha RPG bindings
  if ($('rpg-roll-btn')) {
    $('rpg-roll-btn').onclick = async () => {
      if (rollingGacha) return;
      rollingGacha = true;
      if ($('rpg-roll-btn')) {
        $('rpg-roll-btn').disabled = true;
        $('rpg-roll-btn').textContent = '🎰 祈愿召唤中…';
      }
      try {
        const res = await api.rollGacha();
        if (!res) return;
        lastRpgSig = '';
        applyState(res);
        const gr = res.gachaResult;
        const banner = $('rpg-pull-banner');
        if (gr?.ok && banner) {
          banner.hidden = false;
          banner.innerHTML = '';
          const msg = document.createElement('span');
          const equippedNow = res.rpg?.equipped?.[gr.item.slot] === gr.item.id;
          if (gr.isDuplicate) {
            msg.textContent = `✨ 抽中 [${gr.item.rarity}] ${gr.item.glyph} ${gr.item.name}（已拥有，自动结晶返还 +${gr.refunded}✦！）`;
          } else {
            msg.textContent = `🎉 恭喜出货！解锁 [${gr.item.rarity}] ${gr.item.glyph} ${gr.item.name}${equippedNow ? '（已自动穿戴！）' : ''}`;
          }
          banner.append(msg);
          if (!equippedNow) {
            const qBtn = document.createElement('button');
            qBtn.type = 'button';
            qBtn.className = 'btn-sm btn-primary';
            qBtn.textContent = '✨ 立即穿戴';
            qBtn.onclick = async () => {
              const r2 = await api.equipRpgItem(gr.item.slot, gr.item.id);
              lastRpgSig = '';
              applyState(r2);
              qBtn.textContent = '✓ 已穿戴';
              qBtn.disabled = true;
              toast(`已穿戴：${gr.item.glyph} ${gr.item.name}`);
            };
            banner.append(qBtn);
          }
          toast(`🎰 出货：[${gr.item.rarity}] ${gr.item.name}`);
        } else if (gr?.error) {
          toast(gr.error);
        }
      } finally {
        rollingGacha = false;
        if (state) renderCyberLabs(state);
      }
    };
  }
  if ($('rpg-filter-priority')) {
    $('rpg-filter-priority').onclick = () => {
      rpgFilterMode = 'all';
      $('rpg-filter-priority').setAttribute('aria-pressed', 'true');
      $('rpg-filter-unlocked')?.setAttribute('aria-pressed', 'false');
      lastRpgSig = '';
      if (state) renderCyberLabs(state);
    };
  }
  if ($('rpg-filter-unlocked')) {
    $('rpg-filter-unlocked').onclick = () => {
      rpgFilterMode = 'unlocked';
      $('rpg-filter-priority')?.setAttribute('aria-pressed', 'false');
      $('rpg-filter-unlocked').setAttribute('aria-pressed', 'true');
      lastRpgSig = '';
      if (state) renderCyberLabs(state);
    };
  }
  const bindLabsToggle = (id, key, onMsg, offMsg) => {
    const el = $(id);
    if (!el) return;
    el.onchange = async (e) => {
      const next = await api.saveLabs({ [key]: e.target.checked });
      applyState(next);
      toast(e.target.checked ? onMsg : offMsg);
    };
  };
  bindLabsToggle('labs-shader-enabled', 'shaderEnabled', '已开启护眼 GPU 情绪结界', '已关闭 GPU 情绪结界');
  bindLabsToggle('labs-shader-combo', 'shaderComboParticles', '已开启打字星尘连击', '已关闭打字星尘连击');
  bindLabsToggle('labs-shader-atfield', 'shaderAtFieldAlert', '已开启 EVA 六边形红线力场', '已关闭边缘红线力场');
  bindLabsToggle('labs-shader-blackhole', 'shaderBlackHoleCompact', '已开启 /compact 黑洞奇点动画', '已关闭黑洞奇点动画');
  bindLabsToggle('labs-shader-vignette', 'shaderEdgeVignette', '已开启边缘赛博微距暗角', '已关闭边缘暗角');
  bindLabsToggle('labs-pixel-rts', 'pixelRtsEnabled', '🪐 已召唤赛博像素事务所悬浮沙盘！', '已收起像素事务所沙盘');
  if ($('labs-rts-expand-toggle')) {
    $('labs-rts-expand-toggle').onclick = async () => {
      const nextExp = !Boolean(state?.labs?.pixelRtsExpanded);
      const next = await api.saveLabs({ pixelRtsEnabled: true, pixelRtsExpanded: nextExp });
      applyState(next);
      toast(nextExp ? '🗺️ 已展开全景等距像素事务所大地图' : '▬ 已收起为透明微缩星舰甲板条');
    };
  }
  if ($('rts-hub-pick-ws')) {
    $('rts-hub-pick-ws').onclick = async () => {
      const next = await api.pickRtsWorkspace();
      if (next) applyState(next);
    };
  }
  if ($('rts-hub-rescan')) {
    $('rts-hub-rescan').onclick = async () => {
      const next = await api.rescanRts();
      if (next) {
        lastRtsSig = '';
        applyState(next);
        toast('已重新扫描工作区模块');
      }
    };
  }
  if ($('rts-hub-district')) {
    $('rts-hub-district').onchange = () => updateRtsPreview();
  }
  if ($('rts-hub-mission')) {
    $('rts-hub-mission').onchange = () => updateRtsPreview();
  }
  if ($('rts-hub-fill-btn')) {
    $('rts-hub-fill-btn').onclick = async () => {
      const districtId = $('rts-hub-district')?.value || '(root)';
      const missionId = $('rts-hub-mission')?.value || 'refactor';
      const res = await api.dispatchRtsMission({ districtId, missionId, mode: 'check' });
      if (res?.state) applyState(res.state);
      if (res?.conflict && res?.built?.prompt) {
        openComposerConflictModal({
          prompt: res.built.prompt,
          title: `🪐 ${res.built.districtId} · ${res.built.missionLabel}`,
          existingPreview: res.existingPreview,
          existingLength: res.existingLength,
          onAppend: async () => {
            const r2 = await api.dispatchRtsMission({ districtId, missionId, mode: 'append' });
            if (r2?.state) applyState(r2.state);
            toast(r2?.delivery?.method === 'host' ? '已安全追加重构指令到输入框末尾' : '已复制到剪贴板');
          },
          onReplace: async () => {
            const r2 = await api.dispatchRtsMission({ districtId, missionId, mode: 'replace' });
            if (r2?.state) applyState(r2.state);
            toast(r2?.delivery?.method === 'host' ? '已替换 Antigravity 输入框内容（请按 Enter 发送）' : '已复制到剪贴板');
          },
        });
        return;
      }
      if (res?.ok && res?.delivery?.method === 'host') {
        toast(`🚀 已安全填入 [${res.built.districtId}] ${res.built.missionLabel}（等待 Enter 确认）`);
      } else if (res?.disconnected && res?.built?.prompt) {
        await api.copyText(res.built.prompt);
        toast('未检测到 Antigravity 输入框，已将重构指令复制到剪贴板');
      } else {
        toast(res?.error || '派发指令失败');
      }
    };
  }

  bindLabsToggle('labs-pet-parkour', 'petParkourEnabled', '🐾 已开启双宠跨窗跑酷与 90px 智能让路（零语音纯气泡）', '已关闭双宠跨窗跑酷');
  bindLabsToggle('labs-composer-glow', 'composerGlowEnabled', '🌈 已开启项目输入框谷歌彩色流光光晕！', '已关闭项目输入框彩色流光光晕');
  document.querySelectorAll('[data-glow-style]').forEach((b) => {
    b.onclick = async () => {
      const next = await api.saveLabs({ composerGlowEnabled: true, composerGlowStyle: b.dataset.glowStyle });
      applyState(next);
      toast('已切换输入框流光风格');
    };
  });
  if ($('labs-composer-glow-intensity')) {
    $('labs-composer-glow-intensity').oninput = (e) => {
      if ($('labs-composer-glow-out')) $('labs-composer-glow-out').textContent = e.target.value + '%';
      clearTimeout(saveDebounce);
      const val = Number(e.target.value);
      saveDebounce = setTimeout(async () => {
        applyState(await api.saveLabs({ composerGlowEnabled: true, composerGlowIntensity: val }));
      }, 90);
    };
  }
  if ($('composer-drag-enabled')) {
    $('composer-drag-enabled').onchange = async (e) => {
      const next = await api.saveSkin({ composerDragEnabled: e.target.checked });
      applyState(next);
      toast(e.target.checked ? '↕ 已开启输入框底栏空白处上下拖动' : '已锁定输入框在底部位置');
    };
  }
  if ($('composer-drag-reset')) {
    $('composer-drag-reset').onclick = async () => {
      const next = await api.saveSkin({ composerOffsetY: 0 });
      applyState(next);
      toast('↺ 已将 Antigravity 输入框归位到底部');
    };
  }
  if ($('horizon-orb-enabled')) {
    $('horizon-orb-enabled').onchange = async (e) => {
      const next = await api.saveSkin({ horizonOrbEnabled: e.target.checked });
      if (next) applyState(next);
      toast(e.target.checked ? '已开启宿主 Horizon Orb 悬浮全息光球' : '已关闭 Horizon Orb 光球');
    };
  }
  if ($('horizon-orb-palette')) {
    $('horizon-orb-palette').onchange = async (e) => {
      const next = await api.saveSkin({ horizonOrbPalette: e.target.value });
      if (next) applyState(next);
      toast(`已切换光球色板：${e.target.value}`);
    };
  }
  if ($('horizon-orb-audio')) {
    $('horizon-orb-audio').onchange = async (e) => {
      const next = await api.saveSkin({ horizonOrbAudioEnabled: e.target.checked });
      if (next) applyState(next);
      toast(e.target.checked ? '已开启 Web Audio 五度和弦提示音' : '已静音五度和弦提示音');
    };
  }
  if ($('horizon-orb-test-connect')) {
    $('horizon-orb-test-connect').onclick = () => {
      playHubHorizonFifthCue('connect');
      toast('♪ 已播放上行五度和弦 (Connect)');
    };
  }
  if ($('horizon-orb-test-hangup')) {
    $('horizon-orb-test-hangup').onclick = () => {
      playHubHorizonFifthCue('hangup');
      toast('♪ 已播放下行五度和弦 (Hangup)');
    };
  }
  if ($('horizon-byok-enabled')) {
    $('horizon-byok-enabled').onchange = async (e) => {
      const next = await api.saveSkin({ horizonOrbByokEnabled: e.target.checked });
      if (next) applyState(next);
      toast(e.target.checked ? '已启用本机 BYOK Live 通道开关' : '已关闭本机 BYOK 开关，回落纯离线模式');
    };
  }
  if ($('horizon-byok-voice')) {
    $('horizon-byok-voice').onchange = async (e) => {
      const next = await api.saveSkin({ horizonOrbByokVoice: e.target.value });
      if (next) applyState(next);
      toast(`已切换 BYOK 音色：${e.target.value}`);
    };
  }
  if ($('horizon-byok-save')) {
    $('horizon-byok-save').onclick = async () => {
      const keyInput = $('horizon-byok-key');
      const raw = String(keyInput?.value || '').trim();
      const res = await api.saveByokKey(raw);
      if (res) applyState(res);
      const br = res?.byokResult;
      if (br?.ok) {
        if (keyInput) keyInput.value = '';
        toast(`已仅在本机加密保存 Gemini Key (${br.publicState?.maskedKey || '****'})`);
      } else {
        toast(br?.error || 'Key 格式校验失败');
      }
    };
  }
  if ($('horizon-byok-clear')) {
    $('horizon-byok-clear').onclick = async () => {
      const keyInput = $('horizon-byok-key');
      const res = await api.clearByokKey();
      if (keyInput) keyInput.value = '';
      if (res) applyState(res);
      toast('已清除本机保存的 Gemini API Key');
    };
  }

  if ($('labs-stunt-ball')) {
    $('labs-stunt-ball').onclick = async () => {
      const res = await api.triggerPetStunt('toss-ball');
      if (res) applyState(res);
      toast('🧶 双桌宠已在桌面上划出代码毛线球抛物线！');
    };
  }
  if ($('labs-stunt-bubble')) {
    $('labs-stunt-bubble').onclick = async () => {
      const res = await api.triggerPetStunt('test_pass');
      if (res) applyState(res);
      toast('🐾 已在星语猫娘弹出纯文字漫画气泡（零发声）');
    };
  }

  if ($('labs-test-blackhole')) {
    $('labs-test-blackhole').onclick = async () => {
      const res = await api.triggerHostEffect('blackhole');
      if (res?.state) applyState(res.state);
      toast(res?.ok ? '🌀 已在 Antigravity 视口中央释放黑洞奇点！' : '请先打开并连接 Antigravity 宿主窗口');
    };
  }
  if ($('labs-code-galaxy')) {
    $('labs-code-galaxy').onchange = async (e) => {
      if (!e.target.checked) {
        const res = await api.setCodeGalaxy(false, false);
        applyState(res);
        toast('已关闭 3D 代码星系沙盘');
        return;
      }
      if (!state?.labs?.codeGalaxyConfirmed) {
        e.target.checked = false;
        $('galaxy-confirm-modal').hidden = false;
        return;
      }
      const res = await api.setCodeGalaxy(true, true);
      applyState(res);
      toast('已开启 3D 代码星系引力沙盘');
    };
  }
  if ($('galaxy-confirm-cancel')) {
    $('galaxy-confirm-cancel').onclick = () => {
      $('galaxy-confirm-modal').hidden = true;
      if ($('labs-code-galaxy')) $('labs-code-galaxy').checked = false;
    };
  }
  if ($('galaxy-confirm-yes')) {
    $('galaxy-confirm-yes').onclick = async () => {
      $('galaxy-confirm-modal').hidden = true;
      const res = await api.setCodeGalaxy(true, true);
      applyState(res);
      toast('🌌 已确认开启 3D 代码星系沙盘（0-Token 省流引擎）');
    };
  }
  $('cancel-prompt-btn').onclick = () => {
    editingPromptId = null;
    $('prompt-title-input').value = '';
    $('prompt-cat-input').value = '';
    $('prompt-content-input').value = '';
    $('cancel-prompt-btn').hidden = true;
  };
  $('reset-prompts-btn').onclick = async () => {
    const res = await api.resetPromptCards();
    editingPromptId = null;
    $('cancel-prompt-btn').hidden = true;
    applyState(res);
    toast('已恢复默认提示词卡片');
  };

  // Tab 3: Greetings & Welcome Quick Cards / Daily Fortune
  $('greetings-enabled').onchange = async (e) => applyState(await api.saveSkin({ greetingsEnabled: e.target.checked }));
  if ($('welcome-cards-enabled')) {
    $('welcome-cards-enabled').onchange = async (e) => {
      applyState(await api.saveSkin({ welcomeCardsEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启新会话欢迎页 3 张快捷启动卡' : '已隐藏欢迎页快捷启动卡');
    };
  }
  if ($('draw-fortune-btn')) {
    $('draw-fortune-btn').onclick = async () => {
      const res = await api.drawDailyFortune();
      if (res) applyState(res);
      const fRes = res?.fortuneResult;
      if (fRes?.ok && fRes.fortune) {
        toast(fRes.alreadyClaimed ? `🌸 今日星语：${fRes.fortune.headline}` : `🌸 今日运势 [${fRes.fortune.rank}] · 领取 +${fRes.gained}✦ 星尘！`);
      }
    };
  }
  document.querySelectorAll('[data-greetings-order]').forEach((b) => {
    b.onclick = async () => applyState(await api.saveSkin({ greetingsOrder: b.dataset.greetingsOrder }));
  });
  const insertToken = (tok) => {
    const ta = $('greetings-textarea');
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, start) + tok + ta.value.slice(end);
    ta.focus();
  };
  $('insert-user').onclick = () => insertToken('{user}');
  $('insert-time').onclick = () => insertToken('{time}');
  $('save-greetings').onclick = async () => {
    const lines = $('greetings-textarea').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    applyState(await api.saveSkin({ greetingsList: lines, greetingsEnabled: true }));
    toast('欢迎语已生效');
  };
  $('reset-greetings').onclick = async () => {
    if (!state) return;
    const lines = state.skin.defaultGreetings;
    $('greetings-textarea').value = lines.join('\n');
    applyState(await api.saveSkin({ greetingsList: lines }));
    toast('已恢复默认语料');
  };

  // Tab 4: Global Fonts
  $('font-enabled').onchange = async (e) => {
    applyState(await api.saveSkin({ fontEnabled: e.target.checked }));
    toast(e.target.checked ? '已启用全局字体' : '已关闭全局字体');
  };
  $('font-scale').oninput = (e) => {
    $('font-scale-out').textContent = e.target.value + '%';
    saveSkinDebounced({ fontScale: Number(e.target.value) });
  };
  $('font-apply-code').onchange = async (e) => {
    applyState(await api.saveSkin({ fontApplyToCode: e.target.checked }));
    toast(e.target.checked ? '已同步应用到代码与终端' : '已恢复代码与终端等宽字体保护');
  };
  $('pick-font-file').onclick = async () => {
    const res = await api.pickFontFile();
    if (res?.fontImportError) {
      toast('字体导入失败：' + res.fontImportError);
      return;
    }
    if (res) {
      applyState(res);
      if (res.skin?.settings?.fontPreset === 'custom-file') toast('已导入本地字体并生效');
    }
  };
  $('apply-font-name').onclick = async () => {
    const name = $('font-custom-name').value.trim();
    if (!name) { toast('请先输入系统已安装字体名'); return; }
    applyState(await api.saveSkin({ fontEnabled: true, fontPreset: 'custom-name', fontCustomName: name }));
    toast('已应用系统字体：' + name);
  };

  // Tab 5: Global Translation
  $('translation-enabled').onchange = async (e) => {
    const curLang = state?.skin?.settings?.translationLang;
    const nextLang = e.target.checked && (!curLang || curLang === 'off') ? 'zh-CN' : curLang;
    applyState(await api.saveSkin({ translationEnabled: e.target.checked, translationLang: nextLang }));
    toast(e.target.checked ? '已开启全局界面翻译' : '已恢复英文原版界面');
  };
  document.querySelectorAll('[data-trans-lang]').forEach((b) => {
    b.onclick = async () => {
      const lang = b.dataset.transLang;
      applyState(await api.saveSkin({ translationLang: lang, translationEnabled: lang !== 'off' }));
      toast(lang === 'off' ? '已恢复英文原版界面' : '界面语言已切换并实时生效');
    };
  });
  $('translation-attrs').onchange = async (e) => {
    applyState(await api.saveSkin({ translationTranslateAttrs: e.target.checked }));
  };
  $('save-glossary').onclick = async () => {
    const text = $('trans-glossary').value;
    const curLang = state?.skin?.settings?.translationLang;
    applyState(await api.saveSkin({
      translationCustomGlossary: text,
      translationEnabled: true,
      translationLang: !curLang || curLang === 'off' ? 'zh-CN' : curLang,
    }));
    toast('自定义术语词表已生效');
  };
  $('clear-glossary').onclick = async () => {
    $('trans-glossary').value = '';
    applyState(await api.saveSkin({ translationCustomGlossary: '' }));
    toast('已清空自定义术语词条');
  };

  // Tab 4: Context & Quota
  $('hub-copy-compact').onclick = async () => {
    const ok = await api.copyCompact($('compact-template').value);
    toast(ok ? '已复制压缩指令，粘贴即可使用' : '复制失败');
  };
  $('hub-open-cat-ctx').onclick = () => api.catCommand('open-context');
  $('hub-refresh-ctx').onclick = async () => applyState(await api.catCommand('refresh'));
  $('hub-quota-refresh').onclick = () => api.catCommand('quota-refresh');
  $('save-ctx-settings').onclick = async () => {
    applyState(await api.saveCat({
      contextAlertOn: $('ctx-alert-on').checked,
      contextWarnPercent: Number($('ctx-warn-pct').value),
      contextCritPercent: Number($('ctx-crit-pct').value),
      compactPromptTemplate: $('compact-template').value,
    }));
    toast('已保存上下文设置');
  };

  let lastEggsSig = '';
  function renderHiveCompanionPanel(data) {
    const s = data?.skin?.settings || {};
    const act = data?.hiveActivity || {};
    if ($('hive-activity-badge')) {
      const roleTxt = act.roleLabel || 'Neon';
      const actionTxt = act.actionLabel || '待命';
      $('hive-activity-badge').textContent = act.active ? `${roleTxt} · ${actionTxt}` : `${roleTxt} · ${actionTxt}`;
      $('hive-activity-badge').className = 'badge' + (act.active ? ' vid' : '');
    }
    if ($('hive-assets-note')) {
      $('hive-assets-note').textContent = data?.skin?.hiveAssetsAvailable
        ? '直接注入 Antigravity 对话区：输入栏 16px 磁吸挂件、行内小猫、角落水印、首页 5 角色舞台与提问沉思小猫。'
        : '未检测到隔离立绘包，当前以优雅无崩溃降级模式运行（可使用矢量纹章与语音字幕）。';
    }
    if ($('hive-role-mode')) $('hive-role-mode').value = s.hiveRoleMode || 'auto';
    if ($('hive-character-skin')) $('hive-character-skin').value = s.hiveCharacterSkin || 'default';
    if ($('hive-custom-skin-label')) {
      $('hive-custom-skin-label').textContent = s.hiveCustomSkinDir ? s.hiveCustomSkinDir : '未指定自定义目录';
      $('hive-custom-skin-label').title = s.hiveCustomSkinDir || '';
    }
    if ($('hive-dock-side')) $('hive-dock-side').value = s.hiveDockSide || 'left';
    if ($('hive-dock-locked')) $('hive-dock-locked').checked = Boolean(s.hiveDockLocked);
    if ($('hive-auto-avoid-cat')) $('hive-auto-avoid-cat').checked = s.hiveAutoAvoidCatOverlap !== false;
    if ($('hive-voice-mode')) $('hive-voice-mode').value = s.widgetSlots?.['voice-pack'] || 'native';
    if ($('hive-voice-vol')) $('hive-voice-vol').value = s.hiveVoiceVolume ?? 75;
    if ($('hive-voice-vol-out')) $('hive-voice-vol-out').textContent = (s.hiveVoiceVolume ?? 75) + '%';
    if ($('hive-voice-muted')) $('hive-voice-muted').checked = Boolean(s.hiveVoiceMuted);
    if ($('hive-sfx-muted')) $('hive-sfx-muted').checked = Boolean(s.hiveSfxMuted);
    if ($('hive-eggs-enabled')) $('hive-eggs-enabled').checked = s.hiveEasterEggsEnabled !== false;
    if ($('hive-meme-enabled')) $('hive-meme-enabled').checked = Boolean(s.hiveMemeEnabled);

    const eggsCatalog = Array.isArray(data?.easterEggCatalog) ? data.easterEggCatalog : [];
    const unlockedSet = new Set(Array.isArray(s.hiveUnlockedEggs) ? s.hiveUnlockedEggs : []);
    if ($('hive-eggs-progress')) {
      $('hive-eggs-progress').textContent = `${unlockedSet.size} / ${eggsCatalog.length}`;
      $('hive-eggs-progress').className = 'badge' + (unlockedSet.size > 0 ? ' gif' : '');
    }
    const grid = $('hive-eggs-grid');
    if (grid) {
      const nextSig = JSON.stringify({ ids: eggsCatalog.map((e) => e.id), unlocked: Array.from(unlockedSet).sort() });
      if (nextSig !== lastEggsSig) {
        lastEggsSig = nextSig;
        grid.innerHTML = '';
        for (const egg of eggsCatalog) {
          const unlocked = unlockedSet.has(egg.id);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'egg-tile' + (unlocked ? ' unlocked' : '');
          btn.dataset.eggId = egg.id;
          btn.title = egg.hint || egg.gesture || egg.title;
          const t = document.createElement('span');
          t.className = 'egg-tile-title';
          t.textContent = (unlocked ? '✨ ' : '🥚 ') + egg.title;
          const h = document.createElement('span');
          h.className = 'egg-tile-hint';
          h.textContent = egg.gesture || egg.widget || '';
          btn.append(t, h);
          btn.onclick = async () => {
            const res = await api.triggerHiveEgg(egg.id);
            if (res) applyState(res);
            toast(res?.triggeredOnHost ? `已触发宿主彩蛋：${egg.title}` : `已解锁彩蛋图鉴：${egg.title}`);
          };
          grid.append(btn);
        }
      }
    }
    renderHiveProgress(data.hiveProgress);
  }

  function renderHiveProgress(progress) {
    if (!progress) return;
    const intimacy = progress.intimacy || { level: 0, label: 'Lv.0 初次见面', total: 0, progressPct: 0 };
    if ($('hive-intimacy-level')) {
      $('hive-intimacy-level').textContent = `${intimacy.label || ('Lv.' + (intimacy.level || 0))} · 亲密度 ${intimacy.total || 0}`;
    }
    if ($('hive-intimacy-bar')) {
      $('hive-intimacy-bar').style.width = `${Math.max(0, Math.min(100, Number(intimacy.progressPct || 0)))}%`;
    }
    if ($('hive-achievements-badge')) {
      $('hive-achievements-badge').textContent = `${progress.unlockedCount || 0} / ${progress.totalCount || 18}`;
    }
    const sig = JSON.stringify({
      selected: selectedTriviewRole,
      triviews: (progress.triviews || []).map((t) => [t.role, t.pats, t.url]),
      achs: (progress.achievements || []).map((a) => [a.id, a.unlocked]),
    });
    if (sig === lastHiveProgressSig) return;
    lastHiveProgressSig = sig;

    const gallery = $('hive-triview-gallery');
    if (gallery) {
      gallery.textContent = '';
      for (const item of progress.triviews || []) {
        const displayName = item.name ? String(item.name).split(' · ')[0] : (item.label || item.role);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'triview-card' + (selectedTriviewRole === item.role ? ' active' : '');
        card.dataset.role = item.role;
        card.title = [item.name, item.title].filter(Boolean).join(' — ');

        const wrap = document.createElement('div');
        wrap.className = 'triview-img-wrap';
        const img = document.createElement('img');
        img.className = 'triview-thumb';
        img.src = item.url || '';
        img.alt = item.name || item.role;
        img.loading = 'eager';
        wrap.appendChild(img);

        const meta = document.createElement('div');
        meta.className = 'triview-meta';
        const nameEl = document.createElement('span');
        nameEl.className = 'triview-name';
        nameEl.textContent = displayName;
        const patEl = document.createElement('span');
        patEl.className = 'triview-pats';
        patEl.textContent = `${item.pats || 0} 摸头`;
        meta.append(nameEl, patEl);

        card.append(wrap, meta);
        card.onclick = async () => {
          selectedTriviewRole = item.role;
          const res = await api.headpatHiveRole(item.role);
          if (res) applyState(res);
          const unlocked = res?.patResult?.newlyUnlocked || [];
          toast(unlocked.length ? `已摸头 ${displayName}，并解锁 ${unlocked.length} 项新成就！` : `摸了摸 ${displayName} 的猫耳 ✨`);
        };
        gallery.appendChild(card);
      }
    }

    const achGrid = $('hive-achievements-grid');
    if (achGrid) {
      achGrid.textContent = '';
      for (const ach of progress.achievements || []) {
        const tile = document.createElement('div');
        tile.className = 'ach-tile' + (ach.unlocked ? ' unlocked' : '');
        tile.dataset.achId = ach.id;
        const titleEl = document.createElement('div');
        titleEl.className = 'ach-title';
        titleEl.textContent = `${ach.unlocked ? (ach.icon || '🏅') : '🔒'} ${ach.title || ach.id}`;
        const descEl = document.createElement('div');
        descEl.className = 'ach-desc';
        descEl.textContent = [ach.desc || ach.description || '', ach.rewardText ? `奖励：${ach.rewardText}` : ''].filter(Boolean).join(' · ');
        tile.append(titleEl, descEl);
        achGrid.appendChild(tile);
      }
    }
  }

  // Tab 5: Pets
  $('pet-cat-enabled').onchange = async (e) => applyState(await api.toggleCat(e.target.checked));
  $('pet-hachimi-enabled').onchange = async (e) => applyState(await api.toggleHachimi(e.target.checked));
  if ($('cat-character-pack')) $('cat-character-pack').onchange = async (e) => applyState(await api.saveCat({ characterPack: e.target.value }));
  if ($('cat-headpat-voice')) $('cat-headpat-voice').onchange = async (e) => applyState(await api.saveCat({ headpatVoice: e.target.checked }));

  if ($('hive-companion-enable-all')) {
    $('hive-companion-enable-all').onclick = async () => {
      const res = await api.applyHiveCompanionPreset('enable-all');
      if (res) applyState(res);
      toast('已启用 5 大宿主内伴侣舞台与角色语音');
    };
  }
  if ($('hive-companion-heroic')) {
    $('hive-companion-heroic').onclick = async () => {
      const res = await api.applyHiveCompanionPreset('heroic');
      if (res) applyState(res);
      toast('已切换角落水印为 2.5D 星穹飒影动态立绘');
    };
  }
  if ($('hive-companion-native')) {
    $('hive-companion-native').onclick = async () => {
      const res = await api.applyHiveCompanionPreset('native');
      if (res) applyState(res);
      toast('伴侣槽位已全部退回原生无打扰');
    };
  }
  if ($('hive-role-mode')) $('hive-role-mode').onchange = async (e) => applyState(await api.saveSkin({ hiveRoleMode: e.target.value }));
  if ($('hive-character-skin')) $('hive-character-skin').onchange = async (e) => applyState(await api.saveSkin({ hiveCharacterSkin: e.target.value }));
  if ($('hive-pick-skin-dir')) {
    $('hive-pick-skin-dir').onclick = async () => {
      const res = await api.pickHiveSkinDir();
      if (res && !res.hiveSkinDirResult?.canceled) {
        applyState(res);
        toast(res.hiveSkinDirResult?.ok ? '已绑定自定义立绘皮肤目录' : ('目录无效：' + (res.hiveSkinDirResult?.error || '')));
      }
    };
  }
  if ($('hive-dock-side')) $('hive-dock-side').onchange = async (e) => applyState(await api.saveSkin({ hiveDockSide: e.target.value, hiveDockPosition: null }));
  if ($('hive-dock-locked')) $('hive-dock-locked').onchange = async (e) => applyState(await api.saveSkin({ hiveDockLocked: e.target.checked }));
  if ($('hive-reset-dock')) {
    $('hive-reset-dock').onclick = async () => {
      const res = await api.resetHiveDock();
      if (res) applyState(res);
      toast('宿主输入栏伴侣挂件已归位');
    };
  }
  if ($('hive-auto-avoid-cat')) $('hive-auto-avoid-cat').onchange = async (e) => applyState(await api.saveSkin({ hiveAutoAvoidCatOverlap: e.target.checked }));
  if ($('hive-voice-mode')) $('hive-voice-mode').onchange = async (e) => applyState(await api.setWidgetSlot('voice-pack', e.target.value));
  if ($('hive-voice-vol')) {
    $('hive-voice-vol').oninput = (e) => {
      if ($('hive-voice-vol-out')) $('hive-voice-vol-out').textContent = e.target.value + '%';
      saveSkinDebounced({ hiveVoiceVolume: Number(e.target.value) });
    };
  }
  if ($('hive-voice-muted')) $('hive-voice-muted').onchange = async (e) => applyState(await api.saveSkin({ hiveVoiceMuted: e.target.checked }));
  if ($('hive-sfx-muted')) $('hive-sfx-muted').onchange = async (e) => applyState(await api.saveSkin({ hiveSfxMuted: e.target.checked }));
  if ($('hive-eggs-enabled')) $('hive-eggs-enabled').onchange = async (e) => applyState(await api.saveSkin({ hiveEasterEggsEnabled: e.target.checked }));
  if ($('hive-meme-enabled')) {
    $('hive-meme-enabled').onchange = async (e) => {
      applyState(await api.saveSkin({ hiveMemeEnabled: e.target.checked }));
      toast(e.target.checked ? '已开启助手回复内嵌猫娘贴纸渲染' : '已关闭内嵌猫娘贴纸并还原原文');
    };
  }
  if ($('hive-triview-pat-btn')) {
    $('hive-triview-pat-btn').onclick = async () => {
      const role = selectedTriviewRole || 'neon';
      const res = await api.headpatHiveRole(role);
      if (res) applyState(res);
      const unlocked = res?.patResult?.newlyUnlocked || [];
      toast(unlocked.length ? `摸头互动 +1 · 解锁 ${unlocked.length} 项新成就！` : `亲密度 +1 (${role}) ✨`);
    };
  }
  $('cat-scale').oninput = async (e) => {
    $('cat-scale-out').textContent = e.target.value + 'px';
    applyState(await api.saveCat({ scale: Number(e.target.value) }));
  };
  $('cat-host-only').onchange = async (e) => applyState(await api.saveCat({ hostWindowOnly: e.target.checked }));
  $('cat-always-top').onchange = async (e) => applyState(await api.saveCat({ alwaysOnTop: e.target.checked }));
  $('cat-bubble-on').onchange = async (e) => applyState(await api.saveCat({ bubbleOn: e.target.checked }));
  $('cat-click-through').onchange = async (e) => applyState(await api.saveCat({ clickThrough: e.target.checked }));
  $('cat-multiday-on').onchange = async (e) => applyState(await api.saveCat({ multiDayOn: e.target.checked }));
  $('cat-multiday-days').onchange = async (e) => applyState(await api.saveCat({ multiDayDays: Number(e.target.value) }));
  $('cat-multiday-end').onchange = async (e) => applyState(await api.saveCat({ multiDayEndDate: e.target.value.trim() }));
  $('cat-sound').onchange = async (e) => applyState(await api.saveCat({ sound: e.target.checked }));
  $('cat-volume').oninput = async (e) => {
    $('cat-vol-out').textContent = e.target.value + '%';
    applyState(await api.saveCat({ volume: Number(e.target.value) / 100 }));
  };
  $('cat-dock-left').onclick = async () => applyState(await api.catCommand('dock-left'));
  $('cat-dock-right').onclick = async () => applyState(await api.catCommand('dock-right'));
  if ($('cat-dock-composer')) $('cat-dock-composer').onclick = async () => applyState(await api.catCommand('dock-composer'));
  $('cat-undock').onclick = async () => applyState(await api.catCommand('undock'));
  $('cat-reset').onclick = async () => applyState(await api.catCommand('reset'));
  $('cat-react').onclick = () => api.catCommand('preview-reaction');
  $('cat-open-status').onclick = () => api.catCommand('open-status');

  $('hachimi-scheme').onchange = async (e) => applyState(await api.saveHachimi({ scheme: e.target.value, outfit: 'maid' }));
  $('hachimi-scale').oninput = async (e) => {
    $('hachimi-scale-out').textContent = e.target.value + '%';
    applyState(await api.saveHachimi({ scale: Number(e.target.value) / 100 }));
  };
  $('hachimi-opacity').oninput = async (e) => {
    $('hachimi-opacity-out').textContent = e.target.value + '%';
    applyState(await api.saveHachimi({ opacity: Number(e.target.value) / 100 }));
  };
  $('hachimi-roam').onchange = async (e) => applyState(await api.saveHachimi({ roam: e.target.checked ? 'free' : 'off' }));
  $('hachimi-sound').onchange = async (e) => applyState(await api.saveHachimi({ soundOn: e.target.checked }));
  $('hachimi-click-through').onchange = async (e) => applyState(await api.saveHachimi({ clickThroughLocked: e.target.checked }));
  if ($('hachimi-hud-scale')) {
    $('hachimi-hud-scale').oninput = async (e) => {
      $('hachimi-hud-scale-out').textContent = e.target.value + '%';
      applyState(await api.saveHachimi({ hudScale: Number(e.target.value) / 100 }));
    };
  }
  if ($('hachimi-hud-gap')) {
    $('hachimi-hud-gap').oninput = async (e) => {
      $('hachimi-hud-gap-out').textContent = e.target.value + 'px';
      applyState(await api.saveHachimi({ hudGap: Number(e.target.value) }));
    };
  }
  if ($('hachimi-auto-scheme')) {
    $('hachimi-auto-scheme').onchange = async (e) => applyState(await api.saveHachimi({ autoSchemeByModel: e.target.checked }));
  }
  if ($('hachimi-safety-gate')) {
    $('hachimi-safety-gate').onchange = async (e) => applyState(await api.saveHachimi({ safetyGateEnabled: e.target.checked }));
  }
  if ($('hachimi-intercept-risky')) {
    $('hachimi-intercept-risky').onchange = async (e) => applyState(await api.saveHachimi({
      interceptRiskyOnly: e.target.checked,
      interceptAllCommands: !e.target.checked,
    }));
  }
  if ($('hachimi-shell-mode')) {
    $('hachimi-shell-mode').onchange = async (e) => applyState(await api.saveHachimi({ shellMode: e.target.value }));
  }
  $('hachimi-reset').onclick = () => api.hachimiCommand('resetPosition');
  $('hachimi-stats').onclick = () => api.hachimiCommand('openStats');
  if ($('hachimi-hud-settings')) $('hachimi-hud-settings').onclick = () => api.hachimiCommand('openHudSettings');
  if ($('hachimi-reload')) $('hachimi-reload').onclick = () => api.hachimiCommand('reloadOverlay');
  $('hachimi-sub-spawn').onclick = () => api.hachimiCommand('spawnTestSubagent');
  $('hachimi-sub-clear').onclick = () => api.hachimiCommand('clearSubagents');
  if ($('hachimi-preview-btn')) {
    $('hachimi-preview-btn').onclick = async () => {
      const expression = $('hachimi-preview-expr')?.value || 'happy';
      const motion = $('hachimi-preview-motion')?.value || 'wave';
      await api.hachimiCommand({ type: 'previewNotify', expression, motion, message: `表情：${expression} / 动作：${motion}` });
      toast(`已发送哈基米动作预览 (${expression} / ${motion})`);
    };
  }
  $('sync-plugin-btn').onclick = async () => {
    const res = await api.syncPlugin();
    if (res?.state) applyState(res.state);
    toast(res?.ok ? '插件已同步完成' : ('同步失败：' + (res?.error || '')));
  };

  // Tab 6: System
  $('sys-refresh-host').onclick = async () => { applyState(await api.refreshHost()); toast('已重新检测宿主'); };
  $('sys-connect').onclick = async () => {
    const ok = await api.systemAction('connect');
    if (!ok) toast('请先通过安装包安装后使用一键连接向导');
  };
  $('sys-startup').onclick = async () => {
    const ok = await api.systemAction('startup');
    if (!ok) toast('请先通过安装包安装后使用启动管理');
  };
  $('sys-open-data').onclick = () => api.systemAction('open-data-dir');
  $('sys-disable-skin').onclick = async () => {
    const res = await api.detachHost();
    if (res) applyState(res);
    const n = res?.hostMemoryResult?.rememberedCount || 0;
    toast(n > 0 ? `宿主已全部还原，并记住 ${n} 项功能配置` : '宿主已全部还原');
  };
  if ($('sys-restore-host')) {
    $('sys-restore-host').onclick = async () => {
      const res = await api.restoreHost();
      if (res) applyState(res);
      const n = res?.hostMemoryResult?.restoredCount || 0;
      toast(n > 0 ? `已重新绑定宿主并恢复 ${n} 项功能配置` : '暂无可恢复的历史配置');
    };
  }
  if ($('sys-replay-onboarding')) {
    $('sys-replay-onboarding').onclick = async () => {
      const res = await api.onboardingAction('reset');
      if (res) applyState(res);
      toast('已重置并重新启动新手引导');
    };
  }
  $('sys-quit').onclick = () => api.systemAction('quit');

  if ($('widget-import-code-btn')) {
    $('widget-import-code-btn').onclick = async () => {
      const raw = $('widget-share-input')?.value || '';
      const res = await api.importWidgetCode(raw);
      if (res) applyState(res);
      const ir = res?.widgetImportResult;
      if (ir?.ok) {
        if ($('widget-share-note')) {
          $('widget-share-note').textContent = `已导入「${ir.pack?.name || ''}」并启用` + (ir.warnings?.length ? `（安全提示：${ir.warnings[0]}）` : '');
        }
        toast(`已导入并启用：${ir.pack?.name || '控件/主题包'}`);
      } else {
        if ($('widget-share-note')) $('widget-share-note').textContent = ir?.error || '口令导入失败';
        toast(ir?.error || '口令导入失败');
      }
    };
  }
  if ($('widget-reset-all-btn')) {
    $('widget-reset-all-btn').onclick = async () => {
      const next = await api.resetAllWidgets();
      if (next) applyState(next);
      toast('已将全部 17 个控件槽位退回原生');
    };
  }
  if ($('widget-preset-e3-controls')) {
    $('widget-preset-e3-controls').onclick = async () => {
      const next = await api.applyHiveEpoch3Preset('enable-controls');
      if (next) applyState(next);
      toast('已启用 Epoch 3 控制矩阵预设');
    };
  }
  if ($('widget-preset-e3-holo')) {
    $('widget-preset-e3-holo').onclick = async () => {
      const next = await api.applyHiveEpoch3Preset('enable-holo');
      if (next) applyState(next);
      toast('已启用 Epoch 3 全息面板与全套组件');
    };
  }
  if ($('tele-deck-renderer')) {
    $('tele-deck-renderer').onchange = async (e) => {
      const next = await api.setWidgetSlot('telemetry-deck', e.target.value || 'native');
      if (next) applyState(next);
      toast(e.target.value === 'native' ? '已关闭全息遥测浮窗' : '已切换全息遥测面板形态');
    };
  }
  if ($('tele-toggle-host-deck')) {
    $('tele-toggle-host-deck').onclick = async () => {
      const res = await api.toggleHostTelemetryDeck();
      if (res) applyState(res);
      toast(res?.deckRes?.open === false ? '已收起宿主全息遥测面板' : '已在宿主切换全息遥测面板');
    };
  }
  if ($('tele-refresh-overview')) {
    $('tele-refresh-overview').onclick = async () => {
      const next = await api.getTelemetryOverview({ forceRefresh: true });
      if (next) applyState(next);
      toast('已刷新增量遥测统计');
    };
  }
  if ($('hive-privacy-mode')) {
    $('hive-privacy-mode').onchange = async (e) => {
      const next = await api.saveSkin({ hivePrivacyMode: e.target.checked });
      if (next) applyState(next);
      toast(e.target.checked ? '已开启隐私演播室模式' : '已关闭隐私演播室模式');
    };
  }
  document.querySelectorAll('[data-crystal-mode]').forEach((btn) => {
    btn.onclick = async () => {
      const mode = btn.dataset.crystalMode || 'off';
      const next = await api.saveSkin({ hiveLightCrystalMode: mode });
      if (next) applyState(next);
      toast(mode === 'off' ? '已关闭光学水晶卡实验' : `已切换光学水晶卡：${mode}`);
    };
  });
  if ($('hive-startup-enabled')) {
    $('hive-startup-enabled').onchange = async (e) => {
      const next = await api.saveSkin({ hiveStartupEnabled: e.target.checked });
      if (next) applyState(next);
      toast(e.target.checked ? '已启用宿主开屏星图/视频' : '已关闭宿主开屏演出');
    };
  }
  if ($('hive-startup-audio')) {
    $('hive-startup-audio').onchange = async (e) => {
      const next = await api.saveSkin({ hiveStartupAudioEnabled: e.target.checked });
      if (next) applyState(next);
      toast(e.target.checked ? '已开启开屏角色音频与双语字幕' : '已关闭开屏角色音频');
    };
  }
  if ($('hive-home-emblem')) {
    $('hive-home-emblem').onchange = async (e) => {
      const next = await api.saveSkin({ hiveHomeEmblemEnabled: e.target.checked });
      if (next) applyState(next);
      toast(e.target.checked ? '已开启欢迎页 3D 水晶徽章与光学边缘光晕' : '已关闭欢迎页 3D 水晶徽章');
    };
  }
  if ($('hive-night-lamp')) {
    $('hive-night-lamp').onchange = async (e) => {
      const next = await api.saveSkin({ hiveNightLampEnabled: e.target.checked });
      if (next) applyState(next);
      toast(e.target.checked ? '已开启深夜暖光护眼台灯（23:00–05:00）' : '已关闭深夜暖光护眼台灯');
    };
  }
  if ($('hive-startup-style')) {
    $('hive-startup-style').onchange = async (e) => {
      const next = await api.saveSkin({ hiveStartupStyle: e.target.value });
      if (next) applyState(next);
      toast('已切换开屏样式');
    };
  }
  if ($('hive-pick-startup-video')) {
    $('hive-pick-startup-video').onclick = async () => {
      const res = await api.pickHiveStartupVideo();
      if (res) applyState(res);
      const r = res?.startupVideoResult;
      if (r && !r.canceled) {
        toast(r.ok ? '已绑定自定义开屏视频并切换为视频开屏' : (r.error || '选择开屏视频失败'));
      }
    };
  }
  if ($('hive-replay-startup')) {
    $('hive-replay-startup').onclick = async () => {
      const style = $('hive-startup-style')?.value;
      const res = await api.replayHiveStartup(style);
      if (res) applyState(res);
      toast(res?.startupReplayRes ? '已在宿主触发开屏演出重播' : '请先确保宿主窗口已连接');
    };
  }
  if ($('mcp-install-btn')) {
    $('mcp-install-btn').onclick = async () => {
      const res = await api.installThemeStudioMcp();
      if (res) applyState(res);
      toast(res?.mcpResult?.ok ? '已安装 Theme Studio MCP 与 Skill（已保留现有配置备份）' : '安装 MCP 失败');
    };
  }
  if ($('mcp-uninstall-btn')) {
    $('mcp-uninstall-btn').onclick = async () => {
      const res = await api.uninstallThemeStudioMcp();
      if (res) applyState(res);
      toast(res?.mcpResult?.ok ? '已安全卸载 Theme Studio MCP 与 Skill' : '卸载失败');
    };
  }
  if ($('mcp-copy-snippet-btn')) {
    $('mcp-copy-snippet-btn').onclick = async () => {
      const res = await api.copyThemeStudioMcpSnippet();
      toast(res?.ok ? '已复制 Theme Studio MCP 配置片段到剪贴板' : '复制配置片段失败');
    };
  }
  if ($('asar-refresh-btn')) {
    $('asar-refresh-btn').onclick = async () => {
      const res = await api.getAsarPatchStatus();
      if (res) applyState(res);
      toast('已刷新 ASAR 状态与完整性锁检测');
    };
  }
  if ($('asar-apply-host-btn')) {
    $('asar-apply-host-btn').onclick = async () => {
      const res = await api.applyAsarPatch('host');
      if (res) applyState(res);
      const r = res?.asarResult;
      if (r && !r.canceled) toast(r.ok ? '已注入主进程极薄引导钩子' : (r.error || '注入失败'));
    };
  }
  if ($('asar-apply-startup-btn')) {
    $('asar-apply-startup-btn').onclick = async () => {
      const res = await api.applyAsarPatch('startup');
      if (res) applyState(res);
      const r = res?.asarResult;
      if (r && !r.canceled) toast(r.ok ? '已注入 0ms 首帧开屏补丁' : (r.error || '注入失败'));
    };
  }
  if ($('asar-restore-all-btn')) {
    $('asar-restore-all-btn').onclick = async () => {
      const res = await api.restoreAsarPatch('all');
      perfAsarBoxesInitialized = false;
      if (res) applyState(res);
      const r = res?.asarResult;
      toast(r?.ok ? '已完成 ASAR 无损剥离与还原' : (r?.host?.error || r?.startup?.error || r?.perf?.error || '还原提示：未检测到目标 ASAR'));
    };
  }
  if ($('asar-apply-perf-btn')) {
    $('asar-apply-perf-btn').onclick = async () => {
      const features = {
        coldBootCache: Boolean($('asar-perf-coldboot')?.checked),
        preExecScheduler: Boolean($('asar-perf-preexec')?.checked),
        updateGuardian: Boolean($('asar-perf-guardian')?.checked),
      };
      const res = await api.applyPerfAsar(features);
      perfAsarBoxesInitialized = false;
      if (res) applyState(res);
      const r = res?.asarResult;
      if (r && !r.canceled) {
        toast(r.ok ? '已成功应用所选 ASAR 性能优化补丁' : (r.error || '写入性能优化补丁失败'));
      }
    };
  }

  if ($('mobile-bridge-enabled')) {
    $('mobile-bridge-enabled').onchange = async (e) => {
      const portVal = Number.parseInt($('mobile-bridge-port')?.value || '28016', 10);
      const next = await api.saveMobileConfig({
        bridgeEnabled: e.target.checked,
        ...(Number.isFinite(portVal) ? { bridgePort: portVal } : {}),
      });
      if (next) applyState(next);
      toast(e.target.checked ? '已开启手机互联桥监听' : '已关闭手机互联桥监听');
    };
  }
  if ($('mobile-bridge-lan')) {
    $('mobile-bridge-lan').onchange = async (e) => {
      const next = await api.saveMobileConfig({ lanEnabled: e.target.checked });
      if (next) applyState(next);
      toast(e.target.checked ? '已允许局域网访问移动桥' : '已收紧为仅本机回环 127.0.0.1');
    };
  }
  for (const [elId, capKey, label] of [
    ['mobile-cap-sync-readonly', 'mobileSyncReadOnly', '只读同步镜像'],
    ['mobile-cap-bidir-chat', 'mobileBidirectionalChat', '双向聊天 / 会话 / SSE / 15MB 上传'],
    ['mobile-cap-remote-ctrl', 'mobileRemoteControl', '远程主题与 AGENTS.md 控制'],
    ['mobile-cap-reverse-tunnel', 'mobileReverseTunnel', 'SSH 反向穿透隧道'],
  ]) {
    if ($(elId)) {
      $(elId).onchange = async (e) => {
        const next = await api.saveMobileConfig({ [capKey]: e.target.checked });
        if (next) applyState(next);
        toast(e.target.checked ? `已开启「${label}」` : `已关闭「${label}」`);
      };
    }
  }
  if ($('mobile-port-apply-btn')) {
    $('mobile-port-apply-btn').onclick = async () => {
      const portVal = Number.parseInt($('mobile-bridge-port')?.value || '28016', 10);
      if (!Number.isFinite(portVal) || portVal < 1024 || portVal > 65535) {
        toast('端口须在 1024~65535 之间');
        return;
      }
      const next = await api.saveMobileConfig({ bridgePort: portVal });
      if (next) applyState(next);
      toast(`已应用移动桥端口 ${portVal}`);
    };
  }
  if ($('mobile-pair-start-btn')) {
    $('mobile-pair-start-btn').onclick = async () => {
      const res = await api.startMobilePair();
      if (res) applyState(res);
      const code = res?.mobilePairResult?.code;
      toast(code ? `已签发一次性配对码：${code}` : '签发配对码失败');
    };
  }
  if ($('mobile-revoke-all-btn')) {
    $('mobile-revoke-all-btn').onclick = async () => {
      const next = await api.revokeMobileDevice('', true);
      if (next) applyState(next);
      toast('已吊销全部已配对移动设备令牌');
    };
  }
  if ($('mobile-relay-keygen-btn')) {
    $('mobile-relay-keygen-btn').onclick = async () => {
      const res = await api.generateMobileRelayKey(false);
      if (res) applyState(res);
      toast(res?.mobileRelayResult?.ok ? 'Ed25519 密钥对已就绪（私钥本地保存）' : (res?.mobileRelayResult?.error || '生成密钥失败'));
    };
  }
  if ($('mobile-relay-save-btn')) {
    $('mobile-relay-save-btn').onclick = async () => {
      const res = await api.saveMobileRelay({
        host: $('mobile-relay-host')?.value || '',
        username: $('mobile-relay-user')?.value || 'ubuntu',
        port: Number($('mobile-relay-port')?.value || 22),
        remotePort: Number($('mobile-relay-remote-port')?.value || 28016),
        hostFingerprint: $('mobile-relay-fingerprint')?.value?.trim() || '',
        enabled: Boolean(($('mobile-relay-host')?.value || '').trim()),
      });
      if (res) applyState(res);
      toast(res?.mobileRelayResult?.ok ? 'SSH 中继配置已校验并保存' : (res?.mobileRelayResult?.error || '保存中继配置失败'));
    };
  }
  if ($('mobile-relay-connect-btn')) {
    $('mobile-relay-connect-btn').onclick = async () => {
      const host = ($('mobile-relay-host')?.value || '').trim();
      const username = ($('mobile-relay-user')?.value || 'ubuntu').trim();
      const port = Number($('mobile-relay-port')?.value || 22);
      const remotePort = Number($('mobile-relay-remote-port')?.value || 28016);
      if (host) {
        await api.saveMobileRelay({ host, username, port, remotePort, enabled: true });
      }
      const res = await api.connectMobileRelay({ host, port });
      if (res) applyState(res);
      const r = res?.relayConnectResult;
      if (r && !r.canceled) {
        toast(r.ok ? `已验证指纹并建立 ssh -R 隧道 (${r.fingerprint || ''})` : (r.error || '建立 SSH 隧道失败'));
      }
    };
  }
  if ($('mobile-relay-disconnect-btn')) {
    $('mobile-relay-disconnect-btn').onclick = async () => {
      const res = await api.disconnectMobileRelay();
      if (res) applyState(res);
      toast('已断开 SSH 反向穿透隧道');
    };
  }
  if ($('mobile-relay-copy-cmd-btn')) {
    $('mobile-relay-copy-cmd-btn').onclick = async () => {
      const cmd = state?.epoch5?.mobile?.relay?.deployCommand || '';
      if (!cmd) {
        toast('请先生成 Ed25519 公钥后再复制部署指令');
        return;
      }
      await api.copyText(cmd);
      toast('已复制服务器端受限 SSH authorized_keys 部署指令');
    };
  }
  if ($('updater-check-btn')) {
    $('updater-check-btn').onclick = async () => {
      const res = await api.checkSelfUpdate();
      if (res) applyState(res);
      const u = res?.updaterResult;
      if (u?.ok) {
        toast(u.hasUpdate ? `发现新版本 v${u.latestVersion}` : `当前已是最新版本 v${u.currentVersion}`);
      } else {
        toast(u?.error || '版本检查失败');
      }
    };
  }
  if ($('updater-copy-url-btn')) {
    $('updater-copy-url-btn').onclick = async () => {
      const url = state?.epoch5?.updater?.releaseUrl || 'https://github.com/hoshinohatsuka/Antigravity-Tools/releases';
      await api.copyText(url);
      toast('已复制 Release 发布页链接');
    };
  }

  function renderOnboardingCard(snap) {
    const card = $('hub-onboarding-card');
    if (!card) return;
    if (state?.hub?.firstRunModeChosen === false) {
      card.hidden = true;
      return;
    }
    const s = snap || state?.onboarding;
    const visible = Boolean(s && (s.state === 'SPOTLIGHT' || s.state === 'CONTEXTUAL_HINT' || s.spotlightVisible));
    card.hidden = !visible;
    if (!visible || !s.currentStep) return;
    if ($('onboarding-step-badge')) $('onboarding-step-badge').textContent = `${s.stepIndex + 1} / ${s.totalSteps}`;
    if ($('onboarding-title')) $('onboarding-title').textContent = s.currentStep.title || '';
    if ($('onboarding-hint')) $('onboarding-hint').textContent = s.currentStep.hint || '';
    if ($('onboarding-next-btn')) {
      $('onboarding-next-btn').textContent = s.stepIndex + 1 >= s.totalSteps ? '完成引导 ✓' : '下一步 →';
    }
  }

  if ($('onboarding-next-btn')) {
    $('onboarding-next-btn').onclick = async () => {
      const res = await api.onboardingAction('next');
      if (res) applyState(res);
      if (res?.onboarding?.state === 'DONE') {
        toast('已完成首次使用引导，随时可在「连接与系统」重播');
      }
    };
  }
  if ($('onboarding-skip-btn')) {
    $('onboarding-skip-btn').onclick = async () => {
      const res = await api.onboardingAction('skip');
      if (res) applyState(res);
      toast('已跳过新手引导');
    };
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPreviewAtmo();
    else if (state) syncPreviewAtmo(state.skin?.settings?.wallpaperEnabled !== false ? (state.skin?.settings?.wallpaperAtmosphere || 'off') : 'off');
  });

  api.subscribe((next) => {
    applyState(next);
    if (next?.hub?.activeTab && next.hub.activeTab !== activeTab) {
      setTab(next.hub.activeTab);
    }
  });
  const initial = await api.get();
  if (initial) {
    applyState(initial);
    setTab(initial.hub?.activeTab || (initial.hub?.hubProfileMode === 'pro' ? 'presets' : 'wallpaper'));
    if (initial.hub?.firstRunModeChosen !== false && !initial.hub?.onboardingStatus && typeof api.onboardingAction === 'function') {
      const started = await api.onboardingAction('start');
      if (started) applyState(started);
    }
  }
})();
