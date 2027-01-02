/* ==========================================================================
   Module: freecell (空当接龙 · Windows 95 经典窗口风)
   --------------------------------------------------------------------------
   Classic FreeCell with a mutant "overclock" rule. All 52 cards are face up
   in 8 tableau columns, with 4 single-card free cells and 4 foundations.
   Only the DOM is rendered here; move rules live in small pure helpers so the
   same code can be regression-tested without a browser.

   Interaction: tap/click a card or a legal sequence, legal destinations glow,
   then tap a destination. Undo uses full state snapshots. Safe auto-
   collect only sends cards that can no longer be needed in the tableau.
   ========================================================================== */

import { initModeIndicator } from '../../shared/mode-indicator.js';
import { MOTION } from '../../shared/motion.js';
import { prefersReducedMotion } from '../../shared/dom.js';
import { readJSON, writeJSON } from '../../shared/storage.js';

export const id = 'freecell';
export const title = '空当接龙';
export const status = 'available';

/* Suit order matches the four foundation slots: ♠ ♥ ♣ ♦. */
const SUITS = Object.freeze([
  { key: 'spade', symbol: '♠', red: false },
  { key: 'heart', symbol: '♥', red: true },
  { key: 'club', symbol: '♣', red: false },
  { key: 'diamond', symbol: '♦', red: true }
]);
const RANK_LABELS = Object.freeze(['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
const COLUMN_COUNT = 8;
const FREE_COUNT = 4;
const FOUNDATION_COUNT = 4;
const STORAGE_KEYS = Object.freeze({
  mode: 'mod-freecell-mode-v1',
  best: 'mod-freecell-best',
  bestMutant: 'mod-freecell-best-mutant',
  daily: 'mod-freecell-daily-v1'
});
const OVERCLOCK_STEP = 8;
const OVERCLOCK_MAX = 3;

/* --------------------------------------------------------------------------
   Pure rule helpers (also exported for Node regression tests)
   -------------------------------------------------------------------------- */

export function isRedSuit(suit) {
  return Boolean(SUITS[suit] && SUITS[suit].red);
}

export function cardLabel(card) {
  if (!card) return '';
  return `${RANK_LABELS[card.rank] || card.rank}${SUITS[card.suit]?.symbol || ''}`;
}

export function createCard(suit, rank) {
  return { id: `fc-${suit}-${rank}`, suit, rank };
}

/* Deterministic PRNG: the same seed always deals the same deck. */
function mulberry32(seed) {
  let value = (Number(seed) >>> 0) || 1;
  return function next() {
    value = (value + 0x6D2B79F5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(value) {
  const text = String(value);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

export function createDeck(seed) {
  const deck = [];
  for (let suit = 0; suit < SUITS.length; suit += 1) {
    for (let rank = 1; rank <= 13; rank += 1) {
      deck.push(createCard(suit, rank));
    }
  }
  const random = mulberry32(seed);
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/* Moving `card` onto `target` in a tableau column: one rank lower and
   opposite color. */
export function canPlaceOnTableau(card, target) {
  if (!card || !target) return false;
  return card.rank === target.rank - 1 && isRedSuit(card.suit) !== isRedSuit(target.suit);
}

/* Index of the first card in a legal alternating descending run ending at
   the bottom of a column. Everything before it is not selectable as a run. */
export function selectableStart(cards) {
  if (!cards.length) return 0;
  let index = cards.length - 1;
  while (index > 0 && canPlaceOnTableau(cards[index], cards[index - 1])) {
    index -= 1;
  }
  return index;
}

/* A supermove can carry (free cells + 1) * 2^(usable empty columns). The
   destination empty column is excluded because it is where the run lands,
   not a temporary buffer. */
export function movableCapacity(emptyFreeCells, emptyColumns) {
  return (emptyFreeCells + 1) * (2 ** Math.max(0, emptyColumns));
}

/* Tableau move legality for a legal run. Mutant overclock only relaxes the
   capacity gate; rank/color order stays unchanged. */
export function evaluateTableauMove({
  cards,
  targetTop = null,
  emptyFreeCells = 0,
  emptyColumnsExcludingDestination = 0,
  mode = 'classic',
  charge = 0,
  overclockArmed = false
} = {}) {
  if (!Array.isArray(cards) || !cards.length) return { ok: false, reason: 'empty' };
  if (targetTop && !canPlaceOnTableau(cards[0], targetTop)) return { ok: false, reason: 'order' };
  const capacity = movableCapacity(emptyFreeCells, emptyColumnsExcludingDestination);
  if (cards.length > capacity) {
    if (mode === 'mutant' && overclockArmed && charge > 0) {
      return { ok: true, overclock: true, capacity };
    }
    return { ok: false, reason: 'capacity', capacity, needed: cards.length };
  }
  return { ok: true, overclock: false, capacity };
}

/* Only send a card home when no opposite-color lower card could still need
   it as a tableau target. Aces and 2s are always safe. */
export function canAutoCollect(card, foundations) {
  if (!card || !Array.isArray(foundations)) return false;
  if (foundations[card.suit] !== card.rank - 1) return false;
  if (card.rank <= 2) return true;
  const red = card.suit === 1 || card.suit === 3;
  const opposite = red ? [0, 2] : [1, 3];
  return opposite.every((suit) => foundations[suit] >= card.rank - 1);
}

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildTemplate() {
  const freeSlots = Array.from({ length: FREE_COUNT }, (_, index) => `
    <div class="mod-freecell-slot" data-free-slot="${index}" role="button" tabindex="0" aria-label="临时空槽 ${index + 1}">
      <span class="mod-freecell-slot-mark" aria-hidden="true">空</span>
    </div>`).join('');
  const foundationSlots = Array.from({ length: FOUNDATION_COUNT }, (_, suit) => `
    <div class="mod-freecell-slot mod-freecell-slot--foundation" data-foundation-suit="${suit}" role="button" tabindex="0" aria-label="${SUITS[suit].symbol} 回收位">
      <span class="mod-freecell-slot-mark" aria-hidden="true">${SUITS[suit].symbol}</span>
    </div>`).join('');
  const chargePips = Array.from({ length: OVERCLOCK_MAX }, () => '<i aria-hidden="true"></i>').join('');
  const glyph = (path, extra = '') => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1" shape-rendering="crispEdges" aria-hidden="true">${path}${extra}</svg>`;

  return `
    <div class="mod-freecell-layout">
      <section class="mod-freecell-board" aria-label="空当接龙牌桌">
        <div class="mod-freecell-titlebar">
          <span class="mod-freecell-titlebar-icon" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true">
              <rect x="0.5" y="0.5" width="15" height="15" fill="#c0c0c0" stroke="#000"></rect>
              <rect x="2" y="3" width="7" height="9" fill="#fff" stroke="#000"></rect>
              <rect x="5" y="4.5" width="8" height="9.5" fill="#fff" stroke="#000"></rect>
              <path d="M6.7 7.9h1.8M6.7 9.5h1.3" stroke="#c00000"></path>
              <path d="M9.4 8.6 10.6 10l-1.2 1.4-1.2-1.4Z" fill="#c00000" stroke="#c00000"></path>
            </svg>
          </span>
          <span class="mod-freecell-titlebar-text">空当接龙</span>
          <span class="mod-freecell-titlebar-buttons" aria-hidden="true">
            <span class="mod-freecell-titlebar-btn">${glyph('<path d="M3.5 12.5h9" stroke-width="1.4"></path>')}</span>
            <span class="mod-freecell-titlebar-btn">${glyph('<rect x="3.5" y="3.5" width="9" height="9"></rect><path d="M3.5 5.5h9"></path>')}</span>
            <span class="mod-freecell-titlebar-btn">${glyph('<path d="M4 4l8 8M12 4l-8 8" stroke-width="1.4"></path>')}</span>
          </span>
        </div>

        <header class="mod-freecell-board-head">
          <div class="mod-freecell-status-strip">
            <span class="mod-freecell-deal-chip" data-deal-chip>#000000</span>
            <span class="mod-freecell-status" data-status><i aria-hidden="true"></i><span data-status-text>进行中</span></span>
          </div>
          <div class="mod-freecell-scores" role="group" aria-label="牌局数据">
            <div class="mod-freecell-score"><span>步数</span><strong data-moves>0</strong></div>
            <div class="mod-freecell-score"><span>归位</span><strong data-home>0/52</strong></div>
            <div class="mod-freecell-score"><span>超频</span><strong data-charge>—</strong></div>
            <div class="mod-freecell-score"><span>最佳</span><strong data-best data-best-moves>—</strong></div>
          </div>
        </header>

        <div class="mod-freecell-modebar" data-modebar>
          <div class="mod-freecell-mode-left">
            <div class="mod-freecell-mode-switch" data-mode-switch>
              <span class="mod-freecell-mode-indicator" data-mode-indicator aria-hidden="true"></span>
              <button class="mod-freecell-mode-button" type="button" data-mode-button="classic" aria-pressed="true">经典</button>
              <button class="mod-freecell-mode-button" type="button" data-mode-button="mutant" aria-pressed="false">异变</button>
            </div>
            <button class="mod-freecell-mode-daily" type="button" data-action="daily" data-daily-pill aria-label="今日牌局" aria-current="false">
              <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.4" y="4.8" width="13.2" height="11.6" rx="2.2"></rect><path d="M3.4 8.4h13.2M7 3.4v2.8M13 3.4v2.8"></path></svg>
              <span>今日牌局</span>
            </button>
          </div>
          <div class="mod-freecell-charge" data-charge-meter aria-label="超频能量">
            <span class="mod-freecell-charge-pips" data-charge-pips>${chargePips}</span>
            <span class="mod-freecell-charge-label" data-charge-label>超频能量 0/3</span>
          </div>
        </div>

        <p class="mod-freecell-hint" data-hint aria-live="polite">点选一张牌，再点高亮位置放置</p>

        <div class="mod-freecell-stage" data-stage>
          <div class="mod-freecell-top">
            <div class="mod-freecell-slot-group">
              <div class="mod-freecell-slot-label"><b>临时空槽</b><span>×4</span></div>
              <div class="mod-freecell-slots" role="group" aria-label="临时空槽">${freeSlots}</div>
            </div>
            <div class="mod-freecell-slot-group mod-freecell-slot-group--foundation">
              <div class="mod-freecell-slot-label"><b>回收位</b><span>×4</span></div>
              <div class="mod-freecell-foundations" role="group" aria-label="回收位">${foundationSlots}</div>
            </div>
          </div>
          <div class="mod-freecell-tableau" data-tableau></div>
          <div class="mod-freecell-win" data-win hidden>
            <div class="mod-freecell-win-card">
              <p class="mod-freecell-win-kicker">DEAL_CLEARED</p>
              <h4 class="mod-freecell-win-title">恭喜！你赢了</h4>
              <p class="mod-freecell-win-copy">全部 52 张牌已归位，共用 <strong data-win-moves>0</strong> 步。</p>
              <div class="mod-freecell-win-actions">
                <button class="mod-freecell-button mod-freecell-button--primary" type="button" data-action="new">再来一局</button>
                <button class="mod-freecell-button" type="button" data-action="restart">重开本牌</button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <aside class="mod-freecell-aside">
        <section class="mod-freecell-panel mod-freecell-panel--control">
          <header class="mod-freecell-panel-head">
            <h4>控制面板</h4>
            <span>操作台</span>
          </header>
          <div class="mod-freecell-actions">
            <button class="mod-freecell-button mod-freecell-button--restart" type="button" data-action="restart">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 9.6a5.9 5.9 0 1 1 1.7 4.3M4.2 5.6v4h4"></path></svg>
              <span>重开本牌</span>
            </button>
            <button class="mod-freecell-button" type="button" data-action="new">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11"></path></svg>
              <span>新牌局</span>
            </button>
            <button class="mod-freecell-button" type="button" data-action="undo">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 5.5 3.5 9.5l4 4M4 9.5h7.2a4.3 4.3 0 0 1 0 8.6H8"></path></svg>
              <span>撤销一步</span>
            </button>
            <button class="mod-freecell-button" type="button" data-action="auto">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6.5h7.2M4 10h4.6M4 13.5h6.2M12.8 6.8 16 10l-3.2 3.2M16 10h-4.5"></path></svg>
              <span>自动收牌</span>
            </button>
            <button class="mod-freecell-button mod-freecell-button--overclock" type="button" data-action="overclock" aria-pressed="false">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.2 2.8 5.4 11h4.1l-.7 6.2L14.6 9h-4.1l.7-6.2Z"></path></svg>
              <span class="mod-freecell-overclock-copy"><strong>超频搬运</strong><small data-overclock-note>能量 0/3</small></span>
            </button>
          </div>
          <p class="mod-freecell-copy" data-copy>点选一张牌，再点高亮目标；卡住时可撤销或重开本牌。</p>
        </section>

        <section class="mod-freecell-panel mod-freecell-panel--daily">
          <header class="mod-freecell-panel-head">
            <h4>今日牌局</h4>
            <span>每日同牌</span>
          </header>
          <p class="mod-freecell-daily-code">#<span data-daily-date>2026-12-28</span></p>
          <p class="mod-freecell-daily-meta" data-daily-best>今日最佳 —</p>
          <button class="mod-freecell-button mod-freecell-button--daily" type="button" data-action="daily">
            <span>载入今日牌局</span>
            <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 10h10M11 6l4 4-4 4"></path></svg>
          </button>
        </section>

        <section class="mod-freecell-panel mod-freecell-panel--rules">
          <header class="mod-freecell-panel-head">
            <h4>规则</h4>
            <span>速览</span>
          </header>
          <ul class="mod-freecell-rules-list">
            <li><b>8 列全明牌</b><span>红黑交替、点数递减叠放</span></li>
            <li><b>4 个临时空槽</b><span>每格最多暂存 1 张牌</span></li>
            <li><b>4 个回收位</b><span>同花色从 A 收到 K 即通关</span></li>
            <li><b>异变 · 超频搬运</b><span>8 次有效移牌充 1 格，最多 3 格；消耗 1 格可无视容量搬运整段合法序列</span></li>
          </ul>
        </section>
      </aside>
    </div>

    <dialog class="mod-freecell-dialog" data-confirm-dialog aria-labelledby="mod-freecell-dialog-title">
      <form method="dialog" class="mod-freecell-dialog-card">
        <div class="mod-freecell-dialog-titlebar">
          <span class="mod-freecell-dialog-titlebar-text">空当接龙</span>
          <span class="mod-freecell-dialog-titlebar-close" aria-hidden="true">×</span>
        </div>
        <div class="mod-freecell-dialog-body">
          <span class="mod-freecell-dialog-icon" aria-hidden="true">!</span>
          <div class="mod-freecell-dialog-text">
            <p class="mod-freecell-dialog-kicker" data-dialog-kicker>MODE_SWITCH // CONFIRM</p>
            <h4 class="mod-freecell-dialog-title" id="mod-freecell-dialog-title" data-dialog-title>切换模式会重开本副牌</h4>
            <p class="mod-freecell-dialog-copy" data-dialog-copy>当前进度与撤销记录会清空，本副牌会按新模式重新发牌。</p>
          </div>
        </div>
        <div class="mod-freecell-dialog-actions">
          <button class="mod-freecell-button" type="submit" value="cancel" data-dialog-cancel>继续本局</button>
          <button class="mod-freecell-button mod-freecell-button--primary" type="submit" value="confirm" data-dialog-confirm>重开并切换</button>
        </div>
      </form>
    </dialog>`;
}

/* --------------------------------------------------------------------------
   Mount
   -------------------------------------------------------------------------- */

export function mount(container) {
  const root = document.createElement('div');
  root.className = 'mod-freecell-root';
  root.innerHTML = buildTemplate();
  container.replaceChildren(root);

  const controller = new AbortController();
  const { signal } = controller;
  const timers = new Set();
  const query = (selector) => root.querySelector(selector);

  const elements = {
    board: query('.mod-freecell-board'),
    stage: query('[data-stage]'),
    tableau: query('[data-tableau]'),
    slots: Array.from(root.querySelectorAll('[data-free-slot]')),
    foundations: Array.from(root.querySelectorAll('[data-foundation-suit]')),
    modeBar: query('[data-modebar]'),
    modeSwitch: query('[data-mode-switch]'),
    modeIndicator: query('[data-mode-indicator]'),
    modeButtons: Array.from(root.querySelectorAll('[data-mode-button]')),
    hint: query('[data-hint]'),
    copy: query('[data-copy]'),
    dealChip: query('[data-deal-chip]'),
    status: query('[data-status]'),
    statusText: query('[data-status-text]'),
    moves: query('[data-moves]'),
    home: query('[data-home]'),
    charge: query('[data-charge]'),
    best: query('[data-best]'),
    chargeMeter: query('[data-charge-meter]'),
    chargePips: Array.from(root.querySelectorAll('[data-charge-pips] i')),
    chargeLabel: query('[data-charge-label]'),
    overclock: query('[data-action="overclock"]'),
    overclockNote: query('[data-overclock-note]'),
    undo: query('[data-action="undo"]'),
    auto: query('[data-action="auto"]'),
    dailyPill: query('[data-daily-pill]'),
    win: query('[data-win]'),
    winMoves: query('[data-win-moves]'),
    dailyDate: query('[data-daily-date]'),
    dailyBest: query('[data-daily-best]'),
    dialog: query('[data-confirm-dialog]'),
    dialogKicker: query('[data-dialog-kicker]'),
    dialogTitle: query('[data-dialog-title]'),
    dialogCopy: query('[data-dialog-copy]'),
    dialogCancel: query('[data-dialog-cancel]'),
    dialogConfirm: query('[data-dialog-confirm]')
  };

  const storedMode = readJSON(STORAGE_KEYS.mode, 'classic') === 'mutant' ? 'mutant' : 'classic';
  const todayKey = localDateKey();

  const state = {
    mode: storedMode,
    columns: Array.from({ length: COLUMN_COUNT }, () => []),
    free: Array.from({ length: FREE_COUNT }, () => null),
    foundations: Array.from({ length: FOUNDATION_COUNT }, () => 0),
    selected: null,
    overclockArmed: false,
    moves: 0,
    charge: 0,
    chargeProgress: 0,
    status: 'active',
    deal: { seed: 1, type: 'random', label: '#000000' },
    history: []
  };

  let pendingConfirm = null;
  let disposed = false;

  const reducedMotion = () => prefersReducedMotion();

  function setTimer(callback, delay) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (!disposed) callback();
    }, delay);
    timers.add(timer);
    return timer;
  }

  /* ---------------------------- persistence ---------------------------- */

  function getBest(modeKey = state.mode) {
    const key = modeKey === 'mutant' ? STORAGE_KEYS.bestMutant : STORAGE_KEYS.best;
    const value = Number(readJSON(key, 0));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  }

  function readDaily() {
    const value = readJSON(STORAGE_KEYS.daily, {});
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }

  function getDailyBest(dateKey, modeKey = state.mode) {
    const entry = readDaily()[dateKey];
    const value = Number(entry && entry[modeKey]);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  }

  function recordWin() {
    const best = getBest();
    if (!best || state.moves < best) {
      writeJSON(state.mode === 'mutant' ? STORAGE_KEYS.bestMutant : STORAGE_KEYS.best, state.moves);
    }
    if (state.deal.type === 'daily') {
      const dateKey = state.deal.label.replace(/^#/, '');
      const records = readDaily();
      const entry = records[dateKey] && typeof records[dateKey] === 'object' ? records[dateKey] : {};
      const previous = Number(entry[state.mode]) || 0;
      if (!previous || state.moves < previous) {
        entry[state.mode] = state.moves;
        records[dateKey] = entry;
        const trimmedKeys = Object.keys(records).sort().slice(-21);
        const trimmed = {};
        for (const key of trimmedKeys) trimmed[key] = records[key];
        writeJSON(STORAGE_KEYS.daily, trimmed);
      }
    }
  }

  /* ------------------------------ state utils ------------------------------ */

  const snapshot = () => ({
    columns: state.columns.map((column) => column.map((card) => ({ ...card }))),
    free: state.free.map((card) => (card ? { ...card } : null)),
    foundations: [...state.foundations],
    moves: state.moves,
    charge: state.charge,
    chargeProgress: state.chargeProgress,
    status: state.status,
    deal: { ...state.deal }
  });

  function restore(saved) {
    state.columns = saved.columns.map((column) => column.map((card) => ({ ...card })));
    state.free = saved.free.map((card) => (card ? { ...card } : null));
    state.foundations = [...saved.foundations];
    state.moves = saved.moves;
    state.charge = saved.charge;
    state.chargeProgress = saved.chargeProgress;
    state.status = saved.status;
    state.deal = { ...saved.deal };
    state.selected = null;
    state.overclockArmed = false;
  }

  function selectedCards() {
    const selected = state.selected;
    if (!selected) return [];
    if (selected.zone === 'column') {
      return state.columns[selected.col].slice(selected.index);
    }
    if (selected.zone === 'free') {
      const card = state.free[selected.index];
      return card ? [card] : [];
    }
    if (selected.zone === 'foundation') {
      const rank = state.foundations[selected.suit];
      return rank > 0 ? [createCard(selected.suit, rank)] : [];
    }
    return [];
  }

  function totalHome() {
    return state.foundations.reduce((sum, count) => sum + count, 0);
  }

  function advanceCharge() {
    if (state.mode !== 'mutant') return;
    if (state.charge >= OVERCLOCK_MAX) {
      state.chargeProgress = 0;
      return;
    }
    state.chargeProgress += 1;
    if (state.chargeProgress >= OVERCLOCK_STEP) {
      state.chargeProgress = 0;
      state.charge = Math.min(OVERCLOCK_MAX, state.charge + 1);
    }
  }

  function evaluateMove(selected, dest) {
    const cards = selectedCards();
    if (!cards.length) return { ok: false, reason: 'empty' };

    if (dest.zone === 'column') {
      if (selected.zone === 'column' && selected.col === dest.col) return { ok: false, reason: 'same' };
      const column = state.columns[dest.col];
      const top = column[column.length - 1] || null;
      const freeEmpty = state.free.filter((card) => !card).length;
      const emptyColumns = state.columns.filter((entry, index) => index !== dest.col && entry.length === 0).length;
      return evaluateTableauMove({
        cards,
        targetTop: top,
        emptyFreeCells: freeEmpty,
        emptyColumnsExcludingDestination: emptyColumns,
        mode: state.mode,
        charge: state.charge,
        overclockArmed: state.overclockArmed
      });
    }

    if (dest.zone === 'free') {
      if (cards.length !== 1) return { ok: false, reason: 'single' };
      if (selected.zone === 'free' && selected.index === dest.index) return { ok: false, reason: 'same' };
      if (state.free[dest.index]) return { ok: false, reason: 'occupied' };
      return { ok: true, overclock: false };
    }

    if (dest.zone === 'foundation') {
      if (cards.length !== 1) return { ok: false, reason: 'single' };
      const card = cards[0];
      if (selected.zone === 'foundation' && selected.suit === dest.suit) return { ok: false, reason: 'same' };
      if (state.foundations[card.suit] !== card.rank - 1) return { ok: false, reason: 'foundation' };
      return { ok: true, overclock: false };
    }

    return { ok: false, reason: 'same' };
  }

  function reasonText(result, dest) {
    if (!result || result.ok) return '';
    switch (result.reason) {
      case 'order':
        return '不能放在这张牌上：需要红黑交替且点数递减';
      case 'capacity':
        return `序列过长：当前最多搬 ${result.capacity} 张${state.mode === 'mutant' && state.charge > 0 ? '，可先点「超频搬运」' : ''}`;
      case 'single':
        return '这里只能放单张牌';
      case 'occupied':
        return '这个临时空槽已经占用了';
      case 'foundation':
        return '回收位需要同花色按 A→K 依次放牌';
      case 'same':
        return '已经选中这里了';
      default:
        return dest?.zone === 'column' ? '这张牌不能放到这一列' : '这里不能放牌';
    }
  }

  /* ------------------------------ rendering ------------------------------ */

  function captureRects() {
    const map = new Map();
    root.querySelectorAll('.mod-freecell-card').forEach((el) => {
      const cardId = el.dataset.cardId;
      if (!cardId) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) map.set(cardId, rect);
    });
    return map;
  }

  function readStageMetrics() {
    const computed = window.getComputedStyle(elements.stage);
    const cardHeight = Number.parseFloat(computed.getPropertyValue('--fc-card-h')) || 76;
    const baseStep = Number.parseFloat(computed.getPropertyValue('--fc-step')) || 29;
    const tableauHeight = Number.parseFloat(computed.getPropertyValue('--fc-tableau-h')) || 292;
    return { cardHeight, baseStep, tableauHeight };
  }

  function cardMarkup(card, options = {}) {
    const {
      variant = '',
      cardCol = null,
      cardIndex = null,
      selected = false
    } = options;
    const red = isRedSuit(card.suit);
    const symbol = SUITS[card.suit].symbol;
    const label = RANK_LABELS[card.rank];
    const classes = [
      'mod-freecell-card',
      red ? 'is-red' : 'is-black',
      variant ? `mod-freecell-card--${variant}` : '',
      selected ? 'is-selected' : ''
    ].filter(Boolean).join(' ');
    const attrs = [];
    if (cardCol !== null && cardIndex !== null) {
      attrs.push(`role="button"`, `tabindex="0"`, `data-card-col="${cardCol}"`, `data-card-index="${cardIndex}"`, `style="--card-pos:${cardIndex}"`);
    } else if (variant === 'slot') {
      /* The slot wrapper itself is the interactive target. */
    }
    return `
      <div class="${classes}" data-card-id="${card.id}" ${attrs.join(' ')} aria-label="${label}${symbol}">
        <span class="mod-freecell-card-corner"><b>${label}</b><i>${symbol}</i></span>
        <span class="mod-freecell-card-suit" aria-hidden="true">${symbol}</span>
      </div>`;
  }

  function isValidDestination(dest) {
    if (!state.selected) return { ok: false };
    return evaluateMove(state.selected, dest);
  }

  function syncModeUi() {
    root.dataset.mode = state.mode;
    elements.modeButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.modeButton === state.mode));
    });
    modeIndicator?.move(true);
  }

  function syncHud() {
    const home = totalHome();
    const best = getBest();
    const dailyBest = getDailyBest(todayKey);

    elements.moves.textContent = String(state.moves);
    elements.home.textContent = `${home}/52`;
    elements.charge.textContent = state.mode === 'mutant' ? `${state.charge}/${OVERCLOCK_MAX}` : '—';
    elements.best.textContent = best ? `${best}` : '—';
    elements.best.title = best ? `本模式最少步数 ${best}` : '本模式尚无通关记录';
    elements.dealChip.textContent = state.deal.label;
    elements.dailyDate.textContent = todayKey;
    elements.dailyBest.textContent = dailyBest ? `今日最佳 ${dailyBest} 步` : '今日最佳 —';
    syncDailyState();

    if (state.status === 'won') {
      elements.statusText.textContent = '已完成';
      elements.status.classList.add('is-won');
    } else {
      elements.statusText.textContent = '进行中';
      elements.status.classList.remove('is-won');
    }

    elements.win.hidden = state.status !== 'won';
    elements.winMoves.textContent = String(state.moves);

    elements.chargeMeter.hidden = state.mode !== 'mutant';
    elements.chargeLabel.textContent = `超频能量 ${state.charge}/${OVERCLOCK_MAX}`;
    elements.chargePips.forEach((pip, index) => {
      pip.classList.toggle('is-on', index < state.charge);
    });

    const overclock = elements.overclock;
    overclock.hidden = state.mode !== 'mutant';
    const overclockDisabled = state.mode !== 'mutant' || state.charge <= 0 || state.status === 'won';
    overclock.disabled = overclockDisabled;
    overclock.classList.toggle('is-armed', state.overclockArmed);
    overclock.setAttribute('aria-pressed', String(state.overclockArmed));
    if (state.overclockArmed) {
      elements.overclockNote.textContent = '已就绪 · 选目标';
    } else if (state.charge > 0) {
      elements.overclockNote.textContent = `消耗 1 格 · ${state.charge}/${OVERCLOCK_MAX}`;
    } else {
      elements.overclockNote.textContent = `充能 ${state.chargeProgress}/${OVERCLOCK_STEP}`;
    }

    elements.undo.disabled = state.history.length === 0;
    elements.auto.disabled = state.status === 'won';

    elements.copy.textContent = state.mode === 'mutant'
      ? '每 8 次有效移牌充 1 格超频能量，最多 3 格；点「超频搬运」后，本次可无视容量搬运整段合法序列。'
      : '点选一张牌，再点高亮目标；卡住时可撤销或重开本牌。';
  }

  function syncDailyState() {
    if (!elements.dailyPill) return;
    const isDaily = state.deal.type === 'daily';
    elements.dailyPill.classList.toggle('is-active', isDaily);
    if (isDaily) elements.dailyPill.setAttribute('aria-current', 'true');
    else elements.dailyPill.removeAttribute('aria-current');
    elements.dailyPill.setAttribute('aria-label', isDaily ? '今日牌局（当前牌局）' : '今日牌局');
  }

  function renderStage() {
    const metrics = readStageMetrics();
    const selected = state.selected;

    /* Top row: free cells + foundations. */
    elements.slots.forEach((slot, index) => {
      const card = state.free[index];
      const isSelected = Boolean(selected && selected.zone === 'free' && selected.index === index);
      const target = isValidDestination({ zone: 'free', index });
      slot.classList.toggle('is-filled', Boolean(card));
      slot.classList.toggle('is-selected', isSelected);
      slot.classList.toggle('is-valid-target', !isSelected && target.ok);
      slot.classList.toggle('is-overclock-target', !isSelected && Boolean(target.overclock));
      slot.setAttribute('aria-label', card ? `临时空槽 ${index + 1}，${cardLabel(card)}` : `临时空槽 ${index + 1}，空`);
      slot.innerHTML = card
        ? cardMarkup(card, { variant: 'slot', selected: isSelected })
        : '<span class="mod-freecell-slot-mark" aria-hidden="true">空</span>';
    });

    elements.foundations.forEach((slot, suit) => {
      const rank = state.foundations[suit];
      const card = rank > 0 ? createCard(suit, rank) : null;
      const isSelected = Boolean(selected && selected.zone === 'foundation' && selected.suit === suit);
      const target = isValidDestination({ zone: 'foundation', suit });
      slot.classList.toggle('is-filled', Boolean(card));
      slot.classList.toggle('is-selected', isSelected);
      slot.classList.toggle('is-valid-target', !isSelected && target.ok);
      slot.classList.toggle('is-overclock-target', false);
      slot.setAttribute('aria-label', card ? `${SUITS[suit].symbol} 回收位，顶牌 ${cardLabel(card)}` : `${SUITS[suit].symbol} 回收位，空`);
      slot.innerHTML = card
        ? cardMarkup(card, { variant: 'slot', selected: isSelected })
        : `<span class="mod-freecell-slot-mark" aria-hidden="true">${SUITS[suit].symbol}</span>`;
    });

    /* Tableau: 8 columns, cards stacked with a computed step so tall piles
       still fit the one-screen board on small phones. */
    elements.tableau.innerHTML = state.columns.map((column, col) => {
      const isTarget = isValidDestination({ zone: 'column', col });
      const empty = column.length === 0;
      const step = column.length > 1
        ? Math.max(3, Math.min(metrics.baseStep, (metrics.tableauHeight - metrics.cardHeight) / (column.length - 1)))
        : metrics.baseStep;
      const columnClasses = [
        'mod-freecell-column',
        empty ? 'is-empty' : '',
        !empty && isTarget.ok ? 'is-valid-target' : '',
        !empty && isTarget.overclock ? 'is-overclock-target' : ''
      ].filter(Boolean).join(' ');
      const interactive = empty ? 'role="button" tabindex="0"' : '';
      const cards = column.map((card, index) => cardMarkup(card, {
        cardCol: col,
        cardIndex: index,
        selected: Boolean(selected && selected.zone === 'column' && selected.col === col && index >= selected.index)
      })).join('');
      return `
        <div class="${columnClasses}" data-col="${col}" ${interactive} style="--col:${col};--stack-step:${step}px" aria-label="第 ${col + 1} 列${empty ? '，空' : `，${column.length} 张牌`}">
          ${empty ? '<span class="mod-freecell-col-empty" aria-hidden="true">空列</span>' : cards}
        </div>`;
    }).join('');
  }

  function playFlip(oldRects) {
    if (!oldRects || !oldRects.size || reducedMotion()) return;
    root.querySelectorAll('.mod-freecell-card').forEach((el) => {
      const cardId = el.dataset.cardId;
      const oldRect = oldRects.get(cardId);
      if (!oldRect) return;
      const newRect = el.getBoundingClientRect();
      if (!newRect.width || !newRect.height) return;
      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      const sx = oldRect.width / newRect.width;
      const sy = oldRect.height / newRect.height;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.015 && Math.abs(sy - 1) < 0.015) return;
      el.style.transformOrigin = '0 0';
      const animation = el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
          { transform: 'translate(0, 0) scale(1, 1)' }
        ],
        { duration: MOTION.fast, easing: MOTION.easeFast }
      );
      animation.finished.then(() => {
        if (el.isConnected) el.style.transformOrigin = '';
      }).catch(() => {});
    });
  }

  function playDealAnimation() {
    if (reducedMotion()) return;
    elements.stage.classList.remove('is-dealing');
    void elements.stage.offsetWidth;
    elements.stage.classList.add('is-dealing');
    setTimer(() => elements.stage.classList.remove('is-dealing'), (COLUMN_COUNT * MOTION.stagger) + MOTION.standard + 120);
  }

  function render({ oldRects = null, animateDeal = false } = {}) {
    renderStage();
    syncModeUi();
    syncHud();
    playFlip(oldRects);
    if (animateDeal) playDealAnimation();
  }

  function setHint(message) {
    if (elements.hint.textContent !== message) elements.hint.textContent = message;
  }

  function shakeElement(el) {
    if (!el || reducedMotion()) return;
    el.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-3px)' },
        { transform: 'translateX(3px)' },
        { transform: 'translateX(-2px)' },
        { transform: 'translateX(0)' }
      ],
      { duration: MOTION.fast, easing: MOTION.easeFast }
    );
  }

  function shakeDestination(dest) {
    if (dest.zone === 'column') {
      const col = elements.tableau.querySelector(`[data-col="${dest.col}"]`);
      shakeElement(col?.querySelector('.mod-freecell-card:last-child') || col);
    } else if (dest.zone === 'free') {
      shakeElement(elements.slots[dest.index]);
    } else if (dest.zone === 'foundation') {
      shakeElement(elements.foundations[dest.suit]);
    }
  }

  /* ------------------------------- actions ------------------------------- */

  function clearSelection(options = {}) {
    const hadSelection = Boolean(state.selected) || state.overclockArmed;
    state.selected = null;
    if (!options.keepArmed) state.overclockArmed = false;
    if (hadSelection || options.force) {
      render();
      if (!options.silent) setHint(state.overclockArmed ? '超频就绪 · 点选一张牌再点高亮目标' : defaultHint());
    }
  }

  function defaultHint() {
    return state.mode === 'mutant'
      ? '点选一张牌，再点高亮位置放置；序列过长时先开「超频搬运」'
      : '点选一张牌，再点高亮位置放置';
  }

  function checkWin() {
    if (state.status === 'active' && totalHome() === 52) {
      state.status = 'won';
      recordWin();
    }
  }

  function startDeal(deal, { animateDeal = true } = {}) {
    const deck = createDeck(deal.seed);
    state.columns = Array.from({ length: COLUMN_COUNT }, () => []);
    deck.forEach((card, index) => {
      state.columns[index % COLUMN_COUNT].push(card);
    });
    state.free = Array.from({ length: FREE_COUNT }, () => null);
    state.foundations = Array.from({ length: FOUNDATION_COUNT }, () => 0);
    state.selected = null;
    state.overclockArmed = false;
    state.moves = 0;
    state.charge = 0;
    state.chargeProgress = 0;
    state.status = 'active';
    state.deal = { ...deal };
    state.history = [];
    render({ animateDeal });
    setHint(defaultHint());
  }

  function newRandomDeal() {
    const seed = 100000 + Math.floor(Math.random() * 900000);
    return { seed, type: 'random', label: `#${seed}` };
  }

  function todayDeal() {
    const dateKey = localDateKey();
    return {
      seed: hashSeed(`freecell-daily-v1:${dateKey}`),
      type: 'daily',
      label: `#${dateKey}`
    };
  }

  function applyMode(nextMode, { restart = true } = {}) {
    state.mode = nextMode;
    state.overclockArmed = false;
    state.selected = null;
    writeJSON(STORAGE_KEYS.mode, nextMode);
    if (restart) {
      startDeal(state.deal, { animateDeal: true });
    } else {
      render();
      setHint(defaultHint());
    }
  }

  function isDealInProgress() {
    return state.status === 'active' && state.moves > 0;
  }

  function runDealAction(action) {
    if (action === 'new') startDeal(newRandomDeal(), { animateDeal: true });
    else if (action === 'restart') startDeal(state.deal, { animateDeal: true });
    else if (action === 'daily') startDeal(todayDeal(), { animateDeal: true });
  }

  function openConfirm(config, callback) {
    pendingConfirm = { callback };
    if (elements.dialogKicker) elements.dialogKicker.textContent = config.kicker;
    if (elements.dialogTitle) elements.dialogTitle.textContent = config.title;
    if (elements.dialogCopy) elements.dialogCopy.textContent = config.copy;
    if (elements.dialogConfirm) elements.dialogConfirm.textContent = config.confirm;
    if (elements.dialogCancel) elements.dialogCancel.textContent = config.cancel || '继续本局';
    if (elements.dialog && typeof elements.dialog.showModal === 'function') {
      elements.dialog.returnValue = 'cancel';
      elements.dialog.showModal();
    } else if (window.confirm(`${config.title}\n${config.copy}`)) {
      pendingConfirm = null;
      callback();
    } else {
      pendingConfirm = null;
    }
  }

  function requestDealAction(action) {
    if (!['new', 'restart', 'daily'].includes(action)) return;
    if (!isDealInProgress()) {
      runDealAction(action);
      return;
    }
    const moves = state.moves;
    let config;
    if (action === 'new') {
      config = {
        kicker: 'NEW_DEAL // CONFIRM',
        title: '放弃当前牌局并开新牌局？',
        copy: `当前已走 ${moves} 步，开新牌局会清空本局进度与撤销记录。`,
        cancel: '继续本局',
        confirm: '放弃并开新牌局'
      };
    } else if (action === 'restart') {
      config = {
        kicker: 'RESTART_DEAL // CONFIRM',
        title: '重开本牌会清空当前进度',
        copy: `当前已走 ${moves} 步，将按同一副牌重新发牌。`,
        cancel: '继续本局',
        confirm: '清空并重开'
      };
    } else if (state.deal.type === 'daily') {
      config = {
        kicker: 'DAILY_DEAL // CONFIRM',
        title: '重开今日牌局会清空当前进度',
        copy: `当前已走 ${moves} 步，将按今日牌局重新发牌。`,
        cancel: '继续本局',
        confirm: '清空并重开'
      };
    } else {
      config = {
        kicker: 'DAILY_DEAL // CONFIRM',
        title: '放弃当前牌局并载入今日牌局？',
        copy: `当前已走 ${moves} 步，载入今日牌局会清空本局进度与撤销记录。`,
        cancel: '继续本局',
        confirm: '放弃并载入今日牌局'
      };
    }
    openConfirm(config, () => runDealAction(action));
  }

  function requestMode(nextMode) {
    if (nextMode === state.mode || !['classic', 'mutant'].includes(nextMode)) return;
    if (isDealInProgress()) {
      openConfirm({
        kicker: 'MODE_SWITCH // CONFIRM',
        title: '切换模式会重开本副牌',
        copy: '当前进度与撤销记录会清空，本副牌会按新模式重新发牌。',
        cancel: '继续本局',
        confirm: '重开并切换'
      }, () => applyMode(nextMode, { restart: true }));
      return;
    }
    applyMode(nextMode, { restart: true });
  }

  function moveCards(selected, dest, cards) {
    if (selected.zone === 'column') {
      state.columns[selected.col].splice(selected.index);
    } else if (selected.zone === 'free') {
      state.free[selected.index] = null;
    } else if (selected.zone === 'foundation') {
      state.foundations[selected.suit] -= 1;
    }

    if (dest.zone === 'column') {
      state.columns[dest.col].push(...cards);
    } else if (dest.zone === 'free') {
      state.free[dest.index] = cards[0];
    } else if (dest.zone === 'foundation') {
      state.foundations[cards[0].suit] += 1;
    }
  }

  function performMove(dest) {
    if (!state.selected || state.status !== 'active') return;
    const selected = state.selected;
    const result = evaluateMove(selected, dest);
    if (!result.ok) {
      setHint(reasonText(result, dest));
      shakeDestination(dest);
      return;
    }
    const cards = selectedCards();
    const oldRects = captureRects();
    const previous = snapshot();

    moveCards(selected, dest, cards);
    state.history.push(previous);
    if (state.history.length > 600) state.history.shift();
    state.moves += 1;
    if (result.overclock) {
      state.charge = Math.max(0, state.charge - 1);
    }
    advanceCharge();
    state.selected = null;
    state.overclockArmed = false;
    checkWin();
    render({ oldRects });

    if (state.status === 'won') {
      setHint(`牌局完成 · 共 ${state.moves} 步`);
    } else if (result.overclock) {
      setHint(`超频搬运成功 · 消耗 1 格能量（剩余 ${state.charge}/${OVERCLOCK_MAX}）`);
    } else {
      setHint(`已移动 ${cardLabel(cards[0])}${cards.length > 1 ? ` ×${cards.length}` : ''}`);
    }
  }

  function undo() {
    if (!state.history.length) return;
    const oldRects = captureRects();
    restore(state.history.pop());
    render({ oldRects });
    setHint('已撤销一步');
  }

  function autoCollect() {
    if (state.status !== 'active') return;
    const oldRects = captureRects();
    const previous = snapshot();
    const collected = [];

    let guard = 0;
    while (guard < 64) {
      guard += 1;
      let moved = false;

      for (let index = 0; index < state.free.length; index += 1) {
        const card = state.free[index];
        if (card && canAutoCollect(card, state.foundations)) {
          state.free[index] = null;
          state.foundations[card.suit] += 1;
          state.moves += 1;
          advanceCharge();
          collected.push(card);
          moved = true;
          break;
        }
      }
      if (moved) continue;

      for (let col = 0; col < state.columns.length; col += 1) {
        const column = state.columns[col];
        const card = column[column.length - 1];
        if (card && canAutoCollect(card, state.foundations)) {
          column.pop();
          state.foundations[card.suit] += 1;
          state.moves += 1;
          advanceCharge();
          collected.push(card);
          moved = true;
          break;
        }
      }
      if (!moved) break;
    }

    if (!collected.length) {
      setHint('暂时没有可以安全回收的牌');
      return;
    }

    state.history.push(previous);
    if (state.history.length > 600) state.history.shift();
    state.selected = null;
    state.overclockArmed = false;
    checkWin();
    render({ oldRects });

    if (state.status === 'won') {
      setHint(`牌局完成 · 共 ${state.moves} 步`);
    } else {
      setHint(`自动收牌 ${collected.length} 张 · 只收不会卡死的安全牌`);
    }
  }

  function toggleOverclock() {
    if (state.mode !== 'mutant' || state.status !== 'active') return;
    if (state.charge <= 0) {
      setHint(`超频能量充能中：${state.chargeProgress}/${OVERCLOCK_STEP}`);
      return;
    }
    state.overclockArmed = !state.overclockArmed;
    render();
    setHint(state.overclockArmed
      ? `超频就绪：本次可无视容量搬运合法序列（剩余 ${state.charge}/${OVERCLOCK_MAX}）`
      : defaultHint());
  }

  /* --------------------------- selection handlers --------------------------- */

  function selectColumn(col, index, sourceEl) {
    const column = state.columns[col];
    const start = selectableStart(column);
    if (index < start || index >= column.length) {
      state.selected = null;
      state.overclockArmed = false;
      render();
      setHint('这张牌开始不是合法的红黑交替序列（点数递减）');
      shakeElement(sourceEl);
      return;
    }
    state.selected = { zone: 'column', col, index };
    render();
    const cards = selectedCards();
    setHint(state.overclockArmed
      ? `已选 ${cardLabel(cards[0])}${cards.length > 1 ? ` ×${cards.length}` : ''} · 超频就绪，点击高亮目标`
      : `已选 ${cardLabel(cards[0])}${cards.length > 1 ? ` ×${cards.length}` : ''} · 点击高亮位置放置`);
  }

  function handleColumnClick(col, index, sourceEl) {
    if (state.status !== 'active') return;
    const selected = state.selected;
    const column = state.columns[col];

    if (index === null || index === undefined) {
      if (selected) {
        if (selected.zone === 'column' && selected.col === col) {
          clearSelection();
          return;
        }
        const result = evaluateMove(selected, { zone: 'column', col });
        if (result.ok) {
          performMove({ zone: 'column', col });
          return;
        }
        setHint(reasonText(result, { zone: 'column', col }));
        shakeDestination({ zone: 'column', col });
        return;
      }
      clearSelection({ force: true });
      return;
    }

    if (selected) {
      if (selected.zone === 'column' && selected.col === col && selected.index === index) {
        clearSelection();
        return;
      }
      if (!(selected.zone === 'column' && selected.col === col)) {
        const result = evaluateMove(selected, { zone: 'column', col });
        if (result.ok) {
          performMove({ zone: 'column', col });
          return;
        }
        /* Clicking a card in another column switches selection when it starts
           a legal run; otherwise keep the current selection and explain why
           the move is not allowed. */
        const start = selectableStart(column);
        if (index >= start) {
          selectColumn(col, index, sourceEl);
          return;
        }
        setHint(reasonText(result, { zone: 'column', col }));
        shakeElement(sourceEl);
        return;
      }
      /* Same column, another card: switch selection. */
      selectColumn(col, index, sourceEl);
      return;
    }

    selectColumn(col, index, sourceEl);
  }

  function handleFreeClick(index, sourceEl) {
    if (state.status !== 'active') return;
    const selected = state.selected;
    const card = state.free[index];

    if (selected) {
      if (selected.zone === 'free' && selected.index === index) {
        clearSelection();
        return;
      }
      const result = evaluateMove(selected, { zone: 'free', index });
      if (result.ok) {
        performMove({ zone: 'free', index });
        return;
      }
      if (card) {
        state.selected = { zone: 'free', index };
        render();
        setHint(`已选 ${cardLabel(card)} · 点击高亮位置放置`);
        return;
      }
      setHint(reasonText(result, { zone: 'free', index }));
      shakeElement(sourceEl);
      return;
    }

    if (!card) {
      setHint('这个临时空槽是空的');
      return;
    }
    state.selected = { zone: 'free', index };
    render();
    setHint(`已选 ${cardLabel(card)} · 点击高亮位置放置`);
  }

  function handleFoundationClick(suit, sourceEl) {
    if (state.status !== 'active') return;
    const selected = state.selected;
    const rank = state.foundations[suit];

    if (selected) {
      if (selected.zone === 'foundation' && selected.suit === suit) {
        clearSelection();
        return;
      }
      const result = evaluateMove(selected, { zone: 'foundation', suit });
      if (result.ok) {
        performMove({ zone: 'foundation', suit });
        return;
      }
      setHint(reasonText(result, { zone: 'foundation', suit }));
      shakeElement(sourceEl);
      return;
    }

    if (rank <= 0) {
      setHint('这个回收位还是空的');
      return;
    }
    state.selected = { zone: 'foundation', suit };
    render();
    setHint(`已选 ${cardLabel(createCard(suit, rank))} · 点击高亮位置放置`);
  }

  /* ------------------------------- events ------------------------------- */

  root.addEventListener('click', (event) => {
    const actionEl = event.target.closest('[data-action]');
    if (actionEl && root.contains(actionEl)) {
      event.preventDefault();
      if (actionEl.disabled) return;
      const action = actionEl.dataset.action;
      if (action === 'new' || action === 'restart' || action === 'daily') requestDealAction(action);
      else if (action === 'undo') undo();
      else if (action === 'auto') autoCollect();
      else if (action === 'overclock') toggleOverclock();
      return;
    }

    const modeEl = event.target.closest('[data-mode-button]');
    if (modeEl && root.contains(modeEl)) {
      event.preventDefault();
      requestMode(modeEl.dataset.modeButton);
      return;
    }

    if (event.target.closest('[data-confirm-dialog]')) return;

    const stageTarget = event.target.closest('[data-stage]');
    if (!stageTarget) return;

    const cardEl = event.target.closest('[data-card-col]');
    if (cardEl) {
      handleColumnClick(Number(cardEl.dataset.cardCol), Number(cardEl.dataset.cardIndex), cardEl);
      return;
    }

    const freeEl = event.target.closest('[data-free-slot]');
    if (freeEl) {
      handleFreeClick(Number(freeEl.dataset.freeSlot), freeEl);
      return;
    }

    const foundationEl = event.target.closest('[data-foundation-suit]');
    if (foundationEl) {
      handleFoundationClick(Number(foundationEl.dataset.foundationSuit), foundationEl);
      return;
    }

    const columnEl = event.target.closest('[data-col]');
    if (columnEl) {
      handleColumnClick(Number(columnEl.dataset.col), null, columnEl);
      return;
    }

    if (state.selected) clearSelection();
  }, { signal });

  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target;
    if (!(target instanceof HTMLElement) || target.getAttribute('role') !== 'button') return;
    if (target.closest('[data-card-col]') || target.closest('[data-free-slot]') || target.closest('[data-foundation-suit]') || target.closest('[data-col]')) {
      event.preventDefault();
      target.click();
    }
  }, { signal });

  elements.dialog?.addEventListener('close', () => {
    const pending = pendingConfirm;
    pendingConfirm = null;
    if (elements.dialog.returnValue === 'confirm' && pending) pending.callback();
  }, { signal });

  /* Shared sliding mode indicator. */
  const modeIndicator = initModeIndicator({
    container: elements.modeSwitch,
    indicator: elements.modeIndicator,
    buttons: elements.modeButtons,
    signal
  });

  /* Boot: restore mode, initialise the static date label, deal immediately
     so the board is playable as soon as the module mounts. */
  root.dataset.mode = state.mode;
  elements.dailyDate.textContent = todayKey;
  syncModeUi();
  startDeal(newRandomDeal(), { animateDeal: true });

  /* Phones open straight on the play surface: scroll the board just below
     the sticky site header so the whole card + control deck share one screen. */
  function alignBoard() {
    if (disposed) return;
    const compact = window.matchMedia('(max-width: 900px), (max-height: 520px)').matches;
    if (!compact) return;
    const header = document.querySelector('.site-header');
    const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const rect = elements.board.getBoundingClientRect();
    const targetTop = window.scrollY + rect.top - headerBottom - 4;
    if (Math.abs(targetTop - window.scrollY) < 2) return;
    window.scrollTo({ top: Math.max(0, targetTop), behavior: 'auto' });
  }

  setTimer(alignBoard, 60);
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(alignBoard, 140);
  }, { signal });

  function cleanup() {
    if (disposed) return;
    disposed = true;
    controller.abort();
    window.clearTimeout(resizeTimer);
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    if (elements.dialog?.open) elements.dialog.close('cancel');
  }

  cleanup.isInProgress = () => state.status === 'active' && state.moves > 0;

  return cleanup;
}