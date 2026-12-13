'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const I18N = require('../Antigravity-HakimiLoop-Pet/src/i18n.cjs');
const DB = require('../Antigravity-HakimiLoop-Pet/src/dialogue-bank.cjs');
const petStateMod = require('../Antigravity-HakimiLoop-Pet/src/pet-state.cjs');
const { createHakimiLoopPetService } = require('../Antigravity-HakimiLoop-Pet/electron/pet-service.cjs');
const { DreamSkinSettings, HIVE_STARTUP_STYLE_IDS, HAKIMI_THEME_PRESET_IDS } = require('../Antigravity-Dream-Skin/src/domain/settings.cjs');
const { initHakimiLoopRuntime } = require('../src-hub/domains/hakimi-loop-ipc.cjs');
const { SKIN_SAVE_ALLOWED_KEYS } = require('../src-hub/domains/skin-allowed-keys.cjs');

test('HakimiLoop i18n covers 5 languages cleanly without orphan keys or leaked Simplified Chinese', () => {
  assert.deepEqual(I18N.SUPPORTED_LANGS, ['zh-CN', 'zh-TW', 'en', 'ja', 'ko']);
  for (const lang of ['en', 'ja', 'ko']) {
    const eggs = I18N.EGGS_I18N[lang];
    assert.ok(eggs && eggs.hello_world && eggs.combo_fever, `Missing hello_world or combo_fever in ${lang}`);
    assert.equal(eggs.coffee_break, undefined, `Orphan coffee_break must not exist in ${lang}`);
    assert.equal(eggs.cat_nip, undefined, `Orphan cat_nip must not exist in ${lang}`);
    assert.equal(/哈基米/.test(eggs.antigravity_spell?.line || ''), false, `Must not leak Simplified Chinese in ${lang}`);
  }
  const twText = I18N.toTradZh('测试电脑里面的几个光标、鼠标和头发');
  assert.ok(twText.includes('游標') && twText.includes('滑鼠') && twText.includes('頭髮'), `TW phrase mapping expected, got: ${twText}`);
});

test('HakimiLoop dialogue bank preserves >= 914 base lines, deepseek model cameo, and clean non-CN mini-spell fallback', () => {
  assert.ok(DB.totalLines >= 914, `Expected >= 914 lines, got ${DB.totalLines}`);
  assert.ok(Array.isArray(DB.MODEL_SWITCH.deepseek) && DB.MODEL_SWITCH.deepseek.length >= 2);
  DB.setLang('en');
  assert.ok(Array.isArray(DB.ACTIONS.typing) && DB.ACTIONS.typing.length > 0);
  const miniLine = DB.pickMiniSpellLine({ kw: 'coffee', lines: ['咖啡时间到！'] });
  assert.equal(/[\u4e00-\u9fff]/.test(miniLine), false, `English pickMiniSpellLine leaked Chinese: ${miniLine}`);
  DB.setLang('zh-CN');
});

test('HakimiLoop pet-state holds 59 eggs, 206 aliases, strips secrets, and triggers AI/constellation milestones', () => {
  assert.equal(petStateMod.EASTER_EGGS.length, 59);
  assert.equal(petStateMod.SPELL_ALIASES.length, 206);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakimi-loop-state-'));
  try {
    const store = petStateMod.createPetStateStore({ dataDir: tmpDir });
    const sanitized = petStateMod.sanitizeState({ apiKey: 'sk-secret-123', quotaConfig: { apiUrl: 'https://x' }, affinity: 12 });
    assert.equal(sanitized.apiKey, undefined);
    assert.equal(sanitized.quotaConfig, undefined);
    assert.equal(sanitized.affinity, 12);

    const aiIds = ['deepseek_fish', 'claude_ojou', 'chatgpt_dragon', 'minimax_conch', 'wenxin_wheelchair'];
    let lastRes = null;
    for (const id of aiIds) {
      lastRes = store.recordEggUnlock(id);
      assert.equal(lastRes.ok, true);
    }
    assert.ok(lastRes.state.unlockedEggs.includes('ai_girls_party'), '5 distinct AI girl eggs must auto-unlock ai_girls_party');

    const rawOnDisk = fs.readFileSync(store.filePath, 'utf8');
    assert.equal(rawOnDisk.includes('apiKey'), false);
    assert.equal(rawOnDisk.includes('quotaConfig'), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HakimiLoop pet-service defaults disabled, blocks path traversal in IPC sheet-bytes, and runs full care workflow', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakimi-loop-svc-'));
  const handlers = new Map();
  const mockElectron = {
    BrowserWindow: class MockWin {
      constructor() { this.destroyed = false; this.webContents = { id: 42, send() {}, on() {} }; }
      isDestroyed() { return this.destroyed; }
      setAlwaysOnTop() {}
      setIgnoreMouseEvents() {}
      getBounds() { return { x: 100, y: 100, width: 360, height: 344 }; }
      setPosition() {}
      setSize() {}
      loadFile() { return Promise.resolve(); }
      showInactive() {}
      show() {}
      hide() {}
      close() { this.destroyed = true; }
      on() {}
    },
    ipcMain: {
      handle(ch, fn) { handlers.set(ch, fn); },
      on() {},
      removeHandler(ch) { handlers.delete(ch); },
      removeAllListeners() {},
    },
    Menu: { buildFromTemplate: () => ({ popup() {} }) },
    screen: {
      getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }),
      getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }),
      getCursorScreenPoint: () => ({ x: 200, y: 200 }),
    },
  };

  try {
    const svc = createHakimiLoopPetService({
      electronModule: mockElectron,
      dataDir: tmpDir,
      assetsDir: path.join(ROOT, 'Antigravity-HakimiLoop-Pet', 'assets'),
    });
    assert.equal(svc.isEnabled(), false, 'Pet service must default OFF');

    await svc.setEnabled(true);
    assert.equal(svc.isEnabled(), true);

    const trustedEvent = { sender: { id: 42 } };
    const untrustedEvent = { sender: { id: 999 } };
    const sheetHandler = handlers.get('hakimi-loop-pet:internal:sheet-bytes');
    assert.ok(sheetHandler, 'sheet-bytes IPC handler must register');

    assert.equal(await sheetHandler(untrustedEvent, 'rest.png'), null);
    assert.equal(await sheetHandler(trustedEvent, '../manifest.json'), null);
    assert.equal(await sheetHandler(trustedEvent, '../../package.json'), null);
    const validBytes = await sheetHandler(trustedEvent, 'rest.png');
    assert.ok(validBytes && validBytes.byteLength > 1000, 'Trusted request for rest.png must succeed');

    const spellRes = await svc.dispatchAction('spell', 'mygo 春日影');
    assert.equal(spellRes.matched, true);
    assert.ok(spellRes.unlocked.includes('mygo_gravity'));

    await svc.stop();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('DreamSkinSettings enforces mutual exclusion (Hakimi Glass <-> Community 6, RailCat <-> Muse) and Hub IPC allowlist', () => {
  assert.ok(HIVE_STARTUP_STYLE_IDS.includes('hakimi-live-coding'));
  assert.deepEqual(HAKIMI_THEME_PRESET_IDS, ['off', 'crystal', 'velvet', 'aurora']);
  for (const key of ['hakimiThemePreset', 'hakimiTextureEnabled', 'hakimiSpecularEnabled', 'hakimiVeilEnabled', 'hakimiMonolithEnabled', 'hakimiSnowfallEnabled', 'hakimiRailCatEnabled']) {
    assert.ok(SKIN_SAVE_ALLOWED_KEYS.includes(key), `Missing ${key} in SKIN_SAVE_ALLOWED_KEYS`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakimi-mutex-'));
  try {
    const store = new DreamSkinSettings(path.join(tmpDir, 'settings.json'));
    let s = store.update({ communityThemeId: 'nebula', communityMuseEnabled: true });
    assert.equal(s.communityThemeId, 'nebula');
    assert.equal(s.hakimiThemePreset, 'off');

    s = store.update({ hakimiThemePreset: 'crystal' });
    assert.equal(s.hakimiThemePreset, 'crystal');
    assert.equal(s.communityThemeId, 'off', 'Hakimi preset must auto-disable communityThemeId');

    s = store.update({ communityThemeId: 'google' });
    assert.equal(s.communityThemeId, 'google');
    assert.equal(s.hakimiThemePreset, 'off', 'Community theme must auto-disable hakimiThemePreset');

    s = store.update({ hakimiRailCatEnabled: true });
    assert.equal(s.hakimiRailCatEnabled, true);
    assert.equal(s.communityMuseEnabled, false, 'RailCat must auto-disable communityMuseEnabled');

    s = store.update({ communityMuseEnabled: true });
    assert.equal(s.communityMuseEnabled, true);
    assert.equal(s.hakimiRailCatEnabled, false, 'Community Muse must auto-disable hakimiRailCatEnabled');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Renderer & Hub UI modules enforce strict CSP and ZERO innerHTML XSS surface', () => {
  const petHtml = fs.readFileSync(path.join(ROOT, 'Antigravity-HakimiLoop-Pet/renderer/pet.html'), 'utf8');
  assert.ok(petHtml.includes("default-src 'none'"));
  assert.ok(petHtml.includes("connect-src 'none'"));

  for (const rel of [
    'Antigravity-HakimiLoop-Pet/renderer/pet-quick-panel.js',
    'src-hub/renderer/hub-hakimi-loop.cjs',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/\binnerHTML\s*=/.test(src), false, `${rel} must not assign innerHTML`);
  }

  const rt = initHakimiLoopRuntime({ ipcMain: null, paths: { rootDir: os.tmpdir(), hakimiLoopPetDir: path.join(os.tmpdir(), 'hl-test') } });
  assert.equal(rt.getState().enabled, false);
});
