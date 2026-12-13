/**
 * Strict sandbox preload for Antigravity Physics Pet Electron windows (`index.html`, `debug.html`, `assistant.html`).
 * Security invariant: only Electron IPC primitives are imported here; every command and bus event is strictly allowlisted.
 */

const { contextBridge, ipcRenderer } = require('electron');

const ALLOWED_INVOKE = new Set([
  'load_tuning',
  'save_tuning',
  'open_debug',
  'load_assistant',
  'save_assistant',
  'open_assistant',
  'desk_idle_ms',
  'fetch_text',
  'read_text_file',
  'cc_status',
  'cc_install',
  'cc_uninstall',
  'codex_status',
  'codex_install',
  'codex_uninstall',
  'dsh_status',
  'dsh_install',
  'dsh_uninstall',
  'agy_status',
  'agy_install',
  'agy_uninstall',
  'cc_decide',
  'pick_ics_file',
  'desk_set_hits',
  'desk_set_dragging',
  'desk_set_carrier',
  'desk_ready',
  'tray_set_skins',
  'desk_log',
  'desk_viewport_metrics',
  'win_set_always_on_top',
  'win_set_fullscreen',
  'win_is_fullscreen',
]);

const ALLOWED_BUS_EVENTS = new Set([
  'desk-cursor',
  'desk-hover',
  'desk-platforms',
  'desk-screens',
  'desk-carrier',
  'desk-dnd',
  'desk-input',
  'tuning-state',
  'tuning-set',
  'debug-hello',
  'debug-ping',
  'debug-cmd',
  'pet-skin',
  'pet-size',
  'telemetry',
  'overlay-hidden',
  'overlay-pause',
  'low-gpu-idle',
  'assistant-data',
  'assistant-status',
  'assistant-hello',
  'assistant-cmd',
  'cc-event',
  'cc-permission',
  'cc-permission-gone',
  'cc-disconnect',
  'cc-live',
  'cc-hello',
]);

contextBridge.exposeInMainWorld('__ANTIGRAVITY_PHYSICS_BRIDGE__', {
  invoke(cmd, args) {
    if (typeof cmd !== 'string' || !ALLOWED_INVOKE.has(cmd)) {
      return Promise.reject(new Error(`Disallowed physics-pet command: ${String(cmd)}`));
    }
    return ipcRenderer.invoke('physics-pet:bridge-invoke', cmd, args && typeof args === 'object' ? args : {});
  },
  listen(event, cb) {
    if (typeof event !== 'string' || !ALLOWED_BUS_EVENTS.has(event) || typeof cb !== 'function') {
      return () => {};
    }
    const channel = `physics-pet:bus:${event}`;
    const listener = (_ipcEvent, payload) => {
      try {
        cb(payload);
      } catch {}
    };
    ipcRenderer.on(channel, listener);
    return () => {
      try {
        ipcRenderer.removeListener(channel, listener);
      } catch {}
    };
  },
  emit(event, payload) {
    if (typeof event !== 'string' || !ALLOWED_BUS_EVENTS.has(event)) return;
    ipcRenderer.send('physics-pet:bus-emit', event, payload);
  },
  windowControls: {
    setAlwaysOnTop(on) {
      return ipcRenderer.invoke('physics-pet:bridge-invoke', 'win_set_always_on_top', { on: Boolean(on) });
    },
    setFullscreen(on) {
      return ipcRenderer.invoke('physics-pet:bridge-invoke', 'win_set_fullscreen', { on: Boolean(on) });
    },
    isFullscreen() {
      return ipcRenderer.invoke('physics-pet:bridge-invoke', 'win_is_fullscreen', {});
    },
  },
});
