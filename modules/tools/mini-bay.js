/* --------------------------------------------------------------------------
   Module: mini-bay (小工具舱)
   A window-workspace bay for small tools: search + filters, summary cards,
   draggable desktop windows (or a mobile bottom sheet), and a bottom dock.
   Tools are loaded and mounted only when opened for the first time. To add a
   tool: create modules/tools/mini-bay/<id>.js + .css and append one entry to
   MINI_TOOLS below.
   -------------------------------------------------------------------------- */

import {
  fetchWeather,
  formatWeatherTime,
  readWeatherCache,
  cancelWeatherFetch,
} from '../../shared/weather.js';
import { MINI_BAY_TOOLS } from '../../data.js';
import { MOTION } from '../../shared/motion.js';
import { createLoadProgress, yieldForMount } from '../../shared/load-progress.js';

export const id = 'mini-bay';
export const title = '小工具舱';
export const status = 'available';

const ICONS = Object.freeze({
  weather: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="8.2" cy="8.6" r="3.1" stroke="currentColor" stroke-width="1.6"/><path d="M8.2 2.2v1.5M2.8 8.6h1.5M3.9 4.3l1 1M12.5 4.3l-1 1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9 19.8h8.3a3.1 3.1 0 0 0 .4-6.2 4.6 4.6 0 0 0-8.8-1 3.8 3.8 0 0 0 .1 7.2z" fill="rgba(5,12,22,0.45)" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  filter: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 5h16l-6.2 7.2V19l-3.6 1.8v-8.6L4 5z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M15.5 15.5l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z" fill="currentColor" opacity=".8"/></svg>',
  whale: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3.2 13.6c1.2-3.4 4.2-5.4 7.8-5.4 3 0 5.3 1.3 6.6 3.6.8-1 1.9-1.7 3.4-2.2-.1 1.7-.7 3.2-1.8 4.3.9.7 1.6 1.6 2 2.7-1.8.2-3.3-.2-4.5-1.2-1.6 1.5-3.8 2.4-6.6 2.4-3.8 0-6.5-1.7-7.6-4.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="9.2" cy="11.7" r=".9" fill="currentColor"/><path d="M4.9 9.7c.4-1.4.5-2.5.2-3.6M7.3 8.8c.7-1.1 1-2 .9-3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  qr: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1" stroke="currentColor" stroke-width="1.6"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1" stroke="currentColor" stroke-width="1.6"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1" stroke="currentColor" stroke-width="1.6"/><path d="M14 14h2.6v2.6H14zM17.9 14h2.6v2.6h-2.6zM14 17.9h2.6v2.6H14zM17.9 17.9h2.6v2.6h-2.6z" fill="currentColor"/></svg>',
  hash: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.2 5.2 6v5.4c0 4.2 2.7 7.4 6.8 9.4 4.1-2 6.8-5.2 6.8-9.4V6L12 3.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9.4 9.2h6.2M8.6 12.6h6.2M9.2 16h6.2M11 7.8 10.2 17M14 7.8l-.8 9.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  diff: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.2" y="4" width="7.2" height="16" rx="1.6" stroke="currentColor" stroke-width="1.6"/><rect x="13.6" y="4" width="7.2" height="16" rx="1.6" stroke="currentColor" stroke-width="1.6"/><path d="M5.2 8h3.2M5.2 11.2h3.2M14.8 15.8h4.4M17 13.6v4.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M10.9 12h1.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6" stroke="currentColor" stroke-width="1.7"/><path d="m15.4 15.4 4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  min: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 12h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  max: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5.5" y="5.5" width="13" height="13" rx="1.6" stroke="currentColor" stroke-width="1.6"/></svg>',
  restore: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="8" y="4.5" width="11.5" height="11.5" rx="1.6" stroke="currentColor" stroke-width="1.6"/><path d="M15.5 16v2.2a1.3 1.3 0 0 1-1.3 1.3H4.8a1.3 1.3 0 0 1-1.3-1.3V8.8a1.3 1.3 0 0 1 1.3-1.3H7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
});

const MINI_TOOL_ASSETS = Object.freeze({
  weather: {
    icon: ICONS.weather,
    style: './mini-bay/weather.css',
    load: () => import('./mini-bay/weather.js')
  },
  'text-cleaner': {
    icon: ICONS.filter,
    style: './mini-bay/text-cleaner.css',
    load: () => import('./mini-bay/text-cleaner.js')
  },
  'whale-talk': {
    icon: ICONS.whale,
    style: './mini-bay/whale-talk.css',
    load: () => import('./mini-bay/whale-talk.js')
  },
  'code-forge': {
    icon: ICONS.qr,
    style: './mini-bay/code-forge.css',
    load: () => import('./mini-bay/code-forge.js')
  },
  'hash-check': {
    icon: ICONS.hash,
    style: './mini-bay/hash-check.css',
    load: () => import('./mini-bay/hash-check.js')
  },
  'text-diff': {
    icon: ICONS.diff,
    style: './mini-bay/text-diff.css',
    load: () => import('./mini-bay/text-diff.js')
  }
});

const miniBayMetaIds = new Set(MINI_BAY_TOOLS.map((meta) => meta.id));
for (const id of Object.keys(MINI_TOOL_ASSETS)) {
  if (!miniBayMetaIds.has(id)) {
    throw new Error(`[LOOSECK] Mini tool assets "${id}" has no MINI_BAY_TOOLS metadata.`);
  }
}

export const MINI_TOOLS = Object.freeze(MINI_BAY_TOOLS.map((meta) => {
  const asset = MINI_TOOL_ASSETS[meta.id];
  if (!asset || !asset.icon || !asset.style || typeof asset.load !== 'function') {
    throw new Error(`[LOOSECK] Mini tool "${meta.id}" is missing MINI_TOOL_ASSETS (icon/style/load).`);
  }
  return Object.freeze({ ...meta, ...asset });
}));

const TEMPLATE = `
  <section class="mod-mini-bay-root" aria-label="小工具舱">
    <header class="mod-mini-bay-head">
      <div class="mod-mini-bay-head__copy">
        <p class="mod-mini-bay-kicker">MINI_TOOL_BAY // LOCAL + LIVE</p>
        <p class="mod-mini-bay-sub">本地优先 · 仅天气观测站会联网读取 Open-Meteo，输入内容不会上传。</p>
      </div>
      <span class="mod-mini-bay-count">
        <i class="mod-mini-bay-count__dot" aria-hidden="true"></i>
        <span>${MINI_TOOLS.length}</span> 件工具 · 本地优先
      </span>
    </header>

    <div class="mod-mb-workspace">
      <aside class="mod-mb-rail" aria-label="搜索与筛选">
        <label class="mod-mb-search">
          <span class="mod-mb-sr-only">搜索小工具</span>
          <span class="mod-mb-search__icon" aria-hidden="true">${ICONS.search}</span>
          <input type="search" data-mb-search placeholder="搜索工具或关键词" autocomplete="off" spellcheck="false">
        </label>

        <div class="mod-mb-filter-row">
          <div class="mod-mb-filter-group">
            <p class="mod-mb-rail__title">状态</p>
            <div class="mod-mb-filters" role="group" aria-label="按状态筛选">
              <button type="button" class="mod-mb-filter" data-mb-filter-group="status" data-mb-filter="all" aria-pressed="true">全部</button>
              <button type="button" class="mod-mb-filter" data-mb-filter-group="status" data-mb-filter="open" aria-pressed="false">已打开</button>
            </div>
          </div>

          <div class="mod-mb-filter-group">
            <p class="mod-mb-rail__title">来源</p>
            <div class="mod-mb-filters" role="group" aria-label="按来源筛选">
              <button type="button" class="mod-mb-filter" data-mb-filter-group="source" data-mb-filter="all" aria-pressed="true">全部</button>
              <button type="button" class="mod-mb-filter" data-mb-filter-group="source" data-mb-filter="local" aria-pressed="false">本地处理</button>
              <button type="button" class="mod-mb-filter" data-mb-filter-group="source" data-mb-filter="live" aria-pressed="false">联网天气</button>
            </div>
          </div>
        </div>

        <p class="mod-mb-rail__stats" aria-live="polite"><span data-mb-result-count>${MINI_TOOLS.length}</span> / ${MINI_TOOLS.length} 件工具</p>
      </aside>

      <div class="mod-mb-content">
        <div class="mod-mb-summary-grid" data-mb-grid></div>
        <div class="mod-mb-empty" data-mb-empty hidden>
          <p class="mod-mb-empty__title">没有匹配的小工具</p>
          <p class="mod-mb-empty__desc">换个关键词，或把筛选切回「全部」。</p>
          <button type="button" class="mod-mb-empty__reset" data-mb-reset>重置搜索与筛选</button>
        </div>
      </div>
    </div>
  </section>
`;

const FLOAT_TEMPLATE = `
  <div class="mod-mb-windows" data-mb-windows></div>
  <div class="mod-mb-scrim" data-mb-scrim hidden></div>
  <section class="mod-mb-sheet" data-mb-sheet role="dialog" aria-modal="true" aria-labelledby="mod-mb-sheet-title" tabindex="-1" hidden>
    <span class="mod-mb-sheet__grab" aria-hidden="true"></span>
    <header class="mod-mb-sheet__head">
      <span class="mod-mb-win__icon" data-mb-sheet-icon aria-hidden="true"></span>
      <div class="mod-mb-sheet__heading">
        <strong class="mod-mb-sheet__title" id="mod-mb-sheet-title" data-mb-sheet-title>小工具</strong>
        <span class="mod-mb-sheet__code" data-mb-sheet-code></span>
      </div>
      <div class="mod-mb-sheet__actions">
        <button type="button" class="mod-mb-iconbtn" data-mb-sheet-min aria-label="最小化到工具坞" title="最小化到工具坞">${ICONS.min}</button>
        <button type="button" class="mod-mb-iconbtn" data-mb-sheet-close aria-label="关闭窗口" title="关闭窗口">${ICONS.close}</button>
      </div>
    </header>
    <div class="mod-mb-sheet__tabs" data-mb-sheet-tabs role="tablist" aria-label="已打开的小工具"></div>
    <div class="mod-mb-sheet__body" data-mb-sheet-body></div>
  </section>
  <div class="mod-mb-dock" data-mb-dock hidden>
    <div class="mod-mb-dock__items" data-mb-dock-items role="toolbar" aria-label="已打开的小工具"></div>
    <div class="mod-mb-dock__actions" data-mb-dock-actions></div>
  </div>
`;

const pendingMiniStyles = new Map();

function ensureMiniStyle(href) {
  if (!href) return Promise.resolve();
  if (pendingMiniStyles.has(href)) return pendingMiniStyles.get(href);

  const promise = new Promise((resolve) => {
    const existing = Array.from(document.querySelectorAll('link[data-mini-tool-style]'))
      .find((link) => link.dataset.miniToolStyle === href);
    const link = existing || document.createElement('link');
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    if (existing && (existing.sheet || existing.dataset.loaded === '1')) {
      done();
      return;
    }
    if (!existing) {
      link.rel = 'stylesheet';
      link.href = href;
      link.dataset.miniToolStyle = href;
      document.head.append(link);
    }
    link.addEventListener('load', () => {
      link.dataset.loaded = '1';
      done();
    }, { once: true });
    link.addEventListener('error', () => {
      console.warn('[LOOSECK] 小工具样式加载失败：', href);
      done();
    }, { once: true });
    window.setTimeout(() => {
      if (link.sheet) {
        link.dataset.loaded = '1';
        done();
      }
    }, 0);
  });

  pendingMiniStyles.set(href, promise);
  return promise;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function isMobileViewport() {
  return window.matchMedia('(max-width: 900px)').matches
    || window.matchMedia('(max-height: 540px) and (orientation: landscape)').matches;
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function mount(container, context = {}) {
  const requestedToolId = typeof context.subId === 'string' ? context.subId : null;
  container.innerHTML = TEMPLATE;

  const root = container.querySelector('.mod-mini-bay-root');
  const grid = container.querySelector('[data-mb-grid]');
  const empty = container.querySelector('[data-mb-empty]');
  const searchInput = container.querySelector('[data-mb-search]');
  const resultCount = container.querySelector('[data-mb-result-count]');
  const filterButtons = Array.from(container.querySelectorAll('[data-mb-filter]'));
  if (!root || !grid) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  let disposed = false;

  const floatRoot = document.createElement('div');
  floatRoot.className = 'mod-mb-float-root';
  floatRoot.dataset.mbFloatRoot = '';
  floatRoot.innerHTML = FLOAT_TEMPLATE;
  document.body.append(floatRoot);

  const windowsLayer = floatRoot.querySelector('[data-mb-windows]');
  const scrim = floatRoot.querySelector('[data-mb-scrim]');
  const sheet = floatRoot.querySelector('[data-mb-sheet]');
  const sheetIcon = floatRoot.querySelector('[data-mb-sheet-icon]');
  const sheetTitle = floatRoot.querySelector('[data-mb-sheet-title]');
  const sheetCode = floatRoot.querySelector('[data-mb-sheet-code]');
  const sheetTabs = floatRoot.querySelector('[data-mb-sheet-tabs]');
  const sheetBody = floatRoot.querySelector('[data-mb-sheet-body]');
  const dock = floatRoot.querySelector('[data-mb-dock]');
  const dockItems = floatRoot.querySelector('[data-mb-dock-items]');
  const dockActions = floatRoot.querySelector('[data-mb-dock-actions]');

  const sessions = new Map();
  const cardRefs = new Map();
  const state = {
    query: '',
    filterStatus: 'all',
    filterSource: 'all',
    layout: isMobileViewport() ? 'mobile' : 'desktop',
    activeId: null,
    mobileActiveId: null,
    sheetOpen: false,
    zTop: 0,
    lastFocusTrigger: null
  };
  const previousDockIds = new Set();

  /* ---------------- Summary cards & filters ---------------- */

  function renderCards() {
    MINI_TOOLS.forEach((def, index) => {
      const card = el('button', `mod-mb-card${def.featured ? ' mod-mb-card--featured' : ''}`);
      card.type = 'button';
      card.id = `mini-tool-${def.id}`;
      card.dataset.mbOpen = def.id;
      card.dataset.miniTool = def.id;
      card.dataset.source = def.source;
      card.dataset.open = 'false';
      card.setAttribute('aria-expanded', 'false');
      card.style.setProperty('--mini-card-index', String(index));

      const top = el('span', 'mod-mb-card__top');
      const icon = el('span', 'mod-mb-card__icon');
      icon.innerHTML = def.icon;
      icon.setAttribute('aria-hidden', 'true');
      const heading = el('span', 'mod-mb-card__heading');
      heading.append(
        el('span', 'mod-mb-card__title', def.title),
        el('span', 'mod-mb-card__code', def.code)
      );
      const badge = el('span', 'mod-mb-badge', def.sourceBadge);
      badge.dataset.source = def.source;
      badge.title = def.source === 'live' ? '联网天气 · Open-Meteo（仅天气数据）' : '全部在当前浏览器本地处理';
      top.append(icon, heading, badge);

      const desc = el('span', 'mod-mb-card__desc', def.desc);
      const summary = el('span', 'mod-mb-card__summary');
      const summaryText = el('span', '', def.summary);
      summary.append(summaryText);

      const foot = el('span', 'mod-mb-card__foot');
      const hint = el('span', 'mod-mb-card__hint', '点击打开');
      hint.dataset.mbOpenHint = '';
      const arrow = el('span', 'mod-mb-card__arrow');
      arrow.innerHTML = ICONS.arrow;
      arrow.setAttribute('aria-hidden', 'true');
      foot.append(hint, arrow);

      card.append(top, desc, summary, foot);
      grid.append(card);
      cardRefs.set(def.id, { card, summaryText, hint, def, filterAnim: null, filterIndex: index });
    });
  }

  function applyFilters({ animateCards = false, animateCount = false } = {}) {
    const query = state.query.trim().toLowerCase();
    let visible = 0;
    const visibleRefs = [];
    MINI_TOOLS.forEach((def) => {
      const ref = cardRefs.get(def.id);
      if (!ref) return;
      const session = sessions.get(def.id);
      const isOpen = Boolean(session && !session.closed);
      let matches = true;
      if (state.filterStatus === 'open' && !isOpen) matches = false;
      if (state.filterSource !== 'all' && def.source !== state.filterSource) matches = false;
      if (matches && query) {
        const haystack = `${def.title} ${def.code} ${def.desc} ${def.summary} ${(def.tags || []).join(' ')} ${ref.summaryText.textContent || ''}`.toLowerCase();
        matches = haystack.includes(query);
      }
      ref.card.hidden = !matches;
      if (matches) {
        visible += 1;
        visibleRefs.push(ref);
      }
    });
    if (resultCount) resultCount.textContent = String(visible);
    const showEmpty = visible === 0;
    const emptyWasHidden = empty ? empty.hidden : true;
    if (empty) empty.hidden = !showEmpty;
    filterButtons.forEach((button) => {
      const group = button.dataset.mbFilterGroup;
      const value = button.dataset.mbFilter;
      const active = group === 'status' ? state.filterStatus === value : state.filterSource === value;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    });

    if (!animateCards && !animateCount) return;
    if (prefersReducedMotion()) return;
    if (animateCards) {
      visibleRefs.forEach((ref, index) => {
        if (ref.filterAnim) {
          try { ref.filterAnim.cancel(); } catch {}
          ref.filterAnim = null;
        }
        const anim = ref.card.animate([
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ], {
          duration: MOTION.fast,
          delay: index * MOTION.stagger,
          easing: MOTION.easeFast,
          fill: 'both'
        });
        ref.filterAnim = anim;
        anim.finished.then(() => {
          if (ref.filterAnim === anim) ref.filterAnim = null;
          try { anim.cancel(); } catch {}
        }).catch(() => {});
      });
    }
    if (showEmpty && emptyWasHidden && empty) {
      empty.animate([
        { opacity: 0, transform: 'translateY(5px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: MOTION.fast, easing: MOTION.easeFast, fill: 'both' });
    }
    if (animateCount && resultCount) {
      resultCount.animate([
        { opacity: 0.35, transform: 'translateY(3px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: MOTION.fast, easing: MOTION.easeFast, fill: 'both' });
    }
  }

  function resetFilters() {
    state.query = '';
    state.filterStatus = 'all';
    state.filterSource = 'all';
    if (searchInput) searchInput.value = '';
    applyFilters({ animateCards: true, animateCount: true });
  }

  /* ---------------- Weather summary ---------------- */

  function renderWeatherSummary(result) {
    const ref = cardRefs.get('weather');
    if (!ref || !result?.data?.current) return;
    const data = result.data;
    const c = data.current;
    const today = data.daily?.[0];
    const source = result.source || (data.simulated ? 'fallback' : 'live');
    const stamp = result.fetchedAt ? formatWeatherTime(result.fetchedAt) : '';
    let suffix = '实时';
    if (source === 'cache') suffix = stamp ? `缓存 ${stamp}` : '缓存';
    if (source === 'fallback') suffix = '离线模拟';
    if (source === 'live' && stamp) suffix = `更新 ${stamp}`;
    const range = today ? ` · 今日 ${Math.round(today.min)}~${Math.round(today.max)}°` : '';
    const nextSummary = `${data.location?.city || '当地'} ${Math.round(c.temp)}°C · ${c.desc}${range} · ${suffix}`;
    const changed = ref.summaryText.textContent && ref.summaryText.textContent !== nextSummary;
    ref.summaryText.textContent = nextSummary;
    if (changed && !prefersReducedMotion()) {
      ref.summaryText.animate([
        { opacity: 0.55, transform: 'translateY(2px)' },
        { opacity: 1, transform: 'translateY(0px)' }
      ], {
        duration: MOTION.fast,
        easing: MOTION.easeFast
      });
    }
  }

  /* ---------------- Dock / sheet / windows ---------------- */

  function activeDesktopSession() {
    const session = sessions.get(state.activeId);
    return session && !session.closed && !session.minimized ? session : null;
  }

  function placeHost(session, target) {
    if (!session || !target) return;
    if (session.host.parentElement !== target) target.append(session.host);
  }

  function parkHost(session) {
    if (!session) return;
    if (session.body && session.host.parentElement !== session.body) session.body.append(session.host);
  }

  function parkSheetHosts() {
    sessions.forEach((session) => {
      if (session.host.parentElement === sheetBody) parkHost(session);
    });
  }

  function cancelSessionAnimation(session) {
    if (!session) return;
    if (session.flipAnim) {
      try { session.flipAnim.cancel(); } catch {}
      session.flipAnim = null;
    }
    if (session.enterTimer) {
      clearTimeout(session.enterTimer);
      session.enterTimer = null;
    }
    session.el?.classList.remove('is-entering');
  }

  /* Base window has no persistent entry animation (so removing a temporary
     animation class cannot restart another one and flash). Plain entries
     opt into .is-entering; dock restores use .is-from-dock instead. */
  function playWindowEnter(session) {
    if (!session || prefersReducedMotion()) return;
    cancelSessionAnimation(session);
    session.el.classList.add('is-entering');
    session.enterTimer = setTimeout(() => {
      session.enterTimer = null;
      session.el.classList.remove('is-entering');
    }, MOTION.standard + 40);
  }

  function playWindowFlip(session, oldRect, duration = MOTION.standard) {
    if (!session || !oldRect || prefersReducedMotion()) return;
    const node = session.el;
    const newRect = node.getBoundingClientRect();
    if (!newRect.width || !newRect.height) return;
    const dx = oldRect.left - newRect.left;
    const dy = oldRect.top - newRect.top;
    const sx = oldRect.width / newRect.width;
    const sy = oldRect.height / newRect.height;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5
      && Math.abs(sx - 1) < 0.002 && Math.abs(sy - 1) < 0.002) return;
    cancelSessionAnimation(session);
    const anim = node.animate([
      { transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
      { transformOrigin: 'top left', transform: 'translate(0px, 0px) scale(1, 1)' }
    ], {
      duration,
      easing: MOTION.easeStandard,
      fill: 'both'
    });
    session.flipAnim = anim;
    anim.finished.then(() => {
      if (session.flipAnim === anim) session.flipAnim = null;
      try { anim.cancel(); } catch {}
    }).catch(() => {});
  }

  function playWindowExpand(session, originRect) {
    if (!session || !originRect || prefersReducedMotion()) return;
    const node = session.el;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const sx = clamp(originRect.width / rect.width, 0.35, 1.15);
    const sy = clamp(originRect.height / rect.height, 0.35, 1.15);
    const dx = originRect.left - rect.left;
    const dy = originRect.top - rect.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5
      && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
    cancelSessionAnimation(session);
    const anim = node.animate([
      {
        transformOrigin: 'top left',
        transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
        opacity: 0.55
      },
      {
        transformOrigin: 'top left',
        transform: 'translate(0px, 0px) scale(1, 1)',
        opacity: 1
      }
    ], {
      duration: MOTION.standard,
      easing: MOTION.easeStandard,
      fill: 'both'
    });
    session.flipAnim = anim;
    anim.finished.then(() => {
      if (session.flipAnim === anim) session.flipAnim = null;
      try { anim.cancel(); } catch {}
    }).catch(() => {});
  }

  function createWindowGhost(rect, def) {
    const ghost = el('div', 'mod-mb-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.left = `${rect.left}px`;
    ghost.style.top = `${rect.top}px`;
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    const bar = el('div', 'mod-mb-ghost__bar');
    const icon = el('span', 'mod-mb-ghost__icon');
    icon.innerHTML = def.icon;
    icon.setAttribute('aria-hidden', 'true');
    bar.append(icon, el('span', 'mod-mb-ghost__title', def.title));
    ghost.append(bar);
    floatRoot.append(ghost);
    return ghost;
  }

  function finishGhost(ghost, anim) {
    const remove = () => ghost.remove();
    anim.finished.then(remove).catch(remove);
  }

  function flyGhostToDock(session, rect, delay = 0) {
    if (!rect || prefersReducedMotion() || !session?.def) return;
    const ghost = createWindowGhost(rect, session.def);
    const item = dockItems.querySelector(`[data-mb-dock-item="${session.id}"]`) || dock;
    const target = item.getBoundingClientRect();
    if (!target.width || !target.height) {
      ghost.remove();
      return;
    }
    const dx = target.left - rect.left;
    const dy = target.top - rect.top;
    const sx = Math.max(0.04, target.width / rect.width);
    const sy = Math.max(0.04, target.height / rect.height);
    const anim = ghost.animate([
      { transformOrigin: 'top left', transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1 },
      { transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0 }
    ], {
      duration: MOTION.standard,
      delay,
      easing: MOTION.easeStandard,
      fill: 'both'
    });
    finishGhost(ghost, anim);
  }

  function playGhostClose(session, rect) {
    if (!rect || prefersReducedMotion() || !session?.def) return;
    const ghost = createWindowGhost(rect, session.def);
    const anim = ghost.animate([
      { transformOrigin: 'center center', transform: 'translateY(0px) scale(1)', opacity: 1 },
      { transformOrigin: 'center center', transform: 'translateY(10px) scale(0.965)', opacity: 0 }
    ], {
      duration: MOTION.fast,
      easing: MOTION.easeFast,
      fill: 'both'
    });
    finishGhost(ghost, anim);
  }

  function captureSheetSnapshot() {
    if (!sheet || sheet.hidden) return null;
    const clone = sheet.cloneNode(true);
    clone.hidden = false;
    clone.removeAttribute('hidden');
    clone.removeAttribute('id');
    clone.removeAttribute('data-mb-sheet');
    clone.setAttribute('aria-hidden', 'true');
    clone.setAttribute('inert', '');
    clone.querySelectorAll('*').forEach((node) => {
      [...node.attributes].forEach((attr) => {
        if (attr.name === 'id' || attr.name.startsWith('data-mb-sheet')) {
          node.removeAttribute(attr.name);
        }
      });
      if (node.matches('button, input, textarea, select, a')) {
        node.setAttribute('tabindex', '-1');
      }
    });
    const srcFields = sheet.querySelectorAll('input, textarea, select');
    const dstFields = clone.querySelectorAll('input, textarea, select');
    srcFields.forEach((src, index) => {
      const dst = dstFields[index];
      if (!dst) return;
      if (src.tagName === 'SELECT') dst.value = src.value;
      else if (src.type === 'checkbox' || src.type === 'radio') dst.checked = src.checked;
      else dst.value = src.value;
    });
    const srcBody = sheet.querySelector('[data-mb-sheet-body]');
    const dstBody = clone.querySelector('.mod-mb-sheet__body');
    if (srcBody && dstBody) dstBody.scrollTop = srcBody.scrollTop;
    return clone;
  }

  function playSheetCloseGhost(sheetRect, snapshot) {
    if (!sheetRect || prefersReducedMotion()) return;
    const scrimGhost = el('div', 'mod-mb-ghost-scrim');
    scrimGhost.setAttribute('aria-hidden', 'true');
    floatRoot.append(scrimGhost);
    const scrimAnim = scrimGhost.animate([
      { opacity: 1 },
      { opacity: 0 }
    ], { duration: MOTION.standard, easing: MOTION.easeStandard, fill: 'both' });
    finishGhost(scrimGhost, scrimAnim);

    const sheetGhost = el('div', 'mod-mb-ghost-sheet');
    sheetGhost.setAttribute('aria-hidden', 'true');
    sheetGhost.setAttribute('inert', '');
    sheetGhost.style.left = `${sheetRect.left}px`;
    sheetGhost.style.top = `${sheetRect.top}px`;
    sheetGhost.style.width = `${sheetRect.width}px`;
    sheetGhost.style.height = `${sheetRect.height}px`;
    if (snapshot) sheetGhost.append(snapshot);
    floatRoot.append(sheetGhost);
    const sheetAnim = sheetGhost.animate([
      { transform: 'translateY(0px)', opacity: 1 },
      { transform: 'translateY(100%)', opacity: 0.35 }
    ], { duration: MOTION.emphasis, easing: MOTION.easeEmphasis, fill: 'both' });
    finishGhost(sheetGhost, sheetAnim);
  }

  function playSheetSwap(direction) {
    if (!direction || prefersReducedMotion()) return;
    const shift = direction * 12;
    sheetBody.animate([
      { opacity: 0, transform: `translateX(${shift}px)` },
      { opacity: 1, transform: 'translateX(0px)' }
    ], { duration: MOTION.fast, easing: MOTION.easeFast });
    const head = sheet.querySelector('.mod-mb-sheet__head');
    if (head) {
      head.animate([
        { opacity: 0.55 },
        { opacity: 1 }
      ], { duration: MOTION.fast, easing: MOTION.easeFast });
    }
  }

  function computeWindowRect(session) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(480, Math.max(240, vw - 32));
    const baseTop = clamp(Math.min(96, vh * 0.11), 12, Math.max(12, vh - 140));
    const others = Array.from(sessions.values()).filter((item) => item !== session && item.rect && !item.closed);
    if (!others.length) {
      return { left: Math.max(12, vw - w - 24), top: baseTop };
    }
    const last = others[others.length - 1].rect;
    let left = last.left - w - 16;
    let top = last.top;
    if (left < 260) {
      left = last.left - 28;
      top = last.top + 30;
    }
    left = clamp(left, 12, Math.max(12, vw - w - 12));
    top = clamp(top, 12, Math.max(12, vh - 72));
    return { left, top };
  }

  function applyWindowRect(session) {
    if (!session || !session.rect) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(480, Math.max(240, vw - 32));
    session.rect.left = clamp(session.rect.left, 12, Math.max(12, vw - w - 12));
    session.rect.top = clamp(session.rect.top, 12, Math.max(12, vh - 72));
    session.el.style.setProperty('--mb-win-left', `${Math.round(session.rect.left)}px`);
    session.el.style.setProperty('--mb-win-top', `${Math.round(session.rect.top)}px`);
    session.el.style.setProperty('--mb-win-max-h', `${Math.max(180, Math.round(vh - session.rect.top - 16))}px`);
  }

  function clampDesktopWindows() {
    if (state.layout !== 'desktop') return;
    sessions.forEach((session) => {
      if (!session.closed) applyWindowRect(session);
    });
  }

  function createSession(def) {
    const win = document.createElement('section');
    win.className = 'mod-mb-win';
    win.dataset.mbWin = def.id;
    win.hidden = true;
    win.tabIndex = -1;
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-modal', 'false');
    win.setAttribute('aria-label', def.title);
    win.innerHTML = `
      <header class="mod-mb-win__bar" data-mb-drag>
        <span class="mod-mb-win__icon" aria-hidden="true">${def.icon}</span>
        <div class="mod-mb-win__heading">
          <strong class="mod-mb-win__title">${def.title}</strong>
          <span class="mod-mb-win__code">${def.code}</span>
        </div>
        <span class="mod-mb-win__badge">${def.sourceBadge}</span>
        <div class="mod-mb-win__actions">
          <button type="button" class="mod-mb-iconbtn" data-mb-win-min aria-label="最小化 ${def.title}" title="最小化到工具坞">${ICONS.min}</button>
          <button type="button" class="mod-mb-iconbtn" data-mb-win-max aria-label="最大化 ${def.title}" title="最大化">${ICONS.max}</button>
          <button type="button" class="mod-mb-iconbtn" data-mb-win-close aria-label="关闭 ${def.title}" title="关闭窗口">${ICONS.close}</button>
        </div>
      </header>
      <div class="mod-mb-win__body" data-mb-win-body></div>
    `;

    const host = document.createElement('div');
    host.className = 'mod-mb-host';
    host.dataset.mbHost = def.id;

    const session = {
      id: def.id,
      def,
      el: win,
      body: win.querySelector('[data-mb-win-body]'),
      host,
      cleanup: null,
      loadPromise: null,
      loadToken: 0,
      progress: null,
      loaded: false,
      failed: false,
      minimized: false,
      closed: false,
      rect: null,
      maximized: false,
      renderedMaximized: false,
      dragCleanup: null,
      flipAnim: null,
      fromDockTimer: null,
      enterTimer: null
    };
    win.style.setProperty('--mb-win-z', '1');
    windowsLayer.append(win);
    sessions.set(def.id, session);
    return session;
  }

  function disposeSessionProgress(session) {
    if (!session || !session.progress) return;
    session.progress.dispose();
    session.progress = null;
  }

  function startSessionProgress(session) {
    disposeSessionProgress(session);
    session.progress = createLoadProgress(session.host, {
      variant: 'compact',
      code: 'MINI_TOOL',
      title: session.def.title
    });
    return session.progress;
  }

  function trackSessionTask(promise, progress, kind) {
    return promise.then((result) => {
      progress?.mark(kind);
      return result;
    });
  }

  function ensureToolLoaded(session) {
    if (!session || session.loaded) return Promise.resolve();
    if (session.loadPromise) return session.loadPromise;
    const { def } = session;
    if (session.failed) session.failed = false;
    const token = ++session.loadToken;
    const progress = startSessionProgress(session);
    const styleHref = new URL(def.style, import.meta.url).href;
    const styleTask = trackSessionTask(ensureMiniStyle(styleHref), progress, 'style');
    const moduleTask = trackSessionTask(def.load(), progress, 'script');
    session.loadPromise = Promise.all([styleTask, moduleTask])
      .then(async ([, module]) => {
        if (disposed || token !== session.loadToken) return;
        if (!module || typeof module.mount !== 'function') {
          throw new Error(`Mini tool "${def.id}" is missing mount(container).`);
        }
        progress.phase('mount');
        await yieldForMount();
        if (disposed || token !== session.loadToken) return;
        disposeSessionProgress(session);
        const toolCleanup = module.mount(session.host, {
          signal,
          onWeather: (result) => renderWeatherSummary(result)
        });
        if (typeof toolCleanup === 'function') session.cleanup = toolCleanup;
        session.loaded = true;
        session.el.dataset.state = 'ready';
      })
      .catch((error) => {
        if (disposed || token !== session.loadToken) return;
        console.error(`[LOOSECK] Failed to mount mini tool "${def.id}":`, error);
        session.failed = true;
        session.loadPromise = null;
        progress.fail();
        disposeSessionProgress(session);
        session.host.innerHTML = '<p class="mod-mb-error" role="alert">这个小工具没有装配成功，请刷新页面或稍后再试。</p>';
      });
    return session.loadPromise;
  }

  function updateWindowFocus() {
    sessions.forEach((session) => {
      const active = state.layout === 'desktop'
        && state.activeId === session.id
        && !session.closed
        && !session.minimized;
      session.el.classList.toggle('is-active', active);
      if (active) session.el.style.setProperty('--mb-win-z', String(Math.max(1, state.zTop)));
      const maxBtn = session.el.querySelector('[data-mb-win-max]');
      if (maxBtn && session.renderedMaximized !== session.maximized) {
        session.renderedMaximized = session.maximized;
        maxBtn.innerHTML = session.maximized ? ICONS.restore : ICONS.max;
        maxBtn.title = session.maximized ? '还原窗口' : '最大化';
        maxBtn.setAttribute('aria-label', `${session.maximized ? '还原' : '最大化'} ${session.def.title}`);
      }
    });
  }

  function bringToFront(session) {
    if (!session || session.closed || session.minimized || state.layout !== 'desktop') return;
    state.zTop += 1;
    session.el.style.setProperty('--mb-win-z', String(state.zTop));
    state.activeId = session.id;
    syncRouteTool(session.id);
    updateWindowFocus();
    updateDockActive();
    updateCardHints();
  }

  function updateDockActive() {
    const current = state.layout === 'mobile'
      ? (state.sheetOpen ? state.mobileActiveId : null)
      : state.activeId;
    dockItems.querySelectorAll('[data-mb-dock-item]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.mbDockItem === current);
    });
  }

  function updateCardHints() {
    cardRefs.forEach((ref, toolId) => {
      const session = sessions.get(toolId);
      const isOpen = Boolean(session && !session.closed);
      ref.card.dataset.open = isOpen ? 'true' : 'false';
      ref.card.setAttribute('aria-expanded', String(isOpen));
      if (!session) {
        ref.hint.textContent = '点击打开';
      } else if (session.failed) {
        ref.hint.textContent = '装配失败 · 点击重试';
      } else if (session.closed) {
        ref.hint.textContent = '窗口已关闭 · 点击重新打开';
      } else if (session.minimized) {
        ref.hint.textContent = '已最小化 · 点击展开';
      } else if (state.layout === 'mobile') {
        ref.hint.textContent = state.sheetOpen && state.mobileActiveId === toolId ? '已打开 · 当前抽屉' : '已打开 · 点击切换';
      } else {
        ref.hint.textContent = state.activeId === toolId ? '窗口已打开 · 当前置顶' : '窗口已打开 · 点击置顶';
      }
    });
  }

  function renderDock() {
    const list = Array.from(sessions.values()).filter((session) => !session.closed);
    dock.hidden = list.length === 0;
    dockItems.replaceChildren();
    const current = state.layout === 'mobile'
      ? (state.sheetOpen ? state.mobileActiveId : null)
      : state.activeId;
    const freshButtons = [];
    list.forEach((session) => {
      const button = el('button', 'mod-mb-dock__item');
      button.type = 'button';
      button.dataset.mbDockItem = session.id;
      button.classList.toggle('is-active', session.id === current);
      button.setAttribute('aria-label', `切换到 ${session.def.title}`);
      const icon = el('span', 'mod-mb-dock__icon');
      icon.innerHTML = session.def.icon;
      icon.setAttribute('aria-hidden', 'true');
      const name = el('span', 'mod-mb-dock__name', session.def.title);
      button.append(icon, name);
      if (session.minimized && state.layout === 'desktop') button.dataset.minimized = 'true';
      dockItems.append(button);
      if (!previousDockIds.has(session.id)) freshButtons.push(button);
    });
    previousDockIds.clear();
    list.forEach((session) => previousDockIds.add(session.id));
    if (!prefersReducedMotion()) {
      freshButtons.forEach((button, index) => {
        const anim = button.animate([
          { opacity: 0, transform: 'translateY(6px) scale(0.94)' },
          { opacity: 1, transform: 'translateY(0px) scale(1)' }
        ], {
          duration: MOTION.fast,
          delay: index * MOTION.stagger,
          easing: MOTION.easeFast,
          fill: 'both'
        });
        anim.finished.then(() => {
          try { anim.cancel(); } catch {}
        }).catch(() => {});
      });
    }

    dockActions.replaceChildren();
    const organize = el('button', 'mod-mb-dock__action', '整理窗口');
    organize.type = 'button';
    organize.dataset.mbOrganize = '';
    const minAll = el('button', 'mod-mb-dock__action', '全部最小化');
    minAll.type = 'button';
    minAll.dataset.mbMinAll = '';
    const anyVisible = list.some((session) => !session.minimized);
    minAll.disabled = !anyVisible;
    dockActions.append(organize, minAll);
  }

  function renderSheet() {
    const active = sessions.get(state.mobileActiveId);
    const show = state.layout === 'mobile'
      && state.sheetOpen
      && active
      && !active.closed;
    sheet.hidden = !show;
    scrim.hidden = !show;
    document.documentElement.classList.toggle('is-mini-sheet-open', Boolean(show));
    if (!show) {
      if (active) parkHost(active);
      return;
    }
    sheetTitle.textContent = active.def.title;
    sheetCode.textContent = active.def.code;
    sheetIcon.innerHTML = active.def.icon;
    const list = Array.from(sessions.values()).filter((session) => !session.closed);
    sheetTabs.replaceChildren();
    list.forEach((session) => {
      const tab = el('button', 'mod-mb-sheet__tab');
      tab.type = 'button';
      tab.dataset.mbSheetTab = session.id;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(session.id === active.id));
      tab.classList.toggle('is-active', session.id === active.id);
      const icon = el('span', 'mod-mb-sheet__tab-icon');
      icon.innerHTML = session.def.icon;
      icon.setAttribute('aria-hidden', 'true');
      tab.append(icon, el('span', '', session.def.title));
      sheetTabs.append(tab);
    });
    sheetTabs.hidden = list.length <= 1;
    placeHost(active, sheetBody);
  }

  function syncUI() {
    if (state.layout === 'desktop') parkSheetHosts();
    sessions.forEach((session) => {
      const visible = state.layout === 'desktop' && !session.closed && !session.minimized;
      session.el.hidden = !visible;
      session.el.classList.toggle('is-maximized', session.maximized && state.layout === 'desktop');
      if (visible) applyWindowRect(session);
    });
    if (state.layout === 'desktop' && state.activeId) {
      const current = sessions.get(state.activeId);
      if (!current || current.closed || current.minimized) state.activeId = null;
    }
    if (state.layout === 'mobile' && state.mobileActiveId) {
      const active = sessions.get(state.mobileActiveId);
      if (!active || active.closed) {
        state.mobileActiveId = null;
        state.sheetOpen = false;
      }
    }
    renderDock();
    renderSheet();
    updateWindowFocus();
    updateCardHints();
    applyFilters();
  }

  const TOOL_ROUTE_PREFIX = '#tool/mini-bay';

  function getHashToolId() {
    const hash = window.location.hash;
    const prefix = `${TOOL_ROUTE_PREFIX}/`;
    if (!hash.startsWith(prefix)) return null;
    return hash.slice(prefix.length) || null;
  }

  function isMiniBayHash(hash = window.location.hash) {
    return hash === TOOL_ROUTE_PREFIX || hash.startsWith(`${TOOL_ROUTE_PREFIX}/`);
  }

  function syncRouteTool(toolId, { updateHistory = true } = {}) {
    const def = toolId ? MINI_TOOLS.find((item) => item.id === toolId) : null;
    const nextToolId = def ? def.id : null;
    const target = nextToolId ? `${TOOL_ROUTE_PREFIX}/${nextToolId}` : TOOL_ROUTE_PREFIX;
    if (updateHistory && isMiniBayHash() && window.location.hash !== target) {
      try {
        window.history.replaceState(null, '', target);
      } catch {}
    }
    document.title = def ? `${def.title} · 小工具舱 · looseck` : '小工具舱 · looseck';
  }

  function openTool(toolId, { focus = true, origin = 'card' } = {}) {
    const def = MINI_TOOLS.find((item) => item.id === toolId);
    if (!def) return;
    const trigger = document.querySelector(`[data-mb-open="${toolId}"]`);
    state.lastFocusTrigger = trigger;
    let session = sessions.get(toolId);
    if (!session) session = createSession(def);
    const wasVisible = !session.el.hidden && !session.closed && !session.minimized;
    const originRect = origin === 'card' && !wasVisible && state.layout === 'desktop' && trigger
      ? trigger.getBoundingClientRect()
      : null;
    if (session.minimized || session.closed) cancelSessionAnimation(session);
    session.closed = false;
    session.minimized = false;

    if (state.layout === 'mobile') {
      let tabShift = 0;
      if (state.sheetOpen && state.mobileActiveId && state.mobileActiveId !== toolId) {
        const previous = sessions.get(state.mobileActiveId);
        if (previous) parkHost(previous);
        const order = Array.from(sessions.values()).filter((item) => !item.closed).map((item) => item.id);
        const fromIndex = order.indexOf(state.mobileActiveId);
        const toIndex = order.indexOf(toolId);
        if (fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex) {
          tabShift = toIndex > fromIndex ? 1 : -1;
        }
      }
      state.mobileActiveId = toolId;
      state.sheetOpen = true;
      placeHost(session, sheetBody);
      ensureToolLoaded(session);
      syncUI();
      syncRouteTool(toolId);
      if (tabShift) playSheetSwap(tabShift);
      if (focus) sheet.focus({ preventScroll: true });
      return;
    }

    if (!session.rect) session.rect = computeWindowRect(session);
    applyWindowRect(session);
    placeHost(session, session.body);
    state.zTop += 1;
    state.activeId = toolId;
    session.el.style.setProperty('--mb-win-z', String(state.zTop));
    if (session.fromDockTimer) {
      clearTimeout(session.fromDockTimer);
      session.fromDockTimer = null;
    }
    const enteringFromDock = origin === 'dock' && !wasVisible;
    session.el.classList.toggle('is-from-dock', enteringFromDock);
    if (enteringFromDock) {
      session.fromDockTimer = setTimeout(() => {
        session.fromDockTimer = null;
        session.el.classList.remove('is-from-dock');
      }, MOTION.emphasis);
    } else if (!originRect && !wasVisible) {
      playWindowEnter(session);
    }
    ensureToolLoaded(session);
    syncUI();
    syncRouteTool(toolId);
    if (originRect && originRect.width && originRect.height) {
      playWindowExpand(session, originRect);
    }
    if (focus) session.el.focus({ preventScroll: true });
  }

  function minimizeSession(session) {
    if (!session || session.closed) return;
    const wasDesktopVisible = state.layout === 'desktop' && !session.minimized && !session.el.hidden;
    const oldRect = wasDesktopVisible ? session.el.getBoundingClientRect() : null;
    const wasSheetActive = state.layout === 'mobile' && state.mobileActiveId === session.id && !sheet.hidden;
    const sheetRect = wasSheetActive ? sheet.getBoundingClientRect() : null;
    const sheetSnapshot = sheetRect ? captureSheetSnapshot() : null;
    if (wasDesktopVisible) cancelSessionAnimation(session);
    if (state.layout === 'mobile' && state.mobileActiveId === session.id) {
      parkHost(session);
      state.mobileActiveId = null;
      state.sheetOpen = false;
    }
    session.minimized = true;
    if (state.activeId === session.id) state.activeId = null;
    syncUI();
    if (oldRect) flyGhostToDock(session, oldRect);
    if (sheetRect) playSheetCloseGhost(sheetRect, sheetSnapshot);
  }

  function closeSession(session) {
    if (!session) return;
    const wasDesktopVisible = state.layout === 'desktop' && !session.closed && !session.minimized && !session.el.hidden;
    const oldRect = wasDesktopVisible ? session.el.getBoundingClientRect() : null;
    const wasMobileActive = state.layout === 'mobile' && state.mobileActiveId === session.id;
    const sheetRect = wasMobileActive && !sheet.hidden ? sheet.getBoundingClientRect() : null;
    const sheetSnapshot = sheetRect ? captureSheetSnapshot() : null;
    if (wasDesktopVisible) cancelSessionAnimation(session);
    if (wasMobileActive) {
      parkHost(session);
      state.mobileActiveId = null;
      state.sheetOpen = false;
    }
    session.closed = true;
    session.minimized = false;
    if (!session.loaded) {
      session.loadToken += 1;
      session.loadPromise = null;
      disposeSessionProgress(session);
    }
    if (state.activeId === session.id) state.activeId = null;
    syncUI();
    if (getHashToolId() === session.id) {
      const topVisible = findTopVisibleWindow();
      syncRouteTool(topVisible?.id || null);
    }
    if (oldRect) playGhostClose(session, oldRect);
    if (sheetRect) playSheetCloseGhost(sheetRect, sheetSnapshot);
    const trigger = document.querySelector(`[data-mb-open="${session.id}"]`);
    if (wasMobileActive && trigger) trigger.focus({ preventScroll: true });
  }

  function findTopVisibleWindow() {
    let best = null;
    sessions.forEach((session) => {
      if (session.closed || session.minimized) return;
      const z = Number(session.el.style.getPropertyValue('--mb-win-z')) || 0;
      if (!best || z > best.z) best = { session, z };
    });
    return best ? best.session : null;
  }

  function toggleMaximize(session) {
    if (!session || state.layout !== 'desktop' || session.closed) return;
    const oldRect = session.el.hidden ? null : session.el.getBoundingClientRect();
    cancelSessionAnimation(session);
    if (session.fromDockTimer) {
      clearTimeout(session.fromDockTimer);
      session.fromDockTimer = null;
    }
    session.el.classList.remove('is-from-dock');
    session.maximized = !session.maximized;
    session.el.classList.toggle('is-maximized', session.maximized);
    updateWindowFocus();
    if (oldRect) playWindowFlip(session, oldRect, MOTION.standard);
  }

  function organizeWindows() {
    if (state.layout !== 'desktop') return;
    const list = Array.from(sessions.values()).filter((session) => !session.closed);
    if (!list.length) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(480, Math.max(240, vw - 32));
    const gap = 16;
    const top = clamp(Math.min(96, vh * 0.11), 12, Math.max(12, vh - 140));
    const oldRects = new Map();
    list.forEach((session) => {
      if (!session.minimized && !session.el.hidden) {
        oldRects.set(session.id, session.el.getBoundingClientRect());
      }
      cancelSessionAnimation(session);
      if (session.fromDockTimer) {
        clearTimeout(session.fromDockTimer);
        session.fromDockTimer = null;
      }
      session.el.classList.remove('is-from-dock');
      session.minimized = false;
      session.maximized = false;
      session.el.classList.remove('is-maximized');
    });
    if (list.length === 1) {
      list[0].rect = { left: Math.max(12, vw - w - 24), top };
    } else if (list.length === 2 && vw >= w * 2 + gap + 32) {
      const left = clamp(vw - w * 2 - gap - 24, 12, vw - w * 2 - gap - 12);
      list[0].rect = { left, top };
      list[1].rect = { left: left + w + gap, top };
    } else {
      let left = clamp(vw - w - 24, 12, Math.max(12, vw - w - 12));
      let y = top;
      list.forEach((session) => {
        session.rect = { left, top: y };
        left = Math.max(12, left - 32);
        y = clamp(y + 30, 12, Math.max(12, vh - 72));
      });
    }
    if (!list.some((session) => session.id === state.activeId)) {
      state.activeId = list[list.length - 1].id;
    }
    state.zTop += 1;
    const current = sessions.get(state.activeId) || list[list.length - 1];
    current.el.style.setProperty('--mb-win-z', String(state.zTop));
    syncUI();
    list.forEach((session) => {
      const oldRect = oldRects.get(session.id);
      if (oldRect) playWindowFlip(session, oldRect, MOTION.standard);
      else playWindowEnter(session);
    });
    current.el.focus({ preventScroll: true });
  }

  function minimizeAll() {
    if (state.layout !== 'desktop') return;
    const list = Array.from(sessions.values()).filter((session) => !session.closed);
    const oldRects = new Map();
    list.forEach((session) => {
      if (!session.minimized && !session.el.hidden) {
        oldRects.set(session.id, session.el.getBoundingClientRect());
      }
      cancelSessionAnimation(session);
      session.minimized = true;
    });
    state.activeId = null;
    syncUI();
    list.forEach((session, index) => {
      const oldRect = oldRects.get(session.id);
      if (oldRect) flyGhostToDock(session, oldRect, index * 40);
    });
  }

  /* ---------------- Dragging ---------------- */

  function stopDrag(session) {
    if (session.dragCleanup) {
      session.dragCleanup();
      session.dragCleanup = null;
    }
  }

  function beginDrag(event, session, bar) {
    if (state.layout !== 'desktop' || session.maximized || session.closed) return;
    if (event.button !== 0 || event.target.closest('button')) return;
    stopDrag(session);
    cancelSessionAnimation(session);
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = session.rect?.left ?? 12;
    const startTop = session.rect?.top ?? 12;
    const pointerId = event.pointerId;
    let moved = false;
    try { bar.setPointerCapture(pointerId); } catch {}

    const onMove = (moveEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;
      session.el.classList.add('is-dragging');
      session.rect = { left: startLeft + dx, top: startTop + dy };
      applyWindowRect(session);
    };
    const finish = (endEvent) => {
      if (endEvent.pointerId !== undefined && endEvent.pointerId !== pointerId) return;
      session.el.classList.remove('is-dragging');
      try { bar.releasePointerCapture(pointerId); } catch {}
      bar.removeEventListener('pointermove', onMove);
      bar.removeEventListener('pointerup', finish);
      bar.removeEventListener('pointercancel', finish);
      session.dragCleanup = null;
    };
    bar.addEventListener('pointermove', onMove);
    bar.addEventListener('pointerup', finish);
    bar.addEventListener('pointercancel', finish);
    session.dragCleanup = () => {
      bar.removeEventListener('pointermove', onMove);
      bar.removeEventListener('pointerup', finish);
      bar.removeEventListener('pointercancel', finish);
      try { bar.releasePointerCapture(pointerId); } catch {}
      session.el.classList.remove('is-dragging');
    };
    bringToFront(session);
  }

  /* ---------------- Viewport / layout changes ---------------- */

  function handleLayoutChange() {
    const next = isMobileViewport() ? 'mobile' : 'desktop';
    if (next === state.layout) {
      clampDesktopWindows();
      return;
    }
    const previous = state.layout;
    sessions.forEach((session) => cancelSessionAnimation(session));
    if (previous === 'desktop' && next === 'mobile') {
      const current = activeDesktopSession();
      state.layout = 'mobile';
      if (current) {
        state.mobileActiveId = current.id;
        state.sheetOpen = true;
      } else {
        state.mobileActiveId = null;
        state.sheetOpen = false;
      }
      state.activeId = null;
    } else {
      const active = sessions.get(state.mobileActiveId);
      parkSheetHosts();
      if (active && !active.closed) active.minimized = false;
      state.layout = 'desktop';
      state.sheetOpen = false;
      state.mobileActiveId = null;
      state.activeId = active && !active.closed ? active.id : null;
      if (state.activeId) {
        state.zTop += 1;
        active.el.style.setProperty('--mb-win-z', String(state.zTop));
      }
    }
    syncUI();
  }

  /* ---------------- Events ---------------- */

  container.addEventListener('click', (event) => {
    const filter = event.target.closest('[data-mb-filter]');
    if (filter) {
      const group = filter.dataset.mbFilterGroup;
      const value = filter.dataset.mbFilter;
      if (group === 'status') state.filterStatus = value;
      if (group === 'source') state.filterSource = value;
      applyFilters({ animateCards: true, animateCount: true });
      return;
    }
    const open = event.target.closest('[data-mb-open]');
    if (open) {
      openTool(open.dataset.mbOpen);
      return;
    }
    if (event.target.closest('[data-mb-reset]')) resetFilters();
  }, { signal });

  searchInput?.addEventListener('input', () => {
    state.query = searchInput.value;
    applyFilters({ animateCount: true });
  }, { signal });

  floatRoot.addEventListener('click', (event) => {
    const sheetMin = event.target.closest('[data-mb-sheet-min]');
    if (sheetMin) {
      const active = sessions.get(state.mobileActiveId);
      if (active) minimizeSession(active);
      return;
    }
    const sheetClose = event.target.closest('[data-mb-sheet-close]');
    if (sheetClose) {
      const active = sessions.get(state.mobileActiveId);
      if (active) closeSession(active);
      return;
    }
    const sheetTab = event.target.closest('[data-mb-sheet-tab]');
    if (sheetTab) {
      openTool(sheetTab.dataset.mbSheetTab, { origin: 'tab' });
      return;
    }
    if (event.target === scrim) {
      const active = sessions.get(state.mobileActiveId);
      if (active) minimizeSession(active);
      return;
    }
    const organize = event.target.closest('[data-mb-organize]');
    if (organize) {
      organizeWindows();
      return;
    }
    const minAll = event.target.closest('[data-mb-min-all]');
    if (minAll) {
      minimizeAll();
      return;
    }
    const dockItem = event.target.closest('[data-mb-dock-item]');
    if (dockItem) {
      openTool(dockItem.dataset.mbDockItem, { origin: 'dock' });
      return;
    }
    const win = event.target.closest('[data-mb-win]');
    if (win) {
      const session = sessions.get(win.dataset.mbWin);
      if (!session) return;
      if (event.target.closest('[data-mb-win-min]')) {
        minimizeSession(session);
        return;
      }
      if (event.target.closest('[data-mb-win-max]')) {
        toggleMaximize(session);
        bringToFront(session);
        return;
      }
      if (event.target.closest('[data-mb-win-close]')) {
        closeSession(session);
        return;
      }
      bringToFront(session);
    }
  }, { signal });

  floatRoot.addEventListener('pointerdown', (event) => {
    const win = event.target.closest('[data-mb-win]');
    if (!win) {
      const dockItem = event.target.closest('[data-mb-dock-item]');
      if (dockItem) return;
      return;
    }
    const session = sessions.get(win.dataset.mbWin);
    if (!session) return;
    bringToFront(session);
    if (event.target.closest('[data-mb-drag]')) beginDrag(event, session, event.target.closest('[data-mb-drag]'));
  }, { signal });

  floatRoot.addEventListener('dblclick', (event) => {
    const bar = event.target.closest('[data-mb-drag]');
    if (!bar || event.target.closest('button')) return;
    const win = event.target.closest('[data-mb-win]');
    if (!win) return;
    const session = sessions.get(win.dataset.mbWin);
    if (session) toggleMaximize(session);
  }, { signal });

  window.addEventListener('resize', handleLayoutChange, { signal });
  window.matchMedia('(max-width: 900px)').addEventListener('change', handleLayoutChange, { signal });
  window.matchMedia('(max-height: 540px) and (orientation: landscape)').addEventListener('change', handleLayoutChange, { signal });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || document.documentElement.classList.contains('is-command-open')) return;
    if (state.layout === 'mobile' && state.sheetOpen) {
      const active = sessions.get(state.mobileActiveId);
      if (active) {
        event.preventDefault();
        minimizeSession(active);
      }
    } else if (state.layout === 'desktop' && state.activeId) {
      const active = sessions.get(state.activeId);
      if (active && !active.minimized) {
        event.preventDefault();
        minimizeSession(active);
      }
    }
  }, { signal });

  /* ---------------- Boot ---------------- */

  renderCards();
  syncUI();

  if (requestedToolId) {
    if (MINI_TOOLS.some((item) => item.id === requestedToolId)) {
      openTool(requestedToolId, { origin: 'route' });
    } else {
      syncRouteTool(null);
    }
  } else {
    document.title = '小工具舱 · looseck';
  }

  const cached = readWeatherCache();
  if (cached) renderWeatherSummary({ data: cached.data, source: 'cache', fetchedAt: cached.fetchedAt });
  fetchWeather({ force: false }).then((result) => {
    if (disposed) return;
    renderWeatherSummary(result);
  }).catch(() => {});

  return function cleanup() {
    if (disposed) return;
    disposed = true;
    abort.abort();
    cancelWeatherFetch();
    sessions.forEach((session) => {
      cancelSessionAnimation(session);
      if (session.fromDockTimer) clearTimeout(session.fromDockTimer);
      if (session.dragCleanup) {
        try { session.dragCleanup(); } catch {}
      }
      disposeSessionProgress(session);
      if (typeof session.cleanup === 'function') {
        try { session.cleanup(); } catch (error) { console.error('[LOOSECK] 小工具清理失败：', error); }
      }
    });
    sessions.clear();
    document.documentElement.classList.remove('is-mini-sheet-open');
    floatRoot.remove();
  };
}
