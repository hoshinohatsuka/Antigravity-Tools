const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { readJson, writeJson, bool } = require('./storage.cjs');

const DEFAULT_SUITE_CONFIG = path.join(os.homedir(), '.antigravity-star-suite', 'suite.json');

function sanitizeSuiteConfig(input = {}) {
  const rawRoot = typeof input.suiteRoot === 'string' ? input.suiteRoot.trim() : '';
  return {
    allowDualPets: bool(input.allowDualPets, true),
    suiteRoot: rawRoot && fs.existsSync(path.join(rawRoot, 'tools', 'launch.cjs')) ? path.resolve(rawRoot) : '',
  };
}

function getSuiteConfig(configPath = DEFAULT_SUITE_CONFIG) {
  return sanitizeSuiteConfig(readJson(configPath, {}));
}

function updateSuiteConfig(patch = {}, configPath = DEFAULT_SUITE_CONFIG) {
  const current = readJson(configPath, {});
  const next = sanitizeSuiteConfig({ ...current, ...patch });
  writeJson(configPath, next);
  return next;
}

function resolveSuiteRoot(candidate, configPath = DEFAULT_SUITE_CONFIG) {
  const roots = [candidate, path.resolve(__dirname, '..'), getSuiteConfig(configPath).suiteRoot];
  for (const r of roots) {
    if (typeof r === 'string' && r.trim() && fs.existsSync(path.join(r, 'tools', 'launch.cjs'))) {
      return path.resolve(r);
    }
  }
  return '';
}

function stopHachimiPet({ port = Number(process.env.HACHIMI_PET_PORT || process.env.AGY_WHALE_PORT || 17890), timeoutMs = 800 } = {}) {
  return new Promise((resolve) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path: '/api/quit', method: 'POST', headers: { 'Content-Length': 0 } },
      (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 300);
      }
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
    req.end();
  });
}

function findElectronExe(suiteRoot) {
  if (process.platform === 'win32') {
    const portable = path.join(suiteRoot, 'runtime', 'electron-45.1.0', 'electron.exe');
    if (fs.existsSync(portable)) return portable;
  } else {
    const candidates = [
      path.join(suiteRoot, 'runtime', 'electron', 'electron'),
      path.join(suiteRoot, 'dist', 'linux-x64', 'Antigravity-Tools', 'AntigravityTools'),
    ];
    for (const cand of candidates) {
      if (fs.existsSync(cand)) return cand;
    }
  }
  try {
    const resolved = require(require.resolve('electron', { paths: [suiteRoot] }));
    if (typeof resolved === 'string' && fs.existsSync(resolved)) return resolved;
  } catch {}
  return '';
}

function findNodeRuntime() {
  if (!process.versions?.electron && /^node(\.exe)?$/i.test(path.basename(process.execPath))) {
    return { bin: process.execPath, asNode: false };
  }
  if (process.platform === 'win32') {
    try {
      const out = execFileSync('where', ['node'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
      for (const line of out.split(/\r?\n/)) {
        const cand = line.trim();
        if (/^node\.exe$/i.test(path.basename(cand)) && fs.existsSync(cand)) {
          return { bin: cand, asNode: false };
        }
      }
    } catch {}
  }
  return { bin: process.execPath, asNode: Boolean(process.versions?.electron) };
}

function stopCatWidget({ suiteRoot }) {
  const exe = findElectronExe(suiteRoot);
  if (!exe) return false;
  const entry = path.join(suiteRoot, 'Antigravity-Cat-Widget', 'src', 'main', 'index.cjs');
  if (!fs.existsSync(entry)) return false;
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  try {
    const child = spawn(exe, [entry, '--quit'], { cwd: suiteRoot, env, detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

function defaultSpawnTarget(target, { suiteRoot, flags = [] }) {
  if (target === 'hachimi') {
    const launcher = path.join(suiteRoot, 'Antigravity-Hachimi-Pet', 'plugin', 'scripts', 'launch-pet.mjs');
    if (!fs.existsSync(launcher)) {
      throw new Error('缺少哈基米桌宠启动脚本，请先完整同步 Antigravity-Hachimi-Pet/plugin');
    }
    const { bin, asNode } = findNodeRuntime();
    const env = { ...process.env };
    if (asNode) env.ELECTRON_RUN_AS_NODE = '1'; else delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(bin, [launcher], { cwd: suiteRoot, env, detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
    return { pid: child.pid };
  }

  if (target === 'hub') {
    const exe = findElectronExe(suiteRoot);
    if (!exe) {
      throw new Error('请使用包含 runtime 的便携包，或按 README 准备 Electron 运行时。');
    }
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const cleanFlags = (flags || []).filter((f) => ['--enable', '--disable', '--quit', '--background'].includes(f));
    const logDir = path.join(os.homedir(), '.antigravity-tools');
    fs.mkdirSync(logDir, { recursive: true });
    const log = fs.openSync(path.join(logDir, 'startup.log'), 'a');
    const child = spawn(exe, [path.join(suiteRoot, 'src-hub', 'main.cjs'), ...cleanFlags], {
      cwd: suiteRoot,
      env,
      detached: true,
      stdio: ['ignore', log, log],
      windowsHide: false,
    });
    fs.closeSync(log);
    child.unref();
    return { pid: child.pid };
  }

  const kind = target === 'skin' ? 'Antigravity-Dream-Skin' : 'Antigravity-Cat-Widget';
  const exe = findElectronExe(suiteRoot);
  if (!exe) {
    throw new Error('请使用包含 runtime 的便携包，或按 README 准备 Electron 运行时。');
  }
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const cleanFlags = (flags || []).filter((f) => ['--enable', '--disable', '--quit', '--background'].includes(f));
  const logDir = path.join(os.homedir(), kind.includes('Cat') ? '.antigravity-cat-widget' : '.antigravity-dream-skin');
  fs.mkdirSync(logDir, { recursive: true });
  const log = fs.openSync(path.join(logDir, 'startup.log'), 'a');
  const child = spawn(exe, [path.join(suiteRoot, kind, 'src', 'main', 'index.cjs'), ...cleanFlags], {
    cwd: suiteRoot,
    env,
    detached: true,
    stdio: ['ignore', log, log],
    windowsHide: false,
  });
  fs.closeSync(log);
  child.unref();
  return { pid: child.pid };
}

async function launchSuiteTarget(target = 'hub', options = {}) {
  const normalizedTarget = ['hub', 'widget', 'skin', 'hachimi'].includes(target) ? target : 'hub';
  const configPath = options.configPath || DEFAULT_SUITE_CONFIG;
  const suiteRoot = resolveSuiteRoot(options.suiteRoot, configPath);
  if (!suiteRoot) {
    throw new Error('未找到 Antigravity-Star-Suite 根目录');
  }

  const config = updateSuiteConfig({ suiteRoot }, configPath);
  const coexist = options.coexist === true || config.allowDualPets === true;
  const isQuit = Array.isArray(options.flags) && options.flags.includes('--quit');

  if (!isQuit && !coexist) {
    if (normalizedTarget === 'widget') {
      const doStop = options.stopHachimi || stopHachimiPet;
      await doStop();
    } else if (normalizedTarget === 'hachimi') {
      const doStop = options.stopWidget || stopCatWidget;
      await Promise.resolve(doStop({ suiteRoot }));
    }
  }

  const spawner = options.spawnTarget || defaultSpawnTarget;
  return spawner(normalizedTarget, { suiteRoot, flags: options.flags || [], coexist });
}

module.exports = {
  DEFAULT_SUITE_CONFIG,
  getSuiteConfig,
  updateSuiteConfig,
  resolveSuiteRoot,
  stopHachimiPet,
  stopCatWidget,
  findElectronExe,
  findNodeRuntime,
  launchSuiteTarget,
};
