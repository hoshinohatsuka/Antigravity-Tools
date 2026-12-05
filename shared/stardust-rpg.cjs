/**
 * Universe 7: Vibe Coding Stardust Ledger & 3-in-1 Gacha RPG Engine.
 * Zero cloud telemetry, persisted atomically to ~/.antigravity-tools/stardust-rpg.json.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { readJson, writeJson } = require("./storage.cjs");

const GACHA_COST = 100;
const DUPLICATE_REFUND = 40;
const WELCOME_STARDUST = 200;
const DAILY_FORTUNE_REWARD = 20;

const FORTUNE_POOL = [
  { id: "fortune-ssr-green", rank: "大吉 ✦", headline: "一次全绿，零警告通关", advice: "今天适合一鼓作气攻克核心重构，星语会在输入框上沿替你盯着边界条件。", luckyTag: "一次性全绿" },
  { id: "fortune-ssr-cache", rank: "大吉 ✦", headline: "灵感如泉涌，缓存全命中", advice: "先列清 3 个关键约束再让 AI 出手，事半功倍，省 Token 又稳妥。", luckyTag: "高缓存流" },
  { id: "fortune-sr-calm", rank: "上吉 🌸", headline: "风和日丽，优雅解耦", advice: "给大文件做个轻量化拆分，顺便让双宠陪你喝口温水休息五分钟。", luckyTag: "清晰架构" },
  { id: "fortune-sr-bugfree", rank: "上吉 🌸", headline: "Bug 绕道走，单测笑哈哈", advice: "写完实现先补两条回归断言，未来三个月的自己都会感谢今天的谨慎。", luckyTag: "稳如磐石" },
  { id: "fortune-sr-spark", rank: "上吉 ✨", headline: "灵光乍现，审美满分", advice: "今天适合微调界面交互和微动效，哪怕 4px 的圆角优化也很治愈。", luckyTag: "美学加成" },
  { id: "fortune-sr-flow", rank: "上吉 🌙", headline: "沉浸心流，效率翻倍", advice: "打开「伴随模式」让双宠静静伴飞，关掉多余通知，一口气完成当前里程碑。", luckyTag: "心流时刻" },
  { id: "fortune-r-steady", rank: "中吉 🍀", headline: "稳步推进，积少成多", advice: "别急着一次性吞下整个史诗需求，拆成三个清晰小步骤更安全。", luckyTag: "三步拆解" },
  { id: "fortune-r-review", rank: "中吉 🐾", headline: "细心体检，防患未然", advice: "用「星光代码体检」扫一遍刚才的改动，往往能顺手抓到一个空指针隐患。", luckyTag: "代码体检" },
  { id: "fortune-r-clean", rank: "中吉 🍃", headline: "神清气爽，删繁就简", advice: "删掉十行冗余代码的快乐，有时候比新增一百行代码更舒畅喵~", luckyTag: "减法美学" },
  { id: "fortune-r-naming", rank: "中吉 💡", headline: "命名传神，一望而知", advice: "若觉得某个函数名字很难起，多半说明它承担了两件事，拆开就好了。", luckyTag: "精准命名" },
  { id: "fortune-r-git", rank: "小吉 📦", headline: "勤快提交，心里不慌", advice: "每个小功能跑通测试后就本地 commit 一次，安全感拉满！", luckyTag: "小步快跑" },
  { id: "fortune-r-compact", rank: "小吉 ⚗️", headline: "适时压缩，轻装上阵", advice: "上下文快超过 70% 时记得点复制 /compact 指令，保持模型头脑清醒。", luckyTag: "轻盈上下文" },
  { id: "fortune-r-tea", rank: "小吉 ☕", headline: "摸鱼有理，灵感回血", advice: "如果卡在某个诡异报错超过十分钟，起来伸个懒腰再回来，答案就在眼前。", luckyTag: "换个角度" },
  { id: "fortune-r-type", rank: "小吉 🛡️", headline: "类型对齐，天下太平", advice: "多看一眼前后端或 IPC 契约字段名，90% 的联调问题都能在起手式消灭。", luckyTag: "契约一致" },
  { id: "fortune-r-darklight", rank: "小吉 🌤️", headline: "深浅兼顾，昼夜皆美", advice: "试着切换一下主控台的「晨光晴空 / 星月夜语」双模皮肤，换个心情写代码。", luckyTag: "双模切换" },
  { id: "fortune-r-neko", rank: "小吉 🐱", headline: "猫娘护航，元气满满", advice: "今天摸一摸星语的耳朵会有彩蛋哦，双子星随时陪你一起创造美好作品！", luckyTag: "星语祝福" },
];

function localDateStr(ts) {
  const d = new Date(Number(ts) || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function sanitizeFortune(input) {
  if (!input || typeof input !== "object") return null;
  const id = typeof input.id === "string" ? input.id.slice(0, 60) : "";
  const matched = FORTUNE_POOL.find((f) => f.id === id);
  if (matched) {
    return { ...matched, date: typeof input.date === "string" ? input.date : "" };
  }
  if (typeof input.headline === "string" && input.headline.trim()) {
    return {
      id: id || "fortune-custom",
      rank: typeof input.rank === "string" ? input.rank.slice(0, 20) : "吉 ✦",
      headline: input.headline.slice(0, 80),
      advice: typeof input.advice === "string" ? input.advice.slice(0, 200) : "",
      luckyTag: typeof input.luckyTag === "string" ? input.luckyTag.slice(0, 30) : "好运常伴",
      date: typeof input.date === "string" ? input.date : "",
    };
  }
  return null;
}

const GACHA_POOL = [
  // 1. Floating Pet Auras / Headwear / Companions (8 items, slot: 'aura')
  { id: "aura-pixel-crown", category: "aura", slot: "aura", rarity: "SSR", name: "星冕像素王冠", glyph: "👑", color: "#fbbf24", desc: "悬浮在桌宠头顶的 16-bit 黄金像素王冠，象征零 Bug 统治力" },
  { id: "aura-cyber-halo", category: "aura", slot: "aura", rarity: "SSR", name: "霓虹星环光轮", glyph: "💫", color: "#a855f7", desc: "双层旋转的赛博星瞳全息光环，随呼吸轻轻律动" },
  { id: "aura-ghost-sprite", category: "aura", slot: "aura", rarity: "SSR", name: "伴飞代码小幽灵", glyph: "👻", color: "#38bdf8", desc: "绕着桌宠盘旋护法的半透明发光像素小精灵" },
  { id: "aura-sakura-orbit", category: "aura", slot: "aura", rarity: "SR", name: "樱吹雪星轨", glyph: "🌸", color: "#f472b6", desc: "轻柔飘舞的粉色樱花与星尘粒子环" },
  { id: "aura-hacker-shades", category: "aura", slot: "aura", rarity: "SR", name: "黑客流光护目徽", glyph: "🕶️", color: "#34d399", desc: "自带绿码瀑布气场的酷炫极客护目徽记" },
  { id: "aura-starlight-wing", category: "aura", slot: "aura", rarity: "SR", name: "琉璃光翼徽章", glyph: "🦋", color: "#818cf8", desc: "晶莹剔透的蓝紫蝶翼浮游光效" },
  { id: "aura-coffee-steam", category: "aura", slot: "aura", rarity: "R", name: "浓缩灵感光泡", glyph: "☕", color: "#f59e0b", desc: "冒着热气的深夜美式咖啡灵感泡泡" },
  { id: "aura-clover-leaf", category: "aura", slot: "aura", rarity: "R", name: "四叶草全绿护符", glyph: "🍀", color: "#4ade80", desc: "祈祷 npm test 一次全绿的幸运四叶草" },

  // 2. Miniature Desk Furniture (8 items, slot: 'furniture')
  { id: "furn-launch-rocket", category: "furniture", slot: "furniture", rarity: "SSR", name: "发版待命小火箭", glyph: "🚀", color: "#f43f5e", desc: "随时准备点火冲向 Release 的微缩星际火箭" },
  { id: "furn-arcade-cab", category: "furniture", slot: "furniture", rarity: "SSR", name: "复古街机小机台", glyph: "🕹️", color: "#8b5cf6", desc: "屏幕闪烁着荧光像素画面的迷你街机框体" },
  { id: "furn-espresso-bar", category: "furniture", slot: "furniture", rarity: "SR", name: "蒸汽手冲咖啡站", glyph: "🫖", color: "#d97706", desc: "咕嘟咕嘟萃取代谢星尘的迷你铜制咖啡站" },
  { id: "furn-cat-tree", category: "furniture", slot: "furniture", rarity: "SR", name: "星云绒球猫爬架", glyph: "🐾", color: "#ec4899", desc: "挂着小星星吊球的软萌紫色猫抓柱" },
  { id: "furn-holo-bonsai", category: "furniture", slot: "furniture", rarity: "SR", name: "全息赛博迎客松", glyph: "🪴", color: "#10b981", desc: "叶片泛着青色流光的数字微缩盆景" },
  { id: "furn-server-rack", category: "furniture", slot: "furniture", rarity: "R", name: "迷你闪烁刀片柜", glyph: "🖥️", color: "#0ea5e9", desc: "指示灯一闪一闪的本机回环微型服务器" },
  { id: "furn-yarn-basket", category: "furniture", slot: "furniture", rarity: "R", name: "彩虹毛线球竹篮", glyph: "🧶", color: "#f97316", desc: "装满彩色代码毛线球的小巧收纳篮" },
  { id: "furn-rubber-duck", category: "furniture", slot: "furniture", rarity: "R", name: "首席调试小黄鸭", glyph: "🦆", color: "#eab308", desc: "专治疑难杂症的黄金橡皮鸭工程师" },

  // 3. Balatro Rare Card Foils & Programmer Titles (8 items, slot: 'foil' or 'badge')
  { id: "foil-negative", category: "foil_badge", slot: "foil", foilStyle: "negative", rarity: "SSR", name: "暗物质负片闪膜 (Negative)", glyph: "🌌", color: "#e879f9", desc: "小丑牌传奇负片黑金反转流光贴膜，手牌气场拉满" },
  { id: "foil-polychrome", category: "foil_badge", slot: "foil", foilStyle: "polychrome", rarity: "SSR", name: "棱镜幻彩全息膜 (Polychrome)", glyph: "🌈", color: "#38bdf8", desc: "七彩光谱随鼠标倾角折射流淌的顶级全息闪膜" },
  { id: "foil-gold", category: "foil_badge", slot: "foil", foilStyle: "gold", rarity: "SR", name: "皇家鎏金浮雕膜 (Gold)", glyph: "✨", color: "#facc15", desc: "璀璨耀眼的香槟纯金金属拉丝闪卡贴膜" },
  { id: "foil-holo", category: "foil_badge", slot: "foil", foilStyle: "holo", rarity: "R", name: "星钻镭射闪膜 (Holo)", glyph: "💎", color: "#818cf8", desc: "清爽透亮的冰蓝紫激光干涉闪膜" },
  { id: "badge-token-tamer", category: "foil_badge", slot: "badge", rarity: "SSR", name: "百万 Token 驯兽师", glyph: "🏆", color: "#fbbf24", desc: "在 1M 上下文洪流中谈笑风生的至高舰长勋章" },
  { id: "badge-night-watch", category: "foil_badge", slot: "badge", rarity: "SR", name: "凌晨一点的守夜人", glyph: "🌙", color: "#a78bfa", desc: "致敬每一个灵感爆棚不愿入睡的 Vibe 极客之夜" },
  { id: "badge-zero-bug", category: "foil_badge", slot: "badge", rarity: "SR", name: "一次全绿战神", glyph: "🛡️", color: "#34d399", desc: "改完十个模块跑单测零报错通过的传说级勋章" },
  { id: "badge-compact-alchemist", category: "foil_badge", slot: "badge", rarity: "R", name: "奇点压缩炼金师", glyph: "⚗️", color: "#60a5fa", desc: "把冗长历史提炼为纯粹高保真结晶的炼金术士" },
];

const POOL_BY_ID = new Map(GACHA_POOL.map((item) => [item.id, item]));
const VALID_SLOTS = new Set(["aura", "furniture", "foil", "badge"]);

const REWARD_TABLE = {
  "turn-complete": { base: 15, cooldownMs: 1500, label: "完成对话推理步骤" },
  compact: { base: 60, cooldownMs: 8000, label: "发动高保真上下文压缩" },
  "combo-50": { base: 20, cooldownMs: 15000, label: "达成 50 连击心流风暴" },
  "prompt-fusion": { base: 15, cooldownMs: 5000, label: "发动小丑牌法术炼金合体" },
};

class StardustRpgManager {
  constructor(filePath = path.join(os.homedir(), ".antigravity-tools", "stardust-rpg.json"), options = {}) {
    this.filePath = filePath;
    this.now = typeof options.now === "function" ? options.now : () => Date.now();
    this._cooldowns = new Map();
    this.state = this._load();
  }

  _load() {
    if (!fs.existsSync(this.filePath)) {
      const fresh = {
        schemaVersion: 1,
        balance: WELCOME_STARDUST,
        totalEarned: WELCOME_STARDUST,
        totalPulls: 0,
        pityCount: 0,
        unlockedIds: [],
        equipped: { aura: null, furniture: null, foil: null, badge: null },
        lastFortuneDate: "",
        lastFortune: null,
        recentHistory: [{ ts: this.now(), delta: WELCOME_STARDUST, reason: "初次开启次元实验室见面礼" }],
      };
      writeJson(this.filePath, fresh);
      return fresh;
    }
    const raw = readJson(this.filePath, {}) || {};
    const unlockedIds = Array.isArray(raw.unlockedIds)
      ? [...new Set(raw.unlockedIds.filter((id) => typeof id === "string" && POOL_BY_ID.has(id)))]
      : [];
    const unlockedSet = new Set(unlockedIds);
    const rawEq = raw.equipped && typeof raw.equipped === "object" ? raw.equipped : {};
    const equipped = { aura: null, furniture: null, foil: null, badge: null };
    for (const slot of VALID_SLOTS) {
      const id = rawEq[slot];
      const item = typeof id === "string" ? POOL_BY_ID.get(id) : null;
      if (item && item.slot === slot && unlockedSet.has(id)) {
        equipped[slot] = id;
      }
    }
    const lastFortuneDate = typeof raw.lastFortuneDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastFortuneDate)
      ? raw.lastFortuneDate
      : "";
    return {
      schemaVersion: 1,
      balance: Math.max(0, Math.min(999999, Math.floor(Number(raw.balance ?? WELCOME_STARDUST)) || 0)),
      totalEarned: Math.max(0, Math.min(9999999, Math.floor(Number(raw.totalEarned ?? WELCOME_STARDUST)) || 0)),
      totalPulls: Math.max(0, Math.floor(Number(raw.totalPulls || 0)) || 0),
      pityCount: Math.max(0, Math.min(9, Math.floor(Number(raw.pityCount || 0)) || 0)),
      unlockedIds,
      equipped,
      lastFortuneDate,
      lastFortune: sanitizeFortune(raw.lastFortune),
      recentHistory: Array.isArray(raw.recentHistory) ? raw.recentHistory.slice(0, 20) : [],
    };
  }

  _save() {
    writeJson(this.filePath, this.state);
  }

  _recordHistory(delta, reason) {
    this.state.recentHistory.unshift({ ts: this.now(), delta, reason });
    if (this.state.recentHistory.length > 20) this.state.recentHistory.length = 20;
  }

  award(eventType, meta = {}) {
    const rule = REWARD_TABLE[eventType];
    if (!rule) return { ok: false, gained: 0, balance: this.state.balance };
    const now = this.now();
    const lastAt = this._cooldowns.get(eventType);
    if (lastAt !== undefined && now - lastAt < rule.cooldownMs) {
      return { ok: false, gained: 0, cooldown: true, balance: this.state.balance };
    }
    this._cooldowns.set(eventType, now);

    let gained = rule.base;
    let label = rule.label;
    if (eventType === "turn-complete" && typeof meta.cacheHitPercent === "number" && meta.cacheHitPercent >= 80) {
      gained += 25;
      label += ` + 高缓存省流大师 (${Math.round(meta.cacheHitPercent)}%)`;
    }
    this.state.balance = Math.min(999999, this.state.balance + gained);
    this.state.totalEarned = Math.min(9999999, this.state.totalEarned + gained);
    this._recordHistory(gained, label);
    this._save();
    return { ok: true, gained, reason: label, balance: this.state.balance };
  }

  grantBonus(amount, reason = "星尘补给") {
    const add = Math.max(0, Math.min(100000, Math.floor(Number(amount || 0))));
    if (!add) return this.getSnapshot();
    this.state.balance = Math.min(999999, this.state.balance + add);
    this.state.totalEarned = Math.min(9999999, this.state.totalEarned + add);
    this._recordHistory(add, String(reason).slice(0, 60));
    this._save();
    return this.getSnapshot();
  }

  rollGacha(options = {}) {
    const rng = typeof options.rng === "function" ? options.rng : Math.random;
    if (this.state.balance < GACHA_COST) {
      return {
        ok: false,
        error: `星尘不足（需要 ${GACHA_COST} ✦，当前 ${this.state.balance} ✦）`,
        snapshot: this.getSnapshot(),
      };
    }

    this.state.balance -= GACHA_COST;
    this.state.totalPulls += 1;

    let targetRarity = "R";
    const r = Math.max(0, Math.min(0.999999, Number(rng())));
    if (this.state.pityCount >= 9) {
      // 10th pull guaranteed SR or SSR!
      targetRarity = r < 0.28 ? "SSR" : "SR";
    } else if (r < 0.14) {
      targetRarity = "SSR";
    } else if (r < 0.44) {
      targetRarity = "SR";
    }

    if (targetRarity === "SR" || targetRarity === "SSR") {
      this.state.pityCount = 0;
    } else {
      this.state.pityCount += 1;
    }

    const tierPool = GACHA_POOL.filter((item) => item.rarity === targetRarity);
    // Slightly favor unowned items within the rolled rarity tier so collection feels rewarding
    const unownedInTier = tierPool.filter((item) => !this.state.unlockedIds.includes(item.id));
    const pickSource = unownedInTier.length > 0 && rng() < 0.75 ? unownedInTier : tierPool;
    const picked = pickSource[Math.floor(Math.max(0, Math.min(0.999999, Number(rng()))) * pickSource.length)] || tierPool[0];

    const isDuplicate = this.state.unlockedIds.includes(picked.id);
    let refunded = 0;
    if (isDuplicate) {
      refunded = DUPLICATE_REFUND;
      this.state.balance += refunded;
      this._recordHistory(-GACHA_COST + refunded, `扭蛋重复转化：${picked.name} (+${refunded}✦)`);
    } else {
      this.state.unlockedIds.push(picked.id);
      // Auto-equip if that slot is currently empty so user sees immediate magic!
      if (!this.state.equipped[picked.slot]) {
        this.state.equipped[picked.slot] = picked.id;
      }
      this._recordHistory(-GACHA_COST, `扭蛋解锁 [${picked.rarity}] ${picked.name}`);
    }

    this._save();
    return {
      ok: true,
      item: { ...picked },
      isDuplicate,
      refunded,
      snapshot: this.getSnapshot(),
    };
  }

  equipItem(slot, itemId) {
    if (!VALID_SLOTS.has(slot)) {
      return { ok: false, error: "无效装备槽位", snapshot: this.getSnapshot() };
    }
    if (!itemId) {
      this.state.equipped[slot] = null;
      this._save();
      return { ok: true, snapshot: this.getSnapshot() };
    }
    const item = POOL_BY_ID.get(itemId);
    if (!item || item.slot !== slot) {
      return { ok: false, error: "藏品与槽位不匹配", snapshot: this.getSnapshot() };
    }
    if (!this.state.unlockedIds.includes(itemId)) {
      return { ok: false, error: "尚未在扭蛋机解锁该藏品", snapshot: this.getSnapshot() };
    }
    this.state.equipped[slot] = itemId;
    this._save();
    return { ok: true, snapshot: this.getSnapshot() };
  }

  drawDailyFortune(options = {}) {
    const today = localDateStr(this.now());
    if (this.state.lastFortuneDate === today && this.state.lastFortune) {
      return {
        ok: true,
        alreadyClaimed: true,
        gained: 0,
        fortune: { ...this.state.lastFortune },
        balance: this.state.balance,
        snapshot: this.getSnapshot(),
      };
    }
    const rng = typeof options.rng === "function" ? options.rng : Math.random;
    const u = Math.max(0, Math.min(0.999999, Number(rng())));
    const picked = FORTUNE_POOL[Math.floor(u * FORTUNE_POOL.length)] || FORTUNE_POOL[0];
    const fortune = { ...picked, date: today };
    this.state.lastFortuneDate = today;
    this.state.lastFortune = fortune;
    this.state.balance = Math.min(999999, this.state.balance + DAILY_FORTUNE_REWARD);
    this.state.totalEarned = Math.min(9999999, this.state.totalEarned + DAILY_FORTUNE_REWARD);
    this._recordHistory(DAILY_FORTUNE_REWARD, `每日星语签文 [${picked.rank}] ${picked.headline}`);
    this._save();
    return {
      ok: true,
      alreadyClaimed: false,
      gained: DAILY_FORTUNE_REWARD,
      fortune: { ...fortune },
      balance: this.state.balance,
      snapshot: this.getSnapshot(),
    };
  }

  getSnapshot() {
    const today = localDateStr(this.now());
    const unlockedSet = new Set(this.state.unlockedIds);
    const equippedDetails = {};
    for (const slot of VALID_SLOTS) {
      const id = this.state.equipped[slot];
      equippedDetails[slot] = id && POOL_BY_ID.has(id) ? { ...POOL_BY_ID.get(id) } : null;
    }
    return {
      balance: this.state.balance,
      totalEarned: this.state.totalEarned,
      totalPulls: this.state.totalPulls,
      pityCount: this.state.pityCount,
      pityRemaining: Math.max(1, 10 - this.state.pityCount),
      gachaCost: GACHA_COST,
      dailyFortuneReward: DAILY_FORTUNE_REWARD,
      lastFortuneDate: this.state.lastFortuneDate || "",
      lastFortune: this.state.lastFortune ? { ...this.state.lastFortune } : null,
      todayFortuneClaimed: Boolean(this.state.lastFortuneDate === today && this.state.lastFortune),
      unlockedCount: this.state.unlockedIds.length,
      totalPoolCount: GACHA_POOL.length,
      unlockedIds: [...this.state.unlockedIds],
      equipped: { ...this.state.equipped },
      equippedDetails,
      recentHistory: this.state.recentHistory.map((h) => ({ ...h })),
      catalog: GACHA_POOL.map((item) => ({
        ...item,
        unlocked: unlockedSet.has(item.id),
        equipped: this.state.equipped[item.slot] === item.id,
      })),
    };
  }
}

module.exports = {
  GACHA_COST,
  DUPLICATE_REFUND,
  WELCOME_STARDUST,
  DAILY_FORTUNE_REWARD,
  GACHA_POOL,
  FORTUNE_POOL,
  StardustRpgManager,
};
