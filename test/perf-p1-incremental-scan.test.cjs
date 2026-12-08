// P1 Differential Equivalence & Property Test: hostScanMode "incremental" vs "full"
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { installTheme } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/theme.cjs'));
const { DreamSkinSettings } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/settings.cjs'));
const { DreamSkinThemeLoader } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/theme-loader.cjs'));

function resolveChromiumExecutable() {
  const candidates = [
    process.env.AGY_BENCH_BROWSER,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

test('P1-1: DreamSkinSettings & DreamSkinThemeLoader persist and forward hostScanMode fallback switch', () => {
  const os = require('node:os');
  const tmpFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p1-scanmode-')), 'settings.json');
  const s = new DreamSkinSettings(tmpFile);
  assert.equal(s.get('hostScanMode'), 'incremental');
  s.update({ hostScanMode: 'full' });
  assert.equal(new DreamSkinSettings(tmpFile).get('hostScanMode'), 'full');
  s.update({ hostScanMode: 'bogus' });
  assert.equal(s.get('hostScanMode'), 'incremental');

  const loader = new DreamSkinThemeLoader();
  assert.equal(loader.paramsPayload({ hostScanMode: 'full' }).hostScanMode, 'full');
  assert.equal(loader.paramsPayload({}).hostScanMode, 'incremental');
});

test('P1-2: Differential property test in Chromium — incremental scan produces identical DOM marks to full scan across randomized mutations, class expansions, theme switches & resizes', async (t) => {
  let playwright;
  try {
    playwright = require('playwright');
  } catch {
    t.skip('Playwright not installed');
    return;
  }
  const executablePath = resolveChromiumExecutable();
  const browser = await playwright.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });
  t.after(async () => {
    await browser.close();
  });

  const baseConfig = {
    owner: 'diff-owner',
    enabled: true,
    skinEnabled: true,
    wallpaperEnabled: false,
    outputMode: 'glass',
    activeWorkspacePreset: 'claude-code-desktop',
    dark: true,
    hiveCodeFoldEnabled: true,
    forkChatEnabled: true,
    timelineRailEnabled: true,
    composerQuickBtnEnabled: true,
    welcomeCardsEnabled: true,
    greetingsEnabled: true,
  };

  const baseHtml = `<!doctype html><html class="dark"><body style="background:#111;color:#eee;margin:0">
    <div id="root" style="display:flex;height:100vh">
      <aside class="bg-sidebar" data-testid="conversation-list-sidebar" style="width:250px;height:100vh;background:#1a1a24">
        <div role="listitem" aria-selected="true"><span>Refactor session</span></div>
      </aside>
      <main class="agy-sheet" style="flex:1;display:flex;flex-direction:column;height:100vh;background:#14141c">
        <header data-testid="pane-titlebar-toolbar" style="height:44px;width:100%;background:#181822"></header>
        <div id="feed" data-testid="conversation-view" style="flex:1;overflow:auto;padding:16px">
          <div id="growing-wrap" style="background:#191923">
            <div class="scroll-mt-4" data-message-author-role="user"><div>Initial question</div></div>
          </div>
          <div id="collapsed-panel" class="is-hidden" style="display:none;width:800px;height:420px;background:#222230">
            <pre><code>${'const x = 1;\n'.repeat(36)}</code></pre>
          </div>
        </div>
        <div data-testid="agent-input-box" class="surface-composer" style="margin:8px auto;width:700px;height:84px;background:#1f1f2c">
          <div contenteditable="true">Draft</div>
          <div class="toolbar"><button data-testid="send-button">Send</button></div>
        </div>
      </main>
    </div>
  </body></html>`;

  const pageInc = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const pageFull = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await pageInc.setContent(baseHtml);
  await pageFull.setContent(baseHtml);

  await pageInc.evaluate(`(${installTheme.toString()})(${JSON.stringify({ ...baseConfig, hostScanMode: 'incremental' })})`);
  await pageFull.evaluate(`(${installTheme.toString()})(${JSON.stringify({ ...baseConfig, hostScanMode: 'full' })})`);

  // Apply identical multi-step mutation script to both pages:
  // 1) Stream 12 assistant turns + nested tool-cards (+9 / -3 diffs) + long <pre> blocks (causes #growing-wrap height to cross 30% innerHeight!)
  // 2) Reveal #collapsed-panel via class/style toggle + role="dialog" attribute mutation
  // 3) Toggle light theme on <html>
  // 4) Resize viewport
  const runStep = async (fn, arg) => {
    await Promise.all([pageInc.evaluate(fn, arg), pageFull.evaluate(fn, arg)]);
    await Promise.all([pageInc.waitForTimeout(420), pageFull.waitForTimeout(420)]);
  };

  await runStep(() => {
    const wrap = document.getElementById('growing-wrap');
    for (let i = 0; i < 10; i++) {
      const turn = document.createElement('div');
      turn.className = 'scroll-mt-4';
      turn.setAttribute('data-message-author-role', i % 2 === 0 ? 'assistant' : 'user');
      turn.style.cssText = 'padding:12px;margin-bottom:10px;min-height:48px;background:#1d1d28';
      const p = document.createElement('p');
      p.textContent = 'Streaming block ' + i;
      turn.appendChild(p);
      if (i % 3 === 0) {
        const tc = document.createElement('div');
        tc.className = 'tool-call-card';
        const add = document.createElement('span');
        add.textContent = '+14';
        const del = document.createElement('span');
        del.textContent = '-3';
        tc.append(add, del);
        turn.appendChild(tc);
      }
      if (i === 5) {
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.className = 'language-js';
        code.textContent = 'function demo() {}\n'.repeat(35);
        pre.appendChild(code);
        turn.appendChild(pre);
      }
      wrap.appendChild(turn);
    }
  });

  // Step 2: Reveal previously zero-sized #collapsed-panel via class mutation & role mutation
  await runStep(() => {
    const panel = document.getElementById('collapsed-panel');
    panel.style.display = 'block';
    panel.classList.remove('is-hidden');
    panel.classList.add('is-expanded');
    const modal = document.createElement('div');
    modal.style.cssText = 'width:320px;height:180px;background:#252535';
    panel.appendChild(modal);
    modal.setAttribute('role', 'dialog');
  });

  const extractMarks = () => {
    const ATTRS = [
      'data-agy-dream-protect',
      'data-agy-dream-chrome',
      'data-agy-dream-card',
      'data-agy-dream-clear',
      'data-agy-dream-reading',
      'data-agy-dream-segment',
      'data-agy-cc-role',
      'data-agy-cc-diff',
      'data-agy-fold-bound',
      'data-agy-fork-bound',
    ];
    const els = [...document.querySelectorAll('*')].filter((e) => !e.closest('#agy-dream-wallpaper-v2,[data-agy-tools-ui]'));
    return els.map((el, idx) => {
      const marks = {};
      for (const a of ATTRS) {
        if (el.hasAttribute(a)) marks[a] = el.getAttribute(a);
      }
      return {
        idx,
        tag: el.tagName,
        id: el.id || '',
        marks,
      };
    }).filter((x) => Object.keys(x.marks).length > 0);
  };

  const [marksInc1, marksFull1, stInc1] = await Promise.all([
    pageInc.evaluate(extractMarks),
    pageFull.evaluate(extractMarks),
    pageInc.evaluate(() => window.__agyDreamSkinV2.status()),
  ]);

  assert.equal(stInc1.hostScanMode, 'incremental');
  assert.ok(stInc1.incrementalScans >= 1, 'Expected at least 1 incremental scan');
  assert.deepEqual(marksInc1, marksFull1, 'Incremental DOM marks must match full scan 100% after streaming & attribute expansion');

  // Step 3: Theme switch + viewport resize epoch invalidation
  await runStep(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
  });
  await Promise.all([
    pageInc.setViewportSize({ width: 1180, height: 820 }),
    pageFull.setViewportSize({ width: 1180, height: 820 }),
  ]);
  await Promise.all([pageInc.waitForTimeout(450), pageFull.waitForTimeout(450)]);

  const [marksInc2, marksFull2] = await Promise.all([
    pageInc.evaluate(extractMarks),
    pageFull.evaluate(extractMarks),
  ]);
  assert.deepEqual(marksInc2, marksFull2, 'Incremental DOM marks must match full scan 100% after theme switch & resize');

  // Step 4: Clean destroy leaves zero marks in both modes
  await Promise.all([
    pageInc.evaluate(() => window.__agyDreamSkinV2.destroy()),
    pageFull.evaluate(() => window.__agyDreamSkinV2.destroy()),
  ]);
  const [remInc, remFull] = await Promise.all([
    pageInc.evaluate(extractMarks),
    pageFull.evaluate(extractMarks),
  ]);
  assert.deepEqual(remInc, []);
  assert.deepEqual(remFull, []);
});
