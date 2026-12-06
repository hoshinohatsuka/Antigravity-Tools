/**
 * @file Unified zero-dependency Audio Pool, micro-pitch SFX jitter & -6dB voice ducking (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/theme/audio-engine-helpers.mjs:13-564) under the MIT License (Copyright (c) 2026 AEmbers).
 */

const AUDIO_POLICY_DEFAULTS = Object.freeze({
  maxVoices: 4,
  cooldownMs: 50,
  sfxPitchJitter: 0.08,
  duckGain: 0.5,
  duckRampSec: 0.08,
});

function createAudioPool({
  maxVoices = AUDIO_POLICY_DEFAULTS.maxVoices,
  cooldownMs = AUDIO_POLICY_DEFAULTS.cooldownMs,
  maxPerKey,
  maxHoldMs = 0,
  nowFn = () => Date.now(),
} = {}) {
  const safeMaxVoices = Number.isFinite(Number(maxVoices))
    ? Math.max(1, Math.floor(Number(maxVoices)))
    : AUDIO_POLICY_DEFAULTS.maxVoices;
  const safeMaxPerKey = maxPerKey !== undefined && Number.isFinite(Number(maxPerKey))
    ? Math.max(1, Math.min(safeMaxVoices, Math.floor(Number(maxPerKey))))
    : safeMaxVoices;
  const safeCooldownMs = Number.isFinite(Number(cooldownMs))
    ? Math.max(0, Number(cooldownMs))
    : AUDIO_POLICY_DEFAULTS.cooldownMs;
  const safeMaxHoldMs = Number.isFinite(Number(maxHoldMs)) && Number(maxHoldMs) > 0
    ? Number(maxHoldMs)
    : 0;
  const getNow = typeof nowFn === 'function' ? nowFn : () => Date.now();

  const activeHandles = new Map();
  const activeByKey = new Map();
  const lastPlayedByKey = new Map();

  function normKey(key) {
    return key === undefined || key === null || key === '' ? 'default' : String(key);
  }

  function release(handle) {
    const entry = activeHandles.get(handle);
    if (!entry) return false;
    activeHandles.delete(handle);
    const keySet = activeByKey.get(entry.key);
    if (keySet) {
      keySet.delete(handle);
      if (keySet.size === 0) activeByKey.delete(entry.key);
    }
    if (typeof entry.cleanup === 'function') {
      try { entry.cleanup(); } catch {}
    }
    return true;
  }

  function pruneExpired(now) {
    if (safeMaxHoldMs <= 0 || activeHandles.size === 0) return;
    for (const [handle, entry] of Array.from(activeHandles.entries())) {
      if (now - entry.acquiredAt >= safeMaxHoldMs) {
        release(handle);
      }
    }
  }

  function canPlayAt(key, now) {
    pruneExpired(now);
    const k = normKey(key);
    if (activeHandles.size >= safeMaxVoices) return false;
    const keySet = activeByKey.get(k);
    if (keySet && keySet.size >= safeMaxPerKey) return false;
    const lastAt = lastPlayedByKey.get(k);
    if (lastAt !== undefined && now - lastAt < safeCooldownMs) return false;
    return true;
  }

  function canPlay(key) {
    return canPlayAt(key, getNow());
  }

  function acquire(key, handle) {
    const now = getNow();
    const k = normKey(key);
    if (!canPlayAt(k, now)) return false;

    const token = handle === undefined || handle === null ? { key: k, acquiredAt: now } : handle;
    if (activeHandles.has(token)) release(token);

    let cleanup = null;
    if (token && typeof token === 'object' && typeof token.addEventListener === 'function') {
      const onAutoRelease = () => release(token);
      try {
        token.addEventListener('ended', onAutoRelease, { once: true });
        token.addEventListener('error', onAutoRelease, { once: true });
        token.addEventListener('pause', onAutoRelease, { once: true });
        cleanup = () => {
          if (typeof token.removeEventListener === 'function') {
            token.removeEventListener('ended', onAutoRelease);
            token.removeEventListener('error', onAutoRelease);
            token.removeEventListener('pause', onAutoRelease);
          }
        };
      } catch {
        cleanup = null;
      }
    }

    activeHandles.set(token, { key: k, acquiredAt: now, cleanup });
    let keySet = activeByKey.get(k);
    if (!keySet) {
      keySet = new Set();
      activeByKey.set(k, keySet);
    }
    keySet.add(token);
    lastPlayedByKey.set(k, now);
    return true;
  }

  function activeCount(key) {
    pruneExpired(getNow());
    if (key === undefined || key === null) return activeHandles.size;
    const keySet = activeByKey.get(normKey(key));
    return keySet ? keySet.size : 0;
  }

  function totalActive() {
    pruneExpired(getNow());
    return activeHandles.size;
  }

  function reset() {
    for (const entry of activeHandles.values()) {
      if (typeof entry.cleanup === 'function') {
        try { entry.cleanup(); } catch {}
      }
    }
    activeHandles.clear();
    activeByKey.clear();
    lastPlayedByKey.clear();
  }

  return {
    canPlay,
    acquire,
    release,
    activeCount,
    totalActive,
    reset,
  };
}

/**
 * Compute randomized playback rate in [base - jitter, base + jitter] for short SFX only.
 * Voice lines must strictly remain playbackRate = 1.0.
 */
function computeSfxPlaybackRate(
  base = 1,
  jitter = AUDIO_POLICY_DEFAULTS.sfxPitchJitter,
  randFn = Math.random
) {
  const safeBase = Number.isFinite(Number(base)) && Number(base) > 0 ? Number(base) : 1;
  const safeJitter = Number.isFinite(Number(jitter))
    ? Math.max(0, Number(jitter))
    : AUDIO_POLICY_DEFAULTS.sfxPitchJitter;
  const rawRand = typeof randFn === 'function' ? Number(randFn()) : Math.random();
  const unit = Number.isFinite(rawRand) ? Math.max(0, Math.min(1, rawRand)) : 0.5;
  const rate = safeBase + (unit * 2 - 1) * safeJitter;
  const clamped = Math.max(0.25, Math.min(4, rate));
  return Number(clamped.toFixed(4));
}

function buildHostAudioHelpersSnippet() {
  return `  function createAgyAudioHelpers() {
    const AUDIO_POLICY_DEFAULTS = ${JSON.stringify(AUDIO_POLICY_DEFAULTS)};
    const createAudioPool = ${createAudioPool.toString()};
    const computeSfxPlaybackRate = ${computeSfxPlaybackRate.toString()};

    const pool = createAudioPool({
      maxVoices: AUDIO_POLICY_DEFAULTS.maxVoices,
      cooldownMs: AUDIO_POLICY_DEFAULTS.cooldownMs,
      maxHoldMs: 15000,
    });

    let audioCtx = null;
    let sfxBusGain = null;
    let gestureUnlocked = false;
    let listenersBound = false;
    const owners = new Set();
    const tracks = { voice: true, sfx: true };
    const activeDuckTokens = new Set();
    const trackedSfxAudios = new Map();
    const trackedVoiceAudios = new Set();

    function isDocumentHidden() {
      try {
        return Boolean(typeof document !== 'undefined' && document.hidden);
      } catch {
        return false;
      }
    }

    function resolveTargetSfxGain() {
      if (!tracks.sfx || isDocumentHidden()) return 0;
      return activeDuckTokens.size > 0 ? AUDIO_POLICY_DEFAULTS.duckGain : 1;
    }

    function applySfxGain(immediate) {
      const target = resolveTargetSfxGain();
      if (audioCtx && sfxBusGain && sfxBusGain.gain) {
        try {
          const now = audioCtx.currentTime;
          sfxBusGain.gain.cancelScheduledValues(now);
          if (immediate) {
            sfxBusGain.gain.setValueAtTime(target, now);
          } else {
            const cur = Number.isFinite(sfxBusGain.gain.value) ? sfxBusGain.gain.value : target;
            sfxBusGain.gain.setValueAtTime(cur, now);
            sfxBusGain.gain.linearRampToValueAtTime(target, now + AUDIO_POLICY_DEFAULTS.duckRampSec);
          }
        } catch {}
      }
      for (const [audio, baseVol] of trackedSfxAudios.entries()) {
        try {
          audio.volume = Math.max(0, Math.min(1, baseVol * target));
        } catch {}
      }
    }

    function getAudioContext() {
      if (isDocumentHidden()) return audioCtx;
      try {
        const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return null;
        if (!audioCtx || audioCtx.state === 'closed') {
          audioCtx = new AC();
          sfxBusGain = audioCtx.createGain();
          sfxBusGain.gain.value = resolveTargetSfxGain();
          sfxBusGain.connect(audioCtx.destination);
        }
        if (audioCtx.state === 'suspended' && gestureUnlocked) {
          audioCtx.resume().catch(() => {});
        }
        return audioCtx;
      } catch {
        return null;
      }
    }

    function getSfxOutputNode() {
      const ac = getAudioContext();
      if (!ac) return null;
      return sfxBusGain || ac.destination || null;
    }

    function onFirstPointerDown() {
      gestureUnlocked = true;
      try {
        const ac = getAudioContext();
        if (ac && ac.state === 'suspended') {
          ac.resume().catch(() => {});
        }
      } catch {}
      try {
        if (typeof window !== 'undefined') {
          window.removeEventListener('pointerdown', onFirstPointerDown, true);
        }
      } catch {}
    }

    function pauseAllTrackedAudios() {
      for (const audio of Array.from(trackedSfxAudios.keys())) {
        try { audio.pause(); } catch {}
      }
      for (const audio of Array.from(trackedVoiceAudios.values())) {
        try { audio.pause(); } catch {}
      }
    }

    function onVisibilityChange() {
      if (isDocumentHidden()) {
        pauseAllTrackedAudios();
        applySfxGain(true);
        try {
          if (audioCtx && audioCtx.state === 'running') {
            audioCtx.suspend().catch(() => {});
          }
        } catch {}
      } else {
        try {
          if (gestureUnlocked && audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
          }
        } catch {}
        applySfxGain(false);
      }
    }

    function bindGlobalListeners() {
      if (listenersBound) return;
      listenersBound = true;
      try {
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener('pointerdown', onFirstPointerDown, { capture: true, passive: true });
        }
      } catch {}
      try {
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', onVisibilityChange);
        }
      } catch {}
    }

    function unbindGlobalListeners() {
      if (!listenersBound) return;
      listenersBound = false;
      try {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
          window.removeEventListener('pointerdown', onFirstPointerDown, true);
        }
      } catch {}
      try {
        if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
          document.removeEventListener('visibilitychange', onVisibilityChange);
        }
      } catch {}
    }

    function beginVoiceDuck(token) {
      const key = token || ('duck-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6));
      activeDuckTokens.add(key);
      applySfxGain(false);
      return key;
    }

    function endVoiceDuck(token) {
      if (token !== undefined && token !== null) activeDuckTokens.delete(token);
      else activeDuckTokens.clear();
      applySfxGain(false);
    }

    function registerSfxAudio(audio, baseVolume = 0.9) {
      if (!audio) return () => {};
      const safeVol = Number.isFinite(Number(baseVolume)) ? Math.max(0, Math.min(1, Number(baseVolume))) : 0.9;
      trackedSfxAudios.set(audio, safeVol);
      try { audio.volume = Math.max(0, Math.min(1, safeVol * resolveTargetSfxGain())); } catch {}
      const untrack = () => {
        trackedSfxAudios.delete(audio);
        try {
          audio.removeEventListener && audio.removeEventListener('ended', untrack);
          audio.removeEventListener && audio.removeEventListener('error', untrack);
          audio.removeEventListener && audio.removeEventListener('pause', untrack);
        } catch {}
      };
      try {
        audio.addEventListener && audio.addEventListener('ended', untrack, { once: true });
        audio.addEventListener && audio.addEventListener('error', untrack, { once: true });
        audio.addEventListener && audio.addEventListener('pause', untrack, { once: true });
      } catch {}
      return untrack;
    }

    function registerVoiceAudio(audio) {
      if (!audio) return () => {};
      try { audio.playbackRate = 1; } catch {}
      try { if ('preservesPitch' in audio) audio.preservesPitch = true; } catch {}
      trackedVoiceAudios.add(audio);
      const untrack = () => {
        trackedVoiceAudios.delete(audio);
        try {
          audio.removeEventListener && audio.removeEventListener('ended', untrack);
          audio.removeEventListener && audio.removeEventListener('error', untrack);
          audio.removeEventListener && audio.removeEventListener('pause', untrack);
        } catch {}
      };
      try {
        audio.addEventListener && audio.addEventListener('ended', untrack, { once: true });
        audio.addEventListener && audio.addEventListener('error', untrack, { once: true });
        audio.addEventListener && audio.addEventListener('pause', untrack, { once: true });
      } catch {}
      return untrack;
    }

    function setTrackEnabled(track, enabled) {
      if (track !== 'voice' && track !== 'sfx') return;
      const next = Boolean(enabled);
      if (tracks[track] === next) return;
      tracks[track] = next;
      if (track === 'sfx') {
        applySfxGain(false);
        if (!next) {
          for (const audio of Array.from(trackedSfxAudios.keys())) {
            try { audio.pause(); } catch {}
          }
        }
      } else if (track === 'voice' && !next) {
        for (const audio of Array.from(trackedVoiceAudios.values())) {
          try { audio.pause(); } catch {}
        }
        activeDuckTokens.clear();
        applySfxGain(false);
      }
    }

    function setTrackMuted(track, muted) {
      setTrackEnabled(track, !muted);
    }

    function isTrackEnabled(track) {
      if (isDocumentHidden()) return false;
      if (track === 'voice') return Boolean(tracks.voice);
      if (track === 'sfx') return Boolean(tracks.sfx);
      return Boolean(tracks.voice || tracks.sfx);
    }

    function syncConfig(cfg) {
      const c = cfg && typeof cfg === 'object' ? cfg : {};
      const globalOn = c.enabled !== false && c.focusMode !== true;
      const masterEggSound = c.easterEggs?.soundEnabled !== false;
      const voiceOn = globalOn && masterEggSound && c.voice?.enabled !== false && c.audio?.voiceMuted !== true;
      const sfxOn = globalOn && masterEggSound && c.audio?.sfxEnabled !== false && c.audio?.sfxMuted !== true;
      setTrackEnabled('voice', voiceOn);
      setTrackEnabled('sfx', sfxOn);
    }

    function retain(ownerId) {
      if (ownerId) owners.add(String(ownerId));
      bindGlobalListeners();
      return api;
    }

    function destroy() {
      unbindGlobalListeners();
      pauseAllTrackedAudios();
      trackedSfxAudios.clear();
      trackedVoiceAudios.clear();
      activeDuckTokens.clear();
      pool.reset();
      try { audioCtx && audioCtx.close && audioCtx.close(); } catch {}
      audioCtx = null;
      sfxBusGain = null;
      owners.clear();
      try {
        if (typeof window !== 'undefined') {
          if (window.__AGY_AUDIO_HELPERS__ === api) delete window.__AGY_AUDIO_HELPERS__;
          if (window.__GEMINEKO_AUDIO_HELPERS__ === api) delete window.__GEMINEKO_AUDIO_HELPERS__;
        }
      } catch {}
    }

    function releaseOwner(ownerId) {
      if (ownerId) owners.delete(String(ownerId));
      if (owners.size === 0) destroy();
    }

    function getState() {
      return {
        policy: AUDIO_POLICY_DEFAULTS,
        tracks: { voice: tracks.voice, sfx: tracks.sfx },
        ducking: activeDuckTokens.size > 0,
        duckCount: activeDuckTokens.size,
        activeVoices: pool.totalActive(),
        unlocked: gestureUnlocked,
        hidden: isDocumentHidden(),
      };
    }

    bindGlobalListeners();

    const api = {
      __ver: 'ep08-v1',
      AUDIO_POLICY_DEFAULTS,
      pool,
      createAudioPool,
      computeSfxPlaybackRate,
      getAudioContext,
      getSfxOutputNode,
      beginVoiceDuck,
      endVoiceDuck,
      registerSfxAudio,
      registerVoiceAudio,
      setTrackEnabled,
      setTrackMuted,
      isTrackEnabled,
      syncConfig,
      retain,
      releaseOwner,
      destroy,
      getState,
    };
    return api;
  }
  if (typeof window !== 'undefined') {
    const inst = window.__AGY_AUDIO_HELPERS__ || window.__GEMINEKO_AUDIO_HELPERS__ || createAgyAudioHelpers();
    window.__AGY_AUDIO_HELPERS__ = inst;
    window.__GEMINEKO_AUDIO_HELPERS__ = inst;
  }`;
}

module.exports = {
  AUDIO_POLICY_DEFAULTS,
  createAudioPool,
  computeSfxPlaybackRate,
  buildHostAudioHelpersSnippet,
};
