/* --------------------------------------------------------------------------
   Cabinet: 赛博骰子 (NEON_DICE.EXE)
   1–6 neon dice or a single coin; shake/flip animation lands on a local result.
   -------------------------------------------------------------------------- */

import { readJSON, writeJSON, readNumber, writeNumber } from '../../../shared/storage.js';
import { createTimers, prefersReducedMotion, randomInt, copyText, pulseStatus, bindSegmented } from './util.js';

export const id = 'neon-dice';

const MODE_KEY = 'mod-rng-neon-dice-mode-v1';
const COUNT_KEY = 'mod-rng-neon-dice-count-v1';
const SHAKE_MS = 420;
const FLIP_MS = 520;
const MIN_DICE = 1;
const MAX_DICE = 6;

const PIP_LAYOUT = Object.freeze({
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8]
});

const TEMPLATE = `
  <div class="mod-nd">
    <div class="mod-nd-bar">
      <div class="mod-nd-modes" role="group" aria-label="玩法模式">
        <button type="button" class="mod-nd-mode" data-mode="dice" aria-pressed="true">骰子</button>
        <button type="button" class="mod-nd-mode" data-mode="coin" aria-pressed="false">硬币</button>
      </div>
      <div class="mod-nd-count" data-count-wrap role="group" aria-label="骰子数量">
        <button type="button" class="mod-nd-step" data-count-minus aria-label="减少一颗骰子">−</button>
        <span class="mod-nd-count__label" data-count-label>2 颗</span>
        <button type="button" class="mod-nd-step" data-count-plus aria-label="增加一颗骰子">+</button>
      </div>
    </div>

    <div class="mod-nd-stage" data-stage>
      <div class="mod-nd-dice" data-dice-area></div>
      <div class="mod-nd-coin-wrap" data-coin-area hidden>
        <div class="mod-nd-coin" data-coin>?</div>
      </div>
    </div>

    <p class="mod-nd-result" data-result role="status" aria-live="polite">调好颗数，摇一次试试手气</p>

    <div class="mod-nd-actions">
      <button type="button" class="mod-nd-btn mod-nd-btn--primary" data-roll>摇一次</button>
      <button type="button" class="mod-nd-btn" data-copy disabled>复制结果</button>
    </div>

    <div class="mod-nd-recent" data-recent hidden>
      <p class="mod-nd-recent__title">最近几把</p>
      <div class="mod-nd-recent__list" data-recent-list></div>
    </div>
  </div>
`;

function createDie() {
  const die = document.createElement('span');
  die.className = 'mod-nd-die';
  die.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 9; i += 1) {
    const cell = document.createElement('i');
    cell.className = 'mod-nd-die__cell';
    die.append(cell);
  }
  return die;
}

function paintDie(die, value) {
  const on = new Set(PIP_LAYOUT[value] || PIP_LAYOUT[1]);
  const cells = die.children;
  for (let i = 0; i < cells.length; i += 1) {
    cells[i].classList.toggle('is-on', on.has(i));
  }
  die.dataset.value = String(value);
}

function pulseLive(el) {
  pulseStatus(el);
}

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-nd');
  const modeButtons = Array.from(host.querySelectorAll('[data-mode]'));
  const countWrap = host.querySelector('[data-count-wrap]');
  const countLabel = host.querySelector('[data-count-label]');
  const minusBtn = host.querySelector('[data-count-minus]');
  const plusBtn = host.querySelector('[data-count-plus]');
  const diceArea = host.querySelector('[data-dice-area]');
  const coinArea = host.querySelector('[data-coin-area]');
  const coinEl = host.querySelector('[data-coin]');
  const resultEl = host.querySelector('[data-result]');
  const rollBtn = host.querySelector('[data-roll]');
  const copyBtn = host.querySelector('[data-copy]');
  const recentEl = host.querySelector('[data-recent]');
  const recentList = host.querySelector('[data-recent-list]');

  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();
  const modeIndicator = bindSegmented(host.querySelector('.mod-nd-modes'), modeButtons, { signal });

  const savedMode = readJSON(MODE_KEY, null);
  let mode = savedMode === 'coin' ? 'coin' : 'dice';
  let count = Math.min(MAX_DICE, Math.max(MIN_DICE, Math.floor(readNumber(COUNT_KEY, 2)) || 2));
  let rolling = false;
  let current = null;
  let recent = [];
  let diceEls = [];

  function copyLabel() {
    return mode === 'coin' ? '复制结果' : '复制结果';
  }

  function renderDice() {
    diceArea.replaceChildren();
    diceEls = [];
    for (let i = 0; i < count; i += 1) {
      const die = createDie();
      paintDie(die, 1 + randomInt(6));
      diceEls.push(die);
      diceArea.append(die);
    }
  }

  function renderModes() {
    modeButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode)));
    modeIndicator?.move(true);
    countWrap.hidden = mode === 'coin';
    diceArea.hidden = mode === 'coin';
    coinArea.hidden = mode !== 'coin';
    root.dataset.mode = mode;
  }

  function renderCount() {
    countLabel.textContent = `${count} 颗`;
    minusBtn.disabled = count <= MIN_DICE;
    plusBtn.disabled = count >= MAX_DICE;
  }

  function renderRecent() {
    recentEl.hidden = recent.length === 0;
    recentList.replaceChildren();
    recent.forEach((entry) => {
      const chip = document.createElement('span');
      chip.className = 'mod-nd-recent__chip';
      chip.textContent = entry.label;
      recentList.append(chip);
    });
  }

  function setResult(text, state) {
    resultEl.textContent = text;
    resultEl.dataset.state = state;
    pulseLive(resultEl);
  }

  function resetDisplay() {
    current = null;
    copyBtn.disabled = true;
    copyBtn.textContent = copyLabel();
    if (mode === 'dice') {
      renderDice();
      setResult('调好颗数，摇一次试试手气', 'idle');
    } else {
      coinEl.textContent = '?';
      coinEl.dataset.side = 'none';
      coinEl.classList.remove('is-flipping');
      setResult('抛一次硬币，让命运替你选', 'idle');
    }
  }

  function switchMode(next) {
    if (rolling || next === mode || (next !== 'dice' && next !== 'coin')) return;
    mode = next;
    writeJSON(MODE_KEY, mode);
    renderModes();
    resetDisplay();
  }

  function changeCount(delta) {
    if (rolling) return;
    const next = Math.min(MAX_DICE, Math.max(MIN_DICE, count + delta));
    if (next === count) return;
    count = next;
    writeNumber(COUNT_KEY, count);
    renderCount();
    resetDisplay();
  }

  function pushRecent(label) {
    recent = [{ label }, ...recent].slice(0, 5);
    renderRecent();
  }

  function finishDice(values) {
    rolling = false;
    root.classList.remove('is-rolling');
    rollBtn.disabled = false;
    diceEls.forEach((die, index) => {
      die.classList.remove('is-shaking');
      paintDie(die, values[index]);
      if (!prefersReducedMotion()) {
        die.classList.remove('is-landed');
        void die.offsetWidth;
        die.classList.add('is-landed');
      }
    });
    const sum = values.reduce((total, value) => total + value, 0);
    current = { text: `摇出：${values.join(' + ')}${values.length > 1 ? ` = ${sum}` : ''}`, short: values.join('·'), sum };
    setResult(current.text, 'done');
    copyBtn.disabled = false;
    sound('diceLand');
    pushRecent(`${values.join('·')}${values.length > 1 ? `（${sum}）` : ''}`);
  }

  function finishCoin(side) {
    rolling = false;
    root.classList.remove('is-rolling');
    rollBtn.disabled = false;
    coinEl.classList.remove('is-flipping');
    coinEl.textContent = side === 'heads' ? '正' : '反';
    coinEl.dataset.side = side;
    if (!prefersReducedMotion()) {
      coinEl.classList.remove('is-landed');
      void coinEl.offsetWidth;
      coinEl.classList.add('is-landed');
    }
    const label = side === 'heads' ? '正面' : '反面';
    current = { text: `硬币落下：${label}`, short: label };
    setResult(current.text, 'done');
    copyBtn.disabled = false;
    sound('coinLand', { side });
    pushRecent(label);
  }

  function roll() {
    if (rolling) return;
    timers.clearAll();
    rolling = true;
    root.classList.add('is-rolling');
    rollBtn.disabled = true;
    copyBtn.disabled = true;

    if (mode === 'dice') {
      const values = Array.from({ length: count }, () => 1 + randomInt(6));
      if (prefersReducedMotion()) {
        finishDice(values);
        return;
      }
      sound('diceShake');
      setResult('骰子摇起来了……', 'rolling');
      diceEls.forEach((die) => die.classList.add('is-shaking'));
      const tick = () => {
        if (!rolling) return;
        diceEls.forEach((die) => paintDie(die, 1 + randomInt(6)));
        timers.set(tick, 70);
      };
      tick();
      timers.set(() => {
        if (rolling) finishDice(values);
      }, SHAKE_MS);
      return;
    }

    const side = randomInt(2) === 0 ? 'heads' : 'tails';
    if (prefersReducedMotion()) {
      finishCoin(side);
      return;
    }
    sound('coinFlip');
    setResult('硬币在空中翻……', 'rolling');
    coinEl.textContent = '?';
    coinEl.dataset.side = 'none';
    coinEl.classList.remove('is-landed');
    void coinEl.offsetWidth;
    coinEl.classList.add('is-flipping');
    timers.set(() => {
      if (rolling) finishCoin(side);
    }, FLIP_MS);
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode), { signal });
  });
  minusBtn.addEventListener('click', () => changeCount(-1), { signal });
  plusBtn.addEventListener('click', () => changeCount(1), { signal });
  rollBtn.addEventListener('click', roll, { signal });
  copyBtn.addEventListener('click', async () => {
    if (!current) return;
    const ok = await copyText(current.text);
    if (ok) sound('copyOk');
    copyBtn.textContent = ok ? '已复制' : '复制失败';
    timers.set(() => {
      if (copyBtn.isConnected) copyBtn.textContent = copyLabel();
    }, 1600);
  }, { signal });

  renderModes();
  renderCount();
  resetDisplay();
  renderRecent();

  return function cleanup() {
    timers.clearAll();
    rolling = false;
    abort.abort();
  };
}