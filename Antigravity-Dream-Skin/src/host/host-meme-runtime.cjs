/**
 * @file Host Inline Catgirl Meme Sticker Renderer (CommonJS).
 * Adapted cleanly from AEmbers/gemineko-hive (src/cdp/host-meme-runtime.mjs) with:
 * - Zero relational pseudo-selectors
 * - Zero layout-forcing text getters (uses `.textContent` / `nodeValue`)
 * - Zero long inline base64 strings (uses `/hive-sprites/*` or `/hive-memes/*` loopback URLs)
 * - React-safe in-place TextNode splitting & 100% clean revert on `destroy()`.
 */

const MEME_MARKER_LINE_RE = /^\[(?:表情|贴纸|meme)\s*[:：]\s*([^\]\r\n]{1,80})\]$/i;
const MEME_MARKER_GLOBAL_RE = /\[(?:表情|贴纸|meme)\s*[:：]\s*([^\[\]\r\n]{1,80})\]/gi;

const BUILTIN_CATGIRL_MEMES = Object.freeze([
  { id: "meme-happy", caption: "开心贴贴", keywords: "开心 happy 欢呼 yay 贴贴", sprite: "neon-idle.png", tag: "happy" },
  { id: "meme-thinking", caption: "转猫脑思考", keywords: "思考 think ponder 琢磨 嗯", sprite: "neon-thinking.png", tag: "think" },
  { id: "meme-asking", caption: "歪头提问", keywords: "提问 ask question 疑惑 怎么了", sprite: "neon-asking.png", tag: "ask" },
  { id: "meme-running", caption: "猫猫冲刺", keywords: "冲 sprint run 赶工 搞定", sprite: "neon-running.png", tag: "work" },
  { id: "meme-editing", caption: "狂敲键盘", keywords: "敲代码 write code edit 肝", sprite: "neon-editing.png", tag: "work" },
  { id: "meme-ponder", caption: "托腮沉思", keywords: "沉思 calm brainstorm 想一想", sprite: "neon-ponder.png", tag: "think" },
  { id: "meme-reading", caption: "端详日志", keywords: "看日志 read check inspect", sprite: "neon-reading.png", tag: "work" },
  { id: "meme-hydro-spark", caption: "闪电点赞", keywords: "点赞 cool flash hydrogen awesome", sprite: "hydrogen-idle.png", tag: "happy" },
  { id: "meme-hydro-think", caption: "电流推演", keywords: "推理 debug logic", sprite: "hydrogen-thinking.png", tag: "think" },
  { id: "meme-carbon-cool", caption: "墨韵淡定", keywords: "淡定 chill carbon稳", sprite: "carbon-idle.png", tag: "happy" },
  { id: "meme-carbon-run", caption: "墨影飞奔", keywords: "快跑 hurry optimize", sprite: "carbon-running.png", tag: "work" },
  { id: "meme-claude-tea", caption: "优雅下午茶", keywords: "优雅 claude tea ok 收工", sprite: "claude-idle.png", tag: "happy" },
  { id: "meme-claude-ask", caption: "大小姐凝视", keywords: "盯 确认 confirm", sprite: "claude-asking.png", tag: "ask" },
  { id: "meme-gpt-dragon", caption: "小龙娘打气", keywords: "打气 cheer gpt 加油", sprite: "gpt-idle.png", tag: "happy" },
  { id: "meme-queen", caption: "星河女皇赞叹", keywords: "女皇 queen celebratory 完美", sprite: "neko-queen.png", tag: "happy" },
]);

function parseMemeCaptionFromText(rawLine) {
  if (typeof rawLine !== "string") return null;
  const trimmed = rawLine.trim();
  if (!trimmed || trimmed.length > 96) return null;
  const m = MEME_MARKER_LINE_RE.exec(trimmed);
  return m ? String(m[1] || "").trim() || null : null;
}

function extractMemeMatchesFromSegments(segments) {
  const list = Array.isArray(segments) ? segments : [];
  let fullText = "";
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    fullText += typeof item === "string" ? item : String(item?.text || "");
  }
  const matches = [];
  MEME_MARKER_GLOBAL_RE.lastIndex = 0;
  let m;
  while ((m = MEME_MARKER_GLOBAL_RE.exec(fullText)) !== null) {
    const caption = String(m[1] || "").trim();
    if (!caption) continue;
    matches.push({
      raw: m[0],
      caption,
      index: m.index,
      end: m.index + m[0].length,
    });
  }
  const strippedText = fullText.replace(MEME_MARKER_GLOBAL_RE, "").trim();
  return { fullText, strippedText, matches };
}

function matchMemeEntry(catalog, caption) {
  const pool = Array.isArray(catalog) && catalog.length ? catalog : BUILTIN_CATGIRL_MEMES;
  const clean = String(caption || "").trim();
  if (!clean) return pool[0];
  const low = clean.toLowerCase();
  for (const m of pool) {
    if (String(m.caption || "").toLowerCase().includes(low) || low.includes(String(m.caption || "").toLowerCase())) {
      return m;
    }
  }
  const tokens = low.split(/[\s,，/]+/).filter(Boolean);
  for (const tk of tokens) {
    const hit = pool.find((m) => `${m.keywords || ""} ${m.caption || ""}`.toLowerCase().includes(tk));
    if (hit) return hit;
  }
  return pool[0];
}

function buildHostMemeRuntimeSource() {
  return `function createHostMemeRuntime(initOpts) {
  const opts = initOpts && typeof initOpts === "object" ? initOpts : {};
  const owner = opts.owner || "agy-tools";
  const STYLE_ID = "agy-host-meme-style";
  const CARD_CLS = "agy-inline-meme-card";
  const RENDERED_ATTR = "data-agy-meme-rendered";
  const BUBBLE_SEL = '[data-markdown-root],[data-testid="planner-response-text"],[data-testid="agent-response"],.markdown-body,.prose';
  const SKIP_SEL = 'pre,code,kbd,samp,style,script,svg,math,textarea,input,select,[contenteditable="true"],a,button,.monaco-editor,.agy-sheet,.' + CARD_CLS;
  const BLOCK_TAGS = new Set(["ADDRESS","ARTICLE","ASIDE","BLOCKQUOTE","BR","DD","DETAILS","DIALOG","DIV","DL","DT","FIELDSET","FIGCAPTION","FIGURE","FOOTER","FORM","H1","H2","H3","H4","H5","H6","HEADER","HGROUP","HR","LI","MAIN","NAV","OL","P","PRE","SECTION","TABLE","TBODY","TD","TH","THEAD","TR","UL"]);
  const MARKER_RE = /\\[(?:表情|贴纸|meme)\\s*[:：]\\s*([^\\[\\]\\r\\n]{1,80})\\]/gi;
  const QUICK_RE = /\\[(?:表情|贴纸|meme)\\s*[:：]/i;
  const MEMES = ${JSON.stringify(BUILTIN_CATGIRL_MEMES)};

  let enabled = opts.enabled !== false;
  let mediaOrigin = String(opts.mediaOrigin || "").replace(/\\/+$/, "");
  let mediaToken = String(opts.mediaToken || "");
  let stopped = false;
  let observer = null;
  let sharedUnsub = null;
  let scanTimer = null;
  const activeGroups = new Set();
  const scannedBubbleLen = new WeakMap();

  function spriteUrl(spriteName) {
    if (!mediaOrigin) return "";
    const tok = encodeURIComponent(mediaToken);
    return mediaOrigin + "/hive-sprites/" + spriteName + "?token=" + tok;
  }

  function matchMeme(caption) {
    const clean = String(caption || "").trim().toLowerCase();
    for (const m of MEMES) {
      if (m.caption.toLowerCase().includes(clean) || clean.includes(m.caption.toLowerCase())) return m;
    }
    const tokens = clean.split(/[\\s,，/]+/).filter(Boolean);
    for (const tk of tokens) {
      const hit = MEMES.find((m) => (m.keywords + " " + m.caption).toLowerCase().includes(tk));
      if (hit) return hit;
    }
    return MEMES[0];
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = [
      "." + CARD_CLS + "{display:inline-flex;flex-direction:column;align-items:center;gap:4px;margin:6px 6px 6px 0;padding:6px;border-radius:14px;vertical-align:middle;background:rgba(139,92,246,0.1);border:1px solid rgba(167,139,250,0.3);box-shadow:0 8px 20px rgba(88,28,135,0.16);}",
      "." + CARD_CLS + " img{width:88px;height:88px;object-fit:contain;display:block;border-radius:8px;}",
      "." + CARD_CLS + " .agy-meme-cap{font-size:10.5px;font-weight:700;opacity:0.84;}",
    ].join("");
    (document.head || document.documentElement).appendChild(st);
  }

  function restoreCards() {
    for (const group of activeGroups) {
      for (const s of group.spawned) {
        if (s && s.parentNode) s.parentNode.removeChild(s);
      }
      for (const ent of group.entries) {
        if (ent.node && ent.node.isConnected && ent.node.nodeValue === ent.expected) {
          ent.node.nodeValue = ent.orig;
        }
        if (ent.node && ent.node.__agyMemeGroup === group) delete ent.node.__agyMemeGroup;
      }
    }
    activeGroups.clear();
    if (typeof document.querySelectorAll === "function") {
      document.querySelectorAll("[" + RENDERED_ATTR + '="1"]').forEach((el) => el.remove());
    }
  }

  function collectRuns(rootEl) {
    const runs = [];
    let curNodes = [];
    const flush = () => { if (curNodes.length) { runs.push({ nodes: curNodes }); curNodes = []; } };
    const walk = (n) => {
      for (const child of Array.from(n.childNodes || [])) {
        if (child.nodeType === 3) {
          if (child.__agyMemeSynthetic || child.__agyMemeGroup) { flush(); continue; }
          curNodes.push(child);
        } else if (child.nodeType === 1) {
          if (typeof child.matches === "function" && child.matches(SKIP_SEL)) { flush(); continue; }
          if (BLOCK_TAGS.has(child.tagName)) { flush(); walk(child); flush(); }
          else walk(child);
        }
      }
    };
    walk(rootEl);
    flush();
    return runs;
  }

  function createCard(rawMarker, caption) {
    const meme = matchMeme(caption);
    const card = document.createElement("span");
    card.className = CARD_CLS;
    card.setAttribute(RENDERED_ATTR, "1");
    card.setAttribute("data-agy-orig-meme", rawMarker);
    const src = spriteUrl(meme.sprite);
    if (src) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = meme.caption;
      card.appendChild(img);
    }
    const cap = document.createElement("span");
    cap.className = "agy-meme-cap";
    cap.textContent = meme.caption;
    card.appendChild(cap);
    return card;
  }

  function scanBubble(box) {
    if (!box || !box.isConnected) return;
    const rawTxt = box.textContent || "";
    if (!rawTxt) return;
    if (scannedBubbleLen.get(box) === rawTxt.length) return;
    scannedBubbleLen.set(box, rawTxt.length);
    if (rawTxt.indexOf("[") === -1 || !QUICK_RE.test(rawTxt)) return;
    for (const run of collectRuns(box)) {
      let fullText = "";
      const segs = [];
      for (const node of run.nodes) {
        const orig = node.nodeValue || "";
        segs.push({ node, orig, start: fullText.length, end: fullText.length + orig.length });
        fullText += orig;
      }
      MARKER_RE.lastIndex = 0;
      const matches = [];
      let m;
      while ((m = MARKER_RE.exec(fullText)) !== null) {
        matches.push({ raw: m[0], caption: String(m[1] || "").trim(), index: m.index, end: m.index + m[0].length });
      }
      if (!matches.length) continue;
      const group = { entries: [], spawned: [] };
      for (const seg of segs) {
        const parent = seg.node.parentNode;
        if (!parent) continue;
        let touched = false, pos = seg.start, pieces = [];
        for (const mt of matches) {
          if (mt.end <= seg.start) continue;
          if (mt.index >= seg.end) break;
          touched = true;
          if (mt.index > pos) pieces.push({ type: "text", val: seg.orig.slice(pos - seg.start, mt.index - seg.start) });
          if (mt.index >= seg.start && mt.index < seg.end) pieces.push({ type: "card", raw: mt.raw, caption: mt.caption });
          pos = Math.min(seg.end, mt.end);
        }
        if (!touched) continue;
        if (pos < seg.end) pieces.push({ type: "text", val: seg.orig.slice(pos - seg.start) });
        const headText = pieces.length && pieces[0].type === "text" ? pieces[0].val : "";
        const startIdx = pieces.length && pieces[0].type === "text" ? 1 : 0;
        seg.node.nodeValue = headText;
        seg.node.__agyMemeGroup = group;
        group.entries.push({ node: seg.node, orig: seg.orig, expected: headText });
        const anchorAfter = seg.node.nextSibling;
        for (let pi = startIdx; pi < pieces.length; pi++) {
          const pc = pieces[pi];
          const ins = pc.type === "card" ? createCard(pc.raw, pc.caption) : (pc.val ? document.createTextNode(pc.val) : null);
          if (!ins) continue;
          if (pc.type !== "card") ins.__agyMemeSynthetic = true;
          group.spawned.push(ins);
          parent.insertBefore(ins, anchorAfter);
        }
      }
      if (group.entries.length || group.spawned.length) activeGroups.add(group);
    }
  }

  function pruneDisconnectedGroups() {
    for (const grp of activeGroups) {
      const alive = grp.entries.some((e) => e.node?.isConnected) || grp.spawned.some((s) => s?.isConnected);
      if (!alive) activeGroups.delete(grp);
    }
  }

  function scanNow() {
    if (stopped || !enabled || !document.body) return;
    ensureStyle();
    pruneDisconnectedGroups();
    const boxes = document.querySelectorAll(BUBBLE_SEL);
    for (const box of boxes) scanBubble(box);
  }

  function startObserver() {
    if (sharedUnsub || observer || !document.body) return;
    const sched = () => {
      if (stopped || !enabled || scanTimer) return;
      scanTimer = setTimeout(() => { scanTimer = null; scanNow(); }, 200);
    };
    if (window.__agySharedObserverV1 && typeof window.__agySharedObserverV1.subscribe === "function") {
      sharedUnsub = window.__agySharedObserverV1.subscribe("host-meme:" + owner, sched);
      return;
    }
    if (typeof MutationObserver !== "function") return;
    observer = new MutationObserver(sched);
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function update(nextOpts) {
    if (stopped) return;
    if (nextOpts && typeof nextOpts === "object") {
      if ("enabled" in nextOpts) enabled = Boolean(nextOpts.enabled);
      if ("mediaOrigin" in nextOpts) mediaOrigin = String(nextOpts.mediaOrigin || "").replace(/\\/+$/, "");
      if ("mediaToken" in nextOpts) mediaToken = String(nextOpts.mediaToken || "");
    }
    if (!enabled) {
      restoreCards();
      return;
    }
    scanNow();
    startObserver();
  }

  function destroy() {
    stopped = true;
    if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
    if (sharedUnsub) { try { sharedUnsub(); } catch {} sharedUnsub = null; }
    if (observer) { try { observer.disconnect(); } catch {} observer = null; }
    restoreCards();
    document.getElementById(STYLE_ID)?.remove();
    if (window.__agyHostMemeV1?.owner === owner) {
      try { delete window.__agyHostMemeV1; } catch { window.__agyHostMemeV1 = undefined; }
    }
  }

  function status() {
    return { installed: !stopped && Boolean(enabled), owner, cardCount: activeGroups.size };
  }

  if (enabled) {
    scanNow();
    startObserver();
  }
  const api = { owner, update, destroy, status, scanNow };
  window.__agyHostMemeV1 = api;
  return api;
}`;
}

function buildHostMemeBootstrapScript(payload = {}) {
  const src = buildHostMemeRuntimeSource();
  const safePayload = {
    owner: payload.owner || "agy-tools",
    enabled: Boolean(payload.enabled),
    mediaOrigin: String(payload.mediaOrigin || ""),
    mediaToken: String(payload.mediaToken || ""),
  };
  return `(() => {
    const own = ${JSON.stringify(safePayload.owner)};
    if (window.__agyHostMemeV1 && window.__agyHostMemeV1.owner === own) {
      window.__agyHostMemeV1.update(${JSON.stringify(safePayload)});
      return window.__agyHostMemeV1.status();
    }
    try { window.__agyHostMemeV1?.destroy?.(); } catch {}
    ${src}
    return createHostMemeRuntime(${JSON.stringify(safePayload)}).status();
  })()`;
}

module.exports = {
  BUILTIN_CATGIRL_MEMES,
  parseMemeCaptionFromText,
  extractMemeMatchesFromSegments,
  matchMemeEntry,
  buildHostMemeRuntimeSource,
  buildHostMemeBootstrapScript,
};
