/**
 * Linux Wayland In-Host Dual Pets Layer (`__agyLinuxPetsV1`).
 * Renders Star-Cat (and all 5 Gemineko Hive packs) + Hachimi-Pet (8 schemes + maid)
 * cleanly inside Antigravity IDE over CDP without separate Wayland transparent windows.
 */

function buildLinuxHostPetsRuntimeSource() {
  return function installLinuxHostPetsRuntime(initPayload) {
    const KEY = '__agyLinuxPetsV1';
    if (window[KEY] && typeof window[KEY].destroy === 'function') {
      try { window[KEY].destroy(); } catch {}
    }

    const owner = String(initPayload?.owner || 'host');
    const ROOT_ID = 'agy-linux-pets-root';
    const STYLE_ID = 'agy-linux-pets-style';
    const SCHEME_COLORS = {
      astral: { accent: '#9d7bff', glow: 'rgba(157, 123, 255, 0.36)', badge: '星穹 Astral' },
      sakura: { accent: '#ff82ba', glow: 'rgba(255, 130, 186, 0.36)', badge: '樱花 Sakura' },
      arctic: { accent: '#62d6ff', glow: 'rgba(98, 214, 255, 0.36)', badge: '极光 Arctic' },
      amber: { accent: '#ffae42', glow: 'rgba(255, 174, 66, 0.36)', badge: '琥珀 Amber' },
      azure: { accent: '#4d9dff', glow: 'rgba(77, 157, 255, 0.36)', badge: '蔚蓝 Azure' },
      crimson: { accent: '#ff5d73', glow: 'rgba(255, 93, 115, 0.36)', badge: '绯红 Crimson' },
      emerald: { accent: '#3fd99a', glow: 'rgba(63, 217, 154, 0.36)', badge: '翡翠 Emerald' },
      obsidian: { accent: '#a8b0c4', glow: 'rgba(168, 176, 196, 0.30)', badge: '黑曜 Obsidian' },
      maid: { accent: '#f4a2d8', glow: 'rgba(244, 162, 216, 0.38)', badge: '女仆 Maid' },
    };

    let stopped = false;
    let payload = initPayload && typeof initPayload === 'object' ? { ...initPayload } : { active: false };
    let catImgSrc = '';
    let hachimiImgSrc = '';
    let catSpeech = '';
    let catSpeechTimer = null;
    let hachimiBubbleText = '';
    let hachimiBubbleTimer = null;
    let catPatCount = 0;
    let layoutRaf = 0;
    let assetReqSeq = 0;
    const blobCache = new Map();
    const pendingAssets = new Map();
    const blobUrlsToRevoke = new Set();
    let dragState = null;

    function sendHostAction(action) {
      try {
        if (typeof window.__agyToolsSend === 'function') {
          window.__agyToolsSend(JSON.stringify({ ...action, owner }));
        }
      } catch {}
    }

    function revokeAllBlobs() {
      for (const u of blobUrlsToRevoke) {
        try { URL.revokeObjectURL(u); } catch {}
      }
      blobUrlsToRevoke.clear();
      blobCache.clear();
    }

    function dataUrlToBlobUrl(dataUrl, mimeHint = '') {
      try {
        const m = /^data:([^;,]*);base64,(.*)$/s.exec(String(dataUrl || ''));
        if (!m) return '';
        const raw = atob(m[2]);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        const blob = new Blob([bytes], { type: mimeHint || m[1] || 'application/octet-stream' });
        const blobUrl = URL.createObjectURL(blob);
        blobUrlsToRevoke.add(blobUrl);
        return blobUrl;
      } catch {
        return String(dataUrl || '');
      }
    }

    function makeAssetKey(kind, relPath, pack) {
      return `${kind || 'cat'}|${relPath || ''}|${pack || ''}`;
    }

    function requestAsset(kind, relPath, pack, cb) {
      if (stopped || !relPath) {
        try { cb(''); } catch {}
        return;
      }
      const key = makeAssetKey(kind, relPath, pack);
      const cached = blobCache.get(key);
      if (cached) {
        try { cb(cached); } catch {}
        return;
      }
      if (typeof window.__agyToolsSend !== 'function') {
        try { cb(''); } catch {}
        return;
      }
      const reqId = `lp-${++assetReqSeq}`;
      const timer = setTimeout(() => {
        const entry = pendingAssets.get(reqId);
        if (!entry) return;
        pendingAssets.delete(reqId);
        try { entry.cb(''); } catch {}
      }, 3500);
      pendingAssets.set(reqId, { key, timer, cb });
      sendHostAction({
        type: 'hive-fetch-asset',
        target: 'linux-pets',
        reqId,
        kind,
        relPath,
        pack: pack || '',
      });
    }

    function deliverAsset(reqId, dataUrl, mime) {
      const entry = pendingAssets.get(reqId);
      if (!entry) return;
      clearTimeout(entry.timer);
      pendingAssets.delete(reqId);
      let url = '';
      if (dataUrl) {
        url = dataUrlToBlobUrl(dataUrl, mime) || String(dataUrl);
        if (blobCache.size >= 40) {
          const oldest = blobCache.keys().next().value;
          if (oldest !== undefined) {
            const oldUrl = blobCache.get(oldest);
            blobCache.delete(oldest);
            if (typeof oldUrl === 'string' && oldUrl.startsWith('blob:')) {
              blobUrlsToRevoke.delete(oldUrl);
              try { URL.revokeObjectURL(oldUrl); } catch {}
            }
          }
        }
        blobCache.set(entry.key, url);
      }
      try { entry.cb(url); } catch {}
    }

    function bindPetImg(imgEl, httpUrl, assetKind, relPath, pack, onState) {
      if (!imgEl) return;
      const cacheKey = makeAssetKey(assetKind, relPath, pack);
      imgEl.dataset.lpExpectKey = cacheKey;
      if (imgEl.dataset.lpErrBound !== '1') {
        imgEl.dataset.lpErrBound = '1';
        imgEl.addEventListener('error', () => {
          const ek = imgEl.dataset.lpExpectKey || '';
          const reqKind = imgEl.dataset.lpKind || 'cat';
          const reqRel = imgEl.dataset.lpRel || '';
          const reqPack = imgEl.dataset.lpPack || '';
          if (imgEl.dataset.lpRetryKey === ek || !reqRel) {
            imgEl.style.display = 'none';
            onState?.(false);
            return;
          }
          imgEl.dataset.lpRetryKey = ek;
          requestAsset(reqKind, reqRel, reqPack, (blobUrl) => {
            if (stopped || !imgEl.isConnected || imgEl.dataset.lpExpectKey !== ek) return;
            if (blobUrl) {
              imgEl.style.display = '';
              imgEl.src = blobUrl;
              onState?.(true);
            } else {
              imgEl.style.display = 'none';
              onState?.(false);
            }
          });
        });
        imgEl.addEventListener('load', () => {
          imgEl.style.display = '';
          onState?.(true);
        });
      }
      imgEl.dataset.lpKind = assetKind;
      imgEl.dataset.lpRel = relPath;
      imgEl.dataset.lpPack = pack || '';
      const cached = blobCache.get(cacheKey);
      const targetSrc = cached || httpUrl;
      if (!targetSrc) {
        imgEl.style.display = 'none';
        return;
      }
      if (imgEl.getAttribute('data-lp-url') !== targetSrc) {
        imgEl.setAttribute('data-lp-url', targetSrc);
        imgEl.style.display = '';
        imgEl.src = targetSrc;
      }
    }

    function ensureStyle() {
      let st = document.getElementById(STYLE_ID);
      if (!st) {
        st = document.createElement('style');
        st.id = STYLE_ID;
        st.setAttribute('data-agy-linux-pets-own', '1');
        st.setAttribute('data-agy-lp-own', '1');
        (document.head || document.documentElement)?.appendChild?.(st);
      }
      st.textContent = [
        '@keyframes agy-lp-bob{0%,100%{transform:translate3d(0,0,0)}50%{transform:translate3d(0,-5px,0)}}',
        '#agy-linux-pets-root{position:fixed!important;inset:0!important;z-index:2147483605!important;pointer-events:none!important;overflow:visible!important;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei UI",sans-serif!important;transition:opacity 140ms ease;}',
        '#agy-linux-pets-root.is-occluded{opacity:0!important;}',
        '.agy-lp-pet{position:fixed;pointer-events:auto;user-select:none;touch-action:none;cursor:grab;will-change:transform;transition:left 160ms ease,top 160ms ease;}',
        '.agy-lp-pet.is-dragging{cursor:grabbing;transition:none!important;}',
        '.agy-lp-pet.is-click-through{pointer-events:none!important;}',
        '.agy-lp-pet.is-occluded{opacity:0!important;pointer-events:none!important;}',
        '.agy-lp-sprite-wrap{position:relative;display:flex;align-items:flex-end;justify-content:center;animation:agy-lp-bob 3.6s ease-in-out infinite;}',
        '.agy-lp-pet.is-reduced .agy-lp-sprite-wrap,.agy-lp-pet.is-dragging .agy-lp-sprite-wrap{animation:none!important;}',
        '.agy-lp-pet.is-patting .agy-lp-sprite-wrap{transform:scale(1.06,0.92);}',
        '.agy-lp-sprite{display:block;max-width:100%;max-height:100%;object-fit:contain;filter:drop-shadow(0 8px 18px rgba(0,0,0,0.42));pointer-events:none;transition:transform 160ms ease;}',
        '.agy-lp-pill{margin-top:4px;padding:3px 9px;border-radius:999px;background:rgba(16,19,28,0.86);border:1px solid rgba(255,255,255,0.14);color:#eef2ff;font-size:11px;line-height:1.25;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,0.34);}',
        '.agy-lp-dot{width:7px;height:7px;border-radius:50%;background:#6ef2a6;flex:none;}',
        '.agy-lp-dot.is-active{background:#ffd166;box-shadow:0 0 8px #ffd166;}',
        '.agy-lp-bubble{position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);min-width:168px;max-width:260px;padding:8px 11px;border-radius:14px;background:rgba(17,20,30,0.94);border:1px solid rgba(255,255,255,0.16);color:#f3f5ff;font-size:11.5px;line-height:1.45;box-shadow:0 12px 28px rgba(0,0,0,0.45);pointer-events:auto;opacity:0;visibility:hidden;transition:opacity 140ms ease;}',
        '.agy-lp-pet:hover .agy-lp-bubble,.agy-lp-bubble.is-pinned{opacity:1;visibility:visible;}',
        '.agy-lp-bubble-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:600;font-size:11.5px;margin-bottom:4px;color:#ffd8a8;}',
        '.agy-lp-bubble-actions{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;}',
        '.agy-lp-btn{border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.08);color:#eef2ff;border-radius:8px;padding:2px 7px;font-size:10.5px;line-height:1.4;cursor:pointer;font-family:inherit;}',
        '.agy-lp-btn:hover{background:rgba(130,155,255,0.28);border-color:rgba(160,185,255,0.45);}',
        '.agy-lp-heart{position:fixed;z-index:2147483610;pointer-events:none;font-size:16px;transition:transform 760ms ease,opacity 760ms ease;}',
      ].join('');
    }

    function ensureRoot() {
      ensureStyle();
      let root = document.getElementById(ROOT_ID);
      if (!root && document.body) {
        root = document.createElement('div');
        root.id = ROOT_ID;
        root.setAttribute('data-agy-linux-pets-own', '1');
        root.setAttribute('data-agy-lp-own', '1');
        document.body.appendChild(root);
      }
      return root;
    }

    function isElVisible(el) {
      if (!el || !el.isConnected) return false;
      try {
        const cs = window.getComputedStyle?.(el);
        if (cs) {
          if (cs.display === 'none' || cs.visibility === 'hidden') return false;
          if (cs.opacity !== '' && cs.opacity !== undefined && Number(cs.opacity) <= 0.02) return false;
        }
      } catch {}
      const r = el.getBoundingClientRect?.();
      return Boolean(r && r.width > 10 && r.height > 10);
    }

    function hasBlockingModal() {
      const modals = document.querySelectorAll?.(
        '[role="dialog"], [aria-modal="true"], #agy-periodic-modal-backdrop, #agy-cmd-palette-backdrop'
      ) || [];
      for (const d of modals) {
        if (d.closest?.('[data-agy-linux-pets-own="1"]')) continue;
        if (!isElVisible(d)) continue;
        const r = d.getBoundingClientRect?.();
        if (r && r.width >= 200 && r.height >= 140) return true;
      }
      return false;
    }

    function collectBrowserHoleRects() {
      const out = [];
      const els = document.querySelectorAll?.('[data-has-browser-hole="true"]') || [];
      for (const el of els) {
        if (!el.isConnected) continue;
        const r = el.getBoundingClientRect?.();
        if (r && r.width >= 40 && r.height >= 40) {
          out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height });
        }
      }
      return out;
    }

    function rectOverlapsHole(x, y, w, h, holes) {
      for (const hole of holes) {
        if (x + w > hole.left - 6 && x < hole.right + 6 && y + h > hole.top - 6 && y < hole.bottom + 6) {
          return hole;
        }
      }
      return null;
    }

    function dodgeHoles(x, y, w, h, holes) {
      const vw = Math.max(320, Number(window.innerWidth || 1280));
      const vh = Math.max(240, Number(window.innerHeight || 720));
      let nx = Math.max(12, Math.min(vw - w - 12, Math.round(x)));
      let ny = Math.max(40, Math.min(vh - h - 12, Math.round(y)));
      const hit = rectOverlapsHole(nx, ny, w, h, holes);
      if (!hit) return { x: nx, y: ny, occluded: false };
      const candidates = [
        { x: hit.left - w - 14, y: ny },
        { x: hit.right + 14, y: ny },
        { x: nx, y: hit.top - h - 14 },
        { x: 16, y: vh - h - 16 },
        { x: vw - w - 16, y: vh - h - 16 },
      ];
      for (const c of candidates) {
        const cx = Math.max(12, Math.min(vw - w - 12, Math.round(c.x)));
        const cy = Math.max(40, Math.min(vh - h - 12, Math.round(c.y)));
        if (!rectOverlapsHole(cx, cy, w, h, holes)) {
          return { x: cx, y: cy, occluded: false };
        }
      }
      return { x: nx, y: ny, occluded: true };
    }

    function spawnHeart(x, y) {
      const root = ensureRoot();
      if (!root) return;
      const h = document.createElement('div');
      h.className = 'agy-lp-heart';
      h.textContent = '💖';
      h.style.left = Math.round(x) + 'px';
      h.style.top = Math.round(y) + 'px';
      h.style.opacity = '1';
      h.style.transform = 'translate3d(-50%, 0, 0) scale(0.9)';
      root.appendChild(h);
      requestAnimationFrame(() => {
        h.style.opacity = '0';
        h.style.transform = 'translate3d(-50%, -36px, 0) scale(1.25)';
      });
      setTimeout(() => { try { h.remove(); } catch {} }, 800);
    }

    function attachDragHandlers(petEl, kind) {
      if (!petEl || petEl.dataset.lpDragBound === '1') return;
      petEl.dataset.lpDragBound = '1';
      petEl.addEventListener('pointerdown', (ev) => {
        if (stopped || ev.button !== 0) return;
        if (ev.target?.closest?.('.agy-lp-btn')) return;
        const r = petEl.getBoundingClientRect();
        dragState = {
          kind,
          petEl,
          pointerId: ev.pointerId,
          startX: ev.clientX,
          startY: ev.clientY,
          origLeft: r.left,
          origTop: r.top,
          moved: false,
        };
        petEl.classList.add('is-dragging');
        try { petEl.setPointerCapture?.(ev.pointerId); } catch {}
      });
    }

    function onDocPointerMove(ev) {
      if (!dragState || stopped) return;
      const dx = ev.clientX - dragState.startX;
      const dy = ev.clientY - dragState.startY;
      if (!dragState.moved && Math.hypot(dx, dy) <= 5) return;
      dragState.moved = true;
      const vw = Math.max(320, Number(window.innerWidth || 1280));
      const vh = Math.max(240, Number(window.innerHeight || 720));
      const r = dragState.petEl.getBoundingClientRect();
      const nx = Math.max(8, Math.min(vw - r.width - 8, Math.round(dragState.origLeft + dx)));
      const ny = Math.max(32, Math.min(vh - r.height - 8, Math.round(dragState.origTop + dy)));
      dragState.petEl.style.left = nx + 'px';
      dragState.petEl.style.top = ny + 'px';
      dragState.lastX = nx;
      dragState.lastY = ny;
    }

    function onDocPointerUp(ev) {
      if (!dragState) return;
      const d = dragState;
      dragState = null;
      d.petEl.classList.remove('is-dragging');
      try { d.petEl.releasePointerCapture?.(ev.pointerId); } catch {}
      if (d.moved && Number.isFinite(d.lastX) && Number.isFinite(d.lastY)) {
        if (d.kind === 'cat') {
          if (payload.cat) { payload.cat.x = d.lastX; payload.cat.y = d.lastY; payload.cat.dockSide = ''; }
          sendHostAction({ type: 'linux-pet-action', action: 'cat-save-pos', x: d.lastX, y: d.lastY });
        } else {
          if (payload.hachimi) { payload.hachimi.x = d.lastX; payload.hachimi.y = d.lastY; }
          sendHostAction({ type: 'linux-pet-action', action: 'hachimi-save-pos', x: d.lastX, y: d.lastY });
        }
      }
    }

    function tokenQs(extra = '') {
      const q = [];
      if (payload.mediaToken) q.push('token=' + encodeURIComponent(payload.mediaToken));
      if (extra) q.push(extra);
      return q.length ? '?' + q.join('&') : '';
    }

    function buildCatBubbleLines(cat) {
      const page = String(cat.bubblePage || 'quota');
      const qw = cat.quotaWindows || {};
      const ctx = cat.context || {};
      const lines = [];
      if (catSpeech) {
        lines.push(catSpeech);
      } else if (page === 'context') {
        const pct = Number.isFinite(Number(ctx.contextPercent)) ? `${Math.round(Number(ctx.contextPercent))}%` : '--';
        lines.push(`上下文占用 ${pct}${ctx.level ? ' · ' + ctx.level : ''}`);
        lines.push(`今日步数 ${cat.todaySteps || 0} · 模型 ${ctx.model || 'Gemini'}`);
      } else if (page === 'status') {
        const tot = Number(cat.todayTokens?.total || 0);
        lines.push(`状态：${cat.state || 'idle'} · 今日 ${tot} tok`);
        if (cat.latest?.model) lines.push(`最近会话：${cat.latest.model}`);
      } else {
        const fh = Number.isFinite(Number(qw.fiveHour)) ? `${Math.round(Number(qw.fiveHour))}%` : '--';
        const wk = Number.isFinite(Number(qw.weekly)) ? `${Math.round(Number(qw.weekly))}%` : '--';
        lines.push(`5h 配额 ${fh} · 7d ${wk}`);
        if (Number.isFinite(Number(ctx.contextPercent))) {
          lines.push(`上下文 ${Math.round(Number(ctx.contextPercent))}% · 今日 ${cat.todaySteps || 0} 轮`);
        }
      }
      return lines;
    }

    function ensureCatNode(root) {
      let el = document.getElementById('agy-lp-cat');
      if (el) return el;
      el = document.createElement('div');
      el.id = 'agy-lp-cat';
      el.className = 'agy-lp-pet';
      el.innerHTML = [
        '<div class="agy-lp-bubble" data-role="bubble">',
          '<div class="agy-lp-bubble-head"><span data-role="title">🐾 星语猫娘</span><span data-role="state"></span></div>',
          '<div data-role="lines"></div>',
          '<div class="agy-lp-bubble-actions">',
            '<button type="button" class="agy-lp-btn" data-cmd="cat-cycle">切换视图</button>',
            '<button type="button" class="agy-lp-btn" data-cmd="cat-compact">复制 /compact</button>',
            '<button type="button" class="agy-lp-btn" data-cmd="cat-pat">摸头 ♡</button>',
            '<button type="button" class="agy-lp-btn" data-cmd="hub-pets">设置</button>',
          '</div>',
        '</div>',
        '<div class="agy-lp-sprite-wrap"><img class="agy-lp-sprite" alt="星语猫娘" /></div>',
        '<div style="text-align:center"><span class="agy-lp-pill"><span class="agy-lp-dot" data-role="dot"></span><span data-role="pill-text">星语</span></span></div>',
      ].join('');
      el.addEventListener('click', (ev) => {
        const btn = ev.target?.closest?.('[data-cmd]');
        if (!btn) return;
        ev.stopPropagation();
        const cmd = btn.getAttribute('data-cmd');
        if (cmd === 'cat-cycle') {
          const order = ['quota', 'context', 'status'];
          const cur = payload.cat?.bubblePage || 'quota';
          const next = order[(order.indexOf(cur) + 1) % order.length];
          if (payload.cat) payload.cat.bubblePage = next;
          sendHostAction({ type: 'linux-pet-action', action: 'cat-save-settings', patch: { bubblePage: next, bubbleOn: true } });
          render();
        } else if (cmd === 'cat-compact') {
          sendHostAction({ type: 'linux-pet-action', action: 'cat-copy-compact' });
          catSpeech = '已复制高保真 /compact 提示词 ✨';
          clearTimeout(catSpeechTimer);
          catSpeechTimer = setTimeout(() => { catSpeech = ''; render(); }, 3200);
          render();
        } else if (cmd === 'cat-pat') {
          catPatCount += 1;
          const r = el.getBoundingClientRect();
          spawnHeart(r.left + r.width * 0.5, r.top + 12);
          el.classList.add('is-patting');
          setTimeout(() => el.classList.remove('is-patting'), 220);
          sendHostAction({ type: 'linux-pet-action', action: 'cat-headpat' });
        } else if (cmd === 'hub-pets') {
          sendHostAction({ type: 'linux-pet-action', action: 'open-hub-pets' });
        }
      });
      el.addEventListener('dblclick', (ev) => {
        if (ev.target?.closest?.('.agy-lp-btn')) return;
        const r = el.getBoundingClientRect();
        spawnHeart(r.left + r.width * 0.5, r.top + 12);
        sendHostAction({ type: 'linux-pet-action', action: 'cat-headpat' });
      });
      attachDragHandlers(el, 'cat');
      root.appendChild(el);
      return el;
    }

    function ensureHachimiNode(root) {
      let el = document.getElementById('agy-lp-hachimi');
      if (el) return el;
      el = document.createElement('div');
      el.id = 'agy-lp-hachimi';
      el.className = 'agy-lp-pet';
      el.innerHTML = [
        '<div class="agy-lp-bubble" data-role="bubble">',
          '<div class="agy-lp-bubble-head"><span data-role="title">🐋 哈基米桌宠</span><span data-role="scheme"></span></div>',
          '<div data-role="lines"></div>',
          '<div class="agy-lp-bubble-actions">',
            '<button type="button" class="agy-lp-btn" data-cmd="dance">转圈</button>',
            '<button type="button" class="agy-lp-btn" data-cmd="cheer">欢呼</button>',
            '<button type="button" class="agy-lp-btn" data-cmd="sleep">睡觉</button>',
            '<button type="button" class="agy-lp-btn" data-cmd="reset">归位</button>',
            '<button type="button" class="agy-lp-btn" data-cmd="settings">设置</button>',
          '</div>',
        '</div>',
        '<div class="agy-lp-sprite-wrap"><img class="agy-lp-sprite" alt="哈基米桌宠" /></div>',
        '<div style="text-align:center"><span class="agy-lp-pill"><span class="agy-lp-dot" data-role="dot"></span><span data-role="pill-text">待命中</span></span></div>',
      ].join('');
      el.addEventListener('click', (ev) => {
        const btn = ev.target?.closest?.('[data-cmd]');
        if (!btn) return;
        ev.stopPropagation();
        const cmd = btn.getAttribute('data-cmd');
        if (cmd === 'settings') {
          sendHostAction({ type: 'linux-pet-action', action: 'open-hub-pets' });
          return;
        }
        if (cmd === 'dance' || cmd === 'cheer') {
          const r = el.getBoundingClientRect();
          spawnHeart(r.left + r.width * 0.5, r.top + 10);
        }
        sendHostAction({ type: 'linux-pet-action', action: 'hachimi-command', cmd });
      });
      el.addEventListener('dblclick', (ev) => {
        if (ev.target?.closest?.('.agy-lp-btn')) return;
        const r = el.getBoundingClientRect();
        spawnHeart(r.left + r.width * 0.5, r.top + 10);
        sendHostAction({ type: 'linux-pet-action', action: 'hachimi-command', cmd: 'cheer' });
      });
      attachDragHandlers(el, 'hachimi');
      root.appendChild(el);
      return el;
    }

    function computeCatTargetRect(cat, holes) {
      const vw = Math.max(320, Number(window.innerWidth || 1280));
      const vh = Math.max(240, Number(window.innerHeight || 720));
      const size = Math.max(88, Math.min(180, Math.round(Number(cat.scale || 220) * 0.56)));
      let x = cat.x;
      let y = cat.y;
      if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) {
        if (cat.dockSide === 'left') {
          x = 18;
          y = vh - size - 26;
        } else if (cat.dockSide === 'right') {
          x = vw - size - 22;
          y = vh - size - 26;
        } else if (cat.dockSide === 'composer') {
          const comp = document.querySelector?.('#antigravity\\\\.agentSidePanelInputBox, [data-testid="agent-input-box"], .surface-composer-card, .surface-composer');
          const cr = comp?.getBoundingClientRect?.();
          if (cr && cr.width > 40) {
            x = Math.round(cr.right - size - 12);
            y = Math.round(cr.top - size - 8);
          } else {
            x = vw - size - 24;
            y = vh - size - 96;
          }
        } else {
          x = vw - size - 24;
          y = vh - size - 24;
        }
      }
      const dodged = dodgeHoles(Number(x), Number(y), size, size + 28, holes);
      return { size, ...dodged };
    }

    function computeHachimiTargetRect(hachimi, catRect, holes) {
      const vw = Math.max(320, Number(window.innerWidth || 1280));
      const vh = Math.max(240, Number(window.innerHeight || 720));
      const size = Math.max(86, Math.min(176, Math.round(126 * Math.max(0.55, Math.min(1.6, Number(hachimi.scale ?? 0.95))))));
      let x = hachimi.x;
      let y = hachimi.y;
      if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) {
        const gap = catRect ? (catRect.size + 24) : 0;
        x = Math.max(16, vw - size - 24 - gap);
        y = vh - size - 28;
      }
      const dodged = dodgeHoles(Number(x), Number(y), size, size + 28, holes);
      return { size, ...dodged };
    }

    function render() {
      if (stopped) return;
      const root = ensureRoot();
      if (!root) return;
      const mediaOrigin = String(payload.mediaOrigin || '');
      const holes = collectBrowserHoleRects();
      root.classList.toggle('is-occluded', hasBlockingModal());

      let catPlaced = null;
      const cat = payload.cat;
      const oldCat = document.getElementById('agy-lp-cat');
      if (cat && cat.enabled) {
        const el = ensureCatNode(root);
        const rect = computeCatTargetRect(cat, holes);
        catPlaced = rect;
        if (!dragState || dragState.kind !== 'cat') {
          el.style.left = rect.x + 'px';
          el.style.top = rect.y + 'px';
        }
        el.classList.toggle('is-click-through', Boolean(cat.clickThrough));
        el.classList.toggle('is-reduced', Boolean(cat.reducedMotion));
        el.classList.toggle('is-occluded', Boolean(rect.occluded));

        const img = el.querySelector('.agy-lp-sprite');
        const wrap = el.querySelector('.agy-lp-sprite-wrap');
        if (wrap) {
          wrap.style.width = rect.size + 'px';
          wrap.style.height = rect.size + 'px';
        }
        if (img) {
          img.style.transform = cat.facing === 'right' ? 'scaleX(-1)' : '';
          let kind = 'cat';
          let rel = 'character-packs/gemini-star-v1/frames/idle.png';
          let pack = '';
          let httpUrl = '';
          if (cat.hiveSpriteRel) {
            kind = 'sprite';
            rel = cat.hiveSpriteRel;
            pack = 'heroic';
            httpUrl = mediaOrigin ? `${mediaOrigin}/hive-sprites/${rel}${tokenQs('pack=heroic')}` : '';
          } else {
            if (cat.state === 'thinking') rel = 'character-packs/gemini-star-v1/frames/blink.png';
            else if (cat.state === 'happy' || cat.state === 'pressed') rel = 'character-packs/gemini-star-v1/frames/proud-v3.png';
            else if (cat.state === 'warning' || cat.state === 'error' || cat.state === 'sad') rel = 'character-packs/gemini-star-v1/frames/sad-v3.png';
            httpUrl = mediaOrigin ? `${mediaOrigin}/pet-cat/${rel}${tokenQs()}` : '';
          }
          bindPetImg(img, httpUrl, kind, rel, pack, (ok) => {
            catImgSrc = ok ? rel : '';
          });
        }

        const bubble = el.querySelector('[data-role="bubble"]');
        const linesEl = el.querySelector('[data-role="lines"]');
        const stateEl = el.querySelector('[data-role="state"]');
        const dotEl = el.querySelector('[data-role="dot"]');
        const pillText = el.querySelector('[data-role="pill-text"]');
        if (stateEl) stateEl.textContent = cat.state || 'idle';
        if (dotEl) dotEl.classList.toggle('is-active', cat.state === 'thinking');
        if (pillText) {
          const packLabel = String(cat.characterPack || '').startsWith('hive-')
            ? String(cat.characterPack).slice(5).toUpperCase()
            : '星语';
          const fh = Number.isFinite(Number(cat.quotaWindows?.fiveHour)) ? ` ${Math.round(Number(cat.quotaWindows.fiveHour))}%` : '';
          pillText.textContent = `${packLabel}${fh}`;
        }
        if (linesEl) {
          const lines = buildCatBubbleLines(cat);
          linesEl.textContent = '';
          for (const line of lines) {
            const p = document.createElement('div');
            p.textContent = line;
            linesEl.appendChild(p);
          }
        }
        if (bubble) {
          bubble.classList.toggle('is-pinned', Boolean(catSpeech));
          bubble.style.display = cat.bubbleOn === false && !catSpeech ? 'none' : '';
        }
      } else if (oldCat) {
        oldCat.remove();
      }

      const hachimi = payload.hachimi;
      const oldHachimi = document.getElementById('agy-lp-hachimi');
      if (hachimi && hachimi.enabled) {
        const el = ensureHachimiNode(root);
        const rect = computeHachimiTargetRect(hachimi, catPlaced, holes);
        if (!dragState || dragState.kind !== 'hachimi') {
          el.style.left = rect.x + 'px';
          el.style.top = rect.y + 'px';
        }
        el.style.opacity = String(Math.max(0.25, Math.min(1, Number(hachimi.opacity ?? 1))));
        el.classList.toggle('is-click-through', Boolean(hachimi.clickThroughLocked));
        el.classList.toggle('is-occluded', Boolean(rect.occluded));

        const wrap = el.querySelector('.agy-lp-sprite-wrap');
        const img = el.querySelector('.agy-lp-sprite');
        const thumbKey = hachimi.outfit === 'maid'
          ? 'maid'
          : (SCHEME_COLORS[hachimi.scheme] ? hachimi.scheme : 'astral');
        const palette = SCHEME_COLORS[thumbKey] || SCHEME_COLORS.astral;
        if (wrap) {
          wrap.style.width = rect.size + 'px';
          wrap.style.height = rect.size + 'px';
        }
        if (img) {
          img.style.filter = `drop-shadow(0 8px 18px ${palette.glow})`;
          const rel = `whale/thumbs/${thumbKey}.png`;
          const httpUrl = mediaOrigin ? `${mediaOrigin}/pet-hachimi/${rel}${tokenQs()}` : '';
          bindPetImg(img, httpUrl, 'hachimi', rel, '', (ok) => {
            hachimiImgSrc = ok ? rel : '';
          });
        }

        const schemeEl = el.querySelector('[data-role="scheme"]');
        const linesEl = el.querySelector('[data-role="lines"]');
        const bubble = el.querySelector('[data-role="bubble"]');
        const dotEl = el.querySelector('[data-role="dot"]');
        const pillText = el.querySelector('[data-role="pill-text"]');
        if (schemeEl) schemeEl.textContent = palette.badge;
        if (dotEl) dotEl.classList.toggle('is-active', Boolean(hachimi.active));
        if (pillText) pillText.textContent = `${hachimi.roleLabel || 'Neon'} · ${hachimi.actionLabel || '待命中'}`;
        if (linesEl) {
          linesEl.textContent = hachimiBubbleText || `${hachimi.roleLabel || 'Neon'} 当前：${hachimi.actionLabel || '待命中'}`;
        }
        if (bubble) {
          bubble.classList.toggle('is-pinned', Boolean(hachimiBubbleText));
        }
      } else if (oldHachimi) {
        oldHachimi.remove();
      }
    }

    function scheduleRender() {
      if (stopped || layoutRaf) return;
      const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
      layoutRaf = raf(() => {
        layoutRaf = 0;
        render();
      });
    }

    const obs = typeof MutationObserver === 'function'
      ? new MutationObserver(() => scheduleRender())
      : null;
    if (obs && document.documentElement) {
      obs.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-has-browser-hole', 'aria-hidden'],
        childList: true,
        subtree: true,
      });
    }

    window.addEventListener?.('resize', scheduleRender, { passive: true });
    document.addEventListener?.('pointermove', onDocPointerMove, true);
    document.addEventListener?.('pointerup', onDocPointerUp, true);

    function update(nextPayload) {
      if (stopped) return;
      if (nextPayload && typeof nextPayload === 'object') {
        payload = { ...payload, ...nextPayload };
      }
      render();
    }

    function pushEvent(ev) {
      if (stopped || !ev || typeof ev !== 'object') return false;
      if (ev.target === 'cat') {
        if (ev.kind === 'comic-bubble' && ev.payload?.line) {
          catSpeech = String((ev.payload.title ? ev.payload.title + ' · ' : '') + ev.payload.line).slice(0, 140);
          clearTimeout(catSpeechTimer);
          catSpeechTimer = setTimeout(() => { catSpeech = ''; render(); }, 4200);
          render();
          return Boolean(payload.cat?.enabled);
        }
        if (ev.kind === 'snapshot' && ev.payload && payload.cat) {
          payload.cat = {
            ...payload.cat,
            state: ev.payload.state || payload.cat.state,
            persistentState: ev.payload.persistentState || payload.cat.persistentState,
            facing: ev.payload.facing || payload.cat.facing,
            quotaWindows: ev.payload.quotaWindows || payload.cat.quotaWindows,
            context: ev.payload.context || payload.cat.context,
            todaySteps: Number(ev.payload.todaySteps ?? payload.cat.todaySteps ?? 0),
          };
          render();
          return Boolean(payload.cat?.enabled);
        }
        return Boolean(payload.cat?.enabled);
      }
      if (ev.target === 'hachimi') {
        if (ev.kind === 'notify' && ev.payload?.text) {
          hachimiBubbleText = String(ev.payload.text).slice(0, 140);
          clearTimeout(hachimiBubbleTimer);
          hachimiBubbleTimer = setTimeout(() => { hachimiBubbleText = ''; render(); }, 4200);
          render();
          return true;
        }
        if ((ev.kind === 'state' || ev.kind === 'settings') && ev.payload && payload.hachimi) {
          const hs = ev.payload.settings || {};
          payload.hachimi = {
            ...payload.hachimi,
            enabled: Boolean(ev.payload.enabled),
            scheme: hs.scheme || payload.hachimi.scheme,
            outfit: hs.outfit || payload.hachimi.outfit,
            scale: Number(hs.scale ?? payload.hachimi.scale ?? 0.95),
            opacity: Number(hs.opacity ?? payload.hachimi.opacity ?? 1),
            clickThroughLocked: Boolean(ev.payload.clickThroughLocked),
          };
          render();
          return Boolean(payload.hachimi?.enabled);
        }
        if (ev.kind === 'command' && ev.payload?.type) {
          hachimiBubbleText = `动作：${ev.payload.type}`;
          clearTimeout(hachimiBubbleTimer);
          hachimiBubbleTimer = setTimeout(() => { hachimiBubbleText = ''; render(); }, 2200);
          render();
          return true;
        }
      }
      return false;
    }

    function status() {
      const catEl = document.getElementById('agy-lp-cat');
      const hachimiEl = document.getElementById('agy-lp-hachimi');
      return {
        installed: !stopped,
        owner,
        catMounted: Boolean(catEl && catEl.isConnected),
        hachimiMounted: Boolean(hachimiEl && hachimiEl.isConnected),
        catImgSrc,
        hachimiImgSrc,
        catPatCount,
      };
    }

    function destroy() {
      stopped = true;
      clearTimeout(catSpeechTimer); catSpeechTimer = null;
      clearTimeout(hachimiBubbleTimer); hachimiBubbleTimer = null;
      if (layoutRaf && typeof cancelAnimationFrame === 'function') {
        try { cancelAnimationFrame(layoutRaf); } catch {}
      }
      layoutRaf = 0;
      for (const p of pendingAssets.values()) clearTimeout(p.timer);
      pendingAssets.clear();
      revokeAllBlobs();
      try { obs?.disconnect(); } catch {}
      window.removeEventListener?.('resize', scheduleRender, { passive: true });
      document.removeEventListener?.('pointermove', onDocPointerMove, true);
      document.removeEventListener?.('pointerup', onDocPointerUp, true);
      try { document.getElementById(ROOT_ID)?.remove?.(); } catch {}
      try { document.getElementById(STYLE_ID)?.remove?.(); } catch {}
      if (window[KEY]?.owner === owner) {
        try { delete window[KEY]; } catch { window[KEY] = undefined; }
      }
      return { removed: true };
    }

    render();
    window[KEY] = { owner, update, pushEvent, __deliverAsset: deliverAsset, status, destroy };
    return status();
  };
}

function buildLinuxHostPetsBootstrapScript(payload = {}) {
  return `(()=>{const fn=${buildLinuxHostPetsRuntimeSource()};return fn(${JSON.stringify(payload)});})()`;
}

module.exports = {
  buildLinuxHostPetsRuntimeSource,
  buildLinuxHostPetsBootstrapScript,
};
