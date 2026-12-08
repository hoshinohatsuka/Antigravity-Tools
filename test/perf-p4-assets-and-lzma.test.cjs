// P4 Regression & Guardrail Tests: Animated WebP Sprites, Transparent Alias Resolution & 7zr.exe LZMA2 Pipeline
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const { LoopbackMediaServer } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/media-server.cjs'));

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

test('P4-1: all 50 converted Animated WebP sprites exist with valid RIFF/WEBP headers and total sprites dir is < 30 MB', () => {
  const spritesRoot = path.join(ROOT, 'Antigravity-Dream-Skin/assets/gemineko-hive/sprites');
  const webps = [];
  let totalBytes = 0;
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (ent.isFile()) {
        const st = fs.statSync(p);
        totalBytes += st.size;
        if (ent.name.endsWith('.webp')) {
          const head = fs.readFileSync(p).subarray(0, 12);
          assert.equal(head.subarray(0, 4).toString('ascii'), 'RIFF', `${p} must start with RIFF`);
          assert.equal(head.subarray(8, 12).toString('ascii'), 'WEBP', `${p} must have WEBP fourcc`);
          webps.push(p);
        }
      }
    }
  };
  walk(spritesRoot);
  assert.equal(webps.length, 50, 'All 50 APNG sprites (40 root + 10 heroic) must be converted to Animated WebP');
  assert.ok(totalBytes < 30 * 1024 * 1024, `Total sprites dir (${(totalBytes / 1048576).toFixed(2)} MB) must be < 30 MB (down from 78.24 MB)`);
});

test('P4-2: LoopbackMediaServer transparently resolves legacy .png URLs to .webp and honors staged asset-aliases.json without path escape', async (t) => {
  const tmpHive = fs.mkdtempSync(path.join(os.tmpdir(), 'p4-alias-hive-'));
  t.after(() => fs.rmSync(tmpHive, { recursive: true, force: true }));

  fs.mkdirSync(path.join(tmpHive, 'sprites'), { recursive: true });
  const fakeWebp = Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8Xtest');
  fs.writeFileSync(path.join(tmpHive, 'sprites/claude-thinking.webp'), fakeWebp);
  fs.writeFileSync(
    path.join(tmpHive, 'asset-aliases.json'),
    JSON.stringify({
      'sprites/claude-working.webp': 'sprites/claude-thinking.webp',
      'sprites/evil.webp': '../../outside.webp',
    })
  );

  const srv = new LoopbackMediaServer({ hiveAssetsDir: tmpHive });
  await srv.start();
  t.after(() => srv.close());

  // Legacy .png request to converted + deduplicated alias -> 200 image/webp
  const aliasedRes = await httpGet(srv.hiveSpriteUrl('claude-working.png'));
  assert.equal(aliasedRes.status, 200);
  assert.equal(aliasedRes.headers['content-type'], 'image/webp');
  assert.equal(Buffer.compare(aliasedRes.body, fakeWebp), 0);

  // Path traversal in alias manifest must be rejected (404)
  const evilRes = await httpGet(srv.hiveSpriteUrl('evil.png'));
  assert.equal(evilRes.status, 404);
});

test('P4-3: standalone 7zr.exe compresses and extracts LZMA2 archives into non-ASCII Chinese directory cleanly', (t) => {
  const sevenZr = path.join(ROOT, 'tools/installer/bin/7zr.exe');
  assert.equal(fs.existsSync(sevenZr), true, 'tools/installer/bin/7zr.exe must exist');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'p4-7zr-中文验证-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const srcDir = path.join(tmp, 'src');
  const outDir = path.join(tmp, '解压目标 目录');
  const archive = path.join(tmp, 'payload.7z');
  fs.mkdirSync(path.join(srcDir, 'sub'), { recursive: true });
  const repeated = Buffer.from('Antigravity-Star-Suite-LZMA2-Solid-Test\n'.repeat(1000), 'utf8');
  fs.writeFileSync(path.join(srcDir, 'a.txt'), repeated);
  fs.writeFileSync(path.join(srcDir, 'sub', 'b.txt'), repeated);

  execFileSync(sevenZr, ['a', '-t7z', '-m0=lzma2', '-mx=5', '-md=32m', '-mmt=2', '-ms=on', archive, '*'], {
    cwd: srcDir,
    windowsHide: true,
  });
  const archSize = fs.statSync(archive).size;
  assert.ok(archSize < 1024, `Solid LZMA2 archive (${archSize} B) must deduplicate & compress repeated 80KB payload to < 1KB`);

  fs.mkdirSync(outDir, { recursive: true });
  execFileSync(sevenZr, ['x', '-y', '-bsp1', `-o${outDir}`, archive], { windowsHide: true });
  assert.equal(Buffer.compare(fs.readFileSync(path.join(outDir, 'sub', 'b.txt')), repeated), 0);
});
