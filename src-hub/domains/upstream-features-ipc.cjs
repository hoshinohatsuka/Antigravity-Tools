/**
 * @file Modular Hub IPC dispatcher for smooth-pet toggle and upstream synced features.
 * Isolates extended Hub IPC channels outside ipc-enhance-mobile.cjs and main.cjs.
 */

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
    pushHubState,
    buildFullSnapshot,
    rebuildTrayMenu,
  } = ctx;

  ipcMain.handle('tools:upstream-action', async (e, action, payload = {}) => {
    if (!trustedHub(e)) return null;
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
      try { rebuildTrayMenu?.(); } catch {}
      try { pushHubState?.(true); } catch {}
      return buildFullSnapshot();
    }
    return buildFullSnapshot();
  });
}

module.exports = { registerUpstreamFeaturesIpc };
