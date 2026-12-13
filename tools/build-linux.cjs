// Build unified Antigravity-tools Linux x64 portable bundle using cached or installed Electron runtime.
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const version = require('../package.json').version;
const outBase = path.join(root, 'dist', 'linux-x64');
const targetDir = path.join(outBase, 'Antigravity-Tools');
const stage = path.join(root, 'dist', `linux-stage-${Date.now()}`);
const brandPng = path.join(root, 'assets', 'brand', 'app-icon-256.png');
const KEPT_ELECTRON_LOCALES = new Set(['en-US.pak', 'zh-CN.pak', 'zh-TW.pak']);

if (!fs.existsSync(brandPng)) {
  throw new Error('Brand icon missing: assets/brand/app-icon-256.png');
}

function findElectronLinuxZip(cacheDir) {
  if (!fs.existsSync(cacheDir)) return '';
  const hits = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else if (ent.isFile() && /^electron-v\d+\.\d+\.\d+-linux-x64\.zip$/i.test(ent.name)) {
        hits.push(full);
      }
    }
  };
  walk(cacheDir);
  if (!hits.length) return '';
  const parseVer = (p) => {
    const m = /electron-v(\d+)\.(\d+)\.(\d+)-linux-x64\.zip/i.exec(path.basename(p));
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
  };
  hits.sort((a, b) => {
    const va = parseVer(a);
    const vb = parseVer(b);
    for (let i = 0; i < 3; i += 1) {
      if (vb[i] !== va[i]) return vb[i] - va[i];
    }
    return 0;
  });
  return hits[0];
}

function resolveLinuxElectronRuntime(extractStage) {
  const envDist = process.env.ELECTRON_LINUX_DIST ? path.resolve(process.env.ELECTRON_LINUX_DIST) : '';
  if (envDist && fs.existsSync(path.join(envDist, 'electron'))) {
    return envDist;
  }
  const localDist = path.join(root, 'node_modules', 'electron', 'dist');
  if (fs.existsSync(path.join(localDist, 'electron'))) {
    return localDist;
  }
  const cacheDir = path.join(os.homedir(), '.cache', 'electron');
  const cachedZip = findElectronLinuxZip(cacheDir);
  if (cachedZip) {
    const runtimeOut = path.join(extractStage, 'electron-dist');
    fs.mkdirSync(runtimeOut, { recursive: true });
    try {
      execFileSync('unzip', ['-q', cachedZip, '-d', runtimeOut], { stdio: 'inherit' });
    } catch {
      execFileSync('7z', ['x', '-y', `-o${runtimeOut}`, cachedZip], { stdio: 'inherit' });
    }
    if (fs.existsSync(path.join(runtimeOut, 'electron'))) {
      return runtimeOut;
    }
  }
  throw new Error(
    'Missing Linux x64 Electron runtime: set ELECTRON_LINUX_DIST, run `npm i`, or cache electron-v*-linux-x64.zip in ~/.cache/electron'
  );
}

function deduplicateStagedHiveAssets(hiveDir) {
  if (!fs.existsSync(hiveDir)) return 0;
  const byHash = new Map();
  const aliases = {};
  let savedBytes = 0;
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(abs);
      } else if (ent.isFile() && ent.name !== 'LICENSE-CC-BY-NC-SA-4.0.txt' && ent.name !== 'asset-aliases.json') {
        const buf = fs.readFileSync(abs);
        const hash = crypto.createHash('sha256').update(buf).digest('hex');
        const rel = path.relative(hiveDir, abs).replace(/\\/g, '/');
        if (!byHash.has(hash)) {
          byHash.set(hash, rel);
        } else {
          aliases[rel] = byHash.get(hash);
          savedBytes += buf.length;
          fs.unlinkSync(abs);
        }
      }
    }
  };
  walk(hiveDir);
  if (Object.keys(aliases).length > 0) {
    fs.writeFileSync(path.join(hiveDir, 'asset-aliases.json'), JSON.stringify(aliases, null, 2) + '\n');
  }
  return savedBytes;
}

function computeDirBytes(dir) {
  let total = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, ent.name);
    if (ent.isSymbolicLink()) continue;
    if (ent.isDirectory()) total += computeDirBytes(abs);
    else if (ent.isFile()) total += fs.statSync(abs).size;
  }
  return total;
}

fs.mkdirSync(outBase, { recursive: true });
fs.mkdirSync(stage, { recursive: true });

try {
  const runtime = resolveLinuxElectronRuntime(stage);
  const electronVer = fs.existsSync(path.join(runtime, 'version'))
    ? fs.readFileSync(path.join(runtime, 'version'), 'utf8').trim()
    : 'unknown';

  const bundleDir = path.join(stage, 'Antigravity-Tools');
  const app = path.join(bundleDir, 'resources', 'app');

  fs.cpSync(runtime, bundleDir, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (f) => {
      const base = path.basename(f);
      if (base === 'default_app.asar') return false;
      if (path.basename(path.dirname(f)) === 'locales' && base.endsWith('.pak') && !KEPT_ELECTRON_LOCALES.has(base)) {
        return false;
      }
      return true;
    },
  });

  const binPath = path.join(bundleDir, 'AntigravityTools');
  fs.renameSync(path.join(bundleDir, 'electron'), binPath);
  fs.chmodSync(binPath, 0o755);

  fs.copyFileSync(brandPng, path.join(bundleDir, 'app-icon.png'));
  fs.mkdirSync(app, { recursive: true });

  for (const name of ['src-hub', 'src-labs', 'shared', 'assets', 'LICENSE', 'NOTICE.md', 'ASSETS.md']) {
    if (fs.existsSync(path.join(root, name))) {
      fs.cpSync(path.join(root, name), path.join(app, name), { recursive: true });
    }
  }
  fs.mkdirSync(path.join(app, 'tools'), { recursive: true });
  fs.copyFileSync(path.join(root, 'tools', 'sync-hachimi-plugin.cjs'), path.join(app, 'tools', 'sync-hachimi-plugin.cjs'));

  for (const project of ['Antigravity-Cat-Widget', 'Antigravity-Dream-Skin']) {
    for (const sub of ['src', 'assets']) {
      fs.cpSync(path.join(root, project, sub), path.join(app, project, sub), { recursive: true });
    }
    if (fs.existsSync(path.join(app, project, 'assets', 'references'))) {
      throw new Error('Reference images must not enter bundle');
    }
  }

  const hachimiDest = path.join(app, 'Antigravity-Hachimi-Pet');
  for (const rel of ['plugin']) {
    const src = path.join(root, 'Antigravity-Hachimi-Pet', rel);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(hachimiDest, rel), {
        recursive: true,
        filter: (f) => !['node_modules', '.git'].includes(path.basename(f)),
      });
    }
  }

  // Copy Physics-Pet runtime whitelist ONLY (`dist`, `electron`, `LICENSE`) - never raw PNG `skins/`, `src/`, or `node_modules/`
  const physicsDest = path.join(app, 'Antigravity-Physics-Pet');
  for (const rel of ['dist', 'electron', 'LICENSE']) {
    const src = path.join(root, 'Antigravity-Physics-Pet', rel);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(physicsDest, rel), {
        recursive: true,
        filter: (f) => !['node_modules', '.git'].includes(path.basename(f)),
      });
    }
  }
  for (const forbidden of ['skins', 'src', 'node_modules', 'tests', 'scripts']) {
    if (fs.existsSync(path.join(physicsDest, forbidden))) {
      throw new Error(`Forbidden Physics-Pet build directory must not enter bundle: ${forbidden}`);
    }
  }

  // Copy Hakimi3D-Pet runtime whitelist ONLY (`assets`, `electron`, `renderer`, `src`, `manifest.json`, `Three-LICENSE.txt`)
  const hakimi3dDest = path.join(app, 'Antigravity-Hakimi3D-Pet');
  for (const rel of ['assets', 'electron', 'renderer', 'src', 'manifest.json', 'Three-LICENSE.txt']) {
    const src = path.join(root, 'Antigravity-Hakimi3D-Pet', rel);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(hakimi3dDest, rel), {
        recursive: true,
        filter: (f) => !['node_modules', '.git'].includes(path.basename(f)),
      });
    }
  }
  for (const forbidden of ['node_modules', '.git', 'tests', 'prototype']) {
    if (fs.existsSync(path.join(hakimi3dDest, forbidden))) {
      throw new Error(`Forbidden Hakimi3D-Pet directory must not enter bundle: ${forbidden}`);
    }
  }

  // Copy HakimiLoop-Pet runtime whitelist ONLY (`assets`, `electron`, `renderer`, `src`, `manifest.json`)
  const hakimiLoopDest = path.join(app, 'Antigravity-HakimiLoop-Pet');
  for (const rel of ['assets', 'electron', 'renderer', 'src', 'manifest.json']) {
    const src = path.join(root, 'Antigravity-HakimiLoop-Pet', rel);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(hakimiLoopDest, rel), {
        recursive: true,
        filter: (f) => !['node_modules', '.git'].includes(path.basename(f)),
      });
    }
  }
  for (const forbidden of ['node_modules', '.git', 'tests', 'prototype', 'scripts']) {
    if (fs.existsSync(path.join(hakimiLoopDest, forbidden))) {
      throw new Error(`Forbidden HakimiLoop-Pet directory must not enter bundle: ${forbidden}`);
    }
  }

  // Copy MischiefCat-Pet runtime whitelist ONLY (`assets`, `electron`, `renderer`, `src`, `manifest.json`)
  const mischiefCatDest = path.join(app, 'Antigravity-MischiefCat-Pet');
  for (const rel of ['assets', 'electron', 'renderer', 'src', 'manifest.json']) {
    const src = path.join(root, 'Antigravity-MischiefCat-Pet', rel);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(mischiefCatDest, rel), {
        recursive: true,
        filter: (f) => !['node_modules', '.git'].includes(path.basename(f)),
      });
    }
  }
  for (const forbidden of ['node_modules', '.git', 'tests', 'raw', 'scripts']) {
    if (fs.existsSync(path.join(mischiefCatDest, forbidden))) {
      throw new Error(`Forbidden MischiefCat-Pet directory must not enter bundle: ${forbidden}`);
    }
  }
  deduplicateStagedHiveAssets(path.join(app, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive'));

  fs.writeFileSync(
    path.join(app, 'package.json'),
    JSON.stringify({ name: 'antigravity-tools', version, main: 'src-hub/main.cjs' }, null, 2) + '\n'
  );

  const launchSh = path.join(bundleDir, 'antigravity-tools.sh');
  fs.writeFileSync(
    launchSh,
    [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      'DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"',
      'exec "$DIR/AntigravityTools" "$@"',
      '',
    ].join('\n'),
    'utf8'
  );
  fs.chmodSync(launchSh, 0o755);

  const debugAgySh = path.join(bundleDir, 'launch-antigravity-debug.sh');
  fs.writeFileSync(
    debugAgySh,
    [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      'find_antigravity() {',
      '  if [ -n "${ANTIGRAVITY_BIN:-}" ] && [ -x "${ANTIGRAVITY_BIN}" ]; then',
      '    printf "%s\\n" "$ANTIGRAVITY_BIN"; return 0',
      '  fi',
      '  local p',
      '  for p in /proc/[0-9]*/exe; do',
      '    [ -r "$p" ] || continue',
      '    local real',
      '    real="$(readlink -f "$p" 2>/dev/null || true)"',
      '    if [ -n "$real" ] && [ "$(basename "$real")" = "antigravity" ] && [ -x "$real" ]; then',
      '      printf "%s\\n" "$real"; return 0',
      '    fi',
      '  done',
      '  if command -v antigravity >/dev/null 2>&1; then',
      '    command -v antigravity; return 0',
      '  fi',
      '  for p in /usr/bin/antigravity /usr/local/bin/antigravity /opt/Antigravity/antigravity /opt/antigravity/antigravity "$HOME/.local/bin/antigravity"; do',
      '    if [ -x "$p" ]; then printf "%s\\n" "$p"; return 0; fi',
      '  done',
      '  shopt -s nullglob',
      '  for p in "$HOME"/*antigravit*/*antigravity*/antigravity "$HOME"/*antigravit*/Antigravity*/antigravity; do',
      '    if [ -x "$p" ]; then printf "%s\\n" "$p"; return 0; fi',
      '  done',
      '  return 1',
      '}',
      'AGY_BIN="$(find_antigravity || true)"',
      'if [ -z "$AGY_BIN" ]; then',
      '  echo "Antigravity executable not found. Set ANTIGRAVITY_BIN=/path/to/antigravity" >&2',
      '  exit 1',
      'fi',
      'nohup "$AGY_BIN" --remote-debugging-address=127.0.0.1 --remote-debugging-port=0 "$@" >/dev/null 2>&1 &',
      'echo "Launched $AGY_BIN with CDP enabled (pid=$!)"',
      '',
    ].join('\n'),
    'utf8'
  );
  fs.chmodSync(debugAgySh, 0o755);

  const desktopFile = path.join(bundleDir, 'Antigravity-Tools.desktop');
  const installedLaunchSh = path.join(targetDir, 'antigravity-tools.sh');
  const installedIcon = path.join(targetDir, 'app-icon.png');
  fs.writeFileSync(
    desktopFile,
    [
      '[Desktop Entry]',
      'Type=Application',
      `Version=1.0`,
      'Name=Antigravity-Tools',
      'Comment=Antigravity UI Customizer & Dual-Pet Hub',
      `Exec="${installedLaunchSh}"`,
      `Icon=${installedIcon}`,
      'Terminal=false',
      'Categories=Utility;Development;',
      'StartupNotify=true',
      '',
    ].join('\n'),
    'utf8'
  );

  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.renameSync(bundleDir, targetDir);

  const totalMb = (computeDirBytes(targetDir) / (1024 * 1024)).toFixed(2);
  console.log(JSON.stringify({
    ok: true,
    executable: path.join(targetDir, 'AntigravityTools'),
    launcher: installedLaunchSh,
    debugLauncher: path.join(targetDir, 'launch-antigravity-debug.sh'),
    desktopFile: path.join(targetDir, 'Antigravity-Tools.desktop'),
    electronVersion: electronVer,
    sizeMB: Number(totalMb),
  }, null, 2));
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
