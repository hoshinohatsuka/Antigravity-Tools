/**
 * @file Hub Pro Engineering, System (ASAR/MCP/Mobile/Relay), Scheduled Tasks, Fork Tree & Git Checkpoints panel renderers (P5 modularization).
 * Loaded before renderer.cjs inside sandboxed Control Center window.
 */
(() => {
  function createHubProPanels({ api, $, getApplyState, toast }) {
    let lastWorkspacePresetsSig = '';
    let perfAsarBoxesInitialized = false;
    let lastSchedTasksSig = '';
    let lastForkTreeSig = '';
    let lastCheckpointsSig = '';

    const applyState = (res) => getApplyState()(res);

    function resetPerfAsarBoxes() {
      perfAsarBoxesInitialized = false;
    }

    function renderWorkspacePresets(data) {
      const presets = Array.isArray(data?.workspacePresets) ? data.workspacePresets : [];
      const s = data?.skin?.settings || {};
      const activeId = String(s.activeWorkspacePreset || data?.hub?.activeWorkspacePreset || '');
      const activeObj = presets.find((p) => p.id === activeId);
      const hasSnapshot = Boolean(data?.hub?.prePresetSnapshot);

      if ($('preset-active-badge')) {
        $('preset-active-badge').textContent = activeObj ? activeObj.name : '自定义配置';
      }
      if ($('preset-fork-tree-count')) {
        const activeBranches = Number(data?.forkTree?.activeCount || 0);
        $('preset-fork-tree-count').textContent = `${activeBranches} 条活跃分支`;
      }
      if ($('preset-checkpoint-count')) {
        const cpCount = Number(data?.gitCheckpoints?.totalCount || 0);
        $('preset-checkpoint-count').textContent = `${cpCount} 个检查点`;
      }
      if ($('preset-restore-btn')) {
        $('preset-restore-btn').hidden = !hasSnapshot;
      }
      if ($('preset-active-note')) {
        $('preset-active-note').textContent = activeObj
          ? `当前启用「${activeObj.name}」· ${activeObj.subtitle}`
          : '一键切换四大工作区预设（Claude Code Desktop · 星梦二次元 · 社区套件 Google Prism · 哈基米星海 Crystal）；退出预设可随时无损还原原开关。';
      }
      if ($('preset-quick-statusline-toggle')) $('preset-quick-statusline-toggle').checked = Boolean(s.proStatuslineEnabled);
      if ($('preset-quick-palette-toggle')) $('preset-quick-palette-toggle').checked = Boolean(s.commandPaletteEnabled);
      if ($('preset-quick-fork-toggle')) $('preset-quick-fork-toggle').checked = Boolean(s.forkChatEnabled);
      if ($('preset-quick-compact-toggle')) $('preset-quick-compact-toggle').checked = Boolean(s.enhancedCompactEnabled);
      if ($('preset-quick-periodic-toggle')) $('preset-quick-periodic-toggle').checked = Boolean(s.periodicTableModelPickerEnabled);

      const grid = $('workspace-presets-grid');
      if (!grid) return;
      const sig = JSON.stringify({ activeId, ids: presets.map((p) => p.id) });
      if (sig === lastWorkspacePresetsSig) return;
      lastWorkspacePresetsSig = sig;
      grid.innerHTML = '';

      for (const p of presets) {
        const card = document.createElement('div');
        card.className = 'preset-showcase-card' + (activeId === p.id ? ' active' : '');
        card.dataset.workspacePresetCard = p.id;

        const head = document.createElement('div');
        head.className = 'row-between';
        const titleWrap = document.createElement('div');
        const strong = document.createElement('strong');
        strong.style.fontSize = '13px';
        strong.textContent = p.name;
        titleWrap.appendChild(strong);
        const badge = document.createElement('span');
        badge.className = 'badge' + (p.track === 'pro' ? ' gif' : '');
        badge.textContent = activeId === p.id ? '当前生效' : (p.badge || (p.track === 'pro' ? '工程' : '创意'));
        head.append(titleWrap, badge);

        const sub = document.createElement('p');
        sub.className = 'hint';
        sub.style.margin = '0';
        sub.textContent = p.subtitle;

        const swatches = document.createElement('div');
        swatches.className = 'preset-dual-swatch';
        for (const [label, sw] of [['☀ 浅色', p.swatches?.light], ['🌙 深色', p.swatches?.dark]]) {
          const strip = document.createElement('div');
          strip.className = 'preset-swatch-strip';
          strip.style.background = sw?.bg || '#1f1e1d';
          strip.style.color = sw?.ink || '#eceae4';
          const lbl = document.createElement('span');
          lbl.textContent = label;
          const dots = document.createElement('span');
          dots.className = 'preset-swatch-dots';
          for (const c of [sw?.sidebar, sw?.card, sw?.accent]) {
            const d = document.createElement('span');
            d.className = 'preset-swatch-dot';
            d.style.background = c || '#888';
            dots.appendChild(d);
          }
          strip.append(lbl, dots);
          swatches.appendChild(strip);
        }

        const ul = document.createElement('ul');
        ul.className = 'preset-highlights';
        for (const h of p.highlights || []) {
          const li = document.createElement('li');
          li.textContent = h;
          ul.appendChild(li);
        }

        const foot = document.createElement('div');
        foot.className = 'row-between';
        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = activeId === p.id ? 'btn-sm' : 'btn-primary';
        applyBtn.dataset.applyWorkspacePreset = p.id;
        applyBtn.textContent = activeId === p.id ? '✓ 已应用（点击重刷）' : `⚡ 一键应用 ${p.name}`;
        applyBtn.onclick = async () => {
          const res = await api.applyWorkspacePreset(p.id, { switchTrack: true });
          if (res) applyState(res);
          toast(`已应用界面预设：${p.name}`);
        };
        foot.appendChild(applyBtn);

        card.append(head, sub, swatches, ul, foot);
        grid.appendChild(card);
      }
    }

    function renderFirstRunModeModal(data) {
      const modal = $('first-run-mode-modal');
      if (!modal) return;
      const chosen = data?.hub?.firstRunModeChosen !== false;
      modal.hidden = chosen;
    }

    function renderEpoch4System(data) {
      const mcp = data.epoch4?.mcp;
      if (mcp) {
        if ($('mcp-status-badge')) {
          $('mcp-status-badge').textContent = mcp.registered && mcp.skillInstalled
            ? '已注册 · Skill 就绪'
            : mcp.registered
              ? '已注册 MCP'
              : '未注册';
        }
        if ($('mcp-config-path')) {
          $('mcp-config-path').textContent = mcp.mcpConfigPath || '~/.gemini/antigravity/mcp_config.json';
        }
      }
      const asar = data.asarStatus || data.epoch4?.asar;
      if (asar) {
        const host = asar.host || {};
        const startup = asar.startup || {};
        if ($('asar-status-badge')) {
          if (!host.found) {
            $('asar-status-badge').textContent = '纯 CDP（未发现 ASAR）';
          } else if (host.integrity?.blocked) {
            $('asar-status-badge').textContent = '完整性锁已拦截';
          } else if (host.patched && startup.patched) {
            $('asar-status-badge').textContent = '双补丁已激活';
          } else if (host.patched) {
            $('asar-status-badge').textContent = '主进程引导已激活';
          } else if (startup.patched) {
            $('asar-status-badge').textContent = '0ms 首帧已激活';
          } else {
            $('asar-status-badge').textContent = '纯 CDP 零侵入';
          }
        }
        if ($('asar-target-path')) {
          $('asar-target-path').textContent = host.found ? host.asarPath : '未检测到本地 Antigravity resources/app.asar';
        }
        if ($('asar-integrity-note')) {
          if (!host.found) {
            $('asar-integrity-note').textContent = '当前工作机未检测到本地 Antigravity 安装目录，将继续以纯 CDP 模式无损运行。';
          } else if (host.integrity?.blocked) {
            $('asar-integrity-note').textContent = '⚠ 检测到宿主开启了 Electron ASAR 完整性校验锁，直接写入将闪退，本工具已自动禁止写入。';
          } else {
            const thirdParty = [
              host.hasLocalization ? '汉化补丁' : '',
              host.hasMemeRenderer ? '表情包渲染' : '',
            ].filter(Boolean).join('、');
            $('asar-integrity-note').textContent = thirdParty
              ? `已通过完整性安全预检 · 检测到第三方共存补丁：${thirdParty}（增量写入/还原均完整保留）`
              : '已通过完整性安全预检 · 修改前强制弹窗确认并保留 app.asar.bak。';
          }
        }
        const perf = asar.perf || {};
        const pp = perf.patches || {};
        if (!perfAsarBoxesInitialized) {
          perfAsarBoxesInitialized = true;
          if ($('asar-perf-coldboot')) $('asar-perf-coldboot').checked = Boolean(pp.coldBootCache);
          if ($('asar-perf-preexec')) $('asar-perf-preexec').checked = Boolean(pp.preExecScheduler);
          if ($('asar-perf-guardian')) $('asar-perf-guardian').checked = Boolean(pp.updateGuardian);
        }
        if ($('asar-perf-status-note')) {
          if (!perf.found) {
            $('asar-perf-status-note').textContent = '未检测到本地 app.asar，将继续使用纯 CDP 模式。';
          } else if (perf.driftDetected) {
            $('asar-perf-status-note').textContent = '⚠ 更新守护检测到宿主 ASAR 已变化/漂移，建议核验并重新应用或还原。';
          } else if (perf.anyPatched) {
            const activeLabels = [
              pp.coldBootCache ? '冷启动缓存' : '',
              pp.preExecScheduler ? 'JS 预执行调度' : '',
              pp.updateGuardian ? '更新守护' : '',
            ].filter(Boolean).join(' + ');
            $('asar-perf-status-note').textContent = `已激活高级性能补丁：${activeLabels}`;
          } else {
            $('asar-perf-status-note').textContent = '当前未写入高级性能补丁，保持纯 CDP 零侵入。';
          }
        }
      }
    }

    function renderEpoch5System(data) {
      const mobile = data.epoch5?.mobile;
      if (mobile) {
        const bridge = mobile.bridge || {};
        const relay = mobile.relay || {};
        const devices = Array.isArray(mobile.devices) ? mobile.devices : [];
        const pairCodes = Array.isArray(mobile.activePairCodes) ? mobile.activePairCodes : [];

        if ($('mobile-status-badge')) {
          if (!bridge.enabled) {
            $('mobile-status-badge').textContent = '默认关闭';
          } else if (bridge.mode === 'port-conflict') {
            $('mobile-status-badge').textContent = '端口冲突';
          } else if (bridge.active) {
            $('mobile-status-badge').textContent = bridge.lanEnabled ? `局域网运行中 :${bridge.effectivePort}` : `本机回环 :${bridge.effectivePort}`;
          } else {
            $('mobile-status-badge').textContent = '启动中';
          }
        }
        if ($('mobile-bridge-enabled')) $('mobile-bridge-enabled').checked = Boolean(bridge.enabled);
        if ($('mobile-bridge-lan')) $('mobile-bridge-lan').checked = Boolean(bridge.lanEnabled);
        const caps = bridge.capabilities || data.hub || {};
        if ($('mobile-cap-sync-readonly')) $('mobile-cap-sync-readonly').checked = Boolean(caps.mobileSyncReadOnly);
        if ($('mobile-cap-bidir-chat')) $('mobile-cap-bidir-chat').checked = Boolean(caps.mobileBidirectionalChat);
        if ($('mobile-cap-remote-ctrl')) $('mobile-cap-remote-ctrl').checked = Boolean(caps.mobileRemoteControl);
        if ($('mobile-cap-reverse-tunnel')) $('mobile-cap-reverse-tunnel').checked = Boolean(caps.mobileReverseTunnel);
        if ($('mobile-bridge-port') && document.activeElement !== $('mobile-bridge-port')) {
          $('mobile-bridge-port').value = bridge.port || 28016;
        }
        if ($('mobile-bridge-urls')) {
          if (!bridge.enabled) {
            $('mobile-bridge-urls').textContent = '默认关闭 · 零端口监听';
          } else if (bridge.error) {
            $('mobile-bridge-urls').textContent = bridge.error;
          } else if (bridge.active) {
            const urls = bridge.lanEnabled && bridge.lanUrls?.length
              ? bridge.lanUrls.join(' · ')
              : `http://127.0.0.1:${bridge.effectivePort}`;
            $('mobile-bridge-urls').textContent = urls;
          } else {
            $('mobile-bridge-urls').textContent = '未监听';
          }
        }

        const latestPair = pairCodes.length ? pairCodes[pairCodes.length - 1] : null;
        if ($('mobile-pair-code')) {
          $('mobile-pair-code').textContent = latestPair?.code || '------';
        }
        if ($('mobile-pair-expiry')) {
          if (latestPair?.expiresAt) {
            const remSec = Math.max(0, Math.round((latestPair.expiresAt - Date.now()) / 1000));
            $('mobile-pair-expiry').textContent = `一次性配对码有效（剩余约 ${Math.floor(remSec / 60)}分${remSec % 60}秒 · 输错 5 次锁定）`;
          } else {
            $('mobile-pair-expiry').textContent = '点击右侧按钮签发一次性配对码（有效期 5 分钟，连续输错 5 次自动锁定）';
          }
        }

        if ($('mobile-devices-summary')) {
          $('mobile-devices-summary').textContent = `已配对设备 (${devices.length})`;
        }
        if ($('mobile-revoke-all-btn')) {
          $('mobile-revoke-all-btn').disabled = devices.length === 0;
        }
        const listEl = $('mobile-devices-list');
        if (listEl) {
          listEl.innerHTML = '';
          if (!devices.length) {
            const empty = document.createElement('span');
            empty.className = 'hint';
            empty.textContent = '暂无已配对移动设备';
            listEl.append(empty);
          } else {
            for (const dev of devices) {
              const row = document.createElement('div');
              row.className = 'mobile-device-row';
              const meta = document.createElement('span');
              meta.textContent = `${dev.deviceName || dev.deviceId} (${dev.role === 'admin' ? '管理员' : '成员'}) · ${dev.remoteAddress || 'loopback'}`;
              const revBtn = document.createElement('button');
              revBtn.type = 'button';
              revBtn.className = 'btn-sm';
              revBtn.textContent = '吊销';
              revBtn.onclick = async () => {
                const next = await api.revokeMobileDevice(dev.deviceId, false);
                if (next) applyState(next);
                toast(`已吊销设备：${dev.deviceName || dev.deviceId}`);
              };
              row.append(meta, revBtn);
              listEl.append(row);
            }
          }
        }

        if ($('mobile-relay-host') && document.activeElement !== $('mobile-relay-host')) {
          $('mobile-relay-host').value = relay.host || '';
        }
        if ($('mobile-relay-user') && document.activeElement !== $('mobile-relay-user')) {
          $('mobile-relay-user').value = relay.username || 'ubuntu';
        }
        if ($('mobile-relay-port') && document.activeElement !== $('mobile-relay-port')) {
          $('mobile-relay-port').value = relay.port || 22;
        }
        if ($('mobile-relay-remote-port') && document.activeElement !== $('mobile-relay-remote-port')) {
          $('mobile-relay-remote-port').value = relay.remotePort || 28016;
        }
        if ($('mobile-relay-fingerprint') && document.activeElement !== $('mobile-relay-fingerprint')) {
          $('mobile-relay-fingerprint').value = relay.hostFingerprint || '';
        }
        const tunnel = relay.tunnel || {};
        if ($('mobile-relay-tunnel-badge')) {
          const tLabels = {
            connected: '隧道已连接',
            connecting: '握手中…',
            reconnecting: `重连中 (${tunnel.reconnectAttempts || 0})`,
            error: '连接异常',
            stopped: '未连接',
          };
          $('mobile-relay-tunnel-badge').textContent = tLabels[tunnel.state] || '未连接';
          $('mobile-relay-tunnel-badge').className = 'badge' + (tunnel.state === 'connected' ? ' vid' : '');
        }
        if ($('mobile-relay-tunnel-note')) {
          if (tunnel.error) {
            $('mobile-relay-tunnel-note').textContent = tunnel.error;
          } else if (tunnel.state === 'connected') {
            $('mobile-relay-tunnel-note').textContent = `SSH 反向穿透运行中 · 已验证指纹：${relay.hostFingerprint || 'known_hosts'}`;
          } else if (relay.hostFingerprint && relay.hasKnownHost) {
            $('mobile-relay-tunnel-note').textContent = `已信任主机指纹 (${relay.hostFingerprint})，点击「核验指纹并连接隧道」可启动 ssh -R。`;
          } else {
            $('mobile-relay-tunnel-note').textContent = 'SSH 隧道未启动；连接前强制弹窗核验远程主机 SHA256 指纹（StrictHostKeyChecking=yes）。';
          }
        }
        if ($('mobile-relay-pubkey')) {
          $('mobile-relay-pubkey').textContent = relay.publicKey || '尚未生成 Ed25519 密钥对（私钥仅保存在本机 0600 文件，绝不显示）';
        }
      }

      const updater = data.epoch5?.updater;
      if (updater) {
        if ($('updater-status-badge')) {
          const badgeLabels = {
            idle: '手动触发',
            checking: '检查中…',
            'up-to-date': '已是最新',
            'update-available': '有新版本',
            done: '更新完成',
            error: '检查异常',
          };
          $('updater-status-badge').textContent = badgeLabels[updater.state] || '手动触发';
        }
        if ($('updater-current-ver')) $('updater-current-ver').textContent = `v${updater.currentVersion || '0.7.9'}`;
        if ($('updater-latest-ver')) $('updater-latest-ver').textContent = updater.latestVersion ? `v${updater.latestVersion}` : '待检查';
        if ($('updater-source-label')) $('updater-source-label').textContent = updater.sourceLabel || '—';
        if ($('updater-message')) $('updater-message').textContent = updater.message || '';
      }
    }

    function renderScheduledTasks(data) {
      const sched = data?.scheduledTasks;
      if (!sched) return;
      const badge = $('sched-tasks-badge');
      if (badge) {
        const pauseNote = sched.pausedCount > 0 ? ' · 宿主离线暂停' : '';
        badge.textContent = `${sched.enabledCount || 0} / ${sched.totalCount || 0} 启用${pauseNote}`;
        badge.className = 'badge' + (sched.enabledCount > 0 && sched.pausedCount === 0 ? ' vid' : '');
      }
      const listEl = $('sched-tasks-list');
      if (!listEl) return;
      const tasks = Array.isArray(sched.tasks) ? sched.tasks : [];
      const sig = JSON.stringify(tasks.map((t) => [t.id, t.name, t.prompt, t.mode, t.intervalMinutes, t.cronExpr, t.enabled, t.lastStatus, t.pausedByOffline, t.runCount]));
      if (sig === lastSchedTasksSig) return;
      lastSchedTasksSig = sig;

      listEl.textContent = '';
      if (!tasks.length) {
        const empty = document.createElement('p');
        empty.className = 'hint';
        empty.style.marginTop = '8px';
        empty.textContent = '暂无定时任务；添加后仅在启用至少 1 个任务且宿主在线时自动投递。';
        listEl.appendChild(empty);
        return;
      }

      for (const task of tasks) {
        const card = document.createElement('div');
        card.className = 'sched-task-item';
        card.dataset.taskId = task.id;

        const head = document.createElement('div');
        head.className = 'sched-task-head';

        const title = document.createElement('span');
        title.className = 'sched-task-title';
        title.textContent = task.name || '定时任务';

        const ctrlRow = document.createElement('div');
        ctrlRow.className = 'row';
        ctrlRow.style.gap = '6px';

        const swWrap = document.createElement('label');
        swWrap.className = 'toggle compact';
        swWrap.style.margin = '0';
        const swTxt = document.createElement('span');
        swTxt.textContent = task.enabled ? '启用' : '停用';
        const sw = document.createElement('input');
        sw.type = 'checkbox';
        sw.checked = Boolean(task.enabled);
        sw.onchange = async (e) => {
          const res = await api.toggleScheduledTask(task.id, e.target.checked);
          if (res) applyState(res);
          toast(e.target.checked ? `已启用定时任务「${task.name}」` : `已停用定时任务「${task.name}」`);
        };
        swWrap.append(swTxt, sw);

        const runBtn = document.createElement('button');
        runBtn.type = 'button';
        runBtn.className = 'btn-sm';
        runBtn.textContent = '▶ 立即执行';
        runBtn.onclick = async () => {
          const res = await api.runScheduledTaskNow(task.id);
          if (res) applyState(res);
          const r = res?.schedResult;
          toast(r?.ok ? `已投递定时任务「${task.name}」` : (r?.error || '投递失败'));
        };

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-sm';
        delBtn.textContent = '删除';
        delBtn.onclick = async () => {
          const res = await api.deleteScheduledTask(task.id);
          if (res) applyState(res);
          toast(`已删除定时任务「${task.name}」`);
        };

        ctrlRow.append(swWrap, runBtn, delBtn);
        head.append(title, ctrlRow);

        const promptEl = document.createElement('div');
        promptEl.className = 'sched-task-prompt';
        promptEl.textContent = task.prompt || '';

        const metaEl = document.createElement('div');
        metaEl.className = 'sched-task-meta';
        const cycleText = task.mode === 'cron' ? `Cron: ${task.cronExpr}` : `每 ${task.intervalMinutes} 分钟`;
        const stateText = task.pausedByOffline
          ? '状态：宿主未连接（已暂停）'
          : `状态：${task.lastStatus || (task.enabled ? '待触发' : '已停用')}`;
        const countText = `已执行 ${task.runCount || 0} 次`;
        for (const piece of [cycleText, stateText, countText]) {
          const sp = document.createElement('span');
          sp.textContent = piece;
          metaEl.appendChild(sp);
        }

        card.append(head, promptEl, metaEl);
        listEl.appendChild(card);
      }
    }

    function renderForkTree(data) {
      const ft = data?.forkTree;
      if (!ft) return;
      const badge = $('fork-tree-badge');
      if (badge) {
        const wtNote = ft.worktreeCount > 0 ? ` · ${ft.worktreeCount} Worktree` : '';
        badge.textContent = `${ft.activeCount || 0} 活跃 / ${ft.totalCount || 0} 总计${wtNote}`;
        badge.className = 'badge' + (ft.activeCount > 0 ? ' vid' : '');
      }
      const listEl = $('fork-tree-list');
      if (!listEl) return;
      const nodes = Array.isArray(ft.nodes) ? ft.nodes : [];
      const sig = JSON.stringify(nodes.map((n) => [
        n.id, n.parentNodeId, n.label, n.strategy, n.source,
        n.turnIndex, n.totalTurns, n.branchName, n.worktreePath,
        n.worktreeExists, n.status, n.savedPercent, n.estimatedTokens,
      ]));
      if (sig === lastForkTreeSig) return;
      lastForkTreeSig = sig;

      const diffBox = $('fork-tree-diff-box');
      listEl.textContent = '';
      if (!nodes.length) {
        const empty = document.createElement('p');
        empty.className = 'hint';
        empty.textContent = '暂无分叉记录；可在上方选择策略点击「立即分叉当前对话」，或在宿主回答旁点击「🌿 分叉至此」。';
        listEl.appendChild(empty);
        if (diffBox) {
          diffBox.hidden = true;
          diffBox.textContent = '';
          delete diffBox.dataset.nodeId;
        }
        return;
      }

      const flatRows = [];
      const visited = new Set();
      function walkRoots(items, depth) {
        if (!Array.isArray(items)) return;
        for (const item of items) {
          if (!item || visited.has(item.id)) continue;
          visited.add(item.id);
          flatRows.push({ node: item, depth });
          if (Array.isArray(item.children) && item.children.length) {
            walkRoots(item.children, depth + 1);
          }
        }
      }
      walkRoots(ft.roots, 0);
      for (const item of nodes) {
        if (!visited.has(item.id)) {
          visited.add(item.id);
          flatRows.push({ node: item, depth: 0 });
        }
      }

      const strategyLabels = {
        verbatim: '原样继承',
        'compact-checkpoint': '省流检查点',
        worktree: 'Git Worktree',
      };

      for (const { node, depth } of flatRows) {
        const card = document.createElement('div');
        card.className = 'fork-tree-node' + (node.status === 'archived' ? ' is-archived' : '');
        card.dataset.forkNodeId = node.id;
        if (depth > 0) {
          card.style.marginLeft = Math.min(depth, 4) * 18 + 'px';
        }

        const head = document.createElement('div');
        head.className = 'fork-tree-node-head';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'fork-tree-node-title';
        titleWrap.textContent = `${depth > 0 ? '↳ ' : '🌿 '}${node.label || '分支会话'}`;

        const badgeRow = document.createElement('div');
        badgeRow.className = 'row';
        badgeRow.style.gap = '6px';

        const stratBadge = document.createElement('span');
        stratBadge.className = 'badge' + (node.strategy === 'worktree' ? ' vid' : '');
        const saveTag = node.savedPercent > 0 ? ` -${node.savedPercent}%` : '';
        stratBadge.textContent = (strategyLabels[node.strategy] || node.strategy || '原样继承') + saveTag;
        badgeRow.appendChild(stratBadge);

        if (node.status === 'archived') {
          const archBadge = document.createElement('span');
          archBadge.className = 'badge';
          archBadge.textContent = '已归档';
          badgeRow.appendChild(archBadge);
        }

        head.append(titleWrap, badgeRow);

        const metaEl = document.createElement('div');
        metaEl.className = 'fork-tree-meta';
        const parts = [
          node.source === 'transcript' ? 'Transcript 无损' : 'DOM 回退',
          `第 ${node.turnIndex || 0}/${node.totalTurns || 0} 轮`,
          `~${node.estimatedTokens || 0} tokens`,
        ];
        if (node.branchName) parts.push(`分支 ${node.branchName}`);
        if (Array.isArray(node.touchedFiles) && node.touchedFiles.length) {
          parts.push(`关联 ${node.touchedFiles.length} 个文件`);
        }
        metaEl.textContent = parts.join(' · ');

        const actions = document.createElement('div');
        actions.className = 'fork-tree-actions';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn-sm';
        copyBtn.textContent = '📋 复制';
        copyBtn.onclick = async () => {
          try {
            await navigator.clipboard?.writeText(node.seedPrompt || '');
            toast(`已复制分支「${node.label}」上下文`);
          } catch {
            toast('剪贴板写入失败');
          }
        };

        const reseedBtn = document.createElement('button');
        reseedBtn.type = 'button';
        reseedBtn.className = 'btn-sm';
        reseedBtn.textContent = '♻ 重新填入';
        reseedBtn.onclick = async () => {
          const res = await api.reseedForkNode(node.id);
          if (res) applyState(res);
          const r = res?.forkTreeResult;
          if (r?.ok) {
            toast(r.method === 'host'
              ? `已重新注入分支「${node.label}」到宿主新对话`
              : `宿主离线，已将「${node.label}」复制到剪贴板`);
          } else {
            toast(r?.error || '重新填入失败');
          }
        };

        actions.append(copyBtn, reseedBtn);

        if (node.worktreePath && node.worktreeExists) {
          const diffBtn = document.createElement('button');
          diffBtn.type = 'button';
          diffBtn.className = 'btn-sm';
          diffBtn.textContent = '🔍 查看 Diff';
          diffBtn.onclick = async () => {
            const res = await api.previewForkDiff(node.id);
            if (res) applyState(res);
            const r = res?.forkTreeResult;
            if (r?.ok && diffBox) {
              diffBox.dataset.nodeId = node.id;
              diffBox.textContent = `[${r.branchName || node.branchName}] ${r.worktreePath}\n${r.statusShort}\n\n${r.diffStat}`;
              diffBox.hidden = false;
              toast(`已加载「${node.label}」只读 Diff 预览`);
            } else {
              toast(r?.error || '查看 Diff 失败');
            }
          };

          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'btn-sm';
          openBtn.textContent = '📁 打开目录';
          openBtn.onclick = async () => {
            const res = await api.openForkWorktree(node.id);
            if (res) applyState(res);
            toast(res?.forkTreeResult?.ok ? `已打开目录：${node.worktreePath}` : (res?.forkTreeResult?.error || '打开目录失败'));
          };

          const cleanBtn = document.createElement('button');
          cleanBtn.type = 'button';
          cleanBtn.className = 'btn-sm';
          cleanBtn.textContent = '🧹 清理 Worktree';
          cleanBtn.onclick = async () => {
            const res = await api.cleanupForkWorktree(node.id, {});
            if (res) applyState(res);
            if (res?.forkTreeResult?.ok && diffBox && diffBox.dataset.nodeId === node.id) {
              diffBox.hidden = true;
              diffBox.textContent = '';
              delete diffBox.dataset.nodeId;
            }
            toast(res?.forkTreeResult?.ok ? `已归档并清理 Worktree：${node.branchName || node.label}` : (res?.forkTreeResult?.error || '清理失败'));
          };

          actions.append(diffBtn, openBtn, cleanBtn);
        }

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-sm';
        delBtn.textContent = '🗑 删除';
        delBtn.onclick = async () => {
          const res = await api.deleteForkNode(node.id);
          if (res) applyState(res);
          if (res?.forkTreeResult?.ok && diffBox && diffBox.dataset.nodeId === node.id) {
            diffBox.hidden = true;
            diffBox.textContent = '';
            delete diffBox.dataset.nodeId;
          }
          toast(res?.forkTreeResult?.ok ? `已删除分支记录「${node.label}」` : (res?.forkTreeResult?.error || '删除失败'));
        };

        actions.appendChild(delBtn);
        card.append(head, metaEl, actions);
        listEl.appendChild(card);
      }
    }

    function renderGitCheckpoints(data) {
      const gitSt = data?.workspaceGit;
      const cpSnap = data?.gitCheckpoints;
      const gitBadge = $('checkpoint-git-badge');
      if (gitBadge) {
        if (gitSt?.isGitRepo) {
          const dirty = Number(gitSt.dirtyCount || 0);
          gitBadge.textContent = `🌿 ${gitSt.branchName || 'HEAD'}${dirty > 0 ? ` · ● ${dirty}` : ' · ✓ 干净'}`;
          gitBadge.className = 'badge' + (dirty > 0 ? ' vid' : '');
        } else {
          gitBadge.textContent = '非 Git 目录';
          gitBadge.className = 'badge';
        }
      }
      const countBadge = $('checkpoint-count-badge');
      if (countBadge) {
        const total = Number(cpSnap?.totalCount || 0);
        countBadge.textContent = `${total} 个检查点`;
        countBadge.className = 'badge' + (total > 0 ? ' vid' : '');
      }

      const listEl = $('checkpoint-list');
      if (!listEl || !cpSnap) return;
      const cps = Array.isArray(cpSnap.checkpoints) ? cpSnap.checkpoints : [];
      const sig = JSON.stringify(cps.map((c) => [c.id, c.label, c.branchName, c.commitHash, c.dirtyCount, c.autoGuard, (c.changedFiles || []).length]));
      if (sig === lastCheckpointsSig) return;
      lastCheckpointsSig = sig;

      const diffBox = $('checkpoint-diff-box');
      listEl.textContent = '';
      if (!cps.length) {
        const empty = document.createElement('p');
        empty.className = 'hint';
        empty.textContent = '暂无 Git 检查点；点击上方「立即创建 Git 检查点」或开启每轮自动快照即可零污染记录工作区状态。';
        listEl.appendChild(empty);
        if (diffBox) {
          diffBox.hidden = true;
          diffBox.textContent = '';
          delete diffBox.dataset.checkpointId;
        }
        return;
      }

      for (const cp of cps) {
        const card = document.createElement('div');
        card.className = 'fork-tree-node';
        card.dataset.checkpointId = cp.id;

        const head = document.createElement('div');
        head.className = 'fork-tree-node-head';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'fork-tree-node-title';
        titleWrap.textContent = `${cp.autoGuard ? '🤖 ' : '📸 '}${cp.label || cp.id}`;

        const badgeRow = document.createElement('div');
        badgeRow.className = 'row';
        badgeRow.style.gap = '6px';

        const hashBadge = document.createElement('span');
        hashBadge.className = 'badge';
        hashBadge.textContent = (cp.commitHash || '').slice(0, 7) || 'ref';
        badgeRow.appendChild(hashBadge);

        if (cp.autoGuard) {
          const autoBadge = document.createElement('span');
          autoBadge.className = 'badge vid';
          autoBadge.textContent = '自动守护';
          badgeRow.appendChild(autoBadge);
        }
        head.append(titleWrap, badgeRow);

        const metaEl = document.createElement('div');
        metaEl.className = 'fork-tree-meta';
        const filesCount = Array.isArray(cp.changedFiles) ? cp.changedFiles.length : 0;
        const metaParts = [
          cp.branchName ? `分支 ${cp.branchName}` : 'Git',
          `相对 HEAD ${filesCount} 个变更文件`,
        ];
        if (cp.turnIndex > 0) metaParts.push(`第 ${cp.turnIndex} 轮`);
        metaEl.textContent = metaParts.join(' · ');

        const actions = document.createElement('div');
        actions.className = 'fork-tree-actions';

        const diffBtn = document.createElement('button');
        diffBtn.type = 'button';
        diffBtn.className = 'btn-sm';
        diffBtn.textContent = '🔍 查看 Diff';
        diffBtn.onclick = async () => {
          const res = await api.previewGitCheckpointDiff(cp.id);
          if (res) applyState(res);
          const r = res?.checkpointResult;
          if (r?.ok && diffBox) {
            diffBox.dataset.checkpointId = cp.id;
            diffBox.textContent = `[检查点 ${r.label} · ${r.commitHash} · ${r.branchName}]\n--- 相对 HEAD ---\n${r.vsBaseStat}\n\n--- 相对当前工作区 ---\n${r.vsCurrentStat}\n\n${r.vsCurrentDiff}`;
            diffBox.hidden = false;
            toast(`已加载检查点「${cp.label}」Diff`);
          } else {
            toast(r?.error || '生成检查点 Diff 失败');
          }
        };

        const restoreBtn = document.createElement('button');
        restoreBtn.type = 'button';
        restoreBtn.className = 'btn-sm';
        restoreBtn.textContent = '⏪ 安全回滚';
        restoreBtn.onclick = async () => {
          const res = await api.restoreGitCheckpoint(cp.id, { createBackup: true });
          if (res) applyState(res);
          const r = res?.checkpointResult;
          if (r?.ok) {
            toast(`已安全回滚至「${cp.label}」（回滚前已自动创建保护备份）`);
          } else {
            toast(r?.error || '回滚检查点失败');
          }
        };

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-sm';
        delBtn.textContent = '🗑 删除';
        delBtn.onclick = async () => {
          const res = await api.deleteGitCheckpoint(cp.id);
          if (res) applyState(res);
          if (res?.checkpointResult?.ok && diffBox && diffBox.dataset.checkpointId === cp.id) {
            diffBox.hidden = true;
            diffBox.textContent = '';
            delete diffBox.dataset.checkpointId;
          }
          toast(res?.checkpointResult?.ok ? `已删除检查点「${cp.label}」` : (res?.checkpointResult?.error || '删除检查点失败'));
        };

        actions.append(diffBtn, restoreBtn, delBtn);

        if (filesCount > 0) {
          const filesEl = document.createElement('div');
          filesEl.className = 'checkpoint-files-line';
          const preview = cp.changedFiles.slice(0, 5).map((f) => `${f.status} ${f.path}`).join(' | ');
          filesEl.textContent = filesCount > 5 ? `${preview} (+${filesCount - 5})` : preview;
          card.append(head, metaEl, filesEl, actions);
        } else {
          card.append(head, metaEl, actions);
        }

        listEl.appendChild(card);
      }
    }

    return {
      renderWorkspacePresets,
      renderFirstRunModeModal,
      renderEpoch4System,
      renderEpoch5System,
      renderScheduledTasks,
      renderForkTree,
      renderGitCheckpoints,
      resetPerfAsarBoxes,
    };
  }

  const exported = { createHubProPanels };
  if (typeof window !== 'undefined') window.AgyHubProPanels = exported;
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
})();
