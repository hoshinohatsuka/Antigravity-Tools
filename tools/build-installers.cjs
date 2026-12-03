// Build unified Antigravity-tools Windows x64 all-in-one installer.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const version = require('../package.json').version;
const out = path.join(root, 'dist/installers');
const stage = path.join(root, 'dist/installer-stage-' + Date.now());
const runtime = path.dirname(require('electron'));
const csc = path.join(process.env.WINDIR, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
const brandIcon = path.join(root, 'assets/brand/app-icon.ico');

if (!fs.existsSync(brandIcon)) {
  throw new Error('Brand icon missing: run `npm run build:icons` first');
}

fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stage, { recursive: true });

const versionInfo = path.join(stage, 'VersionInfo.cs');
fs.writeFileSync(versionInfo, `[assembly: System.Reflection.AssemblyInformationalVersion(${JSON.stringify(version)})]\n`);

try {
  const dir = path.join(stage, 'AntigravityTools');
  const app = path.join(dir, 'resources/app');
  fs.cpSync(runtime, dir, { recursive: true, filter: (f) => path.basename(f) !== 'default_app.asar' });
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

  // Copy Hachimi-Pet electron bridge, prebuilt web dist/public, and full Antigravity plugin payload
  const hachimiDest = path.join(app, 'Antigravity-Hachimi-Pet');
  for (const rel of ['src-app/electron', 'src-app/dist', 'src-app/public', 'src-app/package.json', 'plugin']) {
    const src = path.join(root, 'Antigravity-Hachimi-Pet', rel);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(hachimiDest, rel), {
        recursive: true,
        filter: (f) => !['node_modules', '.git'].includes(path.basename(f)),
      });
    }
  }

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

  // Pack unified payload.zip
  const zip = path.join(stage, 'AntigravityTools.zip');
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory('${dir.replaceAll("'", "''")}','${zip.replaceAll("'", "''")}')`,
    ],
    { stdio: 'inherit' }
  );

  // Compile unified Antigravity-Tools-Setup-<version>-x64.exe
  const target = path.join(out, `Antigravity-Tools-Setup-${version}-x64.exe`);
  execFileSync(
    csc,
    [
      ...common,
      '/r:System.IO.Compression.dll',
      '/r:System.IO.Compression.FileSystem.dll',
      '/win32icon:' + brandIcon,
      '/main:SetupProgram',
      '/resource:' + zip + ',payload.zip',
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
