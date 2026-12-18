/**
 * @file Engineering Workbench Host Runtime (Epoch 12).
 * Mounts two lightweight, zero-pollution pure-DOM host productivity overlays:
 *   1. Engineering Statusline HUD (`#agy-pro-statusline`) anchored cleanly above composer.
 *   2. Quick Command Palette (`#agy-cmd-palette`) triggered by `Alt+K` / `Ctrl+Shift+K` or `⌘K`.
 * Strictly obeys static redlines: zero relational CSS pseudo-selectors, textContent only, clean `destroy()`.
 */

const DEFAULT_WORKBENCH_COMMANDS = Object.freeze([
  { id: "fork-verbatim", title: "🌿 分叉当前对话 (原样继承 Verbatim)", category: "Fork", keywords: "fork verbatim branch inherit 分叉 原样" },
  { id: "fork-compact", title: "🗜️ 分叉当前对话 (省流检查点 Compact)", category: "Fork", keywords: "fork compact checkpoint token 省流 分叉" },
  { id: "fork-worktree", title: "🌿 分叉并新建隔离 Git Worktree", category: "Git", keywords: "fork worktree branch isolate 隔离 分支" },
  { id: "toggle-fork-drawer", title: "🪵 展开/收起分支树抽屉 (Branch Tree)", category: "Fork", keywords: "branch tree drawer 分支树" },
  { id: "inject-compact", title: "⚗️ 注入结构化 /compact 省流指令", category: "Context", keywords: "compact token summary 压缩 省流" },
  { id: "create-checkpoint", title: "📸 创建隔离索引 Git 检查点 (零污染)", category: "Git", keywords: "git checkpoint snapshot save 快照 检查点" },
  { id: "open-periodic-picker", title: "🧪 打开 Gemini 元素周期表模型选择器", category: "Model", keywords: "periodic table gemini model picker carbon neon argon nano banana 模型" },
  { id: "preset-claude-code", title: "🎯 切换预设：Claude Code Desktop", category: "Preset", keywords: "preset claude code desktop theme 预设" },
  { id: "restore-preset", title: "↩ 退出当前预设并还原原开关", category: "Preset", keywords: "preset restore reset 还原" },
  { id: "open-hub-enhance", title: "🧭 在控制台打开「会话增强与检查点」", category: "Hub", keywords: "hub enhance checkpoint control 控制台" },
]);

function buildHostProWorkbenchRuntimeSource() {
  return `function createProWorkbenchRuntime(initialCfg) {
  const STYLE_ID = "agy-pro-workbench-style";
  const STATUS_ID = "agy-pro-statusline";
  const BACKDROP_ID = "agy-cmd-palette-backdrop";
  const PALETTE_ID = "agy-cmd-palette";

  let cfg = {
    owner: "agy-tools",
    statuslineEnabled: false,
    commandPaletteEnabled: false,
    branchName: "",
    dirtyCount: 0,
    isGitRepo: false,
    contextPercent: null,
    activeWorkspacePreset: "",
    forkBranchCount: 0,
    checkpoints: [],
    promptCards: [],
    commands: ${JSON.stringify(DEFAULT_WORKBENCH_COMMANDS)},
    ...(initialCfg || {}),
  };

  let stopped = false;
  let paletteOpen = false;
  let activeIndex = 0;
  let searchQuery = "";
  let filteredCommands = [];
  let resizeObs = null;
  let observedEl = null;
  let posRaf = 0;
  let unsubSharedObs = null;

  const PRESET_LABELS = {
    "claude-code-desktop": "Claude Code",
    "starlight-dream": "Starlight Dream",
  };

  function emitHostCommand(commandId, payload) {
    try {
      if (typeof window.__agyToolsSend === "function") {
        window.__agyToolsSend(JSON.stringify({
          owner: cfg.owner,
          type: "pro-command",
          command: String(commandId || ""),
          payload: payload || null,
        }));
      }
    } catch {}
  }

  function ensureStyle() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      style.setAttribute("data-agy-tools-ui", "1");
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = [
      "#agy-pro-statusline{position:fixed;left:50%;bottom:14px;z-index:22;display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;max-width:calc(100vw - 24px);padding:4px 8px;border-radius:10px;border:1px solid rgba(167,139,250,0.34);background:rgba(20,17,32,0.92);color:#e9ddff;box-shadow:0 6px 20px rgba(0,0,0,0.28);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11.5px;line-height:1.25;backdrop-filter:blur(10px);}",
      "#agy-pro-statusline.is-hidden{display:none!important;}",
      "html[data-agy-tools-theme='light'] #agy-pro-statusline{background:rgba(255,253,250,0.95);color:#1f1e1d;border-color:rgba(124,58,237,0.24);box-shadow:0 4px 14px rgba(31,30,29,0.12);}",
      "html[data-agy-workspace-preset='claude-code-desktop'] #agy-pro-statusline{background:var(--cc-composer-bg,#1f1f23);color:var(--cc-ink,#ececef);border-color:var(--cc-border,#2c2c31);box-shadow:0 2px 8px rgba(0,0,0,0.22);backdrop-filter:none;opacity:0.84;transition:opacity 140ms ease;}",
      "html[data-agy-workspace-preset='claude-code-desktop'] #agy-pro-statusline:hover{opacity:1;}",
      "html[data-agy-tools-theme='light'][data-agy-workspace-preset='claude-code-desktop'] #agy-pro-statusline{background:var(--cc-composer-bg,#ffffff);color:var(--cc-ink,#1f2328);border-color:var(--cc-border,#e5e5e7);box-shadow:0 2px 8px rgba(0,0,0,0.06);}",
      "#agy-pro-statusline .agy-ps-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:7px;background:rgba(128,128,128,0.14);font-weight:600;white-space:nowrap;}",
      "#agy-pro-statusline .agy-ps-pill.is-warn{color:#f59e0b;background:rgba(245,158,11,0.16);}",
      "#agy-pro-statusline .agy-ps-pill.is-danger{color:#ef4444;background:rgba(239,68,68,0.16);}",
      "#agy-pro-statusline .agy-ps-sep{width:1px;height:14px;background:rgba(128,128,128,0.28);}",
      "#agy-pro-statusline .agy-ps-btn{border:1px solid rgba(128,128,128,0.28);background:transparent;color:inherit;border-radius:7px;padding:2px 8px;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;transition:border-color 120ms ease,background-color 120ms ease;}",
      "#agy-pro-statusline .agy-ps-btn:hover{border-color:var(--agy-ui-accent,#a78bfa);background:rgba(139,92,246,0.16);}",
      "html[data-agy-workspace-preset='claude-code-desktop'] #agy-pro-statusline .agy-ps-btn:hover{border-color:var(--cc-accent,#2563eb);background:var(--cc-accent-soft,rgba(37,99,235,0.12));}",
      "#agy-pro-statusline .agy-ps-btn.is-accent{background:var(--agy-ui-accent,#8b5cf6);color:#fff;border-color:transparent;}",
      "html[data-agy-workspace-preset='claude-code-desktop'] #agy-pro-statusline .agy-ps-btn.is-accent{background:var(--cc-accent,#2563eb);color:#fff;}",
      "#agy-cmd-palette-backdrop{position:fixed;inset:0;z-index:2147482380;background:rgba(8,8,14,0.52);display:flex;align-items:flex-start;justify-content:center;padding-top:86px;backdrop-filter:blur(4px);}",
      "html[data-agy-tools-theme='light'] #agy-cmd-palette-backdrop{background:rgba(24,24,28,0.28);}",
      "#agy-cmd-palette{width:min(540px,calc(100vw - 32px));max-height:420px;display:flex;flex-direction:column;border-radius:14px;border:1px solid rgba(167,139,250,0.42);background:rgba(22,19,34,0.98);color:#f3ecff;box-shadow:0 22px 54px rgba(0,0,0,0.52);overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;}",
      "html[data-agy-tools-theme='light'] #agy-cmd-palette{background:#ffffff;color:#1f1e1d;border-color:#d8dbe5;box-shadow:0 20px 48px rgba(31,30,29,0.18);}",
      "html[data-agy-workspace-preset='claude-code-desktop'] #agy-cmd-palette{background:var(--cc-surface,#1f1f23);color:var(--cc-ink,#ececef);border-color:var(--cc-border,#2c2c31);}",
      "html[data-agy-tools-theme='light'][data-agy-workspace-preset='claude-code-desktop'] #agy-cmd-palette{background:var(--cc-surface,#ffffff);color:var(--cc-ink,#1f2328);border-color:var(--cc-border,#e5e5e7);}",
      "#agy-cmd-palette-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid rgba(128,128,128,0.22);}",
      "#agy-cmd-palette-input{flex:1;border:0;outline:none;background:transparent;color:inherit;font-size:13.5px;}",
      "#agy-cmd-palette-kbd{font-size:11px;opacity:0.68;padding:2px 6px;border-radius:6px;border:1px solid rgba(128,128,128,0.28);}",
      "#agy-cmd-palette-list{overflow-y:auto;padding:6px;max-height:348px;display:flex;flex-direction:column;gap:3px;}",
      "#agy-cmd-palette-list .agy-cp-item{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;text-align:left;padding:8px 10px;border:0;border-radius:8px;background:transparent;color:inherit;font-size:12.5px;cursor:pointer;}",
      "#agy-cmd-palette-list .agy-cp-item:hover,#agy-cmd-palette-list .agy-cp-item.is-active{background:rgba(139,92,246,0.22);}",
      "html[data-agy-workspace-preset='claude-code-desktop'] #agy-cmd-palette-list .agy-cp-item:hover,html[data-agy-workspace-preset='claude-code-desktop'] #agy-cmd-palette-list .agy-cp-item.is-active{background:var(--cc-accent-soft,rgba(37,99,235,0.12));}",
      "#agy-cmd-palette-list .agy-cp-cat{font-size:10.5px;opacity:0.75;padding:2px 6px;border-radius:6px;border:1px solid rgba(128,128,128,0.26);white-space:nowrap;}",
      "#agy-cmd-palette-list .agy-cp-empty{padding:18px;text-align:center;font-size:12px;opacity:0.72;}",
    ].join("");
  }

  function findComposerContainer() {
    if (typeof document.querySelector !== "function") return null;
    const direct = document.querySelector('#antigravity\\.agentSidePanelInputBox, .surface-composer-card, [data-testid="agent-input-box"], .surface-composer, .composer-box');
    if (direct && direct.getBoundingClientRect) {
      const r = direct.getBoundingClientRect();
      if (r.width >= 160 && r.height >= 24) return direct;
    }
    const editors = document.querySelectorAll ? [...document.querySelectorAll('textarea, [contenteditable="true"][role="textbox"]')] : [];
    for (let i = editors.length - 1; i >= 0; i--) {
      const ed = editors[i];
      const host = ed.closest?.("form, .composer-box, [data-testid]") || ed.parentElement;
      if (host && host.getBoundingClientRect) {
        const r = host.getBoundingClientRect();
        if (r.width >= 160 && r.height >= 24 && r.top > 80) return host;
      }
    }
    return null;
  }

  const OWN_UI_SEL = "#agy-pro-statusline,#agy-hive-home-stage,#agy-hive-composer-dock,[data-agy-hive-own='1'],[data-agy-tools-ui]";

  function boxesOverlap(a, b, pad = 8) {
    if (!a || !b) return false;
    return b.left < a.right + pad && b.right > a.left - pad && b.top < a.bottom + pad && b.bottom > a.top - pad;
  }

  function isVisibleElement(el) {
    if (!el || el.isConnected === false) return false;
    try {
      const cs = window.getComputedStyle?.(el);
      if (cs && (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) <= 0.02)) return false;
    } catch {}
    return true;
  }

  function isOverlapCard(el, box, composerEl) {
    if (!el || el.closest?.(OWN_UI_SEL)) return false;
    if (composerEl && (el === composerEl || el.contains?.(composerEl) || composerEl.contains?.(el))) return false;
    if (!isVisibleElement(el)) return false;
    const r = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
    if (!r || r.width < 140 || r.height < 24 || !boxesOverlap(box, r, 8)) return false;
    if (el.matches?.('[role="alertdialog"],[role="dialog"],[data-testid*="approval" i],[data-testid*="permission" i],[data-testid*="question" i],[data-testid*="confirm" i]')) {
      return true;
    }
    const maxCardH = Math.min(360, (window.innerHeight || 800) * 0.45);
    if (r.height > maxCardH) return false;
    try {
      const cs = window.getComputedStyle?.(el);
      if (cs && (cs.overflowY === "auto" || cs.overflowY === "scroll") && Number(el.scrollHeight || 0) > Number(el.clientHeight || 0) + 24) {
        return false;
      }
    } catch {}
    if (el.querySelector?.("[data-message-author-role],[role='article'],article")) return false;
    return Boolean(el.querySelector?.('button,[role="button"],[role="option"],[role="radio"],input,textarea'));
  }

  function hasBlockingOverlayForStatusline(box, composerEl) {
    try {
      const modals = document.querySelectorAll('[role="dialog"],[role="alertdialog"],[aria-modal="true"],[data-testid*="settings" i],[data-testid*="modal" i],#agy-cmd-palette-backdrop,#agy-periodic-modal-backdrop');
      for (const el of modals) {
        if (!el || el.closest?.(OWN_UI_SEL) || !isVisibleElement(el)) continue;
        const r = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
        if (r && ((r.width >= 180 && r.height >= 120) || (el.getAttribute?.("role") === "alertdialog" && box && boxesOverlap(box, r, 10)))) return true;
      }
      if (!box) return false;
      const popups = document.querySelectorAll('[role="menu"],[role="listbox"],[role="alertdialog"],[data-radix-popper-content-wrapper],[data-floating-ui-portal],[data-base-ui-portal],[data-testid*="approval" i],[data-testid*="permission" i],[data-testid*="question" i],[data-testid*="confirm" i],#agy-ms-popover,#agy-mr-popover');
      for (const p of popups) {
        if (!p || p.closest?.(OWN_UI_SEL) || !isVisibleElement(p)) continue;
        const pr = typeof p.getBoundingClientRect === "function" ? p.getBoundingClientRect() : null;
        if (!pr || pr.width <= 0 || pr.height <= 0) continue;
        if (boxesOverlap(box, pr, 8)) return true;
      }
      if (composerEl) {
        const sibs = [composerEl.previousElementSibling, composerEl.parentElement?.previousElementSibling];
        for (const sib of sibs) {
          if (isOverlapCard(sib, box, composerEl)) return true;
        }
      }
      if (typeof document.elementsFromPoint === "function") {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const maxX = Math.max(0, vw - 1);
        const maxY = Math.max(0, vh - 1);
        const rawXs = (box.right - box.left) < 48
          ? [(box.left + box.right) / 2]
          : [box.left + 24, (box.left + box.right) / 2, box.right - 24];
        const y = Math.max(0, Math.min(maxY, Math.round(box.top + 14)));
        for (const rawX of rawXs) {
          const x = Math.max(0, Math.min(maxX, Math.round(rawX)));
          const hits = document.elementsFromPoint(x, y) || [];
          for (const hit of hits) {
            if (!hit || hit.closest?.(OWN_UI_SEL)) continue;
            if (hit.closest?.("[data-message-author-role],[role='article'],article")) continue;
            const ctrl = hit.matches?.('button,[role="button"],[role="option"],[role="radio"],input,textarea,[role="alertdialog"],[role="dialog"]')
              ? hit
              : hit.closest?.('button,[role="button"],[role="option"],[role="radio"],input,textarea,[role="alertdialog"],[role="dialog"]');
            if (ctrl && !ctrl.closest?.(OWN_UI_SEL) && !(composerEl && (composerEl.contains?.(ctrl) || ctrl.contains?.(composerEl)))) {
              return true;
            }
          }
        }
      }
    } catch {}
    return false;
  }

  function updateStatuslinePosition() {
    const bar = document.getElementById(STATUS_ID);
    if (!bar) return;
    const composer = findComposerContainer();
    if (composer && typeof composer.getBoundingClientRect === "function") {
      if (observedEl !== composer && typeof ResizeObserver === "function") {
        try { resizeObs?.disconnect?.(); } catch {}
        resizeObs = new ResizeObserver(() => schedulePositionUpdate());
        try { resizeObs.observe(composer); } catch {}
        observedEl = composer;
      }
      const r = composer.getBoundingClientRect();
      const vw = window.innerWidth || 1280;
      const barW = Math.min(Math.max(320, r.width || 620), vw - 24);
      const clampedLeft = Math.max(12, Math.min(vw - barW - 12, r.left || 12));
      const topPx = Math.max(8, Math.round((r.top || 700) - 36));
      const box = { left: clampedLeft, top: topPx, right: clampedLeft + barW, bottom: topPx + 32 };
      const hidden = hasBlockingOverlayForStatusline(box, composer);
      bar.style.left = Math.round(clampedLeft) + "px";
      bar.style.top = topPx + "px";
      bar.style.bottom = "auto";
      bar.style.transform = "none";
      bar.style.maxWidth = Math.round(barW) + "px";
      bar.classList?.toggle?.("is-hidden", hidden);
      return;
    }
    const hidden = hasBlockingOverlayForStatusline(null, null);
    bar.style.left = "50%";
    bar.style.top = "auto";
    bar.style.bottom = "14px";
    bar.style.transform = "translateX(-50%)";
    bar.classList?.toggle?.("is-hidden", hidden);
  }

  function schedulePositionUpdate() {
    if (posRaf || stopped) return;
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
    posRaf = raf(() => {
      posRaf = 0;
      if (!stopped) updateStatuslinePosition();
    });
  }

  function buildFullCommandList() {
    const base = Array.isArray(cfg.commands) ? [...cfg.commands] : [];
    const cps = Array.isArray(cfg.checkpoints) ? cfg.checkpoints : [];
    for (const cp of cps.slice(0, 5)) {
      if (!cp || !cp.id) continue;
      base.push({
        id: "preview-checkpoint-hub",
        payload: { id: cp.id },
        title: "⏪ 检查点 Diff：" + (cp.label || cp.id) + (cp.branchName ? " (" + cp.branchName + ")" : ""),
        category: "Checkpoint",
        keywords: "checkpoint diff restore " + (cp.label || "") + " " + (cp.branchName || ""),
      });
    }
    const prompts = Array.isArray(cfg.promptCards) ? cfg.promptCards : [];
    for (const card of prompts.slice(0, 6)) {
      if (!card || !card.title) continue;
      base.push({
        id: "insert-prompt",
        payload: { id: card.id, title: card.title, content: card.content || "" },
        title: "📌 提示词：" + card.title,
        category: card.category || "Prompt",
        keywords: "prompt " + card.title + " " + (card.category || ""),
      });
    }
    return base;
  }

  function executeCommand(cmd) {
    if (!cmd) return;
    closePalette();
    if (cmd.id === "toggle-fork-drawer") {
      const tgl = document.getElementById("agy-fork-tree-toggle");
      if (tgl && typeof tgl.click === "function") {
        tgl.click();
        return;
      }
    }
    emitHostCommand(cmd.id, cmd.payload || null);
  }

  function renderPaletteRows() {
    const listEl = document.getElementById("agy-cmd-palette-list");
    if (!listEl) return;
    const all = buildFullCommandList();
    const q = searchQuery.trim().toLowerCase();
    filteredCommands = q
      ? all.filter((c) => {
          const hay = (c.title + " " + (c.category || "") + " " + (c.keywords || "")).toLowerCase();
          return q.split(/\\s+/).every((part) => hay.includes(part));
        })
      : all;
    if (activeIndex >= filteredCommands.length) activeIndex = Math.max(0, filteredCommands.length - 1);

    listEl.textContent = "";
    if (!filteredCommands.length) {
      const empty = document.createElement("div");
      empty.className = "agy-cp-empty";
      empty.textContent = "未找到匹配命令（按 Esc 关闭）";
      listEl.appendChild(empty);
      return;
    }

    filteredCommands.forEach((cmd, idx) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "agy-cp-item" + (idx === activeIndex ? " is-active" : "");
      item.setAttribute("data-cmd-id", cmd.id);

      const labelSpan = document.createElement("span");
      labelSpan.textContent = cmd.title;

      const catSpan = document.createElement("span");
      catSpan.className = "agy-cp-cat";
      catSpan.textContent = cmd.category || "Cmd";

      item.append(labelSpan, catSpan);
      item.addEventListener("mouseenter", () => {
        if (activeIndex !== idx) {
          activeIndex = idx;
          renderPaletteRows();
        }
      });
      item.addEventListener("click", (e) => {
        e.stopPropagation?.();
        executeCommand(cmd);
      });
      listEl.appendChild(item);
    });
  }

  function openPalette() {
    if (stopped || !cfg.commandPaletteEnabled) return;
    ensureStyle();
    closePalette();
    paletteOpen = true;
    activeIndex = 0;
    searchQuery = "";

    const backdrop = document.createElement("div");
    backdrop.id = BACKDROP_ID;
    backdrop.setAttribute("data-agy-tools-ui", "1");
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closePalette();
    });

    const modal = document.createElement("div");
    modal.id = PALETTE_ID;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-label", "Antigravity Engineering Command Palette");
    modal.addEventListener("click", (e) => e.stopPropagation?.());

    const head = document.createElement("div");
    head.id = "agy-cmd-palette-head";

    const icon = document.createElement("span");
    icon.textContent = "⌘K";
    icon.style.fontWeight = "700";

    const input = document.createElement("input");
    input.id = "agy-cmd-palette-input";
    input.type = "text";
    input.placeholder = "搜索命令：fork / compact / worktree / checkpoint / preset...";
    input.addEventListener("input", () => {
      searchQuery = input.value || "";
      activeIndex = 0;
      renderPaletteRows();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault?.();
        if (filteredCommands.length) activeIndex = (activeIndex + 1) % filteredCommands.length;
        renderPaletteRows();
      } else if (e.key === "ArrowUp") {
        e.preventDefault?.();
        if (filteredCommands.length) activeIndex = (activeIndex - 1 + filteredCommands.length) % filteredCommands.length;
        renderPaletteRows();
      } else if (e.key === "Enter") {
        e.preventDefault?.();
        if (filteredCommands[activeIndex]) executeCommand(filteredCommands[activeIndex]);
      } else if (e.key === "Escape") {
        e.preventDefault?.();
        closePalette();
      }
    });

    const kbd = document.createElement("span");
    kbd.id = "agy-cmd-palette-kbd";
    kbd.textContent = "Alt+K / Esc";

    head.append(icon, input, kbd);

    const list = document.createElement("div");
    list.id = "agy-cmd-palette-list";

    modal.append(head, list);
    backdrop.appendChild(modal);
    (document.body || document.documentElement).appendChild(backdrop);

    renderPaletteRows();
    try { input.focus?.(); } catch {}
  }

  function closePalette() {
    paletteOpen = false;
    document.getElementById(BACKDROP_ID)?.remove?.();
    document.getElementById(PALETTE_ID)?.remove?.();
  }

  function togglePalette() {
    if (paletteOpen) closePalette();
    else openPalette();
  }

  function renderStatusline() {
    const existing = document.getElementById(STATUS_ID);
    if (!cfg.statuslineEnabled) {
      if (existing) existing.remove();
      return;
    }
    ensureStyle();
    const bar = existing || document.createElement("div");
    bar.id = STATUS_ID;
    bar.setAttribute("data-agy-tools-ui", "1");
    bar.textContent = "";

    const gitPill = document.createElement("span");
    gitPill.className = "agy-ps-pill";
    if (cfg.isGitRepo) {
      const dirty = Number(cfg.dirtyCount || 0);
      gitPill.textContent = "🌿 " + (cfg.branchName || "HEAD") + (dirty > 0 ? " · ● " + dirty : " · ✓ clean");
      if (dirty >= 10) gitPill.classList.add("is-warn");
    } else {
      gitPill.textContent = "📁 Non-Git";
    }
    bar.appendChild(gitPill);

    const ctxPct = Number(cfg.contextPercent);
    if (Number.isFinite(ctxPct) && ctxPct >= 0) {
      const ctxPill = document.createElement("span");
      ctxPill.className = "agy-ps-pill";
      const pct = Math.round(ctxPct);
      ctxPill.textContent = "Ctx " + pct + "%";
      if (pct >= 90) ctxPill.classList.add("is-danger");
      else if (pct >= 75) ctxPill.classList.add("is-warn");
      bar.appendChild(ctxPill);
    }

    if (cfg.activeWorkspacePreset && PRESET_LABELS[cfg.activeWorkspacePreset]) {
      const pPill = document.createElement("span");
      pPill.className = "agy-ps-pill";
      pPill.textContent = PRESET_LABELS[cfg.activeWorkspacePreset];
      bar.appendChild(pPill);
    }

    const sep = document.createElement("span");
    sep.className = "agy-ps-sep";
    bar.appendChild(sep);

    const forkCount = Number(cfg.forkBranchCount || 0);
    const forkBtn = document.createElement("button");
    forkBtn.type = "button";
    forkBtn.className = "agy-ps-btn";
    forkBtn.textContent = forkCount > 0 ? "🌿 Fork (" + forkCount + ")" : "🌿 Fork";
    forkBtn.addEventListener("click", (e) => {
      e.stopPropagation?.();
      emitHostCommand("fork-verbatim", null);
    });

    const compactBtn = document.createElement("button");
    compactBtn.type = "button";
    compactBtn.className = "agy-ps-btn";
    compactBtn.textContent = "⚗ /compact";
    compactBtn.addEventListener("click", (e) => {
      e.stopPropagation?.();
      emitHostCommand("inject-compact", null);
    });

    const cpBtn = document.createElement("button");
    cpBtn.type = "button";
    cpBtn.className = "agy-ps-btn";
    cpBtn.textContent = "📸 快照";
    cpBtn.addEventListener("click", (e) => {
      e.stopPropagation?.();
      emitHostCommand("create-checkpoint", null);
    });

    bar.append(forkBtn, compactBtn, cpBtn);

    if (cfg.commandPaletteEnabled) {
      const cmdBtn = document.createElement("button");
      cmdBtn.type = "button";
      cmdBtn.className = "agy-ps-btn is-accent";
      cmdBtn.textContent = "⌘K";
      cmdBtn.addEventListener("click", (e) => {
        e.stopPropagation?.();
        togglePalette();
      });
      bar.appendChild(cmdBtn);
    }

    if (!existing) {
      (document.body || document.documentElement).appendChild(bar);
    }
    updateStatuslinePosition();
  }

  function onKeyDown(e) {
    if (stopped || !cfg.commandPaletteEnabled) return;
    const keyLower = typeof e.key === "string" ? e.key.toLowerCase() : "";
    const isK = keyLower === "k" || e.code === "KeyK";
    const isAltK = Boolean(e.altKey && !e.ctrlKey && !e.metaKey && isK);
    const isCtrlShiftK = Boolean(e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && isK);
    if (isAltK || isCtrlShiftK) {
      e.preventDefault?.();
      e.stopPropagation?.();
      togglePalette();
      return;
    }
    if (paletteOpen && e.key === "Escape") {
      e.preventDefault?.();
      closePalette();
    }
  }

  function onResize() {
    schedulePositionUpdate();
  }

  let overlayCheckTimer = null;
  function onUiInteraction() {
    if (stopped) return;
    if (overlayCheckTimer) clearTimeout(overlayCheckTimer);
    overlayCheckTimer = setTimeout(() => {
      overlayCheckTimer = null;
      if (!stopped) updateStatuslinePosition();
    }, 45);
  }

  document.addEventListener?.("keydown", onKeyDown, true);
  document.addEventListener?.("pointerdown", onUiInteraction, true);
  window.addEventListener?.("resize", onResize, { passive: true });
  window.addEventListener?.("agy-composer-moved", onResize, { passive: true });
  if (typeof window.__agySharedObserverV1?.subscribe === "function") {
    try { unsubSharedObs = window.__agySharedObserverV1.subscribe("pro-workbench:" + cfg.owner, onUiInteraction); } catch {}
  }

  function update(nextCfg) {
    if (stopped) return;
    if (nextCfg && typeof nextCfg === "object") {
      cfg = { ...cfg, ...nextCfg };
    }
    if (!cfg.commandPaletteEnabled && paletteOpen) closePalette();
    if (!cfg.statuslineEnabled && !cfg.commandPaletteEnabled) {
      document.getElementById(STATUS_ID)?.remove?.();
      closePalette();
      return;
    }
    ensureStyle();
    renderStatusline();
    if (paletteOpen) renderPaletteRows();
  }

  function status() {
    return {
      installed: !stopped && Boolean(cfg.statuslineEnabled || cfg.commandPaletteEnabled),
      owner: cfg.owner,
      statuslineMounted: Boolean(document.getElementById(STATUS_ID)),
      paletteEnabled: Boolean(cfg.commandPaletteEnabled),
      paletteOpen,
    };
  }

  function destroy() {
    stopped = true;
    closePalette();
    try { resizeObs?.disconnect?.(); } catch {}
    resizeObs = null;
    observedEl = null;
    if (posRaf && typeof cancelAnimationFrame === "function") {
      try { cancelAnimationFrame(posRaf); } catch {}
    }
    posRaf = 0;
    if (overlayCheckTimer) { clearTimeout(overlayCheckTimer); overlayCheckTimer = null; }
    try { unsubSharedObs?.(); } catch {}
    unsubSharedObs = null;
    document.removeEventListener?.("keydown", onKeyDown, true);
    document.removeEventListener?.("pointerdown", onUiInteraction, true);
    window.removeEventListener?.("resize", onResize);
    window.removeEventListener?.("agy-composer-moved", onResize);
    document.getElementById(STATUS_ID)?.remove?.();
    document.getElementById(STYLE_ID)?.remove?.();
    if (window.__agyProWorkbenchV1?.owner === cfg.owner) {
      try { delete window.__agyProWorkbenchV1; } catch { window.__agyProWorkbenchV1 = undefined; }
    }
  }

  if (cfg.statuslineEnabled || cfg.commandPaletteEnabled) {
    ensureStyle();
    renderStatusline();
  }

  const api = { owner: cfg.owner, status, update, openPalette, closePalette, togglePalette, destroy };
  window.__agyProWorkbenchV1 = api;
  return api;
}`;
}

function normalizeProWorkbenchPayload(payload = {}) {
  return {
    owner: payload.owner || "agy-tools",
    statuslineEnabled: Boolean(payload.statuslineEnabled),
    commandPaletteEnabled: Boolean(payload.commandPaletteEnabled),
    branchName: String(payload.branchName || ""),
    dirtyCount: Math.max(0, Math.round(Number(payload.dirtyCount || 0))),
    isGitRepo: Boolean(payload.isGitRepo),
    contextPercent: Number.isFinite(Number(payload.contextPercent)) ? Number(payload.contextPercent) : null,
    activeWorkspacePreset: String(payload.activeWorkspacePreset || ""),
    forkBranchCount: Math.max(0, Math.round(Number(payload.forkBranchCount || 0))),
    checkpoints: Array.isArray(payload.checkpoints) ? payload.checkpoints.slice(0, 8) : [],
    promptCards: Array.isArray(payload.promptCards) ? payload.promptCards.slice(0, 12) : [],
  };
}

function buildHostProWorkbenchUpdateScript(payload = {}) {
  const safePayload = normalizeProWorkbenchPayload(payload);
  return `(() => {
    const own = ${JSON.stringify(safePayload.owner)};
    if (window.__agyProWorkbenchV1 && window.__agyProWorkbenchV1.owner === own) {
      window.__agyProWorkbenchV1.update(${JSON.stringify(safePayload)});
      return window.__agyProWorkbenchV1.status();
    }
    return null;
  })()`;
}

function buildHostProWorkbenchBootstrapScript(payload = {}) {
  const src = buildHostProWorkbenchRuntimeSource();
  const safePayload = normalizeProWorkbenchPayload(payload);
  return `(() => {
    const own = ${JSON.stringify(safePayload.owner)};
    if (window.__agyProWorkbenchV1 && window.__agyProWorkbenchV1.owner === own) {
      window.__agyProWorkbenchV1.update(${JSON.stringify(safePayload)});
      return window.__agyProWorkbenchV1.status();
    }
    try { window.__agyProWorkbenchV1?.destroy?.(); } catch {}
    ${src}
    return createProWorkbenchRuntime(${JSON.stringify(safePayload)}).status();
  })()`;
}

module.exports = {
  DEFAULT_WORKBENCH_COMMANDS,
  buildHostProWorkbenchRuntimeSource,
  buildHostProWorkbenchUpdateScript,
  buildHostProWorkbenchBootstrapScript,
};
