/* ==========================================================================
   Module: gallery · 立绘馆
   坎公骑冠剑 173 位角色 / 328 套 Spine 立绘展示。
   - 资源不在本仓库：按 SOURCE.mirrors 顺序从原站 CDN（jsDelivr 镜像 + raw）按需加载
   - 列表：搜索 / 属性 / 职业 / 初始星级筛选，卡片封面为本地离线的 3:4 清晰 WebP（原站精灵表作兜底）
   - 详情：左侧保留同一套筛选面板与结果列表可实时切换角色；3:4 舞台保持已验证的预乘渲染管线
   - 所有节点与样式均以 .mod-gallery-* 隔离，mount() 返回清理函数
   ========================================================================== */

import { HEROES, SOURCE, PORTRAIT_SHEET, ELEMENTS, ROLES, STARS } from './gallery-data.js';
import { MOTION } from '../../shared/motion.js';
import { escapeHTML } from '../../shared/dom.js';
import { enhanceSelect } from '../../shared/select.js';
import { readJSON, writeJSON } from '../../shared/storage.js';
import { sparkBurst, sparkBurstAt } from '../../shared/click-fx.js';
import { VIDEO_FPS, VIDEO_TARGET_SECONDS, createMp4Encoder, findAvcConfig } from './video-export.js';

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
const COMPACT_PAGE_SIZE = 18;
const DESKTOP_PAGE_ROWS = 4;
const PAGE_EXIT_MS = 110;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const FAVORITES_EXPORT_SCHEMA = 'looseck-gallery-favorites';
const FAVORITES_EXPORT_VERSION = 1;
const FAVORITES_IMPORT_MAX_BYTES = 512 * 1024;
const RANDOM_WALLPAPER_TIMEOUT_MS = 12000;
const FILTER_SORTS = new Set(['default', 'sets-desc', 'sets-asc']);

function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function pageSizeForColumns(columns) {
  const cols = Math.max(1, Math.floor(columns) || 1);
  return cols <= 2 ? COMPACT_PAGE_SIZE : cols * DESKTOP_PAGE_ROWS;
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

const filter = { query: '', element: 'all', role: 'all', stars: 'all', favoritesOnly: false, unfavoritedOnly: false, sort: 'default' };
const LIST_RETURN_KEY = 'mod-gallery-list-return-v1';
let currentPage = 1;
let savedListPosition = readListReturnState();
let portraitPromise = null;
let portraitState = null; // { imageUrl, width, height, frames: Map<name, {x,y,w,h}> }

const FAVORITES_KEY = 'mod-gallery-favorites-v1';
const HERO_IDS = new Set(HEROES.map((hero) => hero.id));
let favorites = loadFavorites();
let randomWallpaperTicket = null;

function readListReturnState() {
  try {
    const raw = window.sessionStorage.getItem(LIST_RETURN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Number.isFinite(parsed.scrollY)) return null;
    return {
      page: Number.isFinite(parsed.page) ? Math.max(1, Math.floor(parsed.page)) : 1,
      scrollY: Math.max(0, parsed.scrollY),
      heroId: typeof parsed.heroId === 'string' ? parsed.heroId : null,
      offset: Number.isFinite(parsed.offset) ? parsed.offset : null
    };
  } catch (error) {
    return null;
  }
}

function writeListReturnState(state) {
  try {
    window.sessionStorage.setItem(LIST_RETURN_KEY, JSON.stringify(state));
  } catch (error) {
    // Scroll memory is a convenience only; private mode can keep it in memory.
  }
}

function saveListPosition(heroId = null, card = null) {
  const offset = card ? card.getBoundingClientRect().top : null;
  savedListPosition = {
    page: currentPage,
    scrollY: Math.max(0, window.scrollY),
    heroId: heroId || null,
    offset: Number.isFinite(offset) ? offset : null
  };
  writeListReturnState(savedListPosition);
}

function applySavedListScroll(grid, state) {
  let target = state ? state.scrollY : 0;
  if (state && state.heroId) {
    const card = Array.from(grid.querySelectorAll('.mod-gallery-card')).find(
      (item) => item.dataset.hero === state.heroId
    );
    if (card && Number.isFinite(state.offset)) {
      const cardTop = card.getBoundingClientRect().top + window.scrollY;
      target = cardTop - state.offset;
    }
  }

  const rootEl = document.documentElement;
  const maxScroll = Math.max(0, rootEl.scrollHeight - window.innerHeight);
  target = Math.max(0, Math.min(target, maxScroll));

  const previousBehavior = rootEl.style.scrollBehavior;
  rootEl.style.scrollBehavior = 'auto';
  window.scrollTo(0, target);
  rootEl.style.scrollBehavior = previousBehavior;
}

function restoreListScrollAfterRender(root, grid) {
  const state = savedListPosition;
  const run = () => {
    if (!grid.isConnected || !root.isConnected) return;
    applySavedListScroll(grid, state);
  };
  // Double rAF: wait until the freshly rendered grid has a stable layout.
  requestAnimationFrame(() => requestAnimationFrame(run));
}

const EXPORT_RATIOS = {
  '3:4': { label: '3:4', hint: '舞台原图', sizes: { hd: [1080, 1440], uhd: [2160, 2880] }, video: [1080, 1440], preview: [360, 480] },
  '9:16': { label: '9:16', hint: '手机壁纸', sizes: { hd: [1440, 2560], uhd: [2160, 3840] }, video: [1080, 1920], preview: [270, 480] },
  '9:20': { label: '9:20', hint: '手机全屏', sizes: { hd: [1080, 2400], uhd: [1440, 3200] }, video: [1080, 2400], preview: [270, 600] },
  '16:9': { label: '16:9', hint: '电脑壁纸', sizes: { hd: [2560, 1440], uhd: [3840, 2160] }, video: [1920, 1080], preview: [480, 270] }
};
const IS_IOS = /iP(hone|od|ad)/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const exportBackgroundCache = new Map();
const exportBackgroundPending = new Map();
let galleryToastEl = null;
let galleryToastTimer = 0;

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

/* --------------------------------------------------------------------------
   Favorites (localStorage, per hero)
   -------------------------------------------------------------------------- */

function normalizeFavoriteIds(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.filter((id) => {
    if (typeof id !== 'string' || !HERO_IDS.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function loadFavorites() {
  return new Set(normalizeFavoriteIds(readJSON(FAVORITES_KEY, [])));
}

function persistFavorites(nextFavorites = favorites) {
  return writeJSON(FAVORITES_KEY, Array.from(nextFavorites));
}

function favoriteExportDateStamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function exportFavorites() {
  const heroIds = HEROES.filter((hero) => favorites.has(hero.id)).map((hero) => hero.id);
  if (!heroIds.length) {
    showGalleryToast('还没有收藏角色，先收藏几位再导出');
    return false;
  }
  const payload = {
    schema: FAVORITES_EXPORT_SCHEMA,
    version: FAVORITES_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    heroIds
  };
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: 'application/json' });
  triggerBlobDownload(blob, `looseck-gallery-favorites-${favoriteExportDateStamp()}.json`);
  showGalleryToast(`已导出 ${heroIds.length} 位收藏角色`);
  return true;
}

function readTextFile(file) {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('FILE_READ_FAILED'));
    reader.readAsText(file);
  });
}

async function importFavoritesFile(file) {
  if (!file) return { ok: false, message: '没有选择要导入的收藏文件' };
  if (file.size > FAVORITES_IMPORT_MAX_BYTES) {
    return { ok: false, message: '收藏文件太大，无法导入（上限 512 KB）' };
  }

  let text = '';
  try {
    text = await readTextFile(file);
  } catch (error) {
    return { ok: false, message: '读取收藏文件失败，请重新选择' };
  }

  let payload = null;
  try {
    payload = JSON.parse(text);
  } catch (error) {
    return { ok: false, message: '收藏文件不是有效的 JSON' };
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
    || payload.schema !== FAVORITES_EXPORT_SCHEMA
    || payload.version !== FAVORITES_EXPORT_VERSION
    || !Array.isArray(payload.heroIds)) {
    return { ok: false, message: '收藏文件格式或版本不支持' };
  }

  const rawIds = payload.heroIds;
  const validIds = normalizeFavoriteIds(rawIds);
  const addedIds = validIds.filter((id) => !favorites.has(id));
  const existingCount = validIds.length - addedIds.length;
  const ignoredCount = rawIds.length - validIds.length;

  if (addedIds.length) {
    const merged = new Set(favorites);
    addedIds.forEach((id) => merged.add(id));
    if (!persistFavorites(merged)) {
      return { ok: false, message: '导入失败：浏览器本地存储不可用' };
    }
    favorites = merged;
  }

  return {
    ok: true,
    added: addedIds.length,
    existing: existingCount,
    ignored: ignoredCount
  };
}

function isFavorite(heroId) {
  return favorites.has(heroId);
}

function toggleFavorite(heroId) {
  if (!HERO_IDS.has(heroId)) return false;
  const added = !favorites.has(heroId);
  if (added) favorites.add(heroId);
  else favorites.delete(heroId);
  persistFavorites();
  return added;
}

function syncFavoriteButton(button, heroName, active) {
  if (!button) return;
  button.setAttribute('aria-pressed', String(active));
  button.setAttribute('aria-label', `${active ? '取消收藏' : '收藏'}${heroName}`);
  button.title = active ? '取消收藏' : '收藏';
  const icon = button.querySelector('[data-favorite-icon]');
  if (icon) icon.textContent = active ? '♥' : '♡';
  const text = button.querySelector('[data-favorite-text]');
  if (text) text.textContent = active ? '已收藏' : '收藏';
}

function popFavoriteButton(button) {
  if (!button || prefersReducedMotion()) return;
  button.classList.remove('is-popping');
  void button.offsetWidth;
  button.classList.add('is-popping');
  button.addEventListener('animationend', () => button.classList.remove('is-popping'), { once: true });
}

/* --------------------------------------------------------------------------
   Random pick + lightweight toast
   -------------------------------------------------------------------------- */

function pickRandomHero(pool, excludeId = null) {
  const candidates = excludeId ? pool.filter((hero) => hero.id !== excludeId) : pool;
  if (!candidates.length) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function clearRandomWallpaperTicket() {
  if (!randomWallpaperTicket) return;
  window.clearTimeout(randomWallpaperTicket.timer);
  randomWallpaperTicket = null;
}

function queueRandomWallpaper(heroId) {
  clearRandomWallpaperTicket();
  const ticket = {
    heroId,
    expiresAt: Date.now() + RANDOM_WALLPAPER_TIMEOUT_MS,
    timer: 0
  };
  ticket.timer = window.setTimeout(() => {
    if (randomWallpaperTicket === ticket) randomWallpaperTicket = null;
  }, RANDOM_WALLPAPER_TIMEOUT_MS);
  randomWallpaperTicket = ticket;
}

function takeRandomWallpaperTicket(heroId) {
  const ticket = randomWallpaperTicket;
  if (!ticket) return false;
  clearRandomWallpaperTicket();
  return ticket.heroId === heroId && Date.now() <= ticket.expiresAt;
}

function showGalleryToast(message) {
  if (!message) return;
  if (!galleryToastEl || !galleryToastEl.isConnected) {
    galleryToastEl = document.createElement('div');
    galleryToastEl.className = 'mod-gallery-toast';
    galleryToastEl.setAttribute('role', 'status');
    galleryToastEl.setAttribute('aria-live', 'polite');
    document.body.append(galleryToastEl);
  }
  galleryToastEl.textContent = message;
  galleryToastEl.classList.remove('is-show');
  void galleryToastEl.offsetWidth;
  galleryToastEl.classList.add('is-show');
  clearTimeout(galleryToastTimer);
  galleryToastTimer = setTimeout(() => {
    galleryToastEl?.classList.remove('is-show');
    galleryToastTimer = 0;
  }, 2600);
}

/* --------------------------------------------------------------------------
   Export helpers
   -------------------------------------------------------------------------- */

function defaultExportRatio() {
  const width = window.innerWidth || document.documentElement.clientWidth || 0;
  const touch = window.matchMedia(TOUCH_UI_QUERY).matches;
  return width <= 720 || (touch && width <= 900) ? '9:20' : '16:9';
}

function exportSize(ratio, quality) {
  const cfg = EXPORT_RATIOS[ratio] || EXPORT_RATIOS['9:20'];
  return (cfg.sizes[quality] || cfg.sizes.hd).slice();
}

function videoExportSize(ratio) {
  const cfg = EXPORT_RATIOS[ratio] || EXPORT_RATIOS['9:20'];
  return (cfg.video || cfg.sizes.hd).slice();
}

function safeFilePart(value) {
  return String(value || '')
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '') || 'gallery';
}

function loadExportBackground(path) {
  if (!path) return Promise.resolve(null);
  if (exportBackgroundCache.has(path)) return Promise.resolve(exportBackgroundCache.get(path));
  if (exportBackgroundPending.has(path)) return exportBackgroundPending.get(path);

  const task = (async () => {
    const bases = [SOURCE.pages, ...SOURCE.mirrors];
    for (const base of bases) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const response = await fetch(base + path, {
          signal: ctrl.signal,
          mode: 'cors',
          credentials: 'omit'
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        try {
          return await loadImageElement(url, null, 5000);
        } finally {
          URL.revokeObjectURL(url);
        }
      } catch (error) {
        // 尝试下一个镜像
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  })().then((img) => {
    exportBackgroundCache.set(path, img);
    exportBackgroundPending.delete(path);
    if (exportBackgroundCache.size > 4) {
      const oldest = exportBackgroundCache.keys().next().value;
      exportBackgroundCache.delete(oldest);
    }
    return img;
  }).catch(() => {
    exportBackgroundCache.set(path, null);
    exportBackgroundPending.delete(path);
    return null;
  });

  exportBackgroundPending.set(path, task);
  return task;
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('EXPORT_BLOB_FAILED'));
      }, 'image/png');
    } catch (error) {
      reject(error);
    }
  });
}

function drawExportBackdrop(ctx, width, height, bgImg, pan, zoom, cssW, cssH) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(
    width / 2, height * 0.32, 0,
    width / 2, height * 0.32, Math.max(width, height) * 0.75
  );
  glow.addColorStop(0, '#16233c');
  glow.addColorStop(0.62, '#0a1120');
  glow.addColorStop(1, '#060a14');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  if (!bgImg) return;
  const iw = bgImg.naturalWidth || bgImg.width || 0;
  const ih = bgImg.naturalHeight || bgImg.height || 0;
  if (!iw || !ih) return;

  // 与舞台上 <img> 的 object-fit: cover; object-position: 50% 100% 保持一致
  const cover = Math.max(width / iw, height / ih);
  const dw = iw * cover;
  const dh = ih * cover;
  const dx = (width - dw) / 2;
  const dy = height - dh;
  const panX = (pan?.x || 0) * (width / Math.max(1, cssW));
  const panY = (pan?.y || 0) * (height / Math.max(1, cssH));
  const z = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;

  ctx.save();
  ctx.translate(width / 2 + panX, height / 2 + panY);
  ctx.scale(z, z);
  ctx.translate(-width / 2, -height / 2);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bgImg, dx, dy, dw, dh);
  ctx.restore();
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
  const list = HEROES.filter((hero) => {
    if (filter.favoritesOnly && !favorites.has(hero.id)) return false;
    if (filter.unfavoritedOnly && favorites.has(hero.id)) return false;
    if (filter.element !== 'all' && hero.element !== filter.element) return false;
    if (filter.role !== 'all' && hero.role !== filter.role) return false;
    if (filter.stars !== 'all' && String(hero.stars) !== String(filter.stars)) return false;
    if (query) {
      const haystack = `${hero.name} ${hero.en} ${hero.id}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
  const sort = FILTER_SORTS.has(filter.sort) ? filter.sort : 'default';
  if (sort === 'default') return list;
  list.sort((a, b) => (sort === 'sets-desc' ? b.sets.length - a.sets.length : a.sets.length - b.sets.length));
  return list;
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
            <div class="mod-gallery-select">
              <span>职业</span>
              <span class="mod-gallery-select__wrap">
                <select id="mod-gallery-role" aria-label="职业">
                  <option value="all">全部职业</option>
                  ${ROLES.map((role) => `<option value="${escapeHTML(role)}"${filter.role === role ? ' selected' : ''}>${escapeHTML(role)}</option>`).join('')}
                </select>
              </span>
            </div>
            <div class="mod-gallery-select">
              <span>初始星级</span>
              <span class="mod-gallery-select__wrap">
                <select id="mod-gallery-stars" aria-label="初始星级">
                  <option value="all">全部星级</option>
                  ${STARS.map((star) => `<option value="${star}"${String(filter.stars) === String(star) ? ' selected' : ''}>${star} 星</option>`).join('')}
                </select>
              </span>
            </div>
          </div>

          <div class="mod-gallery-elements" role="group" aria-label="属性">
            ${elementButtons}
          </div>

          <div class="mod-gallery-select mod-gallery-select--sort">
            <span>排序</span>
            <span class="mod-gallery-select__wrap">
              <select id="mod-gallery-sort" aria-label="排序">
                <option value="default"${filter.sort === 'default' ? ' selected' : ''}>默认顺序</option>
                <option value="sets-desc"${filter.sort === 'sets-desc' ? ' selected' : ''}>立绘套数：多 → 少</option>
                <option value="sets-asc"${filter.sort === 'sets-asc' ? ' selected' : ''}>立绘套数：少 → 多</option>
              </select>
            </span>
          </div>

          <div class="mod-gallery-count-row">
            <span id="mod-gallery-count" role="status" aria-live="polite"></span>
            <div class="mod-gallery-count-actions">
              <button type="button" class="mod-gallery-reset" id="mod-gallery-filter-reset">重置</button>
            </div>
          </div>

          <div class="mod-gallery-fav-modes" role="group" aria-label="收藏筛选">
            <button type="button" class="mod-gallery-fav-filter" id="mod-gallery-fav-filter" aria-pressed="false">
              <span aria-hidden="true">♥</span>只看收藏<span class="mod-gallery-fav-filter__count">0</span>
            </button>
            <button type="button" class="mod-gallery-fav-filter mod-gallery-fav-filter--unfav" id="mod-gallery-unfav-filter" aria-pressed="false">
              <span aria-hidden="true">♡</span>只看未收藏
            </button>
          </div>

          <div class="mod-gallery-fav-tools" role="group" aria-label="收藏备份">
            <button type="button" class="mod-gallery-fav-tool" data-fav-export disabled title="把当前收藏导出为 JSON 备份">
              <span aria-hidden="true">⇩</span>导出收藏
            </button>
            <button type="button" class="mod-gallery-fav-tool" data-fav-import title="从 JSON 备份合并收藏">
              <span aria-hidden="true">⇧</span>导入收藏
            </button>
            <input type="file" class="mod-gallery-fav-file" data-fav-file accept="application/json,.json" hidden>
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
function bindFilterPanel(panel, onChange, { onFavoritesChanged } = {}) {
  if (!panel) return () => {};
  const searchInput = panel.querySelector('#mod-gallery-search');
  const roleSelect = panel.querySelector('#mod-gallery-role');
  const starsSelect = panel.querySelector('#mod-gallery-stars');
  const sortSelect = panel.querySelector('#mod-gallery-sort');
  const roleControl = enhanceSelect(roleSelect, { eyebrow: 'FILTER' });
  const starsControl = enhanceSelect(starsSelect, { eyebrow: 'FILTER' });
  const sortControl = sortSelect ? enhanceSelect(sortSelect, { eyebrow: 'FILTER' }) : null;
  const resetButton = panel.querySelector('#mod-gallery-filter-reset');
  const favFilterButton = panel.querySelector('#mod-gallery-fav-filter');
  const unfavFilterButton = panel.querySelector('#mod-gallery-unfav-filter');
  const favCountEl = panel.querySelector('.mod-gallery-fav-filter__count');
  const exportButton = panel.querySelector('[data-fav-export]');
  const importButton = panel.querySelector('[data-fav-import]');
  const fileInput = panel.querySelector('[data-fav-file]');
  const elementBox = panel.querySelector('.mod-gallery-elements');
  const countEl = panel.querySelector('#mod-gallery-count');

  bindFilterAccordion(panel);

  function syncUI() {
    if (document.activeElement !== searchInput) searchInput.value = filter.query;
    roleSelect.value = filter.role;
    roleControl?.refresh();
    starsSelect.value = String(filter.stars);
    starsControl?.refresh();
    if (sortSelect) sortSelect.value = FILTER_SORTS.has(filter.sort) ? filter.sort : 'default';
    sortControl?.refresh();
    elementBox.querySelectorAll('.mod-gallery-el-btn').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.element === filter.element));
    });
    if (favFilterButton) favFilterButton.setAttribute('aria-pressed', String(filter.favoritesOnly));
    if (unfavFilterButton) unfavFilterButton.setAttribute('aria-pressed', String(filter.unfavoritedOnly));
    if (favCountEl) favCountEl.textContent = String(favorites.size);
    if (exportButton) {
      exportButton.disabled = favorites.size === 0;
      exportButton.title = favorites.size === 0 ? '还没有收藏角色可导出' : '把当前收藏导出为 JSON 备份';
    }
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
  sortSelect?.addEventListener('change', () => {
    cancelSearchTimer();
    filter.sort = FILTER_SORTS.has(sortSelect.value) ? sortSelect.value : 'default';
    emit();
  });
  elementBox.addEventListener('click', (event) => {
    const button = event.target.closest('.mod-gallery-el-btn');
    if (!button) return;
    cancelSearchTimer();
    filter.element = button.dataset.element;
    emit();
  });
  favFilterButton?.addEventListener('click', () => {
    cancelSearchTimer();
    filter.favoritesOnly = !filter.favoritesOnly;
    if (filter.favoritesOnly) filter.unfavoritedOnly = false;
    emit();
  });
  unfavFilterButton?.addEventListener('click', () => {
    cancelSearchTimer();
    filter.unfavoritedOnly = !filter.unfavoritedOnly;
    if (filter.unfavoritedOnly) filter.favoritesOnly = false;
    emit();
  });
  exportButton?.addEventListener('click', () => {
    exportFavorites();
  });
  importButton?.addEventListener('click', () => {
    fileInput?.click();
  });
  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0] || null;
    fileInput.value = '';
    if (!file) return;
    const result = await importFavoritesFile(file);
    if (!panel.isConnected) return;
    if (!result.ok) {
      showGalleryToast(result.message);
      return;
    }
    syncUI();
    if (typeof onFavoritesChanged === 'function') onFavoritesChanged();
    else onChange();
    const parts = [`导入完成：新增 ${result.added} 位`];
    if (result.existing) parts.push(`已有 ${result.existing} 位`);
    if (result.ignored) parts.push(`忽略 ${result.ignored} 个无效或重复项`);
    showGalleryToast(parts.join('，'));
  });
  resetButton.addEventListener('click', () => {
    cancelSearchTimer();
    filter.query = '';
    filter.element = 'all';
    filter.role = 'all';
    filter.stars = 'all';
    filter.favoritesOnly = false;
    filter.unfavoritedOnly = false;
    filter.sort = 'default';
    searchInput.value = '';
    emit();
  });

  syncUI.destroy = () => {
    roleControl?.destroy();
    starsControl?.destroy();
    sortControl?.destroy();
  };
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
  const active = isFavorite(hero.id);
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
      <button type="button" class="mod-gallery-fav" data-favorite-id="${escapeHTML(hero.id)}"
              aria-pressed="${active}" aria-label="${active ? '取消收藏' : '收藏'}${escapeHTML(hero.name)}" title="${active ? '取消收藏' : '收藏'}">
        <span data-favorite-icon aria-hidden="true">${active ? '♥' : '♡'}</span>
      </button>
    </li>
  `;
}

function pagerPageItems(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const items = [];
  const push = (page) => {
    if (page >= 1 && page <= total && items[items.length - 1] !== page) items.push(page);
  };

  if (current <= 4) {
    [1, 2, 3, 4, 5].forEach(push);
    items.push('gap');
    push(total);
  } else if (current >= total - 3) {
    push(1);
    items.push('gap');
    [total - 4, total - 3, total - 2, total - 1, total].forEach(push);
  } else {
    push(1);
    items.push('gap');
    [current - 1, current, current + 1].forEach(push);
    items.push('gap');
    push(total);
  }
  return items;
}

function pagerMarkup(current, totalPages, total) {
  const pageButtons = pagerPageItems(current, totalPages)
    .map((item) => {
      if (item === 'gap') {
        return '<span class="mod-gallery-pagebar__gap" aria-hidden="true">…</span>';
      }
      const isCurrent = item === current;
      return `<button type="button" class="mod-gallery-pagebar__num${isCurrent ? ' is-current' : ''}" data-page-action="page" data-page="${item}" aria-label="第 ${item} 页"${isCurrent ? ' aria-current="page"' : ''}>${item}</button>`;
    })
    .join('');

  return `
    <button type="button" class="mod-gallery-pagebar__btn" data-page-action="prev" aria-label="上一页"${current <= 1 ? ' disabled' : ''}>上一页</button>
    <div class="mod-gallery-pagebar__pages" role="group" aria-label="页码">${pageButtons}</div>
    <span class="mod-gallery-pagebar__status">第 ${current} / ${totalPages} 页 · 共 ${total} 位</span>
    <button type="button" class="mod-gallery-pagebar__btn" data-page-action="next" aria-label="下一页"${current >= totalPages ? ' disabled' : ''}>下一页</button>
  `;
}

function mountList(root, { restoreListScroll = false } = {}) {
  clearRandomWallpaperTicket();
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
          <div class="mod-gallery-results-bar">
            <p class="mod-gallery-results-label" id="mod-gallery-results-label" tabindex="-1">RESULT // 角色列表</p>
            <div class="mod-gallery-results-actions">
              <button type="button" class="mod-gallery-random-btn" id="mod-gallery-random">
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" stroke-width="1.6"/>
                  <circle cx="9" cy="9" r="1.2" fill="currentColor"/>
                  <circle cx="15" cy="15" r="1.2" fill="currentColor"/>
                  <circle cx="15" cy="9" r="1.2" fill="currentColor"/>
                  <circle cx="9" cy="15" r="1.2" fill="currentColor"/>
                </svg>
                <span>随机逛一位</span>
              </button>
              <button type="button" class="mod-gallery-random-btn mod-gallery-random-btn--wallpaper" id="mod-gallery-random-wallpaper" title="随机抽一位角色并打开壁纸导出面板">
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="3.5" y="4.5" width="17" height="15" rx="3" stroke="currentColor" stroke-width="1.6"/>
                  <circle cx="9" cy="9.5" r="1.4" fill="currentColor"/>
                  <path d="m5.5 17 4.3-4.2 3 2.7 2.2-2.1 3.5 3.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <span>随机壁纸</span>
              </button>
            </div>
          </div>
          <ul class="mod-gallery-grid" id="mod-gallery-grid" aria-label="角色立绘列表"></ul>
          <p class="mod-gallery-empty" id="mod-gallery-empty" hidden></p>
          <nav class="mod-gallery-pagebar" id="mod-gallery-pager" aria-label="角色列表分页" hidden></nav>
        </div>
      </div>

      ${creditMarkup()}
    </div>
  `;

  const grid = root.querySelector('#mod-gallery-grid');
  const emptyEl = root.querySelector('#mod-gallery-empty');
  const filterPanel = root.querySelector('.mod-gallery-filters');
  const resultsEl = root.querySelector('.mod-gallery-results');
  const resultsLabel = root.querySelector('#mod-gallery-results-label');
  const pagerEl = root.querySelector('#mod-gallery-pager');
  const countEl = filterPanel?.querySelector('#mod-gallery-count');
  const randomBtn = root.querySelector('#mod-gallery-random');
  const randomWallpaperBtn = root.querySelector('#mod-gallery-random-wallpaper');
  let randomTimer = 0;
  let randomWallpaperTimer = 0;
  let pagingTimer = 0;
  let resizeFrame = 0;
  let pageSize = COMPACT_PAGE_SIZE;
  let pageAnchorId = null;

  function measurePageSize() {
    if (!grid || !resultsEl) return COMPACT_PAGE_SIZE;
    const style = window.getComputedStyle(grid);
    const minCol = parseFloat(style.getPropertyValue('--mod-gallery-card-min')) || 152;
    const gap = parseFloat(style.columnGap) || 12;
    const width = grid.clientWidth || resultsEl.clientWidth;
    if (!width) return COMPACT_PAGE_SIZE;
    const columns = Math.max(1, Math.floor((width + gap) / (minCol + gap)));
    return pageSizeForColumns(columns);
  }

  function renderEmpty() {
    if (filter.favoritesOnly && favorites.size === 0) {
      emptyEl.innerHTML = '还没有收藏角色。<br>点卡片右下角的心形按钮，把喜欢的角色收进来。';
    } else if (filter.favoritesOnly) {
      emptyEl.innerHTML = '收藏里没有符合当前筛选的角色。<br>调整筛选条件，或关闭「只看收藏」。';
    } else if (filter.unfavoritedOnly && favorites.size >= HEROES.length) {
      emptyEl.innerHTML = '所有角色都已收藏，没有未收藏角色。<br>关闭「只看未收藏」可以继续查看全部角色。';
    } else if (filter.unfavoritedOnly) {
      emptyEl.innerHTML = '没有符合当前筛选的未收藏角色。<br>调整筛选条件，或关闭「只看未收藏」。';
    } else {
      emptyEl.innerHTML = '没有符合条件的角色。<br>调整筛选条件，或点「重置」回到全部 173 位。';
    }
  }

  function cancelPageTransition() {
    if (pagingTimer) {
      window.clearTimeout(pagingTimer);
      pagingTimer = 0;
    }
    grid.classList.remove('is-page-leaving');
    pagerEl.classList.remove('is-transitioning');
    pagerEl.removeAttribute('aria-busy');
  }

  function updateResultSummary(total = filteredHeroes().length) {
    if (!countEl) return;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const pageText = totalPages > 1
      ? ` · 第 ${Math.min(currentPage, totalPages)}/${totalPages} 页`
      : '';
    countEl.textContent = `${total} / ${HEROES.length} 位角色${pageText}`;
  }

  function renderResults({ animate = true, resetToFirst = false, preserveAnchor = false } = {}) {
    cancelPageTransition();
    if (resetToFirst) currentPage = 1;
    const list = filteredHeroes();
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    currentPage = Math.max(1, Math.min(currentPage, totalPages));
    const pageStart = (currentPage - 1) * pageSize;
    const pageList = list.slice(pageStart, pageStart + pageSize);
    if (!preserveAnchor) pageAnchorId = pageList[0]?.id || null;

    grid.innerHTML = pageList.map(renderHeroCard).join('');
    grid.hidden = total === 0;
    emptyEl.hidden = total > 0;
    if (total === 0) renderEmpty();
    pagerEl.hidden = totalPages <= 1;
    pagerEl.innerHTML = totalPages > 1 ? pagerMarkup(currentPage, totalPages, total) : '';
    updateResultSummary(total);
    grid.querySelectorAll('.mod-gallery-card__cover').forEach(markCoverLoaded);
    if (animate) animateResultItems(grid, '.mod-gallery-card');
  }

  function goToResultsTop() {
    const rootEl = document.documentElement;
    const previousBehavior = rootEl.style.scrollBehavior;
    rootEl.style.scrollBehavior = 'auto';
    resultsEl?.scrollIntoView({ block: 'start', behavior: 'auto' });
    rootEl.style.scrollBehavior = previousBehavior;
    resultsLabel?.focus({ preventScroll: true });
  }

  function goToPage(nextPage) {
    if (pagingTimer) return;
    const totalPages = Math.max(1, Math.ceil(filteredHeroes().length / pageSize));
    const target = Math.max(1, Math.min(Math.floor(nextPage), totalPages));
    if (!Number.isFinite(target) || target === currentPage) return;

    const commit = () => {
      currentPage = target;
      renderResults({ animate: true });
      goToResultsTop();
    };

    if (prefersReducedMotion() || grid.hidden || !grid.childElementCount) {
      commit();
      return;
    }

    grid.classList.add('is-page-leaving');
    pagerEl.classList.add('is-transitioning');
    pagerEl.setAttribute('aria-busy', 'true');
    pagingTimer = window.setTimeout(() => {
      pagingTimer = 0;
      grid.classList.remove('is-page-leaving');
      pagerEl.classList.remove('is-transitioning');
      pagerEl.removeAttribute('aria-busy');
      commit();
    }, PAGE_EXIT_MS);
  }

  function handleFilterChange() {
    renderResults({ animate: true, resetToFirst: true });
  }

  // 从详情返回时恢复离开的锚点角色；视口变化导致每页条数改变时仍能落到同一张卡片所在页
  pageSize = measurePageSize();
  let restoredAnchor = false;
  if (restoreListScroll && savedListPosition) {
    const initialList = filteredHeroes();
    const anchorIndex = savedListPosition.heroId
      ? initialList.findIndex((hero) => hero.id === savedListPosition.heroId)
      : -1;
    restoredAnchor = anchorIndex >= 0;
    currentPage = restoredAnchor
      ? Math.floor(anchorIndex / pageSize) + 1
      : Math.max(1, Math.floor(savedListPosition.page || 1));
    if (restoredAnchor) pageAnchorId = savedListPosition.heroId;
  } else {
    currentPage = 1;
  }

  function syncCardFavoriteButtons() {
    grid.querySelectorAll('.mod-gallery-fav').forEach((button) => {
      const hero = HEROES.find((item) => item.id === button.dataset.favoriteId);
      if (hero) syncFavoriteButton(button, hero.name, isFavorite(hero.id));
    });
  }

  function handleFavoritesChanged() {
    syncCardFavoriteButtons();
    if (filter.favoritesOnly || filter.unfavoritedOnly) renderResults({ animate: false });
    else updateResultSummary();
  }

  const syncFilterUI = bindFilterPanel(filterPanel, handleFilterChange, {
    onFavoritesChanged: handleFavoritesChanged
  });
  renderResults({ animate: !restoreListScroll, preserveAnchor: restoredAnchor });
  wireCoverFallback(grid);

  // 跟随实际列数改变每页条数：5 列 20 条 / 4 列 16 条 / 3 列 12 条，≤2 列保持 18 条。
  const resultsObserver = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => {
        if (resizeFrame) return;
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0;
          if (!root.isConnected || !grid.isConnected) return;
          const nextSize = measurePageSize();
          if (nextSize === pageSize) return;
          const oldSize = pageSize;
          const list = filteredHeroes();
          if (list.length && currentPage > 1) {
            const anchorIndex = pageAnchorId
              ? list.findIndex((hero) => hero.id === pageAnchorId)
              : -1;
            const fallbackIndex = Math.min((currentPage - 1) * oldSize, list.length - 1);
            const index = anchorIndex >= 0 ? anchorIndex : fallbackIndex;
            pageSize = nextSize;
            currentPage = Math.floor(index / nextSize) + 1;
            renderResults({ animate: false, preserveAnchor: anchorIndex >= 0 });
            return;
          }
          pageSize = nextSize;
          renderResults({ animate: false });
        });
      })
    : null;
  resultsObserver?.observe(resultsEl);

  pagerEl.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-page-action]');
    if (!button || button.disabled) return;
    const action = button.dataset.pageAction;
    if (action === 'prev') goToPage(currentPage - 1);
    else if (action === 'next') goToPage(currentPage + 1);
    else if (action === 'page') goToPage(Number(button.dataset.page) || 1);
  });

  grid.addEventListener('click', (event) => {
    const favoriteButton = event.target.closest('.mod-gallery-fav');
    if (favoriteButton) {
      event.preventDefault();
      const heroId = favoriteButton.dataset.favoriteId;
      const hero = HEROES.find((item) => item.id === heroId);
      if (!hero) return;
      const active = toggleFavorite(heroId);
      syncFavoriteButton(favoriteButton, hero.name, active);
      popFavoriteButton(favoriteButton);
      if (active && event.isTrusted) sparkBurst(favoriteButton, { count: 6, rgb: '255, 124, 168' });
      syncFilterUI();
      if ((filter.favoritesOnly && !active) || (filter.unfavoritedOnly && active)) renderResults();
      else updateResultSummary();
      return;
    }
    const cardLink = event.target.closest('.mod-gallery-card__link');
    if (cardLink) {
      const card = cardLink.closest('.mod-gallery-card');
      saveListPosition(card?.dataset.hero || null, card);
    }
  });

  randomBtn.addEventListener('click', (event) => {
    if (randomTimer || randomWallpaperTimer) return;
    const pick = pickRandomHero(filteredHeroes());
    if (!pick) {
      showGalleryToast('当前筛选下没有可随机的角色');
      return;
    }
    saveListPosition();
    if (event.isTrusted) sparkBurst(randomBtn, { count: 5 });
    const go = () => {
      window.location.hash = `#gallery/${encodeURIComponent(pick.id)}`;
    };
    if (prefersReducedMotion()) {
      go();
      return;
    }
    randomBtn.disabled = true;
    randomBtn.classList.add('is-spinning');
    clearTimeout(randomTimer);
    randomTimer = window.setTimeout(go, 140);
  });

  randomWallpaperBtn?.addEventListener('click', (event) => {
    if (randomTimer || randomWallpaperTimer) return;
    const pick = pickRandomHero(filteredHeroes());
    if (!pick) {
      showGalleryToast('当前筛选下没有可随机壁纸的角色');
      return;
    }
    queueRandomWallpaper(pick.id);
    saveListPosition();
    if (event.isTrusted) sparkBurst(randomWallpaperBtn, { count: 5 });
    const go = () => {
      window.location.hash = `#gallery/${encodeURIComponent(pick.id)}`;
    };
    if (prefersReducedMotion()) {
      go();
      return;
    }
    randomWallpaperBtn.disabled = true;
    randomWallpaperBtn.classList.add('is-spinning');
    clearTimeout(randomWallpaperTimer);
    randomWallpaperTimer = window.setTimeout(go, 140);
  });

  // 从详情返回时恢复列表滚动位置（等待新列表完成布局）
  if (restoreListScroll) {
    restoreListScrollAfterRender(root, grid);
  }

  const onStorage = (event) => {
    if (event.key !== FAVORITES_KEY && event.key !== null) return;
    favorites = loadFavorites();
    syncFilterUI();
    syncCardFavoriteButtons();
    if (filter.favoritesOnly || filter.unfavoritedOnly) renderResults({ animate: false });
    else updateResultSummary();
  };
  window.addEventListener('storage', onStorage);

  const heading = root.querySelector('#gallery-title');
  if (heading && (document.activeElement === document.body || !root.contains(document.activeElement))) {
    heading.focus({ preventScroll: true });
  }

  return () => {
    clearTimeout(randomTimer);
    randomTimer = 0;
    clearTimeout(randomWallpaperTimer);
    randomWallpaperTimer = 0;
    cancelPageTransition();
    if (resizeFrame) {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = 0;
    }
    resultsObserver?.disconnect();
    syncFilterUI.destroy?.();
    window.removeEventListener('storage', onStorage);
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
    this.currentSet = null;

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
    this.captureLock = false;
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

  animateViewTo(zoom, pan = null, duration = MOTION.standard) {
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
    this.animateViewTo(1, { x: 0, y: 0 }, MOTION.standard);
  }

  setPaused(value) {
    this.paused = Boolean(value);
  }

  resize() {
    if (this.destroyed || this.captureLock) return;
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
    this.currentSet = null;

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
    this.currentSet = set;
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
    if (document.hidden || this.captureLock) return;
    if (this.viewTween) this._stepViewTween(now);
    if (!this.skeleton) return;
    const dt = this.last ? Math.min((now - this.last) / 1000, 1 / 30) : 0;
    this.last = now;
    this.draw(dt);
  }

  /**
   * 把当前形态、当前动画姿态、当前缩放平移与背景合成为一张目标尺寸的壁纸。
   * 不是把屏幕画布截图放大：会按目标分辨率重新渲染 WebGL，再与背景图合成。
   */
  renderComposite(targetCanvas, width, height, bgImg = null) {
    if (!this.gl) throw new Error('当前浏览器无法使用 WebGL');
    if (!this.skeleton || !this.state || !this.currentSet) throw new Error('立绘尚未加载完成');
    const maxDims = this.gl.getParameter(this.gl.MAX_VIEWPORT_DIMS);
    const maxW = Math.max(2048, (maxDims && maxDims[0]) || 4096);
    const maxH = Math.max(2048, (maxDims && maxDims[1]) || 4096);
    if (width > maxW || height > maxH) {
      const error = new Error('EXPORT_TOO_LARGE');
      error.name = 'EXPORT_TOO_LARGE';
      throw error;
    }

    targetCanvas.width = width;
    targetCanvas.height = height;
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) throw new Error('EXPORT_CONTEXT_FAILED');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    drawExportBackdrop(ctx, width, height, bgImg, this.pan, this.zoom, this.cssW, this.cssH);
    this._drawSpineForExport(ctx, width, height);
  }

  getVideoPlan() {
    const animName = this.animName
      || (this.data?.animations || []).find((item) => /idle/i.test(item.name))?.name
      || (this.data?.animations || [])[0]?.name
      || 'idle';
    const entry = (this.data?.animations || []).find((item) => item.name === animName);
    const rawDuration = Number(entry?.duration) || 0;
    const loop = animName !== 'entrance';
    let duration = VIDEO_TARGET_SECONDS;
    let cycles = 1;
    let loopAligned = false;

    if (loop && rawDuration > 0.2) {
      cycles = Math.max(1, Math.round(VIDEO_TARGET_SECONDS / rawDuration));
      duration = cycles * rawDuration;
      loopAligned = true;
      // Keep phone encodes light: favour an exact cycle inside ~3–5.5s.
      if (duration > 6.2) {
        if (rawDuration <= 5.6) {
          cycles = Math.max(1, Math.floor(5.6 / rawDuration));
          duration = cycles * rawDuration;
        } else {
          duration = Math.min(rawDuration, 5);
          cycles = 1;
          loopAligned = false;
        }
      }
    }

    duration = Math.max(1.5, Math.min(6.5, duration));
    const frames = Math.max(1, Math.round(duration * VIDEO_FPS));
    return {
      animName,
      loop,
      cycles,
      cycleDuration: loopAligned ? rawDuration : 0,
      loopAligned,
      fps: VIDEO_FPS,
      frames,
      duration: frames / VIDEO_FPS
    };
  }

  _renderSpineExportFrame(width, height, panX, panY, unit) {
    const { gl, shader, batcher, renderer, mvp, skeleton } = this;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const viewW = width / unit;
    const viewH = height / unit;
    const vcx = this.cx - panX / unit;
    const vcy = this.cy + panY / unit;
    mvp.ortho2d(vcx - viewW / 2, vcy - viewH / 2, viewW, viewH);

    shader.bind();
    shader.setUniformi(spine.webgl.Shader.SAMPLER, 0);
    shader.setUniform4x4f(spine.webgl.Shader.MVP_MATRIX, mvp.values);
    batcher.begin(shader);
    renderer.draw(batcher, skeleton);
    batcher.end();
    gl.finish();
  }

  _drawSpineForExport(targetCtx, width, height) {
    const { gl, skeleton, state } = this;
    if (!gl || !skeleton || !state) throw new Error('EXPORT_NOT_READY');
    const oldW = this.canvas.width;
    const oldH = this.canvas.height;
    try {
      this.canvas.width = width;
      this.canvas.height = height;
      if (this.canvas.width !== width || this.canvas.height !== height) {
        const error = new Error('EXPORT_TOO_LARGE');
        error.name = 'EXPORT_TOO_LARGE';
        throw error;
      }

      const panX = this.pan.x * (width / this.cssW);
      const panY = this.pan.y * (height / this.cssH);
      const unit = Math.min((width * 0.92) / this.boxW, (height * 0.9) / this.boxH) * this.zoom;
      if (!isFinite(unit) || unit <= 0) throw new Error('EXPORT_RENDER_FAILED');

      state.apply(skeleton);
      skeleton.updateWorldTransform();
      this._renderSpineExportFrame(width, height, panX, panY, unit);
      targetCtx.drawImage(this.canvas, 0, 0, width, height);
    } finally {
      this.canvas.width = oldW;
      this.canvas.height = oldH;
      if (this.gl) {
        this.gl.viewport(0, 0, oldW, oldH);
      }
      this.pxPerCss = oldW / Math.max(1, this.cssW);
      if (this.skeleton && !this.destroyed) this.draw(0);
    }
  }

  /**
   * 按固定 30fps 时间线离屏渲染当前动画（待机自动对齐完整循环），
   * 每帧交给 onFrame 编码；渲染期间暂停舞台实时循环与缩放重排，
   * 结束后恢复原来的画布、动画与缩放状态。
   */
  async renderVideoFrames({ canvas, width, height, bgImg = null, plan = this.getVideoPlan(), onFrame = async () => {}, signal = null }) {
    if (this.captureLock) throw new Error('EXPORT_BUSY');
    if (!this.gl || !this.skeleton || !this.state || !this.currentSet) throw new Error('EXPORT_NOT_READY');
    if (!canvas) throw new Error('EXPORT_CONTEXT_FAILED');
    const maxDims = this.gl.getParameter(this.gl.MAX_VIEWPORT_DIMS);
    const maxW = Math.max(2048, (maxDims && maxDims[0]) || 4096);
    const maxH = Math.max(2048, (maxDims && maxDims[1]) || 4096);
    if (width > maxW || height > maxH) {
      const error = new Error('EXPORT_TOO_LARGE');
      error.name = 'EXPORT_TOO_LARGE';
      throw error;
    }

    canvas.width = width;
    canvas.height = height;
    const targetCtx = canvas.getContext('2d');
    if (!targetCtx) throw new Error('EXPORT_CONTEXT_FAILED');
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';

    const backdrop = document.createElement('canvas');
    backdrop.width = width;
    backdrop.height = height;
    const bctx = backdrop.getContext('2d');
    if (!bctx) throw new Error('EXPORT_CONTEXT_FAILED');
    drawExportBackdrop(bctx, width, height, bgImg, this.pan, this.zoom, this.cssW, this.cssH);

    const panX = this.pan.x * (width / this.cssW);
    const panY = this.pan.y * (height / this.cssH);
    const unit = Math.min((width * 0.92) / this.boxW, (height * 0.9) / this.boxH) * this.zoom;
    if (!isFinite(unit) || unit <= 0) throw new Error('EXPORT_RENDER_FAILED');

    const oldAnimName = this.animName;
    const { skeleton, state } = this;
    this.captureLock = true;
    try {
      this.canvas.width = width;
      this.canvas.height = height;
      if (this.canvas.width !== width || this.canvas.height !== height) {
        const error = new Error('EXPORT_TOO_LARGE');
        error.name = 'EXPORT_TOO_LARGE';
        throw error;
      }

      state.setAnimation(0, plan.animName, plan.loop);
      state.update(0);

      for (let index = 0; index < plan.frames; index++) {
        if (this.destroyed || signal?.aborted) {
          const error = new Error('EXPORT_ABORTED');
          error.name = 'AbortError';
          throw error;
        }
        state.apply(skeleton);
        skeleton.updateWorldTransform();
        this._renderSpineExportFrame(width, height, panX, panY, unit);

        targetCtx.setTransform(1, 0, 0, 1, 0, 0);
        targetCtx.drawImage(backdrop, 0, 0, width, height);
        targetCtx.drawImage(this.canvas, 0, 0, width, height);

        await onFrame({ canvas, index, total: plan.frames, time: index / plan.fps });
        if (index + 1 < plan.frames) state.update(1 / plan.fps);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      this.captureLock = false;
      if (!this.destroyed) {
        const restoreName = oldAnimName || plan.animName;
        const exists = (this.data?.animations || []).some((item) => item.name === restoreName);
        this.animName = exists ? restoreName : plan.animName;
        if (this.state && this.data) {
          this.state.setAnimation(0, this.animName, this.animName !== 'entrance');
        }
        this.resize();
        if (this.skeleton) this.draw(0);
      }
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cancelViewTween();
    clearTimeout(this.statusTimer);
    cancelAnimationFrame(this.raf);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    this.abort.abort();
    this.currentSet = null;

    const release = () => {
      this._disposeSkeleton();
      try {
        this.renderer?.dispose?.();
        this.batcher?.dispose?.();
        this.shader?.dispose?.();
      } catch (error) { /* ignore */ }
      const lose = this.gl?.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      this.gl = null;
    };

    // The router keeps a leaving view's DOM alive for its 240ms fade. Losing
    // the WebGL context synchronously clears the canvas into a bright blank
    // rectangle, so freeze the last frame now and release the GPU context
    // shortly after the leave transition has removed the canvas.
    this.releaseTimer = window.setTimeout(release, 360);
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
    <h2 class="view-title detail-title" id="gallery-detail-title" data-element="${escapeHTML(hero.element)}" data-title-tone="element" tabindex="-1">${escapeHTML(hero.name)}</h2>
    ${hero.en ? `<p class="mod-gallery-head-en">${escapeHTML(hero.en)}</p>` : ''}
    <div class="detail-meta">
      <span class="detail-status detail-status--ready">可交互</span>
      <ul class="detail-tags" aria-label="技术标签">
        <li class="detail-tag">Spine 3.8</li>
        <li class="detail-tag">WebGL</li>
        <li class="detail-tag">CDN STREAM</li>
        <li class="detail-tag">3:4 STAGE</li>
      </ul>
      <div class="mod-gallery-head-actions">
        <button type="button" class="mod-gallery-head-btn mod-gallery-head-btn--random" id="mod-gallery-random-detail-mobile" data-gallery-random aria-label="随机切换一位角色" title="从当前筛选结果中随机一位">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" stroke-width="1.6"/>
            <circle cx="9" cy="9" r="1.2" fill="currentColor"/>
            <circle cx="15" cy="15" r="1.2" fill="currentColor"/>
            <circle cx="15" cy="9" r="1.2" fill="currentColor"/>
            <circle cx="9" cy="15" r="1.2" fill="currentColor"/>
          </svg>
          <span class="mod-gallery-head-btn__label">随机</span>
        </button>
        <button type="button" class="mod-gallery-head-btn mod-gallery-head-btn--fav" data-detail-favorite="${escapeHTML(hero.id)}"
                aria-pressed="${isFavorite(hero.id)}" aria-label="${isFavorite(hero.id) ? '取消收藏' : '收藏'}${escapeHTML(hero.name)}" title="${isFavorite(hero.id) ? '取消收藏' : '收藏'}">
          <span data-favorite-icon aria-hidden="true">${isFavorite(hero.id) ? '♥' : '♡'}</span><span data-favorite-text>${isFavorite(hero.id) ? '已收藏' : '收藏'}</span>
        </button>
        <button type="button" class="mod-gallery-head-btn mod-gallery-head-btn--export" data-export-open>
          <span aria-hidden="true">⤓</span><span>导出壁纸</span>
        </button>
      </div>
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
    ? `<div class="mod-gallery-form-picker">
         <span class="mod-gallery-form-picker__tag" aria-hidden="true">形态</span>
         <select class="mod-gallery-form-select" id="mod-gallery-form-select" aria-label="切换立绘形态">${formOptionsMarkup}</select>
       </div>`
    : `<span class="mod-gallery-form-picker mod-gallery-form-picker--static"><span class="mod-gallery-form-picker__tag" aria-hidden="true">形态</span><span class="mod-gallery-form-picker__value">${escapeHTML(hero.sets[0].label)}</span></span>`;

  const prevMarkup = prevHero
    ? `<a class="btn btn--ghost btn--compact" href="#gallery/${encodeURIComponent(prevHero.id)}" rel="prev" data-hero-link data-hero-id="${escapeHTML(prevHero.id)}" title="上一位：${escapeHTML(prevHero.name)}"><span class="mod-gallery-pager__arrow" aria-hidden="true">←</span><span class="mod-gallery-pager__name">${escapeHTML(prevHero.name)}</span></a>`
    : '<span class="btn btn--ghost btn--compact is-disabled" aria-disabled="true"><span class="mod-gallery-pager__arrow" aria-hidden="true">←</span><span class="mod-gallery-pager__name">已是首位</span></span>';
  const nextMarkup = nextHero
    ? `<a class="btn btn--ghost btn--compact" href="#gallery/${encodeURIComponent(nextHero.id)}" rel="next" data-hero-link data-hero-id="${escapeHTML(nextHero.id)}" title="下一位：${escapeHTML(nextHero.name)}"><span class="mod-gallery-pager__name">${escapeHTML(nextHero.name)}</span><span class="mod-gallery-pager__arrow" aria-hidden="true">→</span></a>`
    : '<span class="btn btn--ghost btn--compact is-disabled" aria-disabled="true"><span class="mod-gallery-pager__name">已是末位</span><span class="mod-gallery-pager__arrow" aria-hidden="true">→</span></span>';
  const chevronPrev = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><polyline points="13.5,2.5 5.5,12 13.5,21.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const chevronNext = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><polyline points="10.5,2.5 18.5,12 10.5,21.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const stagePrevMarkup = prevHero
    ? `<a class="mod-gallery-stage-nav mod-gallery-stage-nav--prev" href="#gallery/${encodeURIComponent(prevHero.id)}" rel="prev" data-hero-link data-hero-id="${escapeHTML(prevHero.id)}" aria-label="上一位：${escapeHTML(prevHero.name)}" title="上一位：${escapeHTML(prevHero.name)}">${chevronPrev}</a>`
    : `<span class="mod-gallery-stage-nav mod-gallery-stage-nav--prev is-disabled" aria-hidden="true">${chevronPrev}</span>`;
  const stageNextMarkup = nextHero
    ? `<a class="mod-gallery-stage-nav mod-gallery-stage-nav--next" href="#gallery/${encodeURIComponent(nextHero.id)}" rel="next" data-hero-link data-hero-id="${escapeHTML(nextHero.id)}" aria-label="下一位：${escapeHTML(nextHero.name)}" title="下一位：${escapeHTML(nextHero.name)}">${chevronNext}</a>`
    : `<span class="mod-gallery-stage-nav mod-gallery-stage-nav--next is-disabled" aria-hidden="true">${chevronNext}</span>`;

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
          ${stagePrevMarkup}
          ${stageNextMarkup}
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
          <button type="button" class="btn btn--ghost btn--compact mod-gallery-random-detail" id="mod-gallery-random-detail" data-gallery-random aria-label="随机切换一位角色" title="从当前筛选结果中随机一位">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" stroke-width="1.6"/>
              <circle cx="9" cy="9" r="1.2" fill="currentColor"/>
              <circle cx="15" cy="15" r="1.2" fill="currentColor"/>
              <circle cx="15" cy="9" r="1.2" fill="currentColor"/>
              <circle cx="9" cy="15" r="1.2" fill="currentColor"/>
            </svg>
            <span>随机</span>
          </button>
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

function setupDetailViewer(container, hero, options = {}) {
  const stageEl = container.querySelector('#mod-gallery-stage');
  const bgEl = container.querySelector('.mod-gallery-bg');
  const canvasEl = container.querySelector('.mod-gallery-canvas');
  const statusEl = container.querySelector('.mod-gallery-status');
  const formsBox = container.querySelector('.mod-gallery-forms');
  const formSelect = container.querySelector('#mod-gallery-form-select');
  const formControl = formSelect
    ? enhanceSelect(formSelect, { eyebrow: 'FORM', sheetTitle: '选择立绘形态' })
    : null;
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
    formControl?.refresh();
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

    viewer.loadSet(set, signal).then(() => {
      if (signal.aborted || destroyed) return;
      options.onReady?.();
    }).catch((error) => {
      if (signal.aborted || error?.name === 'AbortError' || destroyed) return;
      console.warn('[立绘馆] 立绘加载失败：', set.illust, error);
      viewer.setStatus('error', `资源节点不可达：${set.illust}（已尝试全部 CDN 镜像）`);
      options.onError?.(error);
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

  const navPointerAbort = new AbortController();
  const navPointers = new Map();
  stageEl.addEventListener('pointerdown', (event) => {
    const nav = event.target.closest?.('a.mod-gallery-stage-nav');
    if (nav) {
      event.stopPropagation();
      const rec = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        at: performance.now(),
        cancelled: false,
        multi: false,
        endedAt: 0
      };
      nav._navPointer = rec;
      navPointers.set(event.pointerId, { nav, rec });
      return;
    }
    if (!event.isPrimary) {
      navPointers.forEach(({ rec }) => { rec.multi = true; });
    }
  }, { capture: true, signal: navPointerAbort.signal });
  stageEl.addEventListener('pointermove', (event) => {
    const entry = navPointers.get(event.pointerId);
    if (!entry) return;
    event.stopPropagation();
    if (Math.hypot(event.clientX - entry.rec.x, event.clientY - entry.rec.y) > 10) {
      entry.rec.cancelled = true;
    }
  }, { capture: true, signal: navPointerAbort.signal });
  const endNavPointer = (event) => {
    const entry = navPointers.get(event.pointerId);
    if (!entry) return;
    event.stopPropagation();
    if (event.type === 'pointercancel') entry.rec.cancelled = true;
    entry.rec.endedAt = performance.now();
    navPointers.delete(event.pointerId);
    window.setTimeout(() => {
      if (entry.nav._navPointer === entry.rec) delete entry.nav._navPointer;
    }, 500);
  };
  stageEl.addEventListener('pointerup', endNavPointer, { capture: true, signal: navPointerAbort.signal });
  stageEl.addEventListener('pointercancel', endNavPointer, { capture: true, signal: navPointerAbort.signal });
  stageEl.addEventListener('click', (event) => {
    const nav = event.target.closest?.('a.mod-gallery-stage-nav');
    if (!nav) return;
    const rec = nav._navPointer;
    if (rec && (rec.cancelled || rec.multi || (rec.endedAt || performance.now()) - rec.at > 600)) {
      event.preventDefault();
      event.stopPropagation();
    }
    delete nav._navPointer;
  }, { capture: true, signal: navPointerAbort.signal });

  const cleanup = () => {
    destroyed = true;
    navPointerAbort.abort();
    formControl?.destroy();
    if (loadController) loadController.abort();
    if (viewer) viewer.destroy();
    viewer = null;
  };
  cleanup.api = {
    get hero() { return hero; },
    get set() { return hero.sets[currentIndex] || null; },
    get viewer() { return viewer; },
    get ready() { return Boolean(!destroyed && viewer && viewer.skeleton && viewer.currentSet); }
  };
  return cleanup;
}

function exportDialogMarkup() {
  const ratioButtons = Object.entries(EXPORT_RATIOS).map(([key, cfg]) => `
    <button type="button" class="mod-gallery-export-option" data-export-ratio="${key}" aria-pressed="false">
      <b>${cfg.label}</b><span>${cfg.hint}</span>
    </button>
  `).join('');

  return `
    <dialog class="mod-gallery-export" id="mod-gallery-export" aria-labelledby="mod-gallery-export-title">
      <div class="mod-gallery-export__panel">
        <header class="mod-gallery-export__head">
          <div>
            <p class="mod-gallery-export__eyebrow">EXPORT // WALLPAPER</p>
            <h3 class="mod-gallery-export__title" id="mod-gallery-export-title">导出高清壁纸</h3>
          </div>
          <button type="button" class="mod-gallery-export__close" id="mod-gallery-export-close" aria-label="关闭导出面板">×</button>
        </header>

        <div class="mod-gallery-export__body">
          <div class="mod-gallery-export__preview" id="mod-gallery-export-preview">
            <canvas class="mod-gallery-export__canvas" id="mod-gallery-export-canvas" width="270" height="600" aria-label="壁纸预览"></canvas>
            <img class="mod-gallery-export__result-img" id="mod-gallery-export-result-img" alt="导出的壁纸" hidden>
            <video class="mod-gallery-export__result-video" id="mod-gallery-export-result-video" controls loop muted playsinline preload="metadata" hidden></video>
            <span class="mod-gallery-export__preview-note" id="mod-gallery-export-preview-note">正在生成预览…</span>
          </div>

          <div class="mod-gallery-export__controls">
            <p class="mod-gallery-export__hero" id="mod-gallery-export-hero"></p>

            <div class="mod-gallery-export__group">
              <p class="mod-gallery-export__label">FORMAT // 导出格式</p>
              <div class="mod-gallery-export__options mod-gallery-export__options--format" role="group" aria-label="导出格式">
                <button type="button" class="mod-gallery-export-option" data-export-format="png" aria-pressed="true">
                  <b>静态 PNG</b><span>单帧无损</span>
                </button>
                <button type="button" class="mod-gallery-export-option" data-export-format="video" aria-pressed="false">
                  <b>动态视频 MP4</b><span data-export-format-meta>静音循环</span>
                </button>
              </div>
            </div>

            <div class="mod-gallery-export__group">
              <p class="mod-gallery-export__label">RATIO // 壁纸比例</p>
              <div class="mod-gallery-export__options mod-gallery-export__options--ratio" role="group" aria-label="壁纸比例">${ratioButtons}</div>
            </div>

            <div class="mod-gallery-export__group" data-export-quality-group>
              <p class="mod-gallery-export__label">QUALITY // 清晰度</p>
              <div class="mod-gallery-export__options mod-gallery-export__options--quality" role="group" aria-label="清晰度">
                <button type="button" class="mod-gallery-export-option" data-export-quality="hd" aria-pressed="true">
                  <b>高清</b><span data-export-size="hd">—</span>
                </button>
                <button type="button" class="mod-gallery-export-option" data-export-quality="uhd" aria-pressed="false">
                  <b>超清</b><span data-export-size="uhd">—</span>
                </button>
              </div>
            </div>
            <p class="mod-gallery-export__spec" id="mod-gallery-export-video-spec" hidden></p>

            <p class="mod-gallery-export__note" id="mod-gallery-export-note">导出当前形态、当前动画姿态与当前缩放平移；切换比例时背景自动裁切填满，立绘保持完整。PNG 无损格式。</p>
          </div>
        </div>

        <footer class="mod-gallery-export__foot">
          <p class="mod-gallery-export__legal">仅限个人非商业使用，角色素材版权归原权利方所有。</p>
          <div class="mod-gallery-export__foot-row">
            <p class="mod-gallery-export__status" id="mod-gallery-export-status" role="status" aria-live="polite"></p>
            <div class="mod-gallery-export__actions">
              <button type="button" class="btn btn--ghost btn--compact" id="mod-gallery-export-cancel">取消</button>
              <button type="button" class="mod-gallery-export__submit" id="mod-gallery-export-submit">
                <span class="mod-gallery-export__spinner" aria-hidden="true"></span>
                <span data-export-submit-text>生成并下载</span>
              </button>
            </div>
          </div>
        </footer>
      </div>
    </dialog>
  `;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function setupExportDialog(dialog, getViewerApi) {
  if (!dialog) return { open() {}, destroy() {} };

  const els = {
    closeBtn: dialog.querySelector('#mod-gallery-export-close'),
    cancelBtn: dialog.querySelector('#mod-gallery-export-cancel'),
    submitBtn: dialog.querySelector('#mod-gallery-export-submit'),
    submitText: dialog.querySelector('[data-export-submit-text]'),
    preview: dialog.querySelector('#mod-gallery-export-preview'),
    previewCanvas: dialog.querySelector('#mod-gallery-export-canvas'),
    previewNote: dialog.querySelector('#mod-gallery-export-preview-note'),
    resultImg: dialog.querySelector('#mod-gallery-export-result-img'),
    resultVideo: dialog.querySelector('#mod-gallery-export-result-video'),
    hero: dialog.querySelector('#mod-gallery-export-hero'),
    status: dialog.querySelector('#mod-gallery-export-status'),
    note: dialog.querySelector('#mod-gallery-export-note'),
    videoSpec: dialog.querySelector('#mod-gallery-export-video-spec'),
    qualityGroup: dialog.querySelector('[data-export-quality-group]'),
    videoMeta: dialog.querySelector('[data-export-format-meta]'),
    formatButtons: Array.from(dialog.querySelectorAll('[data-export-format]')),
    ratioButtons: Array.from(dialog.querySelectorAll('[data-export-ratio]')),
    qualityButtons: Array.from(dialog.querySelectorAll('[data-export-quality]')),
    sizeLabels: Array.from(dialog.querySelectorAll('[data-export-size]'))
  };

  const videoSupportCache = new Map();
  let ratio = defaultExportRatio();
  let quality = 'hd';
  let exportFormat = 'png';
  let previewToken = 0;
  let supportToken = 0;
  let videoSupport = 'unknown';
  let exporting = false;
  let resultUrl = '';
  let exportAbort = null;

  function currentApi() {
    return getViewerApi();
  }

  function yieldToPaint() {
    return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }

  function currentVideoPlan() {
    const api = currentApi();
    return api?.viewer?.getVideoPlan ? api.viewer.getVideoPlan() : null;
  }

  function videoMetaText() {
    if (videoSupport === 'checking') return '检测编码支持…';
    if (videoSupport === 'unsupported') return '当前浏览器不支持';
    const plan = currentVideoPlan();
    if (!plan) return '待机循环 · 静音';
    const mode = plan.loop ? '循环' : '入场';
    return `${plan.duration.toFixed(1)} 秒 · ${mode} · 静音`;
  }

  function refreshDisabledState() {
    const busy = exporting;
    els.closeBtn.disabled = busy;
    els.cancelBtn.disabled = busy;
    els.submitBtn.disabled = busy || (exportFormat === 'video' && videoSupport !== 'ok');
    for (const button of els.formatButtons) {
      const isVideo = button.dataset.exportFormat === 'video';
      button.disabled = busy || (isVideo && videoSupport !== 'ok');
    }
    for (const button of [...els.ratioButtons, ...els.qualityButtons]) button.disabled = busy;
  }

  function setControlsDisabled(disabled) {
    if (disabled) {
      els.closeBtn.disabled = true;
      els.cancelBtn.disabled = true;
      els.submitBtn.disabled = true;
      for (const button of [...els.ratioButtons, ...els.qualityButtons, ...els.formatButtons]) button.disabled = true;
      return;
    }
    refreshDisabledState();
  }

  function syncControls() {
    const cfg = EXPORT_RATIOS[ratio];
    for (const button of els.formatButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.exportFormat === exportFormat));
    }
    for (const button of els.ratioButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.exportRatio === ratio));
    }
    for (const button of els.qualityButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.exportQuality === quality));
    }
    els.previewCanvas.style.aspectRatio = `${cfg.preview[0]} / ${cfg.preview[1]}`;

    const isVideo = exportFormat === 'video';
    if (isVideo) {
      const [width, height] = videoExportSize(ratio);
      els.qualityGroup.hidden = true;
      els.videoSpec.hidden = false;
      els.videoSpec.textContent = `视频规格：${width} × ${height} · ${VIDEO_FPS}fps · 静音 H.264 MP4`;
      const plan = currentVideoPlan();
      if (plan && !plan.loop) {
        els.note.textContent = `当前选择的是「${ANIM_LABELS[plan.animName] || plan.animName}」动画：视频 ${plan.duration.toFixed(1)} 秒，播放一次后停在末帧；做循环动态壁纸建议关闭面板切回「待机」再导出。`;
        els.note.classList.add('is-warning');
      } else if (plan && plan.loop && !plan.loopAligned) {
        els.note.textContent = `当前待机动画无法在 4 秒附近对齐完整循环，视频截取 ${plan.duration.toFixed(1)} 秒，首尾循环可能略有衔接；${width} × ${height}、${VIDEO_FPS}fps、静音 H.264 MP4。`;
        els.note.classList.add('is-warning');
      } else {
        els.note.textContent = `导出 ${plan ? plan.duration.toFixed(1) : '约 4'} 秒待机循环视频：${width} × ${height}、${VIDEO_FPS}fps、静音 H.264 MP4。待机自动对齐完整循环，适合小米等手机全屏动态壁纸。`;
        els.note.classList.remove('is-warning');
      }
    } else {
      els.qualityGroup.hidden = false;
      els.videoSpec.hidden = true;
      for (const label of els.sizeLabels) {
        const size = cfg.sizes[label.dataset.exportSize] || cfg.sizes.hd;
        label.textContent = `${size[0]} × ${size[1]}`;
      }
      els.note.textContent = '导出当前形态、当前动画姿态与当前缩放平移；切换比例时背景自动裁切填满，立绘保持完整。PNG 无损格式。';
      els.note.classList.remove('is-warning');
    }
    els.videoMeta.textContent = videoMetaText();
    if (!exporting) els.submitText.textContent = isVideo ? '生成视频并下载' : '生成并下载';
    refreshDisabledState();
  }

  function setVideoSupport(ok) {
    videoSupport = ok ? 'ok' : 'unsupported';
    const needReset = !ok && exportFormat === 'video';
    if (needReset) exportFormat = 'png';
    syncControls();
    if (needReset) {
      refreshPreview();
      els.status.textContent = '当前浏览器不支持该比例的 MP4 视频编码，已切回静态 PNG';
    }
  }

  async function refreshVideoSupport() {
    const token = ++supportToken;
    const [width, height] = videoExportSize(ratio);
    const key = `${width}x${height}`;
    if (videoSupportCache.has(key)) {
      const cached = videoSupportCache.get(key);
      setVideoSupport(cached);
      return cached;
    }
    videoSupport = 'checking';
    els.videoMeta.textContent = videoMetaText();
    refreshDisabledState();
    const config = await findAvcConfig({ width, height, fps: VIDEO_FPS }).catch(() => null);
    if (token !== supportToken) return null;
    const ok = Boolean(config);
    videoSupportCache.set(key, ok);
    setVideoSupport(ok);
    return ok;
  }

  function resetResultView() {
    dialog.classList.remove('is-ios-result', 'is-video-result');
    els.resultImg.hidden = true;
    els.resultImg.removeAttribute('src');
    if (els.resultVideo) {
      try { els.resultVideo.pause(); } catch (error) { /* ignore */ }
      els.resultVideo.hidden = true;
      els.resultVideo.removeAttribute('src');
    }
    els.previewCanvas.hidden = false;
    els.previewNote.hidden = false;
    els.submitBtn.hidden = false;
    els.cancelBtn.textContent = '取消';
    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
      resultUrl = '';
    }
  }

  function showResult(blob, filename) {
    const isVideo = blob.type.startsWith('video/') || /\.mp4$/i.test(filename);
    resetResultView();
    resultUrl = URL.createObjectURL(blob);
    if (isVideo && els.resultVideo) {
      els.resultVideo.src = resultUrl;
      els.resultVideo.hidden = false;
      dialog.classList.add('is-video-result');
      try {
        const play = els.resultVideo.play();
        if (play && typeof play.catch === 'function') play.catch(() => {});
      } catch (error) { /* ignore autoplay restrictions */ }
    } else {
      els.resultImg.src = resultUrl;
      els.resultImg.alt = `${filename}，长按保存到相册`;
      els.resultImg.hidden = false;
    }
    els.previewCanvas.hidden = true;
    els.previewNote.hidden = true;
    dialog.classList.add('is-ios-result');
    els.submitBtn.hidden = true;
    els.cancelBtn.textContent = '完成';
  }

  function drawPreview(img) {
    const api = currentApi();
    if (!api || !api.ready || !api.viewer) return false;
    const cfg = EXPORT_RATIOS[ratio];
    try {
      api.viewer.renderComposite(els.previewCanvas, cfg.preview[0], cfg.preview[1], img);
      return true;
    } catch (error) {
      console.warn('[立绘馆] 壁纸预览生成失败：', error);
      return false;
    }
  }

  function refreshPreview() {
    if (!dialog.open) return;
    const api = currentApi();
    if (!api || !api.ready || !api.viewer) {
      els.previewNote.hidden = false;
      els.previewNote.textContent = '立绘尚未加载完成';
      return;
    }
    const token = ++previewToken;
    const bgPath = api.set?.bg || '';
    const hasCachedBg = Boolean(bgPath && exportBackgroundCache.has(bgPath));
    const cached = hasCachedBg ? exportBackgroundCache.get(bgPath) : null;
    els.previewNote.hidden = false;
    els.previewNote.textContent = '正在生成预览…';
    if (!drawPreview(cached || null)) {
      els.previewNote.textContent = '预览生成失败，请关闭后重试';
      return;
    }
    if (!bgPath) {
      els.previewNote.hidden = true;
      els.previewNote.textContent = '';
      return;
    }
    if (hasCachedBg) {
      if (cached) {
        els.previewNote.hidden = true;
        els.previewNote.textContent = '';
      } else {
        els.previewNote.textContent = '背景图加载失败，将使用深色渐变兜底';
      }
    } else {
      els.previewNote.textContent = '正在加载背景…';
    }

    loadExportBackground(bgPath).then((img) => {
      if (token !== previewToken || !dialog.open) return;
      if (!img) {
        els.previewNote.hidden = false;
        els.previewNote.textContent = '背景图加载失败，将使用深色渐变兜底';
        return;
      }
      if (drawPreview(img)) {
        els.previewNote.hidden = true;
        els.previewNote.textContent = '';
      }
    });
  }

  function open() {
    const api = currentApi();
    if (!api || !api.ready) {
      showGalleryToast('立绘还在加载中，请稍等片刻再导出');
      return;
    }
    if (dialog.open) return;
    previewToken++;
    supportToken++;
    exporting = false;
    ratio = defaultExportRatio();
    quality = 'hd';
    exportFormat = 'png';
    videoSupport = 'unknown';
    resetResultView();
    syncControls();
    els.hero.textContent = `${api.hero.name} · ${api.set.label} · ${heroCode(api.hero)}`;
    els.status.textContent = '';
    dialog.classList.remove('is-busy');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    refreshPreview();
    refreshVideoSupport();
  }

  function close(force = false) {
    if (exporting && !force) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  async function doExport(event) {
    if (exporting) return;
    const trusted = Boolean(event?.isTrusted);
    const api = currentApi();
    if (!api || !api.ready || !api.viewer) {
      els.status.textContent = '立绘尚未加载完成';
      return;
    }

    const isVideo = exportFormat === 'video';
    if (isVideo && videoSupport !== 'ok') {
      const supported = videoSupport === 'unsupported' ? false : await refreshVideoSupport();
      if (!supported) {
        els.status.textContent = '当前浏览器不支持 MP4 视频编码，请用最新版 Chrome / Edge / 小米浏览器重试';
        return;
      }
    }

    exporting = true;
    previewToken++;
    dialog.classList.add('is-busy');
    setControlsDisabled(true);
    els.submitText.textContent = isVideo ? '生成视频中…' : '生成中…';
    els.status.textContent = '正在准备背景…';
    const abort = new AbortController();
    exportAbort = abort;
    await yieldToPaint();

    try {
      const bgPath = api.set?.bg || '';
      const bgImg = bgPath ? await loadExportBackground(bgPath) : null;
      if (abort.signal.aborted) return;
      if (!api.ready || !api.viewer) throw new Error('EXPORT_NOT_READY');

      const viewer = api.viewer;
      let blob = null;
      let filename = '';
      let mime = 'image/png';

      if (isVideo) {
        const [width, height] = videoExportSize(ratio);
        const plan = viewer.getVideoPlan();
        els.status.textContent = `正在渲染 ${width} × ${height} · ${plan.fps}fps（${plan.duration.toFixed(1)} 秒）…`;
        await yieldToPaint();

        const encoder = await createMp4Encoder({ width, height, fps: plan.fps, signal: abort.signal });
        const canvas = document.createElement('canvas');
        try {
          await viewer.renderVideoFrames({
            canvas,
            width,
            height,
            bgImg,
            plan,
            signal: abort.signal,
            onFrame: async ({ index, total }) => {
              await encoder.addFrame(canvas, index, index === 0 || index % plan.fps === 0);
              if (index === 0 || (index + 1) % 4 === 0 || index + 1 === total) {
                els.status.textContent = `正在渲染并编码 ${index + 1} / ${total} 帧…`;
              }
            }
          });
          if (abort.signal.aborted) return;
          if (!api.ready) throw new Error('EXPORT_NOT_READY');
          els.status.textContent = '正在封装 MP4…';
          await yieldToPaint();
          blob = await encoder.finish();
        } catch (error) {
          encoder.close();
          throw error;
        }
        mime = 'video/mp4';
        const secs = plan.duration.toFixed(1).replace(/\.0$/, '');
        filename = `${safeFilePart(api.hero.name)}_${safeFilePart(api.set.label)}_${width}x${height}_${secs}s.mp4`;
      } else {
        const [width, height] = exportSize(ratio, quality);
        els.status.textContent = `正在渲染 ${width} × ${height} …`;
        await yieldToPaint();

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        viewer.renderComposite(canvas, width, height, bgImg);

        els.status.textContent = '正在编码 PNG…';
        await yieldToPaint();
        blob = await canvasToBlob(canvas);
        filename = `${safeFilePart(api.hero.name)}_${safeFilePart(api.set.label)}_${width}x${height}.png`;
      }

      if (abort.signal.aborted) return;

      if (IS_IOS) {
        const file = typeof File === 'function' ? new File([blob], filename, { type: mime }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: filename });
            if (trusted) {
              const rect = els.submitBtn.getBoundingClientRect();
              sparkBurstAt(rect.left + rect.width / 2, rect.top + rect.height / 2, { count: 7 });
            }
            close(true);
            showGalleryToast(isVideo ? '已打开系统分享面板，可保存视频到相册' : '已打开系统分享面板，可保存到相册');
            return;
          } catch (shareError) {
            if (shareError && shareError.name === 'AbortError') {
              els.status.textContent = '已取消分享，可再次点击生成并保存';
              return;
            }
          }
        }
        showResult(blob, filename);
        els.status.textContent = isVideo ? '已生成，长按视频保存到相册' : '已生成，长按图片保存到相册';
        if (trusted) sparkBurst(els.submitBtn, { count: 7 });
        return;
      }

      if (trusted) {
        const rect = els.submitBtn.getBoundingClientRect();
        sparkBurstAt(rect.left + rect.width / 2, rect.top + rect.height / 2, { count: 7 });
      }
      triggerBlobDownload(blob, filename);
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
      showGalleryToast(isVideo ? `动态壁纸已开始下载：${filename}` : `壁纸已开始下载：${filename}`);
    } catch (error) {
      console.warn('[立绘馆] 导出壁纸失败：', error);
      if (abort.signal.aborted) return;
      const tooLarge = error?.name === 'EXPORT_TOO_LARGE' || error?.message === 'EXPORT_TOO_LARGE';
      const unsupported = error?.name === 'VIDEO_UNSUPPORTED' || error?.message === 'VIDEO_UNSUPPORTED';
      if (isVideo && unsupported) {
        els.status.textContent = '当前浏览器不支持 MP4 视频编码，请用最新版 Chrome / Edge / 小米浏览器重试';
      } else if (isVideo && tooLarge) {
        els.status.textContent = '当前设备显存不足，请改用 9:16 或 3:4 比例后重试';
      } else if (isVideo) {
        els.status.textContent = '视频导出失败，请重试，或改用静态 PNG';
      } else {
        els.status.textContent = tooLarge
          ? '当前设备显存不足，请改用高清档重试'
          : '导出失败，请重试，或改用高清档';
      }
    } finally {
      if (exportAbort === abort) exportAbort = null;
      exporting = false;
      dialog.classList.remove('is-busy');
      setControlsDisabled(false);
      if (dialog.open && !dialog.classList.contains('is-ios-result')) {
        els.submitText.textContent = exportFormat === 'video' ? '生成视频并下载' : '生成并下载';
      }
    }
  }

  els.closeBtn.addEventListener('click', () => close());
  els.cancelBtn.addEventListener('click', () => close());
  els.submitBtn.addEventListener('click', (event) => doExport(event));

  for (const button of els.formatButtons) {
    button.addEventListener('click', async () => {
      if (exporting) return;
      const next = button.dataset.exportFormat;
      if (!next || next === exportFormat) return;
      if (next === 'video' && videoSupport !== 'ok') {
        const supported = videoSupport === 'unsupported' ? false : await refreshVideoSupport();
        if (!supported) {
          els.status.textContent = '当前浏览器不支持 MP4 视频编码，请用最新版 Chrome / Edge / 小米浏览器重试';
          return;
        }
      }
      exportFormat = next;
      resetResultView();
      syncControls();
      refreshPreview();
    });
  }

  for (const button of els.ratioButtons) {
    button.addEventListener('click', () => {
      if (exporting) return;
      const next = button.dataset.exportRatio;
      if (!next || next === ratio) return;
      ratio = next;
      resetResultView();
      syncControls();
      refreshPreview();
      refreshVideoSupport();
    });
  }

  for (const button of els.qualityButtons) {
    button.addEventListener('click', () => {
      if (exporting) return;
      const next = button.dataset.exportQuality;
      if (!next || next === quality) return;
      quality = next;
      resetResultView();
      syncControls();
    });
  }

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog && !exporting) close();
  });
  dialog.addEventListener('cancel', (event) => {
    if (exporting) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    exporting = false;
    previewToken++;
    supportToken++;
    dialog.classList.remove('is-busy');
    setControlsDisabled(false);
    resetResultView();
    els.status.textContent = '';
  });

  return {
    open,
    close,
    destroy() {
      previewToken++;
      supportToken++;
      exporting = false;
      exportAbort?.abort();
      exportAbort = null;
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      resetResultView();
    }
  };
}

function mountDetail(root, heroId) {
  const initialHero = HEROES.find((item) => item.id === heroId) || null;
  const compact = !window.matchMedia(WIDE_DETAIL_QUERY).matches;
  const autoOpenExport = initialHero ? takeRandomWallpaperTicket(initialHero.id) : false;
  if (!initialHero) clearRandomWallpaperTicket();

  document.title = initialHero
    ? `${initialHero.name} · 立绘馆 · looseck`
    : '角色不存在 · 立绘馆 · looseck';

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

      ${exportDialogMarkup()}
      ${creditMarkup()}
    </div>
  `;

  const detailRoot = root.querySelector('.mod-gallery-detail');
  const headEl = root.querySelector('#mod-gallery-detail-head');
  const contentEl = root.querySelector('#mod-gallery-detail-content');
  const heroListEl = root.querySelector('#mod-gallery-hero-list');
  const heroEmptyEl = root.querySelector('#mod-gallery-hero-empty');
  const filterPanel = root.querySelector('.mod-gallery-filters');
  const exportDialog = root.querySelector('#mod-gallery-export');

  let currentHeroId = initialHero ? initialHero.id : null;
  let cleanupViewer = () => {};
  let viewerApi = null;
  let destroyed = false;
  let switchTimer = 0;
  let switchToken = 0;
  let autoOpenPending = autoOpenExport;
  let autoOpenTimer = 0;

  const exportPanel = setupExportDialog(exportDialog, () => viewerApi);

  function cancelAutoOpenExport() {
    autoOpenPending = false;
    if (autoOpenTimer) {
      window.clearTimeout(autoOpenTimer);
      autoOpenTimer = 0;
    }
  }

  function handleInitialViewerReady() {
    if (destroyed || !autoOpenPending || !initialHero) return;
    cancelAutoOpenExport();
    showGalleryToast(`随机壁纸：${initialHero.name}`);
    exportPanel.open();
  }

  function handleInitialViewerError() {
    if (!autoOpenPending) return;
    cancelAutoOpenExport();
    showGalleryToast('立绘加载失败，暂时无法打开导出面板');
  }

  function renderHeroList() {
    const list = filteredHeroes();
    heroListEl.innerHTML = list.map((hero) => heroRowMarkup(hero, hero.id === currentHeroId)).join('');
    heroListEl.hidden = list.length === 0;
    heroEmptyEl.hidden = list.length > 0;
    if (list.length === 0) {
      if (filter.favoritesOnly) {
        heroEmptyEl.textContent = favorites.size === 0
          ? '还没有收藏角色，先到列表页点卡片上的心形按钮'
          : '收藏里没有符合当前筛选的角色';
      } else if (filter.unfavoritedOnly) {
        heroEmptyEl.textContent = favorites.size >= HEROES.length
          ? '所有角色都已收藏，没有未收藏角色'
          : '没有符合当前筛选的未收藏角色';
      } else {
        heroEmptyEl.textContent = '没有符合条件的角色';
      }
    }
    animateResultItems(heroListEl, '.mod-gallery-hero-row');
  }

  function renderHeroContent(hero) {
    contentEl.innerHTML = detailContentMarkup(hero);
    cleanupViewer = setupDetailViewer(contentEl, hero);
    viewerApi = cleanupViewer.api || null;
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

    cancelAutoOpenExport();
    clearTimeout(switchTimer);
    switchTimer = 0;
    clearTimeout(detailRandomTimer);
    detailRandomTimer = 0;
    const token = ++switchToken;
    cleanupViewer();
    cleanupViewer = () => {};
    viewerApi = null;
    currentHeroId = hero.id;

    if (push) {
      try {
        history.pushState(null, '', `#gallery/${encodeURIComponent(hero.id)}`);
        window.dispatchEvent(new CustomEvent('app:routechange'));
      } catch (error) {
        window.location.hash = `#gallery/${encodeURIComponent(hero.id)}`;
      }
    }

    document.title = `${hero.name} · 立绘馆 · looseck`;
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
  const handleFavoritesChanged = () => {
    renderHeroList();
    const favoriteButton = headEl.querySelector('[data-detail-favorite]');
    const hero = HEROES.find((item) => item.id === currentHeroId);
    if (favoriteButton && hero) syncFavoriteButton(favoriteButton, hero.name, isFavorite(hero.id));
  };
  const syncFilterUI = bindFilterPanel(filterPanel, renderHeroList, {
    onFavoritesChanged: handleFavoritesChanged
  });
  renderHeroList();

  if (initialHero) {
    contentEl.innerHTML = detailContentMarkup(initialHero);
    if (autoOpenPending) {
      autoOpenTimer = window.setTimeout(() => {
        autoOpenTimer = 0;
        if (destroyed || !autoOpenPending) return;
        cancelAutoOpenExport();
        showGalleryToast('立绘加载超时，可手动点「导出壁纸」');
      }, RANDOM_WALLPAPER_TIMEOUT_MS);
    }
    cleanupViewer = setupDetailViewer(contentEl, initialHero, {
      onReady: handleInitialViewerReady,
      onError: handleInitialViewerError
    });
    viewerApi = cleanupViewer.api || null;
  } else {
    contentEl.innerHTML = `
      <p class="module-load-state"><strong>没有找到角色「${escapeHTML(heroId || '')}」</strong><span>这个编号没有对应的角色立绘，可能是链接拼写有误。可以从左侧筛选结果里直接挑一位角色，或返回立绘馆。</span></p>
    `;
  }

  // 收藏 / 导出 / 随机 / 侧栏结果行与「上一 / 下一角色」事件代理
  let lastStageNavAt = 0;
  let detailRandomTimer = 0;
  detailRoot.addEventListener('click', (event) => {
    const favoriteButton = event.target.closest('[data-detail-favorite]');
    if (favoriteButton) {
      event.preventDefault();
      const hero = HEROES.find((item) => item.id === favoriteButton.dataset.detailFavorite);
      if (!hero) return;
      const active = toggleFavorite(hero.id);
      syncFavoriteButton(favoriteButton, hero.name, active);
      popFavoriteButton(favoriteButton);
      if (active && event.isTrusted) sparkBurst(favoriteButton, { count: 6, rgb: '255, 124, 168' });
      syncFilterUI();
      renderHeroList();
      return;
    }

    if (event.target.closest('[data-export-open]')) {
      event.preventDefault();
      exportPanel.open();
      return;
    }

    const randomButton = event.target.closest('[data-gallery-random]');
    if (randomButton) {
      event.preventDefault();
      if (detailRandomTimer) return;
      const pool = filteredHeroes();
      const pick = pickRandomHero(pool, currentHeroId);
      if (!pick) {
        showGalleryToast(pool.length ? '当前筛选下只有当前这一位角色' : '当前筛选下没有可随机的角色');
        return;
      }
      if (event.isTrusted) sparkBurst(randomButton, { count: 5 });
      const go = () => {
        detailRandomTimer = 0;
        showGalleryToast(`随机到：${pick.name}`);
        openHero(pick.id, { push: true, scroll: true });
      };
      if (prefersReducedMotion()) {
        go();
        return;
      }
      randomButton.disabled = true;
      randomButton.classList.add('is-spinning');
      detailRandomTimer = window.setTimeout(go, 140);
      return;
    }

    const link = event.target.closest('a[data-hero-link]');
    if (!link || event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.classList.contains('mod-gallery-stage-nav')) {
      const now = performance.now();
      if (now - lastStageNavAt < 280) {
        event.preventDefault();
        return;
      }
      lastStageNavAt = now;
    }
    event.preventDefault();
    const nextId = link.dataset.heroId;
    if (!nextId) return;
    const fromSidebar = Boolean(link.closest('.mod-gallery-hero-list'));
    const wide = window.matchMedia(WIDE_DETAIL_QUERY).matches;
    openHero(nextId, { push: true, scroll: !fromSidebar, collapse: fromSidebar && !wide });
  });

  const onStorage = (event) => {
    if (event.key !== FAVORITES_KEY && event.key !== null) return;
    favorites = loadFavorites();
    syncFilterUI();
    renderHeroList();
    const favoriteButton = headEl.querySelector('[data-detail-favorite]');
    const hero = HEROES.find((item) => item.id === currentHeroId);
    if (favoriteButton && hero) syncFavoriteButton(favoriteButton, hero.name, isFavorite(hero.id));
  };
  window.addEventListener('storage', onStorage);

  // 徽标 / 键盘焦点落在标题上
  const heading = root.querySelector('#gallery-detail-title');
  if (heading && document.activeElement === document.body) {
    heading.focus({ preventScroll: true });
  }

  return () => {
    destroyed = true;
    switchToken++;
    cancelAutoOpenExport();
    clearTimeout(switchTimer);
    switchTimer = 0;
    clearTimeout(detailRandomTimer);
    detailRandomTimer = 0;
    window.removeEventListener('storage', onStorage);
    exportPanel.destroy();
    contentEl.classList.remove('is-switching-out');
    cleanupViewer();
    cleanupViewer = () => {};
    viewerApi = null;
    syncFilterUI.destroy?.();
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
 * @param {{ heroId?: string|null, restoreListScroll?: boolean }} context
 * @returns {() => void} cleanup
 */
export function mount(root, context = {}) {
  if (!(root instanceof HTMLElement)) return () => {};
  const heroId = context.heroId || null;
  return heroId
    ? mountDetail(root, heroId)
    : mountList(root, { restoreListScroll: context.restoreListScroll === true });
}