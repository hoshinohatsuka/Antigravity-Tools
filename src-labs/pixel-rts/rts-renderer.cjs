(async () => {
  const api = window.rtsApi;
  const $ = (id) => document.getElementById(id);

  let state = null;
  let buildings = [];
  let dragSelect = null;
  let activeMenuBuilding = null;
  let toastTimer = null;
  const particles = [];

  const AGENTS = [
    { id: "a1", name: "侦察兵·星瞳", role: "read", color: "#38bdf8", x: 180, y: 220, tx: 180, ty: 220, selected: true, icon: "📖" },
    { id: "a2", name: "焊枪师·琥珀", role: "write", color: "#fbbf24", x: 260, y: 250, tx: 260, ty: 250, selected: true, icon: "🔧" },
    { id: "a3", name: "架构师·薰衣草", role: "arch", color: "#c084fc", x: 340, y: 220, tx: 340, ty: 220, selected: false, icon: "📐" },
    { id: "a4", name: "消防官·绯红", role: "qa", color: "#fb7185", x: 420, y: 260, tx: 420, ty: 260, selected: false, icon: "🧯" },
    { id: "a5", name: "巡逻兵·蓝晶", role: "search", color: "#34d399", x: 500, y: 230, tx: 500, ty: 230, selected: false, icon: "🛰️" },
    { id: "a6", name: "特遣员·樱雾", role: "subagent", color: "#f472b6", x: 580, y: 255, tx: 580, ty: 255, selected: false, icon: "⚡" },
  ];

  function showToast(msg) {
    const el = $("rts-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
  }

  function updateSquadPill() {
    const selected = AGENTS.filter((a) => a.selected);
    const pill = $("squad-status");
    if (pill) pill.textContent = `已选特工：${selected.length} / ${AGENTS.length}`;
  }

  function layoutBuildings(districts = []) {
    const list = districts.slice(0, 10);
    const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(list.length))));
    const out = [];
    const palette = ["#8b5cf6", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#6366f1"];

    list.forEach((d, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = 165 + col * 175 + (row % 2) * 36;
      const cy = 128 + row * 128;
      const prev = buildings.find((b) => b.id === d.id);
      out.push({
        id: d.id,
        label: d.label,
        fileCount: d.fileCount,
        hotScore: d.hotScore || 0,
        cx,
        cy,
        w: 98,
        h: 58,
        roofH: Math.min(54, 24 + d.fileCount * 2),
        color: palette[idx % palette.length],
        burningUntil: prev ? prev.burningUntil : 0,
        workingUntil: prev ? prev.workingUntil : 0,
      });
    });
    buildings = out;
  }

  function applySnapshot(snap) {
    if (!snap) return;
    state = snap;
    const isExp = Boolean(snap.expanded);
    $("mini-deck").hidden = isExp;
    $("rts-stage").hidden = !isExp;
    if ($("ws-badge") && snap.graph) {
      $("ws-badge").textContent = `${snap.graph.workspaceName} · ${snap.graph.stats.starCount} 文件`;
    }
    if (snap.graph?.districts) {
      layoutBuildings(snap.graph.districts);
    }
    updateSquadPill();
  }

  function spawnParticles(x, y, kind = "spark", count = 10) {
    for (let i = 0; i < count; i++) {
      if (particles.length >= 160) particles.shift();
      particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * (kind === "smoke" ? 0.9 : 2.6),
        vy: kind === "smoke" ? (-0.8 - Math.random() * 1.2) : (-1.2 - Math.random() * 2.2),
        size: kind === "smoke" ? (5 + Math.random() * 5) : (2 + Math.random() * 2.5),
        life: 1,
        kind,
      });
    }
  }

  function handleLiveEvent(ev = {}) {
    const now = Date.now();
    const feed = $("event-feed");
    if (ev.kind === "exec-error") {
      const target = buildings[Math.floor(Math.random() * Math.max(1, buildings.length))];
      if (target) {
        target.burningUntil = now + 7000;
        const qa = AGENTS.find((a) => a.role === "qa") || AGENTS[0];
        qa.tx = target.cx;
        qa.ty = target.cy + 34;
        qa.icon = "🧯";
        if (feed) feed.textContent = `🚨 警报：${target.label} 测试异常起火！消防官猫娘正在冲刺扑救！`;
      }
      return;
    }
    if (ev.kind === "exec-ok") {
      for (const b of buildings) b.burningUntil = 0;
      if (feed) feed.textContent = "✅ 命令执行全绿通过，全部防区运转正常";
      return;
    }

    const b = buildings.find((item) => item.id === ev.district) || buildings[0];
    if (!b) return;
    b.workingUntil = now + 2600;
    const worker = AGENTS.find((a) => a.role === ev.kind) || AGENTS[Math.floor(Math.random() * AGENTS.length)];
    worker.tx = b.cx + (Math.random() - 0.5) * 34;
    worker.ty = b.cy + 30 + (Math.random() - 0.5) * 12;
    spawnParticles(b.cx, b.cy - b.roofH * 0.5, "spark", 12);
    if (feed) {
      feed.textContent = `⚡ ${worker.name} → 正在防区 [${b.label}] 执行 ${ev.toolName || ev.kind}`;
    }
  }

  function drawIsoBuilding(ctx, b, now) {
    const { cx, cy, w, h, roofH, color } = b;
    const hw = w / 2;
    const hh = h / 2;
    const isBurning = b.burningUntil > now;
    const isWorking = b.workingUntil > now;

    ctx.save();
    // Base shadow
    ctx.fillStyle = "rgba(5, 3, 12, 0.55)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 8, hw * 1.05, hh * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Left wall
    ctx.fillStyle = "#1f1836";
    ctx.strokeStyle = isBurning ? "#f43f5e" : color;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx - hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx, cy + hh - roofH);
    ctx.lineTo(cx - hw, cy - roofH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right wall
    ctx.fillStyle = "#2b2148";
    ctx.beginPath();
    ctx.moveTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx, cy + hh - roofH);
    ctx.lineTo(cx + hw, cy - roofH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Isometric roof
    ctx.fillStyle = isBurning ? "rgba(244, 63, 94, 0.45)" : isWorking ? "rgba(250, 204, 21, 0.36)" : "rgba(139, 92, 246, 0.28)";
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh - roofH);
    ctx.lineTo(cx + hw, cy - roofH);
    ctx.lineTo(cx, cy + hh - roofH);
    ctx.lineTo(cx - hw, cy - roofH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pixel lit windows
    ctx.fillStyle = isBurning ? "#fb7185" : isWorking ? "#fde047" : "#a5f3fc";
    for (let wy = cy - roofH + 10; wy < cy + hh - 8; wy += 9) {
      ctx.fillRect(cx - hw * 0.55, wy, 5, 4);
      ctx.fillRect(cx + hw * 0.3, wy, 5, 4);
    }

    // Building nameplate
    ctx.font = "bold 11px 'Microsoft YaHei UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#f5f0ff";
    ctx.fillText(b.label, cx, cy - hh - roofH - 8);
    ctx.font = "10px Consolas, monospace";
    ctx.fillStyle = "#a78bfa";
    ctx.fillText(`${b.fileCount} files`, cx, cy + hh + 14);
    ctx.restore();

    if (isBurning && Math.random() < 0.45) {
      spawnParticles(cx, cy - roofH, "smoke", 2);
      spawnParticles(cx, cy - roofH + 4, "fire", 2);
    }
  }

  function drawPixelCatgirl(ctx, a, now, scale = 1) {
    const bob = Math.sin(now * 0.009 + a.x * 0.1) * 2;
    ctx.save();
    ctx.translate(a.x, a.y + bob);
    ctx.scale(scale, scale);

    if (a.selected) {
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 9, 12, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Body
    ctx.fillStyle = a.color;
    ctx.fillRect(-6, -4, 12, 11);
    // Head
    ctx.fillStyle = "#fde8e8";
    ctx.fillRect(-6, -14, 12, 10);
    // Pixel Cat Ears!
    ctx.fillStyle = a.color;
    ctx.beginPath();
    ctx.moveTo(-6, -14); ctx.lineTo(-8, -20); ctx.lineTo(-2, -14);
    ctx.moveTo(6, -14); ctx.lineTo(8, -20); ctx.lineTo(2, -14);
    ctx.fill();
    // Eyes
    ctx.fillStyle = "#1e1b4b";
    ctx.fillRect(-4, -10, 2, 3);
    ctx.fillRect(2, -10, 2, 3);

    // Role badge floating above
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(a.icon, 0, -23);
    ctx.restore();
  }

  function stepSimulation(now) {
    for (const a of AGENTS) {
      const dx = a.tx - a.x;
      const dy = a.ty - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.8) {
        a.x += (dx / dist) * 2.3;
        a.y += (dy / dist) * 2.3;
      } else if (Math.random() < 0.008 && buildings.length) {
        const b = buildings[Math.floor(Math.random() * buildings.length)];
        a.tx = b.cx + (Math.random() - 0.5) * 56;
        a.ty = b.cy + 28 + (Math.random() - 0.5) * 18;
      }
      // Extinguish fire when QA firefighter reaches burning building
      if (a.role === "qa") {
        for (const b of buildings) {
          if (b.burningUntil > now && Math.hypot(a.x - b.cx, a.y - (b.cy + 34)) < 24) {
            b.burningUntil = Math.min(b.burningUntil, now + 900);
          }
        }
      }
    }
  }

  function renderFrame() {
    if (!document.hidden) {
      const now = Date.now();
      stepSimulation(now);

      if (state?.expanded) {
        const canvas = $("rts-canvas");
        const ctx = canvas.getContext("2d");
        const w = canvas.width, h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        // Cyber isometric grid
        ctx.strokeStyle = "rgba(139, 92, 246, 0.11)";
        ctx.lineWidth = 1;
        for (let i = -h; i < w + h; i += 36) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(i, h); ctx.lineTo(i + h, 0); ctx.stroke();
        }

        for (const b of buildings) drawIsoBuilding(ctx, b, now);
        for (const a of AGENTS) drawPixelCatgirl(ctx, a, now, 1);

        // Particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx; p.y += p.vy; p.life -= 0.028;
          if (p.life <= 0) { particles.splice(i, 1); continue; }
          ctx.fillStyle = p.kind === "smoke"
            ? `rgba(148, 163, 184, ${(p.life * 0.55).toFixed(2)})`
            : p.kind === "fire"
              ? `rgba(244, 63, 94, ${p.life.toFixed(2)})`
              : `rgba(250, 204, 21, ${p.life.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
          ctx.fill();
        }

        // RTS Selection Rectangle
        if (dragSelect) {
          const rx = Math.min(dragSelect.x0, dragSelect.x1);
          const ry = Math.min(dragSelect.y0, dragSelect.y1);
          const rw = Math.abs(dragSelect.x1 - dragSelect.x0);
          const rh = Math.abs(dragSelect.y1 - dragSelect.y0);
          ctx.fillStyle = "rgba(52, 211, 153, 0.14)";
          ctx.strokeStyle = "#34d399";
          ctx.lineWidth = 1.5;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        }
      } else {
        const mc = $("mini-canvas");
        const mctx = mc.getContext("2d");
        mctx.clearRect(0, 0, mc.width, mc.height);
        mctx.strokeStyle = "rgba(168, 85, 247, 0.28)";
        mctx.beginPath(); mctx.moveTo(0, 36); mctx.lineTo(mc.width, 36); mctx.stroke();
        AGENTS.slice(0, 4).forEach((a, idx) => {
          const mx = ((now * 0.035 + idx * 52) % (mc.width - 24)) + 12;
          drawPixelCatgirl(mctx, { ...a, x: mx, y: 27, selected: false }, now, 0.72);
        });
      }
    }
    requestAnimationFrame(renderFrame);
  }

  function toCanvasCoords(canvas, ev) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) / Math.max(1, r.width)) * canvas.width,
      y: ((ev.clientY - r.top) / Math.max(1, r.height)) * canvas.height,
    };
  }

  function findBuildingAt(x, y) {
    for (let i = buildings.length - 1; i >= 0; i--) {
      const b = buildings[i];
      if (Math.abs(x - b.cx) <= b.w * 0.56 && y >= b.cy - b.roofH - 26 && y <= b.cy + b.h * 0.65) {
        return b;
      }
    }
    return null;
  }

  function openTacticalMenu(building, clientX, clientY) {
    activeMenuBuilding = building;
    const menu = $("tactical-menu");
    const list = $("tactical-list");
    $("tactical-target").textContent = `🎯 防区：${building.label}`;
    list.innerHTML = "";
    const missions = state?.missions || [];
    for (const m of missions) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tactical-item";
      btn.dataset.missionId = m.id;
      const st = document.createElement("strong");
      st.textContent = `${m.icon} ${m.label}`;
      const sm = document.createElement("small");
      sm.textContent = m.desc;
      btn.append(st, sm);
      btn.onclick = async () => {
        menu.hidden = true;
        const selectedAgents = AGENTS.filter((a) => a.selected);
        const squad = (selectedAgents.length ? selectedAgents : [AGENTS[0], AGENTS[1]]).map((a) => a.name);
        // March squad to target building!
        (selectedAgents.length ? selectedAgents : [AGENTS[0], AGENTS[1]]).forEach((ag, idx) => {
          ag.tx = building.cx + (idx - 1) * 18;
          ag.ty = building.cy + 32;
        });
        spawnParticles(building.cx, building.cy - building.roofH * 0.5, "spark", 18);
        const res = await api.dispatchMission({
          districtId: building.id,
          missionId: m.id,
          squad,
        });
        if (res?.ok) {
          const via = res.delivery?.method === "host" ? "已填入 Antigravity 输入框（待你回车确认）" : "已复制重构指令至剪贴板";
          showToast(`🚀 特遣队已空投至 [${building.label}] · ${via}`);
        } else {
          showToast(res?.error || "指令生成失败");
        }
      };
      list.append(btn);
    }
    const wrapRect = $("canvas-wrap").getBoundingClientRect();
    menu.style.left = Math.max(10, Math.min(wrapRect.width - 260, clientX - wrapRect.left)) + "px";
    menu.style.top = Math.max(10, Math.min(wrapRect.height - 230, clientY - wrapRect.top)) + "px";
    menu.hidden = false;
  }

  const rtsCanvas = $("rts-canvas");
  rtsCanvas.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    $("tactical-menu").hidden = true;
    const pt = toCanvasCoords(rtsCanvas, ev);
    dragSelect = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
    rtsCanvas.setPointerCapture(ev.pointerId);
  });
  rtsCanvas.addEventListener("pointermove", (ev) => {
    if (!dragSelect) return;
    const pt = toCanvasCoords(rtsCanvas, ev);
    dragSelect.x1 = pt.x;
    dragSelect.y1 = pt.y;
  });
  rtsCanvas.addEventListener("pointerup", (ev) => {
    if (!dragSelect) return;
    const rx0 = Math.min(dragSelect.x0, dragSelect.x1);
    const ry0 = Math.min(dragSelect.y0, dragSelect.y1);
    const rw = Math.abs(dragSelect.x1 - dragSelect.x0);
    const rh = Math.abs(dragSelect.y1 - dragSelect.y0);
    dragSelect = null;
    if (rw < 8 && rh < 8) {
      const pt = toCanvasCoords(rtsCanvas, ev);
      const hitB = findBuildingAt(pt.x, pt.y);
      if (hitB) openTacticalMenu(hitB, ev.clientX, ev.clientY);
      return;
    }
    for (const a of AGENTS) {
      a.selected = a.x >= rx0 && a.x <= rx0 + rw && a.y >= ry0 && a.y <= ry0 + rh;
    }
    updateSquadPill();
  });
  rtsCanvas.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    const pt = toCanvasCoords(rtsCanvas, ev);
    const hitB = findBuildingAt(pt.x, pt.y) || buildings[0];
    if (hitB) openTacticalMenu(hitB, ev.clientX, ev.clientY);
  });

  $("tactical-close").onclick = () => { $("tactical-menu").hidden = true; };
  $("expand-btn").onclick = async () => applySnapshot(await api.setExpanded(true));
  $("collapse-btn").onclick = async () => applySnapshot(await api.setExpanded(false));
  $("mini-close-btn").onclick = () => api.closeWindow();
  $("full-close-btn").onclick = () => api.closeWindow();
  $("rescan-btn").onclick = async () => { applySnapshot(await api.rescan()); showToast("已重新扫描工作区建筑"); };
  $("pick-ws-btn").onclick = async () => applySnapshot(await api.pickWorkspace());
  $("demo-fire-btn").onclick = () => handleLiveEvent({ kind: "exec-error", exitCode: 1 });

  api.onState(applySnapshot);
  api.onLiveEvent(handleLiveEvent);
  applySnapshot(await api.getState());
  requestAnimationFrame(renderFrame);
})();
