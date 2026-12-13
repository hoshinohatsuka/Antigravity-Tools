'use strict';

/**
 * @file Action dispatcher for Antigravity-Hakimi3D-Pet.
 * Remediated from upstream `actions.js`:
 * - Returns actual rotated `audioKey` (instead of hardcoding `'meowSoft'`)
 * - Supports reaction actions (`cover`, `nose_fan`, `blep`) & work-state overrides
 */

const { execFile } = require('node:child_process');
const { NEW_CHAT_ADAPTER_HINT, createPetCommandMessage } = require('./protocol.cjs');

const WINDOWS_GEMINI_APP_ID = 'com.google.gemini.windows';

const ACTION_IDS = Object.freeze({
  NEW_CHAT: 'new-chat',
  OPEN_GEMINI: 'open-gemini',
  GEMINI_LIVE: 'gemini-live',
  RETURN_TO_DOCK: 'return-to-dock',
  MEOW: 'meow',
  COVER: 'cover',
  NOSE_FAN: 'nose_fan',
  BLEP: 'blep',
});

const MEOW_AUDIO_ROTATION = Object.freeze(['meowSoft', 'meowCurious', 'meowShort', 'doneYay']);

function defaultCapabilities() {
  return {
    geminiLive: { verified: false, provider: null, reason: 'no-verified-windows-entry' },
    newChat: {
      installed: false,
      mode: 'demo-harness',
      accessibleName: NEW_CHAT_ADAPTER_HINT.accessibleName,
      commandSemantics: NEW_CHAT_ADAPTER_HINT.commandSemantics,
    },
  };
}

function launchWindowsGeminiApp({ platform = process.platform, appId = WINDOWS_GEMINI_APP_ID, execFileFn = execFile } = {}) {
  if (platform !== 'win32') {
    return Promise.resolve({ ok: false, status: 'unsupported-platform', appId, error: `unsupported platform: ${platform}` });
  }
  const targetArg = `shell:AppsFolder\\${appId}`;
  return new Promise((resolve) => {
    try {
      execFileFn('explorer.exe', [targetArg], { windowsHide: true }, (err) => {
        const isExplorerDelegate = Boolean(err) && err.code === 1 && !err.killed && !err.signal;
        if (err && !isExplorerDelegate) {
          resolve({ ok: false, status: 'launch-error', appId, error: err.message || String(err) });
          return;
        }
        resolve({ ok: true, status: 'launched', appId, error: null });
      });
    } catch (err) {
      resolve({ ok: false, status: 'launch-threw', appId, error: err.message || String(err) });
    }
  });
}

class PetActionDispatcher {
  constructor(options = {}) {
    this.platform = options.platform || process.platform;
    this.execFileFn = options.execFileFn || execFile;
    this.emitHostCommand = typeof options.emitHostCommand === 'function' ? options.emitHostCommand : () => false;
    this.onPlayAudio = typeof options.onPlayAudio === 'function' ? options.onPlayAudio : () => ({ played: false });
    this.onReturnToDock = typeof options.onReturnToDock === 'function' ? options.onReturnToDock : () => ({ accepted: false });
    this.onReaction = typeof options.onReaction === 'function' ? options.onReaction : () => ({ triggered: false });
    this.capabilities = options.capabilities || defaultCapabilities();
    this.seqCounter = 0;
  }

  setCapabilities(next) {
    if (next && typeof next === 'object') {
      this.capabilities = { ...defaultCapabilities(), ...next };
    }
  }

  nextSeq() {
    this.seqCounter += 1;
    return this.seqCounter;
  }

  async trigger(actionId) {
    const ts = Date.now();
    if (actionId === ACTION_IDS.NEW_CHAT || actionId === ACTION_IDS.GEMINI_LIVE) {
      const cmdMsg = createPetCommandMessage({ command: actionId, scope: 'connected-host', seq: this.nextSeq(), ts });
      const delivered = Boolean(this.emitHostCommand(cmdMsg));
      return {
        ok: delivered,
        action: actionId,
        status: delivered ? 'host-signaled' : 'host-delivery-failed',
        commandMessage: cmdMsg,
        visibleMessage: delivered ? (actionId === 'gemini-live' ? '已触发双工实时语音' : '已新建对话') : '宿主未连接',
        ts,
      };
    }

    if (actionId === ACTION_IDS.OPEN_GEMINI) {
      const res = await launchWindowsGeminiApp({ platform: this.platform, execFileFn: this.execFileFn });
      return { ...res, action: actionId, visibleMessage: res.ok ? '正在打开 Gemini' : '打开 Gemini 失败', ts };
    }

    if (actionId === ACTION_IDS.RETURN_TO_DOCK) {
      const res = this.onReturnToDock('menu-return-to-dock');
      return {
        ok: Boolean(res?.accepted),
        action: actionId,
        status: res?.accepted ? 'returning' : 'ignored',
        visibleMessage: '正在返回停靠位',
        ts,
      };
    }

    if (actionId === ACTION_IDS.MEOW) {
      const idx = this.seqCounter % MEOW_AUDIO_ROTATION.length;
      this.seqCounter += 1;
      const picked = MEOW_AUDIO_ROTATION[idx];
      const audioRes = this.onPlayAudio(picked, 'menu-meow');
      return {
        ok: true,
        action: actionId,
        status: audioRes?.played ? 'played' : 'fallback-silent',
        audioKey: picked,
        audioUrl: audioRes?.url || null,
        played: Boolean(audioRes?.played),
        visibleMessage: '喵呜~',
        ts,
      };
    }

    if (actionId === ACTION_IDS.COVER || actionId === ACTION_IDS.NOSE_FAN || actionId === ACTION_IDS.BLEP) {
      const res = this.onReaction(actionId);
      if (res?.audioKey) this.onPlayAudio(res.audioKey, `reaction-${actionId}`);
      return {
        ok: Boolean(res?.triggered),
        action: actionId,
        audioKey: res?.audioKey || null,
        status: res?.triggered ? 'reaction-triggered' : (res?.reason || 'ignored'),
        visibleMessage: actionId === 'blep' ? '略~ 😜' : actionId === 'cover' ? '捂脸~' : '呼呼~',
        ts,
      };
    }

    return { ok: false, action: String(actionId), status: 'unknown-action', visibleMessage: null, ts };
  }
}

module.exports = {
  WINDOWS_GEMINI_APP_ID,
  ACTION_IDS,
  MEOW_AUDIO_ROTATION,
  defaultCapabilities,
  launchWindowsGeminiApp,
  PetActionDispatcher,
};
