// Ported from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Cat-Widget/src/domain/hit-regions.cjs) under MIT License.
function validRegion(region) {
 return Boolean(
  region &&
  Number.isFinite(region.x) &&
  Number.isFinite(region.y) &&
  Number.isFinite(region.width) &&
  Number.isFinite(region.height) &&
  region.width > 0 &&
  region.height > 0
 );
}

function pointInRegion(region, x, y) {
 if (!validRegion(region) || !Number.isFinite(x) || !Number.isFinite(y)) return false;
 if (x < region.x || x > region.x + region.width || y < region.y || y > region.y + region.height) return false;
 if (region.kind === "ellipse") {
  const rx = region.width / 2;
  const ry = region.height / 2;
  const cx = region.x + rx;
  const cy = region.y + ry;
  const nx = (x - cx) / rx;
  const ny = (y - cy) / ry;
  return nx * nx + ny * ny <= 1.001;
 }
 return true;
}

function isPointInteractive(regions, x, y) {
 if (!Array.isArray(regions) || !Number.isFinite(x) || !Number.isFinite(y)) return false;
 for (const region of regions) {
  if (pointInRegion(region, x, y)) return true;
 }
 return false;
}

function isPointNearBounds(bounds, point, margin = 96) {
 if (!bounds || !point) return false;
 const x = point.x;
 const y = point.y;
 if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
 return (
  x >= bounds.x - margin &&
  x < bounds.x + bounds.width + margin &&
  y >= bounds.y - margin &&
  y < bounds.y + bounds.height + margin
 );
}

function createPassthroughGate() {
 const cache = new WeakMap();
 return {
  clear(win) {
   if (win && typeof win === "object") cache.delete(win);
  },
  apply(win, ignored, force = false, forward = true) {
   if (!win || typeof win.setIgnoreMouseEvents !== "function" || win.isDestroyed?.()) return false;
   const key = `${Boolean(ignored) ? 1 : 0}:${Boolean(forward) ? 1 : 0}`;
   if (!force && cache.get(win) === key) return false;
   try {
    if (ignored) win.setIgnoreMouseEvents(true, forward ? { forward: true } : undefined);
    else win.setIgnoreMouseEvents(false);
    cache.set(win, key);
    return true;
   } catch {
    return false;
   }
  },
 };
}

function shouldRecoverStuckDrag(drag, now, lastDragSyncAt = 0, thresholdMs = 250) {
 if (!drag) return false;
 const lastAct = Number(drag.lastActivityAt || drag.downAt || 0);
 return (now - lastAct) > thresholdMs && (now - Number(lastDragSyncAt || 0)) > thresholdMs;
}

module.exports = {
 pointInRegion,
 isPointInteractive,
 isPointNearBounds,
 createPassthroughGate,
 shouldRecoverStuckDrag,
};
