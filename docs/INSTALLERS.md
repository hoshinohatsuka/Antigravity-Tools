# Windows 一体化安装包说明 (`Antigravity-Tools-Setup-<version>-x64.exe`)

v0.4.x 起，套件由过去的双独立安装包升级为**单文件一体化 Windows x64 安装包**（当前版本：`Antigravity-Tools-Setup-0.7.1-x64.exe`），共享同一份 Electron 运行时与 `AntigravityTools.exe` 13 舱室主控中心，同时覆盖「⚡ 专注工程 presets（Claude Code Desktop / Linear Minimal / Catppuccin Dev Pro）+ 全链路 Fork v2 & 隔离索引 Git 检查点 + `Alt+K` 命令面板 + 织梦皮肤 + BetterGravity 增强页 + 设置页全量四语翻译 + 输入框谷歌流光光晕与垂直拖动 + 离线 Horizon Orb + 次元实验室沙盘 + 星语猫娘 + 哈基米桌宠 + 可选 `/hachimi` Antigravity 插件」。安装器、启动设置与宿主连接助手源码位于 `tools/installer/`，使用 Windows 自带 .NET Framework C# 编译器构建。

## 构建与校验

在 Windows 10/11 x64（含 .NET Framework 4.x）环境下，准备 Node.js（推荐 Node 24 LTS）后运行：

```powershell
npm ci
npm run build:native
npm test
npm run build:installers
npm run verify:installers
```

输出安装包位于 `dist/installers/Antigravity-Tools-Setup-<version>-x64.exe`。构建过程会自动编译 `ForegroundHost.exe` 与带品牌 `.ico` 的 `StartupSettings.exe`，打包核心运行时、`src-hub`、`shared`、`assets`（会校验不含 `assets/references` 等私人参考图）、`Antigravity-Cat-Widget`、`Antigravity-Dream-Skin` 与 `Antigravity-Hachimi-Pet`。

## 安装选项、自启动与联动

- **安装路径**：默认安装至当前用户本地目录，无需管理员权限；内置 `.antigravity-tools-install` 目录标记，防止误覆盖非空无关目录。
- **可选部署 `/hachimi` 插件**：勾选后将 `Antigravity-Hachimi-Pet/plugin` 同步至 `%USERPROFILE%\.gemini\config\plugins\hachimi-pet`。
- **可选开机启动 / 宿主进程联动**：配置位于 `HKCU\Software\AntigravityTools`（兼容读取旧注册表项），登录项位于 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`。联动检测仅低频检查当前 Windows 会话内是否存在 Antigravity 进程，不读取敏感凭据或标题，不在宿主出现期间重复拉起。可在开始菜单 **「启动设置」** 随时关闭。

## 一键连接与无损卸载

- **本机 CDP 连接配置**：保留「安装后自动配置 Antigravity 连接」或运行开始菜单「一键连接 Antigravity」，自动定位宿主并仅写入本机回环参数 `--remote-debugging-address=127.0.0.1 --remote-debugging-port=0` 至当前用户可识别快捷方式，原始快捷方式备份保存在 `%LOCALAPPDATA%\AntigravityStarSuite\HostConnection\backups`，可随时一键还原；绝不修改 Antigravity 安装目录文件。
- **卸载边界**：可通过「Windows 设置 → 应用」或开始菜单卸载入口卸载。卸载前会通知主程序安全退出、还原宿主皮肤样式、清理自有快捷方式与登录启动项，同时保留 `%USERPROFILE%\.antigravity-tools\` 用户配置与 90 天用量账本。
- **完整性核对**：当前安装包未加商业代码签名，请核对官方 Release 随附的 `SHA256SUMS.txt`。
