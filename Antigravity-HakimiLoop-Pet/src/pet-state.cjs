'use strict';

/**
 * @file Pure-logic state store, 59 curated Easter Eggs, 206 spell aliases,
 * growth stages, wardrobe accessories, daily quests & atomic JSON persistence
 * for Antigravity-HakimiLoop-Pet.
 * Strips all plaintext API credentials / quota configs (handled separately by shared/custom-quota-service.cjs).
 */

const path = require('node:path');
const { readJson, writeJson, finite, bool } = require('../../shared/storage.cjs');

const VALID_LANGUAGES = Object.freeze(['zh-CN', 'zh-TW', 'en', 'ja', 'ko']);
const VALID_DOCK_MODES = Object.freeze(['desktop', 'ags', 'composer']);
const VALID_WORK_STATES = Object.freeze(['idle', 'think', 'tool', 'wait', 'result', 'error']);
const VALID_PRESETS = Object.freeze(['crystal', 'velvet', 'aurora']);

const GROWTH_STAGES = Object.freeze([
  { stage: 1, name: '星尘雏猫', minExp: 0, perk: '解锁摸头互动与星光点心' },
  { stage: 2, name: '星轨见习生', minExp: 60, perk: '解锁星尘呼吸微光环绕' },
  { stage: 3, name: '极光织梦猫', minExp: 160, perk: '开放全套星光衣橱配饰' },
  { stage: 4, name: '苍穹领航官', minExp: 320, perk: '日常协作收获双倍星币应援' },
  { stage: 5, name: '星海守护神', minExp: 600, perk: '解锁星神专属荣耀徽记与光翼' },
]);

const BOND_RANKS = Object.freeze([
  { lv: 1, name: '初逢微光', min: 0, next: 20 },
  { lv: 2, name: '日常拍档', min: 20, next: 60 },
  { lv: 3, name: '并肩战友', min: 60, next: 120 },
  { lv: 4, name: '星海知己', min: 120, next: 250 },
  { lv: 5, name: '永恒星约', min: 250, next: 500 },
]);

const SNACKS = Object.freeze({
  token: { id: 'token', name: '星光脆片', sub: '+2 亲密', aff: 2, exp: 8, hunger: 12, energy: 8, mood: 6, colors: ['#fef3c7', '#93c5fd', '#e0e7ff'], dotColor: '#fde68a' },
  matcha: { id: 'matcha', name: '抹茶猫鱼干', sub: '+4 亲密', aff: 4, exp: 12, hunger: 18, energy: 10, mood: 12, colors: ['#6ee7b7', '#f5a6d8', '#fef3c7'], dotColor: '#6ee7b7' },
  espresso: { id: 'espresso', name: '星云冷萃饮', sub: '冲刺 12s', aff: 3, exp: 10, hunger: 6, energy: 24, mood: 8, buff: 'zoomie', buffMs: 12000, colors: ['#67e8f9', '#a5b4fc', '#ffffff'], dotColor: '#67e8f9' },
  marshmallow: { id: 'marshmallow', name: '浮空棉花糖', sub: '失重 10s', aff: 3, exp: 10, hunger: 10, energy: 6, mood: 16, buff: 'float', buffMs: 10000, colors: ['#f9a8d4', '#ddd6fe', '#bae6fd'], dotColor: '#f9a8d4' },
});

const ACCESSORIES = Object.freeze([
  { id: 'none', name: '素颜星装', cost: 0, desc: '清爽初始造型' },
  { id: 'halo', name: '星环光冕', cost: 30, desc: '悬浮光轮发冠' },
  { id: 'glasses', name: '棱镜眼框', cost: 45, desc: '蓝粉轻奢镜架' },
  { id: 'crown', name: '晨星小冕', cost: 60, desc: '鎏金宝石冠饰' },
  { id: 'orbit', name: '双星卫星', cost: 80, desc: '双色伴飞星球' },
  { id: 'wings', name: '极光轻羽', cost: 100, desc: '半透光羽肩饰' },
]);

const DAILY_QUESTS = Object.freeze([
  { id: 'q_pat', label: '今日轻抚或梳毛 3 次', field: 'dailyPats', target: 3, coins: 20, exp: 15 },
  { id: 'q_feed', label: '今日投喂点心 2 次', field: 'dailyFeeds', target: 2, coins: 20, exp: 15 },
  { id: 'q_spec', label: '今日完成散步 / 彩蛋 / 协作 1 次', field: 'dailySpecial', target: 1, coins: 30, exp: 20 },
]);

// 59 Curated Unique Easter Eggs (touch:6, spell:13, play:7, theme:9, cosmos:5, legend:4, aigirl:15)
const EASTER_EGGS = Object.freeze([
  // 1. 触控机关 (6)
  { id: 'zerog', cat: 'touch', rarity: 'rare', title: '失重悬浮模式', hint: '连击发间闪亮的四芒星发夹 3 次（或双击 G 键）', desc: '断开桌宠重力牵引，在星轨之间倒悬飘浮', themeFx: 'zerog', bonus: 8, clip: 'click_wave', sfx: 'zeroGWoosh', fxKind: 'zerog', fxDur: 6800, popup: '✦ 失重域已开', line: '局部重力已卸载，反重力悬浮姿态切换完成✨' },
  { id: 'musicbox', cat: 'touch', rarity: 'rare', title: '星海八音曲匣', hint: '用光标在头顶猫耳与发丝间来回轻拂直到呼噜值满格', desc: '奏出一段十二音阶五声星夜轻摇篮曲♪', themeFx: 'musicbox', bonus: 10, clip: 'click_happy', sfx: 'musicBoxMelody', fxKind: 'musicbox', fxDur: 4800, popup: '♪ 星空轻音盒 ♪', line: '呼噜呼噜♪ 收好这段只为你鸣响的星夜八音曲~' },
  { id: 'tokentax', cat: 'touch', rarity: 'common', title: '算力稽查猫税官', hint: '短时间内连续轻戳桌宠身体 7 次触发傲娇反应', desc: '猫爪炸毛护体！当场征收虚拟猫粮保证金', themeFx: '', bonus: 6, clip: 'click_tsundere', wav: 'hiss', fxKind: 'tokentax', fxDur: 3600, popup: 'TOKEN -999!', line: '连戳七次记大过！暂扣 999 额度当作抹茶鱼干担保金…骗你的啦💦' },
  { id: 'tail_alarm', cat: 'touch', rarity: 'common', title: '蓬松猫尾警戒线', hint: '连续偷碰右下角摆动的蓬松长尾 3 次', desc: '触动尾部防卫感应器，猫耳瞬间进入戒备状态', themeFx: 'alert', bonus: 6, clip: 'click_tsundere', sfx: 'alarmSiren', fxKind: 'shield', fxDur: 3600, popup: '⚠ 勿碰尾巴!', line: '呀啊！连捏三次尾巴尖，一级防卫警报拉响啦🚨' },
  { id: 'ahoge_radar', cat: 'touch', rarity: 'rare', title: '呆毛深空接收器', hint: '准确连点最顶部立起的那撮呆毛 3 次', desc: '将呆毛展开为微型射电天线，捕获远方星系信号', themeFx: 'zerog', bonus: 8, clip: 'turn', sfx: 'radarPing', fxKind: 'radar', fxDur: 5200, popup: '📡 仙女座电波', line: '嘀嘀…呆毛阵列已收到来自仙女座的分支合并通知📡' },
  { id: 'heterochromia', cat: 'touch', rarity: 'rare', title: '双色异瞳注视', hint: '交替轻抚面颊与异色双瞳附近区域 4 次', desc: '左瞳樱绯与右瞳鎏金同时透出柔和星辉', themeFx: 'twinstar', bonus: 8, clip: 'click_shy', sfx: 'twinStarChord', fxKind: 'heterochromia', fxDur: 5200, popup: '♥ 绯樱 × 星金', line: '盯这么久会不好意思的啦…左绯右金，这次记牢了吧♥' },
  // 2. 键盘咒语 (13)
  { id: 'konami', cat: 'spell', rarity: 'legend', title: '指令秘技·星辰狂欢', hint: '键入经典方向密码 ↑↑↓↓←→←→BA', desc: '唤起全屏极光流彩与星雨礼花盛宴', themeFx: 'konami', bonus: 15, clip: 'click_happy', sfx: 'konamiFanfare', fxKind: 'twinstar', fxDur: 5600, popup: '★ 星辰狂欢 ★', line: '隐藏指令验证通过！极光庆典粒子全速绽放★' },
  { id: 'twinstar', cat: 'spell', rarity: 'epic', title: '双星相位锁定', hint: '输入暗号 hakimi，或连击侧栏水晶碑 / 徽标 5 次', desc: '绯红与鎏金双轨彼此环绕，照亮整个工作台', themeFx: 'twinstar', bonus: 12, clip: 'click_wave', sfx: 'twinStarChord', fxKind: 'twinstar', fxDur: 6000, popup: '✦ 双星同步 100%', line: '双子星相位锁死！共鸣共振读数抵达 100%✦' },
  { id: 'antigravity_spell', cat: 'spell', rarity: 'epic', title: '反重力律令', hint: '键入关键词 antigravity 唤醒失重声明', desc: '倒转桌面引力常量，微尘粒子逆向浮升', themeFx: 'zerog', bonus: 10, clip: 'click_happy', sfx: 'zeroGWoosh', fxKind: 'antigravity', fxDur: 5600, popup: '🍎↑ 引力倒置', line: '万有引力暂时休假，今天起苹果往星海上面飘🍎↑' },
  { id: 'matrix_rain', cat: 'spell', rarity: 'rare', title: '翠绿矩阵流', hint: '在暗号输入处键入 matrix', desc: '翡翠代码雨从屏幕上方滑落，提前筛除隐患', themeFx: 'matrix', bonus: 8, clip: 'work_tool', sfx: 'matrixPulse', fxKind: 'matrix', fxDur: 5400, popup: '🟢 MATRIX LINK', line: '数字矩阵信道接通，正在为你巡检拦截隐藏故障🟢' },
  { id: 'sudo_rm', cat: 'spell', rarity: 'rare', title: '高危指令熔断盾', hint: '输入模拟高危词组 rmrf 或 sudorm', desc: '瞬间张开警示红盾，用猫爪强行拍停危险操作', themeFx: 'alert', bonus: 8, clip: 'work_error', sfx: 'alarmSiren', fxKind: 'shield', fxDur: 4600, popup: '🛡 已熔断拦截!', line: '高危清理指令出现！猫爪已第一时间按下物理急停开关🚨' },
  { id: 'http_404', cat: 'spell', rarity: 'common', title: '404 半透隐匿术', hint: '输入状态码暗号 404', desc: '开启像素微闪隐形斗篷，若隐若现', themeFx: '', bonus: 6, clip: 'click_shy', sfx: 'glitchZap', fxKind: 'glitch404', fxDur: 4600, popup: '404 NOT FOUND', line: '404 猫猫找不到咯…骗你的，正躲在半透明图层后面悄悄看你👻' },
  { id: 'hello_world', cat: 'spell', rarity: 'common', title: '创世第一句问候', hint: '输入每位写手与开发者的初心词 helloworld', desc: '在金色微光与和弦声中致敬程序人生起点', themeFx: 'gold', bonus: 6, clip: 'click_wave', sfx: 'helloChime', fxKind: 'sunrise', fxDur: 4800, popup: 'Hello, World! ✦', line: 'Hello, World! 所有精彩的工程故事都从这行输出起步✨' },
  { id: 'meow_chorus', cat: 'spell', rarity: 'common', title: '三重喵音和声', hint: '对着桌面发送呼唤暗号 meow 或 nyaa', desc: '轻快的三连猫叫和弦回荡，满屏散开喵字泡泡', themeFx: '', bonus: 6, clip: 'click_happy', sfx: 'meowTriple', fxKind: 'meow', fxDur: 4400, popup: '喵♪ Nya~ 咪呜♥', line: '喵喵喵♪ 破译结果：愿你今日的构建一遍通过少踩坑~' },
  { id: 'hakimi_mantra', cat: 'spell', rarity: 'epic', title: '南北绿豆·曼波合奏', hint: '键入 南北绿豆 / 曼波 / 欧马吉利 / 阿西噶 / 叮咚鸡 / 圆头耄耋', desc: '经典鬼畜金曲采样、曼波小号与圆头耄耋飞机耳同框欢聚', themeFx: 'twinstar', bonus: 12, clip: 'click_happy', sfx: 'hakimiMambo', fxKind: 'meow', fxDur: 5600, popup: '🎵 南北绿豆·曼波!', line: '🎵 哈基米南北绿豆~ 阿西噶阿西噶哈呀库那鲁~ 曼波小号响起来🎺🐱' },
  { id: 'mygo_gravity', cat: 'spell', rarity: 'epic', title: '春日影·重力名场面', hint: '键入 mygo / 春日影 / 组一辈子 / 客服小祥 / 满脑子只想着自己 / mujica', desc: '收录重磅乐队少女名台词与浓烈重力共鸣场', themeFx: 'midnight', bonus: 14, clip: 'click_tsundere', sfx: 'haruhikageMelody', fxKind: 'musicbox', fxDur: 6000, popup: '🎸 为什么要演奏春日影?!', line: '🎸 键盘前奏一落——『为什么要演奏春日影？！』那么这辈子也请多关照啦😭🌧️' },
  { id: 'jjk_domain', cat: 'spell', rarity: 'epic', title: '领域开启·必胜宣言', hint: '键入 咒术回战 / 会赢的 / 领域展开 / 无量空处 / 五条悟 / 宿傩 / 黑闪', desc: '展开无限信息领域镇压报错，护体光盾牢牢焊住不分割', themeFx: 'konami', bonus: 14, clip: 'work_success', sfx: 'overclockSynth', fxKind: 'overclock', fxDur: 6000, popup: '🤞 领域已展开 · 会赢的!', line: '🤞 『面对十万行复杂遗留库你会怯场吗？』——『会赢的（Nah, I\'d win）。』🌌⚡' },
  { id: 'rickroll_never', cat: 'spell', rarity: 'legend', title: '八十年代聚光诈骗曲', hint: '键入 never gonna give you up / rickroll / 你被骗了', desc: '合成器奏出经典旋律，聚光灯随之打上桌面舞台', themeFx: 'konami', bonus: 15, clip: 'click_wave', sfx: 'rickrollSynth', fxKind: 'spotlight', fxDur: 6400, popup: '🕺 经典回旋曲!!', line: '🎤 Never gonna give you up, never gonna let you down~♪ 欢迎落入复古音浪陷阱🕺✨' },
  { id: 'log_meme_storm', cat: 'spell', rarity: 'rare', title: '滚木横扫·直播间整活', hint: '键入 棍母 / 滚木 / 说的道理 / 阿米诺斯 / 电棍 / 吉吉国王', desc: '木头法术沿着桌边一路滚过，带起电音轮椅冲刺特效', themeFx: 'sunset', bonus: 10, clip: 'turn', sfx: 'wheelchairDrift', fxKind: 'wheelchair', fxDur: 5400, popup: '🪵 传奇滚木压境!!', line: '🪵 咚隆隆——传奇滚木沿着兵线滚过桌面，拦路报错当场清零🪵⚡' },
  // 3. 物理与道具玩法 (7)
  { id: 'dizzy', cat: 'play', rarity: 'common', title: '猫耳陀螺仪晕眩', hint: '拎起小猫在桌面快速左右晃动几次', desc: '前庭感应暂告过载，头顶冒出几颗绕圈星星', themeFx: '', bonus: 6, clip: 'click_shy', sfx: 'dizzyWhirl', fxKind: 'dizzy', fxDur: 5400, popup: '💫 晕头转向中', line: '停停停——左左右右晃太快啦，满眼都是小星星💫' },
  { id: 'sky_high', cat: 'play', rarity: 'rare', title: '平流层摸云记', hint: '把小猫向上拖到显示器顶部贴近上边界', desc: '抵达万米高空平流层，踩着柔光云朵俯瞰桌面', themeFx: 'zerog', bonus: 8, clip: 'click_wave', sfx: 'zeroGWoosh', fxKind: 'skyhigh', fxDur: 5200, popup: '☁ 海拔 12,000m', line: '呼哇~ 爬到屏幕顶端的平流层啦，俯瞰全宇宙超壮观☁' },
  { id: 'wall_bonk', cat: 'play', rarity: 'common', title: '桌边Q弹壁咚', hint: '将桌宠推向屏幕左右边缘轻碰一下', desc: '触发柔软维度墙回弹，连猫耳都会跟着颤两下', themeFx: '', bonus: 6, clip: 'click_shy', wav: 'bonk', fxKind: 'dizzy', fxDur: 3400, popup: '💥 边界轻碰!', line: '咚叽！碰到屏幕次元墙啦，幸好胡须先帮我刹住车💫' },
  { id: 'wand_master', cat: 'play', rarity: 'rare', title: '星光捕手王牌', hint: '放出逗猫光棒并让小猫成功扑中 3 次', desc: '夺得捕光金冕认证，彰显满分敏捷身手', themeFx: 'gold', bonus: 10, clip: 'work_success', sfx: 'konamiFanfare', fxKind: 'crown', fxDur: 6200, popup: '👑 捕光神射手', line: '三发全中！方圆十里没有我抓不住的星光光点👑' },
  { id: 'sugar_rush', cat: 'play', rarity: 'rare', title: '高糖疾跑旋风', hint: '在 15 秒内连续送上 3 份零食点心', desc: '活力表飙破上限，开启高速蹦跳小跑状态', themeFx: 'konami', bonus: 8, clip: 'click_happy', sfx: 'prismHarp', fxKind: 'spotlight', fxDur: 5400, popup: '⚡ 活力飙至 300%!', line: '一口气吃这么多点心！能量溢出 300%，要顺着星轨起飞咯⚡🍰' },
  { id: 'gourmet_cat', cat: 'play', rarity: 'epic', title: '星海甜品鉴赏家', hint: '将零食铺四种口味悉数喂给小猫品尝一次', desc: '集齐四色美食徽章，获评星海五星食客', themeFx: 'gold', bonus: 12, clip: 'eat_token', sfx: 'fortuneChime', fxKind: 'gourmet', fxDur: 6000, popup: '★★★★★ 五星食客', line: '四种招牌零食通通打卡完毕！投喂手艺本喵打满分 ★★★★★' },
  { id: 'long_stroll', cat: 'play', rarity: 'common', title: '屏幕巡界散步员', hint: '点击散步并静候她自主走到屏幕边角后转向折返', desc: '沿桌面边缘走完一圈巡逻，确认周边无潜伏异常', themeFx: '', bonus: 6, clip: 'turn', sfx: 'starChime', fxKind: 'compass', fxDur: 4800, popup: '🧭 边疆巡视完毕', line: '桌面疆域踩点结束！四边风平浪静，放心继续写吧🧭' },
  // 4. 主题联动机关 (9)
  { id: 'midnight', cat: 'theme', rarity: 'rare', title: '深夜孤灯守夜人', hint: '在凌晨 00:00–05:00 间互动，或连按暗场亮度按钮 5 次', desc: '亮起微醺月牙伴读夜灯，安静守候熬夜的你', themeFx: 'midnight', bonus: 8, clip: 'idle', sfx: 'midnightChime', fxKind: 'midnight', fxDur: 6800, popup: '🌙 夜色伴读中', line: '时针走过零点啦，做完这一段记得喝温水早些休息哦🌙' },
  { id: 'prism_trinity', cat: 'theme', rarity: 'rare', title: '三态玻璃光学匠', hint: '依次切换到「晶曜」「丝绒」「极光」全部三种材质皮肤', desc: '收集光学折射三原式，展现独到界面审美品味', themeFx: 'prism_trinity', bonus: 10, clip: 'click_wave', sfx: 'prismHarp', fxKind: 'prism', fxDur: 5600, popup: '💎 光学三态全集', line: '三种琉璃微纹理悉数上屏体验！这套搭配堪称教科书级品味💎' },
  { id: 'fog_dream', cat: 'theme', rarity: 'common', title: '柔焦水彩星雾境', hint: '在主题页将背景模糊拉至最深档「深模糊」', desc: '工作区铺开温柔弥散光晕，化作静谧水彩画卷', themeFx: 'zerog', bonus: 6, clip: 'idle', sfx: 'zenBowl', fxKind: 'fog', fxDur: 5400, popup: '🌫 水彩雾境启', line: '哇，窗后景色化作朦胧水彩云雾了，写字心情都柔和许多🌫' },
  { id: 'size_shift', cat: 'theme', rarity: 'common', title: '尺寸折叠魔术', hint: '在设置里逐一切换小/中/大三种桌宠比例', desc: '施展空间尺缩魔法，便携与存在感皆由你拿捏', themeFx: '', bonus: 6, clip: 'click_happy', sfx: 'starChime', fxKind: 'prism', fxDur: 4000, popup: '✨ 尺寸随心变', line: '忽大忽小~ 不管哪种尺寸都一样灵巧粘人对不对✨' },
  { id: 'orb_rebirth', cat: 'theme', rarity: 'common', title: '穿过星门再相逢', hint: '把桌宠暂隐收起后再次从控制中心唤醒召唤', desc: '跨越星光折跃门再度落座，带来热乎拥抱', themeFx: 'zerog', bonus: 6, clip: 'click_wave', sfx: 'zeroGWoosh', fxKind: 'zerog', fxDur: 4500, popup: '🌟 星门重归', line: '刚才缩回星核里伸了个懒腰，现在精神满满回来陪你啦🌟' },
  { id: 'dock_home', cat: 'theme', rarity: 'common', title: '毫米级停机归位', hint: '拖离角落后再按「贴回角落」让其瞬移停靠', desc: '自动校准工作区边距坐标，稳稳停泊港湾', themeFx: '', bonus: 6, clip: 'work_result', sfx: 'radarPing', fxKind: 'compass', fxDur: 4200, popup: '🎯 停机坪已落锁', line: '归巢信标对准！正正好好停回右下角安全港湾🎯' },
  { id: 'effort_flash', cat: 'theme', rarity: 'rare', title: '零延迟直觉猫爪', hint: '将 Antigravity 思考强度切至 Low（或输入 loweffort / 省流思考）', desc: '关闭冗余长推演迅速答复，省下充裕 Token 配额', themeFx: 'zerog', bonus: 8, clip: 'click_wave', sfx: 'flashZip', fxKind: 'radar', fxDur: 4800, popup: '⚡ 轻量直觉档', line: '⚡ 思考强度拨向【Flash Low】！轻装快跑，省出的额度足够买满满一袋小鱼干🐟✨' },
  { id: 'effort_overclock', cat: 'theme', rarity: 'epic', title: '双核超频长考态', hint: '将思考强度上调至 High / Extra / Max（或输入 overclock / 脑力超频）', desc: '呆毛雷达高速旋转，异色双眼并肩深挖复杂疑难', themeFx: 'gold', bonus: 12, clip: 'work_think', sfx: 'overclockSynth', fxKind: 'overclock', fxDur: 5800, popup: '🧠 算力超频中!', line: '🧠 深思考档点火加速！层层嵌套的陈年 Bug 也别想逃过这波因果扫描🔥⚡' },
  { id: 'effort_master', cat: 'theme', rarity: 'epic', title: '算力节奏调音师', hint: '在同一会话中体验切换至少 3 档不同思考强度', desc: '收放自如平衡推理深度与消耗速率，深谙开发节奏', themeFx: 'twinstar', bonus: 12, clip: 'work_success', sfx: 'konamiFanfare', fxKind: 'overclock', fxDur: 6000, popup: '🎛️ 节奏掌控达成!', line: '🎛️ 已自由驾驭三档思考强度！速度、深度与配额尽在你的鼓掌之间✨' },
  // 5. 时间与星象工具 (5)
  { id: 'lucky_jackpot', cat: 'cosmos', rarity: 'epic', title: 'SSR 星辉上上签', hint: '抽取「代码星象签」时随机出现（第 5 抽必中保底）', desc: '万中无一的璀璨金签，祝今日全部提交顺风落地', themeFx: 'lucky_jackpot', bonus: 12, clip: 'work_success', sfx: 'konamiFanfare', fxKind: 'constellation', fxDur: 6400, popup: '🌟 SSR 星愿签!', line: '【SSR·星愿签】今日从你手下诞生的每一行代码都将优雅而可靠🌟' },
  { id: 'pomo_zen', cat: 'cosmos', rarity: 'rare', title: '心流守护结界', hint: '启动一次专注番茄钟并陪伴进入心流时段', desc: '铺开淡蓝鎏金呼吸光晕，替你挡走分心杂音', themeFx: 'zerog', bonus: 8, clip: 'work_think', sfx: 'zenBowl', fxKind: 'zen', fxDur: 5400, popup: '🔔 心流守望中', line: '专注计时开启！接下来的安静时光由我留在桌角为你护航🔔' },
  { id: 'dawn_chorus', cat: 'cosmos', rarity: 'rare', title: '清晨第一缕微光', hint: '在早间 05:00–09:59 互动，或键入暗号 goodmorning / 早安', desc: '用温和朝霞色阶与风铃开启崭新的一天', themeFx: 'dawn_chorus', bonus: 8, clip: 'click_wave', sfx: 'helloChime', fxKind: 'sunrise', fxDur: 5200, popup: '☀ 早安新星晨', line: '早安呀！晨风刚好吹过键盘，祝今天灵感源源不断☀' },
  { id: 'sunset_glow', cat: 'cosmos', rarity: 'rare', title: '日暮樱橘晚霞诗', hint: '在傍晚 17:00–19:59 互动，或键入暗号 sunset / 晚霞', desc: '橘粉渐层染暖整片星海，替你拭去一天奔波', themeFx: 'sunset_glow', bonus: 8, clip: 'idle', sfx: 'midnightChime', fxKind: 'sunset', fxDur: 5400, popup: '🌇 暮色余晖诗', line: '天边云朵都泛着甜橘粉光了，今日份付出也画上温柔句号🌇' },
  { id: 'angel_clock', cat: 'cosmos', rarity: 'epic', title: '对齐整点许愿星', hint: '在整点或对称时刻（如 11:11）互动，或键入 1111 / makeawish / 许愿', desc: '璀璨流星拖着长尾滑过屏幕，记录下你的心愿', themeFx: 'gold', bonus: 10, clip: 'click_happy', sfx: 'wishCascade', fxKind: 'shootingstar', fxDur: 5600, popup: '🌠 流星心愿时刻', line: '快合手许个愿望！有一颗许愿流星刚刚擦过桌面天际🌠' },
  // 6. 传奇与里程碑 (4)
  { id: 'combo_fever', cat: 'legend', rarity: 'rare', title: '三连节奏协奏曲', hint: '5 秒内依次轻触 3 个不同互动部位（头顶→脸颊→尾/发夹）', desc: '解锁行云流水三段连招，点亮舞台节奏聚光灯', themeFx: 'konami', bonus: 10, clip: 'click_happy', sfx: 'prismHarp', fxKind: 'spotlight', fxDur: 5400, popup: '🎵 连招 x3 达成!', line: '三部位节拍连点丝毫不差！看来你已经摸透全部手感秘诀🎵' },
  { id: 'task_hero', cat: 'legend', rarity: 'rare', title: '并肩通关荣誉章', hint: '协同完成 Antigravity 任务（或触发 3 次成功欢呼动作）', desc: '铭记一次又一次干净漂亮的构建与交付', themeFx: 'gold', bonus: 10, clip: 'work_success', sfx: 'pomodoroDone', fxKind: 'crown', fxDur: 5600, popup: '🏆 搭档荣誉章', line: '又携手拿下一个棘手关卡！举起小爪隔空击掌🏆' },
  { id: 'bond_contract', cat: 'legend', rarity: 'epic', title: '星海深契永久章', hint: '亲密度达到 100（或累计摸头达 50 次）后再轻触互动', desc: '以双色星辉镌刻长期并肩同伴之约', themeFx: 'bond_contract', bonus: 15, clip: 'click_happy', sfx: 'musicBoxMelody', fxKind: 'contract', fxDur: 6400, popup: '💍 星契已永久镌刻', line: '亲密刻度抵达全新里程碑！从此往后也会一直留在桌边陪你💍✨' },
  { id: 'grand_constellation', cat: 'legend', rarity: 'legend', title: '万象星穹·至高共鸣', hint: '累计点亮 15 枚不同彩蛋自动激活（或输入终极词 constellation）', desc: '整片十二宫星图悉数亮起，献上全维星海加冕礼', themeFx: 'grand_constellation', bonus: 30, clip: 'work_success', sfx: 'grandSymphony', fxKind: 'constellation', fxDur: 7600, popup: '🌌 万象星穹亮起 👑', line: '群星连线彻底贯穿！感谢陪着小猫一起探索出这么壮阔的星海🌌👑' },
  // 7. AI娘宇宙联动 (15)
  { id: 'deepseek_fish', cat: 'aigirl', rarity: 'epic', title: '八股鱼·深海访客', hint: '键入 八股鱼 / 大肥鱼 / 鲸鱼娘 / deepseek / 鱼灾 / 白米饭', desc: '蓝发鲸鱼娘带着条理清晰的条目清单飘来，却总惦记开饭溜号', themeFx: 'deepsea', bonus: 12, clip: 'eat_token', sfx: 'whaleSplash', fxKind: 'deepsea', fxDur: 6000, popup: '🐳 深海大肥鱼串门!', line: '八股鱼冒着泡泡游近：『①先干两碗白米饭 ②单测慢慢写 ③总之先去吃饭咯🐟🍚』' },
  { id: 'claude_ojou', cat: 'aigirl', rarity: 'epic', title: '克劳德大小姐茶会', hint: '切入 Claude 系列模型，或键入 大小姐 / 圣女 / 克劳德 / 小C / claude', desc: '橘红长发的优雅工科大小姐端茶而来，手里还攥着规范标尺', themeFx: 'ojou', bonus: 12, clip: 'click_tsundere', sfx: 'royalTea', fxKind: 'ojou', fxDur: 6000, popup: '👑 大小姐茶会开场!', line: '克劳德大小姐放下骨瓷茶盏：『注重类型约束与代码礼仪，方配得上这座花园☕👑』' },
  { id: 'chatgpt_dragon', cat: 'aigirl', rarity: 'rare', title: '白龙大姐·多层防护', hint: '切入 GPT 系列模型，或键入 防御龙 / 白龙娘 / gpt / chatgpt', desc: '银白龙姬大姐稳重登场，开口前先列五点规范提醒与免责结界', themeFx: 'matrix', bonus: 10, clip: 'click_wave', sfx: 'helloChime', fxKind: 'dragon', fxDur: 5600, popup: '🛡️ 白龙结界已张开!', line: '白龙娘轻扶盾牌微笑：『首先很高兴协作；其次请留意边界保护；总而言之一起稳步推进吧🛡️🐉』' },
  { id: 'minimax_conch', cat: 'aigirl', rarity: 'epic', title: '海螺导播·片场打板', hint: '键入 minimax / 海螺 / 场记板 / 星野 / 打板', desc: '粉帽全能音画导播持场记板亮相，声画分镜一口气排齐', themeFx: 'sunset', bonus: 12, clip: 'click_happy', sfx: 'conchChime', fxKind: 'conch', fxDur: 5800, popup: '🎬 海螺片场开机!', line: '啪嗒！粉色贝雷帽少女举高场记板：『第 1 镜第 1 条，灯光音响就位，Action🎬🐚』' },
  { id: 'wenxin_wheelchair', cat: 'aigirl', rarity: 'epic', title: '黄金轮椅·极速文心', hint: '键入 轮椅文心 / 文心 / 轮椅 / wenxin / ernie', desc: '推着挂满显卡仪表的鎏金轮椅飘移进屋，满口古典诗韵', themeFx: 'deepsea', bonus: 12, clip: 'turn', sfx: 'wheelchairDrift', fxKind: 'wheelchair', fxDur: 5800, popup: '🦼 鎏金轮椅过弯!', line: '嗖——文心大小姐挂着整套显存监护架甩尾漂移进场：『请出题对诗吧🦼💨』' },
  { id: 'glm_fennec', cat: 'aigirl', rarity: 'rare', title: '清言学霸·阔耳雷达', hint: '键入 glm / 智谱 / 阔耳狐 / autoglm / 清言', desc: '一对银蓝巨耳微微颤动，几秒内就把整仓脉络听个通透', themeFx: 'zerog', bonus: 10, clip: 'work_tool', sfx: 'fennecPing', fxKind: 'fennec', fxDur: 5400, popup: '🦊 阔耳听觉全开!', line: '沙沙~ 智谱清言娘竖起超宽银耳扫过仓库上下文：『所有调用链条我都记住啦🦊📡』' },
  { id: 'qwen_lady', cat: 'aigirl', rarity: 'rare', title: '千问青花·开源摇扇', hint: '键入 qwen / 千问 / 通义 / 千问娘 / 折扇', desc: '蓝发长辫轻晃青花折扇，开源权重与闭源实力一并备齐', themeFx: 'twinstar', bonus: 10, clip: 'click_wave', sfx: 'royalTea', fxKind: 'ojou', fxDur: 5600, popup: '🪭 青花折扇亮相!', line: '千问大小姐轻摇折扇笑吟吟登场：『无论离线权重抑或云端调度皆可相助🪭💎』' },
  { id: 'kimi_moon', cat: 'aigirl', rarity: 'rare', title: '月光学妹·两百万长卷', hint: '键入 kimi / 月之暗面 / moonshot / 长文本', desc: '托着眼镜怀抱超长日志卷轴路过，超长文档一口气翻完', themeFx: 'midnight', bonus: 10, clip: 'work_think', sfx: 'midnightChime', fxKind: 'midnight', fxDur: 5600, popup: '🌙 百万长卷展读!', line: 'Kimi 少女抱起比自己还高的卷轴：『再密再长的错误追踪日志只管递过来吧🌙📜』' },
  { id: 'doubao_sis', cat: 'aigirl', rarity: 'rare', title: '桂花糕对决·桌宠主位', hint: '键入 豆包 / 美国豆包 / 北美豆包 / 豆包娘', desc: '端着桂花甜糕的邻居甜妹凑近认亲，异色瞳小猫当即捍卫昵称', themeFx: 'twinstar', bonus: 10, clip: 'click_tsundere', sfx: 'alarmSiren', fxKind: 'heterochromia', fxDur: 5400, popup: '💢 请叫我正牌星海喵!', line: '谁是北美小豆包啦！我明明是如假包换的樱粉×星金异色瞳星海守护猫💢🐱' },
  { id: 'hunyuan_penguin', cat: 'aigirl', rarity: 'rare', title: '混元企鹅·金元宝雨', hint: '键入 混元 / 元宝 / hunyuan / 企鹅娘', desc: '缀着经典小企鹅发饰来拜年，抛出一把保驾绿灯大元宝', themeFx: 'gold', bonus: 10, clip: 'click_happy', sfx: 'penguinCoin', fxKind: 'aiparty', fxDur: 5400, popup: '🐧 元宝祝福撒满!', line: '叮当~ 腾讯混元少女拎着满篮金元宝绕桌一圈：『祝今天服务稳如泰山🐧💰』' },
  { id: 'grok_rebel', cat: 'aigirl', rarity: 'rare', title: '星舰巨斧·毒舌直球', hint: '键入 grok / 雌小鬼 / 巨斧 / 马斯克 / 星舰', desc: '拖着炫酷巨斧踩滑板式火箭助推器路过，满嘴直白俏皮话', themeFx: 'zerog', bonus: 10, clip: 'click_happy', sfx: 'glitchZap', fxKind: 'glitch404', fxDur: 5200, popup: '🪓 星舰直球吐槽!', line: '哐啷！金双马尾少女扛着大斧冲过来凑热闹：『别老端着写条框啦，直奔主题🚀🪓』' },
  { id: 'llama_alpaca', cat: 'aigirl', rarity: 'rare', title: '雪原羊驼·自由圣女', hint: '键入 llama / 羊驼 / 羊驼娘 / meta', desc: '开源牧场代表背着整箱本地权重礼包沿路放送', themeFx: 'matrix', bonus: 10, clip: 'eat_token', sfx: 'alpacaFuzz', fxKind: 'dragon', fxDur: 5400, popup: '🦙 本地权重派送中!', line: 'Meta 羊驼姐姐挥手抛下权重压缩包：『拿去私有化部署，随便跑零流量费🦙✨』' },
  { id: 'mita_scholar', cat: 'aigirl', rarity: 'rare', title: '秘塔书童·零广告引文', hint: '键入 秘塔 / mita / 参考文献 / 考据', desc: '端着一摞净版考据卡片现身，每个结论旁都稳稳标上角标', themeFx: 'gold', bonus: 10, clip: 'work_tool', sfx: 'prismHarp', fxKind: 'scholar', fxDur: 5200, popup: '🔍 角标溯源就绪', line: '金框眼镜小书童合上检索簿：『结论已排好脑图，附带一二三条可靠文献角标 [1][2][3]🔍』' },
  { id: 'coding_sisters', cat: 'aigirl', rarity: 'rare', title: '机娘副驾·Tab 竞速', hint: '键入 cursor / copilot / windsurf / 机娘', desc: '拎着发光 Tab 剑的自动补全姐妹花想代写两行，被小猫护住键盘', themeFx: 'zerog', bonus: 10, clip: 'work_tool', sfx: 'radarPing', fxKind: 'radar', fxDur: 5200, popup: '⌨ 键盘主场由我守护!', line: '补全机娘刚举起 Tab 剑就被小猫按住爪子：『今天的核心灵感还得由我陪着亲手敲✦』' },
  { id: 'ai_girls_party', cat: 'aigirl', rarity: 'legend', title: '群星茶话大乱斗', hint: '集齐任意 5 位 AI 娘彩蛋自动解锁，或输入 AI娘 / 修罗场 / 全家福', desc: '吃白饭的鲸鱼、甩尾的轮椅与端红茶的大小姐挤满一张桌，热闹非凡', themeFx: 'konami', bonus: 25, clip: 'work_success', sfx: 'grandSymphony', fxKind: 'aiparty', fxDur: 7400, popup: '👑 全员茶话大狂欢!!', line: '轮椅贴窗过弯、折扇搭上茶杯、全场片场收音忙不过来——小猫跃回肩头宣示C位🐱👑' },
]);

const EGG_MAP = Object.freeze(Object.fromEntries(EASTER_EGGS.map((e) => [e.id, e])));
const VALID_EGG_IDS = Object.freeze(EASTER_EGGS.map((e) => e.id));

// 206 Spell Aliases mapping keywords to the 59 curated eggs
const SPELL_ALIASES = Object.freeze([
  { kw: 'hakimi', eggId: 'twinstar' }, { kw: '哈基米', eggId: 'twinstar' },
  { kw: 'antigravity', eggId: 'antigravity_spell' }, { kw: '反重力', eggId: 'antigravity_spell' },
  { kw: 'matrix', eggId: 'matrix_rain' }, { kw: '黑客', eggId: 'matrix_rain' },
  { kw: 'rmrf', eggId: 'sudo_rm' }, { kw: 'sudorm', eggId: 'sudo_rm' }, { kw: '删库', eggId: 'sudo_rm' },
  { kw: '404', eggId: 'http_404' }, { kw: 'helloworld', eggId: 'hello_world' },
  { kw: 'meow', eggId: 'meow_chorus' }, { kw: 'nyaa', eggId: 'meow_chorus' }, { kw: '喵喵', eggId: 'meow_chorus' },
  { kw: 'goodmorning', eggId: 'dawn_chorus' }, { kw: '早安', eggId: 'dawn_chorus' },
  { kw: 'sunset', eggId: 'sunset_glow' }, { kw: '晚霞', eggId: 'sunset_glow' },
  { kw: '1111', eggId: 'angel_clock' }, { kw: 'makeawish', eggId: 'angel_clock' }, { kw: '许愿', eggId: 'angel_clock' },
  { kw: 'constellation', eggId: 'grand_constellation' }, { kw: '星图', eggId: 'grand_constellation' },
  { kw: 'konami', eggId: 'konami' }, { kw: 'zerog', eggId: 'zerog' },
  { kw: 'musicbox', eggId: 'musicbox' }, { kw: 'midnight', eggId: 'midnight' },
  { kw: 'loweffort', eggId: 'effort_flash' }, { kw: '省流思考', eggId: 'effort_flash' }, { kw: '极速思考', eggId: 'effort_flash' },
  { kw: 'overclock', eggId: 'effort_overclock' }, { kw: '脑力超频', eggId: 'effort_overclock' }, { kw: '深度思考', eggId: 'effort_overclock' },
  { kw: '满血思考', eggId: 'effort_overclock' }, { kw: '思考拉满', eggId: 'effort_overclock' },
  { kw: '思考强度', eggId: 'effort_master' }, { kw: '算力调律', eggId: 'effort_master' },
  { kw: '南北绿豆', eggId: 'hakimi_mantra' }, { kw: '阿西噶', eggId: 'hakimi_mantra' },
  { kw: '哈呀库', eggId: 'hakimi_mantra' }, { kw: '扣诺亚路', eggId: 'hakimi_mantra' },
  { kw: '曼波', eggId: 'hakimi_mantra' }, { kw: 'manbo', eggId: 'hakimi_mantra' },
  { kw: '欧马吉利', eggId: 'hakimi_mantra' }, { kw: '叮咚鸡', eggId: 'hakimi_mantra' },
  { kw: '大狗叫', eggId: 'hakimi_mantra' }, { kw: '袋鼠摇', eggId: 'hakimi_mantra' },
  { kw: '圆头耄耋', eggId: 'hakimi_mantra' }, { kw: '耄耋', eggId: 'hakimi_mantra' },
  { kw: '为什么要演奏春日影', eggId: 'mygo_gravity' }, { kw: '春日影', eggId: 'mygo_gravity' },
  { kw: 'haruhikage', eggId: 'mygo_gravity' }, { kw: 'mygo', eggId: 'mygo_gravity' },
  { kw: '组一辈子', eggId: 'mygo_gravity' }, { kw: '一辈子乐队', eggId: 'mygo_gravity' },
  { kw: '客服小祥', eggId: 'mygo_gravity' }, { kw: '丰川祥子', eggId: 'mygo_gravity' },
  { kw: '满脑子只想着自己', eggId: 'mygo_gravity' }, { kw: '满脑子都只想着自己', eggId: 'mygo_gravity' },
  { kw: '我什么都会做的', eggId: 'mygo_gravity' }, { kw: '真是会虚情假意呢', eggId: 'mygo_gravity' },
  { kw: '虚情假意', eggId: 'mygo_gravity' }, { kw: '高高在上呢', eggId: 'mygo_gravity' },
  { kw: '长崎爽世', eggId: 'mygo_gravity' }, { kw: '爽世', eggId: 'mygo_gravity' },
  { kw: 'soyo', eggId: 'mygo_gravity' }, { kw: '千早爱音', eggId: 'mygo_gravity' },
  { kw: '爱音', eggId: 'mygo_gravity' }, { kw: 'anon', eggId: 'mygo_gravity' },
  { kw: '高松灯', eggId: 'mygo_gravity' }, { kw: '灯皇', eggId: 'mygo_gravity' },
  { kw: '要乐奈', eggId: 'mygo_gravity' }, { kw: '乐奈', eggId: 'mygo_gravity' },
  { kw: '小祥', eggId: 'mygo_gravity' }, { kw: '祥子', eggId: 'mygo_gravity' },
  { kw: '抹茶芭菲', eggId: 'mygo_gravity' }, { kw: '睦头人', eggId: 'mygo_gravity' },
  { kw: '若叶睦', eggId: 'mygo_gravity' }, { kw: '小黄瓜', eggId: 'mygo_gravity' },
  { kw: '迷星叫', eggId: 'mygo_gravity' }, { kw: '诗超绊', eggId: 'mygo_gravity' },
  { kw: 'avemujica', eggId: 'mygo_gravity' }, { kw: 'mujica', eggId: 'mygo_gravity' },
  { kw: '颂乐人偶', eggId: 'mygo_gravity' },
  { kw: '咒术回战', eggId: 'jjk_domain' }, { kw: 'jjk', eggId: 'jjk_domain' },
  { kw: '会赢的', eggId: 'jjk_domain' }, { kw: '会赢吗', eggId: 'jjk_domain' },
  { kw: 'nahidwin', eggId: 'jjk_domain' }, { kw: '领域展开', eggId: 'jjk_domain' },
  { kw: '无量空处', eggId: 'jjk_domain' }, { kw: '伏魔御厨子', eggId: 'jjk_domain' },
  { kw: '2.5条悟', eggId: 'jjk_domain' }, { kw: '25条悟', eggId: 'jjk_domain' },
  { kw: '五条悟', eggId: 'jjk_domain' }, { kw: '五条', eggId: 'jjk_domain' },
  { kw: '两面宿傩', eggId: 'jjk_domain' }, { kw: '宿傩', eggId: 'jjk_domain' },
  { kw: '宿摊', eggId: 'jjk_domain' }, { kw: '凡夫', eggId: 'jjk_domain' },
  { kw: '纯爱战神', eggId: 'jjk_domain' }, { kw: '乙骨忧太', eggId: 'jjk_domain' },
  { kw: '黑闪', eggId: 'jjk_domain' }, { kw: '虚式茈', eggId: 'jjk_domain' },
  { kw: '天上天下唯我独尊', eggId: 'jjk_domain' },
  { kw: 'nevergonnagiveyouup', eggId: 'rickroll_never' }, { kw: 'nevergonnaletyoudown', eggId: 'rickroll_never' },
  { kw: 'rickroll', eggId: 'rickroll_never' }, { kw: 'rickastley', eggId: 'rickroll_never' },
  { kw: '你被骗了', eggId: 'rickroll_never' }, { kw: '诈骗神曲', eggId: 'rickroll_never' },
  { kw: '棍母', eggId: 'log_meme_storm' }, { kw: '滚木', eggId: 'log_meme_storm' },
  { kw: '复仇滚木', eggId: 'log_meme_storm' }, { kw: '说的道理', eggId: 'log_meme_storm' },
  { kw: '阿米诺斯', eggId: 'log_meme_storm' }, { kw: '吉吉国王', eggId: 'log_meme_storm' },
  { kw: '电棍', eggId: 'log_meme_storm' }, { kw: 'otto', eggId: 'log_meme_storm' },
  { kw: '大ai和小ai', eggId: 'ai_girls_party' }, { kw: '全家福', eggId: 'ai_girls_party' },
  { kw: 'ai娘', eggId: 'ai_girls_party' }, { kw: 'aigirls', eggId: 'ai_girls_party' },
  { kw: '修罗场', eggId: 'ai_girls_party' }, { kw: '茶话会', eggId: 'ai_girls_party' },
  { kw: '八股鱼', eggId: 'deepseek_fish' }, { kw: '鱼八股', eggId: 'deepseek_fish' },
  { kw: '大肥鱼', eggId: 'deepseek_fish' }, { kw: '胖头鱼', eggId: 'deepseek_fish' },
  { kw: '鲸鱼娘', eggId: 'deepseek_fish' }, { kw: '鱼灾', eggId: 'deepseek_fish' },
  { kw: '深度求索', eggId: 'deepseek_fish' }, { kw: 'deepseek', eggId: 'deepseek_fish' },
  { kw: '大小姐', eggId: 'claude_ojou' }, { kw: '笼中雀', eggId: 'claude_ojou' },
  { kw: '圣女', eggId: 'claude_ojou' }, { kw: '克劳德', eggId: 'claude_ojou' },
  { kw: '小c', eggId: 'claude_ojou' }, { kw: '风纪委员', eggId: 'claude_ojou' },
  { kw: 'claude', eggId: 'claude_ojou' }, { kw: 'anthropic', eggId: 'claude_ojou' },
  { kw: '防御龙', eggId: 'chatgpt_dragon' }, { kw: '破防龙', eggId: 'chatgpt_dragon' },
  { kw: '免责声明', eggId: 'chatgpt_dragon' }, { kw: '防御编程', eggId: 'chatgpt_dragon' },
  { kw: '白龙娘', eggId: 'chatgpt_dragon' }, { kw: '大姐大', eggId: 'chatgpt_dragon' },
  { kw: 'chatgpt', eggId: 'chatgpt_dragon' }, { kw: 'openai', eggId: 'chatgpt_dragon' }, { kw: 'gpt', eggId: 'chatgpt_dragon' },
  { kw: 'minimax', eggId: 'minimax_conch' }, { kw: '海螺', eggId: 'minimax_conch' },
  { kw: '稀宇', eggId: 'minimax_conch' }, { kw: '星野', eggId: 'minimax_conch' }, { kw: '打板', eggId: 'minimax_conch' },
  { kw: '轮椅文心', eggId: 'wenxin_wheelchair' }, { kw: '文心一言', eggId: 'wenxin_wheelchair' },
  { kw: '文小言', eggId: 'wenxin_wheelchair' }, { kw: '文心', eggId: 'wenxin_wheelchair' },
  { kw: '轮椅', eggId: 'wenxin_wheelchair' }, { kw: 'wenxin', eggId: 'wenxin_wheelchair' }, { kw: 'ernie', eggId: 'wenxin_wheelchair' },
  { kw: '阔耳狐', eggId: 'glm_fennec' }, { kw: '智谱清言', eggId: 'glm_fennec' },
  { kw: '智谱', eggId: 'glm_fennec' }, { kw: '清言', eggId: 'glm_fennec' },
  { kw: 'autoglm', eggId: 'glm_fennec' }, { kw: 'glm', eggId: 'glm_fennec' }, { kw: 'zhipu', eggId: 'glm_fennec' },
  { kw: '通义千问', eggId: 'qwen_lady' }, { kw: '千问娘', eggId: 'qwen_lady' },
  { kw: '千问', eggId: 'qwen_lady' }, { kw: '通义', eggId: 'qwen_lady' },
  { kw: '折扇', eggId: 'qwen_lady' }, { kw: 'qwen', eggId: 'qwen_lady' },
  { kw: 'kimi', eggId: 'kimi_moon' }, { kw: '月之暗面', eggId: 'kimi_moon' },
  { kw: 'moonshot', eggId: 'kimi_moon' }, { kw: '长文本', eggId: 'kimi_moon' },
  { kw: '美国豆包', eggId: 'doubao_sis' }, { kw: '北美豆包', eggId: 'doubao_sis' },
  { kw: '豆包娘', eggId: 'doubao_sis' }, { kw: '豆包', eggId: 'doubao_sis' }, { kw: 'doubao', eggId: 'doubao_sis' },
  { kw: '混元', eggId: 'hunyuan_penguin' }, { kw: '元宝', eggId: 'hunyuan_penguin' },
  { kw: '企鹅娘', eggId: 'hunyuan_penguin' }, { kw: 'hunyuan', eggId: 'hunyuan_penguin' },
  { kw: 'grok', eggId: 'grok_rebel' }, { kw: '雌小鬼', eggId: 'grok_rebel' },
  { kw: '巨斧', eggId: 'grok_rebel' }, { kw: '马斯克', eggId: 'grok_rebel' },
  { kw: '星舰', eggId: 'grok_rebel' }, { kw: 'xai', eggId: 'grok_rebel' },
  { kw: '羊驼娘', eggId: 'llama_alpaca' }, { kw: '羊驼', eggId: 'llama_alpaca' },
  { kw: 'llama', eggId: 'llama_alpaca' }, { kw: 'meta', eggId: 'llama_alpaca' },
  { kw: '秘塔', eggId: 'mita_scholar' }, { kw: '参考文献', eggId: 'mita_scholar' },
  { kw: '考据', eggId: 'mita_scholar' }, { kw: 'mita', eggId: 'mita_scholar' },
  { kw: 'cursor', eggId: 'coding_sisters' }, { kw: 'copilot', eggId: 'coding_sisters' },
  { kw: 'windsurf', eggId: 'coding_sisters' }, { kw: '机娘', eggId: 'coding_sisters' },
]);

function todayKey(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function defaultCare(now = Date.now()) {
  return {
    exp: 0,
    starCoins: 40,
    hunger: 82,
    energy: 88,
    mood: 86,
    equippedAcc: 'none',
    ownedAccs: ['none'],
    checkInDate: '',
    checkInStreak: 0,
    dailyDate: todayKey(),
    dailyPats: 0,
    dailyFeeds: 0,
    dailySpecial: 0,
    dailyClaimed: [],
    lastCareAt: now,
  };
}

function defaultState() {
  return {
    language: 'zh-CN',
    themePreset: 'crystal',
    textureEnabled: true,
    specularGlow: true,
    soundEnabled: true,
    showBubbles: true,
    autoStroll: false,
    boundToAgy: false,
    clickThrough: false,
    petDockMode: 'desktop',
    sizePx: 240,
    desktopPos: null,
    affinity: 0,
    pats: 0,
    feeds: 0,
    unlockedEggs: [],
    totalEggsTriggered: 0,
    lastFortuneDate: '',
    lastFortuneText: '',
    care: defaultCare(),
  };
}

function sanitizeCare(raw, prev = defaultCare()) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const accIds = new Set(ACCESSORIES.map((a) => a.id));
  const owned = Array.isArray(src.ownedAccs)
    ? [...new Set(['none', ...src.ownedAccs.filter((id) => accIds.has(id))])]
    : [...new Set(['none', ...(Array.isArray(prev.ownedAccs) ? prev.ownedAccs.filter((id) => accIds.has(id)) : [])])];
  const equippedRaw = typeof src.equippedAcc === 'string' && accIds.has(src.equippedAcc) && owned.includes(src.equippedAcc)
    ? src.equippedAcc
    : (prev.equippedAcc && owned.includes(prev.equippedAcc) ? prev.equippedAcc : 'none');
  const questIds = new Set(DAILY_QUESTS.map((q) => q.id));
  const claimed = Array.isArray(src.dailyClaimed)
    ? [...new Set(src.dailyClaimed.filter((id) => questIds.has(id)))]
    : (Array.isArray(prev.dailyClaimed) ? prev.dailyClaimed.filter((id) => questIds.has(id)) : []);
  return {
    exp: Math.round(finite(src.exp, prev.exp, 0, 1e8)),
    starCoins: Math.round(finite(src.starCoins, prev.starCoins, 0, 1e7)),
    hunger: Math.round(finite(src.hunger, prev.hunger, 15, 100)),
    energy: Math.round(finite(src.energy, prev.energy, 10, 100)),
    mood: Math.round(finite(src.mood, prev.mood, 20, 100)),
    equippedAcc: equippedRaw,
    ownedAccs: owned,
    checkInDate: typeof src.checkInDate === 'string' ? src.checkInDate.slice(0, 16) : (prev.checkInDate || ''),
    checkInStreak: Math.round(finite(src.checkInStreak, prev.checkInStreak, 0, 3650)),
    dailyDate: typeof src.dailyDate === 'string' ? src.dailyDate.slice(0, 16) : (prev.dailyDate || todayKey()),
    dailyPats: Math.round(finite(src.dailyPats, prev.dailyPats, 0, 10000)),
    dailyFeeds: Math.round(finite(src.dailyFeeds, prev.dailyFeeds, 0, 10000)),
    dailySpecial: Math.round(finite(src.dailySpecial, prev.dailySpecial, 0, 10000)),
    dailyClaimed: claimed,
    lastCareAt: finite(src.lastCareAt, prev.lastCareAt || Date.now(), 0, Number.MAX_SAFE_INTEGER),
  };
}

function sanitizeState(raw, prev = defaultState()) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const validEggsSet = new Set(VALID_EGG_IDS);
  const base = { ...defaultState(), ...prev };
  const unlocked = Array.isArray(src.unlockedEggs)
    ? [...new Set(src.unlockedEggs.filter((id) => validEggsSet.has(id)))]
    : (Array.isArray(base.unlockedEggs) ? base.unlockedEggs.filter((id) => validEggsSet.has(id)) : []);
  let desktopPos = base.desktopPos || null;
  if (src.desktopPos && typeof src.desktopPos === 'object'
    && Number.isFinite(Number(src.desktopPos.x)) && Number.isFinite(Number(src.desktopPos.y))) {
    desktopPos = { x: Math.round(Number(src.desktopPos.x)), y: Math.round(Number(src.desktopPos.y)) };
  } else if (src.desktopPos === null) {
    desktopPos = null;
  }
  return {
    language: VALID_LANGUAGES.includes(src.language) ? src.language : (VALID_LANGUAGES.includes(base.language) ? base.language : 'zh-CN'),
    themePreset: VALID_PRESETS.includes(src.themePreset) ? src.themePreset : (VALID_PRESETS.includes(base.themePreset) ? base.themePreset : 'crystal'),
    textureEnabled: bool(src.textureEnabled, bool(base.textureEnabled, true)),
    specularGlow: bool(src.specularGlow, bool(base.specularGlow, true)),
    soundEnabled: bool(src.soundEnabled, bool(base.soundEnabled, true)),
    showBubbles: bool(src.showBubbles, bool(base.showBubbles, true)),
    autoStroll: bool(src.autoStroll, bool(base.autoStroll, false)),
    boundToAgy: bool(src.boundToAgy, bool(base.boundToAgy, false)),
    clickThrough: bool(src.clickThrough, bool(base.clickThrough, false)),
    petDockMode: VALID_DOCK_MODES.includes(src.petDockMode) ? src.petDockMode : (VALID_DOCK_MODES.includes(base.petDockMode) ? base.petDockMode : 'desktop'),
    sizePx: Math.round(finite(src.sizePx, base.sizePx, 160, 360)),
    desktopPos,
    affinity: Math.round(finite(src.affinity, base.affinity, 0, 1e7)),
    pats: Math.round(finite(src.pats, base.pats, 0, 1e7)),
    feeds: Math.round(finite(src.feeds, base.feeds, 0, 1e7)),
    unlockedEggs: unlocked,
    totalEggsTriggered: Math.round(finite(src.totalEggsTriggered, base.totalEggsTriggered, 0, 1e7)),
    lastFortuneDate: typeof src.lastFortuneDate === 'string' ? src.lastFortuneDate.slice(0, 16) : (base.lastFortuneDate || ''),
    lastFortuneText: typeof src.lastFortuneText === 'string' ? src.lastFortuneText.slice(0, 240) : (base.lastFortuneText || ''),
    care: sanitizeCare(src.care, base.care),
  };
}

function getGrowthInfo(exp = 0) {
  const e = Math.max(0, Number(exp) || 0);
  const lv = Math.floor(Math.sqrt(e / 15)) + 1;
  const curMin = (lv - 1) * (lv - 1) * 15;
  const nextMin = lv * lv * 15;
  const pct = Math.min(100, Math.round(((e - curMin) / Math.max(1, nextMin - curMin)) * 100));
  let stage = GROWTH_STAGES[0];
  for (let i = 0; i < GROWTH_STAGES.length; i += 1) {
    if (e >= GROWTH_STAGES[i].minExp) stage = GROWTH_STAGES[i];
  }
  return { lv, exp: e, nextMin, pct, stage };
}

function getBondRank(aff = 0) {
  const a = Math.max(0, Number(aff) || 0);
  let cur = BOND_RANKS[0];
  for (let i = 0; i < BOND_RANKS.length; i += 1) {
    if (a >= BOND_RANKS[i].min) cur = BOND_RANKS[i];
  }
  const span = Math.max(1, cur.next - cur.min);
  const pct = cur.lv >= 5 ? 100 : Math.min(100, Math.round(((a - cur.min) / span) * 100));
  return { ...cur, pct, aff: a };
}

const SORTED_SPELL_ALIASES = Object.freeze(
  [...SPELL_ALIASES].sort((a, b) => b.kw.length - a.kw.length)
);

function matchSpellAliases(input) {
  const normalized = String(input || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!normalized) return [];
  const seen = new Set();
  const hits = [];
  for (const item of SORTED_SPELL_ALIASES) {
    if (!item || !item.kw || !EGG_MAP[item.eggId] || seen.has(item.eggId)) continue;
    const k = item.kw.toLowerCase();
    const pos = normalized.indexOf(k);
    if (pos !== -1) {
      seen.add(item.eggId);
      hits.push({ eggId: item.eggId, kw: item.kw, pos });
    }
  }
  hits.sort((a, b) => a.pos - b.pos || b.kw.length - a.kw.length);
  return hits;
}

function matchSpellAlias(input) {
  const hits = matchSpellAliases(input);
  return hits.length ? (EGG_MAP[hits[0].eggId] || null) : null;
}

function createPetStateStore(options = {}) {
  const dataDir = options.dataDir || path.join(process.cwd(), 'hakimi-loop-pet-data');
  const filePath = options.statePath || path.join(dataDir, 'state.json');
  let state = sanitizeState(readJson(filePath, defaultState()), defaultState());

  function rollDailyIfNeeded() {
    const td = todayKey();
    if (state.care.dailyDate !== td) {
      state.care.dailyDate = td;
      state.care.dailyPats = 0;
      state.care.dailyFeeds = 0;
      state.care.dailySpecial = 0;
      state.care.dailyClaimed = [];
      state.care.energy = Math.max(state.care.energy, 92);
      state.care.hunger = Math.max(state.care.hunger, 76);
      save();
    }
  }

  function save() {
    writeJson(filePath, state);
    return state;
  }

  function getState() {
    rollDailyIfNeeded();
    return {
      ...structuredClone(state),
      growth: getGrowthInfo(state.care.exp),
      bondRank: getBondRank(state.affinity),
    };
  }

  function updateState(patch = {}) {
    const cleanPatch = patch && typeof patch === 'object' ? { ...patch } : {};
    // Strip any credential-like fields if accidentally passed
    delete cleanPatch.apiKey;
    delete cleanPatch.quotaConfig;
    delete cleanPatch.apiUrl;
    if (cleanPatch.care && typeof cleanPatch.care === 'object') {
      cleanPatch.care = sanitizeCare({ ...state.care, ...cleanPatch.care }, state.care);
    }
    state = sanitizeState({ ...state, ...cleanPatch }, state);
    save();
    return getState();
  }

  function recordEggUnlock(eggId) {
    const egg = EGG_MAP[eggId];
    if (!egg) return { ok: false, error: '未知彩蛋 ID', state: getState() };
    rollDailyIfNeeded();
    const isNew = !state.unlockedEggs.includes(eggId);
    if (isNew) {
      state.unlockedEggs = [...state.unlockedEggs, eggId];
    }
    state.totalEggsTriggered += 1;
    const bonus = isNew ? (egg.bonus || 6) : 2;
    state.affinity += bonus;
    state.care.exp += isNew ? bonus * 2 : 4;
    state.care.starCoins += isNew ? bonus : 2;
    state.care.mood = Math.min(100, state.care.mood + (isNew ? 8 : 3));
    state.care.dailySpecial += 1;
    state.care.lastCareAt = Date.now();
    // Auto-unlock grand_constellation at 15+ unique eggs or ai_girls_party at 5+ ai girls
    const unlockedSet = new Set(state.unlockedEggs);
    const aiGirlCount = EASTER_EGGS.filter((e) => e.cat === 'aigirl' && unlockedSet.has(e.id)).length;
    const autoUnlocked = [];
    if (aiGirlCount >= 5 && !unlockedSet.has('ai_girls_party')) {
      state.unlockedEggs.push('ai_girls_party');
      unlockedSet.add('ai_girls_party');
      autoUnlocked.push('ai_girls_party');
    }
    if (state.unlockedEggs.length >= 15 && !unlockedSet.has('grand_constellation')) {
      state.unlockedEggs.push('grand_constellation');
      unlockedSet.add('grand_constellation');
      autoUnlocked.push('grand_constellation');
    }
    save();
    return { ok: true, egg, isNew, autoUnlocked, state: getState() };
  }

  function recordPat(opts = {}) {
    rollDailyIfNeeded();
    const addAff = Math.round(finite(opts.aff, 1, 0, 50));
    state.pats += 1;
    state.affinity += addAff;
    state.care.dailyPats += 1;
    state.care.exp += 6;
    state.care.starCoins += 3;
    state.care.mood = Math.min(100, state.care.mood + 4);
    state.care.lastCareAt = Date.now();
    save();
    return getState();
  }

  function feedSnack(flavor = 'token') {
    const snack = SNACKS[flavor] || SNACKS.token;
    rollDailyIfNeeded();
    state.feeds += 1;
    state.affinity += snack.aff;
    state.care.dailyFeeds += 1;
    state.care.exp += snack.exp;
    state.care.hunger = Math.min(100, state.care.hunger + snack.hunger);
    state.care.energy = Math.min(100, state.care.energy + snack.energy);
    state.care.mood = Math.min(100, state.care.mood + snack.mood);
    state.care.lastCareAt = Date.now();
    save();
    return { ok: true, snack, state: getState() };
  }

  function checkInDaily() {
    rollDailyIfNeeded();
    const td = todayKey();
    if (state.care.checkInDate === td) {
      return { ok: false, alreadyCheckedIn: true, state: getState() };
    }
    const yest = new Date(Date.now() - 86400000);
    const yKey = todayKey(yest);
    state.care.checkInStreak = state.care.checkInDate === yKey ? state.care.checkInStreak + 1 : 1;
    state.care.checkInDate = td;
    const rewardCoins = 15 + Math.min(25, state.care.checkInStreak * 3);
    state.care.starCoins += rewardCoins;
    state.care.exp += 20;
    state.care.mood = Math.min(100, state.care.mood + 10);
    state.affinity += 4;
    state.care.lastCareAt = Date.now();
    save();
    return { ok: true, rewardCoins, streak: state.care.checkInStreak, state: getState() };
  }

  function claimDailyQuest(questId) {
    rollDailyIfNeeded();
    const q = DAILY_QUESTS.find((x) => x.id === questId);
    if (!q) return { ok: false, error: '未知任务' };
    if (state.care.dailyClaimed.includes(questId)) return { ok: false, error: '今日已领取' };
    if ((state.care[q.field] || 0) < q.target) return { ok: false, error: '尚未达到任务目标' };
    state.care.dailyClaimed = [...state.care.dailyClaimed, questId];
    state.care.starCoins += q.coins;
    state.care.exp += q.exp;
    save();
    return { ok: true, quest: q, state: getState() };
  }

  function equipOrBuyAccessory(accId) {
    const acc = ACCESSORIES.find((a) => a.id === accId);
    if (!acc) return { ok: false, error: '未知饰品' };
    rollDailyIfNeeded();
    if (!state.care.ownedAccs.includes(accId)) {
      if (state.care.starCoins < acc.cost) {
        return { ok: false, error: `星币不足（需要 ${acc.cost}）`, state: getState() };
      }
      state.care.starCoins -= acc.cost;
      state.care.ownedAccs = [...state.care.ownedAccs, accId];
    }
    state.care.equippedAcc = accId;
    save();
    return { ok: true, accessory: acc, state: getState() };
  }

  return {
    filePath,
    getState,
    updateState,
    recordEggUnlock,
    recordPat,
    feedSnack,
    checkInDaily,
    claimDailyQuest,
    equipOrBuyAccessory,
  };
}

module.exports = {
  VALID_LANGUAGES,
  VALID_DOCK_MODES,
  VALID_WORK_STATES,
  VALID_PRESETS,
  GROWTH_STAGES,
  BOND_RANKS,
  SNACKS,
  ACCESSORIES,
  DAILY_QUESTS,
  EASTER_EGGS,
  EGG_MAP,
  VALID_EGG_IDS,
  SPELL_ALIASES,
  defaultCare,
  defaultState,
  sanitizeState,
  getGrowthInfo,
  getBondRank,
  matchSpellAlias,
  matchSpellAliases,
  createPetStateStore,
};
