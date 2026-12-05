# 借鉴计划：Antigravity-tools ← gemineko-hive（2026-12-06）

> 档位：标准 · 方法：`project-relay` 模式 D + `/grill-me` 六问拍板 · 双项目 SHA：用户 `1669d773` / 参考 `119ed751` · 意图判定：MIT 源码转写 `.cjs` 移植 + `assets/` CC BY-NC-SA 4.0 素材物理隔离引入（非法律意见，用户已拍板）

> [!IMPORTANT]
> **全局安全与架构红线（不可逾越，违反即事故）**
> 1. **纯 CDP 默认优先，严禁静默改包**：默认 100% 坚守本机回环 CDP 零侵入通道；可选的 `app.asar` 引导与 0ms 首帧启动补丁（`G-013`）**必须每次启用前弹窗明确询问用户并获得确认**（“选择权始终交给用户”）。严禁静默改包，绝不覆写既有 `app.asar.bak`，绝不未征询强杀正在运行的 IDE 进程，执行前强制校验 Electron 30+ ASAR Integrity Fuse 与文件锁；**严禁调用 `Page.setBypassCSP`**。
> 2. **零 `:has()` 性能红线**：严守我方 [`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs) `0 :has()` 规范；移植时必须剔除参考方 [`src/theme/theme-controls.mjs`](../../clone-projects/gemineko-hive/src/theme/theme-controls.mjs#L111) 中的 `:has()` 选择器（改由 JS 预标属性），并在 DOM 同步阶段坚持先集中测量、后守卫写入与 `takeRecords()`。
> 3. **零透明误渲染红线**：严守 `workspaceVeilAlpha: 0` 与卡片 `0%` 透明时的严格零模糊/零填充不变量（不得破坏现有 `runtime.test.cjs` 的 `0%` 断言）。
> 4. **双协议物理隔离与非商用声明红线**：`gemineko-hive` 的 **`assets/` 原创美术/动图/语音（174 个文件）属于 `CC BY-NC-SA 4.0`（禁止商用）**，与本仓 `AGPL-3.0-or-later`（允许商用）存在许可证冲突风险；按 D7 用户拍板，所有借入素材物理隔离存放于 `Antigravity-Dream-Skin/assets/gemineko-hive/`，**严禁以 base64/源码形式内联进 `.cjs`**，并保证移除该目录后主程序仍可优雅降级运行（维持“单纯聚合 Mere Aggregation”边界），同时在 [`NOTICE.md`](../NOTICE.md)、[`ASSETS.md`](../ASSETS.md) 与 [`README.md`](../README.md) 醒目声明非商用限制与完整署名（`Gemineko Hive · by AEmbers` / `@ZipZipPipe` / `lmy414/ai-chan-sheets`）。
> 5. **单一控制面收口 + 热点同步 IO 清零红线**：所有配置、控件商店、手机互联与自更新入口统一收敛至 [`src-hub/`](../src-hub/)（沿用 4 个折叠分组 + 托盘菜单），宿主内只保留高频微交互，**不另起重复的 Sidecar 控制台（`hive_board`）**；移植时必须将 D6 审出的同步热点 IO（参考方 `mobile-bridge.mjs:1007` 同步 `readFileSync` 计算 SHA-256、以及 `activity-tracker.mjs:190,545,657-693` 轮询同步 `statSync`/`readdirSync`）改为异步流式哈希或 TTL 缓存。

---

## 一、双项目登记表（D0 锚定，防角色反转）

| 角色 | 仓库名称 | 本地路径 / 远端地址 | 分支 | commit SHA | 当前基线状态 |
|---|---|---|---|---|---|
| **用户项目（半成品，B 引擎）** | `Antigravity-tools` | `H:\My-soft\vibe-projects\Antigravity-Star-Suite\project`（`https://github.com/hoshinohatsuka/Antigravity-Tools.git`） | `main` | `1669d773b9aceae7434b9847c37331b659abb2d9` | v`0.5.6`；已具备流式壁纸/氛围特效、20 套配色预设、毛玻璃 4 滑块、双模 Hub、欢迎卡+每日签文、Starlight/Hachimi 双桌面宠与 18 组 131/131 测试通过；工作区干净 |
| **参考项目（分析对象，A 引擎）** | `gemineko-hive` | `H:\My-soft\vibe-projects\Antigravity-Star-Suite\clone-projects\gemineko-hive`（`https://github.com/AEmbers/gemineko-hive.git`） | `main` | `119ed7517f0414c2003905822c05d22b013d6d3d` | v`1.2.2`；只读克隆未执行；`src/` 共 61 个文件 80,813 行源码（MIT），`assets/` 共 174 个美术/动图/语音文件（CC BY-NC-SA 4.0），含 17 槽位/61 款内置控件、5 主题与 14 份单测 |

```mermaid
flowchart TB
    Hub["src-hub 主控台与托盘<br/>（单一配置真源 · 4 分组收敛 + ASAR 弹窗确认 + 手机互联/更新）"]
    CoreCJS["shared/ & Antigravity-Dream-Skin/src/domain/（MIT 转 .cjs）<br/>widget-store (17槽位) · theme-store (CSS消毒) · hive-activity-tracker<br/>dock-drag-geometry · telemetry-aggregator · audio-engine-helpers<br/>theme-studio-mcp (11工具) · mobile-bridge · self-updater · opt-in asar patcher"]
    MediaSSE["Antigravity-Dream-Skin/src/domain/media-server.cjs<br/>（206 Range 静态流 + /api/host-events SSE + 并发限流）"]
    CdpBridge["HostController（默认纯 CDP + Runtime.addBinding / 可选授权 app.asar 引导）"]
    HostDOM["Antigravity 宿主工作台 DOM<br/>5 角色伴侣骨架 (dock/inline/heroic/home/ask) + 12 彩蛋<br/>模型选择器(9) · 推理仪(4) · 全息观测台(4) · 隐私脱敏 · 晶卡/开屏"]
    DesktopPets["双桌面独立宠（保留共存）<br/>Antigravity-Cat-Widget（防叠避让 + 复用 5 角色 APNG/音频池）<br/>Antigravity-Hachimi-Pet（Win32 WebView2 双子星联动）"]
    IsolatedAssets["Antigravity-Dream-Skin/assets/gemineko-hive/<br/>（CC BY-NC-SA 4.0 物理隔离目录 · 缺省优雅降级 · 严禁内联 .cjs）"]

    Hub --> CoreCJS
    Hub --> DesktopPets
    CoreCJS --> MediaSSE
    CoreCJS --> CdpBridge
    CoreCJS --> DesktopPets
    MediaSSE -.-> HostDOM
    MediaSSE -.-> IsolatedAssets
    CdpBridge <--> HostDOM
    HostDOM -.->|composersRect / 防叠协调| DesktopPets
```

---

## 二、差异对比表（D2，双端可回溯）

| 维度 | 参考方 `gemineko-hive`（`119ed751`） | 用户方 `Antigravity-tools`（`1669d773`） | 差异与借鉴价值 | 证据（`SHA:file:line` 双端） |
|---|---|---|---|---|
| **目标与需求** | 面向 Antigravity 的主题引擎 + **17 槽位 / 61 款内置控件商店** + 无框全息观测台 + Theme Studio MCP + 5 角色动态立绘/语音/彩蛋 + 手机互联 + 自更新 + ASAR 双通道 | 面向 Antigravity 的桌面套件：强在视频/GIF 壁纸与 5 档画布氛围、20 套配色预设+欢迎卡、4 语全面翻译、SQLite 上下文与双桌面宠，缺独立控件解耦商店、模型/推理面板、全息预测台、MCP 调色、隐私脱敏与手机互联 | 我方桌面双宠与双模 Hub 美观成熟；参考方的 **17 槽位解耦架构、5 角色活体伴侣骨架、全息观测台、MCP、隐私脱敏、手机桥与自更新**精准补齐全部高阶生态能力 | 参考 `119ed751:README.md:93-125`、`119ed751:docs/SPEC.md:1-79` ↔ 用户 `1669d773:package.json:1-32`、`1669d773:src-hub/main.cjs:1144-1170` |
| **架构分层（注入与控制面）** | `host-injector.mjs` + `server.mjs`（Sidecar + HTTP/SSE + mobile API）+ 可选 `host-asar-patcher.mjs` / `startup-asar-patcher.mjs` + 右侧 `hive_board` Sidecar 面板 | Electron `src-hub` 主进程控制面 + `HostController`（CDP + `Runtime.addBinding`）+ `media-server.cjs` 回环服务 | **不照搬**重复的 `hive_board` Sidecar，所有设置统一收口 `src-hub`；升级 `media-server.cjs` 增加 SSE `/api/host-events`；移植 `app.asar` 补丁但强加“用户弹窗明确同意”门禁 | 参考 `119ed751:src/cdp/host-injector.mjs:395-3867`、`119ed751:src/host-asar-patcher.mjs:1-1285`、`119ed751:src/sidecar/server.mjs:1417-3190` ↔ 用户 `1669d773:Antigravity-Dream-Skin/src/domain/host-controller.cjs:6-661`、`1669d773:Antigravity-Dream-Skin/src/domain/media-server.cjs:6-170`、`1669d773:src-hub/main.cjs:1-1838` |
| **编程语言与运行时** | 零外部依赖 ESM（`.mjs` / `"type": "module"`，Node `>=18`，14 份 `node:test` 用例） | 零构建步骤 CommonJS（`.cjs`，Electron `45.1.0` / Node 24，18 份 `node:test` 共 131 用例） | 运行时同为现代 Node/Chromium；按用户已拍板方案：**全部转写为 `.cjs` 并入 `Antigravity-Dream-Skin/` 与 `shared/`**，与现有代码风格与 `npm test` 链路完全统一 | 参考 `119ed751:package.json:1-25` ↔ 用户 `1669d773:package.json:1-33` |
| **模块边界（桌宠骨架 & 控件槽位）** | **宿主 DOM 内嵌 5 角色活体骨架**：`dock-drag-geometry` 全屏拖拽磁吸 + `inline-cat` + `corner-watermark`（含 `heroic-live` 2.5D APNG 生成管线）+ `home-stage` + `ask-stage`；`widget-store` 解耦 17 个 UI 槽位 | **双桌面独立窗口宠**：`Cat-Widget` Electron 窗口（含 `dock:"composer"` 趴框与 `ForegroundHost.exe` Z 序）+ `Hachimi-Pet` WebView2 窗口；`theme.cjs` 单体（1986 行）承担壁纸/翻译/时间线/欢迎卡 | 形成**内外分层·双轨共存**：DOM 内嵌 5 角色骨架直搬至宿主层并拆分 `theme.cjs` 子运行时；`Cat-Widget` 与 DOM `composer-dock` 增加坐标防叠避让并共用 5 角色 APNG/音频池 | 参考 `119ed751:src/cdp/dock-drag-geometry.mjs:7-577`、`119ed751:src/theme/widget-store.mjs:30-936`、`119ed751:src/cdp/theme/theme-visual-stages.mjs:6-624` ↔ 用户 `1669d773:Antigravity-Cat-Widget/src/domain/host-visibility.cjs:31-75`、`1669d773:Antigravity-Cat-Widget/src/main/widget-service.cjs:444-635`、`1669d773:Antigravity-Dream-Skin/src/host/theme.cjs:2-1986` |
| **选型理由（观测台 / 翻译 / MCP / 互联 / 更新）** | `telemetry-aggregator` 配额速率预测、`host-i18n-runtime` 含 `neko-zh` 哈基米词典、`theme-studio-server` 11 个零依赖 MCP 工具、`mobile-bridge`/`mobile-connect-manager` 手机互联、`self-updater` 原子升级 | `ContextMonitor` 已扫 `transcript_full.jsonl` 算上下文、[`i18n-catalog.cjs`](../Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs#L3-L2749) 含 1,492+ 词条与 `zh/ja/ko/zh-hant`、[`conversation-tools.cjs`](../shared/conversation-tools.cjs#L119-L412) 已有导出/提示词、`.cnb` 已有同步流水线 | 融合而非重复：`neko-zh` 并入 `i18n-catalog.cjs` 成第 5 语态；`telemetry-aggregator` 与 `ContextMonitor` 共享扫描路径避免双倍磁盘扫描；`self-updater` 适配至我方 GitHub Release 与 CNB 镜像 | 参考 `119ed751:src/telemetry/telemetry-aggregator.mjs:59-2220`、`119ed751:src/cdp/host-i18n-runtime.mjs:900-1550`、`119ed751:src/mcp/theme-studio-server.mjs:66-1635`、`119ed751:src/sidecar/mobile-bridge.mjs:38-3056`、`119ed751:src/sidecar/self-updater.mjs:17-546` ↔ 用户 `1669d773:shared/context-monitor.cjs:252-415`、`1669d773:Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs:3-2749` |
| **性能手法与 D6 静态风险** | 正资产：`canvas-perf-helpers` DPR≤2/对象池/30fps、`overlay-motion-tokens`、`visibilitychange` 停帧；**D6 静态扫出隐患**：`theme-controls.mjs:111` 含 1 处 `:has()`、`mobile-bridge.mjs:1007` 同步 `readFileSync` 算哈希、`activity-tracker.mjs:190,545,657-693` 轮询同步 `statSync/readdirSync`、3 处 `.innerText` | `theme.cjs` 已实现 `0 :has()`、`document.hidden` 停 RAF、读写分离批处理 | 吸收参考方 `canvas-perf-helpers` 与 `overlay-motion-tokens`；移植中**强制消除 `:has()`、将 `.innerText` 换为 `textContent`、把热路径同步 IO 改为 `fs.promises` 流式或 TTL 缓存** | 参考 `119ed751:src/theme/theme-controls.mjs:111`、`119ed751:src/sidecar/mobile-bridge.mjs:1007`、`119ed751:src/activity-tracker.mjs:190,545,657-693`、`119ed751:src/cdp/host-injector.mjs:2739` ↔ 用户 `1669d773:Antigravity-Dream-Skin/src/host/theme.cjs:1-1986` |

---

## 三、借鉴点清单（D3 / D6，共 16 项，标准上限 ≤20）

| # | 借鉴点名称 | 借鉴类型 | 来源（`SHA:file:line` + 证据级） | 用户落点（`.cjs` / 隔离资产目录） | 工作量 | 迁移方式 | 引入风险（D6） | 状态 |
|---|---|---|---|---|---|---|---|---|
| **G-001** | 许可证双轨隔离与 5 角色美术/语音资产落地 | 资产与合规架构 | `119ed751:LICENSE:1-38`（L1）、`assets/`（174 个文件，L1） | `Antigravity-Dream-Skin/assets/gemineko-hive/`、[`NOTICE.md`](../NOTICE.md)、[`ASSETS.md`](../ASSETS.md)、[`README.md`](../README.md) | S | 物理隔离引入 + 非商用声明 | **低**（严格“单纯聚合”，缺目录可降级，零内联 `.cjs`） | 待批 |
| **G-002** | 17 槽位解耦控件引擎 + 口令分享 + CSS 消毒器 | 架构模式 / 安全 | `119ed751:src/theme/widget-store.mjs:30-936`（L1）、`src/theme/theme-store.mjs:49-686`（L1）、`widgets/registry.json` | `Antigravity-Dream-Skin/src/domain/widget-store.cjs`、`css-theme-store.cjs`、`tools/registry/` | M | MIT 转 `.cjs` | **低**（纯函数边界清晰；仅放行 HTTPS Raw 并拦截 `@import`/`javascript:`/`</style`） | 待批 |
| **G-003** | 统一浮层/Canvas 性能底座 + 引导 FSM + 哈基米中文词典融合 | 性能手法 / 本地化 | `119ed751:src/cdp/theme/overlay-motion-tokens.mjs:10-344`、`canvas-perf-helpers.mjs:7-134`、`src/theme/onboarding-fsm.mjs:6-283`、`src/cdp/host-i18n-runtime.mjs:900-1550`（L1） | `shared/overlay-motion-tokens.cjs`、`canvas-perf-helpers.cjs`、`onboarding-fsm.cjs`、[`i18n-catalog.cjs`](../Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs) | M | MIT 转 `.cjs` + 剔除 `:has()` | **低**（剔除 `theme-controls.mjs:111` 的 `:has()`，无回流） | 待批 |
| **G-004** | `media-server.cjs` 升级：206 Range + SSE `/api/host-events` 并发总线 | 架构模式 / I/O 性能 | `119ed751:src/sidecar/server.mjs:2966-3150`（L1）、`src/theme/host-theme-config.mjs` | [`Antigravity-Dream-Skin/src/domain/media-server.cjs`](../Antigravity-Dream-Skin/src/domain/media-server.cjs) | S | MIT 适配转 `.cjs` | **低**（回环 Host 校验 + `host<=2`/`hub<=1` SSE 槽位上限防泄露） | 待批 |
| **G-005** | 5 角色 × 6 态实时活动追踪器（兼容 `ContextMonitor`） | 产品设计 / 状态机 | `119ed751:src/activity-tracker.mjs:18-810`（L1） | `shared/hive-activity-tracker.cjs`、协同 [`shared/context-monitor.cjs`](../shared/context-monitor.cjs) | M | MIT 转 `.cjs` + 缓存改造 | **中（D6 静态扫出同步 IO）**（原 `190,545,657-693` 行轮询同步 `statSync/readdirSync`；移植时加 `mtime` TTL 缓存与防重入限频） | 待批 |
| **G-006** | DOM 输入栏伴侣台自由拖拽 + 16px 双层磁吸 + 自动翻边 + 桌面宠防叠避让 | 产品设计 / 几何骨架 | `119ed751:src/cdp/dock-drag-geometry.mjs:7-577`、`src/cdp/host-injector.mjs:1153-2330`（L1） | `Antigravity-Dream-Skin/src/host/dock-drag-geometry.cjs`、`host-dock-companion.cjs`、[`widget-service.cjs`](../Antigravity-Cat-Widget/src/main/widget-service.cjs) | M | MIT 骨架转 `.cjs` + 协调扩展 | **低**（纯几何零 DOM 依赖单源注入；`rAF` 合批拖拽；通过 `HostController` 反向避让 `Cat-Widget`） | 待批 |
| **G-007** | 4 大 DOM 伴侣舞台（行内/角落 2.5D/首页/提问）+ 3 换装 + 本地替换 | 桌宠骨架 / 视觉管线 | `119ed751:src/cdp/theme/theme-visual-stages.mjs:53-624`、`src/cdp/theme/theme-css-stages.mjs:330-450`、`scripts/build-heroic-live-sprites.mjs:26-475`（L1） | `Antigravity-Dream-Skin/src/host/companion-stages.cjs`、`tools/build-heroic-live-sprites.cjs`、`tools/build-animated-sprites.cjs` | L | MIT 转 `.cjs` + 隔离加载 | **低**（缺失孤立资产时回退占位符不报错；`visibilitychange` 暂停动画） | 待批 |
| **G-008** | 防炸麦音频池 + 5 角色语音/摸头音效 + 12 彩蛋矩阵 + 赋能 `Cat-Widget` | 音频架构 / 互动设计 | `119ed751:src/cdp/theme/audio-engine-helpers.mjs:13-565`、`src/cdp/host-voice-runtime.mjs:9-1306`、`src/cdp/host-easter-eggs-runtime.mjs:24-2044`（L1） | `shared/audio-engine-helpers.cjs`、`Antigravity-Dream-Skin/src/host/voice-runtime.cjs`、`easter-eggs-runtime.cjs`、[`audio-manager.cjs`](../Antigravity-Cat-Widget/src/domain/audio-manager.cjs) | L | MIT 转 `.cjs` + 赋能双端 | **中（音量与全局事件）**（`duck()` 防炸麦限制并发数；彩蛋全局双击监听必须随 `destroy()` 100% 卸载；将原 `.innerText` 改为 `textContent`） | 待批 |
| **G-009** | 模型选择器（9 面板）+ 推理档位仪（4 套）+ 思考卡 / 星钻 / 导轨联动 | 交互控件 / 架构拆分 | `119ed751:src/cdp/host-model-reasoning-runtime.mjs:16-7868`、`src/cdp/theme/theme-css-base.mjs:905`（L1） | `Antigravity-Dream-Skin/src/host/model-reasoning-runtime.cjs`、`widget-renderers.cjs`、[`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs) | L | MIT 拆分模块化转 `.cjs` | **中（宿主 DOM 耦合度）**（静音驱动原生菜单须严格串行互斥队列 + 超时熔断，防止卡死宿主 Base UI 焦点） | 待批 |
| **G-010** | 无框全息数据观测台（4 款 + 5 角色星轨光雕）+ 双池预测 + 18 周热力图 + PNG | 数据可视化 / 领域逻辑 | `119ed751:src/cdp/host-telemetry-deck-runtime.mjs:16-3192`、`src/telemetry/telemetry-aggregator.mjs:59-2220`、`src/theme/quota-context-monitor.mjs:15-733`（L1） | `shared/telemetry-aggregator.cjs`、`shared/quota-context-monitor.cjs`、`Antigravity-Dream-Skin/src/host/telemetry-deck-runtime.cjs` | L | MIT 转 `.cjs` | **中（热路径与 Canvas CPU）**（面板收起时停轮询；Canvas 限 30fps 与 `MAX_CANVAS_DPR=2`；`getDaily` 保留 3s TTL 缓存，复用 `ContextMonitor` 路径） | 待批 |
| **G-011** | 隐私工作区一键脱敏 + 光学晶卡质感 + 双子星座/视频开屏动画 | 产品设计 / 视觉实验室 | `119ed751:src/cdp/theme/theme-dom-sync.mjs:68,620-660`、`theme-bridge-interactions.mjs:192-360`、`src/cdp/light-crystal-labs/*.mjs`、`host-startup-runtime.mjs:18-2710`（L1） | `Antigravity-Dream-Skin/src/host/privacy-showcase.cjs`、`light-crystal-labs.cjs`、`startup-runtime.cjs` | M | MIT 转 `.cjs` + `0%` 不变量适配 | **低**（严格排除 `<webview>`/`browser-hole` 防黑屏；开屏 `>=420ms` 延迟与首帧就绪门禁防闪烁；晶卡受 `0%` 透明零模糊约束） | 待批 |
| **G-012** | 对话式调色 `Theme Studio MCP`（11 工具零依赖 Stdio Server + Skill） | 外部集成 / AI 工具链 | `119ed751:src/mcp/theme-studio-server.mjs:66-1635`、`skills/gemineko-theme-studio/SKILL.md`（L1） | `shared/theme-studio-mcp.cjs`、`assets/skills/theme-studio/SKILL.md` | M | MIT 转 `.cjs`（适配 Hub/MediaServer 端点） | **低**（纯本地 stdio JSON-RPC 零外部依赖；所有外部补丁先过 `sanitizeWidgetPack` / `sanitizeThemePack`） | 待批 |
| **G-013** | 可选 `app.asar` 引导钩子与 0ms 首帧启动补丁（用户弹窗确认 + 一键还原） | 架构模式 / 二进制安全 | `119ed751:src/host-asar-patcher.mjs:36-1285`、`src/startup-asar-patcher.mjs:36-814`、`src/sidecar/desktop-control.mjs:172-285`（L1） | `Antigravity-Dream-Skin/src/domain/asar-patcher.cjs`、`startup-asar-patcher.cjs` | M | MIT 转 `.cjs` + 强安全门禁 | **高（强制用户确认）**（D5 查实 Electron 30+ Integrity 校验/Windows `EPERM` 风险：必须弹窗明确征询同意、预检 Integrity Fuse、只读抽条目(`<2MB`)、保护原 `.bak`、两阶段原子回滚，绝不静默执行或强杀） | 待批 |
| **G-014** | 电脑端手机互联桥（`/api/mobile/*` 配对/鉴权/SSE/ACP 隧道/SSH 反向中继） | 架构模式 / 网络服务 | `119ed751:src/sidecar/mobile-bridge.mjs:38-3056`、`mobile-connect-manager.mjs:19-984`、`desktop-live.mjs:18-1925`（L1） | `shared/mobile-bridge.cjs`、`shared/mobile-connect-manager.cjs`、`shared/desktop-live.cjs` | L | MIT 拆分转 `.cjs` + 异步 IO 改造 | **高（安全与主线程阻塞）**（LAN 默认关仅回环、`256-bit Bearer` + 防爆破限频 + 敏感凭据路径拦截；**修复原 `1007` 行 `readFileSync` 哈希改为异步流 + LRU 缓存**） | 待批 |
| **G-015** | 应用内一键原子自动更新器（多源回退 + 校验回滚） | 工程基础设施 | `119ed751:src/sidecar/self-updater.mjs:17-546`（L1） | `shared/self-updater.cjs`（适配我方 Release + `.cnb` 镜像源） | M | MIT 适配转 `.cjs` | **中**（目标仓替换为 `hoshinohatsuka/Antigravity-Tools`；仅替换源码包，保留用户配置与隔离 `assets/`；解压根目录与符号链接逃逸严格拦截） | 待批 |
| **G-016** | `src-hub` 统一收口、配置迁移、`nav-compact` 编排与 E2E 回归门禁 | 控制面整合 / 验收 | [`src-hub/main.cjs`](../src-hub/main.cjs)、[`migration.cjs`](../src-hub/migration.cjs)、[`index.html`](../src-hub/renderer/index.html)、[`renderer.cjs`](../src-hub/renderer/renderer.cjs) | `src-hub/`、`test/gemineko-borrowing-e*.test.cjs` | L | 本仓自研收口 + 复用既有 4 分组视觉规范 | **低**（严禁另起 Sidecar；收口到现有 4 个导航分组与次要页折叠，保持双模毛玻璃与单行 Toast 规范） | 待批 |

### 逐条实施规格（模板 15）

#### G-001 许可证双轨隔离与 `gemineko-hive` 5 角色美术/语音资产落地
- **借鉴类型**：资产归因与版权隔离架构
- **来源**：`gemineko-hive` `LICENSE:1-38`（commit `119ed751`，证据 L1）与 `assets/` 目录下共 174 个原画、25 态 APNG、3D 星钻及 Qwen3-TTS 语音文件
- **用户落点**：`Antigravity-Dream-Skin/assets/gemineko-hive/`（按 `sprites/`、`sprites/heroic/`、`sprites/holo/`、`triviews/`、`audio/` 保持原结构）、[`NOTICE.md`](../NOTICE.md)、[`ASSETS.md`](../ASSETS.md)、[`README.md`](../README.md)
- **工作量**：S
- **迁移方式**：物理隔离直接引入（按 D7 用户拍板）
- **引入风险（D6）**：接口边界仅通过 `media-server.cjs` 静态路由与配置开关访问，**严禁将任何图片/音频转为 DataURI 内联进 `.cjs` 源码**；静态性能无额外内存驻留；通过运行时缺省占位降级保持软件本体 `AGPL-3.0-or-later` 与非商用素材的“单纯聚合”法律物理边界。
- **验收**：资产目录迁移到位且源码 `.cjs` 内零内联 `assets/gemineko-hive/` 字节；`NOTICE.md`/`ASSETS.md`/`README.md` 包含完整 `CC BY-NC-SA 4.0` 非商用警示与署名；删除该资产目录后跑 `npm test` 仍 100% 通过。

#### G-002 17 槽位解耦控件引擎 + `AGY1/GHIVE1/GWIDGET1` 分享口令 + CSS 消毒器
- **借鉴类型**：架构模式 / 安全消毒工程
- **来源**：`gemineko-hive` `src/theme/widget-store.mjs:30-936`、`src/theme/theme-store.mjs:49-686`、`widgets/registry.json`、`themes/registry.json`（commit `119ed751`，证据 L1）
- **用户落点**：`Antigravity-Dream-Skin/src/domain/widget-store.cjs`、`Antigravity-Dream-Skin/src/domain/css-theme-store.cjs`、`Antigravity-Dream-Skin/assets/registries/{widgets,themes}.json`（同时向后兼容现有 `css-themes.cjs` 与 `settings.cjs` 的 20 套配色预设）
- **工作量**：M
- **迁移方式**：MIT 代码裁剪转 `.cjs` + 保留版权署名
- **引入风险（D6）**：纯领域函数模块，不启动 Electron 可 100% 独立单测；强制 `sanitizeCustomCss` 拦截 `@import`、`javascript:`、`expression(`、`</style` 与非白名单域名（仅放行 GitHub/Gist Raw 与本机回环），分享口令 `encode/decode` 设 `MAX_SHARE_INFLATE_BYTES = 48 KB` 防解压炸弹；扩展支持 `AGY1:` 前缀同时兼容 `GHIVE1:` / `GWIDGET1:`。
- **验收**：`node --test` 验证 17 槽位枚举合法性、恶意 CSS 拦截、`GHIVE1`/`GWIDGET1`/`AGY1` 编解码闭环、与现有 20 套主题预设双向兼容。

#### G-003 统一浮层/Canvas 性能底座 + 无打扰引导 FSM + 哈基米中文词典融合
- **借鉴类型**：性能手法 / 状态机 / 多语言集成
- **来源**：`gemineko-hive` `src/cdp/theme/overlay-motion-tokens.mjs:10-344`、`src/cdp/theme/canvas-perf-helpers.mjs:7-134`、`src/theme/onboarding-fsm.mjs:6-283`、`src/cdp/host-i18n-runtime.mjs:900-1550`（commit `119ed751`，证据 L1）
- **用户落点**：`shared/overlay-motion-tokens.cjs`、`shared/canvas-perf-helpers.cjs`、`shared/onboarding-fsm.cjs`、扩展 [`Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs`](../Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs#L3-L2749) 新增 `"neko-zh"`（哈基米中文）语态与合并词条
- **工作量**：M
- **迁移方式**：MIT 转 `.cjs`（严格剔除参考方 `src/theme/theme-controls.mjs:111` 仅存的 `:has()` 选择器）
- **引入风险（D6）**：全部为纯模块/常量导出；Canvas 强制 `MAX_CANVAS_DPR = 2` 与 `createObjectPool` 防 GC 抖动，`prefers-reduced-motion` 自动降级；`i18n-catalog.cjs` 保持单文件词典映射结构与 `LANG_INDEX` 契约，避免破坏已有设置翻译校验。
- **验收**：静态断言全部新生成 CSS 含 `0` 处 `:has(`；`npm test` 验证 `"neko-zh"` 词条映射、Toast/Modal 焦点闭环工具及对象池上限、引导 FSM 状态跃迁（绝不重复弹窗打扰）。

#### G-004 `media-server.cjs` 升级：206 Range + SSE `/api/host-events` 并发限流总线
- **借鉴类型**：架构模式 / I/O 通信工程
- **来源**：`gemineko-hive` `src/sidecar/server.mjs:2966-3150`、`src/theme/host-theme-config.mjs`（commit `119ed751`，证据 L1）
- **用户落点**：扩展 [`Antigravity-Dream-Skin/src/domain/media-server.cjs`](../Antigravity-Dream-Skin/src/domain/media-server.cjs#L6-L170) 与 [`Antigravity-Dream-Skin/src/domain/host-controller.cjs`](../Antigravity-Dream-Skin/src/domain/host-controller.cjs#L6-L661)
- **工作量**：S
- **迁移方式**：MIT 架构适配合并进 `.cjs`
- **引入风险（D6）**：保持 `isLoopbackHost` 白名单隔离；新增 `/gemineko-sprites/*`、`/gemineko-audio/*`（静态路径规范化防 `../` 越界 + 支持 `206 Partial Content` 视频/音频拖动）与 `/api/host-events` SSE 热推通道；严格实施 `host <= 2`、`hub <= 1` 并发槽位剔除旧连接 + 心跳清理，杜绝句柄与内存泄漏；`runtime-endpoint.json` 写入主控台运行期数据目录供 MCP 与可选 ASAR 引导发现。
- **验收**：单测验证静态目录越界拒绝（403）、音频 206 分段请求（Content-Range）、第 3 个 host SSE 连接接入时自动优雅回收最老连接。

#### G-005 5 角色 × 6 态实时活动追踪器 `shared/hive-activity-tracker.cjs`
- **借鉴类型**：产品设计 / 状态机解析
- **来源**：`gemineko-hive` `src/activity-tracker.mjs:18-810`（commit `119ed751`，证据 L1）
- **用户落点**：新增 `shared/hive-activity-tracker.cjs`，复用 [`shared/context-monitor.cjs`](../shared/context-monitor.cjs#L252-L415) 的活跃会话路径定位能力
- **工作量**：M
- **迁移方式**：MIT 转 `.cjs` + I/O 优化重写
- **引入风险（D6）**：**D6 审计发现原文件在 `190,545,657-693` 行在轮询期同步调用 `statSync` / `readdirSync`**；移植时只保留尾巴 `64 KB` 局部读取，加入目录/文件 `mtime` TTL 缓存（≥400ms）及单轮节流，复用 `ContextMonitor` 已有句柄避免两套服务重复扫描 `~/.gemini` 磁盘；清晰输出 `role (neon|hydrogen|carbon|claude|gpt)` × `action (thinking|reading|editing|running|asking|idle|ponder)`。
- **验收**：构造模拟 JSONL 尾部样本单测覆盖 5 角色识别、6 动作映射、`DEFAULT_ACTIVE_WINDOW_MS` 超时回退 `idle`、及缓存命中减少 FS 调用次数。

#### G-006 输入栏伴侣台全屏自由拖拽 + 16px 双层磁吸 + 自动翻边 + `Cat-Widget` 防叠避让
- **借鉴类型**：产品设计思路 / 几何骨架
- **来源**：`gemineko-hive` `src/cdp/dock-drag-geometry.mjs:7-577`、`src/cdp/host-injector.mjs:1153-2330`（commit `119ed751`，证据 L1）
- **用户落点**：`Antigravity-Dream-Skin/src/host/dock-drag-geometry.cjs`、`Antigravity-Dream-Skin/src/host/host-dock-companion.cjs`、联动 [`Antigravity-Cat-Widget/src/domain/host-visibility.cjs`](../Antigravity-Cat-Widget/src/domain/host-visibility.cjs#L31-L75) 与 [`widget-service.cjs`](../Antigravity-Cat-Widget/src/main/widget-service.cjs#L444-L635)
- **工作量**：M
- **迁移方式**：MIT 骨架转 `.cjs` + 双桌宠避让协议扩展
- **引入风险（D6）**：`dock-drag-geometry.cjs` 保持零 DOM 依赖纯函数，既可被 `node:test` 单测又能被字符串化内联注入宿主渲染进程（单源无重复实现）；`rAF` 合批拖拽；通过 `__agyToolsSend` 绑定把 DOM `composer-dock` 占用的矩形汇报给主控台，当 `Cat-Widget` 也处于 `dockLock: "composer"` 时自动向旁侧平移错位防遮挡，且遇到宿主原生下拉菜单弹出时自动让位隐藏。
- **验收**：单测覆盖 6px 拖拽防误触阈值、16px 网格+参考线双层磁吸、视口边界夹紧与滞回自动翻边、以及 DOM dock 与 `Cat-Widget` 矩形重叠检测避让逻辑。

#### G-007 4 大 DOM 伴侣舞台（`inline-cat`/`corner-watermark` 含 2.5D `heroic-live`/`home-stage`/`ask-stage`）+ 3 换装
- **借鉴类型**：桌宠骨架 / 视觉渲染管线
- **来源**：`gemineko-hive` `src/cdp/theme/theme-visual-stages.mjs:53-624`、`theme-css-stages.mjs:330-450`、`src/cdp/host-injector.mjs:2374-2560`、`src/theme/achievement-catalog.mjs:17-55`、`scripts/build-heroic-live-sprites.mjs`、`scripts/build-animated-sprites.mjs`（commit `119ed751`，证据 L1）
- **用户落点**：`Antigravity-Dream-Skin/src/host/companion-stages.cjs`、`tools/build-heroic-live-sprites.cjs`、`tools/build-animated-sprites.cjs`
- **工作量**：L
- **迁移方式**：MIT 骨架转 `.cjs` + 扩展角色皮肤目录配置
- **引入风险（D6）**：**严格禁止使用 `<canvas>` 重绘 4 帧 APNG**（避免丢失 `acTL` 动画帧），直接输出 `media-server.cjs` URL + `?skin=<default|crown|pajama|ultimate|custom>`；当本地自定义目录开启时严格校验路径合法性与后缀白名单；在 `document.hidden` 或专注模式下立即挂起动画并完整 `remove()` 所有 DOM 节点。
- **验收**：单测与离线 Electron 宿主模拟页验证 4 大舞台挂载/切换/本地目录回退/无痕 `destroy()` 清理率 100%。

#### G-008 防炸麦音频池 + 5 角色摸头/情境语音 + 12 彩蛋矩阵 + 赋能 `Cat-Widget`
- **借鉴类型**：音频并发控制 / 互动交互体系
- **来源**：`gemineko-hive` `src/cdp/theme/audio-engine-helpers.mjs:13-565`、`src/cdp/host-voice-runtime.mjs:9-1306`、`src/cdp/host-easter-eggs-runtime.mjs:24-2044`（commit `119ed751`，证据 L1）
- **用户落点**：`shared/audio-engine-helpers.cjs`、`Antigravity-Dream-Skin/src/host/voice-runtime.cjs`、`Antigravity-Dream-Skin/src/host/easter-eggs-runtime.cjs`、同步升级 [`Antigravity-Cat-Widget/src/domain/audio-manager.cjs`](../Antigravity-Cat-Widget/src/domain/audio-manager.cjs#L8-L99)
- **工作量**：L
- **迁移方式**：MIT 转 `.cjs`（将 `host-voice-runtime.mjs:503` 的 `.innerText` 改为 `.textContent`）
- **引入风险（D6）**：并发限制（`maxConcurrent`、单声道语音队列、90s 被动节流、`duck()` 音效压低避让语音防破音）；12 个彩蛋矩阵的所有计时器、全屏遮罩与 `document` 监听器必须登记于生命周期句柄，在禁用或 `destroy()` 时全数注销；`Cat-Widget` 共用防连重摸头语音与并发音频池，缺音频文件时静默降级绝不抛出未捕获 Promise 异常。
- **验收**：单测验证并发池超限淘汰、90s 冷却节流、摸头不连重轮播、12/12 彩蛋全触发状态持久化及 `unmount()` 清理所有定时器与 DOM 节点。

#### G-009 模型选择器（9 套面板）+ 推理档位仪（4 套含滚轮切档）+ 思考卡 / 星钻 / 导轨联动
- **借鉴类型**：交互控件重构 / 宿主桥接队列
- **来源**：`gemineko-hive` `src/cdp/host-model-reasoning-runtime.mjs:16-7868`、`src/cdp/theme/theme-css-base.mjs`（commit `119ed751`，证据 L1）
- **用户落点**：拆分为 `Antigravity-Dream-Skin/src/host/model-reasoning-runtime.cjs`、`widget-renderers.cjs`（承载 `thinking-card` / `home-emblem` / `chrome-controls` 与扩展我方现有 [`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs) 已有的 `#agy-tools-timeline-rail` 支持 3 套 `turn-navigator` 主题）
- **工作量**：L
- **迁移方式**：MIT 模块拆解转 `.cjs`（避免单个 7,868 行巨型文件难以 review）
- **引入风险（D6）**：最大技术风险在“静默驱动 Antigravity 原生模型/推理二级菜单”时的焦点丢失或重影；必须沿用参考方的串行互斥队列 + 超时熔断复位 + 零 `:has()` CSS（剔除原 `theme-controls.mjs:111`）+ 透明不聚焦隐藏，确保关闭控件或设为 `native` 时瞬间恢复原版原生按钮行为。
- **验收**：单测覆盖 9 套模型选择器元数据解析、`classifyModelFamily`、`stepEffortLevel` 滚轮切档、互斥队列超时恢复及 `turn-navigator` 3 款样式切换。

#### G-010 无框全息光学数据观测台（4 套 + 5 角色星轨光雕）+ 双池预测 + 18 周热力图 + 战报 PNG
- **借鉴类型**：数据聚合算法 / Canvas 与光学 HUD
- **来源**：`gemineko-hive` `src/cdp/host-telemetry-deck-runtime.mjs:16-3192`、`src/telemetry/telemetry-aggregator.mjs:59-2220`、`src/theme/quota-context-monitor.mjs:15-733`（commit `119ed751`，证据 L1）
- **用户落点**：`shared/telemetry-aggregator.cjs`、`shared/quota-context-monitor.cjs`、`Antigravity-Dream-Skin/src/host/telemetry-deck-runtime.cjs`
- **工作量**：L
- **迁移方式**：MIT 转 `.cjs` + 协同我方 [`shared/context-monitor.cjs`](../shared/context-monitor.cjs)
- **引入风险（D6）**：全息面板关闭时停轮询且零后台重绘；高亮视差合批 `rAF`；Canvas 热力图/光锥限定 `30fps` 与 `DPR <= 2`；`telemetry-aggregator.cjs` 的 `getDaily` 保留 `3s` TTL 缓存与增量字节偏移读取，禁止全文件反复解析；离线宿主视图测试 `exportBattleReportPng` 导出与配额线性耗尽预测函数。
- **验收**：单测覆盖 5h/周双池线性 ETA 计算、`resetAtMs` 过点重置优先判定、增量 JSONL 读取精度、`telemetry-deck` 4 款风格渲染与 `↺ 原生` 一键退回。

#### G-011 隐私工作区一键脱敏 + 光学晶卡质感 + 双子星座/视频开屏动画
- **借鉴类型**：产品设计思路 / CSS 光学实验 / Canvas 动画
- **来源**：`gemineko-hive` `src/cdp/theme/theme-dom-sync.mjs:68,620-660`、`src/cdp/theme/theme-bridge-interactions.mjs:192-360`、`src/cdp/light-crystal-labs/card-{liquid,prism,depth}.mjs`、`src/cdp/host-startup-runtime.mjs:18-2710`（commit `119ed751`，证据 L1）
- **用户落点**：`Antigravity-Dream-Skin/src/host/privacy-showcase.cjs`、`light-crystal-labs.cjs`、`startup-runtime.cjs`
- **工作量**：M
- **迁移方式**：MIT 转 `.cjs` + 严格守卫红线
- **引入风险（D6）**：隐私脱敏选择器必须严格跳过 `[data-testid="new-conversation-button"]`、`aside` 控制区及 `[data-has-browser-hole="true"]` 浏览器视图，防止黑屏或锁死导航；`light-crystal-labs.cjs` 彻底零 `:has()` 且遵循我方 `0%` 透明零模糊约束；开屏动画保留 `>=420ms` 延迟锁定与双轨超时兜底，绝不因异常永久遮挡宿主工作区。
- **验收**：单测与宿主模拟页验证隐私模式开启后项目名/标题被替换为空态示例且 `browser-hole` 豁免、开屏动画支持 `onEnded`/超时强制解除遮罩、晶卡切换正常还原。

#### G-012 对话式调色 `Theme Studio MCP`（11 工具零依赖 Stdio Server + Skill）
- **借鉴类型**：外部集成（MCP Server + Skill）
- **来源**：`gemineko-hive` `src/mcp/theme-studio-server.mjs:66-1635`、`skills/gemineko-theme-studio/SKILL.md`（commit `119ed751`，证据 L1）
- **用户落点**：`shared/theme-studio-mcp.cjs`、`Antigravity-Dream-Skin/assets/skills/theme-studio/SKILL.md`、在 `src-hub/main.cjs` 提供类似 Hachimi 插件的一键注册到用户 `~/.gemini/antigravity/mcp_config.json`（仅在用户点击启用时写入，附完整备份）
- **工作量**：M
- **迁移方式**：MIT 转 `.cjs`（将状态读写端点从原 `gemineko-hive` 目录适配至 `~/.antigravity-tools/` 与 `media-server.cjs` SSE）
- **引入风险（D6）**：零外部 npm 依赖，纯 `process.stdin`/`stdout` JSON-RPC 2.0；所有 `theme_studio_patch_theme` 与 `theme_studio_set_widget_slot` 请求在应用与落盘前经过 `G-002` 白名单与 CSS 消毒校验，离线时安全落盘至配置 JSON，在线时通过 `media-server` SSE 秒级热预览；**注意**禁止把 `mcp_config.json` 当隐式后台修改，须显式由用户在 Hub 中点击安装/卸载。
- **验收**：单测通过模拟 stdin/stdout 管道调用全部 11 个 MCP 工具（`get_spec`、`inspect_current`、`patch_theme`、`validate_pack`、`export_share`、`list_widgets`、`set_widget_slot` 等）并验证恶意 CSS 被拒与热配置生效。

#### G-013 可选 `app.asar` 引导钩子与 0ms 首帧启动补丁（强制用户弹窗确认 + 一键还原）
- **借鉴类型**：架构模式 / Electron 二进制补丁工程
- **来源**：`gemineko-hive` `src/host-asar-patcher.mjs:36-1285`、`src/startup-asar-patcher.mjs:36-814`、`src/sidecar/desktop-control.mjs:172-285`（commit `119ed751`，证据 L1）
- **用户落点**：`Antigravity-Dream-Skin/src/domain/asar-patcher.cjs`、`Antigravity-Dream-Skin/src/domain/startup-asar-patcher.cjs`
- **工作量**：M
- **迁移方式**：MIT 转 `.cjs` + 安全增强门禁
- **引入风险（D6 / 高风险，结合 D5 社区证据）**：
  1. **强制用户知情同意**：UI 点击开关或触发应用前，必须弹出显式二次确认框说明将改写 `<Antigravity>/resources/app.asar`、存在客户端更新覆盖及系统权限/完整性校验风险，**默认关闭**。
  2. **Electron 30+ ASAR Integrity 预检**：借鉴 D5 社区踩坑证据，写入前探测可执行文件是否存在 `EnableEmbeddedAsarIntegrityValidation` 或 `ElectronAsar` PE 校验标记；若检测到宿主开启了不可绕过的强制二进制哈希锁，阻止破坏性写入并明确提示退回纯 CDP。
  3. **最小原子化与无损共存**：使用 `AsarArchive.readFile()` 仅抽取 `dist/main.js` / `dist/preload.js`（内存 `<2MB`），仅追加独立标记块 `__AGY_TOOLS_LOADER_START__`/`__AGY_TOOLS_0MS_START__`，通过 `vm.Script` 语法预校验，绝不覆写既有 `app.asar.bak`，绝不破坏 `chinese-toolkit` 等第三方补丁；两阶段 `.agy.prev` 原子替换 + 失败自动回滚；不自动 `taskkill` 宿主，若文件被锁（`EPERM/EBUSY`）温和提示用户先关闭 Antigravity 后重试或点击仅 CDP 模式。
- **验收**：在临时目录构造合成虚拟 `app.asar`（含假第三方标记块），单测验证 `apply -> status -> restore` 字节级保留原有第三方内容与原版 `.bak`、校验失败自动回滚、及未确认门禁标志拒绝执行。

#### G-014 电脑端手机互联桥（`/api/mobile/*` 配对/鉴权/SSE/ACP 隧道/SSH 反向中继）
- **借鉴类型**：架构模式 / 跨端网络子系统
- **来源**：`gemineko-hive` `src/sidecar/mobile-bridge.mjs:38-3056`、`src/sidecar/mobile-connect-manager.mjs:19-984`、`src/sidecar/desktop-live.mjs:18-1925`、`src/sidecar/server.mjs:1417`（commit `119ed751`，证据 L1）
- **用户落点**：`shared/mobile-bridge.cjs`、`shared/mobile-connect-manager.cjs`、`shared/desktop-live.cjs`，由独立可选控制开关按需监听端口 `28016`（默认关闭）
- **工作量**：L
- **迁移方式**：MIT 模块拆分转 `.cjs` + 异步安全改造
- **引入风险（D6 / 高风险）**：
  1. **安全与鉴权**：未启用时零端口监听；开启 LAN 后对 `/api/mobile/*` 严格要求 6 位一次性配对码交换 256-bit Bearer Token（防爆破 5 次锁定），`isLoopbackAddress` 隔离敏感桌面操作；远程只读文件接口强制规范化与敏感凭据拦截（`.env` / SSH 私钥 / token 文件黑名单）；Windows 守护任务命名适配为 `AntigravityToolsDesktopBridge`。
  2. **性能优化（D6 静态扫出热点阻塞）**：参考方 `src/sidecar/mobile-bridge.mjs:1007` 使用 `sha256Hex(fs.readFileSync(absPath))` 同步读整文件算哈希，易卡死 Electron 主进程事件循环；**移植时强制改为 `fs.createReadStream` 异步流式 SHA-256 + `fileHashCache` 1024 项 FIFO 上限缓存**。
- **验收**：全套离线本地测试覆盖配对码过期与失败锁定、Bearer 鉴权拒绝、路径穿越与 `.env` 拦截、异步流式文件 SHA-256 与 Range 传输、ACP 参数校验与脱敏、`mobile-connect-manager` 部署命令/Ed25519 密钥生成。

#### G-015 应用内一键原子自动更新器（多源回退 + 校验回滚）
- **借鉴类型**：工程运维基础设施
- **来源**：`gemineko-hive` `src/sidecar/self-updater.mjs:17-546`（commit `119ed751`，证据 L1）
- **用户落点**：`shared/self-updater.cjs`（默认关闭后台静默检查，提供手动「检查更新」）
- **工作量**：M
- **迁移方式**：MIT 适配转 `.cjs`（结合我方 [`.cnb/scripts/sync-github-release.mjs`](../.cnb/scripts/sync-github-release.mjs)）
- **引入风险（D6）**：仓库坐标固定指向 `hoshinohatsuka/Antigravity-Tools`（GitHub Releases + CNB 国内镜像加速多源回退），校验 Semver、压缩包大小上限（200MB）、解压路径/符号链接逃逸，备份当前代码目录并支持校验失败全量回滚，**严格保护 `~/.antigravity-tools/` 用户数据与 `assets/gemineko-hive/` 隔离素材不被误删**。
- **验收**：通过本地 HTTP mock Release 与合成损坏包验证版本比较、压缩包完整性拒绝、符号链接拦截及原子替换失败回滚流程。

#### G-016 `src-hub` 主控台统一收口、配置迁移、`nav-compact` 编排与 E2E 回归门禁
- **借鉴类型**：控制面工程化融合 / 验收测试
- **来源**：借鉴方式遵循用户第 5 题拍板，控制面全部收口至 [`src-hub/main.cjs`](../src-hub/main.cjs)、[`src-hub/migration.cjs`](../src-hub/migration.cjs)、[`src-hub/renderer/`](../src-hub/renderer/)
- **用户落点**：[`src-hub/migration.cjs`](../src-hub/migration.cjs)（Schema 升级 + `hostDetached` / `lastHostProfile` 记忆兼容扩展）、[`src-hub/main.cjs`](../src-hub/main.cjs)（IPC + 托盘子菜单 + ASAR 确认弹窗）、[`src-hub/renderer/index.html`](../src-hub/renderer/index.html) & `renderer.cjs` & `style.css`、`src-hub/renderer/preview` 第 4 视图（伴随模式实时预览全息台与 5 角色）、新增 `test/gemineko-borrowing-e*.test.cjs` + Playwright 隔离冒烟验收
- **工作量**：L
- **迁移方式**：100% 本仓自研集成
- **引入风险（D6）**：严格控制 Hub 左侧导航体积——把“控件商店 (17 槽位)”、“全息与实验室”、“手机互联与 MCP”、“进阶维护 (ASAR 通道 / 自动更新)”分别归入既有 4 个分组（`外观美学 / 效率与翻译 / 双宠与次元 / 系统`），部分高阶面板标记 `data-nav-secondary="1"` 适配 `#nav-compact-toggle`，保持 `npm test` 既有 131 用例与深浅双模像素审美不退化。
- **验收**：`npm test` 全部通过（含原有 131 用例 + 新增各阶段用例）、HTML/JS ID 静态一致率 100%、Electron `--data-dir=<tmp> --no-pets` 隔离启动双模 + Playwright `0 consoleErrors / 0 pageErrors`。

---

## 四、许可证判定记录（D7，模板 16，**非法律意见**）

> [!WARNING]
> 以下许可证分析与结构检测仅为工程合规辅助（非法律意见），最终兼容性与分发责任由项目维护者（用户）拍板承担。

### 1. 结构检测与手工 L1 核查对照表

| 项目 | LICENSE 文件 | SPDX 标识 | README 声明 | `package.json` 声明 | `check_license.py` 结构结果 | 缺失 / 矛盾 |
|---|---|---|---|---|---|---|
| **用户项目** `Antigravity-tools` (`1669d773`) | [`LICENSE`](../LICENSE) (`AGPL-3.0`) + [`NOTICE.md`](../NOTICE.md) | `AGPL-3.0`, `GPL-3.0`, `MIT`（历史归因） | `README.md` 提及上游 MIT 归因 | `AGPL-3.0-or-later` | `ok: true`, `has_declaration: true`, `contradiction: null` | 无矛盾（需同步更新 `NOTICE.md` 与 `ASSETS.md`） |
| **参考项目** `gemineko-hive` (`119ed751`) | [`LICENSE`](../../clone-projects/gemineko-hive/LICENSE#L1-L38) | `MIT`（1–21 行）+ **`CC BY-NC-SA 4.0`**（25–38 行，针对 `assets/`） | `README.md:12-13,194-224` 双徽章分别声明 Code `MIT` / Artwork `CC BY-NC-SA 4.0` | `MIT` | `ok: true`, `has_declaration: true`, `contradiction: null`（脚本亦提取出 `["CC-BY", "MIT"]`） | ⚠ **跨协议兼容风险（已升级拍板）**：`-NC` 非商用条款与 `AGPL-3.0-or-later` 的允许商用条款存在法律冲突 |

### 2. D7 兼容判定与用户已拍板方案
1. **MIT 源码（`src/*.mjs`、`scripts/*.mjs`）**：MIT 属于宽容许可证，移植转写为 `.cjs` 并入 `AGPL-3.0-or-later` 项目可行；前提是**必须在 [`NOTICE.md`](../NOTICE.md) 完整保留 `Copyright (c) 2026 AEmbers` 与 MIT 许可全文，并在每项改造模块或文档中标注来源 `SHA:file:line`**。
2. **`CC BY-NC-SA 4.0` 美术/动图/语音（`assets/` 共 174 个文件）**：由于含 `-NC`（非商用）及 `-SA`（相同方式共享）条款，不能被视为 AGPL-3.0 软件本身；若将二者紧耦合打包（如内联字节进代码或缺乏之则崩溃），可能触发整包协议冲突。按你在 `/grill-me` 第 1 题拍板的「**源码 + 素材全量引入，并在 NOTICE/ASSETS 明确声明非商用限制**」，工程上通过以下 4 道强隔离措施降低合规模糊性：
   - 物理目录隔离于 `Antigravity-Dream-Skin/assets/gemineko-hive/`；
   - 零代码内联（`0` base64 写入 `.cjs`），代码侧找不到该目录时自动降级为占位/已有立绘；
   - 在 [`NOTICE.md`](../NOTICE.md)、[`ASSETS.md`](../ASSETS.md) 与 [`README.md`](../README.md) 头部及专题章节醒目声明：*“本套件代码部分采用 `AGPL-3.0-or-later` / `MIT`；`Antigravity-Dream-Skin/assets/gemineko-hive/` 下角色立绘与语音素材独立遵循 `CC BY-NC-SA 4.0`（署名 `Gemineko Hive · by AEmbers` / 角色原设致敬 `@ZipZipPipe` / `lmy414/ai-chan-sheets`），仅限个人与非商业开源社区使用，严禁商用倒卖或付费打包分发”*；
   - 在 GitHub / CNB Release 构建独立资产校验说明或允许构建器支持纯净代码分支选项。

---

## 五、社区证据（D5）

> 检索执行日期：`2026-12-06`（严格仅使用公开只读检索，未登录社交平台或上传源码）。

| 查询主题 | 来源 / URL | 访问日期 | 来源类型 | 可访问状态 | 核心结论 |
|---|---|---|---|---|---|
| **`"AEmbers/gemineko-hive" OR "gemineko-hive" Antigravity issues OR license OR review`** | 公开 Web 搜索索引 | 2026-12-06 | Web Search | 已访问（无直接命中仓库详情） | **`missing evidence`（公开 Web 索引未收录该特定仓库名的 Issues/讨论/许可证争议；不基于猜测推断口碑，所有风险结论均回溯至 L1 源码与共性 Electron 工程实证）** |
| **Electron `app.asar` 补丁共存、Windows `EPERM` 与回滚踩坑** | [Electron 文档 / ASAR Integrity](https://electronjs.org) · safeguard.sh · electron-updater 相关工程实践 | 2026-12-06 | 官方文档 / 工程实践 | 已访问 | 确认 **4 项高发踩坑**直接反哺 `G-013` 设计：① Windows 运行期持锁触发 `EPERM/EBUSY`；② **Electron 30+ 启用 `EnableEmbeddedAsarIntegrityValidation` 后改动 `app.asar` 会触发 PE 校验闪退**（`Antigravity` 基于新版本 Chromium/Electron，补丁前必须探测是否启用完整性锁）；③ 写入中断导致 `app.asar` 半损坏变砖，必须两阶段临时文件+校验+`.bak` 回滚；④ 宿主客户端更新会静默覆盖补丁，需自愈检测提示而非静默重打 |
| **`CC BY-NC-SA 4.0` 美术素材与 `GPL/AGPL` 源码混布最佳实践** | [Creative Commons 协议说明](https://creativecommons.org) · Open Source StackExchange · FOSSA | 2026-12-06 | 协议原文 / 开源治理社区 | 已访问 | 确认 **`-NC` 不可直接并入 `GPL/AGPL` 衍生作品**；若同仓发布必须满足 **“单纯聚合（Mere Aggregation）”三原则**：① 物理目录绝对隔离；② 在根目录 `NOTICE`/`ASSETS_LICENSE` 中明确映射路径与协议；③ 软件核心功能在无 `-NC` 素材时可运行不强依赖；④ AGPL 场景下若开启 `G-014` 手机端网络服务提供 `-NC` 资产，须严禁任何商业/付费场景 |

---

## 六、执行顺序（D4，5 阶段 Vertical Slice 路线图，接模式 B H6）

遵循 **Correctness > Completeness > Maintainability > Performance**，将 16 个借鉴点切分为 **5 个可独立验收、逐段 `git commit` 的垂直切片（Vertical Slice）阶段**。每阶段必须走通「**配置/存储入口 → 核心 `.cjs` 领域逻辑 → Hub/宿主集成出口 → `node:test` + 隔离 Electron 冒烟验收**」再提交检查点（任务 ID 前缀 `D-`）：

```mermaid
flowchart LR
    E1["Epoch 1 · 地基与安全契约<br/>G-001 ~ G-004<br/>(隔离资产 + 17槽位引擎 + 性能底座 + SSE总线)"] --> E2["Epoch 2 · 5 角色伴侣骨架<br/>G-005 ~ G-008<br/>(活动追踪 + 拖拽磁吸 + 4舞台 + 音频/12彩蛋)"]
    E2 --> E3["Epoch 3 · 核心 UI 控件与全息观测台<br/>G-009 ~ G-011<br/>(模型/推理 + 全息观测台 + 隐私/晶卡/开屏)"]
    E3 --> E4["Epoch 4 · AI 工具链与可选 ASAR 通道<br/>G-012 ~ G-013<br/>(Theme Studio MCP + 弹窗授权 app.asar)"]
    E4 --> E5["Epoch 5 · 跨端/自更新与总装验收<br/>G-014 ~ G-016<br/>(手机桥 + 原子更新 + Hub 全量收口)"]
```

| 阶段 | 包含借鉴点 | 垂直切片闭环内容（入口 → 核心 → 出口 → 验收） | 检查点 ID |
|---|---|---|---|
| **Epoch 1 · 合规隔离与 17 槽位/性能/总线底座** | `G-001`, `G-002`, `G-003`, `G-004` | 物理落地 `assets/gemineko-hive/` 与 `NOTICE.md`/`ASSETS.md`；移植 `widget-store.cjs`、`css-theme-store.cjs`、`overlay-motion-tokens.cjs`、`canvas-perf-helpers.cjs`、`onboarding-fsm.cjs`；将 `neko-zh` 并入 `i18n-catalog.cjs`；升级 `media-server.cjs`（206 Range + SSE 限流）；接入 `src-hub` 第 1 批控件槽位选择器。<br>**验收**：`npm test` 全过 + 新增资产降级/CSS 消毒/口令/SSE 并发上限/`0 :has()`/`neko-zh` 单测。 | `D-E1` |
| **Epoch 2 · DOM 5 角色桌宠骨架 + 音频池 + 双宠协同** | `G-005`, `G-006`, `G-007`, `G-008` | 移植 `hive-activity-tracker.cjs`（带 TTL 缓存）；注入 DOM `composer-dock`（16px 磁吸拖拽+翻边）、`inline-cat`、`corner-watermark`（含 `heroic-live` 2.5D APNG 生成工具）、`home-stage`、`ask-stage`；移植并发防炸麦 `audio-engine-helpers.cjs`、5 角色语音与 12 彩蛋矩阵；双向赋能 `Cat-Widget` 音频池并实现 `composer-dock` 防叠避让。<br>**验收**：纯逻辑几何/追踪/音频池/彩蛋单测 + Electron `--no-pets` 模拟宿主挂载/卸载闭环截图。 | `D-E2` |
| **Epoch 3 · 高阶控件 + 全息数据观测台 + 隐私/晶卡/开屏** | `G-009`, `G-010`, `G-011` | 拆解重构 [`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs) 联动挂载：模型选择器（9 套）、推理仪（4 套含滚轮）、思考卡（3 套）、3D 猫耳星钻（3 套）、导轨样式升级；移植 `telemetry-aggregator.cjs` + `quota-context-monitor.cjs` + 全息观测台（4 套含 5 角色星轨光雕 & 战报 PNG）；接入隐私脱敏、晶卡与双子星座/视频开屏。<br>**验收**：配额预测/菜单互斥/脱敏豁免单测 + 离线宿主 Playwright 4 套全息面板截图与 `destroy()` 100% 清理验证。 | `D-E3` |
| **Epoch 4 · 对话式 MCP + 用户显式授权 `app.asar` 通道** | `G-012`, `G-013` | 移植零依赖 `theme-studio-mcp.cjs`（11 工具 + Hub 一键安装 `mcp_config.json` 按钮）+ `SKILL.md`；移植 `asar-patcher.cjs` & `startup-asar-patcher.cjs`，在 Hub 设置“高级注入通道”中接入**强制二次确认弹窗**（说明风险、检测 Electron Integrity、不静默、不覆写 `.bak`、提供一键无损还原与兼容纯 CDP 退回）。<br>**验收**：MCP 11 工具 Stdio 端到端单测 + 合成虚拟 `app.asar` 原子应用/还原/回滚与未确认拒绝单测。 | `D-E4` |
| **Epoch 5 · 手机互联桥 + 原子自更新 + `src-hub` 总装回归** | `G-014`, `G-015`, `G-016` | 移植异步流式安全版 `mobile-bridge.cjs` / `mobile-connect-manager.cjs` / `desktop-live.cjs`（默认关闭，支持 LAN 配对码与 SSH 中继向导）与适配本仓 Release/CNB 的 `self-updater.cjs`；在 `src-hub` 4 分组架构内完成全部 UI 收口、`hostDetached` 记忆字段升级、预览窗第 4 视图伴随模式升级；更新 `CHANGELOG.md`（不私自构建安装包，除非用户后续下达构建指令）。<br>**验收**：`npm test` 全部通过（含安全/流式哈希/回滚测试）、DOM ID 100% 匹配、双模 Hub Playwright 冒烟 `0 consoleErrors`。 | `D-E5` |

### 变更禁区（继承用户方既有红线，借鉴不得绕过）
- **既有测试基线禁区**：[`package.json`](../package.json#L13) 中的 18 个测试套件（当前 131 条测试）必须全程 100% 通过，不得删减或放宽已有断言；`0%` 透明度零模糊、`0 :has()` 样式禁区不得被打破。
- **既有文档与版本锁死禁区**：保留 [`docs/BORROWING_PLAN.md`](../docs/BORROWING_PLAN.md)（BetterGravity 归档）、保留 [`LICENSE`](../LICENSE) (`AGPL-3.0-or-later`)；暂不私自修改版本号（当前 `0.5.6`）或运行 `npm run build:installers` / `git push`。
- **宿主与测试隔离禁区**：任何 `node tools/verify-runtime.cjs` 或 Playwright 冒烟测试**严禁直接操作本机日常数据目录**，必须传递 `--data-dir=<tmp> --no-pets` 与隔离端口，避免干扰用户正在运行的 `AntigravityTools.exe` 或真实 Antigravity IDE 会话。
- **反重复控制台禁区**：严禁移植 `gemineko-hive/sidecars/hive_board/` 为另一套配置控制面板。

---

## 七、待用户拍板与冻结确认清单（D7 / D8 门禁）

### 已于 `/grill-me` 六问交互拍板锁定的事项
- [x] **许可证与素材策略**：源码（MIT）与 `assets/` 174 个立绘/语音（CC BY-NC-SA 4.0）一并引入，物理隔离在 `Antigravity-Dream-Skin/assets/gemineko-hive/`，并在 `NOTICE.md` / `ASSETS.md` / `README.md` 明确声明非商用限制与署名（非法律意见）。
- [x] **注入通道策略**：保留纯 CDP 默认零侵入体验，将 `app.asar` 引导/0ms 启动补丁与无损还原加入工具内；启用时必须弹窗询问用户并经明确同意后才执行，选择权始终交给用户。
- [x] **桌宠骨架融合策略**：内外分层·双轨共存 + 骨架互通（宿主 DOM 接入 5 角色 5 锚点+磁吸拖拽+语音/音频池+12 彩蛋；保留现有双桌面窗口宠，与星语挂件自动防叠避让并共用 5 角色 APNG/音频池）。
- [x] **功能范围**：全量纳入簇 A（17 槽位/口令/消毒/性能/引导/`neko-zh`）+ 簇 B（模型/推理/思考卡/星钻/导轨）+ 簇 C（全息观测台/配额预测/热力图/PNG）+ 簇 D（隐私脱敏/晶卡/开屏）+ 簇 E（Theme Studio MCP）+ 簇 F（手机互联桥/原子更新器）。
- [x] **控制面布局**：`src-hub` 主控台（4 分组折叠）与系统托盘统一收口 + 宿主内高频微入口，不另起重复的 Sidecar 控制台。
- [x] **代码形态**：全部借入 `.mjs` 源码转写为 CommonJS（`.cjs`）合并进 `Antigravity-Dream-Skin/` 与 `shared/`。

### 冻结放行门禁（未获明确指令前，0 行代码改动）
- [ ] **请用户审阅并批准本《借鉴计划书》（`docs/BORROWING_PLAN_GEMINEKO_HIVE.md`），确认是否按 Epoch 1（`G-001` ~ `G-004`）开始执行代码移植与落地。**

---

## 八、报告自查清单（B10，全项显式核验，禁止跳过）

- ✅ **双项目登记表完整**：已记录用户项目（`Antigravity-tools` / `main` / `1669d773...`）与参考项目（`gemineko-hive` / `main` / `119ed751...`）完整路径、分支、SHA 与角色（D0 防锚定反转）。
- ✅ **差异表每条双端 `file:line`**：第 2 节 6 个维度全部绑定 `119ed751:<file>:<line>` ↔ `1669d773:<file>:<line>` 双端源码行证。
- ✅ **借鉴点每条带来源、证据级与落点**：第 3 节 `G-001`–`G-016`（共 16 条 ≤ 标准上限 20）均具备 `SHA:file:line`、证据等级（全部 L1 源码直证）、具体 `.cjs` 落点、迁移方式、D6 静态审计风险与可运行验收判据。
- ✅ **许可证判定记录完整**：第 4 节完整包含 `scripts/check_license.py` 结构输出、手工 L1 `LICENSE:1-38` 复核、`CC BY-NC-SA 4.0` 与 `AGPL-3.0-or-later` 冲突分析、4 层物理隔离边界及「非法律意见」声明。
- ✅ **意图判定记录在案**：已记录用户 `/grill-me` 全部 6 项拍板结果（含 MIT 转 `.cjs` + `CC BY-NC-SA` 物理隔离引入 + 可选 `app.asar` 弹窗征询同意 + `src-hub` 单一控制面）。
- ✅ **社区证据带日期与来源，`missing evidence` 单列**：第 5 节标明检索日期 `2026-12-06`，公开检索无 `gemineko-hive` 条目已明确单列 `missing evidence`，Electron ASAR Integrity/`EPERM` 与 CC-BY-NC-SA/AGPL 分离均给出权威检索来源与工程对应措施。
- ✅ **执行顺序 Vertical Slice 化且禁区未绕过**：第 6 节划分为 5 个可独立测试/回滚的 Epoch（`D-E1` ~ `D-E5`），并明确列出了测试、样式、隐私与版本锁死禁区。
- ✅ **D7/D8 冻结零业务代码改动**：本轮仅生成本计划文档，未修改任何现有源码、配置、许可证文件或参考仓库。
