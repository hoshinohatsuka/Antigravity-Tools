/**
 * Canonical Physics Pet metadata shared across pet-service, Hub UI, and unified tray.
 */

const DEFAULT_SKINS = [
  {
    "id": "clawd",
    "name": "Clawd",
    "category": "creature",
    "actions": [],
    "clips": [
      "ghost"
    ]
  },
  {
    "id": "clawd-dsh",
    "name": "Clawd?",
    "category": "creature",
    "actions": [],
    "clips": []
  },
  {
    "id": "codex",
    "name": "Codex · 白盾",
    "category": "humanoid",
    "actions": [
      "laptop",
      "read",
      "write",
      "think",
      "stocks",
      "coin",
      "guard",
      "perch",
      "peek",
      "hop"
    ],
    "clips": []
  },
  {
    "id": "blue-whale",
    "name": "DeepSeek",
    "category": "humanoid",
    "actions": [
      "laptop",
      "read",
      "think",
      "perch",
      "peek",
      "hop"
    ],
    "clips": []
  },
  {
    "id": "mini-whale",
    "name": "DeepSeek · 求索鲸",
    "category": "creature",
    "actions": [
      "laptop",
      "dive",
      "spout",
      "stocks",
      "coin",
      "think"
    ],
    "clips": []
  },
  {
    "id": "deepseek",
    "name": "DeepSeek-chan",
    "category": "humanoid",
    "actions": [],
    "clips": []
  },
  {
    "id": "gemini",
    "name": "Gemini",
    "category": "humanoid",
    "actions": [
      "laptop",
      "read",
      "write",
      "think",
      "stocks",
      "coin",
      "perch",
      "peek",
      "hop"
    ],
    "clips": []
  },
  {
    "id": "gemini-star",
    "name": "Gemini · 四角星",
    "category": "creature",
    "actions": [
      "laptop",
      "banana",
      "alchemy",
      "scroll",
      "mcp",
      "stocks",
      "coin",
      "think"
    ],
    "clips": []
  },
  {
    "id": "miss-claude",
    "name": "miss.claude",
    "category": "humanoid",
    "actions": [
      "laptop",
      "read",
      "write",
      "think",
      "stocks",
      "coin",
      "perch",
      "peek",
      "hop"
    ],
    "clips": []
  },
  {
    "id": "knotty",
    "name": "OpenAI · 六花结",
    "category": "creature",
    "actions": [
      "laptop",
      "ponder",
      "read",
      "write",
      "guard",
      "stocks",
      "coin",
      "think"
    ],
    "clips": []
  }
];

const DEFAULT_TUNING = {
  "timeScale": 1,
  "gravity": 2600,
  "fallGravityMul": 1.35,
  "apexSpeed": 220,
  "apexGravityMul": 0.45,
  "airDrag": 0.12,
  "maxSpeed": 6500,
  "throwWindowMs": 80,
  "throwMul": 0.95,
  "maxThrowSpeed": 5200,
  "throwSpin": 0.0035,
  "angularDrag": 0.5,
  "airRighting": 7,
  "rightingDistance": 240,
  "holdPendulumLength": 80,
  "holdDamping": 3,
  "holdAccelInfluence": 1,
  "holdStretch": 0.08,
  "dizzySpin": 14,
  "bounceSpeed": 650,
  "floorRestitution": 0.38,
  "floorFriction": 0.7,
  "rollSpeed": 850,
  "rollBias": 0.55,
  "rollFriction": 1300,
  "rollEndSpeed": 170,
  "rollPopHop": 700,
  "heroSpeed": 1900,
  "splatSpeed": 3300,
  "softLandHold": 0.2,
  "heroHold": 0.75,
  "splatHold": 1.3,
  "wallClingSpeed": 1500,
  "ceilingClingSpeed": 1250,
  "wallRestitution": 0.45,
  "clingHold": 0.45,
  "climbSpeed": 110,
  "wallJumpSpeed": 950,
  "surfaceStayMin": 3,
  "surfaceStayMax": 9,
  "gripStart": 30000,
  "gripStop": 5000,
  "flingSlip": 500,
  "flingLift": 260,
  "flingBoost": 1.25,
  "flingHop": 350,
  "carryLean": 0.0006,
  "carrierWindowMs": 40,
  "stepOffChance": 0.35,
  "platformJumpChance": 0.3,
  "platformJumpMax": 450,
  "hitstopHero": 0.09,
  "hitstopSplat": 0.14,
  "hitstopCling": 0.07,
  "stretchPerSpeed": 0.00012,
  "maxStretch": 0.45,
  "squashStiffness": 520,
  "squashDamping": 15,
  "impactSquash": 0.00022,
  "maxSquash": 0.6,
  "snapSmoothing": 16,
  "walkSpeed": 70,
  "idleMin": 1.5,
  "idleMax": 5,
  "walkMin": 1.5,
  "walkMax": 4,
  "climbChance": 0.5,
  "ceilingChance": 0.4,
  "activityChance": 0.35,
  "laptopMin": 6,
  "laptopMax": 14,
  "rubFlips": 3,
  "arenaAuto": 1,
  "arenaStaySec": 12,
  "contextBloat": 1,
  "avoidInput": 1,
  "inputMargin": 24,
  "fleeSpeedMul": 2.4,
  "petScale": 6,
  "artRes": 3,
  "trail": 1,
  "trailSpeed": 1400,
  "particles": 1,
  "hitPadding": 8,
  "wheelResize": 0,
  "idleFps": 30,
  "showHitbox": 0,
  "showVelocity": 0,
  "simScreens": 0
};

const PARAM_DEFS = [
  {
    "group": "时间",
    "key": "timeScale",
    "label": "时间流速",
    "min": 0.05,
    "max": 2,
    "step": 0.05,
    "hint": "慢动作调手感用"
  },
  {
    "group": "重力与空气",
    "key": "gravity",
    "label": "重力",
    "min": 200,
    "max": 8000,
    "step": 50
  },
  {
    "group": "重力与空气",
    "key": "fallGravityMul",
    "label": "下落重力倍率",
    "min": 1,
    "max": 3,
    "step": 0.05,
    "hint": "下落比上升更快，更干脆"
  },
  {
    "group": "重力与空气",
    "key": "apexSpeed",
    "label": "顶点判定速度",
    "min": 0,
    "max": 800,
    "step": 10,
    "hint": "|vy| 低于此值视为在最高点"
  },
  {
    "group": "重力与空气",
    "key": "apexGravityMul",
    "label": "顶点重力倍率",
    "min": 0.05,
    "max": 1,
    "step": 0.05,
    "hint": "越小滞空越久"
  },
  {
    "group": "重力与空气",
    "key": "airDrag",
    "label": "空气阻力",
    "min": 0,
    "max": 3,
    "step": 0.01
  },
  {
    "group": "重力与空气",
    "key": "maxSpeed",
    "label": "最大速度",
    "min": 1000,
    "max": 15000,
    "step": 100
  },
  {
    "group": "投掷",
    "key": "throwWindowMs",
    "label": "甩出采样窗口(ms)",
    "min": 16,
    "max": 250,
    "step": 4,
    "hint": "松手前多久的鼠标轨迹用来算速度"
  },
  {
    "group": "投掷",
    "key": "throwMul",
    "label": "甩出力度倍率",
    "min": 0.2,
    "max": 3,
    "step": 0.05
  },
  {
    "group": "投掷",
    "key": "maxThrowSpeed",
    "label": "甩出速度上限",
    "min": 500,
    "max": 12000,
    "step": 100
  },
  {
    "group": "投掷",
    "key": "throwSpin",
    "label": "水平速度→自转",
    "min": 0,
    "max": 0.02,
    "step": 0.0005
  },
  {
    "group": "投掷",
    "key": "angularDrag",
    "label": "自转阻尼",
    "min": 0,
    "max": 5,
    "step": 0.05
  },
  {
    "group": "投掷",
    "key": "airRighting",
    "label": "空中摆正速度",
    "min": 0,
    "max": 30,
    "step": 0.5,
    "hint": "接近地面时自动转正"
  },
  {
    "group": "投掷",
    "key": "rightingDistance",
    "label": "摆正触发距离",
    "min": 0,
    "max": 800,
    "step": 10
  },
  {
    "group": "抓取",
    "key": "holdPendulumLength",
    "label": "钟摆长度",
    "min": 10,
    "max": 400,
    "step": 5,
    "hint": "越长摆得越慢越大"
  },
  {
    "group": "抓取",
    "key": "holdDamping",
    "label": "钟摆阻尼",
    "min": 0,
    "max": 20,
    "step": 0.1
  },
  {
    "group": "抓取",
    "key": "holdAccelInfluence",
    "label": "鼠标加速度影响",
    "min": 0,
    "max": 3,
    "step": 0.05
  },
  {
    "group": "抓取",
    "key": "holdStretch",
    "label": "被拎起拉长",
    "min": 0,
    "max": 0.4,
    "step": 0.01
  },
  {
    "group": "抓取",
    "key": "dizzySpin",
    "label": "甩晕阈值(rad/s)",
    "min": 2,
    "max": 40,
    "step": 0.5,
    "hint": "摆动角速度超过它会积累眩晕"
  },
  {
    "group": "落地",
    "key": "bounceSpeed",
    "label": "弹跳最低速度",
    "min": 0,
    "max": 3000,
    "step": 10
  },
  {
    "group": "落地",
    "key": "floorRestitution",
    "label": "地面弹性",
    "min": 0,
    "max": 0.95,
    "step": 0.01
  },
  {
    "group": "落地",
    "key": "floorFriction",
    "label": "弹跳水平保留",
    "min": 0,
    "max": 1,
    "step": 0.01
  },
  {
    "group": "落地",
    "key": "rollSpeed",
    "label": "翻滚最低水平速度",
    "min": 100,
    "max": 4000,
    "step": 10,
    "hint": "翻滚"
  },
  {
    "group": "落地",
    "key": "rollBias",
    "label": "翻滚优先度",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "hint": "|vx| ≥ 冲击速度×此值时优先翻滚"
  },
  {
    "group": "落地",
    "key": "rollFriction",
    "label": "翻滚摩擦",
    "min": 100,
    "max": 6000,
    "step": 50
  },
  {
    "group": "落地",
    "key": "rollEndSpeed",
    "label": "翻滚结束速度",
    "min": 20,
    "max": 800,
    "step": 10
  },
  {
    "group": "落地",
    "key": "rollPopHop",
    "label": "翻滚收尾弹起",
    "min": 0,
    "max": 2000,
    "step": 10
  },
  {
    "group": "落地",
    "key": "heroSpeed",
    "label": "超级英雄落地速度",
    "min": 500,
    "max": 6000,
    "step": 50
  },
  {
    "group": "落地",
    "key": "splatSpeed",
    "label": "脸着地速度",
    "min": 1000,
    "max": 10000,
    "step": 50
  },
  {
    "group": "落地",
    "key": "softLandHold",
    "label": "普通落地硬直",
    "min": 0,
    "max": 1,
    "step": 0.01
  },
  {
    "group": "落地",
    "key": "heroHold",
    "label": "英雄落地停留",
    "min": 0,
    "max": 3,
    "step": 0.05
  },
  {
    "group": "落地",
    "key": "splatHold",
    "label": "脸着地停留",
    "min": 0,
    "max": 4,
    "step": 0.05
  },
  {
    "group": "墙与天花板",
    "key": "wallClingSpeed",
    "label": "贴墙最低速度",
    "min": 100,
    "max": 6000,
    "step": 50,
    "hint": "蜘蛛侠"
  },
  {
    "group": "墙与天花板",
    "key": "ceilingClingSpeed",
    "label": "贴天花板最低速度",
    "min": 100,
    "max": 6000,
    "step": 50
  },
  {
    "group": "墙与天花板",
    "key": "wallRestitution",
    "label": "墙面弹性",
    "min": 0,
    "max": 0.95,
    "step": 0.01
  },
  {
    "group": "墙与天花板",
    "key": "clingHold",
    "label": "贴住后停顿",
    "min": 0,
    "max": 2,
    "step": 0.05
  },
  {
    "group": "墙与天花板",
    "key": "climbSpeed",
    "label": "爬行速度",
    "min": 10,
    "max": 600,
    "step": 5
  },
  {
    "group": "墙与天花板",
    "key": "wallJumpSpeed",
    "label": "蹬墙跳速度",
    "min": 100,
    "max": 3000,
    "step": 25
  },
  {
    "group": "墙与天花板",
    "key": "surfaceStayMin",
    "label": "墙上最短停留",
    "min": 0,
    "max": 30,
    "step": 0.5
  },
  {
    "group": "墙与天花板",
    "key": "surfaceStayMax",
    "label": "墙上最长停留",
    "min": 0,
    "max": 60,
    "step": 0.5
  },
  {
    "group": "窗口平台",
    "key": "gripStart",
    "label": "起步抓地力",
    "min": 1000,
    "max": 100000,
    "step": 500,
    "hint": "窗口加速时宠物跟得上的最大加速度，越大越不容易被\"抽走\""
  },
  {
    "group": "窗口平台",
    "key": "gripStop",
    "label": "急停抓地力",
    "min": 500,
    "max": 50000,
    "step": 250,
    "hint": "窗口减速时的抓地力，越小越容易被甩飞"
  },
  {
    "group": "窗口平台",
    "key": "flingSlip",
    "label": "甩飞阈值",
    "min": 50,
    "max": 3000,
    "step": 10,
    "hint": "宠物和窗口水平相对速度超过它就飞出去"
  },
  {
    "group": "窗口平台",
    "key": "flingLift",
    "label": "抛起阈值",
    "min": 20,
    "max": 2000,
    "step": 10,
    "hint": "窗口往上提再急停时，竖直相对速度超过它就被抛起"
  },
  {
    "group": "窗口平台",
    "key": "flingBoost",
    "label": "甩飞夸张倍率",
    "min": 0.5,
    "max": 3,
    "step": 0.05
  },
  {
    "group": "窗口平台",
    "key": "flingHop",
    "label": "甩飞附带上跳",
    "min": 0,
    "max": 1500,
    "step": 10
  },
  {
    "group": "窗口平台",
    "key": "carryLean",
    "label": "惯性后仰",
    "min": 0,
    "max": 0.003,
    "step": 0.0001
  },
  {
    "group": "窗口平台",
    "key": "carrierWindowMs",
    "label": "窗口速度采样(ms)",
    "min": 16,
    "max": 200,
    "step": 4
  },
  {
    "group": "窗口平台",
    "key": "stepOffChance",
    "label": "走到边缘跳下概率",
    "min": 0,
    "max": 1,
    "step": 0.05
  },
  {
    "group": "窗口平台",
    "key": "platformJumpChance",
    "label": "发呆时跳上窗口概率",
    "min": 0,
    "max": 1,
    "step": 0.05
  },
  {
    "group": "窗口平台",
    "key": "platformJumpMax",
    "label": "最高能跳多高",
    "min": 50,
    "max": 1200,
    "step": 10
  },
  {
    "group": "顿帧",
    "key": "hitstopHero",
    "label": "英雄落地顿帧",
    "min": 0,
    "max": 0.4,
    "step": 0.005
  },
  {
    "group": "顿帧",
    "key": "hitstopSplat",
    "label": "脸着地顿帧",
    "min": 0,
    "max": 0.4,
    "step": 0.005
  },
  {
    "group": "顿帧",
    "key": "hitstopCling",
    "label": "贴墙顿帧",
    "min": 0,
    "max": 0.4,
    "step": 0.005
  },
  {
    "group": "形变",
    "key": "stretchPerSpeed",
    "label": "速度→拉伸",
    "min": 0,
    "max": 0.0006,
    "step": 0.00001
  },
  {
    "group": "形变",
    "key": "maxStretch",
    "label": "最大拉伸",
    "min": 0,
    "max": 1,
    "step": 0.01
  },
  {
    "group": "形变",
    "key": "squashStiffness",
    "label": "果冻弹簧刚度",
    "min": 50,
    "max": 2000,
    "step": 10
  },
  {
    "group": "形变",
    "key": "squashDamping",
    "label": "果冻弹簧阻尼",
    "min": 0,
    "max": 60,
    "step": 0.5
  },
  {
    "group": "形变",
    "key": "impactSquash",
    "label": "冲击→压扁",
    "min": 0,
    "max": 0.001,
    "step": 0.00001
  },
  {
    "group": "形变",
    "key": "maxSquash",
    "label": "最大压扁",
    "min": 0,
    "max": 0.9,
    "step": 0.01
  },
  {
    "group": "形变",
    "key": "snapSmoothing",
    "label": "转角过渡速度",
    "min": 1,
    "max": 60,
    "step": 1
  },
  {
    "group": "行为",
    "key": "walkSpeed",
    "label": "走路速度",
    "min": 0,
    "max": 400,
    "step": 5
  },
  {
    "group": "行为",
    "key": "idleMin",
    "label": "发呆最短",
    "min": 0,
    "max": 20,
    "step": 0.5
  },
  {
    "group": "行为",
    "key": "idleMax",
    "label": "发呆最长",
    "min": 0,
    "max": 30,
    "step": 0.5
  },
  {
    "group": "行为",
    "key": "walkMin",
    "label": "走路最短",
    "min": 0,
    "max": 20,
    "step": 0.5
  },
  {
    "group": "行为",
    "key": "walkMax",
    "label": "走路最长",
    "min": 0,
    "max": 30,
    "step": 0.5
  },
  {
    "group": "行为",
    "key": "climbChance",
    "label": "走到墙角爬墙概率",
    "min": 0,
    "max": 1,
    "step": 0.05
  },
  {
    "group": "行为",
    "key": "ceilingChance",
    "label": "爬到顶上天花板概率",
    "min": 0,
    "max": 1,
    "step": 0.05
  },
  {
    "group": "小动作",
    "key": "activityChance",
    "label": "发呆后做小动作概率",
    "min": 0,
    "max": 1,
    "step": 0.05,
    "hint": "敲电脑、炒股、吃TOKEN"
  },
  {
    "group": "小动作",
    "key": "laptopMin",
    "label": "玩电脑最短(s)",
    "min": 1,
    "max": 60,
    "step": 0.5
  },
  {
    "group": "小动作",
    "key": "laptopMax",
    "label": "玩电脑最长(s)",
    "min": 1,
    "max": 120,
    "step": 0.5
  },
  {
    "group": "小动作",
    "key": "rubFlips",
    "label": "摸摸触发来回次数",
    "min": 1,
    "max": 8,
    "step": 1,
    "hint": "1.5 秒内光标在头顶来回折返这么多次就算在摸它"
  },
  {
    "group": "小动作",
    "key": "arenaAuto",
    "label": "多 AI 联动自动召唤对应阵营角色",
    "min": 0,
    "max": 1,
    "step": 1,
    "kind": "bool",
    "hint": "同时运行 Claude/Codex/Gemini/DeepSeek 时，自动召唤对应阵营搭档同屏互动"
  },
  {
    "group": "小动作",
    "key": "arenaStaySec",
    "label": "联动搭档退场延时(s)",
    "min": 0,
    "max": 120,
    "step": 1,
    "hint": "其他 AI 一轮干完回到空闲后，自动召唤来的二号搭档再留场庆祝多久就蹦跳退场"
  },
  {
    "group": "小动作",
    "key": "contextBloat",
    "label": "Context 膨胀吃撑变胖",
    "min": 0,
    "max": 1,
    "step": 1,
    "kind": "bool",
    "hint": "工具调用越多身体越圆润蹒跚，压缩上下文后噗地瘦回原形"
  },
  {
    "group": "避让输入框",
    "key": "avoidInput",
    "label": "避开正在输入的输入框",
    "min": 0,
    "max": 1,
    "step": 1,
    "kind": "bool"
  },
  {
    "group": "避让输入框",
    "key": "inputMargin",
    "label": "避让余量(px)",
    "min": 0,
    "max": 200,
    "step": 2
  },
  {
    "group": "避让输入框",
    "key": "fleeSpeedMul",
    "label": "让路时走路速度倍率",
    "min": 1,
    "max": 6,
    "step": 0.1
  },
  {
    "group": "外观",
    "key": "petScale",
    "label": "大小(px/格)",
    "min": 2,
    "max": 16,
    "step": 0.5
  },
  {
    "group": "外观",
    "key": "artRes",
    "label": "像素细分",
    "min": 1,
    "max": 4,
    "step": 1,
    "hint": "旋转时的像素精度，1 最粗犷"
  },
  {
    "group": "外观",
    "key": "trail",
    "label": "残影",
    "min": 0,
    "max": 1,
    "step": 1,
    "kind": "bool"
  },
  {
    "group": "外观",
    "key": "trailSpeed",
    "label": "残影触发速度",
    "min": 200,
    "max": 6000,
    "step": 50
  },
  {
    "group": "外观",
    "key": "particles",
    "label": "粒子（烟尘/星星）",
    "min": 0,
    "max": 1,
    "step": 1,
    "kind": "bool"
  },
  {
    "group": "外观",
    "key": "hitPadding",
    "label": "可点击范围外扩",
    "min": 0,
    "max": 40,
    "step": 1
  },
  {
    "group": "外观",
    "key": "wheelResize",
    "label": "在宠物上滚滚轮调大小",
    "min": 0,
    "max": 1,
    "step": 1,
    "kind": "bool",
    "hint": "默认关掉：误碰滚轮会突然变得很大"
  },
  {
    "group": "外观",
    "key": "idleFps",
    "label": "平静时帧率",
    "min": 5,
    "max": 120,
    "step": 1,
    "hint": "只在发呆/走路时降帧省电；一动起来就满帧"
  },
  {
    "group": "调试显示",
    "key": "showHitbox",
    "label": "显示碰撞盒/状态",
    "min": 0,
    "max": 1,
    "step": 1,
    "kind": "bool"
  },
  {
    "group": "调试显示",
    "key": "showVelocity",
    "label": "显示速度向量",
    "min": 0,
    "max": 1,
    "step": 1,
    "kind": "bool"
  },
  {
    "group": "调试显示",
    "key": "simScreens",
    "label": "模拟双屏（只有一块屏幕时）",
    "min": 0,
    "max": 1,
    "step": 1,
    "kind": "bool",
    "hint": "把这块屏幕切成一高一矮两块假屏幕，灰色斜线区域当作屏幕之间的空当，不用第二块显示器也能试跨屏"
  }
];

const DEFAULT_ASSISTANT = {
  "chime": {
    "enabled": true,
    "from": 9,
    "to": 22
  },
  "rest": {
    "enabled": true,
    "workMin": 45,
    "awayMin": 5,
    "repeatMin": 10
  },
  "calendar": {
    "leadMin": 10,
    "refreshMin": 30,
    "allDayHour": 9,
    "sources": []
  },
  "todos": [],
  "claude": {
    "celebrate": true,
    "doneBubble": true,
    "zap": true,
    "minis": true
  }
};

const PARAM_BOUNDS = new Map(PARAM_DEFS.map((d) => [d.key, [d.min, d.max]]));

function clampTuningPatch(base, patch) {
  const out = { ...base };
  if (!patch || typeof patch !== 'object') return out;
  if (typeof patch.skin === 'string' && patch.skin.trim()) out.skin = patch.skin.trim();
  for (const key of Object.keys(DEFAULT_TUNING)) {
    const v = patch[key];
    if (typeof v === 'number' && Number.isFinite(v)) {
      const b = PARAM_BOUNDS.get(key);
      out[key] = b ? Math.min(b[1], Math.max(b[0], v)) : v;
    }
  }
  return out;
}

module.exports = { DEFAULT_SKINS, DEFAULT_TUNING, PARAM_DEFS, DEFAULT_ASSISTANT, clampTuningPatch };
