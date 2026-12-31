/* --------------------------------------------------------------------------
   Module: rng-arcade (乱数游艺厅)
   A lightweight arcade hall for thirteen local-only random mini tools:
   a neon cabinet wall with category filters, and a single-open stage that
   lazy-loads each cabinet's JS/CSS on first open. Deep link:
   #tool/rng-arcade/<toolId> opens that cabinet directly.
   To add a cabinet: append metadata to RNG_TOOLS in data.js, add an icon +
   style + load entry to RNG_TOOL_ASSETS below, and create
   modules/tools/rng-arcade/<id>.js + .css.
   -------------------------------------------------------------------------- */

import { RNG_TOOLS } from '../../data.js';
import { MOTION } from '../../shared/motion.js';
import { prefersReducedMotion } from '../../shared/dom.js';
import { createLoadProgress, yieldForMount } from '../../shared/load-progress.js';
import { bindSegmented } from './rng-arcade/util.js';
import { createSfx } from './rng-arcade/sfx.js';

export const id = 'rng-arcade';
export const title = '乱数游艺厅';
export const status = 'available';

const ROUTE_PREFIX = '#tool/rng-arcade';

const ICONS = Object.freeze({
  'what-to-eat': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3.2" stroke="currentColor" stroke-width="1.6"/><path d="M8 8.5h8M8 12h8M8 15.5h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".45"/><circle cx="9" cy="8.5" r="1.6" fill="currentColor"/><path d="M13.4 12.2h3.2a1.6 1.6 0 0 1 0 3.2h-1.2l-1 1.4v-1.4h-1a1.6 1.6 0 0 1 0-3.2Z" fill="currentColor"/><path d="M13.5 15.8l1.5 1.6 2.4-2.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  'fate-wheel': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.2" stroke="currentColor" stroke-width="1.6"/><path d="M12 3.8v8.2M12 12l5.8 5.8M12 12 6.2 17.8M12 12l7.6-2.1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="m12 1.8 2 2.2h-4l2-2.2Z" fill="currentColor"/></svg>',
  'daily-fortune': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.2 14.4 8l5.2.7-3.8 3.7.9 5.3-4.7-2.5-4.7 2.5.9-5.3L4.4 8.7 9.6 8 12 3.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 8.8v4.4M12 15.6v.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  'neon-dice': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3.6" stroke="currentColor" stroke-width="1.6"/><circle cx="8.6" cy="8.6" r="1.25" fill="currentColor"/><circle cx="15.4" cy="8.6" r="1.25" fill="currentColor"/><circle cx="12" cy="12" r="1.25" fill="currentColor"/><circle cx="8.6" cy="15.4" r="1.25" fill="currentColor"/><circle cx="15.4" cy="15.4" r="1.25" fill="currentColor"/></svg>',
  'lucky-pick': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="9" r="5.2" stroke="currentColor" stroke-width="1.6"/><path d="M12 6.2v5.6M9.6 9h4.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M8.2 15.8h7.6l1.4 4.2H6.8l1.4-4.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  'team-shuffle': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="2.6" stroke="currentColor" stroke-width="1.6"/><circle cx="16.6" cy="8.6" r="2.2" stroke="currentColor" stroke-width="1.5"/><path d="M3.4 18.2c.5-2.8 2.2-4.3 4.6-4.3s4.1 1.5 4.6 4.3M13.8 17.6c.4-1.9 1.5-3 3.1-3 1.3 0 2.4.7 2.9 2.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M4 4.2h3.2l2.4 2.2M20 14.2h-3.2l-2.2-2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".55"/></svg>',
  'dark-kitchen': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 10.5h14v2.2a5.5 5.5 0 0 1-5.5 5.5h-3A5.5 5.5 0 0 1 5 12.7v-2.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M3.6 10.5h16.8M8.2 7.4c-.8-1.2.8-1.8 0-3.2M12 7.4c-.8-1.2.8-1.8 0-3.2M15.8 7.4c-.8-1.2.8-1.8 0-3.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9.4 14.8c.7.9 1.5 1.3 2.6 1.3s1.9-.4 2.6-1.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".55"/></svg>',
  'scratch-card': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.2" y="5" width="17.6" height="14" rx="3" stroke="currentColor" stroke-width="1.6"/><path d="M6 15.2c1.4-2.2 3.2-3.6 5.6-4.2M5.8 9.2h3.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="m14.2 9.4 1 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.5 2.1-.3 1-1.9Z" fill="currentColor" opacity=".8"/></svg>',
  'card-forge': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.2" y="4.2" width="17.6" height="15.6" rx="3" stroke="currentColor" stroke-width="1.6"/><circle cx="8.8" cy="10" r="2.1" stroke="currentColor" stroke-width="1.5"/><path d="M5.8 15.8c.4-1.7 1.5-2.6 3-2.6s2.6.9 3 2.6M13.6 9.2h4.4M13.6 12.4h3.2M13.6 15.6h2.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  'praise-roast': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 5.6h16v10.2h-7.4L8 19.4v-3.6H4V5.6Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 14.3c-2.2-1.5-3.4-2.7-3.4-4.2 0-1.2.9-2 2-2 .7 0 1.2.3 1.4.9.2-.6.7-.9 1.4-.9 1.1 0 2 .8 2 2 0 1.5-1.2 2.7-3.4 4.2Z" fill="currentColor" opacity=".82"/><path d="M18.2 3.2l.4 1.2 1.2.4-1.2.4-.4 1.2-.4-1.2-1.2-.4 1.2-.4.4-1.2Z" fill="currentColor"/></svg>',
  'energy-convert': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.4" y="6.6" width="17.2" height="10.8" rx="2.8" stroke="currentColor" stroke-width="1.6"/><path d="M20.6 10.2v3.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="m12.6 8.2-3 4.4h2.4l-.6 3.2 3-4.4h-2.4l.6-3.2Z" fill="currentColor" opacity=".86"/><path d="M5.8 12.2h1.6M7.4 10.6v3.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".55"/></svg>',
  'e-waste-id': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.2" y="5" width="17.6" height="14" rx="3" stroke="currentColor" stroke-width="1.6"/><circle cx="8.6" cy="10.2" r="2.1" stroke="currentColor" stroke-width="1.5"/><path d="M5.6 16c.4-1.6 1.4-2.5 3-2.5s2.6.9 3 2.5M13.8 9.2h4.2M13.8 12.2h3.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="m16.6 14.4 2 2m0-2-2 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".68"/></svg>',
  buzzword: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.4" y="4.2" width="17.2" height="11.2" rx="2.4" stroke="currentColor" stroke-width="1.6"/><path d="M12 15.4v3.2M8.4 20h7.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M6.8 12.4 9.4 9.8l2 1.8 3-3 2.6 2.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8" cy="7.4" r="1" fill="currentColor"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 12H6M11 6.5 5.5 12 11 17.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h13M13 6.5 18.5 12 13 17.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9.5v5h3.6l4.4 3.5V6L7.6 9.5H4z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.3a8 8 0 0 1 0 11.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9.5v5h3.6l4.4 3.5V6L7.6 9.5H4z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="m16 9.5 5 5M21 9.5l-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
});

const RNG_TOOL_ASSETS = Object.freeze({
  'what-to-eat': {
    icon: ICONS['what-to-eat'],
    style: './rng-arcade/what-to-eat.css',
    load: () => import('./rng-arcade/what-to-eat.js')
  },
  'fate-wheel': {
    icon: ICONS['fate-wheel'],
    style: './rng-arcade/fate-wheel.css',
    load: () => import('./rng-arcade/fate-wheel.js')
  },
  'daily-fortune': {
    icon: ICONS['daily-fortune'],
    style: './rng-arcade/daily-fortune.css',
    load: () => import('./rng-arcade/daily-fortune.js')
  },
  'neon-dice': {
    icon: ICONS['neon-dice'],
    style: './rng-arcade/neon-dice.css',
    load: () => import('./rng-arcade/neon-dice.js')
  },
  'lucky-pick': {
    icon: ICONS['lucky-pick'],
    style: './rng-arcade/lucky-pick.css',
    load: () => import('./rng-arcade/lucky-pick.js')
  },
  'team-shuffle': {
    icon: ICONS['team-shuffle'],
    style: './rng-arcade/team-shuffle.css',
    load: () => import('./rng-arcade/team-shuffle.js')
  },
  'dark-kitchen': {
    icon: ICONS['dark-kitchen'],
    style: './rng-arcade/dark-kitchen.css',
    load: () => import('./rng-arcade/dark-kitchen.js')
  },
  'scratch-card': {
    icon: ICONS['scratch-card'],
    style: './rng-arcade/scratch-card.css',
    load: () => import('./rng-arcade/scratch-card.js')
  },
  'card-forge': {
    icon: ICONS['card-forge'],
    style: './rng-arcade/card-forge.css',
    load: () => import('./rng-arcade/card-forge.js')
  },
  'praise-roast': {
    icon: ICONS['praise-roast'],
    style: './rng-arcade/praise-roast.css',
    load: () => import('./rng-arcade/praise-roast.js')
  },
  'energy-convert': {
    icon: ICONS['energy-convert'],
    style: './rng-arcade/energy-convert.css',
    load: () => import('./rng-arcade/energy-convert.js')
  },
  'e-waste-id': {
    icon: ICONS['e-waste-id'],
    style: './rng-arcade/e-waste-id.css',
    load: () => import('./rng-arcade/e-waste-id.js')
  },
  buzzword: {
    icon: ICONS.buzzword,
    style: './rng-arcade/buzzword.css',
    load: () => import('./rng-arcade/buzzword.js')
  }
});

const rngMetaIds = new Set(RNG_TOOLS.map((meta) => meta.id));
for (const toolId of Object.keys(RNG_TOOL_ASSETS)) {
  if (!rngMetaIds.has(toolId)) {
    throw new Error(`[LOOSECK] RNG tool assets "${toolId}" has no RNG_TOOLS metadata.`);
  }
}

export const RNG_ARCADE_TOOLS = Object.freeze(RNG_TOOLS.map((meta) => {
  const asset = RNG_TOOL_ASSETS[meta.id];
  if (!asset || !asset.icon || !asset.style || typeof asset.load !== 'function') {
    throw new Error(`[LOOSECK] RNG tool "${meta.id}" is missing RNG_TOOL_ASSETS (icon/style/load).`);
  }
  return Object.freeze({ ...meta, ...asset });
}));

const CATEGORY_LABELS = Object.freeze({
  all: '全部',
  food: '吃喝',
  decision: '决策',
  luck: '运气',
  create: '整活'
});

const TEMPLATE = `
  <section class="mod-rng-root" aria-label="乱数游艺厅">
    <header class="mod-rng-head">
      <div class="mod-rng-head__copy">
        <p class="mod-rng-kicker">RNG_ARCADE // RANDOM CABINETS · LOCAL ONLY</p>
        <p class="mod-rng-sub">${RNG_ARCADE_TOOLS.length} 台本地机台全部在本机运行，不联网、不上传；抽中什么纯属娱乐。</p>
      </div>
      <div class="mod-rng-head__meta">
        <span class="mod-rng-count">
          <i class="mod-rng-count__dot" aria-hidden="true"></i>
          <span>${RNG_ARCADE_TOOLS.length}</span> 台机台 · 本地运行
        </span>
        <button type="button" class="mod-rng-sound" data-rng-sound aria-pressed="true" aria-label="关闭游艺厅音效" title="关闭游艺厅音效">
          <span class="mod-rng-sound__icon" data-rng-sound-icon aria-hidden="true"></span>
          <span class="mod-rng-sound__label" data-rng-sound-label>音效 开</span>
        </button>
      </div>
    </header>

    <div class="mod-rng-wall" data-rng-wall>
      <div class="mod-rng-wall__bar">
        <div class="mod-rng-filters" role="group" aria-label="按分类筛选机台">
          <button type="button" class="mod-rng-filter" data-rng-filter="all" aria-pressed="true">全部</button>
          <button type="button" class="mod-rng-filter" data-rng-filter="food" aria-pressed="false">吃喝</button>
          <button type="button" class="mod-rng-filter" data-rng-filter="decision" aria-pressed="false">决策</button>
          <button type="button" class="mod-rng-filter" data-rng-filter="luck" aria-pressed="false">运气</button>
          <button type="button" class="mod-rng-filter" data-rng-filter="create" aria-pressed="false">整活</button>
        </div>
        <p class="mod-rng-wall__count" aria-live="polite"><span data-rng-count>${RNG_ARCADE_TOOLS.length}</span> / ${RNG_ARCADE_TOOLS.length} 台机台</p>
      </div>
      <div class="mod-rng-grid" data-rng-grid></div>
    </div>

    <section class="mod-rng-stage" data-rng-stage data-detail-scroll-target tabindex="-1" aria-label="机台舞台" hidden>
      <header class="mod-rng-stage__bar">
        <button type="button" class="mod-rng-back" data-rng-back>${ICONS.back}<span>返回机台墙</span></button>
        <div class="mod-rng-stage__heading">
          <span class="mod-rng-stage__icon" data-rng-stage-icon aria-hidden="true"></span>
          <div class="mod-rng-stage__copy">
            <h3 class="mod-rng-stage__title" data-rng-stage-title></h3>
            <span class="mod-rng-stage__code" data-rng-stage-code></span>
          </div>
        </div>
        <span class="mod-rng-badge" data-rng-stage-badge>LOCAL</span>
      </header>
      <p class="mod-rng-stage__desc" data-rng-stage-desc></p>
      <div class="mod-rng-host" data-rng-host></div>
    </section>
  </section>
`;

const pendingStyles = new Map();

function ensureToolStyle(href) {
  if (pendingStyles.has(href)) return pendingStyles.get(href);
  const promise = new Promise((resolve) => {
    if (document.querySelector(`link[data-rng-tool-style="${href}"]`)) {
      resolve();
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.rngToolStyle = href;
    link.onload = () => resolve();
    link.onerror = () => {
      console.warn(`[LOOSECK] Failed to load RNG tool stylesheet: ${href}`);
      resolve();
    };
    document.head.append(link);
  });
  pendingStyles.set(href, promise);
  return promise;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function mount(container, context = {}) {
  const requestedId = typeof context.subId === 'string' ? context.subId : null;
  container.innerHTML = TEMPLATE;

  const root = container.querySelector('.mod-rng-root');
  const wall = container.querySelector('[data-rng-wall]');
  const grid = container.querySelector('[data-rng-grid]');
  const countEl = container.querySelector('[data-rng-count]');
  const filterButtons = Array.from(container.querySelectorAll('[data-rng-filter]'));
  const stage = container.querySelector('[data-rng-stage]');
  const backButton = container.querySelector('[data-rng-back]');
  const stageIcon = container.querySelector('[data-rng-stage-icon]');
  const stageTitle = container.querySelector('[data-rng-stage-title]');
  const stageCode = container.querySelector('[data-rng-stage-code]');
  const stageBadge = container.querySelector('[data-rng-stage-badge]');
  const stageDesc = container.querySelector('[data-rng-stage-desc]');
  const host = container.querySelector('[data-rng-host]');
  const soundBtn = container.querySelector('[data-rng-sound]');
  const soundIcon = container.querySelector('[data-rng-sound-icon]');
  const soundLabel = container.querySelector('[data-rng-sound-label]');
  if (!root || !wall || !grid || !stage || !host) return () => {};

  const sfx = createSfx();
  const abort = new AbortController();
  const { signal } = abort;
  let disposed = false;
  let activeId = null;
  let activeCleanup = null;
  let activeProgress = null;
  let loadSeq = 0;
  let stageEnterTimer = 0;
  let wallReturnTimer = 0;
  let stageScrollRaf = 0;
  let wallScrollY = null;
  let stageScrollMode = 'smooth';

  const cardRefs = new Map();
  const state = { filter: 'all' };

  function syncSoundUi() {
    if (!soundBtn) return;
    const muted = sfx.isMuted();
    soundBtn.setAttribute('aria-pressed', String(!muted));
    soundBtn.classList.toggle('is-muted', muted);
    soundBtn.setAttribute('aria-label', muted ? '开启游艺厅音效' : '关闭游艺厅音效');
    soundBtn.title = muted ? '音效已关闭' : '音效已开启';
    if (soundIcon) soundIcon.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    if (soundLabel) soundLabel.textContent = muted ? '音效 关' : '音效 开';
  }

  syncSoundUi();

  soundBtn?.addEventListener('click', () => {
    const nextMuted = !sfx.isMuted();
    sfx.setMuted(nextMuted);
    syncSoundUi();
    if (!nextMuted) sfx.play('toggleOn');
  }, { signal });

  // First gesture inside the arcade unlocks Web Audio early; nothing is created
  // on mount or on deep-link load, so browsers never block or leak a context.
  root.addEventListener('pointerdown', () => sfx.unlock(), { capture: true, signal });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') sfx.unlock();
  }, { capture: true, signal });

  // Shared light UI tick for ordinary buttons; primary gameplay buttons and the
  // sound toggle play their own cues so nothing doubles up.
  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest('button');
    if (!button || button.disabled) return;
    if (button.matches('[data-rng-sound], [data-spin], [data-roll], [data-gen], [data-cook], [data-draw], [data-run], [data-sc-new], [data-sc-reveal], [data-sc-save], [data-sc-share], [data-cf-random], [data-cf-export], [data-cf-copy], [data-pr-mode], [data-pr-go], [data-pr-copy], [data-ec-go], [data-ec-export], [data-ec-copy], [data-et-template], [data-et-draw], [data-et-export], [data-et-copy], [data-bz-go], [data-bz-copy]')) return;
    if (button.matches('.mod-rng-cabinet')) {
      sfx.play('open');
      return;
    }
    if (button.matches('[data-rng-back]')) {
      sfx.play('back');
      return;
    }
    sfx.play('ui');
  }, { signal });

  const filterGroup = container.querySelector('.mod-rng-filters');
  const filterIndicator = bindSegmented(filterGroup, filterButtons, { signal });

  function getHeaderOffset() {
    const raw = window.getComputedStyle(document.documentElement).getPropertyValue('--header-offset');
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : 96;
  }

  function scrollWindowToY(y, behavior = 'smooth') {
    const top = Math.max(0, Math.round(y));
    if (behavior === 'instant' || prefersReducedMotion()) {
      const rootStyle = document.documentElement.style;
      const previous = rootStyle.scrollBehavior;
      rootStyle.scrollBehavior = 'auto';
      window.scrollTo(0, top);
      rootStyle.scrollBehavior = previous;
      return;
    }
    window.scrollTo({ top, behavior: 'smooth' });
  }

  function scrollStageIntoView(behavior = 'smooth') {
    if (stage.hidden) return;
    const top = stage.getBoundingClientRect().top + window.scrollY - getHeaderOffset();
    scrollWindowToY(top, behavior);
  }

  function queueStageScroll(behavior = 'smooth') {
    if (stageScrollRaf) window.cancelAnimationFrame(stageScrollRaf);
    // Wait two frames so the router's own scroll-to-top (deep links) and the
    // stage layout are both settled before we land on the cabinet.
    stageScrollRaf = window.requestAnimationFrame(() => {
      stageScrollRaf = window.requestAnimationFrame(() => {
        stageScrollRaf = 0;
        if (!disposed) scrollStageIntoView(behavior);
      });
    });
  }

  /* ---------------- Cabinet wall ---------------- */

  function renderCabinet(def, index) {
    const card = el('button', `mod-rng-cabinet${def.featured ? ' mod-rng-cabinet--featured' : ''}`);
    card.type = 'button';
    card.dataset.rngOpen = def.id;
    card.dataset.category = def.category || 'decision';
    card.setAttribute('aria-expanded', 'false');
    card.style.setProperty('--rng-card-index', String(index));

    const marquee = el('span', 'mod-rng-cabinet__marquee');
    const icon = el('span', 'mod-rng-cabinet__icon');
    icon.innerHTML = def.icon;
    icon.setAttribute('aria-hidden', 'true');
    const lights = el('span', 'mod-rng-cabinet__lights');
    lights.setAttribute('aria-hidden', 'true');
    lights.innerHTML = '<i></i><i></i><i></i><i></i><i></i>';
    const badge = el('span', 'mod-rng-badge', def.sourceBadge || 'LOCAL');
    marquee.append(icon, lights, badge);

    const body = el('span', 'mod-rng-cabinet__body');
    const titleLine = el('span', 'mod-rng-cabinet__title', def.title);
    const codeLine = el('span', 'mod-rng-cabinet__code', def.code);
    const summaryLine = el('span', 'mod-rng-cabinet__summary', def.summary);
    body.append(titleLine, codeLine, summaryLine);

    const foot = el('span', 'mod-rng-cabinet__foot');
    const category = el('span', 'mod-rng-cabinet__tag', CATEGORY_LABELS[def.category] || '随机');
    const cta = el('span', 'mod-rng-cabinet__cta');
    cta.innerHTML = `<span>投币开机</span>${ICONS.arrow}`;
    foot.append(category, cta);

    card.append(marquee, body, foot);
    card.addEventListener('click', () => openTool(def.id, { focus: true, origin: 'card' }), { signal });
    cardRefs.set(def.id, card);
    return card;
  }

  function renderGrid() {
    RNG_ARCADE_TOOLS.forEach((def, index) => {
      grid.append(renderCabinet(def, index));
    });
  }

  function applyFilter({ animate = true } = {}) {
    let visibleIndex = 0;
    cardRefs.forEach((card) => {
      const matched = state.filter === 'all' || card.dataset.category === state.filter;
      card.hidden = !matched;
      if (!matched) return;
      card.style.setProperty('--rng-card-index', String(visibleIndex));
      visibleIndex += 1;
    });
    if (countEl) countEl.textContent = String(visibleIndex);
    if (!animate || prefersReducedMotion()) return;
    cardRefs.forEach((card) => {
      if (card.hidden) return;
      card.style.animation = 'none';
      // Force a synchronous reflow so the entrance animation replays for the new result set.
      void card.offsetWidth;
      card.style.animation = '';
    });
  }

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const next = button.dataset.rngFilter || 'all';
      if (next === state.filter) return;
      state.filter = next;
      filterButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      filterIndicator?.move(true);
      applyFilter();
    }, { signal });
  });

  /* ---------------- Route & stage ---------------- */

  function getHashToolId() {
    const hash = window.location.hash;
    const prefix = `${ROUTE_PREFIX}/`;
    if (!hash.startsWith(prefix)) return null;
    return hash.slice(prefix.length) || null;
  }

  function isArcadeHash(hash = window.location.hash) {
    return hash === ROUTE_PREFIX || hash.startsWith(`${ROUTE_PREFIX}/`);
  }

  function syncRouteTool(toolId, { updateHistory = true } = {}) {
    const def = toolId ? RNG_ARCADE_TOOLS.find((item) => item.id === toolId) : null;
    const nextId = def ? def.id : null;
    const target = nextId ? `${ROUTE_PREFIX}/${nextId}` : ROUTE_PREFIX;
    if (updateHistory && isArcadeHash() && window.location.hash !== target) {
      try {
        window.history.replaceState(null, '', target);
      } catch {}
    }
    document.title = def ? `${def.title} · 乱数游艺厅 · looseck` : '乱数游艺厅 · looseck';
  }

  function setStageInfo(def) {
    if (stageIcon) stageIcon.innerHTML = def.icon;
    if (stageTitle) stageTitle.textContent = def.title;
    if (stageCode) stageCode.textContent = def.code;
    if (stageBadge) stageBadge.textContent = def.sourceBadge || 'LOCAL';
    if (stageDesc) stageDesc.textContent = def.desc;
  }

  function disposeActiveProgress() {
    if (!activeProgress) return;
    activeProgress.dispose();
    activeProgress = null;
  }

  function trackToolTask(promise, progress, kind) {
    return promise.then((result) => {
      progress?.mark(kind);
      return result;
    });
  }

  function teardownActiveTool() {
    loadSeq += 1;
    disposeActiveProgress();
    if (typeof activeCleanup === 'function') {
      try {
        activeCleanup();
      } catch (error) {
        console.warn('[LOOSECK] RNG tool cleanup failed:', error);
      }
    }
    activeCleanup = null;
    sfx.stopAll();
    host.dataset.state = '';
    host.replaceChildren();
  }

  function ensureToolLoaded(def, seq) {
    const progress = activeProgress;
    if (!progress) return;
    const styleHref = new URL(def.style, import.meta.url).href;
    const styleTask = trackToolTask(ensureToolStyle(styleHref), progress, 'style');
    const moduleTask = trackToolTask(def.load(), progress, 'script');
    Promise.all([styleTask, moduleTask])
      .then(async ([, module]) => {
        if (disposed || seq !== loadSeq) return;
        if (!module || typeof module.mount !== 'function') {
          throw new Error(`RNG tool "${def.id}" is missing mount(container).`);
        }
        progress.phase('mount');
        await yieldForMount();
        if (disposed || seq !== loadSeq) return;
        disposeActiveProgress();
        const cleanup = module.mount(host, { close: () => closeTool(), sfx });
        activeCleanup = typeof cleanup === 'function' ? cleanup : null;
        host.dataset.state = 'ready';
        // The mounted cabinet is taller than the loading panel; land on the
        // stage again now that the page can scroll far enough.
        queueStageScroll(stageScrollMode);
      })
      .catch((error) => {
        if (disposed || seq !== loadSeq) return;
        console.error(`[LOOSECK] Failed to mount RNG tool "${def.id}":`, error);
        progress.fail();
        disposeActiveProgress();
        host.dataset.state = 'error';
        host.innerHTML = '<p class="mod-rng-error" role="alert">这台机台没有接通成功，请返回机台墙后再试一次。</p>';
      });
  }

  function openTool(toolId, { focus = true, updateHistory = true, origin = 'route' } = {}) {
    const def = RNG_ARCADE_TOOLS.find((item) => item.id === toolId);
    if (!def) return;
    if (activeId === toolId && !stage.hidden) {
      if (focus) stage.focus({ preventScroll: true });
      return;
    }

    if (origin === 'card' && wallScrollY === null) wallScrollY = window.scrollY;
    teardownActiveTool();
    activeId = def.id;
    setStageInfo(def);

    wallReturnTimer && window.clearTimeout(wallReturnTimer);
    wall.hidden = true;
    stage.hidden = false;
    stage.classList.remove('is-entering');
    if (!prefersReducedMotion()) {
      // Re-trigger the one-shot stage entrance.
      void stage.offsetWidth;
      stage.classList.add('is-entering');
      stageEnterTimer && window.clearTimeout(stageEnterTimer);
      stageEnterTimer = window.setTimeout(() => {
        stageEnterTimer = 0;
        if (!disposed) stage.classList.remove('is-entering');
      }, MOTION.standard + 60);
    }

    cardRefs.forEach((card, key) => card.setAttribute('aria-expanded', String(key === def.id)));
    host.dataset.tool = def.id;
    host.dataset.state = 'loading';
    disposeActiveProgress();
    activeProgress = createLoadProgress(host, {
      variant: 'compact',
      code: 'RNG_CABINET',
      title: def.title
    });

    const seq = ++loadSeq;
    ensureToolLoaded(def, seq);
    syncRouteTool(def.id, { updateHistory });

    if (focus) stage.focus({ preventScroll: true });
    stageScrollMode = origin === 'route' ? 'instant' : 'smooth';
    queueStageScroll(stageScrollMode);
  }

  function closeTool({ focus = true, updateHistory = true } = {}) {
    if (!activeId) return;
    const previousId = activeId;
    activeId = null;
    if (stageScrollRaf) {
      window.cancelAnimationFrame(stageScrollRaf);
      stageScrollRaf = 0;
    }
    teardownActiveTool();

    stage.hidden = true;
    stage.classList.remove('is-entering');
    wall.hidden = false;
    cardRefs.forEach((card) => card.setAttribute('aria-expanded', 'false'));
    host.removeAttribute('data-tool');
    syncRouteTool(null, { updateHistory });

    wall.classList.remove('is-returning');
    if (!prefersReducedMotion()) {
      void wall.offsetWidth;
      wall.classList.add('is-returning');
      wallReturnTimer && window.clearTimeout(wallReturnTimer);
      wallReturnTimer = window.setTimeout(() => {
        wallReturnTimer = 0;
        if (!disposed) wall.classList.remove('is-returning');
      }, MOTION.standard + 60);
    }

    if (focus) {
      const card = cardRefs.get(previousId);
      if (card && !card.hidden) card.focus({ preventScroll: true });
    }
    if (wallScrollY !== null) {
      const restoreY = wallScrollY;
      wallScrollY = null;
      // Wait a frame so the wall is laid out again before gliding back.
      window.requestAnimationFrame(() => {
        if (!disposed) scrollWindowToY(restoreY, 'smooth');
      });
    }
  }

  backButton?.addEventListener('click', () => closeTool(), { signal });

  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && activeId) {
      event.preventDefault();
      closeTool();
    }
  }, { signal });

  renderGrid();

  if (requestedId) {
    if (RNG_ARCADE_TOOLS.some((item) => item.id === requestedId)) {
      openTool(requestedId, { focus: false, updateHistory: false, origin: 'route' });
    } else {
      if (isArcadeHash()) {
        try {
          window.history.replaceState(null, '', ROUTE_PREFIX);
        } catch {}
      }
      document.title = '乱数游艺厅 · looseck';
    }
  }

  return function cleanup() {
    if (disposed) return;
    disposed = true;
    loadSeq += 1;
    disposeActiveProgress();
    if (stageEnterTimer) window.clearTimeout(stageEnterTimer);
    if (wallReturnTimer) window.clearTimeout(wallReturnTimer);
    if (stageScrollRaf) window.cancelAnimationFrame(stageScrollRaf);
    stageEnterTimer = 0;
    wallReturnTimer = 0;
    stageScrollRaf = 0;
    activeId = null;
    try {
      if (typeof activeCleanup === 'function') activeCleanup();
    } catch {}
    activeCleanup = null;
    try {
      sfx.destroy();
    } catch {}
    abort.abort();
  };
}