'use strict';

/**
 * @file Geometry, sequence manifest and frame resolution for Antigravity-Hakimi3D-Pet.
 * Unified hit boxes shared between renderer & main process (fixes upstream 38x146 vs 32x152 split).
 */

const FRAME_SEQUENCE = Object.freeze(['lift', 'settle', 'cloud', 'idle', 'think', 'type', 'done']);
const EXTENDED_SEQUENCES = Object.freeze(['return', 'desk', 'cover', 'nose_fan', 'blep']);
const WORK_STATES = Object.freeze(['idle', 'think', 'type', 'done']);
const REACTION_KEYS = Object.freeze(['cover', 'nose_fan', 'blep']);

const SEQUENCE_FRAME_DURATION_MS = Object.freeze({
  lift: 85,
  settle: 70,
  cloud: 65,
  desk: 75,
  return: 45,
  idle: 700,
  think: 320,
  type: 170,
  done: 420,
  cover: 240,
  nose_fan: 240,
  blep: 260,
});

const DEFAULT_GEOMETRY = Object.freeze({
  windowWidth: 168,
  windowHeight: 196,
  collarAnchor: Object.freeze({ x: 84, y: 66 }),
  seatAnchor: Object.freeze({ x: 84, y: 150 }),
  // Unified hit boxes matching renderer geometry
  bodyHitBox: Object.freeze({ x: 32, y: 24, width: 104, height: 152 }),
  deskHitBox: Object.freeze({ x: 18, y: 112, width: 132, height: 64 }),
  waistCloudBox: Object.freeze({ x: 30, y: 112, width: 108, height: 54 }),
});

function createDefaultManifest(overrides = {}) {
  const entries = {};
  for (const key of FRAME_SEQUENCE) {
    entries[key] = {
      key,
      format: 'glb-3d',
      anchor: key === 'lift' ? { ...DEFAULT_GEOMETRY.collarAnchor } : { ...DEFAULT_GEOMETRY.seatAnchor },
      frameDurationMs: SEQUENCE_FRAME_DURATION_MS[key] || 240,
      loop: key === 'idle' || key === 'think' || key === 'type',
    };
  }
  for (const key of EXTENDED_SEQUENCES) {
    entries[key] = {
      key,
      format: 'glb-3d',
      anchor: { ...DEFAULT_GEOMETRY.seatAnchor },
      frameDurationMs: SEQUENCE_FRAME_DURATION_MS[key] || 240,
      loop: false,
    };
  }
  return {
    version: 2,
    engine: 'four-state-3d',
    geometry: { ...DEFAULT_GEOMETRY },
    entries,
    ...overrides,
  };
}

function resolveVisualFrame(phase, state, manifest) {
  const entries = (manifest && manifest.entries) || {};
  if (phase === 'press' || phase === 'air') return entries.lift || { key: 'lift' };
  if (phase === 'return') return entries.return || { key: 'return' };
  if (phase === 'settle') return entries.settle || { key: 'settle' };
  return entries[state] || entries.idle || { key: 'idle' };
}

module.exports = {
  FRAME_SEQUENCE,
  EXTENDED_SEQUENCES,
  WORK_STATES,
  REACTION_KEYS,
  SEQUENCE_FRAME_DURATION_MS,
  DEFAULT_GEOMETRY,
  createDefaultManifest,
  resolveVisualFrame,
};
