'use strict';

/**
 * @file Unified Hub IPC, Custom HTTP Quota API, Sanitized Diagnostic Bundle, & 5th desktop pet
 * (Antigravity-HakimiLoop-Pet) runtime coordinator.
 */

const fs = require('node:fs');
const path = require('node:path');
const { createHakimiLoopPetService } = require('../../Antigravity-HakimiLoop-Pet/electron/pet-service.cjs');
const { createCustomQuotaService } = require('../../shared/custom-quota-service.cjs');
const { buildDiagnosticBundle, exportDiagnosticToFile } = require('../../shared/diagnostic-bundle.cjs');

function initHakimiLoopRuntime(ctx = {}) {
  const {
    ipcMain,
    safeStorage,
    clipboard,
    paths,
    version = '0.7.9',
    trustedHub = () => false,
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
    createPetServiceFn = createHakimiLoopPetService,
    createQuotaServiceFn = createCustomQuotaService,
  } = ctx;

  const noPetsFlag = Array.isArray(process.argv) && process.argv.includes('--no-pets');
  const dataDir = paths?.hakimiLoopPetDir || path.join(paths?.rootDir || process.cwd(), 'hakimi-loop-pet');

  const quotaService = createQuotaServiceFn({
    dataDir,
    safeStorage: safeStorage || null,
  });

  function resolveQuotaSummary() {
    const custom = quotaService.getQuotaSummary();
    if (custom) return custom;
    const snap = contextMonitor?.snapshot;
    if (snap && snap.online && Number.isFinite(Number(snap.contextPercent))) {
      const rem = Math.max(0, Math.min(100, 100 - Math.round(Number(snap.contextPercent))));
      return {
        remainingPct: rem,
        planName: 'Antigravity Context',
        headline: `剩余可用上下文 · ${rem}%`,
        subline: snap.modelLabel || '',
      };
    }
    return null;
  }

  let lastModelFamily = '';
  let lastEffortTier = '';
  const seenEffortTiers = new Set();

  function detectModelFamily(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/claude/i.test(s)) return 'claude';
    if (/gpt|openai|\bo[134]\b/i.test(s)) return 'gpt';
    if (/deepseek/i.test(s)) return 'deepseek';
    if (/gemini/i.test(s)) return 'gemini';
    return '';
  }

  function detectEffortTier(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/xhigh|extra[\s_-]?high/i.test(s)) return 'xhigh';
    if (/\bmax\b/i.test(s)) return 'max';
    if (/\bhigh\b/i.test(s)) return 'high';
    if (/\bmed(?:ium)?\b/i.test(s)) return 'medium';
    if (/\blow\b/i.test(s)) return 'low';
    return '';
  }

  function handleModelEffortChange({ modelLabel, effortLevel } = {}) {
    const family = detectModelFamily(modelLabel);
    if (family) {
      const changed = Boolean(lastModelFamily && lastModelFamily !== family);
      lastModelFamily = family;
      if (changed) {
        void hakimiLoopService.dispatchAction('modelCameo', family);
        if (hakimiLoopService.isEnabled()) {
          if (family === 'claude') hakimiLoopService.triggerEasterEgg('claude_ojou', 'claude');
          else if (family === 'gpt') hakimiLoopService.triggerEasterEgg('chatgpt_dragon', 'gpt');
          else if (family === 'deepseek') hakimiLoopService.triggerEasterEgg('deepseek_fish', 'deepseek');
        }
      }
    }
    const tier = detectEffortTier(effortLevel);
    if (tier) {
      seenEffortTiers.add(tier);
      const changed = Boolean(lastEffortTier && lastEffortTier !== tier);
      lastEffortTier = tier;
      if (changed) {
        void hakimiLoopService.dispatchAction('effortCameo', tier);
        if (hakimiLoopService.isEnabled()) {
          if (tier === 'low') hakimiLoopService.triggerEasterEgg('effort_flash', 'loweffort');
          else if (tier === 'high' || tier === 'xhigh' || tier === 'max') {
            hakimiLoopService.triggerEasterEgg('effort_overclock', 'overclock');
          }
          if (seenEffortTiers.size >= 3) {
            hakimiLoopService.triggerEasterEgg('effort_master', 'effort');
          }
        }
      }
    }
  }

  function buildHostClickOrKeyExpr(selectors, keyOpts) {
    return `(function(){
      var sels=${JSON.stringify(selectors)};
      for(var i=0;i<sels.length;i++){
        var el=document.querySelector(sels[i]);
        if(el&&typeof el.click==='function'){el.click();return{via:'click',selector:sels[i]};}
      }
      var k=${JSON.stringify(keyOpts)};
      window.dispatchEvent(new KeyboardEvent('keydown',Object.assign({bubbles:true,cancelable:true},k)));
      document.dispatchEvent(new KeyboardEvent('keydown',Object.assign({bubbles:true,cancelable:true},k)));
      return{via:'key',key:k.key};
    })()`;
  }

  const hubCfg0 = getHubCfg ? getHubCfg() : {};
  const hakimiLoopService = createPetServiceFn({
    dataDir,
    enabled: Boolean(hubCfg0?.hakimiLoopPetEnabled) && !noPetsFlag,
    lowGpuIdle: Boolean(hubCfg0?.petsLowGpuIdle),
    getQuotaSummary: resolveQuotaSummary,
    onFocusHost: () => {
      try { openHub?.('pets'); } catch {}
    },
    onHostAction: async (action, payload = {}) => {
      const hc = getHostController?.();
      if (action === 'refresh_quota') {
        const res = await quotaService.refresh(true);
        if (res.quota) hakimiLoopService.pushQuotaSnapshot(res.quota);
        pushHubState?.();
        return { ok: Boolean(res.ok), quota: res.quota };
      }
      if (action === 'sync_quota') {
        const q = resolveQuotaSummary();
        if (q) hakimiLoopService.pushQuotaSnapshot(q);
        return { ok: true, quota: q };
      }
      if (action === 'reload_theme' && hc && skinSettings) {
        await hc.update(skinSettings.getAll());
        return { ok: true };
      }
      if (action === 'splash_preview' && hc?.replayHiveStartup) {
        const res = await hc.replayHiveStartup('hakimi-live-coding');
        return { ok: true, result: res };
      }
      if (action === 'theme_fx') {
        if (hc?.triggerHakimiThemeFx) {
          return await hc.triggerHakimiThemeFx(payload?.fx, payload?.dur);
        }
        return { ok: false, disconnected: true };
      }
      if (action === 'focus_host') {
        if (hc?.evaluateInHost) {
          const r = await hc.evaluateInHost('window.focus();true');
          if (r?.ok) return r;
        }
        try { openHub?.('pets'); } catch {}
        return { ok: true, fallback: 'hub' };
      }
      if (action === 'new_chat') {
        if (hc?.evaluateInHost) {
          const r = await hc.evaluateInHost(buildHostClickOrKeyExpr(
            ['[data-testid*="new-chat"]', '[data-testid*="new_chat"]', '[aria-label*="New Chat"]', '[aria-label*="新建对话"]', 'button[title*="New"]'],
            { key: 'i', code: 'KeyI', ctrlKey: true, shiftKey: true }
          ));
          if (r?.ok) return r;
        }
        return { ok: false, disconnected: true };
      }
      if (action === 'settings') {
        if (hc?.evaluateInHost) {
          const r = await hc.evaluateInHost(buildHostClickOrKeyExpr(
            ['[data-testid*="settings"]', '[aria-label*="Settings"]', '[aria-label*="设置"]', 'button[title*="Settings"]'],
            { key: ',', code: 'Comma', ctrlKey: true }
          ));
          if (r?.ok) return r;
        }
        try { openHub?.('system'); } catch {}
        return { ok: true, fallback: 'hub' };
      }
      if (action === 'plugins') {
        if (hc?.evaluateInHost) {
          const r = await hc.evaluateInHost(buildHostClickOrKeyExpr(
            ['[data-testid*="extension"]', '[data-testid*="plugin"]', '[aria-label*="Plugins"]', '[aria-label*="Extensions"]', '[aria-label*="插件"]'],
            { key: 'x', code: 'KeyX', ctrlKey: true, shiftKey: true }
          ));
          if (r?.ok) return r;
        }
        try { openHub?.('mcp'); } catch {}
        return { ok: true, fallback: 'hub' };
      }
      if (action === 'automations') {
        if (hc?.evaluateInHost) {
          const r = await hc.evaluateInHost(buildHostClickOrKeyExpr(
            ['[data-testid*="automation"]', '[data-testid*="schedule"]', '[aria-label*="Automation"]', '[aria-label*="Workflow"]', '[aria-label*="自动化"]'],
            { key: 'k', code: 'KeyK', ctrlKey: true, shiftKey: true }
          ));
          if (r?.ok) return r;
        }
        try { openHub?.('enhance'); } catch {}
        return { ok: true, fallback: 'hub' };
      }
      return { ok: false, error: `unsupported host shortcut: ${action}` };
    },
    onThemePrefSync: (petState) => {
      if (!skinSettings) return;
      const patch = {};
      if (petState.themePreset && ['crystal', 'velvet', 'aurora'].includes(petState.themePreset)) {
        patch.hakimiThemePreset = petState.themePreset;
        patch.enabled = true;
      }
      if (petState.textureEnabled !== undefined) patch.hakimiTextureEnabled = Boolean(petState.textureEnabled);
      if (petState.specularGlow !== undefined) patch.hakimiSpecularEnabled = Boolean(petState.specularGlow);
      if (Object.keys(patch).length > 0) {
        const nextSkin = skinSettings.update(patch);
        persistBoundHostProfile?.({ forceSkinData: nextSkin });
        getHostController?.()?.update?.(nextSkin).catch(() => {});
        rebuildTrayMenu?.();
        pushHubState?.(true);
      }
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

    ipcMain.handle('tools:hakimi-loop-pet-action', async (e, action, payload = {}) => {
      if (!trustedHub(e)) return null;
      switch (action) {
        case 'toggle': {
          const nextVal = Boolean(payload?.enabled);
          const nextHub = updateHubConfig({ hakimiLoopPetEnabled: nextVal }, paths.hubSettingsPath);
          setHubCfg?.(nextHub);
          await hakimiLoopService.setEnabled(nextVal && !noPetsFlag);
          persistBoundHostProfile?.({ forceHubData: nextHub });
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        }
        case 'get-state':
          return { ok: true, state: hakimiLoopService.getState(), full: buildFullSnapshot() };
        case 'open-panel':
          await hakimiLoopService.openQuickPanel(typeof payload?.tab === 'string' ? payload.tab : 'care');
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'close-panel':
          hakimiLoopService.closeQuickPanel();
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'open':
        case 'summon': {
          const nextHub = updateHubConfig({ hakimiLoopPetEnabled: true }, paths.hubSettingsPath);
          setHubCfg?.(nextHub);
          await hakimiLoopService.openPetWindow();
          persistBoundHostProfile?.({ forceHubData: nextHub });
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        }
        case 'set-size':
          await hakimiLoopService.dispatchAction('setSize', payload?.size);
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'set-prefs':
          await hakimiLoopService.dispatchAction('setPrefs', payload?.prefs || payload || {});
          rebuildTrayMenu?.();
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'action':
          await hakimiLoopService.dispatchAction(payload?.id || payload?.action || 'pat', payload?.arg);
          pushHubState?.(true);
          return buildFullSnapshot();
        case 'set-host-state':
          hakimiLoopService.setHostState(payload?.state || 'idle');
          pushHubState?.(true);
          return buildFullSnapshot();
        default:
          return buildFullSnapshot();
      }
    });

    ipcMain.handle('tools:hakimi-quota-action', async (e, action, payload = {}) => {
      if (!trustedHub(e)) return null;
      switch (action) {
        case 'get':
          return { ok: true, state: quotaService.getPublicState(), full: buildFullSnapshot() };
        case 'save': {
          const nextState = await quotaService.saveConfig(payload || {});
          const res = await quotaService.refresh(true);
          if (res.quota) hakimiLoopService.pushQuotaSnapshot(res.quota);
          pushHubState?.(true);
          return { ok: res.ok, error: res.error || '', state: res.state || nextState, quota: res.quota, full: buildFullSnapshot() };
        }
        case 'refresh': {
          const res = await quotaService.refresh(Boolean(payload?.force !== false));
          if (res.quota) hakimiLoopService.pushQuotaSnapshot(res.quota);
          pushHubState?.(true);
          return { ...res, full: buildFullSnapshot() };
        }
        case 'clear': {
          const st = await quotaService.clearConfig();
          pushHubState?.(true);
          return { ok: true, state: st, full: buildFullSnapshot() };
        }
        default:
          return { ok: false, error: 'unknown quota action', state: quotaService.getPublicState() };
      }
    });

    ipcMain.handle('tools:hakimi-diagnostic-action', async (e, action, payload = {}) => {
      if (!trustedHub(e)) return null;
      const skinAll = skinSettings ? skinSettings.getAll() : {};
      const hubAll = getHubCfg ? getHubCfg() : {};
      const petSt = hakimiLoopService.getState();
      const quotaSt = quotaService.getPublicState();
      const bundle = buildDiagnosticBundle({
        version,
        category: payload?.category || 'ui',
        title: payload?.title || '',
        description: payload?.description || '',
        includeConfig: payload?.includeConfig !== false,
        includeLogs: payload?.includeLogs !== false,
        configSummary: {
          hakimiThemePreset: skinAll.hakimiThemePreset || 'off',
          communityThemeId: skinAll.communityThemeId || 'off',
          hakimiRailCatEnabled: Boolean(skinAll.hakimiRailCatEnabled),
          hakimiLoopPetEnabled: Boolean(hubAll.hakimiLoopPetEnabled),
          hakimi3dPetEnabled: Boolean(hubAll.hakimi3dPetEnabled),
          unlockedEggs: Array.isArray(petSt?.petState?.unlockedEggs) ? petSt.petState.unlockedEggs.length : 0,
          hasCustomQuotaApi: Boolean(quotaSt?.apiUrl),
        },
        recentErrors: payload?.recentErrors || [],
      });

      if (action === 'copy') {
        try { clipboard?.writeText?.(bundle.fullMarkdown); } catch {}
        return { ok: true, bundle };
      }
      if (action === 'export') {
        const exportDir = path.join(paths?.rootDir || dataDir, 'diagnostics');
        const exportedPath = exportDiagnosticToFile(exportDir, bundle);
        return { ok: true, exportedPath, bundle };
      }
      return { ok: true, bundle };
    });
  }

  function handleHostAction(action) {
    if (!action || action.type !== 'hakimi-loop-action') return false;
    if (action.action === 'railToggleDesktop') {
      const curVisible = Boolean(hakimiLoopService.getState()?.visible);
      void hakimiLoopService.dispatchAction(curVisible ? 'hide' : 'show');
      return true;
    }
    if (action.action === 'hostModelEffort') {
      handleModelEffortChange({
        modelLabel: action.arg?.model || '',
        effortLevel: action.arg?.effort || '',
      });
      return true;
    }
    void hakimiLoopService.dispatchAction(action.action || 'pat', action.arg);
    return true;
  }

  function feedContext(snap) {
    if (!snap || typeof snap !== 'object') return;
    handleModelEffortChange({
      modelLabel: snap.modelLabel || '',
      effortLevel: snap.reasoningEffort || snap.effortLevel || snap.thinkingBudgetLabel || '',
    });
  }

  function feedActivity(snap) {
    if (!snap) return;
    try {
      hakimiLoopService.feedAntigravityTelemetry({
        busy: snap.phase === 'thinking' || snap.phase === 'typing',
        toolName: snap.activeTool || '',
        hadError: snap.phase === 'error',
      });
    } catch {}
  }

  async function start() {
    registerIpc();
    const cur = getHubCfg ? getHubCfg() : {};
    hakimiLoopService.setLowGpuIdle(Boolean(cur?.petsLowGpuIdle));
    if (Boolean(cur?.hakimiLoopPetEnabled) && !noPetsFlag) {
      await hakimiLoopService.start();
    }
  }

  async function stop() {
    try { await hakimiLoopService.stop(); } catch {}
  }

  function syncEnabled(nextVal) {
    const target = Boolean(nextVal) && !noPetsFlag;
    return Promise.resolve(hakimiLoopService.setEnabled(target)).catch(() => {});
  }

  function getTraySigPart() {
    const st = hakimiLoopService.getState();
    return `${st.enabled ? 1 : 0}:${st.petState?.sizePx || 240}:${st.petState?.soundEnabled ? 1 : 0}`;
  }

  return {
    registerIpc,
    start,
    stop,
    syncEnabled,
    handleHostAction,
    feedActivity,
    feedContext,
    getTraySigPart,
    getQuotaState: () => quotaService.getPublicState(),
    getQuotaService: () => quotaService,
    getHakimiLoopService: () => hakimiLoopService,
    getState: () => hakimiLoopService.getState(),
  };
}

module.exports = {
  initHakimiLoopRuntime,
};
