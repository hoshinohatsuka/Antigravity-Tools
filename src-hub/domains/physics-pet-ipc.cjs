/**
 * @file Unified Hub IPC & telemetry runtime for the 3rd desktop pet engine (Antigravity Physics Pet).
 * Keeps src-hub/main.cjs and src-hub/domains/ipc-enhance-mobile.cjs decoupled and slim.
 */

const { createPhysicsPetService } = require('../../Antigravity-Physics-Pet/electron/pet-service.cjs');

function createPhysicsPetRuntime(ctx = {}) {
  const {
    ipcMain,
    paths,
    trustedHub = () => false,
    updateHubConfig,
    getHubWin,
    getHubCfg,
    setHubCfg,
    getHiveMonitor,
    getContextMonitor,
    persistBoundHostProfile,
    rebuildTrayMenu,
    pushHubState,
    buildFullSnapshot,
    createServiceFn = createPhysicsPetService,
  } = ctx;

  const hubCfg0 = getHubCfg ? getHubCfg() : {};
  const noPetsFlag = Array.isArray(process.argv) && process.argv.includes('--no-pets');
  const service = createServiceFn({
    dataDir: paths?.physicsPetDir,
    enabled: Boolean(hubCfg0?.physicsPetEnabled) && !noPetsFlag,
    lowGpuIdle: Boolean(hubCfg0?.petsLowGpuIdle),
    onStateChange: () => {
      try { rebuildTrayMenu?.(); } catch {}
      try { pushHubState?.(); } catch {}
    },
  });

  let ipcBound = false;
  let hiveUnsub = null;
  let ctxUnsub = null;

  function registerIpc() {
    if (ipcBound || !ipcMain || typeof ipcMain.handle !== 'function') return;
    ipcBound = true;

    ipcMain.handle('tools:physics-pet-action', async (e, action, payload = {}) => {
      if (!trustedHub(e)) return null;
      switch (action) {
        case 'toggle': {
          const nextVal = Boolean(payload?.enabled);
          const nextHub = updateHubConfig({ physicsPetEnabled: nextVal }, paths.hubSettingsPath);
          setHubCfg?.(nextHub);
          await service.setEnabled(nextVal && !noPetsFlag);
          persistBoundHostProfile?.({ forceHubData: nextHub });
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        }
        case 'get-state':
          service.pingOverlayTelemetry?.();
          return { ok: true, state: service.getState(), full: buildFullSnapshot() };
        case 'set-skin':
          service.setSkin(payload?.id);
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'set-scale':
          service.setScale(payload?.scale);
          pushHubState?.();
          return buildFullSnapshot();
        case 'step-scale':
          service.stepScale(payload?.delta);
          pushHubState?.();
          return buildFullSnapshot();
        case 'debug-cmd':
          service.sendDebugCmd(payload?.cmd, payload?.arg);
          pushHubState?.();
          return buildFullSnapshot();
        case 'tuning-set':
          service.patchTuning(payload?.patch || {});
          return buildFullSnapshot();
        case 'tuning-save': {
          const savedPath = service.saveCurrentTuning(payload?.tuning || null);
          return { ...buildFullSnapshot(), physicsSavePath: savedPath };
        }
        case 'tuning-reset':
          service.resetTuning();
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'open-debug':
          await service.openDebugWindow();
          return buildFullSnapshot();
        case 'open-assistant':
          await service.openAssistantWindow();
          return buildFullSnapshot();
        case 'assistant-save':
          service.saveAssistantData(payload?.data || {});
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'assistant-cmd':
          service.triggerAssistantCmd(payload?.cmd, payload?.kind);
          return buildFullSnapshot();
        case 'assistant-pick-ics': {
          const picked = await service.pickIcsFile(getHubWin?.());
          return { ok: Boolean(picked), path: picked };
        }
        case 'integration-status':
          return { ok: true, integrations: service.getIntegrationsStatus() };
        case 'integration-install':
          await service.installIntegration(payload?.provider, Boolean(payload?.permission));
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'integration-uninstall':
          await service.uninstallIntegration(payload?.provider);
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'integration-agy-telemetry':
          service.setAgyTelemetry(Boolean(payload?.enabled));
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'integration-disconnect':
          service.disconnectIntegration(payload?.provider);
          return buildFullSnapshot();
        case 'integration-test': {
          const ok = service.injectTestEvent(payload || {});
          return { ok: Boolean(ok), full: buildFullSnapshot() };
        }
        default:
          return buildFullSnapshot();
      }
    });
  }

  registerIpc();

  async function start() {
    registerIpc();
    const cur = getHubCfg ? getHubCfg() : {};
    service.setLowGpuIdle(Boolean(cur?.petsLowGpuIdle));
    await service.setEnabled(Boolean(cur?.physicsPetEnabled) && !noPetsFlag);
    await service.start();

    const hive = getHiveMonitor?.();
    if (hive && typeof hive.on === 'function' && !hiveUnsub) {
      const onHiveChange = (snap) => {
        try {
          service.feedAntigravityTelemetry({ hiveSnap: snap });
        } catch {}
      };
      hive.on('change', onHiveChange);
      hiveUnsub = () => {
        try { hive.off?.('change', onHiveChange); } catch {}
        try { hive.removeListener?.('change', onHiveChange); } catch {}
      };
    }

    const ctxMon = getContextMonitor?.();
    if (ctxMon && typeof ctxMon.on === 'function' && !ctxUnsub) {
      const onCtxChange = (snap) => {
        try {
          service.feedAntigravityTelemetry({ contextSnap: snap });
        } catch {}
      };
      ctxMon.on('change', onCtxChange);
      ctxUnsub = () => {
        try { ctxMon.off?.('change', onCtxChange); } catch {}
        try { ctxMon.removeListener?.('change', onCtxChange); } catch {}
      };
    }
  }

  async function stop() {
    if (hiveUnsub) {
      hiveUnsub();
      hiveUnsub = null;
    }
    if (ctxUnsub) {
      ctxUnsub();
      ctxUnsub = null;
    }
    try {
      await service.stop();
    } catch {}
  }

  function syncEnabled(nextVal) {
    const target = Boolean(nextVal) && !noPetsFlag;
    return Promise.resolve(service.setEnabled(target)).catch(() => {});
  }

  return {
    registerIpc,
    start,
    stop,
    syncEnabled,
    isEnabled: () => service.isEnabled(),
    getService: () => service,
    getState: () => service.getState(),
  };
}

module.exports = { createPhysicsPetRuntime };
