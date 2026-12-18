// Ported in part from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Dream-Skin/src/domain/host-controller.cjs) under MIT License.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { discover, discoverAll, Cdp } = require("../../../shared/host.cjs");

function defaultDevToolsDir() {
  if (process.platform === "darwin") return path.join(os.homedir(), "Library/Application Support/Antigravity");
  if (process.platform === "win32") return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData/Roaming"), "Antigravity");
  return path.join(os.homedir(), ".config/Antigravity");
}
const { installTheme } = require("../host/theme.cjs");
const { buildHostCompanionBootstrapScript } = require("../host/companion-runtime.cjs");
const { buildHostModelReasoningBootstrapScript } = require("../host/model-reasoning-runtime.cjs");
const { buildHostWidgetRenderersBootstrapScript } = require("../host/widget-renderers.cjs");
const { buildHostTelemetryDeckBootstrapScript } = require("../host/telemetry-deck-runtime.cjs");
const { buildHostPrivacyShowcaseBootstrapScript } = require("../host/privacy-showcase.cjs");
const { buildHostLightCrystalBootstrapScript } = require("../host/light-crystal-labs.cjs");
const { buildHostStartupBootstrapScript } = require("../host/startup-runtime.cjs");
const { buildHostHorizonOrbBootstrapScript } = require("../host/horizon-orb-runtime.cjs");
const { buildHostMemeBootstrapScript } = require("../host/host-meme-runtime.cjs");
const { buildHostProWorkbenchBootstrapScript, buildHostProWorkbenchUpdateScript } = require("../host/pro-workbench-runtime.cjs");
const { buildHostPeriodicTablePickerBootstrapScript } = require("../host/periodic-table-picker-runtime.cjs");
const { buildHostFileLinksBootstrapScript } = require("../host/file-links.cjs");
const { buildHostReplyStickersBootstrapScript } = require("../host/reply-stickers.cjs");
const { buildHostLinuxPetsBootstrapScript } = require("../host/linux-host-pets-runtime.cjs");
const { buildCommunityThemesBootstrapScript } = require("../host/community-kit/community-themes-runtime.cjs");
const { buildCommunityFxBootstrapScript } = require("../host/community-kit/community-fx-runtime.cjs");
const { buildCommunityDialBootstrapScript } = require("../host/community-kit/community-dial-runtime.cjs");
const { buildCommunityMuseClawdBootstrapScript } = require("../host/community-kit/community-muse-clawd-runtime.cjs");
const { buildCommunityPulseWidgetBootstrapScript } = require("../host/community-kit/community-pulse-widget-runtime.cjs");
const { buildCommunityCodexQuoteBootstrapScript } = require("../host/community-kit/community-codex-quote-runtime.cjs");
const { buildCommunityModelPickerBootstrapScript } = require("../host/community-kit/community-model-picker-runtime.cjs");
const { buildHostHakimiThemeBootstrapScript } = require("../host/hakimi-theme/hakimi-theme-css.cjs");
const { buildHostHakimiMonolithBootstrapScript } = require("../host/hakimi-theme/hakimi-sidebar-monolith-runtime.cjs");
const { buildHostHakimiRailCatBootstrapScript } = require("../host/hakimi-theme/hakimi-composer-rail-runtime.cjs");
const { buildSharedObserverBootstrapSnippet } = require("../host/shared-dom-observer.cjs");
const { FORK_STRATEGIES, extractForkContext, buildForkSeedV2, createGitWorktreeForFork, buildEnhancedCompactPlan } = require("../../../shared/conversation-tools.cjs");
const { MAX_FALLBACK_BLOB_BYTES } = require("./theme-loader.cjs");

let cachedCommunityAssets = null;
function loadCommunityKitAssets() {
  if (cachedCommunityAssets) return cachedCommunityAssets;
  const dir = path.resolve(__dirname, "../../assets/community-kit");
  let themeCss = "";
  let themeCssHash = "";
  let scenesMap = {};
  try {
    const cssPath = path.join(dir, "community-theme.css");
    if (fs.existsSync(cssPath)) {
      themeCss = fs.readFileSync(cssPath, "utf8");
      themeCssHash = crypto.createHash("sha256").update(themeCss).digest("hex").slice(0, 16);
    }
  } catch {}
  try {
    const scPath = path.join(dir, "art-scenes.json");
    if (fs.existsSync(scPath)) {
      scenesMap = JSON.parse(fs.readFileSync(scPath, "utf8"));
    }
  } catch {}
  cachedCommunityAssets = { themeCss, themeCssHash, scenesMap };
  return cachedCommunityAssets;
}

function hasActiveCommunityKit(settings) {
  return Boolean(
    (settings?.communityThemeId && settings.communityThemeId !== "off") ||
    settings?.communityThemeFxEnabled ||
    settings?.communityDialEnabled ||
    settings?.communityMuseEnabled ||
    settings?.communityClawdEnabled ||
    settings?.communityCodexQuoteEnabled ||
    settings?.communityModelPickerEnabled ||
    settings?.communityPulseRingEnabled ||
    settings?.communityPulseDrawerEnabled
  );
}

function hasActiveHakimiTheme(settings) {
  return Boolean(
    (settings?.hakimiThemePreset && settings.hakimiThemePreset !== "off") ||
    settings?.hakimiVeilEnabled ||
    settings?.hakimiMonolithEnabled ||
    settings?.hakimiSnowfallEnabled ||
    settings?.hakimiRailCatEnabled
  );
}

const COMPANION_ACTIVE_SLOTS = ["composer-dock", "inline-cat", "corner-watermark", "home-stage", "ask-stage", "voice-pack"];
const EPOCH3_ACTIVE_SLOTS = ["model-selector", "reasoning-control", "turn-navigator", "thinking-card", "home-emblem", "chrome-controls", "telemetry-deck", "startup-stage"];
function hasActiveCompanionSlot(settings) {
  const slots = settings?.widgetSlots;
  if (!slots || typeof slots !== "object") return false;
  return COMPANION_ACTIVE_SLOTS.some((slot) => slots[slot] && slots[slot] !== "native");
}
function hasActiveEpoch3Slot(settings) {
  const slots = settings?.widgetSlots;
  if (slots && typeof slots === "object" && EPOCH3_ACTIVE_SLOTS.some((slot) => slots[slot] && slots[slot] !== "native")) {
    return true;
  }
  return Boolean(
    settings?.hivePrivacyMode ||
    (settings?.hiveLightCrystalMode && settings.hiveLightCrystalMode !== "off") ||
    settings?.hiveStartupEnabled ||
    settings?.hiveMemeEnabled ||
    settings?.horizonOrbEnabled ||
    settings?.proStatuslineEnabled ||
    settings?.commandPaletteEnabled ||
    settings?.periodicTableModelPickerEnabled
  );
}

class HostController {
  constructor(loader, onStatus, options = {}) {
    this.owner = require("node:crypto").randomUUID();
    this.loader = loader;
    this.onStatus = onStatus;
    this.discover = options.discover || discover;
    this.disableExtraWindows = Boolean(options.disableExtraWindows);
    this.discoverAll = this.disableExtraWindows ? null : (options.discoverAll || (!options.discover ? discoverAll : null));
    this.createClient = options.createClient || ((url, clientOpts) => new Cdp(url, clientOpts));
    this.hint = options.hint || (() => null);
    this.onRotate = this.disableExtraWindows ? null : (options.onRotate || null);
    this.onHostAction = options.onHostAction || null;
    this.fileAction = options.fileAction || null;
    this.optionsFileAction = Boolean(options.fileAction);
    this.optionsGetFileActions = typeof options.getFileActions === "function" ? options.getFileActions : null;
    this.extraControllers = new Map();
    this.syncingExtraPromise = null;
    this.primaryTargetUrl = null;
    this.getPromptCards = typeof options.getPromptCards === "function" ? options.getPromptCards : () => [];
    this.getForkTreeSummaryNodes = typeof options.getForkTreeSummaryNodes === "function" ? options.getForkTreeSummaryNodes : () => [];
    this.getProWorkbenchContext = typeof options.getProWorkbenchContext === "function" ? options.getProWorkbenchContext : () => ({});
    this.getCyberLabs = typeof options.getCyberLabs === "function" ? options.getCyberLabs : () => null;
    this.getHiveActivity = typeof options.getHiveActivity === "function" ? options.getHiveActivity : () => null;
    this.getByokPublicState = typeof options.getByokPublicState === "function" ? options.getByokPublicState : () => ({ hasKey: false });
    this.getLinuxHostPets = typeof options.getLinuxHostPets === "function" ? options.getLinuxHostPets : null;
    this.mediaServer = options.mediaServer || null;
    this.rotationTickScaleMs = options.rotationTickScaleMs || 60000;
    this.client = null;
    this.watchDir = !options.discover && !options.createClient ? (options.watchDir || defaultDevToolsDir()) : null;
    this.watcher = null;
    this.watchDebounce = null;
    this.settings = { enabled: false };
    this.status = { connected: false, applied: false, message: "等待连接 Antigravity", domDockActive: false, domDockRect: null };
    this.signature = null;
    this.companionSignature = null;
    this.epoch3Signature = null;
    this.linuxPetsSignature = null;
    this.communityKitState = null;
    this.hakimiThemeState = null;
    this.appliedFileLinksExt = false;
    this.lastPwCtxSig = null;
    this.lastActivitySig = null;
    this.appliedWallpaperKey = null;
    this.appliedTranslationKey = null;
    this.appliedCssThemesKey = null;
    this.appliedPromptSig = null;
    this.appliedReplyStickersOrigin = null;
    this.bindingRegistered = false;
    this.rotationTimer = null;
    this.rotationConfigKey = null;
    this.lastVideoEndedSeq = 0;
    this.chunkedMediaKeys = new Set();
    this.pushedFontKeys = new Set();
    this.revision = 0;
  }

  ensureWatcher() {
    if (this.watcher || !this.watchDir || this.stopping) return;
    try {
      if (!fs.existsSync(this.watchDir)) return;
      this.watcher = fs.watch(this.watchDir, { persistent: false }, (_event, filename) => {
        if (this.stopping || this.status.applied) return;
        if (filename && filename !== "DevToolsActivePort") return;
        clearTimeout(this.watchDebounce);
        this.watchDebounce = setTimeout(() => {
          this.watchDebounce = null;
          if (!this.stopping && !this.status.applied) void this.tick();
        }, 20);
        this.watchDebounce.unref?.();
      });
      this.watcher.on("error", () => {
        try { this.watcher?.close(); } catch {}
        this.watcher = null;
      });
      this.watcher.unref?.();
    } catch {}
  }

  handleCdpEvent(method, params) {
    if (method !== "Runtime.bindingCalled" || !params || params.name !== "__agyToolsSend") return;
    if (typeof params.payload !== "string" || params.payload.length > 4 * 1024 * 1024) return;
    try {
      const msg = JSON.parse(params.payload);
      if (!msg || typeof msg !== "object" || msg.owner !== this.owner || typeof msg.type !== "string") return;
      if (msg.type === "file-preview-action") {
        this.handleFilePreviewAction(msg);
        return;
      }
      this.onHostAction?.(msg);
    } catch {}
  }

  getFileActions() {
    if (this.optionsGetFileActions) return this.optionsGetFileActions();
    if (this.fileAction) return this.fileAction;
    try {
      const { createFileActions } = require("../main/file-preview.cjs");
      this.fileAction = createFileActions();
    } catch {
      this.fileAction = null;
    }
    return this.fileAction;
  }

  handleFilePreviewAction(msg) {
    const action = typeof msg?.action === "string" ? msg.action : "";
    const isExtAction = action === "open" || action === "open-with" || action === "resolve-artifact";
    const isCoreAction = action === "preview" || action === "reveal";
    if (!isExtAction && !isCoreAction) return;
    if (isCoreAction && this.settings.filePreviewEnabled === false) return;
    if (isExtAction && !this.settings?.communityFileOpenExtEnabled) return;
    const uri = typeof msg?.uri === "string" ? msg.uri : "";
    if (!isExtAction && !uri) return;
    const handler = this.getFileActions();
    if (handler && typeof handler.handle === "function") {
      Promise.resolve(handler.handle({
        action,
        uri,
        title: typeof msg?.title === "string" ? msg.title : "",
        convId: typeof msg?.convId === "string" ? msg.convId : "",
      })).then((res) => {
        if (action === "resolve-artifact" && typeof msg?.requestId === "string" && this.client && !this.client.closed) {
          this.client.evaluate(
            `window.__agyFileResolveCallback?.(${JSON.stringify(msg.requestId)},${JSON.stringify(res)})`
          ).catch(() => {});
        }
      }).catch(() => {});
    }
  }

  async syncHostFileLinks(current, settings) {
    if (!this.client || this.client.closed) return;
    const wantFl = settings?.filePreviewEnabled !== false;
    const wantExt = Boolean(settings?.communityFileOpenExtEnabled);
    const curOwner = current?.fl || null;
    if (wantFl && curOwner === this.owner && Boolean(this.appliedFileLinksExt) === wantExt) return;
    if (!wantFl && !curOwner) return;
    if (!wantFl && curOwner !== this.owner) return;
    await this.client.evaluate(
      buildHostFileLinksBootstrapScript({
        owner: this.owner,
        enabled: wantFl,
        communityFileOpenExtEnabled: wantExt,
      })
    );
    this.appliedFileLinksExt = wantFl ? wantExt : false;
  }

  async syncHostReplyStickers(current, settings) {
    if (!this.client || this.client.closed) return;
    const wantRs = Boolean(settings?.replyStickersEnabled);
    const curOwner = current?.rs || null;
    if (!wantRs && !curOwner) return;
    if (!wantRs && curOwner === this.owner) {
      await this.client.evaluate(buildHostReplyStickersBootstrapScript({ owner: this.owner, enabled: false }));
      this.appliedReplyStickersOrigin = null;
      return;
    }
    if (!wantRs) return;
    const assets = typeof this.mediaServer?.getReplyStickerUrls === "function"
      ? this.mediaServer.getReplyStickerUrls()
      : [];
    if (!assets.length) {
      if (curOwner === this.owner) {
        await this.client.evaluate(buildHostReplyStickersBootstrapScript({ owner: this.owner, enabled: false }));
        this.appliedReplyStickersOrigin = null;
      }
      return;
    }
    const origin = this.mediaServer?.port ? `http://127.0.0.1:${this.mediaServer.port}` : null;
    if (curOwner === this.owner && this.appliedReplyStickersOrigin === origin) return;
    await this.client.evaluate(
      buildHostReplyStickersBootstrapScript({
        owner: this.owner,
        assets,
        origin,
        enabled: true,
      })
    );
    this.appliedReplyStickersOrigin = origin;
  }

  async ensureBinding() {
    if (!this.client || this.client.closed || this.bindingRegistered || typeof this.client.send !== "function") return;
    try {
      await this.client.send("Runtime.enable", {});
      await this.client.send("Runtime.addBinding", { name: "__agyToolsSend" });
      this.bindingRegistered = true;
    } catch {}
  }

  async inspectHostComposer() {
    if (!this.client || this.client.closed) {
      return { ok: false, found: false, hasContent: false, text: "", length: 0, preview: "", reason: "disconnected" };
    }
    try {
      const expr = `(()=>{
        if(window.__agyDreamSkinV2?.inspectComposer)return window.__agyDreamSkinV2.inspectComposer();
        const box=document.querySelector('[data-testid="agent-input-box"]')||document.querySelector('.surface-composer');
        const pool=box?[box,...box.querySelectorAll('[contenteditable="true"],textarea,input')]:[...document.querySelectorAll('[contenteditable="true"],textarea')];
        let el=null;
        for(const cand of pool){
          if(!cand||cand.closest?.('[data-agy-tools-ui],#agy-dream-wallpaper-v2'))continue;
          const tag=cand.tagName||'';
          if(cand.getAttribute?.('contenteditable')==='true'||cand.isContentEditable||tag==='TEXTAREA'||tag==='INPUT'){el=cand;break;}
        }
        if(!el)return{ok:false,found:false,hasContent:false,text:"",length:0,preview:"",reason:"composer-not-found"};
        const isEd=el.getAttribute?.('contenteditable')==='true'||el.isContentEditable;
        let text="";
        if(!isEd){text=String(el.value||"").replace(/[\\u200B-\\u200D\\uFEFF]/g,"").trim();}
        else{text=String(el.textContent||"").replace(/[\\u200B-\\u200D\\uFEFF]/g,"").trim();}
        return{ok:true,found:true,hasContent:text.length>0,text,length:text.length,preview:text.slice(0,140),tag:el.tagName||"DIV"};
      })()`;
      const res = await this.client.evaluate(expr);
      return res || { ok: false, found: false, hasContent: false, text: "", length: 0, preview: "", reason: "eval-empty" };
    } catch (err) {
      return { ok: false, found: false, hasContent: false, text: "", length: 0, preview: "", reason: err?.message || "eval-failed" };
    }
  }

  async insertPromptToHost(text, options = {}) {
    if (!this.client || this.client.closed || typeof text !== "string" || !text.trim()) {
      return { ok: false, reason: "disconnected" };
    }
    const mode = ["fill", "append", "replace"].includes(options?.mode) ? options.mode : "fill";
    const onlyIfEmpty = Boolean(options?.onlyIfEmpty);
    const canCdpInput = typeof this.client.send === "function";
    const compact = (s) => String(s || "").replace(/[\s\u200B-\u200D\uFEFF]+/g, "");
    const verifyWrite = (beforeText, afterText) => {
      const a = compact(afterText);
      const b = compact(beforeText);
      const ins = compact(text);
      if (!ins) return false;
      if (mode === "replace" || !b) return a === ins || a.endsWith(ins);
      return a.includes(ins) && a.includes(b) && a.length >= b.length + ins.length;
    };
    try {
      const beforeSnap = onlyIfEmpty ? null : await this.inspectHostComposer();
      const beforeText = beforeSnap?.found ? String(beforeSnap.text || "") : "";
      const expr = `(function(txt,opts){
        if(window.__agyDreamSkinV2?.insertPrompt)return window.__agyDreamSkinV2.insertPrompt(txt,opts);
        const box=document.querySelector('[data-testid="agent-input-box"]')||document.querySelector('.surface-composer');
        const el=box&&(box.querySelector('[contenteditable="true"],textarea,input')||((box.getAttribute?.("contenteditable")==="true"||box.tagName==="TEXTAREA")?box:null));
        if(!el)return{ok:false,reason:"composer-not-found"};
        const isEd=el.getAttribute?.("contenteditable")==="true"||el.isContentEditable;
        const curRaw=isEd?String(el.textContent||""):String(el.value||"");
        const curTrim=curRaw.replace(/[\\u200B-\\u200D\\uFEFF]/g,"").trim();
        if(opts.onlyIfEmpty&&curTrim.length>0){
          return{ok:false,conflict:true,existingPreview:curTrim.slice(0,140),existingLength:curTrim.length};
        }
        try{el.focus?.();}catch{}
        const payload=(opts.mode==="replace"||!curTrim)?txt:((opts.mode==="append"?"\\n\\n":"\\n")+txt);
        if(isEd){
          if(typeof window.getSelection==="function"&&typeof document.createRange==="function"){
            try{
              const sel=window.getSelection();
              const r=document.createRange();
              r.selectNodeContents(el);
              if(opts.mode!=="replace")r.collapse(false);
              sel?.removeAllRanges?.();sel?.addRange?.(r);
            }catch{}
          }
          if(typeof ClipboardEvent==="function"&&typeof DataTransfer==="function"){
            try{
              const dt=new DataTransfer();dt.setData("text/plain",payload);
              el.dispatchEvent?.(new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:dt}));
              const afterP=String(el.textContent||"").replace(/[\\u200B-\\u200D\\uFEFF]/g,"").trim();
              if(afterP.includes(txt.trim()))return{ok:true,method:"paste-event",mode:opts.mode};
            }catch{}
          }
          let ok=false;
          try{
            if(opts.mode==="replace"&&curTrim){try{document.execCommand?.("selectAll",false,null);document.execCommand?.("delete",false,null);}catch{}}
            if(typeof document.execCommand==="function")ok=Boolean(document.execCommand("insertText",false,(opts.mode==="replace"||!curTrim)?txt:payload));
          }catch{}
          if(!ok){
            if(opts.allowDirectFallback===false)return{ok:false,needsCdp:true,isEditable:true,mode:opts.mode,payload,existingLength:curTrim.length,reason:"needs-cdp-input"};
            el.textContent=(opts.mode==="replace"||!curTrim)?txt:(curRaw+(opts.mode==="append"?"\\n\\n":"\\n")+txt);
          }
        }else{
          const nv=(opts.mode==="replace"||!curTrim)?txt:(curRaw+(opts.mode==="append"?"\\n\\n":"\\n")+txt);
          const proto=el.tagName==="INPUT"?typeof HTMLInputElement!=="undefined"&&HTMLInputElement.prototype:typeof HTMLTextAreaElement!=="undefined"&&HTMLTextAreaElement.prototype;
          const setter=proto&&Object.getOwnPropertyDescriptor(proto,"value")?.set;
          if(setter){try{el._valueTracker?.setValue?.(curRaw);}catch{}setter.call(el,nv);}else el.value=nv;
        }
        try{el.dispatchEvent(new Event("input",{bubbles:true}));}catch{}
        return{ok:true,method:"direct",mode:opts.mode};
      })(${JSON.stringify(text)},${JSON.stringify({ mode, onlyIfEmpty, allowDirectFallback: !canCdpInput })})`;
      const evalRes = await this.client.evaluate(expr);
      if (evalRes?.conflict) return evalRes;
      if (evalRes?.ok) {
        if (canCdpInput && beforeSnap?.found) {
          const check = await this.inspectHostComposer();
          if (check?.ok && check.found && !verifyWrite(beforeText, check.text)) {
            // Fall through to CDP Input.insertText below
          } else {
            return evalRes;
          }
        } else {
          return evalRes;
        }
      }
      if (!canCdpInput || (!evalRes?.needsCdp && evalRes?.reason === "composer-not-found")) {
        return evalRes || { ok: false, reason: "eval-failed" };
      }

      // CDP Input escalation for Lexical / ProseMirror / React-controlled composers
      const prepExpr = `(function(m){
        if(window.__agyDreamSkinV2?.prepareComposerSelection)return window.__agyDreamSkinV2.prepareComposerSelection(m);
        const box=document.querySelector('[data-testid="agent-input-box"]')||document.querySelector('.surface-composer');
        const el=box&&(box.querySelector('[contenteditable="true"],textarea,input')||((box.getAttribute?.("contenteditable")==="true"||box.tagName==="TEXTAREA")?box:null));
        if(!el)return{ok:false,reason:"composer-not-found"};
        try{el.focus?.();}catch{}
        const isEd=el.getAttribute?.("contenteditable")==="true"||el.isContentEditable;
        if(isEd&&typeof window.getSelection==="function"&&typeof document.createRange==="function"){
          const sel=window.getSelection();const r=document.createRange();r.selectNodeContents(el);
          if(m!=="replace")r.collapse(false);
          sel?.removeAllRanges?.();sel?.addRange?.(r);
        }else if(!isEd&&typeof el.setSelectionRange==="function"){
          const l=String(el.value||"").length;
          if(m==="replace")el.setSelectionRange(0,l);else el.setSelectionRange(l,l);
        }
        return{ok:true,isEditable:isEd};
      })(${JSON.stringify(mode)})`;
      const prep = await this.client.evaluate(prepExpr);
      if (!prep?.ok) return { ok: false, reason: prep?.reason || "composer-not-found" };

      if (mode === "replace" && beforeText.length > 0) {
        await this.client.send("Input.dispatchKeyEvent", {
          type: "keyDown",
          key: "Backspace",
          code: "Backspace",
          windowsVirtualKeyCode: 8,
          nativeVirtualKeyCode: 8,
        });
        await this.client.send("Input.dispatchKeyEvent", {
          type: "keyUp",
          key: "Backspace",
          code: "Backspace",
          windowsVirtualKeyCode: 8,
          nativeVirtualKeyCode: 8,
        });
        const afterClear = await this.inspectHostComposer();
        if (afterClear?.found && afterClear.hasContent) {
          const selectAllMod = process.platform === "darwin" ? 4 : 2;
          await this.client.send("Input.dispatchKeyEvent", {
            type: "keyDown",
            modifiers: selectAllMod,
            key: "a",
            code: "KeyA",
            windowsVirtualKeyCode: 65,
            nativeVirtualKeyCode: 65,
          });
          await this.client.send("Input.dispatchKeyEvent", {
            type: "keyUp",
            modifiers: selectAllMod,
            key: "a",
            code: "KeyA",
            windowsVirtualKeyCode: 65,
            nativeVirtualKeyCode: 65,
          });
          await this.client.send("Input.dispatchKeyEvent", {
            type: "keyDown",
            key: "Backspace",
            code: "Backspace",
            windowsVirtualKeyCode: 8,
            nativeVirtualKeyCode: 8,
          });
          await this.client.send("Input.dispatchKeyEvent", {
            type: "keyUp",
            key: "Backspace",
            code: "Backspace",
            windowsVirtualKeyCode: 8,
            nativeVirtualKeyCode: 8,
          });
        }
        await this.client.evaluate(prepExpr);
      }

      const afterClearSnap = mode === "replace" ? await this.inspectHostComposer() : beforeSnap;
      const hasRemaining = Boolean(afterClearSnap?.hasContent);
      const cdpPayload = evalRes?.payload || ((mode === "replace" || !hasRemaining) ? text : ((mode === "append" ? "\n\n" : "\n") + text));
      await this.client.send("Input.insertText", { text: cdpPayload });
      await new Promise((r) => setTimeout(r, 40));

      const afterCdp = await this.inspectHostComposer();
      if (afterCdp?.ok && afterCdp.found && verifyWrite(beforeText, afterCdp.text)) {
        return { ok: true, method: "cdp-input", mode };
      }
      return { ok: false, reason: "insert-verification-failed", mode };
    } catch (err) {
      return { ok: false, reason: err?.message || "eval-failed" };
    }
  }

  async extractHostConversation() {
    if (!this.client || this.client.closed) return { ok: false, turns: [] };
    try {
      const expr = `(()=>{
        if(window.__agyDreamSkinV2?.extractConversation)return{ok:true,turns:window.__agyDreamSkinV2.extractConversation()};
        const raw=[...document.querySelectorAll("[data-message-author-role],[role='article'],[data-testid*='user-input'],.scroll-mt-4")];
        const rawSet=new Set(raw);const turns=[];
        for(const el of raw){
          if(el.closest("[data-agy-tools-ui],.surface-composer,[data-testid='agent-input-box']"))continue;
          let anc=false;for(let p=el.parentElement;p;p=p.parentElement){if(rawSet.has(p)){anc=true;break;}}
          if(anc)continue;
          const text=String(el.textContent||"").trim();if(!text)continue;
          const roleAttr=String(el.getAttribute?.("data-message-author-role")||"").toLowerCase();
          const tid=String(el.getAttribute?.("data-testid")||"").toLowerCase();
          turns.push({index:turns.length+1,role:(roleAttr==="user"||tid.includes("user"))?"user":"assistant",text});
        }
        return{ok:true,turns};
      })()`;
      return await this.client.evaluate(expr);
    } catch {
      return { ok: false, turns: [] };
    }
  }

  async triggerHostEffect(effectName = "blackhole") {
    if (!this.client || this.client.closed) return { ok: false, reason: "disconnected" };
    try {
      const res = await this.client.evaluate(
        `window.__agyDreamSkinV2?.triggerEffect ? window.__agyDreamSkinV2.triggerEffect(${JSON.stringify(String(effectName))}) : {ok:false,reason:"not-mounted"}`
      );
      return res || { ok: false };
    } catch (err) {
      return { ok: false, reason: err?.message || "eval-failed" };
    }
  }

  async showHostFortune(fortuneResult) {
    if (!this.client || this.client.closed || !fortuneResult) return { ok: false, reason: "disconnected" };
    try {
      const res = await this.client.evaluate(
        `window.__agyDreamSkinV2?.showFortune ? window.__agyDreamSkinV2.showFortune(${JSON.stringify(fortuneResult)}) : {ok:false,reason:"not-mounted"}`
      );
      return res || { ok: false };
    } catch (err) {
      return { ok: false, reason: err?.message || "eval-failed" };
    }
  }

  report(value) {
    this.status = { ...this.status, ...value };
    try {
      this.onStatus(this.status);
    } catch (error) {
      console.warn("皮肤状态通知失败：", error.message);
    }
  }

  tick() {
    if (this.stopping) return Promise.resolve();
    if (!this.inflight) {
      this.inflight = this.drain().finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  async drain() {
    let revision;
    do {
      revision = this.revision;
      await this.runTick(revision);
    } while (!this.stopping && revision !== this.revision);
  }

  async pushChunkedBlobFallback(filePath, mime, mediaKey) {
    if (!this.client || this.client.closed || !filePath || !fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_FALLBACK_BLOB_BYTES) return false;
    const chunkBytes = 3 * 1024 * 1024;
    await this.client.evaluate(`window.__agyDreamSkinV2?.beginChunk(${JSON.stringify(mediaKey)}, ${JSON.stringify(mime)})`);
    const fd = fs.openSync(filePath, "r");
    try {
      const buf = Buffer.alloc(Math.min(chunkBytes, stat.size));
      let offset = 0;
      while (offset < stat.size) {
        const toRead = Math.min(buf.length, stat.size - offset);
        const n = fs.readSync(fd, buf, 0, toRead, offset);
        if (!n) break;
        offset += n;
        const b64 = buf.subarray(0, n).toString("base64");
        await this.client.evaluate(`window.__agyDreamSkinV2?.pushChunk(${JSON.stringify(mediaKey)}, ${JSON.stringify(b64)})`);
      }
    } finally {
      fs.closeSync(fd);
    }
    const ok = await this.client.evaluate(`window.__agyDreamSkinV2?.commitChunk(${JSON.stringify(mediaKey)})`);
    if (ok) this.chunkedMediaKeys.add(mediaKey);
    return Boolean(ok);
  }

  async pushChunkedFont(filePath, fontKey, fontFamily) {
    if (!this.client || this.client.closed || !filePath || !fontFamily || !fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size <= 0 || stat.size > 30 * 1024 * 1024) return false;
    const chunkBytes = 2 * 1024 * 1024;
    await this.client.evaluate(`window.__agyDreamSkinV2?.beginFontChunk(${JSON.stringify(fontKey)}, ${JSON.stringify(fontFamily)})`);
    const fd = fs.openSync(filePath, "r");
    try {
      const buf = Buffer.alloc(Math.min(chunkBytes, stat.size));
      let offset = 0;
      while (offset < stat.size) {
        const toRead = Math.min(buf.length, stat.size - offset);
        const n = fs.readSync(fd, buf, 0, toRead, offset);
        if (!n) break;
        offset += n;
        const b64 = buf.subarray(0, n).toString("base64");
        await this.client.evaluate(`window.__agyDreamSkinV2?.pushFontChunk(${JSON.stringify(fontKey)}, ${JSON.stringify(b64)})`);
      }
    } finally {
      fs.closeSync(fd);
    }
    const ok = await this.client.evaluate(`window.__agyDreamSkinV2?.commitFontChunk(${JSON.stringify(fontKey)})`);
    if (ok) this.pushedFontKeys.add(fontKey);
    return Boolean(ok);
  }

  async runTick(revision) {
    const labs = this.getCyberLabs?.() || null;
    const settings = labs ? { ...this.settings, ...labs } : { ...this.settings };
    try {
      if (!this.client || this.client.closed) {
        const found = await this.discover();
        if (!found) {
          this.primaryTargetUrl = null;
          if (this.extraControllers?.size) {
            await this.stopExtraControllers().catch(() => {});
          }
          this.report({ connected: false, applied: false, message: this.hint() || "请先打开 Antigravity，检测到后自动连接" });
          return;
        }
        const targetUrl = found.target?.webSocketDebuggerUrl || null;
        if (targetUrl && this.extraControllers.has(targetUrl)) {
          const promoted = this.extraControllers.get(targetUrl);
          this.extraControllers.delete(targetUrl);
          await promoted.stop().catch(() => {});
        }
        this.primaryTargetUrl = targetUrl;
        this.client = this.createClient(found.target.webSocketDebuggerUrl, {
          onEvent: (method, params) => this.handleCdpEvent(method, params),
        });
        this.signature = null;
        this.companionSignature = null;
        this.epoch3Signature = null;
        this.lastPwCtxSig = null;
        this.lastActivitySig = null;
        this.appliedWallpaperKey = null;
        this.appliedTranslationKey = null;
        this.appliedCssThemesKey = null;
        this.appliedPromptSig = null;
        this.appliedReplyStickersOrigin = null;
        this.bindingRegistered = false;
        this.linuxPetsSignature = null;
        this.communityKitState = null;
        this.hakimiThemeState = null;
        this.sharedObserverInjected = false;
        this.appliedFileLinksExt = false;
        this.lastVideoEndedSeq = 0;
        this.chunkedMediaKeys.clear();
        this.pushedFontKeys.clear();
      }
      await this.ensureBinding();

      const current = await this.client.evaluate(
        "({ready:document.readyState,...(()=>{const s=window.__agyDreamSkinV2?.status?.()||null;return{themed:!!s?.applied,owner:window.__agyDreamSkinV2?.owner,so:!!window.__agySharedObserverV1,fl:window.__starSuiteFileLinks?.owner||null,rs:window.__starSuiteReplyStickers?.owner||null,hasRoot:!!((document.querySelector('#root,#app,#agy-app,main')?.getBoundingClientRect?.().height||0)>(window.innerHeight||800)*.4||[...(document.body?.children||[])].some(el=>!String(el.id||'').startsWith('agy-dream')&&(el.getBoundingClientRect?.().height||0)>(window.innerHeight||800)*.4)),companion:window.__agyHiveCompanionV1?window.__agyHiveCompanionV1.status():null,lp:!!window.__agyLinuxPetsV1?.status?.()?.installed,communityKit:!!(window.__agyCommunityThemesV1?.status?.()?.enabled||window.__agyCommunityDialV1||window.__agyCommunityPulseWidgetV1||window.__agyCommunityMuseClawdV1||window.__agyCommunityCodexQuoteV1||window.__agyCommunityModelPickerV1),hakimiTheme:!!(window.__agyHakimiThemeV1||window.__agyHakimiMonolithV1||window.__agyHakimiRailCatV1),epoch3:{mr:!!window.__agyModelReasoningV1,wr:!!window.__agyWidgetRenderersV1,td:!!window.__agyTelemetryDeckV1,ps:!!window.__agyPrivacyShowcaseV1,lc:!!window.__agyLightCrystalV1,st:!!window.__agyStartupRuntimeV1,ho:!!window.__agyHorizonOrbV1?.status?.()?.installed,hm:!!window.__agyHostMemeV1?.status?.()?.installed,pw:!!window.__agyProWorkbenchV1?.status?.()?.installed,pt:!!window.__agyPeriodicTableV1?.status?.()?.installed,ptOpen:!!window.__agyPeriodicTableV1?.status?.()?.open},videoEndedSeq:s?.videoEndedSeq||0,mediaFallbackKey:s?.mediaFallbackKey||null,loadedFontKey:s?.loadedFontKey||null,hostDark:!!s?.dark,composerRect:s?.composerRect||(()=>{const b=document.querySelector('[data-testid=\"agent-input-box\"],.surface-composer');if(!b||!b.getBoundingClientRect)return null;const r=b.getBoundingClientRect();return r.width>0&&r.height>0?{left:Math.round(r.left),top:Math.round(r.top),width:Math.round(r.width),height:Math.round(r.height),innerWidth:window.innerWidth||1200,innerHeight:window.innerHeight||800}:null;})()};})()})"
      );
      if (revision !== this.revision || this.stopping) return;

      const hasNonNativeWidget = Boolean(
        (settings.widgetSlots && typeof settings.widgetSlots === "object" && Object.values(settings.widgetSlots).some((v) => v && v !== "native")) ||
        (typeof settings.activeThemePackId === "string" && settings.activeThemePackId.trim())
      );
      const wantsCompanion = hasActiveCompanionSlot(settings);
      const wantsEpoch3 = hasActiveEpoch3Slot(settings);
      const linuxPets = this.getLinuxHostPets ? this.getLinuxHostPets() : null;
      const hostModActive = Boolean(
        settings.enabled ||
        settings.greetingsEnabled ||
        settings.welcomeCardsEnabled ||
        settings.fontEnabled ||
        (settings.translationEnabled && settings.translationLang && settings.translationLang !== "off") ||
        (Array.isArray(settings.activeCssThemes) && settings.activeCssThemes.length > 0) ||
        Boolean(settings.activeWorkspacePreset) ||
        hasNonNativeWidget ||
        wantsEpoch3 ||
        Boolean(linuxPets?.active) ||
        settings.willowMaxWidthEnabled ||
        settings.willowTopAccentLine ||
        settings.willowSlimScrollbar ||
        settings.timelineRailEnabled ||
        settings.composerQuickBtnEnabled ||
        settings.shaderEnabled ||
        settings.composerGlowEnabled ||
        settings.hiveHomeEmblemEnabled ||
        settings.hiveNightLampEnabled ||
        settings.hiveCodeFoldEnabled ||
        settings.willowShortModelPillEnabled ||
        settings.forkChatEnabled ||
        settings.enhancedCompactEnabled ||
        settings.hiveMemeEnabled ||
        settings.horizonOrbEnabled ||
        settings.proStatuslineEnabled ||
        settings.commandPaletteEnabled ||
        settings.periodicTableModelPickerEnabled ||
        settings.replyStickersEnabled ||
        hasActiveCommunityKit(settings) ||
        hasActiveHakimiTheme(settings) ||
        settings.communityFileOpenExtEnabled ||
        Number(settings.composerOffsetY || 0) > 0
      );
      if (!hostModActive) {
        if (current.themed && current.owner === this.owner) {
          await this.client.evaluate("window.__agyDreamSkinV2?.destroy()");
        }
        await this.ensureSharedObserver(current);
        if (!(current.themed && current.owner !== this.owner)) {
          await this.syncHostFileLinks(current, settings).catch(() => {});
          await this.syncHostReplyStickers(current, settings).catch(() => {});
        }
        await this.syncHostCommunityKitRuntimes(current, settings).catch(() => {});
        await this.syncHostHakimiThemeRuntimes(current, settings, false).catch(() => {});
        if (current.companion?.installed && current.companion.owner === this.owner) {
          await this.client.evaluate("window.__agyHiveCompanionV1?.destroy()");
        }
        if (current.lp) {
          await this.client.evaluate(`(window.__agyLinuxPetsV1?.owner===${JSON.stringify(this.owner)}?window.__agyLinuxPetsV1.destroy():null)`);
        }
        await this.destroyHostEpoch3Runtimes({ preserveOpenPeriodic: true });
        this.signature = null;
        this.companionSignature = null;
        this.epoch3Signature = null;
        this.linuxPetsSignature = null;
        this.lastPwCtxSig = null;
        this.lastActivitySig = null;
        this.appliedWallpaperKey = null;
        this.appliedTranslationKey = null;
        this.appliedCssThemesKey = null;
        this.appliedPromptSig = null;
        this.chunkedMediaKeys.clear();
        this.pushedFontKeys.clear();
        this.report({
          connected: true,
          applied: false,
          hostDark: current.hostDark,
          composerRect: current.composerRect || null,
          domDockActive: false,
          domDockRect: null,
          message:
            current.themed && current.owner !== this.owner
              ? "已连接 · 当前实例未启用，另一个改造实例正在运行"
              : "已连接 · 皮肤已关闭，宿主恢复原样",
        });
        if (this.extraControllers?.size) {
          await Promise.allSettled([...this.extraControllers.values()].map((c) => c.update(this.settings)));
          await this.stopExtraControllers().catch(() => {});
        }
        return;
      }

      if (current.themed && current.owner !== this.owner) {
        this.report({ connected: true, applied: false, composerRect: current.composerRect || null, message: "已连接 · 皮肤由另一个运行实例管理" });
        return;
      }
      if (!current.themed && current.hasRoot === false) {
        this.report({ connected: true, applied: false, reason: "unsupported-root", message: "已连接 · 等待宿主界面布局就绪" });
        return;
      }

      // If video reached natural end in mixed 'ended' carousel mode, advance immediately.
      if (
        current.themed &&
        current.owner === this.owner &&
        current.videoEndedSeq > this.lastVideoEndedSeq &&
        settings.enabled &&
        settings.rotationEnabled &&
        settings.carouselVideoAdvance !== "timer"
      ) {
        this.lastVideoEndedSeq = current.videoEndedSeq;
        if (typeof this.loader.nextWallpaper === "function") {
          const next = this.loader.nextWallpaper(this.settings, 1);
          if (next && next !== this.settings.activeWallpaper) {
            this.settings = { ...this.settings, activeWallpaper: next };
            try {
              this.onRotate?.(next);
            } catch {}
            this.syncRotationTimer();
            this.revision++;
            return;
          }
        }
      }

      // Handle automatic CSP chunked-blob fallback if host blocked loopback HTTP media stream.
      if (
        current.themed &&
        current.owner === this.owner &&
        current.mediaFallbackKey &&
        !this.chunkedMediaKeys.has(current.mediaFallbackKey) &&
        typeof this.loader.resolveActive === "function"
      ) {
        const resolved = this.loader.resolveActive(settings, { includeDataUrl: false });
        if (resolved && resolved.file && current.mediaFallbackKey === `${resolved.id}|${resolved.mtimeMs}|${resolved.size}`) {
          await this.pushChunkedBlobFallback(resolved.file, resolved.mime, current.mediaFallbackKey);
        }
      }

      const promptCards = this.getPromptCards();
      const forkTreeNodes = this.getForkTreeSummaryNodes();
      const promptSig = JSON.stringify(promptCards) + "|" + JSON.stringify(forkTreeNodes);
      const signature = JSON.stringify(settings) + "|" + promptSig;
      const nextKey = typeof this.loader.activeKey === "function" ? this.loader.activeKey(settings) : "builtin";
      const nextTransKey = typeof this.loader.translationKey === "function" ? this.loader.translationKey(settings) : "off";
      const nextCssKey = typeof this.loader.cssThemesKey === "function" ? this.loader.cssThemesKey(settings) : "none";
      if (
        !current.themed ||
        signature !== this.signature ||
        nextKey !== this.appliedWallpaperKey ||
        nextTransKey !== this.appliedTranslationKey ||
        nextCssKey !== this.appliedCssThemesKey
      ) {
        const useParamsOnly =
          current.themed &&
          current.owner === this.owner &&
          this.appliedWallpaperKey === nextKey &&
          typeof this.loader.paramsPayload === "function";
        const loadOpts = {
          mediaServer: this.mediaServer,
          includeTranslation: !current.themed || nextTransKey !== this.appliedTranslationKey,
          includeCssThemes: !current.themed || nextCssKey !== this.appliedCssThemesKey,
          promptCards,
          forkTreeNodes,
        };
        const base = useParamsOnly
          ? this.loader.paramsPayload(settings, loadOpts)
          : this.loader.payload(settings, loadOpts);
        const wbCtx = settings.activeWorkspacePreset === "claude-code-desktop"
          ? (this.getProWorkbenchContext() || {})
          : null;
        const companionCfg = base.hiveCompanion ? { ...base.hiveCompanion, enabled: wantsCompanion } : null;
        const epoch3Cfg = base.hiveEpoch3 ? { ...base.hiveEpoch3 } : null;
        const payload = {
          ...base,
          ...(wbCtx ? {
            ccWorkspaceName: String(wbCtx.workspaceName || ""),
            ccContextPercent: Number.isFinite(Number(wbCtx.contextPercent)) ? Number(wbCtx.contextPercent) : null,
          } : {}),
          mediaOrigin: this.mediaServer?.port ? `http://127.0.0.1:${this.mediaServer.port}` : "",
          mediaToken: this.mediaServer?.token || "",
          wallpaperEnabled: Boolean(settings.enabled && settings.wallpaperEnabled !== false),
          uiColorCustomEnabled: Boolean(settings.enabled && settings.uiColorCustomEnabled),
          skinEnabled: Boolean(settings.enabled),
          owner: this.owner,
        };
        delete payload.mediaFile;
        delete payload.mediaSize;
        delete payload.hiveCompanion;
        delete payload.hiveEpoch3;
        if (!current.themed) {
          this.chunkedMediaKeys.clear();
          this.pushedFontKeys.clear();
        }
        const result = await this.client.evaluate("(" + installTheme.toString() + ")(" + JSON.stringify(payload) + ")");
        if (result.applied && settings.fontEnabled && typeof this.loader.fontInfo === "function") {
          const fi = this.loader.fontInfo(settings);
          if (fi && fi.fontFile && fi.fontFaceFamily && result.loadedFontKey !== fi.fontKey && !this.pushedFontKeys.has(fi.fontKey)) {
            await this.pushChunkedFont(fi.fontFile, fi.fontKey, fi.fontFaceFamily);
          }
        }
        await this.ensureSharedObserver(current);
        const compRes = await this.syncHostCompanion(current, settings, wantsCompanion, companionCfg);
        await this.syncHostEpoch3Runtimes(current, settings, wantsEpoch3, epoch3Cfg);
        await this.syncHostFileLinks(current, settings).catch(() => {});
        await this.syncHostReplyStickers(current, settings).catch(() => {});
        await this.syncHostCommunityKitRuntimes(current, settings).catch(() => {});
        await this.syncHostHakimiThemeRuntimes(current, settings, wantsCompanion).catch(() => {});
        await this.syncLinuxHostPets(current, linuxPets);
        this.signature = signature;
        this.appliedWallpaperKey = result.applied ? nextKey : null;
        this.appliedTranslationKey = result.applied ? nextTransKey : null;
        this.appliedCssThemesKey = result.applied ? nextCssKey : null;
        this.appliedPromptSig = result.applied ? promptSig : null;
        this.syncRotationTimer();
        this.report({
          connected: true,
          ...result,
          composerRect: result.composerRect || current.composerRect || null,
          domDockActive: Boolean(compRes?.domDockActive),
          domDockRect: compRes?.domDockRect || null,
          hostDark: result.dark,
          message: result.applied ? "已应用到真实 Antigravity · 可随时关闭" : "宿主布局已变化，等待重新应用",
        });
      } else {
        await this.ensureSharedObserver(current);
        const compRes = await this.syncHostCompanion(current, settings, wantsCompanion, null);
        await this.syncHostEpoch3Runtimes(current, settings, wantsEpoch3, null);
        await this.syncHostFileLinks(current, settings).catch(() => {});
        await this.syncHostReplyStickers(current, settings).catch(() => {});
        await this.syncHostCommunityKitRuntimes(current, settings).catch(() => {});
        await this.syncHostHakimiThemeRuntimes(current, settings, wantsCompanion).catch(() => {});
        await this.syncLinuxHostPets(current, linuxPets);
        const nextCompRect = compRes ? (compRes.domDockRect || null) : (current.companion?.domDockRect || null);
        const nextCompActive = compRes ? Boolean(compRes.domDockActive) : Boolean(current.companion?.domDockActive);
        if (
          JSON.stringify(current.composerRect || null) !== JSON.stringify(this.status.composerRect || null) ||
          nextCompActive !== Boolean(this.status.domDockActive) ||
          JSON.stringify(nextCompRect) !== JSON.stringify(this.status.domDockRect || null)
        ) {
          this.report({
            composerRect: current.composerRect || null,
            domDockActive: nextCompActive,
            domDockRect: nextCompRect,
          });
        }
      }
      if (this.discoverAll && !this.stopping) {
        await this.syncExtraWindows(this.primaryTargetUrl).catch(() => {});
      }
    } catch (error) {
      this.primaryTargetUrl = null;
      this.client?.close();
      this.client = null;
      this.signature = null;
      this.companionSignature = null;
      this.epoch3Signature = null;
      this.linuxPetsSignature = null;
      this.communityKitState = null;
      this.hakimiThemeState = null;
      this.sharedObserverInjected = false;
      this.appliedFileLinksExt = false;
      this.lastPwCtxSig = null;
      this.lastActivitySig = null;
      this.appliedWallpaperKey = null;
      this.appliedTranslationKey = null;
      this.appliedCssThemesKey = null;
      this.appliedPromptSig = null;
      this.bindingRegistered = false;
      this.report({ connected: false, applied: false, composerRect: null, domDockActive: false, domDockRect: null, message: "暂未接入：" + error.message });
    }
  }

  async syncHostCompanion(current, settings, wantsCompanion, prebuiltCfg = null) {
    if (!this.client || this.client.closed) return null;
    if (!wantsCompanion) {
      if (current?.companion?.installed && current.companion.owner === this.owner) {
        await this.client.evaluate("window.__agyHiveCompanionV1?.destroy()");
      }
      this.companionSignature = null;
      this.lastActivitySig = null;
      return { domDockActive: false, domDockRect: null };
    }
    const baseCfg = prebuiltCfg || (this.loader.paramsPayload ? this.loader.paramsPayload(settings, {}).hiveCompanion : null);
    const companionCfg = baseCfg ? { ...baseCfg, enabled: true } : { enabled: true, widgetSlots: settings.widgetSlots || {} };
    const mediaOrigin = this.mediaServer?.port ? `http://127.0.0.1:${this.mediaServer.port}` : "";
    const mediaToken = this.mediaServer?.token || "";
    const compSig = JSON.stringify({ companionCfg, mediaOrigin, mediaToken });
    const activity = this.getHiveActivity ? this.getHiveActivity() : null;
    if (!current?.companion?.installed || compSig !== this.companionSignature) {
      const script = buildHostCompanionBootstrapScript({
        owner: this.owner,
        mediaOrigin,
        mediaToken,
        config: companionCfg,
        activity,
      });
      const res = await this.client.evaluate(script);
      this.companionSignature = compSig;
      this.lastActivitySig = activity ? JSON.stringify(activity) : null;
      return res || current?.companion || { domDockActive: false, domDockRect: null };
    }
    if (activity) {
      const actSig = JSON.stringify(activity);
      if (actSig !== this.lastActivitySig) {
        this.lastActivitySig = actSig;
        return await this.client.evaluate(`window.__agyHiveCompanionV1?.setActivity(${actSig})`);
      }
    }
    return current?.companion || null;
  }

  async triggerHiveEgg(eggId) {
    if (!this.client || this.client.closed || !eggId) return false;
    try {
      return Boolean(await this.client.evaluate(`window.__agyHiveCompanionV1?.triggerEgg(${JSON.stringify(String(eggId))})`));
    } catch {
      return false;
    }
  }

  async headpatHive(role = "") {
    if (!this.client || this.client.closed) return null;
    try {
      return await this.client.evaluate(`window.__agyHiveCompanionV1?.headpat(${JSON.stringify(String(role || ""))})`);
    } catch {
      return null;
    }
  }

  async destroyHostEpoch3Runtimes({ preserveOpenPeriodic = false } = {}) {
    if (!this.client || this.client.closed) return;
    try {
      const own = JSON.stringify(this.owner);
      const keepPt = preserveOpenPeriodic ? "true" : "false";
      await this.client.evaluate(
        `(["__agyModelReasoningV1","__agyWidgetRenderersV1","__agyTelemetryDeckV1","__agyPrivacyShowcaseV1","__agyLightCrystalV1","__agyStartupRuntimeV1","__agyHorizonOrbV1","__agyHostMemeV1","__agyProWorkbenchV1","__agyPeriodicTableV1"].forEach((k)=>{const x=window[k];if(!x||x.owner!==${own})return;if(${keepPt}&&k==="__agyPeriodicTableV1"&&x.status?.()?.open)return;x.destroy?.();}))`
      );
    } catch {}
  }

  async syncHostCommunityKitRuntimes(current, settings) {
    if (!this.client || this.client.closed) return;
    const wantAny = hasActiveCommunityKit(settings);
    const prev = this.communityKitState || null;
    if (!wantAny && !prev && !current?.communityKit) return;

    const mediaOrigin = this.mediaServer?.port ? `http://127.0.0.1:${this.mediaServer.port}` : "";
    const mediaToken = this.mediaServer?.token || "";
    const perf = Boolean(settings?.performanceGuardEnabled);
    const themeId = typeof settings?.communityThemeId === "string" ? settings.communityThemeId : "off";
    const variant = settings?.communityEdgerunnersVariant === "nighttime" ? "nighttime" : "daybreak";
    const scopeMode = settings?.communityScope === "minimal" ? "minimal" : "full";
    const museMode = settings?.communityMuseMode === "dynamic" ? "dynamic" : "static";

    const nextSigs = {
      themes: themeId !== "off" ? JSON.stringify({ themeId, variant, scopeMode, mediaOrigin, mediaToken, perf }) : "",
      fx: (themeId !== "off" && settings?.communityThemeFxEnabled) ? JSON.stringify({ themeId, perf }) : "",
      dial: settings?.communityDialEnabled ? JSON.stringify({
        themeId,
        variant,
        fx: Boolean(settings?.communityThemeFxEnabled),
        muse: Boolean(settings?.communityMuseEnabled),
        clawd: Boolean(settings?.communityClawdEnabled),
        pulse: Boolean(settings?.communityPulseRingEnabled || settings?.communityPulseDrawerEnabled),
        cq: Boolean(settings?.communityCodexQuoteEnabled),
        mp: Boolean(settings?.communityModelPickerEnabled),
      }) : "",
      muse: (settings?.communityMuseEnabled || settings?.communityClawdEnabled)
        ? JSON.stringify({ m: Boolean(settings.communityMuseEnabled), c: Boolean(settings.communityClawdEnabled), museMode, themeId, mediaOrigin, mediaToken, perf })
        : "",
      pulse: (settings?.communityPulseRingEnabled || settings?.communityPulseDrawerEnabled)
        ? JSON.stringify({ r: Boolean(settings.communityPulseRingEnabled), d: Boolean(settings.communityPulseDrawerEnabled), cap: settings?.communityPulseCapMode || "compact", themeId, mediaOrigin, mediaToken })
        : "",
      cq: settings?.communityCodexQuoteEnabled ? "1" : "",
      mp: settings?.communityModelPickerEnabled ? "1" : "",
    };

    const prevSigs = prev || { themes: "", fx: "", dial: "", muse: "", pulse: "", cq: "", mp: "" };
    const assets = (nextSigs.themes && nextSigs.themes !== prevSigs.themes) ? loadCommunityKitAssets() : null;

    if (nextSigs.themes !== prevSigs.themes) {
      await this.client.evaluate(buildCommunityThemesBootstrapScript({
        owner: this.owner,
        enabled: Boolean(nextSigs.themes),
        themeId,
        edgerunnersVariant: variant,
        mediaOrigin,
        mediaToken,
        themeCss: assets?.themeCss || "",
        themeCssHash: assets?.themeCssHash || "",
        scenesMap: assets?.scenesMap || null,
        performanceGuardEnabled: perf,
        communityScope: scopeMode,
      }));
    }
    if (nextSigs.fx !== prevSigs.fx) {
      await this.client.evaluate(buildCommunityFxBootstrapScript({
        owner: this.owner,
        enabled: Boolean(nextSigs.fx),
        themeId,
        performanceGuardEnabled: perf,
      }));
    }
    if (nextSigs.dial !== prevSigs.dial) {
      await this.client.evaluate(buildCommunityDialBootstrapScript({
        owner: this.owner,
        enabled: Boolean(nextSigs.dial),
        themeId,
        edgerunnersVariant: variant,
        communityThemeFxEnabled: Boolean(settings?.communityThemeFxEnabled),
        communityMuseEnabled: Boolean(settings?.communityMuseEnabled),
        communityClawdEnabled: Boolean(settings?.communityClawdEnabled),
        communityPulseRingEnabled: Boolean(settings?.communityPulseRingEnabled),
        communityCodexQuoteEnabled: Boolean(settings?.communityCodexQuoteEnabled),
        communityModelPickerEnabled: Boolean(settings?.communityModelPickerEnabled),
      }));
    }
    if (nextSigs.muse !== prevSigs.muse) {
      await this.client.evaluate(buildCommunityMuseClawdBootstrapScript({
        owner: this.owner,
        museEnabled: Boolean(settings?.communityMuseEnabled),
        clawdEnabled: Boolean(settings?.communityClawdEnabled),
        museMode,
        themeId,
        mediaOrigin,
        mediaToken,
        performanceGuardEnabled: perf,
      }));
    }
    if (nextSigs.pulse !== prevSigs.pulse) {
      await this.client.evaluate(buildCommunityPulseWidgetBootstrapScript({
        owner: this.owner,
        ringEnabled: Boolean(settings?.communityPulseRingEnabled),
        drawerEnabled: Boolean(settings?.communityPulseDrawerEnabled),
        capMode: settings?.communityPulseCapMode || "compact",
        themeId,
        mediaOrigin,
        mediaToken,
      }));
    }
    if (nextSigs.cq !== prevSigs.cq) {
      await this.client.evaluate(buildCommunityCodexQuoteBootstrapScript({
        owner: this.owner,
        enabled: Boolean(nextSigs.cq),
      }));
    }
    if (nextSigs.mp !== prevSigs.mp) {
      await this.client.evaluate(buildCommunityModelPickerBootstrapScript({
        owner: this.owner,
        enabled: Boolean(nextSigs.mp),
      }));
    }

    this.communityKitState = wantAny ? nextSigs : null;
  }

  async syncHostHakimiThemeRuntimes(_current, settings, wantsCompanion = false) {
    if (!this.client || this.client.closed) return;
    const wantAny = hasActiveHakimiTheme(settings);
    const prev = this.hakimiThemeState || null;
    if (!wantAny && !prev) return;
    if (wantAny) {
      await this.ensureSharedObserver?.(_current);
    }

    const mediaOrigin = this.mediaServer?.port ? `http://127.0.0.1:${this.mediaServer.port}` : "";
    const mediaToken = this.mediaServer?.token || "";
    const preset = ["crystal", "velvet", "aurora"].includes(settings?.hakimiThemePreset) ? settings.hakimiThemePreset : "off";
    const veilMode = typeof settings?.hakimiVeilMode === "string" && settings.hakimiVeilMode.trim() ? settings.hakimiVeilMode.trim().toLowerCase() : "default";
    const bgDim = Number.isFinite(Number(settings?.hakimiBgDim)) ? Math.round(Math.max(0, Math.min(0.85, Number(settings.hakimiBgDim))) * 100) / 100 : 0.18;
    const bgBlur = Number.isFinite(Number(settings?.hakimiBgBlur)) ? Math.round(Math.max(0, Math.min(40, Number(settings.hakimiBgBlur)))) : 14;
    const autoYieldBlocked = Boolean(wantsCompanion || settings?.communityMuseEnabled);

    const nextSigs = {
      theme: preset !== "off"
        ? JSON.stringify({
            preset,
            tex: settings?.hakimiTextureEnabled !== false,
            spec: settings?.hakimiSpecularEnabled !== false,
            veil: Boolean(settings?.hakimiVeilEnabled),
            veilMode,
            bgDim,
            bgBlur,
            mediaOrigin,
            mediaToken,
          })
        : "",
      monolith: (settings?.hakimiMonolithEnabled || settings?.hakimiSnowfallEnabled)
        ? JSON.stringify({ m: Boolean(settings?.hakimiMonolithEnabled), s: Boolean(settings?.hakimiSnowfallEnabled) })
        : "",
      rail: settings?.hakimiRailCatEnabled
        ? JSON.stringify({ e: true, b: autoYieldBlocked, mediaOrigin, mediaToken })
        : "",
    };
    const prevSigs = prev || { theme: "", monolith: "", rail: "" };

    if (nextSigs.theme !== prevSigs.theme) {
      await this.client.evaluate(buildHostHakimiThemeBootstrapScript({
        owner: this.owner,
        preset,
        textureEnabled: settings?.hakimiTextureEnabled !== false,
        specularEnabled: settings?.hakimiSpecularEnabled !== false,
        veilEnabled: Boolean(settings?.hakimiVeilEnabled),
        veilMode,
        bgDim,
        bgBlur,
        mediaOrigin,
        mediaToken,
      }));
    }
    if (nextSigs.monolith !== prevSigs.monolith) {
      await this.client.evaluate(buildHostHakimiMonolithBootstrapScript({
        owner: this.owner,
        monolithEnabled: Boolean(settings?.hakimiMonolithEnabled),
        snowfallEnabled: Boolean(settings?.hakimiSnowfallEnabled),
      }));
    }
    if (nextSigs.rail !== prevSigs.rail) {
      await this.client.evaluate(buildHostHakimiRailCatBootstrapScript({
        owner: this.owner,
        enabled: Boolean(settings?.hakimiRailCatEnabled),
        autoYieldBlocked,
        mediaOrigin,
        mediaToken,
      }));
    }
    this.hakimiThemeState = wantAny ? nextSigs : null;
  }

  async syncHostEpoch3Runtimes(current, settings, wantsEpoch3, prebuiltCfg = null) {
    if (!this.client || this.client.closed) return null;
    if (!wantsEpoch3) {
      await this.destroyHostEpoch3Runtimes({ preserveOpenPeriodic: true });
      this.epoch3Signature = null;
      this.lastPwCtxSig = null;
      return { active: false };
    }
    const baseCfg = prebuiltCfg || (this.loader.paramsPayload ? this.loader.paramsPayload(settings, {}).hiveEpoch3 : null);
    const cfg = baseCfg || {
      roleMode: settings.hiveRoleMode || "auto",
      privacyMode: Boolean(settings.hivePrivacyMode),
      lightCrystalMode: settings.hiveLightCrystalMode || "off",
      startupEnabled: Boolean(settings.hiveStartupEnabled),
      startupAudioEnabled: Boolean(settings.hiveStartupAudioEnabled),
      startupStyle: settings.hiveStartupStyle || "starlight-sketch",
      startupVideoReady: Boolean(settings.hiveStartupVideoPath),
      voiceVolume: Math.max(0, Math.min(100, Math.round(Number(settings.hiveVoiceVolume ?? 75)))),
      voiceMuted: Boolean(settings.hiveVoiceMuted),
      sfxMuted: Boolean(settings.hiveSfxMuted),
      memeEnabled: Boolean(settings.hiveMemeEnabled),
      horizonOrbEnabled: Boolean(settings.horizonOrbEnabled),
      proStatuslineEnabled: Boolean(settings.proStatuslineEnabled),
      commandPaletteEnabled: Boolean(settings.commandPaletteEnabled),
      gitCheckpointAutoEnabled: Boolean(settings.gitCheckpointAutoEnabled),
      periodicTableModelPickerEnabled: Boolean(settings.periodicTableModelPickerEnabled),
      horizonOrbPalette: settings.horizonOrbPalette || "default",
      horizonOrbAudioEnabled: settings.horizonOrbAudioEnabled !== false,
      horizonOrbByokEnabled: Boolean(settings.horizonOrbByokEnabled),
      horizonOrbByokVoice: settings.horizonOrbByokVoice || "Puck",
      performanceGuardEnabled: Boolean(settings.performanceGuardEnabled),
      zeroBlur: false,
      widgetSlots: settings.widgetSlots || {},
    };
    const slots = cfg.widgetSlots || {};
    const resolvedRole = cfg.roleMode === "auto" ? "neon" : cfg.roleMode;
    const mediaOrigin = this.mediaServer?.port ? `http://127.0.0.1:${this.mediaServer.port}` : "";
    const mediaToken = this.mediaServer?.token || "";
    const wantMr = (slots["model-selector"] && slots["model-selector"] !== "native") || (slots["reasoning-control"] && slots["reasoning-control"] !== "native");
    const wantWr = (slots["thinking-card"] && slots["thinking-card"] !== "native") || (slots["home-emblem"] && slots["home-emblem"] !== "native") || (slots["chrome-controls"] && slots["chrome-controls"] !== "native");
    const wantTd = Boolean(slots["telemetry-deck"] && slots["telemetry-deck"] !== "native");
    const wantPs = Boolean(cfg.privacyMode);
    const wantLc = Boolean(cfg.lightCrystalMode && cfg.lightCrystalMode !== "off");
    const wantSt = Boolean(cfg.startupEnabled || (slots["startup-stage"] && slots["startup-stage"] !== "native"));
    const wantHo = Boolean(cfg.horizonOrbEnabled);
    const wantHm = Boolean(cfg.memeEnabled);
    const wantPw = Boolean(cfg.proStatuslineEnabled || cfg.commandPaletteEnabled);
    const wantPt = Boolean(cfg.periodicTableModelPickerEnabled);
    const pwCtx = wantPw ? (this.getProWorkbenchContext() || {}) : null;

    const e3 = current?.epoch3 || {};
    const missingAny =
      (wantMr && !e3.mr) ||
      (wantWr && !e3.wr) ||
      (wantTd && !e3.td) ||
      (wantPs && !e3.ps) ||
      (wantLc && !e3.lc) ||
      (wantSt && !e3.st) ||
      (wantHo && !e3.ho) ||
      (wantHm && !e3.hm) ||
      (wantPw && !e3.pw) ||
      (wantPt && !e3.pt);
    const sig = JSON.stringify({ cfg, mediaOrigin, mediaToken });
    const pwSig = wantPw ? JSON.stringify(pwCtx) : null;
    if (!missingAny && sig === this.epoch3Signature) {
      if (wantPw && e3.pw && pwSig !== this.lastPwCtxSig) {
        await this.client.evaluate(
          buildHostProWorkbenchUpdateScript({
            owner: this.owner,
            statuslineEnabled: Boolean(cfg.proStatuslineEnabled),
            commandPaletteEnabled: Boolean(cfg.commandPaletteEnabled),
            ...(pwCtx || {}),
          })
        );
        this.lastPwCtxSig = pwSig;
      }
      return { active: true };
    }

    const scripts = [];
    const own = JSON.stringify(this.owner);
    if (wantMr) {
      scripts.push(buildHostModelReasoningBootstrapScript({ owner: this.owner, mediaOrigin, mediaToken, widgetSlots: slots, performanceGuardEnabled: Boolean(cfg.performanceGuardEnabled) }));
    } else if (e3.mr) {
      scripts.push(`(window.__agyModelReasoningV1?.owner===${own}?window.__agyModelReasoningV1.destroy():null)`);
    }
    if (wantWr) {
      scripts.push(buildHostWidgetRenderersBootstrapScript({ owner: this.owner, mediaOrigin, mediaToken, zeroBlur: Boolean(cfg.zeroBlur), widgetSlots: slots }));
    } else if (e3.wr) {
      scripts.push(`(window.__agyWidgetRenderersV1?.owner===${own}?window.__agyWidgetRenderersV1.destroy():null)`);
    }
    if (wantTd) {
      const overview = this.mediaServer?.getTelemetryOverview ? this.mediaServer.getTelemetryOverview({}) : null;
      scripts.push(buildHostTelemetryDeckBootstrapScript({ owner: this.owner, mediaOrigin, mediaToken, role: resolvedRole, widgetSlots: slots, overview, performanceGuardEnabled: Boolean(cfg.performanceGuardEnabled) }));
    } else if (e3.td) {
      scripts.push(`(window.__agyTelemetryDeckV1?.owner===${own}?window.__agyTelemetryDeckV1.destroy():null)`);
    }
    if (wantPs) {
      scripts.push(buildHostPrivacyShowcaseBootstrapScript({ owner: this.owner, enabled: true }));
    } else if (e3.ps) {
      scripts.push(`(window.__agyPrivacyShowcaseV1?.owner===${own}?window.__agyPrivacyShowcaseV1.destroy():null)`);
    }
    if (wantLc) {
      scripts.push(buildHostLightCrystalBootstrapScript({ owner: this.owner, mode: cfg.lightCrystalMode, zeroBlur: Boolean(cfg.zeroBlur), performanceGuardEnabled: Boolean(cfg.performanceGuardEnabled) }));
    } else if (e3.lc) {
      scripts.push(`(window.__agyLightCrystalV1?.owner===${own}?window.__agyLightCrystalV1.destroy():null)`);
    }
    if (wantSt) {
      scripts.push(buildHostStartupBootstrapScript({
        owner: this.owner,
        mediaOrigin,
        mediaToken,
        enabled: Boolean(cfg.startupEnabled),
        audioEnabled: Boolean(cfg.startupAudioEnabled),
        voiceMuted: Boolean(cfg.voiceMuted),
        sfxMuted: Boolean(cfg.sfxMuted),
        voiceVolume: Math.max(0, Math.min(100, Math.round(Number(cfg.voiceVolume ?? 75)))),
        role: resolvedRole,
        style: cfg.startupStyle,
        renderer: slots["startup-stage"],
        startupVideoReady: cfg.startupVideoReady,
        performanceGuardEnabled: Boolean(cfg.performanceGuardEnabled),
        autoPlay: Boolean(cfg.startupEnabled),
      }));
    } else if (e3.st) {
      scripts.push(`(window.__agyStartupRuntimeV1?.owner===${own}?window.__agyStartupRuntimeV1.destroy():null)`);
    }
    if (wantHo) {
      const byokPub = this.getByokPublicState ? this.getByokPublicState() : { hasKey: false };
      scripts.push(buildHostHorizonOrbBootstrapScript({
        owner: this.owner,
        enabled: true,
        palette: cfg.horizonOrbPalette || "default",
        audioEnabled: cfg.horizonOrbAudioEnabled !== false,
        byokEnabled: Boolean(cfg.horizonOrbByokEnabled),
        byokHasKey: Boolean(byokPub?.hasKey),
        byokVoice: cfg.horizonOrbByokVoice || "Puck",
        performanceGuardEnabled: Boolean(cfg.performanceGuardEnabled),
      }));
    } else if (e3.ho) {
      scripts.push(`(window.__agyHorizonOrbV1?.owner===${own}?window.__agyHorizonOrbV1.destroy():null)`);
    }
    if (wantHm) {
      scripts.push(buildHostMemeBootstrapScript({
        owner: this.owner,
        enabled: true,
        mediaOrigin,
        mediaToken,
      }));
    } else if (e3.hm) {
      scripts.push(`(window.__agyHostMemeV1?.owner===${own}?window.__agyHostMemeV1.destroy():null)`);
    }
    if (wantPw) {
      scripts.push(buildHostProWorkbenchBootstrapScript({
        owner: this.owner,
        statuslineEnabled: Boolean(cfg.proStatuslineEnabled),
        commandPaletteEnabled: Boolean(cfg.commandPaletteEnabled),
        ...(pwCtx || {}),
      }));
    } else if (e3.pw) {
      scripts.push(`(window.__agyProWorkbenchV1?.owner===${own}?window.__agyProWorkbenchV1.destroy():null)`);
    }
    if (wantPt && e3.pt && e3.ptOpen) {
      scripts.push(`(window.__agyPeriodicTableV1?.owner===${own}?window.__agyPeriodicTableV1.update({enabled:true}):null)`);
    } else if (wantPt) {
      scripts.push(buildHostPeriodicTablePickerBootstrapScript({
        owner: this.owner,
        enabled: true,
      }));
    } else if (e3.pt && !e3.ptOpen) {
      scripts.push(`(window.__agyPeriodicTableV1?.owner===${own}?window.__agyPeriodicTableV1.destroy():null)`);
    }

    if (scripts.length > 0) {
      const isolated = scripts.map((s) => `try{\n${s}\n}catch(_e){}`).join(";\n");
      await this.client.evaluate(isolated);
    }
    this.epoch3Signature = sig;
    this.lastPwCtxSig = pwSig;
    return { active: true };
  }

  async syncLinuxHostPets(current, linuxPets) {
    if (!this.client || this.client.closed) return null;
    const payload = linuxPets && typeof linuxPets === "object" ? linuxPets : null;
    if (!payload?.active) {
      if (current?.lp) {
        const own = JSON.stringify(this.owner);
        await this.client.evaluate(`(window.__agyLinuxPetsV1?.owner===${own}?window.__agyLinuxPetsV1.destroy():null)`);
      }
      this.linuxPetsSignature = null;
      return { active: false };
    }
    const sig = JSON.stringify(payload);
    if (!current?.lp) {
      const script = buildHostLinuxPetsBootstrapScript({
        owner: this.owner,
        ...payload,
      });
      await this.client.evaluate(script);
      this.linuxPetsSignature = sig;
      return { active: true, mounted: true };
    }
    if (sig !== this.linuxPetsSignature) {
      await this.client.evaluate(`window.__agyLinuxPetsV1?.update?.(${sig})`);
      this.linuxPetsSignature = sig;
    }
    return { active: true };
  }

  async pushLinuxPetEvent(event) {
    if (!this.client || this.client.closed || !event) return false;
    try {
      return Boolean(await this.client.evaluate(`window.__agyLinuxPetsV1?.pushEvent?.(${JSON.stringify(event)})`));
    } catch {
      return false;
    }
  }

  async forkHostConversation({
    turns = [],
    turnIndex = -1,
    anchorText = "",
    strategy = "",
    useWorktree = false,
    repoDir = "",
    label = "chat",
    title = "",
    appDataDirs = [],
    conversationId = "",
    parentNodeId = "",
  } = {}) {
    let domTurns = Array.isArray(turns) && turns.length ? turns : [];
    if (!domTurns.length && this.client && !this.client.closed) {
      try {
        const res = await this.extractHostConversation();
        if (res?.ok && Array.isArray(res.turns)) domTurns = res.turns;
      } catch {}
    }

    const effectiveStrategy = FORK_STRATEGIES.includes(strategy)
      ? strategy
      : (useWorktree ? "worktree" : "verbatim");

    const ctx = extractForkContext({
      appDataDirs,
      conversationId,
      domTurns,
      turnIndex: Number.isFinite(Number(turnIndex)) ? Number(turnIndex) : -1,
      anchorText,
    });

    if (!ctx.ok) {
      return { ok: false, error: "当前未采集到对话内容，无法分叉", worktree: null };
    }

    let worktreeRes = null;
    let gitSummary = "";
    if (effectiveStrategy === "worktree" && repoDir) {
      worktreeRes = createGitWorktreeForFork({ repoDir, label: label || "fork-chat" });
      if (!worktreeRes.ok) {
        return { ok: false, error: worktreeRes.error, worktree: worktreeRes };
      }
      try {
        gitSummary = require("node:child_process").execFileSync("git", ["status", "--short"], {
          cwd: worktreeRes.worktreePath,
          encoding: "utf8",
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
        }).trim();
      } catch {}
    }

    const seedRes = buildForkSeedV2({
      turns: ctx.turns,
      forkIndex: ctx.resolvedTurnIndex,
      strategy: effectiveStrategy,
      title,
      label: label || worktreeRes?.branchName || "fork",
      branchName: worktreeRes?.branchName || "",
      worktreePath: worktreeRes?.worktreePath || "",
      gitSummary,
      touchedFiles: ctx.touchedFiles,
      parentConversationId: ctx.conversationId || "",
      source: ctx.source,
    });
    if (!seedRes.ok) {
      return { ok: false, error: seedRes.error || "生成分叉上下文失败", worktree: worktreeRes };
    }

    let hostResult = null;
    if (this.client && !this.client.closed) {
      try {
        hostResult = await this.client.evaluate(
          `window.__agyDreamSkinV2?.startNewChatAndSeed?.(${JSON.stringify(seedRes.seedPrompt)}) || { ok: false, reason: "no-host-api" }`
        );
      } catch (err) {
        hostResult = { ok: false, reason: String(err?.message || err) };
      }
    }

    return {
      ok: true,
      ...seedRes,
      parentNodeId: typeof parentNodeId === "string" ? parentNodeId : "",
      parentConversationId: ctx.conversationId || "",
      turnIndex: ctx.resolvedTurnIndex + 1,
      totalTurns: ctx.totalTurns,
      label: label || worktreeRes?.branchName || "分支会话",
      repoRoot: worktreeRes?.repoRoot || repoDir || "",
      worktree: worktreeRes,
      hostResult,
    };
  }

  async reseedPromptToHost(seedPrompt) {
    const text = String(seedPrompt || "").trim();
    if (!text) return { ok: false, error: "种子提示词为空" };
    if (!this.client || this.client.closed) {
      return { ok: false, disconnected: true, reason: "宿主未连接" };
    }
    try {
      const hostResult = await this.client.evaluate(
        `window.__agyDreamSkinV2?.startNewChatAndSeed?.(${JSON.stringify(text)}) || { ok: false, reason: "no-host-api" }`
      );
      return {
        ok: Boolean(hostResult?.ok),
        hostResult,
        reason: hostResult?.reason || "",
      };
    } catch (err) {
      return { ok: false, reason: String(err?.message || err) };
    }
  }

  async injectEnhancedCompactToHost({ turns = [], focusNote = "" } = {}) {
    let sourceTurns = Array.isArray(turns) && turns.length ? turns : [];
    if (!sourceTurns.length && this.client && !this.client.closed) {
      try {
        const res = await this.extractHostConversation();
        if (res?.ok && Array.isArray(res.turns)) sourceTurns = res.turns;
      } catch {}
    }
    const plan = buildEnhancedCompactPlan(sourceTurns, { focusNote });
    let insertRes = null;
    if (this.client && !this.client.closed) {
      try {
        insertRes = await this.insertPromptToHost(plan.compactPrompt, { mode: "replace", allowDirectFallback: true });
      } catch (err) {
        insertRes = { ok: false, reason: String(err?.message || err) };
      }
    }
    return {
      ...plan,
      insertResult: insertRes,
    };
  }

  async toggleHostTelemetryDeck(open) {
    if (!this.client || this.client.closed) return null;
    try {
      const method = open === true ? "openPanel" : open === false ? "closePanel" : "togglePanel";
      return await this.client.evaluate(`window.__agyTelemetryDeckV1?.${method}?.()`);
    } catch {
      return null;
    }
  }

  async openHostCommandPalette(open) {
    if (!this.client || this.client.closed) return { ok: false, disconnected: true };
    try {
      const method = open === true ? "openPalette" : open === false ? "closePalette" : "togglePalette";
      await this.client.evaluate(`window.__agyProWorkbenchV1?.${method}?.()`);
      const st = await this.client.evaluate(`window.__agyProWorkbenchV1?.status?.() || null`);
      return { ok: Boolean(st), status: st };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  }

  async openHostPeriodicTablePicker(open = true) {
    if (!this.client || this.client.closed) return { ok: false, disconnected: true, error: "宿主未连接 Antigravity" };
    try {
      const installed = await this.client.evaluate(`Boolean(window.__agyPeriodicTableV1)`);
      if (!installed) {
        const script = buildHostPeriodicTablePickerBootstrapScript({
          owner: this.owner,
          enabled: Boolean(this.settings?.periodicTableModelPickerEnabled),
        });
        await this.client.evaluate(script);
      }
      if (open === false) {
        await this.client.evaluate(`window.__agyPeriodicTableV1?.close?.()`);
        const st = await this.client.evaluate(`window.__agyPeriodicTableV1?.status?.() || null`);
        return { ok: true, status: st };
      }
      if (typeof this.client.send === "function") {
        try { await this.client.send("Page.bringToFront", {}); } catch {}
      }
      await this.client.evaluate(`window.__agyPeriodicTableV1?.open?.(6, { preview: true })`);
      const st = await this.client.evaluate(`window.__agyPeriodicTableV1?.status?.() || null`);
      return { ok: Boolean(st?.open), status: st, error: st?.open ? "" : "未能挂载周期表弹窗" };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  }

  async replayHiveStartup(style) {
    if (!this.client || this.client.closed) return null;
    try {
      return await this.client.evaluate(`window.__agyStartupRuntimeV1?.play?.(${JSON.stringify({ manual: true, style: style || undefined })})`);
    } catch {
      return null;
    }
  }

  async ensureSharedObserver(current) {
    if (!this.client || this.client.closed) return;
    const needsSharedObserver =
      current?.so === false || (current?.so === undefined && !this.sharedObserverInjected);
    if (!needsSharedObserver) return;
    await this.client.evaluate(buildSharedObserverBootstrapSnippet(this.owner)).catch(() => {});
    this.sharedObserverInjected = true;
  }

  async evaluateInHost(expr) {
    if (!this.client || this.client.closed) {
      return { ok: false, disconnected: true, error: "宿主未连接 Antigravity" };
    }
    const source = String(expr || "").trim();
    if (!source) return { ok: false, error: "表达式为空" };
    try {
      const value = await this.client.evaluate(source);
      return { ok: true, value };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  }

  async triggerHakimiThemeFx(fxKind, durMs = 5200) {
    if (!this.client || this.client.closed) {
      return { ok: false, disconnected: true };
    }
    const expr = `window.__agyHakimiThemeV1?.triggerFx?.(${JSON.stringify(String(fxKind || "default"))}, ${Math.round(Number(durMs) || 5200)}) || { ok: false }`;
    return this.evaluateInHost(expr);
  }

  syncRotationTimer() {
    const activeMedia =
      typeof this.loader.resolveActive === "function"
        ? (() => {
            try {
              return this.loader.resolveActive(this.settings, { includeDataUrl: false });
            } catch {
              return null;
            }
          })()
        : null;
    const waitVideoEnd =
      activeMedia &&
      activeMedia.mediaType === "video" &&
      this.settings.carouselVideoAdvance !== "timer" &&
      (typeof this.loader.validPoolCount !== "function" || this.loader.validPoolCount(this.settings) > 1);
    const enabled = Boolean(
      !this.stopping &&
        this.settings.enabled &&
        this.settings.wallpaperEnabled !== false &&
        this.settings.rotationEnabled &&
        !waitVideoEnd &&
        typeof this.loader.nextWallpaper === "function"
    );
    const mins = Math.max(1, Math.min(240, Number(this.settings.rotationIntervalMinutes || 15)));
    const nextConfigKey = enabled ? String(mins) : null;
    if (nextConfigKey === this.rotationConfigKey) return;
    clearInterval(this.rotationTimer);
    this.rotationTimer = null;
    this.rotationConfigKey = nextConfigKey;
    if (!enabled) return;
    this.rotationTimer = setInterval(() => {
      this.rotateOnce().catch(() => {});
    }, mins * this.rotationTickScaleMs);
    this.rotationTimer.unref?.();
  }

  async rotateOnce(direction = 1) {
    if (this.stopping || typeof this.loader.nextWallpaper !== "function") return false;
    const next = this.loader.nextWallpaper(this.settings, direction);
    if (!next || next === this.settings.activeWallpaper) return false;
    this.settings = { ...this.settings, activeWallpaper: next };
    try {
      this.onRotate?.(next);
    } catch {}
    this.syncRotationTimer();
    this.revision++;
    await this.tick();
    return true;
  }

  start(settings) {
    clearInterval(this.timer);
    this.stopping = false;
    this.ensureWatcher();
    this.update(settings);
    this.timer = setInterval(() => this.tick(), 3500);
  }

  async stopExtraControllers() {
    if (!this.extraControllers?.size) return;
    const list = [...this.extraControllers.values()];
    this.extraControllers.clear();
    await Promise.allSettled(list.map((c) => c.stop()));
  }

  async syncExtraWindows(primaryUrl) {
    if (!this.discoverAll || this.disableExtraWindows || this.stopping) return;
    if (this.syncingExtraPromise) return this.syncingExtraPromise;

    this.syncingExtraPromise = (async () => {
      const all = await this.discoverAll().catch(() => []);
      if (this.stopping) return;
      const secondary = [];
      const nextUrls = new Set();
      for (const entry of Array.isArray(all) ? all : []) {
        const wsUrl = entry?.target?.webSocketDebuggerUrl;
        if (!wsUrl || wsUrl === primaryUrl || nextUrls.has(wsUrl)) continue;
        nextUrls.add(wsUrl);
        secondary.push(entry);
        if (secondary.length >= 6) break;
      }

      const staleStops = [];
      for (const [wsUrl, child] of Array.from(this.extraControllers.entries())) {
        if (!nextUrls.has(wsUrl)) {
          this.extraControllers.delete(wsUrl);
          staleStops.push(child.stop().catch(() => {}));
        }
      }
      if (staleStops.length) {
        await Promise.allSettled(staleStops);
      }
      if (this.stopping) return;

      const snapshotSettings = { ...this.settings };
      await Promise.allSettled(
        secondary.map(async (entry) => {
          if (this.stopping) return;
          const wsUrl = entry.target.webSocketDebuggerUrl;
          let child = this.extraControllers.get(wsUrl);
          if (!child) {
            child = new HostController(this.loader, () => {}, {
              disableExtraWindows: true,
              discover: async () => entry,
              createClient: this.createClient,
              mediaServer: this.mediaServer,
              onHostAction: this.onHostAction,
              fileAction: this.fileAction,
              getFileActions: () => this.getFileActions(),
              getPromptCards: this.getPromptCards,
              getForkTreeSummaryNodes: this.getForkTreeSummaryNodes,
              getProWorkbenchContext: this.getProWorkbenchContext,
              getCyberLabs: this.getCyberLabs,
              getHiveActivity: this.getHiveActivity,
              getLinuxHostPets: this.getLinuxHostPets,
              getByokPublicState: this.getByokPublicState,
            });
            if (this.stopping) {
              await child.stop().catch(() => {});
              return;
            }
            this.extraControllers.set(wsUrl, child);
          }
          await child.update(snapshotSettings).catch(() => {});
          if (this.stopping) {
            if (this.extraControllers.get(wsUrl) === child) {
              this.extraControllers.delete(wsUrl);
            }
            await child.stop().catch(() => {});
          }
        })
      );
    })().finally(() => {
      this.syncingExtraPromise = null;
    });

    return this.syncingExtraPromise;
  }

  syncSilentSettings(patch = {}) {
    if (!patch || typeof patch !== "object") return;
    this.settings = { ...this.settings, ...patch };
    if (this.signature && this.appliedPromptSig) {
      const labs = this.getCyberLabs?.() || null;
      const merged = labs ? { ...this.settings, ...labs } : { ...this.settings };
      this.signature = JSON.stringify(merged) + "|" + this.appliedPromptSig;
    }
    if (this.extraControllers?.size) {
      for (const child of this.extraControllers.values()) {
        child.syncSilentSettings(patch);
      }
    }
  }

  update(settings) {
    this.settings = { ...settings };
    this.syncRotationTimer();
    this.revision++;
    return this.tick();
  }

  async stop() {
    this.stopping = true;
    clearInterval(this.timer);
    clearInterval(this.rotationTimer);
    clearTimeout(this.watchDebounce);
    this.watchDebounce = null;
    try { this.watcher?.close(); } catch {}
    this.watcher = null;
    this.rotationTimer = null;
    this.rotationConfigKey = null;
    try {
      await this.inflight;
    } catch {}
    try {
      await this.syncingExtraPromise;
    } catch {}
    try {
      if (this.client && !this.client.closed) {
        const own = JSON.stringify(this.owner);
        await this.client.evaluate(
          `(["__agyHiveCompanionV1","__agyLinuxPetsV1","__agyModelReasoningV1","__agyWidgetRenderersV1","__agyTelemetryDeckV1","__agyPrivacyShowcaseV1","__agyLightCrystalV1","__agyStartupRuntimeV1","__agyHorizonOrbV1","__agyHostMemeV1","__agyProWorkbenchV1","__agyPeriodicTableV1","__agyCommunityThemesV1","__agyCommunityFxV1","__agyCommunityDialV1","__agyCommunityMuseClawdV1","__agyCommunityPulseWidgetV1","__agyCommunityCodexQuoteV1","__agyCommunityModelPickerV1","__agyHakimiThemeV1","__agyHakimiMonolithV1","__agyHakimiRailCatV1","__agyDreamSkinV2","__starSuiteFileLinks","__starSuiteReplyStickers","__agySharedObserverV1"].forEach((k)=>{const x=window[k];if(x&&x.owner===${own}&&x.destroy)x.destroy();}))`
        );
      }
    } catch {}
    this.appliedReplyStickersOrigin = null;
    await this.stopExtraControllers().catch(() => {});
    this.primaryTargetUrl = null;
    if (!this.optionsFileAction) {
      try { this.fileAction?.close?.(); } catch {}
      this.fileAction = null;
    }
    this.client?.close();
  }
}

module.exports = { HostController };
