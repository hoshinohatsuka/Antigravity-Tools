/**
 * Native Linux host discovery, one-click debug launcher repair/relaunch,
 * and KDE/XDG login autostart management for Antigravity-Tools Hub.
 */
const {
  probeHosts,
  relaunchHost,
  locateLinuxHostExe,
  configureLinuxConnectEntry,
  DEBUG_ARGS,
} = require('../../shared/host-guard.cjs');
const { discover: discoverHostCdp } = require('../../shared/host.cjs');

/**
 * Create native Linux connection and autostart handlers for Hub main process.
 * @param {object} deps
 * @returns {{ connectLinuxHost: Function, configureLinuxAutostart: Function }}
 */
function createLinuxHostConnector({
  fs,
  os,
  path,
  spawn,
  dialog,
  ROOT,
  BRAND_PNG,
  hostGuard,
  skinSettings,
  getHubWin,
  getHostController,
  pushHubState,
  buildFullSnapshot,
}) {
  let linuxConnectInFlight = null;

  async function pollHostCdpReady(maxWaitMs = 12000) {
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      const hit = await discoverHostCdp().catch(() => null);
      if (hit) return hit;
      await new Promise((r) => {
        const t = setTimeout(r, 500);
        t.unref?.();
      });
    }
    return null;
  }

  async function syncConnectedHostUi() {
    await hostGuard.tick().catch(() => {});
    const hostController = getHostController?.();
    await hostController?.update?.(skinSettings.getAll())?.catch?.(() => {});
    pushHubState(true);
  }

  async function connectLinuxHostCore() {
    const existing = await discoverHostCdp().catch(() => null);
    if (existing) {
      await syncConnectedHostUi();
      return {
        ok: true,
        connected: true,
        message: '已连上 Antigravity 本机调试通道，可以直接切换皮肤与壁纸啦！',
        state: buildFullSnapshot(),
      };
    }

    let hostExe = locateLinuxHostExe({ stateDir: hostGuard.stateDir });
    if (!hostExe) {
      const hubWin = getHubWin?.();
      const parentWin = hubWin && !hubWin.isDestroyed() ? hubWin : undefined;
      const picked = await dialog.showOpenDialog(parentWin, {
        title: '请选择 Antigravity 可执行文件（如 antigravity）',
        properties: ['openFile'],
      });
      if (picked.canceled || !picked.filePaths?.[0]) {
        return { ok: false, cancelled: true, message: '未选择 Antigravity 可执行文件' };
      }
      hostExe = picked.filePaths[0];
    }

    const entryRes = configureLinuxConnectEntry({
      hostExe,
      stateDir: hostGuard.stateDir,
      iconPath: fs.existsSync(BRAND_PNG) ? BRAND_PNG : '',
    });

    const running = await probeHosts().catch(() => []);
    if (running.length > 0) {
      const unflagged = running.filter((h) => !h.debug);
      if (unflagged.length === 0) {
        const found = await pollHostCdpReady(8000);
        if (found) await syncConnectedHostUi();
        return {
          ok: true,
          connected: Boolean(found),
          message: found
            ? '已连上 Antigravity 本机调试通道！'
            : 'Antigravity 已携带调试参数启动，等待端口就绪后将自动连接…',
          state: buildFullSnapshot(),
        };
      }

      const hubWin = getHubWin?.();
      const parentWin = hubWin && !hubWin.isDestroyed() ? hubWin : undefined;
      const choice = await dialog.showMessageBox(parentWin, {
        type: 'question',
        buttons: ['重启 Antigravity 并立即连接', '仅保存连接入口（稍后手动重启）'],
        defaultId: 0,
        cancelId: 1,
        title: 'Antigravity-tools · 一键连接',
        message: '检测到 Antigravity 当前未开启本机调试端口',
        detail:
          `已生成桌面启动入口：${entryRes.desktopEntryPath || 'antigravity-tools-connected.desktop'}\n\n` +
          '点击「重启 Antigravity 并立即连接」将正常关闭当前 Antigravity 窗口并以调试模式重开；若你有未保存会话，请先保存或先选「仅保存连接入口」。',
      });
      if (choice.response !== 0) {
        await hostGuard.tick().catch(() => {});
        pushHubState(true);
        return {
          ok: true,
          connected: false,
          message: '已创建「Antigravity (Tools 连接)」桌面入口，手动重启一次 Antigravity 即可连上。',
          state: buildFullSnapshot(),
        };
      }

      const rel = await relaunchHost({
        hostExe,
        debugArgs: DEBUG_ARGS,
        pids: running.map((h) => h.pid),
      }).catch(() => ({ closed: false, started: false }));
      if (!rel.closed) {
        return {
          ok: false,
          connected: false,
          message: 'Antigravity 未能在限时内退出，请手动关闭后重开「Antigravity (Tools 连接)」',
          state: buildFullSnapshot(),
        };
      }
      const found = await pollHostCdpReady(12000);
      if (found) await syncConnectedHostUi();
      else {
        await hostGuard.tick().catch(() => {});
        pushHubState(true);
      }
      return {
        ok: true,
        connected: Boolean(found),
        message: found
          ? '已重启 Antigravity 并连接成功！现在可以自由换肤啦~'
          : '已按连接参数重启 Antigravity，正在等待调试端口就绪…',
        state: buildFullSnapshot(),
      };
    }

    try {
      const child = spawn(hostExe, DEBUG_ARGS.split(/\s+/).filter(Boolean), {
        cwd: path.dirname(hostExe),
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    } catch (err) {
      return {
        ok: false,
        connected: false,
        message: `启动 Antigravity 失败：${err?.message || err}`,
        state: buildFullSnapshot(),
      };
    }
    const found = await pollHostCdpReady(12000);
    if (found) await syncConnectedHostUi();
    else {
      await hostGuard.tick().catch(() => {});
      pushHubState(true);
    }
    return {
      ok: true,
      connected: Boolean(found),
      message: found
        ? '已启动 Antigravity 并连接成功！现在可以自由换肤啦~'
        : '已用调试参数启动 Antigravity，等待就绪后将自动连接…',
      state: buildFullSnapshot(),
    };
  }

  function connectLinuxHost() {
    if (linuxConnectInFlight) return linuxConnectInFlight;
    linuxConnectInFlight = connectLinuxHostCore().finally(() => {
      linuxConnectInFlight = null;
    });
    return linuxConnectInFlight;
  }

  async function configureLinuxAutostart() {
    const autostartDir = path.join(
      process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'),
      'autostart'
    );
    const desktopPath = path.join(autostartDir, 'antigravity-tools.desktop');
    const enabledNow = fs.existsSync(desktopPath);
    const hubWin = getHubWin?.();
    const parentWin = hubWin && !hubWin.isDestroyed() ? hubWin : undefined;
    const choice = await dialog.showMessageBox(parentWin, {
      type: 'question',
      buttons: [enabledNow ? '关闭开机自启' : '开启开机后台自启', '取消'],
      defaultId: 0,
      cancelId: 1,
      title: 'Antigravity-tools · 开机自启设置',
      message: enabledNow ? '当前已开启 Linux / KDE 登录自启' : '当前未开启 Linux / KDE 登录自启',
      detail: `自启配置文件：${desktopPath}`,
    });
    if (choice.response !== 0) {
      return { ok: false, cancelled: true };
    }
    if (enabledNow) {
      try {
        fs.rmSync(desktopPath, { force: true });
      } catch {}
      return { ok: true, enabled: false, message: '已关闭 Linux 开机自启' };
    }
    fs.mkdirSync(autostartDir, { recursive: true });
    const execCmd = !process.defaultApp
      ? `"${process.execPath}" --background`
      : `"${process.execPath}" "${ROOT}" --background`;
    const desktopLines = [
      '[Desktop Entry]',
      'Type=Application',
      'Version=1.0',
      'Name=Antigravity-tools',
      'Comment=Antigravity UI Customizer & Dual-Pet Hub',
      `Exec=${execCmd}`,
      ...(fs.existsSync(BRAND_PNG) ? [`Icon=${BRAND_PNG}`] : []),
      'Terminal=false',
      'X-GNOME-Autostart-enabled=true',
      '',
    ];
    fs.writeFileSync(desktopPath, desktopLines.join('\n'), 'utf8');
    return {
      ok: true,
      enabled: true,
      message: '已开启 Linux 开机后台自启 (~/.config/autostart/antigravity-tools.desktop)',
    };
  }

  return {
    connectLinuxHost,
    configureLinuxAutostart,
  };
}

module.exports = {
  createLinuxHostConnector,
};
