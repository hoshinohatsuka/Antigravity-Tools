/**
 * Hardened loopback TCP NDJSON bridge (default 127.0.0.1:47326).
 * Security properties:
 * - CSPRNG 64-hex token validated against /^[0-9a-f]{64}$/ and constant-time compared (`timingSafeEqual`).
 * - Hard connection cap MAX_CONNECTIONS = 32 (excess sockets destroyed immediately).
 * - Per-socket 64 KiB line bound; rejects raw HTTP/CSRF headers (`GET `, `POST `, etc.).
 * - Single-read parser (no peek+read TOCTOU race).
 * - Fail-safe `pass` reply on PermissionRequest when overlay is DND/hidden/unready or timed out (NEVER `allow`).
 * - Supports `desk_ready` state replay and `injectLocalEvent()` for zero-invasive Antigravity telemetry.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const DEFAULT_PORT = 47326;
const MAX_CONNECTIONS = 32;
const MAX_LINE_BYTES = 64 * 1024;
const IDLE_READ_TIMEOUT_MS = 5_000;
const PERMISSION_TIMEOUT_MS = 590_000;
const TOKEN_RE = /^[0-9a-f]{64}$/;

function isValidHexToken(tok) {
  return typeof tok === 'string' && TOKEN_RE.test(tok);
}

function timingSafeTokenEqual(provided, expected) {
  if (!isValidHexToken(provided) || !isValidHexToken(expected)) return false;
  return crypto.timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expected, 'utf8'));
}

function loadOrCreateBridgeToken(tokenFilePath) {
  fs.mkdirSync(path.dirname(tokenFilePath), { recursive: true });
  try {
    const st = fs.lstatSync(tokenFilePath);
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing symlink bridge token file: ${tokenFilePath}`);
    }
    const existing = fs.readFileSync(tokenFilePath, 'utf8').trim();
    if (isValidHexToken(existing)) return existing;
  } catch (err) {
    if (err && /symlink/i.test(String(err.message))) throw err;
  }
  const fresh = crypto.randomBytes(32).toString('hex');
  const tmp = `${tokenFilePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, `${fresh}\n`, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, tokenFilePath);
  return fresh;
}

class TcpBridgeServer {
  constructor(options = {}) {
    this.port = Number.isInteger(options.port) && options.port >= 0 ? options.port : DEFAULT_PORT;
    this.tokenFilePath = options.tokenFilePath || null;
    this.token = isValidHexToken(options.token)
      ? options.token
      : this.tokenFilePath
        ? loadOrCreateBridgeToken(this.tokenFilePath)
        : crypto.randomBytes(32).toString('hex');
    this.maxConnections = Number.isInteger(options.maxConnections) ? options.maxConnections : MAX_CONNECTIONS;
    this.onEvent = options.onEvent || (() => {});
    this.onPermission = options.onPermission || (() => {});
    this.onPermissionGone = options.onPermissionGone || (() => {});
    this.resolveWindow = options.resolveWindow || (async () => 0);

    this.server = null;
    this.actualPort = 0;
    this.bridgeError = null;
    this.lastEventAt = 0;
    this.overlayReady = false;
    this.hidden = false;
    this.sockets = new Set();
    this.pendingPermissions = new Map();
    this.nextPermId = 1;
    this.recentEvents = [];
  }

  setOverlayState({ ready, hidden } = {}) {
    if (typeof ready === 'boolean') this.overlayReady = ready;
    if (typeof hidden === 'boolean') {
      this.hidden = hidden;
      if (this.hidden) {
        this.passAllPermissions();
      }
    }
    if (this.overlayReady && !this.hidden) {
      this.replayReadyState();
    }
  }

  replayReadyState() {
    for (const ev of this.recentEvents) {
      try {
        this.onEvent(ev);
      } catch {}
    }
    for (const entry of this.pendingPermissions.values()) {
      try {
        this.onPermission(entry.payload);
      } catch {}
    }
  }

  passAllPermissions() {
    for (const id of [...this.pendingPermissions.keys()]) {
      this.decidePermission(id, 'pass');
    }
  }

  /** Local zero-invasive telemetry injection (bypasses socket/token for trusted main process) */
  injectLocalEvent(msg) {
    if (!msg || typeof msg.event !== 'string') return;
    const ev = {
      ...msg,
      provider: msg.provider || 'agy',
      t: Number.isFinite(msg.t) ? msg.t : Date.now(),
    };
    this.lastEventAt = Date.now();
    this._recordEvent(ev);
    if (this.overlayReady) {
      this.onEvent(ev);
    }
  }

  _recordEvent(ev) {
    if (ev.event === 'SessionEnd' || ev.event === 'Stop' || ev.event === 'Interrupt' || ev.event === 'StopFailure') {
      this.recentEvents = this.recentEvents.filter((x) => x.session_id !== ev.session_id);
      return;
    }
    this.recentEvents = this.recentEvents.filter((x) => x.session_id !== ev.session_id).slice(-15);
    this.recentEvents.push(ev);
  }

  decidePermission(id, behavior) {
    const entry = this.pendingPermissions.get(id);
    if (!entry) return false;
    this.pendingPermissions.delete(id);
    clearTimeout(entry.timer);
    if (behavior === 'allow' || behavior === 'deny') {
      const reply = JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PermissionRequest',
          decision: { behavior },
        },
      });
      try {
        if (!entry.socket.destroyed) entry.socket.end(`${reply}\n`);
      } catch {}
    } else {
      // Fail-safe pass: empty line + close socket so waiting hook falls back to CLI/UI rules
      try {
        if (!entry.socket.destroyed) entry.socket.end('\n');
      } catch {}
    }
    return true;
  }

  start() {
    if (this.server) return Promise.resolve({ port: this.actualPort, error: this.bridgeError });
    return new Promise((resolve) => {
      const srv = net.createServer((sock) => this._handleSocket(sock));
      srv.on('error', (err) => {
        this.bridgeError = String(err?.message || err);
        this.actualPort = 0;
        resolve({ port: 0, error: this.bridgeError });
      });
      srv.listen(this.port, '127.0.0.1', () => {
        const addr = srv.address();
        this.actualPort = typeof addr === 'object' && addr ? addr.port : this.port;
        this.bridgeError = null;
        this.server = srv;
        resolve({ port: this.actualPort, error: null });
      });
    });
  }

  stop() {
    this.passAllPermissions();
    for (const sock of this.sockets) {
      try {
        sock.destroy();
      } catch {}
    }
    this.sockets.clear();
    if (!this.server) return Promise.resolve();
    const srv = this.server;
    this.server = null;
    this.actualPort = 0;
    return new Promise((resolve) => {
      srv.close(() => resolve());
    });
  }

  _handleSocket(sock) {
    if (this.sockets.size >= this.maxConnections) {
      sock.destroy();
      return;
    }
    this.sockets.add(sock);
    sock.setNoDelay(true);
    sock.setTimeout(IDLE_READ_TIMEOUT_MS, () => {
      sock.destroy();
    });

    let buf = Buffer.alloc(0);
    let handled = false;
    let permId = null;

    const cleanup = () => {
      this.sockets.delete(sock);
      if (permId !== null && this.pendingPermissions.has(permId)) {
        this.pendingPermissions.delete(permId);
        try {
          this.onPermissionGone({ id: permId });
        } catch {}
      }
    };
    sock.on('close', cleanup);
    sock.on('error', () => {});

    sock.on('data', (chunk) => {
      if (handled) return;
      if (buf.length + chunk.length > MAX_LINE_BYTES) {
        sock.destroy();
        return;
      }
      buf = Buffer.concat([buf, chunk]);
      const nl = buf.indexOf(0x0a);
      if (nl < 0) return;
      handled = true;
      const line = buf.subarray(0, nl).toString('utf8').replace(/\r$/, '');
      if (!line || /^(?:GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH)\s+\//i.test(line)) {
        sock.destroy();
        return;
      }
      void this._handleMessage(line, sock, (assignedId) => {
        permId = assignedId;
      });
    });
  }

  async _handleMessage(line, sock, setPermId) {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      sock.destroy();
      return;
    }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
      sock.destroy();
      return;
    }
    if (!timingSafeTokenEqual(msg.token, this.token)) {
      sock.destroy();
      return;
    }
    if (typeof msg.event !== 'string' || !msg.event) {
      sock.end('ok\n');
      return;
    }

    const { token: _drop, ancestors, ...rest } = msg;
    const ev = {
      ...rest,
      provider: rest.provider || 'claude',
      session_id: String(rest.session_id || '?'),
      cwd: String(rest.cwd || ''),
      t: Number.isFinite(rest.t) ? rest.t : Date.now(),
    };

    if (!ev.window && Array.isArray(ancestors) && ancestors.length > 0) {
      try {
        const hwnd = await this.resolveWindow(ancestors.filter((n) => Number.isInteger(n) && n > 0));
        if (hwnd > 0) ev.window = hwnd;
      } catch {}
    }

    this.lastEventAt = Date.now();
    this._recordEvent(ev);

    if (ev.event === 'PermissionRequest') {
      if (this.hidden || !this.overlayReady) {
        // Hidden / DND / overlay not mounted -> fail-safe pass immediately!
        if (!sock.destroyed) sock.end('\n');
        return;
      }
      const id = this.nextPermId++;
      setPermId(id);
      const payload = { ...ev, id };
      sock.setTimeout(PERMISSION_TIMEOUT_MS + 5_000, () => {
        this.decidePermission(id, 'pass');
      });
      const timer = setTimeout(() => {
        if (this.decidePermission(id, 'pass')) {
          try {
            this.onPermissionGone({ id });
          } catch {}
        }
      }, PERMISSION_TIMEOUT_MS);
      this.pendingPermissions.set(id, { id, socket: sock, payload, timer });
      try {
        this.onPermission(payload);
      } catch {
        this.decidePermission(id, 'pass');
      }
      return;
    }

    if (this.overlayReady) {
      try {
        this.onEvent(ev);
      } catch {}
    }
    if (!sock.destroyed) sock.end('ok\n');
  }
}

module.exports = {
  DEFAULT_PORT,
  MAX_CONNECTIONS,
  MAX_LINE_BYTES,
  TOKEN_RE,
  isValidHexToken,
  timingSafeTokenEqual,
  loadOrCreateBridgeToken,
  TcpBridgeServer,
};
