const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { AgentActivityTracker } = require("../src/domain/activity-tracker.cjs");
const { SettingsManager } = require("../src/domain/settings.cjs");

test("AgentActivityTracker accumulates thinking durations, ignores historical replays, caps stuck turns, and rolls over at midnight", () => {
  let nowMs = new Date("2026-12-04T10:00:00+08:00").getTime();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cat-act-"));
  const file = path.join(dir, "activity-today.json");

  const tracker = new AgentActivityTracker({
    storagePath: file,
    now: () => new Date(nowMs),
    maxTurnMs: 10 * 60 * 1000, // 10m cap
  });

  // Historical events must NOT alter phase or accumulate time
  tracker.setPhase("thinking", { historical: true });
  assert.equal(tracker.getSnapshot(0).phase, "offline");
  assert.equal(tracker.getSnapshot(0).todayThinkingMs, 0);

  tracker.setPhase("idle");
  assert.equal(tracker.getSnapshot(0).phase, "idle");

  // Active thinking turn for 45 seconds
  nowMs += 5000;
  tracker.setPhase("thinking");
  nowMs += 45000;
  const during = tracker.getSnapshot(2);
  assert.equal(during.phase, "thinking");
  assert.equal(during.phaseElapsedMs, 45000);
  assert.equal(during.todayThinkingMs, 45000);
  assert.equal(during.todayCompletedTurns, 2);

  tracker.setPhase("idle");
  tracker.save();
  assert.equal(tracker.getSnapshot(2).todayBaseThinkingMs, 45000);

  // Restore on same local date retains persisted duration
  const restored = new AgentActivityTracker({
    storagePath: file,
    now: () => new Date(nowMs),
    maxTurnMs: 10 * 60 * 1000,
  });
  assert.equal(restored.getSnapshot(2).todayThinkingMs, 45000);

  // Stuck turn capped at maxTurnMs (10m)
  restored.setPhase("thinking");
  nowMs += 60 * 60 * 1000;
  assert.equal(restored.getSnapshot(3).todayThinkingMs, 45000 + 10 * 60 * 1000);

  // Next local day resets daily accumulator cleanly
  nowMs = new Date("2026-12-05T00:05:00+08:00").getTime();
  const nextDay = restored.getSnapshot(0);
  assert.equal(nextDay.date, "2026-12-05");
  assert.equal(nextDay.todayThinkingMs, 0);
});

test("Cat-Widget SettingsManager accepts status bubblePage alongside existing pages", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cat-set-"));
  const file = path.join(dir, "settings.json");
  const s = new SettingsManager(file);
  s.update({ bubblePage: "status" });
  assert.equal(new SettingsManager(file).get("bubblePage"), "status");
});
