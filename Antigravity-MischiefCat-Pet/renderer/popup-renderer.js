'use strict';

/**
 * @file Zero-innerHTML popup renderer for pooled Note & Meme windows.
 * Uses pure .textContent and validated image URLs, supports dragging & 2s ESC banish.
 */

(function initMischiefPopup(global) {
  const bridge = global.mischiefPopupBridge;
  const search = new URLSearchParams(global.location.search);
  let activeSlotId = Number(search.get('slot')) || 1;

  const card = document.getElementById('popup-card');
  const header = document.getElementById('popup-header');
  const titleEl = document.getElementById('popup-title');
  const closeBtn = document.getElementById('popup-close');
  const noteEl = document.getElementById('note-text');
  const memeBox = document.getElementById('meme-box');
  const memeImg = document.getElementById('meme-img');
  const memeCaption = document.getElementById('meme-caption');
  const escBar = document.getElementById('popup-esc-bar');

  let dragLast = null;
  let escTimer = null;
  let escRaf = 0;
  let escStart = 0;

  function clearContent() {
    noteEl.textContent = '';
    noteEl.hidden = true;
    memeCaption.textContent = '';
    memeImg.removeAttribute('src');
    memeBox.hidden = true;
    cancelEscHold();
  }

  function renderPayload(data) {
    if (!data) return;
    if (Number.isFinite(Number(data.slotId))) activeSlotId = Number(data.slotId);
    clearContent();

    if (data.kind === 'meme') {
      card.classList.remove('note-mode');
      titleEl.textContent = '🖼️ 星海橘猫梗图弹窗';
      memeImg.src = String(data.imageDataUrl || '');
      memeCaption.textContent = String(data.caption || '');
      memeBox.hidden = false;
    } else {
      card.classList.add('note-mode');
      titleEl.textContent = String(data.title || '🍊 小橘猫便签');
      noteEl.textContent = String(data.text || '');
      noteEl.hidden = false;
    }
  }

  function cancelEscHold() {
    clearTimeout(escTimer);
    escTimer = null;
    cancelAnimationFrame(escRaf);
    escRaf = 0;
    escBar.hidden = true;
    escBar.style.width = '0%';
  }

  function startEscHold() {
    if (escTimer) return;
    escStart = performance.now();
    escBar.hidden = false;
    const step = () => {
      const pct = Math.min(100, ((performance.now() - escStart) / 2000) * 100);
      escBar.style.width = `${pct.toFixed(1)}%`;
      if (pct < 100 && escTimer) escRaf = requestAnimationFrame(step);
    };
    escRaf = requestAnimationFrame(step);
    escTimer = setTimeout(() => {
      cancelEscHold();
      bridge?.requestBanish?.();
    }, 2000);
  }

  header.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target === closeBtn) return;
    dragLast = { x: e.screenX, y: e.screenY };
    try { header.setPointerCapture(e.pointerId); } catch {}
  });

  header.addEventListener('pointermove', (e) => {
    if (!dragLast) return;
    const dx = e.screenX - dragLast.x;
    const dy = e.screenY - dragLast.y;
    if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
      dragLast = { x: e.screenX, y: e.screenY };
      bridge?.dragMove?.(activeSlotId, dx, dy);
    }
  });

  header.addEventListener('pointerup', () => { dragLast = null; });
  header.addEventListener('pointercancel', () => { dragLast = null; });

  closeBtn.addEventListener('click', () => {
    bridge?.closePopup?.(activeSlotId);
  });

  global.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.repeat) startEscHold();
  });
  global.addEventListener('keyup', (e) => {
    if (e.key === 'Escape') cancelEscHold();
  });
  global.addEventListener('blur', cancelEscHold);

  bridge?.onRender?.(renderPayload);
  bridge?.onReset?.(clearContent);
})(window);
