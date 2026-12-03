const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

function isLoopbackHost(hostHeader) {
  const h = String(hostHeader || '').trim();
  return !h || /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(h);
}

class LoopbackMediaServer {
  constructor() {
    this.token = crypto.randomBytes(24).toString('hex');
    this.entries = new Map();
    this.byPath = new Map();
    this.server = null;
    this.port = 0;
  }

  register(filePath, mime) {
    const abs = path.resolve(String(filePath || ''));
    const key = process.platform === 'win32' ? abs.toLowerCase() : abs;
    const existingId = this.byPath.get(key);
    if (existingId) {
      const entry = this.entries.get(existingId);
      if (entry) {
        entry.mime = mime;
        return existingId;
      }
    }
    const id = crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
    this.byPath.set(key, id);
    this.entries.set(id, { filePath: abs, mime });
    return id;
  }

  urlFor(filePath, mime, versionTag = '') {
    if (!this.port) return null;
    const id = this.register(filePath, mime);
    const suffix = versionTag ? `?v=${encodeURIComponent(String(versionTag))}` : '';
    return `http://127.0.0.1:${this.port}/media/${this.token}/${id}${suffix}`;
  }

  async start() {
    if (this.server) return this.port;
    this.server = http.createServer((req, res) => this._handle(req, res));
    await new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(0, '127.0.0.1', () => {
        const addr = this.server.address();
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
    return this.port;
  }

  _handle(req, res) {
    try {
      if (!isLoopbackHost(req.headers.host)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }
      if (!['GET', 'HEAD'].includes(req.method || '')) {
        res.writeHead(405, { 'Content-Type': 'text/plain' });
        res.end('Method Not Allowed');
        return;
      }

      const url = new URL(req.url || '/', `http://127.0.0.1:${this.port || 80}`);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length !== 3 || parts[0] !== 'media' || parts[1] !== this.token) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }

      const entry = this.entries.get(parts[2]);
      if (!entry) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }

      let stat;
      try {
        stat = fs.statSync(entry.filePath);
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }
      if (!stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }

      const total = stat.size;
      const baseHeaders = {
        'Content-Type': entry.mime || 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      };

      const rangeHeader = req.headers.range;
      if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
        const [, rawStart, rawEnd] = rangeHeader.trim().match(/^bytes=(\d*)-(\d*)$/i) || [];
        let start = rawStart ? Number(rawStart) : 0;
        let end = rawEnd ? Number(rawEnd) : total - 1;
        if (!rawStart && rawEnd) {
          const suffixLen = Number(rawEnd);
          start = Math.max(0, total - suffixLen);
          end = total - 1;
        }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
          res.writeHead(416, { 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        end = Math.min(end, total - 1);
        const chunkLen = end - start + 1;
        res.writeHead(206, {
          ...baseHeaders,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Content-Length': chunkLen,
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        const stream = fs.createReadStream(entry.filePath, { start, end });
        stream.on('error', () => { if (!res.writableEnded) res.destroy(); });
        stream.pipe(res);
        return;
      }

      res.writeHead(200, {
        ...baseHeaders,
        'Content-Length': total,
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(entry.filePath);
      stream.on('error', () => { if (!res.writableEnded) res.destroy(); });
      stream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
      }
      if (!res.writableEnded) res.end();
    }
  }

  async close() {
    if (!this.server) return;
    const srv = this.server;
    this.server = null;
    this.port = 0;
    try { srv.closeAllConnections?.(); } catch {}
    await new Promise((resolve) => srv.close(() => resolve()));
  }
}

module.exports = { LoopbackMediaServer };
