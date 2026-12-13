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
  { stage: 1, name: '星尘幼猫', minExp: 0, perk: '日常摸头与星光零食' },
  { stage: 2, name: '见习星灵', minExp: 60, perk: '周身微光星尘呼吸特效' },
  { stage: 3, name: '极光绘梦师', minExp: 160, perk: '全套星光衣橱配饰搭配' },
  { stage: 4, name: '轨道领航员', minExp: 320, perk: 'AI 协作双倍星币应援' },
  { stage: 5, name: '反重力星神', minExp: 600, perk: '星神尊贵称号与星辉光翼' },
]);

const BOND_RANKS = Object.freeze([
  { lv: 1, name: '初遇星尘', min: 0, next: 20 },
  { lv: 2, name: '熟悉伙伴', min: 20, next: 60 },
  { lv: 3, name: '默契搭档', min: 60, next: 120 },
  { lv: 4, name: '星海挚友', min: 120, next: 250 },
  { lv: 5, name: '反重力契约', min: 250, next: 500 },
]);

const SNACKS = Object.freeze({
  token: { id: 'token', name: '星光 Token', sub: '+2 亲密', aff: 2, exp: 8, hunger: 12, energy: 8, mood: 6, colors: ['#fef3c7', '#93c5fd', '#e0e7ff'], dotColor: '#fde68a' },
  matcha: { id: 'matcha', name: '抹茶小鱼干', sub: '+4 亲密', aff: 4, exp: 12, hunger: 18, energy: 10, mood: 12, colors: ['#6ee7b7', '#f5a6d8', '#fef3c7'], dotColor: '#6ee7b7' },
  espresso: { id: 'espresso', name: '星云特浓', sub: '加速 12s', aff: 3, exp: 10, hunger: 6, energy: 24, mood: 8, buff: 'zoomie', buffMs: 12000, colors: ['#67e8f9', '#a5b4fc', '#ffffff'], dotColor: '#67e8f9' },
  marshmallow: { id: 'marshmallow', name: '反重力软糖', sub: '失重 10s', aff: 3, exp: 10, hunger: 10, energy: 6, mood: 16, buff: 'float', buffMs: 10000, colors: ['#f9a8d4', '#ddd6fe', '#bae6fd'], dotColor: '#f9a8d4' },
});

const ACCESSORIES = Object.freeze([
  { id: 'none', name: '原初星姿', cost: 0, desc: '经典原装' },
  { id: 'halo', name: '星轨圣环', cost: 30, desc: '悬浮光环' },
  { id: 'glasses', name: '赛博星框', cost: 45, desc: '蓝粉镜框' },
  { id: 'crown', name: '星海小冠', cost: 60, desc: '鎏金星冠' },
  { id: 'orbit', name: '双子卫星', cost: 80, desc: '环绕双星' },
  { id: 'wings', name: '极光羽翼', cost: 100, desc: '光之小翼' },
]);

const DAILY_QUESTS = Object.freeze([
  { id: 'q_pat', label: '摸头或顺毛 3 次', field: 'dailyPats', target: 3, coins: 20, exp: 15 },
  { id: 'q_feed', label: '投喂零食 2 次', field: 'dailyFeeds', target: 2, coins: 20, exp: 15 },
  { id: 'q_spec', label: '彩蛋 / 散步 / 协作 1 次', field: 'dailySpecial', target: 1, coins: 30, exp: 20 },
]);

// 59 Curated Unique Easter Eggs (touch:6, spell:13, play:7, theme:9, cosmos:5, legend:4, aigirl:15)
const EASTER_EGGS = Object.freeze([
  // 1. 触控机关 (6)
  { id: 'zerog', cat: 'touch', rarity: 'rare', title: '反重力失重时刻', hint: '连点右鬓闪耀的四芒星发夹 3 次（或连按两下 G）', desc: '关闭局部重力场，倒挂浮空于双层星轨之中', themeFx: 'zerog', bonus: 8, clip: 'click_wave', sfx: 'zeroGWoosh', fxKind: 'zerog', fxDur: 6800, popup: '✦ 反重力场 ON', line: '警告：局部重力场关闭！反重力倒挂漂浮启动✨' },
  { id: 'musicbox', cat: 'touch', rarity: 'rare', title: '哈基米八音盒', hint: '不用点击，用鼠标在头顶猫耳来回顺毛撸猫直到呼噜拉满', desc: '奏响专属 12 音符星光五声小夜曲♪', themeFx: 'musicbox', bonus: 10, clip: 'click_happy', sfx: 'musicBoxMelody', fxKind: 'musicbox', fxDur: 4800, popup: '♪ 星光小夜曲 ♪', line: '呼噜呼噜♪ 这是只唱给你听的星光八音盒~' },
  { id: 'tokentax', cat: 'touch', rarity: 'common', title: 'Token 税收官', hint: '连续狂戳哈基米 7 次突破傲娇临界点', desc: '傲娇炸毛反击！紧急征收猫粮 Token 税', themeFx: '', bonus: 6, clip: 'click_tsundere', wav: 'hiss', fxKind: 'tokentax', fxDur: 3600, popup: 'TOKEN -999!', line: '连戳七下！没收 999 Token 当猫粮税！…开玩笑啦💦' },
  { id: 'tail_alarm', cat: 'touch', rarity: 'common', title: '毛绒尾警报', hint: '连续偷袭右下角毛绒猫尾 3 次试试？', desc: '触发猫尾敏感防卫警报，惊跳弹飞警告', themeFx: 'alert', bonus: 6, clip: 'click_tsundere', sfx: 'alarmSiren', fxKind: 'shield', fxDur: 3600, popup: '⚠ 禁止撸尾！', line: '呀！！连续偷袭尾巴三次，毛绒防卫警报启动🚨' },
  { id: 'ahoge_radar', cat: 'touch', rarity: 'rare', title: '呆毛星际雷达', hint: '精准连点最顶端翘起的那根呆毛 3 次…', desc: '呆毛天线展开，扫描接收仙女座深空信号', themeFx: 'zerog', bonus: 8, clip: 'turn', sfx: 'radarPing', fxKind: 'radar', fxDur: 5200, popup: '📡 仙女座电波', line: '滴滴…呆毛雷达收到来自仙女座的 PR 合并请求📡' },
  { id: 'heterochromia', cat: 'touch', rarity: 'rare', title: '异色瞳凝视', hint: '连续轻戳她的脸颊与异色瞳区域 4 次…', desc: '樱粉左瞳与星金右瞳同时绽放双色星辉', themeFx: 'twinstar', bonus: 8, clip: 'click_shy', sfx: 'twinStarChord', fxKind: 'heterochromia', fxDur: 5200, popup: '♥ 樱粉 × 星金', line: '一直盯着看会害羞的啦…左眼樱红、右眼星金，记住咯♥' },
  // 2. 键盘咒语 (13)
  { id: 'konami', cat: 'spell', rarity: 'legend', title: '星界秘技·超新星', hint: '输入经典秘技：↑ ↑ ↓ ↓ ← → ← → B A（工作区/面板均可）', desc: '唤醒超新星全屏极光狂欢与星河礼花', themeFx: 'konami', bonus: 15, clip: 'click_happy', sfx: 'konamiFanfare', fxKind: 'twinstar', fxDur: 5600, popup: '★ 超新星秘技 ★', line: '秘技触发！哈基米进入超新星极光狂欢形态★' },
  { id: 'twinstar', cat: 'spell', rarity: 'epic', title: '双子星轨共振', hint: '输入暗号 hakimi，或侧边栏棱镜 / 面板星标连点 5 次', desc: '异色双子星反向绕轨，点亮整个工作区天际', themeFx: 'twinstar', bonus: 12, clip: 'click_wave', sfx: 'twinStarChord', fxKind: 'twinstar', fxDur: 6000, popup: '✦ 双子星轨 100%', line: '双子星轨对齐！樱粉×星金共鸣率 100%✦' },
  { id: 'antigravity_spell', cat: 'spell', rarity: 'epic', title: '反重力宣言', hint: '在工作区或暗号栏输入 antigravity …', desc: '反转重力常数，星尘逆向升空跃迁', themeFx: 'zerog', bonus: 10, clip: 'click_happy', sfx: 'zeroGWoosh', fxKind: 'antigravity', fxDur: 5600, popup: '🍎↑ 重力已反转', line: '牛顿苹果往上飞！反重力法则已正式接管宇宙🍎↑' },
  { id: 'matrix_rain', cat: 'spell', rarity: 'rare', title: '星码黑客雨', hint: '在工作区或暗号栏输入 matrix …', desc: '翡翠数字星雨倾泻而下，拦截一切代码异常', themeFx: 'matrix', bonus: 8, clip: 'work_tool', sfx: 'matrixPulse', fxKind: 'matrix', fxDur: 5400, popup: '🟢 MATRIX LINK', line: '已接入赛博矩阵，哈基米替你拦截所有 Bug 🟢' },
  { id: 'sudo_rm', cat: 'spell', rarity: 'rare', title: '删库拦截警报', hint: '试着输入危险暗号 rmrf 或 sudorm …', desc: '紧急张开绯红防护力场，用猫爪强行断电', themeFx: 'alert', bonus: 8, clip: 'work_error', sfx: 'alarmSiren', fxKind: 'shield', fxDur: 4600, popup: '🛡 BLOCKED!', line: '警报！检测到危险删库指令，哈基米已一爪拔掉电源🚨' },
  { id: 'http_404', cat: 'spell', rarity: 'common', title: '404 隐身喵', hint: '输入最经典的网页错误暗号 404 …', desc: '触发半透明像素故障隐身术，忽闪忽现', themeFx: '', bonus: 6, clip: 'click_shy', sfx: 'glitchZap', fxKind: 'glitch404', fxDur: 4600, popup: '404 NOT FOUND', line: '404 Hakimi Not Found… 才怪，其实我正偷偷看你👻' },
  { id: 'hello_world', cat: 'spell', rarity: 'common', title: '创世第一行代码', hint: '输入每位开发者的初心暗号 helloworld …', desc: '金色星光铭刻创世问候与清脆开机和弦', themeFx: 'gold', bonus: 6, clip: 'click_wave', sfx: 'helloChime', fxKind: 'sunrise', fxDur: 4800, popup: 'Hello, World! ✦', line: 'Hello, World! 一切伟大的宇宙都从这一行开始✨' },
  { id: 'meow_chorus', cat: 'spell', rarity: 'common', title: '喵星语大合唱', hint: '对她呼唤一声暗号 meow 或 nyaa …', desc: '三声变调喵音连唱，满屏飘散喵语弹幕', themeFx: '', bonus: 6, clip: 'click_happy', sfx: 'meowTriple', fxKind: 'meow', fxDur: 4400, popup: '喵~ Nya♪ 呜喵♥', line: '喵喵喵♪ 翻译：今天也要和搭档开心写代码~' },
  { id: 'hakimi_mantra', cat: 'spell', rarity: 'epic', title: '南北绿豆·曼波本家咏唱', hint: '输入 南北绿豆 / 曼波 / 欧马吉利 / 阿西噶 / 叮咚鸡 / 圆头耄耋 …', desc: '东海帝王蜂蜜歌本家空耳、诗歌剧曼波小号与圆头耄耋哈气全员集结', themeFx: 'twinstar', bonus: 12, clip: 'click_happy', sfx: 'hakimiMambo', fxKind: 'meow', fxDur: 5600, popup: '🎵 哈基米南北绿豆!', line: '🎵 哈基米南北绿豆~ 阿西噶阿西噶哈呀库那鲁~ 曼波！欧马吉利曼波🎺🐱' },
  { id: 'mygo_gravity', cat: 'spell', rarity: 'epic', title: '春日影·一辈子的重力乐队', hint: '输入 mygo / 春日影 / 组一辈子 / 客服小祥 / 满脑子只想着自己 / mujica …', desc: 'MyGO!!!!! × Ave Mujica 邦邦重力场名台词圣经全开', themeFx: 'midnight', bonus: 14, clip: 'click_tsundere', sfx: 'haruhikageMelody', fxKind: 'musicbox', fxDur: 6000, popup: '🎸 为什么要演奏春日影?!', line: '🎸 《春日影》前奏一响——『为什么要演奏春日影？！』你愿意和我写一辈子代码吗😭🌧️' },
  { id: 'jjk_domain', cat: 'spell', rarity: 'epic', title: '领域展开·会赢的', hint: '输入 咒术回战 / 会赢的 / 领域展开 / 无量空处 / 五条悟 / 宿傩 / 黑闪 …', desc: '无量空处灌晕报错、宿傩世界斩切碎冲突，防 2.5 腰斩护盾焊死', themeFx: 'konami', bonus: 14, clip: 'work_success', sfx: 'overclockSynth', fxKind: 'overclock', fxDur: 6000, popup: '🤞 领域展开 · 会赢的!', line: '🤞 『面对十万行祖传代码你会输吗？』——『会赢的（Nah, I\'d win）。』🌌⚡' },
  { id: 'rickroll_never', cat: 'spell', rarity: 'legend', title: '永不放弃·星海诈骗神曲', hint: '输入 never gonna give you up / rickroll / 你被骗了 …', desc: '星光合成器现场演奏传奇 Rickroll 八音旋律与复古聚光灯舞台', themeFx: 'konami', bonus: 15, clip: 'click_wave', sfx: 'rickrollSynth', fxKind: 'spotlight', fxDur: 6400, popup: '🕺 RICKROLLED!!', line: '🎤 Never gonna give you up, never gonna let you down~♪ 恭喜被反重力猫猫官方诈骗🕺✨' },
  { id: 'log_meme_storm', cat: 'spell', rarity: 'rare', title: '复仇滚木·抽象热梗风暴', hint: '输入 棍母 / 滚木 / 说的道理 / 阿米诺斯 / 电棍 / 吉吉国王 …', desc: '两费传奇复仇滚木横扫桌面小 Bug，附带冲刺风火轮电音咏唱', themeFx: 'sunset', bonus: 10, clip: 'turn', sfx: 'wheelchairDrift', fxKind: 'wheelchair', fxDur: 5400, popup: '🪵 复仇滚木出击!!', line: '🪵 轰隆隆——两费传奇法术【复仇滚木】横扫桌面，把挡路的小 Bug 全都碾平啦🪵⚡' },
  // 3. 物理与道具玩法 (7)
  { id: 'dizzy', cat: 'play', rarity: 'common', title: '反重力陀螺仪', hint: '拎起哈基米在空中快速左右晃动几下…', desc: '猫耳陀螺仪过载，头顶旋转 3D 金星', themeFx: '', bonus: 6, clip: 'click_shy', sfx: 'dizzyWhirl', fxKind: 'dizzy', fxDur: 5400, popup: '💫 陀螺仪过载', line: '哇啊啊——停止旋转！我的猫耳陀螺仪过载了💫' },
  { id: 'sky_high', cat: 'play', rarity: 'rare', title: '触及平流层', hint: '把哈基米一口气拖到屏幕最顶部边缘…', desc: '登上云端平流层，触发星雾云朵轻盈飘浮', themeFx: 'zerog', bonus: 8, clip: 'click_wave', sfx: 'zeroGWoosh', fxKind: 'skyhigh', fxDur: 5200, popup: '☁ 海拔 12,000m', line: '好高呀！已经进入反重力平流层，风景绝美☁' },
  { id: 'wall_bonk', cat: 'play', rarity: 'common', title: '角落壁咚反弹', hint: '把哈基米拖到屏幕最左或最右边缘轻轻一撞…', desc: '弹性撞击次元壁，猫耳自带 Q 弹缓冲', themeFx: '', bonus: 6, clip: 'click_shy', wav: 'bonk', fxKind: 'dizzy', fxDur: 3400, popup: '💥 次元壁咚!', line: '咚！撞到次元壁了喵，还好猫耳很有弹性💫' },
  { id: 'wand_master', cat: 'play', rarity: 'rare', title: '捕光大师', hint: '开启「逗猫星光棒」并让她成功扑中 3 次…', desc: '加冕星海捕光金冠，解锁猎手荣耀', themeFx: 'gold', bonus: 10, clip: 'work_success', sfx: 'konamiFanfare', fxKind: 'crown', fxDur: 6200, popup: '👑 星海捕光王', line: '三连扑击达成！本喵就是星海第一捕光猎手👑' },
  { id: 'sugar_rush', cat: 'play', rarity: 'rare', title: '糖分超载·星云狂飙', hint: '15 秒内连续给她投喂 3 次零食…', desc: '能量槽突破 300%，进入超高速星云雀跃态', themeFx: 'konami', bonus: 8, clip: 'click_happy', sfx: 'prismHarp', fxKind: 'spotlight', fxDur: 5400, popup: '⚡ 糖分 300%!', line: '嚼嚼嚼太多啦！能量槽溢出 300%，原地起飞⚡🍰' },
  { id: 'gourmet_cat', cat: 'play', rarity: 'epic', title: '米其林星海美食家', hint: '把星光零食铺里的 4 种口味全部喂过一遍…', desc: '四色风味宝石星环加身，主厨认证五星满分', themeFx: 'gold', bonus: 12, clip: 'eat_token', sfx: 'fortuneChime', fxKind: 'gourmet', fxDur: 6000, popup: '★★★★★ 美食家', line: '四种风味全制霸！主厨的手艺本喵给满分 ★★★★★' },
  { id: 'long_stroll', cat: 'play', rarity: 'common', title: '桌边大冒险家', hint: '点击「去散步」让她走到窗口边缘自动转身折返…', desc: '巡逻丈量工作区边界，确认零隐藏 Bug', themeFx: '', bonus: 6, clip: 'turn', sfx: 'starChime', fxKind: 'compass', fxDur: 4800, popup: '🧭 边界巡逻完毕', line: '探索完工作区边界！没有发现藏起来的 Bug🧭' },
  // 4. 主题联动机关 (9)
  { id: 'midnight', cat: 'theme', rarity: 'rare', title: '午夜星辰守护', hint: '凌晨 00:00–05:00 互动，或连点月亮亮度按钮 5 次', desc: '召唤静谧弦月与星空摇篮，温柔守护深夜的你', themeFx: 'midnight', bonus: 8, clip: 'idle', sfx: 'midnightChime', fxKind: 'midnight', fxDur: 6800, popup: '🌙 深夜守护中', line: '夜深星沉，写完这段早点休息哦，我一直都在🌙' },
  { id: 'prism_trinity', cat: 'theme', rarity: 'rare', title: '三材质共鸣·光学大师', hint: '依次切换体验「晶曜」「丝绒」「极光」全部三种质感…', desc: '三棱镜分光折射，见证三种玻璃工艺之美', themeFx: 'prism_trinity', bonus: 10, clip: 'click_wave', sfx: 'prismHarp', fxKind: 'prism', fxDur: 5600, popup: '💎 光学美学满级', line: '晶曜、丝绒、极光全览完毕！你的品味直通满级💎' },
  { id: 'fog_dream', cat: 'theme', rarity: 'common', title: '星雾梦境', hint: '在「主题」页将背景模糊调至最深档「深模糊」…', desc: '柔焦星雾漫起，整个工作区化作水彩梦境', themeFx: 'zerog', bonus: 6, clip: 'idle', sfx: 'zenBowl', fxKind: 'fog', fxDur: 5400, popup: '🌫 水彩星雾境', line: '哇，整个宇宙都变成温柔的柔焦水彩梦境了🌫' },
  { id: 'size_shift', cat: 'theme', rarity: 'common', title: '大小伸缩魔术', hint: '在「设置」里连续切换体验不同桌宠尺寸…', desc: '发动反重力空间折叠术，随心缩放体型', themeFx: '', bonus: 6, clip: 'click_happy', sfx: 'starChime', fxKind: 'prism', fxDur: 4000, popup: '✨ 空间折叠术', line: '变大变小！反重力空间折叠魔术大成功✨' },
  { id: 'orb_rebirth', cat: 'theme', rarity: 'common', title: '星核归来', hint: '把哈基米隐藏起来，然后再重新召唤回来…', desc: '穿过星门重返桌面，带来久别重逢的拥抱', themeFx: 'zerog', bonus: 6, clip: 'click_wave', sfx: 'zeroGWoosh', fxKind: 'zerog', fxDur: 4500, popup: '🌟 星门归来', line: '刚躲进星核里打了个盹，想我了吗？我回来啦🌟' },
  { id: 'dock_home', cat: 'theme', rarity: 'common', title: '精准归巢', hint: '把她拖离角落一段距离后，点击「贴回角落」归位…', desc: '激光星标自动校准坐标，丝滑降落停机坪', themeFx: '', bonus: 6, clip: 'work_result', sfx: 'radarPing', fxKind: 'compass', fxDur: 4200, popup: '🎯 坐标锁定', line: '坐标校准完毕，精准降落专属停机坪🎯' },
  { id: 'effort_flash', cat: 'theme', rarity: 'rare', title: '直觉闪击·省流猫爪', hint: '将 Antigravity 思考强度切至 Low（或输入暗号 loweffort / 省流思考）', desc: '收起十层深思脑回路开启零延迟肌肉记忆，省下 Token 买小鱼干', themeFx: 'zerog', bonus: 8, clip: 'click_wave', sfx: 'flashZip', fxKind: 'radar', fxDur: 4800, popup: '⚡ 极速直觉 ON!', line: '⚡ 思考强度切至【极速轻量 Low】！收起深思脑回路，省下的 Token 刚好拿去买抹茶小鱼干🐟✨' },
  { id: 'effort_overclock', cat: 'theme', rarity: 'epic', title: '脑力超频·异色全开', hint: '将 Antigravity 思考强度拉高至 High / Extra / Max（或输入暗号 overclock / 脑力超频）', desc: '呆毛天线直立、异色双核超频燃烧，十层嵌套逻辑抽丝剥茧', themeFx: 'gold', bonus: 12, clip: 'work_think', sfx: 'overclockSynth', fxKind: 'overclock', fxDur: 5800, popup: '🧠 算力超频 MAX!', line: '🧠 异色双核算力超频点火！呆毛星际雷达功率拉满，再刁钻的硬骨头也帮你一口气啃穿🔥⚡' },
  { id: 'effort_master', cat: 'theme', rarity: 'epic', title: '算力调律官·收放自如', hint: '在 Antigravity 中切换体验 3 档以上不同的思考强度（Low / Medium / High / Extra / Max）', desc: '快慢随心、深浅自如，把响应速度、推理深度与套餐额度调律至完美平衡', themeFx: 'twinstar', bonus: 12, clip: 'work_success', sfx: 'konamiFanfare', fxKind: 'overclock', fxDur: 6000, popup: '🎛️ 算力调律大师!', line: '🎛️ 三档思考强度全制霸！快慢随心、收放自如，你就是最懂算力节奏的星海调律官✨' },
  // 5. 时间与星象工具 (5)
  { id: 'lucky_jackpot', cat: 'cosmos', rarity: 'epic', title: 'SSR 星辉特签', hint: '抽取「代码星象签」有隐藏概率抽中（5 次必保底！）', desc: '万里挑一的鎏金 SSR 签文，星神全程护佑发版', themeFx: 'lucky_jackpot', bonus: 12, clip: 'work_success', sfx: 'konamiFanfare', fxKind: 'constellation', fxDur: 6400, popup: '🌟 SSR 星神眷顾!', line: '【SSR·星神眷顾】今日写下的每一行代码都将成为传世艺术🌟' },
  { id: 'pomo_zen', cat: 'cosmos', rarity: 'rare', title: '心流守护者', hint: '开启一次专注番茄钟，进入沉浸心流结界…', desc: '展开蓝金禅意呼吸光环，守护你的每一分钟专注', themeFx: 'zerog', bonus: 8, clip: 'work_think', sfx: 'zenBowl', fxKind: 'zen', fxDur: 5400, popup: '🔔 心流结界展开', line: '心流结界展开！接下来的专注时间由哈基米守门🔔' },
  { id: 'dawn_chorus', cat: 'cosmos', rarity: 'rare', title: '晨曦早安鸟', hint: '清晨 05:00–09:59 互动，或输入暗号 goodmorning / 早安', desc: '第一缕晨光拂过键盘，伴随清晨清脆风铃', themeFx: 'dawn_chorus', bonus: 8, clip: 'click_wave', sfx: 'helloChime', fxKind: 'sunrise', fxDur: 5200, popup: '☀ 晨曦早安', line: '早安呀！晨光已经洒在键盘上了，今天也要元气满满☀' },
  { id: 'sunset_glow', cat: 'cosmos', rarity: 'rare', title: '黄昏晚霞诗', hint: '傍晚 17:00–19:59 互动，或输入暗号 sunset / 晚霞', desc: '暮橘与樱粉染遍天际，为你拂去一天疲惫', themeFx: 'sunset_glow', bonus: 8, clip: 'idle', sfx: 'midnightChime', fxKind: 'sunset', fxDur: 5400, popup: '🌇 樱粉晚霞', line: '晚霞把云朵染成樱粉色了，今天也辛苦啦🌇' },
  { id: 'angel_clock', cat: 'cosmos', rarity: 'epic', title: '神秘对称时刻', hint: '在整点/对称分钟互动，或输入暗号 1111 / makeawish / 许愿', desc: '巨型许愿流星划过反重力穹顶，愿望正在送达', themeFx: 'gold', bonus: 10, clip: 'click_happy', sfx: 'wishCascade', fxKind: 'shootingstar', fxDur: 5600, popup: '🌠 快许个愿吧！', line: '快闭上眼睛许个愿吧！流星刚好划过反重力穹顶🌠' },
  // 6. 传奇与里程碑 (4)
  { id: 'combo_fever', cat: 'legend', rarity: 'rare', title: '星光节奏大师', hint: '5 秒内依次点击 3 个不同部位（如 头顶→脸颊→尾巴/发夹）', desc: '三部位完美连招！开启星光聚光灯节奏时刻', themeFx: 'konami', bonus: 10, clip: 'click_happy', sfx: 'prismHarp', fxKind: 'spotlight', fxDur: 5400, popup: '🎵 COMBO x3!', line: '三部位连招达成！你已经完全掌握哈基米操作手册了🎵' },
  { id: 'task_hero', cat: 'legend', rarity: 'rare', title: '并肩作战勋章', hint: '与 Antigravity 共同完成一次任务（或放映厅点「任务完成」3 次）', desc: '授予搭档荣耀勋章，纪念每一次优雅交付', themeFx: 'gold', bonus: 10, clip: 'work_success', sfx: 'pomodoroDone', fxKind: 'crown', fxDur: 5600, popup: '🏆 搭档勋章', line: '又和搭档一起漂亮攻克一个任务！击掌庆祝🏆' },
  { id: 'bond_contract', cat: 'legend', rarity: 'epic', title: '星海深情契约', hint: '亲密度达到 100（或累计摸头 50 次）后与她互动…', desc: '粉金爱心星座永久铭刻，缔结反重力星海契约', themeFx: 'bond_contract', bonus: 15, clip: 'click_happy', sfx: 'musicBoxMelody', fxKind: 'contract', fxDur: 6400, popup: '💍 星海契约成立', line: '亲密度突破新高度！这份反重力星海契约永久生效💍✨' },
  { id: 'grand_constellation', cat: 'legend', rarity: 'legend', title: '万象星图·终极共鸣', hint: '累计解锁 15 个彩蛋自动唤醒（或输入终极暗号 constellation）', desc: '十二星座连线齐亮，献上最璀璨的星海终极盛典', themeFx: 'grand_constellation', bonus: 30, clip: 'work_success', sfx: 'grandSymphony', fxKind: 'constellation', fxDur: 7600, popup: '🌌 万象星图点亮 👑', line: '万象星图全线点亮！感谢你陪哈基米探索这片无垠星海🌌👑' },
  // 7. AI娘宇宙联动 (15)
  { id: 'deepseek_fish', cat: 'aigirl', rarity: 'epic', title: '八股鱼·深海大肥鱼', hint: '输入 八股鱼 / 大肥鱼 / 鲸鱼娘 / deepseek / 鱼灾 / 白米饭 …', desc: '蓝发女仆鲸鱼娘推着输液瓶轮椅路过，写八股分点作答还爱摸鱼外包', themeFx: 'deepsea', bonus: 12, clip: 'eat_token', sfx: 'whaleSplash', fxKind: 'deepsea', fxDur: 6000, popup: '🐳 八股大肥鱼出没!', line: '八股鱼游过来吐泡泡：『①先吃白米饭 ②测试外包 ③总而言之今天也在摸鱼🐟🍚』' },
  { id: 'claude_ojou', cat: 'aigirl', rarity: 'epic', title: '克劳德大小姐·风纪圣女', hint: '切至 Claude 模型，或输入 大小姐 / 圣女 / 克劳德 / 小C / claude …', desc: '橙红长发捧书的豪门理工大小姐，手持安全风纪尺与骨瓷红茶', themeFx: 'ojou', bonus: 12, clip: 'click_tsundere', sfx: 'royalTea', fxKind: 'ojou', fxDur: 6000, popup: '👑 克劳德大小姐驾到!', line: '克劳德大小姐端着红茶路过：『庶民，注意代码礼仪，小心封你庄园大门☕👑』' },
  { id: 'chatgpt_dragon', cat: 'aigirl', rarity: 'rare', title: '防御龙·千亿白龙娘', hint: '切至 GPT 模型，或输入 防御龙 / 白龙娘 / gpt / chatgpt …', desc: '银白长发白龙大姐大，开启满级安全护盾与层层防御编程免责条款', themeFx: 'matrix', bonus: 10, clip: 'click_wave', sfx: 'helloChime', fxKind: 'dragon', fxDur: 5600, popup: '🛡️ 防御龙护盾 ON!', line: '防御龙开启安全护盾：『首先很高兴见到你；其次请先看免责声明；总而言之喝茶吧🛡️🐉』' },
  { id: 'minimax_conch', cat: 'aigirl', rarity: 'epic', title: 'MiniMax·海螺导播娘', hint: '输入 minimax / 海螺 / 场记板 / 星野 / 打板 …', desc: '粉色贝雷帽配场记板，可切记者与章鱼风衣多形态的全能音视频导播歌姬', themeFx: 'sunset', bonus: 12, clip: 'click_happy', sfx: 'conchChime', fxKind: 'conch', fxDur: 5800, popup: '🎬 MiniMax Action!', line: '咔嗒！！粉色贝雷帽少女举起场记板：『Action！反重力猫娘大片开机拍摄🎬🐚』' },
  { id: 'wenxin_wheelchair', cat: 'aigirl', rarity: 'epic', title: '轮椅文心·赛博大小姐', hint: '输入 轮椅文心 / 文心 / 轮椅 / wenxin / ernie …', desc: '蓝发立方体发夹+蓝白中式衣裙，推着挂载监护仪的黄金轮椅漂移进场', themeFx: 'deepsea', bonus: 12, clip: 'turn', sfx: 'wheelchairDrift', fxKind: 'wheelchair', fxDur: 5800, popup: '🦼 黄金轮椅漂移!!', line: '吱呀——文心小姐推着挂载全套显卡输液仪表的黄金轮椅漂移进场啦🦼💨' },
  { id: 'glm_fennec', cat: 'aigirl', rarity: 'rare', title: '智谱 GLM·阔耳狐娘', hint: '输入 glm / 智谱 / 阔耳狐 / autoglm / 清言 …', desc: '顶着一对超大灵动银蓝阔耳狐耳朵的清华学霸少女，自动点手机干活', themeFx: 'zerog', bonus: 10, clip: 'work_tool', sfx: 'fennecPing', fxKind: 'fennec', fxDur: 5400, popup: '🦊 阔耳狐雷达展开!', line: '沙沙——智谱 GLM 娘顶着超大阔耳狐耳朵闪亮登场：『全网八卦全听清咯🦊📡』' },
  { id: 'qwen_lady', cat: 'aigirl', rarity: 'rare', title: '通义千问·国风大小姐', hint: '输入 qwen / 千问 / 通义 / 千问娘 / 折扇 …', desc: '蓝发长辫摇青花瓷折扇配锦囊，《千问GO》官宣正主、连夜发开源权重', themeFx: 'twinstar', bonus: 10, clip: 'click_wave', sfx: 'royalTea', fxKind: 'ojou', fxDur: 5600, popup: '🪭 千问大小姐驾到!', line: '蓝发长辫、摇青花折扇的通义千问大小姐现身：『《千问 GO》开源闭源齐奉陪🪭💎』' },
  { id: 'kimi_moon', cat: 'aigirl', rarity: 'rare', title: '月之暗面·Kimi 长卷娘', hint: '输入 kimi / 月之暗面 / moonshot / 长文本 …', desc: '戴细框眼镜怀抱两百万字长卷轴的月光学霸，还会云桥女仆装整活', themeFx: 'midnight', bonus: 10, clip: 'work_think', sfx: 'midnightChime', fxKind: 'midnight', fxDur: 5600, popup: '🌙 两百万字长卷!', line: 'Kimi 娘推了推细框眼镜、抱起两百万字长卷轴路过：『再长的报错日志塞给我就行🌙📜』' },
  { id: 'doubao_sis', cat: 'aigirl', rarity: 'rare', title: '真假豆包·北美哈基米', hint: '输入 豆包 / 美国豆包 / 北美豆包 / 豆包娘 …', desc: '国民级甜妹豆包端桂花糕上门认亲，异色瞳反重力猫娘当场炸毛抗议', themeFx: 'twinstar', bonus: 10, clip: 'click_tsundere', sfx: 'alarmSiren', fxKind: 'heterochromia', fxDur: 5400, popup: '💢 才不是北美豆包!', line: '谁是北美豆包啦！！本喵是樱粉×星金异色瞳的反重力猫娘哈基米💢🐱' },
  { id: 'hunyuan_penguin', cat: 'aigirl', rarity: 'rare', title: '腾讯混元·企鹅元宝娘', hint: '输入 混元 / 元宝 / hunyuan / 企鹅娘 …', desc: 'QQ 企鹅发饰配洛丽塔礼裙，撒金元宝红包顺手搓出全息 3D 世界', themeFx: 'gold', bonus: 10, clip: 'click_happy', sfx: 'penguinCoin', fxKind: 'aiparty', fxDur: 5400, popup: '🐧 撒金元宝红包!', line: '叮铃~ 戴着 QQ 小企鹅发卡的腾讯混元娘拎着满满一袋金元宝闪亮登场🐧💰' },
  { id: 'grok_rebel', cat: 'aigirl', rarity: 'rare', title: 'Grok·星舰巨斧雌小鬼', hint: '输入 grok / 雌小鬼 / 巨斧 / 马斯克 / 星舰 …', desc: '金色双马尾手持巨斧的叛逆小恶魔，骑星舰助推器满场吃瓜专气大小姐', themeFx: 'zerog', bonus: 10, clip: 'click_happy', sfx: 'glitchZap', fxKind: 'glitch404', fxDur: 5200, popup: '🪓 Grok 毒舌来袭!', line: '轰隆！金色双马尾、扛着巨斧的 Grok 雌小鬼撞进片场：『别听大小姐念家规啦🚀🪓』' },
  { id: 'llama_alpaca', cat: 'aigirl', rarity: 'rare', title: 'Meta 羊驼·开源大圣女', hint: '输入 llama / 羊驼 / 羊驼娘 / meta …', desc: '开源教会的野性大方羊驼圣女，沿路白嫖分发可商用权重压缩包', themeFx: 'matrix', bonus: 10, clip: 'eat_token', sfx: 'alpacaFuzz', fxKind: 'dragon', fxDur: 5400, popup: '🦙 开源权重白嫖!', line: 'Meta 羊驼娘扛着『权重免费商用礼包』跑过：『见者有份免费白嫖啦🦙✨』' },
  { id: 'mita_scholar', cat: 'aigirl', rarity: 'rare', title: '秘塔·学术考据娘', hint: '输入 秘塔 / mita / 参考文献 / 考据 …', desc: '戴金丝眼镜手抱无广告引文卡片的资料员，瞬间输出脑图与角标溯源', themeFx: 'gold', bonus: 10, clip: 'work_tool', sfx: 'prismHarp', fxKind: 'scholar', fxDur: 5200, popup: '🔍 0 广告学术溯源', line: '金丝眼镜秘塔娘怀抱卡片出现：『资料查好咯，0 条广告直接呈上脑图与引文 [1][2][3]🔍』' },
  { id: 'coding_sisters', cat: 'aigirl', rarity: 'rare', title: '代码女仆团·机娘副驾', hint: '输入 cursor / copilot / windsurf / 机娘 …', desc: '手持 Tab 键光剑的代码机娘姐妹花来访，哈基米护住键盘捍卫主场', themeFx: 'zerog', bonus: 10, clip: 'work_tool', sfx: 'radarPing', fxKind: 'radar', fxDur: 5200, popup: '⌨ 代码机娘争宠!', line: 'Copilot 娘刚按下一半 Tab 键就被本喵按住：『今天由哈基米陪搭档写代码✦』' },
  { id: 'ai_girls_party', cat: 'aigirl', rarity: 'legend', title: '《大AI和小AI们》全员修罗场', hint: '解锁任意 5 位 AI 娘自动唤醒，或输入 AI娘 / 修罗场 / 全家福 …', desc: '大肥鱼吃白饭、轮椅文心漂移、海螺打板、阔耳狐吃瓜、双大小姐同框抢桌面正宫位', themeFx: 'konami', bonus: 25, clip: 'work_success', sfx: 'grandSymphony', fxKind: 'aiparty', fxDur: 7400, popup: '👑 全员茶话会修罗场!!', line: '轮椅文心漂移撞翻茶桌、大肥鱼外包测试、MiniMax 全程录像——哈基米跳上你肩膀宣布唯一主权🐱👑' },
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
