const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

test("scanWorkspaceGraph builds 0-Token 3D star coordinates, import edges, Red Giants, and RTS districts", () => {
  const { scanWorkspaceGraph } = require("../shared/repo-graph-scanner.cjs");
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), "agy-graph-"));
  try {
    fs.mkdirSync(path.join(tmpRepo, "src-hub"), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, "shared"), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, "test"), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, "node_modules", "ignored-pkg"), { recursive: true });

    fs.writeFileSync(
      path.join(tmpRepo, "src-hub", "main.cjs"),
      "const { helper } = require('../shared/util.cjs');\nhelper();\n"
    );
    fs.writeFileSync(
      path.join(tmpRepo, "shared", "util.cjs"),
      "function helper() { return 42; }\nmodule.exports = { helper };\n"
    );
    fs.writeFileSync(
      path.join(tmpRepo, "test", "app.test.cjs"),
      "import { helper } from '../shared/util.cjs';\n"
    );
    fs.writeFileSync(
      path.join(tmpRepo, "node_modules", "ignored-pkg", "index.js"),
      "module.exports = {};\n"
    );

    const graph = scanWorkspaceGraph(tmpRepo, {
      gitHotCounts: { "shared/util.cjs": 9, "src-hub/main.cjs": 2 },
    });

    assert.equal(graph.tokenCost, 0, "Local AST/regex scanner must consume strictly 0 LLM tokens");
    assert.equal(graph.nodes.length, 3, "node_modules must be excluded");

    const utilNode = graph.nodes.find((n) => n.id === "shared/util.cjs");
    assert.ok(utilNode, "shared/util.cjs star must exist");
    assert.equal(utilNode.isRedGiant, true, "High-churn file (>=5 commits) must be flagged as Red Giant");
    assert.ok(Number.isFinite(utilNode.x) && Number.isFinite(utilNode.y) && Number.isFinite(utilNode.z));

    assert.ok(
      graph.edges.some((e) => e.source === "src-hub/main.cjs" && e.target === "shared/util.cjs"),
      "CommonJS require edge must be resolved"
    );
    assert.ok(
      graph.edges.some((e) => e.source === "test/app.test.cjs" && e.target === "shared/util.cjs"),
      "ESM import edge must be resolved"
    );

    const districtNames = graph.districts.map((d) => d.id).sort();
    assert.deepEqual(districtNames, ["shared", "src-hub", "test"]);
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

test("LiveToolStreamWatcher tails incremental tool calls and command exit failures while ignoring historical baseline", () => {
  const { LiveToolStreamWatcher } = require("../shared/repo-graph-scanner.cjs");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-tool-tail-"));
  try {
    const logFile = path.join(tmpDir, "transcript_full.jsonl");
    // Pre-existing historical entry before watcher starts
    fs.writeFileSync(
      logFile,
      JSON.stringify({
        type: "PLANNER_RESPONSE",
        tool_calls: [{ name: "read_file", args: { Path: "H:/repo/old.cjs" } }],
      }) + "\n"
    );

    const events = [];
    const watcher = new LiveToolStreamWatcher({
      transcriptPath: logFile,
      onEvent: (ev) => events.push(ev),
    });
    watcher.scanOnce();
    assert.equal(events.length, 0, "Historical baseline lines must not fire live events");

    // Append live workspace info + write tool call + failing command output
    const liveLines = [
      JSON.stringify({
        type: "USER_INPUT",
        content: "Active Workspaces:\n- H:\\repo\n<USER_REQUEST>fix test</USER_REQUEST>",
      }),
      JSON.stringify({
        type: "PLANNER_RESPONSE",
        tool_calls: [
          { name: "edit_file", args: { Path: "H:\\repo\\src-hub\\main.cjs" } },
          { name: "run_command", args: { CommandLine: "npm test" } },
        ],
      }),
      JSON.stringify({
        type: "TOOL_RESPONSE",
        name: "run_command",
        output: "Command exited with code 1.\n✖ test failed",
      }),
    ];
    fs.appendFileSync(logFile, liveLines.join("\n") + "\n");
    watcher.scanOnce();

    assert.equal(watcher.activeWorkspace, path.resolve("H:\\repo"));
    assert.ok(events.some((e) => e.kind === "write" && e.relPath === "src-hub/main.cjs"));
    assert.ok(events.some((e) => e.kind === "exec-error" && e.exitCode === 1));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Universe 1 RTS tactical missions build safe, directory-scoped prompts without path traversal", () => {
  const { RTS_MISSIONS, buildRtsTacticalPrompt } = require("../src-labs/pixel-rts/rts-missions.cjs");
  assert.equal(RTS_MISSIONS.length, 4);

  const bad = buildRtsTacticalPrompt({ districtId: "../secret", missionId: "refactor", squad: ["星瞳侦察兵"] });
  assert.equal(bad.ok, false, "Path traversal districtId must be rejected");

  const res = buildRtsTacticalPrompt({
    districtId: "src-hub",
    missionId: "unit-test",
    squad: ["焊枪猫娘 #1", "QA 消防员 #2"],
  });
  assert.equal(res.ok, true);
  assert.ok(res.prompt.includes("src-hub"));
  assert.ok(res.prompt.includes("焊枪猫娘 #1"));
  assert.equal(res.autoSubmit, false, "RTS airdrop must never auto-submit without user confirmation");
});

test("Vendored MIT Three.js loads cleanly without module CORS and GalaxyTimeline compresses session into 15s reel", () => {
  const threeCode = fs.readFileSync(path.resolve(__dirname, "../assets/vendor/three.min.js"), "utf8");
  const ctx = { window: {}, console };
  ctx.globalThis = ctx.window;
  vm.runInNewContext(threeCode, ctx);
  const THREE = ctx.window.THREE;
  assert.ok(THREE && THREE.Scene && THREE.PerspectiveCamera && THREE.BufferGeometry, "THREE globals must instantiate");
  assert.equal(THREE.REVISION, "161");
  const v = new THREE.Vector3(1, 2, 3);
  assert.equal(v.z, 3);

  const { GalaxyTimelineRecorder } = require("../src-labs/code-galaxy/galaxy-timeline.cjs");
  const rec = new GalaxyTimelineRecorder();
  rec.recordEvent({ ts: 1000, kind: "read", source: "src-hub/main.cjs", target: "shared/util.cjs" });
  rec.recordEvent({ ts: 3601000, kind: "write", source: "src-hub/main.cjs", target: "shared/stardust-rpg.cjs" });
  rec.recordEvent({ ts: 7201000, kind: "write", source: "test/app.test.cjs", target: "shared/stardust-rpg.cjs" });

  const reel = rec.buildReelPlan(15000);
  assert.equal(reel.durationMs, 15000);
  assert.equal(reel.keyframes.length, 3);
  assert.ok(reel.keyframes[0].offsetMs >= 0 && reel.keyframes[2].offsetMs <= 15000);
  assert.equal(reel.stats.writeCount, 2);
  assert.equal(reel.stats.readCount, 1);
  assert.equal(reel.stats.touchedFilesCount, 4);
});
