// 此函数由助手在已核实的本机主界面执行。所有操作都限定在应用的控件内。
module.exports = function panel(origin,action,target,mode,expected){
  if(window!==window.top || location.origin!==origin)return {state:'wrongPage'};
  const t=id=>'[data-testid="'+id+'"]';
  const visible=e=>e?.isConnected && e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
    e.getClientRects().length && !e.closest('[inert],[hidden],[aria-hidden="true"]');
  const all=(e,sel)=>e?[...e.querySelectorAll(sel)].filter(visible):[];
  const one=(e,sel)=>{const a=all(e,sel);return a.length===1?a[0]:null};
  const text=e=>(e?.textContent||'').replace(/\s+/g,' ').trim();
  const enabled=e=>visible(e)&&!e.matches(':disabled,[aria-disabled="true"]')&&!e.closest('[aria-busy="true"]');
  const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const rows=all(document,t('conversation-list-sidebar')+' '+t('conversation-row-sidebar'))
    .filter(r=>uuid.test(r.dataset.cascadeId));
  const id=r=>r.dataset.cascadeId;
  // 图形随工具类型变化。普通未读用另一种标记，只有 attention-dot 表示待处理。
  // Includes the terminal glyph; ordinary status-unread-dot is not actionable.
  const pending=r=>all(r,t('attention-dot')).length > 0;
  const queue=[...new Set(rows.filter(pending).map(id))];
  const current=location.pathname.match(/^\/c\/([0-9a-f-]{36})\/?$/i)?.[1]||'';
  const row=rows.find(r=>id(r)===current && r.dataset.selected==='true');
  const views=all(document,t('conversation-view'));
  const view=views.find(v=>v.dataset.cascadeId===current);
  const foreground=document.hasFocus();
  const projects=new Set(rows.map(r=>r.closest('[data-sidebar-section-id]')?.dataset.sidebarSectionId).filter(Boolean)).size;
  const base={current,queue,foreground,projects,rows:new Set(rows.map(id)).size};
  const result=(state,data={})=>({...base,state,...data});
  const key=Symbol.for('antigravity-bell.idle.v2');
  if(action!=='check'){
    if(!document[key]){
      const ctrl=new AbortController();
      const guard=document[key]={last:performance.now(),ctrl,ids:new WeakMap(),seq:0};
      const mark=e=>{if(e.isTrusted)guard.last=performance.now()};
      for(const event of ['pointerdown','pointermove','keydown','wheel','input','compositionstart'])
        document.addEventListener(event,mark,{passive:true,capture:true,signal:ctrl.signal});
      window.addEventListener('focus',mark,{signal:ctrl.signal});
    }
    const g=document[key];
    clearTimeout(g.timer);
    g.timer=setTimeout(()=>{g.ctrl.abort();delete document[key]},30000);
  }
  const busy=()=> (document.hasFocus() && performance.now()-(document[key]?.last??0)<8000 ||
    all(document,'[contenteditable="true"]').some(e=>(e.textContent||'').trim())) ||
    all(document,'[role="dialog"],[aria-modal="true"],[role="menu"]').length>0;
  if(action!=='check' && busy())return result('paused');
  const home=!current && /^\/(?:new\/?)?$/.test(location.pathname) && !views.length &&
    !all(document,'[contenteditable="true"]').some(e=>(e.textContent||'').trim());
  if(!home && !row && !view)return result('noConversation');
  if(action==='open'||action==='restore'){
    if(!home && !view)return result('changed');
    const dest=rows.find(r=>id(r)===target && (action==='restore'||pending(r)));
    const link=dest && one(dest,'a[href="/c/'+target+'"]');
    if(current!==expected||!enabled(link)||busy()||link.target==='_blank')return result('changed');
    link.click();
    return result('opened');
  }

  const full=mode==='tools'||mode==='check';
  const isPlan=s=>/(?:\b(?:approve|proceed|execute|run|implement|start|review|accept|follow|apply|confirm|begin|continue|submit|exit)\b.{0,48}\bplan\b|\bplan\b.{0,30}\b(?:approval|execution|confirmation|implementation)\b|(?:批准|确认|执行|实施|开始|接受|通过|按|退出).{0,12}(?:计划|方案)|(?:计划|方案).{0,12}(?:执行|审批|确认|实施)|\bgrill\s*me\b)/i.test(s.replace(/[_-]/g,' '));
  const guarded=e=>e.closest('[data-testid*="plan-review"],[data-testid*="plan-approval"],[data-testid*="plan-confirm"],[data-testid*="artifact-review"],[data-testid*="grill-me"],[data-testid="user-message"],[data-testid="planner-response-text"],[contenteditable="true"],pre,code') ||
    e.querySelector('[data-testid*="plan-review"],[data-testid*="plan-approval"],[data-testid*="plan-confirm"],[data-testid*="grill-me"]');
  const once=s=>/^(?:Yes, allow(?: this time| this download| for this task| downloads from .{1,255} for this run)?|Allow (?:once|this time)|(?:是[，,]\s*)?(?:仅允许这一次|允许此次|本次允许|仅允许本次|允许一次|仅本次允许|允许本次下载|允许此次下载))$/i.test(s);
  const titleText=c=>text(one(c,t('permission-title')));
  const isHuman=c=>!!c.querySelector(t('ask-question-header-text')) && !c.querySelector(t('permission-title'));
  const manual=c=>[...c.querySelectorAll('textarea:not([data-testid="permission-target-editor"])')].some(e=>e.value.trim()) ||
    !!c.querySelector('input[type=radio][value="__write_in__"]:checked');
  let found=null, hold='';
  const consider=(el,scope,name,radio=null)=>{
    if(found||!enabled(el)||guarded(scope)||manual(scope))return;
    const outer=scope.closest(t('interaction-takeover-card'));
    if(outer&&(isHuman(outer)||manual(outer)||guarded(outer)||isPlan(titleText(outer))))return;
    if(isPlan(titleText(scope))||isPlan(text(el)))return;
    const g=document[key];
    if(g&&!g.ids.has(el))g.ids.set(el,++g.seq);
    // 只传回摘要和控件标识，命令、路径、网址和会话正文不写入日志。
    const signature=[text(scope),...Array.from(scope.querySelectorAll('textarea'),e=>e.value)].join('|');
    let hash=2166136261;
    for(let n=0;n<signature.length;n++)hash=Math.imul(hash^signature.charCodeAt(n),16777619);
    const fingerprint=[current,name,hash>>>0].join('|');
    const stamp=[fingerprint,g?.ids.get(el),radio?.id||''].join('|');
    found={el,scope,name,stamp,radio,fingerprint};
  };
  if(view){
    for(const c of all(view,t('interaction-takeover-card'))){
      if(guarded(c)||isHuman(c)||isPlan(titleText(c))||manual(c)){hold='manual';continue}
      const title=one(c,t('ask-question-header-text')+' '+t('permission-title'));
      if(!title)continue;
      const tool=/^Allow running ([a-zA-Z0-9_.-]{1,100})\?$/.exec(text(title))?.[1];
      if(/^(?:ask_question|grill_me|request_user_input|notify_user|exit_plan_mode|proceed_with_plan)$/i.test(tool||'')){
        hold='manual';continue;
      }
      if(!full&&!['update_focus','update_steps'].includes(tool)){hold='excluded';continue}
      const options=all(c,'label'+t('ask-question-option')).filter(l=>once(text(one(l,t('ask-question-option-text')))));
      const radio=options.length===1 && options[0].querySelector('input[type=radio]');
      const submit=one(c,'button'+t('interaction-continue-button'));
      const picked=c.querySelector('input[type=radio]:checked');
      if(!radio||radio.disabled||!radio.id||options[0].htmlFor!==radio.id||
          !submit||!/^(?:Submit|提交)\s*↵?$/i.test(text(submit))){hold='unknown';continue}
      if(picked&&picked!==radio){hold='manual';continue}
      if(!radio.checked || c.querySelectorAll('input[type=radio]:checked').length===1)
        consider(radio.checked?submit:options[0],c,tool||'权限请求',radio);
    }
    if(full){
      for(const c of all(view,t('inline-permission-card'))){
        if(!c.hasAttribute('data-permission-action')||isPlan(text(c).slice(0,200))||isHuman(c))continue;
        const button=one(c,'button'+t('inline-permission-scope-1'));
        if(button&&one(c,'button'+t('inline-permission-deny')))consider(button,c,'内嵌权限');
      }
      for(const b of all(view,'button[aria-label="Confirm Browser Interaction"],button[aria-label="确认浏览器交互"]')){
        const group=b.parentElement;
        if(/^(Confirm|确认)$/.test(text(b)) && all(group,'button').some(d=>/^(Deny|拒绝)$/.test(text(d))))
          consider(b,group.parentElement,'浏览器操作');
      }
      for(const card of all(view,t('computer-confirmation-card'))){
        if(isPlan(text(card)) || card.querySelector(t('computer-confirmation-take-over')))continue;
        const button=one(card,'button'+t('computer-confirmation-approve'));
        if(button && one(card,'button'+t('computer-confirmation-deny')))consider(button,card,'应用内电脑操作确认');
      }
      for(const b of all(view,'button'+t('subagent-approve'))){
        const deny=one(b.parentElement,'button'+t('subagent-deny'));
        if(deny && uuid.test(b.dataset.cascadeId)&&deny.dataset.cascadeId===b.dataset.cascadeId&&
            /^(Approve|批准|允许)$/.test(text(b)))consider(b,b.parentElement,'子代理权限');
      }
    }
  }
  if(found){
    if(!queue.includes(current))queue.unshift(current);
    const {el,scope,name,stamp,radio}=found;
    const selecting=radio&&!radio.checked;
    if(action==='scan'||action==='check')return result(selecting?'choose':'ready',{name,stamp,fingerprint:found.fingerprint});
    if(target!==current || expected!==stamp || !view.contains(el) || busy() || manual(scope) || !enabled(el))
      return result('changed');
    if(action==='choose'&&selecting){el.click();return result('chosen',{name,stamp})}
    if(action==='submit'&&!selecting){el.click();return result('submitted',{name,stamp})}
    return result('changed');
  }
  return result(hold || (queue.includes(current)?'loading':'idle'));
}

