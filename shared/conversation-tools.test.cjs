const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  PromptVault,
  cleanUserRequestText,
  parseTranscriptTurns,
  exportConversation,
} = require("./conversation-tools.cjs");

test("PromptVault seeds default cards cleanly and supports create/update/delete/reset persistence", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-prompts-"));
  const file = path.join(dir, "prompts.json");
  const vault = new PromptVault(file);
  const seeded = vault.list();
  assert.equal(seeded.length, 4);
  assert.ok(seeded.some((c) => c.id === "compact-high-fidelity"));

  assert.equal(vault.upsert({ title: "Empty", content: "   " }).ok, false);

  const created = vault.upsert({ title: "My Review", category: "QA", content: "Check all edge cases\nCheck locks" });
  assert.equal(created.ok, true);
  assert.equal(created.cards.length, 5);

  const updated = vault.upsert({ id: created.card.id, title: "Updated QA", category: "Audit", content: "Revised prompt" });
  assert.equal(updated.ok, true);
  assert.equal(updated.cards.length, 5);
  assert.equal(updated.card.title, "Updated QA");

  const reloaded = new PromptVault(file);
  assert.equal(reloaded.list().find((c) => c.id === created.card.id).content, "Revised prompt");

  const removed = reloaded.remove(created.card.id);
  assert.equal(removed.ok, true);
  assert.equal(removed.cards.length, 4);

  reloaded.remove("compact-high-fidelity");
  assert.equal(reloaded.list().length, 3);
  reloaded.resetDefaults();
  assert.equal(reloaded.list().length, 4);
});

test("parseTranscriptTurns & exportConversation clean USER_REQUEST tags and export Markdown & JSON with optional filters", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-export-"));
  const file = path.join(dir, "transcript_full.jsonl");
  const lines = [
    JSON.stringify({
      step_index: 0,
      source: "USER_EXPLICIT",
      type: "USER_INPUT",
      status: "DONE",
      created_at: "2026-12-04T00:00:00Z",
      content: "<USER_REQUEST>\nRefactor css themes cleanly\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nextra\n</ADDITIONAL_METADATA>",
    }),
    JSON.stringify({
      step_index: 1,
      source: "MODEL",
      type: "PLANNER_RESPONSE",
      status: "DONE",
      created_at: "2026-12-04T00:00:05Z",
      model: "gemini-4",
      thinking: "Inspecting css-themes first",
      tool_calls: [{ name: "read_file", args: { Path: "a.css" } }],
      content: "Done updating CSS theme loader.",
    }),
  ];
  fs.writeFileSync(file, lines.join("\n") + "\n");

  assert.equal(cleanUserRequestText("<USER_REQUEST>\nHello\n</USER_REQUEST><ADDITIONAL_METADATA>x</ADDITIONAL_METADATA>"), "Hello");

  const mdFull = exportConversation({ transcriptPath: file, format: "markdown", includeThinking: true, includeTools: true });
  assert.equal(mdFull.ok, true);
  assert.equal(mdFull.turnCount, 2);
  assert.ok(mdFull.content.includes("Refactor css themes cleanly"));
  assert.ok(!mdFull.content.includes("ADDITIONAL_METADATA"));
  assert.ok(mdFull.content.includes("Inspecting css-themes first"));
  assert.ok(mdFull.content.includes("`read_file`"));
  assert.ok(mdFull.content.includes("Done updating CSS theme loader."));

  const mdSlim = exportConversation({ transcriptPath: file, format: "markdown", includeThinking: false, includeTools: false });
  assert.ok(!mdSlim.content.includes("Inspecting css-themes first"));
  assert.ok(!mdSlim.content.includes("read_file"));

  const jsonOut = exportConversation({ transcriptPath: file, format: "json", includeThinking: false, includeTools: true });
  const parsed = JSON.parse(jsonOut.content);
  assert.equal(parsed.turnCount, 2);
  assert.equal(parsed.turns[0].role, "user");
  assert.equal(parsed.turns[1].thinking, undefined);
  assert.deepEqual(parsed.turns[1].toolCalls, [{ name: "read_file" }]);

  // DOM fallback when transcript is missing
  const domFallback = exportConversation({
    transcriptPath: path.join(dir, "missing.jsonl"),
    appDataDir: path.join(dir, "no-brain"),
    domTurns: [
      { role: "user", text: "Hi there" },
      { role: "assistant", text: "Hello!" },
    ],
    format: "markdown",
  });
  assert.equal(domFallback.ok, true);
  assert.equal(domFallback.source, "dom");
  assert.ok(domFallback.content.includes("Hi there") && domFallback.content.includes("Hello!"));
});
