/**
 * @file In-Host Muse Desk Character Stage + Clawd Pixel Crab + Drag Bridge (CDP Browser Bundle).
 * Ported & remediated from yuhaojie217/antigravity-community-kit (`theme/dist/renderer.js`) under MIT License:
 * - Zero outfit 404 storm: only `'claude'` & `'kanagawa'` fetch themed WebP outfits; other themes use `default/muse-*.png`
 * - Uses `.textContent` consistently; fixes `'氖基米'` typo -> `'哈基米'`
 * - Stops Muse pose & Clawd idle timers cleanly on `document.hidden` (`visibilitychange`) and `destroy()`
 * - Caches Clawd bounding rect via ResizeObserver/resize (zero per-mousemove `getBoundingClientRect` forced reflows)
 * - Routes 300ms long-press drag bridge cleanly via `window[binding]({ type: 'hakimi3d-drag-bridge', ... })`
 */

function installCommunityMuseClawd(cfg) {
  const own = String(cfg?.owner || '');
  const stateKey = '__agyCommunityMuseClawdV1';
  const prev = window[stateKey];
  if (prev && prev.owner && own && prev.owner !== own) return { conflict: true };
  if (prev && prev.owner === own) {
    return prev.update(cfg);
  }

  let currentCfg = cfg || {};
  const OUTFIT_THEMED = new Set(['claude', 'kanagawa']);
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const sigOpt = ac ? { signal: ac.signal } : undefined;
  const capOpt = ac ? { capture: true, signal: ac.signal } : true;

  // ==================== Muse Stage State ====================
  const IDLE_LINES = ['在呢，随时吩咐', '今天想推进哪件事？', '我在桌边守着啦', '有活随时叫我'];
  const WRITE_LINES = ['嘘，正在伏案构思…', '刷刷记笔记中', '马上理出头绪啦'];
  const LAPTOP_LINES = ['键盘都要敲火星子啦', '正在调工具跑任务…', '代码与命令飞速处理中'];
  const DONE_LINES = ['办妥啦！', '搞定收工～', '全部给你弄好啦'];
  const SLEEPY_LINES = ['趴桌眯一小会儿…', '叫我就立马醒', '呼噜…轻轻待机中'];

  let stageEl = null;
  let imgEl = null;
  let pillEl = null;
  let pillTextEl = null;
  let sayEl = null;
  let sayTimer = 0;
  let animTimer = 0;
  let animToggle = false;
  let currentMode = 'idle';
  let wasBusy = false;
  let busyStartedAt = 0;
  let lastMuseLayoutKey = '';
  let museOffsetX = 0;
  let composerResizeObs = null;
  let petDragSuppressClick = false;
  let petBridgeDetached = false;
  let museMo = null;
  let unsubSharedMo = null;
  let museRaf = 0;

  // ==================== Clawd State ====================
  const CLAWD_STATES = ['idle', 'thinking', 'done'];
  let clawdWired = false;
  let clawdState = 'idle';
  let clawdAnticTimer = 0;
  let clawdSleepTimer = 0;
  let clawdDoneTimer = 0;
  let clawdBlinkTimer = 0;
  let clawdBlinkHoldTimer = 0;
  let clawdBusyTimer = 0;
  let clawdLastBusy = false;
  let clawdPendingBusy = false;
  let clawdResizeObs = null;
  let clawdCachedRect = { left: 0, top: 0, width: 64, height: 48 };
  let clawdBlinkQueued = false;

  const STYLE_CSS = `
#hakimi-muse-stage {
  position: fixed;
  z-index: 6;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  user-select: none;
  transform: translateX(-50%);
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease;
}
#hakimi-muse-stage.yield-hidden { opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; }
#hakimi-muse-stage.pet-detached #hakimi-muse-wrap,
#hakimi-muse-stage.pet-detached #hakimi-muse-pill { opacity: 0 !important; pointer-events: none !important; transform: translateY(-6px) scale(0.92); }
#hakimi-muse-wrap {
  width: 92px; height: 92px; border-radius: 50%; overflow: hidden;
  display: flex; align-items: flex-end; justify-content: center; position: relative; pointer-events: auto;
  background: radial-gradient(circle at 50% 38%, rgba(255,255,255,0.98) 0%, rgba(246,241,255,0.96) 72%, rgba(235,226,255,0.96) 100%);
  border: 1.5px solid rgba(130, 102, 210, 0.28);
  box-shadow: 0 6px 18px rgba(20, 24, 42, 0.14), 0 0 0 2px rgba(255, 255, 255, 0.82);
  cursor: pointer;
}
html[data-agy-ck-dark="1"] #hakimi-muse-wrap,
html.dark #hakimi-muse-wrap,
body.theme-dark #hakimi-muse-wrap {
  background: radial-gradient(circle at 50% 38%, rgba(42,46,62,0.96) 0%, rgba(28,32,44,0.96) 100%);
  border-color: rgba(167,139,250,0.38);
  box-shadow: 0 6px 20px rgba(0,0,0,0.44), 0 0 0 2px rgba(30,34,46,0.84);
}
#hakimi-muse-img { width: 108px; height: 88px; object-fit: contain; transform: translateY(-2px); pointer-events: auto; }
#hakimi-muse-pill {
  position: absolute; left: calc(100% + 10px); top: 24px; pointer-events: auto;
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
  background: var(--gs-pop-bg, #ffffff); border: 1px solid var(--gs-line, rgba(15,23,42,0.12));
  color: var(--gs-ink, #1f2328); font-size: 11px; font-weight: 600; white-space: nowrap;
  box-shadow: 0 4px 12px rgba(15,23,42,0.10); cursor: pointer;
}
html[data-agy-ck-dark="1"] #hakimi-muse-pill,
html.dark #hakimi-muse-pill { background: #1e2430; color: #e8edf4; border-color: rgba(255,255,255,0.14); }
.muse-pulse-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--gs-accent, #1a73e8); }
#hakimi-muse-mini {
  display: none; pointer-events: auto; padding: 4px 10px; border-radius: 999px;
  background: var(--gs-pop-bg, #ffffff); border: 1px solid var(--gs-line, rgba(15,23,42,0.14));
  font-size: 11px; font-weight: 700; gap: 5px; cursor: pointer;
}
#hakimi-muse-stage.collapsed #hakimi-muse-wrap,
#hakimi-muse-stage.collapsed #hakimi-muse-pill { display: none; }
#hakimi-muse-stage.collapsed #hakimi-muse-mini { display: inline-flex; align-items: center; }
#hakimi-say {
  position: fixed; z-index: 999992; display: none; padding: 6px 11px; border-radius: 12px;
  background: var(--gs-pop-bg, #ffffff); border: 1px solid var(--gs-line, rgba(15,23,42,0.14));
  color: var(--gs-ink, #1f2328); font-size: 12px; font-weight: 500;
  box-shadow: 0 8px 20px rgba(15,23,42,0.12); transform: translateX(-50%); pointer-events: none;
}
html[data-agy-ck-dark="1"] #hakimi-say,
html.dark #hakimi-say { background: #1c222e; color: #edf0f7; border-color: rgba(255,255,255,0.14); }
#agy-claude-robot {
  position: absolute; right: 18px; top: -22px; width: 42px; height: 32px;
  pointer-events: none; z-index: 9; transition: transform 0.2s ease, opacity 0.2s ease;
}
#agy-claude-robot.clawd-sleep { opacity: 0.65; transform: translateY(4px) scale(0.94); }
#agy-claude-robot.clawd-blink .clawd-eye { transform: scaleY(0.15); transform-origin: center; }
#agy-claude-robot.clawd-hop-act { transform: translateY(-6px); }
#agy-claude-robot.clawd-celebrate { transform: translateY(-8px) scale(1.08); }
`;

  function ensureStyle() {
    if (document.getElementById('agy-muse-clawd-style')) return;
    const st = document.createElement('style');
    st.id = 'agy-muse-clawd-style';
    st.setAttribute('data-agy-tools-ui', '1');
    st.textContent = STYLE_CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function emitAction(msg) {
    const binding = String(currentCfg.binding || '__agyToolsSend');
    window[binding]?.(JSON.stringify({ owner: own, ...msg }));
  }

  function outfitUrlForPose(poseKey) {
    const origin = String(currentCfg.mediaOrigin || '');
    const token = String(currentCfg.mediaToken || '');
    if (!origin || !token) return '';
    const activeTheme = document.documentElement.getAttribute('data-agy-community-theme') || currentCfg.themeId || 'off';
    if (OUTFIT_THEMED.has(activeTheme)) {
      return `${origin}/community-outfits/${encodeURIComponent(activeTheme)}/muse-${encodeURIComponent(poseKey)}.webp?token=${encodeURIComponent(token)}`;
    }
    return `${origin}/community-outfits/default/muse-${encodeURIComponent(poseKey)}.png?token=${encodeURIComponent(token)}`;
  }

  function dynamicUrlForAnim(animName) {
    const origin = String(currentCfg.mediaOrigin || '');
    const token = String(currentCfg.mediaToken || '');
    if (!origin || !token) return '';
    return `${origin}/community-outfits/dynamic/${encodeURIComponent(animName)}.webp?token=${encodeURIComponent(token)}`;
  }

  function isBusy() {
    if (document.querySelector(
      'button[data-testid="input-stop-button"], [data-testid="running-items-card"], .surface-composer button[aria-label*="停止"], .surface-composer button[aria-label*="Stop"], .surface-composer button[aria-label*="Cancel"]'
    )) {
      return true;
    }
    const ind = document.querySelector('main [class*="animate-spin"], main [class*="animate-pulse"]');
    return Boolean(ind && !ind.closest('#hakimi-muse-stage, #agy-pulse-drawer, #agy-codex-ctx-popover'));
  }

  function detectWorkMode() {
    let statusText = '';
    const candidates = document.querySelectorAll('[data-testid*="status"], [data-testid*="focus"], [class*="animate-pulse"]');
    for (let i = candidates.length - 1; i >= 0; i--) {
      const el = candidates[i];
      if (el.closest('#hakimi-muse-stage')) continue;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (t && t.length >= 2 && t.length <= 64) { statusText = t; break; }
    }
    const isCode = /终端|命令|运行|执行|脚本|代码|修改|编辑|写入|构建|测试|搜索|terminal|command|run|edit|write|build|test|mcp/i.test(statusText);
    const mode = isCode ? 'laptop' : (busyStartedAt > 0 && Math.floor((Date.now() - busyStartedAt) / 6500) % 2 === 1 ? 'laptop' : 'write');
    return {
      mode,
      label: statusText && statusText.length <= 26 ? statusText : (mode === 'laptop' ? '正在敲电脑处理…' : '正在伏案构思…'),
    };
  }

  function applyPoseFrame() {
    if (!imgEl || !currentCfg.museEnabled) return;
    const mode = currentMode;
    const poseKey = mode === 'laptop' ? (animToggle ? 'laptop2' : 'laptop1')
      : mode === 'write' ? (animToggle ? 'write2' : 'write1')
      : mode === 'done' ? 'done'
      : mode === 'sleepy' ? 'sleepy'
      : 'idle';
    const src = (mode !== 'sleepy' && currentCfg.museMode === 'dynamic')
      ? (dynamicUrlForAnim(mode === 'laptop' ? 'type' : mode === 'write' ? 'think' : mode) || outfitUrlForPose(poseKey))
      : outfitUrlForPose(poseKey);
    if (src && imgEl.getAttribute('src') !== src) imgEl.src = src;
  }

  function restartMuseLoop() {
    if (animTimer) { window.clearInterval(animTimer); animTimer = 0; }
    if (!currentCfg.museEnabled || document.hidden || currentCfg.performanceGuardEnabled) return;
    animTimer = window.setInterval(() => {
      if (document.hidden || !currentCfg.museEnabled) {
        if (animTimer) { window.clearInterval(animTimer); animTimer = 0; }
        return;
      }
      animToggle = !animToggle;
      if (currentMode === 'write' || currentMode === 'laptop') applyPoseFrame();
    }, 650);
  }

  function setMuseMode(nextMode, statusLabel) {
    currentMode = nextMode || 'idle';
    if (pillTextEl && statusLabel) pillTextEl.textContent = statusLabel;
    applyPoseFrame();
    emitAction({ type: 'hakimi3d-drag-bridge', action: 'sync-state', state: currentMode === 'sleepy' ? 'sleepy' : (currentMode === 'laptop' || currentMode === 'write' ? 'thinking' : currentMode) });
  }

  function say(text, ms = 2400) {
    if (!sayEl || !imgEl || !currentCfg.museEnabled) return;
    sayEl.textContent = text;
    const r = imgEl.getBoundingClientRect();
    sayEl.style.left = Math.round(r.left + r.width / 2) + 'px';
    sayEl.style.top = Math.max(44, Math.round(r.top - 36)) + 'px';
    sayEl.style.display = 'block';
    if (sayTimer) window.clearTimeout(sayTimer);
    sayTimer = window.setTimeout(() => {
      if (sayEl) sayEl.style.display = 'none';
      sayTimer = 0;
    }, ms);
  }

  function layoutMuseStage() {
    if (!stageEl || !currentCfg.museEnabled) return;
    const composer = document.querySelector('.surface-composer');
    if (!composer) {
      if (lastMuseLayoutKey !== 'hidden') {
        lastMuseLayoutKey = 'hidden';
        stageEl.style.display = 'none';
      }
      return;
    }
    const cr = composer.getBoundingClientRect();
    if (cr.width < 120 || cr.height <= 0) {
      stageEl.style.display = 'none';
      return;
    }
    const maxOff = Math.max(0, Math.round(cr.width * 0.4));
    const clampedOff = Math.max(-maxOff, Math.min(maxOff, Math.round(museOffsetX)));
    const centerX = Math.round(cr.left + cr.width / 2 + clampedOff);
    const topPx = 37;
    const key = centerX + ',' + topPx + ',' + (stageEl.classList.contains('collapsed') ? 1 : 0);
    if (key !== lastMuseLayoutKey) {
      lastMuseLayoutKey = key;
      stageEl.style.display = 'flex';
      stageEl.style.left = centerX + 'px';
      stageEl.style.top = topPx + 'px';
    }
  }

  function bindMuseDrag(el) {
    if (!el || el.__hakimiPetDragBound) return;
    el.__hakimiPetDragBound = true;
    let down = false;
    let moved = false;
    let dragArmed = false;
    let holdTimer = 0;
    let sx = 0, sy = 0, lx = 0, ly = 0, baseOffsetX = 0;
    let gestureId = '';

    const onMove = (e) => {
      if (!down) return;
      lx = e.screenX;
      ly = e.screenY;
      if (!moved && Math.hypot(lx - sx, ly - sy) >= 6) {
        moved = true;
        petDragSuppressClick = true;
      }
      if (dragArmed) {
        emitAction({
          type: 'hakimi3d-drag-bridge',
          action: 'move',
          pointer: { x: Math.round(lx), y: Math.round(ly) },
          gestureId,
        });
      } else if (moved) {
        museOffsetX = baseOffsetX + (lx - sx);
        layoutMuseStage();
      }
    };
    const onEnd = (e, cancelled) => {
      if (!down) return;
      down = false;
      if (holdTimer) { window.clearTimeout(holdTimer); holdTimer = 0; }
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onCancel, true);
      if (dragArmed) {
        dragArmed = false;
        emitAction({
          type: 'hakimi3d-drag-bridge',
          action: cancelled ? 'cancel' : 'release',
          pointer: { x: Math.round(e.screenX || lx), y: Math.round(e.screenY || ly) },
          gestureId,
        });
      }
    };
    const onUp = (e) => onEnd(e, false);
    const onCancel = (e) => onEnd(e, true);

    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || petBridgeDetached) return;
      down = true;
      moved = false;
      dragArmed = false;
      petDragSuppressClick = false;
      sx = lx = e.screenX;
      sy = ly = e.screenY;
      baseOffsetX = museOffsetX;
      gestureId = 'host-' + Date.now();
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onCancel, true);
      holdTimer = window.setTimeout(() => {
        if (!down || dragArmed) return;
        dragArmed = true;
        petDragSuppressClick = true;
        const r = el.getBoundingClientRect();
        emitAction({
          type: 'hakimi3d-drag-bridge',
          action: 'press',
          pointer: { x: Math.round(lx), y: Math.round(ly) },
          dockRect: { x: Math.round(window.screenX + r.left), y: Math.round(window.screenY + r.top), width: Math.round(r.width), height: Math.round(r.height) },
          gestureId,
        });
      }, 300);
    });
  }

  function mountMuseStage() {
    if (!currentCfg.museEnabled) return;
    ensureStyle();
    stageEl = document.getElementById('hakimi-muse-stage');
    if (stageEl) {
      imgEl = document.getElementById('hakimi-muse-img');
      pillEl = document.getElementById('hakimi-muse-pill');
      pillTextEl = pillEl?.querySelector('.muse-pill-txt') || null;
      sayEl = document.getElementById('hakimi-say');
      layoutMuseStage();
      return;
    }

    stageEl = document.createElement('div');
    stageEl.id = 'hakimi-muse-stage';
    stageEl.className = 'notranslate';
    stageEl.setAttribute('data-agy-tools-ui', '1');

    const wrap = document.createElement('div');
    wrap.id = 'hakimi-muse-wrap';
    imgEl = document.createElement('img');
    imgEl.id = 'hakimi-muse-img';
    imgEl.alt = '哈基米';
    imgEl.draggable = false;
    imgEl.title = '左键对话 · 长按拖出桌面 · 双击打盹 · 右键折叠';
    imgEl.src = outfitUrlForPose('idle');
    wrap.appendChild(imgEl);

    pillEl = document.createElement('div');
    pillEl.id = 'hakimi-muse-pill';
    pillEl.innerHTML = '<span class="muse-pulse-dot"></span><span class="muse-pill-txt">待命中</span>';
    pillTextEl = pillEl.querySelector('.muse-pill-txt');

    const mini = document.createElement('div');
    mini.id = 'hakimi-muse-mini';
    mini.innerHTML = '<span style="color:var(--gs-accent,#1a73e8)">✦</span><span>哈基米</span>';
    mini.addEventListener('click', (e) => {
      e.stopPropagation();
      stageEl?.classList.remove('collapsed');
      layoutMuseStage();
    });

    imgEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (petDragSuppressClick) { petDragSuppressClick = false; return; }
      const pool = currentMode === 'laptop' ? LAPTOP_LINES : currentMode === 'write' ? WRITE_LINES : currentMode === 'done' ? DONE_LINES : currentMode === 'sleepy' ? SLEEPY_LINES : IDLE_LINES;
      say(pool[Math.floor(Math.random() * pool.length)]);
    });
    imgEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      setMuseMode(currentMode === 'sleepy' ? 'idle' : 'sleepy', currentMode === 'sleepy' ? '醒啦' : '打盹中…');
    });
    imgEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      stageEl?.classList.add('collapsed');
      layoutMuseStage();
    });
    bindMuseDrag(imgEl);

    sayEl = document.createElement('div');
    sayEl.id = 'hakimi-say';
    sayEl.className = 'notranslate';
    sayEl.setAttribute('data-agy-tools-ui', '1');

    stageEl.append(wrap, pillEl, mini);
    document.body?.appendChild(stageEl);
    document.body?.appendChild(sayEl);

    const comp = document.querySelector('.surface-composer');
    if (comp && typeof ResizeObserver !== 'undefined' && !composerResizeObs) {
      composerResizeObs = new ResizeObserver(() => layoutMuseStage());
      composerResizeObs.observe(comp);
    }
    restartMuseLoop();
    layoutMuseStage();
  }

  function unmountMuseStage() {
    if (animTimer) { window.clearInterval(animTimer); animTimer = 0; }
    if (sayTimer) { window.clearTimeout(sayTimer); sayTimer = 0; }
    if (composerResizeObs) { try { composerResizeObs.disconnect(); } catch {} composerResizeObs = null; }
    document.getElementById('hakimi-muse-stage')?.remove();
    document.getElementById('hakimi-say')?.remove();
    stageEl = imgEl = pillEl = pillTextEl = sayEl = null;
    lastMuseLayoutKey = '';
  }

  // ==================== Clawd Pixel Crab ====================
  function clawdActive() {
    return Boolean(currentCfg.clawdEnabled) && !document.hidden && !currentCfg.performanceGuardEnabled;
  }

  function clearClawdTimers() {
    [clawdAnticTimer, clawdSleepTimer, clawdDoneTimer, clawdBlinkTimer, clawdBlinkHoldTimer, clawdBusyTimer].forEach((id) => {
      if (id) window.clearTimeout(id);
    });
    clawdAnticTimer = clawdSleepTimer = clawdDoneTimer = clawdBlinkTimer = clawdBlinkHoldTimer = clawdBusyTimer = 0;
  }

  function refreshClawdRect() {
    const bot = document.getElementById('agy-claude-robot');
    if (!bot || !bot.isConnected) return;
    const r = bot.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) clawdCachedRect = { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  function clawdSetState(state) {
    if (!CLAWD_STATES.includes(state)) return;
    const bot = document.getElementById('agy-claude-robot');
    clawdState = state;
    if (clawdDoneTimer) { window.clearTimeout(clawdDoneTimer); clawdDoneTimer = 0; }
    if (bot) {
      bot.dataset.state = state;
      if (state === 'thinking' || state === 'done') bot.classList.remove('clawd-sleep');
    }
    if (state === 'done') {
      clawdDoneTimer = window.setTimeout(() => { clawdDoneTimer = 0; if (clawdState === 'done') clawdSetState('idle'); }, 900);
    } else if (state === 'idle') {
      clawdResetSleep();
    }
  }

  function clawdPlay(cls, ms) {
    const bot = document.getElementById('agy-claude-robot');
    if (!bot) return;
    bot.classList.remove(cls);
    void bot.offsetWidth;
    bot.classList.add(cls);
    window.setTimeout(() => { document.getElementById('agy-claude-robot')?.classList.remove(cls); }, ms);
  }

  function clawdScheduleBlink() {
    if (clawdBlinkTimer) window.clearTimeout(clawdBlinkTimer);
    if (!clawdActive()) return;
    clawdBlinkTimer = window.setTimeout(() => {
      clawdBlinkTimer = 0;
      const bot = document.getElementById('agy-claude-robot');
      if (bot && clawdActive() && !bot.classList.contains('clawd-sleep')) {
        bot.classList.add('clawd-blink');
        clawdBlinkHoldTimer = window.setTimeout(() => {
          clawdBlinkHoldTimer = 0;
          document.getElementById('agy-claude-robot')?.classList.remove('clawd-blink');
        }, 120);
      }
      clawdScheduleBlink();
    }, 2500 + Math.random() * 3500);
  }

  function clawdScheduleAntic() {
    if (clawdAnticTimer) window.clearTimeout(clawdAnticTimer);
    if (!clawdActive()) return;
    clawdAnticTimer = window.setTimeout(() => {
      clawdAnticTimer = 0;
      const bot = document.getElementById('agy-claude-robot');
      if (bot && clawdActive() && clawdState === 'idle' && !bot.classList.contains('clawd-sleep')) {
        clawdPlay('clawd-hop-act', 520);
      }
      clawdScheduleAntic();
    }, 10000 + Math.random() * 8000);
  }

  function clawdResetSleep() {
    if (clawdSleepTimer) window.clearTimeout(clawdSleepTimer);
    const bot = document.getElementById('agy-claude-robot');
    if (bot?.classList.contains('clawd-sleep')) bot.classList.remove('clawd-sleep');
    if (!clawdActive()) return;
    clawdSleepTimer = window.setTimeout(() => {
      const b = document.getElementById('agy-claude-robot');
      if (b && clawdActive() && clawdState === 'idle') b.classList.add('clawd-sleep');
    }, 90000);
  }

  function mountClawd() {
    if (!currentCfg.clawdEnabled) return;
    ensureStyle();
    const composer = document.querySelector('.surface-composer');
    if (!composer) return;
    let bot = document.getElementById('agy-claude-robot');
    if (!bot) {
      bot = document.createElement('div');
      bot.id = 'agy-claude-robot';
      bot.className = 'notranslate';
      bot.setAttribute('aria-hidden', 'true');
      bot.setAttribute('data-agy-tools-ui', '1');
      bot.dataset.state = clawdState;
      bot.innerHTML =
        '<svg viewBox="0 0 42 32" width="42" height="32" fill="none">' +
          '<rect x="6" y="6" width="30" height="18" rx="4" fill="#D97757"/>' +
          '<rect x="2" y="12" width="5" height="6" rx="2" fill="#D97757"/>' +
          '<rect x="35" y="12" width="5" height="6" rx="2" fill="#D97757"/>' +
          '<rect x="10" y="24" width="4" height="5" rx="1" fill="#C15F3C"/>' +
          '<rect x="28" y="24" width="4" height="5" rx="1" fill="#C15F3C"/>' +
          '<g class="clawd-eyes">' +
            '<rect class="clawd-eye" x="13" y="12" width="4" height="5" rx="1" fill="#1F2328"/>' +
            '<rect class="clawd-eye" x="25" y="12" width="4" height="5" rx="1" fill="#1F2328"/>' +
          '</g>' +
        '</svg>';
      composer.appendChild(bot);
    } else if (bot.parentElement !== composer) {
      composer.appendChild(bot);
    }
    refreshClawdRect();
    if (typeof ResizeObserver !== 'undefined' && !clawdResizeObs) {
      clawdResizeObs = new ResizeObserver(refreshClawdRect);
      clawdResizeObs.observe(bot);
    }
    if (!clawdWired) {
      clawdWired = true;
      document.addEventListener('mousemove', (ev) => {
        if (!clawdActive() || clawdBlinkQueued) return;
        clawdBlinkQueued = true;
        window.requestAnimationFrame(() => {
          clawdBlinkQueued = false;
          const b = document.getElementById('agy-claude-robot');
          if (!b || b.classList.contains('clawd-sleep')) return;
          const eyes = b.querySelector('.clawd-eyes');
          if (!eyes) return;
          const dx = ev.clientX - (clawdCachedRect.left + clawdCachedRect.width / 2);
          const dy = ev.clientY - (clawdCachedRect.top + clawdCachedRect.height / 2);
          const d = Math.hypot(dx, dy) || 1;
          const k = Math.min(1, d / 300);
          eyes.style.transform = 'translate(' + Math.round((dx / d) * 2 * k) + 'px,' + Math.round((dy / d) * 1 * k) + 'px)';
        });
      }, { passive: true, ...(sigOpt || {}) });
    }
    clawdScheduleBlink();
    clawdScheduleAntic();
    clawdResetSleep();
  }

  function unmountClawd() {
    clearClawdTimers();
    if (clawdResizeObs) { try { clawdResizeObs.disconnect(); } catch {} clawdResizeObs = null; }
    document.getElementById('agy-claude-robot')?.remove();
    clawdWired = false;
  }

  function syncActivityAndMount() {
    if (currentCfg.museEnabled) {
      mountMuseStage();
      const busyNow = isBusy();
      if (busyNow) {
        if (!wasBusy) busyStartedAt = Date.now();
        wasBusy = true;
        const act = detectWorkMode();
        setMuseMode(act.mode, act.label);
      } else if (wasBusy) {
        wasBusy = false;
        setMuseMode('done', '搞定啦！');
      }
      layoutMuseStage();
    } else {
      unmountMuseStage();
    }

    if (currentCfg.clawdEnabled) {
      mountClawd();
      const busyNow = isBusy();
      if (busyNow !== clawdPendingBusy) {
        clawdPendingBusy = busyNow;
        if (clawdBusyTimer) window.clearTimeout(clawdBusyTimer);
        clawdBusyTimer = window.setTimeout(() => {
          clawdBusyTimer = 0;
          const stable = isBusy();
          if (stable !== clawdLastBusy) {
            clawdLastBusy = stable;
            clawdSetState(stable ? 'thinking' : 'done');
          }
        }, 150);
      }
    } else {
      unmountClawd();
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (animTimer) { window.clearInterval(animTimer); animTimer = 0; }
      clearClawdTimers();
    } else {
      restartMuseLoop();
      if (clawdActive()) {
        clawdScheduleBlink();
        clawdScheduleAntic();
        clawdResetSleep();
      }
    }
  }, sigOpt);

  window.addEventListener('resize', () => {
    refreshClawdRect();
    layoutMuseStage();
  }, sigOpt);

  if (window.__agySharedObserverV1 && typeof window.__agySharedObserverV1.subscribe === 'function') {
    unsubSharedMo = window.__agySharedObserverV1.subscribe('community-muse-clawd', () => {
      syncActivityAndMount();
    });
  } else if (typeof MutationObserver !== 'undefined' && document.body) {
    museMo = new MutationObserver(() => {
      if (museRaf) return;
      museRaf = window.requestAnimationFrame(() => {
        museRaf = 0;
        syncActivityAndMount();
      });
    });
    museMo.observe(document.body, { childList: true, subtree: true });
  }

  function destroy() {
    if (ac) ac.abort();
    if (museRaf) { window.cancelAnimationFrame(museRaf); museRaf = 0; }
    if (unsubSharedMo) { try { unsubSharedMo(); } catch {} unsubSharedMo = null; }
    if (museMo) { try { museMo.disconnect(); } catch {} museMo = null; }
    unmountMuseStage();
    unmountClawd();
    document.getElementById('agy-muse-clawd-style')?.remove();
    delete window[stateKey];
  }

  window[stateKey] = {
    owner: own,
    update(nextCfg) {
      currentCfg = nextCfg || {};
      if (!currentCfg.museEnabled && !currentCfg.clawdEnabled) {
        destroy();
        return { museEnabled: false, clawdEnabled: false };
      }
      if (currentCfg.petBridgeDetached !== undefined) {
        petBridgeDetached = Boolean(currentCfg.petBridgeDetached);
        document.getElementById('hakimi-muse-stage')?.classList.toggle('pet-detached', petBridgeDetached);
      }
      syncActivityAndMount();
      return { museEnabled: Boolean(currentCfg.museEnabled), clawdEnabled: Boolean(currentCfg.clawdEnabled) };
    },
    setDetached(d) {
      petBridgeDetached = Boolean(d);
      document.getElementById('hakimi-muse-stage')?.classList.toggle('pet-detached', petBridgeDetached);
    },
    destroy,
  };

  if (!currentCfg.museEnabled && !currentCfg.clawdEnabled) {
    destroy();
    return { museEnabled: false, clawdEnabled: false };
  }
  syncActivityAndMount();
  return { museEnabled: Boolean(currentCfg.museEnabled), clawdEnabled: Boolean(currentCfg.clawdEnabled) };
}

function buildCommunityMuseClawdBootstrapScript(options = {}) {
  const {
    owner = '',
    binding = '__agyToolsSend',
    museEnabled = false,
    clawdEnabled = false,
    museMode = 'static',
    themeId = 'off',
    mediaOrigin = '',
    mediaToken = '',
    performanceGuardEnabled = false,
  } = options;
  const own = JSON.stringify(String(owner || ''));
  if (!museEnabled && !clawdEnabled) {
    return `(window.__agyCommunityMuseClawdV1?.owner===${own}?window.__agyCommunityMuseClawdV1.destroy():null)`;
  }
  return `(${installCommunityMuseClawd.toString()})(${JSON.stringify({
    owner: String(owner || ''),
    binding: String(binding || '__agyToolsSend'),
    museEnabled: Boolean(museEnabled),
    clawdEnabled: Boolean(clawdEnabled),
    museMode: museMode || 'static',
    themeId,
    mediaOrigin,
    mediaToken,
    performanceGuardEnabled: Boolean(performanceGuardEnabled),
  })})`;
}

module.exports = {
  installCommunityMuseClawd,
  buildCommunityMuseClawdBootstrapScript,
};
