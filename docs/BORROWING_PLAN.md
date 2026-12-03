# 借鉴计划：Antigravity-tools ← BetterGravity（2026-12-04）

> 档位：标准 · 方法：`project-relay` 模式 D + `/grill-me` 决策对齐 · 双项目 SHA：用户 `a74ada70` / 参考 `7229c6e2` · 意图判定：混合安全策略——MIT 核心模块可裁剪移植并署名，PolyForm 非商用插件严格仅借理念 100% 净室重写（非法律意见，用户已拍板）

> [!IMPORTANT]
> **全局安全与架构红线（不可逾越）**
> 1. **零侵入宿主安装文件**：严禁采用 `BetterGravity` 的 `packages/patcher` 改写 `app.asar` 或剥离宿主 CSP，严禁调用 `Page.setBypassCSP`，严禁引入 `yolo` 自动审批绕过或 `gemini-api-key` 本地证书劫持代理。
> 2. **零污染原生 Settings**：所有新增功能开关与管理入口统一收敛在 `Antigravity-tools` 自身主控台（[`src-hub/`](../src-hub/)）与系统托盘菜单中，绝不向 Antigravity 原生 `Settings` 弹窗注入附加菜单。
> 3. **零触碰 Discord**：完全排除 `presence.ts` 的 Discord IPC 逻辑；改为在星语猫娘桌宠（[`Antigravity-Cat-Widget/`](../Antigravity-Cat-Widget/)）对话气泡内展示 Agent 实时思考/空闲状态与陪伴时长。
> 4. **严格许可证隔离**：`community/plugins/timeslip` 为 `PolyForm Noncommercial 1.0.0`（与本仓 `AGPL-3.0-or-later` 不兼容），全程不读取、不复制其任何源码或样式，时间线导轨、对话导出与提示词卡片库均由本仓 100% 净室自研实现。

---

## 一、双项目登记表（D0 锚定，防角色反转）

| 角色 | 仓库名称 | 本地路径 / 远端地址 | 分支 | commit SHA | 当前基线状态 |
|---|---|---|---|---|---|
| **用户项目（半成品，B 引擎）** | `Antigravity-tools` | 仓库根目录（`https://github.com/hoshinohatsuka/Antigravity-Tools`） | `main` | `a74ada709a87e739a022836c45b9a99c250d740c` | v`0.4.1` + 工作区已完成 15 主题色/全局字体/四语翻译改造（`npm test` 95/95 通过） |
| **参考项目（分析对象，A 引擎）** | `BetterGravity` | `../clone-projects/BetterGravity`（`https://github.com/YashjitPal/BetterGravity`） | `main` | `7229c6e20af812a7df26b38207275031323331a7` | v`3.0.0` 只读克隆，位于 `project/` 仓库目录外，零执行 |

```mermaid
flowchart TB
    Hub["Antigravity-tools 主控台与系统托盘 (src-hub)"]
    ThemeEng["便携 .css 与文件夹主题引擎 (css-themes.cjs)"]
    Vault["提示词卡片库与对话导出器 (conversation-tools.cjs)"]
    CdpBridge["本机回环 CDP + Runtime.addBinding 0ms 双向通道"]
    HostUI["Antigravity 宿主工作台 (22 Token + Willow 精修 + 右侧时间线导轨 + 输入框旁快捷图标)"]
    CatPet["星语猫娘桌宠气泡 (顶栏实时思考/空闲秒表胶囊 + 陪伴状态详情页)"]

    Hub --> ThemeEng
    Hub --> Vault
    Hub --> CatPet
    ThemeEng --> CdpBridge
    Vault --> CdpBridge
    CdpBridge <--> HostUI
```

---

## 二、差异对比表（D2，双端可回溯）

| 维度 | 参考方 `BetterGravity`（`7229c6e2`） | 用户方 `Antigravity-tools`（`a74ada70`） | 差异与借鉴价值 | 证据（`SHA:file:line` 双端） |
|---|---|---|---|---|
| **目标与需求** | 面向 Antigravity 2.0 的社区插件与 `.css` 主题平台，含便携 `.css` 主题、Willow 细节精修、长对话时间线/导出/提示词片段 | 面向 Antigravity 的零侵入桌面增强套件，已具备流式视频/GIF 壁纸、15 套深浅双色预设、全局字体、四语翻译、SQLite 上下文监控与双桌宠同屏 | 我方在多媒体壁纸、多语言、字体与双桌宠上领先；参考方的便携 `.css` 主题生态、22 Token 映射、Willow 宽度/流光线与会话时间线/导出/提示词库可补齐我方高频工作流空白 | 参考 `7229c6e2:README.md:31-115` ↔ 用户 `a74ada70:src-hub/main.cjs:87-180` |
| **架构分层** | `packages/patcher` 解包改写 `app.asar` 注入主进程钩子并剥离 CSP，更新后需守护进程重打补丁 | 独立 Electron 主进程通过本机 `DevToolsActivePort` 回环 CDP 注入 `installTheme`，宿主文件零修改，退出即 100% 还原 | **不借鉴** `app.asar` 补丁层；但可升级我方 `Cdp` 客户端监听 `Runtime.bindingCalled` 事件，在不改 CSP 下获得 0ms 宿主→主控台反向通信能力 | 参考 `7229c6e2:docs/architecture.md:1-95` ↔ 用户 `a74ada70:shared/host.cjs:7-24` |
| **编程语言与运行时** | TypeScript + `pnpm` workspace + `esbuild` + `vitest`（Node `>=22`） | 原生 CommonJS（`.cjs`）+ Electron `45.1.0`（Node `24.15.0` 内置 `node:sqlite`）+ `node:test` + Playwright | 同为 Node 22+ / Chromium 环境；参考方的纯函数模块（头部元数据解析、本地资源折叠打包）可低成本转化为零构建步骤的 `.cjs` 领域模块 | 参考 `7229c6e2:package.json:9-46` ↔ 用户 `a74ada70:package.json:1-42` |
| **模块边界（主题与面板）** | `theme-api` 解析 `@name/@author` 注释头，`theme-bundle.ts` 将文件夹主题 `@import` 与本地 `url()` 折叠为单字符串，挂载于原生 `Settings` 弹窗 | `theme-loader.cjs` 负责壁纸校验，`settings.cjs` 管 6 项深浅色板，控制界面位于独立 `src-hub` 主控台与托盘菜单 | 移植 `.css`/文件夹主题折叠引擎与 22 个原生 `:root` Token（带 `!important` 覆盖宿主内联变量），管理入口严格保留在 `src-hub` 与托盘菜单 | 参考 `7229c6e2:packages/theme-api/src/index.ts:37-58`、`packages/runtime/src/main/theme-bundle.ts:207-234` ↔ 用户 `a74ada70:Antigravity-Dream-Skin/src/host/theme.cjs:170-260` |
| **选型理由（状态与会话工具）** | `presence.ts` 用 `node:net` 连 Discord IPC 展示思考/空闲时长；`timeslip` 提供聊天时间线、导出与提示词卡片（非商用协议） | `widget-service.cjs` 已有 `TranscriptAdapter` 实时捕获 `turnRunning`/`turnDone` 步骤与星语猫娘 5 页气泡；`ContextMonitor` 已直读 `transcript_full.jsonl` | 用我方现成的 `TranscriptAdapter` 状态机驱动星语猫娘气泡秒表胶囊与「陪伴状态」页（零 Discord 依赖）；基于 `ContextMonitor` 与 CDP 净室自研时间线导轨、导出器与提示词卡片库 | 参考 `7229c6e2:packages/runtime/src/main/presence.ts:192-260`、`community/plugins/timeslip/README.md:5-12` ↔ 用户 `a74ada70:Antigravity-Cat-Widget/src/main/widget-service.cjs:521-554` |
| **性能手法** | `docs/performance.md` 与 `world/has.ts` 实测证明 Chromium 中 `:has()` 单次 class 变更引发 58ms 全文档样式失效；采用零 `:has()`、稳定 `[data-testid]` 与读写分离批处理 | `theme.cjs:150` 仍存在 `.agy-sheet :has(>.md-sticky-message-bleed)` 规则，`scan()` 内部分支存在交错读取 `getBoundingClientRect()` 与写属性 | 消除 `theme.cjs` 中唯一的 `:has()` 规则（改由 JS 标记父级属性），引入 `[data-testid="agent-input-box"]` 等稳定锚点，并将 `scan()` 彻底重构为「先集中测量、后守卫写入 + `takeRecords()`」 | 参考 `7229c6e2:docs/performance.md:14-120`、`packages/runtime/src/world/has.ts:1-32` ↔ 用户 `a74ada70:Antigravity-Dream-Skin/src/host/theme.cjs:150`、`601-654` |

---

## 三、借鉴点清单（D3 / D6）

| # | 借鉴点名称 | 借鉴类型 | 来源（`SHA:file:line` + 证据级） | 用户落点 | 工作量 | 迁移方式 | 引入风险（D6） | 状态 |
|---|---|---|---|---|---|---|---|---|
| **B-001** | 便携 `.css` / 文件夹主题引擎 + 22 原生 Token + 内置双主题 | 架构模式 / 框架选型 | `7229c6e2:packages/theme-api/src/index.ts:31-58`（L1）、`packages/runtime/src/main/theme-bundle.ts:26-234`（L1）、`docs/themes.md:66-109`（L2）、`community/themes/midnight.css:1-53`（L1）、`community/themes/catppuccin-turbo.css:1-120`（L1） | [`css-themes.cjs`](../Antigravity-Dream-Skin/src/domain/css-themes.cjs)（新增）、[`settings.cjs`](../Antigravity-Dream-Skin/src/domain/settings.cjs)、[`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs) | M | MIT 裁剪移植 + 署名（剔除远程 URL 拉取，纯离线安全） | 低（静态风险：文件夹路径穿越与 `@import` 环已加根路径护栏与 8MB 上限） | 已批准实施 |
| **B-002** | 主控台/托盘统一承载新菜单 + CDP `Runtime.addBinding` 双向桥 | 架构模式 | `7229c6e2:docs/themes.md:96-109`（L2，稳定选择器参考）；用户拍板否定 `world/settings/host.ts` 原生弹窗注入 | [`shared/host.cjs`](../shared/host.cjs)、[`host-controller.cjs`](../Antigravity-Dream-Skin/src/domain/host-controller.cjs)、[`src-hub/main.cjs`](../src-hub/main.cjs) | S | 100% 自研实现 | 低（纯本机回环 CDP 原生协议绑定，零网络端口新增、零 CSP 影响） | 已批准实施 |
| **B-003** | 流式输出零卡顿 DOM/CSS 性能重构 | 性能手法 | `7229c6e2:docs/performance.md:14-223`（L2 benchmark）、`packages/runtime/src/world/has.ts:1-29`（L1 原理证据） | [`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs#L150)（第 150 行及第 601-656 行） | S | 原理借鉴重写 | 低（可验证假设：消除 `:has()` 后规避 Chromium 全文档祖先链样式失效） | 已批准实施 |
| **B-004** | 长对话右侧时间线导轨 + 对话导出 Markdown/JSON + 提示词卡片库 + 输入框旁快捷图标 | 产品设计思路 | `7229c6e2:community/plugins/timeslip/README.md:1-12`（L2 功能描述；**零源码读取**） | [`conversation-tools.cjs`](../shared/conversation-tools.cjs)（新增）、[`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs)、[`src-hub/renderer/`](../src-hub/renderer/) | M | **100% 净室重写**（严禁抄 `timeslip` 任何代码） | 低（导轨与快捷图标均可一键关闭，销毁时完整移除 DOM 节点） | 已批准实施 |
| **B-005** | Willow 工作台细节精修（阅读宽度滑块 / 顶部流光线 / 窄滚动条与选中高亮） | 产品设计思路 / 样式工程 | `7229c6e2:community/themes/midnight.css:18-53`（L1）、`docs/themes.md:88-95`（L2，`--max-conversation-width` 与 `body::before` 约束） | [`settings.cjs`](../Antigravity-Dream-Skin/src/domain/settings.cjs)、[`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs)、[`src-hub/renderer/`](../src-hub/renderer/) | S | MIT 适配 + 参数化封装 | 低（通过独立 `html` 类名与 `:root` 变量控制，关闭即恢复宿主原宽） | 已批准实施 |
| **B-006-Cat** | 星语猫娘气泡实时 Agent 思考/空闲秒表胶囊 +「陪伴状态」详情页 | 产品设计思路（用户重定位） | `7229c6e2:packages/runtime/src/main/presence.ts:192-235`（L2 阶段计时概念；**不碰 Discord**） | [`widget-service.cjs`](../Antigravity-Cat-Widget/src/main/widget-service.cjs)、[`index.html`](../Antigravity-Cat-Widget/src/renderer/index.html)、[`renderer.cjs`](../Antigravity-Cat-Widget/src/renderer/renderer.cjs) | M | 100% 净室自研实现 | 低（秒表定时器仅在气泡展开时刷新文本，收起时 0% 额外渲染开销） | 已批准实施 |

### 逐条实施规格（模板 15）

#### B-001 便携 `.css` / 文件夹主题引擎 & 22 原生 Token 全覆盖
- **借鉴类型**：架构模式 / 样式工程
- **来源**：`BetterGravity` `packages/theme-api/src/index.ts:31-58`、`packages/runtime/src/main/theme-bundle.ts:26-234`、`community/themes/midnight.css:1-53`、`community/themes/catppuccin-turbo.css:1-1327`（commit `7229c6e2`，证据 L1）
- **用户落点**：新增 [`Antigravity-Dream-Skin/src/domain/css-themes.cjs`](../Antigravity-Dream-Skin/src/domain/css-themes.cjs) 与内置主题目录 `Antigravity-Dream-Skin/assets/css-themes/`（含 `midnight.css`、`catppuccin-turbo.css`）；扩展 [`migration.cjs`](../src-hub/migration.cjs) 增加 `~/.antigravity-tools/themes/` 目录；升级 [`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs) 挂载 `<style id="agy-custom-themes-v2">`，并将 15 套内置配色预设同步映射至宿主全部 22 个 `:root` 原生变量（以 `"important"` 优先级写入 `document.documentElement`，并在 `savedStyles` 中记录原值与原 priority 实现无损还原）。
- **引入风险（D6）**：单模块零外部依赖，可独立单测；显式移除参考方 `remoteThemeStub` 与远程 `@import` 提升逻辑，杜绝外部网络请求与隐私追踪；本地 `@import` 与 `url()` 强制校验 `path.resolve` / `path.relative` / `fs.realpathSync` 不越出主题根目录，限制单文件 `<= 2MB`、文件夹 `<= 8MB`。
- **验收**：`npm test` 验证头部元数据解析、`../` 越界拦截、循环 `@import` 防御、22 个 `:root` 变量 `!important` 注入与 `destroy()` 100% 还原。

#### B-002 主控台与系统托盘统一菜单 + CDP `Runtime.addBinding` 反向通信桥
- **借鉴类型**：架构模式
- **来源**：`BetterGravity` `docs/themes.md:96-109`（commit `7229c6e2`，证据 L2）；按用户拍板否定 `packages/runtime/src/world/settings/host.ts` 的宿主原生 `Settings` 注入方案
- **用户落点**：升级 [`shared/host.cjs`](../shared/host.cjs#L12-L24) 的 `Cdp` 类支持 `options.onEvent(method, params)`；在 [`host-controller.cjs`](../Antigravity-Dream-Skin/src/domain/host-controller.cjs#L113-L140) 连接时注册 `Runtime.enable` 与 `Runtime.addBinding({ name: "__agyToolsSend" })`（附带 `this.owner` 令牌校验防伪造）；在 [`src-hub/main.cjs`](../src-hub/main.cjs) 与 [`src-hub/renderer/`](../src-hub/renderer/) 新增主题管理、Willow 精修、会话增强标签页及托盘子菜单。
- **引入风险（D6）**：单向依赖 `src-hub -> HostController -> Cdp`，绑定回调校验 payload JSON 长度（`<= 4MB`）与 `owner` 字段。
- **验收**：单测模拟 CDP `Runtime.bindingCalled` 事件帧，验证 `HostController` 准确分发导出与提示词动作且拒绝非法 `owner`。

#### B-003 流式输出零卡顿 DOM/CSS 性能重构
- **借鉴类型**：性能手法
- **来源**：`BetterGravity` `docs/performance.md:14-223`、`packages/runtime/src/world/has.ts:1-29`（commit `7229c6e2`，证据 L1/L2）
- **用户落点**：[`Antigravity-Dream-Skin/src/host/theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs#L150)
- **核心改动**：
  1. 将原 `.agy-sheet :has(>.md-sticky-message-bleed)` 替换为 `.agy-sheet [data-agy-bleed-wrap]`，在 `scan()` 中通过查询 `.md-sticky-message-bleed` 的 `parentElement` 直接打标，彻底将注入基础样式表中的 `:has()` 数量清零。
  2. 在 `scan()` 中优先使用稳定选择器 `[data-testid="agent-input-box"]`、`[data-testid="conversation-list-sidebar"]`、`[data-testid="title-menu-bar"]`，并将全部 `getBoundingClientRect()` / `getComputedStyle()` 集中到只读阶段执行完毕后，再统一执行属性与变量写入，末尾调用 `observer?.takeRecords?.()` 吞掉自身写入产生的观察队列。
- **验收**：单测断言注入 `<style>` 文本不包含 `:has(`，且流式新增消息节点时属性标记与还原计数准确。

#### B-004 长对话右侧时间线导轨 + 对话导出 Markdown/JSON + 常用提示词卡片库 + 输入框旁快捷图标
- **借鉴类型**：产品设计思路（**100% 净室自研**）
- **来源**：`BetterGravity` `community/plugins/timeslip/README.md:1-12`（commit `7229c6e2`，证据 L2；因 `PolyForm Noncommercial 1.0.0` 协议限制，未读取亦不复制任何源码）
- **用户落点**：新增 [`shared/conversation-tools.cjs`](../shared/conversation-tools.cjs)；更新 [`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs)、[`host-controller.cjs`](../Antigravity-Dream-Skin/src/domain/host-controller.cjs)、[`src-hub/main.cjs`](../src-hub/main.cjs) 与主控台前端。
- **核心设计**：
  1. **常用提示词卡片库（`PromptVault`）**：持久化于 `~/.antigravity-tools/prompts.json`（预置高保真压缩、对抗式代码审查、架构拆解、根因排查 4 张实用卡片），支持在主控台增删改查、一键复制或通过 CDP 直接填入 Antigravity 输入框 `[data-testid="agent-input-box"]`。
  2. **对话导出器（`exportConversation`）**：优先结合本机活跃会话 `transcript_full.jsonl`（由 `ContextMonitor` 定位）与宿主当前可见对话轮次，一键导出结构清晰的 `.md` 或 `.json` 文件（可选是否包含思考链 `thinking` 与工具调用 `tool_calls`）。
  3. **右侧时间线跳转导轨（`#agy-tools-timeline-rail`）**：开启 `timelineRailEnabled` 后，在聊天视口右侧边缘渲染零模糊轻量圆点导轨（区分用户提问与 Agent 回复节点），悬停预览该轮摘要前 48 字，点击平滑滚动定位（`scrollIntoView`）。
  4. **宿主输入框旁快捷图标（`#agy-tools-composer-btn`）**：开启 `composerQuickBtnEnabled` 后，在 `[data-testid="agent-input-box"]`（或 `.surface-composer`）旁挂载一枚精致的 `✦` 按钮，点击弹出轻量浮层：一键点击插入任意提示词卡片、一键触发导出 Markdown / JSON；在 `Antigravity-tools` 主控台或托盘关闭开关时立即无痕卸载。
- **验收**：单测覆盖 `PromptVault` CRUD、JSONL/DOM 双源 Markdown 与 JSON 导出格式、宿主时间线节点生成与快捷图标挂载/卸载。

#### B-005 Willow 工作台细节精修
- **借鉴类型**：产品设计思路 / 样式工程
- **来源**：`BetterGravity` `community/themes/midnight.css:18-53`、`docs/themes.md:88-95`（commit `7229c6e2`，证据 L1/L2）
- **用户落点**：[`Antigravity-Dream-Skin/src/domain/settings.cjs`](../Antigravity-Dream-Skin/src/domain/settings.cjs)、[`theme.cjs`](../Antigravity-Dream-Skin/src/host/theme.cjs)、主控台 `🎨 UI 配色与主题` 页。
- **核心设计**：新增 3 项独立可开关的精修能力：
  1. **对话阅读区最大宽度滑块**（`willowMaxWidthEnabled` + `willowMaxWidthPx: 640..1800`）：动态设置 `:root { --max-conversation-width: <N>px !important }`，解决宽屏显示器上阅读行过长或过窄痛点；
  2. **窗口顶部极细主题流光线**（`willowTopAccentLine`）：通过 `body::before`（避开宿主 `html` 不渲染伪元素的坑）绘制 2px 主题色柔和渐变流光线；
  3. **细腻窄滚动条与选中高亮跟随**（`willowSlimScrollbar`）：让 `::-webkit-scrollbar-thumb` 与 `::selection` 自动跟随当前主题强调色。
- **验收**：单测与主控台实时预览联动校验 3 项开关启停及 CSS 变量精确回滚。

#### B-006-Cat 星语猫娘对话气泡「Agent 实时思考/空闲与陪伴时长」
- **借鉴类型**：产品设计思路（用户定制重定位，完全替代 Discord）
- **来源**：状态阶段计时启发自 `presence.ts:192-235`（commit `7229c6e2`，证据 L2），底层依托本仓自有 `TranscriptAdapter` 与 `WidgetStateMachine`
- **用户落点**：[`widget-service.cjs`](../Antigravity-Cat-Widget/src/main/widget-service.cjs)、[`activity-tracker.cjs`](../Antigravity-Cat-Widget/src/domain/activity-tracker.cjs)（新增）、[`settings.cjs`](../Antigravity-Cat-Widget/src/domain/settings.cjs)、[`index.html`](../Antigravity-Cat-Widget/src/renderer/index.html)、[`widget.css`](../Antigravity-Cat-Widget/src/renderer/widget.css)、[`renderer.cjs`](../Antigravity-Cat-Widget/src/renderer/renderer.cjs)
- **核心设计**：
  1. **主进程状态与跨午夜陪伴账本**：在 `activity-tracker.cjs` 与 `widget-service.cjs` 维护 `agentActivity`（`phase: "thinking" | "idle" | "error" | "offline"`、`phaseStartedAt`、`todayThinkingMs`、`todayCompletedTurns`），持久化当日累计思考毫秒数至 `cat-widget/activity-today.json`（按本地日期 `YYYY-MM-DD` 自动跨午夜归零，忽略启动时的 `historical` 历史日志重放以免虚增时长）。
  2. **气泡顶栏实时动态秒表胶囊（`#state-pill`）**：在 `.agy-bubble__title` 的 `#ctx-pill` 旁常驻紧凑胶囊（如 `⚡ 01:24` / `💤 12m`），点击直接跳转至「陪伴状态」详情页。
  3. **新增「陪伴状态」（`status`）气泡翻页**：展示当前 Agent 实时状态徽章、本轮思考/空闲读秒、今日累计思考陪伴时长、今日已完成模型步数，并同步在主控台「双桌宠管理」页与托盘菜单实时显示。
- **验收**：单测覆盖 `idle -> thinking -> idle` 计时累加、`historical` 事件过滤、跨日自动清零及 `bubblePage: "status"` 合法性校验。

---

## 四、许可证判定记录（D7，非法律意见，最终由用户拍板）

### 1. 结构检测与子目录逐级核查表（模板 16）

| 检测对象 | LICENSE 文件 | SPDX 标识 | `check_license.py` 结构检测 | 缺失 / 矛盾 / 子模块特例 | 兼容性与处置判定（非法律意见） |
|---|---|---|---|---|---|
| **用户项目** `Antigravity-tools` | `LICENSE`、`NOTICE.md` | `AGPL-3.0-or-later`（保留上游 `MIT` 归因） | `ok: true`，`issues: []` | 无矛盾 | 主仓库许可证为 `AGPL-3.0-or-later`；须保持 [`NOTICE.md`](../NOTICE.md) 中 `Copyright (c) 2026 Monokumakuki` 等原有声明不变 |
| **参考项目根仓** `BetterGravity` | `LICENSE` | `MIT` | `ok: true`，`issues: []` | 根仓一致为 `MIT` | ✅ **兼容**：MIT 宽松协议代码可裁剪并入 `AGPL-3.0-or-later`，须在 [`NOTICE.md`](../NOTICE.md) 保留 `Copyright (c) 2026 BetterGravity Contributors` 与许可声明，并在计划与注释中标注 `SHA+file:line` |
| **参考子主题** `midnight.css` / `catppuccin-turbo.css` | 继承根仓 `MIT`（源引 `catppuccin/catppuccin` `MIT`） | `MIT` | 头部 `@source` 指向 MIT 仓 | 无矛盾 | ✅ **兼容**：可作为内置 `.css` 主题随包分发，在 [`NOTICE.md`](../NOTICE.md) 与 [`ASSETS.md`](../ASSETS.md) 补充 BetterGravity 与 Catppuccin 归因 |
| **参考子插件** `community/plugins/timeslip` | `community/plugins/timeslip/LICENSE` | `PolyForm-Noncommercial-1.0.0` | 子目录独立非商用许可证 | ⚠️ **关键冲突**：禁止商业用途条款属于附加限制，与 `AGPL-3.0` 第 7/10 条不兼容 | 🚫 **严禁抄代码**：已升级用户确认——全程**零读取、零复制** `timeslip/index.js` 与 `styles/timeline.css`，`B-004` 仅参考 `README.md` 的功能概念进行 **100% 净室自研重写** |
| **参考子插件** `community/plugins/pets/skills/hatch-pet` | `LICENSE.txt`、`NOTICE.txt` | `Apache-2.0` | 子目录独立声明 | 本次不涉及该模块 | 不适用：我方已有完整的星语猫娘与哈基米双桌宠，本次不借鉴 `pets` 插件 |

---

## 五、社区证据（D5）

| 查询词 | 来源域名 / 平台 | 检索日期 | 来源类型 | 可访问状态 | 关键事实与交叉验证结论 |
|---|---|---|---|---|---|
| `"YashjitPal/BetterGravity" OR "BetterGravity" Antigravity` | `github.com/YashjitPal/BetterGravity`、`reddit.com`、`youtube.com` | `2026-12-04` | 官方仓库 / 一手社区讨论 | 可访问（公开检索） | 社区最认可的核心亮点集中在「零构建拖入 `.css` 即时换肤」与「Willow 干净阅读界面」；同时证实其底层依赖改写 `app.asar` 实现注入 |
| `"BetterGravity" issues OR license OR theme Antigravity` | `github.com/YashjitPal/BetterGravity`、`skillsllm.com` | `2026-12-04` | 官方文档 / 社区索引 | 可访问（公开检索） | 明确指出两大社区痛点：① 仅支持独立版 `Antigravity 2.0`，不支持基于 VS Code 的 `Antigravity IDE`；② 官方宿主每次升级会覆盖程序文件导致补丁失效（需重打补丁或守护进程）。**代码交叉验证一致**：印证了我方坚持「外部 CDP 零修改宿主安装文件」架构的正确性 |
| 知乎 / 小红书 / X（登录态深层帖） | `zhihu.com`、`xiaohongshu.com`、`x.com` | `2026-12-04` | 社交平台 | `missing evidence`（未登录墙 / 索引稀少） | 按 `community-research.md` 规范单列为 `missing evidence`，不以摘要臆测结论；技术判断以 L1 本机克隆源码与实测为准 |

---

## 六、对抗式审查与墨菲定律防御矩阵

| 编号 | 潜在故障场景（墨菲定律） | 架构级根治方案 |
|---|---|---|
| **M-01** | Antigravity 宿主在 `<html>` 标签上直接写内联样式（如 `--background`），导致普通 `:root` 规则或无 `!important` 的 `setProperty` 完全不生效 | `theme.cjs` 扩展 `variable(el, prop, value, priority)` 支持传入 `"important"`，对 22 个原生 Token 与 `--max-conversation-width` 使用 `important` 写入；同时 `savedStyles` 已保存原 `priority`，关闭时 100% 恢复宿主原始内联优先级 |
| **M-02** | 用户导入恶意或残损的文件夹主题，内部通过 `@import "../../secret"` 越界读取任意本机文件，或 `a.css <-> b.css` 互相 `@import` 死循环卡死主进程 | `css-themes.cjs` 对所有 `@import` 与 `url()` 目标强制执行 `path.resolve` + `path.relative` + `fs.realpathSync` 边界检查（拒绝 `..`、符号链接逃逸与盘符切换），并用调用栈 `chain` 数组拦截循环引用，外加 8MB 体积硬上限 |
| **M-03** | 宿主聊天输入框可能是 `<textarea>` 或 Lexical/ProseMirror `[contenteditable="true"]` 富文本节点，直接赋 `.value` 会被 React 状态机吞掉 | 输入框快捷插入逻辑同时兼容两种形态：对 `[contenteditable="true"]` 先 `focus()` 再调用 `document.execCommand("insertText", false, text)`（回退 `InputEvent`）；对 `HTMLTextAreaElement` 调用原型链 `nativeInputValueSetter` 并派发冒泡 `input` 事件 |
| **M-04** | 星语猫娘启动瞬间，`TranscriptAdapter` 扫描最近 64 份历史会话文件，若把历史未闭合步骤计入今日思考时长，会导致启动即跳出几百小时假数据 | `activity-tracker.cjs` 与 `widget-service.cjs` 严格检查 `!event.historical`：仅实时新增的模型运行区间才计入 `phaseStartedAt` 与 `todayThinkingMs`，且设置单轮最大超时上限（30 分钟无新日志自动封顶）防止异常断尾永久计时 |
| **M-05** | 猫娘气泡收起（`closed === true`）时若每秒仍在后台跑 DOM 更新定时器，会平白消耗桌面空闲 CPU | `renderer.cjs` 的 1s 秒表刷新严格受 `if (closed || document.hidden || !snapshot?.settings?.bubbleOn) return;` 门控，气泡收起时零 DOM 读写 |
| **M-06** | 用户在 Antigravity 内把所有皮肤壁纸都关了，只开启了「右侧时间线导轨」或「便携 `.css` 主题」，结果 `HostController` 判定 `enabled === false` 直接断开不注入 | 升级 `host-controller.cjs` 的 `hostModActive` 判定条件，涵盖 `activeCssThemes.length > 0`、`willow*` 三项开关、`timelineRailEnabled` 与 `composerQuickBtnEnabled`；同时 `theme.cjs` 将皮肤底色、`.css` 主题、Willow 精修、时间线导轨解耦为各自独立的开关分支 |

---

## 七、执行顺序（D4 垂直切片，已批准一步到位落地）

- [x] **Step 0 — 落盘模式 D 权威计划书与归因文件**：生成 `docs/BORROWING_PLAN.md`，更新 `NOTICE.md` 与 `ASSETS.md` 第三方 MIT 归因（保留原有 `Monokumakuki` 版权声明不变）。
- [x] **Slice 1 — 便携 `.css`/文件夹主题引擎 + 22 原生 Token + Willow 精修 + `:has()` 性能清零（B-001 / B-003 / B-005）**
- [x] **Slice 2 — CDP 0ms 反向桥 + 净室会话三件套：时间线导轨、对话导出与提示词卡片库（B-002 / B-004）**
- [x] **Slice 3 — 星语猫娘气泡实时 Agent 思考/空闲秒表胶囊与「陪伴状态」翻页（B-006-Cat）**
- [x] **Slice 4 — `Antigravity-tools` 主控台与系统托盘全链路接入**
- [x] **Slice 5 — 全量自动化测试与端到端冒烟验收**

---

## 八、已拍板决策归档（`/grill-me` 全 6 问对齐完毕）

- [x] **架构与版权门禁（Q1）**：严守零修改 `app.asar` / 零破除 CSP 红线；MIT 模块裁剪移植并归因，`PolyForm Noncommercial 1.0.0` 插件（`timeslip`）严格仅借理念、100% 净室重写。
- [x] **功能范围（Q2）**：纳入 `B-001` ~ `B-005`；**完全不碰 Discord**，将 Agent 思考/空闲状态与时长放入星语猫娘桌宠气泡。
- [x] **菜单边界（Q3）**：所有新功能控制入口均放在 `Antigravity-tools` 主控台与托盘菜单中，**绝不修改 Antigravity 原生 Settings 弹窗**。
- [x] **会话三件套交互落点（Q4）**：`Antigravity-tools` 主控台与托盘提供完整管理与开关；开启后在宿主聊天区右侧显示时间线导轨，并在宿主聊天输入框旁提供可开关小快捷图标调出提示词卡片与对话导出。
- [x] **猫娘气泡展示形态（Q5）**：气泡顶栏常驻实时动态秒表胶囊（如 `⚡ 01:24` / `💤 12m`）+ 新增「陪伴状态」翻页展示本轮耗时、今日累计思考陪伴时长与完成轮次。
- [x] **交付与执行门禁（Q6）**：批准本计划后一步到位——先生成仓库内 `docs/BORROWING_PLAN.md`，紧接着按上述垂直切片完成全部代码落地与测试验收。

---

## 九、报告自查清单（B10，逐项核验，零静默跳过）

- ✅ **双项目登记表完整**：已锚定各自本地路径、远端仓库、`main` 分支、`commit SHA`（`a74ada70` / `7229c6e2`）与角色，防止角色反转。
- ✅ **差异表每条双端 `file:line`**：6 大维度均绑定各自 commit SHA 与精确代码文件行号。
- ✅ **借鉴点每条带来源（`SHA+file:line+证据级`）与落点**：`B-001` ~ `B-006-Cat` 全部具备精确来源、证据等级（L1/L2）、用户仓落点文件、工作量与 D6 风险评估。
- ✅ **许可证判定记录完整，恒标「非法律意见」**：已运行 `check_license.py`（`ok: true`），并逐子目录排雷捕获 `timeslip` 的 `PolyForm Noncommercial 1.0.0` 冲突，给出 100% 净室重写隔离方案。
- ✅ **意图判定记录在案（借代码 vs 仅理念，用户拍板）**：已在 `/grill-me` 第 1~6 问逐项由用户确认拍板。
- ✅ **社区证据带 URL/域名 + 日期，`missing evidence` 单列**：已完成公开检索交叉验证，并将登录墙平台单列为 `missing evidence`。
- ✅ **执行顺序 Vertical Slice 化，禁区未绕过**：严格遵循零改 `app.asar`、零破 CSP、零碰原生 `Settings`、零碰 Discord 红线，按端到端垂直切片组织开发与验收。
