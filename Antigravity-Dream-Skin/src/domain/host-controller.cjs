const fs = require("node:fs");
const { discover, Cdp } = require("../../../shared/host.cjs");
const { installTheme } = require("../host/theme.cjs");
const { MAX_FALLBACK_BLOB_BYTES } = require("./theme-loader.cjs");

class HostController {
  constructor(loader, onStatus, options = {}) {
    this.owner = require("node:crypto").randomUUID();
    this.loader = loader;
    this.onStatus = onStatus;
    this.discover = options.discover || discover;
    this.createClient = options.createClient || ((url) => new Cdp(url));
    this.hint = options.hint || (() => null);
    this.onRotate = options.onRotate || null;
    this.mediaServer = options.mediaServer || null;
    this.rotationTickScaleMs = options.rotationTickScaleMs || 60000;
    this.client = null;
    this.settings = { enabled: false };
    this.status = { connected: false, applied: false, message: "等待连接 Antigravity" };
    this.signature = null;
    this.appliedWallpaperKey = null;
    this.rotationTimer = null;
    this.rotationConfigKey = null;
    this.lastVideoEndedSeq = 0;
    this.chunkedMediaKeys = new Set();
    this.revision = 0;
  }

  report(value) {
    this.status = { ...this.status, ...value };
    try {
      this.onStatus(this.status);
    } catch (error) {
      console.warn("皮肤状态通知失败：", error.message);
    }
  }

  tick() {
    if (this.stopping) return Promise.resolve();
    if (!this.inflight) {
      this.inflight = this.drain().finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  async drain() {
    let revision;
    do {
      revision = this.revision;
      await this.runTick(revision);
    } while (!this.stopping && revision !== this.revision);
  }

  async pushChunkedBlobFallback(filePath, mime, mediaKey) {
    if (!this.client || this.client.closed || !filePath || !fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_FALLBACK_BLOB_BYTES) return false;
    const chunkBytes = 3 * 1024 * 1024;
    await this.client.evaluate(`window.__agyDreamSkinV2?.beginChunk(${JSON.stringify(mediaKey)}, ${JSON.stringify(mime)})`);
    const fd = fs.openSync(filePath, "r");
    try {
      const buf = Buffer.alloc(Math.min(chunkBytes, stat.size));
      let offset = 0;
      while (offset < stat.size) {
        const toRead = Math.min(buf.length, stat.size - offset);
        const n = fs.readSync(fd, buf, 0, toRead, offset);
        if (!n) break;
        offset += n;
        const b64 = buf.subarray(0, n).toString("base64");
        await this.client.evaluate(`window.__agyDreamSkinV2?.pushChunk(${JSON.stringify(mediaKey)}, ${JSON.stringify(b64)})`);
      }
    } finally {
      fs.closeSync(fd);
    }
    const ok = await this.client.evaluate(`window.__agyDreamSkinV2?.commitChunk(${JSON.stringify(mediaKey)})`);
    if (ok) this.chunkedMediaKeys.add(mediaKey);
    return Boolean(ok);
  }

  async runTick(revision) {
    const settings = { ...this.settings };
    try {
      if (!this.client || this.client.closed) {
        const found = await this.discover();
        if (!found) {
          this.report({ connected: false, applied: false, message: this.hint() || "请先打开 Antigravity，检测到后自动连接" });
          return;
        }
        this.client = this.createClient(found.target.webSocketDebuggerUrl);
        this.signature = null;
        this.lastVideoEndedSeq = 0;
        this.chunkedMediaKeys.clear();
      }

      const current = await this.client.evaluate(
        "({ready:document.readyState,themed:!!window.__agyDreamSkinV2?.status().applied,owner:window.__agyDreamSkinV2?.owner,videoEndedSeq:window.__agyDreamSkinV2?.status().videoEndedSeq||0,mediaFallbackKey:window.__agyDreamSkinV2?.status().mediaFallbackKey||null,hostDark:!!window.__agyDreamSkinV2?.status().dark})"
      );
      if (revision !== this.revision || this.stopping) return;

      const hostModActive = Boolean(settings.enabled || settings.greetingsEnabled);
      if (!hostModActive) {
        if (current.themed && current.owner === this.owner) {
          await this.client.evaluate("window.__agyDreamSkinV2?.destroy()");
        }
        this.signature = null;
        this.appliedWallpaperKey = null;
        this.report({
          connected: true,
          applied: false,
          hostDark: current.hostDark,
          message:
            current.themed && current.owner !== this.owner
              ? "已连接 · 当前实例未启用，另一个改造实例正在运行"
              : "已连接 · 皮肤已关闭，宿主恢复原样",
        });
        return;
      }

      if (current.themed && current.owner !== this.owner) {
        this.report({ connected: true, applied: false, message: "已连接 · 皮肤由另一个运行实例管理" });
        return;
      }

      // If video reached natural end in mixed 'ended' carousel mode, advance immediately.
      if (
        current.themed &&
        current.owner === this.owner &&
        current.videoEndedSeq > this.lastVideoEndedSeq &&
        settings.enabled &&
        settings.rotationEnabled &&
        settings.carouselVideoAdvance !== "timer"
      ) {
        this.lastVideoEndedSeq = current.videoEndedSeq;
        if (typeof this.loader.nextWallpaper === "function") {
          const next = this.loader.nextWallpaper(this.settings, 1);
          if (next && next !== this.settings.activeWallpaper) {
            this.settings = { ...this.settings, activeWallpaper: next };
            try {
              this.onRotate?.(next);
            } catch {}
            this.syncRotationTimer();
            this.revision++;
            return;
          }
        }
      }

      // Handle automatic CSP chunked-blob fallback if host blocked loopback HTTP media stream.
      if (
        current.themed &&
        current.owner === this.owner &&
        current.mediaFallbackKey &&
        !this.chunkedMediaKeys.has(current.mediaFallbackKey) &&
        typeof this.loader.resolveActive === "function"
      ) {
        const resolved = this.loader.resolveActive(settings, { includeDataUrl: false });
        if (resolved && resolved.file && current.mediaFallbackKey === `${resolved.id}|${resolved.mtimeMs}|${resolved.size}`) {
          await this.pushChunkedBlobFallback(resolved.file, resolved.mime, current.mediaFallbackKey);
        }
      }

      const signature = JSON.stringify(settings);
      const nextKey = typeof this.loader.activeKey === "function" ? this.loader.activeKey(settings) : "builtin";
      if (!current.themed || signature !== this.signature || nextKey !== this.appliedWallpaperKey) {
        const useParamsOnly =
          current.themed &&
          current.owner === this.owner &&
          this.appliedWallpaperKey === nextKey &&
          typeof this.loader.paramsPayload === "function";
        const base = useParamsOnly
          ? this.loader.paramsPayload(settings)
          : this.loader.payload(settings, { mediaServer: this.mediaServer });
        const payload = {
          ...base,
          wallpaperEnabled: Boolean(settings.enabled && settings.wallpaperEnabled !== false),
          uiColorCustomEnabled: Boolean(settings.enabled && settings.uiColorCustomEnabled),
          skinEnabled: Boolean(settings.enabled),
          owner: this.owner,
        };
        delete payload.mediaFile;
        delete payload.mediaSize;
        const result = await this.client.evaluate("(" + installTheme.toString() + ")(" + JSON.stringify(payload) + ")");
        this.signature = signature;
        this.appliedWallpaperKey = result.applied ? nextKey : null;
        this.syncRotationTimer();
        this.report({
          connected: true,
          ...result,
          hostDark: result.dark,
          message: result.applied ? "已应用到真实 Antigravity · 可随时关闭" : "宿主布局已变化，等待重新应用",
        });
      }
    } catch (error) {
      this.client?.close();
      this.client = null;
      this.signature = null;
      this.appliedWallpaperKey = null;
      this.report({ connected: false, applied: false, message: "暂未接入：" + error.message });
    }
  }

  syncRotationTimer() {
    const activeMedia =
      typeof this.loader.resolveActive === "function"
        ? (() => {
            try {
              return this.loader.resolveActive(this.settings, { includeDataUrl: false });
            } catch {
              return null;
            }
          })()
        : null;
    const waitVideoEnd =
      activeMedia &&
      activeMedia.mediaType === "video" &&
      this.settings.carouselVideoAdvance !== "timer" &&
      (typeof this.loader.validPoolCount !== "function" || this.loader.validPoolCount(this.settings) > 1);
    const enabled = Boolean(
      !this.stopping &&
        this.settings.enabled &&
        this.settings.wallpaperEnabled !== false &&
        this.settings.rotationEnabled &&
        !waitVideoEnd &&
        typeof this.loader.nextWallpaper === "function"
    );
    const mins = Math.max(1, Math.min(240, Number(this.settings.rotationIntervalMinutes || 15)));
    const nextConfigKey = enabled ? String(mins) : null;
    if (nextConfigKey === this.rotationConfigKey) return;
    clearInterval(this.rotationTimer);
    this.rotationTimer = null;
    this.rotationConfigKey = nextConfigKey;
    if (!enabled) return;
    this.rotationTimer = setInterval(() => {
      this.rotateOnce().catch(() => {});
    }, mins * this.rotationTickScaleMs);
    this.rotationTimer.unref?.();
  }

  async rotateOnce(direction = 1) {
    if (this.stopping || typeof this.loader.nextWallpaper !== "function") return false;
    const next = this.loader.nextWallpaper(this.settings, direction);
    if (!next || next === this.settings.activeWallpaper) return false;
    this.settings = { ...this.settings, activeWallpaper: next };
    try {
      this.onRotate?.(next);
    } catch {}
    this.syncRotationTimer();
    this.revision++;
    await this.tick();
    return true;
  }

  start(settings) {
    clearInterval(this.timer);
    this.stopping = false;
    this.update(settings);
    this.timer = setInterval(() => this.tick(), 2500);
  }

  update(settings) {
    this.settings = { ...settings };
    this.syncRotationTimer();
    this.revision++;
    return this.tick();
  }

  async stop() {
    this.stopping = true;
    clearInterval(this.timer);
    clearInterval(this.rotationTimer);
    this.rotationTimer = null;
    this.rotationConfigKey = null;
    try {
      await this.inflight;
    } catch {}
    try {
      if (this.client && !this.client.closed) {
        await this.client.evaluate(
          "window.__agyDreamSkinV2?.owner===" + JSON.stringify(this.owner) + " ? window.__agyDreamSkinV2.destroy() : null"
        );
      }
    } catch {}
    this.client?.close();
  }
}

module.exports = { HostController };
