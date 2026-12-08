/**
 * @file Hub renderer glue for pet power-saver toggle & upstream synced controls.
 * Loaded before renderer.cjs inside the sandboxed Hub window.
 */
(() => {
  function createHubUpstreamControls({ api, $, getApplyState, toast }) {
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

    function renderUpstreamControls(data) {
      if ($('pets-low-gpu-idle')) {
        $('pets-low-gpu-idle').checked = Boolean(data?.hub?.petsLowGpuIdle);
      }
    }

    return { renderUpstreamControls };
  }

  window.AgyHubUpstreamControls = { createHubUpstreamControls };
})();
