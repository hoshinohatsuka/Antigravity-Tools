@echo off
chcp 65001 >nul
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
echo 正在安装/同步 Hachimi Pet Antigravity 插件到 %USERPROFILE%\.gemini\config\plugins\hachimi-pet ...
node tools/sync-hachimi-plugin.cjs
if errorlevel 1 (
  echo 安装失败，请检查错误信息。
  pause
  exit /b 1
)
echo 同步完成！现在可以在 Antigravity 对话框输入 /hachimi 唤醒哈基米桌宠。
pause
