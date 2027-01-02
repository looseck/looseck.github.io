/**
 * 游戏大厅 / 工具箱手机端「卡片 / 列表」视图回归。
 * 运行：node tests/portal-view.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'portal-view' });
let code = 1;

try {
  const { sleep, js, waitFor, check } = t;

  await t.setViewport(390, 844, { mobile: true });
  await t.goto('arcade', 400);
  await waitFor(`document.querySelectorAll('#game-list .module-card').length === 14`, 6000);

  const readState = (sectionView, listId) => js(`(() => {
    const section = document.querySelector('section[data-view="${sectionView}"]');
    const root = document.getElementById('${listId}');
    const sw = section.querySelector('.module-view-switch');
    const swRect = sw.getBoundingClientRect();
    const subtitle = section.querySelector('.view-subtitle').getBoundingClientRect();
    const rootRect = root.getBoundingClientRect();
    const rows = [...root.querySelectorAll('.module-card')].map((card) => {
      const r = card.getBoundingClientRect();
      const media = card.querySelector('.module-card__media');
      const mr = media ? media.getBoundingClientRect() : null;
      const summary = card.querySelector('.module-card__summary');
      const sr = summary.getBoundingClientRect();
      const tags = card.querySelector('.module-card__tags');
      const status = card.querySelector('.module-card__status');
      const arrow = card.querySelector('.module-card__arrow');
      const link = card.querySelector('a, .module-card__link');
      const cs = getComputedStyle(summary);
      return {
        h: +r.height.toFixed(1), w: +r.width.toFixed(1), top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1),
        left: +r.left.toFixed(1), right: +r.right.toFixed(1),
        media: mr ? { w: +mr.width.toFixed(1), h: +mr.height.toFixed(1), display: getComputedStyle(media).display } : null,
        summary: {
          display: cs.display, visibility: cs.visibility, clamp: cs.webkitLineClamp,
          h: +sr.height.toFixed(1), text: summary.textContent.trim(), overflow: cs.overflow
        },
        tagsDisplay: tags ? getComputedStyle(tags).display : null,
        statusDisplay: status ? getComputedStyle(status).display : null,
        arrowDisplay: arrow ? getComputedStyle(arrow).display : null,
        href: link?.getAttribute('href') || '',
        linkDisplay: link ? getComputedStyle(link).display : null,
        animationName: getComputedStyle(card).animationName
      };
    });
    const buttons = [...sw.querySelectorAll('.module-view-switch__btn')].map((b) => {
      const r = b.getBoundingClientRect();
      return {
        view: b.dataset.moduleView,
        kind: b.dataset.moduleViewKind,
        pressed: b.getAttribute('aria-pressed'),
        w: +r.width.toFixed(1), h: +r.height.toFixed(1),
        left: +r.left.toFixed(1), right: +r.right.toFixed(1)
      };
    });
    const rootCs = getComputedStyle(root);
    const ind = sw.querySelector('[data-module-view-indicator]');
    const indRect = ind ? ind.getBoundingClientRect() : null;
    const indCs = ind ? getComputedStyle(ind) : null;
    return {
      mode: root.getAttribute('data-view-mode'),
      sectionMode: section.dataset.catalogView,
      gridDisplay: rootCs.display,
      gap: rootCs.gap,
      root: { top: +rootRect.top.toFixed(1), bottom: +rootRect.bottom.toFixed(1), h: +rootRect.height.toFixed(1), w: +rootRect.width.toFixed(1), left: +rootRect.left.toFixed(1), right: +rootRect.right.toFixed(1) },
      switchDisplay: getComputedStyle(sw).display,
      switchRole: sw.getAttribute('role'),
      switchLabel: sw.getAttribute('aria-label'),
      switchRect: { w: +swRect.width.toFixed(1), h: +swRect.height.toFixed(1), left: +swRect.left.toFixed(1), right: +swRect.right.toFixed(1), top: +swRect.top.toFixed(1) },
      subtitle: { left: +subtitle.left.toFixed(1), right: +subtitle.right.toFixed(1), top: +subtitle.top.toFixed(1), bottom: +subtitle.bottom.toFixed(1) },
      buttons,
      indicator: ind ? {
        exists: true,
        ready: ind.classList.contains('is-ready'),
        instant: ind.classList.contains('is-instant'),
        opacity: +Number(indCs.opacity).toFixed(2),
        x: +indRect.left.toFixed(1), y: +indRect.top.toFixed(1),
        w: +indRect.width.toFixed(1), h: +indRect.height.toFixed(1),
        cx: +(indRect.left + indRect.width / 2).toFixed(1),
        cy: +(indRect.top + indRect.height / 2).toFixed(1),
        transitionDuration: indCs.transitionDuration
      } : null,
      rows,
      switching: root.classList.contains('is-view-switching'),
      settled: root.classList.contains('has-settled-view'),
      scrollW: document.documentElement.scrollWidth,
      bodyScrollW: document.body.scrollWidth,
      innerW: innerWidth,
      innerH: innerHeight,
      scrollH: document.documentElement.scrollHeight,
      scrollY: window.scrollY,
      stored: JSON.parse(localStorage.getItem('looseck-catalog-view-v1') || 'null')
    };
  })()`);

  // ---------- 390 默认卡片视图 ----------
  await sleep(280); // 等首屏滑块 220ms 淡入完成
  const card390 = await readState('arcade', 'game-list');
  check(
    '390 游戏大厅：默认卡片视图，切换器仅在手机显示、两个按钮 44px 高且文案与 ARIA 正确',
    card390.mode === 'card'
      && card390.switchDisplay !== 'none'
      && card390.switchRole === 'group'
      && card390.switchLabel === '游戏列表视图'
      && card390.buttons.length === 2
      && card390.buttons.every((b) => b.kind === 'game' && b.h >= 44)
      && card390.buttons[0].view === 'card' && card390.buttons[0].pressed === 'true'
      && card390.buttons[1].view === 'list' && card390.buttons[1].pressed === 'false',
    JSON.stringify({ mode: card390.mode, display: card390.switchDisplay, buttons: card390.buttons, role: card390.switchRole, label: card390.switchLabel })
  );
  check(
    '390 默认卡片布局保持原样：单列大卡、封面 + 两行摘要 + 标签 + 状态，无横向溢出',
    card390.gridDisplay === 'grid'
      && card390.rows.length === 14
      && card390.rows[0].h > 300
      && card390.rows[1].top > card390.rows[0].bottom
      && card390.rows.every((r) => r.summary.display !== 'none' && r.summary.clamp === '2' && r.tagsDisplay !== 'none' && r.media.display !== 'none')
      && card390.scrollW <= card390.innerW + 1
      && card390.bodyScrollW <= card390.innerW + 1,
    JSON.stringify({ grid: card390.gridDisplay, first: card390.rows[0], secondTop: card390.rows[1]?.top, scrollW: card390.scrollW })
  );

  // ---------- 390 共享滑块初始校准 ----------
  const cardBtnCx = card390.buttons[0].left + card390.buttons[0].w / 2;
  const listBtnCx = card390.buttons[1].left + card390.buttons[1].w / 2;
  check(
    '切换器共享滑块首屏只校准：单滑块对齐当前卡片按钮，宽高贴合、无按钮各自填充背景，时长使用 --motion-indicator 420ms',
    card390.indicator?.exists
      && card390.indicator.ready
      && card390.indicator.opacity >= 0.99
      && Math.abs(card390.indicator.cx - cardBtnCx) <= 1.5
      && Math.abs(card390.indicator.w - card390.buttons[0].w) <= 1.5
      && Math.abs(card390.indicator.h - card390.buttons[0].h) <= 1.5
      && card390.indicator.transitionDuration.includes('0.42s')
      && card390.buttons[0].pressed === 'true' && card390.buttons[1].pressed === 'false',
    JSON.stringify({ ind: card390.indicator, cardBtnCx, listBtnCx, buttons: card390.buttons })
  );

  // ---------- 真实触摸切到列表 ----------
  const listTap = await js(`(() => {
    const r = document.querySelector('.module-view-switch__btn[data-module-view-kind="game"][data-module-view="list"]').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  await t.tapPoint(listTap.x, listTap.y);
  await sleep(40);
  const switching = await readState('arcade', 'game-list');
  check(
    '切换瞬间：列表根节点进入 160ms 轻量入场，不重排为第二份 DOM',
    switching.mode === 'list' && switching.switching === true && switching.rows.length === 14
      && switching.rows.some((r) => r.animationName.includes('module-view-row-in')),
    JSON.stringify({ mode: switching.mode, switching: switching.switching, anim: switching.rows.map((r) => r.animationName) })
  );
  // 触摸点击的 click 事件相对 touchEnd 有少量调度延迟，错开再读滑块在途帧
  await sleep(90);
  const moving = await readState('arcade', 'game-list');
  check(
    '滑块在途：真实触摸切列表后约 130ms，滑块中心已离开卡片按钮并处于两按钮之间',
    moving.indicator?.exists
      && moving.indicator.ready
      && moving.indicator.opacity >= 0.99
      && moving.indicator.cx > cardBtnCx + 1
      && moving.indicator.cx < listBtnCx - 1,
    JSON.stringify({ ind: moving.indicator, cardBtnCx, listBtnCx })
  );

  await sleep(310);
  const list390 = await readState('arcade', 'game-list');
  const listLinks = list390.rows.map((r) => r.href);
  const listCardHeight = card390.root.h;
  check(
    '390 列表视图：同一批 14 个条目改为统一紧凑列表，整组摘要与链接完整保留',
    list390.mode === 'list'
      && list390.sectionMode === 'list'
      && list390.gridDisplay === 'flex'
      && list390.rows.length === 14
      && list390.rows.every((r) => r.h >= 76 && r.h <= 92 && r.media.w >= 70 && r.media.h >= 39 && r.media.display !== 'none')
      && listLinks.join(',') === '#game/snake,#game/number-merge,#game/freecell,#game/sudoku,#game/reflex-lab,#game/wuyiba,#game/cat-command,#game/toybox-blaster,#game/cyber-fishing,#game/void-gacha,#game/whale-eater,#game/brick-blocks,#game/tank-battle,#game/galaxian'
      && list390.switching === false,
    JSON.stringify({ mode: list390.mode, grid: list390.gridDisplay, rows: list390.rows.map((r) => ({ h: r.h, media: r.media, href: r.href })), links: listLinks })
  );
  check(
    '390 列表摘要保留：每条有标题 + 两行摘要截断，标签隐藏，状态与箭头可见且不挤出版面',
    list390.rows.every((r) => r.summary.display !== 'none'
      && r.summary.visibility !== 'hidden'
      && r.summary.text.length > 6
      && r.summary.clamp === '2'
      && r.summary.h >= 24 && r.summary.h <= 40
      && r.tagsDisplay === 'none'
      && r.statusDisplay !== 'none'
      && r.arrowDisplay !== 'none'
      && r.left >= -1 && r.right <= list390.innerW + 1),
    JSON.stringify(list390.rows.map((r) => ({ h: r.h, summary: r.summary, tags: r.tagsDisplay, status: r.statusDisplay, arrow: r.arrowDisplay })))
  );
  check(
    '390 列表密度：8 个游戏单列列表保持紧凑，高度约为卡片视图的 1/4 以内，可自然滚动到最后一条且无横向溢出',
    list390.root.top > list390.switchRect.top
      && list390.root.bottom <= list390.scrollH + 1
      && list390.root.h <= listCardHeight * 0.25
      && list390.scrollW <= list390.innerW + 1
      && list390.bodyScrollW <= list390.innerW + 1,
    JSON.stringify({ listTop: list390.root.top, listBottom: list390.root.bottom, innerH: list390.innerH, listH: list390.root.h, cardH: listCardHeight, scrollW: list390.scrollW })
  );
  check(
    '按钮状态与记忆：列表按钮 aria-pressed=true，localStorage 记住 game=list / tool=card，滚动位置留在原处',
    list390.buttons[0].pressed === 'false' && list390.buttons[1].pressed === 'true'
      && list390.stored?.game === 'list' && list390.stored?.tool === 'card'
      && list390.scrollY === 0
      && list390.subtitle.right <= list390.switchRect.left + 1,
    JSON.stringify({ buttons: list390.buttons, stored: list390.stored, scrollY: list390.scrollY, subtitle: list390.subtitle, switchRect: list390.switchRect })
  );

  check(
    '滑块落定与状态切换：约 420ms 对齐列表按钮，宽高贴合，临时切换类移除并进入落定态',
    list390.indicator?.exists
      && list390.indicator.ready
      && list390.indicator.opacity >= 0.99
      && Math.abs(list390.indicator.cx - listBtnCx) <= 1.5
      && Math.abs(list390.indicator.w - list390.buttons[1].w) <= 1.5
      && Math.abs(list390.indicator.h - list390.buttons[1].h) <= 1.5
      && list390.switching === false && list390.settled === true
      && list390.buttons[0].pressed === 'false' && list390.buttons[1].pressed === 'true',
    JSON.stringify({ ind: list390.indicator, listBtnCx, buttons: list390.buttons, switching: list390.switching, settled: list390.settled })
  );

  // ---------- 工具箱独立记忆 ----------
  await t.goto('tools', 350);
  await waitFor(`document.querySelectorAll('#tool-list .module-card').length === 7`, 6000);
  const toolsCard = await readState('tools', 'tool-list');
  check(
    '390 工具箱：游戏大厅切到列表不影响工具箱，初始仍是卡片视图，切换器 label 为工具列表视图',
    toolsCard.mode === 'card' && toolsCard.gridDisplay === 'grid'
      && toolsCard.rows.length === 7
      && toolsCard.switchLabel === '工具列表视图'
      && toolsCard.buttons.every((b) => b.kind === 'tool')
      && toolsCard.rows[0].h > 300,
    JSON.stringify({ mode: toolsCard.mode, grid: toolsCard.gridDisplay, rows: toolsCard.rows.length, label: toolsCard.switchLabel })
  );

  await js(`document.querySelector('.module-view-switch__btn[data-module-view-kind="tool"][data-module-view="list"]').click(); true`);
  await sleep(360);
  const toolsList = await readState('tools', 'tool-list');
  check(
    '390 工具箱列表：7 个工具紧凑排列、摘要保留两行、全部收进首屏且无溢出',
    toolsList.mode === 'list' && toolsList.gridDisplay === 'flex'
      && toolsList.rows.length === 7
      && toolsList.rows.every((r) => r.h >= 76 && r.h <= 92 && r.summary.display !== 'none' && r.summary.h <= 40 && r.tagsDisplay === 'none')
      && toolsList.root.bottom <= toolsList.innerH + 1
      && toolsList.scrollW <= toolsList.innerW + 1
      && toolsList.stored?.game === 'list' && toolsList.stored?.tool === 'list',
    JSON.stringify({ mode: toolsList.mode, rows: toolsList.rows.map((r) => ({ h: r.h, summaryH: r.summary.h, tags: r.tagsDisplay })), bottom: toolsList.root.bottom, scroll: toolsList.scrollW, stored: toolsList.stored })
  );

  // ---------- 重新进入 / 刷新后记忆生效 ----------
  await t.goto('arcade', 350);
  await waitFor(`document.querySelectorAll('#game-list .module-card').length === 14`, 6000);
  const arcadeAgain = await readState('arcade', 'game-list');
  await t.goto('tools', 350);
  await waitFor(`document.querySelectorAll('#tool-list .module-card').length === 7`, 6000);
  const toolsAgain = await readState('tools', 'tool-list');
  check(
    '刷新 / 重新进入后两个区块各自恢复列表视图，按钮选中态同步，滑块只校准不滑行',
    arcadeAgain.mode === 'list' && arcadeAgain.gridDisplay === 'flex'
      && arcadeAgain.buttons[1].pressed === 'true'
      && Math.abs(arcadeAgain.indicator.cx - (arcadeAgain.buttons[1].left + arcadeAgain.buttons[1].w / 2)) <= 1.5
      && toolsAgain.mode === 'list' && toolsAgain.gridDisplay === 'flex'
      && toolsAgain.buttons[1].pressed === 'true'
      && Math.abs(toolsAgain.indicator.cx - (toolsAgain.buttons[1].left + toolsAgain.buttons[1].w / 2)) <= 1.5,
    JSON.stringify({ arcade: { mode: arcadeAgain.mode, grid: arcadeAgain.gridDisplay, pressed: arcadeAgain.buttons.map((b) => b.pressed), ind: arcadeAgain.indicator }, tools: { mode: toolsAgain.mode, grid: toolsAgain.gridDisplay, pressed: toolsAgain.buttons.map((b) => b.pressed), ind: toolsAgain.indicator } })
  );

  // ---------- 再切回卡片：连续采样验证无二次入场闪烁 ----------
  await t.goto('arcade', 350);
  await waitFor(`document.querySelectorAll('#game-list .module-card').length === 14`, 6000);
  await sleep(280);
  const arcadeBeforeReturn = await readState('arcade', 'game-list');
  const returnListCx = arcadeBeforeReturn.buttons[1].left + arcadeBeforeReturn.buttons[1].w / 2;
  const returnCardCx = arcadeBeforeReturn.buttons[0].left + arcadeBeforeReturn.buttons[0].w / 2;
  const returnStart = await js(`(() => {
    const btn = document.querySelector('.module-view-switch__btn[data-module-view-kind="game"][data-module-view="card"]');
    const root = document.getElementById('game-list');
    const cards = [...root.querySelectorAll('.module-card')];
    const firstImg = cards[0].querySelector('.module-card__img');
    const firstFallback = cards[0].querySelector('.module-card__fallback');
    const listBorderColor = getComputedStyle(cards[0]).borderTopColor;
    const flushStates = [];
    const origOffset = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get() {
        if (this === root) {
          flushStates.push({
            cls: root.className,
            mode: root.dataset.viewMode,
            anim: cards.map((c) => getComputedStyle(c).animationName),
            opacity: cards.map((c) => +Number(getComputedStyle(c).opacity).toFixed(3)),
            imgOpacity: cards.map((c) => +Number(getComputedStyle(c.querySelector('.module-card__img')).opacity).toFixed(3)),
            imgLoaded: cards.map((c) => c.querySelector('.module-card__img').classList.contains('is-loaded'))
          });
        }
        return origOffset.get.call(this);
      }
    });
    window.__portalSamples = [];
    const started = performance.now();
    btn.click();
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', origOffset);
    const immediate = {
      cls: root.className,
      mode: root.dataset.viewMode,
      settled: root.classList.contains('has-settled-view'),
      switching: root.classList.contains('is-view-switching'),
      anim: cards.map((c) => getComputedStyle(c).animationName),
      imgFilter: getComputedStyle(firstImg).filter,
      glow: +Number(getComputedStyle(firstFallback, '::before').opacity).toFixed(2),
      borderColor: getComputedStyle(cards[0]).borderTopColor,
      shadow: getComputedStyle(cards[0]).boxShadow,
      transitionDuration: getComputedStyle(cards[0]).transitionDuration
    };
    const frame = () => {
      const now = performance.now() - started;
      window.__portalSamples.push({
        t: +now.toFixed(1),
        settled: root.classList.contains('has-settled-view'),
        switching: root.classList.contains('is-view-switching'),
        anim: cards.map((c) => getComputedStyle(c).animationName),
        opacity: cards.map((c) => +Number(getComputedStyle(c).opacity).toFixed(3)),
        imgOpacity: cards.map((c) => +Number(getComputedStyle(c.querySelector('.module-card__img')).opacity).toFixed(3)),
        imgLoaded: cards.every((c) => c.querySelector('.module-card__img').classList.contains('is-loaded')),
        imgFilter: getComputedStyle(firstImg).filter,
        glow: +Number(getComputedStyle(firstFallback, '::before').opacity).toFixed(2),
        borderColor: getComputedStyle(cards[0]).borderTopColor,
        shadow: getComputedStyle(cards[0]).boxShadow
      });
      if (now < 780) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    return {
      mode: root.getAttribute('data-view-mode'),
      grid: getComputedStyle(root).display,
      listBorderColor,
      flushStates,
      immediate
    };
  })()`);
  check(
    '切回卡片瞬间：视图立即恢复网格并进入 160ms 行入场，滑块开始反向滑行',
    returnStart.mode === 'card' && returnStart.grid === 'grid',
    JSON.stringify(returnStart)
  );
  await sleep(45);
  const returnMid = await readState('arcade', 'game-list');
  check(
    '滑块反向滑动：切回卡片约 45ms，滑块中心已离开列表按钮并位于返回卡片按钮途中',
    returnMid.mode === 'card'
      && returnMid.indicator?.exists && returnMid.indicator.ready
      && returnMid.indicator.cx < returnListCx - 1 && returnMid.indicator.cx > returnCardCx + 1,
    JSON.stringify({ ind: returnMid.indicator, returnListCx, returnCardCx, buttons: returnMid.buttons })
  );
  await sleep(760);
  const samples = await js(`window.__portalSamples`);
  const lateSamples = samples.filter((s) => s.t >= 330);
  const switchingSamples = samples.filter((s) => s.switching);
  const cardReturn = await readState('arcade', 'game-list');
  const returnLayer = await js(`(() => {
    const card = document.querySelector('#game-list .module-card');
    const img = card.querySelector('.module-card__img');
    const fallback = card.querySelector('.module-card__fallback');
    return {
      filter: getComputedStyle(img).filter,
      glow: +Number(getComputedStyle(fallback, '::before').opacity).toFixed(2),
      opacity: +Number(getComputedStyle(img).opacity).toFixed(3),
      borderColor: getComputedStyle(card).borderTopColor,
      shadow: getComputedStyle(card).boxShadow
    };
  })()`);
  const colorAlpha = (color) => {
    const nums = (color.match(/[\d.]+/g) || []).map(Number);
    return nums.length >= 4 ? nums[3] : 1;
  };
  const allAnimNames = [...new Set(samples.flatMap((s) => s.anim))];
  check(
    '列表切回卡片无二次闪烁：300ms 落定后所有卡片 animation-name 保持 none、opacity 稳定为 1，全程未重播 module-card-in',
    samples.length >= 15
      && lateSamples.length >= 15
      && samples.some((s) => s.anim.some((a) => a.includes('module-view-row-in')))
      && samples.every((s) => s.anim.every((a) => !a.includes('module-card-in')))
      && lateSamples.every((s) => s.settled && !s.switching && s.anim.every((a) => a === 'none') && s.opacity.every((o) => o >= 0.99))
      && cardReturn.mode === 'card' && cardReturn.gridDisplay === 'grid' && cardReturn.settled === true && cardReturn.switching === false,
    JSON.stringify({ count: samples.length, lateCount: lateSamples.length, first: samples[0], last: samples.at(-1), anims: allAnimNames, lateMinOpacity: Math.max(...lateSamples.map((s) => Math.min(...s.opacity))), settled: cardReturn.settled })
  );
  check(
    '列表切回卡片强制重排不回落基础动画：重排时卡片 animation none / opacity 1，切换期关闭封面滤镜与回退光晕，落定后恢复',
    returnStart.flushStates.length >= 1
      && returnStart.flushStates.every((s) => s.mode === 'card' && s.anim.every((a) => a === 'none')
        && s.opacity.every((o) => o >= 0.99) && s.imgOpacity.every((o) => o >= 0.99) && s.imgLoaded.every(Boolean))
      && returnStart.immediate.cls.includes('is-view-switching') && !returnStart.immediate.settled
      && returnStart.immediate.anim.every((a) => a.includes('module-view-row-in'))
      && returnStart.immediate.imgFilter === 'none' && returnStart.immediate.glow === 0
      && switchingSamples.length >= 2
      && switchingSamples.every((s) => s.imgFilter === 'none' && s.glow === 0
        && s.imgOpacity.every((o) => o >= 0.99) && s.imgLoaded)
      && returnLayer.filter !== 'none' && returnLayer.glow >= 0.2 && returnLayer.opacity >= 0.99,
    JSON.stringify({ flush: returnStart.flushStates, immediate: returnStart.immediate, swFirst: switchingSamples[0], swLast: switchingSamples.at(-1), late: lateSamples.at(-1), returnLayer })
  );
  check(
    '列表切回卡片边框不经过近白 currentColor：列表态透明、切换首帧与全程直接为最终半透明暗边，阴影同步为最终值',
    returnStart.listBorderColor === 'rgba(0, 0, 0, 0)'
      && returnStart.immediate.borderColor === returnLayer.borderColor
      && returnStart.immediate.shadow === returnLayer.shadow
      && returnStart.immediate.transitionDuration === '0s'
      && colorAlpha(returnLayer.borderColor) > 0 && colorAlpha(returnLayer.borderColor) <= 0.15
      && switchingSamples.length >= 2
      && switchingSamples.every((s) => s.borderColor === returnLayer.borderColor && s.shadow === returnLayer.shadow),
    JSON.stringify({ listBorderColor: returnStart.listBorderColor, immediate: returnStart.immediate, returnLayer, swFirst: switchingSamples[0], swLast: switchingSamples.at(-1) })
  );
  check(
    '切回卡片落定：滑块对齐卡片按钮，宽高贴合，根节点保留落定态',
    cardReturn.indicator?.exists && cardReturn.indicator.ready && cardReturn.indicator.opacity >= 0.99
      && Math.abs(cardReturn.indicator.cx - returnCardCx) <= 1.5
      && Math.abs(cardReturn.indicator.w - cardReturn.buttons[0].w) <= 1.5
      && Math.abs(cardReturn.indicator.h - cardReturn.buttons[0].h) <= 1.5,
    JSON.stringify({ ind: cardReturn.indicator, returnCardCx, buttons: cardReturn.buttons })
  );

  // ---------- 重新进入路由：落定态由路由重置，首次卡片入场恢复 ----------
  await t.goto('arcade', 350);
  await waitFor(`document.querySelectorAll('#game-list .module-card').length === 14`, 6000);
  const backCard = await readState('arcade', 'game-list');
  check(
    '从列表切回卡片：恢复原单列卡片与标签，记忆更新为 game=card 且工具仍是 list；重新进入路由清除落定态',
    backCard.mode === 'card' && backCard.gridDisplay === 'grid'
      && backCard.rows[0].h > 300
      && backCard.rows.every((r) => r.tagsDisplay !== 'none' && r.summary.clamp === '2')
      && backCard.stored?.game === 'card' && backCard.stored?.tool === 'list'
      && backCard.settled === false,
    JSON.stringify({ mode: backCard.mode, grid: backCard.gridDisplay, firstH: backCard.rows[0]?.h, stored: backCard.stored, settled: backCard.settled })
  );

  // ---------- 切回列表用于多视口检查 ----------
  await js(`document.querySelector('.module-view-switch__btn[data-module-view-kind="game"][data-module-view="list"]').click(); true`);
  await sleep(340);

  // 380 × 682
  await t.setViewport(380, 682, { mobile: true });
  await t.goto('arcade', 350);
  await waitFor(`document.querySelectorAll('#game-list .module-card').length === 14`, 6000);
  const list380 = await readState('arcade', 'game-list');
  check(
    '380×682 小米 17 视口：列表 8 个游戏保留双行摘要，首屏可见 5 条并自然滚动到最后 1 条，无横向溢出',
    list380.mode === 'list' && list380.gridDisplay === 'flex'
      && list380.rows.every((r) => r.h >= 76 && r.h <= 92 && r.summary.display !== 'none' && r.summary.h <= 40)
      && list380.rows[4].top < list380.innerH
      && list380.root.bottom <= list380.scrollH + 1
      && list380.scrollW <= list380.innerW + 1,
    JSON.stringify({ bottom: list380.root.bottom, innerH: list380.innerH, scrollH: list380.scrollH, heights: list380.rows.map((r) => r.h), scrollW: list380.scrollW })
  );

  // 320 × 568
  await t.setViewport(320, 568, { mobile: true });
  await t.goto('arcade', 350);
  await waitFor(`document.querySelectorAll('#game-list .module-card').length === 14`, 6000);
  const list320 = await readState('arcade', 'game-list');
  check(
    '320×568 窄屏：切换器与副标题不重叠，按钮仍 ≥44px 高，列表条目缩窄后摘要仍保留且不溢出',
    list320.mode === 'list' && list320.gridDisplay === 'flex'
      && list320.buttons.every((b) => b.h >= 44 && b.left >= -1 && b.right <= list320.innerW + 1)
      && list320.subtitle.right <= list320.switchRect.left + 1
      && list320.rows.every((r) => r.h >= 72 && r.h <= 92 && r.left >= -1 && r.right <= list320.innerW + 1 && r.summary.display !== 'none' && r.summary.h <= 38)
      && list320.scrollW <= list320.innerW + 1
      && list320.bodyScrollW <= list320.innerW + 1,
    JSON.stringify({ buttons: list320.buttons, subtitle: list320.subtitle, sw: list320.switchRect, rows: list320.rows.map((r) => ({ h: r.h, left: r.left, right: r.right, summaryH: r.summary.h })), scrollW: list320.scrollW })
  );

  // 844 × 390 横屏：不套用手机列表
  await t.setViewport(844, 390, { mobile: true });
  await t.goto('arcade', 350);
  await waitFor(`document.querySelectorAll('#game-list .module-card').length === 14`, 6000);
  await sleep(420);
  const landscape = await readState('arcade', 'game-list');
  check(
    '844×390 手机横屏：切换器隐藏、保持桌面卡片网格，不套用单列列表',
    landscape.switchDisplay === 'none'
      && landscape.gridDisplay === 'grid'
      && landscape.rows[0].h > 300
      && landscape.rows[0].top === landscape.rows[1].top
      && landscape.scrollW <= landscape.innerW + 1,
    JSON.stringify({ switch: landscape.switchDisplay, grid: landscape.gridDisplay, firstH: landscape.rows[0].h, tops: landscape.rows.map((r) => r.top), scrollW: landscape.scrollW })
  );

  // 1280 桌面：即使本地记的是 list，视觉上仍保持卡片网格
  await t.setViewport(1280, 900, { mobile: false });
  await t.goto('arcade', 350);
  await waitFor(`document.querySelectorAll('#game-list .module-card').length === 14`, 6000);
  await sleep(820);
  await waitFor(`document.getAnimations().every((a) => a.playState !== 'running')`, 4000);
  await sleep(120);
  const desktop = await readState('arcade', 'game-list');
  check(
    '1280 桌面端完全不受影响：切换器隐藏，持久化的 list 偏好不改变桌面卡片网格（14 张按 4 列排布）',
    desktop.switchDisplay === 'none'
      && desktop.gridDisplay === 'grid'
      && desktop.mode === 'list'
      && desktop.rows.length === 14
      && desktop.rows[0].h > 300 && desktop.rows[0].h < 520
      && desktop.rows.slice(0, 4).every((r) => Math.abs(r.top - desktop.rows[0].top) <= 1.2)
      && desktop.rows.slice(4, 8).every((r) => r.top > desktop.rows[0].bottom && Math.abs(r.top - desktop.rows[4].top) <= 1.2)
      && desktop.rows.every((r) => r.w < 400)
      && desktop.scrollW <= desktop.innerW + 1,
    JSON.stringify({ switch: desktop.switchDisplay, grid: desktop.gridDisplay, mode: desktop.mode, h: desktop.rows[0]?.h, tops: desktop.rows.map((r) => r.top), widths: desktop.rows.map((r) => r.w), scrollW: desktop.scrollW })
  );

  // ---------- 减弱动效 ----------
  await t.setViewport(390, 844, { mobile: true });
  await t.setReducedMotion(true);
  await t.goto('arcade', 350);
  await waitFor(`document.querySelectorAll('#game-list .module-card').length === 14`, 6000);
  await js(`document.querySelector('.module-view-switch__btn[data-module-view-kind="game"][data-module-view="card"]').click(); true`);
  await sleep(35);
  const reduced = await readState('arcade', 'game-list');
  check(
    '减弱动效：切换布局不播放入场动画，布局立即生效，滑块 35ms 内直接落位无过渡',
    reduced.mode === 'card' && reduced.gridDisplay === 'grid'
      && reduced.rows.every((r) => r.animationName === 'none')
      && reduced.indicator?.ready
      && parseFloat(reduced.indicator.transitionDuration) <= 0.001
      && Math.abs(reduced.indicator.cx - (reduced.buttons[0].left + reduced.buttons[0].w / 2)) <= 1.5,
    JSON.stringify({ mode: reduced.mode, anim: reduced.rows.map((r) => r.animationName), ind: reduced.indicator, buttons: reduced.buttons })
  );
  await t.setReducedMotion(false);

  // ---------- 手机列表视图打开抽屉：面板全程不透明、常驻独立合成层 ----------
  await t.setViewport(380, 682, { mobile: true });
  for (const item of [
    { route: 'arcade', label: '游戏大厅' },
    { route: 'tools', label: '工具箱' }
  ]) {
    await js(`localStorage.setItem('looseck-catalog-view-v1', JSON.stringify({ game: 'list', tool: 'list' })); true`);
    await t.goto(item.route, 420);
    await waitFor(`document.querySelector('[data-view="${item.route}"] .module-grid')?.dataset.viewMode === 'list'`, 6000);
    await sleep(320);
    const drawerProbe = await js(`new Promise((resolve) => {
      const trigger = document.querySelector('.mobile-nav-trigger');
      const layer = document.querySelector('[data-mobile-nav-layer]');
      const drawer = document.querySelector('[data-mobile-nav-drawer]');
      const samples = [];
      trigger.click();
      const start = performance.now();
      const sample = () => {
        const r = drawer.getBoundingClientRect();
        const dcs = getComputedStyle(drawer);
        const lcs = getComputedStyle(layer);
        const visible = r.right > 1 && r.left < innerWidth - 1;
        // 滑动途中只采样已经进入视口的抽屉区域，避免取到视口外的负坐标。
        const sampleX = Math.min(Math.max(r.left + r.width / 2, 2), innerWidth - 2);
        const points = [
          [sampleX, r.top + 80],
          [sampleX, r.top + r.height / 2],
          [sampleX, r.bottom - 60]
        ];
        const topMost = visible ? points.map(([x, y]) => {
          const el = document.elementFromPoint(x, y);
          return {
            inDrawer: Boolean(el && el.closest('[data-mobile-nav-drawer]')),
            inPage: Boolean(el && el.closest('.site-main')),
            tag: el?.tagName || null
          };
        }) : [];
        samples.push({
          t: Math.round(performance.now() - start),
          open: layer.classList.contains('is-open'),
          visible,
          opacity: +Number(dcs.opacity).toFixed(2),
          transform: dcs.transform,
          willChange: dcs.willChange,
          transitionProperty: dcs.transitionProperty,
          backgroundImage: dcs.backgroundImage,
          backgroundColor: dcs.backgroundColor,
          layerIsolation: lcs.isolation,
          layerContain: lcs.contain,
          layerTransform: lcs.transform,
          topMost
        });
        if (performance.now() - start < 360) requestAnimationFrame(sample);
        else resolve({
          samples,
          opened: layer.classList.contains('is-open') && !layer.hidden,
          rect: { left: +r.left.toFixed(1), right: +r.right.toFixed(1), width: +r.width.toFixed(1) }
        });
      };
      requestAnimationFrame(sample);
    })`);

    const visibleSamples = drawerProbe.samples.filter((s) => s.open && s.visible);
    const settled = drawerProbe.samples.at(-1);
    check(
      `380×682 ${item.label}列表视图：抽屉全程不透明、图层常驻合成层，滑动结束后采样点均由抽屉覆盖`,
      drawerProbe.opened
        && drawerProbe.samples.length >= 10
        && visibleSamples.length >= 4
        && drawerProbe.samples.every((s) => s.opacity >= 0.99)
        && settled.transitionProperty === 'transform'
        && settled.willChange.includes('transform')
        && settled.transform !== 'none'
        && settled.layerIsolation === 'isolate'
        && ['content', 'layout paint style', 'paint'].some((value) => settled.layerContain.includes(value))
        && settled.layerTransform !== 'none'
        && settled.backgroundColor === 'rgb(5, 8, 15)'
        && !settled.backgroundImage.includes('0.995')
        && visibleSamples.every((s) => s.topMost.length === 3 && s.topMost.every((p) => p.inDrawer && !p.inPage)),
      JSON.stringify({
        count: drawerProbe.samples.length,
        visibleCount: visibleSamples.length,
        first: drawerProbe.samples[0],
        firstVisible: visibleSamples[0],
        last: settled,
        opened: drawerProbe.opened,
        rect: drawerProbe.rect
      })
    );

    await js(`document.querySelector('[data-mobile-nav-close]')?.click(); true`);
    await sleep(260);
  }

  check('浏览器端无控制台 / 运行时错误', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
  code = t.finish();
} finally {
  await t.close();
}

process.exitCode = code;
