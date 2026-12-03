const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256];

function packPngsToIco(frames) {
  const count = frames.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  const header = Buffer.alloc(headerSize + count * dirEntrySize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type = 1
  header.writeUInt16LE(count, 4);

  let offset = header.length;
  for (let i = 0; i < count; i++) {
    const { size, data } = frames[i];
    const base = headerSize + i * dirEntrySize;
    header[base] = size >= 256 ? 0 : size;
    header[base + 1] = size >= 256 ? 0 : size;
    header[base + 2] = 0; // Color palette
    header[base + 3] = 0; // Reserved
    header.writeUInt16LE(1, base + 4); // Color planes
    header.writeUInt16LE(32, base + 6); // Bits per pixel
    header.writeUInt32LE(data.length, base + 8);
    header.writeUInt32LE(offset, base + 12);
    offset += data.length;
  }

  return Buffer.concat([header, ...frames.map((f) => f.data)]);
}

async function buildMasterBadgePng(srcPath, masterSize = 512) {
  const meta = await sharp(srcPath).metadata();
  const w = meta.width || 1024;
  const h = meta.height || 764;
  // Tightly center-crop around the wireframe A + glowing rainbow wrench orb (~88% fill).
  const cropSide = Math.min(w, h, Math.round(Math.min(w, h) * 0.89));
  const left = Math.max(0, Math.round((w - cropSide) / 2));
  const top = Math.max(0, Math.round((h - cropSide) / 2) + 4);

  const cropped = await sharp(srcPath)
    .extract({ left, top: Math.min(top, h - cropSide), width: cropSide, height: cropSide })
    .resize(masterSize, masterSize, { kernel: 'lanczos3' })
    .ensureAlpha()
    .png()
    .toBuffer();

  const radius = Math.round(masterSize * 0.22);
  const maskSvg = Buffer.from(
    `<svg width="${masterSize}" height="${masterSize}" xmlns="http://www.w3.org/2000/svg">` +
      `<rect x="0" y="0" width="${masterSize}" height="${masterSize}" rx="${radius}" ry="${radius}" fill="#ffffff"/>` +
    `</svg>`
  );

  // Subtle luminous rim so the obsidian badge stays crisp on dark Windows 11 taskbars.
  const rimSvg = Buffer.from(
    `<svg width="${masterSize}" height="${masterSize}" xmlns="http://www.w3.org/2000/svg">` +
      `<defs><linearGradient id="rim" x1="0%" y1="0%" x2="100%" y2="100%">` +
        `<stop offset="0%" stop-color="#c4b5fd" stop-opacity="0.46"/>` +
        `<stop offset="50%" stop-color="#60a5fa" stop-opacity="0.28"/>` +
        `<stop offset="100%" stop-color="#f472b6" stop-opacity="0.42"/>` +
      `</linearGradient></defs>` +
      `<rect x="5" y="5" width="${masterSize - 10}" height="${masterSize - 10}" rx="${radius - 4}" ry="${radius - 4}" fill="none" stroke="url(#rim)" stroke-width="8"/>` +
    `</svg>`
  );

  const masked = await sharp(cropped)
    .composite([{ input: maskSvg, blend: 'dest-in' }])
    .png()
    .toBuffer();

  return sharp(masked)
    .composite([{ input: rimSvg, blend: 'over' }])
    .png()
    .toBuffer();
}

async function buildIcons(options = {}) {
  const root = path.resolve(__dirname, '..');
  const srcPath = options.srcPath || path.join(root, 'assets/brand/antigravity-tools-source.jpg');
  const outDir = options.outDir || path.join(root, 'assets/brand');
  const mirrorTargets = options.mirrorTargets ?? [
    path.join(root, 'Antigravity-Cat-Widget/assets/app-icon.ico'),
    path.join(root, 'Antigravity-Dream-Skin/assets/app-icon.ico'),
  ];

  fs.mkdirSync(outDir, { recursive: true });
  const master = await buildMasterBadgePng(srcPath, 512);

  const frames = [];
  for (const size of ICON_SIZES) {
    const data = await sharp(master)
      .resize(size, size, { kernel: 'lanczos3' })
      .png({ compressionLevel: 9 })
      .toBuffer();
    frames.push({ size, data });
  }

  const icoBuffer = packPngsToIco(frames);
  const icoPath = path.join(outDir, 'app-icon.ico');
  const png256Path = path.join(outDir, 'app-icon-256.png');
  const tray32Path = path.join(outDir, 'tray-icon-32.png');

  fs.writeFileSync(icoPath, icoBuffer);
  fs.writeFileSync(png256Path, frames.find((f) => f.size === 256).data);
  fs.writeFileSync(tray32Path, frames.find((f) => f.size === 32).data);

  for (const target of mirrorTargets) {
    if (fs.existsSync(path.dirname(target))) {
      fs.writeFileSync(target, icoBuffer);
    }
  }

  return { icoPath, png256Path, tray32Path, frameCount: frames.length };
}

if (require.main === module) {
  buildIcons()
    .then((res) => console.log('Built Antigravity-tools icons:', res))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}

module.exports = { buildIcons, packPngsToIco };
