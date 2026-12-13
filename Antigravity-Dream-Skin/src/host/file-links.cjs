// Ported from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Dream-Skin/src/host/file-links.cjs) under MIT License.
// Extended with local path / Artifact context actions from antigravity-community-kit (remediated: CDP-only, zero /api/local-open HTTP, uses textContent only).
// Runs in the Antigravity page. File contents stay in the companion preview window.
function installFileLinks(binding = "__agyToolsSend", owner = "", communityFileOpenExtEnabled = false) {
  const extEnabled = Boolean(communityFileOpenExtEnabled);
  if (window.__starSuiteFileLinks) {
    if (window.__starSuiteFileLinks.owner === owner && Boolean(window.__starSuiteFileLinks.ext) === extEnabled) return;
    window.__starSuiteFileLinks();
  }
  const events = new AbortController();
  const pendingResolves = new Map();
  const artifactCache = new Map();
  let resolveSeq = 1;
  let menu = null;

  const STYLE_ID = "agy-fctx-style";
  const close = () => {
    menu?.remove();
    menu = null;
  };
  const options = { capture: true, signal: events.signal };

  if (extEnabled && typeof document.getElementById === "function" && !document.getElementById(STYLE_ID)) {
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.setAttribute("data-agy-tools-ui", "1");
    st.textContent =
      "#agy-file-ctx-menu{position:fixed;z-index:2147483647;min-width:214px;max-width:300px;padding:5px;border-radius:11px;background:var(--gs-pop-bg,#24202b);border:1px solid var(--gs-line,#82758c);box-shadow:0 12px 32px rgba(15,23,42,.24);color:var(--gs-ink,#faf4ff);font:12.5px system-ui;user-select:none}" +
      ".agy-fctx-head{padding:5px 9px 6px;margin-bottom:4px;border-bottom:1px solid var(--gs-line-soft,rgba(255,255,255,.12));font-size:11px;font-weight:600;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".agy-fctx-item{width:100%;border:none;background:transparent;color:inherit;padding:6.5px 9px;border-radius:7px;font-size:12px;font-weight:500;display:flex;align-items:center;gap:8px;cursor:pointer;text-align:left}" +
      ".agy-fctx-item:hover{background:var(--gs-accent-soft,rgba(26,115,232,.18));color:var(--gs-accent,#93c5fd)}" +
      ".agy-fctx-sep{height:1px;margin:4px;background:var(--gs-line-soft,rgba(255,255,255,.12))}";
    (document.head || document.documentElement).appendChild(st);
  }

  const prevResolveCb = window.__agyFileResolveCallback;
  window.__agyFileResolveCallback = (requestId, res) => {
    const fn = pendingResolves.get(requestId);
    if (fn) {
      pendingResolves.delete(requestId);
      fn(res);
    }
  };

  const toFileUri = (rawPath) => {
    const s = String(rawPath || "").trim();
    if (!s) return "";
    if (/^file:\/\//i.test(s)) return s;
    const norm = s.replace(/\\/g, "/");
    if (/^[A-Za-z]:\//.test(norm)) return "file:///" + norm;
    if (norm.startsWith("/")) return "file://" + norm;
    return "";
  };

  const normalizeClientFilePath = (raw) => {
    if (!raw || typeof raw !== "string") return "";
    let s = raw.trim().replace(/^["'`]+|["'`]+$/g, "");
    if (!s) return "";
    if (/^file:\/\//i.test(s)) {
      try {
        const u = new URL(s);
        s = decodeURIComponent(u.pathname || "");
        if (/^\/[A-Za-z]:/.test(s)) s = s.slice(1);
      } catch {
        s = s.replace(/^file:\/\/\/?/i, "");
        try { s = decodeURIComponent(s); } catch {}
      }
    }
    s = s.replace(/#L?\d+(?:-L?\d+)?$/i, "").replace(/#.*$/, "").replace(/:(\d+)(?::\d+)?$/, "");
    if (/^[A-Za-z]:[\\/]/.test(s)) s = s.replace(/\//g, "\\");
    return s;
  };

  const getCurrentConvId = () => {
    const sp = new URLSearchParams(window.location?.search || "");
    const qId = sp.get("conversation") || sp.get("conv") || sp.get("id") || "";
    if (qId) return qId;
    const m = String(window.location?.pathname || window.location?.hash || "").match(/([0-9a-f]{8}-[0-9a-f-]{12,})/i);
    return m ? m[1] : "";
  };

  const fileLink = event => {
    const el = event.target?.nodeType === 3 ? event.target.parentElement : event.target;
    const link = el?.closest?.("button[data-uri][data-quotable-inline], a[href^='file:///']");
    const uri = link?.getAttribute("data-uri") || link?.getAttribute("href");
    return uri?.startsWith("file:///") ? { link, uri } : null;
  };

  const detectExtTarget = (target) => {
    const el = target?.nodeType === 3 ? target.parentElement : target;
    if (!el || !el.closest) return null;
    if (el.closest("#agy-file-ctx-menu, #hakimi-muse-stage, #agy-pulse-drawer, #agy-codex-ctx-popover")) return null;

    const a = el.closest("a[href]");
    if (a) {
      const href = a.getAttribute("href") || "";
      if (/^file:\/\//i.test(href)) {
        const fp = normalizeClientFilePath(href);
        if (fp) return { uri: href, path: fp, label: (a.textContent || "").trim() || fp.split(/[\\/]/).pop() };
      }
    }

    const pathRx = /^(?:[A-Za-z]:[\\/][^<>:"|?*\r\n]{2,260}|\/(?:Users|home|tmp|var|opt|etc|mnt|Volumes|workspace|projects)\/[^\r\n]{2,260})$/;
    const selText = (window.getSelection ? String(window.getSelection()) : "").trim();
    if (selText && pathRx.test(selText)) {
      const fp = normalizeClientFilePath(selText);
      return { uri: toFileUri(fp), path: fp, label: fp.split(/[\\/]/).pop(), selText };
    }
    const codeEl = el.closest("code");
    if (codeEl) {
      const ct = (codeEl.textContent || "").trim();
      if (pathRx.test(ct)) {
        const fp = normalizeClientFilePath(ct);
        return { uri: toFileUri(fp), path: fp, label: fp.split(/[\\/]/).pop(), selText };
      }
    }

    const inChat = el.closest('main, [data-quotable="true"], [data-testid*="conversation"], [data-testid*="message"]');
    if (inChat) {
      let cur = el;
      for (let depth = 0; depth < 7 && cur && cur !== inChat; depth += 1) {
        const attrPath = cur.getAttribute("data-path") || cur.getAttribute("data-file-path") || cur.getAttribute("data-uri") || cur.getAttribute("title") || "";
        if (/^file:\/\//i.test(attrPath) || pathRx.test(attrPath.trim())) {
          const fp = normalizeClientFilePath(attrPath);
          return { uri: toFileUri(fp), path: fp, label: fp.split(/[\\/]/).pop(), selText };
        }
        const cls = String(cur.className || "");
        const hasCardLook = /rounded-(?:lg|xl|2xl)|border|cursor-pointer/.test(cls);
        const hasSvg = Boolean(cur.querySelector("svg"));
        if (hasCardLook && hasSvg && !cur.closest(".surface-composer, [role=\"navigation\"]") && !cur.querySelector("pre, textarea, input")) {
          const rect = cur.getBoundingClientRect();
          if (rect.width >= 180 && rect.width <= 960 && rect.height >= 44 && rect.height <= 260) {
            const lines = (cur.textContent || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
            if (lines.length >= 1 && lines.length <= 8 && lines[0].length >= 2 && lines[0].length <= 90) {
              const firstLine = lines[0];
              if (!/^(Copy|复制|Working|Thought|思考)$/i.test(firstLine)) {
                return { artifactTitle: firstLine, convId: getCurrentConvId(), label: firstLine, selText };
              }
            }
          }
        }
        cur = cur.parentElement;
      }
    }
    return null;
  };

  const send = (action, uri, extra = null) => {
    const base = { action, uri, ...(extra || {}) };
    const payload = owner ? { owner, type: "file-preview-action", ...base } : base;
    window[binding]?.(JSON.stringify(payload));
  };

  const resolveArtifactViaCdp = (title, convId) => {
    const cacheKey = (convId || "") + "::" + title;
    const hit = artifactCache.get(cacheKey);
    if (hit && Date.now() - hit.at < 8000) return hit;
    const entry = { at: Date.now(), pending: true, res: null };
    artifactCache.set(cacheKey, entry);
    const requestId = "fr_" + (resolveSeq++);
    const timer = setTimeout(() => {
      pendingResolves.delete(requestId);
      entry.pending = false;
    }, 1500);
    pendingResolves.set(requestId, (res) => {
      clearTimeout(timer);
      entry.pending = false;
      entry.res = res && res.ok && res.path ? res : null;
      entry.at = Date.now();
    });
    send("resolve-artifact", "", { requestId, title, convId: convId || "" });
    return entry;
  };

  const isHtml = uri => /\.html?(?:[?#]|$)/i.test(uri || "");
  document.addEventListener("click", event => {
    const file = fileLink(event);
    if (!event.isTrusted || event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || !file || !isHtml(file.uri)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    send("preview", file.uri);
  }, options);

  if (extEnabled) {
    document.addEventListener("mousedown", event => {
      if (!event.isTrusted || event.button !== 2) return;
      const info = detectExtTarget(event.target);
      if (info && info.artifactTitle && !info.path) {
        resolveArtifactViaCdp(info.artifactTitle, info.convId || "");
      }
    }, options);
  }

  document.addEventListener("contextmenu", event => {
    const file = fileLink(event);
    let extTarget = null;
    if (!file && extEnabled) {
      extTarget = detectExtTarget(event.target);
      if (extTarget && extTarget.artifactTitle && !extTarget.path) {
        const entry = resolveArtifactViaCdp(extTarget.artifactTitle, extTarget.convId || "");
        if (entry && entry.res && entry.res.path) {
          extTarget = {
            uri: toFileUri(entry.res.path),
            path: entry.res.path,
            label: extTarget.label,
            selText: extTarget.selText || "",
          };
        } else {
          return;
        }
      }
    }
    if (!event.isTrusted || (!file && !extTarget)) return;
    const activeUri = file ? file.uri : extTarget.uri;
    if (!activeUri) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
    menu = document.createElement("div");
    if (extEnabled) menu.id = "agy-file-ctx-menu";
    menu.setAttribute("data-agy-tools-ui", "1");
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "文件操作");
    if (!extEnabled) {
      Object.assign(menu.style, {
        position: "fixed", zIndex: "2147483647", padding: "4px", borderRadius: "8px",
        border: "1px solid #82758c", background: "#24202b", color: "#faf4ff",
        boxShadow: "0 5px 18px #0005", font: "13px system-ui", minWidth: "144px"
      });
    } else {
      const head = document.createElement("div");
      head.className = "agy-fctx-head";
      const displayName = (extTarget?.label || (file?.link?.textContent || "")).trim() || normalizeClientFilePath(activeUri).split(/[\\/]/).pop() || activeUri;
      head.textContent = displayName;
      head.title = normalizeClientFilePath(activeUri) || activeUri;
      menu.append(head);
    }
    function option(label, action) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "menuitem");
      if (extEnabled) button.className = "agy-fctx-item";
      button.textContent = label;
      if (!extEnabled) {
        Object.assign(button.style, { display: "block", padding: "7px 10px", width: "100%", textAlign: "left", color: "inherit", cursor: "pointer", background: "transparent", border: "none", borderRadius: "5px" });
      }
      button.onclick = e => { if (e.isTrusted) { close(); action(); } };
      menu.append(button);
    }
    if (isHtml(activeUri)) {
      option("网页预览", () => send("preview", activeUri));
      if (file?.link) option("查看源代码", () => file.link.click());
    }
    option("显示文件位置", () => send("reveal", activeUri));
    if (extEnabled) {
      option("默认应用打开", () => send("open", activeUri, { title: extTarget?.label || "" }));
      option("打开方式…", () => send("open-with", activeUri, { title: extTarget?.label || "" }));
      const sep = document.createElement("div");
      sep.className = "agy-fctx-sep";
      menu.append(sep);
    }
    const copyPathText = normalizeClientFilePath(activeUri) || file?.link?.title || decodeURI(activeUri);
    option("复制文件路径", () => navigator.clipboard?.writeText?.(copyPathText).catch(() => {}));
    if (extEnabled && extTarget?.selText) {
      option("复制选中文字", () => navigator.clipboard?.writeText?.(extTarget.selText).catch(() => {}));
    }
    document.body.append(menu);
    const fallbackAnchor = file?.link?.getBoundingClientRect?.() || { left: 16, bottom: 16 };
    const x = event.clientX || fallbackAnchor.left;
    const y = event.clientY || fallbackAnchor.bottom;
    menu.style.left = Math.max(0, Math.min(x, innerWidth - menu.offsetWidth - 4)) + "px";
    menu.style.top = Math.max(0, Math.min(y, innerHeight - menu.offsetHeight - 4)) + "px";
    menu.firstElementChild?.focus?.({ preventScroll: true });
  }, options);
  document.addEventListener("pointerdown", event => { if (menu && !menu.contains(event.target)) close(); }, options);
  document.addEventListener("keydown", event => { if (event.key === "Escape") close(); }, options);
  const destroy = () => {
    close();
    events.abort();
    pendingResolves.clear();
    artifactCache.clear();
    if (typeof document.getElementById === "function") document.getElementById(STYLE_ID)?.remove?.();
    if (prevResolveCb) window.__agyFileResolveCallback = prevResolveCb;
    else delete window.__agyFileResolveCallback;
    delete window.__starSuiteFileLinks;
  };
  destroy.owner = owner;
  destroy.ext = extEnabled;
  destroy.destroy = destroy;
  window.__starSuiteFileLinks = destroy;
}

function buildHostFileLinksBootstrapScript({ owner = "", binding = "__agyToolsSend", enabled = true, communityFileOpenExtEnabled = false } = {}) {
  const own = JSON.stringify(String(owner || ""));
  if (!enabled) {
    return `(window.__starSuiteFileLinks?.owner===${own}?window.__starSuiteFileLinks():null)`;
  }
  return `(${installFileLinks.toString()})(${JSON.stringify(String(binding || "__agyToolsSend"))},${own},${JSON.stringify(Boolean(communityFileOpenExtEnabled))})`;
}

module.exports = { installFileLinks, buildHostFileLinksBootstrapScript };
