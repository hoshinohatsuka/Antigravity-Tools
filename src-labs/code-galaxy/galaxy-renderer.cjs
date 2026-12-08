(async () => {
  const api = window.galaxyApi;
  const THREE = window.THREE;
  const $ = (id) => document.getElementById(id);

  let state = null;
  let yaw = 0.4;
  let pitch = 0.22;
  let cameraZ = 270;
  let dragging = null;
  let autoSpin = true;
  let recording = false;
  let toastTimer = null;

  const activeLasers = [];
  const nodeById = new Map();

  // Optional Three.js WebGL objects (gracefully falls back to 2D projected 3D if WebGL unavailable)
  let webglAvailable = false;
  let renderer = null;
  let scene = null;
  let camera = null;
  let galaxyGroup = null;
  let redGiantPoints = null;

  const DISTRICT_COLORS = [
    "#38bdf8", "#a855f7", "#34d399", "#f472b6",
    "#fbbf24", "#818cf8", "#2dd4bf", "#fb923c",
  ];
  const districtColorMap = new Map();

  function colorForDistrict(dist) {
    if (!districtColorMap.has(dist)) {
      districtColorMap.set(dist, DISTRICT_COLORS[districtColorMap.size % DISTRICT_COLORS.length]);
    }
    return districtColorMap.get(dist);
  }

  function showToast(msg) {
    const el = $("galaxy-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
  }

  function initThreeWebGL() {
    if (!THREE) return;
    try {
      const vp = $("viewport");
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(vp.clientWidth || 680, vp.clientHeight || 440);
      renderer.domElement.id = "three-webgl-canvas";
      vp.prepend(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(50, (vp.clientWidth || 680) / Math.max(1, vp.clientHeight || 440), 1, 1500);
      camera.position.set(0, 0, cameraZ);

      galaxyGroup = new THREE.Group();
      scene.add(galaxyGroup);
      webglAvailable = true;
    } catch {
      webglAvailable = false;
      renderer = null;
    }
  }

  function rebuildThreeGraph(graph) {
    nodeById.clear();
    districtColorMap.clear();
    if (!graph) return;
    for (const n of graph.nodes || []) {
      nodeById.set(n.id, n);
      colorForDistrict(n.district);
    }

    if (!webglAvailable || !galaxyGroup || !THREE) return;
    while (galaxyGroup.children.length > 0) {
      const ch = galaxyGroup.children[0];
      galaxyGroup.remove(ch);
      ch.geometry?.dispose?.();
      ch.material?.dispose?.();
    }

    // 1. Subtle inner planetary wireframe core
    const coreGeo = new THREE.SphereGeometry(78, 20, 14);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x4c1d95,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
    });
    galaxyGroup.add(new THREE.Mesh(coreGeo, coreMat));

    // 2. Gravity dependency filaments (import / require edges)
    const edgeCoords = [];
    for (const edge of graph.edges || []) {
      const a = nodeById.get(edge.source);
      const b = nodeById.get(edge.target);
      if (!a || !b) continue;
      edgeCoords.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    if (edgeCoords.length) {
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgeCoords, 3));
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
      });
      galaxyGroup.add(new THREE.LineSegments(lineGeo, lineMat));
    }

    // 3. Normal file stars
    const starPos = [];
    const starCols = [];
    const rgPos = [];
    const cObj = new THREE.Color();
    for (const n of graph.nodes || []) {
      if (n.isRedGiant) {
        rgPos.push(n.x, n.y, n.z);
      } else {
        starPos.push(n.x, n.y, n.z);
        cObj.set(colorForDistrict(n.district));
        starCols.push(cObj.r, cObj.g, cObj.b);
      }
    }
    if (starPos.length) {
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
      sGeo.setAttribute("color", new THREE.Float32BufferAttribute(starCols, 3));
      const sMat = new THREE.PointsMaterial({
        size: 5.5,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
      });
      galaxyGroup.add(new THREE.Points(sGeo, sMat));
    }

    // 4. High-churn Red Giant stars!
    if (rgPos.length) {
      const rgGeo = new THREE.BufferGeometry();
      rgGeo.setAttribute("position", new THREE.Float32BufferAttribute(rgPos, 3));
      const rgMat = new THREE.PointsMaterial({
        size: 11.5,
        color: 0xfb7185,
        transparent: true,
        opacity: 0.96,
      });
      redGiantPoints = new THREE.Points(rgGeo, rgMat);
      galaxyGroup.add(redGiantPoints);
    } else {
      redGiantPoints = null;
    }
  }

  function applySnapshot(snap) {
    if (!snap) return;
    state = snap;
    const g = snap.graph;
    if (g) {
      $("stat-repo").textContent = `🪐 星系：${g.workspaceName}`;
      $("stat-counts").textContent = `恒星 ${g.stats.starCount} · 引力航线 ${g.stats.edgeCount} · 🔥 红巨星 ${g.stats.redGiantCount}`;
      rebuildThreeGraph(g);
    }
  }

  function spawnLaser(targetId, kind = "write", sourceId = null) {
    const nodes = state?.graph?.nodes || [];
    if (!nodes.length) return;
    const dst = (targetId && nodeById.get(targetId)) || nodes[Math.floor(Math.random() * nodes.length)];
    const src = (sourceId && nodeById.get(sourceId)) || nodes[Math.floor(Math.random() * nodes.length)];
    if (!dst) return;
    activeLasers.push({
      src: src === dst ? { x: 0, y: 0, z: 0 } : src,
      dst,
      kind,
      bornAt: performance.now(),
      durationMs: 1150,
    });
    if (activeLasers.length > 48) activeLasers.shift();
    const feed = $("laser-feed");
    if (feed) {
      feed.textContent = `${kind === "write" ? "⚡ 金色重构激光" : "🔹 蓝晶读取脉冲"} → ${dst.id}`;
    }
  }

  function project3DPoint(pt, cosY, sinY, cosX, sinX, width, height, camDist) {
    // Rotate around Y (yaw) then X (pitch)
    const x1 = pt.x * cosY + pt.z * sinY;
    const z1 = -pt.x * sinY + pt.z * cosY;
    const y2 = pt.y * cosX - z1 * sinX;
    const z2 = pt.y * sinX + z1 * cosX;
    const depth = camDist - z2;
    if (depth <= 20) return null;
    const fovScale = (height * 0.92) / depth;
    return {
      sx: width * 0.5 + x1 * fovScale,
      sy: height * 0.5 - y2 * fovScale,
      scale: fovScale,
      z2,
    };
  }

  function drawOverlayAndLasers(ctx, width, height, now, drawFallbackPlanet = false) {
    ctx.clearRect(0, 0, width, height);
    const cosY = Math.cos(-yaw);
    const sinY = Math.sin(-yaw);
    const cosX = Math.cos(-pitch);
    const sinX = Math.sin(-pitch);

    if (drawFallbackPlanet && state?.graph) {
      // Software 3D fallback if WebGL unavailable
      ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
      ctx.lineWidth = 1;
      for (const e of state.graph.edges || []) {
        const a = nodeById.get(e.source);
        const b = nodeById.get(e.target);
        if (!a || !b) continue;
        const pa = project3DPoint(a, cosY, sinY, cosX, sinX, width, height, cameraZ);
        const pb = project3DPoint(b, cosY, sinY, cosX, sinX, width, height, cameraZ);
        if (!pa || !pb) continue;
        ctx.beginPath(); ctx.moveTo(pa.sx, pa.sy); ctx.lineTo(pb.sx, pb.sy); ctx.stroke();
      }
      for (const n of state.graph.nodes || []) {
        const p = project3DPoint(n, cosY, sinY, cosX, sinX, width, height, cameraZ);
        if (!p) continue;
        ctx.fillStyle = n.isRedGiant ? "#fb7185" : colorForDistrict(n.district);
        const r = Math.max(1.5, (n.isRedGiant ? 5.2 : 2.6) * p.scale * 0.5);
        ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Draw curved 3D parabolic golden/cyan laser arcs + impact rings!
    for (let i = activeLasers.length - 1; i >= 0; i--) {
      const lz = activeLasers[i];
      const prog = (now - lz.bornAt) / lz.durationMs;
      if (prog >= 1) {
        activeLasers.splice(i, 1);
        continue;
      }
      const pSrc = project3DPoint(lz.src, cosY, sinY, cosX, sinX, width, height, cameraZ);
      const pDst = project3DPoint(lz.dst, cosY, sinY, cosX, sinX, width, height, cameraZ);
      if (!pSrc || !pDst) continue;

      const alpha = Math.sin(prog * Math.PI);
      const midX = (pSrc.sx + pDst.sx) * 0.5;
      const midY = (pSrc.sy + pDst.sy) * 0.5 - 38;
      ctx.save();
      ctx.strokeStyle = lz.kind === "write"
        ? `rgba(250, 204, 21, ${(alpha * 0.95).toFixed(2)})`
        : `rgba(56, 189, 248, ${(alpha * 0.9).toFixed(2)})`;
      ctx.lineWidth = lz.kind === "write" ? 2.6 : 1.8;
      ctx.shadowColor = lz.kind === "write" ? "#facc15" : "#38bdf8";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(pSrc.sx, pSrc.sy);
      ctx.quadraticCurveTo(midX, midY, pDst.sx, pDst.sy);
      ctx.stroke();

      // Target star impact flare
      ctx.fillStyle = lz.kind === "write" ? "#fef08a" : "#bae6fd";
      ctx.beginPath();
      ctx.arc(pDst.sx, pDst.sy, 3 + prog * 10 * alpha, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function resizeViewport() {
    const vp = $("viewport");
    const overlay = $("hud-overlay-canvas");
    const w = vp.clientWidth || 680;
    const h = vp.clientHeight || 440;
    overlay.width = w;
    overlay.height = h;
    if (webglAvailable && renderer && camera) {
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  }

  function tick(now) {
    if (!document.hidden || recording) {
      if (autoSpin && !dragging) {
        yaw += recording ? 0.016 : 0.0038;
      }
      if (webglAvailable && renderer && scene && camera && galaxyGroup) {
        galaxyGroup.rotation.y = yaw;
        galaxyGroup.rotation.x = pitch;
        camera.position.z = cameraZ;
        if (redGiantPoints) {
          redGiantPoints.material.size = 10.5 + Math.sin(now * 0.006) * 2.5;
        }
        renderer.render(scene, camera);
      }
      const overlay = $("hud-overlay-canvas");
      drawOverlayAndLasers(overlay.getContext("2d"), overlay.width, overlay.height, now, !webglAvailable);
    }
    const active = recording || (!document.hidden && (Boolean(dragging) || activeLasers.length > 0 || Boolean(autoSpin)));
    if (active) {
      requestAnimationFrame(tick);
    } else {
      setTimeout(() => requestAnimationFrame(tick), document.hidden ? 600 : 250);
    }
  }

  async function record15SecondReel() {
    if (recording) return;
    const btn = $("export-video-btn");
    if (typeof MediaRecorder === "undefined") {
      showToast("当前运行环境不支持 MediaRecorder 视频编码");
      return;
    }

    recording = true;
    btn.disabled = true;
    const freshSnap = await api.getState();
    if (freshSnap) applySnapshot(freshSnap);

    const durationMs = 15000;
    const recCanvas = document.createElement("canvas");
    recCanvas.width = 1920;
    recCanvas.height = 1080;
    const rctx = recCanvas.getContext("2d");

    const mimeCandidates = [
      { mime: "video/webm;codecs=vp9", ext: "webm" },
      { mime: "video/webm;codecs=vp8", ext: "webm" },
      { mime: "video/webm", ext: "webm" },
      { mime: "video/mp4", ext: "mp4" },
    ];
    const chosen = mimeCandidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) || { mime: "", ext: "webm" };
    const stream = recCanvas.captureStream(60);
    const recorder = chosen.mime
      ? new MediaRecorder(stream, { mimeType: chosen.mime, videoBitsPerSecond: 6_500_000 })
      : new MediaRecorder(stream);

    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    // Prepare replay keyframes (if session has 0 live events yet, showcase real repo edges!)
    let plan = state?.reelPlan || { keyframes: [], stats: { writeCount: 0, readCount: 0, touchedFilesCount: 0 } };
    let keyframes = [...(plan.keyframes || [])];
    let showcaseMode = false;
    if (!keyframes.length && state?.graph?.nodes?.length) {
      showcaseMode = true;
      const sampleEdges = state.graph.edges?.length ? state.graph.edges : [];
      for (let i = 0; i < 28; i++) {
        const edge = sampleEdges[i % Math.max(1, sampleEdges.length)];
        const rndNode = state.graph.nodes[(i * 7) % state.graph.nodes.length];
        keyframes.push({
          offsetMs: Math.round(600 + (i / 28) * 13200),
          kind: i % 3 === 0 ? "read" : "write",
          source: edge ? edge.source : null,
          target: edge ? edge.target : rndNode.id,
        });
      }
    }

    let nextKfIdx = 0;
    const startTs = performance.now();
    recorder.start(250);

    await new Promise((resolve) => {
      function compositeFrame() {
        const now = performance.now();
        const elapsed = now - startTs;
        const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
        btn.textContent = `🎬 录制中 ${pct}%…`;

        while (nextKfIdx < keyframes.length && keyframes[nextKfIdx].offsetMs <= elapsed) {
          const kf = keyframes[nextKfIdx++];
          spawnLaser(kf.target, kf.kind, kf.source);
        }

        // Deep space backdrop
        const bg = rctx.createRadialGradient(960, 540, 80, 960, 540, 1020);
        bg.addColorStop(0, "#191238");
        bg.addColorStop(0.65, "#0b081c");
        bg.addColorStop(1, "#05030d");
        rctx.fillStyle = bg;
        rctx.fillRect(0, 0, 1920, 1080);

        // Composite WebGL canvas + laser overlay canvas scaled cleanly to 1920x1080
        const overlay = $("hud-overlay-canvas");
        if (webglAvailable && renderer?.domElement) {
          rctx.drawImage(renderer.domElement, 0, 0, 1920, 1080);
        }
        rctx.drawImage(overlay, 0, 0, 1920, 1080);

        // Battle-Report Cinematic HUD Watermark
        const gStats = state?.graph?.stats || { starCount: 0, edgeCount: 0, redGiantCount: 0 };
        rctx.fillStyle = "rgba(12, 9, 26, 0.78)";
        rctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
        rctx.lineWidth = 2;
        rctx.fillRect(48, 42, 760, 96);
        rctx.strokeRect(48, 42, 760, 96);

        rctx.fillStyle = "#38bdf8";
        rctx.font = "bold 28px 'Microsoft YaHei UI', sans-serif";
        rctx.fillText(`🌌 ANTIGRAVITY CODE GALAXY · ${state?.graph?.workspaceName || "REPO"}`, 74, 84);
        rctx.fillStyle = "#e2e8f0";
        rctx.font = "20px 'Microsoft YaHei UI', Consolas, sans-serif";
        const modeNote = showcaseMode
          ? "星系引力航线巡礼"
          : `本场重构 ${plan.stats.writeCount} 次 · 读取 ${plan.stats.readCount} 次 · 触达 ${plan.stats.touchedFilesCount} 文件`;
        rctx.fillText(
          `恒星 ${gStats.starCount} · 航线 ${gStats.edgeCount} · 🔥 红巨星 ${gStats.redGiantCount} ｜ ${modeNote}`,
          74,
          118
        );

        // Progress laser bar at bottom
        rctx.fillStyle = "rgba(168, 85, 247, 0.85)";
        rctx.fillRect(0, 1072, (elapsed / durationMs) * 1920, 8);

        if (elapsed < durationMs) {
          requestAnimationFrame(compositeFrame);
        } else {
          resolve();
        }
      }
      requestAnimationFrame(compositeFrame);
    });

    const blob = await new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: chosen.mime || "video/webm" }));
      recorder.stop();
    });
    stream.getTracks().forEach((t) => t.stop());

    btn.textContent = "💾 正在保存…";
    const arrBuf = await blob.arrayBuffer();
    const saveRes = await api.saveVideoBuffer(new Uint8Array(arrBuf), chosen.ext);
    recording = false;
    btn.disabled = false;
    btn.textContent = "🎬 导出 15s 生长大片";

    if (saveRes?.ok) {
      showToast("✅ 15 秒高清星系大片导出成功！");
    } else if (!saveRes?.canceled) {
      showToast(saveRes?.error || "保存失败");
    }
  }

  const vp = $("viewport");
  vp.addEventListener("pointerdown", (ev) => {
    dragging = { x: ev.clientX, y: ev.clientY, yaw, pitch };
    vp.setPointerCapture(ev.pointerId);
  });
  vp.addEventListener("pointermove", (ev) => {
    if (!dragging) return;
    yaw = dragging.yaw + (ev.clientX - dragging.x) * 0.007;
    pitch = Math.max(-1.2, Math.min(1.2, dragging.pitch + (ev.clientY - dragging.y) * 0.007));
  });
  vp.addEventListener("pointerup", () => { dragging = null; });
  vp.addEventListener("pointercancel", () => { dragging = null; });
  vp.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    cameraZ = Math.max(130, Math.min(520, cameraZ + ev.deltaY * 0.22));
  }, { passive: false });

  window.addEventListener("resize", resizeViewport);
  $("demo-laser-btn").onclick = () => {
    for (let i = 0; i < 6; i++) {
      setTimeout(() => spawnLaser(null, i % 2 === 0 ? "write" : "read"), i * 140);
    }
  };
  $("rescan-btn").onclick = async () => {
    applySnapshot(await api.rescan());
    showToast("已重新扫描 0-Token 代码星系");
  };
  $("pick-repo-btn").onclick = async () => applySnapshot(await api.pickWorkspace());
  $("export-video-btn").onclick = () => record15SecondReel();
  $("close-btn").onclick = () => api.closeWindow();

  initThreeWebGL();
  resizeViewport();
  api.onState(applySnapshot);
  api.onLiveEvent((ev) => {
    if (ev.relPath || ev.kind === "write" || ev.kind === "read") {
      spawnLaser(ev.relPath || null, ev.kind === "write" ? "write" : "read");
    }
  });
  applySnapshot(await api.getState());
  requestAnimationFrame(tick);
})();
