/**
 * @file Session Enhancement, Presets, Checkpoints, ASAR/MCP & Mobile Connect IPC Domain Registrar (P5 modularization).
 * Extracted from src-hub/main.cjs with 100% behavior equivalence and explicit getter/setter context wiring.
 */

const fs = require('node:fs');
const { updateHubConfig } = require('../migration.cjs');
const {
  getThemeStudioMcpStatus,
  installThemeStudioMcp,
  uninstallThemeStudioMcp,
} = require('../../shared/theme-studio-mcp-installer.cjs');
const {
  getHostAsarStatus,
  applyHostAsarPatch,
  restoreHostAsarPatch,
} = require('../../Antigravity-Dream-Skin/src/domain/asar-patcher.cjs');
const {
  getStartupAsarStatus,
  applyStartupAsarPatch,
  restoreStartupAsarPatch,
} = require('../../Antigravity-Dream-Skin/src/domain/startup-asar-patcher.cjs');
const {
  getPerfAsarStatus,
  applyPerfAsarPatches,
  restorePerfAsarPatches,
} = require('../../Antigravity-Dream-Skin/src/domain/perf-asar-patcher.cjs');
const { buildEnhancedCompactPlan } = require('../../shared/conversation-tools.cjs');
const {
  computePresetApplication,
  computePresetRestore,
} = require('../../shared/workspace-presets.cjs');

function registerEnhanceAndMobileIpc(ctx) {
  const {
    ROOT,
    ipcMain,
    dialog,
    clipboard,
    shell,
    paths,
    trustedHub,
    skinSettings,
    cyberLabs,
    contextMonitor,
    byokStore,
    hiveAchievementStore,
    stardustRpg,
    forkTreeStore,
    gitCheckpointStore,
    mobileBridge,
    mobileConnectManager,
    scheduledTaskManager,
    selfUpdater,
    getHubWin,
    getHubCfg,
    setHubCfg,
    getOnboardingFsm,
    setOnboardingFsm,
    createHubOnboardingController,
    getHostController,
    getCatService,
    getHachimiService,
    getPhysicsPetService,
    syncExtraPetsFromPatch,
    getLiveToolWatcher,
    getCachedEpoch4State,
    getCachedEpoch5State,
    refreshEpoch4Cache,
    refreshEpoch5Cache,
    getCachedWorkspaceGitStatus,
    getCachedCssThemes,
    syncSpatialServices,
    persistBoundHostProfile,
    emitStardustDropNotice,
    rebuildTrayMenu,
    onHeadpatVoice,
    pushHubState,
    buildFullSnapshot,
  } = ctx;

  ipcMain.handle('tools:mcp-status', (e) => {
    if (!trustedHub(e)) return null;
    refreshEpoch4Cache({ checkProcess: false });
    return { ...buildFullSnapshot(), mcpStatus: getCachedEpoch4State().mcp };
  });

  ipcMain.handle('tools:mcp-install', (e) => {
    if (!trustedHub(e)) return null;
    const mcpResult = installThemeStudioMcp({ suiteRoot: ROOT, dataDir: paths.rootDir });
    refreshEpoch4Cache({ checkProcess: false });
    pushHubState(true);
    return { ...buildFullSnapshot(), mcpResult };
  });

  ipcMain.handle('tools:mcp-uninstall', (e) => {
    if (!trustedHub(e)) return null;
    const mcpResult = uninstallThemeStudioMcp({ suiteRoot: ROOT, dataDir: paths.rootDir });
    refreshEpoch4Cache({ checkProcess: false });
    pushHubState(true);
    return { ...buildFullSnapshot(), mcpResult };
  });

  ipcMain.handle('tools:mcp-copy-snippet', (e) => {
    if (!trustedHub(e)) return null;
    const st = getCachedEpoch4State()?.mcp || getThemeStudioMcpStatus({ suiteRoot: ROOT, dataDir: paths.rootDir });
    clipboard.writeText(st.snippet);
    return { ok: true, snippet: st.snippet };
  });

  ipcMain.handle('tools:asar-status', (e) => {
    if (!trustedHub(e)) return null;
    refreshEpoch4Cache({ checkProcess: true });
    return { ...buildFullSnapshot(), asarStatus: getCachedEpoch4State().asar };
  });

  ipcMain.handle('tools:asar-apply', async (e, kind = 'host') => {
    if (!trustedHub(e)) return null;
    const targetKind = kind === 'startup' ? 'startup' : 'host';
    const preStatus = targetKind === 'startup' ? getStartupAsarStatus() : getHostAsarStatus();
    if (!preStatus.found) {
      return { ...buildFullSnapshot(), asarResult: { ok: false, found: false, error: '未在本机检测到 Antigravity resources/app.asar，请继续使用纯 CDP 零侵入模式。' } };
    }
    if (preStatus.integrity?.blocked) {
      return { ...buildFullSnapshot(), asarResult: { ok: false, blockedByIntegrityLock: true, integrity: preStatus.integrity, error: '检测到宿主启用了 Electron ASAR 完整性校验锁，已禁止改写 app.asar 以防启动闪退；请继续使用纯 CDP 模式。' } };
    }
    const label = targetKind === 'startup' ? '0ms 首帧开屏引导（dist/preload.js）' : '主进程极薄引导钩子（dist/main.js）';
    const box = await dialog.showMessageBox(getHubWin(), {
      type: 'warning',
      title: '确认写入 Antigravity app.asar',
      message: `即将把【${label}】写入宿主文件：\n${preStatus.asarPath}`,
      detail: '风险提示：\n• 客户端升级会覆盖此改动；\n• 将自动创建不覆写的 app.asar.bak 并完整保留汉化等第三方补丁，绝不强杀宿主；\n• 若不想改动 Antigravity 本体，可随时点取消，继续使用纯 CDP 零侵入模式。',
      buttons: ['取消（保持纯 CDP 模式）', '我已知晓风险，确认写入'],
      defaultId: 0,
      cancelId: 0,
    });
    if (box.response !== 1) {
      return { ...buildFullSnapshot(), asarResult: { ok: false, canceled: true, error: '用户已取消写入，保持纯 CDP 模式' } };
    }
    const asarResult = targetKind === 'startup'
      ? applyStartupAsarPatch({ confirmed: true })
      : applyHostAsarPatch({ confirmed: true });
    refreshEpoch4Cache({ checkProcess: false });
    pushHubState(true);
    return { ...buildFullSnapshot(), asarResult };
  });

  ipcMain.handle('tools:asar-restore', (e, kind = 'all') => {
    if (!trustedHub(e)) return null;
    const hostRes = (kind === 'host' || kind === 'all') ? restoreHostAsarPatch() : null;
    const startupRes = (kind === 'startup' || kind === 'all') ? restoreStartupAsarPatch() : null;
    const perfRes = (kind === 'perf' || kind === 'all') ? restorePerfAsarPatches() : null;
    refreshEpoch4Cache({ checkProcess: false });
    pushHubState(true);
    return {
      ...buildFullSnapshot(),
      asarResult: {
        ok: (!hostRes || hostRes.ok) && (!startupRes || startupRes.ok) && (!perfRes || perfRes.ok),
        host: hostRes,
        startup: startupRes,
        perf: perfRes,
      },
    };
  });

  ipcMain.handle('tools:asar-apply-perf', async (e, features = {}) => {
    if (!trustedHub(e)) return null;
    const preStatus = getPerfAsarStatus();
    if (!preStatus.found) {
      return {
        ...buildFullSnapshot(),
        asarResult: { ok: false, found: false, error: '未在本机检测到 Antigravity resources/app.asar，仅可使用纯 CDP 优化。' },
      };
    }
    if (preStatus.integrity?.blocked) {
      return {
        ...buildFullSnapshot(),
        asarResult: {
          ok: false,
          blockedByIntegrityLock: true,
          integrity: preStatus.integrity,
          error: '检测到宿主启用了 Electron ASAR 完整性校验锁，已禁止写入 app.asar；请继续使用纯 CDP 模式。',
        },
      };
    }
    const enabledNames = [];
    if (features?.coldBootCache) enabledNames.push('冷启动首帧缓存 (dist/preload.js)');
    if (features?.preExecScheduler) enabledNames.push('JS 预执行调度优化 (dist/main.js)');
    if (features?.updateGuardian) enabledNames.push('更新守护与漂移检测 (dist/main.js)');
    const summaryText = enabledNames.length ? enabledNames.join('、') : '清空所有性能优化补丁（还原为纯净状态）';
    const box = await dialog.showMessageBox(getHubWin(), {
      type: 'warning',
      title: '确认写入高级 app.asar 性能优化补丁',
      message: `即将把【${summaryText}】写入宿主文件：\n${preStatus.asarPath}`,
      detail: '风险提示：\n• 高级性能补丁直接修改宿主 app.asar，宿主升级后可能会被覆盖；\n• 修改前将自动保留 app.asar.bak 并检测完整性校验锁与第三方共存补丁；\n• 可随时点击“全部还原 (app.asar)”恢复，或点取消保持纯 CDP 无损模式。',
      buttons: ['取消（保持纯 CDP 模式）', '我已知晓风险，确认写入'],
      defaultId: 0,
      cancelId: 0,
    });
    if (box.response !== 1) {
      return {
        ...buildFullSnapshot(),
        asarResult: { ok: false, canceled: true, error: '用户已取消写入高级性能补丁，保持纯 CDP 模式' },
      };
    }
    const asarResult = applyPerfAsarPatches({ confirmed: true, features: features || {} });
    refreshEpoch4Cache({ checkProcess: false });
    pushHubState(true);
    return { ...buildFullSnapshot(), asarResult };
  });

  async function executeForkChat(opts = {}) {
    const hostController = getHostController();
    const liveToolWatcher = getLiveToolWatcher();
    const allowedStrategies = ['verbatim', 'compact-checkpoint', 'worktree'];
    const strategy = allowedStrategies.includes(opts?.strategy)
      ? opts.strategy
      : (opts?.useWorktree || skinSettings.get('forkChatWorktreeDefault') ? 'worktree' : 'verbatim');
    const repoDir = typeof opts?.repoDir === 'string' && opts.repoDir.trim()
      ? opts.repoDir.trim()
      : (liveToolWatcher?.activeWorkspace || ROOT);
    const parentNodeId = typeof opts?.parentNodeId === 'string' ? opts.parentNodeId : '';
    const forkResult = await hostController?.forkHostConversation?.({
      turns: Array.isArray(opts?.turns) ? opts.turns : [],
      turnIndex: Number.isFinite(Number(opts?.turnIndex)) ? Number(opts.turnIndex) : -1,
      anchorText: typeof opts?.anchorText === 'string' ? opts.anchorText : '',
      strategy,
      useWorktree: strategy === 'worktree' || Boolean(opts?.useWorktree),
      repoDir,
      label: typeof opts?.label === 'string' && opts.label.trim() ? opts.label.trim() : 'chat',
      title: typeof opts?.title === 'string' ? opts.title : '',
      appDataDirs: contextMonitor.appDataDirs,
      conversationId: typeof opts?.conversationId === 'string' && opts.conversationId
        ? opts.conversationId
        : (contextMonitor.snapshot?.conversationId || ''),
      parentNodeId,
    });
    if (forkResult?.ok) {
      hiveAchievementStore.recordEvent('workflowActions', 1);
      const rec = forkTreeStore.recordFork({
        parentNodeId,
        parentConversationId: forkResult.parentConversationId || contextMonitor.snapshot?.conversationId || '',
        turnIndex: forkResult.turnIndex,
        totalTurns: forkResult.totalTurns,
        label: forkResult.label || opts?.label || '分支会话',
        strategy: forkResult.strategy || strategy,
        source: forkResult.source || 'dom',
        estimatedTokens: forkResult.estimatedTokens || 0,
        savedPercent: forkResult.savedPercent || 0,
        touchedFiles: forkResult.touchedFiles || [],
        repoRoot: forkResult.repoRoot || forkResult.worktree?.repoRoot || repoDir,
        branchName: forkResult.worktree?.branchName || '',
        worktreePath: forkResult.worktree?.worktreePath || '',
        seedPrompt: forkResult.seedPrompt || '',
      });
      if (rec?.node) forkResult.node = rec.node;
      hostController?.update?.(skinSettings.getAll()).catch(() => {});
    }
    pushHubState(true);
    return forkResult || { ok: false, error: '宿主控制器未就绪' };
  }

  ipcMain.handle('tools:fork-chat', async (e, opts = {}) => {
    if (!trustedHub(e)) return null;
    try {
      const forkResult = await executeForkChat(opts);
      return { ...buildFullSnapshot(), forkResult };
    } catch (err) {
      return { ...buildFullSnapshot(), forkResult: { ok: false, error: err?.message || '分叉对话失败' } };
    }
  });

  ipcMain.handle('tools:fork-tree-inspect', async (e, id) => {
    if (!trustedHub(e)) return null;
    const forkTreeResult = forkTreeStore.inspectWorktree(String(id || ''));
    return { ...buildFullSnapshot(), forkTreeResult };
  });

  ipcMain.handle('tools:fork-tree-diff', async (e, id) => {
    if (!trustedHub(e)) return null;
    const forkTreeResult = forkTreeStore.previewMergeDiff(String(id || ''));
    return { ...buildFullSnapshot(), forkTreeResult };
  });

  ipcMain.handle('tools:fork-tree-open', async (e, id) => {
    if (!trustedHub(e)) return null;
    const node = forkTreeStore.getNode(String(id || ''));
    if (!node) return { ...buildFullSnapshot(), forkTreeResult: { ok: false, error: '未找到分支记录' } };
    if (!node.worktreePath || !fs.existsSync(node.worktreePath)) {
      return { ...buildFullSnapshot(), forkTreeResult: { ok: false, error: 'Worktree 目录不存在或已被清理' } };
    }
    const openErr = await shell.openPath(node.worktreePath);
    const forkTreeResult = openErr
      ? { ok: false, error: openErr }
      : { ok: true, worktreePath: node.worktreePath, branchName: node.branchName };
    return { ...buildFullSnapshot(), forkTreeResult };
  });

  ipcMain.handle('tools:fork-tree-cleanup', async (e, id, opts = {}) => {
    if (!trustedHub(e)) return null;
    const forkTreeResult = forkTreeStore.cleanupWorktree(String(id || ''), opts || {});
    if (forkTreeResult?.ok) {
      getHostController()?.update?.(skinSettings.getAll()).catch(() => {});
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), forkTreeResult };
  });

  ipcMain.handle('tools:fork-tree-reseed', async (e, id) => {
    if (!trustedHub(e)) return null;
    const node = forkTreeStore.getNode(String(id || ''));
    if (!node) return { ...buildFullSnapshot(), forkTreeResult: { ok: false, error: '未找到分支记录' } };
    if (!node.seedPrompt) return { ...buildFullSnapshot(), forkTreeResult: { ok: false, error: '该分支节点没有保存种子上下文' } };
    const hostRes = await getHostController()?.reseedPromptToHost?.(node.seedPrompt);
    if (hostRes?.ok) {
      return { ...buildFullSnapshot(), forkTreeResult: { ok: true, method: 'host', label: node.label } };
    }
    try {
      clipboard.writeText(node.seedPrompt);
      return { ...buildFullSnapshot(), forkTreeResult: { ok: true, method: 'clipboard', label: node.label } };
    } catch (err) {
      return { ...buildFullSnapshot(), forkTreeResult: { ok: false, error: err?.message || '重新填入上下文失败' } };
    }
  });

  ipcMain.handle('tools:fork-tree-delete', async (e, id) => {
    if (!trustedHub(e)) return null;
    const forkTreeResult = forkTreeStore.deleteNode(String(id || ''));
    if (forkTreeResult?.ok) {
      getHostController()?.update?.(skinSettings.getAll()).catch(() => {});
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), forkTreeResult };
  });

  ipcMain.handle('tools:compact-preview', async (e, opts = {}) => {
    if (!trustedHub(e)) return null;
    try {
      const hostController = getHostController();
      let sourceTurns = Array.isArray(opts?.turns) ? opts.turns : [];
      if (!sourceTurns.length && hostController) {
        const res = await hostController.extractHostConversation().catch(() => null);
        if (res?.ok && Array.isArray(res.turns)) sourceTurns = res.turns;
      }
      const compactPlan = buildEnhancedCompactPlan(sourceTurns, {
        focusNote: typeof opts?.focusNote === 'string' ? opts.focusNote : '',
      });
      return { ...buildFullSnapshot(), compactPlan };
    } catch (err) {
      return { ...buildFullSnapshot(), compactPlan: { ok: false, error: err?.message || '预览失败' } };
    }
  });

  ipcMain.handle('tools:compact-inject', async (e, opts = {}) => {
    if (!trustedHub(e)) return null;
    try {
      const compactResult = await getHostController()?.injectEnhancedCompactToHost?.({
        turns: Array.isArray(opts?.turns) ? opts.turns : [],
        focusNote: typeof opts?.focusNote === 'string' ? opts.focusNote : '',
      });
      if (compactResult?.ok) {
        hiveAchievementStore.recordEvent('workflowActions', 1);
        const drop = stardustRpg.award('compact');
        if (drop?.ok) emitStardustDropNotice(drop);
      }
      pushHubState(true);
      return { ...buildFullSnapshot(), compactResult: compactResult || { ok: false, error: '宿主控制器未就绪' } };
    } catch (err) {
      return { ...buildFullSnapshot(), compactResult: { ok: false, error: err?.message || '注入 /compact 失败' } };
    }
  });

  ipcMain.handle('tools:byok-save', (e, apiKey = '') => {
    if (!trustedHub(e)) return null;
    const byokResult = byokStore.setKey(apiKey);
    if (byokResult.ok) {
      getHostController()?.update?.(skinSettings.getAll())?.catch?.(() => {});
    }
    pushHubState(true);
    return { ...buildFullSnapshot(), byokResult };
  });

  ipcMain.handle('tools:byok-clear', (e) => {
    if (!trustedHub(e)) return null;
    const byokResult = byokStore.clearKey();
    getHostController()?.update?.(skinSettings.getAll())?.catch?.(() => {});
    pushHubState(true);
    return { ...buildFullSnapshot(), byokResult };
  });

  ipcMain.handle('tools:hive-headpat-role', async (e, role = 'neon') => {
    if (!trustedHub(e)) return null;
    const patResult = hiveAchievementStore.recordHeadpat(role);
    let hostPat = null;
    try {
      hostPat = await getHostController()?.headpatHive?.(role);
    } catch {}
    const voiceMuted = Boolean(skinSettings.get('hiveVoiceMuted'));
    const hostPlayedAudio = Boolean(hostPat?.shouldPlayAudio || hostPat?.result?.shouldPlayAudio);
    if (!voiceMuted && !hostPlayedAudio) {
      try { onHeadpatVoice?.(role); } catch {}
    }
    pushHubState(true);
    return { ...buildFullSnapshot(), patResult, hostPat };
  });

  ipcMain.handle('tools:onboarding-save', (e, status = '') => {
    if (!trustedHub(e)) return null;
    const norm = status === 'completed' ? 'done' : status;
    const clean = norm === 'done' || norm === 'skipped' ? norm : '';
    const nextHub = updateHubConfig({ onboardingStatus: clean }, paths.hubSettingsPath);
    setHubCfg(nextHub);
    setOnboardingFsm(createHubOnboardingController());
    pushHubState(true);
    return { ...buildFullSnapshot(), onboardingStatus: nextHub.onboardingStatus };
  });

  ipcMain.handle('tools:onboarding-fsm', (e, action = 'state') => {
    if (!trustedHub(e)) return null;
    let fsm = getOnboardingFsm();
    if (action === 'reset') {
      setHubCfg(updateHubConfig({ onboardingStatus: '' }, paths.hubSettingsPath));
      fsm = createHubOnboardingController();
      setOnboardingFsm(fsm);
      fsm.start();
    } else if (action === 'start') {
      fsm.start();
    } else if (action === 'next') {
      fsm.next();
    } else if (action === 'skip') {
      fsm.skip();
    } else if (action === 'complete') {
      fsm.complete();
    }
    pushHubState(true);
    return { ...buildFullSnapshot(), onboarding: fsm.getState() };
  });

  async function applyWorkspacePresetFlow(presetId, { switchTrack = false } = {}) {
    const res = computePresetApplication(presetId, {
      currentSkin: skinSettings.getAll(),
      currentLabs: cyberLabs.getAll(),
      currentHub: getHubCfg(),
    });
    if (!res.ok) return { ok: false, error: res.error };

    const nextSkin = skinSettings.update(res.skinPatch);
    if (res.labsPatch && Object.keys(res.labsPatch).length) {
      cyberLabs.update(res.labsPatch);
    }
    const hubPatch = {
      ...res.hubPatch,
      ...(switchTrack && res.preset?.track ? { hubProfileMode: res.preset.track } : {}),
    };
    const nextHub = updateHubConfig(hubPatch, paths.hubSettingsPath);
    setHubCfg(nextHub);
    const catSvc = getCatService();
    const hSvc = getHachimiService();
    const pSvc = getPhysicsPetService?.();
    if (catSvc && 'catPetEnabled' in hubPatch) catSvc.setEnabled(nextHub.catPetEnabled);
    if (hSvc && 'hachimiPetEnabled' in hubPatch) hSvc.setEnabled(nextHub.hachimiPetEnabled);
    if (pSvc && 'physicsPetEnabled' in hubPatch) pSvc.setEnabled?.(nextHub.physicsPetEnabled);
    syncExtraPetsFromPatch?.(hubPatch, nextHub);
    await syncSpatialServices();
    persistBoundHostProfile({ forceSkinData: nextSkin });
    await getHostController()?.update?.(nextSkin);
    getCachedCssThemes(true);
    rebuildTrayMenu();
    pushHubState(true);
    return res;
  }

  async function restoreWorkspacePresetFlow() {
    const restoreRes = computePresetRestore({
      currentSkin: skinSettings.getAll(),
      currentLabs: cyberLabs.getAll(),
      currentHub: getHubCfg(),
    });
    const nextSkin = skinSettings.update(restoreRes.skinPatch);
    if (restoreRes.labsPatch && Object.keys(restoreRes.labsPatch).length) {
      cyberLabs.update(restoreRes.labsPatch);
    }
    const nextHub = updateHubConfig(restoreRes.hubPatch, paths.hubSettingsPath);
    setHubCfg(nextHub);
    const catSvc = getCatService();
    const hSvc = getHachimiService();
    const pSvc = getPhysicsPetService?.();
    if (catSvc && 'catPetEnabled' in restoreRes.hubPatch) catSvc.setEnabled(nextHub.catPetEnabled);
    if (hSvc && 'hachimiPetEnabled' in restoreRes.hubPatch) hSvc.setEnabled(nextHub.hachimiPetEnabled);
    if (pSvc && 'physicsPetEnabled' in restoreRes.hubPatch) pSvc.setEnabled?.(nextHub.physicsPetEnabled);
    syncExtraPetsFromPatch?.(restoreRes.hubPatch, nextHub);
    await syncSpatialServices();
    persistBoundHostProfile({ forceSkinData: nextSkin });
    await getHostController()?.update?.(nextSkin);
    rebuildTrayMenu();
    pushHubState(true);
    return restoreRes;
  }

  ipcMain.handle('tools:workspace-preset-apply', async (e, presetId = '', opts = {}) => {
    if (!trustedHub(e)) return null;
    const presetResult = await applyWorkspacePresetFlow(presetId, {
      switchTrack: Boolean(opts?.switchTrack),
    });
    return { ...buildFullSnapshot(), presetResult };
  });

  ipcMain.handle('tools:workspace-preset-restore', async (e) => {
    if (!trustedHub(e)) return null;
    const presetRestoreResult = await restoreWorkspacePresetFlow();
    return { ...buildFullSnapshot(), presetRestoreResult };
  });

  ipcMain.handle('tools:checkpoint-create', async (e, opts = {}) => {
    if (!trustedHub(e)) return null;
    const repoDir = typeof opts?.repoDir === 'string' && opts.repoDir.trim()
      ? opts.repoDir.trim()
      : (getLiveToolWatcher()?.activeWorkspace || ROOT);
    const checkpointResult = gitCheckpointStore.createCheckpoint({
      repoDir,
      label: typeof opts?.label === 'string' ? opts.label : '',
      turnIndex: Number.isFinite(Number(opts?.turnIndex)) ? Number(opts.turnIndex) : 0,
      conversationId: typeof opts?.conversationId === 'string' && opts.conversationId
        ? opts.conversationId
        : (contextMonitor.snapshot?.conversationId || ''),
      autoGuard: Boolean(opts?.autoGuard),
    });
    if (checkpointResult?.ok) {
      getCachedWorkspaceGitStatus({ force: true });
      hiveAchievementStore.recordEvent('workflowActions', 1);
      getHostController()?.update?.(skinSettings.getAll()).catch(() => {});
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), checkpointResult };
  });

  ipcMain.handle('tools:checkpoint-diff', async (e, id = '') => {
    if (!trustedHub(e)) return null;
    const checkpointResult = gitCheckpointStore.previewDiff(String(id || ''));
    return { ...buildFullSnapshot(), checkpointResult };
  });

  ipcMain.handle('tools:checkpoint-restore', async (e, id = '', opts = {}) => {
    if (!trustedHub(e)) return null;
    const checkpointResult = gitCheckpointStore.restoreCheckpoint(String(id || ''), {
      files: Array.isArray(opts?.files) ? opts.files : [],
      createBackup: opts?.createBackup !== false,
    });
    if (checkpointResult?.ok) {
      getCachedWorkspaceGitStatus({ force: true });
      getHostController()?.update?.(skinSettings.getAll()).catch(() => {});
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), checkpointResult };
  });

  ipcMain.handle('tools:checkpoint-delete', async (e, id = '') => {
    if (!trustedHub(e)) return null;
    const checkpointResult = gitCheckpointStore.deleteCheckpoint(String(id || ''));
    if (checkpointResult?.ok) {
      getHostController()?.update?.(skinSettings.getAll()).catch(() => {});
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), checkpointResult };
  });

  ipcMain.handle('tools:workbench-toggle-palette', async (e) => {
    if (!trustedHub(e)) return null;
    const workbenchResult = await getHostController()?.openHostCommandPalette?.();
    return { ...buildFullSnapshot(), workbenchResult: workbenchResult || { ok: false, disconnected: true } };
  });

  ipcMain.handle('tools:periodic-open', async (e) => {
    if (!trustedHub(e)) return null;
    const periodicResult = await getHostController()?.openHostPeriodicTablePicker?.(true);
    return { ...buildFullSnapshot(), periodicResult: periodicResult || { ok: false, disconnected: true } };
  });

  ipcMain.handle('tools:choose-profile-mode', async (e, mode = 'pro', opts = {}) => {
    if (!trustedHub(e)) return null;
    const cleanMode = mode === 'pro' ? 'pro' : 'dream';
    const fromFirstRun = Boolean(opts?.fromFirstRun);
    const dreamOnlyTabs = new Set(['wallpaper', 'colors', 'greetings', 'widgets', 'pets', 'labs']);
    const curHub = getHubCfg();
    const patch = {
      hubProfileMode: cleanMode,
      firstRunModeChosen: true,
    };
    if (fromFirstRun) {
      patch.activeTab = cleanMode === 'pro' ? 'presets' : 'wallpaper';
      if (cleanMode === 'pro') {
        patch.onboardingStatus = 'done';
      }
    } else if (cleanMode === 'pro' && dreamOnlyTabs.has(curHub.activeTab)) {
      patch.activeTab = 'presets';
    }
    const nextHub = updateHubConfig(patch, paths.hubSettingsPath);
    setHubCfg(nextHub);
    if (fromFirstRun && cleanMode === 'pro') {
      setOnboardingFsm(createHubOnboardingController());
      await applyWorkspacePresetFlow('claude-code-desktop', { switchTrack: true });
    } else if (fromFirstRun && cleanMode === 'dream' && !nextHub.onboardingStatus) {
      const fsm = createHubOnboardingController();
      setOnboardingFsm(fsm);
      fsm.start();
    } else if (opts?.applyDefaultPreset) {
      await applyWorkspacePresetFlow(cleanMode === 'pro' ? 'claude-code-desktop' : 'starlight-dream', { switchTrack: true });
    }
    rebuildTrayMenu();
    pushHubState(true);
    return { ...buildFullSnapshot(), chosenMode: cleanMode };
  });

  ipcMain.handle('tools:mobile-config', async (e, patch = {}) => {
    if (!trustedHub(e)) return null;
    const hubPatch = {};
    if (typeof patch?.bridgeEnabled === 'boolean') hubPatch.mobileBridgeEnabled = patch.bridgeEnabled;
    if (typeof patch?.lanEnabled === 'boolean') hubPatch.mobileBridgeLan = patch.lanEnabled;
    if (typeof patch?.mobileSyncReadOnly === 'boolean') hubPatch.mobileSyncReadOnly = patch.mobileSyncReadOnly;
    if (typeof patch?.mobileBidirectionalChat === 'boolean') hubPatch.mobileBidirectionalChat = patch.mobileBidirectionalChat;
    if (typeof patch?.mobileRemoteControl === 'boolean') hubPatch.mobileRemoteControl = patch.mobileRemoteControl;
    if (typeof patch?.mobileReverseTunnel === 'boolean') hubPatch.mobileReverseTunnel = patch.mobileReverseTunnel;
    if (patch?.bridgePort !== undefined) {
      const parsedPort = Number.parseInt(String(patch.bridgePort), 10);
      if (Number.isFinite(parsedPort) && parsedPort >= 1024 && parsedPort <= 65535) {
        hubPatch.mobileBridgePort = parsedPort;
      }
    }
    if (Object.keys(hubPatch).length > 0) {
      setHubCfg(updateHubConfig(hubPatch, paths.hubSettingsPath));
    }
    const curHub = getHubCfg();
    try {
      const mobileRes = await mobileConnectManager.updateBridgeConfig({
        bridgeEnabled: typeof patch?.bridgeEnabled === 'boolean' ? patch.bridgeEnabled : curHub.mobileBridgeEnabled,
        lanEnabled: typeof patch?.lanEnabled === 'boolean' ? patch.lanEnabled : curHub.mobileBridgeLan,
        bridgePort: curHub.mobileBridgePort,
        mobileSyncReadOnly: curHub.mobileSyncReadOnly,
        mobileBidirectionalChat: curHub.mobileBidirectionalChat,
        mobileRemoteControl: curHub.mobileRemoteControl,
        mobileReverseTunnel: curHub.mobileReverseTunnel,
      });
      refreshEpoch5Cache();
      rebuildTrayMenu();
      pushHubState(true);
      return { ...buildFullSnapshot(), mobileResult: mobileRes };
    } catch (err) {
      refreshEpoch5Cache();
      return { ...buildFullSnapshot(), mobileResult: { ok: false, error: err?.message || '更新移动桥配置失败' } };
    }
  });

  ipcMain.handle('tools:mobile-pair-start', (e) => {
    if (!trustedHub(e)) return null;
    const curHub = getHubCfg();
    const pairEntry = mobileBridge.startPairing();
    const bridgeSnap = mobileConnectManager.getBridgeSnapshot();
    const port = bridgeSnap.effectivePort || curHub.mobileBridgePort || 28016;
    const hosts = bridgeSnap.lanEnabled && bridgeSnap.lanIps?.length ? bridgeSnap.lanIps : ['127.0.0.1'];
    const pairUri = `antigravity-bridge://pair?host=${encodeURIComponent(hosts[0])}&port=${port}&code=${pairEntry.code}`;
    refreshEpoch5Cache();
    pushHubState(true);
    return { ...buildFullSnapshot(), mobilePairResult: { ok: true, ...pairEntry, pairUri } };
  });

  ipcMain.handle('tools:mobile-revoke-device', (e, deviceId = '', all = false) => {
    if (!trustedHub(e)) return null;
    const mobileRevokeResult = all
      ? mobileBridge.revokeAllDevices()
      : mobileBridge.revokeDevice(deviceId);
    refreshEpoch5Cache();
    pushHubState(true);
    return { ...buildFullSnapshot(), mobileRevokeResult };
  });

  ipcMain.handle('tools:mobile-relay-save', async (e, patch = {}) => {
    if (!trustedHub(e)) return null;
    try {
      const relayResult = await mobileConnectManager.updateRelayConfig(patch || {});
      refreshEpoch5Cache();
      pushHubState(true);
      return { ...buildFullSnapshot(), mobileRelayResult: { ok: true, status: relayResult } };
    } catch (err) {
      refreshEpoch5Cache();
      return { ...buildFullSnapshot(), mobileRelayResult: { ok: false, error: err?.message || '保存中继配置失败' } };
    }
  });

  ipcMain.handle('tools:mobile-relay-keygen', async (e, force = false) => {
    if (!trustedHub(e)) return null;
    try {
      const relayResult = await mobileConnectManager.generateRelayKeypair({ force: Boolean(force) });
      refreshEpoch5Cache();
      pushHubState(true);
      return { ...buildFullSnapshot(), mobileRelayResult: { ok: true, generated: true, status: relayResult } };
    } catch (err) {
      refreshEpoch5Cache();
      return { ...buildFullSnapshot(), mobileRelayResult: { ok: false, error: err?.message || '生成 SSH 密钥失败' } };
    }
  });

  ipcMain.handle('tools:mobile-relay-probe', async (e, opts = {}) => {
    if (!trustedHub(e)) return null;
    try {
      const probeResult = await mobileConnectManager.probeHostFingerprint(opts?.host, opts?.port);
      return { ok: true, probeResult };
    } catch (err) {
      return { ok: false, error: err?.message || '探测远程主机指纹失败' };
    }
  });

  ipcMain.handle('tools:mobile-relay-connect', async (e, opts = {}) => {
    if (!trustedHub(e)) return null;
    try {
      if (!getHubCfg().mobileReverseTunnel) {
        return { ...buildFullSnapshot(), relayConnectResult: { ok: false, error: '请先开启「SSH 反向穿透隧道」开关' } };
      }
      const probe = await mobileConnectManager.probeHostFingerprint(opts?.host, opts?.port);
      const box = await dialog.showMessageBox(getHubWin(), {
        type: 'question',
        title: '确认远程 SSH 服务器主机指纹',
        message: `即将信任以下远程主机公钥并建立 ssh -R 反向隧道：\n\n主机：${probe.host}:${probe.port}\n类型：${probe.keyType}\n指纹：${probe.fingerprint}`,
        detail: '安全门禁：采用 StrictHostKeyChecking=yes 写入专用 relay_known_hosts，绝不自动接受未知主机变化。\n请与您的云服务器终端 ssh-keygen -lf 输出核对无误后再确认。',
        buttons: ['取消连接', '核对无误，信任指纹并连接'],
        defaultId: 0,
        cancelId: 0,
      });
      if (box.response !== 1) {
        return { ...buildFullSnapshot(), relayConnectResult: { ok: false, canceled: true, error: '用户已取消 SSH 指纹确认' } };
      }
      mobileConnectManager.trustHostKey(probe);
      const connRes = mobileConnectManager.connectRelay();
      refreshEpoch5Cache();
      pushHubState(true);
      return { ...buildFullSnapshot(), relayConnectResult: { ...connRes, fingerprint: probe.fingerprint } };
    } catch (err) {
      refreshEpoch5Cache();
      pushHubState(true);
      return { ...buildFullSnapshot(), relayConnectResult: { ok: false, error: err?.message || '建立 SSH 隧道失败' } };
    }
  });

  ipcMain.handle('tools:mobile-relay-disconnect', (e) => {
    if (!trustedHub(e)) return null;
    const relayDisconnectResult = mobileConnectManager.disconnectRelay();
    refreshEpoch5Cache();
    pushHubState(true);
    return { ...buildFullSnapshot(), relayDisconnectResult };
  });

  ipcMain.handle('tools:sched-add', (e, payload = {}) => {
    if (!trustedHub(e)) return null;
    const schedResult = scheduledTaskManager.addTask(payload || {});
    pushHubState(true);
    return { ...buildFullSnapshot(), schedResult };
  });

  ipcMain.handle('tools:sched-toggle', (e, id = '', enabled) => {
    if (!trustedHub(e)) return null;
    const schedResult = scheduledTaskManager.toggleTask(id, enabled);
    pushHubState(true);
    return { ...buildFullSnapshot(), schedResult };
  });

  ipcMain.handle('tools:sched-delete', (e, id = '') => {
    if (!trustedHub(e)) return null;
    const schedResult = scheduledTaskManager.deleteTask(id);
    pushHubState(true);
    return { ...buildFullSnapshot(), schedResult };
  });

  ipcMain.handle('tools:sched-run-now', async (e, id = '') => {
    if (!trustedHub(e)) return null;
    const schedResult = await scheduledTaskManager.runNow(id);
    pushHubState(true);
    return { ...buildFullSnapshot(), schedResult };
  });

  ipcMain.handle('tools:updater-check', async (e) => {
    if (!trustedHub(e)) return null;
    const updaterResult = await selfUpdater.checkForUpdates();
    refreshEpoch5Cache();
    pushHubState(true);
    return { ...buildFullSnapshot(), updaterResult };
  });

  ipcMain.handle('tools:updater-status', (e) => {
    if (!trustedHub(e)) return null;
    refreshEpoch5Cache();
    return { ...buildFullSnapshot(), updaterStatus: getCachedEpoch5State().updater };
  });

  return {
    executeForkChat,
    applyWorkspacePresetFlow,
    restoreWorkspacePresetFlow,
  };
}

module.exports = {
  registerEnhanceAndMobileIpc,
};
