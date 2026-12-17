'use strict';
// Build the unified Antigravity-Tools macOS .app bundle from the installed Electron darwin runtime.
// Must run on macOS (uses PlistBuddy, sips, iconutil, codesign, ditto, hdiutil). Unsigned/ad-hoc signed only.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { stageAppPayload } = require('./lib/stage-app.cjs');

if (process.platform !== 'darwin') {
  throw new Error('build-mac.cjs must run on macOS (GitHub Actions macos runner).');
}

const root = path.resolve(__dirname, '..');
const version = require('../package.json').version;
const arch = process.env.MAC_ARCH || (process.arch === 'arm64' ? 'arm64' : 'x64');
const outBase = path.join(root, 'dist', `mac-${arch}`);
const appName = 'Antigravity Tools';
const appPath = path.join(outBase, `${appName}.app`);
const electronApp = path.join(root, 'node_modules', 'electron', 'dist', 'Electron.app');
const brandPng = path.join(root, 'assets', 'brand', 'app-icon-256.png');

if (!fs.existsSync(electronApp)) throw new Error('Electron.app not found; run `npm ci` on macOS first.');
if (!fs.existsSync(brandPng)) throw new Error('Brand icon missing: assets/brand/app-icon-256.png');

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });
const plist = (file, cmd) => execFileSync('/usr/libexec/PlistBuddy', ['-c', cmd, file], { stdio: 'pipe' });
const setPlist = (file, key, value) => {
  try { plist(file, `Set :${key} ${value}`); } catch { plist(file, `Add :${key} string ${value}`); }
};

fs.rmSync(outBase, { recursive: true, force: true });
fs.mkdirSync(outBase, { recursive: true });
fs.cpSync(electronApp, appPath, { recursive: true, verbatimSymlinks: true });

const contents = path.join(appPath, 'Contents');
const resources = path.join(contents, 'Resources');
const infoPlist = path.join(contents, 'Info.plist');

fs.rmSync(path.join(resources, 'default_app.asar'), { force: true });
fs.renameSync(path.join(contents, 'MacOS', 'Electron'), path.join(contents, 'MacOS', 'AntigravityTools'));
setPlist(infoPlist, 'CFBundleExecutable', 'AntigravityTools');
setPlist(infoPlist, 'CFBundleName', appName);
setPlist(infoPlist, 'CFBundleDisplayName', appName);
setPlist(infoPlist, 'CFBundleIdentifier', 'com.hoshinohatsuka.antigravity-tools');
setPlist(infoPlist, 'CFBundleShortVersionString', version);
setPlist(infoPlist, 'CFBundleVersion', version);
setPlist(infoPlist, 'CFBundleIconFile', 'app-icon.icns');
try { plist(infoPlist, 'Delete :ElectronAsarIntegrity'); } catch {}

// Icon: PNG -> .icns
const iconset = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-iconset-')) + '.iconset';
fs.mkdirSync(iconset, { recursive: true });
for (const [size, name] of [[16, 'icon_16x16.png'], [32, 'icon_16x16@2x.png'], [32, 'icon_32x32.png'], [64, 'icon_32x32@2x.png'], [128, 'icon_128x128.png'], [256, 'icon_128x128@2x.png'], [256, 'icon_256x256.png']]) {
  run('sips', ['-z', String(size), String(size), brandPng, '--out', path.join(iconset, name)], { stdio: 'ignore' });
}
run('iconutil', ['-c', 'icns', iconset, '-o', path.join(resources, 'app-icon.icns')]);
fs.rmSync(path.join(resources, 'electron.icns'), { force: true });

const app = path.join(resources, 'app');
fs.mkdirSync(app, { recursive: true });
stageAppPayload({ root, app, version });

// Ad-hoc signature so Apple Silicon will launch it (not notarized; users must right-click > Open once).
try {
  run('codesign', ['--force', '--deep', '--sign', '-', appPath]);
} catch (err) {
  console.warn('ad-hoc codesign failed (continuing):', err.message);
}

const zipName = `Antigravity-Tools-${version}-mac-${arch}.zip`;
const dmgName = `Antigravity-Tools-${version}-mac-${arch}.dmg`;
run('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', appPath, path.join(outBase, zipName)]);
const dmgStage = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-dmg-'));
fs.cpSync(appPath, path.join(dmgStage, `${appName}.app`), { recursive: true, verbatimSymlinks: true });
fs.symlinkSync('/Applications', path.join(dmgStage, 'Applications'));
run('hdiutil', ['create', '-volname', appName, '-srcfolder', dmgStage, '-ov', '-format', 'UDZO', path.join(outBase, dmgName)]);
fs.rmSync(dmgStage, { recursive: true, force: true });
fs.rmSync(iconset, { recursive: true, force: true });

console.log(JSON.stringify({ ok: true, arch, version, app: appPath, zip: path.join(outBase, zipName), dmg: path.join(outBase, dmgName) }, null, 2));
