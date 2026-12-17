/**
 * @file Lightweight Community 6-Theme Rotary Dial & Topbar Pill (CDP Browser Bundle).
 * Ported & remediated from yuhaojie217/antigravity-community-kit under MIT License:
 * - Drops duplicate 4-tab modal & network update checks (settings live natively in Tools Hub & Tray)
 * - 6 themes evenly mapped (60 deg step): google, nebula, kanagawa, bauhaus, claude, edgerunners + off reset
 * - Bidirectional sync via `window[binding]({ type: 'community-dial-action', themeId, edgerunnersVariant })`
 */

function installCommunityDial(cfg) {
  const own = String(cfg?.owner || '');
  const stateKey = '__agyCommunityDialV1';
  const prev = window[stateKey];
  if (prev && prev.owner && own && prev.owner !== own) return { conflict: true };
  if (prev && prev.owner === own) {
    return prev.update(cfg);
  }

  let currentCfg = cfg || {};
  let dialAngle = 0;
  let dialActiveIdx = -1;
  let open = false;
  let mo = null;
  let unsubSharedMo = null;
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const sigOpt = ac ? { signal: ac.signal } : undefined;
  const capOpt = ac ? { capture: true, signal: ac.signal } : true;

  const DIAL_THEMES = [
    { id: 'google', short: '棱镜', say: 'Google 棱镜', sliceBg: '#D8E7FD', sliceInk: '#124EB3', dot: 'linear-gradient(135deg,#4285F4,#34A853,#EA4335)' },
    { id: 'nebula', short: '星云', say: '星云紫', sliceBg: '#EAE2FC', sliceInk: '#5335BA', dot: 'linear-gradient(135deg,#7C5CE6,#E8C56B)' },
    { id: 'kanagawa', short: '浮世', say: '浮世绘·神奈川', sliceBg: '#DCE8EF', sliceInk: '#1A3E5C', dot: 'linear-gradient(135deg,#1D3E5E,#C84B31)' },
    { id: 'bauhaus', short: '几何', say: '包豪斯三原色', sliceBg: '#F6E8BA', sliceInk: '#1A1A1A', dot: 'linear-gradient(135deg,#1E56A0,#E8B931,#D93829)' },
    { id: 'claude', short: '暖纸', say: 'Claude 暖纸', sliceBg: '#F4DFD5', sliceInk: '#9E4725', dot: 'linear-gradient(135deg,#D97757,#C15F3C)' },
    { id: 'edgerunners', short: '赛博', say: '边缘行者', sliceBg: '#192234', sliceInk: '#F2F400', dot: 'linear-gradient(135deg,#00E5FF,#F2F400)' },
  ];

  const DIAL_CSS = `
#agy-inline-theme-btn {
  all: unset;
  box-sizing: border-box;
  -webkit-app-region: no-drag;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  height: 24px;
  white-space: nowrap;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: 8px;
  padding: 0 9px 0 8px;
  border-radius: 12px;
  border: 1px solid var(--gs-line, rgba(128, 128, 128, 0.24));
  background: var(--gs-side-elev, #ffffff);
  color: var(--gs-ink, #1f2328);
  cursor: pointer;
  user-select: none;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
  transition: transform 0.14s ease, border-color 0.14s ease;
}
html[data-agy-ck-dark="1"] #agy-inline-theme-btn,
html.dark #agy-inline-theme-btn,
body.theme-dark #agy-inline-theme-btn {
  background: var(--gs-pop-bg, #1f2630);
  color: var(--gs-ink, #e8edf4);
  border-color: var(--gs-line, rgba(255, 255, 255, 0.14));
}
#agy-inline-theme-btn:hover { transform: translateY(-0.5px); border-color: var(--gs-accent, #1a73e8); }
.agy-itb-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
#agy-dial-popover {
  position: fixed;
  top: 44px;
  right: 18px;
  z-index: 999995;
  width: 320px;
  padding: 14px;
  border-radius: 16px;
  background: var(--gs-pop-bg, #ffffff);
  color: var(--gs-ink, #1f2328);
  border: 1px solid var(--gs-line, rgba(15, 23, 42, 0.12));
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.16);
  display: none;
  flex-direction: column;
  gap: 12px;
  user-select: none;
}
html[data-agy-ck-dark="1"] #agy-dial-popover,
html.dark #agy-dial-popover,
body.theme-dark #agy-dial-popover {
  background: var(--gs-pop-bg, #1c222d);
  color: var(--gs-ink, #e8edf4);
  border-color: rgba(255, 255, 255, 0.14);
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.56);
}
#agy-dial-popover.open { display: flex; }
.agy-dial-hdr { display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; font-weight: 700; }
.agy-dial-close {
  all: unset;
  box-sizing: border-box;
  width: 22px; height: 22px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: rgba(128,128,128,0.14); cursor: pointer; font-size: 12px;
}
.agy-dial-stage {
  position: relative; width: 176px; height: 176px; margin: 0 auto;
  display: flex; align-items: center; justify-content: center;
}
.agy-dial-ptr { position: absolute; top: -4px; left: 50%; transform: translateX(-50%); z-index: 3; pointer-events: none; }
#agy-dial-rotor { width: 164px; height: 164px; cursor: grab; touch-action: none; }
#agy-dial-rotor.snapping { transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1); }
#agy-dial-hub {
  position: absolute; width: 64px; height: 64px; border-radius: 50%;
  border: 2px solid var(--gs-line, #e2e8f0);
  background: var(--gs-pop-bg, #ffffff); color: inherit;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  cursor: pointer; z-index: 2; box-shadow: 0 3px 10px rgba(15, 23, 42, 0.14);
}
html[data-agy-ck-dark="1"] #agy-dial-hub,
html.dark #agy-dial-hub { background: #262e3d; border-color: rgba(255,255,255,0.2); }
.agy-hub-name { font-size: 12px; font-weight: 700; }
.agy-hub-sub { font-size: 9.5px; opacity: 0.65; }
.agy-dial-foot { display: flex; flex-direction: column; gap: 8px; align-items: center; }
.agy-dial-swatches { display: flex; gap: 8px; }
.agy-dial-swatch {
  width: 20px; height: 20px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0;
}
.agy-dial-swatch.active { border-color: var(--gs-ink, #1f2328); transform: scale(1.12); }
html[data-agy-ck-dark="1"] .agy-dial-swatch.active,
html.dark .agy-dial-swatch.active { border-color: #ffffff; }
.agy-dial-actions { display: flex; gap: 6px; width: 100%; justify-content: center; flex-wrap: wrap; }
.agy-dial-btn {
  border: 1px solid var(--gs-line, rgba(128,128,128,0.28));
  background: transparent; color: inherit; font-size: 11px; font-weight: 600;
  padding: 4px 10px; border-radius: 8px; cursor: pointer;
}
.agy-dial-btn.active { background: var(--gs-accent, #1a73e8); color: #fff; border-color: transparent; }
`;

  function buildDialSvgMarkup() {
    const cx = 114;
    const cy = 114;
    const rOuter = 104;
    const rInner = 48;
    const rText = 77;
    const step = 360 / DIAL_THEMES.length;
    const parts = [];
    for (let i = 0; i < DIAL_THEMES.length; i++) {
      const t = DIAL_THEMES[i];
      const midDeg = -90 + i * step;
      const a0 = (midDeg - step / 2) * Math.PI / 180;
      const a1 = (midDeg + step / 2) * Math.PI / 180;
      const x1 = cx + rOuter * Math.cos(a0);
      const y1 = cy + rOuter * Math.sin(a0);
      const x2 = cx + rOuter * Math.cos(a1);
      const y2 = cy + rOuter * Math.sin(a1);
      const x3 = cx + rInner * Math.cos(a1);
      const y3 = cy + rInner * Math.sin(a1);
      const x4 = cx + rInner * Math.cos(a0);
      const y4 = cy + rInner * Math.sin(a0);
      const d = 'M ' + x1.toFixed(2) + ' ' + y1.toFixed(2) + ' A ' + rOuter + ' ' + rOuter + ' 0 0 1 ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' L ' + x3.toFixed(2) + ' ' + y3.toFixed(2) + ' A ' + rInner + ' ' + rInner + ' 0 0 0 ' + x4.toFixed(2) + ' ' + y4.toFixed(2) + ' Z';
      const radMid = midDeg * Math.PI / 180;
      const tx = cx + rText * Math.cos(radMid);
      const ty = cy + rText * Math.sin(radMid);
      const dx = cx + 96 * Math.cos(radMid);
      const dy = cy + 96 * Math.sin(radMid);
      const rotTxt = i * step;
      parts.push(
        '<g class="agy-dial-slice" data-idx="' + i + '" style="cursor:pointer">' +
          '<path d="' + d + '" fill="' + t.sliceBg + '" stroke="rgba(255,255,255,0.9)" stroke-width="2"/>' +
          '<circle cx="' + dx.toFixed(1) + '" cy="' + dy.toFixed(1) + '" r="4" fill="' + t.sliceInk + '"/>' +
          '<text x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" fill="' + t.sliceInk + '" font-size="13" font-weight="800" text-anchor="middle" dominant-baseline="central" transform="rotate(' + rotTxt + ',' + tx.toFixed(1) + ',' + ty.toFixed(1) + ')">' + t.short + '</text>' +
        '</g>'
      );
    }
    return parts.join('');
  }

  function emitDialChange(themeId, variant) {
    const binding = String(currentCfg.binding || '__agyToolsSend');
    const nextTheme = themeId || currentCfg.themeId || 'off';
    const nextVariant = variant || currentCfg.edgerunnersVariant || 'daybreak';
    currentCfg = { ...currentCfg, themeId: nextTheme, edgerunnersVariant: nextVariant };
    syncUI();
    window[binding]?.(JSON.stringify({
      owner: own,
      type: 'community-dial-action',
      themeId: nextTheme,
      edgerunnersVariant: nextVariant,
    }));
  }

  function findTopbarMountHost() {
    const legacyBar = document.querySelector('[data-testid="title-menu-bar"]');
    if (legacyBar) return legacyBar;
    const anchor = document.querySelector('[data-testid="app-logo-menu-trigger"], [data-testid="sidebar-toggle"]');
    if (!anchor) return null;
    let cur = anchor.parentElement;
    let fallback = cur;
    for (let depth = 0; cur && cur !== document.body && depth < 5; depth++, cur = cur.parentElement) {
      const cls = typeof cur.className === 'string' ? cur.className : '';
      if (/\babsolute\b/.test(cls) && /\bleft-0\b/.test(cls) && /\btop-0\b/.test(cls)) return cur;
      if (cur.querySelector?.('[data-testid="app-logo-menu-trigger"]') && cur.querySelector?.('[data-testid="sidebar-toggle"]')) return cur;
      const r = cur.getBoundingClientRect ? cur.getBoundingClientRect() : null;
      if (r && r.top <= 16 && r.height > 0 && r.height <= 64 && r.width > 0 && r.width <= 480) fallback = cur;
    }
    return fallback;
  }

  function ensureStyle() {
    if (document.getElementById('agy-dial-style')) return;
    const st = document.createElement('style');
    st.id = 'agy-dial-style';
    st.setAttribute('data-agy-tools-ui', '1');
    st.textContent = DIAL_CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function ensureDialPopover() {
    ensureStyle();
    let pop = document.getElementById('agy-dial-popover');
    if (pop) return pop;
    const step = 360 / DIAL_THEMES.length;
    pop = document.createElement('div');
    pop.id = 'agy-dial-popover';
    pop.className = 'notranslate';
    pop.setAttribute('data-agy-tools-ui', '1');
    pop.innerHTML =
      '<div class="agy-dial-hdr"><span>主题轮盘快切 (Ctrl+Alt+K)</span><button type="button" class="agy-dial-close" id="agy-dial-close-btn">✕</button></div>' +
      '<div class="agy-dial-stage" id="agy-dial-stage">' +
        '<svg class="agy-dial-ptr" width="20" height="18" viewBox="0 0 26 24"><path d="M13 21L3.5 5.5C2.8 4.3 3.7 2.8 5.1 2.8H20.9C22.3 2.8 23.2 4.3 22.5 5.5L13 21Z" fill="var(--gs-accent,#1a73e8)" stroke="#fff" stroke-width="2.2"/></svg>' +
        '<div id="agy-dial-rotor"><svg width="164" height="164" viewBox="0 0 228 228">' + buildDialSvgMarkup() + '</svg></div>' +
        '<button type="button" id="agy-dial-hub" title="顺时针切换"><span class="agy-hub-name" id="agy-hub-name">原生</span><span class="agy-hub-sub">点击转格</span></button>' +
      '</div>' +
      '<div class="agy-dial-foot">' +
        '<div id="agy-dial-cur-name" style="font-size:12px;font-weight:600">原生默认</div>' +
        '<div class="agy-dial-swatches">' +
          DIAL_THEMES.map((t, i) => '<button type="button" class="agy-dial-swatch" data-swatch-idx="' + i + '" title="' + t.say + '" style="background:' + t.dot + '"></button>').join('') +
        '</div>' +
        '<div class="agy-dial-actions">' +
          '<button type="button" class="agy-dial-btn" id="agy-dial-reset">↺ 关闭社区主题</button>' +
          '<button type="button" class="agy-dial-btn" id="agy-dial-er-var" style="display:none">赛博日出 / 夜幕</button>' +
        '</div>' +
        '<div class="agy-dial-modules" id="agy-dial-modules" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">' +
          '<button type="button" class="agy-dial-btn" data-mod-key="communityThemeFxEnabled">粒子特效</button>' +
          '<button type="button" class="agy-dial-btn" data-mod-key="communityMuseEnabled">桌宠舞台</button>' +
          '<button type="button" class="agy-dial-btn" data-mod-key="communityClawdEnabled">像素Clawd</button>' +
          '<button type="button" class="agy-dial-btn" data-mod-key="communityPulseRingEnabled">额度环</button>' +
          '<button type="button" class="agy-dial-btn" data-mod-key="communityCodexQuoteEnabled">代码引用</button>' +
          '<button type="button" class="agy-dial-btn" data-mod-key="communityModelPickerEnabled">模型卡</button>' +
        '</div>' +
      '</div>';

    const rotor = pop.querySelector('#agy-dial-rotor');
    const idxFromDeg = (deg) => {
      const slot = Math.round((-deg) / step);
      return ((slot % DIAL_THEMES.length) + DIAL_THEMES.length) % DIAL_THEMES.length;
    };
    const setDialAngle = (deg, snap, silent) => {
      dialAngle = deg;
      rotor?.classList.toggle('snapping', Boolean(snap));
      if (rotor) rotor.style.transform = 'rotate(' + dialAngle.toFixed(2) + 'deg)';
      const idx = idxFromDeg(dialAngle);
      if (idx !== dialActiveIdx) {
        dialActiveIdx = idx;
        if (!silent && DIAL_THEMES[idx]) emitDialChange(DIAL_THEMES[idx].id);
      }
    };
    const snapToIdx = (targetIdx) => {
      const desiredMod = ((-targetIdx * step) % 360 + 360) % 360;
      const curMod = ((dialAngle % 360) + 360) % 360;
      let diff = desiredMod - curMod;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      setDialAngle(dialAngle + diff, true, false);
    };

    pop.querySelector('#agy-dial-close-btn')?.addEventListener('click', closeDial);
    pop.querySelector('#agy-dial-hub')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const slot = Math.round(dialAngle / step) - 1;
      setDialAngle(slot * step, true, false);
    });
    pop.querySelectorAll('.agy-dial-swatch').forEach((s) => {
      s.addEventListener('click', () => snapToIdx(Number(s.getAttribute('data-swatch-idx'))));
    });
    pop.querySelectorAll('.agy-dial-slice').forEach((sl) => {
      sl.addEventListener('click', (e) => {
        e.stopPropagation();
        snapToIdx(Number(sl.getAttribute('data-idx')));
      });
    });
    pop.querySelector('#agy-dial-stage')?.addEventListener('wheel', (e) => {
      e.preventDefault();
      const slot = Math.round(dialAngle / step) - (e.deltaY > 0 ? 1 : -1);
      setDialAngle(slot * step, true, false);
    }, { passive: false });
    pop.querySelector('#agy-dial-reset')?.addEventListener('click', () => emitDialChange('off'));
    pop.querySelector('#agy-dial-er-var')?.addEventListener('click', () => {
      const nextVar = currentCfg.edgerunnersVariant === 'nighttime' ? 'daybreak' : 'nighttime';
      emitDialChange('edgerunners', nextVar);
    });
    pop.querySelectorAll('[data-mod-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-mod-key');
        if (!key) return;
        const nextVal = !Boolean(currentCfg[key]);
        currentCfg[key] = nextVal;
        btn.style.borderColor = nextVal ? 'var(--gs-accent,#1a73e8)' : '';
        btn.style.color = nextVal ? 'var(--gs-accent,#1a73e8)' : '';
        const binding = String(currentCfg.binding || '__agyToolsSend');
        try {
          window[binding]?.(JSON.stringify({
            owner: own,
            type: 'community-dial-action',
            patch: { [key]: nextVal },
          }));
        } catch {}
      });
    });
    pop.__snapSilent = (idx) => setDialAngle(-idx * step, false, true);
    document.body?.appendChild(pop);
    return pop;
  }

  function ensureTopbarPill() {
    if (!currentCfg.enabled) return null;
    ensureStyle();
    const host = findTopbarMountHost();
    if (!host) return null;
    let btn = document.getElementById('agy-inline-theme-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'agy-inline-theme-btn';
      btn.type = 'button';
      btn.className = 'notranslate';
      btn.setAttribute('data-agy-tools-ui', '1');
      btn.title = '切换社区 6 主题轮盘 (Ctrl+Alt+K)';
      btn.innerHTML = '<span class="agy-itb-dot"></span><span class="agy-itb-label">主题</span>';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDial();
      });
    }
    if (btn.parentElement !== host) host.appendChild(btn);
    return btn;
  }

  function syncUI() {
    const activeTheme = String(currentCfg.themeId || 'off');
    const idx = DIAL_THEMES.findIndex((t) => t.id === activeTheme);
    const meta = idx >= 0 ? DIAL_THEMES[idx] : null;
    const btn = ensureTopbarPill();
    if (btn) {
      const dot = btn.querySelector('.agy-itb-dot');
      const lbl = btn.querySelector('.agy-itb-label');
      if (dot) dot.style.background = meta ? meta.dot : '#94a3b8';
      if (lbl) lbl.textContent = meta ? meta.short : '主题';
    }
    const pop = document.getElementById('agy-dial-popover');
    if (pop) {
      const hub = pop.querySelector('#agy-hub-name');
      const curName = pop.querySelector('#agy-dial-cur-name');
      const varBtn = pop.querySelector('#agy-dial-er-var');
      if (hub) hub.textContent = meta ? meta.short : '原生';
      if (curName) curName.textContent = meta ? meta.say : '原生默认';
      if (varBtn) {
        varBtn.style.display = activeTheme === 'edgerunners' ? '' : 'none';
        varBtn.textContent = currentCfg.edgerunnersVariant === 'nighttime' ? '赛博 · 夜幕模式' : '赛博 · 日出模式';
      }
      pop.querySelectorAll('.agy-dial-swatch').forEach((s, i) => s.classList.toggle('active', i === idx));
      pop.querySelectorAll('[data-mod-key]').forEach((m) => {
        const k = m.getAttribute('data-mod-key');
        const active = Boolean(k && currentCfg[k]);
        m.style.borderColor = active ? 'var(--gs-accent,#1a73e8)' : '';
        m.style.color = active ? 'var(--gs-accent,#1a73e8)' : '';
      });
      if (idx >= 0 && typeof pop.__snapSilent === 'function') pop.__snapSilent(idx);
    }
  }

  function openDial() {
    if (!currentCfg.enabled) return;
    const pop = ensureDialPopover();
    open = true;
    syncUI();
    pop.classList.add('open');
  }

  function closeDial() {
    open = false;
    document.getElementById('agy-dial-popover')?.classList.remove('open');
  }

  function toggleDial() {
    if (open) closeDial();
    else openDial();
  }

  window.addEventListener('keydown', (e) => {
    if (!currentCfg.enabled || !e || e.isComposing) return;
    if (e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey && String(e.key || '').toLowerCase() === 'k') {
      e.preventDefault();
      e.stopPropagation();
      toggleDial();
      return;
    }
    if (open && e.key === 'Escape') {
      closeDial();
      e.preventDefault();
    }
  }, capOpt);

  document.addEventListener('pointerdown', (e) => {
    if (!open) return;
    const t = e.target;
    if (t instanceof Element && t.closest('#agy-dial-popover, #agy-inline-theme-btn')) return;
    closeDial();
  }, capOpt);

  if (window.__agySharedObserverV1 && typeof window.__agySharedObserverV1.subscribe === 'function') {
    unsubSharedMo = window.__agySharedObserverV1.subscribe('community-dial', () => {
      if (currentCfg.enabled && !document.getElementById('agy-inline-theme-btn')) syncUI();
    });
  } else if (typeof MutationObserver !== 'undefined' && document.body) {
    mo = new MutationObserver(() => {
      if (currentCfg.enabled && !document.getElementById('agy-inline-theme-btn')) syncUI();
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  function destroy() {
    closeDial();
    if (ac) ac.abort();
    if (unsubSharedMo) {
      try { unsubSharedMo(); } catch {}
      unsubSharedMo = null;
    }
    if (mo) {
      try { mo.disconnect(); } catch {}
      mo = null;
    }
    document.getElementById('agy-inline-theme-btn')?.remove();
    document.getElementById('agy-dial-popover')?.remove();
    document.getElementById('agy-dial-style')?.remove();
    delete window[stateKey];
  }

  window[stateKey] = {
    owner: own,
    update(nextCfg) {
      currentCfg = nextCfg || {};
      if (!currentCfg.enabled) {
        destroy();
        return { enabled: false };
      }
      syncUI();
      return { enabled: true, open };
    },
    open: openDial,
    close: closeDial,
    destroy,
  };

  if (!currentCfg.enabled) {
    destroy();
    return { enabled: false };
  }
  syncUI();
  return { enabled: true, open };
}

function buildCommunityDialBootstrapScript(options = {}) {
  const { owner = '', binding = '__agyToolsSend', enabled = false, themeId = 'off', edgerunnersVariant = 'daybreak' } = options;
  const own = JSON.stringify(String(owner || ''));
  if (!enabled) {
    return `(window.__agyCommunityDialV1?.owner===${own}?window.__agyCommunityDialV1.destroy():null)`;
  }
  return `(${installCommunityDial.toString()})(${JSON.stringify({
    owner: String(owner || ''),
    binding: String(binding || '__agyToolsSend'),
    enabled: true,
    themeId,
    edgerunnersVariant,
  })})`;
}

module.exports = {
  installCommunityDial,
  buildCommunityDialBootstrapScript,
};
