"use strict";
// Host connection guard: keeps the Antigravity debug connection alive across host updates.
// A host update can replace the start-menu/taskbar shortcut with a plain entry, which drops
// --remote-debugging-port and leaves both the widget and the skin without a host endpoint.
// The guard re-applies the connection arguments, and relaunches a freshly started host once
// when it was clearly started by an updater without those arguments.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFile, spawn } = require("node:child_process");

const DEBUG_ARGS = "--remote-debugging-address=127.0.0.1 --remote-debugging-port=0";
const DEBUG_PATTERN = /(?:^|\s)--remote-debugging-(?:port|address)(?:=(?:"[^"]*"|\S+)|\s+(?:"[^"]*"|\S+))?/gi;

function defaultStateDir() {
  if (process.platform === "linux") {
    return path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local", "state"), "antigravity-tools", "HostConnection");
  }
  return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData/Local"), "AntigravityStarSuite", "HostConnection");
}

function stripDebugArgs(args) {
  return String(args || "").replace(DEBUG_PATTERN, "").replace(/\s+/g, " ").trim();
}

function withDebugArgs(args, debugArgs = DEBUG_ARGS) {
  const clean = stripDebugArgs(args);
  return clean ? clean + " " + debugArgs : debugArgs;
}

function hasDebugArgs(args) {
  return /--remote-debugging-port/i.test(String(args || ""));
}

function hostExeFromCommandLine(commandLine) {
  const text = String(commandLine || "").trim();
  const quoted = text.match(/^"([^"]+)"/);
  if (quoted) return quoted[1];
  const bare = text.match(/^(\S+)/);
  return bare ? bare[1] : null;
}

function linuxKnownHostPaths(homeDir = os.homedir()) {
  return [
    process.env.ANTIGRAVITY_BIN,
    "/usr/bin/antigravity",
    "/usr/local/bin/antigravity",
    "/opt/Antigravity/antigravity",
    "/opt/antigravity/antigravity",
    path.join(homeDir, ".local", "bin", "antigravity"),
  ].filter(Boolean);
}

function knownHostPaths() {
  if (process.platform === "linux") {
    return linuxKnownHostPaths(os.homedir());
  }
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData/Local");
  return [
    path.join(local, "Programs", "antigravity", "Antigravity.exe"),
    path.join(local, "Antigravity", "Antigravity.exe"),
    path.join(process.env.ProgramFiles || "C:/Program Files", "Antigravity", "Antigravity.exe"),
  ];
}

function appendLog(stateDir, line) {
  try {
    fs.mkdirSync(stateDir, { recursive: true });
    fs.appendFileSync(path.join(stateDir, "guard.log"), new Date().toISOString() + " " + line + os.EOL);
  } catch {}
}

function runPowerShell(script, env, timeout = 20000) {
  return new Promise(resolve => {
    const child = execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      { env: { ...process.env, ...env }, timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout) => resolve({ error, stdout: String(stdout || "") })
    );
    child.on("error", () => resolve({ error: new Error("powershell-unavailable"), stdout: "" }));
  });
}

function parseJson(text) {
  try {
    return JSON.parse(String(text || "").trim() || "null");
  } catch {
    return null;
  }
}

function probeLinuxHosts() {
  const rows = [];
  let entries = [];
  try {
    entries = fs.readdirSync("/proc");
  } catch {
    return rows;
  }
  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    const pid = Number(name);
    let rawCmd = "";
    try {
      rawCmd = fs.readFileSync(`/proc/${name}/cmdline`, "utf8");
    } catch {
      continue;
    }
    const argv = rawCmd.split("\0").filter(Boolean);
    if (!argv.length) continue;
    if (argv.some(a => a.startsWith("--type=") || a.startsWith("--import="))) continue;
    if (path.basename(argv[0]).toLowerCase() !== "antigravity") continue;
    let exe = argv[0];
    try {
      exe = fs.readlinkSync(`/proc/${name}/exe`);
    } catch {}
    let started = 0;
    try {
      started = Math.trunc(fs.statSync(`/proc/${name}`).ctimeMs);
    } catch {}
    const command = argv.join(" ");
    rows.push({ pid, started, command, debug: hasDebugArgs(command), exe });
  }
  return rows;
}

async function probeHosts() {
  if (process.platform === "linux") {
    return probeLinuxHosts();
  }
  const script = [
    "$ErrorActionPreference='SilentlyContinue'",
    "$epoch=[datetime]'1970-01-01'",
    "$list=@(Get-CimInstance Win32_Process -Filter \"Name='Antigravity.exe'\" | Where-Object { $_.CommandLine -notmatch '--type=' -and $_.CommandLine -notmatch '--import=' } | ForEach-Object { [pscustomobject]@{ pid=[int]$_.ProcessId; started=[int64]((([datetime]$_.CreationDate).ToUniversalTime()-$epoch).TotalMilliseconds); command=$_.CommandLine } })",
    "ConvertTo-Json -InputObject $list -Compress -Depth 4",
  ].join("; ");
  const { stdout } = await runPowerShell(script, {}, 12000);
  const parsed = parseJson(stdout);
  const rows = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
  return rows
    .filter(row => row && Number.isFinite(row.pid))
    .map(row => ({
      pid: row.pid,
      started: Number(row.started) || 0,
      command: String(row.command || ""),
      debug: hasDebugArgs(row.command),
      exe: hostExeFromCommandLine(row.command),
    }));
}

function defaultLinuxAppsDir() {
  return path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share"), "applications");
}

function isExecutableFile(filePath) {
  if (!filePath || typeof filePath !== "string") return false;
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile()) return false;
    if (process.platform === "win32") return true;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function repairLinuxDesktopEntries({ stateDir, debugArgs = DEBUG_ARGS, appsDir = defaultLinuxAppsDir() }) {
  if (!appsDir || !fs.existsSync(appsDir)) return [];
  const changed = [];
  let entries = [];
  try {
    entries = fs.readdirSync(appsDir, { withFileTypes: true });
  } catch {
    return changed;
  }
  const backupDir = path.join(stateDir, "backups");
  for (const ent of entries) {
    if (!ent.isFile() || !ent.name.endsWith(".desktop")) continue;
    const filePath = path.join(appsDir, ent.name);
    try {
      const content = fs.readFileSync(filePath, "utf8");
      const lines = content.split(/\r?\n/);
      let updated = false;
      let nextExecArgv = "";
      const outLines = lines.map((line) => {
        if (!/^Exec=/i.test(line)) return line;
        const val = line.slice(5).trim();
        const exe = hostExeFromCommandLine(val);
        if (!exe || path.basename(exe).toLowerCase() !== "antigravity") return line;
        const fieldMatch = /\s+(%[UuFf])$/.exec(val);
        const fieldSuffix = fieldMatch ? " " + fieldMatch[1] : "";
        const baseCmd = fieldMatch ? val.slice(0, fieldMatch.index) : val;
        const nextBase = withDebugArgs(baseCmd, debugArgs);
        const nextVal = nextBase + fieldSuffix;
        if (nextVal === val) return line;
        updated = true;
        nextExecArgv = nextVal;
        return "Exec=" + nextVal;
      });
      if (updated) {
        fs.mkdirSync(backupDir, { recursive: true });
        const backupFile = path.join(backupDir, ent.name + ".bak");
        if (!fs.existsSync(backupFile)) {
          fs.writeFileSync(backupFile, content, "utf8");
        }
        fs.writeFileSync(filePath, outLines.join("\n"), "utf8");
        changed.push({ path: filePath, arguments: nextExecArgv });
      }
    } catch {}
  }
  return changed;
}

function locateLinuxHostExe({ stateDir = defaultStateDir(), appsDir = defaultLinuxAppsDir(), homeDir = os.homedir(), skipProbe = false, knownPaths } = {}) {
  if (!skipProbe) {
    const running = probeLinuxHosts();
    for (const row of running) {
      if (isExecutableFile(row.exe)) return path.resolve(row.exe);
    }
  }
  try {
    const savedFile = path.join(stateDir, "host.txt");
    if (fs.existsSync(savedFile)) {
      const saved = fs.readFileSync(savedFile, "utf8").trim();
      if (isExecutableFile(saved)) return path.resolve(saved);
    }
  } catch {}
  try {
    for (const top of fs.readdirSync(homeDir, { withFileTypes: true })) {
      if (!top.isDirectory() || top.name.startsWith(".")) continue;
      const topPath = path.join(homeDir, top.name);
      if (/antigravit/i.test(top.name)) {
        const direct = path.join(topPath, "antigravity");
        if (isExecutableFile(direct)) return path.resolve(direct);
        try {
          for (const sub of fs.readdirSync(topPath, { withFileTypes: true })) {
            if (!sub.isDirectory()) continue;
            const nested = path.join(topPath, sub.name, "antigravity");
            if (isExecutableFile(nested)) return path.resolve(nested);
          }
        } catch {}
      }
    }
  } catch {}
  if (appsDir && fs.existsSync(appsDir)) {
    try {
      for (const ent of fs.readdirSync(appsDir, { withFileTypes: true })) {
        if (!ent.isFile() || !ent.name.endsWith(".desktop")) continue;
        const lines = fs.readFileSync(path.join(appsDir, ent.name), "utf8").split(/\r?\n/);
        for (const line of lines) {
          if (!/^Exec=/i.test(line)) continue;
          const exe = hostExeFromCommandLine(line.slice(5).trim());
          if (exe && path.basename(exe).toLowerCase() === "antigravity" && isExecutableFile(exe)) {
            return path.resolve(exe);
          }
        }
      }
    } catch {}
  }
  const candidates = Array.isArray(knownPaths) ? knownPaths : linuxKnownHostPaths(homeDir);
  for (const cand of candidates) {
    if (isExecutableFile(cand)) return path.resolve(cand);
  }
  return "";
}

function configureLinuxConnectEntry({ hostExe, stateDir = defaultStateDir(), debugArgs = DEBUG_ARGS, iconPath = "", appsDir = defaultLinuxAppsDir() } = {}) {
  if (!hostExe || !fs.existsSync(hostExe)) {
    return { ok: false, error: "missing-host-exe" };
  }
  const resolvedExe = path.resolve(hostExe);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, "host.txt"), resolvedExe + os.EOL, "utf8");
  const repaired = repairLinuxDesktopEntries({ stateDir, debugArgs, appsDir });

  fs.mkdirSync(appsDir, { recursive: true });
  const hostDir = path.dirname(resolvedExe);
  const iconCandidates = [
    path.join(hostDir, "resources", "app", "resources", "linux", "code.png"),
    path.join(hostDir, "resources", "app", "out", "media", "code-icon.svg"),
    path.join(hostDir, "app.png"),
    iconPath,
  ].filter(Boolean);
  const resolvedIcon = iconCandidates.find((p) => fs.existsSync(p)) || "";
  const desktopEntryPath = path.join(appsDir, "antigravity-tools-connected.desktop");
  const lines = [
    "[Desktop Entry]",
    "Type=Application",
    "Version=1.0",
    "Name=Antigravity (Tools 连接)",
    "Comment=Launch Antigravity with local CDP debugging enabled for Antigravity-tools",
    `Exec="${resolvedExe}" ${debugArgs} %U`,
    ...(resolvedIcon ? [`Icon=${resolvedIcon}`] : []),
    "Terminal=false",
    "Categories=Development;IDE;",
    "StartupNotify=true",
    "",
  ];
  fs.writeFileSync(desktopEntryPath, lines.join("\n"), "utf8");
  return {
    ok: true,
    hostExe: resolvedExe,
    desktopEntryPath,
    repairedCount: repaired.length,
  };
}

async function repairLaunchEntries({ stateDir, debugArgs = DEBUG_ARGS, hostExe = null }) {
  if (process.platform === "linux") {
    return repairLinuxDesktopEntries({ stateDir, debugArgs });
  }
  const script = [
    "$ErrorActionPreference='SilentlyContinue'",
    "$hostName=[IO.Path]::GetFileName($env:STAR_HOST)",
    "$names=@($hostName,'Antigravity.exe','AntigravitySuite.exe') | ForEach-Object { $_.ToLowerInvariant() }",
    "$folders=@(\"$env:USERPROFILE\\Desktop\",\"$env:PUBLIC\\Desktop\",\"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\",\"$env:APPDATA\\Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar\",\"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\")",
    "$shell=New-Object -ComObject WScript.Shell",
    "$backup=Join-Path $env:STAR_STATE 'backups'",
    "New-Item -ItemType Directory -Force -Path $backup | Out-Null",
    "$changed=@()",
    "foreach($folder in $folders){ if(-not (Test-Path -LiteralPath $folder)){continue}",
    " foreach($file in (Get-ChildItem -LiteralPath $folder -Filter '*.lnk' -Recurse -ErrorAction SilentlyContinue)){",
    "  try{ $link=$shell.CreateShortcut($file.FullName); $target=[string]$link.TargetPath; if(-not $target){continue}",
    "   if($names -notcontains ([IO.Path]::GetFileName($target)).ToLowerInvariant()){continue}",
    "   $current=[string]$link.Arguments",
    "   $clean=($current -replace '(?i)(?:^|\\s)--remote-debugging-(?:port|address)(?:=(?:\"[^\"]*\"|\\S+)|\\s+(?:\"[^\"]*\"|\\S+))?','').Trim()",
    "   $next=if($clean.Length -gt 0){$clean+' '+$env:STAR_ARGS}else{$env:STAR_ARGS}",
    "   if($current -eq $next){continue}",
    "   $backupFile=Join-Path $backup (($file.FullName -replace '[^A-Za-z0-9]','_')+'.lnk')",
    "   if(-not (Test-Path -LiteralPath $backupFile)){Copy-Item -LiteralPath $file.FullName -Destination $backupFile -Force}",
    "   $link.Arguments=$next; $link.Save()",
    "   $changed+=[pscustomobject]@{ path=$file.FullName; arguments=$next }",
    "  }catch{} } }",
    "ConvertTo-Json -InputObject @($changed) -Compress -Depth 4",
  ].join("\n");
  const { stdout } = await runPowerShell(script, {
    STAR_STATE: stateDir,
    STAR_ARGS: debugArgs,
    STAR_HOST: hostExe || knownHostPaths()[0],
  }, 25000);
  const parsed = parseJson(stdout);
  const rows = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
  return rows.filter(row => row && row.path);
}

// Close only the host processes that were actually observed without the debug flag, then wait
// for those pids instead of any process named Antigravity, so a newer instance is never mistaken
// for the leftover one. Never force-kills: a host that refuses to close is left running.
// The new host must be detached through ShellExecute: this PowerShell runs with redirected stdio,
// and a host inheriting that pipe dies with "EPIPE: broken pipe" once the pipe closes.
function relaunchScript() {
  return [
    "$ErrorActionPreference='SilentlyContinue'",
    "$targets=@($env:STAR_PIDS -split ',' | Where-Object { $_ -match '^\\d+$' } | ForEach-Object { [int]$_ })",
    "foreach($id in $targets){ $p=Get-Process -Id $id -ErrorAction SilentlyContinue; if($p -and $p.MainWindowHandle -ne 0){ $p.CloseMainWindow() | Out-Null } }",
    "$deadline=(Get-Date).AddSeconds(45)",
    "while(((Get-Process -Id $targets -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0) -and ((Get-Date) -lt $deadline)){ Start-Sleep -Milliseconds 400 }",
    "if((Get-Process -Id $targets -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0){ '{\"closed\":false}' ; return }",
    "Start-Process -FilePath $env:STAR_HOST -ArgumentList $env:STAR_ARGS -WorkingDirectory ([IO.Path]::GetDirectoryName($env:STAR_HOST)) | Out-Null",
    "'{\"closed\":true,\"started\":true}'",
  ].join("\n");
}

function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}

async function relaunchHost({ hostExe, debugArgs = DEBUG_ARGS, pids = [] }) {
  if (process.platform === "linux") {
    const validPids = (pids || []).map(Number).filter(pid => Number.isInteger(pid) && pid > 1);
    for (const pid of validPids) {
      try { process.kill(pid, "SIGTERM"); } catch {}
    }
    for (let i = 0; i < 50; i++) {
      if (!validPids.some(isPidAlive)) break;
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 400);
        timer.unref?.();
      });
    }
    if (validPids.some(isPidAlive)) {
      return { closed: false, started: false };
    }
    if (hostExe && fs.existsSync(hostExe)) {
      const args = String(debugArgs || DEBUG_ARGS).trim().split(/\s+/).filter(Boolean);
      const child = spawn(hostExe, args, { cwd: path.dirname(hostExe), detached: true, stdio: "ignore" });
      child.unref();
      return { closed: true, started: true };
    }
    return { closed: true, started: false };
  }
  const script = relaunchScript();
  const { stdout } = await runPowerShell(script, {
    STAR_HOST: hostExe,
    STAR_ARGS: debugArgs,
    STAR_PIDS: pids.join(","),
  }, 90000);
  const parsed = parseJson(stdout);
  return { closed: !!(parsed && parsed.closed), started: !!(parsed && parsed.started) };
}

class HostGuard {
  constructor(options = {}) {
    this.stateDir = options.stateDir || defaultStateDir();
    this.debugArgs = options.debugArgs || DEBUG_ARGS;
    this.discover = options.discover || (() => require("./host.cjs").discover());
    this.probe = options.probe || probeHosts;
    this.repair = options.repair || (hostExe => repairLaunchEntries({ stateDir: this.stateDir, debugArgs: this.debugArgs, hostExe }));
    this.relaunch = options.relaunch || ((hostExe, pids) => relaunchHost({ hostExe, debugArgs: this.debugArgs, pids }));
    this.hostExe = options.hostExe || null;
    this.autoRelaunch = options.autoRelaunch !== false;
    this.graceMs = Number.isFinite(options.graceMs) ? options.graceMs : 120000;
    this.intervalMs = Number.isFinite(options.intervalMs) ? options.intervalMs : 60000;
    this.pollMs = Number.isFinite(options.pollMs) ? options.pollMs : 500;
    this.lockTtl = Number.isFinite(options.lockTtl) ? options.lockTtl : 120000;
    this.log = options.log || (line => appendLog(this.stateDir, line));
    this.onEvent = options.onEvent || (() => {});
    this.now = options.now || (() => Date.now());
    this.tried = new Set();
    this.known = new Set();
    this.baselined = false;
    this.timer = null;
    this.busy = false;
    this.idleTicks = 0;
    this.hint = null;
    this.lastLogged = null;
    this.status = { state: "unknown", connected: false, hostRunning: false, repaired: 0, message: "等待检测宿主连接" };
  }

  report(patch, line) {
    this.status = { ...this.status, ...patch };
    this.hint = this.status.connected ? null : this.status.message || null;
    const signature = this.status.state + "|" + this.status.message;
    if (line && signature !== this.lastLogged) {
      this.lastLogged = signature;
      this.log(line);
    }
    try {
      this.onEvent(this.status);
    } catch {}
  }

  _nextDelay() {
    if (this.status.state !== "host-down" || this.idleTicks < 2) return this.intervalMs;
    return Math.min(Math.max(this.intervalMs, 120000), this.intervalMs * 2);
  }

  _schedule() {
    if (!this.running) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      if (!this.running) return;
      await this.tick();
      this._schedule();
    }, this._nextDelay());
    this.timer.unref?.();
  }

  start() {
    this.stop();
    this.running = true;
    this.idleTicks = 0;
    Promise.resolve(this.tick()).finally(() => this._schedule());
    return this;
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  // One acting guard at a time: the widget and the skin both run this module.
  async withLock(work) {
    const file = path.join(this.stateDir, "guard.lock");
    try {
      fs.mkdirSync(this.stateDir, { recursive: true });
      const stat = fs.statSync(file);
      if (this.now() - stat.mtimeMs > this.lockTtl) fs.unlinkSync(file);
    } catch {}
    let fd = null;
    try {
      fd = fs.openSync(file, "wx");
    } catch {
      return { skipped: true };
    }
    try {
      fs.writeSync(fd, String(process.pid));
    } finally {
      try {
        fs.closeSync(fd);
      } catch {}
    }
    try {
      return await work();
    } finally {
      try {
        fs.unlinkSync(file);
      } catch {}
    }
  }

  decide(hosts, found) {
    if (found) return { action: "none", state: "connected", message: "已连接 Antigravity" };
    if (!hosts.length) return { action: "none", state: "host-down", message: "Antigravity 未启动" };
    const missing = hosts.filter(host => !host.debug);
    if (!missing.length) return { action: "none", state: "connecting", message: "宿主带连接参数启动，等待端点就绪" };
    // A host that appeared after the guard started watching was launched by an updater or a
    // plain shortcut, whatever its age; a host seen from the start only counts while fresh.
    const fresh = missing.find(host => !this.tried.has(host.pid) && (!this.known.has(host.pid) || (host.started && this.now() - host.started < this.graceMs)));
    if (this.autoRelaunch && fresh) return { action: "relaunch", state: "relaunching", message: "宿主未带连接参数，正在按连接参数重启一次", pids: missing.map(host => host.pid), target: fresh.pid };
    return { action: "repair", state: "needs-restart", message: "宿主本次未带连接参数启动，启动入口已修复，请重开一次 Antigravity" };
  }

  async tick() {
    if (this.busy) return this.status;
    this.busy = true;
    try {
      const found = await this.discover().catch(() => null);
      if (found) {
        this.tried.clear();
        this.idleTicks = 0;
        this.report({ state: "connected", connected: true, hostRunning: true, repaired: 0, message: "已连接 Antigravity" });
        return this.status;
      }
      const hosts = await this.probe().catch(() => []);
      this.idleTicks = hosts.length === 0 ? this.idleTicks + 1 : 0;
      const hostExe = this.hostExe || hosts.map(host => host.exe).find(Boolean) || knownHostPaths().find(file => fs.existsSync(file)) || knownHostPaths()[0] || "";
      for (const pid of [...this.known]) if (!hosts.some(host => host.pid === pid)) this.known.delete(pid);
      if (!this.baselined) {
        this.baselined = true;
        hosts.forEach(host => this.known.add(host.pid));
      }
      const decision = this.decide(hosts, found);
      hosts.forEach(host => this.known.add(host.pid));
      if (decision.action === "none") {
        this.report({ state: decision.state, connected: false, hostRunning: hosts.length > 0, message: decision.message }, `state=${decision.state} hosts=${hosts.length}`);
        return this.status;
      }
      const outcome = await this.withLock(async () => {
        const repaired = await this.repair(hostExe).catch(() => []);
        if (decision.action === "repair") return { repaired: repaired.length, relaunched: false };
        const stillMissing = !(await this.discover().catch(() => null));
        if (!stillMissing) return { repaired: repaired.length, relaunched: false, connectedByOther: true };
        this.tried.add(decision.target);
        const result = await this.relaunch(hostExe, decision.pids).catch(() => ({ closed: false, started: false }));
        return { repaired: repaired.length, relaunched: result.closed, started: result.started };
      });
      if (outcome.skipped) {
        this.report({ state: "connecting", connected: false, hostRunning: true, message: "另一个实例正在处理宿主连接" }, `locked state=${decision.state}`);
        return this.status;
      }
      if (!outcome.relaunched) {
        // Someone else (an updater helper or the user) may have already restarted the host
        // with the connection arguments while we were closing the stale instance.
        const late = await this.discover().catch(() => null);
        if (outcome.connectedByOther || late) {
          this.report({ state: "connected", connected: true, hostRunning: true, repaired: outcome.repaired, message: "已连接 Antigravity" }, `connected-after-repair repaired=${outcome.repaired}`);
        } else {
          this.report(
            { state: "needs-restart", connected: false, hostRunning: true, repaired: outcome.repaired, message: decision.action === "relaunch" ? "宿主未在限定时间内退出，启动入口已修复，请重开一次 Antigravity" : decision.message },
            `${decision.action}-only repaired=${outcome.repaired}`
          );
        }
        return this.status;
      }
      let connected = false;
      for (let i = 0; i < 60 && !connected; i++) {
        await new Promise((resolve) => {
        const timer = setTimeout(resolve, this.pollMs);
        timer.unref?.();
      });
        connected = !!(await this.discover().catch(() => null));
      }
      this.report(
        connected
          ? { state: "connected", connected: true, hostRunning: true, repaired: outcome.repaired, message: "已按连接参数重启并连上 Antigravity" }
          : { state: "needs-restart", connected: false, hostRunning: true, repaired: outcome.repaired, message: "已按连接参数重启宿主，等待连接建立" },
        `relaunched repair=${outcome.repaired} connected=${connected}`
      );
      return this.status;
    } finally {
      this.busy = false;
    }
  }
}

module.exports = { HostGuard, probeHosts, repairLaunchEntries, relaunchHost, relaunchScript, stripDebugArgs, withDebugArgs, hasDebugArgs, hostExeFromCommandLine, defaultStateDir, knownHostPaths, locateLinuxHostExe, configureLinuxConnectEntry, DEBUG_ARGS };
