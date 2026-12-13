'use strict';

/**
 * @file Protocol constants and message normalizers for Antigravity-Hakimi3D-Pet.
 * Ported & adapted from yuhaojie217/antigravity-community-kit under MIT License.
 */

const PHASES = Object.freeze(['dock', 'press', 'air', 'settle', 'desktop', 'return']);
const STATES = Object.freeze(['idle', 'think', 'type', 'done']);
const PET_PHASES = PHASES;
const PET_STATES = Object.freeze(['idle', 'think', 'type', 'done', 'lift']);
const HOST_COMMANDS = Object.freeze(['new-chat', 'gemini-live']);

const MESSAGE_TYPES = Object.freeze({
  HANDSHAKE_HELLO: 'handshake:hello',
  HANDSHAKE_ACK: 'handshake:ack',
  HOST_SYNC: 'host:sync',
  HOST_CANCEL: 'host:cancel',
  HOST_SHUTDOWN: 'host:shutdown',
  HOST_COMMAND_ACK: 'host:command-ack',
  PET_EVENT: 'pet:event',
  PET_STATE: 'pet:state',
  PET_COMMAND: 'pet:command',
});

const NEW_CHAT_ADAPTER_HINT = Object.freeze({
  accessibleName: '\u65b0\u5efa\u5bf9\u8bdd',
  commandSemantics: 'antigravity.newChat',
});

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizePoint(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!isFiniteNumber(raw.x) || !isFiniteNumber(raw.y)) return null;
  return { x: Number(raw.x), y: Number(raw.y) };
}

function normalizeRect(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (
    !isFiniteNumber(raw.x) ||
    !isFiniteNumber(raw.y) ||
    !isFiniteNumber(raw.width) ||
    !isFiniteNumber(raw.height) ||
    raw.width <= 0 ||
    raw.height <= 0
  ) {
    return null;
  }
  return { x: Number(raw.x), y: Number(raw.y), width: Number(raw.width), height: Number(raw.height) };
}

function isValidPhase(phase) {
  return typeof phase === 'string' && PHASES.includes(phase);
}

function isValidState(state) {
  return typeof state === 'string' && STATES.includes(state);
}

function isValidHostCommand(command) {
  return typeof command === 'string' && HOST_COMMANDS.includes(command);
}

function createHostSyncMessage({
  phase,
  state,
  pointer,
  dockRect,
  workArea,
  capabilities,
  quotaPayload,
  gestureId = null,
  cancel = false,
  reason = null,
  seq = 0,
  ts = Date.now(),
  expiresAt = null,
} = {}) {
  return {
    type: MESSAGE_TYPES.HOST_SYNC,
    phase: isValidPhase(phase) ? phase : null,
    state: isValidState(state) ? state : (state === undefined ? null : 'idle'),
    pointer: pointer ? normalizePoint(pointer) : null,
    dockRect: normalizeRect(dockRect),
    workArea: normalizeRect(workArea),
    capabilities: capabilities && typeof capabilities === 'object' ? capabilities : null,
    quotaPayload: quotaPayload && typeof quotaPayload === 'object' ? quotaPayload : null,
    gestureId: typeof gestureId === 'string' && gestureId ? gestureId : null,
    cancel: Boolean(cancel),
    reason: typeof reason === 'string' && reason ? reason : null,
    seq: isFiniteNumber(seq) ? seq : null,
    ts: isFiniteNumber(ts) ? ts : Date.now(),
    expiresAt: isFiniteNumber(expiresAt) ? expiresAt : null,
  };
}

function createPetEventMessage({
  action = 'state-change',
  phase = null,
  state = 'idle',
  pointer = null,
  dockRect = null,
  windowPos = null,
  dockSnapCandidate = false,
  reactionKey = null,
  seq = 0,
  ts = Date.now(),
  gestureId = null,
  reason = null,
} = {}) {
  return {
    type: MESSAGE_TYPES.PET_EVENT,
    action: String(action || 'state-change'),
    phase: isValidPhase(phase) ? phase : null,
    state: isValidState(state) ? state : 'idle',
    pointer: pointer ? normalizePoint(pointer) : null,
    dockRect: normalizeRect(dockRect),
    windowPos: windowPos ? normalizePoint(windowPos) : null,
    dockSnapCandidate: Boolean(dockSnapCandidate),
    reactionKey: typeof reactionKey === 'string' && reactionKey ? reactionKey : null,
    seq: isFiniteNumber(seq) ? seq : 0,
    ts: isFiniteNumber(ts) ? ts : Date.now(),
    gestureId: typeof gestureId === 'string' && gestureId ? gestureId : null,
    reason: typeof reason === 'string' && reason ? reason : null,
  };
}

function createPetCommandMessage({ command, scope = 'connected-host', seq = 0, requestId = null, ts = Date.now() } = {}) {
  return {
    type: MESSAGE_TYPES.PET_COMMAND,
    command: isValidHostCommand(command) ? command : null,
    scope,
    seq,
    requestId: requestId || `cmd-${seq}-${ts}`,
    ts,
  };
}

function createHostCommandAckMessage({ requestId, command, ok, status, detail = '', reason = null, ts = Date.now() } = {}) {
  return {
    type: MESSAGE_TYPES.HOST_COMMAND_ACK,
    requestId: String(requestId || ''),
    command: String(command || ''),
    ok: Boolean(ok),
    status: String(status || (ok ? 'executed' : 'failed')),
    detail: String(detail || ''),
    reason: reason ? String(reason) : null,
    ts,
  };
}

function normalizeProtocolMessage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.type !== 'string') return null;
  return {
    ...raw,
    phase: isValidPhase(raw.phase) ? raw.phase : null,
    state: isValidState(raw.state) ? raw.state : null,
    point: raw.point ? normalizePoint(raw.point) : null,
    pointer: raw.pointer ? normalizePoint(raw.pointer) : null,
    dockRect: raw.dockRect ? normalizeRect(raw.dockRect) : null,
    workArea: raw.workArea ? normalizeRect(raw.workArea) : null,
    seq: isFiniteNumber(raw.seq) ? raw.seq : null,
    ts: isFiniteNumber(raw.ts) ? raw.ts : null,
    expiresAt: isFiniteNumber(raw.expiresAt) ? raw.expiresAt : null,
    hasQuotaPayload: raw.quotaPayload !== undefined && raw.quotaPayload !== null,
  };
}

module.exports = {
  PHASES,
  STATES,
  PET_PHASES,
  PET_STATES,
  HOST_COMMANDS,
  MESSAGE_TYPES,
  NEW_CHAT_ADAPTER_HINT,
  isFiniteNumber,
  normalizePoint,
  normalizeRect,
  isValidPhase,
  isValidState,
  isValidHostCommand,
  createHostSyncMessage,
  createPetEventMessage,
  createPetCommandMessage,
  createHostCommandAckMessage,
  normalizeProtocolMessage,
};
