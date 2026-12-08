// Ported in part from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Cat-Widget/src/domain/ledger.cjs) under MIT License.
const fs = require("node:fs");
const { readJson, writeJson } = require("../../../shared/storage.cjs");
const validCount = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
function parseLocalDateStrict(value) {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  // Use local noon so DST spring-forward/fall-back never shifts calendar day boundaries.
  const dt = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return null;
  return dt;
}
function isValidLocalDate(value) {
  return parseLocalDateStrict(value) !== null;
}
function sumRecords(rows) {
  let prompt = 0, cache = 0, output = 0, total = 0;
  let missP = false, missC = false, missO = false, missT = false, steps = 0, partial = false;
  for (const row of rows) {
    steps++;
    if (row.tokens.input === null) { missP = true; partial = true; } else prompt += row.tokens.input;
    if (row.tokens.cache === null) { missC = true; partial = true; } else cache += row.tokens.cache;
    if (row.tokens.output === null) { missO = true; partial = true; } else output += row.tokens.output;
    if (row.tokens.total === null) { missT = true; partial = true; } else total += row.tokens.total;
  }
  const safe = (v, missing) => (!steps || missing || !Number.isSafeInteger(v)) ? null : v;
  return {
    tokens: { prompt: safe(prompt, missP), cache: safe(cache, missC), output: safe(output, missO), total: safe(total, missT) },
    steps,
    partial
  };
}
function makeRecord(step, sessionId, previous) {
  if (!Number.isSafeInteger(step?.step_index) || step.step_index < 0 || step.status !== "DONE") return null;
  if (typeof sessionId !== "string" || !sessionId || sessionId.length > 256) return null;
  if (typeof step.created_at !== "string" || !step.created_at.trim()) return null;
  const date = new Date(step.created_at);
  if (!Number.isFinite(date.getTime())) return null;
  const tokens = {
    input: previous?.tokens.input ?? validCount(step.input_tokens),
    cache: previous?.tokens.cache ?? validCount(step.cache_read_tokens),
    output: previous?.tokens.output ?? validCount(step.output_tokens)
  };
  if (Object.values(tokens).every(value => value === null)) return null;
  tokens.total = Object.values(tokens).every(value => value !== null)
    ? tokens.input + tokens.cache + tokens.output : null;
  if (!Number.isSafeInteger(tokens.total)) tokens.total = null;
  return {
    id: sessionId + ":" + step.step_index, sessionId, stepIndex: step.step_index,
    timestamp: previous?.timestamp || date.toISOString(),
    date: localDate(previous ? new Date(previous.timestamp) : date),
    tokens,
    model: typeof step.model === "string" ? step.model.slice(0, 128) : (previous?.model || null),
    turnCost: null, status: "DONE", kind: "model-step", quality: "observed"
  };
}
class UsageLedger {
  constructor(options = {}) {
    this.storagePath = options.storagePath || null;
    this.now = options.now || (() => new Date());
    this.records = new Map();
    this._byDate = new Map();
    this.quotaRemainingPercent = null;
    this._latest = null;
    this._snapshotCache = new Map();
    this.loaded = !this.storagePath;
    this._loading = null;
    if (this.storagePath && !options.deferLoad) this.loadSync();
  }
  _ingest(stored) {
    for (const row of Array.isArray(stored?.records) ? stored.records : []) {
      if (!row || typeof row !== "object") continue;
      const record = makeRecord({
        model: row.model,
        step_index: row.stepIndex, status: row.status, created_at: row.timestamp,
        input_tokens: row.tokens?.input, cache_read_tokens: row.tokens?.cache,
        output_tokens: row.tokens?.output
      }, row.sessionId);
      if (record && record.id === row.id && !this.records.has(record.id)) {
        this.records.set(record.id, record);
        this._indexByDate(record);
        if (!this._latest || record.timestamp.localeCompare(this._latest.timestamp) >= 0) this._latest = record;
      }
    }
    this._snapshotCache.clear();
  }
  loadSync() {
    if (this.loaded || !this.storagePath) return;
    this._ingest(readJson(this.storagePath, { records: [] }));
    this.loaded = true;
  }
  async load() {
    if (this.loaded || !this.storagePath) return;
    if (this._loading) return this._loading;
    this._loading = (async () => {
      try {
        const raw = await fs.promises.readFile(this.storagePath, "utf8");
        const parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
        this._ingest(parsed);
      } catch {
        try { this._ingest(readJson(this.storagePath, { records: [] })); } catch {}
      } finally {
        this.loaded = true;
        this._loading = null;
      }
    })();
    return this._loading;
  }
  _indexByDate(record, previousDate = null) {
    if (previousDate && previousDate !== record.date) {
      const prevBucket = this._byDate.get(previousDate);
      if (prevBucket) {
        prevBucket.delete(record.id);
        if (prevBucket.size === 0) this._byDate.delete(previousDate);
      }
    }
    let bucket = this._byDate.get(record.date);
    if (!bucket) {
      bucket = new Map();
      this._byDate.set(record.date, bucket);
    }
    bucket.set(record.id, record);
  }
  recordStep(step, sessionId = step?.sessionId || "local") {
    const previous = this.records.get(sessionId + ":" + step?.step_index);
    const record = makeRecord(step, sessionId, previous);
    if (!record) return null;
    if (previous && previous.model === record.model && JSON.stringify(previous.tokens) === JSON.stringify(record.tokens)) return null;
    this.records.set(record.id, record);
    this._indexByDate(record, previous?.date || null);
    if (!this._latest || record.id === this._latest.id || record.timestamp.localeCompare(this._latest.timestamp) >= 0) {
      this._latest = record;
    }
    this._snapshotCache.clear();
    // Fill late numeric metadata without another completion bubble or sound.
    return previous ? { ...record, updated: true } : record;
  }
  save() {
    if (!this.storagePath) return;
    if (!this.loaded) this.loadSync();
    const cutoff = this.now().getTime() - 90 * 86400000;
    writeJson(this.storagePath, {
      schemaVersion: 2,
      records: [...this.records.values()].filter(row => new Date(row.timestamp).getTime() >= cutoff)
    });
  }
  calculateTurnCost() { return null; }
  getQuotaStatus() {
    const value = this.quotaRemainingPercent;
    const known = typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
    return {
      display: known ? Math.round(value) + "%" : "—", value: known ? value : null,
      status: known ? (value <= 20 ? "critical" : "normal") : "unknown", isKnown: known,
      source: known ? "手动记录 · 非服务端" : "尚未读取真实额度",
      quality: known ? "manual" : "unknown", ariaValueNow: known ? value : null
    };
  }
  getSnapshot(days = 7, endDate = "") {
    const today = localDate(this.now());
    const rawDays = days === null || days === undefined || days === "" ? 7 : Number(days);
    const clampedDays = Number.isFinite(rawDays) ? Math.max(1, Math.min(90, Math.round(rawDays))) : 7;
    const parsedEnd = typeof endDate === "string" && endDate.trim() ? parseLocalDateStrict(endDate) : null;
    const resolvedEndDt = parsedEnd || parseLocalDateStrict(today);
    const resolvedEndDate = localDate(resolvedEndDt);
    const cacheKey = today + "|" + clampedDays + "|" + resolvedEndDate;
    let cached = this._snapshotCache.get(cacheKey);
    if (!cached) {
      const todayRows = this._byDate.get(today)?.values() || [];
      const todaySum = sumRecords(todayRows);
      const multiRows = [];
      let startDate = resolvedEndDate;
      for (let i = 0; i < clampedDays; i++) {
        const d = new Date(resolvedEndDt.getFullYear(), resolvedEndDt.getMonth(), resolvedEndDt.getDate() - i, 12, 0, 0, 0);
        const dateKey = localDate(d);
        if (i === clampedDays - 1) startDate = dateKey;
        const dayBucket = this._byDate.get(dateKey);
        if (dayBucket) {
          for (const row of dayBucket.values()) multiRows.push(row);
        }
      }
      const multiSum = sumRecords(multiRows);
      const todayDt = parseLocalDateStrict(today) || this.now();
      const last15Days = [];
      let last15TotalTokens = 0;
      let last15MaxTokens = 0;
      for (let i = 14; i >= 0; i--) {
        const d = new Date(todayDt.getFullYear(), todayDt.getMonth(), todayDt.getDate() - i, 12, 0, 0, 0);
        const key = localDate(d);
        const bucket = this._byDate.get(key);
        let newAndOutputTokens = 0;
        let cacheRead = 0;
        let steps = 0;
        const sessions = new Set();
        if (bucket) {
          for (const row of bucket.values()) {
            newAndOutputTokens += (row.tokens.input ?? 0) + (row.tokens.output ?? 0);
            cacheRead += row.tokens.cache ?? 0;
            steps += 1;
            sessions.add(row.sessionId);
          }
        }
        const totalTokens = newAndOutputTokens + cacheRead;
        last15TotalTokens += totalTokens;
        if (totalTokens > last15MaxTokens) last15MaxTokens = totalTokens;
        last15Days.push({
          date: key,
          shortLabel: `${d.getMonth() + 1}/${d.getDate()}`,
          isToday: i === 0,
          totalTokens,
          newAndOutputTokens,
          cacheRead,
          steps,
          conversations: sessions.size,
        });
      }
      cached = {
        activity: { last15Days, last15TotalTokens, last15MaxTokens },
        date: today,
        todayTokens: todaySum.tokens,
        todaySteps: todaySum.steps,
        todayTurns: null,
        todayCost: null,
        multiDayTokens: multiSum.tokens,
        multiDaySteps: multiSum.steps,
        multiDayPartial: multiSum.partial,
        multiDayRange: { days: clampedDays, startDate, endDate: resolvedEndDate },
        accountBalance: null,
        latest: this._latest,
        partial: todaySum.partial,
        isDemoMode: false
      };
      if (this._snapshotCache.size >= 16) this._snapshotCache.clear();
      this._snapshotCache.set(cacheKey, cached);
    }
    return {
      ...cached,
      todayTokens: { ...cached.todayTokens },
      multiDayTokens: { ...cached.multiDayTokens },
      multiDayRange: { ...cached.multiDayRange },
      quota: this.getQuotaStatus()
    };
  }
  get todayTotalTokens() { return this.getSnapshot().todayTokens.total; }
}
module.exports = { UsageLedger, localDate, validCount, parseLocalDateStrict, isValidLocalDate };
