/* ==========================================================================
   Mobile navigation drawer
   --------------------------------------------------------------------------
   Below the mobile breakpoint the horizontal nav collapses into a left-edge
   hamburger that opens a focus-trapped drawer. Desktop keeps the original
   inline nav untouched. Handles scroll locking, scrim/Escape close, route
   changes, focus restoration and the appearance/command quick actions.
   ========================================================================== */

const MOBILE_QUERY = '(max-width: 760px), (orientation: landscape) and (max-height: 520px)';
const CLOSE_FALLBACK_MS = 240;
const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function initMobileNav() {
  const layer = document.querySelector('[data-mobile-nav-layer]');
  const drawer = layer?.querySelector('[data-mobile-nav-drawer]');
  const openButton = document.querySelector('[data-mobile-nav-open]');

  if (!(layer instanceof HTMLElement) || !(drawer instanceof HTMLElement) || !(openButton instanceof HTMLElement)) {
    return null;
  }

  const media = window.matchMedia(MOBILE_QUERY);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const closeButton = drawer.querySelector('.mobile-nav-close');

  let open = false;
  let lastFocus = null;
  let closeTimer = 0;
  let openFrame = 0;

  const isMobile = () => media.matches;

  function clearPending() {
    if (closeTimer) {
      window.clearTimeout(closeTimer);
      closeTimer = 0;
    }
    if (openFrame) {
      window.cancelAnimationFrame(openFrame);
      openFrame = 0;
    }
  }

  function setExpanded(value) {
    openButton.setAttribute('aria-expanded', String(value));
  }

  function focusableItems() {
    return Array.from(drawer.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
      (node) => node instanceof HTMLElement && node.offsetParent !== null
    );
  }

  function openDrawer() {
    if (open || !isMobile()) return;
    clearPending();
    open = true;
    lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    layer.hidden = false;
    layer.classList.remove('is-open');
    void layer.offsetWidth;
    document.documentElement.classList.add('is-mobile-nav-open');
    setExpanded(true);
    openFrame = window.requestAnimationFrame(() => {
      openFrame = 0;
      if (!open) return;
      layer.classList.add('is-open');
      const first = focusableItems()[0];
      (first || drawer).focus({ preventScroll: true });
    });
  }

  function closeDrawer(options = {}) {
    const { restoreFocus = true, immediate = false } = options;
    if (!open) {
      if (immediate) {
        clearPending();
        layer.classList.remove('is-open');
        layer.hidden = true;
      }
      return;
    }

    open = false;
    clearPending();
    layer.classList.remove('is-open');
    document.documentElement.classList.remove('is-mobile-nav-open');
    setExpanded(false);

    const finish = () => {
      if (open) return;
      layer.hidden = true;
      layer.classList.remove('is-open');
    };

    if (immediate || reducedMotion.matches) {
      finish();
    } else {
      closeTimer = window.setTimeout(finish, CLOSE_FALLBACK_MS);
    }

    const target = restoreFocus ? (lastFocus || openButton) : null;
    lastFocus = null;
    if (target instanceof HTMLElement && target.isConnected) {
      target.focus({ preventScroll: true });
    }
  }

  function activateHeaderAction(kind) {
    const selector = kind === 'command' ? '[data-command-open]' : '[data-appearance-open]';
    const target = document.querySelector(`.nav-mobile-tools ${selector}`);
    closeDrawer({ restoreFocus: false, immediate: true });
    if (!(target instanceof HTMLElement)) return;
    target.focus({ preventScroll: true });
    target.click();
  }

  openButton.addEventListener('click', () => {
    if (open) closeDrawer();
    else openDrawer();
  });

  layer.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;

    const action = event.target.closest('[data-mobile-nav-action]');
    if (action instanceof HTMLElement) {
      activateHeaderAction(action.dataset.mobileNavAction);
      return;
    }

    if (event.target.closest('[data-mobile-nav-close]')) {
      closeDrawer();
      return;
    }

    if (event.target.closest('[data-mobile-nav-link]')) {
      closeDrawer();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (!open) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeDrawer();
      return;
    }

    if (event.key !== 'Tab') return;
    const items = focusableItems();
    if (!items.length) {
      event.preventDefault();
      drawer.focus({ preventScroll: true });
      return;
    }

    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !drawer.contains(active)) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      }
    } else if (active === last || !drawer.contains(active)) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  });

  window.addEventListener('appearance:open', () => closeDrawer({ restoreFocus: false }));
  window.addEventListener('command:open', () => closeDrawer({ restoreFocus: false }));
  window.addEventListener('hashchange', () => closeDrawer({ restoreFocus: false }));
  window.addEventListener('popstate', () => closeDrawer({ restoreFocus: false }));
  window.addEventListener('app:routechange', () => closeDrawer({ restoreFocus: false }));

  const syncViewport = () => {
    if (!isMobile()) closeDrawer({ restoreFocus: false, immediate: true });
  };
  if (media.addEventListener) media.addEventListener('change', syncViewport);
  else if (media.addListener) media.addListener(syncViewport);

  closeDrawer({ restoreFocus: false, immediate: true });
  return { open: openDrawer, close: closeDrawer };
}