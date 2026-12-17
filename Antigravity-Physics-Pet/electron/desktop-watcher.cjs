/**
 * Cross-platform desktop geometry, cursor, platform, carrier & click-through watcher.
 * - Windows: spawns native `.NET 4.0 x64` `PhysicsDesktopHost.exe` (falls back cleanly to Electron APIs).
 * - Linux: uses Electron `screen`, `powerMonitor`, and overlay viewport bounds.
 * - Issue #11 fix: converts physical/DIP bounds into exact overlay CSS coordinates using
 *   `effectiveScale = physicalSpan / viewportCssSpan` so Windows TextScaleFactor != 100% never clips the pet.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

/**
 * Compute Issue #11 effective scale from real physical span vs WebView viewport CSS span.
 * Falls back cleanly to DPR when viewport metrics haven't arrived yet.
 */
function computeEffectiveScale(physicalBounds, viewportMetrics, fallbackDpr = 1) {
  const safeDpr = Number.isFinite(fallbackDpr) && fallbackDpr > 0 ? fallbackDpr : 1;
  const physW = Math.max(1, Number(physicalBounds?.width || 0));
  const physH = Math.max(1, Number(physicalBounds?.height || 0));
  const cssW = Number(viewportMetrics?.cssWidth || 0);
  const cssH = Number(viewportMetrics?.cssHeight || 0);
  if (Number.isFinite(cssW) && cssW > 10 && Number.isFinite(cssH) && cssH > 10) {
    return {
      scaleX: physW / cssW,
      scaleY: physH / cssH,
    };
  }
  return { scaleX: safeDpr, scaleY: safeDpr };
}

/**
 * Remap a physical screen rectangle into overlay CSS coordinates relative to overlay physical origin.
 */
function physicalRectToCss(physRect, overlayOrigin, scale) {
  const ox = Number(overlayOrigin?.x || 0);
  const oy = Number(overlayOrigin?.y || 0);
  const sx = Number(scale?.scaleX || 1);
  const sy = Number(scale?.scaleY || 1);
  return {
    left: (physRect.left - ox) / sx,
    top: (physRect.top - oy) / sy,
    right: (physRect.right - ox) / sx,
    bottom: (physRect.bottom - oy) / sy,
    primary: Boolean(physRect.primary),
  };
}

function pointInHitRects(pt, rects) {
  if (!pt || !Array.isArray(rects) || rects.length === 0) return false;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (!Array.isArray(r) || r.length < 4) continue;
    if (pt.x >= r[0] && pt.x <= r[2] && pt.y >= r[1] && pt.y <= r[3]) return true;
  }
  return false;
}

class DesktopWatcher {
  constructor(options = {}) {
    this.electronScreen = options.screen || null;
    this.powerMonitor = options.powerMonitor || null;
    this.helperPath =
      options.helperPath || path.resolve(__dirname, '../native/PhysicsDesktopHost.exe');
    this.onScreens = options.onScreens || (() => {});
    this.onCursor = options.onCursor || (() => {});
    this.onHover = options.onHover || (() => {});
    this.onPlatforms = options.onPlatforms || (() => {});
    this.onCarrier = options.onCarrier || (() => {});
    this.onDnd = options.onDnd || (() => {});
    this.onInput = options.onInput || (() => {});
    this.onIgnoreMouseChange = options.onIgnoreMouseChange || (() => {});
    this.getOverlayBounds = options.getOverlayBounds || null;

    this.proc = null;
    this.stdoutBuf = '';
    this.started = false;
    this.disposed = false;
    this.restartCount = 0;
    this.restartTimer = null;
    this.fallbackTimer = null;

    this.geometryRevision = 1;
    this.overlayHwnd = 0;
    this.lastPhysScreens = [];
    this.unionPhysBounds = { x: 0, y: 0, width: 1920, height: 1080 };
    this.viewportMetrics = { cssWidth: 0, cssHeight: 0, dpr: 1 };
    this.lastCssOrigin = { x: 0, y: 0, scaleX: 1, scaleY: 1 };
    this.lastScreensMsg = null;
    this.lastScreensSig = '';
    this.lastCursorPhys = null;
    this.lastCursorCss = null;
    this.hitRects = [];
    this.hitRectRevision = 0;
    this.dragging = false;
    this.hovering = false;
    this.lastIgnoreMouse = null;
    this.idleMs = 0;
    this.pendingPidQueries = new Map();
    this.nextQueryId = 1;
  }

  start(overlayHwndBuffer = null) {
    if (this.started) return;
    this.started = true;
    this.disposed = false;
    if (overlayHwndBuffer) this.setOverlayWindowHandle(overlayHwndBuffer);

    const hasExe = process.platform === 'win32' && fs.existsSync(this.helperPath);
    if (hasExe) {
      this._spawnHelper();
    } else {
      this._startElectronFallback();
    }
  }

  stop() {
    this.started = false;
    this.disposed = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.fallbackTimer) {
      clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    for (const [, p] of this.pendingPidQueries) {
      clearTimeout(p.timer);
      p.resolve(0);
    }
    this.pendingPidQueries.clear();
    if (this.proc) {
      try {
        this._sendHelper({ cmd: 'quit' });
      } catch {}
      try {
        this.proc.kill();
      } catch {}
      this.proc = null;
    }
    this.lastScreensSig = '';
    this.lastCursorPhys = null;
    this.dragging = false;
    this.lastIgnoreMouse = null;
  }

  setOverlayWindowHandle(buf) {
    if (!buf || !Buffer.isBuffer(buf) || buf.length < 4) return;
    let hwnd = 0;
    try {
      hwnd = Number(buf.length >= 8 ? buf.readBigUInt64LE(0) : buf.readUInt32LE(0));
    } catch {
      hwnd = 0;
    }
    if (!Number.isFinite(hwnd) || hwnd <= 0) return;
    this.overlayHwnd = hwnd;
    this._sendHelper({ cmd: 'set_overlay_hwnd', hwnd });
  }

  setViewportMetrics(metrics = {}) {
    const cssWidth = Number(metrics.cssWidth || 0);
    const cssHeight = Number(metrics.cssHeight || 0);
    const dpr = Number(metrics.dpr || 1);
    const changed =
      Math.abs(cssWidth - this.viewportMetrics.cssWidth) > 0.5 ||
      Math.abs(cssHeight - this.viewportMetrics.cssHeight) > 0.5 ||
      Math.abs(dpr - this.viewportMetrics.dpr) > 0.01;
    this.viewportMetrics = {
      cssWidth: Number.isFinite(cssWidth) && cssWidth > 0 ? cssWidth : this.viewportMetrics.cssWidth,
      cssHeight: Number.isFinite(cssHeight) && cssHeight > 0 ? cssHeight : this.viewportMetrics.cssHeight,
      dpr: Number.isFinite(dpr) && dpr > 0 ? dpr : this.viewportMetrics.dpr,
    };
    if (changed && this.lastPhysScreens.length > 0) {
      this._publishScreens(this.lastPhysScreens);
    }
  }

  setHitRects(rects = [], revision = this.geometryRevision) {
    if (Number.isFinite(revision) && revision > 0 && revision !== this.geometryRevision) {
      return; // discard hit-rects calculated before latest screen/DPI geometry change
    }
    this.hitRects = Array.isArray(rects) ? rects : [];
    this.hitRectRevision = this.geometryRevision;
    this._syncHoverAndPassthrough();
  }

  setDragging(on) {
    this.dragging = Boolean(on);
    this._sendHelper({ cmd: 'set_dragging', dragging: this.dragging });
    this._syncHoverAndPassthrough();
  }

  invalidatePassthroughCache() {
    this.lastIgnoreMouse = null;
    this._syncHoverAndPassthrough();
  }

  setCarrier(id) {
    this._sendHelper({ cmd: 'set_carrier', id: id == null ? null : Number(id) });
  }

  getIdleMs() {
    if (!this.proc && this.powerMonitor && typeof this.powerMonitor.getSystemIdleTime === 'function') {
      try {
        return Math.max(0, Number(this.powerMonitor.getSystemIdleTime()) * 1000);
      } catch {}
    }
    return this.idleMs;
  }

  async findWindowForPids(pids = []) {
    if (!this.proc || !Array.isArray(pids) || !pids.length) return 0;
    const reqId = this.nextQueryId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingPidQueries.delete(reqId);
        resolve(0);
      }, 250);
      this.pendingPidQueries.set(reqId, { resolve, timer });
      this._sendHelper({ cmd: 'query_window_for_pids', reqId, pids });
    });
  }

  pushReadyState() {
    if (this.lastScreensMsg) {
      this.onScreens(this.lastScreensMsg);
    } else if (this.electronScreen) {
      this._emitScreensFromElectron();
    }
  }

  _sendHelper(obj) {
    if (!this.proc || !this.proc.stdin || this.proc.stdin.destroyed) return;
    try {
      this.proc.stdin.write(`${JSON.stringify(obj)}\n`);
    } catch {}
  }

  _spawnHelper() {
    if (this.disposed) return;
    try {
      this.proc = spawn(this.helperPath, ['--parent-pid', String(process.pid)], {
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
      });
    } catch {
      this.proc = null;
      this._startElectronFallback();
      return;
    }
    if (this.overlayHwnd > 0) {
      this._sendHelper({ cmd: 'set_overlay_hwnd', hwnd: this.overlayHwnd });
    }
    this.proc.stdout.on('data', (chunk) => {
      this.stdoutBuf += chunk.toString('utf8');
      if (this.stdoutBuf.length > 262144) {
        this.stdoutBuf = '';
        return;
      }
      let idx = this.stdoutBuf.indexOf('\n');
      while (idx >= 0) {
        const line = this.stdoutBuf.slice(0, idx).trim();
        this.stdoutBuf = this.stdoutBuf.slice(idx + 1);
        if (line) this._handleHelperLine(line);
        idx = this.stdoutBuf.indexOf('\n');
      }
    });
    this.proc.on('exit', () => {
      this.proc = null;
      if (this.disposed || !this.started) return;
      if (this.restartCount < 3) {
        const delay = 500 * Math.pow(2, this.restartCount);
        this.restartCount += 1;
        this.restartTimer = setTimeout(() => this._spawnHelper(), delay);
      } else {
        this._startElectronFallback();
      }
    });
  }

  _handleHelperLine(line) {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;
    this.restartCount = 0;

    if (msg.type === 'screens' && Array.isArray(msg.screens)) {
      this._publishScreens(msg.screens);
    } else if (msg.type === 'cursor') {
      const scale = this._currentScale();
      const ox = this.unionPhysBounds.x;
      const oy = this.unionPhysBounds.y;
      const px = Number(msg.x || 0);
      const py = Number(msg.y || 0);
      this.lastCursorPhys = { x: px, y: py };
      this.lastCursorCss = {
        x: (px - ox) / scale.scaleX,
        y: (py - oy) / scale.scaleY,
      };
      this.onCursor(this.lastCursorCss);
      this._syncHoverAndPassthrough();
    } else if (msg.type === 'platforms' && Array.isArray(msg.platforms)) {
      const scale = this._currentScale();
      const ox = this.unionPhysBounds.x;
      const oy = this.unionPhysBounds.y;
      this.onPlatforms(
        msg.platforms.map((p) => ({
          id: Number(p.id),
          x0: (Number(p.x0) - ox) / scale.scaleX,
          x1: (Number(p.x1) - ox) / scale.scaleX,
          y: (Number(p.y) - oy) / scale.scaleY,
        })),
      );
    } else if (msg.type === 'carrier') {
      const scale = this._currentScale();
      const ox = this.unionPhysBounds.x;
      const oy = this.unionPhysBounds.y;
      this.onCarrier({
        id: Number(msg.id),
        t: Number(msg.t || 0),
        left: (Number(msg.left || 0) - ox) / scale.scaleX,
        top: (Number(msg.top || 0) - oy) / scale.scaleY,
        right: (Number(msg.right || 0) - ox) / scale.scaleX,
        gone: Boolean(msg.gone),
      });
    } else if (msg.type === 'dnd') {
      this.onDnd(Boolean(msg.hidden), String(msg.reason || ''));
    } else if (msg.type === 'input') {
      if (!msg.zone) {
        this.onInput(null);
      } else {
        const scale = this._currentScale();
        this.onInput(physicalRectToCss(msg.zone, this.unionPhysBounds, scale));
      }
    } else if (msg.type === 'idle') {
      this.idleMs = Math.max(0, Number(msg.idleMs || 0));
    } else if (msg.type === 'pid_window') {
      const pending = this.pendingPidQueries.get(msg.reqId);
      if (pending) {
        clearTimeout(pending.timer);
        this.pendingPidQueries.delete(msg.reqId);
        pending.resolve(Number(msg.hwnd || 0));
      }
    }
  }

  _startElectronFallback() {
    if (this.fallbackTimer || this.disposed) return;
    this._emitScreensFromElectron();
    let prevCurKey = '';
    let tick = 0;
    this.fallbackTimer = setInterval(() => {
      if (!this.started || this.disposed) return;
      if (this.electronScreen) {
        try {
          const pt = this.electronScreen.getCursorScreenPoint();
          const b = this.unionPhysBounds;
          const scale = this._currentScale();
          const cx = (pt.x - b.x) / scale.scaleX;
          const cy = (pt.y - b.y) / scale.scaleY;
          const key = `${Math.round(cx)},${Math.round(cy)}`;
          if (key !== prevCurKey) {
            prevCurKey = key;
            this.lastCursorPhys = { x: pt.x, y: pt.y };
            this.lastCursorCss = { x: cx, y: cy };
            this.onCursor(this.lastCursorCss);
            this._syncHoverAndPassthrough();
          }
        } catch {}
        if (tick % 30 === 0) {
          this._emitScreensFromElectron();
        }
      }
      tick++;
    }, 16);
    this.fallbackTimer.unref?.();
  }

  _emitScreensFromElectron() {
    if (!this.electronScreen) return;
    try {
      const primary = this.electronScreen.getPrimaryDisplay();
      const displays = this.electronScreen.getAllDisplays();
      const phys = displays.map((d) => ({
        left: d.workArea.x,
        top: d.workArea.y,
        right: d.workArea.x + d.workArea.width,
        bottom: d.workArea.y + d.workArea.height,
        primary: d.id === primary.id,
      }));
      this._publishScreens(phys);
    } catch {}
  }

  _currentScale() {
    const dpr = this.viewportMetrics.dpr || 1;
    const overlaySize = this.getOverlayBounds ? this.getOverlayBounds() : null;
    // In native helper mode, `unionPhysBounds` is physical pixels and overlay `viewportMetrics`
    // is Chromium CSS pixels — `effectiveScale = physicalSpan / cssSpan` eliminates Issue #11 drift.
    const bounds = overlaySize
      ? { width: this.unionPhysBounds.width, height: this.unionPhysBounds.height }
      : this.unionPhysBounds;
    return computeEffectiveScale(bounds, this.viewportMetrics, dpr);
  }

  _publishScreens(physScreens) {
    if (!physScreens || !physScreens.length) return;
    this.lastPhysScreens = physScreens;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of physScreens) {
      if (s.left < minX) minX = s.left;
      if (s.top < minY) minY = s.top;
      if (s.right > maxX) maxX = s.right;
      if (s.bottom > maxY) maxY = s.bottom;
    }
    this.unionPhysBounds = {
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    };
    const scale = this._currentScale();
    const screens = physScreens.map((s) => physicalRectToCss(s, this.unionPhysBounds, scale));
    const sig = JSON.stringify({
      screens,
      ux: minX,
      uy: minY,
      uw: this.unionPhysBounds.width,
      uh: this.unionPhysBounds.height,
      sx: +scale.scaleX.toFixed(4),
      sy: +scale.scaleY.toFixed(4),
    });
    if (sig === this.lastScreensSig && this.lastScreensMsg) {
      return;
    }
    this.lastScreensSig = sig;
    const prev = this.lastCssOrigin;
    let remap = null;
    if (this.geometryRevision > 1 && (Math.abs(prev.scaleX - scale.scaleX) > 0.001 || Math.abs(prev.x - minX) > 0.5 || Math.abs(prev.y - minY) > 0.5)) {
      const k = prev.scaleX / scale.scaleX;
      remap = {
        k,
        dx: (prev.x - minX) / scale.scaleX,
        dy: (prev.y - minY) / scale.scaleY,
      };
    }
    this.geometryRevision += 1;
    this.lastCssOrigin = { x: minX, y: minY, scaleX: scale.scaleX, scaleY: scale.scaleY };
    if (this.lastCursorPhys) {
      this.lastCursorCss = {
        x: (this.lastCursorPhys.x - minX) / scale.scaleX,
        y: (this.lastCursorPhys.y - minY) / scale.scaleY,
      };
      this._syncHoverAndPassthrough();
    }
    this.lastScreensMsg = {
      screens,
      remap,
      revision: this.geometryRevision,
      physicalUnion: { ...this.unionPhysBounds },
    };
    this.onScreens(this.lastScreensMsg);
  }

  _syncHoverAndPassthrough() {
    const nextHover = pointInHitRects(this.lastCursorCss, this.hitRects);
    if (nextHover !== this.hovering) {
      this.hovering = nextHover;
      this.onHover(nextHover);
    }
    const shouldIgnore = !(nextHover || this.dragging);
    if (shouldIgnore !== this.lastIgnoreMouse) {
      this.lastIgnoreMouse = shouldIgnore;
      this.onIgnoreMouseChange(shouldIgnore);
    }
  }
}

module.exports = {
  DesktopWatcher,
  computeEffectiveScale,
  physicalRectToCss,
  pointInHitRects,
};
