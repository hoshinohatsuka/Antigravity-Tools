'use strict';

/**
 * @file Renderer entrypoint for Antigravity-Hakimi3D-Pet window.
 * Loads binary Hakimi.glb directly into ArrayBuffer, applies unified BODY_BOX/DESK_BOX
 * hitboxes, drives 3D animations + lilac quota hover cloud, and disposes GL resources on unload.
 */
(function initPetRenderer() {
  const bridge = window.hakimiPetBridge;
  if (!bridge) return;

  const BASE_WIDTH = 168;
  const BASE_HEIGHT = 196;
  const BODY_BOX = { x: 32, y: 24, width: 104, height: 152 };
  const DESK_BOX = { x: 18, y: 112, width: 132, height: 64 };

  const petCanvas = document.getElementById('pet-3d-canvas');
  const svg = document.getElementById('placeholder-svg');
  const stateBadgeText = document.getElementById('state-badge-text');
  const actionNotice = document.getElementById('action-notice');
  const actionNoticeText = document.getElementById('action-notice-text') || actionNotice;
  const quotaCloud = document.getElementById('quota-cloud');
  const quotaLine1 = document.getElementById('quota-line-1');
  const quotaLine2 = document.getElementById('quota-line-2');
  const hud = document.getElementById('hud');
  const audioEl = document.getElementById('pet-audio');

  let currentSnapshot = null;
  let dragging = false;
  let lastOpaqueHit = false;
  let engine = null;
  let loadPromise = null;
  let loadFailed = false;
  let lastEngineState = null;
  let pendingLowGpuIdle = false;

  function publishDebugStatus() {
    const st = engine ? engine.getStatus() : null;
    window.__HAKIMI_3D_STATUS__ = {
      available: Boolean(window.Hakimi3DEngine),
      loaded: Boolean(st && st.loaded),
      loadFailed: loadFailed || Boolean(st && st.loadFailed),
      lastError: st ? st.lastError : null,
      running: Boolean(st && st.running),
      presented: Boolean(st && st.presented),
      frameCount: st ? st.frameCount : 0,
      engineState: st ? st.state : lastEngineState,
      pose: st ? st.pose : null,
      phase: currentSnapshot ? currentSnapshot.phase : null,
      hostState: currentSnapshot ? currentSnapshot.state : null,
    };
  }

  if (audioEl) {
    audioEl.addEventListener('playing', () => { if (engine) engine.setSpeaking(true); });
    audioEl.addEventListener('pause', () => { if (engine) engine.setSpeaking(false); });
    audioEl.addEventListener('ended', () => { if (engine) engine.setSpeaking(false); });
    audioEl.addEventListener('error', () => { if (engine) engine.setSpeaking(false); });
  }

  function ensureEngineLoaded() {
    if (engine && engine.getStatus().loaded) return true;
    if (loadFailed || loadPromise) return false;
    loadPromise = (async () => {
      try {
        if (!petCanvas || !window.Hakimi3DEngine || typeof bridge.getGlbModelBytes !== 'function') {
          throw new Error('Hakimi3DEngine or bridge.getGlbModelBytes unavailable');
        }
        const bytes = await bridge.getGlbModelBytes();
        if (!bytes || !bytes.byteLength) {
          throw new Error('Hakimi.glb model bytes unavailable');
        }
        const arrayBuf = bytes instanceof ArrayBuffer
          ? bytes
          : bytes.buffer.slice(bytes.byteOffset || 0, (bytes.byteOffset || 0) + bytes.byteLength);

        const propsBaseUrl = new URL('../assets/props/', window.location.href).href;
        engine = window.Hakimi3DEngine.createPet3DController(petCanvas, {
          propsBaseUrl,
          lowGpuIdle: pendingLowGpuIdle,
        });
        const ok = await engine.loadFromArrayBuffer(arrayBuf);
        if (!ok) {
          throw new Error(engine.getStatus().lastError || 'GLB load failed');
        }
        loadFailed = false;
      } catch (err) {
        loadFailed = true;
        if (engine) {
          engine.destroy();
          engine = null;
        }
        window.__HAKIMI_3D_ERROR__ = err && err.message ? err.message : String(err);
      } finally {
        loadPromise = null;
        publishDebugStatus();
        if (currentSnapshot) applySnapshot(currentSnapshot);
      }
    })();
    return false;
  }

  function mapToFourState(phase, state) {
    if (phase === 'press' || phase === 'air' || phase === 'return') return 'lift';
    if (state === 'think') return 'think';
    if (state === 'type') return 'type';
    return 'idle';
  }

  function playSingleChannelAudio(payload) {
    if (!audioEl || !payload || !payload.url) return;
    try {
      audioEl.pause();
      audioEl.currentTime = 0;
      audioEl.volume = typeof payload.volume === 'number' ? Math.max(0, Math.min(1, payload.volume)) : 0.14;
      audioEl.src = payload.url;
      const playPromise = audioEl.play();
      if (playPromise && typeof playPromise.catch === 'function') playPromise.catch(() => {});
    } catch {}
  }

  function pointInBox(x, y, box) {
    return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
  }

  function isOpaquePoint(x, y) {
    if (!currentSnapshot || currentSnapshot.phase === 'dock') return false;
    const w = window.innerWidth || BASE_WIDTH;
    const h = window.innerHeight || BASE_HEIGHT;
    const bx = (x / w) * BASE_WIDTH;
    const by = (y / h) * BASE_HEIGHT;
    if (pointInBox(bx, by, BODY_BOX)) return true;
    if (currentSnapshot.phase === 'desktop' && pointInBox(bx, by, DESK_BOX)) return true;
    return false;
  }

  let lastNoticeKey = '';
  function renderActionNotice(notice) {
    if (!actionNotice || !actionNoticeText) return;
    if (!notice || !notice.text) {
      lastNoticeKey = '';
      actionNotice.classList.add('hidden');
      actionNoticeText.textContent = '';
      return;
    }
    const tone = String(notice.status || 'info');
    const nextKey = `${tone}|${notice.text}`;
    actionNotice.setAttribute('data-tone', tone);
    actionNoticeText.textContent = notice.text;
    if (nextKey !== lastNoticeKey) {
      lastNoticeKey = nextKey;
      actionNotice.classList.add('hidden');
      void actionNotice.offsetWidth;
    }
    actionNotice.classList.remove('hidden');
  }

  function renderQuotaCloud(quotaHover, hasNotice) {
    if (!quotaCloud || !quotaLine1 || !quotaLine2) return;
    const show = !hasNotice && Boolean(quotaHover && quotaHover.visible && Array.isArray(quotaHover.lines));
    if (!show) {
      quotaCloud.classList.add('hidden');
      quotaLine1.textContent = '';
      quotaLine2.textContent = '';
      return;
    }
    quotaLine1.textContent = String(quotaHover.lines[0] || '');
    quotaLine2.textContent = String(quotaHover.lines[1] || '');
    quotaCloud.classList.remove('hidden');
  }

  function applySnapshot(snapshot) {
    if (!snapshot) return;
    currentSnapshot = snapshot;
    const { phase, state, dockSnapCandidate, reaction, notice, quotaHover } = snapshot;

    if (phase === 'dock') {
      dragging = false;
      if (lastOpaqueHit) {
        lastOpaqueHit = false;
        bridge.reportHoverHit(false);
      }
      if (engine) {
        engine.stop();
        engine.setReaction(null);
        engine.setCheer(false);
      }
      petCanvas.classList.add('hidden');
      svg.classList.add('hidden');
      renderActionNotice(null);
      renderQuotaCloud(null, false);
      if (audioEl) {
        try {
          audioEl.pause();
          audioEl.currentTime = 0;
        } catch {}
      }
      hud.textContent = `dock / ${state || 'idle'}`;
      publishDebugStatus();
      return;
    }

    const activeReaction = reaction && reaction.active ? reaction.currentKey : null;
    const targetKey = mapToFourState(phase, state);
    const hudParts = [`${phase} / ${activeReaction || state} -> ${targetKey}`];
    if (dockSnapCandidate) hudParts.push('[SNAP]');
    hud.textContent = hudParts.join(' ');
    if (stateBadgeText) stateBadgeText.textContent = String(activeReaction || state || 'idle').toUpperCase();

    renderActionNotice(notice);
    renderQuotaCloud(quotaHover, Boolean(notice && notice.text));

    if (ensureEngineLoaded()) {
      svg.classList.add('hidden');
      petCanvas.classList.remove('hidden');
      const wasStopped = !engine.getStatus().running;
      engine.setReaction(phase === 'desktop' ? activeReaction : null);
      engine.setCheer(phase === 'desktop' && state === 'done' && !activeReaction);
      if (wasStopped) {
        engine.setState(targetKey, { immediate: true });
        engine.start();
      } else {
        engine.setState(targetKey, { immediate: false });
      }
      lastEngineState = targetKey;
      publishDebugStatus();
      return;
    }

    if (loadFailed) {
      petCanvas.classList.add('hidden');
      svg.classList.remove('hidden');
    }
    publishDebugStatus();
  }

  bridge.onSnapshot(applySnapshot);
  if (typeof bridge.onPlayAudio === 'function') bridge.onPlayAudio(playSingleChannelAudio);
  if (typeof bridge.onGaze === 'function') {
    bridge.onGaze((payload) => { if (engine) engine.setGaze(payload); });
  }
  if (typeof bridge.onLowGpuIdle === 'function') {
    bridge.onLowGpuIdle((on) => {
      pendingLowGpuIdle = Boolean(on);
      if (engine && typeof engine.setLowGpuIdle === 'function') engine.setLowGpuIdle(pendingLowGpuIdle);
    });
  }

  window.addEventListener('resize', () => {
    if (engine) engine.resize();
  });

  window.addEventListener('pointermove', (event) => {
    const hit = isOpaquePoint(event.clientX, event.clientY);
    if (hit !== lastOpaqueHit) {
      lastOpaqueHit = hit;
      bridge.reportHoverHit(hit);
      if (engine && typeof engine.setHover === 'function') engine.setHover(hit);
    }
  });

  window.addEventListener('pointerleave', () => {
    if (!dragging && lastOpaqueHit) {
      lastOpaqueHit = false;
      bridge.reportHoverHit(false);
      if (engine && typeof engine.setHover === 'function') engine.setHover(false);
    }
  });

  window.addEventListener('pointerdown', (event) => {
    if (event.button === 1) {
      if (isOpaquePoint(event.clientX, event.clientY)) {
        event.preventDefault();
        if (typeof bridge.focusHost === 'function') {
          bridge.focusHost({ mode: 'toggle', reason: 'middle-click' });
        }
      }
      return;
    }
    if (event.button !== 0) {
      if (dragging) {
        dragging = false;
        bridge.cancel('secondary-click');
      }
      return;
    }
    if (!isOpaquePoint(event.clientX, event.clientY)) return;
    dragging = true;
    if (engine && typeof engine.triggerPoke === 'function') {
      const w = window.innerWidth || BASE_WIDTH;
      const h = window.innerHeight || BASE_HEIGHT;
      const nx = Math.max(-1, Math.min(1, ((event.clientX / w) - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (0.5 - (event.clientY / h)) * 2));
      engine.triggerPoke(nx, ny);
    }
    try { document.body.setPointerCapture(event.pointerId); } catch {}
    bridge.pointerDown({ x: event.screenX, y: event.screenY }, null);
  });

  window.addEventListener('pointerup', (event) => {
    if (event.button !== 0 || !dragging) return;
    dragging = false;
    bridge.pointerUp({ x: event.screenX, y: event.screenY }, currentSnapshot?.activeGestureId || null);
  });

  window.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (dragging) return;
    if (isOpaquePoint(event.clientX, event.clientY) && typeof bridge.openContextMenu === 'function') {
      bridge.openContextMenu();
    }
  });

  window.addEventListener('pointercancel', () => {
    if (dragging) {
      dragging = false;
      bridge.cancel('pointercancel');
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      dragging = false;
      bridge.cancel('escape');
      return;
    }
    if (
      (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) &&
      currentSnapshot &&
      currentSnapshot.phase === 'desktop' &&
      !dragging &&
      typeof bridge.openContextMenu === 'function'
    ) {
      event.preventDefault();
      bridge.openContextMenu();
    }
  });

  window.addEventListener('beforeunload', () => {
    if (engine) {
      try { engine.destroy(); } catch {}
      engine = null;
    }
  });

  publishDebugStatus();
  if (typeof bridge.requestReady === 'function') bridge.requestReady();
})();
