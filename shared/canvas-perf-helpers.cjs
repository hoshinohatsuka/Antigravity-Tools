/**
 * @file Canvas 2D rendering performance helpers (zero external dependencies, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/theme/canvas-perf-helpers.mjs:1-133) under the MIT License.
 */

const MAX_CANVAS_DPR = 2;
const MAX_FRAME_DT_SEC = 0.05;

function clampCanvasDpr(rawDpr = 1) {
  const n = Number(rawDpr);
  if (!Number.isFinite(n) || n <= 0) return 1;
  if (n < 1) return 1;
  return n > MAX_CANVAS_DPR ? MAX_CANVAS_DPR : n;
}

function clampFrameDt(dtSec) {
  const n = Number(dtSec);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n > MAX_FRAME_DT_SEC ? MAX_FRAME_DT_SEC : n;
}

function snapPixel(coord) {
  const n = Number(coord);
  if (!Number.isFinite(n)) return 0;
  const snapped = Math.round(n);
  return snapped === 0 ? 0 : snapped;
}

function createObjectPool(factory, resetFn, capacity = 200) {
  if (typeof factory !== 'function') {
    throw new TypeError('createObjectPool requires a factory function');
  }
  const rawCap = Number(capacity);
  const maxCap = Number.isFinite(rawCap) ? Math.max(0, Math.floor(rawCap)) : 200;
  const free = [];
  const pooledSet = new Set();
  const activeSet = new Set();

  function acquire() {
    let obj;
    if (free.length > 0) {
      obj = free.pop();
      pooledSet.delete(obj);
    } else {
      obj = factory();
    }
    activeSet.add(obj);
    return obj;
  }

  function release(obj) {
    if (obj === null || obj === undefined) return false;
    const wasActive = activeSet.delete(obj);
    if (!wasActive && pooledSet.has(obj)) return false;
    if (typeof resetFn === 'function') {
      resetFn(obj);
    }
    if (free.length < maxCap && !pooledSet.has(obj)) {
      free.push(obj);
      pooledSet.add(obj);
    }
    return true;
  }

  function size() {
    return free.length;
  }

  function activeCount() {
    return activeSet.size;
  }

  function clear() {
    free.length = 0;
    pooledSet.clear();
    activeSet.clear();
  }

  return { acquire, release, size, activeCount, clear };
}

function buildCanvasPerfHelpersSnippet() {
  return `  function createAgyCanvasPerfHelpers() {
    const MAX_CANVAS_DPR = ${MAX_CANVAS_DPR};
    const MAX_FRAME_DT_SEC = ${MAX_FRAME_DT_SEC};
    const clampCanvasDpr = ${clampCanvasDpr.toString()};
    const clampFrameDt = ${clampFrameDt.toString()};
    const snapPixel = ${snapPixel.toString()};
    const createObjectPool = ${createObjectPool.toString()};
    return {
      MAX_CANVAS_DPR,
      MAX_FRAME_DT_SEC,
      clampCanvasDpr,
      clampFrameDt,
      snapPixel,
      createObjectPool,
    };
  }`;
}

module.exports = {
  MAX_CANVAS_DPR,
  MAX_FRAME_DT_SEC,
  clampCanvasDpr,
  clampFrameDt,
  snapPixel,
  createObjectPool,
  buildCanvasPerfHelpersSnippet,
};
