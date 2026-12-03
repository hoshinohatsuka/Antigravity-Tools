/**
 * Universe 1: Cyber Pixel Office / RTS Starship Bridge Window Service.
 * Dual-mode transparent floating window:
 *   - Compact Starship Deck Bar (420x74)
 *   - Expanded Isometric 2.5D Pixel Office / RTS Map (860x560)
 */

const { BrowserWindow, screen, ipcMain, dialog } = require("electron");
const path = require("node:path");
const { scanWorkspaceGraph } = require("../../shared/repo-graph-scanner.cjs");
const { RTS_MISSIONS, buildRtsTacticalPrompt } = require("./rts-missions.cjs");

function createPixelRtsService(options = {}) {
  let enabled = Boolean(options.enabled);
  let expanded = Boolean(options.expanded);
  let workspaceDir = options.workspaceDir || path.resolve(__dirname, "../..");
  const onStateChange = typeof options.onStateChange === "function" ? options.onStateChange : () => {};
  const onDispatchPrompt = typeof options.onDispatchPrompt === "function" ? options.onDispatchPrompt : async () => ({ ok: false });
  const onRequestClose = typeof options.onRequestClose === "function" ? options.onRequestClose : () => {};

  let win = null;
  let cachedGraph = null;
  let ipcRegistered = false;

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
      expanded,
      workspaceDir,
      missions: RTS_MISSIONS,
      graph: cachedGraph,
    };
  }

  function computeBounds(isExpanded) {
    const wa = screen.getPrimaryDisplay().workArea;
    if (!isExpanded) {
      const width = 420;
      const height = 74;
      const x = Math.round(wa.x + (wa.width - width) / 2);
      const y = wa.y + 14;
      return { x, y, width, height };
    }
    const width = Math.min(860, wa.width - 40);
    const height = Math.min(560, wa.height - 60);
    const x = Math.round(wa.x + (wa.width - width) / 2);
    const y = Math.round(wa.y + (wa.height - height) / 2);
    return { x, y, width, height };
  }

  function pushState() {
    if (win && !win.isDestroyed()) {
      win.webContents.send("rts:state", getSnapshot());
    }
  }

  function ensureIpc() {
    if (ipcRegistered) return;
    ipcRegistered = true;

    ipcMain.handle("rts:get", (e) => (trustedSender(e) ? getSnapshot() : null));
    ipcMain.handle("rts:set-expanded", (e, nextExp) => {
      if (!trustedSender(e)) return null;
      setExpanded(Boolean(nextExp));
      return getSnapshot();
    });
    ipcMain.handle("rts:rescan", (e) => {
      if (!trustedSender(e)) return null;
      refreshGraph();
      pushState();
      return getSnapshot();
    });
    ipcMain.handle("rts:pick-workspace", async (e) => {
      if (!trustedSender(e)) return null;
      const out = await dialog.showOpenDialog(win, { properties: ["openDirectory"] });
      if (!out.canceled && out.filePaths.length) {
        workspaceDir = out.filePaths[0];
        refreshGraph();
        pushState();
      }
      return getSnapshot();
    });
    ipcMain.handle("rts:dispatch-mission", async (e, payload = {}) => {
      if (!trustedSender(e)) return null;
      const built = buildRtsTacticalPrompt({
        districtId: payload.districtId,
        missionId: payload.missionId,
        squad: payload.squad,
      });
      if (!built.ok) return { ok: false, error: built.error };
      const res = await onDispatchPrompt(built.prompt, built);
      return { ok: true, built, delivery: res };
    });
    ipcMain.handle("rts:close", (e) => {
      if (!trustedSender(e)) return false;
      setEnabled(false);
      onRequestClose();
      return true;
    });
  }

  function openWindow() {
    ensureIpc();
    if (win && !win.isDestroyed()) {
      win.showInactive();
      pushState();
      return win;
    }
    const rect = computeBounds(expanded);
    win = new BrowserWindow({
      ...rect,
      frame: false,
      transparent: true,
      resizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      hasShadow: false,
      title: "Antigravity-tools · 赛博像素事务所 RTS",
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

  function setExpanded(nextVal) {
    expanded = Boolean(nextVal);
    if (win && !win.isDestroyed()) {
      win.setBounds(computeBounds(expanded), true);
      pushState();
    }
    onStateChange({ enabled, expanded });
  }

  function setEnabled(nextVal) {
    enabled = Boolean(nextVal);
    if (enabled) {
      refreshGraph();
      openWindow();
    } else {
      destroyWindow();
    }
    onStateChange({ enabled, expanded });
  }

  function setWorkspace(nextDir) {
    if (!nextDir || typeof nextDir !== "string") return;
    const resolved = path.resolve(nextDir);
    if (resolved === workspaceDir) return;
    workspaceDir = resolved;
    if (enabled) {
      refreshGraph();
      pushState();
    }
  }

  function pushLiveEvent(ev) {
    if (!enabled || !win || win.isDestroyed()) return;
    win.webContents.send("rts:event", ev);
  }

  function stop() {
    destroyWindow();
  }

  return {
    setEnabled,
    setExpanded,
    setWorkspace,
    isEnabled: () => enabled,
    isExpanded: () => expanded,
    getWindow: () => win,
    getSnapshot,
    pushLiveEvent,
    stop,
  };
}

module.exports = { createPixelRtsService };
