// Benchmark: Long-Session Memory, Incremental Transcript I/O & Shared Host Observer Coalescing (v0.7.9 S4)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');

const ROOT = path.resolve(__dirname, '..');
const { createCommunityPulseService } = require(path.join(ROOT, 'shared/community-pulse-service.cjs'));
const { buildSharedObserverBootstrapSnippet } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/shared-dom-observer.cjs'));
const { buildCommunityDialBootstrapScript } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/community-kit/community-dial-runtime.cjs'));
const { buildCommunityMuseClawdBootstrapScript } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/community-kit/community-muse-clawd-runtime.cjs'));
const { buildCommunityPulseWidgetBootstrapScript } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/community-kit/community-pulse-widget-runtime.cjs'));
const { buildCommunityCodexQuoteBootstrapScript } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/community-kit/community-codex-quote-runtime.cjs'));
const { buildCommunityModelPickerBootstrapScript } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/community-kit/community-model-picker-runtime.cjs'));
const { buildHostHorizonOrbBootstrapScript } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/host/horizon-orb-runtime.cjs'));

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

async function benchPulseIncrementalIo() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-pulse-io-'));
  const convId = '11111111-2222-4333-8444-555555555555';
  const logsDir = path.join(tmpDir, 'brain', convId, '.system_generated', 'logs');
  fs.mkdirSync(logsDir, { recursive: true });
  const txPath = path.join(logsDir, 'transcript.jsonl');

  const pad = 'x'.repeat(2000);
  const lines = [];
  for (let i = 0; i < 1600; i++) {
    lines.push(JSON.stringify({
      type: 'assistant',
      timestamp: `2026-12-17T10:00:${String(i % 60).padStart(2, '0')}Z`,
      usage: { input_tokens: 1200 + i, output_tokens: 180 },
      text: `Step ${i} ${pad}`,
    }));
  }
  fs.writeFileSync(txPath, `${lines.join('\n')}\n`, 'utf8');
  const initialFileBytes = fs.statSync(txPath).size;

  const svc = createCommunityPulseService({
    homeDir: tmpDir,
    agyDir: tmpDir,
    brainDir: path.join(tmpDir, 'brain'),
    configDir: path.join(tmpDir, 'config'),
    settingsPath: path.join(tmpDir, 'pulse-settings.json'),
    telemetryAggregator: {
      getOverview: () => ({ today: { totalTokens: 50000 }, quota: { activePool: { window5h: { remainingPct: 75 } } } }),
      getDaily: () => [],
    },
  });

  try {
    const tCold0 = performance.now();
    await svc.buildFullTelemetryPayload({ convId, compact: true });
    const coldMs = +(performance.now() - tCold0).toFixed(2);
    const statsBefore = svc._getReadStats ? svc._getReadStats() : { bytesRead: 0, reads: 0 };

    const tInc0 = performance.now();
    let appendedBytes = 0;
    for (let k = 0; k < 20; k++) {
      const line = `${JSON.stringify({
        type: 'assistant',
        timestamp: `2026-12-17T10:15:${String(k).padStart(2, '0')}Z`,
        usage: { input_tokens: 3000 + k, output_tokens: 90 },
        text: `Delta turn ${k}`,
      })}\n`;
      fs.appendFileSync(txPath, line, 'utf8');
      appendedBytes += Buffer.byteLength(line, 'utf8');
      await svc.buildFullTelemetryPayload({ convId, compact: true });
    }
    const incTotalMs = +(performance.now() - tInc0).toFixed(2);
    const statsAfter = svc._getReadStats ? svc._getReadStats() : { bytesRead: 0, reads: 0, incrementalReads: 0 };
    const deltaBytesRead = Math.max(0, Number(statsAfter.bytesRead || 0) - Number(statsBefore.bytesRead || 0));
    const deltaIncrementalReads = Math.max(0, Number(statsAfter.incrementalReads || 0) - Number(statsBefore.incrementalReads || 0));

    return {
      initialFileBytes,
      coldMs,
      appendTicks: 20,
      appendedBytes,
      deltaBytesRead,
      deltaIncrementalReads,
      avgAppendTickMs: +(incTotalMs / 20).toFixed(2),
      naiveFullReadBytes: initialFileBytes * 20,
    };
  } finally {
    svc.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function benchSharedObserverInHostDom() {
  const playwright = require('playwright');
  const executablePath = resolveChromiumExecutable();
  const browser = await playwright.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(`<!doctype html><html><body>
      <main id="feed">
        ${Array.from({ length: 24 }, (_, i) => `<div data-testid="user-message-bubble">Hello message #${i}</div>`).join('')}
        <div class="surface-composer" data-testid="agent-input-box">
          <div contenteditable="true">Prompt</div>
          <div class="toolbar"><button>Gemini 3 Pro</button><button>Send</button></div>
        </div>
      </main>
    </body></html>`);

    const owner = 'bench-s4-owner';
    await page.evaluate(buildSharedObserverBootstrapSnippet(owner));
    await page.evaluate(buildCommunityDialBootstrapScript({ owner, enabled: true, activeThemeId: 'google', currentThemeDark: false, binding: '__agyToolsSend' }));
    await page.evaluate(buildCommunityMuseClawdBootstrapScript({ owner, museEnabled: true, clawdEnabled: true, themeId: 'google', mediaOrigin: '', mediaToken: '', binding: '__agyToolsSend' }));
    await page.evaluate(buildCommunityPulseWidgetBootstrapScript({ owner, ringEnabled: true, activeThemeId: 'google', mediaOrigin: '', mediaToken: '', binding: '__agyToolsSend' }));
    await page.evaluate(buildCommunityCodexQuoteBootstrapScript({ owner, enabled: true }));
    await page.evaluate(buildCommunityModelPickerBootstrapScript({ owner, enabled: true }));
    await page.evaluate(buildHostHorizonOrbBootstrapScript({ owner, enabled: true, mode: 'orb' }));

    const stats = await page.evaluate(async () => {
      const subCount = window.__agySharedObserverV1?.subscriberCount?.() || 0;
      const orbBefore = Boolean(window.__agyHorizonOrbV1);
      window.__agyHorizonOrbV1?.destroy?.();
      const orbAfterDestroy = Boolean(window.__agyHorizonOrbV1);

      let callbacks = 0;
      const unsubProbe = window.__agySharedObserverV1.subscribe('bench-probe', () => {
        callbacks += 1;
      });
      const feed = document.getElementById('feed');
      for (let i = 0; i < 40; i++) {
        const sp = document.createElement('span');
        sp.textContent = 'chunk-' + i;
        feed.appendChild(sp);
        await new Promise((r) => setTimeout(r, 8));
      }
      await new Promise((r) => setTimeout(r, 260));
      unsubProbe();

      return {
        subCount,
        orbBefore,
        orbAfterDestroy,
        mutations: 40,
        coalescedWakeups: callbacks,
      };
    });
    await page.close();
    return stats;
  } finally {
    await browser.close();
  }
}

async function runLongSessionPerfBenchmark() {
  const pulse = await benchPulseIncrementalIo();
  const hostDom = await benchSharedObserverInHostDom();
  return { pulse, hostDom };
}

if (require.main === module) {
  const assertGate = process.argv.includes('--assert-gate');
  runLongSessionPerfBenchmark()
    .then((report) => {
      console.log(JSON.stringify({ benchmark: 'long-session-perf', report }, null, 2));
      if (assertGate) {
        assert.ok(report.pulse.deltaBytesRead >= report.pulse.appendedBytes,
          `Incremental transcript read missed appended bytes: read ${report.pulse.deltaBytesRead} for ${report.pulse.appendedBytes} appended`);
        assert.ok(report.pulse.deltaIncrementalReads >= 20,
          `Expected >= 20 incremental transcript reads, got ${report.pulse.deltaIncrementalReads}`);
        assert.ok(report.pulse.deltaBytesRead <= report.pulse.appendedBytes * 4 + 8192,
          `Incremental transcript read byte budget exceeded: read ${report.pulse.deltaBytesRead} for ${report.pulse.appendedBytes} appended`);
        assert.ok(report.pulse.avgAppendTickMs < 80,
          `Avg append tick took ${report.pulse.avgAppendTickMs}ms (must be < 80ms)`);
        assert.ok(report.hostDom.subCount >= 5,
          `Expected >= 5 community runtimes attached to __agySharedObserverV1, got ${report.hostDom.subCount}`);
        assert.equal(report.hostDom.orbAfterDestroy, false, 'HorizonOrb must clear global on destroy()');
        assert.ok(report.hostDom.coalescedWakeups <= 8,
          `Expected coalesced wakeups <= 8 across 40 rapid DOM mutations, got ${report.hostDom.coalescedWakeups}`);
      }
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}

module.exports = { runLongSessionPerfBenchmark };
