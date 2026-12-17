'use strict';

/**
 * @file Persistent sanitized state store for Antigravity-MischiefCat-Pet.
 * Enforces Gentle-by-Default (enabled: false, mischiefEnabled: false),
 * bounded popup pool caps, valid color/size/hat/toy enums, and atomic writes.
 */

const path = require('node:path');
const { readJson, writeJson, bool, finite } = require('../../shared/storage.cjs');
const { HATS, TOYS } = require('./builtin-content.cjs');

const VALID_SIZES = Object.freeze([140, 180, 220]);
const VALID_HAT_IDS = Object.freeze(HATS.map((h) => h.id));
const VALID_TOY_IDS = Object.freeze(TOYS.map((t) => t.id));
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function normalizeSizePx(val) {
  const n = Math.round(Number(val) || 180);
  if (VALID_SIZES.includes(n)) return n;
  if (n <= 155) return 140;
  if (n >= 205) return 220;
  return 180;
}

function defaultState() {
  return {
    enabled: false,
    mischiefEnabled: false,
    realCursorSteal: false,
    maxPopups: 3,
    mischiefIntervalSec: 45,
    pawprintsEnabled: true,
    soundEnabled: true,
    doNotDisturb: false,
    sizePx: 180,
    hatId: 'none',
    nameTag: '',
    nameTagColor: '#ff9e44',
    jailed: false,
    activeToy: 'none',
    customAssetsDir: '',
    desktopPos: null,
    stats: {
      popupsDragged: 0,
      crumbsEaten: 0,
      cursorPranks: 0,
    },
  };
}

function sanitizeDesktopPos(raw, prev) {
  if (raw === null) return null;
  if (raw && typeof raw === 'object' && Number.isFinite(Number(raw.x)) && Number.isFinite(Number(raw.y))) {
    return { x: Math.round(Number(raw.x)), y: Math.round(Number(raw.y)) };
  }
  return prev || null;
}

function sanitizeState(raw, prev = defaultState()) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const base = { ...defaultState(), ...(prev && typeof prev === 'object' ? prev : {}) };
  const rawStats = src.stats && typeof src.stats === 'object' ? src.stats : {};
  const baseStats = base.stats && typeof base.stats === 'object' ? base.stats : defaultState().stats;

  const rawName = typeof src.nameTag === 'string' ? src.nameTag : (base.nameTag || '');
  const cleanName = Array.from(rawName.replace(/[\r\n\0]/g, '').trim()).slice(0, 20).join('');
  const rawColor = typeof src.nameTagColor === 'string' ? src.nameTagColor.trim() : (base.nameTagColor || '#ff9e44');
  const cleanColor = HEX_COLOR_RE.test(rawColor) ? rawColor.toLowerCase() : (HEX_COLOR_RE.test(base.nameTagColor) ? base.nameTagColor : '#ff9e44');
  const rawCustomDir = typeof src.customAssetsDir === 'string' ? src.customAssetsDir.trim().slice(0, 400) : (base.customAssetsDir || '');

  return {
    enabled: bool(src.enabled, bool(base.enabled, false)),
    mischiefEnabled: bool(src.mischiefEnabled, bool(base.mischiefEnabled, false)),
    realCursorSteal: bool(src.realCursorSteal, bool(base.realCursorSteal, false)),
    maxPopups: Math.round(finite(src.maxPopups, base.maxPopups, 1, 6)),
    mischiefIntervalSec: Math.round(finite(src.mischiefIntervalSec, base.mischiefIntervalSec, 15, 180)),
    pawprintsEnabled: bool(src.pawprintsEnabled, bool(base.pawprintsEnabled, true)),
    soundEnabled: bool(src.soundEnabled, bool(base.soundEnabled, true)),
    doNotDisturb: bool(src.doNotDisturb, bool(base.doNotDisturb, false)),
    sizePx: src.sizePx !== undefined ? normalizeSizePx(src.sizePx) : normalizeSizePx(base.sizePx),
    hatId: VALID_HAT_IDS.includes(src.hatId) ? src.hatId : (VALID_HAT_IDS.includes(base.hatId) ? base.hatId : 'none'),
    nameTag: cleanName,
    nameTagColor: cleanColor,
    jailed: bool(src.jailed, bool(base.jailed, false)),
    activeToy: VALID_TOY_IDS.includes(src.activeToy) ? src.activeToy : (VALID_TOY_IDS.includes(base.activeToy) ? base.activeToy : 'none'),
    customAssetsDir: rawCustomDir,
    desktopPos: sanitizeDesktopPos(src.desktopPos, base.desktopPos),
    stats: {
      popupsDragged: Math.round(finite(rawStats.popupsDragged, baseStats.popupsDragged, 0, 1e8)),
      crumbsEaten: Math.round(finite(rawStats.crumbsEaten, baseStats.crumbsEaten, 0, 1e8)),
      cursorPranks: Math.round(finite(rawStats.cursorPranks, baseStats.cursorPranks, 0, 1e8)),
    },
  };
}

function createPetStateStore(options = {}) {
  const dataDir = options.dataDir || path.join(process.cwd(), 'mischief-cat-data');
  const filePath = options.statePath || path.join(dataDir, 'state.json');
  let state = sanitizeState(readJson(filePath, defaultState()), defaultState());

  function save() {
    writeJson(filePath, state);
    return structuredClone(state);
  }

  function getState() {
    return structuredClone(state);
  }

  function updateState(patch = {}) {
    state = sanitizeState(patch, state);
    return save();
  }

  function incrementStat(key, delta = 1) {
    if (!state.stats || !(key in state.stats)) return getState();
    state.stats[key] = Math.max(0, Math.round((state.stats[key] || 0) + (Number(delta) || 0)));
    return save();
  }

  return {
    filePath,
    getState,
    updateState,
    incrementStat,
  };
}

module.exports = {
  VALID_SIZES,
  VALID_HAT_IDS,
  VALID_TOY_IDS,
  normalizeSizePx,
  defaultState,
  sanitizeState,
  createPetStateStore,
};
