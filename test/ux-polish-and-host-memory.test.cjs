const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const { installTheme } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/theme.cjs'));
const { buildHostCompanionBootstrapScript } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/companion-runtime.cjs'));
const {
  normalizeHostKey,
  captureHostProfile,
  mergeRestoredProfile,
  countActiveHostFeatures,
  updateHubConfig,
  readHubConfig,
} = require(path.join(ROOT, 'src-hub/migration.cjs'));

function makeRichFakeDom() {
  const listenersByWin = new Map();
  const listenersByDoc = new Map();
  const sentActions = [];
  const dispatchedEvents = [];
  const resizeObservers = [];
  const rafQueue = [];
  let rafSeq = 1;

  function makeNode(nodeType, tag, text = '') {
    const attrs = new Map();
    const children = [];
    const childNodes = [];
    const cls = new Set();
    const styleProps = {};
    const stylePrios = {};
    const listeners = new Map();
    let customRect = null;

    const n = {
      nodeType,
      tagName: nodeType === 1 ? tag.toUpperCase() : undefined,
      nodeValue: nodeType === 3 ? text : null,
      id: '',
      title: '',
      dataset: {},
      offsetHeight: 0,
      scrollHeight: 0,
      clientHeight: 0,
      isConnected: true,
      children,
      childNodes,
      parentElement: null,
      style: {
        setProperty(k, v, p = '') { styleProps[k] = String(v); stylePrios[k] = p ? String(p) : ''; },
        getPropertyValue: (k) => styleProps[k] || '',
        getPropertyPriority: (k) => stylePrios[k] || '',
        removeProperty(k) { delete styleProps[k]; delete stylePrios[k]; },
      },
      classList: {
        add: (...items) => { for (const c of items) { cls.add(c); syncClassName(); } },
        remove: (...items) => { for (const c of items) { cls.delete(c); syncClassName(); } },
        contains: (c) => cls.has(c),
        toggle: (c, f) => {
          const next = f === undefined ? !cls.has(c) : Boolean(f);
          if (next) cls.add(c);
          else cls.delete(c);
          syncClassName();
          return next;
        },
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') this.id = String(v);
        if (k === 'class') {
          this.className = String(v);
          cls.clear();
          for (const part of String(v).split(/\s+/).filter(Boolean)) cls.add(part);
        }
      },
      getAttribute: (k) => attrs.get(k) ?? null,
      hasAttribute: (k) => attrs.has(k),
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'id') this.id = '';
        if (k === 'class') { this.className = ''; cls.clear(); }
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        if (!listeners.has(type)) return;
        listeners.set(type, listeners.get(type).filter((x) => x !== fn));
      },
      matches(sel) {
        return String(sel).split(',').some((part) => {
          const p = part.trim();
          if (!p) return false;
          if (p.includes(':not(')) {
            const base = p.replace(/:not\([^)]*\)/g, '').trim();
            if (base && !this.matches(base)) return false;
            return true;
          }
          if (p.startsWith('#')) return '#' + this.id === p;
          if (p.startsWith('.')) return cls.has(p.slice(1)) || String(this.className).split(/\s+/).includes(p.slice(1));
          const eq = p.match(/^\[([^=\]]+)(?:=['"]?([^'"\]]+)['"]?(?:\s*i)?)?\]$/);
          if (eq) return eq[2] !== undefined ? String(this.getAttribute(eq[1]) || '').toLowerCase() === eq[2].toLowerCase() : this.hasAttribute(eq[1]);
          return this.tagName === p.toUpperCase();
        });
      },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (cur.nodeType === 1 && cur.matches(sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      contains: (node) => node === n || childNodes.some((c) => c === node || c.contains?.(node)),
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (cur) => {
          for (const ch of cur.children) {
            if (ch.matches(sel)) out.push(ch);
            walk(ch);
          }
        };
        walk(n);
        return out;
      },
      setRect(r) { customRect = r; },
      getBoundingClientRect() {
        return typeof customRect === 'function' ? customRect() : (customRect || { left: 0, top: 0, right: 1200, bottom: 800, width: 1200, height: 800 });
      },
      append(...nodes) {
        for (const ch of nodes) {
          ch.parentElement = this;
          ch.isConnected = true;
          childNodes.push(ch);
          if (ch.nodeType === 1) children.push(ch);
        }
      },
      appendChild(ch) {
        this.append(ch);
        return ch;
      },
      prepend(...nodes) {
        for (let i = nodes.length - 1; i >= 0; i--) {
          const ch = nodes[i];
          ch.parentElement = this;
          ch.isConnected = true;
          childNodes.unshift(ch);
          if (ch.nodeType === 1) children.unshift(ch);
        }
      },
      replaceChildren(...nodes) {
        children.length = 0;
        childNodes.length = 0;
        this.append(...nodes);
      },
      remove() {
        this.isConnected = false;
        if (this.parentElement) {
          const i = this.parentElement.children.indexOf(this);
          if (i >= 0) this.parentElement.children.splice(i, 1);
          const j = this.parentElement.childNodes.indexOf(this);
          if (j >= 0) this.parentElement.childNodes.splice(j, 1);
        }
      },
      after(...nodes) {
        if (!this.parentElement) return;
        const p = this.parentElement;
        for (const ch of nodes) {
          ch.parentElement = p;
          ch.isConnected = true;
        }
        const ci = p.children.indexOf(this);
        if (ci >= 0) p.children.splice(ci + 1, 0, ...nodes.filter((c) => c.nodeType === 1));
        else p.children.push(...nodes.filter((c) => c.nodeType === 1));
        const ni = p.childNodes.indexOf(this);
        if (ni >= 0) p.childNodes.splice(ni + 1, 0, ...nodes);
        else p.childNodes.push(...nodes);
      },
    };
    let rawClass = '';
    function syncClassName() {
      rawClass = Array.from(cls).join(' ');
    }
    Object.defineProperty(n, 'className', {
      get() { return rawClass; },
      set(v) {
        cls.clear();
        for (const part of String(v || '').split(/\s+/).filter(Boolean)) cls.add(part);
        rawClass = Array.from(cls).join(' ');
      },
    });
    const styleProxy = new Proxy(n.style, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return styleProps[prop] ?? '';
      },
      set(target, prop, val) {
        if (prop in target) {
          target[prop] = val;
          return true;
        }
        styleProps[prop] = val == null ? '' : String(val);
        return true;
      },
    });
    n.style = styleProxy;
    let rawHtml = '';
    Object.defineProperty(n, 'innerHTML', {
      get() { return rawHtml; },
      set(v) {
        rawHtml = String(v || '');
        if (rawHtml.includes('agy-home-actor')) {
          n.children.length = 0;
          n.childNodes.length = 0;
          const sub = makeNode(1, 'div');
          sub.setAttribute('class', 'agy-home-stage-sub');
          sub.textContent = '✦ 5 位星穹伙伴';
          const cast = makeNode(1, 'div');
          cast.setAttribute('class', 'agy-home-cast');
          for (const id of ['neon', 'hydrogen', 'carbon', 'claude', 'gpt']) {
            const btn = makeNode(1, 'button');
            btn.setAttribute('class', 'agy-home-actor');
            btn.setAttribute('data-home-role', id);
            const img = makeNode(1, 'img');
            const sp = makeNode(1, 'span', id);
            btn.append(img, sp);
            cast.append(btn);
          }
          n.append(sub, cast);
        } else if (rawHtml.includes('agy-wcard')) {
          n.children.length = 0;
          n.childNodes.length = 0;
        }
      },
    });
    Object.defineProperty(n, 'textContent', {
      get() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join(''); },
      set(v) {
        if (this.nodeType === 3) this.nodeValue = String(v);
        else {
          const tn = makeNode(3, '', String(v));
          this.childNodes.length = 0;
          this.children.length = 0;
          this.append(tn);
        }
      },
    });
    if (nodeType === 1 && text) n.append(makeNode(3, '', text));
    return n;
  }

  const docEl = makeNode(1, 'html');
  const head = makeNode(1, 'head');
  const body = makeNode(1, 'body');
  const root = makeNode(1, 'div');
  root.id = 'root';
  docEl.append(head, body);
  body.append(root);

  const findById = (cur, id) => {
    if (cur.id === id) return cur;
    for (const c of cur.children) {
      const hit = findById(c, id);
      if (hit) return hit;
    }
    return null;
  };

  class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const win = {
    navigator: { userAgent: 'Antigravity/2.0' },
    devicePixelRatio: 2,
    innerHeight: 800,
    innerWidth: 1200,
    __agyToolsSend: (raw) => sentActions.push(JSON.parse(raw)),
    requestAnimationFrame: (cb) => {
      const id = rafSeq++;
      rafQueue.push({ id, cb });
      return id;
    },
    cancelAnimationFrame: (id) => {
      const idx = rafQueue.findIndex((x) => x.id === id);
      if (idx >= 0) rafQueue.splice(idx, 1);
    },
    addEventListener(type, fn) {
      if (!listenersByWin.has(type)) listenersByWin.set(type, []);
      listenersByWin.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!listenersByWin.has(type)) return;
      listenersByWin.set(type, listenersByWin.get(type).filter((x) => x !== fn));
    },
    dispatchEvent(ev) {
      dispatchedEvents.push(ev);
      for (const fn of [...(listenersByWin.get(ev.type) || [])]) fn(ev);
      return true;
    },
    CustomEvent,
  };
  win.window = win;
  win.document = {
    hidden: false,
    body,
    head,
    documentElement: docEl,
    createElement: (t) => makeNode(1, t),
    getElementById: (id) => findById(docEl, id),
    querySelector: (s) => docEl.querySelector(s),
    querySelectorAll: (s) => docEl.querySelectorAll(s),
    addEventListener(type, fn) {
      if (!listenersByDoc.has(type)) listenersByDoc.set(type, []);
      listenersByDoc.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!listenersByDoc.has(type)) return;
      listenersByDoc.set(type, listenersByDoc.get(type).filter((x) => x !== fn));
    },
  };

  class ResizeObserverMock {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      resizeObservers.push(this);
    }
    observe(el) { this.targets.push(el); }
    disconnect() { this.targets.length = 0; }
    triggerAll() { this.cb(this.targets.map((target) => ({ target }))); }
  }

  const sandbox = {
    window: win,
    navigator: win.navigator,
    document: win.document,
    CustomEvent,
    innerHeight: 800,
    innerWidth: 1200,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
    ResizeObserver: ResizeObserverMock,
    AbortController: globalThis.AbortController,
    getComputedStyle: (el) => el._computed || {
      backgroundColor: 'rgb(20, 20, 30)',
      backgroundImage: 'none',
      colorScheme: 'dark',
      overflow: 'visible',
      overflowY: 'visible',
    },
    setTimeout: (fn, ms, ...a) => { const t = setTimeout(fn, ms, ...a); t.unref?.(); return t; },
    clearTimeout,
    setInterval: (fn, ms, ...a) => { const t = setInterval(fn, ms, ...a); t.unref?.(); return t; },
    clearInterval,
    URL,
    Event: globalThis.Event || CustomEvent,
  };

  function flushRaf() {
    let safety = 10;
    while (rafQueue.length && safety-- > 0) {
      const batch = rafQueue.splice(0, rafQueue.length);
      for (const item of batch) item.cb(performance.now());
    }
  }

  return { makeNode, docEl, root, head, body, win, sandbox, resizeObservers, dispatchedEvents, flushRaf };
}

test('UX-1: welcome quick cards render 3 compact frosted square tiles directly beneath greeting and clean up', async () => {
  const { makeNode, root, head, win, sandbox } = makeRichFakeDom();
  const home = makeNode(1, 'div');
  home.setAttribute('class', 'agy-home pt-[30vh]');
  home.setRect({ left: 220, top: 60, right: 1000, bottom: 760, width: 780, height: 700 });
  const h1 = makeNode(1, 'h1', 'Welcome back, Antigravity');
  h1.setRect({ left: 320, top: 180, right: 900, bottom: 230, width: 580, height: 50 });
  const composer = makeNode(1, 'div');
  composer.setAttribute('class', 'surface-composer');
  composer.setRect({ left: 260, top: 610, right: 860, bottom: 720, width: 600, height: 110 });
  home.append(h1, composer);
  root.append(home);

  vm.createContext(sandbox);
  await vm.runInContext(`(${installTheme.toString()})(${JSON.stringify({
    owner: 'ux1',
    skinEnabled: true,
    wallpaperEnabled: false,
    greetingsEnabled: true,
    welcomeCardsEnabled: true,
    composerDragEnabled: false,
    performanceGuardEnabled: false,
  })})`, sandbox);

  const cardsWrap = win.document.getElementById('agy-tools-welcome-cards');
  assert.ok(cardsWrap, 'welcome cards container mounted');
  assert.equal(home.children[1], cardsWrap, 'welcome cards inserted directly after greeting heading');
  assert.equal(cardsWrap.children.length, 3, 'exactly 3 compact cards mounted');
  for (const card of cardsWrap.children) {
    assert.ok(card.classList.contains('agy-wcard'));
    assert.ok(card.querySelector('.agy-wcard-icon'), 'card has compact icon');
    assert.ok(card.querySelector('.agy-wcard-head'), 'card has compact head label');
    assert.ok(card.querySelector('.agy-wcard-desc'), 'card has micro tag');
  }
  const styleText = head.children.map((n) => n.textContent || '').join('\n');
  assert.ok(styleText.includes('width:98px;min-height:74px'), 'cards styled as 98x74 compact square boxes');
  assert.ok(styleText.includes('backdrop-filter:blur(14px)'), 'cards styled with frosted glass blur');

  win.__agyDreamSkinV2.destroy();
  assert.equal(win.document.getElementById('agy-tools-welcome-cards'), null);
});

test('UX-2: lifting composer reclaims flex slot flow for AI underflow below composer and updates on ResizeObserver', async () => {
  const { makeNode, docEl, root, win, sandbox, resizeObservers } = makeRichFakeDom();
  const shell = makeNode(1, 'div');
  shell.setAttribute('data-testid', 'conversation-view');
  shell.setRect({ left: 0, top: 0, right: 1200, bottom: 800, width: 1200, height: 800 });

  const chatScroll = makeNode(1, 'div');
  chatScroll.setAttribute('class', 'chat-scroll-pane');
  chatScroll._computed = { overflowY: 'auto', overflow: 'auto', backgroundColor: 'rgb(20, 20, 30)', backgroundImage: 'none' };
  chatScroll.scrollHeight = 1400;
  chatScroll.clientHeight = 560;
  chatScroll.setRect({ left: 0, top: 0, right: 1200, bottom: 640, width: 1200, height: 640 });

  const composerSlot = makeNode(1, 'div');
  composerSlot.setRect({ left: 0, top: 640, right: 1200, bottom: 750, width: 1200, height: 110 });
  const composer = makeNode(1, 'div');
  composer.setAttribute('class', 'surface-composer');
  composer.setRect({ left: 250, top: 640, right: 950, bottom: 750, width: 700, height: 110 });
  const ta = makeNode(1, 'textarea');
  composer.append(ta);
  composerSlot.append(composer);
  shell.append(chatScroll, composerSlot);
  root.append(shell);

  vm.createContext(sandbox);
  await vm.runInContext(`(${installTheme.toString()})(${JSON.stringify({
    owner: 'ux2',
    skinEnabled: true,
    wallpaperEnabled: false,
    greetingsEnabled: false,
    welcomeCardsEnabled: false,
    composerDragEnabled: true,
    composerOffsetY: 0,
  })})`, sandbox);

  const lifted = win.__agyDreamSkinV2.setComposerOffset(220);
  assert.ok(lifted?.ok && lifted.offsetY >= 200, 'composer moved upward');
  assert.equal(composer.getAttribute('data-agy-composer-lifted'), '1');
  assert.equal(docEl.classList.contains('agy-composer-lifted-flow'), true);
  assert.equal(composerSlot.getAttribute('data-agy-composer-slot'), '1');
  assert.equal(composerSlot.style.getPropertyValue('--agy-composer-lift-h'), '110px');
  assert.equal(chatScroll.getAttribute('data-agy-composer-underflow'), '1');

  // Simulate composer growing taller -> ResizeObserver updates --agy-composer-lift-h dynamically
  composerSlot.setRect({ left: 0, top: 580, right: 1200, bottom: 750, width: 1200, height: 170 });
  composer.setRect({ left: 250, top: 580, right: 950, bottom: 750, width: 700, height: 170 });
  for (const obs of resizeObservers) obs.triggerAll();
  assert.equal(composerSlot.style.getPropertyValue('--agy-composer-lift-h'), '170px');

  // Resetting offset clears underflow classes/attributes
  win.__agyDreamSkinV2.setComposerOffset(0);
  assert.equal(docEl.classList.contains('agy-composer-lifted-flow'), false);
  assert.equal(composerSlot.hasAttribute('data-agy-composer-slot'), false);
  assert.equal(chatScroll.hasAttribute('data-agy-composer-underflow'), false);

  // Lifting again and calling destroy removes 100% of injected markers
  win.__agyDreamSkinV2.setComposerOffset(160);
  assert.equal(docEl.classList.contains('agy-composer-lifted-flow'), true);
  win.__agyDreamSkinV2.destroy();
  assert.equal(docEl.classList.contains('agy-composer-lifted-flow'), false);
  assert.equal(composerSlot.hasAttribute('data-agy-composer-slot'), false);
  assert.equal(chatScroll.hasAttribute('data-agy-composer-underflow'), false);
});

test('UX-3: 5-role frosted stage hugs tightly above statusline/composer and tracks move & ResizeObserver resizes across views', () => {
  const { makeNode, root, head, win, sandbox, resizeObservers, flushRaf } = makeRichFakeDom();
  const home = makeNode(1, 'div');
  home.setAttribute('class', 'agy-home');
  const conv = makeNode(1, 'div');
  conv.setAttribute('data-testid', 'conversation-view');
  const statusline = makeNode(1, 'div');
  statusline.id = 'agy-pro-statusline';
  statusline.setRect({ left: 260, top: 584, right: 820, bottom: 610, width: 560, height: 26 });
  const composer = makeNode(1, 'div');
  composer.setAttribute('class', 'composer-box');
  composer.setRect({ left: 260, top: 616, right: 820, bottom: 726, width: 560, height: 110 });
  const ta = makeNode(1, 'textarea');
  composer.append(ta);
  home.append(composer);
  root.append(home, statusline);

  vm.createContext(sandbox);
  const code = buildHostCompanionBootstrapScript({
    owner: 'ux3',
    mediaOrigin: 'http://127.0.0.1:45555',
    mediaToken: 'tok',
    config: {
      enabled: true,
      widgetSlots: { 'home-stage': 'official-hs-five-cats', 'composer-dock': 'native', 'inline-cat': 'native', 'corner-watermark': 'native', 'ask-stage': 'native', 'voice-pack': 'native' },
    },
    activity: { role: 'neon', action: 'thinking', active: true },
  });
  vm.runInContext(code, sandbox);

  const stage = win.document.getElementById('agy-hive-home-stage');
  assert.ok(stage, '5-role companion stage mounted');
  assert.equal(stage.style.width, '560px');
  assert.equal(stage.style.left, '260px');
  assert.ok(Number.parseInt(stage.style.top, 10) <= 584 - 38, 'stage hugs above statusline above composer');

  const styleText = head.children.map((n) => n.textContent || '').join('\n');
  assert.ok(styleText.includes('backdrop-filter: blur(14px)'), '5-role bar uses frosted glass blur');

  // Switch to chat view, move & widen composer via agy-composer-moved event
  home.remove();
  conv.append(composer);
  root.append(conv);
  statusline.setRect({ left: 200, top: 368, right: 840, bottom: 394, width: 640, height: 26 });
  composer.setRect({ left: 200, top: 400, right: 840, bottom: 520, width: 640, height: 120 });
  win.dispatchEvent(new sandbox.CustomEvent('agy-composer-moved', { detail: { offsetY: 210 } }));
  flushRaf();

  assert.ok(win.document.getElementById('agy-hive-home-stage'), '5-role bar remains visible on chat page');
  assert.equal(stage.style.width, '640px');
  assert.equal(stage.style.left, '200px');
  assert.ok(Number.parseInt(stage.style.top, 10) < 368, '5-role bar moved upward with statusline and composer');

  // Shrink composer -> ResizeObserver adapts bar width and hides secondary labels cleanly
  composer.setRect({ left: 220, top: 420, right: 520, bottom: 510, width: 300, height: 90 });
  statusline.setRect({ left: 220, top: 390, right: 520, bottom: 414, width: 300, height: 24 });
  for (const obs of resizeObservers) obs.triggerAll();
  flushRaf();

  assert.equal(stage.style.width, '300px');
  assert.equal(stage.querySelector('.agy-home-stage-sub').style.display, 'none');

  win.__agyHiveCompanionV1.destroy();
  assert.equal(win.document.getElementById('agy-hive-home-stage'), null);
});

test('UX-4: normalizeHostKey is canonical across exe/asar/root and hub preserves full per-host config across detach & rebind', () => {
  const exeKey = normalizeHostKey('C:\\Users\\Alice\\AppData\\Local\\Programs\\Antigravity\\Antigravity.exe');
  const asarKey = normalizeHostKey('C:\\Users\\Alice\\AppData\\Local\\Programs\\Antigravity\\resources\\app.asar');
  const rootKey = normalizeHostKey('c:/users/alice/appdata/local/programs/antigravity/');
  const otherKey = normalizeHostKey('D:\\PortableApps\\Antigravity-Beta\\Antigravity.exe');

  assert.match(exeKey, /^host-[0-9a-f]{10}$/);
  assert.equal(exeKey, asarKey, 'exe path and app.asar resolve to identical host key');
  assert.equal(exeKey, rootKey, 'exe path and root dir resolve to identical host key');
  assert.notEqual(exeKey, otherKey, 'distinct Antigravity hosts get distinct keys');
  assert.equal(exeKey.includes('alice'), false, 'raw local username never leaks into host key');
  assert.equal(normalizeHostKey(exeKey), exeKey, 'already-normalized host key is idempotent');
  assert.equal(normalizeHostKey('antigravity-default'), 'antigravity-default');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ux4-'));
  const hubPath = path.join(tmpDir, 'hub.json');

  const hostASkin = {
    enabled: true,
    wallpaperEnabled: true,
    outputMode: 'glass',
    fit: 'contain',
    scrim: 48,
    opacity: 82,
    positionX: 40,
    positionY: 30,
    zoom: 1.35,
    customWallpapers: ['D:\\Walls\\star.mp4'],
    activeWallpaper: 'D:\\Walls\\star.mp4',
    wallpaperAtmosphere: 'fireflies',
    uiColorCustomEnabled: true,
    uiPreset: 'sakura',
    uiPalettes: { dark: { accent: '#ff99cc' } },
    greetingsEnabled: true,
    greetingsList: ['欢迎回来，主人'],
    greetingsOrder: 'sequential',
    welcomeCardsEnabled: true,
    fontEnabled: true,
    fontPreset: 'custom-file',
    fontCustomFile: 'D:\\Fonts\\LXGW.woff2',
    fontScale: 1.15,
    translationEnabled: true,
    translationLang: 'neko-zh',
    activeCssThemes: ['builtin:catppuccin-turbo'],
    activeWorkspacePreset: 'starlight-dream',
    widgetSlots: { 'home-stage': 'official-hs-five-cats', 'model-selector': 'official-ms-orbital-halo' },
    composerDragEnabled: true,
    composerOffsetY: 185,
    proStatuslineEnabled: true,
    commandPaletteEnabled: true,
    gitCheckpointAutoEnabled: true,
    hiveMemeEnabled: true,
    horizonOrbEnabled: true,
    horizonOrbPalette: 'solar',
  };
  const hostALabs = {
    shaderEnabled: true,
    shaderComboParticles: true,
    codeGalaxyEnabled: true,
    codeGalaxyConfirmed: true,
    composerGlowEnabled: true,
  };
  const hostAHub = {
    hubProfileMode: 'dream',
    activeWorkspacePreset: 'starlight-dream',
    catPetEnabled: true,
    hachimiPetEnabled: false,
    hostKey: exeKey,
  };

  const hostBSkin = {
    enabled: true,
    wallpaperEnabled: false,
    activeWorkspacePreset: 'claude-code-desktop',
    proStatuslineEnabled: true,
    commandPaletteEnabled: true,
    gitCheckpointAutoEnabled: true,
  };
  const hostBHub = {
    hubProfileMode: 'pro',
    activeWorkspacePreset: 'claude-code-desktop',
    catPetEnabled: false,
    hachimiPetEnabled: true,
    hostKey: otherKey,
  };

  const capA = captureHostProfile(hostASkin, hostALabs, hostAHub);
  const capB = captureHostProfile(hostBSkin, {}, hostBHub);

  updateHubConfig({
    skinEnabled: false,
    hostDetached: true,
    lastHostKey: exeKey,
    lastHostProfile: capA,
    hostProfiles: { [exeKey]: capA, [otherKey]: capB },
  }, hubPath);

  const reloaded = readHubConfig(hubPath);
  assert.equal(Object.keys(reloaded.hostProfiles).length, 2);
  const restoredA = mergeRestoredProfile({ enabled: false }, {}, reloaded.hostProfiles[asarKey]);
  const restoredB = mergeRestoredProfile({ enabled: false }, {}, reloaded.hostProfiles[otherKey]);

  assert.equal(restoredA.skinPatch.enabled, true);
  assert.equal(restoredA.skinPatch.activeWallpaper, 'D:\\Walls\\star.mp4');
  assert.equal(restoredA.skinPatch.fit, 'contain');
  assert.equal(restoredA.skinPatch.scrim, 48);
  assert.equal(restoredA.skinPatch.opacity, 82);
  assert.equal(restoredA.skinPatch.uiPreset, 'sakura');
  assert.deepEqual(restoredA.skinPatch.uiPalettes, { dark: { accent: '#ff99cc' } });
  assert.equal(restoredA.skinPatch.fontCustomFile, 'D:\\Fonts\\LXGW.woff2');
  assert.equal(restoredA.skinPatch.composerOffsetY, 185);
  assert.equal(restoredA.skinPatch.translationLang, 'neko-zh');
  assert.equal(restoredA.skinPatch.proStatuslineEnabled, true);
  assert.equal(restoredA.skinPatch.horizonOrbPalette, 'solar');
  assert.equal(restoredA.labsPatch.codeGalaxyEnabled, true);
  assert.equal(restoredA.hubPatch.hubProfileMode, 'dream');
  assert.equal(restoredA.hubPatch.catPetEnabled, true);
  assert.equal(restoredA.hubPatch.hachimiPetEnabled, false);

  assert.equal(restoredB.hubPatch.hubProfileMode, 'pro');
  assert.equal(restoredB.skinPatch.activeWorkspacePreset, 'claude-code-desktop');
  assert.equal(restoredB.hubPatch.catPetEnabled, false);
  assert.equal(restoredB.hubPatch.hachimiPetEnabled, true);
  assert.ok(countActiveHostFeatures(capA) >= 16);
});

test('UX-5: static redlines (zero forbidden selector, zero innerText, zero taskkill) & v0.7.3 lock hold', () => {
  const redlineHas = new RegExp(':ha' + 's\\(');
  const redlineInnerText = new RegExp('\\.inner' + 'Text\\b');
  const redlineKill = new RegExp('task' + 'kill', 'i');

  const files = [
    'Antigravity-Dream-Skin/src/host/theme.cjs',
    'Antigravity-Dream-Skin/src/host/companion-runtime.cjs',
    'Antigravity-Dream-Skin/src/host/pro-workbench-runtime.cjs',
    'src-hub/migration.cjs',
    'src-hub/main.cjs',
    'src-hub/renderer/renderer.cjs',
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(redlineHas.test(src), false, `${rel} must contain zero relational pseudo-selectors`);
    assert.equal(redlineKill.test(src), false, `${rel} must contain zero force-kill strings`);
    if (rel.includes('src/host/')) {
      assert.equal(redlineInnerText.test(src), false, `${rel} must never use innerText`);
    }
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '0.7.3');
});
