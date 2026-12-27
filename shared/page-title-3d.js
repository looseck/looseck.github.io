/* ==========================================================================
   Page title 3D — reuse the home hero extrusion on every page main title
   --------------------------------------------------------------------------
   Enhances .view-title (arcade / tools / gallery / about / module details).
   Inline <span> accents become gradient faces, plain text
   becomes the solid face, and each segment receives a Z-axis stack built by
   the shared extruded-title engine. A MutationObserver picks up titles that
   are rendered later by lazy modules (gallery, game and tool details).
   ========================================================================== */

import { createExtrudedTitle } from './extruded-title.js';
import { mixColor, readAccentDepth, readElementDepth } from './title-depth.js';

const COMPACT_QUERY = '(max-width: 640px)';
const TITLE_SELECTOR = '.view-title';

const SOLID_NEAR = [54, 106, 188];
const SOLID_FAR = [7, 16, 38];
const ACCENT_NEAR_FALLBACK = [120, 110, 246];
const ACCENT_FAR_FALLBACK = [26, 20, 74];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const compactMedia = window.matchMedia(COMPACT_QUERY);
const controllers = new Set();
let installed = false;

function isActiveHeading(heading) {
  const view = heading.closest('.view');
  return Boolean(
    view &&
    !view.hidden &&
    view.dataset.view === document.body.dataset.view &&
    heading.getClientRects().length > 0
  );
}

function parseSegments(heading) {
  const pieces = [];
  let buffer = '';
  // Detail titles are dynamic (character names can be very long). Split plain
  // text into per-character segments so flex-wrap can break onto a second line
  // instead of overflowing narrow phones. Accent spans stay intact to keep
  // their shared gradient.
  const splitChars = heading.classList.contains('detail-title');

  const push = (text, accent) => {
    if (!text) return;
    if (splitChars && !accent) {
      for (const char of text) {
        pieces.push({ text: /\s/.test(char) ? '\u00a0' : char, accent: false });
      }
    } else {
      pieces.push({ text, accent });
    }
  };

  const flush = () => {
    const text = buffer.trim();
    push(text, false);
    buffer = '';
  };

  for (const node of heading.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      buffer += node.textContent;
    } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'SPAN') {
      flush();
      const text = node.textContent.trim();
      push(text, true);
    }
  }
  flush();
  return pieces;
}

function enhanceHeading(heading) {
  if (!heading || heading.dataset.title3dReady === '1') return null;

  const pieces = parseSegments(heading);
  if (!pieces.length) return null;

  const accessible = heading.textContent.replace(/\s+/g, ' ').trim();
  heading.dataset.title3dReady = '1';
  heading.classList.add('title-3d-enhanced');
  if (accessible) heading.setAttribute('aria-label', accessible);

  const srText = document.createElement('span');
  srText.className = 'sr-only';
  srText.textContent = accessible;

  const scene = document.createElement('span');
  scene.className = 'page-title-3d';
  scene.setAttribute('aria-hidden', 'true');

  const segments = pieces.map((piece) => {
    const segment = document.createElement('span');
    segment.className = `page-title-3d__segment page-title-3d__segment--${piece.accent ? 'accent' : 'solid'}`;

    const stack = document.createElement('span');
    stack.className = 'page-title-3d__stack';

    const face = document.createElement('span');
    face.className = 'page-title-3d__layer page-title-3d__layer--face';
    face.textContent = piece.text;

    stack.append(face);
    segment.append(stack);
    scene.append(segment);
    return { ...piece, stack, face };
  });

  heading.replaceChildren(srText, scene);

  function depthControls() {
    const fontSize = parseFloat(window.getComputedStyle(heading).fontSize) || 48;
    const compact = compactMedia.matches;
    const totalDepth = clamp(fontSize * 0.14, 5.6, 12.5);
    const targetStep = compact ? 0.55 : 0.8;
    const maxLayers = compact ? 11 : 15;
    const count = clamp(Math.round(totalDepth / targetStep), 7, maxLayers);
    const step = totalDepth / count;
    return { count, step, key: `${count}:${step.toFixed(3)}` };
  }

  const accentDepth = () => readAccentDepth(ACCENT_NEAR_FALLBACK, ACCENT_FAR_FALLBACK);
  const solidDepth = () => (
    heading.dataset.titleTone === 'element'
      ? readElementDepth(heading, SOLID_NEAR, SOLID_FAR)
      : { near: SOLID_NEAR, far: SOLID_FAR }
  );

  function rebuildLayers({ count, step }) {
    const accentPair = accentDepth();
    const solidPair = solidDepth();
    segments.forEach(({ stack, face, text, accent }) => {
      stack.querySelectorAll('.page-title-3d__layer--back').forEach((node) => node.remove());
      const pair = accent ? accentPair : solidPair;
      const near = pair.near;
      const far = pair.far;

      const fragment = document.createDocumentFragment();
      for (let i = 1; i <= count; i += 1) {
        const t = count > 1 ? (i - 1) / (count - 1) : 0;
        const layer = document.createElement('span');
        layer.className = 'page-title-3d__layer page-title-3d__layer--back';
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
    const solidPair = solidDepth();
    segments.forEach(({ stack, accent }) => {
      const near = accent ? accentPair.near : solidPair.near;
      const far = accent ? accentPair.far : solidPair.far;
      stack.querySelectorAll('.page-title-3d__layer--back').forEach((layer) => {
        const t = Number(layer.dataset.depthT || 0);
        layer.style.setProperty('--back-color', mixColor(near, far, t));
      });
    });
  }

  const controller = createExtrudedTitle({
    root: heading,
    scene,
    depthControls,
    rebuildLayers,
    baseRX: 7,
    baseRY: -14,
    minRX: -22,
    maxRX: 28,
    idleDelay: 2400,
    spinDuration: 640,
    spinTilt: 4
  });

  if (controller) {
    const record = { heading, controller, refreshDepthColors };
    controllers.add(record);
    heading._title3dRecord = record;
    // Detail and gallery titles are enhanced after the route has rendered;
    // play once here when they are created inside the active view.
    if (isActiveHeading(heading)) controller.playEntry?.();
  }
  return controller;
}

function pruneControllers() {
  for (const record of [...controllers]) {
    if (!record.heading.isConnected) {
      record.controller?.destroy?.();
      controllers.delete(record);
    }
  }
}

export function installPageTitles3D(container = document.getElementById('main') || document.body) {
  if (installed || !container) return null;
  installed = true;

  container.querySelectorAll(TITLE_SELECTOR).forEach((heading) => enhanceHeading(heading));
  pruneControllers();

  let scanFrame = 0;
  const pending = new Set();
  let pruneNeeded = false;

  const flush = () => {
    scanFrame = 0;
    if (pruneNeeded) {
      pruneNeeded = false;
      pruneControllers();
    }
    for (const heading of pending) {
      pending.delete(heading);
      if (heading.isConnected) enhanceHeading(heading);
    }
  };

  const queue = () => {
    if (!scanFrame) scanFrame = window.requestAnimationFrame(flush);
  };

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type !== 'childList') continue;
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        if (node.matches?.(TITLE_SELECTOR)) pending.add(node);
        node.querySelectorAll?.(TITLE_SELECTOR).forEach((heading) => pending.add(heading));
      });
      if (mutation.removedNodes.length) pruneNeeded = true;
    }
    if (pending.size || pruneNeeded) queue();
  });

  observer.observe(container, { childList: true, subtree: true });

  const handleAppearanceChange = () => {
    controllers.forEach((record) => record.refreshDepthColors?.());
  };
  window.addEventListener('appearancechange', handleAppearanceChange);

  const handleViewEntered = (event) => {
    const viewName = event.detail?.view;
    if (!viewName) return;
    const active = [...controllers].find((record) => {
      const view = record.heading.closest('.view');
      return view && !view.hidden && view.dataset.view === viewName && record.heading.getClientRects().length > 0;
    });
    active?.controller?.playEntry?.();
  };
  window.addEventListener('viewentered', handleViewEntered);

  return {
    destroy() {
      observer.disconnect();
      window.removeEventListener('appearancechange', handleAppearanceChange);
      window.removeEventListener('viewentered', handleViewEntered);
      if (scanFrame) window.cancelAnimationFrame(scanFrame);
      controllers.forEach((record) => record.controller?.destroy?.());
      controllers.clear();
      installed = false;
    }
  };
}