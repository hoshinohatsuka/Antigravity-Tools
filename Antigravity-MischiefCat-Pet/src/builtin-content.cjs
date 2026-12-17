'use strict';

/**
 * @file Original Starlight Mischief Tabby content bank & safe custom directory loader.
 * Contains 100% clean-room original programmer cat notes, 14 meme descriptors, 6 hats,
 * 4 interactive toys, and traversal-safe local asset scanning.
 */

const fs = require('node:fs');
const path = require('node:path');

const SPRITE_FILES = Object.freeze({
  idle_sit: 'idle_sit.png',
  walk_1: 'walk_1.png',
  walk_2: 'walk_2.png',
  run_pounce: 'run_pounce.png',
  drag_carry: 'drag_carry.png',
  nap_sleep: 'nap_sleep.png',
  angry_puffed: 'angry_puffed.png',
  box_peek: 'box_peek.png',
});

const BUILTIN_NOTES = Object.freeze([
  '本橘在此监督你写代码喵：该提交 Git Checkpoint 啦！',
  '刚帮你检查了第 42 行……好像少了个分号？没有的话就当作本喵打了个滚~',
  '周五 17:00 想部署生产环境？请先给本喵一颗小鱼干再按按钮 🐟',
  '警告：已连续重构 40 分钟未喝水！星海橘猫决定用肉垫封锁你的鼠标 3 秒钟 🐾',
  '“在我的猫窝里明明能跑通的！” —— Starlight Tabby',
  '别怕，红线报错不是 Bug，是 IDE 在夸你写了很有个性的代码。',
  'git push --force 前请三思：本喵可不会帮你捞回丢失的 stash 喵！',
  '发现一只认真 debug 的人类！奖励你摸一下本喵的金色星星发夹 ⭐',
  '编译条又卡在 99% 了？不如先看看本喵揣手手打盹。',
  '你把 `TODO` 写满整个文件的时候，小橘猫都会偷偷记小本本哦~',
  '按住 ESC 2 秒就能请我回星海休息（也可以用托盘一键清空弹窗喵）。',
  '今天是第几个杯空咖啡了？本喵建议切去午睡小窝陪你歇五分钟 ☕',
  '捕获到一只野生的 TypeError！本喵已帮你用爪子按住它了（大概）。',
  '记住这条宇宙铁律：能一次跑通的正则，多半漏测了边界用例。',
  '本喵刚才踩过键盘了：`asdfjkl;`，不用谢，算我帮你加了防御性注释。',
  '提示：在主控台关掉「整蛊开关」，本喵就会变回最乖的温和陪伴猫哦~',
  '听说把变量命名为 `temp123` 会召唤出一只气鼓鼓的橘猫！',
  '小鱼干储备告急！投喂一颗抹茶小鱼干即可让本喵停止整蛊 10 秒 🐟',
  '这团逻辑好像比我的毛线球还乱，需要本喵用逗猫棒帮你理一理吗？',
  'npm install 进行中……橘猫已成功坐上你的键盘取暖。',
  '深夜编程守护：记得保存文件再合盖子，星海永远为你留一盏小台灯 ✨',
  '谁在说“只改这一行不会出问题”？本喵耳朵竖起来了！',
  '瓦楞纸箱虽好，可不要把乖猫咪关太久哦 📦',
  '今天也是 0 warning / 0 error 的幸运星海日喵~',
  '喂，盯着屏幕看半天了，是在摸鱼还是在发呆？带本喵一个呗！',
  '鼠标摇得比本喵尾巴还勤快，说，是不是又在偷偷刷帖子？',
  '别敲啦，键盘都要起火了，快停下给本喵揉揉肚皮充充电！',
  '摸鱼一时爽，一直摸鱼一直爽……嘘，老板过来了，本喵帮你盯梢！',
  '本喵掐指一算，你现在急需一杯冰美式和十五分钟的吸猫时间！',
  '听说打工人的最高境界是人机合一，那你现在是在人机划水吗？',
  '你的代码写得怎么样不知道，但你切屏躲老板的手速，本喵直呼内行！',
  '别卷了别卷了，本喵的星星发夹都被你卷掉啦，快来陪小橘玩！',
  '这个 Bug 它有自己的想法，本喵踩一脚键盘说不定就给踩好了！',
  '别挠头啦，头发再掉就跟本喵的猫毛一样多啦！快看看 git blame！',
  '奇怪，刚才还好好的，怎么一运行就全红了？要不本喵帮你喵两声开光？',
  '遇事不决，先重启一下。如果重启还不行，那就摸摸本喵的猫头！',
  '别看本喵，本喵只是一只小猫咪，除了吃小鱼干什么 Bug 都解决不了！',
  '报错提示说你这里缺个东西，本喵觉得你可能缺的是脑洞和猫条！',
  'Debug 就像在干草堆里找针，别找了，不如把本喵抱起来吸一口！',
  '恭喜你，又成功创造了一个能跑通但谁也看不懂的神秘量子 Bug！',
  '让 AI 帮你写代码？本喵看了都点头，但记得自己再 Review 一遍喵~',
  '你的 Prompt 写得像天书一样，AI 看了都想连夜打包行李离家出走！',
  'AI 写完你来改，这算不算你俩联手在给本喵演双口相声呢？',
  '喂，别光顾着问 AI 啦，它又不会踩键盘撒娇，多问问本喵饿不饿！',
  '“代码生成完毕，请查收”——哼，本喵倒要看看待会儿测不测得过！',
  '别信什么 AI 会替代你，至少它不会像本喵一样霸占你的腕托打盹！',
  '天都黑成这样了还不下班？本喵的夜视眼都快被你的屏幕亮瞎啦！',
  '还在加班？再不歇会儿本喵就一屁股坐断你的 Ctrl+S 快捷键喵！',
  '这么晚了还不回家，你是要把工位当成猫咖、把本喵当全职监工吗？',
  '加班加到眼冒金星，小橘心疼死啦！快喝口温水揉揉脖子~',
  '看看窗外，路灯都打哈欠了，两脚兽怎么比夜行猫还能熬夜？',
  '别熬啦，今天的需求清单是做不完的，但本喵的瞌睡虫已经占领高地了！',
  '祖传代码你也敢动？本喵看你像在拆连环彩蛋，一碰全弹出红框！',
  '重构前：我要写出如诗般优雅的架构；重构后：能跑就行，求别报错！',
  '这团逻辑好像刚被我抓散的毛线球，越扯越长，不如先写个单测兜底！',
  '“只是顺手重构一下”——本喵掐爪一算，今晚又多了一个 Commit！',
  '乱成一锅粥的模块不要急，先给它裹层适配器……本喵踩两脚就顺了！',
  '100 个 Merge Conflict？本喵十根指头加尾巴都数不过来谁是主干啦！',
  '提交信息只写 “Fix Bug”，到底修了啥？跟本喵藏小鱼干一样神秘！',
  '敲 `--force` 前深呼吸三次！本喵的星星发夹都要被你吓飞啦！',
  '刚才谁把调试 `console.log` 顺手交到 main 啦？本喵假装没看见~',
  '冲突标记 `<<<<<<< HEAD` 多得像本喵在猫抓板上留下的胜利战绩！',
  '提交记录连续十条都是 “Update”，本喵怀疑你只是在猫踩键盘~',
  '需求又变了？本喵这就化身招财猫把草稿纸叠成小纸船！',
  '“这个功能很简单，就加一个小开关”——听完连本喵耳朵都飞机耳了！',
  '需求文档第 99 版上线：本喵宣布今日工位正式转型为橘猫心理咨询室！',
  '五彩斑斓的黑配极简霓虹流光？小橘直接给你召唤星海 Dream-Skin！',
  '方案改了八百遍最后用回第一版？果然第一直觉和第一口罐头最香！',
  '新需求来了也别慌，本喵蹲在屏幕角给你加油，一点点啃完下班~',
]);

const BUILTIN_MEMES = Object.freeze([
  { id: 'friday_deploy', file: 'meme_friday_deploy.webp', caption: '周五下午五点：爪子已悬在「Deploy to Prod」上 😈' },
  { id: 'git_force', file: 'meme_git_force.webp', caption: 'git push --force 之后：眼神清澈，绝对不是本喵干的' },
  { id: 'works_on_my_machine', file: 'meme_works_on_my_machine.webp', caption: '“但在我猫猫本上明明绿色通过啦！” 😎' },
  { id: 'spaghetti_code', file: 'meme_spaghetti_code.webp', caption: '祖传毛线球重构成果展示：一团线头也没丢！' },
  { id: 'compile_99', file: 'meme_compile_99.webp', caption: '编译进度 99% 与三杯见底的美式……' },
  { id: 'stole_semicolon', file: 'meme_stole_semicolon.webp', caption: '桀桀桀~ 本喵把你最后一行的分号 `;` 叼跑咯！' },
  { id: 'hotfix_prod', file: 'meme_hotfix_prod.webp', caption: '周五热修复直接上生产：冰美式在手，警报别来沾边 🔥' },
  { id: 'scope_creep', file: 'meme_scope_creep.webp', caption: '“只改一点点需求” → 便利贴 V99 堆成比猫还高的山 📑' },
  { id: 'ai_hallucination', file: 'meme_ai_hallucination.webp', caption: '用放大镜鉴赏 AI 一本正经编出来的 API：你再编？ 🔍' },
  { id: 'css_center_div', file: 'meme_css_center_div.webp', caption: 'CSS 垂直居中对齐现场：两只肉垫推到冒汗也偏 1px 📦' },
  { id: 'mind_blown', file: 'meme_mind_blown.webp', caption: '产品说“这个逻辑很简单”：本喵当场 CPU 过载冒烟 🤯' },
  { id: 'paw_keyboard', file: 'meme_paw_keyboard.webp', caption: '爪子已按死机械键盘：今晚禁止提交危险代码，快去休息！ 🐾' },
  { id: 'lie_flat', file: 'meme_lie_flat.webp', caption: '拔掉电源原地摊成橘猫饼：没两罐头决不起来干活 🐟' },
  { id: 'midnight_debug', file: 'meme_midnight_debug.webp', caption: '凌晨两点和全息小黄鸭对着报错叹气：究竟谁写的？！ 🦆' },
]);

const HATS = Object.freeze([
  { id: 'none', label: '无帽子（原生态星发夹）' },
  { id: 'star_beret', label: '🌟 星海贝雷帽' },
  { id: 'astro_helmet', label: '🪐 宇航员透明罩' },
  { id: 'royal_crown', label: '👑 小橘皇冠' },
  { id: 'ribbon_bow', label: '🎀 樱粉蝴蝶结' },
  { id: 'santa_hat', label: '🎄 圣诞绒绒帽' },
]);

const TOYS = Object.freeze([
  { id: 'none', label: '收起玩具' },
  { id: 'ball', label: '🧶 弹力毛线球' },
  { id: 'stick', label: '🪶 逗猫棒' },
  { id: 'laser', label: '🔴 激光红点' },
  { id: 'bed', label: '🛏️ 午睡小窝' },
]);

const MAX_CUSTOM_FILES = 64;
const MAX_CUSTOM_TEXT_BYTES = 16 * 1024;
const MAX_CUSTOM_IMG_BYTES = 5 * 1024 * 1024;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif)$/i;

function isInsideDir(rootReal, targetReal) {
  const rel = path.relative(rootReal, targetReal);
  return Boolean(rel && !rel.startsWith('..') && !path.isAbsolute(rel));
}

function loadCustomAssets(rawDir) {
  const dir = typeof rawDir === 'string' ? rawDir.trim() : '';
  if (!dir) return { valid: false, notes: [], memes: [] };

  let rootReal = '';
  try {
    rootReal = fs.realpathSync(dir);
    if (!fs.statSync(rootReal).isDirectory()) return { valid: false, notes: [], memes: [] };
  } catch {
    return { valid: false, notes: [], memes: [] };
  }

  const notes = [];
  const memes = [];

  function scanFolder(subDir, mode) {
    let curReal = '';
    try {
      curReal = fs.realpathSync(subDir);
      if (curReal !== rootReal && !isInsideDir(rootReal, curReal)) return;
      if (!fs.statSync(curReal).isDirectory()) return;
    } catch {
      return;
    }

    let entries = [];
    try {
      entries = fs.readdirSync(curReal, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return;
    }

    for (const ent of entries) {
      if (ent.isSymbolicLink() || !ent.isFile()) continue;
      const abs = path.join(curReal, ent.name);
      let absReal = '';
      try {
        absReal = fs.realpathSync(abs);
        if (!isInsideDir(rootReal, absReal)) continue;
        const st = fs.statSync(absReal);
        if (!st.isFile() || st.size <= 0) continue;

        if (mode === 'notes' && /\.txt$/i.test(ent.name)) {
          if (notes.length >= MAX_CUSTOM_FILES || st.size > MAX_CUSTOM_TEXT_BYTES) continue;
          const text = fs.readFileSync(absReal, 'utf8').replace(/\0/g, '').trim();
          if (text) notes.push(text.slice(0, 600));
        } else if (mode === 'memes' && IMAGE_EXT_RE.test(ent.name)) {
          if (memes.length >= MAX_CUSTOM_FILES || st.size > MAX_CUSTOM_IMG_BYTES) continue;
          memes.push({
            id: `custom:${ent.name}`,
            absPath: absReal,
            caption: path.basename(ent.name, path.extname(ent.name)),
          });
        }
      } catch {
        // Skip unreadable entries gracefully
      }
    }
  }

  scanFolder(path.join(rootReal, 'notes'), 'notes');
  scanFolder(path.join(rootReal, 'memes'), 'memes');
  scanFolder(rootReal, 'notes');
  scanFolder(rootReal, 'memes');

  return { valid: true, notes, memes };
}

module.exports = {
  SPRITE_FILES,
  BUILTIN_NOTES,
  BUILTIN_MEMES,
  HATS,
  TOYS,
  loadCustomAssets,
  isInsideDir,
};
