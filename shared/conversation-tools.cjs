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
const { execFileSync } = require("node:child_process");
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
      const touchedSet = new Set();
      const extractFileFromArgs = (rawArgs) => {
        let parsedArgs = rawArgs;
        if (typeof rawArgs === "string" && rawArgs.trim().startsWith("{")) {
          try { parsedArgs = JSON.parse(rawArgs); } catch { parsedArgs = null; }
        }
        if (parsedArgs && typeof parsedArgs === "object" && !Array.isArray(parsedArgs)) {
          for (const key of ["Path", "path", "filePath", "TargetFile", "file", "filename", "AbsolutePath"]) {
            const val = parsedArgs[key];
            if (typeof val === "string" && val.trim() && val.length <= 260) {
              touchedSet.add(val.trim());
            }
          }
        }
      };
      const toolCalls = includeTools && Array.isArray(obj.tool_calls)
        ? obj.tool_calls
            .filter((t) => t && typeof t.name === "string")
            .map((t) => {
              extractFileFromArgs(t.arguments ?? t.args);
              return { name: t.name };
            })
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
      if (touchedSet.size) entry.touchedFiles = [...touchedSet].slice(0, 16);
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

function estimateTokenCount(text) {
  const s = String(text || "");
  if (!s) return 0;
  const cjkMatches = s.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjkCount = Math.max(0, s.length - cjkCount);
  return Math.max(1, Math.ceil(cjkCount / 1.5 + nonCjkCount / 4));
}

function buildForkSeedPrompt(turns = [], forkIndex = -1, options = {}) {
  const cleanTurns = (Array.isArray(turns) ? turns : [])
    .filter((t) => t && typeof t.text === "string" && t.text.trim())
    .map((t, i) => ({
      index: i + 1,
      role: t.role === "user" ? "user" : "assistant",
      text: t.text.trim(),
      toolCalls: Array.isArray(t.toolCalls) ? t.toolCalls : [],
    }));

  if (cleanTurns.length === 0) {
    return {
      ok: false,
      seedPrompt: "",
      turnCount: 0,
      totalTurns: 0,
      charCount: 0,
      estimatedTokens: 0,
      truncated: false,
      error: "没有可供分叉的对话轮次",
    };
  }

  const endIdx =
    Number.isInteger(forkIndex) && forkIndex >= 0
      ? Math.min(forkIndex, cleanTurns.length - 1)
      : cleanTurns.length - 1;
  const slice = cleanTurns.slice(0, endIdx + 1);
  const maxChars = Math.min(24000, Math.max(1024, Number(options.maxChars) || 24000));

  const headerLines = ["# 🌿 Forked Conversation Seed"];
  if (options.title) headerLines.push(`- Topic: ${String(options.title).trim()}`);
  if (options.branchName) headerLines.push(`- Git Branch: \`${String(options.branchName).trim()}\``);
  if (options.worktreePath) headerLines.push(`- Worktree Path: \`${String(options.worktreePath).trim()}\``);
  headerLines.push(`- Forked At: Turn ${slice.length} of ${cleanTurns.length}`, "");

  const footer = `\n---\nPlease continue smoothly from Turn ${slice.length} above. Acknowledge the forked context briefly and proceed with the next task.`;
  const header = headerLines.join("\n") + "\n";

  const formatTurn = (t) => {
    const label = t.role === "user" ? "User" : "Assistant";
    const toolsLine =
      t.toolCalls.length > 0 ? ` [tools: ${t.toolCalls.map((c) => c.name || c).filter(Boolean).join(", ")}]` : "";
    return `### Turn ${t.index} (${label})${toolsLine}\n${t.text}\n`;
  };

  let truncated = false;
  const blocks = [];
  let bodyChars = 0;
  const truncMarker = "\n... [truncated earlier context to stay within 24,000 chars] ...\n\n";
  const budget = Math.max(400, maxChars - header.length - footer.length - truncMarker.length);

  for (let i = slice.length - 1; i >= 0; i--) {
    let chunk = formatTurn(slice[i]);
    if (bodyChars + chunk.length > budget) {
      if (blocks.length === 0) {
        chunk = chunk.slice(0, Math.max(120, budget - 8)) + "\n";
        blocks.unshift(chunk);
      }
      truncated = true;
      break;
    }
    blocks.unshift(chunk);
    bodyChars += chunk.length;
  }

  let seedPrompt = header + (truncated ? truncMarker : "") + blocks.join("\n") + footer;
  if (seedPrompt.length > maxChars) {
    truncated = true;
    seedPrompt = seedPrompt.slice(0, maxChars - footer.length) + footer;
  }

  return {
    ok: true,
    seedPrompt,
    turnCount: slice.length,
    totalTurns: cleanTurns.length,
    charCount: seedPrompt.length,
    estimatedTokens: estimateTokenCount(seedPrompt),
    truncated,
  };
}

function resolveGitRepoRoot(repoDir) {
  const dir = path.resolve(String(repoDir || process.cwd()));
  if (!fs.existsSync(dir)) return null;
  try {
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: dir,
      encoding: "utf8",
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    return root ? path.resolve(root) : null;
  } catch {
    return null;
  }
}

function createGitWorktreeForFork(opts = {}) {
  const repoRoot = resolveGitRepoRoot(opts.repoDir);
  if (!repoRoot) {
    return { ok: false, error: "当前目录不是有效的 Git 仓库，无法创建隔离 worktree" };
  }
  try {
    execFileSync("git", ["rev-parse", "--verify", "HEAD"], {
      cwd: repoRoot,
      encoding: "utf8",
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    return { ok: false, error: "当前 Git 仓库尚无任何提交 (HEAD)，请先完成至少一次 commit" };
  }

  const prefixRaw = String(opts.branchPrefix || "fork")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 16) || "fork";
  const labelRaw = String(opts.label || "chat")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "chat";
  const suffix = crypto.randomBytes(3).toString("hex");
  const branchName = `${prefixRaw}/${labelRaw}-${suffix}`;
  const folderName = `${prefixRaw}-${labelRaw}-${suffix}`;

  const baseDir = opts.worktreeBaseDir
    ? path.resolve(String(opts.worktreeBaseDir))
    : path.join(path.dirname(repoRoot), `${path.basename(repoRoot)}-worktrees`);
  const targetPath = path.resolve(baseDir, folderName);
  const rel = path.relative(baseDir, targetPath);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    return { ok: false, error: "非法 worktree 目标路径" };
  }

  try {
    fs.mkdirSync(baseDir, { recursive: true });
    execFileSync("git", ["worktree", "add", "-b", branchName, targetPath, "HEAD"], {
      cwd: repoRoot,
      encoding: "utf8",
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { ok: true, repoRoot, branchName, worktreePath: targetPath };
  } catch (err) {
    return { ok: false, error: `创建 Git worktree 失败: ${err?.message || err}` };
  }
}

function removeGitWorktree(opts = {}) {
  const repoRoot = resolveGitRepoRoot(opts.repoDir);
  if (!repoRoot) {
    return { ok: false, error: "当前目录不是有效的 Git 仓库" };
  }
  const wtPath = opts.worktreePath ? path.resolve(String(opts.worktreePath)) : "";
  const branch = typeof opts.branchName === "string" ? opts.branchName.trim() : "";
  try {
    if (wtPath && fs.existsSync(wtPath)) {
      execFileSync("git", ["worktree", "remove", "--force", wtPath], {
        cwd: repoRoot,
        encoding: "utf8",
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    }
    execFileSync("git", ["worktree", "prune"], {
      cwd: repoRoot,
      encoding: "utf8",
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    if (branch && /^[a-z0-9/_-]{2,80}$/i.test(branch) && !branch.startsWith("-")) {
      try {
        execFileSync("git", ["branch", "-D", branch], {
          cwd: repoRoot,
          encoding: "utf8",
          shell: false,
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
        });
      } catch {}
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `清理 Git worktree 失败: ${err?.message || err}` };
  }
}

function buildEnhancedCompactPlan(turns = [], options = {}) {
  const cleanTurns = (Array.isArray(turns) ? turns : []).filter((t) => t && typeof t.text === "string" && t.text.trim());
  const sourceChars = cleanTurns.reduce((sum, t) => sum + t.text.length + (t.thinking ? t.thinking.length : 0), 0);
  const sourceText = cleanTurns.map((t) => `${t.text}\n${t.thinking || ""}`).join("\n");
  const currentTokens = cleanTurns.length > 0 ? estimateTokenCount(sourceText) : 0;

  const focusLine = options.focusNote && String(options.focusNote).trim()
    ? `\n> 额外聚焦要求：${String(options.focusNote).trim()}`
    : "";

  const compactPrompt = [
    "/compact",
    "请基于当前完整会话历史执行高密度 <CONTEXT_SUMMARY> 结构化压缩，严格保留以下 5 个章节：",
    "1. 【目标与已拍板决策 (Goal & Decisions)】",
    "2. 【精确文件与符号锚点 (Files & Code Anchors)】",
    "3. 【已排查根因与红线约束 (Pitfalls & Redlines)】",
    "4. 【当前进度与验证基线 (Status & Verified Output)】",
    "5. 【下一步直接行动 (Next Direct Action)】",
    "压缩后剪除冗余中间尝试与重复文件内容，后续回答严格以本检查点为准推进。" + focusLine,
  ].join("\n");

  const rawTarget = currentTokens > 0
    ? Math.max(Math.min(currentTokens, 160), Math.min(Math.round(currentTokens * 0.28), Math.max(200, Math.round(currentTokens * 0.35))))
    : 0;
  const projectedTokens = currentTokens > 0 ? Math.min(currentTokens, rawTarget) : 0;
  const savedTokens = Math.max(0, currentTokens - projectedTokens);
  const savedPercent = currentTokens > 0 ? Math.round((savedTokens / currentTokens) * 100) : 0;

  return {
    ok: true,
    compactPrompt,
    turnCount: cleanTurns.length,
    sourceChars,
    currentTokens,
    projectedTokens,
    savedTokens,
    savedPercent,
  };
}

const FORK_STRATEGIES = Object.freeze(["verbatim", "compact-checkpoint", "worktree"]);

function resolveTranscriptCandidate({ transcriptPath = "", appDataDirs = [], appDataDir = "", conversationId = "" } = {}) {
  if (transcriptPath && fs.existsSync(transcriptPath)) {
    return { conversationId: conversationId || null, filePath: transcriptPath, mtimeMs: fs.statSync(transcriptPath).mtimeMs };
  }
  const dirs = [];
  if (Array.isArray(appDataDirs)) {
    for (const d of appDataDirs) {
      if (typeof d === "string" && d.trim()) dirs.push(d.trim());
    }
  }
  if (typeof appDataDir === "string" && appDataDir.trim()) dirs.push(appDataDir.trim());
  if (!dirs.length) dirs.push(path.join(os.homedir(), ".gemini", "antigravity"));

  const cleanCid = typeof conversationId === "string" && /^[a-zA-Z0-9._-]{1,128}$/.test(conversationId.trim())
    ? conversationId.trim()
    : "";
  if (cleanCid) {
    for (const base of dirs) {
      for (const fname of ["transcript_full.jsonl", "transcript.jsonl"]) {
        const direct = path.join(base, "brain", cleanCid, ".system_generated", "logs", fname);
        try {
          const st = fs.statSync(direct);
          if (st.isFile() && st.size > 0) {
            return { conversationId: cleanCid, filePath: direct, mtimeMs: st.mtimeMs };
          }
        } catch {}
      }
    }
  }

  let best = null;
  for (const base of dirs) {
    const found = findActiveTranscriptPath(base);
    if (found && (!best || found.mtimeMs > best.mtimeMs)) best = found;
  }
  return best;
}

function resolveTurnIndexByAnchor(turns, requestedIndex, anchorText = "") {
  if (!turns.length) return -1;
  const anchor = typeof anchorText === "string" ? anchorText.replace(/\s+/g, " ").trim() : "";
  if (anchor.length >= 12) {
    const snippet = anchor.slice(0, Math.min(80, anchor.length)).toLowerCase();
    for (let i = turns.length - 1; i >= 0; i--) {
      const norm = String(turns[i].text || "").replace(/\s+/g, " ").trim().toLowerCase();
      if (norm && (norm.includes(snippet) || snippet.includes(norm.slice(0, Math.min(60, norm.length))))) {
        return i;
      }
    }
  }
  return Number.isInteger(requestedIndex) && requestedIndex >= 0
    ? Math.min(requestedIndex, turns.length - 1)
    : turns.length - 1;
}

function extractForkContext(options = {}) {
  const cand = resolveTranscriptCandidate(options);
  let turns = [];
  let source = "dom";
  let conversationId = options.conversationId || null;

  if (cand && cand.filePath) {
    const parsed = parseTranscriptTurns(cand.filePath, { includeThinking: false, includeTools: true });
    if (parsed.length) {
      turns = parsed;
      source = "transcript";
      conversationId = cand.conversationId || conversationId;
    }
  }
  if (!turns.length && Array.isArray(options.domTurns) && options.domTurns.length) {
    turns = normalizeDomTurns(options.domTurns);
  }
  if (!turns.length) {
    return {
      ok: false,
      source,
      conversationId,
      turns: [],
      resolvedTurnIndex: -1,
      totalTurns: 0,
      touchedFiles: [],
    };
  }

  const resolvedTurnIndex = resolveTurnIndexByAnchor(turns, Number(options.turnIndex ?? -1), options.anchorText);
  const fileSet = new Set();
  for (let i = 0; i <= resolvedTurnIndex; i++) {
    const list = turns[i]?.touchedFiles;
    if (Array.isArray(list)) {
      for (const f of list) {
        if (typeof f === "string" && f.trim()) fileSet.add(f.trim());
        if (fileSet.size >= 32) break;
      }
    }
    if (fileSet.size >= 32) break;
  }

  return {
    ok: true,
    source,
    conversationId,
    turns,
    resolvedTurnIndex,
    totalTurns: turns.length,
    touchedFiles: [...fileSet],
  };
}

function buildForkSeedV2(options = {}) {
  const cleanTurns = (Array.isArray(options.turns) ? options.turns : [])
    .filter((t) => t && typeof t.text === "string" && t.text.trim())
    .map((t, i) => ({
      index: i + 1,
      role: t.role === "user" ? "user" : "assistant",
      text: t.text.trim(),
      toolCalls: Array.isArray(t.toolCalls) ? t.toolCalls : [],
      touchedFiles: Array.isArray(t.touchedFiles) ? t.touchedFiles : [],
    }));

  if (!cleanTurns.length) {
    return {
      ok: false,
      strategy: FORK_STRATEGIES.includes(options.strategy) ? options.strategy : "verbatim",
      source: options.source || "dom",
      seedPrompt: "",
      turnCount: 0,
      totalTurns: 0,
      charCount: 0,
      estimatedTokens: 0,
      verbatimTokens: 0,
      savedTokens: 0,
      savedPercent: 0,
      truncated: false,
      touchedFiles: [],
      error: "没有可供分叉的对话轮次",
    };
  }

  const strategy = FORK_STRATEGIES.includes(options.strategy) ? options.strategy : "verbatim";
  const source = options.source === "transcript" ? "transcript" : "dom";
  const forkIndex = Number.isInteger(options.forkIndex) && options.forkIndex >= 0
    ? Math.min(options.forkIndex, cleanTurns.length - 1)
    : cleanTurns.length - 1;
  const slice = cleanTurns.slice(0, forkIndex + 1);
  const maxChars = Math.min(24000, Math.max(1024, Number(options.maxChars) || 24000));

  const fileSet = new Set(Array.isArray(options.touchedFiles) ? options.touchedFiles.filter((x) => typeof x === "string" && x.trim()) : []);
  const toolSet = new Set();
  for (const t of slice) {
    for (const c of t.toolCalls) {
      const nm = typeof c === "string" ? c : c?.name;
      if (nm) toolSet.add(nm);
    }
    for (const f of t.touchedFiles) {
      if (f) fileSet.add(f);
    }
  }
  const touchedFiles = [...fileSet].slice(0, 24);
  const verbatimRes = buildForkSeedPrompt(slice, slice.length - 1, {
    title: options.title,
    branchName: options.branchName,
    worktreePath: options.worktreePath,
    maxChars,
  });
  const verbatimTokens = verbatimRes.estimatedTokens;

  const buildCompactCheckpointBody = () => {
    const userRequests = slice.filter((t) => t.role === "user").map((t) => `- [Turn ${t.index}] ${t.text.replace(/\s+/g, " ").slice(0, 240)}`);
    const assistantPts = slice
      .filter((t) => t.role === "assistant")
      .slice(-4)
      .map((t) => `- [Turn ${t.index}] ${t.text.replace(/\s+/g, " ").slice(0, 220)}`);
    const exactForkTurn = slice[slice.length - 1];
    const parts = [
      `# 🌿 Forked Branch Checkpoint (${options.label || "fork"})`,
      `- Strategy: compact-checkpoint · Source: ${source}${options.parentConversationId ? ` · Parent: \`${options.parentConversationId}\`` : ""}`,
      `- Forked At: Turn ${slice.length} of ${cleanTurns.length}`,
    ];
    if (options.branchName) parts.push(`- Git Branch: \`${options.branchName}\``);
    if (options.worktreePath) parts.push(`- Worktree Path: \`${options.worktreePath}\``);
    if (options.gitSummary) parts.push(`- Workspace Status: ${String(options.gitSummary).replace(/\s+/g, " ").slice(0, 220)}`);
    parts.push("", "## 1. User Goals & Constraints", ...(userRequests.length ? userRequests.slice(0, 6) : ["- (none)"]), "");
    parts.push("## 2. Recent Decisions & Progress", ...(assistantPts.length ? assistantPts : ["- (none)"]), "");
    parts.push(
      "## 3. Touched Files & Tools",
      touchedFiles.length ? `- Files: ${touchedFiles.map((f) => `\`${f}\``).join(", ")}` : "- Files: (none extracted)",
      toolSet.size ? `- Tools used: ${[...toolSet].slice(0, 12).join(", ")}` : "- Tools used: (none)",
      ""
    );
    if (exactForkTurn) {
      parts.push(`## 4. Exact Fork Point (Turn ${exactForkTurn.index} · ${exactForkTurn.role})`, exactForkTurn.text.slice(0, 1400), "");
    }
    parts.push("## 5. Next Action", `Continue from Turn ${slice.length} cleanly without repeating prior exploration.`);
    return parts.join("\n").slice(0, maxChars);
  };

  let seedPrompt = "";
  let truncated = verbatimRes.truncated;

  if (strategy === "compact-checkpoint") {
    seedPrompt = buildCompactCheckpointBody();
    truncated = false;
  } else if (strategy === "worktree") {
    const wtCard = [
      "# 🌿 Isolated Git Worktree Branch Handoff",
      options.branchName ? `- Git Branch: \`${options.branchName}\`` : "- Git Branch: (local workspace)",
      options.worktreePath ? `- Working Directory: \`${options.worktreePath}\`` : null,
      options.gitSummary ? `- Initial Status: ${String(options.gitSummary).replace(/\s+/g, " ").slice(0, 220)}` : null,
      touchedFiles.length ? `- Focus Files: ${touchedFiles.slice(0, 12).map((f) => `\`${f}\``).join(", ")}` : null,
      "",
      "Operate exclusively inside the isolated worktree above to avoid disturbing the main branch.",
      "",
      "---",
      "",
    ].filter((x) => x !== null).join("\n");
    const body = verbatimRes.charCount > 12000
      ? buildCompactCheckpointBody()
      : `${verbatimRes.seedPrompt}${touchedFiles.length ? `\n\n## Touched Files\n${touchedFiles.map((f) => `- \`${f}\``).join("\n")}` : ""}`;
    seedPrompt = (wtCard + body).slice(0, maxChars);
  } else {
    const extraMeta = [
      options.parentConversationId ? `- Parent Session: \`${options.parentConversationId}\` (source: ${source})` : `- Source: ${source}`,
      touchedFiles.length ? `- Touched Files: ${touchedFiles.slice(0, 12).map((f) => `\`${f}\``).join(", ")}` : null,
    ].filter(Boolean).join("\n");
    seedPrompt = (extraMeta ? `${extraMeta}\n\n${verbatimRes.seedPrompt}` : verbatimRes.seedPrompt).slice(0, maxChars);
  }

  const estimatedTokens = estimateTokenCount(seedPrompt);
  const savedTokens = Math.max(0, verbatimTokens - estimatedTokens);
  const savedPercent = verbatimTokens > 0 ? Math.round((savedTokens / verbatimTokens) * 100) : 0;

  return {
    ok: true,
    strategy,
    source,
    seedPrompt,
    turnCount: slice.length,
    totalTurns: cleanTurns.length,
    charCount: seedPrompt.length,
    estimatedTokens,
    verbatimTokens,
    savedTokens,
    savedPercent,
    truncated,
    touchedFiles,
  };
}

module.exports = {
  VALID_CARD_FOILS,
  DEFAULT_PROMPT_CARDS,
  FORK_STRATEGIES,
  PromptVault,
  fusePromptCards,
  cleanUserRequestText,
  findActiveTranscriptPath,
  parseTranscriptTurns,
  formatConversationMarkdown,
  formatConversationJson,
  exportConversation,
  estimateTokenCount,
  buildForkSeedPrompt,
  extractForkContext,
  buildForkSeedV2,
  createGitWorktreeForFork,
  removeGitWorktree,
  buildEnhancedCompactPlan,
};
