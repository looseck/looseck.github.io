/* Shared helpers for theme-aware 3D title extrusion colors. */

export function mixColor(from, to, amount) {
  const channel = (index) => Math.round(from[index] + (to[index] - from[index]) * amount);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

function parseRgbTriplet(value) {
  const match = String(value || '').match(/(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/);
  if (!match) return null;
  const nums = match.slice(1, 4).map(Number);
  return nums.every((num) => num >= 0 && num <= 255) ? nums : null;
}

export function readAccentDepth(fallbackNear, fallbackFar) {
  const style = getComputedStyle(document.documentElement);
  return {
    near: parseRgbTriplet(style.getPropertyValue('--title-accent-near-rgb')) || fallbackNear,
    far: parseRgbTriplet(style.getPropertyValue('--title-accent-far-rgb')) || fallbackFar
  };
}

export function readElementDepth(source, fallbackNear, fallbackFar) {
  if (!source) return { near: fallbackNear, far: fallbackFar };
  const rgb = parseRgbTriplet(getComputedStyle(source).getPropertyValue('--el-rgb'));
  if (!rgb) return { near: fallbackNear, far: fallbackFar };
  const shade = (ratio) => rgb.map((channel) => Math.round(channel * ratio));
  return { near: shade(0.62), far: shade(0.22) };
}
