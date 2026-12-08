// P5 Regression & Guardrail Tests: Cohesive Domain Modularization of Hub Main & Renderer
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('P5-1: extracted Hub main domain modules load cleanly and buildTrayMenuTemplate produces valid Electron tray menu template', () => {
  const { HACHIMI_TRAY_SCHEMES, buildTrayMenuTemplate } = require(path.join(ROOT, 'src-hub/domains/tray-menu.cjs'));
  const { registerEnhanceAndMobileIpc } = require(path.join(ROOT, 'src-hub/domains/ipc-enhance-mobile.cjs'));

  assert.equal(HACHIMI_TRAY_SCHEMES.length, 8);
  assert.equal(typeof buildTrayMenuTemplate, 'function');
  assert.equal(typeof registerEnhanceAndMobileIpc, 'function');

  const tpl = buildTrayMenuTemplate({
    app: { quit() {} },
    dialog: { showMessageBox: async () => ({ response: 1 }) },
    shell: { openPath: async () => '' },
    paths: { hubSettingsPath: '', themesDir: '' },
    s: { enabled: true, videoMuted: true, activeCssThemes: [] },
    catSnap: { settings: { dockLock: 'left', bubbleOn: true } },
    hachimiState: { shellMode: 'electron', webview2Available: true, clickThroughLocked: false },
    hs: { scheme: 'astral', roam: 'free', scale: 0.95, opacity: 1, soundOn: true },
    actLabel: '💤 Agent 空闲',
    ctxLabel: '查看当前上下文 (24%)',
    cssThemesList: [{ id: 'builtin:midnight.css', name: 'Midnight', valid: true, builtin: true }],
    activeCssSet: new Set(['builtin:midnight.css']),
    promptList: [{ id: 'p1', title: 'Audit', category: 'Code', content: 'check' }],
    skinSettings: { getAll: () => ({}), update: (x) => x },
    loader: { nextWallpaper: () => 'builtin' },
    cyberLabs: { get: () => false, update() {}, setCodeGalaxy() {} },
    stardustRpg: { getSnapshot: () => ({ balance: 250 }), rollGacha: () => ({ ok: true, snapshot: { equippedDetails: {} } }) },
    mobileConnectManager: { getBridgeSnapshot: () => ({ active: false }), getEffectiveBridgePort: () => 28016 },
    getHubCfg: () => ({ hostDetached: false }),
    setHubCfg() {},
    getHostController: () => null,
    getCatService: () => ({ isEnabled: () => true }),
    getHachimiService: () => ({ isEnabled: () => true }),
    openHub() {},
    pushHubState() {},
    rebuildTrayMenu() {},
    toggleCssThemeById: async () => {},
    insertPromptTextOrCopy: async () => {},
    exportConversationWithDialog: async () => {},
    syncSpatialServices: async () => {},
    executePetStunt: async () => {},
    getRememberedHostProfile: () => null,
    restoreHostFromMemory: async () => {},
    persistBoundHostProfile() {},
    launchStartupManager: () => true,
    markQuitting() {},
  });

  assert.ok(Array.isArray(tpl) && tpl.length >= 10);
  assert.ok(tpl.some((item) => String(item.label || '').includes('星语猫娘桌宠')));
  assert.ok(tpl.some((item) => String(item.label || '').includes('哈基米桌宠')));
});

test('P5-2: registerEnhanceAndMobileIpc registers all 45 domain IPC channels and returns preset/fork flow controllers', () => {
  const { registerEnhanceAndMobileIpc } = require(path.join(ROOT, 'src-hub/domains/ipc-enhance-mobile.cjs'));
  const registered = new Map();

  const flows = registerEnhanceAndMobileIpc({
    ROOT,
    ipcMain: { handle(ch, fn) { registered.set(ch, fn); } },
    dialog: {},
    clipboard: { writeText() {} },
    shell: {},
    paths: { rootDir: ROOT, hubSettingsPath: '' },
    trustedHub: () => false,
    skinSettings: { get: () => false, getAll: () => ({}), update: (x) => x },
    cyberLabs: { getAll: () => ({}), update() {} },
    contextMonitor: { appDataDirs: [], snapshot: {} },
    byokStore: {},
    hiveAchievementStore: {},
    stardustRpg: {},
    forkTreeStore: {},
    gitCheckpointStore: {},
    mobileBridge: {},
    mobileConnectManager: {},
    scheduledTaskManager: {},
    selfUpdater: {},
    getHubWin: () => null,
    getHubCfg: () => ({}),
    setHubCfg() {},
    getOnboardingFsm: () => ({ getState: () => ({}) }),
    setOnboardingFsm() {},
    createHubOnboardingController: () => ({ getState: () => ({}), start() {} }),
    getHostController: () => null,
    getCatService: () => null,
    getHachimiService: () => null,
    getLiveToolWatcher: () => null,
    getCachedEpoch4State: () => ({ mcp: {}, asar: {} }),
    getCachedEpoch5State: () => ({ updater: {} }),
    refreshEpoch4Cache() {},
    refreshEpoch5Cache() {},
    getCachedWorkspaceGitStatus: () => ({}),
    getCachedCssThemes: () => [],
    syncSpatialServices: async () => {},
    persistBoundHostProfile() {},
    emitStardustDropNotice() {},
    rebuildTrayMenu() {},
    pushHubState() {},
    buildFullSnapshot: () => ({}),
  });

  assert.equal(registered.size, 45, 'Must register all 45 Enhance/Preset/Checkpoint/ASAR/Mobile/Sched/Updater IPC channels');
  assert.equal(typeof flows.executeForkChat, 'function');
  assert.equal(typeof flows.applyWorkspacePresetFlow, 'function');
  assert.equal(typeof flows.restoreWorkspacePresetFlow, 'function');
  // Untrusted sender must safely return null
  assert.equal(registered.get('tools:mcp-status')({}), null);
});

test('P5-3: extracted Hub renderer modules export accent token math, atmosphere controller, and Pro panel renderers cleanly', () => {
  const atmoTheme = require(path.join(ROOT, 'src-hub/renderer/hub-atmosphere-and-theme.cjs'));
  const proPanels = require(path.join(ROOT, 'src-hub/renderer/hub-pro-panels.cjs'));

  const darkTok = atmoTheme.computeHubAccentTokens('#2563eb', false);
  const lightTok = atmoTheme.computeHubAccentTokens('#2563eb', true);
  assert.match(darkTok.accent, /^#[0-9a-f]{6}$/i);
  assert.match(lightTok.strong, /^#[0-9a-f]{6}$/i);
  assert.equal(typeof proPanels.createHubProPanels, 'function');

  const mainLines = fs.readFileSync(path.join(ROOT, 'src-hub/main.cjs'), 'utf8').split(/\r?\n/).length;
  const rendLines = fs.readFileSync(path.join(ROOT, 'src-hub/renderer/renderer.cjs'), 'utf8').split(/\r?\n/).length;
  assert.ok(mainLines < 2800, `src-hub/main.cjs (${mainLines} lines) must stay decomposed < 2800 lines (down from 3773)`);
  assert.ok(rendLines < 3700, `src-hub/renderer/renderer.cjs (${rendLines} lines) must stay decomposed < 3700 lines (down from 4575)`);
});
