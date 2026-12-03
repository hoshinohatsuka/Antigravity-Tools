/**
 * Universe 8: LAN Starship LCARS Tactical Deck Service (Cyber StreamDeck).
 * - Strictly restricts access to RFC1918 private LAN & loopback IP addresses.
 * - Protected by a 256-bit random dynamic pairing token with instant one-click rotation/revocation.
 * - Zero app installation on mobile: scan SVG QR to open full-screen LCARS haptic console.
 */

const http = require("node:http");
const os = require("node:os");
const crypto = require("node:crypto");
const { renderQrSvg } = require("../../shared/qr-svg.cjs");

function isPrivateLanIp(rawIp) {
  if (!rawIp || typeof rawIp !== "string") return false;
  let ip = rawIp.trim().split("%")[0];
  if (ip.startsWith("::ffff:")) ip = ip.slice(7);
  if (ip === "::1" || ip === "localhost") return true;

  // IPv6 ULA / Link-Local
  if (ip.includes(":")) {
    const lower = ip.toLowerCase();
    return lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80:");
  }

  const parts = ip.split(".");
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;

  const [a, b] = nums;
  if (a === 127) return true; // Loopback
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  return false;
}

function detectPrimaryLanIpv4() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, list] of Object.entries(nets || {})) {
    for (const iface of list || []) {
      if (iface.family !== "IPv4" || iface.internal) continue;
      if (!isPrivateLanIp(iface.address)) continue;
      const isVirtual = /vethernet|wsl|hyper-v|docker|vmware|vbox|tailscale/i.test(name);
      candidates.push({ ip: iface.address, virtual: isVirtual });
    }
  }
  candidates.sort((a, b) => Number(a.virtual) - Number(b.virtual));
  return candidates[0]?.ip || "127.0.0.1";
}

function safeTokenMatch(expectedHex, candidateRaw) {
  if (typeof expectedHex !== "string" || typeof candidateRaw !== "string") return false;
  if (expectedHex.length !== candidateRaw.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expectedHex, "utf8"), Buffer.from(candidateRaw, "utf8"));
  } catch {
    return false;
  }
}

function renderLcarsHtml(token) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>ANTIGRAVITY · LCARS 星舰战术副屏</title>
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;user-select:none}
html,body{margin:0;height:100%;background:#070510;color:#f8fafc;font-family:"Segoe UI","Microsoft YaHei UI",sans-serif;overflow-x:hidden}
.lcars{min-height:100%;padding:14px;display:flex;flex-direction:column;gap:12px}
.lcars-bar{display:flex;align-items:center;justify-content:space-between;background:linear-gradient(90deg,#f59e0b 0 42px,#070510 42px 50px,#a855f7 50px 100%);border-radius:999px 14px 14px 999px;padding:8px 16px 8px 58px;font-weight:900;letter-spacing:1px;color:#090612;font-size:13px}
.telemetry{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.t-card{background:#130e24;border-left:6px solid #38bdf8;border-radius:8px 16px 16px 8px;padding:12px 14px}
.t-card.amber{border-left-color:#f59e0b}.t-card.violet{border-left-color:#a855f7}.t-card.emerald{border-left-color:#34d399}
.t-label{font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:.8px}
.t-val{font-size:26px;font-weight:900;margin-top:4px;font-variant-numeric:tabular-nums}
.deck-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;flex:1}
.tac-btn{border:0;border-radius:20px;padding:18px 14px;font-size:15px;font-weight:900;color:#fff;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;box-shadow:0 8px 0 rgba(0,0,0,.45),0 12px 24px rgba(0,0,0,.4);transition:transform 70ms ease}
.tac-btn:active{transform:translateY(5px)}
.tac-btn.red{background:linear-gradient(145deg,#ef4444,#b91c1c)}
.tac-btn.pink{background:linear-gradient(145deg,#ec4899,#9d174d)}
.tac-btn.cyan{background:linear-gradient(145deg,#0ea5e9,#0369a1)}
.tac-btn.violet{background:linear-gradient(145deg,#8b5cf6,#5b21b6)}
.tac-btn small{font-size:11px;opacity:.85;font-weight:600}
#toast{text-align:center;font-size:12px;color:#fde047;min-height:18px;font-weight:700}
</style>
</head>
<body>
<div class="lcars">
  <div class="lcars-bar"><span>LCARS TACTICAL DECK · ANTIGRAVITY</span><span id="conn">ONLINE</span></div>
  <div class="telemetry">
    <div class="t-card"><div class="t-label">上下文水位 (CTX)</div><div class="t-val" id="v-ctx">—%</div></div>
    <div class="t-card violet"><div class="t-label">Agent 状态</div><div class="t-val" id="v-phase">待命</div></div>
    <div class="t-card amber"><div class="t-label">5H / 周配额</div><div class="t-val" id="v-quota">—</div></div>
    <div class="t-card emerald"><div class="t-label">星尘储备</div><div class="t-val" id="v-dust">0 ✦</div></div>
  </div>
  <div id="toast">星舰副屏已配对 · 点击下方物理大钮即时联动桌面</div>
  <div class="deck-grid">
    <button class="tac-btn red" data-act="compact">🚨 紧急高保真压缩<small>填入 /compact + 释放黑洞奇点</small></button>
    <button class="tac-btn pink" data-act="toss-ball">🐾 远程投喂 &amp; 抛球<small>双桌宠跨屏抛接代码球 + 俏皮气泡</small></button>
    <button class="tac-btn cyan" data-act="export-report">📝 一键导出会话战报<small>保存当前对话 Markdown 归档</small></button>
    <button class="tac-btn violet" data-act="toggle-shader">🛡️ 切换 GPU 情绪结界<small id="shader-sub">开启 / 关闭宿主护眼力场</small></button>
  </div>
</div>
<script>
const TOKEN=${JSON.stringify(token)};
const $=id=>document.getElementById(id);
async function poll(){
  try{
    const r=await fetch('/api/state?t='+encodeURIComponent(TOKEN));
    if(r.status===401){$('conn').textContent='REVOKED';$('toast').textContent='配对令牌已在主控台重置，请重新扫码';return;}
    const d=await r.json();
    $('v-ctx').textContent=typeof d.contextPct==='number'?d.contextPct.toFixed(1)+'%':'—';
    const pMap={thinking:'⚡ 思考中',idle:'💤 待命',error:'⚠ 异常',offline:'🔌 离线'};
    $('v-phase').textContent=pMap[d.phase]||d.phase||'待命';
    $('v-quota').textContent=(typeof d.fiveHour==='number'?Math.round(d.fiveHour)+'%':'—')+' / '+(typeof d.weekly==='number'?Math.round(d.weekly)+'%':'—');
    $('v-dust').textContent=(d.stardust??0)+' ✦';
    $('shader-sub').textContent=d.shaderEnabled?'当前：已开启（点击关闭）':'当前：已关闭（点击开启）';
  }catch{$('conn').textContent='OFFLINE';}
}
document.querySelectorAll('[data-act]').forEach(btn=>{
  btn.onclick=async()=>{
    try{if(navigator.vibrate)navigator.vibrate(45);}catch{}
    const action=btn.dataset.act;
    const r=await fetch('/api/action?t='+encodeURIComponent(TOKEN),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});
    const j=await r.json().catch(()=>({}));
    $('toast').textContent=j.message||(j.ok?'✅ 指令已送达星舰主控台':'执行失败');
    poll();
  };
});
poll();setInterval(poll,1800);
</script>
</body>
</html>`;
}

function createTacticalDeckService(options = {}) {
  const bindHost = options.host || "0.0.0.0";
  const getSnapshot = typeof options.getSnapshot === "function" ? options.getSnapshot : () => ({});
  const onAction = typeof options.onAction === "function" ? options.onAction : async () => ({ ok: true });

  let enabled = false;
  let server = null;
  let port = 0;
  let token = crypto.randomBytes(32).toString("hex");
  const sockets = new Set();

  function buildUrl() {
    const ip = bindHost === "127.0.0.1" ? "127.0.0.1" : detectPrimaryLanIpv4();
    return port ? `http://${ip}:${port}/?t=${token}` : "";
  }

  function getStatus() {
    const url = buildUrl();
    return {
      enabled: Boolean(enabled && server && port > 0),
      port,
      lanIp: bindHost === "127.0.0.1" ? "127.0.0.1" : detectPrimaryLanIpv4(),
      token,
      url,
      qrSvg: url ? renderQrSvg(url, { margin: 2 }) : "",
    };
  }

  function rotateToken() {
    token = crypto.randomBytes(32).toString("hex");
    return getStatus();
  }

  function handleRequest(req, res) {
    const remoteIp = req.socket?.remoteAddress || "";
    if (!isPrivateLanIp(remoteIp)) {
      res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: "Forbidden: LAN private IP required" }));
      return;
    }

    const u = new URL(req.url || "/", "http://localhost");
    const candidateToken = u.searchParams.get("t") || String(req.headers["x-deck-token"] || "");
    if (!safeTokenMatch(token, candidateToken)) {
      res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: "Unauthorized: invalid or rotated pairing token" }));
      return;
    }

    if (req.method === "GET" && u.pathname === "/") {
      const html = renderLcarsHtml(token);
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(html);
      return;
    }

    if (req.method === "GET" && u.pathname === "/api/state") {
      const snap = getSnapshot() || {};
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify({ ok: true, ...snap }));
      return;
    }

    if (req.method === "POST" && u.pathname === "/api/action") {
      let raw = "";
      req.on("data", (c) => {
        raw += c.toString("utf8");
        if (raw.length > 16384) req.destroy();
      });
      req.on("end", async () => {
        let body = {};
        try { body = JSON.parse(raw || "{}"); } catch {}
        const act = String(body.action || "");
        if (!["compact", "toss-ball", "export-report", "toggle-shader"].includes(act)) {
          res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ ok: false, error: "Unsupported tactical action" }));
          return;
        }
        try {
          const out = await onAction(act);
          res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ ok: true, ...(out || {}) }));
        } catch (err) {
          res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ ok: false, error: err?.message || "Action failed" }));
        }
      });
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: false, error: "Not found" }));
  }

  async function setEnabled(nextVal) {
    const want = Boolean(nextVal);
    if (!want) {
      await stop();
      return getStatus();
    }
    if (server && port > 0) {
      enabled = true;
      return getStatus();
    }
    server = http.createServer(handleRequest);
    server.on("connection", (sock) => {
      sockets.add(sock);
      sock.on("close", () => sockets.delete(sock));
    });
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, bindHost, () => {
        port = server.address().port;
        enabled = true;
        resolve();
      });
    });
    return getStatus();
  }

  async function stop() {
    enabled = false;
    port = 0;
    for (const s of sockets) {
      try { s.destroy(); } catch {}
    }
    sockets.clear();
    if (server) {
      const srv = server;
      server = null;
      await new Promise((r) => srv.close(() => r()));
    }
  }

  return {
    setEnabled,
    rotateToken,
    getStatus,
    stop,
  };
}

module.exports = {
  isPrivateLanIp,
  detectPrimaryLanIpv4,
  createTacticalDeckService,
};
