/**
 * @file Merged Hub UI cards for Community Kit v3.3.1 features across existing tabs
 * (`colors`, `enhance`, `context`, `translation`), using safe DOM creation with zero `innerHTML`.
 */
(() => {
  const COMMUNITY_THEMES = [
    ['off', '关闭社区主题（原生）'],
    ['google', 'Google 棱镜 (Google)'],
    ['nebula', '星云紫 (Nebula)'],
    ['kanagawa', '浮世绘·神奈川 (Kanagawa)'],
    ['bauhaus', '包豪斯三原色 (Bauhaus)'],
    ['claude', 'Claude 暖纸 (Claude)'],
    ['edgerunners', '边缘行者 (Cyberpunk Edgerunners)'],
  ];

  const EDGERUNNERS_VARIANTS = [
    ['daybreak', 'Daybreak · 破晓晴空'],
    ['nighttime', 'Nighttime · 午夜荒坂'],
  ];

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = String(text);
    return el;
  }

  function makeToggle(id, labelText, onChange) {
    const lbl = createEl('label', 'toggle compact');
    const span = createEl('span', '', labelText);
    const input = createEl('input');
    input.type = 'checkbox';
    input.id = id;
    input.onchange = (e) => onChange(Boolean(e.target.checked));
    lbl.append(span, input);
    return { lbl, input };
  }

  function createHubCommunityKit(ctx = {}) {
    const { api, applyState, toast } = ctx;
    let builtColors = false;
    let builtEnhance = false;
    let builtContext = false;
    let builtI18n = false;

    const themeBtns = new Map();
    let variantSelect = null;
    const skinToggles = new Map();
    let pulseCap512Btn = null;
    let pulseCap1mBtn = null;
    let pulseSummaryEl = null;

    async function saveSkinField(key, val) {
      if (!api?.saveSkin) return;
      const res = await api.saveSkin({ [key]: val });
      if (res && applyState) applyState(res);
    }

    function ensureColorsCard(host) {
      if (builtColors || !host) return;
      builtColors = true;
      host.textContent = '';

      const head = createEl('div', 'row-between');
      head.append(
        createEl('h2', '', '🎭 社区 6 大风格主题 & 视觉特效 (Community Kit)'),
        createEl('span', 'badge', 'MIT Clean Port')
      );
      const hint = createEl(
        'p',
        'hint',
        '支持 6 套高还原社区全套主题与顶部旋钮拨盘（快捷键 Ctrl+Alt+K 唤起），已清理不兼容选择器并完全隔离在原生样式之上。'
      );

      const themeGrid = createEl('div', 'row');
      themeGrid.style.flexWrap = 'wrap';
      themeGrid.style.marginTop = '8px';
      for (const [id, label] of COMMUNITY_THEMES) {
        const btn = createEl('button', 'btn-sm', label);
        btn.type = 'button';
        btn.dataset.communityTheme = id;
        btn.onclick = async () => {
          const res = await api.communityPulseAction('apply-theme', {
            communityThemeId: id,
            communityEdgerunnersVariant: variantSelect ? variantSelect.value : 'daybreak',
          });
          if (res && applyState) applyState(res);
          if (toast) toast(id === 'off' ? '已关闭社区风格主题' : `已应用社区主题：${label}`);
        };
        themeBtns.set(id, btn);
        themeGrid.appendChild(btn);
      }

      const varRow = createEl('label', 'field-row');
      varRow.style.marginTop = '8px';
      varRow.appendChild(createEl('span', '', 'Edgerunners 2077 昼夜变体'));
      variantSelect = createEl('select');
      variantSelect.id = 'ck-edgerunners-variant';
      for (const [vid, vlabel] of EDGERUNNERS_VARIANTS) {
        const opt = createEl('option', '', vlabel);
        opt.value = vid;
        variantSelect.appendChild(opt);
      }
      variantSelect.onchange = (e) => saveSkinField('communityEdgerunnersVariant', e.target.value);
      varRow.appendChild(variantSelect);

      const toggleDefs = [
        ['communityThemeFxEnabled', '⚡ 光标粒子星轨与输入震动特效 (Cursor FX)'],
        ['communityDialEnabled', '🎛 宿主顶栏 6 主题旋转拨盘 (Ctrl+Alt+K)'],
        ['communityMuseEnabled', '🐱 输入栏顶部 Muse 小舞台（长按 300ms 拖出 3D 哈基米）'],
        ['communityClawdEnabled', '🦀 宿主内伴随小蟹 Clawd'],
      ];

      host.append(head, hint, themeGrid, varRow);
      for (const [k, label] of toggleDefs) {
        const { lbl, input } = makeToggle(`ck-toggle-${k}`, label, (checked) => saveSkinField(k, checked));
        skinToggles.set(k, input);
        host.appendChild(lbl);
      }
    }

    function ensureEnhanceCard(host) {
      if (builtEnhance || !host) return;
      builtEnhance = true;
      host.textContent = '';
      host.append(
        createEl('h2', '', '🧩 社区工作流增强（Codex 引用 · 模型选单 · 本地打开）'),
        createEl('p', 'hint', '开启「分类模型选单」时将自动配合周期表长按手势让位，互不抢占快捷键。')
      );
      const defs = [
        ['communityCodexQuoteEnabled', '💬 Codex 选区高亮多段引用徽章（安全注入文本，自动回滚未消费状态）'],
        ['communityModelPickerEnabled', '🎚 分类模型选单 & Thinking Effort 滑块'],
        ['communityFileOpenExtEnabled', '📂 本地文件 / Artifact 链接右键系统菜单（默认打开 / 打开方式）'],
      ];
      for (const [k, label] of defs) {
        const { lbl, input } = makeToggle(`ck-toggle-${k}`, label, (checked) => saveSkinField(k, checked));
        skinToggles.set(k, input);
        host.appendChild(lbl);
      }
    }

    function ensureContextCard(host) {
      if (builtContext || !host) return;
      builtContext = true;
      host.textContent = '';

      const head = createEl('div', 'row-between');
      head.append(
        createEl('h2', '', '💠 Gemini Pulse 512K / 1M 配额环与枯竭预测'),
        createEl('span', 'badge', 'Loopback Authenticated')
      );
      const ringToggle = makeToggle('ck-toggle-communityPulseRingEnabled', '⭕ 在宿主右上显示 Gemini Pulse 上下文环形指示器', (checked) => {
        saveSkinField('communityPulseRingEnabled', checked);
      });
      skinToggles.set('communityPulseRingEnabled', ringToggle.input);
      const drawerToggle = makeToggle('ck-toggle-communityPulseDrawerEnabled', '📊 允许点击环形指示器展开详细信息抽屉', (checked) => {
        saveSkinField('communityPulseDrawerEnabled', checked);
      });
      skinToggles.set('communityPulseDrawerEnabled', drawerToggle.input);

      const capRow = createEl('div', 'row');
      capRow.style.marginTop = '8px';
      pulseCap512Btn = createEl('button', 'btn-sm', '512K 工作上限 (Compact)');
      pulseCap512Btn.type = 'button';
      pulseCap512Btn.onclick = async () => {
        const res = await api.communityPulseAction('save-settings', { capMode: 'compact' });
        if (res?.full && applyState) applyState(res.full);
        if (toast) toast('Pulse 已切换至 512K (Compact) 上限');
      };
      pulseCap1mBtn = createEl('button', 'btn-sm', '1M 原生上限 (Physical)');
      pulseCap1mBtn.type = 'button';
      pulseCap1mBtn.onclick = async () => {
        const res = await api.communityPulseAction('save-settings', { capMode: 'physical' });
        if (res?.full && applyState) applyState(res.full);
        if (toast) toast('Pulse 已切换至 1M (Physical) 上限');
      };
      const refreshBtn = createEl('button', 'btn-sm', '🔄 刷新 Pulse 摘要');
      refreshBtn.type = 'button';
      refreshBtn.onclick = async () => {
        const res = await api.communityPulseAction('summary');
        if (res?.summary && pulseSummaryEl) {
          const s = res.summary;
          pulseSummaryEl.textContent = `5h 剩余：${s.remaining5hPct !== null ? s.remaining5hPct + '%' : '暂无数据'} · 今日消耗：${s.todayTokens ?? 0} Tokens · 当前模型：${s.modelLabel || 'Gemini'}`;
        }
        if (toast) toast('已刷新 Pulse 配额预测摘要');
      };
      capRow.append(pulseCap512Btn, pulseCap1mBtn, refreshBtn);

      pulseSummaryEl = createEl('p', 'hint', '等待配额统计摘要…');
      pulseSummaryEl.style.marginTop = '6px';
      host.append(head, ringToggle.lbl, drawerToggle.lbl, capRow, pulseSummaryEl);
    }

    function ensureI18nCard(host) {
      if (builtI18n || !host) return;
      builtI18n = true;
      host.textContent = '';
      const head = createEl('div', 'row-between');
      head.append(
        createEl('h2', '', '📖 社区精选汉化补丁 (Clean Merge · 121 条词库)'),
        createEl('span', 'badge', '零重复 / 保留喵语')
      );
      const hint = createEl(
        'p',
        'hint',
        '已过滤 11 条脏键并合并 121 条高覆盖英文 UI 词条，新增「Modified in N projects」动态数量正则，同时完整保留哈基米中文 (neko-zh) 特色词条优先级。'
      );
      const btn = createEl('button', 'btn-primary btn-sm', '✨ 一键切换简体中文完整汉化');
      btn.type = 'button';
      btn.style.marginTop = '8px';
      btn.onclick = async () => {
        const res = await api.saveSkin({ translationEnabled: true, translationLang: 'zh-CN' });
        if (res && applyState) applyState(res);
        if (toast) toast('已启用简体中文完整汉化词库');
      };
      host.append(head, hint, btn);
    }

    function render(data) {
      if (!data) return;
      const s = data.skin?.settings || {};

      const colorsHost = document.getElementById('community-themes-hub-card');
      if (colorsHost) {
        ensureColorsCard(colorsHost);
        const activeTheme = s.communityThemeId || 'off';
        for (const [id, btn] of themeBtns.entries()) {
          btn.className = id === activeTheme ? 'btn-primary btn-sm' : 'btn-sm';
          btn.setAttribute('aria-pressed', String(id === activeTheme));
        }
        if (variantSelect) {
          variantSelect.value = s.communityEdgerunnersVariant === 'nighttime' ? 'nighttime' : 'daybreak';
          variantSelect.disabled = activeTheme !== 'edgerunners';
        }
      }

      const enhanceHost = document.getElementById('community-enhance-hub-card');
      if (enhanceHost) ensureEnhanceCard(enhanceHost);

      const ctxHost = document.getElementById('community-pulse-hub-card');
      if (ctxHost) {
        ensureContextCard(ctxHost);
        const capMode = s.communityPulseCapMode === 'physical' ? 'physical' : 'compact';
        if (pulseCap512Btn) pulseCap512Btn.className = capMode === 'compact' ? 'btn-primary btn-sm' : 'btn-sm';
        if (pulseCap1mBtn) pulseCap1mBtn.className = capMode === 'physical' ? 'btn-primary btn-sm' : 'btn-sm';
        const sum = data.communityPulse;
        if (sum && pulseSummaryEl) {
          pulseSummaryEl.textContent = `5h 剩余：${sum.remaining5hPct !== null && sum.remaining5hPct !== undefined ? sum.remaining5hPct + '%' : '暂无数据'} · 今日消耗：${sum.todayTokens ?? 0} Tokens · 当前模型：${sum.modelLabel || 'Gemini'}`;
        }
      }

      for (const [key, input] of skinToggles.entries()) {
        input.checked = Boolean(s[key]);
      }

      const i18nHost = document.getElementById('community-i18n-hub-card');
      if (i18nHost) ensureI18nCard(i18nHost);

      const quick3d = document.getElementById('quick-hakimi3d-pet');
      if (quick3d) {
        quick3d.checked = Boolean(data.hub?.hakimi3dPetEnabled);
        if (!quick3d.__agyBound) {
          quick3d.__agyBound = true;
          quick3d.onchange = async (e) => {
            const res = await api.hakimi3dPetAction('toggle', { enabled: Boolean(e.target.checked) });
            if (res && applyState) applyState(res);
          };
        }
      }
    }

    return { render };
  }

  window.AgyHubCommunityKit = { createHubCommunityKit };
})();
