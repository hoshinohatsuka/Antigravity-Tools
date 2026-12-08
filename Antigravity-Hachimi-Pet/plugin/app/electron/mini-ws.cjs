const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const DEFAULT_MAX_PAYLOAD = 4 * 1024 * 1024; // 4 MiB

class MiniWsClient extends EventEmitter {
  constructor(socket, { maxPayload = DEFAULT_MAX_PAYLOAD } = {}) {
    super();
    this.socket = socket;
    this.readyState = 1; // OPEN
    this._buf = Buffer.alloc(0);
    this._maxPayload = Number.isFinite(Number(maxPayload)) && Number(maxPayload) > 0
      ? Number(maxPayload)
      : DEFAULT_MAX_PAYLOAD;
    this._fragChunks = [];
    this._fragBytes = 0;

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => {
      this.readyState = 3;
      this._fragChunks = [];
      this._fragBytes = 0;
      this.emit('close');
    });
    socket.on('error', () => {
      this.readyState = 3;
      this._fragChunks = [];
      this._fragBytes = 0;
      try { socket.destroy(); } catch { /* ignore */ }
    });
  }

  send(data) {
    if (this.readyState !== 1 || this.socket.destroyed) return;
    const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
    const len = payload.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x81; // FIN + text frame
      header[1] = len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x81;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x81;
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    try {
      this.socket.write(Buffer.concat([header, payload]));
    } catch {
      this.readyState = 3;
    }
  }

  _sendControl(opcode, payload = Buffer.alloc(0)) {
    if (this.socket.destroyed) return;
    const capped = payload.length > 125 ? payload.subarray(0, 125) : payload;
    const header = Buffer.from([0x80 | opcode, capped.length & 0x7f]);
    try { this.socket.write(Buffer.concat([header, capped])); } catch { /* ignore */ }
  }

  close(code = 1000, reason = '') {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this._fragChunks = [];
    this._fragBytes = 0;
    let payload = Buffer.alloc(0);
    if (Number.isInteger(code) && code >= 1000 && code <= 4999) {
      const reasonBuf = reason ? Buffer.from(String(reason), 'utf8').subarray(0, 123) : Buffer.alloc(0);
      payload = Buffer.alloc(2 + reasonBuf.length);
      payload.writeUInt16BE(code, 0);
      if (reasonBuf.length > 0) reasonBuf.copy(payload, 2);
    }
    this._sendControl(0x08, payload);
    try { this.socket.end(); } catch { /* ignore */ }
  }

  _onData(chunk) {
    if (this.readyState !== 1) return;
    if (this._buf.length + chunk.length > this._maxPayload + 65536) {
      this.close(1009, 'Frame buffer exceeded');
      try { this.socket.destroy(); } catch { /* ignore */ }
      return;
    }
    this._buf = Buffer.concat([this._buf, chunk]);
    while (this._buf.length >= 2 && this.readyState === 1) {
      const b0 = this._buf[0];
      const b1 = this._buf[1];
      const fin = (b0 & 0x80) !== 0;
      const rsv = b0 & 0x70;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;

      if (rsv !== 0 || !masked) {
        this.close(1002, 'Protocol error');
        try { this.socket.destroy(); } catch { /* ignore */ }
        return;
      }

      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this._buf.length < 4) return;
        payloadLen = this._buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this._buf.length < 10) return;
        const bigLen = this._buf.readBigUInt64BE(2);
        if (bigLen > BigInt(this._maxPayload)) {
          this.close(1009, 'Payload too large');
          try { this.socket.destroy(); } catch { /* ignore */ }
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      const isControl = (opcode & 0x08) !== 0;
      if (isControl && (!fin || payloadLen > 125)) {
        this.close(1002, 'Invalid control frame');
        try { this.socket.destroy(); } catch { /* ignore */ }
        return;
      }
      if (payloadLen > this._maxPayload) {
        this.close(1009, 'Payload too large');
        try { this.socket.destroy(); } catch { /* ignore */ }
        return;
      }

      const maskLen = 4;
      if (this._buf.length < offset + maskLen + payloadLen) return;

      const maskKey = this._buf.subarray(offset, offset + 4);
      offset += maskLen;
      const body = Buffer.from(this._buf.subarray(offset, offset + payloadLen));
      this._buf = this._buf.subarray(offset + payloadLen);

      for (let i = 0; i < body.length; i++) {
        body[i] ^= maskKey[i & 3];
      }

      if (opcode === 0x08) {
        const closeCode = body.length >= 2 ? body.readUInt16BE(0) : 1000;
        this.close(closeCode >= 1000 && closeCode <= 4999 ? closeCode : 1000);
        return;
      }
      if (opcode === 0x09) {
        this._sendControl(0x0a, body);
        continue;
      }
      if (opcode === 0x0a) {
        continue;
      }
      if (opcode === 0x01 || opcode === 0x02) {
        if (this._fragChunks.length > 0) {
          this.close(1002, 'Unexpected new frame before continuation finished');
          try { this.socket.destroy(); } catch { /* ignore */ }
          return;
        }
        if (fin) {
          this.emit('message', body);
        } else {
          this._fragChunks = [body];
          this._fragBytes = body.length;
        }
        continue;
      }
      if (opcode === 0x00) {
        if (this._fragChunks.length === 0) {
          this.close(1002, 'Unexpected continuation frame');
          try { this.socket.destroy(); } catch { /* ignore */ }
          return;
        }
        if (this._fragBytes + body.length > this._maxPayload) {
          this.close(1009, 'Fragmented message too large');
          try { this.socket.destroy(); } catch { /* ignore */ }
          return;
        }
        this._fragChunks.push(body);
        this._fragBytes += body.length;
        if (fin) {
          const full = Buffer.concat(this._fragChunks, this._fragBytes);
          this._fragChunks = [];
          this._fragBytes = 0;
          this.emit('message', full);
        }
        continue;
      }

      this.close(1002, 'Unsupported opcode');
      try { this.socket.destroy(); } catch { /* ignore */ }
      return;
    }
  }
}

/**
 * Zero-dependency RFC6455 WebSocketServer drop-in replacement for `ws`.
 */
class WebSocketServer extends EventEmitter {
  constructor({ server, verifyClient, maxPayload = DEFAULT_MAX_PAYLOAD } = {}) {
    super();
    this.clients = new Set();
    this.verifyClient = typeof verifyClient === 'function' ? verifyClient : null;
    this.maxPayload = maxPayload;
    if (server) {
      server.on('upgrade', (req, socket) => this._handleUpgrade(req, socket));
    }
  }

  _handleUpgrade(req, socket) {
    if (this.verifyClient && !this.verifyClient(req)) {
      try { socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); } catch {}
      socket.destroy();
      return;
    }
    const upgradeHdr = String(req.headers.upgrade || '').trim().toLowerCase();
    const connHdr = String(req.headers.connection || '');
    const versionHdr = String(req.headers['sec-websocket-version'] || '').trim();
    const key = String(req.headers['sec-websocket-key'] || '').trim();
    if (upgradeHdr !== 'websocket' || !/\bupgrade\b/i.test(connHdr) || versionHdr !== '13' || !key) {
      try { socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); } catch {}
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ];
    socket.write(headers.join('\r\n'));

    const client = new MiniWsClient(socket, { maxPayload: this.maxPayload });
    this.clients.add(client);
    client.on('close', () => this.clients.delete(client));
    this.emit('connection', client, req);
  }

  close() {
    for (const c of this.clients) {
      c.close();
    }
    this.clients.clear();
  }
}

module.exports = { WebSocketServer, MiniWsClient, DEFAULT_MAX_PAYLOAD };
