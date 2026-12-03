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

  function toast(msg) {
    const el = $('saved-toast');
    if (!el) return;
    el.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.textContent = ''; }, 2400);
  }

  function hexToRgba(hex, alphaPct) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return hex;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const a = Math.max(0.05, Math.min(1, Number(alphaPct ?? 100) / 100));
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
    grid.innerHTML = '';
    for (const [id, preset] of Object.entries(skin.presets)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn' + (skin.settings.uiPreset === id ? ' active' : '');
      const sw = document.createElement('span');
      sw.className = 'preset-swatch';
      sw.style.background = preset.dark.accentColor;
      const lbl = document.createElement('span');
      lbl.textContent = preset.label;
      btn.append(sw, lbl);
      btn.onclick = async () => {
        const next = await api.saveSkin({
          uiColorCustomEnabled: true,
          uiPreset: id,
          uiPalettes: { dark: { ...preset.dark }, light: { ...preset.light } },
        });
        applyState(next);
        toast('已应用预设');
      };
      grid.append(btn);
    }
  }

  function renderWallpaperList(skin) {
    const list = $('wallpaper-list');
    if (!list) return;
    list.innerHTML = '';
    const activeId = skin.activeResolvedId || skin.settings.activeWallpaper || 'builtin';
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

  function renderPreview(data) {
    const skin = data.skin;
    const s = skin.settings;
    const mockApp = $('mock-app');
    mockApp.dataset.theme = previewTheme;
    mockApp.dataset.view = previewView;

    $('mock-welcome').hidden = previewView !== 'welcome';
    $('mock-chat').hidden = previewView !== 'chat';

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

    $('preview-scrim').style.background = `rgba(18,13,30,${((s.scrim ?? 12) / 100).toFixed(2)})`;

    // Palette preview
    const pal = s.uiColorCustomEnabled
      ? (previewTheme === 'dark' ? s.uiPalettes.dark : s.uiPalettes.light)
      : (previewTheme === 'dark' ? skin.presets['dream-violet'].dark : skin.presets['dream-violet'].light);

    mockApp.style.setProperty('--p-sidebar', hexToRgba(pal.sidebarBg, pal.sidebarAlpha));
    mockApp.style.setProperty('--p-workspace', pal.workspaceBg);
    mockApp.style.setProperty('--p-composer', hexToRgba(pal.composerBg, pal.composerAlpha));
    mockApp.style.setProperty('--p-reading', s.outputMode === 'glass' ? hexToRgba(pal.readingBg, pal.readingAlpha) : 'transparent');
    mockApp.style.setProperty('--p-accent', pal.accentColor);
    mockApp.style.setProperty('--p-selected', hexToRgba(pal.accentColor, 0.25));
    mockApp.style.setProperty('--p-border', hexToRgba(pal.accentColor, 0.3));
    if (s.uiColorCustomEnabled && pal.textColorEnabled && pal.textColor) {
      mockApp.style.color = pal.textColor;
    } else {
      mockApp.style.color = '';
    }

    // Greeting preview
    const greetEl = $('mock-greeting');
    if (s.greetingsEnabled && Array.isArray(s.greetingsList) && s.greetingsList.length) {
      const hr = new Date().getHours();
      const tod = hr >= 5 && hr < 11 ? '早上好' : hr < 14 ? '中午好' : hr < 18 ? '下午好' : '晚上好';
      greetEl.textContent = s.greetingsList[0].replace(/\{user\}/g, 'hoshi').replace(/\{time\}/g, tod);
    } else {
      greetEl.textContent = "Good to see you, hoshi. What's next?";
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

    $('version-badge').textContent = 'v' + (data.version || '0.4.0');
    $('host-dot').className = 'dot' + (st.connected ? ' ok' : '');
    $('host-title').textContent = st.connected ? (st.applied ? '已接入 Antigravity' : '宿主已连接') : '未检测到宿主';
    $('host-status').textContent = st.message || '等待 Antigravity';
    $('host-theme-note').textContent = '宿主当前主题：' + (st.connected ? (st.hostDark ? '🌙 深色模式（自动同步中）' : '☀ 浅色模式（自动同步中）') : '待连接检测');

    // Quick switches
    $('quick-skin').checked = Boolean(s.enabled);
    $('quick-cat').checked = Boolean(data.hub.catPetEnabled);
    $('quick-hachimi').checked = Boolean(data.hub.hachimiPetEnabled);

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
    $('col-composerBg').value = activePal.composerBg;
    $('col-composerAlpha').value = activePal.composerAlpha;
    $('out-composerAlpha').textContent = activePal.composerAlpha + '%';
    $('col-readingBg').value = activePal.readingBg;
    $('col-readingAlpha').value = activePal.readingAlpha;
    $('out-readingAlpha').textContent = activePal.readingAlpha + '%';
    $('col-accentColor').value = activePal.accentColor;
    $('col-textColorEnabled').checked = Boolean(activePal.textColorEnabled);
    $('col-textColor').value = activePal.textColor;

    // Tab 3: Greetings
    $('greetings-enabled').checked = Boolean(s.greetingsEnabled);
    document.querySelectorAll('[data-greetings-order]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.greetingsOrder === s.greetingsOrder)));
    if (document.activeElement !== $('greetings-textarea')) {
      $('greetings-textarea').value = (s.greetingsList || []).join('\n');
    }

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
    }

    // Tab 5: Hachimi
    $('pet-hachimi-enabled').checked = Boolean(data.hub.hachimiPetEnabled);
    if (data.hachimi?.settings) {
      const hs = data.hachimi.settings;
      $('hachimi-scheme').value = hs.scheme || 'astral';
      $('hachimi-scale').value = Math.round((hs.scale ?? 0.95) * 100);
      $('hachimi-scale-out').textContent = Math.round((hs.scale ?? 0.95) * 100) + '%';
      $('hachimi-opacity').value = Math.round((hs.opacity ?? 1) * 100);
      $('hachimi-opacity-out').textContent = Math.round((hs.opacity ?? 1) * 100) + '%';
      $('hachimi-roam').checked = hs.roam === 'free';
      $('hachimi-sound').checked = hs.soundOn !== false;
      $('hachimi-click-through').checked = Boolean(data.hachimi.clickThroughLocked);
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

    renderPreview(data);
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

  // Quick switches
  $('quick-skin').onchange = async (e) => applyState(await api.saveSkin({ enabled: e.target.checked }));
  $('quick-cat').onchange = async (e) => applyState(await api.toggleCat(e.target.checked));
  $('quick-hachimi').onchange = async (e) => applyState(await api.toggleHachimi(e.target.checked));

  // Tab 1 bindings
  $('skin-enabled').onchange = async (e) => applyState(await api.saveSkin({ enabled: e.target.checked }));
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
  for (const id of ['sidebarAlpha', 'composerAlpha', 'readingAlpha']) {
    $('col-' + id).oninput = (e) => {
      $('out-' + id).textContent = e.target.value + '%';
      updatePaletteField(id, Number(e.target.value));
    };
  }
  $('col-textColorEnabled').onchange = (e) => updatePaletteField('textColorEnabled', e.target.checked);
  $('reset-colors').onclick = async () => {
    if (!state) return;
    const p = state.skin.presets['dream-violet'];
    applyState(await api.saveSkin({ uiPreset: 'dream-violet', uiPalettes: { dark: { ...p.dark }, light: { ...p.light } } }));
    toast('已恢复默认配色');
  };

  // Tab 3: Greetings
  $('greetings-enabled').onchange = async (e) => applyState(await api.saveSkin({ greetingsEnabled: e.target.checked }));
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

  // Tab 5: Pets
  $('pet-cat-enabled').onchange = async (e) => applyState(await api.toggleCat(e.target.checked));
  $('pet-hachimi-enabled').onchange = async (e) => applyState(await api.toggleHachimi(e.target.checked));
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
  $('cat-dock-left').onclick = () => api.catCommand('dock-left');
  $('cat-dock-right').onclick = () => api.catCommand('dock-right');
  $('cat-reset').onclick = () => api.catCommand('reset');
  $('cat-react').onclick = () => api.catCommand('preview-reaction');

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
  $('hachimi-reset').onclick = () => api.hachimiCommand('resetPosition');
  $('hachimi-stats').onclick = () => api.hachimiCommand('openStats');
  $('hachimi-sub-spawn').onclick = () => api.hachimiCommand('spawnTestSubagent');
  $('hachimi-sub-clear').onclick = () => api.hachimiCommand('clearSubagents');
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
  $('sys-disable-skin').onclick = async () => { applyState(await api.saveSkin({ enabled: false, greetingsEnabled: false })); toast('宿主已还原'); };
  $('sys-quit').onclick = () => api.systemAction('quit');

  api.subscribe((next) => applyState(next));
  const initial = await api.get();
  if (initial) {
    applyState(initial);
    setTab(initial.hub?.activeTab || 'wallpaper');
  }
})();
