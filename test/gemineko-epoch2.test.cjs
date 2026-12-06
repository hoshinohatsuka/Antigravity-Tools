const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

const {
  classifyModelRole,
  classifyToolAction,
  detectTranscriptQuotaSignal,
  parseQuotaResetDurationMs,
  resolveSpriteFile,
  readConversationLiveActivity,
  findActiveConversationActivity,
  getLatestActivity,
  enrichSwarmMembersWithActivity,
  clearActivityTrackerCaches,
  HiveActivityMonitor,
} = require('../shared/hive-activity-tracker.cjs');

const {
  AUDIO_POLICY_DEFAULTS,
  createAudioPool,
  computeSfxPlaybackRate,
  buildHostAudioHelpersSnippet,
} = require('../shared/audio-engine-helpers.cjs');

const {
  DOCK_GRID_SIZE,
  DOCK_DRAG_THRESHOLD,
  hasExceededDragThreshold,
  normalizeDockPosition,
  clampDockToViewport,
  computeSnappedDockPosition,
  shouldDockFlipRight,
  encodeDockPosition,
  decodeDockPosition,
  buildHostDockGeometrySnippet,
} = require('../Antigravity-Dream-Skin/src/host/dock-drag-geometry.cjs');

const {
  GLOBAL_PASSIVE_COOLDOWN_MS,
  KEYWORD_GROUP_COOLDOWN_MS,
  isLateNightHour,
  createVoiceScheduler,
  pickHeadpatVariant,
  resolveHeadpatPlayback,
  DEFAULT_VOICE_CATALOG,
} = require('../Antigravity-Dream-Skin/src/host/voice-runtime.cjs');

const {
  PUBLIC_EASTER_EGG_CATALOG,
  EASTER_EGG_CATALOG,
  ALLOWED_EASTER_EGG_IDS,
  buildHostEasterEggsRuntimeSnippet,
} = require('../Antigravity-Dream-Skin/src/host/easter-eggs-runtime.cjs');

const {
  COMPANION_SLOT_IDS,
  buildHostCompanionBootstrapScript,
} = require('../Antigravity-Dream-Skin/src/host/companion-runtime.cjs');

const { LoopbackMediaServer, validateCustomSkinDir } = require('../Antigravity-Dream-Skin/src/domain/media-server.cjs');
const { DreamSkinSettings } = require('../Antigravity-Dream-Skin/src/domain/settings.cjs');
const { captureHostProfile, mergeRestoredProfile } = require('../src-hub/migration.cjs');
const { composerPlacement, hostPlacement } = require('../Antigravity-Cat-Widget/src/domain/host-visibility.cjs');
const { SettingsManager: CatSettingsManager, ALLOWED_CHARACTER_PACKS } = require('../Antigravity-Cat-Widget/src/domain/settings.cjs');
const { AudioManager } = require('../Antigravity-Cat-Widget/src/domain/audio-manager.cjs');
const heroicTool = require('../tools/build-heroic-live-sprites.cjs');
const animTool = require('../tools/build-animated-sprites.cjs');

function mkTmp(prefix = 'agy-e2-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

test('G-005: classifyModelRole, classifyToolAction, quota signal filtering & transcript tracker work across 5 roles and 6 actions', () => {
  clearActivityTrackerCaches();
  assert.equal(classifyModelRole('gemini-4-neon-pro'), 'neon');
  assert.equal(classifyModelRole('gemini-3-flash-lite'), 'hydrogen');
  assert.equal(classifyModelRole('gemini-4-carbon-ultra'), 'carbon');
  assert.equal(classifyModelRole('claude-sonnet-4-5'), 'claude');
  assert.equal(classifyModelRole('gpt-5-codex'), 'gpt');

  assert.equal(classifyToolAction('mcp_agy-dart_fast_read_file', false, true), 'reading');
  assert.equal(classifyToolAction('edit_file', false, true), 'editing');
  assert.equal(classifyToolAction('run_command', false, true), 'running');
  assert.equal(classifyToolAction('ask_question', false, true), 'asking');
  assert.equal(classifyToolAction('', true, true), 'thinking');
  assert.equal(classifyToolAction('run_command', true, false), 'idle');

  assert.equal(parseQuotaResetDurationMs('Your quota will reset after 4h 30m'), (4 * 3600 + 30 * 60) * 1000);
  const falseAlarm = detectTranscriptQuotaSignal({ type: 'ERROR_MESSAGE', error: 'Image generation quota exceeded for this style' });
  assert.equal(falseAlarm.state, 'none');
  const real429 = detectTranscriptQuotaSignal({ type: 'API_ERROR', error: 'HTTP 429 RESOURCE_EXHAUSTED resets after 2h 15m' });
  assert.equal(real429.state, 'low');
  assert.equal(real429.resetAfterMs, (2 * 3600 + 15 * 60) * 1000);

  const tmpApp = mkTmp('agy-brain-');
  const convId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const logsDir = path.join(tmpApp, 'brain', convId, '.system_generated', 'logs');
  fs.mkdirSync(logsDir, { recursive: true });
  const now = Date.now();
  const rows = [
    { type: 'PLANNER_RESPONSE', model: 'claude-sonnet-4-5', thinking: 'planning', toolCalls: [{ name: 'edit_file' }], createdAt: new Date(now - 2000).toISOString() },
  ];
  fs.writeFileSync(path.join(logsDir, 'transcript.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');

  const convAct = readConversationLiveActivity(path.join(tmpApp, 'brain', convId), now, 45000);
  assert.equal(convAct.role, 'claude');
  assert.equal(convAct.action, 'editing');
  assert.equal(convAct.active, true);
  assert.equal(convAct.spriteFile, 'claude-editing.png');

  const latest = getLatestActivity({ appDataDirs: [tmpApp], nowMs: now, preferredConversationId: convId });
  assert.equal(latest.conversationId, convId);
  assert.equal(latest.role, 'claude');
  assert.equal(latest.action, 'editing');

  // Missing sprites directory must degrade gracefully without throwing
  const fallbackSprite = resolveSpriteFile('gpt', 'running', path.join(tmpApp, 'nonexistent-sprites-dir'));
  assert.equal(fallbackSprite, 'gpt-running.png');

  // HiveActivityMonitor emits change
  const mon = new HiveActivityMonitor({ appDataDirs: [tmpApp], nowFn: () => now });
  let emitted = 0;
  mon.on('change', () => { emitted += 1; });
  mon.scan();
  mon.scan(); // identical -> should not re-emit
  assert.equal(emitted, 1);
  mon.stop();

  const swarm = enrichSwarmMembersWithActivity({ members: [{ name: 'w1', model: 'gpt-5', status: 'working', currentTask: 'npm test' }] }, [tmpApp], now);
  assert.equal(swarm.members[0].geminekoRole, 'gpt');
  assert.equal(swarm.members[0].action, 'running');
});

test('G-006: dock-drag-geometry snaps to 16px grid & guides, supports Alt free mode, flips with hysteresis and round-trips', () => {
  assert.equal(DOCK_GRID_SIZE, 16);
  assert.equal(DOCK_DRAG_THRESHOLD, 6);
  assert.equal(hasExceededDragThreshold(10, 10, 13, 13, 6), false);
  assert.equal(hasExceededDragThreshold(10, 10, 16, 10, 6), true);

  const viewport = { width: 1280, height: 800 };
  const dockSize = { width: 180, height: 80 };
  const composerRect = { left: 300, top: 650, width: 680, height: 90 };

  // 16px grid snap away from guides
  const gridSnap = computeSnappedDockPosition({ rawLeft: 215, rawTop: 219, dockSize, viewport, composerRect });
  assert.equal(gridSnap.mode, 'grid');
  assert.equal(gridSnap.left % 16, 0);
  assert.equal(gridSnap.top % 16, 0);

  // First-priority guide snap near composer left inset (300 + 12 = 312)
  const guideSnap = computeSnappedDockPosition({ rawLeft: 316, rawTop: 565, dockSize, viewport, composerRect });
  assert.equal(guideSnap.mode, 'guide');
  assert.equal(guideSnap.snappedX.id, 'composer-left');
  assert.equal(guideSnap.left, 312);

  // Alt disables snapping for 1px fine tuning
  const altFree = computeSnappedDockPosition({ rawLeft: 315, rawTop: 217, dockSize, viewport, composerRect, altKey: true });
  assert.equal(altFree.mode, 'free');
  assert.equal(altFree.left, 315);
  assert.equal(altFree.top, 217);

  // Hysteresis flip
  assert.equal(shouldDockFlipRight({ left: 560, dockWidth: 180, viewportWidth: 1280, currentIsRight: false }), false);
  assert.equal(shouldDockFlipRight({ left: 620, dockWidth: 180, viewportWidth: 1280, currentIsRight: false }), true);
  assert.equal(shouldDockFlipRight({ left: 540, dockWidth: 180, viewportWidth: 1280, currentIsRight: true }), true);

  // Viewport clamping & encode/decode round-trip
  const clamped = clampDockToViewport(-50, 9999, dockSize, viewport, 8);
  assert.equal(clamped.left, 8);
  assert.equal(clamped.top, 800 - 80 - 8);

  const encodedComp = encodeDockPosition({ left: 312, top: 568, dockSize, viewport, composerRect });
  assert.equal(encodedComp.anchor, 'composer');
  const decodedComp = decodeDockPosition({ position: encodedComp, dockSize, viewport, composerRect });
  assert.equal(decodedComp.anchor, 'composer');
  assert.equal(decodedComp.left, 312);
  assert.equal(decodedComp.top, 568);

  const encodedVp = encodeDockPosition({ left: 960, top: 80, dockSize, viewport, composerRect });
  assert.equal(encodedVp.anchor, 'viewport');
  const decodedVp = decodeDockPosition({ position: encodedVp, dockSize, viewport: { width: 1600, height: 900 }, composerRect });
  assert.equal(decodedVp.left, 1600 - 180 - encodedVp.marginX);
  assert.equal(normalizeDockPosition({ anchor: 'bad' }), null);
  assert.ok(buildHostDockGeometrySnippet().includes('computeSnappedDockPosition'));
});

test('G-006 / G-008: Cat-Widget anti-overlap avoids active DOM composer-dock & shares 5-role packs and headpat pool cleanly', () => {
  const area = { x: 0, y: 0, width: 1600, height: 960 };
  const dim = { width: 360, height: 524 };
  const composerRect = { left: 360, top: 780, width: 840, height: 80, innerWidth: 1600, innerHeight: 960 };

  const base = composerPlacement(area, 220, dim, composerRect);
  assert.equal(base.avoidedDomDock, undefined);

  // Overlapping DOM dock at left side of composer shifts Cat-Widget clear of DOM dock & stays above taskbar
  const shifted = composerPlacement(area, 220, dim, composerRect, {
    domDockActive: true,
    domDockRect: { left: 372, top: 700, width: 220, height: 76, innerWidth: 1600, innerHeight: 960 },
    autoAvoidDomDock: true,
  });
  assert.equal(shifted.avoidedDomDock, true);
  assert.ok(shifted.visualX >= 372 + 220, 'Cat-Widget visualX must clear DOM dock box');
  assert.ok(shifted.bounds.y + shifted.bounds.height <= area.height);

  // When autoAvoidDomDock is disabled, original placement stays intact
  const disabledAvoid = composerPlacement(area, 220, dim, composerRect, {
    domDockActive: true,
    domDockRect: { left: 372, top: 700, width: 220, height: 76, innerWidth: 1600, innerHeight: 960 },
    autoAvoidDomDock: false,
  });
  assert.equal(disabledAvoid.visualX, base.visualX);

  const hostPl = hostPlacement(
    { kind: 'host', bounds: { x: 100, y: 40, width: 1400, height: 900 } },
    220, 18, 18, 'composer', { x: 0, y: 0, width: 1920, height: 1040 },
    { left: 320, top: 720, width: 700, height: 70, innerWidth: 1400, innerHeight: 900 },
    { domDockActive: true, domDockRect: { left: 332, top: 640, width: 200, height: 74, innerWidth: 1400, innerHeight: 900 }, autoAvoidDomDock: true }
  );
  assert.equal(hostPl.avoidedDomDock, true);
  assert.ok(hostPl.bounds.y + hostPl.bounds.height <= 940);

  // Settings & shared audio pool
  assert.ok(ALLOWED_CHARACTER_PACKS.includes('hive-claude'));
  const catSet = new CatSettingsManager(path.join(mkTmp('cat-set-'), 'settings.json'));
  catSet.update({ characterPack: 'hive-gpt', headpatVoice: true });
  assert.equal(catSet.get('characterPack'), 'hive-gpt');
  assert.equal(catSet.get('headpatVoice'), true);
  catSet.update({ characterPack: 'malicious-pack' });
  assert.equal(catSet.get('characterPack'), 'gemini-star-v1');

  let fakeNow = 5000;
  const am = new AudioManager({ enabled: true, volume: 0.6, minIntervalMs: 50, now: () => fakeNow });
  let prevVar = 0;
  for (let i = 0; i < 12; i += 1) {
    fakeNow += 100;
    const hp = am.acquireHeadpatVoice('neon');
    assert.ok(hp && hp.url.startsWith('file:'));
    assert.equal(hp.playbackRate, 1.0);
    assert.notEqual(hp.variant, prevVar, 'Headpat voice must not repeat consecutively');
    prevVar = hp.variant;
  }

  // Graceful missing hive audio dir
  const amMissing = new AudioManager({ enabled: true, hiveAudioDir: path.join(mkTmp('no-audio-'), 'missing'), now: () => 99999 });
  assert.equal(amMissing.acquireHeadpatVoice('neon'), null);
});

test('G-007: media-server serves heroic/holo packs, custom skin dir with security guard, /api/activity, and host runtime stays :has()-free/.innerText-free/canvas-free', async () => {
  const customSkinDir = mkTmp('custom-skin-');
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  fs.writeFileSync(path.join(customSkinDir, 'neon-thinking.png'), pngBytes);

  // Security validation on custom skin dir
  assert.equal(validateCustomSkinDir('\\\\server\\share\\skins').ok, false);
  assert.equal(validateCustomSkinDir('C:\\Windows\\System32').ok, false);
  assert.equal(validateCustomSkinDir(path.join(os.homedir(), '.ssh')).ok, false);
  assert.equal(validateCustomSkinDir(customSkinDir).ok, true);

  const hiveAssetsDir = path.join(ROOT, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive');
  const srv = new LoopbackMediaServer({
    hiveAssetsDir,
    customSkinDir,
    getActivity: () => ({ role: 'carbon', action: 'editing', active: true }),
  });
  await srv.start();
  try {
    const holoRes = await httpGet(`http://127.0.0.1:${srv.port}/hive-sprites/claude-idle.png?pack=holo&token=${srv.token}`);
    assert.equal(holoRes.status, 200);
    assert.equal(holoRes.headers['content-type'], 'image/png');

    const heroicRes = await httpGet(`http://127.0.0.1:${srv.port}/hive-sprites/neon-idle.png?pack=heroic&token=${srv.token}`);
    assert.equal(heroicRes.status, 200);

    const customRes = await httpGet(`http://127.0.0.1:${srv.port}/hive-sprites/neon-thinking.png?skin=custom&token=${srv.token}`);
    assert.equal(customRes.status, 200);
    assert.equal(Buffer.compare(customRes.body, pngBytes), 0);

    const actForbidden = await httpGet(`http://127.0.0.1:${srv.port}/api/activity?token=bad`);
    assert.equal(actForbidden.status, 403);

    const actRes = await httpGet(`http://127.0.0.1:${srv.port}/api/activity?token=${srv.token}`);
    assert.equal(actRes.status, 200);
    const actJson = JSON.parse(actRes.body.toString('utf8'));
    assert.equal(actJson.ok, true);
    assert.equal(actJson.activity.role, 'carbon');
  } finally {
    await srv.close();
  }

  // MIT build tools module contracts
  assert.deepEqual(heroicTool.parseArgs(['--src-dir', 'a', '--frames', '12']), { 'src-dir': 'a', frames: '12' });
  assert.throws(() => heroicTool.buildHeroicLiveSprites({ srcDir: path.join(os.tmpdir(), 'does-not-exist-xyz') }), /不存在/);
  assert.equal(animTool.ALIAS_MAP['neko-queen.png'], 'neon-thinking.png');

  // Host scripts redline static audit: 0 :has(, 0 .innerText, 0 canvas drawImage, valid JS syntax
  const companionFiles = [
    'Antigravity-Dream-Skin/src/host/dock-drag-geometry.cjs',
    'Antigravity-Dream-Skin/src/host/voice-runtime.cjs',
    'Antigravity-Dream-Skin/src/host/easter-eggs-runtime.cjs',
    'Antigravity-Dream-Skin/src/host/companion-runtime.cjs',
  ];
  for (const rel of companionFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(src.includes('.innerText'), false, `${rel} must not contain .innerText`);
    assert.equal(/:has\s*\(/.test(src), false, `${rel} must not contain :has() CSS selector`);
    assert.equal(src.includes('drawImage'), false, `${rel} must not redraw APNG onto canvas`);
  }

  assert.equal(COMPANION_SLOT_IDS.length, 7);
  const bootstrapCode = buildHostCompanionBootstrapScript({ owner: 'test', config: { enabled: true } });
  assert.equal(bootstrapCode.includes(':has('), false);
  assert.equal(bootstrapCode.includes('.innerText'), false);
  // Valid JS parse via vm.Script
  new vm.Script(bootstrapCode);
});

test('G-008: createAudioPool, SFX pitch jitter, voice 90s/10m cooldowns, night-hour ducking & 12 Easter Eggs work accurately', () => {
  let now = 1000;
  const pool = createAudioPool({ maxVoices: 4, cooldownMs: 50, nowFn: () => now });
  const h1 = { id: 1 }, h2 = { id: 2 }, h3 = { id: 3 }, h4 = { id: 4 }, h5 = { id: 5 };

  assert.equal(pool.acquire('sfx-a', h1), true);
  assert.equal(pool.acquire('sfx-a', h2), false, '50ms cooldown blocks rapid duplicate key');
  now += 60;
  assert.equal(pool.acquire('sfx-b', h2), true);
  assert.equal(pool.acquire('sfx-c', h3), true);
  assert.equal(pool.acquire('sfx-d', h4), true);
  assert.equal(pool.totalActive(), 4);
  assert.equal(pool.acquire('sfx-e', h5), false, 'maxVoices=4 rejects 5th active sound');
  assert.equal(pool.release(h1), true);
  assert.equal(pool.acquire('sfx-e', h5), true, 'releasing slot allows next acquire');
  assert.equal(AUDIO_POLICY_DEFAULTS.duckGain, 0.5);
  assert.ok(buildHostAudioHelpersSnippet().includes('createAgyAudioHelpers'));

  for (const r of [0, 0.25, 0.5, 0.75, 1]) {
    const rate = computeSfxPlaybackRate(1, 0.08, () => r);
    assert.ok(rate >= 0.92 && rate <= 1.08);
  }

  assert.equal(isLateNightHour(new Date(2026, 0, 1, 23, 30, 0)), true);
  assert.equal(isLateNightHour(new Date(2026, 0, 1, 14, 0, 0)), false);

  let schedNow = 1_000_000;
  const sched = createVoiceScheduler({ linesMap: DEFAULT_VOICE_CATALOG.lines, nowFn: () => schedNow });
  const cfg = {
    enabled: true,
    focusMode: false,
    widgetSlots: { 'voice-pack': 'official-vp-full-cast' },
    voice: { enabled: true, volume: 0.8 },
    easterEggs: { soundEnabled: true },
  };
  const daytime = new Date(2026, 0, 1, 14, 0, 0);
  const night = new Date(2026, 0, 1, 23, 30, 0);

  const first = sched.evaluate({ cfg, triggerKind: 'event', role: 'neon', voiceId: 'ask-question-1', nowMs: schedNow, nowDate: daytime });
  assert.equal(first.allow, true);
  assert.equal(first.playAudio, true);
  assert.equal(first.volume, 0.8);

  const throttled = sched.evaluate({ cfg, triggerKind: 'event', role: 'neon', voiceId: 'long-thinking-1', nowMs: schedNow + 10_000, nowDate: daytime });
  assert.equal(throttled.allow, false);
  assert.equal(throttled.reason, 'global-cooldown');

  schedNow += GLOBAL_PASSIVE_COOLDOWN_MS + 1000;
  const lateNight = sched.evaluate({ cfg, triggerKind: 'event', role: 'claude', voiceId: 'long-thinking-1', nowMs: schedNow, nowDate: night });
  assert.equal(lateNight.allow, true);
  assert.equal(lateNight.volume, 0.36);

  const kw1 = sched.evaluate({ cfg, triggerKind: 'keyword', role: 'gpt', voiceId: 'kw-hachimi', groupKey: 'hachimi', nowMs: schedNow, nowDate: daytime });
  assert.equal(kw1.allow, true);
  const kw2 = sched.evaluate({ cfg, triggerKind: 'keyword', role: 'gpt', voiceId: 'kw-hachimi', groupKey: 'hachimi', nowMs: schedNow + 30_000, nowDate: daytime });
  assert.equal(kw2.reason, 'keyword-cooldown');
  assert.equal(KEYWORD_GROUP_COOLDOWN_MS, 600_000);

  // Subtitle-only disables audio while keeping text
  const subOnly = sched.evaluate({
    cfg: { ...cfg, widgetSlots: { 'voice-pack': 'official-vp-subtitle-only' } },
    triggerKind: 'easterEgg',
    role: 'neon',
    voiceId: 'code-knead-stamp',
    nowMs: schedNow,
    nowDate: daytime,
  });
  assert.equal(subOnly.allow, true);
  assert.equal(subOnly.playAudio, false);
  assert.equal(subOnly.showSubtitle, true);

  // Headpat non-repeating & spinosaurus gate
  const lastByRole = {};
  let lastV = 0;
  for (let i = 0; i < 40; i += 1) {
    const v = pickHeadpatVariant('claude', lastByRole);
    assert.ok([1, 2, 3].includes(v));
    assert.notEqual(v, lastV);
    lastV = v;
  }
  const spinoBlocked = resolveHeadpatPlayback(cfg, { role: 'neon', variant: 1, isSpinosaurusActive: true });
  assert.equal(spinoBlocked.allow, false);
  assert.equal(spinoBlocked.reason, 'spinosaurus-active');

  assert.equal(PUBLIC_EASTER_EGG_CATALOG.length, 12);
  assert.equal(EASTER_EGG_CATALOG.length, 13);
  assert.ok(ALLOWED_EASTER_EGG_IDS.has('dock-spinosaurus'));
  assert.ok(buildHostEasterEggsRuntimeSnippet().includes('unmount'));
});

test('Epoch 2 Settings & Host Detach/Restore Memory preserve 5-role, skin, dock & unlocked eggs', () => {
  const tmpFile = path.join(mkTmp('skin-e2-'), 'settings.json');
  const s = new DreamSkinSettings(tmpFile);
  const updated = s.update({
    hiveRoleMode: 'claude',
    hiveCharacterSkin: 'crown',
    hiveDockSide: 'right',
    hiveDockLocked: true,
    hiveDockPosition: { anchor: 'viewport', offsetX: 0, offsetY: 0, edgeX: 'right', edgeY: 'bottom', marginX: 32, marginY: 48 },
    hiveVoiceVolume: 150,
    hiveUnlockedEggs: ['dock-spinosaurus', 'unknown-fake-egg', 'dock-spinosaurus', 'watermark-maodie'],
    hiveAutoAvoidCatOverlap: false,
  });
  assert.equal(updated.hiveRoleMode, 'claude');
  assert.equal(updated.hiveCharacterSkin, 'crown');
  assert.equal(updated.hiveDockSide, 'right');
  assert.equal(updated.hiveDockLocked, true);
  assert.equal(updated.hiveVoiceVolume, 100);
  assert.deepEqual(updated.hiveUnlockedEggs, ['dock-spinosaurus', 'watermark-maodie']);
  assert.equal(updated.hiveAutoAvoidCatOverlap, false);

  const profile = captureHostProfile(updated, {});
  const restored = mergeRestoredProfile({}, {}, profile, { forceSkinEnabled: false });
  assert.equal(restored.skinPatch.hiveRoleMode, 'claude');
  assert.equal(restored.skinPatch.hiveCharacterSkin, 'crown');
  assert.equal(restored.skinPatch.hiveDockLocked, true);
  assert.deepEqual(restored.skinPatch.hiveUnlockedEggs, ['dock-spinosaurus', 'watermark-maodie']);
});
