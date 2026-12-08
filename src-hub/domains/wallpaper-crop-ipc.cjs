/**
 * Interactive wallpaper crop IPC & file validation helpers for Antigravity-Tools Hub.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const MAX_STATIC_IMAGE_BYTES = 50 * 1024 * 1024;
const MAX_MEDIA_BYTES = 500 * 1024 * 1024;
const STATIC_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/avif']);
const ALLOWED_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);
const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v']);

function isUncOrRemotePath(p) {
  const s = String(p || '').trim();
  return s.startsWith('\\\\') || s.startsWith('//');
}

function isAnimatedWebp(filePath, fsMod = fs) {
  let fd = null;
  try {
    fd = fsMod.openSync(filePath, 'r');
    const buf = Buffer.alloc(65536);
    const n = fsMod.readSync(fd, buf, 0, buf.length, 0);
    if (n < 20) return false;
    const slice = buf.subarray(0, n);
    if (slice.subarray(0, 4).toString('ascii') !== 'RIFF' || slice.subarray(8, 12).toString('ascii') !== 'WEBP') {
      return false;
    }
    let off = 12;
    while (off + 8 <= slice.length) {
      const tag = slice.subarray(off, off + 4).toString('ascii');
      const chunkLen = slice.readUInt32LE(off + 4);
      if (tag === 'ANIM') return true;
      if (tag === 'VP8X' && off + 9 <= slice.length && (slice[off + 8] & 0x02) !== 0) {
        return true;
      }
      const step = 8 + chunkLen + (chunkLen & 1);
      if (step <= 8) break;
      off += step;
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try { fsMod.closeSync(fd); } catch {}
    }
  }
}

function readHeader(absPath, len = 32, fsMod = fs) {
  let fd = null;
  try {
    fd = fsMod.openSync(absPath, 'r');
    const buf = Buffer.alloc(len);
    const n = fsMod.readSync(fd, buf, 0, len, 0);
    return buf.subarray(0, n);
  } finally {
    if (fd !== null) {
      try { fsMod.closeSync(fd); } catch {}
    }
  }
}

function inspectSingleFileForCrop(rawPath, {
  fsMod = fs,
  pathMod = path,
  pathToFileURLFn = pathToFileURL,
  detectMediaMime,
  includeCropDataUrl = false,
} = {}) {
  const cleaned = String(rawPath || '').trim().replace(/^["']+|["']+$/g, '');
  if (!cleaned || cleaned.includes('\0') || isUncOrRemotePath(cleaned) || !pathMod.isAbsolute(cleaned)) {
    return { ok: false, path: cleaned, isStaticImage: false, reason: 'invalid-path' };
  }
  try {
    if (!fsMod.existsSync(cleaned)) {
      return { ok: false, path: cleaned, isStaticImage: false, reason: 'not-found' };
    }
    const real = fsMod.realpathSync(cleaned);
    const st = fsMod.statSync(real);
    if (!st.isFile() || st.size <= 0 || st.size > MAX_MEDIA_BYTES) {
      return { ok: false, path: real, isStaticImage: false, reason: 'not-valid-file' };
    }
    const ext = pathMod.extname(real).toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.has(ext) && !ALLOWED_VIDEO_EXTS.has(ext)) {
      return { ok: false, path: real, isStaticImage: false, reason: 'unsupported-ext' };
    }
    const hdr = readHeader(real, 32, fsMod);
    const mime = typeof detectMediaMime === 'function' ? detectMediaMime(hdr) : null;
    if (!mime) {
      return { ok: false, path: real, isStaticImage: false, reason: 'unsupported-mime' };
    }
    const isVideo = mime.startsWith('video/');
    if (ALLOWED_VIDEO_EXTS.has(ext) && !isVideo) {
      return { ok: false, path: real, isStaticImage: false, reason: 'ext-mime-mismatch' };
    }
    if (!ALLOWED_VIDEO_EXTS.has(ext) && isVideo) {
      return { ok: false, path: real, isStaticImage: false, reason: 'ext-mime-mismatch' };
    }
    if (!isVideo && st.size > MAX_STATIC_IMAGE_BYTES) {
      return { ok: false, path: real, isStaticImage: false, reason: 'too-large' };
    }
    const anim = mime === 'image/gif' || (mime === 'image/webp' && isAnimatedWebp(real, fsMod));
    const isStaticImage = Boolean(STATIC_IMAGE_MIMES.has(mime) && !anim && st.size <= MAX_STATIC_IMAGE_BYTES);
    let cropDataUrl = '';
    if (includeCropDataUrl && isStaticImage) {
      cropDataUrl = `data:${mime};base64,${fsMod.readFileSync(real).toString('base64')}`;
    }
    return {
      ok: true,
      path: real,
      label: pathMod.basename(real),
      mime,
      mediaType: isVideo ? 'video' : 'image',
      isAnimated: anim,
      isStaticImage,
      previewUrl: isStaticImage ? pathToFileURLFn(real).href : '',
      ...(cropDataUrl ? { cropDataUrl } : {}),
    };
  } catch (err) {
    return { ok: false, path: cleaned, isStaticImage: false, reason: err?.message || 'inspect-failed' };
  }
}

function readImageForCropDataUrl(rawPath, {
  fsMod = fs,
  pathMod = path,
  detectMediaMime,
} = {}) {
  const cleaned = String(rawPath || '').trim().replace(/^["']+|["']+$/g, '');
  if (!cleaned || cleaned.includes('\0') || isUncOrRemotePath(cleaned) || !pathMod.isAbsolute(cleaned)) {
    return { ok: false, error: '无效的本地壁纸路径' };
  }
  try {
    if (!fsMod.existsSync(cleaned)) {
      return { ok: false, error: '壁纸文件不存在' };
    }
    const real = fsMod.realpathSync(cleaned);
    const st = fsMod.statSync(real);
    if (!st.isFile() || st.size <= 0 || st.size > MAX_STATIC_IMAGE_BYTES) {
      return { ok: false, error: '图片大小超出 1B ~ 50MB 限制' };
    }
    const hdr = readHeader(real, 32, fsMod);
    const mime = typeof detectMediaMime === 'function' ? detectMediaMime(hdr) : null;
    if (!mime || !STATIC_IMAGE_MIMES.has(mime)) {
      return { ok: false, error: '仅支持静态 PNG/JPG/WebP/AVIF 裁切' };
    }
    if (mime === 'image/webp' && isAnimatedWebp(real, fsMod)) {
      return { ok: false, error: '动态 WebP 自动保留原动画，不进行静态裁切' };
    }
    const buf = fsMod.readFileSync(real);
    return { ok: true, path: real, mime, dataUrl: `data:${mime};base64,${buf.toString('base64')}` };
  } catch (err) {
    return { ok: false, error: err?.message || '读取裁切图片失败' };
  }
}

function sanitizeCropStem(rawName, pathMod = path) {
  const parsed = pathMod.parse(String(rawName || 'wallpaper')).name;
  const cleaned = parsed
    .replace(/[\\/:*?"<>|\0\r\n]+/g, '_')
    .replace(/\.{2,}/g, '_')
    .trim()
    .replace(/^[._-]+|[._-]+$/g, '');
  return (cleaned || 'wallpaper').slice(0, 48);
}

function saveCroppedWallpaperBuffer({
  dataUrl,
  label = '',
  sourcePath = '',
  paths,
  fsMod = fs,
  pathMod = path,
  cryptoMod = crypto,
  detectImageMime,
}) {
  const raw = String(dataUrl || '').trim();
  if (!raw || raw.length > 72 * 1024 * 1024) {
    return { ok: false, error: '裁切图片数据为空或超出大小限制' };
  }
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if (!m) {
    return { ok: false, error: '不支持的裁切图片格式' };
  }
  const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (!buf.length || buf.length > MAX_STATIC_IMAGE_BYTES) {
    return { ok: false, error: '裁切图片大小超过 50MB 上限' };
  }
  const detected = typeof detectImageMime === 'function' ? detectImageMime(buf) : `image/${m[1].toLowerCase()}`;
  const extMap = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  const ext = extMap[detected];
  if (!ext) {
    return { ok: false, error: '图片文件头校验失败' };
  }
  const rootDir = paths?.rootDir ? pathMod.resolve(paths.rootDir) : '';
  if (!rootDir) {
    return { ok: false, error: '数据目录未就绪' };
  }
  const cropDir = pathMod.resolve(rootDir, 'cropped-wallpapers');
  fsMod.mkdirSync(cropDir, { recursive: true });
  const stem = sanitizeCropStem(label || (sourcePath ? pathMod.basename(sourcePath) : 'wallpaper'), pathMod);
  const hash8 = cryptoMod.createHash('sha256').update(buf).digest('hex').slice(0, 8);
  const outPath = pathMod.resolve(cropDir, `${stem}-crop-${hash8}.${ext}`);
  if (!outPath.startsWith(`${cropDir}${pathMod.sep}`)) {
    return { ok: false, error: '裁切路径越界被拒绝' };
  }
  fsMod.writeFileSync(outPath, buf);
  return { ok: true, outPath, mime: detected };
}

function registerWallpaperCropIpc({
  ipcMain,
  dialog,
  paths,
  fs: fsMod = fs,
  path: pathMod = path,
  crypto: cryptoMod = crypto,
  pathToFileURL: pathToFileURLFn = pathToFileURL,
  trustedHub,
  getHubWin,
  detectMediaMime,
  detectImageMime,
  addWallpapers,
  skinSettings,
  hostController,
  buildFullSnapshot,
}) {
  ipcMain.handle('tools:skin-pick-files-preview', async (e) => {
    if (!trustedHub(e)) return null;
    const out = await dialog.showOpenDialog(getHubWin?.() || undefined, {
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: '图片与视频壁纸', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'mp4', 'webm', 'mov', 'm4v'] },
        { name: '动态/静态图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'] },
        { name: '视频壁纸', extensions: ['mp4', 'webm', 'mov', 'm4v'] },
      ],
    });
    if (out.canceled || !out.filePaths?.length) {
      return { canceled: true, items: [] };
    }
    const items = out.filePaths.map((p) => inspectSingleFileForCrop(p, {
      fsMod,
      pathMod,
      pathToFileURLFn,
      detectMediaMime,
    }));
    return { canceled: false, items };
  });

  ipcMain.handle('tools:skin-inspect-wallpaper', async (e, rawPath) => {
    if (!trustedHub(e)) return null;
    return inspectSingleFileForCrop(rawPath, {
      fsMod,
      pathMod,
      pathToFileURLFn,
      detectMediaMime,
      includeCropDataUrl: true,
    });
  });

  ipcMain.handle('tools:skin-save-cropped-wallpaper', async (e, payload = {}) => {
    if (!trustedHub(e)) return null;
    const saved = saveCroppedWallpaperBuffer({
      dataUrl: payload?.dataUrl,
      label: payload?.label,
      sourcePath: payload?.sourcePath,
      paths,
      fsMod,
      pathMod,
      cryptoMod,
      detectImageMime,
    });
    if (!saved.ok) {
      return { ok: false, error: saved.error || '保存裁切壁纸失败' };
    }
    let res = await addWallpapers([saved.outPath]);
    const addedCount = res?.importResult?.added?.length || 0;
    if (addedCount > 0 && payload?.resetFraming !== false && skinSettings?.update) {
      const next = skinSettings.update({ zoom: 1, positionX: 50, positionY: 50 });
      try { await hostController?.update?.(next); } catch {}
      if (typeof buildFullSnapshot === 'function') {
        res = { ...buildFullSnapshot(), importResult: res.importResult };
      }
    }
    return {
      ...res,
      ok: addedCount > 0,
      croppedPath: saved.outPath,
      ...(addedCount > 0 ? {} : { error: '裁切壁纸未能导入列表' }),
    };
  });
}

module.exports = {
  isAnimatedWebp,
  readImageForCropDataUrl,
  inspectSingleFileForCrop,
  saveCroppedWallpaperBuffer,
  registerWallpaperCropIpc,
};
