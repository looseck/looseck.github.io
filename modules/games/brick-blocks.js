/* 砖块方块 BRICK_BLOCKS.EXE — 黄色砖块游戏机里的俄罗斯方块（经典 / 异变双模式） */

import * as core from './brick-blocks-core.js';

export const id = 'brick-blocks';
export const title = '砖块方块';
export const status = 'available';

const STORAGE_KEY = 'mod-brick-blocks-v1';
const CLASSIC_INK = '#1A241B';
const CLASSIC_LCD = '#B7C2A6';
const GARBAGE_COLOR = '#7A8699';
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

const MODE_LABEL = Object.freeze({ classic: '经典模式', overclock: '异变模式' });

function clampInt(value, min = 0, max = 99999999) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function sanitizeStore(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    classicBest: clampInt(src.classicBest, 0, 9999999),
    overclockBest: clampInt(src.overclockBest, 0, 9999999),
    sound: !(src.sound === false || src.sound === 0 || src.sound === 'false'),
    mode: src.mode === 'overclock' ? 'overclock' : 'classic'
  };
}

function readStore() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return sanitizeStore(raw ? JSON.parse(raw) : null);
  } catch (e) {
    return sanitizeStore(null);
  }
}

function writeStore(next) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (e) { /* 隐私模式或禁用 localStorage 时静默降级 */ }
}

function createSoundEngine() {
  let ctx = null;
  let enabled = true;
  const VOICES = {
    ui: [360, 0.035],
    start: [440, 0.08],
    move: [220, 0.022],
    rotate: [340, 0.03],
    soft: [180, 0.018],
    lock: [150, 0.04],
    hard: [105, 0.07],
    hold: [420, 0.04],
    clear: [540, 0.09],
    tetris: [700, 0.14],
    levelup: [820, 0.14],
    warning: [170, 0.09],
    garbage: [95, 0.15],
    overdrive: [880, 0.2],
    overdriveEnd: [420, 0.1],
    gameover: [130, 0.28]
  };

  function unlock() {
    if (!enabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (e) { /* 静默降级 */ }
  }

  function play(kind) {
    if (!enabled) return;
    const voice = VOICES[kind];
    if (!voice) return;
    unlock();
    if (!ctx) return;
    try {
      const [freq, dur] = voice;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      if (kind === 'overdrive') osc.frequency.exponentialRampToValueAtTime(freq * 1.6, now + dur);
      if (kind === 'gameover') osc.frequency.exponentialRampToValueAtTime(70, now + dur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (e) { /* 某些浏览器会拒绝未交互的 AudioContext */ }
  }

  return {
    setEnabled(value) { enabled = Boolean(value); },
    unlock,
    play,
    destroy() {
      if (ctx) {
        try { ctx.close().catch(() => {}); } catch (e) { /* ignore */ }
        ctx = null;
      }
    }
  };
}

function clampByte(n) { return Math.max(0, Math.min(255, Math.round(n))); }
function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return { r: 255, g: 255, b: 255 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}
function mixHex(hex, target, amount) {
  const a = hexToRgb(hex);
  const b = hexToRgb(target);
  return `rgb(${clampByte(a.r + (b.r - a.r) * amount)}, ${clampByte(a.g + (b.g - a.g) * amount)}, ${clampByte(a.b + (b.b - a.b) * amount)})`;
}

export function mount(container) {
  if (!(container instanceof Element)) {
    return () => {};
  }

  const controller = new AbortController();
  const signal = controller.signal;
  const timers = new Set();
  const audio = createSoundEngine();
  const reducedMedia = window.matchMedia ? window.matchMedia(REDUCED_QUERY) : { matches: false };

  let store = readStore();
  let mode = store.mode;
  let phase = 'idle'; // idle | active | paused | confirm | over
  let confirmKind = null; // reset | idle
  let confirmFrom = 'active';
  let game = null;
  let autoClock = true;
  let rafId = 0;
  let lastTs = 0;
  let previewKey = '';
  let newBest = false;
  let lastOverdrive = false;
  let bannerHideTimer = 0;
  let resizeObserver = null;
  let lastW = 0;
  let lastH = 0;
  const fx = {
    clear: null,
    particles: [],
    trail: null,
    odFlashUntil: 0,
    shakeTimer: 0
  };

  audio.setEnabled(store.sound);

  const root = document.createElement('div');
  root.className = 'mod-brick-blocks';
  root.dataset.bbRoot = '1';
  root.dataset.phase = 'idle';
  root.dataset.mode = mode;
  root.innerHTML = `
    <div class="brick-shell" data-brick-mode="${mode}">
      <div class="brick-shell__top">
        <span class="brick-shell__side brick-shell__side--left" aria-hidden="true"></span>
        <span class="brick-shell__side brick-shell__side--right" aria-hidden="true"></span>
        <div class="brick-shell__brand" aria-label="12 · BRICK BLOCKS"><span class="brick-shell__brand-no">12</span> <span class="brick-shell__brand-sep" aria-hidden="true">·</span> <span class="brick-shell__brand-name">BRICK BLOCKS</span></div>
        <div class="brick-shell__bezel">
          <div class="brick-shell__bezel-inner">
            <div class="brick-shell__screen">
              <div class="bb-lcd" data-bb-mode="${mode}" data-bb-lcd>
                <div class="bb-playfield" data-bb-playfield>
                  <canvas class="bb-board" data-bb-board role="img" aria-label="砖块方块棋盘"></canvas>
                </div>
                <aside class="bb-side" data-bb-side aria-label="游戏信息">
                  <div class="bb-side-block bb-side-next">
                    <span class="bb-side-label">NEXT</span>
                    <div class="bb-next-list">
                      <canvas class="bb-mini" data-bb-next="0" aria-hidden="true"></canvas>
                      <canvas class="bb-mini bb-next-extra" data-bb-next="1" aria-hidden="true"></canvas>
                      <canvas class="bb-mini bb-next-extra" data-bb-next="2" aria-hidden="true"></canvas>
                    </div>
                  </div>
                  <div class="bb-side-block bb-var-only bb-side-hold">
                    <span class="bb-side-label">HOLD</span>
                    <canvas class="bb-mini" data-bb-hold aria-hidden="true"></canvas>
                  </div>
                  <div class="bb-stat bb-stat--score"><span>SCORE</span><b data-bb-score>000000</b></div>
                  <div class="bb-stat"><span>LINES</span><b data-bb-lines>000</b></div>
                  <div class="bb-stat"><span>LEVEL</span><b data-bb-level>01</b></div>
                  <div class="bb-stat bb-var-only"><span>COMBO</span><b data-bb-combo>00</b></div>
                  <div class="bb-energy bb-var-only" data-bb-energy>
                    <span class="bb-side-label bb-energy-label">OVERCLOCK</span>
                    <div class="bb-energy-track" role="progressbar" aria-label="超频能量" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                      <span class="bb-energy-fill" data-bb-energy-fill></span>
                    </div>
                  </div>
                </aside>
                <div class="bb-scan" aria-hidden="true"></div>
                <div class="bb-warning" data-bb-warning hidden></div>
                <div class="bb-banner" data-bb-banner hidden>OVERCLOCK</div>
                <div class="bb-overlay" data-bb-overlay data-bb-view="idle" role="dialog" aria-label="砖块方块菜单"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="brick-shell__hinge" aria-hidden="true"></div>
      <div class="brick-shell__deck">
        <div class="brick-shell__functions">
          <button type="button" class="brick-key brick-key--fn" data-bb-btn="power" aria-label="ON/OFF 启动或回到待机"><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">ON/OFF</span></button>
          <button type="button" class="brick-key brick-key--fn" data-bb-btn="pause" aria-label="S/P 暂停或继续"><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">S/P</span></button>
          <button type="button" class="brick-key brick-key--fn" data-bb-btn="sound" aria-label="SOUND 音效开关" aria-pressed="true"><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">SOUND</span></button>
          <button type="button" class="brick-key brick-key--fn" data-bb-btn="reset" aria-label="RESET 重开本局"><span class="brick-key__cap" aria-hidden="true"></span><span class="brick-key__label">RESET</span></button>
        </div>
        <div class="brick-shell__controls">
          <div class="brick-shell__dpad" role="group" aria-label="方向与硬降">
            <button type="button" class="brick-key brick-key--round" data-bb-btn="drop" aria-label="UP 硬降到底"><span class="brick-key__cap" aria-hidden="true">↑</span><span class="brick-key__label">UP</span></button>
            <button type="button" class="brick-key brick-key--round" data-bb-btn="left" aria-label="向左移动"><span class="brick-key__cap" aria-hidden="true">←</span><span class="brick-key__label">LEFT</span></button>
            <span class="brick-shell__cross" aria-hidden="true"></span>
            <button type="button" class="brick-key brick-key--round" data-bb-btn="right" aria-label="向右移动"><span class="brick-key__cap" aria-hidden="true">→</span><span class="brick-key__label">RIGHT</span></button>
            <button type="button" class="brick-key brick-key--round" data-bb-btn="down" aria-label="软降一格"><span class="brick-key__cap" aria-hidden="true">↓</span><span class="brick-key__label">DOWN</span></button>
          </div>
          <div class="brick-shell__actions">
            <button type="button" class="brick-key brick-key--hold brick-key--fn" data-bb-btn="hold" aria-label="HOLD 暂存或交换方块" disabled hidden><span class="brick-key__cap" aria-hidden="true"></span></button>
            <button type="button" class="brick-key brick-key--big" data-bb-btn="rotate" aria-label="ROTATE 顺时针旋转"><span class="brick-key__cap" aria-hidden="true">ROTATE</span></button>
          </div>
        </div>
      </div>
      <div class="brick-shell__print">
        <div class="brick-shell__print-main">
          <span class="brick-shell__print-title">BRICK GAME</span>
          <span class="brick-shell__print-sub">9999 in 1</span>
        </div>
        <div class="brick-shell__print-side">
          <svg class="brick-shell__mascot" viewBox="0 0 40 30" aria-hidden="true" focusable="false">
            <path d="M3 19c0-7 5.5-12 14-12 5 0 9 1.6 11.6 4.2L35 6.5v10.2c0 2.2-1 4-2.8 5.2l-3.2 2C26.6 27.6 22 30 16.5 30 8 30 3 26 3 19z" fill="#29220A"/>
            <circle cx="11" cy="17.5" r="2.2" fill="#F5D21F"/>
            <path d="M28.5 14.5c2.2 0 4 1.2 4.8 3" fill="none" stroke="#29220A" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M14 24c2.2 1.2 5 1.4 7.6.5" fill="none" stroke="#F5D21F" stroke-width="1.8" stroke-linecap="round"/>
          </svg>
          <span class="brick-shell__print-code">LOOSECK E-9999</span>
        </div>
      </div>
    </div>
  `;
  container.replaceChildren(root);

  const els = {
    shell: root.querySelector('.brick-shell'),
    lcd: root.querySelector('[data-bb-lcd]'),
    playfield: root.querySelector('[data-bb-playfield]'),
    board: root.querySelector('[data-bb-board]'),
    side: root.querySelector('[data-bb-side]'),
    next: [0, 1, 2].map((i) => root.querySelector(`[data-bb-next="${i}"]`)),
    holdCanvas: root.querySelector('[data-bb-hold]'),
    score: root.querySelector('[data-bb-score]'),
    lines: root.querySelector('[data-bb-lines]'),
    level: root.querySelector('[data-bb-level]'),
    combo: root.querySelector('[data-bb-combo]'),
    energy: root.querySelector('[data-bb-energy]'),
    energyFill: root.querySelector('[data-bb-energy-fill]'),
    energyTrack: root.querySelector('.bb-energy-track'),
    warning: root.querySelector('[data-bb-warning]'),
    banner: root.querySelector('[data-bb-banner]'),
    overlay: root.querySelector('[data-bb-overlay]'),
    power: root.querySelector('[data-bb-btn="power"]'),
    pauseBtn: root.querySelector('[data-bb-btn="pause"]'),
    soundBtn: root.querySelector('[data-bb-btn="sound"]'),
    resetBtn: root.querySelector('[data-bb-btn="reset"]'),
    left: root.querySelector('[data-bb-btn="left"]'),
    right: root.querySelector('[data-bb-btn="right"]'),
    down: root.querySelector('[data-bb-btn="down"]'),
    drop: root.querySelector('[data-bb-btn="drop"]'),
    rotate: root.querySelector('[data-bb-btn="rotate"]'),
    holdBtn: root.querySelector('[data-bb-btn="hold"]')
  };
  const boardCtx = els.board.getContext('2d');
  const miniCtx = new Map();
  for (const canvas of [...els.next, els.holdCanvas]) {
    miniCtx.set(canvas, canvas.getContext('2d'));
  }

  function addTimer(fn, ms) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }
  function clearTimers() {
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    bannerHideTimer = 0;
  }
  function reduced() { return Boolean(reducedMedia.matches); }
  function pad(value, len) { return String(Math.max(0, Math.floor(value || 0))).padStart(len, '0'); }
  function setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  function modeBest(m) {
    return m === 'overclock' ? store.overclockBest : store.classicBest;
  }

  /* ---------------------------------------------------------------------
     弹层（都在 LCD 屏幕内部，不撑开页面）
     --------------------------------------------------------------------- */
  function overlayIdleMarkup() {
    return `
      <p class="bb-over-kicker">BRICK_BLOCKS.EXE</p>
      <h3 class="bb-over-title">砖块方块</h3>
      <p class="bb-over-sub">童年砖块游戏机 · 俄罗斯方块</p>
      <div class="bb-mode-switch" role="group" aria-label="选择游戏模式">
        <button type="button" class="bb-mode-btn${mode === 'classic' ? ' is-active' : ''}" data-bb-mode-btn="classic" aria-pressed="${mode === 'classic'}">经典<small>像素 LCD</small></button>
        <button type="button" class="bb-mode-btn${mode === 'overclock' ? ' is-active' : ''}" data-bb-mode-btn="overclock" aria-pressed="${mode === 'overclock'}">异变<small>霓虹超频</small></button>
      </div>
      <p class="bb-best">经典最高 <b>${pad(store.classicBest, 6)}</b> · 异变最高 <b>${pad(store.overclockBest, 6)}</b></p>
      <div class="bb-actions">
        <button type="button" class="bb-btn bb-btn--primary" data-bb-action="start">开始游戏</button>
      </div>
      <p class="bb-tip">ON/OFF 启动 · S/P 暂停 · 方向键移动</p>
    `;
  }

  function overlayPausedMarkup() {
    const g = game;
    return `
      <p class="bb-over-kicker">PAUSED</p>
      <h3 class="bb-over-title">已暂停</h3>
      <p class="bb-over-sub">${MODE_LABEL[mode]} · ${mode === 'classic' ? '单色点阵 LCD' : '霓虹 CRT 超频'}</p>
      <div class="bb-over-stats">
        <span>SCORE</span><b>${pad(g ? g.score : 0, 6)}</b>
        <span>LINES</span><b>${pad(g ? g.lines : 0, 3)}</b>
        <span>LEVEL</span><b>${pad(g ? g.level : 1, 2)}</b>
        <span>BEST</span><b>${pad(modeBest(mode), 6)}</b>
      </div>
      <div class="bb-actions">
        <button type="button" class="bb-btn bb-btn--primary" data-bb-action="resume">继续游戏</button>
        <div class="bb-over-actions-row">
          <button type="button" class="bb-btn bb-btn--ghost" data-bb-action="restart-ask">重新开始</button>
          <button type="button" class="bb-btn bb-btn--ghost" data-bb-action="idle-ask">返回待机</button>
        </div>
      </div>
      <p class="bb-tip">S/P 继续 · ESC 暂停 / 继续</p>
    `;
  }

  function overlayConfirmMarkup(kind) {
    const isReset = kind === 'reset';
    return `
      <p class="bb-over-kicker">${isReset ? 'RESET' : 'ON/OFF'}</p>
      <h3 class="bb-over-title">${isReset ? '重新开始？' : '结束本局？'}</h3>
      <p class="bb-over-sub">${isReset ? '当前这局的分数和棋盘会清空。' : '将结束当前对局并回到待机界面。'}</p>
      <div class="bb-actions">
        <button type="button" class="bb-btn bb-btn--primary" data-bb-action="cancel-confirm">继续本局</button>
        ${isReset
          ? '<button type="button" class="bb-btn bb-btn--ghost" data-bb-action="restart-confirm">确认重开</button>'
          : '<button type="button" class="bb-btn bb-btn--ghost" data-bb-action="idle-confirm">回到待机</button>'}
      </div>
    `;
  }

  function overlayOverMarkup() {
    const g = game;
    const best = modeBest(mode);
    const score = g ? g.score : 0;
    const lines = g ? g.lines : 0;
    const level = g ? g.level : 1;
    const maxCombo = g ? g.stats.maxCombo : 0;
    return `
      <p class="bb-over-kicker">GAME OVER</p>
      <h3 class="bb-over-title">GAME OVER</h3>
      <p class="bb-over-sub">${MODE_LABEL[mode]}</p>
      ${newBest ? '<span class="bb-new-best">NEW BEST</span>' : ''}
      <div class="bb-over-stats">
        <span>SCORE</span><b>${pad(score, 6)}</b>
        <span>LINES</span><b>${pad(lines, 3)}</b>
        <span>LEVEL</span><b>${pad(level, 2)}</b>
        <span>BEST</span><b>${pad(best, 6)}</b>
        ${mode === 'overclock' ? `<span>MAX COMBO</span><b>${pad(maxCombo, 2)}</b>` : ''}
      </div>
      <div class="bb-actions">
        <button type="button" class="bb-btn bb-btn--primary" data-bb-action="restart">再来一局</button>
        <button type="button" class="bb-btn bb-btn--ghost" data-bb-action="switch-mode">切换模式</button>
      </div>
    `;
  }

  function showOverlay(view) {
    els.lcd.classList.toggle('has-overlay', Boolean(view));
    if (!view) {
      els.overlay.hidden = true;
      els.overlay.innerHTML = '';
      els.overlay.dataset.bbView = 'none';
      return;
    }
    els.overlay.hidden = false;
    els.overlay.dataset.bbView = view;
    if (view === 'idle') els.overlay.innerHTML = overlayIdleMarkup();
    else if (view === 'paused') els.overlay.innerHTML = overlayPausedMarkup();
    else if (view === 'confirm') els.overlay.innerHTML = overlayConfirmMarkup(confirmKind);
    else if (view === 'over') els.overlay.innerHTML = overlayOverMarkup();
  }

  els.overlay.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    const modeBtn = btn.dataset.bbModeBtn;
    if (modeBtn) {
      if (phase === 'idle') {
        setMode(modeBtn);
        audio.play('ui');
      }
      return;
    }
    const action = btn.dataset.bbAction;
    if (!action) return;
    audio.unlock();
    audio.play('ui');
    if (action === 'start') startGame(mode);
    else if (action === 'resume') resumeGame();
    else if (action === 'restart-ask') openConfirm('reset');
    else if (action === 'idle-ask') openConfirm('idle');
    else if (action === 'cancel-confirm') cancelConfirm();
    else if (action === 'restart-confirm') { confirmKind = null; startGame(mode); }
    else if (action === 'idle-confirm') { confirmKind = null; toIdle(); }
    else if (action === 'restart') startGame(mode);
    else if (action === 'switch-mode') { toIdle(); }
  }, { signal });

  /* ---------------------------------------------------------------------
     模式 / 阶段 / 存档
     --------------------------------------------------------------------- */
  function updateModeUi() {
    root.dataset.mode = mode;
    els.shell.dataset.brickMode = mode;
    els.lcd.dataset.bbMode = mode;
    const variant = mode === 'overclock';
    els.holdBtn.hidden = !variant;
    els.holdBtn.disabled = !variant || phase !== 'active' || Boolean(game && game.holdUsed);
    els.holdBtn.setAttribute('aria-disabled', String(els.holdBtn.disabled));
    els.soundBtn.setAttribute('aria-pressed', String(store.sound));
    root.dataset.sound = store.sound ? 'on' : 'off';
  }

  function setPhase(next) {
    phase = next;
    root.dataset.phase = next;
    updateModeUi();
  }

  function setMode(next) {
    const m = next === 'overclock' ? 'overclock' : 'classic';
    if (m === mode) return;
    if (phase !== 'idle' && phase !== 'over') return;
    mode = m;
    store.mode = m;
    writeStore(store);
    updateModeUi();
    previewKey = '';
    layoutCanvases();
    if (phase === 'idle') showOverlay('idle');
    render(performance.now());
  }

  function saveBestIfNeeded() {
    if (!game) return false;
    const score = game.score;
    let nextBest = false;
    if (mode === 'classic') {
      if (score > store.classicBest) {
        store.classicBest = score;
        nextBest = score > 0;
      }
    } else if (score > store.overclockBest) {
      store.overclockBest = score;
      nextBest = score > 0;
    }
    if (nextBest) writeStore(store);
    return nextBest;
  }

  /* ---------------------------------------------------------------------
     流程控制
     --------------------------------------------------------------------- */
  function clearFx() {
    fx.clear = null;
    fx.particles = [];
    fx.trail = null;
    fx.odFlashUntil = 0;
    if (fx.shakeTimer) { window.clearTimeout(fx.shakeTimer); timers.delete(fx.shakeTimer); fx.shakeTimer = 0; }
    els.lcd.classList.remove('is-shaking');
    if (bannerHideTimer) { window.clearTimeout(bannerHideTimer); timers.delete(bannerHideTimer); bannerHideTimer = 0; }
    els.banner.hidden = true;
  }

  function stopLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function startLoop() {
    stopLoop();
    if (!autoClock) return;
    lastTs = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function startGame(nextMode) {
    if (nextMode === 'classic' || nextMode === 'overclock') mode = nextMode;
    store.mode = mode;
    writeStore(store);
    clearTimers();
    clearFx();
    confirmKind = null;
    newBest = false;
    game = core.createGame(mode, Math.random);
    previewKey = '';
    showOverlay(null);
    setPhase('active');
    audio.unlock();
    audio.play('start');
    lastTs = performance.now();
    layoutCanvases();
    updateModeUi();
    render(performance.now());
    startLoop();
  }

  function pauseGame() {
    if (phase !== 'active' || !game) return;
    stopLoop();
    setPhase('paused');
    audio.play('ui');
    render(performance.now());
    showOverlay('paused');
  }

  function resumeGame() {
    if (phase !== 'paused' || !game) return;
    showOverlay(null);
    setPhase('active');
    audio.unlock();
    lastTs = performance.now();
    render(performance.now());
    startLoop();
  }

  function toIdle() {
    stopLoop();
    clearTimers();
    clearFx();
    game = null;
    confirmKind = null;
    newBest = false;
    previewKey = '';
    els.warning.hidden = true;
    els.lcd.classList.remove('is-overdrive', 'is-warning', 'is-shaking');
    setPhase('idle');
    syncHud();
    layoutCanvases();
    showOverlay('idle');
    audio.play('ui');
    render(performance.now());
  }

  function openConfirm(kind) {
    if (!(phase === 'active' || phase === 'paused')) return;
    confirmFrom = phase;
    confirmKind = kind === 'idle' ? 'idle' : 'reset';
    stopLoop();
    setPhase('confirm');
    showOverlay('confirm');
  }

  function cancelConfirm() {
    if (phase !== 'confirm') return;
    if (confirmFrom === 'paused') {
      confirmKind = null;
      setPhase('paused');
      render(performance.now());
      showOverlay('paused');
    } else {
      confirmKind = null;
      showOverlay(null);
      setPhase('active');
      lastTs = performance.now();
      render(performance.now());
      startLoop();
    }
  }

  function finishGame() {
    if (!game) return;
    stopLoop();
    newBest = saveBestIfNeeded();
    clearFx();
    els.warning.hidden = true;
    els.lcd.classList.remove('is-overdrive', 'is-warning', 'is-shaking');
    setPhase('over');
    audio.play('gameover');
    syncHud();
    render(performance.now());
    showOverlay('over');
  }

  /* ---------------------------------------------------------------------
     事件 / 特效 / 音效
     --------------------------------------------------------------------- */
  function spawnParticles(ev, now) {
    if (mode !== 'overclock' || reduced()) return;
    const colors = core.TYPES.map((t) => core.COLORS[t]);
    const limit = window.innerWidth <= 600 ? 80 : 120;
    const rows = Array.isArray(ev.rows) ? ev.rows : [18];
    const count = Math.min(limit, Math.max(8, rows.length * 16));
    for (let i = 0; i < count; i++) {
      const row = rows[i % rows.length];
      const col = Math.floor(Math.random() * core.COLS);
      const life = 220 + Math.random() * 100;
      fx.particles.push({
        x: col + 0.5,
        y: row + 0.5,
        vx: (Math.random() - 0.5) * 3.4,
        vy: -Math.random() * 2.8 + 0.4,
        life,
        bornAt: now,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: Math.random() < 0.3 ? 3 : 2
      });
    }
    if (fx.particles.length > limit) fx.particles.splice(0, fx.particles.length - limit);
  }

  function spawnLandingSparks(cells, now) {
    if (mode !== 'overclock' || reduced() || !cells || !cells.length) return;
    const limit = window.innerWidth <= 600 ? 80 : 120;
    for (const [x, y] of cells) {
      for (let i = 0; i < 2; i++) {
        fx.particles.push({
          x: x + 0.5 + (Math.random() - 0.5) * 0.5,
          y: Math.min(core.ROWS - 0.2, y + 0.9),
          vx: (Math.random() - 0.5) * 2.6,
          vy: -Math.random() * 1.6,
          life: 180 + Math.random() * 80,
          bornAt: now,
          color: core.COLORS[fx.trail ? fx.trail.type : 'I'] || '#00F5D4',
          size: Math.random() < 0.5 ? 3 : 2
        });
      }
    }
    if (fx.particles.length > limit) fx.particles.splice(0, fx.particles.length - limit);
  }

  function flashShake(ms) {
    if (mode !== 'overclock' || reduced()) return;
    els.lcd.classList.remove('is-shaking');
    void els.lcd.offsetWidth;
    els.lcd.classList.add('is-shaking');
    if (fx.shakeTimer) { window.clearTimeout(fx.shakeTimer); timers.delete(fx.shakeTimer); }
    fx.shakeTimer = window.setTimeout(() => {
      timers.delete(fx.shakeTimer);
      fx.shakeTimer = 0;
      els.lcd.classList.remove('is-shaking');
    }, ms);
    timers.add(fx.shakeTimer);
  }

  function handleEvent(ev, now) {
    switch (ev.type) {
      case 'move':
        audio.setEnabled(store.sound);
        audio.play('move');
        break;
      case 'rotate':
        audio.play('rotate');
        break;
      case 'lock':
        audio.play('lock');
        break;
      case 'harddrop': {
        audio.play('hard');
        if (ev.distance > 0) {
          fx.trail = {
            cells: ev.cells || [],
            type: ev.type || 'I',
            start: now,
            duration: reduced() || mode !== 'overclock' ? 0 : 120,
            distance: ev.distance
          };
          spawnLandingSparks(ev.cells, now);
        }
        break;
      }
      case 'hold':
        audio.play('hold');
        break;
      case 'clear': {
        const dur = reduced() ? 0 : (mode === 'classic' ? 160 : 220);
        fx.clear = {
          rows: ev.rows.slice(),
          count: ev.count,
          start: now,
          duration: dur
        };
        if (mode === 'overclock') {
          if (!reduced()) {
            spawnParticles(ev, now);
            if (ev.tetris) flashShake(240);
          }
          audio.play(ev.tetris ? 'tetris' : 'clear');
        } else {
          audio.play('clear');
        }
        break;
      }
      case 'levelup':
        audio.play('levelup');
        break;
      case 'warning':
        audio.play('warning');
        break;
      case 'garbage:insert':
        audio.play('garbage');
        fx.odFlashUntil = 0;
        if (mode === 'overclock' && !reduced()) {
          flashShake(140);
          spawnParticles({ rows: [core.ROWS - 1] }, now);
        }
        break;
      case 'overdrive:start':
        audio.play('overdrive');
        fx.odFlashUntil = reduced() || mode !== 'overclock' ? 0 : now + 240;
        els.banner.hidden = false;
        if (bannerHideTimer) { window.clearTimeout(bannerHideTimer); timers.delete(bannerHideTimer); }
        bannerHideTimer = window.setTimeout(() => {
          timers.delete(bannerHideTimer);
          bannerHideTimer = 0;
          if (!game || !game.overdriveActive) els.banner.hidden = true;
        }, 1600);
        timers.add(bannerHideTimer);
        break;
      case 'overdrive:end':
        audio.play('overdriveEnd');
        els.banner.hidden = true;
        break;
      case 'gameover':
        finishGame();
        break;
      default:
        break;
    }
  }

  function drainGameEvents(now = performance.now()) {
    if (!game) return [];
    const events = core.drainEvents(game);
    for (const ev of events) handleEvent(ev, now);
    return events;
  }

  /* ---------------------------------------------------------------------
     输入动作
     --------------------------------------------------------------------- */
  function runAction(fn) {
    if (phase !== 'active' || !game || game.status !== 'active') return false;
    const result = fn();
    drainGameEvents(performance.now());
    syncHud();
    render(performance.now());
    return result;
  }

  function actLeft() { return runAction(() => core.moveHorizontal(game, -1)); }
  function actRight() { return runAction(() => core.moveHorizontal(game, 1)); }
  function actDown() {
    return runAction(() => {
      const moved = core.softStep(game);
      if (moved) audio.play('soft');
      return moved;
    });
  }
  function actRotate() { return runAction(() => core.rotate(game)); }
  function actDrop() { return runAction(() => core.hardDrop(game)); }
  function actHold() { return runAction(() => core.holdPiece(game)); }

  function bindHoldButton(el, action, repeat = true) {
    let pressTimer = 0;
    let repeatTimer = 0;
    let lastPointer = -10000;
    const stop = () => {
      if (pressTimer) { window.clearTimeout(pressTimer); pressTimer = 0; }
      if (repeatTimer) { window.clearInterval(repeatTimer); repeatTimer = 0; }
      el.classList.remove('is-pressed');
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (el.disabled) return;
      e.preventDefault();
      lastPointer = performance.now();
      el.classList.add('is-pressed');
      action();
      if (repeat) {
        pressTimer = window.setTimeout(() => {
          pressTimer = 0;
          repeatTimer = window.setInterval(action, 65);
        }, 170);
      }
    }, { signal });
    el.addEventListener('pointerup', stop, { signal });
    el.addEventListener('pointercancel', stop, { signal });
    el.addEventListener('pointerleave', stop, { signal });
    el.addEventListener('click', (e) => {
      if (performance.now() - lastPointer < 500) return;
      if (el.disabled) return;
      if (e.detail === 0 || e.detail === 1) action();
    }, { signal });
  }

  bindHoldButton(els.left, actLeft);
  bindHoldButton(els.right, actRight);
  bindHoldButton(els.down, actDown);
  bindHoldButton(els.drop, actDrop, false);
  bindHoldButton(els.rotate, actRotate, false);
  bindHoldButton(els.holdBtn, actHold, false);

  els.power.addEventListener('click', () => {
    audio.unlock();
    audio.play('ui');
    if (phase === 'idle' || phase === 'over') startGame(mode);
    else if (phase === 'confirm') {
      if (confirmKind === 'idle') cancelConfirm();
    } else openConfirm('idle');
  }, { signal });

  els.pauseBtn.addEventListener('click', () => {
    audio.unlock();
    if (phase === 'active') pauseGame();
    else if (phase === 'paused') resumeGame();
    else if (phase === 'confirm') cancelConfirm();
    else if (phase === 'idle' || phase === 'over') audio.play('ui');
  }, { signal });

  els.soundBtn.addEventListener('click', () => {
    store.sound = !store.sound;
    writeStore(store);
    audio.setEnabled(store.sound);
    if (store.sound) { audio.unlock(); audio.play('ui'); }
    updateModeUi();
  }, { signal });

  els.resetBtn.addEventListener('click', () => {
    audio.unlock();
    audio.play('ui');
    if (phase === 'active' || phase === 'paused') openConfirm('reset');
    else if (phase === 'over') startGame(mode);
  }, { signal });

  // 键盘：桌面端操作；只在模块挂载期间生效
  window.addEventListener('keydown', (event) => {
    const key = event.key;
    const active = phase === 'active';
    if (phase === 'idle') {
      if (key === 'Enter' || key === ' ') {
        if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.bb-overlay')) return;
        event.preventDefault();
        startGame(mode);
      }
      return;
    }
    if (key === 'Escape' || key === 'p' || key === 'P') {
      if (phase === 'active') { event.preventDefault(); pauseGame(); }
      else if (phase === 'paused') { event.preventDefault(); resumeGame(); }
      else if (phase === 'confirm') { event.preventDefault(); cancelConfirm(); }
      return;
    }
    if (!active) return;
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
      event.preventDefault();
      actLeft();
    } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
      event.preventDefault();
      actRight();
    } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
      event.preventDefault();
      actDown();
    } else if (key === 'ArrowUp' || key === 'x' || key === 'X' || key === 'w' || key === 'W') {
      event.preventDefault();
      actRotate();
    } else if (key === ' ' || key === 'Enter') {
      event.preventDefault();
      actDrop();
    } else if (key === 'c' || key === 'C' || key === 'Shift') {
      event.preventDefault();
      actHold();
    }
  }, { signal });

  /* ---------------------------------------------------------------------
     HUD / 画布布局
     --------------------------------------------------------------------- */
  function syncHud() {
    const g = game;
    const score = g ? g.score : 0;
    const lines = g ? g.lines : 0;
    const level = g ? g.level : 1;
    const combo = g ? Math.max(0, g.combo) : 0;
    const energy = g ? g.energy : 0;
    const od = Boolean(g && g.overdriveActive);
    setText(els.score, pad(score, 6));
    setText(els.lines, pad(lines, 3));
    setText(els.level, pad(level, 2));
    setText(els.combo, pad(combo, 2));
    const energyPercent = od ? 100 : energy;
    if (els.energyFill) els.energyFill.style.width = `${energyPercent}%`;
    if (els.energy) els.energy.classList.toggle('is-overdrive', od);
    if (els.energyTrack) els.energyTrack.setAttribute('aria-valuenow', String(Math.round(energyPercent)));
    const warn = g && g.warning && phase !== 'idle' && phase !== 'over' ? g.warning : null;
    if (warn) {
      els.warning.hidden = false;
      const text = `WARNING // GARBAGE INBOUND<br><b>缺口第 ${warn.gap + 1} 列</b>`;
      if (els.warning.innerHTML !== text) els.warning.innerHTML = text;
    } else if (!els.warning.hidden) {
      els.warning.hidden = true;
    }
    if (els.lcd) {
      els.lcd.classList.toggle('is-warning', Boolean(warn));
      els.lcd.classList.toggle('is-overdrive', od);
    }
    if (els.banner) {
      const bannerOn = Boolean(g && g.overdriveActive && (phase === 'active' || phase === 'paused'));
      if (els.banner.hidden === bannerOn) els.banner.hidden = !bannerOn;
    }
    // 经典模式不显示 HOLD 键；异变模式按本块是否已使用切换可用 / 不可用外观
    const holdVisible = mode === 'overclock';
    if (els.holdBtn.hidden === holdVisible) els.holdBtn.hidden = !holdVisible;
    els.holdBtn.disabled = mode !== 'overclock' || phase !== 'active' || Boolean(g && g.holdUsed);
    els.holdBtn.setAttribute('aria-disabled', String(els.holdBtn.disabled));
    updatePreviews();
    lastOverdrive = od;
  }

  function getBoardMetrics() {
    const w = els.board._bbW || 0;
    const h = els.board._bbH || 0;
    return { w, h, cellW: w / core.COLS, cellH: h / core.ROWS };
  }

  function layoutCanvas(canvas, maxDpr = 2) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const cw = Math.max(1, Math.round(rect.width * dpr));
    const ch = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    canvas._bbDpr = dpr;
    canvas._bbCssW = rect.width;
    canvas._bbCssH = rect.height;
  }

  function layoutBoard() {
    const pf = els.playfield.getBoundingClientRect();
    const pw = Math.max(1, Math.floor(pf.width));
    const ph = Math.max(1, Math.floor(pf.height));
    let w = Math.min(pw, ph / 2);
    let h = w * 2;
    if (w < 1 || h < 1) return;
    els.board.style.width = `${w}px`;
    els.board.style.height = `${h}px`;
    els.board._bbW = w;
    els.board._bbH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    els.board.width = Math.max(1, Math.round(w * dpr));
    els.board.height = Math.max(1, Math.round(h * dpr));
    els.board._bbDpr = dpr;
  }

  function layoutCanvases() {
    layoutBoard();
    for (const canvas of [...els.next, els.holdCanvas]) {
      if (canvas.clientWidth > 0 && canvas.clientHeight > 0) layoutCanvas(canvas);
    }
    previewKey = '';
  }

  /* ---------------------------------------------------------------------
     Canvas 绘制：经典点阵 / 异变霓虹
     --------------------------------------------------------------------- */
  function drawClassicBlock(ctx, px, py, cw, ch, alpha = 1) {
    const margin = Math.max(0.7, cw * 0.06);
    const x0 = px + margin;
    const y0 = py + margin;
    const w = cw - margin * 2;
    const h = ch - margin * 2;
    const n = 4;
    const gap = Math.max(0.7, Math.min(cw, ch) * 0.085);
    const sw = Math.max(0.45, (w - gap * (n - 1)) / n);
    const sh = Math.max(0.45, (h - gap * (n - 1)) / n);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = CLASSIC_INK;
    for (let iy = 0; iy < n; iy++) {
      for (let ix = 0; ix < n; ix++) {
        ctx.fillRect(x0 + ix * (sw + gap), y0 + iy * (sh + gap), sw, sh);
      }
    }
    ctx.restore();
  }

  function drawVariantBlock(ctx, px, py, cw, ch, type, opts = {}) {
    const color = type === 'G' ? GARBAGE_COLOR : (core.COLORS[type] || '#E6FFFB');
    if (opts.ghost) {
      ctx.save();
      ctx.globalAlpha = 0.38;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, cw * 0.11);
      ctx.setLineDash([Math.max(2, cw * 0.22), Math.max(1.5, cw * 0.16)]);
      ctx.fillStyle = mixHex(color, '#050A14', 0.72);
      ctx.fillRect(px + 1.5, py + 1.5, cw - 3, ch - 3);
      ctx.strokeRect(px + 2, py + 2, cw - 4, ch - 4);
      ctx.restore();
      return;
    }
    const pad = Math.max(1, cw * 0.055);
    const x = px + pad;
    const y = py + pad;
    const w = cw - pad * 2;
    const h = ch - pad * 2;
    const hi = Math.max(1.5, Math.min(2.6, cw * 0.11));
    const alpha = opts.alpha ?? 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (type !== 'G') {
      ctx.shadowColor = color;
      ctx.shadowBlur = Math.min(8, cw * 0.28);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
      ctx.shadowBlur = 0;
      ctx.fillStyle = mixHex(color, '#FFFFFF', 0.48);
      ctx.fillRect(x, y, w, hi);
      ctx.fillRect(x, y, hi, h);
      ctx.fillStyle = mixHex(color, '#000000', 0.42);
      ctx.fillRect(x, y + h - hi, w, hi);
      ctx.fillRect(x + w - hi, y, hi, h);
      ctx.strokeStyle = mixHex(color, '#050A14', 0.28);
      ctx.lineWidth = Math.max(1, cw * 0.05);
      ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
    } else {
      ctx.fillStyle = '#151B27';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#FF5B82';
      ctx.lineWidth = Math.max(1.5, cw * 0.09);
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.fillStyle = 'rgba(255, 51, 102, 0.32)';
      const step = Math.max(3, cw * 0.2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      for (let off = -h; off < w + h; off += step * 2) {
        ctx.beginPath();
        ctx.moveTo(x + off, y + h);
        ctx.lineTo(x + off + h, y);
        ctx.lineTo(x + off + h + step, y);
        ctx.lineTo(x + off + step, y + h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#FF5B82';
      const notch = Math.max(2, cw * 0.16);
      ctx.fillRect(x + w / 2 - notch / 2, y + h / 2 - notch / 2, notch, notch);
    }
    ctx.restore();
  }

  function drawPlayfieldWall(ctx, w, h, cellW, variant) {
    const lw = Math.max(1.6, Math.min(2.8, cellW * 0.11));
    const inset = lw / 2 + 0.5;
    ctx.save();
    ctx.lineWidth = lw;
    ctx.strokeStyle = variant ? 'rgba(0, 245, 212, 0.82)' : 'rgba(26, 36, 27, 0.82)';
    if (variant) {
      ctx.shadowColor = 'rgba(0, 245, 212, 0.55)';
      ctx.shadowBlur = Math.max(4, cellW * 0.32);
    }
    ctx.strokeRect(inset, inset, Math.max(0, w - lw - 1), Math.max(0, h - lw - 1));
    ctx.shadowBlur = 0;
    if (variant) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.5)';
      const i2 = inset + 2.5;
      ctx.strokeRect(i2, i2, Math.max(0, w - lw - 6), Math.max(0, h - lw - 6));
    }
    ctx.restore();
  }

  function drawBoard(now) {
    const { w, h, cellW, cellH } = getBoardMetrics();
    if (!w || !h) return;
    const dpr = els.board._bbDpr || 1;
    const ctx = boardCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const variant = mode === 'overclock';
    const g = game;
    if (!g) {
      // 待机状态：在点阵 LCD 背后画一点砖块剪影，不抢弹层
      if (!variant) {
        const pattern = [['T', 1, 15], ['L', 4, 15], ['S', 7, 15], ['I', 1, 17], ['O', 5, 17], ['Z', 8, 17]];
        for (const [type, x, y] of pattern) {
          for (const [cx, cy] of core.SHAPES[type].states[0]) {
            drawClassicBlock(ctx, (x + cx) * cellW, (y + cy) * cellH, cellW, cellH, 0.22);
          }
        }
      }
      return;
    }

    // 异变模式：细网格底纹，帮助判断列
    if (variant) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.075)';
      ctx.lineWidth = 1;
      for (let x = 1; x < core.COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(Math.round(x * cellW) + 0.5, 0);
        ctx.lineTo(Math.round(x * cellW) + 0.5, h);
        ctx.stroke();
      }
      for (let y = 1; y < core.ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, Math.round(y * cellH) + 0.5);
        ctx.lineTo(w, Math.round(y * cellH) + 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 10×20 可玩区封闭墙面先画在方块下方，避免遮切贴墙方块；外侧余量由 CSS 斜纹标成不可玩暗区
    drawPlayfieldWall(ctx, w, h, cellW, variant);

    // 已锁定方块
    for (let y = 0; y < core.ROWS; y++) {
      for (let x = 0; x < core.COLS; x++) {
        const type = g.board[y][x];
        if (!type) continue;
        if (variant) drawVariantBlock(ctx, x * cellW, y * cellH, cellW, cellH, type);
        else drawClassicBlock(ctx, x * cellW, y * cellH, cellW, cellH, 1);
      }
    }

    // 幽灵落点（仅异变）
    if (variant && g.active && (phase === 'active' || phase === 'paused')) {
      const gy = core.ghostY(g);
      const dy = gy - g.active.y;
      if (dy > 0) {
        for (const [cx, cy] of core.getCells(g.active)) {
          const gx = cx;
          const gyy = cy + dy;
          if (gyy >= 0 && gyy < core.ROWS) {
            drawVariantBlock(ctx, gx * cellW, gyy * cellH, cellW, cellH, g.active.type, { ghost: true });
          }
        }
      }
    }

    // 当前活动方块
    if (g.active && phase !== 'over') {
      const cells = core.getCells(g.active);
      for (const [cx, cy] of cells) {
        if (cy < 0) continue;
        if (variant) drawVariantBlock(ctx, cx * cellW, cy * cellH, cellW, cellH, g.active.type);
        else drawClassicBlock(ctx, cx * cellW, cy * cellH, cellW, cellH, 1);
      }
      // 经典模式接地时保留纯像素硬边，不做发光/拖影
    }

    // 故障行预警：标出缺口列与底部红框
    if (variant && g.warning && phase !== 'over') {
      const gap = g.warning.gap;
      const pulse = reduced() ? 0.22 : 0.14 + 0.1 * (Math.sin(now / 90) * 0.5 + 0.5);
      ctx.save();
      ctx.fillStyle = `rgba(255, 51, 102, ${pulse})`;
      ctx.fillRect(gap * cellW, 0, cellW, h);
      ctx.strokeStyle = 'rgba(255, 91, 130, 0.9)';
      ctx.lineWidth = Math.max(1.5, cellW * 0.14);
      ctx.strokeRect(gap * cellW + 1, 1, cellW - 2, h - 2);
      ctx.fillStyle = '#FF3366';
      ctx.fillRect(gap * cellW, 0, cellW, Math.max(4, cellH * 0.34));
      ctx.restore();
    }

    // 消行动画（在行已被移除后的对应行位置做短促闪烁 / 白闪碎片）
    if (fx.clear && fx.clear.duration > 0) {
      const t = (now - fx.clear.start) / fx.clear.duration;
      if (t < 1) {
        ctx.save();
        if (!variant) {
          const on = Math.floor(t * 4) % 2 === 0;
          for (const row of fx.clear.rows) {
            const y = row * cellH;
            ctx.fillStyle = on ? 'rgba(26, 36, 27, 0.5)' : 'rgba(244, 247, 234, 0.42)';
            ctx.fillRect(0, y, w, cellH);
          }
        } else {
          const alpha = Math.max(0, 1 - t) * 0.75;
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
          for (const row of fx.clear.rows) ctx.fillRect(0, row * cellH, w, cellH);
        }
        ctx.restore();
      } else {
        fx.clear = null;
      }
    }

    // 硬降残影（异变）
    if (variant && fx.trail && fx.trail.duration > 0) {
      const t = (now - fx.trail.start) / fx.trail.duration;
      if (t < 1) {
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.42;
        for (const [cx, cy] of fx.trail.cells) {
          if (cy < 0) continue;
          const color = core.COLORS[fx.trail.type] || '#00F5D4';
          ctx.fillStyle = color;
          ctx.fillRect(cx * cellW + cellW * 0.1, cy * cellH + cellH * 0.1, cellW * 0.8, cellH * 0.8);
        }
        ctx.restore();
      } else {
        fx.trail = null;
      }
    }

    // 像素碎片粒子（异变）
    if (variant && fx.particles.length) {
      ctx.save();
      for (let i = fx.particles.length - 1; i >= 0; i--) {
        const p = fx.particles[i];
        const t = (now - p.bornAt) / p.life;
        if (t >= 1) { fx.particles.splice(i, 1); continue; }
        const px = (p.x + p.vx * t) * cellW;
        const py = (p.y + p.vy * t + 0.9 * t * t) * cellH;
        const size = Math.max(1.5, p.size * (cellW / 11));
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = p.color;
        ctx.fillRect(px - size / 2, py - size / 2, size, size);
      }
      ctx.restore();
    }

    // 进入 OVERDRIVE 的 RGB 撕裂白闪
    if (variant && !reduced() && now < fx.odFlashUntil) {
      const left = Math.max(0, (fx.odFlashUntil - now) / 240);
      ctx.save();
      ctx.globalAlpha = left * 0.65;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = left * 0.5;
      ctx.fillStyle = '#FF3366';
      ctx.fillRect(w * 0.08, h * 0.22, w * 0.78, Math.max(2, cellH * 0.4));
      ctx.fillStyle = '#00F5D4';
      ctx.fillRect(w * 0.2, h * 0.56, w * 0.7, Math.max(2, cellH * 0.34));
      ctx.restore();
    }

  }

  function drawMini(canvas, type) {
    if (!canvas) return;
    const ctx = miniCtx.get(canvas);
    if (!ctx) return;
    const rw = canvas._bbCssW || 0;
    const rh = canvas._bbCssH || 0;
    const dpr = canvas._bbDpr || 1;
    if (rw < 1 || rh < 1) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rw, rh);
    if (!type) return;
    const cells = core.SHAPES[type].states[0];
    let minX = 99, maxX = -1, minY = 99, maxY = -1;
    for (const [x, y] of cells) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const cell = Math.min(rw / (bw + 0.8), rh / (bh + 0.8));
    const offX = (rw - bw * cell) / 2 - minX * cell;
    const offY = (rh - bh * cell) / 2 - minY * cell;
    for (const [x, y] of cells) {
      const px = offX + x * cell;
      const py = offY + y * cell;
      if (mode === 'classic') drawClassicBlock(ctx, px, py, cell, cell, 0.95);
      else drawVariantBlock(ctx, px, py, cell, cell, type);
    }
  }

  function updatePreviews() {
    const g = game;
    const nextTypes = g ? [g.queue[0] || null, mode === 'overclock' ? g.queue[1] || null : null, mode === 'overclock' ? g.queue[2] || null : null] : [null, null, null];
    const holdType = g && mode === 'overclock' ? g.hold : null;
    const key = `${mode}|${nextTypes.join(',')}|${holdType || '-'}`;
    if (key === previewKey) return;
    previewKey = key;
    for (let i = 0; i < 3; i++) drawMini(els.next[i], nextTypes[i]);
    drawMini(els.holdCanvas, holdType);
  }

  function render(now = performance.now()) {
    drawBoard(now);
    updatePreviews();
    syncHudLight();
  }

  // render 循环里只刷新轻量 HUD，避免重复写预览
  function syncHudLight() {
    const g = game;
    setText(els.score, pad(g ? g.score : 0, 6));
    setText(els.lines, pad(g ? g.lines : 0, 3));
    setText(els.level, pad(g ? g.level : 1, 2));
    setText(els.combo, pad(g ? Math.max(0, g.combo) : 0, 2));
    const od = Boolean(g && g.overdriveActive);
    const energyPercent = od ? 100 : (g ? g.energy : 0);
    if (els.energyFill) els.energyFill.style.width = `${energyPercent}%`;
    if (els.energy) els.energy.classList.toggle('is-overdrive', od);
    if (els.energyTrack) els.energyTrack.setAttribute('aria-valuenow', String(Math.round(energyPercent)));
    if (els.lcd) {
      els.lcd.classList.toggle('is-overdrive', od);
      els.lcd.classList.toggle('is-warning', Boolean(g && g.warning));
    }
    const warn = g && g.warning && (phase === 'active' || phase === 'paused' || phase === 'confirm') ? g.warning : null;
    if (warn) {
      els.warning.hidden = false;
      const text = `WARNING // GARBAGE INBOUND<br><b>缺口第 ${warn.gap + 1} 列</b>`;
      if (els.warning.innerHTML !== text) els.warning.innerHTML = text;
    } else if (!els.warning.hidden) {
      els.warning.hidden = true;
    }
    if (els.banner) {
      const bannerOn = Boolean(g && g.overdriveActive && (phase === 'active' || phase === 'paused'));
      if (els.banner.hidden === bannerOn) els.banner.hidden = !bannerOn;
    }
    const holdVisible = mode === 'overclock';
    if (els.holdBtn.hidden === holdVisible) els.holdBtn.hidden = !holdVisible;
    const holdDisabled = mode !== 'overclock' || phase !== 'active' || Boolean(g && g.holdUsed);
    if (els.holdBtn.disabled !== holdDisabled) els.holdBtn.disabled = holdDisabled;
    els.holdBtn.setAttribute('aria-disabled', String(holdDisabled));
  }

  /* ---------------------------------------------------------------------
     主循环
     --------------------------------------------------------------------- */
  function frame(ts) {
    rafId = 0;
    if (phase !== 'active' || !autoClock) return;
    if (!lastTs) lastTs = ts;
    let dt = ts - lastTs;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 80);
    lastTs = ts;
    if (game && game.status === 'active') core.tick(game, dt);
    drainGameEvents(ts);
    if (phase !== 'active') return;
    render(ts);
    rafId = requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------------
     尺寸监听
     --------------------------------------------------------------------- */
  function scheduleLayout() {
    layoutCanvases();
    render(performance.now());
  }
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      const lcdRect = els.lcd.getBoundingClientRect();
      const key = `${Math.round(lcdRect.width)}x${Math.round(lcdRect.height)}`;
      if (key === `${lastW}x${lastH}`) return;
      lastW = Math.round(lcdRect.width);
      lastH = Math.round(lcdRect.height);
      scheduleLayout();
    });
    resizeObserver.observe(els.lcd);
  }
  window.addEventListener('resize', scheduleLayout, { signal });
  window.addEventListener('orientationchange', scheduleLayout, { signal });

  /* ---------------------------------------------------------------------
     初始化：待机弹层 + 首次尺寸测量
     --------------------------------------------------------------------- */
  updateModeUi();
  showOverlay('idle');
  syncHud();
  requestAnimationFrame(() => {
    layoutCanvases();
    render(performance.now());
  });

  /* ---------------------------------------------------------------------
     调试接口（测试 / 自动化验收使用；cleanup 时删除）
     --------------------------------------------------------------------- */
  const debug = {
    snapshot() {
      const g = game;
      return {
        phase,
        mode,
        store: { ...store },
        newBest,
        game: g ? {
          status: g.status,
          score: g.score,
          lines: g.lines,
          level: g.level,
          combo: g.combo,
          energy: g.energy,
          overdriveActive: g.overdriveActive,
          overdriveRemaining: g.overdriveRemaining,
          garbageRows: g.garbageRows,
          stats: JSON.parse(JSON.stringify(g.stats)),
          hold: g.hold,
          holdUsed: g.holdUsed,
          queue: g.queue.slice(0, 4),
          warning: g.warning ? { ...g.warning } : null,
          active: g.active ? { ...g.active } : null,
          board: g.board.map((row) => row.map((c) => c || '.')),
          ghostY: core.ghostY(g)
        } : null,
        overlay: els.overlay.dataset.bbView,
        fx: {
          clear: Boolean(fx.clear),
          particles: fx.particles.length,
          trail: Boolean(fx.trail)
        }
      };
    },
    start(modeName) { startGame(modeName || mode); return debug.snapshot(); },
    pause() { pauseGame(); return debug.snapshot(); },
    resume() { resumeGame(); return debug.snapshot(); },
    restart() { startGame(mode); return debug.snapshot(); },
    toIdle() { toIdle(); return debug.snapshot(); },
    setMode(modeName) { if (phase === 'idle' || phase === 'over') { mode = modeName === 'overclock' ? 'overclock' : 'classic'; store.mode = mode; writeStore(store); updateModeUi(); showOverlay('idle'); layoutCanvases(); render(performance.now()); } return debug.snapshot(); },
    freeze() { autoClock = false; stopLoop(); return debug.snapshot(); },
    unfreeze() { autoClock = true; if (phase === 'active') startLoop(); return debug.snapshot(); },
    advance(ms) {
      if (!game || game.status !== 'active' || phase !== 'active') return debug.snapshot();
      let remaining = Math.max(0, Number(ms) || 0);
      let guard = 0;
      while (remaining > 0 && guard < 2000 && game.status === 'active' && phase === 'active') {
        const step = Math.min(16, remaining);
        core.tick(game, step);
        drainGameEvents(performance.now());
        remaining -= step;
        guard += 1;
      }
      if (phase === 'active') render(performance.now());
      return debug.snapshot();
    },
    move(dx) { if (dx < 0) actLeft(); else if (dx > 0) actRight(); return debug.snapshot(); },
    left: actLeft,
    right: actRight,
    down: actDown,
    rotate: actRotate,
    drop() { actDrop(); return debug.snapshot(); },
    hold() { actHold(); return debug.snapshot(); },
    softDropSteps(n = 1) {
      for (let i = 0; i < n; i++) actDown();
      return debug.snapshot();
    },
    forceQueue(types) {
      if (!game) return null;
      core.__test__.forceQueue(game, types);
      previewKey = '';
      render(performance.now());
      return debug.snapshot();
    },
    setActive(type, opts = {}) {
      if (!game) return null;
      core.__test__.setActive(game, type, opts);
      game.lockTimer = 0;
      game.lockResets = 0;
      render(performance.now());
      return debug.snapshot();
    },
    setBoard(rows) {
      if (!game) return null;
      core.__test__.setBoard(game, rows);
      render(performance.now());
      return debug.snapshot();
    },
    simulateClear(count, garbageCleared = 0) {
      if (!game) return null;
      core.__test__.simulateClear(game, count, garbageCleared);
      drainGameEvents(performance.now());
      syncHud();
      render(performance.now());
      return debug.snapshot();
    },
    async snapshotAsync() { return debug.snapshot(); },
    getOverlayText() { return els.overlay.textContent.replace(/\s+/g, ' ').trim(); },
    isInProgress() { return cleanup.isInProgress(); },
    triggerAction(action) {
      const btn = els.overlay.querySelector(`[data-bb-action="${action}"]`);
      if (btn) btn.click();
      return debug.snapshot();
    }
  };
  window.__brickBlocksDebug = debug;

  /* ---------------------------------------------------------------------
     清理
     --------------------------------------------------------------------- */
  function cleanup() {
    stopLoop();
    controller.abort();
    clearTimers();
    if (resizeObserver) { resizeObserver.disconnect(); resizeObserver = null; }
    if (fx.shakeTimer) { window.clearTimeout(fx.shakeTimer); timers.delete(fx.shakeTimer); }
    if (bannerHideTimer) { window.clearTimeout(bannerHideTimer); timers.delete(bannerHideTimer); }
    fx.particles = [];
    fx.clear = null;
    fx.trail = null;
    audio.destroy();
    if (window.__brickBlocksDebug === debug) {
      try { delete window.__brickBlocksDebug; } catch (e) { window.__brickBlocksDebug = undefined; }
    }
  }
  cleanup.isInProgress = () => phase === 'active' || phase === 'paused' || phase === 'confirm';
  return cleanup;
}

export const __test__ = {
  sanitizeStore,
  STORAGE_KEY
};
