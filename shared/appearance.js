/* ==========================================================================
   Appearance settings — accent preset, reading size and static background mode
   --------------------------------------------------------------------------
   Preferences live in localStorage under a single key and are applied to
   <html> as data attributes. A tiny inline script in index.html applies the
   same attributes before first paint so there is no default-theme flash.

   Static background mode keeps the legacy data-contrast="high" hook for saved
   preferences and only replaces the flowing background with a static gradient;
   text, surfaces, blur and decorative motion keep their normal styling. When
   the system asks for reduced motion and the user has not explicitly chosen a
   background mode, the static background is used by default; an explicit user
   choice always wins.
   ========================================================================== */

import { readJSON, writeJSON } from './storage.js';
import { initModeIndicator } from './mode-indicator.js';

const STORAGE_KEY = 'geekbase.appearance.v1';
const ACCENT_OPTIONS = Object.freeze(['cyan', 'violet', 'mint', 'amber', 'pink']);
const READING_OPTIONS = Object.freeze(['std', 'large', 'xlarge']);
const DEFAULTS = Object.freeze({ accent: 'cyan', reading: 'std', contrast: 'normal' });
const ACCENT_LABELS = Object.freeze({
  cyan: '赛博青',
  violet: '霓虹紫',
  mint: '薄荷绿',
  amber: '琥珀橙',
  pink: '赛博粉'
});
const READING_LABELS = Object.freeze({
  std: '标准',
  large: '大',
  xlarge: '特大'
});
const DEFAULT_HINT = '更改会立即生效，并保存在本机浏览器。';

const reducedMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : null;

function normalizeAppearance(raw, reducedMotion = false) {
  const source = raw && typeof raw === 'object' ? raw : {};
  // The former "white" preset was retired in favor of the pink accent.
  const accent = source.accent === 'white' ? 'pink' : source.accent;
  const requestedContrast = source.contrast === 'high' ? 'high' : 'normal';
  const hasOverrideFlag = Object.prototype.hasOwnProperty.call(source, 'contrastOverride');
  // Legacy saves with contrast:"high" came from an explicit toggle.
  const contrastOverride = hasOverrideFlag
    ? source.contrastOverride === true
    : requestedContrast === 'high';
  return {
    accent: ACCENT_OPTIONS.includes(accent) ? accent : DEFAULTS.accent,
    reading: READING_OPTIONS.includes(source.reading) ? source.reading : DEFAULTS.reading,
    contrast: contrastOverride ? requestedContrast : (reducedMotion ? 'high' : 'normal'),
    contrastOverride
  };
}

function loadAppearance() {
  return normalizeAppearance(readJSON(STORAGE_KEY, DEFAULTS), Boolean(reducedMedia?.matches));
}

function isDefaultAppearance(state) {
  return (
    state.accent === DEFAULTS.accent &&
    state.reading === DEFAULTS.reading &&
    !state.contrastOverride
  );
}

function applyAppearance(state, notify) {
  const root = document.documentElement;
  root.dataset.accent = state.accent;
  root.dataset.reading = state.reading;
  root.dataset.contrast = state.contrast;

  if (notify) {
    window.dispatchEvent(
      new CustomEvent('appearancechange', {
        detail: { ...state }
      })
    );
  }
}

export function initAppearance() {
  const root = document.documentElement;
  const dialog = document.getElementById('appearance-dialog');
  const accentGroup = dialog?.querySelector('[data-accent-group]');
  const readingGroup = dialog?.querySelector('[data-reading-group]');
  const accentIndicator = dialog?.querySelector('.appearance-accent-indicator');
  const readingIndicator = dialog?.querySelector('.appearance-reading-indicator');
  const accentButtons = Array.from(document.querySelectorAll('[data-accent-option]'));
  const readingButtons = Array.from(document.querySelectorAll('[data-reading-option]'));
  const contrastToggle = dialog?.querySelector('[data-contrast-toggle]');
  const resetButton = dialog?.querySelector('[data-appearance-reset]');
  const closeButton = dialog?.querySelector('[data-appearance-close]');
  const statusEl = dialog?.querySelector('[data-appearance-status]');
  const previewNameEl = dialog?.querySelector('[data-wallpaper-preview-name]');
  const openTriggers = Array.from(document.querySelectorAll('[data-appearance-open]'));

  let state = loadAppearance();
  let lastTrigger = null;

  const accentIndicatorControl = initModeIndicator({
    container: accentGroup,
    indicator: accentIndicator,
    buttons: accentButtons,
    activeAttribute: 'aria-checked'
  });
  const readingIndicatorControl = initModeIndicator({
    container: readingGroup,
    indicator: readingIndicator,
    buttons: readingButtons,
    activeAttribute: 'aria-checked'
  });

  applyAppearance(state, false);

  function setStatus(message) {
    if (statusEl) statusEl.textContent = message;
  }

  function syncControls(animate = false) {
    accentButtons.forEach((button) => {
      const checked = button.dataset.accentOption === state.accent;
      button.setAttribute('aria-checked', String(checked));
      button.tabIndex = checked ? 0 : -1;
    });
    readingButtons.forEach((button) => {
      const checked = button.dataset.readingOption === state.reading;
      button.setAttribute('aria-checked', String(checked));
      button.tabIndex = checked ? 0 : -1;
    });
    contrastToggle?.setAttribute('aria-checked', String(state.contrast === 'high'));
    if (previewNameEl) {
      previewNameEl.textContent = `${ACCENT_LABELS[state.accent]} · 静态渐变`;
    }
    if (resetButton) resetButton.disabled = isDefaultAppearance(state);
    accentIndicatorControl.move(animate);
    readingIndicatorControl.move(animate);
  }

  function persistState(message) {
    const saved = writeJSON(STORAGE_KEY, state);
    setStatus(saved ? message : '浏览器未允许写入本地存储，本次更改只在当前页面生效。');
  }

  function commit(patch, message) {
    state = normalizeAppearance(
      { ...state, ...patch },
      Boolean(reducedMedia?.matches)
    );
    applyAppearance(state, true);
    syncControls(true);
    persistState(message);
  }

  function selectAccent(value) {
    if (!ACCENT_OPTIONS.includes(value)) return;
    if (value === state.accent) {
      setStatus(`当前已是「${ACCENT_LABELS[value]}」。`);
      return;
    }
    commit({ accent: value }, `主题色已切换为「${ACCENT_LABELS[value]}」。`);
  }

  function selectReading(value) {
    if (!READING_OPTIONS.includes(value)) return;
    if (value === state.reading) {
      setStatus(`当前阅读字号已是「${READING_LABELS[value]}」。`);
      return;
    }
    commit({ reading: value }, `阅读字号已切换为「${READING_LABELS[value]}」。`);
  }

  function toggleContrast() {
    const next = state.contrast === 'high' ? 'normal' : 'high';
    commit(
      { contrast: next, contrastOverride: true },
      next === 'high' ? '已开启静态渐变背景。' : '已关闭静态渐变背景。'
    );
  }

  function resetAppearance() {
    if (isDefaultAppearance(state)) {
      setStatus('当前已经是默认外观。');
      return;
    }
    commit(
      { ...DEFAULTS, contrastOverride: false },
      '已恢复默认外观。'
    );
  }

  function onReducedMotionChange(event) {
    if (state.contrastOverride) return;
    const nextState = normalizeAppearance(
      {
        ...state,
        accent: root.dataset.accent || state.accent,
        reading: root.dataset.reading || state.reading
      },
      Boolean(event.matches)
    );
    const changed = nextState.contrast !== state.contrast
      || nextState.accent !== state.accent
      || nextState.reading !== state.reading;
    if (!changed) return;
    state = nextState;
    root.dataset.contrast = state.contrast;
    syncControls(false);
    window.dispatchEvent(
      new CustomEvent('appearancechange', {
        detail: { ...state }
      })
    );
    if (dialog instanceof HTMLDialogElement && dialog.open) {
      setStatus(event.matches
        ? '已跟随系统减弱动效，默认开启静态渐变背景。'
        : '已跟随系统动效设置。');
    }
  }

  if (reducedMedia) {
    if (typeof reducedMedia.addEventListener === 'function') {
      reducedMedia.addEventListener('change', onReducedMotionChange);
    } else if (typeof reducedMedia.addListener === 'function') {
      reducedMedia.addListener(onReducedMotionChange);
    }
  }

  function bindRadioGroup(group, selector, onSelect) {
    if (!group) return;

    group.addEventListener('click', (event) => {
      const option = event.target instanceof Element ? event.target.closest(selector) : null;
      if (!(option instanceof HTMLElement) || !group.contains(option)) return;
      onSelect(option);
    });

    group.addEventListener('keydown', (event) => {
      const navigationKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
      if (!navigationKeys.includes(event.key)) return;

      const options = Array.from(group.querySelectorAll(selector));
      if (!options.length) return;

      const currentIndex = Math.max(0, options.indexOf(document.activeElement));
      let nextIndex = currentIndex;
      if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = options.length - 1;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        nextIndex = (currentIndex - 1 + options.length) % options.length;
      } else {
        nextIndex = (currentIndex + 1) % options.length;
      }

      event.preventDefault();
      options[nextIndex].focus();
      onSelect(options[nextIndex]);
    });
  }

  bindRadioGroup(accentGroup, '[data-accent-option]', (option) => {
    selectAccent(option.dataset.accentOption);
  });
  bindRadioGroup(readingGroup, '[data-reading-option]', (option) => {
    selectReading(option.dataset.readingOption);
  });

  contrastToggle?.addEventListener('click', toggleContrast);
  resetButton?.addEventListener('click', resetAppearance);

  function openDialog(trigger) {
    if (!(dialog instanceof HTMLDialogElement) || dialog.open) return;
    lastTrigger = trigger instanceof HTMLElement
      ? trigger
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    dialog.returnValue = '';
    syncControls();
    setStatus(DEFAULT_HINT);
    root.classList.add('is-appearance-open');
    dialog.showModal();
    accentIndicatorControl.move(false);
    readingIndicatorControl.move(false);
    window.requestAnimationFrame(() => {
      const selected = accentGroup?.querySelector('[aria-checked="true"]');
      selected?.focus({ preventScroll: true });
    });
  }

  function closeDialog() {
    if (dialog instanceof HTMLDialogElement && dialog.open) dialog.close();
  }

  openTriggers.forEach((trigger) => {
    trigger.addEventListener('click', () => openDialog(trigger));
  });
  closeButton?.addEventListener('click', closeDialog);

  window.addEventListener('appearance:open', () => openDialog(null));

  if (dialog instanceof HTMLDialogElement) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeDialog();
    });
    dialog.addEventListener('close', () => {
      root.classList.remove('is-appearance-open');
      if (lastTrigger?.isConnected) lastTrigger.focus({ preventScroll: true });
      lastTrigger = null;
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    let next = normalizeAppearance({}, Boolean(reducedMedia?.matches));
    if (event.key === STORAGE_KEY && event.newValue) {
      try {
        next = normalizeAppearance(
          JSON.parse(event.newValue),
          Boolean(reducedMedia?.matches)
        );
      } catch (error) {
        next = normalizeAppearance({}, Boolean(reducedMedia?.matches));
      }
    }
    state = next;
    applyAppearance(state, true);
    syncControls(true);
  });

  syncControls();

  return {
    open: () => openDialog(null),
    close: closeDialog,
    getState: () => ({ ...state })
  };
}