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
  shield: '护盾，6 秒无敌',
  speed: '加速，8 秒移动更快',
  rapid: '速射，8 秒开火更快',
  freeze: '冰冻，敌军暂停行动',
  bomb: '炸弹，清除场上敌军',
  oneup: '加命，生命加 1'
});
const PICKUP_BADGES = Object.freeze({ shield: '盾', speed: '速', rapid: '弹', freeze: '冻' });
const PICKUP_COLORS = Object.freeze({
  shield: '#00F5D4',
  speed: '#FFCC33',
  rapid: '#FF9F1C',
  freeze: '#7AD9FF',
  bomb: '#FF3366',
  oneup: '#FF5B8A'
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
                <div class="mt-play">
                  <div class="mt-field" id="mod-tank-field" data-mt-field>
                    <div class="mt-canvas-wrap" id="mod-tank-canvas-wrap">
                      <canvas
                        class="mt-canvas"
                        id="mod-tank-canvas"
                        width="352"
                        height="768"
                        tabindex="0"
                        role="img"
                        aria-label="坦克大战点阵战场：左侧 11×24 空战场。使用方向键、WASD、实体方向键或拖动战场移动，FIRE 或空格开火。"
                      >你的浏览器不支持 Canvas。</canvas>
                    </div>
                  </div>
                </div>
                <aside class="mt-panel" aria-label="得分与敌情面板">
                  <div class="mt-panel-row mt-panel-row--score">
                    <span class="mt-panel-label">SCORE</span>
                    <strong class="mt-panel-digits" id="mod-tank-score">000000</strong>
                  </div>
                  <div class="mt-panel-row mt-panel-row--hi">
                    <span class="mt-panel-label">HI</span>
                    <strong class="mt-panel-value mt-panel-value--hi" id="mod-tank-best">000000</strong>
                  </div>
                  <div class="mt-panel-row mt-panel-row--wave">
                    <span class="mt-panel-label">WAVE</span>
                    <span class="mt-panel-wave"><b id="mod-tank-wave">1</b><i>/5</i></span>
                  </div>
                  <div class="mt-panel-row mt-panel-row--round">
                    <span class="mt-panel-label">ROUND</span>
                    <b class="mt-panel-value" id="mod-tank-round">1</b>
                  </div>
                  <div class="mt-panel-block mt-panel-enemy" id="mod-tank-enemy-panel">
                    <div class="mt-panel-head"><span class="mt-panel-label">ENEMY</span><b class="mt-panel-count" id="mod-tank-remaining">8</b></div>
                    <div class="mt-enemy-grid" id="mod-tank-enemy-grid" role="img" aria-label="本波尚未刷新的敌人坦克 8 辆"></div>
                  </div>
                  <div class="mt-panel-block mt-panel-boss" id="mod-tank-boss-panel" hidden>
                    <div class="mt-panel-head"><span class="mt-panel-label">BOSS</span><b class="mt-panel-count" id="mod-tank-boss-hp">24</b></div>
                    <div class="mt-boss-bar" id="mod-tank-boss-bar" role="img" aria-label="BOSS 血量"></div>
                  </div>
                  <div class="mt-panel-row mt-panel-row--lives">
                    <span class="mt-panel-label">LIFE</span>
                    <strong class="mt-panel-hearts" id="mod-tank-lives" aria-label="剩余生命 3">♥♥♥</strong>
                  </div>
                  <div class="mt-panel-powerups" id="mod-tank-powerups" aria-label="生效中的道具"></div>
                </aside>
                <div class="mt-status" data-mt-status>
                  <span class="mt-badge" data-mt-mode-badge>经典</span>
                  <span class="mt-mode-status" id="mod-tank-mode-status">经典 · 5 波 + BOSS 循环</span>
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

/* ---------------- 经典模式 8×8 点阵精灵 ---------------- */
const BITMAPS = Object.freeze({
  tankA: ['...XX...', '...XX...', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', 'X.X..X.X', 'XXXXXXXX', 'XX.XX.XX'],
  tankB: ['...XX...', '..XXXX..', '..XXXX..', '.XXXXXX.', '.XX..XX.', '.XXXXXX.', '..XXXX..', '...XX...'],
  tankC: ['.XXXXXX.', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', '.XXXXXX.'],
  tankD: ['X.X..X.X', 'XXXXXXXX', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', 'XXXXXXXX', 'X.X..X.X'],
  boss: ['.XX..XX.', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', '.XX..XX.'],
  pickupShield: ['.XX.', 'XXXX', 'XXXX', '.XX.'],
  pickupSpeed: ['..XX', '.XX.', 'XX..', '.XX.'],
  pickupRapid: ['X..X', 'XXXX', 'XXXX', 'X..X'],
  pickupFreeze: ['X.X.', 'XXX.', 'XXX.', 'X.X.'],
  pickupBomb: ['..X.', '.XX.', 'XXXX', 'XXXX'],
  pickupOneup: ['XX.XX.', 'XXXXXX', 'XXXXXX', 'XXXXXX', '.XXXX.', '..XX..']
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
  player: rotateSet(BITMAPS.tankA),
  A: rotateSet(BITMAPS.tankB),
  B: rotateSet(BITMAPS.tankC),
  C: rotateSet(BITMAPS.tankD),
  BOSS: rotateSet(BITMAPS.boss)
});

const PICKUP_SPRITES = Object.freeze({
  shield: BITMAPS.pickupShield,
  speed: BITMAPS.pickupSpeed,
  rapid: BITMAPS.pickupRapid,
  freeze: BITMAPS.pickupFreeze,
  bomb: BITMAPS.pickupBomb,
  oneup: BITMAPS.pickupOneup
});

const FX_DOTS = Object.freeze([
  [0, -1], [0.7, -0.7], [1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7],
  [0.45, -0.35], [-0.45, 0.35], [0.35, 0.45], [-0.35, -0.45]
]);

const FX_BIG_DOTS = Object.freeze([
  ...FX_DOTS,
  [0.35, -0.95], [0.95, -0.35], [0.95, 0.35], [0.35, 0.95],
  [-0.35, 0.95], [-0.95, 0.35], [-0.95, -0.35], [-0.35, -0.95],
  [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55], [-0.55, -0.55]
]);

const PALETTE = Object.freeze({
  classic: Object.freeze({
    bg: '#B7C2A6',
    ink: '#1A241B',
    dot: 'rgba(26, 36, 27, 0.13)',
    frame: '#1A241B',
    player: '#1A241B',
    playerCore: '#B7C2A6',
    enemy: '#1A241B',
    boss: '#1A241B',
    bulletPlayer: '#1A241B',
    bulletEnemy: '#1A241B',
    pickup: '#1A241B',
    fx: '#1A241B',
    shield: '#1A241B',
    freeze: '#1A241B',
    bannerBg: 'rgba(183, 194, 166, 0.92)',
    bannerInk: '#1A241B',
    bannerGlow: 'transparent'
  }),
  mutant: Object.freeze({
    bg: '#050A14',
    ink: '#E6FFFB',
    dot: 'rgba(230, 255, 251, 0.12)',
    frame: '#00F5D4',
    player: '#00F5D4',
    enemy: '#B967FF',
    boss: '#FF9F1C',
    bulletPlayer: '#9BFFF0',
    bulletEnemy: '#FF3366',
    pickup: '#FFCC33',
    fx: '#FFCC33',
    shield: '#00F5D4',
    freeze: '#7AD9FF',
    bannerBg: 'rgba(5, 10, 20, 0.84)',
    bannerInk: '#FFCC33',
    bannerGlow: 'rgba(255, 204, 51, 0.65)'
  })
});

const TAU = Math.PI * 2;
const ANGLE_BY_DIR = Object.freeze({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 });

function mutantTankPalette(tank) {
  if (tank.isBoss) {
    if (tank.enraged) {
      return { hi: '#FFB3C2', main: '#FF3366', low: '#8E1038', edge: '#5A0A24', track: '#2A0A14', turret: '#FF6B8B', barrel: '#FFD1DC', accent: '#FFCC33', coreRing: 'rgba(255, 204, 51, 0.78)', glow: '#FF3366' };
    }
    return { hi: '#FFE0A8', main: '#FF9F1C', low: '#8A4E00', edge: '#5C3300', track: '#2A1A08', turret: '#FFC15A', barrel: '#FFE7C2', accent: '#FF3366', coreRing: 'rgba(255, 51, 102, 0.78)', glow: '#FF9F1C' };
  }
  if (tank.owner === 'player') {
    return { hi: '#B7FFF4', main: '#00F5D4', low: '#057E78', edge: '#035954', track: '#062A2E', turret: '#3FF5DD', barrel: '#DFFFFA', accent: '#FFF27A', coreRing: 'rgba(255, 242, 122, 0.82)', glow: '#00F5D4' };
  }
  if (tank.type === 'B') {
    return { hi: '#FFB3C6', main: '#FF3366', low: '#8E1038', edge: '#5A0A24', track: '#2A0A14', turret: '#FF6B8B', barrel: '#FFD1DC', accent: '#FFCC33', coreRing: 'rgba(255, 204, 51, 0.8)', glow: '#FF3366' };
  }
  if (tank.type === 'C') {
    return { hi: '#FFE0A8', main: '#FF9F1C', low: '#8A4E00', edge: '#5C3300', track: '#2A1A08', turret: '#FFC15A', barrel: '#FFE7C2', accent: '#FF3366', coreRing: 'rgba(255, 51, 102, 0.8)', glow: '#FF9F1C' };
  }
  return { hi: '#E6C8FF', main: '#B967FF', low: '#4E1F8C', edge: '#34105F', track: '#1E0B36', turret: '#D29BFF', barrel: '#FFE6FF', accent: '#00F5D4', coreRing: 'rgba(0, 245, 212, 0.85)', glow: '#B967FF' };
}

function fxColor(key) {
  if (key === 'player') return '#9BFFF0';
  if (key === 'BOSS') return '#FF9F1C';
  if (key === 'B') return '#FF3366';
  if (key === 'C') return '#FF9F1C';
  if (key === 'A') return '#B967FF';
  return '#FFCC33';
}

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
    wave: $('#mod-tank-wave'),
    round: $('#mod-tank-round'),
    remaining: $('#mod-tank-remaining'),
    enemyPanel: $('#mod-tank-enemy-panel'),
    enemyGrid: $('#mod-tank-enemy-grid'),
    bossPanel: $('#mod-tank-boss-panel'),
    bossBar: $('#mod-tank-boss-bar'),
    bossHp: $('#mod-tank-boss-hp'),
    lives: $('#mod-tank-lives'),
    powerups: $('#mod-tank-powerups'),
    modeStatus: $('#mod-tank-mode-status'),
    modeBadge: $('[data-mt-mode-badge]'),
    powerButton: $('#mod-tank-power'),
    pauseButton: $('#mod-tank-pause-button'),
    soundButton: $('#mod-tank-sound'),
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

  let animationId = 0;
  let previousFrame = 0;
  let viewW = 0;
  let viewH = 0;
  let pxUnit = 0;
  let resizeObserver = null;
  let fitFrame = 0;
  let announcementTimer = 0;

  const held = { button: null, key: null, drag: null };
  const fireHeld = { button: false, key: false, drag: false };
  let canvasPointer = null;

  const panelCache = {
    score: '', best: '', wave: '', round: '', remaining: -1,
    lives: '', powerups: '', bossKey: '', bossVisible: null, bossCells: 0
  };
  const statusCache = { text: '' };

  bindEvents();
  updateModeUI();
  updateUI();
  renderPanel(true);
  renderStatus(true);
  observeField();
  resizeCanvas();
  draw(performance.now());

  /* ---------------- 调试钩子 ---------------- */
  const debug = {
    getState() {
      const boss = core.getBoss(game);
      const roundSpec = core.getRoundSpec(game);
      return {
        ui: uiState,
        mode,
        overlayView,
        confirmKind,
        pendingMode,
        viewSize: viewW,
        viewHeight: viewH,
        soundOn,
        best: { ...bestByMode },
        game: {
          mode: game.mode,
          status: game.status,
          overReason: game.overReason,
          phase: game.phase,
          phaseMs: game.phaseMs,
          round: game.round,
          wave: game.wave,
          waveTotal: game.waveTotal,
          spawnedThisWave: game.spawnedThisWave,
          killsThisWave: game.killsThisWave,
          dropsThisWave: game.dropsThisWave,
          score: game.score,
          lives: game.lives,
          destroyed: game.destroyed,
          bossKills: game.bossKills,
          effects: { ...game.effects },
          banner: { ...game.banner },
          bossHp: boss ? boss.hp : null,
          bossMaxHp: boss ? boss.maxHp : (game.phase === 'bossWarn' ? roundSpec.bossHp : null),
          bossEnraged: Boolean(boss && boss.enraged),
          enemies: game.enemies.map((enemy) => ({ ...enemy })),
          bullets: game.bullets.map((bullet) => ({ ...bullet })),
          pickups: game.pickups.map((pickup) => ({ ...pickup })),
          player: { ...game.player },
          remaining: core.remainingToSpawn(game),
          remainingToSpawn: core.remainingToSpawn(game)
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
        audio.play('key');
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
            audio.play('key');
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
    const modeButton = event.target.closest('.mod-tank-mode-button');
    if (modeButton && elements.overlay.contains(modeButton)) {
      audio.play('key');
      requestModeSwitch(modeButton.dataset.mode);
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
    if (confirmKind === 'reset' || confirmKind === 'power') return 'confirm';
    if (confirmKind === 'mode') return 'mode-confirm';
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
    elements.lcd.dataset.mtView = overlayView;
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
    cancelAnimationFrame(animationId);
    animationId = 0;
    game = core.createGame({ mode, rng: Math.random });
    core.drainEvents(game);
    resetHeld();
    uiState = 'running';
    updateUI();
    renderPanel(true);
    renderStatus(true);
    scheduleResize();
    draw(performance.now());
    announce('游戏开始。5 波敌军后迎战 BOSS，击败 BOSS 进入下一轮。');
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
    confirmKind = null;
    pendingMode = null;
    resumeAfterConfirm = false;
    lastResult = null;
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
    renderPanel(true);
    renderStatus(true);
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
    if (game.status === 'over' && uiState === 'running') endRound();
    renderPanel();
    renderStatus();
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
        case 'waveStart':
          audio.play('wave');
          break;
        case 'waveClear':
          audio.play('stageClear');
          announce(`第 ${event.wave} 波清空。`);
          break;
        case 'bossWarning':
          audio.play('warning');
          announce(`警告，BOSS 即将出现，血量 ${event.hp} 发。`);
          break;
        case 'bossSpawn':
          audio.play('warning');
          announce(`BOSS 出现，血量 ${event.hp} 发。`);
          break;
        case 'bossHit':
          audio.play('armor');
          break;
        case 'bossEnrage':
          audio.play('enrage');
          announce('BOSS 进入狂暴，弹幕加强。');
          break;
        case 'bossKilled':
          audio.play('bossKill');
          scorePop();
          announce(`BOSS 被击毁，获得 ${event.score} 分，本轮通关奖励 ${event.bonus} 分。`);
          break;
        case 'roundClear':
          announce(`第 ${event.round} 轮通过，即将开始下一轮。`);
          break;
        case 'roundStart':
          announce(`第 ${event.round} 轮开始，难度提升。`);
          break;
        case 'enemyKilled':
          audio.play('enemyKill');
          scorePop();
          break;
        case 'pickupDrop':
          break;
        case 'pickup': {
          audio.play('pickup');
          announce(`拾取道具：${PICKUP_LABELS[event.kind] || event.kind}。`);
          break;
        }
        case 'playerHit':
          audio.play('playerHit');
          announce(event.lives > 0 ? `坦克被击毁，剩余 ${event.lives} 条命。` : '生命耗尽。');
          break;
        case 'playerRespawn':
          announce('坦克重新出动，1.5 秒无敌。');
          break;
        case 'shieldBlock':
          audio.play('shield');
          break;
        default:
          break;
      }
    }
  }

  function endRound() {
    if (uiState !== 'running') return;
    cancelAnimationFrame(animationId);
    animationId = 0;
    resetHeld();
    const isNewRecord = game.score > bestByMode[mode];
    if (isNewRecord) {
      bestByMode[mode] = game.score;
      writeNumber(mode === 'mutant' ? MUTANT_BEST_KEY : BEST_KEY, bestByMode[mode]);
    }
    bestScore = bestByMode[mode];
    lastResult = {
      reason: game.overReason || 'lives',
      isNewRecord,
      round: game.round,
      wave: game.wave,
      destroyed: game.destroyed
    };
    uiState = 'over';
    audio.play('over');
    updateUI();
    renderPanel(true);
    renderStatus(true);
    draw(performance.now());
    announce(`游戏结束。最终得分 ${game.score} 分，到达第 ${game.round} 轮第 ${game.wave} 波。`);
  }

  /* ---------------- 右侧面板（分数 / 波次 / 待刷敌军 / BOSS 血格 / 道具） ---------------- */
  function formatScore(value) {
    return String(Math.max(0, Math.min(999999, Math.floor(value)))).padStart(6, '0');
  }

  function scorePop() {
    if (prefersReducedMotion) return;
    elements.score.classList.remove('mt-score-pop');
    void elements.score.offsetWidth;
    elements.score.classList.add('mt-score-pop');
  }

  function renderPanel(force = false) {
    if (!elements.score) return;
    const scoreText = formatScore(game.score);
    const bestText = formatScore(Math.max(bestScore, game.score));
    const waveText = String(game.wave);
    const roundText = String(game.round);
    if (force || panelCache.score !== scoreText) {
      elements.score.textContent = scoreText;
      panelCache.score = scoreText;
    }
    if (force || panelCache.best !== bestText) {
      elements.best.textContent = bestText;
      panelCache.best = bestText;
    }
    if (force || panelCache.wave !== waveText) {
      elements.wave.textContent = waveText;
      panelCache.wave = waveText;
    }
    if (force || panelCache.round !== roundText) {
      elements.round.textContent = roundText;
      panelCache.round = roundText;
    }

    const boss = core.getBoss(game);
    const roundSpec = core.getRoundSpec(game);
    const showBoss = game.phase === 'bossWarn' || game.phase === 'boss';
    if (force || panelCache.bossVisible !== showBoss) {
      elements.bossPanel.hidden = !showBoss;
      elements.enemyPanel.hidden = showBoss;
      panelCache.bossVisible = showBoss;
      panelCache.remaining = -1;
      panelCache.bossKey = '';
    }

    if (showBoss) {
      const bossMax = boss ? boss.maxHp : roundSpec.bossHp;
      const bossHp = boss ? boss.hp : bossMax;
      if (panelCache.bossCells !== 24) {
        elements.bossBar.innerHTML = Array.from({ length: 24 }, () => '<i></i>').join('');
        panelCache.bossCells = 24;
      }
      const key = `${bossHp}/${bossMax}/${boss && boss.enraged ? 'E' : 'N'}`;
      if (force || panelCache.bossKey !== key) {
        const lit = bossHp > 0 ? Math.max(1, Math.ceil((bossHp / bossMax) * 24)) : 0;
        const cells = elements.bossBar.children;
        for (let i = 0; i < cells.length; i += 1) cells[i].classList.toggle('is-on', i < lit);
        elements.bossBar.dataset.enraged = boss && boss.enraged ? '1' : '0';
        elements.bossHp.textContent = String(bossHp);
        elements.bossBar.setAttribute('aria-label', `BOSS 血量 ${bossHp}/${bossMax} 格`);
        elements.bossPanel.dataset.enraged = boss && boss.enraged ? '1' : '0';
        panelCache.bossKey = key;
      }
    } else {
      const remaining = core.remainingToSpawn(game);
      if (force || panelCache.remaining !== remaining) {
        elements.remaining.textContent = String(remaining).padStart(2, '0');
        let html = '';
        for (let i = 0; i < remaining; i += 1) html += '<span class="mt-enemy-pip"></span>';
        elements.enemyGrid.innerHTML = html;
        elements.enemyGrid.setAttribute('aria-label', `本波尚未刷新的敌人坦克 ${remaining} 辆`);
        elements.enemyPanel.dataset.empty = remaining === 0 ? '1' : '0';
        panelCache.remaining = remaining;
      }
    }

    const livesText = '♥'.repeat(Math.max(0, Math.min(core.MAX_LIVES, game.lives)));
    if (force || panelCache.lives !== livesText) {
      elements.lives.textContent = livesText || '—';
      elements.lives.setAttribute('aria-label', `剩余生命 ${game.lives}`);
      panelCache.lives = livesText;
    }

    const p = game.player;
    const badges = [];
    if (p.shieldMs > 0) badges.push(`<span class="mt-pu mt-pu--shield" title="护盾"><b>盾</b><i>${Math.ceil(p.shieldMs / 1000)}</i></span>`);
    if (p.speedMs > 0) badges.push(`<span class="mt-pu mt-pu--speed" title="加速"><b>速</b><i>${Math.ceil(p.speedMs / 1000)}</i></span>`);
    if (p.rapidMs > 0) badges.push(`<span class="mt-pu mt-pu--rapid" title="速射"><b>弹</b><i>${Math.ceil(p.rapidMs / 1000)}</i></span>`);
    if (game.effects.freezeMs > 0) badges.push(`<span class="mt-pu mt-pu--freeze" title="冰冻"><b>冻</b><i>${Math.ceil(game.effects.freezeMs / 1000)}</i></span>`);
    const powerHtml = badges.join('');
    if (force || panelCache.powerups !== powerHtml) {
      elements.powerups.innerHTML = powerHtml;
      panelCache.powerups = powerHtml;
    }
  }

  function renderStatus(force = false) {
    let text;
    if (uiState === 'idle') {
      text = isMutant() ? '异变 · 敌速×1.25 · 狂暴 BOSS' : '经典 · 5 波 + BOSS 循环';
    } else if (uiState === 'over') {
      text = '本局结束 · 最高分已记录';
    } else if (game.phase === 'bossWarn') {
      text = 'WARNING · BOSS 即将来袭';
    } else if (game.phase === 'boss') {
      const boss = core.getBoss(game);
      const hp = boss ? `${boss.hp}/${boss.maxHp}` : '';
      text = `BOSS ${hp}${boss && boss.enraged ? ' · 狂暴' : ''}`;
    } else if (game.phase === 'roundEnd') {
      text = `第 ${game.round} 轮通过 · 下一轮即将开始`;
    } else if (game.phase === 'break') {
      text = `WAVE ${game.wave} 清空 · 下一波即将开始`;
    } else {
      text = `WAVE ${game.wave}/5 · 待刷 ${core.remainingToSpawn(game)} 辆 · 第 ${game.round} 轮`;
    }
    if (force || statusCache.text !== text) {
      elements.modeStatus.textContent = text;
      statusCache.text = text;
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
    } else {
      elements.overlay.innerHTML = renderOverOverlay();
    }
  }

  function renderModeButtons() {
    return `
      <div class="mt-mode-switch" role="group" aria-label="游戏模式">
        <button class="mt-mode-button mod-tank-mode-button" type="button" data-mode="classic" aria-pressed="${mode === 'classic'}">
          <span class="mt-mode-button-name">经典</span>
          <span class="mt-mode-button-sub">经典战场</span>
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
      ? '<p class="mt-rules">5 波敌军后迎战 BOSS，击败进入下一轮；战场随机掉落道具，3 条命。</p>'
      : '<p class="mt-rules">同规则高压版：敌速 ×1.25、道具更多、BOSS 半血狂暴；战场掉落道具，3 条命。</p>';
  }

  function renderIdleOverlay() {
    return `
      <div class="mt-overlay-inner mt-overlay-inner--idle">
        <p class="mt-overlay-kicker">TANK BATTLE // GRID 11×24</p>
        <h2 class="mt-overlay-title">坦克大战</h2>
        <p class="mt-overlay-sub">BRICK GAME · ${mode === 'mutant' ? '超频战场' : '经典战场'}</p>
        ${renderModeButtons()}
        <p class="mt-best-line">经典最高 ${formatScore(bestByMode.classic)} · 异变最高 ${formatScore(bestByMode.mutant)}</p>
        ${renderRules()}
        <button class="mt-btn mt-btn--primary" id="mod-tank-start" type="button" data-mt-action="start" data-mt-primary>开始游戏</button>
        <p class="mt-overlay-hint">↑↓←→ / WASD / 拖动 移动 · FIRE 开火</p>
      </div>
    `;
  }

  function renderPausedOverlay() {
    const waveLabel = game.phase === 'boss' || game.phase === 'bossWarn' ? 'BOSS' : `${game.wave}/5`;
    return `
      <div class="mt-overlay-inner mt-overlay-inner--paused">
        <p class="mt-overlay-kicker">PAUSED // BATTLE_PAUSED</p>
        <h2 class="mt-overlay-title">已暂停</h2>
        <p class="mt-overlay-sub">${MODE_LABELS[mode]} · 第 ${game.round} 轮 · WAVE ${waveLabel}</p>
        <dl class="mt-overlay-stats">
          <div><dt>SCORE</dt><dd>${formatScore(game.score)}</dd></div>
          <div><dt>WAVE</dt><dd>${waveLabel}</dd></div>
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
        <p class="mt-overlay-hint">${mode === 'classic' ? '经典规则 · 最高分独立' : '异变规则 · 高压狂暴 · 最高分独立'}</p>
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

  function getResultReason() {
    return '生命耗尽：3 条命已用完。';
  }

  function renderOverOverlay() {
    const result = lastResult || { reason: 'lives', isNewRecord: false, round: game.round, wave: game.wave, destroyed: game.destroyed };
    const waveLabel = `${result.wave}/5`;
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
          <div><dt>ROUND</dt><dd id="mod-tank-result-round">${result.round}</dd></div>
          <div><dt>WAVE</dt><dd id="mod-tank-result-wave">${waveLabel}</dd></div>
          <div><dt>DESTROYED</dt><dd id="mod-tank-result-destroyed">${result.destroyed}</dd></div>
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
    const rect = elements.field.getBoundingClientRect();
    // 左侧战场 11 列 × 24 行，格子保持正方，按可用区域等比缩放
    const width = Math.floor(Math.min(rect.width, (rect.height * core.COLS) / core.ROWS));
    if (width <= 0) return;
    const height = Math.floor((width * core.ROWS) / core.COLS);
    elements.canvasWrap.style.width = `${width}px`;
    elements.canvasWrap.style.height = `${height}px`;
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
  function sp(n) {
    return n * pxUnit;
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
  function roundRectPath(x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }
  function blinkOn(now, period = 200) {
    if (prefersReducedMotion) return true;
    return Math.floor(now / period) % 2 === 0;
  }
  function cellPxSize() {
    return viewW / core.COLS;
  }
  function fxCenter(fx) {
    const cell = cellPxSize();
    if (fx.kind === 'spark') return { cx: (fx.x + 0.5) * cell, cy: (fx.y + 0.5) * cell };
    return { cx: (fx.x + 1) * cell, cy: (fx.y + 1) * cell };
  }

  /* ---------------- 主绘制 ---------------- */
  function draw(now) {
    if (!viewW || !ctx) return;
    pxUnit = viewW / (core.COLS * core.SUBCELL);
    const pal = PALETTE[mode];
    const ms = now || 0;
    const cell = cellPxSize();

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, viewW, viewH);

    // 点阵底纹
    ctx.fillStyle = pal.dot;
    const dot = Math.max(1, pxUnit * 0.85);
    for (let cy = 0; cy < core.ROWS; cy += 1) {
      for (let cx = 0; cx < core.COLS; cx += 1) {
        ctx.fillRect(sp(cx * core.SUBCELL), sp(cy * core.SUBCELL), dot, dot);
      }
    }

    // 细边框（1 子像素厚）
    const frame = 1;
    fillSub(0, 0, core.COLS * core.SUBCELL, frame, pal.frame);
    fillSub(0, core.ROWS * core.SUBCELL - frame, core.COLS * core.SUBCELL, core.ROWS * core.SUBCELL, pal.frame);
    fillSub(0, 0, frame, core.ROWS * core.SUBCELL, pal.frame);
    fillSub(core.COLS * core.SUBCELL - frame, 0, core.COLS * core.SUBCELL, core.ROWS * core.SUBCELL, pal.frame);

    if (mode === 'classic') drawClassicScene(ms);
    else drawMutantScene(ms, pal, cell, ms);

    drawBanner(pal, cell);
  }

  function drawBanner(pal, cell) {
    const banner = game.banner;
    if (!banner || banner.ms <= 0) return;
    const text = banner.text;
    if (!text) return;
    let size = Math.max(10, viewW * 0.16);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${size}px "Courier New", ui-monospace, monospace`;
    while (ctx.measureText(text).width > viewW * 0.9 && size > 7) {
      size -= 0.8;
      ctx.font = `900 ${size}px "Courier New", ui-monospace, monospace`;
    }
    const cy = viewH * 0.42;
    ctx.fillStyle = pal.bannerBg;
    ctx.fillRect(0, cy - size * 0.9, viewW, size * 1.8);
    ctx.fillStyle = pal.bannerInk;
    if (mode === 'mutant') {
      ctx.shadowColor = pal.bannerGlow;
      ctx.shadowBlur = size * 0.55;
    }
    ctx.fillText(text, viewW / 2, cy + size * 0.04);
    ctx.restore();
  }

  /* ---------------- 经典场景（单色点阵） ---------------- */
  function drawClassicScene(ms) {
    const pal = PALETTE.classic;

    // 道具块：四角括号 + 4×4 / 6×6 图标
    for (const pickup of game.pickups) {
      const sx = pickup.x * core.SUBCELL;
      const sy = pickup.y * core.SUBCELL;
      if (blinkOn(ms, 220)) {
        fillSub(sx, sy, sx + 2, sy + 1, pal.pickup);
        fillSub(sx, sy, sx + 1, sy + 2, pal.pickup);
        fillSub(sx + 6, sy, sx + 8, sy + 1, pal.pickup);
        fillSub(sx + 7, sy, sx + 8, sy + 2, pal.pickup);
        fillSub(sx, sy + 7, sx + 2, sy + 8, pal.pickup);
        fillSub(sx, sy + 6, sx + 1, sy + 8, pal.pickup);
        fillSub(sx + 6, sy + 7, sx + 8, sy + 8, pal.pickup);
        fillSub(sx + 7, sy + 6, sx + 8, sy + 8, pal.pickup);
      }
      const sprite = PICKUP_SPRITES[pickup.kind] || PICKUP_SPRITES.shield;
      if (pickup.kind === 'oneup') drawBitmap(sprite, sx + 1, sy + 1, pal.pickup);
      else drawBitmap(sprite, sx + 2, sy + 2, pal.pickup);
    }

    // 玩家
    const p = game.player;
    if (p && p.alive) {
      const blinking = p.invulnMs > 0 && !blinkOn(ms, 100);
      if (!blinking) {
        const sx = p.x * core.SUBCELL;
        const sy = p.y * core.SUBCELL;
        drawBitmap(TANK_SPRITES.player[p.dir], sx, sy, pal.player);
        fillSub(sx + 3, sy + 3, sx + 5, sy + 5, pal.playerCore);
        if (p.shieldMs > 0) drawClassicBrackets(sx, sy, pal.shield);
      }
    }

    // 敌军（含 BOSS）
    for (const enemy of game.enemies) {
      const sx = enemy.x * core.SUBCELL;
      const sy = enemy.y * core.SUBCELL;
      const key = enemy.isBoss ? 'BOSS' : enemy.type;
      drawBitmap(TANK_SPRITES[key][enemy.dir], sx, sy, enemy.isBoss ? pal.boss : pal.enemy);
      if (enemy.isBoss) {
        // BOSS 核心闪烁
        if (blinkOn(ms, 180)) fillSub(sx + 3, sy + 3, sx + 5, sy + 5, pal.bg);
        if (enemy.enraged && blinkOn(ms, 90)) drawClassicBrackets(sx, sy, pal.boss);
      }
      if (game.effects.freezeMs > 0 && !enemy.isBoss) {
        fillSub(sx + 1, sy, sx + 2, sy + 2, pal.freeze);
        fillSub(sx + 6, sy + 6, sx + 7, sy + 8, pal.freeze);
      }
    }

    // 子弹
    for (const bullet of game.bullets) {
      const sx = bullet.x * core.SUBCELL;
      const sy = bullet.y * core.SUBCELL;
      fillSub(sx + 1, sy + 1, sx + 3, sy + 3, bullet.owner === 'player' ? pal.bulletPlayer : pal.bulletEnemy);
    }

    // 特效
    for (const fx of game.fx) {
      const progress = Math.min(1, fx.age / fx.duration);
      const phase = prefersReducedMotion ? 1 : Math.min(2, Math.floor(progress * 3));
      if (fx.kind === 'spark') {
        const cx = fx.x * 4 + 2;
        const cy = fx.y * 4 + 2;
        fillSub(cx - 1, cy - 1, cx + 1, cy + 1, pal.fx);
        if (phase >= 1) {
          fillSub(cx - 2, cy, cx - 1, cy + 1, pal.fx);
          fillSub(cx + 1, cy, cx + 2, cy + 1, pal.fx);
          fillSub(cx, cy - 2, cx + 1, cy - 1, pal.fx);
          fillSub(cx, cy + 1, cx + 1, cy + 2, pal.fx);
        }
        continue;
      }
      if (fx.kind === 'spawn') {
        const sx = fx.x * 4;
        const sy = fx.y * 4;
        const r = 8 + Math.floor(progress * 4);
        const cx = sx + 4;
        const cy = sy + 4;
        fillSub(cx - 1, cy - r, cx + 1, cy - r + 1, pal.fx);
        fillSub(cx - 1, cy + r - 1, cx + 1, cy + r, pal.fx);
        fillSub(cx - r, cy - 1, cx - r + 1, cy + 1, pal.fx);
        fillSub(cx + r - 1, cy - 1, cx + r, cy + 1, pal.fx);
        continue;
      }
      const center = fx.kind === 'pickup' ? { cx: fx.x * 4 + 4, cy: fx.y * 4 + 4 } : { cx: fx.x * 4 + 4, cy: fx.y * 4 + 4 };
      const big = fx.kind === 'bigBoom';
      const dots = big ? FX_BIG_DOTS : FX_DOTS;
      const radius = fx.kind === 'pickup'
        ? [0.8, 1.4, 2.0][phase]
        : big
          ? [2.2, 3.8, 5.2][phase]
          : [1.4, 2.4, 3.2][phase];
      for (const [dx, dy] of dots) {
        const x = Math.round(center.cx + dx * radius) - 1;
        const y = Math.round(center.cy + dy * radius) - 1;
        fillSub(x, y, x + 2, y + 2, pal.fx);
      }
    }
  }

  function drawClassicBrackets(sx, sy, color) {
    fillSub(sx, sy, sx + 2, sy + 1, color);
    fillSub(sx, sy, sx + 1, sy + 2, color);
    fillSub(sx + 6, sy, sx + 8, sy + 1, color);
    fillSub(sx + 7, sy, sx + 8, sy + 2, color);
    fillSub(sx, sy + 7, sx + 2, sy + 8, color);
    fillSub(sx, sy + 6, sx + 1, sy + 8, color);
    fillSub(sx + 6, sy + 7, sx + 8, sy + 8, color);
    fillSub(sx + 7, sy + 6, sx + 8, sy + 8, color);
  }

  /* ---------------- 异变场景（霓虹高精坦克 + 发光特效） ---------------- */
  function drawMutantScene(ms, pal, cell) {
    const softBlink = !prefersReducedMotion;

    // 道具发光徽章
    for (const pickup of game.pickups) {
      drawMutantPickup(pickup, cell, ms);
    }

    // 玩家坦克
    const p = game.player;
    if (p && p.alive) {
      const alpha = p.invulnMs > 0 && softBlink && !blinkOn(ms, 100) ? 0.35 : 1;
      const cx = (p.x + 1) * cell;
      const cy = (p.y + 1) * cell;
      drawMutantTank({ ...p, owner: 'player' }, cx, cy, cell * 2, ms, alpha);
      if (p.shieldMs > 0) drawMutantShield(cx, cy, cell * 2, ms, pal.shield);
      if (p.speedMs > 0 && !prefersReducedMotion) {
        ctx.save();
        ctx.strokeStyle = 'rgba(0, 245, 212, 0.55)';
        ctx.lineWidth = Math.max(1, cell * 0.08);
        ctx.beginPath();
        ctx.moveTo(cx - cell * 1.15, cy + cell * 0.55);
        ctx.lineTo(cx - cell * 1.45, cy + cell * 0.55);
        ctx.moveTo(cx + cell * 1.15, cy + cell * 0.55);
        ctx.lineTo(cx + cell * 1.45, cy + cell * 0.55);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 敌军
    for (const enemy of game.enemies) {
      const cx = (enemy.x + 1) * cell;
      const cy = (enemy.y + 1) * cell;
      const frozen = (game.effects.freezeMs > 0 && !enemy.isBoss) || (enemy.isBoss && game.effects.freezeBossMs > 0);
      drawMutantTank({ ...enemy, owner: 'enemy' }, cx, cy, cell * (enemy.isBoss ? 2.08 : 2), ms, 1);
      if (frozen) {
        ctx.save();
        ctx.strokeStyle = '#7AD9FF';
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = Math.max(1.2, cell * 0.1);
        ctx.shadowColor = '#7AD9FF';
        ctx.shadowBlur = 6;
        const half = cell * (enemy.isBoss ? 1.06 : 1.02);
        ctx.strokeRect(cx - half, cy - half, half * 2, half * 2);
        ctx.restore();
      }
    }

    // 子弹：发光能量弹
    for (const bullet of game.bullets) {
      const bx = (bullet.x + 0.5) * cell;
      const by = (bullet.y + 0.5) * cell;
      const col = bullet.owner === 'player' ? '#9BFFF0' : (bullet.enraged ? '#FFCC33' : '#FF3366');
      const len = cell * (bullet.owner === 'player' ? 0.64 : 0.56);
      const thick = Math.max(2, cell * 0.2);
      ctx.save();
      ctx.shadowColor = col;
      ctx.shadowBlur = bullet.enraged ? 12 : 8;
      ctx.fillStyle = col;
      if (bullet.dir === 'up' || bullet.dir === 'down') roundRectPath(bx - thick / 2, by - len / 2, thick, len, thick / 2);
      else roundRectPath(bx - len / 2, by - thick / 2, len, thick, thick / 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(1, thick * 0.36), 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 发光爆炸 / 特效
    for (const fx of game.fx) {
      drawMutantFx(fx, cell);
    }
  }

  function drawMutantPickup(pickup, cell, ms) {
    const cx = (pickup.x + 1) * cell;
    const cy = (pickup.y + 1) * cell;
    const col = PICKUP_COLORS[pickup.kind] || '#FFCC33';
    const half = cell * 0.92;
    const pulse = prefersReducedMotion || !blinkOn(ms, 240) ? 1 : 1.06;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = col;
    ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(5, 10, 20, 0.82)';
    roundRectPath(-half, -half, half * 2, half * 2, Math.max(3, cell * 0.26));
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1.4, cell * 0.12);
    ctx.stroke();

    ctx.shadowBlur = 6;
    ctx.strokeStyle = '#F4FFFE';
    ctx.fillStyle = col;
    ctx.lineWidth = Math.max(1.3, cell * 0.1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const r = half * 0.55;
    if (pickup.kind === 'shield') {
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.05);
      ctx.lineTo(r * 0.9, -r * 0.62);
      ctx.lineTo(r * 0.78, r * 0.18);
      ctx.quadraticCurveTo(r * 0.55, r * 0.85, 0, r * 1.12);
      ctx.quadraticCurveTo(-r * 0.55, r * 0.85, -r * 0.78, r * 0.18);
      ctx.lineTo(-r * 0.9, -r * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pickup.kind === 'speed') {
      ctx.beginPath();
      ctx.moveTo(r * 0.25, -r * 1.05);
      ctx.lineTo(-r * 0.7, r * 0.12);
      ctx.lineTo(-r * 0.08, r * 0.12);
      ctx.lineTo(-r * 0.3, r * 1.05);
      ctx.lineTo(r * 0.72, -r * 0.18);
      ctx.lineTo(r * 0.08, -r * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pickup.kind === 'rapid') {
      [-0.42, 0.42].forEach((offset) => {
        ctx.beginPath();
        ctx.arc(offset * r, -r * 0.45, r * 0.22, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(offset * r, -r * 0.1);
        ctx.lineTo(offset * r, r * 0.95);
        ctx.stroke();
      });
    } else if (pickup.kind === 'freeze') {
      for (let i = 0; i < 3; i += 1) {
        const angle = (Math.PI / 3) * i;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * -r, Math.sin(angle) * -r);
        ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
        ctx.stroke();
      }
      for (let i = 0; i < 3; i += 1) {
        const angle = (Math.PI / 3) * i;
        [-1, 1].forEach((sign) => {
          const tipX = Math.cos(angle) * r * sign;
          const tipY = Math.sin(angle) * r * sign;
          ctx.beginPath();
          ctx.arc(tipX, tipY, r * 0.14, 0, TAU);
          ctx.fill();
        });
      }
    } else if (pickup.kind === 'bomb') {
      ctx.beginPath();
      ctx.arc(0, r * 0.15, r * 0.75, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 0.35, -r * 0.45);
      ctx.quadraticCurveTo(r * 0.75, -r * 0.85, r * 0.95, -r * 0.5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.95);
      ctx.bezierCurveTo(-r * 1.35, r * 0.1, -r * 0.72, -r * 0.95, 0, -r * 0.32);
      ctx.bezierCurveTo(r * 0.72, -r * 0.95, r * 1.35, r * 0.1, 0, r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMutantTank(tank, cx, cy, size, now, alpha = 1) {
    const c = mutantTankPalette(tank);
    const isPlayer = tank.owner === 'player';
    const isBoss = Boolean(tank.isBoss);
    const scale = size / 34;
    const angle = ANGLE_BY_DIR[tank.dir] ?? 0;
    const tone = isPlayer ? 1 : tank.type === 'A' ? 0.9 : 0.95;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.globalAlpha *= alpha * tone;
    ctx.lineJoin = 'round';

    // 底盘光晕
    ctx.shadowColor = c.glow;
    ctx.shadowBlur = isBoss ? 16 : 11;

    // 两侧履带
    ctx.fillStyle = c.track;
    roundRectPath(-15.5, -14, 6.4, 28, 2.4); ctx.fill();
    roundRectPath(9.1, -14, 6.4, 28, 2.4); ctx.fill();
    ctx.fillStyle = c.low;
    for (let y = -11; y <= 10; y += 4.2) {
      ctx.fillRect(-15, y, 5.4, 1.7);
      ctx.fillRect(9.6, y, 5.4, 1.7);
    }

    // 车体主装甲（渐变）
    const hull = ctx.createLinearGradient(-10, -13, 10, 13);
    hull.addColorStop(0, c.hi);
    hull.addColorStop(0.42, c.main);
    hull.addColorStop(1, c.low);
    ctx.fillStyle = hull;
    roundRectPath(-10, -12.5, 20, 25, 4.4);
    ctx.fill();
    ctx.strokeStyle = c.edge;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 侧装甲亮条
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    roundRectPath(-8.2, -10.5, 3.2, 21, 1.4); ctx.fill();
    roundRectPath(5, -10.5, 3.2, 21, 1.4); ctx.fill();
    if (isBoss) {
      ctx.fillStyle = c.accent;
      ctx.fillRect(-10, -12.5, 20, 2.2);
      ctx.fillRect(-10, 10.3, 20, 2.2);
      // BOSS 尖刺装甲
      ctx.beginPath();
      ctx.moveTo(-10, -6); ctx.lineTo(-13.4, -2.6); ctx.lineTo(-10, 0.8);
      ctx.moveTo(10, -6); ctx.lineTo(13.4, -2.6); ctx.lineTo(10, 0.8);
      ctx.fillStyle = c.main;
      ctx.fill();
    }

    // 炮塔（渐变 + 高光）
    ctx.shadowColor = c.glow;
    ctx.shadowBlur = isBoss ? 10 : 6;
    const turret = ctx.createLinearGradient(-7, -8, 7, 8);
    turret.addColorStop(0, c.barrel);
    turret.addColorStop(0.45, c.turret);
    turret.addColorStop(1, c.main);
    ctx.fillStyle = turret;
    roundRectPath(-7.2, -8, 14.4, 14, 3.6);
    ctx.fill();
    ctx.strokeStyle = c.edge;
    ctx.lineWidth = 1;
    ctx.stroke();

    // 炮管：玩家单管，BOSS 双管，敌军单管
    ctx.fillStyle = c.barrel;
    if (isBoss) {
      roundRectPath(-7.6, -22.5, 4.4, 16, 1.4); ctx.fill();
      roundRectPath(3.2, -22.5, 4.4, 16, 1.4); ctx.fill();
      ctx.fillStyle = c.accent;
      ctx.fillRect(-7.6, -23.6, 4.4, 2.2);
      ctx.fillRect(3.2, -23.6, 4.4, 2.2);
    } else {
      roundRectPath(-2.5, -21, 5, 15, 1.4);
      ctx.fill();
      ctx.fillStyle = isPlayer ? '#FFF27A' : c.accent;
      ctx.fillRect(-2.5, -22, 5, 2);
    }

    // 炮塔核心（发光）
    const pulse = prefersReducedMotion ? 1 : 0.86 + 0.14 * Math.sin(now / (isBoss && tank.enraged ? 90 : 220));
    ctx.shadowColor = c.accent;
    ctx.shadowBlur = 12;
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.arc(0, 0, (isBoss ? 4.0 : 3.4) * pulse, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = c.coreRing;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, isBoss ? 6.2 : 5.2, 0, TAU);
    ctx.stroke();

    // 玩家专属：车头能量纹
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(255, 242, 122, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-6.2, -10.6);
      ctx.lineTo(0, -8.2);
      ctx.lineTo(6.2, -10.6);
      ctx.stroke();
      if (tank.rapidMs > 0) {
        ctx.fillStyle = '#FFF27A';
        ctx.beginPath();
        ctx.arc(-6, -13.5, 1.4, 0, TAU);
        ctx.arc(6, -13.5, 1.4, 0, TAU);
        ctx.fill();
      }
    } else if (isBoss) {
      // BOSS 眼纹
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4.6, -6);
      ctx.lineTo(-1.6, -4.4);
      ctx.moveTo(4.6, -6);
      ctx.lineTo(1.6, -4.4);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawMutantShield(cx, cy, size, now, color) {
    const radius = size * 0.68;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.6, size * 0.035);
    const spin = prefersReducedMotion ? 0 : (now / 900) % TAU;
    ctx.setLineDash([size * 0.34, size * 0.12]);
    ctx.lineDashOffset = -spin * size * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.86, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawMutantFx(fx, cell) {
    const p = prefersReducedMotion ? 1 : Math.min(1, fx.age / fx.duration);
    const fade = 1 - p;
    const { cx, cy } = fxCenter(fx);
    if (fx.kind === 'spark') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, fade);
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = '#FFCC33';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1, cell * 0.28 * (1 - p * 0.5)), 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (fx.kind === 'pickup') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, fade);
      ctx.strokeStyle = '#FFCC33';
      ctx.shadowColor = '#FFCC33';
      ctx.shadowBlur = 8;
      ctx.lineWidth = Math.max(1.2, cell * 0.1);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * (0.5 + p * 0.9), 0, TAU);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (fx.kind === 'spawn') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, fade);
      ctx.strokeStyle = '#FFCC33';
      ctx.shadowColor = '#FFCC33';
      ctx.shadowBlur = 8;
      ctx.lineWidth = Math.max(1.2, cell * 0.08);
      ctx.strokeRect(cx - cell * (1 + p * 0.5), cy - cell * (1 + p * 0.5), cell * (2 + p), cell * (2 + p));
      ctx.restore();
      return;
    }
    const big = fx.kind === 'bigBoom';
    const col = fxColor(fx.key);
    const dots = big ? FX_BIG_DOTS : FX_DOTS;
    const radius = big ? cell * (0.6 + p * 2.6) : cell * (0.35 + p * 1.45);
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = big ? 14 : 9;
    for (const [dx, dy] of dots) {
      const x = cx + dx * radius;
      const y = cy + dy * radius;
      const r = Math.max(1, cell * (big ? 0.15 : 0.11) * (1 - p * 0.4));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    if (big) {
      ctx.strokeStyle = '#FFCC33';
      ctx.lineWidth = Math.max(1.4, cell * 0.12);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * (0.6 + p * 2.2), 0, TAU);
      ctx.stroke();
    }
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
