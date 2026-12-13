'use strict';

/**
 * @file Unified hit-test & click-through controller for Antigravity-Hakimi3D-Pet.
 */

const { DEFAULT_GEOMETRY } = require('./manifest.cjs');

const BASE_WIDTH = DEFAULT_GEOMETRY.windowWidth;
const BASE_HEIGHT = DEFAULT_GEOMETRY.windowHeight;
const BODY_BOX = DEFAULT_GEOMETRY.bodyHitBox;
const DESK_BOX = DEFAULT_GEOMETRY.deskHitBox;

function pointInBox(point, box) {
  if (!point || !box) return false;
  return point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height;
}

function hitTestPetLocalPoint(localPoint, phase, geometry = DEFAULT_GEOMETRY) {
  if (!localPoint || typeof localPoint.x !== 'number' || typeof localPoint.y !== 'number') return false;
  if (phase === 'dock') return false;
  if (pointInBox(localPoint, geometry.bodyHitBox || BODY_BOX)) return true;
  if (phase === 'desktop' && pointInBox(localPoint, geometry.deskHitBox || DESK_BOX)) return true;
  return false;
}

class ClickThroughController {
  constructor(windowAdapter, options = {}) {
    this.windowAdapter = windowAdapter;
    this.geometry = options.geometry || DEFAULT_GEOMETRY;
    this.ignoreMouse = null;
    this.forwardMouse = null;
    this.pointerOverOpaque = false;
    this.phase = 'dock';
    this.applyMode(true, true, 'init');
  }

  applyMode(ignore, forward, reason) {
    if (this.ignoreMouse === ignore && this.forwardMouse === forward) return false;
    this.ignoreMouse = ignore;
    this.forwardMouse = forward;
    if (this.windowAdapter && typeof this.windowAdapter.setIgnoreMouseEvents === 'function') {
      if (ignore) this.windowAdapter.setIgnoreMouseEvents(true, { forward: Boolean(forward) });
      else this.windowAdapter.setIgnoreMouseEvents(false);
    }
    this.lastReason = reason;
    return true;
  }

  recompute(reason = 'recompute') {
    if (this.phase === 'dock') return this.applyMode(true, true, reason);
    if (this.phase === 'press' || this.phase === 'air') return this.applyMode(false, false, reason);
    if (this.pointerOverOpaque) return this.applyMode(false, false, reason);
    return this.applyMode(true, true, reason);
  }

  setPhase(phase) {
    this.phase = phase;
    if (phase === 'dock') this.pointerOverOpaque = false;
    return this.recompute(`phase:${phase}`);
  }

  setPointerOverOpaque(isOpaque) {
    this.pointerOverOpaque = Boolean(isOpaque);
    return this.recompute(this.pointerOverOpaque ? 'hit-opaque' : 'hit-transparent');
  }

  updateFromLocalPoint(localPoint) {
    return this.setPointerOverOpaque(hitTestPetLocalPoint(localPoint, this.phase, this.geometry));
  }

  handleBlur() {
    this.pointerOverOpaque = false;
    if (this.phase === 'press' || this.phase === 'air') this.phase = 'desktop';
    return this.recompute('blur');
  }
}

class SinglePetWindowManager {
  constructor(factoryFn) {
    this.factoryFn = factoryFn;
    this.win = null;
  }

  ensureWindow(opts = {}) {
    if (this.win && !this.win.isDestroyed?.()) return this.win;
    this.win = typeof this.factoryFn === 'function' ? this.factoryFn(opts) : null;
    return this.win;
  }

  getWindow() {
    return this.win && !this.win.isDestroyed?.() ? this.win : null;
  }

  closeWindow() {
    if (this.win && !this.win.isDestroyed?.()) {
      try { this.win.close?.(); } catch {}
    }
    this.win = null;
  }

  destroyWindow() {
    if (this.win && !this.win.isDestroyed?.()) {
      try {
        if (typeof this.win.destroy === 'function') this.win.destroy();
        else this.win.close?.();
      } catch {}
    }
    this.win = null;
  }
}

module.exports = {
  BASE_WIDTH,
  BASE_HEIGHT,
  BODY_BOX,
  DESK_BOX,
  pointInBox,
  hitTestPetLocalPoint,
  ClickThroughController,
  SinglePetWindowManager,
};
