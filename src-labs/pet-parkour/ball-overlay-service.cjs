/**
 * Universe 5: Click-Through Glowing Code File Ball Overlay.
 * Renders a non-interactive (100% click-through) parabolic neon yarn/file ball tossed
 * across the desktop between Starry Catgirl (left) and Hachimi Pet (right).
 */

const { BrowserWindow, screen } = require("electron");
const { sampleBallArc } = require("../../shared/pet-choreographer.cjs");

function createBallOverlayService() {
  let win = null;
  let hideTimer = null;

  function ensureWindow() {
    if (win && !win.isDestroyed()) return win;
    const wa = screen.getPrimaryDisplay().workArea;
    win = new BrowserWindow({
      x: wa.x,
      y: wa.y,
      width: wa.width,
      height: wa.height,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      focusable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    win.setIgnoreMouseEvents(true);
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent;pointer-events:none;font-family:"Microsoft YaHei UI",sans-serif}
      canvas{width:100%;height:100%;display:block}
    </style></head><body><canvas id="c"></canvas><script>
      const c=document.getElementById('c'),ctx=c.getContext('2d');
      function resize(){c.width=innerWidth;c.height=innerHeight;}
      addEventListener('resize',resize);resize();
      let anim=null;
      window.__tossBall=(sx,sy,ex,ey,label)=>{
        const start=performance.now(),dur=1150,trail=[];
        if(anim)cancelAnimationFrame(anim);
        function step(now){
          const t=Math.min(1,(now-start)/dur);
          ctx.clearRect(0,0,c.width,c.height);
          const span=Math.abs(ex-sx),arcH=Math.min(280,Math.max(150,span*0.22));
          const x=sx+(ex-sx)*t,y=sy+(ey-sy)*t-4*arcH*t*(1-t);
          trail.push({x,y,a:1});if(trail.length>18)trail.shift();
          for(let i=0;i<trail.length;i++){
            const p=trail[i];p.a*=0.88;
            ctx.fillStyle='rgba(232,121,249,'+(p.a*0.55).toFixed(2)+')';
            ctx.beginPath();ctx.arc(p.x,p.y,4+(i*0.5),0,Math.PI*2);ctx.fill();
          }
          ctx.save();
          ctx.shadowColor='#facc15';ctx.shadowBlur=18;
          ctx.fillStyle='#fde047';
          ctx.beginPath();ctx.arc(x,y,14,0,Math.PI*2);ctx.fill();
          ctx.font='bold 12px "Microsoft YaHei UI",sans-serif';
          ctx.fillStyle='#fef08a';
          ctx.fillText(label||'🧶 代码球',x-28,y-22);
          ctx.restore();
          if(t<1)anim=requestAnimationFrame(step);
          else ctx.clearRect(0,0,c.width,c.height);
        }
        anim=requestAnimationFrame(step);
      };
    </script></body></html>`;
    win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    win.on("closed", () => { win = null; });
    return win;
  }

  async function tossBall(options = {}) {
    const wa = screen.getPrimaryDisplay().workArea;
    const fromPt = options.fromPt || { x: wa.x + 150, y: wa.y + wa.height - 140 };
    const toPt = options.toPt || { x: wa.x + wa.width - 170, y: wa.y + wa.height - 140 };
    const label = String(options.label || "🧶 补丁毛线球").slice(0, 32);
    const mid = sampleBallArc(fromPt, toPt, 0.5);

    const w = ensureWindow();
    if (!w || w.isDestroyed()) return { ok: false };
    w.setIgnoreMouseEvents(true);
    w.showInactive();
    try {
      await w.webContents.executeJavaScript(
        `window.__tossBall && window.__tossBall(${Math.round(fromPt.x - wa.x)}, ${Math.round(fromPt.y - wa.y)}, ${Math.round(toPt.x - wa.x)}, ${Math.round(toPt.y - wa.y)}, ${JSON.stringify(label)})`
      );
    } catch {}
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (w && !w.isDestroyed()) w.hide();
    }, 1350);
    return { ok: true, apex: mid };
  }

  function stop() {
    clearTimeout(hideTimer);
    if (win && !win.isDestroyed()) {
      try { win.destroy(); } catch {}
    }
    win = null;
  }

  return { tossBall, stop };
}

module.exports = { createBallOverlayService };
