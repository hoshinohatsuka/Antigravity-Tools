/**
 * Host Asset Bridge & Linux In-Host Pet Payload Coordinator.
 * - Converts local sprites/audio/pet images into bounded LRU data URLs for CDP blob delivery
 *   when host CSP/autoplay blocks loopback HTTP requests.
 * - Plays headpat/companion voice lines cleanly in Hub audio or Linux CLI player fallback.
 * - Bridges in-host Linux Wayland pet interactions back to Cat-Widget & Hachimi-Pet services.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const MAX_CACHE_ENTRIES = 48;
const MAX_BRIDGE_FILE_BYTES = 3 * 1024 * 1024;
const HIVE_ROLES = new Set(['neon', 'hydrogen', 'carbon', 'claude', 'gpt']);

function finiteOrNull(v) {
  return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
}

function pickHiveCatRelPath(pack, state) {
  if (typeof pack !== 'string' || !pack.startsWith('hive-')) return '';
  const role = pack.slice(5);
  if (!HIVE_ROLES.has(role)) return '';
  const action = state === 'thinking'
    ? 'thinking'
    : state === 'warning'
      ? 'asking'
      : (state === 'pressed' || state === 'happy' ? 'editing' : 'idle');
  return `${role}-${action}.png`;
}

function createHostAssetBridge({
  fs: fsMod = fs,
  path: pathMod = path,
  spawnFn = spawn,
  pathToFileURL: pathToFileURLFn = pathToFileURL,
  mediaServer,
  skinSettings,
  getHubWin,
  getHostController,
  getCatService,
  getHachimiService,
  getHiveActivity,
  openHub,
  pushHubState,
} = {}) {
  const dataUrlCache = new Map();
  const lastVariantByRole = {};
  let activeAudioChild = null;
  let cachedHachimiPos = null;

  function cacheGet(key) {
    if (!dataUrlCache.has(key)) return null;
    const val = dataUrlCache.get(key);
    dataUrlCache.delete(key);
    dataUrlCache.set(key, val);
    return val;
  }

  function cacheSet(key, val) {
    if (dataUrlCache.has(key)) dataUrlCache.delete(key);
    dataUrlCache.set(key, val);
    while (dataUrlCache.size > MAX_CACHE_ENTRIES) {
      const oldest = dataUrlCache.keys().next().value;
      if (oldest === undefined) break;
      dataUrlCache.delete(oldest);
    }
  }

  function resolveAssetEntry({ kind = 'sprite', relPath = '', pack = '', skin = '' } = {}) {
    const cleanRel = String(relPath || '').replace(/^\/+/, '');
    if (!cleanRel || !mediaServer) return null;
    if (kind === 'audio') {
      return mediaServer.resolveHiveAudioFile?.(cleanRel) || null;
    }
    if (kind === 'cat' || kind === 'hachimi') {
      return mediaServer.resolvePetAssetFile?.(kind, cleanRel) || null;
    }
    const qs = new URLSearchParams();
    if (pack) qs.set('pack', String(pack));
    if (skin) qs.set('skin', String(skin));
    const syntheticUrl = new URL(`http://127.0.0.1/hive-sprites/${cleanRel}${qs.toString() ? '?' + qs.toString() : ''}`);
    return mediaServer._resolveHiveSpriteRequest?.(cleanRel, syntheticUrl) || null;
  }

  function resolveAssetDataUrl(opts = {}) {
    const key = JSON.stringify([opts.kind || 'sprite', opts.relPath || '', opts.pack || '', opts.skin || '']);
    const hit = cacheGet(key);
    if (hit) return hit;

    const resolved = resolveAssetEntry(opts);
    if (!resolved?.absPath) return null;
    try {
      const st = fsMod.statSync(resolved.absPath);
      if (!st.isFile() || st.size <= 0 || st.size > MAX_BRIDGE_FILE_BYTES) return null;
      const b64 = fsMod.readFileSync(resolved.absPath).toString('base64');
      const mime = resolved.mime || 'application/octet-stream';
      const out = { ok: true, mime, dataUrl: `data:${mime};base64,${b64}`, absPath: resolved.absPath };
      cacheSet(key, out);
      return out;
    } catch {
      return null;
    }
  }

  function stopCliAudio() {
    if (activeAudioChild && !activeAudioChild.killed) {
      try { activeAudioChild.kill('SIGTERM'); } catch {}
    }
    activeAudioChild = null;
  }

  function spawnLinuxPlayerFallback(absPath, volume) {
    const vol = Math.max(0, Math.min(1, Number.isFinite(Number(volume)) ? Number(volume) : 0.75));
    const candidates = [
      ['ffplay', ['-nodisp', '-autoexit', '-loglevel', 'quiet', '-volume', String(Math.round(vol * 100)), absPath]],
      ['pw-play', ['--volume', vol.toFixed(2), absPath]],
      ['paplay', [absPath]],
    ];
    let idx = 0;
    const tryNext = () => {
      if (idx >= candidates.length) return;
      const [bin, args] = candidates[idx++];
      try {
        const child = spawnFn(bin, args, { shell: false, stdio: 'ignore' });
        activeAudioChild = child;
        child.once('error', () => {
          if (activeAudioChild === child) activeAudioChild = null;
          tryNext();
        });
        child.once('exit', () => {
          if (activeAudioChild === child) activeAudioChild = null;
        });
        child.unref?.();
      } catch {
        tryNext();
      }
    };
    stopCliAudio();
    tryNext();
  }

  function playAudioFile(absPath, volume = 0.75) {
    if (!absPath) return false;
    try {
      if (!fsMod.existsSync(absPath)) return false;
    } catch {
      return false;
    }
    const clampedVol = Math.max(0, Math.min(1, Number.isFinite(Number(volume)) ? Number(volume) : 0.75));
    const hubWin = typeof getHubWin === 'function' ? getHubWin() : null;
    if (hubWin && !hubWin.isDestroyed() && hubWin.webContents && !hubWin.webContents.isDestroyed()) {
      try {
        hubWin.webContents.send('tools:play-audio', {
          url: pathToFileURLFn(absPath).href,
          volume: clampedVol,
        });
        return true;
      } catch {}
    }
    if (process.platform === 'linux') {
      spawnLinuxPlayerFallback(absPath, clampedVol);
      return true;
    }
    return false;
  }

  function playHeadpatVoiceFallback(role = 'neon', volume = 0.75) {
    const safeRole = HIVE_ROLES.has(role) ? role : 'neon';
    const prev = Number(lastVariantByRole[safeRole] || 0);
    const pool = [1, 2, 3].filter((v) => v !== prev);
    const variant = pool[Math.floor(Math.random() * pool.length)] || 1;
    lastVariantByRole[safeRole] = variant;
    const resolved = mediaServer?.resolveHiveAudioFile?.(`headpat/${safeRole}-${variant}.mp3`);
    if (!resolved?.absPath) return false;
    return playAudioFile(resolved.absPath, volume);
  }

  function buildLinuxHostPetsPayload() {
    const catService = getCatService?.();
    const hachimiService = getHachimiService?.();
    const catEnabled = Boolean(catService?.isEnabled?.());
    const hachimiEnabled = Boolean(hachimiService?.isEnabled?.());
    const mediaOrigin = mediaServer?.port ? `http://127.0.0.1:${mediaServer.port}` : '';
    const mediaToken = mediaServer?.token || '';

    let cat = null;
    if (catEnabled && catService?.getSnapshot) {
      const snap = catService.getSnapshot();
      const s = snap.settings || {};
      const l = snap.ledger || {};
      const rolePack = s.characterPack || 'gemini-star-v1';
      const hiveSpriteRel = pickHiveCatRelPath(rolePack, snap.state);
      cat = {
        enabled: true,
        state: snap.state || 'idle',
        persistentState: snap.persistentState || 'idle',
        facing: snap.facing || 'left',
        dockSide: snap.dockSide || s.dockLock || '',
        scale: Number(s.scale || 220),
        x: finiteOrNull(s.x),
        y: finiteOrNull(s.y),
        lowGpuIdle: s.lowGpuIdle !== false,
        reducedMotion: Boolean(s.reducedMotion),
        bubbleOn: s.bubbleOn !== false,
        bubblePage: s.bubblePage || 'quota',
        clickThrough: Boolean(s.clickThrough),
        sound: Boolean(s.sound),
        volume: Number(s.volume ?? 0.35),
        easterEggs: s.easterEggs !== false,
        headpatVoice: Boolean(s.headpatVoice),
        characterPack: rolePack,
        hiveSpriteRel,
        multiDayOn: Boolean(s.multiDayOn),
        quotaWindows: snap.quotaWindows || {},
        context: snap.context || {},
        agentActivity: snap.agentActivity || {},
        cosmetics: snap.cosmetics || {},
        dialogue: snap.dialogue || {},
        todayTokens: l.todayTokens || { total: 0, prompt: 0, cache: 0, output: 0 },
        todaySteps: Number(l.todaySteps || 0),
        latest: l.latest || null,
      };
    }

    let hachimi = null;
    if (hachimiEnabled && hachimiService?.getState) {
      const st = hachimiService.getState();
      const hs = st.settings || {};
      const act = getHiveActivity?.() || {};
      const hx = finiteOrNull(hs.linuxX) ?? (cachedHachimiPos ? cachedHachimiPos.x : null);
      const hy = finiteOrNull(hs.linuxY) ?? (cachedHachimiPos ? cachedHachimiPos.y : null);
      hachimi = {
        enabled: true,
        scheme: hs.scheme || 'astral',
        outfit: hs.outfit || 'maid',
        roam: hs.roam || 'free',
        scale: Number(hs.scale ?? 0.95),
        hudScale: Number(hs.hudScale ?? 1),
        hudGap: Number(hs.hudGap ?? 6),
        opacity: Number(hs.opacity ?? 1),
        soundOn: hs.soundOn !== false,
        clickThroughLocked: Boolean(st.clickThroughLocked),
        x: hx,
        y: hy,
        actionLabel: act.actionLabel || '待命中',
        roleLabel: act.roleLabel || 'Neon',
        active: Boolean(act.active),
      };
    }

    return {
      active: Boolean(catEnabled || hachimiEnabled),
      mediaOrigin,
      mediaToken,
      cat,
      hachimi,
    };
  }

  function handleHostAction(action) {
    if (!action || typeof action !== 'object') return false;

    if (action.type === 'hive-fetch-asset') {
      const reqId = String(action.reqId || '');
      if (!reqId) return true;
      const targetGlobal = action.target === 'linux-pets' ? '__agyLinuxPetsV1' : '__agyHiveCompanionV1';
      const entry = resolveAssetDataUrl({
        kind: action.kind || 'sprite',
        relPath: action.relPath || '',
        pack: action.pack || '',
        skin: action.skin || '',
      });
      const hostController = getHostController?.();
      if (hostController?.client && !hostController.client.closed) {
        const js = `window[${JSON.stringify(targetGlobal)}]?.__deliverAsset?.(${JSON.stringify(reqId)}, ${JSON.stringify(entry?.dataUrl || '')}, ${JSON.stringify(entry?.mime || '')})`;
        hostController.client.evaluate(js).catch(() => {});
      }
      return true;
    }

    if (action.type === 'hive-play-audio') {
      const resolved = resolveAssetEntry({
        kind: action.kind === 'cat' ? 'cat' : 'audio',
        relPath: action.relPath || '',
      });
      if (resolved?.absPath) {
        playAudioFile(resolved.absPath, action.volume ?? 0.75);
      }
      return true;
    }

    if (action.type === 'linux-pet-action') {
      const cmd = String(action.action || '');
      const catService = getCatService?.();
      const hachimiService = getHachimiService?.();
      if (cmd === 'open-hub-pets') {
        openHub?.('pets');
        return true;
      }
      if (cmd === 'cat-copy-compact') {
        catService?.copyCompactPrompt?.();
        return true;
      }
      if (cmd === 'cat-headpat') {
        const snap = catService?.getSnapshot?.();
        const s = snap?.settings || {};
        if (s.headpatVoice && s.sound) {
          const pack = String(s.characterPack || '');
          const role = pack.startsWith('hive-') ? pack.slice(5) : 'neon';
          playHeadpatVoiceFallback(role, s.volume ?? 0.5);
        }
        return true;
      }
      if (cmd === 'cat-save-pos' && Number.isFinite(Number(action.x)) && Number.isFinite(Number(action.y))) {
        const cx = Math.round(Number(action.x));
        const cy = Math.round(Number(action.y));
        if (typeof catService?.setOverlayPosition === 'function') {
          catService.setOverlayPosition(cx, cy);
        } else {
          catService?.apply?.({ dockLock: '' });
        }
        pushHubState?.();
        return true;
      }
      if (cmd === 'cat-save-settings' && action.patch && typeof action.patch === 'object') {
        catService?.apply?.(action.patch);
        pushHubState?.();
        return true;
      }
      if (cmd === 'hachimi-save-pos' && Number.isFinite(Number(action.x)) && Number.isFinite(Number(action.y))) {
        cachedHachimiPos = { x: Math.round(Number(action.x)), y: Math.round(Number(action.y)) };
        hachimiService?.updateSettings?.({ linuxX: cachedHachimiPos.x, linuxY: cachedHachimiPos.y });
        pushHubState?.();
        return true;
      }
      if (cmd === 'hachimi-command' && action.cmd) {
        if (action.cmd === 'reset') {
          cachedHachimiPos = null;
          hachimiService?.updateSettings?.({ linuxX: null, linuxY: null });
          getHostController?.()?.tick?.();
          pushHubState?.();
        } else if (action.cmd === 'stats' || action.cmd === 'hud-settings') {
          openHub?.('pets');
        } else {
          hachimiService?.sendCommand?.(action.cmd);
        }
        return true;
      }
      return true;
    }

    return false;
  }

  function dispose() {
    stopCliAudio();
    dataUrlCache.clear();
  }

  return {
    resolveAssetDataUrl,
    playAudioFile,
    playHeadpatVoiceFallback,
    buildLinuxHostPetsPayload,
    handleHostAction,
    dispose,
  };
}

module.exports = {
  pickHiveCatRelPath,
  createHostAssetBridge,
};
