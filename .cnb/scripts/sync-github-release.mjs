import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const DEFAULT_REPO = "hoshinohatsuka/Antigravity-Tools";
const DEFAULT_API_BASE = "https://api.github.com";
const USER_AGENT = "Antigravity-Tools-CNB-Sync";

export function normalizeTagInput(rawTag) {
  const trimmed = String(rawTag ?? "").trim();
  if (!trimmed || trimmed === "latest" || trimmed === "main") {
    return "latest";
  }
  return trimmed;
}

export function sanitizeAssetName(name) {
  const cleaned = String(name ?? "").replace(/[\x00-\x1f\x7f]/g, "").trim();
  if (
    !cleaned ||
    cleaned === "." ||
    cleaned === ".." ||
    cleaned.includes("/") ||
    cleaned.includes("\\")
  ) {
    throw new Error(`Unsafe release asset filename: ${JSON.stringify(name)}`);
  }
  const base = path.posix.basename(cleaned);
  if (!base || base === "." || base === ".." || base !== cleaned) {
    throw new Error(`Unsafe release asset filename: ${JSON.stringify(name)}`);
  }
  return base;
}

export function buildReleaseNotes(release) {
  const body = String(release?.body ?? "").replace(/\r\n/g, "\n").trim();
  const tagName = String(release?.tag_name ?? "").trim();
  const htmlUrl = String(release?.html_url ?? "").trim();
  const footer = `> 本 Release 自动镜像同步自 GitHub：[${tagName}](${htmlUrl})\n`;
  if (!body) {
    return footer;
  }
  return `${body}\n\n---\n\n${footer}`;
}

export function formatSetOutput(key, value) {
  const cleanKey = String(key ?? "").replace(/[\r\n=]/g, "").trim();
  const cleanVal = String(value ?? "").replace(/[\r\n]+/g, " ").trim();
  return `##[set-output ${cleanKey}=${cleanVal}]`;
}

function buildHeaders(token) {
  const headers = {
    "User-Agent": USER_AGENT,
    Accept: "application/vnd.github+json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchJson(url, headers, fetchFn) {
  const res = await fetchFn(url, { headers });
  if (res.status === 404) {
    return { notFound: true, status: 404, data: null };
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`GitHub API HTTP ${res.status} for ${url}${errText ? `: ${errText.slice(0, 300)}` : ""}`);
  }
  const data = await res.json();
  return { notFound: false, status: res.status, data };
}

async function downloadAssetWithRetry({ url, destPath, expectedSize, headers, fetchFn, maxAttempts = 3 }) {
  const partPath = `${destPath}.part`;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      fs.rmSync(partPath, { force: true });
      const res = await fetchFn(url, { headers, redirect: "follow" });
      if (!res.ok) {
        const retryableStatus = res.status >= 500 || res.status === 429;
        const err = new Error(`Download failed with HTTP ${res.status} for ${url}`);
        err.retryable = retryableStatus;
        throw err;
      }
      if (!res.body) {
        throw new Error(`Empty response body while downloading ${url}`);
      }

      const nodeStream = typeof res.body.getReader === "function" ? Readable.fromWeb(res.body) : res.body;
      await pipeline(nodeStream, fs.createWriteStream(partPath));

      const stat = fs.statSync(partPath);
      if (stat.size <= 0) {
        const err = new Error(`Downloaded asset is empty (0 bytes): ${path.basename(destPath)}`);
        err.retryable = true;
        throw err;
      }
      if (typeof expectedSize === "number" && expectedSize > 0 && stat.size !== expectedSize) {
        const err = new Error(
          `Asset size mismatch for ${path.basename(destPath)}: expected ${expectedSize}, got ${stat.size}`,
        );
        err.retryable = true;
        throw err;
      }

      fs.renameSync(partPath, destPath);
      return stat.size;
    } catch (error) {
      lastError = error;
      fs.rmSync(partPath, { force: true });
      const retryable = error?.retryable !== false;
      if (!retryable || attempt >= maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }

  throw lastError || new Error(`Failed to download ${url}`);
}

export async function syncGithubRelease({
  targetTag,
  repo = process.env.GITHUB_SOURCE_REPO || DEFAULT_REPO,
  apiBase = process.env.GITHUB_API_BASE || DEFAULT_API_BASE,
  outDir = path.resolve(process.env.CNB_RELEASE_OUT_DIR || ".cnb-release"),
  token = process.env.GITHUB_TOKEN || "",
  fetchImpl,
  logger = console.log,
} = {}) {
  const fetchFn = fetchImpl || globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new Error("Global fetch implementation is unavailable.");
  }

  const normalized = normalizeTagInput(targetTag);
  const cleanApiBase = String(apiBase).replace(/\/+$/, "");
  const headers = buildHeaders(token);

  fs.rmSync(outDir, { recursive: true, force: true });

  const releaseEndpoint =
    normalized === "latest"
      ? `${cleanApiBase}/repos/${repo}/releases/latest`
      : `${cleanApiBase}/repos/${repo}/releases/tags/${encodeURIComponent(normalized)}`;

  const releaseRes = await fetchJson(releaseEndpoint, headers, fetchFn);
  if (releaseRes.notFound) {
    logger(`[CNB Release Sync] No GitHub Release found for target "${normalized}". Skipping.`);
    logger(formatSetOutput("hasRelease", "false"));
    return { hasRelease: false };
  }

  const release = releaseRes.data;
  const releaseTag = String(release?.tag_name ?? "").trim();
  if (!releaseTag) {
    throw new Error(`GitHub Release response missing tag_name from ${releaseEndpoint}`);
  }

  let isLatest = normalized === "latest";
  if (!isLatest) {
    try {
      const latestRes = await fetchJson(`${cleanApiBase}/repos/${repo}/releases/latest`, headers, fetchFn);
      if (!latestRes.notFound && latestRes.data?.tag_name) {
        isLatest = String(latestRes.data.tag_name).trim() === releaseTag;
      }
    } catch {
      isLatest = false;
    }
  }

  const resolvedOutDir = path.resolve(outDir);
  const assetsDir = path.join(resolvedOutDir, "assets");
  fs.mkdirSync(assetsDir, { recursive: true });

  const notesPath = path.join(resolvedOutDir, "RELEASE_NOTES.md");
  fs.writeFileSync(notesPath, buildReleaseNotes(release), "utf8");

  const assetList = Array.isArray(release.assets) ? release.assets : [];
  const downloadedAssets = [];
  const downloadHeaders = buildHeaders(token);
  downloadHeaders.Accept = "application/octet-stream";

  for (const asset of assetList) {
    const safeName = sanitizeAssetName(asset?.name);
    const downloadUrl = String(asset?.browser_download_url ?? "").trim();
    if (!downloadUrl) {
      throw new Error(`Asset "${safeName}" is missing browser_download_url.`);
    }
    const destPath = path.resolve(assetsDir, safeName);
    if (!destPath.startsWith(`${assetsDir}${path.sep}`)) {
      throw new Error(`Resolved asset path escapes staging directory: ${destPath}`);
    }

    const bytes = await downloadAssetWithRetry({
      url: downloadUrl,
      destPath,
      expectedSize: asset?.size,
      headers: downloadHeaders,
      fetchFn,
    });
    downloadedAssets.push({ name: safeName, size: bytes, path: destPath });
  }

  const hasAssets = downloadedAssets.length > 0;
  const releaseTitle = String(release?.name || releaseTag).replace(/[\r\n]+/g, " ").trim() || releaseTag;

  fs.writeFileSync(path.join(resolvedOutDir, "HAS_RELEASE"), `${releaseTag}\n`, "utf8");
  if (isLatest) {
    fs.writeFileSync(path.join(resolvedOutDir, "IS_LATEST"), `${releaseTag}\n`, "utf8");
  }
  if (hasAssets) {
    fs.writeFileSync(path.join(resolvedOutDir, "HAS_ASSETS"), `${downloadedAssets.length}\n`, "utf8");
  }

  logger(formatSetOutput("hasRelease", "true"));
  logger(formatSetOutput("releaseTag", releaseTag));
  logger(formatSetOutput("releaseTitle", releaseTitle));
  logger(formatSetOutput("isLatest", String(isLatest)));
  logger(formatSetOutput("hasAssets", String(hasAssets)));

  return {
    hasRelease: true,
    releaseTag,
    releaseTitle,
    isLatest,
    hasAssets,
    assets: downloadedAssets,
  };
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (entryPath === fileURLToPath(import.meta.url)) {
  syncGithubRelease({ targetTag: process.argv[2] }).catch((err) => {
    console.error(`[CNB Release Sync] Error: ${err?.stack || err?.message || err}`);
    process.exitCode = 1;
  });
}
