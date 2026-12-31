/* --------------------------------------------------------------------------
   Module: rain-window (雨窗解压 / RAIN_WINDOW.EXE)
   A local-only Canvas 2D + Web Audio decompression window:
   - drag to wipe a clear trail through condensation on a misted glass pane;
   - tap to knock the glass (drops shiver, ripple, muffled knock);
   - press and hold ~550ms to breathe warm fog onto the pane;
   - three scenes (neon night / warm room / mountain window) and three rain
     levels change the view, drop behaviour, fog density and synthesized rain;
   - no external image / audio / library / network requests. Settings persist
     through shared/storage.js under mod-rain-window-v1; wiped trails never do.
   -------------------------------------------------------------------------- */

import { initModeIndicator } from '../../shared/mode-indicator.js';
import { readJSON, writeJSON } from '../../shared/storage.js';

export const id = 'rain-window';
export const title = '雨窗解压';
export const status = 'available';

export const RAIN_WINDOW_CONFIG = Object.freeze({
  moveThreshold: 7,
  longPressMs: 550,
  focusIdleMs: 4000,
  hintMs: 3200,
  maxDpr: 2,
  fogCols: 80,
  maxDrops: 110,
  maxDropRadius: 15,
  dropMergeFactor: 0.86,
  maxStrokeSegments: 140,
  maxRipples: 8,
  storageKey: 'mod-rain-window-v1'
});

export const DEFAULT_RAIN_SETTINGS = Object.freeze({
  version: 1,
  scene: 'neon',
  rain: 'medium',
  sound: true
});

export const RAIN_SCENES = Object.freeze({
  neon: Object.freeze({
    id: 'neon',
    label: '霓虹夜雨',
    fogBase: 0.74,
    fogRegen: 0.14,
    fogColor: Object.freeze([122, 168, 210]),
    fogAlpha: 0.5,
    audio: Object.freeze({
      farCut: 900,
      midCut: 1500,
      farGain: 0.68,
      midGain: 0.16,
      rumbleCut: 110,
      rumbleGain: 0.11,
      lfoFreq: 0.058,
      lfoDepth: 0.18,
      dropCutLo: 520,
      dropCutHi: 1500,
      dropGain: 1,
      glassGain: 1,
      thunderCut: 115,
      thunderPeak: 0.16,
      breathGain: 1,
      wood: false
    }),
    thunderMin: 26000,
    thunderMax: 54000,
    thunderScale: 1,
    lightningChance: 0.72,
    carSweep: true,
    tip: '霓虹倒映在湿玻璃上，偶尔有车灯从远处扫过。',
    sideRain: '窗外有霓虹与车灯'
  }),
  warm: Object.freeze({
    id: 'warm',
    label: '暖灯房间',
    fogBase: 0.78,
    fogRegen: 0.16,
    fogColor: Object.freeze([212, 174, 142]),
    fogAlpha: 0.5,
    audio: Object.freeze({
      farCut: 520,
      midCut: 820,
      farGain: 0.6,
      midGain: 0.1,
      rumbleCut: 90,
      rumbleGain: 0.075,
      lfoFreq: 0.046,
      lfoDepth: 0.2,
      dropCutLo: 380,
      dropCutHi: 900,
      dropGain: 0.82,
      glassGain: 0.72,
      thunderCut: 95,
      thunderPeak: 0.18,
      breathGain: 0.9,
      wood: false
    }),
    thunderMin: 46000,
    thunderMax: 86000,
    thunderScale: 1.85,
    lightningChance: 0.12,
    carSweep: false,
    tip: '对面房间的灯还亮着，雨声被玻璃滤得有点闷。',
    sideRain: '窗内暖灯，雨声偏闷'
  }),
  mountain: Object.freeze({
    id: 'mountain',
    label: '山雨木窗',
    fogBase: 0.68,
    fogRegen: 0.13,
    fogColor: Object.freeze([170, 198, 190]),
    fogAlpha: 0.55,
    audio: Object.freeze({
      farCut: 1150,
      midCut: 1720,
      farGain: 0.72,
      midGain: 0.18,
      rumbleCut: 132,
      rumbleGain: 0.14,
      lfoFreq: 0.07,
      lfoDepth: 0.16,
      dropCutLo: 500,
      dropCutHi: 1700,
      dropGain: 0.95,
      glassGain: 0.9,
      thunderCut: 125,
      thunderPeak: 0.23,
      breathGain: 1.05,
      wood: true
    }),
    thunderMin: 22000,
    thunderMax: 48000,
    thunderScale: 0.82,
    lightningChance: 0.9,
    carSweep: false,
    tip: '山雾压得很低，远雷在木窗后面慢慢滚过去。',
    sideRain: '山雾低垂，偶有远雷'
  })
});

export const RAIN_LEVELS = Object.freeze({
  drizzle: Object.freeze({
    id: 'drizzle',
    label: '细雨',
    spawnRate: 1.7,
    dropCap: 44,
    fallSpeed: 0.78,
    mergeRate: 0.55,
    fogMul: 0.9,
    audio: Object.freeze({
      farMul: 0.62,
      midMul: 0.55,
      rumbleMul: 0.42,
      dropRate: 1.05,
      dropGain: 0.78,
      dropMaxVoices: 6,
      glassRate: 0.1,
      glassGain: 0.75,
      glassMinGap: 1800,
      woodChance: 0.035
    }),
    thunderScale: 1.45,
    streakCount: 38,
    outsideSpeed: 0.8
  }),
  medium: Object.freeze({
    id: 'medium',
    label: '中雨',
    spawnRate: 4.0,
    dropCap: 76,
    fallSpeed: 1,
    mergeRate: 1,
    fogMul: 1,
    audio: Object.freeze({
      farMul: 0.92,
      midMul: 0.85,
      rumbleMul: 0.85,
      dropRate: 2.6,
      dropGain: 1,
      dropMaxVoices: 12,
      glassRate: 0.22,
      glassGain: 1,
      glassMinGap: 1300,
      woodChance: 0.06
    }),
    thunderScale: 1,
    streakCount: 64,
    outsideSpeed: 1
  }),
  storm: Object.freeze({
    id: 'storm',
    label: '暴雨',
    spawnRate: 7.2,
    dropCap: 110,
    fallSpeed: 1.3,
    mergeRate: 1.45,
    fogMul: 1.07,
    audio: Object.freeze({
      farMul: 1.06,
      midMul: 1,
      rumbleMul: 1.4,
      dropRate: 4.6,
      dropGain: 1.08,
      dropMaxVoices: 20,
      glassRate: 0.34,
      glassGain: 1.05,
      glassMinGap: 1050,
      woodChance: 0.11
    }),
    thunderScale: 0.65,
    streakCount: 96,
    outsideSpeed: 1.3
  })
});

const AUDIO_MASTER_LEVEL = 0.2;
const AMBIENT_TICK_MS = 160;

export function audioProfileFor(sceneId = DEFAULT_RAIN_SETTINGS.scene, rainId = DEFAULT_RAIN_SETTINGS.rain, sound = true) {
  const scene = RAIN_SCENES[sceneId] || RAIN_SCENES[DEFAULT_RAIN_SETTINGS.scene];
  const rain = RAIN_LEVELS[rainId] || RAIN_LEVELS[DEFAULT_RAIN_SETTINGS.rain];
  const sa = scene.audio;
  const ra = rain.audio;
  const farGain = sa.farGain * ra.farMul;
  return {
    master: sound ? AUDIO_MASTER_LEVEL : 0.0001,
    farCut: sa.farCut,
    midCut: sa.midCut,
    farGain,
    midGain: sa.midGain * ra.midMul,
    rumbleCut: sa.rumbleCut,
    rumbleGain: sa.rumbleGain * ra.rumbleMul,
    lfoFreq: sa.lfoFreq,
    lfoDepth: Math.max(0.01, farGain * sa.lfoDepth),
    dropCutLo: sa.dropCutLo,
    dropCutHi: sa.dropCutHi,
    dropRate: ra.dropRate,
    dropGain: sa.dropGain * ra.dropGain,
    dropMaxVoices: ra.dropMaxVoices,
    glassRate: ra.glassRate,
    glassGain: sa.glassGain * ra.glassGain,
    glassMinGap: ra.glassMinGap,
    thunderCut: sa.thunderCut,
    thunderPeak: sa.thunderPeak,
    breathGain: sa.breathGain,
    woodChance: sa.wood ? ra.woodChance : 0
  };
}

const STORAGE_KEY = RAIN_WINDOW_CONFIG.storageKey;
const MOVE_THRESHOLD = RAIN_WINDOW_CONFIG.moveThreshold;
const LONG_PRESS_MS = RAIN_WINDOW_CONFIG.longPressMs;
const FOCUS_IDLE_MS = RAIN_WINDOW_CONFIG.focusIdleMs;
const HINT_MS = RAIN_WINDOW_CONFIG.hintMs;
const MAX_DPR = RAIN_WINDOW_CONFIG.maxDpr;
const FOG_COLS = RAIN_WINDOW_CONFIG.fogCols;
const MAX_DROP_RADIUS = RAIN_WINDOW_CONFIG.maxDropRadius;
const TAU = Math.PI * 2;

/* --------------------------------------------------------------------------
   Pure helpers (also exported for deterministic unit tests)
   -------------------------------------------------------------------------- */

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function sanitizeSettings(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const scene = typeof source.scene === 'string' && Object.prototype.hasOwnProperty.call(RAIN_SCENES, source.scene)
    ? source.scene
    : DEFAULT_RAIN_SETTINGS.scene;
  const rain = typeof source.rain === 'string' && Object.prototype.hasOwnProperty.call(RAIN_LEVELS, source.rain)
    ? source.rain
    : DEFAULT_RAIN_SETTINGS.rain;
  const sound = typeof source.sound === 'boolean' ? source.sound : DEFAULT_RAIN_SETTINGS.sound;
  return { version: 1, scene, rain, sound };
}

export function fogBaseFor(sceneId, rainId) {
  const scene = RAIN_SCENES[sceneId] || RAIN_SCENES[DEFAULT_RAIN_SETTINGS.scene];
  const rain = RAIN_LEVELS[rainId] || RAIN_LEVELS[DEFAULT_RAIN_SETTINGS.rain];
  return clamp(scene.fogBase * rain.fogMul, 0.55, 0.94);
}

export function mergeRadius(a, b) {
  return Math.min(MAX_DROP_RADIUS, Math.sqrt(a * a + b * b));
}

export function findMergePair(drops, factor = RAIN_WINDOW_CONFIG.dropMergeFactor) {
  if (!Array.isArray(drops)) return null;
  for (let i = 0; i < drops.length; i += 1) {
    const a = drops[i];
    if (!a || a.dead) continue;
    for (let j = i + 1; j < drops.length; j += 1) {
      const b = drops[j];
      if (!b || b.dead) continue;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const limit = (a.r + b.r) * factor;
      if (dx * dx + dy * dy <= limit * limit) return [i, j];
    }
  }
  return null;
}

export function formatClock(ms) {
  const totalSeconds = Math.max(0, Math.floor(Number(ms) / 1000) || 0);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function seededRandom(seed) {
  let value = (seed >>> 0) || 1;
  return function next() {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const value = Number.parseInt(full, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* --------------------------------------------------------------------------
   Template
   -------------------------------------------------------------------------- */

const SOUND_ON_SVG = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <path d="M4.5 9.5h3.1L12 6.2v11.6l-4.4-3.3H4.5z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
  <path class="mod-rw-sound__waves" d="M15.1 9.2c1.3 1.1 1.3 4.5 0 5.6M17.7 7c2.8 2.4 2.8 7.6 0 10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
  <path class="mod-rw-sound__mute" d="M15.2 9.4l4.6 5.2M19.8 9.4l-4.6 5.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
</svg>`;

const FOCUS_SVG = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <path d="M2.9 12c1.9-3.5 5.1-5.3 9.1-5.3s7.2 1.8 9.1 5.3c-1.9 3.5-5.1 5.3-9.1 5.3S4.8 15.5 2.9 12Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
  <circle cx="12" cy="12" r="2.6" stroke="currentColor" stroke-width="1.5"/>
  <circle cx="12" cy="12" r="1" fill="currentColor"/>
</svg>`;

const TEMPLATE = `
  <section class="mod-rw-root" data-rw-root data-scene="neon" data-rain="medium" data-focus="off" data-controls="show" aria-label="雨窗解压">
    <div class="mod-rw-layout">
      <div class="mod-rw-stage" data-rw-stage>
        <canvas class="mod-rw-canvas" data-rw-canvas tabindex="0" role="application" aria-label="起雾的雨窗玻璃：按住拖动擦出清晰水痕，轻点敲窗，长按约 550 毫秒呼出热气"></canvas>
        <div class="mod-rw-vignette" aria-hidden="true"></div>

        <header class="mod-rw-hud" data-rw-hud aria-label="雨窗控制条">
          <div class="mod-rw-brand">
            <p class="mod-rw-kicker">RAIN_WINDOW.EXE</p>
            <span class="mod-rw-brand__slash" aria-hidden="true">//</span>
            <p class="mod-rw-title">雨窗解压</p>
          </div>

          <div class="mod-rw-controls" data-rw-controls>
            <div class="mod-rw-field">
              <span class="mod-rw-field__label" aria-hidden="true">场景</span>
              <div class="mod-rw-seg mod-rw-seg--scenes" role="group" aria-label="窗外场景" data-rw-scene-group>
                <span class="mod-rw-indicator" data-rw-scene-indicator aria-hidden="true"></span>
                <button type="button" class="mod-rw-seg__btn" data-rw-scene="neon" aria-pressed="true">霓虹夜雨</button>
                <button type="button" class="mod-rw-seg__btn" data-rw-scene="warm" aria-pressed="false">暖灯房间</button>
                <button type="button" class="mod-rw-seg__btn" data-rw-scene="mountain" aria-pressed="false">山雨木窗</button>
              </div>
            </div>

            <span class="mod-rw-vr" aria-hidden="true"></span>

            <div class="mod-rw-field">
              <span class="mod-rw-field__label" aria-hidden="true">雨量</span>
              <div class="mod-rw-seg mod-rw-seg--rain" role="group" aria-label="雨量档位" data-rw-rain-group>
                <span class="mod-rw-indicator" data-rw-rain-indicator aria-hidden="true"></span>
                <button type="button" class="mod-rw-seg__btn" data-rw-rain="drizzle" aria-pressed="false">细雨</button>
                <button type="button" class="mod-rw-seg__btn" data-rw-rain="medium" aria-pressed="true">中雨</button>
                <button type="button" class="mod-rw-seg__btn" data-rw-rain="storm" aria-pressed="false">暴雨</button>
              </div>
            </div>
          </div>

          <div class="mod-rw-actions" role="group" aria-label="雨窗设置">
            <button type="button" class="mod-rw-action mod-rw-action--sound" data-rw-sound aria-pressed="true" aria-label="雨声音效：开" title="雨声音效：开">
              <span class="mod-rw-action__icon" data-rw-sound-icon>${SOUND_ON_SVG}</span>
              <span class="mod-rw-action__label" data-rw-sound-label>音效 开</span>
            </button>
            <button type="button" class="mod-rw-action mod-rw-action--focus" data-rw-focus aria-pressed="false" aria-label="进入专注模式" title="专注模式：几秒无操作自动收起控制条">
              <span class="mod-rw-action__icon" aria-hidden="true">${FOCUS_SVG}</span>
              <span class="mod-rw-action__label" data-rw-focus-label>专注</span>
            </button>
          </div>
        </header>

        <p class="mod-rw-hint" data-rw-hint>按住擦雾 · 轻点敲窗 · 长按哈气</p>
        <p class="mod-rw-clock" data-rw-clock>本次听雨 00:00</p>
        <p class="mod-rw-sr" data-rw-status role="status" aria-live="polite"></p>
      </div>

      <aside class="mod-rw-side" data-rw-side aria-label="听雨状态">
        <p class="mod-rw-side__kicker">NOW_LISTENING</p>
        <p class="mod-rw-side__scene" data-rw-side-scene>霓虹夜雨</p>
        <p class="mod-rw-side__rain" data-rw-side-rain>中雨 · 窗外有霓虹与车灯</p>
        <ul class="mod-rw-side__keys" aria-label="操作提示">
          <li><span>按住拖动</span><i>擦开雾气</i></li>
          <li><span>轻点玻璃</span><i>敲窗震雨</i></li>
          <li><span>长按 550ms</span><i>呼一口热气</i></li>
        </ul>
        <p class="mod-rw-side__tip" data-rw-side-tip>霓虹倒映在湿玻璃上，偶尔有车灯从远处扫过。</p>
        <p class="mod-rw-side__note">不设分数 · 不赶进度 · 只在这里听一会儿雨</p>
      </aside>
    </div>
  </section>
`;

/* --------------------------------------------------------------------------
   Background painters (run once per scene / resize into an offscreen canvas)
   -------------------------------------------------------------------------- */

function paintBokeh(c, x, y, r, color, alpha) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexToRgba(color, alpha));
  g.addColorStop(0.55, hexToRgba(color, alpha * 0.46));
  g.addColorStop(1, hexToRgba(color, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}

function paintSkyline(c, w, h, baseY, tone, winChance, minH, maxH, rng) {
  let x = -24;
  while (x < w + 24) {
    const bw = 18 + rng() * 44;
    const bh = minH + rng() * (maxH - minH);
    const top = baseY - bh;
    c.fillStyle = tone;
    c.fillRect(x, top, bw, bh + 2);
    if (rng() < 0.24) {
      const ax = x + bw * (0.25 + rng() * 0.5);
      c.fillRect(ax, top - 10 - rng() * 16, 1.4, 22);
    }
    const cols = Math.max(1, Math.floor(bw / 9));
    const rows = Math.max(2, Math.floor(bh / 11));
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (rng() > winChance) continue;
        const pick = rng();
        c.fillStyle = pick < 0.44
          ? `rgba(108, 236, 255, ${0.28 + rng() * 0.42})`
          : pick < 0.78
            ? `rgba(255, 102, 205, ${0.22 + rng() * 0.36})`
            : `rgba(255, 201, 112, ${0.26 + rng() * 0.4})`;
        c.fillRect(x + 4 + col * 8, top + 6 + row * 10, 3.2, 4.2);
      }
    }
    x += bw + 3 + rng() * 15;
  }
}

function paintNeonBackground(c, w, h) {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#03070f');
  sky.addColorStop(0.42, '#071628');
  sky.addColorStop(0.72, '#0d243a');
  sky.addColorStop(1, '#050b13');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  paintBokeh(c, w * 0.78, h * 0.26, w * 0.52, '#ff3fb4', 0.22);
  paintBokeh(c, w * 0.14, h * 0.44, w * 0.42, '#33d8ff', 0.2);
  paintBokeh(c, w * 0.54, h * 0.62, w * 0.5, '#356dff', 0.14);

  const rng = seededRandom(7319);
  paintSkyline(c, w, h, h * 0.7, '#0a1a2d', 0.2, h * 0.1, h * 0.3, rng);

  const haze = c.createLinearGradient(0, h * 0.56, 0, h * 0.86);
  haze.addColorStop(0, 'rgba(255, 64, 180, 0)');
  haze.addColorStop(0.48, 'rgba(255, 64, 180, 0.12)');
  haze.addColorStop(0.64, 'rgba(64, 214, 255, 0.12)');
  haze.addColorStop(1, 'rgba(5, 11, 19, 0)');
  c.fillStyle = haze;
  c.fillRect(0, h * 0.56, w, h * 0.3);

  const rng2 = seededRandom(8821);
  paintSkyline(c, w, h, h * 0.83, '#040a12', 0.3, h * 0.14, h * 0.38, rng2);

  const road = c.createLinearGradient(0, h * 0.83, 0, h);
  road.addColorStop(0, 'rgba(4, 9, 16, 0.86)');
  road.addColorStop(1, 'rgba(2, 5, 10, 0.98)');
  c.fillStyle = road;
  c.fillRect(0, h * 0.83, w, h * 0.17);

  const rng3 = seededRandom(1907);
  for (let i = 0; i < 18; i += 1) {
    const x = rng3() * w;
    const bw = 1.5 + rng3() * 6;
    const tone = rng3() < 0.5 ? '#57e3ff' : rng3() < 0.78 ? '#ff5bc7' : '#ffc36b';
    const g = c.createLinearGradient(0, h * 0.83, 0, h);
    g.addColorStop(0, hexToRgba(tone, 0.3));
    g.addColorStop(0.6, hexToRgba(tone, 0.1));
    g.addColorStop(1, hexToRgba(tone, 0));
    c.fillStyle = g;
    c.fillRect(x, h * 0.83, bw, h * 0.17);
    paintBokeh(c, x + bw / 2, h * 0.83, 4 + rng3() * 7, tone, 0.5);
  }

  const colors = ['#5ae6ff', '#ff5bc8', '#ffc46b', '#778cff', '#82f0d8'];
  const rng4 = seededRandom(5521);
  for (let i = 0; i < 24; i += 1) {
    const x = rng4() * w;
    const y = h * (0.32 + rng4() * 0.5);
    const r = 7 + rng4() * 28;
    paintBokeh(c, x, y, r, colors[Math.floor(rng4() * colors.length)], 0.08 + rng4() * 0.16);
  }
}

function paintWarmBackground(c, w, h) {
  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#170b11');
  bg.addColorStop(0.48, '#2a1417');
  bg.addColorStop(0.78, '#3b1d1b');
  bg.addColorStop(1, '#170b0c');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);

  paintBokeh(c, w * 0.7, h * 0.3, w * 0.55, '#ffb254', 0.42);
  paintBokeh(c, w * 0.2, h * 0.56, w * 0.4, '#ff6f86', 0.16);
  paintBokeh(c, w * 0.86, h * 0.58, w * 0.3, '#ffd79b', 0.2);

  // Wall panels and a bookshelf silhouette on the left.
  c.fillStyle = 'rgba(12, 6, 8, 0.34)';
  for (let x = w * 0.08; x < w * 0.42; x += w * 0.08) c.fillRect(x, 0, 1.2, h * 0.76);
  c.fillStyle = '#130909';
  c.fillRect(w * 0.06, h * 0.34, w * 0.24, h * 0.42);
  c.fillStyle = '#241211';
  c.fillRect(w * 0.06, h * 0.34, w * 0.24, h * 0.02);
  c.fillRect(w * 0.06, h * 0.48, w * 0.24, h * 0.015);
  c.fillRect(w * 0.06, h * 0.62, w * 0.24, h * 0.015);
  const rng = seededRandom(4212);
  const bookColors = ['#6c3b2b', '#8a4d38', '#4f2b34', '#7a5a2e', '#3c3949'];
  for (let shelf = 0; shelf < 3; shelf += 1) {
    let bx = w * 0.075;
    const shelfBottom = h * (0.46 + shelf * 0.14);
    while (bx < w * 0.28) {
      const bw = 4 + rng() * 6;
      const bh = 18 + rng() * 22;
      c.fillStyle = bookColors[Math.floor(rng() * bookColors.length)];
      c.globalAlpha = 0.7;
      c.fillRect(bx, shelfBottom - bh, bw, bh);
      bx += bw + 1.5;
    }
  }
  c.globalAlpha = 1;

  // Pendant lamp on the right.
  c.strokeStyle = 'rgba(10, 5, 6, 0.9)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(w * 0.73, 0);
  c.lineTo(w * 0.73, h * 0.2);
  c.stroke();
  c.fillStyle = '#1a0c0b';
  c.beginPath();
  c.moveTo(w * 0.73 - w * 0.075, h * 0.29);
  c.quadraticCurveTo(w * 0.73, h * 0.16, w * 0.73 + w * 0.075, h * 0.29);
  c.closePath();
  c.fill();
  c.strokeStyle = 'rgba(255, 196, 122, 0.35)';
  c.lineWidth = 1.2;
  c.stroke();
  paintBokeh(c, w * 0.73, h * 0.3, w * 0.16, '#fff0c2', 0.85);
  paintBokeh(c, w * 0.73, h * 0.3, w * 0.07, '#ffffff', 0.7);

  // Table, mug, plant and chair silhouettes.
  c.fillStyle = '#100708';
  c.fillRect(0, h * 0.75, w, h * 0.25);
  c.fillStyle = 'rgba(255, 190, 120, 0.16)';
  c.fillRect(0, h * 0.75, w, 1.5);
  c.fillStyle = '#1b0d0d';
  c.fillRect(w * 0.58, h * 0.74, w * 0.28, h * 0.03);
  c.fillRect(w * 0.6, h * 0.75, w * 0.02, h * 0.22);
  c.fillRect(w * 0.82, h * 0.75, w * 0.02, h * 0.22);
  c.fillStyle = '#2c1615';
  c.beginPath();
  c.roundRect(w * 0.64, h * 0.675, w * 0.055, h * 0.072, 6);
  c.fill();
  c.strokeStyle = '#2c1615';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(w * 0.7, h * 0.71, w * 0.018, -Math.PI * 0.45, Math.PI * 0.45);
  c.stroke();
  paintBokeh(c, w * 0.665, h * 0.665, w * 0.045, '#ffe4bd', 0.36);

  c.strokeStyle = '#0f1b13';
  c.lineWidth = 2.2;
  c.lineCap = 'round';
  for (let i = 0; i < 5; i += 1) {
    const angle = -1.9 + i * 0.36;
    c.beginPath();
    c.moveTo(w * 0.88, h * 0.76);
    c.quadraticCurveTo(
      w * 0.88 + Math.cos(angle) * w * 0.05,
      h * 0.64 + Math.sin(angle) * h * 0.08,
      w * 0.88 + Math.cos(angle) * w * 0.11,
      h * 0.58 + Math.sin(angle) * h * 0.12
    );
    c.stroke();
  }
  c.fillStyle = '#211010';
  c.fillRect(w * 0.85, h * 0.75, w * 0.06, h * 0.06);

  const colors = ['#ffb35c', '#ffd38a', '#ff7a8a', '#ffdfae', '#c97cff'];
  const rng2 = seededRandom(9062);
  for (let i = 0; i < 18; i += 1) {
    const x = rng2() * w;
    const y = h * (0.2 + rng2() * 0.52);
    const r = 8 + rng2() * 24;
    paintBokeh(c, x, y, r, colors[Math.floor(rng2() * colors.length)], 0.07 + rng2() * 0.12);
  }
}

function paintMountainBackground(c, w, h) {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#071212');
  sky.addColorStop(0.38, '#0f2729');
  sky.addColorStop(0.72, '#1a383a');
  sky.addColorStop(1, '#071516');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  paintBokeh(c, w * 0.3, h * 0.3, w * 0.5, '#6bc9c2', 0.12);
  paintBokeh(c, w * 0.76, h * 0.6, w * 0.34, '#a8d4cc', 0.1);

  function ridge(baseY, peak, color, seed) {
    const rng = seededRandom(seed);
    c.beginPath();
    c.moveTo(-10, h);
    c.lineTo(-10, baseY);
    let x = -10;
    while (x < w + 20) {
      const step = w * (0.08 + rng() * 0.1);
      const y = baseY - peak * (0.35 + rng() * 0.65);
      c.lineTo(x + step * 0.5, y);
      c.lineTo(x + step, baseY - peak * (0.1 + rng() * 0.32));
      x += step;
    }
    c.lineTo(w + 10, h);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  ridge(h * 0.66, h * 0.3, '#0c2426', 3121);
  const mist1 = c.createLinearGradient(0, h * 0.48, 0, h * 0.66);
  mist1.addColorStop(0, 'rgba(178, 214, 208, 0)');
  mist1.addColorStop(0.55, 'rgba(178, 214, 208, 0.13)');
  mist1.addColorStop(1, 'rgba(178, 214, 208, 0)');
  c.fillStyle = mist1;
  c.fillRect(0, h * 0.48, w, h * 0.2);
  ridge(h * 0.78, h * 0.2, '#0a1e20', 5412);
  const mist2 = c.createLinearGradient(0, h * 0.62, 0, h * 0.82);
  mist2.addColorStop(0, 'rgba(190, 224, 216, 0)');
  mist2.addColorStop(0.5, 'rgba(190, 224, 216, 0.16)');
  mist2.addColorStop(1, 'rgba(190, 224, 216, 0)');
  c.fillStyle = mist2;
  c.fillRect(0, h * 0.62, w, h * 0.22);
  ridge(h * 0.9, h * 0.12, '#061618', 7719);

  // Small far cabin light and pine silhouettes.
  paintBokeh(c, w * 0.68, h * 0.655, 12, '#ffc978', 0.85);
  paintBokeh(c, w * 0.68, h * 0.65, 42, '#ffbe6a', 0.3);
  c.fillStyle = 'rgba(4, 14, 14, 0.88)';
  for (let i = 0; i < 6; i += 1) {
    const tx = w * (0.78 + i * 0.032);
    const base = h * 0.9;
    const th = h * (0.12 + (i % 3) * 0.035);
    const tw = w * 0.028;
    c.beginPath();
    c.moveTo(tx, base - th);
    c.lineTo(tx + tw, base);
    c.lineTo(tx - tw, base);
    c.closePath();
    c.fill();
  }
  c.fillStyle = 'rgba(5, 16, 17, 0.92)';
  c.fillRect(0, h * 0.9, w, h * 0.1);
}

function paintBackground(sceneId, canvas, width, height, dpr) {
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (sceneId === 'warm') paintWarmBackground(c, width, height);
  else if (sceneId === 'mountain') paintMountainBackground(c, width, height);
  else paintNeonBackground(c, width, height);
}

/* --------------------------------------------------------------------------
   Mount
   -------------------------------------------------------------------------- */

export function mount(container) {
  if (!(container instanceof HTMLElement)) return () => {};
  container.innerHTML = TEMPLATE;

  const root = container.querySelector('[data-rw-root]');
  const stage = root?.querySelector('[data-rw-stage]');
  const canvas = root?.querySelector('[data-rw-canvas]');
  const ctx = canvas?.getContext('2d', { alpha: false });
  if (!(root instanceof HTMLElement) || !(stage instanceof HTMLElement) || !(canvas instanceof HTMLCanvasElement) || !ctx) {
    container.replaceChildren();
    return () => {};
  }

  const hud = root.querySelector('[data-rw-hud]');
  const side = root.querySelector('[data-rw-side]');
  const sceneGroup = root.querySelector('[data-rw-scene-group]');
  const rainGroup = root.querySelector('[data-rw-rain-group]');
  const sceneIndicatorEl = root.querySelector('[data-rw-scene-indicator]');
  const rainIndicatorEl = root.querySelector('[data-rw-rain-indicator]');
  const sceneButtons = Array.from(root.querySelectorAll('[data-rw-scene]'));
  const rainButtons = Array.from(root.querySelectorAll('[data-rw-rain]'));
  const soundButton = root.querySelector('[data-rw-sound]');
  const soundIcon = root.querySelector('[data-rw-sound-icon]');
  const soundLabel = root.querySelector('[data-rw-sound-label]');
  const focusButton = root.querySelector('[data-rw-focus]');
  const focusLabel = root.querySelector('[data-rw-focus-label]');
  const hintEl = root.querySelector('[data-rw-hint]');
  const clockEl = root.querySelector('[data-rw-clock]');
  const statusEl = root.querySelector('[data-rw-status]');
  const sideScene = root.querySelector('[data-rw-side-scene]');
  const sideRain = root.querySelector('[data-rw-side-rain]');
  const sideTip = root.querySelector('[data-rw-side-tip]');

  const controller = new AbortController();
  const { signal } = controller;
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const timers = new Set();
  const indicators = [];
  const dropPool = [];
  const transientAudio = new Set();

  function readSettings() {
    return sanitizeSettings(readJSON(STORAGE_KEY, null));
  }

  const settings = readSettings();
  const state = {
    scene: settings.scene,
    rain: settings.rain,
    sound: settings.sound,
    reduced: motionQuery.matches,
    visible: !document.hidden,
    inView: true,
    disposed: false,
    width: 0,
    height: 0,
    dpr: 1,
    time: 0,
    lastFrame: 0,
    rafId: 0,
    bgCanvas: null,
    quality: 1,
    qualityClock: 0,
    slowClock: 0,
    frameEma: 1 / 60,
    fogCols: 0,
    fogRows: 0,
    fogGrid: null,
    fogBase: fogBaseFor(settings.scene, settings.rain),
    fogCanvas: null,
    fogCtx: null,
    fogImage: null,
    fogDirty: true,
    drops: [],
    staticDrops: [],
    outsideStreaks: [],
    strokes: [],
    ripples: [],
    spawnAcc: 0,
    mergeTimer: 0,
    mergedCount: 0,
    wipeCount: 0,
    knockCount: 0,
    breathCount: 0,
    gesture: null,
    gestureMode: 'idle',
    swallowPointerId: null,
    focusMode: false,
    controlsHidden: false,
    listeningMs: 0,
    clockLast: performance.now(),
    breathGlow: 0,
    breathX: 0,
    breathY: 0,
    lightning: null,
    nextLightningAt: rand(6500, 12000),
    lightningCount: 0,
    carSweep: null,
    nextCarAt: rand(5200, 9500),
    carSweepCount: 0,
    audioCreated: false
  };

  let hudHideTimer = 0;
  let clockInterval = 0;
  let resizeRaf = 0;
  let resizeObserver = null;
  let intersectionObserver = null;
  let reducedTimer = 0;
  let hintTimer = 0;
  let gestureTimer = 0;
  let audioCtx = null;
  let audioGraph = null;
  let pinkBuffer = null;
  let brownBuffer = null;
  let dropletBuffer = null;
  let thunderTimer = 0;
  let ambientTimer = 0;
  let suspendTimer = 0;
  let lastPingAt = 0;
  let lastGlassAt = 0;
  let midVoices = 0;
  let glassVoices = 0;
  let woodVoices = 0;
  const audioStats = { midDrops: 0, glassDrops: 0, woodTicks: 0, thunders: 0, knocks: 0, breaths: 0 };

  function setTimer(fn, delay) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!state.disposed) fn();
    }, delay);
    timers.add(id);
    return id;
  }

  function clearTimer(id) {
    if (!id) return;
    window.clearTimeout(id);
    timers.delete(id);
  }

  function announce(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function saveSettings() {
    writeJSON(STORAGE_KEY, {
      version: 1,
      scene: state.scene,
      rain: state.rain,
      sound: state.sound
    });
  }

  /* ----------------------------- audio ---------------------------------- */

  function trackVoice(source, nodes = [], onEnded = null) {
    transientAudio.add(source);
    source.addEventListener('ended', () => {
      transientAudio.delete(source);
      try { source.disconnect(); } catch (error) { /* ignore */ }
      for (const node of nodes) {
        try { node.disconnect(); } catch (error) { /* ignore */ }
      }
      if (onEnded) onEnded();
    }, { once: true });
    return source;
  }

  function fillSeamlessNoiseBuffer(ctx, kind, seconds) {
    const sr = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sr * seconds));
    const fade = Math.max(64, Math.floor(sr * 0.35));
    const raw = new Float32Array(length + fade);
    let b0 = 0; let b1 = 0; let b2 = 0; let b3 = 0; let b4 = 0; let b5 = 0; let b6 = 0;
    let brown = 0;
    let dc = 0;
    for (let i = 0; i < raw.length; i += 1) {
      const white = Math.random() * 2 - 1;
      if (kind === 'brown') {
        brown = (brown + 0.02 * white) / 1.02;
        const value = brown * 3.4;
        dc += (value - dc) * 0.0006;
        raw[i] = value - dc;
      } else {
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        b6 = white * 0.115926;
        raw[i] = pink * 0.11;
      }
    }
    let energy = 0;
    for (let i = 0; i < length; i += 1) energy += raw[i] * raw[i];
    const rms = Math.sqrt(energy / Math.max(1, length)) || 1;
    const scale = 0.22 / rms;
    for (let i = 0; i < raw.length; i += 1) raw[i] = Math.tanh(raw[i] * scale);
    const buffer = ctx.createBuffer(1, length, sr);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = raw[i];
    for (let i = 0; i < fade; i += 1) {
      const t = i / fade;
      data[i] = raw[i] * t + raw[length + i] * (1 - t);
    }
    return buffer;
  }

  function createDropletBuffer(ctx) {
    const sr = ctx.sampleRate;
    const duration = 0.42;
    const length = Math.floor(sr * duration);
    const buffer = ctx.createBuffer(1, length, sr);
    const data = buffer.getChannelData(0);
    let phase = 0;
    let peak = 0;
    const tau = TAU;
    for (let i = 0; i < length; i += 1) {
      const t = i / sr;
      const freq = 620 + 280 * Math.exp(-t * 16);
      phase += (tau * freq) / sr;
      const attack = Math.min(1, t / 0.008);
      const tail = Math.min(1, (duration - t) / 0.05);
      const env = attack * Math.exp(-t * 10) * tail;
      const sample = (Math.sin(phase) + 0.08 * Math.sin(phase * 2) * Math.exp(-t * 22)) * env;
      data[i] = sample;
      const mag = Math.abs(sample);
      if (mag > peak) peak = mag;
    }
    const norm = peak > 0 ? 0.8 / peak : 1;
    for (let i = 0; i < length; i += 1) data[i] *= norm;
    return buffer;
  }

  function setAudioParam(param, value, time, immediate = false) {
    if (!audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      param.cancelScheduledValues(now);
      if (immediate) param.setValueAtTime(value, now);
      else param.setTargetAtTime(value, now, Math.max(0.08, time / 3));
    } catch (error) { /* param unavailable after close */ }
  }

  function rampMaster(target, seconds) {
    if (!audioCtx || !audioGraph) return;
    try {
      const now = audioCtx.currentTime;
      const gain = audioGraph.master.gain;
      const current = Math.max(0.0001, gain.value);
      const to = Math.max(0.0001, target);
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current, now);
      gain.linearRampToValueAtTime(to, now + Math.max(0.08, seconds));
    } catch (error) { /* param unavailable after close */ }
  }

  function buildAudioGraph() {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    try {
      audioCtx = new AudioCtor();
    } catch (error) {
      audioCtx = null;
      return false;
    }
    state.audioCreated = true;

    pinkBuffer = fillSeamlessNoiseBuffer(audioCtx, 'pink', 4.5);
    brownBuffer = fillSeamlessNoiseBuffer(audioCtx, 'brown', 5.2);
    dropletBuffer = createDropletBuffer(audioCtx);

    const makeLoop = (buffer) => {
      const src = audioCtx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      return src;
    };

    const farSrc = makeLoop(pinkBuffer);
    const farFilter = audioCtx.createBiquadFilter();
    farFilter.type = 'lowpass';
    farFilter.Q.value = 0.42;
    farFilter.frequency.value = 900;
    const farGain = audioCtx.createGain();
    farGain.gain.value = 0.0001;

    const midSrc = makeLoop(pinkBuffer);
    const midFilter = audioCtx.createBiquadFilter();
    midFilter.type = 'lowpass';
    midFilter.Q.value = 0.45;
    midFilter.frequency.value = 1400;
    const midGain = audioCtx.createGain();
    midGain.gain.value = 0.0001;

    const rumbleSrc = makeLoop(brownBuffer);
    const rumbleFilter = audioCtx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.Q.value = 0.55;
    rumbleFilter.frequency.value = 110;
    const rumbleGain = audioCtx.createGain();
    rumbleGain.gain.value = 0.0001;

    const lfoOsc = audioCtx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 0.058;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 0;

    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 10;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.012;
    compressor.release.value = 0.35;

    const master = audioCtx.createGain();
    master.gain.value = 0.0001;

    lfoOsc.connect(lfoGain);
    lfoGain.connect(farGain.gain);
    farSrc.connect(farFilter);
    farFilter.connect(farGain);
    farGain.connect(compressor);
    midSrc.connect(midFilter);
    midFilter.connect(midGain);
    midGain.connect(compressor);
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(compressor);
    compressor.connect(master);
    master.connect(audioCtx.destination);

    try {
      farSrc.start(0, 0);
      midSrc.start(0, 1.7);
      rumbleSrc.start(0, 0.6);
      lfoOsc.start(0);
    } catch (error) { /* already started */ }

    audioGraph = {
      farSrc, farFilter, farGain,
      midSrc, midFilter, midGain,
      rumbleSrc, rumbleFilter, rumbleGain,
      lfoOsc, lfoGain, compressor, master
    };
    lastGlassAt = 0;
    lastPingAt = 0;
    return true;
  }

  function applyAudioMix(time = 0.5, immediate = false) {
    if (!audioCtx || !audioGraph) return;
    const profile = audioProfileFor(state.scene, state.rain, state.sound && state.visible);
    const set = (param, value) => setAudioParam(param, value, time, immediate);
    set(audioGraph.farFilter.frequency, profile.farCut);
    set(audioGraph.midFilter.frequency, profile.midCut);
    set(audioGraph.rumbleFilter.frequency, profile.rumbleCut);
    set(audioGraph.farGain.gain, profile.farGain);
    set(audioGraph.midGain.gain, profile.midGain);
    set(audioGraph.rumbleGain.gain, profile.rumbleGain);
    set(audioGraph.lfoOsc.frequency, profile.lfoFreq);
    set(audioGraph.lfoGain.gain, profile.lfoDepth);
    rampMaster(profile.master, immediate ? 0.15 : Math.max(0.35, time));
  }

  function startAudioTransport(fade = 0.9) {
    if (!audioCtx || !audioGraph || !state.sound || !state.visible || state.disposed) return;
    applyAudioMix(fade);
    if (!ambientTimer) scheduleAmbient();
    if (!thunderTimer) scheduleThunder();
  }

  function ensureAudio() {
    if (!state.sound || state.disposed) return null;
    clearSuspendTimer();
    if (!audioCtx) {
      if (!buildAudioGraph()) return null;
      if (audioCtx.state === 'suspended' && state.visible) {
        audioCtx.resume().then(() => {
          if (audioCtx && state.sound && state.visible && !state.disposed) startAudioTransport(0.9);
        }).catch(() => {});
      } else {
        startAudioTransport(1.1);
      }
      return audioCtx;
    }
    if (!state.visible) return audioCtx;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().then(() => {
        if (audioCtx && state.sound && state.visible && !state.disposed) startAudioTransport(0.9);
      }).catch(() => {});
    } else {
      if (!ambientTimer) scheduleAmbient();
      if (!thunderTimer) scheduleThunder();
    }
    return audioCtx;
  }

  function clearAmbientTimer() {
    if (!ambientTimer) return;
    window.clearTimeout(ambientTimer);
    ambientTimer = 0;
  }

  function clearSuspendTimer() {
    if (!suspendTimer) return;
    window.clearTimeout(suspendTimer);
    suspendTimer = 0;
  }

  function scheduleAmbient() {
    clearAmbientTimer();
    if (!audioCtx || !audioGraph || !state.sound || !state.visible || state.disposed) return;
    if (audioCtx.state !== 'running') return;
    ambientTimer = window.setTimeout(ambientTick, AMBIENT_TICK_MS);
  }

  function ambientTick() {
    ambientTimer = 0;
    if (!audioCtx || !audioGraph || !state.sound || !state.visible || state.disposed) return;
    if (audioCtx.state !== 'running') return;
    const profile = audioProfileFor(state.scene, state.rain, true);
    const dt = AMBIENT_TICK_MS / 1000;
    const quality = clamp(state.quality, 0.55, 1);
    if (Math.random() < profile.dropRate * dt * quality) spawnMidDrop(profile);
    const nowMs = performance.now();
    if (nowMs - lastGlassAt >= profile.glassMinGap && Math.random() < profile.glassRate * dt * (0.8 + 0.2 * quality)) {
      lastGlassAt = nowMs;
      spawnGlassDrop(profile);
    }
    if (profile.woodChance > 0 && Math.random() < profile.woodChance * dt * quality) spawnWoodTick(profile);
    ambientTimer = window.setTimeout(ambientTick, AMBIENT_TICK_MS);
  }

  function connectWithPan(nodes, panValue = null) {
    for (let i = 0; i < nodes.length - 1; i += 1) nodes[i].connect(nodes[i + 1]);
    let tail = nodes[nodes.length - 1];
    let panner = null;
    if (panValue !== null && typeof audioCtx.createStereoPanner === 'function') {
      panner = audioCtx.createStereoPanner();
      panner.pan.value = clamp(panValue, -1, 1);
      tail.connect(panner);
      tail = panner;
    }
    tail.connect(audioGraph.compressor);
    return panner;
  }

  function spawnMidDrop(profile) {
    if (!audioCtx || !audioGraph || !pinkBuffer || audioCtx.state !== 'running') return;
    const cap = Math.max(2, Math.round(profile.dropMaxVoices * clamp(state.quality, 0.55, 1)));
    if (midVoices >= cap || transientAudio.size > 28) return;
    try {
      const now = audioCtx.currentTime;
      const duration = rand(0.07, 0.19);
      const src = audioCtx.createBufferSource();
      src.buffer = pinkBuffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = profile.dropCutLo * Math.pow(profile.dropCutHi / profile.dropCutLo, Math.random());
      filter.Q.value = rand(1.1, 2.6);
      const gain = audioCtx.createGain();
      const peak = rand(0.03, 0.062) * profile.dropGain;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      const panner = connectWithPan([src, filter, gain], rand(-0.38, 0.38));
      src.start(now, Math.random() * 3.4, duration + 0.04);
      src.stop(now + duration + 0.05);
      midVoices += 1;
      audioStats.midDrops += 1;
      const chain = panner ? [filter, gain, panner] : [filter, gain];
      trackVoice(src, chain, () => { midVoices = Math.max(0, midVoices - 1); });
    } catch (error) { /* ignore audio scheduling failures */ }
  }

  function spawnGlassDrop(profile) {
    if (!audioCtx || !audioGraph || !dropletBuffer || audioCtx.state !== 'running') return;
    if (glassVoices >= 3 || transientAudio.size > 28) return;
    try {
      const now = audioCtx.currentTime;
      const src = audioCtx.createBufferSource();
      src.buffer = dropletBuffer;
      src.playbackRate.value = rand(0.82, 1.35);
      const gain = audioCtx.createGain();
      gain.gain.value = rand(0.036, 0.062) * profile.glassGain;
      const panner = connectWithPan([src, gain], rand(-0.55, 0.55));
      src.start(now);
      glassVoices += 1;
      audioStats.glassDrops += 1;
      const chain = panner ? [gain, panner] : [gain];
      trackVoice(src, chain, () => { glassVoices = Math.max(0, glassVoices - 1); });
    } catch (error) { /* ignore audio scheduling failures */ }
  }

  function spawnWoodTick(profile) {
    if (!audioCtx || !audioGraph || !pinkBuffer || audioCtx.state !== 'running') return;
    if (woodVoices >= 2 || transientAudio.size > 28) return;
    try {
      const now = audioCtx.currentTime;
      const duration = rand(0.07, 0.12);
      const src = audioCtx.createBufferSource();
      src.buffer = pinkBuffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = rand(650, 1250);
      filter.Q.value = rand(1.8, 2.8);
      const gain = audioCtx.createGain();
      const peak = rand(0.018, 0.034) * profile.dropGain;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      const panner = connectWithPan([src, filter, gain], rand(-0.45, 0.45));
      src.start(now, Math.random() * 3.4, duration + 0.03);
      src.stop(now + duration + 0.04);
      woodVoices += 1;
      audioStats.woodTicks += 1;
      const chain = panner ? [filter, gain, panner] : [filter, gain];
      trackVoice(src, chain, () => { woodVoices = Math.max(0, woodVoices - 1); });
    } catch (error) { /* ignore audio scheduling failures */ }
  }

  function clearThunderTimer() {
    if (!thunderTimer) return;
    window.clearTimeout(thunderTimer);
    thunderTimer = 0;
  }

  function scheduleThunder() {
    clearThunderTimer();
    if (!audioCtx || !audioGraph || !state.sound || !state.visible || state.disposed) return;
    const scene = RAIN_SCENES[state.scene] || RAIN_SCENES.neon;
    const rain = RAIN_LEVELS[state.rain] || RAIN_LEVELS.medium;
    const delay = clamp(rand(scene.thunderMin, scene.thunderMax) * rain.thunderScale, 16000, 92000);
    thunderTimer = window.setTimeout(() => {
      thunderTimer = 0;
      if (state.disposed || !state.sound || !state.visible) return;
      if (audioCtx && audioCtx.state === 'running') playThunder();
      scheduleThunder();
    }, delay);
  }

  function playThunder() {
    if (!audioCtx || !audioGraph || !brownBuffer || !state.sound || audioCtx.state !== 'running') return;
    try {
      const now = audioCtx.currentTime;
      const profile = audioProfileFor(state.scene, state.rain, true);
      const src = audioCtx.createBufferSource();
      src.buffer = brownBuffer;
      src.loop = true;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = profile.thunderCut;
      filter.Q.value = 0.5;
      const gain = audioCtx.createGain();
      const attack = rand(0.9, 1.7);
      const hold = rand(0.2, 0.45);
      const decay = rand(2.8, 3.9);
      const peak = clamp(profile.thunderPeak * rand(0.85, 1.1), 0.02, 0.3);
      const total = attack + hold + decay;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + attack);
      gain.gain.setValueAtTime(peak, now + attack + hold);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + total);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(audioGraph.compressor);
      src.start(now, Math.random() * 3);
      src.stop(now + total + 0.12);
      audioStats.thunders += 1;
      trackVoice(src, [filter, gain]);
    } catch (error) { /* ignore audio scheduling failures */ }
  }

  function playDropPing(radius = 4, merged = false) {
    if (!audioCtx || !audioGraph || !dropletBuffer || !state.sound || audioCtx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - lastPingAt < 1500) return;
    if (!merged && Math.random() < 0.65) return;
    lastPingAt = nowMs;
    if (glassVoices >= 3 || transientAudio.size > 28) return;
    try {
      const now = audioCtx.currentTime;
      const profile = audioProfileFor(state.scene, state.rain, true);
      const src = audioCtx.createBufferSource();
      src.buffer = dropletBuffer;
      src.playbackRate.value = clamp(0.86 + (radius - 4) * 0.018 + rand(-0.05, 0.05), 0.8, 1.35);
      const gain = audioCtx.createGain();
      gain.gain.value = rand(0.024, 0.042) * profile.glassGain * (merged ? 1 : 0.75);
      const panner = connectWithPan([src, gain], rand(-0.5, 0.5));
      src.start(now);
      glassVoices += 1;
      audioStats.glassDrops += 1;
      const chain = panner ? [gain, panner] : [gain];
      trackVoice(src, chain, () => { glassVoices = Math.max(0, glassVoices - 1); });
    } catch (error) { /* ignore */ }
  }

  function playKnock() {
    if (!audioCtx || !audioGraph || !state.sound || audioCtx.state !== 'running') return;
    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(84, now);
      osc.frequency.exponentialRampToValueAtTime(46, now + 0.32);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
      osc.connect(gain);
      gain.connect(audioGraph.compressor);
      osc.start(now);
      osc.stop(now + 0.48);
      audioStats.knocks += 1;
      trackVoice(osc, [gain]);

      if (brownBuffer) {
        const burst = audioCtx.createBufferSource();
        burst.buffer = brownBuffer;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 180;
        filter.Q.value = 0.6;
        const burstGain = audioCtx.createGain();
        burstGain.gain.setValueAtTime(0.0001, now);
        burstGain.gain.linearRampToValueAtTime(0.12, now + 0.02);
        burstGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
        burst.connect(filter);
        filter.connect(burstGain);
        burstGain.connect(audioGraph.compressor);
        burst.start(now, Math.random() * 2.5, 0.34);
        burst.stop(now + 0.36);
        trackVoice(burst, [filter, burstGain]);
      }
    } catch (error) { /* ignore */ }
  }

  function playBreath() {
    if (!audioCtx || !audioGraph || !pinkBuffer || !state.sound || audioCtx.state !== 'running') return;
    try {
      const now = audioCtx.currentTime;
      const profile = audioProfileFor(state.scene, state.rain, true);
      const duration = 0.75;
      const src = audioCtx.createBufferSource();
      src.buffer = pinkBuffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 720;
      filter.Q.value = 0.7;
      const gain = audioCtx.createGain();
      const peak = 0.045 * profile.breathGain;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.16);
      gain.gain.setValueAtTime(peak, now + 0.28);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(audioGraph.compressor);
      src.start(now, Math.random() * 3, duration + 0.05);
      src.stop(now + duration + 0.08);
      audioStats.breaths += 1;
      trackVoice(src, [filter, gain]);
    } catch (error) { /* ignore */ }
  }

  function suspendAudio() {
    clearAmbientTimer();
    clearThunderTimer();
    clearSuspendTimer();
    if (!audioCtx || audioCtx.state !== 'running') return;
    rampMaster(0.0001, 0.15);
    suspendTimer = window.setTimeout(() => {
      suspendTimer = 0;
      if (state.disposed || state.visible || !audioCtx) return;
      if (audioCtx.state === 'running') audioCtx.suspend().catch(() => {});
    }, 180);
  }

  function resumeAudioFromVisibility() {
    clearSuspendTimer();
    if (!audioCtx || !state.sound || state.disposed) return;
    const resumed = audioCtx.state === 'suspended' ? audioCtx.resume() : Promise.resolve();
    Promise.resolve(resumed).then(() => {
      if (!audioCtx || !state.sound || state.disposed || !state.visible) return;
      applyAudioMix(0.9);
      if (!ambientTimer) scheduleAmbient();
      if (!thunderTimer) scheduleThunder();
    }).catch(() => {});
  }

  function closeAudio() {
    clearAmbientTimer();
    clearThunderTimer();
    clearSuspendTimer();
    transientAudio.forEach((node) => {
      try { if (typeof node.stop === 'function') node.stop(); } catch (error) { /* ignore */ }
      try { node.disconnect(); } catch (error) { /* ignore */ }
    });
    transientAudio.clear();
    if (audioGraph) {
      const graph = audioGraph;
      for (const source of [graph.farSrc, graph.midSrc, graph.rumbleSrc, graph.lfoOsc]) {
        try { if (typeof source.stop === 'function') source.stop(); } catch (error) { /* ignore */ }
      }
      Object.values(graph).forEach((node) => {
        try { node.disconnect(); } catch (error) { /* ignore */ }
      });
      audioGraph = null;
    }
    pinkBuffer = null;
    brownBuffer = null;
    dropletBuffer = null;
    midVoices = 0;
    glassVoices = 0;
    woodVoices = 0;
    const closing = audioCtx;
    audioCtx = null;
    if (!closing) return { closeCalled: false, state: 'none' };
    let stateAfter = closing.state;
    try {
      const result = closing.close();
      stateAfter = closing.state;
      if (result && typeof result.then === 'function') {
        result.then(() => {
          if (root.__rwCleanupReport) root.__rwCleanupReport.audioState = closing.state;
        }).catch(() => {});
      }
    } catch (error) { /* ignore */ }
    return { closeCalled: true, state: stateAfter };
  }

  /* ----------------------------- UI sync -------------------------------- */

  function updateSoundUi() {
    if (!soundButton || !soundLabel) return;
    soundButton.setAttribute('aria-pressed', String(state.sound));
    soundButton.setAttribute('aria-label', `雨声音效：${state.sound ? '开' : '关'}`);
    soundButton.setAttribute('title', `雨声音效：${state.sound ? '开' : '关'}`);
    soundLabel.textContent = state.sound ? '音效 开' : '音效 关';
    if (soundIcon) {
      soundIcon.querySelector('.mod-rw-sound__waves')?.toggleAttribute('hidden', !state.sound);
      soundIcon.querySelector('.mod-rw-sound__mute')?.toggleAttribute('hidden', state.sound);
    }
  }

  function updateFocusUi() {
    root.dataset.focus = state.focusMode ? 'on' : 'off';
    root.dataset.controls = state.controlsHidden ? 'hidden' : 'show';
    if (focusButton) {
      focusButton.setAttribute('aria-pressed', String(state.focusMode));
      focusButton.setAttribute('aria-label', state.focusMode ? '退出专注模式' : '进入专注模式');
      focusButton.setAttribute('title', state.focusMode ? '退出专注模式' : '专注模式：几秒无操作自动收起控制条');
    }
    if (focusLabel) focusLabel.textContent = state.focusMode ? (state.controlsHidden ? '唤回' : '专注中') : '专注';
    if (hud) {
      if (state.controlsHidden) {
        hud.setAttribute('inert', '');
        hud.setAttribute('aria-hidden', 'true');
      } else {
        hud.removeAttribute('inert');
        hud.removeAttribute('aria-hidden');
      }
    }
    if (side) side.setAttribute('aria-hidden', String(state.controlsHidden));
  }

  function updateSceneUi(animate = true) {
    const scene = RAIN_SCENES[state.scene] || RAIN_SCENES.neon;
    root.dataset.scene = state.scene;
    sceneButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.rwScene === state.scene));
    });
    indicators[0]?.move(animate);
    if (sideScene) sideScene.textContent = scene.label;
    if (sideTip) sideTip.textContent = scene.tip;
    updateSideRain();
  }

  function updateSideRain() {
    const level = RAIN_LEVELS[state.rain] || RAIN_LEVELS.medium;
    const scene = RAIN_SCENES[state.scene] || RAIN_SCENES.neon;
    if (sideRain) sideRain.textContent = `${level.label} · ${scene.sideRain}`;
  }

  function updateRainUi(animate = true) {
    root.dataset.rain = state.rain;
    rainButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.rwRain === state.rain));
    });
    indicators[1]?.move(animate);
    updateSideRain();
  }

  function updateClockUi() {
    if (clockEl) clockEl.textContent = `本次听雨 ${formatClock(state.listeningMs)}`;
  }

  /* ------------------------- focus / auto-hide -------------------------- */

  function clearHudHideTimer() {
    if (!hudHideTimer) return;
    window.clearTimeout(hudHideTimer);
    timers.delete(hudHideTimer);
    hudHideTimer = 0;
  }

  function hideControls() {
    hudHideTimer = 0;
    if (!state.focusMode || state.controlsHidden || state.gesture) return;
    state.controlsHidden = true;
    updateFocusUi();
    announce('控制条已收起，点一下雨窗唤回。');
  }

  function scheduleHudHide() {
    clearHudHideTimer();
    if (!state.focusMode || state.controlsHidden || state.disposed) return;
    hudHideTimer = window.setTimeout(() => {
      timers.delete(hudHideTimer);
      hudHideTimer = 0;
      if (!state.disposed) hideControls();
    }, FOCUS_IDLE_MS);
    timers.add(hudHideTimer);
  }

  function restoreControls(announceText = '') {
    const wasHidden = state.controlsHidden;
    if (wasHidden) {
      state.controlsHidden = false;
      updateFocusUi();
    }
    if (state.focusMode) scheduleHudHide();
    if (wasHidden && announceText) announce(announceText);
  }

  function resetFocusInteraction() {
    if (!state.focusMode) return;
    if (state.controlsHidden) return;
    scheduleHudHide();
  }

  /* --------------------------- canvas geometry -------------------------- */

  function ensureFogGrid(reset = false) {
    const w = state.width;
    const h = state.height;
    if (w < 2 || h < 2) return;
    const cols = FOG_COLS;
    const rows = clamp(Math.round(cols * (h / w)), 28, 112);
    const base = fogBaseFor(state.scene, state.rain);
    state.fogBase = base;
    if (!reset && state.fogGrid && cols === state.fogCols && rows === state.fogRows) {
      state.fogDirty = true;
      return;
    }
    state.fogCols = cols;
    state.fogRows = rows;
    state.fogGrid = new Float32Array(cols * rows);
    state.fogGrid.fill(base);
    const fogCanvas = document.createElement('canvas');
    fogCanvas.width = cols;
    fogCanvas.height = rows;
    const fogCtx = fogCanvas.getContext('2d');
    if (!fogCtx) return;
    const image = fogCtx.createImageData(cols, rows);
    const scene = RAIN_SCENES[state.scene] || RAIN_SCENES.neon;
    for (let i = 0; i < cols * rows; i += 1) {
      const o = i * 4;
      image.data[o] = scene.fogColor[0];
      image.data[o + 1] = scene.fogColor[1];
      image.data[o + 2] = scene.fogColor[2];
      image.data[o + 3] = Math.round(base * scene.fogAlpha * 255);
    }
    state.fogCanvas = fogCanvas;
    state.fogCtx = fogCtx;
    state.fogImage = image;
    state.fogDirty = true;
  }

  function rebuildBackground() {
    if (state.width < 2 || state.height < 2) return;
    if (!state.bgCanvas) state.bgCanvas = document.createElement('canvas');
    state.bgCanvas.width = Math.max(1, Math.round(state.width * state.dpr));
    state.bgCanvas.height = Math.max(1, Math.round(state.height * state.dpr));
    paintBackground(state.scene, state.bgCanvas, state.width, state.height, state.dpr);
  }

  function buildOutsideStreaks() {
    const level = RAIN_LEVELS[state.rain] || RAIN_LEVELS.medium;
    const count = level.streakCount;
    const rng = seededRandom(1709 + count * 31);
    state.outsideStreaks = [];
    for (let i = 0; i < count; i += 1) {
      state.outsideStreaks.push({
        x: rng() * (state.width + 80) - 40,
        len: 12 + rng() * 26,
        speed: 160 + rng() * 180,
        phase: rng() * (state.height + 60),
        alpha: 0.06 + rng() * 0.1,
        slant: 0.15 + rng() * 0.1
      });
    }
  }

  function resetDropsArray() {
    while (state.drops.length) {
      dropPool.push(state.drops.pop());
    }
  }

  function acquireDrop() {
    const drop = dropPool.pop() || {};
    drop.x = 0;
    drop.y = 0;
    drop.r = 3;
    drop.vy = 0;
    drop.trail = 0;
    drop.stick = 1;
    drop.sliding = false;
    drop.drift = 0;
    drop.seed = 0;
    drop.knockBoost = 0;
    return drop;
  }

  function releaseDropAt(index) {
    if (index < 0 || index >= state.drops.length) return;
    const [drop] = state.drops.splice(index, 1);
    if (drop && dropPool.length < RAIN_WINDOW_CONFIG.maxDrops + 4) dropPool.push(drop);
  }

  function effectiveMaxDrops() {
    const level = RAIN_LEVELS[state.rain] || RAIN_LEVELS.medium;
    return Math.max(16, Math.round(level.dropCap * state.quality));
  }

  function spawnDrop(initial = false) {
    if (state.width < 4 || state.height < 4) return null;
    const max = effectiveMaxDrops();
    if (state.drops.length >= max) return null;
    const level = RAIN_LEVELS[state.rain] || RAIN_LEVELS.medium;
    const drop = acquireDrop();
    const bigChance = Math.random();
    drop.r = clamp((bigChance < 0.1 ? rand(5.2, 8.2) : rand(2, 5.1)) * (state.rain === 'storm' ? 1.08 : 1), 1.8, 9);
    drop.x = rand(state.width * 0.04, state.width * 0.96);
    drop.y = initial ? rand(state.height * 0.08, state.height * 0.88) : rand(state.height * 0.05, state.height * 0.82);
    drop.sliding = false;
    drop.vy = 0;
    drop.trail = 0;
    drop.drift = rand(-7, 7);
    drop.seed = rand(0, TAU);
    drop.knockBoost = 0;
    drop.stick = Math.random() < 0.34 ? rand(0, 0.7) / level.fallSpeed : rand(0.8, 4.4) / level.fallSpeed;
    if (drop.r > 6.4) drop.stick *= 0.55;
    state.drops.push(drop);
    return drop;
  }

  function seedDrops() {
    resetDropsArray();
    const count = Math.max(8, Math.round(effectiveMaxDrops() * 0.42));
    for (let i = 0; i < count; i += 1) spawnDrop(true);
    state.spawnAcc = 0;
  }

  function buildStaticDrops() {
    const level = RAIN_LEVELS[state.rain] || RAIN_LEVELS.medium;
    const count = clamp(Math.round(level.dropCap * 0.56), 22, 66);
    const rng = seededRandom(3301 + count * 17 + (state.scene === 'warm' ? 7 : state.scene === 'mountain' ? 13 : 0));
    state.staticDrops = [];
    for (let i = 0; i < count; i += 1) {
      const r = rng() < 0.16 ? 4.6 + rng() * 3.6 : 2 + rng() * 3;
      state.staticDrops.push({
        x: state.width * (0.04 + rng() * 0.92),
        y: state.height * (0.1 + rng() * 0.82),
        r,
        trail: rng() < 0.35 ? 10 + rng() * 26 : 0,
        seed: rng() * TAU,
        sliding: false,
        vy: 0,
        drift: 0,
        stick: 1,
        knockBoost: 0
      });
    }
  }

  function resize() {
    if (state.disposed) return;
    const rect = stage.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (width < 40 || height < 40) return;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    if (width === state.width && height === state.height && dpr === state.dpr && state.bgCanvas) return;
    state.width = width;
    state.height = height;
    state.dpr = dpr;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.strokes.length = 0;
    state.ripples.length = 0;
    state.lightning = null;
    state.carSweep = null;
    ensureFogGrid(true);
    rebuildBackground();
    buildOutsideStreaks();
    if (state.reduced) resetDropsArray();
    else seedDrops();
    buildStaticDrops();
    renderImmediate();
  }

  /* ------------------------- fog / trace helpers ------------------------ */

  function forFogCells(cx, cy, radius, fn) {
    const grid = state.fogGrid;
    if (!grid || state.width < 2 || state.height < 2) return;
    const cols = state.fogCols;
    const rows = state.fogRows;
    const sx = cols / state.width;
    const sy = rows / state.height;
    const c0 = Math.max(0, Math.floor((cx - radius) * sx));
    const c1 = Math.min(cols - 1, Math.floor((cx + radius) * sx));
    const r0 = Math.max(0, Math.floor((cy - radius) * sy));
    const r1 = Math.min(rows - 1, Math.floor((cy + radius) * sy));
    for (let row = r0; row <= r1; row += 1) {
      const wy = (row + 0.5) / sy;
      for (let col = c0; col <= c1; col += 1) {
        const wx = (col + 0.5) / sx;
        const dx = wx - cx;
        const dy = wy - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > radius) continue;
        const t = 1 - dist / radius;
        const falloff = t * t * (3 - 2 * t);
        fn(row * cols + col, falloff);
      }
    }
  }

  function stampWipe(cx, cy) {
    if (!state.fogGrid) return;
    const radius = state.width < 520 ? 25 : 31;
    forFogCells(cx, cy, radius, (index, falloff) => {
      // 擦掉大部分雾气但留一层薄水膜：避免整条擦痕发黑，看起来像被抹开的玻璃。
      const next = state.fogGrid[index] * (1 - 0.72 * falloff);
      state.fogGrid[index] = next < 0.015 ? 0.015 * state.fogBase : next;
    });
    state.fogDirty = true;
  }

  function wipeAt(x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.5) {
      stampWipe(x1, y1);
      state.strokes.push({ x1: x1 - 0.4, y1: y1 - 0.4, x2: x1 + 0.4, y2: y1 + 0.4, life: 1 });
    } else {
      const step = state.width < 520 ? 8 : 10;
      const count = Math.max(1, Math.ceil(distance / step));
      for (let i = 0; i <= count; i += 1) {
        const t = i / count;
        stampWipe(x0 + dx * t, y0 + dy * t);
      }
      state.strokes.push({ x1: x0, y1: y0, x2: x1, y2: y1, life: 1 });
    }
    while (state.strokes.length > RAIN_WINDOW_CONFIG.maxStrokeSegments) state.strokes.shift();
    state.fogDirty = true;
  }

  function breathAt(x, y, dt) {
    if (!state.fogGrid) return;
    const radius = state.width < 520 ? 58 : 70;
    forFogCells(x, y, radius, (index, falloff) => {
      const next = state.fogGrid[index] + dt * 1.08 * falloff;
      state.fogGrid[index] = next > 1 ? 1 : next;
    });
    state.breathGlow = Math.min(1, state.breathGlow + dt * 4.2);
    state.breathX = x;
    state.breathY = y;
    state.fogDirty = true;
  }

  function applyFogRegen(dt) {
    const grid = state.fogGrid;
    if (!grid) return false;
    const scene = RAIN_SCENES[state.scene] || RAIN_SCENES.neon;
    const base = state.fogBase;
    const k = 1 - Math.exp(-scene.fogRegen * dt);
    let changed = false;
    for (let i = 0; i < grid.length; i += 1) {
      const diff = base - grid[i];
      if (Math.abs(diff) <= 0.002) continue;
      let next = grid[i] + diff * k;
      if (Math.abs(base - next) < 0.002) next = base;
      grid[i] = next;
      changed = true;
    }
    if (changed) state.fogDirty = true;
    return changed;
  }

  function fogNeedsRegen() {
    const grid = state.fogGrid;
    if (!grid) return false;
    for (let i = 0; i < grid.length; i += 1) {
      if (Math.abs(grid[i] - state.fogBase) > 0.004) return true;
    }
    return false;
  }

  /* --------------------------- drop simulation -------------------------- */

  function resolveMerges() {
    let merges = 0;
    for (let guard = 0; guard < 6; guard += 1) {
      const pair = findMergePair(state.drops, RAIN_WINDOW_CONFIG.dropMergeFactor);
      if (!pair) break;
      let [i, j] = pair;
      if (state.drops[i].r < state.drops[j].r) [i, j] = [j, i];
      const keep = state.drops[i];
      const other = state.drops[j];
      const total = keep.r * keep.r + other.r * other.r;
      const nx = (keep.x * keep.r * keep.r + other.x * other.r * other.r) / total;
      const ny = (keep.y * keep.r * keep.r + other.y * other.r * other.r) / total;
      keep.r = mergeRadius(keep.r, other.r);
      keep.x = nx;
      keep.y = ny;
      keep.trail = Math.max(keep.trail, other.trail);
      keep.vy = Math.max(keep.vy, other.vy);
      keep.sliding = keep.sliding || other.sliding;
      keep.stick = Math.min(keep.stick, other.stick);
      keep.knockBoost = Math.max(keep.knockBoost || 0, other.knockBoost || 0);
      releaseDropAt(j);
      state.mergedCount += 1;
      merges += 1;
      playDropPing(keep.r, true);
    }
    return merges;
  }

  function updateDrops(dt) {
    const level = RAIN_LEVELS[state.rain] || RAIN_LEVELS.medium;
    const max = effectiveMaxDrops();
    while (state.drops.length > max) releaseDropAt(state.drops.length - 1);
    state.spawnAcc += level.spawnRate * dt * state.quality;
    let guard = 0;
    while (state.spawnAcc >= 1 && guard < 4) {
      state.spawnAcc -= 1;
      spawnDrop(false);
      guard += 1;
    }
    for (let i = state.drops.length - 1; i >= 0; i -= 1) {
      const drop = state.drops[i];
      if (!drop.sliding) {
        drop.stick -= dt;
        if (drop.stick <= 0) {
          drop.sliding = true;
          drop.vy = (12 + drop.r * 6.2) * level.fallSpeed * rand(0.86, 1.16) + (drop.knockBoost || 0);
          drop.knockBoost = 0;
          playDropPing(drop.r, false);
        }
      } else {
        const terminal = (92 + drop.r * 10.5) * level.fallSpeed;
        drop.vy = Math.min(drop.vy + 34 * dt, terminal);
        drop.y += drop.vy * dt;
        drop.x += Math.sin(state.time * 1.6 + drop.seed) * 2.4 * dt + drop.drift * 0.18 * dt;
        drop.x = clamp(drop.x, 4, state.width - 4);
        drop.trail = Math.min(drop.trail + drop.vy * dt, Math.min(116, 16 + drop.r * 7.4));
        if (drop.y - drop.r > state.height + 14) releaseDropAt(i);
      }
    }
    state.mergeTimer -= dt;
    if (state.mergeTimer <= 0) {
      state.mergeTimer = 0.075;
      resolveMerges();
    }
  }

  function updateStrokes(dt) {
    for (let i = state.strokes.length - 1; i >= 0; i -= 1) {
      state.strokes[i].life -= dt * 0.62;
      if (state.strokes[i].life <= 0) state.strokes.splice(i, 1);
    }
  }

  function updateRipples(dt) {
    for (let i = state.ripples.length - 1; i >= 0; i -= 1) {
      state.ripples[i].age += dt;
      if (state.ripples[i].age >= state.ripples[i].duration) state.ripples.splice(i, 1);
    }
  }

  function updateAmbient(dt) {
    const scene = RAIN_SCENES[state.scene] || RAIN_SCENES.neon;
    if (state.lightning) {
      state.lightning.t += dt;
      if (state.lightning.t >= state.lightning.duration) state.lightning = null;
    }
    state.nextLightningAt -= dt * 1000;
    if (state.nextLightningAt <= 0) {
      state.nextLightningAt = rand(8500, 19000);
      if (Math.random() < scene.lightningChance) {
        state.lightning = {
          t: 0,
          duration: 0.62,
          x: rand(0.18, 0.82),
          seed: Math.floor(rand(1, 99999))
        };
        state.lightningCount += 1;
      }
    }
    if (scene.carSweep) {
      if (state.carSweep) {
        state.carSweep.t += dt;
        if (state.carSweep.t >= state.carSweep.duration) state.carSweep = null;
      } else {
        state.nextCarAt -= dt * 1000;
        if (state.nextCarAt <= 0) {
          state.nextCarAt = rand(7000, 13000);
          state.carSweep = { t: 0, duration: 2.3, dir: Math.random() < 0.5 ? 1 : -1 };
          state.carSweepCount += 1;
        }
      }
    } else {
      state.carSweep = null;
    }
  }

  function updateQuality(dt) {
    state.frameEma = state.frameEma * 0.92 + dt * 0.08;
    state.qualityClock += dt;
    if (dt > 0.032) state.slowClock += dt;
    else state.slowClock = Math.max(0, state.slowClock - dt * 0.55);
    if (state.qualityClock < 1.6) return;
    state.qualityClock = 0;
    if (state.slowClock > 0.72 && state.quality > 0.56) {
      state.quality = Math.max(0.55, state.quality - 0.15);
      state.slowClock = 0;
      const max = effectiveMaxDrops();
      while (state.drops.length > max) releaseDropAt(state.drops.length - 1);
    }
  }

  /* ------------------------------- drawing ------------------------------ */

  function paintFogLayer() {
    const grid = state.fogGrid;
    const image = state.fogImage;
    const fogCanvas = state.fogCanvas;
    if (!grid || !image || !fogCanvas || !state.fogCtx) return;
    const scene = RAIN_SCENES[state.scene] || RAIN_SCENES.neon;
    const data = image.data;
    const maxAlpha = scene.fogAlpha;
    for (let i = 0; i < grid.length; i += 1) {
      data[i * 4 + 3] = Math.round(clamp(grid[i], 0, 1) * maxAlpha * 255);
    }
    state.fogCtx.putImageData(image, 0, 0);
    state.fogDirty = false;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fogCanvas, 0, 0, state.width, state.height);
    ctx.restore();
  }

  function drawOutsideRain() {
    const level = RAIN_LEVELS[state.rain] || RAIN_LEVELS.medium;
    const tone = state.scene === 'warm' ? '255, 214, 178' : state.scene === 'mountain' ? '188, 222, 214' : '158, 214, 255';
    const h = state.height;
    const span = h + 120;
    ctx.save();
    ctx.lineCap = 'round';
    for (const streak of state.outsideStreaks) {
      const y = ((streak.phase + state.time * streak.speed * level.outsideSpeed) % span) - 60;
      ctx.strokeStyle = `rgba(${tone}, ${streak.alpha})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(streak.x, y);
      ctx.lineTo(streak.x - streak.len * streak.slant, y + streak.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCarSweep() {
    if (!state.carSweep) return;
    const sweep = state.carSweep;
    const p = clamp(sweep.t / sweep.duration, 0, 1);
    const x = sweep.dir > 0 ? -0.15 * state.width + p * 1.3 * state.width : 1.15 * state.width - p * 1.3 * state.width;
    const y = state.height * 0.72;
    const alpha = Math.sin(p * Math.PI) * 0.4;
    if (alpha <= 0.005) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createRadialGradient(x, y, 0, x, y, state.width * 0.16);
    grad.addColorStop(0, `rgba(190, 240, 255, ${alpha})`);
    grad.addColorStop(0.35, `rgba(255, 208, 130, ${alpha * 0.65})`);
    grad.addColorStop(1, 'rgba(255, 208, 130, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, state.width * 0.18, state.height * 0.065, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 244, 220, ${alpha * 0.8})`;
    ctx.beginPath();
    ctx.arc(x - state.width * 0.02, y, 3.5, 0, TAU);
    ctx.arc(x + state.width * 0.055, y, 3.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawLightning() {
    if (!state.lightning) return;
    const bolt = state.lightning;
    const p = clamp(bolt.t / bolt.duration, 0, 1);
    const fade = p < 0.14 ? p / 0.14 : Math.max(0, 1 - (p - 0.14) / 0.86);
    if (fade <= 0.005) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(176, 218, 255, ${fade * 0.22})`;
    ctx.fillRect(0, 0, state.width, state.height);
    const rng = seededRandom(bolt.seed);
    let x = state.width * bolt.x;
    let y = 0;
    ctx.strokeStyle = `rgba(214, 240, 255, ${fade * 0.62})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 0; i < 6; i += 1) {
      x += (rng() - 0.5) * state.width * 0.055;
      y += state.height * (0.035 + rng() * 0.025);
      ctx.lineTo(x, y);
      if (i === 2) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rng() - 0.5) * state.width * 0.06, y + state.height * 0.045);
        ctx.lineTo(x + (rng() - 0.5) * state.width * 0.08, y + state.height * 0.085);
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawDrops() {
    const drops = state.reduced ? state.staticDrops : state.drops;
    if (!drops || !drops.length) return;
    const scene = state.scene === 'warm'
      ? { body: 'rgba(255, 226, 192, 0.26)', rim: 'rgba(255, 232, 204, 0.62)', hi: 'rgba(255, 250, 240, 0.88)', trail: 'rgba(255, 215, 170, 0.2)' }
      : state.scene === 'mountain'
        ? { body: 'rgba(188, 226, 216, 0.28)', rim: 'rgba(214, 244, 235, 0.66)', hi: 'rgba(244, 255, 250, 0.9)', trail: 'rgba(176, 218, 206, 0.2)' }
        : { body: 'rgba(164, 216, 255, 0.27)', rim: 'rgba(206, 238, 255, 0.68)', hi: 'rgba(245, 252, 255, 0.92)', trail: 'rgba(156, 210, 255, 0.2)' };
    ctx.save();
    ctx.lineCap = 'round';
    for (const drop of drops) {
      if (drop.trail > 1) {
        ctx.strokeStyle = scene.trail;
        ctx.lineWidth = Math.max(1.2, drop.r * 0.62);
        ctx.beginPath();
        ctx.moveTo(drop.x - Math.sin(drop.seed) * 1.2, drop.y - drop.trail);
        ctx.lineTo(drop.x, drop.y);
        ctx.stroke();
      }
    }
    for (const drop of drops) {
      ctx.fillStyle = scene.body;
      ctx.strokeStyle = scene.rim;
      ctx.lineWidth = Math.max(0.8, drop.r * 0.16);
      ctx.beginPath();
      ctx.ellipse(drop.x, drop.y, drop.r * 0.9, drop.r * (drop.sliding ? 1.12 : 1), 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = scene.hi;
      ctx.beginPath();
      ctx.arc(drop.x - drop.r * 0.3, drop.y - drop.r * 0.32, Math.max(0.65, drop.r * 0.24), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStrokesAndRipples() {
    if (state.strokes.length) {
      ctx.save();
      ctx.lineCap = 'round';
      const wide = state.width < 520 ? 40 : 54;
      // 宽而淡的玻璃反光带，让擦开的水痕像清透玻璃而不是黑色划痕。
      ctx.strokeStyle = `rgba(196, 232, 255, 0.13)`;
      ctx.lineWidth = wide;
      ctx.beginPath();
      for (const seg of state.strokes) {
        if (seg.life <= 0.01) continue;
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
      }
      ctx.stroke();
      for (const seg of state.strokes) {
        const life = clamp(seg.life, 0, 1);
        ctx.strokeStyle = `rgba(214, 244, 255, ${life * 0.13})`;
        ctx.lineWidth = 4.2 + life * 2.4;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(232, 250, 255, ${life * 0.4})`;
        ctx.lineWidth = 1.4 + life * 1.2;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1 - 0.6);
        ctx.lineTo(seg.x2, seg.y2 - 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (state.ripples.length) {
      ctx.save();
      for (const ripple of state.ripples) {
        if (state.reduced) {
          ctx.strokeStyle = 'rgba(220, 244, 255, 0.4)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(ripple.x, ripple.y, ripple.maxR * 0.45, 0, TAU);
          ctx.stroke();
          continue;
        }
        const p = clamp(ripple.age / ripple.duration, 0, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        const radius = ripple.maxR * eased;
        ctx.strokeStyle = `rgba(220, 244, 255, ${(1 - p) * 0.5})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, Math.max(2, radius), 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = `rgba(220, 244, 255, ${(1 - p) * 0.22})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, Math.max(1, radius * 0.62), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawBreathGlow() {
    if (state.breathGlow <= 0.01) return;
    const x = state.breathX;
    const y = state.breathY;
    const r = state.width < 520 ? 74 : 90;
    const glow = state.breathGlow;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255, 236, 214, ${0.17 * glow})`);
    g.addColorStop(0.5, `rgba(220, 236, 250, ${0.07 * glow})`);
    g.addColorStop(1, 'rgba(220, 236, 250, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawWindowFrame() {
    const w = state.width;
    const h = state.height;
    const narrow = w < 520;
    const t = narrow ? 9 : 12;
    const b = narrow ? 14 : 18;
    const scene = state.scene;
    const frameColor = scene === 'warm' ? '#1a0d0c' : scene === 'mountain' ? '#21140f' : '#050b14';
    const edge = scene === 'warm' ? 'rgba(255, 190, 126, 0.26)' : scene === 'mountain' ? 'rgba(214, 174, 126, 0.2)' : 'rgba(112, 224, 255, 0.24)';
    const sill = scene === 'warm' ? '#281411' : scene === 'mountain' ? '#2c1a13' : '#0a1420';
    ctx.save();
    ctx.fillStyle = frameColor;
    ctx.fillRect(0, 0, w, t);
    ctx.fillRect(0, 0, t, h);
    ctx.fillRect(w - t, 0, t, h);
    ctx.fillRect(0, h - b, w, b);
    ctx.fillStyle = sill;
    ctx.fillRect(0, h - b, w, b);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(0, h - b, w, 1);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(t + 0.5, t);
    ctx.lineTo(t + 0.5, h - b);
    ctx.moveTo(w - t - 0.5, t);
    ctx.lineTo(w - t - 0.5, h - b);
    ctx.moveTo(t, t + 0.5);
    ctx.lineTo(w - t, t + 0.5);
    ctx.stroke();
    if (scene === 'mountain') {
      const rng = seededRandom(8102);
      ctx.strokeStyle = 'rgba(255, 208, 154, 0.1)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 9; i += 1) {
        const y = h - b + 3 + rng() * (b - 6);
        ctx.beginPath();
        ctx.moveTo(rng() * w * 0.3, y);
        ctx.lineTo(rng() * w * 0.4 + w * 0.55, y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawScene() {
    if (state.width < 2 || state.height < 2) return;
    const w = state.width;
    const h = state.height;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (state.bgCanvas) ctx.drawImage(state.bgCanvas, 0, 0, w, h);
    if (!state.reduced) {
      drawOutsideRain();
      drawCarSweep();
      drawLightning();
    }
    paintFogLayer();
    drawBreathGlow();
    drawDrops();
    drawStrokesAndRipples();
    drawWindowFrame();
  }

  function renderImmediate() {
    if (state.disposed) return;
    drawScene();
  }

  /* ------------------------------- loop --------------------------------- */

  function shouldLoop() {
    return !state.disposed && !state.reduced && state.visible && state.inView;
  }

  function stopLoop() {
    if (!state.rafId) return;
    window.cancelAnimationFrame(state.rafId);
    state.rafId = 0;
  }

  function frame(now) {
    state.rafId = 0;
    if (!shouldLoop()) return;
    if (!state.lastFrame) state.lastFrame = now;
    const dt = clamp((now - state.lastFrame) / 1000, 0, 0.05);
    state.lastFrame = now;
    state.time += dt;
    updateQuality(dt);
    updateDrops(dt);
    updateAmbient(dt);
    updateStrokes(dt);
    updateRipples(dt);
    if (state.gesture && state.gesture.mode === 'breath') {
      breathAt(state.gesture.x, state.gesture.y, dt);
    }
    state.breathGlow = Math.max(0, state.breathGlow - dt * 1.7);
    applyFogRegen(dt);
    drawScene();
    if (shouldLoop()) state.rafId = window.requestAnimationFrame(frame);
  }

  function ensureLoop() {
    if (!shouldLoop() || state.rafId) return;
    state.lastFrame = 0;
    state.rafId = window.requestAnimationFrame(frame);
  }

  function clearReducedTimer() {
    if (!reducedTimer) return;
    window.clearTimeout(reducedTimer);
    timers.delete(reducedTimer);
    reducedTimer = 0;
  }

  function scheduleReducedRegen(delay = 140) {
    if (state.disposed || !state.reduced || !state.visible || state.reducedTimer) return;
    reducedTimer = window.setTimeout(() => {
      timers.delete(reducedTimer);
      reducedTimer = 0;
      if (state.disposed || !state.reduced || !state.visible) return;
      let changed = applyFogRegen(0.14);
      let ripplesChanged = false;
      if (state.ripples.length) {
        for (const ripple of state.ripples) {
          ripple.age += 0.14;
          ripplesChanged = true;
        }
        state.ripples = state.ripples.filter((ripple) => ripple.age < 0.42);
      }
      if (state.strokes.length) {
        for (const seg of state.strokes) seg.life -= 0.09;
        state.strokes = state.strokes.filter((seg) => seg.life > 0);
        changed = true;
      }
      drawScene();
      if (fogNeedsRegen() || state.ripples.length || state.strokes.length) {
        scheduleReducedRegen(ripplesChanged ? 140 : 160);
      }
    }, delay);
    timers.add(reducedTimer);
  }

  function handleVisibility() {
    state.visible = !document.hidden;
    if (state.disposed) return;
    if (!state.visible) {
      stopLoop();
      clearReducedTimer();
      suspendAudio();
      return;
    }
    state.clockLast = performance.now();
    if (state.reduced) {
      drawScene();
      if (fogNeedsRegen()) scheduleReducedRegen();
    } else {
      ensureLoop();
    }
    if (state.sound && audioCtx) resumeAudioFromVisibility();
  }

  /* ----------------------------- gesture -------------------------------- */

  function localPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(event.clientX - rect.left, 0, rect.width),
      y: clamp(event.clientY - rect.top, 0, rect.height)
    };
  }

  function clearGestureTimer() {
    if (!gestureTimer) return;
    window.clearTimeout(gestureTimer);
    timers.delete(gestureTimer);
    gestureTimer = 0;
  }

  function triggerBreath(gesture) {
    clearGestureTimer();
    if (!gesture || gesture.mode !== 'pending') return;
    gesture.mode = 'breath';
    state.gestureMode = 'breath';
    state.breathCount += 1;
    state.breathX = gesture.x;
    state.breathY = gesture.y;
    breathAt(gesture.x, gesture.y, 0.2);
    playBreath();
    state.breathGlow = Math.min(1, state.breathGlow + 0.55);
    announce('呼出一口热气，玻璃又起雾了。');
    if (state.reduced) {
      drawScene();
      scheduleReducedRegen();
    } else {
      ensureLoop();
    }
  }

  function onLongPressTimer() {
    gestureTimer = 0;
    const gesture = state.gesture;
    if (!gesture || gesture.mode !== 'pending') return;
    triggerBreath(gesture);
  }

  function endGesture(pointerId, cancelled = false) {
    if (state.swallowPointerId === pointerId) {
      state.swallowPointerId = null;
      return;
    }
    const gesture = state.gesture;
    if (!gesture || gesture.id !== pointerId) return;
    clearGestureTimer();
    if (gesture.mode === 'breath') {
      state.breathGlow = 0;
      if (state.reduced) {
        drawScene();
        scheduleReducedRegen();
      }
    }
    state.gesture = null;
    state.gestureMode = 'idle';
    try { canvas.releasePointerCapture(pointerId); } catch (error) { /* ignore */ }
    if (state.focusMode && !state.controlsHidden) scheduleHudHide();
    if (cancelled) return;
    void gesture;
  }

  function onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (state.gesture) return;
    event.preventDefault();
    if (state.controlsHidden) {
      // The first touch while the HUD is auto-hidden only brings the HUD back.
      state.swallowPointerId = event.pointerId;
      restoreControls();
      try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
      resetFocusInteraction();
      return;
    }
    resetFocusInteraction();
    const point = localPoint(event);
    const gesture = {
      id: event.pointerId,
      startX: point.x,
      startY: point.y,
      x: point.x,
      y: point.y,
      startedAt: performance.now(),
      mode: 'pending'
    };
    state.gesture = gesture;
    state.gestureMode = 'pending';
    try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
    clearGestureTimer();
    gestureTimer = window.setTimeout(() => {
      timers.delete(gestureTimer);
      gestureTimer = 0;
      if (!state.disposed) onLongPressTimer();
    }, LONG_PRESS_MS);
    timers.add(gestureTimer);
  }

  function onPointerMove(event) {
    if (state.swallowPointerId === event.pointerId) return;
    const gesture = state.gesture;
    if (!gesture || gesture.id !== event.pointerId) return;
    event.preventDefault();
    const point = localPoint(event);
    if (gesture.mode === 'pending') {
      const distance = Math.hypot(point.x - gesture.startX, point.y - gesture.startY);
      if (distance > MOVE_THRESHOLD) {
        clearGestureTimer();
        gesture.mode = 'wipe';
        state.gestureMode = 'wipe';
        state.wipeCount += 1;
        wipeAt(gesture.startX, gesture.startY, point.x, point.y);
        gesture.x = point.x;
        gesture.y = point.y;
        announce('正在擦开玻璃上的雾气。');
        if (state.reduced) {
          drawScene();
          scheduleReducedRegen();
        }
      }
      return;
    }
    if (gesture.mode === 'wipe') {
      wipeAt(gesture.x, gesture.y, point.x, point.y);
      gesture.x = point.x;
      gesture.y = point.y;
      if (state.reduced) {
        drawScene();
        scheduleReducedRegen();
      }
    } else if (gesture.mode === 'breath') {
      gesture.x = point.x;
      gesture.y = point.y;
      state.breathX = point.x;
      state.breathY = point.y;
      breathAt(point.x, point.y, 0.12);
      if (state.reduced) {
        drawScene();
        scheduleReducedRegen();
      }
    }
  }

  function onPointerUp(event) {
    if (state.swallowPointerId === event.pointerId) {
      state.swallowPointerId = null;
      try { canvas.releasePointerCapture(event.pointerId); } catch (error) { /* ignore */ }
      return;
    }
    const gesture = state.gesture;
    if (!gesture || gesture.id !== event.pointerId) return;
    event.preventDefault();
    const point = localPoint(event);
    const elapsed = performance.now() - gesture.startedAt;
    const distance = Math.hypot(point.x - gesture.startX, point.y - gesture.startY);
    clearGestureTimer();
    if (gesture.mode === 'pending' && distance <= MOVE_THRESHOLD && elapsed < LONG_PRESS_MS) {
      knock(point.x, point.y);
    } else if (gesture.mode === 'breath') {
      state.breathGlow = 0;
      if (state.reduced) {
        drawScene();
        scheduleReducedRegen();
      }
    }
    state.gesture = null;
    state.gestureMode = 'idle';
    try { canvas.releasePointerCapture(event.pointerId); } catch (error) { /* ignore */ }
    if (state.focusMode && !state.controlsHidden) scheduleHudHide();
    if (state.sound) ensureAudio();
  }

  function onPointerCancel(event) {
    if (state.swallowPointerId === event.pointerId) {
      state.swallowPointerId = null;
      return;
    }
    const gesture = state.gesture;
    if (!gesture || gesture.id !== event.pointerId) return;
    if (gesture.mode === 'breath') {
      state.breathGlow = 0;
      if (state.reduced) drawScene();
    }
    clearGestureTimer();
    state.gesture = null;
    state.gestureMode = 'idle';
    try { canvas.releasePointerCapture(event.pointerId); } catch (error) { /* ignore */ }
  }

  function knock(x, y) {
    state.knockCount += 1;
    state.ripples.push({
      x,
      y,
      age: 0,
      duration: 0.86,
      maxR: Math.min(state.width * 0.34, 46 + Math.random() * 24)
    });
    while (state.ripples.length > RAIN_WINDOW_CONFIG.maxRipples) state.ripples.shift();
    const level = RAIN_LEVELS[state.rain] || RAIN_LEVELS.medium;
    if (state.reduced) {
      // Static droplets shiver once without starting a continuous loop.
      for (const drop of state.staticDrops) {
        const dx = drop.x - x;
        const dy = drop.y - y;
        if (Math.hypot(dx, dy) < 170) {
          drop.y = clamp(drop.y + 4 + Math.random() * 7, 6, state.height - 12);
          drop.trail = Math.min(40, drop.trail + 8);
        }
      }
      drawScene();
      scheduleReducedRegen(120);
    } else {
      for (const drop of state.drops) {
        const dx = drop.x - x;
        const dy = drop.y - y;
        if (Math.hypot(dx, dy) < 190) {
          if (drop.sliding) {
            drop.vy = Math.max(drop.vy, (30 + drop.r * 5) * level.fallSpeed);
            drop.trail = Math.min(90, drop.trail + 8 + drop.r * 1.6);
          } else {
            drop.stick = Math.min(drop.stick, rand(0, 0.16));
            drop.knockBoost = rand(9, 24);
          }
        }
      }
      ensureLoop();
    }
    playKnock();
    announce('敲了一下窗，雨滴跟着震了震。');
  }

  /* ----------------------------- clock / hint --------------------------- */

  function startClock() {
    updateClockUi();
    state.clockLast = performance.now();
    clockInterval = window.setInterval(() => {
      if (state.disposed) return;
      const now = performance.now();
      if (!document.hidden) {
        state.listeningMs += clamp(now - state.clockLast, 0, 2500);
        updateClockUi();
      }
      state.clockLast = now;
    }, 1000);
  }

  /* --------------------------- state switching -------------------------- */

  function switchScene(nextScene, animate = true) {
    if (!Object.prototype.hasOwnProperty.call(RAIN_SCENES, nextScene) || nextScene === state.scene) return;
    state.scene = nextScene;
    updateSceneUi(animate);
    saveSettings();
    state.fogBase = fogBaseFor(state.scene, state.rain);
    ensureFogGrid(true);
    rebuildBackground();
    buildOutsideStreaks();
    buildStaticDrops();
    state.lightning = null;
    state.carSweep = null;
    state.nextLightningAt = rand(6500, 12000);
    state.nextCarAt = rand(5200, 9500);
    if (!state.reduced) seedDrops();
    if (audioCtx) applyAudioMix(0.55);
    if (audioCtx && state.sound && state.visible && !ambientTimer) scheduleAmbient();
    scheduleThunder();
    announce(`已切换到${RAIN_SCENES[state.scene].label}。`);
    renderImmediate();
    if (state.reduced) scheduleReducedRegen();
  }

  function switchRain(nextRain, animate = true) {
    if (!Object.prototype.hasOwnProperty.call(RAIN_LEVELS, nextRain) || nextRain === state.rain) return;
    state.rain = nextRain;
    updateRainUi(animate);
    saveSettings();
    state.fogBase = fogBaseFor(state.scene, state.rain);
    ensureFogGrid(false);
    buildOutsideStreaks();
    buildStaticDrops();
    const max = effectiveMaxDrops();
    while (state.drops.length > max) releaseDropAt(state.drops.length - 1);
    if (state.reduced) resetDropsArray();
    if (audioCtx) applyAudioMix(0.55);
    if (audioCtx && state.sound && state.visible && !ambientTimer) scheduleAmbient();
    scheduleThunder();
    announce(`雨量已调为${RAIN_LEVELS[state.rain].label}。`);
    renderImmediate();
    if (state.reduced) scheduleReducedRegen();
  }

  function toggleSound() {
    state.sound = !state.sound;
    saveSettings();
    updateSoundUi();
    if (state.sound) {
      ensureAudio();
      if (audioCtx) {
        applyAudioMix(0.95);
        if (!ambientTimer) scheduleAmbient();
      }
      if (!thunderTimer) scheduleThunder();
      announce('雨声音效已开启。');
    } else {
      clearAmbientTimer();
      clearThunderTimer();
      if (audioCtx) applyAudioMix(0.4);
      announce('雨声音效已关闭。');
    }
  }

  function toggleFocus() {
    state.focusMode = !state.focusMode;
    if (!state.focusMode) {
      clearHudHideTimer();
      state.controlsHidden = false;
      updateFocusUi();
      announce('已退出专注模式，控制条保持显示。');
    } else {
      state.controlsHidden = false;
      updateFocusUi();
      scheduleHudHide();
      announce('已进入专注模式，几秒无操作后会收起控制条。');
    }
    resetFocusInteraction();
  }

  /* ------------------------------ wiring -------------------------------- */

  try {
    indicators.push(initModeIndicator({
      container: sceneGroup,
      indicator: sceneIndicatorEl,
      buttons: sceneButtons,
      signal,
      activeAttribute: 'aria-pressed'
    }));
    indicators.push(initModeIndicator({
      container: rainGroup,
      indicator: rainIndicatorEl,
      buttons: rainButtons,
      signal,
      activeAttribute: 'aria-pressed'
    }));
  } catch (error) { /* indicators are progressive enhancement */ }

  sceneButtons.forEach((button) => {
    button.addEventListener('click', () => {
      resetFocusInteraction();
      if (state.sound) ensureAudio();
      switchScene(button.dataset.rwScene, true);
      indicators[0]?.move(true);
    }, { signal });
  });

  rainButtons.forEach((button) => {
    button.addEventListener('click', () => {
      resetFocusInteraction();
      if (state.sound) ensureAudio();
      switchRain(button.dataset.rwRain, true);
      indicators[1]?.move(true);
    }, { signal });
  });

  soundButton?.addEventListener('click', () => {
    resetFocusInteraction();
    toggleSound();
  }, { signal });

  focusButton?.addEventListener('click', () => {
    resetFocusInteraction();
    toggleFocus();
  }, { signal });

  canvas.addEventListener('pointerdown', onPointerDown, { signal });
  canvas.addEventListener('pointermove', onPointerMove, { signal });
  canvas.addEventListener('pointerup', onPointerUp, { signal });
  canvas.addEventListener('pointercancel', onPointerCancel, { signal });
  canvas.addEventListener('lostpointercapture', (event) => {
    if (state.gesture && state.gesture.id === event.pointerId) onPointerCancel(event);
  }, { signal });

  canvas.addEventListener('keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter' && event.code !== 'Space') return;
    if (event.repeat) return;
    event.preventDefault();
    if (state.controlsHidden) {
      restoreControls();
      resetFocusInteraction();
      return;
    }
    resetFocusInteraction();
    if (state.sound) ensureAudio();
    const rect = canvas.getBoundingClientRect();
    knock(rect.width / 2, rect.height * 0.5);
  }, { signal });

  // 音效开关自身不触发「首次交互建音频」：关闭状态下点它只改偏好，不创建 AudioContext；
  // 由关闭切到开启时，在 click 内（仍是可信手势）再由 toggleSound -> ensureAudio 创建。
  const isSoundControl = (target) => target instanceof Element && Boolean(target.closest('[data-rw-sound]'));

  root.addEventListener('pointerdown', (event) => {
    if (state.sound && !isSoundControl(event.target)) ensureAudio();
    if (!state.controlsHidden) resetFocusInteraction();
  }, { capture: true, signal });

  root.addEventListener('keydown', (event) => {
    if (state.sound && !isSoundControl(event.target)) ensureAudio();
    if (state.controlsHidden) {
      restoreControls();
      resetFocusInteraction();
      if (event.key === ' ' || event.key === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        event.stopPropagation();
      }
    } else {
      resetFocusInteraction();
    }
  }, { capture: true, signal });

  document.addEventListener('visibilitychange', handleVisibility, { signal });

  const handleMotionChange = () => {
    state.reduced = motionQuery.matches;
    clearReducedTimer();
    state.lastFrame = 0;
    state.strokes.length = 0;
    state.ripples.length = 0;
    state.lightning = null;
    state.carSweep = null;
    state.breathGlow = 0;
    if (state.reduced) {
      stopLoop();
      resetDropsArray();
      renderImmediate();
    } else {
      if (!state.drops.length) seedDrops();
      renderImmediate();
      ensureLoop();
    }
  };
  if (typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', handleMotionChange, { signal });
  } else if (typeof motionQuery.addListener === 'function') {
    motionQuery.addListener(handleMotionChange);
    signal.addEventListener('abort', () => motionQuery.removeListener(handleMotionChange), { once: true });
  }

  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(() => {
      if (state.disposed || resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        if (!state.disposed) resize();
      });
    });
    resizeObserver.observe(stage);
  } else {
    window.addEventListener('resize', () => resize(), { passive: true, signal });
  }

  if ('IntersectionObserver' in window) {
    intersectionObserver = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      state.inView = entry.isIntersecting;
      if (state.inView) {
        if (state.reduced) {
          drawScene();
          if (fogNeedsRedraw()) scheduleReducedRegen();
        } else {
          ensureLoop();
        }
        if (state.sound && audioCtx && state.visible) resumeAudioFromVisibility();
      } else {
        stopLoop();
        clearReducedTimer();
      }
    }, { threshold: 0.01 });
    intersectionObserver.observe(stage);
  }

  function fogNeedsRedraw() {
    return fogNeedsRegen();
  }

  // Initial paint.
  updateSoundUi();
  updateFocusUi();
  updateSceneUi(false);
  updateRainUi(false);
  resize();
  if (state.reduced) renderImmediate();
  else ensureLoop();
  startClock();
  hintTimer = setTimer(() => {
    hintEl?.classList.add('is-faded');
  }, HINT_MS);

  // Test & diagnostics hook (removed on cleanup).
  root.__rainWindow = {
    snapshot() {
      let sum = 0;
      let min = 1;
      let max = 0;
      if (state.fogGrid) {
        for (let i = 0; i < state.fogGrid.length; i += 1) {
          const value = state.fogGrid[i];
          sum += value;
          if (value < min) min = value;
          if (value > max) max = value;
        }
      }
      return {
        scene: state.scene,
        rain: state.rain,
        sound: state.sound,
        focusMode: state.focusMode,
        controlsHidden: state.controlsHidden,
        gestureMode: state.gestureMode,
        listeningMs: Math.round(state.listeningMs),
        clockText: clockEl?.textContent || '',
        fogBase: Number(state.fogBase.toFixed(4)),
        fogAvg: state.fogGrid ? Number((sum / state.fogGrid.length).toFixed(4)) : 0,
        fogMin: Number(min.toFixed(4)),
        fogMax: Number(max.toFixed(4)),
        fogCols: state.fogCols,
        fogRows: state.fogRows,
        dropCount: state.drops.length,
        staticDropCount: state.staticDrops.length,
        maxDrops: effectiveMaxDrops(),
        mergedCount: state.mergedCount,
        wipeCount: state.wipeCount,
        knockCount: state.knockCount,
        breathCount: state.breathCount,
        strokeCount: state.strokes.length,
        rippleCount: state.ripples.length,
        rafActive: Boolean(state.rafId),
        reduced: state.reduced,
        lightningCount: state.lightningCount,
        carSweepCount: state.carSweepCount,
        audioCreated: Boolean(audioCtx),
        audioState: audioCtx ? audioCtx.state : 'none',
        audioMaster: audioGraph ? Number(audioGraph.master.gain.value.toFixed(3)) : 0,
        audioVoices: transientAudio.size,
        audioMidVoices: midVoices,
        audioGlassVoices: glassVoices,
        audioScheduler: Boolean(ambientTimer),
        audioThunderTimer: Boolean(thunderTimer),
        audioStats: { ...audioStats },
        stored: readJSON(STORAGE_KEY, null),
        quality: Number(state.quality.toFixed(2)),
        canvasW: canvas.width,
        canvasH: canvas.height,
        cssW: state.width,
        cssH: state.height,
        hintFaded: Boolean(hintEl?.classList.contains('is-faded')),
        hudInert: hud?.hasAttribute('inert') || false,
        activeSceneBtn: sceneButtons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.rwScene || '',
        activeRainBtn: rainButtons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.rwRain || ''
      };
    },
    fogAt(rx, ry) {
      if (!state.fogGrid) return 0;
      const col = clamp(Math.floor(rx * state.fogCols), 0, state.fogCols - 1);
      const row = clamp(Math.floor(ry * state.fogRows), 0, state.fogRows - 1);
      return state.fogGrid[row * state.fogCols + col];
    },
    debugAddDrop(rx, ry, r = 6, sliding = false) {
      const drop = spawnDrop(false);
      if (!drop) return false;
      drop.x = clamp(rx * state.width, 4, state.width - 4);
      drop.y = clamp(ry * state.height, 4, state.height - 4);
      drop.r = r;
      drop.sliding = sliding;
      drop.trail = sliding ? 20 : 0;
      drop.vy = sliding ? 30 : 0;
      drop.stick = 0;
      return true;
    },
    debugMerge() {
      const merges = resolveMerges();
      if (state.reduced) drawScene();
      return merges;
    },
    debugRegen(seconds = 1) {
      applyFogRegen(seconds);
      if (state.reduced) drawScene();
      return state.fogGrid ? true : false;
    }
  };

  root.dataset.rwReady = 'true';
  announce('雨窗已打开，按住擦一擦玻璃上的雾。');

  function cleanup() {
    if (state.disposed) return;
    state.disposed = true;
    controller.abort();
    stopLoop();
    if (resizeRaf) {
      window.cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
    clearHudHideTimer();
    clearReducedTimer();
    clearGestureTimer();
    if (clockInterval) {
      window.clearInterval(clockInterval);
      clockInterval = 0;
    }
    if (hintTimer) window.clearTimeout(hintTimer);
    hintTimer = 0;
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (intersectionObserver) {
      intersectionObserver.disconnect();
      intersectionObserver = null;
    }
    const audioCleanup = closeAudio();
    indicators.forEach((indicator) => indicator?.destroy?.());
    state.gesture = null;
    state.gestureMode = 'idle';
    state.drops.length = 0;
    state.staticDrops.length = 0;
    dropPool.length = 0;
    state.fogGrid = null;
    state.bgCanvas = null;
    state.fogCanvas = null;
    state.fogCtx = null;
    state.fogImage = null;
    state.outsideStreaks.length = 0;
    state.strokes.length = 0;
    state.ripples.length = 0;
    try { delete root.__rainWindow; } catch (error) { /* ignore */ }
    root.__rwCleanupReport = {
      aborted: true,
      rafActive: Boolean(state.rafId),
      timersLeft: timers.size,
      audioCloseCalled: audioCleanup.closeCalled,
      audioState: audioCleanup.state,
      observersDisconnected: resizeObserver === null && intersectionObserver === null,
      hookRemoved: !root.__rainWindow
    };
    if (audioCleanup.closeCalled) {
      // The report is updated once AudioContext.close() settles.
      Promise.resolve().then(() => {
        if (root.__rwCleanupReport) root.__rwCleanupReport.audioState = audioCleanup.state;
      });
    }
  }

  return cleanup;
}
