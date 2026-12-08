const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, clipboard, shell } = require('electron');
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
const { DreamSkinThemeLoader } = require('../Antigravity-Dream-Skin/src/domain/theme-loader.cjs');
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

const ROOT = path.resolve(__dirname, '..');
const customDataArg = process.argv.find((a) => a.startsWith('--data-dir='))?.slice(11) || '';
const paths = ensureToolsDataDir(customDataArg ? { targetDir: customDataArg } : {});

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

  const hiveAssetsDir = path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive');
  const hiveActivityMonitor = new HiveActivityMonitor({
    spritesDir: path.join(hiveAssetsDir, 'sprites'),
  });
  let telemetryAggregator = null;
  const mediaServer = new LoopbackMediaServer({
    hiveAssetsDir,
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
    onEvent: () => {
      try { hostController.tick(); } catch {}
    },
  });

  let hostController = null;
  let catService = null;
  let hachimiService = null;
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
  const BRAND_TRAY = path.join(ROOT, 'assets', 'brand', 'tray-icon-32.png');

  function getAppIcon() {
    for (const candidate of [BRAND_TRAY, BRAND_ICO]) {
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
      { id: 'builtin', label: '内置默认壁纸（星梦设定集）', exists: !wallpaperError, builtin: true, mediaType: 'image', mime: 'image/png' },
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
      cachedHiveAssetsAvailable = fs.existsSync(path.join(hiveAssetsDir, 'sprites', 'neon-idle.png'));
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
      hubWin.show();
      hubWin.focus();
      pushHubState(true);
      return;
    }
    hubWin = new BrowserWindow({
      width: 1320,
      height: 860,
      minWidth: 960,
      minHeight: 680,
      autoHideMenuBar: true,
      title: 'Antigravity-tools · 改造你的 Antigravity',
      icon: fs.existsSync(BRAND_ICO) ? BRAND_ICO : undefined,
      backgroundColor: hubCfg.hubTheme === 'light' ? '#eef2fb' : '#12101c',
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    hubWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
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

  function launchStartupManager(args = []) {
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
    });
    if (!force && traySig === lastTraySig) return;
    lastTraySig = traySig;

    const schemes = [
      ['astral', '星瞳紫 (Astral)'],
      ['sakura', '樱桃粉 (Sakura)'],
      ['azure', '苍穹蓝 (Azure)'],
      ['emerald', '森灵翠 (Emerald)'],
      ['amber', '流光金 (Amber)'],
      ['crimson', '绯夜红 (Crimson)'],
      ['arctic', '霜月银 (Arctic)'],
      ['obsidian', '暗夜黑 (Obsidian)'],
    ];

    const menu = Menu.buildFromTemplate([
      { label: '🛠 打开 Antigravity-tools 主控台', click: () => openHub() },
      { type: 'separator' },
      {
        label: '🎨 界面改造与壁纸',
        submenu: [
          {
            label: '启用 Antigravity 皮肤改造',
            type: 'checkbox',
            checked: Boolean(s.enabled),
            click: async () => {
              const p = getRememberedHostProfile();
              if (!s.enabled && hubCfg.hostDetached && p && hasActiveHostFeatures(p)) {
                await restoreHostFromMemory({ forceSkinEnabled: true });
                pushHubState();
                return;
              }
              const next = skinSettings.update({ enabled: !s.enabled });
              hubCfg = updateHubConfig({ skinEnabled: next.enabled, hostDetached: false }, paths.hubSettingsPath);
              await hostController.update(next);
              pushHubState();
            },
          },
          {
            label: '启用新建项目自定义欢迎语',
            type: 'checkbox',
            checked: Boolean(s.greetingsEnabled),
            click: async () => {
              const next = skinSettings.update({ greetingsEnabled: !s.greetingsEnabled });
              await hostController.update(next);
              pushHubState();
            },
          },
          {
            label: '显示新会话欢迎页 3 张快捷卡',
            type: 'checkbox',
            checked: Boolean(s.welcomeCardsEnabled),
            click: async () => {
              const next = skinSettings.update({ welcomeCardsEnabled: !s.welcomeCardsEnabled });
              await hostController.update(next);
              pushHubState();
            },
          },
          {
            label: '切换下一张壁纸 / 视频',
            click: async () => {
              const nextId = loader.nextWallpaper(skinSettings.getAll(), 1);
              const next = skinSettings.update({ activeWallpaper: nextId });
              await hostController.update(next);
              pushHubState();
            },
          },
          {
            label: '视频壁纸静音',
            type: 'checkbox',
            checked: s.videoMuted !== false,
            click: async () => {
              const next = skinSettings.update({ videoMuted: !(s.videoMuted !== false) });
              await hostController.update(next);
              pushHubState();
            },
          },
          {
            label: '🔤 启用 Antigravity 全局字体',
            type: 'checkbox',
            checked: Boolean(s.fontEnabled),
            click: async () => {
              const next = skinSettings.update({ fontEnabled: !s.fontEnabled });
              await hostController.update(next);
              pushHubState();
            },
          },
          {
            label: '🌐 全局界面翻译',
            submenu: Object.values(TRANSLATION_LANGS).map((lang) => ({
              label: lang.label,
              type: 'radio',
              checked: lang.id === 'off'
                ? (!s.translationEnabled || s.translationLang === 'off')
                : Boolean(s.translationEnabled && s.translationLang === lang.id),
              click: async () => {
                const next = skinSettings.update({
                  translationLang: lang.id,
                  translationEnabled: lang.id !== 'off',
                });
                await hostController.update(next);
                pushHubState();
              },
            })),
          },
          {
            label: '✨ 便携 .css 主题',
            submenu: [
              ...cssThemesList.map((t) => ({
                label: `${t.name}${t.author ? ` (${t.author})` : ''}${t.builtin ? ' · 内置' : ''}`,
                type: 'checkbox',
                checked: activeCssSet.has(t.id),
                enabled: Boolean(t.valid),
                click: async () => { await toggleCssThemeById(t.id, !activeCssSet.has(t.id)); },
              })),
              { type: 'separator' },
              { label: '打开主题文件夹…', click: () => shell.openPath(paths.themesDir) },
            ],
          },
          { type: 'separator' },
          { label: '打开 UI 配色与主题预设…', click: () => openHub('colors') },
          { label: '打开全局字体设置…', click: () => openHub('fonts') },
          { label: '打开全局翻译设置…', click: () => openHub('translation') },
        ],
      },
      {
        label: '✨ BetterGravity 增强',
        submenu: [
          ...cssThemesList.map((t) => ({
            label: `${t.name}${t.author ? ` (${t.author})` : ''}${t.builtin ? ' · 内置' : ''}`,
            type: 'checkbox',
            checked: activeCssSet.has(t.id),
            enabled: Boolean(t.valid),
            click: async () => { await toggleCssThemeById(t.id, !activeCssSet.has(t.id)); },
          })),
          { label: '打开主题文件夹…', click: () => shell.openPath(paths.themesDir) },
          { type: 'separator' },
          {
            label: '自定义对话阅读区最大宽度 (Willow)',
            type: 'checkbox',
            checked: Boolean(s.willowMaxWidthEnabled),
            click: async () => {
              const next = skinSettings.update({ willowMaxWidthEnabled: !s.willowMaxWidthEnabled });
              await hostController.update(next);
              pushHubState();
            },
          },
          {
            label: '窗口顶部极细主题流光线 (Willow)',
            type: 'checkbox',
            checked: Boolean(s.willowTopAccentLine),
            click: async () => {
              const next = skinSettings.update({ willowTopAccentLine: !s.willowTopAccentLine });
              await hostController.update(next);
              pushHubState();
            },
          },
          {
            label: '细腻窄滚动条与高亮跟随 (Willow)',
            type: 'checkbox',
            checked: Boolean(s.willowSlimScrollbar),
            click: async () => {
              const next = skinSettings.update({ willowSlimScrollbar: !s.willowSlimScrollbar });
              await hostController.update(next);
              pushHubState();
            },
          },
          { type: 'separator' },
          {
            label: '长对话右侧时间线导轨',
            type: 'checkbox',
            checked: Boolean(s.timelineRailEnabled),
            click: async () => {
              const next = skinSettings.update({ timelineRailEnabled: !s.timelineRailEnabled });
              await hostController.update(next);
              pushHubState();
            },
          },
          {
            label: '输入框旁快捷浮层图标 (✦)',
            type: 'checkbox',
            checked: Boolean(s.composerQuickBtnEnabled),
            click: async () => {
              const next = skinSettings.update({ composerQuickBtnEnabled: !s.composerQuickBtnEnabled });
              await hostController.update(next);
              pushHubState();
            },
          },
          { type: 'separator' },
          { label: '打开 BetterGravity 增强面板…', click: () => openHub('bettergravity') },
        ],
      },
      {
        label: '⚡ 会话增强与提示词',
        submenu: [
          {
            label: '长对话右侧时间线导轨',
            type: 'checkbox',
            checked: Boolean(s.timelineRailEnabled),
            click: async () => {
              const next = skinSettings.update({ timelineRailEnabled: !s.timelineRailEnabled });
              await hostController.update(next);
              pushHubState();
            },
          },
          {
            label: '输入框旁快捷浮层图标 (✦)',
            type: 'checkbox',
            checked: Boolean(s.composerQuickBtnEnabled),
            click: async () => {
              const next = skinSettings.update({ composerQuickBtnEnabled: !s.composerQuickBtnEnabled });
              await hostController.update(next);
              pushHubState();
            },
          },
          { type: 'separator' },
          {
            label: '📌 一键填入常用提示词',
            submenu: promptList.length
              ? promptList.map((card) => ({
                  label: `${card.title} [${card.category}]`,
                  click: async () => { await insertPromptTextOrCopy(card.content); },
                }))
              : [{ label: '（暂无卡片，打开面板添加）', enabled: false }],
          },
          { label: '📝 导出当前对话为 Markdown…', click: () => { exportConversationWithDialog({ format: 'markdown' }).catch(() => {}); } },
          { label: '📦 导出当前对话为 JSON…', click: () => { exportConversationWithDialog({ format: 'json' }).catch(() => {}); } },
          { type: 'separator' },
          { label: '打开会话增强与提示词库…', click: () => openHub('enhance') },
        ],
      },
      {
        label: `🌌 次元实验室 (${stardustRpg.getSnapshot().balance}✦)`,
        submenu: [
          {
            label: '🌈 启用护眼 GPU 情绪结界 (宇宙三)',
            type: 'checkbox',
            checked: Boolean(cyberLabs.get('shaderEnabled')),
            click: async () => {
              cyberLabs.update({ shaderEnabled: !cyberLabs.get('shaderEnabled') });
              await hostController?.update(skinSettings.getAll());
              pushHubState();
            },
          },
          {
            label: '🪐 召唤赛博像素事务所 / RTS 甲板 (宇宙一)',
            type: 'checkbox',
            checked: Boolean(cyberLabs.get('pixelRtsEnabled')),
            click: () => {
              cyberLabs.update({ pixelRtsEnabled: !cyberLabs.get('pixelRtsEnabled') });
              syncSpatialServices();
              pushHubState();
            },
          },
          {
            label: '🌌 召唤 3D 代码星系引力沙盘 (宇宙六 · 0-Token)',
            type: 'checkbox',
            checked: Boolean(cyberLabs.get('codeGalaxyEnabled')),
            click: async () => {
              if (cyberLabs.get('codeGalaxyEnabled')) {
                cyberLabs.setCodeGalaxy(false);
                await syncSpatialServices();
                pushHubState();
                return;
              }
              if (!cyberLabs.get('codeGalaxyConfirmed')) {
                const ans = await dialog.showMessageBox({
                  type: 'question',
                  buttons: ['确认已知晓并开启', '取消'],
                  defaultId: 0,
                  cancelId: 1,
                  title: '开启 3D 代码星系引力沙盘确认',
                  message: '开启 3D 代码星系引力沙盘可能会增加显卡算力或潜在 Token 消耗（默认启用纯本地 0-Token 依赖引擎），是否确认召唤？',
                });
                if (ans.response !== 0) {
                  rebuildTrayMenu();
                  return;
                }
              }
              cyberLabs.setCodeGalaxy(true, { confirmed: true });
              await syncSpatialServices();
              pushHubState();
            },
          },
          {
            label: '🐾 启用双桌宠跨窗跑酷让路 & 静默气泡 (宇宙五)',
            type: 'checkbox',
            checked: Boolean(cyberLabs.get('petParkourEnabled')),
            click: async () => {
              cyberLabs.update({ petParkourEnabled: !cyberLabs.get('petParkourEnabled') });
              await syncSpatialServices();
              pushHubState();
            },
          },
          {
            label: '🧶 立即让双桌宠互抛一颗代码毛线球',
            click: () => { executePetStunt('toss-ball').catch(() => {}); },
          },
          {
            label: '🌈 输入框谷歌彩色流光光晕',
            type: 'checkbox',
            checked: Boolean(cyberLabs.get('composerGlowEnabled')),
            click: async () => {
              cyberLabs.update({ composerGlowEnabled: !cyberLabs.get('composerGlowEnabled') });
              await hostController?.update(skinSettings.getAll());
              pushHubState();
            },
          },
          {
            label: '🌀 立即在宿主试放黑洞坍缩奇点',
            enabled: Boolean(cyberLabs.get('shaderEnabled')),
            click: async () => {
              await hostController?.triggerHostEffect('blackhole');
            },
          },
          {
            label: `🎰 快速祈愿扭蛋一发 (消耗 100✦ · 剩 ${stardustRpg.getSnapshot().balance}✦)`,
            enabled: stardustRpg.getSnapshot().balance >= 100,
            click: () => {
              const res = stardustRpg.rollGacha();
              if (res.ok) catService?.setCosmetics(res.snapshot.equippedDetails);
              pushHubState();
            },
          },
          { type: 'separator' },
          { label: '打开次元实验室总控舱…', click: () => openHub('labs') },
        ],
      },
      {
        label: '🐱 星语猫娘桌宠',
        submenu: [
          {
            label: '显示星语猫娘（支持双宠共存）',
            type: 'checkbox',
            checked: Boolean(catService?.isEnabled()),
            click: () => {
              const nextVal = !catService.isEnabled();
              hubCfg = updateHubConfig({ catPetEnabled: nextVal }, paths.hubSettingsPath);
              catService.setEnabled(nextVal);
              persistBoundHostProfile({ forceHubData: hubCfg });
              pushHubState();
            },
          },
          { label: actLabel, click: () => catService.openStatusPage() },
          { label: ctxLabel, click: () => catService.openContextPage() },
          {
            label: '📋 复制高保真压缩指令',
            click: () => { catService.copyCompactPrompt(); },
          },
          { type: 'separator' },
          {
            label: '仅在 Antigravity 窗口内显示',
            type: 'checkbox',
            checked: Boolean(catSnap?.settings?.hostWindowOnly),
            click: () => { catService.apply({ hostWindowOnly: !catSnap?.settings?.hostWindowOnly }); },
          },
          {
            label: '显示对话气泡',
            type: 'checkbox',
            checked: Boolean(catSnap?.settings?.bubbleOn),
            click: () => { catService.apply({ bubbleOn: !catSnap?.settings?.bubbleOn }); },
          },
          {
            label: '鼠标穿透 (Ctrl+Alt+Shift+G 恢复)',
            type: 'checkbox',
            checked: Boolean(catSnap?.settings?.clickThrough),
            click: () => { catService.apply({ clickThrough: !catSnap?.settings?.clickThrough }); },
          },
          {
            label: '📌 永久停靠左下角',
            type: 'checkbox',
            checked: catSnap?.settings?.dockLock === 'left',
            click: () => { catService.dock('left'); rebuildTrayMenu(); },
          },
          {
            label: '📌 永久停靠右下角',
            type: 'checkbox',
            checked: catSnap?.settings?.dockLock === 'right',
            click: () => { catService.dock('right'); rebuildTrayMenu(); },
          },
          {
            label: '📌 趴在输入框上沿',
            type: 'checkbox',
            checked: catSnap?.settings?.dockLock === 'composer',
            click: () => { catService.dock('composer'); rebuildTrayMenu(); },
          },
          {
            label: '🔓 取消停靠（5~10 分钟自由移动）',
            enabled: Boolean(catSnap?.settings?.dockLock),
            click: () => { catService.undock(); rebuildTrayMenu(); },
          },
          { label: '重置位置', click: () => { catService.reset(); rebuildTrayMenu(); } },
        ],
      },
      {
        label: '🐳 哈基米桌宠',
        submenu: [
          {
            label: '显示哈基米桌宠（支持双宠共存）',
            type: 'checkbox',
            checked: Boolean(hachimiService?.isEnabled()),
            click: () => {
              const nextVal = !hachimiService.isEnabled();
              hubCfg = updateHubConfig({ hachimiPetEnabled: nextVal }, paths.hubSettingsPath);
              hachimiService.setEnabled(nextVal);
              persistBoundHostProfile({ forceHubData: hubCfg });
              pushHubState();
            },
          },
          { label: '📍 召唤回右下角', click: () => hachimiService.sendCommand('resetPosition') },
          { label: '📊 模型消耗与缓存统计', click: () => hachimiService.sendCommand('openStats') },
          { label: '🔤 头顶文字设置…', click: () => hachimiService.sendCommand('openHudSettings') },
          {
            label: '📏 桌宠大小',
            submenu: [0.5, 0.65, 0.8, 0.95, 1.1].map((sc) => ({
              label: `${Math.round(sc * 100)}%`,
              type: 'radio',
              checked: Math.abs(Number(hs.scale ?? 0.95) - sc) < 0.04,
              click: () => hachimiService.updateSettings({ scale: sc }),
            })),
          },
          {
            label: '👻 桌宠透明度',
            submenu: [1, 0.8, 0.6, 0.4].map((op) => ({
              label: `${Math.round(op * 100)}%`,
              type: 'radio',
              checked: Math.abs(Number(hs.opacity ?? 1) - op) < 0.05,
              click: () => hachimiService.updateSettings({ opacity: op }),
            })),
          },
          {
            label: '🎨 切换哈基米配色',
            submenu: schemes.map(([id, label]) => ({
              label,
              type: 'radio',
              checked: hs.scheme === id || (id === 'astral' && hs.scheme === 'gemini'),
              click: () => hachimiService.updateSettings({ scheme: id, outfit: 'maid' }),
            })),
          },
          {
            label: '🤖 按模型自动换色',
            type: 'checkbox',
            checked: Boolean(hs.autoSchemeByModel),
            click: (item) => hachimiService.updateSettings({ autoSchemeByModel: item.checked }),
          },
          {
            label: '🚶 允许自由散步',
            type: 'checkbox',
            checked: hs.roam === 'free',
            click: (item) => hachimiService.updateSettings({ roam: item.checked ? 'free' : 'off' }),
          },
          {
            label: '🔊 开启音效',
            type: 'checkbox',
            checked: hs.soundOn !== false,
            click: (item) => hachimiService.updateSettings({ soundOn: item.checked }),
          },
          {
            label: '🔒 鼠标完全穿透 (Alt+Shift+W)',
            type: 'checkbox',
            checked: Boolean(hachimiState?.clickThroughLocked),
            click: (item) => hachimiService.setClickThroughLocked(item.checked),
          },
          {
            label: '🪶 使用 Win32 WebView2 轻量壳',
            type: 'checkbox',
            enabled: Boolean(hachimiState?.webview2Available),
            checked: hachimiState?.shellMode === 'webview2',
            click: (item) => {
              const nextMode = item.checked ? 'webview2' : 'electron';
              hubCfg = updateHubConfig({ hachimiShellMode: nextMode }, paths.hubSettingsPath);
              hachimiService.setShellMode(nextMode);
              pushHubState();
            },
          },
          { label: '🔄 刷新桌宠界面', click: () => hachimiService.reloadOverlay() },
          { type: 'separator' },
          { label: '✨ 召唤测试子代理', click: () => hachimiService.spawnTestSubagent() },
          { label: '🧹 清空当前子代理', click: () => hachimiService.clearSubagents() },
        ],
      },
      { type: 'separator' },
      ...((() => {
        const p = getRememberedHostProfile();
        return hubCfg.hostDetached && p && hasActiveHostFeatures(p)
          ? [{
              label: `🔗 重新绑定宿主并恢复上次配置（${countActiveHostFeatures(p)} 项）`,
              click: () => { restoreHostFromMemory({ forceSkinEnabled: false }).then(() => pushHubState()).catch(() => {}); },
            }]
          : [];
      })()),
      {
        label: '🔗 一键连接 / 修复 Antigravity',
        click: async () => {
          const p = getRememberedHostProfile();
          if (hubCfg.hostDetached && p && hasActiveHostFeatures(p)) {
            await restoreHostFromMemory({ forceSkinEnabled: false });
            pushHubState();
          }
          if (!launchStartupManager(['--connect'])) openHub('system');
        },
      },
      {
        label: '🚀 开机自启与宿主联动设置',
        click: () => {
          if (!launchStartupManager([])) openHub('system');
        },
      },
      ...(mobileConnectManager.getBridgeSnapshot().active
        ? [{
            label: `📱 手机互联桥运行中 (:${mobileConnectManager.getEffectiveBridgePort()})`,
            click: () => openHub('system'),
          }]
        : []),
      { type: 'separator' },
      {
        label: '🚪 退出 Antigravity-tools（并还原宿主）',
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]);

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
    const allowedKeys = [
      'enabled', 'wallpaperEnabled', 'outputMode', 'fit', 'scrim', 'opacity',
      'positionX', 'positionY', 'zoom', 'customWallpapers', 'activeWallpaper',
      'includeBuiltinInRotation', 'rotationEnabled', 'rotationIntervalMinutes',
      'rotationOrder', 'carouselVideoAdvance', 'videoMuted', 'videoVolume',
      'videoPauseWhenHidden', 'wallpaperAtmosphere', 'uiColorCustomEnabled', 'uiPreset', 'uiPalettes',
      'greetingsEnabled', 'greetingsOrder', 'greetingsList', 'welcomeCardsEnabled',
      'fontEnabled', 'fontPreset', 'fontCustomFile', 'fontCustomName',
      'fontScale', 'fontApplyToCode',
      'translationEnabled', 'translationLang', 'translationTranslateAttrs', 'translationCustomGlossary',
      'activeCssThemes', 'activeWorkspacePreset', 'widgetSlots', 'activeThemePackId',
      'performanceGuardEnabled', 'catppuccinAccentEnabled', 'catppuccinFlavor', 'catppuccinAccent',
      'willowColorEnabled', 'willowWorkspaceColor', 'willowHomeGlowEnabled', 'willowStreamRevealEnabled',
      'willowMaxWidthEnabled', 'willowMaxWidthPx', 'willowTopAccentLine',
      'willowSlimScrollbar', 'timelineRailEnabled', 'composerQuickBtnEnabled',
      'composerDragEnabled', 'composerOffsetY',
      'hiveRoleMode', 'hiveCharacterSkin', 'hiveCustomSkinDir', 'hiveDockSide',
      'hiveDockLocked', 'hiveDockPosition', 'hiveVoiceVolume', 'hiveVoiceMuted',
      'hiveSfxMuted', 'hiveEasterEggsEnabled', 'hiveUnlockedEggs', 'hiveAutoAvoidCatOverlap',
      'hivePrivacyMode', 'hiveLightCrystalMode', 'hiveStartupEnabled', 'hiveStartupAudioEnabled',
      'hiveHomeEmblemEnabled', 'hiveNightLampEnabled', 'hiveCodeFoldEnabled', 'willowShortModelPillEnabled',
      'hiveStartupStyle', 'hiveStartupVideoPath',
      'forkChatEnabled', 'forkChatWorktreeDefault', 'enhancedCompactEnabled',
      'proStatuslineEnabled', 'commandPaletteEnabled', 'gitCheckpointAutoEnabled',
      'hiveMemeEnabled', 'horizonOrbEnabled', 'horizonOrbPalette',
      'horizonOrbAudioEnabled', 'horizonOrbByokEnabled', 'horizonOrbByokVoice',
    ];
    const clean = Object.fromEntries(Object.entries(partial || {}).filter(([k]) => allowedKeys.includes(k)));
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

  ipcMain.handle('tools:mcp-status', (e) => {
    if (!trustedHub(e)) return null;
    refreshEpoch4Cache({ checkProcess: false });
    return { ...buildFullSnapshot(), mcpStatus: cachedEpoch4State.mcp };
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
    const st = cachedEpoch4State?.mcp || getThemeStudioMcpStatus({ suiteRoot: ROOT, dataDir: paths.rootDir });
    clipboard.writeText(st.snippet);
    return { ok: true, snippet: st.snippet };
  });

  ipcMain.handle('tools:asar-status', (e) => {
    if (!trustedHub(e)) return null;
    refreshEpoch4Cache({ checkProcess: true });
    return { ...buildFullSnapshot(), asarStatus: cachedEpoch4State.asar };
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
    const box = await dialog.showMessageBox(hubWin, {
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
    const box = await dialog.showMessageBox(hubWin, {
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
      hostController?.update?.(skinSettings.getAll()).catch(() => {});
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), forkTreeResult };
  });

  ipcMain.handle('tools:fork-tree-reseed', async (e, id) => {
    if (!trustedHub(e)) return null;
    const node = forkTreeStore.getNode(String(id || ''));
    if (!node) return { ...buildFullSnapshot(), forkTreeResult: { ok: false, error: '未找到分支记录' } };
    if (!node.seedPrompt) return { ...buildFullSnapshot(), forkTreeResult: { ok: false, error: '该分支节点没有保存种子上下文' } };
    const hostRes = await hostController?.reseedPromptToHost?.(node.seedPrompt);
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
      hostController?.update?.(skinSettings.getAll()).catch(() => {});
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), forkTreeResult };
  });

  ipcMain.handle('tools:compact-preview', async (e, opts = {}) => {
    if (!trustedHub(e)) return null;
    try {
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
      const compactResult = await hostController?.injectEnhancedCompactToHost?.({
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
      hostController?.update?.(skinSettings.getAll())?.catch?.(() => {});
    }
    pushHubState(true);
    return { ...buildFullSnapshot(), byokResult };
  });

  ipcMain.handle('tools:byok-clear', (e) => {
    if (!trustedHub(e)) return null;
    const byokResult = byokStore.clearKey();
    hostController?.update?.(skinSettings.getAll())?.catch?.(() => {});
    pushHubState(true);
    return { ...buildFullSnapshot(), byokResult };
  });

  ipcMain.handle('tools:hive-headpat-role', (e, role = 'neon') => {
    if (!trustedHub(e)) return null;
    const patResult = hiveAchievementStore.recordHeadpat(role);
    pushHubState(true);
    return { ...buildFullSnapshot(), patResult };
  });

  ipcMain.handle('tools:onboarding-save', (e, status = '') => {
    if (!trustedHub(e)) return null;
    const norm = status === 'completed' ? 'done' : status;
    const clean = norm === 'done' || norm === 'skipped' ? norm : '';
    hubCfg = updateHubConfig({ onboardingStatus: clean }, paths.hubSettingsPath);
    onboardingFsm = createHubOnboardingController();
    pushHubState(true);
    return { ...buildFullSnapshot(), onboardingStatus: hubCfg.onboardingStatus };
  });

  ipcMain.handle('tools:onboarding-fsm', (e, action = 'state') => {
    if (!trustedHub(e)) return null;
    if (action === 'reset') {
      hubCfg = updateHubConfig({ onboardingStatus: '' }, paths.hubSettingsPath);
      onboardingFsm = createHubOnboardingController();
      onboardingFsm.start();
    } else if (action === 'start') {
      onboardingFsm.start();
    } else if (action === 'next') {
      onboardingFsm.next();
    } else if (action === 'skip') {
      onboardingFsm.skip();
    } else if (action === 'complete') {
      onboardingFsm.complete();
    }
    pushHubState(true);
    return { ...buildFullSnapshot(), onboarding: onboardingFsm.getState() };
  });

  async function applyWorkspacePresetFlow(presetId, { switchTrack = false } = {}) {
    const res = computePresetApplication(presetId, {
      currentSkin: skinSettings.getAll(),
      currentLabs: cyberLabs.getAll(),
      currentHub: hubCfg,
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
    hubCfg = updateHubConfig(hubPatch, paths.hubSettingsPath);
    if (catService && 'catPetEnabled' in hubPatch) catService.setEnabled(hubCfg.catPetEnabled);
    if (hachimiService && 'hachimiPetEnabled' in hubPatch) hachimiService.setEnabled(hubCfg.hachimiPetEnabled);
    await syncSpatialServices();
    persistBoundHostProfile({ forceSkinData: nextSkin });
    await hostController?.update?.(nextSkin);
    getCachedCssThemes(true);
    rebuildTrayMenu();
    pushHubState(true);
    return res;
  }

  async function restoreWorkspacePresetFlow() {
    const restoreRes = computePresetRestore({
      currentSkin: skinSettings.getAll(),
      currentLabs: cyberLabs.getAll(),
      currentHub: hubCfg,
    });
    const nextSkin = skinSettings.update(restoreRes.skinPatch);
    if (restoreRes.labsPatch && Object.keys(restoreRes.labsPatch).length) {
      cyberLabs.update(restoreRes.labsPatch);
    }
    hubCfg = updateHubConfig(restoreRes.hubPatch, paths.hubSettingsPath);
    if (catService && 'catPetEnabled' in restoreRes.hubPatch) catService.setEnabled(hubCfg.catPetEnabled);
    if (hachimiService && 'hachimiPetEnabled' in restoreRes.hubPatch) hachimiService.setEnabled(hubCfg.hachimiPetEnabled);
    await syncSpatialServices();
    persistBoundHostProfile({ forceSkinData: nextSkin });
    await hostController?.update?.(nextSkin);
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
      : (liveToolWatcher?.activeWorkspace || ROOT);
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
      hostController?.update?.(skinSettings.getAll()).catch(() => {});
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
      hostController?.update?.(skinSettings.getAll()).catch(() => {});
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), checkpointResult };
  });

  ipcMain.handle('tools:checkpoint-delete', async (e, id = '') => {
    if (!trustedHub(e)) return null;
    const checkpointResult = gitCheckpointStore.deleteCheckpoint(String(id || ''));
    if (checkpointResult?.ok) {
      hostController?.update?.(skinSettings.getAll()).catch(() => {});
      pushHubState(true);
    }
    return { ...buildFullSnapshot(), checkpointResult };
  });

  ipcMain.handle('tools:workbench-toggle-palette', async (e) => {
    if (!trustedHub(e)) return null;
    const workbenchResult = await hostController?.openHostCommandPalette?.();
    return { ...buildFullSnapshot(), workbenchResult: workbenchResult || { ok: false, disconnected: true } };
  });

  ipcMain.handle('tools:periodic-open', async (e) => {
    if (!trustedHub(e)) return null;
    const periodicResult = await hostController?.openHostPeriodicTablePicker?.(true);
    return { ...buildFullSnapshot(), periodicResult: periodicResult || { ok: false, disconnected: true } };
  });

  ipcMain.handle('tools:choose-profile-mode', async (e, mode = 'pro', opts = {}) => {
    if (!trustedHub(e)) return null;
    const cleanMode = mode === 'pro' ? 'pro' : 'dream';
    const fromFirstRun = Boolean(opts?.fromFirstRun);
    const dreamOnlyTabs = new Set(['wallpaper', 'colors', 'greetings', 'widgets', 'pets', 'labs']);
    const patch = {
      hubProfileMode: cleanMode,
      firstRunModeChosen: true,
    };
    if (fromFirstRun) {
      patch.activeTab = cleanMode === 'pro' ? 'presets' : 'wallpaper';
      if (cleanMode === 'pro') {
        patch.onboardingStatus = 'done';
      }
    } else if (cleanMode === 'pro' && dreamOnlyTabs.has(hubCfg.activeTab)) {
      patch.activeTab = 'presets';
    }
    hubCfg = updateHubConfig(patch, paths.hubSettingsPath);
    if (fromFirstRun && cleanMode === 'pro') {
      onboardingFsm = createHubOnboardingController();
      await applyWorkspacePresetFlow('claude-code-desktop', { switchTrack: true });
    } else if (fromFirstRun && cleanMode === 'dream' && !hubCfg.onboardingStatus) {
      onboardingFsm = createHubOnboardingController();
      onboardingFsm.start();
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
      hubCfg = updateHubConfig(hubPatch, paths.hubSettingsPath);
    }
    try {
      const mobileRes = await mobileConnectManager.updateBridgeConfig({
        bridgeEnabled: typeof patch?.bridgeEnabled === 'boolean' ? patch.bridgeEnabled : hubCfg.mobileBridgeEnabled,
        lanEnabled: typeof patch?.lanEnabled === 'boolean' ? patch.lanEnabled : hubCfg.mobileBridgeLan,
        bridgePort: hubCfg.mobileBridgePort,
        mobileSyncReadOnly: hubCfg.mobileSyncReadOnly,
        mobileBidirectionalChat: hubCfg.mobileBidirectionalChat,
        mobileRemoteControl: hubCfg.mobileRemoteControl,
        mobileReverseTunnel: hubCfg.mobileReverseTunnel,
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
    const pairEntry = mobileBridge.startPairing();
    const bridgeSnap = mobileConnectManager.getBridgeSnapshot();
    const port = bridgeSnap.effectivePort || hubCfg.mobileBridgePort || 28016;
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
      if (!hubCfg.mobileReverseTunnel) {
        return { ...buildFullSnapshot(), relayConnectResult: { ok: false, error: '请先开启「SSH 反向穿透隧道」开关' } };
      }
      const probe = await mobileConnectManager.probeHostFingerprint(opts?.host, opts?.port);
      const box = await dialog.showMessageBox(hubWin, {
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
    return { ...buildFullSnapshot(), updaterStatus: cachedEpoch5State.updater };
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
      return launchStartupManager(['--connect']);
    }
    if (action === 'startup') return launchStartupManager([]);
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
        getCyberLabs: () => ({
          ...cyberLabs.getAll(),
          shaderAlertLevel: contextMonitor.snapshot?.online ? (contextMonitor.snapshot.level || 'normal') : 'normal',
        }),
        onHostAction: (action) => {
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
      shellMode: hubCfg.hachimiShellMode,
      onStateChange: () => pushHubState(),
      onQuitRequested: () => {
        hubCfg = updateHubConfig({ hachimiPetEnabled: false }, paths.hubSettingsPath);
        pushHubState();
      },
    });
    await hachimiService.start();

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
    rebuildTrayMenu();

    hostGuard.start();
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
