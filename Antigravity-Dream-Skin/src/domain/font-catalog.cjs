const fs = require("node:fs");
const path = require("node:path");

const MAX_FONT_BYTES = 30 * 1024 * 1024;
const ALLOWED_FONT_EXTS = new Set([".ttf", ".otf", ".woff2", ".woff"]);

function detectFontMime(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
  if (
    (buf[0] === 0x00 && buf[1] === 0x01 && buf[2] === 0x00 && buf[3] === 0x00) ||
    (buf[0] === 0x74 && buf[1] === 0x72 && buf[2] === 0x75 && buf[3] === 0x65) // true
  ) {
    return { mime: "font/ttf", format: "truetype" };
  }
  if (buf[0] === 0x4f && buf[1] === 0x54 && buf[2] === 0x54 && buf[3] === 0x4f) {
    return { mime: "font/otf", format: "opentype" };
  }
  if (buf[0] === 0x77 && buf[1] === 0x4f && buf[2] === 0x46 && buf[3] === 0x46) {
    return { mime: "font/woff", format: "woff" };
  }
  if (buf[0] === 0x77 && buf[1] === 0x4f && buf[2] === 0x46 && buf[3] === 0x32) {
    return { mime: "font/woff2", format: "woff2" };
  }
  return null;
}

function readHeaderBytes(absPath, len = 16) {
  const fd = fs.openSync(absPath, "r");
  try {
    const buf = Buffer.alloc(len);
    const bytesRead = fs.readSync(fd, buf, 0, len, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
}

function inspectFontFile(filePath) {
  if (typeof filePath !== "string" || !filePath.trim()) {
    return { ok: false, path: String(filePath || ""), reason: "无效字体路径" };
  }
  const abs = path.resolve(filePath.trim());
  const ext = path.extname(abs).toLowerCase();
  if (!ALLOWED_FONT_EXTS.has(ext)) {
    return { ok: false, path: abs, reason: "仅支持 TTF / OTF / WOFF2 / WOFF 字体文件" };
  }
  let stat;
  try {
    stat = fs.statSync(abs);
  } catch {
    return { ok: false, path: abs, reason: "字体文件不存在或无法访问" };
  }
  if (!stat.isFile()) return { ok: false, path: abs, reason: "不是有效文件" };
  if (stat.size <= 0 || stat.size > MAX_FONT_BYTES) {
    return { ok: false, path: abs, reason: "字体文件大小需在 1B 到 30MB 之间" };
  }
  let head;
  try {
    head = readHeaderBytes(abs, 16);
  } catch {
    return { ok: false, path: abs, reason: "字体文件读取失败" };
  }
  const detected = detectFontMime(head);
  if (!detected) {
    return { ok: false, path: abs, reason: "字体文件头校验失败（非有效 TTF/OTF/WOFF2/WOFF）" };
  }
  return {
    ok: true,
    path: abs,
    ext,
    mime: detected.mime,
    format: detected.format,
    size: stat.size,
    mtimeMs: stat.mtimeMs,
  };
}

function sanitizeFontName(raw) {
  if (typeof raw !== "string") return "";
  // Allow Unicode letters (CJK, Hangul, Kana, Latin), digits, spaces, underscore, hyphen, dot.
  // Reject CSS injection chars like ; : { } ( ) " ' / \ < > !
  const cleaned = raw
    .replace(/[^\p{L}\p{N}\s_.-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 64);
  return cleaned;
}

const DEFAULT_FALLBACK_SANS =
  '"PingFang SC", "Microsoft YaHei UI", "Microsoft JhengHei UI", "Yu Gothic UI", "Malgun Gothic", "Segoe UI", system-ui, sans-serif';
const DEFAULT_FALLBACK_MONO =
  '"JetBrains Mono", "Cascadia Code", "Fira Code", Consolas, "Microsoft YaHei UI", monospace';

const FONT_PRESETS = {
  "lxgw-neoxihei": {
    id: "lxgw-neoxihei",
    label: "霞鹜新晰黑（内置 · 现代清透）",
    category: "内置开源字体",
    sample: "优雅清透 · Antigravity 2.0",
    bundledFile: "LXGWNeoXiHei.ttf",
    faceFamily: "AGY-LXGW-NeoXiHei",
    cssStack: '"AGY-LXGW-NeoXiHei", "LXGW Neo XiHei", "PingFang SC", "Microsoft YaHei UI", "Yu Gothic UI", "Malgun Gothic", sans-serif',
    codeStack: DEFAULT_FALLBACK_MONO,
  },
  "lxgw-marker": {
    id: "lxgw-marker",
    label: "霞鹜漫黑（内置 · 萌系手写）",
    category: "内置开源字体",
    sample: "圆润手账感 · 猫娘气泡绝配",
    bundledFile: "LXGWMarkerGothic-Regular.ttf",
    faceFamily: "AGY-LXGW-MarkerGothic",
    cssStack: '"AGY-LXGW-MarkerGothic", "LXGW Marker Gothic", "YouYuan", "Microsoft YaHei UI", sans-serif',
    codeStack: DEFAULT_FALLBACK_MONO,
  },
  "smiley-sans": {
    id: "smiley-sans",
    label: "得意黑（内置 · 潮酷几何）",
    category: "内置开源字体",
    sample: "锐利斜切 · 标题与卡片亮眼",
    bundledFile: "SmileySans-Oblique.ttf.woff2",
    faceFamily: "AGY-Smiley-Sans",
    cssStack: '"AGY-Smiley-Sans", "Smiley Sans", "Microsoft YaHei UI", "Yu Gothic UI", sans-serif',
    codeStack: DEFAULT_FALLBACK_MONO,
  },
  "jetbrains-mono": {
    id: "jetbrains-mono",
    label: "JetBrains Mono（内置 · 极客等宽）",
    category: "内置开源字体",
    sample: "const vibe = 'Antigravity'; // -> != ===",
    bundledFile: "JetBrainsMono-Regular.woff2",
    faceFamily: "AGY-JetBrains-Mono",
    cssStack: '"AGY-JetBrains-Mono", "JetBrains Mono", "Cascadia Code", "Microsoft YaHei UI", monospace',
    codeStack: '"AGY-JetBrains-Mono", "JetBrains Mono", "Cascadia Code", "Microsoft YaHei UI", monospace',
  },
  "wenkai-kaiti": {
    id: "wenkai-kaiti",
    label: "雅致楷韵（霞鹜文楷 / 华文楷体）",
    category: "系统美学字体",
    sample: "书卷人文气息 · 中日汉字温润",
    bundledFile: null,
    faceFamily: null,
    cssStack: '"LXGW WenKai", "LXGW WenKai Screen", "STKaiti", "KaiTi", "BiauKai", "UD Digi Kyokasho N-R", serif',
    codeStack: DEFAULT_FALLBACK_MONO,
  },
  "dengxian-clean": {
    id: "dengxian-clean",
    label: "清风等线（Segoe UI Variable / 等线）",
    category: "系统美学字体",
    sample: "原生高清屏极简耐看 · 等线纤细",
    bundledFile: null,
    faceFamily: null,
    cssStack: '"Segoe UI Variable", "DengXian", "PingFang SC", "Microsoft YaHei UI", "Yu Gothic UI", "Malgun Gothic", sans-serif',
    codeStack: DEFAULT_FALLBACK_MONO,
  },
  "rounded-soft": {
    id: "rounded-soft",
    label: "元气圆体（幼圆 / 思源柔黑）",
    category: "系统美学字体",
    sample: "柔和亲切圆角 · 日系轻量感",
    bundledFile: null,
    faceFamily: null,
    cssStack: '"Resource Han Rounded CN", "YouYuan", "STYuanti", "Hiragino Maru Gothic ProN", "Microsoft YaHei UI", sans-serif',
    codeStack: DEFAULT_FALLBACK_MONO,
  },
  "editorial-serif": {
    id: "editorial-serif",
    label: "书卷明朝（思源宋体 / 华文中宋）",
    category: "系统美学字体",
    sample: "杂志社论排版质感 · 长文护眼",
    bundledFile: null,
    faceFamily: null,
    cssStack: '"Source Han Serif SC", "Noto Serif SC", "STZhongsong", "STSong", "Yu Mincho", "Batang", Georgia, serif',
    codeStack: DEFAULT_FALLBACK_MONO,
  },
  "xingkai-brush": {
    id: "xingkai-brush",
    label: "飘逸行楷（华文行楷）",
    category: "系统美学字体",
    sample: "国风书法笔意 · 诗意工作台",
    bundledFile: null,
    faceFamily: null,
    cssStack: '"STXingkai", "Xingkai SC", "STKaiti", "KaiTi", cursive, serif',
    codeStack: DEFAULT_FALLBACK_MONO,
  },
  "cjk-universal": {
    id: "cjk-universal",
    label: "东亚多语优化（中日韩清晰无衬线）",
    category: "系统美学字体",
    sample: "简中 / 繁體 / 日本語 / 한국어",
    bundledFile: null,
    faceFamily: null,
    cssStack: '"BIZ UDPGothic", "Yu Gothic UI", "Malgun Gothic", "Microsoft JhengHei UI", "Microsoft YaHei UI", sans-serif',
    codeStack: DEFAULT_FALLBACK_MONO,
  },
};

const FONT_PRESET_IDS = Object.keys(FONT_PRESETS);

function listFontPresets(suiteRoot = path.resolve(__dirname, "../../..")) {
  return FONT_PRESET_IDS.map((id) => {
    const p = FONT_PRESETS[id];
    const bundledPath = p.bundledFile ? path.join(suiteRoot, "assets", "fonts", p.bundledFile) : null;
    const inspected = bundledPath ? inspectFontFile(bundledPath) : null;
    return {
      ...p,
      bundledPath: inspected && inspected.ok ? inspected.path : null,
      fontMime: inspected && inspected.ok ? inspected.mime : null,
      available: bundledPath ? Boolean(inspected && inspected.ok) : true,
    };
  });
}

function resolveFontConfig(settings = {}, options = {}) {
  const suiteRoot = options.suiteRoot || path.resolve(__dirname, "../../..");
  const enabled = Boolean(settings.fontEnabled);
  const presetId = typeof settings.fontPreset === "string" ? settings.fontPreset : "lxgw-neoxihei";
  const fontScale = Math.max(85, Math.min(125, Math.round(Number(settings.fontScale || 100))));
  const applyToCode = Boolean(settings.fontApplyToCode);

  if (presetId === "custom-file") {
    const info = inspectFontFile(settings.fontCustomFile || "");
    if (info.ok) {
      const family = "AGY-Custom-Font";
      const stack = `"${family}", ${DEFAULT_FALLBACK_SANS}`;
      return {
        enabled,
        presetId,
        fontKey: `file|${info.path}|${info.mtimeMs}|${info.size}`,
        fontFamilyCss: stack,
        codeFontCss: `${stack}, ${DEFAULT_FALLBACK_MONO}`,
        fontScale,
        applyToCode,
        fontFaceFamily: family,
        fontFile: info.path,
        fontMime: info.mime,
        label: path.basename(info.path),
        available: true,
        fallbackWarning: null,
      };
    }
    const fallback = FONT_PRESETS["lxgw-neoxihei"];
    const fallbackPath = path.join(suiteRoot, "assets", "fonts", fallback.bundledFile);
    const fbInfo = inspectFontFile(fallbackPath);
    return {
      enabled,
      presetId: fbInfo.ok ? fallback.id : "dengxian-clean",
      fontKey: fbInfo.ok ? `preset|${fallback.id}|${fbInfo.mtimeMs}|${fbInfo.size}` : "preset|dengxian-clean",
      fontFamilyCss: fbInfo.ok ? fallback.cssStack : FONT_PRESETS["dengxian-clean"].cssStack,
      codeFontCss: fbInfo.ok ? fallback.codeStack : DEFAULT_FALLBACK_MONO,
      fontScale,
      applyToCode,
      fontFaceFamily: fbInfo.ok ? fallback.faceFamily : null,
      fontFile: fbInfo.ok ? fbInfo.path : null,
      fontMime: fbInfo.ok ? fbInfo.mime : null,
      label: fbInfo.ok ? fallback.label : FONT_PRESETS["dengxian-clean"].label,
      available: false,
      fallbackWarning: info.reason || "自定义字体文件不可用，已回退内置字体",
    };
  }

  if (presetId === "custom-name") {
    const clean = sanitizeFontName(settings.fontCustomName || "");
    if (clean) {
      const quoted = JSON.stringify(clean);
      return {
        enabled,
        presetId,
        fontKey: `name|${clean}`,
        fontFamilyCss: `${quoted}, ${DEFAULT_FALLBACK_SANS}`,
        codeFontCss: `${quoted}, ${DEFAULT_FALLBACK_MONO}`,
        fontScale,
        applyToCode,
        fontFaceFamily: null,
        fontFile: null,
        fontMime: null,
        label: clean,
        available: true,
        fallbackWarning: null,
      };
    }
  }

  const preset = FONT_PRESETS[presetId] || FONT_PRESETS["lxgw-neoxihei"];
  if (preset.bundledFile) {
    const bundledPath = path.join(suiteRoot, "assets", "fonts", preset.bundledFile);
    const info = inspectFontFile(bundledPath);
    if (info.ok) {
      return {
        enabled,
        presetId: preset.id,
        fontKey: `preset|${preset.id}|${info.mtimeMs}|${info.size}`,
        fontFamilyCss: preset.cssStack,
        codeFontCss: preset.codeStack || DEFAULT_FALLBACK_MONO,
        fontScale,
        applyToCode,
        fontFaceFamily: preset.faceFamily,
        fontFile: info.path,
        fontMime: info.mime,
        label: preset.label,
        available: true,
        fallbackWarning: null,
      };
    }
    return {
      enabled,
      presetId: preset.id,
      fontKey: `preset|${preset.id}|system`,
      fontFamilyCss: preset.cssStack,
      codeFontCss: preset.codeStack || DEFAULT_FALLBACK_MONO,
      fontScale,
      applyToCode,
      fontFaceFamily: null,
      fontFile: null,
      fontMime: null,
      label: preset.label,
      available: false,
      fallbackWarning: `内置字体文件缺失：${preset.bundledFile}`,
    };
  }

  return {
    enabled,
    presetId: preset.id,
    fontKey: `preset|${preset.id}`,
    fontFamilyCss: preset.cssStack,
    codeFontCss: preset.codeStack || DEFAULT_FALLBACK_MONO,
    fontScale,
    applyToCode,
    fontFaceFamily: null,
    fontFile: null,
    fontMime: null,
    label: preset.label,
    available: true,
    fallbackWarning: null,
  };
}

module.exports = {
  FONT_PRESETS,
  FONT_PRESET_IDS,
  MAX_FONT_BYTES,
  ALLOWED_FONT_EXTS,
  detectFontMime,
  inspectFontFile,
  sanitizeFontName,
  listFontPresets,
  resolveFontConfig,
};
