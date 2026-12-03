const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');

const {
  createBridgeServer,
  detectSchemeForModel,
  isTrustedLocalRequest,
} = require('../src-app/electron/bridge-server.cjs');
const updater = require('../src-app/electron/updater.cjs');

function httpReq({ port, method = 'GET', path = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

test('detectSchemeForModel returns only valid 8-scheme IDs', () => {
  const valid = new Set(['astral', 'sakura', 'azure', 'emerald', 'amber', 'crimson', 'arctic', 'obsidian']);
  for (const model of ['Gemini 2.5 Pro', 'Claude Sonnet 4', 'GPT-5', 'DeepSeek-V3', 'Qwen-Max', 'Kimi', 'MiniMax']) {
    const scheme = detectSchemeForModel(model);
    assert.ok(valid.has(scheme), `Expected valid scheme for ${model}, got ${scheme}`);
  }
});

test('suite-managed updater disables upstream overwrite downloads', async () => {
  const info = await updater.checkForUpdates();
  assert.equal(info.ok, true);
  assert.equal(info.hasUpdate, false);
  assert.equal(info.managedBySuite, true);
  const res = await updater.applyUpdate();
  assert.equal(res.ok, false);
  assert.equal(res.managedBySuite, true);
  assert.match(res.error, /套件统一管理/);
});

test('bridge blocks cross-origin CSRF/RCE, malformed URIs, path traversal, and untrusted WebSocket upgrades', async (t) => {
  assert.equal(typeof isTrustedLocalRequest, 'function');
  const bridge = createBridgeServer({ port: 0 });
  const { port } = await bridge.start();
  t.after(() => bridge.close());

  // 1. Local non-browser health check succeeds without wildcard CORS
  const health = await httpReq({ port, path: '/health' });
  assert.equal(health.status, 200);
  assert.notEqual(health.headers['access-control-allow-origin'], '*');

  // 2. Evil cross-origin POST /api/command is blocked with 403
  const evilCmd = await httpReq({
    port,
    method: 'POST',
    path: '/api/command',
    headers: {
      Origin: 'https://evil.example',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: 'whoami' }),
  });
  assert.equal(evilCmd.status, 403);
  assert.notEqual(evilCmd.headers['access-control-allow-origin'], '*');

  // 3. Sandbox null origin POST is also blocked
  const nullOrigin = await httpReq({
    port,
    method: 'POST',
    path: '/api/settings',
    headers: { Origin: 'null', 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(nullOrigin.status, 403);

  // 4. Trusted same-origin browser request works and reflects only that origin
  const trusted = await httpReq({
    port,
    path: '/health',
    headers: { Origin: `http://127.0.0.1:${port}` },
  });
  assert.equal(trusted.status, 200);
  assert.equal(trusted.headers['access-control-allow-origin'], `http://127.0.0.1:${port}`);

  // 5. Malformed percent-encoding does not crash server
  const badUri = await httpReq({ port, path: '/%E0%A4%A' });
  assert.ok(badUri.status === 400 || badUri.status === 404);

  // 6. Traversal outside dist/public does not leak package.json
  const traversal = await httpReq({ port, path: '/..%2fpackage.json' });
  assert.equal(traversal.status, 404);

  // 7. Cross-origin WebSocket upgrade is rejected
  const wsStatus = await new Promise((resolve, reject) => {
    const sock = net.connect(port, '127.0.0.1', () => {
      sock.write(
        `GET / HTTP/1.1\r\n` +
        `Host: 127.0.0.1:${port}\r\n` +
        `Origin: https://evil.example\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n` +
        `Sec-WebSocket-Version: 13\r\n\r\n`
      );
    });
    let raw = '';
    sock.on('data', (d) => { raw += d.toString('utf8'); sock.destroy(); });
    sock.on('close', () => resolve(raw));
    sock.on('error', reject);
  });
  assert.match(wsStatus, /^HTTP\/1\.1 403\b/);
});

test('bridge suite linkage endpoints toggle dual-pet coexistence safely under origin guard', async (t) => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const suiteConfigPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-suite-')), 'suite.json');
  const bridge = createBridgeServer({ port: 0, suiteConfigPath });
  const { port } = await bridge.start();
  t.after(() => bridge.close());

  const initial = await httpReq({ port, path: '/api/suite/state' });
  assert.equal(initial.status, 200);
  const parsed = JSON.parse(initial.body);
  assert.equal(parsed.allowDualPets, false);
  assert.equal(parsed.available, true);

  const evilToggle = await httpReq({
    port,
    method: 'POST',
    path: '/api/suite/action',
    headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'set-coexist', allowDualPets: true }),
  });
  assert.equal(evilToggle.status, 403);

  const toggle = await httpReq({
    port,
    method: 'POST',
    path: '/api/suite/action',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'set-coexist', allowDualPets: true }),
  });
  assert.equal(toggle.status, 200);
  assert.equal(JSON.parse(toggle.body).allowDualPets, true);
  assert.equal(JSON.parse((await httpReq({ port, path: '/api/suite/state' })).body).allowDualPets, true);
});

test('bridge root "/" serves built Hachimi HTML app instead of 404 JSON', async (t) => {
  const { createBridgeServer: createPluginBridge } = require('../plugin/app/electron/bridge-server.cjs');
  for (const [label, factory] of [['src-app', createBridgeServer], ['plugin', createPluginBridge]]) {
    const bridge = factory({ port: 0 });
    const { port } = await bridge.start();
    t.after(() => bridge.close());
    const res = await httpReq({ port, path: '/' });
    assert.equal(res.status, 200, `${label} bridge "/" must return HTTP 200`);
    assert.match(res.headers['content-type'] || '', /text\/html/i, `${label} bridge "/" must serve text/html, not JSON`);
    assert.ok(res.body.includes('<div id="root"></div>'), `${label} bridge "/" must serve Hachimi index.html`);
  }
});
