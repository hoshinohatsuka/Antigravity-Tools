---
name: antigravity-theme-studio
description: 使用 Antigravity Theme Studio MCP（`antigravity-theme-studio`）通过自然语言对话或参考图，对 Antigravity 主窗口的 14 个 CSS 视觉控件与 17 大「控件商店（Widget Store）」交互槽位执行实时热预览定制、安全校验、AGY1 / GHIVE1 / GWIDGET1 分享口令导出与社区投稿。
---

# Antigravity Theme Studio MCP — 对话式主题与控件定制指南

当用户希望用自然语言修改 Antigravity 的主题配色、玻璃质感、输入栏样式或 17 大控件商店交互形态时，请调用 `antigravity-theme-studio` 提供的 11 个 MCP 工具，让更改落盘到 `~/.antigravity-tools/` 并通过本机回环 SSE 热生效。

## 1. 核心能力总览（11 个工具）

| 工具名 | 用途 |
|---|---|
| `theme_studio_get_spec` | 获取 14 个 CSS 控件槽位、17 大控件商店交互槽位、22 项 CSS 属性白名单与在线连接状态 |
| `theme_studio_inspect_current` | 读取当前配置、激活主题包、17 大槽位实时挂载摘要与本地主题列表 |
| `theme_studio_patch_theme` | 增量或整套定制主题包并可选同步切换 `widgetSlots`（默认自动热预览） |
| `theme_studio_validate_pack` | 对主题包对象或 `AGY1:` / `GHIVE1:` 口令执行 XSS/越界选择器/关系伪类安全校验 |
| `theme_studio_export_share` | 导出可分享的 `AGY1:...`（或 `GHIVE1:`）口令与分享文案 |
| `theme_studio_submit_to_wall` | `mode="prepare"` 生成预填 GitHub Issue 链接；仅用户确认后传 `confirmPublish=true` 执行 `gh_issue` |
| `theme_studio_reset_or_switch` | 切换或还原官方主题包、社区包或原生样式 |
| `theme_studio_list_widgets` | 查询 17 大控件槽位及官方内置 / 本地已安装控件包 |
| `theme_studio_set_widget_slot` | 安全校验后切换指定槽位为目标包 ID 或 `"native"`（拦截未知幽灵 ID） |
| `theme_studio_validate_widget_pack` | 校验单控件包 JSON 或 `GWIDGET1:` / `AGYW1:` 口令安全性 |
| `theme_studio_export_widget_share` | 导出单控件 `AGYW1:` / `GWIDGET1:` 口令及控件商店导入文案 |

## 2. 安全红线（必须严格遵守）

1. **禁止高危规则与越界作用域**：严禁注入 `@import`、`javascript:`、`expression()`、`</style>`、触及 `[data-has-browser-hole="true"]` 浏览器视图容器，或包含关系伪类选择器。
2. **禁止幽灵 ID**：调用 `theme_studio_set_widget_slot` 前必须先通过 `theme_studio_list_widgets` 核实目标 `widgetId` 真实存在（或使用 `"native"` 还原）。
3. **社区投稿显式确认门禁**：未获得用户明确同意，严禁将 `theme_studio_submit_to_wall` 的 `mode` 设为 `"gh_issue"` 并传 `confirmPublish=true`。
