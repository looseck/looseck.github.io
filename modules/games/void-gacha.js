/**
 * 赛博垃圾桶 VOID_GACHA.EXE — 游戏模块（第 10 款）
 * 结构：HUD → Canvas 舞台 → 单抽 / 十连 → 图鉴 → 回收商店 → 战绩卡
 * 全部本地运行：无网络请求、无充值、无外链。
 */
import * as core from './void-gacha-core.js';
import { cardArt, pixelIcon, questionArt, binSVG, binRows, BIN_PALETTES, BIN_MARKUP } from './void-gacha-art.js';
import { createStage } from './void-gacha-render.js';
import { createAudio } from './void-gacha-audio.js';

export const id = 'void-gacha';
export const title = '赛博垃圾桶';
export const status = 'available';

/** 分级开桶演出时长（毫秒） */
const INTRO_MS = { N: 800, R: 1200, SR: 2200, SSR: 3500, UR: 4500 };
/** 逐张翻开基础节奏（毫秒） */
const REVEAL_SINGLE = { N: 800, R: 1200, SR: 2200, SSR: 3500, UR: 4500 };
const REVEAL_TEN = { N: 95, R: 115, SR: 180, SSR: 320, UR: 440 };
/** 八档? 不，五档稀有度对应 8-bit 开桶音效 */
const GRADE_CUE = { N: 'clank', R: 'ding', SR: 'sr', SSR: 'ssr', UR: 'ur' };
/** 各级演出粒子数量（少量像素方块） */
const INTRO_PARTICLES = { N: 6, R: 10, SR: 14, SSR: 18, UR: 16 };
const DEFAULT_BADGE = '[待机] 垃圾桶正在打盹';

function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    return false;
  }
}

/** 翻牌 CSS 过渡为 .28s（steps(4, end)），出货界面空白关闭需等最后一张翻面动画真正走完 */
const REVEAL_FLIP_MS = 320;

function readState() {
  try {
    const raw = localStorage.getItem(core.STORAGE_KEY);
    if (!raw) return core.createDefaultState();
    return core.sanitizeState(raw);
  } catch (e) {
    return core.createDefaultState();
  }
}

function writeState(state) {
  try {
    localStorage.setItem(core.STORAGE_KEY, JSON.stringify(state));
  } catch (e) { /* 存储被禁用时静默降级为当前会话内状态 */ }
}

/** 保底进度条映射：0 全暗、每 5 抽亮 1 格、≥78 时最后 2 格转警告黄、80 满格 */
function pityVisual(current, total = 16) {
  const cur = Math.max(0, Math.min(core.HARD_PITY, Math.round(Number(current) || 0)));
  const segTotal = Math.max(1, Math.round(Number(total) || 16));
  const perSeg = core.HARD_PITY / segTotal;
  const lit = Math.min(segTotal, Math.ceil(cur / perSeg));
  const nearFull = cur >= core.HARD_PITY - 2;
  return { current: cur, lit, total: segTotal, nearFull, warnFrom: nearFull ? segTotal - 2 : segTotal };
}

function fmt(n) {
  const value = Math.max(0, Math.floor(Number(n) || 0));
  if (value >= 10000) return `${(value / 1000).toFixed(1)}k`;
  return String(value);
}

function pct(value) {
  const v = Number(value) || 0;
  return `${(v * 100).toFixed(v < 0.01 ? 2 : 1)}%`;
}

export function mount(root, options = {}) {
  const reduced = prefersReducedMotion();
  let state = readState();
  const audio = createAudio();
  audio.setMuted(!state.settings.sound);

  const dom = {};
  let stage = null;
  let cleanupFns = [];
  let destroyed = false;
  let busy = false;
  let tenSeq = null;
  let tenTimers = new Set();
  let revealGuardTimer = 0;
  let revealReady = false;
  let lastResults = [];
  let supportSessionShown = false;
  let toastTimer = 0;
  let statShare = null;

  root.innerHTML = `
    <div class="vg-root" data-skin="${state.cosmetics.equippedSkin}">
      <div class="vg-hud">
        <div class="vg-brand">
          <span class="vg-brand-bin" aria-hidden="true">${BIN_MARKUP}</span>
          <span class="vg-brand-text">
            <span class="vg-brand-main">VOID_GACHA.EXE</span>
            <span class="vg-brand-sub">// 赛博垃圾桶</span>
          </span>
        </div>
        <div class="vg-hud-meta">
          <span class="vg-chip vg-chip--frag" title="废料碎片（投币计数）">
            <span class="vg-chip-icon" aria-hidden="true">${pixelIcon('coin')}</span>
            <b data-frag>0</b>
            <em>碎片</em>
          </span>
          <span class="vg-chip vg-chip--pity" title="硬保底进度：每 80 抽必出 SSR" aria-label="硬保底进度 0/80">
            <span class="vg-pity-top"><b data-pity>0</b><em>/80 保底</em></span>
            <span class="vg-pity-segs" data-pity-segs aria-hidden="true">${'<i></i>'.repeat(core.HARD_PITY / 5)}</span>
          </span>
        </div>
        <div class="vg-hud-actions">
          <button type="button" class="vg-ghost vg-ghost--key" data-act="codex">
            <span class="vg-ghost-icon" aria-hidden="true">${pixelIcon('book')}</span><span class="vg-ghost-label">图鉴</span>
          </button>
          <button type="button" class="vg-ghost vg-ghost--key" data-act="shop">
            <span class="vg-ghost-icon" aria-hidden="true">${pixelIcon('cart')}</span><span class="vg-ghost-label">商店</span>
          </button>
          <button type="button" class="vg-ghost vg-ghost--key vg-ghost--icon" data-act="sound" aria-label="音效开关" title="音效开关" aria-pressed="true">
            <span class="vg-ghost-icon" aria-hidden="true">${pixelIcon('note')}</span><span class="vg-ghost-label">音乐</span>
          </button>
        </div>
      </div>

      <div class="vg-stage" data-reduced="${reduced ? '1' : '0'}" data-state="idle">
        <canvas class="vg-canvas" width="520" height="260" aria-hidden="true"></canvas>
        <div class="vg-stage-badge" data-badge>${DEFAULT_BADGE}</div>
        <div class="vg-support" data-support hidden></div>
      </div>

      <div class="vg-controls">
        <button type="button" class="vg-draw vg-draw--one" data-act="draw1">
          <span class="vg-draw-key" aria-hidden="true">Z</span>
          <span class="vg-draw-body">
            <span class="vg-draw-name">单抽</span>
            <span class="vg-draw-note">免费 · 立即开盒</span>
          </span>
        </button>
        <button type="button" class="vg-draw vg-draw--ten" data-act="draw10">
          <span class="vg-draw-key" aria-hidden="true">X</span>
          <span class="vg-draw-body">
            <span class="vg-draw-name">十连</span>
            <span class="vg-draw-note">保底 SR+</span>
          </span>
        </button>
      </div>

      <div class="vg-foot">
        <button type="button" class="vg-foot-link" data-act="rates">概率公示</button>
        <span class="vg-foot-sep" aria-hidden="true">|</span>
        <button type="button" class="vg-foot-link" data-act="stats">战绩</button>
        <span class="vg-foot-sep" aria-hidden="true">|</span>
        <span class="vg-foot-note">纯本地娱乐模拟器 · 不涉及任何真实付费</span>
      </div>
    </div>
  `;

  // 页面级像素皮肤：仅在本模块挂载期间生效，离开路由必须移除，避免污染其他视图
  document.documentElement.classList.add('vg-pixel-skin');

  const shell = root.querySelector('.vg-root');
  dom.root = shell;
  dom.canvas = shell.querySelector('.vg-canvas');
  dom.stage = shell.querySelector('.vg-stage');
  dom.badge = shell.querySelector('[data-badge]');
  dom.support = shell.querySelector('[data-support]');
  dom.frag = shell.querySelector('[data-frag]');
  dom.pity = shell.querySelector('[data-pity]');
  dom.pityChip = shell.querySelector('.vg-chip--pity');
  dom.pitySegs = Array.from(shell.querySelectorAll('[data-pity-segs] i'));
  dom.sound = shell.querySelector('[data-act="sound"]');
  dom.soundIcon = shell.querySelector('[data-act="sound"] .vg-ghost-icon');

  // 浮层统一挂在 body 顶层：模块根节点位于 .site-main（position:relative; z-index:1）的层叠上下文里，
  // 挂在模块内的 fixed 层再高的 z-index 也压不过站点顶栏（100）、右侧助手入口（140）与页脚。
  const layer = document.createElement('div');
  layer.className = 'vg-layer';
  layer.innerHTML = `
    <div class="vg-overlay" data-modal="reveal" hidden>
      <div class="vg-scrim" data-scrim aria-hidden="true"></div>
      <div class="vg-overlay-body" data-overlay-body></div>
    </div>
    <div class="vg-panel" data-modal="panel" hidden>
      <div class="vg-scrim" data-scrim aria-hidden="true"></div>
      <div class="vg-panel-card" data-panel-card role="dialog" aria-modal="true" tabindex="-1"></div>
    </div>
    <div class="vg-detail" data-modal="detail" hidden>
      <div class="vg-scrim" data-scrim aria-hidden="true"></div>
      <div class="vg-detail-card" data-detail-card role="dialog" aria-modal="true" tabindex="-1"></div>
    </div>
    <div class="vg-confirm" data-modal="confirm" hidden>
      <div class="vg-scrim" data-scrim aria-hidden="true"></div>
      <div class="vg-panel-card" data-confirm-card role="dialog" aria-modal="true" aria-label="重置存档" tabindex="-1"></div>
    </div>
    <div class="vg-toast" data-toast hidden role="status" aria-live="polite"></div>
  `;
  if (document.body) document.body.appendChild(layer);
  dom.layer = layer;
  dom.overlay = layer.querySelector('[data-modal="reveal"]');
  dom.overlayBody = layer.querySelector('[data-overlay-body]');
  dom.panel = layer.querySelector('[data-modal="panel"]');
  dom.panelCard = layer.querySelector('[data-panel-card]');
  dom.detail = layer.querySelector('[data-modal="detail"]');
  dom.detailCard = layer.querySelector('[data-detail-card]');
  dom.confirm = layer.querySelector('[data-modal="confirm"]');
  dom.confirmCard = layer.querySelector('[data-confirm-card]');
  dom.toast = layer.querySelector('[data-toast]');

  /* ---------------------------------------------------------------- state */

  function setState(next, { persist = true } = {}) {
    state = next;
    if (persist) writeState(state);
    renderHud();
    if (stage) stage.setSkin(state.cosmetics.equippedSkin);
    shell.dataset.skin = state.cosmetics.equippedSkin;
  }

  function renderHud() {
    dom.frag.textContent = fmt(state.fragments);
    const pv = pityVisual(state.pitySsr, dom.pitySegs.length || 16);
    dom.pity.textContent = String(pv.current);
    dom.pitySegs.forEach((seg, i) => {
      const on = i < pv.lit;
      seg.classList.toggle('is-on', on);
      seg.classList.toggle('is-warn', on && i >= pv.warnFrom);
    });
    if (dom.pityChip) {
      dom.pityChip.classList.toggle('is-near', pv.nearFull);
      dom.pityChip.setAttribute('aria-label', `硬保底进度 ${pv.current}/${core.HARD_PITY}`);
    }
    dom.sound.setAttribute('aria-pressed', state.settings.sound ? 'true' : 'false');
    dom.sound.classList.toggle('is-off', !state.settings.sound);
    if (dom.soundIcon) dom.soundIcon.innerHTML = state.settings.sound ? pixelIcon('note') : pixelIcon('note-off');
    shell.classList.toggle('is-gold', state.cosmetics.equippedSkin === 'gold');
    if (dom.layer) dom.layer.classList.toggle('is-gold', state.cosmetics.equippedSkin === 'gold');
  }

  /* ---------------------------------------------------------------- toast */

  function hideToast() {
    if (!dom.toast) return;
    window.clearTimeout(toastTimer);
    dom.toast.classList.remove('is-in');
    dom.toast.hidden = true;
  }

  function toast(message, tone = 'info') {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.dataset.tone = tone;
    dom.toast.hidden = false;
    dom.toast.classList.remove('is-in');
    void dom.toast.offsetWidth;
    dom.toast.classList.add('is-in');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      dom.toast.classList.remove('is-in');
      window.setTimeout(() => { if (dom.toast) dom.toast.hidden = true; }, 220);
    }, 2200);
  }

  function badge(text) {
    if (dom.badge) dom.badge.textContent = text;
  }

  /** 垃圾桶状态机：idle / charge / open / shock */
  function setStageState(name, ms = 600) {
    if (dom.stage) dom.stage.dataset.state = name;
    if (stage) stage.setState(name, ms);
  }

  function vibrate(pattern) {
    if (!state.settings.vibration) return;
    try {
      // 浏览器要求震动必须发生在真实用户手势之后，否则只会在控制台刷警告
      const activated = navigator.userActivation ? navigator.userActivation.isActive : true;
      if (activated && navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) { /* 不支持就算了 */ }
  }


  /* ------------------------------------------------------------ 模态管理层
     统一约定（与霓虹钓手 / 共享下拉同一套规范）：
     · 弹层挂在 body 顶层，独立 .vg-scrim 全屏遮罩，z-index 8000 起，盖住顶栏 / 页脚 / 右侧悬浮入口；
     · 打开时给 html 加 .vg-modal-open 并固定 body 锁滚动，其余 body 顶层节点 inert + aria-hidden；
     · 点遮罩只关闭不穿透，点面板卡片空白不关闭，Esc / 关闭按钮同样可关；
     · 焦点移入弹层、Tab 在弹层内循环，关闭后归还触发器；关闭最后一个弹层才解锁页面并还原滚动位置。
     -------------------------------------------------------------------------- */
  const modalEls = {
    reveal: dom.overlay,
    panel: dom.panel,
    detail: dom.detail,
    confirm: dom.confirm
  };
  const modalFocus = {
    reveal: dom.overlayBody,
    panel: dom.panelCard,
    detail: dom.detailCard,
    confirm: dom.confirmCard
  };
  const modalOpeners = new Map();
  const modalStack = [];
  const pageLock = { active: false, bgLocks: [], savedScroll: null, savedBody: null };
  const NON_VISUAL = ['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE', 'NOSCRIPT'];
  const FOCUSABLE = 'button:not([disabled]):not([hidden]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function lockPage() {
    if (pageLock.active || !document.body) return;
    pageLock.active = true;
    const bodyStyle = document.body.style;
    const scrollX = window.scrollX || window.pageXOffset || 0;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    pageLock.savedScroll = { x: scrollX, y: scrollY };
    pageLock.savedBody = {
      overflow: bodyStyle.overflow, position: bodyStyle.position, top: bodyStyle.top,
      left: bodyStyle.left, right: bodyStyle.right, width: bodyStyle.width
    };
    // 和共享下拉一致：body 钉住 + html 锁滚动，触摸手势再多也滚不动底下的页面
    bodyStyle.overflow = 'hidden';
    bodyStyle.position = 'fixed';
    bodyStyle.top = `${-scrollY}px`;
    bodyStyle.left = '0';
    bodyStyle.right = '0';
    bodyStyle.width = '100%';
    document.documentElement.classList.add('vg-modal-open');
    Array.from(document.body.children).forEach((node) => {
      if (node === layer || NON_VISUAL.includes(node.tagName)) return;
      pageLock.bgLocks.push({
        el: node,
        inert: Boolean(node.inert),
        aria: node.getAttribute('aria-hidden'),
        pe: node.style.pointerEvents
      });
      try { node.inert = true; } catch (e) { /* 老浏览器忽略 */ }
      node.setAttribute('aria-hidden', 'true');
      node.style.pointerEvents = 'none';
    });
  }

  function unlockPage() {
    if (!pageLock.active) return;
    pageLock.active = false;
    const bodyStyle = document.body.style;
    const prev = pageLock.savedBody || {};
    ['overflow', 'position', 'top', 'left', 'right', 'width'].forEach((key) => {
      if (prev[key]) bodyStyle[key] = prev[key];
      else bodyStyle.removeProperty(key);
    });
    document.documentElement.classList.remove('vg-modal-open');
    pageLock.bgLocks.forEach(({ el, inert, aria, pe }) => {
      try { el.inert = inert; } catch (e) { /* ignore */ }
      if (aria === null) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', aria);
      el.style.pointerEvents = pe;
    });
    pageLock.bgLocks = [];
    const saved = pageLock.savedScroll;
    pageLock.savedScroll = null;
    pageLock.savedBody = null;
    if (saved) {
      const rootEl = document.documentElement;
      const prevBehavior = rootEl.style.scrollBehavior;
      rootEl.style.scrollBehavior = 'auto';
      window.scrollTo(saved.x, saved.y);
      rootEl.style.scrollBehavior = prevBehavior || '';
    }
  }

  function focusablesIn(container) {
    return Array.from(container.querySelectorAll(FOCUSABLE)).filter((node) => node.offsetParent !== null);
  }

  function openModal(name, focusTarget) {
    const modal = modalEls[name];
    if (!modal || modalStack.includes(name)) return;
    const active = document.activeElement;
    modalOpeners.set(name, active && active !== document.body && active !== document.documentElement ? active : null);
    modal.hidden = false;
    modalStack.push(name);
    lockPage();
    const target = focusTarget || modalFocus[name];
    if (target && typeof target.focus === 'function') {
      try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  function closeModal(name) {
    const modal = modalEls[name];
    if (!modal || modal.hidden) return;
    const index = modalStack.lastIndexOf(name);
    if (index >= 0) modalStack.splice(index, 1);
    modal.hidden = true;
    const opener = modalOpeners.get(name) || null;
    modalOpeners.delete(name);
    if (modalStack.length === 0) unlockPage();
    if (opener && document.contains(opener) && typeof opener.focus === 'function') {
      try { opener.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  function closeTopModal() {
    const name = modalStack[modalStack.length - 1];
    if (!name) return false;
    if (name === 'reveal') handleRevealDismiss();
    else if (name === 'panel') closePanel();
    else if (name === 'detail') closeDetail();
    else if (name === 'confirm') closeConfirm();
    return true;
  }

  function trapTab(event) {
    const name = modalStack[modalStack.length - 1];
    if (!name) return;
    const modal = modalEls[name];
    const items = focusablesIn(modal);
    if (!items.length) { event.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!items.includes(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ---------------------------------------------------------------- stage */

  stage = createStage(dom.canvas, { reduced, skin: state.cosmetics.equippedSkin });
  stage.resize();
  if (!reduced) stage.start();

  const onResize = () => stage && stage.resize();
  window.addEventListener('resize', onResize);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => stage && stage.resize()) : null;
  if (ro) ro.observe(dom.stage);

  const onVisibility = () => {
    if (!stage) return;
    if (document.hidden) stage.stop();
    else if (!reduced) stage.start();
  };
  document.addEventListener('visibilitychange', onVisibility);

  /* --------------------------------------------------------------- 抽卡演出 */

  function clearTenTimers() {
    tenTimers.forEach((t) => window.clearTimeout(t));
    tenTimers.clear();
    tenSeq = null;
  }

  function cardTileMarkup(result, index, { mini = true } = {}) {
    const card = core.CARD_BY_ID[result.cardId];
    return `
      <button type="button" class="vg-tile ${mini ? 'vg-tile--mini' : 'vg-tile--big'} ${result.isNew ? 'is-new' : ''}"
        data-rarity="${result.rarity}" data-index="${index}" data-card="${result.cardId}"
        aria-label="${result.name} · ${core.RARITIES[result.rarity].label}${result.isNew ? ' · 首次获得' : ''}">
        <span class="vg-tile-back" aria-hidden="true"><i>?</i></span>
        <span class="vg-tile-face">
          <span class="vg-tile-art">${cardArt(result.cardId)}</span>
          <span class="vg-tile-name">${card ? card.name : result.name}</span>
          <span class="vg-tile-rarity">${result.rarity}</span>
          ${result.isNew ? '<span class="vg-tile-new">NEW</span>' : `<span class="vg-tile-dup">+${result.fragments} 碎片</span>`}
        </span>
      </button>
    `;
  }

  /* ---------------------------------------------------------- 分级开桶演出层
     全屏像素遮罩：中央像素垃圾桶按最高稀有度分级演出（N/R/SR/SSR/UR），
     粒子只用少量像素方块 DOM；结束后回到待机打盹状态。
     ---------------------------------------------------------------------- */
  function introMarkup(rarity) {
    const ms = INTRO_MS[rarity] || INTRO_MS.N;
    const count = INTRO_PARTICLES[rarity] || INTRO_PARTICLES.N;
    let seed = 7 + ms;
    const rnd = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const parts = [];
    for (let i = 0; i < count; i += 1) {
      const x = Math.round(rnd() * 92) + 4;
      const y = Math.round(rnd() * 82) + 8;
      const d = (rnd() * 0.9).toFixed(2);
      const r = Math.round(rnd() * 360);
      parts.push(`<i style="--x:${x}%;--y:${y}%;--d:${d}s;--r:${r}deg"></i>`);
    }
    const smoke = rarity === 'N' ? '<i></i>'.repeat(5) : '';
    const beams = rarity === 'SR' || rarity === 'SSR' || rarity === 'UR' ? '<i></i>'.repeat(5) : '';
    const confetti = rarity === 'SSR' || rarity === 'UR' ? '<i></i>'.repeat(10) : '';
    return `
      <div class="vg-intro vg-intro--${rarity}" data-intro data-rarity="${rarity}" data-ms="${ms}" aria-hidden="true">
        <div class="vg-intro-curtain"></div>
        <div class="vg-intro-stage">
          <div class="vg-intro-beams">${beams}</div>
          <div class="vg-intro-vortex">${rarity === 'UR' ? '<i></i><i></i><i></i>' : ''}</div>
          <div class="vg-intro-bin">${binSVG({
            gold: state.cosmetics.equippedSkin === 'gold',
            eyes: rarity === 'N' ? 'closed' : 'open',
            className: 'vg-intro-bin-svg'
          })}</div>
          <div class="vg-intro-smoke">${smoke}</div>
          <div class="vg-intro-scan"></div>
          <div class="vg-intro-flash"></div>
          <div class="vg-intro-glitch">${rarity === 'UR' ? '<i></i><i></i><i></i><i></i>' : ''}</div>
          <div class="vg-intro-particles">${parts.join('')}</div>
          <div class="vg-intro-confetti">${confetti}</div>
          <div class="vg-intro-stamp">${rarity === 'UR' ? 'UR // VOID' : rarity === 'SSR' ? 'SSR!!' : rarity}</div>
          <div class="vg-intro-card"><i></i><i></i><i></i></div>
        </div>
        <button type="button" class="vg-intro-skip" data-act="skip" aria-label="跳过开桶动画">跳过 ▶▶</button>
      </div>
    `;
  }

  function openSingleOverlay(result, options2 = {}) {
    const staged = options2.staged === true && !reduced;
    resetRevealGuard();
    hideToast();
    dom.overlayBody.innerHTML = `
      ${staged ? introMarkup(result.rarity) : ''}
      <div class="vg-single" data-rarity="${result.rarity}" tabindex="-1">
        ${cardTileMarkup(result, 0, { mini: false })}
        <div class="vg-single-meta">
          <b class="vg-single-name">${result.name}</b>
          <span class="vg-rar-tag" data-rarity="${result.rarity}">${result.rarity} · ${core.RARITIES[result.rarity].label}</span>
          <p class="vg-single-flavor">${result.flavor || ''}</p>
          <p class="vg-single-note">${result.isNew
            ? '首次入库，已加入图鉴'
            : `重复获得，已碎成 ${result.fragments} 点废料碎片`}</p>
        </div>
        <div class="vg-overlay-actions">
          <button type="button" class="vg-btn vg-btn--ghost" data-act="close">收下</button>
          <button type="button" class="vg-btn vg-btn--main" data-act="again">再抽一次</button>
        </div>
      </div>
    `;
    dom.overlay.dataset.kind = 'single';
    openModal('reveal', dom.overlayBody.querySelector('.vg-single'));
    const tile = dom.overlayBody.querySelector('.vg-tile');
    const intro = dom.overlayBody.querySelector('[data-intro]');
    const isTop = result.rarity === 'SSR' || result.rarity === 'UR';
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      if (intro && intro.isConnected) intro.remove();
      if (tile) tile.classList.add('is-flipped');
      delete dom.overlay._skip;
      delete dom.overlay._expand;
      armRevealReady(staged ? REVEAL_FLIP_MS : 0);
      if (result.fragments > 0) audio.play('coin');
    };

    dom.overlay._skip = finish;
    dom.overlay._expand = finish;

    audio.play(GRADE_CUE[result.rarity] || 'clank');
    if (result.rarity === 'UR' || result.rarity === 'SSR') {
      vibrate(result.rarity === 'UR' ? [18, 40, 18, 40, 60] : [12, 30, 18]);
    } else if (result.rarity === 'SR') {
      vibrate(10);
    }

    if (!staged) {
      finish();
    } else {
      const timer = window.setTimeout(finish, INTRO_MS[result.rarity] || INTRO_MS.N);
      tenTimers.add(timer);
    }
    void isTop;
  }

  function openTenOverlay(results) {
    const sorted = core.sortForDisplay(results);
    lastResults = results;
    resetRevealGuard();
    hideToast();
    const best = core.bestRarity(results);
    const staged = !reduced;
    dom.overlayBody.innerHTML = `
      ${staged ? introMarkup(best) : ''}
      <div class="vg-ten" data-rarity="${best}" tabindex="-1">
        <div class="vg-ten-head">
          <b>十连开盒</b>
          <span class="vg-ten-count">逐张翻开 · 随时可全部展开</span>
        </div>
        <div class="vg-ten-grid" data-grid>
          ${sorted.map((r, i) => cardTileMarkup(r, i)).join('')}
        </div>
        <div class="vg-ten-strip" data-strip aria-hidden="true">
          ${sorted.map((r) => `<i data-rarity="${r.rarity}"></i>`).join('')}
        </div>
        <div class="vg-ten-summary" data-summary hidden>
          <span>NEW <b data-s-new>0</b></span>
          <span>碎片 <b data-s-frag>0</b></span>
          <span>最高 <b data-s-top>N</b></span>
        </div>
        <div class="vg-overlay-actions">
          <button type="button" class="vg-btn vg-btn--ghost" data-act="expand">全部展开</button>
          <button type="button" class="vg-btn vg-btn--main" data-act="close">收下</button>
        </div>
      </div>
    `;
    dom.overlay.dataset.kind = 'ten';
    openModal('reveal', dom.overlayBody.querySelector('.vg-ten'));

    const tiles = Array.from(dom.overlayBody.querySelectorAll('.vg-tile'));
    const strip = Array.from(dom.overlayBody.querySelectorAll('.vg-ten-strip i'));
    const summary = dom.overlayBody.querySelector('[data-summary]');
    const ten = dom.overlayBody.querySelector('.vg-ten');
    const headCount = dom.overlayBody.querySelector('.vg-ten-count');
    const expandBtn = dom.overlayBody.querySelector('[data-act="expand"]');
    const order = sorted;
    let index = 0;

    stage.pop(4, best);
    audio.play(GRADE_CUE[best] || 'clank');
    if (best === 'SSR' || best === 'UR') {
      stage.beam(best);
      stage.screenShake(best === 'UR' ? 420 : 280);
      vibrate(best === 'UR' ? [18, 40, 18, 40, 60] : [10, 26, 16]);
    }

    function removeIntro() {
      const introEl = dom.overlayBody.querySelector('[data-intro]');
      if (introEl) introEl.remove();
    }

    function showSummary() {
      const info = core.summarize(results);
      const firstSummary = summary.hidden;
      removeIntro();
      summary.hidden = false;
      summary.querySelector('[data-s-new]').textContent = String(info.isNew);
      summary.querySelector('[data-s-frag]').textContent = String(info.fragments);
      summary.querySelector('[data-s-top]').textContent = best;
      ten.classList.add('is-summary');
      expandBtn.hidden = true;
      headCount.textContent = `共 ${results.length} 张`;
      tiles.forEach((tile) => tile.classList.add('is-flipped'));
      strip.forEach((dot) => { dot.classList.add('is-on'); });
      setStageState('idle');
      if (ten) ten.focus({ preventScroll: true });
      if (firstSummary) armRevealReady(reduced ? 0 : REVEAL_FLIP_MS);
    }

    function next() {
      if (index >= tiles.length) { showSummary(); return; }
      const i = index;
      const result = order[i];
      tiles[i].classList.add('is-flipped');
      strip[i].classList.add('is-on');
      index += 1;
      headCount.textContent = `${index}/${results.length} 张`;
      if (reduced) { next(); return; }
      if (result.rarity === 'SSR' || result.rarity === 'UR') {
        stage.beam(result.rarity);
        stage.screenShake(result.rarity === 'UR' ? 420 : 280);
        audio.play(GRADE_CUE[result.rarity]);
        vibrate(result.rarity === 'UR' ? [18, 40, 18, 40, 60] : [10, 26, 16]);
      } else if (result.rarity === 'SR') {
        audio.play('sr');
      } else {
        audio.play('flip');
      }
      const gap = REVEAL_TEN[result.rarity] || 150;
      tenSeq = window.setTimeout(next, gap);
      tenTimers.add(tenSeq);
    }

    dom.overlay._expand = () => {
      clearTenTimers();
      showSummary();
      audio.play('click');
    };
    dom.overlay._skip = dom.overlay._expand;

    if (reduced) {
      showSummary();
    } else {
      tenSeq = window.setTimeout(() => { removeIntro(); next(); }, (INTRO_MS[best] || INTRO_MS.N) + 120);
      tenTimers.add(tenSeq);
    }
  }

  function introPlaying() {
    return Boolean(dom.overlayBody.querySelector('[data-intro]'));
  }

  function skipIntroIfPlaying() {
    if (!introPlaying()) return false;
    if (dom.overlay._skip) dom.overlay._skip();
    else if (dom.overlay._expand) dom.overlay._expand();
    return true;
  }

  function resetRevealGuard() {
    revealReady = false;
    if (revealGuardTimer) {
      window.clearTimeout(revealGuardTimer);
      revealGuardTimer = 0;
    }
  }

  function armRevealReady(delay) {
    if (revealGuardTimer) {
      window.clearTimeout(revealGuardTimer);
      revealGuardTimer = 0;
    }
    revealReady = false;
    if (!delay) {
      revealReady = true;
      return;
    }
    revealGuardTimer = window.setTimeout(() => {
      revealGuardTimer = 0;
      revealReady = true;
    }, delay);
  }

  /** 出货结果是否已完整显示：单抽已翻面；十连已出统计且十张全部翻开，并等翻牌过渡结束 */
  function revealFullyShown() {
    if (!revealReady) return false;
    const kind = dom.overlay.dataset.kind;
    if (kind === 'single') {
      const tile = dom.overlayBody.querySelector('.vg-single .vg-tile');
      return Boolean(tile && tile.classList.contains('is-flipped'));
    }
    if (kind === 'ten') {
      const summary = dom.overlayBody.querySelector('[data-summary]');
      const tiles = Array.from(dom.overlayBody.querySelectorAll('.vg-ten-grid .vg-tile'));
      return Boolean(summary && !summary.hidden && tiles.length > 0 && tiles.every((tile) => tile.classList.contains('is-flipped')));
    }
    return false;
  }

  /** 点空白 / Esc：开桶中只跳动画，逐张翻开或翻面未结束时吞掉，全部展示完才允许关闭 */
  function handleRevealDismiss() {
    if (introPlaying()) {
      skipIntroIfPlaying();
      return;
    }
    if (revealFullyShown()) closeOverlay();
  }

  function closeOverlay() {
    clearTenTimers();
    resetRevealGuard();
    closeModal('reveal');
    dom.overlayBody.innerHTML = '';
    delete dom.overlay.dataset.kind;
    delete dom.overlay._expand;
    delete dom.overlay._skip;
    busy = false;
    badge(DEFAULT_BADGE);
    setStageState('idle');
  }

  /* --------------------------------------------------------------- 抽卡入口 */

  function afterDraw(nextState, results) {
    setState(nextState);
    const best = core.bestRarity(results);
    const info = core.summarize(results);

    if (!reduced && results.length > 1 && best !== 'SSR' && best !== 'UR') stage.pop(3, best);

    if (info.isNew > 0) {
      window.setTimeout(() => toast(`新垃圾入库 ${info.isNew} 张`, 'good'), 360);
    }
    maybeSupport();
  }

  function maybeSupport() {
    if (supportSessionShown) return;
    if (!core.shouldShowSupport(state)) return;
    supportSessionShown = true;
    setState(core.markSupportSeen(state));
    window.setTimeout(showSupport, 900);
  }

  function onSupportOutside(event) {
    if (dom.support.hidden) return;
    if (event.target instanceof Node && dom.support.contains(event.target)) return;
    closeSupport();
  }

  function closeSupport() {
    document.removeEventListener('pointerdown', onSupportOutside, true);
    if (dom.support.hidden) return;
    dom.support.hidden = true;
    dom.support.className = 'vg-support';
    dom.support.innerHTML = '';
  }

  function showSupport() {
    audio.play('support');
    dom.support.hidden = false;
    dom.support.className = 'vg-support is-open';
    dom.support.innerHTML = `
      <div class="vg-support-card" role="dialog" aria-label="客服提示">
        <div class="vg-support-head">
          <span class="vg-support-avatar" aria-hidden="true">7×24</span>
          <b>赛博客服 · 小垃圾</b>
        </div>
        <p>${core.supportLine(state)}</p>
        <p class="vg-support-fine">本客服无内部通道、无隐藏概率、无付费按钮，仅提供情绪价值。</p>
        <button type="button" class="vg-btn vg-btn--ghost" data-act="support-close">知道了</button>
      </div>
    `;
    document.addEventListener('pointerdown', onSupportOutside, true);
  }

  function drawOne(forced) {
    if (busy) return;
    busy = true;
    audio.unlock();
    const { nextState, result } = core.drawOne(state, Math.random, forced ? { forceRarity: forced } : {});
    const isTop = result.rarity === 'SSR' || result.rarity === 'UR';
    const staged = !reduced;

    // 舞台侧：垃圾桶状态机 charge → open / shock（分级光柱、震屏、纸屑）
    if (staged) {
      setStageState('charge', result.rarity === 'SSR' || result.rarity === 'UR' ? 420 : 220);
      stage.pop(isTop ? 4 : 2, result.rarity);
      if (result.rarity === 'SR') stage.burst(result.rarity);
      if (isTop) {
        stage.beam(result.rarity);
        stage.screenShake(result.rarity === 'UR' ? 420 : 300);
      }
      badge(result.rarity === 'UR'
        ? '虚空隐藏款出现 · 别声张'
        : result.rarity === 'SSR'
          ? '离谱大奖出货 · 今天手气不错'
          : result.rarity === 'SR' ? '有点东西出货 · 继续上分'
            : result.isNew ? '新垃圾入库 · 图鉴 +1' : '又是它 · 碎片 +' + result.fragments);
    }
    afterDraw(nextState, [result]);
    openSingleOverlay(result, { staged });
  }

  function drawTen() {
    if (busy) return;
    busy = true;
    audio.unlock();
    const { nextState, results } = core.drawTen(state, Math.random);
    const best = core.bestRarity(results);
    const staged = !reduced;
    if (staged) {
      setStageState(best === 'UR' || best === 'SSR' ? 'shock' : 'charge', best === 'UR' || best === 'SSR' ? 620 : 300);
      badge(`十连开盒 · 最高 ${best}`);
    }
    afterDraw(nextState, results);
    openTenOverlay(results);
  }

  /* --------------------------------------------------------------- 图鉴 */

  function openPanel(kind) {
    const known = ['codex', 'shop', 'rates', 'stats'].includes(kind) ? kind : 'stats';
    dom.panel.dataset.kind = known;
    if (known === 'codex') renderCodex();
    else if (known === 'shop') renderShop();
    else if (known === 'rates') renderRates();
    else renderStats();
    openModal('panel', dom.panelCard);
  }

  function closePanel() {
    if (dom.panel.hidden) return;
    closeModal('panel');
    dom.panelCard.innerHTML = '';
    delete dom.panel.dataset.kind;
  }

  function panelShell(title, sub, body, actions = '') {
    dom.panelCard.setAttribute('aria-label', title);
    dom.panelCard.innerHTML = `
      <div class="vg-panel-head">
        <div class="vg-panel-head-text">
          <span class="vg-panel-tag" aria-hidden="true">VOID_OS // ${title}</span>
          <b class="vg-panel-title">${title}</b>
          <span class="vg-panel-sub">${sub}</span>
        </div>
        <button type="button" class="vg-close" data-act="panel-close" aria-label="关闭">[X]</button>
      </div>
      <div class="vg-panel-body">${body}</div>
      ${actions ? `<div class="vg-panel-actions">${actions}</div>` : ''}
    `;
  }

  /* --------------------------------------------------------- 重置存档确认 */

  function openConfirm() {
    dom.confirmCard.innerHTML = `
      <div class="vg-panel-head">
        <div class="vg-panel-head-text">
          <span class="vg-panel-tag" aria-hidden="true">VOID_OS // SYSTEM_WARN</span>
          <b class="vg-panel-title">重置存档</b>
          <span class="vg-panel-sub">二次确认 · 不可撤销</span>
        </div>
        <button type="button" class="vg-close" data-act="reset-cancel" aria-label="取消重置">[X]</button>
      </div>
      <div class="vg-panel-body">
        <p class="vg-confirm-text">确定要清空本机存档吗？图鉴、抽数、保底进度、碎片、皮肤与称号都会归零，回到全新开局，无法恢复。</p>
      </div>
      <div class="vg-panel-actions">
        <button type="button" class="vg-btn vg-btn--ghost" data-act="reset-cancel">再想想</button>
        <button type="button" class="vg-btn vg-btn--main" data-act="reset-confirm">确认重置</button>
      </div>
    `;
    openModal('confirm', dom.confirmCard);
  }

  function closeConfirm() {
    if (dom.confirm.hidden) return;
    closeModal('confirm');
    dom.confirmCard.innerHTML = '';
  }

  function resetSave() {
    try { localStorage.removeItem(core.STORAGE_KEY); } catch (e) { /* 存储被禁用时只重置内存 */ }
    clearTenTimers();
    supportSessionShown = false;
    statShare = null;
    busy = false;
    closeConfirm();
    closePanel();
    setState(core.createDefaultState());
    badge(DEFAULT_BADGE);
    setStageState('idle');
    audio.play('reset');
    toast('存档已重置，回到全新开局', 'good');
  }

  function pxSegs(total, lit, cls = '') {
    const cells = Math.max(1, Math.round(total));
    const on = Math.max(0, Math.min(cells, Math.round(lit)));
    let out = '';
    for (let i = 0; i < cells; i += 1) out += `<i${i < on ? ' class="is-on"' : ''}></i>`;
    return `<span class="vg-px-segs ${cls}">${out}</span>`;
  }

  let codexTab = 'ALL';

  function renderCodex() {
    const progress = core.codexProgress(state);
    const tabs = [
      `<button type="button" class="vg-tab${codexTab === 'ALL' ? ' is-on' : ''}" data-codex-tab="ALL" data-rarity="ALL" aria-pressed="${codexTab === 'ALL'}">全部</button>`
    ].concat(core.RARITY_ORDER.map((r) => (
      `<button type="button" class="vg-tab${codexTab === r ? ' is-on' : ''}" data-codex-tab="${r}" data-rarity="${r}" aria-pressed="${codexTab === r}">${r}</button>`
    ))).join('');

    const groups = core.RARITY_ORDER.map((rarity) => {
      const cards = core.POOL_BY_RARITY[rarity].map((card) => {
        const count = state.owned[card.id] || 0;
        const owned = count > 0;
        return `
          <button type="button" class="vg-codex-item ${owned ? 'is-owned' : 'is-locked'}"
            data-card="${card.id}" data-rarity="${rarity}" aria-label="${owned ? card.name : '未解锁'}">
            <span class="vg-codex-art">${owned ? cardArt(card.id) : questionArt()}</span>
            <span class="vg-codex-name">${owned ? card.name : '未解锁'}</span>
            <span class="vg-codex-count">${owned ? `×${count}` : '—'}</span>
          </button>
        `;
      }).join('');
      const info = progress.byRarity[rarity];
      const hidden = codexTab !== 'ALL' && codexTab !== rarity;
      return `
        <section class="vg-codex-group" data-rarity="${rarity}"${hidden ? ' hidden' : ''}>
          <h4 class="vg-codex-h"><i aria-hidden="true">▚</i>${rarity} · ${core.RARITIES[rarity].label}<em>${info.own}/${info.total}</em></h4>
          <div class="vg-codex-grid">${cards}</div>
        </section>
      `;
    }).join('');

    const body = `
      <div class="vg-codex-top">
        <div class="vg-codex-bar">
          <span class="vg-codex-bar-label">图鉴收集进度</span>
          ${pxSegs(16, (progress.owned / progress.total) * 16, 'is-codex')}
          <em>${progress.owned}/${progress.total}</em>
        </div>
        <div class="vg-tabs" role="group" aria-label="按稀有度筛选">${tabs}</div>
      </div>
      ${groups}
    `;
    panelShell('图鉴', `${progress.owned}/${progress.total} 已收集 · 重复卡自动转碎片`, body, `
      <button type="button" class="vg-btn vg-btn--ghost vg-btn--danger" data-act="reset-open">重置存档</button>
      <button type="button" class="vg-btn vg-btn--ghost" data-act="panel-close">关闭</button>
    `);
  }

  function renderShop() {
    const cardItems = ['SR', 'SSR'].map((rarity) => {
      const pool = core.ownedRarityOptions(state, rarity);
      const item = core.SHOP_ITEMS.find((s) => s.kind === 'card' && s.rarity === rarity);
      const options = pool.map((card) => `
        <button type="button" class="vg-pick" data-pick="${card.id}" data-rarity="${rarity}">
          <span class="vg-pick-art">${cardArt(card.id)}</span>
          <span class="vg-pick-name">${card.name}</span>
        </button>
      `).join('');
      return `
        <section class="vg-shop-row" data-rarity="${rarity}">
          <div class="vg-shop-info">
            <b><span class="vg-shop-rar" data-rarity="${rarity}">${rarity}</span>${item.name}</b>
            <span>${item.desc}</span>
            <em class="vg-cost ${state.fragments >= item.cost ? 'is-ok' : ''}">${item.cost} 碎片</em>
          </div>
          <div class="vg-shelf">
            <span class="vg-shelf-tag" aria-hidden="true">SHELF_${rarity}</span>
            <div class="vg-pick-list">
              ${pool.length ? options : '<p class="vg-empty">这一档已经全收齐了。</p>'}
            </div>
          </div>
        </section>
      `;
    }).join('');

    const cosmetics = core.SHOP_ITEMS.filter((s) => s.kind !== 'card').map((item) => {
      const owned = item.kind === 'skin'
        ? state.cosmetics.skins.includes('gold')
        : state.cosmetics.titles.includes('scavenger');
      const equipped = item.kind === 'skin'
        ? state.cosmetics.equippedSkin === 'gold'
        : state.cosmetics.equippedTitle === 'scavenger';
      let action;
      if (!owned) {
        action = `<button type="button" class="vg-btn vg-btn--main" data-buy="${item.id}" ${state.fragments >= item.cost ? '' : 'disabled'}>兑换</button>`;
      } else if (item.kind === 'skin') {
        action = equipped
          ? `<button type="button" class="vg-btn vg-btn--ghost" data-equip="default">换回原色</button>`
          : `<button type="button" class="vg-btn vg-btn--main" data-equip="gold">装配</button>`;
      } else {
        action = equipped
          ? `<button type="button" class="vg-btn vg-btn--ghost" data-equip-title="">卸下称号</button>`
          : `<button type="button" class="vg-btn vg-btn--main" data-equip-title="scavenger">装备称号</button>`;
      }
      const goldPreview = item.kind === 'skin'
        ? `<span class="vg-gold-bin" aria-hidden="true">${binSVG({ gold: true, className: 'vg-gold-bin-svg' })}</span>`
        : '';
      return `
        <section class="vg-shop-row vg-shop-row--cos" data-kind="${item.kind}">
          <div class="vg-shop-info">
            ${goldPreview}
            <div class="vg-shop-info-text">
              <b>${item.name}</b>
              <span>${item.desc}</span>
              <em class="vg-cost ${owned ? 'is-owned' : state.fragments >= item.cost ? 'is-ok' : ''}">${owned ? '已拥有' : `${item.cost} 碎片`}</em>
            </div>
          </div>
          <div class="vg-shop-act">${action}</div>
        </section>
      `;
    }).join('');

    const body = `
      <div class="vg-vend-top">
        <div class="vg-coin-slot">
          <span class="vg-coin-slot-icon" aria-hidden="true">${pixelIcon('coin')}</span>
          <span class="vg-coin-slot-label">INSERT_COIN // 废料碎片</span>
          <b class="vg-coin-slot-num">${fmt(state.fragments)}</b>
        </div>
        <span class="vg-vend-note">只认碎片，不认钱</span>
      </div>
      ${cardItems}${cosmetics}
    `;
    panelShell('回收商店', `当前碎片 ${fmt(state.fragments)} · 像素自动售货机`, body,
      '<button type="button" class="vg-btn vg-btn--ghost" data-act="panel-close">关闭</button>');
  }

  function renderRates() {
    const rows = core.RARITY_ORDER.map((rarity) => {
      const p = core.RARITIES[rarity].p;
      const lit = Math.max(1, Math.round(p * 25));
      return `
        <div class="vg-rate-row" data-rarity="${rarity}">
          <span class="vg-rate-key" data-rarity="${rarity}">${rarity}</span>
          <span class="vg-rate-label">${core.RARITIES[rarity].label}</span>
          <span class="vg-rate-bar" aria-hidden="true">${Array.from({ length: 25 }, (_, i) => `<i${i < lit ? ' class="is-on"' : ''}></i>`).join('')}</span>
          <b class="vg-rate-p">${pct(p)}</b>
        </div>
      `;
    }).join('');
    panelShell('概率公示', '与实现同源 · 像素概率数据库', `
      <div class="vg-rate-db">
        <p class="vg-term-row">&gt; DB: PROBABILITY_TABLE.BIN  &gt; POOL: ${core.TOTAL_CARDS} CARDS</p>
        <div class="vg-rate-table">${rows}</div>
      </div>
      <div class="vg-term-box">
        <p class="vg-term-row">&gt; RULES:</p>
        <ul class="vg-rules">
          <li>单抽与十连共用同一套概率表。</li>
          <li>十连第 10 抽若前 9 抽没有 SR 及以上，强制从 SR / SSR / UR 里按权重 8.9 : 1 : 0.1 抽出。</li>
          <li>连续 ${core.HARD_PITY} 抽没有 SSR / UR，第 ${core.HARD_PITY} 抽直接给 SSR，优先级高于十连保底；出 SSR / UR 后计数清零。</li>
          <li>重复卡自动折算碎片：N 2 / R 5 / SR 15 / SSR 60 / UR 120。</li>
          <li>卡池共 ${core.TOTAL_CARDS} 张，其中 ${core.POOL_BY_RARITY.UR.length} 张 0.1% 隐藏款。</li>
        </ul>
      </div>
      <p class="vg-rules-note">[WARN] 本页仅为本地模拟娱乐，不含真实充值、抽奖或任何交易行为。</p>
    `, '<button type="button" class="vg-btn vg-btn--ghost" data-act="panel-close">关闭</button>');
  }

  function renderStats() {
    const s = core.statsSummary(state);
    const byRarity = core.RARITY_ORDER.map((rarity) => `
      <span class="vg-stat-cell" data-rarity="${rarity}"><b>${s.byRarity[rarity]}</b><em>${rarity}</em></span>
    `).join('');
    const body = `
      <div class="vg-stat-hero">
        <div class="vg-stat-seal">
          <span class="vg-stat-seal-tag" aria-hidden="true">TITLE //</span>
          <span class="vg-stat-title">${s.title.label}</span>
        </div>
        <div class="vg-stat-rows">
          <p class="vg-term-row">&gt; 总抽: <b>${s.draws}</b>  &gt; 出货率: <b>${pct(s.winRate)}</b></p>
          ${s.equippedTitle ? `<p class="vg-term-row">&gt; 已装备称号: <b>${s.equippedTitle}</b></p>` : ''}
        </div>
      </div>
      <div class="vg-stat-grid">${byRarity}</div>
      <div class="vg-codex-bar vg-codex-bar--stat">
        <span class="vg-codex-bar-label">图鉴进度</span>
        ${pxSegs(16, (s.codex.owned / s.codex.total) * 16, 'is-codex')}
        <em>${s.codex.owned}/${s.codex.total}</em>
      </div>
      <ul class="vg-rules vg-rules--term">
        <li>总抽: ${s.draws} · 出货率: ${pct(s.winRate)}</li>
        <li>当前碎片: ${s.fragments}（累计产出 ${s.totalFragments}）</li>
        <li>距离硬保底: ${core.HARD_PITY - s.pity.current} 抽</li>
        <li>最长无货连胜: ${s.maxDryStreak} 抽</li>
      </ul>
    `;
    panelShell('战绩', '本地记录 · 重抽不清零', body, `
      <button type="button" class="vg-btn vg-btn--main" data-act="share">导出战绩卡</button>
      <button type="button" class="vg-btn vg-btn--ghost" data-act="panel-close">关闭</button>
    `);
    drawStatsCard();
  }

  /* --------------------------------------------------- 战绩卡（Canvas 导出） */

  function drawStatsCard() {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1260;
    const c = canvas.getContext('2d');
    const s = core.statsSummary(state);
    const W = canvas.width;
    const H = canvas.height;
    const MONO = '"Silkscreen","Press Start 2P","Courier New",monospace';
    const RAR_COLOR = { UR: '#FF3366', SSR: '#FFCC33', SR: '#C084FC', R: '#38BDF8', N: '#7A8494' };

    // 深黑绿像素底
    c.fillStyle = '#0B0F14';
    c.fillRect(0, 0, W, H);
    // 像素噪点（终端颗粒）
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const dots = ['#0E141B', '#121821', '#0A0E13', '#101720'];
    for (let y = 4; y < H - 4; y += 8) {
      for (let x = 4; x < W - 4; x += 8) {
        if (rnd() < 0.55) {
          c.fillStyle = dots[Math.floor(rnd() * dots.length)];
          c.fillRect(x + Math.floor(rnd() * 4), y + Math.floor(rnd() * 4), 2, 2);
        }
      }
    }
    // CRT 扫描线（1px / 4px）
    c.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < H; y += 4) c.fillRect(0, y, W, 1);

    // 8px 像素外框 + 切角 + 铆钉
    c.fillStyle = '#9BE564';
    c.fillRect(28, 28, W - 56, 8);
    c.fillRect(28, H - 36, W - 56, 8);
    c.fillRect(28, 28, 8, H - 56);
    c.fillRect(W - 36, 28, 8, H - 56);
    c.fillStyle = '#0B0F14';
    c.fillRect(28, 28, 8, 8);
    c.fillRect(W - 36, 28, 8, 8);
    c.fillRect(28, H - 36, 8, 8);
    c.fillRect(W - 36, H - 36, 8, 8);
    [[52, 52], [W - 60, 52], [52, H - 60], [W - 60, H - 60]].forEach(([x, y]) => {
      c.fillStyle = '#FFCC33';
      c.fillRect(x, y, 8, 8);
      c.fillStyle = '#B08A1E';
      c.fillRect(x + 5, y + 5, 3, 3);
    });
    c.strokeStyle = '#2A3646';
    c.lineWidth = 2;
    c.strokeRect(62, 62, W - 124, H - 124);

    // 终端标题栏
    c.fillStyle = '#121821';
    c.fillRect(64, 64, W - 128, 68);
    c.fillStyle = '#2A3646';
    c.fillRect(64, 132, W - 128, 2);
    c.fillStyle = '#9BE564';
    c.font = `700 30px ${MONO}`;
    c.textBaseline = 'alphabetic';
    c.fillText('VOID_GACHA.EXE // 赛博垃圾桶', 88, 108);
    c.fillStyle = '#7A8494';
    c.font = `400 18px ${MONO}`;
    c.fillText('STATS_CARD.BIN', W - 248, 106);

    // 像素称号印章
    c.font = `700 68px ${MONO}`;
    const titleW = Math.min(W - 260, Math.ceil(c.measureText(s.title.label).width));
    const boxX = 88;
    const boxY = 176;
    const boxW = Math.max(360, titleW + 88);
    const boxH = 140;
    c.fillStyle = '#121821';
    c.fillRect(boxX, boxY, boxW, boxH);
    c.fillStyle = '#000000';
    c.fillRect(boxX + 8, boxY + 8, boxW, boxH);
    c.fillStyle = '#121821';
    c.fillRect(boxX, boxY, boxW, boxH);
    c.strokeStyle = '#FF3366';
    c.lineWidth = 4;
    c.strokeRect(boxX + 2, boxY + 2, boxW - 4, boxH - 4);
    c.strokeStyle = '#A81F45';
    c.lineWidth = 2;
    c.strokeRect(boxX + 14, boxY + 14, boxW - 28, boxH - 28);
    c.fillStyle = '#000000';
    c.font = `700 64px ${MONO}`;
    c.fillText(s.title.label, boxX + 44 + 4, boxY + 92 + 4);
    c.fillStyle = '#E6F1D8';
    c.fillText(s.title.label, boxX + 44, boxY + 92);
    c.fillStyle = '#FF3366';
    c.font = `700 18px ${MONO}`;
    c.fillText('TITLE //', boxX + 22, boxY + 36);

    // 终端数据行
    c.fillStyle = '#9BE564';
    c.font = `700 26px ${MONO}`;
    c.fillText(`> 总抽: ${s.draws}   > 出货率: ${pct(s.winRate)}`, 88, 388);
    if (s.equippedTitle) {
      c.fillStyle = '#7A8494';
      c.font = `400 22px ${MONO}`;
      c.fillText(`> 已装备称号: ${s.equippedTitle}`, 88, 424);
    }
    // 像素分隔线
    c.fillStyle = '#2A3646';
    for (let x = 88; x < W - 88; x += 16) c.fillRect(x, 448, 8, 2);

    // 五档像素计数 + 分段像素条
    core.RARITY_ORDER.forEach((rarity, i) => {
      const y = 500 + i * 96;
      const color = RAR_COLOR[rarity] || '#7A8494';
      const label = core.RARITIES[rarity].label;
      const count = s.byRarity[rarity] || 0;
      // 稀有度计数牌
      c.fillStyle = color;
      c.fillRect(88, y - 34, 96, 48);
      c.fillStyle = '#0B0F14';
      c.fillRect(92, y - 30, 88, 40);
      c.fillStyle = '#121821';
      c.fillRect(94, y - 28, 84, 36);
      c.fillStyle = color;
      c.font = `700 24px ${MONO}`;
      c.fillText(rarity, 116, y - 2);
      // 名称与数量
      c.fillStyle = '#E6F1D8';
      c.font = `400 22px ${MONO}`;
      c.fillText(label, 204, y - 2);
      c.fillStyle = color;
      c.font = `700 34px ${MONO}`;
      const num = String(count);
      const numW = c.measureText(num).width;
      c.fillText(num, W - 100 - numW, y + 2);
      // 分段像素条（16 格）
      const share = s.draws ? count / s.draws : 0;
      const lit = share > 0 ? Math.max(1, Math.round(share * 16)) : 0;
      for (let k = 0; k < 16; k += 1) {
        c.fillStyle = k < lit ? color : '#1B2634';
        c.fillRect(204 + k * 34, y + 16, 28, 18);
        if (k < lit) {
          c.fillStyle = '#E6F1D8';
          c.fillRect(204 + k * 34, y + 16, 28, 2);
        }
      }
    });

    // 像素分隔线
    c.fillStyle = '#2A3646';
    for (let x = 88; x < W - 88; x += 16) c.fillRect(x, 992, 8, 2);

    // 终端底注
    c.fillStyle = '#9BE564';
    c.font = `400 22px ${MONO}`;
    c.fillText(`> 图鉴: ${s.codex.owned}/${s.codex.total}   > 累计碎片: ${s.totalFragments}`, 88, 1040);
    c.fillStyle = '#7A8494';
    c.fillText(`> 最长无货连胜: ${s.maxDryStreak} 抽`, 88, 1080);
    c.fillText(`> 生成于 ${new Date().toISOString().slice(0, 10)}`, 88, 1120);
    c.fillStyle = '#FF3366';
    c.fillText('> [WARN] 纯本地娱乐 · 不涉及任何真实消费', 88, 1160);

    // 右下角像素垃圾桶徽标
    const rows = binRows('closed');
    const pal = BIN_PALETTES.default;
    const k = 5;
    const bx = W - 196;
    const by = H - 216;
    c.fillStyle = '#000000';
    c.fillRect(bx - 6, by + 16 * k - 2, 16 * k + 12, 6);
    for (let y = 0; y < rows.length; y += 1) {
      const row = rows[y];
      for (let x = 0; x < row.length; x += 1) {
        const ch = row[x];
        if (ch === '.' || !pal[ch]) continue;
        c.fillStyle = pal[ch];
        c.fillRect(bx + x * k, by + y * k, k, k);
      }
    }

    statShare = canvas;
    return canvas;
  }

  function downloadStatsCard() {
    if (!statShare) drawStatsCard();
    if (!statShare) return false;
    try {
      const url = statShare.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = `void-gacha-stats-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast('战绩卡已导出', 'good');
      return true;
    } catch (e) {
      toast('导出失败，可换个浏览器试试', 'warn');
      return false;
    }
  }

  /* ---------------------------------------------------------------- 事件 */

  function handleClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const inLayer = Boolean(target.closest('.vg-layer'));
    // 有弹层开着时，底层页面一律不响应（真实触摸已被遮罩 / inert 拦住，这里再兜底程序化点击）
    if (!inLayer && modalStack.length) return;

    // 点遮罩空白：只关闭最上面的这一层，不穿透到后面
    const scrimEl = target.closest('[data-scrim]');
    const overlayBlank = target === dom.overlayBody;
    if (scrimEl || overlayBlank) {
      const modal = scrimEl ? scrimEl.closest('[data-modal]') : dom.overlay;
      const name = modal ? modal.dataset.modal : '';
      if (name === 'reveal') handleRevealDismiss();
      else if (name === 'panel') closePanel();
      else if (name === 'detail') closeDetail();
      else if (name === 'confirm') closeConfirm();
      return;
    }

    const actEl = target.closest('[data-act]');
    const pickEl = target.closest('[data-pick]');
    const buyEl = target.closest('[data-buy]');
    const equipEl = target.closest('[data-equip]');
    const equipTitleEl = target.closest('[data-equip-title]');
    const tileEl = target.closest('.vg-tile');
    const codexEl = target.closest('.vg-codex-item');
    const tabEl = target.closest('[data-codex-tab]');

    if (tabEl) {
      codexTab = tabEl.dataset.codexTab || 'ALL';
      audio.play('click');
      Array.from(dom.panelCard.querySelectorAll('.vg-codex-group')).forEach((group) => {
        group.hidden = codexTab !== 'ALL' && group.dataset.rarity !== codexTab;
      });
      Array.from(dom.panelCard.querySelectorAll('[data-codex-tab]')).forEach((btn) => {
        const on = btn.dataset.codexTab === codexTab;
        btn.classList.toggle('is-on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      const body = dom.panelCard.querySelector('.vg-panel-body');
      if (body) body.scrollTop = 0;
      return;
    }

    if (pickEl) {
      const res = core.exchangeCard(state, pickEl.dataset.pick);
      if (!res.ok) {
        audio.play('deny');
        toast(res.reason === 'poor' ? '碎片不够，先抽几发再说' : '这个换不了', 'warn');
        return;
      }
      audio.play('coin');
      setState(res.state);
      toast(`已兑换「${res.card.name}」`, 'good');
      renderShop();
      return;
    }

    if (buyEl) {
      const res = core.buyCosmetic(state, buyEl.dataset.buy);
      if (!res.ok) {
        audio.play('deny');
        toast(res.reason === 'owned' ? '已经拥有了' : res.reason === 'poor' ? '碎片不够' : '买不了', 'warn');
        return;
      }
      audio.play('sr');
      setState(res.state);
      toast(`已兑换「${res.item.name}」`, 'good');
      renderShop();
      return;
    }

    if (equipEl) {
      setState(core.equipCosmetic(state, { skin: equipEl.dataset.equip }));
      audio.play('click');
      renderShop();
      return;
    }

    if (equipTitleEl) {
      setState(core.equipCosmetic(state, { title: equipTitleEl.dataset.equipTitle }));
      audio.play('click');
      renderShop();
      return;
    }

    if (codexEl) {
      const card = core.CARD_BY_ID[codexEl.dataset.card];
      const count = state.owned[card.id] || 0;
      if (!count) { toast('还没抽到，先去垃圾桶里翻翻', 'warn'); return; }
      openCardDetail(card, count);
      return;
    }

    if (tileEl && dom.overlay.contains(tileEl) && tileEl.classList.contains('is-flipped')) {
      const card = core.CARD_BY_ID[tileEl.dataset.card];
      if (card) openCardDetail(card, state.owned[card.id] || 0);
      return;
    }

    if (!actEl) return;
    const act = actEl.dataset.act;

    switch (act) {
      case 'draw1':
        drawOne();
        break;
      case 'draw10':
        drawTen();
        break;
      case 'again':
        closeOverlay();
        drawOne();
        break;
      case 'expand':
        if (dom.overlay._expand) dom.overlay._expand();
        break;
      case 'skip':
        audio.play('click');
        if (dom.overlay._skip) dom.overlay._skip();
        else if (dom.overlay._expand) dom.overlay._expand();
        break;
      case 'close':
        closeOverlay();
        break;
      case 'codex':
        audio.play('click');
        openPanel('codex');
        break;
      case 'shop':
        audio.play('click');
        openPanel('shop');
        break;
      case 'rates':
        audio.play('click');
        openPanel('rates');
        break;
      case 'stats':
        audio.play('click');
        openPanel('stats');
        break;
      case 'share':
        downloadStatsCard();
        break;
      case 'panel-close':
        audio.play('click');
        closePanel();
        break;
      case 'sound':
        setState({ ...state, settings: { ...state.settings, sound: !state.settings.sound } });
        audio.setMuted(!state.settings.sound);
        if (state.settings.sound) audio.play('click');
        break;
      case 'support-close':
        closeSupport();
        break;
      case 'detail-close':
        closeDetail();
        break;
      case 'reset-open':
        audio.play('click');
        openConfirm();
        break;
      case 'reset-cancel':
        audio.play('click');
        closeConfirm();
        break;
      case 'reset-confirm':
        resetSave();
        break;
      default:
        break;
    }
  }

  shell.addEventListener('click', handleClick);
  cleanupFns.push(() => shell.removeEventListener('click', handleClick));
  layer.addEventListener('click', handleClick);
  cleanupFns.push(() => layer.removeEventListener('click', handleClick));

  /* --------------------------------------------------------------- 卡片详情 */

  function openCardDetail(card, count) {
    const rarityMeta = core.RARITIES[card.rarity];
    dom.detailCard.dataset.rarity = card.rarity;
    dom.detailCard.setAttribute('aria-label', card.name);
    dom.detailCard.innerHTML = `
      <div class="vg-detail-art">${cardArt(card.id)}</div>
      <b class="vg-detail-name">${card.name}</b>
      <span class="vg-rar-tag" data-rarity="${card.rarity}">${card.rarity} · ${rarityMeta.label}</span>
      <p class="vg-detail-flavor">${card.flavor}</p>
      <p class="vg-detail-count">拥有 ${count} 张 · 重复折算 ${rarityMeta.fragments} 碎片/张</p>
      <button type="button" class="vg-btn vg-btn--ghost" data-act="detail-close">关闭</button>
    `;
    audio.play('click');
    openModal('detail', dom.detailCard);
  }

  function closeDetail() {
    if (dom.detail.hidden) return;
    closeModal('detail');
    dom.detailCard.innerHTML = '';
  }

  /* --------------------------------------------------------------- 键盘 */

  const onKey = (event) => {
    if (event.key === 'Escape') {
      if (closeTopModal()) return;
      if (!dom.support.hidden) closeSupport();
      return;
    }
    if (event.key === 'Tab') trapTab(event);
  };
  document.addEventListener('keydown', onKey);
  cleanupFns.push(() => document.removeEventListener('keydown', onKey));

  /* --------------------------------------------------------------- 对外接口 */

  root.__voidGacha = {
    getState: () => JSON.parse(JSON.stringify(state)),
    drawOne: (rarity) => { drawOne(rarity); return true; },
    drawTen: () => { drawTen(); return true; },
    close: () => closeOverlay(),
    openPanel,
    closePanel,
    openConfirm,
    closeConfirm,
    activeModal: () => modalStack[modalStack.length - 1] || null,
    statsCardDataUrl: () => (drawStatsCard() || statShare)?.toDataURL('image/png') || '',
    supportVisible: () => dom.support.hidden === false,
    reduced,
    async whenIdle(timeout = 4000) {
      const started = Date.now();
      while (busy && Date.now() - started < timeout) {
        await new Promise((resolve) => window.setTimeout(resolve, 60));
      }
      return !busy;
    }
  };

  setState(state, { persist: false });
  badge(DEFAULT_BADGE);
  setStageState('idle');

  /* --------------------------------------------------------------- cleanup */

  return function cleanup() {
    if (destroyed) return;
    destroyed = true;
    document.documentElement.classList.remove('vg-pixel-skin');
    clearTenTimers();
    window.clearTimeout(toastTimer);
    closeSupport();
    // 路由离开时如果还有弹层开着：先逐层收起、解除滚动锁与 inert，再拆节点，避免把整页卡死
    modalStack.slice().forEach((name) => {
      if (name === 'reveal') closeOverlay();
      else if (name === 'panel') closePanel();
      else if (name === 'detail') closeDetail();
      else if (name === 'confirm') closeConfirm();
    });
    unlockPage();
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('keydown', onKey);
    if (ro) ro.disconnect();
    cleanupFns.forEach((fn) => { try { fn(); } catch (e) {} });
    cleanupFns = [];
    stage?.dispose();
    stage = null;
    audio.dispose();
    delete root.__voidGacha;
    root.innerHTML = '';
    layer.remove();
  };
}

/* 供外部（测试 / 助手）复用的纯逻辑再导出 */
export { core as logic };
export const __test__ = { REVEAL_SINGLE, REVEAL_TEN, INTRO_MS, prefersReducedMotion, pityVisual };
