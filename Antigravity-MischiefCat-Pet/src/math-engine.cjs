'use strict';

/**
 * @file Clean-room kinematics, unbiased Fisher-Yates Deck, real-dt clamping,
 * and DIP DisplayGuard math for Antigravity-MischiefCat-Pet.
 * Replaces hardcoded 120Hz deltaTime, Sattolo-biased Deck, and unchecked division.
 */

function clampDt(rawDtSec, maxDtSec = 0.05) {
  const dt = Number(rawDtSec);
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  return Math.min(dt, Math.max(0.001, Number(maxDtSec) || 0.05));
}

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

const vec2 = Object.freeze({
  create(x = 0, y = 0) {
    return { x: Number(x) || 0, y: Number(y) || 0 };
  },
  add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y };
  },
  sub(a, b) {
    return { x: a.x - b.x, y: a.y - b.y };
  },
  mul(a, s) {
    const k = Number(s) || 0;
    return { x: a.x * k, y: a.y * k };
  },
  div(a, s) {
    const d = Number(s);
    if (!Number.isFinite(d) || d === 0) return { x: 0, y: 0 };
    return { x: a.x / d, y: a.y / d };
  },
  dot(a, b) {
    return a.x * b.x + a.y * b.y;
  },
  sqMag(a) {
    return a.x * a.x + a.y * a.y;
  },
  mag(a) {
    return Math.hypot(a.x, a.y);
  },
  distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  },
  normalize(a) {
    const len = Math.hypot(a.x, a.y);
    if (!Number.isFinite(len) || len === 0) return { x: 0, y: 0 };
    return { x: a.x / len, y: a.y / len };
  },
  lerp(a, b, t) {
    const k = clamp(t, 0, 1);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  },
  clampMagnitude(a, maxLen) {
    const lim = Math.max(0, Number(maxLen) || 0);
    if (lim === 0) return { x: 0, y: 0 };
    const sq = a.x * a.x + a.y * a.y;
    if (sq <= lim * lim) return { x: a.x, y: a.y };
    const inv = lim / Math.sqrt(sq);
    return { x: a.x * inv, y: a.y * inv };
  },
});

/**
 * Unbiased Fisher-Yates cyclic deck.
 * Safely handles empty (length <= 0 -> next() returns -1) and single-item decks.
 */
class Deck {
  constructor(length, rng = Math.random) {
    const n = Math.max(0, Math.floor(Number(length) || 0));
    this._rng = typeof rng === 'function' ? rng : Math.random;
    this.indices = new Array(n);
    this._cursor = 0;
    for (let i = 0; i < n; i += 1) this.indices[i] = i;
    if (n > 1) this.reshuffle();
  }

  get length() {
    return this.indices.length;
  }

  reshuffle() {
    const arr = this.indices;
    const n = arr.length;
    for (let i = n - 1; i > 0; i -= 1) {
      const r = this._rng();
      const j = Math.floor((Number.isFinite(r) ? clamp(r, 0, 0.999999999) : 0) * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    this._cursor = 0;
  }

  next() {
    if (this.indices.length === 0) return -1;
    if (this._cursor >= this.indices.length) {
      if (this.indices.length > 1) this.reshuffle();
      else this._cursor = 0;
    }
    return this.indices[this._cursor++];
  }
}

function normalizeWorkArea(wa) {
  const x = Math.round(Number(wa?.x) || 0);
  const y = Math.round(Number(wa?.y) || 0);
  const width = Math.max(320, Math.round(Number(wa?.width) || 1280));
  const height = Math.max(240, Math.round(Number(wa?.height) || 720));
  return { x, y, width, height };
}

function clampPointToWorkArea(x, y, width, height, rawWorkArea, margin = 8) {
  const wa = normalizeWorkArea(rawWorkArea);
  const w = Math.max(1, Math.round(Number(width) || 1));
  const h = Math.max(1, Math.round(Number(height) || 1));
  const m = Math.max(0, Math.round(Number(margin) || 0));
  const minX = wa.x + m;
  const maxX = Math.max(minX, wa.x + wa.width - w - m);
  const minY = wa.y + m;
  const maxY = Math.max(minY, wa.y + wa.height - h - m);
  return {
    x: Math.round(clamp(Number.isFinite(Number(x)) ? Number(x) : maxX, minX, maxX)),
    y: Math.round(clamp(Number.isFinite(Number(y)) ? Number(y) : maxY, minY, maxY)),
  };
}

function clampBoundsToWorkArea(bounds, rawWorkArea, margin = 8) {
  const wa = normalizeWorkArea(rawWorkArea);
  const width = Math.min(wa.width, Math.max(64, Math.round(Number(bounds?.width) || 260)));
  const height = Math.min(wa.height, Math.max(64, Math.round(Number(bounds?.height) || 220)));
  const pos = clampPointToWorkArea(bounds?.x, bounds?.y, width, height, wa, margin);
  return { x: pos.x, y: pos.y, width, height };
}

function pickEdgeSpawnAnchor(edge, popupW, popupH, rawWorkArea, rng = Math.random) {
  const wa = normalizeWorkArea(rawWorkArea);
  const w = Math.min(wa.width - 40, Math.max(160, Math.round(Number(popupW) || 300)));
  const h = Math.min(wa.height - 40, Math.max(140, Math.round(Number(popupH) || 240)));
  const chosenEdge = ['left', 'right', 'bottom'].includes(edge) ? edge : 'right';
  const r = clamp(Number(rng()), 0.1, 0.9);
  const safeTop = wa.y + 48;
  const safeMaxY = Math.max(safeTop, wa.y + wa.height - h - 48);
  const safeLeft = wa.x + 64;
  const safeMaxX = Math.max(safeLeft, wa.x + wa.width - w - 64);

  if (chosenEdge === 'left') {
    const targetY = Math.round(lerp(safeTop, safeMaxY, r));
    const targetX = Math.round(wa.x + Math.min(180, Math.max(48, (wa.width - w) * 0.22)));
    const startX = wa.x - w + 16;
    return {
      edge: 'left',
      startBounds: { x: startX, y: targetY, width: w, height: h },
      endBounds: { x: targetX, y: targetY, width: w, height: h },
      catAnchorOffset: { x: -46, y: Math.round(h * 0.28) },
    };
  }

  if (chosenEdge === 'bottom') {
    const targetX = Math.round(lerp(safeLeft, safeMaxX, r));
    const targetY = Math.round(wa.y + wa.height - h - Math.min(140, Math.max(48, wa.height * 0.16)));
    const startY = wa.y + wa.height - 16;
    return {
      edge: 'bottom',
      startBounds: { x: targetX, y: startY, width: w, height: h },
      endBounds: { x: targetX, y: targetY, width: w, height: h },
      catAnchorOffset: { x: Math.round(w * 0.5) - 64, y: -56 },
    };
  }

  const targetY = Math.round(lerp(safeTop, safeMaxY, r));
  const targetX = Math.round(wa.x + wa.width - w - Math.min(180, Math.max(48, (wa.width - w) * 0.22)));
  const startX = wa.x + wa.width - 16;
  return {
    edge: 'right',
    startBounds: { x: startX, y: targetY, width: w, height: h },
    endBounds: { x: targetX, y: targetY, width: w, height: h },
    catAnchorOffset: { x: w - 84, y: Math.round(h * 0.28) },
  };
}

module.exports = {
  clampDt,
  clamp,
  lerp,
  vec2,
  Deck,
  normalizeWorkArea,
  clampPointToWorkArea,
  clampBoundsToWorkArea,
  pickEdgeSpawnAnchor,
};
