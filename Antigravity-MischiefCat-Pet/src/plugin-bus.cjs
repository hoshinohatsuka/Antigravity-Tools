'use strict';

/**
 * @file Exception-isolated plugin bus and locked O(1) TaskRegistry.
 * Replaces desktop-pet global mutable static fields and unisolated event lists
 * with Object.freeze snapshots, per-listener try/catch guards, and cached task indices.
 */

const { Deck } = require('./math-engine.cjs');

const VALID_HOOKS = Object.freeze([
  'postModsLoaded',
  'preTick',
  'postTick',
  'onAction',
]);

function freezeSnapshot(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const copy = Array.isArray(obj) ? obj.map((x) => freezeSnapshot(x)) : { ...obj };
  if (!Array.isArray(copy)) {
    for (const k of Object.keys(copy)) {
      if (copy[k] && typeof copy[k] === 'object' && !Object.isFrozen(copy[k])) {
        copy[k] = freezeSnapshot(copy[k]);
      }
    }
  }
  return Object.freeze(copy);
}

function createPluginBus() {
  const listeners = new Map(VALID_HOOKS.map((h) => [h, new Set()]));
  let errorCount = 0;
  let lastError = null;

  function subscribe(hook, fn) {
    if (!listeners.has(hook) || typeof fn !== 'function') {
      return () => {};
    }
    const set = listeners.get(hook);
    set.add(fn);
    return () => {
      set.delete(fn);
    };
  }

  function emit(hook, payload = {}) {
    const set = listeners.get(hook);
    if (!set || set.size === 0) return { called: 0, errors: 0 };
    const snap = freezeSnapshot(payload);
    let called = 0;
    let errs = 0;
    for (const fn of [...set]) {
      called += 1;
      try {
        fn(snap);
      } catch (err) {
        errs += 1;
        errorCount += 1;
        lastError = err && err.message ? String(err.message) : String(err || 'unknown error');
      }
    }
    return { called, errors: errs };
  }

  function clear() {
    for (const set of listeners.values()) set.clear();
  }

  function getStats() {
    const counts = {};
    for (const [k, set] of listeners.entries()) counts[k] = set.size;
    return { errorCount, lastError, counts };
  }

  return { subscribe, emit, clear, getStats };
}

function createTaskRegistry() {
  const tasks = [];
  const byId = new Map();
  let locked = false;
  let randomPoolIds = [];
  let deck = new Deck(0);

  function register(taskDef) {
    if (locked) throw new Error('TaskRegistry is locked after initialization');
    const id = String(taskDef?.id || '').trim();
    if (!id) throw new Error('Task must declare non-empty id');
    if (byId.has(id)) throw new Error(`Duplicate task id: ${id}`);
    const entry = Object.freeze({
      id,
      shortName: String(taskDef?.shortName || id),
      canBePickedRandomly: taskDef?.canBePickedRandomly !== false,
      run: typeof taskDef?.run === 'function' ? taskDef.run : () => {},
    });
    const index = tasks.length;
    tasks.push(entry);
    byId.set(id, { index, entry });
    return index;
  }

  function lock(rng = Math.random) {
    locked = true;
    randomPoolIds = tasks.filter((t) => t.canBePickedRandomly).map((t) => t.id);
    deck = new Deck(randomPoolIds.length, rng);
  }

  function getById(id) {
    const rec = byId.get(String(id || ''));
    return rec ? rec.entry : null;
  }

  function getIndexById(id) {
    const rec = byId.get(String(id || ''));
    return rec ? rec.index : -1;
  }

  function getAllIds() {
    return tasks.map((t) => t.id);
  }

  function pickRandomId() {
    if (randomPoolIds.length === 0) return null;
    const idx = deck.next();
    return idx >= 0 && idx < randomPoolIds.length ? randomPoolIds[idx] : null;
  }

  return {
    register,
    lock,
    isLocked: () => locked,
    getById,
    getIndexById,
    getAllIds,
    pickRandomId,
  };
}

module.exports = {
  VALID_HOOKS,
  freezeSnapshot,
  createPluginBus,
  createTaskRegistry,
};
