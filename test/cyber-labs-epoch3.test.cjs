const { test } = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const http = require("node:http");

function httpJson(url, options = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const bodyBuf = options.body ? Buffer.from(JSON.stringify(options.body), "utf8") : null;
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: options.method || "GET",
        headers: {
          ...(options.headers || {}),
          ...(bodyBuf ? { "Content-Type": "application/json", "Content-Length": bodyBuf.length } : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json = null;
          try { json = JSON.parse(text); } catch {}
          resolve({ status: res.statusCode, text, json });
        });
      }
    );
    req.on("error", reject);
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

test("Universe 5 PetChoreographer enforces 0-voice/0-mic silent comic bubbles, 90px shy mouse dodge, and parabolic ball arc", () => {
  const {
    COMIC_BUBBLE_LINES,
    SHY_DODGE_RADIUS_PX,
    computeShyDodgePosition,
    sampleBallArc,
    PetChoreographer,
  } = require("../shared/pet-choreographer.cjs");

  assert.equal(SHY_DODGE_RADIUS_PX, 90);
  assert.ok(COMIC_BUBBLE_LINES.length >= 24, `Expected >=24 curated comic lines, got ${COMIC_BUBBLE_LINES.length}`);

  const choreo = new PetChoreographer();
  assert.equal(choreo.voiceEnabled, false, "Catgirl must NEVER speak aloud (zero TTS)");
  assert.equal(choreo.micEnabled, false, "Choreographer must NEVER access microphone (zero STT)");

  const b1 = choreo.pickBubble("test_pass");
  const b2 = choreo.pickBubble("test_pass");
  assert.notEqual(b1.line, b2.line, "Consecutive comic bubbles in same category must rotate without immediate repeat");

  const workArea = { x: 0, y: 0, width: 1920, height: 1080 };
  const petBox = { x: 800, y: 600, width: 200, height: 220 }; // center = (900, 710)

  // Far cursor (300px away) -> no dodge
  const calm = computeShyDodgePosition(petBox, { x: 1200, y: 710 }, workArea);
  assert.equal(calm.dodging, false);
  assert.equal(calm.x, 800);

  // Close cursor (30px away from center) -> shy retreat pushes center > 90px away!
  const shy = computeShyDodgePosition(petBox, { x: 920, y: 710 }, workArea);
  assert.equal(shy.dodging, true);
  const newCenterX = shy.x + petBox.width / 2;
  const newCenterY = shy.y + petBox.height / 2;
  const distAfter = Math.hypot(newCenterX - 920, newCenterY - 710);
  assert.ok(distAfter > 90, `Expected retreated center distance > 90px, got ${distAfter}`);

  // Parabolic code-ball toss between left Cat-Widget and right Hachimi-Pet
  const p0 = sampleBallArc({ x: 180, y: 860 }, { x: 1680, y: 860 }, 0);
  const pMid = sampleBallArc({ x: 180, y: 860 }, { x: 1680, y: 860 }, 0.5);
  const p1 = sampleBallArc({ x: 180, y: 860 }, { x: 1680, y: 860 }, 1);
  assert.equal(p0.x, 180);
  assert.equal(p1.x, 1680);
  assert.ok(pMid.y < 860 - 120, "Midpoint of tossed file ball must arc high above endpoints");
});

test("Universe 8 zero-dependency QR SVG encoder produces standards-compliant finder/timing matrix and crisp SVG", () => {
  const { encodeQrMatrix, renderQrSvg } = require("../shared/qr-svg.cjs");
  const url = "http://192.168.1.88:54321/?t=0123456789abcdef0123456789abcdef0123456789abcdef";
  const qr = encodeQrMatrix(url);

  assert.equal(qr.size, 21 + 4 * (qr.version - 1));
  assert.equal(qr.modules.length, qr.size);
  // Top-left 7x7 finder outer border & 3x3 dark core
  for (let i = 0; i < 7; i++) {
    assert.equal(qr.modules[0][i], true);
    assert.equal(qr.modules[6][i], true);
    assert.equal(qr.modules[i][0], true);
    assert.equal(qr.modules[i][6], true);
  }
  assert.equal(qr.modules[3][3], true, "Finder center must be dark");
  assert.equal(qr.modules[1][1], false, "Finder inner ring must be light");

  const svg = renderQrSvg(url, { margin: 2 });
  assert.ok(svg.startsWith("<svg ") && svg.includes("<path ") && svg.endsWith("</svg>"));
});

test("Universe 8 LAN Tactical Deck enforces RFC1918 private IP guard, 256-bit token auth, haptic actions, and instant token rotation", async () => {
  const { isPrivateLanIp, createTacticalDeckService } = require("../src-labs/tactical-deck/tactical-deck-service.cjs");

  assert.equal(isPrivateLanIp("127.0.0.1"), true);
  assert.equal(isPrivateLanIp("::1"), true);
  assert.equal(isPrivateLanIp("192.168.31.18"), true);
  assert.equal(isPrivateLanIp("10.12.0.4"), true);
  assert.equal(isPrivateLanIp("172.16.5.1"), true);
  assert.equal(isPrivateLanIp("172.31.255.250"), true);
  assert.equal(isPrivateLanIp("::ffff:192.168.1.9"), true);
  assert.equal(isPrivateLanIp("172.32.0.1"), false);
  assert.equal(isPrivateLanIp("8.8.8.8"), false);
  assert.equal(isPrivateLanIp("1.1.1.1"), false);

  const triggered = [];
  const deck = createTacticalDeckService({
    host: "127.0.0.1",
    getSnapshot: () => ({ contextPct: 63.5, stardust: 320, phase: "thinking", shaderEnabled: false }),
    onAction: async (act) => {
      triggered.push(act);
      return { ok: true, message: "executed:" + act };
    },
  });

  await deck.setEnabled(true);
  try {
    const info = deck.getStatus();
    assert.equal(info.enabled, true);
    assert.ok(info.port > 0);
    assert.equal(info.token.length, 64, "256-bit hex pairing token must be 64 hex chars");
    assert.ok(info.qrSvg.startsWith("<svg "));

    const base = `http://127.0.0.1:${info.port}`;
    // Unauthorized without token
    const unauth = await httpJson(`${base}/api/state`);
    assert.equal(unauth.status, 401);

    // Authorized LCARS HTML & state with token
    const pageRes = await httpJson(`${base}/?t=${info.token}`);
    assert.equal(pageRes.status, 200);
    assert.ok(pageRes.text.includes("LCARS") && pageRes.text.includes("navigator.vibrate"));

    const stateRes = await httpJson(`${base}/api/state?t=${info.token}`);
    assert.equal(stateRes.status, 200);
    assert.equal(stateRes.json.contextPct, 63.5);

    const actRes = await httpJson(`${base}/api/action?t=${info.token}`, {
      method: "POST",
      body: { action: "toss-ball" },
    });
    assert.equal(actRes.status, 200);
    assert.equal(actRes.json.ok, true);
    assert.deepEqual(triggered, ["toss-ball"]);

    // One-click token rotation immediately kicks out old token!
    const oldToken = info.token;
    const rotated = deck.rotateToken();
    assert.notEqual(rotated.token, oldToken);
    const kicked = await httpJson(`${base}/api/state?t=${oldToken}`);
    assert.equal(kicked.status, 401, "Rotated-out token must immediately return 401");
    const freshOk = await httpJson(`${base}/api/state?t=${rotated.token}`);
    assert.equal(freshOk.status, 200);
  } finally {
    await deck.stop();
  }
});

test("Universe 8 OpenRGB TCP client speaks ORGB binary packets and falls back cleanly when server is absent", async () => {
  const { OpenRgbClient, buildOrgbPacket } = require("../shared/openrgb-client.cjs");

  // Verify raw header framing: 'ORGB' + uint32LE devIdx + uint32LE pktId + uint32LE len
  const sample = buildOrgbPacket(0, 50, Buffer.from("Antigravity\0", "ascii"));
  assert.equal(sample.subarray(0, 4).toString("ascii"), "ORGB");
  assert.equal(sample.readUInt32LE(8), 50);

  const receivedPackets = [];
  const server = net.createServer((socket) => {
    let buf = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 16) {
        const devIdx = buf.readUInt32LE(4);
        const pktId = buf.readUInt32LE(8);
        const payloadLen = buf.readUInt32LE(12);
        if (buf.length < 16 + payloadLen) break;
        const payload = buf.subarray(16, 16 + payloadLen);
        buf = buf.subarray(16 + payloadLen);
        receivedPackets.push({ devIdx, pktId, payload });

        if (pktId === 0) {
          // Reply with controller count = 1
          const p = Buffer.alloc(4);
          p.writeUInt32LE(1, 0);
          socket.write(buildOrgbPacket(0, 0, p));
        } else if (pktId === 1) {
          // Reply with minimal controller data where LED count = 3
          // Format needed by our lightweight parser or fallback LED count
          const p = Buffer.alloc(8);
          p.writeUInt32LE(8, 0); // data_size
          p.writeUInt16LE(3, 4); // led count hint
          socket.write(buildOrgbPacket(devIdx, 1, p));
        }
      }
    });
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;

  const client = new OpenRgbClient({ port });
  try {
    await client.setEnabled(true);
    await client.setPhase("thinking");
    // Wait briefly for async socket handshake + LED update packet
    for (let i = 0; i < 20 && !receivedPackets.some((p) => p.pktId === 1050); i++) {
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.ok(receivedPackets.some((p) => p.pktId === 50), "Must send SET_CLIENT_NAME (50)");
    const ledPkt = receivedPackets.find((p) => p.pktId === 1050);
    assert.ok(ledPkt, "Must send RGBCONTROLLER_UPDATELEDS (1050)");
    // Astral Violet #a855f7 -> R=0xa8, G=0x55, B=0xf7 in first LED slot (offset 6)
    assert.equal(ledPkt.payload[6], 0xa8);
    assert.equal(ledPkt.payload[7], 0x55);
    assert.equal(ledPkt.payload[8], 0xf7);
  } finally {
    client.stop();
    await new Promise((r) => server.close(r));
  }

  // Graceful fallback when OpenRGB is not running
  const offlineClient = new OpenRgbClient({ port: 65431 });
  await offlineClient.setEnabled(true);
  await offlineClient.setPhase("error");
  assert.equal(offlineClient.getStatus().connected, false);
  assert.equal(offlineClient.getStatus().currentHex, "#ef4444");
  offlineClient.stop();
});
