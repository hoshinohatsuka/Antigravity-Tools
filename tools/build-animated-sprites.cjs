#!/usr/bin/env node
/**
 * Chibi Animated APNG Sprite Builder (32-bit RGBA looping APNG, CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * scripts/build-animated-sprites.mjs:1-312) under the MIT License (Copyright (c) 2026 AEmbers).
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_OUT_DIR = path.join(REPO_ROOT, 'Antigravity-Dream-Skin', 'assets', 'gemineko-hive', 'sprites');

const ALIAS_MAP = Object.freeze({
  'neko-queen.png': 'neon-thinking.png',
  'gemini-working.png': 'hydrogen-editing.png',
  'gemini-sleep.png': 'hydrogen-idle.png',
  'claude-working.png': 'claude-thinking.png',
  'gpt-working.png': 'gpt-thinking.png',
});

const PY_BUILD_APNG = String.raw`
import os, sys, json, struct
from collections import deque
from PIL import Image, ImageSequence

cfg = json.loads(sys.argv[1])
input_path = cfg["input"]
output_path = cfg["output"]
mode = cfg.get("mode", "auto")
default_duration = int(cfg.get("duration", 210))
target_size = int(cfg.get("size", 512))
margin_trim_ratio = float(cfg.get("trim", 0.025))

def is_white_bg(r, g, b, a):
    if a <= 12:
        return True
    mx = max(r, g, b)
    mn = min(r, g, b)
    return r >= 224 and g >= 224 and b >= 224 and (mx - mn) <= 32

def cutout_rgba_frame(im):
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    visited = [[False]*w for _ in range(h)]
    bg_mask = [[False]*w for _ in range(h)]
    q = deque()

    def try_push(x, y):
        if 0 <= x < w and 0 <= y < h and not visited[y][x]:
            visited[y][x] = True
            r, g, b, a = px[x, y]
            if is_white_bg(r, g, b, a):
                bg_mask[y][x] = True
                q.append((x, y))

    for x in range(w):
        try_push(x, 0)
        try_push(x, h - 1)
    for y in range(h):
        try_push(0, y)
        try_push(w - 1, y)

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx+1, cy), (cx-1, cy), (cx, cy+1), (cx, cy-1)):
            try_push(nx, ny)

    for y in range(h):
        for x in range(w):
            if bg_mask[y][x]:
                px[x, y] = (0, 0, 0, 0)

    alpha_band = im.getchannel("A").point(lambda a: 255 if a > 24 else 0)
    bbox = alpha_band.getbbox() or im.getbbox()
    if not bbox:
        return im, (0, 0, w, h)
    return im.crop(bbox), bbox

src = Image.open(input_path)
n_frames = getattr(src, "n_frames", 1)
raw_frames = []
durations = []

if mode == "gif" or (mode == "auto" and n_frames > 1):
    for frame in ImageSequence.Iterator(src):
        dur = frame.info.get("duration", default_duration)
        if not dur or dur < 60:
            dur = default_duration
        durations.append(int(max(80, min(380, dur))))
        raw_frames.append(frame.convert("RGBA"))
else:
    base = src.convert("RGBA")
    bw, bh = base.size
    half_w, half_h = bw // 2, bh // 2
    mx = int(half_w * margin_trim_ratio)
    my = int(half_h * margin_trim_ratio)
    cells = [
        (mx, my, half_w - mx, half_h - my),
        (half_w + mx, my, bw - mx, half_h - my),
        (mx, half_h + my, half_w - mx, bh - my),
        (half_w + mx, half_h + my, bw - mx, bh - my),
    ]
    for box in cells:
        raw_frames.append(base.crop(box))
        durations.append(default_duration)

if len(raw_frames) < 2:
    raise RuntimeError(f"输入仅解析出 {len(raw_frames)} 帧，无法生成动态 APNG: {input_path}")

cropped_frames = [cutout_rgba_frame(rf)[0] for rf in raw_frames]
max_cw = max(f.width for f in cropped_frames)
max_ch = max(f.height for f in cropped_frames)
pad = max(4, int(round(target_size * 0.025)))
scale = min((target_size - pad * 2) / float(max_cw), (target_size - pad * 2) / float(max_ch))

out_frames = []
corners_ok = True
for cf in cropped_frames:
    nw = max(1, int(round(cf.width * scale)))
    nh = max(1, int(round(cf.height * scale)))
    resized = cf.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    px_x = (target_size - nw) // 2
    px_y = target_size - pad - nh
    canvas.paste(resized, (px_x, px_y), resized)
    cpx = canvas.load()
    corners = [cpx[0,0][3], cpx[target_size-1,0][3], cpx[0,target_size-1][3], cpx[target_size-1,target_size-1][3]]
    if any(c != 0 for c in corners):
        corners_ok = False
    out_frames.append(canvas)

os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
out_frames[0].save(output_path, format="PNG", save_all=True, append_images=out_frames[1:], duration=durations, loop=0, disposal=2, compress_level=9)

with open(output_path, "rb") as fp:
    raw_bytes = fp.read()
has_actl = b"acTL" in raw_bytes
actl_frames = struct.unpack(">II", raw_bytes[raw_bytes.index(b"acTL")+4:raw_bytes.index(b"acTL")+12])[0] if has_actl else None

print(json.dumps({
    "input": input_path,
    "output": output_path,
    "frameCount": len(out_frames),
    "actlFrames": actl_frames,
    "hasAcTL": has_actl,
    "durations": durations,
    "cornersAllTransparent": corners_ok,
    "byteSize": len(raw_bytes),
}, ensure_ascii=False))
`;

function buildSingleAnimatedSprite({ input, output, mode = 'auto', duration = 210, trim = 0.025, size = 512 }) {
  const payload = JSON.stringify({ input, output, mode, duration, trim, size: Number(size) || 512 });
  const res = spawnSync('python', ['-c', PY_BUILD_APNG, payload], {
    encoding: 'utf8',
    timeout: 60_000,
  });
  if (res.status !== 0) {
    throw new Error(`APNG 构建失败 (${path.basename(input)}): ${res.stderr || res.stdout}`);
  }
  const info = JSON.parse(res.stdout.trim());
  if (!info.hasAcTL || (info.actlFrames ?? 0) < 2) {
    throw new Error(`输出缺少有效 acTL 动画块: ${output}`);
  }
  if (!info.cornersAllTransparent) {
    throw new Error(`输出角落未保持全透明: ${output}`);
  }
  return info;
}

function syncAliasSprites(outDir = DEFAULT_OUT_DIR) {
  const copied = [];
  for (const [alias, srcName] of Object.entries(ALIAS_MAP)) {
    const srcPath = path.join(outDir, srcName);
    const dstPath = path.join(outDir, alias);
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, dstPath);
      copied.push(`${alias} <- ${srcName}`);
    }
  }
  return copied;
}

function parseArgs(argv = []) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const key = k.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(args['out-dir'] || DEFAULT_OUT_DIR);
  const mode = args.mode || 'auto';
  const duration = Number(args.duration || 210);
  const trim = args.trim !== undefined ? Number(args.trim) : 0.025;
  const size = Number(args.size || 512);

  if (args.input && args.output) {
    const info = buildSingleAnimatedSprite({
      input: path.resolve(args.input),
      output: path.resolve(args.output),
      mode,
      duration,
      trim,
      size,
    });
    console.log(JSON.stringify(info, null, 2));
  } else if (args['raw-dir']) {
    const rawDir = path.resolve(args['raw-dir']);
    const files = fs.readdirSync(rawDir).filter((f) => /\.(gif|png|jpg|jpeg|webp)$/i.test(f)).sort();
    const chosen = new Map();
    for (const f of files) {
      const stem = f.replace(/\.[^.]+$/, '');
      const ext = path.extname(f).toLowerCase();
      if (!chosen.has(stem) || ext === '.gif') chosen.set(stem, f);
    }
    for (const [stem, fname] of chosen.entries()) {
      const info = buildSingleAnimatedSprite({
        input: path.join(rawDir, fname),
        output: path.join(outDir, `${stem}.png`),
        mode,
        duration,
        trim,
        size,
      });
      console.log(`[build-apng] ${stem}.png <- ${fname} (${info.actlFrames} frames)`);
    }
    if (args['sync-aliases']) {
      console.log(`[build-apng] Synced aliases: ${syncAliasSprites(outDir).join(', ')}`);
    }
  } else if (args['sync-aliases']) {
    console.log(`[build-apng] Synced aliases: ${syncAliasSprites(outDir).join(', ')}`);
  } else {
    console.error('Usage: build-animated-sprites.cjs --input <file> --output <file> | --raw-dir <dir> [--sync-aliases]');
    process.exit(1);
  }
}

module.exports = {
  DEFAULT_OUT_DIR,
  ALIAS_MAP,
  buildSingleAnimatedSprite,
  syncAliasSprites,
  parseArgs,
};
