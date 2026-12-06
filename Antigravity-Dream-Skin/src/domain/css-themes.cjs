/**
 * Portable `.css` & folder theme engine for Antigravity-tools.
 *
 * Adapted under MIT License from YashjitPal/BetterGravity (commit 7229c6e2):
 * - packages/theme-api/src/index.ts:31-58 (comment metadata header parser)
 * - packages/runtime/src/main/theme-bundle.ts:26-234 (local @import & url() bundling)
 *
 * Security hardening for Antigravity-tools:
 * - Strictly offline: external/remote @import and url() references are stripped with warnings
 *   instead of hoisting network fetches into the host page.
 * - Strict containment via path.relative + fs.realpathSync prevents traversal & symlink escape.
 */

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { rewriteHasCss } = require("./css-has-rewriter.cjs");

const THEME_ENTRY_FILES = ["theme.css", "index.css"];
const MAX_CSS_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_THEME_FOLDER_BYTES = 8 * 1024 * 1024; // 8 MB

const MIME_TYPES = {
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const RECOGNISED_META_KEYS = new Set(["name", "description", "author", "version", "source"]);
const LEADING_COMMENT_RE = /^\s*\/\*+([\s\S]*?)\*\//;
const META_LINE_RE = /^\s*(?:\*\s*)?@([a-zA-Z]+)\s+(.*)$/;
const IMPORT_RULE_RE = /@import\s+(?:url\(\s*(["']?)([^"')]+?)\1\s*\)|(["'])([^"']+?)\3)\s*([^;]*);/g;
const URL_REFERENCE_RE = /url\(\s*(["']?)([^"')]+?)\1\s*\)/g;
const CHARSET_RULE_RE = /@charset\s+["'][^"']*["']\s*;/gi;
const EXTERNAL_OR_ROOT_RE = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/|\/)/;

function parseThemeMetadata(css) {
  if (typeof css !== "string") return {};
  const match = LEADING_COMMENT_RE.exec(css);
  if (!match || !match[1]) return {};
  const metadata = {};
  for (const rawLine of match[1].split(/\r?\n/)) {
    const cleanedLine = rawLine.replace(/\*+\/\s*$/, "");
    const lineMatch = META_LINE_RE.exec(cleanedLine);
    if (!lineMatch) continue;
    const key = lineMatch[1].toLowerCase();
    if (!RECOGNISED_META_KEYS.has(key)) continue;
    const val = lineMatch[2].trim();
    if (val) metadata[key] = val;
  }
  return metadata;
}

function findThemeEntry(folder) {
  for (const name of THEME_ENTRY_FILES) {
    const candidate = path.join(folder, name);
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function folderBytes(folder, rootReal = null) {
  const realRoot = rootReal || fs.realpathSync(folder);
  let total = 0;
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === ".git" || ent.name === "node_modules") continue;
      const full = path.join(dir, ent.name);
      if (ent.isSymbolicLink()) {
        try {
          const realTarget = fs.realpathSync(full);
          const rel = path.relative(realRoot, realTarget);
          if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) continue;
        } catch {
          continue;
        }
      }
      const stat = fs.statSync(full);
      if (stat.isDirectory()) walk(full);
      else if (stat.isFile()) total += stat.size;
    }
  };
  walk(folder);
  return total;
}

function commentRanges(text) {
  const ranges = [];
  const pattern = /\/\*[\s\S]*?\*\//g;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    ranges.push([match.index, match.index + match[0].length]);
  }
  return ranges;
}

function insideRanges(ranges, offset) {
  return ranges.some(([start, end]) => offset >= start && offset < end);
}

function isInsideRoot(rootResolved, rootReal, targetPath) {
  const rel = path.relative(rootResolved, targetPath);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return false;
  if (fs.existsSync(targetPath)) {
    try {
      const realTarget = fs.realpathSync(targetPath);
      const realRel = path.relative(rootReal, realTarget);
      if (!realRel || realRel.startsWith("..") || path.isAbsolute(realRel)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function resolveContainedLocal(rootResolved, rootReal, fromFile, reference) {
  const clean = String(reference || "").split(/[?#]/)[0].trim();
  if (!clean) return null;
  const target = path.resolve(path.dirname(fromFile), clean);
  return isInsideRoot(rootResolved, rootReal, target) ? target : null;
}

function describeReference(rootResolved, file) {
  return path.relative(rootResolved, file).split(path.sep).join("/");
}

function foldStylesheet(file, context) {
  const text = fs.readFileSync(file, "utf8").replace(CHARSET_RULE_RE, "");
  const comments = commentRanges(text);
  const where = describeReference(context.rootResolved, file);

  const withImports = text.replace(IMPORT_RULE_RE, (whole, _q1, urlForm, _q2, strForm, condition, offset) => {
    if (insideRanges(comments, offset)) return whole;
    const reference = (urlForm ?? strForm ?? "").trim();
    if (!reference) return whole;

    if (EXTERNAL_OR_ROOT_RE.test(reference) || reference.startsWith("#")) {
      context.warnings.push(`${where}: 外部或根路径 @import "${reference}" 已拦截（严格离线安全策略）`);
      return "";
    }

    const target = resolveContainedLocal(context.rootResolved, context.rootReal, file, reference);
    if (!target) {
      context.warnings.push(`${where}: @import "${reference}" 越界超出主题根目录，已忽略`);
      return "";
    }
    if (context.chain.includes(target)) {
      context.warnings.push(`${where}: @import "${reference}" 存在循环引用，已跳过`);
      return "";
    }
    let stat;
    try {
      stat = fs.statSync(target);
    } catch {
      context.warnings.push(`${where}: 未找到 @import "${reference}"`);
      return "";
    }
    if (!stat.isFile()) {
      context.warnings.push(`${where}: @import "${reference}" 不是有效文件`);
      return "";
    }
    if (stat.size > MAX_CSS_FILE_BYTES) {
      context.warnings.push(`${where}: @import "${reference}" 超过单文件 2MB 限制，已跳过`);
      return "";
    }

    const inlined = foldStylesheet(target, { ...context, chain: [...context.chain, target] });
    const trimmedCondition = String(condition || "").trim();
    const isMedia = trimmedCondition.length > 0 && !/^(?:layer|supports)\b/i.test(trimmedCondition);
    const body = `/* ${where} -> ${reference} */\n${inlined}`;
    return isMedia ? `@media ${trimmedCondition} {\n${body}\n}` : body;
  });

  const postImportComments = commentRanges(withImports);
  return withImports.replace(URL_REFERENCE_RE, (whole, _quote, reference, offset) => {
    if (insideRanges(postImportComments, offset)) return whole;
    const trimmed = String(reference || "").trim();
    if (!trimmed) return whole;
    if (/^(?:data:|#)/i.test(trimmed)) return whole;
    if (EXTERNAL_OR_ROOT_RE.test(trimmed)) {
      context.warnings.push(`${where}: 外部资源 url(${trimmed}) 已置空（严格离线安全策略）`);
      return 'url("")';
    }

    const target = resolveContainedLocal(context.rootResolved, context.rootReal, file, trimmed);
    if (!target) {
      context.warnings.push(`${where}: url(${trimmed}) 越界超出主题根目录，已置空`);
      return 'url("")';
    }
    let stat;
    try {
      stat = fs.statSync(target);
    } catch {
      context.warnings.push(`${where}: 未找到 url(${trimmed})`);
      return whole;
    }
    if (!stat.isFile()) return whole;

    const mime = MIME_TYPES[path.extname(target).toLowerCase()] || "application/octet-stream";
    const encoded = fs.readFileSync(target).toString("base64");
    return `url("data:${mime};base64,${encoded}")`;
  });
}

function bundleStylesheet(rootDir, entryFile) {
  const rootResolved = path.resolve(rootDir);
  const rootReal = fs.existsSync(rootResolved) ? fs.realpathSync(rootResolved) : rootResolved;
  const entryResolved = path.resolve(entryFile);
  if (!isInsideRoot(rootResolved, rootReal, entryResolved)) {
    throw new Error("主题入口文件越界超出主题根目录");
  }
  const warnings = [];
  const css = foldStylesheet(entryResolved, {
    rootResolved,
    rootReal,
    warnings,
    chain: [entryResolved],
  });
  return { css, warnings };
}

function bundleThemeFolder(folderPath) {
  const rootResolved = path.resolve(folderPath);
  if (!fs.existsSync(rootResolved) || !fs.statSync(rootResolved).isDirectory()) {
    throw new Error("主题文件夹不存在");
  }
  const rootReal = fs.realpathSync(rootResolved);
  const entryFile = findThemeEntry(rootResolved);
  if (!entryFile) {
    throw new Error(`文件夹中缺少 ${THEME_ENTRY_FILES.join(" 或 ")}`);
  }
  const size = folderBytes(rootResolved, rootReal);
  if (size > MAX_THEME_FOLDER_BYTES) {
    throw new Error(`主题文件夹体积 ${Math.round(size / 1024)} KB 超过 ${Math.round(MAX_THEME_FOLDER_BYTES / 1024)} KB 上限`);
  }
  const entryCss = fs.readFileSync(entryFile, "utf8");
  const { css, warnings } = bundleStylesheet(rootResolved, entryFile);
  return { css, entryCss, entryFile, sizeBytes: size, warnings };
}

function sanitizeSafeEntryName(rawName, fallback = "custom-theme") {
  const cleaned = String(rawName || "")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/\.+$/g, "")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

class CssThemeManager {
  constructor(options = {}) {
    this.builtinDir = options.builtinDir ? path.resolve(options.builtinDir) : null;
    this.userDir = options.userDir ? path.resolve(options.userDir) : null;
    this.onChange = typeof options.onChange === "function" ? options.onChange : null;
    this._watcher = null;
    this._debounceTimer = null;
    if (this.userDir) {
      fs.mkdirSync(this.userDir, { recursive: true });
    }
  }

  _inspectEntry({ id, builtin, kind, entryPath, containmentRoot, sizeBytes }) {
    try {
      let css = "";
      let entryCss = "";
      let warnings = [];
      let actualBytes = sizeBytes;
      if (kind === "folder") {
        const bundled = bundleThemeFolder(entryPath);
        css = bundled.css;
        entryCss = bundled.entryCss;
        warnings = bundled.warnings;
        actualBytes = bundled.sizeBytes;
      } else {
        const stat = fs.statSync(entryPath);
        actualBytes = stat.size;
        if (stat.size <= 0 || stat.size > MAX_CSS_FILE_BYTES) {
          throw new Error("CSS 文件大小需在 1B 到 2MB 之间");
        }
        entryCss = fs.readFileSync(entryPath, "utf8");
        const bundled = bundleStylesheet(containmentRoot || path.dirname(entryPath), entryPath);
        css = bundled.css;
        warnings = bundled.warnings;
      }
      const meta = parseThemeMetadata(entryCss);
      const fallbackName = path.basename(entryPath, ".css");
      return {
        id,
        builtin,
        kind,
        path: entryPath,
        name: meta.name || fallbackName,
        description: meta.description || "",
        author: meta.author || "",
        version: meta.version || "",
        source: meta.source || "",
        sizeBytes: actualBytes,
        valid: true,
        error: null,
        warnings,
        css,
      };
    } catch (err) {
      return {
        id,
        builtin,
        kind,
        path: entryPath,
        name: path.basename(entryPath, ".css"),
        description: "",
        author: "",
        version: "",
        source: "",
        sizeBytes: sizeBytes || 0,
        valid: false,
        error: err?.message || "主题读取失败",
        warnings: [],
        css: "",
      };
    }
  }

  _scanInternal() {
    const records = [];
    if (this.builtinDir && fs.existsSync(this.builtinDir)) {
      for (const ent of fs.readdirSync(this.builtinDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (!ent.isFile() || !ent.name.toLowerCase().endsWith(".css")) continue;
        const stem = path.basename(ent.name, ".css");
        records.push(
          this._inspectEntry({
            id: `builtin:${stem}`,
            builtin: true,
            kind: "file",
            entryPath: path.join(this.builtinDir, ent.name),
            containmentRoot: this.builtinDir,
          })
        );
      }
    }

    if (this.userDir && fs.existsSync(this.userDir)) {
      for (const ent of fs.readdirSync(this.userDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (ent.name.startsWith(".")) continue;
        const full = path.join(this.userDir, ent.name);
        if (ent.isFile() && ent.name.toLowerCase().endsWith(".css")) {
          records.push(
            this._inspectEntry({
              id: `user:${ent.name}`,
              builtin: false,
              kind: "file",
              entryPath: full,
              containmentRoot: this.userDir,
            })
          );
        } else if (ent.isDirectory()) {
          records.push(
            this._inspectEntry({
              id: `user:${ent.name}`,
              builtin: false,
              kind: "folder",
              entryPath: full,
              containmentRoot: full,
            })
          );
        }
      }
    }
    return records;
  }

  listThemes() {
    return this._scanInternal().map(({ css: _css, ...meta }) => meta);
  }

  compileActiveThemes(activeIds = []) {
    const ids = Array.isArray(activeIds) ? activeIds : [];
    if (!ids.length) {
      return { key: "none", css: "", hasRules: [], hasRewrittenCount: 0, activeCount: 0, warnings: [], errors: [] };
    }
    const byId = new Map(this._scanInternal().map((item) => [item.id, item]));
    const chunks = [];
    const warnings = [];
    const errors = [];
    let activeCount = 0;

    for (const id of ids) {
      const entry = byId.get(id);
      if (!entry) continue;
      if (!entry.valid) {
        errors.push(`${entry.name}: ${entry.error}`);
        continue;
      }
      if (entry.warnings.length) warnings.push(...entry.warnings);
      if (entry.css && entry.css.trim()) {
        chunks.push(`/* === Theme: ${entry.id} === */\n${entry.css}`);
        activeCount++;
      }
    }

    const rawCss = chunks.join("\n\n");
    const rewritten = rawCss ? rewriteHasCss(rawCss) : { css: "", hasRules: [], rewrittenCount: 0 };
    const css = rewritten.css;
    const key = css ? crypto.createHash("sha256").update(css).digest("hex").slice(0, 16) : "none";
    return {
      key,
      css,
      hasRules: rewritten.hasRules,
      hasRewrittenCount: rewritten.rewrittenCount,
      activeCount,
      warnings,
      errors,
    };
  }

  importThemeFile(srcFilePath) {
    if (!this.userDir) return { ok: false, error: "未配置用户主题目录" };
    if (typeof srcFilePath !== "string" || !srcFilePath.trim()) {
      return { ok: false, error: "无效主题路径" };
    }
    const abs = path.resolve(srcFilePath.trim());
    if (path.extname(abs).toLowerCase() !== ".css") {
      return { ok: false, error: "请选择 .css 主题文件" };
    }
    let stat;
    try {
      stat = fs.statSync(abs);
    } catch {
      return { ok: false, error: "主题文件不存在" };
    }
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_CSS_FILE_BYTES) {
      return { ok: false, error: "主题文件大小需在 1B 到 2MB 之间" };
    }

    fs.mkdirSync(this.userDir, { recursive: true });
    const stem = sanitizeSafeEntryName(path.basename(abs, ".css"), "custom-theme");
    let targetName = `${stem}.css`;
    let dest = path.join(this.userDir, targetName);
    let idx = 2;
    while (fs.existsSync(dest)) {
      if (dest.toLowerCase() === abs.toLowerCase()) break;
      targetName = `${stem}-${idx++}.css`;
      dest = path.join(this.userDir, targetName);
    }
    if (dest.toLowerCase() !== abs.toLowerCase()) {
      fs.copyFileSync(abs, dest);
    }
    const id = `user:${targetName}`;
    const info = this.listThemes().find((t) => t.id === id) || { id, name: stem, valid: true };
    return { ok: true, theme: info };
  }

  importThemeFolder(srcFolderPath) {
    if (!this.userDir) return { ok: false, error: "未配置用户主题目录" };
    if (typeof srcFolderPath !== "string" || !srcFolderPath.trim()) {
      return { ok: false, error: "无效文件夹路径" };
    }
    const abs = path.resolve(srcFolderPath.trim());
    let stat;
    try {
      stat = fs.statSync(abs);
    } catch {
      return { ok: false, error: "主题文件夹不存在" };
    }
    if (!stat.isDirectory()) return { ok: false, error: "目标路径不是文件夹" };
    if (!findThemeEntry(abs)) {
      return { ok: false, error: `主题文件夹必须包含 ${THEME_ENTRY_FILES.join(" 或 ")}` };
    }
    const realSrc = fs.realpathSync(abs);
    const totalBytes = folderBytes(abs, realSrc);
    if (totalBytes > MAX_THEME_FOLDER_BYTES) {
      return { ok: false, error: "主题文件夹体积超过 8MB 上限" };
    }

    fs.mkdirSync(this.userDir, { recursive: true });
    const baseName = sanitizeSafeEntryName(path.basename(abs), "theme-pack");
    let folderName = baseName;
    let destDir = path.join(this.userDir, folderName);
    let idx = 2;
    while (fs.existsSync(destDir)) {
      if (destDir.toLowerCase() === abs.toLowerCase()) break;
      folderName = `${baseName}-${idx++}`;
      destDir = path.join(this.userDir, folderName);
    }

    if (destDir.toLowerCase() !== abs.toLowerCase()) {
      const copySafeDir = (srcDir, outDir) => {
        fs.mkdirSync(outDir, { recursive: true });
        for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
          if (ent.name === ".git" || ent.name === "node_modules") continue;
          const srcChild = path.join(srcDir, ent.name);
          const outChild = path.join(outDir, ent.name);
          if (ent.isSymbolicLink()) {
            try {
              const realChild = fs.realpathSync(srcChild);
              const rel = path.relative(realSrc, realChild);
              if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) continue;
            } catch {
              continue;
            }
          }
          const childStat = fs.statSync(srcChild);
          if (childStat.isDirectory()) copySafeDir(srcChild, outChild);
          else if (childStat.isFile()) fs.copyFileSync(srcChild, outChild);
        }
      };
      copySafeDir(abs, destDir);
    }

    const id = `user:${folderName}`;
    const info = this.listThemes().find((t) => t.id === id) || { id, name: folderName, valid: true };
    return { ok: true, theme: info };
  }

  removeUserTheme(id) {
    if (!this.userDir || typeof id !== "string" || !id.startsWith("user:")) {
      return { ok: false, error: "仅可移除用户导入的主题" };
    }
    const entryName = id.slice(5);
    if (!entryName || entryName.includes("/") || entryName.includes("\\") || entryName === "." || entryName === "..") {
      return { ok: false, error: "非法主题标识" };
    }
    const target = path.resolve(this.userDir, entryName);
    if (path.dirname(target) !== path.resolve(this.userDir)) {
      return { ok: false, error: "路径越界" };
    }
    if (!fs.existsSync(target)) {
      return { ok: false, error: "主题不存在" };
    }
    fs.rmSync(target, { recursive: true, force: true });
    return { ok: true };
  }

  startWatching() {
    if (!this.userDir || this._watcher) return;
    fs.mkdirSync(this.userDir, { recursive: true });
    const trigger = () => {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = setTimeout(() => {
        try {
          this.onChange?.();
        } catch {}
      }, 250);
      this._debounceTimer.unref?.();
    };
    try {
      this._watcher = fs.watch(this.userDir, { recursive: process.platform === "win32" }, trigger);
    } catch {
      try {
        this._watcher = fs.watch(this.userDir, trigger);
      } catch {
        this._watcher = null;
      }
    }
    this._watcher?.on?.("error", () => {});
  }

  stopWatching() {
    clearTimeout(this._debounceTimer);
    this._debounceTimer = null;
    try {
      this._watcher?.close?.();
    } catch {}
    this._watcher = null;
  }
}

module.exports = {
  CssThemeManager,
  THEME_ENTRY_FILES,
  MAX_CSS_FILE_BYTES,
  MAX_THEME_FOLDER_BYTES,
  parseThemeMetadata,
  bundleStylesheet,
  bundleThemeFolder,
};
