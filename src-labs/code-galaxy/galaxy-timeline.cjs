/**
 * Universe 6: Galaxy Timeline Recorder & 15-Second Timelapse Reel Planner.
 * Records real-time file read/write/exec events in memory (bounded ring buffer)
 * and compresses any coding session (e.g., 2 hours) into a crisp 15,000ms replay schedule.
 */

const MAX_TIMELINE_EVENTS = 600;

class GalaxyTimelineRecorder {
  constructor() {
    this.events = [];
    this.startedAt = Date.now();
  }

  recordEvent(evt = {}) {
    const kind = ["read", "write", "exec", "exec-error", "subagent", "search"].includes(evt.kind)
      ? evt.kind
      : "read";
    const entry = {
      ts: typeof evt.ts === "number" && Number.isFinite(evt.ts) ? evt.ts : Date.now(),
      kind,
      source: evt.source ? String(evt.source) : null,
      target: evt.target || evt.relPath ? String(evt.target || evt.relPath) : null,
    };
    this.events.push(entry);
    if (this.events.length > MAX_TIMELINE_EVENTS) {
      this.events.shift();
    }
    return entry;
  }

  clear() {
    this.events.length = 0;
    this.startedAt = Date.now();
  }

  buildReelPlan(durationMs = 15000) {
    const dur = Math.max(3000, Math.min(60000, Math.round(Number(durationMs || 15000))));
    const list = [...this.events].sort((a, b) => a.ts - b.ts);
    const touched = new Set();
    let writeCount = 0;
    let readCount = 0;

    for (const ev of list) {
      if (ev.source) touched.add(ev.source);
      if (ev.target) touched.add(ev.target);
      if (ev.kind === "write") writeCount++;
      else if (ev.kind === "read") readCount++;
    }

    if (!list.length) {
      return {
        durationMs: dur,
        keyframes: [],
        stats: {
          eventCount: 0,
          writeCount: 0,
          readCount: 0,
          touchedFilesCount: 0,
        },
      };
    }

    const minTs = list[0].ts;
    const maxTs = list[list.length - 1].ts;
    const span = Math.max(1, maxTs - minTs);
    // Leave 900ms intro & 1400ms outro hold in the 15s video so the finale battle card shines!
    const activeWindow = Math.max(1000, dur - 2300);

    const keyframes = list.map((ev, idx) => {
      const ratio = list.length === 1 ? 0.5 : span > 50 ? (ev.ts - minTs) / span : idx / (list.length - 1);
      return {
        offsetMs: Math.min(dur, Math.round(900 + ratio * activeWindow)),
        kind: ev.kind,
        source: ev.source,
        target: ev.target,
      };
    });

    return {
      durationMs: dur,
      keyframes,
      stats: {
        eventCount: list.length,
        writeCount,
        readCount,
        touchedFilesCount: touched.size,
      },
    };
  }
}

module.exports = {
  MAX_TIMELINE_EVENTS,
  GalaxyTimelineRecorder,
};
