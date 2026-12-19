'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const panel = require('../src-hub/domains/approval-panel.cjs');
const register = require('../src-hub/domains/approval-service.cjs');

test('Approval service: trusted top frame, explicit consent, pause/resume, stop and stale messages', async () => {
  let handle, answer = 0;
  const sender = { mainFrame: {} };
  const event = { sender, senderFrame: sender.mainFrame };
  const workers = [];
  const service = register({
    platform: 'win32',
    trustedHub: e => e.sender === sender,
    ipcMain: { handle: (key, fn) => { assert.equal(key, 'tools:approval'); handle = fn; } },
    dialog: { showMessageBox: async opts => { assert.equal(opts.defaultId,0); return {response:answer}; } },
    launch: mode => {
      const w = Object.assign(new EventEmitter(), { mode, terminate: async () => { w.dead = true; } });
      workers.push(w);
      return w;
    }
  });
  const act = action => handle(event, action);
  assert.equal(await handle({}, 'tools'), null);
  assert.equal(await handle({sender, senderFrame:{}}, 'tools'), null);
  assert.equal((await act('tools')).phase, 'off');
  assert.equal(workers.length, 0);
  answer = 1;
  const pending = act('tools');
  service.stop();
  await pending;
  assert.equal(workers.length, 0);
  assert.equal((await act('focus')).phase, 'running');
  assert.equal((await act('tools')).mode, 'focus');
  workers[0].emit('message',{count:1,text:'ok'});
  assert.equal((await act('pause')).phase,'paused');
  assert.ok(workers[0].dead);
  await act('resume');
  workers[0].emit('message',{count:300,text:'stale'});
  workers[1].emit('message',{count:2,text:'ok'});
  assert.equal((await act('status')).count,3);
  assert.equal((await act('stop')).phase,'off');
  assert.equal((await act('tools')).mode,'tools');
  service.stop();
  assert.ok(workers.every(w => w.dead));
  assert.equal((await act('check')).phase,'checking');
  workers.at(-1).emit('exit',0);
  assert.equal((await act('status')).phase,'off');
});

test('Approval panel: multi-project terminal badge, hidden/unread dots, two modes, guards and one-shot controls', async t => {
  const executablePath = [process.env.AGY_BENCH_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&fs.existsSync(p));
  const browser = await require('playwright').chromium.launch({headless:true, executablePath});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  const ids = Array.from({length:6},(_,i)=>'12345678-1234-1234-1234-12345678901'+i);
  await page.route('http://127.0.0.1/**',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
  await page.goto('http://127.0.0.1/c/'+ids[0]);
  const row = (icon,i)=>`<section data-sidebar-section-id="project-${i%2}">
    <div data-testid="conversation-row-sidebar" data-selected="${!i}" data-cascade-id="${ids[i]}">
      <a href="/c/${ids[i]}">${icon}</a><svg class="lucide-${icon}"></svg>
      <i ${i===5?'hidden':''} data-testid="${i===4?'status-unread-dot':'attention-dot'}">•</i>
    </div></section>`;
  await page.setContent(`<aside data-testid="conversation-list-sidebar">${['bell','globe','terminal','file','unread','hidden'].map(row).join('')}</aside>
    <main data-testid="conversation-view" data-cascade-id="${ids[0]}"></main>`);
  await page.evaluate(()=>{
    document.hasFocus=()=>false;
    window.hits=[];
    document.addEventListener('click',e=>{
      if(e.target.matches('a,button')){e.preventDefault(); window.hits.push(e.target.textContent);}
    });
  });
  const run=(mode='focus',action='check',target='',stamp='')=>page.evaluate('('+panel.toString()+')(location.origin,...'+JSON.stringify([action,target,mode,stamp])+')');
  const first=await run();
  assert.equal(first.projects,2);
  assert.deepEqual(first.queue,ids.slice(0,4));
  assert.equal((await run('tools','open',ids[2],ids[0])).state,'opened');
  assert.equal((await run('tools','open',ids[5],ids[0])).state,'changed');
  await page.locator('main').evaluate(e=>e.innerHTML=`<div data-testid="interaction-takeover-card">
    <div data-testid="ask-question-header-text"><span data-testid="permission-title">Allow running update_focus?</span></div>
    <label for="yes" data-testid="ask-question-option"><input id="yes" name="choice" type="radio"><span data-testid="ask-question-option-text">Yes, allow this time</span></label>
    <input type="radio" id="no" name="choice"><button data-testid="interaction-continue-button">Submit</button></div>`);
  const choose=await run('focus','scan');
  assert.equal(choose.state,'choose');
  assert.equal((await run('focus','choose',ids[0],choose.stamp)).state,'chosen');
  const ready=await run('focus','scan');
  assert.equal(ready.state,'ready');
  const title=text=>page.locator('[data-testid=permission-title]').evaluate((el,text)=>el.textContent=text,text);
  await title('Allow running update_steps?');
  assert.equal((await run('focus','submit',ids[0],ready.stamp)).state,'changed');
  assert.equal((await run()).state,'ready');
  await title('Allow running run_command?');
  assert.equal((await run()).state,'excluded');
  const cmd=await run('tools','scan');
  assert.equal(cmd.state,'ready');
  assert.equal((await run('tools','submit',ids[0],cmd.stamp)).state,'submitted');
  await page.locator('#no').check();
  assert.equal((await run('tools')).state,'manual');
  await page.locator('#yes').check();
  await title('Allow running ask_question?');
  assert.equal((await run('tools')).state,'manual');
  await title('Approve plan?');
  assert.equal((await run('tools')).state,'manual');
  assert.deepEqual(await page.evaluate(()=>window.hits),['terminal','Submit']);
});

// Exercise the production scheduler with synthetic window results. No sockets, pipes or real controls.
test('Approval queue reserves a conversation across windows, deduplicates and restores home', async () => {
  const source = fs.readFileSync(require.resolve('../src-hub/domains/approval-worker.cjs'),'utf8');
  const events = [];
  let now = 50000;
  const fake = {
    'node:worker_threads':{workerData:{mode:'tools'},parentPort:{postMessage:m=>events.push(m)}},
    'node:timers/promises':{setTimeout:async()=>{}},
    '../../shared/host.cjs':{},
    './approval-panel.cjs':panel
  };
  const ctx = {
    process:{env:{APPDATA:'.'}}, Date:{now:()=>now},
    require:id=>fake[id] || require(id)
  };
  const {tick,clients}=require('node:vm').runInNewContext(
    source.slice(0,source.indexOf('async function main()'))+';({tick,clients})',ctx);
  const calls=[];
  const make = page => {
    const c={page,home:'',visiting:'',current:page,run:async (action,target)=>{
      if (!action) return {current:c.current, state:c.current==='terminal'?'ready':'idle',
        queue:['terminal'],stamp:page+'-stamp',fingerprint:'one-request',name:'test'};
      calls.push([page,action,target]);
      if (action==='open'||action==='restore') { c.current=target; return {state:'opened'}; }
      if (action==='submit') return {state:'submitted'};
      throw Error(action);
    }};
    clients.set(page,c);
    return c;
  };
  const a=make('projectA'), b=make('projectB');
  await tick(a);
  await tick(b);
  assert.deepEqual(calls,[['projectA','open','terminal']]);
  await tick(a);
  assert.equal(events.at(-1).count,1);
  now+=3500;
  b.current='terminal';
  await tick(b);
  await tick(a);
  assert.deepEqual(calls,[['projectA','open','terminal'],['projectA','submit','terminal'],['projectA','restore','projectA']]);
});
