/**
 * @file Antigravity-tools · Local Cron & Interval Prompt Scheduler (zero external dependencies, CommonJS).
 * Stores schedules atomically inside `<dataDir>/scheduled-tasks.json`.
 * Zero background timers when no task is enabled; pauses cleanly when Antigravity host is disconnected.
 */

const { randomBytes } = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { readJson, writeJson } = require('./storage.cjs');

const MAX_TASKS = 50;
const MAX_PROMPT_CHARS = 16_000;
const MAX_NAME_CHARS = 80;
const SCHEDULED_TASKS_FILE = 'scheduled-tasks.json';

function parseCronField(rawToken, minVal, maxVal, { mapSevenToZero = false } = {}) {
  const token = String(rawToken || '').trim();
  if (!token) return null;
  const out = new Set();
  const segments = token.split(',');
  const restricted = token !== '*';

  for (const seg of segments) {
    const part = seg.trim();
    if (!part) return null;
    const slashParts = part.split('/');
    if (slashParts.length > 2) return null;

    let step = 1;
    if (slashParts.length === 2) {
      if (!/^\d+$/.test(slashParts[1])) return null;
      step = Number.parseInt(slashParts[1], 10);
      if (!Number.isInteger(step) || step <= 0 || step > (maxVal - minVal + 1)) return null;
    }

    const base = slashParts[0];
    let start;
    let end;
    if (base === '*') {
      start = minVal;
      end = maxVal;
    } else if (base.includes('-')) {
      const rangeParts = base.split('-');
      if (rangeParts.length !== 2 || !/^\d+$/.test(rangeParts[0]) || !/^\d+$/.test(rangeParts[1])) {
        return null;
      }
      start = Number.parseInt(rangeParts[0], 10);
      end = Number.parseInt(rangeParts[1], 10);
      if (start < minVal || end > maxVal || start > end) return null;
    } else {
      if (!/^\d+$/.test(base)) return null;
      start = Number.parseInt(base, 10);
      if (start < minVal || start > maxVal) return null;
      end = slashParts.length === 2 ? maxVal : start;
    }

    for (let v = start; v <= end; v += step) {
      out.add(mapSevenToZero && v === 7 ? 0 : v);
    }
  }

  return out.size > 0 ? { values: out, restricted } : null;
}

function validateCronExpression(rawExpr) {
  const normalized = String(rawExpr || '').trim().replace(/\s+/g, ' ');
  if (!normalized) return { ok: false, error: '请输入 5 段式 Cron 表达式（例如：0 9 * * 1-5）' };
  const parts = normalized.split(' ');
  if (parts.length !== 5) {
    return { ok: false, error: 'Cron 表达式必须包含 5 个字段（分 时 日 月 周）' };
  }
  const minute = parseCronField(parts[0], 0, 59);
  const hour = parseCronField(parts[1], 0, 23);
  const dom = parseCronField(parts[2], 1, 31);
  const month = parseCronField(parts[3], 1, 12);
  const dow = parseCronField(parts[4], 0, 7, { mapSevenToZero: true });
  if (!minute || !hour || !dom || !month || !dow) {
    return { ok: false, error: 'Cron 表达式语法无效，请检查各字段取值范围' };
  }
  return {
    ok: true,
    normalized,
    fields: { minute, hour, dom, month, dow },
  };
}

function matchesCronParsed(fields, date) {
  if (!fields || !(date instanceof Date)) return false;
  const mon = date.getMonth() + 1;
  if (!fields.month.values.has(mon)) return false;

  const domHit = fields.dom.values.has(date.getDate());
  const dowHit = fields.dow.values.has(date.getDay());
  const dayMatch = (fields.dom.restricted && fields.dow.restricted)
    ? (domHit || dowHit)
    : (domHit && dowHit);
  if (!dayMatch) return false;

  if (!fields.hour.values.has(date.getHours())) return false;
  return fields.minute.values.has(date.getMinutes());
}

function matchesCronDate(exprOrParsed, date) {
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return false;
  if (typeof exprOrParsed === 'string') {
    const parsed = validateCronExpression(exprOrParsed);
    if (!parsed.ok) return false;
    return matchesCronParsed(parsed.fields, dt);
  }
  return matchesCronParsed(exprOrParsed?.fields || exprOrParsed, dt);
}

function computeNextRunAt(task, fromMs = Date.now()) {
  const base = Number.isFinite(fromMs) ? Math.trunc(fromMs) : Date.now();
  if (!task || typeof task !== 'object') return null;

  if (task.mode !== 'cron') {
    const mins = Math.max(1, Math.min(1440, Math.round(Number(task.intervalMinutes) || 30)));
    return base + mins * 60_000;
  }

  const parsed = validateCronExpression(task.cronExpr || '*/30 * * * *');
  if (!parsed.ok) return null;
  const f = parsed.fields;

  let cursorMs = Math.floor(base / 60_000) * 60_000 + 60_000;
  const maxCursorMs = cursorMs + 366 * 24 * 60 * 60_000;

  while (cursorMs <= maxCursorMs) {
    const dt = new Date(cursorMs);
    if (!f.month.values.has(dt.getMonth() + 1)) {
      const nextMonth = new Date(dt.getFullYear(), dt.getMonth() + 1, 1, 0, 0, 0, 0);
      cursorMs = nextMonth.getTime();
      continue;
    }
    const domHit = f.dom.values.has(dt.getDate());
    const dowHit = f.dow.values.has(dt.getDay());
    const dayOk = (f.dom.restricted && f.dow.restricted) ? (domHit || dowHit) : (domHit && dowHit);
    if (!dayOk) {
      const nextDay = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1, 0, 0, 0, 0);
      cursorMs = nextDay.getTime();
      continue;
    }
    if (!f.hour.values.has(dt.getHours())) {
      const nextHour = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), dt.getHours() + 1, 0, 0, 0);
      cursorMs = nextHour.getTime();
      continue;
    }
    if (f.minute.values.has(dt.getMinutes())) {
      return cursorMs;
    }
    cursorMs += 60_000;
  }
  return null;
}

function createScheduledTaskManager(options = {}) {
  const dataDir = options.dataDir
    ? path.resolve(options.dataDir)
    : path.join(os.homedir(), '.antigravity-tools');
  const storePath = options.storePath
    ? path.resolve(options.storePath)
    : path.join(dataDir, SCHEDULED_TASKS_FILE);
  const isHostConnected = typeof options.isHostConnected === 'function' ? options.isHostConnected : () => false;
  const onExecuteTask = typeof options.onExecuteTask === 'function' ? options.onExecuteTask : async () => ({ ok: false, error: 'No executor' });
  const onChange = typeof options.onChange === 'function' ? options.onChange : null;
  const nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();
  const tickMs = Math.max(1000, Number(options.tickMs) || 15_000);

  let tasks = [];
  let timer = null;
  let started = false;
  let ticking = false;

  function sanitizeTask(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const prompt = String(raw.prompt || '').trim().slice(0, MAX_PROMPT_CHARS);
    if (!prompt) return null;
    const mode = raw.mode === 'cron' ? 'cron' : 'interval';
    const intervalMinutes = Math.max(1, Math.min(1440, Math.round(Number(raw.intervalMinutes) || 30)));
    const cronExpr = mode === 'cron' ? String(raw.cronExpr || '*/30 * * * *').trim() : '*/30 * * * *';
    if (mode === 'cron' && !validateCronExpression(cronExpr).ok) return null;

    const id = typeof raw.id === 'string' && /^[a-z0-9_-]{4,64}$/i.test(raw.id)
      ? raw.id
      : `task-${randomBytes(4).toString('hex')}`;
    const enabled = Boolean(raw.enabled);
    const now = nowFn();
    const nextRunAt = enabled
      ? (Number.isFinite(Number(raw.nextRunAt)) && Number(raw.nextRunAt) > 0
        ? Math.trunc(Number(raw.nextRunAt))
        : computeNextRunAt({ mode, intervalMinutes, cronExpr }, now))
      : null;

    return {
      id,
      name: String(raw.name || '').trim().slice(0, MAX_NAME_CHARS) || '定时提示词任务',
      prompt,
      mode,
      intervalMinutes,
      cronExpr,
      enabled,
      pauseWhenHostOffline: raw.pauseWhenHostOffline !== false,
      pausedByOffline: Boolean(raw.pausedByOffline),
      lastRunAt: Number.isFinite(Number(raw.lastRunAt)) ? Math.trunc(Number(raw.lastRunAt)) : null,
      nextRunAt,
      runCount: Math.max(0, Math.trunc(Number(raw.runCount) || 0)),
      lastStatus: typeof raw.lastStatus === 'string' ? raw.lastStatus.slice(0, 32) : (enabled ? 'idle' : 'disabled'),
      lastError: typeof raw.lastError === 'string' ? raw.lastError.slice(0, 200) : '',
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Math.trunc(Number(raw.createdAt)) : now,
    };
  }

  function load() {
    const raw = readJson(storePath, { schemaVersion: 1, tasks: [] });
    const list = Array.isArray(raw?.tasks) ? raw.tasks : [];
    tasks = list.map(sanitizeTask).filter(Boolean).slice(0, MAX_TASKS);
  }

  function save() {
    writeJson(storePath, {
      schemaVersion: 1,
      updatedAt: nowFn(),
      tasks,
    });
  }

  function syncTimer() {
    const needsTimer = started && tasks.some((t) => t.enabled);
    if (needsTimer && !timer) {
      timer = setInterval(() => {
        tick().catch(() => {});
      }, tickMs);
      timer.unref?.();
    } else if (!needsTimer && timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  load();

  function listTasks() {
    return tasks.map((t) => ({ ...t }));
  }

  function getSnapshot() {
    const hostOnline = Boolean(isHostConnected());
    return {
      hostOnline,
      enabledCount: tasks.filter((t) => t.enabled).length,
      pausedCount: tasks.filter((t) => t.enabled && t.pausedByOffline).length,
      totalCount: tasks.length,
      storePath,
      tasks: listTasks(),
    };
  }

  function emitChanged() {
    if (onChange) {
      try { onChange(getSnapshot()); } catch {}
    }
  }

  function addTask(input = {}) {
    if (tasks.length >= MAX_TASKS) {
      return { ok: false, error: `最多支持 ${MAX_TASKS} 个定时任务`, snapshot: getSnapshot() };
    }
    const prompt = String(input.prompt || '').trim().slice(0, MAX_PROMPT_CHARS);
    if (!prompt) {
      return { ok: false, error: '请输入定时执行的提示词内容', snapshot: getSnapshot() };
    }
    const mode = input.mode === 'cron' ? 'cron' : 'interval';
    const cronCheck = mode === 'cron' ? validateCronExpression(input.cronExpr) : null;
    if (mode === 'cron' && !cronCheck.ok) {
      return { ok: false, error: cronCheck.error, snapshot: getSnapshot() };
    }
    const intervalMinutes = Math.max(1, Math.min(1440, Math.round(Number(input.intervalMinutes) || 30)));
    const enabled = Boolean(input.enabled);
    const now = nowFn();
    const task = sanitizeTask({
      id: `task-${randomBytes(4).toString('hex')}`,
      name: String(input.name || '').trim() || `定时任务 #${tasks.length + 1}`,
      prompt,
      mode,
      intervalMinutes,
      cronExpr: mode === 'cron' ? cronCheck.normalized : '*/30 * * * *',
      enabled,
      pauseWhenHostOffline: input.pauseWhenHostOffline !== false,
      nextRunAt: enabled ? computeNextRunAt({ mode, intervalMinutes, cronExpr: cronCheck?.normalized }, now) : null,
      createdAt: now,
    });
    tasks.push(task);
    save();
    syncTimer();
    emitChanged();
    return { ok: true, task: { ...task }, snapshot: getSnapshot() };
  }

  function updateTask(id, patch = {}) {
    const target = tasks.find((t) => t.id === id);
    if (!target) return { ok: false, error: '任务不存在', snapshot: getSnapshot() };
    if (typeof patch.name === 'string' && patch.name.trim()) {
      target.name = patch.name.trim().slice(0, MAX_NAME_CHARS);
    }
    if (typeof patch.prompt === 'string' && patch.prompt.trim()) {
      target.prompt = patch.prompt.trim().slice(0, MAX_PROMPT_CHARS);
    }
    if (patch.mode === 'cron' || patch.mode === 'interval') {
      target.mode = patch.mode;
    }
    if (patch.intervalMinutes !== undefined) {
      target.intervalMinutes = Math.max(1, Math.min(1440, Math.round(Number(patch.intervalMinutes) || target.intervalMinutes)));
    }
    if (patch.cronExpr !== undefined && target.mode === 'cron') {
      const chk = validateCronExpression(patch.cronExpr);
      if (!chk.ok) return { ok: false, error: chk.error, snapshot: getSnapshot() };
      target.cronExpr = chk.normalized;
    }
    if (typeof patch.enabled === 'boolean') {
      target.enabled = patch.enabled;
      target.pausedByOffline = false;
      target.lastStatus = patch.enabled ? 'idle' : 'disabled';
      target.nextRunAt = patch.enabled ? computeNextRunAt(target, nowFn()) : null;
    }
    save();
    syncTimer();
    emitChanged();
    return { ok: true, task: { ...target }, snapshot: getSnapshot() };
  }

  function toggleTask(id, enabled) {
    const target = tasks.find((t) => t.id === id);
    if (!target) return { ok: false, error: '任务不存在', snapshot: getSnapshot() };
    const nextEn = typeof enabled === 'boolean' ? enabled : !target.enabled;
    return updateTask(id, { enabled: nextEn });
  }

  function deleteTask(id) {
    const before = tasks.length;
    tasks = tasks.filter((t) => t.id !== id);
    if (tasks.length === before) return { ok: false, error: '任务不存在', snapshot: getSnapshot() };
    save();
    syncTimer();
    emitChanged();
    return { ok: true, snapshot: getSnapshot() };
  }

  async function executeSingleTask(target, { manual = false } = {}) {
    const now = nowFn();
    if (target.pauseWhenHostOffline !== false && !isHostConnected()) {
      target.pausedByOffline = true;
      target.lastStatus = 'paused-offline';
      target.lastError = '宿主未连接，已安全暂停';
      return { ok: false, paused: true, error: target.lastError };
    }
    target.pausedByOffline = false;
    try {
      const execRes = await onExecuteTask({ ...target, manual });
      target.lastRunAt = now;
      target.runCount += 1;
      if (execRes === false || execRes?.ok === false) {
        target.lastStatus = 'error';
        target.lastError = String(execRes?.error || execRes?.reason || '宿主投递未完成');
      } else {
        target.lastStatus = 'ok';
        target.lastError = '';
      }
      if (target.enabled) {
        target.nextRunAt = computeNextRunAt(target, now);
      }
      return { ok: target.lastStatus === 'ok', result: execRes };
    } catch (err) {
      target.lastRunAt = now;
      target.runCount += 1;
      target.lastStatus = 'error';
      target.lastError = String(err?.message || err);
      if (target.enabled) {
        target.nextRunAt = computeNextRunAt(target, now);
      }
      return { ok: false, error: target.lastError };
    }
  }

  async function runNow(id) {
    const target = tasks.find((t) => t.id === id);
    if (!target) return { ok: false, error: '任务不存在', snapshot: getSnapshot() };
    const exec = await executeSingleTask(target, { manual: true });
    save();
    emitChanged();
    return { ...exec, task: { ...target }, snapshot: getSnapshot() };
  }

  async function tick() {
    if (ticking) return { ok: true, skipped: true };
    ticking = true;
    try {
      const now = nowFn();
      const online = Boolean(isHostConnected());
      let changed = false;

      for (const task of tasks) {
        if (!task.enabled) continue;
        if (task.pauseWhenHostOffline !== false && !online) {
          if (task.nextRunAt && now >= task.nextRunAt) {
            if (!task.pausedByOffline || task.lastStatus !== 'paused-offline') {
              task.pausedByOffline = true;
              task.lastStatus = 'paused-offline';
              task.lastError = '宿主未连接，已安全暂停';
              changed = true;
            }
          }
          continue;
        }

        if (task.pausedByOffline) {
          task.pausedByOffline = false;
          task.lastError = '';
          if (task.lastStatus === 'paused-offline') task.lastStatus = 'idle';
          changed = true;
        }

        if (task.nextRunAt && now >= task.nextRunAt) {
          await executeSingleTask(task, { manual: false });
          changed = true;
        }
      }

      if (changed) {
        save();
        emitChanged();
      }
      return { ok: true, changed, snapshot: getSnapshot() };
    } finally {
      ticking = false;
    }
  }

  function start() {
    started = true;
    syncTimer();
    return getSnapshot();
  }

  function stop() {
    started = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    listTasks,
    getSnapshot,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    runNow,
    tick,
    start,
    stop,
  };
}

module.exports = {
  MAX_TASKS,
  MAX_PROMPT_CHARS,
  SCHEDULED_TASKS_FILE,
  validateCronExpression,
  matchesCronDate,
  computeNextRunAt,
  createScheduledTaskManager,
};
