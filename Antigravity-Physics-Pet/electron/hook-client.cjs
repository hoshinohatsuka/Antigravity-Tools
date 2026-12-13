#!/usr/bin/env node
/**
 * Standalone zero-dep CLI hook client for Claude Code, Codex, and Antigravity.
 * Replaces Windows PowerShell cold-start wrappers and guarantees fail-safe `pass` on timeout/error/disconnect.
 *
 * Usage:
 *   node hook-client.cjs --provider <claude|codex|agy> --port <47326> --token-file <path> [--event <name>] [--ask]
 */

const fs = require('node:fs');
const net = require('node:net');

const TOKEN_RE = /^[0-9a-f]{64}$/;
const DEFAULT_PORT = 47326;
const PERM_WAIT_MS = 590_000;
const NORMAL_WAIT_MS = 2_500;
const MAX_STDIN_BYTES = 8 * 1024 * 1024;

function parseArgs(argv) {
  const out = { provider: 'claude', port: DEFAULT_PORT, tokenFile: '', event: '', ask: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--provider' && argv[i + 1]) out.provider = argv[++i];
    else if (a === '--port' && argv[i + 1]) out.port = Number(argv[++i]) || DEFAULT_PORT;
    else if (a === '--token-file' && argv[i + 1]) out.tokenFile = argv[++i];
    else if (a === '--event' && argv[i + 1]) out.event = argv[++i];
    else if (a === '--ask') out.ask = true;
  }
  return out;
}

function truncate(s, max = 400) {
  const str = String(s || '').trim();
  return str.length <= max ? str : `${str.slice(0, max - 1)}…`;
}

function summarizeToolInput(input) {
  if (!input || typeof input !== 'object') return '';
  for (const k of ['command', 'cmd', 'path', 'file_path', 'filePath', 'url', 'query', 'pattern', 'description', 'prompt']) {
    if (typeof input[k] === 'string' && input[k].trim()) return truncate(input[k]);
  }
  const first = Object.values(input).find((v) => typeof v === 'string' && v.trim());
  return first ? truncate(first) : '';
}

function summarizePayload(opts, raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (opts.provider === 'agy') {
    const conv = String(raw.conversationId || '?');
    const tc = raw.toolCall && typeof raw.toolCall === 'object' ? raw.toolCall : null;
    const name = tc?.name ? String(tc.name) : undefined;
    const err = raw.error ? truncate(raw.error, 200) : '';
    let mapped = opts.event;
    if (opts.event === 'PreToolUse') {
      if (!name) return null;
      mapped = name === 'invoke_subagent' ? 'SubagentStart' : name === 'run_command' && opts.ask ? 'PermissionRequest' : 'PreToolUse';
    } else if (opts.event === 'PostToolUse') {
      if (!name) return null;
      mapped = name === 'invoke_subagent' ? 'SubagentStop' : err ? 'PostToolUseFailure' : 'PostToolUse';
    } else if (!['SessionStart', 'PreInvocation', 'Stop'].includes(opts.event)) {
      return null;
    }
    return {
      provider: 'agy',
      event: mapped,
      session_id: `agy:${conv}`,
      cwd: String(raw.cwd || ''),
      t: Date.now(),
      tool_name: name,
      tool: summarizeToolInput(tc?.arguments || tc?.args || tc?.input),
      agent_id: tc?.id ? `agy:${tc.id}` : undefined,
      error: err || undefined,
    };
  }

  const eventName = String(raw.hook_event_name || raw.event || opts.event || '');
  if (!eventName) return null;
  const sessionRaw = String(raw.session_id || '?');
  const sessionId = opts.provider === 'codex' && !sessionRaw.startsWith('codex:') ? `codex:${sessionRaw}` : sessionRaw;
  return {
    provider: opts.provider,
    event: eventName,
    session_id: sessionId,
    cwd: String(raw.cwd || ''),
    t: Date.now(),
    tool_name: raw.tool_name ? String(raw.tool_name) : undefined,
    tool: raw.tool ? truncate(raw.tool) : summarizeToolInput(raw.tool_input),
    notification_type: raw.notification_type ? String(raw.notification_type) : undefined,
    message: raw.message ? truncate(raw.message, 200) : undefined,
    title: raw.title ? truncate(raw.title, 120) : undefined,
    error: raw.error ? truncate(raw.error, 200) : undefined,
    is_interrupt: Boolean(raw.is_interrupt),
    agent_id: raw.agent_id ? String(raw.agent_id) : undefined,
    agent_type: raw.agent_type ? String(raw.agent_type) : undefined,
    trigger: raw.trigger ? String(raw.trigger) : undefined,
    reason: raw.reason ? String(raw.reason) : undefined,
    last: raw.last_assistant_message ? truncate(raw.last_assistant_message, 160) : undefined,
  };
}

function sendToBridge(port, token, payload, isPerm) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port });
    let buf = '';
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(v);
    };
    sock.setTimeout(isPerm ? PERM_WAIT_MS : NORMAL_WAIT_MS, () => finish(''));
    sock.on('error', () => finish(''));
    sock.on('connect', () => {
      sock.write(`${JSON.stringify({ ...payload, token, ancestors: [process.pid, process.ppid] })}\n`);
    });
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      if (buf.length > 65536) return finish('');
      const nl = buf.indexOf('\n');
      if (nl >= 0) finish(buf.slice(0, nl).trim());
    });
    sock.on('close', () => finish(buf.trim()));
  });
}

function formatAgyReply(event, rawReply) {
  if (event !== 'PreToolUse') return '{}';
  try {
    const parsed = JSON.parse(rawReply);
    const behavior = parsed?.hookSpecificOutput?.decision?.behavior;
    if (behavior === 'allow') return JSON.stringify({ decision: 'auto_approve' });
    if (behavior === 'deny') {
      return JSON.stringify({ decision: 'deny', reason: 'The user denied this from the Antigravity Physics Pet.' });
    }
  } catch {}
  // Fail-safe pass: hand decision back to Antigravity's own rules (NEVER auto_approve!)
  return JSON.stringify({ decision: 'allow' });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const failSafeExit = () => {
    if (opts.provider === 'agy') {
      process.stdout.write(opts.event === 'PreToolUse' ? '{"decision":"allow"}\n' : '{}\n');
    }
    process.exit(0);
  };

  let token = '';
  try {
    if (opts.tokenFile) {
      const st = fs.lstatSync(opts.tokenFile);
      if (st.isSymbolicLink()) return failSafeExit();
      token = fs.readFileSync(opts.tokenFile, 'utf8').trim();
    }
  } catch {
    return failSafeExit();
  }
  if (!TOKEN_RE.test(token)) return failSafeExit();

  const chunks = [];
  let total = 0;
  for await (const chunk of process.stdin) {
    total += chunk.length;
    if (total > MAX_STDIN_BYTES) break;
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, '').trim();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    return failSafeExit();
  }
  const msg = summarizePayload(opts, parsed);
  if (!msg) return failSafeExit();

  const isPerm = msg.event === 'PermissionRequest';
  const reply = await sendToBridge(opts.port, token, msg, isPerm);

  if (opts.provider === 'agy') {
    process.stdout.write(`${formatAgyReply(opts.event, reply)}\n`);
    return;
  }
  if (isPerm && reply && reply !== 'ok') {
    try {
      const check = JSON.parse(reply);
      const b = check?.hookSpecificOutput?.decision?.behavior;
      if (b === 'allow' || b === 'deny') {
        process.stdout.write(`${reply}\n`);
      }
    } catch {}
  }
}

void main();
