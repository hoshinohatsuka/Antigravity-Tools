# Antigravity-tools (v0.7.3)

> **让你的Antigravity炫彩起来吧！**

**改造你的 Antigravity** —— 一站式 Antigravity 零侵入工作台深度定制套件：提供 **⚡ 专注工程模式（Claude Code Desktop 预设、Gemini 元素周期表模型选择器、全链路 Fork v2 分支树 + Worktree、`Alt+K` 命令面板、工程状态细条、隔离索引轮次 Git 检查点）** 与 **✦ 星梦二次元模式** 双轨一键切换，覆盖多格式动图/视频流式壁纸（工作区壁纸全透 + 0% 不透明度零模糊）、15 套深浅 UI 配色、BetterGravity 增强菜单、全局美学字体、Settings 四语实时翻译、输入框 Google 四色流光与垂直拖动、离线 WebGL2 Horizon Orb、本地定时提示词调度器、零 Python 上下文监控、双桌宠同屏中枢与 **🌌 次元实验室**。

**单主程序（`AntigravityTools.exe`）、单系统托盘总控菜单、单文件一体化安装器（`Antigravity-Tools-Setup-0.7.3-x64.exe`），全程默认零修改 `app.asar`、零破除宿主 CSP。非 Google 官方产品。**

<p align="center"><img src="assets/brand/app-icon-256.png" width="128" alt="Antigravity-tools 图标"></p>

## 🌈 实机效果展示（v0.7.3）

<p align="center"><img src="docs/images/showcase-workspace-live.jpg" width="900" alt="Antigravity 工作区壁纸全透、Google 彩色流光输入框与双桌宠实机效果"></p>
<p align="center"><em>Antigravity 真实工作区效果：壁纸全透清晰呈现，AI 回复卡片采用温和磨砂玻璃，底部输入框环绕 Google 四色流光光晕，星语猫娘与哈基米双宠同屏伴跑并实时显示上下文进度与生成速率</em></p>

<p align="center"><img src="docs/images/showcase-hub-ui-colors.jpg" width="900" alt="Antigravity-tools 11 舱室主控台、UI 配色与实时工作台预览"></p>
<p align="center"><em>11 舱室一体化主控中枢：15 套深浅自动跟随配色、支持低至 0% 不透明度零模糊的组件调节、顶部「RTS 甲板」微缩条以及右侧实时工作台预览</em></p>

<p align="center"><img src="docs/images/showcase-settings-i18n.jpg" width="900" alt="Antigravity Settings 全设置页与说明注释四语实时汉化"></p>
<p align="center"><em>Antigravity 原生 Settings 深度汉化：完整覆盖通用、应用程序、外观、快捷键、模型配额、浏览器与说明注释，同时严格保留 Antigravity / Turbo / 模型名等专有名词</em></p>

## 🆕 v0.5.6 新功能与体验升级详解

1. **🔍 Settings 全设置页与说明注释深度翻译（保留专有名词）**
   - 除主界面导航与配额弹窗外，完整覆盖 **通用 / 应用程序 / 外观 / 快捷键列表 / 通知 / 模型配额（含 `Orchestrator`、`Five Hour Limit Remaining`、`Claude and GPT models` 与双句动态重置倒计时） / 浏览器** 等全部设置页面标题、按钮、下拉选项与辅助说明注释，并支持「简体中文 / 繁體中文 / 日语 / 韩语」实时切换。
   - 修正 `"Background"` 在外观设置中的误译（改译 `"背景"`），并专门放开 `[role='dialog']`、`[data-testid*='settings']`、`[aria-label*='Settings']` 区域内的注释段落翻译；同时自动保留 `Antigravity`、`Google Sans`、`Turbo`、`Gemini`、`Claude`、`GPT`、`Google AI Ultra` 等专有名词不被篡改。
2. **💎 工作区壁纸全透 & 尊重 `0%` 不透明度零模糊**
   - 启用壁纸后，UI 主题色仅作用于左侧边栏与顶部栏；项目工作区背景、欢迎页与无用空白表单外框自动设为 **100% 全透**，仅对用户提示词输入框与 AI 回复卡片保留磨砂玻璃质感，告别壁纸被整面糊住的问题。
   - 拾色器「侧边栏 / 对话输入框 / AI 回复卡片」不透明度下限全部下调至 **`0%`**：设为 `0%` 时彻底无底色且 `backdrop-filter: none`，完整尊重你的透视偏好，任何位置都不会被强行模糊。
3. **🎯 CDP 级安全追加与覆盖填入（防破坏草稿）**
   - 所有提示词卡片、炼金合体技与 RTS 重构指令在写入前均先检测 Antigravity 输入框是否已有未发送内容；若输入框非空，主控台与 `✦` 浮层（均已适配浅色/深色模式）会弹出确认窗。
   - 当选择「➕ 追加到末尾」或「⚠ 覆盖原内容」时，`theme.cjs` 与 `HostController` 会联合执行精确选区定位、合成粘贴事件与 Chromium DevTools Protocol（`Input.dispatchKeyEvent` + `Input.insertText`）多级注入，并在写入后回读校验富文本编辑器内容，确保真实落框；异常断开时自动安全兜底复制到剪贴板。
4. **🐾 星语猫娘防遮挡任务栏、永久停靠锁定 & 5~10 分钟轻度移动**
   - 通过 `clampRectToWorkArea()` 在多显示器与最大化宿主窗口模式下严格裁切到 Windows 任务栏上方 `workArea`，彻底避免桌宠沉入底部任务栏下面。
   - 主控台「🐾 双桌宠管理」、独立设置窗与系统托盘同步提供 **「📌 永久停靠左下」「📌 永久停靠右下」「🔓 取消停靠」**：开启停靠锁定后，桌宠将稳固停靠在指定角落不再乱跑、漫游或躲避；点击「取消停靠」后，则恢复每 **5~10 分钟** 随机轻度移动一次，伴随但不打扰。
5. **🌌 BetterGravity 增强页、Google 流光输入框与次元实验室 5 大宇宙**
   - 主控台左侧提供独立 **「✨ BetterGravity 增强」** 舱室（内置 MIT 协议 `Catppuccin Turbo` / `Midnight` 热重载 `.css` 引擎、Willow 宽屏阅读/窄滚动条精修、右侧对话时间线导轨、`✦` 快捷导出与本机思考秒表）；项目输入框四周新增 **Google 四色 / Gemini 星紫青 / 全息棱镜流光光晕**。
   - **「🌌 次元实验室」** 包含双形态赛博像素事务所 RTS 指挥部（主控台安全派发）、GPU 护眼物理结界（星尘连击 + EVA 红线警报 + `/compact` 黑洞动画）、双宠跨屏抛球与 24 条静默漫画气泡、0-Token Three.js 3D 代码星系（支持 15 秒生长大片导出）以及星尘账本 & 24 件 10 抽保底星际扭蛋机（4 槽下拉即选即穿）。

## ✨ 核心功能概览（v0.5.6）

### 1. 11 舱室统一主控中枢与单托盘总控 (`src-hub`)
- **11 分栏一体化控制中心**：集成「🖼 壁纸与视频」「🎨 UI 配色与主题」「✨ BetterGravity 增强」「💬 欢迎语定制」「🔤 全局字体」「🌐 全局翻译」「⚡ 会话增强」「🌌 次元实验室」「📊 上下文与配额」「🐾 双桌宠管理」「⚙ 连接与系统」十一大舱室，右侧配备「实时工作台预览」（支持欢迎页 / 对话页 / 纯壁纸、深浅主题与输入框流光即时预览）。
- **单主程序 + 单系统托盘总控**：统一托管织梦皮肤、星语猫娘、哈基米桌宠及全部实验室悬浮沙盘；所有进阶与实验能力均独立受控，关闭即瞬间无痕还原。

### 2. 多格式动图与视频混排流式壁纸 (`Antigravity-Dream-Skin`)
<p align="center"><img src="Antigravity-Dream-Skin/assets/wallpapers/gemini-character-sheet-v1/wallpaper.png" width="900" alt="Gemini 蓝紫设定集壁纸"></p>

- **全格式本地导入与文件夹轮播**：支持 `PNG / JPG / JPEG / WebP / GIF / AVIF`（≤ 50 MB）与 `MP4 / WebM / MOV / M4V`（≤ 500 MB），通过文件头魔数校验，缺损自动跳过回退。
- **本机 HTTP 206 流式播放 + CSP 分块兜底**：内置仅绑定 `127.0.0.1` 的 `LoopbackMediaServer`（256 位随机鉴权 Token + Range 分段流），支持视频播完切换与定时轮换、音量调节、窗口隐藏自动暂停省电。

### 3. 15 套深浅双色预设 + 便携 `.css` 热重载主题 + Willow 精修
- **15 套精选深浅双色板**：除星梦蓝紫、赛博霓虹青、樱花云雾粉、森灵翡翠绿外，内置**玫瑰 `#9f6172`、琥珀 `#f0a050`、浅蓝色 `#87CEEB`、桃色 `#FFCBA4`、卡其色 `#C3B091`、焦糖色 `#C68E17`、咖啡色 `#4E312D`、草绿色 `#7CFC00`、蓝晶色 `#7FFFD4`、天蓝色 `#A0D8EF`、薰衣草色 `#B57EDC`**，同步覆盖宿主 **23 个原生 `:root` Token**，并在切换 Dark / Light 时无延迟跟随、关闭 100% 无损恢复原优先级。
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

## 📦 Windows 一键安装（推荐 · v0.7.3）

请前往 [Releases v0.7.3 发布页](https://github.com/hoshinohatsuka/Antigravity-Tools/releases/tag/v0.7.3)（或本地构建产物目录 `dist/installers/`）获取一体化安装包：

- `Antigravity-Tools-Setup-0.7.3-x64.exe`：单文件 Windows x64 安装包（内含锁定版 Electron 45 运行时，完整集成 13 舱室主控台、Pro/Dream 双轨预设、Dream Skin、BetterGravity 增强页、四款开源字体、Claude Code Desktop / 星梦预设、Gemini 元素周期表模型选择器、次元实验室各宇宙、星语猫娘、哈基米桌宠及可选同步安装的 `/hachimi` Antigravity 插件，无需额外安装 Node.js 或 Python）。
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
npm test                   # 运行全部 211+ 核心单元测试
npm run build:icons        # 基于 assets/brand/antigravity-tools-source.jpg 重建多帧 .ico 图标
npm run build:installers   # 构建一体化安装包 dist/installers/Antigravity-Tools-Setup-0.7.3-x64.exe
npm run verify:installers  # 无头隔离沙箱实机校验（安装/启动 13 舱室主控台/切换预览/哈基米端口/卸载）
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

- **隐私与零侵入承诺**：绝不修改 Antigravity 官方安装包或 `app.asar`，绝不禁用全局 CSP (`Page.setBypassCSP`)，绝不侵入宿主原生 `Settings` 弹窗，绝不开启麦克风监听或外发 Discord 状态，绝不开启任何局域网遥控监听端口；任何重构或提示词派发前必先检测项目输入框内容以防误覆盖。
- **全局快捷键**：`Ctrl+Alt+G` 唤回星语猫娘，`Ctrl+Alt+Shift+G` 一键解除猫娘鼠标穿透，`Alt+Shift+W` 切换哈基米穿透锁。

---

## 📂 目录结构

```text
src-hub/                   Antigravity-tools 11 舱室主控台（含独立 BetterGravity 增强页）、单托盘服务与工作台预览
src-labs/                  次元实验室独立沙盘（像素事务所 RTS 悬浮沙盘、3D 代码星系悬浮窗、双宠抛球层）
Antigravity-Cat-Widget/    星语猫娘桌宠、陪伴状态秒表、光环/微缩家具挂件层、配额倒计时与多日账本
Antigravity-Dream-Skin/    流式动图/视频壁纸、15 套配色、.css 主题热重载、全局字体、设置页全量四语翻译、输入框谷歌彩色光晕与 GPU 护眼结界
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
