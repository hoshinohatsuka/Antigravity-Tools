# Antigravity-tools v0.7.0 工程化重构与 Claude Code 体验对齐路线图

> **Baseline**: `Antigravity-tools` `v0.6.0` (`71b55f0`)  
> **定位**：双轨分层（专注工程模式 Pro + 二次元创意模式 Dream）、纯 CDP 深度宿主重构、全链路 Fork v2 与高频键盘工程工作流。

---

## 一、已对齐的 7 项核心决策

1. **双轨分层架构**：提供「专注工程模式 (Pro)」与「星梦二次元模式 (Dream)」一键切换；工程模式聚焦界面预设与编程效率，关闭壁纸/流光/桌宠/实验室等干扰元素；创意模式完整保留既有壁纸、双桌宠与次元实验室。
2. **新装首次引导**：新用户首次启动弹窗二选一（「专注工程模式 (Pro)」vs「星梦二次元模式 (Dream)」），选定后进入对应首屏；老用户从 `v0.6.0` 升级时 100% 保留原有 `hub.json` 配置不弹窗重置。
3. **仿 Claude Code Desktop 技术路线**：采用**纯 CDP 深度宿主重构预设**（零 `app.asar` 侵入、零破坏宿主 CSP），完整保留原生 Antigravity 编辑器、内置浏览器、工具授权、MCP 与快捷键，开关秒切换且无痕卸载。
4. **Claude Code Desktop 深度还原 + 一键净化**：暖羊皮纸浅色（`#FAF9F5`/`#F5F4EF`）& 暖炭黑深色（`#262624`/`#1F1E1D`）+ 陶土橙（`#D97757`）强调色 + `780px` 居中阅读栏 + 扁平助手正文 / 柔和石色用户卡片 + 紧凑折叠工具调用与 Diff 样式 + 悬浮圆角输入框（无流光）；启用时自动保存原装饰快照并静音装饰项，退出可无损复原。
5. **首批 4 套预装界面预设**：`Claude Code Desktop`、`Linear / Cursor Minimal`、`Catppuccin Dev Pro`、`星梦二次元 (Starlight Dream)`。
6. **全链路 Fork Chat v2**：优先读取本机完整 `transcript_full.jsonl` 与修改文件清单（防虚拟滚动丢历史），支持「原样继承 / 省流检查点 / Git Worktree 隔离」3 种分叉策略、持久化父子分支树与 Worktree 生命周期闭环。
7. **三大硬核效率组件**：输入框上方轻量工程状态细条（Git 分支/脏文件 + Context 占比 + 一键 Fork/`/compact`）、宿主内 `Alt+K` / `Ctrl+Shift+K` 命令面板、轮次级隔离索引 Git 检查点与 Diff 回看/安全回滚。

---

## 二、三阶段实施计划（Epoch 10 – Epoch 12）

| Epoch | 主题 | 核心模块与改动 | 验收红线 |
| --- | --- | --- | --- |
| **Epoch 10** | 双轨入口、首次模式选择与 4 套预装界面预设 | `shared/workspace-presets.cjs`、`claude-code-desktop.css`、`linear-cursor-minimal.css`、`src-hub/` 双轨切换/首次二选一/预设面板、`theme.cjs` 语义节点打标 | 新装/升级分流、快照无损还原、Pro/Dream Dark+Light + 宿主模拟全量 Playwright 验收 |
| **Epoch 11** | 全链路 Fork Chat v2、父子分支树与 Worktree 闭环 | `shared/fork-tree-store.cjs`、`conversation-tools.cjs` 完整 transcript 提取 + 3 种策略、宿主 Fork 策略轻弹窗与分支树抽屉 | 真实 Git 临时仓库多级分支树 + Worktree 创建/清理测试 + Playwright 交互验收 |
| **Epoch 12** | 工程状态细条、`Alt+K` 命令面板、轮次 Git 检查点与 `v0.7.0` 总验收 | `shared/git-checkpoint-store.cjs`（`GIT_INDEX_FILE` 零污染）、`pro-workbench-runtime.cjs`、跨阶段总回归与封版 | Git 仓库零污染、全量单元测试、静态红线 0 违规、全端截图复检 |

---

## 三、架构红线

- 默认 100% 纯 CDP 零 `app.asar` 侵入，`destroy()` 瞬间恢复宿主原貌；
- 严格零 `:has()`（包括便携 CSS 文件）、宿主运行时零 `.innerText`、零 `taskkill`、子进程 `shell: false`、`src-hub/preload.cjs` 仅依赖 `electron`；
- 绝不修改 `clone-projects/*`，测试统一运行在隔离临时目录。
