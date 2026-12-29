/* ==========================================================================
   Command palette — Ctrl/Cmd+K, "/" or trigger button
   --------------------------------------------------------------------------
   Searches navigation, games, tools and (lazily) all gallery heroes using a
   local in-memory index. Gallery data is fetched only on first open, so the
   landing page pays no extra network or parse cost.
   ========================================================================== */

import { GAMES, TOOLS, MINI_BAY_TOOLS, RNG_TOOLS } from '../data.js';
import { escapeHTML, prefersReducedMotion } from './dom.js';

const SYSTEM_ITEMS = Object.freeze([
  {
    type: 'action',
    badge: 'SYS',
    title: '外观设置',
    subtitle: '主题强调色 · 阅读字号 · 静态渐变背景',
    action: 'appearance',
    keywords: 'appearance settings theme accent color font size static background gradient 外观 设置 主题 颜色 字号 阅读 大 特大 静态 渐变 静态渐变背景 静态壁纸 高对比 纯色 赛博青 霓虹紫 薄荷绿 琥珀橙 赛博粉 粉色 玫瑰粉',
    accent: '#b08cff'
  }
]);

const NAV_ITEMS = Object.freeze([
  {
    type: 'nav',
    badge: 'NAV',
    title: '首页',
    subtitle: '返回基地 · 模块入口与站点说明',
    hash: '#portals',
    keywords: 'home portals 首页 基地 入口 门户',
    accent: '#64e7ff'
  },
  {
    type: 'nav',
    badge: 'NAV',
    title: '游戏大厅',
    subtitle: '霓虹贪吃蛇与霓虹 2048',
    hash: '#arcade',
    keywords: 'arcade game games 游戏 游戏大厅 小游戏',
    accent: '#64e7ff'
  },
  {
    type: 'nav',
    badge: 'NAV',
    title: '工具箱',
    subtitle: '实用工具与数据小玩意',
    hash: '#tools',
    keywords: 'tools tool 工具箱 工具 实用工具',
    accent: '#b08cff'
  },
  {
    type: 'nav',
    badge: 'NAV',
    title: '立绘馆',
    subtitle: '173 位角色 · Spine 骨骼立绘档案',
    hash: '#gallery',
    keywords: 'gallery art hero heroes 立绘 立绘馆 角色 坎公骑冠剑',
    accent: '#74ffd0'
  },
  {
    type: 'nav',
    badge: 'NAV',
    title: '关于我',
    subtitle: 'README.md · 基地终端 · 建造日志',
    hash: '#about',
    keywords: 'about readme 关于 关于我 档案 日志 基地终端 每日一言 build log',
    accent: '#ff72cd'
  }
]);

const TYPE_ORDER = Object.freeze({ action: 0, nav: 1, game: 2, tool: 3, 'mini-tool': 4, hero: 5 });
const EMPTY_QUERY_LIMIT = 9;
const QUERY_RESULT_LIMIT = 14;

function buildStaticItems() {
  const games = GAMES.filter((item) => item && item.status !== 'hidden').map((item) => ({
    type: 'game',
    badge: 'GAME',
    title: item.title,
    subtitle: item.summary,
    hash: `#game/${item.id}`,
    keywords: [item.id, item.title, item.summary, ...(item.tags || []), '游戏'].join(' '),
    accent: item.accent || '#64e7ff'
  }));

  const tools = TOOLS.filter((item) => item && item.status !== 'hidden').map((item) => ({
    type: 'tool',
    badge: 'TOOL',
    id: item.id,
    title: item.title,
    subtitle: item.summary,
    hash: `#tool/${item.id}`,
    keywords: [item.id, item.title, item.summary, ...(item.tags || []), '工具'].join(' '),
    accent: item.accent || '#ffd166'
  }));

  const miniTools = MINI_BAY_TOOLS.map((item) => ({
    type: 'mini-tool',
    badge: 'TOOL',
    id: item.id,
    parentId: 'mini-bay',
    title: item.title,
    subtitle: item.paletteSubtitle || `小工具舱 · ${item.sourceLabel || '小工具'} · ${item.summary || item.desc || ''}`,
    hash: `#tool/mini-bay/${item.id}`,
    keywords: [
      item.id,
      item.title,
      item.code,
      item.desc,
      item.summary,
      ...(item.tags || []),
      ...(item.aliases || []),
      '小工具舱 小工具 mini-bay 工具'
    ].filter(Boolean).join(' '),
    aliases: item.aliases || [],
    accent: '#74ffd0'
  }));

  const rngTools = RNG_TOOLS.map((item) => ({
    type: 'mini-tool',
    badge: 'TOOL',
    id: item.id,
    parentId: 'rng-arcade',
    title: item.title,
    subtitle: item.paletteSubtitle || `乱数游艺厅 · ${item.sourceLabel || '小工具'} · ${item.summary || item.desc || ''}`,
    hash: `#tool/rng-arcade/${item.id}`,
    keywords: [
      item.id,
      item.title,
      item.code,
      item.desc,
      item.summary,
      ...(item.tags || []),
      ...(item.aliases || []),
      '乱数游艺厅 随机 游艺厅 rng-arcade 工具'
    ].filter(Boolean).join(' '),
    aliases: item.aliases || [],
    accent: '#c58bff'
  }));

  return [...SYSTEM_ITEMS, ...NAV_ITEMS, ...games, ...tools, ...miniTools, ...rngTools];
}

// 命中某个合集的子工具时，抑制对应父级工具卡片，避免「骰子」同时出现机台和父级入口；
// 只有当查询本身指向合集 / 工具总称时才保留父级入口。
const SUB_TOOL_PARENT_HINTS = Object.freeze({
  'mini-bay': /小工具舱|工具舱|mini[-\s]?bay|工作台|合集|工具箱|小工具/,
  'rng-arcade': /乱数|游艺厅|随机|rng[-\s]?arcade|arcade|合集/
});

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreItem(item, query) {
  if (!query) return 1;
  const title = normalize(item.title);
  const keywords = normalize(item.keywords);
  const aliases = Array.isArray(item.aliases) ? item.aliases.map(normalize).filter(Boolean) : [];
  const tokens = query.split(' ').filter(Boolean);
  if (!tokens.every((token) => title.includes(token) || keywords.includes(token) || aliases.some((alias) => alias.includes(token)))) {
    return 0;
  }

  if (title === query) return 120;
  if (title.startsWith(query)) return 96;
  if (aliases.includes(query)) return 92;
  if (aliases.some((alias) => alias.startsWith(query))) return 84;
  if (title.includes(query)) return 80;
  if (aliases.some((alias) => alias.includes(query))) return 74;

  const tokenScore = tokens.reduce((sum, token) => {
    if (title.startsWith(token)) return sum + 24;
    if (title.includes(token)) return sum + 18;
    if (aliases.includes(token)) return sum + 16;
    return sum + 8;
  }, 0);
  return 40 + tokenScore;
}

export function initCommandPalette() {
  const overlay = document.querySelector('[data-command-palette]');
  const input = overlay?.querySelector('[data-command-input]');
  const resultsEl = overlay?.querySelector('[data-command-results]');
  const statusEl = overlay?.querySelector('[data-command-status]');
  const dialog = overlay?.querySelector('.command-dialog');
  const closeButton = overlay?.querySelector('.command-dialog__close');
  const triggers = Array.from(document.querySelectorAll('[data-command-open]'));
  const kbdHints = Array.from(document.querySelectorAll('[data-command-kbd]'));

  if (
    !(overlay instanceof HTMLElement) ||
    !(input instanceof HTMLInputElement) ||
    !(resultsEl instanceof HTMLElement) ||
    !(dialog instanceof HTMLElement)
  ) {
    return { open() {}, close() {} };
  }

  const staticItems = buildStaticItems();
  let heroItems = null;
  let heroPromise = null;
  let isOpen = false;
  let activeIndex = 0;
  let currentItems = [];
  let lastFocus = null;
  let heroStatus = 'loading';

  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  kbdHints.forEach((hint) => {
    hint.textContent = isMac ? '⌘ K' : 'Ctrl K';
  });

  function loadHeroes() {
    if (heroItems) return Promise.resolve(heroItems);
    if (heroPromise) return heroPromise;

    heroPromise = import('../modules/gallery/gallery-data.js')
      .then(({ HEROES }) => {
        heroItems = (Array.isArray(HEROES) ? HEROES : []).map((hero) => ({
          type: 'hero',
          badge: 'HERO',
          title: hero.name,
          subtitle: [
            hero.element ? `${hero.element}属性` : '',
            hero.role || '',
            hero.stars ? `${hero.stars}★` : ''
          ]
            .filter(Boolean)
            .join(' · '),
          hash: `#gallery/${hero.id}`,
          keywords: [hero.id, hero.name, hero.en, hero.element, hero.role, '立绘 角色'].join(' '),
          accent: '#74ffd0'
        }));
        heroStatus = 'ready';
        return heroItems;
      })
      .catch((error) => {
        console.warn('[LOOSECK] Failed to index gallery heroes:', error);
        heroItems = [];
        heroStatus = 'error';
        return heroItems;
      });

    return heroPromise;
  }

  function allItems() {
    return heroItems ? [...staticItems, ...heroItems] : staticItems;
  }

  function filterItems(rawQuery) {
    const query = normalize(rawQuery);
    if (!query) {
      return staticItems
        .slice()
        .sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type])
        .slice(0, EMPTY_QUERY_LIMIT);
    }

    const matched = allItems()
      .map((item) => ({ item, score: scoreItem(item, query) }))
      .filter((entry) => entry.score > 0);
    const matchedSubParents = new Set(
      matched
        .filter((entry) => entry.item.type === 'mini-tool' && entry.item.parentId)
        .map((entry) => entry.item.parentId)
    );
    const visible = matched.filter((entry) => {
      if (entry.item.type !== 'tool' || !matchedSubParents.has(entry.item.id)) return true;
      const hint = SUB_TOOL_PARENT_HINTS[entry.item.id];
      return query === '工具' || (hint ? hint.test(query) : false);
    });
    return visible
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return TYPE_ORDER[a.item.type] - TYPE_ORDER[b.item.type];
      })
      .slice(0, QUERY_RESULT_LIMIT)
      .map((entry) => entry.item);
  }

  function updateStatus() {
    if (!statusEl) return;
    const query = normalize(input.value);
    if (!query) {
      statusEl.textContent =
        heroStatus === 'loading'
          ? '输入关键词，可搜索导航、外观设置、游戏、工具与 173 位角色'
          : `${staticItems.length + (heroItems?.length || 0)} 个条目可搜索`;
      return;
    }
    if (heroStatus === 'loading') {
      statusEl.textContent = '正在索引立绘馆…';
      return;
    }
    statusEl.textContent = currentItems.length
      ? `${currentItems.length} 个匹配结果`
      : '没有匹配结果';
  }

  function setActive(index, options = {}) {
    if (!currentItems.length) {
      activeIndex = -1;
      input.removeAttribute('aria-activedescendant');
      return;
    }

    const next = Math.max(0, Math.min(currentItems.length - 1, index));
    if (next === activeIndex && !options.force) return;
    activeIndex = next;

    const optionsEls = resultsEl.querySelectorAll('[data-command-index]');
    optionsEls.forEach((element) => {
      const isActive = Number(element.dataset.commandIndex) === activeIndex;
      element.classList.toggle('is-active', isActive);
      element.setAttribute('aria-selected', String(isActive));
    });

    const activeEl = resultsEl.querySelector(`[data-command-index="${activeIndex}"]`);
    if (activeEl) {
      input.setAttribute('aria-activedescendant', activeEl.id);
      if (options.scroll) activeEl.scrollIntoView({ block: 'nearest' });
    }
  }

  function renderResults(options = {}) {
    currentItems = filterItems(input.value);
    if (!currentItems.length) {
      const query = input.value.trim();
      resultsEl.innerHTML = query
        ? '<li class="command-empty" role="presentation">没有找到匹配的入口。换个关键词试试，例如 <code>2048</code>、<code>电费</code> 或 <code>骑士</code>。</li>'
        : '<li class="command-empty" role="presentation">输入关键词开始搜索。</li>';
      updateStatus();
      setActive(-1);
      return;
    }

    resultsEl.innerHTML = currentItems
      .map((item, index) => {
        const accent = /^#[0-9a-f]{3,8}$/i.test(item.accent) ? item.accent : '#64e7ff';
        return `
          <li
            class="command-item"
            id="command-option-${index}"
            role="option"
            aria-selected="false"
            data-command-index="${index}"
            style="--accent: ${escapeHTML(accent)};"
          >
            <span class="command-item__badge" aria-hidden="true">${escapeHTML(item.badge)}</span>
            <span class="command-item__copy">
              <span class="command-item__title">${escapeHTML(item.title)}</span>
              <span class="command-item__subtitle">${escapeHTML(item.subtitle)}</span>
            </span>
            <span class="command-item__arrow" aria-hidden="true">↵</span>
          </li>
        `;
      })
      .join('');

    const nextIndex = options.preserveIndex
      ? Math.min(Math.max(activeIndex, 0), currentItems.length - 1)
      : 0;
    activeIndex = -1;
    setActive(nextIndex, { force: true, scroll: false });
    updateStatus();
  }

  function openPalette() {
    if (isOpen) {
      input.focus();
      input.select();
      return;
    }

    lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    isOpen = true;
    input.value = '';
    activeIndex = -1;
    overlay.hidden = false;
    overlay.classList.add('is-open');
    document.documentElement.classList.add('is-command-open');
    triggers.forEach((trigger) => trigger.setAttribute('aria-expanded', 'true'));
    renderResults();
    window.dispatchEvent(new CustomEvent('command:open'));

    window.requestAnimationFrame(() => {
      if (isOpen) input.focus({ preventScroll: true });
    });

    loadHeroes().then(() => {
      if (!isOpen) return;
      renderResults({ preserveIndex: Boolean(normalize(input.value)) });
    });
  }

  function closePalette(options = {}) {
    if (!isOpen) return;
    isOpen = false;
    overlay.classList.remove('is-open');
    overlay.hidden = true;
    document.documentElement.classList.remove('is-command-open');
    triggers.forEach((trigger) => trigger.setAttribute('aria-expanded', 'false'));
    input.removeAttribute('aria-activedescendant');

    const shouldRestoreFocus = options.restoreFocus !== false;
    if (shouldRestoreFocus && lastFocus?.isConnected) {
      lastFocus.focus({ preventScroll: true });
    }
    lastFocus = null;
  }

  function execute(item) {
    if (!item) return;
    if (item.action === 'appearance') {
      closePalette({ restoreFocus: false });
      window.dispatchEvent(new CustomEvent('appearance:open'));
      return;
    }
    const targetHash = item.hash;
    if (!targetHash) return;
    const currentHash = window.location.hash || '#portals';

    if (currentHash === targetHash) {
      closePalette();
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
      });
      return;
    }

    closePalette({ restoreFocus: false });
    window.location.hash = targetHash;
  }

  function isEditableTarget(target) {
    if (!(target instanceof Element)) return false;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return true;
    if (target instanceof HTMLSelectElement) return true;
    return Boolean(target.closest('[contenteditable="true"], [contenteditable=""]'));
  }

  function handleKeydown(event) {
    if (event.isComposing || event.keyCode === 229) return;

    const key = event.key.toLowerCase();
    const modifier = event.ctrlKey || event.metaKey;

    if (modifier && !event.altKey && key === 'k') {
      event.preventDefault();
      if (isOpen) closePalette();
      else openPalette();
      return;
    }

    if (!isOpen) {
      if (key === '/' && !modifier && !event.altKey && !isEditableTarget(event.target)) {
        event.preventDefault();
        openPalette();
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      closePalette();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (currentItems.length) {
        setActive(activeIndex >= currentItems.length - 1 ? 0 : activeIndex + 1, { scroll: true });
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (currentItems.length) {
        setActive(activeIndex <= 0 ? currentItems.length - 1 : activeIndex - 1, { scroll: true });
      }
      return;
    }

    if (event.key === 'Home' && currentItems.length) {
      event.preventDefault();
      setActive(0, { scroll: true });
      return;
    }

    if (event.key === 'End' && currentItems.length) {
      event.preventDefault();
      setActive(currentItems.length - 1, { scroll: true });
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      execute(currentItems[activeIndex]);
      return;
    }

    if (event.key === 'Tab') {
      const focusable = [input, closeButton].filter(
        (element) => element instanceof HTMLElement && !element.hidden
      );
      if (!focusable.length) return;
      const currentIndex = focusable.indexOf(document.activeElement);
      const nextIndex = event.shiftKey
        ? (currentIndex <= 0 ? focusable.length - 1 : currentIndex - 1)
        : (currentIndex >= focusable.length - 1 ? 0 : currentIndex + 1);
      event.preventDefault();
      focusable[nextIndex].focus();
    }
  }

  document.addEventListener('keydown', handleKeydown);

  triggers.forEach((trigger) => {
    trigger.addEventListener('click', () => {
      if (isOpen) closePalette();
      else openPalette();
    });
  });

  overlay.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('[data-command-close]')) {
      closePalette();
    }
  });

  input.addEventListener('input', () => {
    activeIndex = -1;
    renderResults();
  });

  resultsEl.addEventListener('pointermove', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const option = target.closest('[data-command-index]');
    if (!(option instanceof HTMLElement)) return;
    const index = Number(option.dataset.commandIndex);
    if (Number.isInteger(index) && index !== activeIndex) setActive(index);
  });

  resultsEl.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const option = target.closest('[data-command-index]');
    if (!(option instanceof HTMLElement)) return;
    const index = Number(option.dataset.commandIndex);
    if (Number.isInteger(index)) execute(currentItems[index]);
  });

  window.addEventListener('hashchange', () => {
    if (isOpen) closePalette({ restoreFocus: false });
  });

  return { open: openPalette, close: closePalette };
}