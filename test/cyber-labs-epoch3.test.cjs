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

test("Composer Rainbow Glow, Pixel RTS Hub console, Stardust RPG ledger, and BetterGravity menu are wired without Universe 8", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const root = path.resolve(__dirname, "..");

  // Removed Universe 8 files must not exist
  assert.equal(fs.existsSync(path.join(root, "shared", "qr-svg.cjs")), false);
  assert.equal(fs.existsSync(path.join(root, "shared", "openrgb-client.cjs")), false);
  assert.equal(fs.existsSync(path.join(root, "src-labs", "tactical-deck", "tactical-deck-service.cjs")), false);

  const html = fs.readFileSync(path.join(root, "src-hub", "renderer", "index.html"), "utf8");
  const renderer = fs.readFileSync(path.join(root, "src-hub", "renderer", "renderer.cjs"), "utf8");
  const preload = fs.readFileSync(path.join(root, "src-hub", "preload.cjs"), "utf8");

  // Hub has dedicated BetterGravity tab, RTS Hub dispatch, conflict modal, composer glow, and RPG ledger
  assert.ok(html.includes('data-tab="bettergravity"'), "BetterGravity tab button must exist");
  assert.ok(html.includes('data-panel="bettergravity"'), "BetterGravity panel must exist");
  assert.ok(html.includes('id="composer-conflict-modal"'), "Composer input conflict guard modal must exist");
  assert.ok(html.includes('id="rts-hub-fill-btn"'), "RTS Hub safe refactor dispatch button must exist");
  assert.ok(html.includes('id="labs-composer-glow"'), "Google-style composer glow toggle must exist");
  assert.ok(html.includes('id="rpg-history-list"'), "RPG stardust ledger list must exist");
  assert.equal(html.includes("labs-tactical-deck"), false, "Deleted Universe 8 deck UI must not exist");
  assert.equal(html.includes("labs-openrgb"), false, "Deleted Universe 8 OpenRGB UI must not exist");
  assert.equal(preload.includes("rotateDeckToken"), false, "Deleted Universe 8 preload bridge must not exist");
  assert.ok(renderer.includes("openComposerConflictModal") && renderer.includes("dispatchRtsMission"));

  // Floating Pixel RTS must route clicks back to Hub console instead of blindly overwriting host composer
  const rtsRenderer = fs.readFileSync(path.join(root, "src-labs", "pixel-rts", "rts-renderer.cjs"), "utf8");
  assert.ok(rtsRenderer.includes("openHubDispatch"), "Floating RTS must delegate prompt filling to Hub");
  assert.equal(rtsRenderer.includes("dispatchMission"), false, "Floating RTS must not inject prompts directly");
});
