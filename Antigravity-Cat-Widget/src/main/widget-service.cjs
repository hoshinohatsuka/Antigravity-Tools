// Ported in part from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Cat-Widget/src/main/index.cjs) under MIT License.
const { BrowserWindow, screen, ipcMain, globalShortcut, powerMonitor, clipboard } = require("electron");
const path = require("node:path");
const os = require("node:os");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { SettingsManager } = require("../domain/settings.cjs");
const { UsageLedger } = require("../domain/ledger.cjs");
const { AgentActivityTracker } = require("../domain/activity-tracker.cjs");
const { WidgetStateMachine } = require("../domain/state-machine.cjs");
const { TranscriptAdapter } = require("../adapters/transcript-adapter.cjs");
const { AudioManager } = require("../domain/audio-manager.cjs");
const { HostQuotaAdapter } = require("../adapters/host-quota.cjs");
const { ForegroundMonitor, hostPlacement, composerPlacement, characterPlacement, snapToEdges, clampRectToWorkArea, pickRoamDelayMs } = require("../domain/host-visibility.cjs");
const { isPointInteractive, isPointNearBounds, createPassthroughGate, shouldRecoverStuckDrag } = require("../domain/hit-regions.cjs");
const { computeShyDodgePosition } = require("../../../shared/pet-choreographer.cjs");
const { ContextMonitor, buildHighFidelityCompactPrompt } = require("../../../shared/context-monitor.cjs");

const HIVE_SPRITES_DIR = path.resolve(__dirname, "../../../Antigravity-Dream-Skin/assets/gemineko-hive/sprites");
function resolveHiveRoleFromPack(pack) {
  if (typeof pack === "string" && pack.startsWith("hive-")) {
    const role = pack.slice(5);
    if (["neon", "hydrogen", "carbon", "claude", "gpt"].includes(role)) return role;
  }
  return null;
}
let cachedHiveAliases = { path: "", mtimeMs: -1, data: null };
function getCachedHiveAliases(hiveRoot) {
  const aliasPath = path.join(hiveRoot, "asset-aliases.json");
  try {
    const st = fs.statSync(aliasPath);
    if (cachedHiveAliases.path === aliasPath && cachedHiveAliases.mtimeMs === st.mtimeMs) {
      return cachedHiveAliases.data;
    }
    const parsed = JSON.parse(fs.readFileSync(aliasPath, "utf8"));
    cachedHiveAliases = { path: aliasPath, mtimeMs: st.mtimeMs, data: parsed };
    return parsed;
  } catch {
    cachedHiveAliases = { path: aliasPath, mtimeMs: -1, data: null };
    return null;
  }
}
function resolveHiveCharacterSpriteUrl(pack, state) {
  const role = resolveHiveRoleFromPack(pack);
  if (!role || !fs.existsSync(HIVE_SPRITES_DIR)) return null;
  const action = state === "thinking" ? "thinking" : state === "warning" ? "asking" : state === "pressed" || state === "happy" ? "editing" : "idle";
  const hiveRoot = path.dirname(HIVE_SPRITES_DIR);
  const aliases = getCachedHiveAliases(hiveRoot);
  const stems = [`${role}-${action}`, `${role}-idle`, `${role}-thinking`];
  for (const stem of stems) {
    for (const ext of [".webp", ".png"]) {
      const rel = `sprites/${stem}${ext}`;
      const abs = path.join(HIVE_SPRITES_DIR, `${stem}${ext}`);
      if (fs.existsSync(abs)) return pathToFileURL(abs).href;
      const mapped = aliases && typeof aliases[rel] === "string" ? aliases[rel] : "";
      if (mapped && !mapped.includes("..")) {
        const mappedAbs = path.resolve(hiveRoot, mapped);
        if (fs.existsSync(mappedAbs)) return pathToFileURL(mappedAbs).href;
      }
    }
  }
  return null;
}

function createCatWidgetService(options = {}) {
  const dataDir = options.dataDir || path.join(os.homedir(), ".antigravity-cat-widget");
  fs.mkdirSync(dataDir, { recursive: true });
  const sharedContextMonitor = options.contextMonitor || null;
  const onStateChange = options.onStateChange || (() => {});
  const onOpenSettings = options.onOpenSettings || null;
  const onOpenMenu = options.onOpenMenu || null;
  const onStepComplete = typeof options.onStepComplete === "function" ? options.onStepComplete : null;
  const headlessOverlay = Boolean(options.headlessOverlay);
  const onOverlayEvent = typeof options.onOverlayEvent === "function" ? options.onOverlayEvent : null;
  const emitOverlayEvent = (kind, data) => {
    if (!headlessOverlay || !onOverlayEvent) return;
    try { onOverlayEvent(kind, data); } catch {}
  };

  let enabled = options.enabled !== false;
  let cosmetics = options.initialCosmetics || { aura: null, furniture: null, badge: null };
  let parkourEnabled = false;
  let parkourTimer = null;
  let roamTimer = null;
  let lastAutonomousMoveAt = Date.now();
  let savedPreDodgeBounds = null;
  let started = false;
  let quitting = false;
  let win = null;
  let recoveryTimer = null;
  let visualTimer = null;
  let uptimeCheckTimer = null;
  let saveTimer = null;
  let dragTimer = null;
  let screenChat = null;
  let visualChecking = false;
  let blankFrames = 0;
  let healthyChecks = 0;
  let visualCheckInterval = 15000;
  let lastVisualCheck = 0;
  let hoverInteractive = false;
  let cursorInsideBounds = false;
  let cursorProximityTimer = null;
  let hitPollTimer = null;
  let hitRegions = null;
  let cursorWasInside = false;
  let desktopTopmostWorker = null;
  let desktopTopmostWindow = null;
  const passthroughGate = createPassthroughGate();
  let appliedIgnoreKey = "";
  let activeWakeUntil = 0;
  let frameRateTimer = null;
  let appliedFrameRate = 0;
  let lastObservedSmState = "";

  const setWidgetPassthrough = (targetWin, ignored, force = false, forward = true) => {
    const ok = passthroughGate.apply(targetWin, ignored, force, forward);
    if (ok && targetWin === win) appliedIgnoreKey = `${ignored ? 1 : 0}:${forward ? 1 : 0}`;
    return ok;
  };

  const syncDesktopTopmost = () => {
    if (headlessOverlay) return;
    const wanted = !quitting && enabled && process.platform === "win32" && !settings.get("hostWindowOnly") && settings.get("alwaysOnTop") && win && !win.isDestroyed();
    if (desktopTopmostWorker && (!wanted || desktopTopmostWindow !== win)) {
      try { desktopTopmostWorker.kill(); } catch {}
      desktopTopmostWorker = null;
      desktopTopmostWindow = null;
    }
    if (!wanted || desktopTopmostWorker) return;
    try {
      const handle = win.getNativeWindowHandle().readBigUInt64LE().toString();
      const child = spawn(path.join(__dirname, "../native/ForegroundHost.exe"), [String(process.pid), handle, "--desktop-topmost"], {
        windowsHide: true,
        stdio: ["pipe", "ignore", "ignore"],
      });
      desktopTopmostWorker = child;
      desktopTopmostWindow = win;
      const ended = () => {
        if (desktopTopmostWorker === child) {
          desktopTopmostWorker = null;
          desktopTopmostWindow = null;
        }
      };
      child.once("error", ended);
      child.once("exit", ended);
    } catch {}
  };

  const clearDragState = (notifyRenderer = false) => {
    clearInterval(dragTimer);
    dragTimer = null;
    if (drag) {
      drag = null;
      sm.handlePointerUp();
    }
    if (notifyRenderer && win && !win.isDestroyed()) {
      try { win.webContents.send("widget:pointer-reset"); } catch {}
    }
  };

  const evaluateCursorHit = (targetWindow = win) => {
    if (!targetWindow || targetWindow.isDestroyed() || targetWindow !== win || !targetWindow.isVisible()) return false;
    const isLinux = process.platform === "linux";
    const forwardClick = !isLinux && settings.get("lowGpuIdle") !== true;
    if (settings.get("clickThrough")) {
      setWidgetPassthrough(targetWindow, true, false, forwardClick);
      return false;
    }
    if (drag) {
      setWidgetPassthrough(targetWindow, false, false, false);
      return true;
    }
    try {
      const point = screen.getCursorScreenPoint();
      const area = targetWindow.getContentBounds ? targetWindow.getContentBounds() : targetWindow.getBounds();
      const x = point.x - area.x;
      const y = point.y - area.y;
      const inside = x >= 0 && y >= 0 && x < area.width && y < area.height;
      const near = inside || isPointNearBounds(area, point, 96);
      if (inside && !cursorWasInside) passthroughGate.clear(targetWindow);
      if (inside && Array.isArray(hitRegions)) {
        const regionInteractive = isPointInteractive(hitRegions, x, y);
        setWidgetPassthrough(targetWindow, !regionInteractive, false, !isLinux);
      } else if (!inside && Array.isArray(hitRegions)) {
        setWidgetPassthrough(targetWindow, true, false, !isLinux);
      }
      if ((inside || cursorWasInside) && !targetWindow.webContents.isLoading()) {
        targetWindow.webContents.send("widget:cursor-hit", { x, y });
      }
      cursorWasInside = inside;
      return near;
    } catch {
      return false;
    }
  };

  const syncMouseIgnore = () => {
    if (!win || win.isDestroyed()) return;
    const isLinux = process.platform === "linux";
    const lowGpuWin = process.platform === "win32" && settings.get("lowGpuIdle") === true;
    let ignore = true;
    let forward = false;
    if (drag) {
      ignore = false;
      forward = false;
    } else if (settings.get("clickThrough")) {
      ignore = true;
      forward = !lowGpuWin && !isLinux;
    } else if (!lowGpuWin) {
      if (Array.isArray(hitRegions) && cursorWasInside) {
        try {
          const point = screen.getCursorScreenPoint();
          const area = win.getContentBounds ? win.getContentBounds() : win.getBounds();
          ignore = !isPointInteractive(hitRegions, point.x - area.x, point.y - area.y);
        } catch {
          ignore = !hoverInteractive;
        }
      } else {
        ignore = !hoverInteractive;
      }
      forward = isLinux ? false : ignore;
    } else if (!cursorInsideBounds) {
      hoverInteractive = false;
      ignore = true;
      forward = false;
    } else if (hoverInteractive) {
      ignore = false;
      forward = false;
    } else {
      ignore = true;
      forward = true;
    }
    const key = `${ignore ? 1 : 0}:${forward ? 1 : 0}`;
    if (key === appliedIgnoreKey) return;
    setWidgetPassthrough(win, ignore, true, forward);
  };

  const ensureCursorProximityTimer = () => {
    clearInterval(cursorProximityTimer);
    cursorProximityTimer = null;
    if (process.platform !== "win32") return;
    cursorProximityTimer = setInterval(() => {
      if (!enabled || !win || win.isDestroyed() || !win.isVisible() || drag || settings.get("clickThrough") || settings.get("lowGpuIdle") !== true) {
        if (cursorInsideBounds && settings.get("clickThrough")) {
          cursorInsideBounds = false;
          hoverInteractive = false;
          syncMouseIgnore();
        }
        return;
      }
      try {
        const pt = screen.getCursorScreenPoint();
        const b = win.getBounds();
        const inside = pt.x >= b.x - 16 && pt.x <= b.x + b.width + 16 && pt.y >= b.y - 16 && pt.y <= b.y + b.height + 16;
        if (inside !== cursorInsideBounds) {
          cursorInsideBounds = inside;
          if (!inside) hoverInteractive = false;
          syncMouseIgnore();
          if (inside) syncFrameRate(2400);
        }
      } catch {}
    }, 65);
    cursorProximityTimer.unref?.();
  };
  let drag = null;
  let displayScale = null;
  let hostArea = null;
  let hostLayout = null;
  let hostComposerRect = null;
  let hostDomDockState = { active: false, rect: null, autoAvoid: true };
  let facing = "left";
  let dockSide = "";
  let artShift = 0;
  let artShiftY = 0;
  const isBubbleBelow = (sz, sy) => {
    const dim = bounds(sz);
    const headPad = Math.max(0, dim.height - Math.round((sz * 1146) / 1372));
    return headPad > 0 && sy < -Math.round(headPad * 0.45);
  };
  let source = { online: false, source: "正在读取本机日志", files: 0 };

  const recoveryLog = (reason) => {
    try {
      fs.appendFileSync(path.join(dataDir, "recovery.log"), new Date().toISOString() + " " + reason + "\n");
    } catch {}
  };

  const foreground = new ForegroundMonitor();
  const quotaAdapter = new HostQuotaAdapter({ storagePath: path.join(dataDir, "quota-cache.json"), persistent: true });
  const contextMonitor = sharedContextMonitor || new ContextMonitor();
  const dialogue = require("../../assets/dialogue/zh-CN.json");
  const running = new Set();
  const settings = new SettingsManager(path.join(dataDir, "settings.json"));
  if (typeof options.lowGpuIdle === "boolean" && settings.get("lowGpuIdle") !== options.lowGpuIdle) {
    settings.update({ lowGpuIdle: options.lowGpuIdle });
  }
  artShiftY = settings.get("artShiftY") || 0;
  const ledger = new UsageLedger({ storagePath: path.join(dataDir, "usage-v2.json"), deferLoad: true });
  const activity = new AgentActivityTracker({ storagePath: path.join(dataDir, "activity-today.json") });
  const sm = new WidgetStateMachine("offline");
  const adapter = new TranscriptAdapter();
  const audio = new AudioManager();

  const snapshot = () => {
    ledger.quotaRemainingPercent = settings.get("manualQuota") === true ? settings.get("manualPercent") : null;
    const ledgerSnap = ledger.getSnapshot(settings.get("multiDayDays"), settings.get("multiDayEndDate"));
    return {
      enabled,
      artShift,
      artShiftY,
      bubbleBelow: isBubbleBelow(displayScale || settings.get("scale"), artShiftY),
      dockSide,
      quotaWindows: quotaAdapter.snapshot,
      context: contextMonitor.snapshot,
      agentActivity: activity.getSnapshot(ledgerSnap.todaySteps),
      facing,
      state: sm.currentState,
      persistentState: sm.persistentState,
      dialogue: dialogue.lines,
      dialogueReactions: dialogue.reactions || {},
      settings: settings.getAll(),
      displayScale: displayScale || settings.get("scale"),
      visibility: {
        supported: process.platform === "win32",
        foreground: foreground.state.kind,
        nativeAttached: foreground.state.attached === true,
        withinHost: !!hostArea,
      },
      ledger: ledgerSnap,
      cosmetics,
      source,
      presets: audio.getPresetList(),
      hiveCharacterSprite: resolveHiveCharacterSpriteUrl(settings.get("characterPack"), sm.currentState),
      domDockAvoiding: Boolean(hostDomDockState.active && hostDomDockState.autoAvoid),
    };
  };

  const send = (channel, data) => {
    if (win && !win.isDestroyed()) win.webContents.send(channel, data);
  };

  const syncFrameRate = (wakeMs = 0) => {
    const now = Date.now();
    if (wakeMs > 0) activeWakeUntil = Math.max(activeWakeUntil, now + wakeMs);
    clearTimeout(frameRateTimer);
    frameRateTimer = null;
    if (!win || win.isDestroyed() || typeof win.webContents?.setFrameRate !== "function") return;
    if (settings.get("lowGpuIdle") !== true) {
      if (appliedFrameRate !== 60) {
        appliedFrameRate = 60;
        try { win.webContents.setFrameRate(60); } catch {}
      }
      return;
    }
    const transientBusyState = ["pressed", "dragged", "release", "petting", "success", "thinking", "warning", "error"].includes(sm.currentState);
    const wantActive = Boolean(drag || hoverInteractive || now < activeWakeUntil || transientBusyState || (parkourEnabled && !isDockLocked()));
    const targetFps = wantActive ? 48 : 12;
    if (appliedFrameRate !== targetFps) {
      appliedFrameRate = targetFps;
      try { win.webContents.setFrameRate(targetFps); } catch {}
    }
    if (now < activeWakeUntil) {
      frameRateTimer = setTimeout(() => syncFrameRate(0), Math.max(120, activeWakeUntil - now + 40));
      frameRateTimer.unref?.();
    }
  };

  const publish = () => {
    const stateChanged = sm.currentState !== lastObservedSmState;
    lastObservedSmState = sm.currentState;
    syncFrameRate(stateChanged && sm.currentState === "thinking" ? 2200 : 0);
    const snap = snapshot();
    send("widget:snapshot", snap);
    try {
      onStateChange(snap);
    } catch {}
    emitOverlayEvent("snapshot", snap);
  };

  async function captureScreenForChat(scope = "host") {
    try {
      const electron = require("electron");
      const desktopCapturer = electron?.desktopCapturer;
      if (!desktopCapturer || typeof desktopCapturer.getSources !== "function") return null;
      const types = scope === "screen" ? ["screen"] : ["window", "screen"];
      const sources = await desktopCapturer.getSources({ types, thumbnailSize: { width: 1280, height: 720 } });
      if (!Array.isArray(sources) || !sources.length) return null;
      const picked = scope === "host"
        ? (sources.find((item) => /antigravity/i.test(String(item.name || ""))) || sources.find((item) => item.id?.startsWith("window:")) || sources[0])
        : sources[0];
      if (!picked || !picked.thumbnail || typeof picked.thumbnail.toJPEG !== "function") return null;
      const image = picked.thumbnail.toJPEG(72);
      if (!image || !image.length) return null;
      const signature = typeof picked.thumbnail.resize === "function"
        ? picked.thumbnail.resize({ width: 24, height: 14 }).toBitmap()
        : null;
      return { source: picked.id || picked.name || scope, image, signature };
    } catch {
      return null;
    }
  }

  function getScreenChatState() {
    const s = settings.getAll();
    let cliAvailable = false;
    try {
      cliAvailable = Boolean(require("../domain/screen-model.cjs").locateCli());
    } catch {}
    const baseState = screenChat
      ? screenChat.state
      : { status: "off", turn: null, memoryCount: 0, sessionTurns: 0, maxSessionTurns: 6, error: "", nextAutoAt: null };
    return {
      ...baseState,
      enabled: Boolean(s.screenChatEnabled),
      autoEnabled: Boolean(s.screenChatEnabled && s.screenChatAutoEnabled),
      tone: s.screenChatTone || "warm",
      seconds: s.screenChatSeconds || 90,
      scope: s.screenCaptureScope || "host",
      cliAvailable,
    };
  }

  function ensureScreenChat() {
    if (screenChat) return screenChat;
    const { ScreenChat } = require("../domain/screen-chat.cjs");
    screenChat = new ScreenChat({
      dataDir: path.join(dataDir, "agy-soul"),
      capture: (scope) => captureScreenForChat(scope),
      isAvailable: () => Boolean(enabled && !quitting && win && !win.isDestroyed()),
      quota: () => {
        const q = quotaAdapter?.state || {};
        return [q.remainingPercent, q.weeklyRemainingPercent];
      },
      getContext: () => ({
        localTime: new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false }),
        isRunning: running.size > 0,
        todaySteps: ledger.getSnapshot?.()?.activity?.todaySteps || 0,
      }),
      onUpdate: () => {
        const st = getScreenChatState();
        send("widget:screen-chat", st);
        emitOverlayEvent("screen-chat", st);
        publish();
      },
    });
    return screenChat;
  }

  function syncScreenChat() {
    const s = settings.getAll();
    const enabledChat = s.screenChatEnabled === true;
    if (!enabledChat) {
      if (screenChat) {
        try { screenChat.stop(); } catch {}
        screenChat = null;
      }
      const offSt = getScreenChatState();
      send("widget:screen-chat", offSt);
      return offSt;
    }
    const sc = ensureScreenChat();
    sc.configure({
      screenChat: true,
      screenChatAuto: Boolean(s.screenChatAutoEnabled),
      screenChatTone: s.screenChatTone || "warm",
      screenChatSeconds: s.screenChatSeconds || 90,
      screenCaptureScope: s.screenCaptureScope || "host",
    });
    return getScreenChatState();
  }

  function syncQuotaState() {
    if (["idle", "warning"].includes(sm.persistentState)) {
      const vals = settings.get("manualQuota")
        ? [settings.get("manualPercent"), settings.get("manualWeeklyPercent")]
        : [quotaAdapter.snapshot.fiveHour, quotaAdapter.snapshot.weekly];
      sm.setPersistentState(vals.some((v) => typeof v === "number" && v <= 20) ? "warning" : "idle");
    }
  }

  function bounds(size = settings.get("scale")) {
    return { width: Math.max(360, size + 80), height: Math.round((size * 1146) / 1372 + 340) };
  }

  const isDockLocked = () => ["left", "right", "composer"].includes(settings.get("dockLock"));

  function getClampedArea(refBounds = null) {
    const fallback = (win && !win.isDestroyed()) ? win.getBounds() : screen.getPrimaryDisplay().workArea;
    const dispWork = screen.getDisplayMatching(refBounds || fallback).workArea;
    return hostArea ? (clampRectToWorkArea(hostArea, dispWork) || dispWork) : dispWork;
  }

  function safePosition(x, y, w, h) {
    const area = screen.getDisplayNearestPoint({
      x: Number.isFinite(x) ? x : screen.getPrimaryDisplay().workArea.x,
      y: Number.isFinite(y) ? y : 0,
    }).workArea;
    const lock = settings.get("dockLock");
    if (lock === "left" || lock === "right" || lock === "composer") {
      const size = displayScale || settings.get("scale");
      const pl = lock === "composer"
        ? composerPlacement(area, size, { width: w, height: h }, hostComposerRect, { domDockActive: hostDomDockState.active, domDockRect: hostDomDockState.rect, autoAvoidDomDock: hostDomDockState.autoAvoid })
        : characterPlacement(area, size, { width: w, height: h }, lock === "left" ? area.x : area.x + area.width - size, area.y + area.height - h);
      artShift = pl.artShift;
      artShiftY = pl.artShiftY || 0;
      dockSide = lock;
      facing = lock === "composer" ? "right" : lock;
      return { x: pl.bounds.x, y: pl.bounds.y };
    }
    // Default fresh position: bottom-left corner when dock is left so dual pets stay neatly staggered
    const defaultX = settings.get("hostDock") === "left" ? area.x + 18 : area.x + area.width - w - 18;
    return {
      x: Math.round(Number.isFinite(x) ? Math.max(area.x, Math.min(area.x + area.width - w, x)) : defaultX),
      y: Math.round(Number.isFinite(y) ? Math.max(area.y, Math.min(area.y + area.height - h, y)) : area.y + area.height - h - 18),
    };
  }

  function syncVisibility() {
    if (!enabled || !win || win.isDestroyed()) return;
    if (!settings.get("hostWindowOnly")) {
      hostArea = null;
      hostLayout = null;
      displayScale = settings.get("scale");
      if (!drag) {
        const cur = win.getBounds();
        const dim = bounds(displayScale);
        const dispWork = screen.getDisplayMatching(cur).workArea;
        const lock = settings.get("dockLock");
        if (lock === "left" || lock === "right" || lock === "composer") {
          const pl = lock === "composer"
            ? composerPlacement(dispWork, displayScale, dim, hostComposerRect, { domDockActive: hostDomDockState.active, domDockRect: hostDomDockState.rect, autoAvoidDomDock: hostDomDockState.autoAvoid })
            : characterPlacement(dispWork, displayScale, dim, lock === "left" ? dispWork.x : dispWork.x + dispWork.width - displayScale, dispWork.y + dispWork.height - dim.height);
          if (Math.abs(cur.x - pl.bounds.x) > 2 || Math.abs(cur.y - pl.bounds.y) > 2 || cur.width !== pl.bounds.width || cur.height !== pl.bounds.height) {
            win.setBounds(pl.bounds);
          }
          artShift = pl.artShift;
          artShiftY = pl.artShiftY || 0;
          dockSide = lock;
          facing = lock === "composer" ? "right" : lock;
        } else {
          const clampedX = Math.max(dispWork.x, Math.min(dispWork.x + dispWork.width - dim.width, cur.x));
          const clampedY = Math.max(dispWork.y, Math.min(dispWork.y + dispWork.height - dim.height, cur.y));
          if (Math.abs(cur.x - clampedX) > 2 || Math.abs(cur.y - clampedY) > 2) {
            win.setBounds({ x: clampedX, y: clampedY, width: cur.width, height: cur.height });
          }
        }
      }
      if (!win.isVisible()) {
        if (process.platform === "linux") win.show();
        else win.showInactive();
      }
      return;
    }
    if (drag) return;
    const previousArea = hostArea;
    let state = foreground.state;
    const dipBounds = state.bounds ? screen.screenToDipRect(null, state.bounds) : null;
    if (dipBounds) state = { ...state, bounds: dipBounds };
    const dispWork = dipBounds ? screen.getDisplayMatching(dipBounds).workArea : null;
    const effectiveDock = settings.get("dockLock") || settings.get("hostDock");
    const placement = hostPlacement(
      state,
      settings.get("scale"),
      settings.get("hostOffsetX"),
      settings.get("hostOffsetY"),
      effectiveDock,
      dispWork,
      effectiveDock === "composer" ? hostComposerRect : null,
      { domDockActive: hostDomDockState.active, domDockRect: hostDomDockState.rect, autoAvoidDomDock: hostDomDockState.autoAvoid }
    );
    if (!placement) {
      hostArea = null;
      hostLayout = null;
      if (win.isVisible()) win.hide();
      return;
    }
    hostArea = clampRectToWorkArea(state.bounds, dispWork) || dispWork;
    displayScale = placement.scale;
    artShift = placement.artShift;
    artShiftY = placement.artShiftY || 0;
    dockSide =
      effectiveDock === "composer"
        ? "composer"
        : Math.abs(placement.visualX - hostArea.x) < 2
          ? "left"
          : Math.abs(placement.visualX + displayScale - hostArea.x - hostArea.width) < 2
            ? "right"
            : "";
    facing = effectiveDock === "composer"
      ? "right"
      : (placement.visualX + displayScale / 2 < hostArea.x + hostArea.width / 2 ? "left" : "right");
    const nextLayout = JSON.stringify([
      state.hostId,
      state.restoreGeneration,
      displayScale,
      hostArea.width,
      hostArea.height,
      settings.get("hostOffsetX"),
      settings.get("hostOffsetY"),
      effectiveDock,
      effectiveDock === "composer" ? hostComposerRect : null,
      effectiveDock === "composer" ? hostDomDockState : null,
      dispWork ? dispWork.height : 0,
    ]);
    const nativeTranslation = state.nativeFollowing && previousArea && hostLayout === nextLayout;
    const layoutChanged = hostLayout !== nextLayout;
    hostLayout = nextLayout;
    if (!nativeTranslation) {
      const old = win.getBounds();
      if (Object.keys(placement.bounds).some((k) => Math.abs(old[k] - placement.bounds[k]) > 2)) {
        win.setBounds(placement.bounds);
      }
    }
    if (!win.isVisible()) {
      win.showInactive();
      if (layoutChanged) {
        setTimeout(() => {
          if (win && !win.isDestroyed()) {
            win.webContents.send("widget:preload-frames");
            win.webContents.invalidate();
          }
        }, 50);
      }
    }
    return !nativeTranslation;
  }

  function createWindow() {
    if (!enabled || headlessOverlay) return;
    const dim = bounds();
    const pos = safePosition(settings.get("x"), settings.get("y"), dim.width, dim.height);
    win = new BrowserWindow({
      ...dim,
      ...pos,
      frame: false,
      transparent: true,
      hasShadow: false,
      resizable: false,
      skipTaskbar: true,
      alwaysOnTop: !settings.get("hostWindowOnly") && settings.get("alwaysOnTop"),
      show: false,
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
      },
    });
    const pointerWindow = win;
    let lastDragSyncAt = 0;
    const scheduleCursorHit = () => {
      clearTimeout(hitPollTimer);
      if (quitting || !enabled || pointerWindow.isDestroyed() || pointerWindow !== win) return;
      if (drag && !pointerWindow.webContents.isLoading() && shouldRecoverStuckDrag(drag, Date.now(), lastDragSyncAt, 250)) {
        lastDragSyncAt = Date.now();
        try { pointerWindow.webContents.send("widget:sync-pointer"); } catch {}
      }
      const near = settings.get("lowGpuIdle") === true ? false : evaluateCursorHit(pointerWindow);
      const delay = drag ? 40 : (near && !settings.get("clickThrough") ? 4 : 16);
      hitPollTimer = setTimeout(scheduleCursorHit, delay);
      hitPollTimer.unref?.();
    };
    scheduleCursorHit();
    pointerWindow.once("closed", () => clearTimeout(hitPollTimer));
    pointerWindow.on("focus", () => { passthroughGate.clear(pointerWindow); evaluateCursorHit(pointerWindow); });
    pointerWindow.on("blur", () => { passthroughGate.clear(pointerWindow); evaluateCursorHit(pointerWindow); });
    win.loadFile(path.join(__dirname, "../renderer/index.html"));
    win.once("ready-to-show", show);
    win.on("closed", () => {
      foreground.stop();
      clearDragState(false);
      hitRegions = null;
      cursorWasInside = false;
      passthroughGate.clear(pointerWindow);
      win = null;
      syncDesktopTopmost();
      if (!quitting && enabled) setTimeout(show, 250);
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.webContents.on("render-process-gone", () => {
      clearDragState(false);
      hitRegions = null;
      cursorWasInside = false;
      if (!quitting && enabled && win && !win.isDestroyed()) win.destroy();
    });
    win.webContents.on("did-finish-load", () => {
      blankFrames = 0;
      healthyChecks = 0;
      lastVisualCheck = Date.now();
      appliedFrameRate = 0;
      clearDragState(false);
      hitRegions = null;
      passthroughGate.clear(pointerWindow);
      appliedIgnoreKey = "";
      syncMouseIgnore();
      evaluateCursorHit(pointerWindow);
      ensureCursorProximityTimer();
      syncFrameRate(1800);
      publish();
    });
    let unresponsiveTimer;
    win.on("unresponsive", () => {
      const stuck = win;
      clearTimeout(unresponsiveTimer);
      unresponsiveTimer = setTimeout(() => {
        if (!quitting && win === stuck && !stuck.isDestroyed()) stuck.destroy();
      }, 10000);
    });
    win.on("responsive", () => clearTimeout(unresponsiveTimer));
    win.on("closed", () => clearTimeout(unresponsiveTimer));
  }

  function show() {
    if (!enabled || headlessOverlay) return;
    if (!win || win.isDestroyed()) {
      createWindow();
      return;
    }
    if (settings.get("hostWindowOnly")) foreground.start(win.getNativeWindowHandle());
    if (!settings.get("hostWindowOnly") && !win.isVisible()) {
      if (process.platform === "linux") win.show();
      else win.showInactive();
    }
    syncVisibility();
    syncDesktopTopmost();
    passthroughGate.clear(win);
    appliedIgnoreKey = "";
    syncMouseIgnore();
    evaluateCursorHit(win);
    ensureCursorProximityTimer();
  }

  function hideWindow() {
    clearTimeout(hitPollTimer);
    hitPollTimer = null;
    clearInterval(cursorProximityTimer);
    cursorProximityTimer = null;
    clearDragState(false);
    hitRegions = null;
    cursorWasInside = false;
    appliedIgnoreKey = "";
    clearTimeout(roamTimer);
    roamTimer = null;
    foreground.stop();
    if (win && !win.isDestroyed()) {
      const w = win;
      win = null;
      w.destroy();
    }
    syncDesktopTopmost();
  }

  function performCalmRoam() {
    roamTimer = null;
    if (!enabled || quitting || drag || isDockLocked() || !win || win.isDestroyed() || !win.isVisible()) {
      if (enabled && !quitting && !isDockLocked()) scheduleRoam();
      return false;
    }
    const cur = win.getBounds();
    const a = getClampedArea(cur);
    const size = displayScale || settings.get("scale");
    const dim = bounds(size);
    const maxVisualX = Math.max(a.x, a.x + a.width - size);
    const span = Math.max(0, maxVisualX - a.x);
    const visualX = Math.round(a.x + Math.random() * span);
    const top = a.y + a.height - dim.height - 12;
    const pl = characterPlacement(a, size, dim, visualX, top);
    win.setBounds(pl.bounds);
    artShift = pl.artShift;
    artShiftY = pl.artShiftY || 0;
    dockSide = "";
    facing = visualX + size / 2 < a.x + a.width / 2 ? "left" : "right";
    if (!hostArea) settings.update({ x: pl.bounds.x, y: pl.bounds.y, artShiftY });
    lastAutonomousMoveAt = Date.now();
    syncFrameRate(3500);
    publish();
    scheduleRoam();
    return true;
  }

  function scheduleRoam() {
    clearTimeout(roamTimer);
    roamTimer = null;
    if (!started || !enabled || quitting || isDockLocked()) return;
    const delay = pickRoamDelayMs(settings.get("roamMinMinutes"), settings.get("roamMaxMinutes"));
    roamTimer = setTimeout(performCalmRoam, delay);
    roamTimer.unref?.();
  }

  function apply(partial) {
    const allowed = [
      "scale", "alwaysOnTop", "reducedMotion", "lowGpuIdle", "sound", "volume", "soundSet",
      "bubbleOn", "turnCostOn", "turnCostDurationMs", "clickThrough", "snap",
      "bubblePage", "multiDayOn", "multiDayDays", "multiDayEndDate",
      "manualQuota", "manualPercent", "manualWeeklyPercent", "hostWindowOnly",
      "dockLock", "roamMinMinutes", "roamMaxMinutes",
      "easterEggs", "characterPack", "headpatVoice", "contextAlertOn", "contextWarnPercent", "contextCritPercent",
      "compactPromptTemplate",
      "screenChatEnabled", "screenChatAutoEnabled", "screenChatTone", "screenChatSeconds", "screenCaptureScope",
    ];
    const oldScale = settings.get("scale");
    const oldHostOnly = settings.get("hostWindowOnly");
    const oldDockLock = settings.get("dockLock");
    const oldMin = settings.get("roamMinMinutes");
    const oldMax = settings.get("roamMaxMinutes");
    if (!oldHostOnly && partial?.hostWindowOnly === true && win && !win.isDestroyed()) {
      const pos = win.getBounds();
      settings.update({ x: pos.x, y: pos.y });
    }
    settings.update(Object.fromEntries(Object.entries(partial || {}).filter(([k]) => allowed.includes(k))));
    contextMonitor.setThresholds(settings.get("contextWarnPercent"), settings.get("contextCritPercent"));
    contextMonitor.scan();
    syncQuotaState();
    const newDockLock = settings.get("dockLock");
    if (enabled && win && !win.isDestroyed()) {
      if (settings.get("hostWindowOnly")) foreground.start(win.getNativeWindowHandle());
      else foreground.stop();
      if (!settings.get("hostWindowOnly") && (settings.get("scale") !== oldScale || oldHostOnly)) {
        const old = win.getBounds();
        const dim = bounds();
        const pos = oldHostOnly
          ? safePosition(settings.get("x"), settings.get("y"), dim.width, dim.height)
          : safePosition(old.x + old.width - dim.width, old.y + old.height - dim.height, dim.width, dim.height);
        win.setBounds({ ...pos, ...dim });
      }
      win.setAlwaysOnTop(!settings.get("hostWindowOnly") && settings.get("alwaysOnTop"));
      syncDesktopTopmost();
      passthroughGate.clear(win);
      appliedIgnoreKey = "";
      syncMouseIgnore();
      evaluateCursorHit(win);
      ensureCursorProximityTimer();
      syncVisibility();
    }
    audio.setEnabled(settings.get("sound"));
    audio.setVolume(settings.get("volume"));
    audio.setPreset(settings.get("soundSet"));
    if (newDockLock && newDockLock !== oldDockLock) {
      dock(newDockLock);
      return snapshot();
    }
    if (oldDockLock && !newDockLock) {
      savedPreDodgeBounds = null;
      dockSide = "";
      lastAutonomousMoveAt = Date.now();
      scheduleRoam();
    } else if (settings.get("roamMinMinutes") !== oldMin || settings.get("roamMaxMinutes") !== oldMax) {
      scheduleRoam();
    }
    syncFrameRate(partial && "lowGpuIdle" in partial ? 1200 : 0);
    syncScreenChat();
    publish();
    return snapshot();
  }

  function reset() {
    if (!win || win.isDestroyed()) return;
    if (settings.get("hostWindowOnly")) {
      const targetDock = isDockLocked() ? settings.get("dockLock") : "left";
      settings.update({ hostOffsetX: 18, hostOffsetY: 18, hostDock: targetDock });
      syncVisibility();
      publish();
      return;
    }
    const dim = bounds();
    const pos = safePosition(null, null, dim.width, dim.height);
    artShiftY = 0;
    win.setBounds({ ...pos, ...dim });
    settings.update({ ...pos, artShiftY: 0 });
    show();
    publish();
  }

  function dock(side) {
    const s = side === "left" ? "left" : side === "composer" ? "composer" : "right";
    savedPreDodgeBounds = null;
    clearTimeout(roamTimer);
    roamTimer = null;
    lastAutonomousMoveAt = Date.now();
    if (!win || win.isDestroyed()) {
      settings.update({ dockLock: s, hostDock: s });
      publish();
      return;
    }
    if (settings.get("hostWindowOnly")) syncVisibility();
    const size = displayScale || settings.get("scale");
    const b = { ...win.getBounds(), ...bounds(size) };
    const a = getClampedArea(b);
    const placement = s === "composer"
      ? composerPlacement(a, size, b, hostComposerRect, { domDockActive: hostDomDockState.active, domDockRect: hostDomDockState.rect, autoAvoidDomDock: hostDomDockState.autoAvoid })
      : characterPlacement(a, size, b, s === "left" ? a.x : a.x + a.width - size, a.y + a.height - b.height);
    win.setBounds(placement.bounds);
    artShift = placement.artShift;
    artShiftY = placement.artShiftY || 0;
    dockSide = s;
    facing = s === "composer" ? "right" : s;
    if (hostArea) {
      settings.update({
        hostOffsetX: s === "left" ? a.width - size : s === "right" ? 0 : Math.max(0, a.x + a.width - placement.visualX - size),
        hostOffsetY: s === "composer" ? Math.max(0, a.y + a.height - placement.bounds.y - b.height) : 0,
        hostDock: s,
        dockLock: s,
      });
    } else {
      settings.update({ x: placement.bounds.x, y: placement.bounds.y, artShiftY, hostDock: s, dockLock: s });
    }
    publish();
  }

  function undock() {
    savedPreDodgeBounds = null;
    lastAutonomousMoveAt = Date.now();
    settings.update({ dockLock: "", hostDock: "" });
    dockSide = "";
    scheduleRoam();
    publish();
  }

  function recall() {
    if (!enabled) setEnabled(true);
    else show();
  }

  function setEnabled(next) {
    const val = Boolean(next);
    if (enabled === val) return snapshot();
    enabled = val;
    if (enabled) {
      show();
      scheduleRoam();
    } else {
      hideWindow();
    }
    publish();
    return snapshot();
  }

  function copyCompactPrompt() {
    try {
      const text = buildHighFidelityCompactPrompt({ customTemplate: settings.get("compactPromptTemplate") });
      clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  function openContextPage() {
    if (!enabled) setEnabled(true);
    apply({ bubbleOn: true, bubblePage: "context" });
    show();
  }

  function openStatusPage() {
    if (!enabled) setEnabled(true);
    apply({ bubbleOn: true, bubblePage: "status" });
    show();
  }

  function dragMove(point) {
    if (!drag || !win || win.isDestroyed() || isDockLocked()) return;
    const p = point || drag.last;
    const dx = p.x - drag.point.x;
    const dy = p.y - drag.point.y;
    drag.last = p;
    if (!drag.moved && Math.hypot(dx, dy) <= 8) return;
    if (!drag.moved) {
      drag.moved = true;
      sm.handleDragStart();
    }
    const dispWork = screen.getDisplayNearestPoint(p).workArea;
    const a = hostArea ? (clampRectToWorkArea(hostArea, dispWork) || dispWork) : dispWork;
    const size = displayScale || settings.get("scale");
    const placement = characterPlacement(a, size, drag.bounds, drag.visualX + dx, drag.topY + dy);
    win.setBounds(placement.bounds);
    artShift = placement.artShift;
    artShiftY = placement.artShiftY;
    dockSide = "";
    facing = placement.visualX + size / 2 < a.x + a.width / 2 ? "left" : "right";
    send("widget:pose", { artShift, artShiftY, bubbleBelow: Boolean(placement.bubbleBelow), dockSide, facing });
  }

  const trusted = (e) => win && !win.isDestroyed() && e.sender === win.webContents;

  const ipcHandlers = {
    get: (e) => (trusted(e) ? snapshot() : null),
    settings: (e, v) => (trusted(e) ? apply(v) : null),
    copyCompact: (e) => (trusted(e) ? copyCompactPrompt() : false),
    audio: (e, type) => {
      if (!trusted(e)) return null;
      if (type === "headpat") {
        if (!settings.get("headpatVoice")) return null;
        const role = resolveHiveRoleFromPack(settings.get("characterPack")) || "neon";
        return audio.acquireHeadpatVoice(role);
      }
      return ["press", "release"].includes(type) ? audio.acquireAudio(type) : null;
    },
    pointer: (e, payload) => {
      const action = typeof payload === "string" ? payload : payload?.action;
      const raw = payload?.point;
      const point =
        raw && Number.isFinite(raw.x) && Number.isFinite(raw.y) && Math.abs(raw.x) < 100000 && Math.abs(raw.y) < 100000
          ? { x: raw.x, y: raw.y }
          : null;
      if (!trusted(e) || !win) return { moved: false };
      if (action === "down") {
        syncFrameRate(4000);
        clearInterval(dragTimer);
        passthroughGate.clear(win);
        appliedIgnoreKey = "";
        setWidgetPassthrough(win, false, true, false);
        const start = point || screen.getCursorScreenPoint();
        const sz = displayScale || settings.get("scale");
        const curBounds = { ...win.getBounds(), ...bounds(sz) };
        const now = Date.now();
        drag = {
          point: start,
          last: start,
          downAt: now,
          lastActivityAt: now,
          bounds: curBounds,
          visualX: curBounds.x + (curBounds.width - sz) / 2 + artShift,
          topY: curBounds.y + artShiftY,
          moved: false,
        };
        sm.handlePointerDown();
      } else if (action === "move" && point) {
        if (drag) drag.lastActivityAt = Date.now();
        dragMove(point);
      } else if (action === "up" || action === "cancel") {
        clearInterval(dragTimer);
        dragTimer = null;
        if (!drag) {
          passthroughGate.clear(win);
          evaluateCursorHit(win);
          return { moved: false };
        }
        dragMove();
        const moved = drag.moved;
        drag = null;
        if (moved && !isDockLocked()) {
          const size = displayScale || settings.get("scale");
          const old = { ...win.getBounds(), ...bounds(size) };
          const area = getClampedArea(old);
          const visualH = Math.min(old.height, Math.max(1, Math.round((size * 1146) / 1372)));
          const headPad = Math.max(0, old.height - visualH);
          let visualX = old.x + (old.width - size) / 2 + artShift;
          let y = old.y + artShiftY;
          const curVisualY = old.y + headPad + artShiftY;
          if (settings.get("snap")) ({ visualX, y } = snapToEdges(area, size, old.height, visualX, y, curVisualY));
          const placement = characterPlacement(area, size, old, visualX, y);
          win.setBounds(placement.bounds);
          artShift = placement.artShift;
          artShiftY = placement.artShiftY;
          dockSide =
            Math.abs(visualX - area.x) < 2
              ? "left"
              : Math.abs(visualX + size - area.x - area.width) < 2
                ? "right"
                : "";
          facing = visualX + size / 2 < area.x + area.width / 2 ? "left" : "right";
          send("widget:pose", { artShift, artShiftY, bubbleBelow: Boolean(placement.bubbleBelow), dockSide, facing });
          if (hostArea) {
            settings.update({
              hostDock: dockSide,
              hostOffsetX: Math.max(0, hostArea.x + hostArea.width - placement.visualX - size),
              hostOffsetY: Math.max(0, hostArea.y + hostArea.height - (placement.bounds.y + placement.artShiftY) - old.height),
            });
          } else {
            settings.update({ x: placement.bounds.x, y: placement.bounds.y, artShiftY: placement.artShiftY });
          }
        }
        sm.handlePointerUp();
        passthroughGate.clear(win);
        appliedIgnoreKey = "";
        syncMouseIgnore();
        evaluateCursorHit(win);
        syncFrameRate(2200);
        return { moved };
      } else if (action === "pet") {
        syncFrameRate(3200);
        sm.handlePetting();
      }
      return { moved: !!drag?.moved };
    },
    hitRegions: (e, regions) => {
      if (!trusted(e) || !win || !Array.isArray(regions)) return;
      hitRegions = regions.filter((r) => r && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.width) && Number.isFinite(r.height)).slice(0, 16);
      evaluateCursorHit(win);
    },
    hit: (e, interactive) => {
      if (trusted(e) && win) {
        if (interactive !== true && !drag && !settings.get("clickThrough") && Array.isArray(hitRegions)) {
          try {
            const point = screen.getCursorScreenPoint();
            const area = win.getContentBounds ? win.getContentBounds() : win.getBounds();
            if (isPointInteractive(hitRegions, point.x - area.x, point.y - area.y)) {
              hoverInteractive = true;
              cursorInsideBounds = true;
              syncMouseIgnore();
              return;
            }
          } catch {}
        }
        hoverInteractive = interactive === true;
        if (hoverInteractive) cursorInsideBounds = true;
        syncFrameRate(hoverInteractive ? 2600 : 900);
        if (!drag) syncMouseIgnore();
      }
    },
    command: (e, command) => {
      if (!trusted(e)) return;
      if (command && typeof command === "object") {
        if (command.type === "screen-chat-reply") {
          if (screenChat && settings.get("screenChatEnabled")) {
            screenChat.run(String(command.text || ""), { reason: "reply", forceFresh: true }).catch(() => {});
          }
        } else if (command.type === "screen-chat-dismiss") {
          screenChat?.dismiss?.();
        } else if (command.type === "screen-chat-trigger") {
          if (settings.get("screenChatEnabled")) {
            ensureScreenChat().run("", { reason: "manual", forceFresh: true }).catch(() => {});
          }
        }
        return;
      }
      if (command === "settings") onOpenSettings?.();
      else if (command === "menu") onOpenMenu?.();
      else if (command === "reset") reset();
      else if (command === "dock-left") dock("left");
      else if (command === "dock-right") dock("right");
      else if (command === "dock-composer") dock("composer");
      else if (command === "undock") undock();
      else if (command === "show-bubble") apply({ bubbleOn: true });
      else if (command === "preview-reaction") send("widget:reaction", {});
      else if (command === "quota-refresh") quotaAdapter.openNativeQuota().catch(() => {});
      else if (command === "refresh") {
        adapter.scan();
        quotaAdapter.tick();
        contextMonitor.scan();
        publish();
      }
    },
  };

  const onResume = () => {
    if (!enabled) return;
    drag = null;
    hostLayout = null;
    healthyChecks = 0;
    visualCheckInterval = 15000;
    foreground.stop();
    show();
    syncFrameRate(3800);
    publish();
    if (win && !win.isDestroyed()) {
      win.webContents.send("widget:force-repaint");
      win.webContents.invalidate();
    }
  };
  const onDisplayMetrics = () => {
    if (enabled) {
      syncVisibility();
      publish();
    }
  };

  function start() {
    if (started) return;
    started = true;
    quitting = false;

    ipcMain.handle("widget:get", ipcHandlers.get);
    ipcMain.handle("widget:settings", ipcHandlers.settings);
    ipcMain.handle("widget:copy-compact", ipcHandlers.copyCompact);
    ipcMain.handle("widget:pointer", ipcHandlers.pointer);
    ipcMain.handle("widget:audio", ipcHandlers.audio);
    ipcMain.on("widget:hit", ipcHandlers.hit);
    ipcMain.on("widget:hit-regions", ipcHandlers.hitRegions);
    ipcMain.on("widget:command", ipcHandlers.command);

    quotaAdapter.on("change", () => { syncQuotaState(); publish(); });
    contextMonitor.on("change", publish);
    sm.subscribe(publish);
    foreground.on("change", () => { if (syncVisibility() !== false) publish(); });
    adapter.on("turnDone", (step) => {
      const recorded = ledger.recordStep(step);
      running.delete(step.sessionId + ":" + step.step_index);
      if (!step.historical) {
        const nextPhase = running.size ? "thinking" : "idle";
        activity.setPhase(nextPhase);
        sm.setPersistentState(nextPhase);
        syncQuotaState();
        contextMonitor.scan();
      }
      if (recorded) {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => ledger.save(), 1000);
        if (!step.historical && !recorded.updated) {
          sm.handleTurnSuccess();
          send("widget:step", recorded);
          try { onStepComplete?.(recorded); } catch {}
          if (screenChat && settings.get("screenChatEnabled") && settings.get("screenChatAutoEnabled")) {
            screenChat.notifyActivity("step-settled");
          }
        }
      }
    });
    adapter.on("turnRunning", (s) => {
      if (!s.historical) {
        running.add(s.sessionId + ":" + s.stepIndex);
        activity.setPhase("thinking");
        sm.setPersistentState("thinking");
      }
    });
    adapter.on("turnError", (s) => {
      running.delete(s.sessionId + ":" + s.stepIndex);
      if (!s.historical) {
        const nextPhase = running.size ? "thinking" : "error";
        activity.setPhase(nextPhase);
        sm.setPersistentState("error");
      }
    });
    adapter.on("status", (st) => {
      source = st;
      if (!st.online) {
        activity.setPhase("offline");
        sm.setPersistentState("offline");
      } else {
        if (activity.phase === "offline") activity.setPhase(running.size ? "thinking" : "idle");
        if (sm.persistentState === "offline") sm.setPersistentState(running.size ? "thinking" : "idle");
      }
      syncQuotaState();
      publish();
    });

    contextMonitor.setThresholds(settings.get("contextWarnPercent"), settings.get("contextCritPercent"));
    if (!sharedContextMonitor) contextMonitor.start();
    audio.setEnabled(settings.get("sound"));
    audio.setVolume(settings.get("volume"));
    audio.setPreset(settings.get("soundSet"));
    ledger.load().then(() => publish()).catch(() => {});
    adapter.start({ sliceMs: 8 });
    quotaAdapter.start();

    try { globalShortcut.register("CommandOrControl+Alt+G", recall); } catch {}
    try { globalShortcut.register("CommandOrControl+Alt+Shift+G", () => { apply({ clickThrough: false }); recall(); }); } catch {}

    if (enabled && !headlessOverlay) createWindow();
    lastAutonomousMoveAt = Date.now();
    scheduleRoam();

    recoveryTimer = setInterval(() => {
      if (!enabled || headlessOverlay) return;
      if (!win || win.isDestroyed()) { show(); return; }
      if (settings.get("hostWindowOnly")) foreground.start(win.getNativeWindowHandle());
    }, 2000);
    uptimeCheckTimer = setInterval(() => {
      const uptime = process.uptime();
      if (uptime > 7200) visualCheckInterval = 120000;
      else if (uptime > 3600) visualCheckInterval = 60000;
    }, 300000);
    visualTimer = setInterval(async () => {
      if (headlessOverlay || process.platform === "linux" || !enabled || visualChecking || drag || !win || win.isDestroyed() || !win.isVisible() || (settings.get("hostWindowOnly") && !hostArea)) return;
      if (Date.now() - lastVisualCheck < visualCheckInterval) return;
      lastVisualCheck = Date.now();
      visualChecking = true;
      const checked = win;
      try {
        const healthy = await Promise.race([
          checked.webContents.executeJavaScript(
            `(()=>{const face=document.querySelector('.agy-face');if(!face)return false;const r=face.getBoundingClientRect();if(r.width<20||r.height<20)return false;return [...face.querySelectorAll('img')].some(img=>img.complete&&img.naturalWidth>0&&Number(getComputedStyle(img).opacity)>0);})()`
          ),
          new Promise((_, reject) => { const t = setTimeout(() => reject(Error("renderer-check-timeout")), 4000); t.unref(); }),
        ]);
        if (!healthy) { recoveryLog("invalid-character-layout-recreate"); checked.destroy(); return; }
        const frame = await Promise.race([
          checked.webContents.capturePage(),
          new Promise((_, reject) => { const t = setTimeout(() => reject(Error("capture-timeout")), 4000); t.unref(); }),
        ]);
        const pixels = frame.toBitmap();
        let opaque = 0;
        for (let i = 3; i < pixels.length; i += 64) if (pixels[i] > 32) opaque++;
        blankFrames = opaque < 32 ? blankFrames + 1 : 0;
        if (blankFrames === 0) {
          healthyChecks++;
          if (healthyChecks >= 2 && visualCheckInterval < 120000) visualCheckInterval = 120000;
        } else {
          healthyChecks = 0;
        }
        if (blankFrames >= 2 && win === checked && !checked.isDestroyed()) {
          recoveryLog("blank-surface-recreate opaque=" + opaque);
          checked.destroy();
        }
      } catch (err) {
        if (win === checked && !checked.isDestroyed()) {
          recoveryLog("surface-check-recreate " + err.message);
          checked.destroy();
        }
      } finally {
        visualChecking = false;
      }
    }, 15000);

    powerMonitor.on("resume", onResume);
    powerMonitor.on("unlock-screen", onResume);
    screen.on("display-removed", reset);
    screen.on("display-metrics-changed", onDisplayMetrics);
  }

  function stop() {
    quitting = true;
    clearInterval(visualTimer);
    clearInterval(uptimeCheckTimer);
    clearInterval(recoveryTimer);
    clearInterval(dragTimer);
    clearInterval(parkourTimer);
    clearInterval(cursorProximityTimer);
    cursorProximityTimer = null;
    clearTimeout(roamTimer);
    roamTimer = null;
    clearTimeout(frameRateTimer);
    frameRateTimer = null;
    clearTimeout(saveTimer);
    powerMonitor.removeListener("resume", onResume);
    powerMonitor.removeListener("unlock-screen", onResume);
    screen.removeListener("display-removed", reset);
    screen.removeListener("display-metrics-changed", onDisplayMetrics);
    foreground.stop();
    adapter.stop();
    quotaAdapter.stop();
    if (!sharedContextMonitor) contextMonitor.stop();
    if (screenChat) {
      try { screenChat.stop(); } catch {}
      screenChat = null;
    }
    sm.destroy();
    ledger.save();
    activity.save();
    hideWindow();
  }

  return {
    start,
    stop,
    setEnabled,
    isEnabled: () => enabled,
    getSnapshot: snapshot,
    apply,
    setLowGpuIdle: (on) => apply({ lowGpuIdle: Boolean(on) }),
    setOverlayPosition: (x, y) => {
      if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) return snapshot();
      settings.update({
        x: Math.round(Number(x)),
        y: Math.round(Number(y)),
        dockLock: "",
      });
      publish();
      return snapshot();
    },
    dock,
    undock,
    reset,
    recall,
    openContextPage,
    openStatusPage,
    setCosmetics: (next) => {
      cosmetics = next && typeof next === "object" ? { ...next } : { aura: null, furniture: null, badge: null };
      publish();
    },
    showComicBubble: (bubble) => {
      if (!enabled || !bubble || !bubble.line) return false;
      const clean = {
        title: String(bubble.title || "🐾 喵喵播报"),
        line: String(bubble.line),
        expression: bubble.expression || "",
      };
      emitOverlayEvent("comic-bubble", clean);
      syncFrameRate(5000);
      send("widget:comic-bubble", clean);
      return true;
    },
    setParkourMode: (on) => {
      parkourEnabled = Boolean(on);
      clearInterval(parkourTimer);
      parkourTimer = null;
      if (!parkourEnabled) {
        if (savedPreDodgeBounds && win && !win.isDestroyed()) {
          try { win.setBounds(savedPreDodgeBounds); } catch {}
        }
        savedPreDodgeBounds = null;
        return;
      }
      parkourTimer = setInterval(() => {
        if (!parkourEnabled || !enabled || drag || isDockLocked() || !win || win.isDestroyed() || !win.isVisible()) return;
        try {
          const curBounds = win.getBounds();
          const cursor = screen.getCursorScreenPoint();
          const wa = getClampedArea(curBounds);
          const res = computeShyDodgePosition(curBounds, cursor, wa);
          if (res.dodging) {
            if (!savedPreDodgeBounds) savedPreDodgeBounds = { ...curBounds };
            syncFrameRate(1500);
            win.setBounds({ x: res.x, y: res.y, width: curBounds.width, height: curBounds.height });
          }
        } catch {}
      }, 120);
      parkourTimer.unref?.();
    },
    performParkourJump: (targetKind = "composer") => {
      if (!parkourEnabled || !enabled || drag || isDockLocked() || !win || win.isDestroyed()) return false;
      const minGapMs = Math.max(1, settings.get("roamMinMinutes") || 5) * 60000;
      if (Date.now() - lastAutonomousMoveAt < minGapMs) return false;
      const cur = win.getBounds();
      const wa = getClampedArea(cur);
      let tx = cur.x;
      let ty = cur.y;
      if (targetKind === "scrollbar") {
        tx = wa.x + wa.width - cur.width - 14;
        ty = wa.y + Math.round(wa.height * (0.25 + Math.random() * 0.45));
      } else if (targetKind === "composer") {
        tx = wa.x + Math.round(wa.width * 0.36);
        ty = wa.y + wa.height - cur.height - 46;
      } else if (targetKind === "alert") {
        tx = wa.x + wa.width - cur.width - 36;
        ty = wa.y + 48;
      }
      const cursor = screen.getCursorScreenPoint();
      const safe = computeShyDodgePosition({ x: tx, y: ty, width: cur.width, height: cur.height }, cursor, wa);
      win.setBounds({ x: safe.x, y: safe.y, width: cur.width, height: cur.height });
      lastAutonomousMoveAt = Date.now();
      syncFrameRate(3500);
      return true;
    },
    getWindowBounds: () => (win && !win.isDestroyed() ? win.getBounds() : null),
    setHostComposerRect: (rect) => {
      const clean = rect && ["left", "top", "width", "height", "innerWidth", "innerHeight"].every((k) => typeof rect[k] === "number" && Number.isFinite(rect[k]))
        ? {
            left: Math.round(rect.left),
            top: Math.round(rect.top),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            innerWidth: Math.round(rect.innerWidth),
            innerHeight: Math.round(rect.innerHeight),
          }
        : null;
      if (JSON.stringify(clean) === JSON.stringify(hostComposerRect)) return;
      hostComposerRect = clean;
      if (settings.get("dockLock") === "composer") {
        hostLayout = null;
        syncVisibility();
        publish();
      }
    },
    setHostDomDockState: (nextState) => {
      const s = nextState && typeof nextState === "object" ? nextState : {};
      const active = Boolean(s.active);
      const autoAvoid = s.autoAvoid !== false;
      const r = s.rect;
      const cleanRect = r && ["left", "top", "width", "height"].every((k) => typeof r[k] === "number" && Number.isFinite(r[k]))
        ? {
            left: Math.round(r.left),
            top: Math.round(r.top),
            width: Math.round(r.width),
            height: Math.round(r.height),
            innerWidth: typeof r.innerWidth === "number" && Number.isFinite(r.innerWidth) ? Math.round(r.innerWidth) : (hostComposerRect?.innerWidth || 1200),
            innerHeight: typeof r.innerHeight === "number" && Number.isFinite(r.innerHeight) ? Math.round(r.innerHeight) : (hostComposerRect?.innerHeight || 800),
          }
        : null;
      const next = { active, rect: cleanRect, autoAvoid };
      if (JSON.stringify(next) === JSON.stringify(hostDomDockState)) return;
      hostDomDockState = next;
      const effectiveDock = settings.get("dockLock") || settings.get("hostDock");
      if (effectiveDock === "composer") {
        hostLayout = null;
        syncVisibility();
        publish();
      }
    },
    copyCompactPrompt,
    previewReaction: () => send("widget:reaction", {}),
    refresh: () => { adapter.scan(); quotaAdapter.tick(); contextMonitor.scan(); publish(); },
    openNativeQuota: () => quotaAdapter.openNativeQuota().catch(() => {}),
    getScreenChatState,
    updateScreenChatSettings: (patch = {}) => {
      const next = {};
      if ("enabled" in patch) next.screenChatEnabled = Boolean(patch.enabled);
      if ("autoEnabled" in patch) next.screenChatAutoEnabled = Boolean(patch.autoEnabled);
      if ("tone" in patch) next.screenChatTone = patch.tone;
      if ("seconds" in patch) next.screenChatSeconds = patch.seconds;
      if ("scope" in patch) next.screenCaptureScope = patch.scope;
      apply(next);
      return getScreenChatState();
    },
    triggerScreenChat: async () => {
      if (!settings.get("screenChatEnabled")) return getScreenChatState();
      syncScreenChat();
      await ensureScreenChat().run("", { reason: "manual", forceFresh: true });
      return getScreenChatState();
    },
    replyScreenChat: async (text) => {
      if (!settings.get("screenChatEnabled")) return getScreenChatState();
      syncScreenChat();
      await ensureScreenChat().run(String(text || ""), { reason: "reply", forceFresh: true });
      return getScreenChatState();
    },
    dismissScreenChat: () => {
      screenChat?.dismiss?.();
      return getScreenChatState();
    },
    resetScreenChatSession: () => {
      screenChat?.resetSession?.("manual");
      return getScreenChatState();
    },
    clearScreenChatMemory: async () => {
      if (!screenChat) {
        const { ScreenChat } = require("../domain/screen-chat.cjs");
        const tmp = new ScreenChat({ dataDir: path.join(dataDir, "agy-soul"), capture: async () => null, isAvailable: () => false, onUpdate: () => {} });
        await tmp.clearMemory();
        return { cleared: true, state: getScreenChatState() };
      }
      await screenChat.clearMemory();
      return { cleared: true, state: getScreenChatState() };
    },
  };
}

module.exports = { createCatWidgetService };
