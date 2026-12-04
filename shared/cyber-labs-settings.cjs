/**
 * Cyber Labs centralized settings manager (Antigravity-tools 2.0).
 * Strict Opt-In: all 6 experimental universes default to false, and Universe 6
 * (3D Code Galaxy) enforces an explicit user confirmation gate before activation.
 */

const os = require("node:os");
const path = require("node:path");
const { readJson, writeJson, bool, finite } = require("./storage.cjs");

const DEFAULT_CYBER_LABS_SETTINGS = {
  // Universe 3: Eye-safe GPU Shader Emotion Field
  shaderEnabled: false,
  shaderComboParticles: true,
  shaderAtFieldAlert: true,
  shaderBlackHoleCompact: true,
  shaderEdgeVignette: true,

  // Universe 1: Cyber Pixel Office / RTS Bridge (Epoch 2)
  pixelRtsEnabled: false,
  pixelRtsExpanded: false,

  // Universe 5: Fourth-Wall Pet Parkour & Silent Comic Bubbles (Epoch 3)
  petParkourEnabled: false,

  // Universe 6: 0-Token 3D Code Galaxy & 15s Timelapse Video (Epoch 2)
  codeGalaxyEnabled: false,
  codeGalaxyConfirmed: false,

  // Host Composer Ambient Rainbow Glow (Google / Gemini / Prism)
  composerGlowEnabled: false,
  composerGlowStyle: "google",
  composerGlowIntensity: 70,
};

function sanitizeCyberLabsSettings(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const confirmed = bool(src.codeGalaxyConfirmed, false);
  const validGlowStyles = ["google", "gemini", "prism"];
  return {
    shaderEnabled: bool(src.shaderEnabled, DEFAULT_CYBER_LABS_SETTINGS.shaderEnabled),
    shaderComboParticles: bool(src.shaderComboParticles, DEFAULT_CYBER_LABS_SETTINGS.shaderComboParticles),
    shaderAtFieldAlert: bool(src.shaderAtFieldAlert, DEFAULT_CYBER_LABS_SETTINGS.shaderAtFieldAlert),
    shaderBlackHoleCompact: bool(src.shaderBlackHoleCompact, DEFAULT_CYBER_LABS_SETTINGS.shaderBlackHoleCompact),
    shaderEdgeVignette: bool(src.shaderEdgeVignette, DEFAULT_CYBER_LABS_SETTINGS.shaderEdgeVignette),

    pixelRtsEnabled: bool(src.pixelRtsEnabled, DEFAULT_CYBER_LABS_SETTINGS.pixelRtsEnabled),
    pixelRtsExpanded: bool(src.pixelRtsExpanded, DEFAULT_CYBER_LABS_SETTINGS.pixelRtsExpanded),

    petParkourEnabled: bool(src.petParkourEnabled, DEFAULT_CYBER_LABS_SETTINGS.petParkourEnabled),

    codeGalaxyConfirmed: confirmed,
    codeGalaxyEnabled: confirmed ? bool(src.codeGalaxyEnabled, false) : false,

    composerGlowEnabled: bool(src.composerGlowEnabled, DEFAULT_CYBER_LABS_SETTINGS.composerGlowEnabled),
    composerGlowStyle: validGlowStyles.includes(src.composerGlowStyle) ? src.composerGlowStyle : DEFAULT_CYBER_LABS_SETTINGS.composerGlowStyle,
    composerGlowIntensity: Math.round(finite(src.composerGlowIntensity, DEFAULT_CYBER_LABS_SETTINGS.composerGlowIntensity, 20, 100)),
  };
}

class CyberLabsSettings {
  constructor(filePath = path.join(os.homedir(), ".antigravity-tools", "cyber-labs.json")) {
    this.filePath = filePath;
    this.data = sanitizeCyberLabsSettings(readJson(filePath, DEFAULT_CYBER_LABS_SETTINGS));
  }

  getAll() {
    return { ...this.data };
  }

  get(key) {
    return this.data[key];
  }

  update(patch = {}) {
    const merged = { ...this.data, ...(patch || {}) };
    // Never allow bypassing Universe 6 confirmation gate via raw update({ codeGalaxyEnabled: true })
    if (merged.codeGalaxyEnabled && !merged.codeGalaxyConfirmed) {
      merged.codeGalaxyEnabled = false;
    }
    this.data = sanitizeCyberLabsSettings(merged);
    writeJson(this.filePath, this.data);
    return this.getAll();
  }

  setCodeGalaxy(enabled, options = {}) {
    const wantOn = Boolean(enabled);
    if (!wantOn) {
      return { ok: true, settings: this.update({ codeGalaxyEnabled: false }) };
    }
    if (!this.data.codeGalaxyConfirmed && !options.confirmed) {
      return {
        ok: false,
        requiresConfirmation: true,
        message: "开启 3D 代码星系引力沙盘将启动独立悬浮 3D 渲染（可能增加算力或 Token 消耗），请先确认后再开启。",
        settings: this.getAll(),
      };
    }
    return {
      ok: true,
      settings: this.update({ codeGalaxyConfirmed: true, codeGalaxyEnabled: true }),
    };
  }

  resetAll() {
    this.data = sanitizeCyberLabsSettings(DEFAULT_CYBER_LABS_SETTINGS);
    writeJson(this.filePath, this.data);
    return this.getAll();
  }
}

module.exports = {
  DEFAULT_CYBER_LABS_SETTINGS,
  sanitizeCyberLabsSettings,
  CyberLabsSettings,
};
