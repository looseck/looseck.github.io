/* --------------------------------------------------------------------------
   Cabinet: 机选一注 (LUCKY_PICK.EXE)
   Dual-color ball (6+1) or super lotto (5+2) quick-pick. Purely for fun,
   numbers never leave the page and are not stored.
   -------------------------------------------------------------------------- */

import { createTimers, prefersReducedMotion, sample, copyText, pulseStatus, bindSegmented } from './util.js';

export const id = 'lucky-pick';

const GAMES = Object.freeze({
  ssq: {
    label: '双色球',
    rule: '红球 6 个 · 1–33　｜　蓝球 1 个 · 1–16',
    primary: { count: 6, max: 33, prefix: 'red' },
    secondary: { count: 1, max: 16, prefix: 'blue' }
  },
  dlt: {
    label: '大乐透',
    rule: '前区 5 个 · 1–35　｜　后区 2 个 · 1–12',
    primary: { count: 5, max: 35, prefix: 'red' },
    secondary: { count: 2, max: 12, prefix: 'blue' }
  }
});

const DROP_MS = 260;
const STAGGER_MS = 30;

const TEMPLATE = `
  <div class="mod-lp">
    <div class="mod-lp-bar">
      <div class="mod-lp-modes" role="group" aria-label="彩种">
        <button type="button" class="mod-lp-mode" data-pick-mode="ssq" aria-pressed="true">双色球</button>
        <button type="button" class="mod-lp-mode" data-pick-mode="dlt" aria-pressed="false">大乐透</button>
      </div>
      <span class="mod-lp-rule" data-rule></span>
    </div>

    <div class="mod-lp-board" data-board>
      <div class="mod-lp-row" data-row-primary></div>
      <div class="mod-lp-row mod-lp-row--sub" data-row-secondary></div>
    </div>

    <p class="mod-lp-result" data-result role="status" aria-live="polite">选个彩种，机选一注纯图一乐</p>

    <div class="mod-lp-actions">
      <button type="button" class="mod-lp-btn mod-lp-btn--primary" data-gen>机选一注</button>
      <button type="button" class="mod-lp-btn" data-copy disabled>复制号码</button>
    </div>

    <p class="mod-lp-disclaimer">仅供娱乐，理性购彩。号码由这台设备本地随机生成，不构成任何购彩建议，也不会保存。</p>
  </div>
`;

function pad(value) {
  return String(value).padStart(2, '0');
}

function drawNumbers(gameKey) {
  const game = GAMES[gameKey];
  const range = (max) => Array.from({ length: max }, (_, i) => i + 1);
  const primary = sample(range(game.primary.max), game.primary.count).sort((a, b) => a - b);
  const secondary = sample(range(game.secondary.max), game.secondary.count).sort((a, b) => a - b);
  return { primary, secondary };
}

function describe(gameKey, result) {
  const game = GAMES[gameKey];
  return `${game.label}：${result.primary.map(pad).join(' ')} + ${result.secondary.map(pad).join(' ')}`;
}

function buildBall(number, prefix, index) {
  const ball = document.createElement('span');
  ball.className = `mod-lp-ball mod-lp-ball--${prefix}`;
  ball.style.setProperty('--lp-i', String(index));
  ball.textContent = pad(number);
  return ball;
}

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-lp');
  const modeButtons = Array.from(host.querySelectorAll('[data-pick-mode]'));
  const ruleEl = host.querySelector('[data-rule]');
  const boardEl = host.querySelector('[data-board]');
  const primaryRow = host.querySelector('[data-row-primary]');
  const secondaryRow = host.querySelector('[data-row-secondary]');
  const resultEl = host.querySelector('[data-result]');
  const genBtn = host.querySelector('[data-gen]');
  const copyBtn = host.querySelector('[data-copy]');

  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();
  const modeIndicator = bindSegmented(host.querySelector('.mod-lp-modes'), modeButtons, { signal });

  let gameKey = 'ssq';
  let current = null;
  let busy = false;

  function renderPlaceholders() {
    const game = GAMES[gameKey];
    primaryRow.replaceChildren();
    secondaryRow.replaceChildren();
    for (let i = 0; i < game.primary.count; i += 1) {
      const ball = document.createElement('span');
      ball.className = `mod-lp-ball mod-lp-ball--${game.primary.prefix} is-empty`;
      ball.textContent = '--';
      primaryRow.append(ball);
    }
    for (let i = 0; i < game.secondary.count; i += 1) {
      const ball = document.createElement('span');
      ball.className = `mod-lp-ball mod-lp-ball--${game.secondary.prefix} is-empty`;
      ball.textContent = '--';
      secondaryRow.append(ball);
    }
  }

  function renderModes() {
    modeButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.pickMode === gameKey)));
    modeIndicator?.move(true);
    ruleEl.textContent = GAMES[gameKey].rule;
    root.dataset.game = gameKey;
  }

  function switchGame(next) {
    if (busy || next === gameKey || !GAMES[next]) return;
    gameKey = next;
    current = null;
    copyBtn.disabled = true;
    copyBtn.textContent = '复制号码';
    renderModes();
    renderPlaceholders();
    resultEl.textContent = `${GAMES[gameKey].label}准备好了，点「机选一注」`;
    resultEl.dataset.state = 'idle';
  }

  function pulseResult() {
    pulseStatus(resultEl);
  }

  function generate() {
    if (busy) return;
    timers.clearAll();
    const result = drawNumbers(gameKey);
    const game = GAMES[gameKey];
    current = result;

    primaryRow.replaceChildren();
    secondaryRow.replaceChildren();
    const total = game.primary.count + game.secondary.count;
    result.primary.forEach((num, i) => primaryRow.append(buildBall(num, game.primary.prefix, i)));
    result.secondary.forEach((num, i) => secondaryRow.append(buildBall(num, game.secondary.prefix, game.primary.count + i)));

    const text = describe(gameKey, result);
    resultEl.textContent = text;
    resultEl.dataset.state = 'done';
    pulseResult();
    copyBtn.disabled = false;
    copyBtn.textContent = '复制号码';

    if (prefersReducedMotion()) {
      boardEl.classList.remove('is-dropping');
      sound('ballDone');
      return;
    }
    sound('ballDropBatch', { count: total, stagger: STAGGER_MS / 1000 });
    busy = true;
    genBtn.disabled = true;
    boardEl.classList.remove('is-dropping');
    void boardEl.offsetWidth;
    boardEl.classList.add('is-dropping');
    timers.set(() => {
      busy = false;
      genBtn.disabled = false;
      boardEl.classList.remove('is-dropping');
    }, (total - 1) * STAGGER_MS + DROP_MS + 40);
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchGame(btn.dataset.pickMode), { signal });
  });
  genBtn.addEventListener('click', generate, { signal });
  copyBtn.addEventListener('click', async () => {
    if (!current) return;
    const ok = await copyText(describe(gameKey, current));
    if (ok) sound('copyOk');
    copyBtn.textContent = ok ? '已复制' : '复制失败';
    timers.set(() => {
      if (copyBtn.isConnected) copyBtn.textContent = '复制号码';
    }, 1600);
  }, { signal });

  renderModes();
  renderPlaceholders();

  return function cleanup() {
    timers.clearAll();
    busy = false;
    abort.abort();
  };
}