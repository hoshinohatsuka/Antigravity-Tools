'use strict';

/**
 * @file Hakimi 5.35s 28-Facet Live-Coding Crystal Splash Engine.
 * Ported cleanly for unified Dream-Skin startup integration with hard timeout safety guards,
 * zero per-frame blur filters, and graceful fallback.
 */

const HAKIMI_SPLASH_DURATION_MS = 5350;

function buildHakimiSplashRendererSource() {
  return `function runHakimiLiveCodingSplash(canvas, run, finishRun, opts) {
    var PALETTES = {
      crystal: {
        bgA: '#060b1c', bgB: '#0f1a3c', bgC: '#231438',
        cool: '#8ab8ff', coolRgb: '138, 184, 255',
        gold: '#f4d898', goldRgb: '244, 216, 152',
        warm: '#f5a6d8', warmRgb: '245, 166, 216',
        mint: '#6ee7b7', mintRgb: '110, 231, 183'
      },
      velvet: {
        bgA: '#050714', bgB: '#111532', bgC: '#20122e',
        cool: '#a6bcf4', coolRgb: '166, 188, 244',
        gold: '#f8dea2', goldRgb: '248, 222, 162',
        warm: '#e8a6d0', warmRgb: '232, 166, 208',
        mint: '#6ee7b7', mintRgb: '110, 231, 183'
      },
      aurora: {
        bgA: '#070c22', bgB: '#152354', bgC: '#35174c',
        cool: '#7cd0ff', coolRgb: '124, 208, 255',
        gold: '#ffe4a8', goldRgb: '255, 228, 168',
        warm: '#ff9ee2', warmRgb: '255, 158, 226',
        mint: '#6ee7b7', mintRgb: '110, 231, 183'
      }
    };
    var pName = (opts && PALETTES[opts.preset]) ? opts.preset : 'crystal';
    var pal = PALETTES[pName];
    var ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      if (typeof finishRun === 'function') finishRun('no-canvas');
      return;
    }

    function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
    function easeOutCubic(t) { var u = 1 - clamp01(t); return 1 - u * u * u; }
    function easeOutExpo(t) { var x = clamp01(t); return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); }

    function drawFourPointStar(c, x, y, r, rot) {
      c.save();
      c.translate(x, y);
      c.rotate(rot || 0);
      c.beginPath();
      for (var i = 0; i < 8; i++) {
        var a = (i * Math.PI) / 4;
        var rad = i % 2 === 0 ? r : r * 0.22;
        if (i === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      c.closePath();
      c.fill();
      c.restore();
    }

    // Build 24 curved arch facets + 4 keystone diamond facets = 28 crystal shards
    var facets = (function() {
      var leftOuter = [[-0.84,0.80],[-0.68,0.44],[-0.50,0.04],[-0.34,-0.34],[-0.18,-0.66],[-0.06,-0.83],[0.0,-0.88]];
      var leftInner = [[-0.52,0.78],[-0.39,0.46],[-0.25,0.12],[-0.14,-0.18],[-0.06,-0.40],[-0.02,-0.50],[0.0,-0.52]];
      var rightOuter = leftOuter.map(function(pt) { return [-pt[0], pt[1]]; });
      var rightInner = leftInner.map(function(pt) { return [-pt[0], pt[1]]; });
      var list = [];
      var seed = 1337;
      function rand() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
      function addQuad(p0, p1, p2, p3, side, bandIdx) {
        var tris = bandIdx % 2 === 0 ? [[p0, p1, p2], [p0, p2, p3]] : [[p0, p1, p3], [p1, p2, p3]];
        for (var ti = 0; ti < tris.length; ti++) {
          var pts = tris[ti];
          var cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3;
          var cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
          var ang = Math.atan2(cy, cx) + (rand() - 0.5) * 0.65;
          var dist = 1.75 + rand() * 1.45;
          list.push({
            pts: pts, cx: cx, cy: cy, side: side, band: bandIdx,
            ox: cx + Math.cos(ang) * dist, oy: cy + Math.sin(ang) * dist + 0.35,
            rot0: (rand() - 0.5) * 2.5,
            delay: 0.9 + bandIdx * 0.068 + ti * 0.032 + (side === 'R' ? 0.045 : 0),
            lit: side === 'L' ? (ti === 0 ? 0.96 : 0.72) : ti === 0 ? 0.44 : 0.24
          });
        }
      }
      for (var i = 0; i < 6; i++) {
        addQuad(leftOuter[i], leftOuter[i + 1], leftInner[i + 1], leftInner[i], 'L', i);
        addQuad(rightOuter[i], rightOuter[i + 1], rightInner[i + 1], rightInner[i], 'R', i);
      }
      var kc = [0, -0.16], kt = [0, -0.35], kr = [0.16, -0.16], kb = [0, 0.03], kl = [-0.16, -0.16];
      var coreTris = [[kc,kt,kl,0.98,-1.2,-1.3,1.48],[kc,kt,kr,0.84,1.2,-1.3,1.52],[kc,kb,kl,0.76,-1.2,0.8,1.56],[kc,kb,kr,0.62,1.2,0.8,1.60]];
      for (var j = 0; j < coreTris.length; j++) {
        var ct = coreTris[j];
        var ptsC = [ct[0], ct[1], ct[2]];
        list.push({ pts: ptsC, cx: 0, cy: -0.16, side: 'C', band: 6, ox: ct[4], oy: ct[5], rot0: 1.2, delay: ct[6], lit: ct[3] });
      }
      return list;
    })();

    var startAt = performance.now();
    var DURATION = 5.35;
    var sparks = [];
    var sparksSpawned = false;

    function syncSize() {
      var dpr = Math.min(2, window.devicePixelRatio || 2);
      var w = window.innerWidth || 1280;
      var h = window.innerHeight || 720;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return { W: w, H: h };
    }

    function frame(now) {
      if (run && run.finishing) return;
      try {
        var sz = syncSize();
        var W = sz.W, H = sz.H;
        var t = (now - startAt) / 1000;
        if (t >= DURATION) {
          if (typeof finishRun === 'function') finishRun('hakimi-splash-complete');
          return;
        }
        var envOut = t > 4.6 ? clamp01((DURATION - t) / 0.75) : 1;
        var envIn = easeOutCubic(clamp01(t / 0.35));
        ctx.clearRect(0, 0, W, H);
        ctx.save();
        ctx.globalAlpha = envIn * envOut;

        var bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.45, Math.max(W, H) * 0.78);
        bgGrad.addColorStop(0, pal.bgB);
        bgGrad.addColorStop(0.55, pal.bgA);
        bgGrad.addColorStop(1, pal.bgC);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        var cx = W * 0.5, cy = H * 0.46;
        var baseR = Math.min(W, H) * 0.19;
        var titleReveal = easeOutCubic(clamp01((t - 2.6) / 0.7));

        // 1. Live code pulse ribbon at top-left
        if (t > 0.18) {
          var codeLineCount = Math.min(6, Math.floor((t - 0.18) * 3.5) + 1);
          var codeLines = [
            'const crystal = await antigravity.assemble(28);',
            'const twinStar = new BinaryOrbit({ cool: "#8ab8ff", warm: "#f5a6d8" });',
            'shardMatrix.calibrate(aspectRatio, devicePixelRatio);',
            'resonanceField.sync({ preset: "' + pName + '" });',
            'companion.awaken({ easterEggs: 59, state: "READY" });',
            '// SYSTEM IGNITION :: HAKIMI STARLIGHT'
          ];
          ctx.save();
          ctx.font = '500 11.5px "JetBrains Mono", Consolas, monospace';
          ctx.globalAlpha *= 0.68 * (1 - titleReveal * 0.45);
          for (var li = 0; li < codeLineCount; li++) {
            ctx.fillStyle = li === codeLineCount - 1 ? pal.gold : pal.cool;
            ctx.fillText(codeLines[li], 38, 46 + li * 20);
          }
          ctx.restore();
        }

        // 2. Outer calibrated astrolabe ring & 28 crystal shards assembly
        ctx.save();
        ctx.translate(cx, cy);
        var ringIn = easeOutCubic(clamp01((t - 0.38) / 0.72));
        if (ringIn > 0.01) {
          ctx.save();
          ctx.rotate(t * 0.18);
          ctx.strokeStyle = 'rgba(' + pal.coolRgb + ',' + (0.40 * ringIn).toFixed(3) + ')';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, baseR * 1.24, 0, Math.PI * 2 * ringIn);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        for (var fi = 0; fi < facets.length; fi++) {
          var f = facets[fi];
          var fp = easeOutExpo(clamp01((t - f.delay) / 0.72));
          if (fp <= 0.01) continue;
          var invF = 1 - fp;
          var fx = f.cx * (1 - fp) + f.ox * invF;
          var fy = f.cy * (1 - fp) + f.oy * invF;
          ctx.save();
          ctx.translate((fx - f.cx) * baseR, (fy - f.cy) * baseR);
          ctx.rotate(f.rot0 * invF);
          ctx.beginPath();
          ctx.moveTo(f.pts[0][0] * baseR, f.pts[0][1] * baseR);
          ctx.lineTo(f.pts[1][0] * baseR, f.pts[1][1] * baseR);
          ctx.lineTo(f.pts[2][0] * baseR, f.pts[2][1] * baseR);
          ctx.closePath();
          var shade = f.side === 'C' ? pal.goldRgb : (f.side === 'L' ? pal.coolRgb : pal.warmRgb);
          ctx.fillStyle = 'rgba(' + shade + ',' + (0.28 + f.lit * 0.56).toFixed(3) + ')';
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + f.lit * 0.45).toFixed(3) + ')';
          ctx.lineWidth = 1.1;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // 3. Ignition radial stars at t >= 2.94s
        if (t >= 2.94) {
          if (!sparksSpawned) {
            sparksSpawned = true;
            for (var si = 0; si < 28; si++) {
              var ang = (si * Math.PI * 2) / 28;
              var spd = 120 + (si % 5) * 35;
              sparks.push({ vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, born: t, col: si % 2 === 0 ? pal.cool : pal.warm });
            }
          }
          for (var spIdx = 0; spIdx < sparks.length; spIdx++) {
            var sp = sparks[spIdx];
            var age = t - sp.born;
            if (age > 1.2) continue;
            var drag = 1 - Math.exp(-age * 3.0);
            ctx.fillStyle = sp.col;
            ctx.globalAlpha = Math.max(0, 1 - age / 1.2);
            drawFourPointStar(ctx, sp.vx * drag * 0.48, sp.vy * drag * 0.48 - baseR * 0.16, 4.2, age * 4);
          }
        }

        // 4. Title & status pill
        if (titleReveal > 0.02) {
          ctx.save();
          ctx.globalAlpha = titleReveal * envOut;
          ctx.textAlign = 'center';
          ctx.font = '700 22px -apple-system, "Segoe UI", "Microsoft YaHei UI", sans-serif';
          ctx.fillStyle = '#f8f9ff';
          ctx.fillText('ANTIGRAVITY · HAKIMI STARLIGHT', 0, baseR * 1.48);
          ctx.font = '500 11.5px "JetBrains Mono", Consolas, monospace';
          ctx.fillStyle = pal.gold;
          ctx.fillText('28-FACET CRYSTAL ENGINE READY', 0, baseR * 1.66);
          ctx.restore();
        }

        ctx.restore();
        ctx.restore();
        if (run) run.hakimiRafId = requestAnimationFrame(frame);
      } catch {
        if (typeof finishRun === 'function') finishRun('hakimi-splash-fallback');
      }
    }

    if (run) run.hakimiRafId = requestAnimationFrame(frame);
    else requestAnimationFrame(frame);
  }`;
}

function buildHostHakimiSplashBootstrapScript(payload = {}) {
  return `(function(init){
    var STAGE_ID = 'agy-hakimi-splash-stage';
    var old = document.getElementById(STAGE_ID);
    if (old) old.remove();
    var stage = document.createElement('div');
    stage.id = STAGE_ID;
    stage.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:auto;';
    var cvs = document.createElement('canvas');
    cvs.style.cssText = 'width:100%;height:100%;display:block;';
    stage.appendChild(cvs);
    document.body.appendChild(stage);
    var run = { finishing: false, hakimiRafId: 0 };
    var hardTimer = null;
    function cleanup() {
      if (run.finishing) return;
      run.finishing = true;
      if (hardTimer) clearTimeout(hardTimer);
      if (run.hakimiRafId) cancelAnimationFrame(run.hakimiRafId);
      window.removeEventListener('keydown', onKey);
      stage.remove();
    }
    function onKey(e) { if (e.key === 'Escape') cleanup(); }
    stage.addEventListener('click', cleanup);
    window.addEventListener('keydown', onKey);
    hardTimer = setTimeout(cleanup, 7000);
    var runSplash = (${buildHakimiSplashRendererSource()});
    runSplash(cvs, run, cleanup, init || {});
  })(${JSON.stringify(payload || {})})`;
}

module.exports = {
  HAKIMI_SPLASH_DURATION_MS,
  buildHakimiSplashRendererSource,
  buildHostHakimiSplashBootstrapScript,
};
