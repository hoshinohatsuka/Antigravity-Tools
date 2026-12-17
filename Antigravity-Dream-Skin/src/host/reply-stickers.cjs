// Ported from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Dream-Skin/src/host/reply-stickers.cjs) under MIT License.
function syncReplyStickers(assets, owner = "") {
 const key="__starSuiteReplyStickers";
 const origin=window.__starSuiteStickerOrigin||null;
 const list=Array.isArray(assets)?assets.filter(Boolean):[];
 if(window[key]) {
  if(list.length&&window[key].owner===owner&&window[key].origin===origin)return true;
  window[key]();
 }
 if(!list.length)return false;
 const feedback='button[aria-label="Good response"],button[aria-label*="helpful" i],button[aria-label*="Thumb" i],button[aria-label*="赞"]';
 const nativeSticker='img[alt^="agy-meme · "],img[src*="/agy-meme/assets/sticker/" i],img[src*="/agy-meme-data/images/" i]';
 const style=document.createElement("style");
 style.setAttribute("data-agy-tools-ui","1");
 style.textContent=`
  :is(${nativeSticker}){width:auto!important;height:auto!important;max-width:70px!important;max-height:70px!important;object-fit:contain!important}
  [class~="group/media"][data-star-native-sticker-media="1"]{width:fit-content!important;max-width:70px!important}
  [class~="group/media"][data-star-native-sticker-media="1"] > .italic{display:none!important}
 `;
 document.head.append(style);
 const doneFooters=new WeakSet();
 const scan=()=>{
  for(const img of document.querySelectorAll(nativeSticker)){
   if(img.closest?.('[class~="group/user-input-step"]'))continue;
   const mediaBox=img.closest?.('[class~="group/media"]');
   const borderWrap=img.closest?.('.border');
   if(mediaBox&&borderWrap&&borderWrap.parentElement===mediaBox){
    mediaBox.setAttribute("data-star-native-sticker-media","1");
   }
  }
  const actions=document.querySelectorAll('button[aria-label="Copy"],button[aria-label="复制"]');
  let index=0;
  for(const action of actions){
   if(action.closest?.('[class~="group/user-input-step"]'))continue;
   const footer=action.parentElement?.parentElement;
   if(!footer||doneFooters.has(footer))continue;
   if(!footer.querySelector?.(feedback))continue;
   const source=list[index++%list.length];
   const fallback=footer.previousElementSibling?.matches?.('[data-star-reply-sticker]')?footer.previousElementSibling:null;
   let reply=footer.parentElement;
   let hasNativeSticker=false;
   const actionCount=footer.querySelectorAll(feedback).length;
   // The reply body and its action bar can be siblings several wrappers apart.
   for(let depth=0;reply&&depth<6;depth++,reply=reply.parentElement){
    if(reply.querySelectorAll(feedback).length!==actionCount)break;
    if([...reply.querySelectorAll(nativeSticker)].some(image=>!image.closest?.('[class~="group/user-input-step"]'))){hasNativeSticker=true;break;}
   }
   if(hasNativeSticker){fallback?.remove();doneFooters.add(footer);continue;}
   if(fallback){doneFooters.add(footer);continue;}
   const sticker=document.createElement("img");
   sticker.setAttribute("data-agy-tools-ui","1");
   sticker.dataset.starReplySticker="";
   sticker.alt="";
   sticker.src=source;
   sticker.style.cssText="display:block;width:70px;height:70px;object-fit:contain;margin:4px 0";
   footer.before(sticker);
   doneFooters.add(footer);
  }
 };
 let timer,unsub=null,observer=null;
 const sched=()=>{clearTimeout(timer);timer=setTimeout(scan,250);};
 if(window.__agySharedObserverV1&&typeof window.__agySharedObserverV1.subscribe==="function"){
  unsub=window.__agySharedObserverV1.subscribe("reply-stickers:"+owner,sched);
 }else if(typeof MutationObserver==="function"&&document.body){
  observer=new MutationObserver(sched);
  observer.observe(document.body,{childList:true,subtree:true});
 }
 const destroy=()=>{
  if(unsub){try{unsub();}catch{}unsub=null;}
  if(observer){observer.disconnect();observer=null;}
  clearTimeout(timer);
  style.remove();
  document.querySelectorAll("[data-star-reply-sticker]").forEach(image=>image.remove());
  document.querySelectorAll("[data-star-native-sticker-media]").forEach(el=>el.removeAttribute("data-star-native-sticker-media"));
  delete window[key];
 };
 destroy.owner=owner;
 destroy.origin=origin;
 destroy.destroy=destroy;
 window[key]=destroy;
 scan();
 return true;
}
function buildHostReplyStickersBootstrapScript({ owner = "", assets = null, origin = null, enabled = true } = {}) {
 const own = JSON.stringify(String(owner || ""));
 if (!enabled || !Array.isArray(assets) || assets.length === 0) {
  return `window.__starSuiteStickerOrigin=null;(window.__starSuiteReplyStickers?.owner===${own}?window.__starSuiteReplyStickers():null)`;
 }
 return `window.__starSuiteStickerOrigin=${JSON.stringify(origin ? String(origin) : null)};(${syncReplyStickers.toString()})(${JSON.stringify(assets)},${own})`;
}
module.exports={syncReplyStickers,buildHostReplyStickersBootstrapScript};
