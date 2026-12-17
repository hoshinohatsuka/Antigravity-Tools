/**
 * @file Community 6-Theme CSS, Art Layer & Rotary Theme Sync Runtime (CDP Browser Bundle).
 * Ported & remediated from yuhaojie217/antigravity-community-kit (`theme/dist/renderer.js`) under MIT License:
 * - Zero 2.42MB inline Base64 literals (art & outfits lazy-loaded via authenticated LoopbackMediaServer)
 * - Mounts ONLY the currently active theme's art scene (zero hidden 5-theme DOM retention)
 * - Strictly scoped CSS + full teardown in `off` mode (zero User-Origin leakage)
 * - Fixes `window.__AGY_THEME__.list()` to include `'edgerunners'` and exposes Edgerunners day/night variant
 * - Zero `autoCheckUpdate` external telemetry requests
 */

const VALID_THEMES = ['off', 'google', 'nebula', 'kanagawa', 'bauhaus', 'claude', 'edgerunners'];

function installCommunityThemes(cfg) {
  const own = String(cfg?.owner || '');
  const stateKey = '__agyCommunityThemesV1';
  const prev = window[stateKey];
  if (prev && prev.owner && own && prev.owner !== own) return { conflict: true };

  function detectHostDark() {
    const body = document.body;
    const html = document.documentElement;
    if (!body) return false;
    if (body.classList.contains('theme-dark') || body.classList.contains('vscode-dark') || html.classList.contains('dark')) return true;
    try {
      const bg = getComputedStyle(body).backgroundColor || '';
      const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(bg);
      if (m) {
        const lum = 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
        return lum < 128;
      }
    } catch {}
    return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function applyConfig(nextCfg) {
    const c = nextCfg || {};
    const html = document.documentElement;
    const theme = VALID_THEMES.includes(c.themeId) ? c.themeId : 'off';
    const variant = c.edgerunnersVariant === 'nighttime' ? 'nighttime' : 'daybreak';
    const mediaOrigin = String(c.mediaOrigin || '');
    const mediaToken = String(c.mediaToken || '');
    const performanceGuard = Boolean(c.performanceGuardEnabled);

    if (theme === 'off') {
      html.removeAttribute('data-agy-community-theme');
      html.removeAttribute('data-agy-ck-dark');
      html.removeAttribute('data-agy-ck-chat');
      html.removeAttribute('data-agy-ck-motion');
      html.removeAttribute('data-agy-ck-scope');
      html.removeAttribute('data-agy-ck-browser-hole');
      html.removeAttribute('data-er-variant');
      document.getElementById('agy-community-theme-css')?.remove();
      document.getElementById('agy-art-layer')?.remove();
      return { applied: false, theme: 'off', dark: detectHostDark() };
    }

    let styleEl = document.getElementById('agy-community-theme-css');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'agy-community-theme-css';
      styleEl.setAttribute('data-agy-tools-ui', '1');
      (document.head || document.documentElement).appendChild(styleEl);
    }
    if (typeof c.themeCss === 'string' && c.themeCss && styleEl.dataset.cssHash !== c.themeCssHash) {
      styleEl.textContent = c.themeCss;
      styleEl.dataset.cssHash = String(c.themeCssHash || '');
    }

    const hostDark = detectHostDark();
    const effectiveDark = theme === 'edgerunners' ? variant !== 'daybreak' || hostDark : hostDark;
    html.setAttribute('data-agy-community-theme', theme);
    if (effectiveDark) html.setAttribute('data-agy-ck-dark', '1');
    else html.removeAttribute('data-agy-ck-dark');

    if (theme === 'edgerunners') html.setAttribute('data-er-variant', variant);
    else html.removeAttribute('data-er-variant');

    if (performanceGuard) html.setAttribute('data-agy-ck-motion', 'off');
    else html.removeAttribute('data-agy-ck-motion');

    const hasChat = Boolean(document.querySelector('[data-testid="user-message-bubble"], [data-testid="planner-response-text"]'));
    html.setAttribute('data-agy-ck-chat', hasChat ? '1' : '0');

    const hasHole = Boolean(document.querySelector('[data-browser-hole]:not([data-browser-hole="false"])'));
    if (hasHole) html.setAttribute('data-agy-ck-browser-hole', '1');
    else html.removeAttribute('data-agy-ck-browser-hole');

    const scopeVal = c.communityScope === 'minimal' ? 'minimal' : 'full';
    html.setAttribute('data-agy-ck-scope', scopeVal);

    // Mount ONLY active theme's art layer (never all 6 in DOM at once)
    const sceneTemplate = c.scenesMap && typeof c.scenesMap === 'object' ? c.scenesMap[theme] : '';
    let artLayer = document.getElementById('agy-art-layer');
    if (sceneTemplate) {
      if (!artLayer) {
        artLayer = document.createElement('div');
        artLayer.id = 'agy-art-layer';
        artLayer.className = 'notranslate';
        artLayer.setAttribute('aria-hidden', 'true');
      }
      if (artLayer.dataset.activeTheme !== theme || artLayer.dataset.origin !== mediaOrigin) {
        const rendered = String(sceneTemplate).replace(/__COMMUNITY_ART__\/([a-zA-Z0-9._-]+)/g, (_m, file) => {
          return mediaOrigin && mediaToken
            ? `${mediaOrigin}/community-art/${encodeURIComponent(file)}?token=${encodeURIComponent(mediaToken)}`
            : '';
        });
        const preservedFx = document.getElementById('agy-theme-fx');
        artLayer.innerHTML = rendered;
        if (preservedFx) artLayer.appendChild(preservedFx);
        artLayer.dataset.activeTheme = theme;
        artLayer.dataset.origin = mediaOrigin;
      }
      const mainEl = document.querySelector('main');
      if (mainEl && artLayer.parentElement !== mainEl) {
        mainEl.prepend(artLayer);
      }
    } else if (artLayer) {
      const fx = document.getElementById('agy-theme-fx');
      if (fx) fx.remove();
      artLayer.remove();
    }

    return { applied: true, theme, variant, dark: effectiveDark };
  }

  let obs = prev?.obs || null;
  let unsubSharedMo = prev?.unsubSharedMo || null;
  let rafQueued = false;
  const scheduleThemeSync = () => {
    if (rafQueued) return;
    rafQueued = true;
    requestAnimationFrame(() => {
      rafQueued = false;
      const cur = window[stateKey]?.currentConfig;
      if (cur && cur.themeId && cur.themeId !== 'off') {
        applyConfig(cur);
      }
    });
  };
  if (!obs && typeof MutationObserver !== 'undefined' && document.body) {
    obs = new MutationObserver(scheduleThemeSync);
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  if (!unsubSharedMo && window.__agySharedObserverV1 && typeof window.__agySharedObserverV1.subscribe === 'function') {
    unsubSharedMo = window.__agySharedObserverV1.subscribe('community-themes', scheduleThemeSync);
  }

  function destroy() {
    if (unsubSharedMo) {
      try { unsubSharedMo(); } catch {}
      unsubSharedMo = null;
    }
    if (obs) {
      try { obs.disconnect(); } catch {}
      obs = null;
    }
    applyConfig({ themeId: 'off' });
    delete window[stateKey];
    if (window.__AGY_THEME__?.owner === own) delete window.__AGY_THEME__;
  }

  const handle = {
    owner: own,
    currentConfig: cfg,
    obs,
    unsubSharedMo,
    status() {
      const t = handle.currentConfig?.themeId || 'off';
      return { enabled: Boolean(t && t !== 'off'), theme: t };
    },
    update(nextCfg) {
      handle.currentConfig = nextCfg;
      return applyConfig(nextCfg);
    },
    destroy,
  };
  window[stateKey] = handle;

  // Exposed compatibility API (remediated: `.list()` includes 'edgerunners')
  window.__AGY_THEME__ = {
    owner: own,
    list: () => ['google', 'nebula', 'kanagawa', 'bauhaus', 'claude', 'edgerunners', 'off'],
    get: () => document.documentElement.getAttribute('data-agy-community-theme') || 'off',
    set: (themeId) => {
      const binding = String(cfg?.binding || '__agyToolsSend');
      const next = VALID_THEMES.includes(themeId) ? themeId : 'off';
      window[binding]?.(JSON.stringify({ owner: own, type: 'community-dial-action', themeId: next }));
    },
  };

  return applyConfig(cfg);
}

function buildCommunityThemesBootstrapScript(options = {}) {
  const {
    owner = '',
    binding = '__agyToolsSend',
    enabled = false,
    themeId = 'off',
    edgerunnersVariant = 'daybreak',
    mediaOrigin = '',
    mediaToken = '',
    themeCss = '',
    themeCssHash = '',
    scenesMap = null,
    performanceGuardEnabled = false,
    communityScope = 'full',
  } = options;
  const own = JSON.stringify(String(owner || ''));
  if (!enabled || !themeId || themeId === 'off') {
    return `(window.__agyCommunityThemesV1?.owner===${own}?window.__agyCommunityThemesV1.destroy():null)`;
  }
  const payload = {
    owner: String(owner || ''),
    binding: String(binding || '__agyToolsSend'),
    themeId,
    edgerunnersVariant,
    mediaOrigin,
    mediaToken,
    themeCss,
    themeCssHash,
    scenesMap: scenesMap || {},
    performanceGuardEnabled: Boolean(performanceGuardEnabled),
    communityScope: communityScope === 'minimal' ? 'minimal' : 'full',
  };
  return `(${installCommunityThemes.toString()})(${JSON.stringify(payload)})`;
}

module.exports = {
  VALID_THEMES,
  installCommunityThemes,
  buildCommunityThemesBootstrapScript,
};
