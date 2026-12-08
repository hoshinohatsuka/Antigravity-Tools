const{test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const{SettingsManager}=require("../src/domain/settings.cjs"),{UsageLedger,localDate,parseLocalDateStrict,isValidLocalDate}=require("../src/domain/ledger.cjs"),{TranscriptAdapter}=require("../src/adapters/transcript-adapter.cjs"),{WidgetStateMachine}=require("../src/domain/state-machine.cjs"),{AudioManager}=require("../src/domain/audio-manager.cjs");
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),"star-test-"));
test("missing daily token components and unsafe aggregates remain unknown",()=>{
 const now=()=>new Date(),ledger=new UsageLedger({now});
 const base={sessionId:"a",status:"DONE",created_at:now().toISOString(),cache_read_tokens:0,output_tokens:2};
 ledger.recordStep({...base,step_index:1,input_tokens:10});
 ledger.recordStep({...base,step_index:2,input_tokens:null});
 assert.deepEqual(ledger.getSnapshot().todayTokens,{prompt:null,cache:0,output:4,total:null});
 ledger.recordStep({...base,step_index:2,input_tokens:5});
 assert.deepEqual(ledger.getSnapshot().todayTokens,{prompt:15,cache:0,output:4,total:19});
 const large=new UsageLedger({now});
 for(const step_index of [1,2])large.recordStep({...base,step_index,input_tokens:Number.MAX_SAFE_INTEGER,output_tokens:0});
 assert.equal(large.getSnapshot().todayTokens.prompt,null);
 assert.equal(large.getSnapshot().todayTokens.total,null);
});
test("zero volume, soft-spring, invalid booleans and settings persistence",()=>{const file=path.join(tmp(),"settings.json"),s=new SettingsManager(file);s.update({volume:0,soundSet:"soft-spring",sound:"false",scale:999});assert.equal(s.get("volume"),0);assert.equal(s.get("sound"),false);assert.equal(s.get("scale"),360);assert.equal(new SettingsManager(file).get("soundSet"),"soft-spring");});
test("session-scoped dedup, null metrics, local day, restart persistence and no invented price",()=>{const file=path.join(tmp(),"usage.json"),now=()=>new Date("2026-10-29T12:00:00+08:00"),l=new UsageLedger({storagePath:file,now});const step={step_index:1,status:"DONE",created_at:now().toISOString(),input_tokens:10,cache_read_tokens:20,output_tokens:5};assert.equal(l.getSnapshot().todayTokens.total,null);assert(l.recordStep(step,"A"));assert.equal(l.recordStep(step,"A"),null);assert(l.recordStep(step,"B"));assert.equal(l.getSnapshot().todayTokens.total,70);assert.equal(l.calculateTurnCost(10,5),null);assert.equal(l.recordStep({...step,step_index:2,input_tokens:-1}).tokens.total,null);l.save();assert.equal(new UsageLedger({storagePath:file,now}).records.size,3);assert.equal(localDate(now()),"2026-10-29");l.quotaRemainingPercent=0;assert.equal(l.getQuotaStatus().isKnown,true);l.quotaRemainingPercent=null;assert.equal(l.getQuotaStatus().ariaValueNow,null);});
test("append parser handles split UTF8 JSON, RUNNING->DONE same index, bootstrap silent, truncation and new session",()=>{const dir=tmp(),file=path.join(dir,"transcript_full.jsonl"),events=[];const base={step_index:4,source:"MODEL",type:"PLANNER_RESPONSE",status:"RUNNING",created_at:new Date().toISOString()};fs.writeFileSync(file,JSON.stringify(base)+"\n");const a=new TranscriptAdapter({filePath:file});a.on("turnDone",e=>events.push(e));a.scan();assert.equal(events.length,0);const line=JSON.stringify({...base,status:"DONE",input_tokens:12,cache_read_tokens:0,output_tokens:2,content:"此内容不能输出"});fs.appendFileSync(file,line.slice(0,35));a.scan();assert.equal(events.length,0);fs.appendFileSync(file,line.slice(35)+"\n");a.scan();assert.equal(events.length,1);assert.equal(events[0].historical,false);assert.equal(events[0].content,undefined);a.scan();assert.equal(events.length,1);fs.writeFileSync(file,JSON.stringify({...base,status:"DONE",step_index:1,input_tokens:1})+"\n");a.scan();assert.equal(events[1].historical,true);a.stop();});
test("press is not interrupted by a success bounce; persistent warning restores",()=>{const s=new WidgetStateMachine("warning");s.handlePointerDown();s.handleTurnSuccess();assert.equal(s.currentState,"pressed");s.handlePointerUp();s.clearTransient();assert.equal(s.currentState,"warning");s.destroy();});
test("completion of an older step does not interrupt ongoing work",()=>{const s=new WidgetStateMachine("thinking");s.handleTurnSuccess();assert.equal(s.currentState,"thinking");assert.equal(s.isTransient,false);s.destroy();});
test("all four sound pairs resolve, zero means muted, paths become file URLs",()=>{const a=new AudioManager({enabled:true,volume:0});assert.equal(a.getPresetList().length,4);for(const p of a.getPresetList()){assert(a.setPreset(p.id));for(const k of ["press","release"]){const out=a.getAudioFile(k);assert(fs.existsSync(out.filePath));assert(out.url.startsWith("file:"));assert.equal(out.effectiveVolume,0);}}a.setEnabled(false);assert.equal(a.getAudioFile("press"),null);});

test("late numeric metadata fills missing values without double counting or replay notification",()=>{
 const file=path.join(tmp(),"usage.json"),now=()=>new Date(),ledger=new UsageLedger({storagePath:file,now});
 const step={sessionId:"session-a",step_index:7,status:"DONE",created_at:now().toISOString(),input_tokens:12};
 assert(ledger.recordStep(step));
 assert.equal(ledger.getSnapshot().todayTokens.total,null);
 const enriched=ledger.recordStep({...step,cache_read_tokens:0,output_tokens:3});
 assert.equal(enriched.updated,true);
 assert.equal(ledger.getSnapshot().todaySteps,1);
 assert.equal(ledger.getSnapshot().todayTokens.total,15);
 assert.equal(ledger.recordStep({...step,input_tokens:999,cache_read_tokens:0,output_tokens:3}),null);
 ledger.save();
 const restored=new UsageLedger({storagePath:file,now});
 assert.equal(restored.getSnapshot().todayTokens.total,15);
 assert.equal(restored.records.get("session-a:7").updated,undefined);
});

test("corrupt persisted record shapes cannot crash startup or restore arbitrary fields",()=>{
 const file=path.join(tmp(),"usage.json");
 fs.writeFileSync(file,JSON.stringify({records:{bad:true}}));
 assert.equal(new UsageLedger({storagePath:file}).records.size,0);
 const step={sessionId:"a",step_index:1,status:"DONE",created_at:new Date().toISOString(),input_tokens:1,cache_read_tokens:0,output_tokens:2};
 const valid=new UsageLedger().recordStep(step);
 fs.writeFileSync(file,JSON.stringify({records:[null,{}, {...valid,tokens:{input:-1}}, {...valid,content:"must not persist"}]}));
 const ledger=new UsageLedger({storagePath:file});
 assert.equal(ledger.records.size,1);
 assert.equal(ledger.records.get("a:1").content,undefined);
 ledger.save();assert(!fs.readFileSync(file,"utf8").includes("must not persist"));
});

test("non-model records cannot suppress matching model metadata",()=>{
 const file=path.join(tmp(),"transcript_full.jsonl"),adapter=new TranscriptAdapter({filePath:file}),events=[];
 const step={step_index:2,type:"PLANNER_RESPONSE",status:"DONE",created_at:new Date().toISOString(),input_tokens:1,cache_read_tokens:0,output_tokens:1};
 fs.writeFileSync(file,JSON.stringify({...step,source:"TOOL"})+"\n"+JSON.stringify({...step,source:"MODEL"})+"\n");
 adapter.on("turnDone",event=>events.push(event));adapter.scan();
 assert.equal(events.length,1);assert.equal(events[0].historical,true);adapter.stop();
});

test("oversized log lines cannot turn their tail into a model event; rotated cursors are released",()=>{
 const dir=tmp(),file=path.join(dir,"transcript_full.jsonl"),a=new TranscriptAdapter({filePath:file}),events=[];
 const step={step_index:1,source:"MODEL",type:"PLANNER_RESPONSE",status:"DONE",created_at:new Date().toISOString(),input_tokens:1};
 fs.writeFileSync(file,Buffer.alloc(5*1024*1024,32));a.scan();
 assert.equal(a.cursors.get(file).discarding,true);
 fs.appendFileSync(file,JSON.stringify(step)+"\n"+JSON.stringify({...step,step_index:2})+"\n");
 a.on("turnDone",event=>events.push(event));a.scan();
 assert.deepEqual(events.map(event=>event.step_index),[2]);
 const next=path.join(dir,"next.jsonl");fs.writeFileSync(next,"");a.filePath=next;a.scan();
 assert.equal(a.cursors.size,1);assert(a.cursors.has(next));
 let status;a.on("status",value=>status=value);a.filePath=dir;a.scan();
 assert.equal(status.online,false);assert.equal(status.files,0);
});

test("audio acquireAudio enforces per-type cooldown without blocking paired press/release",()=>{
 let now=1000;
 const a=new AudioManager({enabled:true,volume:0.5,minIntervalMs:60,now:()=>now});
 assert.ok(a.acquireAudio("press"));
 assert.equal(a.acquireAudio("press"),null,"rapid duplicate press within 60ms must be suppressed");
 assert.ok(a.acquireAudio("release"),"release must not be blocked by press cooldown");
 now+=60;
 assert.ok(a.acquireAudio("press"),"press allowed again after cooldown");
});

test("usage ledger snapshot cache updates on new steps, day rollover, and manual quota changes",()=>{
 let day="2026-12-01T12:00:00+08:00";
 const ledger=new UsageLedger({now:()=>new Date(day)});
 ledger.recordStep({sessionId:"s1",step_index:1,status:"DONE",created_at:day,input_tokens:10,cache_read_tokens:5,output_tokens:3});
 const first=ledger.getSnapshot();
 assert.equal(first.todayTokens.total,18);
 ledger.quotaRemainingPercent=42;
 assert.equal(ledger.getSnapshot().quota.value,42);
 day="2026-12-02T09:00:00+08:00";
 const nextDay=ledger.getSnapshot();
 assert.equal(nextDay.todaySteps,0);
 assert.equal(nextDay.todayTokens.total,null);
 assert.equal(nextDay.latest.id,"s1:1");
});

test("transcript adapter scanAsync parses incremental steps without blocking",async()=>{
 const dir=tmp(),file=path.join(dir,"transcript_full.jsonl"),events=[];
 const step={step_index:1,source:"MODEL",type:"PLANNER_RESPONSE",status:"DONE",created_at:new Date().toISOString(),input_tokens:4,cache_read_tokens:1,output_tokens:2};
 fs.writeFileSync(file,"");
 const a=new TranscriptAdapter({filePath:file});
 a.on("turnDone",e=>events.push(e));
 await a.scanAsync();
 fs.appendFileSync(file,JSON.stringify(step)+"\n");
 await a.scanAsync();
 assert.equal(events.length,1);
 assert.equal(events[0].historical,false);
 assert.equal(events[0].input_tokens,4);
 a.stop();
});

test("suite package versions stay synchronized, installers avoid hardcoded old DisplayVersion, and AGPL-3.0 + MIT attribution are intact",()=>{
 const rootPkg=require("../../package.json");
 const widgetPkg=require("../package.json");
 const skinPkg=require("../../Antigravity-Dream-Skin/package.json");
 const hachimiSrcPkg=require("../../Antigravity-Hachimi-Pet/src-app/package.json");
 const hachimiPluginPkg=require("../../Antigravity-Hachimi-Pet/plugin/plugin.json");
 const hachimiAppPkg=require("../../Antigravity-Hachimi-Pet/plugin/app/package.json");
 assert.equal(rootPkg.version,"0.7.3");
 assert.equal(widgetPkg.version,rootPkg.version);
 assert.equal(skinPkg.version,rootPkg.version);
 assert.equal(hachimiSrcPkg.version,rootPkg.version);
 assert.equal(hachimiPluginPkg.version,rootPkg.version);
 assert.equal(hachimiAppPkg.version,rootPkg.version);
 assert.equal(rootPkg.license,"AGPL-3.0-or-later");
 const lic=fs.readFileSync(path.resolve(__dirname,"../../LICENSE"),"utf8");
 const notice=fs.readFileSync(path.resolve(__dirname,"../../NOTICE.md"),"utf8");
 assert.match(lic,/GNU AFFERO GENERAL PUBLIC LICENSE/);
 assert.match(notice,/Copyright \(c\) 2026 Monokumakuki/);
 const setupCs=fs.readFileSync(path.resolve(__dirname,"../../tools/installer/SetupProgram.cs"),"utf8");
 const startupCs=fs.readFileSync(path.resolve(__dirname,"../../tools/installer/StartupSettings.cs"),"utf8");
 assert.ok(setupCs.includes("StartupSettings.AppVersion"));
 assert.ok(!setupCs.includes('"DisplayVersion","0.2.13"'));
 assert.ok(startupCs.includes('"0.7.3"'));
});

test("strict local date validation rejects nonexistent calendar dates without rolling over",()=>{
 assert.equal(isValidLocalDate("2026-02-31"),false);
 assert.equal(parseLocalDateStrict("2026-02-31"),null);
 assert.equal(isValidLocalDate("2025-02-29"),false);
 assert.equal(isValidLocalDate("2024-02-29"),true);
 assert.equal(isValidLocalDate("2026-12-02"),true);
 assert.equal(parseLocalDateStrict("not-a-date"),null);
});

test("multi-day settings defaults, clamping, strict date rejection, and history page fallback",()=>{
 const file=path.join(tmp(),"settings.json");
 const s=new SettingsManager(file);
 assert.equal(s.get("multiDayOn"),false);
 assert.equal(s.get("multiDayDays"),7);
 assert.equal(s.get("multiDayEndDate"),"");
 s.update({multiDayOn:false,multiDayDays:999,multiDayEndDate:"2026-02-31",bubblePage:"history"});
 assert.equal(s.get("multiDayDays"),90);
 assert.equal(s.get("multiDayEndDate"),"");
 assert.equal(s.get("bubblePage"),"quota","history page must fall back to quota when multiDayOn is off");
 s.update({multiDayOn:true,multiDayDays:0,multiDayEndDate:"2026-11-30",bubblePage:"history"});
 assert.equal(s.get("multiDayDays"),1);
 assert.equal(s.get("multiDayEndDate"),"2026-11-30");
 assert.equal(s.get("bubblePage"),"history");
 const reloaded=new SettingsManager(file);
 assert.equal(reloaded.get("multiDayOn"),true);
 assert.equal(reloaded.get("multiDayEndDate"),"2026-11-30");
 assert.equal(reloaded.get("bubblePage"),"history");
 s.update({multiDayOn:false});
 assert.equal(s.get("bubblePage"),"quota");
});

test("multi-day usage ledger aggregates ranges with _byDate index, propagates null components, and rejects invalid endDate",()=>{
 let currentNow="2026-12-10T12:00:00+08:00";
 const ledger=new UsageLedger({now:()=>new Date(currentNow)});
 ledger.recordStep({sessionId:"s1",step_index:1,status:"DONE",created_at:"2026-12-01T10:00:00+08:00",input_tokens:100,cache_read_tokens:50,output_tokens:20});
 ledger.recordStep({sessionId:"s1",step_index:2,status:"DONE",created_at:"2026-12-08T10:00:00+08:00",input_tokens:10,cache_read_tokens:20,output_tokens:5});
 ledger.recordStep({sessionId:"s1",step_index:3,status:"DONE",created_at:"2026-12-10T09:00:00+08:00",input_tokens:30,cache_read_tokens:10,output_tokens:5});
 const snap7=ledger.getSnapshot(7,"");
 assert.equal(snap7.multiDaySteps,2);
 assert.deepEqual(snap7.multiDayTokens,{prompt:40,cache:30,output:10,total:80});
 assert.equal(snap7.multiDayPartial,false);
 assert.deepEqual(snap7.multiDayRange,{days:7,startDate:"2026-12-04",endDate:"2026-12-10"});
 const badEnd=ledger.getSnapshot(7,"2026-02-31");
 assert.equal(badEnd.multiDayRange.endDate,"2026-12-10");
 // Missing component in an earlier day inside the range must mark total null and multiDayPartial true
 ledger.recordStep({sessionId:"s1",step_index:4,status:"DONE",created_at:"2026-12-06T09:00:00+08:00",input_tokens:null,cache_read_tokens:5,output_tokens:5});
 const partialSnap=ledger.getSnapshot(7,"");
 assert.equal(partialSnap.multiDaySteps,3);
 assert.equal(partialSnap.multiDayPartial,true);
 assert.deepEqual(partialSnap.multiDayTokens,{prompt:null,cache:35,output:15,total:null});
 // Custom endDate before partial step excludes partial step
 const historicSnap=ledger.getSnapshot(3,"2026-12-03");
 assert.equal(historicSnap.multiDaySteps,1);
 assert.equal(historicSnap.multiDayPartial,false);
 assert.deepEqual(historicSnap.multiDayTokens,{prompt:100,cache:50,output:20,total:170});
 // Late fill clears partial state via _byDate & _snapshotCache invalidation
 ledger.recordStep({sessionId:"s1",step_index:4,status:"DONE",created_at:"2026-12-06T09:00:00+08:00",input_tokens:15,cache_read_tokens:5,output_tokens:5});
 const fixedSnap=ledger.getSnapshot(7,"");
 assert.equal(fixedSnap.multiDayPartial,false);
 assert.equal(fixedSnap.multiDayTokens.total,105);
});

test("dockLock permanent corner settings and 5-10 min roam interval persist and sanitize safely",()=>{
 const file=path.join(tmp(),"settings-dock.json");
 const s=new SettingsManager(file);
 assert.equal(s.get("dockLock"),"");
 assert.equal(s.get("roamMinMinutes"),5);
 assert.equal(s.get("roamMaxMinutes"),10);
 s.update({dockLock:"right",roamMinMinutes:6,roamMaxMinutes:12});
 const reloaded=new SettingsManager(file);
 assert.equal(reloaded.get("dockLock"),"right");
 assert.equal(reloaded.get("roamMinMinutes"),6);
 assert.equal(reloaded.get("roamMaxMinutes"),12);
 s.update({dockLock:"top",roamMinMinutes:0,roamMaxMinutes:1});
 assert.equal(s.get("dockLock"),"");
 assert.equal(s.get("roamMinMinutes"),1);
 assert.equal(s.get("roamMaxMinutes"),1);
 const{hostPlacement,composerPlacement}=require("../src/domain/host-visibility.cjs");
 test("dockLock supports left, right, composer and clamps composer placement safely above taskbar",()=>{
  const file=path.join(tmp(),"settings-dock-composer.json");
  const s=new SettingsManager(file);
  s.update({dockLock:"composer"});
  assert.equal(new SettingsManager(file).get("dockLock"),"composer");

  const area={x:0,y:0,width:1600,height:960};
  const dim={width:360,height:524};
  const plWithRect=composerPlacement(area,220,dim,{left:360,top:780,width:840,height:80,innerWidth:1600,innerHeight:960});
  assert.ok(plWithRect.bounds.y>=area.y);
  assert.ok(plWithRect.bounds.y+plWithRect.bounds.height<=area.y+area.height,"must never clip below taskbar");
  assert.ok(plWithRect.bounds.x>=area.x&&plWithRect.bounds.x+plWithRect.bounds.width<=area.x+area.width);

  const plFallback=composerPlacement(area,220,dim,null);
  assert.ok(plFallback.bounds.y>=area.y&&plFallback.bounds.y+plFallback.bounds.height<=area.y+area.height);

  const hostPl=hostPlacement({kind:"host",bounds:{x:100,y:40,width:1280,height:860}},220,18,18,"composer",{x:0,y:0,width:1920,height:1030},{left:300,top:700,width:680,height:64,innerWidth:1280,innerHeight:860});
  assert.ok(hostPl&&hostPl.bounds.y>=40&&hostPl.bounds.y+hostPl.bounds.height<=900);
 });
});

test("D-04: quota-chart 15-day SVG, UsageLedger deferLoad & model, TranscriptAdapter scanAsync sliceMs, and cache bubblePage",async()=>{
 const vm=require("node:vm");
 const usageFile=path.join(tmp(),"usage-defer.json");
 const seeded=new UsageLedger({storagePath:usageFile});
 const nowIso=new Date().toISOString();
 seeded.recordStep({sessionId:"s-d4",model:"gemini-2.5-pro",step_index:1,status:"DONE",created_at:nowIso,input_tokens:1000,cache_read_tokens:4000,output_tokens:500});
 seeded.save();

 const deferred=new UsageLedger({storagePath:usageFile,deferLoad:true});
 assert.equal(deferred.loaded,false);
 assert.equal(deferred.records.size,0);
 await deferred.load();
 assert.equal(deferred.loaded,true);
 assert.equal(deferred.records.size,1);
 assert.equal(deferred.records.get("s-d4:1").model,"gemini-2.5-pro");
 const snap=deferred.getSnapshot();
 assert.equal(snap.activity.last15Days.length,15);
 assert.equal(snap.activity.last15TotalTokens,5500);
 assert.equal(snap.activity.last15MaxTokens,5500);

 const chartSrc=fs.readFileSync(path.join(__dirname,"../src/renderer/quota-chart.js"),"utf8");
 const win={window:{}};
 win.window=win;
 vm.runInNewContext(chartSrc,win);
 const svgHtml=win.renderDailyTokenChart(snap.activity);
 assert.ok(svgHtml.includes("<svg")&&svgHtml.includes("5.5k")&&svgHtml.includes("telemetry-daily-svg"));

 const txFile=path.join(tmp(),"transcript-d4.jsonl");
 fs.writeFileSync(txFile,JSON.stringify({step_index:7,source:"MODEL",type:"PLANNER_RESPONSE",status:"DONE",model:"gemini-2.5-flash",created_at:nowIso,input_tokens:12,cache_read_tokens:8,output_tokens:4})+"\n");
 const tx=new TranscriptAdapter({filePath:txFile});
 const evs=[];
 tx.on("turnDone",e=>evs.push(e));
 await tx.scanAsync({sliceMs:8});
 assert.equal(evs.length,1);
 assert.equal(evs[0].model,"gemini-2.5-flash");
 tx.stop();

 const setFile=path.join(tmp(),"settings-cache.json");
 const sm=new SettingsManager(setFile);
 sm.update({bubblePage:"cache"});
 assert.equal(new SettingsManager(setFile).get("bubblePage"),"cache");
});

test("screen-chat defaults OFF, enforces separate auto gate, writes/clears agy-soul memory with stub CLI, and locks gemini-4-hydrogen low (D-07)",async t=>{
 const sFs=require("node:fs");
 const sOs=require("node:os");
 const sPath=require("node:path");
 const {SettingsManager}=require("../src/domain/settings.cjs");
 const {ScreenChat,parseResponse}=require("../src/domain/screen-chat.cjs");
 const {SCREEN_CHAT_MODEL,askAntigravity}=require("../src/domain/screen-model.cjs");

 assert.equal(SCREEN_CHAT_MODEL,"gemini-4-hydrogen");
 await assert.rejects(askAntigravity({text:"hello",cli:null}),/未找到官方 Antigravity CLI/);

 const dir=sFs.mkdtempSync(sPath.join(sOs.tmpdir(),"cat-screen-chat-"));
 t.after(()=>sFs.rmSync(dir,{recursive:true,force:true}));
 const setFile=sPath.join(dir,"settings.json");
 const sm=new SettingsManager(setFile);
 assert.equal(sm.get("screenChatEnabled"),false);
 assert.equal(sm.get("screenChatAutoEnabled"),false);
 assert.equal(sm.get("screenChatTone"),"warm");
 assert.equal(sm.get("screenChatSeconds"),90);
 assert.equal(sm.get("screenCaptureScope"),"host");
 sm.update({screenChatSeconds:5});
 assert.equal(sm.get("screenChatSeconds"),30);
 sm.update({screenChatAutoEnabled:true});
 assert.equal(sm.get("screenChatAutoEnabled"),false,"auto gate must stay false when master is false");
 sm.update({screenChatEnabled:true,screenChatAutoEnabled:true});
 assert.equal(new SettingsManager(setFile).get("screenChatAutoEnabled"),true);

 const parsedSkip=parseResponse("SKIP.");
 assert.equal(parsedSkip.skip,true);
 const longParsed=parseResponse("[happy] "+("喵".repeat(60)));
 assert.ok(Array.from(longParsed.text).length<=44);

 let askCalls=0,capCalls=0;
 const updates=[];
 const sc=new ScreenChat({
  dataDir:sPath.join(dir,"agy-soul"),
  isAvailable:()=>true,
  quota:()=>[80,90],
  capture:async()=>{capCalls++;return{source:"window:1",image:Buffer.from([0xff,0xd8,0xff,0xd9]),signature:Buffer.from([1,2,3,4,5,6,7,8])};},
  ask:async({text,image})=>{
   askCalls++;
   assert.ok(text.includes("星语"));
   assert.ok(Buffer.isBuffer(image));
   return "[playful] 你最好真的只改一行\n选项：真的 | 再改两行";
  },
  onUpdate:st=>updates.push(st),
 });

 sc.configure({screenChat:false,screenChatAuto:false,screenChatTone:"warm",screenChatSeconds:90,screenCaptureScope:"host"});
 assert.equal(sc.state.status,"off");
 assert.equal(askCalls,0);
 assert.equal(capCalls,0);

 sc.configure({screenChat:true,screenChatAuto:false,screenChatTone:"warm",screenChatSeconds:90,screenCaptureScope:"host"});
 assert.equal(sc.state.status,"waiting");
 assert.equal(sc.state.nextAutoAt,null,"must not arm periodic timer when screenChatAuto is false");
 sc.notifyActivity("step-settled");
 assert.equal(capCalls,0,"must ignore activity triggers when screenChatAuto is false");

 const ran=await sc.run("",{reason:"manual",forceFresh:true});
 assert.equal(ran,true);
 assert.equal(askCalls,1);
 assert.equal(capCalls,1);
 assert.equal(sc.state.status,"ready");
 assert.equal(sc.state.turn.mood,"playful");
 assert.equal(sc.state.turn.text,"你最好真的只改一行");
 assert.deepEqual(sc.state.turn.quickReplies,["真的","再改两行"]);
 assert.ok(sc.state.memoryCount>=1,"must persist screen-chat entry into agy-soul");

 const memCount=await sc.refreshMemoryStats();
 assert.ok(memCount>=1);
 const cleared=await sc.clearMemory();
 assert.ok(cleared>=1);
 assert.equal(sc.state.memoryCount,0);
 sc.stop();

 const modelSrc=sFs.readFileSync(sPath.join(__dirname,"../src/domain/screen-model.cjs"),"utf8");
 const chatSrc=sFs.readFileSync(sPath.join(__dirname,"../src/domain/screen-chat.cjs"),"utf8");
 assert.ok(modelSrc.includes('model="gemini-4-hydrogen"')&&modelSrc.includes('"thought_level"')&&modelSrc.includes('"low"'));
 assert.equal(modelSrc.includes("task"+"kill"),false);
 assert.equal(chatSrc.includes("task"+"kill"),false);
});
