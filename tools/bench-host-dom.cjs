// P0 Benchmark 1: Real Chromium Host DOM Layout & Long-Task Profiler
// Measures getBoundingClientRect / getComputedStyle / querySelectorAll / LongTasks across 1.5k, 3.5k, 9k, 15k DOM nodes.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');

const ROOT = path.resolve(__dirname, '..');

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

async function runHostDomBenchmark({ sizes = [1500, 3500, 9000, 15000], scanMode } = {}) {
  const playwright = require('playwright');
  const executablePath = resolveChromiumExecutable();
  const { installTheme } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/theme.cjs'));
  const i18n = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs'));
  const tr = i18n.buildTranslationPayload('zh-CN');

  const payload = {
    owner: 'bench-dom-owner',
    enabled: true,
    skinEnabled: true,
    wallpaperEnabled: false,
    outputMode: 'transparent',
    activeWorkspacePreset: 'claude-code-desktop',
    dark: true,
    opacity: 0.72,
    greetingsEnabled: true,
    welcomeCardsEnabled: true,
    translationEnabled: true,
    translationLang: 'zh-CN',
    translationDict: tr.dict,
    translationPatterns: tr.patterns,
    translationKey: 'zh-CN',
    willowMaxWidthEnabled: true,
    willowTopAccentLine: true,
    willowSlimScrollbar: true,
    timelineRailEnabled: true,
    composerQuickBtnEnabled: true,
    composerGlowEnabled: true,
    forkChatEnabled: true,
    enhancedCompactEnabled: true,
    hiveCodeFoldEnabled: true,
    composerDragEnabled: true,
    composerOffsetY: 80,
    ...(scanMode ? { hostScanMode: scanMode } : {}),
  };

  const installExpr = `(${installTheme.toString()})(${JSON.stringify(payload)})`;
  const browser = await playwright.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const html = `<!doctype html><html><body style="background:#111;color:#eee;margin:0">
    <div id="root" style="display:flex;height:100vh">
      <aside class="sidebar" style="width:260px;background:#181820">
        <button>New Chat</button><button>Settings</button><button>Artifacts</button>
      </aside>
      <main style="flex:1;display:flex;flex-direction:column;position:relative">
        <div id="feed" style="flex:1;overflow:auto;padding:20px"></div>
        <div data-testid="agent-input-box" class="surface-composer" style="margin:12px auto;width:720px;padding:12px;background:#1e1e2a">
          <div contenteditable="true" style="min-height:42px">Ask anything</div>
          <div class="toolbar"><button>Gemini 4 Carbon</button><button>Send</button></div>
        </div>
      </main>
    </div>
  </body></html>`;

  const results = [];
  try {
    for (const targetNodes of sizes) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.setContent(html);
      await page.evaluate((count) => {
        const feed = document.getElementById('feed');
        const turns = Math.max(4, Math.floor(count / 25));
        for (let t = 0; t < turns; t++) {
          const art = document.createElement('div');
          art.className = 'scroll-mt-4';
          art.setAttribute('data-message-author-role', t % 2 ? 'assistant' : 'user');
          art.style.cssText = 'padding:10px;margin-bottom:8px;background:rgba(28,30,40,0.92)';
          for (let j = 0; j < 22; j++) {
            const el = document.createElement(j === 5 ? 'pre' : j === 10 ? 'button' : 'div');
            el.textContent = j === 10 ? 'Copy' : `Turn ${t} block ${j} working on layout benchmark verification.`;
            art.appendChild(el);
          }
          feed.appendChild(art);
        }
      }, targetNodes);

      const domNodes = await page.evaluate(() => document.querySelectorAll('*').length);
      const t0 = performance.now();
      await page.evaluate(installExpr);
      const installMs = +(performance.now() - t0).toFixed(1);
      await page.waitForTimeout(1100);

      const metrics = await page.evaluate(async () => {
        let gbcrCalls = 0;
        let gcsCalls = 0;
        let qsaCalls = 0;
        let gbcrMs = 0;
        let qsaMs = 0;
        const origGbcr = Element.prototype.getBoundingClientRect;
        const origGcs = window.getComputedStyle;
        const origQsaD = Document.prototype.querySelectorAll;
        const origQsaE = Element.prototype.querySelectorAll;

        Element.prototype.getBoundingClientRect = function (...a) {
          gbcrCalls++;
          const s = performance.now();
          const r = origGbcr.apply(this, a);
          gbcrMs += performance.now() - s;
          return r;
        };
        window.getComputedStyle = function (...a) {
          gcsCalls++;
          return origGcs.apply(this, a);
        };
        Document.prototype.querySelectorAll = function (...a) {
          qsaCalls++;
          const s = performance.now();
          const r = origQsaD.apply(this, a);
          qsaMs += performance.now() - s;
          return r;
        };
        Element.prototype.querySelectorAll = function (...a) {
          qsaCalls++;
          const s = performance.now();
          const r = origQsaE.apply(this, a);
          qsaMs += performance.now() - s;
          return r;
        };

        const longTasks = [];
        let po = null;
        try {
          po = new PerformanceObserver((list) => {
            for (const e of list.getEntries()) longTasks.push(Math.round(e.duration));
          });
          po.observe({ entryTypes: ['longtask'] });
        } catch {}

        const feed = document.getElementById('feed');
        const box = document.createElement('div');
        feed.lastElementChild.appendChild(box);

        // 2.0s streaming burst (40 tokens @ 50ms)
        for (let i = 0; i < 40; i++) {
          const sp = document.createElement('span');
          sp.textContent = ' tok_' + i;
          box.appendChild(sp);
          await new Promise((r) => setTimeout(r, 50));
        }
        await new Promise((r) => setTimeout(r, 1100));
        try { po?.disconnect(); } catch {}

        Element.prototype.getBoundingClientRect = origGbcr;
        window.getComputedStyle = origGcs;
        Document.prototype.querySelectorAll = origQsaD;
        Element.prototype.querySelectorAll = origQsaE;

        return {
          gbcrCalls,
          gcsCalls,
          qsaCalls,
          gbcrMs: +gbcrMs.toFixed(2),
          qsaMs: +qsaMs.toFixed(2),
          longTasks,
          maxLongTaskMs: longTasks.length ? Math.max(...longTasks) : 0,
        };
      });

      // Approximate scan invocations during 2s + 1.1s settle (~3 scans at 900ms maxWait)
      const estScans = 3;
      const gbcrPerScanRatio = +((metrics.gbcrCalls / estScans) / Math.max(1, domNodes)).toFixed(4);

      results.push({
        targetNodes,
        domNodes,
        installMs,
        ...metrics,
        gbcrPerScanRatio,
      });
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return results;
}

if (require.main === module) {
  const assertGate = process.argv.includes('--assert-gate');
  const scanModeArg = process.argv.find((a) => a.startsWith('--mode='))?.slice(7);
  runHostDomBenchmark({ scanMode: scanModeArg })
    .then((rows) => {
      console.log(JSON.stringify({ benchmark: 'host-dom', rows }, null, 2));
      if (assertGate) {
        const row9k = rows.find((r) => r.targetNodes >= 9000);
        const row15k = rows.find((r) => r.targetNodes >= 15000);
        if (row9k) {
          assert.ok(row9k.maxLongTaskMs < 50, `9k DOM maxLongTaskMs (${row9k.maxLongTaskMs}ms) must be < 50ms`);
          assert.ok(row9k.gbcrPerScanRatio <= 0.05, `9k DOM gbcrPerScanRatio (${row9k.gbcrPerScanRatio}) must be <= 0.05`);
        }
        if (row15k) {
          assert.ok(row15k.maxLongTaskMs < 50, `15k DOM maxLongTaskMs (${row15k.maxLongTaskMs}ms) must be < 50ms`);
          assert.ok(row15k.gbcrPerScanRatio <= 0.05, `15k DOM gbcrPerScanRatio (${row15k.gbcrPerScanRatio}) must be <= 0.05`);
        }
      }
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}

module.exports = { runHostDomBenchmark };
