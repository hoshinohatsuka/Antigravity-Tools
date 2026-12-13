'use strict';

/**
 * @file One-click sanitized diagnostic bundle generator & exporter.
 * Remediates upstream PII/secret gaps (JSON escaped/quoted keys, escaped Windows paths,
 * JWTs, AWS AKIA/provider tokens, Basic auth, Cookie headers, URL creds) and caps Issue URL length.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MAX_ISSUE_URL_LEN = 2048;

function sanitizeDiagnosticText(input) {
  let s = String(input ?? '');
  if (!s) return '';

  // Escaped JSON / native Windows home directories, macOS /Users/<user>, Linux /home/<user>
  s = s.replace(/[A-Za-z]:\\\\Users\\\\[^\\\\\\s"'`<>|]+/gi, 'C:\\Users\\<user>');
  s = s.replace(/[A-Za-z]:\\Users\\[^\\\s"'`<>|]+/gi, 'C:\\Users\\<user>');
  s = s.replace(/[A-Za-z]:\/Users\/[^/\s"'`<>|]+/gi, 'C:/Users/<user>');
  s = s.replace(/\/Users\/[^/\s"'`<>|]+/g, '/Users/<user>');
  s = s.replace(/\/home\/[^/\s"'`<>|]+/g, '/home/<user>');

  // URL inline user:pass@ credentials
  s = s.replace(/(https?:\/\/)[^/\s@:]+:[^/\s@]+@/gi, '$1<redacted>@');

  // JWT tokens (header.payload.signature)
  s = s.replace(/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '<redacted_jwt>');

  // Authorization & Cookie headers
  s = s.replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer <redacted>');
  s = s.replace(/Basic\s+[A-Za-z0-9+/=]{6,}/gi, 'Basic <redacted>');
  s = s.replace(/((?:set-)?cookie\s*:\s*)[^\r\n;]+/gi, '$1<redacted>');

  // Provider tokens (GitHub, OpenAI/Anthropic, Google AIza, HuggingFace, Slack, AWS AKIA)
  s = s.replace(/\b(?:AKIA[0-9A-Z]{16}|(?:ghp|gho|ghu|ghs|ghr|github_pat|sk-ant|sk|AIza|hf|xox[baprs])[_-]?[A-Za-z0-9_-]{12,})\b/g, '<redacted_token>');

  // JSON key-value pairs & plain key=value / key:value pairs
  s = s.replace(/("(?:api[_-]?key|token|secret|authorization|password|cookie|x-api-key|secret_key|access_token|refresh_token)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi, '$1"<redacted>"');
  s = s.replace(/\b(api[_-]?key|token|secret|authorization|password)\s*([:=])\s*["']?[^\s"',&}]+["']?/gi, '$1$2<redacted>');

  // Email addresses
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<redacted_email>');

  return s;
}

function buildDiagnosticBundle(opts = {}) {
  const includeConfig = opts.includeConfig !== false;
  const includeLogs = opts.includeLogs !== false;
  const version = String(opts.version || '0.7.8');
  const category = String(opts.category || 'ui').slice(0, 24);
  const userTitle = sanitizeDiagnosticText(String(opts.title || '').trim()).slice(0, 120);
  const userDesc = sanitizeDiagnosticText(String(opts.description || '').trim()).slice(0, 2000);

  const diagnostic = {
    schema: 'antigravity-tools-diagnostic-v1',
    generatedAt: new Date().toISOString(),
    version,
    category,
    system: {
      platform: process.platform,
      release: os.release(),
      arch: process.arch,
      node: process.version,
    },
  };

  if (includeConfig && opts.configSummary && typeof opts.configSummary === 'object') {
    const cleanCfg = {};
    for (const [k, v] of Object.entries(opts.configSummary)) {
      if (/key|token|secret|pass|cookie/i.test(k)) continue;
      cleanCfg[k] = typeof v === 'string' ? sanitizeDiagnosticText(v) : v;
    }
    diagnostic.config = cleanCfg;
  }

  if (includeLogs && Array.isArray(opts.recentErrors)) {
    diagnostic.recentErrors = opts.recentErrors.slice(-20).map((item) => {
      if (typeof item === 'string') return sanitizeDiagnosticText(item).slice(0, 320);
      return {
        ts: item?.ts || '',
        source: String(item?.source || 'app').slice(0, 32),
        message: sanitizeDiagnosticText(item?.message || '').slice(0, 320),
      };
    });
  }

  const prettyJson = JSON.stringify(diagnostic, null, 2);
  const fullMarkdown = [
    '## 问题描述 / Description',
    userDesc || '_（请在此补充复现步骤，也可附截图）_',
    '',
    '## 自动脱敏诊断数据 (`antigravity-tools-diagnostic-v1`)',
    '```json',
    prettyJson,
    '```',
  ].join('\n');

  const issueTitle = `[${category === 'feature' ? 'Feature' : 'Bug'}][v${version}][${process.platform}] ${userTitle || 'Diagnostic Report'}`;
  const repoSlug = String(opts.repoSlug || 'hoshinohatsuka/Antigravity-Tools').trim();
  const baseIssueUrl = `https://github.com/${repoSlug}/issues/new?title=${encodeURIComponent(issueTitle)}&body=`;
  const avail = Math.max(64, MAX_ISSUE_URL_LEN - baseIssueUrl.length);
  let bodySnippet = `Description:\n${userDesc || '(none)'}\n\nSummary: v${version} / ${process.platform} / ${category}`;
  let encodedBody = encodeURIComponent(bodySnippet);
  while (encodedBody.length > avail && bodySnippet.length > 16) {
    bodySnippet = bodySnippet.slice(0, Math.floor(bodySnippet.length * 0.8));
    encodedBody = encodeURIComponent(bodySnippet + '...');
  }
  const issueUrl = (baseIssueUrl + encodedBody).slice(0, MAX_ISSUE_URL_LEN);

  return {
    diagnostic,
    issueTitle,
    fullMarkdown,
    issueUrl,
  };
}

function exportDiagnosticToFile(exportDir, bundle) {
  const targetDir = path.resolve(exportDir);
  fs.mkdirSync(targetDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = path.join(targetDir, `hakimi-diagnostic-${stamp}.md`);
  const tmpPath = `${outPath}.${process.pid}.tmp`;
  const content = String(bundle?.fullMarkdown || '');
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.renameSync(tmpPath, outPath);
  } catch {
    fs.writeFileSync(outPath, content, { encoding: 'utf8', mode: 0o600 });
    try { fs.rmSync(tmpPath, { force: true }); } catch {}
  }
  return outPath;
}

module.exports = {
  MAX_ISSUE_URL_LEN,
  sanitizeDiagnosticText,
  buildDiagnosticBundle,
  exportDiagnosticToFile,
};
