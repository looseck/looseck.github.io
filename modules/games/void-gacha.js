/**
 * 赛博垃圾桶 VOID_GACHA.EXE — 游戏模块（第 10 款）
 * 结构：HUD → Canvas 舞台 → 单抽 / 十连 → 图鉴 → 回收商店 → 战绩卡
 * 全部本地运行：无网络请求、无充值、无外链。
 */
import * as core from './void-gacha-core.js';
import { cardArt, BIN_MARKUP } from './void-gacha-art.js';
import { createStage } from './void-gacha-render.js';
import { createAudio } from './void-gacha-audio.js';

export const id = 'void-gacha';
export const title = '赛博垃圾桶';
export const status = 'available';

const REVEAL_SINGLE = { N: 200, R: 220, SR: 380, SSR: 760, UR: 900 };
const REVEAL_TEN = { N: 150, R: 170, SR: 300, SSR: 620, UR: 780 };

function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    return false;
  }
}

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
  let lastResults = [];
  let supportSessionShown = false;
  let toastTimer = 0;
  let statShare = null;

  root.innerHTML = `
    <div class="vg-root" data-skin="${state.cosmetics.equippedSkin}">
      <div class="vg-hud">
        <div class="vg-brand">
          <span class="vg-brand-main">VOID_GACHA.EXE</span>
          <span class="vg-brand-sub">// 赛博垃圾桶</span>
        </div>
        <div class="vg-hud-meta">
          <span class="vg-chip vg-chip--frag" title="废料碎片">
            <i class="vg-chip-dot" aria-hidden="true"></i><b data-frag>0</b><em>碎片</em>
          </span>
          <span class="vg-chip vg-chip--pity" title="距离硬保底还剩的抽数">
            <b data-pity>0</b><em>/80 保底</em>
          </span>
        </div>
        <div class="vg-hud-actions">
          <button type="button" class="vg-ghost" data-act="codex">图鉴</button>
          <button type="button" class="vg-ghost" data-act="shop">商店</button>
          <button type="button" class="vg-ghost vg-ghost--icon" data-act="sound" aria-label="音效开关" title="音效开关">♪</button>
        </div>
      </div>

      <div class="vg-stage" data-reduced="${reduced ? '1' : '0'}">
        <canvas class="vg-canvas" width="520" height="260" aria-hidden="true"></canvas>
        <div class="vg-stage-badge" data-badge>待机 · 垃圾桶正在打盹</div>
        <div class="vg-support" data-support hidden></div>
      </div>

      <div class="vg-controls">
        <button type="button" class="vg-draw vg-draw--one" data-act="draw1">
          <span class="vg-draw-name">单抽</span>
          <span class="vg-draw-note">免费 · 立即开盒</span>
        </button>
        <button type="button" class="vg-draw vg-draw--ten" data-act="draw10">
          <span class="vg-draw-name">十连</span>
          <span class="vg-draw-note">第 10 抽必出 SR+</span>
        </button>
      </div>

      <div class="vg-foot">
        <button type="button" class="vg-foot-link" data-act="rates">概率公示</button>
        <span class="vg-foot-sep" aria-hidden="true">·</span>
        <button type="button" class="vg-foot-link" data-act="stats">战绩</button>
        <span class="vg-foot-sep" aria-hidden="true">·</span>
        <span class="vg-foot-note">纯本地娱乐模拟器，不涉及任何真实付费</span>
      </div>
    </div>
  `;

  const shell = root.querySelector('.vg-root');
  dom.root = shell;
  dom.canvas = shell.querySelector('.vg-canvas');
  dom.stage = shell.querySelector('.vg-stage');
  dom.badge = shell.querySelector('[data-badge]');
  dom.support = shell.querySelector('[data-support]');
  dom.frag = shell.querySelector('[data-frag]');
  dom.pity = shell.querySelector('[data-pity]');
  dom.sound = shell.querySelector('[data-act="sound"]');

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
    dom.pity.textContent = String(core.HARD_PITY - state.pitySsr);
    dom.sound.setAttribute('aria-pressed', state.settings.sound ? 'true' : 'false');
    dom.sound.classList.toggle('is-off', !state.settings.sound);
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
    if (name === 'reveal') closeOverlay();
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

  function openSingleOverlay(result, options2 = {}) {
    const staged = options2.staged === true;
    hideToast();
    dom.overlayBody.innerHTML = `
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
    const isTop = result.rarity === 'SSR' || result.rarity === 'UR';
    const delay = reduced ? 0 : isTop ? 60 : REVEAL_SINGLE[result.rarity] || 240;
    const flipTimer = window.setTimeout(() => tile && tile.classList.add('is-flipped'), delay);
    tenTimers.add(flipTimer);
    if (!staged) {
      audio.play('pop');
      if (isTop) {
        stage.beam(result.rarity);
        stage.screenShake(result.rarity === 'UR' ? 420 : 300);
        audio.play(result.rarity === 'UR' ? 'ur' : 'ssr');
        vibrate(result.rarity === 'UR' ? [18, 40, 18, 40, 60] : [12, 30, 18]);
      } else if (result.rarity === 'SR') {
        audio.play('sr');
        vibrate(10);
      }
    }
    if (result.fragments > 0) {
      const coinTimer = window.setTimeout(() => audio.play('coin'), 260);
      tenTimers.add(coinTimer);
    }
  }

  function openTenOverlay(results) {
    const sorted = core.sortForDisplay(results);
    lastResults = results;
    hideToast();
    dom.overlayBody.innerHTML = `
      <div class="vg-ten" data-rarity="${core.bestRarity(results)}" tabindex="-1">
        <div class="vg-ten-head">
          <b>十连开盒</b>
          <span class="vg-ten-count">逐张翻开 · 随时可全部展开</span>
        </div>
        <div class="vg-ten-grid" data-grid>
          ${results.map((r, i) => cardTileMarkup(r, i)).join('')}
        </div>
        <div class="vg-ten-strip" data-strip aria-hidden="true">
          ${results.map((r) => `<i data-rarity="${r.rarity}"></i>`).join('')}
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
    let index = 0;
    const shown = [];

    stage.pop(4, core.bestRarity(results));
    audio.play('pop');

    function showSummary() {
      const info = core.summarize(results);
      summary.hidden = false;
      summary.querySelector('[data-s-new]').textContent = String(info.isNew);
      summary.querySelector('[data-s-frag]').textContent = String(info.fragments);
      summary.querySelector('[data-s-top]').textContent = core.bestRarity(results);
      ten.classList.add('is-summary');
      expandBtn.hidden = true;
      headCount.textContent = `共 ${results.length} 张`;
      tiles.forEach((tile) => tile.classList.add('is-flipped'));
      strip.forEach((dot) => { dot.classList.add('is-on'); });
      if (ten) ten.focus({ preventScroll: true });
    }

    function next() {
      if (index >= tiles.length) { showSummary(); return; }
      const i = index;
      const result = results[i];
      tiles[i].classList.add('is-flipped');
      strip[i].classList.add('is-on');
      shown.push(result);
      index += 1;
      headCount.textContent = `${index}/${results.length} 张`;
      if (reduced) { next(); return; }
      if (result.rarity === 'SSR' || result.rarity === 'UR') {
        stage.beam(result.rarity);
        stage.screenShake(result.rarity === 'UR' ? 420 : 280);
        audio.play(result.rarity === 'UR' ? 'ur' : 'ssr');
        vibrate(result.rarity === 'UR' ? [18, 40, 18, 40, 60] : [10, 26, 16]);
      } else if (result.rarity === 'SR') {
        audio.play('sr');
      } else {
        audio.play('flip');
      }
      const gap = REVEAL_TEN[result.rarity] || 180;
      tenSeq = window.setTimeout(next, gap);
      tenTimers.add(tenSeq);
    }

    dom.overlay._expand = () => {
      clearTenTimers();
      showSummary();
      audio.play('click');
    };

    if (reduced) {
      showSummary();
    } else {
      tenSeq = window.setTimeout(next, 260);
      tenTimers.add(tenSeq);
    }
  }

  function closeOverlay() {
    clearTenTimers();
    closeModal('reveal');
    dom.overlayBody.innerHTML = '';
    delete dom.overlay.dataset.kind;
    delete dom.overlay._expand;
    busy = false;
    badge('待机 · 垃圾桶正在打盹');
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

    // 先让舞台演出（开盖 / 喷盒 / 光柱），再弹出大卡，避免浮层一开就盖住演出
    if (staged) {
      stage.pop(isTop ? 4 : 2, result.rarity);
      audio.play('pop');
      if (isTop) {
        stage.beam(result.rarity);
        stage.screenShake(result.rarity === 'UR' ? 420 : 300);
        audio.play(result.rarity === 'UR' ? 'ur' : 'ssr');
        vibrate(result.rarity === 'UR' ? [18, 40, 18, 40, 60] : [12, 30, 18]);
      } else if (result.rarity === 'SR') {
        audio.play('sr');
        vibrate(10);
      }
      badge(result.rarity === 'UR'
        ? '虚空隐藏款出现 · 别声张'
        : result.rarity === 'SSR'
          ? '离谱大奖出货 · 今天手气不错'
          : result.rarity === 'SR' ? '有点东西出货 · 继续上分'
            : result.isNew ? '新垃圾入库 · 图鉴 +1' : '又是它 · 碎片 +' + result.fragments);
    }
    afterDraw(nextState, [result]);
    const wait = staged ? (isTop ? 660 : 420) : 0;
    if (!wait) {
      openSingleOverlay(result, { staged });
      return;
    }
    tenTimers.add(window.setTimeout(() => openSingleOverlay(result, { staged }), wait));
  }

  function drawTen() {
    if (busy) return;
    busy = true;
    audio.unlock();
    const { nextState, results } = core.drawTen(state, Math.random);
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
        <div>
          <b class="vg-panel-title">${title}</b>
          <span class="vg-panel-sub">${sub}</span>
        </div>
        <button type="button" class="vg-close" data-act="panel-close" aria-label="关闭">×</button>
      </div>
      <div class="vg-panel-body">${body}</div>
      ${actions ? `<div class="vg-panel-actions">${actions}</div>` : ''}
    `;
  }

  /* --------------------------------------------------------- 重置存档确认 */

  function openConfirm() {
    dom.confirmCard.innerHTML = `
      <div class="vg-panel-head">
        <div>
          <b class="vg-panel-title">重置存档</b>
          <span class="vg-panel-sub">二次确认 · 不可撤销</span>
        </div>
        <button type="button" class="vg-close" data-act="reset-cancel" aria-label="取消重置">×</button>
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
    badge('待机 · 垃圾桶正在打盹');
    audio.play('reset');
    toast('存档已重置，回到全新开局', 'good');
  }

  function renderCodex() {
    const progress = core.codexProgress(state);
    const groups = core.RARITY_ORDER.map((rarity) => {
      const cards = core.POOL_BY_RARITY[rarity].map((card) => {
        const count = state.owned[card.id] || 0;
        const owned = count > 0;
        return `
          <button type="button" class="vg-codex-item ${owned ? 'is-owned' : 'is-locked'}"
            data-card="${card.id}" data-rarity="${rarity}" aria-label="${owned ? card.name : '未解锁'}">
            <span class="vg-codex-art">${owned ? cardArt(card.id) : '<i>?</i>'}</span>
            <span class="vg-codex-name">${owned ? card.name : '未解锁'}</span>
            <span class="vg-codex-count">${owned ? `×${count}` : '—'}</span>
          </button>
        `;
      }).join('');
      const info = progress.byRarity[rarity];
      return `
        <section class="vg-codex-group" data-rarity="${rarity}">
          <h4 class="vg-codex-h">${rarity} · ${core.RARITIES[rarity].label}<em>${info.own}/${info.total}</em></h4>
          <div class="vg-codex-grid">${cards}</div>
        </section>
      `;
    }).join('');

    panelShell('图鉴', `${progress.owned}/${progress.total} 已收集 · 重复卡自动转碎片`, groups, `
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
            <b>${item.name}</b>
            <span>${item.desc}</span>
            <em class="vg-cost ${state.fragments >= item.cost ? 'is-ok' : ''}">${item.cost} 碎片</em>
          </div>
          <div class="vg-pick-list">
            ${pool.length ? options : '<p class="vg-empty">这一档已经全收齐了。</p>'}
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
      return `
        <section class="vg-shop-row vg-shop-row--cos">
          <div class="vg-shop-info">
            <b>${item.name}</b>
            <span>${item.desc}</span>
            <em class="vg-cost ${owned ? 'is-owned' : state.fragments >= item.cost ? 'is-ok' : ''}">${owned ? '已拥有' : `${item.cost} 碎片`}</em>
          </div>
          <div class="vg-shop-act">${action}</div>
        </section>
      `;
    }).join('');

    panelShell('回收商店', `当前碎片 ${fmt(state.fragments)} · 只认碎片，不认钱`,
      `${cardItems}${cosmetics}`,
      '<button type="button" class="vg-btn vg-btn--ghost" data-act="panel-close">关闭</button>');
  }

  function renderRates() {
    const rows = core.RARITY_ORDER.map((rarity) => `
      <div class="vg-rate-row" data-rarity="${rarity}">
        <span class="vg-rate-key">${rarity}</span>
        <span class="vg-rate-label">${core.RARITIES[rarity].label}</span>
        <span class="vg-rate-bar" aria-hidden="true"><i style="width:${Math.max(2, core.RARITIES[rarity].p * 100)}%"></i></span>
        <b class="vg-rate-p">${pct(core.RARITIES[rarity].p)}</b>
      </div>
    `).join('');
    panelShell('概率公示', '与实现同源，读的是同一份概率常量', `
      ${rows}
      <ul class="vg-rules">
        <li>单抽与十连共用同一套概率表。</li>
        <li>十连第 10 抽若前 9 抽没有 SR 及以上，强制从 SR / SSR / UR 里按权重 8.9 : 1 : 0.1 抽出。</li>
        <li>连续 ${core.HARD_PITY} 抽没有 SSR / UR，第 ${core.HARD_PITY} 抽直接给 SSR，优先级高于十连保底；出 SSR / UR 后计数清零。</li>
        <li>重复卡自动折算碎片：N 2 / R 5 / SR 15 / SSR 60 / UR 120。</li>
        <li>卡池共 ${core.TOTAL_CARDS} 张，其中 ${core.POOL_BY_RARITY.UR.length} 张 0.1% 隐藏款。</li>
      </ul>
      <p class="vg-rules-note">本页仅为本地模拟娱乐，不含真实充值、抽奖或任何交易行为。</p>
    `, '<button type="button" class="vg-btn vg-btn--ghost" data-act="panel-close">关闭</button>');
  }

  function renderStats() {
    const s = core.statsSummary(state);
    const byRarity = core.RARITY_ORDER.map((rarity) => `
      <span class="vg-stat-cell" data-rarity="${rarity}"><b>${s.byRarity[rarity]}</b><em>${rarity}</em></span>
    `).join('');
    panelShell('战绩', '本地记录 · 重抽不清零', `
      <div class="vg-stat-hero">
        <span class="vg-stat-title">${s.title.label}</span>
        <span class="vg-stat-sub">${s.equippedTitle ? `称号：${s.equippedTitle} · ` : ''}总抽 ${s.draws} · 出货率 ${pct(s.winRate)}</span>
      </div>
      <div class="vg-stat-grid">${byRarity}</div>
      <ul class="vg-rules">
        <li>图鉴进度：${s.codex.owned}/${s.codex.total}</li>
        <li>当前碎片：${s.fragments}（累计产出 ${s.totalFragments}）</li>
        <li>距离硬保底：${core.HARD_PITY - s.pity.current} 抽</li>
        <li>最长无货连胜：${s.maxDryStreak} 抽</li>
      </ul>
    `, `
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

    const bg = c.createLinearGradient(0, 0, 0, canvas.height);
    bg.addColorStop(0, '#07110d');
    bg.addColorStop(1, '#050a09');
    c.fillStyle = bg;
    c.fillRect(0, 0, canvas.width, canvas.height);

    c.strokeStyle = 'rgba(184, 255, 92, 0.16)';
    c.lineWidth = 1;
    for (let y = 40; y < canvas.height; y += 36) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(canvas.width, y);
      c.stroke();
    }
    c.strokeStyle = '#b8ff5c';
    c.lineWidth = 3;
    c.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

    c.fillStyle = '#b8ff5c';
    c.font = '600 26px "Segoe UI", system-ui, sans-serif';
    c.fillText('VOID_GACHA.EXE // 赛博垃圾桶', 72, 108);
    c.fillStyle = 'rgba(160, 190, 180, 0.8)';
    c.font = '400 18px "Segoe UI", system-ui, sans-serif';
    c.fillText('抽卡战绩 · 纯本地娱乐记录', 72, 142);

    c.fillStyle = '#eaffd0';
    c.font = '700 96px "Segoe UI", system-ui, sans-serif';
    c.fillText(s.title.label, 72, 300);

    c.fillStyle = 'rgba(184, 255, 92, 0.9)';
    c.font = '600 24px "Segoe UI", system-ui, sans-serif';
    c.fillText(`总抽 ${s.draws}   ·   SSR+ 出货率 ${pct(s.winRate)}   ·   图鉴 ${s.codex.owned}/${s.codex.total}`, 72, 352);
    if (s.equippedTitle) {
      c.fillStyle = 'rgba(160, 190, 180, 0.9)';
      c.fillText(`称号：${s.equippedTitle}`, 72, 392);
    }

    const rows = core.RARITY_ORDER;
    rows.forEach((rarity, i) => {
      const y = 470 + i * 96;
      const meta = core.RARITIES[rarity];
      c.fillStyle = meta.color;
      c.font = '700 30px "Segoe UI", system-ui, sans-serif';
      c.fillText(rarity, 72, y);
      c.fillStyle = 'rgba(200, 220, 215, 0.85)';
      c.font = '400 22px "Segoe UI", system-ui, sans-serif';
      c.fillText(meta.label, 160, y);
      c.font = '700 34px "Segoe UI", system-ui, sans-serif';
      c.fillStyle = '#eaffd0';
      c.fillText(String(s.byRarity[rarity]), canvas.width - 132, y);

      const w = canvas.width - 340;
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(300, y + 10, w, 8);
      const share = s.draws ? s.byRarity[rarity] / s.draws : 0;
      c.fillStyle = meta.color;
      c.fillRect(300, y + 10, Math.max(2, w * share), 8);
    });

    c.fillStyle = 'rgba(160, 190, 180, 0.75)';
    c.font = '400 20px "Segoe UI", system-ui, sans-serif';
    c.fillText(`最长无货连胜 ${s.maxDryStreak} 抽 · 累计碎片 ${s.totalFragments}`, 72, 1030);
    c.fillText(`生成于 ${new Date().toISOString().slice(0, 10)} · 不涉及任何真实消费`, 72, 1068);

    const logo = c.createLinearGradient(0, 0, 240, 240);
    logo.addColorStop(0, 'rgba(184,255,92,0.9)');
    logo.addColorStop(1, 'rgba(184,255,92,0.25)');
    c.fillStyle = logo;
    c.beginPath();
    c.arc(canvas.width - 160, canvas.height - 200, 84, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#050a09';
    c.font = '700 44px "Segoe UI", system-ui, sans-serif';
    c.fillText('咸鱼', canvas.width - 196, canvas.height - 186);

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
      if (name === 'reveal') closeOverlay();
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
  badge('待机 · 垃圾桶正在打盹');

  /* --------------------------------------------------------------- cleanup */

  return function cleanup() {
    if (destroyed) return;
    destroyed = true;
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
export const __test__ = { REVEAL_SINGLE, REVEAL_TEN, prefersReducedMotion };
