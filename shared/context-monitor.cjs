const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const DEFAULT_CONTEXT_LIMIT = 256000;
const GEMINI_NATIVE_1M = 1048576;
const GEMINI_NATIVE_2M = 2097152;

const DEFAULT_COMPACT_TEMPLATE = [
  '/compact',
  '请执行高保真上下文压缩，严格保留以下 5 项关键事实，不得遗漏细节：',
  '1. 【目标与已拍板决策】用户原始需求、已确认的架构/交互方案及被否决方案的理由。',
  '2. 【精确文件与代码锚点】所有已新建/修改的文件绝对路径、核心函数签名与关键配置项。',
  '3. 【已踩坑与红线约束】已排查的根因、修过的 Bug、必须守住的安全/兼容/测试约束。',
  '4. 【当前进度与验证基线】已完成和未完成的精确步骤，以及最近一次测试/构建的真实输出。',
  '5. 【下一步直接行动】压缩后无需重复调研，直接从哪一步、哪一个文件继续执行。',
].join('\n');

let cachedSqlite = undefined;
function getNodeSqlite() {
  if (cachedSqlite !== undefined) return cachedSqlite;
  try {
    const mod = require('node:sqlite');
    cachedSqlite = mod && typeof mod.DatabaseSync === 'function' ? mod : null;
  } catch {
    cachedSqlite = null;
  }
  return cachedSqlite;
}

function readVarint(buf, offset) {
  let shift = 0n;
  let val = 0n;
  let i = offset;
  while (i < buf.length) {
    const b = buf[i++];
    val |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) return { value: Number(val), next: i };
    shift += 7n;
    if (shift > 70n) break;
  }
  return { value: Number(val), next: i };
}

function parseProtoFields(buf) {
  const fields = {};
  let i = 0;
  while (i < buf.length) {
    const tagRes = readVarint(buf, i);
    i = tagRes.next;
    const fieldNum = tagRes.value >>> 3;
    const wireType = tagRes.value & 0x07;
    if (fieldNum <= 0) break;
    if (wireType === 0) {
      const vRes = readVarint(buf, i);
      i = vRes.next;
      (fields[fieldNum] ||= []).push(vRes.value);
    } else if (wireType === 2) {
      const lenRes = readVarint(buf, i);
      i = lenRes.next;
      if (lenRes.value < 0 || i + lenRes.value > buf.length) break;
      (fields[fieldNum] ||= []).push(buf.subarray(i, i + lenRes.value));
      i += lenRes.value;
    } else if (wireType === 5) {
      i += 4;
    } else if (wireType === 1) {
      i += 8;
    } else {
      break;
    }
  }
  return fields;
}

function decodeGenMetadataBlob(genBuf) {
  if (!Buffer.isBuffer(genBuf) || genBuf.length === 0) return null;
  const root = parseProtoFields(genBuf);
  const m1Buf = root[1]?.[0];
  if (!Buffer.isBuffer(m1Buf)) return null;
  const m1 = parseProtoFields(m1Buf);

  let contextUsed = 0;
  let contextLimit = 0;
  const m9Buf = m1[9]?.[0];
  if (Buffer.isBuffer(m9Buf)) {
    const m9 = parseProtoFields(m9Buf);
    const m10Buf = m9[10]?.[0];
    if (Buffer.isBuffer(m10Buf)) {
      const m10 = parseProtoFields(m10Buf);
      if (typeof m10[1]?.[0] === 'number') contextUsed = m10[1][0];
      if (typeof m10[4]?.[0] === 'number') contextLimit = m10[4][0];
    }
  }

  let outTokens = 0;
  const m4Buf = m1[4]?.[0];
  if (Buffer.isBuffer(m4Buf)) {
    const m4 = parseProtoFields(m4Buf);
    if (typeof m4[3]?.[0] === 'number') outTokens = m4[3][0];
  }
  if (!contextUsed && !contextLimit && !outTokens) return null;
  return { contextUsed, contextLimit, outTokens };
}

function decodeStepUsageBlob(metaBuf) {
  if (!Buffer.isBuffer(metaBuf) || metaBuf.length === 0) return null;
  const f = parseProtoFields(metaBuf);
  const usageBuf = f[9]?.[0];
  if (!Buffer.isBuffer(usageBuf)) return null;
  const u = parseProtoFields(usageBuf);
  const inputTokens = typeof u[2]?.[0] === 'number' ? u[2][0] : 0;
  const outputTokens = typeof u[3]?.[0] === 'number' ? u[3][0] : 0;
  const cacheReadTokens = typeof u[5]?.[0] === 'number' ? u[5][0] : 0;
  return { inputTokens, outputTokens, cacheReadTokens, rawContextSum: inputTokens + cacheReadTokens };
}

function humanizeModelName(rawModel) {
  const s = String(rawModel || '').trim();
  if (!s) return 'Gemini';
  return s
    .replace(/[-_]+/g, ' ')
    .replace(/\b(gemini|claude|gpt|argon|carbon|hydrogen|neon|pro|flash|sonnet|opus|high|xhigh|low)\b/gi, (m) =>
      m.toLowerCase() === 'xhigh' ? 'XHigh' : m.toLowerCase() === 'gpt' ? 'GPT' : m[0].toUpperCase() + m.slice(1).toLowerCase()
    );
}

function nativeModelContextLimit(rawModel) {
  const m = String(rawModel || '').toLowerCase();
  if (m.includes('1.5-pro') || m.includes('1.5 pro')) return GEMINI_NATIVE_2M;
  if (m.includes('claude')) return 200000;
  return GEMINI_NATIVE_1M;
}

function inferHarnessLimit(usedTokens) {
  if (usedTokens > 512000) return GEMINI_NATIVE_1M;
  if (usedTokens > DEFAULT_CONTEXT_LIMIT) return 512000;
  return DEFAULT_CONTEXT_LIMIT;
}

function getDbMtimeSig(dbPath) {
  try {
    const st = fs.statSync(dbPath);
    let walMtime = 0;
    let walSize = 0;
    const walPath = `${dbPath}-wal`;
    if (fs.existsSync(walPath)) {
      const ws = fs.statSync(walPath);
      walMtime = ws.mtimeMs;
      walSize = ws.size;
    }
    return `${st.mtimeMs}:${st.size}:${walMtime}:${walSize}`;
  } catch {
    return '';
  }
}

function readConversationDbWithNodeSqlite(dbPath) {
  const sqlite = getNodeSqlite();
  if (!sqlite || !dbPath || !fs.existsSync(dbPath)) return null;
  let db = null;
  try {
    db = new sqlite.DatabaseSync(dbPath, { readOnly: true, timeout: 1200 });
    const steps = db
      .prepare(
        'SELECT idx, step_type, metadata FROM steps WHERE (metadata IS NOT NULL AND length(metadata) > 20) OR step_type = 23 ORDER BY idx DESC LIMIT 12'
      )
      .all();
    let gens = [];
    try {
      gens = db
        .prepare('SELECT idx, data FROM gen_metadata WHERE data IS NOT NULL AND length(data) < 20000 ORDER BY idx DESC LIMIT 8')
        .all();
    } catch {
      gens = [];
    }

    const parsedGens = [];
    for (const g of gens) {
      const buf = g.data ? Buffer.from(g.data) : null;
      const parsed = buf ? decodeGenMetadataBlob(buf) : null;
      if (parsed && parsed.contextLimit > 0) parsedGens.push(parsed);
    }
    const bestGen = parsedGens[0] || null;

    for (const r of steps) {
      const buf = r.metadata ? Buffer.from(r.metadata) : null;
      const raw = buf ? decodeStepUsageBlob(buf) : null;

      if (Number(r.step_type) === 23) {
        const limit = bestGen?.contextLimit || inferHarnessLimit(raw?.inputTokens || 0);
        const used = Math.max(0, raw?.outputTokens || 0);
        return {
          contextUsed: used,
          contextLimit: limit,
          inputTokens: 0,
          cacheReadTokens: 0,
          outputTokens: used,
          compacted: true,
          source: 'sqlite',
        };
      }

      if (!raw) continue;
      let matchedGen =
        (raw.outputTokens > 0 ? parsedGens.find((g) => g.outTokens === raw.outputTokens) : null) || bestGen;
      if (
        matchedGen &&
        raw.rawContextSum > 0 &&
        matchedGen.contextUsed > 0 &&
        (raw.rawContextSum < matchedGen.contextUsed * 0.45 || matchedGen.contextUsed < raw.rawContextSum * 0.45)
      ) {
        matchedGen = { ...matchedGen, contextUsed: 0 };
      }

      const contextUsed = matchedGen?.contextUsed > 0 ? matchedGen.contextUsed : raw.rawContextSum;
      const contextLimit = matchedGen?.contextLimit > 0 ? matchedGen.contextLimit : inferHarnessLimit(contextUsed);
      if (contextUsed > 0 || raw.outputTokens > 0) {
        return {
          contextUsed,
          contextLimit,
          inputTokens: raw.inputTokens,
          cacheReadTokens: raw.cacheReadTokens,
          outputTokens: raw.outputTokens,
          compacted: false,
          source: 'sqlite',
        };
      }
    }

    if (bestGen) {
      return {
        contextUsed: bestGen.contextUsed || 0,
        contextLimit: bestGen.contextLimit || DEFAULT_CONTEXT_LIMIT,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: bestGen.outTokens || 0,
        compacted: false,
        source: 'sqlite',
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    if (db) {
      try { db.close(); } catch {}
    }
  }
}

const tailContextCache = new Map();
const MAX_TAIL_CONTEXT_CACHE = 16;

function readTranscriptTailContext(transcriptPath) {
  try {
    if (!transcriptPath || !fs.existsSync(transcriptPath)) return null;
    const stat = fs.statSync(transcriptPath);
    if (!stat.isFile() || stat.size === 0) return null;
    const sig = `${stat.mtimeMs}:${stat.size}`;
    const cached = tailContextCache.get(transcriptPath);
    if (cached && cached.sig === sig) {
      return cached.data;
    }
    const tailLen = Math.min(stat.size, 196608);
    const buf = Buffer.alloc(tailLen);
    const fd = fs.openSync(transcriptPath, 'r');
    try {
      fs.readSync(fd, buf, 0, tailLen, stat.size - tailLen);
    } finally {
      fs.closeSync(fd);
    }
    const lines = buf.toString('utf8').split(/\r?\n/).filter((l) => l.trim().startsWith('{'));
    const cacheAndReturn = (data) => {
      if (data) {
        if (tailContextCache.size >= MAX_TAIL_CONTEXT_CACHE) {
          tailContextCache.delete(tailContextCache.keys().next().value);
        }
        tailContextCache.set(transcriptPath, { sig, data });
      }
      return data;
    };
    let checkpoint = null;
    for (let i = lines.length - 1; i >= 0; i--) {
      let obj;
      try {
        obj = JSON.parse(lines[i]);
      } catch {
        continue;
      }
      const tp = String(obj.type || '').toUpperCase();
      if (tp.includes('CHECKPOINT') && !checkpoint) {
        checkpoint = obj;
        continue;
      }
      if (tp.includes('PLANNER_RESPONSE') && (obj.input_tokens || obj.cache_read_tokens || obj.output_tokens)) {
        const inputTokens = Number(obj.input_tokens || 0);
        const cacheReadTokens = Number(obj.cache_read_tokens || 0);
        const outputTokens = Number(obj.output_tokens || 0);
        const rawSum = inputTokens + cacheReadTokens;
        if (checkpoint) {
          const used = Number(checkpoint.output_tokens || 0);
          return cacheAndReturn({
            model: obj.model || '',
            contextUsed: used,
            contextLimit: inferHarnessLimit(Math.max(rawSum, Number(checkpoint.input_tokens || 0))),
            inputTokens: 0,
            cacheReadTokens: 0,
            outputTokens: used,
            compacted: true,
            mtimeMs: stat.mtimeMs,
            source: 'transcript',
          });
        }
        return cacheAndReturn({
          model: obj.model || '',
          contextUsed: rawSum,
          contextLimit: inferHarnessLimit(rawSum),
          inputTokens,
          cacheReadTokens,
          outputTokens,
          compacted: false,
          mtimeMs: stat.mtimeMs,
          source: 'transcript',
        });
      }
    }
    if (checkpoint) {
      return cacheAndReturn({
        model: '',
        contextUsed: Number(checkpoint.output_tokens || 0),
        contextLimit: inferHarnessLimit(Number(checkpoint.input_tokens || 0)),
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: Number(checkpoint.output_tokens || 0),
        compacted: true,
        mtimeMs: stat.mtimeMs,
        source: 'transcript',
      });
    }
    return null;
  } catch {
    return null;
  }
}

function buildHighFidelityCompactPrompt(options = {}) {
  const tpl =
    typeof options.customTemplate === 'string' && options.customTemplate.trim()
      ? options.customTemplate.trim()
      : DEFAULT_COMPACT_TEMPLATE;
  return tpl;
}

class ContextMonitor extends EventEmitter {
  constructor(options = {}) {
    super();
    this.appDataDirs = options.appDataDirs || [
      path.join(os.homedir(), '.gemini', 'antigravity'),
      path.join(os.homedir(), '.gemini', 'antigravity-cli'),
    ];
    this.pollMs = options.pollMs || 2500;
    this.warnPercent = options.warnPercent ?? 70;
    this.critPercent = options.critPercent ?? 85;
    this.dbCache = new Map();
    this.timer = null;
    this.snapshot = {
      online: false,
      conversationId: null,
      model: '',
      modelLabel: 'Gemini',
      nativeModelLimit: GEMINI_NATIVE_1M,
      contextUsed: 0,
      contextLimit: DEFAULT_CONTEXT_LIMIT,
      contextPercent: 0,
      cacheHitPercent: null,
      compacted: false,
      level: 'normal',
      source: 'none',
      updatedAt: null,
    };
  }

  setThresholds(warnPercent, critPercent) {
    this.warnPercent = Math.max(30, Math.min(95, Number(warnPercent) || 70));
    this.critPercent = Math.max(this.warnPercent + 5, Math.min(99, Number(critPercent) || 85));
  }

  findNewestConversation() {
    let newest = null;
    for (const base of this.appDataDirs) {
      const brainDir = path.join(base, 'brain');
      try {
        for (const ent of fs.readdirSync(brainDir, { withFileTypes: true })) {
          if (!ent.isDirectory()) continue;
          const logsDir = path.join(brainDir, ent.name, '.system_generated', 'logs');
          for (const fname of ['transcript_full.jsonl', 'transcript.jsonl']) {
            const tp = path.join(logsDir, fname);
            try {
              const st = fs.statSync(tp);
              if (st.isFile() && (!newest || st.mtimeMs > newest.mtimeMs)) {
                newest = {
                  conversationId: ent.name,
                  transcriptPath: tp,
                  dbPath: path.join(base, 'conversations', `${ent.name}.db`),
                  mtimeMs: st.mtimeMs,
                };
              }
              break;
            } catch {}
          }
        }
      } catch {}

      const convDir = path.join(base, 'conversations');
      try {
        for (const ent of fs.readdirSync(convDir, { withFileTypes: true })) {
          if (!ent.isFile() || !ent.name.endsWith('.db')) continue;
          const dbPath = path.join(convDir, ent.name);
          const cid = ent.name.slice(0, -3);
          try {
            const st = fs.statSync(dbPath);
            let mtime = st.mtimeMs;
            const wal = `${dbPath}-wal`;
            if (fs.existsSync(wal)) mtime = Math.max(mtime, fs.statSync(wal).mtimeMs);
            if (!newest || mtime > newest.mtimeMs) {
              const tpFull = path.join(base, 'brain', cid, '.system_generated', 'logs', 'transcript_full.jsonl');
              const tpShort = path.join(base, 'brain', cid, '.system_generated', 'logs', 'transcript.jsonl');
              newest = {
                conversationId: cid,
                transcriptPath: fs.existsSync(tpFull) ? tpFull : (fs.existsSync(tpShort) ? tpShort : ''),
                dbPath,
                mtimeMs: mtime,
              };
            }
          } catch {}
        }
      } catch {}
    }
    return newest;
  }

  scan() {
    const active = this.findNewestConversation();
    if (!active) {
      return this.snapshot;
    }

    let dbInfo = null;
    if (active.dbPath && fs.existsSync(active.dbPath)) {
      const sig = getDbMtimeSig(active.dbPath);
      const cached = this.dbCache.get(active.conversationId);
      if (sig && cached && cached.sig === sig) {
        dbInfo = cached.data;
      } else {
        dbInfo = readConversationDbWithNodeSqlite(active.dbPath);
        if (sig && dbInfo) {
          this.dbCache.set(active.conversationId, { sig, data: dbInfo });
          if (this.dbCache.size > 16) {
            this.dbCache.delete(this.dbCache.keys().next().value);
          }
        }
      }
    }

    const trInfo = active.transcriptPath ? readTranscriptTailContext(active.transcriptPath) : null;
    if (!dbInfo && !trInfo) return this.snapshot;

    const model = trInfo?.model || '';
    const modelLabel = humanizeModelName(model);
    const nativeModelLimit = nativeModelContextLimit(model);

    // Prefer exact SQLite contextLimit; use newest contextUsed between DB and fresh transcript
    const contextLimit = dbInfo?.contextLimit || trInfo?.contextLimit || DEFAULT_CONTEXT_LIMIT;
    let contextUsed = dbInfo?.contextUsed || 0;
    let compacted = Boolean(dbInfo?.compacted);
    let inputTokens = dbInfo?.inputTokens ?? trInfo?.inputTokens ?? 0;
    let cacheReadTokens = dbInfo?.cacheReadTokens ?? trInfo?.cacheReadTokens ?? 0;

    if (trInfo && (!dbInfo || (trInfo.compacted && !dbInfo.compacted) || (!compacted && trInfo.contextUsed > contextUsed))) {
      contextUsed = trInfo.contextUsed;
      compacted = Boolean(trInfo.compacted);
      inputTokens = trInfo.inputTokens;
      cacheReadTokens = trInfo.cacheReadTokens;
    }

    const totalIn = inputTokens + cacheReadTokens;
    const cacheHitPercent = totalIn > 0 ? Math.round((cacheReadTokens / totalIn) * 100) : null;
    const contextPercent =
      contextUsed > 0 && contextLimit > 0 ? Math.min(100, Number(((contextUsed / contextLimit) * 100).toFixed(1))) : 0;
    const level =
      contextPercent >= this.critPercent ? 'critical' : contextPercent >= this.warnPercent ? 'warn' : 'normal';

    const next = {
      online: true,
      conversationId: active.conversationId,
      model,
      modelLabel,
      nativeModelLimit,
      contextUsed,
      contextLimit,
      contextPercent,
      cacheHitPercent,
      compacted,
      level,
      source: dbInfo ? 'sqlite+transcript' : 'transcript',
      updatedAt: new Date(active.mtimeMs).toISOString(),
    };

    const changed = JSON.stringify({ ...this.snapshot, updatedAt: null }) !== JSON.stringify({ ...next, updatedAt: null });
    this.snapshot = next;
    if (changed) this.emit('change', next);
    return next;
  }

  start() {
    if (this.timer) return this;
    this.scan();
    this.timer = setInterval(() => this.scan(), this.pollMs);
    this.timer.unref?.();
    return this;
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }
}

module.exports = {
  ContextMonitor,
  DEFAULT_CONTEXT_LIMIT,
  DEFAULT_COMPACT_TEMPLATE,
  GEMINI_NATIVE_1M,
  buildHighFidelityCompactPrompt,
  readConversationDbWithNodeSqlite,
  decodeGenMetadataBlob,
  decodeStepUsageBlob,
  humanizeModelName,
};
