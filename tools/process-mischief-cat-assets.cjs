'use strict';

/**
 * @file Asset processor for Antigravity-MischiefCat-Pet.
 * Uses sharp 0.35.5 to chroma-key #00FF00 backgrounds via 4-border BFS flood-fill,
 * apply green-spill despill on transparent edges, auto-crop to content, and output
 * crisp 256x256 RGBA PNG sprites + 512x512 WebP programmer meme cards.
 */

const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const SPRITE_NAMES = [
  'idle_sit',
  'walk_1',
  'walk_2',
  'run_pounce',
  'drag_carry',
  'nap_sleep',
  'angry_puffed',
  'box_peek',
];

const MEME_NAMES = [
  'meme_friday_deploy',
  'meme_git_force',
  'meme_works_on_my_machine',
  'meme_spaghetti_code',
  'meme_compile_99',
  'meme_stole_semicolon',
];

function isChromaGreen(r, g, b) {
  if (g < 95) return false;
  const maxRB = Math.max(r, b);
  if (g - maxRB >= 34 && g >= 115) return true;
  const maxC = Math.max(r, g, b) / 255;
  const minC = Math.min(r, g, b) / 255;
  const delta = maxC - minC;
  if (delta < 0.08 || maxC < 0.25) return false;
  const sat = delta / maxC;
  if (sat < 0.28) return false;
  let hueDeg = 0;
  if (maxC === g / 255) {
    hueDeg = 60 * (((b - r) / 255) / delta + 2);
  } else {
    return false;
  }
  return hueDeg >= 72 && hueDeg <= 168 && (g - maxRB) >= 22;
}

function findSrcImage(rawDir, baseName) {
  for (const ext of ['.png', '.webp', '.jpg', '.jpeg']) {
    const p = path.join(rawDir, baseName + ext);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function processSprite(srcPath, destPath) {
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  const px = Buffer.from(data);
  const visited = new Uint8Array(width * height);
  const bgMask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  function tryPush(idx) {
    if (idx < 0 || idx >= width * height || visited[idx]) return;
    visited[idx] = 1;
    const o = idx * 4;
    if (px[o + 3] < 16 || isChromaGreen(px[o], px[o + 1], px[o + 2])) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  }

  for (let x = 0; x < width; x += 1) {
    tryPush(x);
    tryPush((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y += 1) {
    tryPush(y * width);
    tryPush(y * width + (width - 1));
  }

  while (head < tail) {
    const cur = queue[head++];
    const x = cur % width;
    const y = (cur - x) / width;
    if (x > 0) tryPush(cur - 1);
    if (x + 1 < width) tryPush(cur + 1);
    if (y > 0) tryPush(cur - width);
    if (y + 1 < height) tryPush(cur + width);
  }

  for (let i = 0; i < width * height; i += 1) {
    if (bgMask[i]) {
      px[i * 4 + 3] = 0;
    }
  }

  // 2-pass edge despill & bright green fringe softening
  for (let pass = 0; pass < 2; pass += 1) {
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const idx = y * width + x;
        const o = idx * 4;
        if (px[o + 3] === 0) continue;
        const adjTransparent =
          px[(idx - 1) * 4 + 3] === 0 ||
          px[(idx + 1) * 4 + 3] === 0 ||
          px[(idx - width) * 4 + 3] === 0 ||
          px[(idx + width) * 4 + 3] === 0;
        if (!adjTransparent) continue;
        const r = px[o];
        const g = px[o + 1];
        const b = px[o + 2];
        const maxRB = Math.max(r, b);
        if (g - maxRB > 26 && g > 110) {
          px[o + 3] = Math.round(px[o + 3] * 0.18);
          px[o + 1] = Math.min(g, maxRB + 6);
        } else if (g > maxRB) {
          px[o + 1] = Math.min(g, Math.round(maxRB * 1.03) + 2);
        }
      }
    }
  }

  // Find tight foreground bounding box
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (px[(y * width + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  let pipeline = sharp(px, { raw: { width, height, channels: 4 } });
  if (maxX >= minX && maxY >= minY) {
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const padX = Math.max(6, Math.round(bw * 0.06));
    const padY = Math.max(6, Math.round(bh * 0.06));
    const left = Math.max(0, minX - padX);
    const top = Math.max(0, minY - padY);
    const right = Math.min(width, maxX + 1 + padX);
    const bottom = Math.min(height, maxY + 1 + padY);
    pipeline = pipeline.extract({
      left,
      top,
      width: Math.max(1, right - left),
      height: Math.max(1, bottom - top),
    });
  }

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  await pipeline
    .resize(256, 256, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9, palette: false })
    .toFile(destPath);
}

async function processMeme(srcPath, destPath) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  let quality = 84;
  for (; quality >= 64; quality -= 6) {
    await sharp(srcPath)
      .resize(512, 512, { fit: 'cover' })
      .webp({ quality, effort: 5 })
      .toFile(destPath);
    if (fs.statSync(destPath).size <= 122880) break;
  }
}

async function main() {
  const args = process.argv.slice(2);
  let rawDir = '';
  let outDir = path.resolve(__dirname, '../Antigravity-MischiefCat-Pet/assets');
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--raw' && args[i + 1]) rawDir = path.resolve(args[++i]);
    if (args[i] === '--out' && args[i + 1]) outDir = path.resolve(args[++i]);
  }
  if (!rawDir || !fs.existsSync(rawDir)) {
    throw new Error(`Missing --raw directory: ${rawDir || '(unset)'}`);
  }

  const results = { sprites: [], memes: [] };
  for (const name of SPRITE_NAMES) {
    const src = findSrcImage(rawDir, name);
    if (!src) continue;
    const dest = path.join(outDir, 'sprites', `${name}.png`);
    await processSprite(src, dest);
    results.sprites.push({ name, bytes: fs.statSync(dest).size });
  }
  for (const name of MEME_NAMES) {
    const src = findSrcImage(rawDir, name);
    if (!src) continue;
    const dest = path.join(outDir, 'memes', `${name}.webp`);
    await processMeme(src, dest);
    results.memes.push({ name, bytes: fs.statSync(dest).size });
  }

  console.log(JSON.stringify(results, null, 2));
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

module.exports = { isChromaGreen, processSprite, processMeme, SPRITE_NAMES, MEME_NAMES };
