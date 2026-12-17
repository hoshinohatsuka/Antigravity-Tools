// Build unified Antigravity-tools Windows x64 all-in-one installer (LZMA2 via standalone 7zr.exe).
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const version = require('../package.json').version;
const out = path.join(root, 'dist/installers');
const stage = path.join(root, 'dist/installer-stage-' + Date.now());
const runtime = path.dirname(require('electron'));
const csc = path.join(process.env.WINDIR, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
const sevenZr = path.join(__dirname, 'installer/bin/7zr.exe');
const brandIcon = path.join(root, 'assets/brand/app-icon.ico');
const KEPT_ELECTRON_LOCALES = new Set(['en-US.pak', 'zh-CN.pak', 'zh-TW.pak']);

if (!fs.existsSync(brandIcon)) {
  throw new Error('Brand icon missing: run `npm run build:icons` first');
}
if (!fs.existsSync(sevenZr)) {
  throw new Error('Missing standalone LZMA archiver: tools/installer/bin/7zr.exe');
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

fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stage, { recursive: true });

const versionInfo = path.join(stage, 'VersionInfo.cs');
fs.writeFileSync(versionInfo, `[assembly: System.Reflection.AssemblyInformationalVersion(${JSON.stringify(version)})]\n`);

try {
  const dir = path.join(stage, 'AntigravityTools');
  const app = path.join(dir, 'resources/app');
  fs.cpSync(runtime, dir, {
    recursive: true,
    filter: (f) => {
      const base = path.basename(f);
      if (base === 'default_app.asar') return false;
      if (path.basename(path.dirname(f)) === 'locales' && base.endsWith('.pak') && !KEPT_ELECTRON_LOCALES.has(base)) {
        return false;
      }
      return true;
    },
  });
  fs.renameSync(path.join(dir, 'electron.exe'), path.join(dir, 'AntigravityTools.exe'));
  fs.copyFileSync(brandIcon, path.join(dir, 'app-icon.ico'));
  fs.mkdirSync(app, { recursive: true });

  // Copy unified hub, cyber labs, shared libraries, brand icons, legal docs, and sync utility
  for (const name of ['src-hub', 'src-labs', 'shared', 'assets', 'LICENSE', 'NOTICE.md', 'ASSETS.md']) {
    if (fs.existsSync(path.join(root, name))) {
      fs.cpSync(path.join(root, name), path.join(app, name), { recursive: true });
    }
  }
  fs.mkdirSync(path.join(app, 'tools'), { recursive: true });
  fs.copyFileSync(path.join(root, 'tools/sync-hachimi-plugin.cjs'), path.join(app, 'tools/sync-hachimi-plugin.cjs'));

  // Copy Cat-Widget & Dream-Skin runtime sources and assets
  for (const project of ['Antigravity-Cat-Widget', 'Antigravity-Dream-Skin']) {
    for (const sub of ['src', 'assets']) {
      fs.cpSync(path.join(root, project, sub), path.join(app, project, sub), { recursive: true });
    }
    if (fs.existsSync(path.join(app, project, 'assets/references'))) {
      throw new Error('Reference images must not enter installer');
    }
  }

  // Copy Hachimi-Pet runtime & Antigravity plugin payload (single authoritative plugin copy)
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
      throw new Error(`Forbidden Physics-Pet build directory must not enter installer: ${forbidden}`);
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
      throw new Error(`Forbidden Hakimi3D-Pet directory must not enter installer: ${forbidden}`);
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
      throw new Error(`Forbidden HakimiLoop-Pet directory must not enter installer: ${forbidden}`);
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
      throw new Error(`Forbidden MischiefCat-Pet directory must not enter installer: ${forbidden}`);
    }
  }
  deduplicateStagedHiveAssets(path.join(app, 'Antigravity-Dream-Skin/assets/gemineko-hive'));

  fs.writeFileSync(
    path.join(app, 'package.json'),
    JSON.stringify({ name: 'antigravity-tools', version, main: 'src-hub/main.cjs' }, null, 2) + '\n'
  );

  // Compile ForegroundHost.exe for Cat-Widget native host window tracking
  execFileSync(
    csc,
    [
      '/nologo',
      '/target:exe',
      '/optimize+',
      '/out:' + path.join(app, 'Antigravity-Cat-Widget/src/native/ForegroundHost.exe'),
      path.join(root, 'Antigravity-Cat-Widget/src/native/ForegroundHost.cs'),
    ],
    { stdio: 'inherit' }
  );

  // Compile PhysicsDesktopHost.exe for Physics-Pet native Win32 DPI & platform tracking
  fs.mkdirSync(path.join(app, 'Antigravity-Physics-Pet/native'), { recursive: true });
  execFileSync(
    csc,
    [
      '/nologo',
      '/target:exe',
      '/optimize+',
      '/r:System.Windows.Forms.dll',
      '/r:System.Drawing.dll',
      '/r:System.Web.Extensions.dll',
      '/out:' + path.join(app, 'Antigravity-Physics-Pet/native/PhysicsDesktopHost.exe'),
      path.join(root, 'Antigravity-Physics-Pet/native/PhysicsDesktopHost.cs'),
    ],
    { stdio: 'inherit' }
  );

  // Compile MischiefCursorTug.exe for MischiefCat opt-in Win32 soft cursor tug
  fs.mkdirSync(path.join(app, 'Antigravity-MischiefCat-Pet/native'), { recursive: true });
  execFileSync(
    csc,
    [
      '/nologo',
      '/codepage:65001',
      '/platform:x64',
      '/target:exe',
      '/optimize+',
      '/r:System.Web.Extensions.dll',
      '/out:' + path.join(app, 'Antigravity-MischiefCat-Pet/native/MischiefCursorTug.exe'),
      path.join(root, 'Antigravity-MischiefCat-Pet/native/MischiefCursorTug.cs'),
    ],
    { stdio: 'inherit' }
  );

  // Compile StartupSettings.exe with new brand icon
  const common = [
    '/nologo',
    '/codepage:65001',
    '/target:winexe',
    '/optimize+',
    '/r:System.Windows.Forms.dll',
    '/r:System.Drawing.dll',
    '/r:Microsoft.CSharp.dll',
    '/r:System.Xml.Linq.dll',
  ];
  const sources = path.join(__dirname, 'installer');
  execFileSync(
    csc,
    [
      ...common,
      '/win32icon:' + brandIcon,
      '/out:' + path.join(dir, 'StartupSettings.exe'),
      versionInfo,
      path.join(sources, 'StartupSettings.cs'),
      path.join(sources, 'HostConnection.cs'),
    ],
    { stdio: 'inherit' }
  );

  // Pack unified payload.7z with solid LZMA2 dictionary via standalone 7zr.exe
  const archive7z = path.join(stage, 'AntigravityTools.7z');
  execFileSync(
    sevenZr,
    ['a', '-t7z', '-m0=lzma2', '-mx=5', '-md=32m', '-mmt=2', '-ms=on', archive7z, '*'],
    { cwd: dir, stdio: 'inherit' }
  );

  // Compile unified Antigravity-Tools-Setup-<version>-x64.exe
  const target = path.join(out, `Antigravity-Tools-Setup-${version}-x64.exe`);
  execFileSync(
    csc,
    [
      ...common,
      '/win32icon:' + brandIcon,
      '/main:SetupProgram',
      '/resource:' + archive7z + ',payload.7z',
      '/resource:' + sevenZr + ',7zr.exe',
      '/out:' + target,
      versionInfo,
      path.join(sources, 'StartupSettings.cs'),
      path.join(sources, 'HostConnection.cs'),
      path.join(sources, 'SetupProgram.cs'),
    ],
    { stdio: 'inherit' }
  );
  console.log(target);
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
