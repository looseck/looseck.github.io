/* ==========================================================================
   Sliding nav indicator
   --------------------------------------------------------------------------
   A single shared pill sits behind the nav links. Whenever aria-current moves
   to a new link, the pill glides from the previous link's box to the new one
   and eases its width to fit the label. First paint, resizes and font loads
   reposition without animation.
   ========================================================================== */

export function initNavIndicator(nav = document.querySelector('.site-nav')) {
  if (!nav) return null;

  const links = [...nav.querySelectorAll('.nav-link[data-nav]')];
  if (!links.length) return null;

  let indicator = nav.querySelector('.nav-indicator');
  if (!indicator) {
    indicator = document.createElement('span');
    indicator.className = 'nav-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    nav.prepend(indicator);
  }

  const reducedMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  let positioned = false;
  let lastGeometry = '';
  let frame = 0;

  const activeLink = () => nav.querySelector('.nav-link[aria-current="page"]') || links[0];

  function cancelTransitions() {
    if (typeof indicator.getAnimations !== 'function') return;
    indicator.getAnimations().forEach((animation) => animation.cancel());
  }

  function applyPosition(link, animate) {
    if (!link) return;

    const navRect = nav.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    if (!linkRect.width || !linkRect.height) return;

    const instant = !positioned || !animate || reducedMedia.matches;
    const geometryKey = `${linkRect.left - navRect.left - nav.clientLeft}|${linkRect.top - navRect.top - nav.clientTop}|${linkRect.width}|${linkRect.height}`;

    if (instant && lastGeometry === geometryKey) {
      cancelTransitions();
      indicator.classList.remove('is-instant');
      indicator.classList.add('is-ready');
      return;
    }
    lastGeometry = geometryKey;

    if (instant) {
      // Cancel any in-flight transition, flush the new geometry, then re-enable
      // motion on the next frame so this update never glides from the old box.
      cancelTransitions();
      indicator.classList.add('is-instant');
    }

    indicator.style.setProperty('--nav-indicator-x', `${(linkRect.left - navRect.left - nav.clientLeft).toFixed(2)}px`);
    indicator.style.setProperty('--nav-indicator-y', `${(linkRect.top - navRect.top - nav.clientTop).toFixed(2)}px`);
    indicator.style.setProperty('--nav-indicator-w', `${linkRect.width.toFixed(2)}px`);
    indicator.style.setProperty('--nav-indicator-h', `${linkRect.height.toFixed(2)}px`);

    if (instant) {
      void indicator.offsetWidth;
      if (!positioned) {
        positioned = true;
        window.requestAnimationFrame(() => {
          indicator.classList.remove('is-instant');
          indicator.classList.add('is-ready');
        });
      } else {
        window.requestAnimationFrame(() => indicator.classList.remove('is-instant'));
      }
      return;
    }

    indicator.classList.remove('is-instant');
    indicator.classList.add('is-ready');
  }

  function move(animate = true) {
    applyPosition(activeLink(), animate);
  }

  function queueRefresh() {
    if (frame) return;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      applyPosition(activeLink(), false);
    });
  }

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(queueRefresh);
    observer.observe(nav);
  }
  window.addEventListener('resize', queueRefresh, { passive: true });
  window.addEventListener('load', queueRefresh, { once: true });
  if (document.fonts?.ready) {
    document.fonts.ready.then(queueRefresh).catch(() => {});
  }
  if (typeof reducedMedia.addEventListener === 'function') {
    reducedMedia.addEventListener('change', queueRefresh);
  } else {
    reducedMedia.addListener(queueRefresh);
  }

  // Let the router publish aria-current first: its synchronous move() while
  // !positioned snaps straight to the deep-linked tab instead of gliding in
  // from 首页. The fallback keeps the pill alive when used without a router.
  window.requestAnimationFrame(() => {
    if (!positioned) applyPosition(activeLink(), false);
  });

  return { move, refresh: queueRefresh };
}