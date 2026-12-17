'use strict';

/**
 * @file Coordinator for extended desktop pets (Pets 3-6):
 * Physics Clawd, Hakimi 3D + Community Kit Pulse, Hakimi 2D Loop, and Starlight Mischief Tabby.
 * Keeps src-hub/main.cjs cleanly below the 2,800-line modularization guardrail.
 */

const { createPhysicsPetRuntime } = require('./physics-pet-ipc.cjs');
const { initCommunityKitAndHakimi3D } = require('./hakimi3d-pet-ipc.cjs');
const { initHakimiLoopRuntime } = require('./hakimi-loop-ipc.cjs');
const { initMischiefCatRuntime } = require('./mischief-cat-ipc.cjs');

function createExtraPetsCoordinator(deps = {}) {
  const {
    ipcMain,
    safeStorage,
    clipboard,
    dialog,
    shell,
    paths,
    version,
    trustedHub,
    updateHubConfig,
    skinSettings,
    mediaServer,
    telemetryAggregator,
    contextMonitor,
    getHostController,
    getHubCfg,
    setHubCfg,
    getHubWin,
    getHiveMonitor,
    openHub,
    persistBoundHostProfile,
    rebuildTrayMenu,
    pushHubState,
    buildFullSnapshot,
  } = deps;

  const physicsPetRuntime = createPhysicsPetRuntime({
    ipcMain,
    paths,
    trustedHub,
    updateHubConfig,
    getHubWin,
    getHubCfg,
    setHubCfg,
    getHiveMonitor,
    getContextMonitor: () => contextMonitor,
    persistBoundHostProfile,
    rebuildTrayMenu,
    pushHubState,
    buildFullSnapshot,
  });

  const communityKitRuntime = initCommunityKitAndHakimi3D({
    ipcMain,
    paths,
    trustedHub,
    updateHubConfig,
    skinSettings,
    mediaServer,
    telemetryAggregator,
    contextMonitor,
    getHostController,
    getHubCfg,
    setHubCfg,
    getHubWin,
    openHub,
    persistBoundHostProfile,
    rebuildTrayMenu,
    pushHubState,
    buildFullSnapshot,
  });

  const hakimiLoopRuntime = initHakimiLoopRuntime({
    ipcMain,
    safeStorage,
    clipboard,
    paths,
    version,
    trustedHub,
    updateHubConfig,
    skinSettings,
    contextMonitor,
    getHostController,
    getHubCfg,
    setHubCfg,
    openHub,
    persistBoundHostProfile,
    rebuildTrayMenu,
    pushHubState,
    buildFullSnapshot,
  });

  const mischiefCatRuntime = initMischiefCatRuntime({
    ipcMain,
    dialog,
    shell,
    paths,
    trustedHub,
    updateHubConfig,
    getHubCfg,
    setHubCfg,
    getHubWin,
    persistBoundHostProfile,
    rebuildTrayMenu,
    pushHubState,
    buildFullSnapshot,
  });

  function getSnapshotFields() {
    return {
      physicsPet: physicsPetRuntime ? physicsPetRuntime.getState() : null,
      hakimi3dPet: communityKitRuntime ? communityKitRuntime.getHakimi3DState() : null,
      communityPulse: communityKitRuntime ? communityKitRuntime.getPulseSummary() : null,
      hakimiLoopPet: hakimiLoopRuntime ? hakimiLoopRuntime.getState() : null,
      hakimiQuota: hakimiLoopRuntime ? hakimiLoopRuntime.getQuotaState() : null,
      mischiefCatPet: mischiefCatRuntime ? mischiefCatRuntime.getState() : null,
    };
  }

  function getTraySigFields(s = {}) {
    return {
      physicsEnabled: Boolean(physicsPetRuntime?.isEnabled()),
      physicsSkin: physicsPetRuntime?.getState?.()?.skin || '',
      hakimi3d: communityKitRuntime?.getTraySigPart?.() || '',
      hakimiLoop: hakimiLoopRuntime?.getTraySigPart?.() || '',
      mischiefCat: mischiefCatRuntime?.getTraySigPart?.() || '',
      cTheme: s.communityThemeId || 'off',
      hTheme: s.hakimiThemePreset || 'off',
    };
  }

  function getTrayServices() {
    return {
      getPhysicsPetService: () => physicsPetRuntime?.getService?.(),
      getHakimi3DService: () => communityKitRuntime?.getHakimi3DService?.(),
      getHakimiLoopService: () => hakimiLoopRuntime?.getHakimiLoopService?.(),
      getMischiefCatService: () => mischiefCatRuntime?.getService?.(),
    };
  }

  function syncEnabledFromPatch(hubPatch, hubCfg) {
    if (!hubPatch) return;
    if ('physicsPetEnabled' in hubPatch) physicsPetRuntime?.syncEnabled(hubCfg.physicsPetEnabled);
    if ('hakimi3dPetEnabled' in hubPatch) communityKitRuntime?.syncEnabled(hubCfg.hakimi3dPetEnabled);
    if ('hakimiLoopPetEnabled' in hubPatch) hakimiLoopRuntime?.syncEnabled(hubCfg.hakimiLoopPetEnabled);
    if ('mischiefCatPetEnabled' in hubPatch) mischiefCatRuntime?.syncEnabled(hubCfg.mischiefCatPetEnabled);
  }

  function handleHostAction(action) {
    return Boolean(
      communityKitRuntime?.handleHostAction?.(action)
      || hakimiLoopRuntime?.handleHostAction?.(action)
    );
  }

  async function startAll() {
    await physicsPetRuntime?.start?.();
    await communityKitRuntime?.start?.();
    await hakimiLoopRuntime?.start?.();
    await mischiefCatRuntime?.start?.();
  }

  function feedActivity(snap) {
    try { communityKitRuntime?.feedActivity?.(snap); } catch {}
    try { hakimiLoopRuntime?.feedActivity?.(snap); } catch {}
  }

  function feedContext(snap) {
    try { hakimiLoopRuntime?.feedContext?.(snap); } catch {}
  }

  function stopAll() {
    try { physicsPetRuntime?.stop?.(); } catch {}
    try { communityKitRuntime?.stop?.(); } catch {}
    try { hakimiLoopRuntime?.stop?.(); } catch {}
    try { mischiefCatRuntime?.stop?.(); } catch {}
  }

  return {
    getSnapshotFields,
    getTraySigFields,
    getTrayServices,
    syncEnabledFromPatch,
    handleHostAction,
    startAll,
    feedActivity,
    feedContext,
    stopAll,
    getPhysicsPetService: () => physicsPetRuntime?.getService?.(),
    getHakimi3DService: () => communityKitRuntime?.getHakimi3DService?.(),
    getHakimiLoopService: () => hakimiLoopRuntime?.getHakimiLoopService?.(),
    getMischiefCatService: () => mischiefCatRuntime?.getService?.(),
  };
}

module.exports = { createExtraPetsCoordinator };
