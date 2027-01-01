/* ==========================================================================
   SUDOKU.EXE — 霓虹数独
   Classic 9×9 logic puzzle + mutation "Diagonal Sudoku".
   - Pure client-side unique-solution generator (solver-verified)
   - Notes / undo / 3 hints / pause / per-mode-difficulty local records
   - Mobile one-screen layout + desktop two-column layout
   - Motion uses site tokens; sound cues are synthesized lazily
   ========================================================================== */

import { prefersReducedMotion } from '../../shared/dom.js';
import { readJSON, writeJSON } from '../../shared/storage.js';

export const id = 'sudoku';
export const title = '霓虹数独';
export const status = 'available';

export const RECORDS_KEY = 'mod-sudoku-records-v1';
export const STATE_KEY = 'mod-sudoku-state-v1';
export const MAX_HINTS = 3;

export const MODES = ['classic', 'diagonal'];
export const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert'];

export const MODE_META = Object.freeze({
  classic: { tag: 'CLASSIC', mobileLabel: '经典模式', desktopLabel: '经典数独' },
  diagonal: { tag: 'DIAGONAL', mobileLabel: '异变 · 对角线', desktopLabel: '异变 · 对角线' }
});

export const DIFFICULTY_META = Object.freeze({
  easy: { label: '入门', clues: 40 },
  medium: { label: '进阶', clues: 33 },
  hard: { label: '困难', clues: 28 },
  expert: { label: '专家', clues: 25 }
});

/* --------------------------------------------------------------------------
   Generator & solver (exported for regression tests)
   -------------------------------------------------------------------------- */

const CELL_COUNT = 81;
const FULL_MASK = 0x3fe; // bits 1..9

const boxOf = (r, c) => ((r / 3) | 0) * 3 + ((c / 3) | 0);
const rowOf = (i) => (i / 9) | 0;
const colOf = (i) => i % 9;

function bitCount(mask) {
  let n = 0;
  let m = mask;
  while (m) {
    m &= m - 1;
    n += 1;
  }
  return n;
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function normalizeGrid(input) {
  let source = input;
  if (typeof source === 'string') source = source.replace(/\s+/g, '').split('');
  if (!Array.isArray(source) || source.length !== CELL_COUNT) return null;
  const cells = new Array(CELL_COUNT);
  for (let i = 0; i < CELL_COUNT; i += 1) {
    const value = Number(source[i]);
    if (!Number.isInteger(value) || value < 0 || value > 9) return null;
    cells[i] = value;
  }
  return cells;
}

function buildMasks(cells, diagonal) {
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  const diag = [0, 0];
  for (let i = 0; i < CELL_COUNT; i += 1) {
    const value = cells[i];
    if (!value) continue;
    const r = rowOf(i);
    const c = colOf(i);
    const b = boxOf(r, c);
    const bit = 1 << value;
    if ((rows[r] & bit) || (cols[c] & bit) || (boxes[b] & bit)) return null;
    if (diagonal) {
      if (r === c && (diag[0] & bit)) return null;
      if (r + c === 8 && (diag[1] & bit)) return null;
    }
    rows[r] |= bit;
    cols[c] |= bit;
    boxes[b] |= bit;
    if (diagonal) {
      if (r === c) diag[0] |= bit;
      if (r + c === 8) diag[1] |= bit;
    }
  }
  return { rows, cols, boxes, diag };
}

/** Count solutions of a grid, stopping once `limit` is reached. */
export function countSolutions(input, options = {}) {
  const diagonal = Boolean(options.diagonal);
  const limit = Math.max(1, Number(options.limit) || 2);
  const cells = normalizeGrid(input);
  if (!cells) return 0;
  const masks = buildMasks(cells, diagonal);
  if (!masks) return 0;
  const { rows, cols, boxes, diag } = masks;
  let total = 0;

  function search() {
    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    for (let i = 0; i < CELL_COUNT; i += 1) {
      if (cells[i] !== 0) continue;
      const r = rowOf(i);
      const c = colOf(i);
      const b = boxOf(r, c);
      let avail = FULL_MASK & ~(rows[r] | cols[c] | boxes[b]);
      if (diagonal) {
        if (r === c) avail &= ~diag[0];
        if (r + c === 8) avail &= ~diag[1];
      }
      if (!avail) return;
      const n = bitCount(avail);
      if (n < bestCount) {
        best = i;
        bestMask = avail;
        bestCount = n;
        if (n === 1) break;
      }
    }
    if (best === -1) {
      total += 1;
      return;
    }
    const r = rowOf(best);
    const c = colOf(best);
    const b = boxOf(r, c);
    for (let d = 1; d <= 9; d += 1) {
      const bit = 1 << d;
      if (!(bestMask & bit)) continue;
      cells[best] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
      if (diagonal) {
        if (r === c) diag[0] |= bit;
        if (r + c === 8) diag[1] |= bit;
      }
      search();
      cells[best] = 0;
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      boxes[b] &= ~bit;
      if (diagonal) {
        if (r === c) diag[0] &= ~bit;
        if (r + c === 8) diag[1] &= ~bit;
      }
      if (total >= limit) return;
    }
  }

  search();
  return total;
}

/** Generate one complete valid grid (classic or diagonal). */
export function generateCompleteSolution(diagonal = false, rng = Math.random) {
  const cells = new Array(CELL_COUNT).fill(0);
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  const diag = [0, 0];

  function search() {
    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    for (let i = 0; i < CELL_COUNT; i += 1) {
      if (cells[i] !== 0) continue;
      const r = rowOf(i);
      const c = colOf(i);
      const b = boxOf(r, c);
      let avail = FULL_MASK & ~(rows[r] | cols[c] | boxes[b]);
      if (diagonal) {
        if (r === c) avail &= ~diag[0];
        if (r + c === 8) avail &= ~diag[1];
      }
      if (!avail) return false;
      const n = bitCount(avail);
      if (n < bestCount) {
        best = i;
        bestMask = avail;
        bestCount = n;
        if (n === 1) break;
      }
    }
    if (best === -1) return true;
    const r = rowOf(best);
    const c = colOf(best);
    const b = boxOf(r, c);
    const digits = [];
    for (let d = 1; d <= 9; d += 1) {
      if (bestMask & (1 << d)) digits.push(d);
    }
    shuffle(digits, rng);
    for (const d of digits) {
      const bit = 1 << d;
      cells[best] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
      if (diagonal) {
        if (r === c) diag[0] |= bit;
        if (r + c === 8) diag[1] |= bit;
      }
      if (search()) return true;
      cells[best] = 0;
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      boxes[b] &= ~bit;
      if (diagonal) {
        if (r === c) diag[0] &= ~bit;
        if (r + c === 8) diag[1] &= ~bit;
      }
    }
    return false;
  }

  search();
  return cells;
}

/** Generate a puzzle with exactly one solution. */
export function generatePuzzle(options = {}) {
  const mode = options.mode === 'diagonal' ? 'diagonal' : 'classic';
  const difficulty = DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const diagonal = mode === 'diagonal';
  const rng = typeof options.rng === 'function' ? options.rng : Math.random;
  const targetClues = DIFFICULTY_META[difficulty].clues;

  const solution = generateCompleteSolution(diagonal, rng);
  const puzzle = solution.slice();

  const removedOrder = shuffle(
    Array.from({ length: CELL_COUNT }, (_, index) => index),
    rng
  );
  const seen = new Set();
  let clues = CELL_COUNT;

  // Pass 1: rotational-symmetric pairs keep the board visually tidy.
  for (const index of removedOrder) {
    if (clues <= targetClues) break;
    if (seen.has(index)) continue;
    const mirror = CELL_COUNT - 1 - index;
    const group = index === mirror ? [index] : [index, mirror];
    group.forEach((cell) => seen.add(cell));
    if (clues - group.length < targetClues) continue;
    const backup = group.map((cell) => puzzle[cell]);
    group.forEach((cell) => { puzzle[cell] = 0; });
    if (countSolutions(puzzle, { diagonal, limit: 2 }) === 1) {
      clues -= group.length;
    } else {
      group.forEach((cell, order) => { puzzle[cell] = backup[order]; });
    }
  }

  // Pass 2: single-cell removals close the gap to the clue target if needed.
  if (clues > targetClues) {
    for (const index of removedOrder) {
      if (clues <= targetClues) break;
      if (puzzle[index] === 0) continue;
      const backup = puzzle[index];
      puzzle[index] = 0;
      if (countSolutions(puzzle, { diagonal, limit: 2 }) === 1) {
        clues -= 1;
      } else {
        puzzle[index] = backup;
      }
    }
  }

  return {
    mode,
    difficulty,
    puzzle,
    solution,
    clues,
    targetClues,
    diagonal
  };
}

export function isValidCompleteSolution(input, diagonal = false) {
  const cells = normalizeGrid(input);
  if (!cells || cells.some((value) => value < 1)) return false;
  return Boolean(buildMasks(cells, diagonal));
}

export function validateSavedState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!MODES.includes(raw.mode) || !DIFFICULTIES.includes(raw.difficulty)) return null;
  const diagonal = raw.mode === 'diagonal';
  const puzzle = normalizeGrid(raw.puzzle);
  const solution = normalizeGrid(raw.solution);
  const grid = normalizeGrid(raw.grid);
  if (!puzzle || !solution || !grid) return null;
  if (!isValidCompleteSolution(solution, diagonal)) return null;
  for (let i = 0; i < CELL_COUNT; i += 1) {
    if (puzzle[i] !== 0 && solution[i] !== puzzle[i]) return null;
    if (puzzle[i] !== 0 && grid[i] !== puzzle[i]) return null;
  }
  const notesRaw = Array.isArray(raw.notes) && raw.notes.length === CELL_COUNT ? raw.notes : null;
  if (!notesRaw) return null;
  const notes = notesRaw.map((value) => {
    const number = Number(value);
    if (!Number.isInteger(number) || number < 0 || number > FULL_MASK) return 0;
    // Only bits 1..9 are meaningful.
    return number & FULL_MASK;
  });
  const hintedRaw = typeof raw.hinted === 'string' ? raw.hinted : '';
  const hinted = Array.from({ length: CELL_COUNT }, (_, i) => hintedRaw[i] === '1');
  const elapsedMs = Math.max(0, Math.round(Number(raw.elapsedMs) || 0));
  const mistakes = Math.max(0, Math.floor(Number(raw.mistakes) || 0));
  const hintsUsed = Math.min(MAX_HINTS, Math.max(0, Math.floor(Number(raw.hintsUsed) || 0)));
  return {
    mode: raw.mode,
    difficulty: raw.difficulty,
    puzzle,
    solution,
    grid,
    notes,
    hinted,
    elapsedMs,
    mistakes,
    hintsUsed,
    won: raw.status === 'won'
  };
}

/* --------------------------------------------------------------------------
   Records & formatting helpers
   -------------------------------------------------------------------------- */

function nonNegativeInt(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

function normalizeRecords(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const base = {
    sound: source.sound !== false,
    lastMode: MODES.includes(source.lastMode) ? source.lastMode : 'classic',
    lastDifficulty: DIFFICULTIES.includes(source.lastDifficulty) ? source.lastDifficulty : 'medium',
    best: {}
  };
  for (const mode of MODES) {
    for (const difficulty of DIFFICULTIES) {
      const key = `${mode}:${difficulty}`;
      const entry = source.best && typeof source.best === 'object' ? source.best[key] : null;
      const safe = entry && typeof entry === 'object' ? entry : {};
      base.best[key] = {
        bestMs: nonNegativeInt(safe.bestMs),
        bestMistakes: nonNegativeInt(safe.bestMistakes),
        plays: nonNegativeInt(safe.plays)
      };
    }
  }
  return base;
}

export function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/* --------------------------------------------------------------------------
   Template
   -------------------------------------------------------------------------- */

const ICONS = {
  classic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M9.5 4v16M14.5 4v16M4 9.5h16M4 14.5h16"/></svg>',
  diagonal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M6.8 6.8 17.2 17.2M17.2 6.8 6.8 17.2"/></svg>',
  note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19h3l9.5-9.5-3-3L5 16v3ZM14.5 6.5l3 3M4 21h16"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4.5 11.5 9 16M5 11.5h8.5a5 5 0 0 1 0 10H11"/></svg>',
  hint: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 14.6 9l5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.8 9.4 9 12 3.5Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5v14M15.5 5v14"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5-10-6.5Z"/></svg>',
  erase: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5 12.5 8l4.5 4.5L9.5 20H7L4 16.5ZM12 20h8"/></svg>',
  newGame: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.5V8h-3.5"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4v-5ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4v-5ZM16 9.5l5 5M21 9.5l-5 5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2.5"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v4.5a5 5 0 0 1-10 0V4ZM7 6H4.5v1.5A3 3 0 0 0 7.5 10.5M17 6h2.5v1.5a3 3 0 0 1-3 3M12 13.5V17M8.5 20h7M9.5 17h5"/></svg>'
};

function template() {
  return `
  <div class="mod-sudoku-root arc-cabinet" data-sudoku-root data-arc="sudoku">
    <div class="mod-sudoku-layout">
      <section class="mod-sudoku-control" aria-label="玩法与难度">
        <div class="mod-sudoku-control-head arc-plate arc-plate--window arc-marquee">
          <div class="mod-sudoku-ident">
            <span class="mod-sudoku-ident-icon" aria-hidden="true">${ICONS.lock}</span>
            <div class="mod-sudoku-ident-copy">
              <span class="mod-sudoku-kicker"><span class="mod-sudoku-only-m">GAME_04 // LOGIC_CORE</span><span class="mod-sudoku-only-d">GAME MODE // 玩法</span></span>
              <span class="mod-sudoku-name">SUDOKU_TRAINER.EXE</span>
            </div>
          </div>
          <span class="mod-sudoku-lamp" aria-hidden="true"><i></i><i></i><i></i></span>
          <div class="mod-sudoku-tools">
            <button class="mod-sudoku-tool" type="button" data-action="sound" aria-pressed="true" aria-label="关闭游戏提示音" title="关闭游戏提示音">
              <span class="mod-sudoku-tool-icon mod-sudoku-sound-on">${ICONS.soundOn}</span>
              <span class="mod-sudoku-tool-icon mod-sudoku-sound-off">${ICONS.soundOff}</span>
              <span class="mod-sudoku-sound-label" data-bind="sound-label">音效 开</span>
            </button>
            <button class="mod-sudoku-tool mod-sudoku-tool--new" type="button" data-action="new-game" aria-label="开始新的一局" title="开始新的一局">
              <span class="mod-sudoku-tool-icon">${ICONS.newGame}</span>
              <span>新局</span>
            </button>
          </div>
        </div>

        <div class="mod-sudoku-seg arc-plate arc-plate--window arc-segbar" data-mode-switch role="group" aria-label="数独模式">
          <button class="mod-sudoku-seg-btn" type="button" data-mode="classic" aria-pressed="true">
            ${ICONS.classic}
            <span class="mod-sudoku-only-m">${MODE_META.classic.mobileLabel}</span>
            <span class="mod-sudoku-only-d">${MODE_META.classic.desktopLabel}</span>
          </button>
          <button class="mod-sudoku-seg-btn" type="button" data-mode="diagonal" aria-pressed="false">
            ${ICONS.diagonal}
            <span class="mod-sudoku-only-m">${MODE_META.diagonal.mobileLabel}</span>
            <span class="mod-sudoku-only-d">${MODE_META.diagonal.desktopLabel}</span>
          </button>
        </div>

        <div class="mod-sudoku-diffs arc-plate arc-plate--window arc-segbar" data-difficulty-group role="group" aria-label="难度">
          ${DIFFICULTIES.map((key) => `<button class="mod-sudoku-diff" type="button" data-difficulty="${key}" aria-pressed="${key === 'medium'}">${DIFFICULTY_META[key].label}</button>`).join('')}
        </div>
      </section>

      <section class="mod-sudoku-status arc-plate arc-plate--window arc-hud" aria-label="本局数据">
        <div class="mod-sudoku-status-line">
          <span><span class="mod-sudoku-time" data-bind="time">00:00</span><span class="mod-sudoku-dot">·</span>错误 <b data-bind="mistakes">0</b><span class="mod-sudoku-dot">·</span>完成 <b data-bind="progress-short">0/81</b></span>
          <span>最佳 <b data-bind="best">—</b></span>
        </div>
        <div class="mod-sudoku-card-label"><span>RUN DATA // 本局数据</span><b data-bind="status-tag">IN PROGRESS</b></div>
        <div class="mod-sudoku-stats-grid">
          <div class="mod-sudoku-stat"><small>用时 TIME</small><strong class="cy" data-bind="time">00:00</strong></div>
          <div class="mod-sudoku-stat mod-sudoku-stat--warn"><small>错误 MISTAKES</small><strong data-bind="mistakes">0</strong></div>
          <div class="mod-sudoku-stat"><small>提示 HINTS</small><strong><span data-bind="hints">0</span> <small>/ ${MAX_HINTS}</small></strong></div>
          <div class="mod-sudoku-stat"><small>最佳 BEST</small><strong data-bind="best">—</strong></div>
        </div>
      </section>

      <section class="mod-sudoku-board-card arc-screen" aria-label="数独棋盘">
        <div class="mod-sudoku-board" data-board role="grid" aria-label="9×9 数独棋盘"></div>
        <div class="mod-sudoku-board-foot">
          <span>PROGRESS // 已完成 <b data-bind="progress-long">0 / 81</b> 格</span>
          <div class="mod-sudoku-progress" aria-hidden="true"><i data-progress-fill></i></div>
        </div>

        <div class="mod-sudoku-overlay mod-sudoku-pause" data-pause-overlay hidden>
          <span class="mod-sudoku-overlay-icon" aria-hidden="true">${ICONS.lock}</span>
          <span class="mod-sudoku-overlay-kicker">PAUSED // 已暂停</span>
          <strong class="mod-sudoku-overlay-title">本局已暂停</strong>
          <p class="mod-sudoku-overlay-copy">计时已停，棋盘暂时收起。</p>
          <button class="arc-key arc-key--primary mod-sudoku-btn mod-sudoku-btn--primary" type="button" data-action="resume">继续对局</button>
        </div>

        <div class="mod-sudoku-overlay mod-sudoku-win" data-win-overlay hidden>
          <span class="mod-sudoku-overlay-icon mod-sudoku-overlay-icon--win" aria-hidden="true">${ICONS.trophy}</span>
          <span class="mod-sudoku-overlay-kicker" data-win-kicker>PUZZLE SOLVED // 完成</span>
          <strong class="mod-sudoku-overlay-title" data-win-title>逻辑闭合</strong>
          <p class="mod-sudoku-overlay-copy" data-win-copy>81 格全部归位，漂亮的一局。</p>
          <div class="mod-sudoku-win-grid">
            <div class="mod-sudoku-win-cell"><small>用时</small><b data-win-time>00:00</b></div>
            <div class="mod-sudoku-win-cell"><small>错误</small><b data-win-mistakes>0</b></div>
            <div class="mod-sudoku-win-cell"><small>提示</small><b data-win-hints>0</b></div>
            <div class="mod-sudoku-win-cell"><small>最佳</small><b data-win-best>00:00</b></div>
          </div>
          <div class="mod-sudoku-win-actions">
            <button class="arc-key arc-key--primary mod-sudoku-btn mod-sudoku-btn--primary" type="button" data-action="win-again">再来一局</button>
            <button class="arc-key mod-sudoku-btn mod-sudoku-btn--ghost" type="button" data-action="win-view">查看棋盘</button>
          </div>
        </div>
      </section>

      <section class="mod-sudoku-input arc-plate arc-deck" aria-label="输入与操作">
        <div class="mod-sudoku-card-label"><span>KEYPAD // 数字</span><b>1 — 9</b></div>
        <div class="mod-sudoku-pad" data-pad role="group" aria-label="数字键盘">
          ${Array.from({ length: 9 }, (_, index) => {
            const digit = index + 1;
            return `<button class="arc-key mod-sudoku-key" type="button" data-digit="${digit}" aria-label="填写 ${digit}"><span class="mod-sudoku-key-num">${digit}</span><span class="mod-sudoku-key-count" data-pad-count="${digit}">9</span></button>`;
          }).join('')}
          <button class="arc-key mod-sudoku-key mod-sudoku-key--erase" type="button" data-action="erase" aria-label="擦除选中格">
            ${ICONS.erase}<b>擦除</b>
          </button>
        </div>

        <div class="mod-sudoku-actions">
          <button class="arc-key mod-sudoku-action mod-sudoku-action--desktop-only" type="button" data-action="erase" aria-label="擦除选中格">
            ${ICONS.erase}<span>擦除</span>
          </button>
          <button class="arc-key mod-sudoku-action" type="button" data-action="note" aria-pressed="false" aria-label="切换笔记模式">
            ${ICONS.note}<span>笔记</span><em data-bind="note-state">OFF</em>
          </button>
          <button class="arc-key mod-sudoku-action" type="button" data-action="undo" aria-label="撤销上一步" disabled>
            ${ICONS.undo}<span>撤销</span>
          </button>
          <button class="arc-key mod-sudoku-action" type="button" data-action="hint" aria-label="提示一格">
            ${ICONS.hint}<span>提示</span><em data-bind="hint-count">${MAX_HINTS}/${MAX_HINTS}</em>
          </button>
          <button class="arc-key mod-sudoku-action" type="button" data-action="pause" aria-label="暂停本局">
            <span class="mod-sudoku-action-icon-pause">${ICONS.pause}</span>
            <span class="mod-sudoku-action-icon-play">${ICONS.play}</span>
            <span data-bind="pause-label">暂停</span>
          </button>
        </div>

        <div class="mod-sudoku-tip" aria-hidden="true">
          <span><kbd>方向键</kbd> 移动</span><span>·</span><span><kbd>1–9</kbd> 填数</span><span>·</span><span><kbd>N</kbd> 笔记</span><span>·</span><span><kbd>Z</kbd> 撤销</span><span>·</span><span><kbd>P</kbd> 暂停</span>
        </div>
      </section>
    </div>
  </div>

  <dialog class="mod-sudoku-dialog" data-confirm-dialog aria-labelledby="mod-sudoku-dialog-title">
    <form method="dialog" class="mod-sudoku-dialog-card">
      <p class="mod-sudoku-dialog-kicker" data-dialog-kicker>PUZZLE_IN_PROGRESS // CONFIRM</p>
      <h4 class="mod-sudoku-dialog-title" id="mod-sudoku-dialog-title" data-dialog-title>当前进度尚未完成</h4>
      <p class="mod-sudoku-dialog-copy" data-dialog-copy>继续操作会清空本局进度并生成新题目。</p>
      <div class="mod-sudoku-dialog-actions">
        <button class="arc-key mod-sudoku-btn mod-sudoku-btn--ghost" type="submit" value="cancel" data-dialog-cancel>继续本局</button>
        <button class="arc-key arc-key--primary mod-sudoku-btn mod-sudoku-btn--primary" type="submit" value="confirm" data-dialog-confirm>放弃并继续</button>
      </div>
    </form>
  </dialog>`;
}

/* --------------------------------------------------------------------------
   Mount
   -------------------------------------------------------------------------- */

export function mount(root, context = {}) {
  const controller = new AbortController();
  if (context.signal) {
    if (context.signal.aborted) controller.abort();
    else context.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  const { signal } = controller;
  const reducedMotion = prefersReducedMotion();

  root.innerHTML = template();
  const $ = (selector) => root.querySelector(selector);
  const $$ = (selector) => Array.from(root.querySelectorAll(selector));

  const els = {
    board: $('[data-board]'),
    pad: $('[data-pad]'),
    pauseOverlay: $('[data-pause-overlay]'),
    winOverlay: $('[data-win-overlay]'),
    progressFill: $('[data-progress-fill]'),
    winKicker: $('[data-win-kicker]'),
    winTitle: $('[data-win-title]'),
    winCopy: $('[data-win-copy]'),
    winTime: $('[data-win-time]'),
    winMistakes: $('[data-win-mistakes]'),
    winHints: $('[data-win-hints]'),
    winBest: $('[data-win-best]'),
    soundButton: $('[data-action="sound"]'),
    noteButton: $('[data-action="note"]'),
    undoButton: $('[data-action="undo"]'),
    hintButton: $('[data-action="hint"]'),
    pauseButton: $('[data-action="pause"]'),
    dialog: $('[data-confirm-dialog]'),
    dialogKicker: $('[data-dialog-kicker]'),
    dialogTitle: $('[data-dialog-title]'),
    dialogCopy: $('[data-dialog-copy]'),
    dialogConfirm: $('[data-dialog-confirm]')
  };

  let records = normalizeRecords(readJSON(RECORDS_KEY, null));
  const saved = validateSavedState(readJSON(STATE_KEY, null));

  const state = {
    mode: saved?.mode || records.lastMode,
    difficulty: saved?.difficulty || records.lastDifficulty,
    puzzle: [],
    solution: [],
    grid: [],
    notes: [],
    hinted: [],
    selected: -1,
    noteMode: false,
    paused: false,
    won: false,
    winOverlayDismissed: false,
    winIsRecord: false,
    mistakes: 0,
    hintsUsed: 0,
    elapsedMs: 0,
    lastTick: 0,
    undoStack: [],
    generating: false,
    disposed: false
  };

  let cells = [];
  let timerId = 0;
  let disposed = false;
  let pendingDialog = null;
  let audioCtx = null;
  let audioMaster = null;
  const voices = new Set();

  /* ------------------------------ audio ------------------------------ */
  function ensureAudio() {
    if (disposed || records.sound === false) return null;
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      audioCtx = new AudioCtor();
      audioMaster = audioCtx.createGain();
      audioMaster.gain.value = 0.5;
      audioMaster.connect(audioCtx.destination);
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } catch (error) {
      audioCtx = null;
      audioMaster = null;
    }
    return audioCtx;
  }

  function playTone({ from, to = from, type = 'sine', duration = 0.07, gain = 0.035, delay = 0 }) {
    const ctx = ensureAudio();
    if (!ctx || !audioMaster) return;
    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, from), start);
      if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + Math.min(0.018, duration * 0.25));
      amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(amp);
      amp.connect(audioMaster);
      voices.add(osc);
      osc.addEventListener('ended', () => voices.delete(osc), { once: true });
      osc.start(start);
      osc.stop(start + duration + 0.03);
    } catch (error) {
      // Audio is decorative; ignore synthesis errors.
    }
  }

  const sfx = {
    place: () => playTone({ from: 540, to: 680, duration: 0.065, gain: 0.032 }),
    error: () => {
      playTone({ from: 230, to: 170, type: 'sawtooth', duration: 0.14, gain: 0.038 });
      playTone({ from: 170, to: 140, type: 'triangle', duration: 0.16, gain: 0.032, delay: 0.05 });
    },
    note: () => playTone({ from: 720, to: 790, duration: 0.04, gain: 0.022 }),
    erase: () => playTone({ from: 380, to: 270, type: 'triangle', duration: 0.06, gain: 0.024 }),
    hint: () => {
      playTone({ from: 660, to: 880, duration: 0.08, gain: 0.03 });
      playTone({ from: 990, to: 1180, duration: 0.1, gain: 0.024, delay: 0.07 });
    },
    win: () => {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
        playTone({ from: freq, to: freq * 1.005, duration: 0.16, gain: 0.034, delay: index * 0.095 });
      });
    },
    start: () => {
      playTone({ from: 392, to: 523, duration: 0.09, gain: 0.028 });
      playTone({ from: 523, to: 659, duration: 0.1, gain: 0.024, delay: 0.07 });
    }
  };

  function closeAudio() {
    voices.forEach((voice) => {
      try { voice.stop(); } catch (error) { /* already stopped */ }
    });
    voices.clear();
    if (audioCtx) {
      try { audioCtx.close(); } catch (error) { /* ignore */ }
    }
    audioCtx = null;
    audioMaster = null;
  }

  /* --------------------------- helpers / state --------------------------- */
  const isGiven = (index) => state.puzzle[index] !== 0;
  const isCorrectValue = (index) => state.grid[index] !== 0 && state.grid[index] === state.solution[index];
  const isWrongValue = (index) => state.grid[index] !== 0 && state.grid[index] !== state.solution[index];
  const isLocked = (index) => isGiven(index) || isCorrectValue(index);

  function recordKey(mode = state.mode, difficulty = state.difficulty) {
    return `${mode}:${difficulty}`;
  }

  function currentRecord() {
    return records.best[recordKey()] || { bestMs: 0, bestMistakes: 0, plays: 0 };
  }

  function hasProgress() {
    if (state.won) return false;
    for (let i = 0; i < CELL_COUNT; i += 1) {
      if (!isGiven(i) && (state.grid[i] !== 0 || state.notes[i] !== 0)) return true;
    }
    return state.hintsUsed > 0 || state.mistakes > 0 || state.elapsedMs > 5000;
  }

  function saveRecords() {
    writeJSON(RECORDS_KEY, records);
  }

  function finalizeElapsed() {
    if (!state.paused && !state.won && state.lastTick > 0) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      state.elapsedMs += Math.max(0, now - state.lastTick);
      state.lastTick = now;
    }
  }

  function serializeState() {
    return {
      v: 1,
      mode: state.mode,
      difficulty: state.difficulty,
      puzzle: state.puzzle.join(''),
      solution: state.solution.join(''),
      grid: state.grid.join(''),
      notes: state.notes.slice(),
      hinted: state.hinted.map((value) => (value ? '1' : '0')).join(''),
      elapsedMs: Math.round(state.elapsedMs),
      mistakes: state.mistakes,
      hintsUsed: state.hintsUsed,
      status: state.won ? 'won' : 'playing'
    };
  }

  function saveState() {
    if (disposed) return;
    if (state.puzzle.length !== CELL_COUNT) return;
    writeJSON(STATE_KEY, serializeState());
  }

  /* ----------------------------- timer ----------------------------- */
  function startTimer() {
    stopTimer();
    state.lastTick = typeof performance !== 'undefined' ? performance.now() : Date.now();
    timerId = window.setInterval(() => {
      if (state.disposed || state.paused || state.won) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      state.elapsedMs += Math.max(0, now - state.lastTick);
      state.lastTick = now;
      updateTimeBindings();
    }, 250);
  }

  function stopTimer() {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = 0;
    }
  }

  function updateTimeBindings() {
    const text = formatTime(state.elapsedMs);
    $$('[data-bind="time"]').forEach((node) => { node.textContent = text; });
  }

  /* ---------------------------- rendering ---------------------------- */
  function buildBoard() {
    els.board.innerHTML = '';
    cells = [];
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < CELL_COUNT; index += 1) {
      const r = rowOf(index);
      const c = colOf(index);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'mod-sudoku-cell';
      cell.dataset.cell = String(index);
      cell.setAttribute('role', 'gridcell');
      if (c % 3 === 2 && c !== 8) cell.classList.add('is-box-right');
      if (r % 3 === 2 && r !== 8) cell.classList.add('is-box-bottom');
      if (state.mode === 'diagonal' && (r === c || r + c === 8)) cell.classList.add('is-diagonal');
      cell.addEventListener('click', () => selectCell(index));
      fragment.appendChild(cell);
      cells.push(cell);
    }
    els.board.appendChild(fragment);
  }

  function isPeer(index) {
    const selected = state.selected;
    if (selected < 0 || index === selected) return false;
    const r1 = rowOf(selected);
    const c1 = colOf(selected);
    const r2 = rowOf(index);
    const c2 = colOf(index);
    if (r1 === r2 || c1 === c2 || boxOf(r1, c1) === boxOf(r2, c2)) return true;
    if (state.mode === 'diagonal') {
      if (r1 === c1 && r2 === c2) return true;
      if (r1 + c1 === 8 && r2 + c2 === 8) return true;
    }
    return false;
  }

  function noteFragment(mask) {
    const frag = document.createDocumentFragment();
    for (let d = 1; d <= 9; d += 1) {
      const b = document.createElement('b');
      if (mask & (1 << d)) {
        b.textContent = String(d);
        if (state.selected >= 0 && state.grid[state.selected] === d) b.classList.add('is-hot');
      }
      frag.appendChild(b);
    }
    return frag;
  }

  function updateBoard() {
    if (cells.length !== CELL_COUNT) return;
    const selected = state.selected;
    const selectedValue = selected >= 0 ? state.grid[selected] : 0;
    for (let i = 0; i < CELL_COUNT; i += 1) {
      const cell = cells[i];
      const r = rowOf(i);
      const c = colOf(i);
      const value = state.grid[i];
      const given = isGiven(i);
      const wrong = isWrongValue(i);
      const correct = correctValueForClass(i);
      cell.className = 'mod-sudoku-cell';
      if (c % 3 === 2 && c !== 8) cell.classList.add('is-box-right');
      if (r % 3 === 2 && r !== 8) cell.classList.add('is-box-bottom');
      if (state.mode === 'diagonal' && (r === c || r + c === 8)) cell.classList.add('is-diagonal');
      if (given) cell.classList.add('is-given');
      if (!given && value && !wrong) cell.classList.add('is-user');
      if (state.hinted[i] && value) cell.classList.add('is-hinted');
      if (wrong) cell.classList.add('is-conflict');
      if (i === selected) cell.classList.add('is-selected');
      else if (isPeer(i)) cell.classList.add('is-peer');
      if (selectedValue && i !== selected && value === selectedValue && !wrong) cell.classList.add('is-same');

      cell.classList.toggle('is-note', !value && state.notes[i] !== 0);
      cell.textContent = '';
      if (value) {
        cell.textContent = String(value);
      } else if (state.notes[i]) {
        const notes = document.createElement('span');
        notes.className = 'mod-sudoku-notes';
        notes.appendChild(noteFragment(state.notes[i]));
        cell.appendChild(notes);
      }

      let label = `第 ${r + 1} 行第 ${c + 1} 列`;
      if (given) label += `，题目数字 ${value}`;
      else if (value) label += wrong ? `，已填 ${value}，有误` : `，已填 ${value}`;
      else if (state.notes[i]) {
        const digits = [];
        for (let d = 1; d <= 9; d += 1) if (state.notes[i] & (1 << d)) digits.push(d);
        label += `，笔记 ${digits.join('、')}`;
      } else {
        label += '，空格';
      }
      cell.setAttribute('aria-label', label);
      cell.setAttribute('aria-selected', i === selected ? 'true' : 'false');
      cell.setAttribute('aria-readonly', isLocked(i) ? 'true' : 'false');
    }
  }

  function correctValueForClass(index) {
    return !isGiven(index) && isCorrectValue(index);
  }

  function updateControls() {
    $$('[data-mode]').forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.mode === state.mode ? 'true' : 'false');
    });
    $$('[data-difficulty]').forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.difficulty === state.difficulty ? 'true' : 'false');
    });

    const active = !state.paused && !state.won;
    const noteLabel = $('[data-bind="note-state"]');
    if (els.noteButton) {
      els.noteButton.setAttribute('aria-pressed', state.noteMode ? 'true' : 'false');
      els.noteButton.classList.toggle('is-active', state.noteMode);
      els.noteButton.setAttribute('aria-label', state.noteMode ? '笔记模式已开启，点击关闭' : '笔记模式已关闭，点击开启');
      if (noteLabel) noteLabel.textContent = state.noteMode ? 'ON' : 'OFF';
    }
    if (els.undoButton) {
      els.undoButton.disabled = !active || state.undoStack.length === 0;
    }
    if (els.hintButton) {
      const remaining = Math.max(0, MAX_HINTS - state.hintsUsed);
      els.hintButton.disabled = !active || remaining <= 0;
      const count = $('[data-bind="hint-count"]');
      if (count) count.textContent = `${remaining}/${MAX_HINTS}`;
    }
    if (els.pauseButton) {
      els.pauseButton.disabled = state.won;
      const pauseLabel = $('[data-bind="pause-label"]');
      if (pauseLabel) pauseLabel.textContent = state.paused ? '继续' : '暂停';
      els.pauseButton.classList.toggle('is-resume', state.paused);
      els.pauseButton.setAttribute('aria-label', state.paused ? '继续本局' : '暂停本局');
      const pauseIcon = $('.mod-sudoku-action-icon-pause');
      const playIcon = $('.mod-sudoku-action-icon-play');
      if (pauseIcon) pauseIcon.hidden = state.paused;
      if (playIcon) playIcon.hidden = !state.paused;
    }
    $$('[data-action="erase"]').forEach((button) => {
      button.disabled = !active || state.selected < 0 || isLocked(state.selected) || (state.grid[state.selected] === 0 && state.notes[state.selected] === 0);
    });
    $$('[data-digit]').forEach((button) => {
      button.disabled = !active;
    });

    // Sound button reflects persisted preference.
    if (els.soundButton) {
      const on = records.sound !== false;
      els.soundButton.setAttribute('aria-pressed', on ? 'true' : 'false');
      els.soundButton.setAttribute('aria-label', on ? '关闭游戏提示音' : '开启游戏提示音');
      els.soundButton.title = on ? '关闭游戏提示音' : '开启游戏提示音';
      const label = $('[data-bind="sound-label"]');
      if (label) label.textContent = on ? '音效 开' : '音效 关';
    }

    // Overlays.
    if (els.pauseOverlay) els.pauseOverlay.hidden = !state.paused;
    if (els.winOverlay) els.winOverlay.hidden = !(state.won && !state.winOverlayDismissed);
    els.board.classList.toggle('is-paused', state.paused);
    els.board.classList.toggle('is-won', state.won);
  }

  function updateStats() {
    let filled = 0;
    const remaining = { 1: 9, 2: 9, 3: 9, 4: 9, 5: 9, 6: 9, 7: 9, 8: 9, 9: 9 };
    for (let i = 0; i < CELL_COUNT; i += 1) {
      if (state.grid[i] === 0) continue;
      filled += 1;
      if (state.grid[i] === state.solution[i]) {
        remaining[state.grid[i]] -= 1;
      }
    }
    $$('[data-bind="time"]').forEach((node) => { node.textContent = formatTime(state.elapsedMs); });
    $$('[data-bind="mistakes"]').forEach((node) => { node.textContent = String(state.mistakes); });
    $$('[data-bind="hints"]').forEach((node) => { node.textContent = String(state.hintsUsed); });
    $$('[data-bind="progress-short"]').forEach((node) => { node.textContent = `${filled}/81`; });
    $$('[data-bind="progress-long"]').forEach((node) => { node.textContent = `${filled} / 81`; });
    const record = currentRecord();
    const bestText = record.bestMs > 0 ? formatTime(record.bestMs) : '—';
    $$('[data-bind="best"]').forEach((node) => { node.textContent = bestText; });
    if (els.progressFill) {
      els.progressFill.style.width = `${Math.round((filled / CELL_COUNT) * 100)}%`;
    }
    for (let d = 1; d <= 9; d += 1) {
      const count = Math.max(0, remaining[d]);
      const countNode = $(`[data-pad-count="${d}"]`);
      if (countNode) {
        countNode.textContent = String(count);
        countNode.closest('.mod-sudoku-key')?.classList.toggle('is-dim', count === 0);
      }
      const key = $(`.mod-sudoku-key[data-digit="${d}"]`);
      if (key) key.classList.toggle('is-dim', count === 0);
    }
  }

  function updateStatusTag() {
    $$('[data-bind="status-tag"]').forEach((node) => {
      node.textContent = state.won ? 'SOLVED' : state.paused ? 'PAUSED' : 'IN PROGRESS';
    });
  }

  function renderAll() {
    updateBoard();
    updateStats();
    updateControls();
    updateStatusTag();
  }

  /* --------------------------- selection / moves --------------------------- */
  function selectCell(index) {
    if (index < 0 || index >= CELL_COUNT || state.paused || state.won) return;
    state.selected = index;
    updateBoard();
    updateControls();
  }

  function pushUndo() {
    // Mistakes and hint usage stay monotonic: undo only rewinds the board.
    state.undoStack.push({
      grid: state.grid.slice(),
      notes: state.notes.slice(),
      hinted: state.hinted.slice()
    });
    if (state.undoStack.length > 200) state.undoStack.shift();
  }

  function peersOf(index) {
    const r = rowOf(index);
    const c = colOf(index);
    const b = boxOf(r, c);
    const list = [];
    for (let i = 0; i < CELL_COUNT; i += 1) {
      if (i === index) continue;
      const rr = rowOf(i);
      const cc = colOf(i);
      let peer = rr === r || cc === c || boxOf(rr, cc) === b;
      if (!peer && state.mode === 'diagonal') {
        if (r === c && rr === cc) peer = true;
        if (r + c === 8 && rr + cc === 8) peer = true;
      }
      if (peer) list.push(i);
    }
    return list;
  }

  function clearPeerNotes(index, digit) {
    const bit = 1 << digit;
    for (const peer of peersOf(index)) {
      if (state.notes[peer] & bit) state.notes[peer] &= ~bit;
    }
  }

  function enterDigit(digit) {
    if (state.paused || state.won || state.selected < 0) return;
    const index = state.selected;
    if (isLocked(index)) return;
    const current = state.grid[index];

    if (state.noteMode) {
      if (current !== 0) return;
      const bit = 1 << digit;
      pushUndo();
      state.notes[index] ^= bit;
      state.selected = index;
      sfx.note();
      saveState();
      renderAll();
      return;
    }

    if (current === digit) return;
    pushUndo();
    state.notes[index] = 0;
    state.grid[index] = digit;
    if (digit === state.solution[index]) {
      state.hinted[index] = false;
      clearPeerNotes(index, digit);
      state.selected = index;
      sfx.place();
      checkWin();
    } else {
      state.mistakes += 1;
      state.selected = index;
      sfx.error();
    }
    saveState();
    renderAll();
  }

  function eraseSelected() {
    if (state.paused || state.won || state.selected < 0) return;
    const index = state.selected;
    if (isLocked(index)) return;
    if (state.grid[index] === 0 && state.notes[index] === 0) return;
    pushUndo();
    state.grid[index] = 0;
    state.notes[index] = 0;
    state.hinted[index] = false;
    sfx.erase();
    saveState();
    renderAll();
  }

  function undo() {
    if (state.paused || state.won) return;
    const snapshot = state.undoStack.pop();
    if (!snapshot) return;
    state.grid = snapshot.grid;
    state.notes = snapshot.notes;
    state.hinted = snapshot.hinted;
    sfx.erase();
    saveState();
    renderAll();
  }

  function useHint() {
    if (state.paused || state.won || state.hintsUsed >= MAX_HINTS) return;
    let target = -1;
    if (state.selected >= 0 && !isGiven(state.selected) && !isCorrectValue(state.selected)) {
      target = state.selected;
    } else {
      for (let i = 0; i < CELL_COUNT; i += 1) {
        if (!isGiven(i) && !isCorrectValue(i)) { target = i; break; }
      }
    }
    if (target < 0) return;
    pushUndo();
    const digit = state.solution[target];
    state.grid[target] = digit;
    state.notes[target] = 0;
    state.hinted[target] = true;
    state.hintsUsed += 1;
    state.selected = target;
    clearPeerNotes(target, digit);
    sfx.hint();
    checkWin();
    saveState();
    renderAll();
  }

  function toggleNoteMode() {
    if (state.paused || state.won) return;
    state.noteMode = !state.noteMode;
    updateControls();
  }

  function checkWin() {
    for (let i = 0; i < CELL_COUNT; i += 1) {
      if (state.grid[i] !== state.solution[i]) return false;
    }
    finishWin();
    return true;
  }

  function finishWin() {
    finalizeElapsed();
    stopTimer();
    state.won = true;
    state.paused = false;
    state.winOverlayDismissed = false;
    state.selected = -1;

    const key = recordKey();
    const record = records.best[key] || { bestMs: 0, bestMistakes: 0, plays: 0 };
    const time = Math.max(1, Math.round(state.elapsedMs));
    const isRecord = record.bestMs === 0
      || time < record.bestMs
      || (time === record.bestMs && state.mistakes < record.bestMistakes);
    records.best[key] = {
      bestMs: isRecord ? time : record.bestMs,
      bestMistakes: isRecord ? state.mistakes : (record.bestMs === 0 ? state.mistakes : record.bestMistakes),
      plays: (record.plays || 0) + 1
    };
    state.winIsRecord = isRecord;
    records.lastMode = state.mode;
    records.lastDifficulty = state.difficulty;
    saveRecords();
    saveState();

    const best = records.best[key];
    if (els.winTime) els.winTime.textContent = formatTime(time);
    if (els.winMistakes) els.winMistakes.textContent = String(state.mistakes);
    if (els.winHints) els.winHints.textContent = String(state.hintsUsed);
    if (els.winBest) els.winBest.textContent = formatTime(best.bestMs);
    if (els.winKicker) els.winKicker.textContent = isRecord ? 'NEW RECORD // 新纪录' : 'PUZZLE SOLVED // 完成';
    if (els.winTitle) {
      els.winTitle.textContent = isRecord ? '逻辑闭合 · 新纪录' : '逻辑闭合';
    }
    if (els.winCopy) {
      const modeText = state.mode === 'diagonal' ? '异变 · 对角线' : '经典模式';
      els.winCopy.textContent = `${modeText} · ${DIFFICULTY_META[state.difficulty].label}，81 格全部归位。`;
    }
    sfx.win();
  }

  /* --------------------------- pause / new puzzle --------------------------- */
  function setPaused(next, options = {}) {
    if (state.won) return false;
    const wanted = Boolean(next);
    if (state.paused === wanted) return state.paused;
    if (wanted) {
      finalizeElapsed();
      state.paused = true;
      stopTimer();
      saveState();
    } else {
      state.paused = false;
      state.lastTick = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (!state.won) startTimer();
    }
    if (!options.silent) {
      renderAll();
    }
    return state.paused;
  }

  function togglePause() {
    if (state.won) return;
    if (state.paused) setPaused(false);
    else setPaused(true);
  }

  function startNewPuzzle(options = {}) {
    const { mode = state.mode, difficulty = state.difficulty, silent = false } = options;
    if (state.generating) return;
    state.generating = true;
    stopTimer();
    try {
      const generated = generatePuzzle({ mode, difficulty });
      state.mode = generated.mode;
      state.difficulty = generated.difficulty;
      state.puzzle = generated.puzzle.slice();
      state.solution = generated.solution.slice();
      state.grid = generated.puzzle.slice();
      state.notes = new Array(CELL_COUNT).fill(0);
      state.hinted = new Array(CELL_COUNT).fill(false);
      state.selected = -1;
      for (let i = 0; i < CELL_COUNT; i += 1) {
        if (state.puzzle[i] === 0) { state.selected = i; break; }
      }
      state.noteMode = false;
      state.paused = false;
      state.won = false;
      state.winOverlayDismissed = false;
      state.winIsRecord = false;
      state.mistakes = 0;
      state.hintsUsed = 0;
      state.elapsedMs = 0;
      state.lastTick = 0;
      state.undoStack = [];
      records.lastMode = state.mode;
      records.lastDifficulty = state.difficulty;
      saveRecords();
      buildBoard();
      renderAll();
      saveState();
      startTimer();
      if (!silent) sfx.start();
    } finally {
      state.generating = false;
    }
  }

  function restoreOrStart() {
    if (saved && !saved.won) {
      state.mode = saved.mode;
      state.difficulty = saved.difficulty;
      state.puzzle = saved.puzzle.slice();
      state.solution = saved.solution.slice();
      state.grid = saved.grid.slice();
      state.notes = saved.notes.slice();
      state.hinted = saved.hinted.slice();
      state.mistakes = saved.mistakes;
      state.hintsUsed = saved.hintsUsed;
      state.elapsedMs = saved.elapsedMs;
      state.selected = -1;
      for (let i = 0; i < CELL_COUNT; i += 1) {
        if (!isGiven(i) && !isCorrectValue(i)) { state.selected = i; break; }
      }
      if (state.selected < 0) {
        for (let i = 0; i < CELL_COUNT; i += 1) if (!isGiven(i)) { state.selected = i; break; }
      }
      records.lastMode = state.mode;
      records.lastDifficulty = state.difficulty;
      saveRecords();
      buildBoard();
      renderAll();
      startTimer();
    } else {
      startNewPuzzle({ mode: state.mode, difficulty: state.difficulty, silent: true });
    }
  }

  /* ----------------------------- confirm dialog ----------------------------- */
  function openConfirm({ kicker = 'PUZZLE_IN_PROGRESS // CONFIRM', heading, copy, confirmLabel = '放弃并继续', action }) {
    const resumeAfterCancel = !state.paused && !state.won;
    if (resumeAfterCancel) setPaused(true, { silent: true });
    pendingDialog = { action, resumeAfterCancel };

    if (!els.dialog || typeof els.dialog.showModal !== 'function') {
      const accepted = window.confirm(`${heading}\n${copy}`);
      pendingDialog = null;
      if (accepted) {
        action();
      } else if (resumeAfterCancel) {
        setPaused(false);
      }
      return;
    }
    if (els.dialogKicker) els.dialogKicker.textContent = kicker;
    if (els.dialogTitle) els.dialogTitle.textContent = heading;
    if (els.dialogCopy) els.dialogCopy.textContent = copy;
    if (els.dialogConfirm) els.dialogConfirm.textContent = confirmLabel;
    els.dialog.returnValue = 'cancel';
    renderAll();
    if (!els.dialog.open) els.dialog.showModal();
  }

  function handleDialogClose() {
    const pending = pendingDialog;
    pendingDialog = null;
    if (!pending) return;
    if (els.dialog?.returnValue === 'confirm') {
      pending.action();
    } else if (pending.resumeAfterCancel) {
      setPaused(false);
    } else {
      renderAll();
    }
  }

  function needsProgressConfirm() {
    return !state.won && hasProgress();
  }

  function requestMode(mode) {
    if (!MODES.includes(mode) || mode === state.mode) return;
    const apply = () => {
      setPaused(false, { silent: true });
      stopTimer();
      state.paused = false;
      startNewPuzzle({ mode, difficulty: state.difficulty });
    };
    if (needsProgressConfirm() || state.paused) {
      openConfirm({
        kicker: 'MODE_SWITCH // CONFIRM',
        heading: '切换模式会重开新题',
        copy: '当前进度会清空，并按新模式生成一道唯一解题目。',
        confirmLabel: '重开并切换',
        action: apply
      });
      return;
    }
    apply();
  }

  function requestDifficulty(difficulty) {
    if (!DIFFICULTIES.includes(difficulty) || difficulty === state.difficulty) return;
    const apply = () => {
      setPaused(false, { silent: true });
      stopTimer();
      state.paused = false;
      startNewPuzzle({ mode: state.mode, difficulty });
    };
    if (needsProgressConfirm() || state.paused) {
      openConfirm({
        kicker: 'DIFFICULTY_SWITCH // CONFIRM',
        heading: '切换难度会重开新题',
        copy: '当前进度会清空，并按新难度生成一道唯一解题目。',
        confirmLabel: '重开并切换',
        action: apply
      });
      return;
    }
    apply();
  }

  function requestNewGame() {
    const apply = () => {
      setPaused(false, { silent: true });
      stopTimer();
      state.paused = false;
      startNewPuzzle({ mode: state.mode, difficulty: state.difficulty });
    };
    if (!state.won && hasProgress()) {
      openConfirm({
        kicker: 'NEW_PUZZLE // CONFIRM',
        heading: '要重新开一局吗？',
        copy: '当前进度、计时与撤销记录会清空，按当前模式和难度生成新题。',
        confirmLabel: '重开新局',
        action: apply
      });
      return;
    }
    apply();
  }

  /* ------------------------------ events ------------------------------ */
  const onBoardClick = (event) => {
    const cell = event.target.closest('[data-cell]');
    if (!cell) return;
    selectCell(Number(cell.dataset.cell));
  };
  els.board.addEventListener('click', onBoardClick, { signal });

  root.addEventListener('click', (event) => {
    const modeButton = event.target.closest('[data-mode]');
    if (modeButton) {
      requestMode(modeButton.dataset.mode);
      return;
    }
    const diffButton = event.target.closest('[data-difficulty]');
    if (diffButton) {
      requestDifficulty(diffButton.dataset.difficulty);
      return;
    }
    const digitButton = event.target.closest('[data-digit]');
    if (digitButton) {
      if (digitButton.disabled) return;
      enterDigit(Number(digitButton.dataset.digit));
      return;
    }
    const actionButton = event.target.closest('[data-action]');
    if (!actionButton) return;
    if (actionButton.disabled) return;
    const action = actionButton.dataset.action;
    if (action === 'erase') eraseSelected();
    else if (action === 'note') toggleNoteMode();
    else if (action === 'undo') undo();
    else if (action === 'hint') useHint();
    else if (action === 'pause') togglePause();
    else if (action === 'resume') setPaused(false);
    else if (action === 'new-game') requestNewGame();
    else if (action === 'win-again') startNewPuzzle({ mode: state.mode, difficulty: state.difficulty });
    else if (action === 'win-view') {
      state.winOverlayDismissed = true;
      updateControls();
    } else if (action === 'sound') {
      records.sound = records.sound === false;
      saveRecords();
      updateControls();
      if (records.sound) sfx.note();
    }
  }, { signal });

  if (els.dialog) {
    els.dialog.addEventListener('close', handleDialogClose, { signal });
    els.dialog.addEventListener('cancel', () => {
      els.dialog.returnValue = 'cancel';
    }, { signal });
  }

  const onKeyDown = (event) => {
    if (state.disposed || disposed) return;
    if (els.dialog?.open) return;
    const target = event.target;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      if (state.won || state.paused) return;
      event.preventDefault();
      if (state.selected < 0) { selectCell(0); return; }
      const r = rowOf(state.selected);
      const c = colOf(state.selected);
      let nr = r;
      let nc = c;
      if (event.key === 'ArrowUp') nr = (r + 8) % 9;
      else if (event.key === 'ArrowDown') nr = (r + 1) % 9;
      else if (event.key === 'ArrowLeft') nc = (c + 8) % 9;
      else nc = (c + 1) % 9;
      selectCell(nr * 9 + nc);
      return;
    }
    if (/^[1-9]$/.test(event.key)) {
      event.preventDefault();
      enterDigit(Number(event.key));
      return;
    }
    if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
      event.preventDefault();
      eraseSelected();
      return;
    }
    const lower = event.key.toLowerCase();
    if (lower === 'n') { event.preventDefault(); toggleNoteMode(); }
    else if (lower === 'z') { event.preventDefault(); undo(); }
    else if (lower === 'h') { event.preventDefault(); useHint(); }
    else if (lower === 'p') { event.preventDefault(); togglePause(); }
  };
  window.addEventListener('keydown', onKeyDown, { signal });

  const onVisibilityChange = () => {
    if (document.hidden) {
      if (!state.paused && !state.won) {
        finalizeElapsed();
        setPaused(true);
      }
      saveState();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange, { signal });

  const onPageHide = () => {
    if (!state.won) finalizeElapsed();
    saveState();
  };
  window.addEventListener('pagehide', onPageHide, { signal });

  /* ------------------------------ lifecycle ------------------------------ */
  restoreOrStart();

  function isInProgress() {
    return !state.won && hasProgress();
  }

  function suspend() {
    if (state.paused || state.won || !isInProgress()) return false;
    finalizeElapsed();
    setPaused(true);
    return true;
  }

  function resume() {
    if (state.paused && !state.won) setPaused(false);
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    state.disposed = true;
    finalizeElapsed();
    saveState();
    stopTimer();
    controller.abort();
    closeAudio();
    if (els.dialog?.open) {
      try { els.dialog.close('dispose'); } catch (error) { /* ignore */ }
    }
    root.replaceChildren();
  }

  cleanup.isInProgress = isInProgress;
  cleanup.suspend = suspend;
  cleanup.resume = resume;
  cleanup.getState = () => ({
    mode: state.mode,
    difficulty: state.difficulty,
    won: state.won,
    paused: state.paused,
    mistakes: state.mistakes,
    hintsUsed: state.hintsUsed,
    elapsedMs: Math.round(state.elapsedMs),
    filled: state.grid.filter((value) => value !== 0).length
  });
  return cleanup;
}

export default { id, title, status, mount, generatePuzzle, countSolutions };