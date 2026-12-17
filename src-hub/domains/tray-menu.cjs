/**
 * @file Unified system tray menu template builder extracted from src-hub/main.cjs (P5 modularization).
 * Preserves 100% behavior equivalence with explicit context injection.
 */

const { TRANSLATION_LANGS } = require('../../Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs');
const { DEFAULT_SKINS } = require('../../Antigravity-Physics-Pet/electron/tuning-meta.cjs');
const {
  updateHubConfig,
  hasActiveHostFeatures,
  countActiveHostFeatures,
} = require('../migration.cjs');

const HACHIMI_TRAY_SCHEMES = Object.freeze([
  ['astral', '星瞳紫 (Astral)'],
  ['sakura', '樱桃粉 (Sakura)'],
  ['azure', '苍穹蓝 (Azure)'],
  ['emerald', '森灵翠 (Emerald)'],
  ['amber', '流光金 (Amber)'],
  ['crimson', '绯夜红 (Crimson)'],
  ['arctic', '霜月银 (Arctic)'],
  ['obsidian', '暗夜黑 (Obsidian)'],
]);

function buildTrayMenuTemplate(ctx) {
  const {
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
    updater,
    getHubCfg,
    setHubCfg,
    getHostController,
    getCatService,
    getHachimiService,
    getPhysicsPetService,
    getHakimi3DService,
    getHakimiLoopService,
    getMischiefCatService,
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
    markQuitting,
  } = ctx;

  const hasUpdate = Boolean(updater?.hasUpdate && updater?.latestVersion);
  const updateBullets = Array.isArray(updater?.releaseBullets) ? updater.releaseBullets.slice(0, 3) : [];

  return [
    ...(hasUpdate
      ? [{
          label: `🔴 发现新版本 v${updater.latestVersion}`,
          submenu: [
            ...(updateBullets.length
              ? updateBullets.map((line) => ({ label: `• ${line}`, enabled: false }))
              : [{ label: '• 点击下方打开主控台查看更新日志', enabled: false }]),
            { type: 'separator' },
            { label: '⬆ 前往主控台升级 / 下载安装包', click: () => openHub('system') },
          ],
        }, { type: 'separator' }]
      : []),
    { label: `${hasUpdate ? '🔴 ' : ''}🛠 打开 Antigravity-tools 主控台`, click: () => openHub() },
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
            if (!s.enabled && getHubCfg().hostDetached && p && hasActiveHostFeatures(p)) {
              await restoreHostFromMemory({ forceSkinEnabled: true });
              pushHubState();
              return;
            }
            const next = skinSettings.update({ enabled: !s.enabled });
            setHubCfg(updateHubConfig({ skinEnabled: next.enabled, hostDetached: false }, paths.hubSettingsPath));
            await getHostController()?.update(next);
            pushHubState();
          },
        },
        {
          label: '启用新建项目自定义欢迎语',
          type: 'checkbox',
          checked: Boolean(s.greetingsEnabled),
          click: async () => {
            const next = skinSettings.update({ greetingsEnabled: !s.greetingsEnabled });
            await getHostController()?.update(next);
            pushHubState();
          },
        },
        {
          label: '显示新会话欢迎页 3 张快捷卡',
          type: 'checkbox',
          checked: Boolean(s.welcomeCardsEnabled),
          click: async () => {
            const next = skinSettings.update({ welcomeCardsEnabled: !s.welcomeCardsEnabled });
            await getHostController()?.update(next);
            pushHubState();
          },
        },
        {
          label: '切换下一张壁纸 / 视频',
          click: async () => {
            const nextId = loader.nextWallpaper(skinSettings.getAll(), 1);
            const next = skinSettings.update({ activeWallpaper: nextId });
            await getHostController()?.update(next);
            pushHubState();
          },
        },
        {
          label: '视频壁纸静音',
          type: 'checkbox',
          checked: s.videoMuted !== false,
          click: async () => {
            const next = skinSettings.update({ videoMuted: !(s.videoMuted !== false) });
            await getHostController()?.update(next);
            pushHubState();
          },
        },
        {
          label: '🔤 启用 Antigravity 全局字体',
          type: 'checkbox',
          checked: Boolean(s.fontEnabled),
          click: async () => {
            const next = skinSettings.update({ fontEnabled: !s.fontEnabled });
            await getHostController()?.update(next);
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
              await getHostController()?.update(next);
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
            await getHostController()?.update(next);
            pushHubState();
          },
        },
        {
          label: '窗口顶部极细主题流光线 (Willow)',
          type: 'checkbox',
          checked: Boolean(s.willowTopAccentLine),
          click: async () => {
            const next = skinSettings.update({ willowTopAccentLine: !s.willowTopAccentLine });
            await getHostController()?.update(next);
            pushHubState();
          },
        },
        {
          label: '细腻窄滚动条与高亮跟随 (Willow)',
          type: 'checkbox',
          checked: Boolean(s.willowSlimScrollbar),
          click: async () => {
            const next = skinSettings.update({ willowSlimScrollbar: !s.willowSlimScrollbar });
            await getHostController()?.update(next);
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
            await getHostController()?.update(next);
            pushHubState();
          },
        },
        {
          label: '输入框旁快捷浮层图标 (✦)',
          type: 'checkbox',
          checked: Boolean(s.composerQuickBtnEnabled),
          click: async () => {
            const next = skinSettings.update({ composerQuickBtnEnabled: !s.composerQuickBtnEnabled });
            await getHostController()?.update(next);
            pushHubState();
          },
        },
        { type: 'separator' },
        { label: '打开 BetterGravity 增强面板…', click: () => openHub('bettergravity') },
      ],
    },
    {
      label: '🎭 社区 6 主题快切',
      submenu: [
        ...[
          ['off', '关闭社区主题（原生）'],
          ['google', 'Google 棱镜 (Google)'],
          ['nebula', '星云紫 (Nebula)'],
          ['kanagawa', '浮世绘·神奈川 (Kanagawa)'],
          ['bauhaus', '包豪斯三原色 (Bauhaus)'],
          ['claude', 'Claude 暖纸 (Claude)'],
          ['edgerunners', '边缘行者 (Cyberpunk Edgerunners)'],
        ].map(([id, label]) => ({
          label,
          type: 'radio',
          checked: (s.communityThemeId || 'off') === id,
          click: async () => {
            const next = skinSettings.update({
              communityThemeId: id,
              ...(id !== 'off' ? { enabled: true } : {}),
            });
            setHubCfg(updateHubConfig({ skinEnabled: next.enabled, hostDetached: false }, paths.hubSettingsPath));
            persistBoundHostProfile?.({ forceSkinData: next });
            await getHostController()?.update(next);
            rebuildTrayMenu?.();
            pushHubState?.(true);
          },
        })),
        { type: 'separator' },
        {
          label: '🎨 在主题与配色页详细配置…',
          click: () => openHub?.('colors'),
        },
      ],
    },
    {
      label: '💎 哈基米玻璃材质主题快切',
      submenu: [
        ...[
          ['off', '关闭哈基米玻璃主题'],
          ['crystal', '💎 晶曜蓝粉 (Crystal)'],
          ['velvet', '🎀 丝绒暗紫 (Velvet)'],
          ['aurora', '🌌 极光虹彩 (Aurora)'],
        ].map(([id, label]) => ({
          label,
          type: 'radio',
          checked: (s.hakimiThemePreset || 'off') === id,
          click: async () => {
            const next = skinSettings.update({
              hakimiThemePreset: id,
              ...(id !== 'off' ? { enabled: true } : {}),
            });
            setHubCfg(updateHubConfig({ skinEnabled: next.enabled, hostDetached: false }, paths.hubSettingsPath));
            persistBoundHostProfile?.({ forceSkinData: next });
            await getHostController()?.update(next);
            rebuildTrayMenu?.();
            pushHubState?.(true);
          },
        })),
        { type: 'separator' },
        {
          label: '🖼 应用哈基米星海动态壁纸',
          click: async () => {
            const next = skinSettings.update({ enabled: true, wallpaperEnabled: true, activeWallpaper: 'hakimi-starlight-video' });
            setHubCfg(updateHubConfig({ skinEnabled: true, hostDetached: false }, paths.hubSettingsPath));
            persistBoundHostProfile?.({ forceSkinData: next });
            await getHostController()?.update(next);
            rebuildTrayMenu?.();
            pushHubState?.(true);
          },
        },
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
            await getHostController()?.update(next);
            pushHubState();
          },
        },
        {
          label: '输入框旁快捷浮层图标 (✦)',
          type: 'checkbox',
          checked: Boolean(s.composerQuickBtnEnabled),
          click: async () => {
            const next = skinSettings.update({ composerQuickBtnEnabled: !s.composerQuickBtnEnabled });
            await getHostController()?.update(next);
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
            await getHostController()?.update(skinSettings.getAll());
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
            await getHostController()?.update(skinSettings.getAll());
            pushHubState();
          },
        },
        {
          label: '🌀 立即在宿主试放黑洞坍缩奇点',
          enabled: Boolean(cyberLabs.get('shaderEnabled')),
          click: async () => {
            await getHostController()?.triggerHostEffect('blackhole');
          },
        },
        {
          label: `🎰 快速祈愿扭蛋一发 (消耗 100✦ · 剩 ${stardustRpg.getSnapshot().balance}✦)`,
          enabled: stardustRpg.getSnapshot().balance >= 100,
          click: () => {
            const res = stardustRpg.rollGacha();
            if (res.ok) getCatService()?.setCosmetics(res.snapshot.equippedDetails);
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
          checked: Boolean(getCatService()?.isEnabled()),
          click: () => {
            const catSvc = getCatService();
            if (!catSvc) return;
            const nextVal = !catSvc.isEnabled();
            const nextHub = updateHubConfig({ catPetEnabled: nextVal }, paths.hubSettingsPath);
            setHubCfg(nextHub);
            catSvc.setEnabled(nextVal);
            persistBoundHostProfile({ forceHubData: nextHub });
            pushHubState();
          },
        },
        { label: actLabel, click: () => getCatService()?.openStatusPage() },
        { label: ctxLabel, click: () => getCatService()?.openContextPage() },
        {
          label: '📋 复制高保真压缩指令',
          click: () => { getCatService()?.copyCompactPrompt(); },
        },
        { type: 'separator' },
        {
          label: '仅在 Antigravity 窗口内显示',
          type: 'checkbox',
          checked: Boolean(catSnap?.settings?.hostWindowOnly),
          click: () => { getCatService()?.apply({ hostWindowOnly: !catSnap?.settings?.hostWindowOnly }); },
        },
        {
          label: '显示对话气泡',
          type: 'checkbox',
          checked: Boolean(catSnap?.settings?.bubbleOn),
          click: () => { getCatService()?.apply({ bubbleOn: !catSnap?.settings?.bubbleOn }); },
        },
        {
          label: '鼠标穿透 (Ctrl+Alt+Shift+G 恢复)',
          type: 'checkbox',
          checked: Boolean(catSnap?.settings?.clickThrough),
          click: () => { getCatService()?.apply({ clickThrough: !catSnap?.settings?.clickThrough }); },
        },
        {
          label: '📌 永久停靠左下角',
          type: 'checkbox',
          checked: catSnap?.settings?.dockLock === 'left',
          click: () => { getCatService()?.dock('left'); rebuildTrayMenu(); },
        },
        {
          label: '📌 永久停靠右下角',
          type: 'checkbox',
          checked: catSnap?.settings?.dockLock === 'right',
          click: () => { getCatService()?.dock('right'); rebuildTrayMenu(); },
        },
        {
          label: '📌 趴在输入框上沿',
          type: 'checkbox',
          checked: catSnap?.settings?.dockLock === 'composer',
          click: () => { getCatService()?.dock('composer'); rebuildTrayMenu(); },
        },
        {
          label: '🔓 取消停靠（5~10 分钟自由移动）',
          enabled: Boolean(catSnap?.settings?.dockLock),
          click: () => { getCatService()?.undock(); rebuildTrayMenu(); },
        },
        { label: '重置位置', click: () => { getCatService()?.reset(); rebuildTrayMenu(); } },
      ],
    },
    {
      label: '🐳 哈基米桌宠',
      submenu: [
        {
          label: '显示哈基米桌宠（支持双宠共存）',
          type: 'checkbox',
          checked: Boolean(getHachimiService()?.isEnabled()),
          click: () => {
            const hSvc = getHachimiService();
            if (!hSvc) return;
            const nextVal = !hSvc.isEnabled();
            const nextHub = updateHubConfig({ hachimiPetEnabled: nextVal }, paths.hubSettingsPath);
            setHubCfg(nextHub);
            hSvc.setEnabled(nextVal);
            persistBoundHostProfile({ forceHubData: nextHub });
            pushHubState();
          },
        },
        { label: '📍 召唤回右下角', click: () => getHachimiService()?.sendCommand('resetPosition') },
        { label: '📊 模型消耗与缓存统计', click: () => getHachimiService()?.sendCommand('openStats') },
        { label: '🔤 头顶文字设置…', click: () => getHachimiService()?.sendCommand('openHudSettings') },
        {
          label: '📏 桌宠大小',
          submenu: [0.5, 0.65, 0.8, 0.95, 1.1].map((sc) => ({
            label: `${Math.round(sc * 100)}%`,
            type: 'radio',
            checked: Math.abs(Number(hs.scale ?? 0.95) - sc) < 0.04,
            click: () => getHachimiService()?.updateSettings({ scale: sc }),
          })),
        },
        {
          label: '👻 桌宠透明度',
          submenu: [1, 0.8, 0.6, 0.4].map((op) => ({
            label: `${Math.round(op * 100)}%`,
            type: 'radio',
            checked: Math.abs(Number(hs.opacity ?? 1) - op) < 0.05,
            click: () => getHachimiService()?.updateSettings({ opacity: op }),
          })),
        },
        {
          label: '🎨 切换哈基米配色',
          submenu: HACHIMI_TRAY_SCHEMES.map(([id, label]) => ({
            label,
            type: 'radio',
            checked: hs.scheme === id || (id === 'astral' && hs.scheme === 'gemini'),
            click: () => getHachimiService()?.updateSettings({ scheme: id, outfit: 'maid' }),
          })),
        },
        {
          label: '🤖 按模型自动换色',
          type: 'checkbox',
          checked: Boolean(hs.autoSchemeByModel),
          click: (item) => getHachimiService()?.updateSettings({ autoSchemeByModel: item.checked }),
        },
        {
          label: '🚶 允许自由散步',
          type: 'checkbox',
          checked: hs.roam === 'free',
          click: (item) => getHachimiService()?.updateSettings({ roam: item.checked ? 'free' : 'off' }),
        },
        {
          label: '🔊 开启音效',
          type: 'checkbox',
          checked: hs.soundOn !== false,
          click: (item) => getHachimiService()?.updateSettings({ soundOn: item.checked }),
        },
        {
          label: '🔒 鼠标完全穿透 (Alt+Shift+W)',
          type: 'checkbox',
          checked: Boolean(hachimiState?.clickThroughLocked),
          click: (item) => getHachimiService()?.setClickThroughLocked(item.checked),
        },
        {
          label: '🪶 使用 Win32 WebView2 轻量壳',
          type: 'checkbox',
          enabled: Boolean(hachimiState?.webview2Available),
          checked: hachimiState?.shellMode === 'webview2',
          click: (item) => {
            const nextMode = item.checked ? 'webview2' : 'electron';
            setHubCfg(updateHubConfig({ hachimiShellMode: nextMode }, paths.hubSettingsPath));
            getHachimiService()?.setShellMode(nextMode);
            pushHubState();
          },
        },
        { label: '🔄 刷新桌宠界面', click: () => getHachimiService()?.reloadOverlay() },
        { type: 'separator' },
        { label: '✨ 召唤测试子代理', click: () => getHachimiService()?.spawnTestSubagent() },
        { label: '🧹 清空当前子代理', click: () => getHachimiService()?.clearSubagents() },
      ],
    },
    ...((() => {
      const pSvc = getPhysicsPetService?.();
      const pState = pSvc?.getState?.() || null;
      const pSkins = Array.isArray(pState?.skins) && pState.skins.length ? pState.skins : DEFAULT_SKINS;
      const pEnabled = Boolean(pSvc?.isEnabled?.());
      const curSkin = pState?.skin || 'clawd';
      return [{
        label: '⚡ 物理桌宠',
        submenu: [
          {
            label: '启用物理桌宠（Physics Clawd · 10套皮肤）',
            type: 'checkbox',
            checked: pEnabled,
            click: () => {
              if (!pSvc) return;
              const nextVal = !pSvc.isEnabled();
              const nextHub = updateHubConfig({ physicsPetEnabled: nextVal }, paths.hubSettingsPath);
              setHubCfg(nextHub);
              Promise.resolve(pSvc.setEnabled(nextVal)).then(() => {
                persistBoundHostProfile?.({ forceHubData: nextHub });
                rebuildTrayMenu?.();
                pushHubState?.(true);
              }).catch(() => {});
            },
          },
          {
            label: '🎨 切换皮肤',
            submenu: pSkins.map((sk) => ({
              label: sk.name || sk.id,
              type: 'radio',
              checked: curSkin === sk.id,
              click: () => pSvc?.setSkin?.(sk.id),
            })),
          },
          { label: '📏 放大一点', enabled: pEnabled, click: () => pSvc?.stepScale?.(1) },
          { label: '📏 缩小一点', enabled: pEnabled, click: () => pSvc?.stepScale?.(-1) },
          { label: '📍 把桌宠叫回来', enabled: pEnabled, click: () => pSvc?.sendDebugCmd?.('reset') },
          { type: 'separator' },
          { label: '🎛 打开 78 项调教面板', click: () => pSvc?.openDebugWindow?.() },
          { label: '📅 打开小助手', click: () => pSvc?.openAssistantWindow?.() },
          { label: '👥 召唤搭档', enabled: pEnabled, click: () => pSvc?.sendDebugCmd?.('act', 'squad-one') },
          { label: '🧹 全部送回', enabled: pEnabled, click: () => pSvc?.sendDebugCmd?.('dismiss-extras') },
          { type: 'separator' },
          { label: '⚙ 在主控台管理', click: () => openHub?.('pets') },
        ],
      }];
    })()),
    ...((() => {
      const h3Svc = getHakimi3DService?.();
      const h3State = h3Svc?.getState?.() || null;
      const h3Enabled = Boolean(h3Svc?.isEnabled?.());
      const curSize = Number(h3State?.petSize || 100);
      return [{
        label: '🧊 哈基米 3D 骨骼桌宠',
        submenu: [
          {
            label: '启用哈基米 3D 骨骼桌宠 (Hakimi.glb)',
            type: 'checkbox',
            checked: h3Enabled,
            click: () => {
              if (!h3Svc) return;
              const nextVal = !h3Svc.isEnabled();
              const nextHub = updateHubConfig({ hakimi3dPetEnabled: nextVal }, paths.hubSettingsPath);
              setHubCfg(nextHub);
              Promise.resolve(h3Svc.setEnabled(nextVal)).then(() => {
                persistBoundHostProfile?.({ forceHubData: nextHub });
                rebuildTrayMenu?.();
                pushHubState?.(true);
              }).catch(() => {});
            },
          },
          { label: '📍 召唤 / 显示到桌面', click: () => { h3Svc?.openPetWindow?.(); } },
          { label: '🧲 召回宿主停靠位', enabled: h3Enabled, click: () => { h3Svc?.returnToDock?.(); } },
          { label: '😺 叫一声 (喵~)', enabled: h3Enabled, click: () => { h3Svc?.triggerAction?.('meow'); } },
          {
            label: '🔊 语音播报',
            type: 'checkbox',
            checked: h3State?.soundEnabled !== false,
            click: () => h3Svc?.setSoundEnabled?.(!(h3State?.soundEnabled !== false)),
          },
          {
            label: '📏 桌宠大小',
            submenu: [75, 90, 100, 115, 130, 150].map((pct) => ({
              label: `${pct}%`,
              type: 'radio',
              checked: curSize === pct,
              click: () => h3Svc?.setPetSize?.(pct),
            })),
          },
          { type: 'separator' },
          { label: '⚙ 在主控台管理', click: () => openHub?.('pets') },
        ],
      }];
    })()),
    ...((() => {
      const hlSvc = getHakimiLoopService?.();
      const hlState = hlSvc?.getState?.() || null;
      const hlEnabled = Boolean(hlSvc?.isEnabled?.());
      const curSize = Number(hlState?.petState?.sizePx || 240);
      return [{
        label: '🌟 哈基米 2D 精灵桌宠（Loop）',
        submenu: [
          {
            label: '启用哈基米 2D 精灵桌宠（59彩蛋 · 养成）',
            type: 'checkbox',
            checked: hlEnabled,
            click: () => {
              if (!hlSvc) return;
              const nextVal = !hlSvc.isEnabled();
              const nextHub = updateHubConfig({ hakimiLoopPetEnabled: nextVal }, paths.hubSettingsPath);
              setHubCfg(nextHub);
              Promise.resolve(hlSvc.setEnabled(nextVal)).then(() => {
                persistBoundHostProfile?.({ forceHubData: nextHub });
                rebuildTrayMenu?.();
                pushHubState?.(true);
              }).catch(() => {});
            },
          },
          { label: '🐾 打开 6 标签随身快捷面板', click: () => { hlSvc?.openQuickPanel?.('care'); } },
          { label: '🏆 查看 59 彩蛋图鉴', click: () => { hlSvc?.openQuickPanel?.('eggs'); } },
          { label: '🖐 摸头安慰', enabled: hlEnabled, click: () => { hlSvc?.dispatchAction?.('pat'); } },
          { label: '🍬 投喂抹茶小鱼干', enabled: hlEnabled, click: () => { hlSvc?.dispatchAction?.('feed', 'matcha'); } },
          { label: '🪄 逗猫星光棒', enabled: hlEnabled, click: () => { hlSvc?.dispatchAction?.('wand'); } },
          { label: '🐾 去桌边散步', enabled: hlEnabled, click: () => { hlSvc?.dispatchAction?.('stroll'); } },
          { label: '📌 贴回角落停机坪', enabled: hlEnabled, click: () => { hlSvc?.dispatchAction?.('dock'); } },
          {
            label: '📏 桌宠尺寸',
            submenu: [200, 240, 280].map((sz) => ({
              label: sz === 200 ? '小巧 (200px)' : sz === 240 ? '标准 (240px)' : '大号 (280px)',
              type: 'radio',
              checked: curSize === sz,
              click: () => hlSvc?.dispatchAction?.('setSize', sz),
            })),
          },
          { type: 'separator' },
          { label: '⚙ 在主控台管理', click: () => openHub?.('pets') },
        ],
      }];
    })()),
    ...((() => {
      const mcSvc = getMischiefCatService?.();
      const mcState = mcSvc?.getState?.() || null;
      const mcEnabled = Boolean(mcSvc?.isEnabled?.());
      const mcMischief = Boolean(mcState?.mischiefEnabled);
      const mcJailed = Boolean(mcState?.jailed);
      return [{
        label: '🍊 星海捣蛋小橘猫（DesktopGoose 重构）',
        submenu: [
          {
            label: '启用星海捣蛋小橘猫',
            type: 'checkbox',
            checked: mcEnabled,
            click: () => {
              if (!mcSvc) return;
              const nextVal = !mcSvc.isEnabled();
              const nextHub = updateHubConfig({ mischiefCatPetEnabled: nextVal }, paths.hubSettingsPath);
              setHubCfg(nextHub);
              Promise.resolve(mcSvc.setEnabled(nextVal)).then(() => {
                persistBoundHostProfile?.({ forceHubData: nextHub });
                rebuildTrayMenu?.();
                pushHubState?.(true);
              }).catch(() => {});
            },
          },
          {
            label: '😈 整蛊开关（默认关闭：拽弹窗 / 追光标）',
            type: 'checkbox',
            enabled: mcEnabled,
            checked: mcMischief,
            click: () => { void mcSvc?.setConfig?.({ mischiefEnabled: !mcMischief }); },
          },
          {
            label: '🐾 真实抢鼠标（仅整蛊期生效 · 最长 2.5 秒）',
            type: 'checkbox',
            enabled: mcEnabled,
            checked: Boolean(mcState?.realCursorSteal),
            click: () => { void mcSvc?.setConfig?.({ realCursorSteal: !mcState?.realCursorSteal }); },
          },
          {
            label: '📦 关进瓦楞纸箱禁闭笼',
            type: 'checkbox',
            enabled: mcEnabled,
            checked: mcJailed,
            click: () => { mcSvc?.toggleJail?.(); },
          },
          { type: 'separator' },
          { label: '📝 立刻拽一条橘猫便签', enabled: mcEnabled, click: () => { void mcSvc?.dragPopup?.({ kind: 'note' }); } },
          { label: '🖼️ 立刻拽一张橘猫梗图', enabled: mcEnabled, click: () => { void mcSvc?.dragPopup?.({ kind: 'meme' }); } },
          { label: '🖱️ 触发一次追光标恶作剧', enabled: mcEnabled, click: () => { mcSvc?.startCursorChasePrank?.({ manual: true }); } },
          { label: '🧹 一键清空全部弹窗 (Alt+Shift+E)', enabled: mcEnabled, click: () => { mcSvc?.clearPopups?.(); } },
          { label: '🐟 投喂星光小鱼干', enabled: mcEnabled, click: () => { mcSvc?.feedCrumbs?.(); } },
          {
            label: '🧶 桌面玩具箱',
            enabled: mcEnabled,
            submenu: [
              ['none', '收起玩具'],
              ['ball', '🧶 弹力毛线球'],
              ['stick', '🪶 逗猫棒'],
              ['laser', '🔴 激光红点'],
              ['bed', '🛏️ 午睡小窝'],
            ].map(([tid, tlbl]) => ({
              label: tlbl,
              type: 'radio',
              checked: (mcState?.activeToy || 'none') === tid,
              click: () => { void mcSvc?.setConfig?.({ activeToy: tid }); },
            })),
          },
          { label: '🎉 星尘礼花放逐并隐藏', enabled: mcEnabled, click: () => { void mcSvc?.banish?.('tray'); } },
          { type: 'separator' },
          { label: '⚙ 在主控台管理', click: () => openHub?.('pets') },
        ],
      }];
    })()),
    { type: 'separator' },
    ...((() => {
      const p = getRememberedHostProfile();
      return getHubCfg().hostDetached && p && hasActiveHostFeatures(p)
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
        if (getHubCfg().hostDetached && p && hasActiveHostFeatures(p)) {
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
        markQuitting();
        app.quit();
      },
    },
  ];
}

module.exports = {
  HACHIMI_TRAY_SCHEMES,
  buildTrayMenuTemplate,
};
