/**
 * Pure local 0-Token Workspace Graph Scanner & Incremental Tool Stream Watcher.
 * Powers both Universe 1 (Cyber Pixel Office / RTS Districts) and Universe 6 (3D Code Galaxy).
 * Strictly zero network requests and zero LLM token consumption.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { findActiveTranscriptPath } = require("./conversation-tools.cjs");

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "out",
  "runtime",
  ".next",
  ".turbo",
  "coverage",
  "__pycache__",
  ".venv",
  "venv",
  "vendor",
  "clone-projects",
]);

const CODE_EXTS = new Set([
  ".cjs", ".mjs", ".js", ".jsx", ".ts", ".tsx",
  ".json", ".css", ".html", ".py", ".go", ".rs", ".cs", ".ps1", ".md",
]);

const PARSE_IMPORT_EXTS = new Set([
  ".cjs", ".mjs", ".js", ".jsx", ".ts", ".tsx", ".css",
]);

const MAX_STAR_NODES = 320;
const MAX_PARSE_FILE_BYTES = 256 * 1024;
const RED_GIANT_THRESHOLD = 5;

function toPosixRel(rootDir, fullPath) {
  const rel = path.relative(rootDir, fullPath).replace(/\\/g, "/");
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return rel;
}

function readGitChurnCounts(rootDir) {
  const counts = {};
  if (!rootDir || !fs.existsSync(path.join(rootDir, ".git"))) return counts;
  try {
    const out = execFileSync(
      "git",
      ["log", "-n", "60", "--name-only", "--pretty=format:"],
      { cwd: rootDir, encoding: "utf8", timeout: 2500, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }
    );
    for (const line of String(out || "").split(/\r?\n/)) {
      const f = line.trim().replace(/\\/g, "/");
      if (!f) continue;
      counts[f] = (counts[f] || 0) + 1;
    }
  } catch {
    // Non-git or git unavailable: graceful zero-churn fallback
  }
  return counts;
}

function extractRelativeSpecifiers(sourceCode) {
  const specs = new Set();
  const reList = [
    /\brequire\s*\(\s*["'](\.[^"']+)["']\s*\)/g,
    /\b(?:import|export)\s+(?:[^"']*?\s+from\s+)?["'](\.[^"']+)["']/g,
    /\bimport\s*\(\s*["'](\.[^"']+)["']\s*\)/g,
  ];
  for (const re of reList) {
    let m;
    while ((m = re.exec(sourceCode)) !== null) {
      if (m[1]) specs.add(m[1]);
    }
  }
  return [...specs];
}

function resolveImportTarget(rootDir, fromAbs, spec, knownRelSet) {
  const baseAbs = path.resolve(path.dirname(fromAbs), spec);
  const candidates = [
    baseAbs,
    baseAbs + ".cjs",
    baseAbs + ".js",
    baseAbs + ".mjs",
    baseAbs + ".ts",
    baseAbs + ".tsx",
    baseAbs + ".jsx",
    baseAbs + ".json",
    path.join(baseAbs, "index.cjs"),
    path.join(baseAbs, "index.js"),
    path.join(baseAbs, "index.ts"),
  ];
  for (const cand of candidates) {
    const rel = toPosixRel(rootDir, cand);
    if (rel && knownRelSet.has(rel)) return rel;
  }
  return null;
}

function hashUnit(str, seed = 0) {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

function scanWorkspaceGraph(workspaceDir, options = {}) {
  const rootDir = path.resolve(workspaceDir || process.cwd());
  const maxNodes = Math.max(16, Math.min(600, Number(options.maxNodes || MAX_STAR_NODES)));
  const gitHotCounts = options.gitHotCounts && typeof options.gitHotCounts === "object"
    ? options.gitHotCounts
    : readGitChurnCounts(rootDir);

  const collected = [];
  function walk(dir, depth) {
    if (collected.length >= maxNodes || depth > 6) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (collected.length >= maxNodes) break;
      if (ent.name.startsWith(".") && ent.name !== ".gitattributes") continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (IGNORED_DIRS.has(ent.name)) continue;
        walk(full, depth + 1);
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (!CODE_EXTS.has(ext)) continue;
        const rel = toPosixRel(rootDir, full);
        if (!rel) continue;
        let size = 0;
        try {
          size = fs.statSync(full).size;
        } catch {}
        collected.push({ rel, full, ext, size });
      }
    }
  }

  if (fs.existsSync(rootDir)) {
    walk(rootDir, 0);
  }

  const knownRelSet = new Set(collected.map((f) => f.rel));
  const districtMap = new Map();
  const nodes = [];
  const edges = [];

  // Fibonacci golden-angle spherical distribution clustered gently by district
  const total = Math.max(1, collected.length);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  collected.forEach((item, idx) => {
    const parts = item.rel.split("/");
    const districtId = parts.length > 1 ? parts[0] : "(root)";
    if (!districtMap.has(districtId)) {
      districtMap.set(districtId, {
        id: districtId,
        label: districtId === "(root)" ? "主舰核心舱" : districtId,
        fileCount: 0,
        totalBytes: 0,
        hotScore: 0,
      });
    }
    const distInfo = districtMap.get(districtId);
    distInfo.fileCount += 1;
    distInfo.totalBytes += item.size;

    const commits = Number(gitHotCounts[item.rel] || 0);
    distInfo.hotScore += commits;
    const isRedGiant = commits >= RED_GIANT_THRESHOLD;

    const yNorm = 1 - ((idx + 0.5) / total) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const theta = goldenAngle * idx + hashUnit(districtId, 7) * 0.85;
    const shellR = 92 + hashUnit(item.rel, 19) * 28 + (isRedGiant ? 8 : 0);

    nodes.push({
      id: item.rel,
      name: path.basename(item.rel),
      district: districtId,
      ext: item.ext,
      size: item.size,
      commits,
      isRedGiant,
      x: Number((Math.cos(theta) * radiusAtY * shellR).toFixed(2)),
      y: Number((yNorm * shellR).toFixed(2)),
      z: Number((Math.sin(theta) * radiusAtY * shellR).toFixed(2)),
    });

    if (PARSE_IMPORT_EXTS.has(item.ext) && item.size > 0 && item.size <= MAX_PARSE_FILE_BYTES) {
      try {
        const src = fs.readFileSync(item.full, "utf8");
        for (const spec of extractRelativeSpecifiers(src)) {
          const targetRel = resolveImportTarget(rootDir, item.full, spec, knownRelSet);
          if (targetRel && targetRel !== item.rel) {
            edges.push({ source: item.rel, target: targetRel });
          }
        }
      } catch {}
    }
  });

  const districts = [...districtMap.values()].sort((a, b) => b.fileCount - a.fileCount);
  const redGiantCount = nodes.filter((n) => n.isRedGiant).length;

  return {
    workspaceRoot: rootDir,
    workspaceName: path.basename(rootDir),
    scannedAt: new Date().toISOString(),
    tokenCost: 0,
    nodes,
    edges,
    districts,
    stats: {
      starCount: nodes.length,
      edgeCount: edges.length,
      districtCount: districts.length,
      redGiantCount,
    },
  };
}

class LiveToolStreamWatcher {
  constructor(options = {}) {
    this.appDataDir = options.appDataDir || path.join(os.homedir(), ".gemini", "antigravity");
    this.fixedPath = options.transcriptPath || null;
    this.activeWorkspace = options.defaultWorkspace ? path.resolve(options.defaultWorkspace) : null;
    this.onEvent = typeof options.onEvent === "function" ? options.onEvent : () => {};
    this.pollMs = options.pollMs || 1400;
    this._currentFile = null;
    this._offset = 0;
    this._pending = "";
    this._timer = null;
  }

  _resolveTargetFile() {
    if (this.fixedPath) return fs.existsSync(this.fixedPath) ? this.fixedPath : null;
    const found = findActiveTranscriptPath(this.appDataDir);
    return found ? found.filePath : null;
  }

  _normalizeRel(rawPath) {
    if (!rawPath || typeof rawPath !== "string") return null;
    const abs = path.resolve(rawPath);
    if (this.activeWorkspace) {
      const rel = toPosixRel(this.activeWorkspace, abs);
      if (rel) return rel;
    }
    return path.basename(abs);
  }

  _parseLine(line) {
    if (!line || line.length > 2 * 1024 * 1024) return;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      return;
    }
    const ts = Date.now();
    if (obj.type === "USER_INPUT" && typeof obj.content === "string") {
      const wsMatch = obj.content.match(/Active Workspaces:\s*\r?\n-\s*([^\r\n]+)/i);
      if (wsMatch && wsMatch[1]) {
        const cand = wsMatch[1].trim();
        if (cand) this.activeWorkspace = path.resolve(cand);
      }
      return;
    }

    if (obj.type === "PLANNER_RESPONSE" && Array.isArray(obj.tool_calls)) {
      for (const tc of obj.tool_calls) {
        if (!tc || typeof tc.name !== "string") continue;
        const name = tc.name;
        const args = tc.args && typeof tc.args === "object" ? tc.args : {};
        const rawPath = args.Path || args.ScriptPath || args.TargetFile || args.DirectoryPath || null;
        const relPath = this._normalizeRel(rawPath);
        let kind = "other";
        if (/read|view|list|glob/i.test(name)) kind = "read";
        else if (/edit|write|replace|create/i.test(name)) kind = "write";
        else if (/run_command|bash|exec/i.test(name)) kind = "exec";
        else if (/subagent|swarm|workflow/i.test(name)) kind = "subagent";
        else if (/search|grep/i.test(name)) kind = "search";

        this.onEvent({
          ts,
          kind,
          toolName: name,
          filePath: rawPath ? String(rawPath) : null,
          relPath,
          district: relPath && relPath.includes("/") ? relPath.split("/")[0] : relPath ? "(root)" : null,
        });
      }
      return;
    }

    // Detect non-zero command exit code in tool response lines
    const outText = typeof obj.output === "string"
      ? obj.output
      : typeof obj.content === "string"
        ? obj.content
        : "";
    if (outText) {
      const exitMatch = outText.match(/Command exited with code\s+(-?\d+)/i);
      if (exitMatch) {
        const code = Number(exitMatch[1]);
        this.onEvent({
          ts,
          kind: code === 0 ? "exec-ok" : "exec-error",
          toolName: obj.name || "run_command",
          exitCode: code,
        });
      }
    }
  }

  scanOnce() {
    const file = this._resolveTargetFile();
    if (!file || !fs.existsSync(file)) return;
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      return;
    }
    if (!stat.isFile()) return;

    // On first attach to a file, jump to EOF so historical baseline never replays fake fires/lasers
    if (this._currentFile !== file || stat.size < this._offset) {
      this._currentFile = file;
      this._offset = stat.size;
      this._pending = "";
      return;
    }

    if (stat.size === this._offset) return;
    const toRead = Math.min(4 * 1024 * 1024, stat.size - this._offset);
    const fd = fs.openSync(file, "r");
    try {
      const buf = Buffer.alloc(toRead);
      const n = fs.readSync(fd, buf, 0, toRead, this._offset);
      if (n > 0) {
        this._offset += n;
        const combined = this._pending + buf.subarray(0, n).toString("utf8");
        const parts = combined.split(/\r?\n/);
        this._pending = parts.pop() || "";
        for (const line of parts) {
          if (line.trim()) this._parseLine(line);
        }
      }
    } finally {
      fs.closeSync(fd);
    }
  }

  start() {
    if (this._timer) return;
    this.scanOnce();
    this._timer = setInterval(() => {
      try {
        this.scanOnce();
      } catch {}
    }, this.pollMs);
    this._timer.unref?.();
  }

  stop() {
    clearInterval(this._timer);
    this._timer = null;
  }
}

module.exports = {
  RED_GIANT_THRESHOLD,
  readGitChurnCounts,
  scanWorkspaceGraph,
  LiveToolStreamWatcher,
};
