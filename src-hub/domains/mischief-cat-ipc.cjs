'use strict';

/**
 * @file Unified Hub IPC & runtime controller for the 6th desktop pet:
 * Antigravity-MischiefCat-Pet (Starlight Mischief Tabby).
 */

const fs = require('node:fs');
const path = require('node:path');
const { createMischiefCatPetService } = require('../../Antigravity-MischiefCat-Pet/electron/pet-service.cjs');

function initMischiefCatRuntime(ctx = {}) {
  const {
    ipcMain,
    dialog,
    shell,
    paths,
    trustedHub = () => false,
    updateHubConfig,
    getHubCfg,
    setHubCfg,
    getHubWin = () => null,
    persistBoundHostProfile,
    rebuildTrayMenu,
    pushHubState,
    buildFullSnapshot,
    createPetServiceFn = createMischiefCatPetService,
  } = ctx;

  const noPetsFlag = Array.isArray(process.argv) && process.argv.includes('--no-pets');
  const dataDir = paths?.mischiefCatPetDir || path.join(paths?.rootDir || process.cwd(), 'mischief-cat-pet');
  const hubCfg0 = typeof getHubCfg === 'function' ? getHubCfg() : {};

  const service = createPetServiceFn({
    dataDir,
    onStateChange: () => {
      try { rebuildTrayMenu?.(); } catch {}
      try { pushHubState?.(); } catch {}
    },
    onRequestDisable: () => {
      if (typeof updateHubConfig === 'function' && paths?.hubSettingsPath) {
        const nextHub = updateHubConfig({ mischiefCatPetEnabled: false }, paths.hubSettingsPath);
        if (typeof setHubCfg === 'function') setHubCfg(nextHub);
        try { persistBoundHostProfile?.({ forceHubData: nextHub }); } catch {}
      }
      try { rebuildTrayMenu?.(); } catch {}
      try { pushHubState?.(true); } catch {}
    },
  });

  if (Boolean(hubCfg0?.mischiefCatPetEnabled) && !noPetsFlag && !service.isEnabled()) {
    void service.setEnabled(true).catch(() => {});
  }

  if (ipcMain && typeof ipcMain.handle === 'function') {
    ipcMain.handle('tools:mischief-cat-action', async (event, action, payload = {}) => {
      if (!trustedHub(event)) return null;
      const act = String(action || '').trim();

      if (act === 'toggle') {
        const cur = typeof getHubCfg === 'function' ? getHubCfg() : {};
        const nextVal = payload && typeof payload.enabled === 'boolean'
          ? payload.enabled
          : !Boolean(cur?.mischiefCatPetEnabled);
        const nextHub = updateHubConfig({ mischiefCatPetEnabled: nextVal }, paths.hubSettingsPath);
        setHubCfg(nextHub);
        await service.setEnabled(nextVal);
        persistBoundHostProfile?.({ forceHubData: nextHub });
        rebuildTrayMenu?.();
        pushHubState?.(true);
        return buildFullSnapshot?.() || service.getState();
      }

      if (act === 'setConfig' && payload && typeof payload === 'object') {
        await service.setConfig(payload);
        rebuildTrayMenu?.();
        pushHubState?.();
        return buildFullSnapshot?.() || service.getState();
      }

      if (act === 'dragNote') {
        await service.dragPopup({ kind: 'note' });
      } else if (act === 'dragMeme') {
        await service.dragPopup({ kind: 'meme' });
      } else if (act === 'clearPopups') {
        service.clearPopups();
      } else if (act === 'feedCrumbs') {
        service.feedCrumbs(payload);
      } else if (act === 'toggleJail') {
        service.toggleJail(payload?.jailed);
      } else if (act === 'setHat') {
        await service.setConfig({ hatId: String(payload?.hatId || 'none') });
      } else if (act === 'setNameTag') {
        await service.setConfig({
          ...(payload?.nameTag !== undefined ? { nameTag: String(payload.nameTag) } : {}),
          ...(payload?.nameTagColor !== undefined ? { nameTagColor: String(payload.nameTagColor) } : {}),
        });
      } else if (act === 'setToy') {
        await service.setConfig({ activeToy: String(payload?.activeToy || 'none') });
      } else if (act === 'meow') {
        service.meow();
      } else if (act === 'cursorPrank') {
        service.startCursorChasePrank({ manual: true });
      } else if (act === 'banish') {
        await service.banish('hub');
      } else if (act === 'pickCustomAssetsDir' && dialog) {
        const res = await dialog.showOpenDialog(getHubWin(), { properties: ['openDirectory'] });
        if (!res.canceled && res.filePaths && res.filePaths[0]) {
          await service.setConfig({ customAssetsDir: res.filePaths[0] });
        }
      } else if (act === 'openCustomAssetsDir' && shell) {
        const dir = service.getState().customAssetsDir || dataDir;
        try { fs.mkdirSync(dir, { recursive: true }); } catch {}
        await shell.openPath(dir);
      }

      rebuildTrayMenu?.();
      pushHubState?.();
      return buildFullSnapshot?.() || service.getState();
    });
  }

  async function start() {
    const cur = typeof getHubCfg === 'function' ? getHubCfg() : {};
    if (Boolean(cur?.mischiefCatPetEnabled) && !noPetsFlag) {
      await service.setEnabled(true);
    }
    return service.getState();
  }

  async function syncEnabled(enabled) {
    if (noPetsFlag && enabled) return;
    await service.setEnabled(Boolean(enabled));
  }

  async function stop() {
    await service.stop();
  }

  function getTraySigPart() {
    const st = service.getState();
    return `${st.enabled ? 1 : 0}:${st.mischiefEnabled ? 1 : 0}:${st.jailed ? 1 : 0}:${st.activePopups || 0}`;
  }

  return {
    start,
    stop,
    syncEnabled,
    isEnabled: () => service.isEnabled(),
    getState: () => service.getState(),
    getService: () => service,
    getTraySigPart,
  };
}

module.exports = { initMischiefCatRuntime };
