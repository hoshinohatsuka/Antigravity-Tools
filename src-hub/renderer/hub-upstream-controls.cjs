/**
 * @file Hub renderer glue for pet power-saver toggle, origin-clean wallpaper cropper UX, and upstream synced controls.
 * Loaded before renderer.cjs inside the sandboxed Hub window.
 */
(() => {
  function createHubUpstreamControls({ api, $, getApplyState, getState, getWallpaperCropper, toast }) {
    const applyState = (res) => getApplyState()?.(res);

    const lowGpuEl = $('pets-low-gpu-idle');
    if (lowGpuEl) {
      lowGpuEl.onchange = async () => {
        const wanted = Boolean(lowGpuEl.checked);
        const res = await api.upstreamAction('set-pets-low-gpu', { enabled: wanted });
        if (res) applyState(res);
        toast?.(wanted ? '已开启双桌宠低功耗待机省电模式' : '已切换为双桌宠默认丝滑流畅模式');
      };
    }

    async function resolveOriginCleanCropSrc(item) {
      if (item?.cropDataUrl && String(item.cropDataUrl).startsWith('data:image/')) {
        return item.cropDataUrl;
      }
      if (item?.path && typeof api.upstreamAction === 'function') {
        const res = await api.upstreamAction('crop-source', { path: item.path });
        if (res?.ok && res.dataUrl) return res.dataUrl;
        if (res?.error) {
          toast?.(res.error);
          return '';
        }
      }
      return item?.previewUrl || '';
    }

    async function runCropDialog(item, queueIndex = 1, queueTotal = 1) {
      const cropper = getWallpaperCropper?.();
      if (!cropper || !item?.path) return { action: 'original' };
      const src = await resolveOriginCleanCropSrc(item);
      if (!src) return { action: 'error', error: '无法读取静态壁纸源文件' };
      const curTheme = getState?.()?.hub?.hubTheme === 'light' ? 'light' : 'dark';
      return cropper.openCrop({
        src,
        label: item.label,
        queueIndex,
        queueTotal,
        theme: curTheme,
        onError: (msg) => toast?.(msg),
      });
    }

    async function cropAndApplyItem(info) {
      if (!info?.ok || !info.path) {
        toast?.('当前壁纸路径无效');
        return false;
      }
      if (!info.isStaticImage) {
        toast?.('动图/视频壁纸不支持静态裁切');
        return false;
      }
      const choice = await runCropDialog(info, 1, 1);
      if (choice?.action === 'error') {
        toast?.(choice.error || '裁切图片加载失败');
        return false;
      }
      if (choice?.action !== 'crop' || !choice.dataUrl) return false;
      const saved = await api.saveCroppedWallpaper({
        sourcePath: info.path,
        dataUrl: choice.dataUrl,
        label: info.label,
        resetFraming: true,
      });
      if (saved?.ok && saved.skin) {
        applyState(saved);
        toast?.('已裁切并设为当前壁纸');
        return true;
      }
      toast?.(saved?.error || '保存裁切壁纸失败');
      return false;
    }

    async function importWithCropQueue(items = []) {
      const list = Array.isArray(items) ? items : [];
      const valid = list.filter((it) => it && it.ok && it.path);
      const cropper = getWallpaperCropper?.();
      const staticImgs = cropper ? valid.filter((it) => it.isStaticImage && it.previewUrl) : [];
      const directPaths = (cropper ? valid.filter((it) => !it.isStaticImage || !it.previewUrl) : valid).map((it) => it.path);
      const origPaths = [...directPaths];
      let addedCount = 0;
      let lastSnap = null;
      let canceled = false;

      for (let i = 0; i < staticImgs.length; i += 1) {
        const item = staticImgs[i];
        const choice = await runCropDialog(item, i + 1, staticImgs.length);
        if (choice?.action === 'crop' && choice.dataUrl) {
          const saved = await api.saveCroppedWallpaper({
            sourcePath: item.path,
            dataUrl: choice.dataUrl,
            label: item.label,
            resetFraming: true,
          });
          if (saved?.ok && saved.skin) {
            addedCount += saved.importResult?.added?.length || 1;
            lastSnap = saved;
          } else {
            toast?.(saved?.error || '保存裁切壁纸失败');
          }
        } else if (choice?.action === 'original') {
          origPaths.push(item.path);
        } else if (choice?.action === 'original-all') {
          for (let j = i; j < staticImgs.length; j += 1) origPaths.push(staticImgs[j].path);
          break;
        } else {
          if (choice?.action === 'error' && choice.error) toast?.(choice.error);
          canceled = true;
          break;
        }
      }

      if (!canceled && origPaths.length) {
        const res = await api.importPath(origPaths);
        if (res?.importResult?.added?.length) addedCount += res.importResult.added.length;
        if (res?.skin) lastSnap = res;
      }
      if (lastSnap?.skin) applyState(lastSnap);
      if (!canceled && addedCount === 0 && list.length > 0 && valid.length < list.length) {
        toast?.('没有可导入的合法图片或视频文件');
      }
      return { addedCount, canceled };
    }

    const cropActiveBtn = $('crop-active-wallpaper');
    if (cropActiveBtn) {
      cropActiveBtn.onclick = async () => {
        const st = getState?.();
        const activeId = st?.skin?.activeResolvedId || st?.skin?.settings?.activeWallpaper || 'builtin';
        const curItem = (st?.skin?.wallpapers || []).find((w) => w.id === activeId);
        if (!curItem || curItem.builtin || !curItem.path) {
          toast?.('内置默认壁纸无需裁切，请先导入自定义静态图片');
          return;
        }
        const info = await api.inspectWallpaperForCrop(curItem.path);
        await cropAndApplyItem(info);
      };
    }

    const wallDrop = $('wallpaper-drop-zone');
    if (wallDrop) {
      wallDrop.addEventListener('dragover', (e) => { e.preventDefault(); wallDrop.classList.add('drag-over'); });
      wallDrop.addEventListener('dragleave', () => wallDrop.classList.remove('drag-over'));
      wallDrop.addEventListener('drop', async (e) => {
        e.preventDefault();
        wallDrop.classList.remove('drag-over');
        const files = [...(e.dataTransfer?.files || [])];
        const droppedPaths = files.map((f) => api.getPathForFile(f)).filter(Boolean);
        if (!droppedPaths.length) return;
        const inspected = await api.upstreamAction('inspect-drop-paths', { paths: droppedPaths });
        let total = 0;
        if (inspected?.items?.length) {
          const r = await importWithCropQueue(inspected.items);
          total += r?.addedCount || 0;
        }
        if (inspected?.dirPaths?.length) {
          const dres = await api.importPath(inspected.dirPaths);
          if (dres?.skin) applyState(dres);
          total += dres?.importResult?.added?.length || 0;
        }
        if (total > 0) toast?.(`已导入 ${total} 项壁纸`);
      });
    }

    const filePreviewEl = $('enhance-file-preview');
    if (filePreviewEl) {
      filePreviewEl.onchange = async () => {
        const res = await api.saveSkin({ filePreviewEnabled: Boolean(filePreviewEl.checked) });
        if (res?.skin) applyState(res);
        toast?.(filePreviewEl.checked ? '已开启宿主本地 HTML 文件沙盒预览' : '已关闭宿主本地 HTML 文件沙盒预览');
      };
    }

    const replyStickersEl = $('enhance-reply-stickers');
    if (replyStickersEl) {
      replyStickersEl.onchange = async () => {
        const res = await api.saveSkin({ replyStickersEnabled: Boolean(replyStickersEl.checked) });
        if (res?.skin) applyState(res);
        toast?.(replyStickersEl.checked ? '已开启 AI 回复末尾哈基米表情包（64 张本地 WebP）' : '已关闭哈基米回复表情包');
      };
    }

    const h5GridEl = $('h5-wallpaper-grid');
    const h5CountEl = $('h5-wallpaper-count');
    let cachedH5Items = [];
    function renderH5Grid(activeWallpaperId) {
      if (!h5GridEl) return;
      h5GridEl.replaceChildren();
      if (!cachedH5Items.length) {
        if (h5CountEl) h5CountEl.textContent = '未安装 H5 壁纸包（可安全优雅降级）';
        return;
      }
      if (h5CountEl) h5CountEl.textContent = `${cachedH5Items.length} 个预设`;
      for (const item of cachedH5Items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-sm';
        btn.dataset.h5Id = item.id;
        btn.textContent = item.slug;
        const isActive = activeWallpaperId === item.id;
        if (isActive) btn.classList.add('btn-primary');
        btn.onclick = async () => {
          const res = await api.saveSkin({ activeWallpaper: item.id, enabled: true, wallpaperEnabled: true });
          if (res?.skin) applyState(res);
          toast?.(`已切换 H5 动态壁纸：${item.slug}`);
        };
        h5GridEl.appendChild(btn);
      }
    }
    if (h5GridEl || replyStickersEl) {
      Promise.resolve(api.upstreamAction?.('list-h5-wallpapers', {})).then((packRes) => {
        if (!packRes?.ok) return;
        cachedH5Items = Array.isArray(packRes.items) ? packRes.items : [];
        if (replyStickersEl && packRes.stickersCount === 0) {
          replyStickersEl.disabled = true;
          replyStickersEl.title = '未检测到 Antigravity-Dream-Skin/assets/reply-stickers/ 表情包目录';
        }
        renderH5Grid(getState?.()?.skin?.settings?.activeWallpaper || '');
      }).catch(() => {});
    }

    const scEnabledEl = $('cat-screen-chat-enabled');
    const scAutoEl = $('cat-screen-chat-auto-enabled');
    const scToneEl = $('cat-screen-chat-tone');
    const scTriggerBtn = $('cat-screen-chat-trigger');
    const scResetBtn = $('cat-screen-chat-reset');
    const scClearBtn = $('cat-screen-chat-clear');
    const scBadgeEl = $('cat-screen-chat-badge');
    const scCliEl = $('cat-screen-chat-cli');

    function renderScreenChatState(st, settingsFallback = {}) {
      const enabled = st ? Boolean(st.enabled) : Boolean(settingsFallback.screenChatEnabled);
      const autoOn = st ? Boolean(st.enabled && st.autoEnabled) : Boolean(settingsFallback.screenChatEnabled && settingsFallback.screenChatAutoEnabled);
      const tone = st?.tone || settingsFallback.screenChatTone || 'warm';
      if (scEnabledEl) scEnabledEl.checked = enabled;
      if (scAutoEl) {
        scAutoEl.checked = autoOn;
        scAutoEl.disabled = !enabled;
      }
      if (scToneEl) scToneEl.value = ['warm', 'tsundere', 'concise'].includes(tone) ? tone : 'warm';
      if (scTriggerBtn) scTriggerBtn.disabled = !enabled;
      if (scResetBtn) scResetBtn.disabled = !enabled;
      if (scBadgeEl) {
        const label = !enabled
          ? '已关闭'
          : st?.status === 'working'
            ? '看屏思考中…'
            : st?.status === 'error'
              ? 'CLI 异常'
              : `已启用 · 记忆 ${Number(st?.memoryCount || 0)} 条`;
        scBadgeEl.textContent = label;
      }
      if (scCliEl && st) {
        const memInfo = `本地 agy-soul 记忆：${Number(st.memoryCount || 0)} 条 · 本轮 ${Number(st.sessionTurns || 0)}/${Number(st.maxSessionTurns || 6)}`;
        scCliEl.textContent = st.cliAvailable
          ? `✅ 已检测到官方 Antigravity CLI（gemini-4-hydrogen / low） · ${memInfo}`
          : `⚠️ 未检测到官方 agy CLI（手动启用前不会调用） · ${memInfo}`;
      }
    }

    if (scEnabledEl) {
      scEnabledEl.onchange = async () => {
        const res = await api.upstreamAction?.('set-screen-chat', {
          enabled: Boolean(scEnabledEl.checked),
          autoEnabled: scEnabledEl.checked ? Boolean(scAutoEl?.checked) : false,
        });
        if (res?.state) renderScreenChatState(res.state);
        if (res?.cat) applyState({ cat: res.cat });
        toast?.(scEnabledEl.checked ? '已启用星语读屏陪伴' : '已关闭星语读屏陪伴');
      };
    }
    if (scAutoEl) {
      scAutoEl.onchange = async () => {
        const res = await api.upstreamAction?.('set-screen-chat', { autoEnabled: Boolean(scAutoEl.checked) });
        if (res?.state) renderScreenChatState(res.state);
        if (res?.cat) applyState({ cat: res.cat });
      };
    }
    if (scToneEl) {
      scToneEl.onchange = async () => {
        const res = await api.upstreamAction?.('set-screen-chat', { tone: scToneEl.value });
        if (res?.state) renderScreenChatState(res.state);
      };
    }
    if (scTriggerBtn) {
      scTriggerBtn.onclick = async () => {
        scTriggerBtn.disabled = true;
        try {
          const res = await api.upstreamAction?.('trigger-screen-chat', {});
          if (res?.state) renderScreenChatState(res.state);
          toast?.(res?.state?.error ? `读屏失败：${res.state.error}` : '已完成一次看屏触发');
        } finally {
          scTriggerBtn.disabled = !scEnabledEl?.checked;
        }
      };
    }
    if (scResetBtn) {
      scResetBtn.onclick = async () => {
        const res = await api.upstreamAction?.('reset-screen-chat-session', {});
        if (res?.state) renderScreenChatState(res.state);
        toast?.('已新开一轮读屏对话上下文');
      };
    }
    if (scClearBtn) {
      scClearBtn.onclick = async () => {
        const res = await api.upstreamAction?.('clear-screen-chat-memory', {});
        if (res?.state) renderScreenChatState(res.state);
        toast?.('已清空本机 agy-soul 读屏记忆');
      };
    }
    if (scEnabledEl || scBadgeEl) {
      Promise.resolve(api.upstreamAction?.('get-screen-chat-state', {})).then((res) => {
        if (res?.state) renderScreenChatState(res.state);
      }).catch(() => {});
    }

    function renderUpstreamControls(data) {
      if ($('pets-low-gpu-idle')) {
        $('pets-low-gpu-idle').checked = Boolean(data?.hub?.petsLowGpuIdle);
      }
      if ($('enhance-file-preview')) {
        $('enhance-file-preview').checked = data?.skin?.settings?.filePreviewEnabled !== false;
      }
      if ($('enhance-reply-stickers')) {
        $('enhance-reply-stickers').checked = Boolean(data?.skin?.settings?.replyStickersEnabled);
      }
      renderH5Grid(data?.skin?.settings?.activeWallpaper || '');
      if (data?.cat?.settings) renderScreenChatState(null, data.cat.settings);
      if (cropActiveBtn) {
        const activeId = data?.skin?.activeResolvedId || data?.skin?.settings?.activeWallpaper || 'builtin';
        const curItem = (data?.skin?.wallpapers || []).find((w) => w.id === activeId);
        const canCrop = Boolean(curItem && !curItem.builtin && curItem.exists && curItem.mediaType === 'image' && !curItem.isAnimated && curItem.path);
        cropActiveBtn.disabled = !canCrop;
        cropActiveBtn.title = canCrop ? '裁切当前选中的静态壁纸' : '仅自定义静态图片壁纸可裁切';
      }
    }

    return { renderUpstreamControls, cropAndApplyItem, importWithCropQueue };
  }

  window.AgyHubUpstreamControls = { createHubUpstreamControls };
})();
