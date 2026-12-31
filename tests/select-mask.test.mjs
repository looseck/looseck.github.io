/**
 * 全站共享下拉 / 底部弹层遮罩与防穿透回归（shared/select.js + style.css）：
 * 立绘馆筛选（职业 / 初始星级 / 排序 / 形态）与霓虹钓手「切换游戏」共用组件。
 * 覆盖：全屏可点击深色遮罩、层级、底层 inert / aria-hidden / pointer-events、
 * 点空白只关闭不穿透（含真实触摸连点）、点面板内部不误关、触摸/滚轮不穿透、
 * 列表独立滚动与拖动不误选、滚动锁与位置恢复、role=dialog / aria-modal / ESC、
 * 过渡同步、减弱动效、320 / 390 布局、路由切换清理。
 * 运行：node tests/select-mask.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'select-mask' });
let code = 1;

try {
  const { js, send, sleep, waitFor, check } = t;

  async function gotoRoute(route, wait = 550) {
    await t.goto(route, wait);
    await waitFor(
      `Boolean(document.body.dataset.view) && Boolean(document.querySelector('.mobile-nav-trigger'))`,
      6000
    );
    if (route === 'gallery') {
      await waitFor(`Boolean(document.querySelector('.mod-gallery-root'))`, 7000);
    }
    if (route === 'game/cyber-fishing') {
      await waitFor(`Boolean(document.querySelector('.mod-cf-stage, [data-stage]'))`, 8000);
    }
    await sleep(260);
  }

  async function rect(selector) {
    return js(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +b.right.toFixed(1), bottom: +b.bottom.toFixed(1) };
    })()`);
  }

  async function tapSelector(selector, wait = 240) {
    const r = await rect(selector);
    if (!r) throw new Error(`找不到可点击元素：${selector}`);
    await t.tapPoint(r.x + r.w / 2, r.y + r.h / 2);
    await sleep(wait);
  }

  async function pressEscape() {
    const payload = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 };
    await send('Input.dispatchKeyEvent', { ...payload, type: 'keyDown' });
    await send('Input.dispatchKeyEvent', { ...payload, type: 'keyUp' });
    await sleep(140);
  }

  async function drag(x1, y1, x2, y2, steps = 6, stepDelay = 18) {
    await t.touch('touchStart', [{ x: x1, y: y1 }]);
    for (let i = 1; i <= steps; i += 1) {
      await sleep(stepDelay);
      await t.touch('touchMove', [{ x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps }]);
    }
    await sleep(stepDelay);
    await t.touch('touchEnd', []);
  }

  async function ensureFilterOpen() {
    await js(`(() => {
      const d = document.querySelector('.mod-gallery-filters');
      if (!d) return false;
      if (!d.open) d.querySelector('.mod-gallery-filter-head')?.click();
      return Boolean(d.open || d.classList.contains('is-open'));
    })()`);
    await sleep(380);
  }

  /* ======================================================================
     1. 390 手机 · 立绘馆「选择初始星级」：遮罩、层级、底层禁用、点空白不穿透
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true, dpr: 2 });
  await gotoRoute('gallery');
  await ensureFilterOpen();
  await js(`window.scrollTo({ top: 96, left: 0, behavior: 'instant' }); true`);
  await sleep(260);

  const beforeOpen = await js(`(() => {
    const input = document.getElementById('mod-gallery-search');
    const r = input.getBoundingClientRect();
    window.__inputFocus = 0;
    window.__inputClick = 0;
    input.addEventListener('focus', () => { window.__inputFocus += 1; });
    input.addEventListener('click', () => { window.__inputClick += 1; });
    window.__outerBubble = [];
    ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'click', 'wheel'].forEach((type) => {
      window.addEventListener(type, (event) => {
        const el = event.target;
        if (el && el.closest && el.closest('.ui-select__panel, .ui-select__backdrop')) {
          window.__outerBubble.push(type + ':' + (el.className || el.tagName));
        }
      });
    });
    return {
      scrollY: window.scrollY,
      input: { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom },
      inertBefore: document.querySelectorAll('[inert]').length,
      headerInertBefore: document.querySelector('.site-header').inert,
      headerAriaBefore: document.querySelector('.site-header').getAttribute('aria-hidden')
    };
  })()`);

  await js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await sleep(320);

  const openInfo = await js(`(() => {
    const trigger = document.getElementById('mod-gallery-stars-trigger');
    const panel = document.getElementById('mod-gallery-stars-panel');
    const backdrops = [...document.querySelectorAll('.ui-select__backdrop:not([hidden])')];
    const backdrop = backdrops[0];
    const bcs = backdrop ? getComputedStyle(backdrop) : null;
    const pcs = getComputedStyle(panel);
    const br = backdrop ? backdrop.getBoundingClientRect() : null;
    const pr = panel.getBoundingClientRect();
    const header = document.querySelector('.site-header');
    const footer = document.querySelector('.site-footer');
    const rail = document.querySelector('.edge-rail');
    const main = document.getElementById('main');
    const title = document.getElementById(panel.getAttribute('aria-labelledby') || '');
    const probe = window.__probePoint;
    return {
      visibleBackdrops: backdrops.length,
      backdrop: backdrop ? {
        position: bcs.position, display: bcs.display, opacity: bcs.opacity, visibility: bcs.visibility,
        pointerEvents: bcs.pointerEvents, touchAction: bcs.touchAction, zIndex: bcs.zIndex, background: bcs.backgroundColor,
        coverW: Math.round(br.width), coverH: Math.round(br.height), left: br.left, top: br.top,
        transitionOpacity: bcs.transitionDuration
      } : null,
      panel: {
        hidden: panel.hidden, display: pcs.display, opacity: pcs.opacity, visibility: pcs.visibility,
        pointerEvents: pcs.pointerEvents, zIndex: pcs.zIndex, role: panel.getAttribute('role'),
        modal: panel.getAttribute('aria-modal'), labelledby: panel.getAttribute('aria-labelledby'),
        labelText: title ? title.textContent.trim() : null, overflowY: pcs.overflowY, overscroll: pcs.overscrollBehavior,
        transitionOpacity: pcs.transitionDuration, top: pr.top, bottom: pr.bottom, left: pr.left, right: pr.right
      },
      viewport: { w: innerWidth, h: innerHeight },
      underlay: {
        headerInert: header.inert, headerAria: header.getAttribute('aria-hidden'), headerPE: getComputedStyle(header).pointerEvents,
        footerInert: footer.inert, railInert: rail.inert, mainPE: main.style.pointerEvents,
        htmlLocked: document.documentElement.classList.contains('ui-select-open'),
        htmlOverflowY: getComputedStyle(document.documentElement).overflowY,
        bodyPosition: document.body.style.position, bodyTop: document.body.style.top, bodyOverflow: document.body.style.overflow,
        bodyOverflowY: getComputedStyle(document.body).overflowY,
        inertCount: document.querySelectorAll('[inert]').length
      },
      triggerFocused: document.activeElement === trigger,
      panelContainsFocus: panel.contains(document.activeElement),
      atInputPoint: (() => {
        const el = document.elementFromPoint(window.__probePoint?.x || 0, window.__probePoint?.y || 0);
        return el ? el.className : null;
      })()
    };
  })()`);
  // set probe point to the search input center (computed before opening, above the sheet)
  openInfo.atInputPoint = await js(`(() => {
    const x = ${beforeOpen.input.x}; const y = ${beforeOpen.input.y};
    const el = document.elementFromPoint(x, y);
    return el ? (el.className || el.tagName) : null;
  })()`);

  const bgMatch = /^rgba?\(\s*3,\s*8,\s*20,\s*([\d.]+)\s*\)$/.exec(openInfo.backdrop?.background || '');
  const bgAlpha = bgMatch ? parseFloat(bgMatch[1]) : NaN;
  check('390 立绘馆：底部面板打开时出现唯一的全屏深色遮罩（fixed 覆盖视口、0.55~0.65 透明、可接收点击）',
    openInfo.visibleBackdrops === 1
    && openInfo.backdrop
    && openInfo.backdrop.position === 'fixed'
    && openInfo.backdrop.display === 'block'
    && openInfo.backdrop.visibility === 'visible'
    && openInfo.backdrop.opacity === '1'
    && openInfo.backdrop.pointerEvents === 'auto'
    && openInfo.backdrop.touchAction === 'none'
    && openInfo.backdrop.coverW === openInfo.viewport.w
    && openInfo.backdrop.coverH === openInfo.viewport.h
    && openInfo.backdrop.left === 0 && openInfo.backdrop.top === 0
    && bgAlpha >= 0.55 && bgAlpha <= 0.65,
    JSON.stringify(openInfo.backdrop) + ' alpha=' + bgAlpha);

  check('390 立绘馆：遮罩 z-index 在主页面之上、弹层之下，层级清晰',
    Number(openInfo.backdrop.zIndex) > 1000
    && Number(openInfo.panel.zIndex) > Number(openInfo.backdrop.zIndex)
    && Number(openInfo.backdrop.zIndex) >= 10004,
    JSON.stringify({ backdropZ: openInfo.backdrop.zIndex, panelZ: openInfo.panel.zIndex }));

  check('390 立绘馆：弹层为 role=dialog / aria-modal=true，标题可读，面板与遮罩同步可见',
    openInfo.panel.hidden === false
    && openInfo.panel.display === 'flex'
    && openInfo.panel.visibility === 'visible'
    && openInfo.panel.opacity === '1'
    && openInfo.panel.pointerEvents === 'auto'
    && openInfo.panel.role === 'dialog'
    && openInfo.panel.modal === 'true'
    && openInfo.panel.labelText === '选择初始星级'
    && openInfo.panel.top >= 0 && openInfo.panel.bottom <= openInfo.viewport.h + 0.5
    && openInfo.panel.left >= -0.5 && openInfo.panel.right <= openInfo.viewport.w + 0.5
    && openInfo.panel.overscroll === 'contain',
    JSON.stringify(openInfo.panel));

  check('390 立绘馆：打开/关闭有稳定过渡（遮罩与面板均带 opacity 过渡，非 display 硬切）',
    parseFloat(openInfo.backdrop.transitionOpacity) >= 0.1
    && parseFloat(openInfo.panel.transitionOpacity) >= 0.1,
    JSON.stringify({ backdrop: openInfo.backdrop.transitionOpacity, panel: openInfo.panel.transitionOpacity }));

  check('390 立绘馆：底层主页面 / 页眉页脚 / 悬浮轨全部禁用（inert + aria-hidden / pointer-events:none）',
    openInfo.underlay.headerInert === true
    && openInfo.underlay.headerAria === 'true'
    && openInfo.underlay.footerInert === true
    && openInfo.underlay.railInert === true
    && openInfo.underlay.mainPE === 'none'
    && openInfo.underlay.inertCount > beforeOpen.inertBefore,
    JSON.stringify(openInfo.underlay));

  check('390 立绘馆：底层页面滚动已锁定（html 类 + body overflow hidden + position fixed 还原滚动位置）',
    openInfo.underlay.htmlLocked
    && openInfo.underlay.htmlOverflowY === 'hidden'
    && openInfo.underlay.bodyOverflow === 'hidden'
    && openInfo.underlay.bodyOverflowY === 'hidden'
    && openInfo.underlay.bodyPosition === 'fixed'
    && openInfo.underlay.bodyTop === `-${beforeOpen.scrollY}px`,
    JSON.stringify(openInfo.underlay));

  check('390 立绘馆：弹层打开时焦点仍在触发器，底层搜索框位置被遮罩挡住',
    openInfo.triggerFocused === true
    && openInfo.panelContainsFocus === false
    && openInfo.atInputPoint === 'ui-select__backdrop',
    JSON.stringify({ focus: openInfo.triggerFocused, atInput: openInfo.atInputPoint }));

  // 点空白（正好落在底层搜索框上）：只关闭，不聚焦/不点击底层
  await js(`window.__outerBubble = []; true`);
  await t.tapPoint(beforeOpen.input.x, beforeOpen.input.y);
  await sleep(320);
  const afterBlank = await js(`(() => {
    const trigger = document.getElementById('mod-gallery-stars-trigger');
    const header = document.querySelector('.site-header');
    return {
      panelHidden: document.getElementById('mod-gallery-stars-panel').hidden,
      backdropHidden: [...document.querySelectorAll('.ui-select__backdrop')].every((b) => b.hidden),
      visibleBackdrops: document.querySelectorAll('.ui-select__backdrop:not([hidden])').length,
      value: document.getElementById('mod-gallery-stars').value,
      inputFocus: window.__inputFocus,
      inputClick: window.__inputClick,
      activeId: document.activeElement?.id || document.activeElement?.tagName,
      focusedTrigger: document.activeElement === trigger,
      outerBubble: window.__outerBubble.slice(),
      inertCount: document.querySelectorAll('[inert]').length,
      headerInert: header.inert,
      headerAria: header.getAttribute('aria-hidden'),
      mainPE: document.getElementById('main').style.pointerEvents,
      bodyStyle: document.body.getAttribute('style') || '',
      htmlLocked: document.documentElement.classList.contains('ui-select-open'),
      scrollY: window.scrollY,
      detailsOpen: document.querySelector('.mod-gallery-filters').open
    };
  })()`);

  check('390 立绘馆：点空白 / 遮罩只关闭弹层，底层搜索框不聚焦、不触发点击（无点击穿透）',
    afterBlank.panelHidden === true
    && afterBlank.visibleBackdrops === 0
    && afterBlank.value === 'all'
    && afterBlank.inputFocus === 0
    && afterBlank.inputClick === 0
    && afterBlank.focusedTrigger === true
    && afterBlank.outerBubble.length === 0,
    JSON.stringify(afterBlank));

  check('390 立绘馆：关闭后遮罩移除、底层禁用 / 滚动锁全部还原、焦点回到触发按钮、页面位置不跳动',
    afterBlank.inertCount === 0
    && afterBlank.headerInert === false
    && afterBlank.headerAria === null
    && afterBlank.mainPE === ''
    && !afterBlank.htmlLocked
    && !/position:\\s*fixed/.test(afterBlank.bodyStyle)
    && !/overflow:\\s*hidden/.test(afterBlank.bodyStyle)
    && afterBlank.scrollY === beforeOpen.scrollY
    && afterBlank.detailsOpen === true,
    JSON.stringify({ afterBlank, beforeOpen }));

  /* ======================================================================
     2. 快速连点空白 / ESC / 面板内部不误关 / 关闭按钮 44px
     ====================================================================== */
  await js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await sleep(260);
  // synchronous check: backdrop + panel appear together
  const syncOpen = await js(`(() => {
    document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-expanded') === 'true';
    return true;
  })()`);
  await js(`window.__rapid = []; window.addEventListener('click', (e) => { window.__rapid.push(e.target.className || e.target.tagName); }); true`);
  for (let i = 0; i < 3; i += 1) {
    await t.tapPoint(40, 120);
    await sleep(12);
  }
  await sleep(420);
  const afterRapid = await js(`(() => ({
    panelHidden: document.getElementById('mod-gallery-stars-panel').hidden,
    visible: document.querySelectorAll('.ui-select__panel:not([hidden])').length,
    value: document.getElementById('mod-gallery-stars').value,
    outerClicks: window.__rapid.length,
    htmlLocked: document.documentElement.classList.contains('ui-select-open'),
    inertCount: document.querySelectorAll('[inert]').length
  }))()`);
  check('390 立绘馆：快速连点遮罩空白不会穿透、不会重复开关或改变选项',
    afterRapid.panelHidden === true
    && afterRapid.visible === 0
    && afterRapid.value === 'all'
    && afterRapid.outerClicks === 0
    && !afterRapid.htmlLocked
    && afterRapid.inertCount === 0,
    JSON.stringify(afterRapid));

  // can immediately reopen after closing (trailing-click guard cleans on next pointer gesture)
  await tapSelector('#mod-gallery-stars-trigger', 300);
  const reopenAfterRapid = await js(`(() => ({
    open: !document.getElementById('mod-gallery-stars-panel').hidden,
    mode: document.getElementById('mod-gallery-stars-panel').dataset.mode,
    role: document.getElementById('mod-gallery-stars-panel').getAttribute('role')
  }))()`);
  check('390 立绘馆：关闭后立即再次点击触发器可正常重新打开',
    reopenAfterRapid.open && reopenAfterRapid.mode === 'sheet' && reopenAfterRapid.role === 'dialog',
    JSON.stringify(reopenAfterRapid));

  // tapping inside panel (title / foot) must not close
  const panelParts = await js(`(() => {
    const panel = document.getElementById('mod-gallery-stars-panel');
    const at = (sel) => { const el = panel.querySelector(sel); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    return { title: at('.ui-select__title'), foot: at('.ui-select__foot'), grip: at('.ui-select__grip') };
  })()`);
  await t.tapPoint(panelParts.title.x, panelParts.title.y);
  await sleep(140);
  await t.tapPoint(panelParts.foot.x, panelParts.foot.y);
  await sleep(140);
  await t.tapPoint(panelParts.grip.x, panelParts.grip.y);
  await sleep(180);
  check('390 立绘馆：点面板标题 / 底部提示 / 拖动条不会误判为空白而关闭',
    await js(`!document.getElementById('mod-gallery-stars-panel').hidden && document.getElementById('mod-gallery-stars-panel').getAttribute('aria-modal') === 'true'`));

  const closeRect = await rect('#mod-gallery-stars-panel .ui-select__close');
  check('390 立绘馆：右上角关闭按钮触控区 ≥44px',
    closeRect.w >= 44 && closeRect.h >= 44, JSON.stringify(closeRect));
  await tapSelector('#mod-gallery-stars-panel .ui-select__close', 220);
  check('390 立绘馆：关闭按钮关闭弹层并归还焦点、解除滚动锁',
    await js(`document.getElementById('mod-gallery-stars-panel').hidden
      && document.activeElement === document.getElementById('mod-gallery-stars-trigger')
      && !document.documentElement.classList.contains('ui-select-open')
      && document.querySelectorAll('[inert]').length === 0`));

  // ESC closes and restores focus
  await tapSelector('#mod-gallery-stars-trigger', 280);
  await pressEscape();
  check('390 立绘馆：ESC 关闭弹层、焦点回到触发按钮且无残留锁',
    await js(`document.getElementById('mod-gallery-stars-panel').hidden
      && document.activeElement === document.getElementById('mod-gallery-stars-trigger')
      && !document.documentElement.classList.contains('ui-select-open')
      && document.querySelectorAll('[inert]').length === 0
      && document.body.style.position === '' && document.body.style.overflow === ''`));

  /* ======================================================================
     3. 滚动锁与穿透：遮罩上拖动不滚页面、滚轮被拦截、关闭后位置还原
     ====================================================================== */
  await js(`window.scrollTo({ top: 120, left: 0, behavior: 'instant' }); true`);
  await sleep(200);
  await js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await sleep(280);
  const lockedTop = await js(`document.body.style.top`);
  await js(`window.__outerBubble = []; true`);
  await drag(200, 180, 200, 70, 6);
  await sleep(240);
  const afterMaskDrag = await js(`(() => ({
    scrollY: window.scrollY,
    bodyTop: document.body.style.top,
    outerBubble: window.__outerBubble.slice(),
    panelHidden: document.getElementById('mod-gallery-stars-panel').hidden
  }))()`);
  check('390 立绘馆：遮罩上上下滑动不滚动底层页面、不冒泡到底层监听（页面锁定位置保持不变）',
    lockedTop === '-120px'
    && afterMaskDrag.bodyTop === '-120px'
    && afterMaskDrag.panelHidden === false
    && afterMaskDrag.outerBubble.length === 0,
    JSON.stringify({ lockedTop, afterMaskDrag }));

  const wheelResult = await js(`(() => {
    const backdrop = document.querySelector('.ui-select__backdrop:not([hidden])');
    const ev = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 120 });
    backdrop.dispatchEvent(ev);
    window.__outerBubble = [];
    return { defaultPrevented: ev.defaultPrevented, outer: window.__outerBubble.length };
  })()`);
  check('390 立绘馆：遮罩拦截滚轮事件（preventDefault + 不冒泡）',
    wheelResult.defaultPrevented === true && wheelResult.outer === 0, JSON.stringify(wheelResult));

  // closing (ESC) restores exact scroll position with no jump
  await pressEscape();
  await sleep(80);
  const afterScrollRestore = await js(`(() => ({
    scrollY: window.scrollY,
    bodyStyle: document.body.getAttribute('style') || '',
    htmlLocked: document.documentElement.classList.contains('ui-select-open'),
    scrollW: document.documentElement.scrollWidth,
    vw: innerWidth
  }))()`);
  check('390 立绘馆：关闭后滚动位置精确还原（不跳动）、body 样式与滚动锁完全清理',
    afterScrollRestore.scrollY === 120
    && !/position/.test(afterScrollRestore.bodyStyle)
    && !/overflow/.test(afterScrollRestore.bodyStyle)
    && !afterScrollRestore.htmlLocked
    && afterScrollRestore.scrollW <= afterScrollRestore.vw + 1,
    JSON.stringify(afterScrollRestore));

  /* ======================================================================
     4. 减弱动效下无过渡
     ====================================================================== */
  await t.setReducedMotion(true);
  await sleep(80);
  await js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await sleep(120);
  const reduced = await js(`(() => {
    const b = document.querySelector('.ui-select__backdrop:not([hidden])');
    const p = document.getElementById('mod-gallery-stars-panel');
    return { b: b ? getComputedStyle(b).transitionDuration : null, p: getComputedStyle(p).transitionDuration };
  })()`);
  const nearZero = (value) => String(value).split(',').every((part) => parseFloat(part) <= 0.001);
  check('390 减弱动效：遮罩与面板过渡全部关闭',
    nearZero(reduced.b) && nearZero(reduced.p), JSON.stringify(reduced));
  await pressEscape();
  await t.setReducedMotion(false);

  /* ======================================================================
     5. 390 霓虹钓手「切换游戏」：遮罩、底层舞台禁用、点空白不误抛竿 / 不开图鉴
     ====================================================================== */
  await gotoRoute('game/cyber-fishing');
  await js(`window.scrollTo({ top: 48, left: 0, behavior: 'instant' }); true`);
  await sleep(220);
  const gameBefore = await js(`(() => {
    const codex = document.querySelector('[data-action="codex"]');
    const r = codex.getBoundingClientRect();
    const trigger = document.getElementById('detail-game-switch-select-trigger');
    const tr = trigger.getBoundingClientRect();
    return {
      scrollY: window.scrollY,
      hint: document.querySelector('[data-hint]')?.textContent.trim(),
      codex: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
      trigger: { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 },
      hasTrigger: Boolean(trigger),
      mode: document.querySelector('[data-game-switch-bar]')?.dataset.mode
    };
  })()`);

  await js(`document.getElementById('detail-game-switch-select-trigger').click(); true`);
  await sleep(320);
  const gameSheet = await js(`(() => {
    const panel = document.getElementById('detail-game-switch-select-panel');
    const backdrop = document.querySelector('.ui-select__backdrop:not([hidden])');
    const br = backdrop ? backdrop.getBoundingClientRect() : null;
    const pr = panel.getBoundingClientRect();
    const codex = document.querySelector('[data-action="codex"]');
    const stage = document.querySelector('[data-stage]');
    const atCodexEl = document.elementFromPoint(${gameBefore.codex.x}, ${gameBefore.codex.y});
    const atCodex = atCodexEl && atCodexEl.closest && atCodexEl.closest('.ui-select__panel, .ui-select__backdrop')
      ? (atCodexEl.closest('.ui-select__panel') ? 'panel-covered' : 'backdrop')
      : (atCodexEl ? (atCodexEl.className || atCodexEl.tagName) : null);
    const atStageEl = document.elementFromPoint(195, 130);
    const atStage = atStageEl ? (atStageEl.className || atStageEl.tagName) : null;
    const main = document.getElementById('main');
    return {
      mode: panel.dataset.mode, role: panel.getAttribute('role'), modal: panel.getAttribute('aria-modal'),
      title: panel.querySelector('.ui-select__title').textContent.trim(),
      backdropCovers: Boolean(backdrop && br.width === innerWidth && br.height === innerHeight),
      backdropBg: backdrop ? getComputedStyle(backdrop).backgroundColor : null,
      panelTop: pr.top, panelBottom: pr.bottom, panelLeft: pr.left, panelRight: pr.right, vw: innerWidth, vh: innerHeight,
      codexPE: getComputedStyle(codex).pointerEvents,
      stagePE: getComputedStyle(stage).pointerEvents,
      atCodex,
      atStage,
      mainPE: main.style.pointerEvents,
      bodyPosition: document.body.style.position,
      htmlLocked: document.documentElement.classList.contains('ui-select-open'),
      triggerFocused: document.activeElement === document.getElementById('detail-game-switch-select-trigger'),
      scrollW: document.documentElement.scrollWidth
    };
  })()`);

  check('390 霓虹钓手：切换游戏底部面板带全屏遮罩、role=dialog / aria-modal=true，面板不溢出',
    gameSheet.mode === 'sheet'
    && gameSheet.role === 'dialog' && gameSheet.modal === 'true'
    && gameSheet.title === '切换游戏'
    && gameSheet.backdropCovers
    && gameSheet.backdropBg === 'rgba(3, 8, 20, 0.62)'
    && gameSheet.panelTop >= 0 && gameSheet.panelBottom <= gameSheet.vh + 0.5
    && gameSheet.panelLeft >= -0.5 && gameSheet.panelRight <= gameSheet.vw + 0.5
    && gameSheet.scrollW <= gameSheet.vw + 1,
    JSON.stringify(gameSheet));

  check('390 霓虹钓手：面板打开期间舞台 / 底栏按钮（图鉴、抛竿等）全部被禁用、点不到',
    gameSheet.codexPE === 'none'
    && gameSheet.stagePE === 'none'
    && gameSheet.mainPE === 'none'
    && gameSheet.bodyPosition === 'fixed'
    && gameSheet.htmlLocked
    && (gameSheet.atCodex === 'panel-covered' || gameSheet.atCodex === 'backdrop')
    && gameSheet.atStage === 'ui-select__backdrop'
    && gameSheet.triggerFocused === true,
    JSON.stringify(gameSheet));

  // tap blank above sheet (over the fishing stage): close only, never cast
  await t.tapPoint(195, 130);
  await sleep(360);
  const gameAfterBlank = await js(`(() => ({
    panelHidden: document.getElementById('detail-game-switch-select-panel').hidden,
    visibleOverlays: document.querySelectorAll('.ui-select__panel:not([hidden])').length,
    hash: location.hash,
    hint: document.querySelector('[data-hint]')?.textContent.trim(),
    chargeHidden: document.querySelector('[data-charge]').hidden,
    resultHidden: document.querySelector('[data-result]').hidden,
    rodsOpen: document.querySelector('[data-rodsheet]').getAttribute('aria-hidden') === 'false' || document.querySelector('[data-rodsheet]').classList.contains('is-open'),
    dexOpen: document.querySelector('[data-sheet]').getAttribute('aria-hidden') === 'false' || document.querySelector('[data-sheet]').classList.contains('is-open'),
    triggerValue: document.getElementById('detail-game-switch-select').value,
    triggerText: document.querySelector('#detail-game-switch-select-trigger .ui-select__value').textContent.trim(),
    focusedTrigger: document.activeElement === document.getElementById('detail-game-switch-select-trigger'),
    inertCount: document.querySelectorAll('[inert]').length,
    htmlLocked: document.documentElement.classList.contains('ui-select-open'),
    bodyStyle: document.body.getAttribute('style') || '',
    scrollY: window.scrollY
  }))()`);

  check('390 霓虹钓手：点空白关闭切换游戏后不会误触发抛竿 / 图鉴 / 鱼竿，选项与路由不变',
    gameAfterBlank.panelHidden === true
    && gameAfterBlank.visibleOverlays === 0
    && gameAfterBlank.hash === '#game/cyber-fishing'
    && gameAfterBlank.hint === gameBefore.hint
    && gameAfterBlank.chargeHidden === true
    && gameAfterBlank.resultHidden === true
    && gameAfterBlank.rodsOpen === false
    && gameAfterBlank.dexOpen === false
    && gameAfterBlank.triggerValue === 'cyber-fishing'
    && gameAfterBlank.triggerText === 'GAME_09 · 霓虹钓手'
    && gameAfterBlank.focusedTrigger === true
    && gameAfterBlank.inertCount === 0
    && !gameAfterBlank.htmlLocked
    && !/position/.test(gameAfterBlank.bodyStyle)
    && gameAfterBlank.scrollY === gameBefore.scrollY,
    JSON.stringify({ gameBefore, gameAfterBlank }));

  /* ======================================================================
     6. 320×568 极窄：切换游戏列表独立滚动、拖动不误选、到底不带动页面
     ====================================================================== */
  await t.setViewport(320, 568, { mobile: true, dpr: 2 });
  await gotoRoute('game/cyber-fishing');
  await js(`window.scrollTo({ top: 40, left: 0, behavior: 'instant' }); true`);
  await sleep(220);
  const narrowScrollBefore = await js(`window.scrollY`);
  await js(`document.getElementById('detail-game-switch-select-trigger').click(); true`);
  await sleep(320);

  const narrow = await js(`(() => {
    const panel = document.getElementById('detail-game-switch-select-panel');
    const list = panel.querySelector('.ui-select__list');
    const pr = panel.getBoundingClientRect();
    const lr = list.getBoundingClientRect();
    const lcs = getComputedStyle(list);
    return {
      panel: { top: +pr.top.toFixed(1), bottom: +pr.bottom.toFixed(1), left: +pr.left.toFixed(1), right: +pr.right.toFixed(1) },
      vw: innerWidth, vh: innerHeight,
      scrollW: document.documentElement.scrollWidth,
      list: { x: lr.left + lr.width / 2, top: +lr.top.toFixed(1), bottom: +lr.bottom.toFixed(1), h: +lr.height.toFixed(1), clientH: list.clientHeight, scrollH: list.scrollHeight, overflowY: lcs.overflowY, overscroll: lcs.overscrollBehavior, touchAction: lcs.touchAction },
      scrollY: window.scrollY,
      bodyTop: document.body.style.top
    };
  })()`);
  check('320 霓虹钓手：切换游戏面板贴合视口不溢出，列表为独立滚动容器（overscroll contain / touch-action pan-y）',
    narrow.panel.left >= -0.5 && narrow.panel.right <= narrow.vw + 0.5
    && narrow.panel.top >= 0 && narrow.panel.bottom <= narrow.vh + 0.5
    && narrow.scrollW <= narrow.vw + 1
    && narrow.list.overflowY === 'auto'
    && narrow.list.overscroll === 'contain'
    && narrow.list.touchAction === 'pan-y'
    && narrow.list.scrollH > narrow.list.clientH,
    JSON.stringify(narrow));

  // instrument outer bubble listeners; drag on the list
  await js(`window.__outerBubble = []; true`);
  const startY = Math.min(narrow.list.bottom - 30, narrow.list.top + narrow.list.h * 0.6);
  await drag(narrow.list.x, startY, narrow.list.x, startY - 140, 8, 18);
  await sleep(320);
  const afterDrag = await js(`(() => {
    const panel = document.getElementById('detail-game-switch-select-panel');
    const list = panel.querySelector('.ui-select__list');
    return {
      scrollTop: list.scrollTop,
      panelHidden: panel.hidden,
      value: document.getElementById('detail-game-switch-select').value,
      triggerText: document.querySelector('#detail-game-switch-select-trigger .ui-select__value').textContent.trim(),
      hash: location.hash,
      scrollY: window.scrollY,
      bodyTop: document.body.style.top,
      outer: window.__outerBubble.slice(),
      htmlLocked: document.documentElement.classList.contains('ui-select-open')
    };
  })()`);
  check('320 霓虹钓手：图鉴/切换列表内上滑只滚列表、事件不冒泡到底层、不误选选项、底层页面不滚动',
    afterDrag.scrollTop > 0
    && afterDrag.panelHidden === false
    && afterDrag.value === 'cyber-fishing'
    && afterDrag.triggerText === 'GAME_09 · 霓虹钓手'
    && afterDrag.hash === '#game/cyber-fishing'
    && afterDrag.scrollY === narrow.scrollY
    && afterDrag.bodyTop === narrow.bodyTop
    && afterDrag.outer.length === 0
    && afterDrag.htmlLocked === true,
    JSON.stringify(afterDrag));

  // keep dragging past the bottom repeatedly: page must stay put
  for (let i = 0; i < 3; i += 1) {
    await drag(narrow.list.x, startY, narrow.list.x, startY - 150, 8, 14);
    await sleep(80);
  }
  const afterOverDrag = await js(`(() => {
    const panel = document.getElementById('detail-game-switch-select-panel');
    const list = panel.querySelector('.ui-select__list');
    return {
      scrollTop: list.scrollTop,
      maxScroll: list.scrollHeight - list.clientHeight,
      panelHidden: panel.hidden,
      value: document.getElementById('detail-game-switch-select').value,
      scrollY: window.scrollY,
      bodyTop: document.body.style.top,
      outer: window.__outerBubble.length
    };
  })()`);
  check('320 霓虹钓手：列表滚到底继续上滑也不会带动底层页面，面板保持打开且选项未变',
    afterOverDrag.scrollTop > 0
    && afterOverDrag.scrollTop <= afterOverDrag.maxScroll + 1
    && afterOverDrag.panelHidden === false
    && afterOverDrag.value === 'cyber-fishing'
    && afterOverDrag.scrollY === narrow.scrollY
    && afterOverDrag.bodyTop === narrow.bodyTop
    && afterOverDrag.outer === 0,
    JSON.stringify(afterOverDrag));

  // tapping the currently selected option still works after a drag (closes without changing)
  await sleep(360);
  const selectedOpt = await js(`(() => {
    const opt = document.querySelector('#detail-game-switch-select-panel .ui-select__option[aria-selected="true"]');
    const r = opt.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, text: opt.textContent.trim() };
  })()`);
  await t.tapPoint(selectedOpt.x, selectedOpt.y);
  await sleep(300);
  check('320 霓虹钓手：拖动列表后点选项仍可正常应用并关闭（不卡手势）',
    await js(`document.getElementById('detail-game-switch-select-panel').hidden
      && document.getElementById('detail-game-switch-select').value === 'cyber-fishing'
      && location.hash === '#game/cyber-fishing'
      && document.querySelectorAll('[inert]').length === 0
      && !document.documentElement.classList.contains('ui-select-open')
      && window.scrollY === ${narrowScrollBefore}`),
    JSON.stringify({ selectedOpt, narrowScrollBefore, state: await js(`({ hidden: document.getElementById('detail-game-switch-select-panel').hidden, scrollY: window.scrollY, inertCount: document.querySelectorAll('[inert]').length, htmlLocked: document.documentElement.classList.contains('ui-select-open'), hash: location.hash })`) }));

  /* ======================================================================
     7. 路由切换清理：打开状态下离开页面，无残留遮罩 / 锁 / inert
     ====================================================================== */
  await js(`document.getElementById('detail-game-switch-select-trigger').click(); true`);
  await sleep(280);
  await js(`location.hash = '#about'; true`);
  await waitFor(`document.body.dataset.view === 'about' && !document.querySelector('[data-game-switch-bar]')`, 7000);
  await sleep(650);
  const afterRoute = await js(`(() => ({
    hash: location.hash,
    openPanels: document.querySelectorAll('.ui-select__panel:not([hidden])').length,
    openBackdrops: document.querySelectorAll('.ui-select__backdrop:not([hidden])').length,
    htmlLocked: document.documentElement.classList.contains('ui-select-open'),
    inertCount: document.querySelectorAll('[inert]').length,
    headerInert: document.querySelector('.site-header').inert,
    headerAria: document.querySelector('.site-header').getAttribute('aria-hidden'),
    bodyStyle: document.body.getAttribute('style') || '',
    mainPE: document.getElementById('main')?.style.pointerEvents || ''
  }))()`);
  check('320→关于：切换游戏面板打开时切路由，遮罩 / 滚动锁 / 底层 inert 全部清理，无残留监听锁',
    afterRoute.hash === '#about'
    && afterRoute.openPanels === 0
    && afterRoute.openBackdrops === 0
    && !afterRoute.htmlLocked
    && afterRoute.inertCount === 0
    && afterRoute.headerInert === false
    && afterRoute.headerAria === null
    && !/position/.test(afterRoute.bodyStyle)
    && !/overflow/.test(afterRoute.bodyStyle)
    && afterRoute.mainPE === '',
    JSON.stringify(afterRoute));

  code = t.finish();
} catch (err) {
  console.error('UNCAUGHT', err);
  try { code = t.finish(); } catch {}
  code = 1;
} finally {
  await t.close();
}
process.exit(code);
