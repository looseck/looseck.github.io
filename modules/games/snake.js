import { initModeIndicator } from '../../shared/mode-indicator.js';
import { createAudio } from './snake-audio.js';
import { readJSON, readNumber, writeJSON, writeNumber } from '../../shared/storage.js';

export const id = 'snake';
export const title = '霓虹贪吃蛇';
export const status = 'available';

const GRID_SIZE = 20;
const INITIAL_TICK = 140;
const MIN_TICK = 70;
const TICK_STEP = 10;
const FOODS_PER_LEVEL = 3;
const SCORE_PER_FOOD = 10;
const BEST_KEY = 'mod-snake-best';
const MUTANT_BEST_KEY = 'mod-snake-best-mutant';
const MODE_KEY = 'mod-snake-mode-v1';
const SOUND_KEY = 'mod-snake-sound-v1';
const SPECIAL_EVERY = 3;
const SPECIAL_LIFETIME_MS = 6000;
const PULSE_SCORE = 30;
const RISK_SCORE = 50;
const SLOW_MS = 2000;
const SLOW_FACTOR = 1.38;
const OVERDRIVE_MS = 5000;
const OVERDRIVE_FACTOR = 1.25;
const COMBO_WINDOW_MS = 5000;
const COMBO_STEP = 0.25;
const COMBO_MAX_MULTIPLIER = 2;
const MIN_EFFECTIVE_TICK = 55;
const MODE_LABELS = Object.freeze({
  classic: '经典',
  mutant: '异变'
});
const FOOD_LABELS = Object.freeze({
  normal: '普通核心',
  pulse: '脉冲核心',
  risk: '风险核心'
});
const MODES = Object.freeze(['classic', 'mutant']);

const DIRECTIONS = Object.freeze({
  up: Object.freeze({ x: 0, y: -1, name: 'up' }),
  down: Object.freeze({ x: 0, y: 1, name: 'down' }),
  left: Object.freeze({ x: -1, y: 0, name: 'left' }),
  right: Object.freeze({ x: 1, y: 0, name: 'right' })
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
  running: '运行中',
  paused: '已暂停',
  over: '已结束'
});

const TEMPLATE = `
  <div class="mod-snake-root arc-cabinet" data-arc="snake">
    <div class="mod-snake-layout">
      <div class="mod-snake-board">
        <div class="mod-snake-board-head arc-plate arc-plate--window arc-marquee">
          <div class="mod-snake-ident">
            <span class="mod-snake-ident-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M4.2 7.2h9.1a3 3 0 0 1 0 6H8.7a2.6 2.6 0 0 0 0 5.2h8.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
                <circle cx="18.1" cy="5.6" r="1.5" fill="currentColor"/>
                <path d="M4.2 7.2v9.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
              </svg>
            </span>
            <div class="mod-snake-ident-copy">
              <p class="mod-snake-code">ARCADE_001 // CANVAS_20x20</p>
              <p class="mod-snake-name">NEON_SNAKE.EXE</p>
            </div>
          </div>

          <div class="mod-snake-status" data-state="idle">
            <span class="mod-snake-status-dot" aria-hidden="true"></span>
            <span class="mod-snake-status-label">待机</span>
          </div>
        </div>

        <dl class="mod-snake-scores arc-plate arc-plate--window arc-hud" aria-label="本局数据">
          <div class="mod-snake-score mod-snake-score--primary">
            <dt class="mod-snake-score-label">SCORE</dt>
            <dd class="mod-snake-score-cell"><span class="mod-snake-score-value" id="mod-snake-score">000</span></dd>
          </div>
          <div class="mod-snake-score mod-snake-score--best">
            <dt class="mod-snake-score-label">BEST</dt>
            <dd class="mod-snake-score-cell"><span class="mod-snake-score-value" id="mod-snake-best">000</span></dd>
          </div>
          <div class="mod-snake-score">
            <dt class="mod-snake-score-label">LENGTH</dt>
            <dd class="mod-snake-score-cell"><span class="mod-snake-score-value" id="mod-snake-length">03</span></dd>
          </div>
          <div class="mod-snake-score">
            <dt class="mod-snake-score-label">SPEED</dt>
            <dd class="mod-snake-score-cell"><span class="mod-snake-score-value" id="mod-snake-speed">×1.0</span></dd>
          </div>
        </dl>

        <div class="mod-snake-modebar arc-plate arc-plate--window arc-segbar" role="group" aria-label="游戏模式">
          <div class="mod-snake-mode-switch" role="group" aria-label="切换游戏模式">
            <span class="mod-snake-mode-indicator" aria-hidden="true"></span>
            <button class="mod-snake-mode-button" type="button" data-mode="classic" aria-pressed="true">经典</button>
            <button class="mod-snake-mode-button" type="button" data-mode="mutant" aria-pressed="false">异变</button>
          </div>
          <span class="mod-snake-mode-status" id="mod-snake-mode-status">经典规则 · 最高分独立</span>
          <button class="arc-key mod-snake-sound" id="mod-snake-sound" type="button" aria-pressed="true" aria-label="关闭按键音效" title="关闭按键音效">
            <svg class="mod-snake-sound-icon mod-snake-sound-icon--on" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
              <path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.2 6.8a7.4 7.4 0 0 1 0 10.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
            </svg>
            <svg class="mod-snake-sound-icon mod-snake-sound-icon--off" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
              <path d="m15.6 9.4 5 5.2m0-5.2-5 5.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
            </svg>
          </button>
        </div>

        <div class="mod-snake-stage arc-screen">
          <div class="mod-snake-canvas-wrap" id="mod-snake-canvas-wrap">
            <canvas
              class="mod-snake-canvas"
              id="mod-snake-canvas"
              width="640"
              height="640"
              tabindex="0"
              role="img"
              aria-label="霓虹贪吃蛇游戏区域。使用方向键、WASD、屏幕方向键或滑动棋盘控制。"
            >你的浏览器不支持 Canvas。</canvas>

            <div class="mod-snake-overlay" id="mod-snake-ready">
              <p class="mod-snake-overlay-code">SYSTEM_READY // GRID_20x20</p>
              <h3 class="mod-snake-overlay-title">准备接入网格</h3>
              <p class="mod-snake-overlay-copy">吞噬能量核心，让身体变长。撞上边界或咬到自己，本局立即结束。</p>
              <p class="mod-snake-portrait-hint mod-snake-overlay-hint" aria-hidden="true">滑动棋盘也能转向</p>
              <button class="arc-key arc-key--primary mod-snake-button mod-snake-button--primary" id="mod-snake-start" type="button">
                启动贪吃蛇
                <svg class="mod-snake-button-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor"/>
                </svg>
              </button>
            </div>

            <div class="mod-snake-overlay" id="mod-snake-pause" hidden>
              <div class="mod-snake-pause-glyph" aria-hidden="true"><span></span><span></span></div>
              <p class="mod-snake-overlay-code">SIMULATION_PAUSED</p>
              <h3 class="mod-snake-overlay-title">进程已暂停</h3>
              <p class="mod-snake-overlay-copy">网格已冻结。继续时，霓虹蛇会从刚才的位置出发。</p>
              <button class="arc-key arc-key--primary mod-snake-button mod-snake-button--primary" id="mod-snake-resume" type="button">
                继续游戏
              </button>
            </div>
          </div>
        </div>

        <div class="mod-snake-toolbar">
          <div class="mod-snake-hints" aria-hidden="true">
            <span class="mod-snake-hint">
              <kbd class="mod-snake-key">↑</kbd><kbd class="mod-snake-key">↓</kbd><kbd class="mod-snake-key">←</kbd><kbd class="mod-snake-key">→</kbd>
              移动
            </span>
            <span class="mod-snake-hint"><kbd class="mod-snake-key">SPACE</kbd>暂停</span>
          </div>
          <div class="mod-snake-actions">
            <button class="arc-key mod-snake-button mod-snake-button--ghost mod-snake-button--compact" id="mod-snake-pause-button" type="button" disabled>
              <svg class="mod-snake-button-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path id="mod-snake-pause-icon" d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
              </svg>
              <span id="mod-snake-pause-label">暂停</span>
            </button>
            <button class="arc-key mod-snake-button mod-snake-button--ghost mod-snake-button--compact" id="mod-snake-reset" type="button" aria-label="重开" disabled>
              <svg class="mod-snake-button-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4.8 9.8A7.5 7.5 0 1 1 5 15.4M4.8 4.8v5h5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              重开
            </button>
          </div>
        </div>
      </div>

      <aside class="mod-snake-aside">
        <section class="mod-snake-panel mod-snake-panel--controls arc-plate arc-deck" aria-labelledby="mod-snake-controls-title">
          <div class="mod-snake-panel-head">
            <h3 class="mod-snake-panel-title" id="mod-snake-controls-title">CONTROL_DECK</h3>
            <span class="mod-snake-panel-note">触控方向键</span>
          </div>
          <div class="mod-snake-dpad" role="group" aria-label="屏幕方向键">
            <button class="mod-snake-dpad-button mod-snake-dpad-up" type="button" data-dir="up" aria-label="向上移动" disabled>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 14 6-6 6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
            <button class="mod-snake-dpad-button mod-snake-dpad-left" type="button" data-dir="left" aria-label="向左移动" disabled>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m14 6-6 6 6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
            <span class="mod-snake-dpad-core" aria-hidden="true"><span class="mod-snake-dpad-core-label">SWIPE</span></span>
            <button class="mod-snake-dpad-button mod-snake-dpad-right" type="button" data-dir="right" aria-label="向右移动" disabled>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m10 6 6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
            <button class="mod-snake-dpad-button mod-snake-dpad-down" type="button" data-dir="down" aria-label="向下移动" disabled>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 10 6 6 6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>
          <div class="mod-snake-control-tips">
            <p class="mod-snake-control-kicker">SWIPE_CONTROL</p>
            <p class="mod-snake-control-title">滑动棋盘也能转向</p>
            <p class="mod-snake-control-copy">方向键 / WASD 同样生效<br>空格键可以快速暂停</p>
          </div>
          <div class="mod-snake-control-actions" id="mod-snake-control-actions"></div>
          <p class="mod-snake-panel-copy">方向键 / WASD 移动，空格暂停。<br>手机可在棋盘上滑动，最高分会保存在本机。</p>
        </section>

        <section class="mod-snake-panel arc-plate arc-deck arc-brief" aria-labelledby="mod-snake-mission-title">
          <div class="mod-snake-panel-head">
            <h3 class="mod-snake-panel-title" id="mod-snake-mission-title">MISSION_BRIEF</h3>
            <span class="mod-snake-panel-note">任务简报</span>
          </div>
          <ul class="mod-snake-missions">
            <li class="mod-snake-mission">
              <span class="mod-snake-mission-index" aria-hidden="true">01</span>
              <span>吞噬能量核心，每次得 <strong class="mod-snake-strong">10 分</strong>，身体增长一格。</span>
            </li>
            <li class="mod-snake-mission">
              <span class="mod-snake-mission-index" aria-hidden="true">02</span>
              <span>每吃下 3 个核心，移动速度提升一级，上限 <strong class="mod-snake-strong">×2.0</strong>。</span>
            </li>
            <li class="mod-snake-mission">
              <span class="mod-snake-mission-index" aria-hidden="true">03</span>
              <span>别撞上网格边界，也别让头部咬到身体。</span>
            </li>
            <li class="mod-snake-mission mod-snake-mission--mutant" data-mode-only="mutant">
              <span class="mod-snake-mission-index" aria-hidden="true">04</span>
              <span>异变：每吃下 3 个普通核心，下一个核心会变成限时 6 秒的特殊核心。脉冲核心 +30 分并缓速 2 秒；风险核心 +50 分并过载加速 5 秒。</span>
            </li>
            <li class="mod-snake-mission mod-snake-mission--mutant" data-mode-only="mutant">
              <span class="mod-snake-mission-index" aria-hidden="true">05</span>
              <span>异变：5 秒内连续吃到核心会累积连击，分数最高 ×2.0；断连后重新计算。异变最高分单独记录。</span>
            </li>
          </ul>
        </section>
      </aside>
    </div>

    <dialog class="mod-snake-dialog" id="mod-snake-result" aria-labelledby="mod-snake-result-title" aria-describedby="mod-snake-result-reason">
      <div class="mod-snake-result-shell">
        <button class="mod-snake-result-close" id="mod-snake-result-close" type="button" aria-label="关闭结算窗口">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
        </button>
        <p class="mod-snake-result-kicker" id="mod-snake-result-kicker">SIMULATION_ENDED // SIGNAL_LOST</p>
        <h2 class="mod-snake-result-title" id="mod-snake-result-title">GAME <span>OVER</span></h2>
        <p class="mod-snake-result-reason" id="mod-snake-result-reason">信号中断：霓虹蛇撞上了网格边界。</p>
        <div class="mod-snake-result-score">
          <div>
            <span class="mod-snake-result-label">FINAL_SCORE</span>
            <strong class="mod-snake-result-value" id="mod-snake-result-score">000</strong>
          </div>
          <span class="mod-snake-result-best">
            <span id="mod-snake-result-best-label">PERSONAL_BEST</span>
            <strong class="mod-snake-result-best-value" id="mod-snake-result-best">000</strong>
          </span>
        </div>
        <dl class="mod-snake-result-stats">
          <div class="mod-snake-result-stat">
            <dt class="mod-snake-result-stat-label">FINAL_LENGTH</dt>
            <dd class="mod-snake-result-stat-value" id="mod-snake-result-length">03</dd>
          </div>
          <div class="mod-snake-result-stat">
            <dt class="mod-snake-result-stat-label">RUN_SPEED</dt>
            <dd class="mod-snake-result-stat-value" id="mod-snake-result-speed">×1.0</dd>
          </div>
        </dl>
        <div class="mod-snake-result-actions">
          <button class="arc-key arc-key--primary mod-snake-button mod-snake-button--primary" id="mod-snake-retry" type="button">再来一局</button>
          <button class="arc-key mod-snake-button mod-snake-button--ghost" id="mod-snake-back" type="button">返回待机</button>
        </div>
      </div>
    </dialog>

    <dialog class="mod-snake-dialog mod-snake-dialog--mode" id="mod-snake-mode-dialog" aria-labelledby="mod-snake-mode-dialog-title" aria-describedby="mod-snake-mode-dialog-copy">
      <div class="mod-snake-result-shell mod-snake-result-shell--mode">
        <p class="mod-snake-result-kicker">MODE_SWITCH // CONFIRM</p>
        <h2 class="mod-snake-mode-dialog-title" id="mod-snake-mode-dialog-title">切换游戏模式？</h2>
        <p class="mod-snake-mode-dialog-copy" id="mod-snake-mode-dialog-copy">当前对局进行中，切换后本局将结束并返回待机。</p>
        <div class="mod-snake-mode-dialog-actions">
          <button class="arc-key mod-snake-button mod-snake-button--ghost" id="mod-snake-mode-cancel" type="button">继续本局</button>
          <button class="arc-key arc-key--primary mod-snake-button mod-snake-button--primary" id="mod-snake-mode-confirm" type="button">结束并切换</button>
        </div>
      </div>
    </dialog>

    <p class="mod-snake-sr-only" id="mod-snake-announcement" aria-live="polite"></p>
  </div>
`;

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const $ = (selector) => container.querySelector(selector);
  const elements = {
    root: $('.mod-snake-root'),
    layout: $('.mod-snake-layout'),
    board: $('.mod-snake-board'),
    stage: $('.mod-snake-stage'),
    canvas: $('#mod-snake-canvas'),
    canvasWrap: $('#mod-snake-canvas-wrap'),
    readyOverlay: $('#mod-snake-ready'),
    pauseOverlay: $('#mod-snake-pause'),
    startButton: $('#mod-snake-start'),
    resumeButton: $('#mod-snake-resume'),
    pauseButton: $('#mod-snake-pause-button'),
    pauseLabel: $('#mod-snake-pause-label'),
    pauseIcon: $('#mod-snake-pause-icon'),
    resetButton: $('#mod-snake-reset'),
    toolbar: $('.mod-snake-toolbar'),
    actions: $('.mod-snake-actions'),
    controlActions: $('#mod-snake-control-actions'),
    controlPanel: $('.mod-snake-panel--controls'),
    statusPill: $('.mod-snake-status'),
    statusLabel: $('.mod-snake-status-label'),
    score: $('#mod-snake-score'),
    best: $('#mod-snake-best'),
    length: $('#mod-snake-length'),
    speed: $('#mod-snake-speed'),
    modeSwitch: $('.mod-snake-mode-switch'),
    modeIndicator: $('.mod-snake-mode-indicator'),
    modeButtons: Array.from(container.querySelectorAll('.mod-snake-mode-button')),
    modeStatus: $('#mod-snake-mode-status'),
    soundButton: $('#mod-snake-sound'),
    directionButtons: Array.from(container.querySelectorAll('.mod-snake-dpad-button')),
    announcement: $('#mod-snake-announcement'),
    dialog: $('#mod-snake-result'),
    modeDialog: $('#mod-snake-mode-dialog'),
    modeDialogTitle: $('#mod-snake-mode-dialog-title'),
    modeDialogCopy: $('#mod-snake-mode-dialog-copy'),
    modeDialogCancel: $('#mod-snake-mode-cancel'),
    modeDialogConfirm: $('#mod-snake-mode-confirm'),
    resultClose: $('#mod-snake-result-close'),
    resultBack: $('#mod-snake-back'),
    resultRetry: $('#mod-snake-retry'),
    resultKicker: $('#mod-snake-result-kicker'),
    resultTitle: $('#mod-snake-result-title'),
    resultReason: $('#mod-snake-result-reason'),
    resultScore: $('#mod-snake-result-score'),
    resultBest: $('#mod-snake-result-best'),
    resultBestLabel: $('#mod-snake-result-best-label'),
    resultLength: $('#mod-snake-result-length'),
    resultSpeed: $('#mod-snake-result-speed')
  };

  const ctx = elements.canvas ? elements.canvas.getContext('2d') : null;
  if (!ctx) {
    container.innerHTML = '<p class="mod-snake-load-error" role="alert">当前浏览器不支持 Canvas，无法启动游戏。</p>';
    return () => {
      // The router owns container removal so the leave transition keeps its last frame.
    };
  }

  const controller = new AbortController();
  const { signal } = controller;
  const timers = new Set();
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const audio = createAudio();
  let soundOn = readJSON(SOUND_KEY, true) !== false;
  audio.setMuted(!soundOn);
  let disposed = false;
  let state = 'idle';
  let snake = [];
  let food = null;
  let direction = DIRECTIONS.right;
  let directionQueue = [];
  let score = 0;
  let mode = normalizeMode(readJSON(MODE_KEY, 'classic'));
  let bestByMode = {
    classic: Math.max(0, Math.floor(readNumber(BEST_KEY, 0))),
    mutant: Math.max(0, Math.floor(readNumber(MUTANT_BEST_KEY, 0)))
  };
  let bestScore = bestByMode[mode];
  let foodsEaten = 0;
  let currentTick = INITIAL_TICK;
  let animationId = 0;
  let previousFrame = 0;
  let accumulator = 0;
  let viewSize = 0;
  let swipeStart = null;
  let announcementTimer = 0;
  let resizeObserver = null;
  let fitFrame = 0;
  let normalStreak = 0;
  let specialCount = 0;
  let specialRemaining = 0;
  let slowRemaining = 0;
  let overdriveRemaining = 0;
  let combo = 0;
  let lastEatAt = -Infinity;
  let runElapsed = 0;
  let lastMutantStatusAt = -1;
  let pendingMode = null;
  let resumeAfterModeCancel = false;
  const VIEWPORT_FIT_GAP = 10;
  const MOBILE_MIN_CANVAS = 168;
  const MOBILE_TIGHT_CANVAS = 268;
  const mobileControlsQuery = window.matchMedia('(max-width: 680px), (orientation: landscape) and (max-height: 520px)');
  const mobilePortraitQuery = window.matchMedia('(max-width: 680px) and (orientation: portrait)');
  const modeIndicator = initModeIndicator({
    container: elements.modeSwitch,
    indicator: elements.modeIndicator,
    buttons: elements.modeButtons,
    signal
  });

  resetRound();
  bindEvents();
  syncControlLayout();
  updateModeUI();
  updateUI();
  renderHud();
  observeCanvas();
  fitBoardToViewport();
  resizeCanvas();
  draw(performance.now());

  function later(callback, delay) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (!disposed) callback();
    }, delay);
    timers.add(timer);
    return timer;
  }

  function bindEvents() {
    elements.startButton.addEventListener('click', startGame, { signal });
    elements.resumeButton.addEventListener('click', resumeGame, { signal });
    elements.pauseButton.addEventListener('click', togglePause, { signal });
    elements.resetButton.addEventListener('click', startGame, { signal });
    elements.soundButton.addEventListener('click', toggleSound, { signal });
    syncSoundUI();

    elements.modeButtons.forEach((button) => {
      button.addEventListener(
        'click',
        () => {
          audio.play('key');
          requestModeSwitch(button.dataset.mode);
        },
        { signal }
      );
    });
    elements.modeDialogCancel.addEventListener('click', () => {
      audio.play('key');
      closeModeDialog();
    }, { signal });
    elements.modeDialogConfirm.addEventListener('click', confirmModeSwitch, { signal });
    elements.modeDialog.addEventListener('close', handleModeDialogClosed, { signal });
    elements.modeDialog.addEventListener(
      'click',
      (event) => {
        if (event.target === elements.modeDialog) closeModeDialog();
      },
      { signal }
    );

    elements.directionButtons.forEach((button) => {
      button.addEventListener(
        'click',
        () => {
          if (state !== 'running') return;
          audio.play('dir', button.dataset.dir);
          queueDirection(button.dataset.dir);
          flashDirectionButton(button.dataset.dir);
        },
        { signal }
      );
    });

    elements.canvas.addEventListener('pointerdown', handlePointerDown, { signal });
    elements.canvas.addEventListener('pointerup', handlePointerUp, { signal });
    elements.canvas.addEventListener('pointercancel', clearSwipe, { signal });
    elements.canvas.addEventListener('lostpointercapture', clearSwipe, { signal });

    document.addEventListener('keydown', handleKeyDown, { signal });
    document.addEventListener('visibilitychange', handleVisibilityChange, { signal });
    window.addEventListener(
      'blur',
      () => {
        if (state === 'running') pauseGame(true);
      },
      { signal }
    );
    window.addEventListener('resize', scheduleViewportFit, { signal });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleViewportFit, { signal });
    }
    const handleControlMediaChange = () => {
      syncControlLayout();
      fitBoardToViewport();
      if (state === 'running' || state === 'paused') alignPlayfield('auto');
    };
    mobileControlsQuery.addEventListener('change', handleControlMediaChange, { signal });
    mobilePortraitQuery.addEventListener('change', handleControlMediaChange, { signal });

    elements.resultRetry.addEventListener(
      'click',
      () => {
        closeResultDialog();
        startGame();
      },
      { signal }
    );
    elements.resultClose.addEventListener('click', () => {
      audio.play('key');
      closeResultDialog();
    }, { signal });
    elements.resultBack.addEventListener('click', () => {
      audio.play('key');
      closeResultDialog();
    }, { signal });
    elements.dialog.addEventListener('close', handleResultClosed, { signal });
    elements.dialog.addEventListener(
      'click',
      (event) => {
        if (event.target === elements.dialog) closeResultDialog();
      },
      { signal }
    );
  }

  function createInitialSnake() {
    return [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 }
    ];
  }

  function resetRound() {
    cancelAnimationFrame(animationId);
    animationId = 0;
    accumulator = 0;
    direction = DIRECTIONS.right;
    directionQueue = [];
    foodsEaten = 0;
    currentTick = INITIAL_TICK;
    score = 0;
    normalStreak = 0;
    specialCount = 0;
    specialRemaining = 0;
    slowRemaining = 0;
    overdriveRemaining = 0;
    combo = 0;
    lastEatAt = -Infinity;
    runElapsed = 0;
    lastMutantStatusAt = -1;
    snake = createInitialSnake();
    food = spawnFood('normal');
    swipeStart = null;
  }

  function startGame() {
    const previousState = state;
    const shouldReveal = previousState !== 'running' && previousState !== 'paused';
    audio.play(previousState === 'running' || previousState === 'paused' ? 'reset' : 'start');
    resetRound();
    state = 'running';
    clearResultState();
    updateUI();
    renderHud();
    syncMutantStatus(true);
    draw(performance.now());
    announce('游戏开始。使用方向键、WASD 或滑动棋盘控制霓虹蛇。');
    if (shouldReveal) revealPlayfield();

    cancelAnimationFrame(animationId);
    previousFrame = performance.now();
    accumulator = 0;
    animationId = window.requestAnimationFrame(updateFrame);
  }

  function pauseGame(autoPaused = false) {
    if (state !== 'running') return;
    cancelAnimationFrame(animationId);
    animationId = 0;
    accumulator = 0;
    directionQueue = [];
    state = 'paused';
    audio.play('pause');
    updateUI();
    draw(performance.now());
    announce(autoPaused ? '游戏已自动暂停。' : '游戏已暂停。');
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    audio.play('resume');
    updateUI();
    announce('继续游戏。');
    cancelAnimationFrame(animationId);
    previousFrame = performance.now();
    accumulator = 0;
    animationId = window.requestAnimationFrame(updateFrame);
  }

  function togglePause() {
    if (state === 'running') {
      pauseGame(false);
    } else if (state === 'paused') {
      resumeGame();
    }
  }

  function resetToIdle(options = {}) {
    cancelAnimationFrame(animationId);
    animationId = 0;
    state = 'idle';
    resetRound();
    updateUI();
    renderHud();
    syncMutantStatus(true);
    draw(performance.now());

    if (options.announce) announce('已回到待机状态。');
  }

  function updateFrame(now) {
    if (disposed || state !== 'running') return;

    const delta = Math.min(Math.max(0, now - previousFrame), 120);
    previousFrame = now;
    accumulator += delta;

    if (mode === 'mutant') {
      runElapsed += delta;
      let hudDirty = false;

      if (slowRemaining > 0) {
        slowRemaining = Math.max(0, slowRemaining - delta);
        if (slowRemaining === 0) hudDirty = true;
      }
      if (overdriveRemaining > 0) {
        overdriveRemaining = Math.max(0, overdriveRemaining - delta);
        if (overdriveRemaining === 0) hudDirty = true;
      }
      if (food && food.kind !== 'normal') {
        specialRemaining = Math.max(0, specialRemaining - delta);
        if (specialRemaining === 0) {
          const expiredKind = food.kind;
          food = { ...food, kind: 'normal' };
          announce(`${FOOD_LABELS[expiredKind]}已消散，恢复为普通核心。`);
          syncMutantStatus(true);
        }
      }
      if (combo > 0 && runElapsed - lastEatAt > COMBO_WINDOW_MS) {
        combo = 0;
        syncMutantStatus(true);
      }
      if (hudDirty) {
        renderHud();
        syncMutantStatus(true);
      }
      if (runElapsed - lastMutantStatusAt >= 100) {
        lastMutantStatusAt = runElapsed;
        syncMutantStatus();
      }
    }

    let processedTicks = 0;
    while (state === 'running' && processedTicks < 4) {
      const tick = getEffectiveTick();
      if (accumulator < tick) break;
      accumulator -= tick;
      step();
      processedTicks += 1;
    }

    if (state !== 'running') return;
    draw(now);
    animationId = window.requestAnimationFrame(updateFrame);
  }

  function step() {
    const queuedDirection = directionQueue.shift();
    if (queuedDirection) direction = queuedDirection;

    const head = snake[0];
    const nextHead = { x: head.x + direction.x, y: head.y + direction.y };

    if (
      nextHead.x < 0 ||
      nextHead.y < 0 ||
      nextHead.x >= GRID_SIZE ||
      nextHead.y >= GRID_SIZE
    ) {
      endGame('wall');
      return;
    }

    const willEat = food !== null && nextHead.x === food.x && nextHead.y === food.y;
    const bodyToCheck = willEat ? snake : snake.slice(0, -1);

    if (bodyToCheck.some((segment) => segment.x === nextHead.x && segment.y === nextHead.y)) {
      endGame('self');
      return;
    }

    snake.unshift(nextHead);

    if (!willEat) {
      snake.pop();
      return;
    }

    if (mode === 'mutant') {
      handleMutantEat();
      return;
    }

    score += SCORE_PER_FOOD;
    foodsEaten += 1;
    currentTick = getTickForFoods(foodsEaten);
    food = spawnFood('normal');
    audio.play('eat');
    renderHud({ popScore: true });

    if (!food) endGame('win');
  }

  function handleMutantEat() {
    const eatenKind = food.kind || 'normal';
    const basePoints =
      eatenKind === 'pulse' ? PULSE_SCORE : eatenKind === 'risk' ? RISK_SCORE : SCORE_PER_FOOD;
    combo = runElapsed - lastEatAt <= COMBO_WINDOW_MS ? combo + 1 : 1;
    lastEatAt = runElapsed;
    const multiplier = Math.min(COMBO_MAX_MULTIPLIER, 1 + COMBO_STEP * (combo - 1));
    const gained = Math.round(basePoints * multiplier);

    score += gained;
    foodsEaten += 1;
    currentTick = getTickForFoods(foodsEaten);
    specialRemaining = 0;

    let nextFood = null;
    let announcement = '';

    if (eatenKind === 'normal') {
      normalStreak += 1;
      if (normalStreak >= SPECIAL_EVERY) {
        normalStreak = 0;
        specialCount += 1;
        const nextKind = specialCount % 2 === 1 ? 'pulse' : 'risk';
        nextFood = spawnFood(nextKind);
        if (nextFood) {
          specialRemaining = SPECIAL_LIFETIME_MS;
          announcement = `${FOOD_LABELS[nextKind]}出现，${SPECIAL_LIFETIME_MS / 1000} 秒内吃掉它。`;
        }
      } else {
        nextFood = spawnFood('normal');
      }
    } else {
      if (eatenKind === 'pulse') {
        slowRemaining = SLOW_MS;
        announcement = `脉冲核心 +${gained} 分，缓速 ${SLOW_MS / 1000} 秒。`;
      } else {
        overdriveRemaining = OVERDRIVE_MS;
        announcement = `风险核心 +${gained} 分，过载加速 ${OVERDRIVE_MS / 1000} 秒。`;
      }
      nextFood = spawnFood('normal');
    }

    food = nextFood;
    audio.play('eat');
    renderHud({ popScore: true });
    syncMutantStatus(true);
    if (announcement) announce(announcement);
    if (!food) endGame('win');
  }

  function endGame(reason) {
    if (state !== 'running') return;

    cancelAnimationFrame(animationId);
    animationId = 0;
    accumulator = 0;

    const isNewRecord = score > bestByMode[mode];
    state = 'over';

    if (isNewRecord) {
      bestByMode[mode] = score;
      writeNumber(mode === 'mutant' ? MUTANT_BEST_KEY : BEST_KEY, bestByMode[mode]);
    }
    bestScore = bestByMode[mode];

    audio.play('over');
    updateUI();
    renderHud();
    syncMutantStatus(true);
    draw(performance.now());
    presentResult(reason, isNewRecord);
    announce(getGameOverAnnouncement(reason));
    later(openResultDialog, 40);
  }

  function syncSoundUI() {
    const button = elements.soundButton;
    if (!button) return;
    button.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    const label = soundOn ? '关闭按键音效' : '开启按键音效';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.classList.toggle('is-muted', !soundOn);
  }

  function toggleSound() {
    soundOn = !soundOn;
    audio.setMuted(!soundOn);
    writeJSON(SOUND_KEY, soundOn);
    syncSoundUI();
    if (soundOn) audio.play('key');
  }

  function queueDirection(dirName) {
    if (state !== 'running' || !DIRECTIONS[dirName]) return false;

    const nextDirection = DIRECTIONS[dirName];
    const lastDirection = directionQueue.length
      ? directionQueue[directionQueue.length - 1]
      : direction;

    const isSame =
      nextDirection.x === lastDirection.x && nextDirection.y === lastDirection.y;
    const isOpposite =
      nextDirection.x === -lastDirection.x && nextDirection.y === -lastDirection.y;

    if (isSame || isOpposite || directionQueue.length >= 2) return false;

    directionQueue.push(nextDirection);
    return true;
  }

  function handleKeyDown(event) {
    if (disposed || elements.dialog.open || elements.modeDialog.open) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;

    const dirName = KEY_DIRECTIONS[event.code];
    if (dirName) {
      if (state === 'running') {
        event.preventDefault();
        if (!event.repeat) queueDirection(dirName);
      }
      return;
    }

    if (event.code !== 'Space' && event.code !== 'KeyP') return;
    if (state !== 'running' && state !== 'paused') return;
    if (isNativeControl(event.target)) return;

    event.preventDefault();
    if (!event.repeat) togglePause();
  }

  function handlePointerDown(event) {
    if (state !== 'running' || !event.isPrimary) return;
    swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };

    try {
      elements.canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      // Swipes still work if pointer capture is unavailable.
    }
  }

  function handlePointerUp(event) {
    if (!swipeStart || event.pointerId !== swipeStart.id) return;

    const deltaX = event.clientX - swipeStart.x;
    const deltaY = event.clientY - swipeStart.y;
    const threshold = Math.max(16, viewSize * 0.04);
    clearSwipe();

    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < threshold) return;

    const dirName =
      Math.abs(deltaX) > Math.abs(deltaY)
        ? deltaX > 0 ? 'right' : 'left'
        : deltaY > 0 ? 'down' : 'up';

    if (queueDirection(dirName)) flashDirectionButton(dirName);
  }

  function clearSwipe() {
    swipeStart = null;
  }

  function handleVisibilityChange() {
    if (document.hidden && state === 'running') pauseGame(true);
  }

  function flashDirectionButton(dirName) {
    const button = elements.directionButtons.find((item) => item.dataset.dir === dirName);
    if (!button) return;

    button.classList.add('mod-snake-pressed');
    later(() => button.classList.remove('mod-snake-pressed'), 130);
  }

  function isTypingTarget(target) {
    return target instanceof Element && Boolean(
      target.closest('input, textarea, select, [contenteditable="true"]')
    );
  }

  function isNativeControl(target) {
    return target instanceof Element && Boolean(target.closest('button, a, summary, input, textarea, select'));
  }

  function syncControlLayout() {
    const { actions, toolbar, controlActions } = elements;
    if (!actions || !toolbar || !controlActions) return;

    if (mobileControlsQuery.matches) {
      if (actions.parentElement !== controlActions) controlActions.append(actions);
    } else if (actions.parentElement !== toolbar) {
      toolbar.append(actions);
    }
  }

  function scheduleViewportFit() {
    if (fitFrame) return;
    fitFrame = window.requestAnimationFrame(() => {
      fitFrame = 0;
      fitBoardToViewport();
      if (state === 'running' || state === 'paused') {
        alignPlayfield('auto');
      }
    });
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

  function removeBoardWidthVar() {
    elements.root.style.removeProperty('--mod-snake-board-width');
    elements.root.style.removeProperty('--mod-snake-stage-size');
    elements.root.classList.remove('mod-snake-root--tight', 'mod-snake-root--narrow');
  }

  // Chrome the cabinet bezel adds around the square playfield (stage padding +
  // stage border + canvas-wrap border). Measured, so the skin can change it
  // without the fit loop drifting.
  function getStageChrome() {
    const { stage, canvasWrap } = elements;
    if (!stage || !canvasWrap) return 2;
    const chrome = stage.offsetWidth - canvasWrap.offsetWidth;
    return chrome > 0 ? chrome : 2;
  }

  function fitMobilePortraitBoard(heightBudget, layoutWidth, horizontalChrome) {
    const { root, board, canvasWrap } = elements;

    root.style.removeProperty('--mod-snake-board-width');
    root.style.removeProperty('--mod-snake-stage-size');
    root.classList.remove('mod-snake-root--tight', 'mod-snake-root--narrow');

    // The card always keeps the full layout width; only the 1:1 stage shrinks
    // and stays centered inside it.
    const stageChrome = getStageChrome();
    const maxCanvas = Math.max(0, layoutWidth - horizontalChrome - stageChrome);
    const regularChrome = board.offsetHeight - canvasWrap.offsetHeight;
    let canvasSize = Math.max(
      MOBILE_MIN_CANVAS,
      Math.floor(Math.min(maxCanvas, heightBudget - regularChrome))
    );
    let tight = canvasSize < MOBILE_TIGHT_CANVAS;

    for (let pass = 0; pass < 4; pass += 1) {
      root.classList.toggle('mod-snake-root--tight', tight);
      root.classList.toggle('mod-snake-root--narrow', tight && canvasSize < 216);
      root.style.setProperty('--mod-snake-stage-size', `${Math.round(canvasSize + stageChrome)}px`);
      const measuredChrome = board.offsetHeight - canvasWrap.offsetHeight;
      const nextCanvas = Math.max(
        MOBILE_MIN_CANVAS,
        Math.floor(Math.min(maxCanvas, heightBudget - measuredChrome))
      );
      const nextTight = nextCanvas < MOBILE_TIGHT_CANVAS;
      if (nextCanvas === canvasSize && nextTight === tight) break;
      canvasSize = nextCanvas;
      tight = nextTight;
    }

    root.classList.toggle('mod-snake-root--tight', tight);
    root.classList.toggle('mod-snake-root--narrow', tight && canvasSize < 216);
    root.style.setProperty('--mod-snake-stage-size', `${Math.round(canvasSize + stageChrome)}px`);
  }

  function fitMobileBoardToViewport() {
    const { root, layout, board, canvasWrap, controlPanel } = elements;
    if (!root || !layout || !board || !canvasWrap || !controlPanel) return;

    const layoutWidth = layout.getBoundingClientRect().width;
    if (layoutWidth <= 0) return;

    const layoutStyle = window.getComputedStyle(layout);
    const rowGap = parseFloat(layoutStyle.rowGap) || 0;
    const boardStyle = window.getComputedStyle(board);
    const horizontalChrome =
      (parseFloat(boardStyle.paddingLeft) || 0) +
      (parseFloat(boardStyle.paddingRight) || 0) +
      (parseFloat(boardStyle.borderLeftWidth) || 0) +
      (parseFloat(boardStyle.borderRightWidth) || 0) +
      getStageChrome();
    const viewportHeight = getViewportHeight();
    const availableHeight = Math.max(
      0,
      viewportHeight - getStickyHeaderBottom() - VIEWPORT_FIT_GAP * 2
    );
    const shortLandscape = window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches;
    const columnGap = parseFloat(layoutStyle.columnGap) || 0;
    const aside = layout.querySelector('.mod-snake-aside');
    const asideWidth = shortLandscape && aside ? aside.getBoundingClientRect().width : 0;
    const controlsHeight = shortLandscape ? 0 : controlPanel.getBoundingClientRect().height;
    const widthBudget = shortLandscape
      ? Math.max(0, layoutWidth - asideWidth - columnGap)
      : Math.min(layoutWidth, 800);
    const maxBoardCanvas = Math.max(0, widthBudget - horizontalChrome);
    const heightBudget = availableHeight - controlsHeight - (shortLandscape ? 0 : rowGap);

    if (!shortLandscape && mobilePortraitQuery.matches) {
      fitMobilePortraitBoard(heightBudget, widthBudget, horizontalChrome);
      return;
    }

    root.style.removeProperty('--mod-snake-stage-size');

    // Measure the regular header first, then decide once whether compact mode is needed.
    root.classList.remove('mod-snake-root--tight', 'mod-snake-root--narrow');
    const regularChrome = board.offsetHeight - canvasWrap.offsetHeight;
    const regularCanvas = Math.floor(Math.min(maxBoardCanvas, heightBudget - regularChrome));
    const tight = regularCanvas < MOBILE_TIGHT_CANVAS;
    root.classList.toggle('mod-snake-root--tight', tight);

    const chromeHeight = tight
      ? board.offsetHeight - canvasWrap.offsetHeight
      : regularChrome;
    let canvasSize = Math.max(
      MOBILE_MIN_CANVAS,
      Math.floor(Math.min(maxBoardCanvas, heightBudget - chromeHeight))
    );

    for (let pass = 0; pass < 3; pass += 1) {
      root.style.setProperty(
        '--mod-snake-board-width',
        `${Math.round(canvasSize + horizontalChrome)}px`
      );
      const measuredChrome = board.offsetHeight - canvasWrap.offsetHeight;
      const nextCanvas = Math.max(
        MOBILE_MIN_CANVAS,
        Math.floor(Math.min(maxBoardCanvas, heightBudget - measuredChrome))
      );
      if (nextCanvas === canvasSize) break;
      canvasSize = nextCanvas;
    }

    root.classList.toggle(
      'mod-snake-root--narrow',
      tight && Math.round(canvasSize + horizontalChrome) < 236
    );
  }

  function fitBoardToViewport() {
    if (disposed) return;
    const { root, layout, board, canvasWrap } = elements;
    if (!root || !layout || !board || !canvasWrap) return;

    if (mobileControlsQuery.matches) {
      // Fit the whole playfield (title + HUD + board + controls) into one
      // screen. It keeps the full card width when there is room (390-wide
      // portrait), and only shrinks the board on shorter viewports.
      fitMobileBoardToViewport();
      return;
    }

    removeBoardWidthVar();
    if (!window.matchMedia('(min-width: 1061px)').matches) {
      return;
    }

    const boardStyle = window.getComputedStyle(board);
    const horizontalChrome =
      (parseFloat(boardStyle.paddingLeft) || 0) +
      (parseFloat(boardStyle.paddingRight) || 0) +
      (parseFloat(boardStyle.borderLeftWidth) || 0) +
      (parseFloat(boardStyle.borderRightWidth) || 0);
    const layoutStyle = window.getComputedStyle(layout);
    const gap = parseFloat(layoutStyle.columnGap) || 0;
    const layoutWidth = layout.getBoundingClientRect().width;
    const aside = layout.querySelector('.mod-snake-aside');
    const asideWidth = aside ? aside.getBoundingClientRect().width : 0;
    const maxBoardWidth = Math.max(0, layoutWidth - asideWidth - gap);
    const availableHeight = Math.max(
      0,
      getViewportHeight() - getStickyHeaderBottom() - VIEWPORT_FIT_GAP * 2
    );

    const currentChrome = board.offsetHeight - canvasWrap.offsetHeight;
    let canvasSize = Math.min(
      maxBoardWidth - horizontalChrome,
      availableHeight - currentChrome
    );
    canvasSize = Math.max(200, Math.floor(canvasSize));

    for (let pass = 0; pass < 3; pass += 1) {
      root.style.setProperty(
        '--mod-snake-board-width',
        `${Math.round(canvasSize + horizontalChrome)}px`
      );
      const chromeHeight = board.offsetHeight - canvasWrap.offsetHeight;
      const overflow = chromeHeight + canvasSize - availableHeight;
      if (overflow <= 0) break;
      canvasSize = Math.max(200, Math.floor(canvasSize - overflow - 1));
    }
  }

  function alignPlayfield(behavior = 'auto') {
    const rect = elements.board.getBoundingClientRect();
    const targetTop =
      window.scrollY + rect.top - getStickyHeaderBottom() - VIEWPORT_FIT_GAP;
    if (Math.abs(targetTop - window.scrollY) < 2) return;
    window.scrollTo({
      top: Math.max(0, targetTop),
      behavior
    });
  }

  function revealPlayfield() {
    fitBoardToViewport();
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    alignPlayfield(reduceMotion ? 'auto' : 'smooth');
    // Mobile browser toolbars settle after the scroll; refit once the viewport is final.
    later(() => {
      fitBoardToViewport();
      alignPlayfield('auto');
    }, 360);
  }

  function observeCanvas() {
    if (!('ResizeObserver' in window)) {
      window.addEventListener('resize', resizeCanvas, { signal });
      return;
    }

    resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(elements.canvasWrap);
  }

  function resizeCanvas() {
    if (disposed) return;

    const rect = elements.canvasWrap.getBoundingClientRect();
    const size = Math.floor(Math.min(rect.width, rect.height));
    if (size <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelSize = Math.max(1, Math.round(size * dpr));
    viewSize = size;

    if (elements.canvas.width !== pixelSize || elements.canvas.height !== pixelSize) {
      elements.canvas.width = pixelSize;
      elements.canvas.height = pixelSize;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    draw(performance.now());
  }

  function draw(now) {
    if (!viewSize) return;

    const cell = viewSize / GRID_SIZE;
    ctx.clearRect(0, 0, viewSize, viewSize);
    if (food) drawFood(food, cell, now);
    drawSnake(cell);
  }

  function mixHex(from, to, t) {
    const clampT = Math.max(0, Math.min(1, t));
    const a = [1, 3, 5].map((offset) => parseInt(from.slice(offset, offset + 2), 16));
    const b = [1, 3, 5].map((offset) => parseInt(to.slice(offset, offset + 2), 16));
    const mixed = a.map((value, index) => Math.round(value + (b[index] - value) * clampT));
    return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`;
  }

  function mixRgb(from, to, t) {
    const clampT = Math.max(0, Math.min(1, t));
    const a = [1, 3, 5].map((offset) => parseInt(from.slice(offset, offset + 2), 16));
    const b = [1, 3, 5].map((offset) => parseInt(to.slice(offset, offset + 2), 16));
    return a.map((value, index) => Math.round(value + (b[index] - value) * clampT));
  }

  // Brighten (factor > 1) or dim (factor < 1) an rgb triplet for the light /
  // dark banding that runs along the snake body.
  function shadeRgb(rgb, factor) {
    return rgb
      .map((value) => Math.max(0, Math.min(255, Math.round(value * factor))))
      .join(', ');
  }

  // Arcade-block snake: every segment is its own lit square so the body reads
  // as a chain of neon tiles instead of one continuous tube. Segments alternate
  // between a lit and a dimmed plate and each one carries a glowing rim.
  function drawSnake(cell) {
    if (!snake.length) return;

    const total = snake.length;
    const head = snake[0];
    const headCenter = { x: (head.x + 0.5) * cell, y: (head.y + 0.5) * cell };
    const tail = snake[total - 1];
    const tailCenter = { x: (tail.x + 0.5) * cell, y: (tail.y + 0.5) * cell };

    if (total > 1) {
      ctx.save();
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.2)';
      ctx.lineWidth = cell * 0.56;
      ctx.shadowColor = 'rgba(0, 245, 212, 0.75)';
      ctx.shadowBlur = cell * 0.85;
      ctx.beginPath();
      ctx.moveTo(tailCenter.x, tailCenter.y);
      for (let index = total - 2; index >= 0; index -= 1) {
        ctx.lineTo((snake[index].x + 0.5) * cell, (snake[index].y + 0.5) * cell);
      }
      ctx.stroke();
      ctx.restore();

      const inset = cell * 0.06;
      const side = cell - inset * 2;
      const radius = Math.max(2, cell * 0.16);
      const edge = Math.max(1, cell * 0.055);
      for (let index = total - 1; index >= 1; index -= 1) {
        const segment = snake[index];
        const t = 1 - index / Math.max(1, total - 1);
        const x = segment.x * cell + inset;
        const y = segment.y * cell + inset;
        const base = t < 0.34
          ? mixRgb('#8a4dff', '#5b7dff', t / 0.34)
          : t < 0.7
            ? mixRgb('#5b7dff', '#3fa8ff', (t - 0.34) / 0.36)
            : mixRgb('#3fa8ff', '#00f5d4', (t - 0.7) / 0.3);

        // Light / dark banding: alternate segments sit a stop apart.
        ctx.fillStyle = `rgb(${shadeRgb(base, index % 2 === 0 ? 1.08 : 0.72)})`;
        roundedRectPath(x, y, side, side, radius);
        ctx.fill();

        ctx.strokeStyle = `rgba(0, 245, 212, ${0.2 + t * 0.28})`;
        ctx.lineWidth = edge;
        roundedRectPath(x + edge / 2, y + edge / 2, side - edge, side - edge, radius);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        roundedRectPath(x + edge, y + edge, side - edge * 2, Math.max(1.5, side * 0.26), radius * 0.5);
        ctx.fill();

        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        const footH = Math.max(1.5, side * 0.22);
        roundedRectPath(
          x + edge,
          y + side - footH - edge,
          side - edge * 2,
          footH,
          radius * 0.45
        );
        ctx.fill();
      }
    }

    drawSnakeHead(headCenter, cell);
  }

  function drawSnakeHead(head, cell) {
    const isOverdrive = mode === 'mutant' && overdriveRemaining > 0;
    const isSlowed = mode === 'mutant' && slowRemaining > 0;

    ctx.save();
    ctx.fillStyle = isOverdrive ? '#ffd166' : isSlowed ? '#9fe8ff' : '#5cffe4';
    ctx.shadowColor = isOverdrive
      ? 'rgba(255, 209, 102, 0.9)'
      : isSlowed
        ? 'rgba(159, 232, 255, 0.9)'
        : 'rgba(0, 245, 212, 0.9)';
    ctx.shadowBlur = cell * 0.85;

    const side = cell * 0.94;
    roundedRectPath(head.x - side / 2, head.y - side / 2, side, side, cell * 0.2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    roundedRectPath(head.x - side / 2 + 1, head.y - side / 2 + 1, side - 2, side * 0.3, cell * 0.13);
    ctx.fill();

    const perpendicularX = direction.y;
    const perpendicularY = -direction.x;
    const forwardOffset = cell * 0.17;
    const lateralOffset = cell * 0.21;
    const eyeSize = Math.max(2, cell * 0.19);

    ctx.fillStyle = '#04131c';
    [-1, 1].forEach((sideSign) => {
      const eyeX = head.x + direction.x * forwardOffset + perpendicularX * lateralOffset * sideSign;
      const eyeY = head.y + direction.y * forwardOffset + perpendicularY * lateralOffset * sideSign;
      roundedRectPath(eyeX - eyeSize / 2, eyeY - eyeSize / 2, eyeSize, eyeSize, eyeSize * 0.32);
      ctx.fill();
    });

    ctx.restore();
  }

  // Food = pulsing energy core: a pixel ring of square cells plus a hot centre
  // pixel. Grid position and scoring are untouched, only the paint changes.
  function drawFood(currentFood, cell, now) {
    if (mode === 'mutant' && currentFood.kind && currentFood.kind !== 'normal') {
      drawSpecialFood(currentFood, cell, now);
      return;
    }

    const motion = state === 'running' && !prefersReducedMotion;
    const pulse = motion ? (Math.sin(now / 260) + 1) / 2 : 0.45;
    const centerX = (currentFood.x + 0.5) * cell;
    const centerY = (currentFood.y + 0.5) * cell;

    const glow = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, cell * 1.15);
    glow.addColorStop(0, 'rgba(255, 113, 202, 0.26)');
    glow.addColorStop(0.46, 'rgba(255, 113, 202, 0.11)');
    glow.addColorStop(1, 'rgba(255, 113, 202, 0)');

    ctx.save();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(centerX, centerY, cell * 1.15, 0, Math.PI * 2);
    ctx.fill();

    const ringRadius = cell * (0.33 + pulse * 0.025);
    const block = cell * 0.13;
    const blockCount = 12;
    const spin = motion ? now / 2400 : 0;

    ctx.translate(centerX, centerY);
    ctx.fillStyle = '#ff78cf';
    ctx.shadowColor = 'rgba(255, 80, 198, 0.9)';
    ctx.shadowBlur = cell * 0.55;
    for (let index = 0; index < blockCount; index += 1) {
      const angle = (index / blockCount) * Math.PI * 2 + spin;
      const size = index % 3 === 0 ? block * 1.2 : block;
      const bx = Math.cos(angle) * ringRadius;
      const by = Math.sin(angle) * ringRadius;
      ctx.fillRect(bx - size / 2, by - size / 2, size, size);
    }

    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255, 226, 250, ${0.34 + pulse * 0.26})`;
    ctx.lineWidth = Math.max(1, cell * 0.05);
    const inner = cell * (0.19 + pulse * 0.02);
    roundedRectPath(-inner, -inner, inner * 2, inner * 2, cell * 0.06);
    ctx.stroke();

    const core = cell * (0.12 + pulse * 0.045);
    ctx.fillStyle = '#ffe2fa';
    ctx.shadowColor = 'rgba(255, 230, 252, 0.95)';
    ctx.shadowBlur = cell * 0.8;
    roundedRectPath(-core, -core, core * 2, core * 2, cell * 0.045);
    ctx.fill();
    ctx.restore();
  }

  function drawSpecialFood(currentFood, cell, now) {
    const isPulse = currentFood.kind === 'pulse';
    const palette = isPulse
      ? {
          glow: '100, 231, 255',
          main: '#78f2ff',
          core: '#f2ffff',
          shadow: 'rgba(100, 231, 255, 0.95)'
        }
      : {
          glow: '255, 150, 76',
          main: '#ff9a52',
          core: '#fff1cf',
          shadow: 'rgba(255, 150, 70, 0.95)'
        };
    const motion = state === 'running' && !prefersReducedMotion;
    const pulse = motion ? (Math.sin(now / 180) + 1) / 2 : 0.45;
    const centerX = (currentFood.x + 0.5) * cell;
    const centerY = (currentFood.y + 0.5) * cell;
    const coreSize = cell * (0.2 + pulse * 0.035);

    const glow = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, cell * 1.25);
    glow.addColorStop(0, `rgba(${palette.glow}, 0.34)`);
    glow.addColorStop(0.5, `rgba(${palette.glow}, 0.12)`);
    glow.addColorStop(1, `rgba(${palette.glow}, 0)`);

    ctx.save();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(centerX, centerY, cell * 1.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(centerX, centerY);
    if (isPulse) {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = palette.main;
      ctx.shadowColor = palette.shadow;
      ctx.shadowBlur = cell * 0.8;
      roundedRectPath(-coreSize, -coreSize, coreSize * 2, coreSize * 2, cell * 0.12);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = palette.core;
      ctx.lineWidth = Math.max(1, cell * 0.06);
      ctx.beginPath();
      ctx.arc(0, 0, coreSize * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.rotate(motion ? now / 900 : 0);
      ctx.fillStyle = palette.main;
      ctx.shadowColor = palette.shadow;
      ctx.shadowBlur = cell * 0.8;
      ctx.beginPath();
      for (let index = 0; index < 3; index += 1) {
        const angle = -Math.PI / 2 + (index * Math.PI * 2) / 3;
        const px = Math.cos(angle) * coreSize * 1.25;
        const py = Math.sin(angle) * coreSize * 1.25;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = palette.core;
      ctx.beginPath();
      ctx.arc(0, 0, coreSize * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const remaining = Math.max(0, Math.min(1, specialRemaining / SPECIAL_LIFETIME_MS));
    ctx.save();
    ctx.strokeStyle = `rgba(${palette.glow}, 0.25)`;
    ctx.lineWidth = Math.max(1.5, cell * 0.08);
    ctx.beginPath();
    ctx.arc(centerX, centerY, cell * 0.46, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = palette.main;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(
      centerX,
      centerY,
      cell * 0.46,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * remaining
    );
    ctx.stroke();
    ctx.restore();
  }

  function roundedRectPath(x, y, width, height, radius) {
    const safeRadius = Math.min(radius, Math.abs(width) / 2, Math.abs(height) / 2);
    ctx.beginPath();
    ctx.moveTo(x + safeRadius, y);
    ctx.arcTo(x + width, y, x + width, y + height, safeRadius);
    ctx.arcTo(x + width, y + height, x, y + height, safeRadius);
    ctx.arcTo(x, y + height, x, y, safeRadius);
    ctx.arcTo(x, y, x + width, y, safeRadius);
    ctx.closePath();
  }

  function updateUI() {
    const isRunning = state === 'running';
    const canPause = isRunning || state === 'paused';

    elements.statusPill.dataset.state = state;
    elements.statusLabel.textContent = STATE_LABELS[state];
    elements.statusPill.setAttribute('aria-label', `状态：${STATE_LABELS[state]}`);
    elements.pauseButton.disabled = !canPause;
    elements.pauseLabel.textContent = state === 'paused' ? '继续' : '暂停';
    elements.pauseButton.setAttribute('aria-label', state === 'paused' ? '继续' : '暂停');
    elements.pauseIcon.setAttribute(
      'd',
      state === 'paused' ? 'M8 5.5 19 12 8 18.5V5.5Z' : 'M8 5v14M16 5v14'
    );
    elements.pauseIcon.setAttribute('fill', state === 'paused' ? 'currentColor' : 'none');
    elements.resetButton.disabled = state === 'idle';
    elements.readyOverlay.hidden = state !== 'idle';
    elements.pauseOverlay.hidden = state !== 'paused';

    elements.directionButtons.forEach((button) => {
      button.disabled = !isRunning;
    });
  }

  function renderHud(options = {}) {
    elements.score.textContent = formatScore(score);
    elements.best.textContent = formatScore(bestScore);
    elements.length.textContent = formatLength(snake.length);
    elements.speed.textContent = formatSpeed();

    if (options.popScore) {
      elements.score.classList.remove('mod-snake-score-pulse');
      void elements.score.offsetWidth;
      elements.score.classList.add('mod-snake-score-pulse');
    }
  }

  function presentResult(reason, isNewRecord) {
    elements.resultTitle.innerHTML = reason === 'win' ? 'GRID <span>CLEAR</span>' : 'GAME <span>OVER</span>';
    elements.resultKicker.textContent =
      reason === 'win'
        ? 'GRID_COMPLETE // PERFECT_RUN'
        : isNewRecord
          ? 'NEW_PERSONAL_BEST // RUN_COMPLETE'
          : 'SIMULATION_ENDED // SIGNAL_LOST';
    elements.resultKicker.dataset.record = String(isNewRecord);
    elements.resultReason.textContent = getResultReason(reason);
    elements.resultScore.textContent = formatScore(score);
    elements.resultBest.textContent = formatScore(bestScore);
    elements.resultLength.textContent = formatLength(snake.length);
    elements.resultSpeed.textContent = formatSpeed();
  }

  function getResultReason(reason) {
    if (reason === 'self') return '信号中断：头部与自己的身体发生了碰撞。';
    if (reason === 'win') return '完美运行：霓虹蛇占满了整张网格，没有留下任何空格。';
    return '信号中断：霓虹蛇撞上了网格边界。';
  }

  function getGameOverAnnouncement(reason) {
    if (reason === 'win') return `完美通关。最终得分 ${score} 分，长度 ${snake.length}。`;
    const reasonText = reason === 'self' ? '咬到了自己' : '撞上了边界';
    return `游戏结束。${reasonText}，最终得分 ${score} 分。`;
  }

  function openResultDialog() {
    if (disposed || state !== 'over') return;

    if (typeof elements.dialog.showModal === 'function') {
      if (!elements.dialog.open) elements.dialog.showModal();
    } else {
      elements.dialog.setAttribute('open', '');
    }

    later(() => elements.resultRetry.focus({ preventScroll: true }), 30);
  }

  function closeResultDialog() {
    if (typeof elements.dialog.close === 'function' && elements.dialog.open) {
      elements.dialog.close();
      return;
    }

    if (elements.dialog.hasAttribute('open')) {
      elements.dialog.removeAttribute('open');
      handleResultClosed();
    }
  }

  function handleResultClosed() {
    if (disposed || state !== 'over') return;
    resetToIdle({ announce: true });
    later(() => {
      if (state === 'idle') elements.startButton.focus({ preventScroll: true });
    }, 30);
  }

  function clearResultState() {
    elements.resultKicker.dataset.record = 'false';
    elements.resultTitle.innerHTML = 'GAME <span>OVER</span>';
  }

  function announce(message) {
    window.clearTimeout(announcementTimer);
    elements.announcement.textContent = '';
    announcementTimer = window.setTimeout(() => {
      if (!disposed) elements.announcement.textContent = message;
    }, 40);
    timers.add(announcementTimer);
  }

  function getTickForFoods(count) {
    const level = Math.floor(count / FOODS_PER_LEVEL);
    return Math.max(MIN_TICK, INITIAL_TICK - level * TICK_STEP);
  }

  function getEffectiveTick() {
    if (mode !== 'mutant') return currentTick;
    let tick = currentTick;
    if (slowRemaining > 0) tick *= SLOW_FACTOR;
    if (overdriveRemaining > 0) tick *= OVERDRIVE_FACTOR;
    return Math.max(MIN_EFFECTIVE_TICK, tick);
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
    if (elements.resultBestLabel) {
      elements.resultBestLabel.textContent = mode === 'mutant' ? 'MUTANT_BEST' : 'PERSONAL_BEST';
    }
    syncMutantStatus(true);
  }

  function requestModeSwitch(nextMode) {
    const target = normalizeMode(nextMode);
    if (disposed || target === mode) return;

    if (state !== 'running' && state !== 'paused') {
      applyMode(target);
      announce(`已切换至${MODE_LABELS[target]}模式。`);
      return;
    }

    pendingMode = target;
    resumeAfterModeCancel = state === 'running';
    if (state === 'running') pauseGame(false);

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
    audio.play('mode');
    mode = normalizeMode(nextMode);
    writeJSON(MODE_KEY, mode);
    bestScore = bestByMode[mode];
    if (elements.resultBestLabel) {
      elements.resultBestLabel.textContent = mode === 'mutant' ? 'MUTANT_BEST' : 'PERSONAL_BEST';
    }
    resetToIdle();
    updateModeUI();
    renderHud();
    syncMutantStatus(true);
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
    resumeAfterModeCancel = false;
    closeModeDialog();
    if (!next) return;

    applyMode(next);
    announce(`已切换至${MODE_LABELS[next]}模式。`);
    later(() => {
      if (disposed) return;
      const activeButton = elements.modeButtons.find((button) => button.dataset.mode === next);
      activeButton?.focus({ preventScroll: true });
    }, 30);
  }

  function handleModeDialogClosed() {
    if (disposed || !pendingMode) return;
    pendingMode = null;
    if (resumeAfterModeCancel && state === 'paused') resumeGame();
    resumeAfterModeCancel = false;
  }

  function syncMutantStatus(force = false) {
    if (!elements.modeStatus) return;

    const specialKind = food && food.kind !== 'normal' ? food.kind : '';
    const nextCombo = mode === 'mutant' && combo > 0 ? String(combo) : '';
    const nextSpecial = mode === 'mutant' ? specialKind : '';
    const nextEffect = mode === 'mutant'
      ? [
          slowRemaining > 0 ? 'slow' : '',
          overdriveRemaining > 0 ? 'overdrive' : ''
        ].filter(Boolean).join(' ')
      : '';
    if (elements.root.dataset.combo !== nextCombo) elements.root.dataset.combo = nextCombo;
    if (elements.root.dataset.special !== nextSpecial) elements.root.dataset.special = nextSpecial;
    if (elements.root.dataset.effect !== nextEffect) elements.root.dataset.effect = nextEffect;

    let text;
    if (mode === 'classic') {
      text = '经典规则 · 最高分独立';
    } else if (state === 'idle') {
      text = '每 3 个核心\u200b触发特殊核心';
    } else if (state === 'over') {
      text = '本局结束 · 最高分已记录';
    } else {
      const parts = [];
      if (combo >= 2) parts.push(`连击\u00a0×${combo}`);
      if (slowRemaining > 0) parts.push(`缓速\u00a0${(slowRemaining / 1000).toFixed(1)}s`);
      if (overdriveRemaining > 0) parts.push(`过载\u00a0${(overdriveRemaining / 1000).toFixed(1)}s`);
      if (specialKind) parts.push(`${FOOD_LABELS[specialKind]}\u00a0${(specialRemaining / 1000).toFixed(1)}s`);
      text = parts.length ? parts.join(' · ') : '等待连击';
    }

    if (!force && elements.modeStatus.textContent === text) return;
    elements.modeStatus.textContent = text;
  }

  function spawnFood(kind = 'normal') {
    const occupied = new Set(snake.map((segment) => `${segment.x},${segment.y}`));
    const freeCells = [];

    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        if (!occupied.has(`${x},${y}`)) freeCells.push({ x, y });
      }
    }

    return freeCells.length
      ? { ...freeCells[Math.floor(Math.random() * freeCells.length)], kind }
      : null;
  }

  function formatScore(value) {
    return String(Math.max(0, value)).padStart(3, '0');
  }

  function formatLength(value) {
    return String(value).padStart(2, '0');
  }

  function formatSpeed() {
    const tick = mode === 'mutant' ? getEffectiveTick() : currentTick;
    return `×${(INITIAL_TICK / tick).toFixed(1)}`;
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    controller.abort();
    cancelAnimationFrame(animationId);
    animationId = 0;
    if (fitFrame) {
      cancelAnimationFrame(fitFrame);
      fitFrame = 0;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();

    if (elements.dialog.open) {
      elements.dialog.close();
    }
    if (elements.modeDialog.open) {
      elements.modeDialog.close();
    }
    pendingMode = null;
    audio.dispose();
  }

  cleanup.isInProgress = () => state === 'running' || state === 'paused';
  cleanup.suspend = () => {
    if (state !== 'running') return false;
    pauseGame(true);
    return true;
  };
  cleanup.resume = () => {
    if (!disposed && state === 'paused') resumeGame();
  };

  return cleanup;
}
