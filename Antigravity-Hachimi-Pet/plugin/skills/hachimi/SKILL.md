---
name: hachimi
description: Launch or summon the lightweight Hachimi Starry Catgirl Desktop Pet HUD (/hachimi) to display real-time agent status, subagent/Swarm catgirl pets, context window usage, and token throughput on the desktop.
---

# Hachimi Desktop Pet HUD (`/hachimi`)

When the user activates `/hachimi` (or asks to launch/summon the Hachimi desktop pet):
1. Check `http://127.0.0.1:17890/health`; Hachimi Pet is managed directly inside the unified **Antigravity-Tools Hub** (`AntigravityTools.exe` / "🐾 桌宠管理"). Never launch an isolated standalone WebView2 shell unless the Hub is unavailable and standalone mode is explicitly intended (`node "<plugin_dir>/scripts/launch-pet.mjs" --standalone`).
2. Optionally call `hachimi_pet_notify` with a friendly greeting (`expression: "happy"`, `motion: "wave"`).
3. End your turn normally.
