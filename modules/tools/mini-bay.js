/* --------------------------------------------------------------------------
   Module: mini-bay (小工具舱)
   A single-page bay for small, local-only tools. Each mini tool is a card
   mounted directly inside this page; no third-level route is introduced.
   To add a tool: create modules/tools/mini-bay/<id>.js + .css and append one
   entry to MINI_TOOLS below.
   -------------------------------------------------------------------------- */

export const id = 'mini-bay';
export const title = '小工具舱';
export const status = 'available';

const ICONS = Object.freeze({
  filter: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 5h16l-6.2 7.2V19l-3.6 1.8v-8.6L4 5z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M15.5 15.5l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z" fill="currentColor" opacity=".8"/></svg>',
  whale: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3.2 13.6c1.2-3.4 4.2-5.4 7.8-5.4 3 0 5.3 1.3 6.6 3.6.8-1 1.9-1.7 3.4-2.2-.1 1.7-.7 3.2-1.8 4.3.9.7 1.6 1.6 2 2.7-1.8.2-3.3-.2-4.5-1.2-1.6 1.5-3.8 2.4-6.6 2.4-3.8 0-6.5-1.7-7.6-4.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="9.2" cy="11.7" r=".9" fill="currentColor"/><path d="M4.9 9.7c.4-1.4.5-2.5.2-3.6M7.3 8.8c.7-1.1 1-2 .9-3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
});

const MINI_TOOLS = Object.freeze([
  {
    id: 'text-cleaner',
    title: '文本净化器',
    code: 'TEXT_PURIFIER.EXE',
    desc: '把链接、长段落、聊天记录和日志洗干净：清掉隐藏字符与追踪参数，合并乱换行，按需补中英空格、遮挡隐私信息。',
    icon: ICONS.filter,
    style: './mini-bay/text-cleaner.css',
    wide: true,
    load: () => import('./mini-bay/text-cleaner.js')
  },
  {
    id: 'whale-talk',
    title: '鲸语鲸言',
    code: 'WHALE_TALK.EXE',
    desc: '把普通文字翻译成由「大、肥、鱼、～」组成的鲸语密文，也能从任意鲸语密文自动识别词表还原原文；支持自定义 4 个单字符密语词。',
    icon: ICONS.whale,
    style: './mini-bay/whale-talk.css',
    wide: true,
    load: () => import('./mini-bay/whale-talk.js')
  }
]);

const TEMPLATE = `
  <section class="mod-mini-bay-root" aria-label="小工具舱">
    <header class="mod-mini-bay-head">
      <p class="mod-mini-bay-kicker">MINI_TOOL_BAY // LOCAL_ONLY</p>
      <span class="mod-mini-bay-count">
        <i class="mod-mini-bay-count__dot" aria-hidden="true"></i>
        <span data-mini-bay-count>${MINI_TOOLS.length}</span> 件工具 · 本地运行
      </span>
    </header>
    <div class="mod-mini-bay-grid" data-mini-bay-grid></div>
  </section>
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
    // Cached sheets can finish before listeners are attached.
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

function renderCard(def, index) {
  const card = document.createElement('article');
  card.className = `mod-mini-card${def.wide ? ' mod-mini-card--wide' : ''}`;
  card.id = `mini-tool-${def.id}`;
  card.dataset.miniTool = def.id;
  card.dataset.state = 'loading';
  card.style.setProperty('--mini-card-index', String(index));
  card.innerHTML = `
    <header class="mod-mini-card__head">
      <span class="mod-mini-card__icon" aria-hidden="true">${def.icon}</span>
      <div class="mod-mini-card__heading">
        <h3 class="mod-mini-card__title">${def.title}</h3>
        <p class="mod-mini-card__code">${def.code}</p>
      </div>
      <span class="mod-mini-card__local" title="所有处理都在当前浏览器本地完成">LOCAL</span>
    </header>
    <p class="mod-mini-card__desc">${def.desc}</p>
    <div class="mod-mini-card__body" data-mini-tool-mount>
      <p class="mod-mini-card__loading" role="status">正在装配小工具…</p>
    </div>
  `;
  return card;
}

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const grid = container.querySelector('[data-mini-bay-grid]');
  const cleanups = [];
  const abort = new AbortController();
  let disposed = false;

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    abort.abort();
    while (cleanups.length) {
      const fn = cleanups.pop();
      try {
        fn();
      } catch (error) {
        console.error('[LOOSECK] 小工具清理失败：', error);
      }
    }
  };

  if (!grid) return cleanup;

  MINI_TOOLS.forEach((def, index) => {
    const card = renderCard(def, index);
    grid.append(card);
    const body = card.querySelector('[data-mini-tool-mount]');
    const styleHref = new URL(def.style, import.meta.url).href;

    Promise.all([ensureMiniStyle(styleHref), def.load()])
      .then(([, module]) => {
        if (disposed) return;
        if (!module || typeof module.mount !== 'function') {
          throw new Error(`Mini tool "${def.id}" is missing mount(container).`);
        }
        body.replaceChildren();
        const toolCleanup = module.mount(body);
        if (disposed) {
          if (typeof toolCleanup === 'function') toolCleanup();
          return;
        }
        if (typeof toolCleanup === 'function') cleanups.push(toolCleanup);
        card.dataset.state = 'ready';
      })
      .catch((error) => {
        if (disposed) return;
        console.error(`[LOOSECK] Failed to mount mini tool "${def.id}":`, error);
        card.dataset.state = 'error';
        body.innerHTML = '<p class="mod-mini-card__error" role="alert">这张小工具卡片没有装配成功，请刷新页面或稍后再试。</p>';
      });
  });

  return cleanup;
}