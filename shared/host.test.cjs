"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { PAGE_URL, WS_URL, Cdp, discover, discoverAll } = require("./host.cjs");

test("discoverAll returns multiple unique workspace page targets while discover respects limit 1", async (t) => {
  const srv = http.createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify([
      { type: "page", url: "https://example.com/", webSocketDebuggerUrl: "ws://127.0.0.1:9222/devtools/page/skip" },
      { type: "page", url: "https://127.0.0.1:63180/", webSocketDebuggerUrl: "ws://127.0.0.1:9222/devtools/page/a" },
      { type: "page", url: "https://127.0.0.1:63180/", webSocketDebuggerUrl: "ws://127.0.0.1:9222/devtools/page/a" },
      { type: "page", url: "http://localhost:8080/workspace2", webSocketDebuggerUrl: "ws://127.0.0.1:9222/devtools/page/b" },
    ]));
  });
  await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-host-"));
  const f1 = path.join(tmpDir, "DevToolsActivePort-1");
  const fBad = path.join(tmpDir, "DevToolsActivePort-bad");
  fs.writeFileSync(f1, `${srv.address().port}\n/devtools/browser/1\n`);
  fs.writeFileSync(fBad, `1\n/devtools/browser/bad\n`);
  t.after(() => {
    srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const all = await discoverAll({ candidates: [f1, fBad] });
  assert.equal(all.length, 2);
  assert.deepEqual(all.map((x) => x.target.webSocketDebuggerUrl), [
    "ws://127.0.0.1:9222/devtools/page/a",
    "ws://127.0.0.1:9222/devtools/page/b",
  ]);

  const first = await discover({ candidates: [f1, fBad] });
  assert.equal(first?.target?.webSocketDebuggerUrl, "ws://127.0.0.1:9222/devtools/page/a");
});

// The 2.34.x host serves the workspace over https from its own loopback port, which is not the
// debug port. Matching only http + the debug port made both plugins report "等待连接".
test("page matching accepts the https workspace page on a separate loopback port", () => {
  assert.ok(PAGE_URL.test("https://127.0.0.1:63180/"));
  assert.ok(PAGE_URL.test("http://127.0.0.1:57914/"));
  assert.ok(PAGE_URL.test("http://localhost:8080/app"));
});

test("page matching still ignores non-workspace targets", () => {
  assert.ok(!PAGE_URL.test("data:text/html;charset=utf-8,%3Chtml%3E"));
  assert.ok(!PAGE_URL.test("plugin://swarm--swarm_board-57772/?token=x"));
  assert.ok(!PAGE_URL.test("https://example.com/"));
  assert.ok(!PAGE_URL.test("https://127.0.0.1.evil.com/"));
});

test("only loopback websocket urls can be attached", () => {
  assert.throws(() => new Cdp("ws://10.0.0.5:9222/devtools/page/x"), /仅允许本机宿主/);
  assert.ok(WS_URL.test("ws://127.0.0.1:63708/devtools/page/4514EE78"));
});

test("Cdp forwards incoming protocol events such as Runtime.bindingCalled to onEvent", async (t) => {
  const { WebSocketServer } = require("./vendor/ws");
  const wss = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await new Promise((resolve) => wss.once("listening", resolve));
  t.after(() => wss.close());

  wss.on("connection", (ws) => {
    ws.on("message", (raw) => {
      const req = JSON.parse(raw.toString());
      ws.send(JSON.stringify({ id: req.id, result: {} }));
      ws.send(JSON.stringify({
        method: "Runtime.bindingCalled",
        params: { name: "__agyToolsSend", payload: '{"type":"export-chat"}' },
      }));
    });
  });

  const events = [];
  const client = new Cdp(`ws://127.0.0.1:${wss.address().port}/devtools/page/1`, {
    onEvent: (method, params) => events.push({ method, params }),
  });
  await client.send("Runtime.enable");
  await new Promise((resolve) => setTimeout(resolve, 40));
  client.close();

  assert.equal(events.length, 1);
  assert.equal(events[0].method, "Runtime.bindingCalled");
  assert.equal(events[0].params.name, "__agyToolsSend");
  assert.equal(events[0].params.payload, '{"type":"export-chat"}');
});
