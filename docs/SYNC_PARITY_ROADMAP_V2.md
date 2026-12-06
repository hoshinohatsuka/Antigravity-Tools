# Antigravity-tools Sync Parity & Deep Upgrade Roadmap V2 (Epochs 6–9)

> **Baseline**: `Antigravity-tools` `v0.5.6` (`3b0c093`)
> **Audited Upstreams (Read-Only Reference in `clone-projects/`)**:
> - `BetterGravity` (`7229c6e`, v3.0.0)
> - `gemineko-hive` (`119ed751`)
> - `hachimi-pet` (`ab9bac0`, v1.0.2)
>
> This roadmap captures every remaining feature, animation, shader, audio cue, UX detail, and bug fix identified across all 3 upstream projects, organized into **4 execution epochs (Epoch 6 → 9)** aligned with `/grill-me` decisions.

---

## 1. User-Approved Design Principles (`/grill-me` Lock-In)

1. **Full 4-Bucket Coverage with Explicit Per-Feature Toggles (A + B + C + D)**:
   - Every visual effect, CSS preset, widget fidelity upgrade, AI orb/TTS, and mobile remote capability has an **explicit toggle switch in Hub (`src-hub`)**.
2. **Tiered Defaults & Global Performance Guardrail**:
   - **Zero-cost perf & correctness fixes ON by default**: `:has()` runtime CSS rewriter, `heroic-live` active action sprite mapping, `ask-stage` option hover tracking, Battle Report PNG real download, Google account auto-detect, IPv6 `[::1]` loopback support, `data:text/html` frame guard.
   - **Heavy visual / audio / remote / experimental features OFF by default** so Antigravity baseline stays smooth and responsive.
   - **Global `🚀 低开销 / 流畅优先` (`performanceGuardEnabled`) toggle**: immediately pauses heavy canvases, disables heavy blur/reveal animations, increases DOM scan debounce, and works alongside automatic background-tab throttling.
3. **Progressive Dual-Layer BetterGravity Boundary**:
   - **Default Layer (Pure CDP, ~90% capability)**: ZERO modification to host `app.asar` (`:has()` rewriter, Catppuccin 56 accents, Willow OKLCh/home aurora/stream reveal, workspace/worktree Fork Chat, enhanced `/compact`).
   - **Optional Consent-Gated Layer (`app.asar` Advanced Section)**: cold-boot cache / JS pre-exec perf patches / update guardian guarded by explicit confirmation, fuse check, `.bak` backup, and auto-fallback to Pure CDP.
   - **Explicit Exclusions**:
     - Do **NOT** duplicate In-Built Browser (85 MCP tools) or OS-level Computer Use takeover.
     - Do **NOT** read or reuse `BetterGravity/community/plugins/timeslip` (`PolyForm-Noncommercial-1.0.0` license).
     - Do **NOT** install system root CA certificates (`gemini-api-key`) or mutate Connect/protobuf auto-approve state (`yolo`).
4. **Offline-First Experimental Audio/Visual + 4 Granular Mobile Switches**:
   - **Horizon Orb (WebGL2 shader + procedural Web Audio fifth-chord cues)** works **100% offline with zero API keys** (reactive to AI state/typing/mic), plus optional local-only BYOK Gemini API key for live voice.
   - **Mobile Remote** split into **4 independent default-OFF switches**:
     1. Read-only live sync (`desktop-sync`)
     2. Bidirectional messaging & new session (`desktop-live` + 15MB upload)
     3. Remote rules & hub control (`desktop-control`)
     4. `ssh -R` reverse SSH tunnel + host fingerprint verification
5. **Dual-Pet Complementarity (`hachimi-pet` vs `Antigravity-Cat-Widget`)**:
   - **Hachimi Pet** receives complete Hub & Tray parity (`hudScale`, `hudGap`, `openHudSettings`, `autoSchemeByModel`, `safetyGateEnabled`, `interceptRiskyOnly`, `interceptAllCommands`, expression/motion preview, tray size/opacity/HUD/reload) plus an **optional `electron` vs `webview2` (`HachimiPetShell.exe`) runtime switch**.
   - **Antigravity-Cat-Widget** keeps its ultra-lightweight native role (complementing Hachimi's 2D WebGL rig), adding Blob/ObjectURL sprite caching and Codex-style 48-step thinking shimmer.

---

## 2. Epoch Breakdown

### Epoch 6 — Zero-Lag Foundation, Hachimi Hub/WebView2 Parity & BetterGravity Core FX (Current)
- **BetterGravity `:has()` Runtime CSS Rewriter (`css-has-rewriter.cjs` + `theme.cjs`)**:
  - Eliminate all **26 live native `:has(...)` selectors** inside `catppuccin-turbo.css` (and any user `.css` themes) at compile time into `[data-agy-has-N]` attribute selectors + targeted host `applyHasRules()` observer evaluation.
- **Global `performanceGuardEnabled` Switch**:
  - Suppresses atmosphere particles, shader loops, home aurora, and stream reveals on demand + slows DOM scan debounce (`320ms` → `520ms`).
- **BetterGravity Presets & Willow Core Enhancements**:
  - **Catppuccin 56-Preset Switcher**: 4 flavors (`mocha`, `macchiato`, `frappe`, `latte`) × 14 accents with exact upstream hex tokens & `#agy-bg-presets-v2` live style injection + `body.ctp-latte-mode` light-mode sync.
  - **Willow OKLCh 9-Color Workspace Engine** (`green`, `blue`, `pink`, `yellow`, `orange`, `purple`, `lilac`, `coral`, `teal`): send button styling, selection tint, and CSS tokens.
  - **Willow Home Screen Aurora Glow** (`#agy-willow-home-glow`, gentle blurred ellipse on welcome page, auto-hidden on conversation or Perf Guard).
  - **Willow Streaming Markdown Reveal** (610ms ease-out reveal on newly streamed assistant blocks, respects Perf Guard & `prefers-reduced-motion`).
  - **Google Account Profile Auto-Detect (`shared/account-profile.cjs`)**: reads Antigravity Chromium `Preferences` (`account_info`) + `google_accounts.json` to personalize `fallbackUser` and Hub badge.
- **Host Frame & Loopback Guardrails**:
  - `startup-asar-patcher.cjs`: block subframes (`window.top !== window`) and `data:`/`about:`/`blob:`/`plugin:`/`devtools:` schemes + non-loopback hosts.
  - `shared/host.cjs`: support IPv6 `[::1]` loopback alongside `127.0.0.1` and `localhost`.
- **Hachimi Pet Hub/Tray/Shell Parity (`pet-service.cjs`, `bridge-server.cjs`, `src-hub`)**:
  - Expand `tools:hachimi-save` & fallback settings for `hudScale`, `hudGap`, `autoSchemeByModel`, `safetyGateEnabled`, `interceptRiskyOnly`, `interceptAllCommands`, `shellMode`.
  - Optional Win32 `HachimiPetShell.exe` (`shellMode: 'webview2'`) launcher with clean fallback & teardown.
  - Tray submenu upgrades: HUD settings trigger, scale/opacity radio presets, `autoSchemeByModel`, WebView2 shell switch, reload overlay.
  - Hub expression & motion preview trigger (`POST /api/mcp/notify` path).
- **Bug Fixes & Cat-Widget Polish**:
  - `companion-runtime.cjs:1064`: fix `heroic-live` hardcoded `'idle'` so `asking`/`editing`/`reading`/`running`/`thinking` load real `heroic/neon-*.png` APNGs.
  - `companion-runtime.cjs:1159-1223`: bind `mouseenter`/`mouseleave`/`focusin`/`focusout` on Ask Stage options to drive `askHoveredIdx` cleanly with full teardown on `clearAskStage()`.
  - `telemetry-deck-runtime.cjs:698-702`: make `📸 战报PNG` trigger a real `.png` browser download.
  - `Antigravity-Cat-Widget`: Blob/ObjectURL sprite caching (`renderer.cjs`) + Codex 48-step thinking shimmer (`gemini-widget.css`, respecting reduced motion).

### Epoch 7 — `gemineko-hive` Deep Visual, 3D Shader & Audio Fidelity
- **Startup Curtain Upgrade (`startup-runtime.cjs`)**:
  - Full 3D logarithmic zoom (`4.5x` star ear convergence + nebula/aurora + 1,250 parallax stars + 8-seed BFS wavefront + gem flight optical ripples) + wire all 8 `sounds/startup_*.mp3` & bilingual subtitle sequences.
- **Crystal Optical Upgrade (`light-crystal-labs.cjs` & `model-reasoning-runtime.cjs`)**:
  - Real SVG `<feDisplacementMap>` 128×128 normal-map liquid refraction lens + `card-depth` 8-slot pointer/click water ripples.
  - Full 3D `holo-cone` / `holo-prism` (draggable 4-sided Pepper's Ghost) / `holo-nebula` laser tether & volumetric beam Canvas.
  - Make all 9 model selector modes truly distinct (Saturn dual-ring `orbital-halo`, 160° sundial, native model catalog harvest) & all 4 reasoning paradigms distinct (3D Big Dipper `constellation`).
- **Home & Code Ergonomics (`theme.cjs` / `theme-extra`)**:
  - 3D tilted Home Crystal Emblem + Optical Rim Tracking (`--home-card-glow`) + automatic night desk lamp (23:00–05:00 toggleable) + 32-line sticky code block collapse/copy bar.
- **Voice, Easter Eggs & Translation Completion**:
  - Wire `voiceRuntime.playVoice()` to awaken all 72 `voices/neon/*.mp3` + 2 crystal whisper audio files.
  - Complete all 12 Easter Eggs (e.g. triple-click quote bubble Manbo combo, composer focus combo) + all 12 Supreme Parade sprites.
  - Integrate all **63 `NEKO_PATTERN_REPL`** contextual regex rules (`i18n-catalog.cjs`) + Willow `"Gemini 4 Pro" -> "4 Pro"` pill display formatter (toggleable).

### Epoch 8 — BetterGravity Deep Workflows & Experimental Horizon Orb
- **Conversation Power Tools (Pure CDP)**:
  - **Fork Chat**: fork conversation from any turn via new chat seed/prompt transfer (`theme.cjs` / `host-controller.cjs`).
  - **Git Worktree Isolation Option**: optional isolated branch/worktree creation when forking coding conversations.
  - **Enhanced `/compact`**: structured summary prompt template + host composer injection + token savings preview.
- **Optional Consent-Gated `app.asar` Performance Patches (Advanced)**:
  - Opt-in cold-boot splash cache, JS bundle pre-exec scheduler tuning, and update guardian (all backed up via `.bak`, fuse-checked, reversible).
- **Offline Horizon Orb & Audio Synthesizer**:
  - WebGL2 Horizon Orb floating overlay (`16x` DPR supersampled fractal aura + procedural Web Audio fifth-chord feedback) working completely offline with zero API keys; optional local-only BYOK Gemini API key for live voice companion.
- **Gemineko Social / Onboarding Polish**:
  - Inline catgirl meme sticker renderer in assistant replies (`host-meme-runtime`, toggleable), 18+ achievements & intimacy progression, `triviews/q-*.png` character turnaround gallery in Hub, and wire `shared/onboarding-fsm.cjs` first-run guide.

### Epoch 9 — Mobile Remote & Automation Expansion
- **4 Granular Default-OFF Mobile Remote Capabilities**:
  1. `mobileSyncReadOnly`: real-time read-only conversation/status mirror.
  2. `mobileBidirectionalChat`: mobile message send, new session spawn, SSE stream push, and 15MB multipart/raw file upload (`POST /api/mobile/fs/upload`).
  3. `mobileRemoteControl`: remote theme/preset toggle & workspace rule sync (`desktop-control`).
  4. `mobileReverseTunnel`: `ssh -R` reverse tunnel daemon with explicit SSH host key fingerprint verification dialog & auto-reconnect backoff.
- **Scheduled Task Manager**:
  - Local cron/interval prompt scheduler stored inside `~/.antigravity-tools/`, toggleable per task, pausing cleanly when host disconnected.
- **Final Parity & Release Regression**:
  - Cross-epoch Playwright visual audit (Dark + Light Hub, Host injection, Hachimi Electron + WebView2, Cat-Widget, Horizon Orb), static redline enforcement, clean repo verification (`clone-projects/*` untouched).
