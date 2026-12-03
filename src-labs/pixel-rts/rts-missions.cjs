/**
 * Universe 1: Cyber Pixel Office / RTS Tactical Directives.
 * Generates safe, directory-scoped engineering directives inserted into Antigravity's
 * composer input box for explicit user review & Enter confirmation (never auto-submitted).
 */

const RTS_MISSIONS = [
  {
    id: "refactor",
    icon: "🔧",
    label: "模块化精修重构",
    desc: "梳理职责边界、消除重复逻辑并保持对外接口 100% 兼容",
    template: "请针对目录 `{district}` 执行一次干净的模块化精修：梳理过长函数与重复逻辑，保持所有对外导出签名与现有行为完全兼容，修改后运行相关单元测试确认零回归。",
  },
  {
    id: "unit-test",
    icon: "🧪",
    label: "补充高覆盖单测",
    desc: "针对核心分支、异常输入与边界条件补齐自动化测试",
    template: "请深入检查目录 `{district}` 下的核心模块，识别尚未覆盖的边界条件、异常回退与并发/状态机分支，编写可独立运行的单元测试并验证全部通过。",
  },
  {
    id: "security-audit",
    icon: "🛡️",
    label: "安全与漏洞巡检",
    desc: "排查路径穿越、注入风险、权限越界与未校验外部输入",
    template: "请对目录 `{district}` 开展对抗式安全巡检：重点排查路径穿越 (`..`)、命令/脚本注入、未设上限的内存缓冲或跨源鉴权遗漏，列出精确到 `file:line` 的发现与加固建议。",
  },
  {
    id: "perf-hunt",
    icon: "⚡",
    label: "性能与泄漏猎杀",
    desc: "定位高频轮询、同步阻塞 I/O、定时器未清理与重排卡顿",
    template: "请排查目录 `{district}` 中的性能瓶颈与资源泄漏隐患（如高频热路径分配、同步大文件读取、未释放的定时器/监听器或强制同步布局），给出可量化的优化方案。",
  },
];

function sanitizeDistrictId(raw) {
  const s = String(raw || "").trim().replace(/\\/g, "/");
  if (!s) return null;
  if (s === "(root)") return "./ (项目根目录)";
  if (s.includes("..") || s.startsWith("/") || /^[a-zA-Z]:/.test(s) || /[\r\n<>|"`]/.test(s)) {
    return null;
  }
  return s.slice(0, 120);
}

function buildRtsTacticalPrompt(options = {}) {
  const cleanDistrict = sanitizeDistrictId(options.districtId);
  if (!cleanDistrict) {
    return { ok: false, error: "无效的目标建筑目录" };
  }
  const mission = RTS_MISSIONS.find((m) => m.id === options.missionId) || RTS_MISSIONS[0];
  const squad = Array.isArray(options.squad)
    ? options.squad.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 8)
    : [];
  const squadHeader = squad.length
    ? `【🪐 星际指挥部 · 特遣编队：${squad.join("、")} → 目标防区：\`${cleanDistrict}\`】`
    : `【🪐 星际指挥部 · 目标防区：\`${cleanDistrict}\`】`;

  const body = mission.template.replace(/\{district\}/g, cleanDistrict);
  const prompt = `${squadHeader}\n${mission.icon} 战术指令（${mission.label}）：\n${body}`;

  return {
    ok: true,
    autoSubmit: false,
    missionId: mission.id,
    missionLabel: mission.label,
    districtId: cleanDistrict,
    squadCount: squad.length,
    prompt,
  };
}

module.exports = {
  RTS_MISSIONS,
  sanitizeDistrictId,
  buildRtsTacticalPrompt,
};
