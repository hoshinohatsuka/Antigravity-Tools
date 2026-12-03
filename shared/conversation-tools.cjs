/**
 * Clean-room session enhancement utilities for Antigravity-tools:
 * - PromptVault: local CRUD store for reusable prompt snippets cards.
 * - Conversation Exporter: exports active Antigravity sessions from local transcript JSONL
 *   and/or live DOM turns into structured Markdown or JSON.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { readJson, writeJson } = require("./storage.cjs");

const MAX_TRANSCRIPT_BYTES = 16 * 1024 * 1024; // 16 MB safety guard

const VALID_CARD_FOILS = ["standard", "holo", "polychrome", "negative", "gold"];

const DEFAULT_PROMPT_CARDS = [
  {
    id: "compact-high-fidelity",
    title: "高保真上下文压缩 (/compact)",
    category: "效率",
    foil: "polychrome",
    content: [
      "/compact",
      "请执行高保真上下文压缩，严格保留以下 5 项关键事实，不得遗漏细节：",
      "1. 【目标与已拍板决策】用户原始需求、已确认的架构/交互方案及被否决方案的理由。",
      "2. 【精确文件与代码锚点】所有已新建/修改的文件绝对路径、核心函数签名与关键配置项。",
      "3. 【已踩坑与红线约束】已排查的根因、修过的 Bug、必须守住的安全/兼容/测试约束。",
      "4. 【当前进度与验证基线】已完成和未完成的精确步骤，以及最近一次测试/构建的真实输出。",
      "5. 【下一步直接行动】压缩后无需重复调研，直接从哪一步、哪一个文件继续执行。",
    ].join("\n"),
  },
  {
    id: "adversarial-review",
    title: "对抗式代码审查",
    category: "审查",
    foil: "negative",
    content: "请对当前改动做一轮严格的代码审查：重点排查边界条件、竞态与并发安全、内存/句柄泄漏、路径穿越或权限漏洞，以及可能破坏现有测试的回归风险。逐条给出精确到 file:line 的可操作修复建议。",
  },
  {
    id: "architecture-trace",
    title: "模块架构与数据流拆解",
    category: "分析",
    foil: "gold",
    content: "请梳理当前模块的核心入口、主数据流、状态持久化位置与外部边界依赖，列出最薄弱的两个故障点及对应防御方案。",
  },
  {
    id: "root-cause-debug",
    title: "根因排查与最小复现",
    category: "调试",
    foil: "holo",
    content: "先不要急于打补丁：请先定位该报错的触发路径与根本原因，写一个能稳定复现问题的最小单元测试确认失败，然后再实施最小修复并验证全量测试通过。",
  },
];

function sanitizeCard(input = {}, existingId = null) {
  const idRaw = typeof input.id === "string" ? input.id.trim() : existingId;
  const id = idRaw && /^[a-zA-Z0-9._-]{1,64}$/.test(idRaw)
    ? idRaw
    : "card-" + crypto.randomBytes(4).toString("hex");
  const title = String(input.title || "未命名卡片").replace(/[\r\n]+/g, " ").trim().slice(0, 80) || "未命名卡片";
  const category = String(input.category || "通用").replace(/[\r\n]+/g, " ").trim().slice(0, 24) || "通用";
  const content = String(input.content || "").trim().slice(0, 8000);
  const foil = VALID_CARD_FOILS.includes(input.foil) ? input.foil : "holo";
  return {
    id,
    title,
    category,
    foil,
    content,
    updatedAt: typeof input.updatedAt === "string" && input.updatedAt ? input.updatedAt : new Date().toISOString(),
  };
}

function fusePromptCards(cards = []) {
  if (!Array.isArray(cards)) {
    return { ok: false, error: "请选择 2 至 3 张法术卡片进行合体" };
  }
  const clean = [];
  const seenContent = new Set();
  for (const raw of cards) {
    if (!raw || typeof raw !== "object") continue;
    const content = String(raw.content || "").trim();
    if (!content || seenContent.has(content)) continue;
    seenContent.add(content);
    clean.push({
      title: String(raw.title || "法术卡").trim().slice(0, 60),
      category: String(raw.category || "通用").trim().slice(0, 24),
      content,
    });
    if (clean.length >= 3) break;
  }
  if (clean.length < 2) {
    return { ok: false, error: "至少需要选择 2 张不同内容的卡片才能发动炼金合体" };
  }
  const comboRank = clean.length === 3 ? "SSR · 三位一体超必杀" : "SR · 双星聚变连携";
  const comboTitle = clean.map((c) => c.title).join(" × ");
  const hasSlashPrefix = clean[0].content.startsWith("/");
  const sections = clean.map((c, idx) => `### 法则 ${idx + 1} ·【${c.category}】${c.title}\n${c.content}`);
  const fusedPrompt = hasSlashPrefix
    ? `${clean[0].content}\n\n---\n【✦ 附加协同法则（${comboTitle}）】\n` + clean.slice(1).map((c, idx) => `${idx + 2}. 【${c.title}】：${c.content}`).join("\n\n")
    : [
        `# ✦ 复合指令协同契约（${comboRank}：${comboTitle}）`,
        "请同时严格遵循以下组合法则完成当前任务，确保各维度要求闭环互不遗漏：",
        "",
        ...sections,
      ].join("\n\n");

  return {
    ok: true,
    cardCount: clean.length,
    comboRank,
    title: comboTitle,
    fusedPrompt,
  };
}

class PromptVault {
  constructor(filePath = path.join(os.homedir(), ".antigravity-tools", "prompts.json")) {
    this.filePath = filePath;
    this.cards = [];
    this._load();
  }

  _load() {
    if (!fs.existsSync(this.filePath)) {
      this.cards = DEFAULT_PROMPT_CARDS.map((c) => sanitizeCard(c, c.id));
      writeJson(this.filePath, { schemaVersion: 1, cards: this.cards });
      return;
    }
    const raw = readJson(this.filePath, null);
    const list = Array.isArray(raw?.cards) ? raw.cards : Array.isArray(raw) ? raw : [];
    const seen = new Set();
    const clean = [];
    for (const item of list) {
      if (!item || typeof item !== "object" || !String(item.content || "").trim()) continue;
      const card = sanitizeCard(item, item.id);
      if (seen.has(card.id)) continue;
      seen.add(card.id);
      clean.push(card);
      if (clean.length >= 100) break;
    }
    this.cards = clean;
  }

  _save() {
    writeJson(this.filePath, { schemaVersion: 1, cards: this.cards });
  }

  list() {
    return this.cards.map((c) => ({ ...c }));
  }

  upsert(input = {}) {
    const content = String(input.content || "").trim();
    if (!content) return { ok: false, error: "提示词内容不能为空" };
    const card = sanitizeCard({ ...input, updatedAt: new Date().toISOString() }, input.id || null);
    const idx = this.cards.findIndex((c) => c.id === card.id);
    if (idx >= 0) {
      this.cards[idx] = card;
    } else {
      if (this.cards.length >= 100) this.cards.pop();
      this.cards.unshift(card);
    }
    this._save();
    return { ok: true, card: { ...card }, cards: this.list() };
  }

  remove(id) {
    const before = this.cards.length;
    this.cards = this.cards.filter((c) => c.id !== id);
    if (this.cards.length !== before) {
      this._save();
      return { ok: true, cards: this.list() };
    }
    return { ok: false, error: "未找到对应卡片", cards: this.list() };
  }

  resetDefaults() {
    this.cards = DEFAULT_PROMPT_CARDS.map((c) => sanitizeCard(c, c.id));
    this._save();
    return { ok: true, cards: this.list() };
  }
}

function cleanUserRequestText(raw) {
  let txt = String(raw || "");
  txt = txt.replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, "");
  txt = txt.replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, "");
  const reqMatch = txt.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  if (reqMatch) return reqMatch[1].trim();
  return txt.trim();
}

function findActiveTranscriptPath(appDataDir = path.join(os.homedir(), ".gemini", "antigravity")) {
  const brainDir = path.join(appDataDir, "brain");
  if (!fs.existsSync(brainDir)) return null;
  let best = null;
  try {
    for (const ent of fs.readdirSync(brainDir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      for (const fname of ["transcript_full.jsonl", "transcript.jsonl"]) {
        const candidate = path.join(brainDir, ent.name, ".system_generated", "logs", fname);
        try {
          const st = fs.statSync(candidate);
          if (st.isFile() && st.size > 0 && (!best || st.mtimeMs > best.mtimeMs)) {
            best = { conversationId: ent.name, filePath: candidate, mtimeMs: st.mtimeMs };
          }
          if (fname === "transcript_full.jsonl" && st.isFile() && st.size > 0) break;
        } catch {
          // Try fallback file
        }
      }
    }
  } catch {
    return null;
  }
  return best;
}

function parseTranscriptTurns(transcriptPath, options = {}) {
  const includeThinking = options.includeThinking !== false;
  const includeTools = options.includeTools !== false;
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return [];
  const stat = fs.statSync(transcriptPath);
  if (!stat.isFile() || stat.size <= 0) return [];

  let raw = "";
  if (stat.size <= MAX_TRANSCRIPT_BYTES) {
    raw = fs.readFileSync(transcriptPath, "utf8");
  } else {
    const fd = fs.openSync(transcriptPath, "r");
    try {
      const buf = Buffer.alloc(MAX_TRANSCRIPT_BYTES);
      fs.readSync(fd, buf, 0, MAX_TRANSCRIPT_BYTES, stat.size - MAX_TRANSCRIPT_BYTES);
      raw = buf.toString("utf8");
      const firstNl = raw.indexOf("\n");
      if (firstNl >= 0) raw = raw.slice(firstNl + 1);
    } finally {
      fs.closeSync(fd);
    }
  }

  const turns = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (obj.type === "USER_INPUT") {
      const text = cleanUserRequestText(obj.content || "");
      if (!text) continue;
      turns.push({
        index: turns.length + 1,
        role: "user",
        timestamp: obj.created_at || null,
        text,
      });
    } else if (obj.type === "PLANNER_RESPONSE") {
      const text = typeof obj.content === "string" ? obj.content.trim() : "";
      const thinking = includeThinking && typeof obj.thinking === "string" ? obj.thinking.trim() : "";
      const toolCalls = includeTools && Array.isArray(obj.tool_calls)
        ? obj.tool_calls
            .filter((t) => t && typeof t.name === "string")
            .map((t) => ({ name: t.name }))
        : [];
      if (!text && !thinking && !toolCalls.length) continue;
      const entry = {
        index: turns.length + 1,
        role: "assistant",
        timestamp: obj.created_at || null,
        model: obj.model || null,
        text,
      };
      if (thinking) entry.thinking = thinking;
      if (toolCalls.length) entry.toolCalls = toolCalls;
      turns.push(entry);
    }
  }
  return turns;
}

function normalizeDomTurns(domTurns = []) {
  if (!Array.isArray(domTurns)) return [];
  const out = [];
  for (const item of domTurns) {
    if (!item || typeof item.text !== "string") continue;
    const text = item.text.trim();
    if (!text) continue;
    out.push({
      index: out.length + 1,
      role: item.role === "user" ? "user" : "assistant",
      timestamp: null,
      text,
    });
  }
  return out;
}

function formatConversationMarkdown(turns, meta = {}) {
  const lines = [
    "# Antigravity 对话导出",
    "",
    `- 导出时间：${meta.exportedAt || new Date().toISOString()}`,
    `- 数据来源：${meta.sourceLabel || meta.source || "本机记录"}`,
    meta.conversationId ? `- 会话 ID：\`${meta.conversationId}\`` : null,
    `- 轮次数：${turns.length}`,
    "",
    "---",
    "",
  ].filter((x) => x !== null);

  for (const t of turns) {
    const who = t.role === "user" ? "👤 用户" : `🤖 Assistant${t.model ? ` (${t.model})` : ""}`;
    const ts = t.timestamp ? ` · ${t.timestamp}` : "";
    lines.push(`## Turn ${t.index} · ${who}${ts}`, "");
    if (t.thinking) {
      lines.push("<details>", "<summary>💭 思考过程 (Thinking)</summary>", "", t.thinking, "", "</details>", "");
    }
    if (t.toolCalls && t.toolCalls.length) {
      lines.push(`> 🔧 调用工具：${t.toolCalls.map((c) => `\`${c.name}\``).join("、")}`, "");
    }
    if (t.text) lines.push(t.text, "");
    lines.push("---", "");
  }
  return lines.join("\n");
}

function formatConversationJson(turns, meta = {}) {
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: meta.exportedAt || new Date().toISOString(),
      source: meta.source || "unknown",
      conversationId: meta.conversationId || null,
      turnCount: turns.length,
      turns,
    },
    null,
    2
  );
}

function exportConversation(options = {}) {
  const format = options.format === "json" ? "json" : "markdown";
  const includeThinking = options.includeThinking !== false;
  const includeTools = options.includeTools !== false;

  let turns = [];
  let source = "dom";
  let sourceLabel = "Antigravity 当前界面";
  let conversationId = options.conversationId || null;

  let transcriptPath = options.transcriptPath || null;
  if (!transcriptPath) {
    const active = findActiveTranscriptPath(options.appDataDir);
    if (active) {
      transcriptPath = active.filePath;
      conversationId = conversationId || active.conversationId;
    }
  }

  if (transcriptPath) {
    const parsed = parseTranscriptTurns(transcriptPath, { includeThinking, includeTools });
    if (parsed.length) {
      turns = parsed;
      source = "transcript";
      sourceLabel = "本机 Antigravity 完整会话日志";
    }
  }

  if (!turns.length && Array.isArray(options.domTurns) && options.domTurns.length) {
    turns = normalizeDomTurns(options.domTurns);
  }

  const exportedAt = new Date().toISOString();
  const stamp = exportedAt.replace(/[:.]/g, "-").slice(0, 19);
  const ext = format === "json" ? "json" : "md";
  const suggestedFileName = `antigravity-chat-${stamp}.${ext}`;
  const content = format === "json"
    ? formatConversationJson(turns, { exportedAt, source, conversationId })
    : formatConversationMarkdown(turns, { exportedAt, source, sourceLabel, conversationId });

  return {
    ok: turns.length > 0,
    format,
    suggestedFileName,
    content,
    turnCount: turns.length,
    source,
    conversationId,
    error: turns.length ? null : "未找到可导出的对话记录（请先在 Antigravity 中打开或进行一段对话）",
  };
}

module.exports = {
  VALID_CARD_FOILS,
  DEFAULT_PROMPT_CARDS,
  PromptVault,
  fusePromptCards,
  cleanUserRequestText,
  findActiveTranscriptPath,
  parseTranscriptTurns,
  formatConversationMarkdown,
  formatConversationJson,
  exportConversation,
};
