const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  getSuiteConfig,
  updateSuiteConfig,
  launchSuiteTarget,
} = require('./suite-coordinator.cjs');
const { syncHachimiPlugin } = require('../tools/sync-hachimi-plugin.cjs');

test('suite config persists allowDualPets and suiteRoot atomically with safe defaults', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suite-cfg-'));
  const configPath = path.join(dir, 'suite.json');
  const initial = getSuiteConfig(configPath);
  assert.equal(initial.allowDualPets, true);
  assert.equal(initial.suiteRoot, '');

  // Invalid root without tools/launch.cjs is safely sanitized to ''
  const partial = updateSuiteConfig({ allowDualPets: false, suiteRoot: dir }, configPath);
  assert.equal(partial.suiteRoot, '');

  fs.mkdirSync(path.join(dir, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tools', 'launch.cjs'), '// stub\n');
  const updated = updateSuiteConfig({ allowDualPets: true, suiteRoot: dir }, configPath);
  assert.equal(updated.allowDualPets, true);
  assert.equal(updated.suiteRoot, dir);
  assert.equal(getSuiteConfig(configPath).allowDualPets, true);
});

test('launchSuiteTarget allows dual-pet coexistence by default and supports optional mutual exclusion', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suite-launch-'));
  const configPath = path.join(dir, 'suite.json');
  fs.mkdirSync(path.join(dir, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tools', 'launch.cjs'), '// stub\n');

  const events = [];
  const hooks = {
    configPath,
    suiteRoot: dir,
    stopHachimi: async () => { events.push('stop-hachimi'); return true; },
    stopWidget: () => { events.push('stop-widget'); return true; },
    spawnTarget: (target, info) => { events.push(`spawn:${target}:${info.coexist}`); return { pid: 100 }; },
  };

  await launchSuiteTarget('widget', hooks);
  await launchSuiteTarget('hachimi', hooks);
  await launchSuiteTarget('skin', hooks);
  assert.deepEqual(events, [
    'spawn:widget:true',
    'spawn:hachimi:true',
    'spawn:skin:true',
  ]);

  updateSuiteConfig({ allowDualPets: false }, configPath);
  events.length = 0;
  await launchSuiteTarget('widget', hooks);
  await launchSuiteTarget('hachimi', hooks);
  assert.deepEqual(events, [
    'stop-hachimi',
    'spawn:widget:false',
    'stop-widget',
    'spawn:hachimi:false',
  ]);

  events.length = 0;
  await launchSuiteTarget('widget', { ...hooks, coexist: true });
  assert.deepEqual(events, ['spawn:widget:true']);
});

test('syncHachimiPlugin copies complete plugin tree cleanly and records suiteRoot', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-plugin-'));
  const targetDir = path.join(tmp, 'hachimi-pet');
  const configPath = path.join(tmp, 'suite.json');
  const suiteRoot = path.resolve(__dirname, '..');

  // Seed a stale file that must be pruned during sync
  fs.mkdirSync(path.join(targetDir, 'app'), { recursive: true });
  fs.writeFileSync(path.join(targetDir, 'stale.txt'), 'old');

  const result = syncHachimiPlugin({
    sourceDir: path.join(suiteRoot, 'Antigravity-Hachimi-Pet', 'plugin'),
    targetDir,
    suiteRoot,
    configPath,
  });

  assert.equal(result.ok, true);
  assert.equal(fs.existsSync(path.join(targetDir, 'stale.txt')), false);
  assert.equal(fs.existsSync(path.join(targetDir, 'plugin.json')), true);
  assert.equal(fs.existsSync(path.join(targetDir, 'hooks.json')), true);
  assert.equal(fs.existsSync(path.join(targetDir, 'mcp_config.json')), true);
  assert.equal(fs.existsSync(path.join(targetDir, 'app', 'shell-win32', 'HachimiPetShell.exe')), true);
  assert.equal(getSuiteConfig(configPath).suiteRoot, suiteRoot);
});
