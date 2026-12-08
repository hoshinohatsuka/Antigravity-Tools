/**
 * Persistent Fork Branch Tree & Git Worktree Lifecycle Manager (Epoch 11).
 * Tracks parent-child conversation forks, branch labels, strategy metadata,
 * token savings, read-only diff inspection, and clean worktree removal.
 */

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { readJson, writeJson } = require("./storage.cjs");
const { FORK_STRATEGIES, removeGitWorktree } = require("./conversation-tools.cjs");

const VALID_FORK_NODE_STATUSES = Object.freeze(["active", "merged", "archived"]);
const MAX_FORK_NODES = 200;

function runGitReadOnly(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    shell: false,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function sanitizeForkNode(raw = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const idRaw = typeof raw.id === "string" ? raw.id.trim() : "";
  const id = idRaw && /^[a-zA-Z0-9._-]{3,64}$/.test(idRaw)
    ? idRaw
    : "fork-" + crypto.randomBytes(4).toString("hex");
  const parentNodeId = typeof raw.parentNodeId === "string" && /^[a-zA-Z0-9._-]{1,64}$/.test(raw.parentNodeId.trim())
    ? raw.parentNodeId.trim()
    : "";
  const label = String(raw.label || "分支会话").replace(/[\r\n]+/g, " ").trim().slice(0, 64) || "分支会话";
  const strategy = FORK_STRATEGIES.includes(raw.strategy) ? raw.strategy : "verbatim";
  const source = raw.source === "transcript" ? "transcript" : "dom";
  const status = VALID_FORK_NODE_STATUSES.includes(raw.status) ? raw.status : "active";
  const touchedFiles = Array.isArray(raw.touchedFiles)
    ? [...new Set(raw.touchedFiles.filter((f) => typeof f === "string" && f.trim()).map((f) => f.trim().slice(0, 260)))].slice(0, 24)
    : [];
  const seedPrompt = typeof raw.seedPrompt === "string" ? raw.seedPrompt.slice(0, 28000) : "";
  const seedPreview = typeof raw.seedPreview === "string" && raw.seedPreview.trim()
    ? raw.seedPreview.trim().slice(0, 400)
    : seedPrompt.slice(0, 400);

  return {
    id,
    parentNodeId,
    parentConversationId: typeof raw.parentConversationId === "string" ? raw.parentConversationId.trim().slice(0, 128) : "",
    turnIndex: Number.isFinite(Number(raw.turnIndex)) ? Math.max(0, Math.round(Number(raw.turnIndex))) : 0,
    totalTurns: Number.isFinite(Number(raw.totalTurns)) ? Math.max(0, Math.round(Number(raw.totalTurns))) : 0,
    label,
    strategy,
    source,
    estimatedTokens: Number.isFinite(Number(raw.estimatedTokens)) ? Math.max(0, Math.round(Number(raw.estimatedTokens))) : 0,
    savedPercent: Number.isFinite(Number(raw.savedPercent)) ? Math.max(0, Math.min(100, Math.round(Number(raw.savedPercent)))) : 0,
    touchedFiles,
    repoRoot: typeof raw.repoRoot === "string" ? raw.repoRoot.trim().slice(0, 512) : "",
    branchName: typeof raw.branchName === "string" ? raw.branchName.trim().slice(0, 128) : "",
    worktreePath: typeof raw.worktreePath === "string" ? raw.worktreePath.trim().slice(0, 512) : "",
    seedPreview,
    seedPrompt,
    status,
    createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : new Date().toISOString(),
  };
}

function buildHierarchy(nodes) {
  const byId = new Map();
  const cloned = nodes.map((n) => ({
    ...n,
    children: [],
    worktreeExists: Boolean(n.worktreePath && fs.existsSync(n.worktreePath)),
  }));
  for (const item of cloned) byId.set(item.id, item);

  const roots = [];
  for (const item of cloned) {
    if (item.parentNodeId && item.parentNodeId !== item.id && byId.has(item.parentNodeId)) {
      byId.get(item.parentNodeId).children.push(item);
    } else {
      roots.push(item);
    }
  }
  return { byId, roots };
}

function createForkTreeStore({ filePath } = {}) {
  const storePath = path.resolve(String(filePath || path.join(process.cwd(), "fork-tree.json")));

  const load = () => {
    const raw = readJson(storePath, { nodes: [] });
    const list = Array.isArray(raw?.nodes) ? raw.nodes : Array.isArray(raw) ? raw : [];
    return list.map((item) => sanitizeForkNode(item)).filter(Boolean);
  };

  let nodes = load();

  const save = () => {
    if (nodes.length > MAX_FORK_NODES) {
      const archived = nodes.filter((n) => n.status === "archived");
      const keepOthers = nodes.filter((n) => n.status !== "archived");
      const needDrop = nodes.length - MAX_FORK_NODES;
      const dropIds = new Set(archived.slice(0, needDrop).map((n) => n.id));
      nodes = nodes.filter((n) => !dropIds.has(n.id));
      if (nodes.length > MAX_FORK_NODES && keepOthers.length > MAX_FORK_NODES) {
        nodes = nodes.slice(nodes.length - MAX_FORK_NODES);
      }
    }
    writeJson(storePath, { version: 1, updatedAt: new Date().toISOString(), nodes });
  };

  function listNodes({ includeArchived = true } = {}) {
    return includeArchived ? nodes.map((n) => ({ ...n })) : nodes.filter((n) => n.status !== "archived").map((n) => ({ ...n }));
  }

  function getNode(id) {
    const hit = nodes.find((n) => n.id === id);
    return hit ? { ...hit } : null;
  }

  function recordFork(entry = {}) {
    const created = sanitizeForkNode({
      ...entry,
      id: entry.id || undefined,
      status: "active",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    if (!created) return { ok: false, error: "无效分叉记录" };
    nodes.push(created);
    save();
    return { ok: true, node: { ...created }, snapshot: getTreeSnapshot() };
  }

  function updateNodeStatus(id, status) {
    if (!VALID_FORK_NODE_STATUSES.includes(status)) {
      return { ok: false, error: `无效分支状态: ${String(status || "")}` };
    }
    const idx = nodes.findIndex((n) => n.id === id);
    if (idx === -1) return { ok: false, error: "未找到分支记录" };
    nodes[idx] = { ...nodes[idx], status, updatedAt: new Date().toISOString() };
    save();
    return { ok: true, node: { ...nodes[idx] }, snapshot: getTreeSnapshot() };
  }

  function deleteNode(id) {
    const before = nodes.length;
    nodes = nodes.filter((n) => n.id !== id);
    if (nodes.length === before) return { ok: false, error: "未找到分支记录" };
    // Reparent orphaned direct children to root cleanly
    nodes = nodes.map((n) => (n.parentNodeId === id ? { ...n, parentNodeId: "" } : n));
    save();
    return { ok: true, snapshot: getTreeSnapshot() };
  }

  function getTreeSnapshot() {
    const { roots } = buildHierarchy(nodes);
    const activeCount = nodes.filter((n) => n.status === "active").length;
    const worktreeCount = nodes.filter((n) => n.status === "active" && n.worktreePath && fs.existsSync(n.worktreePath)).length;
    return {
      totalCount: nodes.length,
      activeCount,
      worktreeCount,
      nodes: nodes.map((n) => ({
        ...n,
        worktreeExists: Boolean(n.worktreePath && fs.existsSync(n.worktreePath)),
      })),
      roots,
    };
  }

  function getHostSummaryNodes(limit = 30) {
    const cap = Math.max(1, limit);
    const { roots } = buildHierarchy(nodes);
    const ordered = [];
    const seen = new Set();
    const visit = (item, depth) => {
      if (!item || seen.has(item.id) || ordered.length >= cap) return;
      seen.add(item.id);
      ordered.push({
        id: item.id,
        parentNodeId: item.parentNodeId,
        depth,
        label: item.label,
        strategy: item.strategy,
        source: item.source,
        turnIndex: item.turnIndex,
        totalTurns: item.totalTurns,
        branchName: item.branchName,
        worktreePath: item.worktreePath,
        worktreeExists: Boolean(item.worktreePath && fs.existsSync(item.worktreePath)),
        status: item.status,
        estimatedTokens: item.estimatedTokens,
        savedPercent: item.savedPercent,
        createdAt: item.createdAt,
      });
      if (Array.isArray(item.children)) {
        for (const ch of item.children) visit(ch, depth + 1);
      }
    };
    for (let i = roots.length - 1; i >= 0 && ordered.length < cap; i--) {
      visit(roots[i], 0);
    }
    return ordered;
  }

  function inspectWorktree(id) {
    const node = nodes.find((n) => n.id === id);
    if (!node) return { ok: false, error: "未找到分支记录" };
    if (!node.worktreePath || !fs.existsSync(node.worktreePath)) {
      return {
        ok: true,
        exists: false,
        branchName: node.branchName,
        worktreePath: node.worktreePath,
        headShort: "",
        dirtyCount: 0,
        statusLines: [],
      };
    }
    try {
      const headShort = runGitReadOnly(node.worktreePath, ["rev-parse", "--short", "HEAD"]).trim();
      const rawStatus = runGitReadOnly(node.worktreePath, ["status", "--short"]);
      const statusLines = rawStatus.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
      return {
        ok: true,
        exists: true,
        branchName: node.branchName,
        worktreePath: node.worktreePath,
        headShort,
        dirtyCount: statusLines.length,
        statusLines: statusLines.slice(0, 64),
      };
    } catch (err) {
      return { ok: false, error: err?.message || "读取 Git Worktree 状态失败" };
    }
  }

  function previewMergeDiff(id) {
    const node = nodes.find((n) => n.id === id);
    if (!node) return { ok: false, error: "未找到分支记录" };
    if (!node.worktreePath || !fs.existsSync(node.worktreePath)) {
      return { ok: false, error: "Worktree 目录不存在或已被清理" };
    }
    try {
      const statusShort = runGitReadOnly(node.worktreePath, ["status", "--short"]).trim();
      let diffStat = runGitReadOnly(node.worktreePath, ["diff", "--stat"]).trim();
      if (!diffStat && node.repoRoot && node.branchName) {
        try {
          diffStat = runGitReadOnly(node.repoRoot, ["diff", "--stat", `HEAD...${node.branchName}`]).trim();
        } catch {}
      }
      return {
        ok: true,
        id: node.id,
        branchName: node.branchName,
        worktreePath: node.worktreePath,
        statusShort: statusShort || "(工作区干净)",
        diffStat: diffStat || "(暂无已提交或工作区 Diff)",
      };
    } catch (err) {
      return { ok: false, error: err?.message || "生成只读 Diff 预览失败" };
    }
  }

  function cleanupWorktree(id, { deleteRecord = false } = {}) {
    const idx = nodes.findIndex((n) => n.id === id);
    if (idx === -1) return { ok: false, error: "未找到分支记录" };
    const node = nodes[idx];

    let removeRes = { ok: true };
    if (node.repoRoot && (node.worktreePath || node.branchName)) {
      removeRes = removeGitWorktree({
        repoDir: node.repoRoot,
        worktreePath: node.worktreePath,
        branchName: node.branchName,
      });
      if (!removeRes.ok) return { ok: false, error: removeRes.error };
    }

    if (deleteRecord) {
      nodes.splice(idx, 1);
      nodes = nodes.map((n) => (n.parentNodeId === id ? { ...n, parentNodeId: "" } : n));
      save();
      return { ok: true, deleted: true, node: null, snapshot: getTreeSnapshot() };
    }

    nodes[idx] = {
      ...node,
      status: "archived",
      worktreePath: "",
      updatedAt: new Date().toISOString(),
    };
    save();
    return { ok: true, deleted: false, node: { ...nodes[idx] }, snapshot: getTreeSnapshot() };
  }

  return {
    storePath,
    listNodes,
    getNode,
    recordFork,
    updateNodeStatus,
    deleteNode,
    getTreeSnapshot,
    getHostSummaryNodes,
    inspectWorktree,
    previewMergeDiff,
    cleanupWorktree,
  };
}

module.exports = {
  VALID_FORK_NODE_STATUSES,
  sanitizeForkNode,
  createForkTreeStore,
};
