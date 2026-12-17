'use strict';
// Shared staging of the Antigravity-Tools app payload (used by build-linux.cjs and build-mac.cjs).
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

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


function stageAppPayload({ root, app, version }) {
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
}

module.exports = { stageAppPayload, deduplicateStagedHiveAssets };
