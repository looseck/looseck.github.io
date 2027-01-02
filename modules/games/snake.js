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
  <div class="mod-snake-root" data-mode="classic" data-state="idle">
    <div class="brick-shell" data-brick-mode="classic" data-brick-theme="snake-classic">
      <div class="brick-shell__top">
        <div class="brick-shell__side brick-shell__side--left" aria-hidden="true"></div>
        <div class="brick-shell__side brick-shell__side--right" aria-hidden="true"></div>
        <div class="brick-shell__brand" aria-label="01 · SNAKE"><span class="brick-shell__brand-no">01</span> <span class="brick-shell__brand-sep" aria-hidden="true">·</span> <span class="brick-shell__brand-name">SNAKE</span></div>
        <div class="brick-shell__bezel">
          <div class="brick-shell__bezel-inner">
            <div class="brick-shell__screen">
              <div class="ms-lcd" data-ms-lcd data-ms-mode="classic">
                <dl class="ms-hud" aria-label="本局数据">
                  <div class="ms-hud-item ms-hud-item--primary">
                    <dt>SCORE</dt>
                    <dd><span id="mod-snake-score">000</span></dd>
                  </div>
                  <div class="ms-hud-item ms-hud-item--best">
                    <dt>BEST</dt>
                    <dd><span id="mod-snake-best">000</span></dd>
                  </div>
                  <div class="ms-hud-item">
                    <dt>LENGTH</dt>
                    <dd><span id="mod-snake-length">03</span></dd>
                  </div>
                  <div class="ms-hud-item">
                    <dt>SPEED</dt>
                    <dd><span id="mod-snake-speed">×1.0</span></dd>
                  </div>
                </dl>

                <div class="ms-stage" data-ms-stage>
                  <div class="ms-canvas-wrap" id="mod-snake-canvas-wrap">
                    <canvas
                      class="ms-canvas"
                      id="mod-snake-canvas"
                      width="640"
                      height="640"
                      tabindex="0"
                      role="img"
                      aria-label="贪吃蛇游戏区域。使用方向键、WASD、实体方向键或滑动棋盘控制。"
                    >你的浏览器不支持 Canvas。</canvas>
                  </div>
                </div>

                <div class="ms-status" data-ms-status>
                  <span class="ms-badge" data-ms-mode-badge>经典</span>
                  <span class="ms-mode-status" id="mod-snake-mode-status">经典规则 · 最高分独立</span>
                  <span class="ms-meter ms-meter--combo" data-ms-combo-meter hidden><i data-ms-combo-fill></i></span>
                  <span class="ms-meter ms-meter--effect" data-ms-effect-meter hidden><i data-ms-effect-fill></i></span>
                </div>

                <div class="ms-overlay" id="mod-snake-overlay" data-ms-overlay data-ms-view="idle" role="dialog" aria-label="贪吃蛇菜单"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="brick-shell__hinge" aria-hidden="true"></div>

      <div class="brick-shell__deck">
        <div class="brick-shell__functions" role="group" aria-label="功能键">
          <button type="button" class="brick-key brick-key--fn" id="mod-snake-power" data-snake-btn="power" aria-label="ON/OFF 开始或结束本局"><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">ON/OFF</span></button>
          <button type="button" class="brick-key brick-key--fn" id="mod-snake-pause-button" data-snake-btn="pause" aria-label="S/P 暂停" disabled><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">S/P</span></button>
          <button type="button" class="brick-key brick-key--fn" id="mod-snake-sound" data-snake-btn="sound" aria-label="SOUND 关闭按键音效" aria-pressed="true"><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">SOUND</span></button>
          <button type="button" class="brick-key brick-key--fn" id="mod-snake-reset" data-snake-btn="reset" aria-label="RESET 重开本局" disabled><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">RESET</span></button>
        </div>
        <div class="brick-shell__controls">
          <div class="brick-shell__dpad" role="group" aria-label="实体方向键">
            <button type="button" class="brick-key brick-key--round" data-snake-dir="up" aria-label="向上移动" disabled><span class="brick-key__cap" aria-hidden="true">↑</span><span class="brick-key__label">UP</span></button>
            <button type="button" class="brick-key brick-key--round" data-snake-dir="left" aria-label="向左移动" disabled><span class="brick-key__cap" aria-hidden="true">←</span><span class="brick-key__label">LEFT</span></button>
            <span class="brick-shell__cross" aria-hidden="true"></span>
            <button type="button" class="brick-key brick-key--round" data-snake-dir="right" aria-label="向右移动" disabled><span class="brick-key__cap" aria-hidden="true">→</span><span class="brick-key__label">RIGHT</span></button>
            <button type="button" class="brick-key brick-key--round" data-snake-dir="down" aria-label="向下移动" disabled><span class="brick-key__cap" aria-hidden="true">↓</span><span class="brick-key__label">DOWN</span></button>
          </div>
          <div class="brick-shell__actions">
            <button type="button" class="brick-key brick-key--big" id="mod-snake-go" data-snake-btn="go" aria-label="GO 开始或继续游戏"><span class="brick-key__cap" aria-hidden="true">GO</span></button>
          </div>
        </div>
        <div class="brick-shell__print" aria-hidden="true">
          <div class="brick-shell__print-main">
            <span class="brick-shell__print-title">BRICK GAME</span>
            <span class="brick-shell__print-sub">9999 in 1</span>
          </div>
          <div class="brick-shell__print-side">
            <svg class="brick-shell__mascot" viewBox="0 0 28 22" fill="none">
              <path d="M4 15.5h9.5a3 3 0 0 0 0-6H9.2a2.4 2.4 0 0 1 0-4.8H20" stroke="currentColor" stroke-width="2.6" stroke-linecap="square"/>
              <rect x="19" y="2" width="5" height="5" fill="currentColor" stroke="currentColor" stroke-width="1.6"/>
              <circle cx="22" cy="4.5" r="0.9" fill="var(--brick-body-main)"/>
              <rect x="2.5" y="13.5" width="3.5" height="4" fill="currentColor"/>
            </svg>
            <span class="brick-shell__print-code">LOOSECK E-0001</span>
          </div>
        </div>
      </div>
    </div>
    <p class="mod-snake-sr-only" id="mod-snake-announcement" aria-live="polite"></p>
  </div>
`;

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const $ = (selector) => container.querySelector(selector);
  const elements = {
    root: $('.mod-snake-root'),
    shell: $('.brick-shell'),
    lcd: $('.ms-lcd'),
    stage: $('.ms-stage'),
    canvas: $('#mod-snake-canvas'),
    canvasWrap: $('#mod-snake-canvas-wrap'),
    overlay: $('#mod-snake-overlay'),
    score: $('#mod-snake-score'),
    best: $('#mod-snake-best'),
    length: $('#mod-snake-length'),
    speed: $('#mod-snake-speed'),
    modeStatus: $('#mod-snake-mode-status'),
    modeBadge: $('[data-ms-mode-badge]'),
    comboMeter: $('[data-ms-combo-meter]'),
    comboFill: $('[data-ms-combo-fill]'),
    effectMeter: $('[data-ms-effect-meter]'),
    effectFill: $('[data-ms-effect-fill]'),
    powerButton: $('#mod-snake-power'),
    pauseButton: $('#mod-snake-pause-button'),
    soundButton: $('#mod-snake-sound'),
    resetButton: $('#mod-snake-reset'),
    goButton: $('#mod-snake-go'),
    directionButtons: Array.from(container.querySelectorAll('[data-snake-dir]')),
    announcement: $('#mod-snake-announcement')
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
  let confirmKind = null;
  let resumeAfterConfirm = false;
  let lastResult = null;
  let overlayView = 'idle';

  resetRound();
  bindEvents();
  updateModeUI();
  updateUI();
  renderHud();
  observeStage();
  resizeCanvas();
  draw(performance.now());

  const debug = {
    getState() {
      return {
        state,
        mode,
        direction: direction.name,
        queue: directionQueue.map((item) => item.name),
        snake: snake.map((segment) => ({ ...segment })),
        food: food ? { ...food } : null,
        score,
        tick: getEffectiveTick(),
        slowRemaining,
        overdriveRemaining,
        combo,
        specialRemaining,
        overlayView,
        confirmKind,
        pendingMode,
        viewSize
      };
    }
  };
  window.__snakeDebug = debug;

  function later(callback, delay) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (!disposed) callback();
    }, delay);
    timers.add(timer);
    return timer;
  }

  function bindEvents() {
    elements.powerButton.addEventListener('click', handlePowerClick, { signal });
    elements.pauseButton.addEventListener('click', togglePause, { signal });
    elements.soundButton.addEventListener('click', toggleSound, { signal });
    elements.resetButton.addEventListener('click', handleResetClick, { signal });
    elements.goButton.addEventListener('click', handleGoClick, { signal });
    elements.overlay.addEventListener('click', handleOverlayClick, { signal });
    syncSoundUI();

    elements.directionButtons.forEach((button) => {
      button.addEventListener(
        'click',
        () => {
          if (state !== 'running') return;
          audio.play('dir', button.dataset.snakeDir);
          queueDirection(button.dataset.snakeDir);
          flashDirectionButton(button.dataset.snakeDir);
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
    window.addEventListener('resize', scheduleCanvasResize, { signal });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleCanvasResize, { signal });
    }
  }

  function handlePowerClick() {
    if (confirmKind) return;
    if (state === 'idle') {
      startGame();
      return;
    }
    if (state === 'over') {
      audio.play('key');
      resetToIdle({ announce: true });
      return;
    }
    audio.play('key');
    openConfirm('power');
  }

  function handleResetClick() {
    if (state === 'idle' || confirmKind) return;
    if (state === 'over') {
      startGame();
      return;
    }
    audio.play('key');
    openConfirm('reset');
  }

  function handleGoClick() {
    if (state === 'idle' || state === 'over') {
      startGame();
      return;
    }
    if (state === 'paused' && !confirmKind) resumeGame();
  }

  function handleOverlayClick(event) {
    const actionButton = event.target.closest('[data-ms-action]');
    if (!actionButton || !elements.overlay.contains(actionButton)) {
      const modeButton = event.target.closest('.mod-snake-mode-button');
      if (modeButton) {
        audio.play('key');
        requestModeSwitch(modeButton.dataset.mode);
      }
      return;
    }
    const button = actionButton;
    const action = button.dataset.msAction;

    if (action === 'start' || action === 'retry') {
      startGame();
      return;
    }
    if (action === 'resume') {
      resumeGame();
      return;
    }
    if (action === 'reset-confirm') {
      audio.play('key');
      confirmKind = null;
      resumeAfterConfirm = false;
      startGame();
      return;
    }
    if (action === 'power-confirm') {
      audio.play('key');
      confirmKind = null;
      resumeAfterConfirm = false;
      resetToIdle({ announce: true });
      return;
    }
    if (action === 'idle') {
      audio.play('key');
      confirmKind = null;
      pendingMode = null;
      resumeAfterConfirm = false;
      resetToIdle({ announce: true });
      return;
    }
    if (action === 'cancel-confirm') {
      audio.play('key');
      cancelConfirm();
      return;
    }
    if (action === 'restart') {
      audio.play('key');
      openConfirm('reset');
      return;
    }
    if (action === 'switch-mode') {
      audio.play('key');
      requestModeSwitch(mode === 'classic' ? 'mutant' : 'classic');
      return;
    }
    if (action === 'mode-cancel') {
      audio.play('key');
      cancelModeSwitch();
      return;
    }
    if (action === 'mode-confirm') {
      audio.play('key');
      confirmModeSwitch();
      return;
    }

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
    audio.play(previousState === 'running' || previousState === 'paused' ? 'reset' : 'start');
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    lastResult = null;
    resetRound();
    state = 'running';
    updateUI();
    renderHud();
    syncMutantStatus(true);
    later(resizeCanvas, 0);
    draw(performance.now());
    announce('游戏开始。使用方向键、WASD、实体方向键或滑动棋盘控制贪吃蛇。');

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
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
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
    if (confirmKind) return;
    if (state === 'running') {
      pauseGame(false);
    } else if (state === 'paused') {
      resumeGame();
    }
  }

  function resetToIdle(options = {}) {
    cancelAnimationFrame(animationId);
    animationId = 0;
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    lastResult = null;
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

    lastResult = { reason, isNewRecord };
    confirmKind = null;
    audio.play('over');
    updateUI();
    renderHud();
    syncMutantStatus(true);
    draw(performance.now());
    announce(getGameOverAnnouncement(reason));
  }

  function syncSoundUI() {
    const button = elements.soundButton;
    if (!button) return;
    button.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    const label = soundOn ? 'SOUND 关闭按键音效' : 'SOUND 开启按键音效';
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
    if (disposed) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;

    if (event.code === 'Escape') {
      if (confirmKind) {
        event.preventDefault();
        cancelConfirm();
        return;
      }
      if (pendingMode) {
        event.preventDefault();
        cancelModeSwitch();
        return;
      }
      return;
    }

    if (confirmKind || overlayView === 'over') return;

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
    const button = elements.directionButtons.find((item) => item.dataset.snakeDir === dirName);
    if (!button) return;

    button.classList.add('is-pressed');
    later(() => button.classList.remove('is-pressed'), 130);
  }

  function isTypingTarget(target) {
    return target instanceof Element && Boolean(
      target.closest('input, textarea, select, [contenteditable="true"]')
    );
  }

  function isNativeControl(target) {
    return target instanceof Element && Boolean(target.closest('button, a, summary, input, textarea, select'));
  }

  function observeStage() {
    if (!('ResizeObserver' in window)) {
      window.addEventListener('resize', resizeCanvas, { signal });
      return;
    }

    resizeObserver = new ResizeObserver(scheduleCanvasResize);
    resizeObserver.observe(elements.stage);
  }

  function scheduleCanvasResize() {
    if (fitFrame) return;
    fitFrame = window.requestAnimationFrame(() => {
      fitFrame = 0;
      resizeCanvas();
    });
  }

  function resizeCanvas() {
    if (disposed) return;

    const rect = elements.stage.getBoundingClientRect();
    const size = Math.floor(Math.min(rect.width, rect.height));
    if (size <= 0) return;

    elements.canvasWrap.style.width = `${size}px`;
    elements.canvasWrap.style.height = `${size}px`;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelSize = Math.max(1, Math.round(size * dpr));
    viewSize = size;

    if (elements.canvas.width !== pixelSize || elements.canvas.height !== pixelSize) {
      elements.canvas.width = pixelSize;
      elements.canvas.height = pixelSize;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    draw(performance.now());
  }

  function draw(now) {
    if (!viewSize) return;

    const cell = viewSize / GRID_SIZE;
    ctx.clearRect(0, 0, viewSize, viewSize);
    drawBackground(cell);
    drawWall(cell);
    if (food) drawFood(food, cell, now);
    drawSnake(cell, now);
  }

  function drawBackground(cell) {
    const isMutant = mode === 'mutant';
    ctx.fillStyle = isMutant ? '#050A14' : '#B7C2A6';
    ctx.fillRect(0, 0, viewSize, viewSize);

    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = isMutant ? 'rgba(0, 245, 212, 0.07)' : 'rgba(26, 36, 27, 0.08)';
    ctx.beginPath();
    for (let index = 1; index < GRID_SIZE; index += 1) {
      const offset = Math.round(index * cell) + 0.5;
      ctx.moveTo(offset, 0);
      ctx.lineTo(offset, viewSize);
      ctx.moveTo(0, offset);
      ctx.lineTo(viewSize, offset);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawWall(cell) {
    const isMutant = mode === 'mutant';
    const lw = Math.max(1.6, Math.min(3, cell * 0.12));
    ctx.save();
    ctx.lineWidth = lw;
    ctx.strokeStyle = isMutant ? '#00F5D4' : '#1A241B';
    ctx.strokeRect(lw / 2, lw / 2, viewSize - lw, viewSize - lw);
    if (isMutant) {
      ctx.lineWidth = Math.max(1, lw * 0.45);
      ctx.strokeStyle = 'rgba(138, 77, 255, 0.62)';
      ctx.strokeRect(lw + 1, lw + 1, viewSize - (lw + 1) * 2, viewSize - (lw + 1) * 2);
    }
    ctx.restore();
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

  function shadeRgb(rgb, factor) {
    return rgb
      .map((value) => Math.max(0, Math.min(255, Math.round(value * factor))))
      .join(', ');
  }

  function drawSnake(cell, now) {
    if (!snake.length) return;
    if (mode === 'mutant') drawMutantSnake(cell, now);
    else drawClassicSnake(cell);
  }

  function drawClassicSnake(cell) {
    const total = snake.length;
    for (let index = total - 1; index >= 1; index -= 1) {
      const segment = snake[index];
      const inset = cell * 0.1;
      const side = cell - inset * 2;
      const x = segment.x * cell + inset;
      const y = segment.y * cell + inset;
      ctx.fillStyle = '#1A241B';
      ctx.fillRect(x, y, side, side);
      ctx.fillStyle = 'rgba(183, 194, 166, 0.22)';
      ctx.fillRect(x + side * 0.16, y + side * 0.16, side * 0.36, Math.max(1, side * 0.16));
    }

    const head = snake[0];
    const side = cell * 0.9;
    const x = (head.x + 0.5) * cell - side / 2;
    const y = (head.y + 0.5) * cell - side / 2;
    ctx.fillStyle = '#1A241B';
    ctx.fillRect(x, y, side, side);
    drawSnakeEyes(head.x * cell + cell / 2, head.y * cell + cell / 2, cell, '#B7C2A6', 0.19);
  }

  function drawMutantSnake(cell, now) {
    const total = snake.length;
    const motion = state === 'running' && !prefersReducedMotion;

    for (let index = total - 1; index >= 1; index -= 1) {
      const segment = snake[index];
      const t = 1 - index / Math.max(1, total - 1);
      const inset = cell * 0.075;
      const side = cell - inset * 2;
      const x = segment.x * cell + inset;
      const y = segment.y * cell + inset;
      const radius = Math.max(1.5, cell * 0.15);
      const base = mixRgb('#24E2A8', '#00F5D4', t);

      ctx.save();
      if (motion) {
        ctx.shadowColor = 'rgba(0, 245, 212, 0.55)';
        ctx.shadowBlur = cell * 0.28;
      }
      ctx.fillStyle = `rgb(${shadeRgb(base, index % 2 === 0 ? 1.04 : 0.86)})`;
      roundedRectPath(x, y, side, side, radius);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = `rgba(230, 255, 251, ${0.16 + t * 0.26})`;
      ctx.lineWidth = Math.max(1, cell * 0.045);
      roundedRectPath(x + 0.5, y + 0.5, side - 1, side - 1, radius * 0.85);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(
        x + side * 0.18,
        y + side * 0.14,
        side * 0.48,
        Math.max(1, side * 0.13)
      );
    }

    const head = snake[0];
    const center = { x: (head.x + 0.5) * cell, y: (head.y + 0.5) * cell };
    const isOverdrive = overdriveRemaining > 0;
    const isSlowed = slowRemaining > 0;
    const fill = isOverdrive ? '#FFCC33' : isSlowed ? '#9FE8FF' : '#5CFFE4';
    const glow = isOverdrive
      ? 'rgba(255, 51, 102, 0.85)'
      : isSlowed
        ? 'rgba(159, 232, 255, 0.85)'
        : 'rgba(0, 245, 212, 0.85)';
    const side = cell * 0.92;

    ctx.save();
    if (motion) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = cell * 0.55;
    }
    ctx.fillStyle = fill;
    roundedRectPath(center.x - side / 2, center.y - side / 2, side, side, cell * 0.17);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fillRect(
      center.x - side / 2 + side * 0.12,
      center.y - side / 2 + side * 0.12,
      side * 0.5,
      Math.max(1, side * 0.14)
    );

    if (isOverdrive && motion) {
      const pulse = (Math.sin(now / 140) + 1) / 2;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 51, 102, ${0.5 + pulse * 0.35})`;
      ctx.lineWidth = Math.max(1.5, cell * 0.09);
      ctx.beginPath();
      ctx.arc(center.x, center.y, cell * (0.62 + pulse * 0.1), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (isSlowed) {
      ctx.fillStyle = '#E6FFFB';
      const shard = Math.max(1.5, cell * 0.1);
      [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
        [0.44, 0.44]
      ].forEach(([ox, oy]) => {
        ctx.fillRect(center.x + ox * cell - shard / 2, center.y + oy * cell - shard / 2, shard, shard);
      });
    }

    drawSnakeEyes(center.x, center.y, cell, '#04131c', 0.19);
  }

  function drawSnakeEyes(centerX, centerY, cell, color, sizeRatio) {
    const perpendicularX = direction.y;
    const perpendicularY = -direction.x;
    const forwardOffset = cell * 0.16;
    const lateralOffset = cell * 0.2;
    const eyeSize = Math.max(2, cell * sizeRatio);

    ctx.fillStyle = color;
    [-1, 1].forEach((sideSign) => {
      const eyeX = centerX + direction.x * forwardOffset + perpendicularX * lateralOffset * sideSign;
      const eyeY = centerY + direction.y * forwardOffset + perpendicularY * lateralOffset * sideSign;
      ctx.fillRect(eyeX - eyeSize / 2, eyeY - eyeSize / 2, eyeSize, eyeSize);
    });
  }

  function drawFood(currentFood, cell, now) {
    if (mode === 'classic') {
      drawClassicFood(currentFood, cell, now);
      return;
    }
    if (currentFood.kind && currentFood.kind !== 'normal') {
      drawSpecialFood(currentFood, cell, now);
      return;
    }
    drawMutantFood(currentFood, cell, now);
  }

  function drawClassicFood(currentFood, cell, now) {
    const motion = state === 'running' && !prefersReducedMotion;
    const frame = motion ? Math.floor(now / 420) % 2 : 0;
    const centerX = (currentFood.x + 0.5) * cell;
    const centerY = (currentFood.y + 0.5) * cell;
    const unit = Math.max(2, cell * 0.13);
    const core = cell * (frame ? 0.36 : 0.42);

    ctx.fillStyle = '#1A241B';
    ctx.fillRect(centerX - core / 2, centerY - core / 2, core, core);
    const offsets = [-1, 0, 1];
    offsets.forEach((row) => {
      offsets.forEach((col) => {
        if (row === 0 && col === 0) return;
        const size = (row === 0 || col === 0) ? unit : unit * (frame ? 0.72 : 0.9);
        const gap = cell * 0.27;
        ctx.fillRect(centerX + col * gap - size / 2, centerY + row * gap - size / 2, size, size);
      });
    });
  }

  function drawMutantFood(currentFood, cell, now) {
    const motion = state === 'running' && !prefersReducedMotion;
    const pulse = motion ? (Math.sin(now / 260) + 1) / 2 : 0.45;
    const centerX = (currentFood.x + 0.5) * cell;
    const centerY = (currentFood.y + 0.5) * cell;

    const glow = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, cell * 1.1);
    glow.addColorStop(0, 'rgba(255, 204, 51, 0.28)');
    glow.addColorStop(0.48, 'rgba(255, 204, 51, 0.1)');
    glow.addColorStop(1, 'rgba(255, 204, 51, 0)');

    ctx.save();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(centerX, centerY, cell * 1.1, 0, Math.PI * 2);
    ctx.fill();

    const ringRadius = cell * (0.32 + pulse * 0.025);
    const block = Math.max(2, cell * 0.13);
    const blockCount = 12;
    const spin = motion ? now / 2400 : 0;

    ctx.translate(centerX, centerY);
    ctx.fillStyle = '#FFCC33';
    ctx.shadowColor = 'rgba(255, 204, 51, 0.85)';
    ctx.shadowBlur = cell * 0.45;
    for (let index = 0; index < blockCount; index += 1) {
      const angle = (index / blockCount) * Math.PI * 2 + spin;
      const size = index % 3 === 0 ? block * 1.2 : block;
      ctx.fillRect(
        Math.cos(angle) * ringRadius - size / 2,
        Math.sin(angle) * ringRadius - size / 2,
        size,
        size
      );
    }

    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255, 232, 160, ${0.34 + pulse * 0.26})`;
    ctx.lineWidth = Math.max(1, cell * 0.05);
    const inner = cell * (0.19 + pulse * 0.02);
    roundedRectPath(-inner, -inner, inner * 2, inner * 2, cell * 0.06);
    ctx.stroke();

    const core = cell * (0.12 + pulse * 0.045);
    ctx.fillStyle = '#FFF6D8';
    ctx.shadowColor = 'rgba(255, 246, 216, 0.9)';
    ctx.shadowBlur = cell * 0.55;
    roundedRectPath(-core, -core, core * 2, core * 2, cell * 0.045);
    ctx.fill();
    ctx.restore();
  }

  function drawSpecialFood(currentFood, cell, now) {
    const isPulse = currentFood.kind === 'pulse';
    const palette = isPulse
      ? {
          glow: '125, 255, 155',
          main: '#7DFF9B',
          core: '#F2FFFF',
          shadow: 'rgba(125, 255, 155, 0.9)'
        }
      : {
          glow: '255, 51, 102',
          main: '#FF3366',
          core: '#FFF1CF',
          shadow: 'rgba(255, 51, 102, 0.9)'
        };
    const motion = state === 'running' && !prefersReducedMotion;
    const pulse = motion ? (Math.sin(now / 180) + 1) / 2 : 0.45;
    const centerX = (currentFood.x + 0.5) * cell;
    const centerY = (currentFood.y + 0.5) * cell;
    const coreSize = cell * (0.2 + pulse * 0.035);

    const glow = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, cell * 1.2);
    glow.addColorStop(0, `rgba(${palette.glow}, 0.36)`);
    glow.addColorStop(0.5, `rgba(${palette.glow}, 0.13)`);
    glow.addColorStop(1, `rgba(${palette.glow}, 0)`);

    ctx.save();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(centerX, centerY, cell * 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(centerX, centerY);
    if (isPulse) {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = palette.main;
      ctx.shadowColor = palette.shadow;
      ctx.shadowBlur = cell * 0.6;
      roundedRectPath(-coreSize, -coreSize, coreSize * 2, coreSize * 2, cell * 0.1);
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
      ctx.shadowBlur = cell * 0.6;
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
    ctx.lineCap = 'butt';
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

  function getOverlayView() {
    if (confirmKind === 'reset' || confirmKind === 'power') return 'confirm';
    if (confirmKind === 'mode') return 'mode-confirm';
    if (state === 'idle') return 'idle';
    if (state === 'paused') return 'paused';
    if (state === 'over') return 'over';
    return 'none';
  }

  function updateUI() {
    const isRunning = state === 'running';
    const canPause = isRunning || state === 'paused';
    overlayView = getOverlayView();
    const hasOverlay = overlayView !== 'none';

    elements.root.dataset.state = state;
    elements.lcd.dataset.msView = overlayView;
    elements.lcd.classList.toggle('has-overlay', hasOverlay);
    elements.modeBadge.textContent = MODE_LABELS[mode];

    elements.pauseButton.disabled = !canPause || Boolean(confirmKind);
    elements.pauseButton.setAttribute(
      'aria-label',
      state === 'paused' ? 'S/P 继续' : 'S/P 暂停'
    );
    elements.pauseButton.classList.toggle('is-active', state === 'paused');
    elements.resetButton.disabled = state === 'idle' || Boolean(confirmKind);
    elements.goButton.disabled = isRunning || Boolean(confirmKind);
    elements.goButton.setAttribute(
      'aria-label',
      state === 'paused' ? 'GO 继续游戏' : state === 'over' ? 'GO 再来一局' : 'GO 开始游戏'
    );

    elements.directionButtons.forEach((button) => {
      button.disabled = !isRunning;
    });

    renderOverlay();
  }

  function renderOverlay() {
    const view = overlayView;
    elements.overlay.dataset.msView = view;
    if (view === 'none') {
      elements.overlay.hidden = true;
      elements.overlay.innerHTML = '';
      return;
    }

    elements.overlay.hidden = false;
    if (view === 'idle') {
      elements.overlay.innerHTML = renderIdleOverlay();
      return;
    }
    if (view === 'paused') {
      elements.overlay.innerHTML = renderPausedOverlay();
      return;
    }
    if (view === 'confirm') {
      elements.overlay.innerHTML = renderConfirmOverlay();
      return;
    }
    if (view === 'mode-confirm') {
      elements.overlay.innerHTML = renderModeConfirmOverlay();
      return;
    }
    elements.overlay.innerHTML = renderOverOverlay();
  }

  function renderModeButtons() {
    return `
      <div class="ms-mode-switch mod-snake-mode-switch" role="group" aria-label="游戏模式">
        <button class="ms-mode-button mod-snake-mode-button" type="button" data-mode="classic" aria-pressed="${mode === 'classic'}">
          <span class="ms-mode-button-name">经典</span>
          <span class="ms-mode-button-sub">像素 LCD</span>
        </button>
        <button class="ms-mode-button mod-snake-mode-button" type="button" data-mode="mutant" aria-pressed="${mode === 'mutant'}">
          <span class="ms-mode-button-name">异变</span>
          <span class="ms-mode-button-sub">霓虹蛇</span>
        </button>
      </div>
    `;
  }

  function renderRules() {
    if (mode === 'classic') {
      return '<p class="ms-rules">吃核心 +10 分，每 3 个提速一级；撞墙或咬到自己结束。</p>';
    }
    return '<p class="ms-rules">每 3 个普通核心刷出限时特殊核心：脉冲缓速 2s，风险过载 5s；5 秒内连吃叠连击，最高 ×2。</p>';
  }

  function renderIdleOverlay() {
    const classicBest = formatScore(bestByMode.classic);
    const mutantBest = formatScore(bestByMode.mutant);
    return `
      <div class="ms-overlay-inner ms-overlay-inner--idle">
        <p class="ms-overlay-kicker">SNAKE // GRID 20×20</p>
        <h2 class="ms-overlay-title">贪吃蛇</h2>
        <p class="ms-overlay-sub">BRICK GAME · 像素机内屏</p>
        ${renderModeButtons()}
        <p class="ms-best-line">经典最高 ${classicBest} · 异变最高 ${mutantBest}</p>
        ${renderRules()}
        <button class="ms-btn ms-btn--primary" id="mod-snake-start" type="button" data-ms-action="start">开始游戏</button>
        <p class="ms-overlay-hint">↑↓←→ / WASD / 滑动转向 · S/P 暂停</p>
      </div>
    `;
  }

  function renderPausedOverlay() {
    return `
      <div class="ms-overlay-inner ms-overlay-inner--paused">
        <p class="ms-overlay-kicker">PAUSED // SIMULATION_PAUSED</p>
        <h2 class="ms-overlay-title">已暂停</h2>
        <dl class="ms-overlay-stats">
          <div><dt>SCORE</dt><dd>${formatScore(score)}</dd></div>
          <div><dt>LENGTH</dt><dd>${formatLength(snake.length)}</dd></div>
          <div><dt>SPEED</dt><dd>${formatSpeed()}</dd></div>
          <div><dt>BEST</dt><dd>${formatScore(bestScore)}</dd></div>
        </dl>
        <div class="ms-overlay-actions ms-overlay-actions--stack">
          <button class="ms-btn ms-btn--primary" id="mod-snake-resume" type="button" data-ms-action="resume">继续游戏</button>
          <div class="ms-overlay-row">
            <button class="ms-btn ms-btn--ghost ms-btn--small" id="mod-snake-restart" type="button" data-ms-action="restart">重新开始</button>
            <button class="ms-btn ms-btn--ghost ms-btn--small" id="mod-snake-switch-mode" type="button" data-ms-action="switch-mode">切换模式</button>
            <button class="ms-btn ms-btn--ghost ms-btn--small" id="mod-snake-idle" type="button" data-ms-action="idle">返回待机</button>
          </div>
        </div>
        <p class="ms-overlay-hint">${renderRulesText()}</p>
      </div>
    `;
  }

  function renderRulesText() {
    return mode === 'classic'
      ? '经典规则 · 最高分独立 · 空格暂停'
      : '异变规则 · 每 3 个核心触发特殊核心 · 最高分独立';
  }

  function renderConfirmOverlay() {
    const isPower = confirmKind === 'power';
    return `
      <div class="ms-overlay-inner ms-overlay-inner--confirm">
        <p class="ms-overlay-kicker">${isPower ? 'POWER_OFF // CONFIRM' : 'RESET // CONFIRM'}</p>
        <h2 class="ms-overlay-title">${isPower ? '结束本局？' : '重新开始？'}</h2>
        <p class="ms-overlay-copy">${isPower ? '本局进度将结束并返回待机，最高分已记录。' : '当前对局进度将清空，重新开始一局。'}</p>
        <div class="ms-overlay-row ms-overlay-row--confirm">
          <button class="ms-btn ms-btn--ghost" id="mod-snake-confirm-cancel" type="button" data-ms-action="cancel-confirm">继续本局</button>
          <button class="ms-btn ms-btn--primary" id="mod-snake-confirm-ok" type="button" data-ms-action="${isPower ? 'power-confirm' : 'reset-confirm'}">${isPower ? '结束本局' : '重新开始'}</button>
        </div>
      </div>
    `;
  }

  function renderModeConfirmOverlay() {
    const target = normalizeMode(pendingMode);
    return `
      <div class="ms-overlay-inner ms-overlay-inner--confirm">
        <p class="ms-overlay-kicker">MODE_SWITCH // CONFIRM</p>
        <h2 class="ms-overlay-title" id="mod-snake-mode-dialog-title">切换至${MODE_LABELS[target]}模式？</h2>
        <p class="ms-overlay-copy" id="mod-snake-mode-dialog-copy">当前对局进行中，切换后本局将结束并返回待机。${MODE_LABELS[mode]}模式的最高分不会被影响。</p>
        <div class="ms-overlay-row ms-overlay-row--confirm">
          <button class="ms-btn ms-btn--ghost" id="mod-snake-mode-cancel" type="button" data-ms-action="mode-cancel">继续本局</button>
          <button class="ms-btn ms-btn--primary" id="mod-snake-mode-confirm" type="button" data-ms-action="mode-confirm">结束并切换</button>
        </div>
      </div>
    `;
  }

  function renderOverOverlay() {
    const result = lastResult || { reason: 'wall', isNewRecord: false };
    const isWin = result.reason === 'win';
    return `
      <div class="ms-overlay-inner ms-overlay-inner--over" id="mod-snake-result">
        <p class="ms-overlay-kicker" data-record="${result.isNewRecord}">${isWin ? 'GRID_COMPLETE // PERFECT_RUN' : result.isNewRecord ? 'NEW_PERSONAL_BEST // RUN_COMPLETE' : 'SIMULATION_ENDED // GAME_OVER'}</p>
        <h2 class="ms-overlay-title" id="mod-snake-result-title">${isWin ? 'GRID CLEAR' : 'GAME OVER'}</h2>
        <p class="ms-overlay-copy" id="mod-snake-result-reason">${getResultReason(result.reason)}</p>
        <div class="ms-overlay-score">
          <div>
            <span class="ms-overlay-score-label">SCORE</span>
            <strong class="ms-overlay-score-value" id="mod-snake-result-score">${formatScore(score)}</strong>
          </div>
          <div>
            <span class="ms-overlay-score-label" id="mod-snake-result-best-label">${mode === 'mutant' ? 'MUTANT_BEST' : 'PERSONAL_BEST'}</span>
            <strong class="ms-overlay-score-value" id="mod-snake-result-best">${formatScore(bestScore)}</strong>
          </div>
        </div>
        <dl class="ms-overlay-stats">
          <div><dt>LENGTH</dt><dd id="mod-snake-result-length">${formatLength(snake.length)}</dd></div>
          <div><dt>SPEED</dt><dd id="mod-snake-result-speed">${formatSpeed()}</dd></div>
        </dl>
        ${result.isNewRecord ? '<p class="ms-new-best">NEW BEST · 新纪录</p>' : ''}
        <div class="ms-overlay-row ms-overlay-row--confirm">
          <button class="ms-btn ms-btn--primary" id="mod-snake-retry" type="button" data-ms-action="retry">再来一局</button>
          <button class="ms-btn ms-btn--ghost" id="mod-snake-back" type="button" data-ms-action="idle">返回待机</button>
        </div>
      </div>
    `;
  }

  function renderHud(options = {}) {
    elements.score.textContent = formatScore(score);
    elements.best.textContent = formatScore(bestScore);
    elements.length.textContent = formatLength(snake.length);
    elements.speed.textContent = formatSpeed();

    if (options.popScore) {
      elements.score.classList.remove('ms-score-pop');
      void elements.score.offsetWidth;
      elements.score.classList.add('ms-score-pop');
    }
  }

  function getResultReason(reason) {
    if (reason === 'self') return '咬到了自己：蛇头撞上了身体。';
    if (reason === 'win') return '完美通关：贪吃蛇占满了整张网格。';
    return '撞上了边界：蛇头越出了 20×20 网格。';
  }

  function getGameOverAnnouncement(reason) {
    if (reason === 'win') return `完美通关。最终得分 ${score} 分，长度 ${snake.length}。`;
    const reasonText = reason === 'self' ? '咬到了自己' : '撞上了边界';
    return `游戏结束。${reasonText}，最终得分 ${score} 分。`;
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
    elements.root.dataset.mode = nextMode;
    elements.shell.dataset.brickMode = nextMode === 'mutant' ? 'overclock' : 'classic';
    elements.shell.dataset.brickTheme = nextMode === 'mutant' ? 'snake-mutant' : 'snake-classic';
    elements.lcd.dataset.msMode = nextMode === 'mutant' ? 'overclock' : 'classic';
    if (elements.modeBadge) elements.modeBadge.textContent = MODE_LABELS[nextMode];
    syncMutantStatus(true);
  }

  function openConfirm(kind) {
    if (disposed || confirmKind) return;
    const wasRunning = state === 'running';
    if (wasRunning) {
      pauseGame(false);
    } else if (state !== 'paused') {
      return;
    }
    resumeAfterConfirm = wasRunning;
    confirmKind = kind;
    updateUI();
  }

  function cancelConfirm() {
    if (!confirmKind) return;
    if (confirmKind === 'mode') {
      cancelModeSwitch();
      return;
    }
    const shouldResume = resumeAfterConfirm;
    confirmKind = null;
    resumeAfterConfirm = false;
    if (shouldResume && state === 'paused') {
      resumeGame();
    } else {
      updateUI();
    }
  }

  function requestModeSwitch(nextMode) {
    const target = normalizeMode(nextMode);
    if (disposed || target === mode || confirmKind) return;

    if (state !== 'running' && state !== 'paused') {
      applyMode(target);
      announce(`已切换至${MODE_LABELS[target]}模式。`);
      return;
    }

    pendingMode = target;
    openConfirm('mode');
    // 从暂停层进入模式确认时，“继续本局”直接恢复对局。
    if (confirmKind === 'mode' && state === 'paused') resumeAfterConfirm = true;
  }

  function applyMode(nextMode) {
    audio.play('mode');
    mode = normalizeMode(nextMode);
    writeJSON(MODE_KEY, mode);
    bestScore = bestByMode[mode];
    resetToIdle();
    updateModeUI();
    renderHud();
    syncMutantStatus(true);
    scheduleCanvasResize();
  }

  function cancelModeSwitch() {
    const shouldResume = resumeAfterConfirm;
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    if (shouldResume && state === 'paused') {
      resumeGame();
    } else {
      updateUI();
    }
  }

  function confirmModeSwitch() {
    const next = pendingMode;
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    if (!next) {
      updateUI();
      return;
    }

    applyMode(next);
    announce(`已切换至${MODE_LABELS[next]}模式。`);
    later(() => {
      if (disposed) return;
      const activeButton = elements.overlay.querySelector(`.mod-snake-mode-button[data-mode="${next}"]`);
      activeButton?.focus({ preventScroll: true });
    }, 30);
  }

  function syncMutantStatus(force = false) {
    if (!elements.modeStatus) return;

    const isMutant = mode === 'mutant';
    const specialKind = food && food.kind !== 'normal' ? food.kind : '';
    const nextCombo = isMutant && combo > 0 ? String(combo) : '';
    const nextSpecial = isMutant ? specialKind : '';
    const nextEffect = isMutant
      ? [
          slowRemaining > 0 ? 'slow' : '',
          overdriveRemaining > 0 ? 'overdrive' : ''
        ].filter(Boolean).join(' ')
      : '';
    if (elements.root.dataset.combo !== nextCombo) elements.root.dataset.combo = nextCombo;
    if (elements.root.dataset.special !== nextSpecial) elements.root.dataset.special = nextSpecial;
    if (elements.root.dataset.effect !== nextEffect) elements.root.dataset.effect = nextEffect;

    let text;
    if (!isMutant) {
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

    if (force || elements.modeStatus.textContent !== text) {
      elements.modeStatus.textContent = text;
    }

    const running = state === 'running';
    const comboActive = isMutant && running && combo > 0;
    if (elements.comboMeter) {
      elements.comboMeter.hidden = !comboActive;
      if (comboActive) {
        const remaining = Math.max(0, COMBO_WINDOW_MS - (runElapsed - lastEatAt));
        elements.comboFill.style.width = `${Math.round((remaining / COMBO_WINDOW_MS) * 100)}%`;
        elements.comboMeter.title = `连击倒计时 ${(remaining / 1000).toFixed(1)}s`;
      }
    }

    if (elements.effectMeter) {
      let effectKind = '';
      let effectRemaining = 0;
      let effectTotal = 1;
      if (isMutant && running && slowRemaining > 0) {
        effectKind = 'slow';
        effectRemaining = slowRemaining;
        effectTotal = SLOW_MS;
      } else if (isMutant && running && overdriveRemaining > 0) {
        effectKind = 'overdrive';
        effectRemaining = overdriveRemaining;
        effectTotal = OVERDRIVE_MS;
      } else if (isMutant && running && specialKind) {
        effectKind = specialKind;
        effectRemaining = specialRemaining;
        effectTotal = SPECIAL_LIFETIME_MS;
      }
      elements.effectMeter.hidden = !effectKind;
      elements.effectMeter.dataset.kind = effectKind;
      if (effectKind) {
        elements.effectFill.style.width = `${Math.round((effectRemaining / effectTotal) * 100)}%`;
        elements.effectMeter.title =
          effectKind === 'slow'
            ? `缓速剩余 ${(effectRemaining / 1000).toFixed(1)}s`
            : effectKind === 'overdrive'
              ? `过载剩余 ${(effectRemaining / 1000).toFixed(1)}s`
              : `${FOOD_LABELS[effectKind]}剩余 ${(effectRemaining / 1000).toFixed(1)}s`;
      }
    }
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

    pendingMode = null;
    confirmKind = null;
    resumeAfterConfirm = false;
    if (elements.overlay) elements.overlay.innerHTML = '';
    if (window.__snakeDebug === debug) {
      try { delete window.__snakeDebug; } catch (error) { window.__snakeDebug = undefined; }
    }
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
