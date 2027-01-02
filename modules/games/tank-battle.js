import * as core from './tank-battle-core.js';
import { createAudio } from './tank-battle-audio.js';
import { readJSON, readNumber, writeJSON, writeNumber } from '../../shared/storage.js';

export const id = 'tank-battle';
export const title = '坦克大战';
export const status = 'available';

const BEST_KEY = 'mod-tank-best';
const MUTANT_BEST_KEY = 'mod-tank-best-mutant';
const MODE_KEY = 'mod-tank-mode-v1';
const SOUND_KEY = 'mod-tank-sound-v1';

const MODES = Object.freeze(['classic', 'mutant']);
const MODE_LABELS = Object.freeze({ classic: '经典', mutant: '异变' });
const PICKUP_LABELS = Object.freeze({
  shield: '护盾 6 秒',
  repair: '基地围墙修复',
  freeze: '敌军时停 4 秒'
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
const FIRE_KEYS = new Set(['Space', 'KeyJ', 'KeyK']);

const TEMPLATE = `
  <div class="mod-tank-root" data-mode="classic" data-state="idle">
    <div class="brick-shell" data-brick-mode="classic" data-brick-theme="tank-classic">
      <div class="brick-shell__top">
        <div class="brick-shell__side brick-shell__side--left" aria-hidden="true"></div>
        <div class="brick-shell__side brick-shell__side--right" aria-hidden="true"></div>
        <div class="brick-shell__brand" aria-label="13 · TANK"><span class="brick-shell__brand-no">13</span> <span class="brick-shell__brand-sep" aria-hidden="true">·</span> <span class="brick-shell__brand-name">TANK</span></div>
        <div class="brick-shell__bezel">
          <div class="brick-shell__bezel-inner">
            <div class="brick-shell__screen">
              <div class="mt-lcd" data-mt-lcd data-mt-mode="classic">
                <div class="mt-field" id="mod-tank-field" data-mt-field>
                  <div class="mt-canvas-wrap" id="mod-tank-canvas-wrap">
                    <canvas
                      class="mt-canvas"
                      id="mod-tank-canvas"
                      width="512"
                      height="512"
                      tabindex="0"
                      role="img"
                      aria-label="坦克大战点阵战场。使用方向键、WASD、实体方向键或拖动战场移动，FIRE 或空格开火。"
                    >你的浏览器不支持 Canvas。</canvas>
                  </div>
                </div>
                <dl class="mt-hud" aria-label="本局数据">
                  <div class="mt-hud-item mt-hud-item--primary">
                    <dt>SCORE</dt>
                    <dd><span id="mod-tank-score">000000</span></dd>
                  </div>
                  <div class="mt-hud-item mt-hud-item--best">
                    <dt>HI</dt>
                    <dd><span id="mod-tank-best">000000</span></dd>
                  </div>
                  <div class="mt-hud-item">
                    <dt>STAGE</dt>
                    <dd><span id="mod-tank-stage">01</span></dd>
                  </div>
                  <div class="mt-hud-item">
                    <dt>ENEMY</dt>
                    <dd><span id="mod-tank-remaining">08</span></dd>
                  </div>
                  <div class="mt-hud-item">
                    <dt>LIVES</dt>
                    <dd><span id="mod-tank-lives">×3</span></dd>
                  </div>
                  <div class="mt-hud-item mt-hud-item--energy" data-mt-energy hidden>
                    <dt>OVERCLOCK</dt>
                    <dd class="mt-energy" data-mt-energy-bars aria-label="超频能量"><i></i><i></i><i></i><i></i></dd>
                  </div>
                </dl>
                <div class="mt-status" data-mt-status>
                  <span class="mt-badge" data-mt-mode-badge>经典</span>
                  <span class="mt-mode-status" id="mod-tank-mode-status">守卫基地 · 经典规则</span>
                </div>
                <div class="mt-overlay" id="mod-tank-overlay" data-mt-overlay data-mt-view="idle" role="dialog" aria-label="坦克大战菜单"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="brick-shell__hinge" aria-hidden="true"></div>

      <div class="brick-shell__deck">
        <div class="brick-shell__functions" role="group" aria-label="功能键">
          <button type="button" class="brick-key brick-key--fn" id="mod-tank-power" data-tank-btn="power" aria-label="ON/OFF 开始或结束本局"><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">ON/OFF</span></button>
          <button type="button" class="brick-key brick-key--fn" id="mod-tank-pause-button" data-tank-btn="pause" aria-label="S/P 暂停" disabled><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">S/P</span></button>
          <button type="button" class="brick-key brick-key--fn" id="mod-tank-sound" data-tank-btn="sound" aria-label="SOUND 关闭按键音效" aria-pressed="true"><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">SOUND</span></button>
          <button type="button" class="brick-key brick-key--fn" id="mod-tank-reset" data-tank-btn="reset" aria-label="RESET 重开本局" disabled><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">RESET</span></button>
        </div>
        <div class="brick-shell__controls">
          <div class="brick-shell__dpad" role="group" aria-label="实体方向键">
            <button type="button" class="brick-key brick-key--round" data-tank-dir="up" aria-label="向上移动" disabled><span class="brick-key__cap" aria-hidden="true">↑</span><span class="brick-key__label">UP</span></button>
            <button type="button" class="brick-key brick-key--round" data-tank-dir="left" aria-label="向左移动" disabled><span class="brick-key__cap" aria-hidden="true">←</span><span class="brick-key__label">LEFT</span></button>
            <span class="brick-shell__cross" aria-hidden="true"></span>
            <button type="button" class="brick-key brick-key--round" data-tank-dir="right" aria-label="向右移动" disabled><span class="brick-key__cap" aria-hidden="true">→</span><span class="brick-key__label">RIGHT</span></button>
            <button type="button" class="brick-key brick-key--round" data-tank-dir="down" aria-label="向下移动" disabled><span class="brick-key__cap" aria-hidden="true">↓</span><span class="brick-key__label">DOWN</span></button>
          </div>
          <div class="brick-shell__actions">
            <button type="button" class="brick-key brick-key--big" id="mod-tank-fire" data-tank-btn="fire" aria-label="FIRE 开始游戏"><span class="brick-key__cap" aria-hidden="true">FIRE</span></button>
          </div>
        </div>
        <div class="brick-shell__print" aria-hidden="true">
          <div class="brick-shell__print-main">
            <span class="brick-shell__print-title">BRICK GAME</span>
            <span class="brick-shell__print-sub">9999 in 1</span>
          </div>
          <div class="brick-shell__print-side">
            <svg class="brick-shell__mascot" viewBox="0 0 28 22" fill="none">
              <rect x="3" y="9" width="16" height="9" fill="currentColor"/>
              <rect x="7" y="5" width="8" height="5" fill="currentColor"/>
              <rect x="10" y="1.5" width="2.4" height="5" fill="currentColor"/>
              <rect x="3" y="6" width="2.2" height="4" fill="currentColor"/>
              <rect x="16.8" y="6" width="2.2" height="4" fill="currentColor"/>
              <rect x="19" y="12.5" width="5" height="2.4" fill="currentColor"/>
            </svg>
            <span class="brick-shell__print-code">LOOSECK E-0013</span>
          </div>
        </div>
      </div>
    </div>
    <p class="mod-tank-sr-only" id="mod-tank-announcement" aria-live="polite"></p>
  </div>
`;

/* ---------------- 像素精灵（8×8 坦克 / 4×4 地形 / 补给图标） ---------------- */
const BITMAPS = Object.freeze({
  tankA: ['...XX...', '...XX...', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', 'X.X..X.X', 'XXXXXXXX', 'XX.XX.XX'],
  tankB: ['...XX...', '..XXXX..', '..XXXX..', '.XXXXXX.', '.XX..XX.', '.XXXXXX.', '..XXXX..', '...XX...'],
  tankC: ['.XXXXXX.', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', '.XXXXXX.'],
  tankCDamaged: ['..XXXX..', '.XXXXXX.', 'XX.XX.XX', 'XXXXXXXX', 'XXXXXXXX', 'XX.XX.XX', '.XXXXXX.', '..XXXX..'],
  eagle: ['..X..X..', '..XXXX..', '.XXXXXX.', 'XXXXXXXX', 'XX.XX.XX', '.XXXXXX.', '..X..X..', '.XXXXXX.'],
  rubble: ['X..X.X..', '.X...X.X', '..XX....', 'X....XX.', '..X.X...', '.X..X.X.', 'X.X...X.', '.X.X.X.X'],
  brick: ['XXXX', 'X.XX', 'XXXX', 'XX.X'],
  steel: ['XXXX', 'X..X', 'X..X', 'XXXX'],
  pickupShield: ['.XX.', 'XXXX', 'XXXX', '.XX.'],
  pickupRepair: ['.XX.', 'XXXX', '.XX.', '....'],
  pickupFreeze: ['X..X', 'X..X', 'X..X', 'X..X']
});

function rotateBitmap(bitmap) {
  const n = bitmap.length;
  const out = Array.from({ length: n }, () => Array(n).fill('.'));
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      out[x][n - 1 - y] = bitmap[y][x];
    }
  }
  return out.map((row) => row.join(''));
}

const DIR_ORDER = ['up', 'right', 'down', 'left'];
function rotateSet(bitmap) {
  const set = { up: bitmap };
  let current = bitmap;
  for (const name of DIR_ORDER.slice(1)) {
    current = rotateBitmap(current);
    set[name] = current;
  }
  return set;
}

const TANK_SPRITES = Object.freeze({
  A: rotateSet(BITMAPS.tankA),
  B: rotateSet(BITMAPS.tankB),
  C: rotateSet(BITMAPS.tankC),
  CDamaged: rotateSet(BITMAPS.tankCDamaged),
  P: rotateSet(BITMAPS.tankA)
});

const PICKUP_SPRITES = Object.freeze({
  shield: BITMAPS.pickupShield,
  repair: BITMAPS.pickupRepair,
  freeze: BITMAPS.pickupFreeze
});

const FX_DOTS = Object.freeze([
  [0, -1], [0.7, -0.7], [1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7],
  [0.45, -0.35], [-0.45, 0.35], [0.35, 0.45], [-0.35, -0.45]
]);

const PALETTE = Object.freeze({
  classic: Object.freeze({
    bg: '#B7C2A6',
    ink: '#1A241B',
    dot: 'rgba(26, 36, 27, 0.13)',
    brick: '#1A241B',
    steel: '#1A241B',
    base: '#1A241B',
    player: '#1A241B',
    playerCore: '#B7C2A6',
    enemy: Object.freeze({ A: '#1A241B', B: '#1A241B', C: '#1A241B', P: '#1A241B' }),
    pulse: '#1A241B',
    bulletPlayer: '#1A241B',
    bulletEnemy: '#1A241B',
    shield: '#1A241B',
    warn: '#1A241B',
    pickup: '#1A241B',
    fx: '#1A241B',
    frame: '#1A241B',
    freeze: '#1A241B'
  }),
  mutant: Object.freeze({
    bg: '#050A14',
    ink: '#E6FFFB',
    dot: 'rgba(230, 255, 251, 0.12)',
    brick: '#E6FFFB',
    steel: '#8FA9C9',
    base: '#FFCC33',
    player: '#00F5D4',
    playerCore: '#050A14',
    enemy: Object.freeze({ A: '#B967FF', B: '#FF3366', C: '#FF9F1C', P: '#7DFF9B' }),
    pulse: '#7DFF9B',
    bulletPlayer: '#E6FFFB',
    bulletEnemy: '#FF3366',
    shield: '#FF3366',
    warn: '#00F5D4',
    pickup: '#FFCC33',
    fx: '#FFCC33',
    frame: '#00F5D4',
    freeze: '#FFCC33'
  })
});

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const $ = (selector) => container.querySelector(selector);
  const elements = {
    root: $('.mod-tank-root'),
    shell: $('.brick-shell'),
    lcd: $('.mt-lcd'),
    field: $('.mt-field'),
    canvas: $('#mod-tank-canvas'),
    canvasWrap: $('#mod-tank-canvas-wrap'),
    overlay: $('#mod-tank-overlay'),
    score: $('#mod-tank-score'),
    best: $('#mod-tank-best'),
    stage: $('#mod-tank-stage'),
    remaining: $('#mod-tank-remaining'),
    lives: $('#mod-tank-lives'),
    energyItem: $('[data-mt-energy]'),
    energyBars: $('[data-mt-energy-bars]'),
    modeStatus: $('#mod-tank-mode-status'),
    modeBadge: $('[data-mt-mode-badge]'),
    powerButton: $('#mod-tank-power'),
    pauseButton: $('#mod-tank-pause-button'),
    soundButton: $('#mod-tank-sound'),
    resetButton: $('#mod-tank-reset'),
    fireButton: $('#mod-tank-fire'),
    dirButtons: Array.from(container.querySelectorAll('[data-tank-dir]')),
    announcement: $('#mod-tank-announcement')
  };

  const ctx = elements.canvas ? elements.canvas.getContext('2d') : null;
  if (!ctx) {
    container.innerHTML = '<p class="mod-tank-load-error" role="alert">当前浏览器不支持 Canvas，无法启动游戏。</p>';
    return () => {};
  }

  const controller = new AbortController();
  const { signal } = controller;
  const timers = new Set();
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const audio = createAudio();

  let soundOn = readJSON(SOUND_KEY, true) !== false;
  audio.setMuted(!soundOn);
  let disposed = false;
  let mode = normalizeMode(readJSON(MODE_KEY, 'classic'));
  const bestByMode = {
    classic: Math.max(0, Math.floor(readNumber(BEST_KEY, 0))),
    mutant: Math.max(0, Math.floor(readNumber(MUTANT_BEST_KEY, 0)))
  };
  let bestScore = bestByMode[mode];

  let uiState = 'idle'; // idle | running | paused | over
  let game = core.createGame({ mode, rng: Math.random });
  core.drainEvents(game);
  let overlayView = 'idle';
  let confirmKind = null;
  let pendingMode = null;
  let resumeAfterConfirm = false;
  let lastResult = null;
  let clearTimer = 0;

  let animationId = 0;
  let previousFrame = 0;
  let viewSize = 0;
  let pxUnit = 0;
  let resizeObserver = null;
  let fitFrame = 0;
  let announcementTimer = 0;

  const held = { button: null, key: null, drag: null };
  const fireHeld = { button: false, key: false, drag: false };
  let canvasPointer = null;

  const hudCache = { score: '', best: '', stage: '', remaining: '', lives: '', energy: '', status: '' };

  bindEvents();
  updateModeUI();
  updateUI();
  renderHud(true);
  observeField();
  resizeCanvas();
  draw(performance.now());

  /* ---------------- 调试钩子 ---------------- */
  const debug = {
    getState() {
      return {
        ui: uiState,
        mode,
        overlayView,
        confirmKind,
        pendingMode,
        viewSize,
        soundOn,
        best: { ...bestByMode },
        game: {
          status: game.status,
          overReason: game.overReason,
          stage: game.stage,
          mapIndex: game.mapIndex,
          score: game.score,
          lives: game.lives,
          destroyed: game.destroyed,
          energy: game.energy,
          overdriveMs: game.overdriveMs,
          freezeMs: game.freezeMs,
          baseAlive: game.baseAlive,
          queueLen: game.queue.length,
          enemies: game.enemies.map((e) => ({ ...e })),
          bullets: game.bullets.map((b) => ({ ...b })),
          pickups: game.pickups.map((p) => ({ ...p })),
          pendingSpawn: game.pendingSpawn ? { ...game.pendingSpawn } : null,
          player: { ...game.player },
          remaining: core.remainingEnemies(game)
        }
      };
    },
    game() {
      return game;
    },
    core,
    refresh() {
      afterStep();
      updateUI();
      draw(performance.now());
      return debug.getState();
    },
    getOverlayText() {
      return elements.overlay.textContent.replace(/\s+/g, ' ').trim();
    },
    triggerAction(action) {
      const btn = elements.overlay.querySelector(`[data-mt-action="${action}"]`);
      if (btn) btn.click();
      return debug.getState();
    },
    clickMode(target) {
      const btn = elements.root.querySelector(`.mod-tank-mode-button[data-mode="${target}"]`);
      if (btn) btn.click();
      return debug.getState();
    },
    isInProgress() {
      return uiState === 'running' || uiState === 'paused';
    }
  };
  window.__tankBattleDebug = debug;

  /* ---------------- 工具 ---------------- */
  function later(callback, delay) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (!disposed) callback();
    }, delay);
    timers.add(timer);
    return timer;
  }

  function normalizeMode(value) {
    return MODES.includes(value) ? value : 'classic';
  }

  function isMutant() {
    return mode === 'mutant';
  }

  function isTypingTarget(target) {
    if (!(target instanceof Element)) return false;
    if (target.isContentEditable) return true;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function isNativeControl(target) {
    return target instanceof Element && Boolean(target.closest('button, a, summary, input, textarea, select'));
  }

  function resetHeld() {
    held.button = null;
    held.key = null;
    held.drag = null;
    fireHeld.button = false;
    fireHeld.key = false;
    fireHeld.drag = false;
    canvasPointer = null;
    elements.dirButtons.forEach((button) => button.classList.remove('is-pressed'));
  }

  function getInput() {
    return {
      dir: held.drag || held.button || held.key || null,
      fire: fireHeld.button || fireHeld.key || fireHeld.drag
    };
  }

  /* ---------------- 事件绑定 ---------------- */
  function bindEvents() {
    elements.powerButton.addEventListener('click', handlePowerClick, { signal });
    elements.pauseButton.addEventListener('click', togglePause, { signal });
    elements.soundButton.addEventListener('click', toggleSound, { signal });
    elements.resetButton.addEventListener('click', handleResetClick, { signal });
    elements.overlay.addEventListener('click', handleOverlayClick, { signal });
    syncSoundUI();

    elements.dirButtons.forEach((button) => {
      const dirName = button.dataset.tankDir;
      button.addEventListener(
        'pointerdown',
        (event) => {
          if (uiState !== 'running' || game.status !== 'playing' || confirmKind) return;
          event.preventDefault();
          held.button = dirName;
          button.classList.add('is-pressed');
          try {
            button.setPointerCapture(event.pointerId);
          } catch (error) {
            /* 老浏览器无捕获能力时靠 pointerup 兜底 */
          }
          audio.unlock();
          audio.play('dir', dirName);
          kick();
        },
        { signal }
      );
      const release = () => {
        if (held.button === dirName) held.button = null;
        button.classList.remove('is-pressed');
      };
      button.addEventListener('pointerup', release, { signal });
      button.addEventListener('pointercancel', release, { signal });
      button.addEventListener('lostpointercapture', release, { signal });
      button.addEventListener(
        'click',
        (event) => {
          if (event.detail !== 0) return; // 只处理键盘激活（Enter / Space 落到聚焦按钮）
          if (uiState !== 'running' || game.status !== 'playing' || confirmKind) return;
          held.key = dirName;
          audio.play('dir', dirName);
          kick();
          later(() => {
            if (held.key === dirName) held.key = null;
          }, 150);
        },
        { signal }
      );
    });

    elements.fireButton.addEventListener(
      'pointerdown',
      (event) => {
        if (uiState !== 'running' || game.status !== 'playing' || confirmKind) return;
        event.preventDefault();
        fireHeld.button = true;
        try {
          elements.fireButton.setPointerCapture(event.pointerId);
        } catch (error) {
          /* 同上 */
        }
        audio.unlock();
        kick();
      },
      { signal }
    );
    const releaseFire = () => {
      fireHeld.button = false;
    };
    elements.fireButton.addEventListener('pointerup', releaseFire, { signal });
    elements.fireButton.addEventListener('pointercancel', releaseFire, { signal });
    elements.fireButton.addEventListener('lostpointercapture', releaseFire, { signal });
    elements.fireButton.addEventListener(
      'click',
      (event) => {
        if (uiState === 'running' && game.status === 'playing' && !confirmKind) {
          if (event.detail === 0) {
            fireHeld.key = true;
            kick();
            later(() => {
              fireHeld.key = false;
            }, 60);
          }
          return;
        }
        handleGoClick();
      },
      { signal }
    );

    elements.canvas.addEventListener('pointerdown', handleCanvasPointerDown, { signal });
    elements.canvas.addEventListener('pointermove', handleCanvasPointerMove, { signal });
    elements.canvas.addEventListener('pointerup', handleCanvasPointerUp, { signal });
    elements.canvas.addEventListener('pointercancel', handleCanvasPointerUp, { signal });
    elements.canvas.addEventListener('lostpointercapture', handleCanvasPointerUp, { signal });

    document.addEventListener('keydown', handleKeyDown, { signal });
    document.addEventListener('keyup', handleKeyUp, { signal });
    document.addEventListener('visibilitychange', handleVisibilityChange, { signal });
    window.addEventListener(
      'blur',
      () => {
        resetHeld();
        if (uiState === 'running' && game.status === 'playing') pauseGame(true);
      },
      { signal }
    );
    window.addEventListener('resize', scheduleResize, { signal });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleResize, { signal });
  }

  /* ---------------- 画布手势：拖动移动 / 轻点开火 ---------------- */
  function handleCanvasPointerDown(event) {
    if (uiState !== 'running' || game.status !== 'playing' || confirmKind) return;
    event.preventDefault();
    canvasPointer = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      time: performance.now(),
      dragging: false
    };
    try {
      elements.canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      /* 同上 */
    }
  }

  function handleCanvasPointerMove(event) {
    if (!canvasPointer || event.pointerId !== canvasPointer.id) return;
    if (uiState !== 'running' || game.status !== 'playing') return;
    if (!canvasPointer.dragging) {
      const dx = event.clientX - canvasPointer.x;
      const dy = event.clientY - canvasPointer.y;
      if (Math.hypot(dx, dy) < 10) return;
      canvasPointer.dragging = true;
      canvasPointer.lastX = event.clientX;
      canvasPointer.lastY = event.clientY;
      const dirName = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      held.drag = dirName;
      audio.play('dir', dirName);
      kick();
      return;
    }
    const mx = event.clientX - canvasPointer.lastX;
    const my = event.clientY - canvasPointer.lastY;
    if (Math.hypot(mx, my) < 8) return;
    canvasPointer.lastX = event.clientX;
    canvasPointer.lastY = event.clientY;
    const dirName = Math.abs(mx) >= Math.abs(my) ? (mx > 0 ? 'right' : 'left') : (my > 0 ? 'down' : 'up');
    if (held.drag !== dirName) {
      held.drag = dirName;
      audio.play('dir', dirName);
      kick();
    }
  }

  function handleCanvasPointerUp(event) {
    if (!canvasPointer) return;
    if (event && event.pointerId !== undefined && event.pointerId !== canvasPointer.id) return;
    const wasDrag = canvasPointer.dragging;
    const elapsed = performance.now() - canvasPointer.time;
    canvasPointer = null;
    held.drag = null;
    if (!wasDrag && elapsed < 220 && uiState === 'running' && game.status === 'playing' && !confirmKind) {
      fireHeld.drag = true;
      kick();
      fireHeld.drag = false;
    }
  }

  /* ---------------- 键盘 ---------------- */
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
      if (uiState === 'running' && game.status === 'playing') {
        event.preventDefault();
        pauseGame(false);
        return;
      }
      if (uiState === 'paused') {
        event.preventDefault();
        resumeGame();
      }
      return;
    }

    if (uiState === 'running' && game.status === 'clear') {
      if (event.code === 'Enter' || event.code === 'Space' || event.code === 'KeyJ') {
        event.preventDefault();
        advanceStage();
      }
      return;
    }

    if (uiState !== 'running' || confirmKind) {
      if (confirmKind) {
        if (event.code === 'Enter') {
          event.preventDefault();
          const ok = elements.overlay.querySelector('[data-mt-action="reset-confirm"], [data-mt-action="power-confirm"], [data-mt-action="mode-confirm"]');
          ok?.click();
        }
        return;
      }
      if (event.code === 'Enter' || event.code === 'Space') {
        if (isNativeControl(event.target) || event.repeat) return;
        event.preventDefault();
        const primary = elements.overlay.querySelector('[data-mt-primary]');
        primary?.click();
        return;
      }
      if (event.code === 'KeyP' && uiState === 'paused') {
        event.preventDefault();
        if (!event.repeat) resumeGame();
      }
      return;
    }

    const dirName = KEY_DIRECTIONS[event.code];
    if (dirName) {
      event.preventDefault();
      if (held.key !== dirName) {
        held.key = dirName;
        audio.play('dir', dirName);
        kick();
      }
      return;
    }

    if (FIRE_KEYS.has(event.code)) {
      event.preventDefault();
      if (!fireHeld.key) {
        fireHeld.key = true;
        audio.unlock();
        kick();
      }
      return;
    }

    if (event.code === 'KeyP') {
      event.preventDefault();
      if (!event.repeat) togglePause();
    }
  }

  function handleKeyUp(event) {
    const dirName = KEY_DIRECTIONS[event.code];
    if (dirName && held.key === dirName) held.key = null;
    if (FIRE_KEYS.has(event.code)) fireHeld.key = false;
  }

  function handleVisibilityChange() {
    if (document.hidden && uiState === 'running' && game.status === 'playing') pauseGame(true);
  }

  /* ---------------- 机壳按键 ---------------- */
  function handlePowerClick() {
    if (confirmKind) return;
    if (uiState === 'idle') {
      startGame();
      return;
    }
    if (uiState === 'over') {
      audio.play('key');
      resetToIdle({ announce: true });
      return;
    }
    if (uiState === 'running' && game.status === 'clear') {
      advanceStage();
      return;
    }
    audio.play('key');
    openConfirm('power');
  }

  function handleResetClick() {
    if (uiState === 'idle' || confirmKind) return;
    if (uiState === 'over') {
      startGame();
      return;
    }
    audio.play('key');
    openConfirm('reset');
  }

  function handleGoClick() {
    if (uiState === 'running' && game.status === 'clear') {
      advanceStage();
      return;
    }
    if (uiState === 'idle' || uiState === 'over') {
      startGame();
      return;
    }
    if (uiState === 'paused' && !confirmKind) resumeGame();
  }

  function handleOverlayClick(event) {
    const modeButton = event.target.closest('.mod-tank-mode-button');
    if (modeButton && elements.overlay.contains(modeButton)) {
      audio.play('key');
      requestModeSwitch(modeButton.dataset.mode);
      return;
    }
    if (overlayView === 'clear') {
      advanceStage();
      return;
    }
    const actionButton = event.target.closest('[data-mt-action]');
    if (!actionButton || !elements.overlay.contains(actionButton)) return;
    const action = actionButton.dataset.mtAction;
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
      requestModeSwitch(isMutant() ? 'classic' : 'mutant');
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
    }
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

  /* ---------------- 状态机 ---------------- */
  function getOverlayView() {
    if (confirmKind === 'reset' || confirmKind === 'power') return 'confirm';
    if (confirmKind === 'mode') return 'mode-confirm';
    if (uiState === 'idle') return 'idle';
    if (uiState === 'paused') return 'paused';
    if (uiState === 'over') return 'over';
    if (uiState === 'running' && game.status === 'clear') return 'clear';
    return 'none';
  }

  function updateUI() {
    overlayView = getOverlayView();
    const hasOverlay = overlayView !== 'none' && overlayView !== 'clear';
    const isRunning = uiState === 'running';
    const playing = isRunning && game.status === 'playing';

    elements.root.dataset.state = uiState;
    elements.lcd.dataset.mtView = overlayView;
    elements.lcd.classList.toggle('has-overlay', hasOverlay);
    elements.lcd.classList.toggle('has-clear', overlayView === 'clear');
    elements.modeBadge.textContent = MODE_LABELS[mode];

    elements.pauseButton.disabled = !(playing || uiState === 'paused') || Boolean(confirmKind);
    elements.pauseButton.setAttribute('aria-label', uiState === 'paused' ? 'S/P 继续' : 'S/P 暂停');
    elements.pauseButton.classList.toggle('is-active', uiState === 'paused');
    elements.resetButton.disabled = uiState === 'idle' || Boolean(confirmKind);
    elements.fireButton.disabled = Boolean(confirmKind);
    elements.fireButton.setAttribute(
      'aria-label',
      uiState === 'paused' ? 'FIRE 继续游戏' : uiState === 'over' ? 'FIRE 再来一局' : uiState === 'idle' ? 'FIRE 开始游戏' : 'FIRE 开火'
    );

    elements.dirButtons.forEach((button) => {
      button.disabled = !playing || Boolean(confirmKind);
    });

    renderOverlay();
  }

  function startGame() {
    const previous = uiState;
    audio.play(previous === 'running' || previous === 'paused' ? 'reset' : 'start');
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    lastResult = null;
    cancelClearTimer();
    cancelAnimationFrame(animationId);
    animationId = 0;
    game = core.createGame({ mode, rng: Math.random });
    core.drainEvents(game);
    resetHeld();
    uiState = 'running';
    updateUI();
    renderHud(true);
    scheduleResize();
    draw(performance.now());
    announce('游戏开始。守住底部基地，击毁全部敌军。');
    previousFrame = performance.now();
    animationId = window.requestAnimationFrame(updateFrame);
  }

  function pauseGame(autoPaused = false) {
    if (uiState !== 'running' || game.status !== 'playing') return;
    cancelAnimationFrame(animationId);
    animationId = 0;
    resetHeld();
    uiState = 'paused';
    audio.play('pause');
    updateUI();
    draw(performance.now());
    announce(autoPaused ? '游戏已自动暂停。' : '游戏已暂停。');
  }

  function resumeGame() {
    if (uiState !== 'paused') return;
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    uiState = 'running';
    audio.play('resume');
    updateUI();
    announce('继续游戏。');
    cancelAnimationFrame(animationId);
    previousFrame = performance.now();
    animationId = window.requestAnimationFrame(updateFrame);
  }

  function togglePause() {
    if (confirmKind) return;
    if (uiState === 'running') pauseGame(false);
    else if (uiState === 'paused') resumeGame();
  }

  function resetToIdle(options = {}) {
    cancelAnimationFrame(animationId);
    animationId = 0;
    cancelClearTimer();
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    lastResult = null;
    resetHeld();
    uiState = 'idle';
    game = core.createGame({ mode, rng: Math.random });
    core.drainEvents(game);
    updateUI();
    renderHud(true);
    scheduleResize();
    draw(performance.now());
    if (options.announce) announce('已回到待机状态。');
  }

  function openConfirm(kind) {
    if (disposed || confirmKind) return;
    const wasRunning = uiState === 'running';
    if (wasRunning) pauseGame(false);
    else if (uiState !== 'paused') return;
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
    if (shouldResume && uiState === 'paused') resumeGame();
    else updateUI();
  }

  function requestModeSwitch(nextMode) {
    const target = normalizeMode(nextMode);
    if (disposed || target === mode || confirmKind) return;
    if (uiState !== 'running' && uiState !== 'paused') {
      applyMode(target);
      announce(`已切换至${MODE_LABELS[target]}模式。`);
      return;
    }
    pendingMode = target;
    openConfirm('mode');
    if (confirmKind === 'mode' && uiState === 'paused') resumeAfterConfirm = true;
  }

  function applyMode(nextMode) {
    audio.play('mode');
    mode = normalizeMode(nextMode);
    writeJSON(MODE_KEY, mode);
    bestScore = bestByMode[mode];
    resetToIdle();
    updateModeUI();
    renderHud(true);
    scheduleResize();
  }

  function cancelModeSwitch() {
    const shouldResume = resumeAfterConfirm;
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    if (shouldResume && uiState === 'paused') resumeGame();
    else updateUI();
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
  }

  /* ---------------- 主循环 ---------------- */
  function updateFrame(now) {
    if (disposed || uiState !== 'running') return;
    const dt = Math.min(Math.max(0, now - previousFrame), 120);
    previousFrame = now;
    core.step(game, dt, getInput());
    afterStep();
    if (disposed || uiState !== 'running') return;
    draw(now);
    animationId = window.requestAnimationFrame(updateFrame);
  }

  function kick() {
    if (disposed || uiState !== 'running' || game.status !== 'playing') return;
    core.step(game, 0, getInput());
    afterStep();
    if (uiState === 'running') draw(performance.now());
  }

  function afterStep() {
    handleEvents(core.drainEvents(game));
    if (game.status === 'clear' && uiState === 'running' && overlayView !== 'clear') showStageClear();
    if (game.status === 'over' && uiState === 'running') endRound();
    renderHud();
    syncStatus();
  }

  function handleEvents(events) {
    for (const event of events) {
      switch (event.type) {
        case 'fire':
          audio.play('fire');
          break;
        case 'enemyFire':
          audio.play('enemyFire');
          break;
        case 'brickHit':
          audio.play('brickHit');
          break;
        case 'steelHit':
        case 'steelBreak':
          audio.play('steelHit');
          break;
        case 'enemyArmor':
          audio.play('armor');
          break;
        case 'enemyKilled':
          audio.play('enemyKill');
          scorePop();
          if (event.enemyType === 'P') announce('脉冲坦克被击毁，掉落补给。');
          break;
        case 'pickupDrop':
          break;
        case 'pickup':
          audio.play('pickup');
          announce(`拾取补给：${PICKUP_LABELS[event.kind] || event.kind}。`);
          break;
        case 'playerHit':
          audio.play('playerHit');
          announce(event.lives > 0 ? `坦克被击毁，剩余 ${event.lives} 条命。` : '坦克全部损毁。');
          break;
        case 'shieldBlock':
          audio.play('shield');
          break;
        case 'playerRespawn':
          announce('坦克重新出动，护盾生效 2 秒。');
          break;
        case 'overdriveStart':
          audio.play('overdrive');
          announce('OVERDRIVE 启动：双发穿甲，持续 8 秒。');
          break;
        case 'baseHit':
          audio.play('baseHit');
          break;
        default:
          break;
      }
    }
  }

  function showStageClear() {
    cancelClearTimer();
    audio.play('stageClear');
    announce(`第 ${game.stage} 关通过，奖励 ${core.STAGE_CLEAR_BONUS} 分。`);
    updateUI();
    draw(performance.now());
    clearTimer = later(() => {
      clearTimer = 0;
      advanceStage();
    }, core.STAGE_CLEAR_MS);
  }

  function cancelClearTimer() {
    if (clearTimer) {
      window.clearTimeout(clearTimer);
      timers.delete(clearTimer);
      clearTimer = 0;
    }
  }

  function advanceStage() {
    if (disposed || uiState !== 'running' || game.status !== 'clear') return;
    cancelClearTimer();
    core.nextStage(game);
    handleEvents(core.drainEvents(game));
    updateUI();
    renderHud(true);
    syncStatus();
    draw(performance.now());
    announce(`第 ${game.stage} 关开始，敌军 ${core.getStageSpec(game.stage).total} 辆。`);
  }

  function endRound() {
    if (uiState !== 'running') return;
    cancelAnimationFrame(animationId);
    animationId = 0;
    cancelClearTimer();
    resetHeld();
    const reason = game.overReason || 'lives';
    const isNewRecord = game.score > bestByMode[mode];
    if (isNewRecord) {
      bestByMode[mode] = game.score;
      writeNumber(mode === 'mutant' ? MUTANT_BEST_KEY : BEST_KEY, bestByMode[mode]);
    }
    bestScore = bestByMode[mode];
    lastResult = { reason, isNewRecord };
    uiState = 'over';
    if (reason !== 'base') audio.play('over');
    updateUI();
    renderHud(true);
    syncStatus(true);
    draw(performance.now());
    announce(
      `游戏结束。${reason === 'base' ? '基地被毁' : '坦克全部损毁'}，最终得分 ${game.score} 分，到达第 ${game.stage} 关。`
    );
  }

  /* ---------------- HUD 与状态行 ---------------- */
  function formatScore(value) {
    return String(Math.max(0, Math.floor(value))).padStart(6, '0');
  }

  function formatTwo(value) {
    return String(Math.max(0, Math.floor(value))).padStart(2, '0');
  }

  function scorePop() {
    if (prefersReducedMotion) return;
    elements.score.classList.remove('mt-score-pop');
    void elements.score.offsetWidth;
    elements.score.classList.add('mt-score-pop');
  }

  function renderHud(force = false) {
    const scoreText = formatScore(game.score);
    const bestText = formatScore(Math.max(bestScore, game.score));
    const stageText = formatTwo(game.stage);
    const remainingText = formatTwo(core.remainingEnemies(game));
    const livesText = `×${Math.max(0, game.lives)}`;
    if (force || hudCache.score !== scoreText) {
      elements.score.textContent = scoreText;
      hudCache.score = scoreText;
    }
    if (force || hudCache.best !== bestText) {
      elements.best.textContent = bestText;
      hudCache.best = bestText;
    }
    if (force || hudCache.stage !== stageText) {
      elements.stage.textContent = stageText;
      hudCache.stage = stageText;
    }
    if (force || hudCache.remaining !== remainingText) {
      elements.remaining.textContent = remainingText;
      hudCache.remaining = remainingText;
    }
    if (force || hudCache.lives !== livesText) {
      elements.lives.textContent = livesText;
      hudCache.lives = livesText;
    }
    const showEnergy = isMutant();
    if (elements.energyItem.hidden === showEnergy) elements.energyItem.hidden = !showEnergy;
    const energyText = showEnergy ? `${Math.min(core.OVERCLOCK_MAX, game.energy)}/${core.OVERCLOCK_MAX}` : '';
    if (force || hudCache.energy !== energyText) {
      hudCache.energy = energyText;
      const bars = elements.energyBars.querySelectorAll('i');
      bars.forEach((bar, index) => {
        bar.classList.toggle('is-on', showEnergy && index < Math.min(core.OVERCLOCK_MAX, game.energy));
      });
      elements.energyItem.dataset.overdrive = game.overdriveMs > 0 ? '1' : '0';
    }
    elements.lcd.dataset.overdrive = game.overdriveMs > 0 ? '1' : '0';
  }

  function syncStatus(force = false) {
    let text;
    if (!isMutant()) {
      if (uiState === 'idle') text = '守卫基地 · 经典规则';
      else if (uiState === 'over') text = '本局结束 · 最高分已记录';
      else text = '守卫基地 · 击毁全部敌军';
    } else if (uiState === 'idle') {
      text = '超频战场 · 击毁充能满 4 格';
    } else if (uiState === 'over') {
      text = '本局结束 · 最高分已记录';
    } else {
      const parts = [];
      if (game.overdriveMs > 0) parts.push(`OVERDRIVE ${(game.overdriveMs / 1000).toFixed(1)}s`);
      if (game.player && game.player.shieldMs > 0) parts.push(`SHIELD ${(game.player.shieldMs / 1000).toFixed(1)}s`);
      if (game.freezeMs > 0) parts.push(`FREEZE ${(game.freezeMs / 1000).toFixed(1)}s`);
      if (!parts.length) parts.push(`充能 ${Math.min(core.OVERCLOCK_MAX, game.energy)}/${core.OVERCLOCK_MAX}`);
      text = parts.join(' · ');
    }
    if (force || hudCache.status !== text) {
      elements.modeStatus.textContent = text;
      hudCache.status = text;
    }
  }

  /* ---------------- 弹层渲染 ---------------- */
  function renderOverlay() {
    const view = overlayView;
    elements.overlay.dataset.mtView = view;
    if (view === 'none') {
      elements.overlay.hidden = true;
      elements.overlay.innerHTML = '';
      return;
    }
    elements.overlay.hidden = false;
    if (view === 'idle') {
      elements.overlay.innerHTML = renderIdleOverlay();
    } else if (view === 'paused') {
      elements.overlay.innerHTML = renderPausedOverlay();
    } else if (view === 'confirm') {
      elements.overlay.innerHTML = renderConfirmOverlay();
    } else if (view === 'mode-confirm') {
      elements.overlay.innerHTML = renderModeConfirmOverlay();
    } else if (view === 'clear') {
      elements.overlay.innerHTML = renderClearOverlay();
    } else {
      elements.overlay.innerHTML = renderOverOverlay();
    }
  }

  function renderModeButtons() {
    return `
      <div class="mt-mode-switch" role="group" aria-label="游戏模式">
        <button class="mt-mode-button mod-tank-mode-button" type="button" data-mode="classic" aria-pressed="${mode === 'classic'}">
          <span class="mt-mode-button-name">经典</span>
          <span class="mt-mode-button-sub">守卫基地</span>
        </button>
        <button class="mt-mode-button mod-tank-mode-button" type="button" data-mode="mutant" aria-pressed="${mode === 'mutant'}">
          <span class="mt-mode-button-name">异变</span>
          <span class="mt-mode-button-sub">超频战场</span>
        </button>
      </div>
    `;
  }

  function renderRules() {
    return mode === 'classic'
      ? '<p class="mt-rules">击毁敌军赚分，守住底部老鹰基地；基地被毁或 3 条命用完结束。</p>'
      : '<p class="mt-rules">击毁充能满 4 格触发 OVERDRIVE：双发、穿钢墙；脉冲坦克掉补给。</p>';
  }

  function renderIdleOverlay() {
    return `
      <div class="mt-overlay-inner mt-overlay-inner--idle">
        <p class="mt-overlay-kicker">TANK BATTLE // GRID 16×16</p>
        <h2 class="mt-overlay-title">坦克大战</h2>
        <p class="mt-overlay-sub">BRICK GAME · ${mode === 'mutant' ? '超频战场' : '守卫基地'}</p>
        ${renderModeButtons()}
        <p class="mt-best-line">经典最高 ${formatScore(bestByMode.classic)} · 异变最高 ${formatScore(bestByMode.mutant)}</p>
        ${renderRules()}
        <button class="mt-btn mt-btn--primary" id="mod-tank-start" type="button" data-mt-action="start" data-mt-primary>开始游戏</button>
        <p class="mt-overlay-hint">↑↓←→ / WASD / 拖动 移动 · FIRE 开火</p>
      </div>
    `;
  }

  function renderPausedOverlay() {
    return `
      <div class="mt-overlay-inner mt-overlay-inner--paused">
        <p class="mt-overlay-kicker">PAUSED // BATTLE_PAUSED</p>
        <h2 class="mt-overlay-title">已暂停</h2>
        <p class="mt-overlay-sub">${MODE_LABELS[mode]} · 第 ${formatTwo(game.stage)} 关</p>
        <dl class="mt-overlay-stats">
          <div><dt>SCORE</dt><dd>${formatScore(game.score)}</dd></div>
          <div><dt>STAGE</dt><dd>${formatTwo(game.stage)}</dd></div>
          <div><dt>LIVES</dt><dd>×${game.lives}</dd></div>
          <div><dt>BEST</dt><dd>${formatScore(bestScore)}</dd></div>
        </dl>
        <div class="mt-overlay-actions mt-overlay-actions--stack">
          <button class="mt-btn mt-btn--primary" id="mod-tank-resume" type="button" data-mt-action="resume" data-mt-primary>继续游戏</button>
          <div class="mt-overlay-row">
            <button class="mt-btn mt-btn--ghost mt-btn--small" id="mod-tank-restart" type="button" data-mt-action="restart">重新开始</button>
            <button class="mt-btn mt-btn--ghost mt-btn--small" id="mod-tank-switch-mode" type="button" data-mt-action="switch-mode">切换模式</button>
            <button class="mt-btn mt-btn--ghost mt-btn--small" id="mod-tank-idle" type="button" data-mt-action="idle">返回待机</button>
          </div>
        </div>
        <p class="mt-overlay-hint">${mode === 'classic' ? '经典规则 · 最高分独立' : '异变规则 · 超频与补给 · 最高分独立'}</p>
      </div>
    `;
  }

  function renderConfirmOverlay() {
    const isPower = confirmKind === 'power';
    return `
      <div class="mt-overlay-inner mt-overlay-inner--confirm">
        <p class="mt-overlay-kicker">${isPower ? 'POWER_OFF // CONFIRM' : 'RESET // CONFIRM'}</p>
        <h2 class="mt-overlay-title">${isPower ? '结束本局？' : '重新开始？'}</h2>
        <p class="mt-overlay-copy">${isPower ? '本局进度将结束并返回待机，最高分已记录。' : '当前对局进度将清空，重新开始一局。'}</p>
        <div class="mt-overlay-row mt-overlay-row--confirm">
          <button class="mt-btn mt-btn--ghost" id="mod-tank-confirm-cancel" type="button" data-mt-action="cancel-confirm">继续本局</button>
          <button class="mt-btn mt-btn--primary" id="mod-tank-confirm-ok" type="button" data-mt-action="${isPower ? 'power-confirm' : 'reset-confirm'}" data-mt-primary>${isPower ? '结束本局' : '确认重开'}</button>
        </div>
      </div>
    `;
  }

  function renderModeConfirmOverlay() {
    const target = normalizeMode(pendingMode);
    return `
      <div class="mt-overlay-inner mt-overlay-inner--confirm">
        <p class="mt-overlay-kicker">MODE_SWITCH // CONFIRM</p>
        <h2 class="mt-overlay-title">切换至${MODE_LABELS[target]}模式？</h2>
        <p class="mt-overlay-copy">当前对局进行中，切换后本局将结束并返回待机。${MODE_LABELS[mode]}模式的最高分不会被影响。</p>
        <div class="mt-overlay-row mt-overlay-row--confirm">
          <button class="mt-btn mt-btn--ghost" id="mod-tank-mode-cancel" type="button" data-mt-action="mode-cancel">继续本局</button>
          <button class="mt-btn mt-btn--primary" id="mod-tank-mode-confirm" type="button" data-mt-action="mode-confirm" data-mt-primary>结束并切换</button>
        </div>
      </div>
    `;
  }

  function renderClearOverlay() {
    const nextStage = game.stage + 1;
    return `
      <div class="mt-clear" id="mod-tank-clear">
        <p class="mt-clear-kicker">STAGE ${formatTwo(game.stage)} CLEAR</p>
        <p class="mt-clear-bonus">+${core.STAGE_CLEAR_BONUS}</p>
        <p class="mt-clear-hint">点击继续 · 即将进入 STAGE ${formatTwo(nextStage)}</p>
      </div>
    `;
  }

  function getResultReason(reason) {
    return reason === 'base' ? '基地被毁：老鹰被敌方炮弹击中。' : '坦克全部损毁：3 条命已用完。';
  }

  function renderOverOverlay() {
    const result = lastResult || { reason: 'lives', isNewRecord: false };
    return `
      <div class="mt-overlay-inner mt-overlay-inner--over" id="mod-tank-result">
        <p class="mt-overlay-kicker" data-record="${result.isNewRecord}">${result.isNewRecord ? 'NEW_PERSONAL_BEST // BATTLE_ENDED' : 'BATTLE_ENDED // GAME_OVER'}</p>
        <h2 class="mt-overlay-title" id="mod-tank-result-title">GAME OVER</h2>
        <p class="mt-overlay-copy" id="mod-tank-result-reason">${getResultReason(result.reason)}</p>
        <div class="mt-overlay-score">
          <div>
            <span class="mt-overlay-score-label">SCORE</span>
            <strong class="mt-overlay-score-value" id="mod-tank-result-score">${formatScore(game.score)}</strong>
          </div>
          <div>
            <span class="mt-overlay-score-label" id="mod-tank-result-best-label">${mode === 'mutant' ? 'MUTANT_BEST' : 'PERSONAL_BEST'}</span>
            <strong class="mt-overlay-score-value" id="mod-tank-result-best">${formatScore(bestScore)}</strong>
          </div>
        </div>
        <dl class="mt-overlay-stats mt-overlay-stats--three">
          <div><dt>STAGE</dt><dd id="mod-tank-result-stage">${formatTwo(game.stage)}</dd></div>
          <div><dt>DESTROYED</dt><dd id="mod-tank-result-destroyed">${formatTwo(game.destroyed)}</dd></div>
          <div><dt>LIVES</dt><dd>×0</dd></div>
        </dl>
        ${result.isNewRecord ? '<p class="mt-new-best">NEW BEST · 新纪录</p>' : ''}
        <div class="mt-overlay-row mt-overlay-row--confirm">
          <button class="mt-btn mt-btn--primary" id="mod-tank-retry" type="button" data-mt-action="retry" data-mt-primary>再来一局</button>
          <button class="mt-btn mt-btn--ghost" id="mod-tank-back" type="button" data-mt-action="idle">返回待机</button>
        </div>
      </div>
    `;
  }

  function announce(message) {
    window.clearTimeout(announcementTimer);
    timers.delete(announcementTimer);
    elements.announcement.textContent = '';
    announcementTimer = window.setTimeout(() => {
      timers.delete(announcementTimer);
      if (!disposed) elements.announcement.textContent = message;
    }, 40);
    timers.add(announcementTimer);
  }

  /* ---------------- 模式与主题 ---------------- */
  function updateModeUI() {
    const next = normalizeMode(mode);
    elements.root.dataset.mode = next;
    elements.shell.dataset.brickMode = next === 'mutant' ? 'overclock' : 'classic';
    elements.shell.dataset.brickTheme = next === 'mutant' ? 'tank-mutant' : 'tank-classic';
    elements.lcd.dataset.mtMode = next === 'mutant' ? 'overclock' : 'classic';
    elements.modeBadge.textContent = MODE_LABELS[next];
  }

  /* ---------------- 画布尺寸与绘制 ---------------- */
  function observeField() {
    if (!('ResizeObserver' in window)) {
      window.addEventListener('resize', resizeCanvas, { signal });
      return;
    }
    resizeObserver = new ResizeObserver(scheduleResize);
    resizeObserver.observe(elements.field);
  }

  function scheduleResize() {
    if (fitFrame) return;
    fitFrame = window.requestAnimationFrame(() => {
      fitFrame = 0;
      resizeCanvas();
    });
  }

  function resizeCanvas() {
    if (disposed) return;
    const rect = elements.field.getBoundingClientRect();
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

  function sp(n) {
    return Math.round(n * pxUnit);
  }
  function fillSub(x0, y0, x1, y1, color) {
    ctx.fillStyle = color;
    ctx.fillRect(sp(x0), sp(y0), Math.max(1, sp(x1) - sp(x0)), Math.max(1, sp(y1) - sp(y0)));
  }

  function drawBitmap(bitmap, sx, sy, color) {
    ctx.fillStyle = color;
    for (let row = 0; row < bitmap.length; row += 1) {
      const line = bitmap[row];
      let col = 0;
      while (col < line.length) {
        if (line[col] !== 'X') {
          col += 1;
          continue;
        }
        let end = col;
        while (end < line.length && line[end] === 'X') end += 1;
        ctx.fillRect(sp(sx + col), sp(sy + row), Math.max(1, sp(sx + end) - sp(sx + col)), Math.max(1, sp(sy + row + 1) - sp(sy + row)));
        col = end;
      }
    }
  }

  function blinkOn(now, period = 200) {
    if (prefersReducedMotion) return true;
    return Math.floor(now / period) % 2 === 0;
  }

  function draw(now) {
    if (!viewSize || !ctx) return;
    pxUnit = viewSize / (core.COLS * core.SUBCELL);
    const pal = PALETTE[mode];
    const ms = now || 0;

    // 底色
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, viewSize, viewSize);

    // LCD 淡格点（每格左上角 1 个点）
    ctx.fillStyle = pal.dot;
    const dot = Math.max(1, sp(1));
    for (let cy = 0; cy < core.ROWS; cy += 1) {
      for (let cx = 0; cx < core.COLS; cx += 1) {
        ctx.fillRect(sp(cx * core.SUBCELL), sp(cy * core.SUBCELL), dot, dot);
      }
    }

    // 边界墙线：2 子像素封闭框
    const frameW = 2;
    fillSub(0, 0, core.COLS * core.SUBCELL, frameW, pal.frame);
    fillSub(0, core.ROWS * core.SUBCELL - frameW, core.COLS * core.SUBCELL, core.ROWS * core.SUBCELL, pal.frame);
    fillSub(0, 0, frameW, core.ROWS * core.SUBCELL, pal.frame);
    fillSub(core.COLS * core.SUBCELL - frameW, 0, core.COLS * core.SUBCELL, core.ROWS * core.SUBCELL, pal.frame);

    // 地形
    const tiles = game.tiles;
    for (let y = 0; y < core.ROWS; y += 1) {
      for (let x = 0; x < core.COLS; x += 1) {
        const tile = tiles[y][x];
        if (tile === core.TILE.BRICK) drawBitmap(BITMAPS.brick, x * 4, y * 4, pal.brick);
        else if (tile === core.TILE.STEEL) drawBitmap(BITMAPS.steel, x * 4, y * 4, pal.steel);
      }
    }

    // 基地（老鹰 / 残骸）
    drawBitmap(
      game.baseAlive ? BITMAPS.eagle : BITMAPS.rubble,
      core.BASE_POS.x * 4,
      core.BASE_POS.y * 4,
      game.baseAlive ? pal.base : pal.enemy.B
    );

    // 敌军出生预警：2×2 格四角 + 中心点闪烁
    if (game.pendingSpawn && blinkOn(ms, 150)) {
      const { x, y } = game.pendingSpawn;
      const sx = x * 4;
      const sy = y * 4;
      fillSub(sx, sy, sx + 1, sy + 1, pal.warn);
      fillSub(sx + 7, sy, sx + 8, sy + 1, pal.warn);
      fillSub(sx, sy + 7, sx + 1, sy + 8, pal.warn);
      fillSub(sx + 7, sy + 7, sx + 8, sy + 8, pal.warn);
      fillSub(sx + 3, sy + 3, sx + 5, sy + 5, pal.warn);
    }

    // 补给方块
    for (const pickup of game.pickups) {
      if (!blinkOn(ms, 180)) continue;
      const sx = pickup.x * 4;
      const sy = pickup.y * 4;
      fillSub(sx, sy, sx + 8, sy + 1, pal.pickup);
      fillSub(sx, sy + 7, sx + 8, sy + 8, pal.pickup);
      fillSub(sx, sy, sx + 1, sy + 8, pal.pickup);
      fillSub(sx + 7, sy, sx + 8, sy + 8, pal.pickup);
      drawBitmap(PICKUP_SPRITES[pickup.kind] || PICKUP_SPRITES.shield, sx + 2, sy + 2, pal.pickup);
    }

    // 子弹
    for (const bullet of game.bullets) {
      let cx;
      let cy;
      if (bullet.dir === 'up' || bullet.dir === 'down') {
        cx = (bullet.x + 1) * 4;
        cy = bullet.y * 4 + 2;
      } else {
        cx = bullet.x * 4 + 2;
        cy = (bullet.y + 1) * 4;
      }
      fillSub(cx - 1, cy - 1, cx + 1, cy + 1, bullet.owner === 'player' ? pal.bulletPlayer : pal.bulletEnemy);
    }

    // 敌军坦克
    for (const enemy of game.enemies) {
      const sx = enemy.x * 4;
      const sy = enemy.y * 4;
      let sprite;
      if (enemy.type === 'C') sprite = (enemy.hp <= 1 ? TANK_SPRITES.CDamaged : TANK_SPRITES.C)[enemy.dir];
      else sprite = TANK_SPRITES[enemy.type][enemy.dir];
      drawBitmap(sprite, sx, sy, pal.enemy[enemy.type]);
      if (enemy.type === 'P' && blinkOn(ms, 120)) {
        fillSub(sx + 3, sy + 3, sx + 5, sy + 5, pal.pulse);
      }
      if (isMutant() && game.freezeMs > 0) {
        fillSub(sx + 2, sy + 1, sx + 3, sy + 3, pal.freeze);
        fillSub(sx + 5, sy + 1, sx + 6, sy + 3, pal.freeze);
      }
    }

    // 玩家坦克
    const p = game.player;
    if (p && p.alive) {
      const sx = p.x * 4;
      const sy = p.y * 4;
      drawBitmap(TANK_SPRITES.A[p.dir], sx, sy, pal.player);
      fillSub(sx + 3, sy + 3, sx + 5, sy + 5, pal.playerCore);
      if (p.shieldMs > 0 && blinkOn(ms, 200)) {
        // 四角护盾括号
        fillSub(sx, sy, sx + 2, sy + 1, pal.shield);
        fillSub(sx, sy, sx + 1, sy + 2, pal.shield);
        fillSub(sx + 6, sy, sx + 8, sy + 1, pal.shield);
        fillSub(sx + 7, sy, sx + 8, sy + 2, pal.shield);
        fillSub(sx, sy + 7, sx + 2, sy + 8, pal.shield);
        fillSub(sx, sy + 6, sx + 1, sy + 8, pal.shield);
        fillSub(sx + 6, sy + 7, sx + 8, sy + 8, pal.shield);
        fillSub(sx + 7, sy + 6, sx + 8, sy + 8, pal.shield);
      }
    }

    // 特效
    for (const fx of game.fx) {
      const progress = Math.min(1, fx.age / fx.duration);
      const phase = prefersReducedMotion ? 1 : Math.min(2, Math.floor(progress * 3));
      const cx = fx.x * 4 + 2;
      const cy = fx.y * 4 + 2;
      if (fx.kind === 'brick') {
        fillSub(fx.x * 4 + 1, fx.y * 4 + 1, fx.x * 4 + 2, fx.y * 4 + 2, pal.fx);
        fillSub(fx.x * 4 + 2, fx.y * 4 + 2, fx.x * 4 + 3, fx.y * 4 + 3, pal.fx);
        if (phase >= 1) fillSub(fx.x * 4, fx.y * 4, fx.x * 4 + 1, fx.y * 4 + 1, pal.fx);
      } else if (fx.kind === 'spark') {
        fillSub(cx - 1, cy - 1, cx + 1, cy + 1, pal.fx);
        if (phase >= 1) {
          fillSub(cx - 2, cy, cx - 1, cy + 1, pal.fx);
          fillSub(cx + 1, cy, cx + 2, cy + 1, pal.fx);
          fillSub(cx, cy - 2, cx + 1, cy - 1, pal.fx);
          fillSub(cx, cy + 1, cx + 1, cy + 2, pal.fx);
        }
      } else {
        const radius = [1.6, 2.6, 3.4][phase];
        const baseX = fx.x * 4 + 4;
        const baseY = fx.y * 4 + 4;
        for (let i = 0; i < FX_DOTS.length; i += 1) {
          const [dx, dy] = FX_DOTS[i];
          const px = Math.round(baseX + dx * radius) - 1;
          const py = Math.round(baseY + dy * radius) - 1;
          fillSub(px, py, px + 1, py + 1, pal.fx);
        }
      }
    }
  }

  /* ---------------- 清理 ---------------- */
  function cleanup() {
    if (disposed) return;
    disposed = true;
    controller.abort();
    cancelAnimationFrame(animationId);
    animationId = 0;
    cancelClearTimer();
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
    if (window.__tankBattleDebug === debug) {
      try {
        delete window.__tankBattleDebug;
      } catch (error) {
        window.__tankBattleDebug = undefined;
      }
    }
    audio.dispose();
  }

  cleanup.isInProgress = () => uiState === 'running' || uiState === 'paused';
  cleanup.suspend = () => {
    if (uiState !== 'running' || game.status !== 'playing') return false;
    pauseGame(true);
    return true;
  };
  cleanup.resume = () => {
    if (!disposed && uiState === 'paused') resumeGame();
  };

  return cleanup;
}

export const __test__ = {
  id,
  title,
  STORAGE_KEYS: Object.freeze({ BEST_KEY, MUTANT_BEST_KEY, MODE_KEY, SOUND_KEY })
};
