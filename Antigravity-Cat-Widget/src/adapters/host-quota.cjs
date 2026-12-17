const {EventEmitter}=require('node:events'),{discover,Cdp}=require('../../../shared/host.cjs'),{readJson,writeJson}=require('../../../shared/storage.cjs');
const {readLsGeminiQuota,parseResetTime,formatResetCountdown}=require('./ls-quota.cjs');
// Read only quota fields from the native IDE cache or Desktop Models view cache.
function readHostQuota(){
 const parseReset=r=>{
  if(!r)return null;
  if(typeof r==='string'){const t=Date.parse(r);return Number.isFinite(t)&&t>0?Math.round(t):null;}
  if(typeof r==='number')return Number.isFinite(r)&&r>0?(r<1e11?Math.round(r*1000):Math.round(r)):null;
  if(typeof r?.toDate==='function'){const t=r.toDate()?.getTime?.();return Number.isFinite(t)&&t>0?Math.round(t):null;}
  if(typeof r==='object'&&r.seconds!==undefined){const s=Number(r.seconds),n=Number(r.nanos||0);if(Number.isFinite(s)&&s>0)return Math.round(s*1000+(Number.isFinite(n)?n/1e6:0));}
  return null;
 };
 const result={fiveHour:null,weekly:null,fiveHourResetAt:null,weeklyResetAt:null,fetchedAt:null};
 const groups=typeof nY!=='undefined'&&Array.isArray(nY)?nY:typeof pY!=='undefined'&&Array.isArray(pY)?pY:[];
 let group=groups.find(g=>g&&g.displayName==='Gemini Models');
 if(!group&&typeof document!=='undefined'){
  const seen=new Set();
  for(const el of document.querySelectorAll('[role=dialog] *')){
   let fiber=el[Object.keys(el).find(k=>k.startsWith('__reactFiber$'))];
   for(let i=0;fiber&&i<40;fiber=fiber.return,i++){
    if(seen.has(fiber))break;seen.add(fiber);
    for(let state=fiber.memoizedState,j=0;state&&j<80;state=state.next,j++){
     if(Array.isArray(state.memoizedState))group=state.memoizedState.find(g=>g&&g.displayName==='Gemini Models')||group;
    }
   }
   if(group)break;
  }
 }
 if(!group)return result;
 result.cacheAvailable=true;
 for(const b of group.buckets||[]){
  const key=b.bucketId==='gemini-5h'?'fiveHour':b.bucketId==='gemini-weekly'?'weekly':null;
  const resetKey=key==='fiveHour'?'fiveHourResetAt':key==='weekly'?'weeklyResetAt':null;
  const value=b.remaining?.case==='remainingFraction'?b.remaining.value:null;
  if(key&&!b.disabled&&typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1)result[key]=value*100;
  const resetAt=!b.disabled?parseReset(b.resetTime??b.resetAt):null;
  if(resetKey&&resetAt!==null)result[resetKey]=resetAt;
 }
 const timestamp=typeof nY!=='undefined'&&Array.isArray(nY)&&typeof mFb==='number'?mFb:typeof jFb==='number'?jFb:null;
 if(typeof timestamp==='number'&&Number.isFinite(timestamp)&&timestamp>0&&timestamp<=Date.now()+60000)result.fetchedAt=timestamp;
 return result;
}
// Uses only the logged-in host's quota service; no credentials or conversation data leave the host.
async function queryHostQuota(readCache){
 const parseReset=r=>{
  if(!r)return null;
  if(typeof r==='string'){const t=Date.parse(r);return Number.isFinite(t)&&t>0?Math.round(t):null;}
  if(typeof r==='number')return Number.isFinite(r)&&r>0?(r<1e11?Math.round(r*1000):Math.round(r)):null;
  if(typeof r?.toDate==='function'){const t=r.toDate()?.getTime?.();return Number.isFinite(t)&&t>0?Math.round(t):null;}
  if(typeof r==='object'&&r.seconds!==undefined){const s=Number(r.seconds),n=Number(r.nanos||0);if(Number.isFinite(s)&&s>0)return Math.round(s*1000+(Number.isFinite(n)?n/1e6:0));}
  return null;
 };
 async function invoke(service){
  const response=await service.retrieveUserQuotaSummary(undefined,false);
  const group=response?.response?.groups?.find(g=>g?.displayName==='Gemini Models');
  if(!group)throw Error('Gemini quota group unavailable');
  const result={cacheAvailable:true,fiveHour:null,weekly:null,fiveHourResetAt:null,weeklyResetAt:null,fetchedAt:null};
  for(const bucket of group.buckets||[]){
   const key=bucket.bucketId==='gemini-5h'?'fiveHour':bucket.bucketId==='gemini-weekly'?'weekly':null;
   const resetKey=key==='fiveHour'?'fiveHourResetAt':key==='weekly'?'weeklyResetAt':null;
   const value=bucket.remaining?.case==='remainingFraction'?bucket.remaining.value:null;
   if(key&&!bucket.disabled&&typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1)result[key]=value*100;
   const resetAt=!bucket.disabled?parseReset(bucket.resetTime??bucket.resetAt):null;
   if(resetKey&&resetAt!==null)result[resetKey]=resetAt;
  }
  return result;
 }
 const cached=typeof globalThis!=='undefined'?globalThis.__agyQuotaService:null;
 if(typeof cached?.retrieveUserQuotaSummary==='function'){
  try{return await invoke(cached);}catch(err){globalThis.__agyQuotaService=null;throw err;}
 }
 const seen=new Set();
 if(typeof document!=='undefined'){
  const findServiceOnEl=(el)=>{
   const fKey=Object.keys(el).find(k=>k.startsWith('__reactFiber$'));
   for(let fiber=fKey?el[fKey]:null;fiber&&!seen.has(fiber);fiber=fiber.return){
    seen.add(fiber);
    const service=fiber.memoizedProps?.value?.core?.cloudCodeService;
    if(typeof service?.retrieveUserQuotaSummary==='function')return service;
   }
   return null;
  };
  if(document.body){
   const seedSelectors=['.surface-composer','[data-testid*="model" i]','[role="dialog"]','header','main','#root'];
   const queue=[];
   const queued=new Set();
   const enqueue=(el)=>{if(el&&!queued.has(el)){queued.add(el);queue.push(el);}};
   for(const sel of seedSelectors){
    for(const el of document.querySelectorAll(sel))enqueue(el);
   }
   if(!queue.length)enqueue(document.body);
   let inspected=0;
   while(queue.length&&inspected<400){
    const el=queue.shift();
    inspected++;
    const service=findServiceOnEl(el);
    if(service){
     if(typeof globalThis!=='undefined')globalThis.__agyQuotaService=service;
     return await invoke(service);
    }
    if(el.children){
     for(const ch of el.children){
      if(queued.size>=450)break;
      enqueue(ch);
     }
    }
   }
  }else if(typeof document.querySelectorAll==='function'){
   for(const el of document.querySelectorAll('body *')){
    const service=findServiceOnEl(el);
    if(service){
     if(typeof globalThis!=='undefined')globalThis.__agyQuotaService=service;
     return await invoke(service);
    }
   }
  }
 }
 return readCache();
}
class HostQuotaAdapter extends EventEmitter{
 constructor(options={}){
  super();
  this.discover=options.discover||discover;
  this.Client=options.Client||Cdp;
  this.now=options.now||Date.now;
  this.storagePath=options.storagePath||null;
  this.lsFallback='lsFallback'in options?options.lsFallback:(options.discover?null:readLsGeminiQuota);
  this.snapshot={fiveHour:null,weekly:null,fiveHourResetAt:null,weeklyResetAt:null,fetchedAt:null,online:false};
// Ported in part from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Cat-Widget/src/adapters/host-quota.cjs) under MIT License.
  this.active=false;this.failures=0;this.generation=0;
  this.setTimer=options.setTimer||setTimeout;this.clearTimer=options.clearTimer||clearTimeout;
  this.persistClient=options.persistent===true;
  this.manualCooldownMs=Number.isFinite(options.manualCooldownMs)?options.manualCooldownMs:400;
  this.persistentClient=null;this.pendingManual=false;this.lastManualRefresh=-Infinity;
  this.hydrateFromDisk();
 }
 hydrateFromDisk(){
  if(!this.storagePath)return;
  const stored=readJson(this.storagePath,null);
  if(!stored||typeof stored!=='object')return;
  const validPct=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100?v:null;
  const validTs=v=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:null;
  const fiveHour=validPct(stored.fiveHour),weekly=validPct(stored.weekly);
  const fiveHourResetAt=validTs(stored.fiveHourResetAt),weeklyResetAt=validTs(stored.weeklyResetAt);
  if(fiveHour!==null||weekly!==null||fiveHourResetAt!==null||weeklyResetAt!==null){
   this.sampleAt=validTs(stored.observedAt);
   this.snapshot={status:'waiting-host',fiveHour,weekly,fiveHourResetAt,weeklyResetAt,fetchedAt:validTs(stored.fetchedAt),observedAt:this.sampleAt,cached:true,stale:true,online:false};
  }
 }
 persistToDisk(){
  if(!this.storagePath)return;
  const s=this.snapshot;
  try{writeJson(this.storagePath,{schemaVersion:1,fiveHour:s.fiveHour,weekly:s.weekly,fiveHourResetAt:s.fiveHourResetAt,weeklyResetAt:s.weeklyResetAt,fetchedAt:s.fetchedAt,observedAt:s.observedAt||null});}catch{}
 }
 applySample(sample,sourceName='cdp'){
  const ready=[sample.fiveHour,sample.weekly].some(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100);
  if(ready)this.sampleAt=this.now();
  const validTs=v=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:null;
  this.snapshot={
   status:ready?'ready':'quota-unavailable',
   fiveHour:typeof sample?.fiveHour==='number'&&sample.fiveHour>=0&&sample.fiveHour<=100?sample.fiveHour:null,
   weekly:typeof sample?.weekly==='number'&&sample.weekly>=0&&sample.weekly<=100?sample.weekly:null,
   fiveHourResetAt:validTs(sample?.fiveHourResetAt),
   weeklyResetAt:validTs(sample?.weeklyResetAt),
   cached:false,stale:false,
   observedAt:this.sampleAt,
   fetchedAt:typeof sample?.fetchedAt==='number'?sample.fetchedAt:null,
   online:true,source:sourceName
  };
  if(ready)this.persistToDisk();
  return ready;
 }
 start(){if(this.active)return;this.active=true;this.generation++;this.failures=0;this.tick();}
 async tick(){if(this.busy||!this.active)return;this.busy=true;this.clearTimer(this.timer);const generation=this.generation;let c=null,reused=false,ready=false;const current=()=>this.active&&generation===this.generation;
  try{
   const expr='('+queryHostQuota.toString()+')('+readHostQuota.toString()+')';
   let sample=null;
   if(this.persistClient&&this.persistentClient&&!this.persistentClient.closed&&this.hostIdentity){
    reused=true;c=this.persistentClient;
    this.snapshot={...this.snapshot,status:'querying'};
    try{sample=await c.evaluate(expr);}
    catch{c.close();if(this.persistentClient===c)this.persistentClient=null;reused=false;c=null;}
   }
   if(!reused){
    const host=await this.discover();if(!current())return;
    if(!host){
     if(typeof this.lsFallback==='function'){
      const lsSample=await this.lsFallback().catch(()=>null);
      if(!current())return;
      if(lsSample?.cacheAvailable){ready=this.applySample(lsSample,'ls');return;}
     }
     this.snapshot={...this.snapshot,status:'waiting-host'};throw new Error('offline');
    }
    if(this.hostIdentity&&this.hostIdentity!==host.target.webSocketDebuggerUrl){this.snapshot={fiveHour:null,weekly:null,fiveHourResetAt:null,weeklyResetAt:null,fetchedAt:null,online:false};this.sampleAt=null;}
    this.hostIdentity=host.target.webSocketDebuggerUrl;
    c=new this.Client(host.target.webSocketDebuggerUrl);
    if(this.persistClient)this.persistentClient=c;else this.client=c;
    this.snapshot={...this.snapshot,status:'querying'};
    sample=await c.evaluate(expr);
   }
   if(!current())return;
   let sourceName='cdp';
   if(!sample?.cacheAvailable&&typeof this.lsFallback==='function'){
    const lsSample=await this.lsFallback().catch(()=>null);
    if(!current())return;
    if(lsSample?.cacheAvailable){sample=lsSample;sourceName='ls';}
   }
   if(!sample?.cacheAvailable){
    if(this.sampleAt!==null&&this.sampleAt!==undefined)this.snapshot={...this.snapshot,online:true,cached:true,stale:this.now()-this.sampleAt>=300000};
    else this.snapshot={fiveHour:null,weekly:null,fiveHourResetAt:null,weeklyResetAt:null,fetchedAt:null,online:true};
    this.snapshot={...this.snapshot,status:'unsupported-or-initializing'};return;
   }
   if(current())ready=this.applySample(sample,sourceName);
  }catch{
   if(!current())return;
   if(this.snapshot.status!=='waiting-host'&&typeof this.lsFallback==='function'){
    const lsSample=await this.lsFallback().catch(()=>null);
    if(!current())return;
    if(lsSample?.cacheAvailable){ready=this.applySample(lsSample,'ls');return;}
   }
   this.snapshot={...this.snapshot,status:this.snapshot.status==='waiting-host'?'waiting-host':'query-failed',online:false,cached:true,stale:true};
  }
  finally{if(!this.persistClient||this.persistentClient!==c){c?.close();this.client=null;}this.busy=false;if(current()){this.failures=ready?0:Math.min(this.failures+1,5);this.emit('change',this.snapshot);if(this.pendingManual){this.pendingManual=false;this.timer=this.setTimer(()=>this.tick(),0);}else if(current())this.timer=this.setTimer(()=>this.tick(),ready?30000:Math.min(30000,3000*2**(this.failures-1)));}else if(this.active)this.timer=this.setTimer(()=>this.tick(),0);}
 }
 async openNativeQuota(){
  if(!this.active)return;
  const now=this.now();
  if(now-(this.lastManualRefresh??-Infinity)<this.manualCooldownMs)return;
  this.lastManualRefresh=now;
  if(this.busy){this.pendingManual=true;return;}
  return this.tick();
 }

 stop(){this.active=false;this.generation++;this.pendingManual=false;this.clearTimer(this.timer);this.client?.close();this.persistentClient?.close();this.persistentClient=null;}
}
module.exports={HostQuotaAdapter,readHostQuota,queryHostQuota,parseResetTime,formatResetCountdown};

