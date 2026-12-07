/**
 * Isolated-Index Zero-Pollution Git Checkpoint Store (Epoch 12).
 * Creates per-turn snapshots, diff previews, and selective/full restores using
 * dedicated temporary GIT_INDEX_FILE files and custom refs (`refs/agy-checkpoints/*`),
 * keeping the user's real `.git/index`, staged changes, HEAD, and branch untouched.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { readJson, writeJson } = require("./storage.cjs");

const MAX_CHECKPOINTS = 120;
const MAX_CHANGED_FILES = 40;
const MAX_DIFF_CHARS = 14000;

function runGit(cwd, args, extraEnv = null) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    shell: false,
    env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function resolveGitRepoRoot(dir) {
  if (!dir || typeof dir !== "string") return "";
  try {
    const abs = path.resolve(dir);
    if (!fs.existsSync(abs)) return "";
    const out = runGit(abs, ["rev-parse", "--show-toplevel"]).trim();
    return out ? path.resolve(out) : "";
  } catch {
    return "";
  }
}

function getWorkspaceGitStatus(repoDir) {
  const repoRoot = resolveGitRepoRoot(repoDir);
  if (!repoRoot) {
    return {
      isGitRepo: false,
      repoRoot: "",
      branchName: "",
      headShort: "",
      dirtyCount: 0,
      stagedCount: 0,
      unstagedCount: 0,
      untrackedCount: 0,
    };
  }
  let branchName = "";
  let headShort = "";
  try {
    branchName = runGit(repoRoot, ["symbolic-ref", "--short", "HEAD"]).trim();
  } catch {
    try {
      branchName = runGit(repoRoot, ["rev-parse", "--short", "HEAD"]).trim() || "DETACHED";
    } catch {
      branchName = "UNBORN";
    }
  }
  try {
    headShort = runGit(repoRoot, ["rev-parse", "--short", "HEAD"]).trim();
  } catch {}

  let stagedCount = 0;
  let unstagedCount = 0;
  let untrackedCount = 0;
  let dirtyCount = 0;
  try {
    const raw = runGit(repoRoot, ["-c", "core.quotepath=false", "status", "--porcelain=v1"]);
    const lines = raw.split(/\r?\n/).filter((l) => l.length >= 3);
    dirtyCount = lines.length;
    for (const line of lines) {
      const x = line[0];
      const y = line[1];
      if (x === "?" && y === "?") {
        untrackedCount++;
        continue;
      }
      if (x !== " " && x !== "?") stagedCount++;
      if (y !== " " && y !== "?") unstagedCount++;
    }
  } catch {}

  return {
    isGitRepo: true,
    repoRoot,
    branchName,
    headShort,
    dirtyCount,
    stagedCount,
    unstagedCount,
    untrackedCount,
  };
}

function sanitizeSafeRepoRelPath(raw) {
  if (typeof raw !== "string") return "";
  const norm = raw.replace(/\\/g, "/").trim();
  if (!norm || norm.includes("\0")) return "";
  if (norm.startsWith("/") || /^[a-zA-Z]:/.test(norm)) return "";
  const parts = norm.split("/");
  if (parts.some((p) => !p || p === "." || p === "..")) return "";
  return parts.join("/");
}

function sanitizeCheckpointRecord(raw = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const idRaw = typeof raw.id === "string" ? raw.id.trim() : "";
  const id = idRaw && /^[a-zA-Z0-9._-]{3,64}$/.test(idRaw)
    ? idRaw
    : "cp-" + crypto.randomBytes(4).toString("hex");
  const commitHash = typeof raw.commitHash === "string" && /^[0-9a-fA-F]{7,64}$/.test(raw.commitHash.trim())
    ? raw.commitHash.trim()
    : "";
  const treeHash = typeof raw.treeHash === "string" && /^[0-9a-fA-F]{7,64}$/.test(raw.treeHash.trim())
    ? raw.treeHash.trim()
    : "";
  const baseHead = typeof raw.baseHead === "string" && /^[0-9a-fA-F]{7,64}$/.test(raw.baseHead.trim())
    ? raw.baseHead.trim()
    : "";
  if (!commitHash || !treeHash) return null;

  const label = String(raw.label || "工作区快照").replace(/[\r\n]+/g, " ").trim().slice(0, 80) || "工作区快照";
  const changedFiles = Array.isArray(raw.changedFiles)
    ? raw.changedFiles
        .map((f) => ({
          status: String(f?.status || "M").trim().slice(0, 4) || "M",
          path: sanitizeSafeRepoRelPath(f?.path || ""),
        }))
        .filter((f) => f.path)
        .slice(0, MAX_CHANGED_FILES)
    : [];

  return {
    id,
    label,
    autoGuard: Boolean(raw.autoGuard),
    turnIndex: Number.isFinite(Number(raw.turnIndex)) ? Math.max(0, Math.round(Number(raw.turnIndex))) : 0,
    conversationId: typeof raw.conversationId === "string" ? raw.conversationId.trim().slice(0, 128) : "",
    repoRoot: typeof raw.repoRoot === "string" ? raw.repoRoot.trim().slice(0, 512) : "",
    branchName: typeof raw.branchName === "string" ? raw.branchName.trim().slice(0, 128) : "",
    baseHead,
    treeHash,
    commitHash,
    refName: typeof raw.refName === "string" ? raw.refName.trim().slice(0, 160) : `refs/agy-checkpoints/${id}`,
    dirtyCount: Number.isFinite(Number(raw.dirtyCount)) ? Math.max(0, Math.round(Number(raw.dirtyCount))) : changedFiles.length,
    changedFiles,
    createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : new Date().toISOString(),
  };
}

function buildTempIndexPath(prefix = "agy-cp-idx-") {
  return path.join(os.tmpdir(), prefix + crypto.randomBytes(6).toString("hex") + ".idx");
}

function captureWorkingTreeWithTempIndex(repoRoot, baseHead) {
  const tempIndex = buildTempIndexPath("agy-cp-cap-");
  const env = { GIT_INDEX_FILE: tempIndex };
  try {
    runGit(repoRoot, ["read-tree", baseHead], env);
    runGit(repoRoot, ["add", "-A"], env);
    const treeHash = runGit(repoRoot, ["write-tree"], env).trim();
    return { ok: true, treeHash };
  } catch (err) {
    return { ok: false, error: err?.message || "写入隔离临时索引失败" };
  } finally {
    try { fs.rmSync(tempIndex, { force: true }); } catch {}
    try { fs.rmSync(tempIndex + ".lock", { force: true }); } catch {}
  }
}

function createGitCheckpointStore({ filePath } = {}) {
  const storePath = path.resolve(String(filePath || path.join(process.cwd(), "git-checkpoints.json")));

  const load = () => {
    const raw = readJson(storePath, { checkpoints: [] });
    const list = Array.isArray(raw?.checkpoints) ? raw.checkpoints : [];
    return list.map((item) => sanitizeCheckpointRecord(item)).filter(Boolean);
  };

  let checkpoints = load();

  const save = () => {
    if (checkpoints.length > MAX_CHECKPOINTS) {
      checkpoints = checkpoints.slice(checkpoints.length - MAX_CHECKPOINTS);
    }
    writeJson(storePath, { version: 1, updatedAt: new Date().toISOString(), checkpoints });
  };

  function getSnapshot(limit = 50) {
    const items = checkpoints.slice(-Math.max(1, limit)).reverse().map((cp) => ({
      ...cp,
      changedFiles: cp.changedFiles.map((f) => ({ ...f })),
    }));
    return {
      totalCount: checkpoints.length,
      checkpoints: items,
    };
  }

  function getHostSummaryCheckpoints(limit = 8) {
    return checkpoints.slice(-Math.max(1, limit)).reverse().map((cp) => ({
      id: cp.id,
      label: cp.label,
      branchName: cp.branchName,
      dirtyCount: cp.dirtyCount,
      autoGuard: cp.autoGuard,
      createdAt: cp.createdAt,
    }));
  }

  function getCheckpoint(id) {
    const hit = checkpoints.find((c) => c.id === id);
    return hit ? { ...hit, changedFiles: hit.changedFiles.map((f) => ({ ...f })) } : null;
  }

  function createCheckpoint({ repoDir, label = "", turnIndex = 0, conversationId = "", autoGuard = false } = {}) {
    const status = getWorkspaceGitStatus(repoDir);
    if (!status.isGitRepo || !status.repoRoot) {
      return { ok: false, error: "当前工作区不是有效的 Git 仓库，无法创建检查点" };
    }
    let baseHead = "";
    try {
      baseHead = runGit(status.repoRoot, ["rev-parse", "--verify", "HEAD"]).trim();
    } catch {
      return { ok: false, error: "当前 Git 仓库尚无任何提交 (HEAD)，请先完成至少一次 commit" };
    }

    const cap = captureWorkingTreeWithTempIndex(status.repoRoot, baseHead);
    if (!cap.ok || !cap.treeHash) {
      return { ok: false, error: cap.error || "生成检查点 tree 失败" };
    }

    const id = "cp-" + Date.now().toString(36) + "-" + crypto.randomBytes(2).toString("hex");
    const cleanLabel = String(label || (autoGuard ? `Turn ${turnIndex || "-"} 自动检查点` : "手动工作区快照"))
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 80);

    const commitEnv = {
      GIT_AUTHOR_NAME: "Antigravity Checkpoint",
      GIT_AUTHOR_EMAIL: "checkpoint@antigravity.local",
      GIT_COMMITTER_NAME: "Antigravity Checkpoint",
      GIT_COMMITTER_EMAIL: "checkpoint@antigravity.local",
    };

    let commitHash = "";
    try {
      commitHash = runGit(
        status.repoRoot,
        ["commit-tree", cap.treeHash, "-p", baseHead, "-m", `agy-checkpoint: ${cleanLabel}`],
        commitEnv,
      ).trim();
    } catch (err) {
      return { ok: false, error: err?.message || "创建孤立检查点 commit 失败" };
    }

    const refName = `refs/agy-checkpoints/${id}`;
    try {
      runGit(status.repoRoot, ["update-ref", refName, commitHash]);
    } catch (err) {
      return { ok: false, error: err?.message || "写入检查点引用失败" };
    }

    const changedFiles = [];
    try {
      const nsRaw = runGit(status.repoRoot, ["-c", "core.quotepath=false", "diff", "--name-status", baseHead, commitHash]);
      for (const line of nsRaw.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const tabIdx = line.indexOf("\t");
        if (tabIdx <= 0) continue;
        const st = line.slice(0, tabIdx).trim().slice(0, 4);
        const rel = sanitizeSafeRepoRelPath(line.slice(tabIdx + 1).trim());
        if (rel) changedFiles.push({ status: st, path: rel });
        if (changedFiles.length >= MAX_CHANGED_FILES) break;
      }
    } catch {}

    const record = sanitizeCheckpointRecord({
      id,
      label: cleanLabel,
      autoGuard,
      turnIndex,
      conversationId,
      repoRoot: status.repoRoot,
      branchName: status.branchName,
      baseHead,
      treeHash: cap.treeHash,
      commitHash,
      refName,
      dirtyCount: Math.max(status.dirtyCount, changedFiles.length),
      changedFiles,
      createdAt: new Date().toISOString(),
    });

    checkpoints.push(record);
    save();
    return { ok: true, checkpoint: { ...record }, snapshot: getSnapshot() };
  }

  function previewDiff(id) {
    const cp = checkpoints.find((c) => c.id === id);
    if (!cp) return { ok: false, error: "未找到 Git 检查点记录" };
    if (!cp.repoRoot || !fs.existsSync(cp.repoRoot)) {
      return { ok: false, error: "检查点关联的仓库路径不存在" };
    }

    let baseHead = cp.baseHead;
    if (!baseHead) {
      try { baseHead = runGit(cp.repoRoot, ["rev-parse", "--verify", "HEAD"]).trim(); } catch {}
    }

    const cur = baseHead ? captureWorkingTreeWithTempIndex(cp.repoRoot, baseHead) : { ok: false };
    let vsBaseStat = "";
    if (baseHead) {
      try {
        vsBaseStat = runGit(cp.repoRoot, ["-c", "core.quotepath=false", "diff", "--stat", baseHead, cp.commitHash]).trim();
      } catch {}
    }

    let vsCurrentStat = "";
    let vsCurrentDiff = "";
    if (cur.ok && cur.treeHash) {
      try {
        vsCurrentStat = runGit(cp.repoRoot, ["-c", "core.quotepath=false", "diff", "--stat", cp.commitHash, cur.treeHash]).trim();
        vsCurrentDiff = runGit(cp.repoRoot, ["-c", "core.quotepath=false", "diff", cp.commitHash, cur.treeHash]);
        if (vsCurrentDiff.length > MAX_DIFF_CHARS) {
          vsCurrentDiff = vsCurrentDiff.slice(0, MAX_DIFF_CHARS) + "\n... [Diff 已截断]";
        }
      } catch {}
    }

    return {
      ok: true,
      id: cp.id,
      label: cp.label,
      branchName: cp.branchName,
      commitHash: cp.commitHash.slice(0, 10),
      vsBaseStat: vsBaseStat || "(相对 HEAD 无文件改动)",
      vsCurrentStat: vsCurrentStat || "(当前工作区与该检查点完全一致)",
      vsCurrentDiff: vsCurrentDiff.trim() || "(相对该检查点暂无内容差异)",
    };
  }

  function restoreCheckpoint(id, { files = [], createBackup = true } = {}) {
    const cp = checkpoints.find((c) => c.id === id);
    if (!cp) return { ok: false, error: "未找到 Git 检查点记录" };
    if (!cp.repoRoot || !fs.existsSync(cp.repoRoot)) {
      return { ok: false, error: "检查点关联的仓库路径不存在" };
    }

    const safeFiles = Array.isArray(files)
      ? [...new Set(files.map((f) => sanitizeSafeRepoRelPath(f)).filter(Boolean))]
      : [];

    if (Array.isArray(files) && files.length > 0 && safeFiles.length === 0) {
      return { ok: false, error: "传入的恢复文件路径不安全或无效" };
    }

    let backupCheckpoint = null;
    if (createBackup !== false) {
      const bak = createCheckpoint({
        repoDir: cp.repoRoot,
        label: `auto-backup-${cp.id.slice(-6)}`,
        turnIndex: cp.turnIndex,
        conversationId: cp.conversationId,
        autoGuard: true,
      });
      if (!bak.ok) {
        return { ok: false, error: `创建回滚前自动备份失败：${bak.error}` };
      }
      backupCheckpoint = bak.checkpoint;
    }

    const tempIndex = buildTempIndexPath("agy-cp-rst-");
    const env = { GIT_INDEX_FILE: tempIndex };
    try {
      runGit(cp.repoRoot, ["read-tree", cp.commitHash], env);
      if (safeFiles.length > 0) {
        runGit(cp.repoRoot, ["checkout-index", "--force", "--", ...safeFiles], env);
      } else {
        runGit(cp.repoRoot, ["checkout-index", "--all", "--force"], env);
      }
    } catch (err) {
      return { ok: false, error: err?.message || "恢复检查点文件失败" };
    } finally {
      try { fs.rmSync(tempIndex, { force: true }); } catch {}
      try { fs.rmSync(tempIndex + ".lock", { force: true }); } catch {}
    }

    return {
      ok: true,
      restoredId: cp.id,
      label: cp.label,
      backupCheckpoint,
      restoredFiles: safeFiles.length > 0 ? safeFiles : cp.changedFiles.map((f) => f.path),
      snapshot: getSnapshot(),
    };
  }

  function deleteCheckpoint(id) {
    const idx = checkpoints.findIndex((c) => c.id === id);
    if (idx === -1) return { ok: false, error: "未找到 Git 检查点记录" };
    const cp = checkpoints[idx];
    if (cp.repoRoot && cp.refName && fs.existsSync(cp.repoRoot)) {
      try {
        runGit(cp.repoRoot, ["update-ref", "-d", cp.refName]);
      } catch {}
    }
    checkpoints.splice(idx, 1);
    save();
    return { ok: true, deletedId: id, snapshot: getSnapshot() };
  }

  return {
    storePath,
    getSnapshot,
    getHostSummaryCheckpoints,
    getCheckpoint,
    createCheckpoint,
    previewDiff,
    restoreCheckpoint,
    deleteCheckpoint,
  };
}

module.exports = {
  resolveGitRepoRoot,
  getWorkspaceGitStatus,
  sanitizeSafeRepoRelPath,
  sanitizeCheckpointRecord,
  createGitCheckpointStore,
};
