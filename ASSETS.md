# 美术资产来源与许可边界

仓库的软件 `AGPL-3.0-or-later`（含上游保留 MIT 声明模块）许可不适用于图片、音效和第三方标识。

## Gemini 星语角色

- 设计参考：提供者记录为 ZipZipPipe 的 Gemini 星语猫姬。此署名不代表已获得原作者、Google 或其他权利人的背书。
- 默认半身图：`Antigravity-Cat-Widget/assets/characters/gemini-bust-idle-v3.png`，运行副本为角色包内 `frames/idle.png`；AI 辅助生成，生成提示词随文件保留。
- 表情：`proud-v3.png` / `sad-v3.png` 为默认图的局部衍生，生成脚本在 `tools/derive-expressions.cjs`；`bite-soft.png`、`hiss-soft.png`、`blink.png`、20 张 `Antigravity-Cat-Widget/assets/ui/sticker-reactions/*.png` 及 `Antigravity-Cat-Widget/assets/ui/effects/{bubble-mini-gemini-seated,bubble-star,click-star-candy,gemini-cue-tail,screen-crescent,screen-gemini}.png`、`sweat-drop.svg` 同步自上游 `Monokumakuki/Antigravity-Star-Suite@90c27e9e` (`v0.2.26`)，仅严格限用于 `gemini-star-v1`（不会串扰 `hive-*` 角色包）；均以独立媒体文件隔离存放并支持缺失优雅降级（不内联 base64）。
- 壁纸：`Antigravity-Dream-Skin/assets/wallpapers/gemini-character-sheet-v1/wallpaper.png`，AI 辅助生成；提示词与 SHA-256 随包保留。
- 内置可选壁纸（普瑞赛斯）：`Antigravity-Dream-Skin/assets/wallpapers/priestess-v1/wallpaper.jpg`（`1024×576`，随 `manifest.json` SHA-256 校验保存，由用户直接提供并授权随套件内置展示；同人衍生角色形象及对应作品权利仍归原权利人所有）。
- 角色图、壁纸及其图标不授予独立的 MIT、CC0、CC BY 或商用素材再许可。仓库提供这些文件用于本项目展示和运行；原设及第三方权利仍归各权利人。需要独立使用或重新分发时，请自行核实相应权利。
- 原作者设定参考图、截图和未使用的设计资料未随公开版发布。

欢迎权利人通过仓库 Issues 联系维护者；请提供具体文件和来源，维护者将核对并调整。

## 音效

公开版只含四套八段：bubble-pop、soft-spring、original、wood-tap。Kenney 衍生音效采用 CC0，原创合成音效采用上游 MIT；完整通知保留在音效 `upstream/` 目录。DSH 鸭叫授权未独立确认，因此其二进制音频不在公开版中。上游通知提到的其他资源不表示本仓库有包含。

## 内置全局字体（SIL Open Font License 1.1）

`assets/fonts/` 目录随套件内置以下四款遵循 **SIL Open Font License 1.1 (OFL-1.1)** 的开源字体，用于在 Antigravity 宿主工作台内提供全局字体美化与本地字体加载；完整来源与许可详情见 `assets/fonts/OFL-LICENSES.txt`：

- `LXGWNeoXiHei.ttf`：霞鹜新晰黑 (LXGW Neo XiHei, v1.309, OFL-1.1) — https://github.com/lxgw/LxgwNeoXiHei
- `LXGWMarkerGothic-Regular.ttf`：霞鹜漫黑 (LXGW Marker Gothic, v1.012, OFL-1.1) — https://github.com/lxgw/LxgwMarkerGothic
- `SmileySans-Oblique.ttf.woff2`：得意黑 (Smiley Sans, v2.0.1, atelier-anchor, OFL-1.1) — https://github.com/atelier-anchor/smiley-sans
- `JetBrainsMono-Regular.woff2`：JetBrains Mono (v2.304, JetBrains, OFL-1.1) — https://github.com/JetBrains/JetBrainsMono

## 内置便携 .css 主题（MIT License）

`Antigravity-Dream-Skin/assets/css-themes/` 目录随套件内置以下两款遵循 **MIT License** 的社区 `.css` 主题（保留上游版权声明）：

- `midnight.css`：Midnight（`Copyright (c) 2026 BetterGravity Contributors`，来自 https://github.com/YashjitPal/BetterGravity `community/themes/midnight.css`，MIT）
- `catppuccin-turbo.css`：Catppuccin Turbo（派生自 `catppuccin/catppuccin`，`Copyright (c) 2021 Catppuccin` / `BetterGravity Contributors`，MIT）

## 内置 3D 星系渲染库（MIT License）

- `assets/vendor/three.min.js`：Three.js r161（`Copyright 2010-2023 Three.js Authors`，SPDX: `MIT`，来自 https://github.com/mrdoob/three.js），仅用于「次元实验室 · 3D 代码星系引力沙盘」纯本地离线渲染。

## Gemineko Hive 5 角色立绘、动图与语音素材（`CC BY-NC-SA 4.0` 物理隔离目录）

- **隔离目录路径**：`Antigravity-Dream-Skin/assets/gemineko-hive/`（共 174 个媒体文件，来源：`https://github.com/AEmbers/gemineko-hive`，commit `119ed751`），许可原文保留在 `Antigravity-Dream-Skin/assets/gemineko-hive/LICENSE-CC-BY-NC-SA-4.0.txt`。
- **内容清单**：
  - `sprites/`（含 `heroic/` 全身 2.5D APNG 与 `holo/` 5 角色星轨光雕立绘）及 `triviews/` 三视图参考；
  - `audio/`（含 `headpat/`、`startup-relay/` 与 `voices/neon/` 角色情境语音及彩蛋音效）。
- **许可与非商用边界（非法律意见）**：该目录全部原创美术与音频素材版权归 **Copyright (c) 2026 AEmbers**，独立遵循 **Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License (`CC BY-NC-SA 4.0`)**，署名要求为 `Gemineko Hive · by AEmbers`（角色原设灵感致敬 `@ZipZipPipe`《大AI和小AI们》及 `lmy414/ai-chan-sheets`）。**严禁将上述素材用于商业转售、付费主题包捆绑分发或去除署名再打包**。
- **物理隔离与优雅降级边界**：上述 `CC BY-NC-SA 4.0` 素材仅以物理隔离资源目录（Mere Aggregation）随同开源非商用社区仓库提供，**严禁以 base64/字节形式内联进任何 `.cjs` 源码文件**；若移除 `Antigravity-Dream-Skin/assets/gemineko-hive/` 目录，套件核心程序与 `npm test` 仍可正常启动并自动优雅降级。
- **内置控件/主题 JSON 注册表（MIT License）**：`Antigravity-Dream-Skin/assets/registries/widgets.json` 与 `themes.json` 来自 `AEmbers/gemineko-hive`（`MIT License`, `Copyright (c) 2026 AEmbers`）。

### H5 交互动态壁纸（物理隔离 · CC BY-NC 4.0）与哈基米回复表情包（默认关闭）

- **H5 交互壁纸目录**：`Antigravity-Dream-Skin/assets/wallpapers/h5-wallpapers/`（含 `LICENSE`、`README.md`、`UPSTREAM.txt` 与 `argon-gemini` / `carbon-c06` / `gemini-neon` / `hydrogen-h01` / `pisces-deepseek` 共 5 套）。来源：`ricedebucat-glitch/h5-wallpapers@2b7f26a7`，独立遵循 **Creative Commons Attribution-NonCommercial 4.0 International (`CC BY-NC 4.0`)**，严禁商用，运行时经 `<iframe sandbox="allow-scripts">` 与独立 Loopback HTTP + CSP 隔离加载。
- **AI 回复哈基米表情包目录**：`Antigravity-Dream-Skin/assets/reply-stickers/`（`01.webp`–`64.webp` + `NOTICE.md`）。来源：`Aster-Sirius-gemigemi/agy-meme`（原设：`zipzippipe`），默认关闭（`replyStickersEnabled: false`），开启后仅通过 Loopback URL 挂载，**零 base64 内联进 `.cjs`**。
- **优雅降级保证**：上述两个目录均可独立删除而不影响主程序启动或 `npm test` 通过（H5 壁纸缺失时自动回退至内置壁纸，回复表情缺失时静默跳过）。

### 可选本地记忆组件 (`agy-soul`) 与读屏陪伴提示词

- `Antigravity-Cat-Widget/src/domain/agy-soul/`（含独立 `LICENSE`，`MIT License`, `Copyright (c) 2026 SparkBubble`）与 `screen-interaction-skill.md`：仅在用户主动打开 `screenChatEnabled` 时于 `~/.antigravity-cat-widget/agy-soul/` 本地持久化短句上下文，默认关闭且支持随时清空。

## Physics Clawd Pet（`Antigravity-Physics-Pet/skins/`，10 套物理桌宠皮肤）

- **来源与物理隔离目录**：`Antigravity-Physics-Pet/skins/` 完整保留来自 `Ramirez0291/physics-clawd-pet` (`de8786c`, `v2.7.1`) 的 10 套皮肤资源：`clawd`、`clawd-dsh`、`deepseek`、`blue-whale`、`miss-claude`、`gemini`、`codex`、`gemini-star`、`knotty`、`mini-whale`（含图集 PNG/WebP、动作 GIF、说明文档及生成提示词）。
- **构建产物剥离策略**：开发与源码包完整保留 `skins/` 以便按需维护或二次生成；安装包仅打包由 Vite 构建器 `packSkinTextures` 编译压缩后的 `Antigravity-Physics-Pet/dist/`（约 7–8 MB 运行时 WebP/GIF 资源），绝不将原始大体积 PNG 与提示词文本编入 `.cjs` 代码或携带进 Windows/Linux 安装包。
- **许可边界**：上述同人角色形象、徽标像素复刻、衍生图集及提示词不授予 MIT、CC0、CC BY 或 AGPL 商业再许可；Anthropic、OpenAI、DeepSeek、Google 及原设定作者各自保留对应品牌与角色权利。

## Antigravity Community Kit & Hakimi 3D Pet（`Antigravity-Dream-Skin/assets/community-kit/` 与 `Antigravity-Hakimi3D-Pet/assets/`）

- **来源与版本**：移植自开源项目 `yuhaojie217/antigravity-community-kit` (`v3.3.1`) 的主题美术与 3D 桌宠资源。
- **物理隔离资源清单**：
  - `Antigravity-Dream-Skin/assets/community-kit/community-theme.css`、`pulse-ui.html` 与 `outfits/`（`default/` 7 帧 `muse-*.png`、`claude/`、`kanagawa/`、`dynamic/` 主题装饰/装扮 WebP/PNG 资产）。
  - `Antigravity-Hakimi3D-Pet/assets/model/Hakimi.glb`（约 3.58 MB 3D 骨骼网格资产；二进制包保留原始 glTF 导出元数据，已剥离代码内联 Base64 副本并在运行期按需流式读取 Buffer）。
  - `Antigravity-Hakimi3D-Pet/assets/props/`（6 张道具纹理：`writing.png`、`resting.png`、`keys.png`、`lid.png`、`sleeve.png`、`hem.png`）。
  - `Antigravity-Hakimi3D-Pet/assets/audio/`（4 段交互音效：`meow-soft.wav`、`meow-short.wav`、`meow-curious.wav`、`done-yay.wav`）。
  - `Antigravity-Hakimi3D-Pet/Three-LICENSE.txt`（随附 `three-r187-vendor.js` 的 Three.js r187 MIT 许可证原文）。
- **隔离与降级边界**：上述美术、音频及 `Hakimi.glb` 仅以静态独立文件形式由经鉴权的本地媒体/预加载服务读取（工程隔离，非法律建议）；若删除 `outfits/` 或 `Hakimi.glb`，宿主舞台自动隐藏缺省帧，3D 桌宠窗口优雅降级为 SVG 占位图，不阻塞主控台与宿主运行。上述角色造型与衍生资产不授予 MIT 或 AGPL 商业再许可。

## Antigravity Hakimi Loop Pet & Theme（`Antigravity-HakimiLoop-Pet/assets/` 与 `Antigravity-Dream-Skin/assets/hakimi-theme/`）

- **来源与版本**：移植自 `hillarybeasley8876-dot/antigravity-hakimi-theme` (`v10.74`, commit `b2f0e8252e22377636225bfe58cc847a4e252cb7`)，其视觉原型与灵感在原作者 README 中归因于 MIT 开源项目 `oliverpan0755/antigravity-pet` 与 `Chenxuan-Xie/antigravity-gemini-pet`。
- **物理隔离资源清单**：
  - `Antigravity-HakimiLoop-Pet/assets/sheets/`：`32` 张 `4800×2400` 帧图（16 动作 × 2 页 `8×6` 网格）、`3` 张静态姿态（`rest.png`, `drowsy.png`, `sleep.png`）与 `manifest.json`（保留 `53.16 MiB` 原字节画质，绝不内联进 `.cjs`）。
  - `Antigravity-HakimiLoop-Pet/assets/sounds/`：`7` 段交互 `.wav` 音效（`chime.wav`, `combo.wav`, `giggle.wav`, `land.wav`, `palm.wav`, `pomodoro.wav`, `purr.wav`）。
  - `Antigravity-Dream-Skin/assets/hakimi-theme/plates/`：`7` 张玻璃材质与纹章 `.png`（`sidebar-plate.png`, `composer-plate.png`, `bubble-plate.png`, `overview-plate.png`, `terminal-plate.png`, `crystal-facet.png`, `silk-weave-tile.png`）。
  - `Antigravity-Dream-Skin/assets/hakimi-theme/wallpapers/`：`bg.jpg`、`preview.jpg` 与从原仓 `88.94 MiB` 4K 10-bit HEVC 视频经 `ffmpeg` 转码兼容瘦身的 `hakimi-starlight-bg.mp4`（`1920×1080`, 24fps, 8-bit `h264`, `yuv420p`, `5.93 MiB`）。
- **隔离与降级边界**：上述源仓缺失根 `LICENSE`，因此全部图音视频均放入物理隔离目录（另附 `UPSTREAM-NOTICE.txt`），不并入代码且不授予商业再许可；删除任意资源目录后，桌宠与主题组件均自动优雅降级，不阻塞 `Antigravity-Tools` 启动或测试通过。

## 星海捣蛋小橘猫 (`Antigravity-MischiefCat-Pet/assets/`)

- **原创设计边界**：完全替换大鹅物种与第三方社区图片/音频，仅在交互机制层面概念致敬 *Desktop Goose*；所有视觉素材以独立物理隔离文件形式随第 6 桌宠发布（零内联进 `.cjs`，缺失时自动降级为内置 Emoji 占位显示）。
- **物理隔离清单**：
  - `Antigravity-MischiefCat-Pet/assets/sprites/`：`8` 张经 `#00FF00` 绿幕抠透明与 `256×256` 居中裁切对齐的原创橘猫精灵帧（`idle_sit.png`、`walk_1.png`、`walk_2.png`、`run_pounce.png`、`drag_carry.png`、`nap_sleep.png`、`angry_puffed.png`、`box_peek.png`）。
  - `Antigravity-MischiefCat-Pet/assets/memes/`：`14` 张 `512×512` 原创程序员橘猫梗图 WebP（`meme_friday_deploy.webp`、`meme_git_force.webp`、`meme_works_on_my_machine.webp`、`meme_spaghetti_code.webp`、`meme_compile_99.webp`、`meme_stole_semicolon.webp`、`meme_hotfix_prod.webp`、`meme_scope_creep.webp`、`meme_ai_hallucination.webp`、`meme_css_center_div.webp`、`meme_mind_blown.webp`、`meme_paw_keyboard.webp`、`meme_lie_flat.webp`、`meme_midnight_debug.webp`）。
  - 交互音效由渲染进程 WebAudio 实时程序化合成，零外部采样音频文件。
