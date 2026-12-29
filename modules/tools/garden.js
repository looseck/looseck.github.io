/* --------------------------------------------------------------------------
   Module: garden (微光花园 / GLOW_GARDEN.EXE)
   A lightweight Canvas 2D interaction toy:
   - click / tap the lower planting zone to plant a glowing flower;
   - press and drag vertically to control stem height, horizontally to bend it;
   - release a click and the flower keeps growing and blooms ring by ring;
   - double click / double tap within 350ms plants a trio of small flowers;
   - press and hold still for 600ms triggers a radiant super bloom;
   - clear garden fades every flower out.
   No external library, no persistent garden layout, no network requests.
   Canvas rendering keeps a cached static background and per-flower caches;
   the rAF loop only runs while a flower, gesture, particle or sway is active.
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
const WHISPER_TEXT = '一束微光正悄悄醒来';
const WHISPER_MS = 2400;
const MAX_PARTICLES = 120;
const DESKTOP_FLOWER_CAP = 18;
const MOBILE_FLOWER_CAP = 13;
const MAX_DPR = 2;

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
      <canvas class="mod-garden-canvas" data-garden-canvas role="img" aria-label="微光花园画布：在下方土地点击种花，按住上下拖动控制花茎高度，左右拖动让花茎弯曲"></canvas>
      <div class="mod-garden-vignette" aria-hidden="true"></div>
      <div class="mod-garden-hud mod-garden-hud--top">
        <div class="mod-garden-brand">
          <p class="mod-garden-kicker">GLOW_GARDEN.EXE</p>
          <p class="mod-garden-hint">下方土地种花 · 按住上下拖高 · 左右弯曲</p>
        </div>
        <div class="mod-garden-actions">
          <span class="mod-garden-count">本次已种 <strong data-garden-count>0</strong> 朵</span>
          <button type="button" class="mod-garden-clear" data-garden-clear aria-label="清空花园">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 7.5h14M9.5 7.5V5.8c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2v1.7M7.2 7.5l.8 10.2c.1 1 .9 1.7 1.9 1.7h4.2c1 0 1.8-.7 1.9-1.7l.8-10.2M10.2 11v5M13.8 11v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <span>清空花园</span>
          </button>
        </div>
      </div>
      <div class="mod-garden-hud mod-garden-hud--bottom" aria-hidden="true">
        <span class="mod-garden-tip">双击三连种</span>
        <i></i>
        <span class="mod-garden-tip">长按 600ms 蓄力盛开</span>
        <i class="mod-garden-tip-sep--optional"></i>
        <span class="mod-garden-tip mod-garden-tip--optional">向下拖动收拢花茎</span>
      </div>
      <span class="mod-garden-cursor" data-garden-cursor aria-hidden="true"></span>
    </section>
    <p class="mod-garden-whisper" data-garden-whisper role="status" aria-live="polite"></p>
  </div>
`;

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const root = container.querySelector('.mod-garden-root');
  const canvas = container.querySelector('[data-garden-canvas]');
  const countEl = container.querySelector('[data-garden-count]');
  const clearButton = container.querySelector('[data-garden-clear]');
  const cursorEl = container.querySelector('[data-garden-cursor]');
  const whisperEl = container.querySelector('[data-garden-whisper]');
  const ctx = canvas.getContext('2d');

  if (!(root instanceof HTMLElement) || !(canvas instanceof HTMLCanvasElement) || !ctx) {
    return () => {};
  }

  const controller = new AbortController();
  const { signal } = controller;
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compactQuery = window.matchMedia('(max-width: 680px), (max-height: 520px)');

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
    disposed: false
  };

  let pointer = null;
  let lastTap = null;
  let whisperTimer = 0;
  let resizeRaf = 0;
  let alignTimer = 0;
  let bootFrame = 0;
  let resizeObserver = null;
  let glowSpriteCache = new Map();

  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    state.particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1, color: '#fff', gravity: 0 });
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
    const whisperSpace = whisperEl ? Math.ceil(Math.max(26, whisperEl.offsetHeight) + 6) : 0;
    const available = Math.max(280, Math.round(window.innerHeight - headerBottom - 8 - whisperSpace));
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
    const nextH = Math.max(220, Math.round(root.clientHeight || rect.height));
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
     Background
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

    const accent = state.accent;
    const rng = makeRng(20261229);

    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#020a13');
    sky.addColorStop(0.42, '#051822');
    sky.addColorStop(0.72, '#082327');
    sky.addColorStop(1, '#031211');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);

    // Subtle horizon aurora tied to the current accent theme.
    const horizonY = h * 0.58;
    const aurora = c.createRadialGradient(w * 0.5, horizonY, 0, w * 0.5, horizonY, Math.max(w, h) * 0.62);
    aurora.addColorStop(0, rgba(accent, 0.19));
    aurora.addColorStop(0.38, rgba(accent, 0.07));
    aurora.addColorStop(1, rgba(accent, 0));
    c.fillStyle = aurora;
    c.fillRect(0, 0, w, h);

    // Stars.
    for (let i = 0; i < 74; i += 1) {
      const x = rng() * w;
      const y = rng() * h * 0.52;
      const r = 0.35 + rng() * 1.05;
      const alpha = 0.18 + rng() * 0.5;
      c.fillStyle = i % 7 === 0 ? rgba(accent, alpha) : `rgba(198, 244, 250, ${alpha})`;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }

    // Thin horizon line and distant hill silhouettes.
    const hillTop = h * 0.76;
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(0, hillTop + Math.sin(w * 0.01) * 2);
    for (let x = 0; x <= w; x += 24) {
      const y = hillTop
        + Math.sin(x * 0.013 + 0.8) * 5
        + Math.sin(x * 0.031 + 2.1) * 2.5;
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.closePath();
    const hill = c.createLinearGradient(0, hillTop - 10, 0, h);
    hill.addColorStop(0, 'rgba(12, 46, 44, 0.82)');
    hill.addColorStop(1, '#02100f');
    c.fillStyle = hill;
    c.fill();

    const lineGrad = c.createLinearGradient(0, 0, w, 0);
    lineGrad.addColorStop(0, rgba(accent, 0));
    lineGrad.addColorStop(0.5, rgba(accent, 0.34));
    lineGrad.addColorStop(1, rgba(accent, 0));
    c.strokeStyle = lineGrad;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, horizonY + h * 0.03);
    c.lineTo(w, horizonY + h * 0.03);
    c.stroke();

    // Foreground grass silhouette.
    const grassTop = h * 0.83;
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(0, grassTop + 7);
    for (let x = 0; x <= w; x += 14) {
      const wave = Math.sin(x * 0.045 + 1.2) * 3.5 + Math.sin(x * 0.12) * 1.6;
      c.lineTo(x, grassTop + wave);
    }
    c.lineTo(w, h);
    c.closePath();
    const grass = c.createLinearGradient(0, grassTop - 8, 0, h);
    grass.addColorStop(0, 'rgba(7, 38, 34, 0.92)');
    grass.addColorStop(1, '#02110e');
    c.fillStyle = grass;
    c.fill();

    // Sparse glowing grass tips.
    c.lineWidth = 1;
    for (let i = 0; i < 34; i += 1) {
      const x = rng() * w;
      const baseY = grassTop + Math.sin(x * 0.045 + 1.2) * 3.2 + 2;
      const len = 4 + rng() * 9;
      c.strokeStyle = i % 5 === 0 ? rgba(accent, 0.42) : 'rgba(126, 226, 196, 0.2)';
      c.beginPath();
      c.moveTo(x, baseY);
      c.quadraticCurveTo(x + (rng() - 0.5) * 5, baseY - len * 0.6, x + (rng() - 0.5) * 8, baseY - len);
      c.stroke();
    }

    // Subtle lit soil band marks the plantable land at the bottom of the stage.
    const landTop = h * PLANT_ZONE_TOP;
    const landGlow = c.createLinearGradient(0, landTop - 8, 0, h);
    landGlow.addColorStop(0, rgba(accent, 0));
    landGlow.addColorStop(0.18, rgba(accent, 0.1));
    landGlow.addColorStop(0.62, rgba(accent, 0.035));
    landGlow.addColorStop(1, rgba(accent, 0));
    c.fillStyle = landGlow;
    c.fillRect(0, landTop - 8, w, h - landTop + 8);

    state.bgCanvas = bg;
  }

  /* ---------------------------------------------------------------------
     Flower model
     --------------------------------------------------------------------- */

  function buildLeaves(rng) {
    const count = 2 + (rng() < 0.58 ? 1 : 0);
    const leaves = [];
    const positions = [0.27, 0.49, 0.67];
    for (let i = 0; i < count; i += 1) {
      leaves.push({
        t: positions[i],
        side: i % 2 === 0 ? 1 : -1,
        size: 0.82 + rng() * 0.32,
        curve: 0.18 + rng() * 0.16
      });
    }
    return leaves;
  }

  function createFlower({ x, y, superFlower = false, cluster = false, delay = 0 }) {
    const rootX = clamp(x, EDGE_MARGIN, Math.max(EDGE_MARGIN, state.width - EDGE_MARGIN));
    const rootY = clamp(y, state.height * PLANT_ZONE_TOP, Math.max(state.height * PLANT_ZONE_TOP, state.height - PLANT_ZONE_BOTTOM));
    const maxHeight = computeMaxHeight(state.height, rootY);
    const rng = Math.random;
    const palette = superFlower
      ? RADIANT_PALETTE
      : PALETTES[Math.floor(rng() * 4)];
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
      rings: superFlower ? [12, 8, 5] : [12, 9, 6],
      leaves: buildLeaves(rng),
      stemWidth: 2.8 + rng() * 1.7,
      headScaleSeed: 0.94 + rng() * 0.14,
      petalTilt: (rng() - 0.5) * 0.22,
      opacity: 1,
      fading: false,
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
    state.flowers.push(flower);
    state.plantedCount += 1;
    trimGardenToCapacity();
    updateUi();
  }

  function trimGardenToCapacity() {
    while (state.flowers.filter((flower) => !flower.fading).length > state.capacity) {
      const oldest = state.flowers.find((flower) => !flower.fading && (!pointer || pointer.flower !== flower))
        || state.flowers.find((flower) => !flower.fading);
      if (!oldest) break;
      startFade(oldest);
    }
  }

  function startFade(flower) {
    if (!flower || flower.fading) return;
    if (state.reduce) {
      removeFlower(flower);
      return;
    }
    flower.fading = true;
    spawnParticles(flower, 'fade');
    updateUi();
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
  }

  function showWhisper(text = WHISPER_TEXT) {
    if (!whisperEl) return;
    if (whisperTimer) {
      window.clearTimeout(whisperTimer);
      whisperTimer = 0;
    }
    whisperEl.textContent = text;
    whisperEl.classList.add('is-visible');
    whisperTimer = window.setTimeout(() => {
      whisperTimer = 0;
      whisperEl.classList.remove('is-visible');
    }, WHISPER_MS);
  }

  function hideWhisper() {
    if (!whisperEl) return;
    if (whisperTimer) {
      window.clearTimeout(whisperTimer);
      whisperTimer = 0;
    }
    whisperEl.classList.remove('is-visible');
    whisperEl.textContent = '';
  }

  function bloomEligible(flower) {
    return flower.forceBloom || canBloom(flower.grow, flower.height, flower.maxHeight);
  }

  function applyReducedSnap(flower) {
    flower.height = flower.targetHeight;
    flower.bend = clampBend(flower.targetBend, flower.nx * state.width, state.width, flower.height);
    flower.grow = computeGrow(flower.height, flower.targetHeight);
    if (flower.bloom > 0 || bloomEligible(flower)) {
      flower.bloom = 1;
    }
    flower.dirty = true;
  }

  /* ---------------------------------------------------------------------
     Particles
     --------------------------------------------------------------------- */

  function spawnParticle({ x, y, vx, vy, life, size, color, gravity }) {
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
  }

  function spawnParticles(flower, kind) {
    if (state.reduce) return;
    const rootX = flower.nx * state.width;
    const rootY = flower.ny * state.height;
    const maxH = flower.maxHeight;
    const pal = flower.palette;
    if (kind === 'soil') {
      for (let i = 0; i < 6; i += 1) {
        const angle = -Math.PI * (0.2 + Math.random() * 0.6);
        const speed = 26 + Math.random() * 44;
        spawnParticle({
          x: rootX + (Math.random() - 0.5) * 12,
          y: rootY - 2,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.32 + Math.random() * 0.22,
          size: 1.2 + Math.random() * 1.8,
          color: pal.soil,
          gravity: 120
        });
      }
      return;
    }
    if (kind === 'bloom') {
      for (let i = 0; i < 4; i += 1) {
        spawnParticle({
          x: rootX + (Math.random() - 0.5) * 20,
          y: rootY - Math.min(maxH * 0.7, Math.max(40, flower.height * 0.7)),
          vx: (Math.random() - 0.5) * 24,
          vy: -12 - Math.random() * 22,
          life: 0.55 + Math.random() * 0.3,
          size: 1.4 + Math.random() * 1.4,
          color: i % 2 ? pal.petalLight : pal.core,
          gravity: -8
        });
      }
      return;
    }
    if (kind === 'fade') {
      for (let i = 0; i < 5; i += 1) {
        spawnParticle({
          x: rootX + (Math.random() - 0.5) * 28,
          y: rootY - flower.height * (0.55 + Math.random() * 0.35),
          vx: (Math.random() - 0.5) * 46,
          vy: -14 - Math.random() * 26,
          life: 0.6 + Math.random() * 0.35,
          size: 1.6 + Math.random() * 1.6,
          color: i % 2 ? pal.petal : pal.petalLight,
          gravity: 26
        });
      }
      return;
    }
    if (kind === 'super') {
      for (let i = 0; i < 18; i += 1) {
        const angle = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
        const speed = 44 + Math.random() * 96;
        spawnParticle({
          x: rootX,
          y: rootY - Math.min(flower.height * 0.5, 28),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 18,
          life: 0.55 + Math.random() * 0.45,
          size: 1.4 + Math.random() * 2.2,
          color: i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? pal.core : pal.petal),
          gravity: 16
        });
      }
    }
  }

  /* ---------------------------------------------------------------------
     Cached flower geometry
     --------------------------------------------------------------------- */

  function getHeadScale(flower) {
    let scale = (0.74 + 0.30 * clamp(flower.height / Math.max(flower.maxHeight, 1), 0, 1)) * flower.headScaleSeed;
    if (flower.super) scale *= 1.42;
    if (flower.cluster) scale *= 0.84;
    return scale;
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
    gradient.addColorStop(0, rgba({ r: 255, g: 255, b: 255 }, 0.75));
    gradient.addColorStop(0.24, rgba(parsed, 0.48));
    gradient.addColorStop(0.6, rgba(parsed, 0.16));
    gradient.addColorStop(1, rgba(parsed, 0));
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

  function drawFlowerGeometry(c, flower, bendX) {
    const h = flower.height;
    const headY = -h;
    const scale = getHeadScale(flower);
    const pal = flower.palette;
    const grow = flower.grow;
    const ctrlX = bendX * STEM_CONTROL;
    const ctrlY = headY * STEM_CONTROL;

    // Stem.
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = pal.stem;
    c.lineWidth = flower.stemWidth;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(ctrlX, ctrlY, bendX, headY);
    c.stroke();
    c.globalAlpha = 0.55;
    c.strokeStyle = pal.stemLight;
    c.lineWidth = Math.max(1, flower.stemWidth * 0.34);
    c.beginPath();
    c.moveTo(-0.8, 0);
    c.quadraticCurveTo(ctrlX - 0.8, ctrlY, bendX - 0.8, headY);
    c.stroke();
    c.restore();

    // Leaves appear gradually as the stem reaches their height threshold.
    for (const leaf of flower.leaves) {
      const alpha = smoothstep(leaf.t, leaf.t + 0.2, grow);
      if (alpha <= 0.01) continue;
      const point = quadPoint(0, 0, ctrlX, ctrlY, bendX, headY, leaf.t);
      const tangent = quadTangent(0, 0, ctrlX, ctrlY, bendX, headY, leaf.t);
      const angle = Math.atan2(tangent.y, tangent.x);
      c.save();
      c.translate(point.x, point.y);
      c.rotate(angle + leaf.side * (1.02 + leaf.curve));
      c.globalAlpha = alpha * 0.92;
      drawLeafShape(c, 20 * scale * leaf.size, 7 * scale * leaf.size);
      c.fillStyle = pal.leaf;
      c.fill();
      c.globalAlpha = alpha * 0.45;
      c.strokeStyle = pal.leafLight;
      c.lineWidth = 1;
      c.stroke();
      c.restore();
    }

    // Soft glow halo (pre-rendered sprite, no shadowBlur).
    const glowSize = 150 * scale;
    c.save();
    c.globalAlpha = flower.bloom > 0 ? 0.34 + 0.34 * flower.bloom : 0.22;
    c.drawImage(getGlowSprite(pal.glow), bendX - glowSize / 2, headY - glowSize / 2, glowSize, glowSize);
    c.restore();

    if (flower.bloom <= 0.002) {
      // Closed bud.
      const bud = (5 + 7 * clamp(grow, 0, 1)) * scale;
      c.save();
      c.translate(bendX, headY);
      c.rotate(flower.petalTilt * 0.45);
      c.fillStyle = pal.petal;
      c.beginPath();
      c.ellipse(0, -bud * 0.42, bud * 0.75, bud * 1.32, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = pal.stem;
      c.globalAlpha = 0.9;
      c.beginPath();
      c.ellipse(0, 0, bud * 0.68, bud * 0.46, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
      return;
    }

    // Petal rings unfold with a slight overshoot, staggered outer -> inner.
    const ringDelays = [0, 0.16, 0.32];
    const ringLengths = [30, 22, 14];
    const ringWidths = [11, 9, 7];
    const ringBase = [4.5, 3.4, 2.4];
    const ringColors = [pal.petal, pal.petalLight, pal.petalCore];

    for (let ring = 0; ring < 3; ring += 1) {
      const delay = ringDelays[ring];
      const local = clamp((flower.bloom - delay) / (1 - delay), 0, 1);
      if (local <= 0) continue;
      const open = easeOutBack(local);
      const count = flower.rings[ring] || 0;
      const len = ringLengths[ring] * scale * (0.2 + 0.8 * open);
      const wid = ringWidths[ring] * scale * (0.4 + 0.6 * clamp(open, 0, 1.25));
      const baseR = ringBase[ring] * scale;

      c.save();
      c.translate(bendX, headY);
      c.fillStyle = ringColors[ring];
      for (let i = 0; i < count; i += 1) {
        const angle = flower.seed + ring * 0.52 + (i / count) * Math.PI * 2 + flower.petalTilt;
        c.save();
        c.rotate(angle);
        c.globalAlpha = 0.88 + ring * 0.04;
        c.beginPath();
        c.moveTo(baseR, 0);
        c.bezierCurveTo(baseR + len * 0.3, -wid, baseR + len * 0.82, -wid * 0.74, baseR + len, 0);
        c.bezierCurveTo(baseR + len * 0.82, wid * 0.74, baseR + len * 0.3, wid, baseR, 0);
        c.closePath();
        c.fill();
        c.globalAlpha *= 0.5;
        c.strokeStyle = 'rgba(255,255,255,0.55)';
        c.lineWidth = Math.max(0.65, 0.85 * scale);
        c.beginPath();
        c.moveTo(baseR + len * 0.18, 0);
        c.lineTo(baseR + len * 0.76, 0);
        c.stroke();
        c.restore();
      }
      c.restore();
    }

    // Flower core with highlight.
    const coreR = 8.5 * scale * (0.62 + 0.38 * clamp(flower.bloom, 0, 1));
    c.save();
    c.translate(bendX, headY);
    c.fillStyle = pal.core;
    c.beginPath();
    c.arc(0, 0, coreR, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = pal.petalLight;
    c.globalAlpha = 0.8;
    c.beginPath();
    c.arc(-coreR * 0.25, -coreR * 0.28, coreR * 0.34, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function renderFlowerCache(flower) {
    const rootX = flower.nx * state.width;
    const rootY = flower.ny * state.height;
    const bendX = getBendOffset(flower.bend, flower.height, rootX, state.width);
    const headR = 42 * getHeadScale(flower) + 10;
    const pad = 14;
    const minX = Math.min(-flower.stemWidth - 4, bendX - headR) - pad;
    const maxX = Math.max(flower.stemWidth + 4, bendX + headR) + pad;
    const minY = -flower.height - headR - pad;
    const maxY = pad + 3;

    const covers = flower.cache
      && flower.cacheMinX <= minX + 2
      && flower.cacheMinX + flower.cacheW >= maxX - 2
      && flower.cacheMinY <= minY + 2
      && flower.cacheMinY + flower.cacheH >= maxY - 2;

    let cache = flower.cache;
    let c = cache ? cache.getContext('2d') : null;
    if (!covers || !cache || !c) {
      releaseCache(flower);
      const needMinX = minX - 64;
      const needMaxX = maxX + 64;
      const needMinY = minY - 96;
      const needMaxY = maxY + 8;
      const cssW = Math.ceil(needMaxX - needMinX);
      const cssH = Math.ceil(needMaxY - needMinY);
      const scale = Math.min(state.dpr || 1, 1.5);
      cache = document.createElement('canvas');
      cache.width = Math.max(1, Math.ceil(cssW * scale));
      cache.height = Math.max(1, Math.ceil(cssH * scale));
      c = cache.getContext('2d');
      if (!c) {
        flower.dirty = false;
        return;
      }
      flower.cache = cache;
      flower.cacheScale = scale;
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
        continue;
      }

      if (flower.fading) {
        if (state.reduce) {
          removeFlower(flower);
          continue;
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
      }

      flower.age += dt;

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
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += particle.gravity * dt;
      const drag = Math.exp(-1.4 * dt);
      particle.vx *= drag;
      particle.vy *= drag;
    }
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

    for (const flower of state.flowers) {
      if (flower.plantDelay > 0) continue;
      if (flower.dirty || !flower.cache) renderFlowerCache(flower);
      if (!flower.cache) continue;

      const rootX = flower.nx * w;
      const rootY = flower.ny * h;
      const sway = state.reduce
        ? 0
        : Math.sin(time * 0.0008 + flower.seed) * 2.5 * (flower.height / Math.max(flower.maxHeight, 1));
      const shear = -sway / Math.max(flower.height, 1);

      ctx.save();
      ctx.translate(rootX, rootY);
      ctx.transform(1, 0, shear, 1, 0, 0);
      ctx.globalAlpha = clamp(flower.opacity, 0, 1);
      ctx.drawImage(flower.cache, flower.cacheMinX, flower.cacheMinY, flower.cacheW, flower.cacheH);
      ctx.restore();
    }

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

    ctx.globalAlpha = alpha * 0.75;
    ctx.beginPath();
    ctx.arc(rootX, rootY, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.4;
    ctx.beginPath();
    ctx.arc(rootX, rootY, 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.8;
    ctx.fillStyle = flower.palette.petalLight;
    ctx.beginPath();
    ctx.arc(headX, headY, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHoldRing(activePointer, now) {
    const elapsed = now - activePointer.downAt;
    if (elapsed <= 0) return;
    const progress = clamp(elapsed / SUPER_HOLD_MS, 0, 1);
    const radius = 15 + progress * 8;
    ctx.save();
    ctx.globalAlpha = 0.28 + progress * 0.42;
    ctx.strokeStyle = 'rgba(255, 246, 196, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(activePointer.startX, activePointer.startY, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffe8a3';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(activePointer.startX, activePointer.startY, radius, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles() {
    for (const particle of state.particles) {
      if (!particle.active) continue;
      ctx.save();
      ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1) * 0.88;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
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

  function createClusterCompanions() {
    const centerFlower = pointer && pointer.flower ? pointer.flower : state.flowers[state.flowers.length - 1];
    if (!centerFlower) return;
    const cx = centerFlower.nx * state.width;
    const cy = centerFlower.ny * state.height;
    const offset = { dx: -18, dy: 4, delay: 0.16 };
    const companion = createFlower({
      x: cx + offset.dx + (Math.random() - 0.5) * 8,
      y: cy + offset.dy + (Math.random() - 0.5) * 6,
      cluster: true,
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
    updateUi();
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
    }
    updateUi();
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
      }
    }

    if (state.reduce) applyReducedSnap(flower);
    flower.dirty = true;
    scheduleLoop();
  }

  function onPointerDown(event) {
    if (state.disposed) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (pointer) return;
    const point = pointFromEvent(event);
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
      cluster: isDouble
    });
    addFlower(flower);
    showWhisper();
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
    const inside = isPlantablePoint(point.x, point.y, state.width, state.height);
    cursorEl.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`;
    cursorEl.classList.toggle('is-visible', inside);
  }

  function hideCursor() {
    if (cursorEl) cursorEl.classList.remove('is-visible');
  }

  function onPointerLeave(event) {
    if (event.pointerType === 'mouse') hideCursor();
  }

  /* ---------------------------------------------------------------------
     Clear, visibility, motion preference, appearance
     --------------------------------------------------------------------- */

  function clearGarden() {
    if (state.disposed) return;
    if (pointer) {
      if (pointer.timer) window.clearTimeout(pointer.timer);
      pointer = null;
    }
    lastTap = null;
    state.plantedCount = 0;
    hideWhisper();

    if (state.reduce) {
      for (const flower of state.flowers.slice()) removeFlower(flower);
    } else {
      for (const flower of state.flowers) {
        if (!flower.fading) startFade(flower);
      }
    }
    updateUi();
    scheduleLoop();
  }

  function onVisibilityChange() {
    if (state.disposed) return;
    if (document.visibilityState === 'hidden') {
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
  clearButton?.addEventListener('click', clearGarden, { signal });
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

  measureCompactHeight();
  resizeCanvas();
  updateUi();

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
            palette: flower.palette.id
          }))
        };
      }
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
    if (whisperTimer) {
      window.clearTimeout(whisperTimer);
      whisperTimer = 0;
    }
    if (pointer && pointer.timer) window.clearTimeout(pointer.timer);
    pointer = null;
    lastTap = null;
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