'use strict';
(() => {
  const get = name => document.getElementById('approval-' + name);
  const mode = get('mode');
  function explain() {
    get('scope').textContent = mode.value === 'tools'
      ? '可批准命令、文件删除、网络、子代理与电脑操作。部分授权覆盖整个任务。请仅在所有项目可信时启用。'
      : '只批准 update_focus 和 update_steps，其他工具留给你确认。';
  }
  mode.onchange = explain;
  explain();
  let seq = 0;
  async function update(action) {
    const ticket = ++seq;
    try {
      const s = await window.toolsApi.approval(action);
      if (!s || seq !== ticket) return;
      const paused = s.phase === 'paused';
      const off = s.phase === 'off';
      if (s.mode && s.mode !== 'check') mode.value = s.mode;
      explain();
      mode.disabled = get('start').disabled = get('check').disabled = !off || !s.supported;
      get('pause').disabled = !paused && s.phase !== 'running';
      get('pause').textContent = paused ? '继续' : '暂停';
      get('pause').onclick = () => update(paused ? 'resume' : 'pause');
      get('stop').disabled = off;
      get('state').textContent = ({off:'已关闭',running:'后台运行',paused:'已暂停',confirming:'等待确认',checking:'检测中'})[s.phase];
      get('summary').textContent = s.supported
        ? '已点击批准 ' + s.count + ' 次 · ' + (s.events[0] || '尚未启动')
        : '当前系统暂不支持进程归属验证，自动审批已禁用。';
      get('events').replaceChildren(...s.events.map(text => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
      }));
    } catch {
      if (ticket === seq) get('summary').textContent = '连接失败，请重新打开控制台。';
    }
  }
  get('start').onclick = () => update(mode.value);
  for (const id of ['stop','check']) get(id).onclick = () => update(id);
  const panel = get('card').closest('[data-panel]');
  const refresh = () => { if (!panel.hidden && !document.hidden) update('status'); };
  new MutationObserver(refresh).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  setInterval(refresh, 1500);
  update('status');
})();
