import { initModeIndicator } from '../../shared/mode-indicator.js';
import { readJSON, readNumber, writeJSON, writeNumber } from '../../shared/storage.js';

export const id = 'number-merge';
export const title = '霓虹 2048';
export const status = 'available';

const SIZE = 4;
const WIN_VALUE = 2048;
const BEST_KEY = 'mod-number-merge-best';
const MUTANT_BEST_KEY = 'mod-number-merge-best-mutant';
const MODE_KEY = 'mod-number-merge-mode-v1';
const WILDCARD_EVERY = 7;
const MAX_WILDCARDS = 2;
const CHAIN_BONUS_STEP = 0.25;
const ANIM_MS = 120;
const SWIPE_THRESHOLD = 24;
const VIEWPORT_FIT_GAP = 10;
const MAX_GRID_WIDTH = 500;
const MIN_GRID_WIDTH = 170;
const TIGHT_GRID_WIDTH = 272;
const MODES = Object.freeze(['classic', 'mutant']);
const MODE_LABELS = Object.freeze({
  classic: '经典',
  mutant: '异变'
});

const DIRECTIONS = Object.freeze({
  up: Object.freeze({ dr: -1, dc: 0, name: 'up' }),
  down: Object.freeze({ dr: 1, dc: 0, name: 'down' }),
  left: Object.freeze({ dr: 0, dc: -1, name: 'left' }),
  right: Object.freeze({ dr: 0, dc: 1, name: 'right' })
});

const KEY_DIRECTIONS = Object.freeze({
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right'
});

const STATE_LABELS = Object.freeze({
  idle: '待机',
  active: '运行中',
  won: '已达成',
  over: '已结束'
});

function buildCellsMarkup() {
  return Array.from({ length: SIZE * SIZE }, () => '<span class="mod-number-merge-cell"></span>').join('');
}

const TEMPLATE = `
  <div class="mod-number-merge-root arc-cabinet" data-arc="number-merge">
    <div class="mod-number-merge-layout">
      <section class="mod-number-merge-board" aria-label="2048 游戏区域">
        <header class="mod-number-merge-board-head arc-plate arc-plate--window arc-marquee">
          <div class="mod-number-merge-ident">
            <span class="mod-number-merge-ident-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <rect x="3.2" y="3.2" width="7.4" height="7.4" rx="1.8" stroke="currentColor" stroke-width="1.5"/>
                <rect x="13.4" y="3.2" width="7.4" height="7.4" rx="1.8" stroke="currentColor" stroke-width="1.5"/>
                <rect x="3.2" y="13.4" width="7.4" height="7.4" rx="1.8" stroke="currentColor" stroke-width="1.5"/>
                <path d="M14.4 18.6h3.2a1.6 1.6 0 0 0 0-3.2h-2a1.6 1.6 0 0 1 0-3.2h3.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
              </svg>
            </span>
            <div class="mod-number-merge-ident-copy">
              <p class="mod-number-merge-code">PUZZLE_002 // GRID_4x4</p>
              <p class="mod-number-merge-name">MERGE_2048.EXE</p>
            </div>
          </div>

          <div class="mod-number-merge-status" data-state="idle">
            <span class="mod-number-merge-status-dot" aria-hidden="true"></span>
            <span class="mod-number-merge-status-label">待机</span>
          </div>
        </header>

        <dl class="mod-number-merge-scores arc-plate arc-plate--window arc-hud" aria-label="本局数据">
          <div class="mod-number-merge-score mod-number-merge-score--primary">
            <dt class="mod-number-merge-score-label">SCORE</dt>
            <dd class="mod-number-merge-score-cell"><span class="mod-number-merge-score-value" id="mod-number-merge-score">0</span></dd>
          </div>
          <div class="mod-number-merge-score mod-number-merge-score--best">
            <dt class="mod-number-merge-score-label">BEST</dt>
            <dd class="mod-number-merge-score-cell"><span class="mod-number-merge-score-value" id="mod-number-merge-best">0</span></dd>
          </div>
          <div class="mod-number-merge-score">
            <dt class="mod-number-merge-score-label">MOVES</dt>
            <dd class="mod-number-merge-score-cell"><span class="mod-number-merge-score-value" id="mod-number-merge-moves">0</span></dd>
          </div>
          <div class="mod-number-merge-score">
            <dt class="mod-number-merge-score-label">TOP</dt>
            <dd class="mod-number-merge-score-cell"><span class="mod-number-merge-score-value" id="mod-number-merge-top">0</span></dd>
          </div>
        </dl>

        <div class="mod-number-merge-modebar arc-plate arc-plate--window arc-segbar" role="group" aria-label="游戏模式">
          <div class="mod-number-merge-mode-switch" role="group" aria-label="切换游戏模式">
            <span class="mod-number-merge-mode-indicator" aria-hidden="true"></span>
            <button class="mod-number-merge-mode-button" type="button" data-mode="classic" aria-pressed="true">经典</button>
            <button class="mod-number-merge-mode-button" type="button" data-mode="mutant" aria-pressed="false">异变</button>
          </div>
          <span class="mod-number-merge-mode-status" id="mod-number-merge-mode-status">经典规则 · 最高分独立</span>
        </div>

        <div class="mod-number-merge-stage arc-screen">
          <div class="mod-number-merge-grid" id="mod-number-merge-grid" role="img" aria-label="4×4 数字网格，使用方向键、WASD 或在棋盘上滑动来合并数字">
            <div class="mod-number-merge-cells" id="mod-number-merge-cells" aria-hidden="true">${buildCellsMarkup()}</div>
            <div class="mod-number-merge-tile-layer" id="mod-number-merge-tile-layer" aria-hidden="true"></div>
          </div>

          <div class="mod-number-merge-overlay mod-number-merge-overlay--ready" id="mod-number-merge-ready">
            <p class="mod-number-merge-overlay-code">SYSTEM_READY // GRID_4x4</p>
            <h3 class="mod-number-merge-overlay-title">接入数字网格</h3>
            <p class="mod-number-merge-overlay-mode" id="mod-number-merge-ready-mode">经典规则 · 最高分独立</p>
            <ul class="mod-number-merge-overlay-rules" aria-label="合成规则">
              <li class="mod-number-merge-rule mod-number-merge-overlay-rule">
                <span class="mod-number-merge-rule-index" aria-hidden="true">01</span>
                <span>滑动让所有方块同向移动，相同数字相撞合并，每块每回合只合并一次。</span>
              </li>
              <li class="mod-number-merge-rule mod-number-merge-overlay-rule">
                <span class="mod-number-merge-rule-index" aria-hidden="true">02</span>
                <span>每次有效移动后出现一个新方块；合成 <strong class="mod-number-merge-strong">2048</strong> 即达成目标，仍可继续挑战。</span>
              </li>
              <li class="mod-number-merge-rule mod-number-merge-rule--mutant mod-number-merge-overlay-rule">
                <span class="mod-number-merge-rule-index" aria-hidden="true">03</span>
                <span>异变：每 7 步生成一个百搭块（最多 2 个），可与任意数字合并，结果 ×2。</span>
              </li>
              <li class="mod-number-merge-rule mod-number-merge-rule--mutant mod-number-merge-overlay-rule">
                <span class="mod-number-merge-rule-index" aria-hidden="true">04</span>
                <span>异变：一步合成 2 次及以上触发连锁加成，按合并总分的 25% ×（连锁数 - 1）额外加分。</span>
              </li>
            </ul>
            <button class="arc-key arc-key--primary mod-number-merge-button mod-number-merge-button--primary" id="mod-number-merge-start" type="button">
              启动 2048
              <svg class="mod-number-merge-button-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor"/>
              </svg>
            </button>
          </div>

          <div class="mod-number-merge-overlay mod-number-merge-overlay--win" id="mod-number-merge-win" role="dialog" aria-labelledby="mod-number-merge-win-title" hidden>
            <p class="mod-number-merge-overlay-code">TARGET_REACHED // 2048</p>
            <h3 class="mod-number-merge-overlay-title" id="mod-number-merge-win-title">2048 <span>已达成</span></h3>
            <p class="mod-number-merge-overlay-copy">核心已点亮。你可以继续挑战更高分数，或者开启新一局。</p>
            <div class="mod-number-merge-overlay-actions">
              <button class="arc-key arc-key--primary mod-number-merge-button mod-number-merge-button--primary" id="mod-number-merge-continue" type="button">继续挑战</button>
              <button class="arc-key mod-number-merge-button mod-number-merge-button--ghost" id="mod-number-merge-win-new" type="button">新游戏</button>
            </div>
          </div>

          <div class="mod-number-merge-overlay mod-number-merge-overlay--over" id="mod-number-merge-over" role="dialog" aria-labelledby="mod-number-merge-over-title" hidden>
            <p class="mod-number-merge-overlay-code">GRID_LOCKED // NO_MOVES</p>
            <h3 class="mod-number-merge-overlay-title" id="mod-number-merge-over-title">网格<span>已锁死</span></h3>
            <p class="mod-number-merge-overlay-copy" id="mod-number-merge-over-copy">没有可以移动的方块了。再来一局，或者撤销上一步。</p>
            <div class="mod-number-merge-overlay-actions">
              <button class="arc-key arc-key--primary mod-number-merge-button mod-number-merge-button--primary" id="mod-number-merge-retry" type="button">再来一局</button>
              <button class="arc-key mod-number-merge-button mod-number-merge-button--ghost" id="mod-number-merge-over-undo" type="button">撤销一步</button>
            </div>
          </div>
        </div>
      </section>

      <aside class="mod-number-merge-aside">
        <section class="mod-number-merge-panel mod-number-merge-panel--controls arc-plate arc-deck" aria-labelledby="mod-number-merge-controls-title">
          <div class="mod-number-merge-panel-head">
            <h3 class="mod-number-merge-panel-title" id="mod-number-merge-controls-title">CONTROL_DECK</h3>
            <span class="mod-number-merge-panel-note">指令面板</span>
          </div>
          <div class="mod-number-merge-actions">
            <button class="arc-key arc-key--primary mod-number-merge-button mod-number-merge-button--primary mod-number-merge-button--compact" id="mod-number-merge-new" type="button">
              <svg class="mod-number-merge-button-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 12a7 7 0 1 0 2.2-5.1M5 5v4.2h4.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              新游戏
            </button>
            <button class="arc-key mod-number-merge-button mod-number-merge-button--ghost mod-number-merge-button--compact" id="mod-number-merge-undo" type="button" disabled>
              <svg class="mod-number-merge-button-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M9 7 4.5 11.5 9 16M5 11.5h8.5a5 5 0 0 1 0 10H11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              撤销一步
            </button>
          </div>
          <p class="mod-number-merge-panel-copy">方向键 / WASD 移动方块<br>手机可直接在棋盘上滑动，最高分会保存在本机。</p>
        </section>

        <section class="mod-number-merge-panel arc-plate arc-deck arc-brief" aria-labelledby="mod-number-merge-rules-title">
          <div class="mod-number-merge-panel-head">
            <h3 class="mod-number-merge-panel-title" id="mod-number-merge-rules-title">MISSION_BRIEF</h3>
            <span class="mod-number-merge-panel-note">合成规则</span>
          </div>
          <ul class="mod-number-merge-rules-list">
            <li class="mod-number-merge-rule">
              <span class="mod-number-merge-rule-index" aria-hidden="true">01</span>
              <span>每次滑动，所有方块都会朝同一个方向移动，直到被边界或其他方块挡住。</span>
            </li>
            <li class="mod-number-merge-rule">
              <span class="mod-number-merge-rule-index" aria-hidden="true">02</span>
              <span>两个相同数字相撞会合并成它们的和，每个方块每回合只参与一次合并。</span>
            </li>
            <li class="mod-number-merge-rule">
              <span class="mod-number-merge-rule-index" aria-hidden="true">03</span>
              <span>每次有效移动后会出现一个新方块。合成 <strong class="mod-number-merge-strong">2048</strong> 即达成目标，之后仍可继续挑战。</span>
            </li>
            <li class="mod-number-merge-rule mod-number-merge-rule--mutant" data-mode-only="mutant">
              <span class="mod-number-merge-rule-index" aria-hidden="true">04</span>
              <span>异变：每 7 步会生成一个霓虹百搭块（场上最多 2 个）。它可以和任意数字合并，结果取数字方 ×2。</span>
            </li>
            <li class="mod-number-merge-rule mod-number-merge-rule--mutant" data-mode-only="mutant">
              <span class="mod-number-merge-rule-index" aria-hidden="true">05</span>
              <span>异变：一步内合成 2 次及以上触发连锁加成，按合并总分的 25% ×（连锁数 - 1）额外加分；异变最高分单独记录。</span>
            </li>
          </ul>
          <div class="mod-number-merge-target" aria-label="目标方块 2048">
            <span class="mod-number-merge-target-label">TARGET_CORE</span>
            <span class="mod-number-merge-target-chip">2048</span>
          </div>
        </section>
      </aside>
    </div>

    <p class="mod-number-merge-sr-only" id="mod-number-merge-announcement" aria-live="polite"></p>

    <dialog class="mod-number-merge-dialog" id="mod-number-merge-mode-dialog" aria-labelledby="mod-number-merge-mode-dialog-title" aria-describedby="mod-number-merge-mode-dialog-copy">
      <div class="mod-number-merge-dialog-shell">
        <p class="mod-number-merge-dialog-kicker">MODE_SWITCH // CONFIRM</p>
        <h2 class="mod-number-merge-dialog-title" id="mod-number-merge-mode-dialog-title">切换游戏模式？</h2>
        <p class="mod-number-merge-dialog-copy" id="mod-number-merge-mode-dialog-copy">当前对局进行中，切换后本局将结束并返回待机。</p>
        <div class="mod-number-merge-dialog-actions">
          <button class="arc-key mod-number-merge-button mod-number-merge-button--ghost" id="mod-number-merge-mode-cancel" type="button">继续本局</button>
          <button class="arc-key arc-key--primary mod-number-merge-button mod-number-merge-button--primary" id="mod-number-merge-mode-confirm" type="button">结束并切换</button>
        </div>
      </div>
    </dialog>

    <dialog class="mod-number-merge-dialog" id="mod-number-merge-restart-dialog" aria-labelledby="mod-number-merge-restart-dialog-title" aria-describedby="mod-number-merge-restart-dialog-copy">
      <div class="mod-number-merge-dialog-shell">
        <p class="mod-number-merge-dialog-kicker">RESTART // CONFIRM</p>
        <h2 class="mod-number-merge-dialog-title" id="mod-number-merge-restart-dialog-title">开始新游戏？</h2>
        <p class="mod-number-merge-dialog-copy" id="mod-number-merge-restart-dialog-copy">当前得分和步数会被清空，最高分不受影响。</p>
        <div class="mod-number-merge-dialog-actions">
          <button class="arc-key mod-number-merge-button mod-number-merge-button--ghost" id="mod-number-merge-restart-cancel" type="button">继续本局</button>
          <button class="arc-key arc-key--primary mod-number-merge-button mod-number-merge-button--primary" id="mod-number-merge-restart-confirm" type="button">开始新游戏</button>
        </div>
      </div>
    </dialog>
  </div>
`;

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const $ = (selector) => container.querySelector(selector);
  const elements = {
    root: $('.mod-number-merge-root'),
    layout: $('.mod-number-merge-layout'),
    board: $('.mod-number-merge-board'),
    aside: $('.mod-number-merge-aside'),
    controlPanel: $('.mod-number-merge-panel--controls'),
    grid: $('#mod-number-merge-grid'),
    stage: $('.mod-number-merge-stage'),
    cells: $('#mod-number-merge-cells'),
    tileLayer: $('#mod-number-merge-tile-layer'),
    readyOverlay: $('#mod-number-merge-ready'),
    winOverlay: $('#mod-number-merge-win'),
    overOverlay: $('#mod-number-merge-over'),
    overCopy: $('#mod-number-merge-over-copy'),
    startButton: $('#mod-number-merge-start'),
    newButton: $('#mod-number-merge-new'),
    undoButton: $('#mod-number-merge-undo'),
    continueButton: $('#mod-number-merge-continue'),
    winNewButton: $('#mod-number-merge-win-new'),
    retryButton: $('#mod-number-merge-retry'),
    overUndoButton: $('#mod-number-merge-over-undo'),
    statusPill: $('.mod-number-merge-status'),
    statusLabel: $('.mod-number-merge-status-label'),
    readyMode: $('#mod-number-merge-ready-mode'),
    score: $('#mod-number-merge-score'),
    best: $('#mod-number-merge-best'),
    moves: $('#mod-number-merge-moves'),
    top: $('#mod-number-merge-top'),
    modeSwitch: $('.mod-number-merge-mode-switch'),
    modeIndicator: $('.mod-number-merge-mode-indicator'),
    modeButtons: Array.from(container.querySelectorAll('.mod-number-merge-mode-button')),
    modeStatus: $('#mod-number-merge-mode-status'),
    modeDialog: $('#mod-number-merge-mode-dialog'),
    modeDialogTitle: $('#mod-number-merge-mode-dialog-title'),
    modeDialogCopy: $('#mod-number-merge-mode-dialog-copy'),
    modeDialogCancel: $('#mod-number-merge-mode-cancel'),
    modeDialogConfirm: $('#mod-number-merge-mode-confirm'),
    restartDialog: $('#mod-number-merge-restart-dialog'),
    restartDialogCancel: $('#mod-number-merge-restart-cancel'),
    restartDialogConfirm: $('#mod-number-merge-restart-confirm'),
    announcement: $('#mod-number-merge-announcement')
  };

  if (!elements.grid || !elements.tileLayer) {
    container.innerHTML = '<p class="mod-number-merge-load-error" role="alert">当前浏览器环境不完整，无法启动 2048。</p>';
    return () => {
      // The router owns container removal so the leave transition keeps its last frame.
    };
  }

  const controller = new AbortController();
  const { signal } = controller;
  const timers = new Set();
  const tilesById = new Map();
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobileLayoutQuery = window.matchMedia('(max-width: 680px)');
  const desktopLayoutQuery = window.matchMedia('(min-width: 681px)');
  const shortLandscapeQuery = window.matchMedia('(orientation: landscape) and (max-height: 520px)');

  let disposed = false;
  let state = 'idle';
  let board = createEmptyBoard();
  let score = 0;
  let moves = 0;
  let mode = normalizeMode(readJSON(MODE_KEY, 'classic'));
  let bestByMode = {
    classic: Math.max(0, Math.floor(readNumber(BEST_KEY, 0))),
    mutant: Math.max(0, Math.floor(readNumber(MUTANT_BEST_KEY, 0)))
  };
  let bestScore = bestByMode[mode];
  let hasWon = false;
  let tileSequence = 0;
  let undoState = null;
  let animating = false;
  let moveTimer = 0;
  let undoTimer = 0;
  let undoAnimating = false;
  let undoGhosts = [];
  let swipeStart = null;
  let gridMetrics = { size: 0, gap: 0, cell: 0 };
  let resizeObserver = null;
  let fitFrame = 0;
  let lastChain = 0;
  let pendingMode = null;

  const modeIndicator = initModeIndicator({
    container: elements.modeSwitch,
    indicator: elements.modeIndicator,
    buttons: elements.modeButtons,
    signal
  });

  init();

  function init() {
    bindEvents();
    measureGrid();
    observeGrid();
    prepareIdleBoard();
  }

  function later(callback, delay) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (!disposed) callback();
    }, delay);
    timers.add(timer);
    return timer;
  }

  function bindEvents() {
    elements.startButton.addEventListener('click', startFromReady, { signal });
    elements.newButton.addEventListener('click', requestNewGame, { signal });
    elements.undoButton.addEventListener('click', undoMove, { signal });
    elements.continueButton.addEventListener('click', continueAfterWin, { signal });
    elements.winNewButton.addEventListener('click', () => startNewGame({ reveal: false }), { signal });
    elements.retryButton.addEventListener('click', () => startNewGame({ reveal: false }), { signal });
    elements.overUndoButton.addEventListener('click', undoMove, { signal });

    elements.modeButtons.forEach((button) => {
      button.addEventListener(
        'click',
        () => requestModeSwitch(button.dataset.mode),
        { signal }
      );
    });
    elements.modeDialogCancel.addEventListener('click', closeModeDialog, { signal });
    elements.modeDialogConfirm.addEventListener('click', confirmModeSwitch, { signal });
    elements.modeDialog.addEventListener('close', handleModeDialogClosed, { signal });
    elements.modeDialog.addEventListener(
      'click',
      (event) => {
        if (event.target === elements.modeDialog) closeModeDialog();
      },
      { signal }
    );
    elements.restartDialogCancel.addEventListener('click', closeRestartDialog, { signal });
    elements.restartDialogConfirm.addEventListener('click', confirmRestartGame, { signal });
    elements.restartDialog.addEventListener(
      'click',
      (event) => {
        if (event.target === elements.restartDialog) closeRestartDialog();
      },
      { signal }
    );

    elements.grid.addEventListener('pointerdown', handlePointerDown, { signal });
    elements.grid.addEventListener('pointerup', handlePointerUp, { signal });
    elements.grid.addEventListener('pointercancel', clearSwipe, { signal });
    elements.grid.addEventListener('lostpointercapture', clearSwipe, { signal });

    document.addEventListener('keydown', handleKeyDown, { signal });
    window.addEventListener('resize', scheduleViewportFit, { signal });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleViewportFit, { signal });
    }

    mobileLayoutQuery.addEventListener(
      'change',
      () => {
        fitBoardToViewport();
        if (state !== 'idle') alignPlayfield('auto');
      },
      { signal }
    );

    desktopLayoutQuery.addEventListener(
      'change',
      () => {
        fitBoardToViewport();
        if (state !== 'idle') alignPlayfield('auto');
      },
      { signal }
    );
  }

  function createEmptyBoard() {
    return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  }

  function prepareIdleBoard() {
    board = createEmptyBoard();
    score = 0;
    moves = 0;
    hasWon = false;
    tileSequence = 0;
    undoState = null;
    lastChain = 0;
    tilesById.clear();
    elements.tileLayer.replaceChildren();
    spawnRandomTile({ animate: false });
    spawnRandomTile({ animate: false });
    state = 'idle';
    fitBoardToViewport();
    renderHud();
    updateUI();
    updateModeUI();
  }

  function startFromReady() {
    if (state !== 'idle') return;
    state = 'active';
    updateUI();
    announce('游戏开始。使用方向键、WASD 或滑动棋盘移动方块。');
    revealPlayfield();
  }

  function requestNewGame() {
    if (disposed) return;
    // 只有进行中且已经走过步数才需要防误触确认；待机 / 0 步 / 已达成 / 已结束直接开新局
    if (state !== 'active' || moves <= 0) {
      startNewGame({ reveal: true });
      return;
    }
    if (elements.restartDialog.open) return;
    if (typeof elements.restartDialog.showModal === 'function') {
      elements.restartDialog.showModal();
    } else {
      elements.restartDialog.setAttribute('open', '');
    }
    later(() => elements.restartDialogCancel.focus({ preventScroll: true }), 30);
  }

  function closeRestartDialog() {
    if (typeof elements.restartDialog.close === 'function' && elements.restartDialog.open) {
      elements.restartDialog.close();
      return;
    }
    if (elements.restartDialog.hasAttribute('open')) {
      elements.restartDialog.removeAttribute('open');
      elements.newButton?.focus({ preventScroll: true });
    }
  }

  function confirmRestartGame() {
    if (disposed) return;
    closeRestartDialog();
    startNewGame({ reveal: true });
  }

  function startNewGame({ reveal = true } = {}) {
    if (disposed) return;
    cancelPendingMove();
    board = createEmptyBoard();
    score = 0;
    moves = 0;
    hasWon = false;
    tileSequence = 0;
    undoState = null;
    lastChain = 0;
    tilesById.clear();
    elements.tileLayer.replaceChildren();
    spawnRandomTile({ animate: false });
    spawnRandomTile({ animate: false });
    state = 'active';
    renderHud();
    updateUI();
    updateModeUI();
    announce('新游戏开始。');
    if (reveal) revealPlayfield();
  }

  function cancelPendingMove() {
    if (moveTimer) {
      window.clearTimeout(moveTimer);
      timers.delete(moveTimer);
      moveTimer = 0;
    }
    animating = false;
    finishUndoAnimation();
  }

  function finishUndoAnimation() {
    if (undoTimer) {
      window.clearTimeout(undoTimer);
      timers.delete(undoTimer);
      undoTimer = 0;
    }
    for (const tile of undoGhosts) tile.el?.remove();
    undoGhosts = [];
    undoAnimating = false;
  }

  function handleKeyDown(event) {
    if (disposed) return;
    if (elements.modeDialog.open || elements.restartDialog.open || pendingMode) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;

    const dirName = KEY_DIRECTIONS[event.code];
    if (!dirName) return;
    if (state !== 'active') return;

    event.preventDefault();
    if (!event.repeat) move(dirName);
  }

  function handlePointerDown(event) {
    if (state !== 'active' || animating || pendingMode || elements.modeDialog.open || elements.restartDialog.open || !event.isPrimary) return;
    if (event.target instanceof Element && event.target.closest('button')) return;

    swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    try {
      elements.grid.setPointerCapture(event.pointerId);
    } catch (error) {
      // Swipe still works without pointer capture.
    }
  }

  function handlePointerUp(event) {
    if (!swipeStart || event.pointerId !== swipeStart.id) return;
    const start = swipeStart;
    clearSwipe();

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < SWIPE_THRESHOLD) return;
    if (state !== 'active' || animating || pendingMode || elements.modeDialog.open || elements.restartDialog.open) return;

    const dirName =
      Math.abs(deltaX) > Math.abs(deltaY)
        ? deltaX > 0 ? 'right' : 'left'
        : deltaY > 0 ? 'down' : 'up';

    move(dirName);
  }

  function clearSwipe() {
    swipeStart = null;
  }

  function isTypingTarget(target) {
    return (
      target instanceof Element &&
      Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
    );
  }

  function getLineCoords(direction) {
    const lines = [];
    if (direction === 'left' || direction === 'right') {
      for (let r = 0; r < SIZE; r += 1) {
        const line = [];
        for (let i = 0; i < SIZE; i += 1) {
          line.push([r, direction === 'left' ? i : SIZE - 1 - i]);
        }
        lines.push(line);
      }
      return lines;
    }

    for (let c = 0; c < SIZE; c += 1) {
      const line = [];
      for (let i = 0; i < SIZE; i += 1) {
        line.push([direction === 'up' ? i : SIZE - 1 - i, c]);
      }
      lines.push(line);
    }
    return lines;
  }

  function move(direction) {
    if (
      state !== 'active' ||
      animating ||
      pendingMode ||
      elements.modeDialog.open ||
      elements.restartDialog.open ||
      !DIRECTIONS[direction]
    ) return false;
    if (undoAnimating) finishUndoAnimation();

    const snapshot = captureState();
    const newBoard = createEmptyBoard();
    const lineCoords = getLineCoords(direction);
    const removed = [];
    const merged = [];
    let moved = false;
    let mergedScore = 0;

    for (const row of board) {
      for (const tile of row) {
        if (!tile) continue;
        tile.mergeLocked = false;
        tile.pendingValue = 0;
        tile.pendingWild = false;
        tile.removedInto = null;
      }
    }

    for (const line of lineCoords) {
      const inLine = [];
      for (const [r, c] of line) {
        const tile = board[r][c];
        if (tile) inLine.push(tile);
      }
      if (!inLine.length) continue;

      const kept = [];
      for (const tile of inLine) {
        const last = kept[kept.length - 1];
        if (last && !last.mergeLocked && canTilesMerge(last, tile)) {
          last.mergeLocked = true;
          const numericSource = last.wild ? tile : last;
          last.pendingValue = Math.max(1, numericSource.value) * 2;
          last.pendingWild = false;
          tile.removedInto = last;
          removed.push(tile);
          merged.push(last);
          score += last.pendingValue;
          mergedScore += last.pendingValue;
          moved = true;
        } else {
          kept.push(tile);
        }
      }

      for (let index = 0; index < kept.length; index += 1) {
        const [r, c] = line[index];
        const tile = kept[index];
        if (tile.row !== r || tile.col !== c) moved = true;
        tile.targetRow = r;
        tile.targetCol = c;
        newBoard[r][c] = tile;
      }
    }

    if (!moved) {
      for (const row of board) {
        for (const tile of row) {
          if (!tile) continue;
          tile.mergeLocked = false;
          tile.pendingValue = 0;
          tile.pendingWild = false;
          tile.removedInto = null;
        }
      }
      return false;
    }

    for (const tile of removed) {
      const survivor = tile.removedInto;
      tile.targetRow = survivor.targetRow;
      tile.targetCol = survivor.targetCol;
    }

    snapshot.destinations = new Map();
    for (const row of board) {
      for (const tile of row) {
        if (!tile) continue;
        snapshot.destinations.set(tile.id, {
          row: tile.targetRow ?? tile.row,
          col: tile.targetCol ?? tile.col
        });
      }
    }

    undoState = snapshot;
    moves += 1;

    let chain = 0;
    let chainBonus = 0;
    if (mode === 'mutant' && merged.length >= 2) {
      chain = merged.length;
      chainBonus = Math.round(mergedScore * CHAIN_BONUS_STEP * (chain - 1));
      score += chainBonus;
    }
    lastChain = chain;

    if (score > bestByMode[mode]) {
      bestByMode[mode] = score;
      writeNumber(mode === 'mutant' ? MUTANT_BEST_KEY : BEST_KEY, bestByMode[mode]);
      bestScore = bestByMode[mode];
    }
    renderHud({ popScore: true });
    syncModeStatus(true);
    board = newBoard;

    for (const row of board) {
      for (const tile of row) {
        if (!tile) continue;
        tile.row = tile.targetRow;
        tile.col = tile.targetCol;
        positionTile(tile);
      }
    }
    for (const tile of removed) {
      tile.row = tile.targetRow;
      tile.col = tile.targetCol;
      if (tile.el) tile.el.style.zIndex = '1';
      positionTile(tile);
    }
    for (const tile of merged) {
      if (tile.el) tile.el.style.zIndex = '2';
    }

    const meta = { chain, chainBonus };
    if (prefersReducedMotion) {
      settleMove(removed, merged, meta);
    } else {
      animating = true;
      updateUI();
      moveTimer = later(() => {
        moveTimer = 0;
        settleMove(removed, merged, meta);
      }, ANIM_MS);
    }
    return true;
  }

  function settleMove(removed, merged, meta = {}) {
    for (const tile of removed) {
      if (tile.el) tile.el.remove();
      tilesById.delete(tile.id);
    }

    for (const tile of merged) {
      if (tile.pendingValue) {
        tile.value = tile.pendingValue;
        tile.wild = false;
        tile.pendingValue = 0;
        tile.pendingWild = false;
        updateTileValue(tile);
        pulseTile(tile);
      }
      tile.mergeLocked = false;
    }
    if (merged.length) pulseStage();

    for (const row of board) {
      for (const tile of row) {
        if (!tile) continue;
        tile.mergeLocked = false;
        tile.pendingValue = 0;
        tile.pendingWild = false;
        tile.removedInto = null;
      }
    }

    animating = false;
    const shouldWild =
      mode === 'mutant' &&
      moves > 0 &&
      moves % WILDCARD_EVERY === 0 &&
      countWildcards() < MAX_WILDCARDS;
    const spawned = spawnRandomTile({ animate: true, forceWild: shouldWild });
    renderHud();

    const notices = [];
    if (meta.chain >= 2 && meta.chainBonus > 0) {
      notices.push(`${meta.chain} 连锁合并，连锁加成 +${meta.chainBonus} 分`);
    }
    if (spawned?.wild) notices.push('霓虹百搭块已生成');
    const noticeSuffix = notices.length ? ` ${notices.join('；')}。` : '';
    syncModeStatus(true);

    if (!hasWon && getMaxTile() >= WIN_VALUE) {
      hasWon = true;
      state = 'won';
      updateUI();
      announce(`恭喜达成 2048！可以继续挑战更高分数。${noticeSuffix}`);
      focusButton(elements.continueButton);
    } else if (!hasMoves()) {
      state = 'over';
      updateUI();
      announce(`没有可以移动的方块了。本局得分 ${score} 分。${noticeSuffix}`);
      focusButton(elements.retryButton);
    } else {
      updateUI();
      if (notices.length) announce(`${notices.join('；')}。`);
    }
  }

  function continueAfterWin() {
    if (state !== 'won') return;
    state = 'active';
    updateUI();
    if (!hasMoves()) {
      state = 'over';
      updateUI();
      announce('没有可以移动的方块了。');
      focusButton(elements.retryButton);
    } else {
      announce('继续挑战。');
    }
  }

  function undoMove() {
    if (!undoState || animating || state === 'idle' || state === 'won') return;
    cancelPendingMove();

    const snapshot = undoState;
    undoState = null;
    const snapshotIds = new Set();
    if (snapshot.ids) {
      for (const row of snapshot.ids) {
        for (const tileId of row) {
          if (tileId) snapshotIds.add(tileId);
        }
      }
    }
    const leavingTiles = [];
    for (const row of board) {
      for (const tile of row) {
        if (tile && !snapshotIds.has(tile.id)) leavingTiles.push(tile);
      }
    }

    board = createEmptyBoard();
    tilesById.clear();
    elements.tileLayer.replaceChildren();
    score = snapshot.score;
    moves = snapshot.moves;
    hasWon = snapshot.hasWon;
    lastChain = 0;

    const restoredTiles = [];
    let hasMotion = false;
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const cell = snapshot.grid[r][c];
        if (!cell) continue;
        const wild = typeof cell === 'object' && cell.wild === true;
        const value = wild ? 0 : cell;
        const destination = snapshot.ids?.[r]?.[c]
          ? snapshot.destinations?.get(snapshot.ids[r][c])
          : null;
        const startRow = destination ? destination.row : r;
        const startCol = destination ? destination.col : c;
        if (startRow !== r || startCol !== c) hasMotion = true;
        const tile = createTile(value, r, c, {
          animate: false,
          wild,
          startRow: prefersReducedMotion ? r : startRow,
          startCol: prefersReducedMotion ? c : startCol
        });
        board[r][c] = tile;
        restoredTiles.push(tile);
      }
    }

    state = 'active';
    renderHud();
    if (!prefersReducedMotion && (hasMotion || leavingTiles.length)) {
      for (const tile of leavingTiles) {
        if (!tile.el) continue;
        tile.inner?.classList.remove(
          'mod-number-merge-tile-inner--spawn',
          'mod-number-merge-tile-inner--merged'
        );
        tile.el.classList.add('mod-number-merge-tile--leaving');
        tile.el.style.zIndex = '1';
        elements.tileLayer.append(tile.el);
        undoGhosts.push(tile);
      }
      undoAnimating = true;
      updateUI();
      // 让刚插入的快照方块先停在移动后的落点，再沿原方向滑回撤销前的格子。
      void elements.tileLayer.offsetWidth;
      if (hasMotion) {
        for (const tile of restoredTiles) setTileTransform(tile, tile.row, tile.col);
      }
      undoTimer = later(() => {
        undoTimer = 0;
        for (const tile of undoGhosts) tile.el?.remove();
        undoGhosts = [];
        undoAnimating = false;
      }, ANIM_MS);
    } else {
      for (const tile of leavingTiles) tile.el?.remove();
      updateUI();
    }
    announce('已撤销上一步。');
  }

  function captureState() {
    return {
      grid: board.map((row) => row.map((tile) => {
        if (!tile) return 0;
        return tile.wild ? { wild: true } : tile.value;
      })),
      ids: board.map((row) => row.map((tile) => (tile ? tile.id : 0))),
      score,
      moves,
      hasWon
    };
  }

  function spawnRandomTile({ animate = true, forceWild = false } = {}) {
    const free = [];
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        if (!board[r][c]) free.push([r, c]);
      }
    }
    if (!free.length) return null;

    const [r, c] = free[Math.floor(Math.random() * free.length)];
    const wild = Boolean(forceWild);
    const value = wild ? 0 : Math.random() < 0.9 ? 2 : 4;
    const tile = createTile(value, r, c, { animate, wild });
    board[r][c] = tile;
    return tile;
  }

  function createTile(value, row, col, {
    animate = false,
    wild = false,
    startRow = row,
    startCol = col
  } = {}) {
    const el = document.createElement('div');
    el.className = 'mod-number-merge-tile';
    el.style.zIndex = '2';

    const inner = document.createElement('div');
    inner.className = 'mod-number-merge-tile-inner';
    if (animate) inner.classList.add('mod-number-merge-tile-inner--spawn');

    const valueEl = document.createElement('span');
    valueEl.className = 'mod-number-merge-tile-value';
    inner.append(valueEl);
    el.append(inner);

    const tile = {
      id: ++tileSequence,
      value,
      wild,
      row,
      col,
      el,
      inner,
      valueEl,
      mergeLocked: false,
      pendingValue: 0,
      pendingWild: false,
      removedInto: null
    };
    updateTileValue(tile);
    tilesById.set(tile.id, tile);
    elements.tileLayer.append(el);
    positionTile(tile);
    if (startRow !== row || startCol !== col) {
      setTileTransform(tile, startRow, startCol);
    }

    if (animate) {
      later(() => inner.classList.remove('mod-number-merge-tile-inner--spawn'), 220);
    }
    return tile;
  }

  function applyTileValueAttrs(tile) {
    if (tile.wild) {
      tile.el.dataset.wild = 'true';
      delete tile.el.dataset.value;
      delete tile.el.dataset.digits;
      delete tile.el.dataset.tier;
      return;
    }

    delete tile.el.dataset.wild;
    const text = String(tile.value);
    tile.el.dataset.value = text;
    tile.el.dataset.digits = String(text.length);
    if (tile.value > WIN_VALUE) {
      tile.el.dataset.tier = 'super';
    } else {
      delete tile.el.dataset.tier;
    }
  }

  function updateTileValue(tile) {
    applyTileValueAttrs(tile);
    tile.valueEl.textContent = tile.wild ? '★' : String(tile.value);
  }

  function canTilesMerge(a, b) {
    if (!a || !b) return false;
    if (a.wild && b.wild) return false;
    if (a.wild || b.wild) return true;
    return a.value === b.value;
  }

  function countWildcards() {
    let count = 0;
    for (const row of board) {
      for (const tile of row) {
        if (tile?.wild) count += 1;
      }
    }
    return count;
  }

  function pulseStage() {
    const stage = elements.stage;
    if (!stage || prefersReducedMotion) return;
    stage.classList.remove('is-merge-pulse');
    void stage.offsetWidth;
    stage.classList.add('is-merge-pulse');
    later(() => stage.classList.remove('is-merge-pulse'), 260);
  }

  function pulseTile(tile) {
    if (!tile.inner) return;
    tile.inner.classList.remove('mod-number-merge-tile-inner--merged');
    void tile.inner.offsetWidth;
    tile.inner.classList.add('mod-number-merge-tile-inner--merged');
    later(() => tile.inner?.classList.remove('mod-number-merge-tile-inner--merged'), 240);
  }

  function getMaxTile() {
    let max = 0;
    for (const row of board) {
      for (const tile of row) {
        if (tile && !tile.wild && tile.value > max) max = tile.value;
      }
    }
    return max;
  }

  function hasMoves() {
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const tile = board[r][c];
        if (!tile) return true;
        if (r + 1 < SIZE && canTilesMerge(tile, board[r + 1][c])) return true;
        if (c + 1 < SIZE && canTilesMerge(tile, board[r][c + 1])) return true;
      }
    }
    return false;
  }

  function normalizeMode(value) {
    return MODES.includes(value) ? value : 'classic';
  }

  function updateModeUI() {
    const nextMode = normalizeMode(mode);
    const modeChanged = elements.root.dataset.mode !== nextMode;
    elements.root.dataset.mode = nextMode;
    elements.modeButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    });
    modeIndicator.move(modeChanged);
    syncModeStatus(true);
  }

  function syncModeStatus(force = false) {
    if (!elements.modeStatus) return;

    const nextChain = mode === 'mutant' && lastChain >= 2 ? String(lastChain) : '';
    const nextWildcards = mode === 'mutant' ? String(countWildcards()) : '';
    if (elements.root.dataset.chain !== nextChain) elements.root.dataset.chain = nextChain;
    if (elements.root.dataset.wildcards !== nextWildcards) elements.root.dataset.wildcards = nextWildcards;

    const modeIntro = mode === 'classic' ? '经典规则 · 最高分独立' : `每 ${WILDCARD_EVERY} 步生成百搭块`;
    if (elements.readyMode && elements.readyMode.textContent !== modeIntro) {
      elements.readyMode.textContent = modeIntro;
    }

    let text;
    if (mode === 'classic') {
      text = '经典规则 · 最高分独立';
    } else if (state === 'idle') {
      text = `每 ${WILDCARD_EVERY} 步\u200b生成百搭块`;
    } else {
      const parts = [];
      if (lastChain >= 2) parts.push(`连锁\u00a0×${lastChain}`);
      const wildcards = countWildcards();
      if (wildcards > 0) parts.push(`百搭\u00a0×${wildcards}`);
      if (!parts.length) {
        const nextIn = WILDCARD_EVERY - (moves % WILDCARD_EVERY);
        parts.push(`距百搭\u00a0${nextIn}\u00a0步`);
      }
      text = parts.join(' · ');
    }

    if (!force && elements.modeStatus.textContent === text) return;
    elements.modeStatus.textContent = text;
  }

  function requestModeSwitch(nextMode) {
    const target = normalizeMode(nextMode);
    if (disposed || target === mode) return;

    if (state === 'idle') {
      applyMode(target);
      announce(`已切换至${MODE_LABELS[target]}模式。`);
      return;
    }

    if (animating) return;

    pendingMode = target;
    elements.modeDialogTitle.textContent = `切换至${MODE_LABELS[target]}模式？`;
    elements.modeDialogCopy.textContent =
      `当前对局进行中，切换后本局将结束并返回待机。${MODE_LABELS[mode]}模式的最高分不会被影响。`;

    if (typeof elements.modeDialog.showModal === 'function') {
      if (!elements.modeDialog.open) elements.modeDialog.showModal();
    } else {
      elements.modeDialog.setAttribute('open', '');
    }
    later(() => elements.modeDialogCancel.focus({ preventScroll: true }), 30);
  }

  function applyMode(nextMode) {
    mode = normalizeMode(nextMode);
    writeJSON(MODE_KEY, mode);
    bestScore = bestByMode[mode];
    cancelPendingMove();
    pendingMode = null;
    if (elements.modeDialog.open) closeModeDialog();
    prepareIdleBoard();
    fitBoardToViewport();
  }

  function closeModeDialog() {
    if (typeof elements.modeDialog.close === 'function' && elements.modeDialog.open) {
      elements.modeDialog.close();
      return;
    }
    if (elements.modeDialog.hasAttribute('open')) {
      elements.modeDialog.removeAttribute('open');
      handleModeDialogClosed();
    }
  }

  function confirmModeSwitch() {
    const next = pendingMode;
    pendingMode = null;
    closeModeDialog();
    if (!next) return;

    applyMode(next);
    announce(`已切换至${MODE_LABELS[next]}模式，返回待机。`);
    later(() => {
      if (disposed) return;
      const activeButton = elements.modeButtons.find((button) => button.dataset.mode === next);
      activeButton?.focus({ preventScroll: true });
    }, 30);
  }

  function handleModeDialogClosed() {
    if (disposed || !pendingMode) return;
    pendingMode = null;
  }

  function renderHud(options = {}) {
    setMetric(elements.score, score);
    setMetric(elements.best, bestScore);
    setMetric(elements.moves, moves);
    setMetric(elements.top, getMaxTile());

    if (options.popScore) {
      elements.score.classList.remove('mod-number-merge-score-pulse');
      void elements.score.offsetWidth;
      elements.score.classList.add('mod-number-merge-score-pulse');
    }
  }

  function setMetric(element, value) {
    if (!element) return;
    const text = String(Math.max(0, value));
    element.textContent = text;
    element.dataset.digits = String(text.length);
  }

  function updateUI() {
    const busy = animating;
    elements.statusPill.dataset.state = state;
    elements.root.dataset.state = state;
    elements.statusLabel.textContent = STATE_LABELS[state] || '待机';
    elements.statusPill.setAttribute('aria-label', `状态：${STATE_LABELS[state] || '待机'}`);
    elements.readyOverlay.hidden = state !== 'idle';
    elements.winOverlay.hidden = state !== 'won';
    elements.overOverlay.hidden = state !== 'over';
    elements.undoButton.disabled = !undoState || busy || state === 'idle' || state === 'won';
    elements.overUndoButton.disabled = !undoState || busy;
    elements.overCopy.textContent = undoState
      ? '没有可以移动的方块了。再来一局，或者撤销上一步。'
      : '没有可以移动的方块了。再来一局，重新整理数字网格。';
    syncModeStatus(true);
  }

  function focusButton(button) {
    if (!button) return;
    later(() => button.focus({ preventScroll: true }), 30);
  }

  function announce(message) {
    if (!elements.announcement) return;
    elements.announcement.textContent = '';
    later(() => {
      if (elements.announcement) elements.announcement.textContent = message;
    }, 40);
  }

  function measureGrid() {
    if (!elements.grid || !elements.cells) return;
    const rect = elements.grid.getBoundingClientRect();
    if (rect.width <= 0) return;
    const cellStyles = window.getComputedStyle(elements.cells);
    const gap =
      parseFloat(cellStyles.columnGap) ||
      parseFloat(cellStyles.gap) ||
      0;
    const cell = (rect.width - gap * (SIZE - 1)) / SIZE;
    gridMetrics = { size: rect.width, gap, cell };
    elements.grid.style.setProperty('--mod-number-merge-grid-size', `${rect.width}px`);

    for (const tile of tilesById.values()) {
      positionTile(tile);
    }
  }

  function setTileTransform(tile, row, col) {
    if (!tile?.el || gridMetrics.size <= 0) return;
    const x = col * (gridMetrics.cell + gridMetrics.gap);
    const y = row * (gridMetrics.cell + gridMetrics.gap);
    tile.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  function positionTile(tile) {
    if (!tile || !tile.el || gridMetrics.size <= 0) return;
    tile.el.style.width = `${gridMetrics.cell}px`;
    tile.el.style.height = `${gridMetrics.cell}px`;
    setTileTransform(tile, tile.row, tile.col);
    tile.el.dataset.row = String(tile.row);
    tile.el.dataset.col = String(tile.col);
  }

  function observeGrid() {
    if (!('ResizeObserver' in window)) {
      window.addEventListener('resize', measureGrid, { signal });
      return;
    }
    resizeObserver = new ResizeObserver(measureGrid);
    resizeObserver.observe(elements.grid);
  }

  function getViewportHeight() {
    const viewport = window.visualViewport;
    if (viewport && Number.isFinite(viewport.height) && viewport.height > 0) {
      return viewport.height;
    }
    return window.innerHeight;
  }

  function getStickyHeaderBottom() {
    const header = document.querySelector('.site-header');
    if (!header) return 0;
    const style = window.getComputedStyle(header);
    if (style.position !== 'sticky' && style.position !== 'fixed') return 0;
    const rect = header.getBoundingClientRect();
    return Math.max(0, Math.min(rect.bottom, getViewportHeight()));
  }

  function fitBoardToViewport() {
    if (disposed) return;
    const { root, layout, board, grid, aside, controlPanel } = elements;
    if (!root || !layout || !board || !grid) return;
    if (grid.offsetWidth <= 0) return;

    const hChrome = Math.max(0, board.offsetWidth - grid.offsetWidth);
    const viewportHeight = getViewportHeight();
    const availableHeight = Math.max(
      0,
      viewportHeight - getStickyHeaderBottom() - VIEWPORT_FIT_GAP * 2
    );

    if (!desktopLayoutQuery.matches && !shortLandscapeQuery.matches) {
      if (mobileLayoutQuery.matches) {
        fitMobileBoard({ hChrome, availableHeight });
      } else {
        root.style.removeProperty('--mod-number-merge-board-width');
        root.classList.remove('mod-number-merge-root--tight');
      }
      return;
    }

    root.classList.remove('mod-number-merge-root--tight');
    const layoutWidth = layout.getBoundingClientRect().width;
    const asideWidth = aside ? aside.getBoundingClientRect().width : 0;
    const columnGap = parseFloat(window.getComputedStyle(layout).columnGap) || 0;
    const maxGridByWidth = Math.min(
      MAX_GRID_WIDTH,
      Math.max(0, layoutWidth - asideWidth - columnGap - hChrome)
    );
    const vChrome = Math.max(0, board.offsetHeight - grid.offsetHeight);
    let gridSize = Math.max(
      MIN_GRID_WIDTH,
      Math.floor(Math.min(maxGridByWidth, availableHeight - vChrome))
    );

    for (let pass = 0; pass < 3; pass += 1) {
      root.style.setProperty(
        '--mod-number-merge-board-width',
        `${Math.round(gridSize + hChrome)}px`
      );
      const measuredChrome = Math.max(0, board.offsetHeight - grid.offsetHeight);
      const overflow = measuredChrome + gridSize - availableHeight;
      if (overflow <= 0) break;
      const next = Math.max(MIN_GRID_WIDTH, Math.floor(gridSize - overflow - 1));
      if (next === gridSize) break;
      gridSize = next;
    }
  }

  function fitMobileBoard({ hChrome, availableHeight }) {
    const { root, layout, board, grid, controlPanel } = elements;
    const layoutWidth = layout.getBoundingClientRect().width;
    if (layoutWidth <= 0) return;

    const rowGap = parseFloat(window.getComputedStyle(layout).rowGap) || 0;
    const controlsHeight = controlPanel ? controlPanel.getBoundingClientRect().height : 0;
    const maxGridByWidth = Math.max(
      0,
      Math.min(layoutWidth, MAX_GRID_WIDTH + hChrome) - hChrome
    );
    const budget = availableHeight - controlsHeight - rowGap;

    root.classList.remove('mod-number-merge-root--tight');
    const regularChrome = Math.max(0, board.offsetHeight - grid.offsetHeight);
    const regularGrid = Math.floor(Math.min(maxGridByWidth, budget - regularChrome));
    const tight = regularGrid < TIGHT_GRID_WIDTH;
    root.classList.toggle('mod-number-merge-root--tight', tight);

    const measuredChrome = tight
      ? Math.max(0, board.offsetHeight - grid.offsetHeight)
      : regularChrome;
    let gridSize = Math.max(
      MIN_GRID_WIDTH,
      Math.floor(Math.min(maxGridByWidth, budget - measuredChrome))
    );

    for (let pass = 0; pass < 3; pass += 1) {
      root.style.setProperty(
        '--mod-number-merge-board-width',
        `${Math.round(gridSize + hChrome)}px`
      );
      const chromeHeight = Math.max(0, board.offsetHeight - grid.offsetHeight);
      const next = Math.max(
        MIN_GRID_WIDTH,
        Math.floor(Math.min(maxGridByWidth, budget - chromeHeight))
      );
      if (next === gridSize) break;
      gridSize = next;
    }

    if (tight) root.classList.add('mod-number-merge-root--tight');
  }

  function scheduleViewportFit() {
    if (fitFrame) return;
    fitFrame = window.requestAnimationFrame(() => {
      fitFrame = 0;
      fitBoardToViewport();
      if (state !== 'idle') alignPlayfield('auto');
    });
  }

  function alignPlayfield(behavior = 'auto') {
    const rect = elements.board.getBoundingClientRect();
    const targetTop =
      window.scrollY + rect.top - getStickyHeaderBottom() - VIEWPORT_FIT_GAP;
    if (Math.abs(targetTop - window.scrollY) < 2) return;
    window.scrollTo({ top: Math.max(0, targetTop), behavior });
  }

  function revealPlayfield() {
    fitBoardToViewport();
    alignPlayfield(prefersReducedMotion ? 'auto' : 'smooth');
    // Mobile browser toolbars settle after scrolling; refit against the final viewport.
    later(() => {
      fitBoardToViewport();
      alignPlayfield('auto');
    }, 360);
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    controller.abort();
    if (fitFrame) {
      window.cancelAnimationFrame(fitFrame);
      fitFrame = 0;
    }
    if (moveTimer) {
      window.clearTimeout(moveTimer);
      moveTimer = 0;
    }
    if (undoTimer) {
      window.clearTimeout(undoTimer);
      undoTimer = 0;
    }
    undoGhosts = [];
    undoAnimating = false;
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    tilesById.clear();
    if (elements.modeDialog.open) {
      elements.modeDialog.close();
    }
    if (elements.restartDialog.open) {
      elements.restartDialog.close();
    }
    pendingMode = null;
  }

  cleanup.isInProgress = () => state === 'active' || state === 'won';

  return cleanup;
}