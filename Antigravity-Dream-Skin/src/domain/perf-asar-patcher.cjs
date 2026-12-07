/**
 * @file Optional Consent-Gated `app.asar` Performance Patches & Update Guardian (CommonJS).
 * Reuses `asar-patcher.cjs` atomic ASAR archival helpers, Electron fuse integrity check,
 * explicit user consent gate (`confirmed === true`), single-copy `.bak` preservation,
 * and lossless strip-based restore. Zero third-party patches (localization/meme) are altered.
 */

const crypto = require("node:crypto");
const path = require("node:path");
const vm = require("node:vm");

const {
  rawFs,
  stripAsarMarkedBlock,
  AsarArchive,
  resolveAntigravityResources,
  detectAsarIntegrityLock,
  resolveMainEntryPath,
  isAntigravityProcessRunning,
  commitPatchedAsar,
} = require("./asar-patcher.cjs");

const PERF_MARKS = Object.freeze({
  coldBootCache: {
    start: "'__AGY_TOOLS_PERF_COLDBOOT_START__';",
    end: "'__AGY_TOOLS_PERF_COLDBOOT_END__';",
    target: "preload",
  },
  preExecScheduler: {
    start: "'__AGY_TOOLS_PERF_PREEXEC_START__';",
    end: "'__AGY_TOOLS_PERF_PREEXEC_END__';",
    target: "main",
  },
  updateGuardian: {
    start: "'__AGY_TOOLS_PERF_GUARDIAN_START__';",
    end: "'__AGY_TOOLS_PERF_GUARDIAN_END__';",
    target: "main",
  },
});

const MAX_SOURCE_REPLACEMENTS = 200;

function applySourceAnchorPatches(source, patchSets = []) {
  let current = String(source || "");
  const initial = current;
  const applied = [];
  const failures = [];

  for (const set of Array.isArray(patchSets) ? patchSets : []) {
    if (!set || typeof set !== "object") continue;
    const pluginId = String(set.pluginId || "unknown");
    const patches = Array.isArray(set.patches) ? set.patches : [];
    let changedThisSet = false;

    for (let i = 0; i < patches.length; i++) {
      const p = patches[i];
      if (!p || typeof p.find !== "string" || !p.find) {
        failures.push({ pluginId, kind: "invalid", reason: `patch ${i + 1} missing find anchor` });
        continue;
      }
      if (!current.includes(p.find)) {
        failures.push({ pluginId, kind: "anchor", reason: `anchor not found: ${p.find.slice(0, 60)}` });
        continue;
      }
      for (const rep of Array.isArray(p.replace) ? p.replace : []) {
        if (!rep || typeof rep.match !== "string" || typeof rep.with !== "string") {
          failures.push({ pluginId, kind: "invalid", reason: "invalid replacement entry" });
          continue;
        }
        let re;
        try {
          re = new RegExp(rep.match, rep.all === true ? "g" : "");
        } catch (err) {
          failures.push({ pluginId, kind: "invalid", reason: String(err?.message || err) });
          continue;
        }
        const m = current.match(re);
        if (!m) {
          failures.push({ pluginId, kind: "match", reason: `no match for ${rep.match.slice(0, 60)}` });
          continue;
        }
        if (rep.all === true && m.length > MAX_SOURCE_REPLACEMENTS) {
          failures.push({ pluginId, kind: "excessive", reason: `exceeded ${MAX_SOURCE_REPLACEMENTS} matches` });
          continue;
        }
        current = current.replace(re, rep.with);
        changedThisSet = true;
      }
    }
    if (changedThisSet) applied.push(pluginId);
  }

  return {
    source: current,
    changed: current !== initial,
    applied,
    failures,
  };
}

function buildColdBootCacheBlock() {
  const fn = function __agyToolsPerfColdBoot() {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    try {
      if (window.top && window.top !== window) return;
    } catch {
      return;
    }
    const proto = String(window.location?.protocol || "").toLowerCase();
    if (["plugin:", "devtools:", "data:", "about:", "blob:"].includes(proto)) return;
    if (proto === "http:" || proto === "https:") {
      const host = String(window.location?.hostname || "").toLowerCase();
      if (host && host !== "127.0.0.1" && host !== "localhost" && host !== "::1" && host !== "[::1]") return;
    }
    try {
      const KEY = "__agy_tools_coldboot_v1";
      const cachedRaw = window.localStorage?.getItem(KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached && cached.bg && document.documentElement) {
          document.documentElement.style.setProperty("--agy-coldboot-bg", String(cached.bg));
        }
      }
      window.__AGY_TOOLS_PERF_COLDBOOT__ = {
        installed: true,
        saveHint(hint) {
          try {
            window.localStorage?.setItem(KEY, JSON.stringify({ bg: String(hint?.bg || ""), ts: Date.now() }));
          } catch {}
        },
      };
    } catch {}
  };
  return [
    "",
    PERF_MARKS.coldBootCache.start,
    `(() => { try { (${fn.toString()})(); } catch (e) {} })();`,
    PERF_MARKS.coldBootCache.end,
    "",
  ].join("\n");
}

function buildPreExecSchedulerBlock() {
  const fn = function __agyToolsPerfPreExec() {
    try {
      const prev = globalThis.__AGY_TOOLS_PERF_STATE__ || {};
      globalThis.__AGY_TOOLS_PERF_STATE__ = {
        ...prev,
        preExecTuned: true,
        tunedAt: Date.now(),
      };
    } catch {}
  };
  return [
    "",
    PERF_MARKS.preExecScheduler.start,
    `(() => { try { (${fn.toString()})(); } catch (e) {} })();`,
    PERF_MARKS.preExecScheduler.end,
    "",
  ].join("\n");
}

function buildUpdateGuardianBlock(expectedHash = "") {
  const safeHash = String(expectedHash || "").replace(/[^a-f0-9]/gi, "").slice(0, 64);
  return [
    "",
    PERF_MARKS.updateGuardian.start,
    "(() => {",
    "  try {",
    `    globalThis.__AGY_TOOLS_UPDATE_GUARDIAN__ = { active: true, baselineHash: ${JSON.stringify(safeHash)}, armedAt: ${Date.now()} };`,
    "  } catch (e) {}",
    "})();",
    PERF_MARKS.updateGuardian.end,
    "",
  ].join("\n");
}

function resolveGuardianManifestPath(opts = {}, resourcesDir = "") {
  if (opts.guardianPath) return path.resolve(opts.guardianPath);
  if (resourcesDir) return path.join(resourcesDir, ".agy-perf-guardian.json");
  return "";
}

function computeFileSha256(filePath) {
  if (!filePath || !rawFs.existsSync(filePath)) return "";
  try {
    const buf = rawFs.readFileSync(filePath);
    return crypto.createHash("sha256").update(buf).digest("hex");
  } catch {
    return "";
  }
}

function readGuardianManifest(manifestPath) {
  if (!manifestPath || !rawFs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(rawFs.readFileSync(manifestPath, "utf8"));
  } catch {
    return null;
  }
}

function hasMarkedBlock(text, mark) {
  return Boolean(text && text.includes(mark.start) && text.includes(mark.end));
}

function checkUpdateDrift(opts = {}) {
  const { resourcesDir, asarPath } = resolveAntigravityResources(opts);
  const manifestPath = resolveGuardianManifestPath(opts, resourcesDir);
  if (!manifestPath || !asarPath || !rawFs.existsSync(asarPath)) {
    return { ok: true, armed: false, driftDetected: false, reason: "no-manifest-or-asar" };
  }
  const manifest = readGuardianManifest(manifestPath);
  if (!manifest || !manifest.armed) {
    return { ok: true, armed: false, driftDetected: false, manifestPath };
  }
  const currentHash = computeFileSha256(asarPath);
  const currentSize = rawFs.statSync(asarPath).size;
  const mainRel = resolveMainEntryPath(asarPath, opts.entryPath || "dist/main.js");
  const mainText = (AsarArchive.readFile(asarPath, mainRel) || Buffer.alloc(0)).toString("utf8");
  const stillPatched = hasMarkedBlock(mainText, PERF_MARKS.updateGuardian);
  const driftDetected = Boolean(!stillPatched || (manifest.asarSha256 && currentHash && manifest.asarSha256 !== currentHash));
  return {
    ok: true,
    armed: true,
    driftDetected,
    stillPatched,
    expectedSha256: manifest.asarSha256 || "",
    currentSha256: currentHash,
    expectedSize: Number(manifest.asarSize || 0),
    currentSize,
    manifestPath,
  };
}

function getPerfAsarStatus(opts = {}) {
  const { resourcesDir, asarPath, bakPath } = resolveAntigravityResources(opts);
  const integrity = detectAsarIntegrityLock({ resourcesDir, exePath: opts.exePath });
  const emptyPatches = { coldBootCache: false, preExecScheduler: false, updateGuardian: false };
  if (!resourcesDir || !rawFs.existsSync(asarPath)) {
    return {
      ok: true,
      found: false,
      resourcesDir: "",
      asarPath: "",
      bakExists: false,
      lockedByRunningApp: false,
      integrity,
      patches: { ...emptyPatches },
      anyPatched: false,
      driftDetected: false,
      guardianArmed: false,
    };
  }
  const mainRel = resolveMainEntryPath(asarPath, opts.entryPath || "dist/main.js");
  const preloadRel = opts.preloadPath || "dist/preload.js";
  let mainText = "";
  let preloadText = "";
  try {
    mainText = (AsarArchive.readFile(asarPath, mainRel) || Buffer.alloc(0)).toString("utf8");
    preloadText = (AsarArchive.readFile(asarPath, preloadRel) || Buffer.alloc(0)).toString("utf8");
  } catch {}

  const patches = {
    coldBootCache: hasMarkedBlock(preloadText, PERF_MARKS.coldBootCache),
    preExecScheduler: hasMarkedBlock(mainText, PERF_MARKS.preExecScheduler),
    updateGuardian: hasMarkedBlock(mainText, PERF_MARKS.updateGuardian),
  };
  const anyPatched = patches.coldBootCache || patches.preExecScheduler || patches.updateGuardian;
  const drift = checkUpdateDrift(opts);

  return {
    ok: true,
    found: true,
    resourcesDir,
    asarPath,
    mainRel,
    preloadRel,
    bakExists: rawFs.existsSync(bakPath),
    lockedByRunningApp: !opts.resourcesDir && !opts.skipProcessCheck ? isAntigravityProcessRunning() : false,
    integrity,
    patches,
    anyPatched,
    guardianArmed: Boolean(drift.armed),
    driftDetected: Boolean(drift.driftDetected),
  };
}

function applyPerfAsarPatches(opts = {}) {
  if (opts.confirmed !== true) {
    return {
      ok: false,
      requiresConfirmation: true,
      error: "安全门禁：写入高级 app.asar 性能优化补丁前必须经用户显式确认；未获确认已中止。",
    };
  }

  const featuresRaw = opts.features && typeof opts.features === "object" ? opts.features : {};
  const features = {
    coldBootCache: Boolean(featuresRaw.coldBootCache),
    preExecScheduler: Boolean(featuresRaw.preExecScheduler),
    updateGuardian: Boolean(featuresRaw.updateGuardian),
  };

  const { resourcesDir, asarPath, bakPath } = resolveAntigravityResources(opts);
  if (!resourcesDir || !rawFs.existsSync(asarPath)) {
    return {
      ok: false,
      found: false,
      error: "未检测到 Antigravity resources/app.asar，仅可使用纯 CDP 默认优化。",
    };
  }

  const integrity = detectAsarIntegrityLock({ resourcesDir, exePath: opts.exePath });
  if (integrity.blocked && !opts.allowBypassIntegrityCheck) {
    return {
      ok: false,
      blockedByIntegrityLock: true,
      integrity,
      error: "检测到宿主启用了 Electron ASAR 完整性校验锁，已禁止修改 app.asar 以防启动闪退。",
      status: getPerfAsarStatus(opts),
    };
  }

  const checkHostRunning = !opts.resourcesDir && !opts.skipProcessCheck;
  if (checkHostRunning && isAntigravityProcessRunning()) {
    return {
      ok: false,
      locked: true,
      error: "Antigravity 正在运行并占用 app.asar；请先手动关闭宿主后再试。",
      status: getPerfAsarStatus(opts),
    };
  }

  if (!rawFs.existsSync(bakPath)) {
    rawFs.copyFileSync(asarPath, bakPath);
  }

  const mainRel = resolveMainEntryPath(asarPath, opts.entryPath || "dist/main.js");
  const preloadRel = opts.preloadPath || "dist/preload.js";
  const mainBuf = AsarArchive.readFile(asarPath, mainRel);
  const preloadBuf = AsarArchive.readFile(asarPath, preloadRel);
  if (!mainBuf) {
    return { ok: false, error: `app.asar 中未找到 ${mainRel}` };
  }
  if (features.coldBootCache && !preloadBuf) {
    return { ok: false, error: `app.asar 中未找到 ${preloadRel}，无法写入冷启动缓存补丁` };
  }

  let nextMain = stripAsarMarkedBlock(mainBuf.toString("utf8"), PERF_MARKS.preExecScheduler.start, PERF_MARKS.preExecScheduler.end);
  nextMain = stripAsarMarkedBlock(nextMain, PERF_MARKS.updateGuardian.start, PERF_MARKS.updateGuardian.end).trimEnd();
  if (features.preExecScheduler) {
    nextMain = `${nextMain}\n${buildPreExecSchedulerBlock()}`;
  }
  if (features.updateGuardian) {
    nextMain = `${nextMain}\n${buildUpdateGuardianBlock(computeFileSha256(asarPath))}`;
  }
  new vm.Script(nextMain);

  const filePatches = { [mainRel]: nextMain };
  if (preloadBuf) {
    let nextPreload = stripAsarMarkedBlock(
      preloadBuf.toString("utf8"),
      PERF_MARKS.coldBootCache.start,
      PERF_MARKS.coldBootCache.end
    ).trimEnd();
    if (features.coldBootCache) {
      nextPreload = `${nextPreload}\n${buildColdBootCacheBlock()}`;
    }
    new vm.Script(nextPreload);
    filePatches[preloadRel] = nextPreload;
  }

  const writeRes = commitPatchedAsar(asarPath, asarPath, filePatches, {
    _failAfterStage: opts._failAfterStage,
    _failBeforeSwapCommit: opts._failBeforeSwapCommit,
  });
  if (!writeRes.written) {
    return {
      ok: false,
      locked: Boolean(writeRes.locked),
      rolledBack: Boolean(writeRes.rolledBack),
      error: writeRes.locked ? "app.asar 被占用锁定" : `写入失败并已回滚: ${writeRes.error}`,
      status: getPerfAsarStatus(opts),
    };
  }

  const manifestPath = resolveGuardianManifestPath(opts, resourcesDir);
  if (manifestPath) {
    if (features.updateGuardian) {
      rawFs.writeFileSync(
        manifestPath,
        JSON.stringify(
          {
            armed: true,
            asarSha256: computeFileSha256(asarPath),
            asarSize: rawFs.statSync(asarPath).size,
            features,
            updatedAt: new Date().toISOString(),
          },
          null,
          2
        ),
        "utf8"
      );
    } else if (rawFs.existsSync(manifestPath)) {
      try { rawFs.unlinkSync(manifestPath); } catch {}
    }
  }

  return {
    ok: true,
    action: "applied",
    features,
    status: getPerfAsarStatus(opts),
  };
}

function restorePerfAsarPatches(opts = {}) {
  const { resourcesDir, asarPath } = resolveAntigravityResources(opts);
  if (!resourcesDir || !rawFs.existsSync(asarPath)) {
    return { ok: false, found: false, error: "未检测到 Antigravity app.asar" };
  }
  const checkHostRunning = !opts.resourcesDir && !opts.skipProcessCheck;
  if (checkHostRunning && isAntigravityProcessRunning()) {
    return { ok: false, locked: true, error: "Antigravity 正在运行中，请先手动关闭宿主后再还原。" };
  }

  const mainRel = resolveMainEntryPath(asarPath, opts.entryPath || "dist/main.js");
  const preloadRel = opts.preloadPath || "dist/preload.js";
  const filePatches = {};

  const mainBuf = AsarArchive.readFile(asarPath, mainRel);
  if (mainBuf) {
    let cleanedMain = stripAsarMarkedBlock(mainBuf.toString("utf8"), PERF_MARKS.preExecScheduler.start, PERF_MARKS.preExecScheduler.end);
    cleanedMain = stripAsarMarkedBlock(cleanedMain, PERF_MARKS.updateGuardian.start, PERF_MARKS.updateGuardian.end);
    filePatches[mainRel] = cleanedMain;
  }
  const preloadBuf = AsarArchive.readFile(asarPath, preloadRel);
  if (preloadBuf) {
    const cleanedPreload = stripAsarMarkedBlock(
      preloadBuf.toString("utf8"),
      PERF_MARKS.coldBootCache.start,
      PERF_MARKS.coldBootCache.end
    );
    filePatches[preloadRel] = cleanedPreload;
  }

  const writeRes = commitPatchedAsar(asarPath, asarPath, filePatches);
  if (!writeRes.written) {
    return { ok: false, error: writeRes.error || "还原失败", status: getPerfAsarStatus(opts) };
  }

  const manifestPath = resolveGuardianManifestPath(opts, resourcesDir);
  if (manifestPath && rawFs.existsSync(manifestPath)) {
    try { rawFs.unlinkSync(manifestPath); } catch {}
  }

  return {
    ok: true,
    action: "restored",
    status: getPerfAsarStatus(opts),
  };
}

module.exports = {
  PERF_MARKS,
  MAX_SOURCE_REPLACEMENTS,
  applySourceAnchorPatches,
  buildColdBootCacheBlock,
  buildPreExecSchedulerBlock,
  buildUpdateGuardianBlock,
  checkUpdateDrift,
  getPerfAsarStatus,
  applyPerfAsarPatches,
  restorePerfAsarPatches,
};
