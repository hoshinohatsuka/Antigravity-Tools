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

test('all 17 UI theme presets (including sakura-snow-cream & mint-milk-cat) expose exact swatches, valid dark/light palettes, and persist cleanly',()=>{
 const {DreamSkinSettings,UI_PRESETS}=require('../src/domain/settings.cjs');
 const expected=[
  ['rose','玫瑰','#9f6172'],
  ['amber','琥珀','#f0a050'],
  ['light-blue','浅蓝色','#87ceeb'],
  ['peach','桃色','#ffcba4'],
  ['khaki','卡其色','#c3b091'],
  ['caramel','焦糖色','#c68e17'],
  ['coffee','咖啡色','#4e312d'],
  ['grass-green','草绿色','#7cfc00'],
  ['aquamarine','蓝晶色','#7fffd4'],
  ['sky-blue','天蓝色','#a0d8ef'],
  ['lavender','薰衣草色','#b57edc'],
  ['sakura-snow-cream','樱雪奶霜','#f9c6d8'],
  ['mint-milk-cat','薄荷奶猫','#98e6cc'],
  ['clear-sky-glaze','晴空琉璃','#7dd3fc'],
  ['sunset-peach-mist','晚霞桃雾','#fda4af'],
  ['starlight-gold','星月流金','#fbbf24'],
 ];
 assert.equal(Object.keys(UI_PRESETS).length,20);
 for(const [id,label,swatch] of expected){
  const preset=UI_PRESETS[id];
  assert.ok(preset,`preset ${id} must exist`);
  assert.equal(preset.label,label);
  assert.equal(typeof preset.subtitle,'string');
  assert.ok(preset.subtitle.trim().length>0,`preset ${id} must define subtitle`);
  assert.equal(preset.swatch.toLowerCase(),swatch);
  for(const mode of ['dark','light']){
   const pal=preset[mode];
   assert.match(pal.sidebarBg,/^#[0-9a-f]{6}$/i);
   assert.match(pal.workspaceBg,/^#[0-9a-f]{6}$/i);
   assert.equal(pal.workspaceVeilAlpha,0);
   assert.match(pal.composerBg,/^#[0-9a-f]{6}$/i);
   assert.match(pal.readingBg,/^#[0-9a-f]{6}$/i);
   assert.match(pal.accentColor,/^#[0-9a-f]{6}$/i);
   assert.match(pal.textColor,/^#[0-9a-f]{6}$/i);
  }
 }
 const {WALLPAPER_ATMOSPHERE_IDS}=require('../src/domain/settings.cjs');
 assert.deepEqual(WALLPAPER_ATMOSPHERE_IDS,['off','starlight','sakura','snow','mint']);
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'dream-presets-')),'settings.json');
 const s=new DreamSkinSettings(file);
 s.update({
  uiColorCustomEnabled:true,
  uiPreset:'clear-sky-glaze',
  uiPalettes:{dark:{...UI_PRESETS['clear-sky-glaze'].dark,workspaceVeilAlpha:88},light:UI_PRESETS['clear-sky-glaze'].light},
  wallpaperAtmosphere:'sakura',
  welcomeCardsEnabled:true,
 });
 const reloaded=new DreamSkinSettings(file);
 assert.equal(reloaded.get('uiPreset'),'clear-sky-glaze');
 assert.equal(reloaded.get('uiPalettes').dark.accentColor,'#7dd3fc');
 assert.equal(reloaded.get('uiPalettes').dark.workspaceVeilAlpha,60);
 assert.equal(reloaded.get('wallpaperAtmosphere'),'sakura');
 assert.equal(reloaded.get('welcomeCardsEnabled'),true);
});

test('bundled OFL font catalog validates headers, rejects fake fonts, sanitizes CSS names, and HostController pushes chunked font safely',async()=>{
 const {listFontPresets,inspectFontFile,sanitizeFontName,resolveFontConfig}=require('../src/domain/font-catalog.cjs');
 const {installTheme}=require('../src/host/theme.cjs');
 const presets=listFontPresets();
 assert.equal(presets.length,10);
 const bundled=presets.filter(p=>p.bundledFile);
 assert.equal(bundled.length,4);
 for(const item of bundled){
  assert.equal(item.available,true,`bundled font ${item.id} must be available`);
  const info=inspectFontFile(item.bundledPath);
  assert.equal(info.ok,true);
  assert.match(info.mime,/^font\/(ttf|woff2)$/);
 }

 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dream-font-'));
 const fakeFont=path.join(tmp,'bad.ttf');
 fs.writeFileSync(fakeFont,'not-a-real-ttf');
 assert.equal(inspectFontFile(fakeFont).ok,false);
 assert.equal(inspectFontFile(path.join(tmp,'missing.otf')).ok,false);

 assert.equal(sanitizeFontName('Comic; background: red; "Sans"'), 'Comic background red Sans');

 const s=new DreamSkinSettings(path.join(tmp,'settings.json'));
 s.update({fontEnabled:true,fontPreset:'smiley-sans',fontScale:999,fontApplyToCode:true});
 assert.equal(s.get('fontScale'),125);
 assert.equal(s.get('fontApplyToCode'),true);

 // Test fallback when custom-file is invalid
 const brokenResolved=resolveFontConfig({fontEnabled:true,fontPreset:'custom-file',fontCustomFile:fakeFont});
 assert.equal(brokenResolved.available,false);
 assert.ok(brokenResolved.fallbackWarning);
 assert.equal(brokenResolved.presetId,'lxgw-neoxihei');

 // Verify installTheme font CSS classes & FontFace loading even with skinEnabled: false
 function makeEl(tag){
  const attrs=new Map(),children=[],cls=new Set();
  const styleProps={};
  const el={
   tagName:tag.toUpperCase(),id:'',
   style:{setProperty:(k,v)=>{styleProps[k]=v;},getPropertyValue:k=>styleProps[k]||'',getPropertyPriority:()=>'',removeProperty:k=>{delete styleProps[k];}},
   isConnected:true,children,parentElement:null,
   classList:{add:c=>cls.add(c),remove:c=>cls.delete(c),contains:c=>cls.has(c)},
   setAttribute(k,v){attrs.set(k,String(v));if(k==='id')this.id=String(v);},
   getAttribute:k=>attrs.get(k)??null,hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k),
   matches:()=>false,closest:()=>null,contains:()=>true,
   querySelector:sel=>sel==='#root'?root:null,querySelectorAll:()=>[],
   getBoundingClientRect:()=>({left:0,top:0,width:1000,height:800}),
   append(...nodes){for(const n of nodes){n.parentElement=this;children.push(n);}},
   prepend(...nodes){for(const n of nodes){n.parentElement=this;children.unshift(n);}},
   remove(){this.isConnected=false;}
  };
  return el;
 }
 const root=makeEl('div');root.id='root';
 const body=makeEl('body');body.append(root);
 const head=makeEl('head');
 const docEl=makeEl('html');
 const addedFaces=[];
 class FakeFontFace{constructor(fam,buf){this.family=fam;this.buf=buf;}async load(){return this;}}
 const win={navigator:{userAgent:'Antigravity/2.0'}};win.window=win;
 win.document={body,head,documentElement:docEl,fonts:{add:f=>addedFaces.push(f),delete:f=>{const i=addedFaces.indexOf(f);if(i>=0)addedFaces.splice(i,1);}},createElement:tag=>makeEl(tag),querySelector:sel=>sel==='#root'?root:null,querySelectorAll:()=>[]};
 const sandbox={
  window:win,navigator:win.navigator,document:win.document,FontFace:FakeFontFace,innerHeight:800,innerWidth:1200,
  atob:str=>Buffer.from(str,'base64').toString('binary'),
  MutationObserver:class{observe(){}disconnect(){}},ResizeObserver:class{observe(){}disconnect(){}},
  getComputedStyle:()=>({backgroundColor:'rgb(255, 255, 255)',backgroundImage:'none',colorScheme:'dark'}),
  setTimeout,clearTimeout
 };
 const fn=vm.runInNewContext('('+installTheme.toString()+')',sandbox);
 await fn({owner:'f1',skinEnabled:false,fontEnabled:true,fontKey:'k1',fontFamilyCss:'"AGY-Smiley-Sans", sans-serif',codeFontCss:'monospace',fontScale:110,fontApplyToCode:false});
 assert.equal(docEl.classList.contains('agy-dream-active-v2'),false,'skin classes must remain inactive when only font is enabled');
 assert.equal(docEl.classList.contains('agy-font-active'),true);
 assert.equal(docEl.classList.contains('agy-font-code'),false);
 assert.equal(docEl.style.getPropertyValue('font-size'),'110%');
 assert.equal(body.style.getPropertyValue('--agy-global-font'),'"AGY-Smiley-Sans", sans-serif');

 win.__agyDreamSkinV2.beginFontChunk('k1','AGY-Smiley-Sans');
 win.__agyDreamSkinV2.pushFontChunk('k1',Buffer.from('fontbytes').toString('base64'));
 assert.equal(await win.__agyDreamSkinV2.commitFontChunk('k1'),true);
 assert.equal(addedFaces.length,1);
 assert.equal(win.__agyDreamSkinV2.status().loadedFontKey,'k1');

 await win.__agyDreamSkinV2.update({fontEnabled:false});
 assert.equal(docEl.classList.contains('agy-font-active'),false);
 assert.equal(docEl.style.getPropertyValue('font-size'),'');

 await win.__agyDreamSkinV2.update({fontEnabled:true,fontScale:105,fontApplyToCode:true});
 assert.equal(docEl.classList.contains('agy-font-code'),true);
 win.__agyDreamSkinV2.destroy();
 assert.equal(addedFaces.length,0);
 assert.equal(docEl.classList.contains('agy-font-active'),false);

 // HostController pushes chunked font once when fontEnabled is sole active feature
 let hostState={themed:false,loadedFontKey:null};
 const fontCalls=[];
 const controllerClient={
  closed:false,
  async evaluate(expression){
   if(expression.startsWith('({ready:'))return {...hostState};
   if(expression.startsWith('(async function installTheme')){
    const p=JSON.parse(expression.slice(expression.lastIndexOf(')({')+2,-1));
    hostState={...hostState,themed:true,owner:p.owner};return {applied:true,loadedFontKey:hostState.loadedFontKey};
   }
   if(expression.includes('beginFontChunk')){fontCalls.push('begin');return true;}
   if(expression.includes('pushFontChunk')){fontCalls.push('push');return true;}
   if(expression.includes('commitFontChunk')){fontCalls.push('commit');hostState.loadedFontKey='pushed';return true;}
   if(expression.includes('destroy()')){hostState={themed:false,loadedFontKey:null};return null;}
   return null;
  },
  close(){this.closed=true;}
 };
 const loader=new DreamSkinThemeLoader();
 const controller=new HostController(loader,()=>{},{discover:async()=>({target:{webSocketDebuggerUrl:'ws://127.0.0.1:1/test'}}),createClient:()=>controllerClient});
 await controller.update({enabled:false,fontEnabled:true,fontPreset:'jetbrains-mono'});
 assert.ok(fontCalls.includes('begin')&&fontCalls.includes('push')&&fontCalls.includes('commit'));
 const prevLen=fontCalls.length;
 await controller.update({enabled:false,fontEnabled:true,fontPreset:'jetbrains-mono',fontScale:115});
 assert.equal(fontCalls.length,prevLen,'unchanged bundled font must not re-stream chunks');
 await controller.stop();
});

test('i18n catalog covers all 4 languages, translates UI & portal DOM safely, skips code/prose, and restores cleanly',async()=>{
 const {buildTranslationPayload,translateText,catalogStats}=require('../src/domain/i18n-catalog.cjs');
 const {installTheme}=require('../src/host/theme.cjs');
 const stats=catalogStats();
 assert.ok(stats.baseEntries>=450,`expected >=450 entries, got ${stats.baseEntries}`);
 for(const lang of ['zh-CN','zh-TW','ja','ko']){
  const pl=buildTranslationPayload(lang,'Custom Item = 我的词条\n');
  assert.ok(pl.entryCount>=450);
  assert.equal(translateText('Settings',pl)!==null,true);
  assert.equal(translateText('Thought for 14s',pl)!==null,true);
  assert.equal(translateText('3 files changed',pl)!==null,true);
  assert.equal(translateText('5 minutes ago',pl)!==null,true);
  assert.equal(translateText("Good to see you, hoshi. What's next?",pl)!==null,true);
  assert.equal(translateText('Custom Item',pl),'我的词条');
  assert.equal(translateText('https://example.com/Settings',pl),null,'URLs must never be translated');
  assert.equal(translateText('已经有中文',pl),null,'non-ASCII text must never be translated');
 }

 // DOM tree simulation inside installTheme VM sandbox
 function makeDomNode(nodeType,tag,text=''){
  const attrs=new Map(),children=[],childNodes=[],cls=new Set();
  const styleProps={};
  const n={
   nodeType,
   tagName:nodeType===1?tag.toUpperCase():undefined,
   nodeValue:nodeType===3?text:null,
   id:'',className:'',
   _text:text,
   style:{setProperty:(k,v)=>{styleProps[k]=v;},getPropertyValue:k=>styleProps[k]||'',getPropertyPriority:()=>'',removeProperty:k=>{delete styleProps[k];}},
   isConnected:true,children,childNodes,parentElement:null,
   classList:{add:c=>cls.add(c),remove:c=>cls.delete(c),contains:c=>cls.has(c)},
   setAttribute(k,v){attrs.set(k,String(v));if(k==='id')this.id=String(v);if(k==='class')this.className=String(v);},
   getAttribute:k=>attrs.get(k)??null,hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k),
   matches(sel){
    return sel.split(',').some(part=>{
     const p=part.trim();
     if(p.startsWith('.'))return cls.has(p.slice(1))||String(this.className).split(/\s+/).includes(p.slice(1));
     if(p.startsWith('#'))return '#'+this.id===p;
     const attrMatch=p.match(/^\[([^=\]]+)(?:=['"]?([^'"\]]+)['"]?)?\]$/);
     if(attrMatch)return attrMatch[2]!==undefined?this.getAttribute(attrMatch[1])===attrMatch[2]:this.hasAttribute(attrMatch[1]);
     return this.tagName===p.toUpperCase();
    });
   },
   closest(sel){let cur=this;while(cur){if(cur.nodeType===1&&cur.matches(sel))return cur;cur=cur.parentElement;}return null;},
   contains:node=>node===n||childNodes.some(c=>c===node||(c.contains&&c.contains(node))),
   querySelector:sel=>sel==='#root'?root:null,
   querySelectorAll(sel){
    const out=[];
    const walk=cur=>{for(const c of cur.children){if(c.matches(sel))out.push(c);walk(c);}};
    walk(n);return out;
   },
   getBoundingClientRect:()=>({left:0,top:0,width:1000,height:800}),
   append(...nodes){for(const ch of nodes){ch.parentElement=this;childNodes.push(ch);if(ch.nodeType===1)children.push(ch);}},
   prepend(...nodes){for(const ch of nodes){ch.parentElement=this;childNodes.unshift(ch);if(ch.nodeType===1)children.unshift(ch);}},
   remove(){this.isConnected=false;}
  };
  Object.defineProperty(n,'textContent',{
   get(){if(this.nodeType===3)return this.nodeValue;return this.childNodes.map(c=>c.nodeType===3?c.nodeValue:c.textContent).join('');},
   set(v){if(this.nodeType===3){this.nodeValue=String(v);}else{const tn=makeDomNode(3,'',String(v));this.childNodes.length=0;this.children.length=0;this.append(tn);}}
  });
  return n;
 }

 const root=makeDomNode(1,'div');root.id='root';
 const navBtn=makeDomNode(1,'button');const navText=makeDomNode(3,'','New Conversation');navBtn.append(navText);
 const searchInput=makeDomNode(1,'input');searchInput.setAttribute('placeholder','Ask anything...');searchInput.setAttribute('aria-label','Send');
 const proseEl=makeDomNode(1,'div');proseEl.setAttribute('class','prose');
 const proseText=makeDomNode(3,'','Settings'); // plain text inside message body must stay untouched!
 const proseBtn=makeDomNode(1,'button');const proseBtnText=makeDomNode(3,'','Copy');proseBtn.append(proseBtnText);
 proseEl.append(proseText,proseBtn);
 const codeEl=makeDomNode(1,'pre');const codeText=makeDomNode(3,'','Settings');codeEl.append(codeText);
 const headingEl=makeDomNode(1,'h1');headingEl.textContent="Good to see you, hoshi. What's next?";
 root.append(navBtn,searchInput,proseEl,codeEl,headingEl);

 // Sibling React portal dialog outside #root under document.body
 const portalDialog=makeDomNode(1,'div');portalDialog.setAttribute('role','dialog');
 const portalText=makeDomNode(3,'','Save Changes');portalDialog.append(portalText);

 const body=makeDomNode(1,'body');body.append(root,portalDialog);
 const head=makeDomNode(1,'head');
 const docEl=makeDomNode(1,'html');
 const win={navigator:{userAgent:'Antigravity/2.0'}};win.window=win;
 win.document={body,head,documentElement:docEl,createElement:t=>makeDomNode(1,t),querySelector:s=>s==='#root'?root:null,querySelectorAll:()=>[]};
 const sandbox={
  window:win,navigator:win.navigator,document:win.document,innerHeight:800,innerWidth:1200,
  MutationObserver:class{observe(){}disconnect(){}takeRecords(){return [];}},
  ResizeObserver:class{observe(){}disconnect(){}},
  getComputedStyle:()=>({backgroundColor:'rgb(255, 255, 255)',backgroundImage:'none',colorScheme:'dark'}),
  setTimeout,clearTimeout
 };
 const fn=vm.runInNewContext('('+installTheme.toString()+')',sandbox);
 const zhPayload=buildTranslationPayload('zh-CN');
 await fn({
  owner:'t1',skinEnabled:false,greetingsEnabled:true,greetingsList:['自定义问候 {user}'],
  translationEnabled:true,translationLang:'zh-CN',translationTranslateAttrs:true,translationKey:'zh1',
  translationDict:zhPayload.dict,translationPatterns:zhPayload.patterns
 });

 assert.equal(navText.nodeValue,'新建对话');
 assert.equal(searchInput.getAttribute('placeholder'),'尽管提问…');
 assert.equal(searchInput.getAttribute('aria-label'),'发送');
 assert.equal(portalText.nodeValue,'保存更改','portal dialogs under body must also translate');
 assert.equal(proseText.nodeValue,'Settings','plain text inside conversation prose must stay protected');
 assert.equal(proseBtnText.nodeValue,'复制','buttons inside conversation prose must translate');
 assert.equal(codeText.nodeValue,'Settings','code blocks must never be translated');
 assert.equal(headingEl.textContent,'自定义问候 hoshi','custom greeting takes precedence over translation');

 // React dynamically updates button text from "New Conversation" -> "Idle" -> "Completed"
 navText.nodeValue='Completed';
 await win.__agyDreamSkinV2.update({translationLang:'ja',translationKey:'ja1',translationDict:buildTranslationPayload('ja').dict,translationPatterns:buildTranslationPayload('ja').patterns});
 assert.equal(navText.nodeValue,'完了');
 assert.equal(portalText.nodeValue,'変更を保存');

 // Turning off custom greetings lets translator translate the restored native greeting into Japanese!
 await win.__agyDreamSkinV2.update({greetingsEnabled:false});
 assert.equal(headingEl.textContent,'お会いできて嬉しいです、hoshi。次は何かお手伝いできますか？');

 // Live switch to Korean & Traditional Chinese
 await win.__agyDreamSkinV2.update({translationLang:'ko',translationKey:'ko1',translationDict:buildTranslationPayload('ko').dict,translationPatterns:buildTranslationPayload('ko').patterns});
 assert.equal(portalText.nodeValue,'변경 사항 저장');
 await win.__agyDreamSkinV2.update({translationLang:'zh-TW',translationKey:'tw1',translationDict:buildTranslationPayload('zh-TW').dict,translationPatterns:buildTranslationPayload('zh-TW').patterns});
 assert.equal(portalText.nodeValue,'儲存變更');

 // Turn off translation -> full restoration
 await win.__agyDreamSkinV2.update({translationEnabled:false,translationLang:'off'});
 assert.equal(navText.nodeValue,'Completed');
 assert.equal(portalText.nodeValue,'Save Changes');
 assert.equal(searchInput.getAttribute('placeholder'),'Ask anything...');
 assert.equal(headingEl.textContent,"Good to see you, hoshi. What's next?");

 win.__agyDreamSkinV2.destroy();

 // HostController activates when only translation is enabled and caches appliedTranslationKey
 let hcState={themed:false};const hcPayloads=[];
 const hcClient={
  closed:false,
  async evaluate(expression){
   if(expression.startsWith('({ready:'))return {...hcState};
   if(expression.startsWith('(async function installTheme')){
    const p=JSON.parse(expression.slice(expression.lastIndexOf(')({')+2,-1));
    hcPayloads.push(p);hcState={themed:true,owner:p.owner};return {applied:true};
   }
   if(expression.includes('destroy()')){hcState={themed:false};return null;}
   return null;
  },
  close(){this.closed=true;}
 };
 const tController=new HostController(new DreamSkinThemeLoader(),()=>{},{discover:async()=>({target:{webSocketDebuggerUrl:'ws://127.0.0.1:1/test'}}),createClient:()=>hcClient});
 await tController.update({enabled:false,translationEnabled:true,translationLang:'ja'});
 await tController.update({enabled:false,translationEnabled:true,translationLang:'ja',translationTranslateAttrs:false});
 assert.equal(hcPayloads.length,2);
 assert.ok(hcPayloads[0].translationDict&&hcPayloads[0].translationDict['settings'],'first translation apply must include dictionary');
 assert.equal(hcPayloads[1].translationDict,undefined,'unchanged translationKey must omit dictionary payload');
 await tController.stop();
});

test('bettergravity parity: zero :has(), 23+1 !important tokens restore, css theme mount, willow polish, clean-room timeline/composer UI, and CDP reverse binding',async()=>{
 const {installTheme}=require('../src/host/theme.cjs');
 const {DreamSkinThemeLoader}=require('../src/domain/theme-loader.cjs');
 const {HostController}=require('../src/domain/host-controller.cjs');

 function makeDomNode(nodeType,tag,text=''){
  const attrs=new Map(),children=[],childNodes=[],cls=new Set();
  const styleProps={},stylePrios={};
  const dispatched=[];
  const n={
   nodeType,
   tagName:nodeType===1?tag.toUpperCase():undefined,
   nodeValue:nodeType===3?text:null,
   id:'',className:'',
   value:'',
   _scrolled:false,
   _dispatched:dispatched,
   style:{
    setProperty(k,v,p=''){styleProps[k]=String(v);stylePrios[k]=p?String(p):'';},
    getPropertyValue:k=>styleProps[k]||'',
    getPropertyPriority:k=>stylePrios[k]||'',
    removeProperty(k){delete styleProps[k];delete stylePrios[k];},
   },
   isConnected:true,children,childNodes,parentElement:null,
   classList:{
    add:c=>cls.add(c),
    remove:c=>cls.delete(c),
    contains:c=>cls.has(c),
    toggle:(c,force)=>{if(force===undefined){if(cls.has(c)){cls.delete(c);return false;}cls.add(c);return true;}if(force){cls.add(c);return true;}cls.delete(c);return false;}
   },
   setAttribute(k,v){attrs.set(k,String(v));if(k==='id')this.id=String(v);if(k==='class'){this.className=String(v);cls.clear();for(const c of String(v).split(/\s+/).filter(Boolean))cls.add(c);}},
   getAttribute:k=>attrs.get(k)??null,
   hasAttribute:k=>attrs.has(k),
   removeAttribute(k){attrs.delete(k);if(k==='id')this.id='';if(k==='class'){this.className='';cls.clear();}},
   matches(sel){
    return String(sel).split(',').some(part=>{
     const p=part.trim();
     if(!p)return false;
     if(p.startsWith('#'))return '#'+this.id===p;
     if(p.startsWith('.')){
      const need=p.slice(1).split('.').filter(Boolean);
      return need.every(c=>cls.has(c)||String(this.className).split(/\s+/).includes(c));
     }
     const subMatch=p.match(/^\[([^=\]]+)\*=([^\]]+)\]$/);
     if(subMatch){
      const val=this.getAttribute(subMatch[1]);
      return val!==null&&val.includes(subMatch[2].replace(/^['"]|['"]$/g,''));
     }
     const eqMatch=p.match(/^\[([^=\]]+)(?:=['"]?([^'"\]]+)['"]?)?\]$/);
     if(eqMatch)return eqMatch[2]!==undefined?this.getAttribute(eqMatch[1])===eqMatch[2]:this.hasAttribute(eqMatch[1]);
     return this.tagName===p.toUpperCase();
    });
   },
   closest(sel){let cur=this;while(cur){if(cur.nodeType===1&&cur.matches(sel))return cur;cur=cur.parentElement;}return null;},
   contains:node=>node===n||childNodes.some(c=>c===node||(c.contains&&c.contains(node))),
   querySelector(sel){
    const found=this.querySelectorAll(sel);
    return found[0]||null;
   },
   querySelectorAll(sel){
    const out=[];
    const walk=cur=>{for(const c of cur.children){if(c.matches(sel))out.push(c);walk(c);}};
    walk(n);
    return out;
   },
   getBoundingClientRect:()=>({left:0,top:0,width:1000,height:800}),
   focus(){},
   scrollIntoView(){this._scrolled=true;},
   dispatchEvent(ev){dispatched.push(ev);return true;},
   append(...nodes){
    for(const ch of nodes){
     if(ch.parentElement){
      const pi=ch.parentElement.children.indexOf(ch);if(pi>=0)ch.parentElement.children.splice(pi,1);
      const pni=ch.parentElement.childNodes.indexOf(ch);if(pni>=0)ch.parentElement.childNodes.splice(pni,1);
     }
     ch.parentElement=this;ch.isConnected=true;
     childNodes.push(ch);if(ch.nodeType===1)children.push(ch);
    }
   },
   prepend(...nodes){
    for(let i=nodes.length-1;i>=0;i--){
     const ch=nodes[i];
     if(ch.parentElement){
      const pi=ch.parentElement.children.indexOf(ch);if(pi>=0)ch.parentElement.children.splice(pi,1);
      const pni=ch.parentElement.childNodes.indexOf(ch);if(pni>=0)ch.parentElement.childNodes.splice(pni,1);
     }
     ch.parentElement=this;ch.isConnected=true;
     childNodes.unshift(ch);if(ch.nodeType===1)children.unshift(ch);
    }
   },
   replaceChildren(...nodes){
    for(const ch of [...children])ch.isConnected=false;
    children.length=0;childNodes.length=0;
    this.append(...nodes);
   },
   remove(){
    this.isConnected=false;
    if(this.parentElement){
     const i=this.parentElement.children.indexOf(this);if(i>=0)this.parentElement.children.splice(i,1);
     const j=this.parentElement.childNodes.indexOf(this);if(j>=0)this.parentElement.childNodes.splice(j,1);
    }
   },
  };
  Object.defineProperty(n,'textContent',{
   get(){if(this.nodeType===3)return this.nodeValue;return this.childNodes.map(c=>c.nodeType===3?c.nodeValue:c.textContent).join('');},
   set(v){if(this.nodeType===3){this.nodeValue=String(v);}else{const tn=makeDomNode(3,'',String(v));this.childNodes.length=0;this.children.length=0;this.append(tn);}}
  });
  return n;
 }

 const docEl=makeDomNode(1,'html');
 docEl.style.setProperty('--background','#000000','important');
 const head=makeDomNode(1,'head');
 const body=makeDomNode(1,'body');
 docEl.append(head,body);

 const root=makeDomNode(1,'div');root.id='root';
 const sheet=makeDomNode(1,'div');sheet.setAttribute('class','agy-sheet');
 const bleedWrap=makeDomNode(1,'div');
 const bleedChild=makeDomNode(1,'div');bleedChild.setAttribute('class','md-sticky-message-bleed');
 bleedWrap.append(bleedChild);
 const uTurn=makeDomNode(1,'div');uTurn.setAttribute('data-message-author-role','user');uTurn.textContent='Explain timeline';
 const aTurn=makeDomNode(1,'div');aTurn.setAttribute('data-message-author-role','assistant');aTurn.textContent='Here is the clean-room rail';
 const composerBox=makeDomNode(1,'div');composerBox.setAttribute('data-testid','agent-input-box');
 composerBox.getBoundingClientRect=()=>({left:200,top:700,width:600,height:60});
 const composerTextarea=makeDomNode(1,'textarea');
 composerBox.append(composerTextarea);
 sheet.append(bleedWrap,uTurn,aTurn,composerBox);
 root.append(sheet);
 body.append(root);

 const findById=(node,id)=>{
  if(node.id===id)return node;
  for(const ch of node.children){const hit=findById(ch,id);if(hit)return hit;}
  return null;
 };
 const sentActions=[];
 const win={
  navigator:{userAgent:'Antigravity/2.0'},
  __agyToolsSend:(raw)=>sentActions.push(JSON.parse(raw)),
 };
 win.window=win;
 win.document={
  body,head,documentElement:docEl,
  createElement:t=>makeDomNode(1,t),
  getElementById:id=>findById(docEl,id),
  querySelector:sel=>docEl.querySelector(sel),
  querySelectorAll:sel=>docEl.querySelectorAll(sel),
 };
 const sandbox={
  window:win,navigator:win.navigator,document:win.document,innerHeight:800,innerWidth:1200,
  Event:class Event{constructor(type,init){this.type=type;this.bubbles=Boolean(init?.bubbles);}},
  MutationObserver:class{observe(){}disconnect(){}takeRecords(){return [];}},
  ResizeObserver:class{observe(){}disconnect(){}},
  getComputedStyle:()=>({backgroundColor:'rgb(20, 20, 30)',backgroundImage:'none',colorScheme:'dark'}),
  setTimeout,clearTimeout,
 };

 const fn=vm.runInNewContext('('+installTheme.toString()+')',sandbox);
 const customPal={
  sidebarBg:'#101420',sidebarAlpha:95,workspaceBg:'#0b0e18',
  composerBg:'#161b2e',composerAlpha:80,readingBg:'#121628',readingAlpha:84,
  accentColor:'#9f6172',textColorEnabled:true,textColor:'#f0f0f5',
 };
 await fn({
  owner:'bg-parity',
  skinEnabled:true,
  wallpaperEnabled:false,
  uiColorCustomEnabled:true,
  uiPalettes:{dark:customPal,light:customPal},
  compiledCssThemes:':root { --custom-bg: #123456; }',
  cssThemesKey:'k1',
  willowMaxWidthEnabled:true,
  willowMaxWidthPx:1040,
  willowTopAccentLine:true,
  willowSlimScrollbar:true,
  timelineRailEnabled:true,
  composerQuickBtnEnabled:true,
  promptCards:[{id:'p1',title:'压缩',category:'效率',content:'/compact 保留要点'}],
 });

 // 1. Zero :has() & bleed-wrap marking
 const baseStyle=win.document.getElementById('agy-dream-style-v2');
 assert.ok(baseStyle,'base style must mount');
 assert.equal(baseStyle.textContent.includes(':has('),false,'base style must contain zero :has() selectors');
 assert.equal(bleedWrap.hasAttribute('data-agy-bleed-wrap'),true,'bleed parent must receive data-agy-bleed-wrap');

 // 2. Portable CSS theme mount
 const customStyle=win.document.getElementById('agy-custom-themes-v2');
 assert.ok(customStyle&&customStyle.textContent.includes('--custom-bg: #123456'),'portable CSS theme must mount');

 // 3. All 23 native tokens + --max-conversation-width applied with !important on <html>
 const expectedNativeKeys=[
  '--background','--foreground','--primary','--primary-foreground','--secondary','--secondary-foreground',
  '--muted','--muted-foreground','--border','--card','--card-border','--sidebar','--sidebar-secondary',
  '--sidebar-muted','--placeholder','--link','--error','--warning','--success','--code-foreground',
  '--focus-ring-color','--popover','--ring','--max-conversation-width',
 ];
 for(const prop of expectedNativeKeys){
  assert.notEqual(docEl.style.getPropertyValue(prop),'',`token ${prop} must be set on html`);
  assert.equal(docEl.style.getPropertyPriority(prop),'important',`token ${prop} must use !important`);
 }
 assert.equal(docEl.style.getPropertyValue('--max-conversation-width'),'1040px');
 assert.equal(docEl.classList.contains('agy-willow-topline'),true);
 assert.equal(docEl.classList.contains('agy-willow-scroll'),true);

 // 4. Clean-room timeline rail + extractConversation + composer popover
 const rail=win.document.getElementById('agy-tools-timeline-rail');
 assert.ok(rail,'timeline rail must mount');
 const dots=rail.querySelectorAll('.agy-rail-dot');
 assert.equal(dots.length,2,'expected 2 timeline dots');
 assert.equal(dots[0].getAttribute('data-role'),'user');
 assert.equal(dots[1].getAttribute('data-role'),'assistant');
 dots[0].onclick();
 assert.equal(uTurn._scrolled,true,'clicking timeline dot must scroll turn into view');

 const extracted=win.__agyDreamSkinV2.extractConversation();
 assert.equal(extracted.length,2);
 assert.deepEqual(JSON.parse(JSON.stringify(extracted)),[
  {index:1,role:'user',text:'Explain timeline'},
  {index:2,role:'assistant',text:'Here is the clean-room rail'},
 ]);

 const cBtn=win.document.getElementById('agy-tools-composer-btn');
 assert.ok(cBtn,'composer quick button must mount');
 cBtn.onclick();
 let cPop=win.document.getElementById('agy-tools-composer-pop');
 assert.ok(cPop,'clicking composer button opens popover');
 const popBtns=cPop.querySelectorAll('button');
 const mdExportBtn=popBtns.find(b=>b.textContent.includes('导出 Markdown'));
 assert.ok(mdExportBtn,'Markdown export button must exist in popover');
 mdExportBtn.onclick();
 assert.equal(sentActions.length,1);
 assert.equal(sentActions[0].owner,'bg-parity');
 assert.equal(sentActions[0].type,'export-chat');
 assert.equal(sentActions[0].format,'markdown');
 assert.equal(sentActions[0].turns.length,2);

 // Re-open popover and insert prompt card
 cBtn.onclick();
 cPop=win.document.getElementById('agy-tools-composer-pop');
 const cardBtn=cPop.querySelectorAll('.agy-pop-card')[0];
 assert.ok(cardBtn,'prompt card button must exist in popover');
 cardBtn.onclick();
 assert.equal(composerTextarea.value,'/compact 保留要点');
 assert.ok(composerTextarea._dispatched.some(e=>e.type==='input'));

 // 5. Complete restoration on destroy()
 win.__agyDreamSkinV2.destroy();
 assert.equal(docEl.style.getPropertyValue('--background'),'#000000','pre-existing inline --background must restore');
 assert.equal(docEl.style.getPropertyPriority('--background'),'important','pre-existing !important priority must restore');
 assert.equal(docEl.style.getPropertyValue('--max-conversation-width'),'');
 assert.equal(docEl.style.getPropertyValue('--primary'),'');
 assert.equal(docEl.classList.contains('agy-willow-topline'),false);
 assert.equal(docEl.classList.contains('agy-willow-scroll'),false);
 assert.equal(win.document.getElementById('agy-custom-themes-v2'),null);
 assert.equal(win.document.getElementById('agy-tools-timeline-rail'),null);
 assert.equal(win.document.getElementById('agy-tools-composer-btn'),null);
 assert.equal(win.document.getElementById('agy-tools-composer-pop'),null);

 // 6. HostController reverse binding & independent activation when enabled: false
 let hcState2={themed:false};
 const sendCalls=[];const receivedActions=[];let capturedOnEvent=null;
 const hcClient2={
  closed:false,
  async send(method,params){sendCalls.push({method,params});return {};},
  async evaluate(expression){
   if(expression.startsWith('({ready:'))return {...hcState2};
   if(expression.startsWith('(async function installTheme')){
    const p=JSON.parse(expression.slice(expression.lastIndexOf(')({')+2,-1));
    hcState2={themed:true,owner:p.owner};return {applied:true};
   }
   if(expression.includes('destroy()')){hcState2={themed:false};return null;}
   return null;
  },
  close(){this.closed=true;},
 };
 const hc2=new HostController(new DreamSkinThemeLoader(),()=>{},{
  discover:async()=>({target:{webSocketDebuggerUrl:'ws://127.0.0.1:1/bg-test'}}),
  createClient:(_url,opts)=>{capturedOnEvent=opts.onEvent;return hcClient2;},
  onHostAction:(msg)=>receivedActions.push(msg),
  getPromptCards:()=>[{id:'c1',title:'T',content:'Body'}],
 });
 await hc2.update({enabled:false,timelineRailEnabled:true});
 assert.equal(hcState2.themed,true,'HostController must activate when only timelineRailEnabled is true');
 assert.deepEqual(sendCalls,[
  {method:'Runtime.enable',params:{}},
  {method:'Runtime.addBinding',params:{name:'__agyToolsSend'}},
 ]);
 capturedOnEvent('Runtime.bindingCalled',{name:'__agyToolsSend',payload:JSON.stringify({owner:'wrong-owner',type:'export-chat'})});
 assert.equal(receivedActions.length,0,'messages with mismatched owner must be ignored');
 capturedOnEvent('Runtime.bindingCalled',{name:'__agyToolsSend',payload:JSON.stringify({owner:hc2.owner,type:'export-chat',format:'markdown'})});
 assert.equal(receivedActions.length,1);
 assert.equal(receivedActions[0].format,'markdown');
 await hc2.stop();
});

test("comprehensive Settings translation, light/dark composer popover adaptation, conflict guard, and Google rainbow composer glow work cleanly",async()=>{
 const {buildTranslationPayload}=require("../src/domain/i18n-catalog.cjs");
 const {installTheme}=require("../src/host/theme.cjs");
 const trans=buildTranslationPayload("zh-CN");

 function makeNode(nodeType,tag,text=''){
  const attrs=new Map(),children=[],childNodes=[],cls=new Set(),styleProps={},stylePrios={},dispatched=[];
  const n={
   nodeType,tagName:nodeType===1?tag.toUpperCase():undefined,nodeValue:nodeType===3?text:null,
   id:'',className:'',value:'',_dispatched:dispatched,isConnected:true,children,childNodes,parentElement:null,
   style:{
    setProperty(k,v,p=''){styleProps[k]=String(v);stylePrios[k]=p?String(p):'';},
    getPropertyValue:k=>styleProps[k]||'',
    getPropertyPriority:k=>stylePrios[k]||'',
    removeProperty(k){delete styleProps[k];delete stylePrios[k];},
   },
   classList:{
    add:c=>cls.add(c),remove:c=>cls.delete(c),contains:c=>cls.has(c),
    toggle:(c,f)=>{const next=f===undefined?!cls.has(c):Boolean(f);if(next)cls.add(c);else cls.delete(c);return next;},
   },
   setAttribute(k,v){attrs.set(k,String(v));if(k==='id')this.id=String(v);if(k==='class'){this.className=String(v);cls.clear();for(const c of String(v).split(/\s+/).filter(Boolean))cls.add(c);}},
   getAttribute:k=>attrs.get(k)??null,hasAttribute:k=>attrs.has(k),
   removeAttribute(k){attrs.delete(k);if(k==='id')this.id='';if(k==='class'){this.className='';cls.clear();}},
   matches(sel){
    return String(sel).split(',').some(part=>{
     let p=part.trim();if(!p)return false;
     p=p.replace(/:not\([^)]+\)/g,'');
     if(!p)return true;
     if(p.startsWith('#'))return '#'+this.id===p;
     if(p.startsWith('.'))return p.slice(1).split('.').filter(Boolean).every(c=>cls.has(c)||String(this.className).split(/\s+/).includes(c));
     const eq=p.match(/^\[([^=\]]+)(?:=['"]?([^'"\]]+)['"]?)?\]$/);
     if(eq)return eq[2]!==undefined?this.getAttribute(eq[1])===eq[2]:this.hasAttribute(eq[1]);
     return this.tagName===p.toUpperCase();
    });
   },
   closest(sel){let cur=this;while(cur){if(cur.nodeType===1&&cur.matches(sel))return cur;cur=cur.parentElement;}return null;},
   contains:node=>node===n||childNodes.some(c=>c===node||(c.contains&&c.contains(node))),
   querySelector(sel){return this.querySelectorAll(sel)[0]||null;},
   querySelectorAll(sel){const out=[];const w=c=>{for(const ch of c.children){if(ch.matches(sel))out.push(ch);w(ch);}};w(n);return out;},
   getBoundingClientRect:()=>({left:120,top:640,width:620,height:54}),
   focus(){},scrollIntoView(){},dispatchEvent(ev){dispatched.push(ev);return true;},
   append(...nodes){for(const ch of nodes){ch.parentElement=this;ch.isConnected=true;childNodes.push(ch);if(ch.nodeType===1)children.push(ch);}},
   prepend(...nodes){for(let i=nodes.length-1;i>=0;i--){const ch=nodes[i];ch.parentElement=this;ch.isConnected=true;childNodes.unshift(ch);if(ch.nodeType===1)children.unshift(ch);}},
   replaceChildren(...nodes){children.length=0;childNodes.length=0;this.append(...nodes);},
   remove(){this.isConnected=false;if(this.parentElement){const i=this.parentElement.children.indexOf(this);if(i>=0)this.parentElement.children.splice(i,1);const j=this.parentElement.childNodes.indexOf(this);if(j>=0)this.parentElement.childNodes.splice(j,1);}},
  };
  Object.defineProperty(n,'textContent',{
   get(){if(this.nodeType===3)return this.nodeValue;return this.childNodes.map(c=>c.nodeType===3?c.nodeValue:c.textContent).join('');},
   set(v){if(this.nodeType===3){this.nodeValue=String(v);}else{const tn=makeNode(3,'',String(v));this.childNodes.length=0;this.children.length=0;this.append(tn);}}
  });
  if(nodeType===1&&text){n.append(makeNode(3,'',text));}
  return n;
 }

 const docEl=makeNode(1,'html');docEl.setAttribute('data-theme','light');
 docEl.getBoundingClientRect=()=>({left:0,top:0,width:1200,height:800});
 const head=makeNode(1,'head'),body=makeNode(1,'body');docEl.append(head,body);
 body.getBoundingClientRect=()=>({left:0,top:0,width:1200,height:800});
 const root=makeNode(1,'div');root.id='root';
 root.getBoundingClientRect=()=>({left:0,top:0,width:1200,height:800});
 const settingsModal=makeNode(1,'div');settingsModal.setAttribute('role','dialog');
 const sItems=[
  ['h2','Notifications'],['p','Manage your notification preferences.'],
  ['div','Enable notifications for agent'],
  ['p','Show system notifications when your action is needed or the agent finishes.'],
  ['h3','Models & Usage'],['p','Manage your model quota and credits.'],
  ['div','Your plan: Google AI Ultra'],['p','You are subscribed to the best Google AI plan.'],
  ['div','Enable AI credit overages'],
  ['p','When toggled on, Antigravity will use your AI credits to fulfill model requests once you\'re out of model quota. Antigravity will always use your model quota first before using AI credits.'],
  ['p','Carries out the plan: searches, edits, builds, and tests. Pick a faster, cheaper model.'],
 ];
 const refs={};
 for(const [tag,txt] of sItems){const el=makeNode(1,tag,txt);refs[txt]=el;settingsModal.append(el);}
 const sel=makeNode(1,'select');
 const opt=makeNode(1,'option','Sound');sel.append(opt);settingsModal.append(sel);

 const composerBox=makeNode(1,'div');composerBox.setAttribute('data-testid','agent-input-box');
 const ta=makeNode(1,'textarea');composerBox.append(ta);
 root.append(settingsModal,composerBox);body.append(root);

 const findById=(node,id)=>{if(node.id===id)return node;for(const ch of node.children){const h=findById(ch,id);if(h)return h;}return null;};
 const win={navigator:{userAgent:'Antigravity/2.0'}};win.window=win;
 win.document={body,head,documentElement:docEl,hidden:false,createElement:t=>makeNode(1,t),getElementById:id=>findById(docEl,id),querySelector:s=>docEl.querySelector(s),querySelectorAll:s=>docEl.querySelectorAll(s)};
 const sandbox={
  window:win,navigator:win.navigator,document:win.document,innerHeight:800,innerWidth:1200,
  Event:class Event{constructor(t,i){this.type=t;this.bubbles=Boolean(i?.bubbles);}},
  MutationObserver:class{observe(){}disconnect(){}takeRecords(){return [];}},
  ResizeObserver:class{observe(){}disconnect(){}},
  getComputedStyle:()=>({backgroundColor:'rgb(250, 248, 255)',backgroundImage:'none',colorScheme:'light'}),
  setTimeout,clearTimeout,
 };
 const fn=vm.runInNewContext('('+installTheme.toString()+')',sandbox);
 await fn({
  owner:'suite-test',skinEnabled:true,wallpaperEnabled:false,
  translationEnabled:true,translationLang:'zh-CN',translationTranslateAttrs:true,
  translationDict:trans.dict,translationPatterns:trans.patterns,
  composerQuickBtnEnabled:true,composerGlowEnabled:true,composerGlowStyle:'google',composerGlowIntensity:80,
  promptCards:[{id:'p1',title:'重构卡',category:'重构',content:'/refactor now'}],
 });

 // 1. Settings full translation (including multi-sentence & dynamic patterns & <option>)
 assert.equal(refs['Manage your notification preferences.'].textContent,'管理你的通知偏好设置。');
 assert.equal(refs['Show system notifications when your action is needed or the agent finishes.'].textContent,'当需要你确认操作或智能体完成任务时显示系统通知。');
 assert.equal(refs['Models & Usage'].textContent,'模型与用量');
 assert.equal(refs['Your plan: Google AI Ultra'].textContent,'当前方案：Google AI Ultra');
 assert.equal(refs['You are subscribed to the best Google AI plan.'].textContent,'你已订阅最高级别的 Google AI 方案。');
 assert.match(refs['When toggled on, Antigravity will use your AI credits to fulfill model requests once you\'re out of model quota. Antigravity will always use your model quota first before using AI credits.'].textContent,/开启后，当模型配额耗尽时/);
 assert.match(refs['Carries out the plan: searches, edits, builds, and tests. Pick a faster, cheaper model.'].textContent,/负责落实执行计划/);
 assert.equal(opt.textContent,'声音');

 // 2. Light-mode composer button & popover theme + exclusion from host dialog rule
 assert.equal(docEl.getAttribute('data-agy-tools-theme'),'light');
 const cBtn=win.document.getElementById('agy-tools-composer-btn');
 assert.equal(cBtn.getAttribute('data-agy-theme'),'light');
 assert.equal(cBtn.hasAttribute('data-agy-tools-ui'),true);
 cBtn.onclick();
 const cPop=win.document.getElementById('agy-tools-composer-pop');
 assert.equal(cPop.getAttribute('data-agy-theme'),'light');
 const baseStyle=win.document.getElementById('agy-dream-style-v2');
 assert.ok(baseStyle.textContent.includes('[data-agy-tools-theme="light"]'));
 assert.ok(baseStyle.textContent.includes(':is([role=menu],[role=dialog],[role=listbox]):not([data-agy-tools-ui])'));
 assert.equal(baseStyle.textContent.includes(':has('),false,'must still have zero :has()');

 // 3. Conflict guard when composer already has draft text
 ta.value='my unsaved prompt';
 const insp=win.__agyDreamSkinV2.inspectComposer();
 assert.equal(insp.hasContent,true);
 assert.equal(insp.preview,'my unsaved prompt');
 const blocked=win.__agyDreamSkinV2.insertPrompt('/new-cmd',{onlyIfEmpty:true});
 assert.equal(blocked.ok,false);
 assert.equal(blocked.conflict,true);
 assert.equal(ta.value,'my unsaved prompt');
 const appended=win.__agyDreamSkinV2.insertPrompt('/new-cmd',{mode:'append'});
 assert.equal(appended.ok,true);
 assert.equal(ta.value,'my unsaved prompt\n\n/new-cmd');
 // Popover inline conflict warning when clicking prompt card on non-empty input
 const popCard=cPop.querySelectorAll('.agy-pop-card')[0];
 popCard.onclick();
 const popAfter=win.document.getElementById('agy-tools-composer-pop');
 assert.ok(popAfter.querySelector('.agy-pop-warn'),'popover must show inline conflict bar instead of overwriting');

 // 4. Google Rainbow Composer Glow (inside-out conic aura ::before + rim ::after) mounted + cleaned up on destroy
 assert.equal(docEl.classList.contains('agy-composer-glow-on'),true);
 assert.equal(composerBox.hasAttribute('data-agy-composer-glow'),true);
 assert.ok(baseStyle.textContent.includes('[data-agy-composer-glow][data-agy-composer-glow]::before'));
 assert.ok(baseStyle.textContent.includes('isolation: isolate'));
 assert.ok(baseStyle.textContent.includes('overflow: visible'));
 assert.ok(baseStyle.textContent.includes('[data-agy-composer-glow][data-agy-composer-glow]::after'));
 assert.equal(baseStyle.textContent.includes('agy-google-bloom-orbit'),false);
 assert.notEqual(docEl.style.getPropertyValue('--agy-glow-aura-op'),'');
 assert.notEqual(docEl.style.getPropertyValue('--agy-glow-aura-op-light'),'');
 win.__agyDreamSkinV2.destroy();
 assert.equal(docEl.classList.contains('agy-composer-glow-on'),false);
 assert.equal(composerBox.hasAttribute('data-agy-composer-glow'),false);
 assert.equal(docEl.style.getPropertyValue('--agy-glow-aura-op'),'');
 assert.equal(docEl.style.getPropertyValue('--agy-glow-aura-op-light'),'');
 assert.equal(refs['Manage your notification preferences.'].textContent,'Manage your notification preferences.');
 assert.equal(opt.textContent,'Sound');
});


test("Settings translation covers all screenshot tabs (Account, Shortcuts, Appearance, Browser), multi-sentence quotas and keeps proper nouns",()=>{
 const {buildTranslationPayload,translateText}=require("../src/domain/i18n-catalog.cjs");
 for(const lang of ["zh-CN","zh-TW","ja","ko"]){
  const pl=buildTranslationPayload(lang);
  assert.equal(translateText("Background",pl),lang==="ko"?"배경":"背景");
  assert.ok(translateText("Themes",pl));
  assert.ok(translateText("Code Preview ›",pl)?.endsWith(" ›"));
  assert.ok(translateText("Advanced Settings ›",pl)?.endsWith(" ›"));
  assert.ok(translateText("Five Hour Limit Remaining",pl));
  assert.ok(translateText("Claude and GPT models",pl));
  assert.ok(translateText("Open links in",pl));
  assert.ok(translateText("Change…",pl));
  assert.ok(translateText("Browser actuation rules",pl));
  assert.ok(translateText("Choose the models Orchestrator uses. A larger, smarter orchestrator model with a faster, cheaper executor gives high quality for fewer tokens.",pl));
  // Account page (Image 2)
  assert.ok(translateText("Manage your plan, credentials, and general preferences.",pl));
  assert.ok(translateText("Enable telemetry",pl));
  assert.ok(translateText("When toggled on, Antigravity collects usage data to help Google enhance performance and features.",pl));
  assert.ok(translateText("Marketing emails",pl));
  assert.ok(translateText("Receive product updates, tips, and promotions from Google Antigravity via email.",pl));
  assert.ok(translateText("Email",pl));
  assert.ok(translateText("Remote Agents Data",pl));
  assert.ok(translateText("Delete all Remote Agents data",pl));
  assert.ok(translateText("Permanently delete your remote conversations, projects, scheduled tasks, connected plugins and settings. Data in the desktop app and your Google account are not affected.",pl));
  assert.ok(translateText("Delete All Data",pl));
  // Keyboard Shortcuts page (Image 3)
  assert.ok(translateText("Select Previous Conversation",pl));
  assert.ok(translateText("Select Next Conversation",pl));
  assert.ok(translateText("Move Conversation Up",pl));
  assert.ok(translateText("Move Conversation Down",pl));
  assert.ok(translateText("Previous Side Panel Tab",pl));
  assert.ok(translateText("Next Side Panel Tab",pl));
  assert.ok(translateText("Open Keyboard Shortcuts",pl));
 }
 const zh=buildTranslationPayload("zh-CN");
 const quotaTwo=translateText("You have hit your weekly limit, it refreshes in 2 days, 22 hours. If on a supported paid plan, you can use AI credits in the interim or upgrade to a higher tier.",zh);
 assert.match(quotaTwo,/2 天 22 小时/);
 assert.match(quotaTwo,/AI 积分抵扣/);
 assert.equal(/[a-z]{4,}/i.test(quotaTwo.replace(/AI/g,"")),false,"both sentences must be translated");
 assert.equal(translateText("Claude and GPT models",zh),"Claude 和 GPT 模型额度");
 for(const noun of ["Antigravity","Google","Google AI Ultra","Gemini","Claude","GPT","BetterGravity","Google Sans","Turbo","Gemini 4 Neon Experimental"]){
  assert.equal(translateText(noun,zh),null);
 }
});

test("0% palette opacity disables fill and blur while wallpaper mode keeps form/workspace transparent",async()=>{
 const {installTheme}=require("../src/host/theme.cjs");
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),"dream-zero-alpha-")),"settings.json");
 const s=new DreamSkinSettings(file);
 s.update({
  uiColorCustomEnabled:true,
  uiPalettes:{
   dark:{sidebarAlpha:0,composerAlpha:0,readingAlpha:0,workspaceBg:"#112233",sidebarBg:"#223344",composerBg:"#334455",readingBg:"#445566"},
   light:{sidebarAlpha:-5,composerAlpha:0,readingAlpha:0},
  },
 });
 assert.equal(s.get("uiPalettes").dark.sidebarAlpha,0);
 assert.equal(s.get("uiPalettes").dark.composerAlpha,0);
 assert.equal(s.get("uiPalettes").dark.readingAlpha,0);
 assert.equal(s.get("uiPalettes").light.sidebarAlpha,0);

 function makeNode(nodeType,tag){
  const attrs=new Map(),children=[],childNodes=[],cls=new Set(),styleProps={},stylePrios={};
  const n={
   nodeType,tagName:nodeType===1?tag.toUpperCase():undefined,isConnected:true,children,childNodes,parentElement:null,
   id:"",className:"",rect:{left:0,top:0,width:1200,height:800},
   style:{
    setProperty(k,v,p=""){styleProps[k]=String(v);stylePrios[k]=p?String(p):"";},
    getPropertyValue:k=>styleProps[k]||"",
    getPropertyPriority:k=>stylePrios[k]||"",
    removeProperty(k){delete styleProps[k];delete stylePrios[k];},
   },
   classList:{add:c=>cls.add(c),remove:c=>cls.delete(c),contains:c=>cls.has(c),toggle:(c,f)=>{const next=f===undefined?!cls.has(c):Boolean(f);if(next)cls.add(c);else cls.delete(c);return next;}},
   setAttribute(k,v){attrs.set(k,String(v));if(k==="id")this.id=String(v);if(k==="class"){this.className=String(v);for(const c of String(v).split(/\s+/).filter(Boolean))cls.add(c);}},
   getAttribute:k=>attrs.get(k)??null,hasAttribute:k=>attrs.has(k),removeAttribute(k){attrs.delete(k);},
   matches(sel){return String(sel).split(",").some(part=>{let p=part.trim().replace(/:not\([^)]+\)/g,"");if(!p)return true;if(p.startsWith("."))return cls.has(p.slice(1));const eq=p.match(/^\[([^=\]]+)(?:=['"]?([^'"\]]+)['"]?)?\]$/);if(eq)return eq[2]!==undefined?this.getAttribute(eq[1])===eq[2]:this.hasAttribute(eq[1]);return this.tagName===p.toUpperCase();});},
   closest(sel){let cur=this;while(cur){if(cur.nodeType===1&&cur.matches(sel))return cur;cur=cur.parentElement;}return null;},
   contains:node=>node===n||children.some(c=>c.contains(node)),
   querySelector:sel=>n.querySelectorAll(sel)[0]||null,
   querySelectorAll(sel){const out=[];const w=c=>{for(const ch of c.children){if(ch.matches(sel))out.push(ch);w(ch);}};w(n);return out;},
   getBoundingClientRect(){return this.rect;},
   append(...nodes){for(const ch of nodes){ch.parentElement=this;childNodes.push(ch);if(ch.nodeType===1)children.push(ch);}},
   prepend(...nodes){for(let i=nodes.length-1;i>=0;i--){const ch=nodes[i];ch.parentElement=this;childNodes.unshift(ch);if(ch.nodeType===1)children.unshift(ch);}},
   remove(){this.isConnected=false;},
  };
  return n;
 }
 const docEl=makeNode(1,"html");docEl.setAttribute("data-theme","dark");
 const head=makeNode(1,"head"),body=makeNode(1,"body"),root=makeNode(1,"div");root.id="root";
 const sheet=makeNode(1,"div");sheet.setAttribute("class","agy-sheet");sheet.rect={left:180,top:40,width:1020,height:760};
 const hugeForm=makeNode(1,"form");hugeForm.rect={left:220,top:100,width:820,height:540};
 const compBox=makeNode(1,"div");compBox.setAttribute("data-testid","agent-input-box");compBox.rect={left:260,top:620,width:680,height:64};
 sheet.append(hugeForm,compBox);root.append(sheet);body.append(root);docEl.append(head,body);
 const findById=(node,id)=>{if(node.id===id)return node;for(const ch of node.children){const h=findById(ch,id);if(h)return h;}return null;};
 const win={navigator:{userAgent:"Antigravity/2.0"},Image:class{decode(){return Promise.resolve();}}};win.window=win;
 win.document={body,head,documentElement:docEl,hidden:false,createElement:t=>makeNode(1,t),getElementById:id=>findById(docEl,id),querySelector:s=>docEl.querySelector(s),querySelectorAll:s=>docEl.querySelectorAll(s)};
 const fn=vm.runInNewContext("("+installTheme.toString()+")",{
  window:win,navigator:win.navigator,document:win.document,innerHeight:800,innerWidth:1200,Image:win.Image,
  MutationObserver:class{observe(){}disconnect(){}takeRecords(){return [];}},ResizeObserver:class{observe(){}disconnect(){}},
  getComputedStyle:()=>({backgroundColor:"rgb(18, 18, 28)",backgroundImage:"none",colorScheme:"dark"}),
  setTimeout,clearTimeout,
 });
 await fn({
  owner:"zero-test",skinEnabled:true,wallpaperEnabled:true,outputMode:"glass",
  image:"data:image/png;base64,iVBORw0KGgo=",uiColorCustomEnabled:true,uiPalettes:s.get("uiPalettes"),
 });
 assert.equal(docEl.classList.contains("agy-wallpaper-on"),true);
 assert.equal(body.style.getPropertyValue("--agy-ui-surface"),"transparent");
 assert.equal(body.style.getPropertyValue("--agy-ui-sidebar-bg-img"),"none");
 assert.equal(body.style.getPropertyValue("--agy-ui-glass"),"none");
 assert.equal(body.style.getPropertyValue("--agy-ui-reading"),"transparent");
 assert.equal(body.style.getPropertyValue("--agy-ui-reading-glass"),"none");
 assert.equal(body.style.getPropertyValue("--agy-chrome-blur"),"none");
 assert.equal(body.style.getPropertyValue("--agy-composer-blur"),"none");
 assert.equal(body.style.getPropertyValue("--agy-reading-blur"),"none");
 const styleEl=win.document.getElementById("agy-dream-style-v2");
 assert.ok(styleEl.textContent.includes("html.agy-dream-active-v2.agy-wallpaper-on :is([data-agy-dream-root],.agy-sheet) { --background:transparent!important; }"));
 assert.equal(hugeForm.hasAttribute("data-agy-dream-card"),false,"large <form> must never be fogged as a composer card");
 assert.equal(hugeForm.hasAttribute("data-agy-dream-clear"),true);
 assert.equal(compBox.hasAttribute("data-agy-dream-card"),true);
 win.__agyDreamSkinV2.destroy();
 assert.equal(docEl.classList.contains("agy-wallpaper-on"),false);
});

test("HostController.insertPromptToHost escalates append & replace via CDP Input.insertText and verifies write",async()=>{
 const sent=[];
 let editorParagraphs=["old draft line"];
 let rejectCdp=false;
 const makeClient=()=>({
  closed:false,
  async send(method,params){
   sent.push({method,params});
   if(rejectCdp)return {};
   if(method==="Input.dispatchKeyEvent"&&params?.type==="keyDown"&&params?.key==="Backspace"){
    editorParagraphs=[];
   }else if(method==="Input.insertText"){
    const lines=String(params.text||"").split(/\n+/).filter(Boolean);
    if(editorParagraphs.length===0)editorParagraphs=lines;
    else editorParagraphs=[...editorParagraphs,...lines];
   }
   return {};
  },
  async evaluate(expression){
   if(expression.includes("inspectComposer")||expression.includes("curText")||expression.includes("text=chunks.join")||expression.includes("hasContent")){
    const joined=editorParagraphs.join("");
    return {ok:true,found:true,hasContent:joined.length>0,text:joined,length:joined.length,preview:joined.slice(0,140),tag:"DIV"};
   }
   if(expression.includes("prepareComposerSelection")){
    return {ok:true,isEditable:true};
   }
   if(expression.includes("insertPrompt")){
    const isReplace=expression.includes('"mode":"replace"');
    return {
     ok:false,
     needsCdp:true,
     isEditable:true,
     mode:isReplace?"replace":"append",
     payload:isReplace?"line one\n\nline two":"\n\nappended block",
     existingLength:editorParagraphs.join("").length,
     tag:"DIV",
     reason:"needs-cdp-input",
    };
   }
   return {ok:true};
  },
  close(){this.closed=true;}
 });
 const hc=new HostController({payload:s=>s},()=>{},{discover:async()=>null});
 hc.client=makeClient();
 const appRes=await hc.insertPromptToHost("appended block",{mode:"append"});
 assert.equal(appRes.ok,true);
 assert.equal(appRes.method,"cdp-input");
 assert.deepEqual(editorParagraphs,["old draft line","appended block"]);
 assert.ok(sent.some(x=>x.method==="Input.insertText"&&x.params.text==="\n\nappended block"));

 const repRes=await hc.insertPromptToHost("line one\n\nline two",{mode:"replace"});
 assert.equal(repRes.ok,true);
 assert.equal(repRes.method,"cdp-input");
 assert.deepEqual(editorParagraphs,["line one","line two"]);
 assert.ok(sent.some(x=>x.method==="Input.dispatchKeyEvent"&&x.params.key==="Backspace"));

 rejectCdp=true;
 const failRes=await hc.insertPromptToHost("wont land",{mode:"replace"});
 assert.equal(failRes.ok,false);
 assert.equal(failRes.reason,"insert-verification-failed");
});

test("HostController clears pushedFontKeys on detach and re-streams bundled fonts when rebinding same host window",async()=>{
 let hostState={themed:false,loadedFontKey:null};
 let fontCommitCount=0;
 const client={
  closed:false,
  async evaluate(expression){
   if(expression.startsWith("({ready:"))return {...hostState};
   if(expression.startsWith("(async function installTheme")){
    const p=JSON.parse(expression.slice(expression.lastIndexOf(")({")+2,-1));
    hostState={...hostState,themed:true,owner:p.owner};
    return {applied:true,loadedFontKey:hostState.loadedFontKey};
   }
   if(expression.includes("beginFontChunk")||expression.includes("pushFontChunk"))return true;
   if(expression.includes("commitFontChunk")){fontCommitCount++;hostState.loadedFontKey="pushed";return true;}
   if(expression.includes("destroy()")){hostState={themed:false,loadedFontKey:null};return null;}
   return null;
  },
  close(){this.closed=true;}
 };
 const hc=new HostController(new DreamSkinThemeLoader(),()=>{},{discover:async()=>({target:{webSocketDebuggerUrl:"ws://127.0.0.1:1/test"}}),createClient:()=>client});
 await hc.update({enabled:false,fontEnabled:true,fontPreset:"jetbrains-mono"});
 assert.equal(fontCommitCount,1);
 await hc.update({enabled:false,fontEnabled:false});
 assert.equal(hostState.themed,false);
 assert.equal(hc.pushedFontKeys.size,0);
 await hc.update({enabled:false,fontEnabled:true,fontPreset:"jetbrains-mono"});
 assert.equal(fontCommitCount,2,"re-enabling font after detach must re-push font chunks into fresh DOM");
 await hc.stop();
});

test("host theme supports workspace veil, atmosphere particle canvas (with hidden pause), welcome quick cards, fortune toast, composerRect, and clean destroy",async()=>{
 const {installTheme}=require("../src/host/theme.cjs");
 const {UI_PRESETS}=require("../src/domain/settings.cjs");
 function makeNode(nodeType,tag,text=""){
  const attrs=new Map(),children=[],childNodes=[],cls=new Set(),styleProps={},stylePrios={};
  const listeners=new Map();
  const ctx2d={
   clearRectCalls:0,drawCalls:0,
   clearRect(){this.clearRectCalls++;},save(){},restore(){},translate(){},rotate(){},
   beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},ellipse(){},
   fill(){this.drawCalls++;},stroke(){this.drawCalls++;},
  };
  const n={
   nodeType,tagName:nodeType===1?tag.toUpperCase():undefined,nodeValue:nodeType===3?text:null,
   id:"",className:"",width:0,height:0,clientWidth:1000,clientHeight:760,rect:{left:0,top:0,width:1000,height:760},
   _ctx2d:ctx2d,
   style:{
    setProperty(k,v,p=""){styleProps[k]=String(v);stylePrios[k]=p?String(p):"";},
    getPropertyValue:k=>styleProps[k]||"",
    getPropertyPriority:k=>stylePrios[k]||"",
    removeProperty(k){delete styleProps[k];delete stylePrios[k];},
   },
   isConnected:true,children,childNodes,parentElement:null,
   classList:{add:c=>cls.add(c),remove:c=>cls.delete(c),contains:c=>cls.has(c)},
   setAttribute(k,v){attrs.set(k,String(v));if(k==="id")this.id=String(v);if(k==="class"){this.className=String(v);for(const c of String(v).split(/\s+/).filter(Boolean))cls.add(c);}},
   getAttribute:k=>attrs.get(k)??null,hasAttribute:k=>attrs.has(k),removeAttribute(k){attrs.delete(k);if(k==="id")this.id="";},
   matches(sel){return String(sel).split(",").some(part=>{let p=part.trim().replace(/:not\([^)]+\)/g,"");if(!p)return true;if(p.startsWith("#"))return "#"+this.id===p;if(p.startsWith("."))return cls.has(p.slice(1))||String(this.className||"").split(/\s+/).includes(p.slice(1));const eq=p.match(/^\[([^=\]]+)(?:=['"]?([^'"\]]+)['"]?)?\]$/);if(eq)return eq[2]!==undefined?this.getAttribute(eq[1])===eq[2]:this.hasAttribute(eq[1]);return this.tagName===p.toUpperCase();});},
   closest(sel){let cur=this;while(cur){if(cur.nodeType===1&&cur.matches(sel))return cur;cur=cur.parentElement;}return null;},
   contains:node=>node===n||children.some(c=>c.contains(node)),
   querySelector:sel=>n.querySelectorAll(sel)[0]||null,
   querySelectorAll(sel){const out=[];const w=c=>{for(const ch of c.children){if(ch.matches(sel))out.push(ch);w(ch);}};w(n);return out;},
   getBoundingClientRect(){return this.rect;},
   getContext(k){return k==="2d"?ctx2d:null;},
   append(...nodes){for(const ch of nodes){ch.parentElement=this;ch.isConnected=true;childNodes.push(ch);if(ch.nodeType===1)children.push(ch);}},
   prepend(...nodes){for(let i=nodes.length-1;i>=0;i--){const ch=nodes[i];ch.parentElement=this;ch.isConnected=true;childNodes.unshift(ch);if(ch.nodeType===1)children.unshift(ch);}},
   replaceChildren(...nodes){for(const ch of [...children])ch.isConnected=false;children.length=0;childNodes.length=0;this.append(...nodes);},
   remove(){this.isConnected=false;if(this.parentElement){const i=this.parentElement.children.indexOf(this);if(i>=0)this.parentElement.children.splice(i,1);}},
   addEventListener(t,fn){if(!listeners.has(t))listeners.set(t,[]);listeners.get(t).push(fn);},
  };
  Object.defineProperty(n,"textContent",{
   get(){if(this.nodeType===3)return this.nodeValue;return this.childNodes.map(c=>c.nodeType===3?c.nodeValue:c.textContent).join("");},
   set(v){if(this.nodeType===3){this.nodeValue=String(v);}else{const tn=makeNode(3,"",String(v));this.childNodes.length=0;this.children.length=0;this.append(tn);}}
  });
  return n;
 }

 const docEl=makeNode(1,"html");docEl.setAttribute("data-theme","light");
 const head=makeNode(1,"head"),body=makeNode(1,"body"),root=makeNode(1,"div");root.id="root";root.rect={left:0,top:0,width:1200,height:800};
 const sheet=makeNode(1,"div");sheet.setAttribute("class","agy-sheet");sheet.rect={left:180,top:20,width:1000,height:760};
 const greeting=makeNode(1,"h1");greeting.textContent="Good to see you, hoshi. What's next?";
 const compBox=makeNode(1,"div");compBox.setAttribute("data-testid","agent-input-box");compBox.rect={left:260,top:660,width:680,height:58};
 const ta=makeNode(1,"textarea");compBox.append(ta);
 sheet.append(greeting,compBox);root.append(sheet);body.append(root);docEl.append(head,body);

 const findById=(node,id)=>{if(node.id===id)return node;for(const ch of node.children){const h=findById(ch,id);if(h)return h;}return null;};
 let rafSeq=1,rafQueue=[],docListeners=new Map(),sentActions=[];
 const win={
  navigator:{userAgent:"Antigravity/2.0"},devicePixelRatio:1,
  Image:class{decode(){return Promise.resolve();}},
  __agyToolsSend:raw=>sentActions.push(JSON.parse(raw)),
  requestAnimationFrame:cb=>{const id=rafSeq++;rafQueue.push({id,cb});return id;},
  cancelAnimationFrame:id=>{rafQueue=rafQueue.filter(x=>x.id!==id);},
 };
 win.window=win;
 win.document={
  hidden:false,body,head,documentElement:docEl,
  createElement:t=>makeNode(1,t),getElementById:id=>findById(docEl,id),
  querySelector:s=>docEl.querySelector(s),querySelectorAll:s=>docEl.querySelectorAll(s),
  addEventListener:(t,fn)=>{if(!docListeners.has(t))docListeners.set(t,[]);docListeners.get(t).push(fn);},
  removeEventListener:(t,fn)=>{docListeners.set(t,(docListeners.get(t)||[]).filter(x=>x!==fn));},
  emit:(t,ev={})=>{for(const fn of docListeners.get(t)||[])fn(ev);},
 };

 const fn=vm.runInNewContext("("+installTheme.toString()+")",{
  window:win,navigator:win.navigator,document:win.document,innerHeight:800,innerWidth:1200,
  Image:win.Image,requestAnimationFrame:win.requestAnimationFrame,cancelAnimationFrame:win.cancelAnimationFrame,
  Event:class Event{constructor(t,i){this.type=t;this.bubbles=Boolean(i?.bubbles);}},
  MutationObserver:class{observe(){}disconnect(){}takeRecords(){return[];}},ResizeObserver:class{observe(){}disconnect(){}},
  getComputedStyle:()=>({backgroundColor:"rgb(250, 248, 255)",backgroundImage:"none",colorScheme:"light"}),
  setTimeout,clearTimeout,
 });

 await fn({
  owner:"seven-ideas",skinEnabled:true,wallpaperEnabled:true,wallpaperAtmosphere:"sakura",
  welcomeCardsEnabled:true,image:"data:image/png;base64,iVBORw0KGgo=",
  uiColorCustomEnabled:true,
  uiPalettes:{dark:UI_PRESETS["dream-violet"].dark,light:{...UI_PRESETS["sakura-snow-cream"].light,workspaceVeilAlpha:24}},
 });

 const layer=win.document.getElementById("agy-dream-wallpaper-v2");
 assert.match(layer.style.getPropertyValue("--agy-dream-veil"),/radial-gradient/);
 const atmoCanvas=win.document.getElementById("agy-dream-atmosphere-v2");
 assert.ok(atmoCanvas,"atmosphere canvas must mount when wallpaperAtmosphere=sakura");
 assert.ok(rafQueue.length>0,"atmosphere animation frame must schedule");
 rafQueue.shift().cb(Date.now()+16);
 assert.ok(atmoCanvas._ctx2d.drawCalls>0,"atmosphere canvas must draw particles");

 // Hidden tab pauses atmosphere loop (0% background GPU)
 win.document.hidden=true;
 win.document.emit("visibilitychange");
 assert.equal(rafQueue.length,0);
 win.document.hidden=false;
 win.document.emit("visibilitychange");
 assert.ok(rafQueue.length>0);

 // 3 Welcome quick cards mounted with data-agy-tools-ui="1" & zero :has()
 const cardsWrap=win.document.getElementById("agy-tools-welcome-cards");
 assert.ok(cardsWrap);
 assert.equal(cardsWrap.getAttribute("data-agy-tools-ui"),"1");
 const cards=cardsWrap.querySelectorAll(".agy-wcard");
 assert.equal(cards.length,3);

 // Clicking card 3 emits daily-fortune & showFortune renders toast
 cards[2].onclick();
 assert.equal(sentActions.length,1);
 assert.equal(sentActions[0].type,"daily-fortune");
 win.__agyDreamSkinV2.showFortune({gained:20,alreadyClaimed:false,fortune:{rank:"大吉 ✦",headline:"一次全绿",advice:"稳扎稳打"}});
 assert.ok(win.document.getElementById("agy-tools-fortune-toast"));

 // Clicking card 1 inserts prompt safely when composer is empty
 cards[0].onclick();
 assert.ok(ta.value.includes("体检"));

 // status() reports composerRect accurately
 const st=win.__agyDreamSkinV2.status();
 assert.deepEqual(JSON.parse(JSON.stringify(st.composerRect)),{left:260,top:660,width:680,height:58,innerWidth:1200,innerHeight:800});

 // Conversation turn appearing hides welcome cards automatically
 const turn=makeNode(1,"div");turn.setAttribute("role","article");turn.textContent="hello";
 sheet.append(turn);
 await win.__agyDreamSkinV2.update({wallpaperAtmosphere:"off"});
 assert.equal(win.document.getElementById("agy-tools-welcome-cards"),null,"welcome cards must auto-hide once conversation has turns");
 assert.equal(win.document.getElementById("agy-dream-atmosphere-v2"),null,"atmosphere canvas removes when off");

 // Destroy cleans everything cleanly & CSS remains zero :has()
 const styleEl=win.document.getElementById("agy-dream-style-v2");
 assert.equal(styleEl.textContent.includes(":has("),false);
 win.__agyDreamSkinV2.destroy();
 assert.equal(win.document.getElementById("agy-tools-fortune-toast"),null);
 assert.equal(win.document.getElementById("agy-dream-wallpaper-v2"),null);
});

test('file-preview sandbox rejects remote/UNC URLs, enforces same-dir allowlist, wires Hub setting, and installs/cleans file-links cleanly (D-05)',async()=>{
 const vm=require('node:vm');
 const {pathToFileURL}=require('node:url');
 const {parseLocalFileUrl,createFileActions}=require('../src/main/file-preview.cjs');
 const {installFileLinks,buildHostFileLinksBootstrapScript}=require('../src/host/file-links.cjs');
 const {HostController}=require('../src/domain/host-controller.cjs');

 // 1. Settings default + persistence
 const settingsFile=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'dream-fl-')),'settings.json');
 const ds=new DreamSkinSettings(settingsFile);
 assert.equal(ds.get('filePreviewEnabled'),true);
 ds.update({filePreviewEnabled:false});
 assert.equal(new DreamSkinSettings(settingsFile).get('filePreviewEnabled'),false);

 // 2. parseLocalFileUrl security boundary
 assert.throws(()=>parseLocalFileUrl('https://evil.example/a.html'));
 assert.throws(()=>parseLocalFileUrl('file://server/share/a.html'));
 assert.throws(()=>parseLocalFileUrl('file://localhost/C:/demo/a.html'));
 assert.throws(()=>parseLocalFileUrl('file://///server/share/a.html'));
 assert.throws(()=>parseLocalFileUrl('file://user:pass@/C:/demo/a.html'));
 const previewDir=fs.mkdtempSync(path.join(os.tmpdir(),'dream-preview-'));
 const subDir=path.join(previewDir,'assets');fs.mkdirSync(subDir);
 const htmlFile=path.join(previewDir,'index.html');
 const subJs=path.join(subDir,'app.js');
 const siblingSecret=path.join(os.tmpdir(),'secret-outside.txt');
 fs.writeFileSync(htmlFile,'<h1>hello</h1>');
 fs.writeFileSync(subJs,'console.log(1);');
 fs.writeFileSync(siblingSecret,'nope');
 assert.equal(path.normalize(parseLocalFileUrl(pathToFileURL(htmlFile).href)),path.normalize(htmlFile));

 // 3. Sandboxed Electron BrowserWindow + webRequest allowlist
 let reqHook=null,loadedPath=null,revealedPath=null,winPrefs=null;
 const mockElectron={
  screen:{getCursorScreenPoint:()=>({x:100,y:100}),getDisplayNearestPoint:()=>({workArea:{x:0,y:0,width:1440,height:900}})},
  shell:{showItemInFolder:p=>{revealedPath=p;}},
  dialog:{showMessageBox:async()=>{}},
  session:{fromPartition:()=>({
   setPermissionRequestHandler(){},
   setPermissionCheckHandler(){},
   on(){},
   webRequest:{onBeforeRequest:fn=>{reqHook=fn;}},
  })},
  BrowserWindow:class{
   constructor(opts){winPrefs=opts.webPreferences;this.webContents={setWindowOpenHandler(){},on(){}};}
   on(){}
   isDestroyed(){return false;}
   async loadFile(f){loadedPath=f;}
   setTitle(){}
   show(){}
   close(){}
  }
 };
 const fa=createFileActions(mockElectron);
 await fa.handle({action:'preview',uri:pathToFileURL(htmlFile).href});
 assert.equal(path.normalize(loadedPath),path.normalize(fs.realpathSync(htmlFile)));
 assert.deepEqual(
  {sandbox:winPrefs.sandbox,nodeIntegration:winPrefs.nodeIntegration,contextIsolation:winPrefs.contextIsolation,webSecurity:winPrefs.webSecurity},
  {sandbox:true,nodeIntegration:false,contextIsolation:true,webSecurity:true}
 );
 const checkReq=url=>{let res;reqHook({url},r=>{res=r;});return res;};
 assert.equal(checkReq(pathToFileURL(htmlFile).href).cancel,false);
 assert.equal(checkReq(pathToFileURL(subJs).href).cancel,false);
 assert.equal(checkReq(pathToFileURL(siblingSecret).href).cancel,true,'must block parent/outside file:// requests');
 assert.equal(checkReq('https://evil.example/track.js').cancel,true,'must block remote HTTP/HTTPS requests');
 await fa.handle({action:'reveal',uri:pathToFileURL(htmlFile).href});
 assert.equal(path.normalize(revealedPath),path.normalize(fs.realpathSync(htmlFile)));
 fa.close();

 // 4. Host file-links click + contextmenu + HostController CDP dispatch + cleanup
 const listeners=new Map(),sent=[];
 const bodyChildren=[];
 const fakeBody={append:n=>bodyChildren.push(n)};
 const doc={
  body:fakeBody,
  addEventListener:(t,fn,opts)=>{
   if(!listeners.has(t))listeners.set(t,[]);
   listeners.get(t).push(fn);
   opts?.signal?.addEventListener?.('abort',()=>{
    listeners.set(t,(listeners.get(t)||[]).filter(x=>x!==fn));
   });
  },
 };
 const win={
  innerWidth:1280,innerHeight:800,
  __agyToolsSend:raw=>sent.push(JSON.parse(raw)),
 };
 const sb={
  window:win,document:doc,navigator:{clipboard:{writeText:async()=>{}}},
  AbortController,innerWidth:1280,innerHeight:800,
 };
 const boot=buildHostFileLinksBootstrapScript({owner:'p1',enabled:true});
 vm.runInNewContext(boot,sb);
 const linkNode={
  nodeType:1,
  title:htmlFile,
  getAttribute:k=>k==='href'?pathToFileURL(htmlFile).href:null,
  closest:sel=>sel.includes('a[href')?linkNode:null,
  getBoundingClientRect:()=>({left:20,bottom:60}),
  click(){},
 };
 const textChild={nodeType:3,parentElement:linkNode};
 for(const fn of listeners.get('click')||[])fn({isTrusted:true,button:0,target:textChild,preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(sent.length,1);
 assert.equal(sent[0].type,'file-preview-action');
 assert.equal(sent[0].action,'preview');
 assert.equal(sent[0].owner,'p1');

 const dispatched=[];
 const hc=new HostController(new DreamSkinThemeLoader(),()=>{},{
  fileAction:{handle:async p=>dispatched.push(p),close(){}},
  discover:async()=>null,
 });
 hc.handleCdpEvent('Runtime.bindingCalled',{name:'__agyToolsSend',payload:JSON.stringify({...sent[0],owner:hc.owner})});
 assert.equal(dispatched.length,1);
 assert.equal(dispatched[0].action,'preview');
 await hc.stop();

 vm.runInNewContext(buildHostFileLinksBootstrapScript({owner:'p1',enabled:false}),sb);
 assert.equal(win.__starSuiteFileLinks,undefined);
 assert.equal((listeners.get('click')||[]).length,0);

 // 5. Static redlines on new D-05 source files
 const flSrc=fs.readFileSync(path.join(__dirname,'../src/host/file-links.cjs'),'utf8');
 const fpSrc=fs.readFileSync(path.join(__dirname,'../src/main/file-preview.cjs'),'utf8');
 for(const src of [flSrc,fpSrc]){
  assert.equal(src.includes(':'+'has('),false);
  assert.equal(src.includes('.inner'+'Text'),false);
  assert.equal(src.includes('task'+'kill'),false);
 }
});

test('segregated H5 wallpapers stream with CSP sandbox, fallback cleanly when missing, and reply-stickers run opt-in without :has() (D-06)',async t=>{
 const vm=require('node:vm');
 const http=require('node:http');
 const {LoopbackMediaServer}=require('../src/domain/media-server.cjs');
 const {installTheme}=require('../src/host/theme.cjs');
 const {syncReplyStickers,buildHostReplyStickersBootstrapScript}=require('../src/host/reply-stickers.cjs');

 // 1. Settings default + H5 activeWallpaper normalization
 const sDir=fs.mkdtempSync(path.join(os.tmpdir(),'dream-h5-set-'));
 t.after(()=>fs.rmSync(sDir,{recursive:true,force:true}));
 const ds=new DreamSkinSettings(path.join(sDir,'settings.json'));
 assert.equal(ds.get('replyStickersEnabled'),false);
 ds.update({replyStickersEnabled:true,activeWallpaper:'h5:ARGON-GEMINI'});
 const reloaded=new DreamSkinSettings(path.join(sDir,'settings.json'));
 assert.equal(reloaded.get('replyStickersEnabled'),true);
 assert.equal(reloaded.get('activeWallpaper'),'h5:argon-gemini');

 // 2. Missing segregated folders degrade gracefully (no crash, builtin fallback)
 const emptyLoader=new DreamSkinThemeLoader({h5WallpapersDir:path.join(sDir,'no-h5')});
 const fb=emptyLoader.resolveActive({activeWallpaper:'h5:argon-gemini'},{includeDataUrl:false});
 assert.equal(fb.id,'builtin');
 assert.equal(fb.mediaType,'image');

 const emptySrv=new LoopbackMediaServer({h5WallpapersDir:path.join(sDir,'no-h5'),replyStickersDir:path.join(sDir,'no-stickers')});
 assert.deepEqual(emptySrv.listH5Wallpapers(),[]);
 assert.deepEqual(emptySrv.listReplyStickers(),[]);

 // 3. Real H5 + reply-stickers loopback HTTP routes, CSP header & token/traversal guards
 const srv=new LoopbackMediaServer();
 await srv.start();
 t.after(()=>srv.close());
 const h5List=srv.listH5Wallpapers();
 assert.deepEqual(h5List.map(x=>x.slug),['argon-gemini','carbon-c06','gemini-neon','hydrogen-h01','pisces-deepseek']);
 assert.equal(srv.listReplyStickers().length,64);

 const getHttp=(pathname)=>new Promise((resolve,reject)=>{
  http.get(`http://127.0.0.1:${srv.port}${pathname}`,res=>{
   const chunks=[];
   res.on('data',c=>chunks.push(c));
   res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));
  }).on('error',reject);
 });

 const noTok=await getHttp('/h5/argon-gemini/index.html');
 assert.equal(noTok.status,403);
 const travBadSlug=await getHttp(`/h5/bad..slug/index.html?token=${srv.token}`);
 assert.equal(travBadSlug.status,404);
 const travSub=await getHttp(`/h5/argon-gemini/sub/index.html?token=${srv.token}`);
 assert.equal(travSub.status,404);
 const travNorm=await getHttp(`/h5/../argon-gemini/index.html?token=${srv.token}`);
 assert.ok(travNorm.status===403||travNorm.status===404);

 const h5Res=await getHttp(`/h5/argon-gemini/index.html?token=${srv.token}`);
 assert.equal(h5Res.status,200);
 assert.match(String(h5Res.headers['content-security-policy']||''),/default-src 'none'/);
 const htmlText=h5Res.body.toString('utf8');
 assert.ok(htmlText.includes('http-equiv="Content-Security-Policy"'));
 assert.ok(htmlText.includes('star-wallpaper-move'));

 const stRes=await getHttp(`/stickers/01.webp?token=${srv.token}`);
 assert.equal(stRes.status,200);
 assert.equal(stRes.headers['content-type'],'image/webp');
 assert.equal(stRes.body.subarray(0,4).toString('ascii'),'RIFF');

 const loader=new DreamSkinThemeLoader();
 const h5Payload=loader.payload({enabled:true,activeWallpaper:'h5:argon-gemini'},{mediaServer:srv});
 assert.equal(h5Payload.mediaType,'html');
 assert.equal(h5Payload.htmlUrl,srv.h5IndexUrl('argon-gemini'));
 assert.equal(h5Payload.posterUrl,srv.h5PreviewUrl('argon-gemini'));

 // 4. Host theme.cjs mounts sandbox="allow-scripts" iframe (never allow-same-origin), relays mousemove, and cleans up
 function makeNode(tag){
  const attrs=new Map(),children=[],cls=new Set(),evListeners=new Map();
  const styleProps={};
  const node={
   nodeType:1,tagName:String(tag||'div').toUpperCase(),id:'',children,parentElement:null,isConnected:true,
   contentWindow:{messages:[],postMessage(m){this.messages.push(m);}},
   style:{setProperty:(k,v)=>{styleProps[k]=String(v);},getPropertyValue:k=>styleProps[k]||'',getPropertyPriority:()=>'',removeProperty:k=>{delete styleProps[k];}},
   classList:{add:(...a)=>a.forEach(c=>cls.add(c)),remove:(...a)=>a.forEach(c=>cls.delete(c)),contains:c=>cls.has(c)},
   setAttribute(k,v){attrs.set(k,String(v));if(k==='id')this.id=String(v);},
   getAttribute:k=>attrs.has(k)?attrs.get(k):null,
   hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k),
   matches:sel=>Boolean(sel&&node.id&&sel.includes('#'+node.id)),
   closest:()=>null,contains:c=>node===c||children.includes(c),
   querySelector:s=>node.querySelectorAll(s)[0]||null,
   querySelectorAll:s=>{
    const out=[];
    const walk=cur=>{for(const ch of cur.children){if(s==='#'+ch.id||(s.includes('.agy-sheet')&&ch.classList.contains('agy-sheet')))out.push(ch);walk(ch);}};
    walk(node);return out;
   },
   addEventListener:(ev,fn)=>{if(!evListeners.has(ev))evListeners.set(ev,[]);evListeners.get(ev).push(fn);},
   removeEventListener:(ev,fn)=>{evListeners.set(ev,(evListeners.get(ev)||[]).filter(x=>x!==fn));},
   emit:(ev,e={})=>{for(const fn of evListeners.get(ev)||[])fn(e);},
   getBoundingClientRect:()=>({left:0,top:0,width:1200,height:800}),
   append(...nodes){for(const n of nodes){n.parentElement=node;children.push(n);}},
   prepend(...nodes){for(const n of nodes){n.parentElement=node;children.unshift(n);}},
   remove(){node.isConnected=false;if(node.parentElement){const i=node.parentElement.children.indexOf(node);if(i>=0)node.parentElement.children.splice(i,1);}},
  };
  return node;
 }
 const docEl=makeNode('html'),body=makeNode('body'),head=makeNode('head'),root=makeNode('div');
 root.id='root';body.append(root);docEl.append(head,body);
 const winListeners=new Map(),docListeners=new Map();
 const win={
  navigator:{userAgent:'Antigravity/2.0'},
  innerWidth:1200,innerHeight:800,
  addEventListener:(ev,fn)=>{if(!winListeners.has(ev))winListeners.set(ev,[]);winListeners.get(ev).push(fn);},
  removeEventListener:(ev,fn)=>{winListeners.set(ev,(winListeners.get(ev)||[]).filter(x=>x!==fn));},
 };
 win.window=win;
 win.document={
  hidden:false,body,head,documentElement:docEl,
  createElement:t=>makeNode(t),
  getElementById:id=>[head,body].flatMap(x=>[x,...x.children]).find(c=>c.id===id)||null,
  querySelector:s=>s==='#root'?root:null,
  querySelectorAll:()=>[],
  addEventListener:(ev,fn)=>{if(!docListeners.has(ev))docListeners.set(ev,[]);docListeners.get(ev).push(fn);},
  removeEventListener:(ev,fn)=>{docListeners.set(ev,(docListeners.get(ev)||[]).filter(x=>x!==fn));},
 };
 const sb={
  window:win,navigator:win.navigator,document:win.document,innerWidth:1200,innerHeight:800,
  Image:class{async decode(){this.naturalWidth=100;this.naturalHeight=100;}},
  Blob:class{constructor(p){this.p=p;}},
  atob:s=>Buffer.from(s,'base64').toString('binary'),
  URL:{createObjectURL:()=>'blob:test',revokeObjectURL(){}},
  MutationObserver:class{observe(){}disconnect(){}takeRecords(){return[];}},
  ResizeObserver:class{observe(){}disconnect(){}},
  getComputedStyle:()=>({backgroundColor:'rgb(255,255,255)',backgroundImage:'none',colorScheme:'light'}),
  performance:{now:()=>Date.now()},
  setTimeout,clearTimeout,
 };
 const runTheme=vm.runInNewContext('('+installTheme.toString()+')',sb);
 await runTheme({owner:'h5-own',skinEnabled:true,wallpaperEnabled:true,mediaType:'html',htmlUrl:h5Payload.htmlUrl,posterUrl:h5Payload.posterUrl,mediaKey:h5Payload.mediaKey});
 const layer=win.document.getElementById('agy-dream-wallpaper-v2');
 const frame=layer.children.find(c=>c.id==='agy-dream-h5-v2');
 assert.ok(frame,'iframe must be mounted for mediaType=html');
 assert.equal(frame.getAttribute('sandbox'),'allow-scripts');
 assert.equal(layer.style.backgroundImage.includes('preview.webp'),true);
 for(const fn of winListeners.get('message')||[])fn({source:frame.contentWindow,data:{type:'star-wallpaper-ready'}});
 assert.equal(layer.style.backgroundImage,'none');
 for(const fn of docListeners.get('mousemove')||[])fn({clientX:120,clientY:240});
 assert.equal(frame.contentWindow.messages.some(m=>m.type==='star-wallpaper-move'&&m.x===120&&m.y===240),true);
 win.__agyDreamSkinV2.destroy();
 assert.equal((docListeners.get('mousemove')||[]).length,0);

 // 5. reply-stickers runs opt-in without :has(), injects <img> once, and cleans up
 const rBody=makeNode('body'),rHead=makeNode('head');
 const rCopyBtn=makeNode('button'),rThumbBtn=makeNode('button'),rFooterInner=makeNode('div'),rFooter=makeNode('div'),rReply=makeNode('div');
 rFooterInner.append(rCopyBtn,rThumbBtn);rFooter.append(rFooterInner);rReply.append(rFooter);rBody.append(rReply);
 const rSb={
  window:{document:null},
  document:{
   head:rHead,body:rBody,
   createElement:t=>makeNode(t),
   querySelectorAll:sel=>{
    if(sel.includes('Copy'))return [{closest:()=>null,parentElement:{parentElement:{
     previousElementSibling:null,
     parentElement:{querySelectorAll:()=>[],parentElement:null},
     querySelectorAll:()=>[{}],
     querySelector:s=>s.includes('Good response')?{}:null,
     before:n=>rReply.children.unshift(n),
    }}}];
    if(sel==='[data-star-reply-sticker]')return rReply.children.filter(c=>c.dataset?.starReplySticker!==undefined);
    return [];
   },
  },
  MutationObserver:class{observe(){}disconnect(){}},
  setTimeout,clearTimeout,
 };
 // Normalize dataset proxy on fake nodes for reply-stickers
 for(const n of rHead.children){n.dataset={};}
 rSb.window.document=rSb.document;
 const createOrig=rSb.document.createElement;
 rSb.document.createElement=t=>{const el=createOrig(t);el.dataset={};return el;};
 const okStickers=vm.runInNewContext(buildHostReplyStickersBootstrapScript({owner:'rs-own',assets:['http://127.0.0.1:9/stickers/01.webp'],origin:'http://127.0.0.1:9',enabled:true}),rSb);
 assert.equal(okStickers,true);
 assert.equal(rReply.children.some(c=>c.tagName==='IMG'&&c.src.endsWith('01.webp')),true);
 vm.runInNewContext(buildHostReplyStickersBootstrapScript({owner:'rs-own',enabled:false}),rSb);
 assert.equal(rSb.window.__starSuiteReplyStickers,undefined);

 // 6. Static redlines: zero :has(), zero .innerText, zero taskkill, zero base64 stickers in .cjs
 const rsSrc=fs.readFileSync(path.join(__dirname,'../src/host/reply-stickers.cjs'),'utf8');
 assert.equal(rsSrc.includes(':'+'has('),false);
 assert.equal(rsSrc.includes('.inner'+'Text'),false);
 assert.equal(rsSrc.includes('task'+'kill'),false);
 for(const f of ['../src/host/reply-stickers.cjs','../src/domain/media-server.cjs','../src/domain/theme-loader.cjs']){
  assert.equal(fs.readFileSync(path.join(__dirname,f),'utf8').includes('data:image/webp;base64'),false);
 }
});