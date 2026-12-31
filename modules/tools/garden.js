/* --------------------------------------------------------------------------
   Module: garden (微光花园 / GLOW_GARDEN.EXE)
   A lightweight Canvas 2D interaction toy:
   - click / tap the lower planting zone to plant a glowing flower;
   - press and drag vertically to control stem height, horizontally to bend it;
   - release a click and the flower keeps growing and blooms ring by ring;
   - double click / double tap within 350ms plants a trio of small flowers;
   - press and hold still for 600ms triggers a radiant super bloom;
   - tap an existing bloom to make it shiver and chime a tiny Web Audio bell;
   - clear garden asks for a second tap, dissolves flowers, and offers undo;
   - layout is kept locally (localStorage) with a cap on flower count.
   No external library, no network requests, no CDN assets.

   Rendering keeps a cached static layered backdrop and per-flower caches;
   the rAF loop only runs while a flower, gesture, particle, critter or sway
   is active. All ambient particles share fixed-size object pools.
   -------------------------------------------------------------------------- */

export const id = 'garden';
export const title = '微光花园';
export const status = 'available';

const PLANT_ZONE_TOP = 0.78;
const PLANT_ZONE_BOTTOM = 36;
const EDGE_MARGIN = 20;
const MAX_HEIGHT_RATIO = 0.62;
const TOP_CLEARANCE = 88;
const MIN_HEIGHT = 26;
const DRAG_THRESHOLD = 6;
const SUPER_HOLD_MS = 600;
const SUPER_HEIGHT_RATIO = 0.90;
const SUPER_SLOW_GROWTH_RATIO = 0.32;
const DOUBLE_TAP_MS = 350;
const DOUBLE_TAP_DIST = 30;
const FADE_SECONDS = 0.8;
const BLOOM_SECONDS = 1.15;
const SUPER_BLOOM_SECONDS = 0.82;
const STEM_CONTROL = 0.55;
const MAX_BEND_DEG = 20;
// The quadratic stem tangent at the root is 2 * STEM_CONTROL times the chord slope;
// compensate so the whole stem stays within 20 degrees from vertical.
const MAX_BEND = Math.tan((MAX_BEND_DEG * Math.PI) / 180) / (2 * STEM_CONTROL);
const DEFAULT_HINT = '双击三连 · 长按 600ms 蓄力';
const WHISPER_TEXT = '一束微光正悄悄醒来';
const WHISPER_MS = 2400;
const STATUS_MS = 2200;
const CLEAR_ARM_MS = 2600;
const UNDO_MS = 4200;
const MAX_PARTICLES = 120;
const FIREFLY_COUNT = 9;
const DESKTOP_FLOWER_CAP = 18;
const MOBILE_FLOWER_CAP = 13;
const MAX_DPR = 2;
const STORAGE_KEY = 'glow-garden:v2';
const STORAGE_MUTE_KEY = 'glow-garden:v2:muted';
const STORAGE_MAX = 24;
const MAX_UNDO = 24;
const FLOWER_KINDS = ['lotus', 'daisy', 'bell', 'star', 'dandelion', 'mushroom'];
const KIND_SCALE = {
  lotus: 1,
  daisy: 1.02,
  bell: 0.96,
  star: 1.06,
  dandelion: 1.08,
  mushroom: 1.14
};

export const PALETTES = Object.freeze([
  Object.freeze({
    id: 'cyan',
    petal: '#7dffe0',
    petalLight: '#c4fff2',
    petalCore: '#fff6a8',
    core: '#fff0a0',
    stem: '#38c8a1',
    stemLight: '#9bffe4',
    leaf: '#2ca584',
    leafLight: '#8beecc',
    glow: '#64e7ff',
    soil: '#65d9c0'
  }),
  Object.freeze({
    id: 'mint',
    petal: '#b7ffcf',
    petalLight: '#edffd9',
    petalCore: '#ffe08a',
    core: '#ffd166',
    stem: '#4fd095',
    stemLight: '#c6ffd9',
    leaf: '#38ad78',
    leafLight: '#a7f4c5',
    glow: '#baffb4',
    soil: '#8ee6ae'
  }),
  Object.freeze({
    id: 'lavender',
    petal: '#c9a8ff',
    petalLight: '#eddcff',
    petalCore: '#ffe9ad',
    core: '#ffe39a',
    stem: '#7d8ef2',
    stemLight: '#cfd6ff',
    leaf: '#6877d8',
    leafLight: '#b4bcff',
    glow: '#b08cff',
    soil: '#b7a1ff'
  }),
  Object.freeze({
    id: 'pink',
    petal: '#ff7ad9',
    petalLight: '#ffc4ef',
    petalCore: '#fff2b3',
    core: '#ffefa6',
    stem: '#e15cb6',
    stemLight: '#ffbbeb',
    leaf: '#c24c9a',
    leafLight: '#ffa7e2',
    glow: '#ff72cd',
    soil: '#ff9bdd'
  }),
  Object.freeze({
    id: 'radiant',
    petal: '#fff2b8',
    petalLight: '#ffffff',
    petalCore: '#ffd166',
    core: '#fff8dc',
    stem: '#efd88e',
    stemLight: '#fff7dc',
    leaf: '#cfb76a',
    leafLight: '#fff0ba',
    glow: '#fff1a8',
    soil: '#ffe08a'
  })
]);

const RADIANT_PALETTE = PALETTES[PALETTES.length - 1];

/* --------------------------------------------------------------------------
   Pure helpers (also exported for deterministic unit tests)
   -------------------------------------------------------------------------- */

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function computeMaxHeight(stageH, rootY) {
  return Math.max(120, Math.min(stageH * MAX_HEIGHT_RATIO, rootY - TOP_CLEARANCE));
}

export function clampHeight(value, maxHeight) {
  return clamp(value, MIN_HEIGHT, Math.max(MIN_HEIGHT, maxHeight));
}

export function isPlantablePoint(x, y, width, height) {
  return x >= EDGE_MARGIN
    && x <= width - EDGE_MARGIN
    && y >= height * PLANT_ZONE_TOP
    && y <= height - PLANT_ZONE_BOTTOM;
}

export function clampRootPoint(x, y, width, height) {
  return {
    x: clamp(x, EDGE_MARGIN, Math.max(EDGE_MARGIN, width - EDGE_MARGIN)),
    y: clamp(y, height * PLANT_ZONE_TOP, Math.max(height * PLANT_ZONE_TOP, height - PLANT_ZONE_BOTTOM))
  };
}

export function getBendLimits(rootX, stageW, height) {
  const safeHeight = Math.max(height, 1);
  const min = Math.max(-MAX_BEND, (EDGE_MARGIN - rootX) / safeHeight);
  const max = Math.min(MAX_BEND, (stageW - EDGE_MARGIN - rootX) / safeHeight);
  if (min > max) return { min: 0, max: 0 };
  return { min, max };
}

export function clampBend(value, rootX, stageW, height) {
  const limits = getBendLimits(rootX, stageW, height);
  return clamp(value, limits.min, limits.max);
}

export function getBendOffset(bend, height, rootX, stageW) {
  if (!Number.isFinite(bend)) return 0;
  const raw = clamp(bend, -MAX_BEND, MAX_BEND) * Math.max(height, 1);
  return clamp(raw, EDGE_MARGIN - rootX, stageW - EDGE_MARGIN - rootX);
}

export function computeDragTarget({ pointerX, pointerY, rootX, rootY, maxHeight, stageW }) {
  const height = clampHeight(rootY - pointerY, maxHeight);
  return {
    height,
    bend: clampBend((pointerX - rootX) / Math.max(height, 1), rootX, stageW, height)
  };
}

export function approach(current, target, dt, rate, maxRate = Number.POSITIVE_INFINITY) {
  const delta = target - current;
  const eased = delta * (1 - Math.exp(-rate * dt));
  const limit = maxRate * dt;
  return current + clamp(eased, -limit, limit);
}

export function computeGrow(height, targetHeight) {
  return clamp(height / Math.max(targetHeight, 1), 0, 1);
}

export function canBloom(grow, height, maxHeight) {
  return grow > 0.85 && height > maxHeight * 0.34;
}

export function stepBloom(bloom, dt, eligible, rate = 1 / BLOOM_SECONDS) {
  if (!eligible) return bloom;
  return Math.min(1, bloom + dt * rate);
}

export function easeOutBack(value, overshoot = 1.70158) {
  const t = clamp(value, 0, 1);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + overshoot * Math.pow(t - 1, 2);
}

export function smoothstep(edge0, edge1, value) {
  if (edge0 === edge1) return value < edge0 ? 0 : 1;
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function flowerCapacityFor(stageWidth) {
  return stageWidth <= 680 ? MOBILE_FLOWER_CAP : DESKTOP_FLOWER_CAP;
}

export function randomClickPlan(maxHeight, bendLimits, rng = Math.random, cluster = false) {
  const low = cluster ? 0.44 : 0.58;
  const high = cluster ? 0.56 : 0.80;
  const bendSpan = cluster ? 0.11 : 0.14;
  const rawBend = (rng() * 2 - 1) * bendSpan;
  return {
    height: clampHeight(maxHeight * (low + rng() * (high - low)), maxHeight),
    bend: clamp(rawBend, bendLimits.min, bendLimits.max)
  };
}

export function makeRng(seed) {
  let value = seed >>> 0;
  return function next() {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* --------------------------------------------------------------------------
   Template & mount
   -------------------------------------------------------------------------- */

const TEMPLATE = `
  <div class="mod-garden-shell">
    <section class="mod-garden-root" aria-label="微光花园" data-flower-count="0" data-planted-count="0" data-super-count="0">
      <canvas class="mod-garden-canvas" data-garden-canvas role="img" aria-label="微光花园画布：在下方土地点击种花，按住上下拖动控制花茎高度，左右拖动让花茎弯曲，轻点花朵摇一摇"></canvas>
      <div class="mod-garden-vignette" aria-hidden="true"></div>
      <div class="mod-garden-hud mod-garden-hud--top">
        <div class="mod-garden-brand">
          <p class="mod-garden-kicker">GLOW_GARDEN.EXE</p>
          <p class="mod-garden-hint">点土种花 · 拖高弯曲</p>
        </div>
        <div class="mod-garden-actions">
          <span class="mod-garden-count"><span class="mod-garden-count__pre">本次</span><span class="mod-garden-count__lead">已种</span><strong data-garden-count>0</strong><span class="mod-garden-count__unit">朵</span></span>
          <button type="button" class="mod-garden-clear" data-garden-clear aria-label="清空花园">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 7.5h14M9.5 7.5V5.8c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2v1.7M7.2 7.5l.8 10.2c.1 1 .9 1.7 1.9 1.7h4.2c1 0 1.8-.7 1.9-1.7l.8-10.2M10.2 11v5M13.8 11v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <span class="mod-garden-clear__full" data-garden-clear-full>清空花园</span>
            <span class="mod-garden-clear__short" data-garden-clear-short>清空</span>
          </button>
        </div>
      </div>
      <span class="mod-garden-cursor" data-garden-cursor aria-hidden="true"></span>
    </section>
    <div class="mod-garden-footer">
      <p class="mod-garden-whisper" data-garden-whisper role="status" aria-live="polite">${DEFAULT_HINT}</p>
      <div class="mod-garden-tools">
        <button type="button" class="mod-garden-undo" data-garden-undo aria-label="撤销清空花园" hidden>撤销</button>
        <button type="button" class="mod-garden-tool mod-garden-sound" data-garden-sound aria-label="风铃音效：开" aria-pressed="true" title="风铃音效"></button>
        <button type="button" class="mod-garden-tool mod-garden-export" data-garden-export aria-label="导出明信片 PNG" title="导出明信片 PNG"></button>
      </div>
    </div>
  </div>
`;

function soundIconMarkup(muted) {
  return `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4.5 9.5h3.2L12 6.2v11.6l-4.3-3.3H4.5z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
    <path class="mod-garden-sound__wave" d="M15 9.2c1.3 1.1 1.3 4.5 0 5.6M17.6 7c2.8 2.4 2.8 7.6 0 10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
    <path class="mod-garden-sound__mute" d="M15.2 9.4l4.6 5.2M19.8 9.4l-4.6 5.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`;
}

function exportIconMarkup() {
  return `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3.5" y="5" width="17" height="14" rx="3" stroke="currentColor" stroke-width="1.5"/>
    <path d="M5 16.5l4.4-4.2 3.1 2.9 2.3-2.1 4.2 3.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="15.8" cy="9.2" r="1.3" fill="currentColor"/>
  </svg>`;
}

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const root = container.querySelector('.mod-garden-root');
  const canvas = container.querySelector('[data-garden-canvas]');
  const countEl = container.querySelector('[data-garden-count]');
  const clearButton = container.querySelector('[data-garden-clear]');
  const clearFullEl = container.querySelector('[data-garden-clear-full]');
  const clearShortEl = container.querySelector('[data-garden-clear-short]');
  const cursorEl = container.querySelector('[data-garden-cursor]');
  const whisperEl = container.querySelector('[data-garden-whisper]');
  const footerEl = container.querySelector('.mod-garden-footer');
  const undoButton = container.querySelector('[data-garden-undo]');
  const soundButton = container.querySelector('[data-garden-sound]');
  const exportButton = container.querySelector('[data-garden-export]');
  const ctx = canvas ? canvas.getContext('2d') : null;

  if (!(root instanceof HTMLElement) || !(canvas instanceof HTMLCanvasElement) || !ctx) {
    return () => {};
  }

  const controller = new AbortController();
  const { signal } = controller;
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compactQuery = window.matchMedia('(max-width: 680px), (max-height: 520px)');

  if (soundButton) soundButton.innerHTML = soundIconMarkup();
  if (exportButton) exportButton.innerHTML = exportIconMarkup();

  let audioMuted = false;
  try {
    audioMuted = window.localStorage.getItem(STORAGE_MUTE_KEY) === '1';
  } catch (error) {
    audioMuted = false;
  }

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    reduce: motionQuery.matches,
    accent: readAccent(),
    flowers: [],
    capacity: DESKTOP_FLOWER_CAP,
    plantedCount: 0,
    nextId: 1,
    particles: [],
    bgCanvas: null,
    rafId: 0,
    lastTime: 0,
    disposed: false,
    pokes: 0,
    suppressSave: false,
    clearArmed: false,
    undoState: null
  };

  let pointer = null;
  let lastTap = null;
  let statusTimer = 0;
  let clearArmTimer = 0;
  let undoTimer = 0;
  let saveTimer = 0;
  let resizeRaf = 0;
  let alignTimer = 0;
  let bootFrame = 0;
  let resizeObserver = null;
  let glowSpriteCache = new Map();
  let audioCtx = null;
  let audioNodes = new Set();
  const fireflies = [];
  const critter = {
    active: false,
    kind: 'butterfly',
    nextAt: 6,
    start: 0,
    duration: 8.5,
    flowerId: -1,
    side: 1
  };

  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    state.particles.push({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1,
      size: 1, color: '#fff', gravity: 0, shape: 'dot', grow: 0, rot: 0, spin: 0
    });
  }
  for (let i = 0; i < FIREFLY_COUNT; i += 1) {
    fireflies.push({
      x: ((i * 0.618 + 0.17) % 1),
      y: 0.58 + (((i * 0.37 + 0.13) % 1) * 0.28),
      phase: i * 1.73,
      speed: 0.02 + (i % 3) * 0.006,
      drift: 5 + (i % 4) * 2.1,
      warm: i % 3 === 0
    });
  }

  /* ---------------------------------------------------------------------
     Layout & sizing
     --------------------------------------------------------------------- */

  function measureCompactHeight() {
    if (!compactQuery.matches) {
      root.style.removeProperty('--garden-stage-h');
      return false;
    }
    const header = document.querySelector('.site-header');
    const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const footerSpace = footerEl ? Math.ceil(Math.max(30, footerEl.offsetHeight) + 8) : 36;
    const available = Math.max(240, Math.round(window.innerHeight - headerBottom - 8 - footerSpace));
    root.style.setProperty('--garden-stage-h', `${available}px`);
    return true;
  }

  function alignRoot() {
    if (state.disposed || !compactQuery.matches) return;
    const header = document.querySelector('.site-header');
    const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    // Sum layout offsets so the route enter translateY animation cannot skew
    // the landing position (getBoundingClientRect includes the transform).
    let documentTop = 0;
    let node = root;
    while (node instanceof HTMLElement) {
      documentTop += node.offsetTop;
      node = node.offsetParent instanceof HTMLElement ? node.offsetParent : null;
    }
    const targetTop = Math.max(0, documentTop - headerBottom - 4);
    if (Math.abs(targetTop - window.scrollY) >= 2) {
      window.scrollTo(0, targetTop);
    }
  }

  function resizeCanvas() {
    if (state.disposed) return;
    const rect = root.getBoundingClientRect();
    const nextW = Math.max(240, Math.round(root.clientWidth || rect.width));
    const nextH = Math.max(200, Math.round(root.clientHeight || rect.height));
    const nextDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    if (nextW === state.width && nextH === state.height && nextDpr === state.dpr && state.bgCanvas) return;

    state.width = nextW;
    state.height = nextH;
    state.dpr = nextDpr;
    state.capacity = flowerCapacityFor(nextW);
    canvas.width = Math.round(nextW * nextDpr);
    canvas.height = Math.round(nextH * nextDpr);

    for (const flower of state.flowers) {
      const rootX = clamp(flower.nx * nextW, EDGE_MARGIN, Math.max(EDGE_MARGIN, nextW - EDGE_MARGIN));
      const rootY = clamp(flower.ny * nextH, nextH * PLANT_ZONE_TOP, Math.max(nextH * PLANT_ZONE_TOP, nextH - PLANT_ZONE_BOTTOM));
      flower.nx = rootX / nextW;
      flower.ny = rootY / nextH;
      flower.maxHeight = computeMaxHeight(nextH, rootY);
      flower.targetHeight = clampHeight(flower.targetHeight, flower.maxHeight);
      flower.height = clampHeight(flower.height, flower.maxHeight);
      flower.targetBend = clampBend(flower.targetBend, rootX, nextW, flower.targetHeight);
      flower.bend = clampBend(flower.bend, rootX, nextW, flower.height);
      flower.dirty = true;
      releaseCache(flower);
    }

    trimGardenToCapacity();
    buildBackground();
    scheduleLoop();
  }

  function scheduleViewportRefresh() {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      if (state.disposed) return;
      measureCompactHeight();
      resizeCanvas();
      alignRoot();
    });
  }

  /* ---------------------------------------------------------------------
     Background (cached, layered depth: far sky / mid garden circle / near grass)
     --------------------------------------------------------------------- */

  function readAccent() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--cyan').trim();
    return parseColor(raw) || { r: 100, g: 231, b: 255 };
  }

  function parseColor(value) {
    if (typeof value !== 'string') return null;
    const raw = value.trim();
    const hex = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
      const digits = hex[1].length === 3
        ? hex[1].split('').map((c) => c + c).join('')
        : hex[1];
      return {
        r: parseInt(digits.slice(0, 2), 16),
        g: parseInt(digits.slice(2, 4), 16),
        b: parseInt(digits.slice(4, 6), 16)
      };
    }
    const rgb = raw.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (rgb) return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) };
    return null;
  }

  function rgba(color, alpha) {
    return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`;
  }

  function paintBackdrop(c, w, h, accent) {
    const rng = makeRng(20261229);

    // Deep night sky.
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#030814');
    sky.addColorStop(0.32, '#061426');
    sky.addColorStop(0.56, '#0a1d2d');
    sky.addColorStop(0.76, '#081c22');
    sky.addColorStop(1, '#020c0e');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);

    // Far aurora / horizon glow tied to the current accent theme.
    const horizonY = h * 0.63;
    const aurora = c.createRadialGradient(w * 0.5, horizonY, 0, w * 0.5, horizonY, Math.max(w, h) * 0.68);
    aurora.addColorStop(0, rgba(accent, 0.17));
    aurora.addColorStop(0.34, rgba(accent, 0.07));
    aurora.addColorStop(1, rgba(accent, 0));
    c.fillStyle = aurora;
    c.fillRect(0, 0, w, h);

    const warm = c.createRadialGradient(w * 0.78, h * 0.32, 0, w * 0.78, h * 0.32, Math.max(w, h) * 0.42);
    warm.addColorStop(0, 'rgba(255, 205, 140, 0.07)');
    warm.addColorStop(1, 'rgba(255, 205, 140, 0)');
    c.fillStyle = warm;
    c.fillRect(0, 0, w, h);

    // Soft drifting mist bands near the horizon.
    for (let i = 0; i < 5; i += 1) {
      const y = h * (0.47 + i * 0.055);
      const band = c.createLinearGradient(0, y - 18, 0, y + 22);
      band.addColorStop(0, 'rgba(150, 225, 255, 0)');
      band.addColorStop(0.5, i % 2 === 0 ? 'rgba(140, 225, 240, 0.035)' : rgba(accent, 0.045));
      band.addColorStop(1, 'rgba(150, 225, 255, 0)');
      c.fillStyle = band;
      c.fillRect(0, y - 18, w, 40);
    }

    // Stars with varying sizes plus a few four-point sparkles.
    for (let i = 0; i < 96; i += 1) {
      const x = rng() * w;
      const y = rng() * h * 0.56;
      const r = 0.32 + rng() * 0.95;
      const alpha = 0.14 + rng() * 0.48;
      c.fillStyle = i % 9 === 0 ? rgba(accent, alpha) : (i % 11 === 0 ? `rgba(255, 236, 190, ${alpha})` : `rgba(202, 240, 250, ${alpha})`);
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      if (i % 17 === 0) {
        c.strokeStyle = `rgba(220, 248, 255, ${alpha * 0.65})`;
        c.lineWidth = 0.7;
        c.beginPath();
        c.moveTo(x - 4.5, y);
        c.lineTo(x + 4.5, y);
        c.moveTo(x, y - 4.5);
        c.lineTo(x, y + 4.5);
        c.stroke();
      }
    }

    // Far ridge silhouettes (cooler & lighter than foreground).
    const farTop = h * 0.70;
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(0, farTop + 6);
    for (let x = 0; x <= w; x += 26) {
      const y = farTop + Math.sin(x * 0.011 + 0.4) * 5 + Math.sin(x * 0.027 + 1.8) * 2.2;
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.closePath();
    const farHill = c.createLinearGradient(0, farTop - 10, 0, h * 0.86);
    farHill.addColorStop(0, 'rgba(14, 44, 64, 0.72)');
    farHill.addColorStop(1, 'rgba(5, 20, 28, 0.0)');
    c.fillStyle = farHill;
    c.fill();

    // Horizon glow line.
    const lineGrad = c.createLinearGradient(0, 0, w, 0);
    lineGrad.addColorStop(0, rgba(accent, 0));
    lineGrad.addColorStop(0.5, rgba(accent, 0.3));
    lineGrad.addColorStop(1, rgba(accent, 0));
    c.strokeStyle = lineGrad;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, horizonY + h * 0.005);
    c.lineTo(w, horizonY + h * 0.005);
    c.stroke();

    // Mid-ground hill & faint garden circle (concentric arrays / magic circle).
    const circleCx = w * 0.5;
    const circleCy = h * 0.795;
    const circleRx = Math.min(w * 0.44, 270);
    const circleRy = circleRx * 0.28;
    c.save();
    c.translate(circleCx, circleCy);

    const floorGlow = c.createRadialGradient(0, 0, 0, 0, 0, circleRx * 1.15);
    floorGlow.addColorStop(0, rgba(accent, 0.10));
    floorGlow.addColorStop(0.55, rgba(accent, 0.035));
    floorGlow.addColorStop(1, rgba(accent, 0));
    c.fillStyle = floorGlow;
    c.beginPath();
    c.ellipse(0, 0, circleRx * 1.15, circleRy * 1.35, 0, 0, Math.PI * 2);
    c.fill();

    const rings = [1, 0.78, 0.55];
    for (let r = 0; r < rings.length; r += 1) {
      c.strokeStyle = rgba(accent, 0.1 - r * 0.02);
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(0, 0, circleRx * rings[r], circleRy * rings[r], 0, 0, Math.PI * 2);
      c.stroke();
    }
    // Dotted ticks around the outer ring.
    c.fillStyle = rgba(accent, 0.2);
    for (let i = 0; i < 36; i += 1) {
      const a = (i / 36) * Math.PI * 2;
      const px = Math.cos(a) * circleRx * 0.89;
      const py = Math.sin(a) * circleRy * 0.89;
      c.beginPath();
      c.arc(px, py, i % 3 === 0 ? 1.3 : 0.85, 0, Math.PI * 2);
      c.fill();
    }
    // Six faint petal arcs inside the circle.
    c.strokeStyle = rgba(accent, 0.075);
    for (let i = 0; i < 6; i += 1) {
      c.save();
      c.rotate((i / 6) * Math.PI * 2);
      c.beginPath();
      c.ellipse(circleRx * 0.33, 0, circleRx * 0.23, circleRy * 0.26, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    c.restore();

    // Shrub / hill silhouettes between mid-ground and foreground.
    const midTop = h * 0.755;
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(0, midTop + Math.sin(w * 0.02) * 3);
    for (let x = 0; x <= w; x += 22) {
      const y = midTop + Math.sin(x * 0.016 + 1.1) * 4 + Math.sin(x * 0.041 + 0.6) * 2;
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.closePath();
    const midHill = c.createLinearGradient(0, midTop - 8, 0, h);
    midHill.addColorStop(0, 'rgba(8, 34, 38, 0.86)');
    midHill.addColorStop(1, '#02100f');
    c.fillStyle = midHill;
    c.fill();

    // Soft flower-bed shadows near the soil line.
    c.fillStyle = 'rgba(1, 9, 10, 0.32)';
    for (let i = 0; i < 7; i += 1) {
      const x = w * (0.08 + i * 0.14) + (rng() - 0.5) * 15;
      const y = h * (0.81 + rng() * 0.08);
      c.beginPath();
      c.ellipse(x, y, 16 + rng() * 18, 3.4 + rng() * 2, 0, 0, Math.PI * 2);
      c.fill();
    }

    // Foreground grass hill.
    const grassTop = h * 0.83;
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(0, grassTop + 7);
    for (let x = 0; x <= w; x += 14) {
      const wave = Math.sin(x * 0.045 + 1.2) * 3.2 + Math.sin(x * 0.12) * 1.5;
      c.lineTo(x, grassTop + wave);
    }
    c.lineTo(w, h);
    c.closePath();
    const grass = c.createLinearGradient(0, grassTop - 8, 0, h);
    grass.addColorStop(0, 'rgba(7, 36, 34, 0.95)');
    grass.addColorStop(1, '#02110e');
    c.fillStyle = grass;
    c.fill();

    // Sparse glowing grass blades (near layer).
    c.lineWidth = 1;
    for (let i = 0; i < 46; i += 1) {
      const x = rng() * w;
      const baseY = grassTop + Math.sin(x * 0.045 + 1.2) * 3 + 2;
      const len = 4 + rng() * 11;
      c.strokeStyle = i % 5 === 0 ? rgba(accent, 0.36) : 'rgba(116, 222, 194, 0.18)';
      c.beginPath();
      c.moveTo(x, baseY);
      c.quadraticCurveTo(x + (rng() - 0.5) * 5, baseY - len * 0.6, x + (rng() - 0.5) * 8, baseY - len);
      c.stroke();
    }

    // Lit soil band marking the plantable land.
    const landTop = h * PLANT_ZONE_TOP;
    const landGlow = c.createLinearGradient(0, landTop - 10, 0, h);
    landGlow.addColorStop(0, rgba(accent, 0));
    landGlow.addColorStop(0.2, rgba(accent, 0.11));
    landGlow.addColorStop(0.62, rgba(accent, 0.04));
    landGlow.addColorStop(1, rgba(accent, 0));
    c.fillStyle = landGlow;
    c.fillRect(0, landTop - 10, w, h - landTop + 10);

    // Faint dotted soil guide line.
    c.strokeStyle = rgba(accent, 0.16);
    c.lineWidth = 1;
    c.setLineDash([2, 8]);
    c.beginPath();
    c.moveTo(18, h - PLANT_ZONE_BOTTOM + 4);
    c.lineTo(w - 18, h - PLANT_ZONE_BOTTOM + 4);
    c.stroke();
    c.setLineDash([]);

    // Baked faint spores in the near ground (dynamic fireflies add motion).
    for (let i = 0; i < 16; i += 1) {
      const x = rng() * w;
      const y = h * (0.55 + rng() * 0.3);
      const warmSpore = i % 4 === 0;
      c.fillStyle = warmSpore ? 'rgba(255, 230, 168, 0.34)' : rgba(accent, 0.22);
      c.beginPath();
      c.arc(x, y, 0.7 + rng() * 0.9, 0, Math.PI * 2);
      c.fill();
    }
  }

  function buildBackground() {
    const w = state.width;
    const h = state.height;
    if (!w || !h) return;
    const bg = document.createElement('canvas');
    bg.width = Math.round(w * state.dpr);
    bg.height = Math.round(h * state.dpr);
    const c = bg.getContext('2d');
    if (!c) return;
    c.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    paintBackdrop(c, w, h, state.accent);
    state.bgCanvas = bg;
  }

  /* ---------------------------------------------------------------------
     Audio: tiny Web Audio wind-chime synth (lazy, muteable, released on exit)
     --------------------------------------------------------------------- */

  function ensureAudio() {
    if (audioMuted) return null;
    if (!audioCtx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try {
        audioCtx = new Ctor();
      } catch (error) {
        audioCtx = null;
        return null;
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try {
        const resumed = audioCtx.resume();
        if (resumed && typeof resumed.catch === 'function') resumed.catch(() => {});
      } catch (error) {
        // Ignore resume rejection; audio simply stays silent.
      }
    }
    return audioCtx;
  }

  function playTone(context, freq, startAt, duration, type, peak) {
    if (!context) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(startAt);
      osc.stop(startAt + duration + 0.03);
      audioNodes.add(osc);
      osc.onended = () => {
        audioNodes.delete(osc);
        try { gain.disconnect(); } catch (error) { /* noop */ }
      };
    } catch (error) {
      // Audio is decorative; ignore synthesis failures.
    }
  }

  function playChime(flower, kind = 'poke') {
    if (audioMuted) return;
    const context = ensureAudio();
    if (!context) return;
    const base = context.currentTime + 0.01;
    const scale = [659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const seed = flower ? flower.seed : Math.random() * 6;
    const n0 = Math.floor(Math.abs(seed * 3) % scale.length);
    if (kind === 'super') {
      [0, 2, 3, 5].forEach((step, i) => {
        playTone(context, scale[(n0 + step) % scale.length], base + i * 0.075, 0.42 - i * 0.04, 'triangle', 0.05);
      });
      return;
    }
    if (kind === 'ui') {
      playTone(context, scale[3], base, 0.28, 'sine', 0.035);
      return;
    }
    playTone(context, scale[n0], base, 0.32, 'sine', 0.04);
    playTone(context, scale[(n0 + 2) % scale.length], base + 0.085, 0.38, 'triangle', 0.03);
  }

  function releaseAudio() {
    for (const node of audioNodes) {
      try { node.stop(); } catch (error) { /* noop */ }
    }
    audioNodes = new Set();
    if (audioCtx) {
      try {
        const closed = audioCtx.close();
        if (closed && typeof closed.catch === 'function') closed.catch(() => {});
      } catch (error) {
        // Ignore close errors.
      }
      audioCtx = null;
    }
  }

  function syncSoundButton() {
    if (!soundButton) return;
    soundButton.classList.toggle('is-muted', audioMuted);
    soundButton.setAttribute('aria-pressed', audioMuted ? 'false' : 'true');
    soundButton.setAttribute('aria-label', audioMuted ? '风铃音效：关' : '风铃音效：开');
    soundButton.title = audioMuted ? '风铃音效已关闭' : '风铃音效已开启';
  }

  function toggleSound() {
    audioMuted = !audioMuted;
    try {
      window.localStorage.setItem(STORAGE_MUTE_KEY, audioMuted ? '1' : '0');
    } catch (error) { /* storage may be blocked */ }
    syncSoundButton();
    if (audioMuted) {
      releaseAudio();
      showStatus('风铃音效已关闭', 1400);
    } else {
      ensureAudio();
      playChime(null, 'ui');
      showStatus('风铃音效已开启', 1400);
    }
  }

  /* ---------------------------------------------------------------------
     Flower model
     --------------------------------------------------------------------- */

  function buildLeaves(rng, kind) {
    const count = kind === 'mushroom' ? 0 : (kind === 'bell' ? 2 : 2 + (rng() < 0.58 ? 1 : 0));
    const leaves = [];
    const positions = [0.27, 0.49, 0.67];
    for (let i = 0; i < count; i += 1) {
      leaves.push({
        t: positions[i],
        side: i % 2 === 0 ? 1 : -1,
        size: (kind === 'bell' ? 1.08 : 0.82) + rng() * 0.32,
        curve: 0.18 + rng() * 0.16
      });
    }
    return leaves;
  }

  function pickKind(rng, superFlower) {
    if (superFlower) return rng() < 0.62 ? 'lotus' : 'star';
    const roll = rng();
    if (roll < 0.24) return 'lotus';
    if (roll < 0.46) return 'daisy';
    if (roll < 0.6) return 'bell';
    if (roll < 0.74) return 'star';
    if (roll < 0.87) return 'dandelion';
    return 'mushroom';
  }

  function createFlower({ x, y, superFlower = false, cluster = false, delay = 0, kind = null, clusterSide = 0 }) {
    const rootX = clamp(x, EDGE_MARGIN, Math.max(EDGE_MARGIN, state.width - EDGE_MARGIN));
    const rootY = clamp(y, state.height * PLANT_ZONE_TOP, Math.max(state.height * PLANT_ZONE_TOP, state.height - PLANT_ZONE_BOTTOM));
    const maxHeight = computeMaxHeight(state.height, rootY);
    const rng = Math.random;
    const palette = superFlower
      ? RADIANT_PALETTE
      : PALETTES[Math.floor(rng() * 4)];
    const chosenKind = kind && FLOWER_KINDS.includes(kind) ? kind : pickKind(rng, superFlower);
    const stemBase = chosenKind === 'mushroom' ? 4.6 : (chosenKind === 'bell' ? 2.6 : 2.8);
    return {
      id: state.nextId++,
      nx: rootX / state.width,
      ny: rootY / state.height,
      maxHeight,
      targetHeight: MIN_HEIGHT,
      height: MIN_HEIGHT,
      targetBend: 0,
      bend: 0,
      grow: 1,
      bloom: 0,
      eligibleSeen: false,
      slowGrow: false,
      forceBloom: false,
      age: 0,
      plantDelay: Math.max(0, delay),
      seed: rng() * Math.PI * 2,
      palette,
      super: superFlower,
      cluster,
      clusterSide,
      kind: chosenKind,
      rings: superFlower ? [12, 8, 5] : (chosenKind === 'daisy' ? [14, 9, 0] : [12, 8, 6]),
      leaves: buildLeaves(rng, chosenKind),
      stemWidth: stemBase + rng() * (chosenKind === 'mushroom' ? 1.2 : 1.6),
      headScaleSeed: 0.94 + rng() * 0.14,
      petalTilt: (rng() - 0.5) * 0.22,
      opacity: 1,
      fading: false,
      fadeDelay: 0,
      fadeSpawned: true,
      pop: state.reduce ? 1 : 0,
      nod: 0,
      nodV: 0,
      lastTargetBend: 0,
      shake: 0,
      poke: 0,
      cache: null,
      cacheScale: 1,
      cacheMinX: 0,
      cacheMinY: 0,
      cacheW: 0,
      cacheH: 0,
      dirty: true,
      reducedSnapped: false
    };
  }

  function addFlower(flower) {
    discardUndo();
    state.flowers.push(flower);
    state.plantedCount += 1;
    trimGardenToCapacity();
    updateUi();
    scheduleSave();
  }

  function trimGardenToCapacity() {
    while (state.flowers.filter((flower) => !flower.fading).length > state.capacity) {
      const oldest = state.flowers.find((flower) => !flower.fading && (!pointer || pointer.flower !== flower))
        || state.flowers.find((flower) => !flower.fading);
      if (!oldest) break;
      startFade(oldest, 0, true);
    }
  }

  function spawnFadeFx(flower) {
    if (state.reduce) return;
    const rootX = flower.nx * state.width;
    const rootY = flower.ny * state.height;
    const headX = rootX + getBendOffset(flower.bend, flower.height, rootX, state.width);
    const headY = rootY - flower.height;
    spawnParticles(flower, 'fade');
    spawnRing(headX, headY, flower.palette.glow, 10, 28, 0.58);
  }

  function startFade(flower, delay = 0, silent = false) {
    if (!flower || flower.fading) return;
    if (state.reduce) {
      removeFlower(flower);
      return;
    }
    flower.fading = true;
    flower.fadeDelay = Math.min(0.15, Math.max(0, delay));
    flower.fadeSpawned = flower.fadeDelay <= 0;
    if (flower.fadeSpawned) spawnFadeFx(flower);
    updateUi();
    if (silent) scheduleSave();
  }

  function releaseCache(flower) {
    if (!flower.cache) return;
    flower.cache.width = 0;
    flower.cache.height = 0;
    flower.cache = null;
  }

  function removeFlower(flower) {
    const index = state.flowers.indexOf(flower);
    if (index >= 0) state.flowers.splice(index, 1);
    if (pointer && pointer.flower === flower) {
      if (pointer.timer) window.clearTimeout(pointer.timer);
      pointer = null;
    }
    releaseCache(flower);
    updateUi();
  }

  function updateUi() {
    if (state.disposed) return;
    const active = state.flowers.filter((flower) => !flower.fading).length;
    const supers = state.flowers.filter((flower) => flower.super && !flower.fading).length;
    root.dataset.flowerCount = String(active);
    root.dataset.plantedCount = String(state.plantedCount);
    root.dataset.superCount = String(supers);
    if (countEl) countEl.textContent = String(state.plantedCount);
    if (undoButton) undoButton.hidden = !state.undoState;
  }

  function showStatus(text, ms = STATUS_MS) {
    if (!whisperEl) return;
    if (statusTimer) {
      window.clearTimeout(statusTimer);
      statusTimer = 0;
    }
    whisperEl.textContent = text;
    whisperEl.classList.add('is-visible');
    statusTimer = window.setTimeout(() => {
      statusTimer = 0;
      whisperEl.classList.remove('is-visible');
      whisperEl.textContent = DEFAULT_HINT;
    }, ms);
  }

  function resetStatus() {
    if (!whisperEl) return;
    if (statusTimer) {
      window.clearTimeout(statusTimer);
      statusTimer = 0;
    }
    whisperEl.classList.remove('is-visible');
    whisperEl.textContent = DEFAULT_HINT;
  }

  function bloomEligible(flower) {
    return flower.forceBloom || canBloom(flower.grow, flower.height, flower.maxHeight);
  }

  function applyReducedSnap(flower) {
    flower.height = flower.targetHeight;
    flower.bend = clampBend(flower.targetBend, flower.nx * state.width, state.width, flower.height);
    flower.grow = computeGrow(flower.height, flower.targetHeight);
    flower.nod = 0;
    flower.nodV = 0;
    flower.pop = 1;
    flower.shake = 0;
    if (flower.bloom > 0 || bloomEligible(flower)) {
      flower.bloom = 1;
    }
    flower.dirty = true;
  }

  /* ---------------------------------------------------------------------
     Persistence (layout only; capped, validated, silent on storage errors)
     --------------------------------------------------------------------- */

  function serializeFlower(flower) {
    const round = (value, digits = 4) => {
      const p = 10 ** digits;
      return Math.round((Number.isFinite(value) ? value : 0) * p) / p;
    };
    return {
      nx: round(flower.nx, 5),
      ny: round(flower.ny, 5),
      hr: round(flower.targetHeight / Math.max(flower.maxHeight, 1), 4),
      bend: round(flower.targetBend, 5),
      kind: flower.kind,
      pal: flower.palette.id,
      sup: flower.super ? 1 : 0,
      clu: flower.cluster ? 1 : 0,
      seed: round(flower.seed, 3),
      sw: round(flower.stemWidth, 2),
      hs: round(flower.headScaleSeed, 3),
      tilt: round(flower.petalTilt, 3),
      leaves: flower.leaves.map((leaf) => ({
        t: round(leaf.t, 3), side: leaf.side, size: round(leaf.size, 3), curve: round(leaf.curve, 3)
      }))
    };
  }

  function saveNow() {
    if (state.suppressSave || state.disposed) return;
    try {
      const active = state.flowers.filter((flower) => !flower.fading && flower.opacity > 0.5);
      if (!active.length) {
        window.localStorage.removeItem(STORAGE_KEY);
        return;
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        v: 2,
        plantedCount: state.plantedCount,
        flowers: active.slice(-STORAGE_MAX).map(serializeFlower)
      }));
    } catch (error) {
      // Storage can be unavailable in private contexts; the garden still works.
    }
  }

  function scheduleSave() {
    if (state.disposed || state.suppressSave) return;
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = 0;
      saveNow();
    }, 140);
  }

  function flushSave() {
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = 0;
    }
    saveNow();
  }

  function deserializeFlower(item) {
    if (!item || typeof item !== 'object') return null;
    const nx = Number(item.nx);
    const ny = Number(item.ny);
    const hr = Number(item.hr);
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(hr)) return null;
    const w = state.width;
    const h = state.height;
    const x = clamp(nx * w, EDGE_MARGIN, Math.max(EDGE_MARGIN, w - EDGE_MARGIN));
    const y = clamp(ny * h, h * PLANT_ZONE_TOP, Math.max(h * PLANT_ZONE_TOP, h - PLANT_ZONE_BOTTOM));
    const palette = PALETTES.find((p) => p.id === item.pal) || null;
    const superFlower = Boolean(item.sup) || (palette && palette.id === 'radiant');
    const flower = createFlower({
      x,
      y,
      superFlower,
      cluster: Boolean(item.clu),
      delay: 0,
      kind: FLOWER_KINDS.includes(item.kind) ? item.kind : null
    });
    if (palette && !superFlower) flower.palette = palette;
    if (Number.isFinite(Number(item.seed))) flower.seed = Number(item.seed);
    if (Number.isFinite(Number(item.sw))) flower.stemWidth = clamp(Number(item.sw), 1.6, 7.5);
    if (Number.isFinite(Number(item.hs))) flower.headScaleSeed = clamp(Number(item.hs), 0.8, 1.2);
    if (Number.isFinite(Number(item.tilt))) flower.petalTilt = clamp(Number(item.tilt), -0.35, 0.35);
    if (Array.isArray(item.leaves) && item.leaves.length <= 4) {
      const cleanLeaves = [];
      for (const leaf of item.leaves) {
        if (!leaf || typeof leaf !== 'object') continue;
        const t = Number(leaf.t);
        const size = Number(leaf.size);
        const curve = Number(leaf.curve);
        if (!Number.isFinite(t) || !Number.isFinite(size) || !Number.isFinite(curve)) continue;
        cleanLeaves.push({
          t: clamp(t, 0.1, 0.9),
          side: leaf.side < 0 ? -1 : 1,
          size: clamp(size, 0.5, 1.6),
          curve: clamp(curve, 0, 0.6)
        });
      }
      flower.leaves = cleanLeaves;
    }
    const rootX = flower.nx * w;
    flower.maxHeight = computeMaxHeight(h, flower.ny * h);
    flower.targetHeight = clampHeight(clamp(hr, 0, 1) * flower.maxHeight, flower.maxHeight);
    flower.height = flower.targetHeight;
    flower.targetBend = clampBend(Number.isFinite(Number(item.bend)) ? Number(item.bend) : 0, rootX, w, flower.targetHeight);
    flower.bend = flower.targetBend;
    flower.lastTargetBend = flower.targetBend;
    flower.grow = 1;
    flower.bloom = 1;
    flower.opacity = 1;
    flower.pop = 1;
    flower.plantDelay = 0;
    flower.eligibleSeen = true;
    flower.fading = false;
    flower.fadeDelay = 0;
    flower.fadeSpawned = true;
    flower.slowGrow = false;
    flower.forceBloom = false;
    flower.dirty = true;
    return flower;
  }

  function restoreGarden() {
    let parsed = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      parsed = JSON.parse(raw);
    } catch (error) {
      return false;
    }
    if (!parsed || parsed.v !== 2 || !Array.isArray(parsed.flowers)) return false;
    const list = parsed.flowers.slice(0, Math.min(state.capacity, STORAGE_MAX));
    state.suppressSave = true;
    let restored = 0;
    for (const item of list) {
      const flower = deserializeFlower(item);
      if (!flower) continue;
      state.flowers.push(flower);
      restored += 1;
    }
    if (restored > 0) {
      const savedPlanted = Number(parsed.plantedCount);
      state.plantedCount = Number.isFinite(savedPlanted) && savedPlanted >= restored
        ? Math.min(savedPlanted, 999)
        : restored;
    }
    state.suppressSave = false;
    return restored > 0;
  }

  /* ---------------------------------------------------------------------
     Particles (fixed object pool; shapes: dot / ring / petal / spark)
     --------------------------------------------------------------------- */

  function spawnParticle({ x, y, vx, vy, life, size, color, gravity = 0, shape = 'dot', grow = 0, rot = 0, spin = 0 }) {
    if (state.reduce) return;
    const slot = state.particles.find((particle) => !particle.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.life = life;
    slot.maxLife = life;
    slot.size = size;
    slot.color = color;
    slot.gravity = gravity;
    slot.shape = shape;
    slot.grow = grow;
    slot.rot = rot;
    slot.spin = spin;
  }

  function spawnRing(x, y, color, size = 8, grow = 26, life = 0.46) {
    spawnParticle({ x, y, vx: 0, vy: 0, life, size, color, gravity: 0, shape: 'ring', grow });
  }

  function spawnParticles(flower, kind) {
    if (state.reduce) return;
    const rootX = flower.nx * state.width;
    const rootY = flower.ny * state.height;
    const bendX = getBendOffset(flower.bend, flower.height, rootX, state.width);
    const headX = rootX + bendX;
    const headY = rootY - flower.height;
    const maxH = flower.maxHeight;
    const pal = flower.palette;
    const accent = state.accent;

    if (kind === 'soil') {
      spawnRing(rootX, rootY - 2, pal.soil, 5, 24, 0.5);
      spawnRing(rootX, rootY - 2, rgba(accent, 0.75), 3, 15, 0.36);
      for (let i = 0; i < 6; i += 1) {
        const angle = -Math.PI * (0.18 + Math.random() * 0.64);
        const speed = 24 + Math.random() * 42;
        spawnParticle({
          x: rootX + (Math.random() - 0.5) * 12,
          y: rootY - 2,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.34 + Math.random() * 0.24,
          size: 1.1 + Math.random() * 1.8,
          color: i % 3 === 0 ? pal.petalLight : pal.soil,
          gravity: 115,
          shape: i % 3 === 0 ? 'spark' : 'dot'
        });
      }
      return;
    }

    if (kind === 'bloom') {
      for (let i = 0; i < 5; i += 1) {
        spawnParticle({
          x: headX + (Math.random() - 0.5) * 18,
          y: headY + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 24,
          vy: -10 - Math.random() * 22,
          life: 0.52 + Math.random() * 0.32,
          size: 1.2 + Math.random() * 1.5,
          color: i % 2 ? pal.petalLight : pal.core,
          gravity: -9,
          shape: i % 3 === 0 ? 'spark' : 'dot'
        });
      }
      return;
    }

    if (kind === 'fade') {
      for (let i = 0; i < 5; i += 1) {
        spawnParticle({
          x: rootX + bendX * (0.3 + Math.random() * 0.6) + (Math.random() - 0.5) * 22,
          y: rootY - flower.height * (0.45 + Math.random() * 0.45),
          vx: (Math.random() - 0.5) * 44,
          vy: -16 - Math.random() * 28,
          life: 0.62 + Math.random() * 0.38,
          size: 2 + Math.random() * 2.6,
          color: i % 2 ? pal.petal : pal.petalLight,
          gravity: 22,
          shape: i % 2 === 0 ? 'petal' : 'spark',
          rot: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 5
        });
      }
      return;
    }

    if (kind === 'pollen') {
      spawnRing(headX, headY, pal.petalLight, 7, 22, 0.38);
      for (let i = 0; i < 7; i += 1) {
        const angle = -Math.PI * (0.12 + Math.random() * 0.76);
        const speed = 26 + Math.random() * 46;
        spawnParticle({
          x: headX + (Math.random() - 0.5) * 10,
          y: headY + (Math.random() - 0.5) * 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.46 + Math.random() * 0.34,
          size: 1.3 + Math.random() * 2,
          color: i % 3 === 0 ? pal.core : (i % 3 === 1 ? pal.petalLight : '#ffffff'),
          gravity: 46,
          shape: i % 2 === 0 ? 'spark' : 'dot',
          rot: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 3
        });
      }
      return;
    }

    if (kind === 'super') {
      const sc = getHeadScale(flower);
      spawnRing(headX, headY, pal.glow, 16 * sc, 58 * sc, 0.62);
      spawnRing(headX, headY, '#ffffff', 8 * sc, 34 * sc, 0.42);
      const total = 22;
      for (let i = 0; i < total; i += 1) {
        const angle = (i / total) * Math.PI * 2 + Math.random() * 0.25;
        const speed = 44 + Math.random() * 98;
        spawnParticle({
          x: headX,
          y: headY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 20,
          life: 0.55 + Math.random() * 0.5,
          size: 1.4 + Math.random() * 2.4,
          color: i % 4 === 0 ? '#ffffff' : (i % 4 === 1 ? pal.core : (i % 4 === 2 ? pal.petal : accent ? `rgb(${accent.r},${accent.g},${accent.b})` : pal.glow)),
          gravity: 28,
          shape: i % 3 === 0 ? 'spark' : (i % 3 === 1 ? 'petal' : 'dot'),
          rot: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 6
        });
      }
      // Staggered extra halo petals for the radiant bloom.
      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2 + flower.seed;
        spawnParticle({
          x: headX + Math.cos(angle) * 16 * sc,
          y: headY + Math.sin(angle) * 12 * sc,
          vx: Math.cos(angle) * 34,
          vy: Math.sin(angle) * 26,
          life: 0.85,
          size: 3.2 * sc,
          color: pal.petalLight,
          gravity: -6,
          shape: 'petal',
          rot: angle,
          spin: 1.4
        });
      }
    }
  }

  /* ---------------------------------------------------------------------
     Cached flower geometry (6 species, layered petals / veins / detail)
     --------------------------------------------------------------------- */

  function getHeadScale(flower) {
    const ratio = clamp(flower.height / Math.max(flower.maxHeight, 1), 0, 1);
    let scale = (0.74 + 0.30 * ratio) * flower.headScaleSeed * (KIND_SCALE[flower.kind] || 1);
    if (flower.super) scale *= 1.42;
    if (flower.cluster) scale *= 0.84;
    return scale;
  }

  function getFlowerHead(flower) {
    const rootX = flower.nx * state.width;
    const rootY = flower.ny * state.height;
    const bendX = getBendOffset(flower.bend, flower.height, rootX, state.width);
    return {
      rootX,
      rootY,
      bendX,
      x: rootX + bendX,
      y: rootY - flower.height
    };
  }

  function getGlowSprite(color) {
    let sprite = glowSpriteCache.get(color);
    if (sprite) return sprite;
    sprite = document.createElement('canvas');
    sprite.width = 96;
    sprite.height = 96;
    const c = sprite.getContext('2d');
    if (!c) return sprite;
    const parsed = parseColor(color) || { r: 255, g: 255, b: 255 };
    const gradient = c.createRadialGradient(48, 48, 2, 48, 48, 46);
    gradient.addColorStop(0, rgba({ r: 255, g: 255, b: 255 }, 0.72));
    gradient.addColorStop(0.24, rgba(parsed, 0.46));
    gradient.addColorStop(0.58, rgba(parsed, 0.16));
    gradient.addColorStop(1, rgba(parsed, 0, 0));
    c.fillStyle = gradient;
    c.fillRect(0, 0, 96, 96);
    glowSpriteCache.set(color, sprite);
    return sprite;
  }

  function quadPoint(x0, y0, cx, cy, x1, y1, t) {
    const u = 1 - t;
    return {
      x: u * u * x0 + 2 * u * t * cx + t * t * x1,
      y: u * u * y0 + 2 * u * t * cy + t * t * y1
    };
  }

  function quadTangent(x0, y0, cx, cy, x1, y1, t) {
    const dx = 2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx);
    const dy = 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy);
    return { x: dx, y: dy };
  }

  function drawLeafShape(c, length, width) {
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(length * 0.28, -width, length * 0.78, -width * 0.72, length, 0);
    c.bezierCurveTo(length * 0.78, width * 0.72, length * 0.28, width, 0, 0);
    c.closePath();
  }

  function petalShape(c, baseR, len, wid) {
    c.beginPath();
    c.moveTo(baseR, 0);
    c.bezierCurveTo(baseR + len * 0.24, -wid, baseR + len * 0.78, -wid * 0.82, baseR + len, 0);
    c.bezierCurveTo(baseR + len * 0.78, wid * 0.82, baseR + len * 0.24, wid, baseR, 0);
    c.closePath();
  }

  function drawRichPetal(c, baseR, len, wid, fill, rim, alpha) {
    const lineW = Math.max(0.65, len * 0.028);
    c.save();
    c.globalAlpha = alpha;
    petalShape(c, baseR, len, wid);
    c.fillStyle = fill;
    c.fill();
    c.globalAlpha = alpha * 0.55;
    c.strokeStyle = rim;
    c.lineWidth = lineW;
    c.stroke();
    // Center vein.
    c.globalAlpha = alpha * 0.55;
    c.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    c.lineWidth = Math.max(0.55, wid * 0.065);
    c.beginPath();
    c.moveTo(baseR + len * 0.2, 0);
    c.lineTo(baseR + len * 0.78, 0);
    c.stroke();
    // Small glossy highlight near the tip.
    c.globalAlpha = alpha * 0.42;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(baseR + len * 0.62, -wid * 0.28, Math.max(0.7, len * 0.11), Math.max(0.5, wid * 0.16), 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawBud(c, flower, scale, grow) {
    const pal = flower.palette;
    const bud = (6 + 7 * clamp(grow, 0, 1)) * scale;
    c.save();
    c.rotate(flower.petalTilt * 0.5);
    // Two sepals.
    c.fillStyle = pal.stem;
    c.globalAlpha = 0.92;
    c.beginPath();
    c.ellipse(0, bud * 0.18, bud * 0.62, bud * 0.46, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 0.78;
    c.beginPath();
    c.moveTo(-bud * 0.5, bud * 0.12);
    c.quadraticCurveTo(-bud * 0.78, -bud * 0.25, -bud * 0.22, -bud * 0.2);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(bud * 0.5, bud * 0.12);
    c.quadraticCurveTo(bud * 0.78, -bud * 0.25, bud * 0.22, -bud * 0.2);
    c.closePath();
    c.fill();
    // Bud body.
    c.globalAlpha = 1;
    c.fillStyle = pal.petal;
    c.beginPath();
    c.ellipse(0, -bud * 0.62, bud * 0.7, bud * 1.18, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 0.72;
    c.strokeStyle = pal.petalLight;
    c.lineWidth = Math.max(0.8, bud * 0.075);
    c.stroke();
    c.globalAlpha = 0.5;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(-bud * 0.22, -bud * 0.88, bud * 0.16, bud * 0.36, -0.3, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 0.9;
    c.fillStyle = pal.core;
    c.beginPath();
    c.arc(0, -bud * 1.55, Math.max(1, bud * 0.16), 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawLotusHead(c, flower, scale, bloom) {
    const pal = flower.palette;
    const delays = [0, 0.16, 0.32];
    const lengths = [33, 24, 15];
    const widths = [11.5, 9.5, 7.2];
    const baseR = [4.2, 3.3, 2.4];
    const counts = flower.super ? [14, 10, 7] : [12, 8, 6];
    const colors = [pal.petal, pal.petalLight, pal.petalCore];
    for (let ring = 0; ring < 3; ring += 1) {
      const delay = delays[ring];
      const local = clamp((bloom - delay) / (1 - delay), 0, 1);
      if (local <= 0) continue;
      const open = easeOutBack(local);
      const count = counts[ring];
      const len = lengths[ring] * scale * (0.2 + 0.8 * open);
      const wid = widths[ring] * scale * (0.45 + 0.55 * clamp(open, 0, 1.25));
      const base = baseR[ring] * scale;
      for (let i = 0; i < count; i += 1) {
        const angle = flower.seed + ring * 0.44 + (i / count) * Math.PI * 2 + flower.petalTilt;
        c.save();
        c.rotate(angle);
        drawRichPetal(c, base, len, wid, colors[ring], pal.petalLight, 0.92 + ring * 0.03);
        c.restore();
      }
    }
    // Golden seed pod with stamen dots.
    const coreR = 8.6 * scale * (0.6 + 0.4 * clamp(bloom, 0, 1));
    c.save();
    c.fillStyle = pal.core;
    c.beginPath();
    c.arc(0, 0, coreR, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = Math.max(0.8, coreR * 0.12);
    c.stroke();
    c.fillStyle = pal.petalLight;
    c.globalAlpha = 0.82;
    c.beginPath();
    c.arc(-coreR * 0.28, -coreR * 0.3, coreR * 0.34, 0, Math.PI * 2);
    c.fill();
    if (bloom > 0.55) {
      c.globalAlpha = 0.8;
      c.fillStyle = pal.petalCore;
      for (let i = 0; i < 6; i += 1) {
        const a = flower.seed + (i / 6) * Math.PI * 2;
        c.beginPath();
        c.arc(Math.cos(a) * coreR * 1.42, Math.sin(a) * coreR * 1.42, Math.max(0.9, coreR * 0.15), 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  function drawDaisyHead(c, flower, scale, bloom) {
    const pal = flower.palette;
    const outerLocal = clamp(bloom / 0.85, 0, 1);
    if (outerLocal > 0) {
      const open = easeOutBack(outerLocal);
      const count = flower.super ? 18 : 14;
      const len = 26 * scale * (0.2 + 0.8 * open);
      const wid = 6.4 * scale * (0.4 + 0.6 * clamp(open, 0, 1.25));
      for (let i = 0; i < count; i += 1) {
        c.save();
        c.rotate(flower.seed + (i / count) * Math.PI * 2 + flower.petalTilt);
        drawRichPetal(c, 5 * scale, len, wid, pal.petal, pal.petalLight, 0.92);
        c.restore();
      }
    }
    const innerLocal = clamp((bloom - 0.2) / 0.8, 0, 1);
    if (innerLocal > 0) {
      const open = easeOutBack(innerLocal);
      const count = 9;
      const len = 15.5 * scale * (0.2 + 0.8 * open);
      const wid = 5.6 * scale * (0.4 + 0.6 * clamp(open, 0, 1.2));
      for (let i = 0; i < count; i += 1) {
        c.save();
        c.rotate(flower.seed + 0.34 + (i / count) * Math.PI * 2 + flower.petalTilt);
        drawRichPetal(c, 3.6 * scale, len, wid, pal.petalLight, '#ffffff', 0.9);
        c.restore();
      }
    }
    const coreR = 9.2 * scale * (0.55 + 0.45 * clamp(bloom, 0, 1));
    c.save();
    c.fillStyle = pal.core;
    c.beginPath();
    c.arc(0, 0, coreR, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = Math.max(0.8, coreR * 0.12);
    c.stroke();
    c.fillStyle = pal.petalLight;
    c.globalAlpha = 0.85;
    c.beginPath();
    c.arc(-coreR * 0.26, -coreR * 0.28, coreR * 0.32, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = pal.petalCore;
    for (let i = 0; i < 7; i += 1) {
      const a = flower.seed + (i / 7) * Math.PI * 2;
      c.beginPath();
      c.arc(Math.cos(a) * coreR * 0.58, Math.sin(a) * coreR * 0.58, Math.max(0.75, coreR * 0.11), 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function drawStarHead(c, flower, scale, bloom) {
    const pal = flower.palette;
    const layers = [
      { delay: 0, len: 31, wid: 8.6, base: 1.8, fill: pal.petal, rim: pal.petalLight },
      { delay: 0.14, len: 18, wid: 5.8, base: 1.2, fill: pal.petalLight, rim: '#ffffff' }
    ];
    for (let ring = 0; ring < layers.length; ring += 1) {
      const layer = layers[ring];
      const local = clamp((bloom - layer.delay) / (1 - layer.delay), 0, 1);
      if (local <= 0) continue;
      const open = easeOutBack(local);
      const len = layer.len * scale * (0.15 + 0.85 * open);
      const wid = layer.wid * scale * (0.4 + 0.6 * clamp(open, 0, 1.25));
      const base = layer.base * scale;
      for (let i = 0; i < 6; i += 1) {
        c.save();
        c.rotate(flower.seed + ring * (Math.PI / 6) + (i / 6) * Math.PI * 2 + flower.petalTilt);
        c.beginPath();
        c.moveTo(base, 0);
        c.quadraticCurveTo(base + len * 0.42, -wid, base + len, 0);
        c.quadraticCurveTo(base + len * 0.42, wid, base, 0);
        c.closePath();
        c.globalAlpha = 0.94;
        c.fillStyle = layer.fill;
        c.fill();
        c.globalAlpha = 0.6;
        c.strokeStyle = layer.rim;
        c.lineWidth = Math.max(0.7, len * 0.035);
        c.stroke();
        c.globalAlpha = 0.55;
        c.strokeStyle = 'rgba(255,255,255,0.8)';
        c.lineWidth = Math.max(0.6, wid * 0.08);
        c.beginPath();
        c.moveTo(base + len * 0.2, 0);
        c.lineTo(base + len * 0.82, 0);
        c.stroke();
        c.restore();
      }
    }
    const coreR = 4.6 * scale * (0.5 + 0.5 * clamp(bloom, 0, 1));
    c.save();
    c.fillStyle = pal.core;
    // Four-point sparkle core.
    c.beginPath();
    c.moveTo(0, -coreR * 2);
    c.quadraticCurveTo(coreR * 0.35, -coreR * 0.35, coreR * 2, 0);
    c.quadraticCurveTo(coreR * 0.35, coreR * 0.35, 0, coreR * 2);
    c.quadraticCurveTo(-coreR * 0.35, coreR * 0.35, -coreR * 2, 0);
    c.quadraticCurveTo(-coreR * 0.35, -coreR * 0.35, 0, -coreR * 2);
    c.closePath();
    c.fill();
    c.fillStyle = '#ffffff';
    c.globalAlpha = 0.85;
    c.beginPath();
    c.arc(0, 0, Math.max(1.2, coreR * 0.5), 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawBellUnit(c, x, y, unit, tilt, alpha) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(unit, unit);
    c.globalAlpha = alpha;
    c.beginPath();
    c.moveTo(-0.22, -0.55);
    c.bezierCurveTo(-0.55, -0.22, -0.74, 0.34, -0.7, 0.62);
    c.quadraticCurveTo(-0.62, 1.02, -0.36, 0.78);
    c.quadraticCurveTo(-0.18, 1.06, 0, 0.78);
    c.quadraticCurveTo(0.18, 1.06, 0.36, 0.78);
    c.quadraticCurveTo(0.62, 1.02, 0.7, 0.62);
    c.bezierCurveTo(0.74, 0.34, 0.55, -0.22, 0.22, -0.55);
    c.closePath();
    c.fillStyle = c._bellFill || '#ffffff';
    c.fill();
    c.globalAlpha = alpha * 0.72;
    c.strokeStyle = c._bellRim || '#ffffff';
    c.lineWidth = 0.09;
    c.stroke();
    c.globalAlpha = alpha * 0.42;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(-0.26, 0.08, 0.12, 0.36, 0.14, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = alpha;
    c.fillStyle = c._bellCore || '#ffe8a0';
    c.beginPath();
    c.arc(0, 0.82, 0.16, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawBellHead(c, flower, scale, bloom) {
    const pal = flower.palette;
    const local = clamp(bloom / 0.85, 0, 1);
    const open = easeOutBack(local);
    const spread = (0.42 + 0.58 * clamp(open, 0, 1.1)) * scale;
    const size = scale * (0.62 + 0.38 * clamp(open, 0, 1.15));
    // Arching twin branches.
    c.save();
    c.strokeStyle = pal.stemLight;
    c.globalAlpha = 0.78;
    c.lineWidth = Math.max(1, 1.5 * scale);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, 1.5 * scale);
    c.quadraticCurveTo(-9 * spread, -5 * spread, -17 * spread, 1.5 * spread);
    c.moveTo(0, 1.5 * scale);
    c.quadraticCurveTo(9 * spread, -5 * spread, 17 * spread, 1.5 * spread);
    c.stroke();
    c.restore();

    // Top little bud.
    c.save();
    c.fillStyle = pal.petalLight;
    c.globalAlpha = 0.9;
    c.beginPath();
    c.ellipse(0, -5.5 * size, 3 * size, 5.2 * size, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = pal.core;
    c.beginPath();
    c.arc(0, -9 * size, 1.4 * size, 0, Math.PI * 2);
    c.fill();
    c.restore();

    if (local > 0) {
      c._bellFill = pal.petalLight;
      c._bellRim = pal.petal;
      c._bellCore = pal.core;
      drawBellUnit(c, -17 * spread, 2 * spread, 8.6 * size, -0.16, 0.96);
      drawBellUnit(c, 17 * spread, 2 * spread, 8.6 * size, 0.16, 0.96);
      drawBellUnit(c, 0, 5.2 * spread, 10.2 * size, 0, 0.98);
      // Tiny gold sparks around the sprays.
      c.save();
      c.fillStyle = pal.core;
      c.globalAlpha = 0.85;
      const sparks = [[-25, 12], [24, 11], [0, 22]];
      for (let i = 0; i < sparks.length; i += 1) {
        const sx = sparks[i][0] * spread * 0.9;
        const sy = sparks[i][1] * size;
        c.beginPath();
        c.arc(sx, sy, Math.max(0.8, 1.1 * scale), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      c._bellFill = null;
      c._bellRim = null;
      c._bellCore = null;
    }
  }

  function drawDandelionHead(c, flower, scale, bloom) {
    const pal = flower.palette;
    const local = clamp(bloom / 0.9, 0, 1);
    if (local <= 0) return;
    const open = easeOutBack(local);
    const radius = 26 * scale * (0.22 + 0.78 * clamp(open, 0, 1.15));
    c.save();
    // Faint outer bubble ring.
    c.globalAlpha = 0.26;
    c.strokeStyle = pal.petalLight;
    c.lineWidth = Math.max(0.7, 0.9 * scale);
    c.setLineDash([2.2 * scale, 3.4 * scale]);
    c.beginPath();
    c.arc(0, 0, radius * 1.12, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);

    // Radial seeds with tiny pappus tufts.
    const seeds = 18;
    for (let i = 0; i < seeds; i += 1) {
      const a = flower.seed + (i / seeds) * Math.PI * 2;
      const len = radius * (0.82 + ((i * 7) % 5) * 0.035);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      c.globalAlpha = 0.46;
      c.strokeStyle = pal.petalLight;
      c.lineWidth = Math.max(0.65, 0.8 * scale);
      c.beginPath();
      c.moveTo(cos * 4 * scale, sin * 4 * scale);
      c.lineTo(cos * len, sin * len);
      c.stroke();
      c.globalAlpha = 0.72;
      c.beginPath();
      for (let k = -1; k <= 1; k += 1) {
        const fan = a + k * 0.42;
        c.moveTo(cos * len, sin * len);
        c.lineTo(cos * len + Math.cos(fan) * 3.6 * scale, sin * len + Math.sin(fan) * 3.6 * scale);
      }
      c.stroke();
      c.globalAlpha = 0.9;
      c.fillStyle = i % 3 === 0 ? pal.core : '#ffffff';
      c.beginPath();
      c.arc(cos * (len + 3.6 * scale), sin * (len + 3.6 * scale), Math.max(0.85, 1.15 * scale), 0, Math.PI * 2);
      c.fill();
    }

    // Core orb.
    const coreR = 7.4 * scale * (0.6 + 0.4 * clamp(bloom, 0, 1));
    c.globalAlpha = 1;
    c.fillStyle = pal.core;
    c.beginPath();
    c.arc(0, 0, coreR, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = Math.max(0.8, coreR * 0.12);
    c.stroke();
    c.fillStyle = pal.petalLight;
    c.globalAlpha = 0.85;
    c.beginPath();
    c.arc(-coreR * 0.28, -coreR * 0.28, coreR * 0.32, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = pal.petalCore;
    for (let i = 0; i < 5; i += 1) {
      const a = flower.seed + (i / 5) * Math.PI * 2;
      c.beginPath();
      c.arc(Math.cos(a) * coreR * 0.55, Math.sin(a) * coreR * 0.55, Math.max(0.7, coreR * 0.12), 0, Math.PI * 2);
      c.fill();
    }
    // A few drifting specks around the orb.
    c.globalAlpha = 0.55;
    c.fillStyle = pal.petalLight;
    const specks = [[-1.28, -0.22, 1.1], [1.32, 0.18, 0.9], [0.18, -1.32, 0.8], [-0.52, 1.3, 0.75]];
    for (let i = 0; i < specks.length; i += 1) {
      c.beginPath();
      c.arc(specks[i][0] * radius, specks[i][1] * radius, Math.max(0.75, specks[i][2] * scale), 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function drawMushroomCap(c, w, h, pal, spots) {
    c.beginPath();
    c.moveTo(-w, 1.4);
    c.bezierCurveTo(-w * 0.96, -h * 0.5, -w * 0.62, -h * 1.08, 0, -h * 1.2);
    c.bezierCurveTo(w * 0.62, -h * 1.08, w * 0.96, -h * 0.5, w, 1.4);
    c.closePath();
    c.fillStyle = pal.petal;
    c.fill();
    c.strokeStyle = pal.petalLight;
    c.lineWidth = Math.max(0.9, w * 0.055);
    c.stroke();
    // Underside gills.
    c.save();
    c.globalAlpha = 0.45;
    c.fillStyle = pal.stem;
    c.beginPath();
    c.ellipse(0, 1.4, w * 0.66, h * 0.2, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = pal.petalLight;
    c.lineWidth = Math.max(0.5, w * 0.028);
    for (let i = -2; i <= 2; i += 1) {
      c.beginPath();
      c.moveTo(i * w * 0.22, 1.2);
      c.lineTo(i * w * 0.16, 1.2 + h * 0.17);
      c.stroke();
    }
    c.restore();
    // Glowing cap spots.
    c.save();
    c.fillStyle = pal.petalLight;
    for (let i = 0; i < spots.length; i += 1) {
      const s = spots[i];
      c.globalAlpha = 0.85;
      c.beginPath();
      c.arc(s[0] * w, s[1] * h, s[2] * w, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function drawMushroomHead(c, flower, scale, bloom) {
    const pal = flower.palette;
    const local = clamp(bloom / 0.7, 0, 1);
    if (local <= 0.02) return;
    const open = 0.62 + 0.38 * easeOutBack(local);
    const capW = 22 * scale * open;
    const capH = 15 * scale * open;
    c.save();
    // Skirt ring on the stalk just below the cap.
    c.globalAlpha = 0.65;
    c.fillStyle = pal.petalLight;
    c.beginPath();
    c.ellipse(0, 7.5 * scale, capW * 0.36, capW * 0.14, 0, 0, Math.PI * 2);
    c.fill();
    // Little companion mushroom on the right.
    c.globalAlpha = 0.82;
    c.strokeStyle = pal.stemLight;
    c.lineWidth = Math.max(1.2, 2.6 * scale);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(capW * 0.86, 22 * scale);
    c.quadraticCurveTo(capW * 0.92, 14 * scale, capW * 0.86, 10 * scale);
    c.stroke();
    c.save();
    c.translate(capW * 0.86, 10 * scale);
    drawMushroomCap(c, capW * 0.42, capH * 0.42, pal, [[-0.3, -0.45, 0.15], [0.32, -0.3, 0.12]]);
    c.restore();
    // Main cap.
    c.globalAlpha = 1;
    drawMushroomCap(c, capW, capH, pal, [
      [-0.48, -0.42, 0.13],
      [0.4, -0.48, 0.11],
      [0.02, -0.78, 0.1],
      [0.58, -0.2, 0.075]
    ]);
    // Warm tiny glow dots on cap.
    c.fillStyle = pal.core;
    c.globalAlpha = 0.9;
    c.beginPath();
    c.arc(-capW * 0.2, -capH * 0.38, Math.max(1, capW * 0.045), 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.arc(capW * 0.28, -capH * 0.26, Math.max(0.8, capW * 0.038), 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawFlowerHead(c, flower, scale, bloom) {
    switch (flower.kind) {
      case 'daisy': drawDaisyHead(c, flower, scale, bloom); break;
      case 'bell': drawBellHead(c, flower, scale, bloom); break;
      case 'star': drawStarHead(c, flower, scale, bloom); break;
      case 'dandelion': drawDandelionHead(c, flower, scale, bloom); break;
      case 'mushroom': drawMushroomHead(c, flower, scale, bloom); break;
      default: drawLotusHead(c, flower, scale, bloom);
    }
  }

  function drawFlowerGeometry(c, flower, bendX) {
    const h = flower.height;
    const headY = -h;
    const scale = getHeadScale(flower);
    const pal = flower.palette;
    const grow = flower.grow;
    const ctrlX = bendX * STEM_CONTROL;
    const ctrlY = headY * STEM_CONTROL;
    const stemW = flower.stemWidth;

    // Stem with soft highlight line.
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = flower.kind === 'mushroom' ? pal.petalLight : pal.stem;
    c.lineWidth = stemW;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(ctrlX, ctrlY, bendX, headY);
    c.stroke();
    c.globalAlpha = flower.kind === 'mushroom' ? 0.45 : 0.55;
    c.strokeStyle = flower.kind === 'mushroom' ? pal.petal : pal.stemLight;
    c.lineWidth = Math.max(1, stemW * 0.34);
    c.beginPath();
    c.moveTo(-stemW * 0.22, 0);
    c.quadraticCurveTo(ctrlX - stemW * 0.22, ctrlY, bendX - stemW * 0.22, headY);
    c.stroke();
    c.restore();

    if (flower.kind === 'mushroom') {
      // Moss / tiny grass tuft at the base instead of leaves.
      c.save();
      c.strokeStyle = pal.leaf;
      c.lineWidth = Math.max(1, 1.6 * scale);
      c.lineCap = 'round';
      c.globalAlpha = 0.86;
      for (let i = -2; i <= 2; i += 1) {
        const gx = i * 3.4 * scale;
        const gh = (5 + (i % 2 === 0 ? 3 : 0)) * scale;
        c.beginPath();
        c.moveTo(gx, 1);
        c.quadraticCurveTo(gx + i * 1.2, -gh * 0.65, gx + i * 2.2, -gh);
        c.stroke();
      }
      c.globalAlpha = 0.85;
      c.fillStyle = pal.leafLight;
      for (let i = -1; i <= 1; i += 1) {
        c.beginPath();
        c.arc(i * 7 * scale, -3 * scale, Math.max(0.8, 1.2 * scale), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    } else {
      // Leaves with center vein and two side veins.
      for (const leaf of flower.leaves) {
        const alpha = smoothstep(leaf.t, leaf.t + 0.2, grow);
        if (alpha <= 0.01) continue;
        const point = quadPoint(0, 0, ctrlX, ctrlY, bendX, headY, leaf.t);
        const tangent = quadTangent(0, 0, ctrlX, ctrlY, bendX, headY, leaf.t);
        const angle = Math.atan2(tangent.y, tangent.x);
        const leafLen = (flower.kind === 'bell' ? 22 : 20) * scale * leaf.size;
        const leafWid = (flower.kind === 'bell' ? 8 : 7) * scale * leaf.size;
        c.save();
        c.translate(point.x, point.y);
        c.rotate(angle + leaf.side * (1.02 + leaf.curve));
        c.globalAlpha = alpha * 0.94;
        drawLeafShape(c, leafLen, leafWid);
        c.fillStyle = pal.leaf;
        c.fill();
        c.globalAlpha = alpha * 0.5;
        c.strokeStyle = pal.leafLight;
        c.lineWidth = Math.max(0.7, 0.9 * scale);
        c.stroke();
        // Veins.
        c.globalAlpha = alpha * 0.48;
        c.beginPath();
        c.moveTo(leafLen * 0.08, 0);
        c.quadraticCurveTo(leafLen * 0.42, -leafWid * 0.06, leafLen * 0.82, 0);
        c.moveTo(leafLen * 0.36, 0);
        c.lineTo(leafLen * 0.56, -leafWid * 0.34);
        c.moveTo(leafLen * 0.5, 0);
        c.lineTo(leafLen * 0.68, leafWid * 0.28);
        c.stroke();
        c.restore();
      }
    }

    if (flower.bloom <= 0.002) {
      c.save();
      c.translate(bendX, headY);
      drawBud(c, flower, scale, grow);
      c.restore();
      return;
    }

    c.save();
    c.translate(bendX, headY);
    drawFlowerHead(c, flower, scale, flower.bloom);
    c.restore();
  }

  function renderFlowerCache(flower) {
    const rootX = flower.nx * state.width;
    const bendX = getBendOffset(flower.bend, flower.height, rootX, state.width);
    const scale = getHeadScale(flower);
    const headR = 46 * scale + 16;
    const pad = 12;
    const minX = Math.min(-flower.stemWidth - 6, bendX - headR) - pad;
    const maxX = Math.max(flower.stemWidth + 6, bendX + headR) + pad;
    const minY = -flower.height - headR - pad;
    const maxY = pad + 6;

    const covers = flower.cache
      && flower.cacheMinX <= minX + 2
      && flower.cacheMinX + flower.cacheW >= maxX - 2
      && flower.cacheMinY <= minY + 2
      && flower.cacheMinY + flower.cacheH >= maxY - 2;

    let cache = flower.cache;
    let c = cache ? cache.getContext('2d') : null;
    if (!covers || !cache || !c) {
      releaseCache(flower);
      const needMinX = minX - 12;
      const needMaxX = maxX + 12;
      const needMinY = minY - 12;
      const needMaxY = maxY + 8;
      const cssW = Math.ceil(needMaxX - needMinX);
      const cssH = Math.ceil(needMaxY - needMinY);
      const scaleCap = Math.min(state.dpr || 1, 1.5);
      cache = document.createElement('canvas');
      cache.width = Math.max(1, Math.ceil(cssW * scaleCap));
      cache.height = Math.max(1, Math.ceil(cssH * scaleCap));
      c = cache.getContext('2d');
      if (!c) {
        flower.dirty = false;
        return;
      }
      flower.cache = cache;
      flower.cacheScale = scaleCap;
      flower.cacheMinX = needMinX;
      flower.cacheMinY = needMinY;
      flower.cacheW = cssW;
      flower.cacheH = cssH;
    }

    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cache.width, cache.height);
    c.setTransform(flower.cacheScale, 0, 0, flower.cacheScale, -flower.cacheMinX * flower.cacheScale, -flower.cacheMinY * flower.cacheScale);
    drawFlowerGeometry(c, flower, bendX);
    flower.dirty = false;
  }

  /* ---------------------------------------------------------------------
     Animation loop
     --------------------------------------------------------------------- */

  function shouldAnimate() {
    if (state.disposed) return false;
    if (pointer && pointer.flower) return true;
    if (state.reduce) {
      return state.flowers.some((flower) => flower.plantDelay > 0
        || Math.abs(flower.height - flower.targetHeight) > 0.25
        || Math.abs(flower.bend - flower.targetBend) > 0.001
        || (flower.bloom < 1 && bloomEligible(flower)));
    }
    return state.flowers.length > 0 || state.particles.some((particle) => particle.active);
  }

  function scheduleLoop() {
    if (state.disposed || state.rafId) return;
    if (document.visibilityState === 'hidden') return;
    if (!state.lastTime) state.lastTime = performance.now();
    state.rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    state.lastTime = 0;
  }

  function tick(now) {
    state.rafId = 0;
    if (state.disposed) return;
    const last = state.lastTime || now;
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05);
    state.lastTime = now;
    updateState(dt, now);
    draw(now);
    if (shouldAnimate()) {
      scheduleLoop();
    } else {
      state.lastTime = 0;
    }
  }

  function updateCritter(nowSec) {
    if (state.reduce || !state.flowers.length) {
      critter.active = false;
      return;
    }
    if (!critter.active) {
      if (nowSec >= critter.nextAt) {
        const candidates = state.flowers.filter((flower) => !flower.fading && flower.plantDelay <= 0 && flower.bloom > 0.75);
        if (candidates.length) {
          const chosen = candidates[Math.floor(Math.random() * candidates.length)];
          critter.active = true;
          critter.kind = Math.random() < 0.58 ? 'butterfly' : 'whale';
          critter.start = nowSec;
          critter.duration = 8.4;
          critter.flowerId = chosen.id;
          critter.side = Math.random() < 0.5 ? -1 : 1;
        } else {
          critter.nextAt = nowSec + 2;
        }
      }
      return;
    }
    const host = state.flowers.find((flower) => flower.id === critter.flowerId);
    if (!host || host.fading || host.bloom < 0.5) {
      critter.active = false;
      critter.nextAt = nowSec + 7;
      return;
    }
    if (nowSec - critter.start > critter.duration) {
      critter.active = false;
      critter.nextAt = nowSec + 8 + Math.random() * 8;
    }
  }

  function updateState(dt, now) {
    if (pointer) {
      pointer.guideAlpha = pointer.dragging
        ? Math.min(1, pointer.guideAlpha + dt / 0.16)
        : 0;
    }

    for (let i = state.flowers.length - 1; i >= 0; i -= 1) {
      const flower = state.flowers[i];
      if (!flower) continue;

      if (flower.plantDelay > 0) {
        flower.plantDelay = Math.max(0, flower.plantDelay - dt);
        if (flower.plantDelay > 0) continue;
      }

      if (flower.fading) {
        if (state.reduce) {
          removeFlower(flower);
          continue;
        }
        if (flower.fadeDelay > 0) {
          flower.fadeDelay = Math.max(0, flower.fadeDelay - dt);
          if (flower.fadeDelay > 0) continue;
        }
        if (!flower.fadeSpawned) {
          flower.fadeSpawned = true;
          spawnFadeFx(flower);
        }
        flower.opacity -= dt / FADE_SECONDS;
        if (flower.opacity <= 0) {
          removeFlower(flower);
          continue;
        }
      }

      const prevHeight = flower.height;
      const prevBend = flower.bend;
      const prevBloom = flower.bloom;

      if (state.reduce) {
        flower.height = flower.targetHeight;
        flower.bend = flower.targetBend;
        flower.grow = computeGrow(flower.height, flower.targetHeight);
        if (flower.bloom > 0 || bloomEligible(flower)) {
          flower.bloom = 1;
        }
        flower.pop = 1;
        flower.nod = 0;
      } else {
        const active = pointer && pointer.flower === flower;
        const dragging = active && pointer.dragging;
        const rate = dragging ? 7.8 : 6;
        const growRatio = dragging ? 2.4 : (flower.slowGrow ? SUPER_SLOW_GROWTH_RATIO : 0.65);
        const maxRate = flower.maxHeight * growRatio;
        flower.height = approach(flower.height, flower.targetHeight, dt, rate, maxRate);
        flower.bend = approach(flower.bend, flower.targetBend, dt, 7, 3.4);
        flower.grow = computeGrow(flower.height, flower.targetHeight);
        const awaitingRelease = active && pointer.holdReady && pointer.dragging;
        const eligible = !awaitingRelease && bloomEligible(flower);
        if (eligible && !flower.eligibleSeen) {
          flower.eligibleSeen = true;
          spawnParticles(flower, 'bloom');
        }
        if (eligible) {
          flower.bloom = stepBloom(flower.bloom, dt, true, 1 / (flower.super ? SUPER_BLOOM_SECONDS : BLOOM_SECONDS));
        }

        // Pop-in scale after the sprout delay.
        if (flower.pop < 1) {
          flower.pop = Math.min(1, flower.pop + dt / 0.3);
        }

        // Elastic head lag / nod spring. When the drag target changes the head
        // drags behind, then springs back (with a little rebound after release).
        const dBend = flower.targetBend - flower.lastTargetBend;
        if (Math.abs(dBend) > 0.0001) {
          flower.nodV -= dBend * flower.height * 6.4;
          flower.lastTargetBend = flower.targetBend;
        }
        const stiffness = 84;
        const damping = 8.6;
        flower.nodV += (-flower.nod * stiffness - flower.nodV * damping) * dt;
        flower.nod = clamp(flower.nod + flower.nodV * dt, -20, 20);

        // Click-shiver & brighten decay.
        if (flower.shake > 0.001) flower.shake *= Math.exp(-5.2 * dt);
        else flower.shake = 0;
        if (flower.poke > 0.001) flower.poke *= Math.exp(-4.2 * dt);
        else flower.poke = 0;
      }

      flower.age += dt;
      if (flower.fading && flower.opacity < 1) flower.dirty = false;

      if (
        Math.abs(flower.height - prevHeight) > 0.02
        || Math.abs(flower.bend - prevBend) > 0.0008
        || Math.abs(flower.bloom - prevBloom) > 0.002
      ) {
        flower.dirty = true;
      }
    }

    for (const particle of state.particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      if (particle.shape === 'ring') continue;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += particle.gravity * dt;
      const drag = Math.exp(-1.4 * dt);
      particle.vx *= drag;
      particle.vy *= drag;
      if (particle.spin) particle.rot += particle.spin * dt;
    }

    updateCritter(now / 1000);
  }

  function drawFireflies(time, front) {
    if (state.reduce) return;
    const w = state.width;
    const h = state.height;
    const t = time / 1000;
    ctx.save();
    for (let i = 0; i < fireflies.length; i += 1) {
      if ((i % 2 === 0) !== front) continue;
      const f = fireflies[i];
      const travel = ((t * f.speed + f.phase) % 1 + 1) % 1;
      const alphaEnv = Math.sin(Math.PI * travel);
      if (alphaEnv <= 0.02) continue;
      const x = f.x * w + Math.sin(t * 0.55 + f.phase * 2.2) * f.drift;
      const y = h * f.y - travel * h * 0.18;
      const blink = 0.55 + 0.45 * Math.sin(t * 2.2 + f.phase * 3.1);
      const alpha = alphaEnv * blink * 0.75;
      const color = f.warm ? '255, 226, 150' : `${state.accent.r}, ${state.accent.g}, ${state.accent.b}`;
      ctx.fillStyle = `rgba(${color}, ${alpha * 0.2})`;
      ctx.beginPath();
      ctx.arc(x, y, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${color}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCritter(time) {
    if (!critter.active || state.reduce) return;
    const host = state.flowers.find((flower) => flower.id === critter.flowerId);
    if (!host) return;
    const elapsed = time / 1000 - critter.start;
    const p = clamp(elapsed / critter.duration, 0, 1);
    const head = getFlowerHead(host);
    const scale = getHeadScale(host);
    const landY = head.y - 27 * scale;
    const fromX = critter.side < 0 ? -30 : state.width + 30;
    const toX = head.x;
    let x = toX;
    let y = landY;
    let alpha = 1;
    if (p < 0.24) {
      const q = easeOutBack(p / 0.24);
      x = fromX + (toX - fromX) * q;
      y = landY - 34 * Math.sin(Math.min(1, p / 0.24) * Math.PI) + 12 * (1 - q);
      alpha = clamp(p / 0.08, 0, 1);
    } else if (p > 0.8) {
      const q = clamp((p - 0.8) / 0.2, 0, 1);
      const toX2 = critter.side < 0 ? -30 : state.width + 30;
      x = toX + (toX2 - toX) * q * q;
      y = landY - 30 * Math.sin(q * Math.PI) - 10 * q;
      alpha = 1 - q * 0.85;
    } else {
      y = landY + Math.sin(elapsed * 3.4) * 1.6;
      x = toX + Math.sin(elapsed * 1.7) * 1.5;
    }
    const pal = host.palette;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1) * 0.88;
    ctx.translate(x, y);
    if (critter.kind === 'butterfly') {
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.018 + host.seed));
      ctx.fillStyle = pal.petalLight;
      ctx.strokeStyle = pal.glow;
      ctx.lineWidth = 1;
      // Pixel wings as two pairs of small blocks.
      ctx.save();
      ctx.scale(1, flap);
      ctx.fillRect(-7, -5, 6, 5);
      ctx.fillRect(1, -5, 6, 5);
      ctx.fillRect(-5.5, 1, 4.5, 4);
      ctx.fillRect(1, 1, 4.5, 4);
      ctx.restore();
      ctx.fillStyle = pal.core;
      ctx.fillRect(-1.2, -4, 2.4, 8);
      // Tiny glow spark.
      ctx.globalAlpha *= 0.34;
      ctx.fillStyle = pal.glow;
      ctx.beginPath();
      ctx.arc(0, 0, 11 + Math.sin(time * 0.006) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Mini pixel whale silhouette.
      ctx.fillStyle = 'rgba(6, 24, 40, 0.85)';
      ctx.strokeStyle = pal.glow;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(15, -5);
      ctx.lineTo(13, 0);
      ctx.lineTo(15, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.core;
      ctx.fillRect(-5.5, -2, 1.6, 1.6);
      // Spout pixel dots.
      ctx.fillStyle = pal.petalLight;
      ctx.globalAlpha *= 0.7;
      ctx.fillRect(-2, -10 - Math.sin(time * 0.004) * 1.6, 1.4, 1.4);
      ctx.fillRect(1, -12 - Math.sin(time * 0.004 + 0.6) * 1.6, 1.2, 1.2);
    }
    ctx.restore();
  }

  function draw(time) {
    if (!ctx || state.width <= 0 || state.height <= 0) return;
    const w = state.width;
    const h = state.height;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (state.bgCanvas) {
      ctx.drawImage(state.bgCanvas, 0, 0, w, h);
    }

    drawFireflies(time, false);

    for (const flower of state.flowers) {
      if (flower.plantDelay > 0) continue;
      if (flower.dirty || !flower.cache) renderFlowerCache(flower);
      if (!flower.cache) continue;

      const rootX = flower.nx * w;
      const rootY = flower.ny * h;
      const safeH = Math.max(flower.height, 1);
      const ratio = flower.height / Math.max(flower.maxHeight, 1);
      const sway = state.reduce
        ? 0
        : (Math.sin(time * 0.0008 + flower.seed) * 2.7 + Math.sin(time * 0.0017 + flower.seed * 1.7) * 0.9) * ratio;
      const shakeShift = state.reduce ? 0 : Math.sin(time * 0.028 + flower.seed) * 6.5 * flower.shake;
      const totalShift = sway + (state.reduce ? 0 : flower.nod) + shakeShift;
      const shear = -totalShift / safeH;
      const scale = getHeadScale(flower);
      const popScale = state.reduce ? 1 : (0.62 + 0.38 * easeOutBack(clamp(flower.pop, 0, 1)));
      // Keep head anchored roughly where the cache expects while pop-in scales around root.
      const cacheShear = state.reduce ? 0 : (shear / Math.max(popScale, 0.3)) * 0.45;

      const headX = rootX + getBendOffset(flower.bend, flower.height, rootX, w);
      const headY = rootY - flower.height;

      // Backlight glow (pre-rendered sprite; no blur filter).
      const glowSize = (flower.super ? 196 : 152) * scale * (0.86 + 0.16 * clamp(flower.bloom, 0, 1));
      const baseGlow = flower.bloom > 0 ? 0.26 + 0.3 * flower.bloom : 0.17;
      const glowAlpha = clamp(baseGlow + flower.poke * 0.5 + (flower.super ? 0.12 : 0), 0, 0.95) * flower.opacity;
      ctx.save();
      ctx.globalAlpha = glowAlpha;
      ctx.drawImage(getGlowSprite(flower.palette.glow), headX - glowSize / 2, headY - glowSize / 2, glowSize, glowSize);
      ctx.restore();

      // Super-bloom rotating halo.
      if (flower.super && flower.bloom > 0.08 && !state.reduce) {
        const radius = 36 * scale * (0.88 + 0.16 * flower.bloom);
        ctx.save();
        ctx.translate(headX, headY);
        ctx.rotate(time * 0.00032 + flower.seed);
        ctx.globalAlpha = 0.24 * flower.bloom * flower.opacity;
        ctx.strokeStyle = flower.palette.glow;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 6; i += 1) {
          ctx.rotate((Math.PI * 2) / 6);
          ctx.beginPath();
          ctx.ellipse(radius * 0.56, 0, radius * 0.32, radius * 0.11, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(rootX, rootY);
      ctx.transform(1, 0, cacheShear, 1, 0, 0);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = clamp(flower.opacity, 0, 1);
      ctx.drawImage(flower.cache, flower.cacheMinX, flower.cacheMinY, flower.cacheW, flower.cacheH);
      ctx.restore();
    }

    drawFireflies(time, true);
    drawCritter(time);

    if (pointer && pointer.flower && pointer.dragging) {
      drawDragGuide(pointer);
    }
    if (pointer && !pointer.dragging && !state.reduce) {
      drawHoldRing(pointer, time);
    }
    drawParticles();
  }

  function drawDragGuide(activePointer) {
    const flower = activePointer.flower;
    const rootX = flower.nx * state.width;
    const rootY = flower.ny * state.height;
    const headX = rootX + getBendOffset(flower.targetBend, flower.targetHeight, rootX, state.width);
    const headY = rootY - flower.targetHeight;
    const alpha = (activePointer.guideAlpha || 0) * (state.reduce ? 0.55 : 1);

    ctx.save();
    ctx.globalAlpha = alpha * 0.32;
    ctx.strokeStyle = flower.palette.glow;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(rootX, rootY);
    ctx.lineTo(headX, headY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.globalAlpha = alpha * 0.72;
    ctx.beginPath();
    ctx.arc(rootX, rootY, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.38;
    ctx.beginPath();
    ctx.arc(rootX, rootY, 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.82;
    ctx.fillStyle = flower.palette.petalLight;
    ctx.beginPath();
    ctx.arc(headX, headY, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHoldRing(activePointer, now) {
    const elapsed = now - activePointer.downAt;
    if (elapsed < 0) return;
    const held = activePointer.holdReady || elapsed >= SUPER_HOLD_MS;
    const progress = held ? 1 : clamp(elapsed / SUPER_HOLD_MS, 0, 1);
    const pulse = held ? 1 + Math.sin(now * 0.012) * 0.06 : 1;
    const radius = (17 + progress * 9) * pulse;
    const cx = activePointer.startX;
    const cy = activePointer.startY;
    ctx.save();
    // Outer guide ring.
    ctx.globalAlpha = 0.25 + progress * 0.4;
    ctx.strokeStyle = held ? 'rgba(255, 240, 180, 0.8)' : 'rgba(255, 246, 196, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    // Progress arc.
    ctx.strokeStyle = held ? '#fff4c4' : '#ffe8a3';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
    // Center swelling bud + six tiny petals when armed.
    ctx.globalAlpha = 0.5 + progress * 0.45;
    ctx.fillStyle = '#fff3c2';
    ctx.beginPath();
    ctx.arc(cx, cy, 3 + progress * 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (progress > 0.25) {
      ctx.globalAlpha = progress * 0.75;
      ctx.strokeStyle = '#ffe8a3';
      ctx.lineWidth = 1.2;
      const petals = 6;
      const turn = now * 0.0012;
      for (let i = 0; i < petals; i += 1) {
        const a = turn + (i / petals) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * (radius + 5), cy + Math.sin(a) * (radius + 5), 4.6 * progress, 1.8 * progress, a, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawParticles() {
    for (const particle of state.particles) {
      if (!particle.active) continue;
      const k = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.save();
      if (particle.shape === 'ring') {
        const progress = 1 - k;
        const ease = 1 - Math.pow(1 - progress, 2);
        const radius = particle.size + particle.grow * ease;
        ctx.globalAlpha = k * 0.72;
        ctx.strokeStyle = particle.color;
        ctx.lineWidth = 0.8 + k * 1.9;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (particle.shape === 'petal') {
        ctx.globalAlpha = k * 0.86;
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rot || 0);
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, particle.size, particle.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (particle.shape === 'spark') {
        const s = particle.size * (0.6 + k * 0.8);
        ctx.globalAlpha = k * 0.92;
        ctx.fillStyle = particle.color;
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rot || 0);
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.8);
        ctx.lineTo(s * 0.5, -s * 0.5);
        ctx.lineTo(s * 1.8, 0);
        ctx.lineTo(s * 0.5, s * 0.5);
        ctx.lineTo(0, s * 1.8);
        ctx.lineTo(-s * 0.5, s * 0.5);
        ctx.lineTo(-s * 1.8, 0);
        ctx.lineTo(-s * 0.5, -s * 0.5);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.globalAlpha = k * 0.88;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* ---------------------------------------------------------------------
     Pointer gestures
     --------------------------------------------------------------------- */

  function pointFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (state.width / Math.max(rect.width, 1)),
      y: (event.clientY - rect.top) * (state.height / Math.max(rect.height, 1))
    };
  }

  function findFlowerAt(x, y) {
    for (let i = state.flowers.length - 1; i >= 0; i -= 1) {
      const flower = state.flowers[i];
      if (flower.fading || flower.plantDelay > 0 || flower.grow < 0.3) continue;
      const head = getFlowerHead(flower);
      const radius = Math.max(17, 27 * getHeadScale(flower) * (flower.bloom > 0.15 ? 1 : 0.72));
      if (Math.hypot(x - head.x, y - head.y) <= radius) return flower;
    }
    return null;
  }

  function pokeFlower(flower) {
    if (!flower || flower.fading) return;
    state.pokes += 1;
    flower.poke = 1;
    if (state.reduce) {
      flower.poke = 1;
      playChime(flower, 'poke');
      scheduleLoop();
      return;
    }
    flower.shake = 1;
    flower.nodV += (Math.random() < 0.5 ? -1 : 1) * 46;
    const head = getFlowerHead(flower);
    spawnParticles(flower, 'pollen');
    spawnRing(head.x, head.y, flower.palette.glow, 8, 24, 0.42);
    playChime(flower, 'poke');
    scheduleLoop();
  }

  function createClusterCompanions() {
    const centerFlower = pointer && pointer.flower ? pointer.flower : state.flowers[state.flowers.length - 1];
    if (!centerFlower) return;
    const cx = centerFlower.nx * state.width;
    const cy = centerFlower.ny * state.height;
    const offset = { dx: 20, dy: 5, delay: 0.2 };
    const companion = createFlower({
      x: cx + offset.dx + (Math.random() - 0.5) * 6,
      y: cy + offset.dy + (Math.random() - 0.5) * 5,
      cluster: true,
      clusterSide: 1,
      delay: state.reduce ? 0 : offset.delay
    });
    const companionRootX = companion.nx * state.width;
    companion.targetHeight = clampHeight(companion.maxHeight * (0.44 + Math.random() * 0.12), companion.maxHeight);
    companion.targetBend = clampBend((Math.random() - 0.5) * 0.18, companionRootX, state.width, companion.targetHeight);
    if (state.reduce) applyReducedSnap(companion);
    addFlower(companion);
  }

  function armSuperBloom(activePointer) {
    if (!activePointer || activePointer.holdReady) return;
    const flower = activePointer.flower;
    if (!flower) return;
    activePointer.holdReady = true;
    if (activePointer.timer) {
      window.clearTimeout(activePointer.timer);
      activePointer.timer = 0;
    }
    activePointer.guideAlpha = 0;

    flower.super = true;
    flower.cluster = false;
    flower.palette = RADIANT_PALETTE;
    flower.rings = [12, 8, 5];
    flower.maxHeight = computeMaxHeight(state.height, flower.ny * state.height);
    flower.dirty = true;
    releaseCache(flower);
    lastTap = null;
    const head = getFlowerHead(flower);
    spawnRing(head.x, head.y, '#fff2b8', 12, 30, 0.5);
    updateUi();
    scheduleSave();
    scheduleLoop();
  }

  function beginSuperRelease(activePointer, dragged) {
    const flower = activePointer.flower;
    if (!flower) return;
    flower.maxHeight = computeMaxHeight(state.height, flower.ny * state.height);
    const rootX = flower.nx * state.width;
    flower.super = true;
    flower.cluster = false;
    flower.palette = RADIANT_PALETTE;
    flower.rings = [12, 8, 5];
    flower.eligibleSeen = false;
    flower.bloom = 0;

    if (dragged) {
      // Long-press then drag: keep the dragged height / bend and bloom no matter how short it is.
      flower.forceBloom = true;
      flower.slowGrow = false;
      flower.targetHeight = clampHeight(flower.targetHeight, flower.maxHeight);
      flower.targetBend = clampBend(flower.targetBend, rootX, state.width, flower.targetHeight);
    } else {
      // Long-press and release in place: slowly grow to the super bloom height and open ring by ring.
      flower.forceBloom = false;
      flower.slowGrow = true;
      flower.targetHeight = clampHeight(flower.maxHeight * SUPER_HEIGHT_RATIO, flower.maxHeight);
      flower.targetBend = 0;
    }

    flower.dirty = true;
    releaseCache(flower);
    if (state.reduce) {
      applyReducedSnap(flower);
    } else {
      spawnParticles(flower, 'super');
      playChime(flower, 'super');
    }
    updateUi();
    scheduleSave();
    scheduleLoop();
  }

  function finishDrag() {
    if (!pointer) return;
    const activePointer = pointer;
    if (activePointer.timer) {
      window.clearTimeout(activePointer.timer);
      activePointer.timer = 0;
    }
    pointer = null;

    const flower = activePointer.flower;
    if (!flower || !state.flowers.includes(flower)) {
      scheduleLoop();
      return;
    }

    if (activePointer.holdReady) {
      beginSuperRelease(activePointer, activePointer.dragging);
    } else if (!activePointer.dragging) {
      const elapsed = performance.now() - activePointer.downAt;
      if (elapsed >= SUPER_HOLD_MS) {
        // Fallback when the timer callback was delayed by a heavy frame.
        armSuperBloom(activePointer);
        beginSuperRelease(activePointer, false);
      } else {
        const rootX = flower.nx * state.width;
        const limits = getBendLimits(rootX, state.width, flower.maxHeight);
        const plan = randomClickPlan(flower.maxHeight, limits, Math.random, flower.cluster);
        flower.targetHeight = plan.height;
        flower.targetBend = plan.bend;
        flower.nodV -= (flower.targetBend - flower.lastTargetBend) * flower.height * 4;
      }
    } else {
      // Release rebound: head swings back and settles.
      const dir = Math.sign(activePointer.lastX - activePointer.startX) || 1;
      flower.nodV += clamp((flower.bend - flower.targetBend) * flower.height * 8, -70, 70) + dir * 34;
    }

    if (state.reduce) applyReducedSnap(flower);
    flower.dirty = true;
    scheduleSave();
    scheduleLoop();
  }

  function onPointerDown(event) {
    if (state.disposed) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (pointer) return;
    const point = pointFromEvent(event);

    // Audio context may only start inside a user gesture; initialize lazily.
    ensureAudio();

    // Tap an existing bloom: shiver + pollen + wind chime, never plant inside it.
    const hitFlower = findFlowerAt(point.x, point.y);
    if (hitFlower) {
      event.preventDefault();
      pokeFlower(hitFlower);
      hideCursor();
      return;
    }

    if (!isPlantablePoint(point.x, point.y, state.width, state.height)) return;
    event.preventDefault();
    hideCursor();

    const rootPoint = clampRootPoint(point.x, point.y, state.width, state.height);
    const now = performance.now();
    const isDouble = Boolean(
      lastTap
      && now - lastTap.time <= DOUBLE_TAP_MS
      && Math.hypot(point.x - lastTap.x, point.y - lastTap.y) <= DOUBLE_TAP_DIST
    );

    if (isDouble) {
      const first = lastTap.flower;
      if (first && state.flowers.includes(first) && !first.fading) {
        first.cluster = true;
        first.targetHeight = clampHeight(first.maxHeight * 0.52, first.maxHeight);
        first.targetBend = clampBend(first.targetBend, first.nx * state.width, state.width, first.targetHeight);
        first.dirty = true;
        if (state.reduce) applyReducedSnap(first);
      }
    }

    const flower = createFlower({
      x: rootPoint.x,
      y: rootPoint.y,
      cluster: isDouble,
      delay: state.reduce ? 0 : (isDouble ? 0.1 : 0)
    });
    addFlower(flower);
    showStatus(WHISPER_TEXT, WHISPER_MS);
    if (!state.reduce) spawnParticles(flower, 'soil');

    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      // Pointer capture can fail for synthetic events; dragging still works inside the canvas.
    }

    pointer = {
      id: event.pointerId,
      flower,
      startX: point.x,
      startY: point.y,
      lastX: point.x,
      lastY: point.y,
      downAt: now,
      dragging: false,
      holdReady: false,
      guideAlpha: 0,
      timer: 0
    };

    pointer.timer = window.setTimeout(() => {
      if (!pointer || pointer.dragging || pointer.holdReady) return;
      if (Math.hypot(pointer.lastX - pointer.startX, pointer.lastY - pointer.startY) <= DRAG_THRESHOLD) {
        armSuperBloom(pointer);
      }
    }, SUPER_HOLD_MS);

    if (isDouble) {
      lastTap = null;
      createClusterCompanions();
    } else {
      lastTap = { time: now, x: point.x, y: point.y, flower };
    }

    scheduleLoop();
  }

  function onPointerMove(event) {
    if (state.disposed) return;
    if (!pointer || event.pointerId !== pointer.id) {
      updateHover(event);
      return;
    }
    if (event.cancelable) event.preventDefault();
    const point = pointFromEvent(event);
    pointer.lastX = point.x;
    pointer.lastY = point.y;

    const distance = Math.hypot(point.x - pointer.startX, point.y - pointer.startY);
    if (!pointer.dragging && distance > DRAG_THRESHOLD) {
      pointer.dragging = true;
      if (pointer.timer) {
        window.clearTimeout(pointer.timer);
        pointer.timer = 0;
      }
    }

    if (!pointer.dragging) return;
    const flower = pointer.flower;
    if (!flower) return;
    const rootX = flower.nx * state.width;
    const rootY = flower.ny * state.height;
    const target = computeDragTarget({
      pointerX: point.x,
      pointerY: point.y,
      rootX,
      rootY,
      maxHeight: flower.maxHeight,
      stageW: state.width
    });
    flower.targetHeight = target.height;
    flower.targetBend = target.bend;
    if (state.reduce) applyReducedSnap(flower);
    flower.dirty = true;
    scheduleLoop();
  }

  function onPointerUp(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (event.cancelable) event.preventDefault();
    finishDrag();
  }

  function onPointerCancel(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    finishDrag();
  }

  function onWindowBlur() {
    if (pointer) finishDrag();
  }

  function updateHover(event) {
    if (event.pointerType !== 'mouse' || !cursorEl) return;
    const point = pointFromEvent(event);
    const hit = findFlowerAt(point.x, point.y);
    const inside = Boolean(hit) || isPlantablePoint(point.x, point.y, state.width, state.height);
    cursorEl.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`;
    cursorEl.classList.toggle('is-visible', inside);
    cursorEl.classList.toggle('is-poke', Boolean(hit));
  }

  function hideCursor() {
    if (cursorEl) {
      cursorEl.classList.remove('is-visible');
      cursorEl.classList.remove('is-poke');
    }
  }

  function onPointerLeave(event) {
    if (event.pointerType === 'mouse') hideCursor();
  }

  /* ---------------------------------------------------------------------
     Clear (two-step confirm + undo), visibility, motion preference, appearance
     --------------------------------------------------------------------- */

  function setClearLabel(armed) {
    if (clearFullEl) clearFullEl.textContent = armed ? '确认清空' : '清空花园';
    if (clearShortEl) clearShortEl.textContent = armed ? '确认' : '清空';
    if (clearButton) {
      clearButton.classList.toggle('is-arming', armed);
      clearButton.setAttribute('aria-label', armed ? '再次点击确认清空花园' : '清空花园');
    }
  }

  function disarmClear() {
    if (clearArmTimer) {
      window.clearTimeout(clearArmTimer);
      clearArmTimer = 0;
    }
    if (!state.clearArmed) return;
    state.clearArmed = false;
    setClearLabel(false);
  }

  function discardUndo() {
    if (undoTimer) {
      window.clearTimeout(undoTimer);
      undoTimer = 0;
    }
    if (state.undoState) {
      state.undoState = null;
      updateUi();
    }
  }

  function snapshotForUndo() {
    const active = state.flowers.filter((flower) => !flower.fading).slice(0, MAX_UNDO);
    return {
      plantedCount: state.plantedCount,
      flowers: active.map(serializeFlower)
    };
  }

  function performClear() {
    if (state.disposed) return;
    if (pointer) {
      if (pointer.timer) window.clearTimeout(pointer.timer);
      pointer = null;
    }
    lastTap = null;
    hideCursor();

    const activeFlowers = state.flowers.filter((flower) => !flower.fading);
    if (!activeFlowers.length) {
      resetStatus();
      scheduleSave();
      return;
    }
    const snapshot = snapshotForUndo();
    state.plantedCount = 0;
    state.undoState = snapshot;
    if (undoTimer) window.clearTimeout(undoTimer);
    undoTimer = window.setTimeout(() => {
      undoTimer = 0;
      discardUndo();
      if (whisperEl && whisperEl.classList.contains('is-visible')) resetStatus();
    }, UNDO_MS);
    showStatus('已清空 · 可撤销', UNDO_MS);

    if (state.reduce) {
      for (const flower of state.flowers.slice()) removeFlower(flower);
    } else {
      let order = 0;
      for (const flower of state.flowers) {
        if (!flower.fading) {
          startFade(flower, Math.min(0.15, order * 0.022), false);
          order += 1;
        }
      }
    }
    updateUi();
    scheduleSave();
    scheduleLoop();
  }

  function onClearClick() {
    if (state.disposed) return;
    const hasFlowers = state.flowers.some((flower) => !flower.fading);
    if (!hasFlowers) {
      disarmClear();
      resetStatus();
      return;
    }
    if (!state.clearArmed) {
      state.clearArmed = true;
      setClearLabel(true);
      showStatus('再点一次确认清空', CLEAR_ARM_MS);
      if (clearArmTimer) window.clearTimeout(clearArmTimer);
      clearArmTimer = window.setTimeout(() => {
        clearArmTimer = 0;
        state.clearArmed = false;
        setClearLabel(false);
        if (whisperEl && whisperEl.textContent === '再点一次确认清空') resetStatus();
      }, CLEAR_ARM_MS);
      return;
    }
    disarmClear();
    performClear();
  }

  function undoClear() {
    if (state.disposed || !state.undoState) return;
    const snapshot = state.undoState;
    state.undoState = null;
    if (undoTimer) {
      window.clearTimeout(undoTimer);
      undoTimer = 0;
    }
    state.suppressSave = true;
    for (const flower of state.flowers.slice()) removeFlower(flower);
    state.flowers.length = 0;
    for (const item of snapshot.flowers) {
      const flower = deserializeFlower(item);
      if (flower) state.flowers.push(flower);
    }
    state.plantedCount = snapshot.plantedCount;
    state.suppressSave = false;
    updateUi();
    showStatus('花园已恢复', 1800);
    scheduleSave();
    scheduleLoop();
  }

  /* ---------------------------------------------------------------------
     Postcard export (1200×800, pure local Canvas)
     --------------------------------------------------------------------- */

  function buildPostcardCanvas() {
    const EW = 1200;
    const EH = 800;
    const out = document.createElement('canvas');
    out.width = EW;
    out.height = EH;
    const c = out.getContext('2d');
    if (!c) return null;
    paintBackdrop(c, EW, EH, state.accent);

    const s = clamp(EH / Math.max(state.height, 1), 1.02, 2.05);
    const visible = state.flowers.filter((flower) => !flower.fading && flower.opacity > 0.3).slice(0, STORAGE_MAX);
    for (const flower of visible) {
      if (flower.dirty || !flower.cache) renderFlowerCache(flower);
      if (!flower.cache) continue;
      const rootX = 74 + flower.nx * (EW - 148);
      const nySpan = clamp((flower.ny - PLANT_ZONE_TOP) / Math.max(1 - PLANT_ZONE_TOP, 0.01), 0, 1);
      const rootY = EH * (0.765 + nySpan * 0.15);
      const scale = getHeadScale(flower);
      // Backlight glow on the postcard as well.
      const glowSize = (flower.super ? 196 : 152) * scale * s;
      const bendOff = getBendOffset(flower.bend, flower.height, flower.nx * state.width, state.width);
      const hx = rootX + bendOff * s;
      const hy = rootY - flower.height * s;
      c.save();
      c.globalAlpha = clamp(0.28 + 0.26 * clamp(flower.bloom, 0, 1), 0, 0.8);
      c.drawImage(getGlowSprite(flower.palette.glow), hx - glowSize / 2, hy - glowSize / 2, glowSize, glowSize);
      c.restore();
      if (flower.super) {
        c.save();
        c.translate(hx, hy);
        c.rotate(flower.seed);
        c.globalAlpha = 0.3;
        c.strokeStyle = flower.palette.glow;
        c.lineWidth = 1.6;
        const rr = 38 * scale * s;
        c.beginPath();
        c.arc(0, 0, rr, 0, Math.PI * 2);
        c.stroke();
        for (let i = 0; i < 6; i += 1) {
          c.rotate(Math.PI / 3);
          c.beginPath();
          c.ellipse(rr * 0.56, 0, rr * 0.32, rr * 0.11, 0, 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
      }
      c.save();
      c.translate(rootX, rootY);
      c.scale(s, s);
      c.drawImage(flower.cache, flower.cacheMinX, flower.cacheMinY, flower.cacheW, flower.cacheH);
      c.restore();
    }

    // Subtle vignette + caption typography.
    const topShade = c.createLinearGradient(0, 0, 0, 170);
    topShade.addColorStop(0, 'rgba(2, 8, 16, 0.66)');
    topShade.addColorStop(1, 'rgba(2, 8, 16, 0)');
    c.fillStyle = topShade;
    c.fillRect(0, 0, EW, 170);
    const bottomShade = c.createLinearGradient(0, EH - 150, 0, EH);
    bottomShade.addColorStop(0, 'rgba(2, 8, 16, 0)');
    bottomShade.addColorStop(1, 'rgba(2, 8, 16, 0.62)');
    c.fillStyle = bottomShade;
    c.fillRect(0, EH - 150, EW, 150);
    c.strokeStyle = rgba(state.accent, 0.26);
    c.lineWidth = 1.5;
    c.strokeRect(24.5, 24.5, EW - 49, EH - 49);

    c.fillStyle = rgba(state.accent, 0.92);
    c.font = '700 30px "Cascadia Code", "SFMono-Regular", Consolas, monospace';
    c.textBaseline = 'top';
    c.fillText('GLOW_GARDEN.EXE', 48, 44);
    c.fillStyle = 'rgba(226, 246, 250, 0.78)';
    c.font = '15px "Microsoft YaHei", "PingFang SC", sans-serif';
    c.fillText('微光花园 · 此刻的微光明信片', 49, 88);

    const now = new Date();
    const y = now.getFullYear();
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const dateLabel = `${y}.${mo}.${d}`;
    c.textAlign = 'right';
    c.fillStyle = 'rgba(226, 246, 250, 0.72)';
    c.font = '16px "Cascadia Code", Consolas, monospace';
    c.fillText(dateLabel, EW - 48, EH - 62);
    c.fillStyle = 'rgba(226, 246, 250, 0.46)';
    c.font = '13px "Cascadia Code", Consolas, monospace';
    c.fillText(`LOOSECK // ${visible.length} BLOOMS`, EW - 48, EH - 38);
    return out;
  }

  function postcardBlob() {
    return new Promise((resolve) => {
      const out = buildPostcardCanvas();
      if (!out) {
        resolve(null);
        return;
      }
      try {
        out.toBlob((blob) => resolve(blob), 'image/png');
      } catch (error) {
        resolve(null);
      }
    });
  }

  async function exportInfo() {
    const blob = await postcardBlob();
    if (!blob) return null;
    return { type: blob.type, size: blob.size, width: 1200, height: 800 };
  }

  async function downloadPostcard() {
    showStatus('正在打包明信片…', 900);
    const blob = await postcardBlob();
    if (state.disposed) return;
    if (!blob) {
      showStatus('导出失败，请稍后再试', 1600);
      return;
    }
    try {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      link.href = url;
      link.download = `glow-garden-${stamp}.png`;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => {
        try { URL.revokeObjectURL(url); } catch (error) { /* noop */ }
      }, 1500);
      showStatus('明信片已导出', 1800);
    } catch (error) {
      showStatus('导出失败，请稍后再试', 1600);
    }
  }

  function onVisibilityChange() {
    if (state.disposed) return;
    if (document.visibilityState === 'hidden') {
      flushSave();
      stopLoop();
      if (pointer) finishDrag();
    } else {
      state.lastTime = performance.now();
      scheduleLoop();
    }
  }

  function onMotionChange() {
    if (state.disposed) return;
    state.reduce = motionQuery.matches;
    if (state.reduce) {
      for (const particle of state.particles) particle.active = false;
      critter.active = false;
      for (const flower of state.flowers.slice()) {
        if (flower.fading) removeFlower(flower);
        else applyReducedSnap(flower);
      }
      updateUi();
      draw(performance.now());
      if (shouldAnimate()) scheduleLoop();
    } else {
      scheduleLoop();
    }
  }

  function onAppearanceChange() {
    if (state.disposed) return;
    state.accent = readAccent();
    buildBackground();
    draw(performance.now());
    if (shouldAnimate()) scheduleLoop();
  }

  /* ---------------------------------------------------------------------
     Boot
     --------------------------------------------------------------------- */

  canvas.addEventListener('pointerdown', onPointerDown, { signal });
  canvas.addEventListener('pointermove', onPointerMove, { signal });
  canvas.addEventListener('pointerup', onPointerUp, { signal });
  canvas.addEventListener('pointercancel', onPointerCancel, { signal });
  canvas.addEventListener('lostpointercapture', onPointerCancel, { signal });
  canvas.addEventListener('pointerleave', onPointerLeave, { signal });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
  clearButton?.addEventListener('click', onClearClick, { signal });
  undoButton?.addEventListener('click', undoClear, { signal });
  soundButton?.addEventListener('click', toggleSound, { signal });
  exportButton?.addEventListener('click', () => { downloadPostcard(); }, { signal });
  window.addEventListener('resize', scheduleViewportRefresh, { signal });
  window.addEventListener('orientationchange', scheduleViewportRefresh, { signal });
  window.addEventListener('blur', onWindowBlur, { signal });
  window.addEventListener('appearancechange', onAppearanceChange, { signal });
  document.addEventListener('visibilitychange', onVisibilityChange, { signal });
  if (typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', onMotionChange, { signal });
  }

  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        resizeCanvas();
      });
    });
    resizeObserver.observe(root);
  }

  document.documentElement.classList.add('garden-route-live');
  syncSoundButton();
  setClearLabel(false);
  measureCompactHeight();
  resizeCanvas();
  restoreGarden();
  updateUi();
  draw(performance.now());

  // Expose a small read-only snapshot for acceptance tests and debugging.
  Object.defineProperty(root, '__garden', {
    configurable: true,
    value: Object.freeze({
      snapshot() {
        return {
          width: state.width,
          height: state.height,
          capacity: state.capacity,
          plantedCount: state.plantedCount,
          reduced: state.reduce,
          pokes: state.pokes,
          soundOn: !audioMuted,
          audioReady: Boolean(audioCtx),
          clearArmed: state.clearArmed,
          undoAvailable: Boolean(state.undoState),
          particlesActive: state.particles.filter((particle) => particle.active).length,
          kindCount: state.flowers.reduce((acc, flower) => {
            if (!flower.fading) acc[flower.kind] = (acc[flower.kind] || 0) + 1;
            return acc;
          }, {}),
          flowers: state.flowers.map((flower) => ({
            id: flower.id,
            x: flower.nx * state.width,
            y: flower.ny * state.height,
            maxHeight: flower.maxHeight,
            targetHeight: flower.targetHeight,
            height: flower.height,
            targetBend: flower.targetBend,
            bend: flower.bend,
            bendDeg: (Math.atan(flower.bend) * 180) / Math.PI,
            grow: flower.grow,
            bloom: flower.bloom,
            opacity: flower.opacity,
            fading: flower.fading,
            super: flower.super,
            cluster: flower.cluster,
            slowGrow: flower.slowGrow,
            forceBloom: flower.forceBloom,
            plantDelay: flower.plantDelay,
            palette: flower.palette.id,
            kind: flower.kind,
            pop: flower.pop,
            nod: flower.nod,
            shake: flower.shake,
            poke: flower.poke
          }))
        };
      },
      exportInfo
    })
  });

  bootFrame = requestAnimationFrame(() => {
    bootFrame = 0;
    if (state.disposed) return;
    measureCompactHeight();
    resizeCanvas();
    alignRoot();
    draw(performance.now());
  });
  alignTimer = window.setTimeout(() => {
    alignTimer = 0;
    if (state.disposed) return;
    measureCompactHeight();
    resizeCanvas();
    alignRoot();
  }, 80);

  function cleanup() {
    if (state.disposed) return;
    flushSave();
    state.disposed = true;
    controller.abort();
    stopLoop();
    if (resizeRaf) {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
    if (bootFrame) {
      cancelAnimationFrame(bootFrame);
      bootFrame = 0;
    }
    if (alignTimer) {
      window.clearTimeout(alignTimer);
      alignTimer = 0;
    }
    if (statusTimer) {
      window.clearTimeout(statusTimer);
      statusTimer = 0;
    }
    if (clearArmTimer) {
      window.clearTimeout(clearArmTimer);
      clearArmTimer = 0;
    }
    if (undoTimer) {
      window.clearTimeout(undoTimer);
      undoTimer = 0;
    }
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = 0;
    }
    if (pointer && pointer.timer) window.clearTimeout(pointer.timer);
    pointer = null;
    lastTap = null;
    state.undoState = null;
    releaseAudio();
    document.documentElement.classList.remove('garden-route-live');
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    for (const flower of state.flowers) releaseCache(flower);
    state.flowers.length = 0;
    state.particles.length = 0;
    state.bgCanvas = null;
    glowSpriteCache = new Map();
    try {
      delete root.__garden;
    } catch (error) {
      // Ignore non-configurable deletions in unusual embedders.
    }
  }

  return cleanup;
}
