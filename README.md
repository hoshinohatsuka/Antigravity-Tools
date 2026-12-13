# Antigravity-tools (v0.7.8)

> **让你的Antigravity炫彩起来吧！**

**改造你的 Antigravity** —— 一站式 Antigravity 零侵入工作台深度定制套件：提供 **⚡ 专注工程模式（Claude Code Desktop 预设、Gemini 元素周期表模型选择器、全链路 Fork v2 分支树 + Worktree、`Alt+K` 命令面板、工程状态细条、隔离索引轮次 Git 检查点）** 与 **✦ 星梦二次元模式** 双轨一键切换，覆盖多格式动图/视频流式壁纸（工作区壁纸全透 + 0% 不透明度零模糊）、20 套深浅 UI 配色、BetterGravity 增强菜单、全局美学字体、Settings 四语实时翻译、输入框 Google 四色流光与垂直拖动、离线 WebGL2 Horizon Orb、本地定时提示词调度器、零 Python 上下文监控、双桌宠同屏中枢与 **🌌 次元实验室**。

**单主程序（`AntigravityTools.exe`）、单系统托盘总控菜单、单文件一体化安装器（`Antigravity-Tools-Setup-0.7.8-x64.exe`），全程默认零修改 `app.asar`、零破除宿主 CSP。非 Google 官方产品。**

<p align="center"><img src="assets/brand/app-icon-256.png" width="128" alt="Antigravity-tools 图标"></p>

## 🌈 实机效果展示（v0.7.8）

<p align="center"><img src="docs/images/showcase-workspace-live.jpg" width="900" alt="Antigravity 工作区壁纸全透、Google 彩色流光输入框与双桌宠实机效果"></p>
<p align="center"><em>Antigravity 真实工作区效果：壁纸全透清晰呈现，AI 回复卡片采用温和磨砂玻璃，底部输入框环绕 Google 四色流光光晕，星语猫娘与哈基米双宠同屏伴跑并实时显示上下文进度与生成速率</em></p>

<p align="center"><img src="docs/images/showcase-hub-ui-colors.jpg" width="900" alt="Antigravity-tools 13 舱室主控台、UI 配色与实时工作台预览"></p>
<p align="center"><em>13 舱室一体化主控中枢：⚡ 工程 (Pro) / ✦ 二次元 (Dream) 双轨模式、20 套深浅自动跟随配色、低至 0% 不透明度零模糊的组件调节以及右侧实时工作台预览</em></p>

<p align="center"><img src="docs/images/showcase-settings-i18n.jpg" width="900" alt="Antigravity Settings 全设置页与说明注释四语实时汉化"></p>
<p align="center"><em>Antigravity 原生 Settings 深度汉化：完整覆盖通用、应用程序、外观、快捷键、模型配额、浏览器与说明注释，同时严格保留 Antigravity / Turbo / 模型名等专有名词</em></p>

## 🆕 v0.6.0 ~ v0.7.8 新功能与架构升级详解

1. **⚡ 工程 (Pro) / ✦ 二次元 (Dream) 双轨模式、Claude Code Desktop 结构级重构与「元素周期表」模型选择器（v0.7.0 ~ v0.7.2）**
   - **双轨入口与开箱预设**：主控台顶部集成「⚡ 工程 (Pro) / ✦ 二次元 (Dream)」双轨切换与新装首次二选一引导（升级用户保留原有配置不重置）；支持一键应用 **Claude Code Desktop** 与 **星梦二次元** 预设，切换工程预设时自动保存装饰快照并静音壁纸/流光/桌宠，支持一键无损还原。
   - **Claude Code Desktop 全画幅结构级重构**：还原浅/深双色画布（`#FFFFFF` / `#F7F7F7` 与 `#18181A` / `#131315`），左侧栏顶栏集成 `◫ / ← / →` 与 `[💬 | </>]` 分段切换胶囊、阅读区工作区/会话面包屑、左对齐冰蓝提问气泡、扁平无框助手正文与紧凑 `+N/-N` 改动摘要行，以及上下两段式 `↵` 极简输入框与环形上下文占用指示器。
   - **Gemini「元素周期表」长按模型选择器**：在「⚡ 会话增强」或预设面板开启后，长按输入框左下角模型按钮 `1.2 秒` 即可呼出 118 号元素周期表（高亮 `1 H`、`6 C`、`10 Ne`、`18 Ar`、`19 K (Nano Banana)` 等彩球节点，适配浅/深色宿主），点击任意元素实时更新底部介绍并一键切换原生模型。
2. **🌿 全链路 Fork 对话 v2 + 分支树 + Git 检查点 & 工程状态条（v0.7.0 ~ v0.7.2）**
   - **全链路 Fork v2 与 Worktree 闭环**：`extractForkContext` 优先从本机完整 `transcript_full.jsonl` 按锚点提取轮次上下文并采集 `tool_calls` 修改文件清单（防长对话虚拟滚动截断），支持「原样继承 / 省流检查点 / 隔离 Git Worktree」三种分叉策略，配套宿主分叉策略弹窗、右侧分支树抽屉及控制台分支树生命周期管理（只读 `git diff` 预览、打开目录、安全归档）。
   - **隔离 Git 检查点与快速命令面板**：基于临时索引 `GIT_INDEX_FILE` + `refs/agy-checkpoints/*` 实现零污染轮次 Git 检查点引擎，支持 Diff 对比与回滚前自动备份；宿主输入框上方嵌入轻量化工程状态细条（Git 分支/脏文件 + Context 占比 + 一键 Fork/`/compact`/快照/`⌘K`），并支持 `Alt+K` / `Ctrl+Shift+K` 呼出快速命令面板。
3. **🚀 第一性原理深度性能优化、APNG→WebP 瘦身、固实 LZMA2 安装包与模块化（v0.7.3）**
   - **宿主 DOM 增量扫描引擎 (`hostScanMode`)**：将 `Antigravity-Dream-Skin/src/host/theme.cjs` 全量遍历重构为基于变更回合根节点的增量 `scan()` 与 epoch 失活负向缓存（提供 `"incremental" | "full"` 回退开关与 30s 周期校对）；15k DOM 节点流式基准测试中，`getBoundingClientRect` 从 `36,030` 次降至 `26` 次、`getComputedStyle` 从 `36,015` 次降至 `11` 次、最大主线程长任务从 `87 ms` 降至 `0 ms`。
   - **双桌宠待机 GPU / 渲染降载与 CDP 去放大**：为星语猫娘引入 Win32 鼠标穿透热区邻近守卫、`data-paused="true"` 首帧静态画布替换与 `2 fps` 待机降频；为哈基米透明层引入 IPC 去重、全屏芯片低功耗样式与 `480 ms` 闲置帧步进调度，双桌宠同屏待机 `gpu-process` CPU 从 `74.15%` 降至 `2.81%`。同时拆分 `pwCtx` 轻量增量更新使 5 轮 CDP 流量由 `1,682,955 B` 降至 `8,755 B`，补齐 12 个宿主运行时零泄漏销毁并支持可选 `destroyHubOnTrayClose`（`hub.json` 高级配置，默认 `false`）延时释放。
   - **APNG→Animated WebP 与 7zr.exe LZMA2 安装包瘦身**：50 个动态 APNG 立绘全面转换为高画质 Animated WebP（`Q92`，Alpha `99.0 dB` 无损）并逐格视觉签字，立绘体积由 `69.88 MB` 降至 `18.39 MB`（`-51.49 MB`）；安装包剔除 52 个冗余 Electron 语言包与重复哈基米目录并接入 `7zr.exe` 固实 LZMA2 压缩，单文件安装包由 `285.27 MB` 降至 `165.43 MB`。同步将 `src-hub` 拆分为 4 个高内聚领域模块并扩充至 `247` 项核心单元测试。
4. **🧩 17 槽位开放控件商店、5 角色伴侣台、全屏自由拖动与离线 Horizon Orb（v0.6.0 ~ v0.7.2）**
   - 集成 **17 槽位开放控件商店**与零依赖 Stdio JSON-RPC **`Theme Studio MCP`** 服务端（11 个自然语言调色与控件工具），支持社区便携主题双前缀口令（`AGY1:`/`GHIVE1:`、`AGYW1:`/`GWIDGET1:`）热重载。
   - 宿主内 **5 角色伴侣台** 贴合状态条/输入框上方横向展示并联动 `[role="dialog"]` / 原生下拉菜单自动退让防遮挡；支持按住输入框工具栏空白区上下平滑拖动及与底部流光联动（完整保留 `Local Permissions`、语音输入与发送按钮点击）；星语猫娘引入 `artShiftY` 与气泡自动上下翻转 (`bubbleBelow`) 解除顶部隐形限制、直拖屏幕上边缘；支持 `hostProfiles[hostKey]` 同宿主完整记忆持久化。
   - 内置完全离线零密钥运行的 WebGL2 **Horizon Orb** 与五度弦音频合成器（可选本地 BYOK 语音）、助手消息内联表情贴纸、72 条角色语音与 67 条 `NEKO_PATTERN_REPL` 猫娘语正则转换。
5. **📱 默认关闭零监听的手机互联桥 & 本地 Cron 定时调度器（v0.6.0）**
   - `28016` 端口与 **4 项移动端远程能力全部默认关闭（Zero Port Listening）**：按需开启后支持只读镜像、双向聊天与 15MB 上传及 SSE 推送、远程预设 / `AGENTS.md` 乐观锁同步、以及带 SSH 公钥 SHA-256 指纹弹窗核验与指数退避重连的 `ssh -R` 反向隧道；同时内置基于 `~/.antigravity-tools/scheduled-tasks.json` 的 5 字段 Cron 定时提示词调度器（宿主断连自动暂停）。
6. **🔍 Settings 全设置页汉化、工作区壁纸全透 & CDP 安全追加覆盖（v0.5.6+ 持续完善）**
   - 完整覆盖 Antigravity 原生 Settings 各设置页、下拉选项与说明注释四语实时翻译（保留 `Antigravity`、`Turbo`、`Gemini`、`Claude`、`GPT` 等专有名词）；启用壁纸时工作区全透且支持 `0%` 不透明度零模糊；所有指令派发前自动检测草稿并执行 CDP 多级安全追加/覆盖与回读校验。

## ✨ 核心功能概览（v0.7.8）

### 1. 13 舱室统一主控中枢与单托盘总控 (`src-hub`)
- **13 分栏一体化控制中心**：集成「🎯 界面预设」「🖼 壁纸与视频」「🎨 UI 配色与主题」「💬 欢迎语定制」「🔤 全局字体」「✨ BetterGravity 增强」「🧩 17 槽位控件商店」「🌐 全局翻译」「⚡ 会话增强」「📊 上下文与配额」「🐾 双桌宠管理」「🌌 次元实验室」「⚙ 连接与系统」十三大舱室，右侧配备「实时工作台预览」（支持 Pro / Dream 双轨与欢迎页 / 对话页 / 纯壁纸、深浅主题与输入框流光即时预览）。
- **单主程序 + 单系统托盘总控**：统一托管织梦皮肤、星语猫娘、哈基米桌宠及全部实验室悬浮沙盘；支持 `hostProfiles` 按宿主完整记忆与恢复，所有进阶与实验能力均独立受控，关闭即瞬间无痕还原。

### 2. 多格式动图与视频混排流式壁纸 (`Antigravity-Dream-Skin`)
<p align="center"><img src="Antigravity-Dream-Skin/assets/wallpapers/gemini-character-sheet-v1/wallpaper.png" width="900" alt="Gemini 蓝紫设定集壁纸"></p>

- **全格式本地导入与文件夹轮播**：支持 `PNG / JPG / JPEG / WebP / GIF / AVIF`（≤ 50 MB）与 `MP4 / WebM / MOV / M4V`（≤ 500 MB），通过文件头魔数校验，缺损自动跳过回退。
- **本机 HTTP 206 流式播放 + CSP 分块兜底**：内置仅绑定 `127.0.0.1` 的 `LoopbackMediaServer`（256 位随机鉴权 Token + Range 分段流），支持视频播完切换与定时轮换、音量调节、窗口隐藏自动暂停省电。

### 3. 20 套深浅双色预设 + 便携 `.css` 热重载主题 + Willow 精修
- **20 套精选深浅双色板**：除星梦蓝紫、赛博霓虹青、樱花云雾粉、森灵翡翠绿外，内置**玫瑰 `#9f6172`、琥珀 `#f0a050`、浅蓝色 `#87CEEB`、桃色 `#FFCBA4`、卡其色 `#C3B091`、焦糖色 `#C68E17`、咖啡色 `#4E312D`、草绿色 `#7CFC00`、蓝晶色 `#7FFFD4`、天蓝色 `#A0D8EF`、薰衣草色 `#B57EDC`，以及樱雪奶霜 `#f9c6d8`、薄荷奶猫 `#98e6cc`、晴空琉璃 `#7dd3fc`、晚霞桃雾 `#fda4af`、星月流金 `#fbbf24`**，同步覆盖宿主 **23 个原生 `:root` Token**，并在切换 Dark / Light 时无延迟跟随、关闭 100% 无损恢复原优先级。
- **便携 `.css` / 文件夹主题引擎（热重载）**：内置 MIT 协议的 `Catppuccin Turbo` 与 `Midnight`，支持拖入 `.css` 或导入含本地 `@import` 与内联资源的主题文件夹，磁盘保存自动实时热重载（纯离线安全，自动剥离远程外链）。
- **Willow 工作台细节精修 & 零 `:has()` 极速流式性能**：支持自定义对话阅读区最大宽度（`640px–1800px`）、窗口顶部 2px 主题流光线、细腻窄滚动条与选中高亮；重构 DOM 扫描为「先只读测量、后批量写入」并彻底清零 `:has()` 选择器，流式输出丝滑零掉帧。

### 4. 全局美学字体引擎 & 四语实时全面翻译
- **内置免安装开源字体 + 本地字体分块注入**：随包内置霞鹜新晰黑、霞鹜漫黑、得意黑、JetBrains Mono 四款 SIL OFL 字体，并支持选择任意本地 `.ttf / .otf / .woff2` 字体零拷贝分块注入宿主；默认自动保护 Codicon / SVG 图标与代码编辑器等宽字体不乱码。
- **全局四语实时界面翻译**：针对 Antigravity 仅英文界面的痛点，全面覆盖导航栏、弹窗、模型配额状态以及 **完整 Settings 设置页（Notifications / Models & Usage / Plan / Orchestrator 等整段说明、按钮、下拉选项与动态配额正则）**，实时翻译为 **简体中文、繁體中文、日文（日本語）、韩语（한국어）**，支持自定义术语词表并自动跳过代码块与对话正文，关闭瞬间无损还原英文原版。

### 5. ✨ BetterGravity 增强舱室 & ⚡ 净室会话增强 / 🃏 全息法术合体
- **独立 Left-Rail 菜单页与托盘子菜单 `✨ BetterGravity 增强`**：将离线 `.css` / 文件夹热重载主题引擎（内置 Catppuccin Turbo 与 Midnight）、Willow 阅读区最大宽度与窄滚动条精修、右侧对话时间线导轨、输入框快捷浮层 (`✦`) 以及纯本机 Agent 思考计时器汇总为独立管理菜单。
- **深浅双模适配 + 防误覆盖保护**：提示词输入框旁快捷浮层 (`✦`) 完整适配 Antigravity 浅色/深色宿主主题；所有提示词、炼金合体与 RTS 重构指令在填入前均会自动检测项目输入框是否已有内容——空白时安全填入，已有内容时弹窗询问「追加 / 覆盖 / 仅复制」，绝不破坏未发出的草稿。
- **一键导出 Markdown / JSON 战报 & 3D 全息法术合体阵**：结合本机完整 `transcript_full.jsonl` 导出结构化战报；卡片支持 3D 视差全息闪膜与 2~3 张手牌发动「✦ 超必杀炼金合体」。

### 6. 🌌 次元实验室（Cyber Labs · 无边界极客宇宙 + 谷歌彩色流光光晕）
- **🌈 项目输入框谷歌彩色流光光晕**：在 Antigravity 项目窗口提示词输入框四周散发类似 Google / Gemini / 全息棱镜 的四色旋转流光光晕，自动适配深浅色模式与后台休眠。
- **🪐 宇宙一 · 双形态赛博像素事务所 / RTS 星际指挥部（主控台安全派发）**：平时是屏幕顶部不挡代码的 `420×74`「透明微缩星舰甲板条」，点击展开 `860×560` 等距 2.5D 像素事务所大地图；触摸或点击悬浮像素猫娘/建筑仅查看防区详情（绝不误覆盖宿主输入框），统一在主控台选择防区与重构指令并检测输入框后安全填入。
- **🌈 宇宙三 · 护眼 GPU 物理结界**：打字与流式输出迸发星尘粒子与右上角 `COMBO / SUPER / HYPER` 连击徽章；上下文 ≥85% 或异常时视口边缘浮现 **《EVA》蜂巢六边形呼吸警报**；执行 `/compact` 时视口中央上演 **1.8 秒黑洞引力坍缩奇点动画**；切到后台瞬间 **0% GPU 休眠**。
- **🐾 宇宙五 · 双桌宠跨窗跑酷让路 + 静默俏皮漫画气泡**：支持顺滚动条攀爬巡视、双桌宠跨屏幕抛接发光代码毛线球（`🧶` 抛物线星尘尾迹），遇到鼠标靠近 `90px` 内**自动害羞闪避绝不挡点击**；内置 24 条高情绪价值俏皮台词，**严格采用纯文字漫画气泡呈现（零 TTS 发声、零麦克风监听）**。
- **🌌 宇宙六 · 0-Token Three.js 3D 代码星系引力沙盘 + 15s 生长大片**：开启前严格执行算力/Token 风险二次确认门禁；召唤独立悬浮窗展示活体 Three.js 3D 代码星球并支持一键导出 15 秒 1080p 短视频（**实际消耗 0 个大模型 Token**）。
- **🃏 宇宙七 · 星尘账本 & 24 件三合一星际扭蛋机**：完成推理、达成 ≥80% 缓存命中、执行 `/compact` 或触发 50 连击自动掉落星尘（初始赠 `200 ✦`）并记录最近星尘流水账本与宠物掉落漫画气泡；支持 **4 槽位下拉直选即时穿戴**、已解锁置顶排序与 10 抽保底 SR/SSR（8 款光环 + 8 款微缩家具 + 8 款闪膜与勋章）。

### 7. 📊 零 Python 上下文监控 & 🐾 星语猫娘 + 哈基米双桌宠同屏
<p align="center"><img src="docs/images/widget-quota.png" width="300" alt="桌宠额度气泡演示"></p>

*(演示图中的 14% / 68% 为隔离测试数据，不代表公开账号额度)*

- **内置 `node:sqlite` 上下文直读**：实时显示精确已用 Token / 工作窗口上限、5 小时与 1 周配额剩余比例及重置倒计时、90 天本地去重账本与一键五段高保真 `/compact` 压缩模板。
- **星语猫娘实时陪伴秒表胶囊 & 哈基米 `/swarm` 编队联动**：猫娘气泡顶栏常驻实时思考/空闲读秒胶囊（如 `⚡ 01:24`）与「陪伴状态」专属页（零 Discord 外发）；哈基米物理骨骼猫娘支持 8 套配色与 `/swarm` 多子代理天降陪跑。

---

## 📦 Windows 一键安装（推荐 · v0.7.8）

请前往 [Releases v0.7.8 发布页](https://github.com/hoshinohatsuka/Antigravity-Tools/releases/tag/v0.7.8)（或本地构建产物目录 `dist/installers/`）获取一体化安装包：

- `Antigravity-Tools-Setup-0.7.8-x64.exe`：单文件 Windows x64 安装包（内含锁定版 Electron 45 运行时，完整集成 13 舱室主控台、Pro/Dream 双轨预设、Dream Skin、BetterGravity 增强页、四款开源字体、Claude Code Desktop / 星梦预设、Gemini 元素周期表模型选择器、次元实验室各宇宙、六桌宠同屏总控含「🍊 星海捣蛋小橘猫」及可选同步安装的 `/hachimi` Antigravity 插件，无需额外安装 Node.js 或 Python）。
- `SHA256SUMS.txt`：安装包的 SHA-256 校验值清单。
- **国内高速镜像（腾讯 CNB）**：[https://cnb.cool/muhestudio/Antigravity-Tools](https://cnb.cool/muhestudio/Antigravity-Tools)（Releases 安装包国内镜像直下：[CNB Releases](https://cnb.cool/muhestudio/Antigravity-Tools/-/releases)）。

### 安装向导与系统需求
- **运行环境**：Windows 10 / 11 x64 与系统自带 .NET Framework 4.x（安装到当前用户目录，无需管理员权限）。
- **安装可选配置**：可选同时部署 `/hachimi` 插件、自动配置本机 `127.0.0.1` 回环调试快捷方式（备份原快捷方式，绝不改动 Antigravity 安装目录）、开机自启或随宿主联动启动。详细说明见 [安装说明](docs/INSTALLERS.md)。

---

## 🛠️ 从源码运行与验证

环境要求：Windows 10/11 x64、**Node.js 22.13+ 或 Node.js 24+**（推荐 Node 24 LTS，确保内置 `node:sqlite` 开箱即用）、系统自带 `.NET Framework 4.x` (`csc.exe`)。

```powershell
git clone https://github.com/hoshinohatsuka/Antigravity-Tools.git
cd Antigravity-Tools
npm ci
npm run build:native
npm start
```

### 常用开发命令
```powershell
npm test                   # 运行全部 301 项核心单元测试
npm run build:icons        # 基于 assets/brand/antigravity-tools-source.jpg 重建多帧 .ico 图标
npm run build:installers   # 基于 7zr.exe 固实 LZMA2 构建安装包 dist/installers/Antigravity-Tools-Setup-0.7.8-x64.exe
npm run verify:installers  # 无头隔离沙箱实机校验（安装/启动 13 舱室主控台/切换预览/哈基米端口/卸载）
npm run bench:dom          # 运行 15k 节点增量扫描 DOM 与布局抖动基准测试
npm run bench:cdp          # 运行 CDP PW_CTX 增量去放大流量基准测试
npm run bench:gpu          # 运行双桌宠待机 GPU / IPC 负载基准测试
npm run verify:runtime     # 运行隔离 Electron 与 Edge 运行时回归检查
npm run install:hachimi-plugin # 单独同步 /hachimi 插件到 ~/.gemini/config/plugins/hachimi-pet
```

---

## ⚙️ 配置路径、快捷键与隐私边界

| 数据内容 | 本机存储位置 |
| --- | --- |
| 统一配置、皮肤/配色、便携 `.css` 主题、提示词手牌、星尘扭蛋存档、战报导出与 90 天用量账本 | `%USERPROFILE%\.antigravity-tools\` |
| 旧版数据无损迁移来源（首次只读复制，不删除原文件） | `%USERPROFILE%\.antigravity-dream-skin\`、`~/.antigravity-cat-widget\`、`~/.agy-whale-pet\` |
| Antigravity 对话数据库与日志（只读解析上下文/用量/0-Token 星系脉冲） | `%USERPROFILE%\.gemini\antigravity\conversations\`、`brain\` |
| 宿主连接快捷方式原始备份与守护日志 | `%LOCALAPPDATA%\AntigravityStarSuite\HostConnection\` |

- **隐私与零侵入承诺**：绝不修改 Antigravity 官方安装包、不强杀官方宿主进程，也不开启麦克风监听或外发 Discord 状态；移动端互联（`28016` 端口与 4 项远程能力）及 `app.asar` 可选极薄通道均默认完全关闭（零端口监听），仅在用户弹窗确认并通过强口令 / SSH 公钥指纹校验后按需启用；任何重构或提示词派发前必先检测项目输入框内容以防误覆盖。
- **全局快捷键**：`Alt+K` / `Ctrl+Shift+K` 呼出工程快速命令面板，`Ctrl+Alt+G` 唤回星语猫娘，`Ctrl+Alt+Shift+G` 一键解除猫娘鼠标穿透，`Alt+Shift+W` 切换哈基米穿透锁。

---

## 📂 目录结构

```text
src-hub/                   Antigravity-tools 13 舱室主控台（含 Pro/Dream 双轨与领域模块化内核）、单托盘服务与工作台预览
src-labs/                  次元实验室独立沙盘（像素事务所 RTS 悬浮沙盘、3D 代码星系悬浮窗、双宠抛球层）
Antigravity-Cat-Widget/    星语猫娘桌宠、陪伴状态秒表、光环/微缩家具挂件层、配额倒计时与多日账本
Antigravity-Dream-Skin/    流式动图/视频壁纸、20 套配色、.css 主题热重载、全局字体、设置页全量四语翻译、输入框谷歌彩色光晕与 GPU 护眼结界
Antigravity-Hachimi-Pet/   哈基米物理骨骼桌宠、Electron/WebView2 桥接壳与 /hachimi 插件包
shared/                    零 Python 上下文监控、事件总线、星尘扭蛋 RPG、0-Token 仓库扫描与协议常量
assets/                    品牌多帧图标、四款内置 SIL OFL 字体与内置 MIT Three.js 离线库
docs/                      安装器文档、BetterGravity 借鉴计划与次元实验室三纪元架构规范
tools/                     一体化安装器构建、C# 启动器、多帧图标生成器与隔离沙箱验证
```

---

## 🙏 灵感来源与特别致谢（Inspiration & Acknowledgements）

**Antigravity-tools** 的诞生站在优秀开源社区项目的肩膀上，在此向以下核心灵感来源与原项目作者致以诚挚的感谢：

1. **[Monokumakuki/Antigravity-Star-Suite](https://github.com/Monokumakuki/Antigravity-Star-Suite)**  
   由衷感谢 **Monokumakuki** 开源的 `Antigravity-Star-Suite`！本项目的整体宿主无侵入改造思路、星语猫娘挂件（`Antigravity-Cat-Widget`）、织梦壁纸引擎（`Antigravity-Dream-Skin`）、本机 CDP 后台配额抓取逻辑以及 C# Windows 安装器与宿主自愈架构，均源自 `Antigravity-Star-Suite` 的优秀设计与扎实工程实践。
2. **[hwt675217/hachimi-pet](https://github.com/hwt675217/hachimi-pet)**  
   由衷感谢 **hwt675217** 开源的 `hachimi-pet`！哈基米星瞳猫娘物理骨骼 HUD、丝滑的多状态与摸头物理反馈、`/swarm` 多子代理天降陪伴以及面向 Antigravity 的 Hooks / MCP 生态设计，为本项目带来了双宠同屏共舞的灵感与核心体验。
3. **[YashjitPal/BetterGravity](https://github.com/YashjitPal/BetterGravity)**  
   感谢 **BetterGravity** 社区在便携 `.css` 主题规范、Willow 细节精修与 `:has()` 渲染性能基准研究上的启发（内置 `Midnight` 与派生自 [Catppuccin](https://github.com/catppuccin/catppuccin) 的 `Catppuccin Turbo` 主题遵循 MIT 协议保留完整归因；会话时间线、导出与提示词工具均由本仓在不改 `app.asar` 前提下 100% 净室自研实现）。

### 其他上游项目与第三方致谢
- 交互与创意玩法同时致敬 [AEmbers/gemineko-hive](https://github.com/AEmbers/gemineko-hive)（MIT 源码归因适配；其 `assets/` 美术/语音独立隔离存放于 `Antigravity-Dream-Skin/assets/gemineko-hive/` 并严格遵循 **CC BY-NC-SA 4.0 非商用协议**）、[codex-maid-widget](https://github.com/Feeesack/codex-maid-widget)、[DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget)、[Three.js](https://github.com/mrdoob/three.js)（MIT）以及霞鹜新晰黑 / 霞鹜漫黑 / 得意黑 / JetBrains Mono 开源字体作者。
- 第三方许可与完整归属声明见 [NOTICE.md](NOTICE.md)、[ASSETS.md](ASSETS.md) 与 [Antigravity-Hachimi-Pet/plugin/THIRD_PARTY_NOTICES.md](Antigravity-Hachimi-Pet/plugin/THIRD_PARTY_NOTICES.md)。

---

## 📄 开源许可（License）

因合入了以 **AGPL-3.0-or-later** 开源的 `hachimi-pet` 核心源码与资源，整个组合项目 **Antigravity-tools**（自 v0.3.0 起）软件源码部分依据 **[GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later)](LICENSE)** 分发；其中源自 `Antigravity-Star-Suite`（v0.1.x–v0.2.x）、`BetterGravity` 与 `AEmbers/gemineko-hive`（`src/*.mjs`）的 MIT 源码模块均在 [NOTICE.md](NOTICE.md) 完整保留原版权与许可声明。

**⚠️ 非商用美术/语音资源隔离声明（非法律意见）**：物理隔离存放于 `Antigravity-Dream-Skin/assets/gemineko-hive/` 的 `Gemineko Hive` 5 角色立绘、动图与语音素材独立遵循 **CC BY-NC-SA 4.0（署名—非商业性使用—相同方式共享）**，严禁商用或去除署名分发；移除该目录后本工具核心功能仍可独立正常运行。**AGPL 与第三方许可均不授予 Google / Gemini 商标权**，完整美术资产范围与使用边界详见 [ASSETS.md](ASSETS.md)。
