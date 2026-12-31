/* ==========================================================================
   Shared loading progress HUD
   --------------------------------------------------------------------------
   Reusable terminal-style loading panel for lazy-loaded games, tools,
   gallery and collection sub-tools. Progress is driven by real milestones:
     style/script fetch -> 40% (one) / 72% (both) -> mount phase 86% -> 100%.
   Between milestones the bar creeps with a low-frequency timer and never
   reaches 100% before the caller reports a successful mount.

   API:
     const progress = createLoadProgress(host, {
       variant: 'detail' | 'gallery' | 'compact',
       code: 'GAME_MODULE',
       title: '糖豆玩具枪'
     });
     progress.mark('style');   // stylesheet ready
     progress.mark('script');  // dynamic import resolved
     progress.phase('mount');  // metadata valid, mounting
     progress.complete();      // mount succeeded (100%)
     progress.fail();          // mount failed
     progress.dispose();       // route change / close: clear timers + DOM

   The controller is idempotent and removes every timer on finish/fail/dispose.
   `yieldForMount()` lets the browser paint the mounting stage before a heavy
   synchronous module.mount() takes over the main thread.
   ========================================================================== */

import { escapeHTML } from './dom.js';

export const LOAD_PROGRESS = Object.freeze({
  start: 8,
  oneReady: 40,
  resourcesReady: 72,
  mounting: 86,
  complete: 100,
  tickMs: 180,
  slowAfterMs: 6000
});

const STAGE_LABELS = Object.freeze({
  style: ['SHEET', '样式'],
  script: ['SCRIPT', '模块'],
  mount: ['MOUNT', '装配']
});

const CAPS = Object.freeze({
  init: 32,
  oneReady: 66,
  resourcesReady: 84,
  mounting: 94
});

function formatPercent(value) {
  return `${String(Math.round(value)).padStart(2, '0')}%`;
}

function setStageState(root, stage, state) {
  const stageEl = root.querySelector(`[data-los-stage="${stage}"]`);
  if (!stageEl) return;
  stageEl.dataset.state = state;
  const stateEl = stageEl.querySelector('[data-los-stage-state]');
  if (stateEl) {
    stateEl.textContent = state === 'ok' ? 'OK' : state === 'run' ? 'RUN' : 'WAIT';
  }
}

export function createLoadProgress(host, options = {}) {
  if (!(host instanceof Element)) {
    throw new Error('[LOOSECK] createLoadProgress requires a host Element.');
  }

  const variant = ['detail', 'gallery', 'compact'].includes(options.variant)
    ? options.variant
    : 'detail';
  const title = String(options.title || '模块');
  const code = String(options.code || 'MODULE_LOAD');
  const slowAfter = Number.isFinite(options.slowAfter)
    ? Math.max(200, options.slowAfter)
    : LOAD_PROGRESS.slowAfterMs;

  let disposed = false;
  let state = 'loading';
  let phase = 'init';
  let percent = LOAD_PROGRESS.start;
  let slow = false;
  let tickTimer = 0;
  let slowTimer = 0;
  const ready = { style: false, script: false };

  const root = document.createElement('div');
  root.className = `los-load-progress los-load-progress--${variant}`;
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', `${title} 加载进度`);
  root.dataset.state = state;
  root.dataset.phase = phase;
  root.dataset.percent = String(percent);
  root.dataset.slow = 'false';
  root.innerHTML = `
    <div class="los-load-progress__head">
      <span class="los-load-progress__code"><i class="los-load-progress__dot" aria-hidden="true"></i>LOADER // ${escapeHTML(code)}</span>
      <span class="los-load-progress__percent" data-los-percent aria-hidden="true">${formatPercent(percent)}</span>
    </div>
    <div class="los-load-progress__title-row">
      <span class="los-load-progress__kicker">正在接入</span>
      <strong class="los-load-progress__title">${escapeHTML(title)}</strong>
    </div>
    <div class="los-load-progress__stages" aria-hidden="true">
      ${Object.entries(STAGE_LABELS).map(([key, [label]]) => `
        <span class="los-load-progress__stage" data-los-stage="${key}" data-state="wait">
          <span>${label}</span> <b data-los-stage-state>WAIT</b>
        </span>
      `).join('')}
    </div>
    <div
      class="los-load-progress__track"
      role="progressbar"
      aria-label="${escapeHTML(title)} 加载进度"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow="${percent}"
      aria-valuetext="正在连接模块资源 ${percent}%"
      data-los-track
    >
      <span class="los-load-progress__fill" data-los-fill></span>
      <span class="los-load-progress__scan" aria-hidden="true"></span>
    </div>
    <p class="los-load-progress__status" data-los-status role="status" aria-live="polite">正在连接模块资源…</p>
  `;

  const percentEl = root.querySelector('[data-los-percent]');
  const fillEl = root.querySelector('[data-los-fill]');
  const trackEl = root.querySelector('[data-los-track]');
  const statusEl = root.querySelector('[data-los-status]');

  function statusText() {
    if (state === 'done') return '加载完成';
    if (state === 'error') return '模块加载失败';
    if (phase === 'mount') return '资源已就绪，正在装配场景…';
    let base = '正在连接模块资源…';
    if (ready.style && ready.script) base = '资源已就绪，正在准备装配…';
    else if (ready.style) base = '样式已就绪，等待模块脚本…';
    else if (ready.script) base = '模块脚本已就绪，等待样式…';
    if (slow) return `${base.replace(/…$/, '')} · 网络较慢，仍在加载`;
    return base;
  }

  function render() {
    const rounded = Math.round(percent);
    root.dataset.state = state;
    root.dataset.phase = phase;
    root.dataset.percent = String(rounded);
    root.dataset.slow = String(slow);
    root.style.setProperty('--los-ratio', String(percent / 100));
    if (percentEl) percentEl.textContent = formatPercent(rounded);
    if (fillEl) fillEl.style.transform = `scaleX(${percent / 100})`;
    if (trackEl) {
      trackEl.setAttribute('aria-valuenow', String(rounded));
      trackEl.setAttribute('aria-valuetext', `${statusText()} ${rounded}%`);
    }
    if (statusEl) statusEl.textContent = statusText();
  }

  function capForCurrentState() {
    if (phase === 'mount') return CAPS.mounting;
    const count = Number(ready.style) + Number(ready.script);
    if (count === 2) return CAPS.resourcesReady;
    if (count === 1) return CAPS.oneReady;
    return CAPS.init;
  }

  function setPercent(next) {
    if (disposed) return;
    const clamped = Math.max(0, Math.min(100, next));
    if (clamped <= percent) return;
    percent = clamped;
    render();
  }

  function stopTimers() {
    if (tickTimer) {
      window.clearInterval(tickTimer);
      tickTimer = 0;
    }
    if (slowTimer) {
      window.clearTimeout(slowTimer);
      slowTimer = 0;
    }
  }

  function tick() {
    if (disposed || state !== 'loading') return;
    const cap = capForCurrentState();
    if (percent >= cap) return;
    // Ease toward the current ceiling: lively at first, then slower so a
    // stalled network never parks at an unconvincing fixed percentage.
    const step = Math.max(0.28, (cap - percent) * 0.065);
    const next = Math.min(cap, percent + step);
    const rounded = Math.round(next);
    if (rounded === Math.round(percent)) {
      percent = next;
      root.style.setProperty('--los-ratio', String(percent / 100));
      if (fillEl) fillEl.style.transform = `scaleX(${percent / 100})`;
      return;
    }
    percent = next;
    render();
  }

  function startTimers() {
    stopTimers();
    if (disposed || state !== 'loading') return;
    tickTimer = window.setInterval(tick, LOAD_PROGRESS.tickMs);
    slowTimer = window.setTimeout(() => {
      slowTimer = 0;
      if (disposed || state !== 'loading') return;
      slow = true;
      render();
    }, slowAfter);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopTimers();
    root.remove();
    host.removeAttribute('aria-busy');
  }

  const controller = {
    root,
    mark(name) {
      if (disposed || state !== 'loading') return;
      if (name !== 'style' && name !== 'script') return;
      if (ready[name]) return;
      ready[name] = true;
      setStageState(root, name, 'ok');
      const count = Number(ready.style) + Number(ready.script);
      setPercent(count === 2 ? LOAD_PROGRESS.resourcesReady : LOAD_PROGRESS.oneReady);
      if (count === 2) {
        setStageState(root, 'mount', 'run');
      }
      render();
    },
    phase(name) {
      if (disposed || state !== 'loading') return;
      if (name !== 'mount') return;
      phase = 'mount';
      slow = false;
      setStageState(root, 'mount', 'run');
      setPercent(LOAD_PROGRESS.mounting);
      render();
    },
    complete() {
      if (disposed || state !== 'loading') return;
      state = 'done';
      phase = 'done';
      slow = false;
      stopTimers();
      setStageState(root, 'mount', 'ok');
      setPercent(LOAD_PROGRESS.complete);
      host.removeAttribute('aria-busy');
      render();
    },
    fail() {
      if (disposed || state !== 'loading') return;
      state = 'error';
      slow = false;
      stopTimers();
      host.removeAttribute('aria-busy');
      render();
    },
    dispose,
    get percent() { return Math.round(percent); },
    get state() { return state; },
    get stage() { return phase; }
  };

  host.replaceChildren(root);
  host.setAttribute('aria-busy', 'true');
  setStageState(root, 'style', 'run');
  setStageState(root, 'script', 'run');
  setStageState(root, 'mount', 'wait');
  render();
  startTimers();

  return controller;
}

export function yieldForMount() {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}
