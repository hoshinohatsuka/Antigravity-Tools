// Serialized into the host by its existing local CDP endpoint. No app files are modified.
async function installTheme(config){
 const key="__agyDreamSkinV2";
 if(window[key]){if(window[key].owner!==config.owner)throw new Error("皮肤由另一个运行实例管理");if(window[key].status().applied){await window[key].update(config);return window[key].status();}window[key].destroy();}
 const pickRoot=()=>{for(const selector of ["#root","#app","#agy-app","main"]){const el=document.querySelector(selector);if(el&&el.getBoundingClientRect().height>innerHeight*.4)return el;}return [...document.body.children].find(el=>!el.id.startsWith("agy-dream")&&el.getBoundingClientRect().height>innerHeight*.4)||null;};
 const root=pickRoot();
 if(!root)return{applied:false,reason:"unsupported-root"};
 const wantsWallpaper=config.skinEnabled!==false&&config.wallpaperEnabled!==false;
 const wantsSkin=config.skinEnabled!==false;
 if(wantsWallpaper&&!config.image&&!config.mediaUrl)return{applied:false,reason:"missing-image"};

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
 const seen=new WeakSet(),nativeBackgrounds=new WeakMap();
 function mark(el,attribute){
  let map=savedAttrs.get(el);
  if(!map){map=new Map();savedAttrs.set(el,map);}
  if(!map.has(attribute))map.set(attribute,el.hasAttribute(attribute)?el.getAttribute(attribute):null);
  if(!el.hasAttribute(attribute))el.setAttribute(attribute,"");
 }
 function variable(el,prop,value){
  let map=savedStyles.get(el);
  if(!map){map=new Map();savedStyles.set(el,map);}
  if(!map.has(prop))map.set(prop,{value:el.style.getPropertyValue(prop),priority:el.style.getPropertyPriority(prop)});
  if(value===null||value===undefined||value==="")el.style.removeProperty(prop);
  else el.style.setProperty(prop,value);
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
  return n+savedGreetings.size;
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
   if(typeof window.matchMedia==="function"&&initialBodyColor==="rgba(0, 0, 0, 0)"){
    return Boolean(window.matchMedia("(prefers-color-scheme: dark)").matches);
   }
  }catch{}
  return initialNativeDark;
 }

 let dark=detectHostDark();
 let active=true,initialized=false,timer,observer,themeObserver,resize,geometryTarget=null;
 let image=null,videoEl=null,gifEl=null,activeBlobUrl=null,currentSource="",currentMediaKey="",imageSeq=0;
 let videoEndedSeq=0,mediaFallbackKey=null,greetingSeq=0;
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

 const layer=document.createElement("div");layer.id="agy-dream-wallpaper-v2";layer.setAttribute("aria-hidden","true");
 Object.assign(layer.style,{position:"fixed",inset:"0",zIndex:"0",pointerEvents:"none",overflow:"hidden",backgroundRepeat:"no-repeat",backgroundPosition:"center",backgroundColor:"#f8f6ff"});
 const style=document.createElement("style");style.id="agy-dream-style-v2";style.textContent=`
 #agy-dream-wallpaper-v2::after { content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;z-index:2;background:rgba(20,15,35,var(--agy-dream-scrim,0)); }
 #agy-dream-video-v2, #agy-dream-gif-v2 { position:absolute;pointer-events:none;z-index:1;max-width:none;max-height:none; }
 html.agy-dream-active-v2 body { background:var(--agy-dream-base-bg)!important; }
 html.agy-dream-active-v2 [data-agy-dream-root] { position:relative;z-index:1; }
 html.agy-dream-active-v2 [data-agy-dream-clear] { background-color:transparent!important;background-image:none!important; }
 html.agy-dream-active-v2 [data-agy-dream-protect] { background-color:var(--agy-dream-old-bg)!important;backdrop-filter:none!important; }
 html.agy-dream-active-v2 [data-agy-dream-card] { background-color:var(--agy-dream-card-bg)!important;backdrop-filter:blur(12px);border-radius:12px; }
 html.agy-dream-active-v2 [data-agy-dream-chrome] { background-color:var(--agy-dream-chrome-bg)!important;backdrop-filter:blur(12px); }
 html.agy-dream-active-v2 :is(.bg-sidebar,aside,[role=navigation]) {background-color:var(--agy-ui-surface)!important;background-image:radial-gradient(ellipse at 0 0,var(--agy-ui-accent-soft,#a88ee51f),transparent 65%),repeating-linear-gradient(135deg,transparent 0 38px,#b994ee08 38px 39px)!important;border-color:var(--agy-ui-border,#ae8eda38)!important;}
 html.agy-dream-active-v2 :is(header,[role=tablist],[role=status],.titlebar) {background-color:var(--agy-ui-surface)!important;border-color:var(--agy-ui-border,#ae8eda38)!important;}
 html.agy-dream-active-v2 :is(.bg-sidebar,[role=navigation],aside) :is([aria-selected=true],[aria-current=true],[data-state=active],[class~="bg-sidebar-muted"],[class~="bg-sidebar-secondary"]) {background-color:var(--agy-ui-selected)!important;background-image:radial-gradient(circle at 92% 22%,#f0c5ff55 0 2px,transparent 3px),repeating-linear-gradient(125deg,transparent 0 18px,#b9a2f519 18px 19px),linear-gradient(110deg,var(--agy-ui-accent-soft,#9e8ce524),#e5b5f415)!important;box-shadow:inset 3px 0 var(--agy-ui-accent,#bda2f2),inset 0 0 0 1px var(--agy-ui-border,#bda2f238);border-radius:9px;}
 html.agy-dream-active-v2 :is(button,a,[role=tab]):hover:not(:disabled) {outline-color:var(--agy-ui-accent,#b99bea);background-color:var(--agy-ui-hover);}
 html.agy-dream-active-v2 :is([role=tab][aria-selected=true],[role=tab][data-state=active]) {background:var(--agy-ui-selected)!important;box-shadow:inset 0 -2px var(--agy-ui-accent,#b99bea);}
 html.agy-dream-active-v2 :is(button,a,input,textarea,[contenteditable=true]):focus-visible {outline:2px solid var(--agy-ui-accent,#b49aee);outline-offset:2px;}
 html.agy-dream-active-v2 :is([role=menu],[role=dialog],[role=listbox]) {background-color:var(--agy-ui-surface)!important;border-color:var(--agy-ui-border,#ae8eda38)!important;box-shadow:0 8px 28px #15101f38;}
 html.agy-dream-active-v2 [data-agy-dream-reading] {background:transparent!important;border:0;box-shadow:none;}
 html.agy-dream-active-v2 :is([data-agy-dream-reading],[data-agy-dream-card],.md-sticky-message-bleed,.surface-composer,.surface-composer-card,form),
 html.agy-dream-active-v2 :is([data-agy-dream-reading],[data-agy-dream-card],.md-sticky-message-bleed,.surface-composer,.surface-composer-card,form) *:not(.monaco-editor,.monaco-editor *,.cm-editor,.cm-editor *,.xterm,.xterm *,.integrated-terminal,.integrated-terminal *) {background-color:transparent!important;background-image:none!important;backdrop-filter:none!important;}
 html.agy-dream-active-v2 :is([data-agy-dream-reading],.md-sticky-message-bleed)::after,html.agy-dream-active-v2 :is([data-agy-dream-reading],.md-sticky-message-bleed)::before {background:none!important;box-shadow:none!important;}
 html.agy-dream-active-v2 .md-sticky-message-bleed {box-shadow:none!important;}
 html.agy-dream-active-v2 .agy-sheet :has(>.md-sticky-message-bleed){position:relative!important;top:auto!important;}
 html.agy-dream-active-v2 :is([data-agy-dream-reading],.md-sticky-message-bleed) *::after,html.agy-dream-active-v2 :is([data-agy-dream-reading],.md-sticky-message-bleed) *::before{background:none!important;box-shadow:none!important;}
 html.agy-dream-active-v2 [data-agy-dream-welcome] { padding-top:0!important;justify-content:flex-end!important;padding-bottom:28px!important; }
 html.agy-dream-active-v2 .agy-sheet {border-radius:22px;overflow:hidden;box-shadow:inset 0 0 0 1px var(--agy-ui-border,#c5afe626);}
 html.agy-dream-active-v2 [data-agy-dream-fade] {background:none!important;box-shadow:none!important;}
 html.agy-dream-active-v2 .agy-sheet .surface-composer[class] {border-radius:22px!important;background-color:transparent!important;background-image:var(--agy-ui-glass)!important;backdrop-filter:blur(22px) saturate(125%)!important;box-shadow:inset 0 1px 0 #e3d4ff29,inset 0 0 0 1px var(--agy-ui-border,#c8afe62e),0 10px 30px #100c1b26;}
 html.agy-dream-active-v2 [data-agy-output-mode="glass"] [data-agy-dream-segment][data-agy-dream-segment] {background-color:transparent!important;background-image:var(--agy-ui-reading-glass,var(--agy-ui-glass))!important;backdrop-filter:blur(18px) saturate(115%)!important;border-radius:14px;box-shadow:inset 0 1px 0 #e3d4ff24,0 4px 16px #100c1b18;padding:12px 16px;}
 html.agy-dream-active-v2 .agy-sheet .surface-composer-card {border-radius:21px!important;}
 html.agy-dream-active-v2 :is([role=dialog],[role=menu],[role=listbox]) {border-radius:16px;}
 html.agy-dream-active-v2.agy-custom-text [data-agy-dream-root] :not(.monaco-editor,.monaco-editor *,.cm-editor,.cm-editor *,.xterm,.xterm *,.integrated-terminal,.integrated-terminal *,pre,pre *,code,code *) {color:var(--agy-ui-text);}
 `;

 const protect=".monaco-editor,.cm-editor,.xterm,.integrated-terminal,textarea,pre,code,[contenteditable=true],[role=dialog],[role=menu],[role=listbox],[role=article],.prose,.markdown-body";
 const GREETING_RE=/\b(good to see you|what'?s next\??|what should we build|good (?:morning|afternoon|evening)|welcome back|how can i help|ready to build)\b/i;

 function resolvePalette(){
  const customOn=Boolean(config.uiColorCustomEnabled&&config.uiPalettes);
  const p=customOn?(dark?config.uiPalettes.dark:config.uiPalettes.light):null;
  if(!p){
   return {
    surface:dark?"#211e2d":"#f3edfc",
    selected:dark?"#443754":"#e5d8f6",
    reading:dark?"#211e2df5":"#fffafff5",
    readingGlass:dark?"linear-gradient(165deg,#4b3e546e,#17121f99)":"linear-gradient(165deg,#fffaff99,#ddd0ed66)",
    hover:dark?"#a58ade1c":"#b494e526",
    glass:dark?"linear-gradient(165deg,#4b3e546e,#17121f99)":"linear-gradient(165deg,#fffaff99,#ddd0ed66)",
    accent:dark?"#baa0ef":"#9d7bd1",
    accentSoft:dark?"rgba(186,160,239,0.16)":"rgba(157,123,209,0.15)",
    border:dark?"#ac8ddd32":"#a98bd63b",
    baseBg:dark?"#211e2d":"#f3edfc",
    cardBg:dark?"rgba(31,29,43,.95)":"rgba(255,255,255,.94)",
    chromeBg:dark?"rgba(25,20,38,.76)":"rgba(249,244,255,.80)",
    adaptiveBg:dark?"#242033":"#ede4f7",
    rootVars:dark
     ?{"--background":"#1c1926","--card":"#262132","--popover":"#2b2537","--muted":"#30283e","--secondary":"#342b43","--sidebar":"#211e2d","--sidebar-muted":"#443754","--border":"#ac8ddd32","--ring":"#baa0ef"}
     :{"--background":"#faf7ff","--card":"#fffaff","--popover":"#fffaff","--muted":"#eee4f7","--secondary":"#eadff6","--sidebar":"#f3edfc","--sidebar-muted":"#e5d8f6","--border":"#a98bd63b","--ring":"#9d7bd1"},
    textColorEnabled:false,
    textColor:null,
   };
  }
  const sAlpha=(p.sidebarAlpha??96)/100,cAlpha=(p.composerAlpha??72)/100,rAlpha=(p.readingAlpha??78)/100;
  const surface=sAlpha>=0.99?p.sidebarBg:(hexToRgba(p.sidebarBg,sAlpha)||p.sidebarBg);
  const selected=hexToRgba(p.accentColor,dark?0.28:0.22)||p.accentColor;
  const composerTop=hexToRgba(mixHex(p.composerBg,dark?18:-6),Math.min(1,cAlpha+0.08))||p.composerBg;
  const composerBot=hexToRgba(p.composerBg,Math.max(0.12,cAlpha-0.12))||p.composerBg;
  const readingTop=hexToRgba(mixHex(p.readingBg,dark?14:-4),Math.min(1,rAlpha+0.06))||p.readingBg;
  const readingBot=hexToRgba(p.readingBg,Math.max(0.12,rAlpha-0.12))||p.readingBg;
  const border=hexToRgba(p.accentColor,dark?0.28:0.32)||"#ae8eda38";
  return {
   surface,
   selected,
   reading:hexToRgba(p.readingBg,Math.max(0.25,rAlpha))||p.readingBg,
   readingGlass:"linear-gradient(165deg,"+readingTop+","+readingBot+")",
   hover:hexToRgba(p.accentColor,dark?0.16:0.15)||"#b494e526",
   glass:"linear-gradient(165deg,"+composerTop+","+composerBot+")",
   accent:p.accentColor,
   accentSoft:hexToRgba(p.accentColor,0.16)||"#a88ee51f",
   border,
   baseBg:p.workspaceBg,
   cardBg:hexToRgba(p.composerBg,Math.max(0.4,cAlpha))||p.composerBg,
   chromeBg:hexToRgba(p.sidebarBg,Math.max(0.35,sAlpha*0.85))||p.sidebarBg,
   adaptiveBg:p.workspaceBg,
   rootVars:{
    "--background":p.workspaceBg,
    "--card":p.composerBg,
    "--popover":mixHex(p.sidebarBg,dark?10:-4),
    "--muted":mixHex(p.workspaceBg,dark?18:-12),
    "--secondary":mixHex(p.workspaceBg,dark?24:-16),
    "--sidebar":p.sidebarBg,
    "--sidebar-muted":selected,
    "--border":border,
    "--ring":p.accentColor,
   },
   textColorEnabled:Boolean(p.textColorEnabled&&p.textColor),
   textColor:p.textColor||null,
  };
 }

 function applyPalette(){
  const pal=resolvePalette();
  variable(document.body,"--agy-ui-surface",pal.surface);
  variable(document.body,"--agy-ui-selected",pal.selected);
  variable(document.body,"--agy-ui-reading",pal.reading);
  variable(document.body,"--agy-ui-reading-glass",pal.readingGlass);
  variable(document.body,"--agy-ui-hover",pal.hover);
  variable(document.body,"--agy-ui-glass",pal.glass);
  variable(document.body,"--agy-ui-accent",pal.accent);
  variable(document.body,"--agy-ui-accent-soft",pal.accentSoft);
  variable(document.body,"--agy-ui-border",pal.border);
  variable(document.body,"--agy-dream-base-bg",pal.baseBg);
  for(const [name,value] of Object.entries(pal.rootVars))variable(root,name,value);
  if(pal.textColorEnabled&&pal.textColor){
   variable(document.body,"--agy-ui-text",pal.textColor);
   variable(root,"--foreground",pal.textColor);
   document.documentElement.classList.add("agy-custom-text");
  }else{
   document.documentElement.classList.remove("agy-custom-text");
   if(savedStyles.get(root)?.has("--foreground")){const orig=savedStyles.get(root).get("--foreground");orig.value?root.style.setProperty("--foreground",orig.value,orig.priority):root.style.removeProperty("--foreground");}
  }
  layer.style.backgroundColor=config.fit==="adaptive"?pal.adaptiveBg:"transparent";
  for(const el of root.querySelectorAll("[data-agy-dream-card]"))variable(el,"--agy-dream-card-bg",pal.cardBg);
  for(const el of root.querySelectorAll("[data-agy-dream-chrome]"))variable(el,"--agy-dream-chrome-bg",pal.chromeBg);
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
   if(el===layer||el===style||el.closest("#agy-dream-wallpaper-v2"))continue;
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

 function clearMediaElements(){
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
  const targetType=nextCfg.mediaType==="video"?"video":"image";
  const mediaKey=nextCfg.mediaKey||nextCfg.mediaUrl||nextCfg.image||"";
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
  const pane=[...document.querySelectorAll(".agy-sheet")].sort((a,b)=>b.getBoundingClientRect().width*b.getBoundingClientRect().height-a.getBoundingClientRect().width*a.getBoundingClientRect().height)[0];
  const welcome=pane&&[...pane.querySelectorAll("div")].find(e=>e.classList.contains("pt-[30vh]"));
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
  return{region,scope:pane||root,width:r.width,height:r.height};
 }

 function scan(){
  if(!active)return;
  for(const el of [...savedStyles.keys(),...savedAttrs.keys(),...savedGreetings.keys()]){
   if(!el.isConnected){restoreElement(el);seen.delete(el);}
  }
  const area=geometry();
  applyGreetings(area.scope);
  if(config.skinEnabled===false)return;
  const pal=resolvePalette();
  const fadeMarks=[];
  for(const fade of area.scope.querySelectorAll(".absolute.bottom-0.pointer-events-none")){
   const rect=fade.getBoundingClientRect();
   if(rect.height<=80&&rect.width>area.width*.3&&getComputedStyle(fade).backgroundImage.includes("linear-gradient"))fadeMarks.push(fade);
  }
  for(const fade of fadeMarks)mark(fade,"data-agy-dream-fade");
  const ancestorClears=[];
  for(let parent=area.scope;parent&&root.contains(parent);parent=parent.parentElement){if(!nativeBackgrounds.has(parent))nativeBackgrounds.set(parent,getComputedStyle(parent).backgroundColor);ancestorClears.push(parent);if(parent===root)break;}
  for(const parent of ancestorClears)mark(parent,"data-agy-dream-clear");
  for(const article of area.scope.querySelectorAll(".scroll-mt-4,[role=article],article,.prose,.markdown-body,[data-message-author-role],[data-testid*=message]")){const plate=article.closest(".scroll-mt-4,[data-message-author-role]")||article;mark(plate,"data-agy-dream-reading");seen.add(plate);for(const segment of article.querySelectorAll("p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,table")){if(!segment.parentElement.closest("ul,ol,blockquote,table,pre,.monaco-editor,.cm-editor,.xterm,form"))mark(segment,"data-agy-dream-segment");}}
  const composerPlates=[];
  for(const composer of area.scope.querySelectorAll(".surface-composer,form")){
   let plate=composer,parent=composer.parentElement;
   while(parent&&parent!==root){
    const r=parent.getBoundingClientRect();
    if(r.width>area.width*.8||r.height>area.height*.3)break;
    if(r.width>0&&r.height>0)plate=parent;
    parent=parent.parentElement;
   }
   if(!seen.has(plate))composerPlates.push(plate);
  }
  for(const plate of composerPlates){if(!seen.has(plate)){mark(plate,"data-agy-dream-card");variable(plate,"--agy-dream-card-bg",pal.cardBg);seen.add(plate);}}
  const actions=[];
  for(const el of root.querySelectorAll("div,main,section,aside,nav,header,form,textarea,pre,code,[contenteditable=true],[role=dialog],[role=menu],[role=listbox]")){
   if(!area.scope.contains(el))continue;
   if(seen.has(el)||el===layer||el===style||el.closest("#agy-dream-wallpaper-v2"))continue;
   const rect=el.getBoundingClientRect();if(rect.width<1||rect.height<1)continue;
   const css=getComputedStyle(el),bg=css.backgroundColor;
   nativeBackgrounds.set(el,bg);
   if(el.matches(protect)){actions.push(["protect",el,surfaceBackground(el)]);seen.add(el);continue;}
   if(el.closest(protect))continue;
   if(bg!=="rgba(0, 0, 0, 0)"&&bg!=="transparent"&&(el.matches("aside,nav,header,[role=navigation]")||(rect.width<innerWidth*.35&&rect.height>innerHeight*.55)||(rect.top<90&&rect.width>innerWidth*.65&&rect.height<110))){
    actions.push(["chrome",el]);seen.add(el);continue;
   }
   if(el.matches(".surface-composer,.surface-composer-card,form")){actions.push(["card",el]);seen.add(el);continue;}
   if(el.matches("div,main,section")&&rect.width>innerWidth*.42&&rect.height>innerHeight*.36){actions.push(["clear",el]);seen.add(el);}
  }
  for(const [kind,el,val] of actions){
   if(kind==="protect"){mark(el,"data-agy-dream-protect");variable(el,"--agy-dream-old-bg",val);}
   else if(kind==="chrome"){mark(el,"data-agy-dream-chrome");variable(el,"--agy-dream-chrome-bg",pal.chromeBg);}
   else if(kind==="card"){mark(el,"data-agy-dream-card");variable(el,"--agy-dream-card-bg",pal.cardBg);}
   else if(kind==="clear"){mark(el,"data-agy-dream-clear");}
  }
 }

 function schedule(){clearTimeout(timer);timer=setTimeout(scan,160);}
 function onThemeChange(){
  if(!active)return;
  const nextDark=detectHostDark();
  if(nextDark!==dark){
   dark=nextDark;
   if(config.skinEnabled!==false)applyPalette();
  }
 }
 function onVisibilityChange(){if(active)syncVideoPlayback();}

 async function update(next){
  const merged={...config,...next};
  if(!next.image&&!next.mediaUrl&&currentSource){
   if(merged.mediaType==="video")merged.mediaUrl=currentSource;
   else merged.image=currentSource;
  }
  config=merged;
  dark=detectHostDark();
  const skinOn=config.skinEnabled!==false;
  const wallOn=skinOn&&config.wallpaperEnabled!==false;
  if(skinOn){
   document.documentElement.classList.add("agy-dream-active-v2");
   applyPalette();
  }else{
   document.documentElement.classList.remove("agy-dream-active-v2");
   document.documentElement.classList.remove("agy-custom-text");
  }
  root.setAttribute("data-agy-output-mode",config.outputMode==="glass"?"glass":"transparent");
  layer.style.display=wallOn?"block":"none";
  layer.style.opacity=String(config.opacity??.55);
  layer.style.setProperty("--agy-dream-scrim",String(config.scrim??0));
  if(wallOn){
   await mountMedia(config);
   syncVideoPlayback();
  }else{
   clearMediaElements();
  }
  if(!initialized){initialized=true;scan();}
  else{geometry();applyGreetings(document.querySelector(".agy-sheet")||root);}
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
  active=false;imageSeq++;clearTimeout(timer);
  observer?.disconnect();themeObserver?.disconnect();resize?.disconnect();
  if(mql&&typeof mql.removeEventListener==="function")mql.removeEventListener("change",onThemeChange);
  if(typeof document.removeEventListener==="function")document.removeEventListener("visibilitychange",onVisibilityChange);
  clearMediaElements();chunkBuffers.clear();
  layer.remove();style.remove();
  document.documentElement.classList.remove("agy-dream-active-v2");
  document.documentElement.classList.remove("agy-custom-text");
  if(activeBlobUrl){try{URL.revokeObjectURL(activeBlobUrl);}catch{}activeBlobUrl=null;}
  for(const el of [...new Set([...savedStyles.keys(),...savedAttrs.keys(),...savedGreetings.keys()])])restoreElement(el);
  delete window[key];return{removed:true};
 }

 document.head.append(style);document.body.prepend(layer);
 if(wantsSkin)document.documentElement.classList.add("agy-dream-active-v2");
 await update(config);
 observer=new MutationObserver(schedule);observer.observe(root,{childList:true,subtree:true});
 themeObserver=new MutationObserver(onThemeChange);
 themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:["class","style","data-theme","data-color-mode","data-color-scheme"]});
 themeObserver.observe(document.body,{attributes:true,attributeFilter:["class","style","data-theme","data-color-mode","data-color-scheme"]});
 if(mql&&typeof mql.addEventListener==="function")mql.addEventListener("change",onThemeChange);
 if(typeof document.addEventListener==="function")document.addEventListener("visibilitychange",onVisibilityChange);
 resize=new ResizeObserver(schedule);resize.observe(root);
 const status=()=>({applied:active&&root.isConnected&&layer.isConnected&&style.isConnected,dark,videoEndedSeq,mediaFallbackKey,protected:root.querySelectorAll("[data-agy-dream-protect]").length,surfaces:root.querySelectorAll("[data-agy-dream-clear]").length,trackedChanges:trackedCount(),pane:!!document.querySelector(".agy-sheet"),build:(String(navigator.userAgent||"").match(/Antigravity\/[\d.]+/)||[null])[0]});
 window[key]={update,destroy,status,beginChunk,pushChunk,commitChunk,owner:config.owner};return status();
}
module.exports={installTheme};
