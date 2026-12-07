/**
 * @file G-013 Optional Consent-Gated 0ms Anti-Flash Startup Preload Patcher (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/startup-asar-patcher.mjs:1-813) under the MIT License (Copyright (c) 2026 AEmbers).
 * Reuses `asar-patcher.cjs` binary ASAR reader/patcher, Electron ASAR integrity pre-check,
 * consent gate (`confirmed === true`), `.bak` preservation, and `.agy.prev` rollback.
 */

const path = require('node:path');
const vm = require('node:vm');

const {
  rawFs,
  stripAsarMarkedBlock,
  AsarArchive,
  resolveAntigravityResources,
  detectAsarIntegrityLock,
  resolveMainEntryPath,
  isAntigravityProcessRunning,
  commitPatchedAsar,
} = require('./asar-patcher.cjs');

const STARTUP_ASAR_MARK_START = "'__AGY_TOOLS_0MS_START__';";
const STARTUP_ASAR_MARK_END = "'__AGY_TOOLS_0MS_END__';";
const STARTUP_ASAR_VERSION = '0.7.2';

function buildZeroMsSplashBlock() {
  const fn = function __agyToolsSetup0msSplash() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    try { if (window.top && window.top !== window) return; } catch { return; }
    const proto = String(window.location?.protocol || '').toLowerCase();
    if (proto === 'plugin:' || proto === 'devtools:' || proto === 'data:' || proto === 'about:' || proto === 'blob:') return;
    if (proto === 'http:' || proto === 'https:') {
      const host = String(window.location?.hostname || '').toLowerCase();
      if (host && host !== '127.0.0.1' && host !== 'localhost' && host !== '::1' && host !== '[::1]') return;
    }

    let enabled = true;
    let startupEnabled = false;
    let preset = 'dream-violet';

    try {
      const fsMod = typeof require === 'function' ? require('fs') : null;
      const pathMod = typeof require === 'function' ? require('path') : null;
      const osMod = typeof require === 'function' ? require('os') : null;
      if (fsMod && pathMod && osMod) {
        const cfgFile = pathMod.join(osMod.homedir(), '.antigravity-tools', 'skin', 'settings.json');
        if (fsMod.existsSync(cfgFile)) {
          const parsed = JSON.parse(fsMod.readFileSync(cfgFile, 'utf8'));
          if (parsed && typeof parsed === 'object') {
            if (parsed.enabled === false) enabled = false;
            if (parsed.hiveStartupEnabled === true) startupEnabled = true;
            if (typeof parsed.uiPreset === 'string' && parsed.uiPreset.trim()) preset = parsed.uiPreset.trim();
          }
        }
      }
    } catch {}

    if (!enabled || !startupEnabled) return;

    const SPLASH_ID = 'agy-tools-0ms-splash';
    const STYLE_ID = 'agy-tools-0ms-splash-style';
    const SESSION_KEY = '__agy_tools_startup_played_v1__';
    try {
      if (window.sessionStorage && window.sessionStorage.getItem(SESSION_KEY) === '1') return;
    } catch {}
    if (document.getElementById(SPLASH_ID)) return;

    const isLight = (() => {
      try { return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches); } catch { return false; }
    })();
    const bgColor = isLight ? '#eef2fc' : '#080b18';
    const fgColor = isLight ? '#1e1b4b' : '#f8fafc';
    const glowColor = isLight ? 'rgba(99,102,241,0.36)' : 'rgba(139,92,246,0.48)';

    const mountedAt = Date.now();
    let handedOff = false;
    let keyHandler = null;
    let autoTimer = null;

    const cleanup = () => {
      if (keyHandler) {
        try { window.removeEventListener('keydown', keyHandler); } catch {}
        keyHandler = null;
      }
      if (autoTimer) {
        try { clearTimeout(autoTimer); } catch {}
        autoTimer = null;
      }
    };

    const mountNow = () => {
      if (handedOff || document.getElementById(SPLASH_ID)) return;
      const parent = document.body || document.documentElement;
      if (!parent) return;

      if (!document.getElementById(STYLE_ID) && (document.head || document.documentElement)) {
        const st = document.createElement('style');
        st.id = STYLE_ID;
        st.textContent = [
          `#${SPLASH_ID}{position:fixed;inset:0;z-index:2147482900;display:flex;align-items:center;justify-content:center;background:${bgColor};color:${fgColor};transition:opacity 180ms ease;cursor:pointer;}`,
          `#${SPLASH_ID} .agy0-beacon{width:14px;height:14px;border-radius:999px;background:#ffffff;box-shadow:0 0 24px 8px ${glowColor};}`,
        ].join('');
        (document.head || document.documentElement).appendChild(st);
      }

      const el = document.createElement('div');
      el.id = SPLASH_ID;
      el.setAttribute('data-preset', preset);
      const dot = document.createElement('div');
      dot.className = 'agy0-beacon';
      el.appendChild(dot);

      const closeSplash = () => {
        if (handedOff) return;
        handedOff = true;
        cleanup();
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        setTimeout(() => {
          try { el.remove(); } catch {}
          try { document.getElementById(STYLE_ID)?.remove(); } catch {}
        }, 220);
      };

      keyHandler = (e) => { if (e.key === 'Escape') closeSplash(); };
      el.addEventListener('pointerdown', closeSplash);
      window.addEventListener('keydown', keyHandler);
      parent.appendChild(el);
      autoTimer = setTimeout(closeSplash, 4800);
    };

    window.__AGY_TOOLS_0MS_SPLASH__ = {
      mountedAt,
      handoff() {
        handedOff = true;
        cleanup();
        const el = document.getElementById(SPLASH_ID);
        if (el) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          setTimeout(() => {
            try { el.remove(); } catch {}
            try { document.getElementById(STYLE_ID)?.remove(); } catch {}
          }, 220);
        }
        return { hadSplash: true, elapsedMs: Math.max(0, Date.now() - mountedAt) };
      },
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountNow, { once: true });
    } else {
      mountNow();
    }
  };

  return [
    '',
    STARTUP_ASAR_MARK_START,
    '(() => {',
    '  try {',
    `    (${fn.toString()})();`,
    '  } catch (e) {}',
    '})();',
    STARTUP_ASAR_MARK_END,
    '',
  ].join('\n');
}

function getStartupAsarStatus(opts = {}) {
  const { resourcesDir, asarPath, bakPath } = resolveAntigravityResources(opts);
  const integrity = detectAsarIntegrityLock({ resourcesDir, exePath: opts.exePath });
  if (!resourcesDir || !rawFs.existsSync(asarPath)) {
    return {
      ok: true,
      found: false,
      resourcesDir: '',
      asarPath: '',
      bakExists: false,
      patched: false,
      version: '',
      hasLocalization: false,
      hasMemeRenderer: false,
      lockedByRunningApp: false,
      integrity,
    };
  }
  const preloadRel = resolveMainEntryPath(asarPath, opts.preloadPath || 'dist/preload.js');
  const mainRel = resolveMainEntryPath(asarPath, opts.entryPath || 'dist/main.js');
  let patched = false;
  let hasLocalization = false;
  let hasMemeRenderer = false;
  try {
    const preloadBuf = AsarArchive.readFile(asarPath, preloadRel);
    const mainBuf = AsarArchive.readFile(asarPath, mainRel);
    const preloadText = preloadBuf ? preloadBuf.toString('utf8') : '';
    const mainText = mainBuf ? mainBuf.toString('utf8') : '';
    patched = preloadText.includes(STARTUP_ASAR_MARK_START) && preloadText.includes(STARTUP_ASAR_MARK_END);
    hasLocalization = preloadText.includes('__ANTIGRAVITY_CHINESE_LOCALIZATION_START__') || mainText.includes('__ANTIGRAVITY_CHINESE_LOCALIZATION_START__');
    hasMemeRenderer = preloadText.includes('__ANTIGRAVITY_MEME_RENDERER_START__') || mainText.includes('__ANTIGRAVITY_MEME_RENDERER_START__');
  } catch {}
  return {
    ok: true,
    found: true,
    resourcesDir,
    asarPath,
    preloadRel,
    bakExists: rawFs.existsSync(bakPath),
    patched,
    version: patched ? STARTUP_ASAR_VERSION : '',
    hasLocalization,
    hasMemeRenderer,
    lockedByRunningApp: !opts.resourcesDir && !opts.skipProcessCheck ? isAntigravityProcessRunning() : false,
    integrity,
  };
}

function applyStartupAsarPatch(opts = {}) {
  if (opts.confirmed !== true) {
    return {
      ok: false,
      requiresConfirmation: true,
      error: '安全门禁：注入 0ms 首帧开屏补丁前必须经用户显式弹窗确认；未获确认已中止。',
    };
  }

  const { resourcesDir, asarPath, bakPath } = resolveAntigravityResources(opts);
  if (!resourcesDir || !rawFs.existsSync(asarPath)) {
    return {
      ok: false,
      found: false,
      error: '未检测到 Antigravity 客户端 app.asar 目录，仅可使用 CDP 默认开屏演出。',
    };
  }

  const integrity = detectAsarIntegrityLock({ resourcesDir, exePath: opts.exePath });
  if (integrity.blocked && !opts.allowBypassIntegrityCheck) {
    return {
      ok: false,
      blockedByIntegrityLock: true,
      integrity,
      error: '检测到宿主启用了 Electron ASAR 完整性校验锁（EnableEmbeddedAsarIntegrityValidation），已阻止写入 0ms 开屏补丁。',
      status: getStartupAsarStatus(opts),
    };
  }

  const checkHostRunning = !opts.resourcesDir && !opts.skipProcessCheck;
  if (checkHostRunning && isAntigravityProcessRunning()) {
    return {
      ok: false,
      locked: true,
      error: 'Antigravity 正在运行中并占用 app.asar；请先手动关闭 Antigravity 后再试或仅使用 CDP 模式。',
      status: getStartupAsarStatus(opts),
    };
  }

  if (!rawFs.existsSync(bakPath)) {
    rawFs.copyFileSync(asarPath, bakPath);
  }

  const preloadRel = opts.preloadPath || 'dist/preload.js';
  const preloadBuf = AsarArchive.readFile(asarPath, preloadRel);
  if (!preloadBuf) {
    return { ok: false, error: `app.asar 中未找到 ${preloadRel}，已安全中止` };
  }
  const rawPreload = preloadBuf.toString('utf8');
  const cleaned = stripAsarMarkedBlock(rawPreload, STARTUP_ASAR_MARK_START, STARTUP_ASAR_MARK_END).trimEnd();
  const nextPreload = `${cleaned}\n${buildZeroMsSplashBlock()}`;
  new vm.Script(nextPreload);

  const writeRes = commitPatchedAsar(asarPath, asarPath, { [preloadRel]: nextPreload }, {
    _failAfterStage: opts._failAfterStage,
    _failBeforeSwapCommit: opts._failBeforeSwapCommit,
  });
  if (!writeRes.written) {
    return {
      ok: false,
      locked: Boolean(writeRes.locked),
      rolledBack: Boolean(writeRes.rolledBack),
      error: writeRes.locked
        ? 'app.asar 当前被系统锁定，请先关闭 Antigravity 后重试。'
        : `写入 0ms 开屏补丁失败并已回滚: ${writeRes.error}`,
      status: getStartupAsarStatus(opts),
    };
  }

  return {
    ok: true,
    action: 'applied',
    preloadRel,
    status: getStartupAsarStatus(opts),
  };
}

function restoreStartupAsarPatch(opts = {}) {
  const { resourcesDir, asarPath } = resolveAntigravityResources(opts);
  if (!resourcesDir || !rawFs.existsSync(asarPath)) {
    return { ok: false, found: false, error: '未检测到 Antigravity 客户端 app.asar 目录' };
  }

  const checkHostRunning = !opts.resourcesDir && !opts.skipProcessCheck;
  if (checkHostRunning && isAntigravityProcessRunning()) {
    return {
      ok: false,
      locked: true,
      error: 'Antigravity 正在运行中并占用 app.asar；请先手动关闭 Antigravity 后执行无损还原。',
      status: getStartupAsarStatus(opts),
    };
  }

  const preloadRel = opts.preloadPath || 'dist/preload.js';
  const preloadBuf = AsarArchive.readFile(asarPath, preloadRel);
  if (!preloadBuf) {
    return { ok: false, error: `app.asar 中未找到 ${preloadRel}` };
  }
  const rawPreload = preloadBuf.toString('utf8');
  const nextPreload = stripAsarMarkedBlock(rawPreload, STARTUP_ASAR_MARK_START, STARTUP_ASAR_MARK_END);
  if (nextPreload === rawPreload) {
    return { ok: true, action: 'noop', preloadRel, status: getStartupAsarStatus(opts) };
  }
  new vm.Script(nextPreload);

  const writeRes = commitPatchedAsar(asarPath, asarPath, { [preloadRel]: nextPreload });
  if (!writeRes.written) {
    return {
      ok: false,
      locked: Boolean(writeRes.locked),
      rolledBack: Boolean(writeRes.rolledBack),
      error: writeRes.error || '还原 0ms 开屏补丁失败',
      status: getStartupAsarStatus(opts),
    };
  }

  return { ok: true, action: 'restored', preloadRel, status: getStartupAsarStatus(opts) };
}

module.exports = {
  STARTUP_ASAR_MARK_START,
  STARTUP_ASAR_MARK_END,
  STARTUP_ASAR_VERSION,
  buildZeroMsSplashBlock,
  getStartupAsarStatus,
  applyStartupAsarPatch,
  restoreStartupAsarPatch,
};
