'use strict';

/**
 * @file Top-level runtime coordinator for Antigravity-Hakimi3D-Pet.
 * Remediations over upstream `pet-runtime.js`:
 * - Zero Base64 model string cache in memory (reads binary `Hakimi.glb` Buffer on demand via `assets.cjs`).
 * - Gaze polling checks cursor delta (`|dx| >= 2 || |dy| >= 2`) before emitting IPC & pauses when docked/hidden.
 * - Uses injected `getQuotaSummary()` for hover quota cloud (reuses CommunityPulseService).
 */

const { PetStateMachine } = require('./state-machine.cjs');
const { ClickThroughController, SinglePetWindowManager } = require('./hit-through.cjs');
const { MESSAGE_TYPES, createPetEventMessage, normalizeProtocolMessage } = require('./protocol.cjs');
const { loadArtAssets, readGlbModelBuffer } = require('./assets.cjs');
const { QuotaHoverController } = require('./quota-hover.cjs');
const { ClickReactionController, NON_BUSY_STATES } = require('./click-reaction.cjs');
const { PetActionDispatcher, ACTION_IDS } = require('./actions.cjs');

const PET_SIZES = Object.freeze([75, 90, 100, 115, 130, 150]);
const RENDER_MODES = Object.freeze(['four-state-3d']);

const AMBIENT_CHATTER = Object.freeze({
  think: Object.freeze([
    '\u5bb9\u6211\u60f3\u60f3\u2026',
    '\u7406\u4e00\u7406\u601d\u8def\u2026',
    '\u7ffb\u7ffb\u4e0a\u4e0b\u6587\u2026',
    '\u63a8\u6f14\u65b9\u6848\u4e2d\u2026',
    '\u7422\u78e8\u4e00\u4e0b\u7ec6\u8282\u2026',
  ]),
  type: Object.freeze([
    '\u6572\u4ee3\u7801\u4e2d\u2026',
    '\u6b63\u5728\u52a8\u624b\u5904\u7406\u2026',
    '\u5494\u54d2\u5494\u54d2\u5e72\u6d3b\u4e2d\u2026',
    '\u5199\u597d\u5c31\u7ed9\u4f60\u770b\u2026',
    '\u8dd1\u4e00\u4e0b\u9a8c\u8bc1\u2026',
  ]),
  done: Object.freeze([
    '\u641e\u5b9a\u5566\uff0c\u53cc\u51fb\u56de\u6765\u770b',
    '\u5927\u529f\u544a\u6210\uff01',
    '\u5e72\u5b8c\u6536\u5de5~',
  ]),
});

function scaleGeometry(base, percent) {
  const factor = percent / 100;
  return Object.fromEntries(
    Object.entries(base).map(([key, value]) => [
      key,
      typeof value === 'number'
        ? Math.round(value * factor)
        : Object.fromEntries(Object.entries(value).map(([axis, n]) => [axis, Math.round(n * factor)])),
    ]),
  );
}

class PetRuntimeCoordinator {
  constructor(options = {}) {
    this.createPetWindow = options.createPetWindow;
    this.getCursorScreenPoint = typeof options.getCursorScreenPoint === 'function' ? options.getCursorScreenPoint : () => null;
    this.getDisplayWorkArea = typeof options.getDisplayWorkArea === 'function' ? options.getDisplayWorkArea : () => null;
    this.emitToHost = typeof options.emitToHost === 'function' ? options.emitToHost : () => {};
    this.emitToPetRenderer = typeof options.emitToPetRenderer === 'function' ? options.emitToPetRenderer : () => {};
    this.emitAudioCommand = typeof options.emitAudioCommand === 'function' ? options.emitAudioCommand : () => {};
    this.emitActionNotice = typeof options.emitActionNotice === 'function' ? options.emitActionNotice : () => {};
    this.emitGazeUpdate = typeof options.emitGazeUpdate === 'function' ? options.emitGazeUpdate : () => {};
    this.onFocusHost = typeof options.onFocusHost === 'function' ? options.onFocusHost : null;
    this.cursorPollIntervalMs = options.cursorPollIntervalMs || 16;
    this.gazePollIntervalMs = options.gazePollIntervalMs || 33;
    this.noticeDurationMs = options.noticeDurationMs || 2600;
    this.liftCloudDurationMs = options.liftCloudDurationMs || 250;
    this.doubleClickWindowMs = options.doubleClickWindowMs || 450;
    this.now = typeof options.now === 'function' ? options.now : () => Date.now();

    this.assetBundle = options.assetBundle || loadArtAssets(options.assetsDir || null);
    const resolvedManifest = options.manifest || this.assetBundle.manifest;

    this.windowManager = new SinglePetWindowManager((winOpts) => this.createPetWindow(winOpts));
    this.clickThrough = null;
    this.transitionTimer = null;
    this.cursorPollTimer = null;
    this.hoverTimer = null;
    this.reactionTimer = null;
    this.noticeTimer = null;
    this.ambientTimer = null;
    this.ambientLastText = '';
    this.noticeIsAmbient = false;
    this.lastShortPressAt = 0;
    this.liftCloudTimer = null;
    this.liftCloudEndsAt = null;
    this.menuOpen = false;
    this.windowPaused = false;
    this.seqCounter = 0;
    this.audioSeq = 0;
    this.lastAudioEvent = null;
    this.lastNotice = null;
    this.lastCommandAck = null;
    this.disposed = false;

    this.sm = new PetStateMachine({
      manifest: resolvedManifest,
      config: { ...resolvedManifest.sourceMeta?.transitionTimes, ...options.config },
      dockRect: options.dockRect,
      workArea: options.workArea,
      initialPhase: options.initialPhase || 'dock',
      initialState: options.initialState || 'idle',
      initialPos: options.initialPos || null,
      now: this.now,
      onChange: (snapshot, meta) => this.handleStateChange(snapshot, meta),
    });
    this.baseGeometry = this.sm.geometry;
    this.petSize = PET_SIZES.includes(Number(options.petSize)) ? Number(options.petSize) : 100;
    if (this.petSize !== 100) {
      this.sm.geometry = scaleGeometry(this.baseGeometry, this.petSize);
    }

    this.quotaHover = new QuotaHoverController({
      now: this.now,
      getQuotaSummary: options.getQuotaSummary || null,
      pulseUrl: options.pulseUrl || null,
      fetchPulse: options.fetchPulse,
      ...(options.quotaHoverConfig || {}),
      onChange: () => {
        if (!this.disposed) this.pushSnapshotToRenderer();
      },
    });

    this.reactions = new ClickReactionController({
      now: this.now,
      config: options.reactionConfig,
      onChange: () => {
        if (!this.disposed) {
          this.scheduleReactionTick();
          this.pushSnapshotToRenderer();
        }
      },
    });

    this.soundEnabled = options.soundEnabled !== false;
    this.gazeTimer = null;
    this.lastGazeCursor = null;
    this.lastGazePhase = null;
    this.lastGazeState = null;
    this.renderMode = 'four-state-3d';
    this.idleActivityKey = null;

    this.actions = new PetActionDispatcher({
      platform: options.platform,
      execFileFn: options.execFileFn,
      capabilities: options.capabilities,
      emitHostCommand: (cmdMsg) => {
        if (this.disposed) return false;
        this.emitToHost(cmdMsg);
        return true;
      },
      onReturnToDock: (reason) => this.requestReturnToDock(reason),
      onPlayAudio: (audioKey, source) => this.playAudio(audioKey, source),
      onReaction: (groupKey) => this.reactions.triggerGroup(groupKey),
    });
  }

  nextSeq() {
    this.seqCounter += 1;
    return this.seqCounter;
  }

  ensurePetWindow() {
    if (this.disposed) return null;
    const snapshot = this.getSnapshot();
    const existed = Boolean(this.windowManager.getWindow());
    const win = this.windowManager.ensureWindow({
      width: snapshot.windowSize.width,
      height: snapshot.windowSize.height,
      x: snapshot.windowPos.x,
      y: snapshot.windowPos.y,
    });
    if (win && (!existed || !this.clickThrough)) {
      this.clickThrough = new ClickThroughController(win, { geometry: this.sm.geometry });
      this.clickThrough.setPhase(snapshot.phase);
      win.webContents?.setZoomFactor?.(this.petSize / 100);
    }
    return win;
  }

  getPetWindow() {
    return this.windowManager.getWindow();
  }

  isLiftCloudActive() {
    return this.liftCloudEndsAt !== null && this.now() < this.liftCloudEndsAt;
  }

  hasGlbModel() {
    return Boolean(this.assetBundle && this.assetBundle.glbModel && this.assetBundle.glbModel.exists);
  }

  getGlbModelBuffer() {
    return readGlbModelBuffer(this.assetBundle);
  }

  setWindowPaused(paused) {
    const next = Boolean(paused);
    if (this.windowPaused === next) return;
    this.windowPaused = next;
    this.syncGazeTracking();
  }

  getAssetStatus() {
    return {
      enabled: this.assetBundle.enabled,
      mode: this.assetBundle.mode,
      rootDir: this.assetBundle.rootDir,
      availableSequences: this.assetBundle.availableSequences.slice(),
      missingSequences: this.assetBundle.missingSequences.slice(),
      glbModelAvailable: this.hasGlbModel(),
      audioAvailable: Object.fromEntries(
        Object.entries(this.assetBundle.audio || {}).map(([k, v]) => [k, Boolean(v && v.exists)]),
      ),
    };
  }

  getSnapshot() {
    const reactionState = this.reactions ? this.reactions.getState() : null;
    const base = this.sm.getSnapshot({
      reactionKey: reactionState ? reactionState.currentKey : null,
      liftCloudActive: this.isLiftCloudActive(),
      idleActivityKey: this.idleActivityKey,
    });
    const nowMs = this.now();
    const activeNotice =
      this.lastNotice && (this.lastNotice.expiresAt === null || nowMs < this.lastNotice.expiresAt)
        ? { ...this.lastNotice }
        : null;

    return {
      ...base,
      petSize: this.petSize,
      soundEnabled: this.soundEnabled,
      renderMode: this.renderMode,
      reaction: reactionState,
      quotaHover: this.quotaHover ? this.quotaHover.getState() : null,
      capabilities: this.actions ? this.actions.capabilities : null,
      assets: this.getAssetStatus(),
      notice: activeNotice,
      lastAudioEvent: this.lastAudioEvent ? { ...this.lastAudioEvent } : null,
      lastCommandAck: this.lastCommandAck ? { ...this.lastCommandAck } : null,
    };
  }

  pushSnapshotToRenderer() {
    if (!this.disposed) {
      this.emitToPetRenderer(this.getSnapshot());
    }
  }

  setNotice(text, status = 'info', durationMs = this.noticeDurationMs, options = {}) {
    if (this.noticeTimer) {
      clearTimeout(this.noticeTimer);
      this.noticeTimer = null;
    }
    if (!text) {
      this.lastNotice = null;
      this.noticeIsAmbient = false;
      this.pushSnapshotToRenderer();
      return null;
    }
    const nowMs = this.now();
    const expiresAt = durationMs > 0 ? nowMs + durationMs : null;
    this.noticeIsAmbient = Boolean(options && options.ambient);
    this.lastNotice = { text, status, at: nowMs, expiresAt };
    if (durationMs > 0) {
      this.noticeTimer = setTimeout(() => {
        this.noticeTimer = null;
        if (!this.disposed) {
          this.lastNotice = null;
          this.noticeIsAmbient = false;
          this.pushSnapshotToRenderer();
        }
      }, durationMs);
      if (typeof this.noticeTimer.unref === 'function') this.noticeTimer.unref();
    }
    this.emitActionNotice({ ...this.lastNotice });
    this.pushSnapshotToRenderer();
    return this.lastNotice;
  }

  pickAmbientPhrase(stateKey) {
    const pool = AMBIENT_CHATTER[stateKey];
    if (!Array.isArray(pool) || pool.length === 0) return '';
    if (pool.length === 1) return pool[0];
    let pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick === this.ambientLastText) pick = pool[(pool.indexOf(pick) + 1) % pool.length];
    this.ambientLastText = pick;
    return pick;
  }

  clearAmbientChatter(clearVisible = false) {
    if (this.ambientTimer) {
      clearTimeout(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (clearVisible && this.noticeIsAmbient && this.lastNotice) {
      this.setNotice(null);
    }
  }

  scheduleAmbientChatter(initial = false) {
    this.clearAmbientChatter(false);
    if (this.disposed) return;
    const st = this.sm.state;
    if (this.sm.phase !== 'desktop' || (st !== 'think' && st !== 'type') || this.menuOpen) return;
    const delayMs = initial ? (st === 'think' ? 1600 : 1400) : (7500 + Math.floor(Math.random() * 4500));
    this.ambientTimer = setTimeout(() => {
      this.ambientTimer = null;
      if (this.disposed) return;
      const curState = this.sm.state;
      if (this.sm.phase !== 'desktop' || (curState !== 'think' && curState !== 'type') || this.menuOpen) return;
      const nowMs = this.now();
      const hasPriorityNotice = Boolean(
        this.lastNotice && !this.noticeIsAmbient && (this.lastNotice.expiresAt === null || nowMs < this.lastNotice.expiresAt),
      );
      if (!hasPriorityNotice) {
        const phrase = this.pickAmbientPhrase(curState);
        if (phrase) this.setNotice(phrase, curState, 2500, { ambient: true });
      }
      this.scheduleAmbientChatter(false);
    }, delayMs);
    if (typeof this.ambientTimer.unref === 'function') this.ambientTimer.unref();
  }

  focusHostWindow(options = {}) {
    if (!this.onFocusHost || this.disposed) return { ok: false, action: 'unavailable' };
    try {
      return this.onFocusHost(options) || { ok: true };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  setSoundEnabled(enabled) {
    this.soundEnabled = Boolean(enabled);
    this.setNotice(this.soundEnabled ? '语音播报已开启' : '语音播报已静音', 'info', 1800);
    return this.soundEnabled;
  }

  playAudio(audioKey, source = 'pet') {
    if (!this.soundEnabled) return { played: false, reason: 'muted', audioKey: audioKey || null, url: null };
    if (!audioKey) return { played: false, reason: 'no-audio-key', url: null };
    const entry = this.assetBundle && this.assetBundle.audio ? this.assetBundle.audio[audioKey] : null;
    if (!entry || !entry.exists || !entry.url) {
      return { played: false, reason: (entry && entry.reason) || 'audio-missing', audioKey, url: null };
    }
    this.audioSeq += 1;
    const payload = { id: this.audioSeq, audioKey, url: entry.url, source, volume: 0.14, ts: this.now() };
    this.lastAudioEvent = payload;
    this.emitAudioCommand(payload);
    this.pushSnapshotToRenderer();
    return { played: true, reason: null, audioKey, url: entry.url, id: payload.id };
  }

  syncWorkAreaForPoint(point) {
    if (!point) return;
    const workArea = this.getDisplayWorkArea(point);
    if (workArea) this.sm.updateWorkArea(workArea);
  }

  updateQuotaFromHost(quotaPayload, source = 'host') {
    return this.quotaHover.updateFromHost(quotaPayload, source);
  }

  async refreshQuotaIfStale(force = false) {
    return this.quotaHover.refreshIfStale(force);
  }

  applyHostMessage(raw, source = 'host') {
    if (this.disposed) return { accepted: false, ignoredReason: 'disposed', snapshot: this.getSnapshot() };
    const msg = normalizeProtocolMessage(raw);
    if (!msg) return this.sm.recordIgnored('invalid-message');

    if (msg.type === MESSAGE_TYPES.HOST_COMMAND_ACK) {
      this.lastCommandAck = {
        requestId: msg.requestId,
        command: msg.command,
        status: msg.status,
        ok: msg.ok,
        detail: msg.detail,
        reason: msg.reason,
        ts: msg.ts || this.now(),
      };
      if (msg.detail) this.setNotice(msg.detail, msg.status || 'info');
      else this.pushSnapshotToRenderer();
      return { accepted: true, ack: this.lastCommandAck, snapshot: this.getSnapshot() };
    }

    if (msg.capabilities) this.actions.setCapabilities(msg.capabilities);
    if (msg.hasQuotaPayload) this.quotaHover.updateFromHost(msg.quotaPayload, 'host');
    if (msg.pointer) this.syncWorkAreaForPoint(msg.pointer);

    const prevState = this.sm.state;
    const res = this.sm.applyHostMessage(raw, source);
    if (res.accepted) {
      if (msg.phase === 'return' || msg.phase === 'dock') {
        this.reactions.cancel('host-return');
        this.quotaHover.hide('host-return');
        this.clearAmbientChatter(true);
      } else if (msg.state && !NON_BUSY_STATES.includes(msg.state)) {
        this.reactions.cancel('host-busy-state');
      }
      if (this.sm.phase === 'desktop' && (this.sm.state === 'think' || this.sm.state === 'type')) {
        if (prevState !== this.sm.state || !this.ambientTimer) this.scheduleAmbientChatter(prevState !== this.sm.state);
      } else {
        this.clearAmbientChatter(true);
      }
      if (msg.state === 'done' && prevState !== 'done' && this.sm.phase === 'desktop') {
        const doneText = this.pickAmbientPhrase('done') || '大功告成！';
        this.setNotice(doneText, 'ok', 3200);
        this.playAudio('doneYay', 'state-done');
      }
    }
    return { ...res, snapshot: this.getSnapshot() };
  }

  handleHostPress(pointer, gestureId = null) {
    this.quotaHover.hide('host-press');
    this.reactions.cancel('host-press');
    this.syncWorkAreaForPoint(pointer);
    const res = this.sm.startPress({ pointer, origin: 'dock', gestureId, reason: 'host-pointerdown' });
    if (res.accepted) this.startCursorPolling();
    return { ...res, snapshot: this.getSnapshot() };
  }

  handlePetPress(pointer, gestureId = null) {
    this.quotaHover.hide('pet-press');
    this.syncWorkAreaForPoint(pointer);
    const res = this.sm.startPress({ pointer, origin: 'desktop', gestureId, reason: 'pet-pointerdown' });
    if (res.accepted) this.startCursorPolling();
    return { ...res, snapshot: this.getSnapshot() };
  }

  handlePointerMove(pointer, gestureId = null) {
    this.syncWorkAreaForPoint(pointer);
    const prevPhase = this.sm.phase;
    const res = this.sm.movePointer({ pointer, gestureId, reason: 'pointer-move' });
    if (res.accepted && this.sm.phase === 'air' && prevPhase !== 'air') {
      this.reactions.cancel('drag-start');
      this.quotaHover.hide('drag-start');
      this.startLiftCloudWindow();
    }
    return { ...res, snapshot: this.getSnapshot() };
  }

  handlePointerRelease(pointer = null, gestureId = null) {
    this.stopCursorPolling();
    if (pointer) this.syncWorkAreaForPoint(pointer);
    const res = this.sm.releasePointer({ pointer, gestureId, reason: 'pointer-release' });
    let reactionResult = null;
    let audioResult = null;

    if (res.accepted && res.shortPress && res.originPhase === 'desktop') {
      const nowMs = this.now();
      const isDoubleTap = this.lastShortPressAt > 0 && (nowMs - this.lastShortPressAt) <= this.doubleClickWindowMs;
      this.lastShortPressAt = nowMs;
      reactionResult = this.reactions.triggerShortPress({
        phase: this.sm.phase,
        state: this.sm.state,
        dragged: false,
        button: 0,
        pressDurationMs: res.pressDurationMs,
      });
      if (reactionResult.triggered) {
        if (reactionResult.audioKey) audioResult = this.playAudio(reactionResult.audioKey, 'click-reaction');
        this.emitToHost(
          createPetEventMessage({
            action: 'click-reaction',
            phase: this.sm.phase,
            state: this.sm.state,
            pointer: this.sm.pointer,
            dockRect: this.sm.dockRect,
            windowPos: this.sm.windowPos,
            reactionKey: reactionResult.reactionKey,
            seq: this.nextSeq(),
            ts: this.now(),
            reason: `reaction:${reactionResult.groupKey}`,
          }),
        );
      }
      if (isDoubleTap) this.focusHostWindow({ mode: 'show', reason: 'double-click' });
    }

    return { ...res, reactionResult, audioResult, snapshot: this.getSnapshot() };
  }

  requestReturnToDock(reason = 'return-to-dock') {
    this.stopCursorPolling();
    this.quotaHover.hide('return-to-dock');
    const reactionCancelled = this.reactions.cancel('return-to-dock');
    const res = this.sm.requestReturnToDock(reason);
    return { ...res, reactionCancelled, snapshot: this.getSnapshot() };
  }

  handleCancel(reason = 'cancel') {
    this.stopCursorPolling();
    this.quotaHover.hide(reason);
    if (reason !== 'secondary-click') this.reactions.cancel(reason);
    const res = this.sm.cancel(reason);
    if (this.clickThrough && reason === 'blur') this.clickThrough.handleBlur();
    return { ...res, snapshot: this.getSnapshot() };
  }

  handlePetHoverHit(isOpaque) {
    const opaque = Boolean(isOpaque);
    let clickThroughChanged = false;
    if (this.clickThrough) clickThroughChanged = this.clickThrough.setPointerOverOpaque(opaque);
    const eligible = opaque && this.sm.phase === 'desktop';
    const hoverRes = this.quotaHover.setHovering(eligible, { eligible });
    if (hoverRes.showAt !== null) {
      this.scheduleHoverTick(hoverRes.showAt);
    } else if (!eligible) {
      this.clearHoverTimer();
    }
    if (eligible) {
      void this.refreshQuotaIfStale(false);
    }
    return clickThroughChanged;
  }

  setMenuOpen(isOpen) {
    this.menuOpen = Boolean(isOpen);
    if (this.menuOpen) {
      this.clearHoverTimer();
      this.quotaHover.hide('context-menu');
      this.clearAmbientChatter(false);
    } else if (this.sm.phase === 'desktop' && (this.sm.state === 'think' || this.sm.state === 'type')) {
      this.scheduleAmbientChatter(false);
    }
  }

  getContextMenuItems() {
    this.setMenuOpen(true);
    const items = [
      { id: ACTION_IDS.NEW_CHAT, label: '新建对话' },
      { id: ACTION_IDS.OPEN_GEMINI, label: '打开 Gemini 客户端' },
      { id: ACTION_IDS.MEOW, label: '叫一声 (喵~)' },
      { id: ACTION_IDS.COVER, label: '捂脸反应' },
      { id: ACTION_IDS.NOSE_FAN, label: '呼呼扇风' },
      { id: ACTION_IDS.BLEP, label: '吐舌卖萌 (blep)' },
      { id: 'toggle-sound', label: '语音播报', type: 'checkbox', checked: this.soundEnabled },
    ];
    if (this.sm.phase === 'desktop') {
      items.push({ id: ACTION_IDS.RETURN_TO_DOCK, label: '回到宿主停靠位' });
      items.push({ label: '桌宠大小', sizes: PET_SIZES, value: this.petSize });
    }
    return items;
  }

  setPetSize(percent) {
    const p = Number(percent);
    if (!PET_SIZES.includes(p) || this.disposed) return false;
    if (p === this.petSize) return true;
    const prev = this.sm.geometry;
    const next = scaleGeometry(this.baseGeometry, p);
    const x = this.sm.windowPos.x + prev.seatAnchor.x - next.seatAnchor.x;
    const y = this.sm.windowPos.y + prev.seatAnchor.y - next.seatAnchor.y;
    this.sm.geometry = next;
    this.sm.windowPos = { x, y };
    const seat = { x: x + next.seatAnchor.x, y: y + next.seatAnchor.y };
    this.sm.updateWorkArea(this.getDisplayWorkArea(seat) || this.sm.workArea);
    this.petSize = p;
    const win = this.getPetWindow();
    win?.webContents?.setZoomFactor?.(p / 100);
    if (this.clickThrough) this.clickThrough.geometry = next;
    this.handleStateChange(this.sm.getSnapshot(), { kind: 'size-change' });
    return true;
  }

  async executeAction(actionId) {
    this.setMenuOpen(false);
    if (actionId === ACTION_IDS.NEW_CHAT) {
      this.focusHostWindow({ mode: 'show', reason: 'new-chat' });
    }
    if (actionId === 'toggle-sound') {
      const enabled = this.setSoundEnabled(!this.soundEnabled);
      return { ok: true, action: actionId, soundEnabled: enabled, snapshot: this.getSnapshot() };
    }
    const result = await this.actions.trigger(actionId);
    if (result && result.visibleMessage) {
      this.setNotice(result.visibleMessage, result.ok ? 'ok' : result.status || 'warning');
    }
    return { ...result, snapshot: this.getSnapshot() };
  }

  handlePetBlur() {
    this.stopCursorPolling();
    this.clearHoverTimer();
    this.quotaHover.hide('blur');
    const res = this.sm.cancel('blur');
    if (this.clickThrough) this.clickThrough.handleBlur();
    return { ...res, snapshot: this.getSnapshot() };
  }

  startLiftCloudWindow() {
    if (this.liftCloudTimer) {
      clearTimeout(this.liftCloudTimer);
      this.liftCloudTimer = null;
    }
    this.liftCloudEndsAt = this.now() + this.liftCloudDurationMs;
    this.pushSnapshotToRenderer();
    this.liftCloudTimer = setTimeout(() => {
      this.liftCloudTimer = null;
      this.liftCloudEndsAt = null;
      if (!this.disposed) this.pushSnapshotToRenderer();
    }, this.liftCloudDurationMs);
    if (typeof this.liftCloudTimer.unref === 'function') this.liftCloudTimer.unref();
  }

  clearHoverTimer() {
    if (this.hoverTimer) {
      clearTimeout(this.hoverTimer);
      this.hoverTimer = null;
    }
  }

  scheduleHoverTick(showAt) {
    this.clearHoverTimer();
    if (showAt === null || showAt === undefined || this.disposed) return;
    const delay = Math.max(0, showAt - this.now());
    this.hoverTimer = setTimeout(() => {
      this.hoverTimer = null;
      if (!this.disposed) this.quotaHover.tick();
    }, delay);
    if (typeof this.hoverTimer.unref === 'function') this.hoverTimer.unref();
  }

  clearReactionTimer() {
    if (this.reactionTimer) {
      clearTimeout(this.reactionTimer);
      this.reactionTimer = null;
    }
  }

  scheduleReactionTick() {
    this.clearReactionTimer();
    if (this.disposed || !this.reactions) return;
    const state = this.reactions.getState();
    if (!state.active || state.stepEndsAt === null) return;
    const delay = Math.max(0, state.stepEndsAt - this.now());
    this.reactionTimer = setTimeout(() => {
      this.reactionTimer = null;
      if (!this.disposed) this.reactions.tick();
    }, delay);
    if (typeof this.reactionTimer.unref === 'function') this.reactionTimer.unref();
  }

  startCursorPolling() {
    if (this.cursorPollTimer || this.disposed) return;
    this.cursorPollTimer = setInterval(() => {
      const phase = this.sm.phase;
      if (phase !== 'press' && phase !== 'air') {
        this.stopCursorPolling();
        return;
      }
      const pt = this.getCursorScreenPoint();
      if (!pt) return;
      if (!this.sm.pointer || pt.x !== this.sm.pointer.x || pt.y !== this.sm.pointer.y) {
        this.handlePointerMove(pt, this.sm.activeGestureId);
      }
    }, this.cursorPollIntervalMs);
    if (typeof this.cursorPollTimer.unref === 'function') this.cursorPollTimer.unref();
  }

  stopCursorPolling() {
    if (this.cursorPollTimer) {
      clearInterval(this.cursorPollTimer);
      this.cursorPollTimer = null;
    }
  }

  stopGazeTracking() {
    if (this.gazeTimer) {
      clearInterval(this.gazeTimer);
      this.gazeTimer = null;
    }
    this.lastGazeCursor = null;
    this.lastGazePhase = null;
    this.lastGazeState = null;
  }

  syncGazeTracking() {
    const shouldRun =
      !this.disposed &&
      !this.windowPaused &&
      this.hasGlbModel() &&
      this.sm &&
      this.sm.phase !== 'dock';
    if (!shouldRun) {
      this.stopGazeTracking();
      return;
    }
    if (this.gazeTimer) return;
    this.gazeTimer = setInterval(() => {
      if (this.disposed || this.windowPaused || this.sm.phase === 'dock') {
        this.stopGazeTracking();
        return;
      }
      const pt = this.getCursorScreenPoint();
      if (!pt) return;
      const moved =
        !this.lastGazeCursor ||
        Math.abs(pt.x - this.lastGazeCursor.x) >= 2 ||
        Math.abs(pt.y - this.lastGazeCursor.y) >= 2;
      const stateChanged =
        this.lastGazePhase !== this.sm.phase ||
        this.lastGazeState !== this.sm.state;
      if (!moved && !stateChanged) return;

      const { x, y } = this.sm.windowPos;
      const { windowWidth, windowHeight } = this.sm.geometry;
      const headX = x + windowWidth * 0.5;
      const headY = y + windowHeight * 0.36;
      const gx = Math.max(-1, Math.min(1, (pt.x - headX) / 360));
      const gy = Math.max(-1, Math.min(1, (headY - pt.y) / 320));
      let vx = 0;
      let vy = 0;
      if (this.lastGazeCursor) {
        vx = Math.max(-60, Math.min(60, pt.x - this.lastGazeCursor.x));
        vy = Math.max(-60, Math.min(60, pt.y - this.lastGazeCursor.y));
      }
      this.lastGazeCursor = { x: pt.x, y: pt.y };
      this.lastGazePhase = this.sm.phase;
      this.lastGazeState = this.sm.state;
      this.emitGazeUpdate({ gx, gy, vx, vy, phase: this.sm.phase, state: this.sm.state });
    }, this.gazePollIntervalMs);
    if (typeof this.gazeTimer.unref === 'function') this.gazeTimer.unref();
  }

  scheduleTransitionTick(snapshot) {
    if (this.transitionTimer) {
      clearTimeout(this.transitionTimer);
      this.transitionTimer = null;
    }
    if (snapshot.transitionEndsAt === null) return;
    const delay = Math.max(0, snapshot.transitionEndsAt - this.now());
    this.transitionTimer = setTimeout(() => {
      this.transitionTimer = null;
      if (!this.disposed) this.sm.tick();
    }, delay);
    if (typeof this.transitionTimer.unref === 'function') this.transitionTimer.unref();
  }

  handleStateChange(snapshot, meta) {
    if (this.disposed) return;
    this.scheduleTransitionTick(snapshot);

    if (snapshot.phase !== 'press' && snapshot.phase !== 'air') this.stopCursorPolling();
    if (snapshot.phase !== 'desktop') {
      this.clearHoverTimer();
      this.quotaHover.hide(`phase:${snapshot.phase}`);
    }
    if (snapshot.phase === 'return' || snapshot.phase === 'dock' || snapshot.phase === 'air') {
      this.reactions.cancel(`phase:${snapshot.phase}`);
    }
    if (!NON_BUSY_STATES.includes(snapshot.state)) {
      this.reactions.cancel(`busy:${snapshot.state}`);
    }
    this.syncGazeTracking();

    const win = this.ensurePetWindow();
    if (win) {
      const sizeChanged = meta?.kind === 'size-change';
      if (sizeChanged && typeof win.setBounds === 'function') {
        win.setBounds({
          x: Math.round(snapshot.windowPos.x),
          y: Math.round(snapshot.windowPos.y),
          width: Math.round(snapshot.windowSize.width),
          height: Math.round(snapshot.windowSize.height),
        });
      } else {
        if (sizeChanged && typeof win.setSize === 'function') {
          win.setSize(Math.round(snapshot.windowSize.width), Math.round(snapshot.windowSize.height));
        }
        if (typeof win.setPosition === 'function') {
          const curPos = typeof win.getPosition === 'function' ? win.getPosition() : null;
          if (!curPos || Math.abs(curPos[0] - snapshot.windowPos.x) > 1 || Math.abs(curPos[1] - snapshot.windowPos.y) > 1) {
            win.setPosition(Math.round(snapshot.windowPos.x), Math.round(snapshot.windowPos.y));
          }
        } else if (typeof win.setBounds === 'function') {
          win.setBounds({ ...snapshot.windowPos, ...snapshot.windowSize });
        }
      }
      if (snapshot.petWindowVisible) {
        if (!win.isVisible?.() && typeof win.showInactive === 'function') win.showInactive();
        else if (!win.isVisible?.() && typeof win.show === 'function') win.show();
      } else if (win.isVisible?.() !== false && typeof win.hide === 'function') {
        win.hide();
      }
    }

    if (this.clickThrough) this.clickThrough.setPhase(snapshot.phase);

    const fullSnapshot = this.getSnapshot();
    this.emitToPetRenderer(fullSnapshot);
    this.emitToHost(
      createPetEventMessage({
        action: meta && meta.kind ? meta.kind : 'state-change',
        phase: fullSnapshot.phase,
        state: fullSnapshot.state,
        pointer: fullSnapshot.pointer,
        dockRect: fullSnapshot.dockRect,
        windowPos: fullSnapshot.windowPos,
        dockSnapCandidate: fullSnapshot.dockSnapCandidate,
        reactionKey: fullSnapshot.reaction ? fullSnapshot.reaction.currentKey : null,
        seq: this.nextSeq(),
        ts: this.now(),
        gestureId: fullSnapshot.activeGestureId,
        reason: fullSnapshot.lastTransitionReason,
      }),
    );
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stopCursorPolling();
    this.stopGazeTracking();
    this.clearHoverTimer();
    this.clearReactionTimer();
    this.clearAmbientChatter(false);
    if (this.transitionTimer) {
      clearTimeout(this.transitionTimer);
      this.transitionTimer = null;
    }
    if (this.noticeTimer) {
      clearTimeout(this.noticeTimer);
      this.noticeTimer = null;
    }
    if (this.liftCloudTimer) {
      clearTimeout(this.liftCloudTimer);
      this.liftCloudTimer = null;
    }
    this.windowManager.destroyWindow();
  }
}

module.exports = {
  PET_SIZES,
  RENDER_MODES,
  PetRuntimeCoordinator,
};
