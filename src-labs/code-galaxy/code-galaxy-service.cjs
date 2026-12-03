/**
 * Universe 6: 0-Token Three.js 3D Code Galaxy Floating Sandbox & 15s Reel Exporter.
 * Strictly gated behind user confirmation; powered 100% by local static import/git analysis.
 */

const { BrowserWindow, screen, ipcMain, dialog, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { scanWorkspaceGraph } = require("../../shared/repo-graph-scanner.cjs");
const { GalaxyTimelineRecorder } = require("./galaxy-timeline.cjs");

function createCodeGalaxyService(options = {}) {
  let enabled = Boolean(options.enabled);
  let workspaceDir = options.workspaceDir || path.resolve(__dirname, "../..");
  const isConfirmed = typeof options.isConfirmed === "function" ? options.isConfirmed : () => true;
  const onStateChange = typeof options.onStateChange === "function" ? options.onStateChange : () => {};
  const onRequestClose = typeof options.onRequestClose === "function" ? options.onRequestClose : () => {};

  let win = null;
  let cachedGraph = null;
  let ipcRegistered = false;
  const timeline = new GalaxyTimelineRecorder();

  function trustedSender(e) {
    return Boolean(win && !win.isDestroyed() && e?.sender === win.webContents);
  }

  function refreshGraph() {
    cachedGraph = scanWorkspaceGraph(workspaceDir);
    return cachedGraph;
  }

  function getSnapshot() {
    if (!cachedGraph) refreshGraph();
    return {
      enabled,
      workspaceDir,
      tokenCost: 0,
      graph: cachedGraph,
      reelPlan: timeline.buildReelPlan(15000),
    };
  }

  function pushState() {
    if (win && !win.isDestroyed()) {
      win.webContents.send("galaxy:state", getSnapshot());
    }
  }

  function ensureIpc() {
    if (ipcRegistered) return;
    ipcRegistered = true;

    ipcMain.handle("galaxy:get", (e) => (trustedSender(e) ? getSnapshot() : null));
    ipcMain.handle("galaxy:rescan", (e) => {
      if (!trustedSender(e)) return null;
      refreshGraph();
      pushState();
      return getSnapshot();
    });
    ipcMain.handle("galaxy:pick-workspace", async (e) => {
      if (!trustedSender(e)) return null;
      const out = await dialog.showOpenDialog(win, { properties: ["openDirectory"] });
      if (!out.canceled && out.filePaths.length) {
        workspaceDir = out.filePaths[0];
        timeline.clear();
        refreshGraph();
        pushState();
      }
      return getSnapshot();
    });
    ipcMain.handle("galaxy:save-video", async (e, rawBytes, extHint = "webm") => {
      if (!trustedSender(e)) return { ok: false, error: "untrusted" };
      const buf = Buffer.from(rawBytes || []);
      if (!buf.length || buf.length > 120 * 1024 * 1024) {
        return { ok: false, error: "视频缓冲区无效或超出大小限制" };
      }
      const ext = extHint === "mp4" ? "mp4" : "webm";
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const defaultName = `antigravity-galaxy-${path.basename(workspaceDir)}-${stamp}.${ext}`;
      const saveRes = await dialog.showSaveDialog(win, {
        title: "保存 15 秒代码星系生长大片",
        defaultPath: defaultName,
        filters: [
          ext === "mp4"
            ? { name: "MP4 高清视频 (*.mp4)", extensions: ["mp4"] }
            : { name: "WebM 高清视频 (*.webm)", extensions: ["webm"] },
        ],
      });
      if (saveRes.canceled || !saveRes.filePath) {
        return { ok: false, canceled: true };
      }
      fs.writeFileSync(saveRes.filePath, buf);
      try { shell.showItemInFolder(saveRes.filePath); } catch {}
      return { ok: true, filePath: saveRes.filePath, bytes: buf.length };
    });
    ipcMain.handle("galaxy:close", (e) => {
      if (!trustedSender(e)) return false;
      setEnabled(false);
      onRequestClose();
      return true;
    });
  }

  function openWindow() {
    if (!isConfirmed()) return null;
    ensureIpc();
    if (win && !win.isDestroyed()) {
      win.showInactive();
      pushState();
      return win;
    }
    const wa = screen.getPrimaryDisplay().workArea;
    const width = Math.min(720, wa.width - 60);
    const height = Math.min(520, wa.height - 80);
    const x = Math.round(wa.x + wa.width - width - 28);
    const y = Math.round(wa.y + 52);

    win = new BrowserWindow({
      x,
      y,
      width,
      height,
      minWidth: 480,
      minHeight: 360,
      frame: false,
      transparent: true,
      resizable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      title: "Antigravity-tools · 3D 代码星系引力沙盘",
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    win.loadFile(path.join(__dirname, "index.html"));
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (ev) => ev.preventDefault());
    win.webContents.on("did-finish-load", () => pushState());
    win.on("closed", () => {
      win = null;
    });
    return win;
  }

  function destroyWindow() {
    if (win && !win.isDestroyed()) {
      try { win.destroy(); } catch {}
    }
    win = null;
  }

  function setEnabled(nextVal) {
    const want = Boolean(nextVal) && Boolean(isConfirmed());
    enabled = want;
    if (enabled) {
      refreshGraph();
      openWindow();
    } else {
      destroyWindow();
    }
    onStateChange({ enabled });
  }

  function setWorkspace(nextDir) {
    if (!nextDir || typeof nextDir !== "string") return;
    const resolved = path.resolve(nextDir);
    if (resolved === workspaceDir) return;
    workspaceDir = resolved;
    timeline.clear();
    if (enabled) {
      refreshGraph();
      pushState();
    }
  }

  function pushLiveEvent(ev = {}) {
    if (ev.relPath) {
      timeline.recordEvent({
        ts: ev.ts || Date.now(),
        kind: ev.kind,
        target: ev.relPath,
      });
    }
    if (!enabled || !win || win.isDestroyed()) return;
    win.webContents.send("galaxy:event", ev);
  }

  function stop() {
    destroyWindow();
  }

  return {
    setEnabled,
    setWorkspace,
    isEnabled: () => enabled,
    getWindow: () => win,
    getSnapshot,
    pushLiveEvent,
    stop,
  };
}

module.exports = { createCodeGalaxyService };
