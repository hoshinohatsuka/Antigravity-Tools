/**
 * @file OLS quota depletion estimator (CommonJS, zero dependencies).
 * Adapted from yuhaojie217/antigravity-community-kit (`pulse-depletion.js`) under MIT License.
 * Mode A remediation: explicitly distinguishes 0% remaining (`verdict: 'exhausted'`, `depletion: 0`)
 * from pace-safe states so the UI never treats `depletion === 0` as falsy safe pace.
 */

const HOUR = 3600e3;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function estimateDepletion({ remainingPct, resetInSec, samples, livePctPerHr, now } = {}) {
  const at = Number.isFinite(now) ? now : Date.now();
  const out = {
    slopePctPerHr: null,
    needPctPerHr: null,
    depletion: null,
    resetAt: null,
    resetBound: false,
    confidence: 0,
    verdict: 'flat',
    sampleN: 0,
  };
  if (!Number.isFinite(remainingPct)) return out;

  const total = Array.isArray(samples) ? samples.length : 0;
  let minT = Infinity;
  for (let i = 0; i < total; i += 1) {
    const s = samples[i];
    if (!s) continue;
    const t = Number(s.t);
    const r = Number(s.r);
    if (!(Number.isFinite(t) && t > 0 && Number.isFinite(r))) continue;
    if (t < minT) minT = t;
  }

  const xs = [];
  const ys = [];
  if (Number.isFinite(minT)) {
    for (let i = 0; i < total; i += 1) {
      const s = samples[i];
      if (!s) continue;
      const t = Number(s.t);
      const r = Number(s.r);
      if (!(Number.isFinite(t) && t > 0 && Number.isFinite(r))) continue;
      const x = (t - minT) / HOUR;
      let k = xs.length;
      for (let j = 0; j < xs.length; j += 1) {
        if (xs[j] > x) {
          k = j;
          break;
        }
      }
      xs.splice(k, 0, x);
      ys.splice(k, 0, r);
    }
  }

  const n = xs.length;
  out.sampleN = n;
  let slope = null;
  if (n >= 2) {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < n; i += 1) {
      sx += xs[i];
      sy += ys[i];
    }
    const mx = sx / n;
    const my = sy / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i += 1) {
      const q = xs[i] - mx;
      num += q * (ys[i] - my);
      den += q * q;
    }
    if (den > 0) {
      slope = num / den;
      out.confidence = (n >= 4 ? 1 : n === 3 ? 0.7 : 0.4) * (1 - 0.5 / (1 + den));
      const ysPred = my + slope * ((at - minT) / HOUR - mx);
      out.confidence *= clamp01(1 - Math.abs(ysPred - remainingPct) / 25);
      if (Math.abs(slope) < 0.05) slope = 0;
    }
  }

  out.slopePctPerHr = slope;
  out.resetAt = Number.isFinite(resetInSec) ? at + resetInSec * 1000 : null;
  if (Number.isFinite(resetInSec) && resetInSec > 0) {
    out.needPctPerHr = remainingPct / (resetInSec / 3600);
  }

  if (remainingPct <= 0) {
    out.depletion = 0;
    out.resetBound = false;
    out.verdict = 'exhausted';
    return out;
  }

  if (slope !== null && slope < -0.01) {
    out.depletion = (remainingPct / -slope) * HOUR;
    if (out.resetAt && at + out.depletion > out.resetAt) {
      out.resetBound = true;
    }
  }

  if (Number.isFinite(livePctPerHr) && livePctPerHr > 0.02) {
    out.verdict = livePctPerHr > (out.needPctPerHr || Infinity) * 1.15 ? 'over' : 'ok';
  } else if (slope !== null && Number.isFinite(out.needPctPerHr)) {
    const tr = -slope;
    out.verdict = tr > out.needPctPerHr * 1.15 ? 'over' : tr < out.needPctPerHr * 0.85 ? 'under' : 'onpace';
  }
  return out;
}

function buildBrowserDepletionModuleSource() {
  return [
    'const HOUR = 3600e3;',
    'const clamp01 = (v) => Math.max(0, Math.min(1, v));',
    `export ${estimateDepletion.toString()}`,
    '',
  ].join('\n');
}

module.exports = {
  HOUR,
  estimateDepletion,
  buildBrowserDepletionModuleSource,
};
