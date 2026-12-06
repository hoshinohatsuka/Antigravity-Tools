// Production Audio Manager for Antigravity Cat Widget
// Resolves presets from assets/audio/codex-maid-widget/manifest.json
// Integrates shared concurrency pool & headpat voice rotation from shared/audio-engine-helpers.cjs.

const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createAudioPool } = require("../../../shared/audio-engine-helpers.cjs");

const HIVE_HEADPAT_ROLES = new Set(["neon", "hydrogen", "carbon", "claude", "gpt"]);

class AudioManager {
  constructor(options = {}) {
    this.rootDir = options.rootDir || path.resolve(__dirname, "../..");
    this.audioBaseDir = path.join(this.rootDir, "assets/audio/codex-maid-widget");
    this.hiveAudioDir = options.hiveAudioDir || path.resolve(this.rootDir, "../Antigravity-Dream-Skin/assets/gemineko-hive/audio");
    this.manifestPath = path.join(this.audioBaseDir, "manifest.json");
    this.manifest = this._loadManifest();
    
    this.enabled = Boolean(options.enabled ?? this.manifest.defaultEnabled ?? false);
    this.volume = Number(options.volume ?? this.manifest.defaultVolume ?? 0.35);
    this.currentPreset = options.preset || this.manifest.defaultPreset || "bubble-pop";
    
    // Cooldown & concurrency pool management to prevent audio pile-up on rapid clicking
    this.lastPlayTime = 0;
    this.lastPlayByType = new Map();
    this.lastHeadpatVariantByRole = {};
    this.minIntervalMs = Number.isFinite(options.minIntervalMs) ? Math.max(0, options.minIntervalMs) : 60;
    this.now = options.now || (() => Date.now());
    this.pool = createAudioPool({
      maxVoices: Number.isFinite(options.maxVoices) ? Math.max(1, options.maxVoices) : 4,
      cooldownMs: this.minIntervalMs,
      maxHoldMs: Number.isFinite(options.maxHoldMs) ? options.maxHoldMs : 6000,
      nowFn: () => this.now(),
    });
  }

  _loadManifest() {
    try {
      if (fs.existsSync(this.manifestPath)) {
        return JSON.parse(fs.readFileSync(this.manifestPath, "utf8"));
      }
    } catch (err) {
      console.warn("[AudioManager] Failed to load audio manifest:", err.message);
    }
    return { presets: [], defaultPreset: "bubble-pop", defaultEnabled: false };
  }

  getPresetList() {
    return (this.manifest.presets || []).map(p => ({
      id: p.id,
      label: p.label,
      gain: p.gain
    }));
  }

  getAudioFile(type = "press", presetId = null) {
    if (!this.enabled) return null;

    const targetPreset = presetId || this.currentPreset;
    const preset = (this.manifest.presets || []).find(p => p.id === targetPreset);
    if (!preset) return null;

    const relFile = type === "release" ? preset.release : preset.press;
    if (!relFile) return null;

    const absPath = path.join(this.audioBaseDir, relFile);
    if (!fs.existsSync(absPath)) {
      console.warn(`[AudioManager] Audio file missing on disk: ${absPath}`);
      return null;
    }

    return {
      filePath: absPath,
      url: pathToFileURL(absPath).href,
      gain: preset.gain ?? 1.0,
      effectiveVolume: Math.max(0, Math.min(1, this.volume * (preset.gain ?? 1.0)))
    };
  }

  acquireAudio(type = "press", presetId = null) {
    const payload = this.getAudioFile(type, presetId);
    if (!payload) return null;
    const key = `cat:${String(type || "press")}`;
    const handle = { key, at: this.now() };
    if (!this.pool.acquire(key, handle)) return null;
    this.pool.release(handle);
    const now = this.now();
    this.lastPlayByType.set(type, now);
    this.lastPlayTime = now;
    return payload;
  }

  acquireHeadpatVoice(role = "neon", opts = {}) {
    if (!this.enabled) return null;
    const safeRole = HIVE_HEADPAT_ROLES.has(role) ? role : "neon";
    const headpatDir = path.join(this.hiveAudioDir, "headpat");
    if (!fs.existsSync(headpatDir)) return null;

    const prev = Number(this.lastHeadpatVariantByRole[safeRole] || 0);
    const candidates = [1, 2, 3].filter(v => v !== prev);
    const poolChoices = candidates.length ? candidates : [1];
    const rng = typeof opts.rng === "function" ? opts.rng : Math.random;
    const rawR = Number(rng());
    const safeR = Number.isFinite(rawR) ? Math.max(0, Math.min(0.999999, rawR)) : 0;
    const variant = poolChoices[Math.floor(safeR * poolChoices.length)] || 1;
    const absPath = path.join(headpatDir, `${safeRole}-${variant}.mp3`);
    if (!fs.existsSync(absPath)) return null;

    const key = `headpat:${safeRole}`;
    const handle = { key, at: this.now() };
    if (!this.pool.acquire(key, handle)) return null;
    this.pool.release(handle);
    this.lastHeadpatVariantByRole[safeRole] = variant;

    return {
      role: safeRole,
      variant,
      playbackRate: 1.0,
      filePath: absPath,
      url: pathToFileURL(absPath).href,
      effectiveVolume: Math.max(0, Math.min(1, this.volume)),
    };
  }

  setPreset(id) {
    const exists = (this.manifest.presets || []).some(p => p.id === id);
    if (exists) {
      this.currentPreset = id;
      return true;
    }
    return false;
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) this.pool.reset();
  }
}

module.exports = { AudioManager };
