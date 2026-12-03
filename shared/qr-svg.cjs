/**
 * Zero-dependency ISO/IEC 18004 QR Code Encoder (Byte Mode, ECC Level L, Versions 1..6) -> SVG.
 * Designed for offline LAN pairing URLs (~20..130 bytes) with zero npm packages.
 */

// Version 1..6 Level L parameters: [totalDataCodewords, ecCodewordsPerBlock, numBlocks, alignmentCenters]
const VERSION_TABLE_L = {
  1: { dataCw: 19, ecCw: 7, blocks: 1, align: [] },
  2: { dataCw: 34, ecCw: 10, blocks: 1, align: [6, 18] },
  3: { dataCw: 55, ecCw: 15, blocks: 1, align: [6, 22] },
  4: { dataCw: 80, ecCw: 20, blocks: 1, align: [6, 26] },
  5: { dataCw: 108, ecCw: 26, blocks: 1, align: [6, 30] },
  6: { dataCw: 136, ecCw: 18, blocks: 2, align: [6, 34] },
};

// GF(256) log/exp tables with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(dataBytes, ecDegree) {
  const gen = rsGeneratorPoly(ecDegree);
  const rem = new Uint8Array(ecDegree);
  for (const byte of dataBytes) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecDegree - 1] = 0;
    for (let i = 0; i < ecDegree; i++) {
      rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return rem;
}

function pickVersion(byteLength) {
  for (let v = 1; v <= 6; v++) {
    const cap = VERSION_TABLE_L[v].dataCw - 2; // 4-bit mode + 8-bit count = 1.5 bytes
    if (byteLength <= cap) return v;
  }
  throw new Error("QR payload exceeds Version 6-L capacity (134 bytes)");
}

function buildCodewords(utf8Bytes, version) {
  const spec = VERSION_TABLE_L[version];
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  // Byte mode indicator (0100) + 8-bit character count
  pushBits(0b0100, 4);
  pushBits(utf8Bytes.length, 8);
  for (const b of utf8Bytes) pushBits(b, 8);

  const maxBits = spec.dataCw * 8;
  const term = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = new Uint8Array(spec.dataCw);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i + b];
    dataCw[byteIdx++] = v;
  }
  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (byteIdx < spec.dataCw) {
    dataCw[byteIdx++] = pads[padIdx++ % 2];
  }

  if (spec.blocks === 1) {
    const ec = rsComputeRemainder(dataCw, spec.ecCw);
    const out = new Uint8Array(dataCw.length + ec.length);
    out.set(dataCw, 0);
    out.set(ec, dataCw.length);
    return out;
  }

  // Interleave 2 equal blocks (Version 6-L: 68 data + 18 EC each)
  const blockLen = spec.dataCw / 2;
  const b0 = dataCw.subarray(0, blockLen);
  const b1 = dataCw.subarray(blockLen);
  const ec0 = rsComputeRemainder(b0, spec.ecCw);
  const ec1 = rsComputeRemainder(b1, spec.ecCw);
  const out = [];
  for (let i = 0; i < blockLen; i++) out.push(b0[i], b1[i]);
  for (let i = 0; i < spec.ecCw; i++) out.push(ec0[i], ec1[i]);
  return Uint8Array.from(out);
}

function formatBitsLevelL(maskPattern) {
  // ECC Level L = 01
  const data = (0b01 << 3) | (maskPattern & 0b111);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function maskCondition(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    default: return (r + c) % 2 === 0;
  }
}

function encodeQrMatrix(text) {
  const bytes = Buffer.from(String(text || ""), "utf8");
  const version = pickVersion(bytes.length);
  const spec = VERSION_TABLE_L[version];
  const size = 17 + version * 4;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

  const setFunctionModule = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = Boolean(dark);
    isFunc[r][c] = true;
  };

  // 1. Finder patterns + separators
  const placeFinder = (topR, leftC) => {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const r = topR + dy, c = leftC + dx;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6;
        const onBorder = dy === 0 || dy === 6 || dx === 0 || dx === 6;
        const inCore = dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4;
        setFunctionModule(r, c, inOuter && (onBorder || inCore));
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // 2. Alignment patterns
  const centers = spec.align;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === centers.length - 1) || (i === centers.length - 1 && j === 0)) {
        continue;
      }
      const cr = centers[i], cc = centers[j];
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const dist = Math.max(Math.abs(dy), Math.abs(dx));
          setFunctionModule(cr + dy, cc + dx, dist !== 1);
        }
      }
    }
  }

  // 3. Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6][i]) setFunctionModule(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunctionModule(i, 6, i % 2 === 0);
  }

  // 4. Dark module & reserved format strips
  setFunctionModule(4 * version + 9, 8, true);
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunctionModule(8, i, false);
      setFunctionModule(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunctionModule(8, size - 1 - i, false);
    if (i < 7) setFunctionModule(size - 1 - i, 8, false);
  }

  // 5. Zig-zag codeword placement
  const codewords = buildCodewords(bytes, version);
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // skip vertical timing column
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        modules[r][c] = dark;
      }
    }
    upward = !upward;
  }

  // 6. Apply Mask 0 & write Format Information bits
  const mask = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isFunc[r][c] && maskCondition(mask, r, c)) {
        modules[r][c] = !modules[r][c];
      }
    }
  }

  const fmt = formatBitsLevelL(mask);
  for (let i = 0; i <= 5; i++) modules[8][i] = ((fmt >>> i) & 1) === 1;
  modules[8][7] = ((fmt >>> 6) & 1) === 1;
  modules[8][8] = ((fmt >>> 7) & 1) === 1;
  modules[7][8] = ((fmt >>> 8) & 1) === 1;
  for (let i = 9; i < 15; i++) modules[14 - i][8] = ((fmt >>> i) & 1) === 1;

  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = ((fmt >>> i) & 1) === 1;
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = ((fmt >>> i) & 1) === 1;
  modules[size - 8][8] = true; // dark module invariant

  return { version, size, modules };
}

function renderQrSvg(text, options = {}) {
  const { size, modules } = encodeQrMatrix(text);
  const margin = Math.max(1, Math.min(8, Number(options.margin ?? 3)));
  const viewSize = size + margin * 2;
  const fg = options.fg || "#0f0b1e";
  const bg = options.bg || "#ffffff";

  let pathData = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        pathData += `M${c + margin},${r + margin}h1v1h-1z`;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${bg}" rx="1.5"/><path d="${pathData}" fill="${fg}"/></svg>`;
}

module.exports = {
  encodeQrMatrix,
  renderQrSvg,
};
