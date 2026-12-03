const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, clipboard, shell } = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const { ensureToolsDataDir, readHubConfig, updateHubConfig } = require('./migration.cjs');
const { DreamSkinSettings, DEFAULT_SETTINGS, UI_PRESETS, DEFAULT_GREETINGS } = require('../Antigravity-Dream-Skin/src/domain/settings.cjs');
const { DreamSkinThemeLoader } = require('../Antigravity-Dream-Skin/src/domain/theme-loader.cjs');
const { CssThemeManager } = require('../Antigravity-Dream-Skin/src/domain/css-themes.cjs');
const { listFontPresets, inspectFontFile, resolveFontConfig } = require('../Antigravity-Dream-Skin/src/domain/font-catalog.cjs');
const { TRANSLATION_LANGS, buildPreviewStrings, buildTranslationPayload } = require('../Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs');
const { LoopbackMediaServer } = require('../Antigravity-Dream-Skin/src/domain/media-server.cjs');
const { HostController } = require('../Antigravity-Dream-Skin/src/domain/host-controller.cjs');
const { HostGuard } = require('../shared/host-guard.cjs');
const { ContextMonitor, DEFAULT_COMPACT_TEMPLATE, buildHighFidelityCompactPrompt } = require('../shared/context-monitor.cjs');
const { PromptVault, fusePromptCards, exportConversation } = require('../shared/conversation-tools.cjs');
const { CyberLabsSettings } = require('../shared/cyber-labs-settings.cjs');
const { UnifiedCyberEventBus } = require('../shared/cyber-event-bus.cjs');
const { StardustRpgManager } = require('../shared/stardust-rpg.cjs');
const { LiveToolStreamWatcher } = require('../shared/repo-graph-scanner.cjs');
const { PetChoreographer } = require('../shared/pet-choreographer.cjs');
const { OpenRgbClient } = require('../shared/openrgb-client.cjs');
const { createPixelRtsService } = require('../src-labs/pixel-rts/pixel-rts-service.cjs');
const { createCodeGalaxyService } = require('../src-labs/code-galaxy/code-galaxy-service.cjs');
const { createBallOverlayService } = require('../src-labs/pet-parkour/ball-overlay-service.cjs');
const { createTacticalDeckService } = require('../src-labs/tactical-deck/tactical-deck-service.cjs');
const { createCatWidgetService } = require('../Antigravity-Cat-Widget/src/main/widget-service.cjs');
const { createHachimiPetService } = require('../Antigravity-Hachimi-Pet/plugin/app/electron/pet-service.cjs');
const { syncHachimiPlugin } = require('../tools/sync-hachimi-plugin.cjs');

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

  const mediaServer = new LoopbackMediaServer();
  const cssThemeManager = new CssThemeManager({
    builtinDir: path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'css-themes'),
    userDir: paths.themesDir,
    onChange: () => {
      try { hostController?.tick(); } catch {}
      pushHubState();
    },
  });
  const loader = new DreamSkinThemeLoader({
    rootDir: path.join(ROOT, 'Antigravity-Dream-Skin'),
    suiteRoot: ROOT,
    themesDir: paths.themesDir,
    cssThemeManager,
  });
  const promptVault = new PromptVault(paths.promptsPath);
  const cyberLabs = new CyberLabsSettings(paths.cyberLabsPath);
  const cyberBus = new UnifiedCyberEventBus();
  const stardustRpg = new StardustRpgManager(paths.stardustPath);
  const petChoreographer = new PetChoreographer();
  const openRgbClient = new OpenRgbClient({ port: cyberLabs.get('openRgbPort') });
  const contextMonitor = new ContextMonitor();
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
  let tacticalDeckService = null;
  let liveToolWatcher = null;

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
    if (tacticalDeckService) {
      await tacticalDeckService.setEnabled(Boolean(labs.tacticalDeckEnabled));
    }
    openRgbClient.setPort(labs.openRgbPort || 6742);
    await openRgbClient.setEnabled(Boolean(labs.openRgbEnabled));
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

  function checkHachimiPluginInstalled() {
    const pluginJson = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'hachimi-pet', 'plugin.json');
    if (!fs.existsSync(pluginJson)) return { installed: false, version: null };
    try {
      const data = JSON.parse(fs.readFileSync(pluginJson, 'utf8'));
      return { installed: true, version: data.version || 'unknown' };
    } catch {
      return { installed: true, version: 'unknown' };
    }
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
        const info = loader.inspectLocalMedia(p);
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

    const transStatsPayload = buildTranslationPayload(
      s.translationLang && s.translationLang !== 'off' ? s.translationLang : 'zh-CN',
      s.translationCustomGlossary || ''
    );
    const activeFont = resolveFontConfig(s, { suiteRoot: ROOT });
    const fontPresets = listFontPresets(ROOT).map((item) => ({
      ...item,
      previewUrl: item.bundledPath ? pathToFileURL(item.bundledPath).href : null,
    }));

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
        translationStats: transStatsPayload
          ? {
              entryCount: transStatsPayload.entryCount,
              patternCount: transStatsPayload.patternCount,
              customCount: transStatsPayload.customCount,
            }
          : { entryCount: 0, patternCount: 0, customCount: 0 },
        translationPreview: buildPreviewStrings(
          s.translationEnabled ? s.translationLang : 'off',
          s.translationCustomGlossary || ''
        ),
        cssThemes: cssThemeManager.listThemes(),
        themesDir: paths.themesDir,
      },
      prompts: promptVault.list(),
      labs: cyberLabs.getAll(),
      rpg: stardustRpg.getSnapshot(),
      deck: tacticalDeckService ? tacticalDeckService.getStatus() : { enabled: false, url: '', qrSvg: '', token: '' },
      openRgb: openRgbClient.getStatus(),
      context: contextMonitor.snapshot,
      defaultCompactTemplate: DEFAULT_COMPACT_TEMPLATE,
      cat: catService ? catService.getSnapshot() : null,
      hachimi: hachimiService ? hachimiService.getState() : null,
      pluginStatus: checkHachimiPluginInstalled(),
      startupManagerAvailable: Boolean(findStartupManagerExe()),
    };
  }

  function pushHubState() {
    if (hubWin && !hubWin.isDestroyed()) {
      hubWin.webContents.send('tools:state', buildFullSnapshot());
    }
    rebuildTrayMenu();
  }

  function openHub(tab) {
    if (tab) {
      hubCfg = updateHubConfig({ activeTab: tab }, paths.hubSettingsPath);
    }
    if (hubWin && !hubWin.isDestroyed()) {
      hubWin.show();
      hubWin.focus();
      pushHubState();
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
      backgroundColor: '#12101c',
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
      }
    });
    hubWin.on('closed', () => {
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

  function rebuildTrayMenu() {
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
    const cssThemesList = cssThemeManager.listThemes();
    const activeCssSet = new Set(s.activeCssThemes || []);
    const promptList = promptVault.list().slice(0, 8);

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
              const next = skinSettings.update({ enabled: !s.enabled });
              hubCfg = updateHubConfig({ skinEnabled: next.enabled }, paths.hubSettingsPath);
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
              ...cssThemeManager.listThemes().map((t) => ({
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
          { label: '打开 UI 配色与 Willow 精修…', click: () => openHub('colors') },
          { label: '打开全局字体设置…', click: () => openHub('fonts') },
          { label: '打开全局翻译设置…', click: () => openHub('translation') },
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
            label: '📱 开启手机扫码 LCARS 星舰战术副屏 (宇宙八)',
            type: 'checkbox',
            checked: Boolean(cyberLabs.get('tacticalDeckEnabled')),
            click: async () => {
              const nextOn = !cyberLabs.get('tacticalDeckEnabled');
              cyberLabs.update({ tacticalDeckEnabled: nextOn });
              await syncSpatialServices();
              pushHubState();
              if (nextOn) openHub('labs');
            },
          },
          {
            label: '⌨️ 启用 OpenRGB 实体键盘神光同步 (宇宙八)',
            type: 'checkbox',
            checked: Boolean(cyberLabs.get('openRgbEnabled')),
            click: async () => {
              cyberLabs.update({ openRgbEnabled: !cyberLabs.get('openRgbEnabled') });
              await syncSpatialServices();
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
          { label: '停靠左下角', click: () => catService.dock('left') },
          { label: '停靠右下角', click: () => catService.dock('right') },
          { label: '重置位置', click: () => catService.reset() },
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
              pushHubState();
            },
          },
          { label: '📍 召唤回右下角', click: () => hachimiService.sendCommand('resetPosition') },
          { label: '📊 模型消耗与缓存统计', click: () => hachimiService.sendCommand('openStats') },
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
          { type: 'separator' },
          { label: '✨ 召唤测试子代理', click: () => hachimiService.spawnTestSubagent() },
          { label: '🧹 清空当前子代理', click: () => hachimiService.clearSubagents() },
        ],
      },
      { type: 'separator' },
      {
        label: '🔗 一键连接 / 修复 Antigravity',
        click: () => {
          if (!launchStartupManager(['--connect'])) openHub('system');
        },
      },
      {
        label: '🚀 开机自启与宿主联动设置',
        click: () => {
          if (!launchStartupManager([])) openHub('system');
        },
      },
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
      const cur = skinSettings.getAll();
      const nextList = cur.activeCssThemes.includes(res.theme.id)
        ? cur.activeCssThemes
        : [...cur.activeCssThemes, res.theme.id];
      const next = skinSettings.update({ activeCssThemes: nextList });
      await hostController.update(next);
    }
    rebuildTrayMenu();
    return { ...buildFullSnapshot(), cssThemeResult: res };
  }

  async function insertPromptTextOrCopy(content) {
    const text = String(content || '').trim();
    if (!text) return { ok: false, error: '内容为空' };
    const hostRes = await hostController.insertPromptToHost(text);
    if (hostRes?.ok) return { ok: true, method: 'host' };
    try {
      clipboard.writeText(text);
      return { ok: true, method: 'clipboard', fallbackReason: hostRes?.reason || 'disconnected' };
    } catch {
      return { ok: false, error: '写入剪贴板失败' };
    }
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

  const trustedHub = (e) => hubWin && !hubWin.isDestroyed() && e.sender === hubWin.webContents;

  ipcMain.handle('tools:get', (e) => (trustedHub(e) ? buildFullSnapshot() : null));
  ipcMain.handle('tools:set-tab', (e, tab) => {
    if (!trustedHub(e)) return null;
    hubCfg = updateHubConfig({ activeTab: tab }, paths.hubSettingsPath);
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:skin-save', async (e, partial) => {
    if (!trustedHub(e)) return null;
    const allowedKeys = [
      'enabled', 'wallpaperEnabled', 'outputMode', 'fit', 'scrim', 'opacity',
      'positionX', 'positionY', 'zoom', 'customWallpapers', 'activeWallpaper',
      'includeBuiltinInRotation', 'rotationEnabled', 'rotationIntervalMinutes',
      'rotationOrder', 'carouselVideoAdvance', 'videoMuted', 'videoVolume',
      'videoPauseWhenHidden', 'uiColorCustomEnabled', 'uiPreset', 'uiPalettes',
      'greetingsEnabled', 'greetingsOrder', 'greetingsList',
      'fontEnabled', 'fontPreset', 'fontCustomFile', 'fontCustomName',
      'fontScale', 'fontApplyToCode',
      'translationEnabled', 'translationLang', 'translationTranslateAttrs', 'translationCustomGlossary',
      'activeCssThemes', 'willowMaxWidthEnabled', 'willowMaxWidthPx', 'willowTopAccentLine',
      'willowSlimScrollbar', 'timelineRailEnabled', 'composerQuickBtnEnabled',
    ];
    const clean = Object.fromEntries(Object.entries(partial || {}).filter(([k]) => allowedKeys.includes(k)));
    const next = skinSettings.update(clean);
    if ('enabled' in clean) hubCfg = updateHubConfig({ skinEnabled: next.enabled }, paths.hubSettingsPath);
    await hostController.update(next);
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
  ipcMain.handle('tools:prompt-insert', async (e, content) => (trustedHub(e) ? insertPromptTextOrCopy(content) : null));
  ipcMain.handle('tools:prompt-fuse', async (e, ids, insertNow) => {
    if (!trustedHub(e)) return null;
    const idList = Array.isArray(ids) ? ids : [];
    const all = promptVault.list();
    const picked = idList.map((id) => all.find((c) => c.id === id)).filter(Boolean);
    const fused = fusePromptCards(picked);
    if (!fused.ok) return { ok: false, error: fused.error, state: buildFullSnapshot() };
    stardustRpg.award('prompt-fusion');
    let insertRes = null;
    if (insertNow !== false) {
      insertRes = await insertPromptTextOrCopy(fused.fusedPrompt);
    }
    pushHubState();
    return { ok: true, fused, insertRes, state: buildFullSnapshot() };
  });
  ipcMain.handle('tools:export-conversation', async (e, opts) => (trustedHub(e) ? exportConversationWithDialog(opts || {}) : null));

  ipcMain.handle('tools:labs-save', async (e, partial) => {
    if (!trustedHub(e)) return null;
    cyberLabs.update(partial || {});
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
  ipcMain.handle('tools:deck-rotate-token', (e) => {
    if (!trustedHub(e)) return null;
    tacticalDeckService?.rotateToken();
    return buildFullSnapshot();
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
  ipcMain.handle('tools:rpg-roll-gacha', (e) => {
    if (!trustedHub(e)) return null;
    const res = stardustRpg.rollGacha();
    if (res.ok) {
      catService?.setCosmetics(res.snapshot.equippedDetails);
      rebuildTrayMenu();
    }
    return { ...buildFullSnapshot(), gachaResult: res };
  });
  ipcMain.handle('tools:rpg-equip', (e, slot, itemId) => {
    if (!trustedHub(e)) return null;
    const res = stardustRpg.equipItem(slot, itemId || null);
    if (res.ok) {
      catService?.setCosmetics(res.snapshot.equippedDetails);
      rebuildTrayMenu();
    }
    return { ...buildFullSnapshot(), equipResult: res };
  });

  ipcMain.handle('tools:cat-toggle', (e, nextVal) => {
    if (!trustedHub(e)) return null;
    hubCfg = updateHubConfig({ catPetEnabled: Boolean(nextVal) }, paths.hubSettingsPath);
    catService.setEnabled(hubCfg.catPetEnabled);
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
    else if (cmd === 'reset') catService.reset();
    else if (cmd === 'preview-reaction') catService.previewReaction();
    else if (cmd === 'quota-refresh') catService.openNativeQuota();
    else if (cmd === 'refresh') catService.refresh();
    else if (cmd === 'open-context') catService.openContextPage();
    else if (cmd === 'open-status') catService.openStatusPage();
    return buildFullSnapshot();
  });

  ipcMain.handle('tools:hachimi-toggle', (e, nextVal) => {
    if (!trustedHub(e)) return null;
    hubCfg = updateHubConfig({ hachimiPetEnabled: Boolean(nextVal) }, paths.hubSettingsPath);
    hachimiService.setEnabled(hubCfg.hachimiPetEnabled);
    rebuildTrayMenu();
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:hachimi-save', (e, partial) => {
    if (!trustedHub(e)) return null;
    if (partial && 'clickThroughLocked' in partial) {
      hachimiService.setClickThroughLocked(Boolean(partial.clickThroughLocked));
    }
    const clean = Object.fromEntries(
      Object.entries(partial || {}).filter(([k]) => ['scheme', 'outfit', 'roam', 'scale', 'opacity', 'soundOn'].includes(k))
    );
    if (Object.keys(clean).length) hachimiService.updateSettings(clean);
    rebuildTrayMenu();
    return buildFullSnapshot();
  });
  ipcMain.handle('tools:hachimi-command', (e, cmd) => {
    if (!trustedHub(e)) return null;
    if (cmd === 'resetPosition' || cmd === 'openStats' || cmd === 'openHudSettings') hachimiService.sendCommand(cmd);
    else if (cmd === 'spawnTestSubagent') hachimiService.spawnTestSubagent();
    else if (cmd === 'clearSubagents') hachimiService.clearSubagents();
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
      if (drop.ok) cyberBus.emitStardustDrop(drop);
      cyberBus.triggerCompactSingularity({ source: 'copy-compact' });
      if (cyberLabs.get('shaderEnabled')) {
        hostController?.triggerHostEffect('blackhole').catch(() => {});
      }
      pushHubState();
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

  ipcMain.handle('tools:system-action', (e, action) => {
    if (!trustedHub(e)) return false;
    if (action === 'connect') return launchStartupManager(['--connect']);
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
      () => pushHubState(),
      {
        mediaServer,
        hint: () => hostGuard.hint,
        getPromptCards: () => promptVault.list(),
        getCyberLabs: () => ({
          ...cyberLabs.getAll(),
          shaderAlertLevel: contextMonitor.snapshot?.online ? (contextMonitor.snapshot.level || 'normal') : 'normal',
        }),
        onHostAction: (action) => {
          if (action?.type === 'export-chat') {
            exportConversationWithDialog({ format: action.format, domTurns: action.turns }).catch(() => {});
          } else if (action?.type === 'open-hub') {
            openHub(action.tab || 'enhance');
          } else if (action?.type === 'cyber-combo') {
            cyberBus.emitHostSignal({ kind: 'combo', count: action.count, source: action.source });
            const drop = stardustRpg.award('combo-50');
            if (drop.ok) {
              cyberBus.emitStardustDrop(drop);
              pushHubState();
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
        const drop = stardustRpg.award('compact');
        if (drop.ok) cyberBus.emitStardustDrop(drop);
        if (cyberLabs.get('shaderEnabled')) {
          hostController?.triggerHostEffect('blackhole').catch(() => {});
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
        if (drop.ok) cyberBus.emitStardustDrop(drop);
        if (cyberLabs.get('petParkourEnabled')) {
          executePetStunt('turn_done').catch(() => {});
        }
        pushHubState();
      },
      onStateChange: (snap) => {
        const phase = snap?.agentActivity?.phase || 'idle';
        if (cyberLabs.get('openRgbEnabled')) {
          openRgbClient.setPhase(phase).catch(() => {});
        }
        pushHubState();
      },
    });
    catService.start();

    hachimiService = createHachimiPetService({
      enabled: hubCfg.hachimiPetEnabled && !process.argv.includes('--no-pets'),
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
            openRgbClient.setPhase('success').catch(() => {});
          } else if (ev.kind === 'exec-error') {
            executePetStunt('error_slap').catch(() => {});
            openRgbClient.setPhase('error').catch(() => {});
          } else if (ev.kind === 'read') {
            catService?.performParkourJump?.('scrollbar');
          }
        }
      },
    });

    ballOverlayService = createBallOverlayService();
    tacticalDeckService = createTacticalDeckService({
      getSnapshot: () => {
        const ctx = contextMonitor.snapshot || {};
        const catSnap = catService?.getSnapshot?.() || {};
        return {
          contextPct: ctx.online ? ctx.contextPercent : null,
          fiveHour: catSnap.quotaWindows?.fiveHour ?? null,
          weekly: catSnap.quotaWindows?.weekly ?? null,
          phase: catSnap.agentActivity?.phase || 'offline',
          stardust: stardustRpg.getSnapshot().balance,
          shaderEnabled: Boolean(cyberLabs.get('shaderEnabled')),
        };
      },
      onAction: async (act) => {
        if (act === 'compact') {
          const txt = buildHighFidelityCompactPrompt({ customTemplate: catService?.getSnapshot()?.settings?.compactPromptTemplate });
          const ins = await insertPromptTextOrCopy(txt);
          stardustRpg.award('compact');
          if (cyberLabs.get('shaderEnabled')) {
            hostController?.triggerHostEffect('blackhole').catch(() => {});
          }
          executePetStunt('compact_done').catch(() => {});
          pushHubState();
          return { ok: true, message: ins?.method === 'host' ? '🚨 已直接填入高保真 /compact 并释放黑洞奇点！' : '🚨 已复制高保真 /compact 指令到桌面剪贴板！' };
        }
        if (act === 'toss-ball') {
          await executePetStunt('toss-ball', { label: '📱 舰长远程投喂球' });
          return { ok: true, message: '🐾 星语猫娘与哈基米正在桌面上抛接代码球！' };
        }
        if (act === 'export-report') {
          const domRes = await hostController?.extractHostConversation?.();
          const exp = exportConversation({ format: 'markdown', domTurns: domRes?.turns || [] });
          if (!exp.ok) return { ok: false, message: exp.error || '当前暂无可导出的对话' };
          const exportDir = path.join(paths.rootDir, 'exports');
          fs.mkdirSync(exportDir, { recursive: true });
          const outPath = path.join(exportDir, exp.suggestedFileName);
          fs.writeFileSync(outPath, exp.content, 'utf8');
          return { ok: true, message: `📝 已导出 ${exp.turnCount} 轮战报至 ~/.antigravity-tools/exports/` };
        }
        if (act === 'toggle-shader') {
          const nextVal = !cyberLabs.get('shaderEnabled');
          cyberLabs.update({ shaderEnabled: nextVal });
          await hostController?.update(skinSettings.getAll());
          pushHubState();
          return { ok: true, message: nextVal ? '🛡️ 已开启宿主护眼 GPU 结界' : '🛡️ 已关闭宿主 GPU 结界' };
        }
        return { ok: false, message: '未知动作' };
      },
    });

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
      onDispatchPrompt: async (promptText) => {
        stardustRpg.award('prompt-fusion');
        const res = await insertPromptTextOrCopy(promptText);
        pushHubState();
        return res;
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
    cssThemeManager.stopWatching();
    hostGuard.stop();
    contextMonitor.stop();
    try { catService?.stop(); } catch {}
    try { hachimiService?.stop(); } catch {}
    try { liveToolWatcher?.stop(); } catch {}
    try { pixelRtsService?.stop(); } catch {}
    try { codeGalaxyService?.stop(); } catch {}
    try { ballOverlayService?.stop(); } catch {}
    try { openRgbClient?.stop(); } catch {}
    Promise.allSettled([
      hostController ? hostController.stop() : Promise.resolve(),
      tacticalDeckService ? tacticalDeckService.stop() : Promise.resolve(),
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
