/**
 * Universe 5: Fourth-Wall Pet Choreographer, 90px Shy Mouse Dodge & 24 Silent Comic Bubbles.
 * STRICT INVARIANT:
 *   - voiceEnabled === false (NEVER speaks aloud / zero TTS, zero conflict with video wallpapers)
 *   - micEnabled === false   (NEVER accesses microphone / zero STT)
 */

const SHY_DODGE_RADIUS_PX = 90;

const COMIC_BUBBLE_LINES = [
  // 1. test_pass (4 lines)
  { id: "tp-1", category: "test_pass", title: "🎉 全绿战报", line: "报告主人，测试全绿通过啦喵！随时可以发版~", expression: "proud" },
  { id: "tp-2", category: "test_pass", title: "✨ 零报错达成", line: "哼哼，本喵监工的代码果然一个红叉都没有喵！", expression: "proud" },
  { id: "tp-3", category: "test_pass", title: "🍀 绿光护体", line: "测试全部 PASS！奖励自己伸个懒腰喵~", expression: "proud" },
  { id: "tp-4", category: "test_pass", title: "🚀 稳如泰山", line: "断言百分百命中，这波手艺堪称教科书级喵！", expression: "proud" },

  // 2. turn_done (4 lines)
  { id: "td-1", category: "turn_done", title: "🐾 任务搞定", line: "后台长任务刚刚跑完啦，快切回来检阅成果喵！", expression: "proud" },
  { id: "td-2", category: "turn_done", title: "✦ 思考收工", line: "本轮推理顺利收尾，星尘已经帮你收进口袋啰喵~", expression: "proud" },
  { id: "td-3", category: "turn_done", title: "💎 交付就绪", line: "代码都替你码整齐啦，主人来看看合不合心意喵？", expression: "proud" },
  { id: "td-4", category: "turn_done", title: "🌟 使命必达", line: "叮咚（静音版）！刚交代的活儿已经漂亮收官喵！", expression: "proud" },

  // 3. error_slap (4 lines)
  { id: "es-1", category: "error_slap", title: "🐾 喵拳出击", line: "啪！抓到一只乱蹦的报错弹窗，一爪子拍扁它喵！", expression: "crying" },
  { id: "es-2", category: "error_slap", title: "🧯 紧急护驾", line: "呜哇有红字异常！别慌，本喵陪你一起揪出根因喵！", expression: "crying" },
  { id: "es-3", category: "error_slap", title: "⚡ 退散吧 Bug", line: "吃我一记无影猫猫拳！坏报错统统退散喵！", expression: "crying" },
  { id: "es-4", category: "error_slap", title: "🛡️ 护盾展开", line: "小翻车不怕不怕，看看堆栈第一行肯定能秒修喵~", expression: "crying" },

  // 4. ball_toss (4 lines)
  { id: "bt-1", category: "ball_toss", title: "🧶 双宠传球", line: "嘿咻！把刚改好的代码毛线球抛给隔壁哈基米接力喵~", expression: "proud" },
  { id: "bt-2", category: "ball_toss", title: "✨ 默契配合", line: "看招！发光文件球划出完美抛物线，接稳啦喵！", expression: "proud" },
  { id: "bt-3", category: "ball_toss", title: "🐾 桌面运动会", line: "左一只星语、右一只哈基米，传球效率翻倍喵！", expression: "proud" },
  { id: "bt-4", category: "ball_toss", title: "💫 星尘接力", line: "嗖——这颗热乎乎的补丁球就交给你保管啦喵！", expression: "proud" },

  // 5. compact_done (4 lines)
  { id: "cd-1", category: "compact_done", title: "🌀 奇点瘦身", line: "哇哦！冗长上下文被黑洞吸走，脑子瞬间清爽百倍喵！", expression: "proud" },
  { id: "cd-2", category: "compact_done", title: "⚗️ 记忆提纯", line: "高保真压缩完成！重点全留着，包袱全甩掉啦喵~", expression: "proud" },
  { id: "cd-3", category: "compact_done", title: "💎 满血复活", line: "Token 水位大跳水！又能痛痛快快再战三百回合喵！", expression: "proud" },
  { id: "cd-4", category: "compact_done", title: "✨ 省流大师", line: "精炼度满分！这波压缩直接省出一大管额度喵！", expression: "proud" },

  // 6. composer_peek (4 lines)
  { id: "cp-1", category: "composer_peek", title: "👀 扒窗偷看", line: "扒在输入框边边悄悄看主人敲神仙提示词喵~", expression: "" },
  { id: "cp-2", category: "composer_peek", title: "🐾 乖巧让路", line: "呀！鼠标靠过来啦，本喵乖乖往旁边躲半步绝不挡路喵~", expression: "" },
  { id: "cp-3", category: "composer_peek", title: "🧗 滚动条跑酷", line: "顺着滚动条滑梯咻——地滑下来巡视代码喵！", expression: "proud" },
  { id: "cp-4", category: "composer_peek", title: "🌙 静默陪伴", line: "只弹小字条绝不出声吵你听歌看视频，贴心吧喵？", expression: "proud" },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function computeShyDodgePosition(petBox, cursorPt, workArea, radius = SHY_DODGE_RADIUS_PX) {
  if (!petBox || !cursorPt || !workArea) {
    return { dodging: false, x: petBox?.x || 0, y: petBox?.y || 0 };
  }
  const w = petBox.width || 200;
  const h = petBox.height || 220;
  const cx = petBox.x + w * 0.5;
  const cy = petBox.y + h * 0.5;
  const dx = cx - cursorPt.x;
  const dy = cy - cursorPt.y;
  const dist = Math.hypot(dx, dy);

  if (dist > radius) {
    return { dodging: false, x: petBox.x, y: petBox.y };
  }

  // Retreat away from cursor to safe distance (radius + 54px)
  const safeDist = radius + 54;
  let ux = dist > 0.001 ? dx / dist : -1;
  let uy = dist > 0.001 ? dy / dist : -0.2;
  let targetCx = cursorPt.x + ux * safeDist;
  let targetCy = cursorPt.y + uy * safeDist;

  let nx = clamp(Math.round(targetCx - w * 0.5), workArea.x, workArea.x + workArea.width - w);
  let ny = clamp(Math.round(targetCy - h * 0.5), workArea.y, workArea.y + workArea.height - h);

  // If clamping against a screen border prevented sufficient retreat, flip/slide tangentially
  const postDist = Math.hypot(nx + w * 0.5 - cursorPt.x, ny + h * 0.5 - cursorPt.y);
  if (postDist <= radius) {
    const altCx = cursorPt.x - ux * safeDist;
    const altCy = cursorPt.y - uy * safeDist;
    nx = clamp(Math.round(altCx - w * 0.5), workArea.x, workArea.x + workArea.width - w);
    ny = clamp(Math.round(altCy - h * 0.5), workArea.y, workArea.y + workArea.height - h);
  }

  return { dodging: true, x: nx, y: ny };
}

function sampleBallArc(startPt, endPt, tNorm) {
  const t = clamp(Number(tNorm || 0), 0, 1);
  const sx = Number(startPt?.x || 0);
  const sy = Number(startPt?.y || 0);
  const ex = Number(endPt?.x || 0);
  const ey = Number(endPt?.y || 0);
  const spanX = Math.abs(ex - sx);
  const arcHeight = Math.min(280, Math.max(150, spanX * 0.22));

  const x = sx + (ex - sx) * t;
  const linearY = sy + (ey - sy) * t;
  const y = linearY - 4 * arcHeight * t * (1 - t);
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
  };
}

class PetChoreographer {
  constructor() {
    this._lastPickedByCat = new Map();
    this.hostAnchors = null;
  }

  get voiceEnabled() {
    return false;
  }

  get micEnabled() {
    return false;
  }

  updateHostAnchors(anchors = {}) {
    this.hostAnchors = {
      composerRect: anchors.composerRect || null,
      scrollPct: typeof anchors.scrollPct === "number" ? clamp(anchors.scrollPct, 0, 1) : 0,
      innerW: Number(anchors.innerW || 1280),
      innerH: Number(anchors.innerH || 800),
      updatedAt: Date.now(),
    };
  }

  pickBubble(category = "turn_done", rng = Math.random) {
    const pool = COMIC_BUBBLE_LINES.filter((b) => b.category === category);
    const candidates = pool.length ? pool : COMIC_BUBBLE_LINES;
    const lastId = this._lastPickedByCat.get(category);
    const filtered = candidates.length > 1 ? candidates.filter((b) => b.id !== lastId) : candidates;
    const chosen = filtered[Math.floor(clamp(Number(rng()), 0, 0.999999) * filtered.length)] || candidates[0];
    this._lastPickedByCat.set(category, chosen.id);
    return { ...chosen };
  }
}

module.exports = {
  SHY_DODGE_RADIUS_PX,
  COMIC_BUBBLE_LINES,
  computeShyDodgePosition,
  sampleBallArc,
  PetChoreographer,
};
