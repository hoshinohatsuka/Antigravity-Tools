// Adapted from the user-supplied assistant.mjs. Run outside the Electron main thread.
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const execFile = require('node:util').promisify(require('node:child_process').execFile);
const {setTimeout: delay} = require('node:timers/promises');
const {parentPort, workerData} = require('node:worker_threads');
const {Cdp} = require('../../shared/host.cjs');
const panel = require('./approval-panel.cjs');
const mode = workerData.mode;
const pipe = '\\\\.\\pipe\\AntigravityBell_' + process.env.USERNAME;
const profile = path.join(process.env.APPDATA,'Antigravity','DevToolsActivePort');
function log(text){parentPort.postMessage({text,count})}
let stopping=false, status='正在连接', count=0, server;
const label = mode==='tools' ? '多项目后台审批' : '仅 update_focus 和 update_steps';
function change(s){ if(status!==s){status=s;log(s)} }
const clients=new Map();
function stop(){stopping=true;for(const c of clients.values())c.socket.close();server?.close()}
function lock(){
  return new Promise((resolve,reject)=>{
    server=net.createServer(s=>{
      s.on('error',()=>{});s.setTimeout(3000,()=>s.destroy());
      s.once('data',b=>{
        const ending=b.toString()==='stop';
        s.end((ending?'已通知停止':'助手正在运行')+' · '+label+' · 已提交 '+count+' 次 · '+status);
        if(ending) stop();
      });
    });
    server.on('error',()=>{reject(Error('已有助手运行或无法取得独占锁，请先停止独立脚本'));stop()});
    server.listen(pipe,resolve);
  });
}


// 只连接由本机 Antigravity 及其语言服务进程提供的主界面。每个主窗口独立检查。
let verified='',rootHost='',verifiedAt=0;
async function discover(){
  const hint=fs.readFileSync(profile,'utf8').trim().split(/\r?\n/);
  if(!/^\d{1,5}$/.test(hint[0])||!/^\/devtools\/browser\/[\da-f-]+$/i.test(hint[1]))
    throw Error('未识别 Antigravity 的本机调试端口');
  const host='127.0.0.1:'+hint[0];
  if(rootHost && rootHost!==host+hint[1])throw Error('Antigravity 已重新启动，请重新启动助手');
  const read=async route=>(await fetch('http://'+host+route,{redirect:'error',signal:AbortSignal.timeout(3000)})).json();
  const version=await read('/json/version');
  if(version.webSocketDebuggerUrl!=='ws://'+host+hint[1])throw Error('未能验证 Antigravity 窗口');
  rootHost=host+hint[1];
  const list=(await read('/json/list')).filter(p=>p.type==='page'&&/^https?:\/\/127\.0\.0\.1:\d{1,5}\//.test(p.url)
    &&/^[a-f0-9]{32}$/i.test(p.id)&&p.webSocketDebuggerUrl==='ws://'+host+'/devtools/page/'+p.id);
  const ports=[...new Set(list.map(p=>Number(new URL(p.url).port)).filter(n=>n>0&&n<65536))];
  if(!ports.length)return [];
  const sig=host+'|'+list.map(p=>p.id+':'+new URL(p.url).port).sort().join(',');
  if(verified!==sig || Date.now()-verifiedAt>60000){
    const script=String.raw`
$ErrorActionPreference='Stop'
$app=Join-Path $env:LOCALAPPDATA 'Programs\antigravity'
$ports=@(${[Number(hint[0]),...ports].join(",")})
$listeners=Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort $ports
foreach($port in $ports){
  $item=@($listeners | Where-Object {$_.LocalPort -eq $port})
  if($item.Count -ne 1){continue}
  $owner=(Get-Process -Id $item[0].OwningProcess).Path
  if($port -eq $ports[0]){
    if($owner -ne (Join-Path $app 'Antigravity.exe')){exit 3}
    Write-Output 'ok'
  }elseif($owner -eq (Join-Path $app 'resources\bin\language_server.exe')){Write-Output $port}
}
`;
    let allowed;
    try{
      allowed=(await execFile(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
        ['-NoProfile','-NonInteractive','-Command',script],{timeout:13000,windowsHide:true,encoding:'utf8'})).stdout.trim().split(/\s+/);
    }catch{throw Error('无法核实 Antigravity 进程，已停止')}
    if(allowed.shift()!=='ok')throw Error('本地端口不属于 Antigravity');
    discover.ports=new Set(allowed);
    verified=sig;verifiedAt=Date.now();
  }
  return list.filter(p=>discover.ports.has(new URL(p.url).port));
}

async function connect(page){
  const url=new URL(page.url);
  const client=new Cdp(page.webSocketDebuggerUrl);
  await client.ready;
  if(stopping){client.close();return}
  const entry={socket:client,page:page.id,origin:url.origin,home:'',visiting:'',since:0,next:0,loading:0,info:null};
  entry.run=async(action='scan',target='',expected='')=>{
    if(stopping||client.closed)throw Error('已断开');
    const args=JSON.stringify([url.origin, action,target,mode,expected]);
    const data=await client.evaluate('('+panel.toString()+')(...'+args+')');
    if(!data?.state)throw Error('窗口结构已改变');
    return data;
  };
  clients.set(page.id,entry);
}

// 多个窗口可能列出同一会话。共用队列锁，每次动作前重新读取同一张卡片。
const reservations=new Map(),cooldown=new Map(),sent=new Map(),known=new Map();
function release(c){
  if(reservations.get(c.visiting)?.page===c.page)reservations.delete(c.visiting);
  c.visiting='';c.loading=0;
}
function ownedElsewhere(id,c){
  const task=reservations.get(id);
  return task && task.page!==c.page && task.until>Date.now() && clients.has(task.page);
}
function describe(){
  const info=[...clients.values()].map(c=>c.info).filter(Boolean);
  const pending=new Set(info.flatMap(s=>s.queue||[]));
  const busy=info.filter(s=>s.state==='paused').length;
  const scan=info.reduce((n,s)=>n+(s.rows||0),0);
  const text=info.length+' 个窗口 · '+scan+' 条侧栏记录 · '+pending.size+' 个待处理会话';
  const suffix=info.every(s=>s.state==='noConversation')?' · 请打开会话并展开侧栏':
    busy?' · '+busy+' 个窗口正在使用或有弹窗':' · 监听中';
  if(info.length)change(text+suffix);
}
async function tick(c){
  const run=c.run;
  const s=c.info=await run();
  const now=Date.now(),id=s.current;
  c.next=now+1050;
  if(s.state==='wrongPage')throw Error('窗口已离开 Antigravity');
  if(['paused','noConversation'].includes(s.state)){
    release(c);c.home='';return;
  }
  if(c.visiting&&id!==c.visiting){
    if(now-c.since<2300){c.next=now+350;return}
    cooldown.set(c.visiting,now+5000);release(c);c.home='';
  }
  const currentSet=new Set(s.queue);
  for(const prev of c.last||[])if(!currentSet.has(prev)){
    if((cooldown.get(prev)||0)-now>4500)cooldown.delete(prev);
    known.delete(prev);
    if(prev===id && ![...clients.values()].some(other=>other.info?.queue?.includes(prev)))sent.delete(prev);
  }
  c.last=currentSet;
  if(s.state==='ready'||s.state==='choose'){
    const item=sent.get(id);
    if(item?.fingerprint!==s.fingerprint && !ownedElsewhere(id,c) && now-(item?.time||0)>2200){
      reservations.set(id,{page:c.page,until:now+7000});
      try{
        await delay(240);
        if(stopping)return;
        const r=await run(s.state==='ready'?'submit':'choose',id,s.stamp);
        if(r.state==='submitted'){
          sent.set(id,{fingerprint:s.fingerprint,time:Date.now()});
          cooldown.set(id,Date.now()+2600);count++;
          log('已点击单次批准 · '+s.name+' · 会话 '+id.slice(0,6)+' · 本次共 '+count+' 次');
          c.next=Date.now()+650;
        }else c.next=Date.now()+390;
      }finally{reservations.delete(id)}
      return;
    }
    if(item?.fingerprint===s.fingerprint)cooldown.set(id,now+10000);
  }else if(currentSet.has(id)){
    if(s.state==='loading'){
      c.loading ||= now;
      if(now-c.loading<3000){c.next=now+380;return}
    }
    if(known.get(id)!==s.state){
      log('留给你处理 · '+({manual:'提问、计划或已有手动选择',excluded:'当前模式未包含',unknown:'没有匹配单次授权'}[s.state]||'未找到可确认的权限卡片')+' · 会话 '+id.slice(0,6));
      known.set(id,s.state);
    }
    if(!cooldown.has(id)||cooldown.get(id)<now)cooldown.set(id,now+(s.state==='loading'?14000:90000));
  }
  release(c);
  // 上一轮刚处理的会话排到队尾，避免连续请求占满其他项目的时间。
  const next=s.queue.filter(b=>b!==id&&!ownedElsewhere(b,c)&&(cooldown.get(b)||0)<=now)
    .sort((a,b)=>(sent.get(a)?.time||0)-(sent.get(b)?.time||0))[0];
  if(next){
    reservations.set(next,{page:c.page,until:now+9000});
    const r=await run('open',next,id);
    if(r.state==='opened'){
      c.home ||= id;c.visiting=next;c.since=Date.now();c.next=c.since+720;
    }else{
      reservations.delete(next);cooldown.set(next,now+2600);
    }
    return;
  }
  if(c.home&&c.home!==id)await run('restore',c.home,id);
  c.home='';
}

async function monitor(){
  let refresh=0;
  while(!stopping){
    if(Date.now()>=refresh || !clients.size){
      let pages;
      try{pages=await discover()}
      catch(err){throw Error('无法验证宿主，请打开 Antigravity 并检查连接后重试')}
      if(pages){

        for(const [id,c] of clients)if(!pages.some(p=>p.id===id && new URL(p.url).origin===c.origin)){
          c.socket.close();clients.delete(id);
        }
        for(const page of pages){
          if(!clients.has(page.id)&&!stopping)await connect(page).catch(()=>log('窗口连接失败'));
        }
      }
      refresh=Date.now()+9000;
    }
    if(!clients.size)throw Error('没有检测到可用的 Antigravity 主窗口');
    if(mode==='check'){
      for(const c of clients.values()){
        const s=c.info=await c.run('check');
        log('只读检测 · '+(s.foreground?'前台':'后台')+' · '+(s.rows||0)+' 条会话 · '+(s.queue?.length||0)+' 条待处理 · 当前 '+s.state+' '+(s.name||''));
      }
      const pending=new Set([...clients.values()].flatMap(c=>c.info.queue||[]));
      log('检测完成 · '+clients.size+' 个窗口 · '+pending.size+' 个待处理会话');
      return;
    }
    for(const c of [...clients.values()]){
      if(stopping||c.next>Date.now())continue;
      try{await tick(c)}
      catch(err){
        if(!stopping)log('正在重新检测窗口');
        release(c);c.socket.close();clients.delete(c.page);refresh=0;
      }
    }
    describe();
    await delay(250);
  }
}

async function main(){
  if(!['focus','tools','check'].includes(mode))throw Error('模式无效');
  if(mode!=='check')await lock();
  await monitor();
}
main().catch(err=>{
  log(/^(已有助手|没有检测|无法验证)/.test(err.message)?err.message:'连接中断，助手已停止');
}).finally(stop);
