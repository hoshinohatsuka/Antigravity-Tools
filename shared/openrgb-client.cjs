/**
 * Universe 8: Zero-Dependency OpenRGB SDK Binary TCP Protocol Client (127.0.0.1:6742).
 * Syncs mechanical keyboards & desk lightstrips to Agent states (thinking / idle / error / success),
 * with silent zero-error fallback when OpenRGB SDK Server is not running.
 */

const net = require("node:net");

const ORGB_MAGIC = Buffer.from("ORGB", "ascii");
const PKT_REQUEST_CONTROLLER_COUNT = 0;
const PKT_REQUEST_CONTROLLER_DATA = 1;
const PKT_SET_CLIENT_NAME = 50;
const PKT_RGBCONTROLLER_UPDATELEDS = 1050;

const PHASE_PALETTE = {
  thinking: { r: 0xa8, g: 0x55, b: 0xf7, hex: "#a855f7", label: "⚡ 星瞳紫脉冲" },
  idle: { r: 0x38, g: 0xbd, b: 0xf8, hex: "#38bdf8", label: "💤 星舰冰蓝呼吸" },
  error: { r: 0xef, g: 0x44, b: 0x44, hex: "#ef4444", label: "🚨 红线故障闪烁" },
  critical: { r: 0xf4, g: 0x3f, b: 0x5e, hex: "#f43f5e", label: "🚨 上下文红线预警" },
  success: { r: 0x34, g: 0xd3, b: 0x99, hex: "#34d399", label: "🎉 全绿通关波浪" },
  offline: { r: 0x63, g: 0x66, b: 0xf1, hex: "#6366f1", label: "🌙 静默星云待机" },
};

function buildOrgbPacket(devIdx, pktId, payload = Buffer.alloc(0)) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload || []);
  const header = Buffer.alloc(16);
  ORGB_MAGIC.copy(header, 0);
  header.writeUInt32LE(devIdx >>> 0, 4);
  header.writeUInt32LE(pktId >>> 0, 8);
  header.writeUInt32LE(body.length >>> 0, 12);
  return body.length ? Buffer.concat([header, body]) : header;
}

function buildUpdateLedsPayload(r, g, b, ledCount = 104) {
  const count = Math.max(1, Math.min(512, Number(ledCount || 104)));
  const totalBytes = 4 + 2 + count * 4;
  const buf = Buffer.alloc(totalBytes);
  buf.writeUInt32LE(totalBytes, 0);
  buf.writeUInt16LE(count, 4);
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 4;
    buf[off] = r & 0xff;
    buf[off + 1] = g & 0xff;
    buf[off + 2] = b & 0xff;
    buf[off + 3] = 0x00;
  }
  return buf;
}

class OpenRgbClient {
  constructor(options = {}) {
    this.host = options.host || "127.0.0.1";
    this.port = Number(options.port || 6742);
    this.enabled = false;
    this.connected = false;
    this.controllerCount = 0;
    this.currentPhase = "idle";
    this._socket = null;
    this._rxBuf = Buffer.alloc(0);
    this._ledCounts = new Map();
  }

  getStatus() {
    const col = PHASE_PALETTE[this.currentPhase] || PHASE_PALETTE.idle;
    return {
      enabled: this.enabled,
      connected: this.connected,
      port: this.port,
      controllerCount: this.controllerCount,
      phase: this.currentPhase,
      currentHex: col.hex,
      modeLabel: col.label,
    };
  }

  setPort(port) {
    const next = Math.max(1024, Math.min(65535, Math.round(Number(port || 6742))));
    if (next === this.port) return;
    this.port = next;
    if (this.enabled) {
      this._disconnect();
      this._connect().catch(() => {});
    }
  }

  async setEnabled(nextVal) {
    this.enabled = Boolean(nextVal);
    if (!this.enabled) {
      this._disconnect();
      return this.getStatus();
    }
    await this._connect();
    return this.getStatus();
  }

  _disconnect() {
    this.connected = false;
    this.controllerCount = 0;
    this._rxBuf = Buffer.alloc(0);
    if (this._socket) {
      try { this._socket.destroy(); } catch {}
      this._socket = null;
    }
  }

  _connect() {
    if (this.connected && this._socket && !this._socket.destroyed) {
      return Promise.resolve(true);
    }
    this._disconnect();
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      const sock = new net.Socket();
      this._socket = sock;
      sock.setTimeout(700);

      sock.once("connect", () => {
        this.connected = true;
        sock.setTimeout(0);
        // Register client name + query controller count
        sock.write(buildOrgbPacket(0, PKT_SET_CLIENT_NAME, Buffer.from("Antigravity-tools\0", "ascii")));
        sock.write(buildOrgbPacket(0, PKT_REQUEST_CONTROLLER_COUNT, Buffer.alloc(0)));
        done(true);
      });

      sock.on("data", (chunk) => {
        this._rxBuf = Buffer.concat([this._rxBuf, chunk]);
        while (this._rxBuf.length >= 16) {
          const magic = this._rxBuf.subarray(0, 4).toString("ascii");
          if (magic !== "ORGB") {
            this._rxBuf = Buffer.alloc(0);
            break;
          }
          const devIdx = this._rxBuf.readUInt32LE(4);
          const pktId = this._rxBuf.readUInt32LE(8);
          const len = this._rxBuf.readUInt32LE(12);
          if (this._rxBuf.length < 16 + len) break;
          const payload = this._rxBuf.subarray(16, 16 + len);
          this._rxBuf = this._rxBuf.subarray(16 + len);

          if (pktId === PKT_REQUEST_CONTROLLER_COUNT && payload.length >= 4) {
            this.controllerCount = Math.min(16, payload.readUInt32LE(0));
            for (let i = 0; i < this.controllerCount; i++) {
              sock.write(buildOrgbPacket(i, PKT_REQUEST_CONTROLLER_DATA, Buffer.alloc(0)));
            }
            this._pushCurrentColor();
          } else if (pktId === PKT_REQUEST_CONTROLLER_DATA && payload.length >= 6) {
            // Lightweight LED count hint (falls back safely to 104 standard full-size keyboard LEDs)
            const hint = payload.readUInt16LE(4);
            this._ledCounts.set(devIdx, hint > 0 && hint <= 512 ? hint : 104);
            this._pushCurrentColor(devIdx);
          }
        }
      });

      sock.on("timeout", () => {
        this._disconnect();
        done(false);
      });
      sock.on("error", () => {
        this._disconnect();
        done(false);
      });
      sock.on("close", () => {
        this.connected = false;
      });

      try {
        sock.connect(this.port, this.host);
      } catch {
        this._disconnect();
        done(false);
      }
    });
  }

  _pushCurrentColor(onlyIdx = null) {
    if (!this.connected || !this._socket || this._socket.destroyed) return;
    const col = PHASE_PALETTE[this.currentPhase] || PHASE_PALETTE.idle;
    const total = Math.max(1, this.controllerCount);
    for (let i = 0; i < total; i++) {
      if (onlyIdx !== null && i !== onlyIdx) continue;
      const leds = this._ledCounts.get(i) || 104;
      const pkt = buildOrgbPacket(i, PKT_RGBCONTROLLER_UPDATELEDS, buildUpdateLedsPayload(col.r, col.g, col.b, leds));
      try { this._socket.write(pkt); } catch {}
    }
  }

  async setPhase(phase) {
    const clean = PHASE_PALETTE[phase] ? phase : "idle";
    this.currentPhase = clean;
    if (!this.enabled) return this.getStatus();
    if (!this.connected) {
      await this._connect();
    }
    this._pushCurrentColor();
    return this.getStatus();
  }

  stop() {
    this.enabled = false;
    this._disconnect();
  }
}

module.exports = {
  PHASE_PALETTE,
  buildOrgbPacket,
  buildUpdateLedsPayload,
  OpenRgbClient,
};
