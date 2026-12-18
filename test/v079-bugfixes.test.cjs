'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const { ensureElectronInstalled } = require(path.join(ROOT, 'tools/ensure-electron.cjs'));
const { buildHostProWorkbenchBootstrapScript } = require(path.join(
  ROOT,
  'Antigravity-Dream-Skin/src/host/pro-workbench-runtime.cjs'
));
const { buildHostCompanionBootstrapScript } = require(path.join(
  ROOT,
  'Antigravity-Dream-Skin/src/host/companion-runtime.cjs'
));
const { HostController } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/host-controller.cjs'));
const { DreamSkinThemeLoader } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/theme-loader.cjs'));

function createMockHostDom() {
  const byId = new Map();
  const winListeners = new Map();
  const docListeners = new Map();
  const observerSubscribers = new Map();

  function makeClassList(el) {
    return {
      add(...cls) {
        const set = new Set((el.className || '').split(/\s+/).filter(Boolean));
        for (const c of cls) set.add(c);
        el.className = Array.from(set).join(' ');
      },
      remove(...cls) {
        const set = new Set((el.className || '').split(/\s+/).filter(Boolean));
        for (const c of cls) set.delete(c);
        el.className = Array.from(set).join(' ');
      },
      toggle(c, force) {
        const has = this.contains(c);
        const next = force === undefined ? !has : Boolean(force);
        if (next) this.add(c);
        else this.remove(c);
        return next;
      },
      contains(c) {
        return (el.className || '').split(/\s+/).filter(Boolean).includes(c);
      },
    };
  }

  function matchSingle(el, sel) {
    const s = sel.trim();
    if (!s || el.nodeType !== 1) return false;
    if (s.startsWith('#')) return el.id === s.slice(1);
    if (s.startsWith('.')) return el.classList.contains(s.slice(1));
    if (s.startsWith('[')) {
      const m = s.match(/^\[([^=\]]+)(?:(\*?)=["']?([^"'\]]*)["']?)?(?:\s+i)?\]$/i);
      if (!m) return false;
      const val = el.getAttribute(m[1]);
      if (!m[2] && !m[3]) return val !== null;
      if (m[2] === '*') return String(val || '').toLowerCase().includes(String(m[3] || '').toLowerCase());
      return String(val || '').toLowerCase() === String(m[3] || '').toLowerCase();
    }
    return el.tagName.toLowerCase() === s.toLowerCase();
  }

  function matchAny(el, selector) {
    return String(selector || '')
      .split(',')
      .some((part) => matchSingle(el, part));
  }

  function collect(node, out = []) {
    for (const c of node.children || []) {
      if (c.nodeType === 1) {
        out.push(c);
        collect(c, out);
      }
    }
    return out;
  }

  function makeEl(tagName = 'div') {
    const attrs = new Map();
    const styles = new Map();
    const ev = new Map();
    const el = {
      nodeType: 1,
      tagName: String(tagName).toUpperCase(),
      className: '',
      children: [],
      parentElement: null,
      _rect: { left: 0, top: 0, width: 100, height: 32, right: 100, bottom: 32 },
      _hidden: false,
      _overflowY: 'visible',
      scrollHeight: 0,
      clientHeight: 0,
      _text: '',
      get id() {
        return attrs.get('id') || '';
      },
      set id(v) {
        if (v) {
          attrs.set('id', String(v));
          byId.set(String(v), el);
        } else {
          byId.delete(el.id);
          attrs.delete('id');
        }
      },
      get isConnected() {
        let p = el;
        while (p) {
          if (p === doc.documentElement) return true;
          p = p.parentElement;
        }
        return false;
      },
      get previousElementSibling() {
        if (!el.parentElement) return null;
        const sibs = el.parentElement.children;
        const i = sibs.indexOf(el);
        return i > 0 ? sibs[i - 1] : null;
      },
      setAttribute(k, v) {
        const key = String(k);
        const val = String(v);
        attrs.set(key, val);
        if (key === 'id') byId.set(val, el);
        if (key === 'class') el.className = val;
      },
      getAttribute(k) {
        if (k === 'class') return el.className || null;
        return attrs.has(String(k)) ? attrs.get(String(k)) : null;
      },
      removeAttribute(k) {
        if (k === 'id' && el.id) byId.delete(el.id);
        attrs.delete(String(k));
      },
      hasAttribute(k) {
        return attrs.has(String(k));
      },
      matches(sel) {
        return matchAny(el, sel);
      },
      closest(sel) {
        let p = el;
        while (p && p.nodeType === 1) {
          if (matchAny(p, sel)) return p;
          p = p.parentElement;
        }
        return null;
      },
      contains(target) {
        let p = target;
        while (p) {
          if (p === el) return true;
          p = p.parentElement;
        }
        return false;
      },
      querySelector(sel) {
        return collect(el).find((n) => matchAny(n, sel)) || null;
      },
      querySelectorAll(sel) {
        return collect(el).filter((n) => matchAny(n, sel));
      },
      append(...nodes) {
        for (const n of nodes) {
          if (!n || typeof n === 'string') continue;
          n.parentElement?.removeChild?.(n);
          n.parentElement = el;
          el.children.push(n);
        }
      },
      appendChild(n) {
        el.append(n);
        return n;
      },
      removeChild(n) {
        const i = el.children.indexOf(n);
        if (i >= 0) el.children.splice(i, 1);
        n.parentElement = null;
        return n;
      },
      remove() {
        if (el.id) byId.delete(el.id);
        el.parentElement?.removeChild?.(el);
      },
      addEventListener(t, fn) {
        if (!ev.has(t)) ev.set(t, new Set());
        ev.get(t).add(fn);
      },
      removeEventListener(t, fn) {
        ev.get(t)?.delete(fn);
      },
      getBoundingClientRect() {
        if (el._hidden || styles.get('display') === 'none') return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
        const rect = { ...el._rect };
        const topVal = styles.get('top');
        if (topVal && topVal.endsWith('px')) {
          rect.top = parseFloat(topVal);
          rect.bottom = rect.top + rect.height;
        }
        const leftVal = styles.get('left');
        if (leftVal && leftVal.endsWith('px')) {
          rect.left = parseFloat(leftVal);
          rect.right = rect.left + rect.width;
        }
        const wVal = styles.get('width');
        if (wVal && wVal.endsWith('px')) {
          rect.width = parseFloat(wVal);
          rect.right = rect.left + rect.width;
        }
        return rect;
      },
      set textContent(v) {
        el._text = String(v ?? '');
      },
      get textContent() {
        if (el._text) return el._text;
        return el.children.map((c) => c.textContent).join('');
      },
      get offsetWidth() {
        return el._hidden ? 0 : el._rect.width;
      },
      get offsetHeight() {
        return el._hidden ? 0 : el._rect.height;
      },
      style: {
        set top(v) { styles.set('top', String(v ?? '')); },
        get top() { return styles.get('top') || ''; },
        set left(v) { styles.set('left', String(v ?? '')); },
        get left() { return styles.get('left') || ''; },
        set width(v) { styles.set('width', String(v ?? '')); },
        get width() { return styles.get('width') || ''; },
        set bottom(v) { styles.set('bottom', String(v ?? '')); },
        get bottom() { return styles.get('bottom') || ''; },
        set display(v) { styles.set('display', String(v ?? '')); },
        get display() { return styles.get('display') || ''; },
        setProperty(k, v) {
          styles.set(k, String(v));
        },
        getPropertyValue(k) {
          return styles.get(k) || '';
        },
        removeProperty(k) {
          styles.delete(k);
        },
      },
    };
    el.classList = makeClassList(el);
    return el;
  }

  const docEl = makeEl('html');
  const head = makeEl('head');
  const body = makeEl('body');
  docEl.append(head, body);

  const doc = {
    documentElement: docEl,
    head,
    body,
    hidden: false,
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => {
      const n = byId.get(String(id));
      return n && n.isConnected ? n : null;
    },
    querySelector: (sel) => collect(docEl).find((n) => matchAny(n, sel)) || null,
    querySelectorAll: (sel) => collect(docEl).filter((n) => matchAny(n, sel)),
    addEventListener: (t, fn) => {
      if (!docListeners.has(t)) docListeners.set(t, new Set());
      docListeners.get(t).add(fn);
    },
    removeEventListener: (t, fn) => docListeners.get(t)?.delete(fn),
    elementsFromPoint: null,
  };

  const win = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 860,
    setTimeout: (...args) => { const h = setTimeout(...args); h.unref?.(); return h; },
    clearTimeout,
    setInterval: (...args) => { const h = setInterval(...args); h.unref?.(); return h; },
    clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    getComputedStyle: (el) => ({
      display: el._hidden ? 'none' : 'flex',
      visibility: 'visible',
      opacity: '1',
      pointerEvents: 'auto',
      overflowY: el._overflowY || 'visible',
    }),
    addEventListener: (t, fn) => {
      if (!winListeners.has(t)) winListeners.set(t, new Set());
      winListeners.get(t).add(fn);
    },
    removeEventListener: (t, fn) => winListeners.get(t)?.delete(fn),
    __agySharedObserverV1: {
      subscribe(id, fn) {
        observerSubscribers.set(id, fn);
        return () => observerSubscribers.delete(id);
      },
    },
    triggerSharedMutation() {
      for (const fn of observerSubscribers.values()) fn();
    },
    AbortController,
    CustomEvent: class CustomEvent {
      constructor(type, init) {
        this.type = type;
        this.detail = init?.detail;
      }
    },
  };
  win.window = win;
  win.globalThis = win;
  return { win, doc, body, makeEl, observerSubscribers };
}

test('Bug #1: Pro statusline and Companion stage auto-hide when inline interactive cards or alertdialogs overlap above composer', async (t) => {
  const dom = createMockHostDom();
  t.after(() => {
    try { dom.win.__agyProWorkbenchV1?.destroy?.(); } catch {}
    try { dom.win.__agyHiveCompanionV1?.destroy?.(); } catch {}
  });
  const wrapper = dom.makeEl('div');
  const inlineCard = dom.makeEl('div');
  inlineCard._rect = { left: 200, top: 610, width: 620, height: 84, right: 820, bottom: 694 };
  const allowBtn = dom.makeEl('button');
  allowBtn.textContent = 'Yes, allow this time';
  inlineCard.append(allowBtn);

  const composer = dom.makeEl('div');
  composer.setAttribute('data-testid', 'agent-input-box');
  composer._rect = { left: 200, top: 700, width: 620, height: 80, right: 820, bottom: 780 };
  wrapper.append(inlineCard, composer);
  dom.body.append(wrapper);

  const ctx = vm.createContext(dom.win);
  vm.runInContext(
    buildHostProWorkbenchBootstrapScript({
      owner: 'bug1-owner',
      statuslineEnabled: true,
      commandPaletteEnabled: true,
      branchName: 'main',
      isGitRepo: true,
    }),
    ctx
  );

  const bar = dom.doc.getElementById('agy-pro-statusline');
  assert.ok(bar, 'statusline must mount');
  assert.equal(bar.classList.contains('is-hidden'), true, 'statusline must hide when inline approval card sits above composer');

  // Removing inline card and emitting shared DOM observer update must unhide statusline
  inlineCard.remove();
  dom.win.triggerSharedMutation();
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(bar.classList.contains('is-hidden'), false, 'statusline must re-appear once inline card closes');

  // Chat scroll container sibling with buttons inside an article must NOT falsely hide statusline or home-stage
  const chatScroll = dom.makeEl('div');
  chatScroll._rect = { left: 200, top: 100, width: 620, height: 596, right: 820, bottom: 696 };
  chatScroll._overflowY = 'auto';
  chatScroll.scrollHeight = 1400;
  chatScroll.clientHeight = 596;
  const msgArticle = dom.makeEl('article');
  const copyBtn = dom.makeEl('button');
  copyBtn.textContent = 'Copy';
  msgArticle.append(copyBtn);
  chatScroll.append(msgArticle);
  wrapper.children.unshift(chatScroll);
  chatScroll.parentElement = wrapper;
  dom.win.triggerSharedMutation();
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(bar.classList.contains('is-hidden'), false, 'chat transcript scroll container must not hide statusline');

  // Mounted companion home-stage must stay visible over chatScroll, then yield on alertdialog
  vm.runInContext(
    buildHostCompanionBootstrapScript({
      owner: 'bug1-owner',
      config: { enabled: true, widgetSlots: { 'home-stage': 'pill-stage' } },
      activity: { phase: 'thinking', role: 'neon' },
    }),
    ctx
  );
  const stage = dom.doc.getElementById('agy-hive-home-stage');
  assert.ok(stage, 'home stage must mount');
  assert.equal(stage.classList.contains('is-hidden'), false);

  // elementsFromPoint hitting statusline's own child button must NOT self-hide, while external overlay button DOES hide
  const ownStatusBtn = bar.querySelector('button') || bar;
  let pointHits = [ownStatusBtn];
  dom.doc.elementsFromPoint = () => pointHits;
  dom.win.triggerSharedMutation();
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(bar.classList.contains('is-hidden'), false, 'statusline own button must never trigger self-hide flicker');

  const externalBtn = dom.makeEl('button');
  externalBtn.textContent = 'Submit';
  pointHits = [ownStatusBtn, externalBtn];
  dom.win.triggerSharedMutation();
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(bar.classList.contains('is-hidden'), true, 'external interactive control hit via elementsFromPoint must hide statusline');
  dom.doc.elementsFromPoint = null;
  dom.win.triggerSharedMutation();
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(bar.classList.contains('is-hidden'), false);

  const alertCard = dom.makeEl('div');
  alertCard.setAttribute('role', 'alertdialog');
  alertCard._rect = { left: 210, top: 590, width: 580, height: 90, right: 790, bottom: 680 };
  dom.body.append(alertCard);
  dom.win.triggerSharedMutation();
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(stage.classList.contains('is-hidden'), true, 'home stage must hide behind alertdialog above composer');

  dom.win.__agyProWorkbenchV1.destroy();
  dom.win.__agyHiveCompanionV1.destroy();
  assert.equal(dom.observerSubscribers.size, 0, 'all shared observer subscriptions must clean up on destroy');
});

test('Bug #2: activity-tracker test has no fixed timezone offset literals', () => {
  const src = fs.readFileSync(path.join(ROOT, 'Antigravity-Cat-Widget/test/activity-tracker.test.cjs'), 'utf8');
  assert.equal(src.includes('+08:00'), false);
});

test('Bug #3: package.json wires postinstall ensure-electron and handles skip/present/missing-binary cleanly', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.postinstall, 'node tools/ensure-electron.cjs');
  assert.deepEqual(ensureElectronInstalled({ skipEnv: '1' }), { skipped: true, reason: 'env-skip' });
  assert.deepEqual(ensureElectronInstalled({ skipEnv: 'yes' }), { skipped: true, reason: 'env-skip' });

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ensure-electron-'));
  try {
    assert.deepEqual(ensureElectronInstalled({ root: tmpRoot, skipEnv: '' }), { skipped: true, reason: 'no-install-js' });
    const eDir = path.join(tmpRoot, 'node_modules/electron');
    fs.mkdirSync(eDir, { recursive: true });
    fs.writeFileSync(path.join(eDir, 'install.js'), '// stub');
    const calls = [];
    const res = ensureElectronInstalled({
      root: tmpRoot,
      skipEnv: '',
      execFileSync: (bin, args, opts) => calls.push({ bin, args, cwd: opts.cwd }),
    });
    assert.equal(res.installed, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].args[0], path.join(eDir, 'install.js'));

    fs.mkdirSync(path.join(eDir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(eDir, 'path.txt'), 'electron');
    fs.writeFileSync(path.join(eDir, 'dist/electron'), 'bin');
    assert.deepEqual(ensureElectronInstalled({ root: tmpRoot, skipEnv: '' }), { skipped: true, reason: 'already-installed' });
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Bug #4: HostController syncs all secondary workspace windows via discoverAll and tears them down cleanly', async () => {
  const injectedByUrl = new Map();
  const destroyedByUrl = new Set();
  const closedFileActions = [];
  const sharedFileAction = { close: () => closedFileActions.push('closed') };

  const target1 = { port: 9222, target: { webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/w1' } };
  const target2 = { port: 9222, target: { webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/w2' } };
  let activeTargets = [target1, target2];

  const stateByUrl = new Map([
    [target1.target.webSocketDebuggerUrl, { themed: false }],
    [target2.target.webSocketDebuggerUrl, { themed: false }],
  ]);

  const hc = new HostController(new DreamSkinThemeLoader(), () => {}, {
    discover: async () => activeTargets[0] || null,
    discoverAll: async () => activeTargets,
    fileAction: sharedFileAction,
    createClient: (wsUrl) => ({
      closed: false,
      close() {
        this.closed = true;
      },
      async send() {
        return {};
      },
      async evaluate(expr) {
        const s = stateByUrl.get(wsUrl) || { themed: false };
        if (expr.startsWith('({ready:')) return { ...s, so: true };
        if (expr.startsWith('(async function installTheme')) {
          const p = JSON.parse(expr.slice(expr.lastIndexOf(')({') + 2, -1));
          stateByUrl.set(wsUrl, { themed: true, owner: p.owner });
          injectedByUrl.set(wsUrl, (injectedByUrl.get(wsUrl) || 0) + 1);
          return { applied: true, dark: true };
        }
        if (expr.includes('__agyDreamSkinV2') && expr.includes('destroy')) {
          destroyedByUrl.add(wsUrl);
          stateByUrl.set(wsUrl, { themed: false });
          return null;
        }
        return null;
      },
    }),
  });

  await hc.update({ enabled: true, wallpaperEnabled: false });
  assert.equal(injectedByUrl.get(target1.target.webSocketDebuggerUrl), 1, 'primary window must receive theme');
  assert.equal(injectedByUrl.get(target2.target.webSocketDebuggerUrl), 1, 'secondary window must receive theme');

  hc.syncSilentSettings({ composerOffsetY: 96 });
  assert.equal(hc.extraControllers.get(target2.target.webSocketDebuggerUrl).settings.composerOffsetY, 96);

  // Close window 2 -> secondary controller must stop & destroy
  activeTargets = [target1];
  await hc.tick();
  assert.equal(hc.extraControllers.size, 0);
  assert.equal(destroyedByUrl.has(target2.target.webSocketDebuggerUrl), true);

  // Secondary promotion + >6 window cap + stop()/syncExtraWindows() race guard
  const extraTargets = Array.from({ length: 8 }, (_, idx) => ({
    port: 9222,
    target: { webSocketDebuggerUrl: `ws://127.0.0.1:9222/devtools/page/extra${idx + 1}` },
  }));
  activeTargets = [target1, ...extraTargets];
  await hc.tick();
  assert.equal(hc.extraControllers.size, 6, 'secondary windows must be capped at 6');

  // Simulate primary closing while promoting extra1 without duplicate controllers
  hc.client.close();
  activeTargets = [...extraTargets];
  await hc.tick();
  assert.equal(hc.primaryTargetUrl, extraTargets[0].target.webSocketDebuggerUrl);
  assert.equal(hc.extraControllers.has(extraTargets[0].target.webSocketDebuggerUrl), false, 'promoted target must not remain in extraControllers');

  await hc.stop();
  assert.equal(hc.extraControllers.size, 0);
  assert.equal(destroyedByUrl.has(extraTargets[0].target.webSocketDebuggerUrl), true, 'promoted primary target must destroy cleanly on stop()');
  assert.equal(destroyedByUrl.has(extraTargets[1].target.webSocketDebuggerUrl), true, 'secondary target must destroy cleanly on stop()');
  assert.equal(closedFileActions.length, 0, 'child or borrowed fileAction must not be closed by stop()');

  // Concurrent stop() while discoverAll() is awaiting must leave zero orphan extraControllers
  let releaseDiscover = null;
  let orphanClientCreated = 0;
  const hcRace = new HostController(new DreamSkinThemeLoader(), () => {}, {
    discover: async () => target1,
    discoverAll: () => new Promise((resolve) => { releaseDiscover = () => resolve([target1, target2]); }),
    createClient: (wsUrl) => {
      if (wsUrl === target2.target.webSocketDebuggerUrl) orphanClientCreated++;
      return {
        closed: false,
        close() { this.closed = true; },
        async send() { return {}; },
        async evaluate(expr) {
          if (expr.startsWith('({ready:')) return { themed: false, so: true };
          if (expr.startsWith('(async function installTheme')) return { applied: true, dark: true };
          return null;
        },
      };
    },
  });
  const pendingUpdate = hcRace.update({ enabled: true, wallpaperEnabled: false });
  while (!releaseDiscover) await new Promise((r) => setImmediate(r));
  const stopPromise = hcRace.stop();
  releaseDiscover();
  await Promise.all([pendingUpdate, stopPromise]);
  assert.equal(hcRace.extraControllers.size, 0);
  assert.equal(orphanClientCreated, 0, 'stopping mid-discoverAll must not spawn orphan secondary CDP clients');
});
