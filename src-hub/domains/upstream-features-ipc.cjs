/**
 * @file Modular Hub IPC dispatcher for smooth-pet toggle and upstream synced features.
 * Isolates extended Hub IPC channels outside ipc-enhance-mobile.cjs and main.cjs.
 */

const fs = require('node:fs');
const path = require('node:path');
const { inspectSingleFileForCrop, readImageForCropDataUrl } = require('./wallpaper-crop-ipc.cjs');
const { listH5WallpapersInDir, listReplyStickersInDir } = require('../../Antigravity-Dream-Skin/src/domain/media-server.cjs');

function registerUpstreamFeaturesIpc(ctx) {
  const {
    ipcMain,
    trustedHub,
    paths,
    updateHubConfig,
    getHubCfg,
    setHubCfg,
    getCatService,
    getHachimiService,
    getPhysicsPetService,
    getHakimi3DService,
    detectMediaMime,
    pushHubState,
    buildFullSnapshot,
    rebuildTrayMenu,
  } = ctx;

  ipcMain.handle('tools:upstream-action', async (e, action, payload = {}) => {
    if (!trustedHub(e)) return null;
    if (action === 'crop-source') {
      return readImageForCropDataUrl(payload?.path, { detectMediaMime });
    }
    if (action === 'inspect-drop-paths') {
      const rawPaths = Array.isArray(payload?.paths) ? payload.paths : [];
      const items = [];
      const dirPaths = [];
      for (const raw of rawPaths) {
        const cleaned = String(raw || '').trim();
        if (!cleaned) continue;
        try {
          const st = fs.statSync(cleaned);
          if (st.isDirectory()) {
            dirPaths.push(cleaned);
            continue;
          }
        } catch {}
        items.push(inspectSingleFileForCrop(cleaned, { detectMediaMime, includeCropDataUrl: false }));
      }
      return { ok: true, items, dirPaths };
    }
    if (action === 'list-h5-wallpapers') {
      const h5Dir = path.resolve(__dirname, '../../Antigravity-Dream-Skin/assets/wallpapers/h5-wallpapers');
      const stickersDir = path.resolve(__dirname, '../../Antigravity-Dream-Skin/assets/reply-stickers');
      const items = listH5WallpapersInDir(h5Dir);
      const stickersCount = listReplyStickersInDir(stickersDir).length;
      return { ok: true, items, stickersCount };
    }
    if (action === 'set-pets-low-gpu') {
      const enabled = Boolean(payload?.enabled);
      const nextHub = updateHubConfig({ petsLowGpuIdle: enabled }, paths.hubSettingsPath);
      setHubCfg(nextHub);
      try {
        const cat = getCatService?.();
        if (cat?.setLowGpuIdle) cat.setLowGpuIdle(enabled);
        else cat?.apply?.({ lowGpuIdle: enabled });
      } catch {}
      try {
        getHachimiService?.()?.setLowGpuIdle?.(enabled);
      } catch {}
      try {
        getPhysicsPetService?.()?.setLowGpuIdle?.(enabled);
      } catch {}
      try {
        getHakimi3DService?.()?.setLowGpuIdle?.(enabled);
      } catch {}
      try { rebuildTrayMenu?.(); } catch {}
      try { pushHubState?.(true); } catch {}
      return buildFullSnapshot();
    }
    if (action === 'get-screen-chat-state') {
      const cat = getCatService?.();
      return {
        ok: true,
        state: cat?.getScreenChatState?.() || {
          status: 'off',
          enabled: false,
          autoEnabled: false,
          tone: 'warm',
          seconds: 90,
          scope: 'host',
          memoryCount: 0,
          sessionTurns: 0,
          maxSessionTurns: 6,
          cliAvailable: false,
          error: '',
        },
      };
    }
    if (action === 'set-screen-chat') {
      const cat = getCatService?.();
      const state = cat?.updateScreenChatSettings?.(payload || {}) || null;
      try { pushHubState?.(true); } catch {}
      return { ok: true, state, cat: buildFullSnapshot()?.cat || null };
    }
    if (action === 'trigger-screen-chat') {
      const cat = getCatService?.();
      const state = cat?.triggerScreenChat ? await cat.triggerScreenChat() : null;
      return { ok: Boolean(state), state };
    }
    if (action === 'reply-screen-chat') {
      const cat = getCatService?.();
      const state = cat?.replyScreenChat ? await cat.replyScreenChat(String(payload?.text || '')) : null;
      return { ok: Boolean(state), state };
    }
    if (action === 'dismiss-screen-chat') {
      const cat = getCatService?.();
      const state = cat?.dismissScreenChat ? cat.dismissScreenChat() : null;
      return { ok: Boolean(state), state };
    }
    if (action === 'reset-screen-chat-session') {
      const cat = getCatService?.();
      const state = cat?.resetScreenChatSession ? cat.resetScreenChatSession() : null;
      return { ok: Boolean(state), state };
    }
    if (action === 'clear-screen-chat-memory') {
      const cat = getCatService?.();
      const res = cat?.clearScreenChatMemory ? await cat.clearScreenChatMemory() : { cleared: false, state: null };
      return { ok: Boolean(res?.cleared), state: res?.state || null };
    }
    return buildFullSnapshot();
  });
}

module.exports = { registerUpstreamFeaturesIpc };
