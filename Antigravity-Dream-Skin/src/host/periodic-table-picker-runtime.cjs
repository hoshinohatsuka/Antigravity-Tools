"use strict";

// 118 IUPAC elements encoded compactly as "Sym:Name:Mass" (z = index + 1)
const RAW_ELEMENTS = [
  "H:Hydrogen:1.008", "He:Helium:4.0026",
  "Li:Lithium:6.94", "Be:Beryllium:9.0122", "B:Boron:10.81", "C:Carbon:12.011",
  "N:Nitrogen:14.007", "O:Oxygen:15.999", "F:Fluorine:18.998", "Ne:Neon:20.180",
  "Na:Sodium:22.990", "Mg:Magnesium:24.305", "Al:Aluminium:26.982", "Si:Silicon:28.085",
  "P:Phosphorus:30.974", "S:Sulfur:32.06", "Cl:Chlorine:35.45", "Ar:Argon:39.948",
  "K:Potassium:39.098", "Ca:Calcium:40.078", "Sc:Scandium:44.956", "Ti:Titanium:47.867",
  "V:Vanadium:50.942", "Cr:Chromium:51.996", "Mn:Manganese:54.938", "Fe:Iron:55.845",
  "Co:Cobalt:58.933", "Ni:Nickel:58.693", "Cu:Copper:63.546", "Zn:Zinc:65.38",
  "Ga:Gallium:69.723", "Ge:Germanium:72.630", "As:Arsenic:74.922", "Se:Selenium:78.971",
  "Br:Bromine:79.904", "Kr:Krypton:83.798",
  "Rb:Rubidium:85.468", "Sr:Strontium:87.62", "Y:Yttrium:88.906", "Zr:Zirconium:91.224",
  "Nb:Niobium:92.906", "Mo:Molybdenum:95.95", "Tc:Technetium:98", "Ru:Ruthenium:101.07",
  "Rh:Rhodium:102.91", "Pd:Palladium:106.42", "Ag:Silver:107.87", "Cd:Cadmium:112.41",
  "In:Indium:114.82", "Sn:Tin:118.71", "Sb:Antimony:121.76", "Te:Tellurium:127.60",
  "I:Iodine:126.90", "Xe:Xenon:131.29",
  "Cs:Cesium:132.91", "Ba:Barium:137.33", "La:Lanthanum:138.91", "Ce:Cerium:140.12",
  "Pr:Praseodymium:140.91", "Nd:Neodymium:144.24", "Pm:Promethium:145", "Sm:Samarium:150.36",
  "Eu:Europium:151.96", "Gd:Gadolinium:157.25", "Tb:Terbium:158.93", "Dy:Dysprosium:162.50",
  "Ho:Holmium:164.93", "Er:Erbium:167.26", "Tm:Thulium:168.93", "Yb:Ytterbium:173.05",
  "Lu:Lutetium:174.97", "Hf:Hafnium:178.49", "Ta:Tantalum:180.95", "W:Tungsten:183.84",
  "Re:Rhenium:186.21", "Os:Osmium:190.23", "Ir:Iridium:192.22", "Pt:Platinum:195.08",
  "Au:Gold:196.97", "Hg:Mercury:200.59", "Tl:Thallium:204.38", "Pb:Lead:207.2",
  "Bi:Bismuth:208.98", "Po:Polonium:209", "At:Astatine:210", "Rn:Radon:222",
  "Fr:Francium:223", "Ra:Radium:226", "Ac:Actinium:227", "Th:Thorium:232.04",
  "Pa:Protactinium:231.04", "U:Uranium:238.03", "Np:Neptunium:237", "Pu:Plutonium:244",
  "Am:Americium:243", "Cm:Curium:247", "Bk:Berkelium:247", "Cf:Californium:251",
  "Es:Einsteinium:252", "Fm:Fermium:257", "Md:Mendelevium:258", "No:Nobelium:259",
  "Lr:Lawrencium:266", "Rf:Rutherfordium:267", "Db:Dubnium:268", "Sg:Seaborgium:269",
  "Bh:Bohrium:270", "Hs:Hassium:277", "Mt:Meitnerium:278", "Ds:Darmstadtium:281",
  "Rg:Roentgenium:282", "Cn:Copernicium:285", "Nh:Nihonium:286", "Fl:Flerovium:289",
  "Mc:Moscovium:290", "Lv:Livermorium:293", "Ts:Tennessine:294", "Og:Oganesson:294",
];

function computeGridPosition(z) {
  if (z === 1) return { r: 1, c: 1 };
  if (z === 2) return { r: 1, c: 18 };
  if (z >= 3 && z <= 10) return { r: 2, c: z <= 4 ? z - 2 : z + 8 };
  if (z >= 11 && z <= 18) return { r: 3, c: z <= 12 ? z - 10 : z };
  if (z >= 19 && z <= 36) return { r: 4, c: z - 18 };
  if (z >= 37 && z <= 54) return { r: 5, c: z - 36 };
  if (z === 55 || z === 56) return { r: 6, c: z - 54 };
  if (z >= 57 && z <= 71) return { r: 9, c: z - 54 };
  if (z >= 72 && z <= 86) return { r: 6, c: z - 68 };
  if (z === 87 || z === 88) return { r: 7, c: z - 86 };
  if (z >= 89 && z <= 103) return { r: 10, c: z - 86 };
  return { r: 7, c: z - 100 };
}

const PERIODIC_ELEMENTS = Object.freeze(
  RAW_ELEMENTS.map((entry, idx) => {
    const z = idx + 1;
    const [sym, name, mass] = entry.split(":");
    const pos = computeGridPosition(z);
    return Object.freeze({ z, sym, name, mass, r: pos.r, c: pos.c });
  })
);

const GEMINI_FEATURED_ELEMENTS = Object.freeze({
  1: Object.freeze({
    z: 1,
    sym: "H",
    displayName: "Hydrogen",
    badgeClass: "is-featured-h",
    desc: "Speed & lightweight flow · Instant everyday answers, quick drafts, and rapid iteration",
    cta: "Switch to Hydrogen",
    modelTokens: ["flash", "fast", "hydrogen", "2.5 flash", "3 flash", "lite"],
  }),
  6: Object.freeze({
    z: 6,
    sym: "C",
    displayName: "Carbon",
    badgeClass: "is-featured-c",
    desc: "Code & complex work · Multi-step builds, 3D design, dense knowledge work",
    cta: "Switch to Carbon",
    modelTokens: ["pro", "carbon", "sonnet", "opus", "high", "thinking"],
  }),
  10: Object.freeze({
    z: 10,
    sym: "Ne",
    displayName: "Neon",
    badgeClass: "is-featured-ne",
    desc: "Balanced reasoning · Versatile intelligence combining thoughtful quality with brisk latency",
    cta: "Switch to Neon",
    modelTokens: ["neon", "auto", "default", "pro", "3 pro", "balanced"],
  }),
  18: Object.freeze({
    z: 18,
    sym: "Ar",
    displayName: "Argon",
    badgeClass: "is-featured-ar",
    desc: "Deep analysis & research · Long-context architecture review and cross-file synthesis",
    cta: "Switch to Argon",
    modelTokens: ["ultra", "argon", "deep", "2.5 pro", "pro"],
  }),
  19: Object.freeze({
    z: 19,
    sym: "K",
    displayName: "Nano Banana",
    badgeClass: "is-featured-k",
    desc: "Every banana is packed with potassium (K). Except one.",
    cta: "Switch to Nano Banana",
    modelTokens: ["nano", "banana", "image", "flash"],
  }),
});

function matchElementToNativeModelRow(el, rowTexts) {
  const list = Array.isArray(rowTexts) ? rowTexts : [];
  if (!el || !list.length) return -1;
  const z = Number(el.z || 0);
  const feat = GEMINI_FEATURED_ELEMENTS[z] || null;
  const tokens = feat
    ? feat.modelTokens
    : (z % 3 === 1 ? ["flash", "fast"] : z % 3 === 2 ? ["pro", "thinking"] : ["auto", "sonnet", "pro"]);
  for (const tk of tokens) {
    const tLow = String(tk).toLowerCase();
    const hitIdx = list.findIndex((txt) => String(txt || "").toLowerCase().includes(tLow));
    if (hitIdx >= 0) return hitIdx;
  }
  return 0;
}

function buildHostPeriodicTablePickerRuntimeSource() {
  return `function installPeriodicTablePicker(cfgInput) {
  const HOST_GLOBAL = "__agyPeriodicTableV1";
  const STYLE_ID = "agy-periodic-style";
  const BACKDROP_ID = "agy-periodic-modal-backdrop";
  const MODAL_ID = "agy-periodic-modal";
  const TOAST_ID = "agy-periodic-toast";
  const HINT_BTN_ID = "agy-pt-hint-btn";
  const LONG_PRESS_MS = 1200;
  const CHARGE_DELAY_MS = 180;
  const MOVE_TOLERANCE_PX = 16;

  if (window[HOST_GLOBAL] && typeof window[HOST_GLOBAL].destroy === "function") {
    try { window[HOST_GLOBAL].destroy(); } catch {}
  }

  let cfg = {
    owner: String(cfgInput?.owner || "host"),
    enabled: Boolean(cfgInput?.enabled),
  };

  const ELEMENTS = ${JSON.stringify(PERIODIC_ELEMENTS)};
  const FEATURED = ${JSON.stringify(GEMINI_FEATURED_ELEMENTS)};

  let stopped = false;
  let modalOpen = false;
  let previewActive = false;
  let selectedZ = 6;
  let toastTimer = null;
  let pressState = null;
  let mouseButtonDown = false;
  let suppressClickUntil = 0;
  let pickPollTimer = null;
  let hintSyncTimer = null;

  function isLightMode() {
    const attr = String(document.documentElement?.getAttribute?.("data-agy-tools-theme") || "").toLowerCase();
    if (attr === "light") return true;
    if (attr === "dark") return false;
    return Boolean(document.documentElement?.classList?.contains?.("light"));
  }

  function ensureStyle() {
    let st = document.getElementById(STYLE_ID);
    if (!st) {
      st = document.createElement("style");
      st.id = STYLE_ID;
      st.setAttribute("data-agy-tools-ui", "1");
      (document.head || document.documentElement)?.appendChild?.(st);
    }
    st.textContent = [
      "[data-agy-pt-charging='1']{outline:2px solid #4c8bf5!important;outline-offset:2px!important;box-shadow:0 0 0 4px rgba(76,139,245,0.24)!important;transition:box-shadow 180ms ease!important;}",
      ".agy-pt-hint-btn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;margin-left:4px;padding:0;border-radius:999px;border:1px solid rgba(128,128,128,0.28);background:rgba(128,128,128,0.12);color:inherit;font-size:12px;line-height:1;cursor:pointer;vertical-align:middle;flex-shrink:0;opacity:0.85;transition:transform 120ms ease,background-color 140ms ease,opacity 140ms ease;}",
      ".agy-pt-hint-btn:hover{opacity:1;background:rgba(76,139,245,0.22);transform:scale(1.08);}",
      "#agy-periodic-modal-backdrop{position:fixed!important;inset:0!important;z-index:2147483640!important;display:flex!important;opacity:1!important;visibility:visible!important;pointer-events:auto!important;align-items:center;justify-content:center;padding:16px;background:rgba(12,14,20,0.48);backdrop-filter:blur(6px);font-family:'Google Sans',-apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei UI',sans-serif;}",
      "#agy-periodic-modal{width:min(916px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#ffffff;color:#1f1f1f;border-radius:24px;padding:22px 26px 22px;box-shadow:0 24px 68px rgba(0,0,0,0.28);border:1px solid rgba(0,0,0,0.08);box-sizing:border-box;user-select:none;}",
      "#agy-periodic-modal-backdrop[data-theme='dark'] #agy-periodic-modal{background:#1e1f20;color:#e3e3e3;border-color:rgba(255,255,255,0.12);box-shadow:0 24px 70px rgba(0,0,0,0.62);}",
      ".agy-pt-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;}",
      ".agy-pt-title{font-size:18px;font-weight:500;letter-spacing:-0.01em;}",
      ".agy-pt-close{width:32px;height:32px;border:0;border-radius:50%;background:transparent;color:inherit;font-size:20px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;opacity:0.75;}",
      ".agy-pt-close:hover{background:rgba(128,128,128,0.14);opacity:1;}",
      ".agy-pt-grid{display:grid;grid-template-columns:repeat(18,minmax(0,1fr));grid-template-rows:repeat(7,minmax(36px,44px)) 10px repeat(2,minmax(36px,44px));gap:4px;margin-bottom:18px;}",
      ".agy-pt-cell{border:0;padding:2px;margin:0;border-radius:8px;background:#f1f3f4;color:#202124;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;position:relative;transition:transform 120ms ease,box-shadow 140ms ease,background-color 140ms ease;font-family:inherit;min-width:0;}",
      "#agy-periodic-modal-backdrop[data-theme='dark'] .agy-pt-cell:not(.is-featured-h):not(.is-featured-c):not(.is-featured-ne):not(.is-featured-ar):not(.is-featured-k){background:#2b2c2e;color:#e3e3e3;}",
      ".agy-pt-cell:hover{transform:translateY(-1px) scale(1.05);background:#e4e7ea;z-index:2;}",
      "#agy-periodic-modal-backdrop[data-theme='dark'] .agy-pt-cell:not(.is-featured-h):not(.is-featured-c):not(.is-featured-ne):not(.is-featured-ar):not(.is-featured-k):hover{background:#3a3c3f;}",
      ".agy-pt-cell.is-selected{box-shadow:0 0 0 2px #4c8bf5!important;z-index:3;}",
      ".agy-pt-cell .agy-pt-num{font-size:9.5px;line-height:1.1;opacity:0.78;font-weight:500;}",
      ".agy-pt-cell .agy-pt-sym{font-size:12.5px;line-height:1.15;font-weight:600;letter-spacing:-0.01em;}",
      ".agy-pt-cell.is-featured-h{border-radius:50%;background:radial-gradient(circle at 38% 35%,#ffbe7b,#ff7f27);color:#ffffff;box-shadow:0 0 16px rgba(255,134,36,0.68);}",
      ".agy-pt-cell.is-featured-h .agy-pt-num,.agy-pt-cell.is-featured-ne .agy-pt-num,.agy-pt-cell.is-featured-ar .agy-pt-num{opacity:0.92;color:#ffffff;}",
      ".agy-pt-cell.is-featured-c{border-radius:10px;background:#95bcff;color:#0e274f;box-shadow:0 4px 14px rgba(100,152,255,0.34);}",
      ".agy-pt-cell.is-featured-c .agy-pt-num{color:#0e274f;opacity:0.86;}",
      ".agy-pt-cell.is-featured-ne{border-radius:50%;background:radial-gradient(circle at 38% 35%,#ff96cf,#ed44a2);color:#ffffff;box-shadow:0 0 18px rgba(242,78,168,0.66);}",
      ".agy-pt-cell.is-featured-ar{border-radius:50%;background:radial-gradient(circle at 38% 35%,#ffd2eb,#ff8bc6);color:#ffffff;box-shadow:0 0 16px rgba(255,150,206,0.58);}",
      ".agy-pt-cell.is-featured-k{border-radius:50%;background:radial-gradient(circle at 38% 35%,#fff0a6,#ffd652);color:#543d00;box-shadow:0 0 16px rgba(255,216,88,0.6);}",
      ".agy-pt-cell.is-featured-k .agy-pt-num{color:#543d00;opacity:0.82;}",
      ".agy-pt-banner{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 16px;border-radius:16px;background:linear-gradient(135deg,#e3effd,#dceafc);color:#17253d;}",
      "#agy-periodic-modal-backdrop[data-theme='dark'] .agy-pt-banner{background:linear-gradient(135deg,#1d2e44,#182639);color:#e6effb;border:1px solid rgba(147,197,253,0.18);}",
      ".agy-pt-banner-left{display:flex;align-items:center;gap:14px;min-width:0;flex:1;}",
      ".agy-pt-mini-card{width:52px;height:52px;flex:0 0 52px;border-radius:10px;border:1px solid rgba(30,64,120,0.28);background:#ffffff;color:#1f1f1f;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.15;}",
      "#agy-periodic-modal-backdrop[data-theme='dark'] .agy-pt-mini-card{background:#152030;color:#eef4ff;border-color:rgba(147,197,253,0.34);}",
      ".agy-pt-mini-z{font-size:10px;opacity:0.8;}",
      ".agy-pt-mini-sym{font-size:18px;font-weight:700;margin:1px 0;}",
      ".agy-pt-mini-mass{font-size:9px;opacity:0.75;}",
      ".agy-pt-info{min-width:0;}",
      ".agy-pt-info-title{font-size:16px;font-weight:600;margin-bottom:2px;}",
      ".agy-pt-info-desc{font-size:13px;opacity:0.84;line-height:1.35;}",
      ".agy-pt-cta{flex:0 0 auto;border:1px solid rgba(0,0,0,0.06);border-radius:999px;padding:10px 20px;background:#ffffff;color:#1f1f1f;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.06);transition:transform 100ms ease,background-color 140ms ease;}",
      ".agy-pt-cta:hover{background:#f7faff;transform:translateY(-1px);}",
      "#agy-periodic-modal-backdrop[data-theme='dark'] .agy-pt-cta{background:#d3e3fd;color:#0b1f3a;border-color:transparent;}",
      "#agy-periodic-modal-backdrop[data-theme='dark'] .agy-pt-cta:hover{background:#e4eeff;}",
      "#agy-periodic-toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:2147483645;padding:7px 14px;border-radius:999px;background:rgba(18,22,34,0.92);color:#eef4ff;font:600 12px/1.3 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-shadow:0 8px 24px rgba(0,0,0,0.32);pointer-events:none;}"
    ].join("");
  }

  function showToast(msg) {
    try {
      let el = document.getElementById(TOAST_ID);
      if (!el) {
        el = document.createElement("div");
        el.id = TOAST_ID;
        el.setAttribute("data-agy-tools-ui", "1");
        document.body?.appendChild?.(el);
      }
      el.textContent = String(msg || "");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        try { document.getElementById(TOAST_ID)?.remove?.(); } catch {}
      }, 2400);
    } catch {}
  }

  function emitHost(payload) {
    try {
      if (typeof window.__agyToolsSend === "function") {
        window.__agyToolsSend(JSON.stringify({ owner: cfg.owner, ...payload }));
      }
    } catch {}
  }

  function getElementByZ(z) {
    const num = Number(z);
    return ELEMENTS.find((e) => e.z === num) || ELEMENTS[5];
  }

  function describeElement(el) {
    const feat = FEATURED[el.z];
    if (feat) {
      return { title: feat.displayName, desc: feat.desc, cta: feat.cta };
    }
    return {
      title: el.name + " (" + el.sym + ")",
      desc: "Atomic #" + el.z + " · Mass " + el.mass + " — Maps smoothly to the best active Gemini model",
      cta: "Switch with " + el.name,
    };
  }

  function updateSelectionBanner(backdrop) {
    if (!backdrop) return;
    const el = getElementByZ(selectedZ);
    const meta = describeElement(el);
    const cells = backdrop.querySelectorAll(".agy-pt-cell");
    for (const c of cells) {
      const cz = Number(c.getAttribute("data-z"));
      c.classList?.toggle?.("is-selected", cz === el.z);
    }
    const zEl = backdrop.querySelector("#agy-pt-card-z");
    const symEl = backdrop.querySelector("#agy-pt-card-sym");
    const massEl = backdrop.querySelector("#agy-pt-card-mass");
    const titleEl = backdrop.querySelector("#agy-pt-info-title");
    const descEl = backdrop.querySelector("#agy-pt-info-desc");
    const ctaEl = backdrop.querySelector("#agy-pt-cta");
    if (zEl) zEl.textContent = String(el.z);
    if (symEl) symEl.textContent = el.sym;
    if (massEl) massEl.textContent = el.mass;
    if (titleEl) titleEl.textContent = meta.title;
    if (descEl) descEl.textContent = meta.desc;
    if (ctaEl) ctaEl.textContent = meta.cta;
  }

  const DIRECT_TRIGGER_SELECTOR = '[data-testid="model-selector-trigger"], [data-testid*="model-selector"], [data-testid*="model-picker" i], #agy-mr-trigger, button[aria-label*="model" i], button[aria-label*="模型" i], [role="combobox"][aria-label*="model" i], [role="combobox"][aria-label*="模型" i], [role="button"][aria-label*="model" i], [role="button"][aria-label*="模型" i]';
  const COMPOSER_TRIGGER_SELECTOR = '#antigravity\\\\.agentSidePanelInputBox, [data-testid="agent-input-box"], .surface-composer-card, .surface-composer, .composer-box';
  const EXPLICIT_MODEL_TEXT_RE = /\\b(Gemini|Claude|GPT|Sonnet|Opus|Haiku|Flash|Pro|Ultra|Lite|Nano|Banana|Neon|Carbon|Hydrogen|Argon|Krypton|Helium|Xenon|Orchestrator|o[134])\\b|闪电冲刺|总管编排喵|军师规划大猫|模型|モデル|모델/i;
  const MODEL_TRIGGER_TEXT_RE = /\\b(Gemini|Claude|GPT|Sonnet|Opus|Haiku|Flash|Pro|Ultra|Lite|Nano|Banana|Neon|Carbon|Hydrogen|Argon|Krypton|Helium|Xenon|Orchestrator|Fast|Thinking|Planning|Deep|Auto|o[134])\\b|闪电冲刺|总管编排喵|军师规划大猫|模型|モデル|모델|自动|自動|자동|极速|極速|高速|빠름/i;

  function resolveEventElement(ev) {
    let raw = null;
    try {
      if (ev && typeof ev.composedPath === "function") {
        const path = ev.composedPath();
        if (Array.isArray(path) && path.length > 0) raw = path[0];
      }
    } catch {}
    if (!raw) raw = ev?.target || null;
    if (!raw) return null;
    if (typeof raw.closest === "function") return raw;
    return raw.parentElement || null;
  }

  function isUiOwnedElement(el) {
    return Boolean(el && (el.id === HINT_BTN_ID || el.closest?.("#" + BACKDROP_ID) || el.closest?.("[data-agy-tools-ui]")));
  }

  function findNativeModelTrigger() {
    const directList = document.querySelectorAll?.(DIRECT_TRIGGER_SELECTOR) || [];
    for (const d of directList) {
      if (!isUiOwnedElement(d)) return d;
    }
    const comps = document.querySelectorAll?.(COMPOSER_TRIGGER_SELECTOR) || [];
    let composerFallback = null;
    for (const comp of comps) {
      const btns = comp?.querySelectorAll?.("button, [role='button'], [role='combobox']") || [];
      for (const b of btns) {
        if (isUiOwnedElement(b)) continue;
        const txt = String(b.textContent || b.getAttribute?.("aria-label") || "");
        if (EXPLICIT_MODEL_TEXT_RE.test(txt)) return b;
        if (!composerFallback && MODEL_TRIGGER_TEXT_RE.test(txt)) composerFallback = b;
      }
    }
    if (composerFallback) return composerFallback;
    const vh = Number(window.innerHeight || 720);
    const allBtns = document.querySelectorAll?.("button, [role='button'], [role='combobox']") || [];
    let genericFallback = null;
    for (const b of allBtns) {
      if (isUiOwnedElement(b)) continue;
      const txt = String(b.textContent || b.getAttribute?.("aria-label") || "");
      if (!MODEL_TRIGGER_TEXT_RE.test(txt)) continue;
      const r = b.getBoundingClientRect?.();
      if (!r || r.width <= 0 || r.height <= 0 || r.width > 380 || r.height > 64) continue;
      if (EXPLICIT_MODEL_TEXT_RE.test(txt) || b.getAttribute?.("role") === "combobox") return b;
      if (!genericFallback && r.top >= vh * 0.45) genericFallback = b;
    }
    return genericFallback;
  }

  function isTargetInsideModelTrigger(target) {
    const el = target && typeof target.closest === "function" ? target : (target?.parentElement || null);
    if (!el || typeof el.closest !== "function") return null;
    if (isUiOwnedElement(el)) return null;
    const direct = el.closest(DIRECT_TRIGGER_SELECTOR);
    if (direct && !isUiOwnedElement(direct)) return direct;
    const btn = el.closest("button, [role='button'], [role='combobox']");
    if (!btn || isUiOwnedElement(btn)) return null;
    const txt = String(btn.textContent || btn.getAttribute?.("aria-label") || "");
    if (!MODEL_TRIGGER_TEXT_RE.test(txt)) return null;
    const inComp = btn.closest(COMPOSER_TRIGGER_SELECTOR);
    if (inComp) return btn;
    if (btn.getAttribute?.("role") === "combobox" || EXPLICIT_MODEL_TEXT_RE.test(txt)) return btn;
    const vh = Number(window.innerHeight || 720);
    const r = btn.getBoundingClientRect?.();
    if (r && r.width > 0 && r.height > 0 && r.width <= 380 && r.height <= 64 && r.top >= vh * 0.45) {
      return btn;
    }
    return null;
  }

  function matchBestRowIndex(el, rows) {
    const feat = FEATURED[el.z];
    const tokens = feat
      ? feat.modelTokens
      : (el.z % 3 === 1 ? ["flash", "fast"] : el.z % 3 === 2 ? ["pro", "thinking"] : ["auto", "sonnet", "pro"]);
    const texts = rows.map((r) => String(r.textContent || "").toLowerCase());
    for (const tk of tokens) {
      const hit = texts.findIndex((t) => t.includes(tk));
      if (hit >= 0) return hit;
    }
    return rows.length > 0 ? 0 : -1;
  }

  function applyElementSelection(el) {
    const feat = FEATURED[el.z];
    const displayLabel = feat ? feat.displayName : el.name;
    closeModal();
    const trigger = findNativeModelTrigger();
    let matchedLabel = "";
    const pickMenuRow = () => {
      const rows = [
        ...(document.querySelectorAll?.('[data-testid="model-selector-item"], [role="menuitem"], [role="option"]') || []),
      ].filter((r) => r && !r.closest?.("#" + BACKDROP_ID));
      if (!rows.length) return false;
      const idx = matchBestRowIndex(el, rows);
      const chosen = rows[idx >= 0 ? idx : 0];
      if (!chosen) return false;
      matchedLabel = String(chosen.textContent || "").trim();
      chosen.click?.();
      return true;
    };
    clearTimeout(pickPollTimer);
    pickPollTimer = null;
    if (!pickMenuRow() && trigger) {
      suppressClickUntil = 0;
      try {
        if (typeof PointerEvent === "function") {
          trigger.dispatchEvent?.(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, buttons: 1, pointerType: "mouse", isPrimary: true }));
        }
      } catch {}
      try {
        if (typeof MouseEvent === "function") {
          trigger.dispatchEvent?.(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, buttons: 1 }));
        }
      } catch {}
      const finishSwitch = (picked) => {
        showToast(picked ? "✦ 已切换至 " + (matchedLabel || displayLabel) : "✦ 已选 " + displayLabel + " (" + el.z + " " + el.sym + ")");
        emitHost({
          type: "periodic-model-switched",
          z: el.z,
          symbol: el.sym,
          name: displayLabel,
          matchedLabel,
        });
      };
      if (pickMenuRow()) {
        finishSwitch(true);
        return;
      }
      if (trigger.getAttribute?.("aria-expanded") !== "true" && typeof trigger.click === "function") {
        trigger.click();
      }
      let attempts = 0;
      const pollMenu = () => {
        if (stopped) return;
        attempts += 1;
        if (pickMenuRow()) {
          pickPollTimer = null;
          finishSwitch(true);
          return;
        }
        if (attempts >= 10) {
          pickPollTimer = null;
          finishSwitch(false);
          return;
        }
        pickPollTimer = setTimeout(pollMenu, 40);
      };
      pickPollTimer = setTimeout(pollMenu, 40);
      return;
    }
    emitHost({
      type: "periodic-model-switched",
      z: el.z,
      symbol: el.sym,
      name: displayLabel,
      matchedLabel,
    });
    showToast("✦ 已切换至 " + (matchedLabel || displayLabel));
  }

  function openModal(initialZ, opts = {}) {
    if (stopped) return;
    ensureStyle();
    previewActive = Boolean(opts && opts.preview);
    if (Number.isFinite(Number(initialZ))) {
      selectedZ = Math.max(1, Math.min(118, Math.round(Number(initialZ))));
    } else {
      selectedZ = 6;
    }
    let backdrop = document.getElementById(BACKDROP_ID);
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = BACKDROP_ID;
      backdrop.setAttribute("data-agy-tools-ui", "1");
      backdrop.addEventListener?.("click", (ev) => {
        if (ev.target === backdrop) closeModal();
      });

      const modal = document.createElement("div");
      modal.id = MODAL_ID;
      modal.setAttribute("data-agy-tools-ui", "1");
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-label", "The Periodic Table of Gemini");

      const header = document.createElement("div");
      header.className = "agy-pt-header";
      const title = document.createElement("div");
      title.className = "agy-pt-title";
      title.textContent = "The Periodic Table of Gemini";
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.id = "agy-pt-close-btn";
      closeBtn.className = "agy-pt-close";
      closeBtn.setAttribute("aria-label", "Close");
      closeBtn.textContent = "×";
      closeBtn.addEventListener?.("click", closeModal);
      header.append(title, closeBtn);

      const grid = document.createElement("div");
      grid.className = "agy-pt-grid";
      for (const el of ELEMENTS) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "agy-pt-cell" + (FEATURED[el.z] ? " " + FEATURED[el.z].badgeClass : "");
        cell.setAttribute("data-z", String(el.z));
        cell.setAttribute("data-sym", el.sym);
        cell.setAttribute("aria-label", el.name + " (" + el.sym + ")");
        cell.style.gridRow = String(el.r);
        cell.style.gridColumn = String(el.c);

        const numSpan = document.createElement("span");
        numSpan.className = "agy-pt-num";
        numSpan.textContent = String(el.z);
        const symSpan = document.createElement("span");
        symSpan.className = "agy-pt-sym";
        symSpan.textContent = el.sym;
        cell.append(numSpan, symSpan);

        cell.addEventListener?.("click", () => {
          selectedZ = el.z;
          updateSelectionBanner(backdrop);
        });
        grid.appendChild(cell);
      }

      const banner = document.createElement("div");
      banner.className = "agy-pt-banner";
      banner.id = "agy-pt-banner";

      const left = document.createElement("div");
      left.className = "agy-pt-banner-left";
      const mini = document.createElement("div");
      mini.className = "agy-pt-mini-card";
      const miniZ = document.createElement("span");
      miniZ.id = "agy-pt-card-z";
      miniZ.className = "agy-pt-mini-z";
      const miniSym = document.createElement("span");
      miniSym.id = "agy-pt-card-sym";
      miniSym.className = "agy-pt-mini-sym";
      const miniMass = document.createElement("span");
      miniMass.id = "agy-pt-card-mass";
      miniMass.className = "agy-pt-mini-mass";
      mini.append(miniZ, miniSym, miniMass);

      const info = document.createElement("div");
      info.className = "agy-pt-info";
      const infoTitle = document.createElement("div");
      infoTitle.id = "agy-pt-info-title";
      infoTitle.className = "agy-pt-info-title";
      const infoDesc = document.createElement("div");
      infoDesc.id = "agy-pt-info-desc";
      infoDesc.className = "agy-pt-info-desc";
      info.append(infoTitle, infoDesc);
      left.append(mini, info);

      const cta = document.createElement("button");
      cta.type = "button";
      cta.id = "agy-pt-cta";
      cta.className = "agy-pt-cta";
      cta.addEventListener?.("click", () => {
        applyElementSelection(getElementByZ(selectedZ));
      });

      banner.append(left, cta);
      modal.append(header, grid, banner);
      backdrop.appendChild(modal);
      (document.body || document.documentElement)?.appendChild?.(backdrop);
    }

    backdrop.setAttribute("data-theme", isLightMode() ? "light" : "dark");
    modalOpen = true;
    updateSelectionBanner(backdrop);
    try {
      window.dispatchEvent?.(new CustomEvent("agy-periodic-modal-state", { detail: { open: true } }));
    } catch {}
  }

  function closeModal() {
    modalOpen = false;
    previewActive = false;
    try { document.getElementById(BACKDROP_ID)?.remove?.(); } catch {}
    try {
      window.dispatchEvent?.(new CustomEvent("agy-periodic-modal-state", { detail: { open: false } }));
    } catch {}
  }

  function clearPressState() {
    if (!pressState) return;
    clearTimeout(pressState.chargeTimer);
    clearTimeout(pressState.holdTimer);
    try { pressState.trigger?.removeAttribute?.("data-agy-pt-charging"); } catch {}
    pressState = null;
  }

  function dismissNativeModelMenu() {
    try {
      const openMenu = document.querySelector?.('[role="menu"], [role="listbox"], [data-radix-popper-content-wrapper], [data-base-ui-portal]');
      if (openMenu && typeof KeyboardEvent === "function") {
        const target = document.activeElement && typeof document.activeElement.dispatchEvent === "function" ? document.activeElement : document;
        target.dispatchEvent?.(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
      }
    } catch {}
  }

  function removeHintButton() {
    try { document.getElementById(HINT_BTN_ID)?.remove?.(); } catch {}
  }

  function syncHintButton() {
    if (stopped || !cfg.enabled) {
      removeHintButton();
      return;
    }
    const trigger = findNativeModelTrigger();
    const parent = trigger ? (trigger.parentNode || trigger.parentElement) : null;
    if (!trigger || !parent) {
      removeHintButton();
      return;
    }
    let btn = document.getElementById(HINT_BTN_ID);
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = HINT_BTN_ID;
      btn.setAttribute("data-agy-pt-hint", "1");
      btn.setAttribute("data-agy-tools-ui", "1");
      btn.className = "agy-pt-hint-btn";
      btn.title = "元素周期表模型选择器 (Ctrl+Alt+M)";
      btn.setAttribute("aria-label", "元素周期表模型选择器");
      btn.textContent = "🧪";
      btn.addEventListener?.("click", (ev) => {
        ev.preventDefault?.();
        ev.stopPropagation?.();
        if (modalOpen) closeModal();
        else openModal(6);
      });
    }
    const curParent = btn.parentNode || btn.parentElement;
    if (curParent !== parent) {
      if (typeof trigger.after === "function") {
        trigger.after(btn);
      } else if (typeof parent.insertBefore === "function") {
        parent.insertBefore(btn, trigger.nextSibling || null);
      }
    }
  }

  function beginPressOnTrigger(trigger, ev) {
    clearPressState();
    const startX = Number(ev?.clientX || 0);
    const startY = Number(ev?.clientY || 0);
    const state = {
      trigger,
      startX,
      startY,
      startedAt: Date.now(),
      triggered: false,
      chargeTimer: null,
      holdTimer: null,
    };
    state.chargeTimer = setTimeout(() => {
      if (stopped || pressState !== state) return;
      try { trigger.setAttribute?.("data-agy-pt-charging", "1"); } catch {}
    }, CHARGE_DELAY_MS);
    state.holdTimer = setTimeout(() => {
      if (stopped || pressState !== state) return;
      state.triggered = true;
      suppressClickUntil = Date.now() + 1200;
      clearPressState();
      dismissNativeModelMenu();
      openModal(6);
    }, LONG_PRESS_MS);
    pressState = state;
  }

  function onPointerDown(ev) {
    if (stopped || !cfg.enabled) return;
    if (ev && ev.button !== undefined && ev.button !== 0) return;
    const trigger = isTargetInsideModelTrigger(resolveEventElement(ev));
    if (!trigger) return;
    mouseButtonDown = true;
    beginPressOnTrigger(trigger, ev);
  }

  function onMouseDown(ev) {
    if (stopped || !cfg.enabled) return;
    if (ev && ev.button !== undefined && ev.button !== 0) return;
    const trigger = isTargetInsideModelTrigger(resolveEventElement(ev));
    if (!trigger) return;
    mouseButtonDown = true;
    if (!pressState) {
      beginPressOnTrigger(trigger, ev);
    }
  }

  function onPointerMove(ev) {
    if (!pressState) return;
    if (pressState.sawPointerCancel && typeof ev?.buttons === "number" && (ev.buttons & 1) === 0) {
      mouseButtonDown = false;
      clearPressState();
      return;
    }
    const dx = Number(ev?.clientX || 0) - pressState.startX;
    const dy = Number(ev?.clientY || 0) - pressState.startY;
    if (Math.hypot(dx, dy) > MOVE_TOLERANCE_PX) {
      clearPressState();
    }
  }

  function onMouseMove(ev) {
    onPointerMove(ev);
  }

  function onPointerEnd() {
    mouseButtonDown = false;
    if (pressState && !pressState.triggered) {
      clearPressState();
    }
  }

  function onPointerCancel(ev) {
    // Radix/BaseUI dropdown opening can emit synthetic pointercancel while physical left button remains held.
    if (pressState && !pressState.triggered && (mouseButtonDown || ((Number(ev?.buttons || 0) & 1) === 1))) {
      pressState.sawPointerCancel = true;
      return;
    }
    mouseButtonDown = false;
    if (pressState && !pressState.triggered) {
      clearPressState();
    }
  }

  function onWindowBlur() {
    mouseButtonDown = false;
    clearPressState();
  }

  function onCaptureClick(ev) {
    if (!suppressClickUntil) return;
    if (Date.now() <= suppressClickUntil && isTargetInsideModelTrigger(resolveEventElement(ev))) {
      suppressClickUntil = 0;
      ev.preventDefault?.();
      ev.stopPropagation?.();
      ev.stopImmediatePropagation?.();
    } else if (Date.now() > suppressClickUntil) {
      suppressClickUntil = 0;
    }
  }

  function onKeyDown(ev) {
    if (modalOpen && ev?.key === "Escape") {
      ev.preventDefault?.();
      closeModal();
      return;
    }
    const keyM = ev?.code === "KeyM" || String(ev?.key || "").toLowerCase() === "m";
    const ctrlAltM = Boolean(ev?.ctrlKey && ev?.altKey && !ev?.metaKey && !ev?.shiftKey);
    const altShiftM = Boolean(ev?.altKey && ev?.shiftKey && !ev?.ctrlKey && !ev?.metaKey);
    if (cfg.enabled && keyM && (ctrlAltM || altShiftM)) {
      ev.preventDefault?.();
      if (modalOpen) closeModal();
      else openModal(6);
    }
  }

  document.addEventListener?.("pointerdown", onPointerDown, true);
  document.addEventListener?.("mousedown", onMouseDown, true);
  document.addEventListener?.("pointermove", onPointerMove, true);
  document.addEventListener?.("mousemove", onMouseMove, true);
  document.addEventListener?.("pointerup", onPointerEnd, true);
  document.addEventListener?.("mouseup", onPointerEnd, true);
  document.addEventListener?.("pointercancel", onPointerCancel, true);
  window.addEventListener?.("blur", onWindowBlur);
  document.addEventListener?.("click", onCaptureClick, true);
  document.addEventListener?.("keydown", onKeyDown, true);

  function selectElement(z) {
    const el = getElementByZ(z);
    selectedZ = el.z;
    const backdrop = document.getElementById(BACKDROP_ID);
    if (backdrop) updateSelectionBanner(backdrop);
    return el;
  }

  function update(nextCfg) {
    if (stopped) return;
    if (nextCfg && typeof nextCfg === "object") {
      cfg = { ...cfg, ...nextCfg };
    }
    ensureStyle();
    syncHintButton();
    if (!cfg.enabled && modalOpen && !previewActive) closeModal();
    const bd = document.getElementById(BACKDROP_ID);
    if (bd) bd.setAttribute("data-theme", isLightMode() ? "light" : "dark");
  }

  function status() {
    return {
      installed: !stopped,
      owner: cfg.owner,
      enabled: Boolean(cfg.enabled),
      open: modalOpen && Boolean(document.getElementById(BACKDROP_ID)),
      preview: Boolean(modalOpen && previewActive),
      hintMounted: Boolean(document.getElementById(HINT_BTN_ID)),
      selectedZ,
      elementCount: ELEMENTS.length,
    };
  }

  function destroy() {
    stopped = true;
    mouseButtonDown = false;
    clearPressState();
    clearTimeout(toastTimer);
    clearTimeout(pickPollTimer);
    pickPollTimer = null;
    clearInterval(hintSyncTimer);
    hintSyncTimer = null;
    closeModal();
    removeHintButton();
    document.removeEventListener?.("pointerdown", onPointerDown, true);
    document.removeEventListener?.("mousedown", onMouseDown, true);
    document.removeEventListener?.("pointermove", onPointerMove, true);
    document.removeEventListener?.("mousemove", onMouseMove, true);
    document.removeEventListener?.("pointerup", onPointerEnd, true);
    document.removeEventListener?.("mouseup", onPointerEnd, true);
    document.removeEventListener?.("pointercancel", onPointerCancel, true);
    window.removeEventListener?.("blur", onWindowBlur);
    document.removeEventListener?.("click", onCaptureClick, true);
    document.removeEventListener?.("keydown", onKeyDown, true);
    try { document.getElementById(TOAST_ID)?.remove?.(); } catch {}
    try { document.getElementById(STYLE_ID)?.remove?.(); } catch {}
    if (window[HOST_GLOBAL]?.owner === cfg.owner) {
      try { delete window[HOST_GLOBAL]; } catch { window[HOST_GLOBAL] = undefined; }
    }
  }

  ensureStyle();
  syncHintButton();
  hintSyncTimer = setInterval(syncHintButton, 1500);
  hintSyncTimer?.unref?.();
  const api = {
    owner: cfg.owner,
    status,
    update,
    open: openModal,
    close: closeModal,
    selectElement,
    destroy,
  };
  window[HOST_GLOBAL] = api;
  return status();
}`;
}

function buildHostPeriodicTablePickerBootstrapScript(cfg = {}) {
  return `(()=>{const fn=${buildHostPeriodicTablePickerRuntimeSource()};const st=fn(${JSON.stringify(cfg)});return st;})()`;
}

module.exports = {
  PERIODIC_ELEMENTS,
  GEMINI_FEATURED_ELEMENTS,
  matchElementToNativeModelRow,
  buildHostPeriodicTablePickerRuntimeSource,
  buildHostPeriodicTablePickerBootstrapScript,
};
