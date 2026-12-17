const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { resolveFontConfig } = require("./font-catalog.cjs");
const { buildTranslationPayload } = require("./i18n-catalog.cjs");
const { CssThemeManager } = require("./css-themes.cjs");
const { createWidgetPackManager, sanitizeWidgetSlots, compileActiveWidgetCss } = require("./widget-store.cjs");
const { createThemePackManager } = require("./css-theme-store.cjs");
const { normalizeTurnNavigatorRenderer } = require("../host/widget-renderers.cjs");
const { readAccountProfile } = require("../../../shared/account-profile.cjs");
const { injectHeadHtml } = require("./media-server.cjs");
const {
  CATPPUCCIN_FLAVOR_IDS,
  CATPPUCCIN_ACCENT_IDS,
  WILLOW_COLOR_IDS,
  buildCompiledBetterGravityPresetsCss,
} = require("./bettergravity-presets.cjs");

const MAX_WALLPAPER_BYTES = 50 * 1024 * 1024;
const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
const MAX_FALLBACK_BLOB_BYTES = 150 * 1024 * 1024;
const INLINE_IMAGE_THRESHOLD_BYTES = 8 * 1024 * 1024;

const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"]);
const ALLOWED_VIDEO_EXTS = new Set([".mp4", ".webm", ".mov", ".m4v"]);
const ALLOWED_EXTS = new Set([...ALLOWED_IMAGE_EXTS, ...ALLOWED_VIDEO_EXTS]);

const MP4_BRANDS = new Set([
  "isom", "iso2", "iso3", "iso4", "iso5", "iso6",
  "mp41", "mp42", "avc1", "M4V ", "M4VH", "M4VP",
  "MSNV", "dash", "hvc1", "hev1", "av01", "mp71", "f4v ",
]);

function detectMediaMime(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return "image/png";
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buf.length >= 6 &&
    buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) && buf[5] === 0x61
  ) {
    return "image/gif";
  }
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return "image/webp";
  }
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return "video/webm";
  }
  if (buf.length >= 12 && buf.toString("ascii", 4, 8) === "ftyp") {
    const major = buf.toString("ascii", 8, 12);
    if (major === "avif" || major === "avis") return "image/avif";
    if (major === "qt  ") return "video/quicktime";
    if (MP4_BRANDS.has(major)) return "video/mp4";
    // Check compatible brands if major is generic
    for (let off = 16; off + 4 <= buf.length; off += 4) {
      const brand = buf.toString("ascii", off, off + 4);
      if (brand === "avif" || brand === "avis") return "image/avif";
      if (brand === "qt  ") return "video/quicktime";
      if (MP4_BRANDS.has(brand)) return "video/mp4";
    }
  }
  return null;
}

function detectImageMime(buf) {
  const mime = detectMediaMime(buf);
  return mime && mime.startsWith("image/") ? mime : null;
}

function readHeaderBytes(absPath, len = 32) {
  const fd = fs.openSync(absPath, "r");
  try {
    const buf = Buffer.alloc(len);
    const bytesRead = fs.readSync(fd, buf, 0, len, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
}

class DreamSkinThemeLoader {
  constructor(options = {}) {
    this.rootDir = options.rootDir || path.resolve(__dirname, "../..");
    this.suiteRoot = options.suiteRoot || path.resolve(this.rootDir, "..");
    this.cssThemeManager = options.cssThemeManager || new CssThemeManager({
      builtinDir: path.join(this.rootDir, "assets/css-themes"),
      userDir: options.themesDir || null,
    });
    this.widgetPackManager = options.widgetPackManager || createWidgetPackManager({
      widgetsDir: options.installedWidgetsDir || undefined,
      disableNetwork: true,
    });
    this.themePackManager = options.themePackManager || createThemePackManager({
      packsDir: options.installedThemesDir || undefined,
      disableNetwork: true,
    });
    this.wallpaperPackDir = path.join(this.rootDir, "assets/wallpapers/gemini-character-sheet-v1");
    this.priestessWallpaperDir = path.join(this.rootDir, "assets/wallpapers/priestess-v1");
    this.h5WallpapersDir = options.h5WallpapersDir
      ? path.resolve(options.h5WallpapersDir)
      : path.join(this.rootDir, "assets/wallpapers/h5-wallpapers");
    this.hakimiWallpapersDir = options.hakimiWallpapersDir
      ? path.resolve(options.hakimiWallpapersDir)
      : path.join(this.rootDir, "assets/hakimi-theme/wallpapers");
    this.homeDir = options.homeDir || null;
    this._cache = null;
    this._customCache = new Map();
    this._dataUrlCache = new Map();
    this._accountProfileCache = null;
    this._accountProfileAt = 0;
    try {
      this.manifest = JSON.parse(fs.readFileSync(path.join(this.wallpaperPackDir, "manifest.json"), "utf8"));
    } catch {
      this.manifest = null;
    }
  }

  verifyIntegrity() {
    if (!this.manifest) {
      try {
        this.manifest = JSON.parse(fs.readFileSync(path.join(this.wallpaperPackDir, "manifest.json"), "utf8"));
      } catch {
        this._cache = null;
        throw new Error("壁纸清单缺失或损坏，请恢复完整资源包");
      }
    }
    if (!this.manifest || typeof this.manifest.file !== "string") {
      this._cache = null;
      throw new Error("无效壁纸路径");
    }
    const p = path.resolve(this.wallpaperPackDir, this.manifest.file);
    if (!p.startsWith(this.wallpaperPackDir + path.sep) || path.extname(p) !== ".png") {
      this._cache = null;
      throw new Error("无效壁纸路径");
    }
    let stat;
    try {
      stat = fs.statSync(p);
    } catch {
      this._cache = null;
      throw new Error("壁纸图片无法读取，请恢复完整资源包");
    }
    if (
      this._cache &&
      this._cache.file === p &&
      this._cache.sha256 === this.manifest.sha256 &&
      this._cache.mtimeMs === stat.mtimeMs &&
      this._cache.size === stat.size
    ) {
      return { ...this.manifest, file: p, verified: true };
    }
    let b;
    try {
      b = fs.readFileSync(p);
    } catch {
      this._cache = null;
      throw new Error("壁纸图片无法读取，请恢复完整资源包");
    }
    const hash = crypto.createHash("sha256").update(b).digest("hex");
    if (hash !== this.manifest.sha256) {
      this._cache = null;
      throw new Error("壁纸校验失败，原文件可能被更改");
    }
    this._cache = {
      file: p,
      sha256: hash,
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      dataUrl: "data:image/png;base64," + b.toString("base64"),
    };
    return { ...this.manifest, file: p, verified: true };
  }

  inspectLocalMedia(filePath) {
    if (typeof filePath !== "string" || !filePath.trim()) {
      return { ok: false, path: String(filePath || ""), reason: "无效路径" };
    }
    const abs = path.resolve(filePath.trim());
    const ext = path.extname(abs).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return { ok: false, path: abs, reason: "仅支持 PNG/JPG/WEBP/GIF/AVIF 图片或 MP4/WEBM/MOV 视频" };
    }
    let stat;
    try {
      stat = fs.statSync(abs);
    } catch {
      return { ok: false, path: abs, reason: "文件不存在或无法访问" };
    }
    if (!stat.isFile()) return { ok: false, path: abs, reason: "不是有效文件" };

    const isVideoExt = ALLOWED_VIDEO_EXTS.has(ext);
    const maxBytes = isVideoExt ? MAX_VIDEO_BYTES : MAX_WALLPAPER_BYTES;
    if (stat.size <= 0 || stat.size > maxBytes) {
      return {
        ok: false,
        path: abs,
        reason: isVideoExt ? "视频大小需在 1B 到 500MB 之间" : "图片大小需在 1B 到 50MB 之间",
      };
    }

    const cached = this._customCache.get(abs);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
      this._customCache.delete(abs);
      this._customCache.set(abs, cached);
      return { ok: true, ...cached };
    }

    let head;
    try {
      head = readHeaderBytes(abs, 32);
    } catch {
      return { ok: false, path: abs, reason: "媒体文件读取失败" };
    }
    const mime = detectMediaMime(head);
    if (!mime) {
      return { ok: false, path: abs, reason: "文件头校验失败，非有效图片或视频" };
    }
    const mediaType = mime.startsWith("video/") ? "video" : "image";
    if (isVideoExt && mediaType !== "video") {
      return { ok: false, path: abs, reason: "视频文件头校验不匹配" };
    }
    if (!isVideoExt && mediaType !== "image") {
      return { ok: false, path: abs, reason: "图片文件头校验不匹配" };
    }

    let animWebp = false;
    if (mime === "image/webp") {
      try {
        const fd = fs.openSync(abs, "r");
        try {
          const wbuf = Buffer.alloc(65536);
          const wn = fs.readSync(fd, wbuf, 0, wbuf.length, 0);
          let off = 12;
          while (off + 8 <= wn) {
            const tag = wbuf.subarray(off, off + 4).toString("ascii");
            const clen = wbuf.readUInt32LE(off + 4);
            if (tag === "ANIM" || (tag === "VP8X" && off + 9 <= wn && (wbuf[off + 8] & 0x02) !== 0)) {
              animWebp = true;
              break;
            }
            const step = 8 + clen + (clen & 1);
            if (step <= 8) break;
            off += step;
          }
        } finally {
          fs.closeSync(fd);
        }
      } catch {}
    }

    const entry = {
      path: abs,
      mime,
      mediaType,
      isAnimated: mime === "image/gif" || mediaType === "video" || animWebp,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
    };
    if (this._customCache.size >= 64) {
      const oldest = this._customCache.keys().next().value;
      this._customCache.delete(oldest);
    }
    this._customCache.set(abs, entry);
    return { ok: true, ...entry };
  }

  inspectLocalImage(filePath) {
    return this.inspectLocalMedia(filePath);
  }

  readImageDataUrl(info) {
    const cacheKey = `${info.path}|${info.mtimeMs}|${info.size}`;
    const hit = this._dataUrlCache.get(cacheKey);
    if (hit) {
      this._dataUrlCache.delete(cacheKey);
      this._dataUrlCache.set(cacheKey, hit);
      return hit;
    }
    const dataUrl = `data:${info.mime};base64,${fs.readFileSync(info.path).toString("base64")}`;
    if (this._dataUrlCache.size >= 8) {
      const oldest = this._dataUrlCache.keys().next().value;
      this._dataUrlCache.delete(oldest);
    }
    this._dataUrlCache.set(cacheKey, dataUrl);
    return dataUrl;
  }

  resolveInputPaths(rawInput) {
    const items = Array.isArray(rawInput)
      ? rawInput
      : String(rawInput || "").split(/\r?\n|;/).map((s) => s.trim()).filter(Boolean);
    const added = [];
    const skipped = [];
    const seen = new Set();

    const pushValid = (filePath) => {
      const key = process.platform === "win32" ? filePath.toLowerCase() : filePath;
      if (seen.has(key)) return;
      const info = this.inspectLocalMedia(filePath);
      if (info.ok) {
        seen.add(key);
        added.push(info.path);
      } else {
        skipped.push({ path: info.path, reason: info.reason });
      }
    };

    for (const raw of items) {
      const cleaned = String(raw).trim().replace(/^["'](.*)["']$/, "$1").trim();
      if (!cleaned) continue;
      const abs = path.resolve(cleaned);
      let stat;
      try {
        stat = fs.statSync(abs);
      } catch {
        skipped.push({ path: abs, reason: "路径不存在" });
        continue;
      }
      if (stat.isDirectory()) {
        let entries = [];
        try {
          entries = fs.readdirSync(abs, { withFileTypes: true });
        } catch {
          skipped.push({ path: abs, reason: "目录无法读取" });
          continue;
        }
        for (const ent of entries.sort((a, b) => a.name.localeCompare(b.name))) {
          if (!ent.isFile()) continue;
          const full = path.join(abs, ent.name);
          if (ALLOWED_EXTS.has(path.extname(ent.name).toLowerCase())) pushValid(full);
        }
      } else {
        pushValid(abs);
      }
    }
    return { added, skipped };
  }

  hasBuiltinWallpaperFile(id) {
    if (id === "builtin") return true;
    if (id === "builtin:priestess") {
      try {
        const p = path.join(this.priestessWallpaperDir, "wallpaper.jpg");
        const st = fs.statSync(p);
        return st.isFile() && st.size > 0;
      } catch {
        return false;
      }
    }
    if (id === "hakimi-starlight-video" || id === "hakimi-starlight-still") {
      const f = id === "hakimi-starlight-video" ? "hakimi-starlight-bg.mp4" : "bg.jpg";
      try {
        const st = fs.statSync(path.join(this.hakimiWallpapersDir, f));
        return st.isFile() && st.size > 0;
      } catch {
        return false;
      }
    }
    return false;
  }

  listBuiltinWallpapers(defaultExists = true) {
    const out = [
      { id: "builtin", label: "内置默认壁纸（星梦设定集）", exists: Boolean(defaultExists), builtin: true, mediaType: "image", mime: "image/png" },
    ];
    if (this.hasBuiltinWallpaperFile("builtin:priestess")) {
      out.push({
        id: "builtin:priestess",
        label: "内置壁纸 · 普瑞赛斯（罗德岛观测）",
        exists: true,
        builtin: true,
        mediaType: "image",
        mime: "image/jpeg",
      });
    }
    return out;
  }

  getWallpaperPool(settings = {}) {
    const pool = [];
    if (settings.includeBuiltinInRotation !== false) {
      pool.push("builtin");
      if (this.hasBuiltinWallpaperFile("builtin:priestess")) pool.push("builtin:priestess");
    }
    if (Array.isArray(settings.customWallpapers)) {
      for (const item of settings.customWallpapers) {
        if (typeof item === "string" && item.trim()) pool.push(item);
      }
    }
    return pool.length ? pool : ["builtin"];
  }

  inspectH5Wallpaper(id, overrideDir = null) {
    const m = /^h5:([a-z0-9-]+)$/i.exec(String(id || "").trim());
    if (!m) return { ok: false };
    const slug = m[1].toLowerCase();
    const baseDir = overrideDir ? path.resolve(overrideDir) : this.h5WallpapersDir;
    let baseReal;
    try {
      baseReal = fs.realpathSync(baseDir);
    } catch {
      return { ok: false };
    }
    const indexPath = path.resolve(baseReal, slug, "index.html");
    if (!indexPath.startsWith(baseReal + path.sep)) return { ok: false };
    try {
      const realIndex = fs.realpathSync(indexPath);
      if (!realIndex.startsWith(baseReal + path.sep)) return { ok: false };
      const st = fs.statSync(realIndex);
      if (!st.isFile() || st.size <= 0) return { ok: false };
      const previewCand = path.resolve(baseReal, slug, "preview.webp");
      let previewFile = null;
      try {
        const realPrev = fs.realpathSync(previewCand);
        if (realPrev.startsWith(baseReal + path.sep) && fs.statSync(realPrev).isFile()) {
          previewFile = realPrev;
        }
      } catch {}
      return { ok: true, id: `h5:${slug}`, slug, file: realIndex, previewFile, mtimeMs: st.mtimeMs, size: st.size };
    } catch {
      return { ok: false };
    }
  }

  resolveActive(settings = {}, options = {}) {
    const includeDataUrl = options.includeDataUrl !== false;
    const pool = this.getWallpaperPool(settings);
    const requested =
      typeof settings.activeWallpaper === "string" && settings.activeWallpaper.trim()
        ? settings.activeWallpaper.trim()
        : "builtin";
    const order = [requested, ...pool.filter((item) => item !== requested)];
    if (!order.includes("builtin")) order.push("builtin");

    for (let i = 0; i < order.length; i++) {
      const id = order[i];
      if (id === "builtin") {
        const verified = this.verifyIntegrity();
        return {
          id: "builtin",
          name: verified.name || "Gemini Character Sheet",
          file: verified.file,
          mime: "image/png",
          mediaType: "image",
          isAnimated: false,
          mtimeMs: this._cache.mtimeMs,
          size: this._cache.size,
          dataUrl: this._cache.dataUrl,
          fallbackWarning: i > 0 ? "原选定本地媒体不可用，已回退内置默认壁纸" : null,
        };
      }
      if (id === "builtin:priestess") {
        const targetFile = path.join(this.priestessWallpaperDir, "wallpaper.jpg");
        try {
          const st = fs.statSync(targetFile);
          if (st.isFile() && st.size > 0) {
            let dataUrl = null;
            if (includeDataUrl && (!options.preferUrl || st.size <= INLINE_IMAGE_THRESHOLD_BYTES)) {
              const cached = this._dataUrlCache.get(targetFile);
              if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
                dataUrl = cached.dataUrl;
              } else {
                dataUrl = `data:image/jpeg;base64,${fs.readFileSync(targetFile).toString("base64")}`;
                this._dataUrlCache.set(targetFile, { mtimeMs: st.mtimeMs, size: st.size, dataUrl });
              }
            }
            return {
              id: "builtin:priestess",
              name: "普瑞赛斯 · 罗德岛观测",
              file: targetFile,
              mime: "image/jpeg",
              mediaType: "image",
              isAnimated: false,
              mtimeMs: st.mtimeMs,
              size: st.size,
              dataUrl,
              fallbackWarning: i > 0 ? "原选定本地媒体不可用，已回退内置普瑞赛斯壁纸" : null,
            };
          }
        } catch {}
        continue;
      }
      if (id === "hakimi-starlight-video" || id === "hakimi-starlight-still") {
        const isVid = id === "hakimi-starlight-video";
        const targetFile = path.join(this.hakimiWallpapersDir, isVid ? "hakimi-starlight-bg.mp4" : "bg.jpg");
        try {
          const st = fs.statSync(targetFile);
          if (st.isFile() && st.size > 0) {
            return {
              id,
              name: isVid ? "哈基米星海动态壁纸" : "哈基米星海静图",
              file: targetFile,
              mime: isVid ? "video/mp4" : "image/jpeg",
              mediaType: isVid ? "video" : "image",
              isAnimated: isVid,
              mtimeMs: st.mtimeMs,
              size: st.size,
              dataUrl: !isVid && includeDataUrl && (!options.preferUrl || st.size <= INLINE_IMAGE_THRESHOLD_BYTES)
                ? `data:image/jpeg;base64,${fs.readFileSync(targetFile).toString("base64")}`
                : null,
              fallbackWarning: i > 0 ? "原选定本地媒体不可用，已回退内置哈基米壁纸" : null,
            };
          }
        } catch {}
        continue;
      }
      if (/^h5:/i.test(id)) {
        const h5 = this.inspectH5Wallpaper(id, options.h5WallpapersDir || null);
        if (h5.ok) {
          return {
            id: h5.id,
            slug: h5.slug,
            name: h5.slug,
            file: h5.file,
            previewFile: h5.previewFile,
            mime: "text/html",
            mediaType: "html",
            isAnimated: true,
            mtimeMs: h5.mtimeMs,
            size: h5.size,
            dataUrl: null,
            fallbackWarning: i > 0 ? "原选定 H5 壁纸不可用，已自动切换下一项有效壁纸" : null,
          };
        }
        continue;
      }
      const info = this.inspectLocalMedia(id);
      if (info.ok) {
        const shouldInline =
          includeDataUrl &&
          info.mediaType === "image" &&
          (!options.preferUrl || info.size <= INLINE_IMAGE_THRESHOLD_BYTES);
        return {
          id: info.path,
          name: path.basename(info.path),
          file: info.path,
          mime: info.mime,
          mediaType: info.mediaType,
          isAnimated: info.isAnimated,
          mtimeMs: info.mtimeMs,
          size: info.size,
          dataUrl: shouldInline ? this.readImageDataUrl(info) : null,
          fallbackWarning: i > 0 ? "原选定本地媒体不可用，已自动切换下一项有效壁纸" : null,
        };
      }
    }

    const verified = this.verifyIntegrity();
    return {
      id: "builtin",
      name: verified.name || "Gemini Character Sheet",
      file: verified.file,
      mime: "image/png",
      mediaType: "image",
      isAnimated: false,
      mtimeMs: this._cache.mtimeMs,
      size: this._cache.size,
      dataUrl: this._cache.dataUrl,
      fallbackWarning: null,
    };
  }

  activeKey(settings = {}) {
    const resolved = this.resolveActive(settings, { includeDataUrl: false });
    return `${resolved.id}|${resolved.mtimeMs}|${resolved.size}`;
  }

  validPoolCount(settings = {}) {
    return this.getWallpaperPool(settings).filter((id) => this.hasBuiltinWallpaperFile(id) || this.inspectLocalMedia(id).ok).length;
  }

  nextWallpaper(settings = {}, direction = 1, rng = Math.random) {
    const candidates = this.getWallpaperPool(settings).filter(
      (id) => this.hasBuiltinWallpaperFile(id) || this.inspectLocalMedia(id).ok
    );
    if (!candidates.length) return "builtin";
    if (candidates.length === 1) return candidates[0];
    const current = settings.activeWallpaper || candidates[0];
    if (settings.rotationOrder === "random") {
      const others = candidates.filter((id) => id !== current);
      return others[Math.floor(rng() * others.length)] || candidates[0];
    }
    const idx = candidates.indexOf(current);
    if (idx < 0) return candidates[0];
    return candidates[(idx + (direction >= 0 ? 1 : -1) + candidates.length) % candidates.length];
  }

  fontInfo(settings = {}) {
    return resolveFontConfig(settings, { suiteRoot: this.suiteRoot });
  }

  translationKey(settings = {}) {
    const lang = settings && settings.translationLang ? settings.translationLang : "off";
    if (!settings || !settings.translationEnabled || lang === "off") return "off";
    const glossaryHash = crypto
      .createHash("sha256")
      .update(String(settings.translationCustomGlossary || ""))
      .digest("hex")
      .slice(0, 12);
    return `${lang}|${glossaryHash}`;
  }

  cssThemesKey(settings = {}) {
    const active = Array.isArray(settings.activeCssThemes) ? settings.activeCssThemes : [];
    const compiled = active.length && this.cssThemeManager
      ? this.cssThemeManager.compileActiveThemes(active)
      : { key: "none" };
    const slots = sanitizeWidgetSlots(settings.widgetSlots);
    const hasWidget = Object.values(slots).some((v) => v && v !== "native");
    const themePackId = typeof settings.activeThemePackId === "string" ? settings.activeThemePackId.trim() : "";
    if (!hasWidget && !themePackId && (!compiled.key || compiled.key === "none")) return "none";
    const wKey = crypto.createHash("sha256").update(JSON.stringify({ slots, themePackId })).digest("hex").slice(0, 12);
    return `${compiled.key || "none"}|w:${wKey}`;
  }

  paramsPayload(settings = {}, options = {}) {
    const resolved = this.resolveActive(settings, { includeDataUrl: false });
    const multiInPool = this.validPoolCount(settings) > 1;
    const font = this.fontInfo(settings);
    const transKey = this.translationKey(settings);
    const activeCssThemes = Array.isArray(settings.activeCssThemes) ? [...settings.activeCssThemes] : [];
    const compiledThemes = activeCssThemes.length && this.cssThemeManager
      ? this.cssThemeManager.compileActiveThemes(activeCssThemes)
      : { key: "none", css: "" };
    const widgetSlots = sanitizeWidgetSlots(settings.widgetSlots);
    const hasNonNativeWidget = Object.values(widgetSlots).some((v) => v && v !== "native");
    const activeThemePackId = typeof settings.activeThemePackId === "string" ? settings.activeThemePackId.trim().toLowerCase() : "";
    const widgetCssKey = this.cssThemesKey(settings);
    let fallbackUser = "";
    try {
      const explicitHome = options.homeDir || this.homeDir;
      let profile = null;
      if (explicitHome) {
        profile = readAccountProfile({ homeDir: explicitHome });
      } else {
        const now = Date.now();
        if (!this._accountProfileAt || (now - this._accountProfileAt) >= 60_000) {
          this._accountProfileCache = readAccountProfile();
          this._accountProfileAt = now;
        }
        profile = this._accountProfileCache;
      }
      if (profile && (profile.firstName || profile.fullName)) {
        fallbackUser = profile.firstName || profile.fullName;
      }
    } catch {}
    if (!fallbackUser) {
      try {
        fallbackUser = os.userInfo().username || "";
      } catch {}
    }
    const catppuccinFlavor = CATPPUCCIN_FLAVOR_IDS.includes(settings.catppuccinFlavor) ? settings.catppuccinFlavor : "mocha";
    const catppuccinAccent = CATPPUCCIN_ACCENT_IDS.includes(settings.catppuccinAccent) ? settings.catppuccinAccent : "peach";
    const willowWorkspaceColor = WILLOW_COLOR_IDS.includes(settings.willowWorkspaceColor) ? settings.willowWorkspaceColor : "blue";
    const compiledPresetsCss = buildCompiledBetterGravityPresetsCss({
      catppuccinAccentEnabled: Boolean(settings.catppuccinAccentEnabled),
      catppuccinFlavor,
      catppuccinAccent,
      willowColorEnabled: Boolean(settings.willowColorEnabled),
      willowWorkspaceColor,
      willowHomeGlowEnabled: Boolean(settings.willowHomeGlowEnabled),
    });
    const out = {
      version: 3,
      wallpaperEnabled: settings.wallpaperEnabled !== false,
      outputMode: settings.outputMode === "glass" ? "glass" : "transparent",
      positionX: Math.max(0, Math.min(100, settings.positionX ?? 50)),
      positionY: Math.max(0, Math.min(100, settings.positionY ?? 50)),
      zoom: Math.max(1, Math.min(2, settings.zoom ?? 1)),
      opacity: Math.max(0, Math.min(100, settings.opacity ?? 55)) / 100,
      fit: ["cover", "contain", "adaptive"].includes(settings.fit) ? settings.fit : "adaptive",
      scrim: Math.max(0, Math.min(60, settings.scrim ?? 12)) / 100,
      mediaType: resolved.mediaType,
      mime: resolved.mime,
      isAnimated: resolved.isAnimated,
      videoMuted: settings.videoMuted !== false,
      videoVolume: Math.max(0, Math.min(100, settings.videoVolume ?? 40)) / 100,
      videoPauseWhenHidden: settings.videoPauseWhenHidden !== false,
      wallpaperAtmosphere: ["off", "starlight", "sakura", "snow", "mint"].includes(settings.wallpaperAtmosphere) ? settings.wallpaperAtmosphere : "off",
      videoLoop: !(
        Boolean(settings.rotationEnabled) &&
        settings.carouselVideoAdvance !== "timer" &&
        multiInPool &&
        resolved.mediaType === "video"
      ),
      uiColorCustomEnabled: Boolean(settings.uiColorCustomEnabled),
      uiPalettes: settings.uiPalettes || null,
      activeCssThemes,
      activeWorkspacePreset: String(settings.activeWorkspacePreset || ""),
      cssThemesKey: widgetCssKey,
      widgetSlots,
      activeThemePackId,
      performanceGuardEnabled: Boolean(settings.performanceGuardEnabled),
      hostScanMode: settings.hostScanMode === "full" ? "full" : "incremental",
      catppuccinAccentEnabled: Boolean(settings.catppuccinAccentEnabled),
      catppuccinFlavor,
      catppuccinAccent,
      willowColorEnabled: Boolean(settings.willowColorEnabled),
      willowWorkspaceColor,
      willowHomeGlowEnabled: Boolean(settings.willowHomeGlowEnabled),
      willowStreamRevealEnabled: Boolean(settings.willowStreamRevealEnabled),
      hiveHomeEmblemEnabled: Boolean(settings.hiveHomeEmblemEnabled),
      hiveNightLampEnabled: Boolean(settings.hiveNightLampEnabled),
      hiveCodeFoldEnabled: Boolean(settings.hiveCodeFoldEnabled),
      willowShortModelPillEnabled: Boolean(settings.willowShortModelPillEnabled),
      forkChatEnabled: Boolean(settings.forkChatEnabled),
      forkChatWorktreeDefault: Boolean(settings.forkChatWorktreeDefault),
      enhancedCompactEnabled: Boolean(settings.enhancedCompactEnabled),
      proStatuslineEnabled: Boolean(settings.proStatuslineEnabled),
      commandPaletteEnabled: Boolean(settings.commandPaletteEnabled),
      gitCheckpointAutoEnabled: Boolean(settings.gitCheckpointAutoEnabled),
      periodicTableModelPickerEnabled: Boolean(settings.periodicTableModelPickerEnabled),
      filePreviewEnabled: settings.filePreviewEnabled !== false,
      replyStickersEnabled: Boolean(settings.replyStickersEnabled),
      compiledPresetsCss,
      willowMaxWidthEnabled: Boolean(settings.willowMaxWidthEnabled),
      willowMaxWidthPx: Math.max(640, Math.min(1800, Math.round(Number(settings.willowMaxWidthPx || 920)))),
      willowTopAccentLine: Boolean(settings.willowTopAccentLine),
      willowSlimScrollbar: Boolean(settings.willowSlimScrollbar),
      timelineRailEnabled: Boolean(settings.timelineRailEnabled),
      turnNavigatorStyle: normalizeTurnNavigatorRenderer(widgetSlots["turn-navigator"]),
      composerQuickBtnEnabled: Boolean(settings.composerQuickBtnEnabled),
      welcomeCardsEnabled: Boolean(settings.welcomeCardsEnabled),
      shaderEnabled: Boolean(settings.shaderEnabled),
      shaderComboParticles: settings.shaderComboParticles !== false,
      shaderAtFieldAlert: settings.shaderAtFieldAlert !== false,
      shaderBlackHoleCompact: settings.shaderBlackHoleCompact !== false,
      shaderEdgeVignette: settings.shaderEdgeVignette !== false,
      shaderAlertLevel: ["warn", "critical"].includes(settings.shaderAlertLevel) ? settings.shaderAlertLevel : "normal",
      composerGlowEnabled: Boolean(settings.composerGlowEnabled),
      composerGlowStyle: ["google", "gemini", "prism"].includes(settings.composerGlowStyle) ? settings.composerGlowStyle : "google",
      composerGlowIntensity: Math.max(20, Math.min(100, Math.round(Number(settings.composerGlowIntensity ?? 70)))),
      composerDragEnabled: settings.composerDragEnabled !== false,
      composerOffsetY: Math.round(Math.max(0, Math.min(1200, Number(settings.composerOffsetY) || 0))),
      greetingsEnabled: Boolean(settings.greetingsEnabled),
      greetingsOrder: settings.greetingsOrder === "sequential" ? "sequential" : "random",
      greetingsList: Array.isArray(settings.greetingsList) ? settings.greetingsList : [],
      fallbackUser,
      fontEnabled: Boolean(settings.fontEnabled),
      fontKey: font.fontKey,
      fontFamilyCss: font.fontFamilyCss,
      codeFontCss: font.codeFontCss,
      fontScale: font.fontScale,
      fontApplyToCode: Boolean(settings.fontApplyToCode),
      fontFaceFamily: font.fontFaceFamily,
      translationEnabled: transKey !== "off",
      translationLang: transKey !== "off" ? settings.translationLang : "off",
      translationTranslateAttrs: settings.translationTranslateAttrs !== false,
      translationKey: transKey,
      hiveCompanion: {
        roleMode: ["auto", "neon", "hydrogen", "carbon", "claude", "gpt"].includes(settings.hiveRoleMode) ? settings.hiveRoleMode : "auto",
        characterSkin: ["default", "crown", "pajama", "ultimate", "custom"].includes(settings.hiveCharacterSkin) ? settings.hiveCharacterSkin : "default",
        customSkinDir: typeof settings.hiveCustomSkinDir === "string" ? settings.hiveCustomSkinDir : "",
        dockSide: settings.hiveDockSide === "right" ? "right" : "left",
        dockLocked: Boolean(settings.hiveDockLocked),
        dockPosition: settings.hiveDockPosition || null,
        voiceVolume: Math.max(0, Math.min(100, Math.round(Number(settings.hiveVoiceVolume ?? 75)))),
        voiceMuted: Boolean(settings.hiveVoiceMuted),
        sfxMuted: Boolean(settings.hiveSfxMuted),
        easterEggsEnabled: settings.hiveEasterEggsEnabled !== false,
        unlockedEggs: Array.isArray(settings.hiveUnlockedEggs) ? settings.hiveUnlockedEggs : [],
        autoAvoidCatOverlap: settings.hiveAutoAvoidCatOverlap !== false,
        performanceGuardEnabled: Boolean(settings.performanceGuardEnabled),
        widgetSlots,
      },
      communityThemeId: (() => {
        const raw = String(settings.communityThemeId || "").trim().toLowerCase();
        const mapped = raw === "everforest" ? "kanagawa" : raw;
        return ["off", "google", "nebula", "kanagawa", "bauhaus", "claude", "edgerunners"].includes(mapped) ? mapped : "off";
      })(),
      hakimiThemePreset: ["off", "crystal", "velvet", "aurora"].includes(String(settings.hakimiThemePreset || "").trim().toLowerCase())
        ? String(settings.hakimiThemePreset).trim().toLowerCase()
        : "off",
      hakimiTheme: {
        preset: ["off", "crystal", "velvet", "aurora"].includes(String(settings.hakimiThemePreset || "").trim().toLowerCase())
          ? String(settings.hakimiThemePreset).trim().toLowerCase()
          : "off",
        textureEnabled: settings.hakimiTextureEnabled !== false,
        specularEnabled: settings.hakimiSpecularEnabled !== false,
        veilEnabled: Boolean(settings.hakimiVeilEnabled),
        veilMode: ["default", "twinstar", "zerog", "konami", "midnight", "gold", "matrix", "alert", "sunset", "deepsea", "ojou"].includes(
          String(settings.hakimiVeilMode || "").trim().toLowerCase()
        )
          ? String(settings.hakimiVeilMode).trim().toLowerCase()
          : "default",
        bgDim: Number.isFinite(Number(settings.hakimiBgDim))
          ? Math.round(Math.max(0, Math.min(0.85, Number(settings.hakimiBgDim))) * 100) / 100
          : 0.18,
        bgBlur: Number.isFinite(Number(settings.hakimiBgBlur))
          ? Math.round(Math.max(0, Math.min(40, Number(settings.hakimiBgBlur))))
          : 14,
        monolithEnabled: Boolean(settings.hakimiMonolithEnabled),
        snowfallEnabled: Boolean(settings.hakimiSnowfallEnabled),
        railCatEnabled: Boolean(settings.hakimiRailCatEnabled),
      },
      hiveEpoch3: (() => {
        const palDark = settings.uiPalettes?.dark || {};
        const palLight = settings.uiPalettes?.light || {};
        const hasZeroCardAlpha = (pal) =>
          Number(pal.workspaceVeilAlpha ?? 0) === 0 &&
          Number(pal.readingAlpha ?? 78) === 0 &&
          Number(pal.composerAlpha ?? 72) === 0;
        const zeroBlur = settings.outputMode !== "glass" && (hasZeroCardAlpha(palDark) || hasZeroCardAlpha(palLight));
        return {
          roleMode: ["auto", "neon", "hydrogen", "carbon", "claude", "gpt"].includes(settings.hiveRoleMode) ? settings.hiveRoleMode : "auto",
          privacyMode: Boolean(settings.hivePrivacyMode),
          lightCrystalMode: ["off", "liquid", "prism", "depth"].includes(settings.hiveLightCrystalMode) ? settings.hiveLightCrystalMode : "off",
          startupEnabled: Boolean(settings.hiveStartupEnabled),
          startupAudioEnabled: Boolean(settings.hiveStartupAudioEnabled),
          startupStyle: ["starlight-sketch", "quick-flash", "custom-video", "hakimi-live-coding"].includes(settings.hiveStartupStyle) ? settings.hiveStartupStyle : "starlight-sketch",
          startupVideoReady: Boolean(typeof settings.hiveStartupVideoPath === "string" && settings.hiveStartupVideoPath.trim()),
          voiceVolume: Math.max(0, Math.min(100, Math.round(Number(settings.hiveVoiceVolume ?? 75)))),
          voiceMuted: Boolean(settings.hiveVoiceMuted),
          sfxMuted: Boolean(settings.hiveSfxMuted),
          memeEnabled: Boolean(settings.hiveMemeEnabled),
          horizonOrbEnabled: Boolean(settings.horizonOrbEnabled),
          proStatuslineEnabled: Boolean(settings.proStatuslineEnabled),
          commandPaletteEnabled: Boolean(settings.commandPaletteEnabled),
          gitCheckpointAutoEnabled: Boolean(settings.gitCheckpointAutoEnabled),
          periodicTableModelPickerEnabled: Boolean(settings.periodicTableModelPickerEnabled),
          filePreviewEnabled: settings.filePreviewEnabled !== false,
          replyStickersEnabled: Boolean(settings.replyStickersEnabled),
          horizonOrbPalette: typeof settings.horizonOrbPalette === "string" && /^[a-z0-9-]{2,32}$/.test(settings.horizonOrbPalette.trim())
            ? settings.horizonOrbPalette.trim()
            : "default",
          horizonOrbAudioEnabled: settings.horizonOrbAudioEnabled !== false,
          horizonOrbByokEnabled: Boolean(settings.horizonOrbByokEnabled),
          horizonOrbByokVoice: ["Puck", "Charon", "Kore", "Fenrir", "Aoede"].includes(settings.horizonOrbByokVoice)
            ? settings.horizonOrbByokVoice
            : "Puck",
          performanceGuardEnabled: Boolean(settings.performanceGuardEnabled),
          zeroBlur,
          widgetSlots,
        };
      })(),
    };
    if (options.includeCssThemes === true && compiledThemes.key !== "none") {
      out.compiledCssThemes = compiledThemes.css;
      out.cssHasRules = Array.isArray(compiledThemes.hasRules) ? compiledThemes.hasRules : [];
    }
    if (options.includeCssThemes === true && (hasNonNativeWidget || activeThemePackId)) {
      const cssParts = [];
      if (activeThemePackId && this.themePackManager) {
        const packCss = this.themePackManager.compileThemePackCss(activeThemePackId);
        if (packCss) cssParts.push(packCss);
      }
      if (hasNonNativeWidget && this.widgetPackManager) {
        const activePacks = this.widgetPackManager.resolveActiveWidgetPacks(widgetSlots);
        const wDark = compileActiveWidgetCss(activePacks, "dark");
        if (wDark) cssParts.push(wDark);
      }
      if (cssParts.length > 0) {
        out.compiledWidgetCss = cssParts.join("\n");
      }
    }
    if (Array.isArray(options.promptCards)) {
      out.promptCards = options.promptCards.slice(0, 40).map((c) => ({
        id: String(c.id || ""),
        title: String(c.title || ""),
        category: String(c.category || ""),
        content: String(c.content || ""),
      }));
    }
    if (Array.isArray(options.forkTreeNodes)) {
      out.forkTreeNodes = options.forkTreeNodes.slice(0, 30);
    }
    if (options.includeTranslation === true && transKey !== "off") {
      const trans = buildTranslationPayload(settings.translationLang, settings.translationCustomGlossary || "");
      if (trans) {
        out.translationDict = trans.dict;
        out.translationPatterns = trans.patterns;
      }
    }
    return out;
  }

  payload(settings = {}, options = {}) {
    const mediaServer = options.mediaServer || null;
    const preferUrl = Boolean(mediaServer && mediaServer.port);
    const resolved = this.resolveActive(settings, { includeDataUrl: true, preferUrl });
    const base = this.paramsPayload(settings, options);
    const out = {
      ...base,
      mediaKey: `${resolved.id}|${resolved.mtimeMs}|${resolved.size}`,
      mediaType: resolved.mediaType,
      mime: resolved.mime,
      isAnimated: resolved.isAnimated,
    };
    if (resolved.mediaType === "html") {
      if (preferUrl && typeof mediaServer.h5IndexUrl === "function") {
        out.htmlUrl = mediaServer.h5IndexUrl(resolved.slug);
        if (resolved.previewFile && typeof mediaServer.h5PreviewUrl === "function") {
          out.posterUrl = mediaServer.h5PreviewUrl(resolved.slug);
        }
      } else if (resolved.file && resolved.size <= 16 * 1024 * 1024) {
        try {
          out.html = injectHeadHtml(fs.readFileSync(resolved.file, "utf8"));
        } catch {}
      }
      out.mediaFile = resolved.file;
      out.mediaSize = resolved.size;
    } else if (resolved.mediaType === "video") {
      if (preferUrl) {
        out.mediaUrl = mediaServer.urlFor(resolved.file, resolved.mime, `${resolved.mtimeMs}-${resolved.size}`);
      }
      out.mediaFile = resolved.file;
      out.mediaSize = resolved.size;
    } else {
      if (resolved.dataUrl) {
        out.image = resolved.dataUrl;
      }
      if (preferUrl && (!resolved.dataUrl || resolved.size > INLINE_IMAGE_THRESHOLD_BYTES)) {
        out.mediaUrl = mediaServer.urlFor(resolved.file, resolved.mime, `${resolved.mtimeMs}-${resolved.size}`);
      }
      if (resolved.id !== "builtin") {
        out.mediaFile = resolved.file;
        out.mediaSize = resolved.size;
      }
    }
    return out;
  }
}

module.exports = {
  DreamSkinThemeLoader,
  MAX_WALLPAPER_BYTES,
  MAX_VIDEO_BYTES,
  MAX_FALLBACK_BLOB_BYTES,
  ALLOWED_IMAGE_EXTS,
  ALLOWED_VIDEO_EXTS,
  ALLOWED_EXTS,
  detectMediaMime,
  detectImageMime,
};
