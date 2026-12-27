/* ==========================================================================
   Global restrained click feedback
   - Interactive elements: a small accent-colored ripple from the click point
   - Empty page areas: a faint ring pulse on the ambient background
   - Highlight moments: sparkBurst() / sparkBurstAt() for favorites, random, export
   All nodes live in a pointer-events: none overlay and are removed after the
   animation. Programmatic clicks and prefers-reduced-motion are ignored.
   ========================================================================== */

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
const RIPPLE_LIMIT = 8;
const PULSE_LIMIT = 3;
const SPARK_LIMIT = 4;

const INTERACTIVE_SELECTOR = 'a[href], button, [role="button"], summary';
const SKIP_INTERACTIVE_SELECTOR = [
  '.skip-link',
  '[data-click-fx="off"]',
  '.mod-gallery-stage',
  '.ui-select__trigger',
  '.ui-select__option',
  '.ui-select__close'
].join(', ');
const IGNORE_PULSE_SELECTOR = [
  'a',
  'button',
  '[role="button"]',
  'input',
  'textarea',
  'select',
  'option',
  'label',
  'summary',
  '[contenteditable=""]',
  '[contenteditable="true"]',
  'canvas',
  'dialog',
  '.site-header',
  '.assistant-launcher',
  '.assistant-edge',
  '.assistant-peek',
  '.assistant-panel',
  '.mod-gallery-stage',
  '.mod-snake-stage',
  '.mod-number-merge-stage',
  '[data-click-fx="off"]'
].join(', ');

const motionQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  ? window.matchMedia(REDUCED_QUERY)
  : null;

let initialized = false;
let overlay = null;
const activeRipples = new Set();
const activePulses = new Set();
const activeSparks = new Set();

function prefersReducedMotion() {
  return Boolean(motionQuery?.matches);
}

function ensureOverlay() {
  if (overlay?.isConnected) return overlay;
  overlay = document.createElement('div');
  overlay.className = 'click-fx-layer';
  overlay.setAttribute('aria-hidden', 'true');
  document.body.append(overlay);
  return overlay;
}

function parseRgb(value) {
  const text = String(value || '').trim();
  if (!text) return '';

  const triple = text.match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/);
  if (triple) {
    const nums = triple.slice(1, 4).map(Number);
    if (nums.every((num) => num >= 0 && num <= 255)) return nums.join(', ');
  }

  const fn = text.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i);
  if (fn) {
    const nums = fn.slice(1, 4).map(Number);
    if (nums.every((num) => num >= 0 && num <= 255)) return nums.join(', ');
  }

  const hex = text.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let body = hex[1];
    if (body.length === 3) body = body.split('').map((ch) => ch + ch).join('');
    return [
      parseInt(body.slice(0, 2), 16),
      parseInt(body.slice(2, 4), 16),
      parseInt(body.slice(4, 6), 16)
    ].join(', ');
  }

  return '';
}

function resolveAccentRgb(target) {
  const node = target instanceof Element
    ? target.closest('.mod-gallery-root, .mod-snake-root, .mod-number-merge-root, .mod-electricity-root, .portal-card, .module-card')
    : null;

  if (node) {
    const style = getComputedStyle(node);
    const props = node.matches('.mod-gallery-root')
      ? ['--mod-gallery-accent-rgb', '--mod-gallery-accent']
      : node.matches('.mod-snake-root')
        ? ['--mod-snake-cyan']
        : node.matches('.mod-number-merge-root')
          ? ['--mod-number-merge-magenta', '--mod-number-merge-violet']
          : node.matches('.mod-electricity-root')
            ? ['--mod-electricity-accent']
            : ['--accent-rgb', '--accent'];

    for (const prop of props) {
      const rgb = parseRgb(style.getPropertyValue(prop));
      if (rgb) return rgb;
    }
  }

  const rootStyle = getComputedStyle(document.documentElement);
  return parseRgb(rootStyle.getPropertyValue('--cyan-rgb')) || '100, 231, 255';
}

function clampPoint(x, y) {
  return {
    x: Math.min(window.innerWidth - 1, Math.max(0, x)),
    y: Math.min(window.innerHeight - 1, Math.max(0, y))
  };
}

function cleanupTracked(element, bucket) {
  if (!element) return;
  element.remove();
  bucket.delete(element);
}

function trackWithLimit(element, bucket, limit) {
  bucket.add(element);
  while (bucket.size > limit) {
    const oldest = bucket.values().next().value;
    cleanupTracked(oldest, bucket);
  }
}

function scheduleCleanup(element, bucket, timeout = 760) {
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    cleanupTracked(element, bucket);
  };
  element.addEventListener('animationend', cleanup, { once: true });
  window.setTimeout(cleanup, timeout);
}

function spawnRipple(anchor, point, rgb) {
  const rect = anchor.getBoundingClientRect();
  const size = Math.round(Math.min(180, Math.max(44, Math.max(rect.width, rect.height) * 1.35)));
  const panel = anchor.closest('.mod-gallery-export__panel');
  const dialog = panel ? null : anchor.closest('dialog[open]');
  const host = panel || dialog || ensureOverlay();
  const inDialog = Boolean(panel || dialog);
  const hostRect = inDialog ? host.getBoundingClientRect() : null;
  const x = hostRect ? point.x - hostRect.left : point.x;
  const y = hostRect ? point.y - hostRect.top : point.y;

  const ripple = document.createElement('span');
  ripple.className = `click-fx-ripple${inDialog ? ' click-fx-ripple--dialog' : ''}`;
  ripple.setAttribute('aria-hidden', 'true');
  ripple.style.setProperty('--fx-x', `${Math.round(x)}px`);
  ripple.style.setProperty('--fx-y', `${Math.round(y)}px`);
  ripple.style.setProperty('--fx-size', `${size}px`);
  ripple.style.setProperty('--fx-rgb', rgb);

  host.append(ripple);
  trackWithLimit(ripple, activeRipples, RIPPLE_LIMIT);
  scheduleCleanup(ripple, activeRipples, 680);
}

function spawnPulse(point, rgb) {
  const size = window.innerWidth <= 720 ? 210 : 300;
  const pulse = document.createElement('span');
  pulse.className = 'click-fx-pulse';
  pulse.setAttribute('aria-hidden', 'true');
  pulse.style.setProperty('--fx-x', `${Math.round(point.x)}px`);
  pulse.style.setProperty('--fx-y', `${Math.round(point.y)}px`);
  pulse.style.setProperty('--fx-size', `${size}px`);
  pulse.style.setProperty('--fx-rgb', rgb);

  ensureOverlay().append(pulse);
  trackWithLimit(pulse, activePulses, PULSE_LIMIT);
  scheduleCleanup(pulse, activePulses, 920);
}

function buildSparks(x, y, rgb, host, inDialog, options = {}) {
  const count = Math.max(3, Math.min(9, Number(options.count) || 6));
  const spread = Math.max(10, Math.min(30, Number(options.distance) || 20));
  const wrap = document.createElement('span');
  wrap.className = `click-fx-sparks${inDialog ? ' click-fx-sparks--dialog' : ''}`;
  wrap.setAttribute('aria-hidden', 'true');
  wrap.style.setProperty('--fx-x', `${Math.round(x)}px`);
  wrap.style.setProperty('--fx-y', `${Math.round(y)}px`);
  wrap.style.setProperty('--fx-rgb', rgb);

  for (let i = 0; i < count; i += 1) {
    const spark = document.createElement('span');
    spark.className = 'click-fx-spark';
    const angle = -Math.PI / 2 + (i / count) * Math.PI * 2 + (i % 2 ? 0.2 : -0.12);
    const distance = spread * (0.65 + ((i * 7) % 5) / 10);
    spark.style.setProperty('--fx-dx', `${Math.round(Math.cos(angle) * distance)}px`);
    spark.style.setProperty('--fx-dy', `${Math.round(Math.sin(angle) * distance)}px`);
    spark.style.setProperty('--fx-delay', `${i * 12}ms`);
    spark.style.setProperty('--fx-s', `${i % 3 === 0 ? 5 : 3.5}px`);
    wrap.append(spark);
  }

  host.append(wrap);
  trackWithLimit(wrap, activeSparks, SPARK_LIMIT);
  scheduleCleanup(wrap, activeSparks, 760);
}

export function sparkBurst(anchor, options = {}) {
  if (prefersReducedMotion() || !(anchor instanceof Element)) return;
  const rect = anchor.getBoundingClientRect();
  if (!rect.width && !rect.height) return;

  const rgb = options.rgb ? parseRgb(options.rgb) || resolveAccentRgb(anchor) : resolveAccentRgb(anchor);
  const panel = anchor.closest('.mod-gallery-export__panel');
  const dialog = panel ? null : anchor.closest('dialog[open]');
  const host = panel || dialog;
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  if (host) {
    const hostRect = host.getBoundingClientRect();
    buildSparks(centerX - hostRect.left, centerY - hostRect.top, rgb, host, true, options);
    return;
  }
  buildSparks(centerX, centerY, rgb, ensureOverlay(), false, options);
}

export function sparkBurstAt(x, y, options = {}) {
  if (prefersReducedMotion() || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const rgb = options.rgb ? parseRgb(options.rgb) : resolveAccentRgb(options.target instanceof Element ? options.target : document.body);
  buildSparks(x, y, rgb || resolveAccentRgb(document.body), ensureOverlay(), false, options);
}

function eventPoint(event, anchor) {
  const rect = anchor.getBoundingClientRect();
  if (event.detail === 0 || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) {
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  return clampPoint(event.clientX, event.clientY);
}

function handleClick(event) {
  // Programmatic clicks (tests, scripts) should stay silent; only real user input animates.
  if (!event.isTrusted || prefersReducedMotion()) return;

  const target = event.target instanceof Element ? event.target : event.target?.parentElement;
  if (!target || !target.isConnected) return;

  const interactive = target.closest(INTERACTIVE_SELECTOR);
  if (interactive) {
    if (interactive.matches(SKIP_INTERACTIVE_SELECTOR) || interactive.closest(SKIP_INTERACTIVE_SELECTOR)) return;
    if (interactive.matches(':disabled, [aria-disabled="true"]')) return;
    const point = eventPoint(event, interactive);
    spawnRipple(interactive, point, resolveAccentRgb(interactive));
    return;
  }

  if (target.closest(IGNORE_PULSE_SELECTOR)) return;
  if (document.querySelector('dialog[open]')) return;

  const selection = window.getSelection?.();
  if (selection && !selection.isCollapsed && selection.toString().trim()) return;

  if (event.detail === 0 || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
  const point = clampPoint(event.clientX, event.clientY);
  spawnPulse(point, resolveAccentRgb(target));
}

function clearEffects() {
  activeRipples.forEach((element) => element.remove());
  activePulses.forEach((element) => element.remove());
  activeSparks.forEach((element) => element.remove());
  activeRipples.clear();
  activePulses.clear();
  activeSparks.clear();
  overlay?.replaceChildren();
}

export function initClickFx() {
  if (initialized) return () => {};
  initialized = true;
  document.addEventListener('click', handleClick, true);
  const onMotionChange = () => {
    if (prefersReducedMotion()) clearEffects();
  };
  motionQuery?.addEventListener?.('change', onMotionChange);

  return () => {
    document.removeEventListener('click', handleClick, true);
    motionQuery?.removeEventListener?.('change', onMotionChange);
    clearEffects();
    initialized = false;
  };
}