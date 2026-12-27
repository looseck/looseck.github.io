import { GAMES, TOOLS } from './data.js';
import { escapeHTML } from './shared/dom.js';
import { initClickFx } from './shared/click-fx.js';
import { initHeroTitle3D } from './shared/hero-title-3d.js';
import { initNavIndicator } from './shared/nav-indicator.js';
import { installPageTitles3D } from './shared/page-title-3d.js';
import { initSiteFlow } from './shared/site-flow.js';
import { initBaseTerminal } from './shared/base-terminal.js';
import { initCommandPalette } from './shared/command-palette.js';
import { initAppearance } from './shared/appearance.js';
import { initEdgeRail } from './shared/edge-rail.js';
import { initMobileNav } from './shared/mobile-nav.js';

/* --------------------------------------------------------------------------
   Module registry
   Modules are loaded only when their detail route is opened.
   To add a module: append metadata to data.js, append one line below, create
   the module JS/CSS pair, and register its stylesheet path in MODULE_STYLES.
   -------------------------------------------------------------------------- */

const GAME_MODULES = Object.freeze({
  snake: () => import('./modules/games/snake.js'),
  'number-merge': () => import('./modules/games/number-merge.js')
});

const TOOL_MODULES = Object.freeze({
  electricity: () => import('./modules/tools/electricity.js'),
  cooling: () => import('./modules/tools/cooling.js')
});

// 立绘馆：一份数据文件 + 一个路由模块，同时承载列表（#gallery）与详情（#gallery/{heroId}）。
const GALLERY_STYLES = 'modules/gallery/gallery.css';
const GALLERY_MODULE = () => import('./modules/gallery/gallery.js');

// Module stylesheets are injected only when their detail route is opened, so
// the landing page is not blocked by styles for modules the visitor never uses.
const MODULE_STYLES = Object.freeze({
  game: {
    snake: 'modules/games/snake.css',
    'number-merge': 'modules/games/number-merge.css'
  },
  tool: {
    electricity: 'modules/tools/electricity.css',
    cooling: 'modules/tools/cooling.css'
  }
});

const pendingStyles = new Map();

function loadStyleHref(href) {
  if (!href) return Promise.resolve();

  if (pendingStyles.has(href)) return pendingStyles.get(href);

  const promise = new Promise((resolve) => {
    const existing = document.querySelector(`link[data-module-style="${href}"]`);
    if (existing) {
      resolve();
      return;
    }

    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.moduleStyle = href;
    link.onload = () => resolve();
    link.onerror = () => {
      console.warn(`[LOOSECK] Failed to load stylesheet: ${href}`);
      resolve();
    };
    document.head.append(link);
  });

  pendingStyles.set(href, promise);
  return promise;
}

function loadModuleStyle(kind, id) {
  return loadStyleHref(MODULE_STYLES[kind]?.[id]);
}

const BASE_TITLE = 'looseck';
const VIEW_NAMES = {
  portals: '首页',
  arcade: '游戏大厅',
  game: '游戏详情',
  tools: '工具箱',
  tool: '工具详情',
  about: '关于我',
  gallery: '立绘馆'
};

const sections = new Map(
  Array.from(document.querySelectorAll('main section[data-view]')).map((section) => [
    section.dataset.view,
    section
  ])
);

const gameList = document.getElementById('game-list');
const toolList = document.getElementById('tool-list');
const gameViewRoot = document.getElementById('game-view-root');
const toolViewRoot = document.getElementById('tool-view-root');
const galleryViewRoot = document.getElementById('gallery-view-root');
const navLinks = Array.from(document.querySelectorAll('[data-nav]'));
const skipLink = document.querySelector('[data-skip-link]');
const siteHeader = document.querySelector('.site-header');
const gameSwitchDialog = document.getElementById('game-switch-confirm');
let navIndicator = null;
let baseTerminal = null;
let lastRoute = null;
let pendingGameSwitchTarget = null;
let gameWasRunningBeforeConfirm = false;

const zhCollator = new Intl.Collator('zh-CN', {
  sensitivity: 'base',
  numeric: true
});

let cleanupCurrent = null;
let routeVersion = 0;
let viewLeaveTimer = 0;
let viewEnterTimer = 0;
let headerScrollFrame = 0;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* --------------------------------------------------------------------------
   Sorting
   -------------------------------------------------------------------------- */

export function sortItems(items) {
  if (!Array.isArray(items)) return [];

  return items
    .filter((item) => item && item.status !== 'hidden')
    .slice()
    .sort((first, second) => {
      // A WIP module must always stay at the bottom, even when marked featured.
      const firstWip = first.status === 'wip' ? 1 : 0;
      const secondWip = second.status === 'wip' ? 1 : 0;
      if (firstWip !== secondWip) return firstWip - secondWip;

      const firstFeatured = first.featured === true ? 0 : 1;
      const secondFeatured = second.featured === true ? 0 : 1;
      if (firstFeatured !== secondFeatured) return firstFeatured - secondFeatured;

      const firstOrder = Number.isFinite(first.order) ? first.order : 999;
      const secondOrder = Number.isFinite(second.order) ? second.order : 999;
      if (firstOrder !== secondOrder) return firstOrder - secondOrder;

      return zhCollator.compare(String(first.title || ''), String(second.title || ''));
    });
}

/* --------------------------------------------------------------------------
   Card list rendering
   -------------------------------------------------------------------------- */

export function renderCardList(root, items, kind) {
  if (!(root instanceof HTMLElement)) return;

  const visibleItems = sortItems(items);
  const emptyState = getOrCreateEmptyState(root);

  if (!visibleItems.length) {
    root.innerHTML = '';
    root.hidden = true;
    emptyState.hidden = false;
    return;
  }

  emptyState.hidden = true;
  root.hidden = false;

  const codePrefix = kind === 'game' ? 'GAME' : 'TOOL';
  const cards = visibleItems.map((item, index) => renderCardMarkup(item, kind, index, codePrefix));
  root.innerHTML = cards.join('');
}

function renderCardMarkup(item, kind, index, codePrefix) {
  const isAvailable = item.status === 'available';
  const statusText = getStatusText(kind, item.status);
  const title = escapeHTML(item.title);
  const summary = escapeHTML(item.summary);
  const id = escapeHTML(item.id);
  const accent = sanitizeAccent(item.accent);
  const route = kind === 'game' ? 'game' : 'tool';
  const indexLabel = `${codePrefix}_${String(index + 1).padStart(2, '0')}`;
  const anchorLabel = escapeHTML(`${item.title}，${statusText}`);
  const tags = (Array.isArray(item.tags) ? item.tags : [])
    .slice(0, 4)
    .map((tag) => `<li class="module-card__tag">${escapeHTML(tag)}</li>`)
    .join('');

  const coverMarkup = item.cover
    ? `<img class="module-card__img" src="${escapeHTML(item.cover)}" alt="" width="400" height="225" loading="lazy" decoding="async">`
    : '';

  const mediaMarkup = `
    <div class="module-card__media" aria-hidden="true">
      <span class="module-card__fallback"></span>
      ${coverMarkup}
      <span class="module-card__media-grid"></span>
      <span class="module-card__index">${indexLabel}</span>
    </div>
  `;

  const bodyMarkup = `
    <div class="module-card__body">
      <h3 class="module-card__title">${title}</h3>
      <p class="module-card__summary">${summary}</p>
      <ul class="module-card__tags" aria-label="技术标签">${tags}</ul>
    </div>
    <div class="module-card__status">
      <span class="module-card__status-text">${statusText}</span>
      ${isAvailable ? '<span class="module-card__arrow" aria-hidden="true">→</span>' : ''}
    </div>
  `;

  const content = mediaMarkup + bodyMarkup;
  const cardClasses = `module-card${isAvailable ? '' : ' module-card--wip'}`;
  const style = `--accent: ${accent}; --i: ${index};`;

  if (isAvailable) {
    return `
      <li class="${cardClasses}" style="${style}">
        <a class="module-card__link" href="#${route}/${id}" aria-label="${anchorLabel}">
          ${content}
        </a>
      </li>
    `;
  }

  return `
    <li class="${cardClasses}" style="${style}">
      <div class="module-card__link" aria-disabled="true">
        ${content}
      </div>
    </li>
  `;
}

function getOrCreateEmptyState(root) {
  let emptyState = root.nextElementSibling;
  if (emptyState && emptyState.matches(`[data-empty-for="${root.id}"]`)) {
    return emptyState;
  }

  emptyState = document.createElement('p');
  emptyState.className = 'module-empty';
  emptyState.dataset.emptyFor = root.id;
  emptyState.textContent = '暂无接入模块';
  root.insertAdjacentElement('afterend', emptyState);
  return emptyState;
}

function getStatusText(kind, status) {
  if (status === 'wip') return '开发中';
  if (status === 'available') return kind === 'game' ? '可玩' : '可用';
  return '开发中';
}

function sanitizeAccent(value) {
  const candidate = String(value || '').trim();
  if (
    /^#[0-9a-f]{3,8}$/i.test(candidate) ||
    /^rgba?\(\s*[\d.\s,%]+\)$/i.test(candidate) ||
    /^hsla?\(\s*[\d.\s,%deg]+\)$/i.test(candidate)
  ) {
    return escapeHTML(candidate);
  }
  return '#00e5ff';
}

/* --------------------------------------------------------------------------
   Detail views & dynamic module mounting
   -------------------------------------------------------------------------- */

export function renderModule(kind, id) {
  const isGame = kind === 'game';
  const collection = isGame ? GAMES : TOOLS;
  const registry = isGame ? GAME_MODULES : TOOL_MODULES;
  const root = isGame ? gameViewRoot : toolViewRoot;
  const listRoute = isGame ? '#arcade' : '#tools';
  const listLabel = isGame ? '游戏大厅' : '工具箱';
  const currentVersion = routeVersion;
  const item = collection.find((entry) => entry.id === id);

  if (!root) return;
  root.replaceChildren();

  if (!item) {
    root.innerHTML = renderDetailShell({
      listRoute,
      listLabel,
      kicker: isGame ? 'ARCADE // UNKNOWN_MODULE' : 'UTIL // UNKNOWN_MODULE',
      title: '模块不存在',
      summary: '这个坐标没有对应的模块。它可能已经被移除，或者链接拼写有误。',
      status: 'missing',
      tags: [],
      activeId: id,
      body: '<p class="module-load-state">请返回列表检查可用模块。</p>'
    });
    return;
  }

  const loadState = item.status === 'wip'
    ? `<div class="module-load-state" role="status"><strong>正在接入中</strong><span>该模块仍在组装，完成后会出现在这里。</span></div>`
    : '<p class="module-load-state" role="status">正在加载模块…</p>';

  root.innerHTML = renderDetailShell({
    listRoute,
    listLabel,
    kicker: isGame ? 'ARCADE // GAME_MODULE' : 'UTIL // TOOL_MODULE',
    title: item.title,
    summary: item.summary,
    status: item.status,
    tags: item.tags,
    activeId: item.id,
    body: loadState
  });

  if (item.status === 'wip') return;

  const loader = registry[id];
  if (typeof loader !== 'function') {
    setDetailError(root, listRoute, listLabel, '模块未注册', '列表数据与模块注册表不一致，暂时无法进入。', id);
    return;
  }

  Promise.all([loadModuleStyle(kind, id), loader()])
    .then(([, module]) => {
      if (currentVersion !== routeVersion) return;

      if (
        !module ||
        module.id !== item.id ||
        module.title !== item.title ||
        module.status !== item.status ||
        typeof module.mount !== 'function'
      ) {
        throw new Error('Module metadata does not match data.js or the registry.');
      }

      const mountElement = root.querySelector('[data-module-mount]');
      if (!mountElement) return;

      const cleanup = module.mount(mountElement);
      if (typeof cleanup !== 'function') {
        throw new Error('mount(container) must return a cleanup function.');
      }

      if (currentVersion !== routeVersion) {
        cleanup();
        return;
      }

      cleanupCurrent = cleanup;
    })
    .catch((error) => {
      if (currentVersion !== routeVersion) return;
      console.error(`[LOOSECK] Failed to mount ${kind}/${id}:`, error);
      setDetailError(root, listRoute, listLabel, '模块加载失败', '模块没有正确完成挂载，请返回后重试。', id);
    });
}

function renderDetailShell({ listRoute, listLabel, kicker, title, summary, status, tags, activeId, body }) {
  const kind = listRoute === '#arcade' ? 'game' : 'tool';
  const statusText = getDetailStatusText(kind, status);
  const isReady = status === 'available';
  const tagsMarkup = (tags || [])
    .map((tag) => `<li class="detail-tag">${escapeHTML(tag)}</li>`)
    .join('');
  const switcherMarkup = kind === 'game' ? renderGameSwitcher(activeId) : '';

  return `
    <div class="container detail-shell">
      <a class="view-back" href="${listRoute}">← 返回${listLabel}</a>
      <header class="detail-header">
        <p class="eyebrow">${escapeHTML(kicker)}</p>
        <h2 class="view-title detail-title" id="${listRoute === '#arcade' ? 'game' : 'tool'}-detail-title" tabindex="-1">${escapeHTML(title)}</h2>
        <p class="view-subtitle detail-summary">${escapeHTML(summary)}</p>
        <div class="detail-meta">
          <span class="detail-status detail-status--${isReady ? 'ready' : 'muted'}">${escapeHTML(statusText)}</span>
          <ul class="detail-tags" aria-label="技术标签">${tagsMarkup}</ul>
        </div>
      </header>
      ${switcherMarkup}
      <div class="detail-mount" data-module-mount>${body}</div>
    </div>
  `;
}

function renderGameSwitcher(activeId) {
  const games = sortItems(GAMES).filter((item) => item && item.status === 'available');
  const activeIsListed = games.some((item) => item.id === activeId);
  if (games.length < 2 && activeIsListed) return '';
  if (games.length === 0) return '';

  const itemsMarkup = games.map((game, index) => {
    const isCurrent = game.id === activeId;
    const accent = sanitizeAccent(game.accent);
    const code = `GAME_${String(index + 1).padStart(2, '0')}`;
    return `
      <a
        class="detail-game-switch__item${isCurrent ? ' is-current' : ''}"
        href="#game/${escapeHTML(game.id)}"
        data-game-switch="${escapeHTML(game.id)}"
        style="--accent: ${accent};"
        ${isCurrent ? 'aria-current="page"' : ''}
      >
        <span class="detail-game-switch__code">${code}</span>
        <span class="detail-game-switch__name">${escapeHTML(game.title)}</span>
        ${isCurrent ? '<span class="detail-game-switch__state">当前</span>' : ''}
      </a>
    `;
  }).join('');

  return `
    <nav class="detail-game-switch" aria-label="切换游戏" data-game-switch-bar>
      <span class="detail-game-switch__label" aria-hidden="true">GAME_SWITCH // ${String(games.length).padStart(2, '0')}</span>
      <div class="detail-game-switch__list">${itemsMarkup}</div>
    </nav>
  `;
}

function getDetailStatusText(kind, status) {
  if (status === 'available') return kind === 'game' ? '可玩' : '可用';
  if (status === 'wip') return '开发中';
  if (status === 'error') return '加载失败';
  return '不可用';
}

function setDetailError(root, listRoute, listLabel, title, message, activeId = null) {
  if (!root) return;
  root.innerHTML = renderDetailShell({
    listRoute,
    listLabel,
    kicker: 'SYSTEM // MODULE_ERROR',
    title,
    summary: message,
    status: 'error',
    tags: [],
    activeId,
    body: `<p class="module-load-state module-load-state--error" role="alert">${escapeHTML(message)}</p>`
  });
}

/* --------------------------------------------------------------------------
   Gallery (立绘馆): list + detail share one module; detail id is a hero slug.
   -------------------------------------------------------------------------- */

function renderGallery(heroId, { restoreListScroll = false } = {}) {
  const root = galleryViewRoot;
  if (!root) return;

  root.innerHTML = '<p class="module-load-state" role="status">正在加载立绘馆…</p>';

  const currentVersion = routeVersion;
  Promise.all([loadStyleHref(GALLERY_STYLES), GALLERY_MODULE()])
    .then(([, module]) => {
      if (currentVersion !== routeVersion) return;
      if (!module || module.id !== 'gallery' || typeof module.mount !== 'function') {
        throw new Error('Gallery module metadata does not match the registry.');
      }

      const cleanup = module.mount(root, {
        heroId: heroId || null,
        restoreListScroll: restoreListScroll === true
      });
      if (typeof cleanup !== 'function') {
        throw new Error('Gallery mount(container, context) must return a cleanup function.');
      }

      if (currentVersion !== routeVersion) {
        cleanup();
        return;
      }

      cleanupCurrent = cleanup;
    })
    .catch((error) => {
      if (currentVersion !== routeVersion) return;
      console.error('[LOOSECK] Failed to mount gallery:', error);
      root.innerHTML = '<p class="module-load-state module-load-state--error" role="alert">立绘馆模块加载失败，请刷新页面后重试。</p>';
    });
}

function cleanupModule() {
  if (typeof cleanupCurrent === 'function') {
    try {
      cleanupCurrent();
    } catch (error) {
      console.error('[LOOSECK] Module cleanup failed:', error);
    }
  }
  cleanupCurrent = null;
}

function resetModuleViewClasses(section) {
  if (!(section instanceof HTMLElement)) return;
  const moduleClasses = Array.from(section.classList).filter((name) => name.startsWith('mod-'));
  if (moduleClasses.length) section.classList.remove(...moduleClasses);
}

/* --------------------------------------------------------------------------
   Routing
   -------------------------------------------------------------------------- */

export function parseHash(hashValue = window.location.hash) {
  const rawHash = String(hashValue || '').replace(/^#/, '');

  if (!rawHash || rawHash === 'portals') {
    return { view: 'portals', id: null, invalid: false };
  }
  if (rawHash === 'arcade') {
    return { view: 'arcade', id: null, invalid: false };
  }
  if (rawHash === 'tools') {
    return { view: 'tools', id: null, invalid: false };
  }
  if (rawHash === 'about') {
    return { view: 'about', id: null, invalid: false };
  }
  if (rawHash === 'gallery') {
    return { view: 'gallery', id: null, invalid: false };
  }

  const galleryMatch = rawHash.match(/^gallery\/([a-z0-9_]+)$/);
  if (galleryMatch) {
    return { view: 'gallery', id: galleryMatch[1], invalid: false };
  }

  const gameMatch = rawHash.match(/^game\/([a-z][a-z-]*)$/);
  if (gameMatch) {
    return { view: 'game', id: gameMatch[1], invalid: false };
  }

  const toolMatch = rawHash.match(/^tool\/([a-z][a-z-]*)$/);
  if (toolMatch) {
    return { view: 'tool', id: toolMatch[1], invalid: false };
  }

  return { view: 'portals', id: null, invalid: true };
}

export function setDocumentTitle(view, slug) {
  let title = BASE_TITLE;

  if (view === 'arcade') title = '游戏大厅 · looseck';
  if (view === 'tools') title = '工具箱 · looseck';
  if (view === 'about') title = '关于我 · looseck';
  if (view === 'gallery') title = '立绘馆 · looseck';

  if (view === 'game') {
    const item = GAMES.find((entry) => entry.id === slug);
    title = item ? `${item.title} · looseck` : '模块不存在 · looseck';
  }

  if (view === 'tool') {
    const item = TOOLS.find((entry) => entry.id === slug);
    title = item ? `${item.title} · looseck` : '模块不存在 · looseck';
  }

  document.title = title;
}

export function route() {
  const currentVersion = ++routeVersion;
  const previousView = document.body.dataset.view || null;
  const previousSection = previousView ? sections.get(previousView) : null;
  const parsed = parseHash();
  const previousRoute = lastRoute;
  lastRoute = parsed;
  const restoreGalleryListScroll = Boolean(
    previousRoute &&
      previousRoute.view === 'gallery' &&
      previousRoute.id &&
      parsed.view === 'gallery' &&
      !parsed.id
  );

  // A history navigation while the switch guard is open should not leave a
  // stale dialog over the next route or resume a disposed game module.
  if (gameSwitchDialog?.open) {
    pendingGameSwitchTarget = null;
    gameWasRunningBeforeConfirm = false;
    gameSwitchDialog.close('route');
  }

  // Always clean module listeners/timers before switching view classes.
  // Keep its last DOM frame until the leave transition ends: clearing a tall
  // dynamic view synchronously collapses its leaving section to padding and
  // causes a visible jump during the cross-fade.
  cleanupModule();

  if (parsed.invalid) {
    // Normalize invalid hashes through the hash itself, not a hand-rolled
    // History API router. The subsequent hashchange is idempotent.
    if (window.location.hash !== '#portals') {
      window.location.replace('#portals');
    }
  }

  const activeView = parsed.view;
  const activeSection = sections.get(activeView);
  const isViewChange = Boolean(previousView && previousView !== activeView && !prefersReducedMotion);
  const dynamicViews = {
    game: { root: gameViewRoot, section: sections.get('game') },
    tool: { root: toolViewRoot, section: sections.get('tool') },
    gallery: { root: galleryViewRoot, section: sections.get('gallery') }
  };
  const shouldDeferLeaveDom = isViewChange && Boolean(previousSection);
  const leavingDynamicView = shouldDeferLeaveDom ? dynamicViews[previousView] : null;

  Object.values(dynamicViews).forEach(({ root, section }) => {
    if (!root || root === leavingDynamicView?.root) return;
    root.replaceChildren();
    resetModuleViewClasses(section);
  });

  window.clearTimeout(viewLeaveTimer);
  window.clearTimeout(viewEnterTimer);

  sections.forEach((section, name) => {
    if (name === activeView) return;

    if (isViewChange && name === previousView && !section.hidden) {
      section.classList.remove('is-entering');
      section.classList.add('is-leaving');
      section.inert = true;
      section.setAttribute('inert', '');
      section.setAttribute('aria-hidden', 'true');
      return;
    }

    section.classList.remove('is-entering', 'is-leaving');
    section.hidden = true;
    section.inert = false;
    section.removeAttribute('inert');
    section.removeAttribute('aria-hidden');
  });

  if (activeSection) {
    activeSection.hidden = false;
    activeSection.inert = false;
    activeSection.removeAttribute('inert');
    activeSection.removeAttribute('aria-hidden');
    activeSection.classList.remove('is-leaving');

    if (isViewChange) {
      activeSection.classList.remove('is-entering');
      void activeSection.offsetWidth;
      activeSection.classList.add('is-entering');
      viewEnterTimer = window.setTimeout(() => {
        if (currentVersion === routeVersion) {
          activeSection.classList.remove('is-entering');
        }
      }, 300);
    } else {
      activeSection.classList.remove('is-entering');
    }
  }

  if (isViewChange && previousSection) {
    viewLeaveTimer = window.setTimeout(() => {
      if (currentVersion !== routeVersion) return;
      previousSection.hidden = true;
      previousSection.classList.remove('is-leaving');
      previousSection.inert = false;
      previousSection.removeAttribute('inert');
      previousSection.removeAttribute('aria-hidden');
      if (leavingDynamicView?.root?.isConnected) leavingDynamicView.root.replaceChildren();
      resetModuleViewClasses(previousSection);
    }, 200);
  }

  if (activeView === 'arcade') {
    renderCardList(gameList, GAMES, 'game');
  }
  if (activeView === 'tools') {
    renderCardList(toolList, TOOLS, 'tool');
  }
  if (activeView === 'game' || activeView === 'tool') {
    renderModule(activeView, parsed.id);
  }
  if (activeView === 'gallery') {
    renderGallery(parsed.id, { restoreListScroll: restoreGalleryListScroll });
  }

  updateNav(activeView);

  if (currentVersion !== routeVersion) return;

  if (!restoreGalleryListScroll) {
    const root = document.documentElement;
    const previousScrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    root.style.scrollBehavior = previousScrollBehavior;
  }
  syncHeaderScroll();

  setDocumentTitle(activeView, parsed.id);

  const heading = activeSection?.querySelector('h2[tabindex="-1"]');
  if (heading) {
    heading.focus({ preventScroll: true });
  }

  document.body.dataset.view = activeView;
  baseTerminal?.setActive(activeView);
  window.dispatchEvent(new CustomEvent('viewentered', {
    detail: { view: activeView, id: parsed.id || null, initial: !previousView }
  }));
}

function updateNav(view) {
  const group = view === 'game' ? 'arcade' : view === 'tool' ? 'tools' : view;
  navLinks.forEach((link) => {
    if (link.dataset.nav === group) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
  navIndicator?.move(true);
}

function handleCardImageError(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.classList.contains('module-card__img')) {
    return;
  }
  image.hidden = true;
}

function handleCardImageLoad(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.classList.contains('module-card__img')) {
    return;
  }
  image.classList.add('is-loaded');
}

function syncHeaderScroll() {
  if (headerScrollFrame) {
    window.cancelAnimationFrame(headerScrollFrame);
    headerScrollFrame = 0;
  }
  if (!siteHeader) return;
  siteHeader.classList.toggle('is-scrolled', window.scrollY > 12);
}

function queueHeaderScrollSync() {
  if (headerScrollFrame) return;
  headerScrollFrame = window.requestAnimationFrame(syncHeaderScroll);
}

function initSkipLink() {
  if (!skipLink) return;
  skipLink.addEventListener('click', (event) => {
    event.preventDefault();
    const activeSection = sections.get(document.body.dataset.view || 'portals');
    const heading = activeSection?.querySelector('h2[tabindex="-1"]');
    if (heading) {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start' });
    } else {
      document.getElementById('main')?.focus({ preventScroll: true });
    }
  });
}

function getCurrentGameId() {
  return lastRoute && lastRoute.view === 'game' ? lastRoute.id : null;
}

function navigateToGame(targetId) {
  if (!targetId) return;
  const nextHash = `#game/${encodeURIComponent(targetId)}`;
  if (window.location.hash === nextHash) return;
  window.location.hash = nextHash;
}

function closeGameSwitchConfirm(accepted) {
  if (!gameSwitchDialog || !gameSwitchDialog.open) {
    pendingGameSwitchTarget = null;
    gameWasRunningBeforeConfirm = false;
    return;
  }
  gameSwitchDialog.close(accepted ? 'switch' : 'cancel');
}

function openGameSwitchConfirm(targetId) {
  const target = GAMES.find((item) => item.id === targetId);
  const targetName = target ? target.title : targetId;
  const api = cleanupCurrent;
  const canGuard = Boolean(gameSwitchDialog && typeof gameSwitchDialog.showModal === 'function');

  if (!canGuard) {
    const shouldSwitch = window.confirm(
      `当前对局尚未结束，切换到「${targetName}」会放弃本局进度。确定切换吗？`
    );
    if (shouldSwitch) navigateToGame(targetId);
    return;
  }

  if (gameSwitchDialog.open) return;

  pendingGameSwitchTarget = targetId;
  const targetEl = gameSwitchDialog.querySelector('[data-game-confirm-target]');
  if (targetEl) targetEl.textContent = targetName;

  gameWasRunningBeforeConfirm = Boolean(
    typeof api === 'function' &&
      typeof api.suspend === 'function' &&
      api.suspend() === true
  );

  gameSwitchDialog.returnValue = '';
  document.documentElement.classList.add('is-game-confirm-open');
  gameSwitchDialog.showModal();
  const cancelButton = gameSwitchDialog.querySelector('[data-game-confirm-cancel]');
  cancelButton?.focus({ preventScroll: true });
}

function initGameSwitcher() {
  if (gameViewRoot) {
    gameViewRoot.addEventListener('click', (event) => {
      const link = event.target.closest('a[data-game-switch]');
      if (!(link instanceof HTMLAnchorElement)) return;
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const targetId = link.dataset.gameSwitch;
      if (!targetId) return;

      if (targetId === getCurrentGameId()) {
        event.preventDefault();
        return;
      }

      const api = cleanupCurrent;
      const inProgress = Boolean(
        typeof api === 'function' &&
          typeof api.isInProgress === 'function' &&
          api.isInProgress() === true
      );
      if (!inProgress) return;

      event.preventDefault();
      openGameSwitchConfirm(targetId);
    });
  }

  if (!gameSwitchDialog) return;

  gameSwitchDialog.addEventListener('click', (event) => {
    if (event.target === gameSwitchDialog) closeGameSwitchConfirm(false);
  });
  gameSwitchDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeGameSwitchConfirm(false);
  });
  gameSwitchDialog.addEventListener('close', () => {
    document.documentElement.classList.remove('is-game-confirm-open');
    const targetId = pendingGameSwitchTarget;
    const accepted = gameSwitchDialog.returnValue === 'switch';
    pendingGameSwitchTarget = null;

    if (accepted && targetId) {
      gameWasRunningBeforeConfirm = false;
      navigateToGame(targetId);
      return;
    }

    if (gameWasRunningBeforeConfirm) {
      gameWasRunningBeforeConfirm = false;
      const api = cleanupCurrent;
      if (typeof api === 'function' && typeof api.resume === 'function') {
        api.resume();
      }
    }
  });

  gameSwitchDialog.querySelector('[data-game-confirm-cancel]')?.addEventListener('click', () => {
    closeGameSwitchConfirm(false);
  });
  gameSwitchDialog.querySelector('[data-game-confirm-accept]')?.addEventListener('click', () => {
    closeGameSwitchConfirm(true);
  });
}

function init() {
  if (sections.size !== 7) {
    console.error('[LOOSECK] Expected 7 data-view sections.');
  }

  initClickFx();
  initSiteFlow();
  initAppearance();
  initEdgeRail();
  initHeroTitle3D();
  installPageTitles3D();
  baseTerminal = initBaseTerminal();
  initCommandPalette();
  initGameSwitcher();
  navIndicator = initNavIndicator();
  initMobileNav();
  gameList?.addEventListener('error', handleCardImageError, true);
  toolList?.addEventListener('error', handleCardImageError, true);
  gameList?.addEventListener('load', handleCardImageLoad, true);
  toolList?.addEventListener('load', handleCardImageLoad, true);
  window.addEventListener('scroll', queueHeaderScrollSync, { passive: true });
  window.addEventListener('resize', queueHeaderScrollSync, { passive: true });
  initSkipLink();

  window.addEventListener('hashchange', route);
  route();
}

init();
