// Ported in part from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Cat-Widget/src/renderer/renderer.cjs) under MIT License.
(async()=>{
 const api=window.widgetApi,$=id=>document.getElementById(id),mascot=$("mascot");
 let snapshot,selected="quota",closed=true,temporary=null,timeout,pointer=null,gesture=0,currentSound=null,petAt=0,hoverCount=0,hoverTime=0,hit=null;
 let personality,talkState,talkLine,eggTimer,cueTimer=null,cueExitTimer=null,cueRevision=0,blinkTimer=null,blinkFrameTimer=null,autoHide,hideAnimation,lastBubbleOpen=null,lastCtxAlertKey="",lastSettingsBubblePage="",copyFeedbackTimer=null,idleRestTimer=null,lastHitRegionsKey="",staleReleaseTimer=0,lastActivatedAt=-Infinity;
 const staticSpriteCache=new Map();
 function captureStaticFirstFrame(srcUrl,cb){
  if(!srcUrl){cb("");return;}
  if(staticSpriteCache.has(srcUrl)){cb(staticSpriteCache.get(srcUrl));return;}
  try{
   const im=new Image();
   im.onload=()=>{
    try{
     const w=Math.max(1,im.naturalWidth||256),h=Math.max(1,im.naturalHeight||256);
     const cv=document.createElement("canvas");cv.width=w;cv.height=h;
     const ctx=cv.getContext("2d");
     if(!ctx){cb("");return;}
     ctx.drawImage(im,0,0,w,h);
     const dataUrl=cv.toDataURL("image/png");
     staticSpriteCache.set(srcUrl,dataUrl);
     cb(dataUrl);
    }catch{cb("");}
   };
   im.onerror=()=>cb("");
   im.src=srcUrl;
  }catch{cb("");}
 }
 function applyPausedSpriteSwap(paused){
  const idleImg=document.querySelector?.(".agy-frame--idle");
  if(!idleImg||mascot.dataset.hivePack!=="true")return;
  const animSrc=idleImg.getAttribute("data-anim-src")||"";
  if(!animSrc)return;
  if(paused){
   const cached=staticSpriteCache.get(animSrc);
   if(cached){if(idleImg.src!==cached)idleImg.src=cached;}
   else captureStaticFirstFrame(animSrc,(dataUrl)=>{if(dataUrl&&mascot.dataset.paused==="true"&&idleImg.getAttribute("data-anim-src")===animSrc)idleImg.src=dataUrl;});
  }else if(idleImg.src!==animSrc){
   idleImg.src=animSrc;
  }
 }
 function wakeIdleRest(rearmMs=6000){
  clearTimeout(idleRestTimer);idleRestTimer=null;
  if(mascot.dataset.paused==="true"){
   delete mascot.dataset.paused;
   applyPausedSpriteSwap(false);
  }
  if(rearmMs>0)scheduleIdleRest(rearmMs);
 }
 function scheduleIdleRest(delayMs=6000){
  clearTimeout(idleRestTimer);idleRestTimer=null;
  if(!snapshot||snapshot.settings?.lowGpuIdle!==true)return;
  const st=snapshot.state||"idle";
  const canRest=closed&&!temporary&&!pointer&&!hit&&!mascot.dataset.expression&&(st==="idle"||st==="offline");
  if(!canRest)return;
  idleRestTimer=setTimeout(()=>{
   idleRestTimer=null;
   if(!snapshot||snapshot.settings?.lowGpuIdle!==true)return;
   const curSt=snapshot.state||"idle";
   if(closed&&!temporary&&!pointer&&!hit&&!mascot.dataset.expression&&(curSt==="idle"||curSt==="offline")){
    mascot.dataset.paused="true";
    applyPausedSpriteSwap(true);
   }
  },delayMs);
 }
 function armBubble(){clearTimeout(autoHide);if(!closed)autoHide=setTimeout(()=>{closed=true;render();},6500);}
 function bubbleVisibility(open){const bubble=$("bubble");if(lastBubbleOpen===open)return;lastBubbleOpen=open;clearTimeout(hideAnimation);bubble.inert=!open;bubble.setAttribute("aria-hidden",String(!open));if(open){bubble.hidden=false;void bubble.offsetWidth;requestAnimationFrame(()=>{if(lastBubbleOpen)bubble.dataset.open="true";});}else{bubble.dataset.open="false";hideAnimation=setTimeout(()=>{if(!lastBubbleOpen)bubble.hidden=true;},snapshot?.settings.reducedMotion?0:180);}}
 function stopBlink(){clearTimeout(blinkFrameTimer);blinkFrameTimer=null;delete mascot.dataset.blink;}
 const quotaTweens=new Map();
 const compact=v=>Number.isFinite(v)?new Intl.NumberFormat("zh-CN",{notation:"compact",maximumFractionDigits:1}).format(v):"—";
 function spawnQuotaParticles(container,dir,from,nextValue,compactMode=false){
  if(!container||typeof container.getClientRects!=="function"||container.getClientRects().length===0)return;
  const minP=Math.min(from,nextValue),maxP=Math.max(from,nextValue),span=Math.max(compactMode?8:10,maxP-minP);
  const zoneStart=Math.max(0,Math.min(100-span,minP)),cutEdge=Math.max(2,Math.min(98,nextValue));
  const count=dir==="down"?(compactMode?2:4):(compactMode?10:16)+Math.min(6,Math.round(Math.abs(nextValue-from)/12));
  const frag=document.createDocumentFragment();
  if(dir==="down"){
   const flash=document.createElement("span");
   flash.className="agy-p agy-p--flash";flash.style.left=cutEdge+"%";frag.append(flash);setTimeout(()=>flash.remove(),400);
  }
  const diff=Math.abs(nextValue-from);
  if(diff>=0.2){
   const badge=document.createElement("span");
   badge.className="agy-p agy-p--delta agy-p--"+dir;
   badge.textContent=(dir==="up"?"+":"-")+Number(diff.toFixed(1))+"%";
   const focusPos=dir==="up"?(from+nextValue)/2:cutEdge;
   badge.style.left=(compactMode?Math.max(30,Math.min(68,focusPos)):Math.max(42,Math.min(55,focusPos))).toFixed(1)+"%";
   frag.append(badge);setTimeout(()=>badge.remove(),dir==="down"?1580:1180);
  }
  for(let i=0;i<count;i++){
   const p=document.createElement("span"),t=count>1?i/(count-1):0.5;
   const x=dir==="down"?Math.max(1,Math.min(99,i<6?cutEdge+(Math.random()-.5)*6:zoneStart+span*t+(Math.random()-.5)*4)):Math.max(1,Math.min(99,zoneStart+span*Math.random()));
   const delay=dir==="down"?110+i*55:Math.round(Math.random()*320),dur=dir==="down"?630+i*40:Math.round((compactMode?780:980)+Math.random()*340);
   p.style.left=x.toFixed(2)+"%";p.style.top=(20+Math.random()*60).toFixed(1)+"%";
   p.style.setProperty("--delay",delay+"ms");p.style.setProperty("--dur",dur+"ms");
   if(dir==="down"){
    const kind=i%4===0?"glint":i%3===0?"shard":i%5===0?"spark":"ember";
    p.className="agy-p agy-p--drop agy-p--"+kind;if(kind==="glint")p.textContent="✦";
    p.style.setProperty("--dx",((Math.random()-.5)*(compactMode?8:14)).toFixed(1)+"px");
    p.style.setProperty("--pop",(-(compactMode?2:4)).toFixed(1)+"px");
    p.style.setProperty("--dy",((compactMode?7:12)+Math.random()*4).toFixed(1)+"px");
    p.style.setProperty("--rot",((Math.random()-.5)*220).toFixed(0)+"deg");
    p.style.setProperty("--size",((compactMode?2:3)+Math.random()*1.7).toFixed(1)+"px");
   }else{
    const kind=i%3===0?"cross":i%4===0?"star":"orb";
    p.className="agy-p agy-p--heal agy-p--"+kind;if(kind==="cross")p.textContent="+";else if(kind==="star")p.textContent="✦";
    p.style.setProperty("--dx",((Math.random()-.5)*(compactMode?16:26)).toFixed(1)+"px");
    p.style.setProperty("--dy",(-((compactMode?12:16)+Math.random()*(compactMode?9:14))).toFixed(1)+"px");
    p.style.setProperty("--size",((compactMode?3.2:4.2)+Math.random()*(compactMode?2.2:3.2)).toFixed(1)+"px");
   }
   frag.append(p);setTimeout(()=>p.remove(),delay+dur+80);
  }
  container.append(frag);
 }
 function animateQuotaSlot(key,nextValue,known,{onFrame,track,label,particles,compact:compactMode}){
  const slot=quotaTweens.get(key)||{shown:null,target:null,raf:0,deltaTimer:0};
  quotaTweens.set(key,slot);
  const reduced=Boolean(snapshot?.settings?.reducedMotion||(typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches));
  const cancelRaf=id=>{if(id&&typeof cancelAnimationFrame==="function")cancelAnimationFrame(id);};
  const clearDelta=()=>{
   for(const el of [track,label])if(el?.dataset)delete el.dataset.delta;
   particles?.replaceChildren?.();
  };
  if(!known){cancelRaf(slot.raf);clearTimeout(slot.deltaTimer);slot.raf=0;slot.shown=null;slot.target=null;clearDelta();onFrame(null);return;}
  const prevTarget=slot.target;
  if(prevTarget===nextValue){if(!slot.raf)onFrame(nextValue);return;}
  const from=typeof slot.shown==="number"?slot.shown:(typeof prevTarget==="number"?prevTarget:nextValue);
  slot.target=nextValue;
  if(reduced||typeof prevTarget!=="number"||Math.abs(nextValue-prevTarget)<0.05||typeof requestAnimationFrame!=="function"){
   cancelRaf(slot.raf);clearTimeout(slot.deltaTimer);slot.raf=0;slot.shown=nextValue;clearDelta();onFrame(nextValue);return;
  }
  const dir=nextValue>prevTarget?"up":"down";
  const deltaWidth=Math.abs(nextValue-prevTarget),deltaLeft=Math.min(prevTarget,nextValue),restart=Boolean(track?.dataset?.delta);
  clearDelta();
  if(restart&&track)void track.offsetWidth;
  if(track){track.style.setProperty("--delta-left",deltaLeft.toFixed(2)+"%");track.style.setProperty("--delta-width",deltaWidth.toFixed(2)+"%");track.dataset.delta=dir;}
  if(label?.dataset)label.dataset.delta=dir;
  spawnQuotaParticles(particles,dir,prevTarget,nextValue,compactMode);
  clearTimeout(slot.deltaTimer);
  slot.deltaTimer=setTimeout(clearDelta,dir==="down"?1640:1480);
  cancelRaf(slot.raf);
  const start=typeof performance!=="undefined"?performance.now():Date.now(),duration=dir==="down"?960:520;
  const animationFrom=(dir==="up"&&from>nextValue)||(dir==="down"&&from<nextValue)?prevTarget:from;
  const step=now=>{
   const t=Math.min(1,(now-start)/duration),ease=dir==="down"?t*t*(3-2*t):1-(1-t)**3;
   const val=animationFrom+(nextValue-animationFrom)*ease;
   slot.shown=val;onFrame(val);
   if(t<1)slot.raf=requestAnimationFrame(step);else{slot.raf=0;slot.shown=nextValue;onFrame(nextValue);}
  };
  slot.raf=requestAnimationFrame(step);
 }
 function stopReaction(){clearTimeout(eggTimer);if(mascot.dataset.expression){delete mascot.dataset.expression;talkState=null;}}
 function stopCue(immediate=false){
  clearTimeout(cueTimer);cueTimer=null;
  if(!immediate&&mascot.dataset.cueLeaving)return;
  clearTimeout(cueExitTimer);cueExitTimer=null;
  ++cueRevision;
  delete mascot.dataset.cueSettling;
  const clear=()=>{
   delete mascot.dataset.cue;delete mascot.dataset.cueLeaving;delete mascot.dataset.stickerReady;
   const stImg=$("line-sticker");if(stImg)stImg.style.opacity="";
  };
  const reduced=snapshot?.settings?.reducedMotion||(typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches);
  if(immediate||!mascot.dataset.cue||reduced){clear();return;}
  mascot.dataset.cueLeaving="true";
  cueExitTimer=setTimeout(()=>{
   clear();
   mascot.dataset.cueSettling="true";
   cueExitTimer=setTimeout(()=>delete mascot.dataset.cueSettling,145);
  },75);
 }
 function applyStickerCue(cue,durationMs=2700){
  stopReaction();stopBlink();stopCue(true);
  if(!cue||!snapshot?.settings?.easterEggs||mascot.dataset.hivePack==="true")return;
  const revision=cueRevision;
  if(cue.startsWith("sticker-")){
   const image=$("line-sticker");
   if(!image)return;
   const slug=cue.slice(8);
   const onFail=()=>{if(revision!==cueRevision)return;delete mascot.dataset.stickerReady;image.style.opacity="";if(mascot.dataset.cue===cue)stopCue(true);};
   image.onerror=onFail;
   image.src="../../assets/ui/sticker-reactions/"+slug+".png";
   if(typeof image.decode==="function"){
    image.decode().then(()=>{
     if(revision!==cueRevision||mascot.dataset.cue!==cue){image.style.opacity="";return;}
     mascot.dataset.stickerReady="true";
     image.style.opacity="1";
    }).catch(onFail);
   }else{
    mascot.dataset.stickerReady="true";
    image.style.opacity="1";
   }
  }
  mascot.dataset.cue=cue;
  if(durationMs>0)cueTimer=setTimeout(()=>stopCue(false),durationMs);
 }
 function effect(symbol,spread){
  const root=$("click-effects"),anchor=$("motion");
  if(!root||!anchor||snapshot?.settings?.easterEggs===false)return;
  const node=document.createElement("span");
  node.className=symbol==="♥"?"click-heart":"click-star";
  const petRect=anchor.getBoundingClientRect();
  const jitter=(Math.random()-.5)*petRect.width*.065;
  node.style.left=petRect.x+petRect.width*(.5+spread)+jitter+"px";
  node.style.top=petRect.y+petRect.height*(.25+Math.random()*.14)+"px";
  node.style.setProperty("--drift",spread*82+(Math.random()-.5)*17+"px");
  node.style.setProperty("--rise",-35-Math.random()*19+"px");
  if(symbol==="♥"){node.textContent=symbol;}
  else{
   const img=new Image();
   img.src="../../assets/ui/effects/click-star-candy.png";
   img.alt="";
   img.onerror=()=>{if(!node.textContent)node.textContent="✦";};
   node.appendChild(img);
  }
  root.appendChild(node);
  setTimeout(()=>node.remove(),1250);
 }
 const getPages=()=>snapshot?.settings?.multiDayOn?["quota","talk","status","context","today","latest","cache","history"]:["quota","talk","status","context","today","latest","cache"],format=v=>typeof v==="number"?v.toLocaleString():"—";
 function formatDurationShort(ms){
  const sec=Math.max(0,Math.floor((Number(ms)||0)/1000));
  if(sec<3600){const m=Math.floor(sec/60),s=sec%60;return String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");}
  const h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60);
  return h+"h "+m+"m";
 }
 function formatDurationVerbose(ms){
  const sec=Math.max(0,Math.floor((Number(ms)||0)/1000));
  if(sec<60)return sec+"秒";
  const m=Math.floor(sec/60),s=sec%60;
  if(m<60)return s>0?m+"分"+s+"秒":m+"分钟";
  const h=Math.floor(m/60),rm=m%60;
  return rm>0?h+"小时"+rm+"分":h+"小时";
 }
 function formatCompactK(n){
  if(typeof n!=="number"||!Number.isFinite(n))return"—";
  if(n>=1000000)return (n/1000000).toFixed(n>=1048576&&n<1050000?0:2)+"M";
  if(n>=1000)return (n/1000).toFixed(n>=100000?0:1)+"K";
  return String(Math.round(n));
 }
 function formatReset(resetAt){
  if(typeof resetAt!=="number"||!Number.isFinite(resetAt)||resetAt<=0)return"";
  const diff=resetAt-Date.now();if(diff<=0)return"即将重置";if(diff<60000)return"<1分钟后重置";
  const mins=Math.floor(diff/60000);
  if(mins>=1440){const d=Math.floor(mins/1440),h=Math.floor((mins%1440)/60);return h>0?d+"天"+h+"小时后重置":d+"天后重置";}
  if(mins>=60){const h=Math.floor(mins/60),m=mins%60;return m>0?h+"小时"+m+"分后重置":h+"小时后重置";}
  return mins+"分钟后重置";
 }
 function stopSound(){gesture++;if(currentSound){currentSound.pause();currentSound.currentTime=0;currentSound=null;}}
 async function play(kind){
  const token=++gesture;if(currentSound)currentSound.pause();if(!snapshot?.settings.sound||snapshot.settings.volume===0)return;
  const payload=await api.audio(kind);if(token!==gesture||!payload||!snapshot.settings.sound)return;
  currentSound=new Audio(payload.url);
  if(kind==="headpat"){try{currentSound.playbackRate=1;}catch{}}
  currentSound.volume=payload.effectiveVolume;currentSound.play().catch(()=>{});
 }
 function updateLiveActivityDom(){
  if(!snapshot)return;
  const act=snapshot.agentActivity;
  const sp=$("state-pill");
  if(!act){if(sp)sp.hidden=true;return;}
  const phase=act.phase||"offline";
  const elapsed=Math.max(0,Date.now()-(act.phaseStartedAt||Date.now()));
  const todayThinking=(act.todayBaseThinkingMs||0)+(phase==="thinking"?Math.min(elapsed,1800000):0);
  if(sp){
   sp.hidden=false;
   sp.dataset.phase=phase;
   if(phase==="thinking")sp.textContent="⚡ "+formatDurationShort(elapsed);
   else if(phase==="idle")sp.textContent="💤 "+formatDurationShort(elapsed);
   else if(phase==="error")sp.textContent="⚠ 异常";
   else sp.textContent="🔌 离线";
  }
  if(selected==="status"&&!temporary){
   const labels={thinking:"⚡ Agent 正在思考中",idle:"💤 空闲待命中",error:"⚠ 执行出现异常",offline:"🔌 等待宿主会话"};
   $("status-badge").textContent=labels[phase]||labels.offline;
   $("status-elapsed").textContent=formatDurationShort(elapsed);
   $("status-today").textContent="今日思考陪伴 "+formatDurationVerbose(todayThinking)+" · 完成 "+(act.todayCompletedTurns||0)+" 步";
   const badgeItem=snapshot.cosmetics?.badge;
   $("status-sub").textContent=badgeItem
    ?(badgeItem.glyph+" 已佩戴勋章：【"+badgeItem.name+"】")
    :(phase==="thinking"?"正在专注协作本轮请求 · 本机实时计时":"当前阶段已持续 "+formatDurationVerbose(elapsed)+" · 本机零上报");
  }
 }
 const blobSpriteCache=new Map();
 function resolveBlobSprite(url,cb){
  if(!url){cb("");return;}
  if(blobSpriteCache.has(url)){cb(blobSpriteCache.get(url));return;}
  if(typeof fetch!=="function"||typeof URL==="undefined"||typeof URL.createObjectURL!=="function"){cb(url);return;}
  fetch(url).then((res)=>res.ok?res.blob():Promise.reject()).then((blob)=>{
   const objUrl=URL.createObjectURL(blob);
   blobSpriteCache.set(url,objUrl);
   cb(objUrl);
  }).catch(()=>cb(url));
 }
 window.addEventListener("beforeunload",()=>{
  for(const objUrl of blobSpriteCache.values()){try{URL.revokeObjectURL(objUrl);}catch{}}
  blobSpriteCache.clear();
 });

 function renderCosmetics(){
  const cos=snapshot?.cosmetics||{};
  const auraEl=$("pet-aura-slot"),furnEl=$("pet-furniture-slot"),badgeEl=$("pet-badge-slot");
  if(auraEl){
   if(cos.aura&&cos.aura.glyph){
    auraEl.hidden=false;
    auraEl.textContent=cos.aura.glyph;
    auraEl.title=cos.aura.name||"";
    auraEl.style.setProperty("--aura-color",cos.aura.color||"#b99bea");
   }else{
    auraEl.hidden=true;auraEl.textContent="";
   }
  }
  if(furnEl){
   if(cos.furniture&&cos.furniture.glyph){
    furnEl.hidden=false;
    furnEl.textContent=cos.furniture.glyph;
    furnEl.title=cos.furniture.name||"";
    furnEl.style.setProperty("--furn-color",cos.furniture.color||"#a78bfa");
   }else{
    furnEl.hidden=true;furnEl.textContent="";
   }
  }
  if(badgeEl){
   if(cos.badge&&cos.badge.name){
    badgeEl.hidden=false;
    badgeEl.textContent=(cos.badge.glyph||"🏆")+" "+cos.badge.name;
    badgeEl.style.setProperty("--badge-color",cos.badge.color||"#fbbf24");
   }else{
    badgeEl.hidden=true;badgeEl.textContent="";
   }
  }
 }
 function render(){
  if(!snapshot)return;const s=snapshot.settings,l=snapshot.ledger,pages=getPages();
  if(!pages.includes(selected))selected="quota";
  mascot.style.setProperty("--agy-width",(snapshot.displayScale||s.scale)+"px");mascot.style.setProperty("--agy-shift",(snapshot.artShift||0)+"px");mascot.style.setProperty("--agy-shift-y",(snapshot.artShiftY||0)+"px");mascot.dataset.bubblePos=snapshot.bubbleBelow?"below":"above";mascot.dataset.state=snapshot.state;mascot.dataset.dock=snapshot.dockSide||"";mascot.dataset.facing=snapshot.facing||"left";mascot.dataset.reducedMotion=String(s.reducedMotion);mascot.dataset.lowGpu=String(s.lowGpuIdle===true);
  const idleImg=document.querySelector(".agy-frame--idle");
  if(idleImg){
   const hiveUrl=snapshot.hiveCharacterSprite;
   const defaultSrc="../../assets/character-packs/gemini-star-v1/frames/idle.png";
   if(hiveUrl){
    mascot.dataset.hivePack="true";
    if(idleImg.dataset.errBound!=="1"){idleImg.dataset.errBound="1";idleImg.addEventListener("error",()=>{if(idleImg.dataset.fallback==="1")return;idleImg.dataset.fallback="1";mascot.dataset.hivePack="false";idleImg.src=defaultSrc;});}
    if(idleImg.getAttribute("data-hive-src")!==hiveUrl){
     idleImg.dataset.fallback="0";
     idleImg.setAttribute("data-hive-src",hiveUrl);
     resolveBlobSprite(hiveUrl,(resolvedSrc)=>{
      const finalSrc=resolvedSrc||hiveUrl;
      if(idleImg.getAttribute("data-hive-src")===hiveUrl){
       idleImg.setAttribute("data-anim-src",finalSrc);
       if(mascot.dataset.paused==="true")applyPausedSpriteSwap(true);
       else idleImg.src=finalSrc;
      }
     });
    }
   }else{
    mascot.dataset.hivePack="false";
    if(idleImg.hasAttribute("data-hive-src")){idleImg.removeAttribute("data-hive-src");idleImg.removeAttribute("data-anim-src");idleImg.src=defaultSrc;}
   }
  }
  renderCosmetics();
  bubbleVisibility(!closed&&s.bubbleOn);for(const id of ["quota","status-panel","context-panel","value","detail","history","cache-panel"])if($(id))$(id).hidden=true;
  $("title").textContent="Gemini Models";$("meta").textContent="";$("page").textContent=(pages.indexOf(selected)+1)+" / "+pages.length;
  updateLiveActivityDom();
  const ctx=snapshot.context,pill=$("ctx-pill");
  if(pill){
   if(ctx&&ctx.online){pill.hidden=false;pill.textContent="CTX "+Math.round(ctx.contextPercent||0)+"%";pill.dataset.level=ctx.level||"normal";}
   else{pill.hidden=true;}
  }
  if(temporary){$("title").textContent=temporary.title;$("value").hidden=false;$("value").textContent=temporary.body;$("detail").hidden=!temporary.detail;$("detail").textContent=temporary.detail||"";$("meta").textContent=temporary.meta||"";return;}
  if(selected==="status"){
   $("title").textContent="陪伴状态";$("status-panel").hidden=false;
   updateLiveActivityDom();
   $("meta").textContent="顶栏胶囊同步显示 · 零 Discord 外发";
  }else if(selected==="quota"){
   $("quota").hidden=false;
   for(const [suffix,value,resetAt] of [["",s.manualQuota?s.manualPercent:snapshot.quotaWindows?.fiveHour,snapshot.quotaWindows?.fiveHourResetAt],["-week",s.manualQuota?s.manualWeeklyPercent:snapshot.quotaWindows?.weekly,snapshot.quotaWindows?.weeklyResetAt]]){
    const known=typeof value==="number";
    const track=$("track"+suffix),fill=$("fill"+suffix),percent=$("percent"+suffix),particles=$("particles"+suffix);
    animateQuotaSlot("bubble"+suffix,known?value:null,known,{track,particles,label:percent,onFrame:v=>{
     percent.textContent=v===null?"—":Math.round(v)+"%";
     fill.style.width=v===null?"100%":v+"%";
    }});
    $("reset"+suffix).textContent=s.manualQuota?"":formatReset(resetAt);
    track.dataset.known=String(known);
    track.dataset.level=!known?"unknown":value<=10?"critical":value<=30?"low":"normal";
    percent.dataset.level=track.dataset.level;
    if(known)track.setAttribute("aria-valuenow",value);else track.removeAttribute("aria-valuenow");
   }
   $("caption").textContent=s.manualQuota?"手动记录":snapshot.quotaWindows?.stale?"上次读取 · 待更新":snapshot.quotaWindows?.cached?"上次读取":"";
   $("meta").textContent="";
  }else if(selected==="cache"){
   const r=l.latest,tokens=r?.tokens;
   const context=tokens?.input!=null&&tokens?.cache!=null?tokens.input+tokens.cache:null;
   const limit=/gemini|orchestrator/i.test(r?.model||"")?1048576:null;
   $("title").textContent="缓存与上下文";
   if($("cache-panel"))$("cache-panel").hidden=false;
   if($("cache-ratio"))$("cache-ratio").textContent="缓存命中 "+(context>0?Math.round(tokens.cache/context*100)+"%":"—");
   if($("cache-context"))$("cache-context").textContent="上下文 "+compact(context)+(limit&&context!==null?" / "+compact(limit)+"（估）":"");
   const parts=[["input","新输入"],["cache","缓存读取"],["output","输出"]];
   const scale=context!==null&&limit?limit:null;
   const track=$("cache-track");
   if(track){
    track.setAttribute?.("aria-label","Token 分布 · "+(scale?"按估算容量":"容量未知"));
    const segs=parts.map(([id,label])=>{
     const seg=document.createElement("span");
     seg.dataset.kind=id;
     seg.style.width=(scale?Math.min(100,100*(tokens?.[id]??0)/scale):0)+"%";
     seg.title=label+" "+compact(tokens?.[id]);
     return seg;
    });
    if(typeof track.replaceChildren==="function")track.replaceChildren(...segs);
   }
   for(const [id] of parts)if($("cache-"+id))$("cache-"+id).textContent=compact(tokens?.[id]);
   $("meta").textContent=r?"最近模型步骤缓存命中拆解":"等待真实会话记录";
  }else if(selected==="context"){
   $("title").textContent="当前上下文";$("context-panel").hidden=false;
   const known=Boolean(ctx&&ctx.online);
   const pct=known?ctx.contextPercent:0;
   const trackLevel=!known?"unknown":ctx.level==="critical"?"critical":ctx.level==="warn"?"low":"normal";
   $("ctx-model").textContent=known?(ctx.modelLabel||"Gemini"):"等待会话";
   $("ctx-percent").textContent=known?(pct.toFixed(1)+"%"):"—";
   $("ctx-percent").dataset.level=trackLevel;
   $("ctx-track").dataset.known=String(known);
   $("ctx-track").dataset.level=trackLevel;
   $("ctx-fill").style.width=known?(Math.min(100,pct)+"%"):"100%";
   if(known)$("ctx-track").setAttribute("aria-valuenow",Math.round(pct));else $("ctx-track").removeAttribute("aria-valuenow");
   $("ctx-stats").textContent=known
    ?("已用 "+formatCompactK(ctx.contextUsed)+" / "+formatCompactK(ctx.contextLimit)+(ctx.cacheHitPercent!==null?" · 缓存 "+ctx.cacheHitPercent+"%":"")+(ctx.compacted?" · 已压缩":""))
    :"打开 Antigravity 对话后自动监测";
   const nativeLabel=ctx?.nativeModelLimit>=2000000?"2M":"1M";
   $("ctx-native").textContent=known
    ?("模型原生 "+nativeLabel+" · 当前工作窗口 "+formatCompactK(ctx.contextLimit))
    :"Gemini 原生 1M · 自动读取本地工作窗口";
   $("meta").textContent=ctx?.level==="critical"?"⚠ 上下文接近上限，建议立即压缩":ctx?.level==="warn"?"提示：占用偏高，可点上方按钮复制压缩指令":"本机 SQLite 实时只读 · 零 Python 依赖";
  }else if(selected==="today"){
   $("title").textContent="今日用量 · 本机";$("value").hidden=false;$("value").textContent=format(l.todayTokens.total);$("detail").hidden=false;
   $("detail").textContent="输入 "+format(l.todayTokens.prompt)+" · 缓存 "+format(l.todayTokens.cache)+" · 输出 "+format(l.todayTokens.output);
   $("meta").textContent=l.todaySteps+" 个模型步骤 · "+(l.partial?"部分字段缺失":snapshot.source.coverage||"只读日志");
  }else if(selected==="history"){
   const r=l.multiDayRange||{days:s.multiDayDays||7,startDate:l.date,endDate:l.date};
   $("title").textContent="近 "+r.days+" 日用量 · 本机";$("value").hidden=false;$("value").textContent=format(l.multiDayTokens?.total);$("detail").hidden=false;
   $("detail").textContent="输入 "+format(l.multiDayTokens?.prompt)+" · 缓存 "+format(l.multiDayTokens?.cache)+" · 输出 "+format(l.multiDayTokens?.output);
   $("meta").textContent=r.startDate.slice(5)+"~"+r.endDate.slice(5)+" · "+(l.multiDaySteps||0)+" 步 · "+(l.multiDayPartial?"部分字段缺失":"只读日志");
  }else if(selected==="latest"){
   const r=l.latest,ctxTok=r?.tokens.total,estLimit=/gemini|orchestrator/i.test(r?.model||"")?1048576:null;
   const chart=$("token-chart"),hist=$("history");
   if(chart&&hist&&typeof window.renderDailyTokenChart==="function"&&l.activity){
    $("title").textContent="近 15 天用量";
    hist.hidden=false;
    const sig=JSON.stringify(l.activity);
    if(chart.dataset.signature!==sig){chart.innerHTML=window.renderDailyTokenChart(l.activity);chart.dataset.signature=sig;}
    if($("token-context"))$("token-context").textContent="最近步骤 · "+compact(ctxTok)+(estLimit&&ctxTok!=null?" / "+compact(estLimit)+"（估）":"");
    $("meta").textContent=r?"最近输入 "+format(r.tokens.input)+" · 输出 "+format(r.tokens.output):"等待真实会话记录";
   }else{
    $("title").textContent="最近模型步骤";$("value").hidden=false;$("value").textContent=format(r?.tokens.total);$("detail").hidden=false;$("detail").textContent=r?"输入 "+format(r.tokens.input)+" · 输出 "+format(r.tokens.output):"尚无数值记录";
    $("meta").textContent=r?"本机记录 · 费用 —（无价格来源）":"等待真实会话记录";
   }
  }else{$("title").textContent="喵言喵语";$("value").hidden=false;$("value").classList.add("agy-phrase");if(talkState!==(snapshot.persistentState||snapshot.state)){talkState=snapshot.persistentState||snapshot.state;talkLine=personality.say(talkState==="offline"?"idle":talkState);}$("value").textContent=talkLine;$("meta").textContent="点点本喵，再聊一句";}
  if(selected!=="talk")$("value").classList.remove("agy-phrase");
  const restableState=snapshot.state==="idle"||snapshot.state==="offline";
  if(!closed||temporary||pointer||hit||mascot.dataset.expression||!restableState||s.lowGpuIdle!==true){
   wakeIdleRest(0);
  }else if(mascot.dataset.paused!=="true"&&!idleRestTimer){
   scheduleIdleRest(6000);
  }
  syncHitRegions();
 }
 function message(title,body,detail="",ms=4500,meta=""){clearTimeout(timeout);temporary={title,body,detail,meta};closed=false;render();if(ms>0)timeout=setTimeout(()=>{temporary=null;render();},ms);}
 function select(delta){armBubble();clearTimeout(timeout);temporary=null;closed=false;const pages=getPages();if(!pages.includes(selected))selected="quota";selected=pages[(pages.indexOf(selected)+delta+pages.length)%pages.length];lastSettingsBubblePage=selected;api.save({bubblePage:selected});render();}
 $("prev").onclick=()=>select(-1);$("next").onclick=()=>select(1);$("close").onclick=()=>{clearTimeout(autoHide);closed=true;render();};$("toggle").onclick=()=>{closed=!closed;if(!snapshot.settings.bubbleOn)api.save({bubbleOn:true});armBubble();render();};$("settings").onclick=()=>api.command("settings");
 $("state-pill")?.addEventListener("click",()=>{clearTimeout(timeout);temporary=null;closed=false;selected="status";lastSettingsBubblePage="status";api.save({bubblePage:"status",bubbleOn:true});armBubble();render();});
 $("ctx-pill")?.addEventListener("click",()=>{clearTimeout(timeout);temporary=null;closed=false;selected="context";lastSettingsBubblePage="context";api.save({bubblePage:"context",bubbleOn:true});armBubble();render();});
 $("ctx-copy")?.addEventListener("click",async()=>{
  const btn=$("ctx-copy");if(!btn)return;
  const ok=await api.copyCompact?.();
  btn.textContent=ok?"✓ 已复制！粘贴到对话框即可压缩":"复制失败";
  clearTimeout(copyFeedbackTimer);
  copyFeedbackTimer=setTimeout(()=>{btn.textContent="📋 复制高保真压缩指令";},2600);
 });
 window.addEventListener("contextmenu",e=>{e.preventDefault();api.command("menu");});
 $("bubble").addEventListener("pointerenter",()=>clearTimeout(autoHide));$("bubble").addEventListener("pointerleave",armBubble);
 const motion=$("motion");
 let spring;
 function animatePress(pressed){motion.dataset.pressed=String(pressed);}
 function chooseTalk(){
  talkState=snapshot.persistentState||snapshot.state;
  talkLine=personality.say("idle");
  applyStickerCue(snapshot.dialogueReactions?.[talkLine],2700);
 }
 function toRegion(el,kind="rect"){
  if(!el||typeof el.getBoundingClientRect!=="function")return null;
  if(typeof getComputedStyle==="function"){
   const style=getComputedStyle(el);
   if(style&&(style.display==="none"||style.visibility==="hidden"||style.pointerEvents==="none"))return null;
  }
  const r=el.getBoundingClientRect();
  if(!r||r.width<=0||r.height<=0)return null;
  return{kind,x:r.left,y:r.top,width:r.width,height:r.height};
 }
 function collectHitRegions(){
  const regions=[];
  const add=(el,kind="rect")=>{const reg=toRegion(el,kind);if(reg)regions.push(reg);};
  add($("motion"),"rect");
  add(document.querySelector?.(".widget-tools"),"rect");
  const bubble=$("bubble");
  if(bubble&&!bubble.hidden&&!bubble.inert&&bubble.dataset.open==="true")add(bubble,"ellipse");
  const screenBubble=$("screen-bubble");
  if(screenBubble&&!screenBubble.hidden)add(screenBubble,"rect");
  return regions;
 }
 function syncHitRegions(force=false){
  if(typeof api.hitRegions!=="function")return;
  const regions=collectHitRegions();
  const key=JSON.stringify(regions.map(r=>[r.kind,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]));
  if(!force&&key===lastHitRegionsKey)return;
  lastHitRegionsKey=key;
  api.hitRegions(regions);
 }
 function clearStaleRelease(){clearTimeout(staleReleaseTimer);staleReleaseTimer=0;}
 function scheduleStaleRelease(delayMs=40){
  if(staleReleaseTimer||!pointer)return;
  staleReleaseTimer=setTimeout(()=>{staleReleaseTimer=0;if(pointer)release(true);},delayMs);
 }
 function activate(){
  clearStaleRelease();
  lastActivatedAt=typeof performance!=="undefined"?performance.now():Date.now();
  effect(Math.random()<0.25?"♥":"✦",(Math.random()-0.5)*0.44);
  if(selected!=="talk"){showQuota();return;}
  if(temporary)return;
  closed=false;armBubble();chooseTalk();render();
 }
 function showQuota(){clearTimeout(timeout);temporary=null;closed=false;armBubble();selected="quota";api.save({bubblePage:"quota",bubbleOn:true});render();}
 let moveRafId=0,pendingMovePoint=null;
 function flushPendingMove(){
  if(moveRafId&&typeof cancelAnimationFrame==="function"){cancelAnimationFrame(moveRafId);moveRafId=0;}
  if(pendingMovePoint){const pt=pendingMovePoint;pendingMovePoint=null;api.pointer({action:"move",point:pt});}
 }
 motion.addEventListener("pointerdown",e=>{if(e.button!==0)return;clearStaleRelease();stopCue(true);stopBlink();wakeIdleRest(0);const r=motion.getBoundingClientRect();const relY=r.height>0?(e.clientY-r.top)/r.height:1;pointer={id:e.pointerId,x:e.screenX,y:e.screenY,moved:false,earHit:relY<=0.36};try{motion.setPointerCapture?.(e.pointerId);}catch{}animatePress(true);api.pointer({action:"down",point:{x:e.screenX,y:e.screenY}});play("press");});
 function handlePointerMove(e){
  if(!pointer)return false;
  if(e.pointerId!==undefined&&e.pointerId!==pointer.id)return false;
  if(typeof e.buttons==="number"&&!(e.buttons&1)){
   if(pointer.moved)release(true);
   else scheduleStaleRelease(35);
   return true;
  }
  clearStaleRelease();
  if(Math.hypot(e.screenX-pointer.x,e.screenY-pointer.y)>8)pointer.moved=true;
  pendingMovePoint={x:e.screenX,y:e.screenY};
  if(!moveRafId&&typeof requestAnimationFrame==="function"){
   moveRafId=requestAnimationFrame(()=>{moveRafId=0;if(pointer&&pendingMovePoint){const pt=pendingMovePoint;pendingMovePoint=null;api.pointer({action:"move",point:pt});}});
  }else if(typeof requestAnimationFrame!=="function"){flushPendingMove();}
  return true;
 }
 motion.addEventListener("pointermove",e=>{
  if(handlePointerMove(e))return;
  const now=Date.now();hoverCount=now-hoverTime<250?hoverCount+1:1;hoverTime=now;if(hoverCount>16&&now-petAt>12000){hoverCount=0;petAt=now;api.pointer("pet");}
 });
 window.addEventListener("pointermove",e=>{if(pointer)handlePointerMove(e);},true);
 const EAR_LINES=["呀…！别突然捏本喵耳朵呀，怪痒的喵~ 😳","耳朵是灵感雷达开关！再摸就要收费啦 (10✦) ✨","嘿嘿…被你发现耳朵最敏感的秘密了，今天 Bug 一定退散！","呜喵~ 轻轻揉一下就好，我帮你盯着上面的代码呢 🐾","触发猫耳幸运暴击！下一行代码一定一遍过 🍀"];
 async function release(cancel=false){clearStaleRelease();if(!pointer)return;flushPendingMove();const {earHit,id}=pointer;pointer=null;try{if(motion.hasPointerCapture?.(id))motion.releasePointerCapture?.(id);}catch{}const result=await api.pointer(cancel?"cancel":"up");animatePress(false);if(!result?.moved&&!cancel){if(earHit&&snapshot?.settings?.headpatVoice&&snapshot?.settings?.sound){play("headpat");}else{play("release");}if(earHit&&snapshot?.settings?.easterEggs!==false){const line=EAR_LINES[Math.floor(Math.random()*EAR_LINES.length)];mascot.dataset.expression="proud";clearTimeout(eggTimer);eggTimer=setTimeout(()=>{delete mascot.dataset.expression;render();},3200);message("🐾 猫耳彩蛋",line,"",4200,"轻戳猫耳触发隐藏互动");return;}activate();reaction(false,true);return;}play("release");}
 motion.addEventListener("pointerup",()=>release());window.addEventListener("pointerup",e=>{if(e.button===0&&pointer&&e.pointerId===pointer.id)release();},true);motion.addEventListener("pointercancel",()=>release(true));motion.addEventListener("lostpointercapture",()=>{if(!pointer)return;if(pointer.moved)release(true);else scheduleStaleRelease(80);});window.addEventListener("blur",()=>release(true));document.addEventListener?.("visibilitychange",()=>{if(document.hidden)release(true);});
 motion.addEventListener("keydown",e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();activate();reaction(false,true);}});
 function updateHit(target,refresh=false){const active=!!target?.closest?.(".interactive");if(refresh||hit!==active){hit=active;api.hit(active);if(active)wakeIdleRest(0);else scheduleIdleRest(6000);}}
 window.addEventListener("mousemove",e=>{const ptEl=typeof document.elementFromPoint==="function"&&Number.isFinite(e?.clientX)&&Number.isFinite(e?.clientY)?document.elementFromPoint(e.clientX,e.clientY):null;updateHit(ptEl||e?.target);});
 api.onCursorHit?.(({x,y})=>{syncHitRegions();const ptEl=typeof document.elementFromPoint==="function"?document.elementFromPoint(x,y):null;updateHit(ptEl,true);});
 api.onPointerReset?.(()=>release(true));
 api.onSyncPointer?.(()=>{if(!pointer)api.pointer("cancel");});
 if(typeof ResizeObserver==="function"){const ro=new ResizeObserver(()=>syncHitRegions());for(const el of [$("widget"),mascot,motion,$("bubble"),document.querySelector?.(".widget-tools")])if(el)ro.observe(el);}
 window.addEventListener("resize",()=>syncHitRegions(true));
 mascot.addEventListener?.("transitionend",()=>syncHitRegions());
 if(!api.onCursorHit)window.addEventListener("mouseleave",()=>{hit=false;api.hit(false);scheduleIdleRest(6000);});
 api.subscribe(data=>{
  if(snapshot&&(!data.settings.sound||data.settings.soundSet!==snapshot.settings.soundSet||data.settings.volume!==snapshot.settings.volume))stopSound();
  snapshot=data;
  if(data.settings.bubblePage&&data.settings.bubblePage!==lastSettingsBubblePage){
   lastSettingsBubblePage=data.settings.bubblePage;
   if(getPages().includes(data.settings.bubblePage)){selected=data.settings.bubblePage;if(data.settings.bubbleOn)closed=false;armBubble();}
  }
  if(!data.settings.easterEggs){stopCue(true);stopBlink();}
  if(!data.settings.easterEggs||!["idle","offline","pressed","release"].includes(data.state)){stopReaction();if(!["idle","warning","offline"].includes(data.state))stopBlink();}
  const c=data.context;
  if(c&&c.online&&data.settings.contextAlertOn&&data.settings.bubbleOn&&(c.level==="warn"||c.level==="critical")){
   const alertKey=(c.conversationId||"")+":"+c.level;
   if(alertKey!==lastCtxAlertKey){
    lastCtxAlertKey=alertKey;
    selected="context";
    closed=false;
    clearTimeout(timeout);temporary=null;
    armBubble();
   }
  }
  render();
 });
 api.onPose?.(pose=>{if(!snapshot||!pose)return;snapshot.artShift=pose.artShift;snapshot.artShiftY=pose.artShiftY||0;snapshot.bubbleBelow=Boolean(pose.bubbleBelow);snapshot.dockSide=pose.dockSide;snapshot.facing=pose.facing;mascot.style.setProperty("--agy-shift",(pose.artShift||0)+"px");mascot.style.setProperty("--agy-shift-y",(pose.artShiftY||0)+"px");mascot.dataset.bubblePos=pose.bubbleBelow?"below":"above";mascot.dataset.dock=pose.dockSide||"";mascot.dataset.facing=pose.facing||"left";syncHitRegions();});
 api.onPreloadFrames?.(()=>{for(const img of document.images)img.decode?.().catch(()=>{});});
 api.onForceRepaint?.(()=>{mascot.style.transform="translateZ(0)";requestAnimationFrame(()=>{mascot.style.transform="";});});
 api.onStep(step=>{if(!closed&&snapshot?.settings.turnCostOn){message("模型步骤完成",format(step.tokens.total)+" tokens","输入 "+format(step.tokens.input)+" · 输出 "+format(step.tokens.output),snapshot.settings.turnCostDurationMs,"真实本机记录 · 非整轮计费");play("release");}});
 api.onComicBubble?.(b=>{if(!b||!b.line)return;if(b.expression){mascot.dataset.expression=b.expression;clearTimeout(eggTimer);eggTimer=setTimeout(()=>{delete mascot.dataset.expression;render();},4200);}message(b.title||"🐾 喵喵播报",b.line,"",4400,"纯文字漫画气泡 · 零语音打扰");});
 let lastScreenTurnId=0;
 function renderScreenBubble(st){
  const box=$("screen-bubble"),txt=$("screen-bubble-text"),replies=$("screen-bubble-replies");
  if(!box||!txt||!replies)return;
  const turn=st&&st.status==="ready"&&st.turn&&st.turn.text?st.turn:null;
  if(!turn){
   box.hidden=true;
   txt.textContent="";
   replies.replaceChildren();
   syncHitRegions();
   return;
  }
  txt.textContent=String(turn.text||"");
  replies.replaceChildren();
  const list=Array.isArray(turn.quickReplies)?turn.quickReplies.slice(0,2):[];
  for(const label of list){
   const btn=document.createElement("button");
   btn.type="button";
   btn.textContent=String(label);
   btn.onclick=()=>{
    box.hidden=true;
    syncHitRegions();
    api.screenChatReply?.(String(label));
   };
   replies.append(btn);
  }
  box.hidden=false;
  if(turn.cue&&turn.id!==lastScreenTurnId&&typeof applyStickerCue==="function"){
   lastScreenTurnId=turn.id;
   applyStickerCue(turn.cue,3200);
  }
  syncHitRegions();
 }
 $("screen-bubble-close")?.addEventListener("click",()=>{
  const box=$("screen-bubble");
  if(box)box.hidden=true;
  syncHitRegions();
  api.screenChatDismiss?.();
 });
 api.onScreenChat?.(renderScreenBubble);
 function showExpression(kind,durationMs=3200){
  stopCue(true);stopBlink();
  mascot.dataset.expression=kind;
  if(kind!=="sweat"&&selected==="talk"){talkLine=personality.say(kind);render();}
  clearTimeout(eggTimer);
  eggTimer=setTimeout(()=>{delete mascot.dataset.expression;talkState=null;render();},durationMs);
 }
 function reaction(manual=false,clicked=false){if(!snapshot||!personality)return;const kind=personality.reaction({enabled:snapshot.settings.easterEggs,hidden:document.hidden||closed||!snapshot.settings.bubbleOn,busy:!!temporary||!!pointer||(!manual&&!!mascot.dataset.cue)||(clicked&&!!mascot.dataset.expression),state:clicked?snapshot.persistentState:snapshot.state},manual,clicked);if(!kind)return;showExpression(kind,3200);}
 function runAmbient(){
  if(!snapshot||!personality||typeof personality.ambientCue!=="function")return;
  const pick=personality.ambientCue({enabled:snapshot.settings.easterEggs,hidden:document.hidden,busy:!!temporary||!!pointer||!!mascot.dataset.cue||!!mascot.dataset.expression,state:snapshot.state});
  if(!pick)return;
  if(pick==="sweat")showExpression(pick,1200);
  else applyStickerCue(pick,2800);
 }
 function scheduleBlink(){
  clearTimeout(blinkTimer);
  blinkTimer=setTimeout(()=>{
   if(!document.hidden&&snapshot&&!snapshot.settings.reducedMotion&&snapshot.settings.lowGpuIdle!==true&&mascot.dataset.hivePack!=="true"&&!pointer&&!mascot.dataset.cue&&!mascot.dataset.expression&&["idle","warning","offline"].includes(snapshot.state)){
    mascot.dataset.blink="true";
    clearTimeout(blinkFrameTimer);
    blinkFrameTimer=setTimeout(()=>{delete mascot.dataset.blink;},170);
   }
   scheduleBlink();
  },4200+Math.round(Math.random()*4200));
 }
 api.onReaction(()=>reaction(true));const ambient=setInterval(()=>{runAmbient();reaction();},25000),countdown=setInterval(()=>{if(!closed&&selected==="quota")render();},30000),liveTick=setInterval(()=>{if(!closed&&!document.hidden&&snapshot?.settings?.bubbleOn)updateLiveActivityDom();},1000);
 snapshot=await api.get();personality=new window.StarPersonality(snapshot.dialogue,Math.random,Date.now,snapshot.dialogueReactions);lastSettingsBubblePage=snapshot.settings.bubblePage;selected=snapshot.settings.bubblePage;render();syncHitRegions(true);scheduleBlink();
 window.addEventListener("beforeunload",()=>{clearTimeout(timeout);clearTimeout(autoHide);clearTimeout(hideAnimation);clearTimeout(eggTimer);clearTimeout(cueTimer);clearTimeout(cueExitTimer);clearTimeout(blinkTimer);clearTimeout(blinkFrameTimer);clearTimeout(idleRestTimer);clearStaleRelease();clearInterval(ambient);clearInterval(countdown);clearInterval(liveTick);for(const slot of quotaTweens.values()){if(slot.raf&&typeof cancelAnimationFrame==="function")cancelAnimationFrame(slot.raf);clearTimeout(slot.deltaTimer);}stopSound();staticSpriteCache.clear();});
})();
