/**
 * @file Unified Hub UI cards for Antigravity-HakimiLoop-Pet (5th desktop pet),
 * Hakimi Glass Theme presets, built-in Starlight Wallpaper, Hardened Custom Quota API,
 * and One-Click Sanitized Diagnostic Bundle Export.
 * Uses pure DOM builders (`createElement` + `textContent`) with ZERO `innerHTML`.
 */
(() => {
  const PET_SIZES = [
    [200, '小巧 (200px)'],
    [240, '标准 (240px)'],
    [280, '大号 (280px)'],
  ];
  const LANG_OPTIONS = [
    ['zh-CN', '简中'],
    ['zh-TW', '繁中'],
    ['en', 'EN'],
    ['ja', '日本語'],
    ['ko', '한국어'],
  ];
  const SNACK_OPTIONS = [
    ['token', '✨ 星光 Token'],
    ['matcha', '🍵 抹茶小鱼干'],
    ['espresso', '⚡ 星云特浓'],
    ['marshmallow', '☁️ 反重力软糖'],
  ];
  const ACCESSORY_OPTIONS = [
    ['none', '原初星姿'],
    ['halo', '星轨圣环'],
    ['glasses', '赛博星框'],
    ['crown', '星海小冠'],
    ['orbit', '双子卫星'],
    ['wings', '极光羽翼'],
  ];
  const GLASS_PRESETS = [
    ['off', '关闭玻璃主题'],
    ['crystal', '💎 晶曜蓝粉 (Crystal)'],
    ['velvet', '🎀 丝绒暗紫 (Velvet)'],
    ['aurora', '🌌 极光虹彩 (Aurora)'],
  ];
  const DIAG_CATS = [
    ['ui', 'UI / 显示'],
    ['pet', '桌宠交互'],
    ['windows', 'Windows 兼容'],
    ['update', '构建 / 更新'],
    ['feature', '功能建议'],
  ];

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function makeToggle(id, labelText, onChange) {
    const lbl = createEl('label', 'toggle compact');
    const span = createEl('span', '', labelText);
    const input = createEl('input');
    input.type = 'checkbox';
    if (id) input.id = id;
    input.onchange = (e) => onChange(Boolean(e.target.checked));
    lbl.append(span, input);
    return { lbl, input };
  }

  function makeBtn(text, cls, onClick) {
    const btn = createEl('button', cls || 'btn-sm', text);
    btn.type = 'button';
    btn.onclick = onClick;
    return btn;
  }

  function ensureCard(panelSelector, cardId) {
    const existing = document.getElementById(cardId);
    if (existing) return existing;
    const panel = document.querySelector(panelSelector);
    if (!panel) return null;
    const card = createEl('div', 'card');
    card.id = cardId;
    panel.appendChild(card);
    return card;
  }

  function createHubHakimiLoop(ctx = {}) {
    const { api, applyState, toast } = ctx;
    let builtPets = false;
    let builtColors = false;
    let builtWallpaper = false;
    let builtContext = false;
    let builtSystem = false;

    const refs = {
      petToggle: null,
      petBadge: null,
      eggBadge: null,
      railCatToggle: null,
      soundToggle: null,
      bubbleToggle: null,
      strollToggle: null,
      sizeBtns: new Map(),
      langBtns: new Map(),
      accSelect: null,
      spellInp: null,
      glassBtns: new Map(),
      glassSkinToggles: new Map(),
      bgDimInp: null,
      bgDimVal: null,
      bgBlurInp: null,
      bgBlurVal: null,
      veilSelect: null,
      quotaPlanInp: null,
      quotaUrlInp: null,
      quotaKeyInp: null,
      quotaRemInp: null,
      quotaTotInp: null,
      quotaStatusEl: null,
      diagCatSel: null,
      diagTitleInp: null,
      diagDescTa: null,
      diagPre: null,
    };

    async function runSkinPatch(patch, okMsg) {
      if (!api?.saveSkin) return;
      const next = await api.saveSkin(patch);
      if (next && applyState) applyState(next);
      if (okMsg && toast) toast(okMsg);
    }

    async function runLoopAction(action, payload, okMsg) {
      if (!api?.hakimiLoopPetAction) return;
      try {
        const res = await api.hakimiLoopPetAction(action, payload);
        if (res && applyState) applyState(res);
        if (okMsg && toast) toast(okMsg);
      } catch (err) {
        if (toast) toast(err?.message || '操作失败');
      }
    }

    function ensurePetsCard() {
      const card = ensureCard('.tab-panel[data-panel="pets"]', 'hakimi-loop-pet-card');
      if (builtPets || !card) return;
      builtPets = true;

      const head = createEl('div', 'row-between');
      refs.petBadge = createEl('span', 'badge', '已关闭');
      head.append(createEl('h2', '', '🌟 哈基米 2D 精灵桌宠（第 5 桌宠 · 59 彩蛋 · 养成）'), refs.petBadge);

      const hint = createEl(
        'p',
        'hint',
        '100% 原生重写于主进程沙箱窗口：32 张高精度序列帧 + WebAudio 音效 + 3D 分层番茄钟 + 6 部位互动顺毛 + 59 枚彩蛋与 206 条暗号 + 6 标签随身面板。'
      );

      const topToggles = createEl('div');
      const enRow = makeToggle('pet-hakimi-loop-enabled', '启用哈基米 2D 精灵桌宠（默认关闭，可与其余四宠同屏共存）', (val) => {
        void runLoopAction('toggle', { enabled: val }, val ? '🌟 已唤醒哈基米 2D 精灵桌宠' : '已收起哈基米 2D 精灵桌宠');
      });
      refs.petToggle = enRow.input;

      const railRow = makeToggle('hakimi-rail-cat-enabled', '启用 IDE 输入框滑轨哈基米挂件（与 Hive/Muse 自动互斥防叠）', (val) => {
        void runSkinPatch({ hakimiRailCatEnabled: val }, val ? '🐱 已启用输入框滑轨哈基米' : '已关闭输入框滑轨哈基米');
      });
      refs.railCatToggle = railRow.input;
      topToggles.append(enRow.lbl, railRow.lbl);

      const panelRow = createEl('div', 'row');
      panelRow.style.flexWrap = 'wrap';
      panelRow.style.marginTop = '8px';
      refs.eggBadge = createEl('span', 'badge', '彩蛋 0 / 59 · 0 ♥');
      panelRow.append(
        makeBtn('🐾 打开 6 标签随身快捷面板', 'btn-sm btn-primary', () => runLoopAction('open-panel', { tab: 'care' })),
        makeBtn('🏆 打开 59 彩蛋图鉴', 'btn-sm', () => runLoopAction('open-panel', { tab: 'eggs' })),
        makeBtn('📍 召唤 / 置前', 'btn-sm', () => runLoopAction('summon', {})),
        makeBtn('📌 贴回角落', 'btn-sm', () => runLoopAction('action', { id: 'dock' })),
        refs.eggBadge,
      );

      const actLabel = createEl('label', 'sub-label', '快捷互动、养成与番茄钟');
      const actRow = createEl('div', 'row');
      actRow.style.flexWrap = 'wrap';
      for (const [id, lbl] of [
        ['pat', '🖐 摸头'],
        ['groom', '🪥 顺毛打理'],
        ['nap', '😴 午睡/唤醒'],
        ['checkin', '📅 每日签到'],
        ['fortune', '🔮 星象签'],
        ['randomAi', '🎭 AI娘客串'],
        ['wand', '🪄 星光逗猫棒'],
        ['stroll', '🐾 桌边散步'],
      ]) {
        actRow.appendChild(makeBtn(lbl, 'btn-sm', () => runLoopAction('action', { id })));
      }

      const snackLabel = createEl('label', 'sub-label', '星光零食铺投喂 & 3D 番茄钟');
      const snackRow = createEl('div', 'row');
      snackRow.style.flexWrap = 'wrap';
      for (const [k, lbl] of SNACK_OPTIONS) {
        snackRow.appendChild(makeBtn(lbl, 'btn-sm', () => runLoopAction('action', { id: 'feed', arg: k })));
      }
      for (const [mins, lbl] of [[15, '⏱ 15m'], [25, '⏱ 25m'], [45, '⏱ 45m'], [0, '⏹ 停钟']]) {
        snackRow.appendChild(makeBtn(lbl, 'btn-sm', () => runLoopAction('action', { id: 'pomo', arg: mins })));
      }

      const accRow = createEl('label', 'field-row');
      accRow.style.marginTop = '8px';
      accRow.appendChild(createEl('span', '', '星光衣橱配饰'));
      refs.accSelect = createEl('select');
      for (const [aid, albl] of ACCESSORY_OPTIONS) {
        const opt = createEl('option', '', albl);
        opt.value = aid;
        refs.accSelect.appendChild(opt);
      }
      refs.accSelect.onchange = () => void runLoopAction('action', { id: 'acc', arg: refs.accSelect.value });
      accRow.appendChild(refs.accSelect);

      const spellRow = createEl('div', 'row');
      spellRow.style.marginTop = '8px';
      refs.spellInp = createEl('input');
      refs.spellInp.type = 'text';
      refs.spellInp.placeholder = '输入咒语暗号（如 hakimi / mygo / rickroll / 南北绿豆 / matrix）…';
      const castSpell = () => {
        const val = refs.spellInp.value.trim();
        if (!val) return;
        refs.spellInp.value = '';
        void runLoopAction('action', { id: 'spell', arg: val }, `✨ 已施放咒语：${val}`);
      };
      refs.spellInp.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        if (e.key === 'Enter') { e.preventDefault(); castSpell(); }
      });
      spellRow.append(refs.spellInp, makeBtn('✨ 施法测试', 'btn-sm btn-primary', castSpell));

      const sizeRow = createEl('div', 'row');
      sizeRow.style.marginTop = '8px';
      sizeRow.style.flexWrap = 'wrap';
      sizeRow.appendChild(createEl('span', 'sub-label', '桌宠尺寸：'));
      for (const [sz, lbl] of PET_SIZES) {
        const b = makeBtn(lbl, 'btn-sm', () => runLoopAction('set-size', { size: sz }));
        refs.sizeBtns.set(sz, b);
        sizeRow.appendChild(b);
      }

      const langRow = createEl('div', 'row');
      langRow.style.marginTop = '6px';
      langRow.style.flexWrap = 'wrap';
      langRow.appendChild(createEl('span', 'sub-label', '5 语种台词：'));
      for (const [lid, llbl] of LANG_OPTIONS) {
        const b = makeBtn(llbl, 'btn-sm', () => runLoopAction('set-prefs', { language: lid }, `语言已切换：${llbl}`));
        refs.langBtns.set(lid, b);
        langRow.appendChild(b);
      }

      const prefsWrap = createEl('div');
      const sTog = makeToggle('', '开启桌面语音与晶体合成音效', (val) => runLoopAction('set-prefs', { soundEnabled: val }));
      const bTog = makeToggle('', '开启桌宠头顶气泡台词', (val) => runLoopAction('set-prefs', { showBubbles: val }));
      const stTog = makeToggle('', '空闲时自动桌面漫步', (val) => runLoopAction('set-prefs', { autoStroll: val }));
      refs.soundToggle = sTog.input;
      refs.bubbleToggle = bTog.input;
      refs.strollToggle = stTog.input;
      prefsWrap.append(sTog.lbl, bTog.lbl, stTog.lbl);

      card.append(head, hint, topToggles, panelRow, actLabel, actRow, snackLabel, snackRow, accRow, spellRow, sizeRow, langRow, prefsWrap);
    }

    function ensureColorsCard() {
      const card = ensureCard('.tab-panel[data-panel="colors"]', 'hakimi-glass-theme-card');
      if (builtColors || !card) return;
      builtColors = true;

      const head = createEl('div', 'row-between');
      head.append(createEl('h2', '', '💎 哈基米玻璃材质与光影引擎 (Crystal / Velvet / Aurora)'), createEl('span', 'badge', 'Safe GPU'));
      const hint = createEl('p', 'hint', '开启哈基米玻璃材质时将自动互斥关闭社区 6 主题；已彻底移除高耗 Canvas 原型劫持与文档级关系伪类选择器。');

      const btnRow = createEl('div', 'row');
      btnRow.style.flexWrap = 'wrap';
      for (const [id, lbl] of GLASS_PRESETS) {
        const b = makeBtn(lbl, 'btn-sm', () => {
          void runSkinPatch({
            hakimiThemePreset: id,
            ...(id !== 'off' ? { enabled: true } : {}),
          }, id === 'off' ? '已关闭哈基米玻璃材质' : `已应用材质预设：${lbl}`);
        });
        refs.glassBtns.set(id, b);
        btnRow.appendChild(b);
      }

      const tWrap = createEl('div');
      tWrap.style.marginTop = '8px';
      for (const [key, lbl] of [
        ['hakimiTextureEnabled', '开启玻璃颗粒 / 丝绒微纹理叠加'],
        ['hakimiSpecularEnabled', '开启指针追光镜面反射高光'],
        ['hakimiVeilEnabled', '开启星海共鸣纱幕滤层'],
        ['hakimiMonolithEnabled', '开启侧栏 BSP 水晶碑棱镜图标'],
        ['hakimiSnowfallEnabled', '开启星尘轻雪柔光动画（后台自动停帧）'],
      ]) {
        const t = makeToggle('', lbl, (val) => void runSkinPatch({ [key]: val }));
        refs.glassSkinToggles.set(key, t.input);
        tWrap.appendChild(t.lbl);
      }

      const tuneBox = createEl('div');
      tuneBox.style.display = 'flex';
      tuneBox.style.flexDirection = 'column';
      tuneBox.style.gap = '6px';
      tuneBox.style.marginTop = '8px';

      const dimRow = createEl('label', 'field-row');
      dimRow.appendChild(createEl('span', '', '玻璃暗场遮罩 (Bg Dim)'));
      refs.bgDimInp = createEl('input');
      refs.bgDimInp.type = 'range';
      refs.bgDimInp.min = '0';
      refs.bgDimInp.max = '85';
      refs.bgDimInp.step = '1';
      refs.bgDimInp.value = '18';
      refs.bgDimVal = createEl('span', 'badge', '18%');
      refs.bgDimInp.oninput = () => {
        const pct = Number(refs.bgDimInp.value || 0);
        if (refs.bgDimVal) refs.bgDimVal.textContent = `${pct}%`;
      };
      refs.bgDimInp.onchange = () => {
        const pct = Math.max(0, Math.min(85, Number(refs.bgDimInp.value || 0)));
        void runSkinPatch({ hakimiBgDim: Math.round(pct) / 100 });
      };
      dimRow.append(refs.bgDimInp, refs.bgDimVal);

      const blurRow = createEl('label', 'field-row');
      blurRow.appendChild(createEl('span', '', '玻璃高斯模糊 (Bg Blur)'));
      refs.bgBlurInp = createEl('input');
      refs.bgBlurInp.type = 'range';
      refs.bgBlurInp.min = '0';
      blurRow.appendChild(refs.bgBlurInp);
      refs.bgBlurInp.max = '40';
      refs.bgBlurInp.step = '1';
      refs.bgBlurInp.value = '14';
      refs.bgBlurVal = createEl('span', 'badge', '14px');
      refs.bgBlurInp.oninput = () => {
        const px = Number(refs.bgBlurInp.value || 0);
        if (refs.bgBlurVal) refs.bgBlurVal.textContent = `${px}px`;
      };
      refs.bgBlurInp.onchange = () => {
        const px = Math.max(0, Math.min(40, Math.round(Number(refs.bgBlurInp.value || 0))));
        void runSkinPatch({ hakimiBgBlur: px });
      };
      blurRow.append(refs.bgBlurVal);

      const veilRow = createEl('label', 'field-row');
      veilRow.appendChild(createEl('span', '', '共鸣纱幕氛围 (Resonance Veil)'));
      refs.veilSelect = createEl('select');
      for (const [vid, vlbl] of [
        ['default', '原初星轨 (Default)'],
        ['twinstar', '双子星轨 (TwinStar)'],
        ['zerog', '反重力幽蓝 (Zero-G)'],
        ['konami', '超新星极光 (Konami)'],
        ['midnight', '午夜弦月 (Midnight)'],
        ['gold', '鎏金星冠 (Gold)'],
        ['matrix', '翡翠矩阵 (Matrix)'],
        ['alert', '绯红警戒 (Alert)'],
        ['sunset', '樱粉晚霞 (Sunset)'],
        ['deepsea', '深海星渊 (DeepSea)'],
        ['ojou', '皇室红茶 (Ojou)'],
      ]) {
        const opt = createEl('option', '', vlbl);
        opt.value = vid;
        refs.veilSelect.appendChild(opt);
      }
      refs.veilSelect.onchange = () => {
        void runSkinPatch({ hakimiVeilMode: refs.veilSelect.value, hakimiVeilEnabled: true });
      };
      veilRow.appendChild(refs.veilSelect);

      tuneBox.append(dimRow, blurRow, veilRow);
      card.append(head, hint, btnRow, tWrap, tuneBox);
    }

    function ensureWallpaperCard() {
      const card = ensureCard('.tab-panel[data-panel="wallpaper"]', 'hakimi-wallpaper-builtin-card');
      if (builtWallpaper || !card) return;
      builtWallpaper = true;

      const head = createEl('div', 'row-between');
      head.append(createEl('h2', '', '🌠 哈基米星海内置精选壁纸（转码硬解瘦身版）'), createEl('span', 'badge', '5.9 MiB H.264'));
      const hint = createEl('p', 'hint', '原 88.9 MiB 4K HEVC 已无损转码为高兼容 1080p 8-bit H.264 极光星海视频，零黑屏卡顿一键应用。');
      const row = createEl('div', 'row');
      row.style.flexWrap = 'wrap';
      row.append(
        makeBtn('🎬 应用哈基米星海动态视频壁纸', 'btn-sm btn-primary', () => {
          void runSkinPatch({ enabled: true, wallpaperEnabled: true, activeWallpaper: 'hakimi-starlight-video' }, '已切换：哈基米星海动态壁纸');
        }),
        makeBtn('🖼 应用哈基米星海静态插画壁纸', 'btn-sm', () => {
          void runSkinPatch({ enabled: true, wallpaperEnabled: true, activeWallpaper: 'hakimi-starlight-still' }, '已切换：哈基米星海静态插画');
        }),
      );
      card.append(head, hint, row);
    }

    function ensureContextCard() {
      const card = ensureCard('.tab-panel[data-panel="context"]', 'hakimi-custom-quota-card');
      if (builtContext || !card) return;
      builtContext = true;

      const head = createEl('div', 'row-between');
      head.append(createEl('h2', '', '🔐 自定义套餐额度 API 与手动配额（SSRF 加固版）'), createEl('span', 'badge', 'HTTPS + 加密存储'));
      const hint = createEl('p', 'hint', '支持 NewAPI / OneAPI 与通用 JSON；严禁内网/元数据 IP，更换接口 URL 自动清空旧 Key 防窃取，密钥本机加密隔离存储。');

      const form = createEl('div');
      form.style.display = 'flex';
      form.style.flexDirection = 'column';
      form.style.gap = '6px';

      refs.quotaPlanInp = createEl('input');
      refs.quotaPlanInp.type = 'text';
      refs.quotaPlanInp.placeholder = '套餐名称（如：NewAPI 月度包）';

      refs.quotaUrlInp = createEl('input');
      refs.quotaUrlInp.type = 'text';
      refs.quotaUrlInp.placeholder = 'HTTPS 查询接口 URL（必须为 https:// 公网地址）';

      refs.quotaKeyInp = createEl('input');
      refs.quotaKeyInp.type = 'password';
      refs.quotaKeyInp.placeholder = 'Bearer API Key（留空保持原有；更换 URL 时须重新填写）';
      refs.quotaKeyInp.autocomplete = 'off';

      const numRow = createEl('div', 'row');
      refs.quotaRemInp = createEl('input');
      refs.quotaRemInp.type = 'number';
      refs.quotaRemInp.min = '0';
      refs.quotaRemInp.placeholder = '手动剩余额度';
      refs.quotaTotInp = createEl('input');
      refs.quotaTotInp.type = 'number';
      refs.quotaTotInp.min = '0';
      refs.quotaTotInp.placeholder = '手动总额度';
      numRow.append(refs.quotaRemInp, refs.quotaTotInp);

      refs.quotaStatusEl = createEl('p', 'hint', '当前状态：尚未配置自定义配额');

      const btnRow = createEl('div', 'row');
      btnRow.style.flexWrap = 'wrap';
      btnRow.append(
        makeBtn('💾 保存并立即查询', 'btn-sm btn-primary', async () => {
          if (!api?.hakimiQuotaAction) return;
          try {
            const payload = {
              planName: refs.quotaPlanInp.value.trim(),
              apiUrl: refs.quotaUrlInp.value.trim(),
              apiKey: refs.quotaKeyInp.value.trim() ? refs.quotaKeyInp.value.trim() : '__KEEP__',
              manualRemain: Number(refs.quotaRemInp.value || 0),
              manualTotal: Number(refs.quotaTotInp.value || 0),
            };
            refs.quotaKeyInp.value = '';
            const res = await api.hakimiQuotaAction('save', payload);
            if (res?.full && applyState) applyState(res.full);
            if (toast) toast(res?.ok ? '配额配置已保存并刷新' : `提示：${res?.error || '保存完成'}`);
          } catch (err) {
            if (toast) toast(err?.message || '保存失败');
          }
        }),
        makeBtn('🔄 刷新配额', 'btn-sm', async () => {
          const res = await api?.hakimiQuotaAction?.('refresh', { force: true });
          if (res?.full && applyState) applyState(res.full);
          if (toast) toast(res?.ok ? '配额已刷新' : (res?.error || '刷新失败'));
        }),
        makeBtn('🧹 清空配置与密钥', 'btn-sm', async () => {
          const res = await api?.hakimiQuotaAction?.('clear', {});
          if (refs.quotaUrlInp) refs.quotaUrlInp.value = '';
          if (refs.quotaKeyInp) refs.quotaKeyInp.value = '';
          if (res?.full && applyState) applyState(res.full);
          if (toast) toast('已清空自定义配额与本地密钥');
        }),
      );

      form.append(refs.quotaPlanInp, refs.quotaUrlInp, refs.quotaKeyInp, numRow, refs.quotaStatusEl, btnRow);
      card.append(head, hint, form);
    }

    function ensureSystemCard() {
      const card = ensureCard('.tab-panel[data-panel="system"]', 'hakimi-diagnostic-card');
      if (builtSystem || !card) return;
      builtSystem = true;

      const head = createEl('div', 'row-between');
      head.append(createEl('h2', '', '🩺 一键脱敏诊断包导出（增强秘密剥离）'), createEl('span', 'badge', 'Zero PII / Key Leak'));
      const hint = createEl('p', 'hint', '自动脱敏 JSON 内嵌 apiKey、转义 Windows 用户路径、JWT、AKIA/Token 与邮箱，绝不外泄明文密钥。');

      refs.diagCatSel = createEl('select');
      for (const [cid, clbl] of DIAG_CATS) {
        const opt = createEl('option', '', clbl);
        opt.value = cid;
        refs.diagCatSel.appendChild(opt);
      }
      refs.diagTitleInp = createEl('input');
      refs.diagTitleInp.type = 'text';
      refs.diagTitleInp.placeholder = '问题简述标题…';

      refs.diagDescTa = createEl('textarea');
      refs.diagDescTa.rows = 3;
      refs.diagDescTa.placeholder = '复现步骤或异常现象描述（保存/预览前自动脱敏）…';

      refs.diagPre = createEl('pre', '', '点击下方「生成脱敏预览」查看结构化 JSON…');
      refs.diagPre.style.maxHeight = '140px';
      refs.diagPre.style.overflow = 'auto';
      refs.diagPre.style.fontSize = '11px';

      const getDiagPayload = () => ({
        category: refs.diagCatSel.value,
        title: refs.diagTitleInp.value,
        description: refs.diagDescTa.value,
        includeConfig: true,
        includeLogs: true,
      });

      const btnRow = createEl('div', 'row');
      btnRow.style.flexWrap = 'wrap';
      btnRow.append(
        makeBtn('👁 生成脱敏预览', 'btn-sm', async () => {
          const res = await api?.hakimiDiagnosticAction?.('preview', getDiagPayload());
          if (res?.bundle?.fullMarkdown) refs.diagPre.textContent = res.bundle.fullMarkdown;
        }),
        makeBtn('📋 复制脱敏 Markdown', 'btn-sm', async () => {
          const res = await api?.hakimiDiagnosticAction?.('copy', getDiagPayload());
          if (res?.bundle?.fullMarkdown) refs.diagPre.textContent = res.bundle.fullMarkdown;
          if (toast) toast('已复制脱敏诊断包到剪贴板');
        }),
        makeBtn('💾 导出 .md 文件到诊断目录', 'btn-sm btn-primary', async () => {
          const res = await api?.hakimiDiagnosticAction?.('export', getDiagPayload());
          if (res?.bundle?.fullMarkdown) refs.diagPre.textContent = res.bundle.fullMarkdown;
          if (toast) toast(res?.exportedPath ? `已导出至：${res.exportedPath}` : '导出完成');
        }),
      );

      const form = createEl('div');
      form.style.display = 'flex';
      form.style.flexDirection = 'column';
      form.style.gap = '6px';
      form.append(refs.diagCatSel, refs.diagTitleInp, refs.diagDescTa, btnRow, refs.diagPre);
      card.append(head, hint, form);
    }

    function render(data) {
      ensurePetsCard();
      ensureColorsCard();
      ensureWallpaperCard();
      ensureContextCard();
      ensureSystemCard();

      const skin = data?.skin?.settings || data?.skin || {};
      const lp = data?.hakimiLoopPet || {};
      const ps = lp?.petState || {};
      const running = Boolean(lp?.enabled);

      if (refs.petToggle) refs.petToggle.checked = running;
      if (refs.petBadge) refs.petBadge.textContent = running ? '运行中 ✦' : '已关闭';
      if (refs.railCatToggle) refs.railCatToggle.checked = Boolean(skin.hakimiRailCatEnabled);
      if (refs.soundToggle) refs.soundToggle.checked = ps.soundEnabled !== false;
      if (refs.bubbleToggle) refs.bubbleToggle.checked = ps.showBubbles !== false;
      if (refs.strollToggle) refs.strollToggle.checked = Boolean(ps.autoStroll);
      if (refs.accSelect && ps.care?.equippedAcc) refs.accSelect.value = ps.care.equippedAcc;

      const eggCount = Array.isArray(ps.unlockedEggs) ? ps.unlockedEggs.length : 0;
      if (refs.eggBadge) refs.eggBadge.textContent = `彩蛋 ${eggCount} / 59 · ${ps.affinity || 0} ♥`;

      for (const [sz, btn] of refs.sizeBtns.entries()) {
        btn.classList.toggle('btn-primary', (ps.sizePx || 240) === sz);
      }
      for (const [lid, btn] of refs.langBtns.entries()) {
        btn.classList.toggle('btn-primary', (ps.language || 'zh-CN') === lid);
      }

      const curPreset = skin.hakimiThemePreset || 'off';
      for (const [id, btn] of refs.glassBtns.entries()) {
        btn.classList.toggle('btn-primary', curPreset === id);
      }
      for (const [key, inp] of refs.glassSkinToggles.entries()) {
        if (key === 'hakimiTextureEnabled' || key === 'hakimiSpecularEnabled') {
          inp.checked = skin[key] !== false;
        } else {
          inp.checked = Boolean(skin[key]);
        }
      }
      const dimPct = Math.round(Math.max(0, Math.min(85, (Number(skin.hakimiBgDim ?? 0.18) * 100))));
      if (refs.bgDimInp && document.activeElement !== refs.bgDimInp) refs.bgDimInp.value = String(dimPct);
      if (refs.bgDimVal) refs.bgDimVal.textContent = `${dimPct}%`;
      const blurPx = Math.round(Math.max(0, Math.min(40, Number(skin.hakimiBgBlur ?? 14))));
      if (refs.bgBlurInp && document.activeElement !== refs.bgBlurInp) refs.bgBlurInp.value = String(blurPx);
      if (refs.bgBlurVal) refs.bgBlurVal.textContent = `${blurPx}px`;
      if (refs.veilSelect && document.activeElement !== refs.veilSelect) {
        refs.veilSelect.value = skin.hakimiVeilMode || 'default';
      }

      const q = data?.hakimiQuota || null;
      if (q) {
        if (refs.quotaPlanInp && document.activeElement !== refs.quotaPlanInp && q.planName) refs.quotaPlanInp.value = q.planName;
        if (refs.quotaUrlInp && document.activeElement !== refs.quotaUrlInp && q.apiUrl) refs.quotaUrlInp.value = q.apiUrl;
        if (refs.quotaStatusEl) {
          const last = q.lastResult;
          const parts = [];
          parts.push(q.hasApiKey ? `已存密钥 (${q.maskedKey})` : '未配置密钥');
          if (last?.headline) parts.push(last.headline);
          if (last?.error) parts.push(`错误：${last.error}`);
          refs.quotaStatusEl.textContent = `状态：${parts.join(' · ')}`;
        }
      }
    }

    return { render };
  }

  window.AgyHubHakimiLoop = {
    createHubHakimiLoop,
  };
})();
