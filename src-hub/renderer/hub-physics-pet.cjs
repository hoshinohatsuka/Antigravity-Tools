/**
 * @file Hub panel UI module for the 3rd independent desktop pet (`Physics Clawd`).
 * Strictly uses safe DOM creation APIs (`createElement` + `textContent`) with zero dynamic `innerHTML`.
 */
(() => {
  const COMMON_KEYS = new Set([
    'petScale',
    'walkSpeed',
    'avoidInput',
    'arenaAuto',
    'arenaStaySec',
    'contextBloat',
    'throwMul',
    'floorRestitution',
  ]);
  const BEHAVIOR_GROUPS = new Set(['行为', '小动作', '避让输入框']);
  const APPEARANCE_GROUPS = new Set(['外观', '调试显示']);

  const SPECIAL_ACTIONS = [
    ['banana', '🍌 掏大香蕉'],
    ['alchemy', '⚛ 搓原子周期表'],
    ['scroll', '📜 百万长卷'],
    ['mcp', '🧰 撒全家桶'],
    ['ponder', '💭 84s憋大招'],
    ['dive', '🐳 深度求索'],
    ['spout', '💦 喷水柱'],
    ['guard', '🛡 举盾'],
  ];

  const GENERAL_ACTIONS = [
    ['petted', '✋ 摸摸'],
    ['laptop', '💻 敲代码'],
    ['stocks', '📈 炒股'],
    ['coin', '🪙 吃TOKEN'],
    ['read', '📖 读书'],
    ['write', '✍ 写字'],
    ['think', '🤔 思考'],
    ['perch', '🪟 坐标题栏'],
    ['peek', '👀 边缘探头'],
    ['hop', '🦘 跳窗'],
  ];

  const CUE_ACTIONS = [
    ['chime', '🕰 报时'],
    ['stretch', '🙆 伸懒腰'],
    ['sign', '🪧 举牌子'],
    ['celebrate', '🎉 庆祝'],
    ['zap', '⚡ 被电'],
    ['knock', '🥾 跺脚'],
    ['magic', '✨ 魔法'],
  ];

  const THROW_PRESETS = [
    ['drop', '🪂 高空坠落'],
    ['throwRight', '💨 向右猛甩'],
    ['wallLeft', '🧱 砸左墙'],
    ['ceiling', '🚀 上抛天花板'],
    ['slam', '💥 斜砸地面'],
    ['roll', '🌀 平飞翻滚'],
  ];

  function maskCalendarUrl(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    try {
      const u = new URL(str.replace(/^webcals?:/i, 'https:'));
      if (u.username || u.password) {
        u.username = u.username ? '***' : '';
        u.password = u.password ? '***' : '';
      }
      for (const k of [...u.searchParams.keys()]) {
        if (/token|key|secret|auth|sig|pass|ticket|ctoken/i.test(k)) {
          u.searchParams.set(k, '***');
        }
      }
      return u.toString();
    } catch {
      return str.replace(/(token|key|secret|auth|sig|pass)=[^&\s]+/gi, '$1=***');
    }
  }

  function injectStylesOnce() {
    if (typeof document === 'undefined' || document.getElementById('hub-physics-pet-styles')) return;
    const style = document.createElement('style');
    style.id = 'hub-physics-pet-styles';
    style.textContent = `
      .pp-subtabs { display:flex; gap:6px; flex-wrap:wrap; margin:10px 0 12px; }
      .pp-subtab { border:1px solid rgba(148,163,184,0.28); background:transparent; color:inherit; border-radius:8px; padding:5px 10px; font-size:12px; cursor:pointer; }
      .pp-subtab[aria-selected="true"] { background:rgba(59,130,246,0.2); border-color:rgba(59,130,246,0.65); font-weight:600; }
      .pp-skin-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(128px, 1fr)); gap:6px; margin:8px 0; }
      .pp-skin-btn { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:7px 9px; border-radius:8px; border:1px solid rgba(148,163,184,0.25); background:rgba(148,163,184,0.06); color:inherit; font-size:12px; cursor:pointer; text-align:left; }
      .pp-skin-btn.active { border-color:rgba(59,130,246,0.85); background:rgba(59,130,246,0.18); font-weight:600; }
      .pp-param-list { display:flex; flex-direction:column; gap:6px; max-height:360px; overflow:auto; padding-right:4px; margin-top:8px; }
      .pp-param-row { display:grid; grid-template-columns:minmax(130px, 1.2fr) minmax(110px, 1.5fr) 64px 28px; gap:6px; align-items:center; font-size:12px; padding:4px 6px; border-radius:6px; background:rgba(148,163,184,0.05); }
      .pp-param-row input[type="number"] { width:100%; font-size:12px; padding:3px 5px; }
      .pp-act-grid { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; }
      .pp-item-list { display:flex; flex-direction:column; gap:5px; margin-top:6px; max-height:190px; overflow:auto; }
      .pp-item-row { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 8px; border-radius:7px; background:rgba(148,163,184,0.07); font-size:12px; }
      .pp-int-card { border:1px solid rgba(148,163,184,0.22); border-radius:10px; padding:10px; margin-top:8px; background:rgba(148,163,184,0.04); }
      .pp-code-path { font-size:11px; opacity:0.8; word-break:break-all; display:block; margin:4px 0; }
    `;
    document.head.appendChild(style);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function createHubPhysicsPet({ api, applyState, toast }) {
    injectStylesOnce();

    let activeSubTab = 'overview';
    let tuningCategory = 'common';
    let tuningQuery = '';
    let latestData = null;
    let bodyContainer = null;
    let statusBadge = null;
    let subtabButtons = [];
    let debounceTimer = null;

    async function runAction(action, payload, feedback) {
      if (!api || typeof api.physicsPetAction !== 'function') return null;
      const res = await api.physicsPetAction(action, payload || {});
      if (res?.full) applyState?.(res.full);
      else if (res && res.hub) applyState?.(res);
      if (feedback) toast?.(feedback);
      return res;
    }

    function sendTuningPatch(patch) {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void runAction('tuning-set', { patch });
      }, 60);
    }

    function classifyDef(def) {
      if (COMMON_KEYS.has(def.key)) return 'common';
      if (BEHAVIOR_GROUPS.has(def.group)) return 'behavior';
      if (APPEARANCE_GROUPS.has(def.group)) return 'appearance';
      return 'physics';
    }

    function renderOverview(pp) {
      const frag = document.createDocumentFragment();

      const head = el('div', 'row-between');
      head.appendChild(el('strong', null, '10 套原创 & 联动形象（点击切换）'));
      const scaleWrap = el('div', 'row');
      scaleWrap.style.gap = '6px';
      const minusBtn = el('button', 'btn-sm', 'A- 缩小');
      minusBtn.type = 'button';
      minusBtn.onclick = () => runAction('step-scale', { delta: -1 });
      const scaleLabel = el('span', 'badge', `${pp.tuning?.petScale ?? 6} px/格`);
      const plusBtn = el('button', 'btn-sm', 'A+ 放大');
      plusBtn.type = 'button';
      plusBtn.onclick = () => runAction('step-scale', { delta: 1 });
      scaleWrap.append(minusBtn, scaleLabel, plusBtn);
      head.appendChild(scaleWrap);
      frag.appendChild(head);

      const skinGrid = el('div', 'pp-skin-grid');
      for (const s of pp.skins || []) {
        const btn = el('button', 'pp-skin-btn' + (s.id === pp.skin ? ' active' : ''));
        btn.type = 'button';
        btn.append(
          el('span', null, s.name),
          el('span', 'badge', s.category === 'humanoid' ? '拟' : '宠'),
        );
        btn.onclick = () => runAction('set-skin', { id: s.id }, `物理桌宠已切换为 ${s.name}`);
        skinGrid.appendChild(btn);
      }
      frag.appendChild(skinGrid);

      const ctrlRow = el('div', 'row');
      ctrlRow.style.flexWrap = 'wrap';
      ctrlRow.style.gap = '6px';
      const buttons = [
        ['📍 把桌宠叫回来', () => runAction('debug-cmd', { cmd: 'reset' }, '已重置物理桌宠回主屏')],
        [pp.paused ? '▶ 继续物理模拟' : '⏸ 暂停物理模拟', () => runAction('debug-cmd', { cmd: 'pause' })],
        ['⏭ 单步帧', () => runAction('debug-cmd', { cmd: 'step' })],
        ['+ 召唤搭档', () => runAction('debug-cmd', { cmd: 'act', arg: 'squad-one' })],
        ['👥 全阵营集结', () => runAction('debug-cmd', { cmd: 'act', arg: 'squad-all' })],
        ['📜 搭档送卷轴', () => runAction('debug-cmd', { cmd: 'act', arg: 'squad-delivery' })],
        ['🧹 全部送回', () => runAction('debug-cmd', { cmd: 'dismiss-extras' })],
      ];
      for (const [label, fn] of buttons) {
        const b = el('button', 'btn-sm', label);
        b.type = 'button';
        b.onclick = fn;
        ctrlRow.appendChild(b);
      }
      frag.appendChild(ctrlRow);

      const popRow = el('div', 'row');
      popRow.style.marginTop = '8px';
      popRow.style.gap = '6px';
      popRow.style.flexWrap = 'wrap';
      const dbgBtn = el('button', 'btn-sm btn-primary', '🎛 独立 89 项调教面板 ↗');
      dbgBtn.type = 'button';
      dbgBtn.onclick = () => runAction('open-debug');
      const astBtn = el('button', 'btn-sm', '📅 独立小助手窗口 ↗');
      astBtn.type = 'button';
      astBtn.onclick = () => runAction('open-assistant');
      const refreshTeleBtn = el('button', 'btn-sm', '🔄 刷新实时遥测');
      refreshTeleBtn.type = 'button';
      refreshTeleBtn.onclick = () => runAction('get-state');
      popRow.append(dbgBtn, astBtn, refreshTeleBtn);
      frag.appendChild(popRow);

      const tele = pp.telemetry || null;
      const grid = el('div', 'tele-grid');
      grid.style.marginTop = '8px';
      const cells = [
        ['状态 / 面', tele ? `${tele.mode} · ${tele.side}` : (pp.enabled ? '运行待命中' : '未启用')],
        ['坐标 (CSS px)', tele ? `${Math.round(tele.x)}, ${Math.round(tele.y)}` : '--'],
        ['线速度 (px/s)', tele ? String(Math.round(tele.speed || 0)) : '--'],
        ['帧率 FPS', tele ? String(Math.round(tele.fps || 0)) : '--'],
        ['原生桌面感知', pp.helperRunning ? 'Win32 C# DPI 60Hz' : (pp.enabled ? 'Electron 回退' : '未启动')],
        ['TCP Bridge :47326', pp.bridgePort ? `:${pp.bridgePort}` : (pp.bridgeError ? '端口冲突' : '未监听')],
      ];
      for (const [lbl, val] of cells) {
        const cell = el('div', 'tele-cell');
        cell.append(el('span', 'tele-label', lbl), el('strong', 'tele-value', val));
        grid.appendChild(cell);
      }
      frag.appendChild(grid);

      return frag;
    }

    function renderTuning(pp) {
      const frag = document.createDocumentFragment();
      const tuning = pp.tuning || {};
      const defaults = pp.defaults || {};
      const defs = Array.isArray(pp.paramDefs) ? pp.paramDefs : [];

      const topBar = el('div', 'row');
      topBar.style.gap = '6px';
      topBar.style.flexWrap = 'wrap';
      const searchInput = el('input');
      searchInput.type = 'search';
      searchInput.placeholder = `搜索全部 ${defs.length} 项物理/行为/外观参数…`;
      searchInput.value = tuningQuery;
      searchInput.style.flex = '1';
      searchInput.oninput = (e) => {
        tuningQuery = String(e.target.value || '');
        rebuildTuningList(listHost, tuning, defaults, defs);
      };
      const saveBtn = el('button', 'btn-sm btn-primary', '💾 保存参数');
      saveBtn.type = 'button';
      saveBtn.onclick = () => runAction('tuning-save', {}, '物理调教参数已保存');
      const resetAllBtn = el('button', 'btn-sm', '↺ 全部恢复默认');
      resetAllBtn.type = 'button';
      resetAllBtn.onclick = () => runAction('tuning-reset', {}, '物理参数已恢复默认值');
      topBar.append(searchInput, saveBtn, resetAllBtn);
      frag.appendChild(topBar);

      const catRow = el('div', 'pp-subtabs');
      const cats = [
        ['common', '常用'],
        ['physics', '物理'],
        ['behavior', '行为'],
        ['appearance', '外观/调试'],
        ['all', '全部'],
      ];
      for (const [id, label] of cats) {
        const btn = el('button', 'pp-subtab', label);
        btn.type = 'button';
        btn.setAttribute('aria-selected', String(tuningCategory === id));
        btn.onclick = () => {
          tuningCategory = id;
          catRow.querySelectorAll('button').forEach((b, idx) => b.setAttribute('aria-selected', String(cats[idx][0] === id)));
          rebuildTuningList(listHost, tuning, defaults, defs);
        };
        catRow.appendChild(btn);
      }
      frag.appendChild(catRow);

      const listHost = el('div', 'pp-param-list');
      rebuildTuningList(listHost, tuning, defaults, defs);
      frag.appendChild(listHost);

      frag.appendChild(el('div', 'divider'));
      frag.appendChild(el('strong', null, '🎭 动作剧场 & 预设抛投测试'));
      const actGrid = el('div', 'pp-act-grid');
      const skinActs = new Set(pp.actions || []);
      for (const [id, label] of SPECIAL_ACTIONS) {
        const b = el('button', 'btn-sm' + (skinActs.has(id) ? ' btn-primary' : ''), label);
        b.type = 'button';
        b.disabled = !pp.enabled || (skinActs.size > 0 && !skinActs.has(id));
        b.title = b.disabled ? '当前形象暂不支持或未启用物理桌宠' : label;
        b.onclick = () => runAction('debug-cmd', { cmd: 'act', arg: id });
        actGrid.appendChild(b);
      }
      for (const [id, label] of [...GENERAL_ACTIONS, ...CUE_ACTIONS]) {
        const b = el('button', 'btn-sm', label);
        b.type = 'button';
        b.disabled = !pp.enabled;
        b.onclick = () => runAction('debug-cmd', { cmd: 'act', arg: id });
        actGrid.appendChild(b);
      }
      for (const [id, label] of THROW_PRESETS) {
        const b = el('button', 'btn-sm', label);
        b.type = 'button';
        b.disabled = !pp.enabled;
        b.onclick = () => runAction('debug-cmd', { cmd: 'preset', arg: id });
        actGrid.appendChild(b);
      }
      for (const clip of pp.clips || []) {
        const b = el('button', 'btn-sm', `🎬 播片:${clip}`);
        b.type = 'button';
        b.disabled = !pp.enabled;
        b.onclick = () => runAction('debug-cmd', { cmd: 'act', arg: `clip:${clip}` });
        actGrid.appendChild(b);
      }
      frag.appendChild(actGrid);

      return frag;
    }

    function rebuildTuningList(container, tuning, defaults, defs) {
      container.replaceChildren();
      const q = tuningQuery.trim().toLowerCase();
      let shown = 0;
      for (const def of defs) {
        if (!q && tuningCategory !== 'all' && classifyDef(def) !== tuningCategory) continue;
        if (q) {
          const hay = `${def.label} ${def.key} ${def.group} ${def.hint || ''}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        shown++;
        const row = el('div', 'pp-param-row');
        const lbl = el('span', null, `${def.group} · ${def.label}`);
        lbl.title = `${def.key}${def.hint ? `\n${def.hint}` : ''}`;

        const curVal = Number.isFinite(tuning[def.key]) ? tuning[def.key] : (defaults[def.key] ?? def.min);
        const defVal = defaults[def.key] ?? def.min;

        if (def.kind === 'bool') {
          const chk = el('input');
          chk.type = 'checkbox';
          chk.checked = Boolean(curVal);
          chk.onchange = () => {
            tuning[def.key] = chk.checked ? 1 : 0;
            sendTuningPatch({ [def.key]: chk.checked ? 1 : 0 });
          };
          const tag = el('span', 'badge', chk.checked ? '开' : '关');
          const rst = el('button', 'btn-sm', '↺');
          rst.type = 'button';
          rst.onclick = () => {
            const v = defVal ? 1 : 0;
            chk.checked = Boolean(v);
            tag.textContent = chk.checked ? '开' : '关';
            tuning[def.key] = v;
            sendTuningPatch({ [def.key]: v });
          };
          row.append(lbl, chk, tag, rst);
        } else {
          const range = el('input');
          range.type = 'range';
          range.min = String(def.min);
          range.max = String(def.max);
          range.step = String(def.step);
          range.value = String(curVal);
          const num = el('input');
          num.type = 'number';
          num.min = String(def.min);
          num.max = String(def.max);
          num.step = String(def.step);
          num.value = String(curVal);
          range.oninput = () => {
            const v = Number(range.value);
            num.value = String(v);
            tuning[def.key] = v;
            sendTuningPatch({ [def.key]: v });
          };
          num.onchange = () => {
            const v = Math.min(def.max, Math.max(def.min, Number(num.value) || defVal));
            num.value = String(v);
            range.value = String(v);
            tuning[def.key] = v;
            sendTuningPatch({ [def.key]: v });
          };
          const rst = el('button', 'btn-sm', '↺');
          rst.type = 'button';
          rst.onclick = () => {
            range.value = String(defVal);
            num.value = String(defVal);
            tuning[def.key] = defVal;
            sendTuningPatch({ [def.key]: defVal });
          };
          row.append(lbl, range, num, rst);
        }
        container.appendChild(row);
      }
      if (shown === 0) {
        container.appendChild(el('p', 'hint', '没有匹配的参数，可清空搜索词后重试。'));
      }
    }

    function renderAssistant(pp) {
      const frag = document.createDocumentFragment();
      const ast = pp.assistant || {
        chime: { enabled: true, from: 9, to: 22 },
        rest: { enabled: true, workMin: 45, awayMin: 5, repeatMin: 10 },
        calendar: { leadMin: 10, refreshMin: 30, allDayHour: 9, sources: [] },
        todos: [],
      };
      const saveAst = (next, msg) => runAction('assistant-save', { data: next }, msg);

      const chimeRow = el('label', 'toggle compact');
      const chimeChk = el('input');
      chimeChk.type = 'checkbox';
      chimeChk.checked = Boolean(ast.chime?.enabled);
      chimeChk.onchange = () => saveAst({ ...ast, chime: { ...ast.chime, enabled: chimeChk.checked } });
      chimeRow.append(el('span', null, `🕰 整点报时（${ast.chime?.from ?? 9}:00 – ${ast.chime?.to ?? 22}:00）`), chimeChk);
      frag.appendChild(chimeRow);

      const restRow = el('label', 'toggle compact');
      const restChk = el('input');
      restChk.type = 'checkbox';
      restChk.checked = Boolean(ast.rest?.enabled);
      restChk.onchange = () => saveAst({ ...ast, rest: { ...ast.rest, enabled: restChk.checked } });
      restRow.append(el('span', null, `🧘 久坐休息提醒（每工作 ${ast.rest?.workMin ?? 45} 分钟）`), restChk);
      frag.appendChild(restRow);

      const testRow = el('div', 'row');
      testRow.style.gap = '6px';
      testRow.style.margin = '6px 0 8px';
      testRow.style.flexWrap = 'wrap';
      const testChime = el('button', 'btn-sm', '🕰 测试报时');
      testChime.type = 'button';
      testChime.disabled = !pp.enabled;
      testChime.onclick = () => runAction('assistant-cmd', { cmd: 'test', kind: 'chime' });
      const testRest = el('button', 'btn-sm', '🧘 测试休息');
      testRest.type = 'button';
      testRest.disabled = !pp.enabled;
      testRest.onclick = () => runAction('assistant-cmd', { cmd: 'test', kind: 'rest' });
      const refreshCal = el('button', 'btn-sm', '🔄 刷新日历订阅');
      refreshCal.type = 'button';
      refreshCal.disabled = !pp.enabled;
      refreshCal.onclick = () => runAction('assistant-cmd', { cmd: 'refresh' }, '已触发日历订阅刷新');
      testRow.append(testChime, testRest, refreshCal);
      frag.appendChild(testRow);

      frag.appendChild(el('div', 'divider'));
      frag.appendChild(el('strong', null, '📆 日历订阅 & 本地 .ics（URL 自动打码脱敏）'));
      const calForm = el('div', 'row');
      calForm.style.gap = '6px';
      calForm.style.marginTop = '6px';
      const urlInput = el('input');
      urlInput.type = 'url';
      urlInput.placeholder = '粘贴 https:// 或 webcal:// 公开日历订阅地址';
      urlInput.style.flex = '1';
      const addUrlBtn = el('button', 'btn-sm btn-primary', '+ 订阅');
      addUrlBtn.type = 'button';
      addUrlBtn.onclick = () => {
        const raw = urlInput.value.trim();
        if (!raw) return;
        urlInput.value = '';
        const sources = [...(ast.calendar?.sources || []), {
          id: Date.now().toString(36),
          name: maskCalendarUrl(raw).slice(0, 40),
          kind: 'url',
          target: raw,
          enabled: true,
        }];
        void saveAst({ ...ast, calendar: { ...ast.calendar, sources } }, '已添加日历订阅源');
      };
      const pickIcsBtn = el('button', 'btn-sm', '📁 选 .ics 文件');
      pickIcsBtn.type = 'button';
      pickIcsBtn.onclick = async () => {
        const picked = await api.physicsPetAction('assistant-pick-ics', {});
        if (!picked?.ok || !picked.path) return;
        const name = picked.path.split(/[\\/]/).pop() || 'calendar.ics';
        const sources = [...(ast.calendar?.sources || []), {
          id: Date.now().toString(36),
          name,
          kind: 'file',
          target: picked.path,
          enabled: true,
        }];
        void saveAst({ ...ast, calendar: { ...ast.calendar, sources } }, `已加入本地日历：${name}`);
      };
      calForm.append(urlInput, addUrlBtn, pickIcsBtn);
      frag.appendChild(calForm);

      const srcList = el('div', 'pp-item-list');
      const sources = Array.isArray(ast.calendar?.sources) ? ast.calendar.sources : [];
      if (!sources.length) {
        srcList.appendChild(el('p', 'hint', '尚未添加日历订阅或本地 .ics 文件。'));
      } else {
        for (const s of sources) {
          const row = el('div', 'pp-item-row');
          const left = el('div');
          left.style.flex = '1';
          left.style.minWidth = '0';
          left.append(
            el('strong', null, `${s.kind === 'file' ? '📄' : '🌐'} ${s.name || '日历'}`),
            el('span', 'pp-code-path', s.kind === 'url' ? maskCalendarUrl(s.target) : s.target),
          );
          const del = el('button', 'btn-sm', '移除');
          del.type = 'button';
          del.onclick = () => {
            const nextSources = sources.filter((x) => x.id !== s.id);
            void saveAst({ ...ast, calendar: { ...ast.calendar, sources: nextSources } });
          };
          row.append(left, del);
          srcList.appendChild(row);
        }
      }
      frag.appendChild(srcList);

      frag.appendChild(el('div', 'divider'));
      frag.appendChild(el('strong', null, '✅ 桌面待办清单'));
      const todoForm = el('div', 'row');
      todoForm.style.gap = '6px';
      todoForm.style.marginTop = '6px';
      const todoInput = el('input');
      todoInput.type = 'text';
      todoInput.placeholder = '输入待办事项并回车或点击添加…';
      todoInput.style.flex = '1';
      const addTodoBtn = el('button', 'btn-sm btn-primary', '+ 添加待办');
      addTodoBtn.type = 'button';
      const commitTodo = () => {
        const txt = todoInput.value.trim();
        if (!txt) return;
        todoInput.value = '';
        const todos = [...(ast.todos || []), {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          text: txt,
          done: false,
          due: null,
          reminded: false,
          created: Date.now(),
        }];
        void saveAst({ ...ast, todos });
      };
      addTodoBtn.onclick = commitTodo;
      todoInput.onkeydown = (e) => { if (e.key === 'Enter') commitTodo(); };
      todoForm.append(todoInput, addTodoBtn);
      frag.appendChild(todoForm);

      const todoList = el('div', 'pp-item-list');
      const todos = Array.isArray(ast.todos) ? ast.todos : [];
      if (!todos.length) {
        todoList.appendChild(el('p', 'hint', '当前暂无待办事项。'));
      } else {
        for (const item of todos) {
          const row = el('div', 'pp-item-row');
          const chk = el('input');
          chk.type = 'checkbox';
          chk.checked = Boolean(item.done);
          chk.onchange = () => {
            const nextTodos = todos.map((t) => (t.id === item.id ? { ...t, done: chk.checked } : t));
            void saveAst({ ...ast, todos: nextTodos });
          };
          const txt = el('span', null, item.text);
          txt.style.flex = '1';
          if (item.done) txt.style.textDecoration = 'line-through';
          const del = el('button', 'btn-sm', '删除');
          del.type = 'button';
          del.onclick = () => {
            const nextTodos = todos.filter((t) => t.id !== item.id);
            void saveAst({ ...ast, todos: nextTodos });
          };
          row.append(chk, txt, del);
          todoList.appendChild(row);
        }
      }
      frag.appendChild(todoList);
      return frag;
    }

    function renderIntegrations(pp) {
      const frag = document.createDocumentFragment();
      const integ = pp.integrations || {};
      frag.appendChild(el('p', 'hint', '默认全部关闭（Default-OFF），拒绝 fail-open 自动放行。开启或安装后，物理桌宠会根据对应 AI 阵营化身/召唤搭档同屏工作。'));

      // 1. Antigravity (Zero-invasive telemetry preferred + opt-in hooks.json)
      const agyCard = el('div', 'pp-int-card');
      const agyHead = el('div', 'row-between');
      agyHead.append(
        el('strong', null, '✦ Antigravity IDE 联动'),
        el('span', 'badge', integ.agyTelemetry ? '零侵入遥测已开' : (integ.agy?.hooks?.installed ? 'hooks.json 已装' : '未启用')),
      );
      agyCard.appendChild(agyHead);

      const teleRow = el('label', 'toggle compact');
      const teleChk = el('input');
      teleChk.type = 'checkbox';
      teleChk.checked = Boolean(integ.agyTelemetry);
      teleChk.onchange = () => runAction(
        'integration-agy-telemetry',
        { enabled: teleChk.checked },
        teleChk.checked ? '已开启 Antigravity 零侵入状态感知' : '已关闭 Antigravity 状态感知',
      );
      teleRow.append(el('span', null, '🔍 零侵入观察（推荐：复用宿主对话/上下文监测，不改 hooks.json）'), teleChk);
      agyCard.appendChild(teleRow);

      const agyHookInfo = integ.agy?.hooks || {};
      agyCard.appendChild(el('code', 'pp-code-path', `可选 Shell 气泡审批钩子：${agyHookInfo.settings_path || '~/.gemini/config/hooks.json'}`));
      const agyActions = el('div', 'row');
      agyActions.style.gap = '6px';
      agyActions.style.flexWrap = 'wrap';
      const agyPermLbl = el('label', 'inline-num');
      const agyPermChk = el('input');
      agyPermChk.type = 'checkbox';
      agyPermChk.checked = Boolean(agyHookInfo.permission);
      agyPermLbl.append(agyPermChk, el('span', null, '含 Shell 气泡审批'));
      const agyInstallBtn = el('button', 'btn-sm', agyHookInfo.installed ? '更新 hooks.json' : '安装 hooks.json 联动');
      agyInstallBtn.type = 'button';
      agyInstallBtn.onclick = () => runAction('integration-install', { provider: 'agy', permission: agyPermChk.checked }, '已写入 Antigravity hooks.json 联动');
      const agyUninstBtn = el('button', 'btn-sm', '卸载钩子');
      agyUninstBtn.type = 'button';
      agyUninstBtn.disabled = !agyHookInfo.installed;
      agyUninstBtn.onclick = () => runAction('integration-uninstall', { provider: 'agy' }, '已安全移除 Antigravity hooks.json 联动');
      const agyTestPerm = el('button', 'btn-sm', '🧪 测试气泡审批');
      agyTestPerm.type = 'button';
      agyTestPerm.disabled = !pp.enabled;
      agyTestPerm.onclick = () => runAction('integration-test', { provider: 'agy', event: 'PermissionRequest' });
      agyActions.append(agyPermLbl, agyInstallBtn, agyUninstBtn, agyTestPerm);
      agyCard.appendChild(agyActions);
      frag.appendChild(agyCard);

      // 2-4: Claude Code, Codex, DeepSeek Harness
      const externalProviders = [
        ['claude', '🟠 Claude Code', '~/.claude/settings.json'],
        ['codex', '⚪ Codex CLI（直连 Node · 免 PowerShell 冷启动）', '~/.codex/hooks.json'],
        ['dsh', '🐋 DeepSeek Harness（配对围栏插件）', '~/.dsh/cordis.patch.yml'],
      ];
      for (const [id, title, defPath] of externalProviders) {
        const st = integ[id]?.hooks || {};
        const card = el('div', 'pp-int-card');
        const head = el('div', 'row-between');
        head.append(
          el('strong', null, title),
          el('span', 'badge', st.installed ? (st.current ? '已接入' : '需更新') : '未启用'),
        );
        card.appendChild(head);
        card.appendChild(el('code', 'pp-code-path', st.settings_path || defPath));
        if (st.error) {
          card.appendChild(el('p', 'hint', `状态异常：${st.error}`));
        }
        const row = el('div', 'row');
        row.style.gap = '6px';
        row.style.flexWrap = 'wrap';
        const permLbl = el('label', 'inline-num');
        const permChk = el('input');
        permChk.type = 'checkbox';
        permChk.checked = Boolean(st.permission);
        permLbl.append(permChk, el('span', null, '气泡审批'));
        const instBtn = el('button', 'btn-sm', st.installed ? '更新联动' : '安装联动');
        instBtn.type = 'button';
        instBtn.onclick = () => runAction('integration-install', { provider: id, permission: permChk.checked }, `已安装 ${title} 联动`);
        const uninstBtn = el('button', 'btn-sm', '卸载');
        uninstBtn.type = 'button';
        uninstBtn.disabled = !st.installed;
        uninstBtn.onclick = () => runAction('integration-uninstall', { provider: id }, `已卸载 ${title} 联动`);
        const testBtn = el('button', 'btn-sm', '⚡ 测试联动');
        testBtn.type = 'button';
        testBtn.disabled = !pp.enabled;
        testBtn.onclick = () => runAction('integration-test', { provider: id, event: 'PreToolUse', tool_name: 'Bash', tool: 'git status' });
        row.append(permLbl, instBtn, uninstBtn, testBtn);
        card.appendChild(row);
        frag.appendChild(card);
      }
      return frag;
    }

    function ensureScaffold() {
      const card = document.getElementById('physics-pet-hub-card');
      if (!card || bodyContainer) return card;

      const head = el('div', 'row-between');
      head.appendChild(el('h2', null, '⚡ 物理桌宠控制台 (Physics Clawd)'));
      statusBadge = el('span', 'badge', '未启用');
      head.appendChild(statusBadge);

      const desc = el('p', 'hint', '完整保留物理引擎、窗口平台攀爬抛投、10 套皮肤、89 项手感调教、日历待办小助手与 4 大 AI 联动（Claude / Codex / DeepSeek Harness / Antigravity）。');

      const tabBar = el('div', 'pp-subtabs');
      tabBar.setAttribute('role', 'tablist');
      const tabs = [
        ['overview', '概览与10套皮肤'],
        ['tuning', '🎛 物理调教与动作剧场'],
        ['assistant', '📅 小助手'],
        ['integrations', '🤖 4大AI联动'],
      ];
      subtabButtons = tabs.map(([id, label]) => {
        const b = el('button', 'pp-subtab', label);
        b.type = 'button';
        b.dataset.ppTab = id;
        b.setAttribute('aria-selected', String(activeSubTab === id));
        b.onclick = () => {
          activeSubTab = id;
          for (const item of subtabButtons) {
            item.setAttribute('aria-selected', String(item.dataset.ppTab === activeSubTab));
          }
          if (latestData) render(latestData);
        };
        tabBar.appendChild(b);
        return b;
      });

      bodyContainer = el('div');
      card.replaceChildren(head, desc, tabBar, bodyContainer);
      return card;
    }

    function shouldDeferRebuildWhileTyping() {
      if (!bodyContainer || typeof document === 'undefined') return false;
      const ae = document.activeElement;
      return Boolean(
        ae &&
        bodyContainer.contains(ae) &&
        (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT'),
      );
    }

    function render(data) {
      latestData = data;
      const card = ensureScaffold();
      if (!card || !bodyContainer) return;
      const pp = data?.physicsPet || { enabled: false, skins: [], paramDefs: [] };
      if (statusBadge) {
        statusBadge.textContent = pp.enabled
          ? (pp.overlayRunning ? `运行中 · ${pp.skin || 'clawd'}` : '启动中')
          : '已关闭（零开销）';
      }
      if (shouldDeferRebuildWhileTyping()) return;

      let content;
      if (activeSubTab === 'tuning') content = renderTuning(pp);
      else if (activeSubTab === 'assistant') content = renderAssistant(pp);
      else if (activeSubTab === 'integrations') content = renderIntegrations(pp);
      else content = renderOverview(pp);

      bodyContainer.replaceChildren(content);
    }

    return { render };
  }

  if (typeof window !== 'undefined') {
    window.AgyHubPhysicsPet = { createHubPhysicsPet, maskCalendarUrl };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { createHubPhysicsPet, maskCalendarUrl };
  }
})();
