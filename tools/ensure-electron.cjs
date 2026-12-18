'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function ensureElectronInstalled(options = {}) {
  const skipRaw = String(
    options.skipEnv !== undefined
      ? options.skipEnv
      : (process.env.ELECTRON_SKIP_BINARY_DOWNLOAD || '')
  ).trim().toLowerCase();
  if (skipRaw && skipRaw !== '0' && skipRaw !== 'false') {
    return { skipped: true, reason: 'env-skip' };
  }

  const root = options.root || path.resolve(__dirname, '..');
  let electronDir = path.join(root, 'node_modules', 'electron');
  if (!fs.existsSync(path.join(electronDir, 'install.js')) && options.useResolveFallback !== false) {
    try {
      electronDir = path.dirname(require.resolve('electron/package.json', { paths: [root] }));
    } catch {}
  }

  const installJs = path.join(electronDir, 'install.js');
  if (!fs.existsSync(installJs)) {
    return { skipped: true, reason: 'no-install-js' };
  }

  const pathTxt = path.join(electronDir, 'path.txt');
  if (fs.existsSync(pathTxt)) {
    const rel = String(fs.readFileSync(pathTxt, 'utf8') || '').trim();
    if (rel && fs.existsSync(path.join(electronDir, 'dist', rel))) {
      return { skipped: true, reason: 'already-installed' };
    }
  }

  const run = options.execFileSync || execFileSync;
  run(options.execPath || process.execPath, [installJs], { stdio: 'inherit', cwd: electronDir });
  return { skipped: false, installed: true };
}

if (require.main === module) {
  try {
    ensureElectronInstalled();
  } catch (err) {
    console.warn('[ensure-electron] Failed to install Electron binary:', err?.message || err);
    process.exitCode = 1;
  }
}

module.exports = { ensureElectronInstalled };
