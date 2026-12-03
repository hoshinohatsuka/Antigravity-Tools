const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, clipboard, shell } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const { ensureToolsDataDir, readHubConfig, updateHubConfig } = require('./migration.cjs');
const { DreamSkinSettings, DEFAULT_SETTINGS, UI_PRESETS, DEFAULT_GREETINGS } = require('../Antigravity-Dream-Skin/src/domain/settings.cjs');
const { DreamSkinThemeLoader } = require('../Antigravity-Dream-Skin/src/domain/theme-loader.cjs');
const { LoopbackMediaServer } = require('../Antigravity-Dream-Skin/src/domain/media-server.cjs');
const { HostController } = require('../Antigravity-Dream-Skin/src/domain/host-controller.cjs');
const { HostGuard } = require('../shared/host-guard.cjs');
const { ContextMonitor, DEFAULT_COMPACT_TEMPLATE, buildHighFidelityCompactPrompt } = require('../shared/context-monitor.cjs');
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
  const loader = new DreamSkinThemeLoader({ rootDir: path.join(ROOT, 'Antigravity-Dream-Skin') });
  const contextMonitor = new ContextMonitor();
  const hostGuard = new HostGuard({
    onEvent: () => {
      try { hostController.tick(); } catch {}
    },
  });

  let hostController = null;
  let catService = null;
  let hachimiService = null;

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
      },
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
          { type: 'separator' },
          { label: '打开壁纸与 UI 配色面板…', click: () => openHub('colors') },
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
  ipcMain.handle('tools:skin-refresh', async (e) => {
    if (!trustedHub(e)) return null;
    await hostController.tick();
    return buildFullSnapshot();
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
        onRotate: (activeWallpaper) => {
          skinSettings.update({ activeWallpaper });
          pushHubState();
        },
      }
    );

    contextMonitor.on('change', () => pushHubState());
    contextMonitor.start();

    catService = createCatWidgetService({
      dataDir: paths.catDir,
      contextMonitor,
      enabled: hubCfg.catPetEnabled && !process.argv.includes('--no-pets'),
      onOpenSettings: () => openHub('pets'),
      onOpenMenu: () => tray?.popUpContextMenu(),
      onStateChange: () => pushHubState(),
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
    hostGuard.stop();
    contextMonitor.stop();
    try { catService?.stop(); } catch {}
    try { hachimiService?.stop(); } catch {}
    Promise.allSettled([
      hostController ? hostController.stop() : Promise.resolve(),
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
