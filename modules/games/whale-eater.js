/**
 * 鲸吞万物 WHALE_EATER.EXE — 小游戏模块
 * 赛博深海吞噬终端：单指拖动大肥鱼吞噬桌面垃圾与报错弹窗，
 * 像素大肥鱼 → 霓虹幼鲸 → 机械利维坦 → 赛博鲲，最终吞掉屏幕边缘。
 * 纯本地 Canvas 2D + Web Audio 合成，无外部素材、无框架。
 */
import { readJSON, writeJSON } from '../../shared/storage.js';
import {
  C, STAGES, FINAL_MASS, MASS_THRESHOLDS, ITEM_DEFS, ICONS,
  drawHero, drawItem
} from './whale-eater-art.js';

export const id = 'whale-eater';
export const title = '鲸吞万物';
export const status = 'available';

const STORAGE_KEY = 'mod-whale-eater-v1';
const STAGE_RADII = [15, 23, 33, 44];
const EDGE_COUNT = 8;
const OVERLOAD_MS = 1200;
const EVOLVE_MS = 420;
const SPAWN_BASE = 0.46;
const MAX_ITEMS_MOBILE = 22;
const MAX_ITEMS_DESKTOP = 28;
const PARTICLES_MOBILE = 80;
const PARTICLES_DESKTOP = 120;
const MAX_FLOATS = 12;
const TURN_THRESHOLD = 6;          // 水平目标差超过 6×scale 才考虑掉头
const TURN_DELAY = 0.085;          // 超过阈值后保持 85ms 才翻转，抑制左右抖动
const TURN_ANIM_TIME = 0.12;       // 掉头压扁回弹时长
const MAX_PITCH = (8 * Math.PI) / 180; // 俯仰上限 ±8°
const PITCH_TAU = 0.11;            // 俯仰缓动时间常数
const MAX_FEED = 3;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function rand(a, b) { return a + Math.random() * (b - a); }
function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
}

function loadStore() {
  const raw = readJSON(STORAGE_KEY, null);
  const data = raw && typeof raw === 'object' ? raw : {};
  return {
    bestMass: Number.isFinite(data.bestMass) ? Math.max(0, Math.floor(data.bestMass)) : 0,
    bestStage: Number.isFinite(data.bestStage) ? clamp(Math.floor(data.bestStage), 0, 3) : 0,
    sound: data.sound !== false,
    vibrate: data.vibrate !== false,
    evolutions: Array.isArray(data.evolutions) ? data.evolutions.filter((x) => typeof x === 'string') : []
  };
}

function buildTemplate() {
  const segs = STAGES.map((s, i) => `
    <div class="mod-we-seg" data-seg="${i}" data-status="pending">
      <span class="mod-we-seg-fill" data-seg-fill="${i}"></span>
      <span class="mod-we-seg-label">${s.short}</span>
    </div>`).join('');
  return `
  <section class="mod-whale-eater" data-state="idle" data-stage="0" aria-label="鲸吞万物">
    <header class="mod-we-hud">
      <div class="mod-we-brandrow">
        <div class="mod-we-brand">
          <span class="mod-we-logo" aria-hidden="true">▣</span>
          <div class="mod-we-brandtext">
            <strong class="mod-we-title">WHALE_EATER.EXE</strong>
            <span class="mod-we-sub">DEEP_SWALLOW // ARCADE_011</span>
          </div>
        </div>
        <div class="mod-we-keys">
          <button class="mod-we-iconbtn" id="mod-we-pause" type="button" aria-label="暂停" aria-pressed="false">${ICONS.pause}</button>
          <button class="mod-we-iconbtn" id="mod-we-sound" type="button" aria-label="音效" aria-pressed="true"><span class="mod-we-ico-on">${ICONS.soundOn}</span><span class="mod-we-ico-off">${ICONS.soundOff}</span></button>
          <button class="mod-we-iconbtn" id="mod-we-vibrate" type="button" aria-label="震动" aria-pressed="true"><span class="mod-we-ico-on">${ICONS.vibrateOn}</span><span class="mod-we-ico-off">${ICONS.vibrateOff}</span></button>
        </div>
      </div>
      <div class="mod-we-statsrow">
        <div class="mod-we-stat"><span class="mod-we-label">MASS</span><b class="mod-we-mass" id="mod-we-mass">000</b></div>
        <div class="mod-we-stat mod-we-stat--stage"><span class="mod-we-label">EVO</span><b class="mod-we-stageval" id="mod-we-stage">像素大肥鱼</b></div>
        <div class="mod-we-stat mod-we-stat--best"><span class="mod-we-label">BEST</span><b class="mod-we-best" id="mod-we-best">000</b></div>
        <div class="mod-we-evo" id="mod-we-evo" role="progressbar" aria-label="进化进度" aria-valuemin="0" aria-valuemax="${FINAL_MASS}" aria-valuenow="0">${segs}</div>
      </div>
    </header>

    <div class="mod-we-stagewrap">
      <div class="mod-we-stage" id="mod-we-stage-box">
        <canvas id="mod-we-canvas" class="mod-we-canvas" width="360" height="480" aria-label="鲸吞万物游戏舞台"></canvas>
        <div class="mod-we-scan" aria-hidden="true"></div>
        <div class="mod-we-corners" aria-hidden="true"></div>
        <div class="mod-we-feed" id="mod-we-feed" aria-live="off"></div>

        <div class="mod-we-standby" id="mod-we-standby">
          <p class="mod-we-standby-kicker">SYSTEM_READY // DEEP_SWALLOW</p>
          <div class="mod-we-standby-bottom">
            <p class="mod-we-standby-best">BEST <b id="mod-we-standby-best">000</b> // 最高形态 <span id="mod-we-standby-stage">像素大肥鱼</span></p>
            <button class="mod-we-btn mod-we-btn--primary mod-we-btn--start" id="mod-we-start" type="button">启动吞噬</button>
          </div>
        </div>

        <div class="mod-we-overload" id="mod-we-overload" hidden aria-hidden="true">
          <div class="mod-we-overload-rows" id="mod-we-overload-rows"></div>
          <div class="mod-we-tear" aria-hidden="true"></div>
          <div class="mod-we-flash" aria-hidden="true"></div>
          <div class="mod-we-stamp" id="mod-we-stamp">
            <span class="mod-we-stamp-kicker">EVOLVED //</span>
            <b class="mod-we-stamp-name" id="mod-we-stamp-name">MECH_LEVIATHAN</b>
          </div>
        </div>
      </div>
      <p class="mod-we-hint" id="mod-we-hint"><span class="mod-we-hint-dot" aria-hidden="true"></span>单指拖动 · 吞噬一切</p>
    </div>

    <dialog class="mod-we-dialog" id="mod-we-pause-dialog" aria-labelledby="mod-we-pause-title">
      <div class="mod-we-dialog-card">
        <p class="mod-we-dialog-kicker">PAUSED // DEEP_SWALLOW</p>
        <h2 class="mod-we-dialog-title" id="mod-we-pause-title">吞噬暂停</h2>
        <p class="mod-we-dialog-copy">继续回到深海，或放弃当前质量重新开始。</p>
        <div class="mod-we-dialog-actions">
          <button class="mod-we-btn mod-we-btn--primary" id="mod-we-resume" type="button">继续吞噬</button>
          <button class="mod-we-btn mod-we-btn--ghost" id="mod-we-pause-restart" type="button">重新开始</button>
        </div>
      </div>
    </dialog>

    <dialog class="mod-we-dialog" id="mod-we-restart-dialog" aria-labelledby="mod-we-restart-title">
      <div class="mod-we-dialog-card">
        <p class="mod-we-dialog-kicker">RESTART // CONFIRM</p>
        <h2 class="mod-we-dialog-title" id="mod-we-restart-title">重新开始吞噬？</h2>
        <p class="mod-we-dialog-copy">当前质量与形态进度会清零，最高纪录保留。</p>
        <div class="mod-we-dialog-actions">
          <button class="mod-we-btn mod-we-btn--ghost" id="mod-we-restart-cancel" type="button">继续本局</button>
          <button class="mod-we-btn mod-we-btn--warning" id="mod-we-restart-confirm" type="button">重新开始</button>
        </div>
      </div>
    </dialog>

    <dialog class="mod-we-dialog" id="mod-we-result-dialog" aria-labelledby="mod-we-result-title">
      <div class="mod-we-dialog-card">
        <p class="mod-we-dialog-kicker">EDGE_CONSUMED // 100%</p>
        <h2 class="mod-we-dialog-title" id="mod-we-result-title">屏幕已被吞尽</h2>
        <dl class="mod-we-result-stats">
          <div><dt>最大质量</dt><dd id="mod-we-result-mass">0</dd></div>
          <div><dt>最终形态</dt><dd id="mod-we-result-stage">赛博鲲</dd></div>
          <div><dt>用时</dt><dd id="mod-we-result-time">0.0s</dd></div>
        </dl>
        <p class="mod-we-dialog-copy">深渊数据流已归你所有，最高纪录已更新到本机。</p>
        <div class="mod-we-dialog-actions">
          <button class="mod-we-btn mod-we-btn--primary" id="mod-we-again" type="button">再吞一局</button>
          <button class="mod-we-btn mod-we-btn--ghost" id="mod-we-to-standby" type="button">返回待机</button>
        </div>
      </div>
    </dialog>
  </section>`;
}

export function mount(container) {
  container.innerHTML = buildTemplate();
  const root = container.querySelector('.mod-whale-eater');
  const $ = (sel) => root.querySelector(sel);
  const canvas = $('#mod-we-canvas');
  const ctx = canvas.getContext('2d');
  const stageBox = $('#mod-we-stage-box');
  const els = {
    mass: $('#mod-we-mass'), best: $('#mod-we-best'), stage: $('#mod-we-stage'), evo: $('#mod-we-evo'),
    pause: $('#mod-we-pause'), sound: $('#mod-we-sound'), vibrate: $('#mod-we-vibrate'),
    start: $('#mod-we-start'), standby: $('#mod-we-standby'),
    standbyBest: $('#mod-we-standby-best'), standbyStage: $('#mod-we-standby-stage'),
    hint: $('#mod-we-hint'), feed: $('#mod-we-feed'),
    overload: $('#mod-we-overload'), overloadRows: $('#mod-we-overload-rows'),
    stamp: $('#mod-we-stamp'), stampName: $('#mod-we-stamp-name'),
    pauseDialog: $('#mod-we-pause-dialog'), resume: $('#mod-we-resume'), pauseRestart: $('#mod-we-pause-restart'),
    restartDialog: $('#mod-we-restart-dialog'), restartCancel: $('#mod-we-restart-cancel'), restartConfirm: $('#mod-we-restart-confirm'),
    resultDialog: $('#mod-we-result-dialog'), resultMass: $('#mod-we-result-mass'), resultStage: $('#mod-we-result-stage'), resultTime: $('#mod-we-result-time'),
    again: $('#mod-we-again'), toStandby: $('#mod-we-to-standby')
  };
  const controller = new AbortController();
  const { signal } = controller;
  const timers = new Set();
  const reducedMotion = prefersReducedMotion();
  const store = loadStore();
  const compact = window.matchMedia('(max-width: 420px), (max-height: 620px)').matches;

  let soundOn = store.sound;
  let vibrateOn = store.vibrate;
  const evolutions = new Set(store.evolutions);
  let bestMass = store.bestMass;
  let bestStage = store.bestStage;

  let state = 'idle';
  let stageIndex = 0;
  let mass = 0;
  let elapsed = 0;
  let animTime = 0;
  let disposed = false;
  let viewW = 360;
  let viewH = 480;
  let dpr = 1;
  let scale = 1;
  let hintDismissed = false;
  let invuln = 0;
  let flashHit = 0;

  const player = { x: 180, y: 240, tx: 180, ty: 240, r: 15, vx: 0, vy: 0 };
  let facing = 1;
  let facingPending = 0;
  let facingPendingAt = 0;
  let turnAnim = 0;
  let pitch = 0;
  let items = [];
  let particles = [];
  let floats = [];
  let feedLines = [];
  let shockwaves = [];
  let spawnTimer = 0;
  let entitySeq = 0;
  let rafId = 0;
  let idleRafId = 0;
  let lastTs = 0;
  let idleLast = 0;
  let idleTime = 0;
  let cinematic = null;
  let edgePhase = false;
  let edges = [];
  let dragging = false;
  let pointerId = null;
  let pointer = { x: 0, y: 0 };
  let pointerV = { x: 0, y: 0 };
  let pointerLast = { x: 0, y: 0, t: 0, active: false };
  let resizeObserver = null;
  let resizeFrame = 0;
  let feedSeq = 0;

  /* ---------------- 音频（Web Audio 合成） ---------------- */
  const audio = {
    ctx: null,
    master: null,
    ensure() {
      if (!soundOn) return null;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = 0.32;
          this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      } catch (e) { return null; }
    },
    tone(freq, dur, type = 'square', vol = 0.16, slideTo = 0, delay = 0) {
      if (!soundOn) return;
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freq), now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    },
    cue(name) {
      if (!soundOn) return;
      if (name === 'bubble') this.tone(520, 0.07, 'sine', 0.1, 820);
      else if (name === 'eat') {
        const base = [420, 320, 240, 170][stageIndex];
        this.tone(base, 0.1, 'triangle', 0.17, base * 0.55);
      } else if (name === 'error') { this.tone(140, 0.12, 'sawtooth', 0.16, 90); this.tone(180, 0.08, 'square', 0.1, 120, 0.05); }
      else if (name === 'hit') { this.tone(90, 0.18, 'sawtooth', 0.2, 55); }
      else if (name === 'evolve') { this.tone(180, 0.4, 'triangle', 0.18, 720); this.tone(360, 0.34, 'square', 0.08, 1080, 0.08); }
      else if (name === 'overload') {
        this.tone(65, 0.9, 'sawtooth', 0.2, 50);
        this.tone(220, 0.16, 'square', 0.12, 300, 0.05);
        this.tone(220, 0.16, 'square', 0.12, 300, 0.3);
        this.tone(220, 0.16, 'square', 0.12, 300, 0.55);
      } else if (name === 'edge') this.tone(680, 0.09, 'square', 0.12, 420);
      else if (name === 'finish') { this.tone(392, 0.18, 'square', 0.14); this.tone(523, 0.18, 'square', 0.14, 0, 0.14); this.tone(659, 0.36, 'square', 0.16, 0, 0.28); }
      else if (name === 'tick') this.tone(880, 0.04, 'square', 0.06);
    },
    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
    destroy() {
      if (this.ctx) { try { this.ctx.close(); } catch (e) {} this.ctx = null; this.master = null; }
    }
  };

  function vibrate(pattern) {
    if (!vibrateOn || reducedMotion) return;
    try {
      if (!navigator.vibrate) return;
      if (navigator.userActivation && navigator.userActivation.hasBeenActive === false) return;
      navigator.vibrate(pattern);
    } catch (e) {}
  }

  function saveStore() {
    writeJSON(STORAGE_KEY, {
      bestMass, bestStage, sound: soundOn, vibrate: vibrateOn, evolutions: [...evolutions]
    });
  }

  /* ---------------- 画布尺寸 / 布局 ---------------- */
  function resizeCanvas() {
    const rect = stageBox.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width));
    const h = Math.max(120, Math.round(rect.height));
    viewW = w;
    viewH = h;
    dpr = Math.min(2, Math.max(1, Math.round(window.devicePixelRatio || 1)));
    scale = clamp(Math.min(w, h) / 360, 0.72, 1.6);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    player.x = clamp(player.x, player.r, w - player.r);
    player.y = clamp(player.y, player.r, h - player.r);
    if (!dragging) {
      player.tx = clamp(player.tx, player.r, w - player.r);
      player.ty = clamp(player.ty, player.r, h - player.r);
    }
    if (state === 'idle') drawIdleScene();
    else render();
  }

  function scheduleResize() {
    if (resizeFrame) return;
    resizeFrame = window.requestAnimationFrame(() => {
      resizeFrame = 0;
      if (disposed) return;
      resizeCanvas();
    });
  }

  /* ---------------- 状态与 HUD ---------------- */
  function stageForMass(value) {
    let idx = 0;
    for (let i = 0; i < STAGES.length; i += 1) if (value >= STAGES[i].threshold) idx = i;
    return idx;
  }

  function setState(next) {
    state = next;
    root.dataset.state = next;
  }

  function updateHud() {
    const shownMass = Math.floor(mass);
    els.mass.textContent = String(shownMass).padStart(3, '0');
    els.best.textContent = String(Math.floor(bestMass)).padStart(3, '0');
    els.stage.textContent = STAGES[stageIndex].name;
    els.standbyBest.textContent = String(Math.floor(bestMass)).padStart(3, '0');
    els.standbyStage.textContent = STAGES[bestStage].name;
    root.dataset.stage = String(stageIndex);
    root.dataset.mass = String(shownMass);
    if (els.evo) {
      els.evo.setAttribute('aria-valuenow', String(Math.min(FINAL_MASS, Math.round(mass))));
      els.evo.setAttribute('aria-valuetext', `质量 ${shownMass}，形态 ${STAGES[stageIndex].name}`);
      els.evo.querySelectorAll('.mod-we-seg').forEach((seg) => {
        const i = Number(seg.dataset.seg);
        const fill = seg.querySelector('.mod-we-seg-fill');
        let ratio = 0;
        if (i < stageIndex) ratio = 1;
        else if (i === stageIndex) {
          if (i === STAGES.length - 1) ratio = 1;
          else {
            const from = MASS_THRESHOLDS[i];
            const to = MASS_THRESHOLDS[i + 1];
            ratio = clamp((mass - from) / (to - from), 0.08, 1);
          }
        }
        fill.style.width = `${Math.round(ratio * 100)}%`;
        seg.dataset.status = i < stageIndex ? 'done' : i === stageIndex ? 'current' : 'pending';
      });
    }
  }

  function pushFeed(code, gain) {
    feedLines.push({ id: ++feedSeq, code, gain });
    if (compact) feedLines = feedLines.slice(-1);
    else if (feedLines.length > MAX_FEED) feedLines = feedLines.slice(-MAX_FEED);
    renderFeed();
    feedLines.forEach((line) => {
      if (line.expire) window.clearTimeout(line.expire);
      line.expire = window.setTimeout(() => {
        timers.delete(line.expire);
        feedLines = feedLines.filter((item) => item.id !== line.id);
        renderFeed();
      }, 1400);
      timers.add(line.expire);
    });
  }

  function renderFeed() {
    els.feed.replaceChildren();
    feedLines.forEach((line) => {
      const p = document.createElement('p');
      p.className = 'mod-we-feed-line';
      p.textContent = `▸ ${line.code}${line.gain !== null && line.gain !== undefined ? ` +${line.gain}` : ''}`;
      els.feed.appendChild(p);
    });
  }

  function setOverloadRows() {
    els.overloadRows.replaceChildren();
    const rows = reducedMotion ? 1 : 8;
    for (let i = 0; i < rows; i += 1) {
      const row = document.createElement('span');
      row.className = 'mod-we-overload-row';
      row.textContent = 'OVERLOAD '.repeat(4);
      row.style.setProperty('--row', String(i));
      els.overloadRows.appendChild(row);
    }
  }

  /* ---------------- 特效对象池 ---------------- */
  function isCompactField() { return viewW <= 520 || viewH < 420; }
  function maxParticles() { return isCompactField() ? PARTICLES_MOBILE : PARTICLES_DESKTOP; }

  function spawnAbsorb(x, y, count, color) {
    const limit = maxParticles();
    const n = reducedMotion ? Math.ceil(count / 2) : count;
    for (let i = 0; i < n; i += 1) {
      if (particles.length >= limit) particles.shift();
      const a = Math.random() * Math.PI * 2;
      const d = rand(4, 14) * scale;
      particles.push({
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d,
        target: true, life: 0.22, max: 0.22, size: Math.max(2, Math.round(3 * scale)), color: color || C.cyan
      });
    }
  }

  function spawnBurst(x, y, count, palette) {
    const limit = maxParticles();
    const n = reducedMotion ? Math.ceil(count / 2) : count;
    for (let i = 0; i < n; i += 1) {
      if (particles.length >= limit) particles.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = rand(40, 130) * scale;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        target: false, life: 0.38, max: 0.38, size: Math.max(2, Math.round(3 * scale)),
        color: pick(palette || [C.cyan, C.yellow, C.cyanLight])
      });
    }
  }

  function pushFloat(x, y, text, color) {
    if (floats.length >= MAX_FLOATS) floats.shift();
    floats.push({ x, y, text, color: color || C.yellow, life: 0.42, max: 0.42 });
  }

  function pushShockwave(x, y) {
    if (shockwaves.length >= 4) shockwaves.shift();
    shockwaves.push({ x, y, r: 8 * scale, max: 190 * scale, life: 0.42, maxLife: 0.42 });
  }

  /* ---------------- 生成与吞噬物 ---------------- */
  function edgeSpawn(type) {
    const def = ITEM_DEFS[type];
    const r = Math.max(5, def.r * scale * rand(0.85, 1.05));
    const side = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (side === 0) { x = rand(0, viewW); y = -r - 6; }
    else if (side === 1) { x = viewW + r + 6; y = rand(0, viewH); }
    else if (side === 2) { x = rand(0, viewW); y = viewH + r + 6; }
    else { x = -r - 6; y = rand(0, viewH); }
    const angle = Math.atan2(viewH / 2 - y, viewW / 2 - x) + rand(-0.35, 0.35);
    const speed = (type === 'asteroid' ? rand(30, 48) : rand(11, 24)) * scale;
    return {
      id: ++entitySeq, type, x, y, r,
      vx: Math.cos(angle) * speed + (type === 'asteroid' ? rand(-18, 18) * scale : 0),
      vy: Math.sin(angle) * speed,
      born: animTime, seed: Math.random() * 6.28, hazard: type === 'hazard'
    };
  }

  function pickSpawnType() {
    const roll = Math.random();
    if (roll < 0.34) return 'bubble';
    if (roll < 0.58) return pick(['keycap', 'keyboard', 'badge', 'thermos', 'saltfish']);
    if (roll < 0.8) return pick(['errorwin', 'sign404', 'floppy', 'folder', 'gear', 'power']);
    if (roll < 0.92) return 'asteroid';
    return stageIndex >= 1 ? 'hazard' : 'bubble';
  }

  function spawnItem(forceType) {
    const maxItems = isCompactField() ? MAX_ITEMS_MOBILE : MAX_ITEMS_DESKTOP;
    if (!forceType && items.length >= maxItems) return null;
    const type = forceType || pickSpawnType();
    const item = edgeSpawn(type);
    items.push(item);
    return item;
  }

  function eatItem(index) {
    const item = items[index];
    const def = ITEM_DEFS[item.type];
    items.splice(index, 1);
    spawnAbsorb(item.x, item.y, item.type === 'errorwin' ? 7 : 5, item.type === 'errorwin' ? C.red : C.cyan);
    spawnBurst(player.x, player.y, 3, [C.cyan, C.cyanLight]);
    pushFloat(item.x, item.y, `+${def.mass}`, C.yellow);
    pushFeed(def.code, def.mass);
    audio.cue(item.type === 'bubble' ? 'bubble' : item.type === 'errorwin' ? 'error' : 'eat');
    vibrate(12);
    addMass(def.mass);
  }

  function addMass(amount) {
    if (amount <= 0) return;
    mass += amount;
    const next = stageForMass(mass);
    if (next > stageIndex) {
      mass = Math.max(mass, Math.min(FINAL_MASS, STAGES[next].threshold));
      advanceToStage(next);
    }
    updateHud();
  }

  function advanceToStage(next) {
    stageIndex = next;
    evolutions.add(STAGES[next].key);
    saveStore();
    updateHud();
    const overload = next >= 2;
    cinematic = {
      kind: overload ? 'overload' : 'evolve',
      until: performance.now() + (overload ? OVERLOAD_MS : EVOLVE_MS),
      stage: next
    };
    root.dataset.cinematic = overload ? 'overload' : 'evolve';
    root.classList.toggle('is-overload', overload);
    root.classList.toggle('is-evolve', !overload);
    if (overload) {
      els.stampName.textContent = STAGES[next].code;
      els.stamp.querySelector('.mod-we-stamp-kicker').textContent = next === 2 ? 'EVOLVED //' : 'ASCENDED //';
      setOverloadRows();
      els.overload.hidden = false;
      els.overload.classList.remove('is-end');
      audio.cue('overload');
      vibrate([30, 40, 60]);
    } else {
      audio.cue('evolve');
      vibrate([20, 30]);
    }
    pushShockwave(player.x, player.y);
    if (!overload) pushFloat(player.x, player.y - player.r - 14, `EVOLVED // ${STAGES[next].code}`, C.cyan);
    if (next === STAGES.length - 1) initEdges();
  }

  function endCinematic() {
    const wasOverload = cinematic && cinematic.kind === 'overload';
    cinematic = null;
    delete root.dataset.cinematic;
    root.classList.remove('is-overload', 'is-evolve');
    if (wasOverload) {
      els.overload.classList.add('is-end');
      const t = window.setTimeout(() => {
        timers.delete(t);
        if (disposed) return;
        els.overload.hidden = true;
        els.overload.classList.remove('is-end');
        if (state === 'active' && stageIndex === STAGES.length - 1) render();
      }, reducedMotion ? 900 : 220);
      timers.add(t);
    }
    if (state === 'active' && stageIndex === STAGES.length - 1) startEdgePhase();
  }

  /* ---------------- 边缘吞噬 ---------------- */
  function initEdges() {
    edges = Array.from({ length: 4 }, () => Array.from({ length: EDGE_COUNT }, () => true));
    edgePhase = false;
  }

  function startEdgePhase() {
    if (edgePhase) return;
    if (!edges.length) initEdges();
    edgePhase = true;
    root.dataset.edge = 'active';
    pushFeed('EDGE_BREACH // 吞掉屏幕边缘', null);
  }

  function edgeChunkRect(side, index) {
    const t = Math.max(18, Math.round(26 * scale));
    const len = (side === 0 || side === 2 ? viewW : viewH) / EDGE_COUNT;
    if (side === 0) return { x: index * len, y: 0, w: len, h: t };
    if (side === 2) return { x: index * len, y: viewH - t, w: len, h: t };
    if (side === 1) return { x: viewW - t, y: index * len, w: t, h: len };
    return { x: 0, y: index * len, w: t, h: len };
  }

  function updateEdgesPhase() {
    if (!edgePhase || !edges.length) return;
    let remaining = 0;
    for (let side = 0; side < 4; side += 1) {
      for (let i = 0; i < EDGE_COUNT; i += 1) {
        if (!edges[side][i]) continue;
        remaining += 1;
        const r = edgeChunkRect(side, i);
        const nx = clamp(player.x, r.x, r.x + r.w);
        const ny = clamp(player.y, r.y, r.y + r.h);
        const dist = Math.hypot(player.x - nx, player.y - ny);
        if (dist < player.r * 0.86) {
          edges[side][i] = false;
          remaining -= 1;
          const cx = r.x + r.w / 2;
          const cy = r.y + r.h / 2;
          spawnBurst(cx, cy, 6, [C.cyan, C.red, C.yellow]);
          pushFloat(cx, cy, '+3', C.yellow);
          pushFeed('EDGE_CHUNK', 3);
          mass += 3;
          audio.cue('edge');
          vibrate(14);
          updateHud();
        }
      }
    }
    if (remaining <= 0) finishGame();
  }

  /* ---------------- 对局流程 ---------------- */
  function resetRun() {
    mass = 0;
    elapsed = 0;
    stageIndex = 0;
    animTime = 0;
    invuln = 0;
    flashHit = 0;
    items = [];
    particles = [];
    floats = [];
    shockwaves = [];
    feedLines.forEach((l) => { if (l.expire) window.clearTimeout(l.expire); });
    feedLines = [];
    renderFeed();
    cinematic = null;
    edgePhase = false;
    edges = [];
    delete root.dataset.edge;
    delete root.dataset.cinematic;
    root.classList.remove('is-overload', 'is-evolve', 'is-hit');
    els.overload.hidden = true;
    els.overload.classList.remove('is-end');
    els.hint.classList.remove('is-hidden');
    hintDismissed = false;
    spawnTimer = 0.2;
    player.r = STAGE_RADII[0] * scale;
    player.x = viewW / 2;
    player.y = viewH * 0.62;
    player.tx = player.x;
    player.ty = player.y;
    player.vx = 0;
    player.vy = 0;
    facing = 1;
    facingPending = 0;
    facingPendingAt = 0;
    turnAnim = 0;
    pitch = 0;
    dragging = false;
    pointerId = null;
    pointerLast.active = false;
    updateHud();
  }

  function startGame() {
    audio.ensure();
    if (els.pauseDialog.open) els.pauseDialog.close();
    if (els.restartDialog.open) els.restartDialog.close();
    if (els.resultDialog.open) els.resultDialog.close();
    els.standby.hidden = true;
    els.pause.setAttribute('aria-pressed', 'false');
    resetRun();
    setState('active');
    // 预铺几个泡泡，开局不空
    for (let i = 0; i < 4; i += 1) {
      const item = edgeSpawn('bubble');
      item.x = rand(viewW * 0.15, viewW * 0.85);
      item.y = rand(viewH * 0.12, viewH * 0.88);
      items.push(item);
    }
    lastTs = 0;
    cancelAnimationFrame(idleRafId);
    idleRafId = 0;
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(runLoop);
    pushFeed('DIVE // 吞噬开始', null);
  }

  function pauseGame() {
    if (state !== 'active') return;
    if (cinematic) finishCinematicNow();
    cancelAnimationFrame(rafId);
    rafId = 0;
    setState('paused');
    els.pause.setAttribute('aria-pressed', 'true');
    if (!els.pauseDialog.open) els.pauseDialog.showModal();
    audio.suspend();
  }

  function resumeGame() {
    if (els.pauseDialog.open) els.pauseDialog.close();
    if (els.restartDialog.open) els.restartDialog.close();
    els.pause.setAttribute('aria-pressed', 'false');
    if (state === 'paused') {
      setState('active');
      lastTs = 0;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(runLoop);
      audio.ensure();
    }
  }

  function finishCinematicNow() {
    if (!cinematic) return;
    cinematic.until = 0;
    endCinematic();
  }

  function resetToIdle() {
    if (els.resultDialog.open) els.resultDialog.close();
    if (els.pauseDialog.open) els.pauseDialog.close();
    if (els.restartDialog.open) els.restartDialog.close();
    cancelAnimationFrame(rafId);
    cancelAnimationFrame(idleRafId);
    rafId = 0;
    idleRafId = 0;
    els.overload.hidden = true;
    els.standby.hidden = false;
    els.pause.setAttribute('aria-pressed', 'false');
    setState('idle');
    resetRun();
    updateHud();
    resizeCanvas();
    drawIdleScene();
    startIdleAnimation();
  }

  function finishGame() {
    if (state !== 'active') return;
    cancelAnimationFrame(rafId);
    rafId = 0;
    setState('over');
    delete root.dataset.edge;
    const finalMass = Math.floor(mass);
    if (finalMass > bestMass) bestMass = finalMass;
    if (stageIndex > bestStage) bestStage = stageIndex;
    saveStore();
    updateHud();
    els.resultMass.textContent = String(finalMass);
    els.resultStage.textContent = STAGES[stageIndex].name;
    els.resultTime.textContent = `${elapsed.toFixed(1)}s`;
    if (!els.resultDialog.open) els.resultDialog.showModal();
    audio.cue('finish');
    vibrate([40, 30, 80]);
    render();
  }

  /* ---------------- 输入 ---------------- */
  function localPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(event.clientX - rect.left, 0, rect.width),
      y: clamp(event.clientY - rect.top, 0, rect.height)
    };
  }

  function setPointerTarget(p) {
    const lift = 56 * clamp((p.y - viewH * 0.22) / (viewH * 0.5), 0, 1);
    const margin = player.r + 6;
    player.tx = clamp(p.x, margin, viewW - margin);
    player.ty = clamp(p.y - lift, margin, viewH - margin);
  }

  function onPointerDown(event) {
    if (state !== 'active' || cinematic || !event.isPrimary) return;
    if (event.target instanceof Element && event.target.closest('button')) return;
    dragging = true;
    pointerId = event.pointerId;
    const p = localPoint(event);
    pointer = p;
    pointerLast = { ...p, t: performance.now(), active: true };
    pointerV = { x: 0, y: 0 };
    setPointerTarget(p);
    try { canvas.setPointerCapture(event.pointerId); } catch (e) {}
    if (!hintDismissed) { hintDismissed = true; els.hint.classList.add('is-hidden'); }
    if (event.cancelable) event.preventDefault();
  }

  function onPointerMove(event) {
    if (!dragging || event.pointerId !== pointerId || state !== 'active') return;
    const p = localPoint(event);
    const now = performance.now();
    if (pointerLast.active) {
      const dt = Math.max(8, now - pointerLast.t) / 1000;
      pointerV.x = (p.x - pointerLast.x) / dt;
      pointerV.y = (p.y - pointerLast.y) / dt;
    }
    pointerLast = { ...p, t: now, active: true };
    pointer = p;
    setPointerTarget(p);
    if (event.cancelable) event.preventDefault();
  }

  function onPointerUp(event) {
    if (event.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    if (state === 'active') {
      player.tx = clamp(player.tx + clamp(pointerV.x, -320, 320) * 0.08, player.r, viewW - player.r);
      player.ty = clamp(player.ty + clamp(pointerV.y, -320, 320) * 0.08, player.r, viewH - player.r);
    }
    pointerLast.active = false;
    pointerV = { x: 0, y: 0 };
  }

  function onKeyDown(event) {
    if (event.code !== 'Space' || event.repeat) return;
    if (state !== 'active' || els.pauseDialog.open || els.restartDialog.open || els.resultDialog.open) return;
    const tag = event.target && event.target.tagName;
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return;
    event.preventDefault();
    pauseGame();
  }

  /* ---------------- 朝向 / 俯仰 ---------------- */
  function updateOrientation(dt, maxSpeed) {
    const dx = player.tx - player.x;
    const th = TURN_THRESHOLD * scale;
    if (reducedMotion) {
      if (dx > th) facing = 1;
      else if (dx < -th) facing = -1;
      facingPending = 0;
      turnAnim = 0;
      pitch = 0;
      return;
    }
    const want = dx > th ? 1 : dx < -th ? -1 : 0;
    if (want && want !== facing) {
      if (facingPending !== want) {
        facingPending = want;
        facingPendingAt = elapsed;
      } else if (elapsed - facingPendingAt >= TURN_DELAY) {
        facing = want;
        facingPending = 0;
        turnAnim = TURN_ANIM_TIME;
      }
    } else {
      facingPending = 0;
    }
    if (turnAnim > 0) turnAnim = Math.max(0, turnAnim - dt);
    // 俯仰：按实际上下速度比例给 ±8°，低头为正、抬头为负
    const ratio = clamp(player.vy / Math.max(1, maxSpeed), -1, 1);
    const targetPitch = ratio * MAX_PITCH;
    pitch += (targetPitch - pitch) * (1 - Math.exp(-dt / PITCH_TAU));
  }

  function currentSquash() {
    if (reducedMotion || turnAnim <= 0) return 1;
    const k = clamp(turnAnim / TURN_ANIM_TIME, 0, 1);
    const easeOut = 1 - k * k;
    return 0.82 + 0.18 * easeOut;
  }

  /* ---------------- 主循环 ---------------- */
  function update(dt) {
    elapsed += dt;
    invuln = Math.max(0, invuln - dt);
    flashHit = Math.max(0, flashHit - dt);

    // 体型平滑长大
    const targetR = STAGE_RADII[stageIndex] * scale;
    player.r += (targetR - player.r) * Math.min(1, dt * 8);

    // 拖动跟随（指数缓动）
    const k = 1 - Math.exp(-dt / 0.09);
    const maxSpeed = 7 * player.r;
    let dx = (player.tx - player.x) * k;
    let dy = (player.ty - player.y) * k;
    const step = Math.hypot(dx, dy);
    const maxStep = maxSpeed * dt;
    if (step > maxStep && step > 0) { dx = (dx / step) * maxStep; dy = (dy / step) * maxStep; }
    player.x = clamp(player.x + dx, player.r * 0.7, viewW - player.r * 0.7);
    player.y = clamp(player.y + dy, player.r * 0.7, viewH - player.r * 0.7);
    player.vx = dx / Math.max(dt, 0.001);
    player.vy = dy / Math.max(dt, 0.001);
    updateOrientation(dt, maxSpeed);

    // 生成
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnTimer = Math.max(0.24, SPAWN_BASE - stageIndex * 0.05) * rand(0.85, 1.15);
      if (items.length < (isCompactField() ? MAX_ITEMS_MOBILE : MAX_ITEMS_DESKTOP)) spawnItem();
    }

    // 物体移动与回收
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const it = items[i];
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      const pad = 60;
      if (it.x < -pad || it.x > viewW + pad || it.y < -pad || it.y > viewH + pad) {
        if (animTime - it.born > 1.4) { items.splice(i, 1); continue; }
      }
      if (animTime - it.born > 18) { items.splice(i, 1); continue; }

      const dist = Math.hypot(it.x - player.x, it.y - player.y);
      if (it.type === 'hazard') {
        if (dist < player.r + it.r * 0.55 && invuln <= 0) {
          const nx = (player.x - it.x) / Math.max(1, dist);
          const ny = (player.y - it.y) / Math.max(1, dist);
          const push = player.r * 1.7;
          player.x = clamp(player.x + nx * push, player.r, viewW - player.r);
          player.y = clamp(player.y + ny * push, player.r, viewH - player.r);
          player.tx = player.x;
          player.ty = player.y;
          invuln = 0.6;
          flashHit = 0.25;
          const floor = STAGES[stageIndex].threshold;
          mass = Math.max(floor, mass - 2);
          updateHud();
          spawnBurst(player.x, player.y, 8, [C.red, C.redDark]);
          pushFloat(player.x, player.y - player.r - 8, '-2', C.red);
          pushFeed('BIG_JUNK KNOCKBACK', -2);
          audio.cue('hit');
          vibrate([25, 30, 25]);
          root.classList.remove('is-hit');
          void root.offsetWidth;
          root.classList.add('is-hit');
        }
        continue;
      }
      if (it.r <= player.r * 0.95 && dist < player.r + it.r * 0.35) {
        eatItem(i);
      }
    }

    // 粒子
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      if (p.target) {
        const ddx = player.x - p.x;
        const ddy = player.y - p.y;
        const d = Math.hypot(ddx, ddy) || 1;
        const sp = 260 * scale;
        p.x += (ddx / d) * sp * dt;
        p.y += (ddy / d) * sp * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-dt * 3.2);
        p.vy *= Math.exp(-dt * 3.2);
      }
    }

    // 浮字 / 冲击波
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      const f = floats[i];
      f.life -= dt;
      f.y -= (24 / 0.42) * dt;
      if (f.life <= 0) floats.splice(i, 1);
    }
    for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
      const s = shockwaves[i];
      s.life -= dt;
      const p = 1 - s.life / s.maxLife;
      s.r = s.max * (0.2 + 0.8 * p);
      if (s.life <= 0) shockwaves.splice(i, 1);
    }

    // 边缘吞噬
    if (stageIndex === STAGES.length - 1 && edgePhase) updateEdgesPhase();
  }

  function runLoop(ts) {
    if (disposed || state !== 'active') return;
    if (!lastTs) lastTs = ts;
    const rawDt = (ts - lastTs) / 1000;
    lastTs = ts;
    const dt = clamp(rawDt, 0, 0.05);
    animTime += dt;
    if (cinematic) {
      if (ts >= cinematic.until) endCinematic();
    } else {
      update(dt);
    }
    render();
    if (state === 'active') rafId = requestAnimationFrame(runLoop);
  }

  /* ---------------- 渲染 ---------------- */
  function drawBackdrop(t) {
    ctx.fillStyle = C.abyss;
    ctx.fillRect(0, 0, viewW, viewH);
    const cx = viewW / 2;
    const cy = viewH / 2;
    const g = ctx.createRadialGradient(cx, cy, 8 * scale, cx, cy, Math.max(viewW, viewH) * 0.72);
    g.addColorStop(0, '#0B2A38');
    g.addColorStop(0.55, '#061823');
    g.addColorStop(1, '#030B12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
    // 深海数据流涡环
    for (let i = 0; i < 5; i += 1) {
      const rr = (34 + i * 22) * scale;
      ctx.strokeStyle = `rgba(0, 245, 212, ${Math.max(0.02, 0.14 - i * 0.024)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 背景像素点阵
    ctx.fillStyle = 'rgba(0, 245, 212, 0.10)';
    const step = 24 * scale;
    for (let y = 14 * scale; y < viewH; y += step) {
      for (let x = 14 * scale; x < viewW; x += step) ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
    // 深海数据流：竖向下坠的终端数据块
    const cell = Math.max(4, Math.round(5 * scale));
    for (let i = 0; i < 10; i += 1) {
      const colX = Math.round(((i + 0.5) / 10) * viewW + Math.sin(i * 2.3) * 8 * scale);
      const speed = 26 + ((i * 37) % 34);
      const span = viewH + 160 * scale;
      const head = ((t * speed + i * 97 * scale) % span) - 80 * scale;
      const len = 5 + (i % 4) * 2;
      for (let k = 0; k < len; k += 1) {
        const yy = head - k * cell * 1.7;
        if (yy < 0 || yy > viewH) continue;
        const fade = (1 - k / len) * (i % 3 === 0 ? 0.22 : 0.15);
        ctx.fillStyle = i % 3 === 0 ? `rgba(168, 85, 247, ${fade})` : `rgba(0, 245, 212, ${fade})`;
        ctx.fillRect(colX, Math.round(yy), cell, cell);
      }
    }
    // 桌面报错残骸：幽灵化的旧图标 / 报错窗 / 404 牌（低透明度装饰）
    const ghosts = [
      ['errorwin', 0.12, 0.17, 30], ['sign404', 0.84, 0.13, 24], ['folder', 0.77, 0.69, 24],
      ['keyboard', 0.2, 0.84, 26], ['floppy', 0.89, 0.42, 20], ['gear', 0.22, 0.5, 22],
      ['power', 0.55, 0.9, 20], ['errorwin', 0.68, 0.3, 22]
    ];
    ctx.save();
    for (let i = 0; i < ghosts.length; i += 1) {
      const [type, fx, fy, rr] = ghosts[i];
      const bob = Math.sin(t * 0.9 + i * 1.7) * 3 * scale;
      ctx.globalAlpha = 0.075 + Math.sin(t * 0.7 + i) * 0.02;
      drawItem(ctx, {
        type, x: (fx + Math.sin(i * 1.9) * 0.04) * viewW, y: fy * viewH + bob,
        r: rr * scale, seed: i * 1.3
      }, t);
    }
    ctx.restore();
    // 极淡水平扫描线（CRT 质感）
    ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
    for (let y = 0; y < viewH; y += 4 * Math.max(1, Math.round(scale))) ctx.fillRect(0, Math.round(y), viewW, 1);
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawFloats() {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const size = Math.max(11, Math.round(12 * Math.min(1.25, scale * 1.2)));
    ctx.font = `700 ${size}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    for (const f of floats) {
      ctx.globalAlpha = Math.min(1, (f.life / f.max) * 1.6);
      ctx.fillStyle = C.void;
      ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
    }
    ctx.globalAlpha = 1;
  }

  function drawShockwaves() {
    for (const s of shockwaves) {
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife) * 0.7;
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Math.round(s.x), Math.round(s.y), Math.round(s.r), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawEdgeMask(t) {
    if (!edgePhase || !edges.length) return;
    const tick = Math.floor(t * 6);
    for (let side = 0; side < 4; side += 1) {
      for (let i = 0; i < EDGE_COUNT; i += 1) {
        if (!edges[side][i]) continue;
        const r = edgeChunkRect(side, i);
        const x = Math.round(r.x);
        const y = Math.round(r.y);
        const w = Math.round(r.w);
        const h = Math.round(r.h);
        ctx.fillStyle = 'rgba(5, 10, 20, 0.92)';
        ctx.fillRect(x, y, w, h);
        // 锯齿像素边
        const step = Math.max(4, Math.round(6 * scale));
        ctx.fillStyle = (tick + i + side) % 5 === 0 ? C.red : C.cyan;
        for (let k = 0; k < w; k += step) {
          if (side === 0) ctx.fillRect(x + k, y + h - step, Math.min(step, w - k), step);
          else if (side === 2) ctx.fillRect(x + k, y, Math.min(step, w - k), step);
        }
        for (let k = 0; k < h; k += step) {
          if (side === 1) ctx.fillRect(x, y + k, step, Math.min(step, h - k));
          else if (side === 3) ctx.fillRect(x + w - step, y + k, step, Math.min(step, h - k));
        }
        if ((tick + i + side) % 7 === 0) {
          ctx.fillStyle = 'rgba(0, 245, 212, 0.16)';
          ctx.fillRect(x + step, y + step, Math.max(0, w - step * 2), Math.max(2, step));
        }
      }
    }
  }

  function render() {
    if (disposed) return;
    const t = animTime;
    drawBackdrop(t);
    drawShockwaves();
    for (const it of items) drawItem(ctx, it, t);
    const blink = invuln > 0 && Math.floor(t * 14) % 2 === 0;
    if (blink) ctx.globalAlpha = 0.55;
    // 俯仰角按 1.5° 一档量化后交给离屏像素缓冲做最近邻旋转，保证像素硬边
    const pitchShown = Math.round(((pitch * 180) / Math.PI) / 1.5) * 1.5 * (Math.PI / 180);
    drawHero(ctx, stageIndex, player.x, player.y, player.r, t, {
      facing,
      pitch: reducedMotion ? 0 : pitchShown,
      squash: currentSquash()
    });
    ctx.globalAlpha = 1;
    if (invuln > 0) {
      ctx.strokeStyle = C.red;
      ctx.lineWidth = 2;
      ctx.strokeRect(
        Math.round(player.x - player.r - 4), Math.round(player.y - player.r - 4),
        Math.round((player.r + 4) * 2), Math.round((player.r + 4) * 2)
      );
    }
    drawParticles();
    drawFloats();
    drawEdgeMask(t);
    if (flashHit > 0) {
      ctx.fillStyle = `rgba(255, 51, 102, ${(flashHit / 0.25) * 0.22})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  function drawIdleScene() {
    const t = reducedMotion ? 0 : idleTime;
    drawBackdrop(t);
    const cx = viewW / 2;
    const cy = viewH * 0.44 + Math.sin(t * 2.2) * 4 * scale;
    if (!reducedMotion) {
      for (let i = 0; i < 3; i += 1) {
        const phase = (t * 0.35 + i * 0.33) % 1;
        const bx = cx + (24 + i * 7) * scale + Math.sin(t * 3 + i) * 3 * scale;
        const by = cy - (12 + phase * 78) * scale;
        const r = Math.max(2, Math.round((3 + (i % 2)) * scale));
        ctx.strokeStyle = C.cyan;
        ctx.globalAlpha = Math.max(0, 0.7 - phase * 0.6);
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(bx), Math.round(by), r, r);
        ctx.globalAlpha = 1;
      }
    }
    drawHero(ctx, 0, cx, cy, STAGE_RADII[1] * 1.15 * scale, t);
  }

  function startIdleAnimation() {
    cancelAnimationFrame(idleRafId);
    idleRafId = 0;
    if (reducedMotion || disposed) return;
    idleLast = 0;
    const loop = (ts) => {
      if (disposed || state !== 'idle' || document.hidden) return;
      if (ts - idleLast >= 42) {
        idleLast = ts;
        idleTime = ts / 1000;
        drawIdleScene();
      }
      idleRafId = requestAnimationFrame(loop);
    };
    idleRafId = requestAnimationFrame(loop);
  }

  /* ---------------- 控件与弹窗 ---------------- */
  function syncToggleButtons() {
    els.sound.setAttribute('aria-pressed', String(soundOn));
    els.vibrate.setAttribute('aria-pressed', String(vibrateOn));
    els.sound.title = soundOn ? '音效：开' : '音效：关';
    els.vibrate.title = vibrateOn ? '震动：开' : '震动：关';
  }

  function openPauseRestart() {
    if (els.pauseDialog.open) els.pauseDialog.close();
    if (!els.restartDialog.open) els.restartDialog.showModal();
  }

  function backToPauseDialog() {
    if (els.restartDialog.open) els.restartDialog.close();
    if (state === 'paused' && !els.pauseDialog.open) els.pauseDialog.showModal();
  }

  function bindEvents() {
    canvas.addEventListener('pointerdown', onPointerDown, { signal });
    canvas.addEventListener('pointermove', onPointerMove, { signal });
    canvas.addEventListener('pointerup', onPointerUp, { signal });
    canvas.addEventListener('pointercancel', onPointerUp, { signal });
    canvas.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId === pointerId) { dragging = false; pointerId = null; }
    }, { signal });
    document.addEventListener('keydown', onKeyDown, { signal });

    els.start.addEventListener('click', startGame, { signal });
    els.pause.addEventListener('click', () => {
      if (state === 'active') pauseGame();
    }, { signal });
    els.sound.addEventListener('click', () => {
      soundOn = !soundOn;
      syncToggleButtons();
      saveStore();
      if (soundOn) { audio.ensure(); audio.cue('tick'); } else audio.suspend();
    }, { signal });
    els.vibrate.addEventListener('click', () => {
      vibrateOn = !vibrateOn;
      syncToggleButtons();
      saveStore();
      if (vibrateOn) vibrate(16);
    }, { signal });

    els.resume.addEventListener('click', resumeGame, { signal });
    els.pauseRestart.addEventListener('click', openPauseRestart, { signal });
    els.restartCancel.addEventListener('click', backToPauseDialog, { signal });
    els.restartConfirm.addEventListener('click', () => {
      if (els.restartDialog.open) els.restartDialog.close();
      if (els.pauseDialog.open) els.pauseDialog.close();
      els.pause.setAttribute('aria-pressed', 'false');
      startGame();
    }, { signal });
    els.pauseDialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      resumeGame();
    }, { signal });
    els.pauseDialog.addEventListener('click', (event) => {
      if (event.target === els.pauseDialog) resumeGame();
    }, { signal });
    els.restartDialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      backToPauseDialog();
    }, { signal });
    els.restartDialog.addEventListener('click', (event) => {
      if (event.target === els.restartDialog) backToPauseDialog();
    }, { signal });
    els.resultDialog.addEventListener('cancel', (event) => { event.preventDefault(); }, { signal });
    els.again.addEventListener('click', startGame, { signal });
    els.toStandby.addEventListener('click', resetToIdle, { signal });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        cancelAnimationFrame(idleRafId);
        idleRafId = 0;
        audio.suspend();
      } else if (state === 'active' && !rafId) {
        lastTs = 0;
        rafId = requestAnimationFrame(runLoop);
      } else if (state === 'idle' && !idleRafId) {
        startIdleAnimation();
      }
    }, { signal });

    window.addEventListener('resize', scheduleResize, { signal });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleResize, { signal });
    window.addEventListener('orientationchange', scheduleResize, { signal });
  }

  /* ---------------- 调试钩子（测试用，清理时移除） ---------------- */
  function installDebug() {
    window.__whaleEaterDebug = {
      snapshot() {
        return {
          state, stage: stageIndex, mass, bestMass, elapsed,
          r: player.r, x: player.x, y: player.y, tx: player.tx, ty: player.ty,
          facing, pitchDeg: Number(((pitch * 180) / Math.PI).toFixed(2)), turnAnim: Number(turnAnim.toFixed(3)), squash: Number(currentSquash().toFixed(3)),
          items: items.length, particles: particles.length, floats: floats.length,
          cinematic: cinematic ? cinematic.kind : '',
          edgePhase,
          edgesRemaining: edges.length ? edges.flat().filter(Boolean).length : 0,
          evolutions: [...evolutions]
        };
      },
      grantMass(n) { addMass(Number(n) || 0); },
      spawn(type, x, y) {
        const it = edgeSpawn(type && ITEM_DEFS[type] ? type : 'bubble');
        if (Number.isFinite(x)) it.x = x;
        if (Number.isFinite(y)) it.y = y;
        items.push(it);
        return it;
      },
      clearItems() { items = []; },
      burst(n) { spawnAbsorb(player.x, player.y, Math.max(1, Number(n) || 1), [C.cyan, C.yellow]); return particles.length; },
      advance(seconds) {
        if (state !== 'active' || cinematic) return null;
        let left = clamp(Number(seconds) || 0, 0, 5);
        while (left > 1e-6) {
          const dt = Math.min(1 / 60, left);
          animTime += dt;
          update(dt);
          left -= dt;
        }
        render();
        return {
          facing, pitchDeg: Number(((pitch * 180) / Math.PI).toFixed(2)),
          squash: Number(currentSquash().toFixed(3)),
          x: player.x, y: player.y, tx: player.tx, ty: player.ty
        };
      },
      teleport(x, y) {
        player.x = clamp(x, player.r, viewW - player.r);
        player.y = clamp(y, player.r, viewH - player.r);
        player.tx = player.x;
        player.ty = player.y;
      },
      consumeAllEdges() {
        if (!edges.length) initEdges();
        startEdgePhase();
        for (let s = 0; s < 4; s += 1) for (let i = 0; i < EDGE_COUNT; i += 1) edges[s][i] = false;
        mass += 24;
        updateHud();
        finishGame();
      }
    };
  }

  /* ---------------- 初始化 ---------------- */
  syncToggleButtons();
  bindEvents();
  installDebug();
  updateHud();
  root.dataset.state = 'idle';
  resizeCanvas();
  drawIdleScene();
  startIdleAnimation();
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(scheduleResize);
    resizeObserver.observe(stageBox);
  }
  const initTimer = window.setTimeout(() => {
    timers.delete(initTimer);
    if (!disposed) resizeCanvas();
  }, 60);
  timers.add(initTimer);

  function cleanup() {
    if (disposed) return;
    disposed = true;
    controller.abort();
    cancelAnimationFrame(rafId);
    cancelAnimationFrame(idleRafId);
    cancelAnimationFrame(resizeFrame);
    rafId = 0;
    idleRafId = 0;
    resizeFrame = 0;
    timers.forEach((t) => window.clearTimeout(t));
    timers.clear();
    feedLines.forEach((l) => { if (l.expire) window.clearTimeout(l.expire); });
    feedLines = [];
    if (resizeObserver) { resizeObserver.disconnect(); resizeObserver = null; }
    if (els.pauseDialog.open) els.pauseDialog.close();
    if (els.restartDialog.open) els.restartDialog.close();
    if (els.resultDialog.open) els.resultDialog.close();
    audio.destroy();
    if (window.__whaleEaterDebug) { try { delete window.__whaleEaterDebug; } catch (e) { window.__whaleEaterDebug = undefined; } }
  }
  cleanup.isInProgress = () => state === 'active' || state === 'paused';
  return cleanup;
}
