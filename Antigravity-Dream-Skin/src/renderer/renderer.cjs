(async()=>{
 const api=window.dreamApi,$=id=>document.getElementById(id);let data=await api.get(),timer,opacityTimer,posTimer,panTimer,drag=null,draft=null,lastPreviewUrl=null;
 const original={...data.settings};let pending=Promise.resolve();
 function cancelTimers(){clearTimeout(timer);clearTimeout(opacityTimer);clearTimeout(posTimer);clearTimeout(panTimer);panTimer=null;}
 function renderAsset(){
  const error=data.wallpaperError;
  if(data.previewUrl&&data.previewUrl!==lastPreviewUrl){lastPreviewUrl=data.previewUrl;$("wallpaper").src=data.previewUrl;}
  $("wallpaper").hidden=!!error;$("enabled").disabled=!!error&&!data.settings.enabled;
  $("asset-status").textContent=error||data.fallbackWarning||"轻一点，工作更舒服。";
  if($("wallpaper-name"))$("wallpaper-name").textContent=data.wallpaper||"Gemini Character Sheet";
 }
 function renderWallpapers(s){
  const list=$("wallpaper-list");if(!list)return;list.textContent="";
  const items=Array.isArray(data.wallpapers)?data.wallpapers:[];
  for(const item of items){
   const row=document.createElement("div");row.className="wall-item"+(item.id===s.activeWallpaper?" active":"")+(item.exists?"":" missing");row.setAttribute("role","listitem");
   const sel=document.createElement("button");sel.className="wall-select";sel.title=item.path||item.label;sel.textContent=(item.id===s.activeWallpaper?"● ":"")+item.label+(item.exists?"":" (失联)");
   sel.onclick=()=>save({activeWallpaper:item.id});row.append(sel);
   if(!item.builtin){const del=document.createElement("button");del.className="wall-del";del.textContent="×";del.title="从列表移除";del.onclick=async()=>{try{data=await api.removeWallpaper(item.id);renderAsset();render();$("saved").textContent="已移除";}catch(e){$("saved").textContent=e.message;}};row.append(del);}
   list.append(row);
  }
  if($("includeBuiltinInRotation")&&document.activeElement!==$("includeBuiltinInRotation"))$("includeBuiltinInRotation").checked=s.includeBuiltinInRotation!==false;
  if($("rotationEnabled")&&document.activeElement!==$("rotationEnabled"))$("rotationEnabled").checked=!!s.rotationEnabled;
  if($("rotationIntervalMinutes")&&document.activeElement!==$("rotationIntervalMinutes"))$("rotationIntervalMinutes").value=s.rotationIntervalMinutes||15;
  document.querySelectorAll("[data-rotation-order]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.rotationOrder===(s.rotationOrder||"sequential"))));
 }
 function render(){const s={...data.settings,...draft};document.querySelectorAll("[data-output-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.outputMode===s.outputMode)));for(const key of ["positionX","positionY"])if(document.activeElement!==$(key))$(key).value=s[key];if(document.activeElement!==$("zoom"))$("zoom").value=s.zoom*100;$("zoom-value").textContent=Math.round(s.zoom*100)+"%";renderPosition(s);if(document.activeElement!==$("opacity"))$("opacity").value=s.opacity;$("opacity-value").textContent=s.opacity+"%";$("wallpaper").style.opacity=s.opacity/100;$("enabled").checked=s.enabled;if(document.activeElement!==$("scrim"))$("scrim").value=s.scrim;$("scrim-value").textContent=s.scrim+"%";$("shade").style.opacity=s.scrim/100;$("wallpaper").style.objectFit=s.fit==="contain"?"contain":"cover";document.querySelectorAll("[data-fit]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.fit===s.fit)));$("fit-note").textContent=s.fit==="adaptive"?"随窗口铺满，不留上下空带；原图不拉伸，边缘适度裁切。":s.fit==="contain"?"完整保留设定集，不拉伸。":"填满视区，边缘内容可能被裁切。";$("status").textContent=data.status.message;$("connection-title").textContent=data.status.applied?"皮肤已应用":data.status.connected?"宿主已连接":"等待宿主";$("dot").classList.toggle("active",data.status.connected);renderWallpapers(s);}
 function save(partial,message="已保存"){pending=pending.then(async()=>{try{data=await api.save(partial);$("saved").textContent=message;render();}catch(e){$("saved").textContent=e.message;}});return pending;}
 $("undo").onclick=()=>{cancelTimers();draft=null;save(original,"已恢复到打开面板时");};
 $("defaults").onclick=()=>{cancelTimers();draft=null;save(data.defaults,"已恢复默认，皮肤已关闭");};
 $("opacity").oninput=()=>{const opacity=Number($("opacity").value);$("opacity-value").textContent=opacity+"%";$("wallpaper").style.opacity=opacity/100;clearTimeout(opacityTimer);opacityTimer=setTimeout(()=>save({opacity}),80);};
 $("opacity").onchange=()=>{clearTimeout(opacityTimer);save({opacity:Number($("opacity").value)});};
 document.querySelectorAll("[data-output-mode]").forEach(b=>b.onclick=()=>save({outputMode:b.dataset.outputMode}));
 $("enabled").onchange=()=>save({enabled:$("enabled").checked});
 document.querySelectorAll("[data-fit]").forEach(b=>b.onclick=()=>save({fit:b.dataset.fit}));
 $("scrim").oninput=()=>{const scrim=Number($("scrim").value);$("scrim-value").textContent=scrim+"%";$("shade").style.opacity=scrim/100;clearTimeout(timer);timer=setTimeout(()=>save({scrim}),200);};
 $("scrim").onchange=()=>{clearTimeout(timer);save({scrim:Number($("scrim").value)});};
 $("restore").onclick=()=>{cancelTimers();save({enabled:false});};
 $("refresh").onclick=async()=>{data=await api.refresh();render();};
 document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{$("stage").dataset.mode=b.dataset.mode;document.querySelectorAll("[data-mode]").forEach(e=>e.setAttribute("aria-pressed",String(e===b)));});
 function renderPosition(s={...data.settings,...draft}){
  const stage=$("stage"),img=$("wallpaper");if(!img.naturalWidth)return;
  const factor=(s.fit==="contain"?Math.min(stage.clientWidth/img.naturalWidth,stage.clientHeight/img.naturalHeight):Math.max(stage.clientWidth/img.naturalWidth,stage.clientHeight/img.naturalHeight))*s.zoom;
  const w=img.naturalWidth*factor,h=img.naturalHeight*factor;
  Object.assign(img.style,{width:w+"px",height:h+"px",left:(stage.clientWidth-w)*s.positionX/100+"px",top:(stage.clientHeight-h)*s.positionY/100+"px"});
 }
 for(const key of ["positionX","positionY","zoom"]){
  $(key).oninput=()=>{const value=Number($(key).value)/(key==="zoom"?100:1);if(key==="zoom")$("zoom-value").textContent=Math.round(value*100)+"%";renderPosition({...data.settings,...draft,[key]:value});clearTimeout(posTimer);posTimer=setTimeout(()=>save({[key]:value}),80);};
  $(key).onchange=()=>{clearTimeout(posTimer);const value=Number($(key).value)/(key==="zoom"?100:1);save({[key]:value});};
 }
 $("center").onclick=()=>{cancelTimers();draft=null;save({positionX:50,positionY:50,zoom:1});};
 const stage=$("stage");stage.addEventListener("pointerdown",e=>{if(e.button!==0)return;e.preventDefault();clearTimeout(panTimer);panTimer=null;draft={positionX:data.settings.positionX,positionY:data.settings.positionY};const img=$("wallpaper");drag={id:e.pointerId,x:e.clientX,y:e.clientY,...draft,extraX:img.offsetWidth-stage.clientWidth,extraY:img.offsetHeight-stage.clientHeight};stage.setPointerCapture(e.pointerId);stage.dataset.dragging="true";});
 stage.addEventListener("pointermove",e=>{if(!drag)return;draft={positionX:Math.max(0,Math.min(100,drag.positionX-(Math.abs(drag.extraX)>1?(e.clientX-drag.x)/drag.extraX*100:0))),positionY:Math.max(0,Math.min(100,drag.positionY-(Math.abs(drag.extraY)>1?(e.clientY-drag.y)/drag.extraY*100:0)))};render();if(!panTimer)panTimer=setTimeout(()=>{panTimer=null;if(draft)save({...draft});},48);});
 function finishPan(){if(!drag)return;drag=null;stage.dataset.dragging="false";clearTimeout(panTimer);panTimer=null;const final={...draft};save(final).then(()=>{draft=null;render();});}
 stage.addEventListener("pointerup",finishPan);stage.addEventListener("pointercancel",finishPan);stage.addEventListener("lostpointercapture",finishPan);
 $("wallpaper").addEventListener("load",()=>{const img=$("wallpaper");if($("wallpaper-dim")&&img.naturalWidth)$("wallpaper-dim").textContent=img.naturalWidth+" × "+img.naturalHeight+" · 原图完整保留";renderPosition();});new ResizeObserver(()=>renderPosition()).observe(stage);
 function reportImport(out){const r=out.importResult;if(!r)return;const msg="已导入 "+r.added.length+" 张"+(r.skipped.length?"，跳过 "+r.skipped.length+" 项":"");if($("wallpaper-note"))$("wallpaper-note").textContent=msg+(r.skipped[0]?"（"+r.skipped[0].reason+"）":"");$("saved").textContent=msg;}
 if($("add-path"))$("add-path").onclick=async()=>{const val=$("wallpaper-path-input").value.trim();if(!val)return;const out=await api.importPath(val);data=out;$("wallpaper-path-input").value="";renderAsset();render();reportImport(out);};
 if($("pick-files"))$("pick-files").onclick=async()=>{const out=await api.pickFiles();if(out){data=out;renderAsset();render();reportImport(out);}};
 if($("pick-folder"))$("pick-folder").onclick=async()=>{const out=await api.pickFolder();if(out){data=out;renderAsset();render();reportImport(out);}};
 if($("includeBuiltinInRotation"))$("includeBuiltinInRotation").onchange=()=>save({includeBuiltinInRotation:$("includeBuiltinInRotation").checked});
 if($("rotationEnabled"))$("rotationEnabled").onchange=()=>save({rotationEnabled:$("rotationEnabled").checked});
 if($("rotationIntervalMinutes"))$("rotationIntervalMinutes").onchange=()=>save({rotationIntervalMinutes:Number($("rotationIntervalMinutes").value)||15});
 document.querySelectorAll("[data-rotation-order]").forEach(b=>b.onclick=()=>save({rotationOrder:b.dataset.rotationOrder}));
 if($("prev-wallpaper"))$("prev-wallpaper").onclick=async()=>{data=await api.stepWallpaper(-1);renderAsset();render();$("saved").textContent="已切换到上一张";};
 if($("next-wallpaper"))$("next-wallpaper").onclick=async()=>{data=await api.stepWallpaper(1);renderAsset();render();$("saved").textContent="已切换到下一张";};
 api.subscribe(next=>{data=next;renderAsset();render();});renderAsset();render();
})();
