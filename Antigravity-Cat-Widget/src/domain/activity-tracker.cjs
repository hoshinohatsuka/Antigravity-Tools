const path = require("node:path");
const { readJson, writeJson } = require("../../../shared/storage.cjs");
const { localDate } = require("./ledger.cjs");

const VALID_PHASES = new Set(["offline", "idle", "thinking", "error"]);
const DEFAULT_MAX_TURN_MS = 30 * 60 * 1000;

class AgentActivityTracker {
  constructor(options = {}) {
    this.storagePath = options.storagePath || null;
    this.now = options.now || (() => new Date());
    this.maxTurnMs = Number.isFinite(options.maxTurnMs) && options.maxTurnMs > 0
      ? options.maxTurnMs
      : DEFAULT_MAX_TURN_MS;

    const nowDateObj = this.now();
    const today = localDate(nowDateObj);
    const nowMs = nowDateObj.getTime();

    this.date = today;
    this.phase = "offline";
    this.phaseStartedAt = nowMs;
    this.todayThinkingMs = 0;
    this.todayTurnsStarted = 0;
    this._saveTimer = null;

    if (this.storagePath) {
      const saved = readJson(this.storagePath, null);
      if (saved && saved.date === today) {
        if (Number.isFinite(saved.todayThinkingMs) && saved.todayThinkingMs >= 0) {
          this.todayThinkingMs = Math.round(saved.todayThinkingMs);
        }
        if (Number.isInteger(saved.todayTurnsStarted) && saved.todayTurnsStarted >= 0) {
          this.todayTurnsStarted = saved.todayTurnsStarted;
        }
      }
    }
  }

  _rolloverIfNeeded(nowDateObj) {
    const today = localDate(nowDateObj);
    const nowMs = nowDateObj.getTime();
    if (today === this.date) return false;
    this.date = today;
    this.todayThinkingMs = 0;
    this.todayTurnsStarted = 0;
    if (this.phase === "thinking") {
      this.phaseStartedAt = nowMs;
    }
    return true;
  }

  _scheduleSave() {
    if (!this.storagePath) return;
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this.save(), 1000);
    this._saveTimer.unref?.();
  }

  setPhase(nextPhase, options = {}) {
    if (options.historical === true) return this.phase;
    const phase = VALID_PHASES.has(nextPhase) ? nextPhase : "offline";
    const nowDateObj = this.now();
    const nowMs = nowDateObj.getTime();
    this._rolloverIfNeeded(nowDateObj);

    if (phase === this.phase) return this.phase;

    let dirty = false;
    if (this.phase === "thinking") {
      const delta = Math.max(0, Math.min(nowMs - this.phaseStartedAt, this.maxTurnMs));
      if (delta > 0) {
        this.todayThinkingMs += Math.round(delta);
        dirty = true;
      }
    }
    if (phase === "thinking") {
      this.todayTurnsStarted += 1;
      dirty = true;
    }
    this.phase = phase;
    this.phaseStartedAt = nowMs;
    if (dirty) this._scheduleSave();
    return this.phase;
  }

  getSnapshot(todayCompletedTurns = 0) {
    const nowDateObj = this.now();
    const nowMs = nowDateObj.getTime();
    const rolled = this._rolloverIfNeeded(nowDateObj);
    if (rolled) this._scheduleSave();
    const phaseElapsedMs = Math.max(0, nowMs - this.phaseStartedAt);
    const activeThinkingDelta = this.phase === "thinking"
      ? Math.min(phaseElapsedMs, this.maxTurnMs)
      : 0;
    return {
      date: this.date,
      phase: this.phase,
      phaseStartedAt: this.phaseStartedAt,
      phaseElapsedMs: Math.round(phaseElapsedMs),
      todayBaseThinkingMs: this.todayThinkingMs,
      todayThinkingMs: Math.round(this.todayThinkingMs + activeThinkingDelta),
      todayTurnsStarted: this.todayTurnsStarted,
      todayCompletedTurns: Math.max(0, Number(todayCompletedTurns) || 0),
    };
  }

  save() {
    clearTimeout(this._saveTimer);
    this._saveTimer = null;
    if (!this.storagePath) return false;
    const nowDateObj = this.now();
    this._rolloverIfNeeded(nowDateObj);
    const nowMs = nowDateObj.getTime();
    let persistThinkingMs = this.todayThinkingMs;
    if (this.phase === "thinking") {
      const delta = Math.max(0, Math.min(nowMs - this.phaseStartedAt, this.maxTurnMs));
      persistThinkingMs += Math.round(delta);
      this.todayThinkingMs = persistThinkingMs;
      this.phaseStartedAt = nowMs;
    }
    return writeJson(this.storagePath, {
      schemaVersion: 1,
      date: this.date,
      todayThinkingMs: persistThinkingMs,
      todayTurnsStarted: this.todayTurnsStarted,
    });
  }
}

module.exports = { AgentActivityTracker, DEFAULT_MAX_TURN_MS };
