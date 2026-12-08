// P0 Benchmark 3: Isolated Electron GPU / Renderer CPU Rate & Window Bisection Profiler
// Runs inside an isolated temp userData directory on isolated loopback port 27895, ZERO CDP host touch.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { performance } = require('node:perf_hooks');

const ROOT = path.resolve(__dirname, '..');

if (!process.versions.electron) {
  // Launcher wrapper: invoke via project's Electron binary cleanly
  const electronBin = require('electron');
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const res = spawnSync(electronBin, [__filename, ...process.argv.slice(2)], {
    cwd: ROOT,
    env,
    encoding: 'utf8',
    windowsHide: false,
    timeout: 180000,
  });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  process.exit(res.status ?? 1);
}

const { app, BrowserWindow, ipcMain } = require('electron');
const ISOLATED_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-gpu-bench-'));
const OUT_FILE = process.argv.find((a) => a.startsWith('--out='))?.slice(6) || '';
const ASSERT_GATE = process.argv.includes('--assert-gate');

app.setPath('userData', path.join(ISOLATED_DIR, 'userData'));
app.on('window-all-closed', () => {});

function sampleElectronProcessTree(rootPid) {
  const ps = [
    `$selfPid = $PID`,
    `$tree = Get-CimInstance Win32_Process | Where-Object { ($_.ProcessId -eq ${rootPid} -or $_.ParentProcessId -eq ${rootPid}) -and $_.ProcessId -ne $selfPid -and $_.Name -like 'electron*' }`,
    `$out = foreach ($c in $tree) {`,
    `  $p = Get-Process -Id $c.ProcessId -ErrorAction SilentlyContinue`,
    `  if ($p) {`,
    `    $role = 'main'`,
    `    if ($c.CommandLine -match '--type=([a-zA-Z0-9_-]+)') { $role = $Matches[1] }`,
    `    [PSCustomObject]@{ pid=$c.ProcessId; type=$role; cpu=[double]($p.CPU); ws=[double]($p.WorkingSet64) }`,
    `  }`,
    `}`,
    `$out | ConvertTo-Json -Compress`,
  ].join('; ');
  const raw = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
  }).trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [parsed];
}

async function sampleStage(label, durationMs = 6000, settleMs = 1500) {
  await new Promise((r) => setTimeout(r, settleMs));
  const s1 = sampleElectronProcessTree(process.pid);
  const t1 = performance.now();
  await new Promise((r) => setTimeout(r, durationMs));
  const s2 = sampleElectronProcessTree(process.pid);
  const dtSec = (performance.now() - t1) / 1000;

  const byPid1 = new Map(s1.map((x) => [x.pid, x]));
  const row = { label, dtSec: +dtSec.toFixed(2), totalCpuPct: 0, gpuCpuPct: 0, rendererCpuPct: 0, mainCpuPct: 0, totalWsMB: 0, procs: [] };
  for (const p2 of s2) {
    const p1 = byPid1.get(p2.pid);
    const dCpu = p1 ? Math.max(0, p2.cpu - p1.cpu) : 0;
    const pct = +((dCpu / dtSec) * 100).toFixed(2);
    const wsMB = +(p2.ws / 1048576).toFixed(1);
    row.totalCpuPct = +(row.totalCpuPct + pct).toFixed(2);
    row.totalWsMB = +(row.totalWsMB + wsMB).toFixed(1);
    if (p2.type === 'gpu-process') row.gpuCpuPct = +(row.gpuCpuPct + pct).toFixed(2);
    else if (p2.type === 'renderer') row.rendererCpuPct = +(row.rendererCpuPct + pct).toFixed(2);
    else if (p2.type === 'main') row.mainCpuPct = +(row.mainCpuPct + pct).toFixed(2);
    row.procs.push({ pid: p2.pid, type: p2.type, cpuPct: pct, wsMB });
  }
  return row;
}

function createHubWindow(show = true) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const w = new BrowserWindow({
      width: 1280,
      height: 820,
      show,
      backgroundColor: '#12101c',
      webPreferences: {
        preload: path.join(ROOT, 'src-hub', 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    w.loadFile(path.join(ROOT, 'src-hub', 'renderer', 'index.html'));
    w.webContents.once('did-finish-load', () => {
      resolve({ win: w, loadMs: +(performance.now() - t0).toFixed(1) });
    });
  });
}

app.whenReady().then(async () => {
  let exitCode = 0;
  try {
    ipcMain.handle('tools:get', () => null);
    const stages = [];
    stages.push(await sampleStage('0_bare_idle', 4500));

    const hub = await createHubWindow(true);
    const hubColdCreateMs = hub.loadMs;
    stages.push(await sampleStage('1a_hub_visible', 5000));

    hub.win.hide();
    stages.push(await sampleStage('1b_hub_hidden', 5000));

    hub.win.destroy();
    const hubWarmRecreateMs = [];
    for (let i = 0; i < 3; i++) {
      const w2 = await createHubWindow(false);
      hubWarmRecreateMs.push(w2.loadMs);
      await new Promise((r) => setTimeout(r, 80));
      w2.win.destroy();
      await new Promise((r) => setTimeout(r, 200));
    }

    const catDir = path.join(ISOLATED_DIR, 'cat');
    fs.mkdirSync(catDir, { recursive: true });
    fs.writeFileSync(path.join(catDir, 'settings.json'), JSON.stringify({
      hostWindowOnly: false,
      alwaysOnTop: false,
      clickThrough: true,
      contextAlertOn: false,
      x: 40,
      y: 40,
      scale: 220,
    }));
    const { createCatWidgetService } = require(path.join(ROOT, 'Antigravity-Cat-Widget/src/main/widget-service.cjs'));
    const { createHachimiPetService } = require(path.join(ROOT, 'Antigravity-Hachimi-Pet/src-app/electron/pet-service.cjs'));

    const catSvc = createCatWidgetService({ dataDir: catDir, enabled: true });
    catSvc.start();
    stages.push(await sampleStage('2a_cat_only_static', 6000, 5200));

    catSvc.apply?.({ characterPack: 'hive-neon' });
    stages.push(await sampleStage('2b_cat_only_apng', 6000, 5200));

    catSvc.setEnabled(false);
    const hachimiSvc = createHachimiPetService({ port: 27895, enabled: true, shellMode: 'electron' });
    await hachimiSvc.start();
    stages.push(await sampleStage('3_hachimi_only_electron', 7000, 5200));

    catSvc.setEnabled(true);
    stages.push(await sampleStage('4_both_pets_idle', 7000, 5500));

    catSvc.stop();
    hachimiSvc.stop();

    const payload = {
      benchmark: 'gpu-bisect',
      hubColdCreateMs,
      hubWarmRecreateMs,
      stages,
    };
    const json = JSON.stringify(payload, null, 2);
    if (OUT_FILE) {
      fs.mkdirSync(path.dirname(path.resolve(OUT_FILE)), { recursive: true });
      fs.writeFileSync(path.resolve(OUT_FILE), json + '\n');
    }
    process.stdout.write(json + '\n');

    if (ASSERT_GATE) {
      const both = stages.find((s) => s.label === '4_both_pets_idle');
      assert.ok(both, '4_both_pets_idle stage must exist');
      assert.ok(both.gpuCpuPct <= 10, `Idle dual-pet gpuCpuPct (${both.gpuCpuPct}%) must be <= 10%`);
    }
  } catch (err) {
    process.stderr.write(String(err?.stack || err) + '\n');
    exitCode = 1;
  } finally {
    try { fs.rmSync(ISOLATED_DIR, { recursive: true, force: true }); } catch {}
    app.exit(exitCode);
  }
});
