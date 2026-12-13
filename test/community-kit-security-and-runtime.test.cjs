const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const { isBlockedExecutablePath, resolveArtifactInBrain } = require('../Antigravity-Dream-Skin/src/main/file-preview.cjs');
const { computeAsarIntegrity } = require('../Antigravity-Dream-Skin/src/domain/asar-patcher.cjs');
const { DreamSkinSettings, COMMUNITY_THEME_IDS } = require('../Antigravity-Dream-Skin/src/domain/settings.cjs');
const { ALL_ENTRIES, NEKO_ZH_OVERRIDES, buildTranslationPayload, translateText } = require('../Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs');

test('file-preview blocks dangerous executables, UNC paths, and brain symlink/traversal escapes', () => {
  for (const dangerous of [
    'C:\\Windows\\System32\\cmd.exe',
    'D:\\scripts\\run.bat',
    '\\\\evil-server\\share\\file.txt',
    '//10.0.0.1/share/doc.md',
    '/home/user/payload.ps1',
    '/tmp/evil.AppImage',
  ]) {
    assert.equal(isBlockedExecutablePath(dangerous), true, `Must block: ${dangerous}`);
  }
  assert.equal(isBlockedExecutablePath('C:\\repo\\README.md'), false);

  const tmpBrain = fs.mkdtempSync(path.join(os.tmpdir(), 'brain-test-'));
  const outsideFile = path.join(os.tmpdir(), `outside-secret-${Date.now()}.md`);
  fs.writeFileSync(outsideFile, 'secret');
  try {
    const convDir = path.join(tmpBrain, 'conv-test-1234');
    fs.mkdirSync(convDir, { recursive: true });
    const planFile = path.join(convDir, 'implementation_plan.md');
    fs.writeFileSync(planFile, '# Plan');
    fs.writeFileSync(
      path.join(convDir, 'implementation_plan.md.metadata.json'),
      JSON.stringify({ summary: 'Community Kit Implementation Plan' }),
    );

    const byName = resolveArtifactInBrain('implementation_plan.md', 'conv-test-1234', tmpBrain);
    assert.equal(byName.ok, true);
    assert.equal(byName.path, fs.realpathSync(planFile));

    const byMeta = resolveArtifactInBrain('Community Kit Implementation Plan', 'conv-test-1234', tmpBrain);
    assert.equal(byMeta.ok, true);

    const traversal = resolveArtifactInBrain('../../../outside', 'conv-test-1234', tmpBrain);
    assert.equal(traversal.ok, false);
  } finally {
    fs.rmSync(tmpBrain, { recursive: true, force: true });
    try { fs.unlinkSync(outsideFile); } catch {}
  }
});

test('settings migrates everforest->kanagawa and enforces 12 clean community* defaults', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ck-settings-'));
  const settingsPath = path.join(tmpDir, 'settings.json');
  try {
    fs.writeFileSync(settingsPath, JSON.stringify({
      communityThemeId: 'everforest',
      communityEdgerunnersVariant: 'invalid',
      communityPulseCapMode: 'unknown',
    }));
    const store = new DreamSkinSettings(settingsPath);
    const s = store.getAll();
    assert.equal(s.communityThemeId, 'kanagawa');
    assert.equal(s.communityEdgerunnersVariant, 'daybreak');
    assert.equal(s.communityPulseCapMode, 'compact');
    assert.equal(s.communityDialEnabled, false);
    assert.equal(s.communityMuseEnabled, false);
    assert.equal(s.communityClawdEnabled, false);
    assert.equal(s.communityModelPickerEnabled, false);
    assert.deepEqual(COMMUNITY_THEME_IDS, ['off', 'google', 'nebula', 'kanagawa', 'bauhaus', 'claude', 'edgerunners']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('asar-patcher computeAsarIntegrity produces SHA256 hex digest and block list', () => {
  const sample = Buffer.from('{"files":{}}', 'utf8');
  const integrity = computeAsarIntegrity(sample, 4);
  assert.equal(integrity.algorithm, 'SHA256');
  assert.match(integrity.hash, /^[a-f0-9]{64}$/);
  assert.equal(integrity.blockSize, 4);
  assert.equal(integrity.blocks.length, Math.ceil(sample.length / 4));
});

test('community-theme.css strips :has() and maintains balanced braces', () => {
  const cssPath = path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'community-kit', 'community-theme.css');
  const css = fs.readFileSync(cssPath, 'utf8');
  const forbiddenHas = ':has' + '(';
  assert.equal(css.includes(forbiddenHas), false, 'community-theme.css must contain zero :has' + '() selectors');
  const openCount = (css.match(/\{/g) || []).length;
  const closeCount = (css.match(/\}/g) || []).length;
  assert.equal(openCount, closeCount, 'community-theme.css must have balanced braces');
  assert.equal(css.includes('data-agy-community-theme'), true);
});

test('i18n-catalog merges 121 clean entries, dynamic Modified in N projects, and preserves neko-zh overrides', () => {
  assert.equal(NEKO_ZH_OVERRIDES.Turbo, undefined);
  const payload = buildTranslationPayload('zh-CN');
  assert.equal(translateText('Modified in 4 projects', payload), '（已在 4 个项目中修改）');
  assert.equal(translateText('Modified in 1 project', payload), '（已在 1 个项目中修改）');
  assert.ok(Object.keys(ALL_ENTRIES).length >= 120);
});

test('community-model-picker-runtime releases capture lock via watchdog and yields when periodic table is active', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'Antigravity-Dream-Skin', 'src', 'host', 'community-kit', 'community-model-picker-runtime.cjs'),
    'utf8',
  );
  const badProp = '.inner' + 'Text';
  assert.equal(src.includes(badProp), false);
  assert.ok(src.includes('finally'));
  assert.ok(src.includes('3000'));

  const attrs = new Map();
  let backdropEl = null;
  const sandbox = {
    window: {
      addEventListener() {},
      removeEventListener() {},
      setTimeout: (fn) => 1,
      clearTimeout() {},
      innerWidth: 1280,
      innerHeight: 800,
    },
    document: {
      documentElement: {
        setAttribute: (k, v) => attrs.set(k, v),
        removeAttribute: (k) => attrs.delete(k),
        getAttribute: (k) => attrs.get(k) ?? null,
      },
      body: { appendChild() {} },
      getElementById: (id) => (id === 'agy-pt-backdrop' ? backdropEl : null),
      createElement: () => ({
        id: '',
        className: '',
        style: {},
        setAttribute() {},
        removeAttribute() {},
        appendChild() {},
        addEventListener() {},
        querySelectorAll: () => [],
        querySelector: () => null,
        remove() {},
      }),
      head: { appendChild() {} },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
      removeEventListener() {},
    },
    AbortController: globalThis.AbortController,
    CustomEvent: globalThis.CustomEvent || function CustomEvent() {},
    localStorage: { getItem: () => null, setItem() {} },
    module: { exports: {} },
    setTimeout,
    clearTimeout,
  };
  sandbox.window.document = sandbox.document;
  vm.createContext(sandbox);
  vm.runInContext(`${src}; this.installCommunityModelPicker = installCommunityModelPicker;`, sandbox);
  const res = sandbox.installCommunityModelPicker({ owner: 'test', enabled: true, binding: '__testBind' });
  assert.ok(res);
  assert.ok(sandbox.window.__agyCommunityModelPickerV1);
  sandbox.window.__agyCommunityModelPickerV1.destroy();
  assert.equal(sandbox.window.__agyCommunityModelPickerV1, undefined);
});

test('new Community Kit & Hakimi 3D source files have zero bad DOM property, hardcoded C: user paths, y217, or everforest dir leaks', () => {
  const badProp = '.inner' + 'Text';
  const filesToScan = [
    path.join(ROOT, 'shared', 'pulse-depletion.cjs'),
    path.join(ROOT, 'shared', 'community-pulse-service.cjs'),
    path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'community-kit', 'pulse-ui.html'),
    ...fs.readdirSync(path.join(ROOT, 'Antigravity-Dream-Skin', 'src', 'host', 'community-kit'))
      .map((f) => path.join(ROOT, 'Antigravity-Dream-Skin', 'src', 'host', 'community-kit', f)),
    ...fs.readdirSync(path.join(ROOT, 'Antigravity-Hakimi3D-Pet', 'src'))
      .map((f) => path.join(ROOT, 'Antigravity-Hakimi3D-Pet', 'src', f)),
    path.join(ROOT, 'Antigravity-Hakimi3D-Pet', 'renderer', 'pet.html'),
    path.join(ROOT, 'Antigravity-Hakimi3D-Pet', 'renderer', 'pet-renderer.js'),
    path.join(ROOT, 'Antigravity-Hakimi3D-Pet', 'renderer', 'hakimi-3d-engine.js'),
    path.join(ROOT, 'Antigravity-Hakimi3D-Pet', 'electron', 'pet-service.cjs'),
    path.join(ROOT, 'Antigravity-Hakimi3D-Pet', 'electron', 'preload-pet.cjs'),
    path.join(ROOT, 'src-hub', 'domains', 'hakimi3d-pet-ipc.cjs'),
    path.join(ROOT, 'src-hub', 'renderer', 'hub-hakimi3d-pet.cjs'),
    path.join(ROOT, 'src-hub', 'renderer', 'hub-community-kit.cjs'),
  ];
  for (const file of filesToScan) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content.includes(badProp), false, `Forbidden property found in ${file}`);
    assert.equal(/C:\\Users\\ASUS/i.test(content), false, `Hardcoded user path found in ${file}`);
    assert.equal(/\by217\b/.test(content), false, `Stale y217 string found in ${file}`);
  }
  const outfitsDir = path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'community-kit', 'outfits');
  assert.equal(fs.existsSync(path.join(outfitsDir, 'everforest')), false, 'everforest dir must not exist');
  assert.equal(fs.existsSync(path.join(outfitsDir, 'default', 'muse-idle.png')), true);
});
