const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { _electron } = require('playwright');

const root = path.resolve(__dirname, '..');
const version = require('../package.json').version;
const testRoot = fs.mkdtempSync(path.join(root, 'dist', '安装验证-'));
const checks = [];
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

(async () => {
  try {
    const setup = path.join(root, 'dist/installers', `Antigravity-Tools-Setup-${version}-x64.exe`);
    const dir = path.join(testRoot, 'AntigravityTools');
    execFileSync(setup, ['--sandbox-install', dir], { env, timeout: 180000 });

    assert(fs.existsSync(path.join(dir, 'AntigravityTools.exe')));
    assert(fs.existsSync(path.join(dir, 'app-icon.ico')));
    assert.equal(fs.readFileSync(path.join(dir, '.antigravity-tools-install'), 'utf8').trim(), 'Tools');
    assert(fs.existsSync(path.join(dir, 'LICENSES.chromium.html')));
    assert(fs.existsSync(path.join(dir, 'resources/app/NOTICE.md')));
    assert(fs.existsSync(path.join(dir, 'resources/app/src-hub/main.cjs')));
    assert(fs.existsSync(path.join(dir, 'resources/app/src-labs/pixel-rts/pixel-rts-service.cjs')));
    assert(fs.existsSync(path.join(dir, 'resources/app/src-labs/code-galaxy/code-galaxy-service.cjs')));
    assert(fs.existsSync(path.join(dir, 'resources/app/assets/vendor/three.min.js')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-Hachimi-Pet/plugin/plugin.json')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-Cat-Widget/src/native/ForegroundHost.exe')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-Physics-Pet/native/PhysicsDesktopHost.exe')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-MischiefCat-Pet/native/MischiefCursorTug.exe')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-Hakimi3D-Pet/assets/model/Hakimi.glb')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-HakimiLoop-Pet/assets/sheets/manifest.json')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-MischiefCat-Pet/assets/sprites/idle_sit.png')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-MischiefCat-Pet/assets/memes/meme_friday_deploy.webp')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-Dream-Skin/assets/wallpapers/priestess-v1/wallpaper.jpg')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-Dream-Skin/assets/hakimi-theme/wallpapers/hakimi-starlight-bg.mp4')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-Dream-Skin/assets/community-kit/community-theme.css')));
    assert(fs.existsSync(path.join(dir, 'resources/app/Antigravity-Dream-Skin/assets/community-kit/pulse-ui.html')));
    assert(!fs.existsSync(path.join(dir, 'node_modules')));
    checks.push('Tools: self-contained unified extraction in non-ASCII directory with brand icon, licenses, dual pets & plugin payload');

    execFileSync(path.join(dir, 'StartupSettings.exe'), ['--self-test'], { env, timeout: 15000 });
    checks.push('Tools: autostart/link flags, shortcut repair idempotence and exact backup restore, isolated HKCU Run cleanup');

    const profileDir = path.join(testRoot, 'tools-profile');
    const verifyPort = '17899';
    const app = await _electron.launch({
      executablePath: path.join(dir, 'AntigravityTools.exe'),
      args: ['--data-dir=' + profileDir],
      env: { ...env, HACHIMI_PET_PORT: verifyPort },
      timeout: 30000,
    });
    try {
      // Wait for Control Center window (index.html) among opened windows
      let page = null;
      for (let i = 0; i < 40 && !page; i++) {
        for (const w of app.windows()) {
          if (w.url().includes('src-hub/renderer/index.html')) { page = w; break; }
        }
        if (!page) await new Promise((r) => setTimeout(r, 250));
      }
      assert(page, 'Control Center window must open');
      await page.waitForFunction(() => Boolean(window.toolsApi), {}, { timeout: 20000 });
      const state = await page.evaluate(() => window.toolsApi.get());
      assert.equal(state.version, version);
      const firstRunVisible = await page.locator('#first-run-mode-modal').isVisible();
      if (firstRunVisible) {
        await page.locator('#first-run-choose-dream').click();
        await page.waitForFunction(
          () => Boolean(document.getElementById('first-run-mode-modal')?.hidden),
          {},
          { timeout: 10000 }
        );
        checks.push('Tools: fresh v0.7.9 install displays First-Run Pro/Dream mode chooser and transitions cleanly');
      }
      assert.equal(await page.locator('.nav-btn').count(), 13, 'Installed Hub must expose all 13 tabs including Presets, BetterGravity, 17-Slot Widgets, and Cyber Labs');
      assert.equal(state.rpg.totalPoolCount, 24, 'Installed Hub must include 24-item Stardust Gacha pool');
      assert.equal(state.hub.catPetEnabled, true);
      assert.equal(state.hub.hachimiPetEnabled, true);
      assert.ok(state.skin && state.skin.settings);
      assert.ok(state.context);
      const heading = await page.locator('.brand h1').textContent();
      assert.equal(heading.trim(), '改造你的 Antigravity');

      // Verify preview mode tabs actually switch visibility (welcome -> chat -> art -> welcome)
      assert.equal(await page.locator('#mock-welcome').isVisible(), true);
      assert.equal(await page.locator('#mock-chat').isVisible(), false);
      await page.locator('[data-preview-view="chat"]').click();
      assert.equal(await page.locator('#mock-welcome').isVisible(), false, 'chat view must hide welcome view');
      assert.equal(await page.locator('#mock-chat').isVisible(), true, 'chat view must show chat preview');
      await page.locator('[data-preview-view="art"]').click();
      assert.equal(await page.locator('#mock-welcome').isVisible(), false, 'art view must hide welcome view');
      assert.equal(await page.locator('#mock-chat').isVisible(), false, 'art view must hide chat view');
      await page.locator('[data-preview-view="welcome"]').click();
      assert.equal(await page.locator('#mock-welcome').isVisible(), true);

      // Verify the bundled approval UI and IPC without issuing any host actions.
      await page.evaluate(() => document.querySelector('[data-tab="enhance"]').click());
      await page.locator('#approval-card').waitFor({state: 'visible'});
      assert.deepEqual(await page.locator('#approval-mode option').evaluateAll(options => options.map(o => o.value)), ['focus','tools']);
      const approval = await page.evaluate(() => window.toolsApi.approval('status'));
      assert.equal(approval.phase, 'off');
      assert.equal(approval.count, 0);
      for (const file of ['approval-panel.cjs','approval-service.cjs','approval-worker.cjs']) {
        assert(fs.existsSync(path.join(dir, 'resources/app/src-hub/domains', file)));
      }
      await page.selectOption('#approval-mode', 'tools');
      assert.match(await page.textContent('#approval-scope'), /终端|命令/);
      await page.selectOption('#approval-mode', 'focus');
      // Exercise the actual packaged thread against an empty profile, never a user's sessions.
      const savedAppData = await app.evaluate(() => process.env.APPDATA);
      try {
        await app.evaluate((_, value) => { process.env.APPDATA = value; }, profileDir);
        await page.click('#approval-check');
        await page.waitForFunction(async () => {
          const s = await window.toolsApi.approval('status');
          return s.phase === 'off' && s.events.some(line => line.includes('无法验证宿主'));
        }, null, { timeout: 12000 });
      } finally {
        await app.evaluate((_, value) => { process.env.APPDATA = value; }, savedAppData);
      }
      checks.push('Approval assistant: two modes, IPC, disabled by default, read-only worker on isolated profile');

      // Verify Hachimi bridge serves real HTML app (not 404 JSON "美观输出")
      const hRes = await fetch(`http://127.0.0.1:${verifyPort}/`);
      assert.equal(hRes.status, 200);
      assert.match(hRes.headers.get('content-type') || '', /text\/html/i);
      const hHtml = await hRes.text();
      assert.ok(hHtml.includes('<div id="root"></div>'));

      fs.mkdirSync(path.join(root, 'evidence'), { recursive: true });
      await page.screenshot({ path: path.join(root, 'evidence', 'installer-Tools.png') });
      checks.push('Tools: installed AntigravityTools.exe opens unified hub, switches preview views cleanly, and serves real Hachimi Pet HTML overlay');
    } finally {
      await app.close();
    }

    const worker = path.join(testRoot, 'Tools-uninstall.exe');
    fs.copyFileSync(path.join(dir, 'StartupSettings.exe'), worker);
    execFileSync(worker, ['--remove-root', dir], { env, timeout: 30000 });
    assert(!fs.existsSync(dir));
    checks.push('Tools: uninstall worker removes only marked install directory cleanly');

    const report = { checkedAt: new Date().toISOString(), version, result: 'pass', checks, secondComputerVerified: false };
    fs.writeFileSync(path.join(root, 'evidence/installer-report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    try { fs.rmSync(testRoot, { recursive: true, force: true }); } catch {}
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
