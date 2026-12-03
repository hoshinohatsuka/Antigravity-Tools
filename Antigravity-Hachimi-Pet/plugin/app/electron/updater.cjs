const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const APP_ROOT = path.resolve(__dirname, '..');

function resolvePluginRoot() {
  const parent = path.resolve(APP_ROOT, '..');
  if (fs.existsSync(path.join(parent, 'plugin.json'))) {
    return parent;
  }
  const installed = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'hachimi-pet');
  if (fs.existsSync(path.join(installed, 'plugin.json'))) {
    return installed;
  }
  return parent;
}

function normalizeVersion(v) {
  return String(v || '0.0.0').trim().replace(/^v/i, '');
}

function compareSemver(a, b) {
  const pa = normalizeVersion(a).split(/[-+]/)[0].split('.').map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split(/[-+]/)[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function readLocalPluginMeta(pluginRoot = resolvePluginRoot()) {
  const pjPath = path.join(pluginRoot, 'plugin.json');
  try {
    if (fs.existsSync(pjPath)) {
      const pj = JSON.parse(fs.readFileSync(pjPath, 'utf8'));
      return {
        version: normalizeVersion(pj.version || '0.3.0'),
        name: String(pj.name || 'hachimi-pet'),
        hasManifest: true,
      };
    }
  } catch { /* ignore */ }

  const pkgPath = path.join(APP_ROOT, 'package.json');
  try {
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      return {
        version: normalizeVersion(pkg.version || '0.3.0'),
        name: 'hachimi-pet',
        hasManifest: false,
      };
    }
  } catch { /* ignore */ }

  return { version: '0.3.0', name: 'hachimi-pet', hasManifest: false };
}

async function checkForUpdates() {
  const meta = readLocalPluginMeta();
  return {
    ok: true,
    currentVersion: meta.version,
    latestVersion: meta.version,
    hasUpdate: false,
    managedBySuite: true,
    message: '当前哈基米伴侣由 Antigravity-Star-Suite 套件统一管理',
  };
}

async function applyUpdate() {
  return {
    ok: false,
    updated: false,
    managedBySuite: true,
    error: '当前哈基米伴侣由 Antigravity-Star-Suite 套件统一管理，已禁用独立覆盖更新。',
  };
}

module.exports = {
  checkForUpdates,
  applyUpdate,
  compareSemver,
  normalizeVersion,
};
