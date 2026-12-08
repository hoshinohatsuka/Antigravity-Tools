// P0 Benchmark 2: Deterministic CDP Traffic & Runtime Lifecycle Audit
// Measures cold-mount bytes, steady-state tick bytes, pwCtx context-% update bytes, and stop() cleanup completeness.
const path = require('node:path');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const { HostController } = require(path.join(ROOT, 'Antigravity-Dream-Skin/src/domain/host-controller.cjs'));

const ALL_EPOCH3_GLOBALS = [
  '__agyModelReasoningV1',
  '__agyWidgetRenderersV1',
  '__agyTelemetryDeckV1',
  '__agyPrivacyShowcaseV1',
  '__agyLightCrystalV1',
  '__agyStartupRuntimeV1',
  '__agyHorizonOrbV1',
  '__agyHostMemeV1',
  '__agyProWorkbenchV1',
  '__agyPeriodicTableV1',
];

async function runCdpTrafficBenchmark() {
  let ctxPct = 12;
  const mounted = new Set();
  let currentOwner = null;
  const evalLog = [];
  let phase = 'init';

  const fakeClient = {
    closed: false,
    async send() { return {}; },
    close() { this.closed = true; },
    async evaluate(expr) {
      const code = String(expr || '');
      const bytes = Buffer.byteLength(code, 'utf8');
      evalLog.push({ phase, bytes, snippet: code.slice(0, 72) });

      // Status probe
      if (code.startsWith('({ready:document.readyState')) {
        return {
          ready: 'complete',
          themed: mounted.has('__agyDreamSkinV2'),
          owner: currentOwner,
          fl: mounted.has('__starSuiteFileLinks') ? currentOwner : null,
          rs: mounted.has('__starSuiteReplyStickers') ? currentOwner : null,
          companion: mounted.has('__agyHiveCompanionV1')
            ? { installed: true, owner: currentOwner, domDockActive: true, domDockRect: { left: 100, top: 700, width: 500, height: 42 } }
            : null,
          epoch3: {
            mr: mounted.has('__agyModelReasoningV1'),
            wr: mounted.has('__agyWidgetRenderersV1'),
            td: mounted.has('__agyTelemetryDeckV1'),
            ps: mounted.has('__agyPrivacyShowcaseV1'),
            lc: mounted.has('__agyLightCrystalV1'),
            st: mounted.has('__agyStartupRuntimeV1'),
            ho: mounted.has('__agyHorizonOrbV1'),
            hm: mounted.has('__agyHostMemeV1'),
            pw: mounted.has('__agyProWorkbenchV1'),
            pt: mounted.has('__agyPeriodicTableV1'),
          },
          videoEndedSeq: 0,
          mediaFallbackKey: null,
          loadedFontKey: null,
          hostDark: true,
          composerRect: { left: 200, top: 740, width: 700, height: 80, innerWidth: 1440, innerHeight: 900 },
        };
      }

      const isPureDestroyCall = code.length < 1200 && code.includes('.destroy') && !code.includes('installTheme');
      if (isPureDestroyCall) {
        for (const g of ['__agyDreamSkinV2', '__agyHiveCompanionV1', '__starSuiteFileLinks', '__starSuiteReplyStickers', ...ALL_EPOCH3_GLOBALS]) {
          if (code.includes(g)) mounted.delete(g);
        }
        return { removed: true };
      }

      // Track mounts
      if (code.includes('installTheme') || code.includes('__agyDreamSkinV2')) {
        if (code.includes('installTheme')) mounted.add('__agyDreamSkinV2');
      }
      if (code.includes('__agyHiveCompanionV1') && code.length > 1500) {
        mounted.add('__agyHiveCompanionV1');
      }
      if (code.includes('__starSuiteFileLinks')) {
        if (code.includes('function installFileLinks')) mounted.add('__starSuiteFileLinks');
        else mounted.delete('__starSuiteFileLinks');
      }
      if (code.includes('__starSuiteReplyStickers')) {
        if (code.includes('function syncReplyStickers')) mounted.add('__starSuiteReplyStickers');
        else mounted.delete('__starSuiteReplyStickers');
      }
      for (const g of ALL_EPOCH3_GLOBALS) {
        if (code.includes(g)) {
          const onlyInlineDestroy = !code.includes('function ') && code.includes(`${g}?.owner===`) && code.includes('.destroy()');
          if (onlyInlineDestroy) {
            mounted.delete(g);
          } else {
            mounted.add(g);
          }
        }
      }

      return { applied: true, dark: true };
    },
  };

  const fakeLoader = {
    activeKey: () => 'builtin',
    translationKey: () => 'zh-CN',
    cssThemesKey: () => 'none',
    payload: (s) => ({ ...s }),
    paramsPayload: (s) => ({ ...s }),
  };

  const settings = {
    enabled: true,
    wallpaperEnabled: false,
    proStatuslineEnabled: true,
    commandPaletteEnabled: true,
    periodicTableModelPickerEnabled: true,
    horizonOrbEnabled: true,
    hiveMemeEnabled: true,
    hivePrivacyMode: true,
    hiveLightCrystalMode: 'halo',
    hiveStartupEnabled: true,
    widgetSlots: {
      'composer-dock': 'starry-dock',
      'model-selector': 'pill-bar',
      'thinking-card': 'crystal',
      'telemetry-deck': 'deck',
    },
  };

  const hc = new HostController(fakeLoader, () => {}, {
    discover: async () => ({ target: { webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/fake' } }),
    createClient: () => fakeClient,
    getProWorkbenchContext: () => ({
      workspaceName: 'project',
      branchName: 'main',
      dirtyCount: 2,
      isGitRepo: true,
      contextPercent: ctxPct,
      activeWorkspacePreset: 'claude-code-desktop',
      forkBranchCount: 1,
      checkpoints: [],
      promptCards: [],
    }),
  });
  currentOwner = hc.owner;

  // Phase 1: Cold mount
  phase = 'cold_mount';
  hc.settings = { ...settings };
  await hc.tick();

  // Phase 2: 5 steady-state idle ticks (no changes)
  phase = 'idle_ticks';
  for (let i = 0; i < 5; i++) {
    await hc.tick();
  }

  // Phase 3: 5 pwCtx context-% ticks (12% -> 17%)
  phase = 'pwctx_ticks';
  for (let i = 0; i < 5; i++) {
    ctxPct += 1;
    await hc.tick();
  }

  // Phase 4: stop() cleanup check
  phase = 'stop';
  await hc.stop();

  const sumPhase = (p) =>
    evalLog.filter((e) => e.phase === p).reduce((acc, e) => ({ count: acc.count + 1, bytes: acc.bytes + e.bytes }), { count: 0, bytes: 0 });

  const report = {
    coldMount: sumPhase('cold_mount'),
    idle5Ticks: sumPhase('idle_ticks'),
    pwCtx5Ticks: sumPhase('pwctx_ticks'),
    stopCleanup: sumPhase('stop'),
    undestroyedAfterStop: [...mounted],
  };
  return report;
}

if (require.main === module) {
  const assertGate = process.argv.includes('--assert-gate');
  runCdpTrafficBenchmark()
    .then((report) => {
      console.log(JSON.stringify({ benchmark: 'cdp-traffic', report }, null, 2));
      if (assertGate) {
        assert.equal(
          report.undestroyedAfterStop.length,
          0,
          `stop() leaked host runtimes: ${report.undestroyedAfterStop.join(', ')}`
        );
        // 5 pwCtx updates should only send small JSON updates + probe, not 5 x 300KB full Epoch3 reinjections (< 25 KB total for 5 ticks)
        assert.ok(
          report.pwCtx5Ticks.bytes <= 25 * 1024,
          `5 pwCtx ticks sent ${report.pwCtx5Ticks.bytes} bytes (must be <= 25600 bytes)`
        );
      }
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}

module.exports = { runCdpTrafficBenchmark };
