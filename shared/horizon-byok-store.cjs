/**
 * @file Local-only BYOK Gemini API key storage & WebSocket live config builder.
 * Never exports raw API keys in public snapshots, logs, or migration bundles.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { readJson, writeJson } = require("./storage.cjs");

const VALID_BYOK_VOICES = Object.freeze(["Puck", "Charon", "Kore", "Fenrir", "Aoede"]);
const DEFAULT_BYOK_MODEL = "gemini-2.5-flash-native-audio-preview";

function maskApiKey(key) {
  const raw = String(key || "").trim();
  if (!raw) return "";
  if (raw.length <= 8) return "*".repeat(raw.length);
  return `${raw.slice(0, 6)}...${raw.slice(-4)}`;
}

function validateGeminiApiKeyFormat(key) {
  const raw = String(key || "").trim();
  if (!raw) {
    return { ok: false, error: "请输入 Gemini API Key" };
  }
  if (/[\s\r\n"'`<>]/.test(raw)) {
    return { ok: false, error: "API Key 不能包含空白或非法字符" };
  }
  if (raw.length < 20 || raw.length > 160) {
    return { ok: false, error: "API Key 长度无效" };
  }
  return { ok: true, key: raw };
}

function buildGeminiLiveWsConfig(opts = {}) {
  const voice = VALID_BYOK_VOICES.includes(opts.voice) ? opts.voice : "Puck";
  const model = typeof opts.model === "string" && opts.model.trim() ? opts.model.trim() : DEFAULT_BYOK_MODEL;
  return {
    endpoint: "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent",
    model,
    voice,
    responseModalities: ["AUDIO"],
    headersRedacted: true,
  };
}

class HorizonByokStore {
  constructor(filePath = path.join(os.homedir(), ".antigravity-tools", "horizon-byok.json")) {
    this.filePath = filePath;
    this._state = { apiKey: "", updatedAt: null };
    this._load();
  }

  _load() {
    const raw = readJson(this.filePath, null);
    if (raw && typeof raw === "object" && typeof raw.apiKey === "string") {
      this._state = {
        apiKey: raw.apiKey.trim(),
        updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
      };
    }
  }

  _save() {
    writeJson(this.filePath, {
      schemaVersion: 1,
      apiKey: this._state.apiKey,
      updatedAt: this._state.updatedAt,
    });
  }

  getPublicState() {
    const key = this._state.apiKey || "";
    return {
      hasKey: Boolean(key),
      maskedKey: maskApiKey(key),
      updatedAt: this._state.updatedAt,
    };
  }

  getRawKey() {
    return this._state.apiKey || "";
  }

  setKey(inputKey) {
    const check = validateGeminiApiKeyFormat(inputKey);
    if (!check.ok) return { ok: false, error: check.error, publicState: this.getPublicState() };
    this._state = {
      apiKey: check.key,
      updatedAt: new Date().toISOString(),
    };
    this._save();
    return { ok: true, publicState: this.getPublicState() };
  }

  clearKey() {
    this._state = { apiKey: "", updatedAt: new Date().toISOString() };
    if (fs.existsSync(this.filePath)) {
      this._save();
    }
    return { ok: true, publicState: this.getPublicState() };
  }
}

module.exports = {
  VALID_BYOK_VOICES,
  DEFAULT_BYOK_MODEL,
  maskApiKey,
  validateGeminiApiKeyFormat,
  buildGeminiLiveWsConfig,
  HorizonByokStore,
};
