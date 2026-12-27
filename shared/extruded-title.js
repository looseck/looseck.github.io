/* ==========================================================================
   Shared extruded 3D title engine
   --------------------------------------------------------------------------
   Draws a title as layered text: the caller renders one front face per
   segment and provides a rebuildLayers() callback that appends duplicate
   layers along Z. This module owns the 3D transform, drag rotation, inertia,
   click-to-spin, page-entry settle, idle return, visibility pausing and
   reduced-motion behavior.
   ========================================================================== */

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createExtrudedTitle({
  root,
  scene,
  depthControls,
  rebuildLayers,
  baseRX = 8,
  baseRY = -16,
  minRX = -24,
  maxRX = 30,
  idleDelay = 2600,
  spinDuration = 680,
  spinTilt = 5,
  entryRX = 6,
  entryRY = -12,
  entryDuration = 560,
  entryDelay = 70
}) {
  if (!root || !scene || typeof depthControls !== 'function' || typeof rebuildLayers !== 'function') {
    return null;
  }

  const reducedMedia = window.matchMedia(REDUCED_QUERY);
  let reduced = reducedMedia.matches;
  let depthKey = '';

  function shortestBaseOrientation(angle) {
    return baseRY + 360 * Math.round((angle - baseRY) / 360);
  }

  function syncDepth(force = false) {
    const next = depthControls();
    if (!next || !next.count) return;
    const key = next.key || `${next.count}:${next.step}`;
    if (!force && key === depthKey) return;
    depthKey = key;
    rebuildLayers(next);
  }

  syncDepth(true);

  /* --------------------------------------------------------------- motion */

  let rx = baseRX;
  let ry = baseRY;
  let targetRX = baseRX;
  let targetRY = baseRY;
  let velocityX = 0;
  let velocityY = 0;
  let idleAt = 0;
  let spin = null;
  let entry = null;
  let rafId = 0;
  let lastStepAt = 0;
  let visible = true;
  let destroyed = false;

  let activePointer = null;
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let startRX = baseRX;
  let startRY = baseRY;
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

  function shouldRun() {
    return !destroyed && !reduced && visible;
  }

  function settleToRest(now, delay = 0) {
    targetRX = baseRX;
    targetRY = shortestBaseOrientation(ry);
    idleAt = now + delay;
  }

  // Ease-out with a ~7% peak overshoot. With the default 6° / 12° entry
  // offsets the overshoot stays around 0.5–1° before settling at rest.
  function entryEase(progress) {
    const c1 = 1.4;
    const c3 = c1 + 1;
    const shifted = progress - 1;
    return 1 + c3 * shifted * shifted * shifted + c1 * shifted * shifted;
  }

  function playEntry(options = {}) {
    if (destroyed || reduced || activePointer !== null) return;
    const requestedDelay = Number(options.delay);
    const delay = Math.max(0, Number.isFinite(requestedDelay) ? requestedDelay : entryDelay);
    spin = null;
    velocityX = 0;
    velocityY = 0;
    dragging = false;
    moved = false;
    scene.classList.remove('is-dragging');
    entry = {
      startAt: 0,
      delay,
      duration: Math.max(1, entryDuration),
      fromRX: baseRX + entryRX,
      fromRY: baseRY + entryRY
    };
    rx = entry.fromRX;
    ry = entry.fromRY;
    targetRX = entry.fromRX;
    targetRY = entry.fromRY;
    idleAt = Number.POSITIVE_INFINITY;
    applyTransform();
    schedule();
  }

  function startSpin(now) {
    if (reduced) return;
    entry = null;
    const fromY = ry;
    let toY = baseRY + 360 * Math.ceil((fromY - baseRY + 1) / 360);
    if (toY - fromY < 200) toY += 360;
    spin = {
      start: now,
      fromY,
      toY,
      fromX: rx,
      toX: baseRX,
      duration: spinDuration
    };
    velocityX = 0;
    velocityY = 0;
    idleAt = Number.POSITIVE_INFINITY;
  }

  function step(now, dt) {
    // Normalize easing and inertia to 60fps so phones, 120Hz screens and
    // slower devices all feel the same.
    const factor = Math.max(0.25, dt * 60);

    if (entry) {
      if (!entry.startAt) {
        entry.startAt = now + entry.delay;
        if (entry.delay > 0) {
          rx = entry.fromRX;
          ry = entry.fromRY;
          return;
        }
      }
      if (now < entry.startAt) {
        rx = entry.fromRX;
        ry = entry.fromRY;
        return;
      }
      const progress = clamp((now - entry.startAt) / entry.duration, 0, 1);
      const eased = entryEase(progress);
      rx = entry.fromRX + (baseRX - entry.fromRX) * eased;
      ry = entry.fromRY + (baseRY - entry.fromRY) * eased;
      if (progress >= 1) {
        entry = null;
        rx = baseRX;
        ry = baseRY;
        targetRX = baseRX;
        targetRY = baseRY;
        idleAt = now + idleDelay;
      }
      return;
    }

    if (spin) {
      const progress = clamp((now - spin.start) / spin.duration, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      ry = spin.fromY + (spin.toY - spin.fromY) * eased;
      rx = spin.fromX + (spin.toX - spin.fromX) * eased + Math.sin(progress * Math.PI) * spinTilt;
      if (progress >= 1) {
        spin = null;
        rx = baseRX;
        ry = baseRY;
        targetRX = baseRX;
        targetRY = baseRY;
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
      rx = clamp(rx + velocityY * factor, minRX, maxRX);
      velocityX *= Math.pow(0.92, factor);
      velocityY *= Math.pow(0.89, factor);
      targetRX = rx;
      targetRY = ry;
      return;
    }

    velocityX = 0;
    velocityY = 0;

    if (now > idleAt) {
      targetRX = baseRX;
      targetRY = shortestBaseOrientation(ry);
    }

    const settle = 1 - Math.pow(1 - 0.09, factor);
    rx += (targetRX - rx) * settle;
    ry += (targetRY - ry) * settle;

    if (Math.abs(targetRX - rx) < 0.015) rx = targetRX;
    if (Math.abs(targetRY - ry) < 0.015) ry = targetRY;
  }

  function atRest() {
    if (spin || dragging || entry) return false;
    if (Math.abs(velocityX) > 0.03 || Math.abs(velocityY) > 0.03) return false;
    const restY = shortestBaseOrientation(ry);
    return Math.abs(rx - baseRX) < 0.02 && Math.abs(ry - restY) < 0.02;
  }

  function frame(now) {
    rafId = 0;
    if (!shouldRun()) return;
    if (!lastStepAt) lastStepAt = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastStepAt) / 1000));
    lastStepAt = now;
    step(now, dt);

    if (atRest()) {
      rx = baseRX;
      ry = baseRY;
      targetRX = baseRX;
      targetRY = baseRY;
      applyTransform();
      lastStepAt = 0;
      return;
    }

    applyTransform();
    schedule();
  }

  function schedule() {
    if (rafId || !shouldRun()) return;
    rafId = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastStepAt = 0;
  }

  /* -------------------------------------------------------------- pointers */

  function onPointerDown(event) {
    if (reduced || activePointer !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // A real pointer event on the title proves it is on screen. Resume even
    // if IntersectionObserver has not delivered its first visible callback yet.
    visible = true;

    activePointer = event.pointerId;
    dragging = false;
    moved = false;
    spin = null;
    if (entry) {
      entry = null;
      targetRX = rx;
      targetRY = ry;
    }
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
      schedule();
    }
    if (!moved) return;

    targetRY = startRY + dx * 0.42;
    targetRX = clamp(startRX + dy * 0.34, minRX, maxRX);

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
    idleAt = now + idleDelay;
    schedule();
  }

  function onPointerUp(event) {
    endPointer(event);
  }

  function onPointerCancel(event) {
    endPointer(event, true);
  }

  function onLostCapture(event) {
    if (event.pointerId === activePointer) endPointer(event, true);
  }

  function onDragStart(event) {
    event.preventDefault();
  }

  scene.addEventListener('pointerdown', onPointerDown);
  scene.addEventListener('pointermove', onPointerMove);
  scene.addEventListener('pointerup', onPointerUp);
  scene.addEventListener('pointercancel', onPointerCancel);
  scene.addEventListener('lostpointercapture', onLostCapture);
  scene.addEventListener('dragstart', onDragStart);

  /* -------------------------------------------------------------- lifecycle */

  function onReducedChange() {
    reduced = reducedMedia.matches;
    if (reduced) {
      stopLoop();
      activePointer = null;
      dragging = false;
      moved = false;
      spin = null;
      entry = null;
      velocityX = 0;
      velocityY = 0;
      rx = baseRX;
      ry = baseRY;
      targetRX = baseRX;
      targetRY = baseRY;
      scene.classList.remove('is-dragging');
      applyTransform();
    } else {
      schedule();
    }
  }

  function onResize() {
    syncDepth();
  }

  let resizeObserver = null;
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(root);
  } else {
    window.addEventListener('resize', onResize, { passive: true });
  }

  let intersectionObserver = null;
  if ('IntersectionObserver' in window) {
    intersectionObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        visible = entry.isIntersecting;
      }
      if (visible) {
        schedule();
      } else {
        stopLoop();
      }
    }, { threshold: 0.01 });
    intersectionObserver.observe(scene);
  }

  if (typeof reducedMedia.addEventListener === 'function') {
    reducedMedia.addEventListener('change', onReducedChange);
  } else {
    reducedMedia.addListener(onReducedChange);
  }

  applyTransform();
  if (!reduced) schedule();

  return {
    refreshDepth: () => syncDepth(true),
    playEntry,
    destroy() {
      destroyed = true;
      stopLoop();
      scene.removeEventListener('pointerdown', onPointerDown);
      scene.removeEventListener('pointermove', onPointerMove);
      scene.removeEventListener('pointerup', onPointerUp);
      scene.removeEventListener('pointercancel', onPointerCancel);
      scene.removeEventListener('lostpointercapture', onLostCapture);
      scene.removeEventListener('dragstart', onDragStart);
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener('resize', onResize);
      if (intersectionObserver) intersectionObserver.disconnect();
      if (typeof reducedMedia.removeEventListener === 'function') {
        reducedMedia.removeEventListener('change', onReducedChange);
      }
    }
  };
}