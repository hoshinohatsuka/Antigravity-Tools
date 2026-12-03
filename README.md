# Antigravity-tools (v0.5.0)

**改造你的 Antigravity** —— 一站式 Antigravity 零侵入工作台深度定制套件：多格式动图/视频流式壁纸、15 套深浅自动跟随 UI 配色、便携 `.css`/文件夹热重载主题引擎、全局美学字体、四语实时界面翻译、会话时间线与导出、小丑牌 3D 全息闪卡合体、零 Python 实时上下文监控、**双桌宠同屏中枢**（星语猫娘 + 哈基米桌宠）以及 **🌌 次元实验室（6 大跨次元极客沙盘）**。

**单主程序（`AntigravityTools.exe`）、单系统托盘总控菜单、单文件一体化安装器（`Antigravity-Tools-Setup-0.5.0-x64.exe`），双桌宠默认一左一右同屏共存。全程零修改 `app.asar`、零破除宿主 CSP。非 Google 官方产品。**

<p align="center"><img src="assets/brand/app-icon-256.png" width="128" alt="Antigravity-tools 图标"></p>

## ✨ 核心功能概览（v0.5.0）

### 1. 10 舱室统一主控中枢与单托盘总控 (`src-hub`)
- **10 分栏一体化控制中心**：集成「🖼 壁纸与视频」「🎨 UI 配色与主题」「💬 欢迎语定制」「🔤 全局字体」「🌐 全局翻译」「⚡ 会话增强」「🌌 次元实验室」「📊 上下文与配额」「🐾 双桌宠管理」「⚙ 连接与系统」十大舱室，右侧配备「实时工作台预览」（支持欢迎页 / 对话页 / 纯壁纸与深浅主题即时预览）。
- **单主程序 + 单系统托盘总控**：统一托管织梦皮肤、星语猫娘、哈基米桌宠及全部实验室悬浮沙盘；所有进阶与实验能力均独立受控，关闭即瞬间无痕还原。

### 2. 多格式动图与视频混排流式壁纸 (`Antigravity-Dream-Skin`)
<p align="center"><img src="Antigravity-Dream-Skin/assets/wallpapers/gemini-character-sheet-v1/wallpaper.png" width="900" alt="Gemini 蓝紫设定集壁纸"></p>

- **全格式本地导入与文件夹轮播**：支持 `PNG / JPG / JPEG / WebP / GIF / AVIF`（≤ 50 MB）与 `MP4 / WebM / MOV / M4V`（≤ 500 MB），通过文件头魔数校验，缺损自动跳过回退。
- **本机 HTTP 206 流式播放 + CSP 分块兜底**：内置仅绑定 `127.0.0.1` 的 `LoopbackMediaServer`（256 位随机鉴权 Token + Range 分段流），支持视频播完切换与定时轮换、音量调节、窗口隐藏自动暂停省电。

### 3. 15 套深浅双色预设 + 便携 `.css` 热重载主题 + Willow 精修
- **15 套精选深浅双色板**：除星梦蓝紫、赛博霓虹青、樱花云雾粉、森灵翡翠绿外，内置**玫瑰 `#9f6172`、琥珀 `#f0a050`、浅蓝色 `#87CEEB`、桃色 `#FFCBA4`、卡其色 `#C3B091`、焦糖色 `#C68E17`、咖啡色 `#4E312D`、草绿色 `#7CFC00`、蓝晶色 `#7FFFD4`、天蓝色 `#A0D8EF`、薰衣草色 `#B57EDC`**，同步覆盖宿主 **23 个原生 `:root` Token**，并在切换 Dark / Light 时无延迟跟随、关闭 100% 无损恢复原优先级。
- **便携 `.css` / 文件夹主题引擎（热重载）**：内置 MIT 协议的 `Catppuccin Turbo` 与 `Midnight`，支持拖入 `.css` 或导入含本地 `@import` 与内联资源的主题文件夹，磁盘保存自动实时热重载（纯离线安全，自动剥离远程外链）。
- **Willow 工作台细节精修 & 零 `:has()` 极速流式性能**：支持自定义对话阅读区最大宽度（`640px–1800px`）、窗口顶部 2px 主题流光线、细腻窄滚动条与选中高亮；重构 DOM 扫描为「先只读测量、后批量写入」并彻底清零 `:has()` 选择器，流式输出丝滑零掉帧。

### 4. 全局美学字体引擎 & 四语实时界面翻译
- **内置免安装开源字体 + 本地字体分块注入**：随包内置霞鹜新晰黑、霞鹜漫黑、得意黑、JetBrains Mono 四款 SIL OFL 字体，并支持选择任意本地 `.ttf / .otf / .woff2` 字体零拷贝分块注入宿主；默认自动保护 Codicon / SVG 图标与代码编辑器等宽字体不乱码。
- **全局四语实时界面翻译**：针对 Antigravity 仅英文界面的痛点，内置 450+ 核心词条与动态正则，实时将导航栏、弹窗、状态胶囊与提示翻译为 **简体中文、繁體中文、日文（日本語）、韩语（한국어）**，支持用户自定义术语词表覆盖，自动跳过代码块与对话正文，关闭瞬间还原英文原版。

### 5. ⚡ 净室会话增强三件套 & 🃏 小丑牌 3D 全息法术合体
- **长对话右侧时间线跳转导轨 & 输入框快捷浮层 (`✦`)**：开启后在聊天视口右侧生成圆点导轨（悬停预览摘要、点击平滑定位），并在输入框旁提供可开关快捷按钮（绝不污染宿主原生 `Settings` 弹窗）。
- **一键导出 Markdown / JSON 战报**：结合本机完整 `transcript_full.jsonl` 日志与页面可见轮次，一键导出结构化 `.md` 或 `.json`（可选是否包含 `Thinking` 思考链与工具调用）。
- **小丑牌 3D 全息法术手牌 & 炼金合体阵**：提示词卡片支持鼠标跟随 3D 视差倾角与 **棱镜幻彩（Polychrome）/ 暗物质负片（Negative）/ 皇家鎏金（Gold）/ 星钻镭射（Holo）** 四种全息闪膜；勾选 2~3 张手牌即可发动 **「✦ 超必杀炼金合体」** 生成结构化复合契约直接填入 Antigravity 输入框！

### 6. 🌌 次元实验室（Cyber Labs · 6 大无边界极客宇宙，默认全关按需开启）
- **🪐 宇宙一 · 双形态赛博像素事务所 / RTS 星际指挥部**：平时是屏幕顶部不挡代码的 `420×74`「透明微缩星舰甲板条」，点击展开 `860×560` 等距 2.5D 像素事务所大地图！目录化作发光像素建筑，Agent 读写文件时像素猫娘跑腿施工，测试报错建筑冒烟起火、消防猫娘冲刺扑救；支持**左键拉绿框选兵 + 右键点击目录建筑弹出战术轮盘**，生成目录级重构指令安全填入宿主输入框（待你回车确认）。
- **🌈 宇宙三 · 护眼 GPU 物理结界**：打字与流式输出迸发星尘粒子与右上角 `COMBO / SUPER / HYPER` 连击徽章；上下文 ≥85% 或异常时视口边缘浮现 **《EVA》蜂巢六边形呼吸警报**；执行 `/compact` 时视口中央上演 **1.8 秒黑洞引力坍缩奇点动画**；中央阅读与代码区 100% 透亮不糊字，切到后台瞬间 **0% GPU 休眠**。
- **🐾 宇宙五 · 双桌宠跨窗跑酷让路 + 静默俏皮漫画气泡**：支持顺滚动条攀爬巡视、双桌宠跨屏幕抛接发光代码毛线球（`🧶` 抛物线星尘尾迹），遇到鼠标靠近 `90px` 内**自动害羞闪避绝不挡点击**；内置 24 条高情绪价值俏皮台词，**严格采用纯文字漫画气泡呈现（零 TTS 发声、零麦克风监听）**，与有声视频壁纸 100% 零音轨冲突。
- **🌌 宇宙六 · 0-Token Three.js 3D 代码星系引力沙盘 + 15s 生长大片**：开启前严格执行算力/Token 风险二次确认门禁；召唤独立悬浮窗展示活体 Three.js 3D 代码星球（文件=恒星、`import/require`=引力航线、Git 高频修改=搏动高温红巨星，实时读写发射金色脉冲激光，**底层纯本机静态解析实际消耗 0 个大模型 Token**），并支持一键录制导出带今夜战报水印的 **15 秒 1080p 高清短视频（`.webm`/`.mp4`）**。
- **🃏 宇宙七 · 星尘账本 & 24 件三合一星际扭蛋机**：完成推理、达成 ≥80% 缓存命中、执行 `/compact` 或触发 50 连击自动掉落星尘（初始赠 `200 ✦`）；10 抽必出 SR/SSR 保底，抽取并自由穿戴 **8 款双宠悬浮光环王冠 + 8 款桌边微缩像素家具 + 8 款传奇闪卡贴膜与搞怪勋章**。
- **📱 宇宙八 · 手机扫码 LCARS 星舰战术副屏 + OpenRGB 键盘神光同步**：内置零依赖离线二维码引擎，限定局域网 RFC1918 私网 IP + 256-bit 动态令牌（支持一键重置踢出设备），手机横屏零装 App 扫码化身《星际迷航》LCARS 控制台，亲手拍下带手机震动的 4 枚巨型红钮（🚨紧急压缩 / 🐾远程抛球 / 📝导出战报 / 🛡️开关结界）；同时内置原生 `OpenRGB (127.0.0.1:6742)` 协议客户端让实体机械键盘随思考/全绿/告警同步流淌神光！

### 7. 📊 零 Python 上下文监控 & 🐾 星语猫娘 + 哈基米双桌宠同屏
<p align="center"><img src="docs/images/widget-quota.png" width="300" alt="桌宠额度气泡演示"></p>

*(演示图中的 14% / 68% 为隔离测试数据，不代表公开账号额度)*

- **内置 `node:sqlite` 上下文直读**：实时显示精确已用 Token / 工作窗口上限、5 小时与 1 周配额剩余比例及重置倒计时、90 天本地去重账本与一键五段高保真 `/compact` 压缩模板。
- **星语猫娘实时陪伴秒表胶囊 & 哈基米 `/swarm` 编队联动**：猫娘气泡顶栏常驻实时思考/空闲读秒胶囊（如 `⚡ 01:24`）与「陪伴状态」专属页（零 Discord 外发）；哈基米物理骨骼猫娘支持 8 套配色与 `/swarm` 多子代理天降陪跑。

---

## 📦 Windows 一键安装（推荐 · v0.5.0）

请前往 [Releases v0.5.0 发布页](https://github.com/hoshinohatsuka/Antigravity-Tools/releases/tag/v0.5.0)（或本地构建产物目录 `dist/installers/`）获取一体化安装包：

- `Antigravity-Tools-Setup-0.5.0-x64.exe`：单文件 Windows x64 安装包（内含锁定版 Electron 45 运行时，完整集成 10 舱室主控台、Dream Skin、四款开源字体、双内置 `.css` 主题、次元实验室 6 大宇宙、星语猫娘、哈基米桌宠及可选同步安装的 `/hachimi` Antigravity 插件，无需额外安装 Node.js 或 Python）。
- `SHA256SUMS.txt`：安装包的 SHA-256 校验值清单。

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
npm test                   # 运行全部 118 项核心单元测试（含三大纪元次元实验室、主题/字体/翻译、安全与协同）
npm run build:icons        # 基于 assets/brand/antigravity-tools-source.jpg 重建多帧 .ico 图标
npm run build:installers   # 构建一体化安装包 dist/installers/Antigravity-Tools-Setup-0.5.0-x64.exe
npm run verify:installers  # 无头隔离沙箱实机校验（安装/启动 10 舱室主控台/切换预览/哈基米端口/卸载）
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

- **隐私与零侵入承诺**：绝不修改 Antigravity 官方安装包或 `app.asar`，绝不禁用全局 CSP (`Page.setBypassCSP`)，绝不侵入宿主原生 `Settings` 弹窗，绝不开启麦克风监听或外发 Discord 状态；手机星舰战术副屏默认关闭，开启后严格校验局域网 RFC1918 私网 IP 与 256-bit 随机令牌。
- **全局快捷键**：`Ctrl+Alt+G` 唤回星语猫娘，`Ctrl+Alt+Shift+G` 一键解除猫娘鼠标穿透，`Alt+Shift+W` 切换哈基米穿透锁。

---

## 📂 目录结构

```text
src-hub/                   Antigravity-tools 10 舱室主控台、单托盘服务、数据迁移与工作台实时预览
src-labs/                  次元实验室独立沙盘（像素事务所 RTS、3D 代码星系悬浮窗、双宠抛球层、LCARS 战术副屏）
Antigravity-Cat-Widget/    星语猫娘桌宠、陪伴状态秒表、光环/微缩家具挂件层、配额倒计时与多日账本
Antigravity-Dream-Skin/    流式动图/视频壁纸、15 套配色、.css 主题折叠引擎、全局字体、四语翻译与 GPU 护眼结界
Antigravity-Hachimi-Pet/   哈基米物理骨骼桌宠、Electron/WebView2 桥接壳与 /hachimi 插件包
shared/                    零 Python 上下文监控、事件总线、星尘扭蛋、0-Token 仓库扫描、离线二维码与 OpenRGB 客户端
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
- 交互与创意玩法同时致敬 [codex-maid-widget](https://github.com/Feeesack/codex-maid-widget)、[DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget)、[Three.js](https://github.com/mrdoob/three.js)（MIT）以及霞鹜新晰黑 / 霞鹜漫黑 / 得意黑 / JetBrains Mono 开源字体作者。
- 第三方许可与完整归属声明见 [NOTICE.md](NOTICE.md)、[ASSETS.md](ASSETS.md) 与 [Antigravity-Hachimi-Pet/plugin/THIRD_PARTY_NOTICES.md](Antigravity-Hachimi-Pet/plugin/THIRD_PARTY_NOTICES.md)。

---

## 📄 开源许可（License）

因合入了以 **AGPL-3.0-or-later** 开源的 `hachimi-pet` 核心源码与资源，整个组合项目 **Antigravity-tools**（自 v0.3.0 起）依据 **[GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later)](LICENSE)** 分发。  
原 `Antigravity-Star-Suite`（v0.1.x–v0.2.x）的 MIT 版权声明及第三方组件归属完整保留于 [NOTICE.md](NOTICE.md)。**AGPL 不额外授予 Google / Gemini 商标权**，美术资产范围与使用限制详见 [ASSETS.md](ASSETS.md)。
