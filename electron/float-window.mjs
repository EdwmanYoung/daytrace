export const FLOAT_SHADOW_INSET = 12;

export function floatContentSize(collapsed = false) {
  return collapsed ? { width: 216, height: 48 } : { width: 320, height: 112 };
}

export function floatOuterSize(collapsed = false) {
  const size = floatContentSize(collapsed);
  return {
    width: size.width + FLOAT_SHADOW_INSET * 2,
    height: size.height + FLOAT_SHADOW_INSET * 2,
  };
}

export function defaultFloatBounds(workArea, collapsed = false) {
  const size = floatOuterSize(collapsed);
  const offset = Math.max(0, 24 - FLOAT_SHADOW_INSET);
  return {
    x: Math.round(workArea.x + workArea.width - size.width - offset),
    y: Math.round(workArea.y + workArea.height - size.height - offset),
    ...size,
  };
}

function intersectionArea(bounds, area) {
  return Math.max(0, Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x))
    * Math.max(0, Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y));
}

function clampToArea(bounds, area) {
  return {
    ...bounds,
    x: Math.round(Math.max(area.x, Math.min(bounds.x, area.x + area.width - bounds.width))),
    y: Math.round(Math.max(area.y, Math.min(bounds.y, area.y + area.height - bounds.height))),
  };
}

export function restoreFloatBounds(saved, displays, collapsed = false) {
  const primary = displays[0]?.workArea || { x: 0, y: 0, width: 1440, height: 900 };
  const fallback = defaultFloatBounds(primary, collapsed);
  const bounds = saved?.bounds;
  if (!bounds || !['x', 'y', 'width', 'height'].every((key) => Number.isFinite(bounds[key]))) return fallback;

  const size = floatOuterSize(collapsed);
  const restored = { x: Math.round(bounds.x), y: Math.round(bounds.y), ...size };
  const preferred = displays.find((display) => display.id === saved.displayId);
  const candidates = preferred ? [preferred, ...displays.filter((display) => display.id !== preferred.id)] : displays;
  const display = candidates.find((item) => intersectionArea(restored, item.workArea) >= 64 * 40);
  return display ? clampToArea(restored, display.workArea) : fallback;
}

export function snapFloatBounds(bounds, workArea, distance = 24, margin = Math.max(0, 16 - FLOAT_SHADOW_INSET)) {
  const next = { ...bounds };
  const left = workArea.x + margin;
  const right = workArea.x + workArea.width - bounds.width - margin;
  const top = workArea.y + margin;
  const bottom = workArea.y + workArea.height - bounds.height - margin;
  if (Math.abs(bounds.x - left) <= distance) next.x = left;
  else if (Math.abs(bounds.x - right) <= distance) next.x = right;
  if (Math.abs(bounds.y - top) <= distance) next.y = top;
  else if (Math.abs(bounds.y - bottom) <= distance) next.y = bottom;
  return next;
}
