const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {HostQuotaAdapter,readHostQuota,queryHostQuota,parseResetTime,formatResetCountdown}=require('../src/adapters/host-quota.cjs');
test('closed Models cache and transient errors retain labelled last observation; host switch clears it',async()=>{
 let now=1000,id='ws://127.0.0.1:1/one',sample={cacheAvailable:true,fiveHour:0,weekly:76,fetchedAt:null},fail=false;
 class Client{async evaluate(){if(fail)throw Error('timeout');return sample;}close(){}}
 const a=new HostQuotaAdapter({discover:async()=>({target:{webSocketDebuggerUrl:id}}),Client,now:()=>now});a.active=true;
 await a.tick();assert.equal(a.snapshot.fiveHour,0);assert.equal(a.snapshot.stale,false);
 sample={fiveHour:null,weekly:null};now+=301000;await a.tick();assert.equal(a.snapshot.weekly,76);assert.equal(a.snapshot.stale,true);assert.equal(a.snapshot.cached,true);
 fail=true;await a.tick();assert.equal(a.snapshot.weekly,76);assert.equal(a.snapshot.online,false);
 fail=false;id='ws://127.0.0.1:1/two';await a.tick();assert.equal(a.snapshot.weekly,null);
 sample={cacheAvailable:true,fiveHour:50,weekly:60};await a.tick();assert.equal(a.snapshot.weekly,60);assert.equal(a.snapshot.stale,false);a.stop();
});
test('every startup reads immediately without opening Models, including empty caches and changed hosts',async()=>{
 let id='ws://127.0.0.1:1/a',reads=0;
 class Client{async evaluate(expression){assert(!expression.includes('.click('));reads++;return {fiveHour:null,weekly:null};}close(){}}
 const a=new HostQuotaAdapter({discover:async()=>({target:{webSocketDebuggerUrl:id}}),Client});
 a.openNativeQuota=async()=>{assert.fail('must not open Models automatically');};
 try{
  a.start();while(a.busy)await new Promise(r=>setImmediate(r));assert.equal(reads,1);
  a.start();assert.equal(reads,1);
  await a.tick();assert.equal(reads,2);
  id='ws://127.0.0.1:1/b';await a.tick();assert.equal(reads,3);
  a.stop();a.start();while(a.busy)await new Promise(r=>setImmediate(r));assert.equal(reads,4);
  await new Promise(r=>setTimeout(r,2200));assert.equal(reads,4);
 }finally{a.stop();}
});

test('updated host nY cache reads two quota windows without opening UI',()=>{
 const vm=require('node:vm'),{readHostQuota}=require('../src/adapters/host-quota.cjs');
 const sample=vm.runInNewContext('('+readHostQuota.toString()+')()',{
  nY:[{displayName:'Gemini Models',buckets:[{bucketId:'gemini-5h',remaining:{case:'remainingFraction',value:0}},{bucketId:'gemini-weekly',remaining:{case:'remainingFraction',value:.42}}]}],mFb:1000,jFb:()=>{},
 });
 assert.equal(sample.fiveHour,0);assert.equal(sample.weekly,42);assert.equal(sample.fetchedAt,1000);
});

test('background query extracts Gemini only and never opens UI or serializes credentials',async()=>{
 const vm=require('node:vm'),{queryHostQuota}=require('../src/adapters/host-quota.cjs');let calls=0;
 const el={__reactFiber$test:{memoizedProps:{value:{core:{cloudCodeService:{retrieveUserQuotaSummary:async(a,b)=>{
  calls++;assert.equal(a,undefined);assert.equal(b,false);
  return {response:{groups:[{displayName:'Gemini Models',buckets:[{bucketId:'gemini-5h',remaining:{case:'remainingFraction',value:0}},{bucketId:'gemini-weekly',remaining:{case:'remainingFraction',value:.75}},{bucketId:'other',remaining:{case:'remainingFraction',value:1}}]}]},secret:'must not leave host'};
 }}}}}}};
 const out=await vm.runInNewContext('('+queryHostQuota.toString()+')(()=>{throw Error("unexpected cache fallback")})',{document:{querySelectorAll:selector=>{assert.equal(selector,'body *');return [el];}}});
 assert.equal(calls,1);assert.equal(out.fiveHour,0);assert.equal(out.weekly,75);assert.equal(JSON.stringify(out).includes('secret'),false);
});
test('background quota query propagates service failures instead of claiming fresh data',async()=>{
 const {queryHostQuota}=require('../src/adapters/host-quota.cjs');const previous=global.document;
 global.document={querySelectorAll:()=>[{__reactFiber$test:{memoizedProps:{value:{core:{cloudCodeService:{retrieveUserQuotaSummary:async()=>{throw Error('offline');}}}}}}}]};
 try{await assert.rejects(queryHostQuota(()=>({})),/offline/);}finally{global.document=previous;}
});

test('retry backoff is bounded, success restores 30s polling and concurrent ticks are deduplicated',async()=>{
 let online=false,reads=0,release;const scheduled=[];
 class Client{async evaluate(){reads++;await new Promise(r=>release=r);return {cacheAvailable:true,fiveHour:100,weekly:0};}close(){}}
 const a=new HostQuotaAdapter({discover:async()=>online?{target:{webSocketDebuggerUrl:'ws://127.0.0.1/test'}}:null,Client,setTimer:(fn,ms)=>{scheduled.push(ms);return 1;},clearTimer:()=>{}});a.active=true;
 for(let i=0;i<6;i++)await a.tick();assert.deepEqual(scheduled,[3000,6000,12000,24000,30000,30000]);assert.equal(a.snapshot.status,'waiting-host');
 online=true;const pending=a.tick();while(!release)await new Promise(r=>setImmediate(r));await a.tick();assert.equal(reads,1);release();await pending;
 assert.equal(a.snapshot.weekly,0);assert.equal(a.snapshot.status,'ready');assert.equal(scheduled.at(-1),30000);a.stop();
});
test('late response after stop cannot overwrite or publish quota',async()=>{
 let release,events=0;class Client{async evaluate(){return await new Promise(r=>release=r);}close(){}}
 const a=new HostQuotaAdapter({discover:async()=>({target:{webSocketDebuggerUrl:'ws://127.0.0.1/test'}}),Client});a.on('change',()=>events++);a.start();while(!release)await new Promise(r=>setImmediate(r));a.stop();release({cacheAvailable:true,fiveHour:99});await new Promise(r=>setImmediate(r));assert.equal(events,0);assert.equal(a.snapshot.fiveHour,null);
});

test('stopping inside change listener cannot leave a scheduled poll',async()=>{
 let schedules=0;class Client{async evaluate(){return {cacheAvailable:true,fiveHour:100};}close(){}}
 const a=new HostQuotaAdapter({discover:async()=>({target:{webSocketDebuggerUrl:'ws://127.0.0.1/test'}}),Client,setTimer:()=>schedules++,clearTimer:()=>{}});a.once('change',()=>a.stop());a.start();while(a.busy)await new Promise(r=>setImmediate(r));assert.equal(schedules,0);
});

test('queryHostQuota caches discovered service to avoid repeated full-DOM fiber walks and clears on failure',async()=>{
 const vm=require('node:vm'),{queryHostQuota}=require('../src/adapters/host-quota.cjs');
 let domScans=0,fail=false;
 const el={__reactFiber$test:{memoizedProps:{value:{core:{cloudCodeService:{retrieveUserQuotaSummary:async()=>{
  if(fail)throw Error('dropped');
  return {response:{groups:[{displayName:'Gemini Models',buckets:[{bucketId:'gemini-5h',remaining:{case:'remainingFraction',value:.5}},{bucketId:'gemini-weekly',remaining:{case:'remainingFraction',value:.8}}]}]}};
 }}}}}}};
 const ctx={document:{querySelectorAll:()=>{domScans++;return [el];}}};
 ctx.globalThis=ctx;
 const run=()=>vm.runInNewContext('('+queryHostQuota.toString()+')(()=>({}))',ctx);
 const first=await run();const second=await run();
 assert.equal(first.fiveHour,50);assert.equal(second.weekly,80);
 assert.equal(domScans,1,'second query should reuse cached service without rescanning body *');
 fail=true;
 await assert.rejects(run(),/dropped/);
 assert.equal(ctx.__agyQuotaService,null,'failed cached service must be cleared');
});

test('readHostQuota and queryHostQuota extract ISO and protobuf reset timestamps',async()=>{
 const vm=require('node:vm');
 const iso='2026-12-03T10:30:00.000Z';
 const expectedIso=Date.parse(iso);
 const cached=vm.runInNewContext('('+readHostQuota.toString()+')()',{
  nY:[{displayName:'Gemini Models',buckets:[
   {bucketId:'gemini-5h',remaining:{case:'remainingFraction',value:.6},resetTime:iso},
   {bucketId:'gemini-weekly',remaining:{case:'remainingFraction',value:.9},resetTime:{seconds:'1796500000',nanos:500000000}}
  ]}],mFb:1000,jFb:()=>{}
 });
 assert.equal(cached.fiveHourResetAt,expectedIso);
 assert.equal(cached.weeklyResetAt,1796500000500);
 const el={__reactFiber$t:{memoizedProps:{value:{core:{cloudCodeService:{retrieveUserQuotaSummary:async()=>({
  response:{groups:[{displayName:'Gemini Models',buckets:[
   {bucketId:'gemini-5h',remaining:{case:'remainingFraction',value:.4},resetTime:{seconds:1796600000,nanos:0}},
   {bucketId:'gemini-weekly',remaining:{case:'remainingFraction',value:.8},resetTime:iso}
  ]}]}
 })}}}}}};
 const queried=await vm.runInNewContext('('+queryHostQuota.toString()+')(()=>({}))',{document:{querySelectorAll:()=>[el]}});
 assert.equal(queried.fiveHourResetAt,1796600000000);
 assert.equal(queried.weeklyResetAt,expectedIso);
});

test('reset timestamps persist across restarts, survive transient errors, clear on host switch, and support LS fallback',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'quota-cache-'));
 const storagePath=path.join(dir,'quota-cache.json');
 const r5h=1800005000000,rwk=1800500000000;
 let id='ws://127.0.0.1:1/host-a',fail=false,unavailable=false;
 class Client{
  async evaluate(){if(fail)throw Error('dropped');if(unavailable)return {fiveHour:null,weekly:null};return {cacheAvailable:true,fiveHour:75,weekly:88,fiveHourResetAt:r5h,weeklyResetAt:rwk};}
  close(){}
 }
 const a1=new HostQuotaAdapter({discover:async()=>({target:{webSocketDebuggerUrl:id}}),Client,storagePath,now:()=>1800000000000});
 a1.active=true;
 await a1.tick();
 assert.equal(a1.snapshot.fiveHourResetAt,r5h);
 assert.equal(a1.snapshot.weeklyResetAt,rwk);
 fail=true;await a1.tick();
 assert.equal(a1.snapshot.fiveHourResetAt,r5h,'transient error must preserve previous reset timestamps');
 fail=false;unavailable=true;id='ws://127.0.0.1:1/host-b';await a1.tick();
 assert.equal(a1.snapshot.fiveHourResetAt,null,'host switch must clear stale reset timestamps');
 assert.equal(a1.snapshot.weeklyResetAt,null);
 a1.stop();
 const a2=new HostQuotaAdapter({discover:async()=>null,Client,storagePath,lsFallback:null});
 assert.equal(a2.snapshot.fiveHour,75);
 assert.equal(a2.snapshot.fiveHourResetAt,r5h);
 assert.equal(a2.snapshot.weeklyResetAt,rwk);
 assert.equal(a2.snapshot.cached,true);
 // LS fallback kicks in when CDP discover returns null
 const a3=new HostQuotaAdapter({
  discover:async()=>null,
  lsFallback:async()=>({cacheAvailable:true,fiveHour:42,weekly:64,fiveHourResetAt:r5h+1000,weeklyResetAt:rwk+2000})
 });
 a3.active=true;
 await a3.tick();
 assert.equal(a3.snapshot.status,'ready');
 assert.equal(a3.snapshot.fiveHour,42);
 assert.equal(a3.snapshot.fiveHourResetAt,r5h+1000);
 a3.stop();
});

test('parseResetTime and formatResetCountdown handle boundary durations without negative output',()=>{
 const now=1800000000000;
 assert.equal(parseResetTime('2026-12-03T00:00:00Z'),Date.parse('2026-12-03T00:00:00Z'));
 assert.equal(parseResetTime({seconds:'1800000001',nanos:0}),1800000001000);
 assert.equal(parseResetTime(null),null);
 assert.equal(formatResetCountdown(null,now),'');
 assert.equal(formatResetCountdown(now-120000,now),'即将重置');
 assert.equal(formatResetCountdown(now+30000,now),'<1分钟后重置');
 assert.equal(formatResetCountdown(now+(2*60+14)*60000,now),'2小时14分后重置');
 assert.equal(formatResetCountdown(now+(4*24*60+6*60)*60000,now),'4天6小时后重置');
});

test('storage writeJson creates .bak fallback on corrupt primary and persistent CDP quota debounces manual refreshes',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const {readJson,writeJson}=require('../../shared/storage.cjs');
 const tmpDir=fs.mkdtempSync(path.join(os.tmpdir(),'agy-d03-store-'));
 const file=path.join(tmpDir,'state.json');
 writeJson(file,{step:1});
 writeJson(file,{step:2});
 assert.equal(readJson(file,{fallback:true}).step,2);
 // Corrupt primary JSON; .bak holds step:1
 fs.writeFileSync(file,'{corrupt_json','utf8');
 const recovered=readJson(file,{fallback:true});
 assert.equal(recovered.step,1,'readJson falls back to valid .bak when primary is corrupted');

 let constructs=0,evals=0,now=10000;
 class PersistClient{
  constructor(){constructs++;this.closed=false;}
  async evaluate(){evals++;return {cacheAvailable:true,fiveHour:75,weekly:80};}
  close(){this.closed=true;}
 }
 const qa=new HostQuotaAdapter({
  discover:async()=>({target:{webSocketDebuggerUrl:'ws://127.0.0.1:1/p'}}),
  Client:PersistClient,
  persistent:true,
  manualCooldownMs:400,
  now:()=>now,
  setTimer:()=>1,
  clearTimer:()=>{}
 });
 qa.active=true;
 await qa.openNativeQuota();
 assert.equal(constructs,1);assert.equal(evals,1);
 now+=100; // within 400ms cooldown -> debounced
 await qa.openNativeQuota();
 assert.equal(evals,1,'manual refresh within 400ms cooldown is debounced');
 now+=500;
 await qa.openNativeQuota();
 assert.equal(constructs,1,'persistent client reused across ticks');
 assert.equal(evals,2);
 qa.stop();
});
