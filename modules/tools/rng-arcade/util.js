/* --------------------------------------------------------------------------
   Shared helpers for 乱数游艺厅 sub-tools (local-only, no network).
   Loaded lazily together with each cabinet module.
   -------------------------------------------------------------------------- */

import { prefersReducedMotion } from '../../../shared/dom.js';
import { MOTION } from '../../../shared/motion.js';
import { initModeIndicator } from '../../../shared/mode-indicator.js';

export { prefersReducedMotion };

const segmentedControllers = new WeakMap();

/**
 * Adds the shared sliding pill behind a row of aria-pressed toggle buttons.
 * Safe to call again after re-rendering the buttons inside the same container.
 * Returns { move(), refresh(), destroy() } or null.
 */
export function bindSegmented(container, buttons, { signal } = {}) {
  if (!container) return null;
  const previous = segmentedControllers.get(container);
  if (previous) previous.destroy();
  const items = Array.from(buttons || []).filter(Boolean);
  if (!items.length) return null;

  const indicator = document.createElement('span');
  indicator.className = 'mod-rng-seg__indicator';
  indicator.setAttribute('aria-hidden', 'true');
  container.classList.add('mod-rng-seg');
  container.prepend(indicator);

  const local = new AbortController();
  if (signal) {
    if (signal.aborted) local.abort();
    else signal.addEventListener('abort', () => local.abort(), { once: true });
  }
  const api = initModeIndicator({ container, indicator, buttons: items, signal: local.signal });
  const controller = {
    move: (animate = true) => api.move(Boolean(animate)),
    refresh: () => api.refresh(),
    destroy() {
      local.abort();
      indicator.remove();
      segmentedControllers.delete(container);
    }
  };
  segmentedControllers.set(container, controller);
  return controller;
}

/** Uniform random integer in [0, maxExclusive) using crypto when available. */
export function randomInt(maxExclusive) {
  const max = Math.floor(Number(maxExclusive));
  if (!Number.isFinite(max) || max <= 0) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const limit = Math.floor(0x100000000 / max) * max;
    const buffer = new Uint32Array(1);
    let value = 0;
    do {
      crypto.getRandomValues(buffer);
      value = buffer[0];
    } while (value >= limit);
    return value % max;
  }
  return Math.floor(Math.random() * max);
}

/** Fisher–Yates shuffle returning a new array. */
export function shuffle(list) {
  const arr = Array.from(list);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickOne(list) {
  if (!Array.isArray(list) || !list.length) return undefined;
  return list[randomInt(list.length)];
}

/** Pick up to `count` distinct items from `list` (returns a shuffled subset). */
export function sample(list, count) {
  return shuffle(list).slice(0, Math.max(0, Math.min(count, list.length)));
}

/** Tracked timers so every cabinet can clear pending work in its cleanup(). */
export function createTimers() {
  const ids = new Set();
  return {
    set(fn, ms) {
      const timerId = window.setTimeout(() => {
        ids.delete(timerId);
        fn();
      }, ms);
      ids.add(timerId);
      return timerId;
    },
    clear(timerId) {
      if (ids.has(timerId)) {
        window.clearTimeout(timerId);
        ids.delete(timerId);
      }
    },
    clearAll() {
      ids.forEach((timerId) => window.clearTimeout(timerId));
      ids.clear();
    }
  };
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-1000px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Brief label swap for copy buttons (press feedback, not a status loop). */
export function bindCopyFeedback(button, timers, { done = '已复制', failed = '复制失败', resetAfter = 1600 } = {}) {
  if (!button) return () => {};
  const idleLabel = button.textContent;
  let pending = null;
  return async (text) => {
    const ok = await copyText(text);
    button.textContent = ok ? done : failed;
    button.dataset.copied = ok ? 'true' : 'false';
    if (pending !== null) timers.clear(pending);
    pending = timers.set(() => {
      pending = null;
      if (button.isConnected) {
        button.textContent = idleLabel;
        button.dataset.copied = 'false';
      }
    }, resetAfter);
  };
}

/** Status line pulse shared by the cabinets: opacity 0.55→1 and -2px→0 in 160ms. */
export function pulseStatus(node) {
  if (!node || prefersReducedMotion() || typeof node.animate !== 'function') return;
  try {
    node.animate(
      [
        { opacity: 0.55, transform: 'translateX(-2px)' },
        { opacity: 1, transform: 'translateX(0px)' }
      ],
      { duration: MOTION.fast, easing: MOTION.easeFast }
    );
  } catch {}
}

/** Registers window/document event listeners on an AbortSignal-friendly controller. */
export function on(node, type, handler, signal) {
  if (!node) return;
  node.addEventListener(type, handler, { signal });
}

/** Formats a number with fixed decimals without trailing noise. */
export function formatNumber(value, decimals = 1) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return num.toFixed(decimals);
}