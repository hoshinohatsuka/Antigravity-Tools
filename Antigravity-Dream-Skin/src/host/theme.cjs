// Serialized into the host by its existing local CDP endpoint. No app files are modified.
function isNightLampWindow(nowDate = new Date()) {
 const d = nowDate instanceof Date ? nowDate : new Date(nowDate);
 const h = d.getHours();
 return h >= 23 || h < 5;
}
function shortenModelPillName(fullName) {
 const raw = String(fullName || "");
 const name = raw.replace(/\s+/g, " ").trim();
 if (!name) return raw;
 const vendorRules = [
  { pattern: /^Claude\s+(Opus|Sonnet|Haiku)\s+([\d.]+).*$/i, replace: "$1 $2" },
  { pattern: /^GPT-OSS\b.*$/i, replace: "GPT-OSS" },
 ];
 for (const rule of vendorRules) {
  if (rule.pattern.test(name)) return name.replace(rule.pattern, rule.replace).trim();
 }
 return name.replace(/\bGemini\s+/gi, "").replace(/\s+Extended$/i, "").trim();
}
function buildEvenOddCutoutClipPath(boxRect, holeRects) {
 if (!boxRect || !Array.isArray(holeRects) || holeRects.length === 0) return "";
 const bw = Number(boxRect.width || 0);
 const bh = Number(boxRect.height || 0);
 const bx = Number(boxRect.left || 0);
 const by = Number(boxRect.top || 0);
 if (bw < 2 || bh < 2) return "";
 const clips = [];
 for (const h of holeRects) {
  if (!h) continue;
  const hx1 = Number(h.left || 0), hy1 = Number(h.top || 0);
  const hx2 = hx1 + Number(h.width || 0), hy2 = hy1 + Number(h.height || 0);
  const ix1 = Math.max(0, Math.min(bw, hx1 - bx));
  const iy1 = Math.max(0, Math.min(bh, hy1 - by));
  const ix2 = Math.max(0, Math.min(bw, hx2 - bx));
  const iy2 = Math.max(0, Math.min(bh, hy2 - by));
  if (ix2 - ix1 < 2 || iy2 - iy1 < 2) continue;
  if ((ix2 - ix1) >= bw * 0.99 && (iy2 - iy1) >= bh * 0.99) return "full";
  clips.push([Math.round(ix1), Math.round(iy1), Math.round(ix2), Math.round(iy2)]);
 }
 if (!clips.length) return "";
 const W = Math.round(bw), H = Math.round(bh);
 const pts = ["0px 0px", `${W}px 0px`, `${W}px ${H}px`, `0px ${H}px`, "0px 0px"];
 for (const [x1, y1, x2, y2] of clips) {
  pts.push(`${x1}px ${y1}px`, `${x1}px ${y2}px`, `${x2}px ${y2}px`, `${x2}px ${y1}px`, `${x1}px ${y1}px`, "0px 0px");
 }
 return `polygon(evenodd, ${pts.join(", ")})`;
}
async function installTheme(config){
 const key="__agyDreamSkinV2";
 if(window[key]){if(window[key].owner!==config.owner)throw new Error("皮肤由另一个运行实例管理");if(window[key].status().applied){await window[key].update(config);return window[key].status();}window[key].destroy();}
 const pickRoot=()=>{for(const selector of ["#root","#app","#agy-app","main"]){const el=document.querySelector(selector);if(el&&el.getBoundingClientRect().height>innerHeight*.4)return el;}return [...document.body.children].find(el=>!el.id.startsWith("agy-dream")&&!el.id.startsWith("agy-tools")&&el.getBoundingClientRect().height>innerHeight*.4)||null;};
 const root=pickRoot();
 if(!root)return{applied:false,reason:"unsupported-root"};
 const wantsWallpaper=config.skinEnabled!==false&&config.wallpaperEnabled!==false;
 const wantsSkin=config.skinEnabled!==false;
 if(wantsWallpaper&&!config.image&&!config.mediaUrl&&!config.htmlUrl&&!config.html)return{applied:false,reason:"missing-image"};
 function buildEvenOddCutoutClipPath(boxRect,holeRects){
  if(!boxRect||!Array.isArray(holeRects)||holeRects.length===0)return "";
  const bw=Number(boxRect.width||0),bh=Number(boxRect.height||0),bx=Number(boxRect.left||0),by=Number(boxRect.top||0);
  if(bw<2||bh<2)return "";
  const clips=[];
  for(const h of holeRects){
   if(!h)continue;
   const hx1=Number(h.left||0),hy1=Number(h.top||0),hx2=hx1+Number(h.width||0),hy2=hy1+Number(h.height||0);
   const ix1=Math.max(0,Math.min(bw,hx1-bx)),iy1=Math.max(0,Math.min(bh,hy1-by));
   const ix2=Math.max(0,Math.min(bw,hx2-bx)),iy2=Math.max(0,Math.min(bh,hy2-by));
   if(ix2-ix1<2||iy2-iy1<2)continue;
   if((ix2-ix1)>=bw*0.99&&(iy2-iy1)>=bh*0.99)return "full";
   clips.push([Math.round(ix1),Math.round(iy1),Math.round(ix2),Math.round(iy2)]);
  }
  if(!clips.length)return "";
  const W=Math.round(bw),H=Math.round(bh);
  const pts=["0px 0px",W+"px 0px",W+"px "+H+"px","0px "+H+"px","0px 0px"];
  for(const [x1,y1,x2,y2] of clips){
   pts.push(x1+"px "+y1+"px",x1+"px "+y2+"px",x2+"px "+y2+"px",x2+"px "+y1+"px",x1+"px "+y1+"px","0px 0px");
  }
  return "polygon(evenodd, "+pts.join(", ")+")";
 }

 function hexToRgba(hex,alpha){
  if(typeof hex!=="string"||!/^#[0-9a-fA-F]{6}$/.test(hex))return null;
  const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
  const a=Math.max(0,Math.min(1,Number.isFinite(alpha)?alpha:1));
  return "rgba("+r+","+g+","+b+","+Number(a.toFixed(3))+")";
 }
 function mixHex(hex,delta){
  if(typeof hex!=="string"||!/^#[0-9a-fA-F]{6}$/.test(hex))return hex;
  const clamp=v=>Math.max(0,Math.min(255,Math.round(v)));
  const r=clamp(parseInt(hex.slice(1,3),16)+delta),g=clamp(parseInt(hex.slice(3,5),16)+delta),b=clamp(parseInt(hex.slice(5,7),16)+delta);
  return "#"+[r,g,b].map(v=>v.toString(16).padStart(2,"0")).join("");
 }

 const savedStyles=new Map(),savedAttrs=new Map(),savedGreetings=new Map(),greetingPicked=new WeakMap();
 const savedTextNodes=new Map(),savedTransAttrs=new Map();
 const fontChunkBuffers=new Map(),loadedFonts=new Map();
 const seen=new WeakSet(),nativeBackgrounds=new WeakMap();
 function setTrackedAttr(el,attribute,val){
  if(!el||typeof el.setAttribute!=="function")return;
  const hasFn=typeof el.hasAttribute==="function",getFn=typeof el.getAttribute==="function";
  let map=savedAttrs.get(el);
  if(!map){map=new Map();savedAttrs.set(el,map);}
  if(!map.has(attribute))map.set(attribute,(hasFn&&getFn&&el.hasAttribute(attribute))?el.getAttribute(attribute):null);
  if(!getFn||el.getAttribute(attribute)!==val)el.setAttribute(attribute,val);
 }
 function restoreTrackedAttr(el,attribute){
  if(!el)return;
  const am=savedAttrs.get(el);
  if(am&&am.has(attribute)){
   const orig=am.get(attribute);
   orig===null?el.removeAttribute?.(attribute):el.setAttribute?.(attribute,orig);
   am.delete(attribute);
   if(am.size===0)savedAttrs.delete(el);
  }else if(el.hasAttribute?.(attribute)){
   el.removeAttribute?.(attribute);
  }
 }
 function mark(el,attribute){
  let map=savedAttrs.get(el);
  if(!map){map=new Map();savedAttrs.set(el,map);}
  if(!map.has(attribute))map.set(attribute,el.hasAttribute(attribute)?el.getAttribute(attribute):null);
  if(!el.hasAttribute(attribute))el.setAttribute(attribute,"");
 }
 function variable(el,prop,value,priority=""){
  if(!el||!el.style)return;
  let map=savedStyles.get(el);
  if(!map){map=new Map();savedStyles.set(el,map);}
  if(!map.has(prop))map.set(prop,{value:el.style.getPropertyValue(prop),priority:el.style.getPropertyPriority(prop)});
  if(value===null||value===undefined||value===""){el.style.removeProperty(prop);return;}
  const curVal=el.style.getPropertyValue(prop),curPrio=el.style.getPropertyPriority(prop);
  if(curVal!==value||(priority&&curPrio!==priority))el.style.setProperty(prop,value,priority||"");
 }
 function restoreStyleProp(el,prop){
  if(!el||!el.style)return;
  const sm=savedStyles.get(el);
  if(!sm||!sm.has(prop))return;
  const orig=sm.get(prop);
  orig.value?el.style.setProperty(prop,orig.value,orig.priority):el.style.removeProperty(prop);
  sm.delete(prop);
  if(sm.size===0)savedStyles.delete(el);
 }
 function restoreElement(el){
  const sm=savedStyles.get(el);
  if(sm){for(const [prop,orig] of sm.entries()){orig.value?el.style.setProperty(prop,orig.value,orig.priority):el.style.removeProperty(prop);}savedStyles.delete(el);}
  const am=savedAttrs.get(el);
  if(am){for(const [attr,orig] of am.entries()){orig===null?el.removeAttribute(attr):el.setAttribute(attr,orig);}savedAttrs.delete(el);}
  if(savedGreetings.has(el)){el.textContent=savedGreetings.get(el);savedGreetings.delete(el);}
 }
 function trackedCount(){
  let n=0;
  for(const m of savedStyles.values())n+=m.size;
  for(const m of savedAttrs.values())n+=m.size;
  return n+savedGreetings.size+savedTextNodes.size+savedTransAttrs.size;
 }

 nativeBackgrounds.set(root,getComputedStyle(root).backgroundColor);
 function surfaceBackground(el){
  for(let node=el;node;node=node.parentElement){const bg=nativeBackgrounds.get(node)||getComputedStyle(node).backgroundColor;if(bg&&bg!=="transparent"&&bg!=="rgba(0, 0, 0, 0)")return bg;}
  return "#fff";
 }
 const initialBodyColor=surfaceBackground(root);
 const initialRgb=initialBodyColor.match(/[\d.]+/g)?.slice(0,3).map(Number)||[255,255,255];
 const initialNativeDark=initialRgb.reduce((a,b)=>a+b,0)<360;

 function detectHostDark(){
  const html=document.documentElement,body=document.body;
  const hasCls=(el,c)=>Boolean(el&&el.classList&&typeof el.classList.contains==="function"&&el.classList.contains(c));
  if(hasCls(html,"dark")||hasCls(body,"dark")||hasCls(body,"vs-dark")||hasCls(body,"hc-black"))return true;
  if(hasCls(html,"light")||hasCls(body,"light")||hasCls(body,"vs")||hasCls(body,"hc-light"))return false;
  for(const el of [html,body]){
   if(!el||typeof el.getAttribute!=="function")continue;
   for(const attr of ["data-theme","data-color-mode","data-color-scheme"]){
    const val=String(el.getAttribute(attr)||"").toLowerCase();
    if(val.includes("dark"))return true;
    if(val.includes("light"))return false;
   }
  }
  try{
   const cs=String(getComputedStyle(html).colorScheme||"").toLowerCase();
   if(cs==="dark")return true;
   if(cs==="light")return false;
  }catch{}
  try{
   if(!html.classList?.contains?.("agy-dream-active-v2")){
    const probeBg=getComputedStyle(body).backgroundColor||getComputedStyle(root).backgroundColor;
    const rgb=probeBg&&probeBg.match(/[\d.]+/g)?.slice(0,3).map(Number);
    if(rgb&&rgb.length===3&&probeBg!=="rgba(0, 0, 0, 0)")return rgb.reduce((a,b)=>a+b,0)<360;
   }
  }catch{}
  try{
   if(typeof window.matchMedia==="function"&&initialBodyColor==="rgba(0, 0, 0, 0)"){
    return Boolean(window.matchMedia("(prefers-color-scheme: dark)").matches);
   }
  }catch{}
  return initialNativeDark;
 }

 let dark=detectHostDark();
 let active=true,initialized=false,timer,scanFirstQueuedAt=0,observer,themeObserver,resize,geometryTarget=null;
 let image=null,videoEl=null,gifEl=null,htmlEl=null,h5Ready=false,h5SettleTimer=0,h5PointerHandler=null,h5FrameMsgHandler=null,lastH5PointerAt=0,activeBlobUrl=null,currentSource="",currentMediaKey="",imageSeq=0;
 let videoEndedSeq=0,mediaFallbackKey=null,greetingSeq=0;
 let loadedFontKey=null,cachedTransDict=null,cachedTransPatterns=[],cachedTransKey="off",isTranslating=false;
 const pendingTransRoots=new Set(),pendingScanRoots=new Set(),negSeenEpoch=new WeakMap();
 let scanEpoch=1,pendingFullScan=true,lastFullScanAt=0,lastScanAreaKey="",totalScans=0,incrementalScans=0;
 function bumpScanEpoch(){scanEpoch++;pendingFullScan=true;}
 function querySelfAndAll(roots,sel){
  const out=[],seenLocal=new Set();
  for(const r of roots){
   if(!r||r.nodeType!==1)continue;
   let matchedSelf=false;
   try{matchedSelf=Boolean(r.matches?.(sel));}catch{}
   if(matchedSelf&&!seenLocal.has(r)){seenLocal.add(r);out.push(r);}
   for(const d of qAllSafe(r,sel)){
    if(d&&!seenLocal.has(d)){seenLocal.add(d);out.push(d);}
   }
  }
  return out;
 }
 function findWelcomeDiv(container){
  if(!container)return null;
  const marked=typeof container.querySelector==="function"?container.querySelector("[data-agy-dream-welcome]"):null;
  if(marked)return marked;
  if(typeof container.querySelector==="function"&&container.querySelector("[role=article],[data-message-author-role]"))return null;
  try{const direct=container.querySelector?.("div.pt-\\[30vh\\]");if(direct)return direct;}catch{}
  return [...(qAllSafe(container,"div")||[])].find(e=>e?.classList?.contains?.("pt-[30vh]"))||null;
 }
 let cachedProtectedCount=0,cachedSurfacesCount=0,lastTurnCount=-1,lastFirstTurnEl=null,lastLastTurnEl=null;
 let cachedCssThemes="",cachedWidgetCss="",cachedPresetsCss="",cachedCssThemesKey="none",lastRailSig="",composerPopOpen=false,docPopClickHandler=null,markedGlowEl=null;
 let cachedHasRules=[],appliedLatteMode=false,streamRevealSeeded=false;
 const hasMarkedByAttr=new Map(),revealedStreamNodes=new WeakSet();
 const litRimEls=new Set();
 let rimPtrX=-9999,rimPtrY=-9999,rimRafId=0,lastRimFlushAt=0,activeRimTarget=null,rimMoveHandler=null,rimLeaveHandler=null;
 let nightLampTimer=null;
 const savedPillNodes=new Map();
 let dragComposerEl=null,dragToolbarEl=null,composerDragState=null,composerDragRaf=0,composerDragPill=null,dragShieldEl=null,composerDragSnapTimer=null,composerSlotEl=null,composerUnderflowEl=null,composerResizeObs=null;
 let composerDownHandler=null,composerDblHandler=null,composerResizeHandler=null,composerOffsetY=Math.max(0,Math.min(1200,Math.round(Number(config.composerOffsetY)||0)));
 const dragUnclippedEls=new Set();
 let atmoCanvas=null,atmoCtx=null,atmoRafId=0,atmoMode="off",atmoLastTs=0,fortuneTimer=null;
 const atmoParticles=[];
 let shaderCanvas=null,shaderCtx=null,comboHud=null,shaderRafId=0,shaderLastTs=0,comboCount=0,comboDecayTimer=null,blackholeStart=0,blackholeUntil=0,shaderKeyHandler=null,shaderResizeHandler=null;
 const shaderParticles=[];
 const chunkBuffers=new Map();

 async function loadWallpaperImage(src){
  let blobUrl=null;
  if(typeof src==="string"&&src.startsWith("data:")&&typeof URL!=="undefined"&&typeof URL.createObjectURL==="function"&&typeof URL.revokeObjectURL==="function"&&typeof Blob==="function"&&typeof atob==="function"){
   try{
    const comma=src.indexOf(","),meta=comma>0?src.slice(5,comma):"",b64=comma>0?src.slice(comma+1):"";
    const mime=(meta.split(";")[0]||"image/png");
    const bin=atob(b64),bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    blobUrl=URL.createObjectURL(new Blob([bytes],{type:mime}));
    const img=new Image();img.src=blobUrl;await img.decode();
    return{img,cssUrl:blobUrl,blobUrl};
   }catch{
    if(blobUrl){try{URL.revokeObjectURL(blobUrl);}catch{}blobUrl=null;}
   }
  }
  const img=new Image();img.src=src;await img.decode();
  return{img,cssUrl:src,blobUrl:null};
 }

 const TOOL_OWN_SEL="#agy-dream-wallpaper-v2,#agy-dream-base-backdrop-v2,#agy-browser-hole-guard-v2,[data-agy-tools-ui],[data-agy-hive-own],[data-agy-mr-own],[data-agy-td-own],[data-agy-ps-own],[data-agy-lp-own]";
 const baseBackdrop=document.createElement("div");baseBackdrop.id="agy-dream-base-backdrop-v2";baseBackdrop.setAttribute("aria-hidden","true");baseBackdrop.setAttribute("data-agy-tools-ui","1");
 Object.assign(baseBackdrop.style,{position:"fixed",inset:"0",zIndex:"0",pointerEvents:"none",display:"none",background:"transparent"});
 const layer=document.createElement("div");layer.id="agy-dream-wallpaper-v2";layer.setAttribute("aria-hidden","true");
 Object.assign(layer.style,{position:"fixed",inset:"0",zIndex:"0",pointerEvents:"none",overflow:"hidden",backgroundRepeat:"no-repeat",backgroundPosition:"center",backgroundColor:"#f8f6ff"});
 const customThemeStyle=document.createElement("style");customThemeStyle.id="agy-custom-themes-v2";
 const widgetPackStyle=document.createElement("style");widgetPackStyle.id="agy-widget-packs-v2";
 const bgPresetStyle=document.createElement("style");bgPresetStyle.id="agy-bg-presets-v2";
 const browserHoleGuardStyle=document.createElement("style");browserHoleGuardStyle.id="agy-browser-hole-guard-v2";browserHoleGuardStyle.setAttribute("data-agy-tools-ui","1");
 browserHoleGuardStyle.textContent=[
  ':root[data-agy-browser-hole-active="1"],:root[data-agy-browser-hole-active="1"] body{background:transparent!important;background-color:transparent!important;background-image:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;}',
  ':root[data-agy-browser-hole-active="1"] #root[data-agy-browser-hole-anc="1"],:root[data-agy-browser-hole-active="1"] #app[data-agy-browser-hole-anc="1"],:root[data-agy-browser-hole-active="1"] body [data-agy-browser-hole-anc="1"],:root[data-agy-browser-hole-active="1"] body [data-agy-browser-hole-el="1"]{background:transparent!important;background-color:transparent!important;background-image:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;box-shadow:none!important;}',
  'html.agy-dream-active-v2 :is(webview,iframe,[data-testid*="browser-canvas"],[data-testid*="browser-preview"],[data-testid*="browser-viewport"]){opacity:1!important;visibility:visible!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;}'
 ].join("");
 const holeElSet=new Set(),holeAncSet=new Set();
 let holeResizeObserver=null,htmlHoleObserver=null,lastHoleSyncKey="";
 function queryHoleSafe(node,sel){
  if(!node||typeof node.querySelectorAll!=="function")return[];
  try{return[...node.querySelectorAll(sel)];}catch{return[];}
 }
 function isBrowserChromeNode(el){
  if(!el||!el.matches)return false;
  try{return Boolean(el.matches("header,[role='tablist'],[role='toolbar'],.titlebar,button,a,input,textarea,select"));}catch{return false;}
 }
 function collectBrowserHoles(){
  const raw=[],seenLocal=new Set();
  const sels=[
   "[data-has-browser-hole='true']",
   "[data-browser-hole='true']",
   "[data-testid='browser-hole']",
   "[data-testid*='browser-hole']",
   "[data-testid*='browser-pane-viewport']",
   "[data-testid*='browser-surface']",
   "[data-testid*='browser-view-placeholder']",
   "[data-testid*='browser-webview']"
  ];
  for(const sel of sels){
   for(const el of queryHoleSafe(document,sel)){
    if(!el||seenLocal.has(el))continue;
    seenLocal.add(el);raw.push(el);
   }
  }
  const vw=innerWidth||1200,vh=innerHeight||800;
  const expanded=[];
  for(const el of raw){
   if(!el||el.nodeType!==1||hasClosest(el,TOOL_OWN_SEL)||isBrowserChromeNode(el))continue;
   try{
    const cs=getComputedStyle(el);
    if(cs.display==="none"||cs.visibility==="hidden")continue;
   }catch{}
   const rect=el.getBoundingClientRect?.();
   if(!rect||rect.width<60||rect.height<60)continue;
   const subCands=queryHoleSafe(el,"[data-testid*='browser-hole'],[data-testid*='browser-viewport'],[data-testid*='browser-content'],[data-testid*='browser-canvas'],[data-testid*='browser-webview']")
    .filter(c=>{
     if(!c||c===el||hasClosest(c,TOOL_OWN_SEL)||isBrowserChromeNode(c))return false;
     const cr=c.getBoundingClientRect?.();
     return Boolean(cr&&cr.width>=60&&cr.height>=60);
    });
   if(subCands.length){
    for(const sc of subCands)expanded.push(sc);
    continue;
   }
   if(rect.width>=vw*0.92&&rect.height>=vh*0.92){
    const narrow=queryHoleSafe(el,"[data-testid*='browser'],[id*='browser'],[class*='browser']").filter(c=>{
     if(!c||c===el||hasClosest(c,TOOL_OWN_SEL)||isBrowserChromeNode(c))return false;
     const cr=c.getBoundingClientRect?.();
     if(!cr||cr.width<180||cr.height<180)return false;
     if(cr.width>=vw*0.92&&cr.height>=vh*0.92)return false;
     if(c.querySelector?.("[data-testid='agent-input-box'],.surface-composer,[data-testid='conversation-list-sidebar'],[data-testid='conversation-view']"))return false;
     return true;
    });
    if(narrow.length){
     for(const n of narrow)expanded.push(n);
     continue;
    }
   }
   expanded.push(el);
  }
  const unique=[];
  for(const el of expanded){
   if(unique.includes(el))continue;
   const hasCloserChild=expanded.some(other=>other!==el&&typeof el.contains==="function"&&el.contains(other));
   if(!hasCloserChild)unique.push(el);
  }
  return unique.map(el=>{
   const r=el.getBoundingClientRect();
   return{el,rect:{left:r.left,top:r.top,width:r.width,height:r.height}};
  });
 }
 function syncBrowserHoleCutout(layerRect){
  if(!active)return;
  const holes=collectBrowserHoles();
  const nextEls=new Set(holes.map(h=>h.el));
  const nextAncs=new Set();
  for(const h of holes){
   for(let p=h.el.parentElement;p&&p!==document.body&&p!==document.documentElement;p=p.parentElement){
    nextAncs.add(p);
   }
  }
  for(const prev of holeElSet){if(!nextEls.has(prev)){prev.removeAttribute?.("data-agy-browser-hole-el");holeElSet.delete(prev);}}
  for(const prev of holeAncSet){if(!nextAncs.has(prev)){prev.removeAttribute?.("data-agy-browser-hole-anc");holeAncSet.delete(prev);}}
  const wallOn=config.skinEnabled!==false&&config.wallpaperEnabled!==false;
  const skinOn=config.skinEnabled!==false;
  if(!holes.length){
   document.documentElement?.removeAttribute?.("data-agy-browser-hole-active");
   baseBackdrop.style.display="none";
   baseBackdrop.style.clipPath="";baseBackdrop.style.webkitClipPath="";
   layer.style.clipPath="";layer.style.webkitClipPath="";
   layer.style.display=wallOn?"block":"none";
   if(shaderCanvas){shaderCanvas.style.clipPath="";shaderCanvas.style.webkitClipPath="";}
   if(lastHoleSyncKey){
    lastHoleSyncKey="";
    if(holeResizeObserver)try{holeResizeObserver.disconnect();}catch{}
   }
   return;
  }
  document.documentElement?.setAttribute?.("data-agy-browser-hole-active","1");
  for(const el of nextEls){if(!holeElSet.has(el)){el.setAttribute?.("data-agy-browser-hole-el","1");holeElSet.add(el);}}
  for(const anc of nextAncs){if(!holeAncSet.has(anc)){anc.setAttribute?.("data-agy-browser-hole-anc","1");holeAncSet.add(anc);}}
  const rects=holes.map(h=>h.rect);
  const vw=innerWidth||1200,vh=innerHeight||800;
  const lr=layerRect||layer.getBoundingClientRect?.()||{left:0,top:0,width:vw,height:vh};
  const nextKey=skinOn+"|"+wallOn+"|"+Math.round(lr.left)+","+Math.round(lr.top)+","+Math.round(lr.width)+","+Math.round(lr.height)+"|"+rects.map(r=>`${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`).join(";");
  const baseClip=skinOn?buildEvenOddCutoutClipPath({left:0,top:0,width:vw,height:vh},rects):"";
  if(skinOn&&baseClip!=="full"){
   let bodyBaseBg="";
   try{bodyBaseBg=document.body?.style?.getPropertyValue?.("--agy-dream-base-bg")||"";}catch{}
   baseBackdrop.style.background=bodyBaseBg||"#141022";
   baseBackdrop.style.clipPath=baseClip;baseBackdrop.style.webkitClipPath=baseClip;
   baseBackdrop.style.display="block";
  }else{
   baseBackdrop.style.display="none";
   baseBackdrop.style.clipPath="";baseBackdrop.style.webkitClipPath="";
  }
  const layerClip=wallOn?buildEvenOddCutoutClipPath(lr,rects):"";
  if(!wallOn||layerClip==="full"){
   layer.style.display="none";
   layer.style.clipPath="";layer.style.webkitClipPath="";
  }else{
   layer.style.display="block";
   layer.style.clipPath=layerClip;layer.style.webkitClipPath=layerClip;
  }
  if(shaderCanvas){
   const scClip=buildEvenOddCutoutClipPath({left:0,top:0,width:vw,height:vh},rects);
   if(scClip==="full"){shaderCanvas.style.display="none";shaderCanvas.style.clipPath="";shaderCanvas.style.webkitClipPath="";}
   else{shaderCanvas.style.clipPath=scClip;shaderCanvas.style.webkitClipPath=scClip;}
  }
  if(nextKey!==lastHoleSyncKey){
   lastHoleSyncKey=nextKey;
   if(typeof ResizeObserver==="function"){
    if(!holeResizeObserver)holeResizeObserver=new ResizeObserver(()=>{if(active)syncBrowserHoleCutout();});
    try{holeResizeObserver.disconnect();for(const h of holes)holeResizeObserver.observe(h.el);}catch{}
   }
  }
 }
 const style=document.createElement("style");style.id="agy-dream-style-v2";style.textContent=`
 :root { --agy-z-drawer:2147483600;--agy-z-popover:2147483610;--agy-z-tooltip:2147483620;--agy-z-toast:2147483635;--agy-z-modal:2147483640;--agy-z-stage:2147483645;--gk-z-drawer:2147483600;--gk-z-popover:2147483610;--gk-z-tooltip:2147483620;--gk-z-toast:2147483635;--gk-z-modal:2147483640;--gk-z-stage:2147483645;--gk-dur-fast:160ms;--gk-dur-base:220ms;--gk-dur-slow:280ms; }
 @media (prefers-reduced-motion: reduce) { :root { --gk-dur-fast:1ms;--gk-dur-base:1ms;--gk-dur-slow:1ms; } }
 #agy-dream-wallpaper-v2::before { content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;z-index:2;background:var(--agy-dream-veil,none); }
 #agy-dream-atmosphere-v2 { position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3; }
 #agy-dream-wallpaper-v2::after { content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;z-index:4;background:rgba(20,15,35,var(--agy-dream-scrim,0)); }
 #agy-dream-video-v2, #agy-dream-gif-v2, #agy-dream-h5-v2 { position:absolute;pointer-events:none;z-index:1;max-width:none;max-height:none; }
 #agy-dream-h5-v2 { inset:0;width:100%;height:100%;border:0; }
 html.agy-dream-active-v2 body { background:var(--agy-dream-base-bg)!important; }
 html.agy-dream-active-v2 [data-agy-dream-root] { position:relative;z-index:1; }
 html.agy-dream-active-v2 [data-agy-dream-clear] { background-color:transparent!important;background-image:none!important;backdrop-filter:none!important; }
 html.agy-dream-active-v2.agy-wallpaper-on :is([data-agy-dream-root],.agy-sheet) { --background:transparent!important; }
 html.agy-dream-active-v2.agy-wallpaper-on :is(.agy-sheet,[data-agy-dream-welcome],[data-testid="conversation-view"],[role="main"],main,.bg-background) { background-color:transparent!important;background-image:none!important;backdrop-filter:none!important; }
 html.agy-dream-active-v2.agy-wallpaper-on .agy-sheet :is([class*="bg-background"],[class*="backdrop-blur"]):not(.surface-composer,[data-testid="agent-input-box"],[data-agy-dream-card],[data-agy-dream-segment],[data-agy-tools-ui]) { background-color:transparent!important;backdrop-filter:none!important; }
 html.agy-dream-active-v2.agy-wallpaper-on [data-agy-dream-protect] { background-color:var(--agy-dream-old-bg)!important; }
 html.agy-dream-active-v2 [data-agy-dream-protect] { backdrop-filter:none!important; }
 html.agy-dream-active-v2:not([data-agy-external-theme-active]) [data-agy-dream-card] { background-color:var(--agy-dream-card-bg)!important;backdrop-filter:var(--agy-composer-blur,none)!important;border-radius:12px; }
 html.agy-dream-active-v2:not([data-agy-external-theme-active]) [data-agy-dream-chrome] { background-color:var(--agy-dream-chrome-bg)!important;backdrop-filter:var(--agy-chrome-blur,none)!important; }
 html.agy-dream-active-v2:not([data-agy-external-theme-active]) :is(.bg-sidebar,aside,[role=navigation],[data-testid="conversation-list-sidebar"]) {background-color:var(--agy-ui-surface)!important;backdrop-filter:var(--agy-chrome-blur,none)!important;background-image:var(--agy-ui-sidebar-bg-img,none)!important;border-color:var(--agy-ui-border,#ae8eda38)!important;}
 html.agy-dream-active-v2:not([data-agy-external-theme-active]) :is(header,[role=tablist],.titlebar,[data-testid="title-menu-bar"]) {background-color:var(--agy-ui-surface)!important;backdrop-filter:var(--agy-chrome-blur,none)!important;border-color:var(--agy-ui-border,#ae8eda38)!important;}
 html.agy-dream-active-v2:not([data-agy-external-theme-active]) :is(.bg-sidebar,[role=navigation],aside,[data-testid="conversation-list-sidebar"]) :is([aria-selected=true],[aria-current=true],[data-state=active],[class~="bg-sidebar-muted"],[class~="bg-sidebar-secondary"]) {background-color:var(--agy-ui-selected)!important;background-image:radial-gradient(circle at 92% 22%,#f0c5ff55 0 2px,transparent 3px),repeating-linear-gradient(125deg,transparent 0 18px,#b9a2f519 18px 19px),linear-gradient(110deg,var(--agy-ui-accent-soft,#9e8ce524),#e5b5f415)!important;box-shadow:inset 3px 0 var(--agy-ui-accent,#bda2f2),inset 0 0 0 1px var(--agy-ui-border,#bda2f238);border-radius:9px;}
 html.agy-dream-active-v2 :is(button,a,[role=tab]):not([data-agy-tools-ui]):hover:not(:disabled) {outline-color:var(--agy-ui-accent,#b99bea);background-color:var(--agy-ui-hover);}
 html.agy-dream-active-v2 :is([role=tab][aria-selected=true],[role=tab][data-state=active]):not([data-agy-tools-ui]) {background:var(--agy-ui-selected)!important;box-shadow:inset 0 -2px var(--agy-ui-accent,#b99bea);}
 html.agy-dream-active-v2 :is(button,a,input,textarea,[contenteditable=true]):focus-visible {outline:2px solid var(--agy-ui-accent,#b49aee);outline-offset:2px;}
 html.agy-dream-active-v2 :is([role=menu],[role=dialog],[role=listbox]):not([data-agy-tools-ui]) {background-color:var(--agy-ui-popover,var(--agy-ui-surface))!important;border-color:var(--agy-ui-border,#ae8eda38)!important;box-shadow:0 8px 28px #15101f38;backdrop-filter:none!important;}
 html.agy-dream-active-v2 [data-agy-dream-reading] {background:transparent!important;border:0;box-shadow:none;}
 html.agy-dream-active-v2 :is([data-agy-dream-reading],[data-agy-dream-card],.md-sticky-message-bleed,.surface-composer,.surface-composer-card,[data-testid="agent-input-box"]),
 html.agy-dream-active-v2 :is([data-agy-dream-reading],[data-agy-dream-card],.md-sticky-message-bleed,.surface-composer,.surface-composer-card,[data-testid="agent-input-box"]) :is([class*="bg-"],.prose,.markdown-body,.surface-composer-card):not([data-agy-tools-ui],.monaco-editor,.cm-editor,.xterm,.integrated-terminal,pre,code,[contenteditable="true"],button,[role="button"]) {background-color:transparent!important;background-image:none!important;backdrop-filter:none!important;}
 html.agy-dream-active-v2 :is([data-agy-dream-reading],.md-sticky-message-bleed)::after,html.agy-dream-active-v2 :is([data-agy-dream-reading],.md-sticky-message-bleed)::before {background:none!important;box-shadow:none!important;}
 html.agy-dream-active-v2 .md-sticky-message-bleed {box-shadow:none!important;}
 html.agy-dream-active-v2 .agy-sheet [data-agy-bleed-wrap]{position:relative!important;top:auto!important;}
 html.agy-dream-active-v2 :is([data-agy-dream-reading],.md-sticky-message-bleed) > div::after,html.agy-dream-active-v2 :is([data-agy-dream-reading],.md-sticky-message-bleed) > div::before{background:none!important;box-shadow:none!important;}
 html.agy-dream-active-v2 [data-agy-dream-welcome] { padding-top:0!important;justify-content:flex-end!important;padding-bottom:28px!important; }
 html.agy-dream-active-v2 .agy-sheet {border-radius:22px;overflow:hidden;box-shadow:inset 0 0 0 1px var(--agy-ui-border,#c5afe626);}
 html.agy-dream-active-v2 [data-agy-dream-fade] {background:none!important;box-shadow:none!important;}
 html.agy-dream-active-v2:not([data-agy-external-theme-active]) .agy-sheet :is(.surface-composer,[data-testid="agent-input-box"])[class] {border-radius:22px!important;background-color:transparent!important;background-image:var(--agy-ui-glass)!important;backdrop-filter:var(--agy-composer-blur,none)!important;box-shadow:inset 0 1px 0 #e3d4ff29,inset 0 0 0 1px var(--agy-ui-border,#c8afe62e),0 10px 30px #100c1b26;}
 html.agy-dream-active-v2 [data-agy-output-mode="glass"] [data-agy-dream-segment][data-agy-dream-segment] {background-color:transparent!important;background-image:var(--agy-ui-reading-glass,var(--agy-ui-glass))!important;backdrop-filter:var(--agy-reading-blur,none)!important;border-radius:14px;box-shadow:inset 0 1px 0 #e3d4ff24,0 4px 16px #100c1b18;padding:12px 16px;}
 html.agy-dream-active-v2 .agy-sheet .surface-composer-card {border-radius:21px!important;}
 html.agy-dream-active-v2 :is([role=dialog],[role=menu],[role=listbox]):not([data-agy-tools-ui]) {border-radius:16px;}
 html.agy-dream-active-v2.agy-custom-text [data-agy-dream-root] {color:var(--agy-ui-text);}
 html.agy-dream-active-v2.agy-custom-text [data-agy-dream-root] :is(button,input,select,textarea,label,h1,h2,h3,h4,p,span,a):not([data-agy-tools-ui]) {color:var(--agy-ui-text);}
 html.agy-willow-topline body::before {content:"";position:fixed;inset:0 0 auto 0;height:2px;z-index:2147483000;background:linear-gradient(90deg,var(--agy-ui-accent,var(--primary,#b99bea)),transparent 68%);pointer-events:none;}
 html.agy-willow-scroll ::selection {background:var(--agy-ui-accent-soft,rgba(185,155,234,0.24));}
 html.agy-willow-scroll ::-webkit-scrollbar {width:8px;height:8px;}
 html.agy-willow-scroll ::-webkit-scrollbar-thumb {border:2px solid transparent;border-radius:999px;background-clip:content-box;background-color:rgba(160,150,190,0.28);}
 html.agy-willow-scroll ::-webkit-scrollbar-thumb:hover {background-color:var(--agy-ui-accent,var(--primary,#b99bea));}
 html.agy-willow-scroll ::-webkit-scrollbar-track {background:transparent;}
 @keyframes agy-willow-glow-in {from{opacity:0;transform:translate3d(-50%,0,0) scale(0.92);}to{opacity:1;transform:translate3d(-50%,0,0) scale(1);}}
 #agy-willow-home-glow {position:fixed;left:50%;top:18vh;width:min(680px,78vw);height:280px;transform:translate3d(-50%,0,0);pointer-events:none;z-index:1;border-radius:999px;background:radial-gradient(ellipse at center,var(--agy-willow-glow,var(--gemini-home-glow-accent,rgba(124,58,237,0.42))) 0%,transparent 72%);filter:blur(58px);opacity:0.78;animation:agy-willow-glow-in 680ms ease-out both;}
 html.agy-perf-guard #agy-willow-home-glow,html.agy-tab-hidden #agy-willow-home-glow {display:none!important;}
 @keyframes agy-willow-reveal {from{opacity:0;transform:translate3d(0,4px,0);}to{opacity:1;transform:translate3d(0,0,0);}}
 html.agy-willow-stream-reveal:not(.agy-perf-guard) [data-agy-stream-reveal="1"] {animation:agy-willow-reveal 610ms cubic-bezier(0.22,1,0.36,1) both;}
 @media (prefers-reduced-motion: reduce) {
  #agy-willow-home-glow,html.agy-willow-stream-reveal [data-agy-stream-reveal="1"] {animation:none!important;}
 }
 html.agy-font-active body,
 html.agy-font-active [data-agy-dream-root],
 html.agy-font-active [data-agy-dream-root] :is(button,input,select,textarea,label,p,span,div,h1,h2,h3,h4,h5,h6,li,a):not(.codicon,[class*="codicon"],.material-icons,[class*="material-symbols"],.fa,[class*="fa-"],.monaco-editor,.cm-editor,.xterm,.integrated-terminal,pre,code,kbd,samp,[data-agy-tools-ui]),
 html.agy-font-active :is([role=dialog],[role=menu],[role=listbox],[role=tooltip],[role=popover]):not([data-agy-tools-ui]) :is(button,input,select,textarea,label,p,span,div,li,a):not(.codicon,[class*="codicon"],.material-icons,[class*="material-symbols"],.fa,[class*="fa-"],pre,code,kbd,samp) {font-family:var(--agy-global-font)!important;}
 html.agy-font-active.agy-font-code :is(.monaco-editor,.monaco-editor .view-lines,.monaco-editor .view-line,.cm-editor,.xterm,.integrated-terminal,pre,code,kbd,samp) {font-family:var(--agy-code-font,var(--agy-global-font))!important;}
 #agy-tools-timeline-rail {position:fixed;right:10px;top:50%;transform:translateY(-50%);z-index:2147482000;display:flex;flex-direction:column;gap:7px;padding:8px 5px;border-radius:999px;background:rgba(20,16,32,0.62);border:1px solid rgba(185,155,234,0.3);box-shadow:0 4px 14px rgba(10,8,20,0.22);backdrop-filter:blur(10px);}
 #agy-tools-timeline-rail[data-agy-nav-style="prism-capsule"] {background:linear-gradient(180deg,rgba(30,27,75,0.78),rgba(15,23,42,0.72));border-color:rgba(56,189,248,0.48);box-shadow:0 6px 20px rgba(56,189,248,0.2);}
 #agy-tools-timeline-rail[data-agy-nav-style="subtle-tint"] {background:rgba(30,24,48,0.34);border-color:rgba(167,139,250,0.22);box-shadow:none;}
 #agy-tools-timeline-rail[data-agy-nav-style="minimal-line"] {background:transparent;border:0;box-shadow:none;backdrop-filter:none;gap:5px;padding:6px 4px;}
 #agy-tools-timeline-rail[data-agy-nav-style="minimal-line"] .agy-rail-dot {width:12px;height:3px;border-radius:2px;}
 #agy-tools-timeline-rail .agy-rail-dot {width:8px;height:8px;padding:0;border:0;border-radius:999px;background:rgba(216,204,246,0.52);cursor:pointer;position:relative;transition:transform 120ms ease,background-color 120ms ease;}
 #agy-tools-timeline-rail .agy-rail-dot[data-role="user"] {background:var(--agy-ui-accent,var(--primary,#b99bea));}
 #agy-tools-timeline-rail .agy-rail-dot:hover {transform:scale(1.45);background:#fff;}
 html[data-agy-tools-theme="light"] #agy-tools-timeline-rail {background:rgba(255,253,250,0.90);border-color:rgba(124,58,237,0.22);box-shadow:0 4px 14px rgba(36,25,56,0.12);}
 html[data-agy-tools-theme="light"] #agy-tools-timeline-rail[data-agy-nav-style="prism-capsule"] {background:linear-gradient(180deg,rgba(240,249,255,0.94),rgba(245,243,255,0.92));border-color:rgba(14,165,233,0.42);}
 html[data-agy-tools-theme="light"] #agy-tools-timeline-rail[data-agy-nav-style="subtle-tint"] {background:rgba(255,255,255,0.55);border-color:rgba(124,58,237,0.16);box-shadow:none;}
 html[data-agy-tools-theme="light"] #agy-tools-timeline-rail[data-agy-nav-style="minimal-line"] {background:transparent;border:0;box-shadow:none;}
 html[data-agy-tools-theme="light"] #agy-tools-timeline-rail .agy-rail-dot {background:rgba(68,54,99,0.34);}
 html[data-agy-tools-theme="light"] #agy-tools-timeline-rail .agy-rail-dot[data-role="user"] {background:var(--agy-ui-accent,var(--primary,#7c3aed));}
 html[data-agy-tools-theme="light"] #agy-tools-timeline-rail .agy-rail-dot:hover {background:#241938;}
 #agy-tools-composer-btn {position:fixed;z-index:2147482100;width:28px;height:28px;border-radius:9px;border:1px solid rgba(185,155,234,0.45);background:rgba(28,22,44,0.90);color:#e9ddff;font-size:13px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(10,8,20,0.28);backdrop-filter:blur(8px);transition:transform 120ms ease,border-color 120ms ease,background-color 120ms ease;}
 #agy-tools-composer-btn:hover {border-color:var(--agy-ui-accent,#b99bea);color:#fff;transform:scale(1.06);}
 html[data-agy-tools-theme="light"] #agy-tools-composer-btn {background:rgba(255,253,250,0.95);border-color:rgba(124,58,237,0.28);color:#5b21b6;box-shadow:0 3px 10px rgba(36,25,56,0.12);}
 html[data-agy-tools-theme="light"] #agy-tools-composer-btn:hover {background:#f5f0ff;border-color:var(--agy-ui-accent,#7c3aed);color:#3b0764;}
 #agy-tools-composer-pop {position:fixed;z-index:2147482200;width:304px;max-height:380px;overflow-y:auto;padding:10px;border-radius:13px;border:1px solid rgba(185,155,234,0.36);background:rgba(23,18,36,0.96);color:#f2ecff;box-shadow:0 12px 32px rgba(8,6,18,0.48);backdrop-filter:blur(16px);font-size:12px;}
 #agy-tools-composer-pop .agy-pop-head {display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-weight:700;}
 #agy-tools-composer-pop .agy-pop-close {background:transparent;border:0;color:#b8add4;cursor:pointer;font-size:15px;padding:0 4px;border-radius:6px;}
 #agy-tools-composer-pop .agy-pop-close:hover {background:rgba(255,255,255,0.08);color:#fff;}
 #agy-tools-composer-pop .agy-pop-actions {display:flex;gap:6px;margin-bottom:8px;}
 #agy-tools-composer-pop .agy-pop-btn {flex:1;padding:5px 7px;border-radius:7px;border:1px solid rgba(185,155,234,0.3);background:rgba(139,92,246,0.22);color:#efe8ff;font-size:11px;font-weight:600;cursor:pointer;}
 #agy-tools-composer-pop .agy-pop-btn:hover {background:rgba(139,92,246,0.36);}
 #agy-tools-composer-pop .agy-pop-card {display:block;width:100%;text-align:left;padding:6px 8px;margin-top:5px;border-radius:8px;border:1px solid rgba(185,155,234,0.22);background:rgba(255,255,255,0.04);color:#e9e1ff;cursor:pointer;}
 #agy-tools-composer-pop .agy-pop-card:hover {background:rgba(185,155,234,0.16);border-color:rgba(185,155,234,0.5);}
 #agy-tools-composer-pop .agy-pop-cat {font-size:10px;opacity:0.75;margin-left:6px;}
 #agy-tools-composer-pop .agy-pop-warn {padding:8px;margin-bottom:8px;border-radius:9px;border:1px solid rgba(245,158,11,0.55);background:rgba(245,158,11,0.14);color:#fde68a;font-size:11px;line-height:1.45;}
 #agy-tools-composer-pop .agy-pop-warn-actions {display:flex;gap:5px;margin-top:6px;flex-wrap:wrap;}
 #agy-tools-composer-pop .agy-pop-warn-btn {padding:3px 7px;border-radius:6px;border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.22);color:#fef3c7;font-size:11px;font-weight:600;cursor:pointer;}
 #agy-tools-composer-pop .agy-pop-warn-btn.danger {border-color:rgba(244,63,94,0.55);background:rgba(244,63,94,0.24);color:#ffe4e6;}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop {background:rgba(255,253,250,0.97);border-color:rgba(124,58,237,0.24);color:#1f1a2e;box-shadow:0 12px 30px rgba(36,25,56,0.16);}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop .agy-pop-close {color:#6b5f85;}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop .agy-pop-close:hover {background:rgba(124,58,237,0.08);color:#1f1a2e;}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop .agy-pop-btn {border-color:rgba(124,58,237,0.25);background:rgba(124,58,237,0.10);color:#4c1d95;}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop .agy-pop-btn:hover {background:rgba(124,58,237,0.18);}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop .agy-pop-card {border-color:rgba(36,25,56,0.12);background:rgba(24,18,42,0.035);color:#1f1a2e;}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop .agy-pop-card:hover {background:rgba(124,58,237,0.10);border-color:rgba(124,58,237,0.38);}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop .agy-pop-cat {color:#5b4b7a;opacity:0.9;}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop .agy-pop-warn {background:#fffbeb;border-color:#f59e0b;color:#78350f;}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop .agy-pop-warn-btn {background:#fef3c7;border-color:#d97706;color:#78350f;}
 html[data-agy-tools-theme="light"] #agy-tools-composer-pop .agy-pop-warn-btn.danger {background:#ffe4e6;border-color:#e11d48;color:#881337;}
 html.agy-cyber-vignette body::after {content:"";position:fixed;inset:0;pointer-events:none;z-index:2147481850;background:repeating-linear-gradient(0deg,rgba(185,155,234,0.045) 0 1px,transparent 1px 3px),radial-gradient(ellipse 84% 80% at 50% 50%,transparent 70%,rgba(139,92,246,0.14) 100%);-webkit-mask-image:radial-gradient(ellipse 84% 80% at 50% 50%,transparent 68%,#000 100%);mask-image:radial-gradient(ellipse 84% 80% at 50% 50%,transparent 68%,#000 100%);}
 #agy-cyber-shader-v1 {position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147481900;}
 #agy-cyber-combo-hud {position:fixed;top:14px;right:26px;z-index:2147482050;pointer-events:none;padding:4px 12px;border-radius:999px;font-weight:800;font-size:12px;letter-spacing:0.6px;border:1px solid rgba(185,155,234,0.48);background:rgba(18,14,32,0.85);color:#f5edff;box-shadow:0 4px 18px rgba(139,92,246,0.32);opacity:0;transform:scale(0.92);transition:opacity 180ms ease,transform 120ms ease;}
 html[data-agy-tools-theme="light"] #agy-cyber-combo-hud {background:rgba(255,253,250,0.92);border-color:rgba(124,58,237,0.35);color:#4c1d95;box-shadow:0 4px 14px rgba(124,58,237,0.16);}
 #agy-cyber-combo-hud[data-visible="1"] {opacity:1;transform:scale(1);}
 #agy-cyber-combo-hud[data-tier="super"] {border-color:#fbbf24;color:#fef08a;box-shadow:0 0 18px rgba(251,191,36,0.42);}
 #agy-cyber-combo-hud[data-tier="hyper"] {border-color:#f43f5e;color:#ffe4e6;box-shadow:0 0 22px rgba(244,63,94,0.52);}
 @keyframes agy-glow-rot { from { transform: translate3d(-50%, -50%, 0) rotate(0deg); } to { transform: translate3d(-50%, -50%, 0) rotate(360deg); } }
 html.agy-composer-glow-on [data-agy-composer-glow][data-agy-composer-glow] {
  position: relative !important;
  isolation: isolate !important;
  overflow: visible !important;
 }
 html.agy-composer-glow-on [data-agy-composer-glow][data-agy-composer-glow] .surface-composer-card {
  background-color: transparent !important;
  background-image: none !important;
 }
 html.agy-composer-glow-on [data-agy-composer-glow][data-agy-composer-glow]::before {
  content: "" !important;
  position: absolute !important;
  inset: -4px !important;
  border-radius: inherit !important;
  background: conic-gradient(var(--agy-g1, #4285f4), var(--agy-g2, #ea4335), var(--agy-g3, #fbbc05), var(--agy-g4, #34a853), var(--agy-g1, #4285f4)) !important;
  filter: blur(12px) saturate(1.16) !important;
  opacity: var(--agy-glow-aura-op, 0.42) !important;
  pointer-events: none !important;
  z-index: -1 !important;
 }
 html.agy-composer-glow-on[data-agy-tools-theme="light"] [data-agy-composer-glow][data-agy-composer-glow]::before {
  filter: blur(10px) saturate(1.12) !important;
  opacity: var(--agy-glow-aura-op-light, 0.27) !important;
 }
 html.agy-composer-glow-on [data-agy-composer-glow][data-agy-composer-glow]::after {
  content: "" !important;
  position: absolute !important;
  inset: -2px !important;
  border-radius: inherit !important;
  padding: 2px !important;
  background: conic-gradient(var(--agy-g1, #4285f4), var(--agy-g2, #ea4335), var(--agy-g3, #fbbc05), var(--agy-g4, #34a853), var(--agy-g1, #4285f4)) !important;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0) !important;
  -webkit-mask-composite: xor !important;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0) !important;
  mask-composite: exclude !important;
  pointer-events: none !important;
  z-index: 3 !important;
  opacity: var(--agy-glow-ring-op, 0.86) !important;
 }
 html.agy-composer-glow-on[data-agy-tools-theme="light"] [data-agy-composer-glow][data-agy-composer-glow]::after { opacity: var(--agy-glow-ring-op-light, 0.72) !important; }
 html.agy-composer-glow-on [data-agy-composer-glow][data-agy-composer-glow][data-agy-composer-glow-gpu="1"]::before,
 html.agy-composer-glow-on [data-agy-composer-glow][data-agy-composer-glow][data-agy-composer-glow-gpu="1"]::after {
  content: none !important;
 }
 html.agy-composer-glow-on #agy-composer-glow-aura {
  position: absolute !important;
  inset: -14px !important;
  border-radius: inherit !important;
  overflow: visible !important;
  pointer-events: none !important;
  z-index: -1 !important;
  filter: blur(12px) saturate(1.18) !important;
  opacity: var(--agy-glow-aura-op, 0.44) !important;
  contain: layout style !important;
 }
 html.agy-composer-glow-on[data-agy-tools-theme="light"] #agy-composer-glow-aura {
  filter: blur(10px) saturate(1.12) !important;
  opacity: var(--agy-glow-aura-op-light, 0.28) !important;
 }
 html.agy-composer-glow-on .agy-glow-aura-mask {
  position: absolute !important;
  inset: 4px !important;
  border-radius: inherit !important;
  padding: 10px !important;
  overflow: hidden !important;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0) !important;
  -webkit-mask-composite: xor !important;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0) !important;
  mask-composite: exclude !important;
  pointer-events: none !important;
 }
 html.agy-composer-glow-on #agy-composer-glow-ring {
  position: absolute !important;
  inset: -2px !important;
  border-radius: inherit !important;
  padding: 2px !important;
  overflow: hidden !important;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0) !important;
  -webkit-mask-composite: xor !important;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0) !important;
  mask-composite: exclude !important;
  pointer-events: none !important;
  z-index: 3 !important;
  opacity: var(--agy-glow-ring-op, 0.86) !important;
  contain: layout style !important;
 }
 html.agy-composer-glow-on[data-agy-tools-theme="light"] #agy-composer-glow-ring { opacity: var(--agy-glow-ring-op-light, 0.72) !important; }
 html.agy-composer-glow-on .agy-glow-rotor {
  position: absolute !important;
  left: 50% !important;
  top: 50% !important;
  width: max(180%, 1100px) !important;
  height: auto !important;
  aspect-ratio: 1 !important;
  background-image: conic-gradient(var(--agy-g1, #4285f4), var(--agy-g2, #ea4335), var(--agy-g3, #fbbc05), var(--agy-g4, #34a853), var(--agy-g1, #4285f4)) !important;
  will-change: transform !important;
  animation: agy-glow-rot 5.6s linear infinite !important;
  pointer-events: none !important;
 }
 html.agy-composer-glow-on.agy-tab-hidden .agy-glow-rotor { animation-play-state: paused !important; }
 html.agy-composer-drag-on [data-agy-composer-draggable="1"][data-agy-composer-lifted="1"],
 html.agy-composer-drag-on [data-agy-composer-draggable="1"].agy-composer-snap-reset {
  position: relative !important;
  z-index: 46 !important;
  overflow: visible !important;
  transform: translate3d(0, calc(-1 * var(--agy-composer-offset-y, 0px)), 0) !important;
  will-change: transform !important;
 }
 html.agy-composer-drag-on [data-agy-composer-draggable="1"].agy-composer-snap-reset {
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1) !important;
 }
 [data-agy-composer-unclip="1"] { overflow: visible !important; }
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] { margin-top: calc(-1 * var(--agy-composer-lift-h, 110px)) !important; pointer-events: none !important; position: relative !important; z-index: 45 !important; overflow: visible !important; }
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"]:not([data-agy-composer-lifted="1"]) { background: transparent !important; border-color: transparent !important; }
 html.agy-composer-drag-on [data-agy-composer-draggable="1"][data-agy-composer-lifted="1"],
 html.agy-composer-drag-on [data-agy-composer-draggable="1"].agy-composer-snap-reset { z-index: 46 !important; }
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [data-agy-composer-draggable="1"],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [data-agy-composer-draggable="1"] *,
 html.agy-composer-lifted-flow [data-agy-composer-draggable="1"][data-agy-composer-lifted="1"],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] button,
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] a,
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] input,
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] textarea,
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] select,
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [role="button"],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [role="combobox"],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [contenteditable="true"],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [aria-haspopup],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [aria-label],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [tabindex="0"],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [data-testid="permissions-selector-trigger"],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [data-testid="model-selector-trigger"],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [data-testid="send-button"],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [data-testid*="voice" i],
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] [data-testid*="mic" i] { pointer-events: auto !important; }
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] #agy-composer-glow-aura,
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] #agy-composer-glow-ring,
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] .agy-glow-aura-mask,
 html.agy-composer-lifted-flow [data-agy-composer-slot="1"] .agy-glow-rotor { pointer-events: none !important; }
 html.agy-composer-drag-on [data-agy-composer-draggable="1"][data-agy-composer-lifted="1"] {
  background-color: rgba(20, 17, 36, 0.92) !important;
  background-image: none !important;
  backdrop-filter: blur(20px) saturate(1.28) !important;
  -webkit-backdrop-filter: blur(20px) saturate(1.28) !important;
  box-shadow: 0 14px 38px rgba(8, 6, 18, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.10) !important;
 }
 html.agy-composer-drag-on[data-agy-tools-theme="light"] [data-agy-composer-draggable="1"][data-agy-composer-lifted="1"] {
  background-color: rgba(255, 252, 255, 0.94) !important;
  background-image: none !important;
  box-shadow: 0 14px 36px rgba(36, 25, 56, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.88) !important;
 }
 html.agy-composer-lifted-flow [data-agy-composer-underflow="1"] { flex: 1 1 auto !important; min-height: 0 !important; padding-bottom: 42px !important; position: relative !important; z-index: 1 !important; }
 html.agy-composer-drag-on [data-agy-composer-drag-bar="1"] { cursor: ns-resize !important; }
 html.agy-composer-drag-on [data-agy-composer-drag-bar="1"] :is(button, a, select, [role="button"], [role="combobox"], [role="menuitem"], [role="tab"]) { cursor: pointer !important; }
 html.agy-composer-drag-on [data-agy-composer-drag-bar="1"] :is(input, textarea, [contenteditable="true"]) { cursor: text !important; }
 html.agy-composer-dragging, html.agy-composer-dragging button, html.agy-composer-dragging div, html.agy-composer-dragging span { cursor: ns-resize !important; user-select: none !important; }
 #agy-composer-drag-pill {
  position: fixed;
  z-index: 2147482250;
  pointer-events: none;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(185,155,234,0.48);
  background: rgba(20,16,34,0.92);
  color: #f3ecff;
  font-size: 11px;
  font-weight: 700;
  box-shadow: 0 6px 18px rgba(8,6,18,0.36);
 }
 html[data-agy-tools-theme="light"] #agy-composer-drag-pill {
  background: rgba(255,253,250,0.96);
  border-color: rgba(124,58,237,0.34);
  color: #4c1d95;
  box-shadow: 0 6px 18px rgba(36,25,56,0.14);
 }
 #agy-tools-welcome-cards {display:flex;justify-content:center;align-items:stretch;gap:10px;width:fit-content;max-width:min(350px,calc(100% - 20px));margin:10px auto 6px;padding:0;position:relative;z-index:5;box-sizing:border-box;flex-wrap:nowrap;}
 #agy-tools-welcome-cards .agy-wcard {width:98px;min-height:74px;padding:8px 6px;border-radius:12px;border:1px solid rgba(185,155,234,0.34);background:rgba(28,22,44,0.68);color:#f3ecff;box-shadow:0 6px 18px rgba(10,8,20,0.22);backdrop-filter:blur(14px) saturate(1.2);-webkit-backdrop-filter:blur(14px) saturate(1.2);cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:4px;box-sizing:border-box;transition:transform 130ms ease,border-color 130ms ease,background-color 130ms ease;}
 #agy-tools-welcome-cards .agy-wcard:hover {transform:translateY(-2px);border-color:var(--agy-ui-accent,#b99bea);background:rgba(44,34,68,0.84);}
 #agy-tools-welcome-cards .agy-wcard-icon {font-size:18px;line-height:1;}
 #agy-tools-welcome-cards .agy-wcard-head {font-size:11px;font-weight:700;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}
 #agy-tools-welcome-cards .agy-wcard-desc {font-size:9.5px;line-height:1.2;color:#cfc4ea;opacity:0.84;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}
 html[data-agy-tools-theme="light"] #agy-tools-welcome-cards .agy-wcard {background:rgba(255,253,255,0.78);border-color:rgba(124,58,237,0.24);color:#241938;box-shadow:0 6px 18px rgba(95,80,140,0.12);}
 html[data-agy-tools-theme="light"] #agy-tools-welcome-cards .agy-wcard:hover {background:rgba(255,255,255,0.94);border-color:var(--agy-ui-accent,#7c3aed);}
 html[data-agy-tools-theme="light"] #agy-tools-welcome-cards .agy-wcard-desc {color:#5b4b7a;}
 #agy-tools-fortune-toast {position:fixed;left:50%;top:56px;transform:translateX(-50%);z-index:2147482300;max-width:440px;width:calc(100vw - 40px);padding:12px 15px;border-radius:14px;border:1px solid rgba(250,204,21,0.52);background:rgba(22,18,36,0.92);color:#f8f3ff;box-shadow:0 12px 32px rgba(10,8,20,0.42);backdrop-filter:blur(14px);cursor:pointer;font-size:12px;line-height:1.5;}
 #agy-tools-fortune-toast strong {display:block;font-size:13px;color:#fde68a;margin-bottom:3px;}
 html[data-agy-tools-theme="light"] #agy-tools-fortune-toast {background:rgba(255,252,246,0.96);border-color:rgba(217,119,6,0.38);color:#3b2806;box-shadow:0 12px 32px rgba(95,80,140,0.18);}
 html[data-agy-tools-theme="light"] #agy-tools-fortune-toast strong {color:#b45309;}
 #agy-home-crystal-emblem {position:relative;z-index:5;display:inline-flex;flex-direction:column;align-items:center;gap:5px;margin:0 auto 10px;perspective:720px;cursor:pointer;user-select:none;}
 #agy-home-crystal-emblem .agy-hce-stage {position:relative;width:72px;height:72px;transform-style:preserve-3d;transition:transform 140ms ease;transform:rotateX(var(--agy-gem-rx,0deg)) rotateY(var(--agy-gem-ry,0deg)) translateZ(4px);}
 #agy-home-crystal-emblem.is-sparkling .agy-hce-stage {transform:scale(1.12) rotateZ(6deg)!important;}
 #agy-home-crystal-emblem .agy-hce-gem {position:relative;z-index:2;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 6px 18px rgba(139,92,246,0.48));pointer-events:none;}
 #agy-home-crystal-emblem .agy-hce-caustic {position:absolute;inset:-8px;z-index:1;border-radius:999px;pointer-events:none;background:radial-gradient(circle at var(--agy-gem-gx,50%) var(--agy-gem-gy,50%),rgba(125,211,252,0.46),rgba(167,139,250,0.18) 52%,transparent 74%);transform:translate3d(var(--agy-gem-cx,0px),var(--agy-gem-cy,0px),-10px);}
 #agy-home-crystal-emblem .agy-hce-label {font-size:11px;font-weight:800;letter-spacing:0.06em;color:var(--agy-ui-accent,#c4b5fd);text-shadow:0 0 10px rgba(167,139,250,0.35);}
 [data-agy-rim-lit="1"] {--home-card-glow:radial-gradient(240px circle at var(--agy-rim-x,50%) var(--agy-rim-y,50%),rgba(125,211,252,calc(var(--agy-rim-alpha,0)*0.36)),rgba(167,139,250,calc(var(--agy-rim-alpha,0)*0.22)) 48%,transparent 72%);background-image:var(--home-card-glow)!important;box-shadow:inset 0 0 0 1px rgba(125,211,252,calc(var(--agy-rim-alpha,0)*0.45)),0 8px 26px -10px rgba(56,189,248,calc(var(--agy-rim-alpha,0)*0.32))!important;}
 html.agy-perf-guard #agy-home-crystal-emblem .agy-hce-stage,html.agy-perf-guard [data-agy-rim-lit="1"] {transform:none!important;background-image:none!important;}
 #agy-night-lamp-layer {position:fixed;inset:0;pointer-events:none;z-index:2147482100;background:radial-gradient(62% 54% at 88% 8%,rgba(251,191,36,0.13),rgba(245,158,11,0.06) 44%,rgba(12,10,20,0.18) 100%);transition:opacity 420ms ease;}
 html[data-agy-tools-theme="light"] #agy-night-lamp-layer {background:radial-gradient(62% 54% at 88% 8%,rgba(251,191,36,0.14),rgba(245,158,11,0.05) 48%,transparent 100%);}
 .agy-code-sticky-bar {position:sticky;top:0;z-index:6;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 10px;margin:-4px -6px 6px;border-radius:8px;background:rgba(15,23,42,0.88);border-bottom:1px solid rgba(167,139,250,0.28);color:#cbd5e1;font-size:11px;font-weight:700;}
 html[data-agy-tools-theme="light"] .agy-code-sticky-bar {background:rgba(241,245,249,0.94);color:#334155;border-bottom-color:rgba(124,58,237,0.22);}
 .agy-code-bar-actions {display:inline-flex;align-items:center;gap:6px;}
 .agy-code-fold-btn,.agy-code-copy-btn {border:1px solid rgba(148,163,184,0.32);background:rgba(30,41,59,0.72);color:#e2e8f0;border-radius:6px;padding:2px 8px;font-size:10.5px;font-weight:700;cursor:pointer;}
 html[data-agy-tools-theme="light"] .agy-code-fold-btn,html[data-agy-tools-theme="light"] .agy-code-copy-btn {background:#ffffff;color:#1e293b;border-color:rgba(100,116,139,0.3);}
 pre.agy-code-collapsed {max-height:220px!important;overflow:hidden!important;}
 .agy-fork-turn-btn {display:inline-flex;align-items:center;gap:4px;margin:4px 0 0 8px;padding:2px 8px;border-radius:999px;border:1px solid rgba(139,92,246,0.36);background:rgba(19,16,32,0.78);color:#ddd6fe;font-size:11px;font-weight:700;cursor:pointer;vertical-align:middle;transition:transform 120ms ease,background 120ms ease;}
 .agy-fork-turn-btn:hover {transform:translateY(-1px);background:rgba(109,40,217,0.88);color:#fff;}
 html[data-agy-tools-theme="light"] .agy-fork-turn-btn {background:rgba(245,243,255,0.94);color:#5b21b6;border-color:rgba(124,58,237,0.28);}
 html[data-agy-workspace-preset="claude-code-desktop"] .agy-fork-turn-btn {background:var(--cc-surface-muted,#f4f4f5);color:var(--cc-ink-muted,#737373);border-color:var(--cc-border,#e5e5e7);border-radius:6px;}
 html[data-agy-tools-theme="dark"][data-agy-workspace-preset="claude-code-desktop"] .agy-fork-turn-btn {background:var(--cc-surface,#1f1f23);color:var(--cc-ink-muted,#929299);border-color:var(--cc-border,#2c2c31);}
 html[data-agy-workspace-preset="claude-code-desktop"] .agy-fork-turn-btn:hover {border-color:var(--cc-accent,#2563eb);color:var(--cc-accent,#2563eb);}
 #agy-compact-preview-bar {position:fixed;right:14px;top:44px;bottom:auto;z-index:2147482320;display:inline-flex;align-items:center;gap:6px;padding:3px 6px;border-radius:999px;background:rgba(19,16,32,0.9);color:#f3ecff;border:1px solid rgba(167,139,250,0.42);box-shadow:0 8px 22px rgba(0,0,0,0.32);font-size:11px;font-weight:700;max-width:calc(100vw - 28px);box-sizing:border-box;}
 html[data-agy-tools-theme="light"] #agy-compact-preview-bar {background:rgba(255,255,255,0.95);color:#3b0764;border-color:rgba(124,58,237,0.3);}
 #agy-compact-preview-bar button {border:none;border-radius:999px;padding:3px 9px;background:rgba(139,92,246,0.85);color:#fff;font-size:11px;font-weight:700;cursor:pointer;}
 html[data-agy-workspace-preset="claude-code-desktop"] #agy-compact-preview-bar {background:var(--cc-surface,#ffffff);color:var(--cc-ink,#1f2328);border-color:var(--cc-border,#e5e5e7);box-shadow:0 2px 10px rgba(0,0,0,0.06);border-radius:10px;}
 html[data-agy-tools-theme="dark"][data-agy-workspace-preset="claude-code-desktop"] #agy-compact-preview-bar {background:var(--cc-surface,#1f1f23);color:var(--cc-ink,#ececef);border-color:var(--cc-border,#2c2c31);box-shadow:0 4px 14px rgba(0,0,0,0.22);}
 html[data-agy-workspace-preset="claude-code-desktop"] #agy-compact-preview-bar button {background:var(--cc-accent,#2563eb);color:#fff;border-radius:7px;}
 #agy-fork-popover {position:fixed;z-index:2147482360;width:296px;max-width:calc(100vw - 24px);box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid rgba(167,139,250,0.42);background:rgba(21,18,34,0.97);color:#f3ecff;box-shadow:0 14px 36px rgba(0,0,0,0.44);font-size:12px;}
 html[data-agy-tools-theme="light"] #agy-fork-popover {background:#fffdfa;color:#1f1e1d;border-color:rgba(124,58,237,0.28);box-shadow:0 12px 30px rgba(31,30,29,0.16);}
 html[data-agy-workspace-preset="claude-code-desktop"] #agy-fork-popover {background:var(--cc-surface,#ffffff);color:var(--cc-ink,#1f2328);border-color:var(--cc-border,#e5e5e7);box-shadow:0 10px 26px rgba(0,0,0,0.1);}
 html[data-agy-tools-theme="dark"][data-agy-workspace-preset="claude-code-desktop"] #agy-fork-popover {background:var(--cc-surface,#1f1f23);color:var(--cc-ink,#ececef);border-color:var(--cc-border,#2c2c31);box-shadow:0 12px 28px rgba(0,0,0,0.34);}
 #agy-fork-popover .agy-fp-head {display:flex;align-items:center;justify-content:space-between;font-weight:700;margin-bottom:8px;}
 #agy-fork-popover .agy-fp-close {border:0;background:transparent;color:inherit;cursor:pointer;font-size:14px;opacity:0.7;}
 #agy-fork-popover .agy-fp-input {width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid rgba(128,128,128,0.32);background:rgba(128,128,128,0.1);color:inherit;font-size:11.5px;margin-bottom:8px;}
 #agy-fork-popover .agy-fp-strats {display:flex;flex-direction:column;gap:5px;margin-bottom:9px;}
 #agy-fork-popover .agy-fp-strat {text-align:left;padding:6px 9px;border-radius:8px;border:1px solid rgba(128,128,128,0.24);background:transparent;color:inherit;font-size:11.5px;cursor:pointer;}
 #agy-fork-popover .agy-fp-strat[aria-pressed="true"] {border-color:var(--agy-ui-accent,#a78bfa);background:rgba(139,92,246,0.2);}
 html[data-agy-workspace-preset="claude-code-desktop"] #agy-fork-popover .agy-fp-strat[aria-pressed="true"] {border-color:var(--cc-accent,#2563eb);background:var(--cc-accent-soft,rgba(37,99,235,0.12));}
 #agy-fork-popover .agy-fp-submit {width:100%;padding:7px 10px;border:0;border-radius:8px;background:var(--agy-ui-accent,#8b5cf6);color:#fff;font-size:12px;font-weight:700;cursor:pointer;}
 html[data-agy-workspace-preset="claude-code-desktop"] #agy-fork-popover .agy-fp-submit {background:var(--cc-accent,#2563eb);}
 #agy-fork-tree-toggle {position:fixed;right:14px;top:48px;z-index:2147482315;max-width:calc(100vw - 28px);box-sizing:border-box;padding:4px 10px;border-radius:999px;border:1px solid rgba(167,139,250,0.42);background:rgba(19,16,32,0.9);color:#ddd6fe;font-size:11px;font-weight:700;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,0.28);white-space:nowrap;}
 html[data-agy-tools-theme="light"] #agy-fork-tree-toggle {background:rgba(255,255,255,0.95);color:#5b21b6;border-color:rgba(124,58,237,0.28);}
 html[data-agy-workspace-preset="claude-code-desktop"][data-agy-cc-has-bc="1"] #agy-fork-tree-toggle[data-agy-fork-count="0"] {display:none;}
 html[data-agy-workspace-preset="claude-code-desktop"] #agy-fork-tree-toggle {background:var(--cc-surface,#ffffff);color:var(--cc-ink,#1f2328);border-color:var(--cc-border,#e5e5e7);border-radius:9px;box-shadow:0 2px 8px rgba(0,0,0,0.06);}
 html[data-agy-tools-theme="dark"][data-agy-workspace-preset="claude-code-desktop"] #agy-fork-tree-toggle {background:var(--cc-surface,#1f1f23);color:var(--cc-ink,#ececef);border-color:var(--cc-border,#2c2c31);}
 #agy-fork-tree-drawer {position:fixed;right:14px;top:82px;width:min(316px,calc(100vw - 28px));max-width:calc(100vw - 28px);box-sizing:border-box;max-height:430px;overflow-y:auto;z-index:2147482340;padding:10px;border-radius:12px;border:1px solid rgba(167,139,250,0.38);background:rgba(20,17,32,0.96);color:#f3ecff;box-shadow:0 16px 38px rgba(0,0,0,0.44);font-size:11.5px;}
 html[data-agy-tools-theme="light"] #agy-fork-tree-drawer {background:#fffdfa;color:#1f1e1d;border-color:rgba(124,58,237,0.26);box-shadow:0 12px 30px rgba(31,30,29,0.16);}
 html[data-agy-workspace-preset="claude-code-desktop"] #agy-fork-tree-drawer {background:var(--cc-surface,#ffffff);color:var(--cc-ink,#1f2328);border-color:var(--cc-border,#e5e5e7);box-shadow:0 12px 30px rgba(0,0,0,0.1);}
 html[data-agy-tools-theme="dark"][data-agy-workspace-preset="claude-code-desktop"] #agy-fork-tree-drawer {background:var(--cc-surface,#1f1f23);color:var(--cc-ink,#ececef);border-color:var(--cc-border,#2c2c31);box-shadow:0 14px 32px rgba(0,0,0,0.36);}
 #agy-fork-tree-drawer .agy-ft-node {padding:7px 8px;border-radius:8px;border:1px solid rgba(128,128,128,0.22);margin-top:6px;background:rgba(128,128,128,0.06);}
 #agy-fork-tree-drawer .agy-ft-actions {display:flex;gap:4px;flex-wrap:wrap;margin-top:5px;}
 #agy-fork-tree-drawer .agy-ft-btn {padding:2px 6px;border-radius:6px;border:1px solid rgba(128,128,128,0.28);background:transparent;color:inherit;font-size:10.5px;cursor:pointer;}
 `;

 const protect=".monaco-editor,.cm-editor,.xterm,.integrated-terminal,textarea,pre,code,[contenteditable=true],[role=dialog],[role=menu],[role=listbox],[role=article],.prose,.markdown-body";
 const GREETING_RE=/\b(good to see you|what'?s next\??|what should we build|good (?:morning|afternoon|evening)|welcome back|how can i help|ready to build)\b/i;

 function isWallpaperLayerOn(){
  return Boolean(config.skinEnabled!==false&&config.wallpaperEnabled!==false);
 }
 function resolvePalette(wallOn=isWallpaperLayerOn()){
  const customOn=Boolean(config.uiColorCustomEnabled&&config.uiPalettes);
  const p=customOn?(dark?config.uiPalettes.dark:config.uiPalettes.light):null;
  const defaultSidebarImg="radial-gradient(ellipse at 0 0,var(--agy-ui-accent-soft,#a88ee51f),transparent 65%),repeating-linear-gradient(135deg,transparent 0 38px,#b994ee08 38px 39px)";
  if(!p){
   const dAccent=dark?"#baa0ef":"#9d7bd1";
   const dBorder=dark?"#ac8ddd32":"#a98bd63b";
   const dBg=dark?"#1c1926":"#faf7ff";
   const dSidebar=dark?"#211e2d":"#f3edfc";
   const dSelected=dark?"#443754":"#e5d8f6";
   const dFg=dark?"#f3ecff":"#241938";
   const dPopover=dark?"#2b2537":"#fffaff";
   return {
    surface:dSidebar,
    sidebarBgImg:defaultSidebarImg,
    popover:dSidebar,
    selected:dSelected,
    reading:dark?"#211e2df5":"#fffafff5",
    readingGlass:dark?"linear-gradient(165deg,#4b3e546e,#17121f99)":"linear-gradient(165deg,#fffaff99,#ddd0ed66)",
    readingBlur:"blur(12px)",
    workspaceVeil:"none",
    hover:dark?"#a58ade1c":"#b494e526",
    glass:dark?"linear-gradient(165deg,#4b3e546e,#17121f99)":"linear-gradient(165deg,#fffaff99,#ddd0ed66)",
    composerBlur:"blur(12px)",
    chromeBlur:"blur(12px)",
    accent:dAccent,
    accentSoft:dark?"rgba(186,160,239,0.16)":"rgba(157,123,209,0.15)",
    border:dBorder,
    baseBg:dSidebar,
    cardBg:dark?"rgba(31,29,43,.95)":"rgba(255,255,255,.94)",
    chromeBg:dark?"rgba(25,20,38,.76)":"rgba(249,244,255,.80)",
    adaptiveBg:dark?"#242033":"#ede4f7",
    rootVars:dark
     ?{"--background":"#1c1926","--card":"#262132","--popover":dPopover,"--muted":"#30283e","--secondary":"#342b43","--sidebar":"#211e2d","--sidebar-muted":"#443754","--border":"#ac8ddd32","--ring":"#baa0ef"}
     :{"--background":"#faf7ff","--card":"#fffaff","--popover":dPopover,"--muted":"#eee4f7","--secondary":"#eadff6","--sidebar":"#f3edfc","--sidebar-muted":"#e5d8f6","--border":"#a98bd63b","--ring":"#9d7bd1"},
    nativeTokens:{
     "--background":dBg,
     "--foreground":dFg,
     "--primary":dAccent,
     "--primary-foreground":dark?"#110f1a":"#ffffff",
     "--secondary":dark?"#342b43":"#eadff6",
     "--secondary-foreground":dFg,
     "--muted":dark?"#30283e":"#eee4f7",
     "--muted-foreground":dark?"#b5abd2":"#5f527d",
     "--border":dBorder,
     "--card":dark?"#262132":"#fffaff",
     "--card-border":dBorder,
     "--sidebar":dSidebar,
     "--sidebar-secondary":dark?"#292438":"#f8f4fe",
     "--sidebar-muted":dSelected,
     "--placeholder":dark?"#8b83a3":"#7e7299",
     "--link":dAccent,
     "--error":dark?"#f87171":"#dc2626",
     "--warning":dark?"#fbbf24":"#d97706",
     "--success":dark?"#34d399":"#059669",
     "--code-foreground":dark?"#e2daf8":"#2e2246",
     "--focus-ring-color":dAccent,
     "--popover":dPopover,
     "--ring":dAccent,
    },
    textColorEnabled:false,
    textColor:null,
   };
  }
  const sAlpha=Math.max(0,Math.min(1,Number(p.sidebarAlpha??96)/100));
  const cAlpha=Math.max(0,Math.min(1,Number(p.composerAlpha??72)/100));
  const rAlpha=Math.max(0,Math.min(1,Number(p.readingAlpha??78)/100));
  const vAlpha=Math.max(0,Math.min(0.60,Number(p.workspaceVeilAlpha??0)/100));
  const sZero=sAlpha<=0.004,cZero=cAlpha<=0.004,rZero=rAlpha<=0.004,vZero=vAlpha<=0.004;
  const surface=sZero?"transparent":(sAlpha>=0.99?p.sidebarBg:(hexToRgba(p.sidebarBg,sAlpha)||p.sidebarBg));
  const selected=hexToRgba(p.accentColor,dark?0.28:0.22)||p.accentColor;
  const composerTop=cZero?"transparent":(hexToRgba(mixHex(p.composerBg,dark?18:-6),Math.min(1,cAlpha+0.08))||p.composerBg);
  const composerBot=cZero?"transparent":(hexToRgba(p.composerBg,Math.max(0.01,cAlpha-0.12))||p.composerBg);
  const readingTop=rZero?"transparent":(hexToRgba(mixHex(p.readingBg,dark?14:-4),Math.min(1,rAlpha+0.06))||p.readingBg);
  const readingBot=rZero?"transparent":(hexToRgba(p.readingBg,Math.max(0.01,rAlpha-0.12))||p.readingBg);
  const veilMid=vZero?null:(hexToRgba(mixHex(p.workspaceBg,dark?8:4),Math.max(0.01,vAlpha*0.58))||p.workspaceBg);
  const veilEdge=vZero?null:(hexToRgba(p.workspaceBg,vAlpha)||p.workspaceBg);
  const workspaceVeil=vZero?"none":("radial-gradient(ellipse 88% 76% at 50% 45%,"+veilMid+","+veilEdge+")");
  const border=hexToRgba(p.accentColor,dark?0.28:0.32)||"#ae8eda38";
  const fg=p.textColor||(dark?"#f3ecff":"#241938");
  const mutedFg=mixHex(fg,dark?-48:48);
  const secondaryBg=mixHex(p.workspaceBg,dark?24:-16);
  const mutedBg=mixHex(p.workspaceBg,dark?18:-12);
  const popoverBg=mixHex(p.sidebarBg,dark?10:-4);
  const cardColor=cZero?"transparent":(hexToRgba(p.composerBg,cAlpha)||p.composerBg);
  const readingColor=rZero?"transparent":(hexToRgba(p.readingBg,rAlpha)||p.readingBg);
  const chromeColor=sZero?"transparent":(hexToRgba(p.sidebarBg,Math.max(0.01,sAlpha*0.85))||p.sidebarBg);
  return {
   surface,
   sidebarBgImg:sZero?"none":defaultSidebarImg,
   popover:sZero?(hexToRgba(popoverBg,0.94)||popoverBg):surface,
   selected,
   reading:readingColor,
   readingGlass:rZero?"none":"linear-gradient(165deg,"+readingTop+","+readingBot+")",
   readingBlur:rZero?"none":"blur(12px)",
   workspaceVeil,
   hover:hexToRgba(p.accentColor,dark?0.16:0.15)||"#b494e526",
   glass:cZero?"none":"linear-gradient(165deg,"+composerTop+","+composerBot+")",
   composerBlur:cZero?"none":"blur(12px)",
   chromeBlur:sZero?"none":"blur(12px)",
   accent:p.accentColor,
   accentSoft:hexToRgba(p.accentColor,0.16)||"#a88ee51f",
   border,
   baseBg:p.workspaceBg,
   cardBg:cardColor,
   chromeBg:chromeColor,
   adaptiveBg:p.workspaceBg,
   rootVars:{
    "--background":p.workspaceBg,
    "--card":cardColor,
    "--popover":popoverBg,
    "--muted":mutedBg,
    "--secondary":secondaryBg,
    "--sidebar":surface,
    "--sidebar-muted":selected,
    "--border":border,
    "--ring":p.accentColor,
   },
   nativeTokens:{
    "--background":p.workspaceBg,
    "--foreground":fg,
    "--primary":p.accentColor,
    "--primary-foreground":dark?"#110f1a":"#ffffff",
    "--secondary":secondaryBg,
    "--secondary-foreground":fg,
    "--muted":mutedBg,
    "--muted-foreground":mutedFg,
    "--border":border,
    "--card":cardColor,
    "--card-border":border,
    "--sidebar":surface,
    "--sidebar-secondary":sZero?"transparent":mixHex(p.sidebarBg,dark?12:-6),
    "--sidebar-muted":selected,
    "--placeholder":dark?"#8b83a3":"#7e7299",
    "--link":p.accentColor,
    "--error":dark?"#f87171":"#dc2626",
    "--warning":dark?"#fbbf24":"#d97706",
    "--success":dark?"#34d399":"#059669",
    "--code-foreground":dark?"#e2daf8":"#2e2246",
    "--focus-ring-color":p.accentColor,
    "--popover":popoverBg,
    "--ring":p.accentColor,
   },
   textColorEnabled:Boolean(p.textColorEnabled&&p.textColor),
   textColor:p.textColor||null,
  };
 }

 const NATIVE_TOKEN_KEYS=[
  "--background","--foreground","--primary","--primary-foreground","--secondary","--secondary-foreground",
  "--muted","--muted-foreground","--border","--card","--card-border","--sidebar","--sidebar-secondary",
  "--sidebar-muted","--placeholder","--link","--error","--warning","--success","--code-foreground",
  "--focus-ring-color","--popover","--ring",
 ];
 const PALETTE_BODY_PROPS=["--agy-ui-surface","--agy-ui-sidebar-bg-img","--agy-ui-popover","--agy-ui-selected","--agy-ui-reading","--agy-ui-reading-glass","--agy-reading-blur","--agy-ui-hover","--agy-ui-glass","--agy-composer-blur","--agy-chrome-blur","--agy-ui-accent","--agy-ui-accent-soft","--agy-ui-border","--agy-dream-base-bg","--agy-ui-text"];
 const PALETTE_ROOT_PROPS=["--background","--card","--popover","--muted","--secondary","--sidebar","--sidebar-muted","--border","--ring","--foreground"];
 function applyPalette(){
  const wallOn=isWallpaperLayerOn();
  const pal=resolvePalette(wallOn);
  variable(document.body,"--agy-ui-surface",pal.surface);
  variable(document.body,"--agy-ui-sidebar-bg-img",pal.sidebarBgImg||"none");
  variable(document.body,"--agy-ui-popover",pal.popover||pal.surface);
  variable(document.body,"--agy-ui-selected",pal.selected);
  variable(document.body,"--agy-ui-reading",pal.reading);
  variable(document.body,"--agy-ui-reading-glass",pal.readingGlass);
  variable(document.body,"--agy-reading-blur",pal.readingBlur||"none");
  variable(document.body,"--agy-ui-hover",pal.hover);
  variable(document.body,"--agy-ui-glass",pal.glass);
  variable(document.body,"--agy-composer-blur",pal.composerBlur||"none");
  variable(document.body,"--agy-chrome-blur",pal.chromeBlur||"none");
  variable(document.body,"--agy-ui-accent",pal.accent);
  variable(document.body,"--agy-ui-accent-soft",pal.accentSoft);
  variable(document.body,"--agy-ui-border",pal.border);
  variable(document.body,"--agy-dream-base-bg",pal.baseBg);
  for(const [name,value] of Object.entries(pal.rootVars))variable(root,name,value);
  for(const [name,value] of Object.entries(pal.nativeTokens))variable(document.documentElement,name,value,"important");
  if(pal.textColorEnabled&&pal.textColor){
   variable(document.body,"--agy-ui-text",pal.textColor);
   variable(root,"--foreground",pal.textColor,"important");
   document.documentElement.classList.add("agy-custom-text");
  }else{
   document.documentElement.classList.remove("agy-custom-text");
   restoreStyleProp(root,"--foreground");
  }
  layer.style.backgroundColor=config.fit==="adaptive"?pal.adaptiveBg:"transparent";
  layer.style.setProperty("--agy-dream-veil",pal.workspaceVeil||"none");
  for(const el of root.querySelectorAll("[data-agy-dream-card]"))variable(el,"--agy-dream-card-bg",pal.cardBg);
  for(const el of root.querySelectorAll("[data-agy-dream-chrome]"))variable(el,"--agy-dream-chrome-bg",pal.chromeBg);
  if(holeElSet.size>0)syncBrowserHoleCutout();
 }
 function clearPaletteStyles(){
  layer.style.removeProperty("--agy-dream-veil");
  for(const prop of PALETTE_BODY_PROPS)restoreStyleProp(document.body,prop);
  for(const prop of PALETTE_ROOT_PROPS)restoreStyleProp(root,prop);
  for(const prop of NATIVE_TOKEN_KEYS)restoreStyleProp(document.documentElement,prop);
  if(holeElSet.size>0)syncBrowserHoleCutout();
 }

 function removeWillowHomeGlow(){
  const node=document.getElementById?document.getElementById("agy-willow-home-glow"):[...document.body.children].find(c=>c.id==="agy-willow-home-glow");
  node?.remove?.();
 }
 function syncWillowHomeGlow(scope){
  if(!active||!config.willowHomeGlowEnabled||config.performanceGuardEnabled||document.hidden){removeWillowHomeGlow();return;}
  if(scope&&scope.querySelector?.("[role=article],[data-message-author-role]")){removeWillowHomeGlow();return;}
  const welcome=scope?.querySelector?.("[data-agy-dream-welcome],[data-testid='home-greeting']")||findWelcomeDiv(scope);
  if(!welcome){removeWillowHomeGlow();return;}
  let glow=document.getElementById?document.getElementById("agy-willow-home-glow"):[...document.body.children].find(c=>c.id==="agy-willow-home-glow");
  if(!glow){
   glow=document.createElement("div");
   glow.id="agy-willow-home-glow";
   glow.setAttribute("data-agy-tools-ui","1");
   glow.setAttribute("aria-hidden","true");
   document.body.append(glow);
  }
  const r=welcome.getBoundingClientRect?.();
  if(r&&r.width>0){
   glow.style.left=Math.round(r.left+r.width/2)+"px";
   glow.style.top=Math.max(40,Math.round(r.top-40))+"px";
  }
 }
 function syncWillowStreamReveal(scope){
  const docEl=document.documentElement;
  if(!active||!config.willowStreamRevealEnabled||config.performanceGuardEnabled){
   docEl.classList.remove("agy-willow-stream-reveal");
   streamRevealSeeded=false;
   return;
  }
  docEl.classList.add("agy-willow-stream-reveal");
  const rootScope=scope||document.querySelector(".agy-sheet")||root;
  if(!rootScope||typeof rootScope.querySelectorAll!=="function")return;
  const containers=rootScope.querySelectorAll("[data-message-author-role='assistant'],[data-testid='planner-response-text'],[role='article'],.markdown-body,.prose");
  const isInitialSeed=!streamRevealSeeded;
  streamRevealSeeded=true;
  for(const box of containers){
   if(!box||hasClosest(box,"[data-agy-tools-ui],#agy-dream-wallpaper-v2,.surface-composer,[data-testid='agent-input-box']"))continue;
   const roleAttr=String(box.getAttribute?.("data-message-author-role")||"").toLowerCase();
   if(roleAttr==="user")continue;
   for(const blk of box.querySelectorAll("p,li,pre,blockquote,h1,h2,h3,h4,table")){
    if(revealedStreamNodes.has(blk))continue;
    revealedStreamNodes.add(blk);
    if(!isInitialSeed&&!blk.hasAttribute?.("data-agy-stream-reveal")){
     blk.setAttribute("data-agy-stream-reveal","1");
    }
   }
  }
 }
 function isNightLampActiveLocal(nowDate){
  const d=nowDate instanceof Date?nowDate:new Date(nowDate||Date.now());
  const h=d.getHours();
  return h>=23||h<5;
 }
 function shortenModelPillLocal(fullName){
  const raw=String(fullName||"");
  const name=raw.replace(/\s+/g," ").trim();
  if(!name)return raw;
  const vendorRules=[
   {pattern:/^Claude\s+(Opus|Sonnet|Haiku)\s+([\d.]+).*$/i,replace:"$1 $2"},
   {pattern:/^GPT-OSS\b.*$/i,replace:"GPT-OSS"},
  ];
  for(const rule of vendorRules){
   if(rule.pattern.test(name))return name.replace(rule.pattern,rule.replace).trim();
  }
  return name.replace(/\bGemini\s+/gi,"").replace(/\s+Extended$/i,"").trim();
 }
 function getByIdSafe(id){
  if(typeof document.getElementById==="function")return document.getElementById(id);
  if(typeof document.querySelector==="function"){const q=document.querySelector("#"+id);if(q)return q;}
  return [...(document.body?.children||[]),...(document.documentElement?.children||[])].find(c=>c&&c.id===id)||null;
 }
 function qAllSafe(ctx,sel){
  return ctx&&typeof ctx.querySelectorAll==="function"?ctx.querySelectorAll(sel):[];
 }
 function findHomeContainer(scopeRoot){
  const base=scopeRoot&&typeof scopeRoot.querySelector==="function"?scopeRoot:root;
  const welcome=getByIdSafe("agy-dream-welcome");
  if(welcome&&welcome.parentElement)return welcome.parentElement;
  const named=base&&typeof base.querySelector==="function"?base.querySelector('[data-testid="welcome-screen"],.welcome-page,.home-screen,.empty-state'):null;
  if(named)return named;
  for(const h of qAllSafe(base,"h1,h2")){
   if(GREETING_RE.test(h.textContent||"")&&h.parentElement)return h.parentElement;
  }
  return null;
 }
 function clearOpticalRims(){
  if(rimRafId){cancelAnimationFrame(rimRafId);rimRafId=0;}
  for(const el of litRimEls){
   if(el&&el.isConnected){
    el.removeAttribute("data-agy-rim-lit");
    el.style.removeProperty("--agy-rim-x");
    el.style.removeProperty("--agy-rim-y");
    el.style.removeProperty("--agy-rim-alpha");
   }
  }
  litRimEls.clear();
  activeRimTarget=null;
 }
 function detachRimPointerHandlers(){
  if(rimMoveHandler){window.removeEventListener("pointermove",rimMoveHandler,true);rimMoveHandler=null;}
  if(rimLeaveHandler){window.removeEventListener("pointerleave",rimLeaveHandler,true);rimLeaveHandler=null;}
  clearOpticalRims();
 }
 function removeHomeCrystalEmblem(){
  detachRimPointerHandlers();
  const el=getByIdSafe("agy-home-crystal-emblem");
  if(el)el.remove();
 }
 function flushRimLighting(homeContainer){
  rimRafId=0;
  if(!active||config.performanceGuardEnabled||document.hidden)return;
  if(rimPtrX<-900||rimPtrY<-900){clearOpticalRims();return;}
  const emblem=getByIdSafe("agy-home-crystal-emblem");
  if(emblem&&emblem.isConnected){
   const r=emblem.getBoundingClientRect();
   const dx=(rimPtrX-(r.left+r.width/2))/Math.max(120,innerWidth*0.35);
   const dy=(rimPtrY-(r.top+r.height/2))/Math.max(120,innerHeight*0.35);
   const clx=Math.max(-1,Math.min(1,dx)),cly=Math.max(-1,Math.min(1,dy));
   emblem.style.setProperty("--agy-gem-rx",`${(-cly*14).toFixed(2)}deg`);
   emblem.style.setProperty("--agy-gem-ry",`${(clx*18).toFixed(2)}deg`);
   emblem.style.setProperty("--agy-gem-gx",`${(50+clx*28).toFixed(1)}%`);
   emblem.style.setProperty("--agy-gem-gy",`${(50+cly*28).toFixed(1)}%`);
   emblem.style.setProperty("--agy-gem-cx",`${(clx*8).toFixed(1)}px`);
   emblem.style.setProperty("--agy-gem-cy",`${(cly*8).toFixed(1)}px`);
  }
  const scope=homeContainer&&homeContainer.isConnected?homeContainer:findHomeContainer(root);
  if(!scope)return;
  const cards=qAllSafe(scope,'button,[role="button"],.welcome-card,.agy-welcome-card');
  const nextLit=new Set();
  let checked=0;
  for(const card of cards){
   if(checked>=28)break;
   if(card.id==="agy-home-crystal-emblem"||(typeof card.closest==="function"&&card.closest("#agy-dream-stage,.agy-sheet,pre,code")))continue;
   const rect=card.getBoundingClientRect();
   if(rect.width<44||rect.height<28)continue;
   checked++;
   const cx=Math.max(rect.left,Math.min(rimPtrX,rect.right));
   const cy=Math.max(rect.top,Math.min(rimPtrY,rect.bottom));
   const dist=Math.hypot(rimPtrX-cx,rimPtrY-cy);
   if(dist<=160){
    const alpha=Math.max(0.08,1-dist/160);
    card.setAttribute("data-agy-rim-lit","1");
    card.style.setProperty("--agy-rim-x",`${Math.round(rimPtrX-rect.left)}px`);
    card.style.setProperty("--agy-rim-y",`${Math.round(rimPtrY-rect.top)}px`);
    card.style.setProperty("--agy-rim-alpha",alpha.toFixed(2));
    nextLit.add(card);
   }
  }
  for(const prev of [...litRimEls]){
   if(!nextLit.has(prev)){
    prev.removeAttribute("data-agy-rim-lit");
    prev.style.removeProperty("--agy-rim-x");
    prev.style.removeProperty("--agy-rim-y");
    prev.style.removeProperty("--agy-rim-alpha");
    litRimEls.delete(prev);
   }
  }
  for(const n of nextLit)litRimEls.add(n);
 }
 function syncHomeCrystalEmblem(scopeRoot){
  const enabled=Boolean(config.skinEnabled!==false&&config.hiveHomeEmblemEnabled===true);
  if(!enabled){removeHomeCrystalEmblem();return;}
  const homeContainer=findHomeContainer(scopeRoot);
  if(!homeContainer){removeHomeCrystalEmblem();return;}
  let emblem=getByIdSafe("agy-home-crystal-emblem");
  if(!emblem){
   emblem=document.createElement("div");
   emblem.id="agy-home-crystal-emblem";
   emblem.setAttribute("role","button");
   emblem.setAttribute("tabindex","0");
   emblem.setAttribute("title","Antigravity Star Crystal");
   const stage=document.createElement("div");
   stage.className="agy-hce-stage";
   const caustic=document.createElement("div");
   caustic.className="agy-hce-caustic";
   const img=document.createElement("img");
   img.className="agy-hce-gem";
   img.alt="Star Crystal";
   img.draggable=false;
   img.onerror=()=>{img.style.display="none";};
   const lbl=document.createElement("div");
   lbl.className="agy-hce-label";
   lbl.textContent="Antigravity Star";
   stage.append(caustic,img);
   emblem.append(stage,lbl);
   if(typeof emblem.addEventListener==="function"){
    emblem.addEventListener("click",()=>{
     emblem.classList.add("is-sparkling");
     setTimeout(()=>emblem.classList.remove("is-sparkling"),360);
     if(window.__AGY_HIVE_EGG_API__&&typeof window.__AGY_HIVE_EGG_API__.onHomeEmblemTap==="function"){
      try{window.__AGY_HIVE_EGG_API__.onHomeEmblemTap();}catch{}
     }
    });
   }
   const anchor=getByIdSafe("agy-dream-welcome")||homeContainer.firstElementChild;
   if(anchor&&anchor.parentElement===homeContainer&&typeof homeContainer.insertBefore==="function")homeContainer.insertBefore(emblem,anchor);
   else if(typeof homeContainer.prepend==="function")homeContainer.prepend(emblem);
   else homeContainer.append(emblem);
  }
  const gemImg=typeof emblem.querySelector==="function"?emblem.querySelector(".agy-hce-gem"):null;
  if(gemImg){
   const origin=String(config.mediaOrigin||"").replace(/\/+$/,"");
   const token=encodeURIComponent(String(config.mediaToken||""));
   const file=dark?"home-star-gem-dark.png":"home-star-gem-light.png";
   const nextSrc=origin?`${origin}/hive-sprites/${file}?token=${token}`:"";
   if(nextSrc&&gemImg.getAttribute("src")!==nextSrc){
    gemImg.style.display="";
    gemImg.setAttribute("src",nextSrc);
   }else if(!nextSrc){
    gemImg.style.display="none";
   }
  }
  if(!rimMoveHandler&&!config.performanceGuardEnabled){
   activeRimTarget=homeContainer;
   rimMoveHandler=(ev)=>{
    rimPtrX=ev.clientX;
    rimPtrY=ev.clientY;
    const now=Date.now();
    if(!rimRafId&&now-lastRimFlushAt>=48){
     lastRimFlushAt=now;
     rimRafId=requestAnimationFrame(()=>flushRimLighting(activeRimTarget));
    }
   };
   rimLeaveHandler=()=>{rimPtrX=-9999;rimPtrY=-9999;clearOpticalRims();};
   window.addEventListener("pointermove",rimMoveHandler,true);
   window.addEventListener("pointerleave",rimLeaveHandler,true);
  }else if(config.performanceGuardEnabled){
   detachRimPointerHandlers();
  }
 }
 function removeNightLamp(){
  if(nightLampTimer){clearInterval(nightLampTimer);nightLampTimer=null;}
  const lamp=getByIdSafe("agy-night-lamp-layer");
  if(lamp)lamp.remove();
 }
 function syncNightLamp(){
  const enabled=Boolean(config.skinEnabled!==false&&config.hiveNightLampEnabled===true);
  if(!enabled){removeNightLamp();return;}
  if(!nightLampTimer){
   nightLampTimer=setInterval(()=>{if(active)syncNightLamp();},60000);
  }
  const show=Boolean(config.hiveNightLampForcePreview===true||isNightLampActiveLocal());
  const existing=getByIdSafe("agy-night-lamp-layer");
  if(!show){if(existing)existing.remove();return;}
  if(!existing&&document.documentElement){
   const lamp=document.createElement("div");
   lamp.id="agy-night-lamp-layer";
   lamp.setAttribute("aria-hidden","true");
   lamp.setAttribute("data-active","1");
   document.documentElement.append(lamp);
  }
 }
 function removeCodeBlockFold(){
  for(const bar of qAllSafe(document,".agy-code-sticky-bar"))bar.remove();
  for(const pre of qAllSafe(document,"pre.agy-code-collapsed,[data-agy-fold-bound]")){
   pre.classList.remove("agy-code-collapsed");
   pre.removeAttribute("data-agy-fold-bound");
  }
 }
 function syncCodeBlockFold(scopeRoot,incrementalScopes=null){
  if(config.skinEnabled===false||config.hiveCodeFoldEnabled!==true){
   removeCodeBlockFold();
   return;
  }
  const scope=scopeRoot&&typeof scopeRoot.querySelectorAll==="function"?scopeRoot:root;
  const pres=Array.isArray(incrementalScopes)&&incrementalScopes.length?querySelfAndAll(incrementalScopes,"pre"):qAllSafe(scope,"pre");
  let processed=0;
  for(const pre of pres){
   if(processed>=120)break;
   if(typeof pre.closest==="function"&&pre.closest(".monaco-editor,.cm-editor,.xterm,.agy-sheet,#agy-dream-stage"))continue;
   if(pre.getAttribute("data-agy-fold-bound")==="1"&&pre.querySelector(".agy-code-sticky-bar"))continue;
   const codeEl=(typeof pre.querySelector==="function"?pre.querySelector("code"):null)||pre;
   const rawText=codeEl.textContent||"";
   const lines=rawText.split("\n").length;
   if(lines<32)continue;
   processed++;
   pre.setAttribute("data-agy-fold-bound","1");
   const langClass=Array.from(codeEl.classList||[]).find((c)=>c.startsWith("language-"))||"";
   const langLabel=langClass?langClass.replace("language-","").toUpperCase():"CODE";
   const bar=document.createElement("div");
   bar.className="agy-code-sticky-bar";
   const meta=document.createElement("span");
   meta.textContent=`${langLabel} · ${lines} 行`;
   const actions=document.createElement("div");
   actions.className="agy-code-bar-actions";
   const foldBtn=document.createElement("button");
   foldBtn.type="button";
   foldBtn.className="agy-code-fold-btn";
   foldBtn.textContent="折叠";
   foldBtn.addEventListener("click",(e)=>{
    e.stopPropagation();
    const collapsed=pre.classList.toggle("agy-code-collapsed");
    foldBtn.textContent=collapsed?`展开 (${lines}行)`:"折叠";
   });
   const copyBtn=document.createElement("button");
   copyBtn.type="button";
   copyBtn.className="agy-code-copy-btn";
   copyBtn.textContent="复制";
   copyBtn.addEventListener("click",(e)=>{
    e.stopPropagation();
    const src=codeEl===pre?rawText:(codeEl.textContent||"");
    if(navigator.clipboard&&typeof navigator.clipboard.writeText==="function"){
     navigator.clipboard.writeText(src).catch(()=>{});
    }
    copyBtn.textContent="已复制";
    setTimeout(()=>{if(copyBtn.isConnected)copyBtn.textContent="复制";},1200);
   });
   actions.append(foldBtn,copyBtn);
   bar.append(meta,actions);
   if(typeof pre.prepend==="function")pre.prepend(bar);
   else pre.append(bar);
  }
 }
 function restoreWillowShortModelPill(){
  for(const [node,orig] of savedPillNodes.entries()){
   if(node&&node.isConnected&&node.nodeValue!==orig){
    node.nodeValue=orig;
   }
  }
  savedPillNodes.clear();
  for(const el of qAllSafe(document,"[data-agy-short-pill]"))el.removeAttribute("data-agy-short-pill");
 }
 function syncWillowShortModelPill(){
  if(config.skinEnabled===false||config.willowShortModelPillEnabled!==true){
   restoreWillowShortModelPill();
   return;
  }
  if(typeof document.createTreeWalker!=="function")return;
  const MODEL_TEXT_RE=/^(?:Gemini\s+.+|Claude\s+(?:Opus|Sonnet|Haiku)\s+[\d.].*|GPT-OSS.*)$/i;
  const targets=qAllSafe(document,'.surface-composer button,[data-testid="agent-input-box"] button,header button,[data-testid="model-selector-trigger"],[data-testid*="model" i]');
  for(const el of targets){
   if(typeof el.closest==="function"&&el.closest(".monaco-editor,.cm-editor,pre,code,[role='menu'],[role='listbox'],.agy-sheet,#agy-dream-stage"))continue;
   const full=(el.textContent||"").replace(/\s+/g," ").trim();
   if(!full||full.length>64||!MODEL_TEXT_RE.test(full))continue;
   const compact=shortenModelPillLocal(full);
   if(!compact||compact===full)continue;
   const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
   let n;
   while((n=walker.nextNode())){
    const cur=(n.nodeValue||"").trim();
    if(cur&&MODEL_TEXT_RE.test(cur)){
     if(!savedPillNodes.has(n))savedPillNodes.set(n,n.nodeValue);
     n.nodeValue=n.nodeValue.replace(cur,shortenModelPillLocal(cur));
     el.setAttribute("data-agy-short-pill","1");
     break;
    }
   }
  }
 }
 function buildLocalForkSeed(turns,upToIndex){
  const list=Array.isArray(turns)?turns:[];
  const endIdx=Number.isInteger(upToIndex)&&upToIndex>=0?Math.min(upToIndex,list.length-1):list.length-1;
  const slice=list.slice(0,Math.max(0,endIdx+1));
  if(!slice.length)return "";
  const body=slice.map((t)=>`### Turn ${t.index||""} (${t.role==="user"?"User":"Assistant"})\n${t.text}`).join("\n\n");
  return `# 🌿 Forked Conversation Seed (Turn ${slice.length}/${list.length})\n\n${body}\n\n---\nPlease continue from Turn ${slice.length} above.`;
 }
 function startNewChatAndSeed(seedPrompt){
  const prompt=String(seedPrompt||"").trim();
  if(!prompt)return{ok:false,reason:"empty-seed"};
  let startedNewChat=false;
  const btns=qAllSafe(document,'[data-testid*="new-chat" i],[data-testid*="new-conversation" i],[aria-label*="New Conversation" i],[aria-label*="New Chat" i],button,[role="button"]');
  for(const b of btns){
   if(typeof b.closest==="function"&&b.closest("[data-agy-tools-ui],pre,code"))continue;
   const lbl=((b.getAttribute?.("aria-label")||"")+" "+(b.textContent||"")).trim();
   if(/\b(?:new conversation|new chat)\b|新建对话|新对话/i.test(lbl)){
    try{b.click?.();startedNewChat=true;}catch{}
    break;
   }
  }
  const ins=insertPrompt(prompt,{mode:"replace"});
  if(!ins?.ok&&navigator.clipboard&&typeof navigator.clipboard.writeText==="function"){
   navigator.clipboard.writeText(prompt).catch(()=>{});
  }
  return{ok:Boolean(ins?.ok||startedNewChat),seeded:Boolean(ins?.ok),startedNewChat,insertResult:ins};
 }
 function forkFromTurn(turnIndex=-1,opts={}){
  const customSeed=typeof opts?.seedPrompt==="string"&&opts.seedPrompt.trim()?opts.seedPrompt.trim():"";
  const turns=extractConversation();
  const seed=customSeed||buildLocalForkSeed(turns,turnIndex);
  if(!seed)return{ok:false,reason:"no-turns"};
  const res=startNewChatAndSeed(seed);
  return{...res,turnCount:turns.length};
 }
 function injectEnhancedCompact(promptText){
  const text=String(promptText||"").trim()||[
   "/compact",
   "请基于当前完整会话历史执行高密度 <CONTEXT_SUMMARY> 结构化压缩，保留：",
   "1. Goal & Decisions 2. Files & Code Anchors 3. Pitfalls & Redlines 4. Status & Baseline 5. Next Action",
  ].join("\n");
  const ins=insertPrompt(text,{mode:"replace"});
  return{ok:Boolean(ins?.ok),charCount:text.length,insertResult:ins};
 }
 let forkDrawerOpen=false;
 let forkKeyHandler=null;
 function closeForkPopover(){
  const p=getByIdSafe("agy-fork-popover");
  if(p)p.remove();
  if(forkKeyHandler&&typeof document.removeEventListener==="function"){
   document.removeEventListener("keydown",forkKeyHandler);
  }
  forkKeyHandler=null;
 }
 function openForkPopover(btnEl,turnObj){
  closeForkPopover();
  const pop=document.createElement("div");
  pop.id="agy-fork-popover";
  pop.setAttribute("data-agy-tools-ui","1");
  let selectedStrategy=config.forkChatWorktreeDefault?"worktree":"verbatim";

  const head=document.createElement("div");
  head.className="agy-fp-head";
  const title=document.createElement("span");
  title.textContent="🌿 分叉至此 · Turn "+turnObj.index;
  const closeBtn=document.createElement("button");
  closeBtn.type="button";
  closeBtn.className="agy-fp-close";
  closeBtn.textContent="✕";
  closeBtn.addEventListener("click",(e)=>{e.stopPropagation();closeForkPopover();});
  head.append(title,closeBtn);

  const labelInput=document.createElement("input");
  labelInput.id="agy-fork-label-input";
  labelInput.className="agy-fp-input";
  labelInput.type="text";
  labelInput.placeholder="分支名称（可选，如：auth-fix）";

  const stratsWrap=document.createElement("div");
  stratsWrap.className="agy-fp-strats";
  const stratButtons=[];
  const choices=[
   ["verbatim","📄 原样继承 (完整日志 + 修改文件)"],
   ["compact-checkpoint","⚗️ 省流检查点 (高密度摘要)"],
   ["worktree","🌿 Git Worktree 隔离工作区分支"],
  ];
  for(const [sid,lbl] of choices){
   const sb=document.createElement("button");
   sb.type="button";
   sb.className="agy-fp-strat";
   sb.setAttribute("data-agy-fork-strat",sid);
   sb.setAttribute("aria-pressed",String(sid===selectedStrategy));
   sb.textContent=lbl;
   sb.addEventListener("click",(e)=>{
    e.stopPropagation();
    selectedStrategy=sid;
    for(const other of stratButtons)other.setAttribute("aria-pressed",String(other.getAttribute("data-agy-fork-strat")===selectedStrategy));
   });
   stratButtons.push(sb);
   stratsWrap.appendChild(sb);
  }

  const confirmBtn=document.createElement("button");
  confirmBtn.id="agy-fork-confirm-btn";
  confirmBtn.type="button";
  confirmBtn.className="agy-fp-submit";
  confirmBtn.textContent="创建分支会话 →";
  confirmBtn.addEventListener("click",(e)=>{
   e.stopPropagation();
   const all=extractConversation();
   const anchorText=String(turnObj.preview||turnObj.text||"").slice(0,120);
   const label=String(labelInput.value||"").trim()||("turn-"+turnObj.index);
   emitHostAction({type:"fork-chat",turnIndex:Math.max(0,turnObj.index-1),anchorText,turns:all,strategy:selectedStrategy,label,useWorktree:selectedStrategy==="worktree"});
   closeForkPopover();
  });

  pop.append(head,labelInput,stratsWrap,confirmBtn);
  const r=btnEl.getBoundingClientRect?btnEl.getBoundingClientRect():{left:80,top:80,bottom:110};
  const px=Math.max(12,Math.min(Math.max(12,(innerWidth||1200)-312),Math.round(r.left||80)));
  const py=Math.max(12,Math.min(Math.max(12,(innerHeight||760)-260),Math.round((r.bottom||r.top||80)+6)));
  pop.style.left=px+"px";
  pop.style.top=py+"px";
  document.body?.appendChild(pop);

  forkKeyHandler=(ev)=>{if(ev.key==="Escape")closeForkPopover();};
  if(typeof document.addEventListener==="function")document.addEventListener("keydown",forkKeyHandler);
 }
 function renderForkTreeDrawer(){
  const existing=getByIdSafe("agy-fork-tree-drawer");
  if(!forkDrawerOpen||config.skinEnabled===false||config.forkChatEnabled!==true){
   if(existing)existing.remove();
   return;
  }
  const drawer=existing||document.createElement("div");
  drawer.id="agy-fork-tree-drawer";
  drawer.setAttribute("data-agy-tools-ui","1");
  drawer.textContent="";
  const head=document.createElement("div");
  head.style.display="flex";head.style.justifyContent="space-between";head.style.alignItems="center";head.style.fontWeight="700";
  const hTitle=document.createElement("span");
  const nodes=Array.isArray(config.forkTreeNodes)?config.forkTreeNodes:[];
  hTitle.textContent="🌿 分支树与 Worktree ("+nodes.length+")";
  const closeB=document.createElement("button");
  closeB.type="button";closeB.textContent="✕";closeB.style.border="0";closeB.style.background="transparent";closeB.style.color="inherit";closeB.style.cursor="pointer";
  closeB.addEventListener("click",()=>{forkDrawerOpen=false;drawer.remove();});
  head.append(hTitle,closeB);
  drawer.appendChild(head);

  if(!nodes.length){
   const empty=document.createElement("div");
   empty.style.opacity="0.72";empty.style.marginTop="8px";
   empty.textContent="暂无分叉记录：点击任意回答旁的「🌿 分叉至此」可创建分支会话。";
   drawer.appendChild(empty);
  }else{
   for(const n of nodes.slice(0,20)){
    const row=document.createElement("div");
    row.className="agy-ft-node";
    if(n.parentNodeId)row.style.marginLeft="12px";
    const t=document.createElement("div");
    t.style.fontWeight="700";
    t.textContent=(n.parentNodeId?"└─ ":"• ")+(n.label||"分支")+" · Turn "+(n.turnIndex||"-");
    const sub=document.createElement("div");
    sub.style.opacity="0.76";sub.style.fontSize="10.5px";
    sub.textContent=(n.strategy||"verbatim")+(n.branchName?" · 🌿 "+n.branchName:"")+(n.status==="archived"?" · 已归档":"");
    const acts=document.createElement("div");
    acts.className="agy-ft-actions";
    const btns=[["copy","📋 复制"],["reseed","♻ 填入"]];
    if(n.worktreePath)btns.push(["open","📁 目录"],["cleanup","🧹 清理"]);
    for(const [act,txt] of btns){
     const b=document.createElement("button");
     b.type="button";b.className="agy-ft-btn";b.textContent=txt;
     b.addEventListener("click",(e)=>{e.stopPropagation();emitHostAction({type:"fork-tree-action",action:act,nodeId:n.id});});
     acts.appendChild(b);
    }
    row.append(t,sub,acts);
    drawer.appendChild(row);
   }
  }
  if(!existing)document.body?.appendChild(drawer);
 }
 function syncForkTreeUi(){
  const existingToggle=getByIdSafe("agy-fork-tree-toggle");
  if(config.skinEnabled===false||config.forkChatEnabled!==true){
   if(existingToggle)existingToggle.remove();
   forkDrawerOpen=false;
   getByIdSafe("agy-fork-tree-drawer")?.remove?.();
   return;
  }
  const nodes=Array.isArray(config.forkTreeNodes)?config.forkTreeNodes:[];
  const toggle=existingToggle||document.createElement("button");
  toggle.id="agy-fork-tree-toggle";
  toggle.type="button";
  toggle.setAttribute("data-agy-tools-ui","1");
  toggle.setAttribute("data-agy-fork-count",String(nodes.length));
  toggle.textContent="🌿 分支树 ("+nodes.length+")";
  if(!existingToggle){
   toggle.addEventListener("click",(e)=>{e.stopPropagation();forkDrawerOpen=!forkDrawerOpen;renderForkTreeDrawer();});
   document.body?.appendChild(toggle);
  }
  if(forkDrawerOpen)renderForkTreeDrawer();
 }
 function removeForkChatButtons(){
  closeForkPopover();
  forkDrawerOpen=false;
  getByIdSafe("agy-fork-tree-toggle")?.remove?.();
  getByIdSafe("agy-fork-tree-drawer")?.remove?.();
  for(const b of qAllSafe(document,".agy-fork-turn-btn"))b.remove();
  for(const el of qAllSafe(document,"[data-agy-fork-bound]"))el.removeAttribute("data-agy-fork-bound");
 }
 function syncForkChatButtons(scopeRoot){
  if(config.skinEnabled===false||config.forkChatEnabled!==true){
   removeForkChatButtons();
   return;
  }
  syncForkTreeUi();
  const turns=collectTurnNodes(scopeRoot||(typeof document.querySelector==="function"?document.querySelector(".agy-sheet"):null)||root);
  for(const t of turns){
   const box=t.el;
   if(!box||!box.isConnected||box.getAttribute?.("data-agy-fork-bound")==="1")continue;
   if(typeof box.querySelector==="function"&&box.querySelector(".agy-fork-turn-btn"))continue;
   box.setAttribute("data-agy-fork-bound","1");
   const btn=document.createElement("button");
   btn.type="button";
   btn.className="agy-fork-turn-btn";
   btn.textContent="🌿 分叉至此";
   btn.title="Fork Chat from Turn "+t.index;
   const turnIndex=t.index;
   const turnPreview=String(t.text||"").slice(0,120);
   btn.addEventListener("click",(e)=>{
    e.stopPropagation();
    const liveText=box.isConnected?String(box.textContent||"").trim():turnPreview;
    openForkPopover(btn,{index:turnIndex,preview:liveText.slice(0,120),el:box});
   });
   box.append(btn);
  }
 }
 function removeEnhancedCompact(){
  const bar=getByIdSafe("agy-compact-preview-bar");
  if(bar)bar.remove();
 }
 function removeClaudeDesktopChrome(){
  restoreTrackedAttr(document.documentElement,"data-agy-cc-has-bc");
  for(const id of ["agy-cc-sidebar-topbar","agy-cc-breadcrumb","agy-cc-context-ring"]){
   getByIdSafe(id)?.remove?.();
  }
  for(const el of qAllSafe(document,"[data-agy-cc-diff]"))restoreTrackedAttr(el,"data-agy-cc-diff");
  for(const el of qAllSafe(document,"[data-agy-cc-single-tier]"))restoreTrackedAttr(el,"data-agy-cc-single-tier");
  for(const el of qAllSafe(document,"[data-agy-cc-two-tier-card]"))restoreTrackedAttr(el,"data-agy-cc-two-tier-card");
  for(const el of qAllSafe(document,"[data-agy-cc-unread]"))restoreTrackedAttr(el,"data-agy-cc-unread");
 }
 function removeWorkspacePresetMarks(){
  restoreTrackedAttr(document.documentElement,"data-agy-workspace-preset");
  for(const el of qAllSafe(document,"[data-agy-cc-role]"))restoreTrackedAttr(el,"data-agy-cc-role");
  removeClaudeDesktopChrome();
 }
 function ensureClaudeSidebarTopbar(sidebarEl){
  const nativeMenuBar=document.querySelector('[data-testid="title-menu-bar"]');
  let nbVisible=false;
  if(nativeMenuBar&&nativeMenuBar.isConnected&&!hasClosest(nativeMenuBar,"[data-agy-tools-ui]")){
   const nbr=nativeMenuBar.getBoundingClientRect?.();
   nbVisible=!nbr||(nbr.width>0&&nbr.height>0);
  }
  let targetParent=null;
  let inlineMode=false;
  if(nbVisible){
   targetParent=nativeMenuBar;
   inlineMode=true;
  }else if(sidebarEl&&sidebarEl.isConnected){
   let sbFlexDir="";
   try{sbFlexDir=String(getComputedStyle(sidebarEl)?.flexDirection||"");}catch{}
   if(sbFlexDir==="row")return;
   targetParent=sidebarEl;
   inlineMode=false;
  }
  if(!targetParent)return;
  let bar=getByIdSafe("agy-cc-sidebar-topbar");
  const wantMode=inlineMode?"1":"0";
  if(bar&&(bar.getAttribute("data-agy-cc-inline-titlebar")||"0")!==wantMode){
   bar.remove?.();
   bar=null;
  }
  if(!bar){
   bar=document.createElement("div");
   bar.id="agy-cc-sidebar-topbar";
   bar.setAttribute("data-agy-tools-ui","1");
   bar.setAttribute("data-agy-cc-inline-titlebar",wantMode);
   if(!inlineMode){
    const navGrp=document.createElement("div");
    navGrp.className="agy-cc-nav-group";
    navGrp.setAttribute("data-agy-tools-ui","1");

    const collapseBtn=document.createElement("button");
    collapseBtn.type="button";collapseBtn.className="agy-cc-icon-btn";collapseBtn.setAttribute("data-agy-tools-ui","1");
    collapseBtn.title="收起/展开侧栏";collapseBtn.textContent="◫";
    collapseBtn.addEventListener("click",(e)=>{
     e.stopPropagation();
     const real=document.querySelector('[data-testid="sidebar-toggle"],[data-testid="qa-collapse-sidebar"]');
     if(real&&typeof real.click==="function")real.click();
    });

    const backBtn=document.createElement("button");
    backBtn.type="button";backBtn.className="agy-cc-icon-btn";backBtn.setAttribute("data-agy-tools-ui","1");
    backBtn.title="后退";backBtn.textContent="←";
    backBtn.addEventListener("click",(e)=>{e.stopPropagation();try{window.history?.back?.();}catch{}});

    const fwdBtn=document.createElement("button");
    fwdBtn.type="button";fwdBtn.className="agy-cc-icon-btn";fwdBtn.setAttribute("data-agy-tools-ui","1");
    fwdBtn.title="前进";fwdBtn.textContent="→";
    fwdBtn.addEventListener("click",(e)=>{e.stopPropagation();try{window.history?.forward?.();}catch{}});
    navGrp.append(collapseBtn,backBtn,fwdBtn);
    bar.append(navGrp);
   }

   const seg=document.createElement("div");
   seg.className="agy-cc-mode-seg";seg.setAttribute("data-agy-tools-ui","1");
   const chatBtn=document.createElement("button");
   chatBtn.type="button";chatBtn.className="agy-cc-mode-btn";chatBtn.setAttribute("data-agy-tools-ui","1");
   chatBtn.setAttribute("data-cc-mode","chat");chatBtn.setAttribute("aria-pressed","true");
   chatBtn.title="对话视图";chatBtn.textContent="💬";
   const codeBtn=document.createElement("button");
   codeBtn.type="button";codeBtn.className="agy-cc-mode-btn";codeBtn.setAttribute("data-agy-tools-ui","1");
   codeBtn.setAttribute("data-cc-mode","code");codeBtn.setAttribute("aria-pressed","false");
   codeBtn.title="代码与编辑器视图";codeBtn.textContent="</>";

   const switchMode=(mode)=>{
    chatBtn.setAttribute("aria-pressed",mode==="chat"?"true":"false");
    codeBtn.setAttribute("aria-pressed",mode==="code"?"true":"false");
    if(mode==="code"){
     const target=document.querySelector('[data-testid="open-editor-single"],[data-testid="toggle-aux-sidebar"],[data-testid="open-editor-multi"]');
     if(target&&typeof target.click==="function")target.click();
    }else{
     const target=document.querySelector('[data-testid="toggle-aux-sidebar"],[data-testid="conversation-view"]');
     if(target&&typeof target.click==="function"&&target.getAttribute?.("data-testid")==="toggle-aux-sidebar")target.click();
    }
   };
   chatBtn.addEventListener("click",(e)=>{e.stopPropagation();switchMode("chat");});
   codeBtn.addEventListener("click",(e)=>{e.stopPropagation();switchMode("code");});
   seg.append(chatBtn,codeBtn);
   bar.append(seg);
  }
  if(bar.parentElement!==targetParent){
   if(inlineMode){
    targetParent.appendChild?.(bar);
   }else{
    if(typeof targetParent.prepend==="function")targetParent.prepend(bar);
    else if(typeof targetParent.insertBefore==="function")targetParent.insertBefore(bar,targetParent.firstChild||null);
    else targetParent.appendChild?.(bar);
   }
  }
 }
 function ensureClaudeBreadcrumb(hostContainer,wsName,convTitle,inToolbar=false){
  if(!hostContainer||!hostContainer.isConnected)return;
  let bc=getByIdSafe("agy-cc-breadcrumb");
  if(!bc){
   bc=document.createElement("div");
   bc.id="agy-cc-breadcrumb";
   bc.setAttribute("data-agy-tools-ui","1");
   const btn=document.createElement("button");
   btn.type="button";btn.className="agy-cc-bc-btn";btn.setAttribute("data-agy-tools-ui","1");
   btn.title="分支树 / 会话操作";
   const wsEl=document.createElement("span");wsEl.className="agy-cc-bc-ws";wsEl.setAttribute("data-agy-tools-ui","1");
   const sepEl=document.createElement("span");sepEl.className="agy-cc-bc-sep";sepEl.setAttribute("data-agy-tools-ui","1");sepEl.textContent="/";
   const titleEl=document.createElement("span");titleEl.className="agy-cc-bc-title";titleEl.setAttribute("data-agy-tools-ui","1");
   const caretEl=document.createElement("span");caretEl.setAttribute("data-agy-tools-ui","1");caretEl.textContent="⌄";
   btn.append(wsEl,sepEl,titleEl,caretEl);
   btn.addEventListener("click",(e)=>{
    e.stopPropagation();
    const forkBtn=getByIdSafe("agy-fork-tree-toggle");
    if(forkBtn&&typeof forkBtn.click==="function"){forkBtn.click();return;}
    const real=document.querySelector('[data-testid="conversation-more-actions"],[data-testid="conversation-kebab"]');
    if(real&&typeof real.click==="function")real.click();
   });
   bc.append(btn);
  }
  bc.setAttribute("data-agy-cc-in-toolbar",inToolbar?"1":"0");
  setTrackedAttr(document.documentElement,"data-agy-cc-has-bc","1");
  const wsNode=bc.querySelector(".agy-cc-bc-ws");
  const sepNode=bc.querySelector(".agy-cc-bc-sep");
  const titleNode=bc.querySelector(".agy-cc-bc-title");
  if(wsNode){
   wsNode.textContent=wsName||"";
   wsNode.style.display=wsName?"":"none";
  }
  if(sepNode)sepNode.style.display=wsName?"":"none";
  if(titleNode&&titleNode.textContent!==convTitle)titleNode.textContent=convTitle;
  if(bc.parentElement!==hostContainer){
   if(typeof hostContainer.prepend==="function")hostContainer.prepend(bc);
   else if(typeof hostContainer.insertBefore==="function")hostContainer.insertBefore(bc,hostContainer.firstChild||null);
   else hostContainer.appendChild?.(bc);
  }
 }
 function ensureClaudeContextRing(hostParent,pct){
  if(!hostParent||!hostParent.isConnected)return;
  const clamped=Math.max(4,Math.min(100,Math.round(Number(pct)||24)));
  let ring=getByIdSafe("agy-cc-context-ring");
  if(!ring){
   ring=document.createElement("button");
   ring.id="agy-cc-context-ring";
   ring.type="button";
   ring.setAttribute("data-agy-tools-ui","1");
   ring.addEventListener("click",(e)=>{
    e.stopPropagation();
    const real=document.querySelector('[data-testid="context-usage-indicator"]');
    if(real&&typeof real.click==="function"){real.click();return;}
    injectEnhancedCompact();
    emitHostAction({type:"enhanced-compact",turns:extractConversation()});
   });
   if(typeof document.createElementNS==="function"){
    const NS="http://www.w3.org/2000/svg";
    const svg=document.createElementNS(NS,"svg");
    svg.setAttribute("width","18");svg.setAttribute("height","18");svg.setAttribute("viewBox","0 0 20 20");
    svg.setAttribute("data-agy-tools-ui","1");
    const track=document.createElementNS(NS,"circle");
    track.setAttribute("cx","10");track.setAttribute("cy","10");track.setAttribute("r","7");
    track.setAttribute("fill","none");track.setAttribute("stroke","rgba(128,128,128,0.42)");track.setAttribute("stroke-width","2.6");
    const arc=document.createElementNS(NS,"circle");
    arc.setAttribute("cx","10");arc.setAttribute("cy","10");arc.setAttribute("r","7");
    arc.setAttribute("fill","none");arc.setAttribute("stroke","var(--cc-accent,#2563eb)");arc.setAttribute("stroke-width","2.6");
    arc.setAttribute("stroke-linecap","round");arc.setAttribute("transform","rotate(-90 10 10)");
    arc.setAttribute("stroke-dasharray","43.98");
    arc.setAttribute("class","agy-cc-ring-arc");
    svg.appendChild(track);svg.appendChild(arc);ring.appendChild(svg);
   }else{
    ring.textContent="◔";
   }
  }
  const offset=(43.98*(1-clamped/100)).toFixed(2);
  const arcEl=ring.querySelector(".agy-cc-ring-arc");
  if(arcEl)arcEl.setAttribute("stroke-dashoffset",offset);
  ring.title=`Context 已用 ${clamped}%（点击查看配额或执行 /compact）`;
  if(ring.parentElement!==hostParent)hostParent.appendChild?.(ring);
 }
 function syncWorkspacePresetDom(scopeRoot,incrementalScopes=null){
  const presetId=config.skinEnabled!==false&&typeof config.activeWorkspacePreset==="string"?config.activeWorkspacePreset.trim():"";
  if(!presetId){
   removeWorkspacePresetMarks();
   return;
  }
  setTrackedAttr(document.documentElement,"data-agy-workspace-preset",presetId);
  const structured=presetId==="claude-code-desktop";
  if(!structured){
   for(const el of qAllSafe(document,"[data-agy-cc-role]"))restoreTrackedAttr(el,"data-agy-cc-role");
   removeClaudeDesktopChrome();
   return;
  }
  if(root&&root.isConnected&&!hasClosest(root,"[data-agy-tools-ui]"))setTrackedAttr(root,"data-agy-cc-role","main");
  let primarySidebar=null;
  for(const el of qAllSafe(document,'aside.bg-sidebar,aside,nav,[role="navigation"],[data-testid="conversation-list-sidebar"],[data-testid="sidebar"]')){
   if(!el||hasClosest(el,"#agy-dream-wallpaper-v2,[data-agy-tools-ui]"))continue;
   const tid=String(el.getAttribute?.("data-testid")||"");
   if(tid==="sidebar-split")continue;
   if(el.querySelector?.('[data-testid="conversation-view"],[data-testid="conversation-view-scroll-container"],[data-main-content-body]'))continue;
   const r=el.getBoundingClientRect();
   if(r.width>0&&r.width>(innerWidth||1280)*0.42)continue;
   let flexDir="";
   try{flexDir=String(getComputedStyle(el)?.flexDirection||"");}catch{}
   if(flexDir==="row"&&el.tagName!=="NAV")continue;
   if((r.width>0&&r.width<(innerWidth||1280)*0.42&&r.height>(innerHeight||800)*0.35)||tid==="conversation-list-sidebar"||tid==="sidebar"||el.tagName==="ASIDE"){
    setTrackedAttr(el,"data-agy-cc-role","sidebar");
    if(!primarySidebar)primarySidebar=el;
   }
  }
  ensureClaudeSidebarTopbar(primarySidebar);
  if(primarySidebar){
   for(const row of qAllSafe(primarySidebar,'[data-testid="conversation-row-sidebar"],[data-testid="conversation-row-history"],[role="listitem"],.sidebar-item,.nav-pill')){
    if(!row||hasClosest(row,"[data-agy-tools-ui]"))continue;
    setTrackedAttr(row,"data-agy-cc-role","sidebar-row");
    const hasUnread=Boolean(row.querySelector?.('[data-testid="status-unread-dot"],[data-testid="attention-dot"]'));
    if(hasUnread)setTrackedAttr(row,"data-agy-cc-unread","1");
    else restoreTrackedAttr(row,"data-agy-cc-unread");
    const txtSpan=row.querySelector?.("span,p,div");
    if(txtSpan&&!hasClosest(txtSpan,"[data-agy-tools-ui],button"))setTrackedAttr(txtSpan,"data-agy-cc-role","sidebar-row-text");
   }
  }
  const scope=scopeRoot||document.querySelector(".agy-sheet")||root;
  const useInc=Array.isArray(incrementalScopes)&&incrementalScopes.length>0;
  const turns=useInc
   ?(()=>{const out=[];for(const sc of incrementalScopes){for(const t of collectTurnNodes(sc))out.push(t);if(sc?.matches?.("[data-message-author-role],[role='article'],[data-testid*='user-input'],.scroll-mt-4")&&!out.some(x=>x.el===sc)){const ra=String(sc.getAttribute?.("data-message-author-role")||"").toLowerCase(),ti=String(sc.getAttribute?.("data-testid")||"").toLowerCase();out.push({el:sc,role:(ra==="user"||ti.includes("user"))?"user":"assistant"});}}return out;})()
   :collectTurnNodes(scope);
  const readingHost=document.querySelector('[data-testid="conversation-view"]')||document.querySelector('[data-testid="conversation-view-scroll-container"]')||document.querySelector(".agy-sheet")||scope;
  const nativeBar=document.querySelector('[data-testid="pane-titlebar-toolbar"]');
  if(nativeBar&&!hasClosest(nativeBar,"[data-agy-tools-ui]"))setTrackedAttr(nativeBar,"data-agy-cc-role","native-toolbar");
  const activeRow=primarySidebar?.querySelector?.('[aria-selected="true"],[data-selected="true"],[aria-current="true"],[data-state="active"],.active')||null;
  const titleRaw=String(activeRow?.textContent||"").trim().replace(/\s+/g," ");
  const hasAnyTurn=turns.length>0||(useInc&&Boolean(scope?.querySelector?.("[data-message-author-role],[role='article'],[data-testid*='user-input'],.scroll-mt-4")));
  const hasRealSession=hasAnyTurn||Boolean(titleRaw);
  if(readingHost&&!hasClosest(readingHost,"[data-agy-tools-ui]")){
   setTrackedAttr(readingHost,"data-agy-cc-role","reading-col");
  }
  if(!document.querySelector(".agy-home")&&hasRealSession){
   const wsNode=document.querySelector('[data-testid="project-selector-trigger"],[data-testid="project-header"]');
   const cfgWs=String(config.ccWorkspaceName||"").trim();
   const cleanCfgWs=(cfgWs&&cfgWs.toLowerCase()!=="app")?cfgWs:"";
   const wsRaw=cleanCfgWs||String(wsNode?.textContent||"").trim();
   const wsName=wsRaw?wsRaw.slice(0,48):"";
   const convTitle=titleRaw?titleRaw.slice(0,72):"Session";
   const nRect=nativeBar?.getBoundingClientRect?.();
   const useToolbar=Boolean(nativeBar&&nativeBar.isConnected&&!hasClosest(nativeBar,"[data-agy-tools-ui]")&&(!nRect||(nRect.width>0&&nRect.height>0)));
   const bcHost=useToolbar?nativeBar:(document.querySelector('[data-testid="conversation-view"]')||readingHost);
   ensureClaudeBreadcrumb(bcHost,wsName,convTitle,useToolbar);
  }else{
   restoreTrackedAttr(document.documentElement,"data-agy-cc-has-bc");
   getByIdSafe("agy-cc-breadcrumb")?.remove?.();
  }
  for(const t of turns){
   if(!t.el||!t.el.isConnected)continue;
   if(t.role==="user"){
    const innerBubble=t.el.querySelector?.('[data-testid="user-message-bubble"],[data-testid="lifted-context-menu-trigger"] > .bg-card');
    if(innerBubble){
     setTrackedAttr(t.el,"data-agy-cc-role","turn-user-row");
     setTrackedAttr(innerBubble,"data-agy-cc-role","turn-user");
    }else{
     setTrackedAttr(t.el,"data-agy-cc-role","turn-user");
    }
   }else{
    setTrackedAttr(t.el,"data-agy-cc-role","turn-assistant");
   }
  }
  const tcSel='details,.tool-card,[data-testid="thinking-collapsible-trigger"],[data-testid="worked-for-collapsible"],[data-testid="tool-group-collapsible"],[data-testid="tool-call-header"],[data-testid="run-command-step"],[data-testid="changed-files-card"],[data-testid="files-changed-summary"],[data-testid="trajectory-file-changes"],[data-testid*="tool"],[data-testid*="diff"],[class*="tool-call"],[class*="toolCall"]';
  const toolCards=useInc?querySelfAndAll(incrementalScopes,tcSel):qAllSafe(scope,tcSel);
  for(const tc of toolCards){
   if(!tc||hasClosest(tc,"header,.titlebar,[data-testid='pane-titlebar-toolbar'],[data-testid='title-menu-bar'],.monaco-editor,.cm-editor,.xterm,[data-agy-tools-ui],.surface-composer,[data-testid='agent-input-box'],#antigravity\\.agentSidePanelInputBox"))continue;
   setTrackedAttr(tc,"data-agy-cc-role","tool-card");
   for(const leaf of qAllSafe(tc,"span,code,strong,em")){
    if(!leaf||hasClosest(leaf,".monaco-editor,.cm-editor,.xterm,[data-agy-tools-ui]"))continue;
    if(leaf.children&&leaf.children.length>0)continue;
    const val=String(leaf.textContent||"").trim();
    if(/^\+\d+$/.test(val))setTrackedAttr(leaf,"data-agy-cc-diff","add");
    else if(/^-\d+$/.test(val))setTrackedAttr(leaf,"data-agy-cc-diff","del");
   }
  }
  const uSel='[data-testid="user-input-step"],[data-testid="user-message"],[data-testid="user-message-bubble"],[data-message-author-role="user"]';
  const userEls=useInc?querySelfAndAll(incrementalScopes,uSel):qAllSafe(scope,uSel);
  for(const uEl of userEls){
   if(!uEl||hasClosest(uEl,"[data-agy-tools-ui]"))continue;
   const inner=uEl.querySelector?.('[data-testid="user-message-bubble"],[data-testid="lifted-context-menu-trigger"] > .bg-card');
   if(inner){
    setTrackedAttr(uEl,"data-agy-cc-role","turn-user-row");
    setTrackedAttr(inner,"data-agy-cc-role","turn-user");
   }else if(uEl.getAttribute?.("data-agy-cc-role")!=="turn-user-row"){
    setTrackedAttr(uEl,"data-agy-cc-role","turn-user");
   }
  }
  const comp=document.getElementById("antigravity.agentSidePanelInputBox")||document.querySelector('[data-testid="agent-input-box"],.surface-composer-card,.surface-composer,.composer-box');
  if(comp&&!hasClosest(comp,"[data-agy-tools-ui]")){
   setTrackedAttr(comp,"data-agy-cc-role","composer");
   const sb=comp.querySelector('[data-testid="send-button"],button[data-testid*="send"],button[aria-label*="Send" i],button[aria-label*="发送"],button[type="submit"],.send-btn,.composer-send-btn');
   if(sb)setTrackedAttr(sb,"data-agy-cc-role","send-btn");
   const cardHost=comp.querySelector?.(".surface-composer-card")||comp;
   const toolbarEl=findComposerDragToolbar(comp);
   let inputRowEl=null;
   const editorEl=comp.querySelector('[data-testid="composer-input"],textarea,[contenteditable="true"]');
   if(editorEl&&editorEl!==comp){
    for(let p=editorEl.parentElement;p&&p!==comp;p=p.parentElement){
     if(p!==cardHost&&(!toolbarEl||(p!==toolbarEl&&!p.contains?.(toolbarEl)&&p.parentElement===cardHost))){
      inputRowEl=p;break;
     }
    }
    if(!inputRowEl){
     for(let p=editorEl.parentElement;p&&p!==comp;p=p.parentElement){
      if(p.parentElement===cardHost&&(!toolbarEl||!p.contains?.(toolbarEl))){inputRowEl=p;break;}
     }
    }
    if(!inputRowEl&&editorEl.parentElement===cardHost&&editorEl.tagName!=="TEXTAREA")inputRowEl=editorEl;
   }
   if(inputRowEl&&toolbarEl&&inputRowEl!==toolbarEl&&inputRowEl!==comp&&toolbarEl!==comp&&!inputRowEl.contains?.(toolbarEl)){
    restoreTrackedAttr(comp,"data-agy-cc-single-tier");
    restoreTrackedAttr(cardHost,"data-agy-cc-single-tier");
    setTrackedAttr(comp,"data-agy-cc-two-tier-card","1");
    setTrackedAttr(inputRowEl,"data-agy-cc-role","composer-input-row");
    setTrackedAttr(toolbarEl,"data-agy-cc-role","composer-toolbar");
    const ctxEl=document.querySelector('[data-testid="context-usage-indicator"]');
    const parsedPct=ctxEl?Number.parseInt(String(ctxEl.textContent||"").replace(/[^0-9]/g,""),10):NaN;
    const pct=Number.isFinite(Number(config.ccContextPercent))?Number(config.ccContextPercent):(Number.isFinite(parsedPct)?parsedPct:24);
    ensureClaudeContextRing(toolbarEl,pct);
   }else{
    restoreTrackedAttr(comp,"data-agy-cc-two-tier-card");
    setTrackedAttr(comp,"data-agy-cc-single-tier","1");
   }
  }
 }
 function syncEnhancedCompact(){
  if(config.skinEnabled===false||config.enhancedCompactEnabled!==true){
   removeEnhancedCompact();
   return;
  }
  if(getByIdSafe("agy-compact-preview-bar"))return;
  const bar=document.createElement("div");
  bar.id="agy-compact-preview-bar";
  bar.setAttribute("data-agy-tools-ui","1");
  const btn=document.createElement("button");
  btn.type="button";
  btn.textContent="⚗️ 压缩 /compact";
  btn.title="一键注入结构化 /compact 省流压缩提示";
  btn.addEventListener("click",(e)=>{
   e.stopPropagation();
   injectEnhancedCompact();
   emitHostAction({type:"enhanced-compact",turns:extractConversation()});
  });
  bar.append(btn);
  document.body?.appendChild(bar);
 }
 function clearHasMarks(){
  for(const [attr,set] of hasMarkedByAttr.entries()){
   for(const el of set){
    try{if(el&&el.isConnected&&el.hasAttribute?.(attr))el.removeAttribute(attr);}catch{}
   }
  }
  hasMarkedByAttr.clear();
 }
 function applyHasRules(){
  if(!active||cachedCssThemesKey==="none"||!Array.isArray(cachedHasRules)||!cachedHasRules.length){
   if(hasMarkedByAttr.size)clearHasMarks();
   return;
  }
  const hasOpen=":"+"ha"+"s(";
  const activeAttrs=new Set();
  for(const rule of cachedHasRules){
   if(!rule||!rule.attr||!rule.arg)continue;
   activeAttrs.add(rule.attr);
   const prefixes=Array.isArray(rule.prefixes)&&rule.prefixes.length?rule.prefixes:["*"];
   const probe=prefixes.map(p=>(p||"*")+hasOpen+rule.arg+")").join(",");
   let nextList=[];
   try{nextList=[...document.querySelectorAll(probe)];}catch{nextList=[];}
   const nextSet=new Set();
   for(const el of nextList){
    if(!el||el===layer||el===style||el===customThemeStyle||el===widgetPackStyle||el===bgPresetStyle||hasClosest(el,"#agy-dream-wallpaper-v2,[data-agy-tools-ui]"))continue;
    nextSet.add(el);
   }
   const prevSet=hasMarkedByAttr.get(rule.attr)||new Set();
   for(const oldEl of prevSet){
    if(!nextSet.has(oldEl)&&oldEl.isConnected){try{oldEl.removeAttribute(rule.attr);}catch{}}
   }
   for(const newEl of nextSet){
    if(!newEl.hasAttribute?.(rule.attr)){try{newEl.setAttribute(rule.attr,"");}catch{}}
   }
   hasMarkedByAttr.set(rule.attr,nextSet);
  }
  for(const [attr,prevSet] of [...hasMarkedByAttr.entries()]){
   if(!activeAttrs.has(attr)){
    for(const el of prevSet){try{if(el&&el.isConnected)el.removeAttribute(attr);}catch{}}
    hasMarkedByAttr.delete(attr);
   }
  }
 }
 function applyBetterGravityPresets(){
  const docEl=document.documentElement;
  if(config.performanceGuardEnabled)docEl.classList.add("agy-perf-guard");
  else docEl.classList.remove("agy-perf-guard");
  if(config.willowColorEnabled)docEl.classList.add("agy-willow-color-on");
  else docEl.classList.remove("agy-willow-color-on");
  const wantLatte=Boolean(config.catppuccinAccentEnabled&&config.catppuccinFlavor==="latte");
  if(wantLatte){
   if(!document.body.classList?.contains?.("ctp-latte-mode")){
    document.body.classList?.add?.("ctp-latte-mode");
    appliedLatteMode=true;
   }
  }else if(appliedLatteMode){
   document.body.classList?.remove?.("ctp-latte-mode");
   appliedLatteMode=false;
  }
  const nextCss=typeof cachedPresetsCss==="string"?cachedPresetsCss:"";
  if(bgPresetStyle.textContent!==nextCss)bgPresetStyle.textContent=nextCss;
 }
 function applyWillow(){
  const docEl=document.documentElement;
  if(config.willowTopAccentLine)docEl.classList.add("agy-willow-topline");
  else docEl.classList.remove("agy-willow-topline");
  if(config.willowSlimScrollbar)docEl.classList.add("agy-willow-scroll");
  else docEl.classList.remove("agy-willow-scroll");
  if(config.willowMaxWidthEnabled){
   const px=Math.max(640,Math.min(1800,Math.round(Number(config.willowMaxWidthPx||920))));
   variable(docEl,"--max-conversation-width",px+"px","important");
  }else{
   restoreStyleProp(docEl,"--max-conversation-width");
  }
  applyBetterGravityPresets();
 }
 function applyCssThemes(){
  if(cachedCssThemesKey!=="none"&&cachedCssThemes){
   if(customThemeStyle.textContent!==cachedCssThemes)customThemeStyle.textContent=cachedCssThemes;
  }else if(customThemeStyle.textContent!==""){
   customThemeStyle.textContent="";
  }
  if(cachedCssThemesKey!=="none"&&cachedWidgetCss){
   if(widgetPackStyle.textContent!==cachedWidgetCss)widgetPackStyle.textContent=cachedWidgetCss;
  }else if(widgetPackStyle.textContent!==""){
   widgetPackStyle.textContent="";
  }
  applyHasRules();
 }

 const FONT_PROPS=["--agy-global-font","--agy-code-font","--font-sans","--font-ui","--vscode-font-family"];
 function applyFont(){
  if(config.fontEnabled&&config.fontFamilyCss){
   document.documentElement.classList.add("agy-font-active");
   if(config.fontApplyToCode)document.documentElement.classList.add("agy-font-code");
   else document.documentElement.classList.remove("agy-font-code");
   for(const el of [document.documentElement,document.body]){
    variable(el,"--agy-global-font",config.fontFamilyCss);
    variable(el,"--agy-code-font",config.codeFontCss||config.fontFamilyCss);
    variable(el,"--font-sans",config.fontFamilyCss);
    variable(el,"--font-ui",config.fontFamilyCss);
    variable(el,"--vscode-font-family",config.fontFamilyCss);
   }
   if(config.fontScale&&config.fontScale!==100)variable(document.documentElement,"font-size",config.fontScale+"%");
   else restoreStyleProp(document.documentElement,"font-size");
  }else{
   document.documentElement.classList.remove("agy-font-active");
   document.documentElement.classList.remove("agy-font-code");
   for(const el of [document.documentElement,document.body]){
    for(const prop of FONT_PROPS)restoreStyleProp(el,prop);
   }
   restoreStyleProp(document.documentElement,"font-size");
  }
 }

 function hasClosest(el,sel){return el&&typeof el.closest==="function"?el.closest(sel):null;}
 function shouldSkipTransTextEl(el){
  if(!el)return true;
  const tag=el.tagName||"";
  if(/^(SCRIPT|STYLE|NOSCRIPT|SVG|PRE|CODE|KBD|SAMP|VAR|TEXTAREA|INPUT)$/.test(tag))return true;
  if(hasClosest(el,"#agy-dream-wallpaper-v2,#agy-dream-style-v2,#agy-custom-themes-v2,#agy-widget-packs-v2,#agy-tools-timeline-rail,#agy-tools-composer-btn,#agy-tools-composer-pop,[data-agy-tools-ui],script,style,noscript,svg,pre,code,kbd,samp,var,textarea,input,.monaco-editor,.cm-editor,.xterm,.integrated-terminal,[contenteditable='true'],[data-agy-welcome-node]"))return true;
  if(hasClosest(el,"[role='article'],article,.prose,.markdown-body,[data-message-author-role],[data-testid*='message']")&&!hasClosest(el,"[role='dialog'],[data-testid*='settings'],[class*='settings'],[aria-label*='Settings']")){
   return !hasClosest(el,"button,[role='button'],[role='tab'],[role='menuitem'],summary,[role='toolbar'],[role='tooltip']");
  }
  return false;
 }
 function shouldSkipTransAttrEl(el){
  if(!el||typeof el.getAttribute!=="function")return true;
  const tag=el.tagName||"";
  if(/^(SCRIPT|STYLE|NOSCRIPT|SVG)$/.test(tag))return true;
  if(hasClosest(el,"#agy-dream-wallpaper-v2,#agy-dream-style-v2,#agy-custom-themes-v2,#agy-widget-packs-v2,#agy-tools-timeline-rail,#agy-tools-composer-btn,#agy-tools-composer-pop,[data-agy-tools-ui],.monaco-editor,.cm-editor,.xterm,.integrated-terminal,[contenteditable='true'],[data-agy-welcome-node]"))return true;
  if(hasClosest(el,"[role='article'],article,.prose,.markdown-body,[data-message-author-role],[data-testid*='message']")&&!hasClosest(el,"[role='dialog'],[data-testid*='settings'],[class*='settings'],[aria-label*='Settings']")){
   return !hasClosest(el,"button,[role='button'],[role='tab'],[role='menuitem'],summary,[role='toolbar'],[role='tooltip'],input,textarea");
  }
  return false;
 }
 function localizeDynamicText(text){
  if(!text)return text;
  let out=String(text);
  const lang=config.translationLang;
  const wMap=lang==="zh-TW"
   ?{weekly:"每週","5-hour":"5 小時",daily:"每日",monthly:"每月"}
   :lang==="ja"
    ?{weekly:"週間","5-hour":"5時間",daily:"日次",monthly:"月次"}
    :lang==="ko"
     ?{weekly:"주간","5-hour":"5시간",daily:"일일",monthly:"월간"}
     :{weekly:"每周","5-hour":"5 小时",daily:"每日",monthly:"每月"};
  out=out.replace(/\b(weekly|5-hour|daily|monthly)\b/gi,m=>wMap[m.toLowerCase()]||m);
  if(lang==="zh-TW"){
   out=out.replace(/\bless than a minute\b/gi,"不到 1 分鐘").replace(/(\d+)\s*days?\b/gi,"$1 天").replace(/(\d+)\s*hours?\b/gi,"$1 小時").replace(/(\d+)\s*minutes?\b/gi,"$1 分鐘").replace(/(\d+)\s*seconds?\b/gi,"$1 秒");
  }else if(lang==="ja"){
   out=out.replace(/\bless than a minute\b/gi,"1 分未満").replace(/(\d+)\s*days?\b/gi,"$1 日").replace(/(\d+)\s*hours?\b/gi,"$1 時間").replace(/(\d+)\s*minutes?\b/gi,"$1 分").replace(/(\d+)\s*seconds?\b/gi,"$1 秒");
  }else if(lang==="ko"){
   out=out.replace(/\bless than a minute\b/gi,"1분 미만").replace(/(\d+)\s*days?\b/gi,"$1일").replace(/(\d+)\s*hours?\b/gi,"$1시간").replace(/(\d+)\s*minutes?\b/gi,"$1분").replace(/(\d+)\s*seconds?\b/gi,"$1초");
  }else{
   out=out.replace(/\bless than a minute\b/gi,"不到 1 分钟").replace(/(\d+)\s*days?\b/gi,"$1 天").replace(/(\d+)\s*hours?\b/gi,"$1 小时").replace(/(\d+)\s*minutes?\b/gi,"$1 分钟").replace(/(\d+)\s*seconds?\b/gi,"$1 秒");
  }
  return out.replace(/(\d+\s*(?:天|小时|小時|分钟|分鐘|秒|日|時間|分|일|시간|분|초)),\s*/g,"$1 ");
 }
 function translateSeg(seg){
  const lower=seg.toLowerCase();
  if(Object.prototype.hasOwnProperty.call(cachedTransDict,lower))return cachedTransDict[lower];
  const puncMatch=seg.match(/^(.+?)(\s*(?:\.{3}|\.|:|\?|!|›|»|>))$/);
  if(puncMatch){
   const stemLower=puncMatch[1].trim().toLowerCase();
   if(Object.prototype.hasOwnProperty.call(cachedTransDict,stemLower)){
    const p=puncMatch[2].trim();
    const lp=(p==="..."||p==="…")?(config.translationLang==="ko"?"...":"…"):(/^[›»>]$/.test(p)?(" "+p):(config.translationLang==="ko"?p:p.replace(".","。").replace(":","：").replace("?","？").replace("!","！")));
    return cachedTransDict[stemLower]+lp;
   }
  }
  for(let i=0;i<cachedTransPatterns.length;i++){
   const pat=cachedTransPatterns[i];
   if(pat.re.test(seg)){
    const out=localizeDynamicText(seg.replace(pat.re,pat.repl));
    if(out&&out!==seg)return out;
   }
  }
  return null;
 }
 function translateOne(raw){
  if(!cachedTransDict||typeof raw!=="string")return null;
  const wsMatch=raw.match(/^(\s*)(.*?)(\s*)$/s);
  if(!wsMatch)return null;
  const lead=wsMatch[1],body=wsMatch[2],tail=wsMatch[3];
  const norm=body.replace(/[\u00A0\s]+/g," ").replace(/[\u2018\u2019]/g,"'").replace(/[\u201C\u201D]/g,'"').replace(/\u2026/g,"...").replace(/[\u2013\u2014]/g,"-");
  if(!norm||norm.length>900||!/[A-Za-z]/.test(norm)||/[\u3000-\u9FFF\uAC00-\uD7AF\u3040-\u30FF]/.test(norm))return null;
  if(/^(https?:\/\/|wss?:\/\/|file:\/\/|data:|blob:)/i.test(norm)||/^[A-Za-z]:[\\/]/.test(norm)||/^\/[\w.-]+(\/[\w.-]+)+$/.test(norm)||/^[0-9a-f]{7,}$/i.test(norm))return null;
  const direct=translateSeg(norm);
  if(direct!==null)return lead+direct+tail;
  if(/[.!?]\s+/.test(norm)){
   const parts=norm.split(/(?<=[.!?])\s+/);
   if(parts.length>1&&parts.length<=8){
    let hits=0;
    const mapped=parts.map(seg=>{const h=translateSeg(seg.trim());if(h!==null){hits++;return h;}return seg;});
    if(hits>0){
     let joined=mapped[0];
     for(let i=1;i<mapped.length;i++){
      const sep=config.translationLang!=="ko"&&/[。？！…：]$/.test(joined)?"":" ";
      joined+=sep+mapped[i];
     }
     return lead+joined+tail;
    }
   }
  }
  return null;
 }
 function restoreTransAttrs(){
  for(const [el,am] of savedTransAttrs.entries()){
   if(el.isConnected&&typeof el.getAttribute==="function"&&typeof el.setAttribute==="function"){
    for(const [attr,entry] of am.entries()){
     if(el.getAttribute(attr)===entry.translated)el.setAttribute(attr,entry.orig);
    }
   }
  }
  savedTransAttrs.clear();
 }
 function restoreAllTranslations(){
  isTranslating=true;
  try{
   for(const [tn,entry] of savedTextNodes.entries()){
    if(tn.isConnected&&tn.nodeValue===entry.translated)tn.nodeValue=entry.orig;
   }
   savedTextNodes.clear();
   restoreTransAttrs();
   if(observer&&typeof observer.takeRecords==="function")observer.takeRecords();
  }finally{isTranslating=false;}
 }
 const TRANS_ATTRS=["placeholder","title","aria-label"];
 function walkTranslation(node){
  if(!node)return;
  if(node.nodeType===3){
   if(shouldSkipTransTextEl(node.parentElement)){savedTextNodes.delete(node);return;}
   const cur=node.nodeValue;
   const existing=savedTextNodes.get(node);
   if(existing){
    if(cur===existing.translated){
     const nextTr=translateOne(existing.orig);
     if(nextTr!==null&&nextTr!==existing.orig){if(cur!==nextTr){existing.translated=nextTr;node.nodeValue=nextTr;}}
     else{node.nodeValue=existing.orig;savedTextNodes.delete(node);}
    }else{
     const nextTr=translateOne(cur);
     if(nextTr!==null&&nextTr!==cur){existing.orig=cur;existing.translated=nextTr;node.nodeValue=nextTr;}
     else savedTextNodes.delete(node);
    }
    return;
   }
   const tr=translateOne(cur);
   if(tr!==null&&tr!==cur){savedTextNodes.set(node,{orig:cur,translated:tr});node.nodeValue=tr;}
   return;
  }
  if(node.nodeType===1||node.nodeType===11){
   if(node.nodeType===1){
    if(node===layer||node===style||node===customThemeStyle||node.id==="agy-dream-wallpaper-v2"||node.hasAttribute("data-agy-tools-ui"))return;
    if(config.translationTranslateAttrs!==false&&!shouldSkipTransAttrEl(node)){
     for(let i=0;i<TRANS_ATTRS.length;i++){
      const attr=TRANS_ATTRS[i];
      const cur=node.getAttribute(attr);
      if(cur===null)continue;
      let am=savedTransAttrs.get(node);
      const existing=am?am.get(attr):null;
      if(existing){
       if(cur===existing.translated){
        const nextTr=translateOne(existing.orig);
        if(nextTr!==null&&nextTr!==existing.orig){if(cur!==nextTr){existing.translated=nextTr;node.setAttribute(attr,nextTr);}}
        else{node.setAttribute(attr,existing.orig);am.delete(attr);if(am.size===0)savedTransAttrs.delete(node);}
       }else{
        const nextTr=translateOne(cur);
        if(nextTr!==null&&nextTr!==cur){existing.orig=cur;existing.translated=nextTr;node.setAttribute(attr,nextTr);}
        else{am.delete(attr);if(am.size===0)savedTransAttrs.delete(node);}
       }
      }else{
       const tr=translateOne(cur);
       if(tr!==null&&tr!==cur){if(!am){am=new Map();savedTransAttrs.set(node,am);}am.set(attr,{orig:cur,translated:tr});node.setAttribute(attr,tr);}
      }
     }
    }
    if(node.shadowRoot&&!hasClosest(node,".monaco-editor,.cm-editor,.xterm,.integrated-terminal"))walkTranslation(node.shadowRoot);
   }
   const children=node.childNodes||node.children||[];
   for(let i=0;i<children.length;i++)walkTranslation(children[i]);
  }
 }
 function applyTranslations(forceFull=false){
  const wantTrans=Boolean(config.translationEnabled&&config.translationLang&&config.translationLang!=="off"&&cachedTransDict);
  if(!wantTrans){pendingTransRoots.clear();restoreAllTranslations();return;}
  isTranslating=true;
  try{
   for(const tn of savedTextNodes.keys()){if(!tn.isConnected)savedTextNodes.delete(tn);}
   for(const el of savedTransAttrs.keys()){if(!el.isConnected)savedTransAttrs.delete(el);}
   if(config.translationTranslateAttrs===false&&savedTransAttrs.size)restoreTransAttrs();
   if(forceFull||pendingTransRoots.size>80){
    pendingTransRoots.clear();
    walkTranslation(document.body);
   }else if(pendingTransRoots.size>0){
    const roots=[...pendingTransRoots];
    pendingTransRoots.clear();
    for(const r of roots){
     if(r&&(r===document.body||r.isConnected))walkTranslation(r);
    }
   }
   if(observer&&typeof observer.takeRecords==="function")observer.takeRecords();
  }finally{isTranslating=false;}
 }

 function formatTimeOfDay(){
  const h=new Date().getHours();
  if(h>=5&&h<11)return "早上好";
  if(h>=11&&h<14)return "中午好";
  if(h>=14&&h<18)return "下午好";
  return "晚上好";
 }
 function extractUserName(rawText){
  const t=String(rawText||"").trim();
  const patterns=[
   /good to see you[.,\s]+([A-Za-z0-9_\u4e00-\u9fa5 -]{1,32}?)(?:[.!?\n]|what'?s next|$)/i,
   /hey[,\s]+([A-Za-z0-9_\u4e00-\u9fa5 -]{1,32}?)(?:[,\s]+what\b|[.!?\n]|$)/i,
   /good (?:morning|afternoon|evening)[,\s]+([A-Za-z0-9_\u4e00-\u9fa5 -]{1,32}?)(?:[.!?\n]|$)/i,
   /welcome back[,\s]+([A-Za-z0-9_\u4e00-\u9fa5 -]{1,32}?)(?:[.!?\n]|$)/i,
  ];
  for(const re of patterns){
   const m=t.match(re);
   if(m&&m[1]){
    const candidate=m[1].trim().replace(/[.,!?;:]+$/,"").trim();
    if(candidate&&!/^(what|how|ready|next|today)$/i.test(candidate))return candidate;
   }
  }
  return config.fallbackUser||"朋友";
 }
 function pickGreetingTemplate(){
  const list=Array.isArray(config.greetingsList)&&config.greetingsList.length?config.greetingsList:["{time}，{user}！今天想构建点什么？"];
  if(config.greetingsOrder==="sequential"){
   const idx=greetingSeq%list.length;
   greetingSeq++;
   return list[idx];
  }
  return list[Math.floor(Math.random()*list.length)]||list[0];
 }
 function restoreAllGreetings(){
  for(const [el,orig] of savedGreetings.entries()){
   if(el.isConnected)el.textContent=orig;
   el.removeAttribute("data-agy-welcome-node");
  }
  savedGreetings.clear();
 }
 function applyGreetings(scope){
  if(!config.greetingsEnabled){restoreAllGreetings();return;}
  if(!scope)return;
  if(scope.querySelector("[role=article],[data-message-author-role]"))return;
  for(const el of scope.querySelectorAll("h1,h2,h3,p,div,span")){
   if(el===layer||el===style||el===customThemeStyle||el.closest("#agy-dream-wallpaper-v2,[data-agy-tools-ui]"))continue;
   if(el.closest("aside,nav,header,button,form,.surface-composer,"+protect))continue;
   const hasBlockChild=[...el.children].some(ch=>/^(DIV|P|H1|H2|H3|FORM|SECTION|MAIN|UL|OL|BUTTON)$/.test(ch.tagName));
   if(hasBlockChild)continue;
   const isMarked=el.hasAttribute("data-agy-welcome-node");
   const text=String(el.textContent||"").trim();
   if(!isMarked&&(!text||text.length>140||!GREETING_RE.test(text)))continue;
   if(!savedGreetings.has(el))savedGreetings.set(el,text);
   const orig=savedGreetings.get(el);
   let tpl=greetingPicked.get(el);
   const list=Array.isArray(config.greetingsList)?config.greetingsList:[];
   if(!tpl||(list.length&&!list.includes(tpl))){
    tpl=pickGreetingTemplate();
    greetingPicked.set(el,tpl);
   }
   const rendered=tpl.replace(/\{user\}/g,extractUserName(orig)).replace(/\{time\}/g,formatTimeOfDay());
   if(el.textContent!==rendered)el.textContent=rendered;
   mark(el,"data-agy-welcome-node");
  }
 }

 function removeH5RelayHandlers(){
  if(h5PointerHandler&&typeof document.removeEventListener==="function"){document.removeEventListener("mousemove",h5PointerHandler);h5PointerHandler=null;}
  if(h5FrameMsgHandler&&typeof window.removeEventListener==="function"){window.removeEventListener("message",h5FrameMsgHandler);h5FrameMsgHandler=null;}
 }
 function syncHtmlVisibility(){
  if(!htmlEl)return;
  try{htmlEl.contentWindow?.postMessage({type:"star-wallpaper-visible",visible:!document.hidden},"*");}catch{}
 }
 function clearMediaElements(){
  clearTimeout(h5SettleTimer);h5SettleTimer=0;h5Ready=false;
  removeH5RelayHandlers();
  if(htmlEl){try{htmlEl.removeAttribute?.("src");htmlEl.removeAttribute?.("srcdoc");}catch{}htmlEl.remove();htmlEl=null;}
  if(videoEl){try{videoEl.pause();videoEl.removeAttribute("src");videoEl.load();}catch{}videoEl.remove();videoEl=null;}
  if(gifEl){gifEl.remove();gifEl=null;}
 }
 function syncVideoPlayback(){
  if(!videoEl)return;
  videoEl.muted=config.videoMuted!==false;
  videoEl.volume=Math.max(0,Math.min(1,config.videoVolume??0.4));
  videoEl.loop=config.videoLoop!==false;
  if(document.hidden&&config.videoPauseWhenHidden!==false){
   try{videoEl.pause();}catch{}
  }else{
   try{const p=videoEl.play?.();if(p&&typeof p.catch==="function")p.catch(()=>{});}catch{}
  }
 }
 function layoutMediaElement(el,natW,natH,r){
  if(!el||!natW||!natH||!r.width||!r.height)return;
  const factor=(config.fit==="contain"?Math.min(r.width/natW,r.height/natH):Math.max(r.width/natW,r.height/natH))*(config.zoom??1);
  const w=Math.round(natW*factor),h=Math.round(natH*factor);
  const px=(config.positionX??50)/100,py=(config.positionY??50)/100;
  el.style.width=w+"px";
  el.style.height=h+"px";
  el.style.left=Math.round((r.width-w)*px)+"px";
  el.style.top=Math.round((r.height-h)*py)+"px";
 }

 async function mountMedia(nextCfg){
  const targetType=nextCfg.mediaType==="html"?"html":nextCfg.mediaType==="video"?"video":"image";
  const mediaKey=nextCfg.mediaKey||nextCfg.htmlUrl||nextCfg.mediaUrl||nextCfg.image||"";
  if(targetType==="html"){
   const src=typeof nextCfg.htmlUrl==="string"&&nextCfg.htmlUrl?nextCfg.htmlUrl:(typeof nextCfg.html==="string"?nextCfg.html:"");
   if(!src)return;
   if(htmlEl&&currentSource===src&&currentMediaKey===mediaKey){syncHtmlVisibility();return;}
   const prevBlob=activeBlobUrl;
   clearMediaElements();
   image=null;activeBlobUrl=null;
   if(prevBlob)try{URL.revokeObjectURL(prevBlob);}catch{}
   layer.style.backgroundImage=nextCfg.posterUrl?'url("'+nextCfg.posterUrl+'")':"none";
   layer.style.backgroundSize="cover";
   const frame=document.createElement("iframe");
   frame.id="agy-dream-h5-v2";
   frame.setAttribute("sandbox","allow-scripts");
   frame.setAttribute("referrerpolicy","no-referrer");
   frame.setAttribute("tabindex","-1");
   frame.setAttribute("aria-hidden","true");
   if(nextCfg.htmlUrl)frame.src=nextCfg.htmlUrl;
   else frame.srcdoc=src;
   const clearPoster=()=>{
    h5Ready=true;
    if(active&&htmlEl===frame)layer.style.backgroundImage="none";
   };
   if(typeof frame.addEventListener==="function"){
    frame.addEventListener("load",()=>{
     syncHtmlVisibility();
     clearTimeout(h5SettleTimer);
     h5SettleTimer=setTimeout(()=>{if(active&&htmlEl===frame&&!h5Ready)clearPoster();},900);
     h5SettleTimer?.unref?.();
    },{once:true});
   }
   h5FrameMsgHandler=event=>{
    if(active&&htmlEl===frame&&event?.source===frame.contentWindow&&event?.data?.type==="star-wallpaper-ready")clearPoster();
   };
   h5PointerHandler=event=>{
    if(!active||htmlEl!==frame||document.hidden)return;
    const now=typeof performance!=="undefined"&&typeof performance.now==="function"?performance.now():Date.now();
    if(now-lastH5PointerAt<32)return;
    lastH5PointerAt=now;
    const rect=layer.getBoundingClientRect();
    try{frame.contentWindow?.postMessage({type:"star-wallpaper-move",x:event.clientX-rect.left,y:event.clientY-rect.top},"*");}catch{}
   };
   if(typeof window.addEventListener==="function")window.addEventListener("message",h5FrameMsgHandler);
   if(typeof document.addEventListener==="function")document.addEventListener("mousemove",h5PointerHandler,{passive:true});
   htmlEl=frame;currentSource=src;currentMediaKey=mediaKey;h5Ready=false;
   layer.append(frame);
   return;
  }
  if(targetType==="video"){
   const src=nextCfg.mediaUrl||nextCfg.image;
   if(!src)return;
   if(videoEl&&currentSource===src&&currentMediaKey===mediaKey){syncVideoPlayback();return;}
   const prevBlob=activeBlobUrl;
   clearMediaElements();
   layer.style.backgroundImage="none";
   image=null;
   const vid=document.createElement("video");
   vid.id="agy-dream-video-v2";
   vid.autoplay=true;vid.playsInline=true;vid.muted=nextCfg.videoMuted!==false;vid.loop=nextCfg.videoLoop!==false;
   vid.volume=Math.max(0,Math.min(1,nextCfg.videoVolume??0.4));
   vid.addEventListener("loadedmetadata",()=>{if(active)geometry();});
   vid.addEventListener("ended",()=>{if(active&&!vid.loop)videoEndedSeq++;});
   vid.addEventListener("error",()=>{if(active&&nextCfg.mediaUrl&&nextCfg.mediaKey)mediaFallbackKey=nextCfg.mediaKey;});
   vid.src=src;
   layer.append(vid);
   videoEl=vid;currentSource=src;currentMediaKey=mediaKey;activeBlobUrl=src.startsWith("blob:")?src:null;
   if(prevBlob&&prevBlob!==activeBlobUrl)try{URL.revokeObjectURL(prevBlob);}catch{}
   syncVideoPlayback();
   return;
  }

  const src=nextCfg.image||nextCfg.mediaUrl;
  if(!src)return;
  if(currentSource===src&&!videoEl&&image){return;}
  const seq=++imageSeq;
  let loaded;
  try{
   loaded=await loadWallpaperImage(src);
  }catch{
   if(active&&nextCfg.mediaUrl&&nextCfg.mediaKey)mediaFallbackKey=nextCfg.mediaKey;
   return;
  }
  if(!active||seq!==imageSeq){if(loaded.blobUrl)try{URL.revokeObjectURL(loaded.blobUrl);}catch{}return;}
  const prevBlob=activeBlobUrl;
  clearMediaElements();
  image=loaded.img;currentSource=src;currentMediaKey=mediaKey;activeBlobUrl=loaded.blobUrl;
  if(nextCfg.mime==="image/gif"||nextCfg.isAnimated){
   const imgEl=document.createElement("img");
   imgEl.id="agy-dream-gif-v2";
   imgEl.src=loaded.cssUrl;
   imgEl.alt="";
   layer.append(imgEl);
   gifEl=imgEl;
   layer.style.backgroundImage="none";
  }else{
   layer.style.backgroundImage='url("'+loaded.cssUrl+'")';
  }
  if(prevBlob&&prevBlob!==activeBlobUrl)try{URL.revokeObjectURL(prevBlob);}catch{}
 }

 if(wantsWallpaper){
  await mountMedia(config);
  if(!root.isConnected){if(activeBlobUrl)try{URL.revokeObjectURL(activeBlobUrl);}catch{}return{applied:false,reason:"detached-root"};}
 }

 mark(root,"data-agy-output-mode");mark(root,"data-agy-dream-root");
 if(wantsSkin)mark(root,"data-agy-dream-clear");

 const mql=typeof window.matchMedia==="function"?window.matchMedia("(prefers-color-scheme: dark)"):null;

 function geometry(){
  const allSheets=[...document.querySelectorAll(".agy-sheet")];
  const pane=allSheets
   .filter(el=>{
    if(el.matches?.("[data-has-browser-hole='true'],[data-browser-hole='true']"))return false;
    if(el.querySelector?.("[data-has-browser-hole='true']")&&!el.querySelector?.("[data-testid='agent-input-box'],.surface-composer,[data-testid='conversation-view'],.agy-home"))return false;
    return true;
   })
   .sort((a,b)=>b.getBoundingClientRect().width*b.getBoundingClientRect().height-a.getBoundingClientRect().width*a.getBoundingClientRect().height)[0]
   ||allSheets.sort((a,b)=>b.getBoundingClientRect().width*b.getBoundingClientRect().height-a.getBoundingClientRect().width*a.getBoundingClientRect().height)[0];
  const welcome=pane&&findWelcomeDiv(pane);
  if(welcome&&config.skinEnabled!==false)mark(welcome,"data-agy-dream-welcome");
  const region=pane||root,r=region.getBoundingClientRect();
  Object.assign(layer.style,{inset:"auto",left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px",borderRadius:pane?"22px":"0"});
  if(resize&&geometryTarget!==region){if(geometryTarget&&geometryTarget!==root)resize.unobserve(geometryTarget);resize.observe(region);geometryTarget=region;}
  if(videoEl){
   const vw=videoEl.videoWidth||1920,vh=videoEl.videoHeight||1080;
   layoutMediaElement(videoEl,vw,vh,r);
  }else if(image&&image.naturalWidth&&image.naturalHeight){
   const factor=(config.fit==="contain"?Math.min(r.width/image.naturalWidth,r.height/image.naturalHeight):Math.max(r.width/image.naturalWidth,r.height/image.naturalHeight))*(config.zoom??1);
   layer.style.backgroundSize=Math.round(image.naturalWidth*factor)+"px "+Math.round(image.naturalHeight*factor)+"px";
   layer.style.backgroundPosition=(config.positionX??50)+"% "+(config.positionY??50)+"%";
   if(gifEl)layoutMediaElement(gifEl,image.naturalWidth,image.naturalHeight,r);
  }
  resizeAtmoCanvas(r.width,r.height);
  syncBrowserHoleCutout(r);
  return{region,scope:pane||root,width:r.width,height:r.height};
 }

 function stopAtmoLoop(){
  if(atmoRafId&&typeof cancelAnimationFrame==="function"){try{cancelAnimationFrame(atmoRafId);}catch{}}
  atmoRafId=0;atmoLastTs=0;
 }
 function resizeAtmoCanvas(lw,lh){
  if(!atmoCanvas)return;
  const dpr=Math.max(1,Math.min(1.25,Number(window.devicePixelRatio||1)));
  const w=Math.max(1,Math.round((lw||layer.clientWidth||innerWidth||1200)*dpr));
  const h=Math.max(1,Math.round((lh||layer.clientHeight||innerHeight||800)*dpr));
  if(atmoCanvas.width!==w)atmoCanvas.width=w;
  if(atmoCanvas.height!==h)atmoCanvas.height=h;
 }
 function seedAtmoParticles(mode){
  atmoParticles.length=0;
  const count=mode==="starlight"?34:mode==="mint"?24:30;
  for(let i=0;i<count;i++){
   atmoParticles.push({
    x:Math.random(),y:Math.random(),
    r:0.6+Math.random()*0.9,
    speed:0.35+Math.random()*0.65,
    phase:Math.random()*Math.PI*2,
    sway:0.5+Math.random()*0.8,
    rot:Math.random()*Math.PI*2,
    rotSpd:(Math.random()-0.5)*0.025,
   });
  }
 }
 function renderAtmoFrame(tsArg){
  atmoRafId=0;
  if(!atmoCanvas||!atmoCtx||document.hidden||!active||!isWallpaperLayerOn()||atmoMode==="off")return;
  const ts=typeof tsArg==="number"?tsArg:Date.now();
  if(atmoLastTs&&(ts-atmoLastTs)<32){
   if(!document.hidden&&active&&typeof requestAnimationFrame==="function")atmoRafId=requestAnimationFrame(renderAtmoFrame);
   return;
  }
  const dt=atmoLastTs?Math.min(0.06,Math.max(0.008,(ts-atmoLastTs)/1000)):0.032;
  atmoLastTs=ts;
  const w=atmoCanvas.width||1200,h=atmoCanvas.height||800;
  const dpr=Math.max(1,Math.min(1.25,Number(window.devicePixelRatio||1)));
  atmoCtx.clearRect(0,0,w,h);
  for(let i=0;i<atmoParticles.length;i++){
   const p=atmoParticles[i];
   if(atmoMode==="starlight"){
    p.y-=dt*0.018*p.speed;p.x+=Math.sin(ts*0.0008+p.phase)*dt*0.008;
    if(p.y<-0.05){p.y=1.05;p.x=Math.random();}
    const tw=0.25+0.7*(0.5+0.5*Math.sin(ts*0.0028+p.phase));
    const px=p.x*w,py=p.y*h,rad=(2.2+p.r*2.6)*dpr;
    atmoCtx.save();
    atmoCtx.globalAlpha=tw*0.78;
    atmoCtx.fillStyle=i%3===0?"#fde68a":i%3===1?"#e9d5ff":"#ffffff";
    atmoCtx.beginPath();
    atmoCtx.moveTo(px,py-rad*1.7);atmoCtx.lineTo(px+rad*0.38,py-rad*0.38);
    atmoCtx.lineTo(px+rad*1.7,py);atmoCtx.lineTo(px+rad*0.38,py+rad*0.38);
    atmoCtx.lineTo(px,py+rad*1.7);atmoCtx.lineTo(px-rad*0.38,py+rad*0.38);
    atmoCtx.lineTo(px-rad*1.7,py);atmoCtx.lineTo(px-rad*0.38,py-rad*0.38);
    atmoCtx.closePath();atmoCtx.fill();atmoCtx.restore();
   }else if(atmoMode==="sakura"){
    p.y+=dt*0.045*p.speed;p.x+=dt*0.016*p.sway+Math.sin(ts*0.0014+p.phase)*dt*0.018;p.rot+=p.rotSpd;
    if(p.y>1.06){p.y=-0.05;p.x=Math.random();}
    if(p.x>1.06)p.x=-0.05;else if(p.x<-0.06)p.x=1.05;
    const px=p.x*w,py=p.y*h,rw=(4.5+p.r*4)*dpr,rh=rw*0.58;
    atmoCtx.save();atmoCtx.translate(px,py);atmoCtx.rotate(p.rot);
    atmoCtx.globalAlpha=0.58+0.22*Math.sin(p.phase);
    atmoCtx.fillStyle=i%2===0?"#fbcfe8":"#f9a8d4";
    atmoCtx.beginPath();atmoCtx.ellipse(0,0,rw,rh,0,0,Math.PI*2);atmoCtx.fill();atmoCtx.restore();
   }else if(atmoMode==="snow"){
    p.y+=dt*0.052*p.speed;p.x+=Math.sin(ts*0.0012+p.phase)*dt*0.016*p.sway;
    if(p.y>1.05){p.y=-0.04;p.x=Math.random();}
    const px=p.x*w,py=p.y*h,rad=(1.8+p.r*2.4)*dpr;
    atmoCtx.save();atmoCtx.globalAlpha=0.45+0.35*p.speed;atmoCtx.fillStyle="#f8fafc";
    atmoCtx.beginPath();atmoCtx.arc(px,py,rad,0,Math.PI*2);atmoCtx.fill();atmoCtx.restore();
   }else if(atmoMode==="mint"){
    p.y-=dt*0.022*p.speed;p.x+=Math.cos(ts*0.0009+p.phase)*dt*0.012;
    if(p.y<-0.08){p.y=1.08;p.x=Math.random();}
    const px=p.x*w,py=p.y*h,rad=(7+p.r*10)*dpr;
    atmoCtx.save();atmoCtx.globalAlpha=0.14+0.14*(0.5+0.5*Math.sin(ts*0.002+p.phase));
    atmoCtx.fillStyle=i%2===0?"#98e6cc":"#7dd3fc";
    atmoCtx.beginPath();atmoCtx.arc(px,py,rad,0,Math.PI*2);atmoCtx.fill();atmoCtx.restore();
   }
  }
  if(!document.hidden&&active&&typeof requestAnimationFrame==="function"){
   atmoRafId=requestAnimationFrame(renderAtmoFrame);
  }
 }
 function removeAtmosphere(){
  stopAtmoLoop();atmoMode="off";atmoParticles.length=0;
  atmoCanvas?.remove?.();atmoCanvas=null;atmoCtx=null;
 }
 function syncAtmosphere(){
  const nextMode=!config.performanceGuardEnabled&&isWallpaperLayerOn()&&["starlight","sakura","snow","mint"].includes(config.wallpaperAtmosphere)?config.wallpaperAtmosphere:"off";
  if(nextMode==="off"){removeAtmosphere();return;}
  if(!atmoCanvas){
   atmoCanvas=document.createElement("canvas");
   atmoCanvas.id="agy-dream-atmosphere-v2";
   atmoCanvas.setAttribute("data-agy-tools-ui","1");
   atmoCanvas.setAttribute("aria-hidden","true");
   layer.append(atmoCanvas);
   atmoCtx=typeof atmoCanvas.getContext==="function"?atmoCanvas.getContext("2d"):null;
   resizeAtmoCanvas();
  }
  if(atmoMode!==nextMode||!atmoParticles.length){atmoMode=nextMode;seedAtmoParticles(nextMode);}
  if(!atmoRafId&&!document.hidden&&typeof requestAnimationFrame==="function"){
   atmoRafId=requestAnimationFrame(renderAtmoFrame);
  }
 }

 function findComposerRawTarget(){
  const rawList=document.querySelectorAll?.('#antigravity\\.agentSidePanelInputBox,[data-testid="agent-input-box"],.surface-composer-card,.surface-composer')||[];
  let fallback=null;
  for(const raw of rawList){
   if(!raw||hasClosest(raw,"[data-agy-tools-ui],#agy-dream-wallpaper-v2"))continue;
   if(!fallback)fallback=raw;
   const r=raw.getBoundingClientRect?.();
   let cs=null;
   try{cs=typeof getComputedStyle==="function"?getComputedStyle(raw):null;}catch{}
   if(cs&&(cs.display==="none"||cs.visibility==="hidden"||cs.opacity==="0"))continue;
   if(r&&(r.width>=80&&r.height>=28))return raw;
  }
  return fallback;
 }
 function findComposerInput(){
  const box=findComposerRawTarget();
  const pool=box?[box,...box.querySelectorAll('[contenteditable="true"],textarea,input')]:[...document.querySelectorAll('[contenteditable="true"],textarea')];
  for(const el of pool){
   if(!el||hasClosest(el,"[data-agy-tools-ui],#agy-dream-wallpaper-v2"))continue;
   const tag=el.tagName||"";
   if(el.getAttribute?.("contenteditable")==="true"||el.isContentEditable||tag==="TEXTAREA"||tag==="INPUT")return el;
  }
  return null;
 }
 function readComposerText(el){
  if(!el)return"";
  const isEd=el.getAttribute?.("contenteditable")==="true"||el.isContentEditable;
  if(!isEd){
   return String(el.value||"").replace(/[\u200B-\u200D\uFEFF]/g,"").trim();
  }
  const chunks=[];
  const walk=(node)=>{
   if(!node)return;
   if(node.nodeType===3){chunks.push(String(node.nodeValue||""));return;}
   if(node.nodeType===1){
    if(node.getAttribute?.("aria-hidden")==="true"||node.hasAttribute?.("data-placeholder"))return;
    const cls=String(node.className||"");
    if(/\bplaceholder\b/i.test(cls))return;
   }
   for(const ch of node.childNodes||node.children||[])walk(ch);
  };
  walk(el);
  return chunks.join("").replace(/[\u200B-\u200D\uFEFF]/g,"").trim();
 }
 function inspectComposer(){
  const el=findComposerInput();
  if(!el)return{ok:false,found:false,hasContent:false,text:"",length:0,preview:"",reason:"composer-not-found"};
  const text=readComposerText(el);
  return{ok:true,found:true,hasContent:text.length>0,text,length:text.length,preview:text.slice(0,140),tag:el.tagName||"DIV"};
 }
 function prepareComposerSelection(mode="append"){
  const el=findComposerInput();
  if(!el)return{ok:false,reason:"composer-not-found"};
  try{el.focus?.({preventScroll:false});}catch{try{el.focus?.();}catch{}}
  const isEditable=el.getAttribute?.("contenteditable")==="true"||el.isContentEditable;
  if(isEditable&&typeof window.getSelection==="function"&&typeof document.createRange==="function"){
   try{
    const sel=window.getSelection();
    const range=document.createRange();
    range.selectNodeContents(el);
    if(mode!=="replace")range.collapse(false);
    sel?.removeAllRanges?.();
    sel?.addRange?.(range);
   }catch{}
  }else if(!isEditable&&typeof el.setSelectionRange==="function"){
   try{
    const len=String(el.value||"").length;
    if(mode==="replace")el.setSelectionRange(0,len);
    else el.setSelectionRange(len,len);
   }catch{}
  }
  return{ok:true,isEditable,existing:readComposerText(el),tag:el.tagName||"DIV"};
 }
 function composerWriteVerified(before,after,inserted,mode){
  const compact=(s)=>String(s||"").replace(/[\s\u200B-\u200D\uFEFF]+/g,"");
  const a=compact(after),b=compact(before),ins=compact(inserted);
  if(!ins)return false;
  if(mode==="replace"||!b)return a===ins||a.endsWith(ins);
  return a.includes(ins)&&a.includes(b)&&a.length>=b.length+ins.length;
 }
 function insertPrompt(text,options={}){
  const str=String(text||"");
  if(!str)return{ok:false,reason:"empty"};
  const el=findComposerInput();
  if(!el)return{ok:false,reason:"composer-not-found"};
  const mode=["fill","append","replace"].includes(options?.mode)?options.mode:"fill";
  const onlyIfEmpty=Boolean(options?.onlyIfEmpty);
  const allowDirectFallback=options?.allowDirectFallback!==false;
  const existing=readComposerText(el);
  if(onlyIfEmpty&&existing.length>0){
   return{ok:false,conflict:true,existingPreview:existing.slice(0,140),existingLength:existing.length,tag:el.tagName||"DIV"};
  }
  const prep=prepareComposerSelection(mode);
  const isEditable=Boolean(prep.isEditable);
  const payload=(mode==="replace"||!existing)?str:((mode==="append"?"\n\n":"\n")+str);
  if(isEditable){
   // 1. Try synthetic ClipboardEvent('paste') which Lexical/ProseMirror/Slate handle natively
   if(typeof ClipboardEvent==="function"&&typeof DataTransfer==="function"){
    try{
     const dt=new DataTransfer();
     dt.setData("text/plain",payload);
     const ev=new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:dt});
     el.dispatchEvent?.(ev);
     if(composerWriteVerified(existing,readComposerText(el),str,mode)){
      return{ok:true,tag:el.tagName||"DIV",mode,method:"paste-event"};
     }
    }catch{}
   }
   // 2. Try document.execCommand after explicit selection / delete
   if(typeof document.execCommand==="function"){
    try{
     prepareComposerSelection(mode);
     const activeInside=document.activeElement===el||el.contains?.(document.activeElement);
     if(mode==="replace"&&existing){
      if(activeInside){try{document.execCommand("selectAll",false,null);}catch{}}
      try{document.execCommand("delete",false,null);}catch{}
      prepareComposerSelection("append");
      document.execCommand("insertText",false,str);
     }else{
      document.execCommand("insertText",false,payload);
     }
     if(composerWriteVerified(existing,readComposerText(el),str,mode)){
      return{ok:true,tag:el.tagName||"DIV",mode,method:"exec-command"};
     }
    }catch{}
   }
   if(!allowDirectFallback){
    return{ok:false,needsCdp:true,isEditable:true,mode,payload,existingLength:existing.length,tag:el.tagName||"DIV",reason:"needs-cdp-input"};
   }
   const cur=String(el.textContent||"");
   el.textContent=(mode==="replace"||!existing)?str:(cur+(mode==="append"?"\n\n":"\n")+str);
  }else{
   const cur=String(el.value||"");
   const nextVal=(mode==="replace"||!existing)?str:(cur+(mode==="append"?"\n\n":"\n")+str);
   let usedNative=false;
   try{
    const proto=el.tagName==="INPUT"?typeof HTMLInputElement!=="undefined"&&HTMLInputElement.prototype:typeof HTMLTextAreaElement!=="undefined"&&HTMLTextAreaElement.prototype;
    const setter=proto&&Object.getOwnPropertyDescriptor(proto,"value")?.set;
    if(setter){
     try{el._valueTracker?.setValue?.(cur);}catch{}
     setter.call(el,nextVal);
     usedNative=true;
    }
   }catch{}
   if(!usedNative)el.value=nextVal;
  }
  try{
   if(typeof Event==="function"&&typeof el.dispatchEvent==="function")el.dispatchEvent(new Event("input",{bubbles:true}));
  }catch{}
  if(!composerWriteVerified(existing,readComposerText(el),str,mode)){
   return{ok:false,needsCdp:true,isEditable,mode,payload,existingLength:existing.length,tag:el.tagName||"DIV",reason:"verification-failed"};
  }
  return{ok:true,tag:el.tagName||"DIV",mode,method:"dom-value"};
 }
 function collectTurnNodes(scope){
  const target=scope||document.querySelector(".agy-sheet")||root;
  if(!target||typeof target.querySelectorAll!=="function")return[];
  const raw=[...target.querySelectorAll("[data-message-author-role],[role='article'],[data-testid*='user-input'],.scroll-mt-4")];
  const rawSet=new Set(raw);
  const out=[];
  for(const el of raw){
   if(!el||hasClosest(el,"[data-agy-tools-ui],#agy-dream-wallpaper-v2,.surface-composer,[data-testid='agent-input-box']"))continue;
   let hasSelectedAncestor=false;
   for(let p=el.parentElement;p&&p!==target;p=p.parentElement){
    if(rawSet.has(p)){hasSelectedAncestor=true;break;}
   }
   if(hasSelectedAncestor)continue;
   const text=String(el.textContent||"").trim();
   if(!text)continue;
   const roleAttr=String(el.getAttribute?.("data-message-author-role")||"").toLowerCase();
   const testId=String(el.getAttribute?.("data-testid")||"").toLowerCase();
   const role=(roleAttr==="user"||testId.includes("user"))?"user":"assistant";
   out.push({el,index:out.length+1,role,preview:text.replace(/\s+/g," ").slice(0,48),text});
  }
  return out;
 }
 function extractConversation(){
  return collectTurnNodes(document.querySelector(".agy-sheet")||root).map(t=>({index:t.index,role:t.role,text:t.text}));
 }
 function removeTimelineRail(){
  const existing=document.getElementById?document.getElementById("agy-tools-timeline-rail"):[...document.body.children].find(c=>c.id==="agy-tools-timeline-rail");
  existing?.remove?.();
  lastRailSig="";
 }
 function syncTimelineRail(scope){
  const rawNav=String(config.turnNavigatorStyle||"").trim().toLowerCase();
  const navStyle=(rawNav==="prism-capsule"||rawNav==="subtle-tint"||rawNav==="minimal-line")?rawNav:"native";
  if(!config.timelineRailEnabled&&navStyle==="native"){removeTimelineRail();lastTurnCount=-1;lastFirstTurnEl=null;lastLastTurnEl=null;return 0;}
  const target=scope||document.querySelector(".agy-sheet")||root;
  if(!target||typeof target.querySelectorAll!=="function")return 0;
  const raw=[...target.querySelectorAll("[data-message-author-role],[role='article'],[data-testid*='user-input'],.scroll-mt-4")];
  if(raw.length===lastTurnCount&&raw.length>0&&raw[0]===lastFirstTurnEl&&raw[raw.length-1]===lastLastTurnEl&&document.getElementById?.("agy-tools-timeline-rail")){
   const rail=document.getElementById("agy-tools-timeline-rail");
   const appliedStyle=navStyle==="native"?"subtle-tint":navStyle;
   if(rail&&rail.getAttribute("data-agy-nav-style")!==appliedStyle)rail.setAttribute("data-agy-nav-style",appliedStyle);
   return lastTurnCount;
  }
  const turns=collectTurnNodes(target);
  lastTurnCount=raw.length;
  lastFirstTurnEl=raw[0]||null;
  lastLastTurnEl=raw[raw.length-1]||null;
  const sig=turns.length+"|"+(turns[0]?.preview||"")+"|"+(turns[turns.length-1]?.preview||"");
  let rail=document.getElementById?document.getElementById("agy-tools-timeline-rail"):[...document.body.children].find(c=>c.id==="agy-tools-timeline-rail");
  if(!rail){
   rail=document.createElement("nav");
   rail.id="agy-tools-timeline-rail";
   rail.setAttribute("data-agy-tools-ui","1");
   rail.setAttribute("aria-label","对话时间线导轨");
   document.body.append(rail);
  }
  const appliedStyle=navStyle==="native"?"subtle-tint":navStyle;
  if(rail.getAttribute("data-agy-nav-style")!==appliedStyle)rail.setAttribute("data-agy-nav-style",appliedStyle);
  if(sig!==lastRailSig){
   lastRailSig=sig;
   const dots=[];
   for(const turn of turns){
    const dot=document.createElement("button");
    dot.type="button";
    dot.className="agy-rail-dot";
    dot.setAttribute("data-agy-tools-ui","1");
    dot.setAttribute("data-role",turn.role);
    dot.setAttribute("title",`#${turn.index} (${turn.role==="user"?"我":"AI"}): ${turn.preview}`);
    dot.setAttribute("aria-label",`跳转到第 ${turn.index} 轮`);
    dot.onclick=()=>{try{turn.el.scrollIntoView?.({behavior:"smooth",block:"start"});}catch{}};
    dots.push(dot);
   }
   if(typeof rail.replaceChildren==="function")rail.replaceChildren(...dots);
   else{for(const ch of [...rail.children])ch.remove?.();rail.children.length=0;rail.append(...dots);}
  }
  return turns.length;
 }
 function removeComposerQuickUi(){
  composerPopOpen=false;
  for(const id of ["agy-tools-composer-btn","agy-tools-composer-pop"]){
   const node=document.getElementById?document.getElementById(id):[...document.body.children].find(c=>c.id===id);
   node?.remove?.();
  }
 }
 function emitHostAction(payload){
  try{
   if(typeof window.__agyToolsSend==="function"){
    window.__agyToolsSend(JSON.stringify({owner:config.owner,...payload}));
   }
  }catch{}
 }
 function syncToolsThemeAttr(){
  const mode=dark?"dark":"light";
  setTrackedAttr(document.documentElement,"data-agy-tools-theme",mode);
  for(const id of ["agy-tools-composer-btn","agy-tools-composer-pop","agy-tools-timeline-rail","agy-cyber-combo-hud","agy-tools-welcome-cards","agy-tools-fortune-toast"]){
   const node=document.getElementById?document.getElementById(id):[...document.body.children].find(c=>c.id===id);
   if(node)node.setAttribute("data-agy-theme",mode);
  }
 }
 const WELCOME_QUICK_CARDS=[
  {id:"card-audit",icon:"🔍",title:"代码体检",tag:"查漏重构",desc:"快速定位项目最易忽略的缺陷与重构细节",kind:"prompt",prompt:"请帮我快速体检当前改动的核心代码：检查边界条件、潜在空值异常、异步状态竞态以及可精简的冗余逻辑，给出简洁高价值的修复建议。"},
  {id:"card-plan",icon:"✨",title:"三步拆解",tag:"规划步骤",desc:"把模糊想法拆成清晰可执行的小步骤",kind:"prompt",prompt:"请帮我把这个想法拆解成 3 个清晰、可验证的实现步骤，每一步列出涉及文件、核心改动点与验收标准："},
  {id:"card-fortune",icon:"🌸",title:"星语签文",tag:"签到 +20✦",desc:"听听星语猫娘今天的运势与签到 (+20✦)",kind:"fortune"},
 ];
 function showFortune(data){
  const f=data?.fortune||data||{};
  if(!f.headline&&!f.advice)return{ok:false};
  clearTimeout(fortuneTimer);
  let el=document.getElementById?document.getElementById("agy-tools-fortune-toast"):[...document.body.children].find(c=>c.id==="agy-tools-fortune-toast");
  if(!el){
   el=document.createElement("div");
   el.id="agy-tools-fortune-toast";
   el.setAttribute("data-agy-tools-ui","1");
   el.setAttribute("role","status");
   el.onclick=()=>{clearTimeout(fortuneTimer);el.remove?.();};
   document.body.append(el);
  }
  el.setAttribute("data-agy-theme",dark?"dark":"light");
  const title=document.createElement("strong");
  title.setAttribute("data-agy-tools-ui","1");
  const rewardTag=data?.alreadyClaimed?"今日已签 · 好运续杯":`+${Number(data?.gained||20)}✦ 星尘签到`;
  title.textContent=`🌸 ${f.rank||"今日星语"} · ${f.headline||""} (${rewardTag})`;
  const body=document.createElement("div");
  body.setAttribute("data-agy-tools-ui","1");
  body.textContent=f.advice||"";
  if(typeof el.replaceChildren==="function")el.replaceChildren(title,body);
  else{el.innerHTML="";el.append(title,body);}
  fortuneTimer=setTimeout(()=>{el?.remove?.();},7000);
  return{ok:true};
 }
 function removeWelcomeCards(){
  clearTimeout(fortuneTimer);fortuneTimer=null;
  for(const id of ["agy-tools-welcome-cards","agy-tools-fortune-toast"]){
   const node=document.getElementById?document.getElementById(id):root.querySelector?.("#"+id);
   node?.remove?.();
  }
 }
 function findWelcomeAnchor(scope){
  if(!scope)return null;
  const marked=scope.querySelector?.("[data-agy-welcome-node]");
  if(marked)return marked;
  const wWrap=findWelcomeDiv(scope);
  if(wWrap){
   const h=wWrap.querySelector?.("h1,h2,h3,p,span");
   if(h&&!hasClosest(h,"[data-agy-tools-ui],aside,nav,header,button,form,.surface-composer"))return h;
   return wWrap;
  }
  for(const el of (scope.querySelectorAll?.("h1,h2,h3")||[])){
   if(hasClosest(el,"#agy-dream-wallpaper-v2,[data-agy-tools-ui],aside,nav,header,button,form,.surface-composer,"+protect))continue;
   const txt=String(el.textContent||"").trim();
   if(txt&&txt.length<=140&&GREETING_RE.test(txt))return el;
  }
  return null;
 }
 function syncWelcomeCards(scope){
  if(!config.welcomeCardsEnabled||!scope||scope.querySelector?.("[role=article],[data-message-author-role]")){removeWelcomeCards();return;}
  let existing=document.getElementById?document.getElementById("agy-tools-welcome-cards"):scope.querySelector?.("#agy-tools-welcome-cards");
  if(existing&&existing.isConnected){existing.setAttribute("data-agy-theme",dark?"dark":"light");return;}
  const wrap=document.createElement("div");
  wrap.id="agy-tools-welcome-cards";
  wrap.setAttribute("data-agy-tools-ui","1");
  wrap.setAttribute("data-agy-theme",dark?"dark":"light");
  for(const c of WELCOME_QUICK_CARDS){
   const btn=document.createElement("button");
   btn.type="button";btn.className="agy-wcard";
   btn.setAttribute("data-agy-tools-ui","1");
   btn.setAttribute("data-wcard-id",c.id);
   btn.title=c.title+" — "+c.desc;
   const iconEl=document.createElement("div");iconEl.className="agy-wcard-icon";iconEl.setAttribute("data-agy-tools-ui","1");
   iconEl.textContent=c.icon;
   const head=document.createElement("div");head.className="agy-wcard-head";head.setAttribute("data-agy-tools-ui","1");
   head.textContent=c.title;
   const desc=document.createElement("div");desc.className="agy-wcard-desc";desc.setAttribute("data-agy-tools-ui","1");
   desc.textContent=c.tag||c.desc;
   btn.append(iconEl,head,desc);
   btn.onclick=()=>{
    if(c.kind==="fortune"){emitHostAction({type:"daily-fortune"});return;}
    const check=inspectComposer();
    if(check.found&&check.hasContent){
     showFortune({fortune:{rank:"✦ 保护提示",headline:"输入框已有草稿，已交由主控台安全确认",advice:"为防止覆盖原有内容，请从输入框旁 ✦ 菜单或主控台选择追加/替换。"},alreadyClaimed:true,gained:0});
     emitHostAction({type:"welcome-card-prompt",title:c.title,prompt:c.prompt});
     return;
    }
    const ins=insertPrompt(c.prompt,{mode:"fill",allowDirectFallback:false});
    if(!ins?.ok)emitHostAction({type:"welcome-card-prompt",title:c.title,prompt:c.prompt});
   };
   wrap.append(btn);
  }
  const anchor=findWelcomeAnchor(scope);
  if(anchor&&anchor!==scope&&typeof anchor.after==="function"&&anchor.parentElement)anchor.after(wrap);
  else if(anchor&&anchor!==scope&&anchor.parentElement)anchor.parentElement.append(wrap);
  else scope.append(wrap);
 }
 function getComposerRect(){
  const target=findComposerContainer();
  if(!target||hasClosest(target,"[data-agy-tools-ui],#agy-dream-wallpaper-v2")||typeof target.getBoundingClientRect!=="function")return null;
  const r=target.getBoundingClientRect();
  if(!r||!(r.width>0&&r.height>0))return null;
  return{left:Math.round(r.left),top:Math.round(r.top),width:Math.round(r.width),height:Math.round(r.height),innerWidth:Number(innerWidth||1200),innerHeight:Number(innerHeight||800)};
 }
 let pendingPopConflict=null;
 function renderComposerPopover(btn){
  let pop=document.getElementById?document.getElementById("agy-tools-composer-pop"):[...document.body.children].find(c=>c.id==="agy-tools-composer-pop");
  if(!composerPopOpen){pendingPopConflict=null;pop?.remove?.();return;}
  if(!pop){
   pop=document.createElement("div");
   pop.id="agy-tools-composer-pop";
   pop.setAttribute("data-agy-tools-ui","1");
   pop.setAttribute("role","dialog");
   document.body.append(pop);
  }
  pop.setAttribute("data-agy-theme",dark?"dark":"light");
  const nodes=[];
  const head=document.createElement("div");head.className="agy-pop-head";head.setAttribute("data-agy-tools-ui","1");
  const title=document.createElement("span");title.textContent="✦ Antigravity-tools 快捷助手";title.setAttribute("data-agy-tools-ui","1");
  const closeBtn=document.createElement("button");closeBtn.type="button";closeBtn.className="agy-pop-close";closeBtn.textContent="×";closeBtn.setAttribute("data-agy-tools-ui","1");
  closeBtn.onclick=()=>{composerPopOpen=false;pendingPopConflict=null;pop.remove();};
  head.append(title,closeBtn);
  const actionsRow=document.createElement("div");actionsRow.className="agy-pop-actions";actionsRow.setAttribute("data-agy-tools-ui","1");
  const mdBtn=document.createElement("button");mdBtn.type="button";mdBtn.className="agy-pop-btn";mdBtn.textContent="📝 导出 Markdown";mdBtn.setAttribute("data-agy-tools-ui","1");
  mdBtn.onclick=()=>{emitHostAction({type:"export-chat",format:"markdown",turns:extractConversation()});composerPopOpen=false;pendingPopConflict=null;pop.remove();};
  const jsonBtn=document.createElement("button");jsonBtn.type="button";jsonBtn.className="agy-pop-btn";jsonBtn.textContent="📦 导出 JSON";jsonBtn.setAttribute("data-agy-tools-ui","1");
  jsonBtn.onclick=()=>{emitHostAction({type:"export-chat",format:"json",turns:extractConversation()});composerPopOpen=false;pendingPopConflict=null;pop.remove();};
  actionsRow.append(mdBtn,jsonBtn);
  nodes.push(head,actionsRow);
  if(pendingPopConflict){
   const warn=document.createElement("div");warn.className="agy-pop-warn";warn.setAttribute("data-agy-tools-ui","1");
   const wMsg=document.createElement("div");wMsg.setAttribute("data-agy-tools-ui","1");
   wMsg.textContent=`⚠️ 检测到输入框已有 ${pendingPopConflict.existingLength} 字内容，请选择插入「${pendingPopConflict.title}」的方式：`;
   const wBtns=document.createElement("div");wBtns.className="agy-pop-warn-actions";wBtns.setAttribute("data-agy-tools-ui","1");
   const appBtn=document.createElement("button");appBtn.type="button";appBtn.className="agy-pop-warn-btn";appBtn.textContent="➕ 追加到末尾";appBtn.setAttribute("data-agy-tools-ui","1");
   appBtn.onclick=()=>{insertPrompt(pendingPopConflict.content,{mode:"append"});pendingPopConflict=null;composerPopOpen=false;pop.remove();};
   const repBtn=document.createElement("button");repBtn.type="button";repBtn.className="agy-pop-warn-btn danger";repBtn.textContent="⚠ 覆盖并填入";repBtn.setAttribute("data-agy-tools-ui","1");
   repBtn.onclick=()=>{insertPrompt(pendingPopConflict.content,{mode:"replace"});pendingPopConflict=null;composerPopOpen=false;pop.remove();};
   const canBtn=document.createElement("button");canBtn.type="button";canBtn.className="agy-pop-warn-btn";canBtn.textContent="取消";canBtn.setAttribute("data-agy-tools-ui","1");
   canBtn.onclick=()=>{pendingPopConflict=null;renderComposerPopover(btn);};
   wBtns.append(appBtn,repBtn,canBtn);
   warn.append(wMsg,wBtns);
   nodes.push(warn);
  }
  const cards=Array.isArray(config.promptCards)?config.promptCards:[];
  if(cards.length){
   for(const card of cards.slice(0,12)){
    const cBtn=document.createElement("button");cBtn.type="button";cBtn.className="agy-pop-card";cBtn.setAttribute("data-agy-tools-ui","1");
    const strong=document.createElement("strong");strong.textContent=card.title||"提示词";strong.setAttribute("data-agy-tools-ui","1");
    cBtn.append(strong);
    if(card.category){const cat=document.createElement("span");cat.className="agy-pop-cat";cat.textContent="["+card.category+"]";cat.setAttribute("data-agy-tools-ui","1");cBtn.append(cat);}
    cBtn.onclick=()=>{
     const check=inspectComposer();
     if(check.found&&check.hasContent){
      pendingPopConflict={title:card.title||"提示词",content:card.content||"",existingLength:check.length};
      renderComposerPopover(btn);
      return;
     }
     insertPrompt(card.content||"",{mode:"fill"});
     pendingPopConflict=null;composerPopOpen=false;pop.remove();
    };
    nodes.push(cBtn);
   }
  }else{
   const emptyBtn=document.createElement("button");emptyBtn.type="button";emptyBtn.className="agy-pop-card";emptyBtn.textContent="⚙ 在 Antigravity-tools 添加常用提示词…";emptyBtn.setAttribute("data-agy-tools-ui","1");
   emptyBtn.onclick=()=>{emitHostAction({type:"open-hub",tab:"enhance"});composerPopOpen=false;pendingPopConflict=null;pop.remove();};
   nodes.push(emptyBtn);
  }
  if(typeof pop.replaceChildren==="function")pop.replaceChildren(...nodes);
  else{for(const ch of [...pop.children])ch.remove?.();pop.children.length=0;pop.append(...nodes);}
  const bRect=btn?.getBoundingClientRect?.();
  if(bRect&&bRect.width>0){
   pop.style.left=Math.max(12,Math.min((innerWidth||1200)-318,bRect.right-304))+"px";
   pop.style.bottom=Math.max(60,(innerHeight||800)-bRect.top+8)+"px";
   pop.style.right="auto";
  }else{
   pop.style.right="22px";pop.style.bottom="118px";pop.style.left="auto";
  }
 }
 function syncComposerQuickBtn(measuredAnchorRect=null){
  if(!config.composerQuickBtnEnabled){removeComposerQuickUi();return;}
  let btn=document.getElementById?document.getElementById("agy-tools-composer-btn"):[...document.body.children].find(c=>c.id==="agy-tools-composer-btn");
  if(!btn){
   btn=document.createElement("button");
   btn.id="agy-tools-composer-btn";
   btn.type="button";
   btn.textContent="✦";
   btn.setAttribute("data-agy-tools-ui","1");
   btn.setAttribute("title","Antigravity-tools 快捷助手（提示词 / 导出对话）");
   btn.setAttribute("aria-label","打开 Antigravity-tools 快捷助手");
   btn.onclick=(ev)=>{ev?.stopPropagation?.();composerPopOpen=!composerPopOpen;pendingPopConflict=null;renderComposerPopover(btn);};
   document.body.append(btn);
  }
  btn.setAttribute("data-agy-theme",dark?"dark":"light");
  const r=measuredAnchorRect;
  if(r&&r.width>0&&r.height>0){
   btn.style.left=Math.max(12,Math.min((innerWidth||1200)-36,r.right-36))+"px";
   btn.style.top=Math.max(12,r.top-34)+"px";
   btn.style.right="auto";btn.style.bottom="auto";
  }else{
   btn.style.right="22px";btn.style.bottom="82px";btn.style.left="auto";btn.style.top="auto";
  }
  if(composerPopOpen)renderComposerPopover(btn);
 }

 function nowMs(){return typeof performance!=="undefined"&&typeof performance.now==="function"?performance.now():Date.now();}
 function stopShaderLoop(){
  if(shaderRafId&&typeof cancelAnimationFrame==="function"){try{cancelAnimationFrame(shaderRafId);}catch{}}
  shaderRafId=0;shaderLastTs=0;
 }
 function resizeShaderCanvas(){
  if(!shaderCanvas)return;
  const dpr=Math.max(1,Math.min(1.25,Number(window.devicePixelRatio||1)));
  const w=Math.max(1,Math.round((innerWidth||1200)*dpr));
  const h=Math.max(1,Math.round((innerHeight||800)*dpr));
  if(shaderCanvas.width!==w)shaderCanvas.width=w;
  if(shaderCanvas.height!==h)shaderCanvas.height=h;
 }
 function hasActiveShaderWork(ts){
  if(!active||!config.shaderEnabled||document.hidden)return false;
  if(shaderParticles.length>0)return true;
  if(blackholeUntil>ts)return true;
  if(config.shaderAtFieldAlert!==false&&(config.shaderAlertLevel==="warn"||config.shaderAlertLevel==="critical"))return true;
  return false;
 }
 function drawHexCell(ctx,cx,cy,r){
  ctx.beginPath();
  for(let i=0;i<6;i++){
   const ang=(Math.PI/3)*i;
   const x=cx+r*Math.cos(ang),y=cy+r*Math.sin(ang);
   if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
  ctx.closePath();
  ctx.stroke();
 }
 function renderShaderFrame(tsArg){
  shaderRafId=0;
  if(!shaderCanvas||!shaderCtx||document.hidden||!active||!config.shaderEnabled)return;
  const ts=typeof tsArg==="number"?tsArg:nowMs();
  if(shaderLastTs&&(ts-shaderLastTs)<32&&shaderParticles.length===0&&blackholeUntil<=ts){
   if(hasActiveShaderWork(ts)&&typeof requestAnimationFrame==="function")shaderRafId=requestAnimationFrame(renderShaderFrame);
   return;
  }
  shaderLastTs=ts;
  const dpr=Math.max(1,Math.min(1.25,Number(window.devicePixelRatio||1)));
  const w=shaderCanvas.width||1200,h=shaderCanvas.height||800;
  shaderCtx.clearRect(0,0,w,h);

  // 1. EVA Hexagonal AT-Field Perimeter Alert (edge-only 38px band, center 100% clear)
  if(config.shaderAtFieldAlert!==false&&(config.shaderAlertLevel==="warn"||config.shaderAlertLevel==="critical")){
   const isCrit=config.shaderAlertLevel==="critical";
   const pulse=0.35+0.28*Math.sin(ts*0.0045);
   shaderCtx.save();
   shaderCtx.strokeStyle=isCrit?`rgba(244,63,94,${pulse.toFixed(3)})`:`rgba(245,158,11,${(pulse*0.85).toFixed(3)})`;
   shaderCtx.lineWidth=1.2*dpr;
   const stepX=34*dpr,r=14*dpr,band=36*dpr;
   for(let x=r;x<w;x+=stepX){
    drawHexCell(shaderCtx,x,band*0.45,r);
    drawHexCell(shaderCtx,x,h-band*0.45,r);
   }
   for(let y=band*1.2;y<h-band;y+=stepX*0.86){
    drawHexCell(shaderCtx,band*0.45,y,r);
    drawHexCell(shaderCtx,w-band*0.45,y,r);
   }
   shaderCtx.restore();
  }

  // 2. /compact Blackhole Gravitational Singularity
  if(blackholeUntil>ts){
   const dur=Math.max(1,blackholeUntil-blackholeStart);
   const prog=Math.max(0,Math.min(1,(ts-blackholeStart)/dur));
   const cx=w*0.5,cy=h*0.5;
   const maxR=Math.min(w,h)*0.24*(1-prog*0.78);
   shaderCtx.save();
   const grad=shaderCtx.createRadialGradient(cx,cy,Math.max(2,maxR*0.12),cx,cy,Math.max(8,maxR));
   grad.addColorStop(0,"rgba(8,5,18,0.92)");
   grad.addColorStop(0.48,"rgba(168,85,247,0.62)");
   grad.addColorStop(0.82,"rgba(56,189,248,0.28)");
   grad.addColorStop(1,"rgba(0,0,0,0)");
   shaderCtx.fillStyle=grad;
   shaderCtx.beginPath();
   shaderCtx.arc(cx,cy,Math.max(8,maxR),0,Math.PI*2);
   shaderCtx.fill();
   for(let i=0;i<24;i++){
    const ang=i*(Math.PI*2/24)+prog*9.5;
    const dist=maxR*(1.35-prog*1.1)*((i%3)*0.22+0.6);
    const px=cx+Math.cos(ang)*dist,py=cy+Math.sin(ang)*dist;
    shaderCtx.fillStyle=i%2===0?"rgba(250,204,21,0.85)":"rgba(232,121,249,0.85)";
    shaderCtx.beginPath();
    shaderCtx.arc(px,py,Math.max(1.5,3.2*dpr*(1-prog*0.5)),0,Math.PI*2);
    shaderCtx.fill();
   }
   shaderCtx.restore();
  }

  // 3. Stardust Arcade Combo Particles
  if(shaderParticles.length){
   shaderCtx.save();
   for(let i=shaderParticles.length-1;i>=0;i--){
    const p=shaderParticles[i];
    p.x+=p.vx;p.y+=p.vy;p.vy+=0.14*dpr;p.life-=0.032;
    if(p.life<=0){shaderParticles.splice(i,1);continue;}
    shaderCtx.fillStyle=`rgba(${p.rgb},${Math.max(0,p.life).toFixed(2)})`;
    shaderCtx.beginPath();
    shaderCtx.arc(p.x,p.y,Math.max(1,p.size*p.life),0,Math.PI*2);
    shaderCtx.fill();
   }
   shaderCtx.restore();
  }

  if(hasActiveShaderWork(ts)&&typeof requestAnimationFrame==="function"){
   shaderRafId=requestAnimationFrame(renderShaderFrame);
  }
 }
 function scheduleShaderFrame(){
  if(shaderRafId||document.hidden||!active||!config.shaderEnabled)return;
  if(hasActiveShaderWork(nowMs())&&typeof requestAnimationFrame==="function"){
   shaderRafId=requestAnimationFrame(renderShaderFrame);
  }
 }
 function spawnComboSparks(originX,originY,burst=6){
  if(!shaderCanvas||config.shaderComboParticles===false||document.hidden)return;
  const dpr=Math.max(1,Math.min(1.25,Number(window.devicePixelRatio||1)));
  const palette=["185,155,234","56,189,248","250,204,21","244,114,182","52,211,153"];
  for(let i=0;i<burst;i++){
   if(shaderParticles.length>=140)shaderParticles.shift();
   const ang=Math.random()*Math.PI*2,spd=(1.4+Math.random()*3.6)*dpr;
   shaderParticles.push({
    x:originX*dpr,y:originY*dpr,
    vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd-1.5*dpr,
    size:(2+Math.random()*2.6)*dpr,
    life:0.85+Math.random()*0.25,
    rgb:palette[(comboCount+i)%palette.length],
   });
  }
  scheduleShaderFrame();
 }
 function bumpCombo(source="keystroke"){
  if(!config.shaderEnabled||config.shaderComboParticles===false)return;
  comboCount++;
  if(comboHud){
   const tier=comboCount>=60?"hyper":comboCount>=25?"super":"normal";
   const prefix=tier==="hyper"?"⚡ HYPER":tier==="super"?"🔥 SUPER":"✦ COMBO";
   comboHud.textContent=`${prefix} x${comboCount}`;
   comboHud.setAttribute("data-tier",tier);
   comboHud.setAttribute("data-visible","1");
  }
  clearTimeout(comboDecayTimer);
  comboDecayTimer=setTimeout(()=>{
   comboCount=0;
   if(comboHud)comboHud.setAttribute("data-visible","0");
  },3200);
  const comp=findComposerContainer();
  const rect=comp?.getBoundingClientRect?.();
  const sx=rect&&rect.width>0?(rect.left+Math.min(rect.width-24,48+(comboCount*13)%Math.max(60,rect.width-80))):((innerWidth||1200)*0.55);
  const sy=rect&&rect.height>0?(rect.top+16):((innerHeight||800)*0.78);
  spawnComboSparks(sx,sy,5);
  if(comboCount>0&&comboCount%50===0){
   emitHostAction({type:"cyber-combo",count:comboCount,source});
  }
 }
 function triggerEffect(kind="blackhole"){
  if(!active||!config.shaderEnabled)return{ok:false,reason:"shader-disabled"};
  const ts=nowMs();
  if(kind==="blackhole"&&config.shaderBlackHoleCompact!==false){
   blackholeStart=ts;
   blackholeUntil=ts+1800;
   spawnComboSparks((innerWidth||1200)*0.5,(innerHeight||800)*0.5,24);
   scheduleShaderFrame();
   return{ok:true,effect:"blackhole"};
  }
  spawnComboSparks((innerWidth||1200)*0.5,(innerHeight||800)*0.5,18);
  scheduleShaderFrame();
  return{ok:true,effect:"burst"};
 }
 function removeShaderField(){
  stopShaderLoop();
  clearTimeout(comboDecayTimer);comboDecayTimer=null;comboCount=0;
  shaderParticles.length=0;blackholeUntil=0;
  if(shaderKeyHandler&&typeof document.removeEventListener==="function"){
   document.removeEventListener("keydown",shaderKeyHandler);
  }
  if(shaderResizeHandler&&typeof window.removeEventListener==="function"){
   window.removeEventListener("resize",shaderResizeHandler);
  }
  shaderKeyHandler=null;shaderResizeHandler=null;
  shaderCanvas?.remove?.();shaderCanvas=null;shaderCtx=null;
  comboHud?.remove?.();comboHud=null;
  document.documentElement.classList.remove("agy-cyber-vignette");
 }
 function syncShaderField(){
  if(!config.shaderEnabled||config.performanceGuardEnabled){removeShaderField();return;}
  if(config.shaderEdgeVignette!==false)document.documentElement.classList.add("agy-cyber-vignette");
  else document.documentElement.classList.remove("agy-cyber-vignette");
  if(!shaderCanvas){
   shaderCanvas=document.createElement("canvas");
   shaderCanvas.id="agy-cyber-shader-v1";
   shaderCanvas.setAttribute("data-agy-tools-ui","1");
   shaderCanvas.setAttribute("aria-hidden","true");
   document.body.append(shaderCanvas);
   shaderCtx=typeof shaderCanvas.getContext==="function"?shaderCanvas.getContext("2d"):null;
   resizeShaderCanvas();
   shaderResizeHandler=()=>resizeShaderCanvas();
   if(typeof window.addEventListener==="function")window.addEventListener("resize",shaderResizeHandler);
  }
  if(!comboHud){
   comboHud=document.createElement("div");
   comboHud.id="agy-cyber-combo-hud";
   comboHud.setAttribute("data-agy-tools-ui","1");
   comboHud.setAttribute("data-visible","0");
   comboHud.textContent="✦ COMBO x0";
   document.body.append(comboHud);
  }
  if(!shaderKeyHandler&&typeof document.addEventListener==="function"){
   shaderKeyHandler=ev=>{
    const k=String(ev?.key||"");
    if(k==="Shift"||k==="Control"||k==="Alt"||k==="Meta"||k==="CapsLock")return;
    bumpCombo("keystroke");
   };
   document.addEventListener("keydown",shaderKeyHandler);
  }
  scheduleShaderFrame();
 }

 const GLOW_PALETTES={
  google:{hex:["#4285f4","#ea4335","#fbbc05","#34a853"]},
  gemini:{hex:["#4e8ff8","#a855f7","#38bdf8","#ec4899"]},
  prism:{hex:["#38bdf8","#34d399","#facc15","#f472b6"]},
 };
 const GLOW_PROPS=["--agy-g1","--agy-g2","--agy-g3","--agy-g4","--agy-glow-aura-op","--agy-glow-aura-op-light","--agy-glow-ring-op","--agy-glow-ring-op-light"];
 function removeGlowLayers(hostEl){
  const scope=hostEl||document;
  for(const id of ["agy-composer-glow-aura","agy-composer-glow-ring"]){
   const node=scope.querySelector?.("#"+id)||(document.getElementById?document.getElementById(id):null);
   node?.remove?.();
  }
  if(hostEl)restoreTrackedAttr(hostEl,"data-agy-composer-glow-gpu");
 }
 function mountGlowLayers(hostEl){
  if(!hostEl||typeof hostEl.prepend!=="function"||typeof hostEl.append!=="function")return;
  setTrackedAttr(hostEl,"data-agy-composer-glow-gpu","1");
  let aura=hostEl.querySelector?.("#agy-composer-glow-aura");
  if(!aura){
   aura=document.createElement("div");
   aura.id="agy-composer-glow-aura";
   aura.setAttribute("data-agy-tools-ui","1");
   aura.setAttribute("aria-hidden","true");
   const maskWrap=document.createElement("div");
   maskWrap.className="agy-glow-aura-mask";
   maskWrap.setAttribute("data-agy-tools-ui","1");
   maskWrap.setAttribute("aria-hidden","true");
   const rotor=document.createElement("div");
   rotor.className="agy-glow-rotor";
   rotor.setAttribute("data-agy-tools-ui","1");
   rotor.setAttribute("aria-hidden","true");
   maskWrap.append(rotor);
   aura.append(maskWrap);
   hostEl.prepend(aura);
  }
  let ring=hostEl.querySelector?.("#agy-composer-glow-ring");
  if(!ring){
   ring=document.createElement("div");
   ring.id="agy-composer-glow-ring";
   ring.setAttribute("data-agy-tools-ui","1");
   ring.setAttribute("aria-hidden","true");
   const rotor=document.createElement("div");
   rotor.className="agy-glow-rotor";
   rotor.setAttribute("data-agy-tools-ui","1");
   rotor.setAttribute("aria-hidden","true");
   ring.append(rotor);
   hostEl.append(ring);
  }
 }
 function applyComposerGlow(){
  const docEl=document.documentElement;
  if(!config.composerGlowEnabled){
   docEl.classList.remove("agy-composer-glow-on");
   for(const prop of GLOW_PROPS)restoreStyleProp(docEl,prop);
   if(markedGlowEl){removeGlowLayers(markedGlowEl);restoreTrackedAttr(markedGlowEl,"data-agy-composer-glow");markedGlowEl=null;}
   return;
  }
  const styleKey=GLOW_PALETTES[config.composerGlowStyle]?config.composerGlowStyle:"google";
  const pal=GLOW_PALETTES[styleKey];
  const pct=Math.max(20,Math.min(100,Number(config.composerGlowIntensity??70)))/100;
  const auraDark=Math.max(0.18,Math.min(0.56,0.18+0.32*pct));
  const auraLight=Math.max(0.12,Math.min(0.38,0.12+0.22*pct));
  const ringDark=Math.max(0.45,Math.min(0.98,0.55+0.40*pct));
  const ringLight=Math.max(0.38,Math.min(0.90,0.42+0.42*pct));
  docEl.classList.add("agy-composer-glow-on");
  for(let i=0;i<4;i++){
   variable(docEl,"--agy-g"+(i+1),pal.hex[i]);
  }
  variable(docEl,"--agy-glow-aura-op",auraDark.toFixed(3));
  variable(docEl,"--agy-glow-aura-op-light",auraLight.toFixed(3));
  variable(docEl,"--agy-glow-ring-op",ringDark.toFixed(3));
  variable(docEl,"--agy-glow-ring-op-light",ringLight.toFixed(3));
 }
 function syncGlowTarget(){
  if(!config.composerGlowEnabled){
   if(markedGlowEl){removeGlowLayers(markedGlowEl);restoreTrackedAttr(markedGlowEl,"data-agy-composer-glow");markedGlowEl=null;}
   return;
  }
  const valid=findComposerContainer();
  if(markedGlowEl&&markedGlowEl!==valid){
   removeGlowLayers(markedGlowEl);
   restoreTrackedAttr(markedGlowEl,"data-agy-composer-glow");
   markedGlowEl=null;
  }
  if(valid){
   mark(valid,"data-agy-composer-glow");
   mountGlowLayers(valid);
   markedGlowEl=valid;
  }
 }

 function findComposerContainer(){
  const base=findComposerRawTarget();
  if(!base)return null;
  let cur=base;
  const ctrlSel='[data-testid="send-button"],[data-testid="permissions-selector-trigger"],[data-testid="model-selector-trigger"],button[aria-label*="Voice"],button[aria-label*="语音"]';
  const inputSel='[contenteditable="true"],textarea,[data-testid="agent-input-box"]';
  for(let i=0;i<3&&cur&&cur.parentElement&&cur.parentElement!==root&&cur.parentElement!==document.body;i++){
   if(cur.matches?.('#antigravity\\.agentSidePanelInputBox,.surface-composer-card,.surface-composer,[data-testid="agent-input-box"]')&&cur.querySelector?.(inputSel)&&cur.querySelector?.(ctrlSel)){
    return cur;
   }
   const p=cur.parentElement;
   if(!p||hasClosest(p,"[data-agy-tools-ui],#agy-dream-wallpaper-v2")||p.matches?.('[data-testid="conversation-view"],[data-testid="conversation-view-scroll-container"],[role="main"],main'))break;
   const pr=p.getBoundingClientRect?.();
   if(pr&&pr.height>460)break;
   cur=p;
  }
  return base;
 }
 function findComposerDragToolbar(composerEl){
  if(!composerEl||typeof composerEl.querySelector!=="function")return null;
  const modelBtn=composerEl.querySelector('[data-testid="model-selector-trigger"],[data-testid*="model"],[aria-label*="model" i]')||
   [...(composerEl.querySelectorAll?.("button,[role='button']")||[])].find(b=>/\b(Gemini|Claude|GPT|Sonnet|Opus|Flash|Pro|Neon|o[134])\b/i.test(String(b.textContent||"")));
  const permBtn=composerEl.querySelector('[data-testid*="permission" i],[aria-label*="permission" i],[aria-label*="Turbo" i],[aria-label*="Auto" i],[aria-label*="microphone" i],[aria-label*="voice" i]')||
   [...(composerEl.querySelectorAll?.("button,[role='button']")||[])].find(b=>/\b(Turbo|Local|Permissions?|Auto|Safe|Review|Plan|Fast)\b/i.test(String(b.textContent||"")));
  if(modelBtn&&permBtn&&modelBtn!==permBtn){
   for(let p=modelBtn.parentElement;p&&composerEl.contains(p);p=p.parentElement){
    if(p.contains?.(permBtn)){
     if(p!==composerEl)return p;
     break;
    }
   }
  }
  const single=modelBtn||permBtn;
  if(single&&single.parentElement&&composerEl.contains(single.parentElement)&&single.parentElement!==composerEl){
   return single.parentElement;
  }
  const candidates=[...(composerEl.querySelectorAll?.("div")||[])].filter(d=>{
   if(d===composerEl||hasClosest(d,"[data-agy-tools-ui],[contenteditable='true']"))return false;
   const btns=d.querySelectorAll?.("button,[role='button']")||[];
   return btns.length>=2;
  });
  return candidates.length?candidates[candidates.length-1]:(single?.parentElement||null);
 }
 function isPointerInComposerBlankGap(composerEl,ev){
  if(!composerEl||!ev)return false;
  if(ev.button!==undefined&&ev.button!==0)return false;
  const target=ev.target;
  if(!target||(typeof composerEl.contains==="function"&&!composerEl.contains(target)))return false;
  const blockedSel='button,a,input,textarea,select,label,[role="button"],[role="combobox"],[role="menuitem"],[role="listbox"],[role="option"],[role="tab"],[aria-haspopup],[tabindex="0"],[data-testid*="button"],[data-testid*="trigger"],[data-testid*="permissions"],[data-testid*="voice"],[data-testid*="mic"],[data-testid*="send"],[data-testid*="model"],[contenteditable="true"],[data-agy-tools-ui],[data-agy-hive-own],[data-agy-mr-own],[data-agy-td-own]';
  if(hasClosest(target,blockedSel))return false;
  try{
   const cur=typeof getComputedStyle==="function"?getComputedStyle(target)?.cursor:"";
   if(cur==="pointer")return false;
  }catch{}
  const cx=Number(ev.clientX),cy=Number(ev.clientY);
  const hasCoords=Number.isFinite(cx)&&Number.isFinite(cy);
  const compRect=typeof composerEl.getBoundingClientRect==="function"?composerEl.getBoundingClientRect():null;
  if(hasCoords&&compRect&&compRect.width>0&&compRect.height>0){
   if((cy>=compRect.top-4&&cy<=compRect.top+12)||(cx<=compRect.left+12||cx>=compRect.right-12))return true;
  }
  const bar=dragToolbarEl&&dragToolbarEl.isConnected?dragToolbarEl:null;
  if(bar&&typeof bar.getBoundingClientRect==="function"){
   const br=bar.getBoundingClientRect();
   if(br&&br.width>0&&br.height>0&&hasCoords){
    if(cy<br.top-8||cy>br.bottom+8)return false;
    const ctrls=bar.querySelectorAll?.('button,a,input,textarea,select,[role="button"],[role="combobox"],[aria-haspopup],[tabindex="0"],[data-testid*="button"],[data-testid*="trigger"],[data-testid*="permissions"],[data-testid*="voice"],[data-testid*="mic"],[data-testid*="send"],[data-testid*="model"]')||[];
    for(const ctrl of ctrls){
     const cr=ctrl.getBoundingClientRect?.();
     if(!cr||cr.width<=0||cr.height<=0)continue;
     if(cx>=cr.left-1&&cx<=cr.right+1&&cy>=cr.top-1&&cy<=cr.bottom+1)return false;
    }
    return true;
   }
  }
  if(bar&&typeof bar.contains==="function"&&bar.contains(target))return true;
  if(!bar&&hasCoords&&compRect&&compRect.width>0&&compRect.height>0){
   const bandTop=Math.max(compRect.top+Math.max(20,compRect.height*0.4),compRect.bottom-54);
   return cy>=bandTop&&cy<=compRect.bottom+6;
  }
  return Boolean(bar&&bar===composerEl);
 }
 function computeMaxComposerLift(composerEl){
  const h=composerEl?.getBoundingClientRect?.().height||110;
  let paneH=innerHeight||800;
  for(let p=composerEl?.parentElement,d=0;p&&p!==document.body&&d<8;p=p.parentElement,d++){
   if(p.matches?.('.agy-sheet,main,[role="main"],[data-testid="conversation-view"]')){
    const r=p.getBoundingClientRect?.();
    if(r&&r.height>180){paneH=Math.min(paneH,r.height);break;}
   }
  }
  return Math.max(80,Math.round(paneH-h-96));
 }
 function syncComposerUnclip(composerEl,lifted){
  if(!lifted||!composerEl){
   for(const el of dragUnclippedEls)restoreTrackedAttr(el,"data-agy-composer-unclip");
   dragUnclippedEls.clear();
   return;
  }
  const compRect=composerEl.getBoundingClientRect?.();
  const compH=compRect?.height||110;
  const keep=new Set();
  let p=composerEl.parentElement,depth=0;
  while(p&&p!==root&&p!==document.body&&depth<5){
   if(p.matches?.(".agy-sheet,main,[role='main'],[data-testid='conversation-view'],[data-testid='conversation-view-scroll-container'],[data-agy-dream-reading]"))break;
   const r=p.getBoundingClientRect?.();
   if(r&&r.height>compH+160)break;
   try{
    const cs=getComputedStyle(p);
    if(dragUnclippedEls.has(p)||cs.overflow==="hidden"||cs.overflowX==="hidden"||cs.overflowY==="hidden"||cs.overflow==="clip"||cs.overflowY==="clip"||String(cs.contain||"").includes("paint")){
     setTrackedAttr(p,"data-agy-composer-unclip","1");
     dragUnclippedEls.add(p);
     keep.add(p);
    }
   }catch{}
   p=p.parentElement;depth++;
  }
  for(const el of [...dragUnclippedEls]){
   if(!keep.has(el)){restoreTrackedAttr(el,"data-agy-composer-unclip");dragUnclippedEls.delete(el);}
  }
 }
 function clearComposerUnderflow(){
  if(composerSlotEl){
   restoreStyleProp(composerSlotEl,"--agy-composer-lift-h");
   restoreTrackedAttr(composerSlotEl,"data-agy-composer-slot");
   composerSlotEl=null;
  }
  if(composerUnderflowEl){
   restoreTrackedAttr(composerUnderflowEl,"data-agy-composer-underflow");
   composerUnderflowEl=null;
  }
  document.documentElement.classList.remove("agy-composer-lifted-flow");
 }
 function findChatSiblingForSlot(slotEl){
  const parent=slotEl?.parentElement;
  if(!parent||parent===document.body||parent===document.documentElement)return null;
  const slotRect=slotEl.getBoundingClientRect?.();
  if(slotRect&&slotRect.height>Math.min(340,(innerHeight||800)*0.45))return null;
  try{
   const pcs=typeof getComputedStyle==="function"?getComputedStyle(parent):null;
   if(pcs&&pcs.display==="flex"&&(pcs.flexDirection==="row"||pcs.flexDirection==="row-reverse"))return null;
  }catch{}
  const kids=parent.children?[...parent.children]:[];
  for(const sib of kids){
   if(!sib||sib===slotEl||hasClosest(sib,"[data-agy-tools-ui],[data-agy-hive-own],#agy-dream-wallpaper-v2"))continue;
   if(sib.matches?.("[data-agy-browser-hole-el='1'],webview,iframe")||sib.querySelector?.("[data-agy-browser-hole-el='1'],webview,iframe"))continue;
   const sr=sib.getBoundingClientRect?.();
   if(slotRect&&slotRect.width>0&&sr&&sr.width>0){
    if(Math.abs(sr.left-slotRect.left)>Math.max(80,slotRect.width*0.5)&&sr.bottom>slotRect.top+24)continue;
   }
   if(sib.matches?.(".agy-sheet,[data-testid='conversation-view'],[data-agy-dream-reading],main,[role='main']"))return sib;
   if(sr&&sr.height>100){
    try{
     const cs=typeof getComputedStyle==="function"?getComputedStyle(sib):null;
     const oy=cs?(cs.overflowY||cs.overflow||""):"";
     if(oy==="auto"||oy==="scroll"||sib.scrollHeight>sib.clientHeight+10||sib.querySelector?.("[data-message-author-role],[role='article'],.turn-box"))return sib;
    }catch{
     return sib;
    }
   }
  }
  return null;
 }
 function syncComposerUnderflow(composerEl,lifted){
  if(!lifted||!composerEl){clearComposerUnderflow();return;}
  let candidate=composerEl,slot=null,scrollEl=null;
  for(let depth=0;depth<=2&&candidate&&candidate!==root&&candidate!==document.body;depth++){
   const cr0=candidate.getBoundingClientRect?.();
   if(cr0&&cr0.height>Math.min(340,(innerHeight||800)*0.45))break;
   const foundScroll=findChatSiblingForSlot(candidate);
   if(foundScroll){slot=candidate;scrollEl=foundScroll;break;}
   candidate=candidate.parentElement;
  }
  if(!slot||!scrollEl){clearComposerUnderflow();return;}
  if(composerSlotEl&&composerSlotEl!==slot){
   restoreStyleProp(composerSlotEl,"--agy-composer-lift-h");
   restoreTrackedAttr(composerSlotEl,"data-agy-composer-slot");
  }
  if(composerUnderflowEl&&composerUnderflowEl!==scrollEl){
   restoreTrackedAttr(composerUnderflowEl,"data-agy-composer-underflow");
  }
  const sr=slot.getBoundingClientRect?.();
  const cr=composerEl.getBoundingClientRect?.();
  const liftH=Math.max(44,Math.round((sr&&sr.height>0?sr.height:0)||(cr&&cr.height>0?cr.height:110)));
  composerSlotEl=slot;
  composerUnderflowEl=scrollEl;
  variable(slot,"--agy-composer-lift-h",liftH+"px");
  setTrackedAttr(slot,"data-agy-composer-slot","1");
  setTrackedAttr(scrollEl,"data-agy-composer-underflow","1");
  document.documentElement.classList.add("agy-composer-lifted-flow");
 }
 function updateComposerDragPill(offsetPx,show=true){
  if(!show){
   composerDragPill?.remove?.();
   composerDragPill=null;
   return;
  }
  if(!composerDragPill||!composerDragPill.isConnected){
   composerDragPill=document.createElement("div");
   composerDragPill.id="agy-composer-drag-pill";
   composerDragPill.setAttribute("data-agy-tools-ui","1");
   document.body.append(composerDragPill);
  }
  composerDragPill.setAttribute("data-agy-theme",dark?"dark":"light");
  composerDragPill.textContent=offsetPx>0?`↕ 输入框上移 +${offsetPx}px · 双击空白归位`:"↕ 已到底部原生位置";
  const r=dragComposerEl?.getBoundingClientRect?.();
  if(r&&r.width>0){
   composerDragPill.style.left=Math.max(12,Math.min((innerWidth||1200)-230,Math.round(r.left+r.width/2-110)))+"px";
   composerDragPill.style.top=Math.max(12,Math.round(r.top-30))+"px";
  }else{
   composerDragPill.style.left="50%";
   composerDragPill.style.top="48%";
  }
 }
 function applyComposerOffset(offsetPx,opts={}){
  const animateReset=Boolean(opts.animateReset);
  const notify=opts.notify!==false;
  const maxLift=computeMaxComposerLift(dragComposerEl);
  const clamped=Math.max(0,Math.min(maxLift,Math.round(Number(offsetPx)||0)));
  composerOffsetY=clamped;
  if(!dragComposerEl)return clamped;
  if(animateReset&&dragComposerEl.classList){
   clearTimeout(composerDragSnapTimer);
   dragComposerEl.classList.add("agy-composer-snap-reset");
   composerDragSnapTimer=setTimeout(()=>{dragComposerEl?.classList?.remove?.("agy-composer-snap-reset");},200);
  }
  variable(dragComposerEl,"--agy-composer-offset-y",clamped+"px");
  setTrackedAttr(dragComposerEl,"data-agy-composer-lifted",clamped>0?"1":"0");
  syncComposerUnclip(dragComposerEl,clamped>0);
  syncComposerUnderflow(dragComposerEl,clamped>0);
  if(notify){
   if(config.composerQuickBtnEnabled)syncComposerQuickBtn(dragComposerEl.getBoundingClientRect?.()||null);
   try{
    if(typeof CustomEvent==="function"&&typeof window.dispatchEvent==="function"){
     window.dispatchEvent(new CustomEvent("agy-composer-moved",{detail:{offsetY:clamped}}));
    }
   }catch{}
  }
  return clamped;
 }
 function setDragShield(on){
  if(!on){
   dragShieldEl?.remove?.();
   dragShieldEl=null;
   return;
  }
  if(!dragShieldEl||!dragShieldEl.isConnected){
   dragShieldEl=document.createElement("div");
   dragShieldEl.id="agy-drag-capture-shield";
   dragShieldEl.setAttribute("data-agy-tools-ui","1");
   Object.assign(dragShieldEl.style,{position:"fixed",inset:"0",zIndex:"2147483640",background:"transparent",cursor:"ns-resize",pointerEvents:"auto"});
   document.body?.append?.(dragShieldEl);
  }
 }
 function finishComposerDrag(commit=true){
  if(composerDragRaf&&typeof cancelAnimationFrame==="function"){try{cancelAnimationFrame(composerDragRaf);}catch{}}
  composerDragRaf=0;
  setDragShield(false);
  const st=composerDragState;
  composerDragState=null;
  if(st&&typeof window.removeEventListener==="function"){
   window.removeEventListener("pointermove",st.onMove,true);
   window.removeEventListener("pointerup",st.onUp,true);
   window.removeEventListener("pointercancel",st.onCancel,true);
   if(st.onBlur)window.removeEventListener("blur",st.onBlur,true);
  }
  document.documentElement.classList.remove("agy-composer-dragging");
  updateComposerDragPill(0,false);
  if(st?.moved){
   if(commit)emitHostAction({type:"composer-offset-change",offsetY:composerOffsetY});
   else applyComposerOffset(st.startOffset,{animateReset:true});
  }
 }
 function detachComposerDrag(){
  finishComposerDrag(false);
  clearTimeout(composerDragSnapTimer);composerDragSnapTimer=null;
  if(dragComposerEl&&composerDownHandler&&typeof dragComposerEl.removeEventListener==="function"){
   dragComposerEl.removeEventListener("pointerdown",composerDownHandler,true);
   if(composerDblHandler)dragComposerEl.removeEventListener("dblclick",composerDblHandler);
  }
  composerDownHandler=null;composerDblHandler=null;
  if(composerResizeHandler&&typeof window.removeEventListener==="function"){
   window.removeEventListener("resize",composerResizeHandler);
  }
  composerResizeHandler=null;
  if(composerResizeObs){try{composerResizeObs.disconnect?.();}catch{}composerResizeObs=null;}
  if(dragToolbarEl){restoreTrackedAttr(dragToolbarEl,"data-agy-composer-drag-bar");dragToolbarEl=null;}
  if(dragComposerEl){
   restoreStyleProp(dragComposerEl,"--agy-composer-offset-y");
   restoreTrackedAttr(dragComposerEl,"data-agy-composer-lifted");
   restoreTrackedAttr(dragComposerEl,"data-agy-composer-draggable");
   dragComposerEl.classList?.remove?.("agy-composer-snap-reset");
   dragComposerEl=null;
  }
  syncComposerUnclip(null,false);
  clearComposerUnderflow();
  document.documentElement.classList.remove("agy-composer-drag-on");
  document.documentElement.classList.remove("agy-composer-dragging");
  document.documentElement.classList.remove("agy-composer-lifted-flow");
 }
 function syncComposerDrag(){
  if(config.composerDragEnabled===false){detachComposerDrag();return;}
  const target=findComposerContainer();
  if(!target){
   if(composerDragState?.moved&&dragComposerEl?.isConnected)return;
   detachComposerDrag();
   return;
  }
  document.documentElement.classList.add("agy-composer-drag-on");
  if(dragComposerEl&&dragComposerEl!==target){
   if(composerDragState?.moved&&dragComposerEl.isConnected)return;
   detachComposerDrag();
  }
  document.documentElement.classList.add("agy-composer-drag-on");
  dragComposerEl=target;
  setTrackedAttr(dragComposerEl,"data-agy-composer-draggable","1");
  if(!composerResizeObs&&typeof ResizeObserver==="function"){
   composerResizeObs=new ResizeObserver(()=>{
    if(!active||!dragComposerEl)return;
    if(composerOffsetY>0)applyComposerOffset(composerOffsetY,{notify:true});
    else{
     if(config.composerQuickBtnEnabled)syncComposerQuickBtn(dragComposerEl.getBoundingClientRect?.()||null);
     try{
      if(typeof CustomEvent==="function"&&typeof window.dispatchEvent==="function"){
       window.dispatchEvent(new CustomEvent("agy-composer-moved",{detail:{offsetY:0}}));
      }
     }catch{}
    }
   });
   try{composerResizeObs.observe(dragComposerEl);}catch{}
  }
  const nextBar=findComposerDragToolbar(dragComposerEl);
  if(dragToolbarEl&&dragToolbarEl!==nextBar)restoreTrackedAttr(dragToolbarEl,"data-agy-composer-drag-bar");
  dragToolbarEl=nextBar;
  if(dragToolbarEl)setTrackedAttr(dragToolbarEl,"data-agy-composer-drag-bar","1");
  if(!composerDownHandler&&typeof dragComposerEl.addEventListener==="function"){
   composerDownHandler=ev=>{
    if(!active||config.composerDragEnabled===false)return;
    if(!isPointerInComposerBlankGap(dragComposerEl,ev))return;
    finishComposerDrag(false);
    try{dragComposerEl.setPointerCapture?.(ev.pointerId);}catch{}
    setDragShield(true);
    const startY=Number(ev.clientY||0),startOffset=composerOffsetY;
    let latestY=startY;
    const onMove=mv=>{
     if(composerDragState?.pointerId!==undefined&&mv.pointerId!==undefined&&mv.pointerId!==composerDragState.pointerId)return;
     latestY=Number(mv.clientY||0);
     const dy=startY-latestY;
     if(!composerDragState.moved){
      if(Math.abs(dy)<4)return;
      composerDragState.moved=true;
      document.documentElement.classList.add("agy-composer-dragging");
     }
     mv.preventDefault?.();
     const targetOff=startOffset+dy;
     if(typeof requestAnimationFrame==="function"){
      if(!composerDragRaf){
       composerDragRaf=requestAnimationFrame(()=>{
        composerDragRaf=0;
        const applied=applyComposerOffset(startOffset+(startY-latestY));
        updateComposerDragPill(applied,true);
       });
      }
     }else{
      const applied=applyComposerOffset(targetOff);
      updateComposerDragPill(applied,true);
     }
    };
    const onUp=up=>{
     if(composerDragState?.pointerId!==undefined&&up?.pointerId!==undefined&&up.pointerId!==composerDragState.pointerId)return;
     if(composerDragState?.moved)applyComposerOffset(startOffset+(startY-latestY));
     finishComposerDrag(true);
    };
    const onCancel=ce=>{
     if(composerDragState?.pointerId!==undefined&&ce?.pointerId!==undefined&&ce.pointerId!==composerDragState.pointerId)return;
     finishComposerDrag(false);
    };
    const onBlur=()=>{
     if(composerDragState?.moved)applyComposerOffset(startOffset+(startY-latestY));
     finishComposerDrag(Boolean(composerDragState?.moved));
    };
    composerDragState={pointerId:ev.pointerId,startY,startOffset,moved:false,onMove,onUp,onCancel,onBlur};
    if(typeof window.addEventListener==="function"){
     window.addEventListener("pointermove",onMove,true);
     window.addEventListener("pointerup",onUp,true);
     window.addEventListener("pointercancel",onCancel,true);
     window.addEventListener("blur",onBlur,true);
    }
   };
   composerDblHandler=ev=>{
    if(!active||config.composerDragEnabled===false)return;
    if(!isPointerInComposerBlankGap(dragComposerEl,ev))return;
    if(composerOffsetY>0){
     ev.preventDefault?.();
     applyComposerOffset(0,{animateReset:true});
     emitHostAction({type:"composer-offset-change",offsetY:0});
    }
   };
   dragComposerEl.addEventListener("pointerdown",composerDownHandler,true);
   dragComposerEl.addEventListener("dblclick",composerDblHandler);
  }
  if(!composerResizeHandler&&typeof window.addEventListener==="function"){
   composerResizeHandler=()=>{if(active&&composerOffsetY>0)applyComposerOffset(composerOffsetY,{notify:true});};
   window.addEventListener("resize",composerResizeHandler);
  }
  if(!composerDragState?.moved)applyComposerOffset(composerOffsetY,{notify:false});
 }
 function setComposerOffset(nextY){
  const applied=applyComposerOffset(nextY,{animateReset:composerOffsetY>0&&Number(nextY)===0});
  return{ok:true,offsetY:applied};
 }

 function scan(forceFullTrans=false){
  if(!active)return;
  totalScans++;
  const dead=[];
  for(const el of savedStyles.keys())if(!el.isConnected)dead.push(el);
  for(const el of savedAttrs.keys())if(!el.isConnected)dead.push(el);
  for(const el of savedGreetings.keys())if(!el.isConnected)dead.push(el);
  for(const n of savedPillNodes.keys())if(!n.isConnected)savedPillNodes.delete(n);
  for(const el of dead){
   restoreElement(el);seen.delete(el);
   if(el===markedGlowEl)markedGlowEl=null;
   if(el===dragComposerEl)detachComposerDrag();
  }
  const area=geometry();
  const areaKey=`${Math.round(area.width)}x${Math.round(area.height)}x${Math.round(Number(innerWidth||0))}x${Math.round(Number(innerHeight||0))}`;
  const nowTs=Date.now();
  if(areaKey!==lastScanAreaKey){scanEpoch++;pendingFullScan=true;lastScanAreaKey=areaKey;}
  const doFull=Boolean(
   forceFullTrans||
   pendingFullScan||
   config.hostScanMode==="full"||
   (nowTs-lastFullScanAt)>30000||
   pendingScanRoots.size>96||
   pendingScanRoots.has(document.body)||
   pendingScanRoots.has(root)||
   pendingScanRoots.has(area.scope)
  );
  let incRoots=null,ancestorCandidates=[];
  if(doFull){
   pendingFullScan=false;
   pendingScanRoots.clear();
   lastFullScanAt=nowTs;
  }else{
   incrementalScans++;
   const raw=[];
   for(const r of pendingScanRoots){
    if(!r||r.nodeType!==1||!r.isConnected)continue;
    if(area.scope&&typeof area.scope.contains==="function"&&!area.scope.contains(r)&&!(typeof r.contains==="function"&&r.contains(area.scope)))continue;
    const expanded=hasClosest(r,".scroll-mt-4,[data-message-author-role],[role=article],article")||r;
    raw.push(area.scope&&typeof area.scope.contains==="function"&&area.scope.contains(expanded)?expanded:r);
   }
   pendingScanRoots.clear();
   const dedup=[];
   for(const cand of raw){
    if(dedup.includes(cand))continue;
    if(dedup.some(p=>p!==cand&&typeof p.contains==="function"&&p.contains(cand)))continue;
    for(let i=dedup.length-1;i>=0;i--){
     if(typeof cand.contains==="function"&&cand.contains(dedup[i]))dedup.splice(i,1);
    }
    dedup.push(cand);
   }
   incRoots=dedup;
   const ancSet=new Set();
   for(const dr of dedup){
    for(let p=dr.parentElement;p;p=p.parentElement){
     negSeenEpoch.delete(p);
     if(!ancSet.has(p))ancSet.add(p);
     if(p===area.scope||p===root)break;
    }
   }
   ancestorCandidates=[...ancSet];
  }
  applyGreetings(area.scope);
  syncWillowHomeGlow(area.scope);
  syncHomeCrystalEmblem(area.scope);
  syncNightLamp();
  syncWillowStreamReveal(area.scope);
  syncCodeBlockFold(area.scope,incRoots);
  syncWillowShortModelPill();
  syncForkChatButtons(area.scope);
  syncEnhancedCompact();
  applyHasRules();
  applyTranslations(forceFullTrans);
  syncGlowTarget();
  syncComposerDrag();
  const anchorEl=config.composerQuickBtnEnabled?findComposerContainer():null;
  const anchorRect=anchorEl?anchorEl.getBoundingClientRect():null;
  if(config.skinEnabled===false){
   syncTimelineRail(area.scope);
   syncComposerQuickBtn(anchorRect);
   syncWelcomeCards(area.scope);
   if(observer&&typeof observer.takeRecords==="function")observer.takeRecords();
   return;
  }
  if(!doFull&&incRoots&&incRoots.length===0){
   syncTimelineRail(area.scope);
   syncComposerQuickBtn(anchorRect);
   syncWelcomeCards(area.scope);
   syncWorkspacePresetDom(area.scope,[]);
   if(observer&&typeof observer.takeRecords==="function")observer.takeRecords();
   return;
  }
  // Phase 1: Read-only DOM & layout measurements
  const pal=resolvePalette();
  const fadeSel=".absolute.bottom-0.pointer-events-none";
  const fadePool=doFull?qAllSafe(area.scope,fadeSel):querySelfAndAll(incRoots,fadeSel);
  const fadeMarks=[];
  for(const fade of fadePool){
   if(fade.hasAttribute?.("data-agy-dream-fade"))continue;
   const rect=fade.getBoundingClientRect();
   if(rect.height<=80&&rect.width>area.width*.3&&getComputedStyle(fade).backgroundImage.includes("linear-gradient"))fadeMarks.push(fade);
  }
  const bleedSel=".md-sticky-message-bleed";
  const bleedPool=doFull?qAllSafe(area.scope,bleedSel):querySelfAndAll(incRoots,bleedSel);
  const bleedWraps=[];
  for(const bleed of bleedPool){
   if(bleed.parentElement&&!bleed.parentElement.hasAttribute?.("data-agy-bleed-wrap")&&!hasClosest(bleed,"[data-agy-tools-ui]"))bleedWraps.push(bleed.parentElement);
  }
  const ancestorClears=[];
  for(let parent=area.scope;parent&&root.contains(parent);parent=parent.parentElement){
   if(!nativeBackgrounds.has(parent))nativeBackgrounds.set(parent,getComputedStyle(parent).backgroundColor);
   if(!parent.hasAttribute?.("data-agy-dream-clear"))ancestorClears.push(parent);
   if(parent===root)break;
  }
  const articleSel=".scroll-mt-4,[role=article],article,.prose,.markdown-body,[data-message-author-role],[data-testid*=message]";
  const articlePool=doFull?qAllSafe(area.scope,articleSel):querySelfAndAll(incRoots,articleSel);
  const readingPlates=[];
  const segmentNodes=[];
  const staleSegments=[];
  const needSegments=config.outputMode==="glass";
  const allScopeArticles=needSegments?Array.from(qAllSafe(area.scope,articleSel)):[];
  const recentGlassSet=needSegments?new Set(allScopeArticles.slice(-16)):null;
  if(needSegments&&allScopeArticles.length>16){
   for(let i=0;i<allScopeArticles.length-16;i++){
    for(const seg of qAllSafe(allScopeArticles[i],"[data-agy-dream-segment]"))staleSegments.push(seg);
   }
  }
  for(const article of articlePool){
   if(hasClosest(article,"[data-agy-tools-ui]"))continue;
   const plate=article.closest?.(".scroll-mt-4,[data-message-author-role]")||article;
   if(!plate.hasAttribute?.("data-agy-dream-reading"))readingPlates.push(plate);
   seen.add(plate);
   if(needSegments&&(!recentGlassSet||recentGlassSet.has(article))){
    for(const segment of qAllSafe(article,"p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,table")){
     if(!segment.hasAttribute?.("data-agy-dream-segment")&&!segment.parentElement?.closest("ul,ol,blockquote,table,pre,.monaco-editor,.cm-editor,.xterm,form"))segmentNodes.push(segment);
    }
   }
  }
  const compSel='#antigravity\\.agentSidePanelInputBox,[data-testid="agent-input-box"],.surface-composer-card,.surface-composer';
  const compPool=doFull?qAllSafe(area.scope,compSel):querySelfAndAll(incRoots,compSel);
  const composerPlates=[];
  for(const composer of compPool){
   if(hasClosest(composer,"[data-agy-tools-ui]")||seen.has(composer))continue;
   const pr=composer.getBoundingClientRect();
   if(pr.height<=area.height*0.42&&pr.width<=area.width*0.96)composerPlates.push(composer);
  }
  const SURFACE_SEL="div,main,section,aside,nav,header,form,textarea,pre,code,[contenteditable=true],[role=dialog],[role=menu],[role=listbox]";
  const surfacePool=doFull?qAllSafe(root,SURFACE_SEL):[...ancestorCandidates,...querySelfAndAll(incRoots,SURFACE_SEL)];
  const actions=[];
  for(const el of surfacePool){
   if(area.scope!==el&&typeof area.scope.contains==="function"&&!area.scope.contains(el))continue;
   if(seen.has(el)||el===layer||el===baseBackdrop||el===style||el===customThemeStyle||el===browserHoleGuardStyle||el.closest?.("#agy-dream-wallpaper-v2,#agy-dream-base-backdrop-v2,[data-agy-tools-ui]")){seen.add(el);continue;}
   if(el.matches?.("[data-agy-browser-hole-el='1'],webview,iframe,[data-testid*='browser-hole'],[data-testid*='browser-pane-viewport']")||el.closest?.("[data-agy-browser-hole-el='1'],webview,iframe,[data-testid*='browser-hole']")){seen.add(el);continue;}
   if(!doFull&&negSeenEpoch.get(el)===scanEpoch)continue;
   if(el.closest(protect)&&!el.matches(protect)){seen.add(el);continue;}
   const rect=el.getBoundingClientRect();if(rect.width<1||rect.height<1)continue;
   const css=getComputedStyle(el),bg=css.backgroundColor;
   nativeBackgrounds.set(el,bg);
   if(el.matches?.(protect)){actions.push(["protect",el,surfaceBackground(el)]);seen.add(el);continue;}
   if(bg!=="rgba(0, 0, 0, 0)"&&bg!=="transparent"&&((el.matches?.('aside,nav,[role=navigation],[data-testid="conversation-list-sidebar"]')&&rect.width<innerWidth*.38)||(el.matches?.('header,.titlebar,[data-testid="title-menu-bar"]')&&rect.height<innerHeight*.22)||(rect.left<=32&&rect.width<innerWidth*.35&&rect.height>innerHeight*.55)||(rect.top<90&&rect.width>innerWidth*.65&&rect.height<110))){
    actions.push(["chrome",el]);seen.add(el);continue;
   }
   if(el.matches?.('#antigravity\\.agentSidePanelInputBox,[data-testid="agent-input-box"],.surface-composer,.surface-composer-card')){actions.push(["card",el]);seen.add(el);continue;}
   if(el.matches?.("div,main,section,form")&&rect.width>innerWidth*.38&&rect.height>innerHeight*.30){actions.push(["clear",el]);seen.add(el);continue;}
   negSeenEpoch.set(el,scanEpoch);
  }
  // Phase 2: Guarded batch DOM writes
  for(const fade of fadeMarks)mark(fade,"data-agy-dream-fade");
  for(const wrap of bleedWraps)mark(wrap,"data-agy-bleed-wrap");
  for(const parent of ancestorClears)mark(parent,"data-agy-dream-clear");
  for(const plate of readingPlates)mark(plate,"data-agy-dream-reading");
  for(const staleSeg of staleSegments)restoreTrackedAttr(staleSeg,"data-agy-dream-segment");
  for(const segment of segmentNodes)mark(segment,"data-agy-dream-segment");
  for(const plate of composerPlates){if(!seen.has(plate)){mark(plate,"data-agy-dream-card");variable(plate,"--agy-dream-card-bg",pal.cardBg);seen.add(plate);}}
  for(const [kind,el,val] of actions){
   if(kind==="protect"){mark(el,"data-agy-dream-protect");variable(el,"--agy-dream-old-bg",val);}
   else if(kind==="chrome"){mark(el,"data-agy-dream-chrome");variable(el,"--agy-dream-chrome-bg",pal.chromeBg);}
   else if(kind==="card"){mark(el,"data-agy-dream-card");variable(el,"--agy-dream-card-bg",pal.cardBg);}
   else if(kind==="clear"){mark(el,"data-agy-dream-clear");}
  }
  let pCount=0,sCount=0;
  for(const [el,m] of savedAttrs.entries()){
   if(!el.isConnected)continue;
   if(m.has("data-agy-dream-protect"))pCount++;
   if(m.has("data-agy-dream-clear"))sCount++;
  }
  cachedProtectedCount=pCount;
  cachedSurfacesCount=sCount;
  syncTimelineRail(area.scope);
  syncComposerQuickBtn(anchorRect);
  syncWelcomeCards(area.scope);
  syncWorkspacePresetDom(area.scope,incRoots);
  if(observer&&typeof observer.takeRecords==="function")observer.takeRecords();
 }

 function schedule(){
  if(isTranslating||!active)return;
  const now=Date.now();
  if(!scanFirstQueuedAt)scanFirstQueuedAt=now;
  clearTimeout(timer);
  const guard=Boolean(config.performanceGuardEnabled);
  const maxWait=guard?1400:900,delay=guard?520:320;
  const wait=(now-scanFirstQueuedAt)>=maxWait?0:delay;
  timer=setTimeout(()=>{scanFirstQueuedAt=0;scan(false);},wait);
 }
 function onThemeChange(){
  if(!active)return;
  const nextDark=detectHostDark();
  if(nextDark!==dark){
   dark=nextDark;
   bumpScanEpoch();
   syncToolsThemeAttr();
   applyComposerGlow();
   if(config.skinEnabled!==false)applyPalette();
  }
 }
 function onVisibilityChange(){
  if(!active)return;
  if(document.hidden)document.documentElement.classList.add("agy-tab-hidden");
  else document.documentElement.classList.remove("agy-tab-hidden");
  syncVideoPlayback();
  syncHtmlVisibility();
  if(document.hidden){stopShaderLoop();stopAtmoLoop();removeWillowHomeGlow();detachRimPointerHandlers();}
  else{scheduleShaderFrame();syncAtmosphere();syncWillowHomeGlow(document.querySelector(".agy-sheet")||root);syncHomeCrystalEmblem(document.querySelector(".agy-sheet")||root);syncNightLamp();}
 }

 async function update(next){
  let transChanged=false;
  if(next&&next.translationDict&&typeof next.translationDict==="object"){
   cachedTransDict=next.translationDict;
   cachedTransPatterns=(Array.isArray(next.translationPatterns)?next.translationPatterns:[]).map(p=>({re:new RegExp(p.source,p.flags),repl:p.repl}));
   cachedTransKey=next.translationKey||next.translationLang||"custom";
   transChanged=true;
  }
  if(next&&(next.translationEnabled!==config.translationEnabled||next.translationLang!==config.translationLang||next.translationTranslateAttrs!==config.translationTranslateAttrs)){
   transChanged=true;
  }
  if(next&&typeof next.compiledCssThemes==="string"){
   cachedCssThemes=next.compiledCssThemes;
   cachedHasRules=Array.isArray(next.cssHasRules)?next.cssHasRules:[];
   cachedCssThemesKey=next.cssThemesKey||"custom";
  }else if(next&&next.cssThemesKey==="none"){
   cachedCssThemes="";
   cachedHasRules=[];
   cachedCssThemesKey="none";
   clearHasMarks();
  }
  if(next&&typeof next.compiledPresetsCss==="string"){
   cachedPresetsCss=next.compiledPresetsCss;
  }
  if(next&&typeof next.compiledWidgetCss==="string"){
   cachedWidgetCss=next.compiledWidgetCss;
   if(cachedCssThemesKey==="none")cachedCssThemesKey=next.cssThemesKey||"custom";
  }else if(next&&(next.cssThemesKey==="none"||next.compiledCssThemes!==undefined)){
   cachedWidgetCss="";
  }
  const prevOutputMode=config.outputMode,prevSkinOn=config.skinEnabled!==false,prevPreset=config.activeWorkspacePreset,prevScanMode=config.hostScanMode;
  const merged={...config,...next};
  if(!next.image&&!next.mediaUrl&&!next.htmlUrl&&!next.html&&currentSource){
   if(merged.mediaType==="video")merged.mediaUrl=currentSource;
   else if(merged.mediaType==="html"){if(String(currentSource).startsWith("http"))merged.htmlUrl=currentSource;else merged.html=currentSource;}
   else merged.image=currentSource;
  }
  config=merged;
  if(merged.outputMode!==prevOutputMode||(merged.skinEnabled!==false)!==prevSkinOn||merged.activeWorkspacePreset!==prevPreset||merged.hostScanMode!==prevScanMode){
   bumpScanEpoch();
  }
  if(next&&"composerOffsetY" in next&&!composerDragState?.moved){
   composerOffsetY=Math.max(0,Math.min(1200,Math.round(Number(next.composerOffsetY)||0)));
  }
  dark=detectHostDark();
  syncToolsThemeAttr();
  const skinOn=config.skinEnabled!==false;
  const wallOn=skinOn&&config.wallpaperEnabled!==false;
  const extTheme=(config.communityThemeId&&config.communityThemeId!=="off")?"community":((config.hakimiThemePreset&&config.hakimiThemePreset!=="off")||(config.hakimiTheme&&config.hakimiTheme.preset&&config.hakimiTheme.preset!=="off"))?"hakimi":"";
  if(skinOn&&extTheme)document.documentElement.setAttribute("data-agy-external-theme-active",extTheme);
  else document.documentElement.removeAttribute("data-agy-external-theme-active");
  if(wallOn)document.documentElement.classList.add("agy-wallpaper-on");
  else document.documentElement.classList.remove("agy-wallpaper-on");
  if(skinOn){
   document.documentElement.classList.add("agy-dream-active-v2");
   applyPalette();
  }else{
   document.documentElement.classList.remove("agy-dream-active-v2");
  document.documentElement.removeAttribute("data-agy-external-theme-active");
   document.documentElement.classList.remove("agy-wallpaper-on");
   document.documentElement.classList.remove("agy-custom-text");
   clearPaletteStyles();
  }
  applyCssThemes();
  applyWillow();
  applyFont();
  applyComposerGlow();
  syncShaderField();
  root.setAttribute("data-agy-output-mode",config.outputMode==="glass"?"glass":"transparent");
  layer.style.display=wallOn?"block":"none";
  layer.style.opacity=String(config.opacity??.55);
  layer.style.setProperty("--agy-dream-scrim",String(config.scrim??0));
  if(wallOn){
   await mountMedia(config);
   syncVideoPlayback();
   syncAtmosphere();
  }else{
   removeAtmosphere();
   clearMediaElements();
  }
  if(!initialized){initialized=true;scan(true);}
  else{
   const area=geometry();
   applyGreetings(area.scope);
   syncWelcomeCards(area.scope);
   syncWillowHomeGlow(area.scope);
   syncHomeCrystalEmblem(area.scope);
   syncNightLamp();
   syncWillowStreamReveal(area.scope);
   syncCodeBlockFold(area.scope);
   syncWillowShortModelPill();
   syncForkChatButtons(area.scope);
   syncForkTreeUi();
   syncEnhancedCompact();
   syncWorkspacePresetDom(area.scope);
   applyTranslations(transChanged);
   syncGlowTarget();
   syncComposerDrag();
   const anchorEl=config.composerQuickBtnEnabled?findComposerContainer():null;
   syncTimelineRail(area.scope);
   syncComposerQuickBtn(anchorEl?anchorEl.getBoundingClientRect():null);
  }
  if(observer&&typeof observer.takeRecords==="function")observer.takeRecords();
 }

 function beginFontChunk(fontKey,family){fontChunkBuffers.set(fontKey,{family,parts:[]});return true;}
 function pushFontChunk(fontKey,b64){
  const entry=fontChunkBuffers.get(fontKey);if(!entry)return false;
  const bin=atob(b64),bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  entry.parts.push(bytes);return true;
 }
 async function commitFontChunk(fontKey){
  const entry=fontChunkBuffers.get(fontKey);fontChunkBuffers.delete(fontKey);
  if(!entry||typeof FontFace!=="function"||!document.fonts)return false;
  try{
   let total=0;for(const p of entry.parts)total+=p.length;
   const merged=new Uint8Array(total);let off=0;
   for(const p of entry.parts){merged.set(p,off);off+=p.length;}
   const face=new FontFace(entry.family,merged,{display:"swap"});
   await face.load();
   const prev=loadedFonts.get(entry.family);
   if(prev){try{document.fonts.delete(prev);}catch{}}
   document.fonts.add(face);
   loadedFonts.set(entry.family,face);
   loadedFontKey=fontKey;
   return true;
  }catch{return false;}
 }

 function beginChunk(mediaKey,mime){chunkBuffers.set(mediaKey,{mime,parts:[]});return true;}
 function pushChunk(mediaKey,b64){
  const entry=chunkBuffers.get(mediaKey);if(!entry)return false;
  const bin=atob(b64),bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  entry.parts.push(bytes);return true;
 }
 async function commitChunk(mediaKey){
  const entry=chunkBuffers.get(mediaKey);chunkBuffers.delete(mediaKey);
  if(!entry||typeof URL==="undefined"||typeof URL.createObjectURL!=="function"||typeof Blob!=="function")return false;
  const blobUrl=URL.createObjectURL(new Blob(entry.parts,{type:entry.mime}));
  mediaFallbackKey=null;
  await mountMedia({...config,mediaKey,mediaType:entry.mime.startsWith("video/")?"video":"image",mime:entry.mime,mediaUrl:blobUrl,image:entry.mime.startsWith("image/")?blobUrl:undefined});
  geometry();
  return true;
 }

 function destroy(){
  active=false;imageSeq++;clearTimeout(timer);scanFirstQueuedAt=0;pendingTransRoots.clear();pendingScanRoots.clear();
  observer?.disconnect();themeObserver?.disconnect();resize?.disconnect();holeResizeObserver?.disconnect();htmlHoleObserver?.disconnect();
  holeResizeObserver=null;htmlHoleObserver=null;lastHoleSyncKey="";
  for(const el of holeElSet){try{el.removeAttribute?.("data-agy-browser-hole-el");}catch{}}
  for(const el of holeAncSet){try{el.removeAttribute?.("data-agy-browser-hole-anc");}catch{}}
  holeElSet.clear();holeAncSet.clear();
  document.documentElement?.removeAttribute?.("data-agy-browser-hole-active");
  if(mql&&typeof mql.removeEventListener==="function")mql.removeEventListener("change",onThemeChange);
  if(typeof document.removeEventListener==="function"){
   document.removeEventListener("visibilitychange",onVisibilityChange);
   if(docPopClickHandler)document.removeEventListener("click",docPopClickHandler);
  }
  docPopClickHandler=null;
  detachComposerDrag();
  if(markedGlowEl)removeGlowLayers(markedGlowEl);
  else removeGlowLayers(null);
  removeTimelineRail();
  removeComposerQuickUi();
  removeWelcomeCards();
  removeWillowHomeGlow();
  removeHomeCrystalEmblem();
  removeNightLamp();
  removeCodeBlockFold();
  restoreWillowShortModelPill();
  removeForkChatButtons();
  removeEnhancedCompact();
  removeWorkspacePresetMarks();
  clearHasMarks();
  removeAtmosphere();
  removeShaderField();
  restoreAllTranslations();
  if(typeof document.fonts!=="undefined"&&document.fonts){
   for(const face of loadedFonts.values()){try{document.fonts.delete(face);}catch{}}
  }
  loadedFonts.clear();fontChunkBuffers.clear();loadedFontKey=null;
  cachedCssThemes="";cachedWidgetCss="";cachedPresetsCss="";cachedHasRules=[];cachedCssThemesKey="none";streamRevealSeeded=false;
  clearMediaElements();chunkBuffers.clear();
  baseBackdrop.remove();layer.remove();style.remove();customThemeStyle.remove();widgetPackStyle.remove();bgPresetStyle.remove();browserHoleGuardStyle.remove();
  document.documentElement.classList.remove("agy-dream-active-v2");
  document.documentElement.removeAttribute("data-agy-external-theme-active");
  document.documentElement.classList.remove("agy-wallpaper-on");
  document.documentElement.classList.remove("agy-custom-text");
  document.documentElement.classList.remove("agy-font-active");
  document.documentElement.classList.remove("agy-font-code");
  document.documentElement.classList.remove("agy-willow-topline");
  document.documentElement.classList.remove("agy-willow-scroll");
  document.documentElement.classList.remove("agy-willow-color-on");
  document.documentElement.classList.remove("agy-willow-stream-reveal");
  document.documentElement.classList.remove("agy-perf-guard");
  document.documentElement.classList.remove("agy-composer-glow-on");
  document.documentElement.classList.remove("agy-tab-hidden");
  document.documentElement.classList.remove("agy-composer-drag-on");
  document.documentElement.classList.remove("agy-composer-dragging");
  document.documentElement.classList.remove("agy-composer-lifted-flow");
  if(appliedLatteMode){document.body.classList?.remove?.("ctp-latte-mode");appliedLatteMode=false;}
  markedGlowEl=null;
  if(activeBlobUrl){try{URL.revokeObjectURL(activeBlobUrl);}catch{}activeBlobUrl=null;}
  for(const el of [...new Set([...savedStyles.keys(),...savedAttrs.keys(),...savedGreetings.keys()])])restoreElement(el);
  delete window[key];return{removed:true};
 }

 document.head.append(style,customThemeStyle,widgetPackStyle,bgPresetStyle,browserHoleGuardStyle);document.body.prepend(baseBackdrop,layer);
 if(wantsSkin)document.documentElement.classList.add("agy-dream-active-v2");
 await update(config);
 const OWN_MUTATION_SEL="#agy-dream-wallpaper-v2,#agy-dream-base-backdrop-v2,#agy-browser-hole-guard-v2,[data-agy-tools-ui],[data-agy-hive-own],[data-agy-mr-own],[data-agy-td-own],[data-agy-ps-own],[data-agy-lp-own]";
 observer=new MutationObserver(muts=>{
  if(isTranslating||!active)return;
  let relevant=false,holeChanged=false;
  if(Array.isArray(muts)&&muts.length){
   for(const m of muts){
    if(m?.type==="attributes"){
     const attrName=String(m.attributeName||"");
     if(attrName==="data-has-browser-hole"||attrName==="data-browser-hole"){holeChanged=true;relevant=true;continue;}
     if(attrName.startsWith("data-agy-"))continue;
     const mt=m.target;
     if(!mt||mt.nodeType!==1||mt===layer||mt===baseBackdrop||mt===style||mt===customThemeStyle||mt===widgetPackStyle||mt===bgPresetStyle||mt===browserHoleGuardStyle||hasClosest(mt,OWN_MUTATION_SEL))continue;
     if(mt===document.documentElement||mt===document.body||mt===root){
      if(attrName!=="style")bumpScanEpoch();
      relevant=true;continue;
     }
     negSeenEpoch.delete(mt);
     for(const sub of qAllSafe(mt,"div,main,section,aside,nav,header,form"))negSeenEpoch.delete(sub);
     pendingScanRoots.add(mt);
     relevant=true;
     continue;
    }
    const mt=m?.target;
    if(mt&&hasClosest(mt,OWN_MUTATION_SEL))continue;
    relevant=true;
    if(m.addedNodes&&m.addedNodes.length){
     for(const an of m.addedNodes){
      if(!an)continue;
      if(an.nodeType===1&&!hasClosest(an,OWN_MUTATION_SEL)){pendingTransRoots.add(an);pendingScanRoots.add(an);}
      else if(an.nodeType===3&&mt&&mt.nodeType===1&&!hasClosest(mt,OWN_MUTATION_SEL)){pendingTransRoots.add(mt);pendingScanRoots.add(mt);}
     }
    }else if(mt&&mt.nodeType===1){
     pendingTransRoots.add(mt);
     pendingScanRoots.add(mt);
    }
   }
  }else{
   relevant=true;
   pendingTransRoots.add(document.body);
   bumpScanEpoch();
  }
  if(holeChanged)syncBrowserHoleCutout();
  if(relevant)schedule();
 });
 observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class","role","data-testid","data-state","hidden","open","data-has-browser-hole","data-browser-hole"]});
 htmlHoleObserver=new MutationObserver(()=>{if(active){syncBrowserHoleCutout();schedule();}});
 try{htmlHoleObserver.observe(document.documentElement,{attributes:true,attributeFilter:["data-has-browser-hole","data-browser-hole"]});}catch{}
 themeObserver=new MutationObserver(onThemeChange);
 themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:["class","style","data-theme","data-color-mode","data-color-scheme"]});
 themeObserver.observe(document.body,{attributes:true,attributeFilter:["class","style","data-theme","data-color-mode","data-color-scheme"]});
 if(mql&&typeof mql.addEventListener==="function")mql.addEventListener("change",onThemeChange);
 if(typeof document.addEventListener==="function"){
  document.addEventListener("visibilitychange",onVisibilityChange);
  docPopClickHandler=ev=>{
   const t=ev?.target;
   if(getByIdSafe("agy-fork-popover")&&!(t&&t.closest?.("#agy-fork-popover,.agy-fork-turn-btn"))){
    closeForkPopover();
   }
   if(!composerPopOpen)return;
   if(t&&(t.id==="agy-tools-composer-btn"||t.closest?.("#agy-tools-composer-pop,#agy-tools-composer-btn")))return;
   composerPopOpen=false;pendingPopConflict=null;
   const pop=document.getElementById?document.getElementById("agy-tools-composer-pop"):[...document.body.children].find(c=>c.id==="agy-tools-composer-pop");
   pop?.remove?.();
  };
  document.addEventListener("click",docPopClickHandler);
 }
 const lastResizeSizes=new WeakMap();
 resize=new ResizeObserver(entries=>{
  if(!Array.isArray(entries)||!entries.length){bumpScanEpoch();schedule();return;}
  let changed=false;
  for(const ent of entries){
   const tgt=ent?.target;
   const cr=ent?.contentRect;
   if(!tgt||!cr)continue;
   const sz=`${Math.round(cr.width)}x${Math.round(cr.height)}`;
   const prev=lastResizeSizes.get(tgt);
   lastResizeSizes.set(tgt,sz);
   if(prev!==undefined&&prev!==sz)changed=true;
  }
  if(changed){bumpScanEpoch();schedule();}
 });resize.observe(root);
 function rescan(){bumpScanEpoch();scan(true);return status();}
 const status=()=>({applied:active&&root.isConnected&&layer.isConnected&&style.isConnected,dark,videoEndedSeq,mediaFallbackKey,loadedFontKey,cssThemesKey:cachedCssThemesKey,hasRulesCount:cachedHasRules.length,performanceGuardEnabled:Boolean(config.performanceGuardEnabled),hostScanMode:config.hostScanMode==="full"?"full":"incremental",scanEpoch,totalScans,incrementalScans,fontEnabled:Boolean(config.fontEnabled),translationLang:config.translationEnabled?config.translationLang:"off",translatedNodes:savedTextNodes.size,protected:cachedProtectedCount,surfaces:cachedSurfacesCount,trackedChanges:trackedCount(),pane:!!document.querySelector(".agy-sheet"),composerGlowEnabled:Boolean(config.composerGlowEnabled),composerDragEnabled:config.composerDragEnabled!==false,composerOffsetY,atmosphere:atmoMode,welcomeCardsEnabled:Boolean(config.welcomeCardsEnabled),hiveHomeEmblemEnabled:Boolean(config.hiveHomeEmblemEnabled),hiveNightLampEnabled:Boolean(config.hiveNightLampEnabled),hiveCodeFoldEnabled:Boolean(config.hiveCodeFoldEnabled),willowShortModelPillEnabled:Boolean(config.willowShortModelPillEnabled),forkChatEnabled:Boolean(config.forkChatEnabled),enhancedCompactEnabled:Boolean(config.enhancedCompactEnabled),activeWorkspacePreset:String(config.activeWorkspacePreset||""),composerRect:getComposerRect(),build:(String(navigator.userAgent||"").match(/Antigravity\/[\d.]+/)||[null])[0]});
 window[key]={update,destroy,status,rescan,setComposerOffset,inspectComposer,prepareComposerSelection,insertPrompt,extractConversation,forkFromTurn,startNewChatAndSeed,injectEnhancedCompact,triggerEffect,showFortune,beginChunk,pushChunk,commitChunk,beginFontChunk,pushFontChunk,commitFontChunk,owner:config.owner};return status();
}
module.exports={installTheme,isNightLampWindow,shortenModelPillName,buildEvenOddCutoutClipPath};
