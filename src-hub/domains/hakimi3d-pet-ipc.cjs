/**
 * @file Unified Hub IPC, Gemini Pulse telemetry, & 4th desktop pet (Antigravity Hakimi 3D) runtime.
 * Isolates Community Kit & Hakimi 3D handlers outside `src-hub/main.cjs` and `ipc-enhance-mobile.cjs`.
 */

const fs = require('node:fs');
const path = require('node:path');
const { createCommunityPulseService } = require('../../shared/community-pulse-service.cjs');
const { createHakimi3DPetService } = require('../../Antigravity-Hakimi3D-Pet/electron/pet-service.cjs');

function initCommunityKitAndHakimi3D(ctx = {}) {
  const {
    ipcMain,
    paths,
    trustedHub = () => false,
    updateHubConfig,
    skinSettings,
    mediaServer,
    telemetryAggregator,
    contextMonitor,
    getHostController,
    getHubCfg,
    setHubCfg,
    openHub,
    persistBoundHostProfile,
    rebuildTrayMenu,
    pushHubState,
    buildFullSnapshot,
    createPulseServiceFn = createCommunityPulseService,
    createHakimi3DPetServiceFn = createHakimi3DPetService,
  } = ctx;

  const noPetsFlag = Array.isArray(process.argv) && process.argv.includes('--no-pets');

  const pulseService = createPulseServiceFn({
    appDataDirs: contextMonitor?.appDataDirs || [],
    telemetryAggregator,
    pulseSettingsPath: path.join(paths?.rootDir || process.cwd(), 'community-pulse-settings.json'),
    quotaSnapshotPath: path.join(paths?.rootDir || process.cwd(), 'telemetry-quota-snapshot.json'),
  });

  if (mediaServer) {
    mediaServer.communityPulseService = pulseService;
  }

  const hubCfg0 = getHubCfg ? getHubCfg() : {};
  const hakimi3dService = createHakimi3DPetServiceFn({
    dataDir: paths?.hakimi3dPetDir || path.join(paths?.rootDir || process.cwd(), 'hakimi3d-pet'),
    enabled: Boolean(hubCfg0?.hakimi3dPetEnabled) && !noPetsFlag,
    lowGpuIdle: Boolean(hubCfg0?.petsLowGpuIdle),
    getQuotaSummary: () => pulseService.getQuotaHoverSummary(),
    onFocusHost: () => {
      try {
        const hc = getHostController?.();
        if (hc?.client && !hc.client.closed) {
          hc.client.send?.('Page.bringToFront', {}).catch?.(() => {});
          void hc.evaluateInHost?.('window.focus()');
          return { ok: true };
        }
        openHub?.('pets');
      } catch {}
      return { ok: false };
    },
    onHostCommand: (cmdMsg) => {
      try {
        const hc = getHostController?.();
        if (cmdMsg?.command === 'new-chat' && hc?.evaluateInHost) {
          void hc.evaluateInHost(
            '(() => { if (window.__agyDreamSkinV2?.startNewChatAndSeed) { return window.__agyDreamSkinV2.startNewChatAndSeed(""); } const b = document.querySelector("[data-testid=\\"new-conversation-button\\"], button[aria-label*=\\"New Chat\\"], button[aria-label*=\\"新对话\\"]"); if (b) { b.click(); return true; } window.dispatchEvent(new KeyboardEvent("keydown",{key:"i",ctrlKey:true,shiftKey:true,bubbles:true})); return true; })()'
          );
        }
      } catch {}
    },
    onStateChange: () => {
      try { rebuildTrayMenu?.(); } catch {}
      try { pushHubState?.(); } catch {}
    },
  });

  let ipcBound = false;

  function registerIpc() {
    if (ipcBound || !ipcMain || typeof ipcMain.handle !== 'function') return;
    ipcBound = true;

    ipcMain.handle('tools:hakimi3d-pet-action', async (e, action, payload = {}) => {
      if (!trustedHub(e)) return null;
      switch (action) {
        case 'toggle': {
          const nextVal = Boolean(payload?.enabled);
          const nextHub = updateHubConfig({ hakimi3dPetEnabled: nextVal }, paths.hubSettingsPath);
          setHubCfg?.(nextHub);
          await hakimi3dService.setEnabled(nextVal && !noPetsFlag);
          persistBoundHostProfile?.({ forceHubData: nextHub });
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        }
        case 'get-state':
          return { ok: true, state: hakimi3dService.getState(), full: buildFullSnapshot() };
        case 'set-size':
          hakimi3dService.setPetSize(payload?.size);
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'set-sound':
          hakimi3dService.setSoundEnabled(Boolean(payload?.enabled));
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'action':
          await hakimi3dService.triggerAction(payload?.id || 'meow');
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'open':
        case 'summon': {
          const nextHub = updateHubConfig({ hakimi3dPetEnabled: true }, paths.hubSettingsPath);
          setHubCfg?.(nextHub);
          await hakimi3dService.openPetWindow();
          persistBoundHostProfile?.({ forceHubData: nextHub });
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        }
        case 'return-to-dock':
          hakimi3dService.returnToDock();
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'set-host-state':
          hakimi3dService.setHostState(payload?.state || 'idle');
          pushHubState?.(true);
          return buildFullSnapshot();
        default:
          return buildFullSnapshot();
      }
    });

    ipcMain.handle('tools:community-pulse-action', async (e, action, payload = {}) => {
      if (!trustedHub(e)) return null;
      switch (action) {
        case 'summary':
          return {
            ok: true,
            summary: pulseService.getQuotaHoverSummary(),
            settings: pulseService.loadPulseSettings(),
          };
        case 'full': {
          const telemetry = await pulseService.buildFullTelemetryPayload({
            convId: payload?.convId || 'auto',
            compact: Boolean(payload?.compact),
          });
          return { ok: true, telemetry };
        }
        case 'save-settings': {
          const nextPulse = pulseService.savePulseSettings(payload || {});
          const patch = {};
          if (nextPulse.capMode) patch.communityPulseCapMode = nextPulse.capMode;
          if (Object.keys(patch).length > 0 && skinSettings) {
            const nextSkin = skinSettings.update(patch);
            persistBoundHostProfile?.({ forceSkinData: nextSkin });
            await getHostController?.()?.update?.(nextSkin);
          }
          pushHubState?.(true);
          return { ok: true, settings: nextPulse, full: buildFullSnapshot() };
        }
        case 'apply-theme': {
          const themeId = typeof payload?.communityThemeId === 'string' ? payload.communityThemeId : 'off';
          const patch = { communityThemeId: themeId };
          if (themeId !== 'off') patch.enabled = true;
          if (typeof payload?.communityEdgerunnersVariant === 'string') {
            patch.communityEdgerunnersVariant = payload.communityEdgerunnersVariant;
          }
          if (skinSettings) {
            const nextSkin = skinSettings.update(patch);
            persistBoundHostProfile?.({ forceSkinData: nextSkin });
            await getHostController?.()?.update?.(nextSkin);
          }
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        }
        default:
          return buildFullSnapshot();
      }
    });
  }

  registerIpc();

  function handleHostAction(action) {
    if (!action || typeof action !== 'object') return false;
    if (action.type === 'community-dial-action') {
      const p = action.patch && typeof action.patch === 'object' ? action.patch : action;
      const clean = {};
      const nextThemeId = typeof p.communityThemeId === 'string'
        ? p.communityThemeId
        : (typeof p.themeId === 'string' ? p.themeId : null);
      if (nextThemeId !== null) {
        clean.communityThemeId = nextThemeId;
        if (nextThemeId !== 'off') clean.enabled = true;
      }
      const nextVariant = typeof p.communityEdgerunnersVariant === 'string'
        ? p.communityEdgerunnersVariant
        : (typeof p.edgerunnersVariant === 'string' ? p.edgerunnersVariant : null);
      if (nextVariant !== null) clean.communityEdgerunnersVariant = nextVariant;
      if ('communityThemeFxEnabled' in p) clean.communityThemeFxEnabled = Boolean(p.communityThemeFxEnabled);
      if ('communityCursorFxEnabled' in p) clean.communityThemeFxEnabled = Boolean(p.communityCursorFxEnabled);
      if ('communityDialEnabled' in p) clean.communityDialEnabled = Boolean(p.communityDialEnabled);
      if ('communityMuseEnabled' in p) clean.communityMuseEnabled = Boolean(p.communityMuseEnabled);
      if ('communityMuseStageEnabled' in p) clean.communityMuseEnabled = Boolean(p.communityMuseStageEnabled);
      if ('communityClawdEnabled' in p) clean.communityClawdEnabled = Boolean(p.communityClawdEnabled);
      if ('communityPulseRingEnabled' in p) clean.communityPulseRingEnabled = Boolean(p.communityPulseRingEnabled);
      if ('communityPulseDrawerEnabled' in p) clean.communityPulseDrawerEnabled = Boolean(p.communityPulseDrawerEnabled);
      if ('communityCodexQuoteEnabled' in p) clean.communityCodexQuoteEnabled = Boolean(p.communityCodexQuoteEnabled);
      if ('communityModelPickerEnabled' in p) clean.communityModelPickerEnabled = Boolean(p.communityModelPickerEnabled);
      if (Object.keys(clean).length > 0 && skinSettings) {
        const nextSkin = skinSettings.update(clean);
        persistBoundHostProfile?.({ forceSkinData: nextSkin });
        getHostController?.()?.update?.(nextSkin).catch(() => {});
        rebuildTrayMenu?.();
        pushHubState?.(true);
      }
      return true;
    }

    if (action.type === 'community-pulse-save-settings' && action.settings) {
      const nextPulse = pulseService.savePulseSettings(action.settings);
      if (nextPulse.capMode && skinSettings) {
        const nextSkin = skinSettings.update({ communityPulseCapMode: nextPulse.capMode });
        persistBoundHostProfile?.({ forceSkinData: nextSkin });
        getHostController?.()?.update?.(nextSkin).catch(() => {});
        pushHubState?.();
      }
      return true;
    }

    if (action.type === 'hakimi3d-drag-bridge') {
      void hakimi3dService.handleHostDragBridge(action.payload || action);
      return true;
    }

    return false;
  }

  async function start() {
    registerIpc();
    const cur = getHubCfg ? getHubCfg() : {};
    hakimi3dService.setLowGpuIdle(Boolean(cur?.petsLowGpuIdle));
    if (Boolean(cur?.hakimi3dPetEnabled) && !noPetsFlag) {
      await hakimi3dService.start();
    }
  }

  async function stop() {
    try { await hakimi3dService.stop(); } catch {}
    try { pulseService.stop(); } catch {}
  }

  function feedActivity(snap) {
    if (!snap) return;
    try {
      hakimi3dService.feedAntigravityTelemetry({
        busy: snap.phase === 'thinking' || snap.phase === 'typing',
        toolName: snap.activeTool || '',
      });
    } catch {}
  }

  function getTraySigPart() {
    const st = hakimi3dService.getState();
    return `${st.enabled ? 1 : 0}:${st.petSize}:${st.soundEnabled ? 1 : 0}:${st.phase}`;
  }

  function syncEnabled(nextVal) {
    const target = Boolean(nextVal) && !noPetsFlag;
    return Promise.resolve(hakimi3dService.setEnabled(target)).catch(() => {});
  }

  return {
    registerIpc,
    start,
    stop,
    syncEnabled,
    handleHostAction,
    feedActivity,
    getTraySigPart,
    getPulseService: () => pulseService,
    getPulseSummary: () => pulseService.getQuotaHoverSummary(),
    getHakimi3DService: () => hakimi3dService,
    getHakimi3DState: () => hakimi3dService.getState(),
  };
}

module.exports = {
  initCommunityKitAndHakimi3D,
};
