/**
 * Interactive Wallpaper Cropper for Hub UI + pure crop rectangle math (UMD-lite: Browser & Node).
 */
(function initWallpaperCropperModule(rootScope) {
  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  /**
   * Compute integer pixel crop rectangle inside source image dimensions.
   */
  function computeCropRect({
    imgW,
    imgH,
    aspect = 16 / 9,
    panX = 0.5,
    panY = 0.5,
    zoom = 1,
    freeRect = null,
    maxOutEdge = 2560,
  }) {
    const w = Math.max(1, Math.round(Number(imgW) || 0));
    const h = Math.max(1, Math.round(Number(imgH) || 0));
    const px = clamp(Number.isFinite(Number(panX)) ? Number(panX) : 0.5, 0, 1);
    const py = clamp(Number.isFinite(Number(panY)) ? Number(panY) : 0.5, 0, 1);
    const z = clamp(Number.isFinite(Number(zoom)) ? Number(zoom) : 1, 1, 3);
    const ratio = Number(aspect);

    let sx = 0;
    let sy = 0;
    let sw = w;
    let sh = h;

    if (ratio === 0 && freeRect && typeof freeRect === 'object') {
      const fx = clamp(Number.isFinite(Number(freeRect.x)) ? Number(freeRect.x) : 0.1, 0, 0.9);
      const fy = clamp(Number.isFinite(Number(freeRect.y)) ? Number(freeRect.y) : 0.1, 0, 0.9);
      const fw = clamp(Number.isFinite(Number(freeRect.w)) ? Number(freeRect.w) : 0.8, 0.1, 1 - fx);
      const fh = clamp(Number.isFinite(Number(freeRect.h)) ? Number(freeRect.h) : 0.8, 0.1, 1 - fy);
      sx = Math.round(fx * w);
      sy = Math.round(fy * h);
      sw = Math.max(16, Math.min(w - sx, Math.round(fw * w)));
      sh = Math.max(16, Math.min(h - sy, Math.round(fh * h)));
    } else {
      const targetRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : (w / h);
      const baseW = (w / h) >= targetRatio ? h * targetRatio : w;
      const baseH = (w / h) >= targetRatio ? h : w / targetRatio;
      sw = Math.max(16, Math.min(w, Math.round(baseW / z)));
      sh = Math.max(16, Math.min(h, Math.round(baseH / z)));
      sx = Math.round(Math.max(0, w - sw) * px);
      sy = Math.round(Math.max(0, h - sh) * py);
      if (sx + sw > w) sx = Math.max(0, w - sw);
      if (sy + sh > h) sy = Math.max(0, h - sh);
    }

    const cap = Math.max(256, Number(maxOutEdge) || 2560);
    const scaleDown = Math.max(sw, sh) > cap ? cap / Math.max(sw, sh) : 1;
    const outW = Math.max(1, Math.round(sw * scaleDown));
    const outH = Math.max(1, Math.round(sh * scaleDown));

    return { sx, sy, sw, sh, outW, outH };
  }

  function createWallpaperCropperController({ document: doc } = {}) {
    const documentRef = doc || (typeof document !== 'undefined' ? document : null);
    if (!documentRef) return null;

    const $ = (id) => documentRef.getElementById(id);
    let session = null;

    function resolveDom() {
      return {
        modal: $('wallpaper-crop-modal'),
        canvas: $('crop-canvas'),
        titleEl: $('crop-modal-file'),
        queueEl: $('crop-modal-queue'),
        sizeEl: $('crop-output-size'),
        zoomInput: $('crop-zoom'),
        zoomOut: $('crop-zoom-out'),
        aspectGroup: $('crop-aspect-group'),
        anchorGroup: $('crop-anchor-group'),
        cancelBtn: $('crop-cancel'),
        origAllBtn: $('crop-import-original-all'),
        origBtn: $('crop-import-original'),
        confirmBtn: $('crop-confirm'),
      };
    }

    function currentAspectValue() {
      if (!session) return 16 / 9;
      if (session.aspectKey === 'screen') {
        const sw = Number(rootScope?.screen?.width || 0);
        const sh = Number(rootScope?.screen?.height || 0);
        return sw > 0 && sh > 0 ? sw / sh : 16 / 9;
      }
      if (session.aspectKey === 'orig') {
        return session.img.naturalWidth / Math.max(1, session.img.naturalHeight);
      }
      if (session.aspectKey === 'free') return 0;
      const map = { '16:9': 16 / 9, '16:10': 16 / 10, '21:9': 21 / 9, '3:2': 3 / 2, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16 };
      return map[session.aspectKey] || 16 / 9;
    }

    function updateUiButtons(dom) {
      if (!session) return;
      dom.aspectGroup?.querySelectorAll?.('button').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.cropAspect === session.aspectKey));
      });
      if (dom.anchorGroup) {
        dom.anchorGroup.style.display = session.aspectKey === 'free' ? 'none' : '';
      }
      if (dom.zoomInput) {
        dom.zoomInput.value = String(Math.round(session.zoom * 100));
        dom.zoomInput.disabled = session.aspectKey === 'free';
      }
      if (dom.zoomOut) {
        dom.zoomOut.textContent = session.aspectKey === 'free' ? '自由' : `${Math.round(session.zoom * 100)}%`;
      }
    }

    function getCanvasLayout(dom) {
      const cw = 640;
      const ch = 360;
      const dpr = Math.max(1, Math.min(2, Number(rootScope?.devicePixelRatio || 1)));
      const wantW = Math.round(cw * dpr);
      const wantH = Math.round(ch * dpr);
      if (dom.canvas.width !== wantW || dom.canvas.height !== wantH) {
        dom.canvas.width = wantW;
        dom.canvas.height = wantH;
      }
      const pad = 16;
      const iw = Math.max(1, session.img.naturalWidth || 1);
      const ih = Math.max(1, session.img.naturalHeight || 1);
      const scale = Math.min((cw - pad * 2) / iw, (ch - pad * 2) / ih);
      const drawW = iw * scale;
      const drawH = ih * scale;
      const ox = (cw - drawW) / 2;
      const oy = (ch - drawH) / 2;
      return { cw, ch, dpr, iw, ih, scale, ox, oy, drawW, drawH };
    }

    function draw() {
      const dom = resolveDom();
      if (!session || !dom.canvas) return;
      const ctx = dom.canvas.getContext('2d');
      if (!ctx) return;

      const layout = getCanvasLayout(dom);
      ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
      ctx.clearRect(0, 0, layout.cw, layout.ch);
      ctx.fillStyle = '#0e0c18';
      ctx.fillRect(0, 0, layout.cw, layout.ch);
      ctx.drawImage(session.img, layout.ox, layout.oy, layout.drawW, layout.drawH);

      const crop = computeCropRect({
        imgW: layout.iw,
        imgH: layout.ih,
        aspect: currentAspectValue(),
        panX: session.panX,
        panY: session.panY,
        zoom: session.zoom,
        freeRect: session.freeRect,
      });
      session.lastCrop = crop;
      if (dom.sizeEl) {
        dom.sizeEl.textContent = `输出 ${crop.outW} × ${crop.outH} px (原图 ${layout.iw} × ${layout.ih})`;
      }

      const rx = layout.ox + crop.sx * layout.scale;
      const ry = layout.oy + crop.sy * layout.scale;
      const rw = crop.sw * layout.scale;
      const rh = crop.sh * layout.scale;
      session.canvasRect = { rx, ry, rw, rh, layout };

      // Dim everything outside the selected crop region
      ctx.save();
      ctx.fillStyle = 'rgba(7, 5, 14, 0.65)';
      ctx.beginPath();
      ctx.rect(layout.ox, layout.oy, layout.drawW, layout.drawH);
      ctx.rect(rx, ry, rw, rh);
      ctx.fill('evenodd');
      ctx.restore();

      // Rule of thirds + border
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1;
      for (const frac of [1 / 3, 2 / 3]) {
        ctx.beginPath();
        ctx.moveTo(rx + rw * frac, ry);
        ctx.lineTo(rx + rw * frac, ry + rh);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(rx, ry + rh * frac);
        ctx.lineTo(rx + rw, ry + rh * frac);
        ctx.stroke();
      }
      ctx.strokeStyle = '#c4b5fd';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));

      if (session.aspectKey === 'free') {
        ctx.fillStyle = '#ede9fe';
        for (const [hx, hy] of [[rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]]) {
          ctx.fillRect(hx - 5, hy - 5, 10, 10);
        }
      }
      ctx.restore();
    }

    function encodeCroppedDataUrl() {
      if (!session) return { error: '裁切会话已关闭' };
      const crop = session.lastCrop || computeCropRect({
        imgW: session.img.naturalWidth,
        imgH: session.img.naturalHeight,
        aspect: currentAspectValue(),
        panX: session.panX,
        panY: session.panY,
        zoom: session.zoom,
        freeRect: session.freeRect,
      });
      try {
        const off = documentRef.createElement('canvas');
        off.width = crop.outW;
        off.height = crop.outH;
        const ctx = off.getContext('2d');
        if (!ctx) return { error: '浏览器 2D 画布创建失败' };
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(session.img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.outW, crop.outH);
        let url = off.toDataURL('image/webp', 0.92);
        if (!url || !url.startsWith('data:image/webp')) {
          url = off.toDataURL('image/png');
        }
        if (url.length > 8 * 1024 * 1024) {
          const jpgCanvas = documentRef.createElement('canvas');
          jpgCanvas.width = crop.outW;
          jpgCanvas.height = crop.outH;
          const jctx = jpgCanvas.getContext('2d');
          if (jctx) {
            jctx.fillStyle = session.theme === 'light' ? '#FFFFFF' : '#18181A';
            jctx.fillRect(0, 0, crop.outW, crop.outH);
            jctx.drawImage(off, 0, 0);
            const jpgUrl = jpgCanvas.toDataURL('image/jpeg', 0.9);
            if (jpgUrl && jpgUrl.startsWith('data:image/jpeg')) url = jpgUrl;
          }
        }
        return { dataUrl: url };
      } catch (err) {
        return { error: err?.message || 'Canvas 裁切导出失败' };
      }
    }

    function closeWith(result) {
      const dom = resolveDom();
      const s = session;
      session = null;
      if (dom.modal) dom.modal.hidden = true;
      s?.cleanup?.();
      s?.resolve?.(result);
    }

    function openCrop({ src, label = '', queueIndex = 1, queueTotal = 1, theme = 'dark', onError = null } = {}) {
      const dom = resolveDom();
      if (!dom.modal || !dom.canvas || !src) {
        return Promise.resolve({ action: 'error', error: '缺少可用的图片裁切数据源' });
      }
      if (session) closeWith({ action: 'cancel' });

      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const isPortrait = img.naturalHeight > img.naturalWidth * 1.08;
          const ac = typeof AbortController === 'function' ? new AbortController() : null;
          const sigOpts = ac ? { signal: ac.signal } : false;

          session = {
            img,
            theme: theme === 'light' ? 'light' : 'dark',
            aspectKey: 'screen',
            panX: 0.5,
            panY: isPortrait ? 0.14 : 0.5,
            zoom: 1,
            freeRect: { x: 0.08, y: 0.08, w: 0.84, h: 0.84 },
            lastCrop: null,
            canvasRect: null,
            drag: null,
            resolve,
            cleanup: () => {
              try { ac?.abort(); } catch {}
              img.onload = null;
              img.onerror = null;
            },
          };

          if (dom.titleEl) dom.titleEl.textContent = label || 'wallpaper';
          if (dom.queueEl) {
            dom.queueEl.textContent = queueTotal > 1 ? `第 ${queueIndex} / ${queueTotal} 张` : '静态壁纸裁切';
          }
          if (dom.origAllBtn) {
            dom.origAllBtn.hidden = queueTotal <= 1;
          }

          dom.modal.hidden = false;
          updateUiButtons(dom);
          draw();

          dom.aspectGroup?.addEventListener('click', (e) => {
            const btn = e.target?.closest?.('[data-crop-aspect]');
            if (!btn || !session) return;
            session.aspectKey = btn.dataset.cropAspect || '16:9';
            if (session.aspectKey === 'free') {
              const lc = session.lastCrop;
              if (lc && session.img.naturalWidth && session.img.naturalHeight) {
                session.freeRect = {
                  x: lc.sx / session.img.naturalWidth,
                  y: lc.sy / session.img.naturalHeight,
                  w: lc.sw / session.img.naturalWidth,
                  h: lc.sh / session.img.naturalHeight,
                };
              }
            }
            updateUiButtons(dom);
            draw();
          }, sigOpts);

          dom.anchorGroup?.addEventListener('click', (e) => {
            const btn = e.target?.closest?.('[data-crop-anchor]');
            if (!btn || !session) return;
            const anchor = btn.dataset.cropAnchor;
            if (anchor === 'top') { session.panX = 0.5; session.panY = 0.08; }
            else if (anchor === 'center') { session.panX = 0.5; session.panY = 0.5; }
            else if (anchor === 'bottom') { session.panX = 0.5; session.panY = 0.92; }
            draw();
          }, sigOpts);

          dom.zoomInput?.addEventListener('input', (e) => {
            if (!session) return;
            session.zoom = clamp(Number(e.target.value || 100) / 100, 1, 3);
            updateUiButtons(dom);
            draw();
          }, sigOpts);

          dom.canvas.addEventListener('wheel', (e) => {
            if (!session || session.aspectKey === 'free') return;
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.1 : -0.1;
            session.zoom = clamp(Number((session.zoom + delta).toFixed(2)), 1, 3);
            updateUiButtons(dom);
            draw();
          }, ac ? { signal: ac.signal, passive: false } : false);

          dom.canvas.addEventListener('pointerdown', (e) => {
            if (!session || !session.canvasRect || e.button !== 0) return;
            const rect = dom.canvas.getBoundingClientRect();
            const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * dom.canvas.width;
            const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * dom.canvas.height;
            const cr = session.canvasRect;
            let mode = 'move';
            if (session.aspectKey === 'free') {
              const corners = [
                ['nw', cr.rx, cr.ry],
                ['ne', cr.rx + cr.rw, cr.ry],
                ['sw', cr.rx, cr.ry + cr.rh],
                ['se', cr.rx + cr.rw, cr.ry + cr.rh],
              ];
              for (const [tag, hx, hy] of corners) {
                if (Math.hypot(px - hx, py - hy) <= 16) {
                  mode = tag;
                  break;
                }
              }
            }
            session.drag = {
              pointerId: e.pointerId,
              mode,
              startX: px,
              startY: py,
              panX: session.panX,
              panY: session.panY,
              freeRect: { ...session.freeRect },
            };
            try { dom.canvas.setPointerCapture(e.pointerId); } catch {}
          }, sigOpts);

          dom.canvas.addEventListener('pointermove', (e) => {
            if (!session || !session.drag || e.pointerId !== session.drag.pointerId || !session.canvasRect) return;
            const rect = dom.canvas.getBoundingClientRect();
            const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * dom.canvas.width;
            const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * dom.canvas.height;
            const dx = px - session.drag.startX;
            const dy = py - session.drag.startY;
            const { layout } = session.canvasRect;
            if (session.aspectKey === 'free') {
              const ndx = dx / Math.max(1, layout.drawW);
              const ndy = dy / Math.max(1, layout.drawH);
              const f = { ...session.drag.freeRect };
              if (session.drag.mode === 'move') {
                f.x = clamp(f.x + ndx, 0, 1 - f.w);
                f.y = clamp(f.y + ndy, 0, 1 - f.h);
              } else {
                if (session.drag.mode.includes('w')) {
                  const nx = clamp(f.x + ndx, 0, f.x + f.w - 0.1);
                  f.w += f.x - nx;
                  f.x = nx;
                }
                if (session.drag.mode.includes('e')) {
                  f.w = clamp(f.w + ndx, 0.1, 1 - f.x);
                }
                if (session.drag.mode.includes('n')) {
                  const ny = clamp(f.y + ndy, 0, f.y + f.h - 0.1);
                  f.h += f.y - ny;
                  f.y = ny;
                }
                if (session.drag.mode.includes('s')) {
                  f.h = clamp(f.h + ndy, 0.1, 1 - f.y);
                }
              }
              session.freeRect = f;
            } else if (session.lastCrop) {
              const spanX = Math.max(0, session.img.naturalWidth - session.lastCrop.sw) * layout.scale;
              const spanY = Math.max(0, session.img.naturalHeight - session.lastCrop.sh) * layout.scale;
              session.panX = spanX > 1 ? clamp(session.drag.panX + dx / spanX, 0, 1) : 0.5;
              session.panY = spanY > 1 ? clamp(session.drag.panY + dy / spanY, 0, 1) : 0.5;
            }
            draw();
          }, sigOpts);

          const endDrag = (e) => {
            if (session?.drag && (!e || e.pointerId === session.drag.pointerId)) {
              session.drag = null;
            }
          };
          dom.canvas.addEventListener('pointerup', endDrag, sigOpts);
          dom.canvas.addEventListener('pointercancel', endDrag, sigOpts);

          dom.cancelBtn?.addEventListener('click', () => closeWith({ action: 'cancel' }), sigOpts);
          dom.origBtn?.addEventListener('click', () => closeWith({ action: 'original' }), sigOpts);
          dom.origAllBtn?.addEventListener('click', () => closeWith({ action: 'original-all' }), sigOpts);
          dom.confirmBtn?.addEventListener('click', () => {
            const encoded = encodeCroppedDataUrl();
            if (encoded?.dataUrl) {
              closeWith({ action: 'crop', dataUrl: encoded.dataUrl });
            } else {
              const errMsg = encoded?.error || '裁切导出失败，请点击“跳过裁切·用原图”';
              if (dom.sizeEl) dom.sizeEl.textContent = errMsg;
              try { onError?.(errMsg); } catch {}
            }
          }, sigOpts);

          documentRef.addEventListener('keydown', (e) => {
            if (session && e.key === 'Escape') {
              e.preventDefault();
              closeWith({ action: 'cancel' });
            }
          }, sigOpts);
        };
        img.onerror = () => {
          if (dom.modal) dom.modal.hidden = true;
          resolve({ action: 'error', error: '图片加载或解码失败，请检查文件是否损坏' });
        };
        img.src = src;
      });
    }

    return { openCrop };
  }

  const exported = {
    computeCropRect,
    createWallpaperCropperController,
  };
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  }
  if (rootScope && typeof rootScope === 'object') {
    rootScope.AgyWallpaperCropper = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
