/**
 * @file Hub panel UI module for the 4th independent desktop pet (`Antigravity Hakimi 3D`).
 * Strictly uses safe DOM creation (`createElement` + `textContent`) with zero dynamic `innerHTML`.
 */
(() => {
  const PET_SIZES = [75, 90, 100, 115, 130, 150];
  const HOST_STATES = [
    ['idle', '😴 待机 (idle)'],
    ['think', '💭 思考 (think)'],
    ['type', '⌨️ 敲码 (type)'],
    ['done', '🎉 完成 (done)'],
  ];

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = String(text);
    return el;
  }

  function createHubHakimi3DPet(ctx = {}) {
    const { api, applyState, toast } = ctx;
    let built = false;
    let statusBadge = null;
    let soundCheckbox = null;
    let sizeBtns = new Map();
    let busyAction = false;

    async function runAction(fn, okToast) {
      if (busyAction || !api?.hakimi3dPetAction) return;
      busyAction = true;
      try {
        const res = await fn();
        if (res && applyState) applyState(res);
        if (okToast && toast) toast(okToast);
      } catch (err) {
        if (toast) toast(err?.message || '操作失败');
      } finally {
        busyAction = false;
      }
    }

    function ensureBuilt(host) {
      if (built || !host) return;
      built = true;
      host.textContent = '';

      const head = createEl('div', 'row-between');
      const title = createEl('h2', '', '🧊 哈基米 3D 骨骼桌宠 · Hakimi.glb');
      statusBadge = createEl('span', 'badge', '已关闭');
      head.append(title, statusBadge);

      const hint = createEl(
        'p',
        'hint',
        '独立第 4 桌宠（4 态 3D 骨骼：idle / think / type / lift + 光标追视 + 悬浮紫色配额云），支持从宿主内 Muse 小舞台长按 300ms 直接拖出到桌面，右键可切换 6 档缩放与互动动作。'
      );

      const actRow = createEl('div', 'row');
      actRow.style.flexWrap = 'wrap';
      actRow.style.marginTop = '8px';
      const actionDefs = [
        ['summon', '📍 召唤到桌面', () => api.hakimi3dPetAction('summon'), '已召唤 3D 哈基米到桌面'],
        ['dock', '🧲 召回停靠位', () => api.hakimi3dPetAction('return-to-dock'), '正在召回停靠位'],
        ['meow', '😺 叫一声 (喵~)', () => api.hakimi3dPetAction('action', { id: 'meow' }), '喵呜~'],
        ['cover', '🙈 捂脸反应', () => api.hakimi3dPetAction('action', { id: 'cover' }), '已触发捂脸反应'],
        ['nose_fan', '💨 呼呼扇风', () => api.hakimi3dPetAction('action', { id: 'nose_fan' }), '已触发呼呼扇风'],
        ['blep', '😜 吐舌 (blep)', () => api.hakimi3dPetAction('action', { id: 'blep' }), '略~ 😜'],
      ];
      for (const [id, label, handler, msg] of actionDefs) {
        const btn = createEl('button', id === 'summon' ? 'btn-primary btn-sm' : 'btn-sm', label);
        btn.type = 'button';
        btn.dataset.h3dAction = id;
        btn.onclick = () => runAction(handler, msg);
        actRow.appendChild(btn);
      }

      const soundLabel = createEl('label', 'toggle compact');
      soundLabel.style.marginTop = '10px';
      const soundSpan = createEl('span', '', '🔊 开启哈基米 3D 语音播报');
      soundCheckbox = createEl('input');
      soundCheckbox.type = 'checkbox';
      soundCheckbox.id = 'hakimi3d-sound-toggle';
      soundCheckbox.onchange = (e) => {
        runAction(() => api.hakimi3dPetAction('set-sound', { enabled: e.target.checked }));
      };
      soundLabel.append(soundSpan, soundCheckbox);

      const sizeLbl = createEl('label', 'sub-label', '📏 桌宠缩放尺寸');
      sizeLbl.style.marginTop = '8px';
      const sizeRow = createEl('div', 'row');
      sizeRow.style.flexWrap = 'wrap';
      for (const pct of PET_SIZES) {
        const btn = createEl('button', 'btn-sm', `${pct}%`);
        btn.type = 'button';
        btn.dataset.h3dSize = String(pct);
        btn.onclick = () => runAction(() => api.hakimi3dPetAction('set-size', { size: pct }), `已设置 3D 哈基米缩放为 ${pct}%`);
        sizeBtns.set(pct, btn);
        sizeRow.appendChild(btn);
      }

      const stateLbl = createEl('label', 'sub-label', '🎬 实时姿态联动测试');
      stateLbl.style.marginTop = '8px';
      const stateRow = createEl('div', 'row');
      stateRow.style.flexWrap = 'wrap';
      for (const [stKey, stLabel] of HOST_STATES) {
        const btn = createEl('button', 'btn-sm', stLabel);
        btn.type = 'button';
        btn.dataset.h3dState = stKey;
        btn.onclick = () => runAction(() => api.hakimi3dPetAction('set-host-state', { state: stKey }));
        stateRow.appendChild(btn);
      }

      host.append(head, hint, actRow, soundLabel, sizeLbl, sizeRow, stateLbl, stateRow);
    }

    function render(data) {
      const host = document.getElementById('hakimi3d-pet-hub-card');
      if (!host || !data) return;
      ensureBuilt(host);

      const h3 = data.hakimi3dPet || {};
      const enabled = Boolean(data.hub?.hakimi3dPetEnabled ?? h3.enabled);
      const topToggle = document.getElementById('pet-hakimi3d-enabled');
      if (topToggle) topToggle.checked = enabled;

      if (soundCheckbox) soundCheckbox.checked = h3.soundEnabled !== false;

      if (statusBadge) {
        if (!h3.hasGlbModel) {
          statusBadge.textContent = '缺少 Hakimi.glb';
        } else if (!enabled) {
          statusBadge.textContent = '已关闭';
        } else if (h3.running && h3.visible) {
          statusBadge.textContent = `运行中 · ${h3.phase || 'desktop'} / ${h3.state || 'idle'}`;
        } else {
          statusBadge.textContent = `停靠待命 · ${h3.phase || 'dock'}`;
        }
      }

      const curSize = Number(h3.petSize || 100);
      for (const [pct, btn] of sizeBtns.entries()) {
        btn.className = pct === curSize ? 'btn-primary btn-sm' : 'btn-sm';
        btn.setAttribute('aria-pressed', String(pct === curSize));
      }
    }

    return { render };
  }

  window.AgyHubHakimi3DPet = { createHubHakimi3DPet };
})();
