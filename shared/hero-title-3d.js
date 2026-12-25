/* ==========================================================================
   Home hero title — layered CSS 3D wordmark
   --------------------------------------------------------------------------
   - Every word is a real text element on the front face, with a stack of
     aria-hidden duplicate layers translated along Z to form the extrusion.
   - Pointer drag tilts the whole title; a short click spins it one full turn.
   - Touch devices keep vertical page scrolling (touch-action: pan-y).
   - prefers-reduced-motion keeps the static 3D depth but disables interaction.
   ========================================================================== */

const BASE_RX = 8;
const BASE_RY = -16;
const COMPACT_QUERY = '(max-width: 640px)';
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

const SOLID_NEAR = [54, 104, 184];
const SOLID_FAR = [7, 16, 38];
const ACCENT_NEAR = [124, 104, 246];
const ACCENT_FAR = [24, 20, 72];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function mixColor(from, to, amount) {
  const channel = (index) => Math.round(from[index] + (to[index] - from[index]) * amount);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

function shortestBaseOrientation(angle) {
  return BASE_RY + 360 * Math.round((angle - BASE_RY) / 360);
}

export function initHeroTitle3D(root = document.querySelector('[data-title-3d]')) {
  if (!root) return null;

  const scene = root.querySelector('.hero-title__scene');
  const words = [...root.querySelectorAll('[data-title-word]')];
  if (!scene || !words.length) return null;

  const compactMedia = window.matchMedia(COMPACT_QUERY);
  const reducedMedia = window.matchMedia(REDUCED_QUERY);
  let reduced = reducedMedia.matches;
  let depth = 0;

  /* ---------------------------------------------------------------- layers */

  function buildWord(word) {
    const stack = word.querySelector('[data-title-stack]');
    const face = stack?.querySelector('.hero-title__layer--face');
    if (!stack || !face) return;

    const text = face.textContent.trim();
    const accent = word.classList.contains('hero-title__word--accent');
    const near = accent ? ACCENT_NEAR : SOLID_NEAR;
    const far = accent ? ACCENT_FAR : SOLID_FAR;

    stack.querySelectorAll('.hero-title__layer--back').forEach((node) => node.remove());

    const fragment = document.createDocumentFragment();
    for (let i = 1; i <= depth; i += 1) {
      const t = depth > 1 ? (i - 1) / (depth - 1) : 0;
      const layer = document.createElement('span');
      layer.className = 'hero-title__layer hero-title__layer--back';
      layer.textContent = text;
      layer.setAttribute('aria-hidden', 'true');
      layer.style.setProperty('--title-z', `${(-i * 0.95).toFixed(2)}px`);
      layer.style.setProperty('--back-color', mixColor(near, far, t));
      fragment.append(layer);
    }
    stack.insertBefore(fragment, face);
  }

  function syncDepth(force = false) {
    const next = compactMedia.matches ? 12 : 18;
    if (!force && next === depth) return;
    depth = next;
    words.forEach(buildWord);
  }

  syncDepth(true);

  /* --------------------------------------------------------------- motion */

  let rx = BASE_RX;
  let ry = BASE_RY;
  let targetRX = BASE_RX;
  let targetRY = BASE_RY;
  let velocityX = 0;
  let velocityY = 0;
  let idleAt = 0;
  let spin = null;
  let rafId = 0;
  let lastFrame = 0;
  let lastStepAt = 0;

  let activePointer = null;
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let startRX = BASE_RX;
  let startRY = BASE_RY;
  let lastPX = 0;
  let lastPY = 0;
  let lastVX = 0;
  let lastVY = 0;

  function applyTransform() {
    scene.style.setProperty('--title-rx', `${rx.toFixed(2)}deg`);
    scene.style.setProperty('--title-ry', `${ry.toFixed(2)}deg`);
    const light = 44 + Math.sin((ry * Math.PI) / 180) * 22;
    scene.style.setProperty('--title-light', `${light.toFixed(1)}%`);
  }

  function settleToRest(now, delay = 0) {
    targetRX = BASE_RX;
    targetRY = shortestBaseOrientation(ry);
    idleAt = now + delay;
  }

  function startSpin(now) {
    if (reduced) return;
    const fromY = ry;
    let toY = BASE_RY + 360 * Math.ceil((fromY - BASE_RY + 1) / 360);
    if (toY - fromY < 200) toY += 360;
    spin = {
      start: now,
      fromY,
      toY,
      fromX: rx,
      toX: BASE_RX,
      duration: 680
    };
    velocityX = 0;
    velocityY = 0;
    idleAt = Number.POSITIVE_INFINITY;
  }

  function step(now, dt) {
    // Normalize easing and inertia to 60fps so phones (30fps), 120Hz screens
    // and slower devices all feel the same.
    const factor = Math.max(0.25, dt * 60);

    if (spin) {
      const progress = clamp((now - spin.start) / spin.duration, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      ry = spin.fromY + (spin.toY - spin.fromY) * eased;
      rx = spin.fromX + (spin.toX - spin.fromX) * eased + Math.sin(progress * Math.PI) * 5;
      if (progress >= 1) {
        spin = null;
        rx = BASE_RX;
        ry = BASE_RY;
        targetRX = BASE_RX;
        targetRY = BASE_RY;
        idleAt = now + 1200;
      }
      return;
    }

    if (dragging) {
      const follow = 1 - Math.pow(1 - 0.28, factor);
      rx += (targetRX - rx) * follow;
      ry += (targetRY - ry) * follow;
      return;
    }

    if (Math.abs(velocityX) > 0.03 || Math.abs(velocityY) > 0.03) {
      ry += velocityX * factor;
      rx = clamp(rx + velocityY * factor, -24, 32);
      velocityX *= Math.pow(0.92, factor);
      velocityY *= Math.pow(0.89, factor);
      targetRX = rx;
      targetRY = ry;
      return;
    }

    velocityX = 0;
    velocityY = 0;

    if (now > idleAt) {
      targetRX = BASE_RX;
      targetRY = shortestBaseOrientation(ry);
    }

    const settle = 1 - Math.pow(1 - 0.09, factor);
    rx += (targetRX - rx) * settle;
    ry += (targetRY - ry) * settle;

    if (Math.abs(targetRX - rx) < 0.015) rx = targetRX;
    if (Math.abs(targetRY - ry) < 0.015) ry = targetRY;
  }

  function frame(now) {
    rafId = 0;
    if (reduced) return;
    if (!lastFrame) {
      lastFrame = now;
      lastStepAt = now;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastStepAt) / 1000));
    lastStepAt = now;
    lastFrame = now;
    step(now, dt);
    applyTransform();
    schedule();
  }

  function schedule() {
    if (rafId || reduced) return;
    rafId = window.requestAnimationFrame(frame);
  }

  /* -------------------------------------------------------------- pointers */

  function onPointerDown(event) {
    if (reduced || activePointer !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    activePointer = event.pointerId;
    dragging = false;
    moved = false;
    spin = null;
    velocityX = 0;
    velocityY = 0;
    startX = event.clientX;
    startY = event.clientY;
    lastPX = event.clientX;
    lastPY = event.clientY;
    startRX = targetRX;
    startRY = targetRY;
    lastVX = 0;
    lastVY = 0;

    try {
      scene.setPointerCapture(event.pointerId);
    } catch {
      /* Pointer capture is a progressive enhancement. */
    }
    schedule();
  }

  function onPointerMove(event) {
    if (event.pointerId !== activePointer || reduced) return;

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;

    if (!moved && Math.hypot(dx, dy) > 5) {
      moved = true;
      dragging = true;
      scene.classList.add('is-dragging');
    }
    if (!moved) return;

    targetRY = startRY + dx * 0.42;
    targetRX = clamp(startRX + dy * 0.34, -24, 30);

    const stepX = event.clientX - lastPX;
    const stepY = event.clientY - lastPY;
    lastPX = event.clientX;
    lastPY = event.clientY;
    lastVX = clamp(stepX * 0.42, -18, 18);
    lastVY = clamp(stepY * 0.34, -12, 12);
  }

  function endPointer(event, cancelled = false) {
    if (event.pointerId !== activePointer) return;

    const wasMoved = moved;
    activePointer = null;
    dragging = false;
    moved = false;
    scene.classList.remove('is-dragging');

    try {
      if (scene.hasPointerCapture(event.pointerId)) {
        scene.releasePointerCapture(event.pointerId);
      }
    } catch {
      /* Ignore release errors from already-cancelled pointers. */
    }

    const now = performance.now();
    if (cancelled) {
      settleToRest(now, 1800);
      schedule();
      return;
    }

    if (!wasMoved) {
      startSpin(now);
      schedule();
      return;
    }

    velocityX = clamp(lastVX, -18, 18);
    velocityY = clamp(lastVY, -12, 12);
    idleAt = now + 2600;
    schedule();
  }

  scene.addEventListener('pointerdown', onPointerDown);
  scene.addEventListener('pointermove', onPointerMove);
  scene.addEventListener('pointerup', (event) => endPointer(event));
  scene.addEventListener('pointercancel', (event) => endPointer(event, true));
  scene.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId === activePointer) endPointer(event, true);
  });
  scene.addEventListener('dragstart', (event) => event.preventDefault());

  /* -------------------------------------------------------------- lifecycle */

  function onReducedChange() {
    reduced = reducedMedia.matches;
    if (reduced) {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      activePointer = null;
      dragging = false;
      spin = null;
      velocityX = 0;
      velocityY = 0;
      rx = BASE_RX;
      ry = BASE_RY;
      targetRX = BASE_RX;
      targetRY = BASE_RY;
      scene.classList.remove('is-dragging');
      applyTransform();
    } else {
      schedule();
    }
  }

  function onCompactChange() {
    syncDepth();
  }

  if (typeof reducedMedia.addEventListener === 'function') {
    reducedMedia.addEventListener('change', onReducedChange);
    compactMedia.addEventListener('change', onCompactChange);
  } else {
    reducedMedia.addListener(onReducedChange);
    compactMedia.addListener(onCompactChange);
  }

  applyTransform();
  if (!reduced) schedule();

  return {
    destroy() {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (typeof reducedMedia.removeEventListener === 'function') {
        reducedMedia.removeEventListener('change', onReducedChange);
        compactMedia.removeEventListener('change', onCompactChange);
      }
    }
  };
}