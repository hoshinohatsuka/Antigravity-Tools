/**
 * @file Non-intrusive onboarding finite-state machine (zero external dependencies, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/theme/onboarding-fsm.mjs:1-282) under the MIT License.
 * Transitions: IDLE -> SPOTLIGHT -> CONTEXTUAL_HINT -> DONE / SKIPPED
 */

const ONBOARDING_STATES = Object.freeze({
  IDLE: 'IDLE',
  SPOTLIGHT: 'SPOTLIGHT',
  CONTEXTUAL_HINT: 'CONTEXTUAL_HINT',
  DONE: 'DONE',
  SKIPPED: 'SKIPPED',
});

const ONBOARDING_DEFAULTS = Object.freeze({
  storageKey: 'agy-tools:onboarding-v1',
  spotlightDimAlpha: 0.7,
  contextualIdleMs: 5000,
  tooltipDelayMs: 300,
  maxHintWords: 8,
});

const DEFAULT_STEPS = Object.freeze([
  Object.freeze({
    id: 'workshop-primary-entry',
    target: '[data-tab="widgets"], [data-tab="colors"]',
    title: '17 槽位控件商店 / 一键预设',
    hint: '点此自由混搭单控件',
  }),
]);

function resolveStorage(explicitStorage) {
  if (explicitStorage === null) return null;
  if (explicitStorage && typeof explicitStorage === 'object') {
    return explicitStorage;
  }
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {}
  return null;
}

function parsePersistedStatus(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'done') return 'done';
  if (lower === 'skipped') return 'skipped';
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const token = String(parsed?.status ?? parsed?.state ?? '').trim().toLowerCase();
      if (token === 'done') return 'done';
      if (token === 'skipped') return 'skipped';
    } catch {
      return null;
    }
  }
  return null;
}

function normalizeSteps(rawSteps) {
  if (!Array.isArray(rawSteps) || rawSteps.length === 0) {
    return DEFAULT_STEPS.map((step) => ({ ...step }));
  }
  return rawSteps.map((item, idx) => {
    if (typeof item === 'string') {
      return { id: item || `step-${idx + 1}` };
    }
    if (item && typeof item === 'object') {
      return { ...item, id: String(item.id || `step-${idx + 1}`) };
    }
    return { id: `step-${idx + 1}` };
  });
}

function createOnboardingFsm(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const storage = resolveStorage(opts.storage);
  const storageKey = typeof opts.storageKey === 'string' && opts.storageKey.trim()
    ? opts.storageKey.trim()
    : ONBOARDING_DEFAULTS.storageKey;
  const steps = normalizeSteps(opts.steps);
  const listeners = new Set();

  let state = ONBOARDING_STATES.IDLE;
  let stepIndex = 0;
  let persistedStatus = null;
  let lastError = null;

  function readPersisted() {
    if (!storage || typeof storage.getItem !== 'function') return persistedStatus;
    try {
      const parsed = parsePersistedStatus(storage.getItem(storageKey));
      if (parsed) persistedStatus = parsed;
      return parsed;
    } catch {
      return persistedStatus;
    }
  }

  function writePersisted(status) {
    persistedStatus = status;
    if (!storage || typeof storage.setItem !== 'function') return;
    try {
      storage.setItem(storageKey, status);
    } catch {}
  }

  function getState() {
    const isActive = state === ONBOARDING_STATES.SPOTLIGHT || state === ONBOARDING_STATES.CONTEXTUAL_HINT;
    return {
      state,
      stepIndex,
      totalSteps: steps.length,
      currentStep: isActive ? (steps[stepIndex] || null) : null,
      spotlightVisible: isActive,
      hintVisible: state === ONBOARDING_STATES.CONTEXTUAL_HINT,
      persistedStatus,
      lastError,
    };
  }

  function notify() {
    if (listeners.size === 0) return;
    const snapshot = getState();
    for (const fn of Array.from(listeners)) {
      try {
        fn(snapshot);
      } catch {}
    }
  }

  function commit(nextState, nextStepIndex = stepIndex, errorMsg = lastError) {
    const changed = state !== nextState || stepIndex !== nextStepIndex || lastError !== errorMsg;
    state = nextState;
    stepIndex = nextStepIndex;
    lastError = errorMsg;
    if (changed) notify();
    return getState();
  }

  function recover(err) {
    const msg = err ? String(err?.message || err) : 'recovered';
    const saved = readPersisted();
    if (saved === 'done' || state === ONBOARDING_STATES.DONE) {
      return commit(ONBOARDING_STATES.DONE, stepIndex, msg);
    }
    if (saved === 'skipped' || state === ONBOARDING_STATES.SKIPPED) {
      return commit(ONBOARDING_STATES.SKIPPED, stepIndex, msg);
    }
    return commit(ONBOARDING_STATES.IDLE, 0, msg);
  }

  function start() {
    try {
      const saved = readPersisted();
      if (saved === 'done' || state === ONBOARDING_STATES.DONE) {
        return commit(ONBOARDING_STATES.DONE, 0, null);
      }
      if (saved === 'skipped' || state === ONBOARDING_STATES.SKIPPED) {
        return commit(ONBOARDING_STATES.SKIPPED, 0, null);
      }
      if (state === ONBOARDING_STATES.SPOTLIGHT || state === ONBOARDING_STATES.CONTEXTUAL_HINT) {
        return getState();
      }
      return commit(ONBOARDING_STATES.SPOTLIGHT, 0, null);
    } catch (err) {
      return recover(err);
    }
  }

  function complete() {
    try {
      if (state === ONBOARDING_STATES.SKIPPED) {
        return getState();
      }
      if (state === ONBOARDING_STATES.IDLE) {
        return recover('illegal transition: complete() from IDLE');
      }
      writePersisted('done');
      return commit(ONBOARDING_STATES.DONE, steps.length - 1, null);
    } catch (err) {
      return recover(err);
    }
  }

  function next() {
    try {
      if (state !== ONBOARDING_STATES.SPOTLIGHT && state !== ONBOARDING_STATES.CONTEXTUAL_HINT) {
        return state === ONBOARDING_STATES.DONE || state === ONBOARDING_STATES.SKIPPED
          ? getState()
          : recover(`illegal transition: next() from ${state}`);
      }
      if (stepIndex + 1 >= steps.length) {
        return complete();
      }
      return commit(ONBOARDING_STATES.SPOTLIGHT, stepIndex + 1, null);
    } catch (err) {
      return recover(err);
    }
  }

  function skip() {
    try {
      if (state === ONBOARDING_STATES.DONE) {
        return getState();
      }
      writePersisted('skipped');
      return commit(ONBOARDING_STATES.SKIPPED, stepIndex, null);
    } catch (err) {
      return recover(err);
    }
  }

  function triggerContextualHint() {
    try {
      if (state !== ONBOARDING_STATES.SPOTLIGHT) {
        return getState();
      }
      return commit(ONBOARDING_STATES.CONTEXTUAL_HINT, stepIndex, lastError);
    } catch (err) {
      return recover(err);
    }
  }

  function dismissHint(dismissOpts) {
    try {
      if (state !== ONBOARDING_STATES.CONTEXTUAL_HINT) {
        return getState();
      }
      if (dismissOpts && dismissOpts.complete === true) {
        return complete();
      }
      return commit(ONBOARDING_STATES.SPOTLIGHT, stepIndex, lastError);
    } catch (err) {
      return recover(err);
    }
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') {
      return () => {};
    }
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }

  const initialSaved = readPersisted();
  if (initialSaved === 'done') {
    state = ONBOARDING_STATES.DONE;
  } else if (initialSaved === 'skipped') {
    state = ONBOARDING_STATES.SKIPPED;
  }

  return {
    start,
    next,
    complete,
    skip,
    triggerContextualHint,
    dismissHint,
    recover,
    getState,
    subscribe,
  };
}

module.exports = {
  ONBOARDING_STATES,
  ONBOARDING_DEFAULTS,
  createOnboardingFsm,
};
