const{test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),vm=require("node:vm");
const{DreamSkinSettings}=require("../src/domain/settings.cjs"),{DreamSkinThemeLoader}=require("../src/domain/theme-loader.cjs");
test("output glass mode persists, validates and reaches host payload",()=>{
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),"dream-output-")),"settings.json"),s=new DreamSkinSettings(file);
 assert.equal(s.get("outputMode"),"transparent");s.update({outputMode:"glass"});assert.equal(new DreamSkinSettings(file).get("outputMode"),"glass");
 assert.equal(new DreamSkinThemeLoader().payload(s.getAll()).outputMode,"glass");s.update({outputMode:"invalid"});assert.equal(s.get("outputMode"),"transparent");
});
test("missing or corrupt wallpaper resources leave the loader available for recovery",()=>{
 const rootDir=fs.mkdtempSync(path.join(os.tmpdir(),"dream-missing-"));
 const loader=new DreamSkinThemeLoader({rootDir});
 assert.throws(()=>loader.verifyIntegrity(),/清单缺失或损坏/);
 fs.mkdirSync(loader.wallpaperPackDir,{recursive:true});
 fs.writeFileSync(path.join(loader.wallpaperPackDir,"manifest.json"),JSON.stringify({file:"wallpaper.png",sha256:"invalid"}));
 assert.throws(()=>loader.verifyIntegrity(),/图片无法读取/);
 fs.writeFileSync(path.join(loader.wallpaperPackDir,"wallpaper.png"),"damaged");
 assert.throws(()=>loader.verifyIntegrity(),/校验失败/);
});
test("disabled by default, zero scrim survives reload, protection cannot be disabled",()=>{const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),"dream-test-")),"settings.json"),s=new DreamSkinSettings(file);assert.equal(s.get("enabled"),false);s.update({scrim:0,fit:"cover",protectEditor:false});assert.equal(new DreamSkinSettings(file).get("scrim"),0);assert.equal(s.get("protectEditor"),true);});
test("wallpaper hash and safe path verified, payload contains original image",()=>{const l=new DreamSkinThemeLoader(),v=l.verifyIntegrity();assert.equal(v.width,1672);assert.equal(v.height,941);assert(l.payload({scrim:0,fit:"contain"}).image.startsWith("data:image/png;base64,"));assert.equal(l.payload({scrim:0}).scrim,0);l.manifest.file="../escape.png";assert.throws(()=>l.verifyIntegrity(),/无效壁纸路径/);});

const {HostController}=require("../src/domain/host-controller.cjs");
function fixture(){
 let state={themed:false},blockSnapshot=null,blockApply=null;
 const applied=[],writes=[];
 const client={
  closed:false,
  async evaluate(expression){
   if(expression.startsWith("({ready:")){
    if(blockSnapshot){const gate=blockSnapshot;blockSnapshot=null;await gate;}
    return {...state};
   }
   if(expression.startsWith("(async function installTheme")){
    const payload=JSON.parse(expression.slice(expression.lastIndexOf(")({")+2,-1));
    applied.push(payload);
    if(blockApply){const gate=blockApply;blockApply=null;await gate;}
    state={themed:true,owner:payload.owner};
    return {applied:true};
   }
   if(expression.includes("destroy()")){
    if(!expression.includes("===")||state.owner===controller.owner){writes.push("destroy");state={themed:false};}
    return null;
   }
   throw new Error("Unexpected operation");
  },
  close(){this.closed=true;}
 };
 const controller=new HostController(
  {payload:settings=>({...settings,image:"data:image/png;base64,fixture"})},
  ()=>{},
  {discover:async()=>({target:{webSocketDebuggerUrl:"ws://127.0.0.1:1/test"}}),createClient:()=>client}
 );
 return {controller,applied,writes,setState:v=>state=v,holdSnapshot:p=>blockSnapshot=p,holdApply:p=>blockApply=p};
}
const nextTask=()=>new Promise(resolve=>setImmediate(resolve));

test("latest disabled setting drains an in-flight connection before update resolves",async()=>{
 const f=fixture();let release;f.holdSnapshot(new Promise(resolve=>release=resolve));
 const first=f.controller.update({enabled:true,fit:"contain",scrim:12});
 await nextTask();
 const last=f.controller.update({enabled:false,fit:"cover",scrim:0});
 release();await Promise.all([first,last]);
 assert.equal(f.applied.length,0);
 assert.equal(f.controller.status.applied,false);
 assert.equal(f.controller.settings.scrim,0);
 await f.controller.stop();
});

test("an update during apply is flushed and caller mutations cannot change a queued setting",async()=>{
 const f=fixture();let release;f.holdApply(new Promise(resolve=>release=resolve));
 const settings={enabled:true,fit:"contain",scrim:12};
 const first=f.controller.update(settings);settings.fit="invalid-caller-mutation";
 await nextTask();
 const final=f.controller.update({enabled:true,fit:"cover",scrim:0});
 release();await Promise.all([first,final]);
 assert.equal(f.applied[0].fit,"contain");
 assert.equal(f.applied.at(-1).fit,"cover");
 assert.equal(f.applied.at(-1).scrim,0);
 await f.controller.stop();assert.equal(f.writes.length,1);
});

test("another owner's skin remains untouched and status never falsely claims it was restored",async()=>{
 const f=fixture();f.setState({themed:true,owner:"other-owner"});
 await f.controller.update({enabled:false});
 assert.match(f.controller.status.message,/另一个/);
 await f.controller.update({enabled:true,fit:"contain",scrim:12});
 assert.equal(f.controller.status.connected,true);
 assert.equal(f.controller.status.applied,false);
 assert.equal(f.applied.length,0);
 await f.controller.stop();assert.equal(f.writes.length,0);
});

test("a local peer that never upgrades to WebSocket has a bounded handshake",async t=>{
 const net=require("node:net"),{Cdp}=require("../../shared/host.cjs"),sockets=new Set();
 const server=net.createServer(socket=>{sockets.add(socket);socket.on("close",()=>sockets.delete(socket));});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 t.after(async()=>{for(const socket of sockets)socket.destroy();await new Promise(resolve=>server.close(resolve));});
 const client=new Cdp("ws://127.0.0.1:"+server.address().port+"/",{handshakeTimeout:40});
 const start=Date.now();
 await assert.rejects(client.send("Runtime.evaluate"),/handshake.*timed out/i);
 client.close();assert(Date.now()-start<3000);
});

test('wallpaper positioning and zoom survive restart and clamp invalid ranges',()=>{
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'dream-pan-')),'settings.json'),s=new DreamSkinSettings(file);
 s.update({positionX:12,positionY:73,zoom:1.4});const restored=new DreamSkinSettings(file);assert.equal(restored.get('positionX'),12);assert.equal(restored.get('positionY'),73);assert.equal(restored.get('zoom'),1.4);
 s.update({positionX:-1,positionY:999,zoom:99});assert.equal(s.get('positionX'),0);assert.equal(s.get('positionY'),100);assert.equal(s.get('zoom'),2);
 const payload=new DreamSkinThemeLoader().payload(restored.getAll());assert.equal(payload.positionX,12);assert.equal(payload.positionY,73);assert.equal(payload.zoom,1.4);
});

test('theme loader caches wallpaper hash and base64 until file metadata or manifest changes',()=>{
 const l=new DreamSkinThemeLoader();
 const origRead=fs.readFileSync;
 let pngReads=0;
 fs.readFileSync=function(p,...args){
  if(String(p).endsWith('wallpaper.png'))pngReads++;
  return origRead.call(this,p,...args);
 };
 try{
  const first=l.payload({opacity:50,scrim:10});
  const second=l.payload({opacity:80,scrim:20});
  const params=l.paramsPayload({opacity:90,scrim:5});
  l.verifyIntegrity();
  assert.equal(pngReads,1,'wallpaper.png should be read and hashed only once while unchanged');
  assert.equal(first.image,second.image);
  assert.equal(params.image,undefined);
  assert.equal(params.opacity,0.9);
 }finally{fs.readFileSync=origRead;}
});

test('host controller uses lightweight paramsPayload without re-sending image after initial mount',async()=>{
 let state={themed:false};
 const payloads=[];
 const client={
  closed:false,
  async evaluate(expression){
   if(expression.startsWith('({ready:'))return {...state};
   if(expression.startsWith('(async function installTheme')){
    const p=JSON.parse(expression.slice(expression.lastIndexOf(')({')+2,-1));
    payloads.push(p);
    state={themed:true,owner:p.owner};
    return {applied:true};
   }
   if(expression.includes('destroy()')){state={themed:false};return null;}
   throw new Error('Unexpected operation');
  },
  close(){this.closed=true;}
 };
 const loader=new DreamSkinThemeLoader();
 const controller=new HostController(loader,()=>{},{discover:async()=>({target:{webSocketDebuggerUrl:'ws://127.0.0.1:1/test'}}),createClient:()=>client});
 await controller.update({enabled:true,opacity:50,scrim:12,fit:'adaptive',positionX:50,positionY:50,zoom:1,outputMode:'transparent'});
 await controller.update({enabled:true,opacity:80,scrim:20,fit:'adaptive',positionX:40,positionY:60,zoom:1.2,outputMode:'glass'});
 assert.equal(payloads.length,2);
 assert.ok(payloads[0].image&&payloads[0].image.startsWith('data:image/png;base64,'));
 assert.equal(payloads[1].image,undefined,'subsequent updates should omit full base64 image');
 assert.equal(payloads[1].opacity,0.8);
 assert.equal(payloads[1].outputMode,'glass');
 await controller.stop();
});

const SAMPLE_PNG=Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63f8cfc000000301010018dd8d2b0000000049454e44ae426082','hex');
const SAMPLE_JPG=Buffer.from('ffd8ffe000104a46494600010101004800480000ffd9','hex');
const SAMPLE_WEBP=Buffer.from('5249464612000000574542505650382006000000000000000000','hex');

test('custom wallpaper settings sanitize, import files/folders with magic-byte validation, and fall back safely when files disappear',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dream-wall-'));
 const dir=path.join(tmp,'pics');fs.mkdirSync(dir);
 const png=path.join(dir,'one.png'),jpg=path.join(dir,'two.jpg'),webp=path.join(dir,'three.webp');
 const fake=path.join(dir,'fake.png'),txt=path.join(dir,'notes.txt');
 fs.writeFileSync(png,SAMPLE_PNG);
 fs.writeFileSync(jpg,SAMPLE_JPG);
 fs.writeFileSync(webp,SAMPLE_WEBP);
 fs.writeFileSync(fake,'not actually a png');
 fs.writeFileSync(txt,'plain text');

 const settingsFile=path.join(tmp,'settings.json');
 const s=new DreamSkinSettings(settingsFile);
 assert.equal(s.get('activeWallpaper'),'builtin');
 assert.equal(s.get('rotationEnabled'),false);
 assert.equal(s.get('rotationIntervalMinutes'),15);

 const l=new DreamSkinThemeLoader();
 // Support quoted folder path (Windows "Copy as path")
 const imported=l.resolveInputPaths(`"${dir}"`);
 assert.deepEqual(imported.added,[png,webp,jpg].sort());
 assert.ok(imported.skipped.some(item=>item.path===fake));

 s.update({customWallpapers:imported.added,activeWallpaper:jpg,rotationEnabled:true,rotationIntervalMinutes:999,rotationOrder:'random'});
 assert.equal(s.get('rotationIntervalMinutes'),240);
 assert.equal(s.get('rotationOrder'),'random');
 const firstPayload=l.payload(s.getAll());
 assert.ok(firstPayload.image.startsWith('data:image/jpeg;base64,'));

 // Delete currently active image -> loader must skip gracefully instead of crashing
 fs.unlinkSync(jpg);
 const fallbackPayload=l.payload(s.getAll());
 assert.ok(fallbackPayload.image.startsWith('data:image/'));
 assert.notEqual(fallbackPayload.image,firstPayload.image);
});

test('host controller carousel rotation pushes full image only when active wallpaper changes and keeps paramsPayload lightweight otherwise',async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dream-rotate-'));
 const imgA=path.join(tmp,'a.png'),imgB=path.join(tmp,'b.jpg');
 fs.writeFileSync(imgA,SAMPLE_PNG);fs.writeFileSync(imgB,SAMPLE_JPG);
 let state={themed:false};const payloads=[];const rotated=[];
 const client={
  closed:false,
  async evaluate(expression){
   if(expression.startsWith('({ready:'))return {...state};
   if(expression.startsWith('(async function installTheme')){
    const p=JSON.parse(expression.slice(expression.lastIndexOf(')({')+2,-1));
    payloads.push(p);state={themed:true,owner:p.owner};return {applied:true};
   }
   if(expression.includes('destroy()')){state={themed:false};return null;}
   throw new Error('Unexpected');
  },
  close(){this.closed=true;}
 };
 const l=new DreamSkinThemeLoader();
 const controller=new HostController(
  l,
  ()=>{},
  {
   discover:async()=>({target:{webSocketDebuggerUrl:'ws://127.0.0.1:1/test'}}),
   createClient:()=>client,
   onRotate:next=>rotated.push(next)
  }
 );
 await controller.update({enabled:true,customWallpapers:[imgA,imgB],activeWallpaper:imgA,includeBuiltinInRotation:false,rotationEnabled:true,rotationIntervalMinutes:10,opacity:60});
 await controller.update({enabled:true,customWallpapers:[imgA,imgB],activeWallpaper:imgA,includeBuiltinInRotation:false,rotationEnabled:true,rotationIntervalMinutes:10,opacity:80});
 await controller.rotateOnce();
 await controller.tick();
 assert.equal(payloads.length,3);
 assert.ok(payloads[0].image.startsWith('data:image/png;base64,'));
 assert.equal(payloads[1].image,undefined,'same wallpaper parameter change must omit image');
 assert.ok(payloads[2].image&&payloads[2].image.startsWith('data:image/jpeg;base64,'),'rotation to next wallpaper must include new image');
 assert.deepEqual(rotated,[imgB]);
 await controller.stop();
});

test('installTheme recalculates natural dimensions on wallpaper swap and revokes previous blob URLs',async()=>{
 const {installTheme}=require('../src/host/theme.cjs');
 const revoked=[],created=[];
 function makeEl(tag){
  const attrs=new Map(),children=[];
  const styleProps={};
  return {
   tagName:tag.toUpperCase(),id:'',style:{
    setProperty:(k,v)=>{styleProps[k]=v;},getPropertyValue:k=>styleProps[k]||'',getPropertyPriority:()=>'',removeProperty:k=>{delete styleProps[k];}
   },
   isConnected:true,children,parentElement:null,
   classList:{add(){},remove(){},contains:()=>false},
   setAttribute(k,v){attrs.set(k,String(v));if(k==='id')this.id=String(v);},
   hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k),
   matches:()=>false,closest:()=>null,contains:()=>true,
   querySelector:()=>null,querySelectorAll:()=>[],
   getBoundingClientRect:()=>({left:0,top:0,width:1000,height:800}),
   append(...nodes){for(const n of nodes){n.parentElement=this;children.push(n);}},
   prepend(...nodes){for(const n of nodes){n.parentElement=this;children.unshift(n);}},
   remove(){this.isConnected=false;}
  };
 }
 const root=makeEl('div');root.id='root';
 const body=makeEl('body');body.append(root);
 const head=makeEl('head');
 const docEl=makeEl('html');
 const win={navigator:{userAgent:'Antigravity/1.0'}};
 win.window=win;win.document={
  body,head,documentElement:docEl,
  createElement:tag=>makeEl(tag),
  querySelector:sel=>sel==='#root'?root:null,
  querySelectorAll:()=>[]
 };
 let seq=0;
 class FakeImage{
  async decode(){
   if(this.src.includes('seq=1')){this.naturalWidth=1600;this.naturalHeight=900;}
   else{this.naturalWidth=900;this.naturalHeight=1800;}
  }
 }
 const sandbox={
  window:win,navigator:win.navigator,document:win.document,innerHeight:800,innerWidth:1000,
  Image:FakeImage,Blob:class{constructor(parts){this.parts=parts;}},
  atob:s=>Buffer.from(s,'base64').toString('binary'),
  URL:{createObjectURL:()=>{const u='blob:test/'+(++seq)+'?seq='+seq;created.push(u);return u;},revokeObjectURL:u=>revoked.push(u)},
  MutationObserver:class{observe(){}disconnect(){}},
  ResizeObserver:class{observe(){}disconnect(){}},
  getComputedStyle:()=>({backgroundColor:'rgb(255, 255, 255)',backgroundImage:'none'}),
  setTimeout,clearTimeout
 };
 const fn=vm.runInNewContext('('+installTheme.toString()+')',sandbox);
 await fn({owner:'o1',fit:'contain',zoom:1,positionX:50,positionY:50,opacity:0.5,scrim:0.1,outputMode:'transparent',image:'data:image/png;base64,'+SAMPLE_PNG.toString('base64')});
 const firstSize=body.children.find(c=>c.id==='agy-dream-wallpaper-v2').style.backgroundSize;
 assert.equal(firstSize,'1000px 563px');
 await fn({owner:'o1',fit:'contain',zoom:1,positionX:50,positionY:50,opacity:0.5,scrim:0.1,outputMode:'transparent',image:'data:image/jpeg;base64,'+SAMPLE_JPG.toString('base64')});
 const secondSize=body.children.find(c=>c.id==='agy-dream-wallpaper-v2').style.backgroundSize;
 assert.equal(secondSize,'400px 800px','swapped portrait image must recalculate dimensions');
 assert.equal(revoked.length,1);assert.equal(revoked[0],created[0]);
 win.__agyDreamSkinV2.destroy();
 assert.equal(revoked.length,2);assert.equal(revoked[1],created[1]);
});

const SAMPLE_GIF=Buffer.from('47494638396101000100800000ffffff0000002c00000000010001000002024401003b','hex');
const SAMPLE_AVIF=Buffer.from('0000001c667479706176696600000000617669666d6966316d696166','hex');
const SAMPLE_MP4=Buffer.from('00000018667479706d703432000000006d70343269736f6d000000086d646174','hex');
const SAMPLE_WEBM=Buffer.from('1a45dfa39f4286810142f7810142f2810442f381084282847765626d','hex');

test('theme loader validates GIF/AVIF/MP4/WebM magic bytes and streams videos via LoopbackMediaServer Range 206',async t=>{
 const {LoopbackMediaServer}=require('../src/domain/media-server.cjs');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dream-media-'));
 const gif=path.join(tmp,'anim.gif'),avif=path.join(tmp,'still.avif'),mp4=path.join(tmp,'loop.mp4'),webm=path.join(tmp,'clip.webm'),badVid=path.join(tmp,'fake.mp4');
 fs.writeFileSync(gif,SAMPLE_GIF);fs.writeFileSync(avif,SAMPLE_AVIF);
 fs.writeFileSync(mp4,Buffer.concat([SAMPLE_MP4,Buffer.alloc(128,0x41)]));
 fs.writeFileSync(webm,SAMPLE_WEBM);
 fs.writeFileSync(badVid,SAMPLE_PNG); // PNG disguised as MP4 must be rejected

 const l=new DreamSkinThemeLoader();
 const imported=l.resolveInputPaths([gif,avif,mp4,webm,badVid]);
 assert.deepEqual(imported.added,[gif,avif,mp4,webm]);
 assert.ok(imported.skipped.some(item=>item.path===badVid));

 const srv=new LoopbackMediaServer();
 await srv.start();
 t.after(()=>srv.close());

 const payload=l.payload({enabled:true,customWallpapers:imported.added,activeWallpaper:mp4,includeBuiltinInRotation:false,rotationEnabled:true,carouselVideoAdvance:'ended'},{mediaServer:srv});
 assert.equal(payload.mediaType,'video');
 assert.equal(payload.videoLoop,false,'mixed carousel ended mode must disable infinite video loop');
 assert.ok(payload.mediaUrl&&payload.mediaUrl.startsWith(`http://127.0.0.1:${srv.port}/media/`));

 // Wrong token -> 403
 const badRes=await fetch(`http://127.0.0.1:${srv.port}/media/wrongtoken/abc`);
 assert.equal(badRes.status,403);

 // Valid Range request -> 206 Partial Content
 const rangeRes=await fetch(payload.mediaUrl,{headers:{Range:'bytes=0-15'}});
 assert.equal(rangeRes.status,206);
 assert.equal(rangeRes.headers.get('content-type'),'video/mp4');
 const chunk=Buffer.from(await rangeRes.arrayBuffer());
 assert.equal(chunk.length,16);
 assert.deepEqual(chunk,SAMPLE_MP4.subarray(0,16));
});

test('host controller advances mixed image+video carousel when host reports videoEndedSeq increment',async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dream-vid-rot-'));
 const mp4=path.join(tmp,'clip.mp4'),gif=path.join(tmp,'cat.gif');
 fs.writeFileSync(mp4,SAMPLE_MP4);fs.writeFileSync(gif,SAMPLE_GIF);
 let state={themed:false,videoEndedSeq:0};const rotated=[];
 const client={
  closed:false,
  async evaluate(expression){
   if(expression.startsWith('({ready:'))return {...state};
   if(expression.startsWith('(async function installTheme')){
    const p=JSON.parse(expression.slice(expression.lastIndexOf(')({')+2,-1));
    state={...state,themed:true,owner:p.owner};return {applied:true};
   }
   if(expression.includes('destroy()')){state={themed:false,videoEndedSeq:0};return null;}
   return null;
  },
  close(){this.closed=true;}
 };
 const l=new DreamSkinThemeLoader();
 const c=new HostController(l,()=>{},{discover:async()=>({target:{webSocketDebuggerUrl:'ws://127.0.0.1:1/test'}}),createClient:()=>client,onRotate:n=>rotated.push(n)});
 await c.update({enabled:true,customWallpapers:[mp4,gif],activeWallpaper:mp4,includeBuiltinInRotation:false,rotationEnabled:true,carouselVideoAdvance:'ended'});
 assert.equal(c.rotationTimer,null,'timer must pause while waiting for active video to end');
 state.videoEndedSeq=1;
 await c.tick();
 assert.deepEqual(rotated,[gif]);
 assert.notEqual(c.rotationTimer,null,'timer must resume after advancing to GIF image');
 await c.stop();
});

test('installTheme dynamically follows dark/light theme toggles, applies dual palettes, replaces welcome greetings cleanly, and pauses videos when hidden',async()=>{
 const {installTheme}=require('../src/host/theme.cjs');
 const {UI_PRESETS}=require('../src/domain/settings.cjs');
 const docListeners=new Map(),observers=[];
 function makeEl(tag){
  const attrs=new Map(),children=[],cls=new Set(),listeners=new Map();
  const styleProps={};
  const el={
   tagName:tag.toUpperCase(),id:'',textContent:'',src:'',autoplay:false,playsInline:false,muted:true,loop:true,volume:1,
   videoWidth:1920,videoHeight:1080,paused:false,
   pause(){this.paused=true;},play(){this.paused=false;return Promise.resolve();},load(){},
   style:{
    setProperty:(k,v)=>{styleProps[k]=v;},getPropertyValue:k=>styleProps[k]||'',getPropertyPriority:()=>'',removeProperty:k=>{delete styleProps[k];}
   },
   isConnected:true,children,parentElement:null,
   classList:{add:c=>cls.add(c),remove:c=>cls.delete(c),contains:c=>cls.has(c)},
   setAttribute(k,v){attrs.set(k,String(v));if(k==='id')this.id=String(v);},
   getAttribute:k=>attrs.get(k)??null,
   hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k),
   addEventListener(ev,fn){if(!listeners.has(ev))listeners.set(ev,[]);listeners.get(ev).push(fn);},
   dispatch(ev){for(const fn of listeners.get(ev)||[])fn();},
   matches:()=>false,closest:()=>null,contains:node=>node===el||children.some(c=>c===node||c.contains(node)),
   querySelector:sel=>sel==='#root'?root:null,
   querySelectorAll(sel){
    const res=[];
    const walk=n=>{for(const c of n.children){
     if(sel==='h1,h2,h3,p,div,span'&&['H1','H2','H3','P','DIV','SPAN'].includes(c.tagName))res.push(c);
     else if(sel==='[data-agy-dream-card]'&&c.hasAttribute('data-agy-dream-card'))res.push(c);
     else if(sel==='[data-agy-dream-chrome]'&&c.hasAttribute('data-agy-dream-chrome'))res.push(c);
     walk(c);
    }};
    walk(el);return res;
   },
   getBoundingClientRect:()=>({left:0,top:0,width:1200,height:800}),
   append(...nodes){for(const n of nodes){n.parentElement=this;children.push(n);}},
   prepend(...nodes){for(const n of nodes){n.parentElement=this;children.unshift(n);}},
   remove(){this.isConnected=false;if(this.parentElement){const idx=this.parentElement.children.indexOf(this);if(idx>=0)this.parentElement.children.splice(idx,1);}}
  };
  return el;
 }
 const root=makeEl('div');root.id='root';
 const heading=makeEl('h1');heading.textContent="Good to see you, hoshi. What's next?";
 root.append(heading);
 const body=makeEl('body');body.append(root);
 const head=makeEl('head');
 const docEl=makeEl('html');
 const win={navigator:{userAgent:'Antigravity/2.0'},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
 win.window=win;
 win.document={
  body,head,documentElement:docEl,hidden:false,
  createElement:tag=>makeEl(tag),
  querySelector:sel=>sel==='#root'?root:null,
  querySelectorAll:()=>[],
  addEventListener:(ev,fn)=>{if(!docListeners.has(ev))docListeners.set(ev,[]);docListeners.get(ev).push(fn);},
  removeEventListener:(ev,fn)=>{const arr=docListeners.get(ev);if(arr){const i=arr.indexOf(fn);if(i>=0)arr.splice(i,1);}}
 };
 const sandbox={
  window:win,navigator:win.navigator,document:win.document,innerHeight:800,innerWidth:1200,
  Image:class{async decode(){this.naturalWidth=1600;this.naturalHeight=900;}},
  Blob:class{constructor(parts){this.parts=parts;}},
  atob:s=>Buffer.from(s,'base64').toString('binary'),
  URL:{createObjectURL:()=>'blob:test/1',revokeObjectURL(){}},
  MutationObserver:class{constructor(cb){this.cb=cb;observers.push(this);}observe(){}disconnect(){}},
  ResizeObserver:class{observe(){}disconnect(){}},
  getComputedStyle:()=>({backgroundColor:'rgb(255, 255, 255)',backgroundImage:'none',colorScheme:'light'}),
  setTimeout,clearTimeout
 };
 const fn=vm.runInNewContext('('+installTheme.toString()+')',sandbox);
 const palettes={dark:{...UI_PRESETS['cyber-cyan'].dark},light:{...UI_PRESETS['cyber-cyan'].light}};
 await fn({
  owner:'o1',skinEnabled:true,wallpaperEnabled:true,mediaType:'video',mediaUrl:'http://127.0.0.1:9999/media/t/1',mediaKey:'vid1',
  videoMuted:true,videoVolume:0.5,videoLoop:false,videoPauseWhenHidden:true,
  uiColorCustomEnabled:true,uiPalettes:palettes,
  greetingsEnabled:true,greetingsOrder:'sequential',greetingsList:['你好 {user}！'],
  fit:'cover',zoom:1,positionX:50,positionY:50,opacity:0.6,scrim:0.1,outputMode:'transparent'
 });

 // Light mode initially
 assert.equal(win.__agyDreamSkinV2.status().dark,false);
 assert.equal(root.style.getPropertyValue('--background'),palettes.light.workspaceBg);
 // Welcome greeting replaced with extracted username
 assert.equal(heading.textContent,'你好 hoshi！');

 // Simulate Antigravity switching to Dark Mode (<html class="dark">)
 docEl.classList.add('dark');
 for(const ob of observers)ob.cb();
 assert.equal(win.__agyDreamSkinV2.status().dark,true);
 assert.equal(root.style.getPropertyValue('--background'),palettes.dark.workspaceBg);
 assert.equal(root.style.getPropertyValue('--ring'),palettes.dark.accentColor);

 // Video playback visibility pause + ended carousel signal
 const layer=body.children.find(c=>c.id==='agy-dream-wallpaper-v2');
 const vid=layer.children.find(c=>c.id==='agy-dream-video-v2');
 assert.ok(vid,'video element must be mounted');
 assert.equal(vid.paused,false);
 win.document.hidden=true;
 for(const l of docListeners.get('visibilitychange')||[])l();
 assert.equal(vid.paused,true,'video must pause when host window is hidden');
 win.document.hidden=false;
 for(const l of docListeners.get('visibilitychange')||[])l();
 assert.equal(vid.paused,false,'video must resume when host window becomes visible');
 vid.dispatch('ended');
 assert.equal(win.__agyDreamSkinV2.status().videoEndedSeq,1);

 // Disabling greetings restores exact original greeting text
 await win.__agyDreamSkinV2.update({greetingsEnabled:false});
 assert.equal(heading.textContent,"Good to see you, hoshi. What's next?");

 // Destroy restores all root inline styles cleanly
 win.__agyDreamSkinV2.destroy();
 assert.equal(root.style.getPropertyValue('--background'),'');
});
