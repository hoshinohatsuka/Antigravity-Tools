# Antigravity-tools (v0.4.1)

**改造你的 Antigravity** —— 一站式 Antigravity 工作台界面定制、多格式动图/视频壁纸、深浅色自动跟随双套 UI 拾色器、新建项目欢迎语轮换、零 Python 实时上下文监控、配额重置倒计时与**双桌宠同屏中枢**（星语猫娘 + 哈基米桌宠）。

**单主程序（`AntigravityTools.exe`）、单系统托盘总控菜单、单文件一体化安装器（`Antigravity-Tools-Setup-0.4.1-x64.exe`），双桌宠默认一左一右同屏共存。非 Google 官方产品。**

<p align="center"><img src="assets/brand/app-icon-256.png" width="128" alt="Antigravity-tools 图标"></p>

## ✨ 核心功能概览

### 1. 统一主控中枢与单托盘管理 (`src-hub`)
- **6 分栏一体化控制中心**：集成「壁纸与媒介」「界面配色」「欢迎语」「上下文监控」「双桌宠联动」「连接与系统」六大面板，右侧提供「实时工作台预览」（支持「欢迎页 / 对话页 / 纯壁纸」与深/浅主题即时切换预览）。
- **单主程序 + 单系统托盘总控**：主进程统一托管皮肤引擎、星语猫娘挂件与哈基米桌宠，可独立启用/隐藏任意组件；双桌宠默认分居工作台左下与右下同屏共存。
- **品牌焕新与无损迁移**：启用全新几何线框 `A` + 彩虹扳手光球 Win11 圆角徽章图标；首次启动自动从旧版 `~/.antigravity-dream-skin`、`~/.antigravity-cat-widget`、`~/.agy-whale-pet` 无损迁移设置、壁纸列表与 90 天用量账本至 `~/.antigravity-tools`。

### 2. 多格式动图与视频混排壁纸 (`Antigravity-Dream-Skin`)
<p align="center"><img src="Antigravity-Dream-Skin/assets/wallpapers/gemini-character-sheet-v1/wallpaper.png" width="900" alt="Gemini 蓝紫设定集壁纸"></p>

- **全格式本地导入与文件夹轮播**：支持 `PNG / JPG / JPEG / WebP / GIF / AVIF`（单文件 ≤ 50 MB）与 `MP4 / WebM / MOV / M4V`（单文件 ≤ 500 MB），支持多文件导入或扫描整文件夹；通过魔数/头信息校验，缺损条目自动跳过并安全回退。
- **本机流式播放 + CSP 分块兜底**：新增本机回环 `LoopbackMediaServer`（仅监听 `127.0.0.1`、256 位随机 Token 鉴权 + HTTP `206` Range 分段流式播放，不启用全局 `Page.setBypassCSP`），并在极端受限 CSP 环境下提供按 3 MB 分块注入宿主 `Blob` 的兼容兜底。
- **图文视频混排与智能省电**：支持「视频播完自动切下一项」与「统一按定时轮换」两种混排模式（1–240 分钟可调、顺序/随机切换）；视频默认静音并支持音量滑块、窗口最小化/隐藏自动暂停播放以节省 GPU，且完整保留透明度、遮罩、缩放（100%–200%）与拖拽定位微调。

### 3. 深浅色自动跟随与双套 6 组件 UI 拾色器
- **宿主深浅色实时同步**：`theme.cjs` 实时监听 Antigravity 宿主 `<html>` / `<body>` 主题类与属性及系统 `prefers-color-scheme`，在 Antigravity 内切换 Dark / Light 模式时自动无延迟切换对应配色方案。
- **双套 6 组件精准定制**：内置 4 套主题预设，支持分别独立配置深色主题与浅色主题的 6 大界面区域颜色及透明度：**侧边栏/顶栏**、**工作区画布**、**对话输入框毛玻璃**、**AI 回复阅读卡片**、**强调色/高亮**与**可选全局界面文字**。
- **幂等可逆且不破环编辑器高亮**：在宿主 DOM 应用样式前拍摄原始样式/属性快照，确保多次切色不污染原值、关闭即 100% 无损还原；真实代码编辑器（`.monaco-editor`）与终端（`.xterm`）保持独立保护背景与原汁原味的语法高亮。

### 4. 新建项目欢迎语自定义与轮换
- 自动识别 Antigravity 新项目/新会话界面欢迎语区域（如 `Good to see you, ...`、`Hey, ... what should we build today?`）。
- 支持添加多条自定义欢迎语料，支持顺序或随机轮换，支持动态占位符 `{user}`（自动提取宿主用户名）与 `{time}`（按时段问候语），独立开关控制，关闭即无损还原原始文本。

### 5. 零 Python 实时上下文监控 & 高保真压缩助手 (`shared/context-monitor.cjs`)
- **内置 SQLite 直读，无需 Python**：基于 Electron 45 / Node 24 内置 `node:sqlite` 直接只读解析本机 Antigravity 会话库 `gen_metadata` 与 `steps`（结合 `transcript_full.jsonl` 模型标签与缓存命中率），实时显示当前精确**已用 Token / 当前工作窗口上限**（并标注 Gemini 2.5 / 3 / 4 原生 1M 上下文与历史 1.5 Pro 2M 说明，以及 `/compact` 检查点后的瞬时重置）。
- **挂件气泡集成与高保真压缩模板**：在星语猫娘气泡新增「当前上下文」进度页与标题栏 `CTX XX%` 状态角标，支持 70%（琥珀提醒）/ 85%（玫红预警）自动提示，并提供一键复制五段式高保真 `/compact` 压缩指令（支持自定义模板）。

### 6. 星语猫娘 · Cat Widget (`Antigravity-Cat-Widget`)
<p align="center"><img src="docs/images/widget-quota.png" width="300" alt="桌宠额度气泡演示"></p>

*(演示图中的 14% / 68% 为隔离测试数据，不代表公开账号额度)*

- **交互半身桌宠**：按压弹性回弹、拖拽定位、左右下角智能吸附、尺寸缩放（140–360 px）、桌面/宿主页内跟随、置顶与鼠标穿透切换（`Ctrl+Alt+G` 唤回，`Ctrl+Alt+Shift+G` 解除穿透）；含 96 句傲娇/状态/彩蛋台词与 4 套 8 段许可音效。
- **双通道配额读取与重置倒计时**：通过本机已登录宿主的内部后台接口及 Language Server RPC 双通道兜底，实时提取 **Gemini Models 5 小时 / 1 周配额剩余比例及重置倒计时**，每 30 秒高对比度刷新；低于 30% 显示琥珀色、低于 10% 显示玫红色。
- **90 天本地用量账本与第 5 页多日统计**：按会话和模型步骤去重累计用量（不保存聊天正文），支持开启「多日用量统计页」查看 1–90 天任意连续区间的历史统计（含严格日历校验与字段缺失标记），并在最近步骤页面追踪明细。

### 7. 哈基米桌宠 · Hachimi Pet (`Antigravity-Hachimi-Pet`)
- **物理骨骼与多配色星瞳猫娘**：提供 8 套配色（支持按模型自动匹配或手动切换）的 2D 物理骨骼猫娘 HUD，内置呼吸、眨眼、拖拽、鼠标凝视、摸头/戳击互动与语音交互。
- **`/swarm` 多子代理编队 & Hooks/MCP 联动**：实时监听对话转录与子代理创建/销毁状态，多代理协作时分身天降陪跑、完成后退场或进入休眠；内置 MCP 工具（`hachimi_pet_notify`）与 Antigravity Hooks（支持通过一体化安装器一键同步至 `~/.gemini/config/plugins/hachimi-pet`）。

---

## 📦 Windows 一键安装（推荐 · v0.4.1）

请前往 [Releases v0.4.1 发布页](https://github.com/hoshinohatsuka/Antigravity-Tools/releases/tag/v0.4.1) 下载一体化安装包：

- `Antigravity-Tools-Setup-0.4.1-x64.exe`：单文件 Windows x64 安装包（内含锁定版 Electron 45 运行时，同时集成 `Antigravity-tools` 主控台、Dream Skin 引擎、Cat Widget、Hachimi Pet 以及可选同步安装的 `/hachimi` Antigravity 插件，无需额外安装 Node.js 或 Python）。
- `SHA256SUMS.txt`：安装包的 SHA-256 校验值清单。

### 安装向导与系统需求
- **运行环境**：Windows 10 / 11 x64 与系统自带 .NET Framework 4.x（当前主要实机宿主适配基线为 Antigravity 2.28.0 / 2.34.x；安装到当前用户目录，无需管理员权限）。
- **安装可选配置**：
  - **同时部署哈基米 Antigravity 插件 (`/hachimi`)**：可选将 Hooks / MCP / 技能插件同步至 `%USERPROFILE%\.gemini\config\plugins\hachimi-pet`。
  - **安装后自动配置 Antigravity 本机连接（推荐）**：自动定位宿主并为可识别的当前用户快捷方式备份原文件后追加仅限 `127.0.0.1` 的动态调试参数，创建桌面 **「Antigravity（星语连接）」** 快捷方式，不修改 Antigravity 安装目录文件。
  - **开机自动启动 / 打开 Antigravity 时联动启动**：均支持安装时按需勾选，或随后随时在开始菜单 **「启动设置」** 中开关与卸载清理。
- **安全与卸载提示**：安装包目前未购置商业代码签名，Windows SmartScreen 可能提示未知发布者，请下载前核对 `SHA256SUMS.txt`。可通过「Windows 设置 → 应用」或开始菜单卸载入口一键卸载（保留用户个人配置与用量账本）。详细构建与卸载说明见 [安装说明](docs/INSTALLERS.md)。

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
npm test                   # 运行全部 91 项核心单元测试（账本/迁移/上下文/皮肤/安全/协同）
npm run build:icons        # 基于 assets/brand/antigravity-tools-source.jpg 重建多帧 .ico 图标
npm run build:installers   # 构建一体化安装包 dist/installers/Antigravity-Tools-Setup-<ver>-x64.exe
npm run verify:installers  # 无头隔离沙箱实机校验（安装/启动主控台/切换预览/哈基米端口/卸载）
npm run verify:runtime     # 运行隔离 Electron 与 Edge 运行时回归检查（需本机 Edge）
npm run install:hachimi-plugin # 单独同步 /hachimi 插件到 ~/.gemini/config/plugins/hachimi-pet
```

> 亦可单独运行或调试子模块：`npm run start:widget`、`npm run start:skin`、`npm run start:hachimi`，或直接双击根目录 `启动 Antigravity-tools.cmd`。

---

## ⚙️ 配置路径、快捷键与隐私边界

| 数据内容 | 本机存储位置 |
| --- | --- |
| 统一配置、皮肤/双套颜色、欢迎语、90 天用量账本与缓存 | `%USERPROFILE%\.antigravity-tools\` |
| 旧版数据无损迁移来源（首次只读复制，不删除原文件） | `%USERPROFILE%\.antigravity-dream-skin\`、`~/.antigravity-cat-widget\`、`~/.agy-whale-pet\` |
| Antigravity 对话数据库与日志（只读解析上下文/用量） | `%USERPROFILE%\.gemini\antigravity\conversations\`、`brain\` |
| 宿主连接快捷方式原始备份与守护日志 | `%LOCALAPPDATA%\AntigravityStarSuite\HostConnection\` |

- **隐私与零侵入承诺**：绝不修改 Antigravity 官方安装包或 `app.asar`，绝不禁用全局 CSP (`Page.setBypassCSP`)，本机回环媒体服务与桥接服务严格绑定 `127.0.0.1` 且带随机会话鉴权/Origin 校验；不上传任何对话正文、API Key 或登录凭据。
- **全局快捷键**：`Ctrl+Alt+G` 唤回桌宠挂件，`Ctrl+Alt+Shift+G` 一键取消鼠标穿透。

---

## 📂 目录结构

```text
src-hub/                   Antigravity-tools 合一主控台、单托盘服务、数据迁移与工作台实时预览
Antigravity-Cat-Widget/    星语猫娘桌宠、多日用量账本、双通道配额倒计时与气泡界面
Antigravity-Dream-Skin/    动图/视频壁纸渲染引擎、本机 Range 流媒体服务、双套拾色器与欢迎语注入
Antigravity-Hachimi-Pet/   哈基米物理骨骼桌宠、Electron/WebView2 桥接壳与 /hachimi 插件包
shared/                    零 Python 上下文监控、CDP 宿主通信、连接守护与多宠协调器
assets/brand/              Antigravity-tools 品牌多帧 .ico 与高分辨率徽章图标资源
tools/                     一体化安装器构建、C# 启动器、多帧图标生成器与隔离沙箱验证
```

---

## 🙏 灵感来源与特别致谢（Inspiration & Acknowledgements）

**Antigravity-tools** 的诞生站在优秀开源社区项目的肩膀上，在此向以下核心灵感来源与原项目作者致以诚挚的感谢：

1. **[Monokumakuki/Antigravity-Star-Suite](https://github.com/Monokumakuki/Antigravity-Star-Suite)**  
   由衷感谢 **Monokumakuki** 开源的 `Antigravity-Star-Suite`！本项目的整体宿主无侵入改造思路、星语猫娘挂件（`Antigravity-Cat-Widget`）、织梦壁纸引擎（`Antigravity-Dream-Skin`）、本机 CDP 后台配额抓取逻辑以及 C# Windows 安装器与宿主自愈架构，均源自 `Antigravity-Star-Suite` 的优秀设计与扎实工程实践。
2. **[hwt675217/hachimi-pet](https://github.com/hwt675217/hachimi-pet)**  
   由衷感谢 **hwt675217** 开源的 `hachimi-pet`！哈基米星瞳猫娘物理骨骼 HUD、丝滑的多状态与摸头物理反馈、`/swarm` 多子代理天降陪伴以及面向 Antigravity 的 Hooks / MCP 生态设计，为本项目带来了双宠同屏共舞的灵感与核心体验。

### 其他上游项目与第三方致谢
- 交互、视觉与产品灵感同时得益于 [codex-maid-widget](https://github.com/Feeesack/codex-maid-widget) 与 [DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget)。
- 第三方许可与完整归属声明见 [NOTICE.md](NOTICE.md)、[ASSETS.md](ASSETS.md) 与 [Antigravity-Hachimi-Pet/plugin/THIRD_PARTY_NOTICES.md](Antigravity-Hachimi-Pet/plugin/THIRD_PARTY_NOTICES.md)（含 Kenney 音效、`ws`、Microsoft WebView2 SDK 与词典组件等）。

---

## 📄 开源许可（License）

因合入了以 **AGPL-3.0-or-later** 开源的 `hachimi-pet` 核心源码与资源，整个组合项目 **Antigravity-tools**（自 v0.3.0 起）依据 **[GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later)](LICENSE)** 分发。  
原 `Antigravity-Star-Suite`（v0.1.x–v0.2.x）的 MIT 版权声明及第三方组件归属完整保留于 [NOTICE.md](NOTICE.md)。**AGPL 不额外授予 Google / Gemini 商标权**，美术资产范围与使用限制详见 [ASSETS.md](ASSETS.md)。
