"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

const {
  GLOBAL_RULES_MAX_BYTES,
  computeSha256Hex,
  createDesktopControl,
} = require(path.join(ROOT, "shared/desktop-control.cjs"));
const {
  createDesktopLiveService,
} = require(path.join(ROOT, "shared/desktop-live.cjs"));
const {
  MOBILE_UPLOAD_MAX_BYTES,
  parseMultipartFileUpload,
  createMobileBridge,
} = require(path.join(ROOT, "shared/mobile-bridge.cjs"));
const {
  computeSshKeySha256Fingerprint,
  createMobileConnectManager,
} = require(path.join(ROOT, "shared/mobile-connect-manager.cjs"));
const {
  validateCronExpression,
  matchesCronDate,
  computeNextRunAt,
  createScheduledTaskManager,
} = require(path.join(ROOT, "shared/scheduled-tasks.cjs"));
const {
  DEFAULT_HUB_CONFIG,
  sanitizeHubConfig,
} = require(path.join(ROOT, "src-hub/migration.cjs"));

function makeFakeSshKeyLine(seedText = "epoch9-ssh-test-key") {
  const keyType = "ssh-ed25519";
  const body = Buffer.concat([
    Buffer.from([0, 0, 0, 11]),
    Buffer.from(keyType, "ascii"),
    Buffer.from([0, 0, 0, 32]),
    createHash("sha256").update(seedText).digest(),
  ]);
  return `${keyType} ${body.toString("base64")}`;
}

async function pairMobileDevice(baseUrl, bridge, { deviceId = "dev-1", deviceName = "Phone", role = "admin" } = {}) {
  const code = bridge.startPairing().code;
  const exRes = await fetch(`${baseUrl}/api/mobile/pair/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, deviceId, deviceName }),
  });
  assert.equal(exRes.status, 200);
  const exJson = await exRes.json();
  if (role === "member") {
    const roleRes = await fetch(`${baseUrl}/api/mobile/devices/${encodeURIComponent(deviceId)}/role`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "member" }),
    });
    assert.equal(roleRes.status, 200);
  }
  return exJson.token;
}

// ---------- 1. Defaults & Granular 4-Capability 403 Gating ----------

test("E9-1: 4 mobile capabilities default OFF in schema/manager/bridge and strictly return 403 when disabled", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e9-caps-"));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  assert.equal(DEFAULT_HUB_CONFIG.mobileSyncReadOnly, false);
  assert.equal(DEFAULT_HUB_CONFIG.mobileBidirectionalChat, false);
  assert.equal(DEFAULT_HUB_CONFIG.mobileRemoteControl, false);
  assert.equal(DEFAULT_HUB_CONFIG.mobileReverseTunnel, false);

  const sanitized = sanitizeHubConfig({ mobileBidirectionalChat: true, mobileRemoteControl: "bad" });
  assert.equal(sanitized.mobileBidirectionalChat, true);
  assert.equal(sanitized.mobileRemoteControl, false);

  const caps = {
    mobileSyncReadOnly: false,
    mobileBidirectionalChat: false,
    mobileRemoteControl: false,
    mobileReverseTunnel: false,
  };
  let mgr = null;
  const bridge = createMobileBridge({
    getCapabilities: () => caps,
    getPort: () => mgr?.getEffectiveBridgePort?.() || 0,
    storePath: path.join(tmpDir, "bridge.json"),
    desktopLive: createDesktopLiveService({ getAppDataDirs: () => [tmpDir] }),
    desktopControl: createDesktopControl({ globalRulesPath: path.join(tmpDir, "AGENTS.md") }),
  });
  mgr = createMobileConnectManager({
    dataDir: tmpDir,
    mobileBridge: bridge,
    allowEphemeralPort: true,
    defaultBridgeEnabled: true,
    defaultBridgePort: 0,
  });
  t.after(async () => {
    bridge.close();
    await mgr.close();
  });

  const snap = await mgr.start();
  assert.deepEqual(snap.bridge.capabilities, {
    mobileSyncReadOnly: false,
    mobileBidirectionalChat: false,
    mobileRemoteControl: false,
    mobileReverseTunnel: false,
  });

  const baseUrl = `http://127.0.0.1:${snap.bridge.effectivePort}`;
  const tok = await pairMobileDevice(baseUrl, bridge, { deviceId: "adm-1" });
  const headers = { Authorization: `Bearer ${tok}` };

  const statusRes = await fetch(`${baseUrl}/api/mobile/status`, { headers });
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.deepEqual(statusJson.capabilities, caps);
  assert.equal(statusJson.acpTunnelSupported, false);

  // All 4 capability groups blocked while OFF
  assert.equal((await fetch(`${baseUrl}/api/mobile/desktop/sessions`, { headers })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/mobile/files/read?path=${encodeURIComponent(path.join(tmpDir, "a.txt"))}`, { headers })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/mobile/desktop/sessions/new`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ text: "hi" }),
  })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/mobile/fs/upload?name=test.txt`, {
    method: "POST",
    headers,
    body: "hello",
  })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/mobile/desktop/rules`, { headers })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/mobile/desktop/control/preset`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ catppuccinAccent: "lavender" }),
  })).status, 403);
});

// ---------- 2. Capability 2: Bidirectional Chat, SSE Stream & 15MB Multipart/Raw Upload ----------

test("E9-2: mobileBidirectionalChat supports multipart/raw 15MB upload limits, /sessions/new, /message, and live SSE /stream", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e9-bidir-"));
  const appDataDir = path.join(tmpDir, "appdata");
  const convId = "conv-e9-stream-01";
  const transcriptPath = path.join(appDataDir, "brain", convId, ".system_generated", "logs", "transcript.jsonl");
  fs.mkdirSync(path.dirname(transcriptPath), { recursive: true });
  fs.writeFileSync(
    transcriptPath,
    JSON.stringify({ step_index: 0, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>Initial prompt</USER_REQUEST>" }) + "\n",
    "utf8",
  );
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const sentMessages = [];
  const spawnedSessions = [];
  const desktopLive = createDesktopLiveService({
    getAppDataDirs: () => [appDataDir],
    streamHeartbeatMs: 5000,
    onSendMessage: async ({ conversationId, text, model }) => {
      sentMessages.push({ conversationId, text, model });
      return { ok: true, delivery: "host-cdp" };
    },
    onSpawnSession: async ({ text, title }) => {
      spawnedSessions.push({ text, title });
      return { ok: true, conversationId: "conv-new-99", delivery: "host-cdp" };
    },
  });

  let mgr = null;
  const bridge = createMobileBridge({
    capabilities: {
      mobileSyncReadOnly: true,
      mobileBidirectionalChat: true,
      mobileRemoteControl: false,
      mobileReverseTunnel: false,
    },
    uploadsBaseDir: tmpDir,
    getPort: () => mgr?.getEffectiveBridgePort?.() || 0,
    storePath: path.join(tmpDir, "bridge.json"),
    desktopLive,
  });
  mgr = createMobileConnectManager({
    dataDir: tmpDir,
    mobileBridge: bridge,
    allowEphemeralPort: true,
    defaultBridgeEnabled: true,
    defaultBridgePort: 0,
  });
  t.after(async () => {
    bridge.close();
    await mgr.close();
  });

  const snap = await mgr.start();
  const baseUrl = `http://127.0.0.1:${snap.bridge.effectivePort}`;
  const tok = await pairMobileDevice(baseUrl, bridge, { deviceId: "mob-bidir" });
  const headers = { Authorization: `Bearer ${tok}` };

  // 1. Multipart binary upload preserves exact bytes (including 0x00 and high bytes)
  const boundary = "----E9TestBoundary123";
  const binaryPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xaa, 0x55, 0x0d, 0x0a, 0x1a, 0x0a]);
  const multipartBody = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="clip.png"\r\nContent-Type: image/png\r\n\r\n`, "utf8"),
    binaryPng,
    Buffer.from(`\r\n--${boundary}--\r\n`, "utf8"),
  ]);
  const parsedMp = parseMultipartFileUpload(`multipart/form-data; boundary=${boundary}`, multipartBody);
  assert.equal(parsedMp.ok, true);
  assert.equal(Buffer.compare(parsedMp.buffer, binaryPng), 0);

  const upRes = await fetch(`${baseUrl}/api/mobile/fs/upload`, {
    method: "POST",
    headers: { ...headers, "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body: multipartBody,
  });
  assert.equal(upRes.status, 201);
  const upJson = await upRes.json();
  assert.equal(upJson.ok, true);
  assert.equal(upJson.displayName, "clip.png");
  assert.equal(Buffer.compare(fs.readFileSync(upJson.path), binaryPng), 0);

  // Raw upload + disallowed extension + oversize > 15MB guard
  const rawRes = await fetch(`${baseUrl}/api/mobile/fs/upload?name=notes.md`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "text/plain" },
    body: "markdown upload body",
  });
  assert.equal(rawRes.status, 201);
  assert.equal((await fetch(`${baseUrl}/api/mobile/fs/upload?name=malware.exe`, {
    method: "POST",
    headers,
    body: "MZ",
  })).status, 400);
  const oversizeStatus = await new Promise((resolve, reject) => {
    const req = http.request(`${baseUrl}/api/mobile/fs/upload?name=huge.png`, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Length": String(MOBILE_UPLOAD_MAX_BYTES + 100),
      },
    }, (res) => {
      res.resume();
      res.on("end", () => resolve(res.statusCode));
    });
    req.on("error", () => {});
    req.end();
    setTimeout(() => reject(new Error("413 upload timeout")), 3000).unref?.();
  });
  assert.equal(oversizeStatus, 413);

  // 2. Sessions list, new session, send message
  const sessRes = await fetch(`${baseUrl}/api/mobile/desktop/sessions`, { headers });
  assert.equal(sessRes.status, 200);
  const sessJson = await sessRes.json();
  assert.equal(sessJson.sessions[0].conversationId, convId);

  const newRes = await fetch(`${baseUrl}/api/mobile/desktop/sessions/new`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Start new E9 task", title: "Epoch 9" }),
  });
  assert.equal(newRes.status, 200);
  const newJson = await newRes.json();
  assert.equal(newJson.conversationId, "conv-new-99");
  assert.equal(spawnedSessions.length, 1);

  const msgRes = await fetch(`${baseUrl}/api/mobile/desktop/sessions/${convId}/message`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Follow up from phone", model: "gemini-2.5-pro" }),
  });
  assert.equal(msgRes.status, 200);
  assert.equal(sentMessages[0].text, "Follow up from phone");

  // 3. Live SSE transcript stream pushes initial snapshot + incremental appended entry
  const ac = new AbortController();
  const streamRes = await fetch(`${baseUrl}/api/mobile/desktop/sessions/${convId}/stream?afterStep=-1`, {
    headers,
    signal: ac.signal,
  });
  assert.equal(streamRes.status, 200);
  const reader = streamRes.body.getReader();
  const first = Buffer.from((await reader.read()).value).toString("utf8");
  assert.match(first, /event: snapshot/);
  assert.match(first, /Initial prompt/);

  fs.appendFileSync(
    transcriptPath,
    JSON.stringify({ step_index: 1, source: "MODEL", type: "PLANNER_RESPONSE", content: "Streaming reply chunk!" }) + "\n",
    "utf8",
  );

  let gotEntry = "";
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline && !gotEntry.includes("Streaming reply chunk!")) {
    const nxt = await Promise.race([
      reader.read(),
      new Promise((r) => setTimeout(() => r({ value: null, done: true }), 1500)),
    ]);
    if (nxt.value) gotEntry += Buffer.from(nxt.value).toString("utf8");
    if (nxt.done) break;
  }
  ac.abort();
  assert.match(gotEntry, /event: entry/);
  assert.match(gotEntry, /Streaming reply chunk!/);
});

// ---------- 3. Capability 3: Remote Theme Preset Control & Rule Sync (SHA-256 + .bak + Admin Gate) ----------

test("E9-3: mobileRemoteControl enforces admin role, SHA-256 optimistic concurrency, .bak backup, and safe preset whitelist", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e9-ctrl-"));
  const globalRulesPath = path.join(tmpDir, "global", "AGENTS.md");
  const wsDir = path.join(tmpDir, "workspace");
  fs.mkdirSync(wsDir, { recursive: true });
  fs.mkdirSync(path.dirname(globalRulesPath), { recursive: true });
  fs.writeFileSync(globalRulesPath, "# Initial Rules\n", "utf8");
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const fakeSkin = {
    state: {
      enabled: false,
      uiPreset: "dream-violet",
      catppuccinFlavor: "mocha",
      catppuccinAccent: "peach",
      hiveCustomSkinDir: "/keep/local/only",
    },
    getAll() { return { ...this.state }; },
    update(patch) { this.state = { ...this.state, ...patch }; return this.getAll(); },
  };
  let updatedHookCount = 0;
  const desktopControl = createDesktopControl({
    globalRulesPath,
    getWorkspaceRoot: () => wsDir,
    skinSettings: fakeSkin,
    onSettingsUpdated: () => { updatedHookCount += 1; },
  });

  assert.equal(GLOBAL_RULES_MAX_BYTES, 256 * 1024);

  let mgr = null;
  const bridge = createMobileBridge({
    skinSettings: fakeSkin,
    capabilities: {
      mobileSyncReadOnly: true,
      mobileBidirectionalChat: false,
      mobileRemoteControl: true,
      mobileReverseTunnel: false,
    },
    desktopControl,
    getPort: () => mgr?.getEffectiveBridgePort?.() || 0,
    storePath: path.join(tmpDir, "bridge.json"),
  });
  mgr = createMobileConnectManager({
    dataDir: tmpDir,
    mobileBridge: bridge,
    allowEphemeralPort: true,
    defaultBridgeEnabled: true,
    defaultBridgePort: 0,
  });
  t.after(async () => {
    bridge.close();
    await mgr.close();
  });

  const snap = await mgr.start();
  const baseUrl = `http://127.0.0.1:${snap.bridge.effectivePort}`;
  const adminTok = await pairMobileDevice(baseUrl, bridge, { deviceId: "adm", role: "admin" });
  const memberTok = await pairMobileDevice(baseUrl, bridge, { deviceId: "mem", role: "member" });

  // Read rules
  const readRes = await fetch(`${baseUrl}/api/mobile/desktop/rules`, {
    headers: { Authorization: `Bearer ${memberTok}` },
  });
  assert.equal(readRes.status, 200);
  const readJson = await readRes.json();
  assert.equal(readJson.sha256, computeSha256Hex("# Initial Rules\n"));

  // Member denied write
  const memWrite = await fetch(`${baseUrl}/api/mobile/desktop/rules`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${memberTok}`, "Content-Type": "application/json" },
    body: JSON.stringify({ content: "# Hack\n", expectedSha256: readJson.sha256 }),
  });
  assert.equal(memWrite.status, 403);

  // Conflict check when expectedSha256 is stale
  const conflictWrite = await fetch(`${baseUrl}/api/mobile/desktop/rules`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${adminTok}`, "Content-Type": "application/json" },
    body: JSON.stringify({ content: "# Conflict\n", expectedSha256: "0".repeat(64) }),
  });
  assert.equal(conflictWrite.status, 409);

  // Valid admin write creates .bak + workspace rule sync
  const okWrite = await fetch(`${baseUrl}/api/mobile/desktop/rules`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${adminTok}`, "Content-Type": "application/json" },
    body: JSON.stringify({ content: "# Updated Rules\n", expectedSha256: readJson.sha256 }),
  });
  assert.equal(okWrite.status, 200);
  assert.equal(fs.readFileSync(`${globalRulesPath}.bak`, "utf8"), "# Initial Rules\n");
  assert.equal(fs.readFileSync(globalRulesPath, "utf8"), "# Updated Rules\n");

  const wsWrite = await fetch(`${baseUrl}/api/mobile/desktop/rules?scope=workspace`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${adminTok}`, "Content-Type": "application/json" },
    body: JSON.stringify({ content: "# Workspace AGENTS\n" }),
  });
  assert.equal(wsWrite.status, 200);
  assert.equal(fs.readFileSync(path.join(wsDir, "AGENTS.md"), "utf8"), "# Workspace AGENTS\n");

  // Remote theme/preset control strips unsafe desktop paths
  const presetRes = await fetch(`${baseUrl}/api/mobile/desktop/control/preset`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminTok}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      enabled: true,
      catppuccinFlavor: "frappe",
      catppuccinAccent: "lavender",
      hiveCustomSkinDir: "C:\\Windows\\System32",
    }),
  });
  assert.equal(presetRes.status, 200);
  const presetJson = await presetRes.json();
  assert.equal(presetJson.settings.catppuccinAccent, "lavender");
  assert.equal(fakeSkin.getAll().hiveCustomSkinDir, "/keep/local/only");
  assert.ok(updatedHookCount >= 1);
});

// ---------- 4. Capability 4: SSH Reverse Tunnel + Host Fingerprint Verification + Reconnect Backoff ----------

test("E9-4: mobileReverseTunnel verifies SSH SHA256 host key, uses StrictHostKeyChecking=yes, and reconnects with backoff", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e9-ssh-"));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const fakePubLine = makeFakeSshKeyLine("relay-host-22");
  const expectedFp = computeSshKeySha256Fingerprint(fakePubLine);
  assert.match(expectedFp, /^SHA256:[A-Za-z0-9+/]+$/);

  const spawnedCalls = [];
  const fakeExecFile = async (cmd, args) => {
    if (cmd === "ssh-keyscan") {
      return { stdout: `relay.example.com ${fakePubLine}\n`, stderr: "" };
    }
    throw new Error(`Unexpected execFile: ${cmd} ${args.join(" ")}`);
  };

  const fakeChildren = [];
  const fakeSpawn = (cmd, args, opts) => {
    const child = new EventEmitter();
    child.pid = 40000 + fakeChildren.length;
    child.killed = false;
    child.stderr = new EventEmitter();
    child.kill = () => {
      child.killed = true;
      child.emit("exit", 0);
    };
    fakeChildren.push(child);
    spawnedCalls.push({ cmd, args, opts });
    return child;
  };

  const mgr = createMobileConnectManager({
    dataDir: tmpDir,
    allowEphemeralPort: true,
    defaultBridgeEnabled: true,
    defaultBridgePort: 0,
    execFileAsync: fakeExecFile,
    spawnFn: fakeSpawn,
    healthyMarkMs: 40,
    backoffBaseMs: 40,
    backoffMaxMs: 160,
  });
  t.after(async () => { await mgr.close(); });

  await mgr.start();
  await mgr.generateRelayKeypair();
  await mgr.updateRelayConfig({ host: "relay.example.com", username: "ubuntu", port: 2222, remotePort: 28016, enabled: true });

  // Blocked while mobileReverseTunnel defaults OFF
  const blockedCap = mgr.connectRelay();
  assert.equal(blockedCap.ok, false);
  assert.equal(blockedCap.capability, "mobileReverseTunnel");

  // Enable capability -> still blocked until fingerprint verified via trustHostKey
  await mgr.updateBridgeConfig({ mobileReverseTunnel: true });
  const unverified = mgr.connectRelay();
  assert.equal(unverified.ok, false);
  assert.equal(unverified.requiresFingerprintVerification, true);

  // Probe & reject mismatched fingerprint
  const probed = await mgr.probeHostFingerprint("relay.example.com", 2222);
  assert.equal(probed.fingerprint, expectedFp);
  assert.throws(() => mgr.trustHostKey({ ...probed, fingerprint: "SHA256:WrongFingerprintValue1234567890" }), /不匹配/);

  // Trust verified fingerprint -> writes relay_known_hosts
  const trusted = mgr.trustHostKey(probed);
  assert.equal(trusted.ok, true);
  assert.equal(fs.readFileSync(trusted.knownHostsPath, "utf8").includes("[relay.example.com]:2222"), true);

  // Connect ssh -R tunnel with StrictHostKeyChecking=yes
  const conn = mgr.connectRelay();
  assert.equal(conn.ok, true);
  assert.equal(spawnedCalls.length, 1);
  assert.equal(spawnedCalls[0].cmd, "ssh");
  assert.equal(spawnedCalls[0].opts.shell, false);
  assert.equal(spawnedCalls[0].args.includes("StrictHostKeyChecking=yes"), true);
  assert.ok(spawnedCalls[0].args.some((a) => a.startsWith("UserKnownHostsFile=") && a.includes("relay_known_hosts")));

  // Wait for healthy mark -> state transitions to 'connected'
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(mgr.getRelaySnapshot().tunnel.state, "connected");

  // Simulate unexpected tunnel drop -> backoff reconnect spawns 2nd child
  fakeChildren[0].stderr.emit("data", Buffer.from("Connection reset by peer\n"));
  fakeChildren[0].emit("exit", 255);
  assert.equal(mgr.getRelaySnapshot().tunnel.state, "reconnecting");

  await new Promise((r) => setTimeout(r, 120));
  assert.ok(spawnedCalls.length >= 2, "Expected exponential backoff reconnect spawn");

  // Disabling stops cleanly
  mgr.disconnectRelay();
  assert.equal(mgr.getRelaySnapshot().tunnel.state, "stopped");
});

// ---------- 5. Scheduled Task Manager (Cron/Interval + Host-Offline Clean Pause) ----------

test("E9-5: scheduled-tasks validates cron, persists tasks, pauses cleanly when host disconnected, and resumes", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-e9-sched-"));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  assert.equal(validateCronExpression("0 9 * * 1-5").ok, true);
  assert.equal(validateCronExpression("*/15 * * * *").ok, true);
  assert.equal(validateCronExpression("75 * * * *").ok, false);
  assert.equal(validateCronExpression("* * *").ok, false);

  const mon9 = new Date(2026, 11, 7, 9, 0, 0, 0); // Monday Dec 7 2026 09:00
  assert.equal(matchesCronDate("0 9 * * 1-5", mon9), true);
  assert.equal(matchesCronDate("0 10 * * 1-5", mon9), false);

  const nextCron = computeNextRunAt({ mode: "cron", cronExpr: "*/10 * * * *" }, new Date(2026, 11, 7, 9, 2, 0).getTime());
  assert.equal(new Date(nextCron).getMinutes(), 10);

  let fakeNow = 1_700_000_000_000;
  let hostOnline = false;
  const executedPrompts = [];

  const mgr = createScheduledTaskManager({
    dataDir: tmpDir,
    nowFn: () => fakeNow,
    isHostConnected: () => hostOnline,
    onExecuteTask: async (task) => {
      executedPrompts.push(task.prompt);
      return { ok: true };
    },
  });
  mgr.start();
  t.after(() => mgr.stop());

  const added = mgr.addTask({
    name: "巡检构建状态",
    prompt: "检查 git status 与测试结果",
    mode: "interval",
    intervalMinutes: 5,
    enabled: true,
  });
  assert.equal(added.ok, true);
  assert.equal(fs.existsSync(path.join(tmpDir, "scheduled-tasks.json")), true);

  // Advance past due while host offline -> pauses cleanly with 0 executions
  fakeNow += 6 * 60_000;
  await mgr.tick();
  assert.equal(executedPrompts.length, 0);
  const pausedSnap = mgr.getSnapshot();
  assert.equal(pausedSnap.pausedCount, 1);
  assert.equal(pausedSnap.tasks[0].lastStatus, "paused-offline");

  // Host reconnects -> resumes cleanly and executes once
  hostOnline = true;
  await mgr.tick();
  assert.equal(executedPrompts.length, 1);
  assert.equal(mgr.getSnapshot().pausedCount, 0);
  assert.equal(mgr.getSnapshot().tasks[0].runCount, 1);
  assert.equal(mgr.getSnapshot().tasks[0].lastStatus, "ok");

  // Reload persistence check
  const reloaded = createScheduledTaskManager({ dataDir: tmpDir });
  assert.equal(reloaded.listTasks().length, 1);
  assert.equal(reloaded.listTasks()[0].runCount, 1);

  reloaded.toggleTask(added.task.id, false);
  assert.equal(reloaded.getSnapshot().enabledCount, 0);
  reloaded.deleteTask(added.task.id);
  assert.equal(reloaded.listTasks().length, 0);
});

// ---------- 6. Cross-Epoch Static Redlines & Package Version Check ----------

test("E9-6: cross-epoch static redlines & version lock 0.7.2 uphold across project codebase", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.version, "0.7.2");

  const forbiddenHas = ":" + "has(";
  const forbiddenKill = "task" + "kill";
  const forbiddenTextRe = new RegExp("\\.\\s*" + "inner" + "Text\\b");
  const largeBase64Re = /data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]{100,}/;

  const { sanitizeCustomCss } = require(path.join(ROOT, "Antigravity-Dream-Skin", "src", "domain", "css-theme-store.cjs"));
  const sanitized = sanitizeCustomCss(`.bad${forbiddenHas}.x){color:red} .ok{color:blue}`);
  assert.equal(sanitized.css.includes(forbiddenHas), false, "sanitizeCustomCss must strip relational selectors");

  const scanDirs = [
    path.join(ROOT, "shared"),
    path.join(ROOT, "src-hub"),
    path.join(ROOT, "Antigravity-Dream-Skin", "src"),
  ];
  const checked = [];
  for (const dir of scanDirs) {
    const walk = (d) => {
      for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, ent.name);
        if (ent.isDirectory()) {
          if (ent.name === "node_modules") continue;
          walk(full);
          continue;
        }
        if (!ent.name.endsWith(".cjs")) continue;
        checked.push(full);
        const src = fs.readFileSync(full, "utf8");
        assert.equal(src.includes(forbiddenKill), false, `Forbidden kill call found in ${full}`);
        const isDomainSanitizerDir = full.includes(`${path.sep}src${path.sep}domain${path.sep}`);
        if (!isDomainSanitizerDir) {
          assert.equal(src.includes(forbiddenHas), false, `Forbidden selector found in ${full}`);
        }
        if (full.includes(`${path.sep}src${path.sep}host${path.sep}`)) {
          assert.equal(forbiddenTextRe.test(src), false, `Forbidden layout getter found in ${full}`);
          if (path.basename(full) !== "theme.cjs") {
            assert.equal(largeBase64Re.test(src), false, `Large inline base64 found in ${full}`);
          }
        }
      }
    };
    walk(dir);
  }
  assert.ok(checked.length >= 20);
});
