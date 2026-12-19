const { app, BrowserWindow, ipcMain, safeStorage, Tray, Menu, nativeImage, dialog, clipboard, shell } = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const {
  ensureToolsDataDir,
  readHubConfig,
  updateHubConfig,
  normalizeHostKey,
  captureHostProfile,
  hasActiveHostFeatures,
  countActiveHostFeatures,
  mergeRestoredProfile,
} = require('./migration.cjs');
const { DreamSkinSettings, DEFAULT_SETTINGS, UI_PRESETS, DEFAULT_GREETINGS } = require('../Antigravity-Dream-Skin/src/domain/settings.cjs');
const { DreamSkinThemeLoader, detectMediaMime, detectImageMime } = require('../Antigravity-Dream-Skin/src/domain/theme-loader.cjs');
const { registerWallpaperCropIpc } = require('./domains/wallpaper-crop-ipc.cjs');
const { registerUpstreamFeaturesIpc } = require('./domains/upstream-features-ipc.cjs');
const { createHostAssetBridge } = require('./domains/host-asset-bridge.cjs');
const { createExtraPetsCoordinator } = require('./domains/extra-pets-coordinator.cjs');
const { CssThemeManager } = require('../Antigravity-Dream-Skin/src/domain/css-themes.cjs');
const {
  WIDGET_SLOT_CATALOG,
  ALLOWED_WIDGET_SLOTS,
  NATIVE_WIDGET_SLOTS,
  createWidgetPackManager,
  encodeWidgetShareCode,
  decodeWidgetShareCode,
} = require('../Antigravity-Dream-Skin/src/domain/widget-store.cjs');
const { createThemePackManager, decodeThemeShareCode } = require('../Antigravity-Dream-Skin/src/domain/css-theme-store.cjs');
const { listFontPresets, inspectFontFile, resolveFontConfig } = require('../Antigravity-Dream-Skin/src/domain/font-catalog.cjs');
const { TRANSLATION_LANGS, buildPreviewStrings, buildTranslationPayload } = require('../Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs');
const { LoopbackMediaServer, validateCustomSkinDir } = require('../Antigravity-Dream-Skin/src/domain/media-server.cjs');
const { PUBLIC_EASTER_EGG_CATALOG, ALLOWED_EASTER_EGG_IDS } = require('../Antigravity-Dream-Skin/src/host/easter-eggs-runtime.cjs');
const { HiveActivityMonitor } = require('../shared/hive-activity-tracker.cjs');
const { createTelemetryAggregator } = require('../shared/telemetry-aggregator.cjs');
const { HostController } = require('../Antigravity-Dream-Skin/src/domain/host-controller.cjs');
const { HostGuard } = require('../shared/host-guard.cjs');
const { createLinuxHostConnector } = require('./domains/linux-host-connector.cjs');
const { ContextMonitor, DEFAULT_COMPACT_TEMPLATE, buildHighFidelityCompactPrompt } = require('../shared/context-monitor.cjs');
const { PromptVault, fusePromptCards, exportConversation, findActiveTranscriptPath, parseTranscriptTurns, buildEnhancedCompactPlan } = require('../shared/conversation-tools.cjs');
const { CyberLabsSettings } = require('../shared/cyber-labs-settings.cjs');
const { UnifiedCyberEventBus } = require('../shared/cyber-event-bus.cjs');
const { StardustRpgManager } = require('../shared/stardust-rpg.cjs');
const { LiveToolStreamWatcher, scanWorkspaceGraph } = require('../shared/repo-graph-scanner.cjs');
const { PetChoreographer } = require('../shared/pet-choreographer.cjs');
const { createPixelRtsService } = require('../src-labs/pixel-rts/pixel-rts-service.cjs');
const { RTS_MISSIONS, buildRtsTacticalPrompt } = require('../src-labs/pixel-rts/rts-missions.cjs');
const { createCodeGalaxyService } = require('../src-labs/code-galaxy/code-galaxy-service.cjs');
const { createBallOverlayService } = require('../src-labs/pet-parkour/ball-overlay-service.cjs');
const { createCatWidgetService } = require('../Antigravity-Cat-Widget/src/main/widget-service.cjs');
const { createHachimiPetService } = require('../Antigravity-Hachimi-Pet/plugin/app/electron/pet-service.cjs');
const { syncHachimiPlugin } = require('../tools/sync-hachimi-plugin.cjs');
const {
  getThemeStudioMcpStatus,
  installThemeStudioMcp,
  uninstallThemeStudioMcp,
} = require('../shared/theme-studio-mcp-installer.cjs');
const {
  getHostAsarStatus,
  applyHostAsarPatch,
  restoreHostAsarPatch,
} = require('../Antigravity-Dream-Skin/src/domain/asar-patcher.cjs');
const {
  getStartupAsarStatus,
  applyStartupAsarPatch,
  restoreStartupAsarPatch,
} = require('../Antigravity-Dream-Skin/src/domain/startup-asar-patcher.cjs');
const {
  getPerfAsarStatus,
  applyPerfAsarPatches,
  restorePerfAsarPatches,
} = require('../Antigravity-Dream-Skin/src/domain/perf-asar-patcher.cjs');
const { HorizonByokStore, VALID_BYOK_VOICES } = require('../shared/horizon-byok-store.cjs');
const { HiveAchievementStore } = require('../shared/gemineko-achievements.cjs');
const { HORIZON_ORB_PALETTES } = require('../Antigravity-Dream-Skin/src/host/horizon-orb-runtime.cjs');
const { createOnboardingFsm } = require('../shared/onboarding-fsm.cjs');
const { createDesktopLiveService } = require('../shared/desktop-live.cjs');
const { createDesktopControl } = require('../shared/desktop-control.cjs');
const { createMobileBridge } = require('../shared/mobile-bridge.cjs');
const { createMobileConnectManager } = require('../shared/mobile-connect-manager.cjs');
const { createScheduledTaskManager } = require('../shared/scheduled-tasks.cjs');
const { createForkTreeStore } = require('../shared/fork-tree-store.cjs');
const { createGitCheckpointStore } = require('../shared/git-checkpoint-store.cjs');
const { createSelfUpdaterService } = require('../shared/self-updater.cjs');
const {
  listWorkspacePresets,
  computePresetApplication,
  computePresetRestore,
} = require('../shared/workspace-presets.cjs');
const { readAccountProfile } = require('../shared/account-profile.cjs');
const {
  CATPPUCCIN_FLAVORS,
  CATPPUCCIN_ACCENTS,
  WILLOW_WORKSPACE_COLORS,
} = require('../Antigravity-Dream-Skin/src/domain/bettergravity-presets.cjs');
const { buildTrayMenuTemplate } = require('./domains/tray-menu.cjs');
const { registerEnhanceAndMobileIpc } = require('./domains/ipc-enhance-mobile.cjs');

const ROOT = path.resolve(__dirname, '..');
const customDataArg = process.argv.find((a) => a.startsWith('--data-dir='))?.slice(11) || '';
const paths = ensureToolsDataDir(customDataArg ? { targetDir: customDataArg } : {});

if (process.platform === 'linux') {
  const explicitOzone = process.argv.find((a) => a === '--ozone-platform' || a.startsWith('--ozone-platform=')) || '';
  const requestedOzone = String(process.env.AGY_OZONE_PLATFORM || '').trim().toLowerCase();
  const isWaylandSession = Boolean(process.env.WAYLAND_DISPLAY) || String(process.env.XDG_SESSION_TYPE || '').toLowerCase() === 'wayland';
  let effectiveOzone = '';
  if (explicitOzone) {
    effectiveOzone = explicitOzone.includes('=') ? explicitOzone.split('=')[1].trim().toLowerCase() : '';
  } else if (requestedOzone === 'wayland' || requestedOzone === 'x11') {
    effectiveOzone = requestedOzone;
    app.commandLine.appendSwitch('ozone-platform', effectiveOzone);
  } else if (isWaylandSession) {
    effectiveOzone = 'wayland';
    app.commandLine.appendSwitch('ozone-platform', 'wayland');
  } else if (process.env.DISPLAY) {
    effectiveOzone = 'x11';
    app.commandLine.appendSwitch('ozone-platform', 'x11');
  }
  if (effectiveOzone === 'x11') {
    app.commandLine.appendSwitch('enable-transparent-visuals');
    app.commandLine.appendSwitch('disable-gpu-sandbox');
  }
}

app.setPath('userData', paths.runtimeDir);
app.setName('Antigravity-tools');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else if (process.argv.includes('--quit')) {
  app.quit();
} else {
  let hubWin = null;
  let tray = null;
  let quitting = false;
  let hubCfg = readHubConfig(paths.hubSettingsPath);

  const skinSettings = new DreamSkinSettings(paths.skinSettingsPath);
  if (process.argv.includes('--enable')) skinSettings.update({ enabled: true });
  if (process.argv.includes('--disable')) skinSettings.update({ enabled: false });

  const isLinuxWaylandOverlay = process.platform === 'linux'
    && (Boolean(process.env.WAYLAND_DISPLAY) || String(process.env.XDG_SESSION_TYPE || '').toLowerCase() === 'wayland')
    && !process.argv.includes('--standalone-pet-windows')
    && process.env.AGY_LINUX_PET_WINDOWS !== '1';
  const hiveAssetsDir = path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive');
  const hiveActivityMonitor = new HiveActivityMonitor({
    spritesDir: path.join(hiveAssetsDir, 'sprites'),
  });
  let telemetryAggregator = null;
  const mediaServer = new LoopbackMediaServer({
    hiveAssetsDir,
    catAssetsDir: path.join(ROOT, 'Antigravity-Cat-Widget', 'assets'),
    hachimiAssetsDir: path.join(ROOT, 'Antigravity-Hachimi-Pet', 'plugin', 'app', 'dist', 'coopanion'),
    customSkinDir: skinSettings.get('hiveCustomSkinDir') || '',
    startupVideoPath: skinSettings.get('hiveStartupVideoPath') || '',
    getActivity: () => hiveActivityMonitor.snapshot,
    getTelemetryOverview: (p) => telemetryAggregator?.getOverview(p),
    getTelemetryDaily: (p) => telemetryAggregator?.getDaily(p),
    saveTelemetryQuota: (doc) => telemetryAggregator?.saveQuotaSnapshot(doc),
    onThemeStudioReload: async () => {
      const next = skinSettings.reloadFromDisk();
      await hostController?.update?.(next);
      pushHubState(true);
      return { enabled: Boolean(next.enabled), activeThemePackId: next.activeThemePackId || '' };
    },
    runtimeEndpointPath: path.join(paths.runtimeDir, 'runtime-endpoint.json'),
  });
  const widgetPackManager = createWidgetPackManager({
    widgetsDir: paths.installedWidgetsDir,
    disableNetwork: true,
  });
  const themePackManager = createThemePackManager({
    packsDir: paths.installedThemesDir,
    disableNetwork: true,
  });
  const cssThemeManager = new CssThemeManager({
    builtinDir: path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'css-themes'),
    userDir: paths.themesDir,
    onChange: () => {
      cachedCssThemesList = null;
      try { hostController?.tick(); } catch {}
      pushHubState();
    },
  });
  const loader = new DreamSkinThemeLoader({
    rootDir: path.join(ROOT, 'Antigravity-Dream-Skin'),
    suiteRoot: ROOT,
    themesDir: paths.themesDir,
    installedWidgetsDir: paths.installedWidgetsDir,
    installedThemesDir: paths.installedThemesDir,
    widgetPackManager,
    themePackManager,
    cssThemeManager,
  });
  const promptVault = new PromptVault(paths.promptsPath);
  const byokStore = new HorizonByokStore(path.join(paths.rootDir, 'horizon-byok.json'));
  const hiveAchievementStore = new HiveAchievementStore(path.join(paths.rootDir, 'hive-achievements.json'));
  const HUB_ONBOARDING_STEPS = [
    {
      id: 'welcome-theme',
      title: '1/4 · 主题与壁纸即时预览',
      hint: '默认零性能开销、纯 CDP 零侵入；左侧可随心切换视觉皮肤、壁纸预设与护眼浅色主题。',
    },
    {
      id: 'fork-compact',
      title: '2/4 · 对话分叉 Fork / Worktree 与增强 /compact',
      hint: '在「会话增强」标签开启「分叉至此」与结构化 /compact，可一键隔离 Git Worktree 并预览 Token 节省率。',
    },
    {
      id: 'horizon-orb',
      title: '3/4 · 离线 Horizon Orb 全息光球',
      hint: '在「次元实验室」可开启 16× 超采样水彩分形光球与离线 Web Audio 五度和弦合成器，零 API Key 即开即用。',
    },
    {
      id: 'social-progress',
      title: '4/4 · 5 角色三视图、贴纸与 18 项伴侣成就',
      hint: '前往「双桌宠管理」可查看 Neon / Hydrogen / Carbon / Claude / GPT 三视图，摸头提升亲密度解锁成就！',
    },
  ];
  function createHubOnboardingController() {
    return createOnboardingFsm({
      steps: HUB_ONBOARDING_STEPS,
      storage: {
        getItem: () => (hubCfg.onboardingStatus === 'done' || hubCfg.onboardingStatus === 'skipped' ? hubCfg.onboardingStatus : null),
        setItem: (_k, raw) => {
          let token = String(raw || '').trim().toLowerCase();
          if (token.startsWith('{')) {
            try { token = String(JSON.parse(token)?.status || '').trim().toLowerCase(); } catch {}
          }
          const clean = token === 'done' || token === 'skipped' ? token : '';
          hubCfg = updateHubConfig({ onboardingStatus: clean }, paths.hubSettingsPath);
        },
        removeItem: () => {
          hubCfg = updateHubConfig({ onboardingStatus: '' }, paths.hubSettingsPath);
        },
      },
    });
  }
  let onboardingFsm = createHubOnboardingController();
  const cyberLabs = new CyberLabsSettings(paths.cyberLabsPath);
  const cyberBus = new UnifiedCyberEventBus();
  const stardustRpg = new StardustRpgManager(paths.stardustPath);
  const petChoreographer = new PetChoreographer();
  const contextMonitor = new ContextMonitor();
  telemetryAggregator = createTelemetryAggregator({
    appDataDirs: contextMonitor.appDataDirs,
    quotaSnapshotPath: path.join(paths.rootDir, 'telemetry-quota-snapshot.json'),
  });
  const hostGuard = new HostGuard({
    autoRelaunch: process.platform === 'win32',
    onEvent: () => {
      try { hostController.tick(); } catch {}
    },
  });

  let hostController = null;
  let catService = null;
  let hachimiService = null;
  let extraPets = null;
  let pixelRtsService = null;
  let codeGalaxyService = null;
  let ballOverlayService = null;
  let liveToolWatcher = null;
  let selectedRtsDistrict = '';
  let lastCompactedAwardSig = '';
  let lastHubPushSig = '';
  let lastTraySig = '';
  let hubPushTimer = null;
  let hubIdleDestroyTimer = null;
  let cachedEpoch4State = null;
  let cachedEpoch5State = null;
  let cachedDefaultRtsGraph = null;
  let cachedFontPresets = null;
  let cachedHiveAssetsAvailable = null;
  let cachedStartupManagerAvailable = null;
  let cachedStartupManagerCheckedAt = 0;
  let cachedPluginStatus = null;
  let cachedPluginCheckedAt = 0;
  let cachedTranslationKey = '';
  let cachedTranslationStats = { entryCount: 0, patternCount: 0, customCount: 0 };
  let cachedTranslationPreview = null;
  const cachedWallpaperMeta = new Map();
  let cachedCssThemesList = null;
  let cachedCssThemesAt = 0;
  let cachedWidgetRegistry = null;
  let cachedWidgetRegistryAt = 0;
  let cachedThemePackRegistry = null;
  let cachedThemePackRegistryAt = 0;
  let cachedAccountProfile = null;
  let cachedAccountProfileAt = 0;
  function getCachedAccountProfile() {
    const now = Date.now();
    if (cachedAccountProfileAt && (now - cachedAccountProfileAt) < 60_000) {
      return cachedAccountProfile;
    }
    try {
      cachedAccountProfile = readAccountProfile();
    } catch {
      cachedAccountProfile = null;
    }
    cachedAccountProfileAt = now;
    return cachedAccountProfile;
  }

  function resolveCurrentHostKey() {
    const exeHint = hostGuard?.hostExe || cachedEpoch4State?.asar?.asarPath || cachedEpoch4State?.startup?.asarPath || '';
    const trimmed = String(exeHint || '').trim();
    if (trimmed) return normalizeHostKey(trimmed);
    if (hubCfg.lastHostKey) return normalizeHostKey(hubCfg.lastHostKey);
    return 'antigravity-default';
  }

  function getRememberedHostProfile() {
    const hostKey = resolveCurrentHostKey();
    const map = hubCfg.hostProfiles && typeof hubCfg.hostProfiles === 'object' ? hubCfg.hostProfiles : {};
    return map[hostKey] || hubCfg.lastHostProfile || null;
  }

  function persistBoundHostProfile({ forceSkinData = null, forceLabsData = null, forceHubData = null } = {}) {
    if (hubCfg.hostDetached) return null;
    const hostKey = resolveCurrentHostKey();
    const skinData = forceSkinData || skinSettings.getAll();
    const labsData = forceLabsData || cyberLabs.getAll();
    const hubData = forceHubData || hubCfg;
    const candidate = captureHostProfile(skinData, labsData, hubData);
    if (!hasActiveHostFeatures(candidate)) return null;
    const existingMap = (hubCfg.hostProfiles && typeof hubCfg.hostProfiles === 'object') ? hubCfg.hostProfiles : {};
    hubCfg = updateHubConfig({
      lastHostKey: hostKey,
      lastHostProfile: candidate,
      hostProfiles: { ...existingMap, [hostKey]: candidate },
    }, paths.hubSettingsPath);
    return candidate;
  }

  const desktopLive = createDesktopLiveService({
    getAppDataDirs: () => contextMonitor.appDataDirs,
    getLiveActivity: () => hiveActivityMonitor.snapshot,
    onSendMessage: async ({ text }) => {
      if (!hostController || !hostController.status?.connected) {
        return { ok: false, error: '宿主未连接' };
      }
      return hostController.insertPromptToHost(text, { mode: 'replace', allowDirectFallback: true });
    },
    onSpawnSession: async ({ text, title }) => {
      if (!hostController || !hostController.status?.connected) {
        return { ok: false, error: '宿主未连接' };
      }
      return hostController.forkHostConversation({
        turns: [{ role: 'user', text }],
        turnIndex: 0,
        title: title || '',
      });
    },
    onBroadcast: (ev, payload) => mobileBridge?.broadcast?.(ev, payload),
  });

  const desktopControl = createDesktopControl({
    getWorkspaceRoot: () => liveToolWatcher?.activeWorkspace || ROOT,
    skinSettings,
    onSettingsUpdated: (next) => {
      hostController?.update?.(next)?.catch?.(() => {});
      refreshEpoch5Cache();
      pushHubState(true);
    },
  });

  let mobileConnectManager = null;
  const mobileBridge = createMobileBridge({
    skinSettings,
    packManager: themePackManager,
    widgetPackManager,
    desktopControl,
    uploadsBaseDir: paths.rootDir,
    getCapabilities: () => ({
      mobileSyncReadOnly: Boolean(hubCfg.mobileSyncReadOnly),
      mobileBidirectionalChat: Boolean(hubCfg.mobileBidirectionalChat),
      mobileRemoteControl: Boolean(hubCfg.mobileRemoteControl),
      mobileReverseTunnel: Boolean(hubCfg.mobileReverseTunnel),
    }),
    onSettingsUpdated: (next) => {
      hostController?.update?.(next)?.catch?.(() => {});
      refreshEpoch5Cache();
      pushHubState(true);
    },
    getLiveActivity: () => hiveActivityMonitor.snapshot,
    getQuotaOverview: () => telemetryAggregator?.getOverview?.()?.quota || null,
    getPort: () => mobileConnectManager?.getEffectiveBridgePort?.() || 0,
    isLanBound: () => mobileConnectManager?.isEffectiveLanBound?.() || false,
    serverVersion: require('../package.json').version,
    assetsDir: hiveAssetsDir,
    storePath: path.join(paths.rootDir, 'mobile-bridge-state.json'),
    desktopLive,
  });

  mobileConnectManager = createMobileConnectManager({
    dataDir: paths.rootDir,
    mobileBridge,
    defaultBridgeEnabled: Boolean(hubCfg.mobileBridgeEnabled),
    defaultLanEnabled: Boolean(hubCfg.mobileBridgeLan),
    defaultBridgePort: hubCfg.mobileBridgePort || 28016,
    defaultSyncReadOnly: Boolean(hubCfg.mobileSyncReadOnly),
    defaultBidirectionalChat: Boolean(hubCfg.mobileBidirectionalChat),
    defaultRemoteControl: Boolean(hubCfg.mobileRemoteControl),
    defaultReverseTunnel: Boolean(hubCfg.mobileReverseTunnel),
    getServerVersion: () => require('../package.json').version,
  });

  const scheduledTaskManager = createScheduledTaskManager({
    dataDir: paths.rootDir,
    isHostConnected: () => Boolean(hostController?.status?.connected),
    onExecuteTask: async (task) => {
      if (!hostController || !hostController.status?.connected) {
        return { ok: false, error: '宿主未连接' };
      }
      return hostController.insertPromptToHost(task.prompt, { mode: 'replace', allowDirectFallback: true });
    },
    onChange: () => {
      pushHubState();
    },
  });

  const forkTreeStore = createForkTreeStore({
    filePath: path.join(paths.rootDir, 'fork-tree.json'),
  });

  const gitCheckpointStore = createGitCheckpointStore({
    filePath: path.join(paths.rootDir, 'git-checkpoints.json'),
  });

  let cachedWorkspaceGit = null;
  let cachedWorkspaceGitAt = 0;
  let cachedWorkspaceGitDir = '';
  let lastAutoCheckpointSig = '';

  function getCachedWorkspaceGitStatus({ force = false } = {}) {
    const targetDir = liveToolWatcher?.activeWorkspace || ROOT;
    const now = Date.now();
    if (!force && cachedWorkspaceGit && cachedWorkspaceGitDir === targetDir && (now - cachedWorkspaceGitAt) < 3000) {
      return cachedWorkspaceGit;
    }
    try {
      cachedWorkspaceGit = gitCheckpointStore.getWorkspaceGitStatus(targetDir);
    } catch {
      cachedWorkspaceGit = {
        isGitRepo: false,
        repoRoot: '',
        branchName: '',
        headShort: '',
        dirtyCount: 0,
        stagedCount: 0,
        unstagedCount: 0,
        untrackedCount: 0,
      };
    }
    cachedWorkspaceGitDir = targetDir;
    cachedWorkspaceGitAt = now;
    return cachedWorkspaceGit;
  }

  function maybeCreateAutoTurnCheckpoint({ turnIndex = 0, conversationId = '' } = {}) {
    if (!skinSettings.get('gitCheckpointAutoEnabled')) return null;
    const gitSt = getCachedWorkspaceGitStatus({ force: true });
    if (!gitSt?.isGitRepo || gitSt.dirtyCount <= 0) return null;
    const sig = `${gitSt.repoRoot}:${gitSt.headShort}:${gitSt.dirtyCount}:${conversationId}:${turnIndex}`;
    if (sig === lastAutoCheckpointSig) return null;
    const res = gitCheckpointStore.createCheckpoint({
      repoDir: gitSt.repoRoot,
      label: `Turn ${turnIndex || '-'} 自动检查点`,
      turnIndex,
      conversationId,
      autoGuard: true,
    });
    if (res?.ok) {
      lastAutoCheckpointSig = sig;
      getCachedWorkspaceGitStatus({ force: true });
      hostController?.update?.(skinSettings.getAll()).catch(() => {});
      pushHubState(true);
    }
    return res;
  }

  const selfUpdater = createSelfUpdaterService({
    repoRoot: ROOT,
    currentVersion: require('../package.json').version,
  });

  function refreshEpoch4Cache({ checkProcess = false } = {}) {
    cachedEpoch4State = {
      mcp: getThemeStudioMcpStatus({ suiteRoot: ROOT, dataDir: paths.rootDir }),
      asar: {
        host: getHostAsarStatus({ skipProcessCheck: !checkProcess }),
        startup: getStartupAsarStatus({ skipProcessCheck: !checkProcess }),
        perf: getPerfAsarStatus({ skipProcessCheck: !checkProcess }),
      },
    };
    return cachedEpoch4State;
  }

  function refreshEpoch5Cache() {
    cachedEpoch5State = {
      mobile: mobileConnectManager.getStatusSync(),
      updater: selfUpdater.getStatus(),
    };
    return cachedEpoch5State;
  }

  function emitStardustDropNotice(drop) {
    if (!drop || !drop.ok) return;
    cyberBus.emitStardustDrop(drop);
    catService?.showComicBubble?.({
      title: `✦ 星尘掉落 +${drop.gained}✦`,
      line: `${drop.reason}（当前余额 ${drop.balance}✦）`,
      expression: 'proud',
    });
  }

  function notifyHachimiBubble(message, expression = 'happy', motion = 'hop') {
    const hState = hachimiService?.getState?.();
    if (!hState?.enabled || !hState.port) return;
    try {
      const body = Buffer.from(JSON.stringify({ message, expression, motion }), 'utf8');
      const req = http.request({
        hostname: '127.0.0.1',
        port: hState.port,
        path: '/api/mcp/notify',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': body.length },
      }, (res) => res.resume());
      req.setTimeout(600, () => req.destroy());
      req.on('error', () => {});
      req.write(body);
      req.end();
    } catch {}
  }

  async function executePetStunt(stunt = 'toss-ball', extra = {}) {
    if (stunt === 'toss-ball') {
      const bubble = petChoreographer.pickBubble('ball_toss');
      catService?.showComicBubble(bubble);
      notifyHachimiBubble('嘿咻！稳稳接住星语抛来的代码球啦喵 ✨', 'excited', 'hop');
      if (!process.argv.includes('--no-pets') && ballOverlayService) {
        const cb = catService?.getWindowBounds?.();
        const fromPt = cb ? { x: cb.x + Math.round(cb.width * 0.6), y: cb.y + Math.round(cb.height * 0.55) } : null;
        await ballOverlayService.tossBall({ fromPt, label: extra.label || '🧶 代码毛线球' });
      }
      return { ok: true, stunt: 'toss-ball', bubble };
    }
    const category = ['test_pass', 'turn_done', 'error_slap', 'compact_done', 'composer_peek'].includes(stunt)
      ? stunt
      : 'composer_peek';
    const bubble = petChoreographer.pickBubble(category);
    catService?.showComicBubble(bubble);
    if (cyberLabs.get('petParkourEnabled')) {
      const targetKind = category === 'error_slap' ? 'alert' : category === 'composer_peek' ? 'composer' : 'scrollbar';
      catService?.performParkourJump?.(targetKind);
    }
    return { ok: true, stunt: category, bubble };
  }

  async function syncSpatialServices() {
    const labs = cyberLabs.getAll();
    if (pixelRtsService) {
      if (pixelRtsService.isExpanded() !== Boolean(labs.pixelRtsExpanded)) {
        pixelRtsService.setExpanded(Boolean(labs.pixelRtsExpanded));
      }
      if (pixelRtsService.isEnabled() !== Boolean(labs.pixelRtsEnabled)) {
        pixelRtsService.setEnabled(Boolean(labs.pixelRtsEnabled));
      }
    }
    if (codeGalaxyService) {
      const wantGalaxy = Boolean(labs.codeGalaxyEnabled && labs.codeGalaxyConfirmed);
      if (codeGalaxyService.isEnabled() !== wantGalaxy) {
        codeGalaxyService.setEnabled(wantGalaxy);
      }
    }
    if (catService?.setParkourMode) {
      catService.setParkourMode(Boolean(labs.petParkourEnabled));
    }
    if (liveToolWatcher) {
      if (labs.pixelRtsEnabled || (labs.codeGalaxyEnabled && labs.codeGalaxyConfirmed) || labs.petParkourEnabled) {
        liveToolWatcher.start();
      } else {
        liveToolWatcher.stop();
      }
    }
  }

  const BRAND_ICO = path.join(ROOT, 'assets', 'brand', 'app-icon.ico');
  const BRAND_PNG = path.join(ROOT, 'assets', 'brand', 'app-icon-256.png');
  const BRAND_TRAY = path.join(ROOT, 'assets', 'brand', 'tray-icon-32.png');

  function getAppIcon() {
    for (const candidate of [BRAND_TRAY, BRAND_PNG, BRAND_ICO]) {
      if (fs.existsSync(candidate)) {
        const img = nativeImage.createFromPath(candidate);
        if (!img.isEmpty()) return img;
      }
    }
    return nativeImage.createEmpty();
  }

  function findStartupManagerExe() {
    const candidates = [
      path.join(path.dirname(process.execPath), 'StartupSettings.exe'),
      path.join(ROOT, 'StartupSettings.exe'),
    ];
    return candidates.find((p) => fs.existsSync(p)) || '';
  }

  function checkHachimiPluginInstalled(force = false) {
    const now = Date.now();
    if (!force && cachedPluginStatus && now - cachedPluginCheckedAt < 5000) {
      return cachedPluginStatus;
    }
    cachedPluginCheckedAt = now;
    const pluginJson = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'hachimi-pet', 'plugin.json');
    if (!fs.existsSync(pluginJson)) {
      cachedPluginStatus = { installed: false, version: null };
      return cachedPluginStatus;
    }
    try {
      const data = JSON.parse(fs.readFileSync(pluginJson, 'utf8'));
      cachedPluginStatus = { installed: true, version: data.version || 'unknown' };
    } catch {
      cachedPluginStatus = { installed: true, version: 'unknown' };
    }
    return cachedPluginStatus;
  }

  function getCachedStartupManagerAvailable() {
    if (process.platform === 'linux') return true;
    const now = Date.now();
    if (cachedStartupManagerAvailable === null || now - cachedStartupManagerCheckedAt > 15000) {
      cachedStartupManagerCheckedAt = now;
      cachedStartupManagerAvailable = Boolean(findStartupManagerExe());
    }
    return cachedStartupManagerAvailable;
  }

  function getCachedWallpaperInfo(p) {
    const now = Date.now();
    const hit = cachedWallpaperMeta.get(p);
    if (hit && now - hit.at < 5000) return hit.info;
    const info = loader.inspectLocalMedia(p);
    if (cachedWallpaperMeta.size >= 256) {
      const oldestKey = cachedWallpaperMeta.keys().next().value;
      if (oldestKey !== undefined) cachedWallpaperMeta.delete(oldestKey);
    }
    cachedWallpaperMeta.set(p, { at: now, info });
    return info;
  }

  function getCachedTranslationSummary(s) {
    const lang = s.translationLang && s.translationLang !== 'off' ? s.translationLang : 'zh-CN';
    const previewLang = s.translationEnabled ? s.translationLang : 'off';
    const glossary = s.translationCustomGlossary || '';
    const key = `${lang}|${previewLang}|${glossary}`;
    if (key !== cachedTranslationKey || !cachedTranslationPreview) {
      cachedTranslationKey = key;
      const transStatsPayload = buildTranslationPayload(lang, glossary);
      cachedTranslationStats = transStatsPayload
        ? {
            entryCount: transStatsPayload.entryCount,
            patternCount: transStatsPayload.patternCount,
            customCount: transStatsPayload.customCount,
          }
        : { entryCount: 0, patternCount: 0, customCount: 0 };
      cachedTranslationPreview = buildPreviewStrings(previewLang, glossary);
    }
    return { stats: cachedTranslationStats, preview: cachedTranslationPreview };
  }

  function getCachedCssThemes(force = false) {
    const now = Date.now();
    if (force || !cachedCssThemesList || now - cachedCssThemesAt > 2000) {
      cachedCssThemesAt = now;
      cachedCssThemesList = cssThemeManager.listThemes();
    }
    return cachedCssThemesList;
  }

  function getCachedWidgetRegistry(force = false) {
    const now = Date.now();
    if (force || !cachedWidgetRegistry || now - cachedWidgetRegistryAt > 2000) {
      cachedWidgetRegistryAt = now;
      cachedWidgetRegistry = widgetPackManager.listAllSync();
    }
    return cachedWidgetRegistry;
  }

  function getCachedThemePackRegistry(force = false) {
    const now = Date.now();
    if (force || !cachedThemePackRegistry || now - cachedThemePackRegistryAt > 2000) {
      cachedThemePackRegistryAt = now;
      cachedThemePackRegistry = themePackManager.listAllSync();
    }
    return cachedThemePackRegistry;
  }

  function getDefaultRtsGraph(force = false) {
    if (force || !cachedDefaultRtsGraph) {
      cachedDefaultRtsGraph = scanWorkspaceGraph(ROOT);
    }
    return cachedDefaultRtsGraph;
  }

  function buildFullSnapshot() {
    const s = skinSettings.getAll();
    let wallpaper = null;
    let wallpaperError = null;
    let previewUrl = null;
    let activeMediaType = 'image';
    let activeMime = 'image/png';
    let activeResolvedId = 'builtin';
    let fallbackWarning = null;
    try {
      const resolved = loader.resolveActive(s, { includeDataUrl: false });
      wallpaper = resolved.name;
      activeResolvedId = resolved.id;
      activeMediaType = resolved.mediaType;
      activeMime = resolved.mime;
      fallbackWarning = resolved.fallbackWarning;
      if (resolved.mediaType === 'video' && mediaServer.port) {
        previewUrl = mediaServer.urlFor(resolved.file, resolved.mime, `${resolved.mtimeMs}-${resolved.size}`);
      } else {
        previewUrl = pathToFileURL(resolved.file).href;
      }
    } catch (error) {
      wallpaperError = error.message;
    }

    const wallpapers = [
      ...(typeof loader.listBuiltinWallpapers === 'function' ? loader.listBuiltinWallpapers(!wallpaperError) : [{ id: 'builtin', label: '内置默认壁纸（星梦设定集）', exists: !wallpaperError, builtin: true, mediaType: 'image', mime: 'image/png' }]),
      ...(s.customWallpapers || []).map((p) => {
        const info = getCachedWallpaperInfo(p);
        return {
          id: p,
          label: path.basename(p),
          path: p,
          exists: info.ok,
          builtin: false,
          mediaType: info.ok ? info.mediaType : 'image',
          mime: info.ok ? info.mime : '',
          isAnimated: Boolean(info.ok && info.isAnimated),
        };
      }),
    ];

    const transSummary = getCachedTranslationSummary(s);
    const activeFont = resolveFontConfig(s, { suiteRoot: ROOT });
    if (!cachedFontPresets) {
      cachedFontPresets = listFontPresets(ROOT).map((item) => ({
        ...item,
        previewUrl: item.bundledPath ? pathToFileURL(item.bundledPath).href : null,
      }));
    }
    const fontPresets = cachedFontPresets;
    if (cachedHiveAssetsAvailable === null) {
      cachedHiveAssetsAvailable = fs.existsSync(path.join(hiveAssetsDir, 'sprites', 'neon-idle.webp'))
        || fs.existsSync(path.join(hiveAssetsDir, 'sprites', 'neon-idle.png'));
    }

    return {
      version: require('../package.json').version,
      dataDir: paths.rootDir,
      migratedFrom: paths.migratedFrom,
      hub: hubCfg,
      skin: {
        settings: s,
        defaults: DEFAULT_SETTINGS,
        presets: UI_PRESETS,
        defaultGreetings: DEFAULT_GREETINGS,
        status: hostController ? hostController.status : { connected: false, applied: false, message: '初始化中' },
        wallpaper,
        wallpaperError,
        previewUrl,
        activeMediaType,
        activeMime,
        activeResolvedId,
        fallbackWarning,
        wallpapers,
        fontPresets,
        activeFont: {
          ...activeFont,
          previewUrl: activeFont.fontFile ? pathToFileURL(activeFont.fontFile).href : null,
        },
        translationLangs: TRANSLATION_LANGS,
        translationStats: transSummary.stats,
        translationPreview: transSummary.preview,
        cssThemes: getCachedCssThemes(),
        themesDir: paths.themesDir,
        widgetCatalog: WIDGET_SLOT_CATALOG,
        widgetRegistry: getCachedWidgetRegistry(),
        themePackRegistry: getCachedThemePackRegistry(),
        hiveAssetsAvailable: cachedHiveAssetsAvailable,
      },
      hiveActivity: hiveActivityMonitor.snapshot,
      telemetry: telemetryAggregator ? telemetryAggregator.getOverview({ conversationId: contextMonitor.snapshot?.conversationId || '' }) : null,
      easterEggCatalog: PUBLIC_EASTER_EGG_CATALOG,
      prompts: promptVault.list(),
      labs: cyberLabs.getAll(),
      rpg: stardustRpg.getSnapshot(),
      rts: (() => {
        const snap = pixelRtsService?.getSnapshot?.();
        if (snap) {
          return {
            workspaceDir: snap.workspaceDir,
            workspaceName: snap.graph?.workspaceName || path.basename(snap.workspaceDir || ROOT),
            districts: snap.graph?.districts || [],
            missions: snap.missions || RTS_MISSIONS,
            selectedDistrict: selectedRtsDistrict || '',
          };
        }
        const g = getDefaultRtsGraph();
        return {
          workspaceDir: ROOT,
          workspaceName: g.workspaceName,
          districts: g.districts,
          missions: RTS_MISSIONS,
          selectedDistrict: selectedRtsDistrict || '',
        };
      })(),
      context: contextMonitor.snapshot,
      defaultCompactTemplate: DEFAULT_COMPACT_TEMPLATE,
      accountProfile: getCachedAccountProfile(),
      bettergravityPresets: {
        catppuccinFlavors: CATPPUCCIN_FLAVORS,
        catppuccinAccents: CATPPUCCIN_ACCENTS,
        willowColors: WILLOW_WORKSPACE_COLORS,
      },
      cat: catService ? catService.getSnapshot() : null,
      hachimi: hachimiService ? hachimiService.getState() : null,
      ...(extraPets ? extraPets.getSnapshotFields() : { physicsPet: null, hakimi3dPet: null, communityPulse: null, hakimiLoopPet: null, hakimiQuota: null, mischiefCatPet: null }),
      pluginStatus: checkHachimiPluginInstalled(),
      startupManagerAvailable: getCachedStartupManagerAvailable(),
      hostMemory: (() => {
        const activeHostKey = resolveCurrentHostKey();
        const activeProfile = getRememberedHostProfile();
        return {
          detached: Boolean(hubCfg.hostDetached),
          hasProfile: Boolean(activeProfile && hasActiveHostFeatures(activeProfile)),
          rememberedCount: countActiveHostFeatures(activeProfile),
          savedAt: activeProfile?.savedAt || null,
          hostKey: activeHostKey,
          savedHostCount: hubCfg.hostProfiles && typeof hubCfg.hostProfiles === 'object' ? Object.keys(hubCfg.hostProfiles).length : 0,
        };
      })(),
      epoch4: cachedEpoch4State || refreshEpoch4Cache({ checkProcess: false }),
      epoch5: cachedEpoch5State || refreshEpoch5Cache(),
      byok: byokStore.getPublicState(),
      horizonOrbPalettes: HORIZON_ORB_PALETTES,
      onboarding: onboardingFsm.getState(),
      scheduledTasks: scheduledTaskManager.getSnapshot(),
      forkTree: forkTreeStore.getTreeSnapshot(),
      gitCheckpoints: gitCheckpointStore.getSnapshot(),
      workspaceGit: getCachedWorkspaceGitStatus(),
      workspacePresets: listWorkspacePresets(),
      hiveProgress: {
        ...hiveAchievementStore.getSnapshot(),
        triviews: hiveAchievementStore.getSnapshot().triviews.map((t) => ({
          ...t,
          url: mediaServer.port ? mediaServer.hiveTriviewUrl(t.file) : pathToFileURL(path.join(hiveAssetsDir, 'triviews', t.file)).href,
        })),
      },
    };
  }

  function pushHubStateNow() {
    const winVisible = Boolean(hubWin && !hubWin.isDestroyed() && (typeof hubWin.isVisible !== 'function' || hubWin.isVisible()));
    if (winVisible) {
      const snap = buildFullSnapshot();
      const sigObj = {
        ...snap,
        skin: snap.skin ? { ...snap.skin, status: snap.skin.status ? { ...snap.skin.status, composerRect: undefined, domDockRect: undefined } : snap.skin.status } : snap.skin,
        hiveActivity: snap.hiveActivity ? { ...snap.hiveActivity, updatedAt: undefined, ageMs: undefined, thinkingDurationMs: undefined } : snap.hiveActivity,
        context: snap.context ? { ...snap.context, updatedAt: undefined } : null,
        cat: snap.cat && snap.cat.agentActivity
          ? { ...snap.cat, agentActivity: { ...snap.cat.agentActivity, phaseElapsedMs: undefined, todayThinkingMs: undefined } }
          : snap.cat,
      };
      const sig = JSON.stringify(sigObj);
      if (sig !== lastHubPushSig) {
        lastHubPushSig = sig;
        hubWin.webContents.send('tools:state', snap);
      }
    }
    rebuildTrayMenu(false);
  }

  function pushHubState(force = false) {
    if (force) {
      clearTimeout(hubPushTimer);
      hubPushTimer = null;
      lastHubPushSig = '';
      pushHubStateNow();
      return;
    }
    if (hubPushTimer) return;
    hubPushTimer = setTimeout(() => {
      hubPushTimer = null;
      pushHubStateNow();
    }, 250);
    hubPushTimer.unref?.();
  }

  function openHub(tab) {
    clearTimeout(hubIdleDestroyTimer);
    hubIdleDestroyTimer = null;
    if (tab) {
      hubCfg = updateHubConfig({ activeTab: tab }, paths.hubSettingsPath);
    }
    if (hubWin && !hubWin.isDestroyed()) {
      if (hubWin.isMinimized()) hubWin.restore();
      hubWin.show();
      hubWin.moveTop?.();
      hubWin.focus();
      pushHubState(true);
      return;
    }
    const winIconPath = process.platform === 'win32'
      ? (fs.existsSync(BRAND_ICO) ? BRAND_ICO : undefined)
      : (fs.existsSync(BRAND_PNG) ? BRAND_PNG : (fs.existsSync(BRAND_TRAY) ? BRAND_TRAY : undefined));
    hubWin = new BrowserWindow({
      width: 1320,
      height: 860,
      minWidth: 960,
      minHeight: 680,
      autoHideMenuBar: true,
      title: 'Antigravity-tools · 改造你的 Antigravity',
      icon: winIconPath,
      backgroundColor: hubCfg.hubTheme === 'light' ? '#eef2fb' : '#12101c',
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    hubWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    hubWin.once('ready-to-show', () => {
      if (hubWin && !hubWin.isDestroyed()) {
        hubWin.show();
        hubWin.focus();
      }
    });
    hubWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    hubWin.webContents.on('will-navigate', (e) => e.preventDefault());
    hubWin.webContents.on('did-finish-load', () => pushHubState());
    hubWin.on('close', (e) => {
      if (!quitting) {
        e.preventDefault();
        hubWin.hide();
        clearTimeout(hubIdleDestroyTimer);
        hubIdleDestroyTimer = null;
        if (hubCfg.destroyHubOnTrayClose === true) {
          hubIdleDestroyTimer = setTimeout(() => {
            hubIdleDestroyTimer = null;
            if (!quitting && hubCfg.destroyHubOnTrayClose === true && hubWin && !hubWin.isDestroyed() && !hubWin.isVisible()) {
              hubWin.destroy();
            }
          }, 15000);
          hubIdleDestroyTimer.unref?.();
        }
      }
    });
    hubWin.on('closed', () => {
      clearTimeout(hubIdleDestroyTimer);
      hubIdleDestroyTimer = null;
      lastHubPushSig = '';
      hubWin = null;
    });
  }

  const { connectLinuxHost, configureLinuxAutostart } = createLinuxHostConnector({
    fs,
    os,
    path,
    spawn,
    dialog,
    ROOT,
    BRAND_PNG,
    hostGuard,
    skinSettings,
    getHubWin: () => hubWin,
    getHostController: () => hostController,
    pushHubState,
    buildFullSnapshot,
  });

  function launchStartupManager(args = []) {
    if (process.platform === 'linux') {
      const p = args.includes('--connect') ? connectLinuxHost() : configureLinuxAutostart();
      Promise.resolve(p).catch(() => {});
      return true;
    }
    const exe = findStartupManagerExe();
    if (!exe) return false;
    try {
      const child = spawn(exe, args, { cwd: path.dirname(exe), detached: true, stdio: 'ignore' });
      child.unref();
      return true;
    } catch {
      return false;
    }
  }

  function rebuildTrayMenu(force = true) {
    if (!tray) return;
    const s = skinSettings.getAll();
    const catSnap = catService?.getSnapshot();
    const hachimiState = hachimiService?.getState();
    const hs = hachimiState?.settings || { scheme: 'astral', roam: 'free', scale: 0.95, opacity: 1, soundOn: true };
    const ctx = contextMonitor.snapshot;
    const ctxLabel = ctx.online ? `查看当前上下文 (${Math.round(ctx.contextPercent)}%)` : '查看当前上下文';
    const act = catSnap?.agentActivity || {};
    const actElapsedSec = Math.max(0, Math.floor((act.phaseElapsedMs || 0) / 1000));
    const actTimeTag = actElapsedSec >= 3600
      ? `${Math.floor(actElapsedSec / 3600)}h${Math.floor((actElapsedSec % 3600) / 60)}m`
      : `${String(Math.floor(actElapsedSec / 60)).padStart(2, '0')}:${String(actElapsedSec % 60).padStart(2, '0')}`;
    const actLabel = act.phase === 'thinking'
      ? `⚡ Agent 思考中 (${actTimeTag}) · 查看陪伴状态`
      : act.phase === 'idle'
        ? `💤 Agent 空闲 (${actTimeTag}) · 查看陪伴状态`
        : act.phase === 'error'
          ? '⚠ Agent 异常 · 查看陪伴状态'
          : '🔌 等待宿主会话 · 查看陪伴状态';
    const cssThemesList = getCachedCssThemes();
    const activeCssSet = new Set(s.activeCssThemes || []);
    const promptList = promptVault.list().slice(0, 8);
    const mobileActive = Boolean(mobileConnectManager.getBridgeSnapshot().active);
    const traySig = JSON.stringify({
      enabled: Boolean(s.enabled),
      wallpaperEnabled: s.wallpaperEnabled !== false,
      activeWallpaper: s.activeWallpaper,
      translationEnabled: Boolean(s.translationEnabled),
      translationLang: s.translationLang,
      activeCss: s.activeCssThemes || [],
      cssCount: cssThemesList.length,
      willow: [s.willowMaxWidthEnabled, s.willowTopAccentLine, s.willowSlimScrollbar, s.timelineRailEnabled, s.composerQuickBtnEnabled],
      catEnabled: Boolean(catService?.isEnabled()),
      catSet: catSnap?.settings ? [catSnap.settings.characterPack, catSnap.settings.clickThrough, catSnap.settings.dockLock] : null,
      hachimiEnabled: Boolean(hachimiService?.isEnabled()),
      ...(extraPets ? extraPets.getTraySigFields(s) : {}),
      hs: [
        hs.scheme,
        hs.roam,
        hs.soundOn,
        hs.scale,
        hs.opacity,
        hs.hudScale,
        hs.hudGap,
        hs.autoSchemeByModel,
        hs.safetyGateEnabled,
        hs.interceptRiskyOnly,
        hachimiState?.shellMode,
        hachimiState?.webview2Available,
        hachimiState?.clickThroughLocked,
      ],
      ctxLabel,
      actPhase: act.phase,
      promptIds: promptList.map((p) => p.id + ':' + p.title),
      detached: Boolean(hubCfg.hostDetached && (() => { const p = getRememberedHostProfile(); return p && hasActiveHostFeatures(p); })()),
      mobileActive,
      updater: Boolean(selfUpdater?.getStatus?.()?.hasUpdate) + ':' + (selfUpdater?.getStatus?.()?.latestVersion || ''),
    });
    if (!force && traySig === lastTraySig) return;
    lastTraySig = traySig;

    const menu = Menu.buildFromTemplate(buildTrayMenuTemplate({
      updater: selfUpdater?.getStatus?.() || null,
      app,
      dialog,
      shell,
      paths,
      s,
      catSnap,
      hachimiState,
      hs,
      actLabel,
      ctxLabel,
      cssThemesList,
      activeCssSet,
      promptList,
      skinSettings,
      loader,
      cyberLabs,
      stardustRpg,
      mobileConnectManager,
      getHubCfg: () => hubCfg,
      setHubCfg: (next) => { hubCfg = next; },
      getHostController: () => hostController,
      getCatService: () => catService,
      getHachimiService: () => hachimiService, ...(extraPets ? extraPets.getTrayServices() : {}),
      openHub,
      pushHubState,
      rebuildTrayMenu,
      toggleCssThemeById,
      insertPromptTextOrCopy,
      exportConversationWithDialog,
      syncSpatialServices,
      executePetStunt,
      getRememberedHostProfile,
      restoreHostFromMemory,
      persistBoundHostProfile,
      launchStartupManager,
      markQuitting: () => { quitting = true; },
    }));

    tray.setContextMenu(menu);
  }

  async function toggleCssThemeById(id, enable) {
    const cur = skinSettings.getAll();
    const list = [...(cur.activeCssThemes || [])];
    const shouldEnable = typeof enable === 'boolean' ? enable : !list.includes(id);
    const nextList = shouldEnable ? (list.includes(id) ? list : [...list, id]) : list.filter((x) => x !== id);
    const next = skinSettings.update({ activeCssThemes: nextList });
    await hostController.update(next);
    pushHubState();
    return buildFullSnapshot();
  }

  async function importCssThemeFromPath(rawPath) {
    const cleaned = String(rawPath || '').trim().replace(/^["'](.*)["']$/, '$1').trim();
    if (!cleaned) return { ...buildFullSnapshot(), cssThemeResult: { ok: false, error: '无效路径' } };
    let res;
    try {
      const abs = path.resolve(cleaned);
      const st = fs.statSync(abs);
      res = st.isDirectory() ? cssThemeManager.importThemeFolder(abs) : cssThemeManager.importThemeFile(abs);
    } catch {
      res = { ok: false, error: '主题路径不存在' };
    }
    if (res.ok && res.theme?.id && res.theme.valid !== false) {
      cachedCssThemesList = null;
      const cur = skinSettings.getAll();
      const nextList = cur.activeCssThemes.includes(res.theme.id)
        ? cur.activeCssThemes
        : [...cur.activeCssThemes, res.theme.id];
      const next = skinSettings.update({ activeCssThemes: nextList });
      await hostController.update(next);
    }
    cachedCssThemesList = null;
    rebuildTrayMenu();
    return { ...buildFullSnapshot(), cssThemeResult: res };
  }

  async function safeInsertPromptToHost(content, opts = {}) {
    const text = String(content || '').trim();
    if (!text) return { ok: false, error: '内容为空' };
    const mode = ['check', 'fill', 'append', 'replace'].includes(opts?.mode) ? opts.mode : 'check';
    if (mode === 'check') {
      const check = await hostController.inspectHostComposer();
      if (check?.ok && check.found) {
        if (check.hasContent) {
          if (opts?.fallbackToClipboard) {
            try {
              clipboard.writeText(text);
              return { ok: true, method: 'clipboard', fallbackReason: 'composer-not-empty', prompt: text };
            } catch {}
          }
          return {
            ok: false,
            conflict: true,
            existingPreview: check.preview || '',
            existingLength: check.length || 0,
            prompt: text,
            title: String(opts?.title || '重构 / 提示词指令'),
          };
        }
        const hostRes = await hostController.insertPromptToHost(text, { mode: 'fill' });
        if (hostRes?.ok) return { ok: true, method: 'host', mode: 'fill' };
        return { ok: false, disconnected: true, prompt: text, error: hostRes?.reason || '填入宿主输入框失败' };
      }
      if (opts?.fallbackToClipboard) {
        try {
          clipboard.writeText(text);
          return { ok: true, method: 'clipboard', fallbackReason: check?.reason || 'disconnected', prompt: text };
        } catch {
          return { ok: false, error: '写入剪贴板失败' };
        }
      }
      return {
        ok: false,
        disconnected: true,
        prompt: text,
        error: check?.reason === 'composer-not-found' ? '当前 Antigravity 页面未打开对话输入框' : '未连接到 Antigravity 项目窗口（可点击下方按钮复制指令）',
      };
    }
    const hostRes = await hostController.insertPromptToHost(text, { mode });
    if (hostRes?.ok) return { ok: true, method: 'host', mode };
    try {
      clipboard.writeText(text);
      return { ok: true, method: 'clipboard', fallbackReason: hostRes?.reason || 'disconnected', prompt: text };
    } catch {
      return { ok: false, error: '写入剪贴板失败' };
    }
  }

  async function insertPromptTextOrCopy(content) {
    return safeInsertPromptToHost(content, { mode: 'check', fallbackToClipboard: true });
  }

  async function exportConversationWithDialog(opts = {}) {
    let domTurns = Array.isArray(opts.domTurns) ? opts.domTurns : null;
    if (!domTurns || !domTurns.length) {
      const extracted = await hostController.extractHostConversation();
      if (extracted?.ok && Array.isArray(extracted.turns)) domTurns = extracted.turns;
    }
    const result = exportConversation({
      format: opts.format === 'json' ? 'json' : 'markdown',
      includeThinking: opts.includeThinking !== false,
      includeTools: opts.includeTools !== false,
      domTurns,
    });
    if (!result.ok) return { ok: false, error: result.error };
    const parent = hubWin && !hubWin.isDestroyed() ? hubWin : undefined;
    const saveOut = await dialog.showSaveDialog(parent, {
      title: '导出 Antigravity 对话记录',
      defaultPath: result.suggestedFileName,
      filters: result.format === 'json'
        ? [{ name: 'JSON 文件', extensions: ['json'] }]
        : [{ name: 'Markdown 文档', extensions: ['md'] }],
    });
    if (saveOut.canceled || !saveOut.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(saveOut.filePath, result.content, 'utf8');
    return {
      ok: true,
      filePath: saveOut.filePath,
      turnCount: result.turnCount,
      source: result.source,
    };
  }

  async function addWallpapers(rawInput) {
    const res = loader.resolveInputPaths(rawInput);
    if (res.added.length) {
      const cur = skinSettings.getAll();
      const next = skinSettings.update({
        customWallpapers: [...(cur.customWallpapers || []), ...res.added],
        activeWallpaper: res.added[0],
      });
      await hostController.update(next);
    }
    return { ...buildFullSnapshot(), importResult: res };
  }

  async function detachHostWithMemory() {
    approval.stop();
    const hostKey = resolveCurrentHostKey();
    const candidate = captureHostProfile(skinSettings.getAll(), cyberLabs.getAll(), hubCfg);
    const existingMap = (hubCfg.hostProfiles && typeof hubCfg.hostProfiles === 'object') ? hubCfg.hostProfiles : {};
    const existingForHost = existingMap[hostKey] || hubCfg.lastHostProfile || null;
    const savedProfile = hasActiveHostFeatures(candidate) ? candidate : existingForHost;
    hubCfg = updateHubConfig(
      {
        skinEnabled: false,
        hostDetached: true,
        lastHostKey: hostKey,
        lastHostProfile: savedProfile,
        ...(savedProfile ? { hostProfiles: { ...existingMap, [hostKey]: savedProfile } } : {}),
      },
      paths.hubSettingsPath
    );
    cyberLabs.update({
      shaderEnabled: false,
      pixelRtsEnabled: false,
      petParkourEnabled: false,
      codeGalaxyEnabled: false,
      composerGlowEnabled: false,
    });
    const nextSkin = skinSettings.update({
      enabled: false,
      wallpaperEnabled: false,
      uiColorCustomEnabled: false,
      greetingsEnabled: false,
      welcomeCardsEnabled: false,
      fontEnabled: false,
      translationEnabled: false,
      activeCssThemes: [],
      activeWorkspacePreset: '',
      widgetSlots: { ...NATIVE_WIDGET_SLOTS },
      activeThemePackId: '',
      catppuccinAccentEnabled: false,
      willowColorEnabled: false,
      willowHomeGlowEnabled: false,
      willowStreamRevealEnabled: false,
      willowMaxWidthEnabled: false,
      willowTopAccentLine: false,
      willowSlimScrollbar: false,
      timelineRailEnabled: false,
      composerQuickBtnEnabled: false,
      composerOffsetY: 0,
      hivePrivacyMode: false,
      hiveLightCrystalMode: 'off',
      hiveStartupEnabled: false,
      hiveHomeEmblemEnabled: false,
      hiveNightLampEnabled: false,
      hiveCodeFoldEnabled: false,
      willowShortModelPillEnabled: false,
      forkChatEnabled: false,
      forkChatWorktreeDefault: false,
      enhancedCompactEnabled: false,
      proStatuslineEnabled: false,
      commandPaletteEnabled: false,
      gitCheckpointAutoEnabled: false,
      hiveMemeEnabled: false,
      horizonOrbEnabled: false,
    });
    await syncSpatialServices();
    await hostController.update(nextSkin);
    rebuildTrayMenu();
    return {
      ...buildFullSnapshot(),
      hostMemoryResult: {
        action: 'detach',
        hostKey,
        rememberedCount: countActiveHostFeatures(savedProfile),
      },
    };
  }

  async function restoreHostFromMemory({ forceSkinEnabled = false } = {}) {
    const hostKey = resolveCurrentHostKey();
    const profile = getRememberedHostProfile();
    if (!profile || !hasActiveHostFeatures(profile)) {
      const nextSkin = forceSkinEnabled ? skinSettings.update({ enabled: true }) : skinSettings.getAll();
      hubCfg = updateHubConfig(
        { hostDetached: false, skinEnabled: nextSkin.enabled, lastHostKey: hostKey },
        paths.hubSettingsPath
      );
      await hostController.update(nextSkin);
      rebuildTrayMenu();
      return {
        ...buildFullSnapshot(),
        hostMemoryResult: { action: 'restore', hostKey, restoredCount: 0 },
      };
    }
    const { skinPatch, labsPatch, hubPatch, restoredCount } = mergeRestoredProfile(
      skinSettings.getAll(),
      cyberLabs.getAll(),
      profile,
      { forceSkinEnabled }
    );
    if (Object.keys(labsPatch).length) cyberLabs.update(labsPatch);
    const nextSkin = skinSettings.update(skinPatch);
    mediaServer.setCustomSkinDir(nextSkin.hiveCustomSkinDir || '');
    mediaServer.setStartupVideoPath(nextSkin.hiveStartupVideoPath || '');
    const existingMap = (hubCfg.hostProfiles && typeof hubCfg.hostProfiles === 'object') ? hubCfg.hostProfiles : {};
    hubCfg = updateHubConfig(
      {
        ...(hubPatch || {}),
        hostDetached: false,
        skinEnabled: nextSkin.enabled,
        lastHostKey: hostKey,
        lastHostProfile: profile,
        hostProfiles: { ...existingMap, [hostKey]: profile },
      },
      paths.hubSettingsPath
    );
    if (catService && hubPatch && 'catPetEnabled' in hubPatch) catService.setEnabled(hubCfg.catPetEnabled);
    if (hachimiService && hubPatch && 'hachimiPetEnabled' in hubPatch) hachimiService.setEnabled(hubCfg.hachimiPetEnabled);
    extraPets?.syncEnabledFromPatch(hubPatch, hubCfg);
    await syncSpatialServices();
    await hostController.update(nextSkin);
    getCachedCssThemes(true);
    rebuildTrayMenu();
    return {
      ...buildFullSnapshot(),
      hostMemoryResult: { action: 'restore', hostKey, restoredCount },
    };
  }

  const trustedHub = (e) => hubWin && !hubWin.isDestroyed() && e.sender === hubWin.webContents;

  const approval = require('./domains/approval-service.cjs')({ ipcMain, trustedHub, dialog });
  ipcMain.handle('tools:get', (e) => (trustedHub(e) ? buildFullSnapshot() : null));
  ipcMain.handle('tools:set-tab', (e, tab) => {
    if (!trustedHub(e)) return null;
    hubCfg = updateHubConfig({ activeTab: tab }, paths.hubSettingsPath);
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:hub-prefs', (e, partial = {}) => {
    if (!trustedHub(e)) return null;
    const clean = {};
    if (partial && 'hubTheme' in partial) clean.hubTheme = partial.hubTheme === 'light' ? 'light' : 'dark';
    if (partial && 'navCompact' in partial) clean.navCompact = Boolean(partial.navCompact);
    if (partial && 'hubProfileMode' in partial) clean.hubProfileMode = partial.hubProfileMode === 'pro' ? 'pro' : 'dream';
    if (partial && 'firstRunModeChosen' in partial) clean.firstRunModeChosen = Boolean(partial.firstRunModeChosen);
    if (Object.keys(clean).length) {
      hubCfg = updateHubConfig(clean, paths.hubSettingsPath);
      if ('hubTheme' in clean && hubWin && !hubWin.isDestroyed() && typeof hubWin.setBackgroundColor === 'function') {
        try { hubWin.setBackgroundColor(hubCfg.hubTheme === 'light' ? '#eef2fb' : '#12101c'); } catch {}
      }
      pushHubState(true);
    }
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:skin-save', async (e, partial) => {
    if (!trustedHub(e)) return null;
    const { filterSkinSavePatch } = require('./domains/skin-allowed-keys.cjs');
    const clean = filterSkinSavePatch(partial, [
      'performanceGuardEnabled', 'catppuccinAccentEnabled', 'catppuccinFlavor', 'catppuccinAccent', 'willowColorEnabled', 'willowWorkspaceColor', 'willowHomeGlowEnabled', 'willowStreamRevealEnabled',
      'forkChatEnabled', 'forkChatWorktreeDefault', 'enhancedCompactEnabled', 'hiveMemeEnabled', 'horizonOrbEnabled', 'horizonOrbPalette', 'horizonOrbAudioEnabled', 'horizonOrbByokEnabled', 'horizonOrbByokVoice',
    ]);
    if ('hiveCustomSkinDir' in clean && clean.hiveCustomSkinDir) {
      const check = validateCustomSkinDir(clean.hiveCustomSkinDir);
      clean.hiveCustomSkinDir = check.ok ? check.path : '';
    }
    const rememberedProfile = getRememberedHostProfile();
    if (clean.enabled === true && hubCfg.hostDetached && rememberedProfile && hasActiveHostFeatures(rememberedProfile)) {
      const { skinPatch, labsPatch, hubPatch, restoredCount } = mergeRestoredProfile(
        skinSettings.getAll(),
        cyberLabs.getAll(),
        rememberedProfile,
        { forceSkinEnabled: true }
      );
      if (Object.keys(labsPatch).length) {
        cyberLabs.update(labsPatch);
        await syncSpatialServices();
      }
      const next = skinSettings.update({ ...skinPatch, ...clean, enabled: true });
      mediaServer.setCustomSkinDir(next.hiveCustomSkinDir || '');
      mediaServer.setStartupVideoPath(next.hiveStartupVideoPath || '');
      hubCfg = updateHubConfig({ ...(hubPatch || {}), skinEnabled: true, hostDetached: false }, paths.hubSettingsPath);
      if (catService && hubPatch && 'catPetEnabled' in hubPatch) catService.setEnabled(hubCfg.catPetEnabled);
      if (hachimiService && hubPatch && 'hachimiPetEnabled' in hubPatch) hachimiService.setEnabled(hubCfg.hachimiPetEnabled);
      extraPets?.syncEnabledFromPatch(hubPatch, hubCfg);
      await hostController.update(next);
      persistBoundHostProfile({ forceSkinData: next });
      rebuildTrayMenu();
      return {
        ...buildFullSnapshot(),
        hostMemoryResult: { action: 'auto-restore', restoredCount },
      };
    }
    const next = skinSettings.update(clean);
    if ('hiveCustomSkinDir' in clean) {
      mediaServer.setCustomSkinDir(next.hiveCustomSkinDir || '');
    }
    if ('hiveStartupVideoPath' in clean) {
      mediaServer.setStartupVideoPath(next.hiveStartupVideoPath || '');
    }
    if ('hiveAutoAvoidCatOverlap' in clean) {
      catService?.setHostDomDockState?.({
        active: Boolean(hostController?.status?.domDockActive),
        rect: hostController?.status?.domDockRect || null,
        autoAvoid: Boolean(next.hiveAutoAvoidCatOverlap),
      });
    }
    if ('enabled' in clean) {
      hubCfg = updateHubConfig(
        next.enabled ? { skinEnabled: true, hostDetached: false } : { skinEnabled: false },
        paths.hubSettingsPath
      );
    }
    persistBoundHostProfile({ forceSkinData: next });
    await hostController.update(next);
    mediaServer.broadcastSse('skin-updated', { ts: Date.now() });
    rebuildTrayMenu();
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:skin-import-path', async (e, rawPath) => (trustedHub(e) ? addWallpapers(rawPath) : null));
  ipcMain.handle('tools:skin-pick-files', async (e) => {
    if (!trustedHub(e)) return null;
    const out = await dialog.showOpenDialog(hubWin, {
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: '图片与视频壁纸', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'mp4', 'webm', 'mov', 'm4v'] },
        { name: '动态/静态图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'] },
        { name: '视频壁纸', extensions: ['mp4', 'webm', 'mov', 'm4v'] },
      ],
    });
    return out.canceled || !out.filePaths.length
      ? { ...buildFullSnapshot(), importResult: { added: [], skipped: [] } }
      : addWallpapers(out.filePaths);
  });
  ipcMain.handle('tools:skin-pick-folder', async (e) => {
    if (!trustedHub(e)) return null;
    const out = await dialog.showOpenDialog(hubWin, { properties: ['openDirectory'] });
    return out.canceled || !out.filePaths.length
      ? { ...buildFullSnapshot(), importResult: { added: [], skipped: [] } }
      : addWallpapers(out.filePaths);
  });
  registerWallpaperCropIpc({
    ipcMain,
    dialog,
    paths,
    trustedHub,
    getHubWin: () => hubWin,
    detectMediaMime,
    detectImageMime,
    addWallpapers,
    skinSettings,
    hostController,
    buildFullSnapshot,
  });
  extraPets = createExtraPetsCoordinator({ ipcMain, safeStorage, clipboard, dialog, shell, paths, version: app.getVersion(), trustedHub, updateHubConfig, skinSettings, mediaServer, telemetryAggregator, contextMonitor, getHostController: () => hostController, getHubCfg: () => hubCfg, setHubCfg: (n) => { hubCfg = n; }, getHubWin: () => hubWin, getHiveMonitor: () => hiveActivityMonitor, openHub, persistBoundHostProfile, rebuildTrayMenu, pushHubState, buildFullSnapshot });
  registerUpstreamFeaturesIpc({ ipcMain, trustedHub, paths, updateHubConfig, getHubCfg: () => hubCfg, setHubCfg: (n) => { hubCfg = n; }, getCatService: () => catService, getHachimiService: () => hachimiService, getPhysicsPetService: () => extraPets?.getPhysicsPetService?.(), getHakimi3DService: () => extraPets?.getHakimi3DService?.(), getSkinSettings: () => skinSettings, getHostController: () => hostController, getLoader: () => loader, detectMediaMime, detectImageMime, pushHubState, buildFullSnapshot, rebuildTrayMenu });
  ipcMain.handle('tools:skin-remove-wallpaper', async (e, id) => {
    if (!trustedHub(e)) return null;
    const cur = skinSettings.getAll();
    const customWallpapers = (cur.customWallpapers || []).filter((p) => p !== id);
    const activeWallpaper = cur.activeWallpaper === id ? (customWallpapers[0] || 'builtin') : cur.activeWallpaper;
    const next = skinSettings.update({ customWallpapers, activeWallpaper });
    await hostController.update(next);
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:skin-step-wallpaper', async (e, dir) => {
    if (!trustedHub(e)) return null;
    const cur = skinSettings.getAll();
    const nextId = loader.nextWallpaper(cur, Number(dir) < 0 ? -1 : 1);
    const next = skinSettings.update({ activeWallpaper: nextId });
    await hostController.update(next);
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:skin-pick-font', async (e) => {
    if (!trustedHub(e)) return null;
    const out = await dialog.showOpenDialog(hubWin, {
      properties: ['openFile'],
      filters: [{ name: '字体文件 (TTF/OTF/WOFF2/WOFF)', extensions: ['ttf', 'otf', 'woff2', 'woff'] }],
    });
    if (out.canceled || !out.filePaths.length) {
      return { ...buildFullSnapshot(), fontImportError: null };
    }
    const info = inspectFontFile(out.filePaths[0]);
    if (!info.ok) {
      return { ...buildFullSnapshot(), fontImportError: info.reason || '无效字体文件' };
    }
    const next = skinSettings.update({
      fontEnabled: true,
      fontPreset: 'custom-file',
      fontCustomFile: info.path,
    });
    await hostController.update(next);
    rebuildTrayMenu();
    return { ...buildFullSnapshot(), fontImportError: null };
  });
  ipcMain.handle('tools:skin-refresh', async (e) => {
    if (!trustedHub(e)) return null;
    await hostController.tick();
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:theme-pick-file', async (e) => {
    if (!trustedHub(e)) return null;
    const out = await dialog.showOpenDialog(hubWin, {
      properties: ['openFile'],
      filters: [{ name: 'CSS 主题文件', extensions: ['css'] }],
    });
    if (out.canceled || !out.filePaths.length) {
      return { ...buildFullSnapshot(), cssThemeResult: { ok: false, canceled: true } };
    }
    return importCssThemeFromPath(out.filePaths[0]);
  });
  ipcMain.handle('tools:theme-pick-folder', async (e) => {
    if (!trustedHub(e)) return null;
    const out = await dialog.showOpenDialog(hubWin, { properties: ['openDirectory'] });
    if (out.canceled || !out.filePaths.length) {
      return { ...buildFullSnapshot(), cssThemeResult: { ok: false, canceled: true } };
    }
    return importCssThemeFromPath(out.filePaths[0]);
  });
  ipcMain.handle('tools:theme-import-path', async (e, rawPath) => (trustedHub(e) ? importCssThemeFromPath(rawPath) : null));
  ipcMain.handle('tools:theme-toggle', async (e, id, enable) => (trustedHub(e) ? toggleCssThemeById(id, enable) : null));
  ipcMain.handle('tools:theme-remove', async (e, id) => {
    if (!trustedHub(e)) return null;
    const res = cssThemeManager.removeUserTheme(id);
    if (res.ok) {
      cachedCssThemesList = null;
      const cur = skinSettings.getAll();
      if (cur.activeCssThemes.includes(id)) {
        const next = skinSettings.update({ activeCssThemes: cur.activeCssThemes.filter((x) => x !== id) });
        await hostController.update(next);
      }
      rebuildTrayMenu();
    }
    return { ...buildFullSnapshot(), cssThemeResult: res };
  });
  ipcMain.handle('tools:theme-open-dir', (e) => {
    if (!trustedHub(e)) return false;
    shell.openPath(paths.themesDir);
    return true;
  });

  ipcMain.handle('tools:widget-set-slot', async (e, slotId, packId) => {
    if (!trustedHub(e)) return null;
    const slotKey = String(slotId || '').trim().toLowerCase();
    if (!ALLOWED_WIDGET_SLOTS.has(slotKey)) return buildFullSnapshot();
    const cur = skinSettings.getAll();
    const nextPack = typeof packId === 'string' && packId.trim() ? packId.trim().toLowerCase() : 'native';
    const next = skinSettings.update({
      widgetSlots: { ...(cur.widgetSlots || NATIVE_WIDGET_SLOTS), [slotKey]: nextPack },
    });
    await hostController.update(next);
    mediaServer.broadcastSse('skin-updated', { slotId: slotKey, packId: nextPack });
    rebuildTrayMenu();
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:widget-reset-all', async (e) => {
    if (!trustedHub(e)) return null;
    const next = skinSettings.update({
      widgetSlots: { ...NATIVE_WIDGET_SLOTS },
      activeThemePackId: '',
    });
    await hostController.update(next);
    mediaServer.broadcastSse('skin-updated', { resetAll: true });
    rebuildTrayMenu();
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:widget-import-code', async (e, rawText) => {
    if (!trustedHub(e)) return null;
    const input = String(rawText || '').trim();
    if (/(?:GWIDGET1|AGYW1):/.test(input)) {
      const dec = decodeWidgetShareCode(input);
      if (!dec.ok) {
        return { ...buildFullSnapshot(), widgetImportResult: { ok: false, kind: 'widget', error: dec.error } };
      }
      const installed = widgetPackManager.installPack(dec.pack);
      if (!installed.ok) {
        return { ...buildFullSnapshot(), widgetImportResult: { ok: false, kind: 'widget', error: installed.error } };
      }
      cachedWidgetRegistry = null;
      const cur = skinSettings.getAll();
      const next = skinSettings.update({
        widgetSlots: { ...(cur.widgetSlots || NATIVE_WIDGET_SLOTS), [installed.pack.slot]: installed.pack.id },
      });
      await hostController.update(next);
      mediaServer.broadcastSse('skin-updated', { importedWidget: installed.pack.id });
      rebuildTrayMenu();
      return {
        ...buildFullSnapshot(),
        widgetImportResult: { ok: true, kind: 'widget', pack: installed.pack, warnings: [...(dec.warnings || []), ...(installed.warnings || [])] },
      };
    }
    if (/(?:AGY1|GHIVE1):/.test(input)) {
      const dec = decodeThemeShareCode(input);
      if (!dec.ok) {
        return { ...buildFullSnapshot(), widgetImportResult: { ok: false, kind: 'theme', error: dec.error } };
      }
      const installed = themePackManager.installPack(dec.pack);
      if (!installed.ok) {
        return { ...buildFullSnapshot(), widgetImportResult: { ok: false, kind: 'theme', error: installed.error } };
      }
      cachedThemePackRegistry = null;
      const next = skinSettings.update({ activeThemePackId: installed.pack.id });
      await hostController.update(next);
      mediaServer.broadcastSse('skin-updated', { importedTheme: installed.pack.id });
      rebuildTrayMenu();
      return {
        ...buildFullSnapshot(),
        widgetImportResult: { ok: true, kind: 'theme', pack: installed.pack, warnings: [...(dec.warnings || []), ...(installed.warnings || [])] },
      };
    }
    return {
      ...buildFullSnapshot(),
      widgetImportResult: { ok: false, error: '未识别到有效口令（支持 GWIDGET1: / AGYW1: 控件口令或 AGY1: / GHIVE1: 主题口令）' },
    };
  });

  ipcMain.handle('tools:widget-export-code', async (e, slotId) => {
    if (!trustedHub(e)) return null;
    const slotKey = String(slotId || '').trim().toLowerCase();
    if (!ALLOWED_WIDGET_SLOTS.has(slotKey)) {
      return { ok: false, error: '无效槽位 ID' };
    }
    const cur = skinSettings.getAll();
    const activeId = cur.widgetSlots?.[slotKey] || 'native';
    if (!activeId || activeId === 'native') {
      return { ok: false, error: '当前槽位为原生状态，请先选择非原生控件后再导出' };
    }
    const pack = widgetPackManager.getPackById(activeId);
    if (!pack) {
      return { ok: false, error: `找不到控件包：${activeId}` };
    }
    const res = encodeWidgetShareCode(pack);
    if (res.ok && res.shareCode) {
      try { clipboard.writeText(res.shareCode); } catch {}
    }
    return res;
  });

  ipcMain.handle('tools:widget-uninstall', async (e, packId) => {
    if (!trustedHub(e)) return null;
    const res = widgetPackManager.uninstallPack(packId);
    if (res.ok) {
      cachedWidgetRegistry = null;
      const cur = skinSettings.getAll();
      const slots = { ...(cur.widgetSlots || NATIVE_WIDGET_SLOTS) };
      let changed = false;
      for (const [k, v] of Object.entries(slots)) {
        if (v === res.id) {
          slots[k] = 'native';
          changed = true;
        }
      }
      if (changed) {
        const next = skinSettings.update({ widgetSlots: slots });
        await hostController.update(next);
        mediaServer.broadcastSse('skin-updated', { uninstalledWidget: res.id });
        rebuildTrayMenu();
      }
    }
    return { ...buildFullSnapshot(), widgetUninstallResult: res };
  });

  ipcMain.handle('tools:hive-pick-skin-dir', async (e) => {
    if (!trustedHub(e)) return null;
    const out = await dialog.showOpenDialog(hubWin, { properties: ['openDirectory'] });
    if (out.canceled || !out.filePaths.length) {
      return { ...buildFullSnapshot(), hiveSkinDirResult: { ok: false, canceled: true } };
    }
    const check = validateCustomSkinDir(out.filePaths[0]);
    if (!check.ok) {
      return { ...buildFullSnapshot(), hiveSkinDirResult: check };
    }
    const next = skinSettings.update({
      hiveCharacterSkin: 'custom',
      hiveCustomSkinDir: check.path,
    });
    mediaServer.setCustomSkinDir(check.path);
    await hostController.update(next);
    mediaServer.broadcastSse('skin-updated', { customSkinDir: check.path });
    pushHubState(true);
    return { ...buildFullSnapshot(), hiveSkinDirResult: check };
  });

  ipcMain.handle('tools:hive-reset-dock', async (e) => {
    if (!trustedHub(e)) return null;
    const next = skinSettings.update({ hiveDockPosition: null, hiveDockLocked: false });
    await hostController.update(next);
    mediaServer.broadcastSse('skin-updated', { dockReset: true });
    pushHubState(true);
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:hive-trigger-egg', async (e, eggId) => {
    if (!trustedHub(e)) return null;
    const id = String(eggId || '').trim();
    if (!ALLOWED_EASTER_EGG_IDS.has(id)) return { ...buildFullSnapshot(), eggTriggered: false };
    const triggeredOnHost = await hostController.triggerHiveEgg(id);
    const cur = skinSettings.getAll();
    const set = new Set(cur.hiveUnlockedEggs || []);
    const isNew = !set.has(id);
    set.add(id);
    const next = skinSettings.update({ hiveUnlockedEggs: Array.from(set) });
    if (isNew) {
      const drop = stardustRpg.award('egg-unlock');
      if (drop?.ok) emitStardustDropNotice(drop);
    }
    await hostController.update(next);
    pushHubState(true);
    return { ...buildFullSnapshot(), eggTriggered: true, triggeredOnHost };
  });

  ipcMain.handle('tools:hive-apply-companion-preset', async (e, mode = 'enable-all') => {
    if (!trustedHub(e)) return null;
    const cur = skinSettings.getAll();
    const slots = { ...(cur.widgetSlots || NATIVE_WIDGET_SLOTS) };
    if (mode === 'native') {
      for (const k of ['composer-dock', 'inline-cat', 'corner-watermark', 'home-stage', 'ask-stage', 'voice-pack']) {
        slots[k] = 'native';
      }
    } else {
      slots['composer-dock'] = slots['composer-dock'] === 'native' ? 'official-dock-classic' : slots['composer-dock'];
      slots['inline-cat'] = slots['inline-cat'] === 'native' ? 'official-ic-sprite-badge' : slots['inline-cat'];
      slots['corner-watermark'] = mode === 'heroic' ? 'official-wm-heroic-live' : (slots['corner-watermark'] === 'native' ? 'official-wm-crest-sprite' : slots['corner-watermark']);
      slots['home-stage'] = slots['home-stage'] === 'native' ? 'official-hs-five-cats' : slots['home-stage'];
      slots['ask-stage'] = slots['ask-stage'] === 'native' ? 'official-as-ponder-stage' : slots['ask-stage'];
      slots['voice-pack'] = slots['voice-pack'] === 'native' ? 'official-vp-full-cast' : slots['voice-pack'];
    }
    const next = skinSettings.update({ widgetSlots: slots });
    await hostController.update(next);
    mediaServer.broadcastSse('skin-updated', { companionPreset: mode });
    rebuildTrayMenu();
    pushHubState(true);
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:telemetry-overview', async (e, opts = {}) => {
    if (!trustedHub(e)) return null;
    const overview = telemetryAggregator.getOverview({
      forceRefresh: Boolean(opts?.forceRefresh),
      conversationId: contextMonitor.snapshot?.conversationId || '',
    });
    return { ...buildFullSnapshot(), telemetry: overview };
  });

  ipcMain.handle('tools:telemetry-toggle-deck', async (e, open) => {
    if (!trustedHub(e)) return null;
    const cur = skinSettings.getAll();
    const slots = { ...(cur.widgetSlots || NATIVE_WIDGET_SLOTS) };
    if (!slots['telemetry-deck'] || slots['telemetry-deck'] === 'native') {
      slots['telemetry-deck'] = 'official-td-holo-cone';
      const next = skinSettings.update({ widgetSlots: slots });
      await hostController.update(next);
    }
    const deckRes = await hostController.toggleHostTelemetryDeck(open);
    pushHubState(true);
    return { ...buildFullSnapshot(), deckRes };
  });

  ipcMain.handle('tools:hive-pick-startup-video', async (e) => {
    if (!trustedHub(e)) return null;
    const out = await dialog.showOpenDialog(hubWin, {
      properties: ['openFile'],
      title: '选择自定义开屏动画视频 (MP4/WEBM/MOV)',
      filters: [{ name: '视频文件', extensions: ['mp4', 'webm', 'mov', 'm4v'] }],
    });
    if (out.canceled || !out.filePaths?.length) {
      return { ...buildFullSnapshot(), startupVideoResult: { ok: false, canceled: true } };
    }
    const check = mediaServer.setStartupVideoPath(out.filePaths[0]);
    if (!check.ok) {
      return { ...buildFullSnapshot(), startupVideoResult: check };
    }
    const next = skinSettings.update({
      hiveStartupVideoPath: check.path,
      hiveStartupStyle: 'custom-video',
      hiveStartupEnabled: true,
    });
    await hostController.update(next);
    mediaServer.broadcastSse('skin-updated', { startupVideoPath: check.path });
    pushHubState(true);
    return { ...buildFullSnapshot(), startupVideoResult: check };
  });

  ipcMain.handle('tools:hive-replay-startup', async (e, style) => {
    if (!trustedHub(e)) return null;
    const cur = skinSettings.getAll();
    if (!cur.hiveStartupEnabled) {
      const next = skinSettings.update({ hiveStartupEnabled: true });
      await hostController.update(next);
    }
    const replayRes = await hostController.replayHiveStartup(style || cur.hiveStartupStyle || 'starlight-sketch');
    pushHubState(true);
    return { ...buildFullSnapshot(), startupReplayRes: replayRes };
  });

  ipcMain.handle('tools:hive-apply-epoch3-preset', async (e, mode = 'enable-controls') => {
    if (!trustedHub(e)) return null;
    const cur = skinSettings.getAll();
    const slots = { ...(cur.widgetSlots || NATIVE_WIDGET_SLOTS) };
    const patch = {};
    if (mode === 'native') {
      for (const k of ['model-selector', 'reasoning-control', 'turn-navigator', 'thinking-card', 'home-emblem', 'chrome-controls', 'telemetry-deck', 'startup-stage']) {
        slots[k] = 'native';
      }
      patch.hivePrivacyMode = false;
      patch.hiveLightCrystalMode = 'off';
      patch.hiveStartupEnabled = false;
    } else if (mode === 'enable-holo') {
      slots['telemetry-deck'] = slots['telemetry-deck'] === 'native' ? 'official-td-holo-cone' : slots['telemetry-deck'];
      slots['model-selector'] = slots['model-selector'] === 'native' ? 'official-ms-constellation-tree' : slots['model-selector'];
      slots['reasoning-control'] = slots['reasoning-control'] === 'native' ? 'official-rc-constellation' : slots['reasoning-control'];
      slots['turn-navigator'] = slots['turn-navigator'] === 'native' ? 'official-nav-prism-capsule' : slots['turn-navigator'];
      slots['thinking-card'] = slots['thinking-card'] === 'native' ? 'official-tc-astral-ribbon' : slots['thinking-card'];
      slots['home-emblem'] = slots['home-emblem'] === 'native' ? 'official-he-cat-crystal' : slots['home-emblem'];
      slots['chrome-controls'] = slots['chrome-controls'] === 'native' ? 'official-cc-micro-crystal' : slots['chrome-controls'];
    } else {
      slots['model-selector'] = slots['model-selector'] === 'native' ? 'official-ms-constellation-tree' : slots['model-selector'];
      slots['reasoning-control'] = slots['reasoning-control'] === 'native' ? 'official-rc-constellation' : slots['reasoning-control'];
      slots['turn-navigator'] = slots['turn-navigator'] === 'native' ? 'official-nav-prism-capsule' : slots['turn-navigator'];
      slots['thinking-card'] = slots['thinking-card'] === 'native' ? 'official-tc-astral-ribbon' : slots['thinking-card'];
      slots['home-emblem'] = slots['home-emblem'] === 'native' ? 'official-he-cat-crystal' : slots['home-emblem'];
    }
    patch.widgetSlots = slots;
    const next = skinSettings.update(patch);
    await hostController.update(next);
    mediaServer.broadcastSse('skin-updated', { epoch3Preset: mode });
    rebuildTrayMenu();
    pushHubState(true);
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:prompt-save', async (e, card) => {
    if (!trustedHub(e)) return null;
    const res = promptVault.upsert(card || {});
    if (res.ok) await hostController.update(skinSettings.getAll());
    rebuildTrayMenu();
    return { ...buildFullSnapshot(), promptResult: res };
  });
  ipcMain.handle('tools:prompt-delete', async (e, id) => {
    if (!trustedHub(e)) return null;
    const res = promptVault.remove(id);
    if (res.ok) await hostController.update(skinSettings.getAll());
    rebuildTrayMenu();
    return { ...buildFullSnapshot(), promptResult: res };
  });
  ipcMain.handle('tools:prompt-reset', async (e) => {
    if (!trustedHub(e)) return null;
    const res = promptVault.resetDefaults();
    await hostController.update(skinSettings.getAll());
    rebuildTrayMenu();
    return { ...buildFullSnapshot(), promptResult: res };
  });
  ipcMain.handle('tools:prompt-insert', async (e, content, mode = 'check') => {
    if (!trustedHub(e)) return null;
    return safeInsertPromptToHost(content, { mode: mode || 'check', fallbackToClipboard: false, title: '提示词卡片' });
  });
  ipcMain.handle('tools:prompt-fuse', async (e, ids, insertNow, mode = 'check') => {
    if (!trustedHub(e)) return null;
    const idList = Array.isArray(ids) ? ids : [];
    const all = promptVault.list();
    const picked = idList.map((id) => all.find((c) => c.id === id)).filter(Boolean);
    const fused = fusePromptCards(picked);
    if (!fused.ok) return { ok: false, error: fused.error, state: buildFullSnapshot() };
    let insertRes = null;
    if (insertNow !== false) {
      insertRes = await safeInsertPromptToHost(fused.fusedPrompt, { mode: mode || 'check', fallbackToClipboard: false, title: fused.comboRank });
      if (insertRes?.conflict) {
        return { ok: false, conflict: true, fused, insertRes, state: buildFullSnapshot() };
      }
    }
    const drop = stardustRpg.award('prompt-fusion');
    if (drop.ok) emitStardustDropNotice(drop);
    pushHubState(true);
    return { ok: true, fused, insertRes, state: buildFullSnapshot() };
  });
  ipcMain.handle('tools:copy-text', (e, txt) => {
    if (!trustedHub(e)) return false;
    try {
      clipboard.writeText(String(txt || ''));
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('tools:export-conversation', async (e, opts) => (trustedHub(e) ? exportConversationWithDialog(opts || {}) : null));

  ipcMain.handle('tools:labs-save', async (e, partial) => {
    if (!trustedHub(e)) return null;
    cyberLabs.update(partial || {});
    persistBoundHostProfile({ forceLabsData: cyberLabs.getAll() });
    await syncSpatialServices();
    await hostController?.update(skinSettings.getAll());
    rebuildTrayMenu();
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:labs-code-galaxy', async (e, enabled, confirmed) => {
    if (!trustedHub(e)) return null;
    const res = cyberLabs.setCodeGalaxy(Boolean(enabled), { confirmed: Boolean(confirmed) });
    await syncSpatialServices();
    rebuildTrayMenu();
    return { ...buildFullSnapshot(), galaxyGateResult: res };
  });
  ipcMain.handle('tools:labs-pet-stunt', async (e, stunt) => {
    if (!trustedHub(e)) return null;
    const out = await executePetStunt(String(stunt || 'toss-ball'));
    return { ...buildFullSnapshot(), stuntResult: out };
  });
  ipcMain.handle('tools:labs-trigger-effect', async (e, effectName) => {
    if (!trustedHub(e)) return null;
    if (!cyberLabs.get('shaderEnabled')) {
      cyberLabs.update({ shaderEnabled: true });
      await hostController?.update(skinSettings.getAll());
      rebuildTrayMenu();
    }
    const res = await hostController?.triggerHostEffect(effectName || 'blackhole');
    return { ok: Boolean(res?.ok), result: res, state: buildFullSnapshot() };
  });
  ipcMain.handle('tools:rts-pick-workspace', async (e) => {
    if (!trustedHub(e)) return null;
    const out = await dialog.showOpenDialog(hubWin, { properties: ['openDirectory'] });
    if (!out.canceled && out.filePaths.length && pixelRtsService?.setWorkspace) {
      pixelRtsService.setWorkspace(out.filePaths[0]);
      selectedRtsDistrict = '';
      pushHubState(true);
    }
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:rts-rescan', (e) => {
    if (!trustedHub(e)) return null;
    cachedDefaultRtsGraph = null;
    pixelRtsService?.rescan?.();
    pushHubState(true);
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:rts-dispatch', async (e, payload = {}) => {
    if (!trustedHub(e)) return null;
    const built = buildRtsTacticalPrompt({
      districtId: payload.districtId,
      missionId: payload.missionId,
      squad: payload.squad || ['星际指挥部特遣队'],
    });
    if (!built.ok) return { ok: false, error: built.error, state: buildFullSnapshot() };
    selectedRtsDistrict = String(payload.districtId || '');
    const mode = ['check', 'append', 'replace'].includes(payload.mode) ? payload.mode : 'check';
    const delivery = await safeInsertPromptToHost(built.prompt, {
      mode,
      fallbackToClipboard: false,
      title: `🪐 ${built.districtId} · ${built.missionLabel}`,
    });
    if (delivery?.ok && delivery.method === 'host') {
      const drop = stardustRpg.award('prompt-fusion');
      if (drop.ok) emitStardustDropNotice(drop);
      pushHubState(true);
    }
    return {
      ok: Boolean(delivery?.ok),
      conflict: Boolean(delivery?.conflict),
      disconnected: Boolean(delivery?.disconnected),
      existingPreview: delivery?.existingPreview || '',
      existingLength: delivery?.existingLength || 0,
      error: delivery?.error || null,
      built,
      delivery,
      state: buildFullSnapshot(),
    };
  });
  ipcMain.handle('tools:rpg-roll-gacha', (e) => {
    if (!trustedHub(e)) return null;
    const res = stardustRpg.rollGacha();
    if (res.ok) {
      catService?.setCosmetics(res.snapshot.equippedDetails);
      catService?.showComicBubble?.({
        title: `🎰 祈愿出货 [${res.item.rarity}]`,
        line: res.isDuplicate ? `${res.item.glyph} ${res.item.name} · 自动转化 +${res.refunded}✦` : `🎉 解锁并收获 ${res.item.glyph} ${res.item.name}！`,
        expression: 'proud',
      });
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), gachaResult: res };
  });
  ipcMain.handle('tools:rpg-daily-fortune', (e) => {
    if (!trustedHub(e)) return null;
    const res = stardustRpg.drawDailyFortune();
    if (res?.ok && res.fortune) {
      catService?.showComicBubble?.({
        title: res.alreadyClaimed ? `🌸 今日星语 · ${res.fortune.rank}` : `🌸 星语签到 +${res.gained}✦ · ${res.fortune.rank}`,
        line: `${res.fortune.headline}：${res.fortune.advice}`,
        expression: 'proud',
      });
      if (!res.alreadyClaimed) {
        notifyHachimiBubble(`星语签文：${res.fortune.headline} (+${res.gained}✦) ✨`, 'happy', 'hop');
      }
      hostController?.showHostFortune?.(res).catch(() => {});
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), fortuneResult: res };
  });
  ipcMain.handle('tools:rpg-equip', (e, slot, itemId) => {
    if (!trustedHub(e)) return null;
    const res = stardustRpg.equipItem(slot, itemId || null);
    if (res.ok) {
      catService?.setCosmetics(res.snapshot.equippedDetails);
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), equipResult: res };
  });

  ipcMain.handle('tools:cat-toggle', (e, nextVal) => {
    if (!trustedHub(e)) return null;
    hubCfg = updateHubConfig({ catPetEnabled: Boolean(nextVal) }, paths.hubSettingsPath);
    catService.setEnabled(hubCfg.catPetEnabled);
    persistBoundHostProfile({ forceHubData: hubCfg });
    rebuildTrayMenu();
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:cat-save', (e, partial) => {
    if (!trustedHub(e)) return null;
    catService.apply(partial);
    rebuildTrayMenu();
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:cat-command', (e, cmd) => {
    if (!trustedHub(e)) return null;
    if (cmd === 'dock-left') catService.dock('left');
    else if (cmd === 'dock-right') catService.dock('right');
    else if (cmd === 'dock-composer') catService.dock('composer');
    else if (cmd === 'undock') catService.undock();
    else if (cmd === 'reset') catService.reset();
    else if (cmd === 'preview-reaction') catService.previewReaction();
    else if (cmd === 'quota-refresh') catService.openNativeQuota();
    else if (cmd === 'refresh') catService.refresh();
    else if (cmd === 'open-context') catService.openContextPage();
    else if (cmd === 'open-status') catService.openStatusPage();
    if (['dock-left', 'dock-right', 'dock-composer', 'undock', 'reset'].includes(cmd)) rebuildTrayMenu();
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:hachimi-toggle', (e, nextVal) => {
    if (!trustedHub(e)) return null;
    hubCfg = updateHubConfig({ hachimiPetEnabled: Boolean(nextVal) }, paths.hubSettingsPath);
    hachimiService.setEnabled(hubCfg.hachimiPetEnabled);
    persistBoundHostProfile({ forceHubData: hubCfg });
    rebuildTrayMenu();
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:hachimi-save', (e, partial) => {
    if (!trustedHub(e)) return null;
    if (partial && 'clickThroughLocked' in partial) {
      hachimiService.setClickThroughLocked(Boolean(partial.clickThroughLocked));
    }
    if (partial && 'shellMode' in partial) {
      const nextMode = partial.shellMode === 'webview2' ? 'webview2' : 'electron';
      hubCfg = updateHubConfig({ hachimiShellMode: nextMode }, paths.hubSettingsPath);
      hachimiService.setShellMode(nextMode);
    }
    const allowedKeys = new Set([
      'scheme',
      'outfit',
      'roam',
      'scale',
      'hudScale',
      'hudGap',
      'opacity',
      'soundOn',
      'autoSchemeByModel',
      'safetyGateEnabled',
      'interceptRiskyOnly',
      'interceptAllCommands',
    ]);
    const clean = Object.fromEntries(
      Object.entries(partial || {}).filter(([k]) => allowedKeys.has(k))
    );
    if ('safetyGateEnabled' in clean && !('interceptRiskyOnly' in clean) && !('interceptAllCommands' in clean)) {
      const hsCur = hachimiService.getState()?.settings || {};
      if (clean.safetyGateEnabled && !hsCur.interceptRiskyOnly && !hsCur.interceptAllCommands) {
        clean.interceptRiskyOnly = true;
      }
    }
    if (Object.keys(clean).length) hachimiService.updateSettings(clean);
    rebuildTrayMenu();
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:hachimi-command', (e, cmd) => {
    if (!trustedHub(e)) return null;
    const type = typeof cmd === 'string' ? cmd : (cmd && typeof cmd === 'object' ? cmd.type : '');
    if (type === 'resetPosition' || type === 'openStats' || type === 'openHudSettings') hachimiService.sendCommand(type);
    else if (type === 'spawnTestSubagent') hachimiService.spawnTestSubagent();
    else if (type === 'clearSubagents') hachimiService.clearSubagents();
    else if (type === 'reloadOverlay') hachimiService.reloadOverlay();
    else if (type === 'previewNotify' && cmd && typeof cmd === 'object') {
      hachimiService.previewNotify({
        expression: typeof cmd.expression === 'string' ? cmd.expression : 'happy',
        motion: typeof cmd.motion === 'string' ? cmd.motion : 'wave',
        message: typeof cmd.message === 'string' ? cmd.message : '主人，哈基米动作预览中喵~',
      });
    }
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:copy-compact', (e, customText) => {
    if (!trustedHub(e)) return false;
    try {
      const txt =
        typeof customText === 'string' && customText.trim()
          ? customText.trim()
          : buildHighFidelityCompactPrompt({ customTemplate: catService?.getSnapshot()?.settings?.compactPromptTemplate });
      clipboard.writeText(txt);
      const drop = stardustRpg.award('compact');
      if (drop.ok) emitStardustDropNotice(drop);
      hiveAchievementStore.recordEvent('workflowActions', 1);
      cyberBus.triggerCompactSingularity({ source: 'copy-compact' });
      if (cyberLabs.get('shaderEnabled')) {
        hostController?.triggerHostEffect('blackhole').catch(() => {});
      }
      pushHubState(true);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('tools:sync-plugin', (e) => {
    if (!trustedHub(e)) return null;
    try {
      const src = path.join(ROOT, 'Antigravity-Hachimi-Pet', 'plugin');
      const result = syncHachimiPlugin({ sourceDir: src, suiteRoot: ROOT });
      return { ok: true, result, state: buildFullSnapshot() };
    } catch (err) {
      return { ok: false, error: err?.message || '同步失败', state: buildFullSnapshot() };
    }
  });

  const hostAssetBridge = createHostAssetBridge({
    mediaServer,
    skinSettings,
    getHubWin: () => hubWin,
    getHostController: () => hostController,
    getCatService: () => catService,
    getHachimiService: () => hachimiService,
    getHiveActivity: () => hiveActivityMonitor.snapshot,
    openHub,
    pushHubState,
  });

  const {
    executeForkChat,
    applyWorkspacePresetFlow,
    restoreWorkspacePresetFlow,
  } = registerEnhanceAndMobileIpc({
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
    getHubWin: () => hubWin,
    getHubCfg: () => hubCfg,
    setHubCfg: (next) => { hubCfg = next; },
    getOnboardingFsm: () => onboardingFsm,
    setOnboardingFsm: (next) => { onboardingFsm = next; },
    createHubOnboardingController,
    getHostController: () => hostController,
    getCatService: () => catService,
    getHachimiService: () => hachimiService, getPhysicsPetService: () => extraPets?.getPhysicsPetService?.(), syncExtraPetsFromPatch: (p, c) => extraPets?.syncEnabledFromPatch?.(p, c),
    getLiveToolWatcher: () => liveToolWatcher,
    getCachedEpoch4State: () => cachedEpoch4State,
    getCachedEpoch5State: () => cachedEpoch5State,
    refreshEpoch4Cache,
    refreshEpoch5Cache,
    getCachedWorkspaceGitStatus,
    getCachedCssThemes,
    syncSpatialServices,
    persistBoundHostProfile,
    emitStardustDropNotice,
    rebuildTrayMenu,
    onHeadpatVoice: (role) => hostAssetBridge.playHeadpatVoiceFallback(role, Number(skinSettings.get('hiveVoiceVolume') ?? 75) / 100),
    pushHubState,
    buildFullSnapshot,
  });

  ipcMain.handle('tools:host-detach', async (e) => (trustedHub(e) ? detachHostWithMemory() : null));
  ipcMain.handle('tools:host-restore', async (e) => (trustedHub(e) ? restoreHostFromMemory({ forceSkinEnabled: false }) : null));

  ipcMain.handle('tools:system-action', async (e, action) => {
    if (!trustedHub(e)) return false;
    if (action === 'connect') {
      const remembered = getRememberedHostProfile();
      if (hubCfg.hostDetached && remembered && hasActiveHostFeatures(remembered)) {
        await restoreHostFromMemory({ forceSkinEnabled: false });
        pushHubState(true);
      }
      if (process.platform === 'linux') {
        return await connectLinuxHost();
      }
      return launchStartupManager(['--connect']);
    }
    if (action === 'startup') {
      if (process.platform === 'linux') {
        return await configureLinuxAutostart();
      }
      return launchStartupManager([]);
    }
    if (action === 'open-data-dir') { shell.openPath(paths.rootDir); return true; }
    if (action === 'quit') { quitting = true; app.quit(); return true; }
    return false;
  });

  app.on('second-instance', (_event, args) => {
    if (args.includes('--quit')) {
      quitting = true;
      app.quit();
      return;
    }
    if (args.includes('--enable') || args.includes('--disable')) {
      const next = skinSettings.update({ enabled: args.includes('--enable') });
      hostController?.update(next);
    }
    if (!args.includes('--background')) openHub();
  });

  app.whenReady().then(async () => {
    try {
      await mediaServer.start();
    } catch (err) {
      console.warn('[Antigravity-tools] Media server failed:', err?.message || err);
    }

    hostController = new HostController(
      loader,
      (status) => {
        if (status && 'composerRect' in status) {
          catService?.setHostComposerRect?.(status.composerRect || null);
        }
        if (status && ('domDockActive' in status || 'domDockRect' in status)) {
          catService?.setHostDomDockState?.({
            active: Boolean(status.domDockActive),
            rect: status.domDockRect || null,
            autoAvoid: Boolean(skinSettings.get('hiveAutoAvoidCatOverlap')),
          });
        }
        if (status && status.connected) {
          scheduledTaskManager.tick().catch(() => {});
        }
        pushHubState();
      },
      {
        mediaServer,
        hint: () => hostGuard.hint,
        getPromptCards: () => promptVault.list(),
        getForkTreeSummaryNodes: () => forkTreeStore.getHostSummaryNodes(30),
        getProWorkbenchContext: () => {
          const gitSt = getCachedWorkspaceGitStatus();
          const ftSnap = forkTreeStore.getTreeSnapshot();
          const ctxSnap = contextMonitor.snapshot;
          const activePreset = skinSettings.get('activeWorkspacePreset') || hubCfg.activeWorkspacePreset || '';
          return {
            workspaceName: liveToolWatcher?.activeWorkspace ? path.basename(liveToolWatcher.activeWorkspace) : '',
            branchName: gitSt.branchName || '',
            dirtyCount: gitSt.dirtyCount || 0,
            isGitRepo: Boolean(gitSt.isGitRepo),
            contextPercent: ctxSnap?.online && Number.isFinite(Number(ctxSnap?.contextPercent)) ? Number(ctxSnap.contextPercent) : null,
            activeWorkspacePreset: activePreset,
            forkBranchCount: ftSnap.activeCount || 0,
            checkpoints: gitCheckpointStore.getHostSummaryCheckpoints(8),
            promptCards: promptVault.list().slice(0, 12),
          };
        },
        getHiveActivity: () => hiveActivityMonitor.snapshot,
        getByokPublicState: () => byokStore.getPublicState(),
        getLinuxHostPets: () => (isLinuxWaylandOverlay ? hostAssetBridge.buildLinuxHostPetsPayload() : null),
        getCyberLabs: () => ({
          ...cyberLabs.getAll(),
          shaderAlertLevel: contextMonitor.snapshot?.online ? (contextMonitor.snapshot.level || 'normal') : 'normal',
        }),
        onHostAction: (action) => {
          if (hostAssetBridge.handleHostAction(action) || extraPets?.handleHostAction?.(action)) return;
          if (action?.type === 'composer-offset-change') {
            const offsetY = Math.max(0, Math.min(1200, Math.round(Number(action.offsetY) || 0)));
            const next = skinSettings.update({ composerOffsetY: offsetY });
            persistBoundHostProfile({ forceSkinData: next });
            hostController?.syncSilentSettings?.({ composerOffsetY: next.composerOffsetY });
            pushHubState();
            return;
          }
          if (action?.type === 'hive-dock-patch' && action.patch && typeof action.patch === 'object') {
            const patch = {};
            if ('hiveDockLocked' in action.patch) patch.hiveDockLocked = Boolean(action.patch.hiveDockLocked);
            if ('hiveDockSide' in action.patch) patch.hiveDockSide = action.patch.hiveDockSide === 'right' ? 'right' : 'left';
            if ('hiveDockPosition' in action.patch) patch.hiveDockPosition = action.patch.hiveDockPosition || null;
            if (Object.keys(patch).length > 0) {
              const next = skinSettings.update(patch);
              persistBoundHostProfile({ forceSkinData: next });
              hostController.update(next).catch(() => {});
              pushHubState();
            }
            return;
          }
          if (action?.type === 'hive-egg-unlock') {
            const cur = skinSettings.getAll();
            const merged = new Set(cur.hiveUnlockedEggs || []);
            const beforeSize = merged.size;
            if (ALLOWED_EASTER_EGG_IDS.has(action.eggId)) merged.add(action.eggId);
            if (Array.isArray(action.unlocked)) {
              for (const id of action.unlocked) {
                if (ALLOWED_EASTER_EGG_IDS.has(id)) merged.add(id);
              }
            }
            skinSettings.update({ hiveUnlockedEggs: Array.from(merged) });
            if (merged.size > beforeSize) {
              const drop = stardustRpg.award('egg-unlock');
              if (drop?.ok) emitStardustDropNotice(drop);
            }
            pushHubState(true);
            return;
          }
          if (action?.type === 'hive-headpat') {
            hiveAchievementStore.recordHeadpat(action.role || 'neon');
            notifyHachimiBubble('看到你在摸宿主伙伴的小脑袋啦，也顺便摸摸我嘛喵 ✨', 'happy', 'hop');
            pushHubState(true);
            return;
          }
          if (action?.type === 'fork-chat') {
            executeForkChat({
              turns: action.turns,
              turnIndex: action.turnIndex,
              anchorText: action.anchorText,
              strategy: action.strategy,
              useWorktree: action.useWorktree,
              label: action.label,
              title: action.title,
              parentNodeId: action.parentNodeId,
            }).catch(() => {});
            return;
          }
          if (action?.type === 'fork-tree-action' && action.nodeId) {
            const nodeId = String(action.nodeId);
            const node = forkTreeStore.getNode(nodeId);
            if (!node) return;
            if (action.action === 'copy') {
              try { if (node.seedPrompt) clipboard.writeText(node.seedPrompt); } catch {}
              return;
            }
            if (action.action === 'reseed') {
              if (!node.seedPrompt) return;
              Promise.resolve(hostController?.reseedPromptToHost?.(node.seedPrompt))
                .then((res) => {
                  if (!res?.ok) {
                    try { clipboard.writeText(node.seedPrompt); } catch {}
                  }
                })
                .catch(() => {
                  try { clipboard.writeText(node.seedPrompt); } catch {}
                });
              return;
            }
            if (action.action === 'open') {
              if (node.worktreePath && fs.existsSync(node.worktreePath)) {
                shell.openPath(node.worktreePath).catch(() => {});
              }
              return;
            }
            if (action.action === 'cleanup') {
              const cleanRes = forkTreeStore.cleanupWorktree(nodeId, {});
              if (cleanRes?.ok) {
                hostController?.update?.(skinSettings.getAll()).catch(() => {});
                pushHubState(true);
              }
              return;
            }
          }
          if (action?.type === 'enhanced-compact') {
            hiveAchievementStore.recordEvent('workflowActions', 1);
            pushHubState(true);
            return;
          }
          if (action?.type === 'pro-command' && action.command) {
            const cmd = String(action.command);
            const payload = action.payload && typeof action.payload === 'object' ? action.payload : {};
            if (cmd === 'fork-verbatim' || cmd === 'fork-compact' || cmd === 'fork-worktree') {
              const strat = cmd === 'fork-compact' ? 'compact-checkpoint' : (cmd === 'fork-worktree' ? 'worktree' : 'verbatim');
              executeForkChat({ strategy: strat, useWorktree: strat === 'worktree' }).catch(() => {});
              return;
            }
            if (cmd === 'inject-compact') {
              hostController?.injectEnhancedCompactToHost?.({}).then((cr) => {
                if (cr?.ok) hiveAchievementStore.recordEvent('workflowActions', 1);
                pushHubState(true);
              }).catch(() => {});
              return;
            }
            if (cmd === 'create-checkpoint') {
              const gitSt = getCachedWorkspaceGitStatus({ force: true });
              const cpRes = gitCheckpointStore.createCheckpoint({
                repoDir: gitSt.repoRoot || liveToolWatcher?.activeWorkspace || ROOT,
                label: typeof payload.label === 'string' && payload.label ? payload.label : '宿主一键快照',
                conversationId: contextMonitor.snapshot?.conversationId || '',
              });
              if (cpRes?.ok) {
                getCachedWorkspaceGitStatus({ force: true });
                hiveAchievementStore.recordEvent('workflowActions', 1);
                hostController?.update?.(skinSettings.getAll()).catch(() => {});
                pushHubState(true);
              }
              return;
            }
            if (cmd === 'preset-claude-code') {
              applyWorkspacePresetFlow('claude-code-desktop', { switchTrack: true }).catch(() => {});
              return;
            }
            if (cmd === 'open-periodic-picker') {
              hostController?.openHostPeriodicTablePicker?.(true).catch(() => {});
              return;
            }
            if (cmd === 'restore-preset') {
              restoreWorkspacePresetFlow().catch(() => {});
              return;
            }
            if (cmd === 'insert-prompt' && payload.content) {
              safeInsertPromptToHost(payload.content, { mode: 'check', title: payload.title || '快捷提示词' }).catch(() => {});
              return;
            }
            if (cmd === 'open-hub-enhance' || cmd === 'preview-checkpoint-hub') {
              openHub('enhance');
              return;
            }
            if (cmd === 'toggle-fork-drawer') {
              openHub('enhance');
              return;
            }
          }
          if (action?.type === 'hive-slot-change' && ALLOWED_WIDGET_SLOTS.has(action.slotId) && typeof action.packId === 'string') {
            const cur = skinSettings.getAll();
            const slots = { ...(cur.widgetSlots || NATIVE_WIDGET_SLOTS), [action.slotId]: action.packId };
            const next = skinSettings.update({ widgetSlots: slots });
            hostController.update(next).catch(() => {});
            pushHubState(true);
            return;
          }
          if (action?.type === 'hive-privacy-toggle') {
            const next = skinSettings.update({ hivePrivacyMode: Boolean(action.enabled) });
            hostController.update(next).catch(() => {});
            pushHubState(true);
            return;
          }
          if (action?.type === 'hive-open-hub-tab') {
            openHub(action.tab || 'context');
            return;
          }
          if (action?.type === 'hive-telemetry-sync-quota' && action.snapshot) {
            telemetryAggregator?.saveQuotaSnapshot?.(action.snapshot);
            pushHubState(true);
            return;
          }
          if (action?.type === 'export-chat') {
            exportConversationWithDialog({ format: action.format, domTurns: action.turns }).catch(() => {});
          } else if (action?.type === 'open-hub') {
            openHub(action.tab || 'enhance');
          } else if (action?.type === 'daily-fortune') {
            const res = stardustRpg.drawDailyFortune();
            if (res?.ok && res.fortune) {
              catService?.showComicBubble?.({
                title: res.alreadyClaimed ? `🌸 今日星语 · ${res.fortune.rank}` : `🌸 星语签到 +${res.gained}✦ · ${res.fortune.rank}`,
                line: `${res.fortune.headline}：${res.fortune.advice}`,
                expression: 'proud',
              });
              if (!res.alreadyClaimed) {
                notifyHachimiBubble(`星语签文：${res.fortune.headline} (+${res.gained}✦) ✨`, 'happy', 'hop');
              }
              hostController?.showHostFortune?.(res).catch(() => {});
              pushHubState(true);
            }
          } else if (action?.type === 'welcome-card-prompt') {
            safeInsertPromptToHost(action.prompt, {
              mode: 'check',
              fallbackToClipboard: false,
              title: action.title || '欢迎页快捷卡',
            }).then((delivery) => {
              if (delivery?.conflict) {
                catService?.showComicBubble?.({
                  title: '⚠️ 输入框内已有草稿',
                  line: '为保护正在输入的内容，请先清理或使用输入框旁 ✦ 菜单选择追加/替换。',
                  expression: 'proud',
                });
              }
            }).catch(() => {});
          } else if (action?.type === 'cyber-combo') {
            cyberBus.emitHostSignal({ kind: 'combo', count: action.count, source: action.source });
            const drop = stardustRpg.award('combo-50');
            if (drop.ok) {
              emitStardustDropNotice(drop);
              pushHubState(true);
            }
          }
        },
        onRotate: (activeWallpaper) => {
          skinSettings.update({ activeWallpaper });
          pushHubState();
        },
      }
    );
    cssThemeManager.startWatching();

    let lastShaderAlertLevel = 'normal';
    contextMonitor.on('change', () => {
      const snap = contextMonitor.snapshot;
      cyberBus.emitContext(snap);
      extraPets?.feedContext?.(snap);
      const nextAlert = snap?.online ? (snap.level || 'normal') : 'normal';
      if (cyberLabs.get('shaderEnabled') && nextAlert !== lastShaderAlertLevel) {
        lastShaderAlertLevel = nextAlert;
        hostController?.update(skinSettings.getAll()).catch(() => {});
      } else {
        lastShaderAlertLevel = nextAlert;
      }
      if (snap?.compacted) {
        const compSig = `${snap.conversationId || ''}:${snap.contextUsed || 0}`;
        if (compSig !== lastCompactedAwardSig) {
          lastCompactedAwardSig = compSig;
          const drop = stardustRpg.award('compact');
          if (drop.ok) emitStardustDropNotice(drop);
          if (cyberLabs.get('shaderEnabled')) {
            hostController?.triggerHostEffect('blackhole').catch(() => {});
          }
        }
      }
      pushHubState();
    });
    contextMonitor.start();

    catService = createCatWidgetService({
      dataDir: paths.catDir,
      contextMonitor,
      initialCosmetics: stardustRpg.getSnapshot().equippedDetails,
      enabled: hubCfg.catPetEnabled && !process.argv.includes('--no-pets'),
      lowGpuIdle: Boolean(hubCfg.petsLowGpuIdle),
      headlessOverlay: isLinuxWaylandOverlay,
      onOverlayEvent: (kind, payload) => {
        if (!isLinuxWaylandOverlay) return;
        hostController?.pushLinuxPetEvent?.({ target: 'cat', kind, payload }).then((ok) => {
          if (!ok) hostController?.tick?.();
        });
      },
      onOpenSettings: () => openHub('pets'),
      onOpenMenu: () => tray?.popUpContextMenu(),
      onStepComplete: () => {
        const drop = stardustRpg.award('turn-complete', { cacheHitPercent: contextMonitor.snapshot?.cacheHitPercent });
        if (drop.ok) emitStardustDropNotice(drop);
        maybeCreateAutoTurnCheckpoint({
          conversationId: contextMonitor.snapshot?.conversationId || '',
        });
        if (cyberLabs.get('petParkourEnabled')) {
          executePetStunt('turn_done').catch(() => {});
        }
        pushHubState(Boolean(drop?.ok));
      },
      onStateChange: () => {
        pushHubState();
      },
    });
    catService.start();

    hachimiService = createHachimiPetService({
      enabled: hubCfg.hachimiPetEnabled && !process.argv.includes('--no-pets'),
      lowGpuIdle: Boolean(hubCfg.petsLowGpuIdle),
      shellMode: hubCfg.hachimiShellMode,
      headlessOverlay: isLinuxWaylandOverlay,
      onOverlayEvent: (kind, payload) => {
        if (!isLinuxWaylandOverlay) return;
        hostController?.pushLinuxPetEvent?.({ target: 'hachimi', kind, payload }).then((ok) => {
          if (!ok) hostController?.tick?.();
        });
      },
      onStateChange: () => pushHubState(),
      onQuitRequested: () => {
        hubCfg = updateHubConfig({ hachimiPetEnabled: false }, paths.hubSettingsPath);
        pushHubState();
      },
    });
    await hachimiService.start();
    await extraPets?.startAll();

    liveToolWatcher = new LiveToolStreamWatcher({
      defaultWorkspace: ROOT,
      onEvent: (ev) => {
        if (liveToolWatcher?.activeWorkspace) {
          pixelRtsService?.setWorkspace(liveToolWatcher.activeWorkspace);
          codeGalaxyService?.setWorkspace(liveToolWatcher.activeWorkspace);
        }
        cyberBus.emitTool(ev);
        pixelRtsService?.pushLiveEvent(ev);
        codeGalaxyService?.pushLiveEvent(ev);
        if (cyberLabs.get('petParkourEnabled')) {
          if (ev.kind === 'write') {
            executePetStunt('toss-ball', { label: '📄 ' + path.basename(ev.relPath || 'patch') }).catch(() => {});
          } else if (ev.kind === 'exec-ok') {
            executePetStunt('test_pass').catch(() => {});
          } else if (ev.kind === 'exec-error') {
            executePetStunt('error_slap').catch(() => {});
          } else if (ev.kind === 'read') {
            catService?.performParkourJump?.('scrollbar');
          }
        }
      },
    });

    ballOverlayService = createBallOverlayService();

    pixelRtsService = createPixelRtsService({
      enabled: false,
      expanded: Boolean(cyberLabs.get('pixelRtsExpanded')),
      workspaceDir: ROOT,
      onStateChange: ({ expanded }) => {
        if (Boolean(expanded) !== Boolean(cyberLabs.get('pixelRtsExpanded'))) {
          cyberLabs.update({ pixelRtsExpanded: Boolean(expanded) });
          pushHubState();
        }
      },
      onOpenHubDispatch: (districtId) => {
        if (districtId) selectedRtsDistrict = String(districtId);
        openHub('labs');
      },
      onRequestClose: () => {
        cyberLabs.update({ pixelRtsEnabled: false });
        syncSpatialServices();
        pushHubState();
      },
    });

    codeGalaxyService = createCodeGalaxyService({
      enabled: false,
      workspaceDir: ROOT,
      isConfirmed: () => Boolean(cyberLabs.get('codeGalaxyConfirmed')),
      onStateChange: () => {},
      onRequestClose: () => {
        cyberLabs.setCodeGalaxy(false);
        syncSpatialServices();
        pushHubState();
      },
    });

    await syncSpatialServices();

    tray = new Tray(getAppIcon());
    tray.setToolTip('Antigravity-tools · 改造你的 Antigravity');
    tray.on('double-click', () => openHub());
    if (process.platform === 'linux') {
      tray.on('click', () => openHub());
    }
    rebuildTrayMenu();

    if (!process.argv.includes('--no-host-guard')) {
      hostGuard.start();
    }
    let lastHivePhase = 'idle';
    hiveActivityMonitor.on('change', (snap) => {
      const nextPhase = snap?.phase || 'idle';
      if (lastHivePhase !== 'idle' && nextPhase === 'idle') {
        maybeCreateAutoTurnCheckpoint({
          conversationId: snap?.conversationId || contextMonitor.snapshot?.conversationId || '',
        });
      }
      lastHivePhase = nextPhase;
      mediaServer.broadcastSse('activity', snap, 'host');
      extraPets?.feedActivity(snap);
      mobileBridge.broadcast('activity', snap);
      pushHubState();
    });
    hiveActivityMonitor.start(2500);
    if (hubCfg.mobileBridgeEnabled === true) {
      mobileConnectManager.start().then(() => {
        refreshEpoch5Cache();
        rebuildTrayMenu();
        pushHubState(true);
      }).catch(() => {});
    }
    scheduledTaskManager.start();
    hostController.start(skinSettings.getAll());

    if (!process.argv.includes('--background')) {
      openHub();
    }
  });

  app.on('before-quit', (e) => {
    approval.stop();
    if (quitting && app.__toolsCleaned) return;
    e.preventDefault();
    quitting = true;
    app.__toolsCleaned = true;
    clearTimeout(hubIdleDestroyTimer);
    hubIdleDestroyTimer = null;
    cssThemeManager.stopWatching();
    hostGuard.stop();
    hiveActivityMonitor.stop();
    contextMonitor.stop();
    try { catService?.stop(); } catch {}
    try { hachimiService?.stop(); } catch {}
    extraPets?.stopAll();
    try { hostAssetBridge.dispose(); } catch {}
    try { liveToolWatcher?.stop(); } catch {}
    try { pixelRtsService?.stop(); } catch {}
    try { codeGalaxyService?.stop(); } catch {}
    try { ballOverlayService?.stop(); } catch {}
    try { scheduledTaskManager.stop(); } catch {}
    try { mobileBridge.close(); } catch {}
    Promise.allSettled([
      hostController ? hostController.stop() : Promise.resolve(),
      mobileConnectManager.close(),
      mediaServer.close(),
    ]).finally(() => {
      tray?.destroy();
      app.quit();
    });
  });

  app.on('window-all-closed', () => {
    // Stay resident in system tray until user selects Quit
  });
}
