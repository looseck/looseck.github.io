/* ==========================================================================
   Module: gallery · 立绘馆
   坎公骑冠剑 173 位角色 / 328 套 Spine 立绘展示。
   - 资源不在本仓库：按 SOURCE.mirrors 顺序从原站 CDN（jsDelivr 镜像 + raw）按需加载
   - 列表：搜索 / 属性 / 职业 / 初始星级筛选，卡片封面为本地离线的 3:4 清晰 WebP（原站精灵表作兜底）
   - 详情：左侧保留同一套筛选面板与结果列表可实时切换角色；3:4 舞台保持已验证的预乘渲染管线
   - 所有节点与样式均以 .mod-gallery-* 隔离，mount() 返回清理函数
   ========================================================================== */

import { HEROES, SOURCE, PORTRAIT_SHEET, ELEMENTS, ROLES, STARS } from './gallery-data.js';
import { escapeHTML } from '../../shared/dom.js';

const SPINE_SCRIPT = 'vendor/spine-webgl.js';
const ASSET_TIMEOUT = 7000;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;

// 列表卡片封面：由本地立绘离线渲染的 300×400 透明 WebP（assets/gallery/covers/<heroId>.webp）
const COVER_BASE = 'assets/gallery/covers/';
const SOURCE_LINKS = {
  site: 'https://crystal203.github.io/gtlibrary/',
  repo: 'https://github.com/crystal203/crystal203.github.io'
};
const WIDE_DETAIL_QUERY = '(min-width: 1101px)';
const COMPACT_LIST_QUERY = '(max-width: 720px)';
const TOUCH_UI_QUERY = '(hover: none), (pointer: coarse)';
const DRAG_THRESHOLD = 8;
const DOUBLE_TAP_MS = 420;
const DOUBLE_TAP_DISTANCE = 28;
const DOUBLE_TAP_ZOOM = 2;
const SEARCH_DEBOUNCE_MS = 130;
const RESULT_STAGGER_LIMIT = 10;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

// 原站 resources.js 的别名修复：这两套骨架的原始文件在 gtasset 里无法解析，
// 原站实际加载的是 resources/spine-recovered/ 下的修复版本（贴图仍走 gtasset）。
const RECOVERED_ILLUSTS = new Set(['illust_twins_android']);

const ANIM_LABELS = {
  idle: '待机',
  entrance: '入场',
  animation: '待机'
};

/* --------------------------------------------------------------------------
   Module-level state (kept while the ES module stays loaded)
   -------------------------------------------------------------------------- */

const filter = { query: '', element: 'all', role: 'all', stars: 'all' };
let listScroll = 0;
let pendingListScroll = null;
let portraitPromise = null;
let portraitState = null; // { imageUrl, width, height, frames: Map<name, {x,y,w,h}> }

/* --------------------------------------------------------------------------
   Remote assets: strict mirror fallback (same spirit as the original site)
   -------------------------------------------------------------------------- */

const preferredBase = { static: 0, bulk: 0 };

function abortError(signal) {
  if (signal && signal.reason instanceof Error) return signal.reason;
  return new DOMException('Aborted', 'AbortError');
}

function basesFor(path) {
  const isStatic = path.startsWith('resources/previews/') || path.startsWith('gtwiki/');
  if (isStatic) {
    // 原站 Pages 托管小文件（头像预览 / 数据 / 背景图），失败再走镜像
    return { list: [SOURCE.pages, ...SOURCE.mirrors], key: 'static' };
  }
  return { list: SOURCE.mirrors, key: 'bulk' };
}

/**
 * Fetch one resource path with timeout + mirror rotation.
 * mode: 'text' | 'buffer' | 'json' | 'blob'
 */
async function fetchAsset(path, mode, signal) {
  const { list, key } = basesFor(path);
  const start = preferredBase[key] % list.length;
  let lastError = null;

  // 两轮：CDN 偶发 429 / 网络抖动时，第二轮往往就能拿到
  for (let round = 0; round < 2; round++) {
    for (let step = 0; step < list.length; step++) {
      const index = (start + step) % list.length;
      const url = list[index] + path;
      if (signal && signal.aborted) throw abortError(signal);

      const ctrl = new AbortController();
      const onAbort = () => ctrl.abort(abortError(signal));
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      const timer = setTimeout(() => ctrl.abort(new Error('资源节点超时')), ASSET_TIMEOUT);

      try {
        const response = await fetch(url, {
          signal: ctrl.signal,
          mode: 'cors',
          credentials: 'omit'
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        let data;
        if (mode === 'text') data = await response.text();
        else if (mode === 'buffer') data = await response.arrayBuffer();
        else if (mode === 'json') data = await response.json();
        else data = await response.blob();

        preferredBase[key] = index;
        return data;
      } catch (error) {
        if (signal && signal.aborted) throw abortError(signal);
        lastError = error;
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
      }
    }
  }

  throw lastError || new Error('资源节点不可达');
}

function loadImageElement(url, signal, timeoutMs = ASSET_TIMEOUT) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    let timer = 0;

    const cleanup = () => {
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      if (signal) signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      cleanup();
      reject(abortError(signal));
    };

    img.onload = () => {
      cleanup();
      resolve(img);
    };
    img.onerror = () => {
      cleanup();
      reject(new Error('图片加载失败'));
    };

    if (signal) {
      if (signal.aborted) return onAbort();
      signal.addEventListener('abort', onAbort, { once: true });
    }
    timer = setTimeout(() => {
      cleanup();
      reject(new Error('图片加载超时'));
    }, timeoutMs);
    img.src = url;
  });
}

/** Fetch an image as blob → object URL → decoded HTMLImageElement (CORS-clean for WebGL). */
async function fetchImage(path, signal) {
  const blob = await fetchAsset(path, 'blob', signal);
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(url, signal);
    return { img, url };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

/* --------------------------------------------------------------------------
   Spine runtime (lazy global script)
   -------------------------------------------------------------------------- */

let spineRuntimePromise = null;

function loadSpineRuntime() {
  if (window.spine && window.spine.webgl) return Promise.resolve();
  if (!spineRuntimePromise) {
    spineRuntimePromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SPINE_SCRIPT;
      script.async = true;
      script.dataset.galleryRuntime = 'spine-webgl';
      script.onload = () => {
        if (window.spine && window.spine.webgl) resolve();
        else reject(new Error('Spine 运行时未就绪'));
      };
      script.onerror = () => {
        script.remove();
        spineRuntimePromise = null;
        reject(new Error('Spine 运行时加载失败'));
      };
      document.head.append(script);
    });
  }
  return spineRuntimePromise;
}

/* --------------------------------------------------------------------------
   Portrait sprite sheet (list avatars)
   -------------------------------------------------------------------------- */

function loadPortraitSheet() {
  if (portraitState) return Promise.resolve(portraitState);
  if (!portraitPromise) {
    portraitPromise = (async () => {
      const [data, blob] = await Promise.all([
        fetchAsset(PORTRAIT_SHEET.json, 'json'),
        fetchAsset(PORTRAIT_SHEET.image, 'blob')
      ]);
      const url = URL.createObjectURL(blob);
      const img = await loadImageElement(url);
      const frames = new Map();
      const list = data.frames;
      if (Array.isArray(list)) {
        list.forEach((entry, i) => {
          const frame = entry.frame || entry;
          frames.set(entry.name || `region_${i}`, {
            x: frame.x || 0, y: frame.y || 0, w: frame.w || frame.width || 0, h: frame.h || frame.height || 0
          });
        });
      } else if (list && typeof list === 'object') {
        Object.keys(list).forEach((name) => {
          const frame = list[name].frame || list[name];
          frames.set(name, {
            x: frame.x || 0, y: frame.y || 0, w: frame.w || frame.width || 0, h: frame.h || frame.height || 0
          });
        });
      }
      portraitState = { imageUrl: url, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, frames };
      return portraitState;
    })().catch((error) => {
      portraitPromise = null;
      throw error;
    });
  }
  return portraitPromise;
}

/* --------------------------------------------------------------------------
   Shared helpers
   -------------------------------------------------------------------------- */

function heroCode(hero) {
  return `HERO_${String(HEROES.indexOf(hero) + 1).padStart(3, '0')}`;
}

function starsText(stars) {
  const filled = Math.max(0, Math.min(3, Number(stars) || 0));
  return '★'.repeat(filled) + '☆'.repeat(3 - filled);
}

function elementBadge(element) {
  return `<span class="mod-gallery-el" data-element="${escapeHTML(element)}">${escapeHTML(element)}</span>`;
}

/* ==========================================================================
   LIST VIEW
   ========================================================================== */

function coverUrl(hero) {
  return `${COVER_BASE}${encodeURIComponent(hero.id)}.webp`;
}

/** 36px 精灵表头像（仅在清晰封面加载失败时作为兜底） */
function avatarInlineStyle(hero) {
  if (!portraitState) return '';
  const frame = portraitState.frames.get(hero.portrait);
  if (!frame || frame.w <= 2 || frame.h <= 2) return '';
  // 尺寸与偏移交给 CSS 的 --av-scale 控制（桌面 3x=108px，窄屏 2x=72px），这里只传原始帧数据
  return `--av-x:${frame.x};--av-y:${frame.y};--av-w:${frame.w};--av-h:${frame.h};`
    + `--av-sheet-w:${portraitState.width};--av-sheet-h:${portraitState.height};`
    + `background-image:url('${portraitState.imageUrl}')`;
}

function filteredHeroes() {
  const query = filter.query.trim().toLowerCase();
  return HEROES.filter((hero) => {
    if (filter.element !== 'all' && hero.element !== filter.element) return false;
    if (filter.role !== 'all' && hero.role !== filter.role) return false;
    if (filter.stars !== 'all' && String(hero.stars) !== String(filter.stars)) return false;
    if (query) {
      const haystack = `${hero.name} ${hero.en} ${hero.id}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

/* --------------------------------------------------------------------------
   Shared filter panel (used by both list view and detail view)
   -------------------------------------------------------------------------- */

function filterPanelMarkup({ open = true } = {}) {
  const elementButtons = [['all', '全部'], ...ELEMENTS.map((item) => [item, item])]
    .map(([value, label]) => `<button type="button" class="mod-gallery-el-btn" data-element="${escapeHTML(value)}" aria-pressed="${filter.element === value}">${escapeHTML(label)}</button>`)
    .join('');

  return `
    <details class="mod-gallery-filters"${open ? ' open' : ''}>
      <summary class="mod-gallery-filter-head">
        <span class="mod-gallery-label">HERO_INDEX // 角色检索</span>
        <span class="mod-gallery-live"><span class="mod-gallery-live__dot" aria-hidden="true"></span>${HEROES.length} HEROES</span>
        <span class="mod-gallery-filter-caret" aria-hidden="true"></span>
      </summary>

      <div class="mod-gallery-filter-body">
        <div class="mod-gallery-filter-inner">
          <label class="mod-gallery-search">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="10.8" cy="10.8" r="6.3" stroke="currentColor" stroke-width="1.7"/>
              <path d="m15.6 15.6 4.2 4.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
            </svg>
            <span class="sr-only">搜索角色</span>
            <input type="search" id="mod-gallery-search" placeholder="搜索角色" autocomplete="off" spellcheck="false" value="${escapeHTML(filter.query)}">
          </label>

          <div class="mod-gallery-select-row">
            <label class="mod-gallery-select">
              <span>职业</span>
              <span class="mod-gallery-select__wrap">
                <select id="mod-gallery-role" aria-label="职业">
                  <option value="all">全部职业</option>
                  ${ROLES.map((role) => `<option value="${escapeHTML(role)}"${filter.role === role ? ' selected' : ''}>${escapeHTML(role)}</option>`).join('')}
                </select>
              </span>
            </label>
            <label class="mod-gallery-select">
              <span>初始星级</span>
              <span class="mod-gallery-select__wrap">
                <select id="mod-gallery-stars" aria-label="初始星级">
                  <option value="all">全部星级</option>
                  ${STARS.map((star) => `<option value="${star}"${String(filter.stars) === String(star) ? ' selected' : ''}>${star} 星</option>`).join('')}
                </select>
              </span>
            </label>
          </div>

          <div class="mod-gallery-elements" role="group" aria-label="属性">
            ${elementButtons}
          </div>

          <div class="mod-gallery-count-row">
            <span id="mod-gallery-count" role="status" aria-live="polite"></span>
            <button type="button" class="mod-gallery-reset" id="mod-gallery-filter-reset">重置</button>
          </div>
        </div>
      </div>
    </details>
  `;
}

/**
 * Smooth height/opacity accordion for the native <details> filter panel.
 * Native details toggling is left intact for reduced-motion users.
 */
function bindFilterAccordion(panel) {
  const head = panel.querySelector('.mod-gallery-filter-head');
  const body = panel.querySelector('.mod-gallery-filter-body');
  const inner = panel.querySelector('.mod-gallery-filter-inner');
  if (!head || !body || !inner) return;

  const motionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  let logicalOpen = panel.open;
  let settleTimer = 0;
  panel.classList.toggle('is-open', logicalOpen);

  function clearInlineMotion() {
    body.style.height = '';
    body.style.opacity = '';
  }

  function settle(open) {
    clearTimeout(settleTimer);
    settleTimer = 0;
    panel.dataset.filterAnimating = '0';
    panel.classList.remove('is-expanding', 'is-collapsing');
    logicalOpen = open;
    panel.open = open;
    panel.classList.toggle('is-open', open);
    clearInlineMotion();
  }

  function animateTo(nextOpen) {
    const rendered = panel.open && body.getClientRects().length > 0;
    const startHeight = rendered ? body.getBoundingClientRect().height : 0;
    const startOpacity = rendered ? Number.parseFloat(getComputedStyle(body).opacity) || 0 : 0;

    clearTimeout(settleTimer);
    logicalOpen = nextOpen;
    panel.dataset.filterAnimating = '1';
    panel.classList.toggle('is-open', nextOpen);
    panel.classList.toggle('is-expanding', nextOpen);
    panel.classList.toggle('is-collapsing', !nextOpen);

    if (nextOpen && !panel.open) {
      panel.open = true;
      body.style.transition = 'none';
      body.style.height = '0px';
      body.style.opacity = '0';
      void body.offsetHeight;
      body.style.transition = '';
    } else if (rendered) {
      body.style.height = `${startHeight}px`;
      body.style.opacity = String(startOpacity);
      void body.offsetHeight;
    }

    body.style.height = `${nextOpen ? inner.offsetHeight : 0}px`;
    body.style.opacity = nextOpen ? '1' : '0';
    settleTimer = setTimeout(() => settle(nextOpen), 290);
  }

  panel.addEventListener('toggle', () => {
    if (panel.dataset.filterAnimating === '1') return;
    logicalOpen = panel.open;
    panel.classList.toggle('is-open', panel.open);
    if (!panel.open) clearInlineMotion();
  });

  head.addEventListener('click', (event) => {
    if (motionQuery.matches) return;
    event.preventDefault();
    animateTo(!logicalOpen);
  });

  panel._filterAccordion = {
    closeImmediately() {
      clearTimeout(settleTimer);
      settleTimer = 0;
      panel.dataset.filterAnimating = '0';
      panel.classList.remove('is-expanding', 'is-collapsing', 'is-open');
      logicalOpen = false;
      panel.open = false;
      clearInlineMotion();
    }
  };
}

/**
 * Wire search / role / stars / element / reset inside a filter panel.
 * The shared module-level `filter` object is the single source of truth, so
 * filters set in the list view are still applied when entering a hero.
 * @returns {() => void} syncUI
 */
function bindFilterPanel(panel, onChange) {
  if (!panel) return () => {};
  const searchInput = panel.querySelector('#mod-gallery-search');
  const roleSelect = panel.querySelector('#mod-gallery-role');
  const starsSelect = panel.querySelector('#mod-gallery-stars');
  const resetButton = panel.querySelector('#mod-gallery-filter-reset');
  const elementBox = panel.querySelector('.mod-gallery-elements');
  const countEl = panel.querySelector('#mod-gallery-count');

  bindFilterAccordion(panel);

  function syncUI() {
    if (document.activeElement !== searchInput) searchInput.value = filter.query;
    roleSelect.value = filter.role;
    starsSelect.value = String(filter.stars);
    elementBox.querySelectorAll('.mod-gallery-el-btn').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.element === filter.element));
    });
    if (countEl) countEl.textContent = `${filteredHeroes().length} / ${HEROES.length} 位角色`;
  }

  function emit() {
    syncUI();
    onChange();
  }

  let searchTimer = 0;
  function cancelSearchTimer() {
    if (!searchTimer) return;
    clearTimeout(searchTimer);
    searchTimer = 0;
  }

  searchInput.addEventListener('input', () => {
    filter.query = searchInput.value;
    cancelSearchTimer();
    searchTimer = setTimeout(() => {
      searchTimer = 0;
      if (!panel.isConnected) return;
      emit();
    }, SEARCH_DEBOUNCE_MS);
  });
  roleSelect.addEventListener('change', () => {
    cancelSearchTimer();
    filter.role = roleSelect.value;
    emit();
  });
  starsSelect.addEventListener('change', () => {
    cancelSearchTimer();
    filter.stars = starsSelect.value;
    emit();
  });
  elementBox.addEventListener('click', (event) => {
    const button = event.target.closest('.mod-gallery-el-btn');
    if (!button) return;
    cancelSearchTimer();
    filter.element = button.dataset.element;
    emit();
  });
  resetButton.addEventListener('click', () => {
    cancelSearchTimer();
    filter.query = '';
    filter.element = 'all';
    filter.role = 'all';
    filter.stars = 'all';
    searchInput.value = '';
    emit();
  });

  syncUI();
  return syncUI;
}

/* --------------------------------------------------------------------------
   Source / non-commercial credit
   -------------------------------------------------------------------------- */

function creditMarkup() {
  return `
    <footer class="mod-gallery-credit" aria-label="数据来源与非商业声明">
      <p class="mod-gallery-credit__source">
        <span class="mod-gallery-credit__tag">DATA_SOURCE // 数据来源</span>
        <span>立绘与图鉴数据来自 <a href="${SOURCE_LINKS.site}" target="_blank" rel="noopener noreferrer">GTLibrary 原站</a>（<a href="${SOURCE_LINKS.repo}" target="_blank" rel="noopener noreferrer">crystal203/crystal203.github.io</a>），立绘通过原站公开 CDN 外链加载。</span>
      </p>
      <p class="mod-gallery-credit__note">
        非商业声明：本站为个人非商业性展示，与原站及游戏官方均无关联；《坎公骑冠剑》的角色、立绘、背景等素材版权归其开发商 / 发行商（Kong Studios、Kakao Games 等）所有，如版权方要求可随时下架。
      </p>
    </footer>
  `;
}

function markCoverLoaded(img) {
  if (img.complete && img.naturalWidth > 0) img.classList.add('is-loaded');
}

function animateResultItems(container, selector) {
  if (prefersReducedMotion()) return;
  const items = container.querySelectorAll(selector);
  const limit = Math.min(items.length, RESULT_STAGGER_LIMIT);
  for (let i = 0; i < limit; i++) {
    items[i].style.setProperty('--enter-index', String(i));
    items[i].classList.add('is-enter');
  }
}

function wireCoverFallback(grid) {
  // 清晰封面加载完成淡入
  grid.addEventListener('load', (event) => {
    const img = event.target;
    if (img instanceof HTMLImageElement && img.classList.contains('mod-gallery-card__cover')) {
      img.classList.add('is-loaded');
    }
  }, true);

  // 清晰封面加载失败时，按需拉取原站 36px 精灵表替换为像素头像兜底
  grid.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('mod-gallery-card__cover')) return;
    const card = img.closest('.mod-gallery-card');
    const hero = card && HEROES.find((item) => item.id === card.dataset.hero);
    img.remove();
    if (!card || !hero) return;
    loadPortraitSheet()
      .then(() => {
        if (!card.isConnected) return;
        const style = avatarInlineStyle(hero);
        if (!style) return;
        const avatar = document.createElement('span');
        avatar.className = 'mod-gallery-card__avatar';
        avatar.setAttribute('aria-hidden', 'true');
        avatar.setAttribute('style', style);
        card.querySelector('.mod-gallery-card__media')?.append(avatar);
      })
      .catch((error) => console.warn('[立绘馆] 兜底头像加载失败：', error));
  }, true);
}

/* ==========================================================================
   LIST VIEW
   ========================================================================== */

function renderHeroCard(hero) {
  const label = `${hero.name}，${hero.element}属性${hero.role}，初始${hero.stars}星，共${hero.sets.length}套立绘`;
  return `
    <li class="mod-gallery-card" data-hero="${escapeHTML(hero.id)}" data-element="${escapeHTML(hero.element)}">
      <a class="mod-gallery-card__link" href="#gallery/${encodeURIComponent(hero.id)}" aria-label="${escapeHTML(label)}">
        <span class="mod-gallery-card__media" aria-hidden="true">
          <span class="mod-gallery-card__code">${heroCode(hero)}</span>
          <span class="mod-gallery-card__sets">${hero.sets.length} SETS</span>
          <img class="mod-gallery-card__cover" src="${escapeHTML(coverUrl(hero))}" alt="" width="300" height="400" loading="lazy" decoding="async">
        </span>
        <span class="mod-gallery-card__body">
          <span class="mod-gallery-card__name">${escapeHTML(hero.name)}</span>
          <span class="mod-gallery-card__meta">
            ${elementBadge(hero.element)}
            <span class="mod-gallery-card__role">${escapeHTML(hero.role)}</span>
            <span class="mod-gallery-card__stars" aria-hidden="true">${starsText(hero.stars)}</span>
          </span>
        </span>
      </a>
    </li>
  `;
}

function mountList(root) {
  root.innerHTML = `
    <div class="mod-gallery-root mod-gallery-list">
      <a class="view-back" href="#portals">← 返回基地</a>
      <header class="mod-gallery-list-head">
        <div>
          <h2 class="view-title" id="gallery-title" tabindex="-1">立绘<span>馆</span></h2>
          <p class="view-subtitle">坎公骑冠剑 · 173 位角色 · 328 套 Spine 立绘。点开角色即可缩放拖拽、切换日服 / 开花等形态。</p>
        </div>
        <p class="mod-gallery-head-code" aria-hidden="true">ARCHIVE_NODE // 04<br>SPINE 3.8 · WEBGL</p>
      </header>

      <div class="mod-gallery-browser">
        ${filterPanelMarkup({ open: !window.matchMedia(COMPACT_LIST_QUERY).matches })}

        <div class="mod-gallery-results">
          <ul class="mod-gallery-grid" id="mod-gallery-grid" aria-label="角色立绘列表"></ul>
          <p class="mod-gallery-empty" id="mod-gallery-empty" hidden>没有符合条件的角色。<br>调整筛选条件，或点「重置」回到全部 173 位。</p>
        </div>
      </div>

      ${creditMarkup()}
    </div>
  `;

  const grid = root.querySelector('#mod-gallery-grid');
  const emptyEl = root.querySelector('#mod-gallery-empty');
  const filterPanel = root.querySelector('.mod-gallery-filters');

  function renderResults() {
    const list = filteredHeroes();
    grid.innerHTML = list.map(renderHeroCard).join('');
    grid.hidden = list.length === 0;
    emptyEl.hidden = list.length > 0;
    grid.querySelectorAll('.mod-gallery-card__cover').forEach(markCoverLoaded);
    animateResultItems(grid, '.mod-gallery-card');
  }

  bindFilterPanel(filterPanel, renderResults);
  renderResults();
  wireCoverFallback(grid);

  grid.addEventListener('click', (event) => {
    if (event.target.closest('.mod-gallery-card__link')) {
      listScroll = window.scrollY;
    }
  });

  // 从详情返回时恢复列表滚动位置
  if (pendingListScroll != null) {
    const target = pendingListScroll;
    pendingListScroll = null;
    requestAnimationFrame(() => {
      window.scrollTo(0, target);
    });
  }

  const heading = root.querySelector('#gallery-title');
  if (heading && (document.activeElement === document.body || !root.contains(document.activeElement))) {
    heading.focus({ preventScroll: true });
  }

  return () => {
    // 事件都绑在 root 内部节点上，root 清空后自动释放；这里无需额外清理
  };
}

/* ==========================================================================
   SPINE VIEWER (3:4 stage)
   Rendering pipeline mirrors the verified standalone viewer:
   - UNPACK_PREMULTIPLY_ALPHA_WEBGL = false (贴图本身已预乘，不能再压暗)
   - renderer.premultipliedAlpha = true, blend ONE / ONE_MINUS_SRC_ALPHA
   - 取景框 = 动画 t=0 的 figureBounds()（排除特效层、只量身体部件）
   - 缩放以盒子中心为锚点 50%–200%；平移不设范围限制，超出舞台裁掉
   ========================================================================== */

class SpineStage {
  constructor({ stage, canvas, bgEl, statusEl, onZoom, onAnimations, onRetry }) {
    this.stage = stage;
    this.canvas = canvas;
    this.bgEl = bgEl;
    this.statusEl = statusEl;
    this.onZoom = onZoom || (() => {});
    this.onAnimations = onAnimations || (() => {});
    this.onRetry = onRetry || (() => {});

    this.gl = null;
    this.renderer = null;
    this.shader = null;
    this.batcher = null;
    this.mvp = null;
    this.atlas = null;
    this.skeleton = null;
    this.state = null;
    this.data = null;
    this.animName = null;

    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.boxW = 1;
    this.boxH = 1;
    this.cx = 0;
    this.cy = 0;
    this.cssW = 1;
    this.cssH = 1;
    this.pxPerCss = 1;
    this.ss = 2;
    this.cap = 4096;

    this.paused = false;
    this.last = 0;
    this.raf = 0;
    this.destroyed = false;
    this.fatal = null;
    this.statusTimer = 0;
    this.viewTween = null;

    this.abort = new AbortController();
    const { signal } = this.abort;

    this.gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      preserveDrawingBuffer: false
    }) || canvas.getContext('experimental-webgl');

    if (!this.gl) {
      this.fatal = '当前浏览器无法使用 WebGL，立绘动画无法播放';
      this.setStatus('error', this.fatal);
    } else {
      this.shader = spine.webgl.Shader.newTwoColoredTextured(this.gl);
      this.batcher = new spine.webgl.PolygonBatcher(this.gl);
      this.renderer = new spine.webgl.SkeletonRenderer(this.gl);
      this.renderer.premultipliedAlpha = true;
      this.mvp = new spine.webgl.Matrix4();
    }

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(stage);

    this._bindEvents(signal);
    this.resize();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  _bindEvents(signal) {
    const { stage } = this;
    const pointers = new Map();
    let drag = null;
    let pinch = null;
    let lastTap = null;

    const stagePoint = (clientX, clientY) => {
      const rect = stage.getBoundingClientRect();
      return {
        x: clientX - rect.left - rect.width / 2,
        y: clientY - rect.top - rect.height / 2
      };
    };

    const pointerDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const pointerMidpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

    const beginPinch = () => {
      const pair = Array.from(pointers.values()).slice(0, 2);
      if (pair.length < 2) return;
      const mid = pointerMidpoint(pair[0], pair[1]);
      pinch = {
        dist: Math.max(1, pointerDistance(pair[0], pair[1])),
        zoom: this.zoom,
        pan: { x: this.pan.x, y: this.pan.y },
        mid: stagePoint(mid.x, mid.y)
      };
      lastTap = null;
      drag = null;
      stage.classList.remove('is-dragging');
      stage.classList.add('is-pinching');
    };

    const finishPointer = (event, cancelled = false) => {
      const point = pointers.get(event.pointerId);
      if (!point) return;
      pointers.delete(event.pointerId);
      try {
        if (stage.hasPointerCapture?.(event.pointerId)) stage.releasePointerCapture(event.pointerId);
      } catch (error) { /* ignore */ }

      if (pointers.size >= 2) {
        beginPinch();
        return;
      }

      const wasPinch = Boolean(pinch);
      pinch = null;
      stage.classList.remove('is-pinching');

      if (pointers.size === 1) {
        const [id, remaining] = Array.from(pointers.entries())[0];
        drag = { id, x: remaining.x, y: remaining.y, moved: false };
        stage.classList.add('is-dragging');
        return;
      }

      const wasDrag = drag;
      drag = null;
      stage.classList.remove('is-dragging');
      if (cancelled || wasPinch) return;

      const now = performance.now();
      const elapsed = now - point.startTime;
      const movedDistance = Math.hypot(point.x - point.startX, point.y - point.startY);
      const isTap = !(wasDrag && wasDrag.moved) && elapsed <= 360 && movedDistance <= DRAG_THRESHOLD;
      if (!isTap) return;

      if (
        lastTap
        && now - lastTap.time <= DOUBLE_TAP_MS
        && Math.hypot(event.clientX - lastTap.clientX, event.clientY - lastTap.clientY) <= DOUBLE_TAP_DISTANCE
      ) {
        lastTap = null;
        if (this.zoom <= 1.05) {
          const nextZoom = Math.min(MAX_ZOOM, Math.max(DOUBLE_TAP_ZOOM, this.zoom));
          const anchor = stagePoint(event.clientX, event.clientY);
          const k = nextZoom / this.zoom;
          this.animateViewTo(
            nextZoom,
            {
              x: anchor.x * (1 - k) + this.pan.x * k,
              y: anchor.y * (1 - k) + this.pan.y * k
            },
            240
          );
        } else {
          this.resetView();
        }
        return;
      }
      lastTap = { time: now, clientX: event.clientX, clientY: event.clientY };
    };

    stage.addEventListener('wheel', (event) => {
      event.preventDefault();
      const dy = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      this.setZoom(this.zoom * Math.exp(-dy * 0.001), stagePoint(event.clientX, event.clientY));
    }, { passive: false, signal });

    stage.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (pointers.size >= 2) return;
      this.cancelViewTween();
      pointers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        startTime: performance.now()
      });
      try { stage.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }

      if (pointers.size === 1) {
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        stage.classList.add('is-dragging');
      } else {
        beginPinch();
      }
    }, { signal });

    stage.addEventListener('pointermove', (event) => {
      const point = pointers.get(event.pointerId);
      if (!point) return;
      point.x = event.clientX;
      point.y = event.clientY;

      if (pointers.size >= 2) {
        if (!pinch) beginPinch();
        if (!pinch) return;
        const pair = Array.from(pointers.values()).slice(0, 2);
        const distance = Math.max(1, pointerDistance(pair[0], pair[1]));
        const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pinch.zoom * (distance / pinch.dist)));
        const mid = pointerMidpoint(pair[0], pair[1]);
        const center = stagePoint(mid.x, mid.y);
        const k = zoom / pinch.zoom;
        this.setView(zoom, {
          x: center.x - (pinch.mid.x - pinch.pan.x) * k,
          y: center.y - (pinch.mid.y - pinch.pan.y) * k
        });
        return;
      }

      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (dx === 0 && dy === 0) return;
      this.pan.x += dx;
      this.pan.y += dy;
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (
        Math.abs(event.clientX - point.startX) > DRAG_THRESHOLD
        || Math.abs(event.clientY - point.startY) > DRAG_THRESHOLD
      ) {
        drag.moved = true;
      }
    }, { signal });

    stage.addEventListener('pointerup', (event) => finishPointer(event, false), { signal });
    stage.addEventListener('pointercancel', (event) => finishPointer(event, true), { signal });
    stage.addEventListener('lostpointercapture', (event) => finishPointer(event, true), { signal });

    stage.addEventListener('keydown', (event) => {
      const moves = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };
      if (moves[event.key]) {
        event.preventDefault();
        this.cancelViewTween();
        this.pan.x += moves[event.key][0];
        this.pan.y += moves[event.key][1];
      } else if (event.key === 'Home' || event.key === '0') {
        event.preventDefault();
        this.resetView();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        this.setZoom(this.zoom * 1.1);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        this.setZoom(this.zoom / 1.1);
      }
    }, { signal });

    stage.addEventListener('click', (event) => {
      if (event.target.closest('[data-retry]')) this.onRetry();
    }, { signal });
  }

  setStatus(kind, message) {
    const el = this.statusEl;
    if (!el) return;
    clearTimeout(this.statusTimer);
    this.statusTimer = 0;

    if (kind === 'ready') {
      this.stage.classList.remove('is-form-switching');
      if (el.hidden) return;
      const finish = () => {
        el.hidden = true;
        el.className = 'mod-gallery-status';
        el.replaceChildren();
        this.statusTimer = 0;
      };
      if (prefersReducedMotion()) {
        finish();
        return;
      }
      el.className = 'mod-gallery-status is-leaving';
      this.statusTimer = setTimeout(finish, 170);
      return;
    }

    if (kind === 'error') this.stage.classList.remove('is-form-switching');
    el.hidden = false;
    el.className = `mod-gallery-status is-${kind}`;
    if (kind === 'loading') {
      el.innerHTML = `<span class="mod-gallery-spinner" aria-hidden="true"></span><span class="mod-gallery-status-text">${escapeHTML(message)}</span>`;
    } else {
      el.innerHTML = `<span class="mod-gallery-status-text">${escapeHTML(message)}</span><button type="button" class="mod-gallery-retry" data-retry>重试</button>`;
    }
  }

  syncBacking() {
    const gl = this.gl;
    if (!gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const mult = this.ss * Math.max(1, this.zoom);
    const w = this.cssW * dpr * mult;
    const h = this.cssH * dpr * mult;
    const k = Math.min(1, this.cap / Math.max(w, h));
    const nw = Math.max(1, Math.round(w * k));
    const nh = Math.max(1, Math.round(h * k));
    if (this.canvas.width !== nw || this.canvas.height !== nh) {
      this.canvas.width = nw;
      this.canvas.height = nh;
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.pxPerCss = this.canvas.width / this.cssW;
  }

  syncZoomUI() {
    this.onZoom(this.zoom);
  }

  setZoom(value, anchor = null) {
    this.cancelViewTween();
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
    if (!isFinite(next)) return;
    if (anchor && next !== this.zoom) {
      const k = next / this.zoom;
      this.pan.x = anchor.x * (1 - k) + this.pan.x * k;
      this.pan.y = anchor.y * (1 - k) + this.pan.y * k;
    }
    this.zoom = next;
    this.syncBacking();
    this.syncZoomUI();
  }

  setView(zoom, pan) {
    this.cancelViewTween();
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
    if (!isFinite(next)) return;
    this.zoom = next;
    if (pan) {
      this.pan.x = pan.x;
      this.pan.y = pan.y;
    }
    this.syncBacking();
    this.syncZoomUI();
  }

  cancelViewTween() {
    this.viewTween = null;
  }

  _stepViewTween(now) {
    const tween = this.viewTween;
    if (!tween) return;
    const progress = Math.min(1, Math.max(0, (now - tween.start) / tween.duration));
    const eased = 1 - Math.pow(1 - progress, 3);
    this.zoom = tween.fromZoom + (tween.toZoom - tween.fromZoom) * eased;
    this.pan.x = tween.fromX + (tween.toX - tween.fromX) * eased;
    this.pan.y = tween.fromY + (tween.toY - tween.fromY) * eased;
    if (progress >= 1) {
      this.zoom = tween.toZoom;
      this.pan.x = tween.toX;
      this.pan.y = tween.toY;
      this.viewTween = null;
    }
    this.syncBacking();
    this.syncZoomUI();
  }

  animateViewTo(zoom, pan = null, duration = 220) {
    this.cancelViewTween();
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
    if (!isFinite(nextZoom)) return;
    const nextPan = {
      x: pan && Number.isFinite(pan.x) ? pan.x : 0,
      y: pan && Number.isFinite(pan.y) ? pan.y : 0
    };
    const alreadyThere = Math.abs(this.zoom - nextZoom) < 0.001
      && Math.abs(this.pan.x - nextPan.x) < 0.5
      && Math.abs(this.pan.y - nextPan.y) < 0.5;
    if (prefersReducedMotion() || alreadyThere) {
      this.zoom = nextZoom;
      this.pan.x = nextPan.x;
      this.pan.y = nextPan.y;
      this.syncBacking();
      this.syncZoomUI();
      return;
    }
    this.viewTween = {
      start: performance.now(),
      duration,
      fromZoom: this.zoom,
      fromX: this.pan.x,
      fromY: this.pan.y,
      toZoom: nextZoom,
      toX: nextPan.x,
      toY: nextPan.y
    };
  }

  resetView() {
    this.animateViewTo(1, { x: 0, y: 0 }, 220);
  }

  setPaused(value) {
    this.paused = Boolean(value);
  }

  resize() {
    if (this.destroyed) return;
    const rect = this.stage.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    this.cssW = Math.max(1, rect.width);
    this.cssH = Math.max(1, rect.height);
    this.syncBacking();
    if (this.skeleton) this.draw(0);
  }

  _disposeSkeleton() {
    if (this.atlas) {
      try { this.atlas.dispose(); } catch (error) { /* ignore */ }
      this.atlas = null;
    }
    this.skeleton = null;
    this.state = null;
    this.data = null;
  }

  _applySkeleton(atlasText, skelBuf, pageImg) {
    const gl = this.gl;

    // 贴图原样上传：颜色本身已是预乘，不能再 UNPACK_PREMULTIPLY
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

    this._disposeSkeleton();

    const atlas = new spine.TextureAtlas(atlasText, () => new spine.webgl.GLTexture(gl, pageImg));
    const data = new spine.SkeletonBinary(new spine.AtlasAttachmentLoader(atlas)).readSkeletonData(new Uint8Array(skelBuf));
    const skeleton = new spine.Skeleton(data);
    const stateData = new spine.AnimationStateData(data);
    const state = new spine.AnimationState(stateData);

    // 选首选动画：idle → animation → 第一个非表情动画
    const animations = data.animations || [];
    const pick = (names) => names.map((name) => animations.find((item) => item.name === name)).find(Boolean);
    const first = pick(['idle', 'animation'])
      || animations.find((item) => /idle/i.test(item.name) && !item.name.includes('[emo]'))
      || animations.find((item) => !item.name.includes('[emo]') && !item.name.includes('[sub]'))
      || animations[0];

    if (first) {
      state.setAnimation(0, first.name, true);
      state.update(0);
      state.apply(skeleton);
    }
    skeleton.updateWorldTransform();

    // figureBounds：按动画 t=0 的身体部件量取景框（与已验证的查看器 / 原站一致）
    const tmp = spine.Utils.newFloatArray(8192);
    const slotBounds = (slot) => {
      const attachment = slot.getAttachment();
      if (!attachment) return null;
      let arr;
      let count;
      if (attachment instanceof spine.RegionAttachment) {
        attachment.computeWorldVertices(slot.bone, tmp, 0, 2);
        arr = tmp;
        count = 8;
      } else if (attachment instanceof spine.MeshAttachment) {
        count = attachment.worldVerticesLength;
        arr = tmp.length >= count ? tmp : spine.Utils.newFloatArray(count);
        attachment.computeWorldVertices(slot, 0, count, arr, 0, 2);
      } else {
        return null;
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < count / 2; i++) {
        const x = arr[i * 2];
        const y = arr[i * 2 + 1];
        if (!isFinite(x) || !isFinite(y)) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      return maxX > minX ? { x: minX, y: minY, right: maxX, top: maxY } : null;
    };

    const EXCLUDE = /(?:^|[\s_/])(fx|effect|particle|glow|spark|smoke|flare|light|shine|magic|aura)(?:[\s_\d/]|$)/i;
    const BODY = /head|face|hair|body|torso|pelvis|leg|foot|skirt|coat|cloak|arm|hand|neck|helm|muffler/i;
    const candidates = [];
    let allMinX = Infinity;
    let allMinY = Infinity;
    let allMaxX = -Infinity;
    let allMaxY = -Infinity;

    skeleton.slots.forEach((slot) => {
      const rect = slotBounds(slot);
      if (!rect) return;
      if (rect.x < allMinX) allMinX = rect.x;
      if (rect.right > allMaxX) allMaxX = rect.right;
      if (rect.y < allMinY) allMinY = rect.y;
      if (rect.top > allMaxY) allMaxY = rect.top;
      const attachment = slot.getAttachment();
      if (slot.color.a < 0.25 || slot.data.blendMode !== spine.BlendMode.Normal) return;
      let names = `${attachment.name} ${slot.data.name}`;
      for (let bone = slot.bone; bone; bone = bone.parent) names += ` ${bone.data.name}`;
      if (EXCLUDE.test(names)) return;
      rect.body = BODY.test(attachment.name);
      candidates.push(rect);
    });

    const bodyCandidates = candidates.filter((item) => item.body);
    const chosen = bodyCandidates.length >= 3 ? bodyCandidates : candidates;
    let bounds;
    if (chosen.length) {
      bounds = { x: Infinity, y: Infinity, right: -Infinity, top: -Infinity };
      chosen.forEach((item) => {
        if (item.x < bounds.x) bounds.x = item.x;
        if (item.right > bounds.right) bounds.right = item.right;
        if (item.y < bounds.y) bounds.y = item.y;
        if (item.top > bounds.top) bounds.top = item.top;
      });
    } else {
      bounds = { x: allMinX, y: allMinY, right: allMaxX, top: allMaxY };
    }

    this.atlas = atlas;
    this.data = data;
    this.skeleton = skeleton;
    this.state = state;
    this.animName = first ? first.name : null;
    this.boxW = Math.max(1, bounds.right - bounds.x);
    this.boxH = Math.max(1, bounds.top - bounds.y);
    this.cx = (bounds.x + bounds.right) / 2;
    this.cy = (bounds.y + bounds.top) / 2;
    this.zoom = 1;
    this.pan.x = 0;
    this.pan.y = 0;
    this.syncZoomUI();

    // 通知控制面板刷新动画按钮
    const preferred = [];
    ['idle', 'entrance', 'animation'].forEach((name) => {
      const item = animations.find((entry) => entry.name === name);
      if (item) preferred.push({ name: item.name, label: ANIM_LABELS[name] || name });
    });
    if (!preferred.length && first) preferred.push({ name: first.name, label: first.name });
    this.onAnimations(preferred, this.animName);

    this.resize();
    this.draw(0);
  }

  setAnimation(name) {
    if (!this.data || !this.state) return;
    const exists = (this.data.animations || []).some((item) => item.name === name);
    if (!exists) return;
    this.animName = name;
    this.state.setAnimation(0, name, name !== 'entrance');
    this.draw(0);
  }

  async _loadBackground(set, signal) {
    const bases = [SOURCE.pages, ...SOURCE.mirrors];
    const start = preferredBase.static % bases.length;
    for (let step = 0; step < bases.length; step++) {
      const index = (start + step) % bases.length;
      const url = bases[index] + set.bg;
      try {
        const img = await loadImageElement(url, signal, ASSET_TIMEOUT);
        if (signal.aborted || this.destroyed) return;
        preferredBase.static = index;
        this.bgEl.src = url;
        this.bgEl.hidden = false;
        this.bgEl.style.transform = `translate(${this.pan.x}px, ${this.pan.y}px) scale(${this.zoom})`;
        return img;
      } catch (error) {
        if (signal.aborted) throw abortError(signal);
      }
    }
    if (!this.destroyed) {
      this.bgEl.hidden = true;
      this.bgEl.removeAttribute('src');
    }
  }

  async loadSet(set, signal) {
    if (this.fatal) throw new Error(this.fatal);
    if (!this.gl) throw new Error('当前浏览器无法使用 WebGL');

    // 立即隐藏旧背景，避免形态切换时背景错配一帧
    if (this.skeleton) this.stage.classList.add('is-form-switching');
    this.bgEl.hidden = true;
    this.bgEl.removeAttribute('src');
    this.setStatus('loading', `> loading ${set.illust} …`);

    // 原站 resources.js 的别名修复：twins_android 原版骨架要从 spine-recovered 取
    const dir = set.illust.endsWith('_kong') ? 'resources/illust-jp/' : 'gtasset/assets/illust/';
    const skeletonDir = RECOVERED_ILLUSTS.has(set.illust) ? 'resources/spine-recovered/' : dir;
    const pngName = set.png || set.illust;

    const [atlasText, skelBuf, texture] = await Promise.all([
      fetchAsset(`${skeletonDir}${set.illust}.atlas`, 'text', signal),
      fetchAsset(`${skeletonDir}${set.illust}.bytes`, 'buffer', signal),
      fetchImage(`${dir}${pngName}.png`, signal)
    ]);

    if (signal.aborted || this.destroyed) {
      URL.revokeObjectURL(texture.url);
      return;
    }

    this._applySkeleton(atlasText, skelBuf, texture.img);
    URL.revokeObjectURL(texture.url);
    this.stage.classList.remove('is-form-switching');
    this.setStatus('ready', '');

    // 背景图不阻塞主体：先显示立绘，背景到了再叠上
    this._loadBackground(set, signal).catch((error) => {
      if (!signal.aborted) console.warn('[立绘馆] 背景图加载失败：', set.illust, error);
    });
  }

  draw(dt) {
    const gl = this.gl;
    if (!gl) return;
    const { skeleton, state, shader, batcher, renderer, mvp } = this;

    if (!skeleton || !state) {
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }

    if (!this.paused) state.update(dt || 0);
    state.apply(skeleton);
    skeleton.updateWorldTransform();
    this.stage.dataset.zoom = this.zoom.toFixed(3);
    this.stage.dataset.pan = `${Math.round(this.pan.x)},${Math.round(this.pan.y)}`;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // 身体框宽占 92%、高占 90%，乘 zoom → CSS 像素 / 世界单位
    const unit = Math.min((this.cssW * 0.92) / this.boxW, (this.cssH * 0.9) / this.boxH) * this.zoom;
    const scale = unit * this.pxPerCss;
    const viewW = this.canvas.width / scale;
    const viewH = this.canvas.height / scale;
    // 视野中心（世界坐标）：身体框中心对齐盒子中心，再按 pan 反向挪；
    // 世界 y 向上、屏幕 y 向下，纵向要 + pan.y/unit
    const vcx = this.cx - this.pan.x / unit;
    const vcy = this.cy + this.pan.y / unit;
    mvp.ortho2d(vcx - viewW / 2, vcy - viewH / 2, viewW, viewH);

    if (this.bgEl.getAttribute('src')) {
      this.bgEl.style.transform = `translate(${this.pan.x}px, ${this.pan.y}px) scale(${this.zoom})`;
    }

    shader.bind();
    shader.setUniformi(spine.webgl.Shader.SAMPLER, 0);
    shader.setUniform4x4f(spine.webgl.Shader.MVP_MATRIX, mvp.values);
    batcher.begin(shader);
    renderer.draw(batcher, skeleton);
    batcher.end();
  }

  loop(now) {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden) return;
    if (this.viewTween) this._stepViewTween(now);
    if (!this.skeleton) return;
    const dt = this.last ? Math.min((now - this.last) / 1000, 1 / 30) : 0;
    this.last = now;
    this.draw(dt);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cancelViewTween();
    clearTimeout(this.statusTimer);
    cancelAnimationFrame(this.raf);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    this.abort.abort();
    this._disposeSkeleton();
    try {
      this.renderer?.dispose?.();
      this.batcher?.dispose?.();
      this.shader?.dispose?.();
    } catch (error) { /* ignore */ }
    const lose = this.gl?.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  }
}

/* ==========================================================================
   DETAIL VIEW
   ========================================================================== */

function detailHeaderMarkup(hero) {
  if (!hero) {
    return `
      <p class="eyebrow eyebrow--accent">ARCHIVE // UNKNOWN_HERO</p>
      <h2 class="view-title detail-title" id="gallery-detail-title" tabindex="-1">角色不存在</h2>
      <p class="view-subtitle detail-summary">这个编号没有对应的角色立绘，可能是链接拼写有误；也可以直接从左侧筛选结果里挑一位角色。</p>
    `;
  }
  return `
    <div class="mod-gallery-head-tags" aria-label="角色信息">
      <span class="mod-gallery-head-tag mod-gallery-head-tag--element" data-element="${escapeHTML(hero.element)}">${escapeHTML(hero.element)}属性</span>
      <span class="mod-gallery-head-tag">${escapeHTML(hero.role)}</span>
      <span class="mod-gallery-head-tag mod-gallery-head-tag--stars" aria-label="初始 ${hero.stars} 星">初始 <span class="mod-gallery-head-stars" aria-hidden="true">${starsText(hero.stars)}</span></span>
    </div>
    <h2 class="view-title detail-title" id="gallery-detail-title" tabindex="-1">${escapeHTML(hero.name)}</h2>
    ${hero.en ? `<p class="mod-gallery-head-en">${escapeHTML(hero.en)}</p>` : ''}
    <div class="detail-meta">
      <span class="detail-status detail-status--ready">可交互</span>
      <ul class="detail-tags" aria-label="技术标签">
        <li class="detail-tag">Spine 3.8</li>
        <li class="detail-tag">WebGL</li>
        <li class="detail-tag">CDN STREAM</li>
        <li class="detail-tag">3:4 STAGE</li>
      </ul>
    </div>
  `;
}

function detailContentMarkup(hero) {
  const index = HEROES.indexOf(hero);
  const prevHero = index > 0 ? HEROES[index - 1] : null;
  const nextHero = index < HEROES.length - 1 ? HEROES[index + 1] : null;
  const touchUI = window.matchMedia(TOUCH_UI_QUERY).matches;
  const mouseHint = '滚轮缩放 · 按住拖动 · 方向键微调 · Home 复位';
  const touchHint = '双指缩放 · 拖动平移 · 双击放大/复位';
  const ariaHint = touchUI
    ? '双指缩放，单指拖动平移，双击放大或复位'
    : '鼠标滚轮缩放，按住拖动平移，方向键微调，Home 复位';

  const formsMarkup = hero.sets.map((set, i) => `
    <button type="button" class="mod-gallery-form" data-set="${i}" aria-pressed="${i === 0}">${escapeHTML(set.label)}</button>
  `).join('');
  const formOptionsMarkup = hero.sets.map((set, i) => `
    <option value="${i}">${escapeHTML(set.label)}</option>
  `).join('');
  const formPickerMarkup = hero.sets.length > 1
    ? `<label class="mod-gallery-form-picker">
         <span class="mod-gallery-form-picker__tag" aria-hidden="true">形态</span>
         <select class="mod-gallery-form-select" id="mod-gallery-form-select" aria-label="切换立绘形态">${formOptionsMarkup}</select>
       </label>`
    : `<span class="mod-gallery-form-picker mod-gallery-form-picker--static"><span class="mod-gallery-form-picker__tag" aria-hidden="true">形态</span><span class="mod-gallery-form-picker__value">${escapeHTML(hero.sets[0].label)}</span></span>`;

  const prevMarkup = prevHero
    ? `<a class="btn btn--ghost btn--compact" href="#gallery/${encodeURIComponent(prevHero.id)}" rel="prev" data-hero-link data-hero-id="${escapeHTML(prevHero.id)}"><span aria-hidden="true">←</span> ${escapeHTML(prevHero.name)}</a>`
    : '<span class="btn btn--ghost btn--compact is-disabled" aria-disabled="true">← 已是首位</span>';
  const nextMarkup = nextHero
    ? `<a class="btn btn--ghost btn--compact" href="#gallery/${encodeURIComponent(nextHero.id)}" rel="next" data-hero-link data-hero-id="${escapeHTML(nextHero.id)}">${escapeHTML(nextHero.name)} <span aria-hidden="true">→</span></a>`
    : '<span class="btn btn--ghost btn--compact is-disabled" aria-disabled="true">已是末位 →</span>';

  return `
    <div class="mod-gallery-layout">
      <section class="mod-gallery-panel mod-gallery-viewer-panel" aria-label="立绘舞台">
        <div class="mod-gallery-panel-top">
          ${formPickerMarkup}
          <span class="mod-gallery-code mod-gallery-node-code">NODE // <b id="mod-gallery-illust-name">…</b></span>
          <span class="mod-gallery-code mod-gallery-zoom-code">ZOOM <b id="mod-gallery-zoom-readout">100%</b></span>
        </div>

        <div class="mod-gallery-stage" id="mod-gallery-stage" tabindex="0" role="application"
             aria-label="${escapeHTML(hero.name)} 立绘，${ariaHint}"
             title="${touchUI ? touchHint : mouseHint}">
          <img class="mod-gallery-bg" alt="" aria-hidden="true" draggable="false" hidden>
          <canvas class="mod-gallery-canvas"></canvas>
          <div class="mod-gallery-status" role="status"></div>
        </div>

        <p class="mod-gallery-hint">
          <span class="mod-gallery-hint__touch">${touchHint}</span>
          <span class="mod-gallery-hint__mouse">${mouseHint}</span>
        </p>
      </section>

      <aside class="mod-gallery-side">
        <section class="mod-gallery-panel mod-gallery-controls" aria-label="立绘控制">
          <div class="mod-gallery-block mod-gallery-block--forms">
            <p class="mod-gallery-label">FORMS // 立绘形态</p>
            <div class="mod-gallery-forms" role="group" aria-label="切换立绘形态">${formsMarkup}</div>
          </div>

          <div class="mod-gallery-block mod-gallery-block--anim">
            <p class="mod-gallery-label">ANIMATION // 动画</p>
            <div class="mod-gallery-anims" role="group" aria-label="动画" id="mod-gallery-anims"></div>
          </div>

          <div class="mod-gallery-block mod-gallery-block--view">
            <p class="mod-gallery-label">VIEW // 视图</p>
            <div class="mod-gallery-row">
              <button type="button" class="btn btn--ghost btn--compact" id="mod-gallery-pause" aria-pressed="false">暂停</button>
              <button type="button" class="btn btn--ghost btn--compact" id="mod-gallery-reset">复位</button>
            </div>
            <label class="mod-gallery-zoom">
              <span>缩放</span>
              <input type="range" id="mod-gallery-zoom" min="${MIN_ZOOM * 100}" max="${MAX_ZOOM * 100}" step="1" value="100" aria-label="缩放比例">
              <output id="mod-gallery-zoom-value" for="mod-gallery-zoom">100%</output>
            </label>
          </div>
        </section>

        <section class="mod-gallery-panel mod-gallery-facts" aria-label="角色档案">
          <p class="mod-gallery-label">ARCHIVE // 角色档案</p>
          <dl class="mod-gallery-fact-list">
            <div><dt>属性</dt><dd>${elementBadge(hero.element)}</dd></div>
            <div><dt>职业</dt><dd>${escapeHTML(hero.role)}</dd></div>
            <div><dt>初始星级</dt><dd class="mod-gallery-stars" aria-label="${hero.stars} 星">${starsText(hero.stars)}</dd></div>
            <div><dt>立绘套数</dt><dd>${hero.sets.length} 套</dd></div>
            <div><dt>档案编号</dt><dd class="mod-gallery-mono">${heroCode(hero)} / ${HEROES.length}</dd></div>
          </dl>
        </section>

        <nav class="mod-gallery-pager" aria-label="角色切换">
          ${prevMarkup}
          ${nextMarkup}
        </nav>
        <p class="mod-gallery-index-line" aria-hidden="true">${heroCode(hero)} · ${hero.sets.length} SETS · ${escapeHTML(hero.element)} / ${escapeHTML(hero.role)}</p>
      </aside>
    </div>
  `;
}

function heroRowMarkup(hero, isCurrent) {
  const label = `${hero.name}，${hero.element}属性${hero.role}，初始${hero.stars}星`;
  return `
    <li>
      <a class="mod-gallery-hero-row${isCurrent ? ' is-current' : ''}" href="#gallery/${encodeURIComponent(hero.id)}"
         data-hero-link data-hero-id="${escapeHTML(hero.id)}" data-element="${escapeHTML(hero.element)}"
         aria-label="${escapeHTML(label)}"${isCurrent ? ' aria-current="true"' : ''}>
        <span class="mod-gallery-hero-row__thumb" aria-hidden="true">
          <img src="${escapeHTML(coverUrl(hero))}" alt="" width="300" height="400" loading="lazy" decoding="async">
        </span>
        <span class="mod-gallery-hero-row__text">
          <span class="mod-gallery-hero-row__name">${escapeHTML(hero.name)}</span>
          <span class="mod-gallery-hero-row__meta">
            ${elementBadge(hero.element)}
            <span class="mod-gallery-hero-row__role">${escapeHTML(hero.role)}</span>
            <span class="mod-gallery-hero-row__stars" aria-hidden="true">${starsText(hero.stars)}</span>
          </span>
        </span>
      </a>
    </li>
  `;
}

function setupDetailViewer(container, hero) {
  const stageEl = container.querySelector('#mod-gallery-stage');
  const bgEl = container.querySelector('.mod-gallery-bg');
  const canvasEl = container.querySelector('.mod-gallery-canvas');
  const statusEl = container.querySelector('.mod-gallery-status');
  const formsBox = container.querySelector('.mod-gallery-forms');
  const formSelect = container.querySelector('#mod-gallery-form-select');
  const animBox = container.querySelector('#mod-gallery-anims');
  const pauseBtn = container.querySelector('#mod-gallery-pause');
  const resetBtn = container.querySelector('#mod-gallery-reset');
  const zoomInput = container.querySelector('#mod-gallery-zoom');
  const zoomValue = container.querySelector('#mod-gallery-zoom-value');
  const zoomReadout = container.querySelector('#mod-gallery-zoom-readout');
  const illustNameEl = container.querySelector('#mod-gallery-illust-name');

  let viewer = null;
  let loadController = null;
  let currentIndex = 0;
  let destroyed = false;

  function syncZoom(zoom) {
    const pct = Math.round(zoom * 100);
    if (zoomInput) zoomInput.value = String(pct);
    if (zoomValue) zoomValue.textContent = `${pct}%`;
    if (zoomReadout) zoomReadout.textContent = `${pct}%`;
  }

  function syncAnimButtons(list, active) {
    if (!animBox) return;
    animBox.innerHTML = list.map((item) => `
      <button type="button" class="mod-gallery-chip" data-anim="${escapeHTML(item.name)}" aria-pressed="${item.name === active}">${escapeHTML(item.label)}</button>
    `).join('');
    animBox.dataset.ready = '1';
  }

  function syncForms() {
    formsBox.querySelectorAll('.mod-gallery-form').forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === currentIndex));
    });
    if (formSelect) formSelect.value = String(currentIndex);
    if (illustNameEl) illustNameEl.textContent = hero.sets[currentIndex].illust;
  }

  function loadSet(index, { force = false } = {}) {
    if (destroyed || !viewer) return;
    if (!force && index === currentIndex && viewer.skeleton) return;
    currentIndex = index;
    syncForms();

    if (loadController) loadController.abort();
    loadController = new AbortController();
    const { signal } = loadController;
    const set = hero.sets[index];

    viewer.loadSet(set, signal).catch((error) => {
      if (signal.aborted || error?.name === 'AbortError' || destroyed) return;
      console.warn('[立绘馆] 立绘加载失败：', set.illust, error);
      viewer.setStatus('error', `资源节点不可达：${set.illust}（已尝试全部 CDN 镜像）`);
    });
  }

  formsBox.addEventListener('click', (event) => {
    const button = event.target.closest('.mod-gallery-form');
    if (!button) return;
    const index = Number(button.dataset.set);
    if (Number.isInteger(index)) loadSet(index);
  });

  formSelect?.addEventListener('change', () => {
    const index = Number(formSelect.value);
    if (Number.isInteger(index)) loadSet(index);
  });

  animBox.addEventListener('click', (event) => {
    const button = event.target.closest('.mod-gallery-chip');
    if (!button || !viewer) return;
    viewer.setAnimation(button.dataset.anim);
    animBox.querySelectorAll('.mod-gallery-chip').forEach((chip) => {
      chip.setAttribute('aria-pressed', String(chip === button));
    });
  });

  pauseBtn.addEventListener('click', () => {
    if (!viewer) return;
    const next = !viewer.paused;
    viewer.setPaused(next);
    pauseBtn.setAttribute('aria-pressed', String(next));
    pauseBtn.textContent = next ? '继续' : '暂停';
  });

  resetBtn.addEventListener('click', () => {
    if (viewer) viewer.resetView();
  });

  zoomInput.addEventListener('input', () => {
    if (viewer) viewer.setZoom(Number(zoomInput.value) / 100);
  });

  syncForms();

  loadSpineRuntime()
    .then(() => {
      if (destroyed) return;
      viewer = new SpineStage({
        stage: stageEl,
        canvas: canvasEl,
        bgEl,
        statusEl,
        onZoom: syncZoom,
        onAnimations: syncAnimButtons,
        onRetry: () => loadSet(currentIndex, { force: true })
      });
      loadSet(0, { force: true });
    })
    .catch((error) => {
      if (destroyed) return;
      console.warn('[立绘馆] Spine 运行时加载失败：', error);
      statusEl.hidden = false;
      statusEl.className = 'mod-gallery-status is-error';
      statusEl.innerHTML = '<span class="mod-gallery-status-text">Spine 渲染引擎加载失败，请刷新后重试</span>';
    });

  return () => {
    destroyed = true;
    if (loadController) loadController.abort();
    if (viewer) viewer.destroy();
    viewer = null;
  };
}

function mountDetail(root, heroId) {
  const initialHero = HEROES.find((item) => item.id === heroId) || null;
  const compact = !window.matchMedia(WIDE_DETAIL_QUERY).matches;

  document.title = initialHero
    ? `${initialHero.name} · 立绘馆 · 数字基地`
    : '角色不存在 · 立绘馆 · 数字基地';

  root.innerHTML = `
    <div class="mod-gallery-root mod-gallery-detail" data-hero="${escapeHTML(initialHero ? initialHero.id : '')}" data-element="${escapeHTML(initialHero ? initialHero.element : '')}">
      <a class="view-back" href="#gallery" id="mod-gallery-back">← 返回立绘馆</a>

      <header class="detail-header mod-gallery-head" id="mod-gallery-detail-head">${detailHeaderMarkup(initialHero)}</header>

      <div class="mod-gallery-detail-browser">
        <div class="mod-gallery-detail-sidebar">
          ${filterPanelMarkup({ open: !compact })}
          <section class="mod-gallery-hero-panel" aria-label="筛选结果与角色切换">
            <p class="mod-gallery-label">MATCHED // 筛选结果</p>
            <ul class="mod-gallery-hero-list" id="mod-gallery-hero-list"></ul>
            <p class="mod-gallery-hero-empty" id="mod-gallery-hero-empty" hidden>没有符合条件的角色</p>
          </section>
        </div>
        <div class="mod-gallery-detail-content" id="mod-gallery-detail-content"></div>
      </div>

      ${creditMarkup()}
    </div>
  `;

  const detailRoot = root.querySelector('.mod-gallery-detail');
  const headEl = root.querySelector('#mod-gallery-detail-head');
  const contentEl = root.querySelector('#mod-gallery-detail-content');
  const heroListEl = root.querySelector('#mod-gallery-hero-list');
  const heroEmptyEl = root.querySelector('#mod-gallery-hero-empty');
  const filterPanel = root.querySelector('.mod-gallery-filters');

  let currentHeroId = initialHero ? initialHero.id : null;
  let cleanupViewer = () => {};
  let destroyed = false;
  let switchTimer = 0;
  let switchToken = 0;

  function renderHeroList() {
    const list = filteredHeroes();
    heroListEl.innerHTML = list.map((hero) => heroRowMarkup(hero, hero.id === currentHeroId)).join('');
    heroListEl.hidden = list.length === 0;
    heroEmptyEl.hidden = list.length > 0;
    animateResultItems(heroListEl, '.mod-gallery-hero-row');
  }

  function renderHeroContent(hero) {
    contentEl.innerHTML = detailContentMarkup(hero);
    cleanupViewer = setupDetailViewer(contentEl, hero);
  }

  function syncActiveRow() {
    heroListEl.querySelectorAll('.mod-gallery-hero-row').forEach((row) => {
      const active = row.dataset.heroId === currentHeroId;
      row.classList.toggle('is-current', active);
      if (active) row.setAttribute('aria-current', 'true');
      else row.removeAttribute('aria-current');
    });
  }

  function openHero(nextId, { push = true, scroll = false, collapse = false } = {}) {
    if (destroyed) return;
    const hero = HEROES.find((item) => item.id === nextId);
    if (!hero) return;
    if (hero.id === currentHeroId && contentEl.childElementCount) return;

    clearTimeout(switchTimer);
    switchTimer = 0;
    const token = ++switchToken;
    cleanupViewer();
    cleanupViewer = () => {};
    currentHeroId = hero.id;

    if (push) {
      try {
        history.pushState(null, '', `#gallery/${encodeURIComponent(hero.id)}`);
      } catch (error) {
        window.location.hash = `#gallery/${encodeURIComponent(hero.id)}`;
      }
    }

    document.title = `${hero.name} · 立绘馆 · 数字基地`;
    detailRoot.dataset.hero = hero.id;
    detailRoot.dataset.element = hero.element;
    headEl.innerHTML = detailHeaderMarkup(hero);
    if (!prefersReducedMotion()) {
      headEl.classList.remove('is-hero-enter');
      void headEl.offsetWidth;
      headEl.classList.add('is-hero-enter');
    }
    syncActiveRow();

    if (collapse && filterPanel) {
      if (filterPanel._filterAccordion) filterPanel._filterAccordion.closeImmediately();
      else filterPanel.open = false;
    }
    if (scroll) window.scrollTo(0, 0);
    if (collapse) contentEl.scrollIntoView({ block: 'start', behavior: 'auto' });

    const canFade = !prefersReducedMotion() && contentEl.childElementCount > 0;
    if (!canFade) {
      contentEl.classList.remove('is-switching-out');
      renderHeroContent(hero);
      return;
    }

    contentEl.classList.add('is-switching-out');
    switchTimer = setTimeout(() => {
      switchTimer = 0;
      if (destroyed || token !== switchToken) return;
      renderHeroContent(hero);
      contentEl.classList.remove('is-switching-out');
    }, 105);
  }

  // 左侧筛选面板与列表页共用同一份 filter 状态，筛选结果实时刷新
  bindFilterPanel(filterPanel, renderHeroList);
  renderHeroList();

  if (initialHero) {
    contentEl.innerHTML = detailContentMarkup(initialHero);
    cleanupViewer = setupDetailViewer(contentEl, initialHero);
  } else {
    contentEl.innerHTML = `
      <p class="module-load-state"><strong>没有找到角色「${escapeHTML(heroId || '')}」</strong><span>这个编号没有对应的角色立绘，可能是链接拼写有误。可以从左侧筛选结果里直接挑一位角色，或返回立绘馆。</span></p>
    `;
  }

  // 侧栏结果行与「上一 / 下一角色」都走原地切换，筛选框和滚动位置不丢
  detailRoot.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-hero-link]');
    if (!link || event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const nextId = link.dataset.heroId;
    if (!nextId) return;
    const fromSidebar = Boolean(link.closest('.mod-gallery-hero-list'));
    const wide = window.matchMedia(WIDE_DETAIL_QUERY).matches;
    openHero(nextId, { push: true, scroll: !fromSidebar, collapse: fromSidebar && !wide });
  });

  // 从详情返回列表时恢复滚动位置
  const backLink = root.querySelector('#mod-gallery-back');
  if (backLink) {
    backLink.addEventListener('click', () => {
      pendingListScroll = listScroll;
    });
  }

  // 徽标 / 键盘焦点落在标题上
  const heading = root.querySelector('#gallery-detail-title');
  if (heading && document.activeElement === document.body) {
    heading.focus({ preventScroll: true });
  }

  return () => {
    destroyed = true;
    switchToken++;
    clearTimeout(switchTimer);
    switchTimer = 0;
    contentEl.classList.remove('is-switching-out');
    cleanupViewer();
    cleanupViewer = () => {};
  };
}

/* ==========================================================================
   Module entry
   ========================================================================== */

export const id = 'gallery';
export const title = '立绘馆';
export const status = 'available';

/**
 * @param {HTMLElement} root     （#gallery-view-root）
 * @param {{ heroId?: string|null }} context
 * @returns {() => void} cleanup
 */
export function mount(root, context = {}) {
  if (!(root instanceof HTMLElement)) return () => {};
  const heroId = context.heroId || null;
  return heroId ? mountDetail(root, heroId) : mountList(root);
}