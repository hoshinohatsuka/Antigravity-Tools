# Antigravity-tools 2.0 ·「次元实验室 (Cyber Labs)」总体设计与三纪元实施计划

> 状态：已获用户批准 · 当前执行阶段：**第一纪元（Epoch 1）** · 基线分支：`main` @ `72174ea`

**Goal:** 在零侵入宿主安装文件、零破除 CSP、零干扰背景轮播有声视频音轨与 Antigravity 原生功能的前提下，为 `Antigravity-tools` 打造统管 **跨次元极客玩法（宇宙一、三、五、六、七）与项目输入框谷歌彩色流光光晕** 的「🌌 次元实验室」体系。

---

## 一、全局红线与已拍板边界（不可逾越）

1. **彻底禁用宇宙二（心流音乐/合成器）**：严禁生成环境背景音乐或合成器音效，与背景有声轮播视频 **100% 零抢麦、零混音冲突**。
2. **彻底禁用宇宙四（平行宇宙 Worktree 分叉 / 上下文外科改写）**：严禁改动用户 Git 分支或篡改宿主上下文文件，避免与 Antigravity 原生能力冲突。
3. **宇宙五纯视觉气泡铁律**：双桌宠跨窗跑酷互动（扒输入框、爬滚动条、互抛文件球、拍报错弹窗）遇到鼠标靠近（`<= 90px`）必须**自动害羞闪避让路**；内置 24 条俏皮萌系播报台词**仅在漫画气泡内以文字弹出呈现，绝不发声说话（零 TTS）、绝不调用麦克风听写（零 STT）**。
4. **宇宙六二次确认门禁 + 0 Token 引擎**：默认关闭；开启前**必须弹窗提示“开启 3D 代码星系沙盘可能会增加算力或 Token 消耗，确认开启吗？”**；底层采用本机静态 `import/require` + `git log` + `transcript` 解析驱动激光（**实际消耗 0 个大模型 Token**），支持一键导出 15 秒 1080p 战报短视频。
5. **全开关受控与默认关闭（Opt-in）**：宇宙一、三、五（跑酷）、六以及输入框谷歌彩色流光光晕均在主控台「🌌 次元实验室」与系统托盘子菜单提供独立开关，**默认全部关闭**，随关随卸零残留。
6. **零侵入安全基线**：严禁修改 `app.asar`、严禁 `Page.setBypassCSP`、严禁侵入 Antigravity 原生 `Settings` 弹窗；所有窗口保持 `contextIsolation: true, nodeIntegration: false, sandbox: true`。
7. **护眼不糊字与后台 0% GPU**：宇宙三 GPU 结界仅渲染边缘力场与局部光标/流式粒子，避开 `.monaco-editor`、`.xterm` 与 `.prose` 阅读文字；切后台或静止时自动停帧至 **0% GPU**。

---

## 二、三纪元实施核对单

### 🚀 第一纪元（Epoch 1 · 视触瞬时爽感 · 已完成验收）
- [x] **Task 1.1 — 次元实验室配置中心与主进程统一事件总线**（`shared/cyber-labs-settings.cjs`、`shared/cyber-event-bus.cjs`、`src-hub/migration.cjs`）
- [x] **Task 1.2 — 【宇宙七】星尘掉落账本、保底扭蛋机（24 件光环/微缩家具/闪卡贴膜/徽章）与小丑牌法术合体引擎**（`shared/stardust-rpg.cjs`、`shared/conversation-tools.cjs`）
- [x] **Task 1.3 — 【宇宙三】零 CSP 冲突宿主护眼 GPU 情绪结界（连击星尘 + EVA 六边形红线警报 + `/compact` 黑洞坍缩奇点 + 后台 0% GPU 休眠）**（`Antigravity-Dream-Skin/src/host/theme.cjs`、`host-controller.cjs`）
- [x] **Task 1.4 — 主控台第 10 舱室「🌌 次元实验室」、小丑牌 3D 全息牌桌合体槽、猫娘悬浮光环/桌边微缩家具挂载与系统托盘联动**（`src-hub/`、`Antigravity-Cat-Widget/`）
- [x] **Task 1.5 — 第一纪元全量单测与 Playwright Electron 实机冒烟验收**（`test/cyber-labs-epoch1.test.cjs`）

### 🪐 第二纪元（Epoch 2 · 活体空间沙盘 · 已完成验收）
- [x] **Task 2.1 — 【宇宙一】双形态像素事务所 / RTS 星际指挥部（微缩星舰悬浮条 ↔ 等距像素城框选安全空投）**（`src-labs/pixel-rts/`）
- [x] **Task 2.2 — 【宇宙六】二次确认门禁 + 本地 0-Token Three.js 3D 代码星系悬浮窗 + 15s 1080p 生长大片导出**（`src-labs/code-galaxy/`、`shared/repo-graph-scanner.cjs`）

### 🐾 第三纪元（Epoch 3 · 跨窗与跨硬件破壁 · 已完成验收）
- [x] **Task 3.1 — 【宇宙五】双桌宠跨窗跑酷让路（90px 害羞闪避）+ 24 条纯文字俏皮漫画气泡（零 TTS / 零麦克风）**（`shared/pet-choreographer.cjs`、`src-labs/pet-parkour/ball-overlay-service.cjs`）
- [x] **Task 3.2 — 移除旧宇宙八（局域网扫码副屏与 OpenRGB 实体键盘同步），升级为「🌈 Antigravity 项目窗口输入框 Google 彩色流光光晕 + 主控台 RTS 防误覆盖安全填入」**（`Antigravity-Dream-Skin/src/host/theme.cjs`、`shared/cyber-labs-settings.cjs`、`src-hub/`）
