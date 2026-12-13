'use strict';

/**
 * @file Original Starlight Mischief Tabby content bank & safe custom directory loader.
 * Contains 100% clean-room original programmer cat notes, 6 meme descriptors, 6 hats,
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
]);

const BUILTIN_MEMES = Object.freeze([
  { id: 'friday_deploy', file: 'meme_friday_deploy.webp', caption: '周五下午五点：爪子已悬在「Deploy to Prod」上 😈' },
  { id: 'git_force', file: 'meme_git_force.webp', caption: 'git push --force 之后：眼神清澈，绝对不是本喵干的' },
  { id: 'works_on_my_machine', file: 'meme_works_on_my_machine.webp', caption: '“但在我猫猫本上明明绿色通过啦！” 😎' },
  { id: 'spaghetti_code', file: 'meme_spaghetti_code.webp', caption: '祖传毛线球重构成果展示：一团线头也没丢！' },
  { id: 'compile_99', file: 'meme_compile_99.webp', caption: '编译进度 99% 与三杯见底的美式……' },
  { id: 'stole_semicolon', file: 'meme_stole_semicolon.webp', caption: '桀桀桀~ 本喵把你最后一行的分号 `;` 叼跑咯！' },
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
