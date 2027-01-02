import * as core from './galaxian-core.js';
import { createAudio } from './galaxian-audio.js';
import { readJSON, readNumber, writeJSON, writeNumber } from '../../shared/storage.js';

export const id = 'galaxian';
export const title = '小蜜蜂';
export const status = 'available';

const BEST_KEY = 'mod-galaxian-best';
const MUTANT_BEST_KEY = 'mod-galaxian-best-mutant';
const MODE_KEY = 'mod-galaxian-mode-v1';
const SOUND_KEY = 'mod-galaxian-sound-v1';

const MODES = Object.freeze(['classic', 'mutant']);
const MODE_LABELS = Object.freeze({ classic: '经典蜂群', mutant: '霓虹蜂群' });
const MODE_SHORT = Object.freeze({ classic: '经典', mutant: '霓虹' });

const KEY_LEFT = new Set(['ArrowLeft', 'KeyA']);
const KEY_RIGHT = new Set(['ArrowRight', 'KeyD']);
const FIRE_KEYS = new Set(['Space', 'KeyJ', 'KeyK']);

const TEMPLATE = `
  <div class="mod-galaxian-root gx-root" data-mode="classic" data-state="idle">
    <div class="brick-shell" data-brick-mode="classic" data-brick-theme="galaxian-classic">
      <div class="brick-shell__top">
        <div class="brick-shell__side brick-shell__side--left" aria-hidden="true"></div>
        <div class="brick-shell__side brick-shell__side--right" aria-hidden="true"></div>
        <div class="brick-shell__brand" aria-label="14 · GALAXIAN"><span class="brick-shell__brand-no">14</span> <span class="brick-shell__brand-sep" aria-hidden="true">·</span> <span class="brick-shell__brand-name">GALAXIAN</span></div>
        <div class="brick-shell__bezel">
          <div class="brick-shell__bezel-inner">
            <div class="brick-shell__screen">
              <div class="gx-lcd" data-gx-lcd data-gx-mode="classic">
                <div class="gx-hud" id="mod-gx-hud">
                  <div class="gx-hud-row gx-hud-row--score">
                    <span class="gx-hud-cell gx-hud-cell--score"><span class="gx-hud-label">SCORE</span><b class="gx-hud-val" id="mod-gx-score">000000</b></span>
                    <span class="gx-hud-cell gx-hud-cell--hi"><span class="gx-hud-label">HI</span><b class="gx-hud-val gx-hud-val--hi" id="mod-gx-best">000000</b></span>
                  </div>
                  <div class="gx-hud-row gx-hud-row--wave">
                    <span class="gx-hud-cell"><span class="gx-hud-label">WAVE</span><b class="gx-hud-val" id="mod-gx-wave">1</b></span>
                    <span class="gx-hud-cell"><span class="gx-hud-label">剩余</span><b class="gx-hud-val" id="mod-gx-left">46</b></span>
                    <span class="gx-hud-cell gx-hud-cell--lives"><span class="gx-hud-label">LIFE</span><b class="gx-hud-val gx-hud-hearts" id="mod-gx-lives" aria-label="剩余生命 3">♥♥♥</b></span>
                  </div>
                </div>
                <div class="gx-field" id="mod-gx-field" data-gx-field>
                  <canvas class="gx-canvas" id="mod-gx-canvas" width="204" height="374" tabindex="0" role="img" aria-label="小蜜蜂点阵战场：12 列×22 行全宽 LCD。使用左右方向键或实体左右键移动，FIRE 或空格开火，也可在战场上左右拖动并轻点开火。">你的浏览器不支持 Canvas。</canvas>
                </div>
                <div class="gx-status" id="mod-gx-status" data-gx-status>
                  <span class="gx-badge" id="mod-gx-badge">经典蜂群</span>
                  <span class="gx-status-text" id="mod-gx-status-text">WAVE 1 · 剩余 46 · 俯冲 0/2</span>
                </div>
                <div class="gx-overlay" id="mod-gx-overlay" data-gx-overlay data-gx-view="idle" role="dialog" aria-label="小蜜蜂菜单"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="brick-shell__hinge" aria-hidden="true"></div>

      <div class="brick-shell__deck">
        <div class="brick-shell__functions" role="group" aria-label="功能键">
          <button type="button" class="brick-key brick-key--fn" id="mod-gx-power" data-gx-btn="power" aria-label="ON/OFF 开始或结束本局"><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">ON/OFF</span></button>
          <button type="button" class="brick-key brick-key--fn" id="mod-gx-pause-button" data-gx-btn="pause" aria-label="S/P 暂停" disabled><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">S/P</span></button>
          <button type="button" class="brick-key brick-key--fn" id="mod-gx-sound" data-gx-btn="sound" aria-label="SOUND 关闭按键音效" aria-pressed="true"><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">SOUND</span></button>
        </div>
        <div class="brick-shell__controls">
          <div class="brick-shell__dpad" role="group" aria-label="实体方向键">
            <button type="button" class="brick-key brick-key--round" data-gx-dir="up" aria-label="向上移动（小蜜蜂中未使用）" disabled><span class="brick-key__cap" aria-hidden="true">↑</span><span class="brick-key__label">UP</span></button>
            <button type="button" class="brick-key brick-key--round" data-gx-dir="left" aria-label="向左移动炮台" disabled><span class="brick-key__cap" aria-hidden="true">←</span><span class="brick-key__label">LEFT</span></button>
            <span class="brick-shell__cross" aria-hidden="true"></span>
            <button type="button" class="brick-key brick-key--round" data-gx-dir="right" aria-label="向右移动炮台" disabled><span class="brick-key__cap" aria-hidden="true">→</span><span class="brick-key__label">RIGHT</span></button>
            <button type="button" class="brick-key brick-key--round" data-gx-dir="down" aria-label="向下移动（小蜜蜂中未使用）" disabled><span class="brick-key__cap" aria-hidden="true">↓</span><span class="brick-key__label">DOWN</span></button>
          </div>
          <div class="brick-shell__actions">
            <button type="button" class="brick-key brick-key--big" id="mod-gx-fire" data-gx-btn="fire" aria-label="FIRE 开始游戏"><span class="brick-key__cap" aria-hidden="true">FIRE</span></button>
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
            <span class="brick-shell__print-code">LOOSECK E-0014</span>
          </div>
        </div>
      </div>
    </div>
    <p class="mod-galaxian-sr-only" id="mod-gx-announcement" aria-live="polite" aria-atomic="true"></p>
  </div>
`;

/* ---------------- 经典模式 8×8 单色点阵精灵 ---------------- */
const BITMAPS = Object.freeze({
  blue: [
    [
      '00111100', '01111110', '11100111', '11111111',
      '01111110', '00111100', '00011000', '00100100'
    ],
    [
      '10100101', '11111111', '01111110', '11111111',
      '01111110', '00111100', '00011000', '00100100'
    ]
  ],
  purple: [
    [
      '10000001', '11000011', '01111110', '11111111',
      '01111110', '00111100', '00011000', '01000010'
    ],
    [
      '01000010', '11000011', '01111110', '11111111',
      '11111111', '00111100', '00011000', '10000001'
    ]
  ],
  red: [
    [
      '01000010', '11100111', '01111110', '11111111',
      '11111111', '01111110', '00111100', '00011000'
    ],
    [
      '10000001', '11100111', '01111110', '11111111',
      '11111111', '01111110', '00111100', '00011000'
    ]
  ],
  flagship: [
    [
      '01011010', '11111111', '01111110', '11111111',
      '11111111', '11111111', '01111110', '00011000'
    ],
    [
      '10011001', '11111111', '01111110', '11111111',
      '11111111', '11111111', '01111110', '00111100'
    ]
  ]
});

const PLAYER_BITMAP = Object.freeze([
  '000001100000',
  '000001100000',
  '000011110000',
  '000011110000',
  '000111111000',
  '001111111100',
  '111111111111',
  '111111111111'
]);

const BOOM_BITMAPS = Object.freeze([
  ['0000000', '0000000', '0000100', '0000000', '0000000', '0000000', '0000000'],
  ['0000000', '0000000', '0000100', '0011100', '0000100', '0000000', '0000000'],
  ['0000000', '0100010', '0001000', '0010100', '0001000', '0100010', '0000000'],
  ['1000001', '0001000', '0100010', '0010000', '0100010', '0001000', '1000001']
]);

const BIG_BOOM_BITMAPS = Object.freeze([
  ['0000000', '0000000', '0000100', '0000000', '0000000', '0000000', '0000000'],
  ['0000000', '0010000', '0000100', '0101010', '0000100', '0010000', '0000000'],
  ['1000001', '0100010', '0010100', '0001000', '0010100', '0100010', '1000001'],
  ['1010101', '0100010', '1000001', '0010000', '1000001', '0100010', '1010101']
]);

const MUTANT_COLORS = Object.freeze({
  blue: '#4FC3FF',
  purple: '#B08CFF',
  red: '#FF5C7A',
  flagship: '#FFD23F'
});

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const $ = (selector) => container.querySelector(selector);
  const elements = {
    root: $('.mod-galaxian-root'),
    shell: $('.brick-shell'),
    lcd: $('.gx-lcd'),
    field: $('.gx-field'),
    canvas: $('#mod-gx-canvas'),
    overlay: $('#mod-gx-overlay'),
    score: $('#mod-gx-score'),
    best: $('#mod-gx-best'),
    wave: $('#mod-gx-wave'),
    remaining: $('#mod-gx-left'),
    lives: $('#mod-gx-lives'),
    modeBadge: $('#mod-gx-badge'),
    status: $('#mod-gx-status'),
    statusText: $('#mod-gx-status-text'),
    powerButton: $('#mod-gx-power'),
    pauseButton: $('#mod-gx-pause-button'),
    soundButton: $('#mod-gx-sound'),
    fireButton: $('#mod-gx-fire'),
    dirButtons: Array.from(container.querySelectorAll('[data-gx-dir]')),
    announcement: $('#mod-gx-announcement')
  };

  const ctx = elements.canvas ? elements.canvas.getContext('2d') : null;
  if (!ctx) {
    container.innerHTML = '<p class="mod-galaxian-load-error" role="alert">当前浏览器不支持 Canvas，无法启动游戏。</p>';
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
  let confirmKind = null; // reset | power | mode
  let pendingMode = null;
  let resumeAfterConfirm = false;
  let lastResult = null;
  let overlaySig = '';

  let animationId = 0;
  let previousFrame = 0;
  let viewW = 0;
  let viewH = 0;
  let view = { W: 0, H: 0, cell: 0, pfX: 0, pfY: 0, pfW: 0, pfH: 0 };
  let resizeObserver = null;
  let fitFrame = 0;
  let announcementTimer = 0;
  let frozen = false;
  let shakeMs = 0;
  let flashMs = 0;

  const held = { button: null, key: null, drag: null };
  const fireHeld = { button: false, key: false, drag: false };
  let canvasPointer = null;

  const panelCache = {
    score: '', best: '', wave: -1, remaining: -1, lives: '', statusText: '', badge: '', warn: null
  };

  // 调试钩子先声明占位，函数提升后可引用 debug
  let debug = null;

  bindEvents();
  updateModeUI();
  updateUI();
  renderPanel(true);
  renderStatus(true);
  observeField();
  resizeCanvas();
  draw(performance.now());

  /* ---------------- 调试钩子 ---------------- */
  debug = {
    snapshot() {
      return buildSnapshot();
    },
    getState() {
      return buildSnapshot();
    },
    game() {
      return game;
    },
    core,
    start() {
      startGame();
      return buildSnapshot();
    },
    pause() {
      pauseGame(false);
      return buildSnapshot();
    },
    resume() {
      resumeGame();
      return buildSnapshot();
    },
    restart() {
      startGame();
      return buildSnapshot();
    },
    toIdle() {
      resetToIdle();
      return buildSnapshot();
    },
    setMode(target) {
      applyMode(target);
      return buildSnapshot();
    },
    freeze() {
      frozen = true;
      return buildSnapshot();
    },
    unfreeze() {
      frozen = false;
      return buildSnapshot();
    },
    step(ms = 16, input = {}) {
      core.step(game, ms, input);
      afterStep();
      if (uiState === 'running' && game.status === 'playing') {
        renderPanel(true);
        renderStatus(true);
      }
      draw(performance.now());
      return buildSnapshot();
    },
    refresh() {
      afterStep();
      updateUI();
      draw(performance.now());
      return buildSnapshot();
    },
    getOverlayText() {
      return elements.overlay.textContent.replace(/\s+/g, ' ').trim();
    },
    triggerAction(action) {
      const btn = elements.overlay.querySelector(`[data-gx-action="${action}"]`);
      if (btn) btn.click();
      return buildSnapshot();
    },
    clickMode(target) {
      const btn = elements.root.querySelector(`.gx-mode-button[data-mode="${target}"]`);
      if (btn) btn.click();
      return buildSnapshot();
    },
    isInProgress() {
      return uiState === 'running' || uiState === 'paused';
    },
    view() {
      return { ...view };
    },
    drawNow() {
      draw(performance.now());
      return buildSnapshot();
    }
  };
  window.__galaxianDebug = debug;

  function buildSnapshot() {
    return {
      ui: uiState,
      mode,
      overlayView,
      confirmKind,
      pendingMode,
      viewSize: viewW,
      viewHeight: viewH,
      soundOn,
      frozen,
      best: { ...bestByMode },
      lastResult: lastResult ? { ...lastResult } : null,
      game: {
        mode: game.mode,
        status: game.status,
        phase: game.phase,
        phaseMs: game.phaseMs,
        wave: game.wave,
        waveTotal: game.waveTotal,
        escapedThisWave: game.escapedThisWave,
        score: game.score,
        lives: game.lives,
        destroyed: game.destroyed,
        kills: { ...game.kills },
        extraLifeAwarded: game.extraLifeAwarded,
        formationOffset: game.formationOffset,
        formationDir: game.formationDir,
        formationPauseMs: game.formationPauseMs,
        diveTimerMs: game.diveTimerMs,
        flagshipRewardMs: game.flagshipRewardMs,
        swarm: game.swarm,
        enemies: game.enemies.map((enemy) => ({ ...enemy, escortIds: [...(enemy.escortIds || [])] })),
        bullets: game.bullets.map((bullet) => ({ ...bullet })),
        player: { ...game.player }
      }
    };
  }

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
    return value === 'mutant' ? 'mutant' : 'classic';
  }
  function isMutant() {
    return mode === 'mutant';
  }
  function formatScore(value) {
    const n = Math.max(0, Math.floor(Number(value) || 0));
    return String(Math.min(999999, n)).padStart(6, '0');
  }
  function isTypingTarget(target) {
    if (!(target instanceof Element)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }
  function isNativeControl(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('button, a, input, select, textarea'));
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
    elements.fireButton.classList.remove('is-pressed');
  }
  function getInput() {
    return {
      left: held.button === 'left' || held.key === 'left' || held.drag === 'left',
      right: held.button === 'right' || held.key === 'right' || held.drag === 'right',
      fire: fireHeld.button || fireHeld.key || fireHeld.drag
    };
  }

  /* ---------------- 事件绑定 ---------------- */
  function bindEvents() {
    elements.powerButton.addEventListener('click', handlePowerClick, { signal });
    elements.pauseButton.addEventListener('click', togglePause, { signal });
    elements.soundButton.addEventListener('click', toggleSound, { signal });
    elements.overlay.addEventListener('click', handleOverlayClick, { signal });
    syncSoundUI();

    elements.dirButtons.forEach((button) => {
      const dirName = button.dataset.gxDir;
      if (dirName !== 'left' && dirName !== 'right') return; // ↑↓ 保留外观，不绑动作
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
          if (event.detail !== 0) return; // 只处理键盘激活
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
        elements.fireButton.classList.add('is-pressed');
        try {
          elements.fireButton.setPointerCapture(event.pointerId);
        } catch (error) {
          /* 同上 */
        }
        audio.unlock();
        audio.play('key');
        kick();
      },
      { signal }
    );
    const releaseFire = () => {
      fireHeld.button = false;
      elements.fireButton.classList.remove('is-pressed');
    };
    elements.fireButton.addEventListener('pointerup', releaseFire, { signal });
    elements.fireButton.addEventListener('pointercancel', releaseFire, { signal });
    elements.fireButton.addEventListener('lostpointercapture', releaseFire, { signal });
    elements.fireButton.addEventListener(
      'click',
      (event) => {
        if (uiState === 'running' && game.status === 'playing' && !confirmKind) {
          if (event.detail === 0) {
            audio.play('key');
            fireHeld.key = true;
            kick();
            later(() => {
              fireHeld.key = false;
            }, 80);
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

  /* ---------------- 画布手势：左右拖动移动 / 轻点开火 ---------------- */
  function handleCanvasPointerDown(event) {
    if (uiState !== 'running' || game.status !== 'playing' || confirmKind) return;
    event.preventDefault();
    canvasPointer = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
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
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
      canvasPointer.dragging = true;
      canvasPointer.lastX = event.clientX;
      held.drag = dx > 0 ? 'right' : 'left';
      audio.play('dir', held.drag);
      kick();
      return;
    }
    const mx = event.clientX - canvasPointer.lastX;
    if (Math.abs(mx) < 8) return;
    canvasPointer.lastX = event.clientX;
    const dirName = mx > 0 ? 'right' : 'left';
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
    if (!wasDrag && elapsed < 240 && uiState === 'running' && game.status === 'playing' && !confirmKind) {
      fireHeld.drag = true;
      kick();
      later(() => {
        fireHeld.drag = false;
      }, 90);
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

    if (uiState !== 'running' || confirmKind) {
      if (confirmKind) {
        if (event.code === 'Enter') {
          event.preventDefault();
          const ok = elements.overlay.querySelector('[data-gx-action="reset-confirm"], [data-gx-action="power-confirm"], [data-gx-action="mode-confirm"]');
          ok?.click();
        }
        return;
      }
      if (event.code === 'Enter' || event.code === 'Space') {
        if (isNativeControl(event.target) || event.repeat) return;
        event.preventDefault();
        const primary = elements.overlay.querySelector('[data-gx-primary]');
        primary?.click();
        return;
      }
      if (event.code === 'KeyP' && uiState === 'paused') {
        event.preventDefault();
        if (!event.repeat) resumeGame();
      }
      return;
    }

    if (KEY_LEFT.has(event.code) || KEY_RIGHT.has(event.code)) {
      event.preventDefault();
      const dirName = KEY_LEFT.has(event.code) ? 'left' : 'right';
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
    if (KEY_LEFT.has(event.code) || KEY_RIGHT.has(event.code)) {
      const dirName = KEY_LEFT.has(event.code) ? 'left' : 'right';
      if (held.key === dirName) held.key = null;
    }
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
    audio.play('key');
    openConfirm('power');
  }

  function handleGoClick() {
    if (uiState === 'idle' || uiState === 'over') {
      startGame();
      return;
    }
    if (uiState === 'paused' && !confirmKind) resumeGame();
  }

  function handleOverlayClick(event) {
    const modeButton = event.target.closest('.gx-mode-button');
    if (modeButton && elements.overlay.contains(modeButton)) {
      audio.play('key');
      requestModeSwitch(modeButton.dataset.mode);
      return;
    }
    const actionButton = event.target.closest('[data-gx-action]');
    if (!actionButton || !elements.overlay.contains(actionButton)) return;
    const action = actionButton.dataset.gxAction;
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
    const turningOn = !soundOn;
    if (!turningOn) audio.play('key');
    soundOn = turningOn;
    audio.setMuted(!soundOn);
    writeJSON(SOUND_KEY, soundOn);
    syncSoundUI();
    if (soundOn) audio.play('key');
  }

  /* ---------------- 状态机 ---------------- */
  function getOverlayView() {
    if (confirmKind === 'reset' || confirmKind === 'power' || confirmKind === 'mode') return 'confirm';
    if (uiState === 'idle') return 'idle';
    if (uiState === 'paused') return 'paused';
    if (uiState === 'over') return 'over';
    return 'none';
  }

  function updateUI() {
    overlayView = getOverlayView();
    const hasOverlay = overlayView !== 'none';
    const isRunning = uiState === 'running';
    const playing = isRunning && game.status === 'playing';

    elements.root.dataset.state = uiState;
    elements.lcd.dataset.gxView = overlayView;
    elements.lcd.classList.toggle('has-overlay', hasOverlay);
    elements.modeBadge.textContent = MODE_LABELS[mode];

    elements.pauseButton.disabled = !(playing || uiState === 'paused') || Boolean(confirmKind);
    elements.pauseButton.setAttribute('aria-label', uiState === 'paused' ? 'S/P 继续' : 'S/P 暂停');
    elements.pauseButton.classList.toggle('is-active', uiState === 'paused');
    elements.fireButton.disabled = Boolean(confirmKind);
    elements.fireButton.setAttribute(
      'aria-label',
      uiState === 'paused' ? 'FIRE 继续游戏' : uiState === 'over' ? 'FIRE 再来一局' : uiState === 'idle' ? 'FIRE 开始游戏' : 'FIRE 开火'
    );
    elements.dirButtons.forEach((button) => {
      const dirName = button.dataset.gxDir;
      if (dirName !== 'left' && dirName !== 'right') {
        button.disabled = true;
        return;
      }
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
    overlaySig = '';
    shakeMs = 0;
    flashMs = 0;
    cancelAnimationFrame(animationId);
    animationId = 0;
    game = core.createGame({ mode, rng: Math.random });
    core.drainEvents(game);
    resetHeld();
    uiState = 'running';
    frozen = false;
    updateUI();
    renderPanel(true);
    renderStatus(true);
    scheduleResize();
    draw(performance.now());
    announce('小蜜蜂开始。击落 46 只蜂群，清完一波进入下一波。');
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
    overlaySig = '';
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
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    lastResult = null;
    overlaySig = '';
    resetHeld();
    uiState = 'idle';
    game = core.createGame({ mode, rng: Math.random });
    core.drainEvents(game);
    updateUI();
    renderPanel(true);
    renderStatus(true);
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
    overlaySig = '';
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
    overlaySig = '';
    if (shouldResume && uiState === 'paused') resumeGame();
    else updateUI();
  }

  function requestModeSwitch(nextMode) {
    const target = normalizeMode(nextMode);
    if (disposed || target === mode || confirmKind) return;
    if (uiState !== 'running' && uiState !== 'paused') {
      applyMode(target);
      announce(`已切换至${MODE_LABELS[target]}。`);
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
    overlaySig = '';
    resetToIdle();
    updateModeUI();
    renderPanel(true);
    renderStatus(true);
    scheduleResize();
  }

  function cancelModeSwitch() {
    const shouldResume = resumeAfterConfirm;
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    overlaySig = '';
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
    announce(`已切换至${MODE_LABELS[next]}。`);
  }

  /* ---------------- 主循环 ---------------- */
  function updateFrame(now) {
    animationId = 0;
    if (disposed || uiState !== 'running') return;
    if (frozen) {
      previousFrame = now;
      draw(now);
      animationId = window.requestAnimationFrame(updateFrame);
      return;
    }
    const dt = Math.min(100, Math.max(0, now - previousFrame));
    previousFrame = now;
    if (game.status === 'playing' && !confirmKind) core.step(game, dt, getInput());
    afterStep();
    if (uiState !== 'running') {
      draw(now);
      return;
    }
    draw(now);
    animationId = window.requestAnimationFrame(updateFrame);
  }

  function kick() {
    if (uiState !== 'running' || disposed) return;
    if (animationId) return;
    previousFrame = performance.now();
    animationId = window.requestAnimationFrame(updateFrame);
  }

  function afterStep() {
    const events = core.drainEvents(game);
    handleEvents(events);
    renderPanel();
    renderStatus();
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'playerFire') {
        audio.play('fire');
      } else if (ev.type === 'enemyFire') {
        audio.play('enemyFire');
      } else if (ev.type === 'enemyKilled') {
        if (ev.enemyType === 'flagship') {
          audio.play('flagshipKill');
          flashMs = 180;
          if (ev.flagshipCase && ev.flagshipCase.baseScore >= 800) announce('先清两架护航再击毁旗舰，800 分！');
          else if (ev.inFlight) announce('击毁飞行中的旗舰，全场停火 1.2 秒。');
        } else {
          audio.play('kill');
        }
        if (ev.enemyType === 'flagship' && !ev.inFlight) shakeMs = 160;
      } else if (ev.type === 'enemyDestroyed') {
        audio.play('kill');
      } else if (ev.type === 'flagshipReward') {
        // 已由旗舰击毁事件覆盖
      } else if (ev.type === 'playerHit') {
        audio.play('playerHit');
        shakeMs = 320;
      } else if (ev.type === 'gameOver') {
        finishRound();
      } else if (ev.type === 'waveStart') {
        audio.play('wave');
        announce(`第 ${ev.wave} 波，旗舰 ${ev.flagships} 架，共 ${ev.total} 只蜂群。`);
      } else if (ev.type === 'waveClear') {
        audio.play('clear');
        flashMs = 240;
        announce(`第 ${ev.wave} 波清除！`);
      } else if (ev.type === 'swarmStart') {
        audio.play('swarm');
        announce('狂暴蜂群！剩余敌机连续俯冲，不再返回编队。');
      } else if (ev.type === 'flagshipEscape') {
        audio.play('escape');
        announce('旗舰逃跑，下一波会多带回一架旗舰。');
      } else if (ev.type === 'extraLife') {
        audio.play('extra');
        announce('得分超过 7000，生命加 1！');
      } else if (ev.type === 'respawn') {
        announce(`剩余 ${ev.lives} 条命，1.5 秒无敌。`);
      }
    }
  }

  function finishRound() {
    cancelAnimationFrame(animationId);
    animationId = 0;
    resetHeld();
    uiState = 'over';
    const score = Math.floor(game.score);
    const previousBest = bestByMode[mode];
    const newBest = score > previousBest;
    if (newBest) {
      bestByMode[mode] = score;
      writeNumber(mode === 'mutant' ? MUTANT_BEST_KEY : BEST_KEY, score);
    }
    bestScore = bestByMode[mode];
    lastResult = {
      score,
      best: bestScore,
      wave: game.wave,
      destroyed: game.destroyed,
      flagshipKills: game.kills.flagship,
      newBest
    };
    overlaySig = '';
    audio.play('over');
    updateUI();
    renderPanel(true);
    renderStatus(true);
  }

  /* ---------------- HUD / 状态条 ---------------- */
  function bump(el) {
    if (!el || prefersReducedMotion) return;
    el.classList.remove('is-bump');
    void el.offsetWidth;
    el.classList.add('is-bump');
  }

  function renderPanel(force = false) {
    const scoreText = formatScore(game.score);
    if (force || panelCache.score !== scoreText) {
      if (!force && panelCache.score && scoreText !== panelCache.score) bump(elements.score);
      elements.score.textContent = scoreText;
      panelCache.score = scoreText;
    }
    const bestText = formatScore(Math.max(bestScore, game.score));
    if (force || panelCache.best !== bestText) {
      elements.best.textContent = bestText;
      panelCache.best = bestText;
    }
    const wave = game.wave;
    if (force || panelCache.wave !== wave) {
      elements.wave.textContent = String(wave);
      panelCache.wave = wave;
    }
    const remaining = game.enemies.length;
    if (force || panelCache.remaining !== remaining) {
      elements.remaining.textContent = String(remaining);
      panelCache.remaining = remaining;
      elements.canvas.setAttribute('aria-label', `小蜜蜂点阵战场：第 ${wave} 波，剩余 ${remaining} 只敌机。使用左右方向键或实体左右键移动，FIRE 或空格开火。`);
    }
    const lives = Math.max(0, game.lives);
    if (force || panelCache.lives !== lives) {
      elements.lives.textContent = lives > 0 ? '♥'.repeat(lives) : '—';
      elements.lives.setAttribute('aria-label', `剩余生命 ${lives}`);
      panelCache.lives = lives;
    }
  }

  function renderStatus(force = false) {
    const divers = core.countActiveDivers(game);
    const cap = core.getDiveCap(game);
    let text;
    let warn = false;
    if (uiState === 'idle' || game.status === 'over') {
      text = `WAVE ${game.wave} · 剩余 ${game.enemies.length} · 俯冲 ${divers}/${cap}`;
    } else if (game.swarm) {
      text = `狂暴蜂群 · 剩余 ${game.enemies.length} · 俯冲 ${divers}/${cap}`;
      warn = true;
    } else if (game.flagshipRewardMs > 0) {
      text = `旗舰停火 ${(game.flagshipRewardMs / 1000).toFixed(1)}s · 剩余 ${game.enemies.length}`;
      warn = true;
    } else {
      text = `WAVE ${game.wave} · 剩余 ${game.enemies.length} · 俯冲 ${divers}/${cap}`;
    }
    const badge = MODE_LABELS[mode];
    if (force || panelCache.badge !== badge) {
      elements.modeBadge.textContent = badge;
      panelCache.badge = badge;
    }
    if (force || panelCache.statusText !== text) {
      elements.statusText.textContent = text;
      panelCache.statusText = text;
    }
    if (force || panelCache.warn !== warn) {
      elements.status.dataset.warn = warn ? '1' : '0';
      panelCache.warn = warn;
    }
  }

  /* ---------------- 弹层渲染 ---------------- */
  function renderOverlay() {
    const view = overlayView;
    elements.overlay.dataset.gxView = view;
    if (view === 'none') {
      elements.overlay.hidden = true;
      elements.overlay.innerHTML = '';
      overlaySig = '';
      return;
    }
    const sig = [
      view,
      mode,
      confirmKind || '',
      pendingMode || '',
      bestByMode.classic,
      bestByMode.mutant,
      lastResult ? `${lastResult.score}|${lastResult.best}|${lastResult.wave}|${lastResult.destroyed}|${lastResult.newBest}` : '',
      view === 'paused' ? `${game.wave}|${game.enemies.length}|${game.score}` : ''
    ].join('::');
    if (sig === overlaySig && !elements.overlay.hidden) return;
    overlaySig = sig;
    elements.overlay.hidden = false;
    if (view === 'idle') elements.overlay.innerHTML = renderIdleOverlay();
    else if (view === 'paused') elements.overlay.innerHTML = renderPausedOverlay();
    else if (view === 'confirm') elements.overlay.innerHTML = renderConfirmOverlay();
    else elements.overlay.innerHTML = renderOverOverlay();
  }

  function renderModeButtons() {
    return `
      <div class="gx-mode-switch" role="group" aria-label="游戏模式">
        <button class="gx-mode-button mod-galaxian-mode-button" type="button" data-mode="classic" aria-pressed="${mode === 'classic'}">
          <span class="gx-mode-button-name">经典蜂群</span>
          <span class="gx-mode-button-sub">点阵 LCD · 单发弹</span>
        </button>
        <button class="gx-mode-button mod-galaxian-mode-button" type="button" data-mode="mutant" aria-pressed="${mode === 'mutant'}">
          <span class="gx-mode-button-name">霓虹蜂群</span>
          <span class="gx-mode-button-sub">矢量发光 · 双发 ×1.5</span>
        </button>
      </div>
    `;
  }

  function renderIdleOverlay() {
    const rules = mode === 'classic'
      ? '46 只蜂群分 6 层编队：击落全部进入下一波。编队剩 3 只触发狂暴蜂群；先清两架护航再击毁旗舰得 800 分。'
      : '同规则霓虹高精版：炮台同屏 2 发弹、俯冲更密更快（×1.2）、得分 ×1.5，剩余 3 只触发霓虹狂暴蜂群。';
    return `
      <div class="gx-overlay-inner gx-overlay-inner--idle">
        <p class="gx-overlay-kicker">14 · GALAXIAN · 1979 街机原版</p>
        <h2 class="gx-overlay-title">小蜜蜂</h2>
        <p class="gx-overlay-sub">46 只蜂群 · 10 列编队 · 全宽点阵战场</p>
        ${renderModeButtons()}
        <p class="gx-best-line">最高分 ${formatScore(bestByMode[mode])} · ${MODE_LABELS[mode]}</p>
        <p class="gx-rules">${rules}</p>
        <p class="gx-overlay-touch">← → 移动，FIRE 开火 / 长按连发；也可在战场左右拖动、轻点开火</p>
        <button class="gx-btn gx-btn--primary" id="mod-gx-start" type="button" data-gx-action="start" data-gx-primary>开始游戏</button>
        <p class="gx-overlay-hint">←→ / A D 移动 · 空格开火 · P / Esc 暂停</p>
      </div>
    `;
  }

  function renderPausedOverlay() {
    return `
      <div class="gx-overlay-inner">
        <p class="gx-overlay-kicker">PAUSED // ${isMutant() ? 'NEON SWARM' : 'CLASSIC SWARM'}</p>
        <h2 class="gx-overlay-title">暂停</h2>
        <p class="gx-overlay-copy">${MODE_LABELS[mode]} · WAVE ${game.wave} · 剩余 ${game.enemies.length} · 当前 ${formatScore(game.score)}</p>
        <div class="gx-overlay-actions">
          <button class="gx-btn gx-btn--primary" type="button" data-gx-action="resume" data-gx-primary>继续游戏</button>
          <div class="gx-overlay-row">
            <button class="gx-btn gx-btn--ghost gx-btn--small" type="button" data-gx-action="restart">重新开始</button>
            <button class="gx-btn gx-btn--ghost gx-btn--small" type="button" data-gx-action="switch-mode">切到${MODE_SHORT[mode === 'classic' ? 'mutant' : 'classic']}</button>
            <button class="gx-btn gx-btn--ghost gx-btn--small" type="button" data-gx-action="idle">待机</button>
          </div>
        </div>
        <p class="gx-overlay-hint">按 P / Esc 或 FIRE 继续</p>
      </div>
    `;
  }

  function renderConfirmOverlay() {
    let title = '重新开始？';
    let copy = '当前得分与波次会清空，从第 1 波重新开局。';
    let okAction = 'reset-confirm';
    let okLabel = '确认重开';
    let cancelAction = 'cancel-confirm';
    if (confirmKind === 'power') {
      title = '结束本局？';
      copy = '将回到小蜜蜂标题页，本局得分不再保留。';
      okAction = 'power-confirm';
      okLabel = '结束本局';
    } else if (confirmKind === 'mode') {
      const label = MODE_LABELS[pendingMode || 'classic'];
      title = `切换到${MODE_SHORT[pendingMode || 'classic']}？`;
      copy = `将结束当前对局并回到标题页，再以「${label}」开始新的一局。`;
      okAction = 'mode-confirm';
      okLabel = '切换并返回';
      cancelAction = 'mode-cancel';
    }
    return `
      <div class="gx-overlay-inner">
        <p class="gx-overlay-kicker">CONFIRM</p>
        <h2 class="gx-overlay-title">${title}</h2>
        <p class="gx-overlay-copy">${copy}</p>
        <div class="gx-overlay-row gx-overlay-row--confirm">
          <button class="gx-btn gx-btn--ghost gx-btn--small" type="button" data-gx-action="${cancelAction}">取消</button>
          <button class="gx-btn gx-btn--primary gx-btn--small" type="button" data-gx-action="${okAction}" data-gx-primary>${okLabel}</button>
        </div>
      </div>
    `;
  }

  function renderOverOverlay() {
    const result = lastResult || {
      score: game.score, best: bestScore, wave: game.wave,
      destroyed: game.destroyed, flagshipKills: game.kills.flagship, newBest: false
    };
    return `
      <div class="gx-overlay-inner">
        <p class="gx-overlay-kicker">GAME OVER · ${isMutant() ? 'NEON SWARM' : 'CLASSIC SWARM'}</p>
        <h2 class="gx-overlay-title">GAME OVER</h2>
        ${result.newBest ? '<p class="gx-new-best">NEW BEST · 新纪录</p>' : `<p class="gx-overlay-sub">${MODE_LABELS[mode]}</p>`}
        <div class="gx-overlay-score">
          <div><span class="gx-overlay-score-label">SCORE</span><span class="gx-overlay-score-value">${formatScore(result.score)}</span></div>
          <div><span class="gx-overlay-score-label">HI</span><span class="gx-overlay-score-value">${formatScore(result.best)}</span></div>
        </div>
        <dl class="gx-overlay-stats gx-overlay-stats--two">
          <div><dt>WAVE</dt><dd>${result.wave}</dd></div>
          <div><dt>DESTROYED</dt><dd>${result.destroyed}</dd></div>
        </dl>
        <div class="gx-overlay-actions">
          <button class="gx-btn gx-btn--primary" type="button" data-gx-action="retry" data-gx-primary>再来一局</button>
          <button class="gx-btn gx-btn--ghost" type="button" data-gx-action="idle">返回标题</button>
        </div>
      </div>
    `;
  }

  function announce(message) {
    if (!elements.announcement) return;
    window.clearTimeout(announcementTimer);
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
    elements.shell.dataset.brickTheme = next === 'mutant' ? 'galaxian-mutant' : 'galaxian-classic';
    elements.lcd.dataset.gxMode = next === 'mutant' ? 'mutant' : 'classic';
    elements.modeBadge.textContent = MODE_LABELS[next];
  }

  /* ---------------- 画布尺寸 ---------------- */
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
    const fieldRect = elements.field.getBoundingClientRect();
    const paddingX = 4;
    const paddingY = 3;
    const availW = Math.max(36, Math.floor(fieldRect.width - paddingX));
    const availH = Math.max(66, Math.floor(fieldRect.height - paddingY));
    // 12×22 战场：始终按整格取最大 12:22 居中放入战场区；矮屏 / 横屏两侧留出的窄幅由 LCD 玻璃底纹承担，不再拉宽点阵拉出大片斜纹死区
    const cellPx = Math.max(3, Math.min(Math.floor(availW / core.COLS), Math.floor(availH / core.ROWS)));
    const width = cellPx * core.COLS;
    const height = cellPx * core.ROWS;
    if (width <= 0 || height <= 0) return;
    elements.canvas.style.width = `${width}px`;
    elements.canvas.style.height = `${height}px`;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.round(width * dpr));
    const pixelH = Math.max(1, Math.round(height * dpr));
    viewW = width;
    viewH = height;
    if (elements.canvas.width !== pixelW || elements.canvas.height !== pixelH) {
      elements.canvas.width = pixelW;
      elements.canvas.height = pixelH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    draw(performance.now());
  }

  /* ---------------- 通用绘制辅助 ---------------- */
  function computeView() {
    const W = viewW || 204;
    const H = viewH || 374;
    const cell = Math.min(W / core.COLS, H / core.ROWS);
    const pfW = cell * core.COLS;
    const pfH = cell * core.ROWS;
    view = { W, H, cell, pfX: (W - pfW) / 2, pfY: (H - pfH) / 2, pfW, pfH };
    return view;
  }

  function drawBitmap(bitmap, px, py, size, color, alpha = 1) {
    const rows = bitmap.length;
    const cols = bitmap[0].length;
    const ux = size / cols;
    const uy = size / rows;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (let r = 0; r < rows; r += 1) {
      const row = bitmap[r];
      let runStart = -1;
      for (let c = 0; c <= cols; c += 1) {
        const on = c < cols && row[c] === '1';
        if (on && runStart < 0) runStart = c;
        if (!on && runStart >= 0) {
          ctx.fillRect(px + runStart * ux, py + r * uy, Math.ceil((c - runStart) * ux * 100) / 100, Math.ceil(uy * 100) / 100);
          runStart = -1;
        }
      }
    }
    ctx.restore();
  }

  function lerpColor(hexA, hexB, t) {
    const a = hexA.replace('#', '');
    const b = hexB.replace('#', '');
    const pa = [0, 2, 4].map((i) => parseInt(a.slice(i, i + 2), 16));
    const pb = [0, 2, 4].map((i) => parseInt(b.slice(i, i + 2), 16));
    const mix = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
    return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
  }

  function roundRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function enterOffsetCells() {
    if (game.phase !== 'waveIn') return 0;
    const total = core.getWaveInMs(game) || 1;
    const frac = Math.max(0, Math.min(1, game.phaseMs / total));
    return -7.5 * frac;
  }

  /* ---------------- 主绘制 ---------------- */
  function draw(now) {
    if (!ctx) return;
    if (!viewW || !viewH) {
      const fieldRect = elements.field.getBoundingClientRect();
      if (fieldRect.width > 0 && fieldRect.height > 0) resizeCanvas();
      return;
    }
    const v = computeView();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, v.W, v.H);

    const classic = !isMutant();
    let shakeX = 0;
    let shakeY = 0;
    if (shakeMs > 0 && !prefersReducedMotion) {
      const mag = Math.min(1, shakeMs / 200) * v.cell * 0.14;
      shakeX = Math.sin(now / 17) * mag;
      shakeY = Math.cos(now / 13) * mag;
    }
    ctx.save();
    ctx.translate(shakeX, shakeY);

    if (classic) drawClassicBackdrop(v);
    else drawMutantBackdrop(v, now);

    const ox = v.pfX;
    const oy = v.pfY;
    const cell = v.cell;

    // 编队入场整体下移
    const enterOff = enterOffsetCells();

    // 敌弹与玩家子弹（先画子弹，实体在上）
    for (const bullet of game.bullets) {
      if (classic) drawClassicBullet(bullet, ox, oy, cell);
      else drawMutantBullet(bullet, ox, oy, cell, now);
    }

    // 敌机
    for (const enemy of game.enemies) {
      const drawY = enemy.y + (enemy.phase === 'formation' ? enterOff : 0);
      if (enemy.phase === 'formation' && game.phase === 'waveIn') {
        const frac = Math.max(0, Math.min(1, game.phaseMs / (core.getWaveInMs(game) || 1)));
        if (enemy.y + enterOff < -0.6) continue;
        if (classic) drawClassicEnemy(enemy, ox, oy, cell, enemy.x, drawY, now, 1 - frac * 0.5);
        else drawMutantEnemy(enemy, ox, oy, cell, enemy.x, drawY, now, 1 - frac * 0.45);
      } else if (classic) {
        drawClassicEnemy(enemy, ox, oy, cell, enemy.x, drawY, now, 1);
      } else {
        drawMutantEnemy(enemy, ox, oy, cell, enemy.x, drawY, now, 1);
      }
    }

    // 玩家炮台
    if (classic) drawClassicPlayer(ox, oy, cell, now);
    else drawMutantPlayer(ox, oy, cell, now);

    // 爆炸 / 命中特效
    for (const fx of game.fx) {
      if (classic) drawClassicFx(fx, ox, oy, cell);
      else drawMutantFx(fx, ox, oy, cell, now);
    }

    // 清波文字 / 狂暴提示
    if (game.phase === 'waveClear') drawWaveClearBanner(v, classic);
    if (game.flagshipRewardMs > 0 && !classic) drawFreezeTint(v, now);
    if (game.swarm && !classic) drawSwarmBorder(v, now);

    // 受击闪光
    if (flashMs > 0 && !prefersReducedMotion) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.35, flashMs / 500);
      ctx.fillStyle = classic ? '#1A241B' : '#00F5D4';
      ctx.fillRect(v.pfX, v.pfY, v.pfW, v.pfH);
      ctx.restore();
    }
    ctx.restore();

    // 计时衰减
    if (shakeMs > 0) shakeMs = Math.max(0, shakeMs - 16);
    if (flashMs > 0) flashMs = Math.max(0, flashMs - 16);
  }

  /* ---------------- 背景与留白死区 ---------------- */
  function drawClassicBackdrop(v) {
    const { W, H, pfX, pfY, pfW, pfH, cell } = v;
    // 留白死区：更暗绿底 + 斜纹
    ctx.fillStyle = '#8E9A80';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.strokeStyle = 'rgba(26, 36, 27, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -H; x < W + H; x += 7) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H, H);
    }
    ctx.stroke();
    ctx.restore();
    // 可玩区实底
    ctx.fillStyle = '#B7C2A6';
    ctx.fillRect(pfX, pfY, pfW, pfH);
    // 2×2 子像素点阵
    ctx.fillStyle = 'rgba(26, 36, 27, 0.16)';
    const sub = cell / core.SUBCELL;
    for (let gy = 0; gy <= core.ROWS * core.SUBCELL; gy += 1) {
      for (let gx = 0; gx <= core.COLS * core.SUBCELL; gx += 1) {
        const px = pfX + gx * sub;
        const py = pfY + gy * sub;
        ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
      }
    }
    // 可玩区封边
    ctx.strokeStyle = '#1A241B';
    ctx.lineWidth = Math.max(2, Math.round(cell * 0.12));
    ctx.strokeRect(pfX, pfY, pfW, pfH);
  }

  function drawMutantBackdrop(v, now) {
    const { W, H, pfX, pfY, pfW, pfH, cell } = v;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070B1B');
    bg.addColorStop(0.5, '#040814');
    bg.addColorStop(1, '#080614');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // 留白死区斜纹
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -H; x < W + H; x += 8) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H, H);
    }
    ctx.stroke();
    ctx.restore();
    // 可玩区深空底 + 星点
    ctx.fillStyle = '#050A14';
    ctx.fillRect(pfX, pfY, pfW, pfH);
    const halo = ctx.createRadialGradient(pfX + pfW / 2, pfY + pfH * 0.18, 0, pfX + pfW / 2, pfY + pfH * 0.18, pfH * 0.55);
    halo.addColorStop(0, 'rgba(79, 108, 255, 0.20)');
    halo.addColorStop(0.55, 'rgba(176, 140, 255, 0.08)');
    halo.addColorStop(1, 'rgba(5, 10, 20, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(pfX, pfY, pfW, pfH);
    const bottomGlow = ctx.createRadialGradient(pfX + pfW / 2, pfY + pfH, 0, pfX + pfW / 2, pfY + pfH, pfH * 0.35);
    bottomGlow.addColorStop(0, 'rgba(0, 245, 212, 0.12)');
    bottomGlow.addColorStop(1, 'rgba(5, 10, 20, 0)');
    ctx.fillStyle = bottomGlow;
    ctx.fillRect(pfX, pfY, pfW, pfH);
    // 点阵网格微光
    ctx.fillStyle = 'rgba(120, 210, 255, 0.16)';
    const sub = cell / core.SUBCELL;
    for (let gy = 0; gy <= core.ROWS * core.SUBCELL; gy += 2) {
      for (let gx = 0; gx <= core.COLS * core.SUBCELL; gx += 2) {
        const tw = 0.35 + 0.45 * Math.abs(Math.sin((gx * 13 + gy * 7) * 0.7 + now * 0.0012));
        ctx.globalAlpha = tw * 0.55;
        ctx.fillRect(Math.round(pfX + gx * sub), Math.round(pfY + gy * sub), 1.2, 1.2);
      }
    }
    ctx.globalAlpha = 1;
    // 可玩区霓虹封边
    ctx.save();
    ctx.shadowColor = '#00F5D4';
    ctx.shadowBlur = cell * 0.35;
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.72)';
    ctx.lineWidth = Math.max(1.5, cell * 0.09);
    ctx.strokeRect(pfX, pfY, pfW, pfH);
    ctx.restore();
  }

  /* ---------------- 经典模式绘制 ---------------- */
  function drawClassicEnemy(enemy, ox, oy, cell, cellX, cellY, now, alpha) {
    const ink = '#1A241B';
    const type = enemy.type;
    const frames = BITMAPS[type] || BITMAPS.blue;
    const frame = frames[Math.floor(now / 150 + enemy.id * 0.37) % 2];
    const size = type === 'flagship' ? cell * 1.28 : cell * 1.04;
    const px = ox + (cellX + 0.5) * cell - size / 2;
    const py = oy + (cellY + 0.5) * cell - size / 2;
    if (enemy.phase !== 'formation') {
      // 俯冲拖尾点
      ctx.save();
      ctx.fillStyle = ink;
      const trailDir = enemy.stage === 'ascend' || enemy.stage === 'swarmUp' ? 1 : -1;
      for (let i = 1; i <= 3; i += 1) {
        ctx.globalAlpha = alpha * (0.32 - i * 0.07);
        const drift = enemy.stage === 'ascend' || enemy.stage === 'swarmUp' ? -trailDir * i : trailDir * i;
        ctx.fillRect(px + size * 0.46, py + size * 0.5 + drift * cell * 0.22, Math.max(1.5, cell * 0.1), Math.max(1.5, cell * 0.1));
      }
      ctx.restore();
    }
    if (enemy.phase === 'dive' && enemy.convoyLeader) {
      // 护航小标记：左右小护角
      ctx.save();
      ctx.fillStyle = ink;
      ctx.globalAlpha = alpha * 0.75;
      ctx.fillRect(px - 2, py + size * 0.4, 2, 2);
      ctx.fillRect(px + size, py + size * 0.4, 2, 2);
      ctx.restore();
    }
    drawBitmap(frame, px, py, size, ink, alpha);
    if (type === 'flagship') {
      // 旗舰额外机冠标识
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = ink;
      ctx.fillRect(px + size * 0.18, py - size * 0.1, size * 0.16, size * 0.12);
      ctx.fillRect(px + size * 0.66, py - size * 0.1, size * 0.16, size * 0.12);
      ctx.restore();
    }
  }

  function drawClassicBullet(bullet, ox, oy, cell) {
    ctx.save();
    ctx.fillStyle = '#1A241B';
    if (bullet.owner === 'player') {
      const w = Math.max(2, bullet.w * cell);
      const h = Math.max(3, bullet.h * cell);
      ctx.fillRect(ox + bullet.x * cell, oy + bullet.y * cell, w, h);
    } else {
      const s = Math.max(2, bullet.w * cell);
      ctx.fillRect(ox + bullet.x * cell, oy + bullet.y * cell, s, s);
      ctx.fillRect(ox + (bullet.x + bullet.w / 2 - 0.04) * cell, oy + (bullet.y - 0.09) * cell, 1.5, 1.5);
    }
    ctx.restore();
  }

  function drawClassicPlayer(ox, oy, cell, now) {
    const p = game.player;
    if (p.invulnMs > 0 && Math.floor(now / 90) % 2 === 0) return;
    const sizeW = core.PLAYER_W * cell;
    const sizeH = core.PLAYER_H * cell;
    drawBitmap(PLAYER_BITMAP, ox + p.x * cell, oy + p.y * cell, sizeW, '#1A241B', 1);
    // 炮口小点
    ctx.fillStyle = '#1A241B';
    ctx.fillRect(ox + (p.x + core.PLAYER_W / 2) * cell - 1, oy + p.y * cell - Math.max(2, cell * 0.14), 2, Math.max(2, cell * 0.14));
    void sizeH;
  }

  function drawClassicFx(fx, ox, oy, cell) {
    const progress = 1 - fx.ms / fx.dur;
    const idx = Math.min(3, Math.max(0, Math.floor(progress * 4)));
    if (fx.kind === 'boom' || fx.kind === 'bigBoom') {
      const bitmaps = fx.kind === 'bigBoom' ? BIG_BOOM_BITMAPS : BOOM_BITMAPS;
      const size = fx.kind === 'bigBoom' ? cell * 2.1 : cell * 1.15;
      const px = ox + (fx.x + 0.5) * cell - size / 2;
      const py = oy + (fx.y + 0.5) * cell - size / 2;
      drawBitmap(bitmaps[idx], px, py, size, '#1A241B', 1);
      if (fx.kind === 'bigBoom' && idx <= 1) {
        ctx.save();
        ctx.fillStyle = '#1A241B';
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2 + idx;
          const r = cell * (1.1 + idx * 0.35);
          ctx.fillRect(ox + (fx.x + 0.5) * cell + Math.cos(a) * r, oy + (fx.y + 0.5) * cell + Math.sin(a) * r, 2, 2);
        }
        ctx.restore();
      }
    } else if (fx.kind === 'hit') {
      const size = cell * (1.4 + progress * 1.2);
      ctx.save();
      ctx.strokeStyle = '#1A241B';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 1 - progress;
      ctx.beginPath();
      ctx.arc(ox + fx.x * cell, oy + fx.y * cell, size, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (fx.kind === 'miss') {
      ctx.fillStyle = '#1A241B';
      ctx.fillRect(ox + (fx.x - 0.1) * cell, oy + fx.y * cell, cell * 0.3, 2);
    } else if (fx.kind === 'extra') {
      ctx.save();
      ctx.strokeStyle = '#1A241B';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 1 - progress;
      ctx.strokeRect(ox + (fx.x - progress * 1.6) * cell, oy + (fx.y - progress * 1.2) * cell, progress * 3.2 * cell, progress * 2.4 * cell);
      ctx.restore();
    }
  }

  /* ---------------- 异变（霓虹）模式绘制 ---------------- */
  function wingPath(ctx, s, side, flap, open) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const x1 = side * s * (0.82 * open);
    const y1 = -s * (0.34 + flap * 0.25);
    const x2 = side * s * (1.02 * open);
    const y2 = s * (0.16 - flap * 0.18);
    const x3 = side * s * 0.46 * open;
    const y3 = s * 0.38;
    ctx.quadraticCurveTo(side * s * 0.46 * open, -s * (0.5 + flap * 0.3), x1, y1);
    ctx.quadraticCurveTo(side * s * 1.06 * open, y1 + s * 0.08, x2, y2);
    ctx.quadraticCurveTo(side * s * 0.78 * open, y2 + s * 0.18, x3, y3);
    ctx.closePath();
  }

  function drawMutantEnemy(enemy, ox, oy, cell, cellX, cellY, now, alpha) {
    const type = enemy.type;
    const color = MUTANT_COLORS[type] || MUTANT_COLORS.blue;
    const cx = ox + (cellX + 0.5) * cell;
    const cy = oy + (cellY + 0.5) * cell;
    const s = cell * (type === 'flagship' ? 1.3 : 0.84);
    const flying = enemy.phase !== 'formation';
    const flap = Math.sin(now * 0.018 + enemy.id * 0.9);
    const open = 0.82 + 0.12 * flap;

    ctx.save();
    ctx.globalAlpha = Math.max(0.15, alpha);

    // 俯冲拖尾
    if (flying) {
      const dir = enemy.stage === 'ascend' || enemy.stage === 'swarmUp' ? 1 : -1;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i <= 5; i += 1) {
        const ty = cy - dir * i * s * 0.24;
        const grad = ctx.createRadialGradient(cx, ty, 0, cx, ty, s * (0.34 - i * 0.04));
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.globalAlpha = Math.max(0.05, (0.42 - i * 0.075) * alpha);
        ctx.beginPath();
        ctx.arc(cx, ty, s * (0.34 - i * 0.04), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 护航轮廓环
    if (enemy.convoyLeader || (type === 'flagship' && enemy.phase === 'dive')) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha * 0.45;
      ctx.lineWidth = Math.max(1, cell * 0.05);
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 机身坐标系平移到敌机中心
    ctx.save();
    ctx.translate(cx, cy);
    // 扇翅
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = cell * 0.42;
    ctx.fillStyle = color;
    for (const side of [-1, 1]) {
      wingPath(ctx, s, side, flap, open);
      const wg = ctx.createLinearGradient(0, -s * 0.3, side * s * 1.3, s * 0.3);
      wg.addColorStop(0, 'rgba(255,255,255,0.62)');
      wg.addColorStop(0.5, color);
      wg.addColorStop(1, 'rgba(0,0,0,0.06)');
      ctx.globalAlpha = alpha * 0.45;
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = lerpColor(color, '#ffffff', 0.35);
      ctx.lineWidth = Math.max(1, cell * 0.045);
      ctx.stroke();
    }
    ctx.restore();

    // 机身（渐变水滴）
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = cell * 0.6;
    const body = ctx.createLinearGradient(0, -s * 0.55, 0, s * 0.55);
    body.addColorStop(0, lerpColor(color, '#ffffff', 0.55));
    body.addColorStop(0.45, color);
    body.addColorStop(1, lerpColor(color, '#050A14', 0.55));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.58);
    ctx.quadraticCurveTo(s * 0.34, -s * 0.16, s * 0.24, s * 0.26);
    ctx.quadraticCurveTo(s * 0.12, s * 0.56, 0, s * 0.6);
    ctx.quadraticCurveTo(-s * 0.12, s * 0.56, -s * 0.24, s * 0.26);
    ctx.quadraticCurveTo(-s * 0.34, -s * 0.16, 0, -s * 0.58);
    ctx.closePath();
    ctx.fill();
    // 机身中线高光
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = Math.max(1, cell * 0.035);
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.46);
    ctx.lineTo(0, s * 0.42);
    ctx.stroke();
    // 核心辉光眼
    const eyeColor = type === 'flagship' ? '#FFF7C2' : '#FFFFFF';
    ctx.fillStyle = eyeColor;
    ctx.shadowColor = eyeColor;
    ctx.shadowBlur = cell * 0.5;
    ctx.beginPath();
    ctx.arc(0, -s * 0.04, s * (type === 'flagship' ? 0.13 : 0.105), 0, Math.PI * 2);
    ctx.fill();
    // 触角
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha * 0.9;
    ctx.lineWidth = Math.max(1, cell * 0.04);
    ctx.beginPath();
    ctx.moveTo(-s * 0.14, -s * 0.42);
    ctx.quadraticCurveTo(-s * 0.36, -s * 0.74, -s * 0.46, -s * 0.58);
    ctx.moveTo(s * 0.14, -s * 0.42);
    ctx.quadraticCurveTo(s * 0.36, -s * 0.74, s * 0.46, -s * 0.58);
    ctx.stroke();
    // 旗舰金冠
    if (type === 'flagship') {
      ctx.fillStyle = '#FFD23F';
      ctx.strokeStyle = '#FFF7C2';
      ctx.lineWidth = Math.max(1, cell * 0.035);
      ctx.beginPath();
      ctx.moveTo(-s * 0.34, -s * 0.44);
      ctx.lineTo(-s * 0.3, -s * 0.82);
      ctx.lineTo(-s * 0.12, -s * 0.62);
      ctx.lineTo(0, -s * 0.94);
      ctx.lineTo(s * 0.12, -s * 0.62);
      ctx.lineTo(s * 0.3, -s * 0.82);
      ctx.lineTo(s * 0.34, -s * 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    ctx.restore();
  }

  function drawMutantBullet(bullet, ox, oy, cell, now) {
    ctx.save();
    const color = bullet.owner === 'player' ? '#5FFBF1' : (MUTANT_COLORS[bullet.from] || '#FF5C7A');
    ctx.shadowColor = color;
    ctx.shadowBlur = cell * 0.55;
    if (bullet.owner === 'player') {
      const x = ox + (bullet.x + bullet.w / 2) * cell;
      const y = oy + bullet.y * cell;
      const h = bullet.h * cell + cell * 0.28;
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.45, '#7DF9FF');
      grad.addColorStop(1, 'rgba(0, 245, 212, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - Math.max(1.4, cell * 0.085), y - cell * 0.22, Math.max(2.8, cell * 0.17), h);
    } else {
      const cx = ox + (bullet.x + bullet.w / 2) * cell;
      const cy = oy + (bullet.y + bullet.h / 2) * cell;
      const r = Math.max(2, cell * 0.13);
      const tail = ctx.createLinearGradient(0, cy - cell * 0.9, 0, cy);
      tail.addColorStop(0, 'rgba(0,0,0,0)');
      tail.addColorStop(1, color);
      ctx.fillStyle = tail;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(cx - r * 0.5, cy - cell * 0.9, r, cell * 0.9);
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.3);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.4, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMutantPlayer(ox, oy, cell, now) {
    const p = game.player;
    const cx = ox + (p.x + core.PLAYER_W / 2) * cell;
    const cy = oy + (p.y + core.PLAYER_H / 2) * cell;
    const s = cell * 0.92;
    const blink = p.invulnMs > 0 ? (Math.floor(now / 95) % 2 === 0 ? 0.38 : 1) : 1;
    ctx.save();
    ctx.globalAlpha = blink;

    // 无敌护盾环
    if (p.invulnMs > 0) {
      ctx.save();
      ctx.strokeStyle = '#7DF9FF';
      ctx.shadowColor = '#00F5D4';
      ctx.shadowBlur = cell * 0.35;
      ctx.lineWidth = Math.max(1.2, cell * 0.06);
      ctx.globalAlpha = 0.5 + 0.35 * Math.sin(now * 0.02);
      ctx.beginPath();
      ctx.ellipse(cx, cy + cell * 0.15, cell * 1.75, cell * 1.1, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 尾焰
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flick = 0.7 + 0.3 * Math.sin(now * 0.03);
    const flame = ctx.createLinearGradient(0, cy + s * 0.35, 0, cy + s * (0.85 + flick * 0.3));
    flame.addColorStop(0, 'rgba(255,255,255,0.9)');
    flame.addColorStop(0.35, 'rgba(0,245,212,0.8)');
    flame.addColorStop(1, 'rgba(79,195,255,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.24, cy + s * 0.32);
    ctx.lineTo(cx + s * 0.24, cy + s * 0.32);
    ctx.lineTo(cx, cy + s * (0.9 + flick * 0.35));
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 机身
    ctx.save();
    ctx.shadowColor = '#00F5D4';
    ctx.shadowBlur = cell * 0.6;
    const hull = ctx.createLinearGradient(0, cy - s * 0.55, 0, cy + s * 0.45);
    hull.addColorStop(0, '#FFFFFF');
    hull.addColorStop(0.45, '#7DF9FF');
    hull.addColorStop(1, '#1C7E9E');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.62);
    ctx.lineTo(cx + s * 0.26, cy - s * 0.05);
    ctx.lineTo(cx + s * 0.92, cy + s * 0.34);
    ctx.lineTo(cx + s * 0.34, cy + s * 0.26);
    ctx.lineTo(cx + s * 0.2, cy + s * 0.44);
    ctx.lineTo(cx - s * 0.2, cy + s * 0.44);
    ctx.lineTo(cx - s * 0.34, cy + s * 0.26);
    ctx.lineTo(cx - s * 0.92, cy + s * 0.34);
    ctx.lineTo(cx - s * 0.26, cy - s * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.82)';
    ctx.lineWidth = Math.max(1, cell * 0.045);
    ctx.stroke();
    ctx.restore();

    // 核心
    ctx.save();
    ctx.shadowColor = '#FF5C7A';
    ctx.shadowBlur = cell * 0.5;
    ctx.fillStyle = '#FFF5F8';
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.02, s * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FF5C7A';
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.02, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 炮口
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = '#00F5D4';
    ctx.shadowBlur = cell * 0.4;
    ctx.fillRect(cx - Math.max(1, cell * 0.05), cy - s * 0.72, Math.max(2, cell * 0.1), s * 0.22);
    ctx.restore();
  }

  function drawMutantFx(fx, ox, oy, cell, now) {
    const progress = Math.max(0, Math.min(1, 1 - fx.ms / fx.dur));
    const cx = ox + (fx.x + 0.5) * cell;
    const cy = oy + (fx.y + 0.5) * cell;
    const type = fx.enemyType || 'blue';
    const color = fx.kind === 'bigBoom' ? '#FFD23F' : fx.kind === 'hit' ? '#FF5C7A' : (MUTANT_COLORS[type] || '#FFD23F');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (fx.kind === 'boom' || fx.kind === 'bigBoom') {
      const big = fx.kind === 'bigBoom';
      const count = big ? 20 : 11;
      const seeds = Math.abs(Math.sin((fx.x * 12.9898 + fx.y * 78.233) * 43758.5453));
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2 + seeds * Math.PI * 2;
        const spd = (big ? 2.1 : 1.35) * (0.45 + ((i * 37) % 100) / 130);
        const r = progress * cell * spd;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r * 0.9;
        const size = Math.max(1, cell * (big ? 0.13 : 0.1) * (1 - progress * 0.7));
        ctx.globalAlpha = Math.max(0, 1 - progress * 1.05);
        ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : color;
        ctx.shadowColor = color;
        ctx.shadowBlur = cell * 0.35;
        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = Math.max(0, 1 - progress);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, cell * 0.06);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * (big ? 0.35 + progress * 1.9 : 0.2 + progress * 1.1), 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'hit') {
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = '#FF5C7A';
      ctx.lineWidth = Math.max(1.2, cell * 0.07);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * (0.3 + progress * 1.6), 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'extra') {
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = '#FFD23F';
      ctx.shadowColor = '#FFD23F';
      ctx.shadowBlur = cell * 0.4;
      ctx.lineWidth = Math.max(1.2, cell * 0.06);
      ctx.strokeRect(cx - cell * (0.4 + progress * 1.2), cy - cell * (0.3 + progress * 0.8), cell * (0.8 + progress * 2.4), cell * (0.6 + progress * 1.6));
    }
    ctx.restore();
    void now;
  }

  /* ---------------- 画布提示 ---------------- */
  function drawWaveClearBanner(v, classic) {
    const { pfX, pfY, pfW, pfH, cell } = v;
    ctx.save();
    ctx.fillStyle = classic ? 'rgba(183, 194, 166, 0.88)' : 'rgba(5, 10, 20, 0.78)';
    ctx.fillRect(pfX, pfY + pfH * 0.4, pfW, cell * 2.6);
    ctx.fillStyle = classic ? '#1A241B' : '#7DF9FF';
    ctx.font = `900 ${Math.max(9, Math.round(cell * 0.9))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!classic) {
      ctx.shadowColor = '#00F5D4';
      ctx.shadowBlur = cell * 0.5;
    }
    ctx.fillText(`WAVE ${game.wave} CLEAR`, pfX + pfW / 2, pfY + pfH * 0.4 + cell * 1.3);
    ctx.restore();
  }

  function drawFreezeTint(v, now) {
    const { pfX, pfY, pfW, pfH, cell } = v;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.45)';
    ctx.lineWidth = Math.max(1, cell * 0.08);
    ctx.globalAlpha = 0.4 + 0.3 * Math.sin(now * 0.02);
    ctx.strokeRect(pfX + 2, pfY + 2, pfW - 4, pfH - 4);
    ctx.restore();
  }

  function drawSwarmBorder(v, now) {
    const { pfX, pfY, pfW, pfH, cell } = v;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255, 92, 122, 0.72)';
    ctx.shadowColor = '#FF5C7A';
    ctx.shadowBlur = cell * 0.6;
    ctx.lineWidth = Math.max(1.4, cell * 0.1);
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(now * 0.016);
    ctx.strokeRect(pfX + 3, pfY + 3, pfW - 6, pfH - 6);
    ctx.restore();
  }

  /* ---------------- 清理 ---------------- */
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
    if (window.__galaxianDebug === debug) {
      try {
        delete window.__galaxianDebug;
      } catch (error) {
        window.__galaxianDebug = undefined;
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
