const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const {
  ContextMonitor,
  DEFAULT_COMPACT_TEMPLATE,
  buildHighFidelityCompactPrompt,
  humanizeModelName,
} = require('./context-monitor.cjs');

function encodeVarint(num) {
  const bytes = [];
  let n = BigInt(num);
  while (n >= 0x80n) {
    bytes.push(Number((n & 0x7fn) | 0x80n));
    n >>= 7n;
  }
  bytes.push(Number(n));
  return Buffer.from(bytes);
}

function encodeFieldVarint(fieldNum, value) {
  return Buffer.concat([encodeVarint((fieldNum << 3) | 0), encodeVarint(value)]);
}

function encodeFieldBytes(fieldNum, payload) {
  return Buffer.concat([encodeVarint((fieldNum << 3) | 2), encodeVarint(payload.length), payload]);
}

function buildGenMetadataBlob(contextUsed, contextLimit, outTokens) {
  const m10 = Buffer.concat([encodeFieldVarint(1, contextUsed), encodeFieldVarint(4, contextLimit)]);
  const m9 = encodeFieldBytes(10, m10);
  const m4 = encodeFieldVarint(3, outTokens);
  const m1 = Buffer.concat([encodeFieldBytes(4, m4), encodeFieldBytes(9, m9)]);
  return encodeFieldBytes(1, m1);
}

function buildStepMetadataBlob(inputTokens, outputTokens, cacheReadTokens) {
  const usage = Buffer.concat([
    encodeFieldVarint(2, inputTokens),
    encodeFieldVarint(3, outputTokens),
    encodeFieldVarint(5, cacheReadTokens),
  ]);
  // Pad > 20 bytes to satisfy metadata length filter
  const pad = encodeFieldBytes(99, Buffer.alloc(16, 0x20));
  return Buffer.concat([encodeFieldBytes(9, usage), pad]);
}

test('ContextMonitor reads exact contextUsed/contextLimit from SQLite via built-in node:sqlite and merges transcript model & cache rate', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ctx-'));
  const cid = 'conv-test-001';
  const convDir = path.join(tmp, 'conversations');
  const logsDir = path.join(tmp, 'brain', cid, '.system_generated', 'logs');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(logsDir, { recursive: true });

  const dbPath = path.join(convDir, `${cid}.db`);
  const db = new DatabaseSync(dbPath);
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB);');
  db.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);');
  db.prepare('INSERT INTO steps (idx, step_type, metadata) VALUES (?, ?, ?)').run(
    1,
    10,
    buildStepMetadataBlob(10000, 600, 175000)
  );
  db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(
    1,
    buildGenMetadataBlob(185000, 256000, 600)
  );
  db.close();

  fs.writeFileSync(
    path.join(logsDir, 'transcript_full.jsonl'),
    JSON.stringify({
      step_index: 1,
      source: 'MODEL',
      type: 'PLANNER_RESPONSE',
      status: 'DONE',
      model: 'gemini-4-neon-high',
      input_tokens: 10000,
      cache_read_tokens: 175000,
      output_tokens: 600,
    }) + '\n'
  );

  const monitor = new ContextMonitor({ appDataDirs: [tmp], warnPercent: 70, critPercent: 85 });
  const snap = monitor.scan();

  assert.equal(snap.online, true);
  assert.equal(snap.conversationId, cid);
  assert.equal(snap.modelLabel, 'Gemini 4 Neon High');
  assert.equal(snap.contextUsed, 185000);
  assert.equal(snap.contextLimit, 256000);
  assert.equal(snap.contextPercent, 72.3);
  assert.equal(snap.cacheHitPercent, 95);
  assert.equal(snap.level, 'warn');
  assert.equal(snap.compacted, false);
  assert.equal(snap.source, 'sqlite+transcript');

  // Now simulate /compact (step_type = 23) resetting context to compacted summary size
  const db2 = new DatabaseSync(dbPath);
  db2.prepare('INSERT INTO steps (idx, step_type, metadata) VALUES (?, ?, ?)').run(
    2,
    23,
    buildStepMetadataBlob(185000, 4200, 0)
  );
  db2.close();
  // Bump mtime slightly to ensure cache invalidation
  const future = new Date(Date.now() + 2000);
  fs.utimesSync(dbPath, future, future);
  fs.appendFileSync(
    path.join(logsDir, 'transcript_full.jsonl'),
    JSON.stringify({
      step_index: 2,
      type: 'CHECKPOINT',
      input_tokens: 185000,
      output_tokens: 4200,
    }) + '\n'
  );

  const afterCompact = monitor.scan();
  assert.equal(afterCompact.compacted, true);
  assert.equal(afterCompact.contextUsed, 4200);
  assert.equal(afterCompact.contextLimit, 256000);
  assert.equal(afterCompact.level, 'normal');
});

test('buildHighFidelityCompactPrompt returns structured /compact checklist and supports custom template', () => {
  const def = buildHighFidelityCompactPrompt();
  assert.ok(def.startsWith('/compact'));
  assert.ok(def.includes('目标与已拍板决策'));
  assert.equal(def, DEFAULT_COMPACT_TEMPLATE);
  assert.equal(buildHighFidelityCompactPrompt({ customTemplate: '/compact 保留关键进度' }), '/compact 保留关键进度');
  assert.equal(humanizeModelName('gemini-4-carbon-high'), 'Gemini 4 Carbon High');
});
