/**
 * UnifiedCyberEventBus: Single-source-of-truth event router in Electron main process
 * normalizing signals from SQLite ContextMonitor, TranscriptAdapter, CDP reverse bridge,
 * and Hub actions for all Cyber Labs universes.
 */

const { EventEmitter } = require("node:events");

class UnifiedCyberEventBus extends EventEmitter {
  constructor(options = {}) {
    super();
    this.setMaxListeners(32);
    this.minPulseIntervalMs = typeof options.minPulseIntervalMs === "number" ? options.minPulseIntervalMs : 32;
    this.now = typeof options.now === "function" ? options.now : () => Date.now();
    this._lastPulseAt = 0;
    this._lastContextLevel = "normal";
    this._anyListeners = new Set();
  }

  _dispatch(type, payload) {
    this.emit(type, payload);
    for (const fn of this._anyListeners) {
      try {
        fn(type, payload);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  onAny(listener) {
    if (typeof listener !== "function") return () => {};
    this._anyListeners.add(listener);
    return () => {
      this._anyListeners.delete(listener);
    };
  }

  emitAgentPhase(phase, extra = {}) {
    const clean = ["thinking", "idle", "error", "offline"].includes(phase) ? phase : "offline";
    this._dispatch("agent:phase", { phase: clean, ts: this.now(), ...extra });
  }

  emitTool(evt = {}) {
    const toolName = String(evt.toolName || evt.name || "unknown");
    let kind = "other";
    if (/read|view|list|glob/i.test(toolName)) kind = "read";
    else if (/edit|write|patch|create/i.test(toolName)) kind = "write";
    else if (/run|exec|command|bash|powershell/i.test(toolName)) kind = "exec";
    else if (/search|grep/i.test(toolName)) kind = "search";
    else if (/subagent|swarm|workflow/i.test(toolName)) kind = "subagent";

    this._dispatch("agent:tool", {
      toolName,
      kind,
      filePath: evt.filePath ? String(evt.filePath) : null,
      exitCode: typeof evt.exitCode === "number" ? evt.exitCode : null,
      ts: this.now(),
    });
  }

  emitContext(snap = {}) {
    if (!snap || !snap.online) return;
    const level = snap.level === "critical" ? "critical" : snap.level === "warn" ? "warn" : "normal";
    const changed = level !== this._lastContextLevel;
    const prevLevel = this._lastContextLevel;
    this._lastContextLevel = level;
    const payload = {
      level,
      prevLevel,
      changed,
      percent: Number(snap.contextPercent || 0),
      cacheHitPercent: typeof snap.cacheHitPercent === "number" ? snap.cacheHitPercent : null,
      compacted: Boolean(snap.compacted),
      ts: this.now(),
    };
    this._dispatch("context:update", payload);
    if (changed || level === "critical") {
      this._dispatch("context:threshold", payload);
    }
    if (snap.compacted) {
      this.triggerCompactSingularity({ source: "transcript", percent: payload.percent });
    }
  }

  emitHostSignal(signal = {}) {
    if (!signal || typeof signal !== "object") return;
    const now = this.now();
    if (signal.kind === "combo") {
      if (this.minPulseIntervalMs > 0 && now - this._lastPulseAt < this.minPulseIntervalMs && (signal.count || 0) % 50 !== 0) {
        return;
      }
      this._lastPulseAt = now;
      this._dispatch("host:combo", {
        count: Math.max(0, Math.round(Number(signal.count || 0))),
        source: signal.source || "keystroke",
        ts: now,
      });
    } else if (signal.kind === "anchors") {
      this._dispatch("host:anchors", {
        composerRect: signal.composerRect || null,
        scrollbarRect: signal.scrollbarRect || null,
        toastRect: signal.toastRect || null,
        ts: now,
      });
    }
  }

  triggerCompactSingularity(meta = {}) {
    this._dispatch("effect:blackhole", {
      source: meta.source || "manual",
      ts: this.now(),
      ...meta,
    });
  }

  emitStardustDrop(drop = {}) {
    this._dispatch("stardust:drop", { ts: this.now(), ...drop });
  }
}

module.exports = { UnifiedCyberEventBus };
