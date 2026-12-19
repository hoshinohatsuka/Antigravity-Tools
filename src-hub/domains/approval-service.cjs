'use strict';
const path = require('node:path');
const { Worker } = require('node:worker_threads');

module.exports = function registerApproval({ ipcMain, trustedHub, dialog, platform = process.platform,
  launch = mode => new Worker(path.join(__dirname, 'approval-worker.cjs'), { workerData: { mode } }) }) {
  let worker, generation = 0, mode = '', phase = 'off', count = 0;
  const events = [];
  const snapshot = () => ({ phase, mode, count, events: events.slice(), supported: platform === 'win32' });
  function record(text) {
    events.unshift(new Date().toLocaleTimeString('zh-CN', { hour12: false }) + ' · ' + text);
    events.length = Math.min(20, events.length);
  }
  function stop(paused = false) {
    generation++;
    const old = worker;
    worker = null;
    if (old) old.terminate().catch(() => {});
    phase = paused ? 'paused' : 'off';
    if (!paused) mode = '';
    record(paused ? '已暂停' : '已停止');
  }
  function start(next, resume) {
    const token = ++generation;
    if (!resume) count = 0;
    const previous = count;
    mode = next;
    phase = next === 'check' ? 'checking' : 'running';
    record('正在验证 Antigravity 窗口');
    try {
      worker = launch(next);
      worker.on('message', msg => {
        if (generation !== token) return;
        count = previous + msg.count;
        record(msg.text);
      });
      worker.on('error', () => {
        if (generation === token) record('助手运行异常，已停止');
      });
      worker.once('exit', () => {
        if (generation !== token) return;
        worker = null;
        phase = 'off';
        mode = '';
      });
    } catch {
      stop();
      record('无法启动审批线程');
    }
  }
  ipcMain.handle('tools:approval', async (event, action) => {
    if (!trustedHub(event) || event.senderFrame !== event.sender.mainFrame) return null;
    if (platform !== 'win32' || action === 'status') return snapshot();
    if (action === 'stop') stop();
    else if (action === 'pause' && phase === 'running') stop(true);
    else if (action === 'resume' && phase === 'paused') start(mode, true);
    else if (phase === 'off' && action === 'check') start('check', false);
    else if (phase === 'off' && ['focus', 'tools'].includes(action)) {
      const token = ++generation;
      phase = 'confirming';
      try {
        const { response } = await dialog.showMessageBox({
          type: 'warning', buttons: ['取消', '确认启动'], defaultId: 0, cancelId: 0,
          message: action === 'tools' ? '在所有已加载项目中启用后台审批？' : '在所有已加载项目中自动批准进度更新？',
          detail: (action === 'tools'
            ? '可批准终端命令、文件修改或删除、网络访问、子代理及浏览器和电脑操作，不审查具体参数。部分授权持续整个任务或下载批次。请只在全部项目可信时启用。'
            : '仅允许 update_focus 和 update_steps。') +
            ' 助手会切换会话，关闭主窗口后仍在托盘运行。停止无法撤销已提交的操作。'
        });
        if (token === generation && response === 1 && trustedHub(event)) start(action, false);
      } finally {
        if (generation === token) phase = 'off';
      }
    }
    return snapshot();
  });
  return { stop };
};
