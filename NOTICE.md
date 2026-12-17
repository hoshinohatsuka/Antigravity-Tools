# License & Third-Party Notices / 开源许可与来源说明

## Suite License / 套件总体许可 (`AGPL-3.0-or-later`)

- Combined work (`Antigravity-Star-Suite` v0.3.0+) is distributed under the **GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`)**. See [`LICENSE`](./LICENSE).

### Preserved Upstream MIT Notice — Original `Antigravity-Star-Suite` (v0.1.x–v0.2.x)

Portions originating from `Monokumakuki/Antigravity-Star-Suite` (`Antigravity-Cat-Widget`, `Antigravity-Dream-Skin`, `shared/`, `tools/`) retain their original copyright and permission notice:

> Copyright (c) 2026 Monokumakuki
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### Merged Module & Third-Party Notices / 合入模块与第三方组件说明

- **Hachimi Pet (`hwt675217/hachimi-pet`) & Coopanion Physics / Speech Runtime**: Licensed under **GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`)**. Includes Starry Catgirl rig/layers (`coopanion/kit/`, `coopanion/whale/`), and speech syllable dictionaries (`CMUdict` BSD, `mecab-ipadic`, `Unicode`, `pypinyin` MIT). See `Antigravity-Hachimi-Pet/plugin/THIRD_PARTY_NOTICES.md`.
- **Microsoft Edge WebView2 SDK (`Antigravity-Hachimi-Pet/*/shell-win32/`)**: Redistributable binaries licensed under **Microsoft WebView2 SDK License (3-Clause BSD)**. See `Antigravity-Hachimi-Pet/plugin/app/shell-win32/WebView2-LICENSE.txt`.
- **ws 8.22.0**：`shared/vendor/ws/` 保留 npm 原包及 MIT LICENSE。
- **Bundled Global Fonts (`assets/fonts/`, SIL Open Font License 1.1)**:
  - `LXGWNeoXiHei.ttf` (v1.309, `lxgw/LxgwNeoXiHei`)
  - `LXGWMarkerGothic-Regular.ttf` (v1.012, `lxgw/LxgwMarkerGothic`)
  - `SmileySans-Oblique.ttf.woff2` (v2.0.1, `atelier-anchor/smiley-sans`)
  - `JetBrainsMono-Regular.woff2` (v2.304, `JetBrains/JetBrainsMono`)
  - See `assets/fonts/OFL-LICENSES.txt` for full copyright and SIL OFL 1.1 terms.
- **BetterGravity (`YashjitPal/BetterGravity`, commit `7229c6e2`, MIT License)**:
  - `Antigravity-Dream-Skin/src/domain/css-themes.cjs` adapts portable theme metadata comment parsing (`packages/theme-api/src/index.ts:31-58`) and local folder stylesheet bundling (`packages/runtime/src/main/theme-bundle.ts:26-234`) with remote network loading stripped.
  - Built-in theme presets `Antigravity-Dream-Skin/assets/css-themes/midnight.css` and `Antigravity-Dream-Skin/assets/css-themes/catppuccin-turbo.css` (derived from `catppuccin/catppuccin`, MIT) retain their upstream MIT copyright (`Copyright (c) 2026 BetterGravity Contributors`, `Copyright (c) 2021 Catppuccin`) and permission notice:
  > Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
  > The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
  > THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.
- **Three.js r161 (`assets/vendor/three.min.js`, MIT License)**:
  - `Copyright 2010-2023 Three.js Authors` (`https://github.com/mrdoob/three.js`), bundled offline for the opt-in Cyber Labs 3D Code Galaxy visualizer under the MIT License.
- **Gemineko Hive (`AEmbers/gemineko-hive`, commit `119ed751`, MIT Code / CC BY-NC-SA 4.0 Segregated Assets)**:
  - Adapted CommonJS modules ported from `AEmbers/gemineko-hive` (`Antigravity-Dream-Skin/src/domain/theme-controls.cjs`, `css-theme-store.cjs`, `widget-store.cjs`, `Antigravity-Dream-Skin/assets/registries/{widgets,themes}.json`, `shared/overlay-motion-tokens.cjs`, `shared/canvas-perf-helpers.cjs`, `shared/onboarding-fsm.cjs`, `neko-zh` overrides in `Antigravity-Dream-Skin/src/domain/i18n-catalog.cjs`, and SSE/206 Range bus enhancements in `Antigravity-Dream-Skin/src/domain/media-server.cjs`) retain the upstream **MIT License** copyright and permission notice:
  > Copyright (c) 2026 AEmbers
  >
  > Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
  > The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
  > THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
  - **Segregated Artwork & Audio Assets (`Antigravity-Dream-Skin/assets/gemineko-hive/`, 174 media files)**: Physically isolated ("Mere Aggregation", zero base64 code inlining, graceful fallback if removed) under **Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (`CC BY-NC-SA 4.0`)** (`Copyright (c) 2026 AEmbers`, attribution `Gemineko Hive · by AEmbers`, character design tribute to `@ZipZipPipe` and `lmy414/ai-chan-sheets`). Commercial resale, paid bundling, or uncredited redistribution of those assets is prohibited. See `Antigravity-Dream-Skin/assets/gemineko-hive/LICENSE-CC-BY-NC-SA-4.0.txt` and `ASSETS.md` (engineering compliance boundary, not legal advice).
- **Electron**：开发或按需回退时由 npm 安装，不包含在源码仓库；许可证与 Chromium 第三方通知以各自发行包为准。
- **7-Zip Standalone Console (`tools/installer/bin/7zr.exe`, v26.04, Public Domain)**: Standalone reduced 7-Zip console archiver by Igor Pavlov (`https://www.7-zip.org/a/7zr.exe`), placed in the Public Domain under the LZMA SDK license and used solely for self-contained Windows installer LZMA2 compression/extraction.
- **Codex Maid Widget 0.3.51**：https://github.com/Feeesack/codex-maid-widget 。公开版复用其四套八段可记录许可的互动音效，原始字节不改。许可、来源和上游清单在 `Antigravity-Cat-Widget/assets/audio/codex-maid-widget/upstream/`。
- **Kenney Interface Sounds / Impact Sounds**：https://kenney.nl/assets/interface-sounds 、https://kenney.nl/assets/impact-sounds 。相关音效为 CC0，原始通知随音效保留。
- **上游原创合成音效**：遵循 Codex Maid Widget MIT，版权通知完整保留。
- **Gemini 角色与壁纸**：见 ASSETS.md。ZipZipPipe 参考署名、AI 生成、第三方权利与软件许可分开；不授予 Google/Gemini 商标权，不代表与 Google 有关联。
- **Upstream Mode D 增量同步 (`Monokumakuki/Antigravity-Star-Suite`, commit `90c27e9e`, `v0.2.26`)**：
  - 源码移植（`CueRotation`、`hit-regions.cjs`、`ForegroundHost.cs --desktop-topmost`、`storage.cjs` `.bak`、15 日 SVG 统计图及后续分片移植模块）遵循上游 **MIT License**，保留原始 `Copyright (c) 2026 Monokumakuki` 声明并标注 `@90c27e9e` 来源注释。
  - 新增/同步的非 MIT 角色与反应表情图（`gemini-star-v1/frames/{bite-soft,hiss-soft,blink}.png`、`Antigravity-Cat-Widget/assets/ui/sticker-reactions/*.png` 共 20 张、`Antigravity-Cat-Widget/assets/ui/effects/*.png` 共 6 张及 `sweat-drop.svg`）以物理隔离文件形式随本仓库发布并保留原设与第三方权利边界；若被删除，核心运行时将自动优雅隐藏对应图层而不阻塞启动（工程合规边界声明，非法律建议）。
  - **H5 交互动态壁纸包 (`Antigravity-Dream-Skin/assets/wallpapers/h5-wallpapers/`，5 组共 18 个文件)**: 来自 `ricedebucat-glitch/h5-wallpapers@2b7f26a7`，独立遵循 **Creative Commons Attribution-NonCommercial 4.0 International (`CC BY-NC 4.0`)**（`LICENSE` / `README.md` / `UPSTREAM.txt` 完整保留于该隔离目录；严禁任何商业用途；物理隔离、零 base64 内联进 `.cjs`，删除目录后自动回退内置默认壁纸）。
  - **哈基米回复表情包 (`Antigravity-Dream-Skin/assets/reply-stickers/`，01–64.webp + `NOTICE.md`)**: 来自 `Aster-Sirius-gemigemi/agy-meme`（原设：`zipzippipe`；素材说明见目录内 `NOTICE.md`），物理隔离按需加载（默认关闭 `replyStickersEnabled: false`，删除目录后静默跳过）。
  - **可选读屏陪伴与本地记忆 (`Antigravity-Cat-Widget/src/domain/{screen-chat.cjs,screen-model.cjs,screen-interaction-skill.md}` 与 `agy-soul/`)**：`screen-chat` / `screen-model` 移植自 `Monokumakuki/Antigravity-Star-Suite@90c27e9e`（MIT License，`Copyright (c) 2026 Monokumakuki`），默认双开关关闭（`screenChatEnabled: false`、`screenChatAutoEnabled: false`），固定锁定官方 CLI `gemini-4-hydrogen` / `low`；`agy-soul/`（`atomic-fs.mjs`、`memory.mjs`、`paths.mjs`、`LICENSE`）遵循原始 **MIT License**（`Copyright (c) 2026 SparkBubble`）。
- **Physics Clawd Pet 物理桌宠引擎 (`Antigravity-Physics-Pet/`, 来源 `Ramirez0291/physics-clawd-pet`, commit `de8786c`, `v2.7.1`)**:
  - `Antigravity-Physics-Pet/src/`、测试与构建/钩子脚本基于上游 **MIT License** 移植并适配至 Electron 桌面宿主，原始版权与许可声明保留如下（`Antigravity-Physics-Pet/LICENSE`）：
  > Copyright (c) 2026 Ramirez0291 / Physics Clawd Pet Contributors
  >
  > Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
  > The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
  > THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
  - **非 MIT 同人皮肤与视觉资产边界**：`Antigravity-Physics-Pet/skins/`（全部 10 套皮肤原画、图集、GIF 与提示词）以及构建期编入 `Antigravity-Physics-Pet/dist/` 的 WebP 纹理与动图独立以物理隔离方式分发，**不在 MIT 或 AGPL 软件许可范围内**；涉及 Anthropic (Claude/Clawd)、OpenAI (Codex/六花结)、DeepSeek、Google (Gemini/四角星) 及同人二创角色的商标与原设权利均归各自权利人所有（详见 `ASSETS.md` 与各皮肤目录 `README.md`）。
- **Antigravity Community Kit & Hakimi 3D Pet (`yuhaojie217/antigravity-community-kit`, `v3.3.1`, MIT Code / Isolated Assets)**：
  - 本仓库移植适配的 Community Kit 运行时脚本（`shared/pulse-depletion.cjs`、`shared/community-pulse-service.cjs`、`Antigravity-Dream-Skin/src/host/community-kit/*.cjs`、`Antigravity-Dream-Skin/assets/community-kit/{community-theme.css,pulse-ui.html}`）与 `Antigravity-Hakimi3D-Pet/` 源码基于上游 **MIT License** 移植并经安全/性能重构，原始 MIT 许可声明保留如下：
  > MIT License
  >
  > Copyright (c) 2026 Antigravity Community Contributors
  >
  > Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
  > The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
  > THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
  - **Three.js r187**（`Antigravity-Hakimi3D-Pet/renderer/three-r187-vendor.js`）依 **MIT License** 单独随附完整授权文本于 `Antigravity-Hakimi3D-Pet/Three-LICENSE.txt`（`Copyright © 2010-2026 three.js authors`）。
  - **非 MIT 视觉/音频与 3D 模型资产边界**：`Antigravity-Dream-Skin/assets/community-kit/outfits/`（角色装扮纹理/立绘）及 `Antigravity-Hakimi3D-Pet/assets/`（`model/Hakimi.glb`、6 张道具 PNG、4 段音频 WAV）以物理隔离文件形式随本仓库分发（详见 `ASSETS.md`），不并入 `.cjs` 代码且不在 MIT/AGPL 商业再许可范围内；相关品牌商标与同人原设权利仍归各自权利人所有。
- **Antigravity Hakimi Loop Pet & Theme (`hillarybeasley8876-dot/antigravity-hakimi-theme`, `v10.74`, commit `b2f0e825`)**：
  - `Antigravity-HakimiLoop-Pet/`、`Antigravity-Dream-Skin/src/host/hakimi-theme/`、`shared/custom-quota-service.cjs` 及 `shared/diagnostic-bundle.cjs` 基于上游 `hillarybeasley8876-dot/antigravity-hakimi-theme` 的功能设计与交互语料进行安全重构移植（彻底移除原仓未鉴权 HTTP 端口、`Origin: null` CORS、私有 COM C# 壳、无校验更新器及危险卸载脚本），并依该仓 `README.md:81-83` 的致谢保留对上游 **MIT License** 项目 **`oliverpan0755/antigravity-pet`** 与 **`Chenxuan-Xie/antigravity-gemini-pet`** 的开源归因（上述两项上游 MIT 原作遵循其原始 MIT 版权与许可条款）。
  - **非 MIT / 缺失根许可证资产物理隔离边界**：由于 `hillarybeasley8876-dot/antigravity-hakimi-theme` 根目录未附带 `LICENSE` 文件，其随附的 32 张 `4800×2400` 精灵图（`Antigravity-HakimiLoop-Pet/assets/sheets/`）、7 段 `.wav` 音效（`assets/sounds/`）、7 张 `.png` 材质铭牌及静态/转码壁纸（`Antigravity-Dream-Skin/assets/hakimi-theme/`）均以独立物理隔离文件按需加载（零 Base64 内联、缺失自动优雅降级），详见 `ASSETS.md` 与对应目录 `UPSTREAM-NOTICE.txt`（工程隔离声明，不构成法律意见）。
- **Antigravity MischiefCat Pet (`Antigravity-MischiefCat-Pet/`, 原创「星海捣蛋小橘猫」)**:
  - 本模块 100% 净室原生 Electron/JS 自研重写，遵循仓库主许可 **`AGPL-3.0-or-later`**。仅在行为机制上概念致敬 *Desktop Goose* 的桌面漫游/留脚印/拽便签与玩具互动创意，**零包含**任何闭源 `.exe`、社区 `.dll`、批处理壳、外部游戏采样音频、计划任务持久化脚本或全局钩子；配套精灵图与梗图均由本项目原创提示词辅助生成于 `Antigravity-MischiefCat-Pet/assets/`（WebAudio 音效纯代码程序化合成）。

第三方许可文件的范围以各自原文为准；上游通知包含的资源列表不等于本仓库的实际资源列表。
