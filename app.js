import { GAMES, TOOLS, MINI_BAY_TOOLS, RNG_TOOLS } from './data.js';
import { MOTION } from './shared/motion.js';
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
import { enhanceSelect } from './shared/select.js';
import { readJSON, writeJSON } from './shared/storage.js';
import { initModeIndicator } from './shared/mode-indicator.js';
import { createLoadProgress, yieldForMount } from './shared/load-progress.js';

/* --------------------------------------------------------------------------
   Module registry
   Modules are loaded only when their detail route is opened.
   To add a module: append metadata to data.js, append one line below, create
   the module JS/CSS pair, and register its stylesheet path in MODULE_STYLES.
   -------------------------------------------------------------------------- */

const GAME_MODULES = Object.freeze({
  snake: () => import('./modules/games/snake.js'),
  'number-merge': () => import('./modules/games/number-merge.js'),
  freecell: () => import('./modules/games/freecell.js'),
  wuyiba: () => import('./modules/games/wuyiba.js'),
  'reflex-lab': () => import('./modules/games/reflex-lab.js'),
  sudoku: () => import('./modules/games/sudoku.js'),
  'cat-command': () => import('./modules/games/cat-command.js'),
  'toybox-blaster': () => import('./modules/games/toybox-blaster.js'),
  'cyber-fishing': () => import('./modules/games/cyber-fishing.js'),
  'void-gacha': () => import('./modules/games/void-gacha.js'),
  'whale-eater': () => import('./modules/games/whale-eater.js'),
  'brick-blocks': () => import('./modules/games/brick-blocks.js'),
  'tank-battle': () => import('./modules/games/tank-battle.js'),
  galaxian: () => import('./modules/games/galaxian.js')
});

const TOOL_MODULES = Object.freeze({
  electricity: () => import('./modules/tools/electricity.js'),
  cooling: () => import('./modules/tools/cooling.js'),
  'mini-bay': () => import('./modules/tools/mini-bay.js'),
  'rng-arcade': () => import('./modules/tools/rng-arcade.js'),
  garden: () => import('./modules/tools/garden.js'),
  'cyber-muyu': () => import('./modules/tools/cyber-muyu.js'),
  'rain-window': () => import('./modules/tools/rain-window.js')
});

// 立绘馆：一份数据文件 + 一个路由模块，同时承载列表（#gallery）与详情（#gallery/{heroId}）。
const GALLERY_STYLES = 'modules/gallery/gallery.css';
const GALLERY_MODULE = () => import('./modules/gallery/gallery.js');

// Module stylesheets are injected only when their detail route is opened, so
// the landing page is not blocked by styles for modules the visitor never uses.
const MODULE_STYLES = Object.freeze({
  game: {
    snake: 'modules/games/snake.css',
    'number-merge': 'modules/games/number-merge.css',
    freecell: 'modules/games/freecell.css',
    wuyiba: 'modules/games/wuyiba.css',
    'reflex-lab': 'modules/games/reflex-lab.css',
    sudoku: 'modules/games/sudoku.css',
    'cat-command': 'modules/games/cat-command.css',
    'toybox-blaster': 'modules/games/toybox-blaster.css',
    'cyber-fishing': 'modules/games/cyber-fishing.css',
    'void-gacha': 'modules/games/void-gacha.css',
    'whale-eater': 'modules/games/whale-eater.css',
    'brick-blocks': 'modules/games/brick-blocks.css',
    'tank-battle': 'modules/games/tank-battle.css',
    galaxian: 'modules/games/galaxian.css'
  },
  tool: {
    electricity: 'modules/tools/electricity.css',
    cooling: 'modules/tools/cooling.css',
    'mini-bay': 'modules/tools/mini-bay.css',
    'rng-arcade': 'modules/tools/rng-arcade.css',
    garden: 'modules/tools/garden.css',
    'cyber-muyu': 'modules/tools/cyber-muyu.css',
    'rain-window': 'modules/tools/rain-window.css'
  }
});

// 工具详情下允许 #tool/<collection>/<subId> 子路径的合集型模块。
const SUB_TOOL_COLLECTIONS = new Set(['mini-bay', 'rng-arcade']);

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

// Classic arcade cabinets share one chassis stylesheet (shared/arcade-shell.css)
// that is injected ahead of the module stylesheet, only when that game opens.
const ARCADE_CABINET_STYLE = 'shared/arcade-shell.css';
// 2048 已改为 2014 简洁网页风，不再注入机柜外壳；数独仍走机柜。
// 数独已改为报纸谜题版面风，不再注入机柜外壳；当前没有游戏使用街机机柜。
const ARCADE_CABINET_GAMES = new Set([]);
// 童年黄色砖块游戏机外壳：供后续经典小游戏复用的独立共享样式，不改霓虹街机机柜。
const BRICK_HANDHELD_STYLE = 'shared/brick-handheld.css';
const BRICK_HANDHELD_GAMES = new Set(['brick-blocks', 'snake', 'tank-battle', 'galaxian']);

function loadModuleStyle(kind, id) {
  const moduleStyle = MODULE_STYLES[kind]?.[id];
  if (kind === 'game') {
    const shared = [];
    if (ARCADE_CABINET_GAMES.has(id)) shared.push(loadStyleHref(ARCADE_CABINET_STYLE));
    if (BRICK_HANDHELD_GAMES.has(id)) shared.push(loadStyleHref(BRICK_HANDHELD_STYLE));
    if (shared.length) return Promise.all([...shared, loadStyleHref(moduleStyle)]);
  }
  return loadStyleHref(moduleStyle);
}

function beginLoadProgress(host, options) {
  if (activeLoadProgress) {
    activeLoadProgress.dispose();
    activeLoadProgress = null;
  }
  if (!(host instanceof Element)) return null;
  activeLoadProgress = createLoadProgress(host, options);
  return activeLoadProgress;
}

function releaseLoadProgress(progress) {
  if (!progress) return;
  if (activeLoadProgress === progress) activeLoadProgress = null;
  progress.dispose();
}

function disposeLoadProgress() {
  if (!activeLoadProgress) return;
  activeLoadProgress.dispose();
  activeLoadProgress = null;
}

function trackLoadTask(promise, progress, kind) {
  return promise.then((result) => {
    progress?.mark(kind);
    return result;
  });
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
const CATALOG_VIEW_KEY = 'looseck-catalog-view-v1';
const catalogViewState = { game: 'card', tool: 'card' };
const catalogViewTimers = new WeakMap();
const catalogViewControls = new Map();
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
let pendingGameIndicator = null;
let gameWasRunningBeforeConfirm = false;
let gameSwitcherCleanup = null;
let gameSwitcherCloseOverlay = null;

const zhCollator = new Intl.Collator('zh-CN', {
  sensitivity: 'base',
  numeric: true
});

let cleanupCurrent = null;
let activeLoadProgress = null;
let routeVersion = 0;
let viewLeaveTimer = 0;
let viewEnterTimer = 0;
let headerScrollFrame = 0;
let detailAutoScrollRaf = 0;
let detailAutoScrollTimer = 0;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const DETAIL_AUTO_SCROLL_MEDIA = '(max-width: 900px), (max-height: 520px)';
const DETAIL_AUTO_SCROLL_GAP = 4;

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

/* --------------------------------------------------------------------------
   Mobile detail auto-scroll: opening any game / tool (from a catalog card,
   a game-switch dropdown or a deep link) lands the interactive surface just
   below the sticky header instead of leaving the user on the detail intro.
   Modules may mark a preferred inner target with `data-detail-scroll-target`
   (e.g. the rng-arcade stage); otherwise the module root is used.
   -------------------------------------------------------------------------- */

function cancelDetailAutoScroll() {
  if (detailAutoScrollRaf) {
    window.cancelAnimationFrame(detailAutoScrollRaf);
    detailAutoScrollRaf = 0;
  }
  if (detailAutoScrollTimer) {
    window.clearTimeout(detailAutoScrollTimer);
    detailAutoScrollTimer = 0;
  }
}

function resolveDetailScrollTarget(mountElement) {
  const pinSwitch = mountElement.querySelector('[data-detail-pin-switch="1"]');
  if (pinSwitch) {
    const shell = mountElement.closest('.detail-shell');
    const switcher = shell ? shell.querySelector('[data-game-switch-bar]') : null;
    if (switcher instanceof HTMLElement && switcher.getClientRects().length > 0) return switcher;
  }
  const marked = Array.from(mountElement.querySelectorAll('[data-detail-scroll-target]'));
  const visible = marked.find((el) => el instanceof HTMLElement && !el.hidden && el.getClientRects().length > 0);
  if (visible) return visible;
  return mountElement.firstElementChild instanceof HTMLElement ? mountElement.firstElementChild : mountElement;
}

function getDocumentOffsetTop(element) {
  // Sum layout offsets instead of getBoundingClientRect so a running route
  // enter transform (translateY 10px → 0) cannot skew the landing position.
  let top = 0;
  let node = element;
  while (node instanceof HTMLElement) {
    top += node.offsetTop;
    node = node.offsetParent instanceof HTMLElement ? node.offsetParent : null;
  }
  return top;
}

function alignDetailTarget(mountElement, version) {
  if (version !== routeVersion || !mountElement.isConnected) return;
  if (!window.matchMedia(DETAIL_AUTO_SCROLL_MEDIA).matches) return;
  const target = resolveDetailScrollTarget(mountElement);
  if (!(target instanceof HTMLElement) || !target.isConnected) return;
  const header = document.querySelector('.site-header');
  const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
  const gap = target.hasAttribute('data-game-switch-bar') ? 0 : DETAIL_AUTO_SCROLL_GAP;
  const targetTop = Math.max(0, getDocumentOffsetTop(target) - headerBottom - gap);
  if (Math.abs(targetTop - window.scrollY) < 2) return;
  const rootStyle = document.documentElement.style;
  const previousBehavior = rootStyle.scrollBehavior;
  rootStyle.scrollBehavior = 'auto';
  window.scrollTo(0, targetTop);
  rootStyle.scrollBehavior = previousBehavior;
}

function scheduleDetailAutoScroll(mountElement, version) {
  cancelDetailAutoScroll();
  if (!window.matchMedia(DETAIL_AUTO_SCROLL_MEDIA).matches) return;
  // Wait two frames so the module layout and the router's own scroll reset
  // (0, 0) are settled; one short follow-up pass catches first-paint fitting.
  detailAutoScrollRaf = window.requestAnimationFrame(() => {
    detailAutoScrollRaf = window.requestAnimationFrame(() => {
      detailAutoScrollRaf = 0;
      if (version !== routeVersion || !mountElement.isConnected) return;
      alignDetailTarget(mountElement, version);
      detailAutoScrollTimer = window.setTimeout(() => {
        detailAutoScrollTimer = 0;
        alignDetailTarget(mountElement, version);
      }, 80);
    });
  });
}

export function renderModule(kind, id, subId = null) {
  const isGame = kind === 'game';
  const collection = isGame ? GAMES : TOOLS;
  const registry = isGame ? GAME_MODULES : TOOL_MODULES;
  const root = isGame ? gameViewRoot : toolViewRoot;
  const listRoute = isGame ? '#arcade' : '#tools';
  const listLabel = isGame ? '游戏大厅' : '工具箱';
  const currentVersion = routeVersion;
  const item = collection.find((entry) => entry.id === id);

  if (!root) return;
  if (isGame) teardownGameSwitcher();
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
    if (isGame) hydrateGameSwitcher(root, id);
    return;
  }

  const isWip = item.status === 'wip';
  const loadState = isWip
    ? `<div class="module-load-state" role="status"><strong>正在接入中</strong><span>该模块仍在组装，完成后会出现在这里。</span></div>`
    : '';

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
  if (isGame) hydrateGameSwitcher(root, item.id);

  if (isWip) return;

  const mountElement = root.querySelector('[data-module-mount]');
  const progress = beginLoadProgress(mountElement, {
    variant: 'detail',
    code: isGame ? 'GAME_MODULE' : 'TOOL_MODULE',
    title: item.title
  });
  if (mountElement) scheduleDetailAutoScroll(mountElement, currentVersion);

  const loader = registry[id];
  if (typeof loader !== 'function') {
    releaseLoadProgress(progress);
    setDetailError(root, listRoute, listLabel, '模块未注册', '列表数据与模块注册表不一致，暂时无法进入。', id);
    return;
  }

  const styleTask = trackLoadTask(loadModuleStyle(kind, id), progress, 'style');
  const moduleTask = trackLoadTask(loader(), progress, 'script');

  Promise.all([styleTask, moduleTask])
    .then(async ([, module]) => {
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

      const currentMountElement = root.querySelector('[data-module-mount]');
      if (!currentMountElement) return;

      progress?.phase('mount');
      await yieldForMount();
      if (currentVersion !== routeVersion) return;

      releaseLoadProgress(progress);
      const cleanup = module.mount(currentMountElement, { subId: subId || null });
      if (typeof cleanup !== 'function') {
        throw new Error('mount(container) must return a cleanup function.');
      }

      if (currentVersion !== routeVersion) {
        cleanup();
        return;
      }

      cleanupCurrent = cleanup;
      scheduleDetailAutoScroll(currentMountElement, currentVersion);
    })
    .catch((error) => {
      if (currentVersion !== routeVersion) return;
      progress?.fail();
      releaseLoadProgress(progress);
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

const GAME_SWITCH_COMPACT_LIMIT = 4;
const GAME_SWITCH_WIDE_LIMIT = 14;

function renderGameSwitcher(activeId) {
  const games = sortItems(GAMES).filter((item) => item && item.status === 'available');
  const activeIsListed = games.some((item) => item.id === activeId);
  if (games.length < 2 && activeIsListed) return '';
  if (games.length === 0) return '';

  const activeGame = games.find((game) => game.id === activeId);
  const activeAccent = sanitizeAccent(activeGame ? activeGame.accent : games[0]?.accent);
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
        <span class="detail-game-switch__state"${isCurrent ? '' : ' aria-hidden="true"'}>当前</span>
      </a>
    `;
  }).join('');

  const optionsMarkup = games.map((game, index) => {
    const isCurrent = game.id === activeId;
    const code = `GAME_${String(index + 1).padStart(2, '0')}`;
    return `<option value="${escapeHTML(game.id)}"${isCurrent ? ' selected' : ''}>${code} · ${escapeHTML(game.title)}</option>`;
  }).join('');

  return `
    <nav class="detail-game-switch" aria-label="切换游戏" data-game-switch-bar data-mode="tabs">
      <span class="detail-game-switch__label" aria-hidden="true">GAME_SWITCH // ${String(games.length).padStart(2, '0')}</span>
      <div class="detail-game-switch__list">
        <span class="detail-game-switch__indicator" aria-hidden="true" style="--accent: ${activeAccent};"></span>
        ${itemsMarkup}
      </div>
      <div class="detail-game-switch__compact" hidden>
        <select
          class="detail-game-switch__select"
          id="detail-game-switch-select"
          data-game-switch-select
          aria-label="切换游戏"
        >${optionsMarkup}</select>
      </div>
    </nav>
  `;
}

function teardownGameSwitcher() {
  if (typeof gameSwitcherCleanup === 'function') {
    try {
      gameSwitcherCleanup();
    } catch (error) {
      console.error('[LOOSECK] Game switcher cleanup failed:', error);
    }
  }
  gameSwitcherCleanup = null;
  gameSwitcherCloseOverlay = null;
}

function hydrateGameSwitcher(root, activeId) {
  if (!(root instanceof HTMLElement)) return;
  const switcher = root.querySelector('[data-game-switch-bar]');
  if (!switcher) {
    pendingGameIndicator = null;
    return;
  }

  teardownGameSwitcher();

  const list = switcher.querySelector('.detail-game-switch__list');
  const compact = switcher.querySelector('.detail-game-switch__compact');
  const indicator = switcher.querySelector('.detail-game-switch__indicator');
  const select = switcher.querySelector('select[data-game-switch-select]');
  if (!(list instanceof HTMLElement) || !(compact instanceof HTMLElement) || !(indicator instanceof HTMLElement)) {
    return;
  }

  const items = Array.from(list.querySelectorAll('.detail-game-switch__item'));
  const currentItem = items.find((item) => item.dataset.gameSwitch === activeId)
    || items.find((item) => item.classList.contains('is-current'))
    || null;
  const activeGameId = currentItem?.dataset.gameSwitch || activeId || '';
  const initialPending = pendingGameIndicator && pendingGameIndicator.toId === activeGameId
    ? pendingGameIndicator
    : null;
  pendingGameIndicator = null;

  const abort = new AbortController();
  const { signal } = abort;
  const compactViewportMedia = window.matchMedia('(max-width: 640px)');
  const reducedMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  let disposed = false;
  let positioned = false;
  let relayoutFrame = 0;
  let motionFrame = 0;
  let animTimer = 0;
  let indicatorAnimating = false;
  let pendingRelayout = false;
  let selectControl = null;

  function settleIndicatorAnimation() {
    indicatorAnimating = true;
    if (animTimer) window.clearTimeout(animTimer);
    animTimer = window.setTimeout(() => {
      animTimer = 0;
      indicatorAnimating = false;
      if (pendingRelayout && !disposed) {
        pendingRelayout = false;
        queueRelayout();
      }
    }, 440);
  }

  if (select instanceof HTMLSelectElement) {
    if (currentItem) select.value = activeGameId;
    selectControl = enhanceSelect(select, {
      eyebrow: 'GAME_SWITCH',
      sheetTitle: '切换游戏'
    });
  }
  gameSwitcherCloseOverlay = selectControl ? () => selectControl.close() : null;

  function setIndicatorAccent(item) {
    const accent = item?.style.getPropertyValue('--accent').trim();
    if (accent) indicator.style.setProperty('--accent', accent);
  }

  function itemBox(item) {
    const listRect = list.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    return {
      x: rect.left - listRect.left + list.scrollLeft,
      y: rect.top - listRect.top + list.scrollTop,
      w: rect.width,
      h: rect.height
    };
  }

  function setIndicatorGeometry(box) {
    indicator.style.setProperty('--game-switch-indicator-x', `${box.x.toFixed(2)}px`);
    indicator.style.setProperty('--game-switch-indicator-y', `${box.y.toFixed(2)}px`);
    indicator.style.setProperty('--game-switch-indicator-w', `${box.w.toFixed(2)}px`);
    indicator.style.setProperty('--game-switch-indicator-h', `${box.h.toFixed(2)}px`);
  }

  function updateOverflowState() {
    if (list.hidden) {
      list.classList.remove('has-overflow-left', 'has-overflow-right');
      return;
    }
    list.classList.toggle('has-overflow-left', list.scrollLeft > 1);
    list.classList.toggle('has-overflow-right', list.scrollLeft + list.clientWidth < list.scrollWidth - 1);
  }

  function centerCurrentInList() {
    if (!currentItem || list.hidden) return;
    const maxScroll = Math.max(0, list.scrollWidth - list.clientWidth);
    if (maxScroll <= 1) {
      list.scrollLeft = 0;
      return;
    }
    const listRect = list.getBoundingClientRect();
    const itemRect = currentItem.getBoundingClientRect();
    const itemContentLeft = itemRect.left - listRect.left + list.scrollLeft;
    const target = itemContentLeft - (list.clientWidth - itemRect.width) / 2;
    list.scrollLeft = Math.max(0, Math.min(maxScroll, target));
  }

  function isItemVisible(item) {
    if (!item || list.hidden) return false;
    const listRect = list.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    return rect.right > listRect.left + 2 && rect.left < listRect.right - 2;
  }

  function measureTabOverflow() {
    const restoreCompact = list.hidden;
    if (restoreCompact) {
      list.hidden = false;
      compact.hidden = true;
    }
    const overflows = list.scrollWidth > list.clientWidth + 1;
    if (restoreCompact) {
      list.hidden = true;
      compact.hidden = false;
    }
    return overflows;
  }

  function applyMode() {
    const compactViewport = compactViewportMedia.matches;
    const limit = compactViewport ? GAME_SWITCH_COMPACT_LIMIT : GAME_SWITCH_WIDE_LIMIT;
    let compactMode = items.length > limit;
    if (!compactMode && compactViewport) compactMode = measureTabOverflow();
    const nextMode = compactMode ? 'compact' : 'tabs';
    const changed = switcher.dataset.mode !== nextMode;
    if (changed) {
      switcher.dataset.mode = nextMode;
      list.hidden = compactMode;
      compact.hidden = !compactMode;
    }
    return changed;
  }

  function positionIndicator({ animateFrom = null } = {}) {
    if (motionFrame) {
      window.cancelAnimationFrame(motionFrame);
      motionFrame = 0;
    }
    if (!currentItem || list.hidden) {
      indicator.classList.remove('is-ready');
      return;
    }

    centerCurrentInList();
    updateOverflowState();

    const reduced = reducedMedia.matches;
    const fromItem = animateFrom
      && animateFrom !== currentItem
      && !reduced
      && isItemVisible(animateFrom)
      ? animateFrom
      : null;

    if (!positioned) {
      indicator.classList.add('is-instant');
      if (fromItem) {
        setIndicatorAccent(fromItem);
        setIndicatorGeometry(itemBox(fromItem));
        indicator.classList.add('is-ready');
        void indicator.offsetWidth;
        motionFrame = window.requestAnimationFrame(() => {
          motionFrame = 0;
          if (disposed) return;
          indicator.classList.remove('is-instant');
          void indicator.offsetWidth;
          setIndicatorAccent(currentItem);
          setIndicatorGeometry(itemBox(currentItem));
          updateOverflowState();
          settleIndicatorAnimation();
        });
      } else {
        indicator.classList.remove('is-ready');
        setIndicatorAccent(currentItem);
        setIndicatorGeometry(itemBox(currentItem));
        void indicator.offsetWidth;
        motionFrame = window.requestAnimationFrame(() => {
          motionFrame = 0;
          if (disposed) return;
          indicator.classList.remove('is-instant');
          indicator.classList.add('is-ready');
          updateOverflowState();
        });
      }
      positioned = true;
      return;
    }

    indicator.classList.add('is-instant');
    indicator.classList.add('is-ready');
    if (fromItem) {
      setIndicatorAccent(fromItem);
      setIndicatorGeometry(itemBox(fromItem));
      void indicator.offsetWidth;
      motionFrame = window.requestAnimationFrame(() => {
        motionFrame = 0;
        if (disposed) return;
        indicator.classList.remove('is-instant');
        void indicator.offsetWidth;
        setIndicatorAccent(currentItem);
        setIndicatorGeometry(itemBox(currentItem));
        updateOverflowState();
        settleIndicatorAnimation();
      });
      return;
    }

    setIndicatorAccent(currentItem);
    setIndicatorGeometry(itemBox(currentItem));
    void indicator.offsetWidth;
    motionFrame = window.requestAnimationFrame(() => {
      motionFrame = 0;
      if (disposed) return;
      indicator.classList.remove('is-instant');
      updateOverflowState();
    });
  }

  function queueRelayout() {
    if (disposed) return;
    if (indicatorAnimating) {
      pendingRelayout = true;
      return;
    }
    if (relayoutFrame) return;
    relayoutFrame = window.requestAnimationFrame(() => {
      relayoutFrame = 0;
      if (disposed || !switcher.isConnected) return;
      if (indicatorAnimating) {
        pendingRelayout = true;
        return;
      }
      const modeChanged = applyMode();
      if (switcher.dataset.mode === 'compact') {
        indicator.classList.remove('is-ready');
        positioned = false;
        return;
      }
      if (modeChanged) positioned = false;
      positionIndicator();
    });
  }

  list.addEventListener('scroll', updateOverflowState, { passive: true, signal });
  list.addEventListener('wheel', (event) => {
    if (list.hidden || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const maxScroll = list.scrollWidth - list.clientWidth;
    if (maxScroll <= 1) return;
    const next = Math.max(0, Math.min(maxScroll, list.scrollLeft + event.deltaY));
    if (next === list.scrollLeft) return;
    event.preventDefault();
    list.scrollLeft = next;
  }, { passive: false, signal });

  if (select instanceof HTMLElement) {
    select.addEventListener('change', () => {
      const targetId = select.value;
      const currentId = getCurrentGameId();
      if (!targetId || targetId === currentId) return;
      if (isCurrentGameInProgress()) {
        const hasCurrent = currentId && Array.from(select.options).some((option) => option.value === currentId);
        select.value = hasCurrent ? currentId : (select.options[0]?.value || '');
        selectControl?.refresh();
        openGameSwitchConfirm(targetId);
        return;
      }
      pendingGameIndicator = { fromId: currentId, toId: targetId };
      navigateToGame(targetId);
    }, { signal });
  }

  window.addEventListener('resize', queueRelayout, { passive: true, signal });
  const onMediaChange = () => queueRelayout();
  if (typeof compactViewportMedia.addEventListener === 'function') {
    compactViewportMedia.addEventListener('change', onMediaChange);
    reducedMedia.addEventListener('change', onMediaChange);
  } else {
    compactViewportMedia.addListener(onMediaChange);
    reducedMedia.addListener(onMediaChange);
  }
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (!disposed) queueRelayout();
    }).catch(() => {});
  }

  gameSwitcherCleanup = () => {
    disposed = true;
    abort.abort();
    if (relayoutFrame) window.cancelAnimationFrame(relayoutFrame);
    if (motionFrame) window.cancelAnimationFrame(motionFrame);
    if (animTimer) window.clearTimeout(animTimer);
    relayoutFrame = 0;
    motionFrame = 0;
    animTimer = 0;
    indicatorAnimating = false;
    pendingRelayout = false;
    if (typeof compactViewportMedia.removeEventListener === 'function') {
      compactViewportMedia.removeEventListener('change', onMediaChange);
      reducedMedia.removeEventListener('change', onMediaChange);
    } else {
      compactViewportMedia.removeListener(onMediaChange);
      reducedMedia.removeListener(onMediaChange);
    }
    selectControl?.destroy();
    selectControl = null;
  };

  applyMode();
  if (switcher.dataset.mode === 'tabs') {
    const fromItem = initialPending
      ? items.find((item) => item.dataset.gameSwitch === initialPending.fromId)
      : null;
    positionIndicator({ animateFrom: fromItem });
  } else {
    indicator.classList.remove('is-ready');
    indicator.classList.add('is-instant');
  }
  updateOverflowState();
}

function getDetailStatusText(kind, status) {
  if (status === 'available') return kind === 'game' ? '可玩' : '可用';
  if (status === 'wip') return '开发中';
  if (status === 'error') return '加载失败';
  return '不可用';
}

function setDetailError(root, listRoute, listLabel, title, message, activeId = null) {
  if (!root) return;
  teardownGameSwitcher();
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
  if (listRoute === '#arcade') hydrateGameSwitcher(root, activeId);
}

/* --------------------------------------------------------------------------
   Gallery (立绘馆): list + detail share one module; detail id is a hero slug.
   -------------------------------------------------------------------------- */

function renderGallery(heroId, { restoreListScroll = false } = {}) {
  const root = galleryViewRoot;
  if (!root) return;

  const progress = beginLoadProgress(root, {
    variant: 'gallery',
    code: 'GALLERY_MODULE',
    title: '立绘馆'
  });

  const currentVersion = routeVersion;
  const styleTask = trackLoadTask(loadStyleHref(GALLERY_STYLES), progress, 'style');
  const moduleTask = trackLoadTask(GALLERY_MODULE(), progress, 'script');

  Promise.all([styleTask, moduleTask])
    .then(async ([, module]) => {
      if (currentVersion !== routeVersion) return;
      if (!module || module.id !== 'gallery' || typeof module.mount !== 'function') {
        throw new Error('Gallery module metadata does not match the registry.');
      }

      progress?.phase('mount');
      await yieldForMount();
      if (currentVersion !== routeVersion) return;

      releaseLoadProgress(progress);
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
      progress?.fail();
      releaseLoadProgress(progress);
      console.error('[LOOSECK] Failed to mount gallery:', error);
      root.innerHTML = '<p class="module-load-state module-load-state--error" role="alert">立绘馆模块加载失败，请刷新页面后重试。</p>';
    });
}

function cleanupModule() {
  disposeLoadProgress();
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

  const toolMatch = rawHash.match(/^tool\/([a-z][a-z-]*)(?:\/([a-z][a-z-]*))?$/);
  if (toolMatch) {
    if (toolMatch[2] && !SUB_TOOL_COLLECTIONS.has(toolMatch[1])) {
      return { view: 'portals', id: null, invalid: true };
    }
    return { view: 'tool', id: toolMatch[1], subId: toolMatch[2] || null, invalid: false };
  }

  return { view: 'portals', id: null, invalid: true };
}

export function setDocumentTitle(view, slug, subId = null) {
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
    if (item) {
      let subTool = null;
      if (subId && item.id === 'mini-bay') subTool = MINI_BAY_TOOLS.find((entry) => entry.id === subId) || null;
      if (subId && item.id === 'rng-arcade') subTool = RNG_TOOLS.find((entry) => entry.id === subId) || null;
      title = subTool ? `${subTool.title} · ${item.title} · looseck` : `${item.title} · looseck`;
    } else {
      title = '模块不存在 · looseck';
    }
  }

  document.title = title;
}

export function route() {
  const currentVersion = ++routeVersion;
  cancelDetailAutoScroll();
  const previousView = document.body.dataset.view || null;
  const previousSection = previousView ? sections.get(previousView) : null;
  const parsed = parseHash();
  const previousRoute = lastRoute;
  lastRoute = parsed;
  if (typeof gameSwitcherCloseOverlay === 'function') {
    const closeSwitcherOverlay = gameSwitcherCloseOverlay;
    gameSwitcherCloseOverlay = null;
    try {
      closeSwitcherOverlay();
    } catch {}
  }
  if (
    pendingGameIndicator &&
    (parsed.view !== 'game' || parsed.id !== pendingGameIndicator.toId)
  ) {
    pendingGameIndicator = null;
  }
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
    if (root === gameViewRoot && previousView === 'game') teardownGameSwitcher();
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
      }, MOTION.routeIn + 40);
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
      if (leavingDynamicView?.root === gameViewRoot) teardownGameSwitcher();
      if (leavingDynamicView?.root?.isConnected) leavingDynamicView.root.replaceChildren();
      resetModuleViewClasses(previousSection);
    }, MOTION.routeOut + 30);
  }

  if (activeView === 'arcade') {
    resetCatalogViewMotion(gameList);
    renderCardList(gameList, GAMES, 'game');
    applyCatalogView('game', catalogViewState.game);
    catalogViewControls.get('game')?.refresh();
  }
  if (activeView === 'tools') {
    resetCatalogViewMotion(toolList);
    renderCardList(toolList, TOOLS, 'tool');
    applyCatalogView('tool', catalogViewState.tool);
    catalogViewControls.get('tool')?.refresh();
  }
  if (activeView === 'game' || activeView === 'tool') {
    renderModule(activeView, parsed.id, parsed.subId || null);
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

  setDocumentTitle(activeView, parsed.id, parsed.subId || null);

  const heading = activeSection?.querySelector('h2[tabindex="-1"]');
  if (heading) {
    heading.focus({ preventScroll: true });
  }

  document.body.dataset.view = activeView;
  baseTerminal?.setActive(activeView);
  window.dispatchEvent(new CustomEvent('viewentered', {
    detail: { view: activeView, id: parsed.id || null, subId: parsed.subId || null, initial: !previousView }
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

function normalizeCatalogView(value) {
  return value === 'list' ? 'list' : 'card';
}

function readCatalogViewState() {
  const saved = readJSON(CATALOG_VIEW_KEY, null);
  if (!saved || typeof saved !== 'object') return;
  catalogViewState.game = normalizeCatalogView(saved.game);
  catalogViewState.tool = normalizeCatalogView(saved.tool);
}

function resetCatalogViewMotion(root) {
  if (!root) return;
  const timer = catalogViewTimers.get(root);
  if (timer) {
    window.clearTimeout(timer);
    catalogViewTimers.delete(root);
  }
  root.classList.remove('is-view-switching', 'has-settled-view');
}

function applyCatalogView(kind, view, options = {}) {
  const root = kind === 'game' ? gameList : kind === 'tool' ? toolList : null;
  const section = root?.closest('section[data-view]');
  if (!root || !section) return;

  const mode = normalizeCatalogView(view);
  catalogViewState[kind] = mode;
  root.dataset.viewMode = mode;
  section.dataset.catalogView = mode;

  section.querySelectorAll('.module-view-switch__btn').forEach((button) => {
    if (button.dataset.moduleViewKind !== kind) return;
    const active = button.dataset.moduleView === mode;
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('is-active', active);
  });

  if (!options.animate) return;

  const previousTimer = catalogViewTimers.get(root);
  if (previousTimer) window.clearTimeout(previousTimer);
  catalogViewTimers.delete(root);

  // 切换布局前先挂上抑制态，并只在抑制态下强制重排：确保列表切回卡片时
  // 卡片不会短暂回落到基础 module-card-in（透明度 0）而让图片层重新栅格化闪白。
  root.classList.remove('is-view-switching');
  root.classList.add('has-settled-view');
  void root.offsetWidth;
  root.classList.remove('has-settled-view');
  root.classList.add('is-view-switching');
  catalogViewControls.get(kind)?.move(true);

  // 切换动画结束后保留落定态，避免移除临时类时卡片基础入场动画重新开始造成二次闪烁。
  catalogViewTimers.set(root, window.setTimeout(() => {
    root.classList.remove('is-view-switching');
    root.classList.add('has-settled-view');
    catalogViewTimers.delete(root);
  }, 300));
}

function initCatalogViews() {
  readCatalogViewState();

  ['game', 'tool'].forEach((kind) => {
    applyCatalogView(kind, catalogViewState[kind]);
    const root = kind === 'game' ? gameList : toolList;
    const section = root?.closest('section[data-view]');
    const switcher = section?.querySelector('.module-view-switch');
    const indicator = switcher?.querySelector('[data-module-view-indicator]');
    const buttons = switcher ? Array.from(switcher.querySelectorAll('.module-view-switch__btn')) : [];
    if (!switcher || !indicator || !buttons.length) return;
    catalogViewControls.set(kind, initModeIndicator({
      container: switcher,
      indicator,
      buttons,
      activeAttribute: 'aria-pressed'
    }));
  });

  document.addEventListener('click', (event) => {
    const button = event.target instanceof Element
      ? event.target.closest('.module-view-switch__btn')
      : null;
    if (!(button instanceof HTMLButtonElement)) return;

    const kind = button.dataset.moduleViewKind;
    const mode = normalizeCatalogView(button.dataset.moduleView);
    if ((kind !== 'game' && kind !== 'tool') || catalogViewState[kind] === mode) return;

    // 切换布局会改变列表高度，但只换呈现方式，不把用户甩回页面顶部。
    const scrollY = window.scrollY;
    applyCatalogView(kind, mode, { animate: true });
    writeJSON(CATALOG_VIEW_KEY, { ...catalogViewState });

    const rootStyle = document.documentElement.style;
    const previousBehavior = rootStyle.scrollBehavior;
    rootStyle.scrollBehavior = 'auto';
    window.scrollTo(0, scrollY);
    rootStyle.scrollBehavior = previousBehavior;
  });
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

function isCurrentGameInProgress() {
  const api = cleanupCurrent;
  return Boolean(
    typeof api === 'function' &&
      typeof api.isInProgress === 'function' &&
      api.isInProgress() === true
  );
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
    if (shouldSwitch) {
      pendingGameIndicator = { fromId: getCurrentGameId(), toId: targetId };
      navigateToGame(targetId);
    }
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

      if (isCurrentGameInProgress()) {
        event.preventDefault();
        openGameSwitchConfirm(targetId);
        return;
      }

      pendingGameIndicator = { fromId: getCurrentGameId(), toId: targetId };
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
      pendingGameIndicator = { fromId: getCurrentGameId(), toId: targetId };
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

function initBuildLog() {
  const list = document.getElementById('build-log-list');
  const toggle = document.getElementById('build-log-more');
  if (!list || !toggle) return;

  const items = Array.from(list.querySelectorAll('.build-log__item'));
  const collapseAt = 8;
  if (items.length <= collapseAt) {
    toggle.hidden = true;
    return;
  }

  const older = items.slice(collapseAt);
  const setExpanded = (expanded) => {
    older.forEach((item) => {
      item.hidden = !expanded;
    });
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.textContent = expanded ? '收起早期日志' : `展开更早的 ${older.length} 条`;
  };

  toggle.addEventListener('click', () => {
    const expanded = toggle.getAttribute('aria-expanded') !== 'true';
    setExpanded(expanded);
    if (!expanded) toggle.scrollIntoView({ block: 'nearest' });
  });
  setExpanded(false);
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
  initBuildLog();
  initCatalogViews();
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
