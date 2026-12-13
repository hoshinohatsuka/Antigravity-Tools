'use strict';

/**
 * @file Zero-innerHTML 6-tab companion quick panel renderer for Antigravity-HakimiLoop-Pet.
 * Uses pure DOM builders, incremental updates to protect IME/input focus, and IPC via hakimiLoopBridge.
 */

(function initHakimiQuickPanel(global) {
  const IS_PANEL_VIEW = new URLSearchParams(global.location.search).get('view') === 'panel';
  if (!IS_PANEL_VIEW) return;

  const I18N = global.HAKIMI_I18N || null;
  const DB = global.HAKIMI_DIALOGUE || null;
  const bridge = global.hakimiLoopBridge;

  let state = { care: {} };
  let constants = {
    GROWTH_STAGES: [],
    BOND_RANKS: [],
    SNACKS: {},
    ACCESSORIES: [],
    DAILY_QUESTS: [],
    EASTER_EGGS: [],
    VALID_PRESETS: ['crystal', 'velvet', 'aurora'],
  };
  let manifest = null;
  let quotaInfo = null;
  let activeTab = new URLSearchParams(global.location.search).get('tab') || 'care';
  let activeEggCat = 'all';
  let showClipsDrawer = false;
  let spellDraft = '';

  const qpBody = document.getElementById('qp-body');
  const qpAff = document.getElementById('qp-aff');
  const qpRank = document.getElementById('qp-rank');
  const qpName = document.getElementById('qp-name');
  const qpEmblem = document.getElementById('qp-emblem');
  const qpAffPill = document.getElementById('qp-aff-pill');
  const qpClose = document.getElementById('qp-close');

  document.body.classList.add('panel-only');

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function svgEl(paths, size = 14) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    for (const d of paths) {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    return svg;
  }

  function curLang() {
    return I18N ? I18N.normLang(state?.language) : 'zh-CN';
  }

  function tt(keyPath, vars) {
    return I18N ? I18N.t(curLang(), keyPath, vars) : keyPath;
  }

  function localizeEggItem(egg) {
    return I18N ? I18N.localizeEgg(egg, curLang()) : egg;
  }

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function applyMaterialAttrs(s) {
    const root = document.documentElement;
    if (!root) return;
    root.dataset.ghPreset = ['crystal', 'velvet', 'aurora'].includes(s?.themePreset) ? s.themePreset : 'crystal';
    root.dataset.ghTexture = s?.textureEnabled === false ? '0' : '1';
    root.dataset.ghSpecular = s?.specularGlow === false ? '0' : '1';
  }

  function getGrowthInfo(exp) {
    const val = Math.max(0, Number(exp) || 0);
    const stages = constants.GROWTH_STAGES || [];
    const fallback = { stage: 1, name: '星尘幼猫', minExp: 0, perk: '' };
    if (!stages.length) return { lv: 1, stage: fallback, exp: val, nextMin: 60, pct: 0 };
    let idx = 0;
    for (let i = 0; i < stages.length; i += 1) {
      if (val >= stages[i].minExp) idx = i;
    }
    const cur = stages[idx];
    const next = stages[idx + 1];
    const i18nStages = tt('growthStages');
    const loc = Array.isArray(i18nStages) && i18nStages[idx] ? i18nStages[idx] : cur;
    const pct = next
      ? Math.min(100, Math.max(0, Math.round(((val - cur.minExp) / Math.max(1, next.minExp - cur.minExp)) * 100)))
      : 100;
    return {
      lv: cur.stage,
      stage: { ...cur, name: loc.name || cur.name, perk: loc.perk || cur.perk },
      exp: val,
      nextMin: next ? next.minExp : cur.minExp,
      pct,
    };
  }

  function getBondRank(aff) {
    const a = Number(aff) || 0;
    const ranks = constants.BOND_RANKS || [];
    if (!ranks.length) return { lv: 1, name: '初遇星尘', pct: 0, aff: a };
    let idx = 0;
    for (let i = 0; i < ranks.length; i += 1) {
      if (a >= ranks[i].min) idx = i;
    }
    const cur = ranks[idx];
    const span = Math.max(1, cur.next - cur.min);
    const pct = cur.lv >= 5 ? 100 : Math.min(100, Math.round(((a - cur.min) / span) * 100));
    const names = tt('bondRanks');
    return { ...cur, name: (Array.isArray(names) && names[idx]) || cur.name, pct, aff: a };
  }

  function getMoodStatus(care) {
    const mood = Number(care?.mood ?? 86);
    if (mood >= 80) return { label: tt('care.moodGreat'), color: '#6ee7b7' };
    if (mood >= 50) return { label: tt('care.moodOk'), color: '#fde68a' };
    return { label: tt('care.moodLow'), color: '#fda4af' };
  }

  function updateHeaderChrome() {
    const lang = curLang();
    if (document.documentElement) document.documentElement.lang = lang;
    if (DB && typeof DB.setLang === 'function') DB.setLang(lang);
    if (qpName) qpName.textContent = tt('sidebar.hakimi');
    if (qpAff) qpAff.textContent = String(state?.affinity || 0);
    if (qpRank) {
      const g = getGrowthInfo(state?.care?.exp || 0);
      qpRank.textContent = `Lv.${g.lv}`;
    }
    document.querySelectorAll('.qp-tab').forEach((tabEl) => {
      const key = tabEl.dataset.tab;
      if (key) {
        tabEl.textContent = tt('tabs.' + key);
        tabEl.classList.toggle('active', key === activeTab);
      }
    });
  }

  function makeBar(pct, background) {
    const bar = el('div', 'bond-bar');
    const fill = el('span');
    fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    if (background) fill.style.background = background;
    bar.appendChild(fill);
    return bar;
  }

  function makeSwitch(checked, onChange) {
    const lbl = el('label', 'mac-switch');
    const inp = document.createElement('input');
    inp.type = 'checkbox';
    inp.checked = Boolean(checked);
    inp.addEventListener('change', () => onChange(Boolean(inp.checked)));
    const slider = el('span', 'mac-slider');
    lbl.append(inp, slider);
    return lbl;
  }

  function makeChip(text, active, onClick) {
    const btn = el('button', active ? 'qp-chip active' : 'qp-chip', text);
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    return btn;
  }

  function renderCareTab(frag) {
    const c = state.care || {};
    const g = getGrowthInfo(c.exp || 0);
    const moodSt = getMoodStatus(c);
    const checkedToday = c.checkInDate === todayKey();
    const owned = new Set(Array.isArray(c.ownedAccs) ? c.ownedAccs : ['none']);

    const topBox = el('div', 'qp-glass-box');
    const topRow = el('div', 'qp-glass-top');
    const lvWrap = el('span');
    lvWrap.append(`Lv.${g.lv} `);
    const stageStrong = el('strong', '', g.stage.name);
    stageStrong.style.color = '#f4d898';
    lvWrap.appendChild(stageStrong);
    const moodBadge = el('span', '', ` ${moodSt.label}`);
    moodBadge.style.color = moodSt.color;
    moodBadge.style.fontSize = '10px';
    lvWrap.appendChild(moodBadge);
    const coinsSpan = el('span', '', `✦ ${c.starCoins || 0} ${tt('care.coinsUnit')}`);
    coinsSpan.style.color = '#fde68a';
    coinsSpan.style.fontSize = '10.5px';
    topRow.append(lvWrap, coinsSpan);
    const subRow = el('div', 'qp-glass-sub');
    subRow.append(
      el('span', '', `${tt('care.exp')} ${g.exp} / ${g.nextMin} · ${g.stage.perk}`),
      el('span', '', tt('care.streak', { n: c.checkInStreak || 0 })),
    );
    topBox.append(topRow, makeBar(g.pct), subRow);
    frag.appendChild(topBox);

    const vitals = el('div', 'vital-grid');
    for (const [lbl, val, col, grad] of [
      [tt('care.hunger'), c.hunger ?? 82, '#fde68a', 'linear-gradient(90deg,#fbbf24,#fde68a)'],
      [tt('care.energy'), c.energy ?? 88, '#93c5fd', 'linear-gradient(90deg,#60a5fa,#67e8f9)'],
      [tt('care.mood'), c.mood ?? 86, '#f9a8d4', 'linear-gradient(90deg,#f472b6,#fbcfe8)'],
    ]) {
      const card = el('div', 'vital-card');
      const vTop = el('div', 'vital-top');
      const valEl = el('span', '', String(val));
      valEl.style.color = col;
      vTop.append(el('span', '', lbl), valEl);
      const vBar = el('div', 'vital-bar');
      const fill = el('span');
      fill.style.width = `${Math.max(0, Math.min(100, val))}%`;
      fill.style.background = grad;
      vBar.appendChild(fill);
      card.append(vTop, vBar);
      vitals.appendChild(card);
    }
    frag.appendChild(vitals);

    const strip = el('div', 'qp-strip');
    for (const [label, isActive, cmd] of [
      [checkedToday ? tt('care.checkedToday') : tt('care.checkinBtn'), !checkedToday, 'checkin'],
      [tt('care.feedBtn'), false, 'feed'],
      [tt('care.groomBtn'), false, 'groom'],
      [tt('care.napBtn'), false, 'nap'],
    ]) {
      const btn = makeChip(label, isActive, () => bridge?.dispatchAction(cmd));
      btn.style.flex = '1';
      strip.appendChild(btn);
    }
    frag.appendChild(strip);

    frag.appendChild(el('div', 'qp-sec-title', tt('care.questsTitle')));
    const qCol = el('div', 'qp-col');
    for (const q of constants.DAILY_QUESTS || []) {
      const row = el('div', 'quest-row');
      const cur = Math.min(q.target, c[q.field] || 0);
      const claimed = Array.isArray(c.dailyClaimed) && c.dailyClaimed.includes(q.id);
      const ready = cur >= q.target && !claimed;
      const lbl = el('span', '', `${tt('quests.' + q.id) || q.label} (${cur}/${q.target})`);
      row.appendChild(lbl);
      if (claimed) {
        const doneEl = el('span', '', tt('care.claimed'));
        doneEl.style.color = '#6ee7b7';
        doneEl.style.fontSize = '10px';
        row.appendChild(doneEl);
      } else if (ready) {
        const claimBtn = el('button', 'egg-badge', tt('care.claimBtn', { n: q.coins }));
        claimBtn.type = 'button';
        claimBtn.addEventListener('click', () => bridge?.dispatchAction('claimQuest', q.id));
        row.appendChild(claimBtn);
      } else {
        const rewardEl = el('span', '', `+${q.coins}`);
        rewardEl.style.color = 'var(--ink-muted)';
        rewardEl.style.fontSize = '10px';
        row.appendChild(rewardEl);
      }
      qCol.appendChild(row);
    }
    frag.appendChild(qCol);

    frag.appendChild(el('div', 'qp-sec-title', tt('care.accTitle')));
    const accGrid = el('div', 'acc-grid');
    for (const a of constants.ACCESSORIES || []) {
      const isOwned = owned.has(a.id);
      const isEq = (c.equippedAcc || 'none') === a.id;
      const btn = el('button', isEq ? 'acc-btn equipped' : 'acc-btn');
      btn.type = 'button';
      const subTxt = isEq ? tt('care.equipped') : isOwned ? tt('care.clickEquip') : tt('care.unlockCoins', { n: a.cost });
      const subEl = el('span', '', subTxt);
      subEl.style.fontSize = '9.5px';
      subEl.style.color = isEq ? '#fde68a' : isOwned ? '#93c5fd' : 'var(--ink-muted)';
      btn.append(el('span', '', tt('accs.' + a.id + '.name') || a.name), subEl);
      btn.addEventListener('click', () => bridge?.dispatchAction('acc', a.id));
      accGrid.appendChild(btn);
    }
    frag.appendChild(accGrid);
  }

  function renderPlayTab(frag) {
    const snackHeader = el('div', 'qp-sec-title');
    snackHeader.append(el('span', '', tt('play.snackTitle')), el('span', '', tt('play.feedCount', { n: state.feeds || 0 })));
    frag.appendChild(snackHeader);

    const snackGrid = el('div', 'qp-grid-4');
    for (const [k, s] of Object.entries(constants.SNACKS || {})) {
      const btn = el('button', 'qp-card-btn');
      btn.type = 'button';
      const dot = el('span');
      dot.style.width = '7px';
      dot.style.height = '7px';
      dot.style.borderRadius = '99px';
      dot.style.background = s.dotColor;
      const nameEl = el('span', '', tt('snacks.' + k + '.short') || s.name);
      const subEl = el('span', 'qp-card-sub', tt('snacks.' + k + '.sub') || s.sub);
      btn.append(dot, nameEl, subEl);
      btn.addEventListener('click', () => bridge?.dispatchAction('feed', k));
      snackGrid.appendChild(btn);
    }
    frag.appendChild(snackGrid);

    frag.appendChild(el('div', 'qp-sec-title', tt('play.toyTitle')));
    const toyStrip = el('div', 'qp-strip');
    for (const [label, cmd] of [
      [tt('play.wandIdle'), 'wand'],
      [tt('play.strollStart'), 'stroll'],
      [tt('play.fortuneBtn'), 'fortune'],
      [tt('play.randomAiBtn'), 'randomAi'],
    ]) {
      const btn = makeChip(label, false, () => bridge?.dispatchAction(cmd));
      btn.style.flex = '1';
      toyStrip.appendChild(btn);
    }
    frag.appendChild(toyStrip);

    const pomoRow = el('div', 'qp-row');
    pomoRow.appendChild(el('span', '', tt('play.pomoLabel')));
    const pomoSeg = el('div', 'qp-seg');
    for (const mins of [1, 15, 25, 45]) {
      pomoSeg.appendChild(makeChip(tt('play.minUnit', { n: mins }), false, () => bridge?.dispatchAction('pomo', mins)));
    }
    pomoSeg.appendChild(makeChip(tt('play.pomoStop'), false, () => bridge?.dispatchAction('pomo', 0)));
    pomoRow.appendChild(pomoSeg);
    frag.appendChild(pomoRow);

    if (state.lastFortuneText) {
      const fBox = el('div', 'qp-glass-box', curLang() === 'zh-TW' && I18N ? I18N.toTradZh(state.lastFortuneText) : state.lastFortuneText);
      fBox.style.color = '#f6e8c8';
      fBox.style.fontSize = '10.5px';
      frag.appendChild(fBox);
    }

    const keys = manifest?.clips ? Object.keys(manifest.clips) : [
      'click_happy', 'click_shy', 'click_tickle', 'click_tsundere',
      'click_wave', 'eat_token', 'work_think', 'work_tool',
      'work_wait', 'work_result', 'work_success', 'work_error',
      'drag', 'move_step', 'turn', 'idle',
    ];
    const theaterHdr = el('div', 'qp-sec-title');
    theaterHdr.style.cursor = 'pointer';
    const toggleLbl = el('span', '', showClipsDrawer ? tt('play.collapse') : tt('play.expand'));
    toggleLbl.style.color = '#a6c4ff';
    theaterHdr.append(el('span', '', tt('play.theaterTitle', { n: keys.length })), toggleLbl);
    theaterHdr.addEventListener('click', () => { showClipsDrawer = !showClipsDrawer; render(); });
    frag.appendChild(theaterHdr);

    if (showClipsDrawer) {
      const actGrid = el('div', 'qp-actions-grid');
      for (const k of keys) {
        const b = el('button', 'qp-act-btn', tt('clips.' + k) || k);
        b.type = 'button';
        b.addEventListener('click', () => bridge?.dispatchAction('play', k));
        actGrid.appendChild(b);
      }
      frag.appendChild(actGrid);
    }
  }

  function renderEggsTab(frag) {
    const allEggs = constants.EASTER_EGGS || [];
    const unlockedSet = new Set(Array.isArray(state.unlockedEggs) ? state.unlockedEggs : []);
    const eggCount = unlockedSet.size;
    const totalEggs = allEggs.length || 59;
    const pct = totalEggs ? Math.round((eggCount / totalEggs) * 100) : 0;

    const topBox = el('div', 'qp-glass-box');
    const hdr = el('div', 'qp-glass-top');
    const ttlWrap = el('span');
    ttlWrap.append(`${tt('eggs.title')} `);
    const countStrong = el('strong', '', `${eggCount} / ${totalEggs}`);
    countStrong.style.color = '#f4d898';
    ttlWrap.append(countStrong, el('span', '', ` (${pct}%)`));
    const hintBtn = el('button', 'egg-badge', tt('eggs.hintBtn'));
    hintBtn.type = 'button';
    hintBtn.addEventListener('click', () => bridge?.dispatchAction('hint'));
    hdr.append(ttlWrap, hintBtn);
    topBox.append(hdr, makeBar(pct));
    frag.appendChild(topBox);

    const spellBar = el('div', 'spell-bar');
    const spellInp = el('input', 'spell-input');
    spellInp.id = 'spell-inp';
    spellInp.type = 'text';
    spellInp.autocomplete = 'off';
    spellInp.placeholder = tt('eggs.spellPlaceholder');
    spellInp.value = spellDraft;
    spellInp.addEventListener('input', () => { spellDraft = spellInp.value; });
    const submitSpell = () => {
      const val = spellInp.value.trim();
      if (!val) return;
      spellDraft = '';
      spellInp.value = '';
      bridge?.dispatchAction('spell', val);
    };
    spellInp.addEventListener('keydown', (ev) => {
      if (ev.isComposing) return;
      if (ev.key === 'Enter') { ev.preventDefault(); submitSpell(); }
    });
    const spellGo = makeChip(tt('eggs.spellGo'), false, submitSpell);
    spellGo.style.height = '26px';
    spellBar.append(spellInp, spellGo);
    frag.appendChild(spellBar);

    const cats = ['all', 'aigirl', 'touch', 'spell', 'play', 'theme', 'cosmos', 'legend'];
    const catBar = el('div', 'egg-cat-bar');
    for (const cid of cats) {
      const list = cid === 'all' ? allEggs : allEggs.filter((e) => e.cat === cid);
      const got = list.filter((e) => unlockedSet.has(e.id)).length;
      const pill = el('button', activeEggCat === cid ? 'egg-cat-pill active' : 'egg-cat-pill', `${tt('eggCats.' + cid) || cid} ${got}/${list.length}`);
      pill.type = 'button';
      pill.addEventListener('click', () => { activeEggCat = cid; render(); });
      catBar.appendChild(pill);
    }
    frag.appendChild(catBar);

    if (activeEggCat === 'all' || activeEggCat === 'aigirl') {
      const aiIds = ['deepseek_fish', 'claude_ojou', 'chatgpt_dragon', 'minimax_conch', 'wenxin_wheelchair', 'glm_fennec', 'qwen_lady', 'kimi_moon', 'doubao_sis', 'hunyuan_penguin', 'grok_rebel', 'llama_alpaca', 'mita_scholar', 'coding_sisters', 'ai_girls_party'];
      const aiStrip = el('div', 'qp-glass-box');
      aiStrip.style.display = 'flex';
      aiStrip.style.flexWrap = 'wrap';
      aiStrip.style.gap = '4px';
      aiStrip.style.alignItems = 'center';
      const titleSpan = el('span', '', tt('eggs.aiStripTitle'));
      titleSpan.style.fontSize = '9.5px';
      titleSpan.style.color = 'var(--ink-muted)';
      const randBtn = el('button', 'egg-badge', tt('eggs.randomBtn'));
      randBtn.type = 'button';
      randBtn.addEventListener('click', () => bridge?.dispatchAction('randomAi'));
      aiStrip.append(titleSpan, randBtn);
      for (const aid of aiIds) {
        const b = el('button', 'egg-badge', tt('aiQuick.' + aid + '.btn') || aid);
        b.type = 'button';
        b.title = tt('aiQuick.' + aid + '.tip') || aid;
        b.addEventListener('click', () => bridge?.dispatchAction('egg', aid));
        aiStrip.appendChild(b);
      }
      frag.appendChild(aiStrip);
    }

    const filtered = activeEggCat === 'all' ? allEggs : allEggs.filter((e) => e.cat === activeEggCat);
    const listWrap = el('div', 'egg-list');
    for (const rawEgg of filtered) {
      const e = localizeEggItem(rawEgg);
      const unlocked = unlockedSet.has(e.id);
      const item = el('div', unlocked ? 'egg-item unlocked' : 'egg-item');
      const info = el('div', 'egg-info');
      const tRow = el('div', 'egg-title');
      tRow.append(
        el('span', '', unlocked ? '✦' : '◇'),
        el('span', '', unlocked ? e.title : tt('eggs.unknownTitle')),
        el('span', `egg-rar r-${e.rarity}`, tt('rarities.' + e.rarity) || e.rarity),
      );
      const desc = el('div', 'egg-desc', unlocked ? e.desc : e.hint);
      info.append(tRow, desc);
      item.appendChild(info);
      if (unlocked) {
        const rew = el('button', 'egg-badge', tt('eggs.rewatch'));
        rew.type = 'button';
        rew.addEventListener('click', () => bridge?.dispatchAction('egg', e.id));
        item.appendChild(rew);
      } else {
        item.appendChild(el('span', 'egg-lock', tt('eggs.locked')));
      }
      listWrap.appendChild(item);
    }
    frag.appendChild(listWrap);
  }

  function renderWallpaperTab(frag) {
    const presetRow = el('div', 'qp-row');
    presetRow.appendChild(el('span', '', tt('wp.presetLabel')));
    const pSeg = el('div', 'qp-seg');
    for (const v of ['crystal', 'velvet', 'aurora']) {
      pSeg.appendChild(makeChip(tt('wp.presets.' + v), (state.themePreset || 'crystal') === v, () => {
        bridge?.dispatchAction('setPrefs', { themePreset: v });
      }));
    }
    presetRow.appendChild(pSeg);
    frag.appendChild(presetRow);

    const texRow = el('div', 'qp-row');
    texRow.append(el('span', '', tt('wp.textureLabel')), makeSwitch(state.textureEnabled !== false, (val) => {
      bridge?.dispatchAction('setPrefs', { textureEnabled: val });
    }));
    frag.appendChild(texRow);

    const specRow = el('div', 'qp-row');
    specRow.append(el('span', '', tt('wp.specularLabel')), makeSwitch(state.specularGlow !== false, (val) => {
      bridge?.dispatchAction('setPrefs', { specularGlow: val });
    }));
    frag.appendChild(specRow);

    const strip = el('div', 'qp-strip');
    strip.append(
      makeChip(tt('wp.refreshBtn'), false, () => bridge?.runHostShortcut('reload_theme')),
      makeChip(tt('sc.splashBtn'), false, () => bridge?.runHostShortcut('splash_preview')),
    );
    frag.appendChild(strip);
  }

  function renderShortcutsTab(frag) {
    const grid = el('div', 'qp-grid');
    for (const [label, sc, paths] of [
      [tt('sc.newChat'), 'new_chat', ['M12 5v14M5 12h14']],
      [tt('sc.openSettings'), 'settings', ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z']],
      [tt('sc.plugins'), 'plugins', ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z']],
      [tt('sc.automations'), 'automations', ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2']],
      [tt('sc.reload'), 'reload_theme', ['M21 12a9 9 0 0 0-9-9', 'M3 12a9 9 0 0 0 9 9']],
      [tt('sc.dock'), 'dock', ['M12 2v3M12 19v3M2 12h3M19 12h3', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z']],
    ]) {
      const btn = el('button', 'qp-card-btn');
      btn.type = 'button';
      btn.append(svgEl(paths, 14), el('span', '', label));
      btn.addEventListener('click', () => {
        if (sc === 'dock') bridge?.dispatchAction('dock');
        else bridge?.runHostShortcut(sc);
      });
      grid.appendChild(btn);
    }
    frag.appendChild(grid);

    const strip = el('div', 'qp-strip');
    for (const [lbl, cmd] of [
      [tt('sc.pat'), 'pat'],
      [tt('sc.feed'), 'feed'],
      [tt('sc.wandOff'), 'wand'],
      [tt('sc.fortune'), 'fortune'],
      [tt('sc.strollStart'), 'stroll'],
      [tt('sc.hidePet'), 'hide'],
    ]) {
      strip.appendChild(makeChip(lbl, false, () => bridge?.dispatchAction(cmd)));
    }
    frag.appendChild(strip);

    const eggCount = Array.isArray(state.unlockedEggs) ? state.unlockedEggs.length : 0;
    const totalEggs = (constants.EASTER_EGGS || []).length || 59;
    const linesCount = DB?.totalLines || 914;
    const statBox = el('div', 'qp-glass-box', tt('sc.eggStats', { e: eggCount, t: totalEggs, l: linesCount }));
    statBox.style.fontSize = '10.5px';
    frag.appendChild(statBox);
  }

  function renderSettingsTab(frag) {
    const langRow = el('div', 'qp-row');
    langRow.appendChild(el('span', '', tt('set.langLabel')));
    const lSeg = el('div', 'qp-seg');
    const langBtns = I18N?.LANG_BUTTONS || [
      { id: 'zh-CN', label: '简中' },
      { id: 'zh-TW', label: '繁中' },
      { id: 'en', label: 'EN' },
      { id: 'ja', label: '日本語' },
      { id: 'ko', label: '한국어' },
    ];
    for (const b of langBtns) {
      lSeg.appendChild(makeChip(b.label, curLang() === b.id, () => {
        bridge?.dispatchAction('setPrefs', { language: b.id });
      }));
    }
    langRow.appendChild(lSeg);
    frag.appendChild(langRow);

    const rank = getBondRank(state.affinity || 0);
    const eggCount = Array.isArray(state.unlockedEggs) ? state.unlockedEggs.length : 0;
    const totalEggs = (constants.EASTER_EGGS || []).length || 59;
    const bondBox = el('div', 'qp-glass-box');
    const bTop = el('div', 'qp-glass-top');
    bTop.append(
      el('span', '', `${tt('bondPrefix')} Lv.${rank.lv} · ${rank.name}`),
      el('span', '', `${state.affinity || 0} ♥ · ${eggCount}/${totalEggs}`),
    );
    bondBox.append(bTop, makeBar(rank.pct));
    frag.appendChild(bondBox);

    const q = quotaInfo || {};
    const qPct = typeof q.remainingPct === 'number' && Number.isFinite(q.remainingPct)
      ? Math.max(0, Math.min(100, Math.round(q.remainingPct)))
      : null;
    const qBox = el('div', 'qp-glass-box');
    const qTop = el('div', 'qp-glass-top');
    qTop.append(
      el('span', '', tt('set.quotaTitle')),
      el('span', '', qPct !== null ? tt('set.remaining', { n: qPct }) : tt('set.pendingSync')),
    );
    qBox.append(qTop, makeBar(qPct !== null ? qPct : 100));
    if (q.headline) qBox.appendChild(el('div', 'qp-glass-sub', q.headline));
    const qActions = el('div', 'qp-strip');
    qActions.style.marginTop = '6px';
    qActions.append(
      makeChip(tt('set.refresh'), false, () => bridge?.runHostShortcut('refresh_quota')),
      makeChip(tt('set.syncAgy'), false, () => bridge?.runHostShortcut('sync_quota')),
    );
    qBox.appendChild(qActions);
    frag.appendChild(qBox);

    for (const [label, key, defVal] of [
      [tt('set.autoStrollLabel'), 'autoStroll', false],
      [tt('set.soundLabel'), 'soundEnabled', true],
      [tt('set.bubblesLabel'), 'showBubbles', true],
    ]) {
      const r = el('div', 'qp-row');
      const curVal = state[key] === undefined ? defVal : Boolean(state[key]);
      r.append(el('span', '', label), makeSwitch(curVal, (v) => bridge?.dispatchAction('setPrefs', { [key]: v })));
      frag.appendChild(r);
    }

    const szRow = el('div', 'qp-row');
    szRow.appendChild(el('span', '', tt('set.sizeLabel')));
    const szSeg = el('div', 'qp-seg');
    for (const sz of [200, 240, 280]) {
      const szLbl = sz === 200 ? tt('set.sizeS') : sz === 240 ? tt('set.sizeM') : tt('set.sizeL');
      szSeg.appendChild(makeChip(szLbl, state.sizePx === sz, () => bridge?.dispatchAction('setSize', sz)));
    }
    szRow.appendChild(szSeg);
    frag.appendChild(szRow);

    const footerRow = el('div', 'qp-row');
    footerRow.append(
      el('span', '', tt('set.footerStats', { pats: state.pats || 0, feeds: state.feeds || 0 })),
      makeChip(tt('set.hidePet'), false, () => bridge?.dispatchAction('hide')),
    );
    frag.appendChild(footerRow);
  }

  function render() {
    if (!qpBody) return;
    // Do not tear down the spell input while user is actively composing or typing inside it.
    const activeEl = document.activeElement;
    if (activeTab === 'eggs' && activeEl && activeEl.id === 'spell-inp') {
      updateHeaderChrome();
      return;
    }

    updateHeaderChrome();
    const frag = document.createDocumentFragment();
    if (activeTab === 'care') renderCareTab(frag);
    else if (activeTab === 'play') renderPlayTab(frag);
    else if (activeTab === 'eggs') renderEggsTab(frag);
    else if (activeTab === 'wallpaper') renderWallpaperTab(frag);
    else if (activeTab === 'shortcuts') renderShortcutsTab(frag);
    else renderSettingsTab(frag);

    qpBody.replaceChildren(frag);
  }

  document.querySelectorAll('.qp-tab').forEach((t) => {
    t.addEventListener('click', () => {
      activeTab = t.dataset.tab || 'care';
      render();
    });
  });

  qpClose?.addEventListener('click', () => bridge?.closeQuickPanel());

  let affClicks = 0;
  let affClickAt = 0;
  qpAffPill?.addEventListener('click', () => {
    const now = Date.now();
    affClicks = now - affClickAt < 1200 ? affClicks + 1 : 1;
    affClickAt = now;
    if (affClicks >= 3) { affClicks = 0; bridge?.dispatchAction('egg', 'musicbox'); }
  });

  let emblemClicks = 0;
  let emblemClickAt = 0;
  qpEmblem?.addEventListener('click', () => {
    const now = Date.now();
    emblemClicks = now - emblemClickAt < 1400 ? emblemClicks + 1 : 1;
    emblemClickAt = now;
    if (emblemClicks >= 5) { emblemClicks = 0; bridge?.dispatchAction('egg', 'twinstar'); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      bridge?.closeQuickPanel();
    }
  });

  async function boot() {
    if (!bridge) return;
    const bootData = await bridge.getBootstrap();
    if (bootData) {
      if (bootData.state) state = bootData.state;
      if (bootData.constants) constants = { ...constants, ...bootData.constants };
      manifest = bootData.manifest || null;
      quotaInfo = bootData.quota || null;
      applyMaterialAttrs(state);
    }
    bridge.onState((nextState) => {
      if (!nextState) return;
      state = nextState;
      applyMaterialAttrs(state);
      render();
    });
    bridge.onQuota((q) => {
      quotaInfo = q;
      render();
    });
    bridge.onPanelTab((tab) => {
      if (typeof tab === 'string' && tab) {
        activeTab = tab;
        render();
      }
    });
    render();
  }

  void boot();
})(window);
