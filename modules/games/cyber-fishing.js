/* ==========================================================================
   Module: cyber-fishing — 霓虹钓手 / NEON_ANGLER.EXE
   --------------------------------------------------------------------------
   第 9 款游戏：赛博像素钓鱼。
   三阶段：长按蓄力抛竿 → 等口与咬钩窗口 → 滑块拔河收线（GREAT / GOOD / OK / 失误）。
   界面：顶部轻量状态（金币 / 等级 / 钓点 / 潮汐 / 音效震动）+ 绝对视觉中心的
   像素舞台 + 底部固定三键（抛竿 / 钓鱼竿 / 图鉴）+ 鱼竿与图鉴浮层抽屉。
   3 钓点 / 24 条鱼 + 12 件电子垃圾 / 4 档鱼竿（手持外形联动）/ 36 格图鉴 /
   潮汐 / 六种滑块模式 / 全套 Web Audio 合成音效。零外部图片、音频、依赖包。
   ========================================================================== */

import { prefersReducedMotion } from '../../shared/dom.js';
import { readJSON, writeJSON } from '../../shared/storage.js';
import {
  SPOTS, SPOT_BY_ID, RODS, ROD_BY_ID, RARITY_META, FISH, JUNK,
  CODEX_TOTAL, FISH_BY_ID, JUNK_BY_ID,
  tideAt, chargeAt, castBand, BAND_META,
  rollCatch, rollSize, waitDuration, biteWindow,
  sliderProfile, createSlider, stepSlider, judgeSlider,
  SLIDER_PATTERN_META, SLIDER_GAIN, SLIDER_LIMIT,
  applyCatch, buyRod, normalizeState, defaultState, codexProgress,
  isSpotUnlocked, unlockedSpots, xpForLevel, MAX_LEVEL,
  formatKg, formatLen
} from './cyber-fishing-core.js';
import { createRenderer, VIEW_W, VIEW_H } from './cyber-fishing-render.js';
import { createFishingAudio } from './cyber-fishing-audio.js';

export const id = 'cyber-fishing';
export const title = '霓虹钓手';
export const status = 'available';
export const RECORDS_KEY = 'mod-cyber-fishing-records-v1';

const CAST_FLIGHT_MS = 420;
const RESULT_COOLDOWN_DEFAULT = 600;
const RESULT_ENTER_MS = 240;
const NIBBLE_WINDOW = [0.28, 0.62];
const RARITY_RANK = { common: 0, rare: 1, epic: 2, legend: 3, exotic: 4, junk: -1 };
const JUDGE_LABEL = { great: 'GREAT!', good: 'GOOD', ok: 'OK', miss: 'MISS' };

function html(strings, ...values) {
  return strings.reduce((out, chunk, index) => out + chunk + (index < values.length ? values[index] : ''), '');
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stars(rarity) {
  const meta = RARITY_META[rarity];
  if (!meta) return '';
  if (rarity === 'junk') return '';
  return Array.from({ length: meta.stars }, () => '<span class="mod-cf-star">★</span>').join('');
}

/** 新像素金币图标：顶部 HUD / 鱼竿价格 / 渔获奖励 / 收工结算共用同一枚，不再用旧 ◎ 字符 */
const PIXEL_COIN = '<svg class="mod-cf-ico mod-cf-coin-ico" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M3 0h6v1H3zM1 1h2v1H1zM9 1h2v1H9zM0 3h1v6H0zM11 3h1v6h-1zM1 10h2v1H1zM9 10h2v1H9zM3 11h6v1H3z"/><path fill="#ffd479" d="M4 4h4v4H4z"/><path fill="#fff4c2" d="M4 4h1v1H4z"/><path fill="#b9791f" d="M7 7h1v1H7z"/></svg>';

/** XP 等宽终端徽章：与 HUD 等级槽 / 结算奖励统一，不使用 emoji 或旧符号 */
const XP_BADGE = '<span class="mod-cf-xpbadge" aria-hidden="true">XP</span>';

export function mount(root, options = {}) {
  const reduced = prefersReducedMotion();
  const state = normalizeState(readJSON(RECORDS_KEY, defaultState()));

  let phase = 'ready';
  let phaseTime = 0;
  let charge = 0;
  let tideElapsed = 0;
  let tide = tideAt(0);
  let band = 'mid';
  let waitMs = 0;
  let nibbleAt = [];
  let biteTimer = 0;
  let tug = null;
  let tugProfile = null;
  let catchInfo = null;
  let resultKind = '';
  let lowFpsRun = 0;
  let lastFrame = 0;
  let rafId = 0;
  let running = true;
  let destroyed = false;
  let paused = false;
  let pauseReasons = new Set();
  let popTimer = 0;
  let hintTimer = 0;
  const timers = new Set();
  const RESULT_COOLDOWN_MS = Math.min(800, Math.max(500, Number(options.resultCooldownMs) || RESULT_COOLDOWN_DEFAULT));
  let resultLocked = false;
  let resultCooldown = 0;
  let resultAnim = 0;
  let resultGuards = [];
  let sessionElapsed = 0;
  let sessionCatches = 0;
  let sessionScore = 0;
  let sessionXp = 0;
  let sessionNew = 0;

  const dom = {};
  const shellId = `mod-cf-${Math.random().toString(36).slice(2, 8)}`;

  root.innerHTML = html`
    <div class="mod-cf">
      <div class="mod-cf-top" aria-label="终端状态 HUD">
        <div class="mod-cf-hudrow is-meta">
          <span class="mod-cf-chip mod-cf-slot mod-cf-coins" title="金币">
            ${PIXEL_COIN}
            <b data-coins>0</b>
          </span>
          <span class="mod-cf-chip mod-cf-slot mod-cf-level">
            <span class="mod-cf-lv">LV.<b data-level>1</b></span>
            <span class="mod-cf-xpbar" aria-hidden="true"><i data-xpfill style="width:0%"></i></span>
            <em data-xptext>0/40</em>
          </span>
          <span class="mod-cf-chip mod-cf-slot mod-cf-tide" data-tide>
            <svg class="mod-cf-ico" viewBox="0 0 14 10" width="14" height="10" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M0 2h3v2H0zM3 1h4v2H3zM7 2h4v2H7zM11 1h3v2h-3zM1 6h4v2H1zM5 5h5v2H5zM10 6h4v2h-4z"/></svg>
            <span data-tidetext>平潮 45s</span>
          </span>
        </div>
        <div class="mod-cf-hudrow is-ctl">
          <button type="button" class="mod-cf-spotbtn" data-spot-cycle aria-haspopup="dialog" aria-label="选择钓点">
            <svg class="mod-cf-ico" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M5 0h2v2H5zM3 2h6v2H3zM2 4h8v4H2zM4 8h4v2H4zM5 10h2v2H5z"/></svg>
            <span class="mod-cf-spotinfo"><b data-spotname>霓虹港湾</b><i data-spotdepth>浅水</i></span>
            <span class="mod-cf-spotpick">换池<svg class="mod-cf-chev" viewBox="0 0 8 8" width="8" height="8" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M2 1h1v1H2zM3 2h1v1H3zM4 3h1v1H4zM5 4h1v1H5zM4 5h1v1H4zM3 6h1v1H3zM2 7h1v1H2z"/></svg></span>
          </button>
          <button type="button" class="mod-cf-icon" data-sound aria-pressed="true" aria-label="音效开关" title="音效开关">
            <svg class="mod-cf-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M2 6h3v4H2zM5 4h2v8H5zM7 2h2v12H7z"/><path class="mod-cf-ico-wave" fill="currentColor" d="M11 5h1v6h-1zM13 3h1v10h-1z"/><path class="mod-cf-ico-slash" fill="currentColor" d="M2 13h1v1H2zM4 11h1v1H4zM6 9h1v1H6zM8 7h1v1H8zM10 5h1v1h-1zM12 3h1v1h-1z"/></svg>
            <span class="mod-cf-icon-tag" aria-hidden="true">SFX</span>
          </button>
          <button type="button" class="mod-cf-icon" data-shake aria-pressed="true" aria-label="震动开关" title="震动开关">
            <svg class="mod-cf-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M5 1h6v1H5zM4 2h1v12H4zM11 2h1v12h-1zM5 14h6v1H5zM6 4h4v8H6z"/><path class="mod-cf-ico-wave" fill="currentColor" d="M1 6h1v4H1zM2 4h1v8H2zM13 6h1v4h-1zM14 4h1v8h-1z"/><path class="mod-cf-ico-slash" fill="currentColor" d="M2 13h1v1H2zM4 11h1v1H4zM6 9h1v1H6zM8 7h1v1H8zM10 5h1v1h-1zM12 3h1v1h-1z"/></svg>
            <span class="mod-cf-icon-tag" aria-hidden="true">VIB</span>
          </button>
        </div>
      </div>

      <div class="mod-cf-stage" data-stage tabindex="0" role="application"
           aria-label="钓场：长按蓄力抛竿；咬钩后点按提竿；收线时在滑块进入判定区时点按">
        <canvas class="mod-cf-canvas"></canvas>
        <div class="mod-cf-hud">
          <span class="mod-cf-hud-mark" aria-hidden="true"></span>
          <span class="mod-cf-hint" data-hint>就绪</span>
        </div>
        <div class="mod-cf-charge" data-charge hidden>
          <i data-chargefill style="width:0%"></i>
          <span class="mod-cf-charge-band" data-chargeband></span>
        </div>
        <div class="mod-cf-bubble" data-bubble hidden>!</div>
        <div class="mod-cf-tug" data-tug hidden>
          <div class="mod-cf-pop" data-pop hidden></div>
          <div class="mod-cf-track" data-track role="presentation">
            <span class="mod-cf-slider-trail" aria-hidden="true"></span>
            <span class="mod-cf-zone is-ok"></span>
            <span class="mod-cf-zone is-good"></span>
            <span class="mod-cf-zone is-great"></span>
            <span class="mod-cf-slider" data-slider></span>
          </div>
          <div class="mod-cf-pull" data-pull>
            <span class="mod-cf-pull-side is-blue"><i data-bluefill style="width:0%"></i></span>
            <b class="mod-cf-vs">VS</b>
            <span class="mod-cf-pull-side is-red"><i data-redfill style="width:5%"></i></span>
          </div>
        </div>
        <div class="mod-cf-result" data-result hidden></div>
        <div class="mod-cf-paused" data-paused hidden>已暂停 · 回到页面或关闭浮层后继续</div>
      </div>

      <div class="mod-cf-bottom" role="group" aria-label="钓鱼操作">
        <button type="button" class="mod-cf-btn is-cast" data-action="cast">
          <span class="mod-cf-btn-head">
            <span class="mod-cf-btn-ico" aria-hidden="true"><svg viewBox="0 0 14 14" width="14" height="14" shape-rendering="crispEdges"><path fill="currentColor" d="M1 11h7v1H1zM8 10h2v2H8zM10 8h2v2h-2zM12 4h1v5h-1zM12 2h1v2h-1zM9 1h3v1H9z"/></svg></span>
            <b data-castlabel>抛竿</b>
            <i class="mod-cf-btn-no" aria-hidden="true">01</i>
          </span>
          <em data-castsub>按住蓄力 · 松手抛竿</em>
        </button>
        <button type="button" class="mod-cf-btn" data-action="rods">
          <span class="mod-cf-btn-head">
            <span class="mod-cf-btn-ico" aria-hidden="true"><svg viewBox="0 0 14 14" width="14" height="14" shape-rendering="crispEdges"><path fill="currentColor" d="M2 11h2v1H2zM3 9h2v2H3zM5 7h2v2H5zM7 5h2v2H7zM9 3h2v2H9zM10 1h2v2h-2zM1 12h2v1H1z"/></svg></span>
            <b>钓鱼竿</b>
            <i class="mod-cf-btn-no" aria-hidden="true">02</i>
          </span>
          <em data-rodname>基础像素竿</em>
        </button>
        <button type="button" class="mod-cf-btn" data-action="codex">
          <span class="mod-cf-btn-head">
            <span class="mod-cf-btn-ico" aria-hidden="true"><svg viewBox="0 0 14 14" width="14" height="14" shape-rendering="crispEdges"><path fill="currentColor" d="M2 1h4v12H2zM8 1h4v12H8zM3 3h2v1H3zM3 6h2v1H3zM9 3h2v1H9zM9 6h2v1H9zM9 9h2v1H9z"/></svg></span>
            <b>图鉴</b>
            <i class="mod-cf-btn-no" aria-hidden="true">03</i>
          </span>
          <em data-dexcount>0/${CODEX_TOTAL}</em>
        </button>
      </div>

      <div class="mod-cf-overlay" data-rodsheet aria-hidden="true">
        <div class="mod-cf-mask" data-mask aria-hidden="true"></div>
        <div class="mod-cf-drawer" role="dialog" aria-modal="true" aria-label="切换钓鱼竿" tabindex="-1">
          <div class="mod-cf-drawer-head">
            <b class="mod-cf-drawer-title">钓鱼竿</b>
            <span class="mod-cf-drawer-bal"><svg class="mod-cf-ico" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M3 0h6v1H3zM1 1h2v1H1zM9 1h2v1H9zM0 3h1v6H0zM11 3h1v6h-1zM1 10h2v1H1zM9 10h2v1H9zM3 11h6v1H3z"/><path fill="#ffd479" d="M4 4h4v4H4z"/></svg><b data-sheetcoins>0</b></span>
            <button type="button" class="mod-cf-close" data-close-rods aria-label="关闭钓鱼竿面板"><svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M2 2h2v2H2zM4 4h2v2H4zM6 6h2v2H6zM8 8h2v2H8zM10 10h2v2h-2zM10 2h2v2h-2zM8 4h2v2H8zM4 8h2v2H4zM2 10h2v2H2z"/></svg></button>
          </div>
          <p class="mod-cf-rodmsg" data-rodmsg role="status" hidden></p>
          <div class="mod-cf-rodlist" data-rodlist></div>
        </div>
      </div>

      <div class="mod-cf-overlay mod-cf-overlay-spots" data-spotsheet aria-hidden="true">
        <div class="mod-cf-mask" data-mask aria-hidden="true"></div>
        <div class="mod-cf-drawer mod-cf-drawer-spots" role="dialog" aria-modal="true" aria-label="选择钓点" tabindex="-1">
          <div class="mod-cf-drawer-head">
            <b class="mod-cf-drawer-title">选择钓点</b>
            <span class="mod-cf-drawer-bal">LV.<b data-spotsheetlevel>1</b></span>
            <button type="button" class="mod-cf-close" data-close-spots aria-label="关闭钓点选择"><svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M2 2h2v2H2zM4 4h2v2H4zM6 6h2v2H6zM8 8h2v2H8zM10 10h2v2h-2zM10 2h2v2h-2zM8 4h2v2H8zM4 8h2v2H4zM2 10h2v2H2z"/></svg></button>
          </div>
          <p class="mod-cf-spotmsg" data-spotmsg hidden></p>
          <div class="mod-cf-spotlist" data-spotlist></div>
        </div>
      </div>

      <div class="mod-cf-overlay mod-cf-overlay-dex" data-sheet aria-hidden="true">
        <div class="mod-cf-mask" data-mask aria-hidden="true"></div>
        <div class="mod-cf-drawer mod-cf-drawer-dex" role="dialog" aria-modal="true" aria-label="图鉴" tabindex="-1">
          <div class="mod-cf-drawer-head">
            <b class="mod-cf-drawer-title">图鉴 <span class="mod-cf-drawer-progress" data-dexprogress>0/${CODEX_TOTAL}</span></b>
            <button type="button" class="mod-cf-close" data-close-sheet aria-label="关闭图鉴"><svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M2 2h2v2H2zM4 4h2v2H4zM6 6h2v2H6zM8 8h2v2H8zM10 10h2v2h-2zM10 2h2v2h-2zM8 4h2v2H8zM4 8h2v2H4zM2 10h2v2H2z"/></svg></button>
          </div>
          <div class="mod-cf-tabs" role="tablist" aria-label="图鉴分类">
            <button type="button" class="mod-cf-tab" data-tab="fish" role="tab" aria-selected="true"><span>鱼</span><em data-tabcount="fish">0/${FISH.length}</em></button>
            <button type="button" class="mod-cf-tab" data-tab="junk" role="tab" aria-selected="false"><span>电子垃圾</span><em data-tabcount="junk">0/${JUNK.length}</em></button>
          </div>
          <div class="mod-cf-dex" data-dex></div>
        </div>
      </div>
    </div>
  `;

  dom.shell = root.querySelector('.mod-cf');
  dom.stage = root.querySelector('[data-stage]');
  dom.canvas = root.querySelector('canvas');
  const renderer = createRenderer(dom.canvas, { reduced });
  const audio = createFishingAudio({ enabled: state.soundOn });
  dom.coins = root.querySelector('[data-coins]');
  dom.level = root.querySelector('[data-level]');
  dom.xpfill = root.querySelector('[data-xpfill]');
  dom.xptext = root.querySelector('[data-xptext]');
  dom.spotName = root.querySelector('[data-spotname]');
  dom.spotDepth = root.querySelector('[data-spotdepth]');
  dom.spotBtn = root.querySelector('[data-spot-cycle]');
  dom.tide = root.querySelector('[data-tide]');
  dom.tideText = root.querySelector('[data-tidetext]');
  dom.hud = root.querySelector('.mod-cf-hud');
  dom.hint = root.querySelector('[data-hint]');
  dom.charge = root.querySelector('[data-charge]');
  dom.chargefill = root.querySelector('[data-chargefill]');
  dom.chargeband = root.querySelector('[data-chargeband]');
  dom.bubble = root.querySelector('[data-bubble]');
  dom.tug = root.querySelector('[data-tug]');
  dom.track = root.querySelector('[data-track]');
  dom.pop = root.querySelector('[data-pop]');
  dom.bluefill = root.querySelector('[data-bluefill]');
  dom.redfill = root.querySelector('[data-redfill]');
  dom.result = root.querySelector('[data-result]');
  dom.sound = root.querySelector('[data-sound]');
  dom.shake = root.querySelector('[data-shake]');
  dom.castBtn = root.querySelector('[data-action="cast"]');
  dom.rodBtn = root.querySelector('[data-action="rods"]');
  dom.codexBtn = root.querySelector('[data-action="codex"]');
  dom.castLabel = root.querySelector('[data-castlabel]');
  dom.castSub = root.querySelector('[data-castsub]');
  dom.rodName = root.querySelector('[data-rodname]');
  dom.dexCount = root.querySelector('[data-dexcount]');
  dom.rodSheet = root.querySelector('[data-rodsheet]');
  dom.rodList = root.querySelector('[data-rodlist]');
  dom.rodMsg = root.querySelector('[data-rodmsg]');
  dom.sheetCoins = root.querySelector('[data-sheetcoins]');
  dom.sheet = root.querySelector('[data-sheet]');
  dom.spotSheet = root.querySelector('[data-spotsheet]');
  dom.spotList = root.querySelector('[data-spotlist]');
  dom.spotLevel = root.querySelector('[data-spotsheetlevel]');
  dom.spotMsg = root.querySelector('[data-spotmsg]');
  dom.dex = root.querySelector('[data-dex]');
  dom.paused = root.querySelector('[data-paused]');
  dom.dexProgress = root.querySelector('[data-dexprogress]');
  dom.sheetMask = dom.sheet.querySelector('[data-mask]');
  dom.rodMask = dom.rodSheet.querySelector('[data-mask]');
  dom.spotMask = dom.spotSheet.querySelector('[data-mask]');
  dom.dexTab = 'fish';

  // 浮层挂到 body 顶层：脱离页面容器的层级与 transform 上下文，保证遮罩盖住页脚 / 右侧悬浮件
  if (document.body) {
    document.body.appendChild(dom.rodSheet);
    document.body.appendChild(dom.spotSheet);
    document.body.appendChild(dom.sheet);
  }

  /* ---- 模态期间锁底层：overflow 锁 + inert / aria-hidden 锁 ---- */
  const bgLocks = [];
  let lastFocus = null;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;

  function lockBackground() {
    document.documentElement.classList.add('mod-cf-modal-open');
    if (!document.body) return;
    const overlayEls = [dom.sheet, dom.rodSheet, dom.spotSheet];
    [...document.body.children].forEach((el) => {
      // 三个浮层都挂在 body 顶层：必须全部排除，否则钓点弹框会把自己锁成 inert / pointer-events:none，整页无法点击
      if (overlayEls.includes(el)) return;
      if (['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE', 'NOSCRIPT'].includes(el.tagName)) return;
      if (bgLocks.some((item) => item.el === el)) return;
      bgLocks.push({ el, inert: Boolean(el.inert), aria: el.getAttribute('aria-hidden'), pe: el.style.pointerEvents });
      try { el.inert = true; } catch (error) { /* 老浏览器忽略 */ }
      el.setAttribute('aria-hidden', 'true');
      el.style.pointerEvents = 'none';
    });
  }

  function unlockBackground() {
    document.documentElement.classList.remove('mod-cf-modal-open');
    bgLocks.forEach(({ el, inert, aria, pe }) => {
      try { el.inert = inert; } catch (error) { /* ignore */ }
      if (aria === null) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', aria);
      el.style.pointerEvents = pe;
    });
    bgLocks.length = 0;
  }

  const hooks = {};
  dom.shell.__cyberFishing = hooks;
  root.__cyberFishing = hooks;

  /* ---------------------------------------------------------------- 存档 */
  let saveTimer = 0;
  function save(immediate = false) {
    if (saveTimer) window.clearTimeout(saveTimer);
    const write = () => writeJSON(RECORDS_KEY, state);
    if (immediate) write();
    else saveTimer = window.setTimeout(write, 240);
  }

  function later(fn, ms) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (!destroyed) fn();
    }, ms);
    timers.add(timer);
    return timer;
  }

  /* ------------------------------------------------------------------ UI */
  function refreshWallet() {
    dom.coins.textContent = String(state.coins);
    dom.level.textContent = String(state.level);
    const need = xpForLevel(state.level);
    const ratio = state.level >= MAX_LEVEL ? 1 : Math.min(1, state.xp / need);
    dom.xpfill.style.width = `${Math.round(ratio * 100)}%`;
    dom.xptext.textContent = state.level >= MAX_LEVEL ? 'MAX' : `${state.xp}/${need}`;

    const spot = SPOT_BY_ID[state.spot] || SPOTS[0];
    const unlocked = isSpotUnlocked(spot.id, state.level);
    dom.spotName.textContent = spot.name;
    dom.spotDepth.textContent = unlocked ? spot.depth : `Lv.${spot.unlockLevel} 解锁`;
    dom.spotBtn = dom.spotBtn || root.querySelector('[data-spot-cycle]');
    dom.spotBtn.setAttribute('aria-label', `选择钓点：当前 ${spot.name} ${unlocked ? spot.depth : ''}`.trim());
    dom.spotBtn.title = `${spot.name} · ${spot.blurb}`;

    const rod = ROD_BY_ID[state.rod] || ROD_BY_ID.pixel;
    dom.rodName.textContent = rod.name;
    dom.sound.setAttribute('aria-pressed', String(state.soundOn));
    dom.shake.setAttribute('aria-pressed', String(state.shakeOn));
    dom.dexCount.textContent = `${codexProgress(state).found}/${CODEX_TOTAL}`;
    dom.sheetCoins.textContent = String(state.coins);
    refreshRodList();
  }

  function rodOwned(rodId) {
    return RODS.findIndex((item) => item.id === rodId) <= RODS.findIndex((item) => item.id === state.rod);
  }

  function refreshRodList() {
    const currentIndex = RODS.findIndex((rod) => rod.id === state.rod);
    dom.rodList.innerHTML = RODS.map((rod) => {
      const index = RODS.findIndex((item) => item.id === rod.id);
      const owned = index <= currentIndex;
      const active = rod.id === state.rod;
      const affordable = state.coins >= rod.price;
      const status = active ? '使用中' : owned ? '已拥有 · 点击切换' : `<span class="mod-cf-price">${PIXEL_COIN}<b>${rod.price}</b></span>`;
      const pattern = rod.id === 'pixel' ? '朴素木竿' : rod.id === 'neon' ? '青粉霓虹发光' : rod.id === 'quantum' ? '紫蓝几何科技竿' : '暗金深海触装';
      return html`
        <button type="button" class="mod-cf-roditem ${active ? 'is-active' : ''} ${owned ? 'is-owned' : ''} ${!owned && !affordable ? 'is-poor' : ''}"
                data-rod="${rod.id}" aria-pressed="${active}">
          <span class="mod-cf-rodswatch is-${rod.id}" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="mod-cf-rodinfo">
            <b>${esc(rod.name)}</b>
            <em>${esc(rod.blurb)}</em>
            <small>${pattern} · 判定容错 +${Math.round((rod.safetyBonus || 0) * 100)}% · 蓝条 +${Math.round((rod.progressBonus || 0) * 100)}%</small>
          </span>
          <span class="mod-cf-rodstate">${status}</span>
        </button>
      `;
    }).join('');
  }
  function refreshSpotList() {
    if (dom.spotLevel) dom.spotLevel.textContent = String(state.level);
    if (dom.spotMsg) {
      dom.spotMsg.hidden = true;
      dom.spotMsg.textContent = '';
    }
    const depthRank = { harbor: 1, reef: 2, abyss: 3 };
    dom.spotList.innerHTML = SPOTS.map((spot) => {
      const unlocked = isSpotUnlocked(spot.id, state.level);
      const active = spot.id === state.spot;
      const stateText = active ? '使用中' : unlocked ? '可用' : `LV.${spot.unlockLevel} 解锁`;
      return html`
        <button type="button" class="mod-cf-spotitem ${active ? 'is-active' : ''} ${unlocked ? 'is-unlocked' : 'is-locked'}"
          data-spot="${spot.id}" aria-pressed="${active}" aria-disabled="${unlocked ? 'false' : 'true'}"
          style="--cf-spot-accent:${spot.accent}">
          <span class="mod-cf-depthbars is-d${depthRank[spot.id] || 1}" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="mod-cf-spotitem-main">
            <span class="mod-cf-spotitem-name">${esc(spot.name)}<em>${esc(spot.depth)}</em></span>
            <span class="mod-cf-spotitem-blurb">${esc(spot.blurb)}</span>
            <span class="mod-cf-spotitem-code">${esc(spot.code)}</span>
          </span>
          <span class="mod-cf-spotstate">${stateText}</span>
        </button>`;
    }).join('');
  }


  function setHint(text, options = {}) {
    if (dom.hint.textContent !== text) dom.hint.textContent = text;
    if (dom.hud) dom.hud.classList.remove('is-away');
    if (hintTimer) {
      window.clearTimeout(hintTimer);
      hintTimer = 0;
    }
    const stay = options.stay === true;
    const delay = options.ms || 2600;
    if (!stay && delay > 0) {
      hintTimer = window.setTimeout(() => {
        hintTimer = 0;
        if (!destroyed && dom.hud) dom.hud.classList.add('is-away');
      }, delay);
    }
  }

  function setCastButton(label, sub) {
    if (dom.castLabel.textContent !== label) dom.castLabel.textContent = label;
    if (dom.castSub.textContent !== sub) dom.castSub.textContent = sub;
    if (dom.castBtn) dom.castBtn.classList.toggle('is-reeling', label === '收线');
  }

  /* ---- 结算弹窗：冷却期防误触 + 挂载时重新绑监听 + 左文右图 ---- */
  function clearResultGuards() {
    resultGuards.forEach((off) => off());
    resultGuards = [];
  }

  /** 弹窗一挂载就在卡片上重新绑监听：吞掉收线 QTE 末尾的 pointerup/click 穿透，冷却期外才认明确按钮 */
  function bindResultGuards(card) {
    clearResultGuards();
    if (!card) return;
    const swallow = (event) => { event.stopPropagation(); };
    ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'touchstart', 'touchend'].forEach((type) => {
      card.addEventListener(type, swallow, { passive: false });
      resultGuards.push(() => card.removeEventListener(type, swallow));
    });
    const onClick = (event) => {
      event.stopPropagation();
      event.preventDefault();
      onResultCardClick(event, card);
    };
    card.addEventListener('click', onClick);
    resultGuards.push(() => card.removeEventListener('click', onClick));
  }

  function setBottomLocked(locked) {
    [dom.castBtn, dom.rodBtn, dom.codexBtn].forEach((button) => {
      if (button) button.disabled = locked;
    });
  }

  function lockResult() {
    resultLocked = true;
    resultCooldown = RESULT_COOLDOWN_MS;
    resultAnim = RESULT_ENTER_MS;
    dom.result.classList.add('is-locked');
    dom.result.classList.remove('is-ready');
    dom.result.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    dom.shell.classList.add('is-result');
    setBottomLocked(true);
  }

  function unlockResult() {
    if (!resultLocked) return;
    resultLocked = false;
    resultCooldown = 0;
    resultAnim = 0;
    dom.result.classList.remove('is-locked');
    dom.result.classList.add('is-ready');
    dom.result.querySelectorAll('button').forEach((button) => { button.disabled = false; });
  }

  function showResult(kind, infoHtml, { portrait = null } = {}) {
    resultKind = kind;
    clearResultGuards();
    const actions = kind === 'summary'
      ? '<button type="button" class="mod-cf-result-primary" data-again>继续钓鱼</button>'
      : '<button type="button" data-again>再来一竿</button><button type="button" data-close-result>收工</button>';
    const art = portrait ? html`
            <div class="mod-cf-result-art is-${portrait.rarity || 'common'}" style="--cf-rarity:${portrait.color || '#5be7ff'}">
              <canvas class="mod-cf-portrait" data-portrait width="128" height="96" role="img" aria-label="${esc(portrait.label || '渔获像素图')}"></canvas>
              <span class="mod-cf-art-bubbles" aria-hidden="true"><i></i><i></i><i></i></span>
            </div>` : '';
    dom.result.innerHTML = html`
      <div class="mod-cf-result-card" role="dialog" aria-modal="true" aria-label="${kind === 'summary' ? '收工结算' : '渔获结算'}">
        <div class="mod-cf-result-body ${portrait ? 'has-art' : 'no-art'}">
          <div class="mod-cf-result-info">${infoHtml}</div>
          ${art}
        </div>
        <div class="mod-cf-result-actions">${actions}</div>
      </div>`;
    dom.result.hidden = false;
    dom.result.className = `mod-cf-result is-${kind}`;
    if (kind === 'summary') {
      dom.result.setAttribute('aria-label', '收工结算');
      document.documentElement.classList.add('mod-cf-result-open');
    }
    const card = dom.result.querySelector('.mod-cf-result-card');
    bindResultGuards(card);
    if (portrait && portrait.entry) {
      const canvas = dom.result.querySelector('[data-portrait]');
      renderer.drawCreaturePortrait(canvas, portrait.entry, portrait.rarity, { reduced });
    }
    lockResult();
  }

  function hideResult() {
    resultKind = '';
    clearResultGuards();
    resultLocked = false;
    resultCooldown = 0;
    resultAnim = 0;
    dom.result.hidden = true;
    dom.result.innerHTML = '';
    dom.result.className = 'mod-cf-result';
    dom.result.removeAttribute('aria-label');
    document.documentElement.classList.remove('mod-cf-result-open');
    dom.shell.classList.remove('is-result');
    setBottomLocked(false);
  }

  function dismissResult() {
    hideResult();
    enterReady();
  }

  function openSummary() {
    const minutes = Math.floor(sessionElapsed / 60000);
    const seconds = Math.floor((sessionElapsed % 60000) / 1000);
    const clock = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    const progress = codexProgress(state);
    const stats = { catches: sessionCatches, score: sessionScore, xp: sessionXp, first: sessionNew };
    const summaryTags = [];
    if (stats.xp > 0) summaryTags.push(`<span class="mod-cf-summary-tag is-xp">${XP_BADGE}<b>+${stats.xp}</b></span>`);
    if (stats.first > 0) summaryTags.push(`<span class="mod-cf-summary-tag is-new"><i aria-hidden="true"></i><b>新收录 +${stats.first}</b></span>`);
    showResult('summary', html`
      <div class="mod-cf-summary-head">
        <span class="mod-cf-result-rarity is-summary-kicker">收工结算</span>
        <span class="mod-cf-summary-code" aria-hidden="true">SESSION_COMPLETE</span>
      </div>
      <b class="mod-cf-result-name mod-cf-summary-title">本次作钓</b>
      <dl class="mod-cf-summary-grid">
        <div class="mod-cf-summary-slot"><dt>用时</dt><dd>${clock}</dd></div>
        <div class="mod-cf-summary-slot is-score"><dt>得分</dt><dd class="is-coin-score">${PIXEL_COIN}<span>+${stats.score}</span></dd></div>
        <div class="mod-cf-summary-slot"><dt>上鱼</dt><dd>${stats.catches} 条</dd></div>
        <div class="mod-cf-summary-slot"><dt>图鉴</dt><dd>${progress.found}/${CODEX_TOTAL}</dd></div>
      </dl>
      ${summaryTags.length ? `<div class="mod-cf-summary-tags" aria-label="本局摘要">${summaryTags.join('')}</div>` : ''}
      <p class="mod-cf-result-size mod-cf-summary-note">金币与进度已保存</p>
    `);
    sessionElapsed = 0;
    sessionCatches = 0;
    sessionScore = 0;
    sessionXp = 0;
    sessionNew = 0;
    setHint('本次作钓的收获都记下了');
    setCastButton('收工结算', '点「继续钓鱼」回来');
  }

  /** 只有冷却结束、动画结束，且点在明确按钮上才生效；点卡片空白 / 遮罩一律忽略 */
  function onResultCardClick(event, card) {
    const button = event.target.closest('button[data-again], button[data-close-result]');
    if (!button || !card.contains(button)) return;
    if (resultLocked || resultCooldown > 0 || resultAnim > 0) {
      if (!reduced) {
        button.classList.remove('is-shake');
        void button.offsetWidth;
        button.classList.add('is-shake');
      }
      return;
    }
    if (button.hasAttribute('data-close-result')) {
      audio.play('ui');
      openSummary();
      return;
    }
    audio.play('ui');
    dismissResult();
  }

  function showPop(text, kind) {
    dom.pop.textContent = text;
    dom.pop.className = `mod-cf-pop is-${kind}`;
    if (tug) dom.pop.style.left = `${Math.min(80, Math.max(20, tug.pos * 100)).toFixed(1)}%`;
    else dom.pop.style.left = '50%';
    dom.pop.hidden = false;
    // 重新触发一次弹出动画
    dom.pop.classList.remove('is-show');
    void dom.pop.offsetWidth;
    dom.pop.classList.add('is-show');
    if (popTimer) window.clearTimeout(popTimer);
    popTimer = window.setTimeout(() => {
      dom.pop.hidden = true;
      popTimer = 0;
    }, 620);
  }

  /* -------------------------------------------------------------- 图鉴 */
  function renderDex(tab = dom.dexTab) {
    dom.dexTab = tab;
    if (dom.dexProgress) dom.dexProgress.textContent = `${codexProgress(state).found}/${CODEX_TOTAL}`;
    dom.sheet.querySelectorAll('[data-tab]').forEach((button) => {
      button.setAttribute('aria-selected', String(button.dataset.tab === tab));
    });
    const foundFish = FISH.filter((entry) => Boolean(state.dex[entry.id])).length;
    const foundJunk = JUNK.filter((entry) => Boolean(state.dex[entry.id])).length;
    dom.sheet.querySelectorAll('[data-tabcount]').forEach((el) => {
      el.textContent = el.dataset.tabcount === 'fish' ? `${foundFish}/${FISH.length}` : `${foundJunk}/${JUNK.length}`;
    });
    const list = tab === 'junk' ? JUNK : FISH;
    dom.dex.innerHTML = list.map((entry) => {
      const record = state.dex[entry.id];
      const rarity = entry.rarity || 'junk';
      const meta = RARITY_META[rarity];
      const known = Boolean(record);
      const pattern = known && tab === 'fish' ? SLIDER_PATTERN_META[entry.sliderPattern] : null;
      const badge = known ? meta.label : '???';
      const blurb = known ? entry.blurb : (tab === 'junk' ? '还没捞到，继续钓。' : '没见过的鱼，先钓上来再说。');
      const patternText = pattern ? `滑块：${pattern.label}` : (known ? '无滑块' : '滑块：???');
      const countText = known ? `×${record.count}` : '×0';
      const bestText = known
        ? `最大 ${formatKg(record.bestKg)}${record.bestLen ? ` / ${formatLen(record.bestLen)}` : ''}`
        : '待发现';
      return html`
        <div class="mod-cf-dexitem ${known ? `is-known is-${rarity}` : 'is-unknown'}" data-rarity="${known ? rarity : 'unknown'}">
          <div class="mod-cf-dexitem-top">
            <span class="mod-cf-dexart">
              <canvas class="mod-cf-dexart-canvas" width="48" height="48" role="img" aria-label="${known ? `${esc(entry.name)}的像素图` : '未解锁的像素剪影'}"></canvas>
            </span>
            <span class="mod-cf-dexitem-head">
              <b class="mod-cf-dexname">${known ? esc(entry.name) : '???'}</b>
              <span class="mod-cf-dexrarity">${esc(badge)}</span>
            </span>
          </div>
          <p class="mod-cf-dexblurb">${esc(blurb)}</p>
          <span class="mod-cf-dexpattern${pattern ? '' : ' is-muted'}">${esc(patternText)}</span>
          <em class="mod-cf-dexmeta"><span class="mod-cf-dexcount">${esc(countText)}</span><span class="mod-cf-dexbest">${esc(bestText)}</span></em>
        </div>
      `;
    }).join('');
    // 像素图在结构落盘后统一绘制：已解锁用彩色像素稿，未解锁用同形状剪影。
    const canvases = dom.dex.querySelectorAll('.mod-cf-dexart-canvas');
    list.forEach((entry, index) => {
      const canvas = canvases[index];
      if (!canvas) return;
      renderer.drawCreatureIcon(canvas, entry, entry.rarity || 'junk', { silhouette: !state.dex[entry.id] });
    });
  }

  function overlayIsOpen(overlay) {
    return overlay.classList.contains('is-open');
  }

  function anyOverlayOpen() {
    return overlayIsOpen(dom.rodSheet) || overlayIsOpen(dom.spotSheet) || overlayIsOpen(dom.sheet);
  }

  function overlayFor(which) {
    if (which === 'rods') return dom.rodSheet;
    if (which === 'spots') return dom.spotSheet;
    return dom.sheet;
  }

  function overlayKey(el) {
    if (el === dom.rodSheet) return 'rods';
    if (el === dom.spotSheet) return 'spots';
    return 'codex';
  }

  /** 关闭浮层：同步收起遮罩 + 面板（同一帧），最后一个浮层关掉才解锁页面与恢复游戏 */
  function closeOverlayEl(overlay) {
    if (!overlayIsOpen(overlay)) return;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    dragging = false;
    if (anyOverlayOpen()) return;
    unlockBackground();
    resumeGame('overlay');
    renderer.step(0.016, renderModel());
    if (lastFocus && document.contains(lastFocus) && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus({ preventScroll: true }); } catch (error) { /* ignore */ }
    }
    lastFocus = null;
  }

  function openOverlay(which, open, opener) {
    const target = overlayFor(which);
    if (!open) {
      closeOverlayEl(target);
      return;
    }
    if (overlayIsOpen(target)) return;
    [dom.rodSheet, dom.spotSheet, dom.sheet].forEach((el) => {
      if (el !== target && overlayIsOpen(el)) closeOverlayEl(el);
    });
    if (dom.hud) dom.hud.classList.remove('is-away');
    if (which === 'rods') {
      setRodNotice('');
      refreshRodList();
      dom.sheetCoins.textContent = String(state.coins);
    } else if (which === 'spots') {
      refreshSpotList();
    } else {
      renderDex(dom.dexTab);
    }
    if (opener && typeof opener.focus === 'function') {
      lastFocus = opener;
    } else if (document.activeElement && document.activeElement !== document.body && !target.contains(document.activeElement)) {
      lastFocus = document.activeElement;
    } else {
      lastFocus = which === 'rods' ? dom.rodBtn : which === 'spots' ? dom.spotBtn : dom.codexBtn;
    }
    // 先锁底层再亮遮罩与面板（同一帧加上，无 display 切换空窗）
    lockBackground();
    pauseGame('overlay');
    audio.play('ui');
    target.setAttribute('aria-hidden', 'false');
    target.classList.add('is-open');
    const scroller = target.querySelector('.mod-cf-dex, .mod-cf-rodlist, .mod-cf-spotlist');
    if (scroller) scroller.scrollTop = 0;
    const drawer = target.querySelector('.mod-cf-drawer');
    if (drawer) {
      try { drawer.focus({ preventScroll: true }); } catch (error) { /* ignore */ }
    }
  }

  /** 浮层内的点击：关闭 / 页签 / 鱼竿项 / 钓点项 / 点遮罩关闭；拖动列表（位移 >8px）不触发点击 */
  function handleOverlayClick(event, overlay) {
    if (event.target.closest('[data-close-sheet], [data-close-rods], [data-close-spots]')) {
      openOverlay(overlayKey(overlay), false);
      return;
    }
    if (event.target.closest('[data-mask]')) {
      openOverlay(overlayKey(overlay), false);
      return;
    }
    if (overlay === dom.rodSheet) {
      if (event.target.closest('[data-rod]')) onRodPick(event);
    } else if (overlay === dom.spotSheet) {
      if (event.target.closest('[data-spot]')) onSpotPick(event);
    } else if (event.target.closest('[data-tab]')) {
      onDexTab(event);
    }
  }

  /* ------------------------------------------------------------ 状态机 */
  function enterReady(message) {
    phase = 'ready';
    phaseTime = 0;
    charge = 0;
    tug = null;
    tugProfile = null;
    catchInfo = null;
    dom.charge.hidden = true;
    dom.bubble.hidden = true;
    dom.tug.hidden = true;
    dom.track.classList.remove('is-surge', 'is-danger');
    dom.tug.classList.remove('is-hit', 'is-miss');
    setHint(message || '就绪 · 按住蓄力', { ms: 2200 });
    setCastButton('抛竿', '按住蓄力 · 松手抛竿');
    audio.stopCharge();
    audio.setDanger(0);
  }

  function startCharging() {
    if (phase !== 'ready') return;
    hideResult();
    phase = 'charging';
    phaseTime = 0;
    charge = 0;
    audio.play('charge');
    dom.charge.hidden = false;
    setHint('按住不放，力度在 0 → 1 → 0 之间往返');
    setCastButton('蓄力中', '松手抛竿');
  }

  function releaseCast() {
    if (phase !== 'charging') return;
    band = castBand(charge);
    audio.stopCharge();
    audio.play('cast', { far: band === 'far' });
    phase = 'casting';
    phaseTime = 0;
    dom.charge.hidden = true;
    dom.bubble.hidden = true;
    setHint(`${BAND_META[band].label} · 鱼线飞出去了`);
    setCastButton('抛竿', '等鱼咬钩…');
  }

  function enterWaiting() {
    phase = 'waiting';
    phaseTime = 0;
    waitMs = waitDuration({ band, tide: tide.id });
    nibbleAt = [];
    const attempts = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < attempts; i += 1) {
      const at = waitMs * (NIBBLE_WINDOW[0] + Math.random() * (NIBBLE_WINDOW[1] - NIBBLE_WINDOW[0]));
      nibbleAt.push(Math.round(at));
    }
    nibbleAt.sort((a, b) => a - b);
    audio.play('splash', { far: band === 'far' });
    renderer.emit('drop', { x: bobberX(), y: WATER_Y, count: band === 'far' ? 14 : 9, spread: 1 });
    renderer.emit('ripple', { x: bobberX(), y: WATER_Y + 2, count: 3 });
    renderer.shake(band === 'far' ? 1.2 : 0.8, 80);
    setHint('盯紧浮漂 · 咬钩冒「！」');
    setCastButton('抛竿', '等鱼咬钩…');
  }

  function enterBite() {
    phase = 'bite';
    phaseTime = 0;
    biteTimer = biteWindow(ROD_BY_ID[state.rod]);
    const rolled = rollCatch({ spotId: state.spot, band, tide: tide.id, rod: ROD_BY_ID[state.rod] });
    catchInfo = { ...rolled, size: rollSize(rolled.entry) };
    audio.play('bite');
    dom.bubble.hidden = false;
    renderer.emit('drop', { x: bobberX(), y: WATER_Y, count: 6, spread: 1.2 });
    renderer.shake(1, 45);
    setHint('咬钩了！点按画面提竿');
    setCastButton('提竿！', '点一下进入拉扯');
  }

  function enterReeling() {
    if (phase !== 'bite') return;
    audio.play('hook');
    phase = 'reeling';
    phaseTime = 0;
    const rod = ROD_BY_ID[state.rod];
    tugProfile = sliderProfile(catchInfo.entry, rod);
    tug = createSlider(tugProfile);
    dom.bubble.hidden = true;
    dom.tug.hidden = false;
    const patternMeta = SLIDER_PATTERN_META[tugProfile.pattern];
    dom.tug.dataset.pattern = tugProfile.pattern;
    dom.track.dataset.pattern = tugProfile.pattern;
    dom.tug.dataset.patternLabel = patternMeta.label;
    syncTugDom();
    setHint(`角力 · 节奏 ${patternMeta.label}`, { ms: 2400 });
    setCastButton('收线', '点判定区 / 空格');
  }

  function syncTugDom() {
    if (!tug || !tugProfile) return;
    dom.track.style.setProperty('--cf-pos', tug.pos.toFixed(4));
    dom.track.style.setProperty('--cf-ok', (tugProfile.ok * 200).toFixed(2));
    dom.track.style.setProperty('--cf-good', (tugProfile.good * 200).toFixed(2));
    dom.track.style.setProperty('--cf-great', (tugProfile.great * 200).toFixed(2));
    dom.bluefill.style.width = `${Math.round(tug.blue * 100)}%`;
    dom.redfill.style.width = `${Math.round(tug.red * 100)}%`;
    dom.track.dataset.dir = (tug.dir || 1) >= 0 ? 'right' : 'left';
    dom.tug.classList.toggle('is-surge', tug.surgeLeft > 0);
    dom.tug.classList.toggle('is-danger', tug.red >= 0.7);
    dom.tug.classList.toggle('is-blink', tugProfile.pattern === 'blink' && !tug.blinkMove);
  }

  function finishReel() {
    if (!tug || !catchInfo) return;
    audio.setDanger(0);
    const entry = catchInfo.entry;
    const rarity = catchInfo.rarity;
    const size = catchInfo.size;
    const applied = applyCatch(state, entry, rarity, size);
    Object.assign(state, applied.state);

    const meta = RARITY_META[rarity];
    const soundKey = rarity === 'exotic' ? 'catch-exotic' : `catch-${rarity}`;
    audio.play(soundKey);
    audio.play('coins');
    if (applied.first) audio.play('dex');
    if (applied.levelUps > 0) later(() => audio.play('upgrade'), 320);

    const colors = {
      common: ['#cfe6ff', '#5be7ff'],
      rare: ['#5be7ff', '#3ee6c4'],
      epic: ['#b08cff', '#ff7bd5'],
      legend: ['#ffd479', '#ff9f45'],
      exotic: ['#ff7bd5', '#ffd479'],
      junk: ['#8fa3b8', '#5be7ff']
    }[rarity] || ['#cfe6ff'];
    const particleCount = { common: 14, rare: 20, epic: 36, legend: 50, exotic: 60, junk: 10 }[rarity] || 12;
    renderer.emit('spark', { x: 192, y: 130, count: particleCount, color: colors, spread: rarity === 'exotic' ? 2 : 1.2 });
    if (rarity === 'legend' || rarity === 'exotic') renderer.emit('gold', { count: rarity === 'exotic' ? 20 : 12 });
    if (rarity === 'exotic') renderer.flash('#ff7bd5', 140);
    else if (rarity === 'legend') renderer.flash('#ffffff', 120);
    renderer.shake({ common: 2, rare: 2.5, epic: 3.5, legend: 5, exotic: 6, junk: 1.5 }[rarity] || 2,
      { common: 120, rare: 150, epic: 220, legend: 320, exotic: 400, junk: 90 }[rarity] || 120);

    const isJunk = rarity === 'junk';
    const tags = [];
    if (applied.first) tags.push('<span class="mod-cf-tag is-first">首次收录</span>');
    if (applied.record) tags.push('<span class="mod-cf-tag is-record">新纪录</span>');
    // 电子垃圾分类已由左侧稀有度标签（meta.label）展示一次，这里不再重复叠一枚同名标签
    if (applied.levelUps > 0) tags.push(`<span class="mod-cf-tag is-level">升到 Lv.${state.level}</span>`);

    sessionCatches += 1;
    sessionScore += applied.coins;
    sessionXp += applied.xp;
    if (applied.first) sessionNew += 1;

    showResult(applied.first ? 'first' : rarity, html`
      <div class="mod-cf-result-top">
        <span class="mod-cf-result-rarity" style="color:${meta.color}">${esc(meta.label)} ${stars(rarity)}</span>
        ${tags.join('')}
      </div>
      <b class="mod-cf-result-name">${esc(entry.name)}</b>
      <p class="mod-cf-result-size">${isJunk ? '这玩意儿也钓上来了。' : `${formatKg(size.kg)} · ${formatLen(size.len)}`}</p>
      <div class="mod-cf-result-reward">
        <span class="mod-cf-reward-chip is-coin">${PIXEL_COIN}<b>+${applied.coins}</b></span>
        <span class="mod-cf-reward-chip is-xp">${XP_BADGE}<b>+${applied.xp}</b></span>
      </div>
    `, { portrait: { entry, rarity, color: meta.color, label: `${entry.name}的像素图` } });

    phase = 'result';
    phaseTime = 0;
    dom.tug.hidden = true;
    audio.setDanger(0);
    setHint(`收获 ${entry.name}，蓝条拉满了！`);
    setCastButton('再来一竿', '点一下继续钓');
    refreshWallet();
    save(true);
    root.dispatchEvent(new CustomEvent('cyber-fishing-catch', {
      bubbles: true,
      detail: { id: entry.id, name: entry.name, rarity, first: applied.first }
    }));
  }

  function failBite(reason) {
    audio.play(reason === 'break' ? 'tug-fail' : 'miss');
    if (reason === 'break') {
      renderer.emit('drop', { x: bobberX(), y: WATER_Y, count: 4, spread: 1.4 });
      renderer.shake(3, 200);
      renderer.dangerVignette();
    }
    const title = reason === 'break' ? '红条拉满，鱼挣脱了' : reason === 'escape' ? '提竿晚了半拍，鱼溜了' : '浮漂没动，鱼没咬';
    const sub = reason === 'break' ? '滑块进判定区再点，别空按也别在鱼发力时按。' : '再来一竿，近岸鱼口更密。';
    showResult('fail', html`
      <div class="mod-cf-result-top">
        <span class="mod-cf-result-rarity is-fail">${reason === 'break' ? '脱钩' : reason === 'escape' ? '跑鱼' : '空竿'}</span>
      </div>
      <b class="mod-cf-result-name">${title}</b>
      <p class="mod-cf-result-size">${sub}</p>
    `);
    phase = 'result';
    phaseTime = 0;
    tug = null;
    tugProfile = null;
    catchInfo = null;
    dom.tug.hidden = true;
    audio.setDanger(0);
    setHint(title);
    setCastButton('再来一竿', '点一下继续钓');
  }

  /* ---------------------------------------------------------- 判定 */
  function pressTug() {
    if (phase !== 'reeling' || !tug || !tugProfile || !catchInfo) return null;
    const judged = judgeSlider(tug, tugProfile);
    tug = judged.state;
    const result = judged.result;
    dom.tug.classList.remove('is-hit', 'is-miss');
    if (result === 'great' || result === 'good' || result === 'ok') {
      dom.tug.classList.add('is-hit');
      later(() => dom.tug && dom.tug.classList.remove('is-hit'), 240);
    } else {
      dom.tug.classList.add('is-miss');
      later(() => dom.tug && dom.tug.classList.remove('is-miss'), 220);
    }
    if (result === 'great') {
      audio.play('judge-great');
      renderer.shake(1.6, 80);
      renderer.emit('spark', { x: 192, y: 196, count: 12, color: ['#5be7ff', '#3ee6c4', '#ffd479'], spread: 1.3 });
      showPop(JUDGE_LABEL.great, 'great');
    } else if (result === 'good') {
      audio.play('judge-good');
      renderer.shake(0.8, 60);
      renderer.emit('spark', { x: 192, y: 196, count: 6, color: ['#3ee6c4', '#cfe6ff'], spread: 1 });
      showPop(JUDGE_LABEL.good, 'good');
    } else if (result === 'ok') {
      audio.play('judge-ok');
      showPop(JUDGE_LABEL.ok, 'ok');
    } else {
      audio.play('judge-miss');
      renderer.shake(1.8, 90);
      renderer.dangerVignette();
      showPop(judged.reason === 'surge' ? '鱼发力!' : JUDGE_LABEL.miss, 'miss');
    }
    syncTugDom();
    if (tug.landed) finishReel();
    else if (tug.broke) failBite('break');
    return result;
  }

  /* ---------------------------------------------------------- 画面数据 */
  const BAND_X = { near: 0, mid: 90, far: 176 };
  const WATER_Y = 108;
  function bobberX() {
    return 122 + (BAND_X[band] ?? 90);
  }

  function bobberModel() {
    // 待机时鱼线垂着空钩；蓄力时浮漂收回竿尖旁，入水前都不出现在水面
    if (phase === 'ready' || phase === 'charging') return null;
    const x = bobberX();
    if (phase === 'casting') {
      const t = Math.min(1, phaseTime / CAST_FLIGHT_MS);
      const ease = 1 - (1 - t) * (1 - t);
      return { x: 118 + (x - 118) * ease, y: 84 + (WATER_Y - 4 - 84) * ease - Math.sin(t * Math.PI) * 44 };
    }
    if (phase === 'waiting' || phase === 'bite') {
      const bob = reduced ? 0 : Math.sin(phaseTime * 0.005) * 1.5;
      return { x, y: WATER_Y - 2 + bob + (phase === 'bite' ? 3 : 0), submerged: phase === 'bite' };
    }
    if (phase === 'reeling') {
      const t = tug ? Math.min(1, tug.blue) : 0;
      return { x: x + (150 - x) * t * 0.6, y: WATER_Y - 1 + (tug ? (tug.red * 4) : 0), submerged: true };
    }
    return { x, y: WATER_Y };
  }

  function renderModel() {
    const rod = ROD_BY_ID[state.rod] || ROD_BY_ID.pixel;
    const spot = SPOT_BY_ID[state.spot] || SPOTS[0];
    return {
      phase,
      charge,
      castT: phase === 'casting' ? Math.min(1, phaseTime / CAST_FLIGHT_MS) : 0,
      band,
      tide,
      spot: spot.id,
      accent: spot.accent,
      rod,
      bobber: bobberModel(),
      fish: catchInfo,
      tug: tug ? { pos: tug.pos, dir: tug.dir, blue: tug.blue, red: tug.red, surgeLeft: tug.surgeLeft } : null,
      pattern: tugProfile?.pattern || 'steady'
    };
  }

  /* ------------------------------------------------------------ 主循环 */
  function update(dt) {
    sessionElapsed += dt * 1000;
    if (resultLocked) {
      if (resultAnim > 0) resultAnim = Math.max(0, resultAnim - dt * 1000);
      if (resultCooldown > 0) resultCooldown = Math.max(0, resultCooldown - dt * 1000);
      if (resultCooldown <= 0 && resultAnim <= 0) unlockResult();
    }
    tideElapsed += dt * 1000;
    tide = tideAt(tideElapsed);
    if (dom.tideText) dom.tideText.textContent = `${tide.name} ${Math.ceil(tide.remainMs / 1000)}s`;

    if (phase === 'charging') {
      phaseTime += dt * 1000;
      charge = chargeAt(phaseTime);
      dom.chargefill.style.width = `${Math.round(charge * 100)}%`;
      const bandNow = castBand(charge);
      dom.chargeband.textContent = BAND_META[bandNow].label;
      dom.chargeband.dataset.band = bandNow;
      audio.setCharge(charge);
    } else if (phase === 'casting') {
      phaseTime += dt * 1000;
      if (phaseTime >= CAST_FLIGHT_MS) enterWaiting();
    } else if (phase === 'waiting') {
      phaseTime += dt * 1000;
      if (nibbleAt.length && phaseTime >= nibbleAt[0]) {
        nibbleAt.shift();
        audio.play('nibble');
        renderer.emit('ripple', { x: bobberX(), y: WATER_Y, count: 1 });
        renderer.shake(0.5, 40);
      }
      if (phaseTime >= waitMs) enterBite();
    } else if (phase === 'bite') {
      phaseTime += dt * 1000;
      if (phaseTime >= biteTimer) {
        dom.bubble.hidden = true;
        failBite('escape');
      }
    } else if (phase === 'reeling' && tug && tugProfile) {
      phaseTime += dt * 1000;
      const stepped = stepSlider(tug, dt, tugProfile);
      tug = stepped.state;
      stepped.events.forEach((event) => {
        if (event === 'surge') {
          audio.play('surge');
          renderer.shake(1.4, 110);
          renderer.emit('spark', { x: 192, y: 180, count: 8, color: ['#ff5c7a', '#ffd479'], spread: 1.2 });
          setHint('鱼在发力，等它缓一下再按！');
        } else if (event === 'flick') {
          setHint('鱼假动作折返了，看清楚再按！');
        } else if (event === 'surge-end') {
          setHint(`滑块进判定区就点按！${SLIDER_PATTERN_META[tugProfile.pattern].label}`);
        }
      });
      audio.setDanger(Math.max(0, (tug.red - 0.55) / 0.45));
      syncTugDom();
      if (tug.landed) finishReel();
      else if (tug.broke) failBite('break');
    }
  }

  function frame(now) {
    if (!running || destroyed || paused) return;
    const delta = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0.016;
    lastFrame = now;
    update(delta);

    if (delta > 1 / 45) lowFpsRun += delta;
    else lowFpsRun = Math.max(0, lowFpsRun - delta * 0.5);
    renderer.setLowFps(lowFpsRun > 2);

    renderer.step(delta, renderModel());
    rafId = window.requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------ 暂停 */
  function pauseGame(reason) {
    const had = pauseReasons.has(reason);
    pauseReasons.add(reason);
    if (paused) return;
    paused = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    lastFrame = 0;
    audio.stopCharge();
    audio.setDanger(0);
    dom.paused.hidden = false;
    void had;
  }

  function resumeGame(reason) {
    pauseReasons.delete(reason);
    if (pauseReasons.size > 0 || destroyed || !running) return;
    paused = false;
    dom.paused.hidden = true;
    lastFrame = 0;
    if (!rafId) rafId = window.requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------ 事件 */
  function primaryPress() {
    if (phase === 'ready') startCharging();
    else if (phase === 'bite') enterReeling();
    else if (phase === 'reeling') pressTug();
  }

  function onStagePointerDown(event) {
    if (event.target.closest('button')) return;
    if (anyOverlayOpen()) return;
    if (phase === 'result') return;
    event.preventDefault();
    dom.stage.focus({ preventScroll: true });
    primaryPress();
  }

  function onPointerUp() {
    if (phase === 'charging') releaseCast();
  }

  function onCastPointerDown(event) {
    if (anyOverlayOpen()) return;
    if (phase === 'result') return;
    if (phase === 'ready' || phase === 'charging') {
      event.preventDefault();
      startCharging();
      return;
    }
    if (phase === 'bite' || phase === 'reeling') {
      event.preventDefault();
      primaryPress();
    }
  }

  function onCastPointerUp(event) {
    if (phase === 'charging') {
      event.preventDefault();
      releaseCast();
    }
  }

  function onCastClick() {
    // 结算期间底栏禁用，不接受任何来自底栏的推进
  }

  function onKeyDown(event) {
    if (event.code === 'Space' || event.key === ' ') {
      if (event.repeat) return;
      event.preventDefault();
      if (anyOverlayOpen()) return;
      if (phase === 'result') {
        if (resultLocked || resultCooldown > 0 || resultAnim > 0) return;
        audio.play('ui');
        dismissResult();
        return;
      }
      primaryPress();
    }
    if (event.key === 'Escape') {
      if (overlayIsOpen(dom.rodSheet)) openOverlay('rods', false);
      else if (overlayIsOpen(dom.spotSheet)) openOverlay('spots', false);
      else if (overlayIsOpen(dom.sheet)) openOverlay('codex', false);
    }
  }

  function onKeyUp(event) {
    if (event.code === 'Space' || event.key === ' ') {
      if (phase === 'charging') releaseCast();
    }
  }

  function onSpotCycle() {
    if (phase !== 'ready' && phase !== 'result') {
      setHint('先收线，别急着换钓点');
      return;
    }
    openOverlay('spots', true, dom.spotBtn);
  }

  function onSpotPick(event) {
    const button = event.target.closest('[data-spot]');
    if (!button) return;
    const spot = SPOT_BY_ID[button.dataset.spot];
    if (!spot) return;
    if (!isSpotUnlocked(spot.id, state.level)) {
      audio.play('miss');
      const msg = `${spot.name} 需要 Lv.${spot.unlockLevel} 才开放，先多钓几竿`;
      setHint(msg);
      if (dom.spotMsg) {
        dom.spotMsg.textContent = `${spot.name} 需要 Lv.${spot.unlockLevel} 解锁 · 当前 Lv.${state.level}`;
        dom.spotMsg.hidden = false;
      }
      return;
    }
    const changed = state.spot !== spot.id;
    if (changed) {
      state.spot = spot.id;
      audio.play('ui');
      renderer.resetParticles();
      refreshWallet();
      save(true);
      renderer.step(0.016, renderModel());
      hideResult();
      enterReady(`已切到 ${spot.name}（${spot.depth}）`);
    } else {
      audio.play('ui');
      enterReady(`当前就在 ${spot.name}（${spot.depth}）`);
    }
    openOverlay('spots', false);
  }

  /** 鱼线已出手（飞行 / 等口 / 咬钩 / 收线）期间只允许打开鱼竿面板查看，不能切换或购买 */
  function lineIsOut() {
    return phase === 'casting' || phase === 'waiting' || phase === 'bite' || phase === 'reeling';
  }

  function setRodNotice(text) {
    if (!dom.rodMsg) return;
    dom.rodMsg.textContent = text || '';
    dom.rodMsg.hidden = !text;
  }

  function onRodPick(event) {
    const button = event.target.closest('[data-rod]');
    if (!button) return;
    const rodId = button.dataset.rod;
    const rod = ROD_BY_ID[rodId];
    if (!rod) return;
    if (lineIsOut()) {
      audio.play('miss');
      setRodNotice('先收线别急着换钓竿。');
      setHint('先收线别急着换钓竿。');
      return;
    }
    if (rodOwned(rodId)) {
      state.rod = rodId;
      audio.play('ui');
      setRodNotice('');
      refreshWallet();
      save(true);
      renderer.step(0.016, renderModel());
      setHint(`换上了 ${rod.name}：${rod.blurb}`);
    } else {
      const result = buyRod(state, rodId);
      if (result.ok) {
        Object.assign(state, result.state);
        audio.play('upgrade');
        setRodNotice('');
        renderer.emit('spark', { x: 192, y: 130, count: 20, color: ['#ffd479', '#ff7bd5'] });
        setHint(`买到 ${rod.name}，收线更稳了`);
        refreshWallet();
        save(true);
        renderer.step(0.016, renderModel());
      } else if (result.reason === 'coins') {
        audio.play('miss');
        setHint(`金币不够，还差 ${rod.price - state.coins} 金币`);
      }
    }
    refreshRodList();
  }

  function onSoundToggle() {
    state.soundOn = !state.soundOn;
    audio.setEnabled(state.soundOn);
    if (state.soundOn) audio.play('ui');
    refreshWallet();
    save(true);
  }

  function onShakeToggle() {
    state.shakeOn = !state.shakeOn;
    renderer.setShakeEnabled(state.shakeOn);
    audio.play('ui');
    refreshWallet();
    save(true);
  }

  function onDexTab(event) {
    const button = event.target.closest('[data-tab]');
    if (!button) return;
    audio.play('ui');
    renderDex(button.dataset.tab);
  }

  const listeners = [];
  function on(target, type, handler, opts) {
    if (!target) return;
    target.addEventListener(type, handler, opts);
    listeners.push(() => target.removeEventListener(type, handler, opts));
  }

  on(dom.stage, 'pointerdown', onStagePointerDown);
  on(window, 'pointerup', onPointerUp);
  on(window, 'pointercancel', onPointerUp);
  on(dom.castBtn, 'pointerdown', onCastPointerDown);
  on(dom.castBtn, 'pointerup', onCastPointerUp);
  on(dom.castBtn, 'pointercancel', onCastPointerUp);
  on(dom.stage, 'keydown', onKeyDown);
  on(dom.stage, 'keyup', onKeyUp);
  on(dom.stage, 'contextmenu', (event) => event.preventDefault());
  on(root, 'click', (event) => {
    if (event.target.closest('[data-spot-cycle]')) onSpotCycle();
    else if (event.target.closest('[data-sound]')) onSoundToggle();
    else if (event.target.closest('[data-shake]')) onShakeToggle();
    else if (event.target.closest('[data-result]')) return;
    else if (event.target.closest('[data-action="cast"]')) onCastClick();
    else if (event.target.closest('[data-action="rods"]')) openOverlay('rods', true, dom.rodBtn);
    else if (event.target.closest('[data-action="codex"]')) openOverlay('codex', true, dom.codexBtn);
  });

  // 浮层在 body 顶层：事件各自绑定，阻止冒泡到主画布 / 页面级手势监听
  [dom.rodSheet, dom.spotSheet, dom.sheet].forEach((overlay) => {
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'click', 'dblclick', 'wheel', 'contextmenu', 'gesturestart'].forEach((type) => {
      on(overlay, type, (event) => {
        event.stopPropagation();
        if (type === 'pointerdown' || type === 'touchstart') {
          const point = event.touches ? event.touches[0] : event;
          dragStartX = point?.clientX ?? 0;
          dragStartY = point?.clientY ?? 0;
          dragging = false;
        } else if (type === 'pointermove' || type === 'touchmove') {
          const point = event.touches ? event.touches[0] : event;
          if (point && (Math.abs(point.clientY - dragStartY) > 8 || Math.abs(point.clientX - dragStartX) > 8)) dragging = true;
        } else if (type === 'click') {
          if (dragging) {
            dragging = false;
            event.preventDefault();
            return;
          }
          handleOverlayClick(event, overlay);
        }
      }, { passive: false });
    });
  });

  // 页面级 Esc 关闭浮层（焦点已移入浮层，不依赖舞台焦点）
  on(window, 'keydown', (event) => {
    if (event.key !== 'Escape' || !anyOverlayOpen()) return;
    event.preventDefault();
    if (overlayIsOpen(dom.sheet)) openOverlay('codex', false);
    else if (overlayIsOpen(dom.spotSheet)) openOverlay('spots', false);
    else if (overlayIsOpen(dom.rodSheet)) openOverlay('rods', false);
  });

  const onVisibility = () => {
    if (document.hidden) pauseGame('hidden');
    else resumeGame('hidden');
  };
  const onBlur = () => { pauseGame('blur'); };
  const onFocus = () => { resumeGame('blur'); };
  on(document, 'visibilitychange', onVisibility);
  on(window, 'blur', onBlur);
  on(window, 'focus', onFocus);

  /* ------------------------------------------------------------- 启动 */
  if (!SPOT_BY_ID[state.spot] || !isSpotUnlocked(state.spot, state.level)) {
    state.spot = unlockedSpots(state.level)[0]?.id || 'harbor';
  }
  refreshWallet();
  renderer.setShakeEnabled(state.shakeOn);
  enterReady('长按画面 / 「抛竿」蓄力 · 松手抛竿');
  save(true);
  rafId = window.requestAnimationFrame(frame);

  /* ------------------------------------------------------------ 钩子 */
  const snapshot = () => ({
    module: id,
    phase,
    paused,
    band,
    tide: tide.id,
    tideElapsed,
    soundOn: state.soundOn,
    shakeOn: state.shakeOn,
    coins: state.coins,
    level: state.level,
    xp: state.xp,
    rod: state.rod,
    spot: state.spot,
    dex: { ...state.dex },
    codex: codexProgress(state),
    charge,
    tug: tug ? {
      blue: tug.blue, red: tug.red, pos: tug.pos, dir: tug.dir,
      missStreak: tug.missStreak, hits: tug.hits, greats: tug.greats, misses: tug.misses,
      surgeLeft: tug.surgeLeft, landed: tug.landed, broke: tug.broke, lastJudge: tug.lastJudge
    } : null,
    pattern: tugProfile?.pattern || null,
    profile: tugProfile ? { window: tugProfile.window, great: tugProfile.great, good: tugProfile.good, ok: tugProfile.ok, cycles: tugProfile.cycles } : null,
    catch: catchInfo ? { id: catchInfo.entry.id, rarity: catchInfo.rarity, kg: catchInfo.size.kg, pattern: catchInfo.entry.sliderPattern || 'steady' } : null,
    audio: audio.state,
    view: renderer.state,
    viewport: { w: VIEW_W, h: VIEW_H, cssW: dom.canvas.clientWidth, cssH: dom.canvas.clientHeight },
    resultKind,
    overlays: { rods: overlayIsOpen(dom.rodSheet), spots: overlayIsOpen(dom.spotSheet), codex: overlayIsOpen(dom.sheet) },
    scrollLocked: document.documentElement.classList.contains('mod-cf-modal-open'),
    resultScrollLocked: document.documentElement.classList.contains('mod-cf-result-open'),
    inertBg: bgLocks.length,
    resultOpen: Boolean(resultKind),
    resultLocked,
    resultCooldownLeft: Math.round(resultCooldown),
    resultAnimLeft: Math.round(resultAnim),
    bottomLocked: Boolean(dom.castBtn.disabled && dom.rodBtn.disabled && dom.codexBtn.disabled),
    shellClass: dom.shell.className,
    portrait: Boolean(dom.result.querySelector('[data-portrait]')),
    summary: resultKind === 'summary',
    session: { elapsed: Math.round(sessionElapsed), catches: sessionCatches, score: sessionScore, xp: sessionXp, first: sessionNew },
    resultText: dom.result.hidden ? '' : dom.result.textContent.replace(/\s+/g, ' ').trim(),
    hint: dom.hint.textContent,
    castLabel: dom.castLabel.textContent,
    rodName: dom.rodName.textContent,
    dexLabel: dom.dexCount.textContent,
    rodItems: [...dom.rodList.querySelectorAll('[data-rod]')].map((item) => item.dataset.rod),
    rodActive: dom.rodList.querySelector('.mod-cf-roditem.is-active')?.dataset.rod || null,
    tugVisible: !dom.tug.hidden,
    popText: dom.pop.hidden ? '' : dom.pop.textContent
  });

  function advance(totalMs = 1000, stepMs = 16) {
    let left = Math.max(0, Number(totalMs) || 0);
    const step = Math.max(1, Number(stepMs) || 16);
    while (left > 0) {
      update(Math.min(step, left) / 1000);
      left -= step;
    }
    renderer.step(0.016, renderModel());
    return phase;
  }

  Object.assign(hooks, {
    snapshot,
    getState: snapshot,
    tick(totalMs = 1000, stepMs = 16) {
      return advance(totalMs, stepMs);
    },
    press() {
      if (phase === 'ready') { startCharging(); return 'charging'; }
      if (phase === 'charging') { releaseCast(); return 'casting'; }
      if (phase === 'bite') { enterReeling(); return 'reeling'; }
      if (phase === 'reeling') return pressTug();
      if (phase === 'result') {
        if (resultLocked || resultCooldown > 0 || resultAnim > 0) return 'result';
        dismissResult();
        return 'ready';
      }
      return phase;
    },
    release() {
      if (phase === 'charging') releaseCast();
      return phase;
    },
    setSliderPos(pos) {
      if (!tug) return null;
      tug = { ...tug, pos: Math.min(1, Math.max(0, Number(pos) || 0)) };
      syncTugDom();
      return tug.pos;
    },
    forceSurge(on = true) {
      if (!tug) return null;
      tug = { ...tug, surgeLeft: on ? SLIDER_LIMIT.surgeMs / 1000 : 0 };
      syncTugDom();
      return tug.surgeLeft > 0;
    },
    forceBite() {
      if (phase !== 'waiting') return false;
      phaseTime = waitMs;
      return true;
    },
    forceCatch(rarity = 'common', fishId = null, pattern = null) {
      let entry = fishId ? (FISH_BY_ID[fishId] || JUNK_BY_ID[fishId]) : FISH.find((fish) => fish.rarity === rarity) || FISH[0];
      if (pattern && entry) entry = { ...entry, sliderPattern: pattern };
      catchInfo = { kind: FISH_BY_ID[entry.id] ? 'fish' : 'junk', entry, rarity: entry.rarity || rarity, size: rollSize(entry) };
      phase = 'bite';
      phaseTime = 0;
      biteTimer = 100000;
      enterReeling();
      return true;
    },
    setSpot(spotId) {
      if (!SPOT_BY_ID[spotId]) return false;
      state.spot = spotId;
      refreshWallet();
      return true;
    },
    setCoins(value) {
      state.coins = Math.max(0, Math.floor(Number(value) || 0));
      refreshWallet();
      save(true);
      return state.coins;
    },
    setLevel(value) {
      state.level = Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(value) || 1)));
      refreshWallet();
      save(true);
      return state.level;
    },
    openRodSheet(open = true) {
      openOverlay('rods', Boolean(open));
      return overlayIsOpen(dom.rodSheet);
    },
    openSpotSheet(open = true) {
      openOverlay('spots', Boolean(open));
      return overlayIsOpen(dom.spotSheet);
    },
    openCodex(open = true, tab = 'fish') {
      dom.dexTab = tab;
      openOverlay('codex', Boolean(open));
      if (open) renderDex(tab);
      return overlayIsOpen(dom.sheet);
    },
    resultButtons() {
      return [...dom.result.querySelectorAll('button')].map((button) => ({
        action: button.hasAttribute('data-close-result') ? 'close' : 'again',
        label: button.textContent.trim(),
        disabled: button.disabled
      }));
    },
    clickResult(which = 'again') {
      const selector = which === 'close' ? '[data-close-result]' : '[data-again]';
      const button = dom.result.querySelector(selector);
      if (!button) return false;
      button.click();
      return true;
    },
    clickResultBackdrop() {
      dom.result.click();
      return resultKind;
    },
    skipCooldown() {
      if (resultLocked) { resultCooldown = 0; resultAnim = 0; unlockResult(); }
      return resultLocked;
    },
    pause() { pauseGame('manual'); return paused; },
    resume() { resumeGame('manual'); return paused; },
    reward(coins = 100, xp = 100) {
      state.coins += Math.max(0, Math.floor(coins));
      state.xp += Math.max(0, Math.floor(xp));
      refreshWallet();
      save(true);
      return { coins: state.coins, xp: state.xp };
    },
    info: {
      id, title, status, spots: SPOTS.length, fish: FISH.length, junk: JUNK.length,
      rods: RODS.length, codexTotal: CODEX_TOTAL,
      patterns: ['steady', 'speedup', 'step', 'reverse', 'blink', 'heavy'],
      resultCooldownMs: RESULT_COOLDOWN_MS,
      gains: { ...SLIDER_GAIN },
      limits: { ...SLIDER_LIMIT },
      rarityRank: { ...RARITY_RANK }
    }
  });

  function cleanup() {
    if (destroyed) return;
    destroyed = true;
    running = false;
    window.cancelAnimationFrame(rafId);
    if (saveTimer) window.clearTimeout(saveTimer);
    if (popTimer) window.clearTimeout(popTimer);
    if (hintTimer) window.clearTimeout(hintTimer);
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    listeners.forEach((off) => off());
    listeners.length = 0;
    document.documentElement.classList.remove('mod-cf-result-open');
    unlockBackground();
    dom.rodSheet.remove();
    dom.spotSheet.remove();
    dom.sheet.remove();
    audio.destroy();
    renderer.resetParticles();
    save(true);
    delete root.__cyberFishing;
    delete dom.shell.__cyberFishing;
  }

  return cleanup;
}
