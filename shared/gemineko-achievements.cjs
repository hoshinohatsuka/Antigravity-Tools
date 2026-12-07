/**
 * @file Gemineko Hive 18 Achievements, Lv.1-Lv.4 Intimacy Progression & 5-Role Triview Gallery (CommonJS).
 * Stores progress locally in `<dataDir>/hive-achievements.json`.
 */

const os = require("node:os");
const path = require("node:path");
const { readJson, writeJson } = require("./storage.cjs");

const INTIMACY_MILESTONES = Object.freeze([
  { level: 1, threshold: 10, achievementId: "ach-intimacy-1", label: "Lv.1 初识蹭蹭" },
  { level: 2, threshold: 50, achievementId: "ach-intimacy-2", label: "Lv.2 咕噜常客" },
  { level: 3, threshold: 150, achievementId: "ach-intimacy-3", label: "Lv.3 核心闺蜜" },
  { level: 4, threshold: 500, achievementId: "ach-intimacy-4", label: "Lv.4 本命羁绊" },
]);

const TRIVIEW_GALLERY = Object.freeze([
  { role: "neon", name: "Neon · 炫彩哈基米", title: "双子星主唱 · 星轨黑金紫", file: "q-neon.png" },
  { role: "hydrogen", name: "Hydrogen · 星穹闪电猫", title: "极速执行 · 天穹雷青蓝", file: "q-hydrogen.png" },
  { role: "carbon", name: "Carbon · 五彩斑斓的黑", title: "深度架构 · 黑曜全息", file: "q-carbon.png" },
  { role: "claude", name: "Claude · 橘发大小姐", title: "严密推导 · 蜜橘琥珀", file: "q-claude.png" },
  { role: "gpt", name: "GPT · 白紫小龙娘", title: "通识博弈 · 霜紫龙息", file: "q-gpt.png" },
]);

const ACHIEVEMENT_CATALOG = Object.freeze([
  { id: "ach-conv-1", icon: "🌱", title: "初入星巢", desc: "累计发起第 1 次有效对话。", rewardText: "称号「星巢萌新」", target: 1, metric: "conversations" },
  { id: "ach-conv-100", icon: "💬", title: "百炼搭档", desc: "累计完成 100 次有效对话。", rewardText: "称号「百次共鸣」+ 隐藏台词 ①", target: 100, metric: "conversations" },
  { id: "ach-conv-1000", icon: "👑", title: "千星羁绊", desc: "累计完成 1,000 次有效对话。", rewardText: "星冕礼服立绘 +「千星传说」", target: 1000, metric: "conversations" },
  { id: "ach-streak-3", icon: "☀️", title: "三日约定", desc: "连续 3 天活跃使用基米窝。", rewardText: "配色「极光奶霜 Neon Cream」", target: 3, metric: "streakDays" },
  { id: "ach-streak-7", icon: "🌌", title: "七日星轨", desc: "连续 7 天活跃使用基米窝。", rewardText: "配色「星轨暮紫 Twilight」+ 隐藏台词 ②", target: 7, metric: "streakDays" },
  { id: "ach-streak-30", icon: "🌙", title: "月下常驻", desc: "连续 30 天活跃使用基米窝。", rewardText: "居家睡衣派对 + 动态壁纸「星夜猫窝」", target: 30, metric: "streakDays" },
  { id: "ach-first-swarm", icon: "🐝", title: "蜂巢初鸣", desc: "首次开启并运行 Swarm 多智能体协作。", rewardText: "称号「蜂巢指挥官」", target: 1, metric: "hasSwarm" },
  { id: "ach-first-ask", icon: "❓", title: "决断瞬间", desc: "首次触发并响应 ask_question 提问舞台。", rewardText: "配色「琥珀提问珀 Amber Stage」", target: 1, metric: "hasAskQuestion" },
  { id: "ach-all-roles", icon: "✨", title: "五星连珠", desc: "在工作区先后切换集齐全部 5 个角色。", rewardText: "动态壁纸「五星星环」+ 隐藏台词 ③", target: 5, metric: "seenRoles" },
  { id: "ach-night-owl", icon: "🦉", title: "凌晨三点猫头鹰", desc: "在 03:00–03:59 期间进行活跃编码。", rewardText: "「午夜代码守夜人」+「子夜小夜灯」", target: 1, metric: "hasNightOwl" },
  { id: "ach-intimacy-1", icon: "🐾", title: "亲密 Lv.1 · 初识蹭蹭", desc: "累计摸头亲密值达到 10。", rewardText: "称号「贴贴入门生」", target: 10, metric: "intimacyTotal" },
  { id: "ach-intimacy-2", icon: "🍓", title: "亲密 Lv.2 · 咕噜常客", desc: "累计摸头亲密值达到 50。", rewardText: "配色「草莓牛奶桃粉」", target: 50, metric: "intimacyTotal" },
  { id: "ach-intimacy-3", icon: "💗", title: "亲密 Lv.3 · 核心闺蜜", desc: "累计摸头亲密值达到 150。", rewardText: "隐藏台词 ④（交心私房话）", target: 150, metric: "intimacyTotal" },
  { id: "ach-intimacy-4", icon: "💍", title: "亲密 Lv.4 · 本命羁绊", desc: "累计摸头亲密值达到 500。", rewardText: "「猫窝首席铲屎官」+「粉金流心星海」", target: 500, metric: "intimacyTotal" },
  { id: "ach-error-10", icon: "🔥", title: "十连红温不屈者", desc: "同一对话内连续触发工具报错 10 次。", rewardText: "「Red Alert 收藏家」+ 红温警报红", target: 10, metric: "maxConsecutiveErrors" },
  { id: "ach-kw-all", icon: "🗣️", title: "暗号大玩家", desc: "累计触发集齐全部 7 组消息关键词接话。", rewardText: "「猫语八级学者」+ 赛博霓虹青", target: 7, metric: "seenKeywords" },
  { id: "ach-workflow-pro", icon: "🌿", title: "分叉与压缩大师", desc: "使用 Fork Chat / Worktree 或增强 /compact。", rewardText: "称号「时空分支领航员」", target: 1, metric: "workflowActions" },
  { id: "ach-platinum", icon: "💎", title: "全成就 · 基米殿堂", desc: "解锁上述全部 17 项核心成就。", rewardText: "反重力星主金冠 + 5 角色大合唱", target: 17, metric: "baseUnlockedCount" },
]);

const ALLOWED_ACHIEVEMENT_IDS = new Set(ACHIEVEMENT_CATALOG.map((a) => a.id));

function resolveIntimacyLevel(total = 0) {
  const n = Math.max(0, Math.round(Number(total) || 0));
  let cur = { level: 0, threshold: 0, label: "Lv.0 初次见面" };
  let next = INTIMACY_MILESTONES[0];
  for (let i = 0; i < INTIMACY_MILESTONES.length; i++) {
    if (n >= INTIMACY_MILESTONES[i].threshold) {
      cur = INTIMACY_MILESTONES[i];
      next = INTIMACY_MILESTONES[i + 1] || null;
    } else {
      next = INTIMACY_MILESTONES[i];
      break;
    }
  }
  const prevThresh = cur.threshold || 0;
  const nextThresh = next ? next.threshold : cur.threshold;
  const progressPct = next
    ? Math.max(0, Math.min(100, Math.round(((n - prevThresh) / Math.max(1, nextThresh - prevThresh)) * 100)))
    : 100;
  return {
    level: cur.level,
    label: cur.label,
    total: n,
    nextThreshold: next ? next.threshold : null,
    progressPct,
  };
}

function evaluateAchievements(stats = {}, currentUnlocked = []) {
  const unlockedSet = new Set(
    (Array.isArray(currentUnlocked) ? currentUnlocked : []).filter((id) => ALLOWED_ACHIEVEMENT_IDS.has(id))
  );
  const newlyUnlocked = [];
  const s = stats && typeof stats === "object" ? stats : {};

  for (const ach of ACHIEVEMENT_CATALOG) {
    if (ach.id === "ach-platinum" || unlockedSet.has(ach.id)) continue;
    const rawVal = s[ach.metric];
    const val = Array.isArray(rawVal) ? rawVal.length : Number(rawVal || 0);
    if (val >= ach.target) {
      unlockedSet.add(ach.id);
      newlyUnlocked.push(ach.id);
    }
  }

  const baseCount = Array.from(unlockedSet).filter((id) => id !== "ach-platinum").length;
  if (!unlockedSet.has("ach-platinum") && baseCount >= 17) {
    unlockedSet.add("ach-platinum");
    newlyUnlocked.push("ach-platinum");
  }

  return {
    nextUnlocked: Array.from(unlockedSet),
    newlyUnlocked,
  };
}

class HiveAchievementStore {
  constructor(filePath = path.join(os.homedir(), ".antigravity-tools", "hive-achievements.json")) {
    this.filePath = filePath;
    this.data = this._sanitize(readJson(filePath, {}));
  }

  _sanitize(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const stats = src.stats && typeof src.stats === "object" ? src.stats : {};
    const cleanStats = {
      conversations: Math.max(0, Math.round(Number(stats.conversations || 0))),
      streakDays: Math.max(0, Math.round(Number(stats.streakDays || 0))),
      hasSwarm: stats.hasSwarm ? 1 : 0,
      hasAskQuestion: stats.hasAskQuestion ? 1 : 0,
      seenRoles: Array.isArray(stats.seenRoles) ? Array.from(new Set(stats.seenRoles.map(String))) : [],
      hasNightOwl: stats.hasNightOwl ? 1 : 0,
      intimacyTotal: Math.max(0, Math.round(Number(stats.intimacyTotal || 0))),
      maxConsecutiveErrors: Math.max(0, Math.round(Number(stats.maxConsecutiveErrors || 0))),
      seenKeywords: Array.isArray(stats.seenKeywords) ? Array.from(new Set(stats.seenKeywords.map(String))) : [],
      workflowActions: Math.max(0, Math.round(Number(stats.workflowActions || 0))),
      headpatsByRole: stats.headpatsByRole && typeof stats.headpatsByRole === "object" ? { ...stats.headpatsByRole } : {},
    };
    const evalRes = evaluateAchievements(cleanStats, src.unlockedIds);
    return {
      schemaVersion: 1,
      stats: cleanStats,
      unlockedIds: evalRes.nextUnlocked,
      updatedAt: typeof src.updatedAt === "string" ? src.updatedAt : null,
    };
  }

  _save() {
    this.data.updatedAt = new Date().toISOString();
    writeJson(this.filePath, this.data);
  }

  recordHeadpat(role = "neon") {
    const r = ["neon", "hydrogen", "carbon", "claude", "gpt"].includes(role) ? role : "neon";
    this.data.stats.intimacyTotal += 1;
    this.data.stats.headpatsByRole[r] = (Number(this.data.stats.headpatsByRole[r]) || 0) + 1;
    if (!this.data.stats.seenRoles.includes(r)) {
      this.data.stats.seenRoles.push(r);
    }
    const evalRes = evaluateAchievements(this.data.stats, this.data.unlockedIds);
    this.data.unlockedIds = evalRes.nextUnlocked;
    this._save();
    return {
      ok: true,
      role: r,
      newlyUnlocked: evalRes.newlyUnlocked,
      snapshot: this.getSnapshot(),
    };
  }

  recordEvent(metric, value = 1) {
    if (metric === "seenRoles" || metric === "seenKeywords") {
      const token = String(value || "").trim();
      if (token && !this.data.stats[metric].includes(token)) {
        this.data.stats[metric].push(token);
      }
    } else if (metric === "hasSwarm" || metric === "hasAskQuestion" || metric === "hasNightOwl") {
      this.data.stats[metric] = 1;
    } else if (metric === "maxConsecutiveErrors") {
      this.data.stats.maxConsecutiveErrors = Math.max(this.data.stats.maxConsecutiveErrors, Number(value || 0));
    } else if (metric in this.data.stats) {
      this.data.stats[metric] += Math.max(1, Math.round(Number(value) || 1));
    }
    const evalRes = evaluateAchievements(this.data.stats, this.data.unlockedIds);
    this.data.unlockedIds = evalRes.nextUnlocked;
    this._save();
    return {
      ok: true,
      newlyUnlocked: evalRes.newlyUnlocked,
      snapshot: this.getSnapshot(),
    };
  }

  getSnapshot() {
    const unlockedSet = new Set(this.data.unlockedIds);
    const intimacy = resolveIntimacyLevel(this.data.stats.intimacyTotal);
    return {
      totalCount: ACHIEVEMENT_CATALOG.length,
      unlockedCount: this.data.unlockedIds.length,
      unlockedIds: [...this.data.unlockedIds],
      intimacy,
      stats: { ...this.data.stats, seenRoles: [...this.data.stats.seenRoles], seenKeywords: [...this.data.stats.seenKeywords] },
      triviews: TRIVIEW_GALLERY.map((item) => ({ ...item, pats: Number(this.data.stats.headpatsByRole?.[item.role] || 0) })),
      achievements: ACHIEVEMENT_CATALOG.map((a) => ({ ...a, unlocked: unlockedSet.has(a.id) })),
    };
  }
}

module.exports = {
  INTIMACY_MILESTONES,
  TRIVIEW_GALLERY,
  ACHIEVEMENT_CATALOG,
  ALLOWED_ACHIEVEMENT_IDS,
  resolveIntimacyLevel,
  evaluateAchievements,
  HiveAchievementStore,
};
