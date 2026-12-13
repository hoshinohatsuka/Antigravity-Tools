/**
 * Safe hook installers/uninstallers for Claude Code, Codex, DeepSeek Harness, and Antigravity.
 * - ALL 4 tools default-OFF (user opt-in only).
 * - Rejects symlinks (`lstatSync().isSymbolicLink()`), acquires exclusive lockfiles, writes install-only
 *   `.clawd-backup` snapshots (never overwrites original backup), and performs atomic temp+rename writes.
 * - Eliminates Codex Windows PowerShell cold-start by invoking `node <hook-client.cjs>` directly.
 * - Uses paired fence markers (`# >>> antigravity-physics-pet` / `# <<< antigravity-physics-pet`) in DSH YAML
 *   and validates the 64-hex CSPRNG token before touching config files.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isValidHexToken } = require('./tcp-bridge.cjs');

const DSH_BEGIN = '# >>> antigravity-physics-pet';
const DSH_END = '# <<< antigravity-physics-pet';
const HOOK_MARKER = 'antigravity-physics-pet';
const CLAUDE_EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'Notification', 'SubagentStart', 'SubagentStop', 'PreCompact', 'PostCompact', 'Stop', 'StopFailure', 'SessionEnd'];
const CODEX_EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop'];
const AGY_EVENTS = ['SessionStart', 'PreInvocation', 'PreToolUse', 'PostToolUse', 'Stop'];

function getHookClientPath() {
  return path.resolve(__dirname, 'hook-client.cjs');
}

function getDshPluginSource() {
  return path.resolve(__dirname, 'dsh/clawd-pet.mjs');
}

function assertNotSymlink(targetPath) {
  try {
    const st = fs.lstatSync(targetPath);
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing symlink config path: ${targetPath}`);
    }
  } catch (err) {
    if (err && err.code === 'ENOENT') return;
    throw err;
  }
}

function backupOnce(targetPath) {
  if (!fs.existsSync(targetPath)) return;
  assertNotSymlink(targetPath);
  const backupPath = `${targetPath}.clawd-backup`;
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(targetPath, backupPath);
  }
}

function atomicWriteText(targetPath, content, mode = 0o644) {
  assertNotSymlink(targetPath);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmp = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, content, { encoding: 'utf8', mode });
  fs.renameSync(tmp, targetPath);
}

function withFileLock(targetPath, fn) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const lockPath = `${targetPath}.clawd-lock`;
  let fd;
  try {
    fd = fs.openSync(lockPath, 'wx');
  } catch (err) {
    if (err && err.code === 'EEXIST') {
      try {
        const st = fs.statSync(lockPath);
        if (Date.now() - st.mtimeMs > 15_000) fs.unlinkSync(lockPath);
        fd = fs.openSync(lockPath, 'wx');
      } catch {
        throw new Error(`Config lock active: ${lockPath}`);
      }
    } else {
      throw err;
    }
  }
  try {
    return fn();
  } finally {
    try {
      fs.closeSync(fd);
    } catch {}
    try {
      fs.unlinkSync(lockPath);
    } catch {}
  }
}

function readJsonSettings(filePath) {
  if (!fs.existsSync(filePath)) return {};
  assertNotSymlink(filePath);
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid JSON object in ${filePath}`);
  }
  return parsed;
}

function resolveDefaultHome(options = {}) {
  return options.homeDir || os.homedir();
}

function pathsFor(options = {}) {
  const home = resolveDefaultHome(options);
  return {
    claude: options.claudeSettingsPath || path.join(home, '.claude', 'settings.json'),
    codex: options.codexHooksPath || path.join(home, '.codex', 'hooks.json'),
    dshYml: options.dshPatchPath || path.join(home, '.dsh', 'cordis.patch.yml'),
    dshPlugin: options.dshPluginPath || path.join(home, '.dsh', 'plugins', 'clawd-pet.mjs'),
    agyHooks: options.agyHooksPath || path.join(home, '.gemini', 'config', 'hooks.json'),
    agyLauncher: options.agyLauncherPath || path.join(home, '.gemini', 'config', process.platform === 'win32' ? 'clawd-pet-hook.cmd' : 'clawd-pet-hook.sh'),
  };
}

function buildNodeCommand(provider, { nodeExec, clientPath, port, tokenFile, extraArgs = '' }) {
  const quote = (p) => `"${String(p).replace(/"/g, '\\"')}"`;
  return `${quote(nodeExec)} ${quote(clientPath)} --provider ${provider} --port ${port} --token-file ${quote(tokenFile)}${extraArgs ? ` ${extraArgs}` : ''}`;
}

function matchesMarker(command, marker = HOOK_MARKER) {
  return typeof command === 'string' && command.toLowerCase().includes(String(marker).toLowerCase());
}

function stripOwnedHookGroups(groups, marker = HOOK_MARKER) {
  if (!Array.isArray(groups)) return [];
  return groups.filter((group) => {
    const hooks = group?.hooks;
    if (!Array.isArray(hooks)) return true;
    return !hooks.some((h) => matchesMarker(h?.command, marker));
  });
}

function hasOwnedHook(groups, commandPrefix = '', marker = HOOK_MARKER) {
  if (!Array.isArray(groups)) return false;
  for (const group of groups) {
    for (const h of group?.hooks || []) {
      if (matchesMarker(h?.command, marker)) {
        if (!commandPrefix || String(h.command).includes(commandPrefix)) return true;
      }
    }
  }
  return false;
}

// ---------- Claude Code / Codex ----------

function statusJsonHooks(filePath, eventsToCheck, expectedClientPath) {
  try {
    if (!fs.existsSync(filePath)) {
      return { installed: false, permission: false, current: true, settings_path: filePath, error: null };
    }
    assertNotSymlink(filePath);
    const data = readJsonSettings(filePath);
    const hooksObj = data.hooks || {};
    let installed = false;
    let current = false;
    let permission = false;
    for (const ev of eventsToCheck) {
      if (hasOwnedHook(hooksObj[ev])) {
        installed = true;
        if (hasOwnedHook(hooksObj[ev], expectedClientPath)) current = true;
      }
    }
    if (hasOwnedHook(hooksObj.PermissionRequest)) permission = true;
    return { installed, permission, current: !installed || current, settings_path: filePath, error: null };
  } catch (err) {
    return { installed: false, permission: false, current: false, settings_path: filePath, error: String(err?.message || err) };
  }
}

function installJsonHooks(filePath, provider, events, { port, tokenFile, token, permission, nodeExec = process.execPath }) {
  if (!isValidHexToken(token)) throw new Error('Invalid bridge token');
  const clientPath = getHookClientPath();
  withFileLock(filePath, () => {
    backupOnce(filePath);
    const data = readJsonSettings(filePath);
    if (!data.hooks || typeof data.hooks !== 'object' || Array.isArray(data.hooks)) data.hooks = {};
    const cmd = buildNodeCommand(provider, { nodeExec, clientPath, port, tokenFile });
    const allEvs = new Set([...events, ...Object.keys(data.hooks)]);
    for (const ev of allEvs) {
      const kept = stripOwnedHookGroups(data.hooks[ev]);
      if (events.includes(ev)) {
        const entry = { hooks: [{ type: 'command', command: `${cmd} --event ${ev}` }] };
        if (ev === 'PreToolUse' || ev === 'PostToolUse' || ev === 'PostToolUseFailure') entry.matcher = '.*';
        data.hooks[ev] = [...kept, entry];
      } else if (kept.length > 0) {
        data.hooks[ev] = kept;
      } else {
        delete data.hooks[ev];
      }
    }
    if (permission) {
      const kept = stripOwnedHookGroups(data.hooks.PermissionRequest);
      data.hooks.PermissionRequest = [
        ...kept,
        { matcher: '.*', hooks: [{ type: 'command', command: `${cmd} --event PermissionRequest`, timeout: 600 }] },
      ];
    } else if (data.hooks.PermissionRequest) {
      const kept = stripOwnedHookGroups(data.hooks.PermissionRequest);
      if (kept.length > 0) data.hooks.PermissionRequest = kept;
      else delete data.hooks.PermissionRequest;
    }
    atomicWriteText(filePath, `${JSON.stringify(data, null, 2)}\n`);
  });
}

function uninstallJsonHooks(filePath) {
  if (!fs.existsSync(filePath)) return;
  withFileLock(filePath, () => {
    const data = readJsonSettings(filePath);
    if (!data.hooks || typeof data.hooks !== 'object') return;
    for (const ev of Object.keys(data.hooks)) {
      const kept = stripOwnedHookGroups(data.hooks[ev]);
      if (kept.length > 0) data.hooks[ev] = kept;
      else delete data.hooks[ev];
    }
    if (Object.keys(data.hooks).length === 0) delete data.hooks;
    atomicWriteText(filePath, `${JSON.stringify(data, null, 2)}\n`);
  });
}

// ---------- DeepSeek Harness (paired fence YAML) ----------

function quoteYamlSingle(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}

function splitDshFenced(text) {
  const lines = String(text || '').split(/\r?\n/);
  const rest = [];
  const ours = [];
  let inside = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trim = line.trim();
    if (!inside && trim === DSH_BEGIN) {
      inside = true;
      ours.push(line);
      continue;
    }
    if (inside) {
      ours.push(line);
      if (trim === DSH_END) inside = false;
    } else {
      rest.push(line);
    }
  }
  return {
    rest: rest.join('\n').replace(/\n+$/, ''),
    ours: ours.length ? ours.join('\n') : null,
  };
}

function dshStatus(opts = {}) {
  const p = pathsFor(opts);
  try {
    if (!fs.existsSync(p.dshYml)) {
      return { installed: false, permission: false, current: true, settings_path: p.dshYml, error: null };
    }
    assertNotSymlink(p.dshYml);
    const raw = fs.readFileSync(p.dshYml, 'utf8');
    const { ours } = splitDshFenced(raw);
    const installed = Boolean(ours && fs.existsSync(p.dshPlugin));
    const permission = Boolean(ours && /permission:\s*true/.test(ours));
    const pluginPosix = p.dshPlugin.replace(/\\/g, '/');
    const current = !installed || Boolean(ours && ours.includes(pluginPosix));
    return { installed, permission, current, settings_path: p.dshYml, error: null };
  } catch (err) {
    return { installed: false, permission: false, current: false, settings_path: p.dshYml, error: String(err?.message || err) };
  }
}

function dshInstall({ port, token, permission, ...opts }) {
  if (!isValidHexToken(token)) throw new Error('Invalid bridge token for DSH patch');
  const p = pathsFor(opts);
  const srcPlugin = getDshPluginSource();
  assertNotSymlink(p.dshPlugin);
  fs.mkdirSync(path.dirname(p.dshPlugin), { recursive: true });
  fs.copyFileSync(srcPlugin, p.dshPlugin);

  const pluginPosix = p.dshPlugin.replace(/\\/g, '/');
  const fenced = [
    DSH_BEGIN,
    '- insert:',
    '    - id: antigravity-physics-pet',
    `      name: ${quoteYamlSingle(pluginPosix)}`,
    '      config:',
    `        port: ${Number(port) || 47326}`,
    `        token: ${quoteYamlSingle(token)}`,
    `        permission: ${Boolean(permission)}`,
    DSH_END,
  ].join('\n');

  withFileLock(p.dshYml, () => {
    backupOnce(p.dshYml);
    const existing = fs.existsSync(p.dshYml) ? fs.readFileSync(p.dshYml, 'utf8') : '';
    const { rest } = splitDshFenced(existing);
    const next = rest.trim() ? `${rest}\n${fenced}\n` : `${fenced}\n`;
    atomicWriteText(p.dshYml, next);
  });
}

function dshUninstall(opts = {}) {
  const p = pathsFor(opts);
  if (fs.existsSync(p.dshYml)) {
    withFileLock(p.dshYml, () => {
      assertNotSymlink(p.dshYml);
      const existing = fs.readFileSync(p.dshYml, 'utf8');
      const { rest } = splitDshFenced(existing);
      const meaningful = rest
        .split('\n')
        .map((l) => l.trim())
        .some((l) => l && !l.startsWith('#'));
      if (meaningful) {
        atomicWriteText(p.dshYml, `${rest}\n`);
      } else {
        fs.unlinkSync(p.dshYml);
      }
    });
  }
  try {
    if (fs.existsSync(p.dshPlugin)) {
      assertNotSymlink(p.dshPlugin);
      fs.unlinkSync(p.dshPlugin);
    }
  } catch {}
}

// ---------- Antigravity CLI (~/.gemini/config/hooks.json, strictly opt-in) ----------

function agyStatus(opts = {}) {
  const p = pathsFor(opts);
  try {
    if (!fs.existsSync(p.agyHooks)) {
      return { installed: false, permission: false, current: true, settings_path: p.agyHooks, error: null };
    }
    assertNotSymlink(p.agyHooks);
    const data = readJsonSettings(p.agyHooks);
    const ours = data['clawd-pet'];
    const installed = Boolean(ours && typeof ours === 'object' && !Array.isArray(ours));
    let permission = false;
    let current = false;
    if (installed && fs.existsSync(p.agyLauncher)) {
      const launcherText = fs.readFileSync(p.agyLauncher, 'utf8');
      current = launcherText.includes(getHookClientPath().replace(/\\/g, '/')) || launcherText.includes(getHookClientPath());
      const pre = ours.PreToolUse;
      permission = Array.isArray(pre) && pre.some((h) => typeof h?.command === 'string' && h.command.includes('--ask'));
    }
    return { installed, permission, current: !installed || current, settings_path: p.agyHooks, error: null };
  } catch (err) {
    return { installed: false, permission: false, current: false, settings_path: p.agyHooks, error: String(err?.message || err) };
  }
}

function buildAgyLauncher({ port, tokenFile, nodeExec = process.execPath }) {
  const clientPath = getHookClientPath();
  if (process.platform === 'win32') {
    const qNode = nodeExec.replace(/"/g, '');
    const qClient = clientPath.replace(/"/g, '');
    const qTok = tokenFile.replace(/"/g, '');
    return [
      '@echo off',
      `if not exist "${qNode}" goto fallback`,
      `if not exist "${qClient}" goto fallback`,
      `"${qNode}" "${qClient}" --provider agy --port ${Number(port) || 47326} --token-file "${qTok}" --event %~1 %~2`,
      'if errorlevel 1 goto fallback',
      'exit /b 0',
      ':fallback',
      'if "%~1"=="PreToolUse" (echo {"decision":"allow"}) else (echo {})',
      'exit /b 0',
      '',
    ].join('\r\n');
  }
  const shEsc = (s) => `'${String(s).replace(/'/g, "'\"'\"'")}'`;
  return [
    '#!/bin/sh',
    `NODE=${shEsc(nodeExec)}`,
    `CLIENT=${shEsc(clientPath)}`,
    `TOK=${shEsc(tokenFile)}`,
    'if [ -x "$NODE" ] && [ -f "$CLIENT" ]; then',
    `  exec "$NODE" "$CLIENT" --provider agy --port ${Number(port) || 47326} --token-file "$TOK" --event "$1" "$2"`,
    'fi',
    'if [ "$1" = "PreToolUse" ]; then echo \'{"decision":"allow"}\'; else echo \'{}\'; fi',
    '',
  ].join('\n');
}

function agyInstall({ port, token, tokenFile, permission, nodeExec = process.execPath, ...opts }) {
  if (!isValidHexToken(token)) throw new Error('Invalid bridge token for Antigravity hook');
  const p = pathsFor(opts);
  const launcherName = path.basename(p.agyLauncher);
  atomicWriteText(p.agyLauncher, buildAgyLauncher({ port, tokenFile, nodeExec }), process.platform === 'win32' ? 0o644 : 0o755);

  const prefix = process.platform === 'win32' ? `.\\${launcherName}` : `./${launcherName}`;
  const entry = {};
  for (const ev of AGY_EVENTS) {
    const cmd = ev === 'PreToolUse' && permission ? `${prefix} ${ev} --ask` : `${prefix} ${ev}`;
    entry[ev] = [{ matcher: '.*', command: cmd }];
  }
  withFileLock(p.agyHooks, () => {
    backupOnce(p.agyHooks);
    const data = readJsonSettings(p.agyHooks);
    data['clawd-pet'] = entry;
    atomicWriteText(p.agyHooks, `${JSON.stringify(data, null, 2)}\n`);
  });
}

function agyUninstall(opts = {}) {
  const p = pathsFor(opts);
  if (fs.existsSync(p.agyHooks)) {
    withFileLock(p.agyHooks, () => {
      const data = readJsonSettings(p.agyHooks);
      if ('clawd-pet' in data) {
        delete data['clawd-pet'];
        atomicWriteText(p.agyHooks, `${JSON.stringify(data, null, 2)}\n`);
      }
    });
  }
  try {
    if (fs.existsSync(p.agyLauncher)) {
      assertNotSymlink(p.agyLauncher);
      fs.unlinkSync(p.agyLauncher);
    }
  } catch {}
}

module.exports = {
  CLAUDE_EVENTS,
  CODEX_EVENTS,
  AGY_EVENTS,
  assertNotSymlink,
  pathsFor,
  ccStatus: (opts = {}) => statusJsonHooks(pathsFor(opts).claude, CLAUDE_EVENTS, getHookClientPath()),
  ccInstall: (cfg) => installJsonHooks(pathsFor(cfg).claude, 'claude', CLAUDE_EVENTS, cfg),
  ccUninstall: (opts = {}) => uninstallJsonHooks(pathsFor(opts).claude),
  codexStatus: (opts = {}) => statusJsonHooks(pathsFor(opts).codex, CODEX_EVENTS, getHookClientPath()),
  codexInstall: (cfg) => installJsonHooks(pathsFor(cfg).codex, 'codex', CODEX_EVENTS, cfg),
  codexUninstall: (opts = {}) => uninstallJsonHooks(pathsFor(opts).codex),
  dshStatus,
  dshInstall,
  dshUninstall,
  agyStatus,
  agyInstall,
  agyUninstall,
};
