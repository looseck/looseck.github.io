/* ==========================================================================
   Sliding segmented-control indicator
   --------------------------------------------------------------------------
   A single shared pill sits behind a two-option segmented control (game mode
   switches, etc.). When aria-pressed moves to the other option, the pill
   glides from the old button's box to the new one and eases its width /
   height to fit. First paint, resizes, font loads and reduced-motion changes
   reposition without animation.
   ========================================================================== */

export function initModeIndicator({
  container,
  indicator,
  buttons,
  signal,
  activeAttribute = 'aria-pressed',
  activeValue = 'true'
} = {}) {
  const items = Array.isArray(buttons) ? buttons.filter(Boolean) : [];
  if (!container || !indicator || !items.length) {
    return { move() {}, refresh() {} };
  }

  const reducedMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  let positioned = false;
  let lastGeometry = '';
  let frame = 0;
  let disposed = false;
  let observer = null;

  const activeButton = () =>
    items.find((button) => button.getAttribute(activeAttribute) === activeValue) || items[0];

  function cancelTransitions() {
    if (typeof indicator.getAnimations !== 'function') return;
    indicator.getAnimations().forEach((animation) => animation.cancel());
  }

  function applyPosition(button, animate) {
    if (disposed || !button) return;

    const containerRect = container.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    if (!buttonRect.width || !buttonRect.height) return;

    // A modal opening animation may scale an ancestor while we measure.
    // Convert visual rects back to layout pixels so the first placement
    // (and ResizeObserver refreshes during the entrance) stays exact.
    const scaleX = container.offsetWidth ? containerRect.width / container.offsetWidth : 1;
    const scaleY = container.offsetHeight ? containerRect.height / container.offsetHeight : 1;
    const x = ((buttonRect.left - containerRect.left) / scaleX - container.clientLeft).toFixed(2);
    const y = ((buttonRect.top - containerRect.top) / scaleY - container.clientTop).toFixed(2);
    const w = (buttonRect.width / scaleX).toFixed(2);
    const h = (buttonRect.height / scaleY).toFixed(2);
    const geometryKey = `${x}|${y}|${w}|${h}`;
    const instant = !positioned || !animate || reducedMedia.matches;

    if (instant && lastGeometry === geometryKey) {
      // Same geometry: keep any in-flight glide intact; a pending instant
      // placement already has its own frame queued to reveal the indicator.
      return;
    }
    lastGeometry = geometryKey;

    if (instant) {
      cancelTransitions();
      indicator.classList.add('is-instant');
    }

    indicator.style.setProperty('--mode-indicator-x', `${x}px`);
    indicator.style.setProperty('--mode-indicator-y', `${y}px`);
    indicator.style.setProperty('--mode-indicator-w', `${w}px`);
    indicator.style.setProperty('--mode-indicator-h', `${h}px`);

    if (instant) {
      // Flush the new geometry before re-enabling transitions so first paint
      // and viewport relayouts never glide in from the other option.
      void indicator.offsetWidth;
      if (!positioned) {
        positioned = true;
        window.requestAnimationFrame(() => {
          if (disposed) return;
          indicator.classList.remove('is-instant');
          indicator.classList.add('is-ready');
        });
      } else {
        window.requestAnimationFrame(() => {
          if (!disposed) indicator.classList.remove('is-instant');
        });
      }
      return;
    }

    indicator.classList.remove('is-instant');
    indicator.classList.add('is-ready');
  }

  function move(animate = true) {
    applyPosition(activeButton(), Boolean(animate));
  }

  function queueRefresh() {
    if (frame || disposed) return;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      if (!disposed) applyPosition(activeButton(), false);
    });
  }

  if ('ResizeObserver' in window) {
    observer = new ResizeObserver(queueRefresh);
    observer.observe(container);
    items.forEach((button) => observer.observe(button));
  }
  if (signal) {
    window.addEventListener('resize', queueRefresh, { passive: true, signal });
    window.addEventListener('load', queueRefresh, { once: true, signal });
    if (typeof reducedMedia.addEventListener === 'function') {
      reducedMedia.addEventListener('change', queueRefresh, { signal });
    } else {
      reducedMedia.addListener(queueRefresh);
    }
  }
  if (document.fonts?.ready) {
    document.fonts.ready.then(queueRefresh).catch(() => {});
  }

  const stop = () => {
    disposed = true;
    if (frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (typeof reducedMedia.removeEventListener !== 'function') {
      reducedMedia.removeListener(queueRefresh);
    }
  };
  if (signal) {
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  }

  window.requestAnimationFrame(() => {
    if (!positioned) applyPosition(activeButton(), false);
  });

  return { move, refresh: queueRefresh };
}