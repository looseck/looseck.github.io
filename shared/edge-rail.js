/* ==========================================================================
   Mobile edge rail — left floating controls
   --------------------------------------------------------------------------
   On mobile viewports the appearance and command floating buttons fold into a
   slim vertical strip attached to the left edge. The first tap only pops out
   the two buttons; tapping a popped-out button performs its original action.
   The rail auto-collapses after a short idle period or when the page moves on.
   ========================================================================== */

const MOBILE_QUERY = '(max-width: 960px), (orientation: landscape) and (max-height: 520px)';
const AUTO_COLLAPSE_MS = 5000;

export function initEdgeRail() {
  const rail = document.querySelector('[data-edge-rail="left"]');
  if (!rail) return;

  const handle = rail.querySelector('[data-edge-handle]');
  const actions = rail.querySelector('.edge-rail__actions');
  if (!handle || !actions) return;

  const media = window.matchMedia(MOBILE_QUERY);
  let expanded = false;
  let timer = 0;
  let suppressFocusCollapse = false;

  const isMobile = () => media.matches;

  function clearTimer() {
    if (timer) {
      window.clearTimeout(timer);
      timer = 0;
    }
  }

  function scheduleCollapse() {
    clearTimer();
    if (!expanded || !isMobile()) return;
    timer = window.setTimeout(() => collapse(rail.contains(document.activeElement)), AUTO_COLLAPSE_MS);
  }

  function firstAction() {
    return actions.querySelector('.appearance-fab, .cmd-fab');
  }

  function expand(focusFirst) {
    if (!isMobile()) return;
    clearTimer();
    expanded = true;
    rail.dataset.state = 'expanded';
    handle.setAttribute('aria-expanded', 'true');
    scheduleCollapse();
    if (focusFirst) {
      suppressFocusCollapse = true;
      firstAction()?.focus({ preventScroll: true });
      suppressFocusCollapse = false;
    }
  }

  function collapse(restoreFocus) {
    clearTimer();
    if (!expanded) return;
    expanded = false;
    rail.dataset.state = 'collapsed';
    handle.setAttribute('aria-expanded', 'false');
    if (restoreFocus && rail.contains(document.activeElement) && document.activeElement !== handle) {
      handle.focus({ preventScroll: true });
    }
  }

  function syncViewport() {
    if (!isMobile()) collapse(false);
  }

  handle.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isMobile()) return;
    if (expanded) {
      collapse(false);
      return;
    }
    expand(event.detail === 0);
  });

  rail.addEventListener('pointerdown', () => {
    if (expanded) scheduleCollapse();
  });

  rail.addEventListener('click', (event) => {
    const actionButton = event.target.closest('.cmd-fab, .appearance-fab');
    if (!actionButton) return;
    collapse(false);
  });

  rail.addEventListener('focusout', (event) => {
    if (!expanded || suppressFocusCollapse) return;
    const next = event.relatedTarget;
    if (!next || rail.contains(next)) return;
    window.setTimeout(() => {
      const active = document.activeElement;
      if (expanded && active && active !== document.body && !rail.contains(active)) collapse(false);
    }, 0);
  });

  document.addEventListener(
    'pointerdown',
    (event) => {
      if (expanded && !rail.contains(event.target)) collapse(false);
    },
    true
  );

  window.addEventListener('scroll', () => collapse(false), { passive: true });
  window.addEventListener('hashchange', () => collapse(false));
  window.addEventListener('popstate', () => collapse(false));
  window.addEventListener('app:routechange', () => collapse(false));
  window.addEventListener('appearance:open', () => collapse(false));

  if (media.addEventListener) media.addEventListener('change', syncViewport);
  else if (media.addListener) media.addListener(syncViewport);

  collapse(false);
}
