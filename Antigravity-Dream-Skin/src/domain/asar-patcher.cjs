/**
 * @file G-013 Optional Consent-Gated app.asar Bootstrap Hook Engine (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/host-asar-patcher.mjs:1-1284) under the MIT License (Copyright (c) 2026 AEmbers).
 * Security & Coexistence Guarantees:
 * 1. Explicit consent gate (`confirmed === true` required before touching any ASAR);
 * 2. Electron 30+ ASAR integrity lock pre-check (`EnableEmbeddedAsarIntegrityValidation` fuse index 4);
 * 3. Never terminates Antigravity processes: politely asks user to close host or continue with CDP-only mode;
 * 4. Incremental entry patch using `__AGY_TOOLS_LOADER_START__..END__` preserving third-party patches & `.bak`;
 * 5. `vm.Script` syntax check + read-back header/entry verification + two-phase `.agy.prev` atomic rollback.
 */

const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

function resolveRawFs() {
  if (process.versions && process.versions.electron) {
    try {
      const origFs = require('original-fs');
      if (origFs && typeof origFs.openSync === 'function') {
        return origFs;
      }
    } catch {}
  }
  return fs;
}

const rawFs = resolveRawFs();

const HOST_ASAR_MARK_START = "'__AGY_TOOLS_LOADER_START__';";
const HOST_ASAR_MARK_END = "'__AGY_TOOLS_LOADER_END__';";
const HOST_ASAR_VERSION = '0.7.8';
const ELECTRON_FUSE_SENTINEL = 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX';

function stripAsarMarkedBlock(text, startMark, endMark) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:\\r?\\n)?[ \\t]*${esc(startMark)}[\\s\\S]*?${esc(endMark)}[ \\t]*`, 'g');
  return String(text || '').replace(re, '');
}

const ASAR_INTEGRITY_BLOCK_SIZE = 4 * 1024 * 1024;

function computeAsarIntegrity(buf, blockSize = ASAR_INTEGRITY_BLOCK_SIZE) {
  const bytes = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf ?? ''), 'utf8');
  const effectiveBlockSize = Number.isInteger(blockSize) && blockSize > 0 ? blockSize : ASAR_INTEGRITY_BLOCK_SIZE;
  const hash = crypto.createHash('sha256').update(bytes).digest('hex');
  const blocks = [];
  if (bytes.length === 0) {
    blocks.push(hash);
  } else {
    for (let off = 0; off < bytes.length; off += effectiveBlockSize) {
      const slice = bytes.subarray(off, Math.min(bytes.length, off + effectiveBlockSize));
      blocks.push(crypto.createHash('sha256').update(slice).digest('hex'));
    }
  }
  return {
    algorithm: 'SHA256',
    hash,
    blockSize: effectiveBlockSize,
    blocks,
  };
}

class AsarArchive {
  static align4(n) {
    return (n + 3) & ~3;
  }

  static readExactSync(fd, buf, offset, length, position) {
    let total = 0;
    while (total < length) {
      const n = rawFs.readSync(fd, buf, offset + total, length - total, position + total);
      if (n <= 0) {
        throw new Error(`Unexpected EOF while reading ASAR at offset ${position + total} (read ${total}/${length})`);
      }
      total += n;
    }
    return total;
  }

  static writeExactSync(fd, buf, offset, length, position) {
    let total = 0;
    while (total < length) {
      const n = rawFs.writeSync(fd, buf, offset + total, length - total, position + total);
      if (n <= 0) {
        throw new Error(`Short write while writing ASAR at offset ${position + total} (wrote ${total}/${length})`);
      }
      total += n;
    }
    return total;
  }

  static readHeader(asarPath) {
    const fd = rawFs.openSync(asarPath, 'r');
    try {
      const sizeBuf = Buffer.alloc(8);
      this.readExactSync(fd, sizeBuf, 0, 8, 0);
      const headerSize = sizeBuf.readUInt32LE(4);
      if (headerSize < 8 || headerSize > 64 * 1024 * 1024) {
        throw new Error(`Invalid ASAR headerSize: ${headerSize}`);
      }
      const headerBuf = Buffer.alloc(headerSize);
      this.readExactSync(fd, headerBuf, 0, headerSize, 8);
      const jsonLen = headerBuf.readUInt32LE(4);
      const jsonStr = headerBuf.subarray(8, 8 + jsonLen).toString('utf8');
      const header = JSON.parse(jsonStr);
      const baseOffset = 8 + headerSize;
      return { header, baseOffset, headerSize, jsonLen };
    } finally {
      rawFs.closeSync(fd);
    }
  }

  static createHeaderBuffer(headerJson) {
    const jsonBuf = Buffer.from(headerJson, 'utf8');
    const jsonLen = jsonBuf.length;
    const alignedJsonLen = this.align4(jsonLen);
    const headerPayloadSize = 4 + alignedJsonLen;
    const headerBuf = Buffer.alloc(4 + headerPayloadSize);
    headerBuf.writeUInt32LE(headerPayloadSize, 0);
    headerBuf.writeUInt32LE(jsonLen, 4);
    jsonBuf.copy(headerBuf, 8);

    const sizeBuf = Buffer.alloc(8);
    sizeBuf.writeUInt32LE(4, 0);
    sizeBuf.writeUInt32LE(headerBuf.length, 4);
    return Buffer.concat([sizeBuf, headerBuf]);
  }

  static readFile(sourceAsar, relPath) {
    const { header, baseOffset } = this.readHeader(sourceAsar);
    const parts = String(relPath || '').replace(/\\/g, '/').split('/').filter(Boolean);
    let cur = header.files;
    for (const p of parts) {
      if (!cur || !cur[p]) return null;
      cur = cur[p].files ? cur[p].files : cur[p];
    }
    if (cur.unpacked) {
      const unpackedPath = path.join(`${sourceAsar}.unpacked`, ...parts);
      return rawFs.existsSync(unpackedPath) ? rawFs.readFileSync(unpackedPath) : null;
    }
    if (cur.offset === undefined || cur.size === undefined) return null;
    const fd = rawFs.openSync(sourceAsar, 'r');
    try {
      const buf = Buffer.alloc(cur.size);
      if (cur.size > 0) {
        this.readExactSync(fd, buf, 0, cur.size, baseOffset + parseInt(cur.offset, 10));
      }
      return buf;
    } finally {
      rawFs.closeSync(fd);
    }
  }

  static createArchive(targetAsar, filesMap = {}) {
    const root = { files: {} };
    const entries = [];
    let curOffset = 0n;
    for (const [rawPath, content] of Object.entries(filesMap)) {
      const cleanPath = String(rawPath).replace(/\\/g, '/').replace(/^\/+/, '');
      if (!cleanPath) continue;
      const parts = cleanPath.split('/');
      let dir = root.files;
      for (let i = 0; i < parts.length - 1; i++) {
        const seg = parts[i];
        if (!dir[seg] || !dir[seg].files) dir[seg] = { files: {} };
        dir = dir[seg].files;
      }
      const fileName = parts[parts.length - 1];
      const buf = Buffer.isBuffer(content) ? content : Buffer.from(String(content ?? ''), 'utf8');
      dir[fileName] = { size: buf.length, offset: curOffset.toString() };
      curOffset += BigInt(buf.length);
      entries.push(buf);
    }
    const headerBuf = this.createHeaderBuffer(JSON.stringify(root));
    const fd = rawFs.openSync(targetAsar, 'w');
    try {
      this.writeExactSync(fd, headerBuf, 0, headerBuf.length, 0);
      let pos = headerBuf.length;
      for (const buf of entries) {
        if (buf.length > 0) {
          this.writeExactSync(fd, buf, 0, buf.length, pos);
          pos += buf.length;
        }
      }
    } finally {
      rawFs.closeSync(fd);
    }
  }

  static patchArchive(sourceAsar, targetAsar, filePatches) {
    const { header, baseOffset } = this.readHeader(sourceAsar);
    const srcFd = rawFs.openSync(sourceAsar, 'r');
    let destFd = null;
    try {
      const fileEntries = [];
      const walk = (dir, prefix) => {
        for (const [name, entry] of Object.entries(dir || {})) {
          const fp = prefix ? `${prefix}/${name}` : name;
          if (entry.files) walk(entry.files, fp);
          else fileEntries.push({ path: fp, entry });
        }
      };
      walk(header.files, '');

      const existing = new Set(fileEntries.map((f) => f.path));
      const packed = fileEntries.filter((f) => !f.entry.unpacked && f.entry.offset !== undefined);
      packed.sort((a, b) => parseInt(a.entry.offset, 10) - parseInt(b.entry.offset, 10));

      for (const item of packed) {
        item.oldOffset = parseInt(item.entry.offset, 10);
        item.oldSize = item.entry.size;
        const patch = filePatches[item.path];
        if (patch !== undefined && patch !== null) {
          const patchBuf = Buffer.isBuffer(patch) ? patch : Buffer.from(patch, 'utf8');
          item.patchBuffer = patchBuf;
          item.entry.size = patchBuf.length;
          item.entry.integrity = computeAsarIntegrity(patchBuf);
        }
      }

      for (const [rawPath, patch] of Object.entries(filePatches)) {
        const cleanPath = String(rawPath).replace(/\\/g, '/').replace(/^\/+/, '');
        if (!cleanPath || existing.has(cleanPath) || patch === undefined || patch === null) continue;
        const parts = cleanPath.split('/');
        let dir = header.files;
        for (let i = 0; i < parts.length - 1; i++) {
          const seg = parts[i];
          if (!dir[seg] || !dir[seg].files) dir[seg] = { files: {} };
          dir = dir[seg].files;
        }
        const fileName = parts[parts.length - 1];
        const patchBuf = Buffer.isBuffer(patch) ? patch : Buffer.from(patch, 'utf8');
        const newEntry = {
          size: patchBuf.length,
          offset: '0',
          integrity: computeAsarIntegrity(patchBuf),
        };
        dir[fileName] = newEntry;
        existing.add(cleanPath);
        packed.push({ path: cleanPath, entry: newEntry, oldOffset: 0, oldSize: 0, patchBuffer: patchBuf });
      }

      let curOffset = 0n;
      for (const item of packed) {
        item.entry.offset = curOffset.toString();
        curOffset += BigInt(item.entry.size);
      }

      const newHeaderBuf = this.createHeaderBuffer(JSON.stringify(header));
      destFd = rawFs.openSync(targetAsar, 'w');
      this.writeExactSync(destFd, newHeaderBuf, 0, newHeaderBuf.length, 0);

      let writePos = newHeaderBuf.length;
      const copyChunk = 256 * 1024;
      const copyBuf = Buffer.alloc(copyChunk);
      for (const item of packed) {
        if (item.patchBuffer) {
          if (item.patchBuffer.length > 0) {
            this.writeExactSync(destFd, item.patchBuffer, 0, item.patchBuffer.length, writePos);
            writePos += item.patchBuffer.length;
          }
        } else {
          let remaining = item.oldSize;
          let readPos = baseOffset + item.oldOffset;
          while (remaining > 0) {
            const toRead = Math.min(remaining, copyChunk);
            this.readExactSync(srcFd, copyBuf, 0, toRead, readPos);
            this.writeExactSync(destFd, copyBuf, 0, toRead, writePos);
            readPos += toRead;
            writePos += toRead;
            remaining -= toRead;
          }
        }
      }
    } finally {
      if (destFd !== null) try { rawFs.closeSync(destFd); } catch {}
      try { rawFs.closeSync(srcFd); } catch {}
    }
  }
}

function getDefaultRuntimeEndpointPath() {
  return path.join(os.homedir(), '.antigravity-tools', 'runtime', 'runtime-endpoint.json');
}

function resolveAntigravityResources(opts = {}) {
  const candidates = [];
  if (opts.resourcesDir) candidates.push(path.resolve(opts.resourcesDir));
  if (opts.installDir) {
    const idir = path.resolve(opts.installDir);
    candidates.push(path.join(idir, 'resources'), path.join(idir, 'Contents', 'Resources'), idir);
  }
  const home = os.homedir();
  const localApp = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
  if (process.platform === 'win32') {
    candidates.push(
      path.join(localApp, 'Programs', 'antigravity', 'resources'),
      path.join(localApp, 'Programs', 'Antigravity', 'resources'),
      path.join(progFiles, 'Antigravity', 'resources'),
    );
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Antigravity.app/Contents/Resources', path.join(home, 'Applications', 'Antigravity.app', 'Contents', 'Resources'));
  } else {
    candidates.push('/usr/share/antigravity/resources', '/opt/Antigravity/resources', path.join(home, '.local', 'share', 'antigravity', 'resources'));
  }

  let resourcesDir = '';
  for (const dir of candidates) {
    if (!dir) continue;
    if (rawFs.existsSync(path.join(dir, 'app.asar'))) {
      resourcesDir = dir;
      break;
    }
  }
  const asarPath = resourcesDir ? path.join(resourcesDir, 'app.asar') : '';
  const bakPath = resourcesDir ? path.join(resourcesDir, 'app.asar.bak') : '';
  return { resourcesDir, asarPath, bakPath };
}

function resolveHostExecutablePath({ resourcesDir = '', exePath = '' } = {}) {
  if (exePath && rawFs.existsSync(exePath)) return path.resolve(exePath);
  if (!resourcesDir) return '';
  const appRoot = path.dirname(path.resolve(resourcesDir));
  const cands = process.platform === 'win32'
    ? [path.join(appRoot, 'Antigravity.exe'), path.join(appRoot, 'antigravity.exe')]
    : process.platform === 'darwin'
      ? [path.join(appRoot, 'MacOS', 'Antigravity')]
      : [path.join(appRoot, 'antigravity'), path.join(appRoot, 'Antigravity')];
  return cands.find((p) => rawFs.existsSync(p)) || '';
}

/**
 * Inspect Electron executable fuses (index 4: EnableEmbeddedAsarIntegrityValidation) and ElectronAsar markers
 * by streaming in bounded 2MB chunks so large executables never blow memory.
 */
const _integrityCache = new Map();

function detectAsarIntegrityLock(opts = {}) {
  const exePath = resolveHostExecutablePath(opts);
  if (!exePath) {
    return {
      checked: false,
      exePath: '',
      fuseFound: false,
      integrityEnabled: false,
      hasElectronAsarResource: false,
      blocked: false,
    };
  }
  try {
    const st = rawFs.statSync(exePath);
    const cacheKey = `${exePath}|${st.mtimeMs}|${st.size}`;
    const hit = _integrityCache.get(cacheKey);
    if (hit) return { ...hit };
  } catch {}
  const fuseSentinelBuf = Buffer.from(ELECTRON_FUSE_SENTINEL, 'ascii');
  const peAsciiBuf = Buffer.from('ElectronAsar', 'ascii');
  const peUtf16Buf = Buffer.from('ElectronAsar', 'utf16le');

  let fuseFound = false;
  let integrityEnabled = false;
  let hasElectronAsarResource = false;

  const CHUNK_SIZE = 2 * 1024 * 1024;
  const OVERLAP = 128;
  const fd = rawFs.openSync(exePath, 'r');
  try {
    const stat = rawFs.fstatSync(fd);
    let pos = 0;
    let tail = Buffer.alloc(0);
    while (pos < stat.size) {
      const toRead = Math.min(CHUNK_SIZE, stat.size - pos);
      const readBuf = Buffer.alloc(toRead);
      const n = rawFs.readSync(fd, readBuf, 0, toRead, pos);
      if (n <= 0) break;
      const windowBuf = tail.length > 0 ? Buffer.concat([tail, readBuf.subarray(0, n)]) : readBuf.subarray(0, n);

      if (!hasElectronAsarResource) {
        if (windowBuf.indexOf(peAsciiBuf) !== -1 || windowBuf.indexOf(peUtf16Buf) !== -1) {
          hasElectronAsarResource = true;
        }
      }

      if (!fuseFound) {
        const idx = windowBuf.indexOf(fuseSentinelBuf);
        if (idx !== -1 && idx + fuseSentinelBuf.length + 7 <= windowBuf.length) {
          const fuseCount = windowBuf[idx + fuseSentinelBuf.length + 1];
          const integrityIdx = idx + fuseSentinelBuf.length + 2 + 4;
          if (fuseCount >= 5 && integrityIdx < windowBuf.length) {
            fuseFound = true;
            const flag = windowBuf[integrityIdx];
            integrityEnabled = flag === 0x31 || flag === 1;
          }
        }
      }

      pos += n;
      tail = n > OVERLAP ? Buffer.from(windowBuf.subarray(windowBuf.length - OVERLAP)) : Buffer.from(windowBuf);
    }
  } finally {
    rawFs.closeSync(fd);
  }

  const res = {
    checked: true,
    exePath,
    fuseFound,
    integrityEnabled,
    hasElectronAsarResource,
    blocked: Boolean(integrityEnabled),
  };
  try {
    const st = rawFs.statSync(exePath);
    if (_integrityCache.size >= 16) {
      const oldest = _integrityCache.keys().next().value;
      _integrityCache.delete(oldest);
    }
    _integrityCache.set(`${exePath}|${st.mtimeMs}|${st.size}`, res);
  } catch {}
  return res;
}

function resolveMainEntryPath(asarPath, preferredRel = 'dist/main.js') {
  if (AsarArchive.readFile(asarPath, preferredRel)) return preferredRel;
  try {
    const pkgBuf = AsarArchive.readFile(asarPath, 'package.json');
    if (pkgBuf) {
      const pkg = JSON.parse(pkgBuf.toString('utf8'));
      if (typeof pkg.main === 'string' && pkg.main.trim()) {
        const rel = pkg.main.trim().replace(/^\.\//, '').replace(/\\/g, '/');
        if (AsarArchive.readFile(asarPath, rel)) return rel;
      }
    }
  } catch {}
  return preferredRel;
}

function buildMainHostLoaderBlock() {
  const fn = function __agyToolsInstallMainHostLoader() {
    if (globalThis.__AGY_TOOLS_MAIN_LOADER_INSTALLED__) return;
    globalThis.__AGY_TOOLS_MAIN_LOADER_INSTALLED__ = true;

    const electron = require('electron');
    const fsMod = require('fs');
    const osMod = require('os');
    const pathMod = require('path');

    const { app, webContents } = electron || {};
    if (!app || !webContents) return;

    try {
      if (typeof app.isReady !== 'function' || !app.isReady()) {
        app.commandLine?.appendSwitch?.('autoplay-policy', 'no-user-gesture-required');
      }
    } catch {}

    const toolsRuntimeDir = pathMod.join(osMod.homedir(), '.antigravity-tools', 'runtime');
    const endpointFile = pathMod.join(toolsRuntimeDir, 'runtime-endpoint.json');

    const readEndpoint = () => {
      try {
        if (!fsMod.existsSync(endpointFile)) return null;
        const parsed = JSON.parse(fsMod.readFileSync(endpointFile, 'utf8'));
        if (parsed && typeof parsed.origin === 'string' && parsed.origin.startsWith('http://127.0.0.1:')) {
          return parsed;
        }
      } catch {}
      return null;
    };

    app.on('web-contents-created', (_ev, wc) => {
      try {
        wc.on('did-finish-load', () => {
          const ep = readEndpoint();
          if (!ep || !wc || wc.isDestroyed?.()) return;
          const u = String(wc.getURL?.() || '');
          if (!u || u.startsWith('devtools://')) return;
          try {
            wc.executeJavaScript(`window.__AGY_TOOLS_EP_HINT__ = ${JSON.stringify({ origin: ep.origin, token: ep.token || '' })};`, false).catch(() => {});
          } catch {}
        });
      } catch {}
    });
  };

  return [
    '',
    HOST_ASAR_MARK_START,
    '(() => {',
    '  try {',
    `    (${fn.toString()})();`,
    '  } catch (e) {}',
    '})();',
    HOST_ASAR_MARK_END,
    '',
  ].join('\n');
}

function isAntigravityProcessRunning() {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq Antigravity.exe', '/NH'], { encoding: 'utf8', timeout: 4000 });
      return /Antigravity\.exe/i.test(out);
    }
    const out = execFileSync('pgrep', ['-x', 'antigravity'], { encoding: 'utf8', timeout: 4000 });
    return Boolean(out.trim());
  } catch {
    return false;
  }
}

function getHostAsarStatus(opts = {}) {
  const { resourcesDir, asarPath, bakPath } = resolveAntigravityResources(opts);
  const integrity = detectAsarIntegrityLock({ resourcesDir, exePath: opts.exePath });
  if (!resourcesDir || !rawFs.existsSync(asarPath)) {
    return {
      ok: true,
      found: false,
      resourcesDir: '',
      asarPath: '',
      bakExists: false,
      patched: false,
      version: '',
      hasLocalization: false,
      hasMemeRenderer: false,
      lockedByRunningApp: false,
      integrity,
    };
  }
  const entryRel = resolveMainEntryPath(asarPath, opts.entryPath || 'dist/main.js');
  let patched = false;
  let hasLocalization = false;
  let hasMemeRenderer = false;
  try {
    const mainBuf = AsarArchive.readFile(asarPath, entryRel);
    const preloadBuf = AsarArchive.readFile(asarPath, 'dist/preload.js');
    const mainText = mainBuf ? mainBuf.toString('utf8') : '';
    const preloadText = preloadBuf ? preloadBuf.toString('utf8') : '';
    patched = mainText.includes(HOST_ASAR_MARK_START) && mainText.includes(HOST_ASAR_MARK_END);
    hasLocalization = mainText.includes('__ANTIGRAVITY_CHINESE_LOCALIZATION_START__') || preloadText.includes('__ANTIGRAVITY_CHINESE_LOCALIZATION_START__');
    hasMemeRenderer = mainText.includes('__ANTIGRAVITY_MEME_RENDERER_START__') || preloadText.includes('__ANTIGRAVITY_MEME_RENDERER_START__');
  } catch {}
  return {
    ok: true,
    found: true,
    resourcesDir,
    asarPath,
    entryRel,
    bakExists: rawFs.existsSync(bakPath),
    patched,
    version: patched ? HOST_ASAR_VERSION : '',
    hasLocalization,
    hasMemeRenderer,
    lockedByRunningApp: !opts.resourcesDir && !opts.skipProcessCheck ? isAntigravityProcessRunning() : false,
    integrity,
  };
}

function verifyPatchedAsarEntries(asarPath, expectedPatches) {
  AsarArchive.readHeader(asarPath);
  for (const [relPath, expectedContent] of Object.entries(expectedPatches)) {
    const actualBuf = AsarArchive.readFile(asarPath, relPath);
    const expectedBuf = Buffer.isBuffer(expectedContent) ? expectedContent : Buffer.from(String(expectedContent), 'utf8');
    if (!actualBuf || !actualBuf.equals(expectedBuf)) {
      throw new Error(`ASAR verification mismatch for entry: ${relPath}`);
    }
  }
}

function commitPatchedAsar(sourceAsar, targetAsar, filePatches, options = {}) {
  const pidTag = `${process.pid}.${Date.now()}`;
  const tmpAsar = `${targetAsar}.agy.tmp.${pidTag}`;
  const prevAsar = `${targetAsar}.agy.prev.${pidTag}`;
  let movedPrev = false;
  try {
    AsarArchive.patchArchive(sourceAsar, tmpAsar, filePatches);
    verifyPatchedAsarEntries(tmpAsar, filePatches);
    try {
      if (rawFs.existsSync(targetAsar)) {
        rawFs.renameSync(targetAsar, prevAsar);
        movedPrev = true;
      }
      if (options._failAfterStage || options._failBeforeSwapCommit) {
        throw new Error('Injected rollback fault after staging');
      }
      rawFs.renameSync(tmpAsar, targetAsar);
      if (movedPrev) {
        try {
          if (rawFs.existsSync(prevAsar)) rawFs.unlinkSync(prevAsar);
        } catch {}
        movedPrev = false;
      }
      return { written: true };
    } catch (err) {
      let rolledBack = false;
      if (movedPrev && rawFs.existsSync(prevAsar)) {
        try {
          if (rawFs.existsSync(targetAsar)) {
            try { rawFs.unlinkSync(targetAsar); } catch {}
          }
          rawFs.renameSync(prevAsar, targetAsar);
          movedPrev = false;
          rolledBack = true;
        } catch {
          try {
            rawFs.copyFileSync(prevAsar, targetAsar);
            try { rawFs.unlinkSync(prevAsar); } catch {}
            movedPrev = false;
            rolledBack = true;
          } catch {}
        }
      }
      if (err && (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES')) {
        return { written: false, locked: true, rolledBack, error: err.message || String(err) };
      }
      return { written: false, locked: false, rolledBack, error: err?.message || String(err) };
    }
  } catch (stageErr) {
    return { written: false, locked: false, rolledBack: false, error: stageErr?.message || String(stageErr) };
  } finally {
    try { if (rawFs.existsSync(tmpAsar)) rawFs.unlinkSync(tmpAsar); } catch {}
  }
}

function applyHostAsarPatch(opts = {}) {
  if (opts.confirmed !== true) {
    return {
      ok: false,
      requiresConfirmation: true,
      error: '安全门禁：修改 resources/app.asar 必须经过用户显式弹窗确认；未获确认已中止，请继续使用纯 CDP 模式。',
    };
  }

  const { resourcesDir, asarPath, bakPath } = resolveAntigravityResources(opts);
  if (!resourcesDir || !rawFs.existsSync(asarPath)) {
    return {
      ok: false,
      found: false,
      error: '未检测到 Antigravity 客户端 app.asar 目录，仅可使用 CDP 兼容模式。',
    };
  }

  const integrity = detectAsarIntegrityLock({ resourcesDir, exePath: opts.exePath });
  if (integrity.blocked && !opts.allowBypassIntegrityCheck) {
    return {
      ok: false,
      blockedByIntegrityLock: true,
      integrity,
      error: '检测到宿主启用了 Electron ASAR 完整性校验锁（EnableEmbeddedAsarIntegrityValidation），改写 app.asar 会导致启动校验失败；已阻止写入并建议继续使用纯 CDP 零侵入模式。',
      status: getHostAsarStatus(opts),
    };
  }

  const checkHostRunning = !opts.resourcesDir && !opts.skipProcessCheck;
  if (checkHostRunning && isAntigravityProcessRunning()) {
    return {
      ok: false,
      locked: true,
      error: 'Antigravity 正在运行中并占用 app.asar；本工具绝不强杀宿主进程，请手动关闭 Antigravity 后重试或继续使用纯 CDP 模式。',
      status: getHostAsarStatus(opts),
    };
  }

  if (!rawFs.existsSync(bakPath)) {
    rawFs.copyFileSync(asarPath, bakPath);
  }

  const entryRel = resolveMainEntryPath(asarPath, opts.entryPath || 'dist/main.js');
  const mainBuf = AsarArchive.readFile(asarPath, entryRel);
  if (!mainBuf) {
    return { ok: false, error: `app.asar 中未找到入口文件 ${entryRel}，已安全中止` };
  }
  const rawMain = mainBuf.toString('utf8');
  const cleaned = stripAsarMarkedBlock(rawMain, HOST_ASAR_MARK_START, HOST_ASAR_MARK_END).trimEnd();
  const nextMain = `${cleaned}\n${buildMainHostLoaderBlock()}`;
  new vm.Script(nextMain);

  const writeRes = commitPatchedAsar(asarPath, asarPath, { [entryRel]: nextMain }, {
    _failAfterStage: opts._failAfterStage,
    _failBeforeSwapCommit: opts._failBeforeSwapCommit,
  });
  if (!writeRes.written) {
    return {
      ok: false,
      locked: Boolean(writeRes.locked),
      rolledBack: Boolean(writeRes.rolledBack),
      error: writeRes.locked
        ? 'app.asar 当前被系统锁定，请先关闭 Antigravity 后重试。'
        : `写入 app.asar 失败并已安全回滚: ${writeRes.error}`,
      status: getHostAsarStatus(opts),
    };
  }

  return {
    ok: true,
    action: 'applied',
    entryRel,
    status: getHostAsarStatus(opts),
  };
}

function restoreHostAsarPatch(opts = {}) {
  const { resourcesDir, asarPath } = resolveAntigravityResources(opts);
  if (!resourcesDir || !rawFs.existsSync(asarPath)) {
    return { ok: false, found: false, error: '未检测到 Antigravity 客户端 app.asar 目录' };
  }

  const checkHostRunning = !opts.resourcesDir && !opts.skipProcessCheck;
  if (checkHostRunning && isAntigravityProcessRunning()) {
    return {
      ok: false,
      locked: true,
      error: 'Antigravity 正在运行中并占用 app.asar；请先手动关闭 Antigravity 后执行无损还原。',
      status: getHostAsarStatus(opts),
    };
  }

  const entryRel = resolveMainEntryPath(asarPath, opts.entryPath || 'dist/main.js');
  const mainBuf = AsarArchive.readFile(asarPath, entryRel);
  if (!mainBuf) {
    return { ok: false, error: `app.asar 中未找到 ${entryRel}` };
  }
  const rawMain = mainBuf.toString('utf8');
  const nextMain = stripAsarMarkedBlock(rawMain, HOST_ASAR_MARK_START, HOST_ASAR_MARK_END);
  if (nextMain === rawMain) {
    return { ok: true, action: 'noop', entryRel, status: getHostAsarStatus(opts) };
  }
  new vm.Script(nextMain);

  const writeRes = commitPatchedAsar(asarPath, asarPath, { [entryRel]: nextMain });
  if (!writeRes.written) {
    return {
      ok: false,
      locked: Boolean(writeRes.locked),
      rolledBack: Boolean(writeRes.rolledBack),
      error: writeRes.error || '还原 app.asar 失败',
      status: getHostAsarStatus(opts),
    };
  }

  return { ok: true, action: 'restored', entryRel, status: getHostAsarStatus(opts) };
}

module.exports = {
  HOST_ASAR_MARK_START,
  HOST_ASAR_MARK_END,
  HOST_ASAR_VERSION,
  ELECTRON_FUSE_SENTINEL,
  ASAR_INTEGRITY_BLOCK_SIZE,
  computeAsarIntegrity,
  rawFs,
  stripAsarMarkedBlock,
  AsarArchive,
  getDefaultRuntimeEndpointPath,
  resolveAntigravityResources,
  resolveHostExecutablePath,
  detectAsarIntegrityLock,
  resolveMainEntryPath,
  buildMainHostLoaderBlock,
  isAntigravityProcessRunning,
  commitPatchedAsar,
  getHostAsarStatus,
  applyHostAsarPatch,
  restoreHostAsarPatch,
};
