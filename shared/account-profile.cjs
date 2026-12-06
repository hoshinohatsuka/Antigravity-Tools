/**
 * @file Reads the signed-in Google account display name / email / avatar URL
 * from Antigravity's local Chromium browser profile (`Preferences` + `google_accounts.json`).
 * Strictly local read-only lookup; never sends network requests or stores secrets.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PREFERENCES_REL = [".gemini", "antigravity-browser-profile", "Default", "Preferences"];
const ACTIVE_ACCOUNT_REL = [".gemini", "google_accounts.json"];

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function cleanText(val, maxLen = 96) {
  if (typeof val !== "string") return "";
  const cleaned = val.replace(/[\x00-\x1f\x7f]/g, " ").replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, maxLen) : "";
}

function cleanPictureUrl(val) {
  const s = cleanText(val, 512);
  return /^https:\/\//i.test(s) ? s : "";
}

function readAccountProfile(options = {}) {
  const homeDir = typeof options.homeDir === "string" && options.homeDir.trim()
    ? options.homeDir.trim()
    : os.homedir();
  const prefs = readJsonSafe(path.join(homeDir, ...PREFERENCES_REL));
  if (!prefs || typeof prefs !== "object") return null;

  const rawList = Array.isArray(prefs.account_info) ? prefs.account_info : [];
  const entries = rawList.filter((e) => e && typeof e === "object" && !Array.isArray(e));
  if (!entries.length) return null;

  const activeDoc = readJsonSafe(path.join(homeDir, ...ACTIVE_ACCOUNT_REL));
  const activeEmail = activeDoc && typeof activeDoc === "object"
    ? cleanText(activeDoc.active, 160).toLowerCase()
    : "";

  const chosen = (activeEmail
    ? entries.find((e) => cleanText(e.email, 160).toLowerCase() === activeEmail)
    : null) || entries[0];
  if (!chosen) return null;

  const fullName = cleanText(chosen.full_name, 96);
  const givenName = cleanText(chosen.given_name, 64);
  const firstName = givenName || (fullName ? fullName.split(/\s+/)[0] : "");
  const email = cleanText(chosen.email, 160);
  const pictureUrl = cleanPictureUrl(chosen.picture_url || chosen.last_downloaded_image_url_with_size);

  if (!firstName && !fullName && !email) return null;
  return {
    firstName,
    fullName,
    email,
    pictureUrl,
    source: "google-profile",
  };
}

module.exports = {
  readAccountProfile,
  PREFERENCES_REL,
  ACTIVE_ACCOUNT_REL,
};
