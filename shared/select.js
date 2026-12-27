/* ==========================================================================
   Shared custom select — themed combobox + mobile bottom sheet
   --------------------------------------------------------------------------
   Reuse:
     import { enhanceSelect } from '../../shared/select.js';
     const control = enhanceSelect(nativeSelect, {
       eyebrow: 'FILTER',       // optional sheet eyebrow prefix
       sheetTitle: '选择初始星级' // optional sheet title (defaults to 选择{label})
     });
     nativeSelect.value = nextValue;
     control.refresh();         // keep trigger text + selected option in sync
     control.destroy();         // cleanup when the owning module unmounts

   The native <select> stays in the DOM as the value/sync source (visually
   hidden, still controls layout height) and the custom trigger/listbox takes
   over interaction. Options are rendered as textContent only; no HTML from
   option labels is injected. On compact screens the listbox opens as a bottom
   sheet with backdrop + body scroll lock; on desktop it is positioned below
   (or above) the trigger. Styling lives in style.css section 26; modules can
   theme it by setting --ui-select-* custom properties on .ui-select__box.
   ========================================================================== */

const SHEET_QUERY = '(max-width: 720px), (orientation: landscape) and (max-height: 520px)';
const ENHANCED = new WeakMap();
let uid = 0;
let openInstance = null;

function nextId() {
  uid += 1;
  return `ui-select-${uid}`;
}

function optionText(option) {
  return (option?.label || option?.textContent || option?.value || '').trim();
}

/**
 * @param {HTMLSelectElement} select
 * @param {{ label?: string, eyebrow?: string, sheetTitle?: string }} [options]
 * @returns {{ refresh: () => void, open: () => void, close: () => void, destroy: () => void, trigger: HTMLButtonElement, panel: HTMLDivElement }}
 */
export function enhanceSelect(select, options = {}) {
  if (!(select instanceof HTMLSelectElement)) return null;
  if (select.multiple || Number(select.size) > 1) return null;
  const existing = ENHANCED.get(select);
  if (existing) return existing;

  const host = select.parentElement;
  if (!host) return null;

  const doc = select.ownerDocument;
  const win = doc.defaultView;
  const baseId = select.id || nextId();
  const listboxId = `${baseId}-listbox`;
  const savedTabindex = select.getAttribute('tabindex');
  const labelText = options.label
    || select.getAttribute('aria-label')
    || select.labels?.[0]?.textContent?.trim()
    || select.name
    || '选项';
  const eyebrow = options.eyebrow || select.dataset.selectEyebrow || 'SELECT';
  const sheetTitle = options.sheetTitle || `选择${labelText}`;

  /* ------------------------------------------------------------------------
     DOM: keep the native select as the layout sizer, overlay the trigger
     ------------------------------------------------------------------------ */
  const box = doc.createElement('span');
  box.className = 'ui-select__box';
  host.classList.add('ui-select-host');
  host.insertBefore(box, select);
  box.appendChild(select);
  select.classList.add('ui-select__native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  const trigger = doc.createElement('button');
  trigger.type = 'button';
  trigger.className = 'ui-select__trigger';
  trigger.id = `${baseId}-trigger`;
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', listboxId);
  trigger.setAttribute('aria-label', labelText);
  const valueEl = doc.createElement('span');
  valueEl.className = 'ui-select__value';
  const chevron = doc.createElement('span');
  chevron.className = 'ui-select__chevron';
  chevron.setAttribute('aria-hidden', 'true');
  trigger.append(valueEl, chevron);
  box.appendChild(trigger);

  const backdrop = doc.createElement('div');
  backdrop.className = 'ui-select__backdrop';
  backdrop.hidden = true;

  const panel = doc.createElement('div');
  panel.className = 'ui-select__panel';
  panel.id = `${baseId}-panel`;
  panel.hidden = true;
  panel.dataset.mode = 'menu';

  const sheetHead = doc.createElement('div');
  sheetHead.className = 'ui-select__sheet-head';
  sheetHead.hidden = true;
  sheetHead.innerHTML = `
    <div class="ui-select__grip" aria-hidden="true"></div>
    <div class="ui-select__sheet-bar">
      <div class="ui-select__sheet-copy">
        <div class="ui-select__eyebrow"></div>
        <div class="ui-select__title"></div>
      </div>
      <button type="button" class="ui-select__close" aria-label="关闭">×</button>
    </div>
  `;
  const eyebrowEl = sheetHead.querySelector('.ui-select__eyebrow');
  const titleEl = sheetHead.querySelector('.ui-select__title');
  const closeButton = sheetHead.querySelector('.ui-select__close');
  eyebrowEl.textContent = `${eyebrow} // ${labelText}`;
  titleEl.textContent = sheetTitle;

  const list = doc.createElement('div');
  list.className = 'ui-select__list';
  list.id = listboxId;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', labelText);

  const foot = doc.createElement('div');
  foot.className = 'ui-select__foot';
  foot.hidden = true;
  foot.textContent = '点选即应用 · 点空白处关闭';

  panel.append(sheetHead, list, foot);
  doc.body.append(backdrop, panel);

  /* ------------------------------------------------------------------------
     State
     ------------------------------------------------------------------------ */
  let destroyed = false;
  let isOpen = false;
  let activeIndex = -1;
  let optionButtons = [];
  let signature = '';
  let openAbort = null;
  let scrollLocked = false;
  let previousBodyOverflow = '';
  const setupAbort = new AbortController();

  /* ------------------------------------------------------------------------
     Options + value sync
     ------------------------------------------------------------------------ */
  function buildOptions() {
    list.replaceChildren();
    optionButtons = [];
    Array.from(select.options).forEach((option, index) => {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'ui-select__option';
      button.id = `${baseId}-opt-${index}`;
      button.tabIndex = -1;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(index === select.selectedIndex));
      button.disabled = option.disabled;
      const text = doc.createElement('span');
      text.className = 'ui-select__option-label';
      text.textContent = optionText(option);
      const mark = doc.createElement('span');
      mark.className = 'ui-select__option-mark';
      mark.setAttribute('aria-hidden', 'true');
      button.append(text, mark);
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        commit(index);
      });
      list.append(button);
      optionButtons.push(button);
    });
  }

  function refresh() {
    if (destroyed) return;
    const opts = Array.from(select.options);
    const nextSignature = opts
      .map((option) => `${option.value}\u0001${optionText(option)}\u0001${option.disabled ? 1 : 0}`)
      .join('\u0002');
    if (nextSignature !== signature) {
      buildOptions();
      signature = nextSignature;
    } else {
      optionButtons.forEach((button, index) => {
        button.setAttribute('aria-selected', String(index === select.selectedIndex));
        button.disabled = Boolean(opts[index]?.disabled);
      });
    }
    const selected = opts[select.selectedIndex];
    valueEl.textContent = selected ? optionText(selected) : '';
    trigger.disabled = select.disabled;
    if (select.disabled && isOpen) close({ restoreFocus: false });
    if (isOpen) {
      if (activeIndex < 0 || activeIndex >= optionButtons.length || optionButtons[activeIndex]?.disabled) {
        activeIndex = select.selectedIndex;
      }
      syncActive();
    }
  }

  /* ------------------------------------------------------------------------
     Active option (focus stays on the trigger; aria-activedescendant tracks)
     ------------------------------------------------------------------------ */
  function firstEnabled(start = 0, step = 1) {
    const len = optionButtons.length;
    if (!len) return -1;
    let index = start;
    for (let i = 0; i < len; i += 1) {
      if (index >= 0 && index < len && !optionButtons[index].disabled) return index;
      index += step;
      if (index < 0) index = len - 1;
      if (index >= len) index = 0;
    }
    return -1;
  }

  function syncActive({ scroll = false } = {}) {
    optionButtons.forEach((button, index) => {
      button.classList.toggle('is-active', index === activeIndex);
    });
    const active = optionButtons[activeIndex];
    if (active) {
      trigger.setAttribute('aria-activedescendant', active.id);
      if (scroll) active.scrollIntoView({ block: 'nearest' });
    } else {
      trigger.removeAttribute('aria-activedescendant');
    }
  }

  function moveActive(delta) {
    const len = optionButtons.length;
    if (!len) return;
    const next = firstEnabled(activeIndex + delta, delta);
    if (next >= 0) {
      activeIndex = next;
      syncActive({ scroll: true });
    }
  }

  function setActiveEdge(edge) {
    const next = edge === 'last'
      ? firstEnabled(optionButtons.length - 1, -1)
      : firstEnabled(0, 1);
    if (next >= 0) {
      activeIndex = next;
      syncActive({ scroll: true });
    }
  }

  function commit(index) {
    const option = select.options[index];
    if (!option || option.disabled || destroyed) return;
    const changed = select.selectedIndex !== index;
    if (changed) select.selectedIndex = index;
    refresh();
    if (isOpen) close({ restoreFocus: true });
    if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /* ------------------------------------------------------------------------
     Scroll lock (compact sheet only) + positioning (desktop menu)
     ------------------------------------------------------------------------ */
  function lockBodyScroll() {
    if (scrollLocked) return;
    previousBodyOverflow = doc.body?.style.overflow || '';
    if (doc.body) doc.body.style.overflow = 'hidden';
    doc.documentElement.classList.add('ui-select-open');
    scrollLocked = true;
  }

  function unlockBodyScroll() {
    if (!scrollLocked) return;
    if (doc.body) doc.body.style.overflow = previousBodyOverflow;
    doc.documentElement.classList.remove('ui-select-open');
    scrollLocked = false;
  }

  function applyAccentVars() {
    const computed = win.getComputedStyle(trigger);
    const accent = computed.getPropertyValue('--ui-select-accent').trim();
    const accentRgb = computed.getPropertyValue('--ui-select-accent-rgb').trim();
    if (accent) panel.style.setProperty('--ui-select-accent', accent);
    if (accentRgb) panel.style.setProperty('--ui-select-accent-rgb', accentRgb);
  }

  function positionMenu() {
    const rect = trigger.getBoundingClientRect();
    const margin = 8;
    const gap = 6;
    const width = Math.min(Math.max(rect.width, 190), win.innerWidth - margin * 2);
    panel.style.width = `${Math.round(width)}px`;
    panel.style.maxHeight = `${Math.min(280, win.innerHeight - margin * 2)}px`;
    const left = Math.min(Math.max(rect.left, margin), win.innerWidth - width - margin);
    panel.style.left = `${Math.round(left)}px`;
    let top = rect.bottom + gap;
    const height = panel.offsetHeight;
    if (top + height > win.innerHeight - margin && rect.top - gap - height >= margin) {
      top = rect.top - gap - height;
    }
    panel.style.top = `${Math.round(top)}px`;
  }

  /* ------------------------------------------------------------------------
     Open / close + document listeners
     ------------------------------------------------------------------------ */
  function onDocPointerDown(event) {
    if (!isOpen) return;
    if (panel.contains(event.target) || trigger.contains(event.target)) return;
    close({ restoreFocus: false });
  }

  function onDocFocusIn(event) {
    if (!isOpen) return;
    if (panel.contains(event.target) || trigger.contains(event.target)) return;
    close({ restoreFocus: false });
  }

  function onWindowScroll(event) {
    if (!isOpen || panel.dataset.mode === 'sheet') return;
    if (event.target instanceof Node && panel.contains(event.target)) return;
    close({ restoreFocus: false });
  }

  function onViewportChange() {
    if (isOpen) close({ restoreFocus: false });
  }

  function onDocKeyDown(event) {
    if (!isOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
      return;
    }
    if (event.key === 'Tab') {
      close({ restoreFocus: false });
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveActive(1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveActive(-1);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      setActiveEdge('first');
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      setActiveEdge('last');
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (activeIndex >= 0) commit(activeIndex);
    }
  }

  function open(initial = '') {
    if (destroyed || trigger.disabled || !select.isConnected) return;
    if (openInstance && openInstance !== api) openInstance.close({ restoreFocus: false });
    refresh();
    isOpen = true;
    openInstance = api;
    if (doc.activeElement !== trigger) trigger.focus({ preventScroll: true });
    const sheetMode = win.matchMedia(SHEET_QUERY).matches;
    applyAccentVars();
    if (sheetMode) {
      panel.dataset.mode = 'sheet';
      sheetHead.hidden = false;
      foot.hidden = false;
      backdrop.hidden = false;
      panel.hidden = false;
      panel.style.left = '';
      panel.style.right = '';
      panel.style.bottom = '';
      panel.style.width = '';
      panel.style.maxHeight = '';
      panel.style.top = '';
      lockBodyScroll();
    } else {
      panel.dataset.mode = 'menu';
      sheetHead.hidden = true;
      foot.hidden = true;
      backdrop.hidden = true;
      panel.hidden = false;
      panel.style.left = '';
      panel.style.right = '';
      panel.style.bottom = '';
      panel.style.width = '';
      panel.style.maxHeight = '';
      panel.style.top = '';
      positionMenu();
    }
    trigger.setAttribute('aria-expanded', 'true');
    if (select.selectedIndex >= 0 && optionButtons[select.selectedIndex] && !optionButtons[select.selectedIndex].disabled) {
      activeIndex = select.selectedIndex;
    } else {
      activeIndex = firstEnabled();
    }
    if (initial === 'first') setActiveEdge('first');
    else if (initial === 'last') setActiveEdge('last');
    else syncActive({ scroll: true });

    openAbort = new AbortController();
    const signal = openAbort.signal;
    doc.addEventListener('pointerdown', onDocPointerDown, { capture: true, signal });
    doc.addEventListener('keydown', onDocKeyDown, { capture: true, signal });
    doc.addEventListener('focusin', onDocFocusIn, { capture: true, signal });
    win.addEventListener('resize', onViewportChange, { signal });
    win.addEventListener('scroll', onWindowScroll, { capture: true, passive: true, signal });
  }

  function close({ restoreFocus = true } = {}) {
    if (!isOpen) return;
    isOpen = false;
    if (openInstance === api) openInstance = null;
    if (openAbort) {
      openAbort.abort();
      openAbort = null;
    }
    panel.hidden = true;
    backdrop.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-activedescendant');
    optionButtons.forEach((button) => button.classList.remove('is-active'));
    unlockBodyScroll();
    if (restoreFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
  }

  function destroy() {
    if (destroyed) return;
    close({ restoreFocus: false });
    destroyed = true;
    setupAbort.abort();
    if (openAbort) {
      openAbort.abort();
      openAbort = null;
    }
    unlockBodyScroll();
    panel.remove();
    backdrop.remove();
    if (box.parentNode) box.replaceWith(select);
    select.classList.remove('ui-select__native');
    select.removeAttribute('aria-hidden');
    if (savedTabindex === null) select.removeAttribute('tabindex');
    else select.setAttribute('tabindex', savedTabindex);
    host.classList.remove('ui-select-host');
    ENHANCED.delete(select);
    if (openInstance === api) openInstance = null;
  }

  /****** Event bindings (permanent for this instance) ******/
  trigger.addEventListener('click', () => {
    if (isOpen) close({ restoreFocus: true });
    else open();
  }, { signal: setupAbort.signal });

  trigger.addEventListener('keydown', (event) => {
    if (isOpen) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      if (event.key === 'ArrowUp' || event.key === 'End') open('last');
      else open();
    }
  }, { signal: setupAbort.signal });

  closeButton.addEventListener('click', (event) => {
    event.preventDefault();
    close({ restoreFocus: true });
  }, { signal: setupAbort.signal });

  backdrop.addEventListener('click', () => close({ restoreFocus: true }), { signal: setupAbort.signal });

  win.addEventListener('app:routechange', () => {
    if (isOpen) close({ restoreFocus: false });
  }, { signal: setupAbort.signal });

  const api = {
    refresh,
    open: () => open(),
    close: () => close({ restoreFocus: true }),
    destroy,
    get trigger() { return trigger; },
    get panel() { return panel; },
    get listbox() { return list; },
    get isOpen() { return isOpen; }
  };

  ENHANCED.set(select, api);
  refresh();
  return api;
}

/**
 * Enhance every single-line <select> under a root element.
 * @param {ParentNode} [root]
 * @param {{ eyebrow?: string, sheetTitle?: string }} [options]
 * @returns {Array<ReturnType<typeof enhanceSelect>>}
 */
export function enhanceAllSelects(root = document, options = {}) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return Array.from(root.querySelectorAll('select'))
    .map((select) => enhanceSelect(select, options))
    .filter(Boolean);
}