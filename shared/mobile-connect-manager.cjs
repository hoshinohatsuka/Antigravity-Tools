/**
 * @file Antigravity-tools · Mobile Bridge Listener & SSH Reverse Relay Manager (zero external dependencies, CommonJS).
 * Adapted from AEmbers/gemineko-hive (`src/sidecar/mobile-connect-manager.mjs`) under MIT License.
 * Default OFF (`bridgeEnabled: false`) so zero network ports bind unless explicitly enabled by the user.
 */

const { execFile: execFileCb, spawn: spawnChild } = require('node:child_process');
const { createHash, generateKeyPairSync } = require('node:crypto');
const fs = require('node:fs');
const { createServer: createHttpServer } = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');

const execFileAsyncDefault = promisify(execFileCb);

const DEFAULT_BRIDGE_PORT = 28016;
const MOBILE_CONNECT_CONFIG_FILE = 'mobile-connect-config.json';
const RELAY_CONFIG_FILE = 'mobile-relay-config.json';
const RELAY_KEY_FILE = 'relay_mobile_ed25519';
const RELAY_KNOWN_HOSTS_FILE = 'relay_known_hosts';
const WINDOWS_DAEMON_TASK_NAME = 'AntigravityToolsDesktopBridge';

const HOST_VALID_RE = /^[a-zA-Z0-9._:\-[\]]{1,253}$/;
const USERNAME_VALID_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const FINGERPRINT_VALID_RE = /^SHA256:[A-Za-z0-9+/=]{16,128}$/;

function writeFileAtomic(filePath, content, mode = 0o600) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode });
  try {
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES')) {
      fs.writeFileSync(filePath, content, { encoding: 'utf8', mode });
      try { fs.unlinkSync(tmpPath); } catch {}
      return;
    }
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

function clampPort(rawPort, fallback, { min = 1024, allowZero = false } = {}) {
  const n = Number.parseInt(String(rawPort ?? ''), 10);
  if (allowZero && n === 0) return 0;
  if (!Number.isFinite(n) || n < min || n > 65535) return fallback;
  return n;
}

function isValidRelayHost(rawHost) {
  const host = String(rawHost || '').trim();
  if (!host || host.startsWith('-')) return false;
  return HOST_VALID_RE.test(host);
}

function isValidRelayUsername(rawUser) {
  const user = String(rawUser || '').trim();
  if (!user || user.startsWith('-')) return false;
  return USERNAME_VALID_RE.test(user);
}

function isValidHostFingerprint(rawFp) {
  const fp = String(rawFp || '').trim();
  if (!fp) return true;
  return FINGERPRINT_VALID_RE.test(fp);
}

function parseSshPublicKeyLine(rawLine) {
  const line = String(rawLine || '').trim();
  if (!line || line.startsWith('#')) return null;
  const parts = line.split(/\s+/);
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (/^(?:ssh-(?:ed25519|rsa|dss)|ecdsa-sha2-|sk-ssh-)/.test(parts[i])) {
      return {
        keyType: parts[i],
        base64Key: parts[i + 1],
      };
    }
  }
  return null;
}

function computeSshKeySha256Fingerprint(rawLine) {
  const parsed = parseSshPublicKeyLine(rawLine);
  if (!parsed || !parsed.base64Key) return '';
  let wire;
  try {
    wire = Buffer.from(parsed.base64Key, 'base64');
  } catch {
    return '';
  }
  if (!wire || wire.length < 16) return '';
  if (wire.toString('base64').replace(/=+$/, '') !== parsed.base64Key.replace(/=+$/, '')) {
    return '';
  }
  const digest = createHash('sha256').update(wire).digest('base64').replace(/=+$/, '');
  return `SHA256:${digest}`;
}

function formatKnownHostsHostToken(host, port = 22) {
  const cleanHost = String(host || '').trim();
  const cleanPort = clampPort(port, 22, { min: 1 });
  return cleanPort === 22 ? cleanHost : `[${cleanHost}]:${cleanPort}`;
}

function buildServerDeployCommand({ publicKey, remotePort = DEFAULT_BRIDGE_PORT } = {}) {
  const cleanKey = String(publicKey || '').replace(/[\r\n]+/g, ' ').trim();
  const port = clampPort(remotePort, DEFAULT_BRIDGE_PORT, { min: 1 });
  if (!cleanKey) return '';
  const escapedKey = cleanKey.replace(/'/g, `'\\''`);
  return `mkdir -p ~/.ssh && chmod 700 ~/.ssh && echo 'restrict,port-forwarding,permitopen="127.0.0.1:${port}" ${escapedKey}' >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys`;
}

function discoverLanIpv4List(getNetworkInterfaces = os.networkInterfaces) {
  const real = [];
  const fallback = [];
  const seen = new Set();
  let ifaces = {};
  try {
    ifaces = getNetworkInterfaces() || {};
  } catch {
    return real;
  }
  const virtualNameRe = /(singbox|tun\d*|tap\d*|vethernet|wsl|hyper-v|virtualbox|vmware|vbox|docker|tailscale|wireguard|wg\d+|clash|mihomo|utun|zerotier|loopback)/i;
  for (const [ifaceName, entries] of Object.entries(ifaces)) {
    if (!Array.isArray(entries)) continue;
    const isVirtualIface = virtualNameRe.test(String(ifaceName || ''));
    for (const item of entries) {
      if (!item || item.internal) continue;
      const isV4 = item.family === 'IPv4' || item.family === 4;
      if (!isV4 || !item.address) continue;
      const addr = String(item.address).trim();
      if (!addr || addr.startsWith('127.') || addr.startsWith('169.254.')) continue;
      if (!seen.has(addr)) {
        seen.add(addr);
        if (isVirtualIface || addr.startsWith('192.168.56.')) {
          fallback.push(addr);
        } else {
          real.push(addr);
        }
      }
    }
  }
  return real.length > 0 ? real : fallback;
}

/**
 * Encode raw 32-byte Ed25519 public key into OpenSSH RFC 4253 `ssh-ed25519` public key string.
 * @param {Buffer} spkiDer
 * @param {string} [comment]
 * @returns {string}
 */
function encodeOpenSshEd25519PublicKey(spkiDer, comment = 'antigravity-tools-mobile-relay') {
  const rawPub = spkiDer.subarray(spkiDer.length - 32);
  const typeBuf = Buffer.from('ssh-ed25519', 'ascii');
  const wire = Buffer.allocUnsafe(4 + typeBuf.length + 4 + rawPub.length);
  let off = 0;
  wire.writeUInt32BE(typeBuf.length, off);
  off += 4;
  typeBuf.copy(wire, off);
  off += typeBuf.length;
  wire.writeUInt32BE(rawPub.length, off);
  off += 4;
  rawPub.copy(wire, off);
  const cleanComment = String(comment || '').replace(/[\r\n]+/g, ' ').trim();
  return cleanComment
    ? `ssh-ed25519 ${wire.toString('base64')} ${cleanComment}`
    : `ssh-ed25519 ${wire.toString('base64')}`;
}

/**
 * Generate an Ed25519 keypair using Node crypto (writing private PEM with mode 0600 and OpenSSH `.pub`).
 * Never returns private key contents.
 * @param {string} keyPath
 * @param {{ force?: boolean, comment?: string }} [opts]
 * @returns {{ keyPath: string, pubPath: string, publicKey: string, generated: boolean }}
 */
function generateEd25519KeypairFiles(keyPath, opts = {}) {
  const force = Boolean(opts.force);
  const absKeyPath = path.resolve(keyPath);
  const pubPath = `${absKeyPath}.pub`;
  fs.mkdirSync(path.dirname(absKeyPath), { recursive: true });

  if (!force && fs.existsSync(absKeyPath) && fs.existsSync(pubPath)) {
    const publicKey = fs.readFileSync(pubPath, 'utf8').trim();
    return { keyPath: absKeyPath, pubPath, publicKey, generated: false };
  }

  const { publicKey: spkiDer, privateKey: privatePem } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const sshPub = encodeOpenSshEd25519PublicKey(spkiDer, opts.comment || 'antigravity-tools-mobile-relay');
  writeFileAtomic(absKeyPath, `${privatePem.trim()}\n`, 0o600);
  writeFileAtomic(pubPath, `${sshPub}\n`, 0o644);
  return { keyPath: absKeyPath, pubPath, publicKey: sshPub, generated: true };
}

/**
 * Create unified Desktop Mobile Bridge & Relay Manager.
 * Defaults to `bridgeEnabled: false` (zero port listening until explicitly enabled).
 * @param {object} [options]
 */
function createMobileConnectManager(options = {}) {
  const dataDir = options.dataDir
    ? path.resolve(options.dataDir)
    : path.join(os.homedir(), '.antigravity-tools');
  const connectConfigPath = options.connectConfigPath
    ? path.resolve(options.connectConfigPath)
    : path.join(dataDir, MOBILE_CONNECT_CONFIG_FILE);
  const relayConfigPath = options.relayConfigPath
    ? path.resolve(options.relayConfigPath)
    : path.join(dataDir, RELAY_CONFIG_FILE);
  const defaultKeyPath = options.defaultKeyPath
    ? path.resolve(options.defaultKeyPath)
    : path.join(dataDir, RELAY_KEY_FILE);
  const knownHostsPath = options.knownHostsPath
    ? path.resolve(options.knownHostsPath)
    : path.join(dataDir, RELAY_KNOWN_HOSTS_FILE);

  const mobileBridge = options.mobileBridge || null;
  const allowEphemeralPort = Boolean(options.allowEphemeralPort);
  const getServerVersion = typeof options.getServerVersion === 'function' ? options.getServerVersion : () => '0.6.0';
  const getNetworkInterfaces = typeof options.getNetworkInterfaces === 'function' ? options.getNetworkInterfaces : os.networkInterfaces;
  const execFileAsync = typeof options.execFileAsync === 'function' ? options.execFileAsync : execFileAsyncDefault;
  const spawnFn = typeof options.spawnFn === 'function' ? options.spawnFn : spawnChild;
  const nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();
  const platform = options.platform || process.platform;
  const healthyMarkMs = Math.max(20, Number(options.healthyMarkMs) || 2500);
  const backoffBaseMs = Math.max(20, Number(options.backoffBaseMs) || 2000);
  const backoffMaxMs = Math.max(backoffBaseMs, Number(options.backoffMaxMs) || 30_000);

  function loadBridgeConfig() {
    const defaults = {
      bridgeEnabled: Boolean(options.defaultBridgeEnabled),
      bridgePort: clampPort(options.defaultBridgePort, DEFAULT_BRIDGE_PORT, { min: 1024, allowZero: allowEphemeralPort }),
      lanEnabled: Boolean(options.defaultLanEnabled),
      mobileSyncReadOnly: Boolean(options.defaultSyncReadOnly),
      mobileBidirectionalChat: Boolean(options.defaultBidirectionalChat),
      mobileRemoteControl: Boolean(options.defaultRemoteControl),
      mobileReverseTunnel: Boolean(options.defaultReverseTunnel),
    };
    if (!fs.existsSync(connectConfigPath)) return defaults;
    try {
      const raw = JSON.parse(fs.readFileSync(connectConfigPath, 'utf8'));
      return {
        bridgeEnabled: raw?.bridgeEnabled === true,
        bridgePort: clampPort(raw?.bridgePort, defaults.bridgePort, { min: 1024, allowZero: allowEphemeralPort }),
        lanEnabled: raw?.lanEnabled === true,
        mobileSyncReadOnly: raw?.mobileSyncReadOnly === true,
        mobileBidirectionalChat: raw?.mobileBidirectionalChat === true,
        mobileRemoteControl: raw?.mobileRemoteControl === true,
        mobileReverseTunnel: raw?.mobileReverseTunnel === true,
      };
    } catch {
      return defaults;
    }
  }

  function saveBridgeConfig(cfg) {
    const normalized = {
      bridgeEnabled: cfg.bridgeEnabled === true,
      bridgePort: clampPort(cfg.bridgePort, DEFAULT_BRIDGE_PORT, { min: 1024, allowZero: allowEphemeralPort }),
      lanEnabled: cfg.lanEnabled === true,
      mobileSyncReadOnly: cfg.mobileSyncReadOnly === true,
      mobileBidirectionalChat: cfg.mobileBidirectionalChat === true,
      mobileRemoteControl: cfg.mobileRemoteControl === true,
      mobileReverseTunnel: cfg.mobileReverseTunnel === true,
    };
    writeFileAtomic(connectConfigPath, `${JSON.stringify(normalized, null, 2)}\n`, 0o600);
    return normalized;
  }

  function loadRelayConfigInternal() {
    const defaults = {
      enabled: false,
      host: '',
      port: 22,
      username: 'ubuntu',
      remotePort: DEFAULT_BRIDGE_PORT,
      hostFingerprint: '',
      privateKeyPath: defaultKeyPath,
    };
    if (!fs.existsSync(relayConfigPath)) return defaults;
    try {
      const raw = JSON.parse(fs.readFileSync(relayConfigPath, 'utf8'));
      return {
        enabled: raw?.enabled === true && Boolean(String(raw?.host || '').trim()),
        host: String(raw?.host || '').trim(),
        port: clampPort(raw?.port, 22, { min: 1 }),
        username: String(raw?.username || 'ubuntu').trim() || 'ubuntu',
        remotePort: clampPort(raw?.remotePort, DEFAULT_BRIDGE_PORT, { min: 1024 }),
        hostFingerprint: String(raw?.hostFingerprint || '').trim(),
        privateKeyPath: raw?.privateKeyPath ? String(raw.privateKeyPath).trim() : defaultKeyPath,
      };
    } catch {
      return defaults;
    }
  }

  function saveRelayConfigInternal(cfg) {
    const normalized = {
      enabled: Boolean(cfg.enabled),
      host: String(cfg.host || '').trim(),
      port: clampPort(cfg.port, 22, { min: 1 }),
      username: String(cfg.username || 'ubuntu').trim() || 'ubuntu',
      remotePort: clampPort(cfg.remotePort, DEFAULT_BRIDGE_PORT, { min: 1024 }),
      hostFingerprint: String(cfg.hostFingerprint || '').trim(),
      privateKeyPath: cfg.privateKeyPath ? String(cfg.privateKeyPath).trim() : defaultKeyPath,
      updatedAt: nowFn(),
    };
    writeFileAtomic(relayConfigPath, `${JSON.stringify(normalized, null, 2)}\n`, 0o600);
    return normalized;
  }

  function readPublicKeyFor(keyPath) {
    const pubPath = `${keyPath}.pub`;
    if (!fs.existsSync(pubPath)) return '';
    try {
      return fs.readFileSync(pubPath, 'utf8').trim();
    } catch {
      return '';
    }
  }

  let bridgeConfig = loadBridgeConfig();
  let companionServer = null;
  let companionBoundPort = 0;
  let companionBoundHost = '';
  let bridgeMode = 'disabled'; // 'disabled' | 'listening' | 'port-conflict'
  let bridgeError = '';
  let managerClosed = false;

  // SSH -R Reverse Tunnel Daemon state
  let relayProc = null;
  let relayTimer = null;
  let relayHealthyTimer = null;
  let relayState = 'stopped'; // 'stopped' | 'connecting' | 'connected' | 'reconnecting' | 'error'
  let relayError = '';
  let relayManualStop = false;
  let relayStartedAt = 0;
  let relayConnectedAt = 0;
  let relayReconnectAttempts = 0;
  let relayCurrentBackoffMs = backoffBaseMs;

  function clearRelayTimers() {
    if (relayTimer) { clearTimeout(relayTimer); relayTimer = null; }
    if (relayHealthyTimer) { clearTimeout(relayHealthyTimer); relayHealthyTimer = null; }
  }

  function stopRelayProcessOnly() {
    clearRelayTimers();
    const child = relayProc;
    relayProc = null;
    if (child && !child.killed) {
      try { child.kill(); } catch {}
    }
  }

  function disconnectRelay() {
    relayManualStop = true;
    stopRelayProcessOnly();
    relayState = 'stopped';
    relayError = '';
    relayConnectedAt = 0;
    relayReconnectAttempts = 0;
    relayCurrentBackoffMs = backoffBaseMs;
    return { ok: true, state: relayState };
  }

  async function probeHostFingerprint(rawHost, rawPort = 22) {
    const cfg = loadRelayConfigInternal();
    const host = String(rawHost ?? cfg.host ?? '').trim();
    const port = clampPort(rawPort ?? cfg.port, 22, { min: 1 });
    if (!isValidRelayHost(host)) {
      throw Object.assign(new Error('请输入合法的中继服务器主机地址或 IP'), { statusCode: 400 });
    }
    const scanRes = await execFileAsync(
      'ssh-keyscan',
      ['-T', '5', '-p', String(port), '-t', 'ed25519,rsa', host],
      { windowsHide: true, timeout: 8000 },
    );
    const lines = String(scanRes?.stdout || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    if (lines.length === 0) {
      throw Object.assign(new Error('未能从远程服务器读取到 SSH 公钥，请检查主机与端口连通性'), { statusCode: 502 });
    }
    const chosen = lines.find((l) => l.includes('ssh-ed25519')) || lines[0];
    const parsed = parseSshPublicKeyLine(chosen);
    if (!parsed) {
      throw Object.assign(new Error('解析远程服务器 SSH 公钥格式失败'), { statusCode: 502 });
    }
    const hostToken = formatKnownHostsHostToken(host, port);
    const normalizedLine = `${hostToken} ${parsed.keyType} ${parsed.base64Key}`;
    const fingerprint = computeSshKeySha256Fingerprint(normalizedLine);
    if (!fingerprint) {
      throw Object.assign(new Error('计算 SSH SHA256 指纹失败'), { statusCode: 502 });
    }
    return {
      ok: true,
      host,
      port,
      keyType: parsed.keyType,
      keyLine: normalizedLine,
      fingerprint,
    };
  }

  function trustHostKey({ host, port = 22, keyLine, fingerprint } = {}) {
    const cleanHost = String(host || '').trim();
    const cleanPort = clampPort(port, 22, { min: 1 });
    const cleanFp = String(fingerprint || '').trim();
    if (!isValidRelayHost(cleanHost)) {
      throw Object.assign(new Error('非法服务器地址'), { statusCode: 400 });
    }
    if (!cleanFp || !FINGERPRINT_VALID_RE.test(cleanFp)) {
      throw Object.assign(new Error('无效的 SSH 主机密钥 SHA256 指纹'), { statusCode: 400 });
    }
    const parsed = parseSshPublicKeyLine(keyLine);
    const actualFp = computeSshKeySha256Fingerprint(keyLine);
    if (!parsed || !actualFp || actualFp !== cleanFp) {
      throw Object.assign(new Error('SSH 主机密钥与声明的 SHA256 指纹不匹配，已拒绝信任'), { statusCode: 400 });
    }

    const hostToken = formatKnownHostsHostToken(cleanHost, cleanPort);
    const entryLine = `${hostToken} ${parsed.keyType} ${parsed.base64Key}`;
    let existingLines = [];
    if (fs.existsSync(knownHostsPath)) {
      try {
        existingLines = fs.readFileSync(knownHostsPath, 'utf8')
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith(`${hostToken} `));
      } catch {}
    }
    existingLines.push(entryLine);
    writeFileAtomic(knownHostsPath, `${existingLines.join('\n')}\n`, 0o600);

    const cur = loadRelayConfigInternal();
    saveRelayConfigInternal({
      ...cur,
      host: cleanHost,
      port: cleanPort,
      hostFingerprint: cleanFp,
    });
    return { ok: true, host: cleanHost, port: cleanPort, fingerprint: cleanFp, knownHostsPath };
  }

  function hasTrustedKnownHost(host, port) {
    if (!fs.existsSync(knownHostsPath)) return false;
    const token = formatKnownHostsHostToken(host, port);
    try {
      const lines = fs.readFileSync(knownHostsPath, 'utf8').split(/\r?\n/);
      return lines.some((l) => l.trim().startsWith(`${token} `));
    } catch {
      return false;
    }
  }

  function spawnRelayTunnelNow() {
    if (managerClosed) return { ok: false, error: 'Bridge manager closed' };
    clearRelayTimers();

    if (!bridgeConfig.mobileReverseTunnel) {
      relayState = 'stopped';
      return { ok: false, error: '请先启用「SSH 反向穿透隧道」开关', capability: 'mobileReverseTunnel' };
    }
    if (bridgeMode !== 'listening' || !companionBoundPort) {
      relayState = 'error';
      relayError = '本地手机互联桥尚未开启监听';
      return { ok: false, error: relayError };
    }

    const relayCfg = loadRelayConfigInternal();
    if (!relayCfg.host || !isValidRelayHost(relayCfg.host) || !isValidRelayUsername(relayCfg.username)) {
      relayState = 'error';
      relayError = '中继服务器地址或 SSH 用户名配置无效';
      return { ok: false, error: relayError };
    }
    if (!fs.existsSync(relayCfg.privateKeyPath)) {
      relayState = 'error';
      relayError = '未检测到专用 Ed25519 私钥，请先生成密钥并部署公钥';
      return { ok: false, error: relayError };
    }
    if (!relayCfg.hostFingerprint || !FINGERPRINT_VALID_RE.test(relayCfg.hostFingerprint) || !hasTrustedKnownHost(relayCfg.host, relayCfg.port)) {
      relayState = 'error';
      relayError = '安全门禁：连接前必须先探测并弹窗核验远程服务器的 SSH SHA256 指纹';
      return { ok: false, error: relayError, requiresFingerprintVerification: true };
    }

    relayManualStop = false;
    relayState = 'connecting';
    relayError = '';
    relayStartedAt = nowFn();
    relayConnectedAt = 0;

    const sshArgs = [
      '-N',
      '-T',
      '-o', 'BatchMode=yes',
      '-o', 'ExitOnForwardFailure=yes',
      '-o', 'ServerAliveInterval=15',
      '-o', 'ServerAliveCountMax=3',
      '-o', 'TCPKeepAlive=yes',
      '-o', 'StrictHostKeyChecking=yes',
      '-o', `UserKnownHostsFile=${knownHostsPath}`,
      '-i', relayCfg.privateKeyPath,
      '-p', String(relayCfg.port),
      '-R', `127.0.0.1:${relayCfg.remotePort}:127.0.0.1:${companionBoundPort}`,
      `${relayCfg.username}@${relayCfg.host}`,
    ];

    let child;
    try {
      child = spawnFn('ssh', sshArgs, {
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe'],
      });
    } catch (err) {
      relayState = 'error';
      relayError = err?.message || String(err);
      return { ok: false, error: relayError };
    }

    relayProc = child;
    const stderrBuf = [];
    child.stderr?.on('data', (chunk) => {
      stderrBuf.push(chunk.toString('utf8'));
      if (stderrBuf.length > 20) stderrBuf.shift();
    });

    relayHealthyTimer = setTimeout(() => {
      if (relayProc === child && !relayManualStop && relayState === 'connecting') {
        relayState = 'connected';
        relayConnectedAt = nowFn();
        relayError = '';
        relayReconnectAttempts = 0;
        relayCurrentBackoffMs = backoffBaseMs;
      }
    }, healthyMarkMs);
    relayHealthyTimer.unref?.();

    child.once('error', (err) => {
      if (relayHealthyTimer) { clearTimeout(relayHealthyTimer); relayHealthyTimer = null; }
      if (relayProc === child) relayProc = null;
      if (relayManualStop || managerClosed) return;
      relayState = 'error';
      relayError = err?.message || String(err);
    });

    child.once('exit', (code) => {
      if (relayHealthyTimer) { clearTimeout(relayHealthyTimer); relayHealthyTimer = null; }
      if (relayProc === child) relayProc = null;
      if (relayManualStop || managerClosed || !bridgeConfig.mobileReverseTunnel) {
        relayState = 'stopped';
        return;
      }

      const uptime = nowFn() - relayStartedAt;
      if (uptime > 60_000) {
        relayCurrentBackoffMs = backoffBaseMs;
        relayReconnectAttempts = 1;
      } else {
        const exp = Math.min(8, relayReconnectAttempts);
        relayCurrentBackoffMs = Math.min(backoffMaxMs, backoffBaseMs * (2 ** exp));
        relayReconnectAttempts += 1;
      }

      const errSummary = stderrBuf.join('\n').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
      relayState = 'reconnecting';
      relayError = errSummary || `SSH 隧道断开 (exit=${code ?? 'null'})，将在 ${Math.round(relayCurrentBackoffMs / 100) / 10}s 后自动重连`;

      relayTimer = setTimeout(() => {
        relayTimer = null;
        if (!relayManualStop && !managerClosed && bridgeConfig.mobileReverseTunnel) {
          spawnRelayTunnelNow();
        }
      }, relayCurrentBackoffMs);
      relayTimer.unref?.();
    });

    return { ok: true, state: relayState, pid: child?.pid || null };
  }

  function connectRelay() {
    relayReconnectAttempts = 0;
    relayCurrentBackoffMs = backoffBaseMs;
    stopRelayProcessOnly();
    return spawnRelayTunnelNow();
  }

  async function stopCompanionServer() {
    const srv = companionServer;
    companionServer = null;
    companionBoundPort = 0;
    companionBoundHost = '';
    if (!srv) return;
    await new Promise((resolve) => {
      try {
        srv.closeAllConnections?.();
        srv.close(() => resolve());
      } catch {
        resolve();
      }
    });
  }

  async function ensureListenerState() {
    await stopCompanionServer();
    bridgeError = '';

    if (!bridgeConfig.bridgeEnabled) {
      bridgeMode = 'disabled';
      return getBridgeSnapshot();
    }

    const targetPort = clampPort(bridgeConfig.bridgePort, DEFAULT_BRIDGE_PORT, {
      min: 1024,
      allowZero: allowEphemeralPort,
    });
    const bindHost = bridgeConfig.lanEnabled ? '0.0.0.0' : '127.0.0.1';

    const srv = createHttpServer(async (req, res) => {
      try {
        const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
        if (req.method === 'GET' && urlObj.pathname === '/healthz') {
          const body = JSON.stringify({
            ok: true,
            plugin: 'antigravity-tools',
            version: getServerVersion(),
            companionBridge: true,
            acpTunnelSupported: true,
          });
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end(body);
          return;
        }
        if (mobileBridge && urlObj.pathname.startsWith('/api/mobile/')) {
          const handled = await mobileBridge.handleRequest(req, res, urlObj);
          if (handled) return;
        }
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Not found on mobile bridge listener' }));
      } catch (err) {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
      }
    });

    srv.on('upgrade', (req, socket, head) => {
      try {
        socket.on('error', () => {});
        const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
        if (urlObj.pathname !== '/api/mobile/acp/tunnel' || !mobileBridge) {
          socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\nForbidden', () => {
            try { socket.destroy(); } catch {}
          });
          return;
        }
        mobileBridge.handleUpgrade(req, socket, head, urlObj);
      } catch {
        try { socket.destroy(); } catch {}
      }
    });

    const listenOutcome = await new Promise((resolve) => {
      const onErr = (err) => resolve({ ok: false, err });
      srv.once('error', onErr);
      srv.listen(targetPort, bindHost, () => {
        srv.off('error', onErr);
        resolve({ ok: true });
      });
    });

    if (listenOutcome.ok) {
      const addr = srv.address();
      companionServer = srv;
      companionBoundPort = typeof addr === 'object' && addr ? addr.port : targetPort;
      companionBoundHost = bindHost;
      bridgeMode = 'listening';
      return getBridgeSnapshot();
    }

    try { srv.close(); } catch {}
    const err = listenOutcome.err;
    bridgeMode = 'port-conflict';
    bridgeError = err?.code === 'EADDRINUSE'
      ? `端口 ${targetPort} 已被其他程序占用，请更换桥接端口`
      : (err?.message || String(err));
    return getBridgeSnapshot();
  }

  function getBridgeSnapshot() {
    const lanIps = discoverLanIpv4List(getNetworkInterfaces);
    const effectivePort = companionBoundPort > 0 ? companionBoundPort : 0;
    const hosts = bridgeConfig.lanEnabled && lanIps.length > 0 ? lanIps : ['127.0.0.1'];
    const lanUrls = effectivePort > 0 ? hosts.map((ip) => `http://${ip}:${effectivePort}`) : [];
    return {
      enabled: bridgeConfig.bridgeEnabled,
      port: bridgeConfig.bridgePort,
      effectivePort,
      lanEnabled: bridgeConfig.lanEnabled,
      capabilities: {
        mobileSyncReadOnly: Boolean(bridgeConfig.mobileSyncReadOnly),
        mobileBidirectionalChat: Boolean(bridgeConfig.mobileBidirectionalChat),
        mobileRemoteControl: Boolean(bridgeConfig.mobileRemoteControl),
        mobileReverseTunnel: Boolean(bridgeConfig.mobileReverseTunnel),
      },
      boundHost: companionBoundHost || '',
      mode: bridgeMode,
      active: bridgeMode === 'listening' && effectivePort > 0,
      error: bridgeError,
      lanIps,
      lanUrls,
    };
  }

  function getCapabilities() {
    return {
      mobileSyncReadOnly: Boolean(bridgeConfig.mobileSyncReadOnly),
      mobileBidirectionalChat: Boolean(bridgeConfig.mobileBidirectionalChat),
      mobileRemoteControl: Boolean(bridgeConfig.mobileRemoteControl),
      mobileReverseTunnel: Boolean(bridgeConfig.mobileReverseTunnel),
    };
  }

  function getRelaySnapshot() {
    const cfg = loadRelayConfigInternal();
    const hasPrivateKey = fs.existsSync(cfg.privateKeyPath);
    const publicKey = readPublicKeyFor(cfg.privateKeyPath);
    const hasKnownHost = Boolean(cfg.host && hasTrustedKnownHost(cfg.host, cfg.port));
    return {
      enabled: cfg.enabled,
      host: cfg.host,
      port: cfg.port,
      username: cfg.username,
      remotePort: cfg.remotePort,
      hostFingerprint: cfg.hostFingerprint,
      privateKeyPath: cfg.privateKeyPath,
      knownHostsPath,
      hasPrivateKey,
      hasKnownHost,
      publicKey,
      deployCommand: publicKey ? buildServerDeployCommand({ publicKey, remotePort: cfg.remotePort }) : '',
      taskName: WINDOWS_DAEMON_TASK_NAME,
      tunnel: {
        state: relayState,
        error: relayError,
        reconnectAttempts: relayReconnectAttempts,
        backoffMs: relayCurrentBackoffMs,
        connectedAt: relayConnectedAt,
        pid: relayProc?.pid || null,
      },
    };
  }

  async function updateBridgeConfig(patch = {}) {
    const next = {
      bridgeEnabled: typeof patch.bridgeEnabled === 'boolean' ? patch.bridgeEnabled : bridgeConfig.bridgeEnabled,
      bridgePort: patch.bridgePort !== undefined
        ? clampPort(patch.bridgePort, bridgeConfig.bridgePort, { min: 1024, allowZero: allowEphemeralPort })
        : bridgeConfig.bridgePort,
      lanEnabled: typeof patch.lanEnabled === 'boolean' ? patch.lanEnabled : bridgeConfig.lanEnabled,
      mobileSyncReadOnly: typeof patch.mobileSyncReadOnly === 'boolean' ? patch.mobileSyncReadOnly : bridgeConfig.mobileSyncReadOnly,
      mobileBidirectionalChat: typeof patch.mobileBidirectionalChat === 'boolean' ? patch.mobileBidirectionalChat : bridgeConfig.mobileBidirectionalChat,
      mobileRemoteControl: typeof patch.mobileRemoteControl === 'boolean' ? patch.mobileRemoteControl : bridgeConfig.mobileRemoteControl,
      mobileReverseTunnel: typeof patch.mobileReverseTunnel === 'boolean' ? patch.mobileReverseTunnel : bridgeConfig.mobileReverseTunnel,
    };
    bridgeConfig = saveBridgeConfig(next);
    await ensureListenerState();
    if (!bridgeConfig.mobileReverseTunnel || !bridgeConfig.bridgeEnabled) {
      disconnectRelay();
    }
    return getStatus();
  }

  async function updateRelayConfig(patch = {}) {
    const current = loadRelayConfigInternal();
    const nextHost = patch.host !== undefined ? String(patch.host || '').trim() : current.host;
    const nextUser = patch.username !== undefined ? (String(patch.username || '').trim() || 'ubuntu') : current.username;
    const nextFp = patch.hostFingerprint !== undefined ? String(patch.hostFingerprint || '').trim() : current.hostFingerprint;
    const nextEnabled = typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled;
    const nextPort = patch.port !== undefined ? clampPort(patch.port, current.port, { min: 1 }) : current.port;
    const nextRemotePort = patch.remotePort !== undefined ? clampPort(patch.remotePort, current.remotePort, { min: 1024 }) : current.remotePort;

    if (nextHost && !isValidRelayHost(nextHost)) {
      throw Object.assign(new Error('服务器地址包含非法字符'), { statusCode: 400 });
    }
    if (!isValidRelayUsername(nextUser)) {
      throw Object.assign(new Error('SSH 用户名仅支持字母、数字、点、下划线与连字符'), { statusCode: 400 });
    }
    if (!isValidHostFingerprint(nextFp)) {
      throw Object.assign(new Error('服务器指纹格式应为 SHA256:... 或留空'), { statusCode: 400 });
    }

    saveRelayConfigInternal({
      enabled: nextEnabled,
      host: nextHost,
      port: nextPort,
      username: nextUser,
      remotePort: nextRemotePort,
      hostFingerprint: nextFp,
      privateKeyPath: current.privateKeyPath,
    });

    return getStatus();
  }

  async function generateRelayKeypair({ force = false } = {}) {
    const cfg = loadRelayConfigInternal();
    generateEd25519KeypairFiles(cfg.privateKeyPath || defaultKeyPath, { force });
    return getStatus();
  }

  async function getDaemonStatus() {
    if (platform !== 'win32') {
      return { supported: false, installed: false, running: false, state: 'unsupported', taskName: WINDOWS_DAEMON_TASK_NAME };
    }
    try {
      const { stdout } = await execFileAsync(
        'schtasks',
        ['/Query', '/TN', WINDOWS_DAEMON_TASK_NAME, '/FO', 'LIST', '/V'],
        { windowsHide: true, timeout: 4000 },
      );
      const isRunning = /Running|正在运行/i.test(String(stdout || ''));
      return {
        supported: true,
        installed: true,
        running: isRunning,
        state: isRunning ? 'running' : 'ready',
        taskName: WINDOWS_DAEMON_TASK_NAME,
      };
    } catch {
      return {
        supported: true,
        installed: false,
        running: false,
        state: 'not-installed',
        taskName: WINDOWS_DAEMON_TASK_NAME,
      };
    }
  }

  function getStatusSync() {
    return {
      ok: true,
      bridge: getBridgeSnapshot(),
      relay: getRelaySnapshot(),
      devices: mobileBridge ? mobileBridge.listDevices() : [],
      activePairCodes: mobileBridge ? mobileBridge.listActivePairCodes() : [],
      taskName: WINDOWS_DAEMON_TASK_NAME,
    };
  }

  async function getStatus({ includeDaemonProbe = false } = {}) {
    const base = getStatusSync();
    if (includeDaemonProbe) {
      base.daemon = await getDaemonStatus();
    }
    return base;
  }

  async function start() {
    await ensureListenerState();
    return getStatusSync();
  }

  async function close() {
    managerClosed = true;
    disconnectRelay();
    await stopCompanionServer();
    bridgeMode = 'disabled';
  }

  return {
    start,
    close,
    getStatus,
    getStatusSync,
    getCapabilities,
    getBridgeSnapshot,
    getRelaySnapshot,
    getEffectiveBridgePort: () => (bridgeMode === 'listening' ? companionBoundPort : 0),
    isEffectiveLanBound: () => Boolean(bridgeMode === 'listening' && bridgeConfig.lanEnabled),
    updateBridgeConfig,
    updateRelayConfig,
    generateRelayKeypair,
    probeHostFingerprint,
    trustHostKey,
    connectRelay,
    disconnectRelay,
    getDaemonStatus,
  };
}

module.exports = {
  DEFAULT_BRIDGE_PORT,
  MOBILE_CONNECT_CONFIG_FILE,
  RELAY_CONFIG_FILE,
  RELAY_KEY_FILE,
  RELAY_KNOWN_HOSTS_FILE,
  WINDOWS_DAEMON_TASK_NAME,
  isValidRelayHost,
  isValidRelayUsername,
  isValidHostFingerprint,
  parseSshPublicKeyLine,
  computeSshKeySha256Fingerprint,
  formatKnownHostsHostToken,
  buildServerDeployCommand,
  discoverLanIpv4List,
  encodeOpenSshEd25519PublicKey,
  generateEd25519KeypairFiles,
  createMobileConnectManager,
};
