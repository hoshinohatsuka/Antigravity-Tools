'use strict';

/**
 * @file Zero-innerHTML Hub renderer card for the 6th desktop pet:
 * Antigravity-MischiefCat-Pet (Starlight Mischief Tabby).
 * Mounts inside existing #mischief-cat-hub-card under Pets tab.
 */

(function initHubMischiefCat(global) {
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function createHubMischiefCat(opts = {}) {
    const { api, applyState, toast } = opts;
    let built = false;
    const refs = {};

    async function runAction(action, payload, msg) {
      const next = await api.mischiefCatAction(action, payload);
      if (next && typeof applyState === 'function') applyState(next);
      if (msg && typeof toast === 'function') toast(msg);
      return next;
    }

    function ensureCard() {
      const card = document.getElementById('mischief-cat-hub-card');
      if (built || !card) return;
      built = true;

      const head = el('div', 'row-between');
      head.append(
        el('h2', '', '🍊 星海捣蛋小橘猫（DesktopGoose 净室重构版 · 原创角色）'),
        refs.badge = el('span', 'badge', '已关闭')
      );

      const intro = el(
        'p',
        'hint',
        '100% 原创橘猫精灵与安全多窗池，零闭源 DLL/计划任务/锁鼠钩子；默认开启温和陪伴，仅在打开「整蛊开关」后定时拖拽真实便签/梗图弹窗并追逐真实光标（可按 Alt+Shift+E 或悬停长按 ESC 2 秒随时放逐）。'
      );

      const mainRow = el('label', 'toggle');
      const mainSpan = el('span', '', '🐾 启用第 6 桌宠「星海捣蛋小橘猫」（同屏共存）');
      refs.enabled = el('input');
      refs.enabled.type = 'checkbox';
      refs.enabled.onchange = () => void runAction('toggle', { enabled: refs.enabled.checked }, refs.enabled.checked ? '已唤醒星海捣蛋小橘猫 🍊' : '已让小橘猫回星海休息');
      mainRow.append(mainSpan, refs.enabled);

      const mischiefRow = el('label', 'toggle');
      const mischiefSpan = el('span', '', '😈 整蛊开关（默认关闭：开启后定时从屏边拽出真实弹窗 & 追逐真实光标）');
      refs.mischief = el('input');
      refs.mischief.type = 'checkbox';
      refs.mischief.onchange = () => void runAction('setConfig', { mischiefEnabled: refs.mischief.checked }, refs.mischief.checked ? '😈 小橘猫已切换至整蛊模式！' : '🕊️ 已切回温和陪伴模式');
      mischiefRow.append(mischiefSpan, refs.mischief);

      const flagsGrid = el('div', 'grid two');
      flagsGrid.style.marginTop = '8px';
      const toggles = [
        ['pawprints', 'pawprintsEnabled', '🐾 星尘小肉垫脚印'],
        ['sound', 'soundEnabled', '🔊 合成萌猫音效 (WebAudio)'],
        ['dnd', 'doNotDisturb', '🔕 会议勿扰（暂停自动整蛊）'],
        ['jailed', 'jailed', '📦 瓦楞纸箱禁闭笼（探头反思）'],
        ['realCursorSteal', 'realCursorSteal', '😈 真实抢鼠标 (最长 2.5s · 甩开即脱困)'],
      ];
      for (const [key, field, label] of toggles) {
        const lbl = el('label', 'toggle compact');
        const inp = el('input');
        inp.type = 'checkbox';
        inp.onchange = () => {
          if (field === 'jailed') void runAction('toggleJail', { jailed: inp.checked });
          else void runAction('setConfig', { [field]: inp.checked });
        };
        lbl.append(el('span', '', label), inp);
        refs[key] = inp;
        flagsGrid.append(lbl);
      }

      const slidersGrid = el('div', 'grid two');
      slidersGrid.style.marginTop = '8px';

      const maxBox = el('label', 'field');
      refs.maxPopupsLabel = el('span', '', '同屏弹窗上限：3 个');
      refs.maxPopups = el('input');
      refs.maxPopups.type = 'range';
      refs.maxPopups.min = '1';
      refs.maxPopups.max = '6';
      refs.maxPopups.step = '1';
      refs.maxPopups.onchange = () => void runAction('setConfig', { maxPopups: Number(refs.maxPopups.value) });
      maxBox.append(refs.maxPopupsLabel, refs.maxPopups);

      const intBox = el('label', 'field');
      refs.intervalLabel = el('span', '', '整蛊触发间隔：45 秒');
      refs.interval = el('input');
      refs.interval.type = 'range';
      refs.interval.min = '15';
      refs.interval.max = '180';
      refs.interval.step = '5';
      refs.interval.onchange = () => void runAction('setConfig', { mischiefIntervalSec: Number(refs.interval.value) });
      intBox.append(refs.intervalLabel, refs.interval);
      slidersGrid.append(maxBox, intBox);

      const styleGrid = el('div', 'grid three');
      styleGrid.style.marginTop = '8px';

      const sizeBox = el('label', 'field');
      sizeBox.append(el('span', '', '小橘猫尺寸'));
      refs.size = el('select');
      for (const [v, t] of [['140', '小巧 140px'], ['180', '标准 180px'], ['220', '大号 220px']]) {
        const o = el('option', '', t);
        o.value = v;
        refs.size.append(o);
      }
      refs.size.onchange = () => void runAction('setConfig', { sizePx: Number(refs.size.value) });
      sizeBox.append(refs.size);

      const hatBox = el('label', 'field');
      hatBox.append(el('span', '', '头顶小帽子'));
      refs.hat = el('select');
      for (const [v, t] of [
        ['none', '原生态金星发夹'],
        ['star_beret', '🌟 星海贝雷帽'],
        ['astro_helmet', '🪐 宇航员透明罩'],
        ['royal_crown', '👑 小橘皇冠'],
        ['ribbon_bow', '🎀 樱粉蝴蝶结'],
        ['santa_hat', '🎄 圣诞绒绒帽'],
      ]) {
        const o = el('option', '', t);
        o.value = v;
        refs.hat.append(o);
      }
      refs.hat.onchange = () => void runAction('setHat', { hatId: refs.hat.value });
      hatBox.append(refs.hat);

      const toyBox = el('label', 'field');
      toyBox.append(el('span', '', '桌面玩具箱'));
      refs.toy = el('select');
      for (const [v, t] of [
        ['none', '自由漫步（收起玩具）'],
        ['ball', '🧶 弹力毛线球'],
        ['stick', '🪶 逗猫棒'],
        ['laser', '🔴 激光红点'],
        ['bed', '🛏️ 午睡小窝（安静趴窝）'],
      ]) {
        const o = el('option', '', t);
        o.value = v;
        refs.toy.append(o);
      }
      refs.toy.onchange = () => void runAction('setToy', { activeToy: refs.toy.value });
      toyBox.append(refs.toy);
      styleGrid.append(sizeBox, hatBox, toyBox);

      const nameRow = el('div', 'row');
      nameRow.style.marginTop = '8px';
      nameRow.style.gap = '6px';
      nameRow.style.flexWrap = 'wrap';
      refs.nameInput = el('input');
      refs.nameInput.type = 'text';
      refs.nameInput.maxLength = 20;
      refs.nameInput.placeholder = '自定义名牌昵称（如：星海小橘，留空隐藏）';
      refs.nameColor = el('input');
      refs.nameColor.type = 'color';
      refs.nameColor.value = '#ff9e44';
      const saveNameBtn = el('button', 'btn btn-sm', '💾 保存名牌');
      saveNameBtn.type = 'button';
      saveNameBtn.onclick = () => void runAction('setNameTag', { nameTag: refs.nameInput.value, nameTagColor: refs.nameColor.value }, '已更新名牌 🏷️');
      nameRow.append(refs.nameInput, refs.nameColor, saveNameBtn);

      const actionsRow = el('div', 'row');
      actionsRow.style.marginTop = '10px';
      actionsRow.style.flexWrap = 'wrap';
      actionsRow.style.gap = '6px';
      const btns = [
        ['📝 拽一条便签', () => runAction('dragNote', {}, '小橘去屏边拽便签了！')],
        ['🖼️ 拽一张橘猫梗图', () => runAction('dragMeme', {}, '小橘去拽程序员梗图了！')],
        ['🖱️ 触发追光标', () => runAction('cursorPrank', {}, '瞄准光标冲鸭——🐾')],
        ['🧹 一键清空弹窗', () => runAction('clearPopups', {}, '已清空全部桌面弹窗')],
        ['🐟 撒星光小鱼干', () => runAction('feedCrumbs', {}, '投喂了星光小鱼干 🐟')],
        ['🐱 呼唤喵一声', () => runAction('meow')],
        ['🎉 星尘礼花放逐', () => runAction('banish', {}, '星尘礼花放逐小橘猫~')],
      ];
      for (const [label, fn] of btns) {
        const b = el('button', 'btn btn-sm', label);
        b.type = 'button';
        b.onclick = () => void fn();
        actionsRow.append(b);
      }

      const customRow = el('div', 'row');
      customRow.style.marginTop = '8px';
      customRow.style.gap = '6px';
      customRow.style.flexWrap = 'wrap';
      const pickCustomBtn = el('button', 'btn btn-sm', '📂 选择自定义梗图/便签目录');
      pickCustomBtn.type = 'button';
      pickCustomBtn.onclick = () => void runAction('pickCustomAssetsDir', {}, '已更新自定义梗图/便签目录');
      const openCustomBtn = el('button', 'btn btn-sm', '打开目录');
      openCustomBtn.type = 'button';
      openCustomBtn.onclick = () => void runAction('openCustomAssetsDir');
      refs.customHint = el('span', 'hint', '支持子目录 notes/*.txt 与 memes/*.{png,jpg,webp,gif}');
      customRow.append(pickCustomBtn, openCustomBtn, refs.customHint);

      card.append(head, intro, mainRow, mischiefRow, flagsGrid, slidersGrid, styleGrid, nameRow, actionsRow, customRow);
    }

    function render(data) {
      ensureCard();
      if (!built || !data) return;
      const pet = data.mischiefCatPet || {};
      const enabled = Boolean(data.hub?.mischiefCatPetEnabled ?? pet.enabled);
      refs.enabled.checked = enabled;
      refs.mischief.checked = Boolean(pet.mischiefEnabled);
      refs.pawprints.checked = pet.pawprintsEnabled !== false;
      refs.sound.checked = pet.soundEnabled !== false;
      refs.dnd.checked = Boolean(pet.doNotDisturb);
      refs.jailed.checked = Boolean(pet.jailed);
      if (refs.realCursorSteal) {
        refs.realCursorSteal.checked = Boolean(pet.realCursorSteal);
      }
      refs.maxPopups.value = String(pet.maxPopups || 3);
      refs.maxPopupsLabel.textContent = `同屏弹窗上限：${pet.maxPopups || 3} 个（当前活跃 ${pet.activePopups || 0}）`;
      refs.interval.value = String(pet.mischiefIntervalSec || 45);
      refs.intervalLabel.textContent = `整蛊触发间隔：${pet.mischiefIntervalSec || 45} 秒`;
      refs.size.value = String(pet.sizePx || 180);
      refs.hat.value = pet.hatId || 'none';
      refs.toy.value = pet.activeToy || 'none';
      if (document.activeElement !== refs.nameInput) {
        refs.nameInput.value = pet.nameTag || '';
      }
      if (pet.nameTagColor) refs.nameColor.value = pet.nameTagColor;

      if (!enabled) {
        refs.badge.textContent = '已关闭';
      } else if (pet.jailed) {
        refs.badge.textContent = '📦 纸箱禁闭中';
      } else if (pet.mischiefEnabled && !pet.doNotDisturb) {
        refs.badge.textContent = `😈 整蛊已开 · 弹窗 ${pet.activePopups || 0}/${pet.maxPopups || 3}`;
      } else {
        refs.badge.textContent = '🕊️ 温和陪伴中';
      }

      if (pet.customAssetsDir) {
        refs.customHint.textContent = `自定义目录：${pet.customAssetsDir}`;
      }
    }

    return { render };
  }

  global.AgyHubMischiefCat = { createHubMischiefCat };
})(window);
