# Antigravity-tools (v0.7.9)

> **让你的 Antigravity 炫彩起来吧！**

**改造你的 Antigravity** —— 一站式 Antigravity 零侵入工作台深度定制套件（支持 **Windows x64 / Linux x64 / macOS**）：提供 **⚡ 专注工程模式（Claude Code Desktop 预设、Gemini 元素周期表模型选择器、全链路 Fork v2 分支树 + Worktree、`Alt+K` 命令面板、工程状态细条、隔离索引轮次 Git 检查点）** 与 **✦ 星梦二次元 / 社区主题 / 哈基米星海模式** 多轨一键切换，覆盖多格式动图/视频流式壁纸（内置「星梦设定集」与「普瑞赛斯」、支持裁剪导入、工作区壁纸全透 + 0% 不透明度零模糊）、20 套深浅 UI 配色 + 社区 6 主题 + 哈基米 3 套玻璃材质（Crystal / Velvet / Aurora）与 10 种共鸣纱幕、BetterGravity 增强菜单、全局美学字体、Settings 四语实时翻译、输入框 Google 四色流光与垂直拖动、离线 WebGL2 Horizon Orb、本地定时提示词调度器、零 Python 上下文监控、**六大桌宠同屏共存中枢**与 **🌌 次元实验室**。

**单主程序（`AntigravityTools`）、单系统托盘总控菜单、跨平台便携/安装包分发，全程默认零修改 `app.asar`、零破除宿主 CSP。非 Google 官方产品。**

<p align="center"><img src="assets/brand/app-icon-256.png" width="128" alt="Antigravity-tools 图标"></p>

## 🌈 实机效果展示（v0.7.9）

<p align="center"><img src="docs/images/showcase-multi-pets.png" width="900" alt="Antigravity-tools v0.7.9 六桌宠同屏共存、工作区全透与实机状态浮层"></p>
<p align="center"><em>Antigravity-tools v0.7.9 实机同屏效果：星语猫娘、哈基米、Clawd 物理桌宠、3D 哈基米、哈基米Loop 与星海捣蛋小橘猫多宠同屏伴跑，叠加实时上下文进度、配额窗口与工作区透明壁纸</em></p>

<p align="center"><img src="docs/images/showcase-workspace-live.jpg" width="900" alt="Antigravity 工作区壁纸全透、Google 彩色流光输入框与双桌宠实机效果"></p>
<p align="center"><em>Antigravity 真实工作区效果：壁纸全透清晰呈现，AI 回复卡片采用温和磨砂玻璃，底部输入框环绕 Google 四色流光光晕，桌宠同屏伴跑并实时显示上下文进度与生成速率</em></p>

<p align="center"><img src="docs/images/showcase-hub-ui-colors.jpg" width="900" alt="Antigravity-tools 13 舱室主控台、UI 配色与实时工作台预览"></p>
<p align="center"><em>13 舱室一体化主控中枢：⚡ 工程 (Pro) / ✦ 二次元 (Dream) 双轨模式、20 套深浅自动跟随配色、低至 0% 不透明度零模糊的组件调节以及右侧实时工作台预览</em></p>

<p align="center"><img src="docs/images/showcase-settings-i18n.jpg" width="900" alt="Antigravity Settings 全设置页与说明注释四语实时汉化"></p>
<p align="center"><em>Antigravity 原生 Settings 深度汉化：完整覆盖通用、应用程序、外观、快捷键、模型配额、浏览器与说明注释，同时严格保留 Antigravity / Turbo / 模型名等专有名词</em></p>

## 🆕 v0.7.9 重磅更新与架构升级

1. **⚡ 长会话性能与内存深度治理（v0.7.9）**
   - **共享增量 DOM 观察器 (`__agySharedObserverV1`)**：将宿主内 7+ 个独立的 `document.body { subtree: true }` `MutationObserver` 合并为单路 rAF/180ms 合批调度器（40 次 DOM 变更实测合并为 4 次唤醒）；15,000 节点 DOM 基准下 `maxLongTaskMs = 0`。
   - **脉冲增量读取与资源回收**：`community-pulse-service` 活跃会话改用按字节偏移增量读取（追加读取均值 `0.52 ms`）；`host-quota.cjs` 在真机环境改用定向选择器 + 有界 BFS（不再全页遍历 `body *`）；修复 `host-controller.stop()` 与断连节点、Blob URL、`fs.watch` 句柄清理，补齐高耗 `backdrop-filter` 裁剪。
2. **🎨 社区套件（Community Kit）与哈基米星海主题深度真合并（v0.7.9）**
   - **两大一键工作区预设**：在「🎯 界面预设」新增 **「🌐 社区套件 · Google Prism（社区默认主题）」** 与 **「🌌 哈基米星海 · Crystal（哈基米默认主题）」**，一键配齐主题、壁纸、桌宠与挂件，并自动让位 Dream-Skin 冲突覆盖层（老用户配置零强制修改）。
   - **哈基米玻璃主题全量重写**：基于 Antigravity 真实选择器（`[role="navigation"]`、`.surface-composer`、`.agy-user-bubble-frame`）接入全部 7 张材质铭牌、背景调暗/模糊 (`bgDim` / `bgBlur`)、10 种共鸣纱幕、`#agy-hakimi-specular-layer` 叶节点高光、真锚定 `.surface-composer` 的滑轨哈基米与侧栏水晶碑。
   - **社区主题 CSS 语法重建**：用语法解析器重建平衡版 `community-theme.css`，修复 Pulse 环字段错配、关闭事件与 `Hakimi3D-Pet` 窗口缩放联动。
3. **🐾 六大桌宠同屏总控修复与内容扩充（v0.7.9）**
   - **统一 Hub 托管**：修复启动 Antigravity 时异常拉起独立 `hachimi-pet` 侧车的问题，全部收口由 Hub 主控台统一调度。
   - **Clawd 物理桌宠 (`Antigravity-Physics-Pet`)**：修复鼠标点击拖拽链路并内置原生 `PhysicsDesktopHost.exe` 窗口协调。
   - **星海捣蛋小橘猫 (`Antigravity-MischiefCat-Pet`)**：默认保持温和陪伴模式；新增受控 **「😈 真实抢鼠标」** 开关（`MischiefCursorTug.exe`，最长 2.5s 自动松口且支持反向甩鼠/快捷键瞬时脱困），内置程序员便签扩充至 **69 条**、梗图扩充至 **14 张 WebP**。
   - **内置「普瑞赛斯」壁纸 & 浏览器洞输入框拖拽**：在「🖼 壁纸与视频」内置壁纸库加入「普瑞赛斯」（`priestess-v1`，保留原「星梦设定集」为首次默认）；修复打开内置浏览器时上下拖动提示词输入框失灵的问题。
4. **🚀 跨平台构建与全链路质量护栏（v0.7.9）**
   - 支持 **Windows x64**、**Linux x64**（便携包 `.tar.gz`）与 **macOS（Apple Silicon `arm64` + Intel `x64` `.dmg` / `.zip`）** 构建与自动化分发工作流；主仓 `307` 项单元测试 + `Antigravity-Physics-Pet` `302` 项测试全绿通过。

---

## ✨ 核心功能全景

### 1. 13 舱室统一主控中枢与单托盘总控 (`src-hub`)
- **13 分栏一体化控制中心**：集成「🎯 界面预设」「🖼 壁纸与视频」「🎨 UI 配色与主题」「💬 欢迎语定制」「🔤 全局字体」「✨ BetterGravity 增强」「🧩 17 槽位控件商店」「🌐 全局翻译」「⚡ 会话增强」「📊 上下文与配额」「🐾 桌宠管理」「🌌 次元实验室」「⚙ 连接与系统」十三大舱室，右侧配备「实时工作台预览」（支持 Pro / Dream / 社区 / 哈基米多轨与深浅主题即时预览）。
- **单主程序 + 单系统托盘总控**：统一托管织梦皮肤、6 只桌宠及全部实验室悬浮沙盘；支持 `hostProfiles` 按宿主完整记忆与恢复，关闭即瞬间无痕还原。

### 2. ⚡ 工程 (Pro) 模式、Claude Code Desktop 重构 & 「元素周期表」模型选择器
- **Claude Code Desktop 全画幅结构级重构**：还原浅/深双色画布、左侧栏分段胶囊、工作区/会话面包屑、左对齐提问气泡、紧凑 `+N/-N` 改动摘要行、上下两段式 `↵` 极简输入框与环形上下文占用指示器。
- **Gemini「元素周期表」长按模型选择器**：长按输入框左下角模型按钮 `1.2 秒` 呼出 118 号元素周期表（高亮 `1 H`、`6 C`、`10 Ne`、`18 Ar`、`19 K (Nano Banana)` 等节点），点击即可查看说明并一键切换原生模型。
- **全链路 Fork 对话 v2 + Git Worktree & 隔离检查点**：支持「原样继承 / 省流检查点 / 隔离 Git Worktree」三种分叉策略，基于 `GIT_INDEX_FILE` + `refs/agy-checkpoints/*` 实现零污染轮次快照，`Alt+K` / `Ctrl+Shift+K` 呼出工程命令面板。

### 3. 多格式动图/视频流式壁纸 (`Antigravity-Dream-Skin`)
<p align="center"><img src="Antigravity-Dream-Skin/assets/wallpapers/gemini-character-sheet-v1/wallpaper.png" width="900" alt="Gemini 蓝紫设定集壁纸"></p>

- **内置精品壁纸 + 裁剪导入**：内置「星梦设定集」与「普瑞赛斯」双壁纸；支持 `PNG / JPG / JPEG / WebP / GIF / AVIF`（≤ 50 MB）与 `MP4 / WebM / MOV / M4V`（≤ 500 MB）及导入裁剪，经魔数校验与本机 `127.0.0.1` `LoopbackMediaServer`（256 位随机鉴权 Token + HTTP 206 Range 流 + CSP 分块兜底）流畅播放，隐藏自动暂停省电。

### 4. 20 套深浅双色预设 + 便携 `.css` 热重载 + 全局字体与四语翻译
- **20 套精选双色板 + 社区 6 主题 + 哈基米 3 质感**：覆盖宿主 **23 个原生 `:root` Token**，支持便携 `.css` / 文件夹热重载（内置 `Catppuccin Turbo` 与 `Midnight`）。
- **4 款内置 SIL OFL 开源字体 + Settings 四语实时翻译**：内置霞鹜新晰黑、霞鹜漫黑、得意黑、JetBrains Mono 及任意本地字体分块注入；完整汉化 Antigravity 原生 Settings 全部设置页与说明注释，支持简体中文、繁體中文、日文、韩文即时切换。

### 5. 📊 零 Python 上下文监控 & 🐾 六大桌宠同屏
<p align="center"><img src="docs/images/widget-quota.png" width="300" alt="桌宠额度气泡演示"></p>

*(演示图中的 14% / 68% 为隔离测试数据，不代表公开账号额度)*

- **内置 `node:sqlite` 上下文直读**：实时显示精确已用 Token / 工作窗口上限、5 小时与 1 周配额剩余比例及重置倒计时、90 天本地去重账本与一键五段 `/compact` 模板。
- **六桌宠同屏总控**：
  1. **星语猫娘 (`Antigravity-Cat-Widget`)**：全屏自由拖拽（气泡自动上下翻转）、思考秒表胶囊、配额/统计页与光环家具挂件。
  2. **哈基米骨骼猫娘 (`Antigravity-Hachimi-Pet`)**：`/swarm` 多子代理联动、物理反馈与 Hub 统一托管。
  3. **Clawd 物理桌宠 (`Antigravity-Physics-Pet`)**：物理抛掷、桌面攀爬与点击拖拽。
  4. **3D 哈基米 (`Antigravity-Hakimi3D-Pet`)**：Three.js 3D 交互模型。
  5. **哈基米 Loop (`Antigravity-HakimiLoop-Pet`)**：照料喂食、6 饰品换装、3D 番茄钟、59 彩蛋图鉴与滑轨猫联动。
  6. **星海捣蛋小橘猫 (`Antigravity-MischiefCat-Pet`)**：漫游脚印、4 种玩具、69 条便签、14 张梗图、可选整蛊弹窗与受控「真实抢鼠标」。

### 6. 🌌 次元实验室 & 📱 默认零监听手机互联桥
- **次元实验室**：Google 四色流光输入框、像素事务所 RTS 指挥部、护眼 GPU 物理结界（粒子连击 / EVA 蜂巢警报 / 黑洞 `/compact` 特效）、双宠跨窗抛球、`0-Token` 3D 代码星系沙盘、星尘账本 & 24 件扭蛋机。
- **手机互联 & Cron 调度器**：`28016` 端口与 4 项远程能力默认关闭（Zero Port Listening），按需开启支持双向聊天、SSE 推送与 `ssh -R` 指纹核验反向隧道；内置 5 字段 Cron 定时提示词调度器。

---

## 📦 下载与安装（v0.7.9）

请前往 **[GitHub Releases v0.7.9](https://github.com/hoshinohatsuka/Antigravity-Tools/releases/tag/v0.7.9)**（或国内高速镜像 **[腾讯 CNB Releases](https://cnb.cool/muhestudio/Antigravity-Tools/-/releases)**）下载对应平台包：

| 平台 | 构建产物 | 说明 |
| --- | --- | --- |
| **Windows x64** | `Antigravity-Tools-Setup-0.7.9-x64.exe` | 单文件一体化安装器（含 Electron 45 运行时、`.NET 4.x` 原生辅助与可选 `/hachimi` 插件，无需管理员权限） |
| **Linux x64** | `Antigravity-Tools-0.7.9-linux-x64.tar.gz` | 解压后运行 `./antigravity-tools.sh` 或 `./AntigravityTools`，附 `launch-antigravity-debug.sh` 与 `.desktop` 快捷方式 |
| **macOS (Apple Silicon)** | `Antigravity-Tools-0.7.9-mac-arm64.dmg` / `.zip` | 未做 Apple 公证签名，首次打开请右键 App →「打开」（或在终端执行 `xattr -cr "/Applications/Antigravity Tools.app"`） |
| **macOS (Intel x64)** | `Antigravity-Tools-0.7.9-mac-x64.dmg` / `.zip` | 同上，适用于 Intel 芯片 Mac |

> 详细安装向导与故障排查见 [安装说明](docs/INSTALLERS.md)。

---

## 🛠️ 从源码运行与构建

环境要求：**Node.js 22.13+ 或 Node.js 24+**（推荐 Node 24 LTS）。Windows 构建原生辅助需系统自带 `.NET Framework 4.x` (`csc.exe`)；macOS 打包需在 macOS 环境下运行。

```bash
git clone https://github.com/hoshinohatsuka/Antigravity-Tools.git
cd Antigravity-Tools
npm ci
npm start
```

### 常用开发与构建命令
```powershell
npm test                       # 运行主仓 307 项单元测试
npm run test:physics-pet       # 运行物理桌宠 302 项单元测试
npm run build:native           # (Windows) 编译原生 C# 辅助程序
npm run build:installers       # (Windows) 构建 Antigravity-Tools-Setup-0.7.9-x64.exe
npm run build:linux            # 构建 Linux x64 便携目录 dist/linux-x64/Antigravity-Tools
npm run build:mac              # (macOS) 构建 .app / .zip / .dmg
npm run bench:dom              # 15k 节点增量扫描 DOM 基准测试
npm run bench:cdp              # CDP 流量基准测试
npm run install:hachimi-plugin # 同步 /hachimi 插件到 ~/.gemini/config/plugins/hachimi-pet
```

---

## ⚙️ 配置路径、快捷键与隐私边界

| 数据内容 | 本机存储位置 |
| --- | --- |
| 统一配置、皮肤/配色、便携 `.css` 主题、提示词手牌、星尘扭蛋存档、战报导出与 90 天用量账本 | `~/.antigravity-tools/` |
| 旧版数据无损迁移来源（首次只读复制，不删除原文件） | `~/.antigravity-dream-skin/`、`~/.antigravity-cat-widget/`、`~/.agy-whale-pet/` |
| Antigravity 对话数据库与日志（只读解析上下文/用量/0-Token 星系脉冲） | `~/.gemini/antigravity/conversations/`、`brain/` |

- **隐私与零侵入承诺**：绝不修改 Antigravity 官方安装包、不强杀官方宿主进程，也不开启麦克风监听或外发 Discord 状态；移动端互联默认零端口监听。
- **全局快捷键**：`Alt+K` / `Ctrl+Shift+K` 呼出工程命令面板，`Ctrl+Alt+G` 唤回星语猫娘，`Ctrl+Alt+Shift+G` 解除猫娘穿透，`Alt+Shift+W` 切换哈基米穿透锁，`Alt+Shift+E` 放逐小橘猫。

---

## 📂 目录结构

```text
src-hub/                    13 舱室主控台、单托盘服务与工作台预览
src-labs/                   次元实验室独立沙盘（像素事务所、3D 代码星系、双宠抛球）
Antigravity-Cat-Widget/     星语猫娘桌宠、秒表胶囊、配额倒计时与 90 天账本
Antigravity-Dream-Skin/     流式壁纸、20 套配色、社区/哈基米主题引擎、字体与四语翻译
Antigravity-Hachimi-Pet/    哈基米骨骼桌宠与 /hachimi 插件包
Antigravity-Physics-Pet/    Clawd 物理桌宠
Antigravity-Hakimi3D-Pet/   Three.js 3D 哈基米桌宠
Antigravity-HakimiLoop-Pet/ 哈基米 Loop 桌宠与滑轨联动
Antigravity-MischiefCat-Pet/星海捣蛋小橘猫桌宠
shared/                     零 Python 上下文监控、事件总线、星尘扭蛋与工作区预设
assets/                     品牌图标、四款 SIL OFL 字体与内置 Three.js
tools/                      Windows / Linux / macOS 构建脚本、C# 辅助与性能基准
```

---

## 🙏 灵感来源与特别致谢（Inspiration & Acknowledgements）

1. **[Monokumakuki/Antigravity-Star-Suite](https://github.com/Monokumakuki/Antigravity-Star-Suite)**：宿主无侵入改造思路、星语猫娘挂件、织梦壁纸引擎、CDP 后台配额抓取与安装器架构来源。
2. **[hwt675217/hachimi-pet](https://github.com/hwt675217/hachimi-pet)**：哈基米星瞳猫娘物理骨骼 HUD、`/swarm` 联动与插件生态灵感。
3. **[YashjitPal/BetterGravity](https://github.com/YashjitPal/BetterGravity)**：便携 `.css` 主题规范、Willow 细节精修与渲染性能基准启发。
4. **其他致谢**：[AEmbers/gemineko-hive](https://github.com/AEmbers/gemineko-hive)（MIT 源码适配 + 隔离 `assets/gemineko-hive/` 遵循 CC BY-NC-SA 4.0）、[Three.js](https://github.com/mrdoob/three.js)（MIT）与各开源字体作者。详见 [NOTICE.md](NOTICE.md)、[ASSETS.md](ASSETS.md) 与 [Antigravity-Hachimi-Pet/plugin/THIRD_PARTY_NOTICES.md](Antigravity-Hachimi-Pet/plugin/THIRD_PARTY_NOTICES.md)。

---

## 📄 开源许可（License）

软件源码部分依据 **[GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later)](LICENSE)** 分发；源自 `Antigravity-Star-Suite`、`BetterGravity` 与 `AEmbers/gemineko-hive` 的 MIT 模块保留原版权与许可声明，非商用美术/语音隔离资源遵循各自协议（详见 [NOTICE.md](NOTICE.md) 与 [ASSETS.md](ASSETS.md)）。
