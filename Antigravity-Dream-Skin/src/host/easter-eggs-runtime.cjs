/**
 * @file 12 Public + 1 Secret Easter Egg Catalog, WebAudio + Isolated MP3 SFX & Full Unmount (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/theme/host-theme-config.mjs:86-406 & src/cdp/host-easter-eggs-runtime.mjs)
 * under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Uses `.textContent` exclusively, avoids relational has-selectors, and performs zero base64 asset inlining.
 */

const { OVERLAY_Z_TOKENS, MOTION_TOKENS } = require('../../../shared/overlay-motion-tokens.cjs');

const CRYSTAL_STORY_CURRENT_CHAPTER = 1;
const CRYSTAL_STORY_CHAPTERS = Object.freeze([
  {
    chapter: 1,
    id: 'ch1-whisper',
    title: '第 1 章 · 晶中梦呓',
    status: 'unlocked',
    unlockedInVersion: '0.8.2',
    requiredClicks: 10,
    bubbleText: '主人，喵喵在睡觉呀',
    rattleAudio: 'crystal-rattle.mp3',
    voiceAudios: ['crystal-ch1-help.mp3', 'crystal-ch1-sleep-pout.mp3'],
  },
]);

const EASTER_EGG_CATALOG = Object.freeze([
  { id: 'dock-spinosaurus', scope: 'host', widget: '输入栏小猫挂件', title: '脊背龙形态·极怒哈气', meme: '脊背龙形态 / 极怒哈气', gesture: '双击输入栏小猫立绘', hint: '对着输入框边的小猫连点两下试试，当心炸毛…' },
  { id: 'emblem-crystal-rescue', scope: 'host', secret: true, widget: '首页星钻', title: '晶中微语', meme: '隐藏彩蛋', gesture: '', hint: '' },
  { id: 'stage-mambo-choir', scope: 'host', widget: '首页 5 角色迎宾舞台', title: '哈基米曼波大合唱', meme: '哈基米曼波 / 阿西嘎', gesture: '6 秒内连点 >=3 位角色或双击舞台横幅', hint: '依次点亮首页舞台上的哈基米们，或双击舞台横幅…' },
  { id: 'watermark-maodie', scope: 'host', widget: '右下角角色水印', title: '圆头耄耋·博古架降临', meme: '圆头耄耋', gesture: '双击对话区右下角水印位置', hint: '在对话区右下角水印位置双击…' },
  { id: 'outline-liquid-cat', scope: 'host', widget: '对话轮次导航栏', title: '液体猫·果冻拉长回弹', meme: '液体猫', gesture: '双击对话轮次导航栏', hint: '在对话区轮次导航圆点条上双击…' },
  { id: 'ask-claw-lottery', scope: 'host', widget: '提问选择思考舞台', title: '哈基米抓阄·猫爪拍板', meme: '抓阄占卜', gesture: '点击沉思小猫或思考气泡', hint: '遇到多选提问时，点一下左边沉思的小猫或选项气泡…' },
  { id: 'code-knead-stamp', scope: 'host', widget: '代码块标题栏', title: '哈基米踩奶质检·盖章', meme: '踩奶质检', gesture: '双击代码块标题栏', hint: '双击代码块标题区…' },
  { id: 'minibar-cyber-rave', scope: 'host', widget: '挂件右键标题菜单', title: '哈基米私人电音霓虹秀', meme: '哈基米私人音乐', gesture: '2 秒内连点挂件菜单标题 3 次', hint: '打开挂件右键菜单，连点标题栏三次…' },
  { id: 'ctx-dingdong-box', scope: 'host', widget: '挂件快捷菜单', title: '叮咚鸡·哈基米运势盲盒', meme: '叮咚鸡运势签', gesture: '点击右键菜单神秘彩蛋行或 Alt+右键', hint: '右键点击输入栏小猫挂件查看神秘彩蛋行…' },
  { id: 'meme-chubby-pop', scope: 'host', widget: '行内活跃小猫', title: '胖宝宝充气膨胀', meme: '胖宝宝爆小鱼干', gesture: '连点活跃行内小猫 3 次', hint: '连续点击对话里的活跃行内小猫…' },
  { id: 'sidecar-zoomies', scope: 'sidecar', widget: '伴侣实时状态徽章', title: '凌晨三点·哈基米跑酷', meme: '凌晨三点跑酷', gesture: '双击或点击彩蛋徽章', hint: '在控制中心或伴侣徽章触发深夜跑酷…' },
  { id: 'sidecar-dried-fish', scope: 'sidecar', widget: '5 角色投喂互动', title: '投喂小鱼干·全窝围观', meme: '小鱼干全窝围观', gesture: '双击舞台小鱼干或彩蛋墙触发', hint: '投喂一条小鱼干吸引五猫围观…' },
  { id: 'workshop-alchemy', scope: 'sidecar', widget: '皮肤工坊试妆台', title: '哈基米炼丹盲盒试妆', meme: '炼丹盲盒试妆', gesture: '在控制中心点击炼丹试妆彩蛋', hint: '开启一次神秘造型炼丹占卜…' },
]);

const PUBLIC_EASTER_EGG_CATALOG = Object.freeze(EASTER_EGG_CATALOG.filter((e) => !e.secret));
const PUBLIC_EASTER_EGG_IDS = new Set(PUBLIC_EASTER_EGG_CATALOG.map((e) => e.id));
const ALLOWED_EASTER_EGG_IDS = new Set(EASTER_EGG_CATALOG.map((e) => e.id));

const ROLE_PALETTES = Object.freeze({
  neon: { id: 'neon', label: 'Neon · 炫彩哈基米', crestTitle: 'NEON · GEMINEKO', primary: '#3B82F6', accent2: '#EC4899', accent3: '#22D3EE', glow: 'rgba(59,130,246,0.38)' },
  hydrogen: { id: 'hydrogen', label: 'Hydrogen · 星穹闪电猫', crestTitle: 'HYDROGEN · GEMINI', primary: '#8B5CF6', accent2: '#F472B6', accent3: '#FBBF24', glow: 'rgba(139,92,246,0.36)' },
  carbon: { id: 'carbon', label: 'Carbon · 五彩斑斓的黑', crestTitle: 'CARBON · GRAPHENE', primary: '#6366F1', accent2: '#F43F5E', accent3: '#F59E0B', glow: 'rgba(99,102,241,0.38)' },
  claude: { id: 'claude', label: 'Claude · 橘发大小姐', crestTitle: 'CLAUDE · MAID', primary: '#F97316', accent2: '#FBBF24', accent3: '#FB7185', glow: 'rgba(249,115,22,0.36)' },
  gpt: { id: 'gpt', label: 'GPT · 白紫小龙娘', crestTitle: 'GPT · SOL DRAGON', primary: '#A855F7', accent2: '#C4B5FD', accent3: '#818CF8', glow: 'rgba(168,85,247,0.36)' },
});

function buildHostEasterEggsRuntimeSnippet() {
  return `  function createAgyEasterEggsRuntime(ctx, audioHelpers) {
    const STYLE_ID = 'agy-hive-eggs-style-v1';
    const TOAST_ID = 'agy-hive-egg-toast';
    const FX_CLASS = 'agy-egg-temp-fx';
    const CATALOG = ${JSON.stringify(EASTER_EGG_CATALOG)};
    const CATALOG_MAP = new Map(CATALOG.map((it) => [it.id, it]));
    const PUBLIC_CATALOG = CATALOG.filter((it) => !it.secret);

    const mediaOrigin = String(ctx?.mediaOrigin || '');
    const mediaToken = String(ctx?.mediaToken || '');
    let cfg = ctx?.config && typeof ctx.config === 'object' ? ctx.config : {};
    let stopped = false;

    const timers = new Set();
    const intervals = new Set();
    const activeAudios = new Set();
    const activePoolHandles = new Set();
    const unlockedSet = new Set(Array.isArray(cfg.easterEggs?.unlocked) ? cfg.easterEggs.unlocked : []);

    let mamboHits = [];
    let spinoTimer = null;
    let maodieTimer = null;
    let crystalClicks = 0;
    let chubbyCount = 0;

    const FORTUNE_QUOTES = [
      '上上签：今日代码零报错，南北绿豆浆管饱 🫛',
      '大吉签：圆头耄耋护体，Review 一遍通过 👑',
      '中吉签：遇到玄学 Bug 先哈一口气再重构 ⚡',
      '欧皇签：缓存命中率 99%，全部单测全绿 ✨',
      '战猫签：开脊背龙形态守护核心架构 🦖',
      '曼波签：哈基米曼波！喝口水喘口气再修 🎵',
      '液体签：像液体猫一样顺滑通过布局适配 💧',
      '小鱼干签：今天适合犒劳自己一顿 🐟',
    ];

    function tokenUrl(relPath) {
      if (!mediaOrigin) return '';
      const clean = String(relPath || '').replace(/^\\/+/, '');
      const sep = clean.indexOf('?') >= 0 ? '&' : '?';
      return mediaOrigin + '/' + clean + (mediaToken ? sep + 'token=' + encodeURIComponent(mediaToken) : '');
    }

    function setManagedTimeout(fn, ms) {
      const id = setTimeout(() => {
        timers.delete(id);
        if (!stopped) fn();
      }, ms);
      timers.add(id);
      return id;
    }

    function isAllowed() {
      return !stopped && cfg.enabled !== false && cfg.focusMode !== true && cfg.easterEggs?.enabled !== false;
    }

    function isSoundOn() {
      if (document.hidden || !isAllowed()) return false;
      return Boolean(audioHelpers?.isTrackEnabled?.('sfx'));
    }

    function ensureStyle() {
      if (!document.head || document.getElementById(STYLE_ID)) return;
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = \`
#\${TOAST_ID} {
  position: fixed;
  top: 22px;
  left: 50%;
  transform: translateX(-50%);
  z-index: var(--agy-z-toast, ${OVERLAY_Z_TOKENS.toast});
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 9px 16px;
  border-radius: 999px;
  background: rgba(16, 18, 34, 0.92);
  color: #f8fafc;
  border: 1.5px solid rgba(167, 139, 250, 0.72);
  box-shadow: 0 18px 42px -12px rgba(139, 92, 246, 0.45);
  font-size: 12.5px;
  font-weight: 700;
  pointer-events: auto;
  animation: agyEggToastIn ${MOTION_TOKENS.durBase} ${MOTION_TOKENS.easeSpring};
}
@keyframes agyEggToastIn {
  0% { opacity: 0; transform: translate(-50%, -12px) scale(0.95); }
  100% { opacity: 1; transform: translate(-50%, 0) scale(1); }
}
.agy-egg-spino-active .agy-hive-dock-cat {
  filter: drop-shadow(0 0 18px rgba(236, 72, 153, 0.85)) !important;
  transform: scale(1.12);
}
.agy-egg-spino-wave, .agy-egg-paw-step, .agy-egg-chubby-badge {
  position: fixed;
  z-index: var(--agy-z-popover, ${OVERLAY_Z_TOKENS.popover});
  pointer-events: none;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  color: #fff;
  background: linear-gradient(90deg, #e11d48, #9333ea);
  box-shadow: 0 4px 14px rgba(225, 29, 72, 0.45);
  animation: agyEggFloatUp 1s ease-out forwards;
}
@keyframes agyEggFloatUp {
  0% { opacity: 1; transform: translateY(0) scale(0.8); }
  100% { opacity: 0; transform: translateY(-42px) scale(1.15); }
}
.agy-egg-maodie-card, .agy-egg-fortune-card {
  position: fixed;
  right: 26px;
  bottom: 92px;
  z-index: var(--agy-z-popover, ${OVERLAY_Z_TOKENS.popover});
  max-width: 300px;
  padding: 12px 14px;
  border-radius: 16px;
  background: rgba(18, 20, 38, 0.94);
  color: #f8fafc;
  border: 1.5px solid rgba(245, 158, 11, 0.72);
  box-shadow: 0 16px 38px rgba(245, 158, 11, 0.35);
  font-size: 12.5px;
  pointer-events: none;
}
.agy-egg-maodie-card img, .agy-egg-fortune-card img {
  width: 96px;
  height: 96px;
  object-fit: contain;
  display: block;
  margin: 0 auto 6px;
}
.agy-egg-liquid-stretch { animation: agyLiquidStretch 0.95s cubic-bezier(.28,1.5,.42,1) !important; }
@keyframes agyLiquidStretch {
  0%, 100% { transform: scale(1, 1); }
  30% { transform: scale(0.75, 1.45); }
  65% { transform: scale(1.18, 0.85); }
}
.agy-egg-mambo-dance .agy-home-actor { animation: agyMamboDance 0.42s ease-in-out infinite alternate !important; }
@keyframes agyMamboDance {
  0% { transform: translate(-4px, 0) rotate(-5deg); }
  100% { transform: translate(4px, -5px) rotate(5deg); }
}
.agy-egg-code-stamp {
  display: inline-flex;
  align-items: center;
  margin-left: 8px;
  padding: 1px 8px;
  border-radius: 6px;
  border: 1.5px solid #ef4444;
  color: #ef4444;
  font-size: 11px;
  font-weight: 800;
  transform: rotate(-3deg);
  background: rgba(239, 68, 68, 0.08);
}
.agy-egg-rave-mode {
  box-shadow: 0 0 28px rgba(236, 72, 153, 0.65), 0 0 0 2px rgba(34, 211, 238, 0.75) !important;
}
.agy-egg-lottery-pick {
  outline: 2.5px solid #f59e0b !important;
  box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.25) !important;
}
@media (prefers-reduced-motion: reduce) {
  #\${TOAST_ID}, .agy-egg-spino-wave, .agy-egg-paw-step, .agy-egg-chubby-badge, .agy-egg-liquid-stretch, .agy-egg-mambo-dance .agy-home-actor {
    animation: none !important;
    transition: none !important;
  }
}
      \`;
      document.head.appendChild(st);
    }

    function playEggSfx(kind, mp3RelPath = '') {
      if (!isSoundOn()) return;
      const key = 'egg:' + String(kind || 'sfx');
      const handle = { kind: 'sfx', key };
      if (!audioHelpers.pool.acquire(key, handle)) return;
      activePoolHandles.add(handle);
      const release = () => {
        if (activePoolHandles.delete(handle)) audioHelpers.pool.release(handle);
      };

      const mp3Url = mp3RelPath ? tokenUrl(mp3RelPath) : '';
      if (mp3Url && typeof Audio === 'function') {
        try {
          const audio = new Audio(mp3Url);
          audio.playbackRate = audioHelpers.computeSfxPlaybackRate(1);
          const untrack = audioHelpers.registerSfxAudio(audio, 0.78);
          activeAudios.add(audio);
          const done = () => {
            activeAudios.delete(audio);
            untrack();
            release();
          };
          audio.addEventListener('ended', done, { once: true });
          audio.addEventListener('error', () => {
            done();
            playSynthTone();
          }, { once: true });
          audio.play().catch(() => { done(); playSynthTone(); });
          return;
        } catch {}
      }
      playSynthTone();

      function playSynthTone() {
        try {
          const ac = audioHelpers.getAudioContext();
          const out = audioHelpers.getSfxOutputNode();
          if (!ac || !out) { release(); return; }
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = 'triangle';
          const rate = audioHelpers.computeSfxPlaybackRate(1);
          osc.frequency.setValueAtTime(520 * rate, ac.currentTime);
          osc.frequency.exponentialRampToValueAtTime(880 * rate, ac.currentTime + 0.14);
          gain.gain.setValueAtTime(0.08, ac.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.16);
          osc.connect(gain);
          gain.connect(out);
          osc.start();
          osc.stop(ac.currentTime + 0.17);
          osc.onended = release;
        } catch {
          release();
        }
      }
    }

    function showEggToast(egg) {
      if (!egg || !document.body) return;
      ensureStyle();
      const old = document.getElementById(TOAST_ID);
      if (old) old.remove();
      const toast = document.createElement('div');
      toast.id = TOAST_ID;
      toast.setAttribute('data-agy-hive-own', '1');
      toast.textContent = '✨ 彩蛋解锁 [' + unlockedSet.size + '/' + PUBLIC_CATALOG.length + ']：' + egg.title;
      document.body.appendChild(toast);
      setManagedTimeout(() => {
        if (toast.isConnected) toast.remove();
      }, 3200);
    }

    function unlockEgg(eggId) {
      const egg = CATALOG_MAP.get(eggId);
      if (!egg) return false;
      const isNew = !unlockedSet.has(eggId);
      unlockedSet.add(eggId);
      if (isNew) {
        showEggToast(egg);
        try {
          ctx?.onUnlockEgg?.(eggId, Array.from(unlockedSet));
        } catch {}
      }
      return true;
    }

    function spawnTempCard(cls, text, imgRelPath = '', ttlMs = 3400) {
      if (!document.body) return null;
      ensureStyle();
      const card = document.createElement('div');
      card.className = cls + ' ' + FX_CLASS;
      card.setAttribute('data-agy-hive-own', '1');
      if (imgRelPath) {
        const img = document.createElement('img');
        img.alt = '';
        img.src = tokenUrl(imgRelPath);
        img.addEventListener('error', () => img.remove(), { once: true });
        card.appendChild(img);
      }
      const p = document.createElement('div');
      p.textContent = text;
      card.appendChild(p);
      document.body.appendChild(card);
      setManagedTimeout(() => {
        if (card.isConnected) card.remove();
      }, ttlMs);
      return card;
    }

    function triggerById(eggId, anchorEl = null) {
      if (!isAllowed() || !CATALOG_MAP.has(eggId)) return false;
      ensureStyle();
      unlockEgg(eggId);

      if (eggId === 'dock-spinosaurus') {
        const dock = anchorEl || document.getElementById('agy-hive-composer-dock');
        if (dock) {
          dock.classList.add('agy-egg-spino-active');
          clearTimeout(spinoTimer);
          spinoTimer = setManagedTimeout(() => dock.classList.remove('agy-egg-spino-active'), 3600);
        }
        playEggSfx('spino', 'hive-audio/egg-spinosaurus-hiss.mp3');
        ctx?.showBubble?.('🦖 警告！已切换极怒脊背龙形态——别再戳了哈！', 3200, { role: 'neon' });
        return true;
      }

      if (eggId === 'stage-mambo-choir') {
        const stage = anchorEl || document.getElementById('agy-hive-home-stage');
        if (stage) {
          stage.classList.add('agy-egg-mambo-dance');
          setManagedTimeout(() => stage.classList.remove('agy-egg-mambo-dance'), 3200);
        }
        playEggSfx('mambo', 'hive-audio/egg-mambo-choir.mp3');
        ctx?.showBubble?.('🎵 哈基米曼波大合唱启动——全员摇摆！', 3200, { role: 'hydrogen' });
        return true;
      }

      if (eggId === 'watermark-maodie') {
        playEggSfx('maodie', 'hive-audio/egg-maodie-boss.mp3');
        spawnTempCard('agy-egg-maodie-card', '👑 圆头耄耋降临：代码零 Bug 护体！', 'hive-sprites/egg-maodie-boss.png', 3600);
        clearTimeout(maodieTimer);
        maodieTimer = setManagedTimeout(() => {}, 3600);
        return true;
      }

      if (eggId === 'outline-liquid-cat') {
        const nav = anchorEl || document.getElementById('agy-tools-timeline-rail') || document.querySelector('[data-testid="conversation-navigator"]');
        if (nav) {
          nav.classList.add('agy-egg-liquid-stretch');
          setManagedTimeout(() => nav.classList.remove('agy-egg-liquid-stretch'), 1000);
        }
        playEggSfx('liquid', 'hive-audio/egg-liquid-cat.mp3');
        ctx?.showBubble?.('💧 液体猫已就位：再深的对话流也能果冻弹性穿梭！', 2800, { role: 'carbon' });
        return true;
      }

      if (eggId === 'ask-claw-lottery') {
        playEggSfx('claw', 'hive-audio/egg-claw-lottery.mp3');
        const opts = document.querySelectorAll('[data-testid="ask-question-option"], [role="radio"]');
        if (opts.length > 0) {
          const picked = opts[Math.floor(Math.random() * opts.length)];
          picked.classList.add('agy-egg-lottery-pick');
          setManagedTimeout(() => picked.classList.remove('agy-egg-lottery-pick'), 2800);
        }
        ctx?.showBubble?.('🐾 猫爪占卜：本喵凭直觉推荐这个选项！', 2800, { role: 'neon' });
        return true;
      }

      if (eggId === 'code-knead-stamp') {
        playEggSfx('stamp');
        const targetPre = anchorEl || document.querySelector('pre');
        if (targetPre && !targetPre.querySelector('.agy-egg-code-stamp')) {
          const stamp = document.createElement('span');
          stamp.className = 'agy-egg-code-stamp ' + FX_CLASS;
          stamp.textContent = '🐾 哈基米踩奶质检 ✓';
          targetPre.prepend(stamp);
          setManagedTimeout(() => stamp.remove(), 3500);
        }
        ctx?.showBubble?.('💮 踩奶质检完成，这行代码很顺滑喵~', 2600, { role: 'claude' });
        return true;
      }

      if (eggId === 'minibar-cyber-rave') {
        playEggSfx('rave');
        const dock = anchorEl || document.getElementById('agy-hive-composer-dock');
        if (dock) {
          dock.classList.add('agy-egg-rave-mode');
          setManagedTimeout(() => dock.classList.remove('agy-egg-rave-mode'), 3200);
        }
        ctx?.showBubble?.('🎧 霓虹电音派对模式已开启！', 2800, { role: 'neon' });
        return true;
      }

      if (eggId === 'ctx-dingdong-box') {
        playEggSfx('fortune');
        const line = FORTUNE_QUOTES[Math.floor(Math.random() * FORTUNE_QUOTES.length)];
        spawnTempCard('agy-egg-fortune-card', '🫛 叮咚鸡签筒：' + line, 'hive-sprites/egg-greenbean-soy.png', 4000);
        return true;
      }

      if (eggId === 'meme-chubby-pop') {
        playEggSfx('chubby', 'hive-audio/egg-chubby-pop.mp3');
        chubbyCount += 1;
        const badge = document.createElement('div');
        badge.className = 'agy-egg-chubby-badge ' + FX_CLASS;
        badge.textContent = '🐟 爆出小鱼干 x' + chubbyCount + '!';
        badge.style.left = '50%';
        badge.style.top = '45%';
        document.body?.appendChild(badge);
        setManagedTimeout(() => badge.remove(), 1200);
        return true;
      }

      if (eggId === 'sidecar-zoomies') {
        playEggSfx('zoomies', 'hive-audio/egg-dried-fish.mp3');
        ctx?.showBubble?.('💨 凌晨三点哈基米跑酷冲刺中——拦不住喵！', 3000, { role: 'hydrogen' });
        return true;
      }

      if (eggId === 'sidecar-dried-fish') {
        playEggSfx('fish', 'hive-audio/egg-dried-fish.mp3');
        ctx?.showBubble?.('🐟 全窝五位哈基米已被小鱼干成功吸引过来啦！', 3000, { role: 'gpt' });
        return true;
      }

      if (eggId === 'workshop-alchemy') {
        playEggSfx('alchemy');
        ctx?.showBubble?.('⚗️ 炼丹炉出货：今日幸运皮肤是星冕礼服喵~', 3000, { role: 'claude' });
        return true;
      }

      if (eggId === 'emblem-crystal-rescue') {
        crystalClicks += 1;
        playEggSfx('crystal', 'hive-audio/crystal-rattle.mp3');
        ctx?.showBubble?.('💎 晶中微语（第 ' + crystalClicks + ' 次轻叩）：主人，喵喵在里面加油呢~', 3200, { role: 'neon' });
        return true;
      }

      return false;
    }

    function recordHomeStageHit(roleId) {
      const now = Date.now();
      mamboHits = mamboHits.filter((h) => now - h.at <= 6000);
      mamboHits.push({ role: String(roleId || 'neon'), at: now });
      const distinct = new Set(mamboHits.map((h) => h.role));
      if (distinct.size >= 3 || mamboHits.length >= 4) {
        mamboHits = [];
        triggerById('stage-mambo-choir');
      }
    }

    function updateConfig(nextCfg) {
      cfg = nextCfg && typeof nextCfg === 'object' ? nextCfg : {};
      if (Array.isArray(cfg.easterEggs?.unlocked)) {
        for (const id of cfg.easterEggs.unlocked) {
          if (CATALOG_MAP.has(id)) unlockedSet.add(id);
        }
      }
      if (!isAllowed()) {
        document.querySelectorAll('.' + FX_CLASS + ', #' + TOAST_ID).forEach((el) => el.remove());
      }
    }

    function getState() {
      return {
        unlocked: Array.from(unlockedSet),
        totalPublic: PUBLIC_CATALOG.length,
      };
    }

    function unmount() {
      stopped = true;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      for (const id of intervals) clearInterval(id);
      intervals.clear();
      for (const audio of Array.from(activeAudios)) {
        try { audio.pause(); } catch {}
      }
      activeAudios.clear();
      for (const handle of Array.from(activePoolHandles)) {
        try { audioHelpers?.pool?.release?.(handle); } catch {}
      }
      activePoolHandles.clear();
      document.getElementById(STYLE_ID)?.remove();
      document.getElementById(TOAST_ID)?.remove();
      document.querySelectorAll('.' + FX_CLASS).forEach((el) => el.remove());
      document.querySelectorAll('.agy-egg-spino-active, .agy-egg-mambo-dance, .agy-egg-liquid-stretch, .agy-egg-rave-mode, .agy-egg-lottery-pick')
        .forEach((el) => el.classList.remove('agy-egg-spino-active', 'agy-egg-mambo-dance', 'agy-egg-liquid-stretch', 'agy-egg-rave-mode', 'agy-egg-lottery-pick'));
    }

    return {
      CATALOG,
      PUBLIC_CATALOG,
      triggerById,
      recordHomeStageHit,
      updateConfig,
      getState,
      unmount,
    };
  }`;
}

module.exports = {
  CRYSTAL_STORY_CURRENT_CHAPTER,
  CRYSTAL_STORY_CHAPTERS,
  EASTER_EGG_CATALOG,
  PUBLIC_EASTER_EGG_CATALOG,
  PUBLIC_EASTER_EGG_IDS,
  ALLOWED_EASTER_EGG_IDS,
  ROLE_PALETTES,
  buildHostEasterEggsRuntimeSnippet,
};
