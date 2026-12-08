# Mode D Borrowing Plan (`project-relay v4.1.1`)

- **Target Project**: `Antigravity-Star-Suite` (`0.7.3`, `AGPL-3.0-or-later`, local repo `project/`)
- **Upstream Reference**: `Monokumakuki/Antigravity-Star-Suite` (`v0.2.26`, commit `90c27e9e5f298c458639445d68a9f95b6337b587`, read-only local clone `clone-projects/Antigravity-Star-Suite/`)
- **License Gate (`check_license.py` D0/D7)**: `ok: true`, `issues: []`, `contradiction: null` (Inbound `MIT` code -> outbound `AGPL-3.0-or-later` combined work; segregated non-MIT artwork/H5/sticker/soul assets handled under user Q3 engineering isolation sign-off, zero base64 inlining, graceful fallback when deleted).

## Accepted Incremental Slices (`D-01` – `D-07`)

| Slice | Feature Group | Scope & Safety Controls | Verification Criteria |
| --- | --- | --- | --- |
| **D-01 (S5)** | Cat-Widget `gemini-star-v1` expressions & `CueRotation` | Sync 28 PNGs (`bite-soft`, `hiss-soft`, 20 `sticker-reactions`, 6 `ui/effects`) + `blink.png` + `sweat-drop.svg` verbatim losslessly (`SHA-256` 1:1); scope `blink`/cues strictly to non-`hive-*` packs; single-slot `#line-sticker` (`image.decode()` + `cueRevision` + fallback); `CueRotation`, `dialogueReactions`, single-shot `agy-tear`. | `SHA-256` 1:1 on all 30 media files; `CueRotation` & `zh-CN.json` tests pass; `hive-*` packs unaffected. |
| **D-02 (S6)** | `hit-regions` gate, stuck-drag recovery & `ForegroundHost --desktop-topmost` | Port `hit-regions.cjs`, `WeakMap` `setIgnoreMouseEvents` dedup, `250ms` stuck-drag recovery, `artShiftY`-aware hitboxes (preserving `V072-2` free top-edge drag), `(e.buttons & 1)`/`lostpointercapture` guard, and C# 4.0 `--desktop-topmost`. | `npm run build:native` exits 0; unit tests pass for hitboxes, drag recovery, and `V072-2`. |
| **D-03 (S7)** | `storage.cjs` `.bak`, CDP quota debounce, `fs.watch`/`hasRoot`, Tray `🔴` | Port `.bak` atomic backup recovery, CDP quota debounce, `fs.watch` + `hasRoot` in `host-controller.cjs`, top-3 release bullets + tray `🔴` badge (target strictly `hoshinohatsuka/Antigravity-Tools`, no `SHA256SUMS` requirement). | Unit tests pass for corrupt-primary `.bak` recovery and release bullet parsing. |
| **D-04 (S8)** | Quota `prevTarget` tweens, 15-day SVG chart, `cache` page & async scan | Port `quota-chart.js` (+ `LICENSE`), `prevTarget` bar tweens/particles, SVG cache, 5th `cache` page (`page 1 / 5`), `UsageLedger` `deferLoad`, `TranscriptAdapter.scanAsync()` (`8ms` budget). | Unit tests pass for `quota-chart`, `deferLoad`, and `scanAsync()`. |
| **D-05 (S9)** | Sandboxed `file:///` HTML preview & context menu | Port `file-links.cjs` + `file-preview.cjs` reusing `shared/host.cjs` event dispatch; ephemeral session partition, strict `webRequest` block, UNC/hostname/auth rejection; `filePreviewEnabled: true` toggle in Hub. | Unit tests pass for `file:///` validation and zero `:has(`/`.innerText`/`taskkill` redlines. |
| **D-06 (S10)** | Segregated H5 wallpapers (`CC BY-NC 4.0`) & 64 `reply-stickers` | Physically isolate `h5-wallpapers/` (5 scenes) and `reply-stickers/` (65 files) with zero base64 in `.cjs` + graceful empty degradation; `/h5/` CSP + `/stickers/` routes in `media-server.cjs`; `h5:<slug>` sandboxed iframe; `replyStickersEnabled: false` default. | Path-traversal guard, missing-dir graceful fallback, `replyStickersEnabled === false` tests pass. |
| **D-07 (S11)** | Opt-in screen chat & `agy-soul` local memory | Port `screen-chat.cjs`, `screen-model.cjs`, `screen-interaction-skill.md`, `agy-soul/`; enforce `screenChatEnabled: false`, `screenChatAutoEnabled: false`, `gemini-4-hydrogen` + `low`, lazy init, Hub warning card. | Stubbed unit tests (no live `agy acp` spawn) verify defaults OFF, lazy idle init, and bubble toggle IPC. |

## Deferred Backlog (`D-08` – `D-12`)

- **D-08**: Upstream `AgentActivityTracker` diffs vs local richer `shared/hive-activity-tracker.cjs` (local implementation already exceeds upstream).
- **D-09**: Upstream `ContextMonitor` SQLite reader diffs vs local native Node `node:sqlite` + 1M window telemetry (local already richer).
- **D-10**: Full-screen onboarding tour / first-run wizard cosmetic differences (local `src-hub` onboarding & presets retained).
- **D-11**: Upstream installer NSIS/AppImage packaging scripts (local custom `build:installers` + `7zr.exe` LZMA2 pipeline retained).
- **D-12**: Upstream macOS Dock/Darwin-only tray tweaks (Windows primary target + Linux fixes already covered cleanly in local suite).
