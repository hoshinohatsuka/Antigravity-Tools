// 平台抽象：在 Electron 桌面宿主页内走预加载桥接接口；在普通浏览器预览里退化成纯前端模式，
// 方便单独调物理手感（`npm run dev` 后打开 / 和 /debug.html）。

import type { Vec2 } from '../engine/math';
import type { Bounds, Platform } from '../engine/pet';

type HostLang = 'zh' | 'ja' | 'en';
function hostLang(): HostLang {
  if (typeof navigator === 'undefined') return 'en';
  const l = navigator.language || '';
  return /^zh\b/i.test(l) ? 'zh' : /^ja\b/i.test(l) ? 'ja' : 'en';
}
const pick = <T>(by: Record<HostLang, T>): T => by[hostLang()];

export interface PhysicsWindowBridge {
  invoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  listen<T = unknown>(event: string, cb: (payload: T) => void): () => void;
  emit(event: string, payload?: unknown): void;
  windowControls?: {
    setAlwaysOnTop?(on: boolean): Promise<void> | void;
    setFullscreen?(on: boolean): Promise<void> | void;
    isFullscreen?(): Promise<boolean>;
  };
}

function getBridge(): PhysicsWindowBridge | null {
  if (typeof window === 'undefined') return null;
  const b = (window as unknown as { __ANTIGRAVITY_PHYSICS_BRIDGE__?: PhysicsWindowBridge })
    .__ANTIGRAVITY_PHYSICS_BRIDGE__;
  return b && typeof b.invoke === 'function' && typeof b.listen === 'function' ? b : null;
}

/** 当前是否运行在原生桌面宿主环境（Electron Preload Bridge） */
export const isNativeHost = Boolean(getBridge());
/** 兼容别名 */
export const isTauri = isNativeHost;

export function getWindowControls() {
  return getBridge()?.windowControls ?? null;
}

/** 只在浏览器预览里会看到的提示 */
const PREVIEW_NO_LINK = () =>
  pick({
    zh: '浏览器预览里不能联动 Claude Code / Codex / DeepSeek Harness / Antigravity',
    ja: 'ブラウザのプレビューではClaude Code / Codex / DeepSeek Harness / Antigravityと連携できません',
    en: 'Claude Code / Codex / DeepSeek Harness / Antigravity linking is not available in the browser preview',
  });

type Handler = (payload: any) => void;

/** 跨窗口消息总线（覆盖层 ↔ 调教面板 ↔ 主控台） */
export interface Bus {
  emit(event: string, payload?: unknown): void;
  on(event: string, handler: Handler): void;
}

export async function createBus(): Promise<Bus> {
  const bridge = getBridge();
  if (bridge) {
    return {
      emit: (event, payload) => bridge.emit(event, payload),
      on: (event, handler) => bridge.listen(event, (payload) => handler(payload)),
    };
  }
  const ch = new BroadcastChannel('clawd-pet');
  const handlers = new Map<string, Handler[]>();
  ch.onmessage = (m: MessageEvent<{ event: string; payload: unknown }>) => {
    for (const h of handlers.get(m.data.event) ?? []) h(m.data.payload);
  };
  return {
    emit: (event, payload) => ch.postMessage({ event, payload }),
    on: (event, handler) => handlers.set(event, [...(handlers.get(event) ?? []), handler]),
  };
}

const LS_KEY = 'clawd-pet:tuning';

export async function loadTuning(): Promise<Record<string, unknown> | null> {
  const bridge = getBridge();
  if (bridge) {
    return bridge.invoke<Record<string, unknown> | null>('load_tuning').catch(() => null);
  }
  try {
    const s = localStorage.getItem(LS_KEY);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

/** 返回保存位置的描述 */
export async function saveTuning(tuning: object): Promise<string> {
  const bridge = getBridge();
  if (bridge) {
    return bridge.invoke<string>('save_tuning', { tuning });
  }
  localStorage.setItem(LS_KEY, JSON.stringify(tuning));
  return pick({ zh: '浏览器 localStorage', ja: 'ブラウザの localStorage', en: 'browser localStorage' });
}

export async function openDebugPanel() {
  const bridge = getBridge();
  if (bridge) {
    await bridge.invoke('open_debug');
  } else {
    window.open('/debug.html', 'clawd-debug', 'width=460,height=860');
  }
}

// ---------- 小助手 ----------

const LS_ASSISTANT = 'clawd-pet:assistant';

export async function loadAssistant(): Promise<unknown> {
  const bridge = getBridge();
  if (bridge) {
    return bridge.invoke<unknown>('load_assistant').catch(() => null);
  }
  try {
    const s = localStorage.getItem(LS_ASSISTANT);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

/** 保存并广播 'assistant-data'（覆盖层和小助手窗口都会收到，包括自己） */
export async function saveAssistant(data: object): Promise<void> {
  const bridge = getBridge();
  if (bridge) {
    await bridge.invoke('save_assistant', { data });
    return;
  }
  localStorage.setItem(LS_ASSISTANT, JSON.stringify(data));
  const ch = new BroadcastChannel('clawd-pet');
  ch.postMessage({ event: 'assistant-data', payload: data });
  ch.close();
}

export async function openAssistantPanel() {
  const bridge = getBridge();
  if (bridge) {
    await bridge.invoke('open_assistant');
  } else {
    window.open('/assistant.html', 'clawd-assistant', 'width=480,height=680');
  }
}

/** 浏览器预览：用页面里的鼠标键盘事件近似"多久没操作了" */
let lastInput = typeof performance !== 'undefined' ? performance.now() : 0;
if (!getBridge() && typeof window !== 'undefined') {
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(ev, () => (lastInput = performance.now()), { passive: true, capture: true });
  }
}

/** 距离上一次键盘/鼠标操作多少毫秒（整个系统的） */
export async function idleMs(): Promise<number> {
  const bridge = getBridge();
  if (bridge) {
    return bridge.invoke<number>('desk_idle_ms').catch(() => 0);
  }
  return performance.now() - lastInput;
}

/** 下载文本（日历订阅）。桌面宿主下由主进程下载，不受跨域限制 */
export async function fetchText(url: string): Promise<string> {
  const bridge = getBridge();
  if (bridge) {
    return bridge.invoke<string>('fetch_text', { url });
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

export async function readTextFile(path: string): Promise<string> {
  const bridge = getBridge();
  if (bridge) {
    return bridge.invoke<string>('read_text_file', { path });
  }
  throw new Error(
    pick({
      zh: '浏览器预览里读不了本地文件',
      ja: 'ブラウザのプレビューではローカルファイルを読めません',
      en: 'Local files cannot be read in the browser preview',
    }),
  );
}

// ---------- AI Agent 联动 ----------

export interface CcStatus {
  hooks: { installed: boolean; permission: boolean; current: boolean; settings_path: string; error: string | null };
  port: number;
  bridge_error: string | null;
  last_event: number;
}

export async function ccStatus(): Promise<CcStatus> {
  const bridge = getBridge();
  if (!bridge) {
    return {
      hooks: { installed: false, permission: false, current: true, settings_path: '~/.claude/settings.json', error: null },
      port: 0,
      bridge_error: PREVIEW_NO_LINK(),
      last_event: 0,
    };
  }
  return bridge.invoke<CcStatus>('cc_status');
}

export async function ccInstall(permission: boolean): Promise<void> {
  const bridge = getBridge();
  if (!bridge) throw new Error(PREVIEW_NO_LINK());
  await bridge.invoke('cc_install', { permission });
}

export async function ccUninstall(): Promise<void> {
  const bridge = getBridge();
  if (!bridge) return;
  await bridge.invoke('cc_uninstall');
}

export async function codexStatus(): Promise<CcStatus> {
  const bridge = getBridge();
  if (!bridge) {
    const status = await ccStatus();
    return { ...status, hooks: { ...status.hooks, settings_path: '~/.codex/hooks.json' } };
  }
  return bridge.invoke<CcStatus>('codex_status');
}

export async function codexInstall(permission: boolean): Promise<void> {
  const bridge = getBridge();
  if (!bridge) throw new Error(PREVIEW_NO_LINK());
  await bridge.invoke('codex_install', { permission });
}

export async function codexUninstall(): Promise<void> {
  const bridge = getBridge();
  if (!bridge) return;
  await bridge.invoke('codex_uninstall');
}

export async function dshStatus(): Promise<CcStatus> {
  const bridge = getBridge();
  if (!bridge) {
    const status = await ccStatus();
    return { ...status, hooks: { ...status.hooks, settings_path: '~/.dsh/cordis.patch.yml' } };
  }
  return bridge.invoke<CcStatus>('dsh_status');
}

export async function dshInstall(permission: boolean): Promise<void> {
  const bridge = getBridge();
  if (!bridge) throw new Error(PREVIEW_NO_LINK());
  await bridge.invoke('dsh_install', { permission });
}

export async function dshUninstall(): Promise<void> {
  const bridge = getBridge();
  if (!bridge) return;
  await bridge.invoke('dsh_uninstall');
}

export async function agyStatus(): Promise<CcStatus> {
  const bridge = getBridge();
  if (!bridge) {
    const status = await ccStatus();
    return { ...status, hooks: { ...status.hooks, settings_path: '~/.gemini/config/hooks.json' } };
  }
  return bridge.invoke<CcStatus>('agy_status');
}

export async function agyInstall(permission: boolean): Promise<void> {
  const bridge = getBridge();
  if (!bridge) throw new Error(PREVIEW_NO_LINK());
  await bridge.invoke('agy_install', { permission });
}

export async function agyUninstall(): Promise<void> {
  const bridge = getBridge();
  if (!bridge) return;
  await bridge.invoke('agy_uninstall');
}

/** 权限气泡上的选择：allow / deny / pass（交还终端） */
export async function ccDecide(id: number, behavior: 'allow' | 'deny' | 'pass'): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  return bridge.invoke<boolean>('cc_decide', { id, behavior });
}

/** 弹出系统的"打开文件"对话框选 .ics，取消返回 null */
export async function pickIcsFile(): Promise<string | null> {
  const bridge = getBridge();
  if (!bridge) return null;
  return bridge.invoke<string | null>('pick_ics_file');
}

export type HitRect = [x0: number, y0: number, x1: number, y1: number];

/** 一块宠物能去的屏幕的工作区（覆盖层 CSS 像素） */
export interface ScreenInfo extends Bounds {
  primary: boolean;
}

/**
 * 屏幕变了（插拔显示器、改排列/缩放、某块屏幕上开了全屏程序）。
 * remap：覆盖层跟着挪了，之前的坐标要换算成新的：新 = 旧 × k + (dx, dy)；null = 不用换算。
 */
export interface ScreensMsg {
  screens: ScreenInfo[];
  remap: { k: number; dx: number; dy: number } | null;
  revision?: number;
}

/** 被追踪窗口的一次位置采样（覆盖层 CSS 像素） */
export interface CarrierSample {
  id: number;
  /** 毫秒，与 OverlayHost.clock() 同一时钟 */
  t: number;
  left: number;
  top: number;
  right: number;
  /** 窗口没了（关闭、最小化、切到别的虚拟桌面） */
  gone: boolean;
}

export interface OverlayHost {
  cursor(): Vec2 | null;
  hovering(): boolean;
  setHitRects(list: HitRect[]): void;
  setDragging(on: boolean): void;
  setCarrier(id: number | null): void;
  onPlatforms(cb: (list: Platform[]) => void): void;
  onScreens(cb: (msg: ScreensMsg) => void): void;
  onCarrier(cb: (s: CarrierSample) => void): void;
  onDnd(cb: (hidden: boolean, reason: string) => void): void;
  onInput(cb: (zone: Bounds | null) => void): void;
  clock(): number;
  ready(): void;
  setSkins(list: SkinInfo[], current: string): void;
  log(message: string): void;
  reportViewport?(cssWidth: number, cssHeight: number, dpr: number): void;
}

export interface SkinInfo {
  id: string;
  name: string;
  category?: 'creature' | 'humanoid';
}

const sameRect = (a: HitRect, b: HitRect) => a.every((v, i) => Math.abs(v - b[i]) < 0.5);
const sameRects = (a: HitRect[], b: HitRect[]) => a.length === b.length && a.every((r, i) => sameRect(r, b[i]));
const inRect = (r: HitRect, p: Vec2) => p.x >= r[0] && p.x <= r[2] && p.y >= r[1] && p.y <= r[3];

export async function createOverlayHost(): Promise<OverlayHost> {
  const bridge = getBridge();
  if (!bridge) {
    let cur: Vec2 | null = null;
    let hits: HitRect[] = [];
    window.addEventListener('pointermove', (e) => (cur = { x: e.clientX, y: e.clientY }));
    window.addEventListener('pointerleave', () => (cur = null));
    const inputCbs: ((zone: Bounds | null) => void)[] = [];
    const focusedZone = (): Bounds | null => {
      const el = document.activeElement;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const emitInput = () => {
      const z = focusedZone();
      inputCbs.forEach((cb) => cb(z));
    };
    window.addEventListener('focusin', emitInput);
    window.addEventListener('focusout', () => setTimeout(emitInput, 0));
    window.addEventListener('resize', emitInput);
    const screensCbs: ((msg: ScreensMsg) => void)[] = [];
    const page = (): ScreensMsg => ({
      screens: [{ left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight, primary: true }],
      remap: null,
    });
    window.addEventListener('resize', () => screensCbs.forEach((cb) => cb(page())));
    return {
      cursor: () => cur,
      hovering: () => !!cur && hits.some((r) => inRect(r, cur!)),
      setHitRects: (list) => (hits = list),
      setDragging: () => {},
      setCarrier: () => {},
      onPlatforms: () => {},
      onScreens: (cb) => {
        screensCbs.push(cb);
        cb(page());
      },
      onCarrier: () => {},
      onDnd: () => {},
      onInput: (cb) => inputCbs.push(cb),
      clock: () => performance.now(),
      ready: () => {},
      setSkins: () => {},
      log: (message) => console.warn(message),
    };
  }

  let cur: Vec2 | null = null;
  let hover = false;
  let lastHits: HitRect[] = [];
  let geometryRevision = 0;
  let offset = Infinity;
  const platformCbs: ((list: Platform[]) => void)[] = [];
  const screensCbs: ((msg: ScreensMsg) => void)[] = [];
  const carrierCbs: ((s: CarrierSample) => void)[] = [];
  const dndCbs: ((hidden: boolean, reason: string) => void)[] = [];
  const inputCbs: ((zone: Bounds | null) => void)[] = [];

  bridge.listen<Vec2>('desk-cursor', (p) => (cur = p));
  bridge.listen<boolean>('desk-hover', (h) => (hover = h));
  bridge.listen<Platform[]>('desk-platforms', (list) => platformCbs.forEach((cb) => cb(list)));
  bridge.listen<ScreensMsg>('desk-screens', (msg) => {
    geometryRevision = msg.revision ?? 0;
    lastHits = [];
    cur = null;
    screensCbs.forEach((cb) => cb(msg));
  });
  bridge.listen<CarrierSample>('desk-carrier', (sample) => {
    const sampleOffset = performance.now() - sample.t;
    if (!Number.isFinite(offset) || Math.abs(sampleOffset - offset) > 500) offset = sampleOffset;
    else offset = sampleOffset < offset ? sampleOffset : offset * 0.9 + sampleOffset * 0.1;
    carrierCbs.forEach((cb) => cb(sample));
  });
  bridge.listen<{ hidden: boolean; reason: string }>('desk-dnd', (payload) =>
    dndCbs.forEach((cb) => cb(payload.hidden, payload.reason)),
  );
  bridge.listen<Bounds | null>('desk-input', (zone) => inputCbs.forEach((cb) => cb(zone)));

  return {
    cursor: () => cur,
    hovering: () => hover,
    setHitRects(list) {
      if (sameRects(list, lastHits)) return;
      lastHits = list;
      void bridge.invoke('desk_set_hits', { rects: list, revision: geometryRevision });
    },
    setDragging: (on) => void bridge.invoke('desk_set_dragging', { on }),
    setCarrier: (id) => void bridge.invoke('desk_set_carrier', { id }),
    onPlatforms: (cb) => platformCbs.push(cb),
    onScreens: (cb) => screensCbs.push(cb),
    onCarrier: (cb) => carrierCbs.push(cb),
    onDnd: (cb) => dndCbs.push(cb),
    onInput: (cb) => inputCbs.push(cb),
    clock: () => (Number.isFinite(offset) ? performance.now() - offset : performance.now()),
    ready: () => void bridge.invoke('desk_ready'),
    setSkins: (list, current) => void bridge.invoke('tray_set_skins', { skins: list, current }),
    log: (message) => void bridge.invoke('desk_log', { message }).catch(() => {}),
    reportViewport: (cssWidth, cssHeight, dpr) =>
      void bridge.invoke('desk_viewport_metrics', { cssWidth, cssHeight, dpr }).catch(() => {}),
  };
}
