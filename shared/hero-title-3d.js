/* ==========================================================================
   Home hero title — layered CSS 3D wordmark
   --------------------------------------------------------------------------
   Markup lives in index.html (front face per word). This adapter builds the
   extruded back layers and hands interaction over to the shared engine.
   ========================================================================== */

import { createExtrudedTitle } from './extruded-title.js';
import { mixColor, readAccentDepth } from './title-depth.js';

const COMPACT_QUERY = '(max-width: 640px)';

const SOLID_NEAR = [54, 104, 184];
const SOLID_FAR = [7, 16, 38];
const ACCENT_NEAR_FALLBACK = [124, 104, 246];
const ACCENT_FAR_FALLBACK = [24, 20, 72];

export function initHeroTitle3D(root = document.querySelector('[data-title-3d]')) {
  if (!root) return null;

  const scene = root.querySelector('.hero-title__scene');
  const words = [...root.querySelectorAll('[data-title-word]')];
  if (!scene || !words.length) return null;

  const compactMedia = window.matchMedia(COMPACT_QUERY);
  const segments = words.map((word) => {
    const stack = word.querySelector('[data-title-stack]');
    const face = stack?.querySelector('.hero-title__layer--face');
    return stack && face
      ? {
          stack,
          face,
          text: face.textContent.trim(),
          accent: word.classList.contains('hero-title__word--accent')
        }
      : null;
  }).filter(Boolean);

  if (!segments.length) return null;

  function depthControls() {
    const compact = compactMedia.matches;
    const count = compact ? 12 : 18;
    return { count, step: 0.95, key: `${count}:0.95` };
  }

  const accentDepth = () => readAccentDepth(ACCENT_NEAR_FALLBACK, ACCENT_FAR_FALLBACK);

  function rebuildLayers({ count, step }) {
    const accentPair = accentDepth();
    segments.forEach(({ stack, face, text, accent }) => {
      stack.querySelectorAll('.hero-title__layer--back').forEach((node) => node.remove());
      const near = accent ? accentPair.near : SOLID_NEAR;
      const far = accent ? accentPair.far : SOLID_FAR;

      const fragment = document.createDocumentFragment();
      for (let i = 1; i <= count; i += 1) {
        const t = count > 1 ? (i - 1) / (count - 1) : 0;
        const layer = document.createElement('span');
        layer.className = 'hero-title__layer hero-title__layer--back';
        layer.textContent = text;
        layer.setAttribute('aria-hidden', 'true');
        layer.dataset.depthT = t.toFixed(4);
        layer.style.setProperty('--title-z', `${(-i * step).toFixed(2)}px`);
        layer.style.setProperty('--back-color', mixColor(near, far, t));
        fragment.append(layer);
      }
      stack.insertBefore(fragment, face);
    });
  }

  function refreshDepthColors() {
    const accentPair = accentDepth();
    segments.forEach(({ stack, accent }) => {
      const near = accent ? accentPair.near : SOLID_NEAR;
      const far = accent ? accentPair.far : SOLID_FAR;
      stack.querySelectorAll('.hero-title__layer--back').forEach((layer) => {
        const t = Number(layer.dataset.depthT || 0);
        layer.style.setProperty('--back-color', mixColor(near, far, t));
      });
    });
  }

  window.addEventListener('appearancechange', refreshDepthColors);

  const controller = createExtrudedTitle({
    root,
    scene,
    depthControls,
    rebuildLayers,
    baseRX: 8,
    baseRY: -16,
    minRX: -24,
    maxRX: 32
  });
  if (!controller) return null;

  const view = root.closest('.view');
  const handleViewEntered = (event) => {
    if (!view || event.detail?.view !== view.dataset.view) return;
    controller.playEntry?.();
  };
  window.addEventListener('viewentered', handleViewEntered);
  const destroy = controller.destroy;
  controller.destroy = () => {
    window.removeEventListener('viewentered', handleViewEntered);
    window.removeEventListener('appearancechange', refreshDepthColors);
    destroy?.();
  };
  return controller;
}
