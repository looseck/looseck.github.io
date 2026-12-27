/**
 * 立绘馆共享自定义下拉（shared/select.js）回归：
 * 手机底部面板 / 桌面锚定菜单、原生 select 同步、键盘、关闭与焦点、
 * 320 / 390 / 844×390 / 1280 布局、高对比、减弱动效与路由清理。
 * 运行：node tests/gallery-select.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'gallery-select' });
let code = 1;

try {
  const { js, sleep, waitFor, check } = t;

  async function gotoRoute(route, wait = 550) {
    await t.goto(route, wait);
    await waitFor(
      `Boolean(document.body.dataset.view) && Boolean(document.querySelector('.mobile-nav-trigger'))`,
      6000
    );
    if (route === 'gallery' || String(route).startsWith('gallery/')) {
      await waitFor(`Boolean(document.querySelector('.mod-gallery-root'))`, 7000);
    }
    await sleep(260);
  }

  async function ensureFilterOpen() {
    const opened = await js(`(() => {
      const d = document.querySelector('.mod-gallery-filters');
      if (!d) return false;
      if (!d.open) d.querySelector('.mod-gallery-filter-head')?.click();
      return Boolean(d.open || d.classList.contains('is-open'));
    })()`);
    await sleep(380);
    return opened;
  }

  async function rect(selector) {
    return js(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +b.right.toFixed(1), bottom: +b.bottom.toFixed(1) };
    })()`);
  }

  async function press(key) {
    const map = {
      Enter: { code: 'Enter', vk: 13 },
      Escape: { code: 'Escape', vk: 27 },
      Tab: { code: 'Tab', vk: 9 },
      Space: { code: 'Space', vk: 32, key: ' ' },
      ArrowDown: { code: 'ArrowDown', vk: 40 },
      ArrowUp: { code: 'ArrowUp', vk: 38 },
      Home: { code: 'Home', vk: 36 },
      End: { code: 'End', vk: 35 }
    };
    const info = map[key] || { code: key, vk: 0 };
    const payload = {
      key: info.key || key,
      code: info.code,
      windowsVirtualKeyCode: info.vk,
      nativeVirtualKeyCode: info.vk
    };
    await t.send('Input.dispatchKeyEvent', { ...payload, ...(key === 'Enter' ? { text: '\r' } : {}), type: 'keyDown' });
    await t.send('Input.dispatchKeyEvent', { ...payload, type: 'keyUp' });
    await sleep(110);
  }

  async function mouseClick(x, y) {
    await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await t.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await t.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await sleep(240);
  }

  async function tapSelector(selector) {
    const r = await rect(selector);
    if (!r) throw new Error(`找不到可点击元素：${selector}`);
    await t.tapPoint(r.x + r.w / 2, r.y + r.h / 2);
    await sleep(260);
  }

  const countText = () => js(`document.querySelector('#mod-gallery-count')?.textContent.trim() || ''`);

  /* ======================================================================
     390 手机：组件增强、底部面板、点选同步、键盘、关闭路径
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true, dpr: 2 });
  await gotoRoute('gallery');
  await ensureFilterOpen();

  const mobileInit = await js(`(() => {
    const ids = ['mod-gallery-role', 'mod-gallery-stars', 'mod-gallery-sort'];
    const items = ids.map((id) => {
      const select = document.getElementById(id);
      const trigger = document.getElementById(id + '-trigger');
      const listbox = document.getElementById(id + '-listbox');
      if (!select || !trigger || !listbox) return { id, missing: true };
      const sr = select.getBoundingClientRect();
      const tr = trigger.getBoundingClientRect();
      const selected = select.options[select.selectedIndex];
      return {
        id,
        role: trigger.getAttribute('role'),
        haspopup: trigger.getAttribute('aria-haspopup'),
        expanded: trigger.getAttribute('aria-expanded'),
        controls: trigger.getAttribute('aria-controls'),
        listId: listbox.id,
        listRole: listbox.getAttribute('role'),
        nativeVisibility: getComputedStyle(select).visibility,
        nativeAriaHidden: select.getAttribute('aria-hidden'),
        nativeTabIndex: select.getAttribute('tabindex'),
        sameRect: Math.abs(sr.x - tr.x) < 0.6 && Math.abs(sr.y - tr.y) < 0.6
          && Math.abs(sr.width - tr.width) < 0.6 && Math.abs(sr.height - tr.height) < 0.6,
        height: +tr.height.toFixed(1),
        right: +tr.right.toFixed(1),
        text: trigger.querySelector('.ui-select__value')?.textContent.trim(),
        expectedText: (selected?.textContent || '').trim(),
        label: trigger.getAttribute('aria-label'),
        expectedLabel: select.getAttribute('aria-label'),
        optionCount: trigger.getAttribute('aria-controls') === listbox.id ? listbox.querySelectorAll('[role="option"]').length : 0,
        optionCountExpected: select.options.length
      };
    });
    return {
      items,
      panels: document.querySelectorAll('.ui-select__panel').length,
      hostCaretOff: getComputedStyle(document.querySelector('.mod-gallery-select__wrap.ui-select-host'), '::after').display,
      scrollW: document.documentElement.scrollWidth,
      vw: innerWidth
    };
  })()`);
  check('390：3 个筛选下拉全部增强且原生 select 保留为同步层',
    mobileInit.items.every((item) => !item.missing
      && item.role === 'combobox'
      && item.haspopup === 'listbox'
      && item.expanded === 'false'
      && item.controls === item.listId
      && item.listRole === 'listbox'
      && item.nativeVisibility === 'hidden'
      && item.nativeAriaHidden === 'true'
      && item.nativeTabIndex === '-1'
      && item.optionCount === item.optionCountExpected
      && item.text === item.expectedText
      && item.label === item.expectedLabel)
    && mobileInit.panels === 3,
    JSON.stringify(mobileInit));
  check('390：自绘触发器与原生 select 同位置同尺寸（44px 不改变布局）且无横向溢出',
    mobileInit.items.every((item) => item.sameRect && item.height >= 44 && item.right <= 390.5)
    && mobileInit.scrollW <= 391
    && mobileInit.hostCaretOff === 'none',
    JSON.stringify(mobileInit));
  check('390：原生展开态已隐藏，视觉由自绘触发器接管',
    await js(`(() => {
      const s = document.getElementById('mod-gallery-stars');
      const trigger = document.getElementById('mod-gallery-stars-trigger');
      return getComputedStyle(s).visibility === 'hidden'
        && getComputedStyle(trigger).visibility === 'visible'
        && getComputedStyle(trigger).cursor === 'pointer';
    })()`));

  await t.js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await sleep(280);
  const sheetOpen = await js(`(() => {
    const trigger = document.getElementById('mod-gallery-stars-trigger');
    const panel = document.getElementById('mod-gallery-stars-panel');
    const backdrop = document.querySelector('.ui-select__backdrop:not([hidden])');
    const head = panel.querySelector('.ui-select__sheet-head');
    const foot = panel.querySelector('.ui-select__foot');
    const opts = [...panel.querySelectorAll('.ui-select__option')];
    const pr = panel.getBoundingClientRect();
    const heights = opts.map((o) => +o.getBoundingClientRect().height.toFixed(1));
    const selected = opts.filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.textContent.trim());
    return {
      hidden: panel.hidden,
      mode: panel.dataset.mode,
      visiblePanels: document.querySelectorAll('.ui-select__panel:not([hidden])').length,
      eyebrow: panel.querySelector('.ui-select__eyebrow').textContent.trim(),
      title: panel.querySelector('.ui-select__title').textContent.trim(),
      headHidden: head.hidden,
      footHidden: foot.hidden,
      backdropVisible: Boolean(backdrop),
      backdropCovers: backdrop ? Math.round(backdrop.getBoundingClientRect().width) === innerWidth && Math.round(backdrop.getBoundingClientRect().height) === innerHeight : false,
      expanded: trigger.getAttribute('aria-expanded'),
      active: trigger.getAttribute('aria-activedescendant'),
      focused: document.activeElement === trigger,
      heights,
      selected,
      accent: panel.style.getPropertyValue('--ui-select-accent').trim(),
      panelLeft: +pr.left.toFixed(1),
      panelRight: +pr.right.toFixed(1),
      panelBottom: +pr.bottom.toFixed(1),
      viewportW: innerWidth,
      viewportH: innerHeight,
      bodyOverflow: document.body.style.overflow,
      htmlLocked: document.documentElement.classList.contains('ui-select-open'),
      htmlOverflow: getComputedStyle(document.documentElement).overflowY,
      scrollW: document.documentElement.scrollWidth
    };
  })()`);
  check('390：点击初始星级打开底部面板（标题、选项 54px、无溢出）',
    sheetOpen.hidden === false
    && sheetOpen.mode === 'sheet'
    && sheetOpen.visiblePanels === 1
    && sheetOpen.eyebrow === 'FILTER // 初始星级'
    && sheetOpen.title === '选择初始星级'
    && sheetOpen.headHidden === false
    && sheetOpen.footHidden === false
    && sheetOpen.backdropVisible
    && sheetOpen.backdropCovers
    && sheetOpen.expanded === 'true'
    && sheetOpen.focused
    && sheetOpen.heights.length === 4
    && sheetOpen.heights.every((h) => h >= 54)
    && JSON.stringify(sheetOpen.selected) === JSON.stringify(['全部星级'])
    && sheetOpen.active === 'mod-gallery-stars-opt-0'
    && sheetOpen.accent === '#74ffd0'
    && sheetOpen.panelLeft >= -0.5 && sheetOpen.panelRight <= sheetOpen.viewportW + 0.5
    && sheetOpen.panelBottom <= sheetOpen.viewportH + 0.5
    && sheetOpen.scrollW <= sheetOpen.viewportW + 1,
    JSON.stringify(sheetOpen));
  check('390：底部面板打开时锁定背景滚动',
    sheetOpen.bodyOverflow === 'hidden'
    && sheetOpen.htmlLocked
    && sheetOpen.htmlOverflow === 'hidden'
    && await js(`getComputedStyle(document.body).overflowY === 'hidden'`));

  const beforeStarCount = parseInt(await countText(), 10);
  await tapSelector('#mod-gallery-stars-opt-1');
  await sleep(420);
  const afterStar = await js(`(() => ({
    value: document.getElementById('mod-gallery-stars').value,
    text: document.querySelector('#mod-gallery-stars-trigger .ui-select__value').textContent.trim(),
    expanded: document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-expanded'),
    panelHidden: document.getElementById('mod-gallery-stars-panel').hidden,
    backdropHidden: document.querySelector('.ui-select__backdrop').hidden,
    focused: document.activeElement === document.getElementById('mod-gallery-stars-trigger'),
    bodyOverflow: document.body.style.overflow,
    htmlLocked: document.documentElement.classList.contains('ui-select-open')
  }))()`);
  const afterStarCount = parseInt(await countText(), 10);
  check('390：触摸点选「3 星」同步原生值、触发器文案并关闭面板',
    afterStar.value === '3'
    && afterStar.text === '3 星'
    && afterStar.expanded === 'false'
    && afterStar.panelHidden
    && afterStar.backdropHidden
    && afterStar.focused
    && afterStar.bodyOverflow === ''
    && !afterStar.htmlLocked
    && afterStarCount < beforeStarCount,
    JSON.stringify({ afterStar, beforeStarCount, afterStarCount }));

  await t.js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await sleep(260);
  const reopenedSelected = await js(`(() => {
    const panel = document.getElementById('mod-gallery-stars-panel');
    return [...panel.querySelectorAll('.ui-select__option')]
      .map((o) => ({ text: o.textContent.trim(), selected: o.getAttribute('aria-selected') }));
  })()`);
  check('390：重新打开时选中态与当前值保持一致',
    JSON.stringify(reopenedSelected) === JSON.stringify([
      { text: '全部星级', selected: 'false' },
      { text: '3 星', selected: 'true' },
      { text: '2 星', selected: 'false' },
      { text: '1 星', selected: 'false' }
    ]),
    JSON.stringify(reopenedSelected));

  // 关闭按钮
  await tapSelector('#mod-gallery-stars-panel .ui-select__close');
  await sleep(160);
  check('390：点关闭按钮收起面板并归还焦点',
    await js(`document.getElementById('mod-gallery-stars-panel').hidden
      && document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-expanded') === 'false'
      && document.activeElement === document.getElementById('mod-gallery-stars-trigger')
      && !document.documentElement.classList.contains('ui-select-open')`));

  // 点空白关闭
  await t.js(`document.getElementById('mod-gallery-role-trigger').click(); true`);
  await sleep(220);
  await t.tapPoint(40, 80);
  await sleep(180);
  check('390：点击遮罩空白处关闭底部面板并解锁滚动',
    await js(`document.getElementById('mod-gallery-role-panel').hidden
      && document.querySelector('.ui-select__backdrop').hidden
      && !document.documentElement.classList.contains('ui-select-open')
      && document.body.style.overflow === ''`));

  // 键盘：Enter 打开、方向键移动、Enter 选中、Escape 关闭
  await t.js(`document.getElementById('mod-gallery-sort-trigger').focus({ preventScroll: true }); true`);
  await press('Enter');
  const sortOpened = await js(`(() => ({
    expanded: document.getElementById('mod-gallery-sort-trigger').getAttribute('aria-expanded'),
    active: document.getElementById('mod-gallery-sort-trigger').getAttribute('aria-activedescendant'),
    focused: document.activeElement?.id
  }))()`);
  check('390 键盘：Enter 打开底部面板，初始活动项为当前值',
    sortOpened.expanded === 'true'
    && sortOpened.active === 'mod-gallery-sort-opt-0'
    && sortOpened.focused === 'mod-gallery-sort-trigger',
    JSON.stringify(sortOpened));
  await press('ArrowDown');
  const active1 = await js(`document.getElementById('mod-gallery-sort-trigger').getAttribute('aria-activedescendant')`);
  await press('ArrowDown');
  const active2 = await js(`document.getElementById('mod-gallery-sort-trigger').getAttribute('aria-activedescendant')`);
  await press('ArrowUp');
  const activeBack = await js(`document.getElementById('mod-gallery-sort-trigger').getAttribute('aria-activedescendant')`);
  check('390 键盘：方向键移动活动项并同步 aria-activedescendant',
    active1 === 'mod-gallery-sort-opt-1'
    && active2 === 'mod-gallery-sort-opt-2'
    && activeBack === 'mod-gallery-sort-opt-1',
    JSON.stringify({ active1, active2, activeBack }));
  await press('Enter');
  await sleep(380);
  const sortSelected = await js(`(() => ({
    value: document.getElementById('mod-gallery-sort').value,
    text: document.querySelector('#mod-gallery-sort-trigger .ui-select__value').textContent.trim(),
    expanded: document.getElementById('mod-gallery-sort-trigger').getAttribute('aria-expanded'),
    panelHidden: document.getElementById('mod-gallery-sort-panel').hidden,
    focused: document.activeElement?.id
  }))()`);
  check('390 键盘：Enter 选中排序项并关闭，焦点留在触发器',
    sortSelected.value === 'sets-desc'
    && sortSelected.text === '立绘套数：多 → 少'
    && sortSelected.expanded === 'false'
    && sortSelected.panelHidden
    && sortSelected.focused === 'mod-gallery-sort-trigger',
    JSON.stringify(sortSelected));

  await press('Space');
  const spaceOpened = await js(`document.getElementById('mod-gallery-sort-trigger').getAttribute('aria-expanded')`);
  await press('Escape');
  const escapeClosed = await js(`(() => ({
    hidden: document.getElementById('mod-gallery-sort-panel').hidden,
    expanded: document.getElementById('mod-gallery-sort-trigger').getAttribute('aria-expanded'),
    focused: document.activeElement?.id,
    locked: document.documentElement.classList.contains('ui-select-open')
  }))()`);
  check('390 键盘：Space 打开、Escape 关闭并归还焦点',
    spaceOpened === 'true'
    && escapeClosed.hidden
    && escapeClosed.expanded === 'false'
    && escapeClosed.focused === 'mod-gallery-sort-trigger'
    && !escapeClosed.locked,
    JSON.stringify({ spaceOpened, escapeClosed }));

  // 原生值变化后 refresh 同步（现有 reset 按钮也会同步触发器）
  await t.js(`document.getElementById('mod-gallery-filter-reset').click(); true`);
  await sleep(360);
  const afterReset = await js(`(() => ({
    starsValue: document.getElementById('mod-gallery-stars').value,
    starsText: document.querySelector('#mod-gallery-stars-trigger .ui-select__value').textContent.trim(),
    sortValue: document.getElementById('mod-gallery-sort').value,
    sortText: document.querySelector('#mod-gallery-sort-trigger .ui-select__value').textContent.trim()
  }))()`);
  check('390：重置筛选后 3 个触发器文案与原生 select 同步回默认',
    afterReset.starsValue === 'all'
    && afterReset.starsText === '全部星级'
    && afterReset.sortValue === 'default'
    && afterReset.sortText === '默认顺序',
    JSON.stringify(afterReset));

  /* ======================================================================
     1280 桌面：锚定菜单、鼠标选择、键盘、外部点击、互斥、路由清理
     ====================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await gotoRoute('gallery');
  await ensureFilterOpen();

  const desktopBefore = await js(`(() => {
    const ids = ['mod-gallery-role', 'mod-gallery-stars', 'mod-gallery-sort'];
    return ids.map((id) => {
      const s = document.getElementById(id);
      const tr = document.getElementById(id + '-trigger');
      const sr = s.getBoundingClientRect();
      const rr = tr.getBoundingClientRect();
      return {
        id,
        sameRect: Math.abs(sr.x - rr.x) < 0.6 && Math.abs(sr.y - rr.y) < 0.6
          && Math.abs(sr.width - rr.width) < 0.6 && Math.abs(sr.height - rr.height) < 0.6,
        h: +rr.height.toFixed(1),
        font: getComputedStyle(tr).fontSize,
        nativeFont: getComputedStyle(s).fontSize
      };
    });
  })()`);
  check('1280：桌面触发器保持原 34px 紧凑高度、同位置同尺寸与相同字号',
    desktopBefore.every((item) => item.sameRect && item.h === 34 && item.font === item.nativeFont),
    JSON.stringify(desktopBefore));

  const roleTriggerRect = await rect('#mod-gallery-role-trigger');
  await mouseClick(roleTriggerRect.x + roleTriggerRect.w / 2, roleTriggerRect.y + roleTriggerRect.h / 2);
  await sleep(180);
  const menuOpen = await js(`(() => {
    const trigger = document.getElementById('mod-gallery-role-trigger');
    const panel = document.getElementById('mod-gallery-role-panel');
    const backdrop = document.querySelector('.ui-select__backdrop');
    const opts = [...panel.querySelectorAll('.ui-select__option')];
    const pr = panel.getBoundingClientRect();
    const tr = trigger.getBoundingClientRect();
    const selectedOpt = panel.querySelector('.ui-select__option[aria-selected="true"]');
    const mark = selectedOpt?.querySelector('.ui-select__option-mark');
    return {
      hidden: panel.hidden,
      mode: panel.dataset.mode,
      visiblePanels: document.querySelectorAll('.ui-select__panel:not([hidden])').length,
      backdropHidden: backdrop.hidden,
      expanded: trigger.getAttribute('aria-expanded'),
      focused: document.activeElement === trigger,
      panelW: +pr.width.toFixed(1),
      panelLeft: +pr.left.toFixed(1),
      panelRight: +pr.right.toFixed(1),
      panelTop: +pr.top.toFixed(1),
      panelBottom: +pr.bottom.toFixed(1),
      triggerBottom: +tr.bottom.toFixed(1),
      heights: opts.map((o) => +o.getBoundingClientRect().height.toFixed(1)),
      optionCount: opts.length,
      selectedCount: panel.querySelectorAll('.ui-select__option[aria-selected="true"]').length,
      headHidden: panel.querySelector('.ui-select__sheet-head').hidden,
      checkGlyph: mark ? getComputedStyle(mark, '::after').content : '',
      markBorder: mark ? getComputedStyle(mark).borderTopWidth : '',
      viewportW: innerWidth,
      viewportH: innerHeight,
      bodyOverflow: document.body.style.overflow
    };
  })()`);
  check('1280：点击职业打开锚定菜单（无遮罩、面板宽 ≥190、选项 36px）',
    menuOpen.hidden === false
    && menuOpen.mode === 'menu'
    && menuOpen.visiblePanels === 1
    && menuOpen.backdropHidden
    && menuOpen.expanded === 'true'
    && menuOpen.focused
    && menuOpen.panelW >= 190
    && menuOpen.panelLeft >= 7.5 && menuOpen.panelRight <= menuOpen.viewportW - 7.5
    && menuOpen.panelTop >= menuOpen.triggerBottom
    && menuOpen.panelBottom <= menuOpen.viewportH - 7.5
    && menuOpen.heights.length === 5
    && menuOpen.heights.every((h) => h >= 36)
    && menuOpen.optionCount === 5
    && menuOpen.selectedCount === 1
    && menuOpen.headHidden
    && menuOpen.checkGlyph.includes('✓')
    && menuOpen.markBorder === '0px'
    && menuOpen.bodyOverflow === '',
    JSON.stringify(menuOpen));

  const roleOptionRect = await rect('#mod-gallery-role-opt-1');
  await mouseClick(roleOptionRect.x + roleOptionRect.w / 2, roleOptionRect.y + roleOptionRect.h / 2);
  await sleep(380);
  const roleSelected = await js(`(() => ({
    value: document.getElementById('mod-gallery-role').value,
    text: document.querySelector('#mod-gallery-role-trigger .ui-select__value').textContent.trim(),
    hidden: document.getElementById('mod-gallery-role-panel').hidden,
    expanded: document.getElementById('mod-gallery-role-trigger').getAttribute('aria-expanded'),
    focused: document.activeElement === document.getElementById('mod-gallery-role-trigger')
  }))()`);
  const roleCount = parseInt(await countText(), 10);
  check('1280：鼠标点选职业同步筛选并关闭',
    roleSelected.value === '战士'
    && roleSelected.text === '战士'
    && roleSelected.hidden
    && roleSelected.expanded === 'false'
    && roleSelected.focused
    && roleCount > 0 && roleCount < 173,
    JSON.stringify({ roleSelected, roleCount }));

  // 键盘：ArrowDown 打开、方向键、Enter 选中
  await t.js(`document.getElementById('mod-gallery-stars-trigger').focus({ preventScroll: true }); true`);
  await press('ArrowDown');
  const kOpen = await js(`(() => ({
    expanded: document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-expanded'),
    mode: document.getElementById('mod-gallery-stars-panel').dataset.mode,
    active: document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-activedescendant')
  }))()`);
  await press('ArrowDown');
  const kActive = await js(`document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-activedescendant')`);
  await press('Enter');
  await sleep(360);
  const kSelected = await js(`(() => ({
    value: document.getElementById('mod-gallery-stars').value,
    text: document.querySelector('#mod-gallery-stars-trigger .ui-select__value').textContent.trim(),
    hidden: document.getElementById('mod-gallery-stars-panel').hidden,
    focused: document.activeElement?.id
  }))()`);
  check('1280 键盘：方向键打开锚定菜单、移动并 Enter 选中星级',
    kOpen.expanded === 'true' && kOpen.mode === 'menu' && kOpen.active === 'mod-gallery-stars-opt-0'
    && kActive === 'mod-gallery-stars-opt-1'
    && kSelected.value === '3'
    && kSelected.text === '3 星'
    && kSelected.hidden
    && kSelected.focused === 'mod-gallery-stars-trigger',
    JSON.stringify({ kOpen, kActive, kSelected }));

  await press('Space');
  const spaceOpen = await js(`document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-expanded')`);
  await press('Escape');
  const escClosed = await js(`document.getElementById('mod-gallery-stars-panel').hidden
    && document.activeElement?.id === 'mod-gallery-stars-trigger'`);
  check('1280 键盘：Space 打开、Escape 关闭',
    spaceOpen === 'true' && escClosed, JSON.stringify({ spaceOpen, escClosed }));

  await press('ArrowUp');
  const lastActive = await js(`document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-activedescendant')`);
  await press('Home');
  const homeActive = await js(`document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-activedescendant')`);
  await press('End');
  const endActive = await js(`document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-activedescendant')`);
  await press('Escape');
  check('1280 键盘：ArrowUp 打开定位末项，Home / End 首尾跳转',
    lastActive === 'mod-gallery-stars-opt-3'
    && homeActive === 'mod-gallery-stars-opt-0'
    && endActive === 'mod-gallery-stars-opt-3',
    JSON.stringify({ lastActive, homeActive, endActive }));

  // 外部点击关闭
  await t.js(`document.getElementById('mod-gallery-sort-trigger').click(); true`);
  await sleep(220);
  await mouseClick(10, 350);
  check('1280：点击菜单外部关闭',
    await js(`document.getElementById('mod-gallery-sort-panel').hidden
      && document.getElementById('mod-gallery-sort-trigger').getAttribute('aria-expanded') === 'false'`));

  // 打开一个菜单时点另一个触发器：先关旧再开新
  await t.js(`document.getElementById('mod-gallery-role-trigger').click(); true`);
  await sleep(200);
  const starsRect = await rect('#mod-gallery-stars-trigger');
  await mouseClick(starsRect.x + starsRect.w / 2, starsRect.y + starsRect.h / 2);
  await sleep(220);
  const switched = await js(`(() => ({
    roleHidden: document.getElementById('mod-gallery-role-panel').hidden,
    roleExpanded: document.getElementById('mod-gallery-role-trigger').getAttribute('aria-expanded'),
    starsHidden: document.getElementById('mod-gallery-stars-panel').hidden,
    starsExpanded: document.getElementById('mod-gallery-stars-trigger').getAttribute('aria-expanded'),
    visiblePanels: document.querySelectorAll('.ui-select__panel:not([hidden])').length
  }))()`);
  check('1280：只允许一个下拉展开，点另一个触发器自动切换',
    switched.roleHidden && switched.roleExpanded === 'false'
    && !switched.starsHidden && switched.starsExpanded === 'true'
    && switched.visiblePanels === 1,
    JSON.stringify(switched));

  // SPA 路由切换清理共享浮层
  await t.js(`location.hash = '#portals'; true`);
  await waitFor(`document.body.dataset.view === 'portals'`, 6000);
  await sleep(650);
  const afterRoute = await js(`(() => ({
    panels: document.querySelectorAll('.ui-select__panel').length,
    backdrops: document.querySelectorAll('.ui-select__backdrop').length,
    locks: document.documentElement.classList.contains('ui-select-open'),
    bodyOverflow: document.body.style.overflow
  }))()`);
  check('1280：SPA 切走时销毁体层菜单、取消滚动锁',
    afterRoute.panels === 0 && afterRoute.backdrops === 0 && !afterRoute.locks && afterRoute.bodyOverflow === '',
    JSON.stringify(afterRoute));

  /* ======================================================================
     手机详情：形态下拉（第 4 个 select）
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true, dpr: 2 });
  await gotoRoute('gallery/witch_coco', 1800);
  await sleep(650);
  const formInit = await js(`(() => {
    const select = document.getElementById('mod-gallery-form-select');
    const trigger = document.getElementById('mod-gallery-form-select-trigger');
    const picker = document.querySelector('.mod-gallery-form-picker');
    if (!select || !trigger || !picker) return { missing: true };
    const sr = select.getBoundingClientRect();
    const tr = trigger.getBoundingClientRect();
    const pr = picker.getBoundingClientRect();
    return {
      missing: false,
      sameRect: Math.abs(sr.x - tr.x) < 0.6 && Math.abs(sr.y - tr.y) < 0.6
        && Math.abs(sr.width - tr.width) < 0.6 && Math.abs(sr.height - tr.height) < 0.6,
      triggerH: +tr.height.toFixed(1),
      pickerH: +pr.height.toFixed(1),
      text: trigger.querySelector('.ui-select__value').textContent.trim(),
      options: [...select.options].map((o) => o.textContent.trim()),
      panels: document.querySelectorAll('.ui-select__panel').length
    };
  })()`);
  check('390 详情：形态选择接入同一组件，顶栏高度与位置不变',
    !formInit.missing
    && formInit.sameRect
    && formInit.triggerH === 44
    && formInit.pickerH === 44
    && formInit.text === '原版立绘'
    && formInit.options.length >= 2
    && formInit.panels === 4,
    JSON.stringify(formInit));

  await t.js(`document.getElementById('mod-gallery-form-select-trigger').click(); true`);
  await sleep(280);
  const formSheet = await js(`(() => {
    const panel = document.getElementById('mod-gallery-form-select-panel');
    return {
      mode: panel.dataset.mode,
      title: panel.querySelector('.ui-select__title').textContent.trim(),
      eyebrow: panel.querySelector('.ui-select__eyebrow').textContent.trim(),
      optionCount: panel.querySelectorAll('.ui-select__option').length,
      heights: [...panel.querySelectorAll('.ui-select__option')].map((o) => +o.getBoundingClientRect().height.toFixed(1))
    };
  })()`);
  check('390 详情：形态下拉打开同一套底部面板',
    formSheet.mode === 'sheet'
    && formSheet.title === '选择立绘形态'
    && formSheet.eyebrow === 'FORM // 切换立绘形态'
    && formSheet.optionCount === formInit.options.length
    && formSheet.heights.every((h) => h >= 54),
    JSON.stringify(formSheet));

  await tapSelector('#mod-gallery-form-select-opt-1');
  await sleep(620);
  const formAfter = await js(`(() => ({
    value: document.getElementById('mod-gallery-form-select').value,
    text: document.querySelector('#mod-gallery-form-select-trigger .ui-select__value').textContent.trim(),
    hidden: document.getElementById('mod-gallery-form-select-panel').hidden,
    lock: document.documentElement.classList.contains('ui-select-open')
  }))()`);
  check('390 详情：点选日服立绘同步形态 select 并关闭面板',
    formAfter.value === '1'
    && formAfter.text === '日服立绘'
    && formAfter.hidden
    && !formAfter.lock,
    JSON.stringify(formAfter));

  // 打开面板时切走：SPA 清理 4 个面板并解锁滚动
  await t.js(`document.getElementById('mod-gallery-form-select-trigger').click(); true`);
  await sleep(200);
  await t.js(`location.hash = '#portals'; true`);
  await waitFor(`document.body.dataset.view === 'portals'`, 6000);
  await sleep(700);
  const detailCleanup = await js(`(() => ({
    panels: document.querySelectorAll('.ui-select__panel').length,
    backdrops: document.querySelectorAll('.ui-select__backdrop').length,
    lock: document.documentElement.classList.contains('ui-select-open'),
    bodyOverflow: document.body.style.overflow
  }))()`);
  check('390 详情：带面板切换路由后无残留浮层与滚动锁',
    detailCleanup.panels === 0 && detailCleanup.backdrops === 0
    && !detailCleanup.lock && detailCleanup.bodyOverflow === '',
    JSON.stringify(detailCleanup));

  /* ======================================================================
     高对比 / 减弱动效
     ====================================================================== */
  await gotoRoute('gallery');
  await ensureFilterOpen();
  await t.js(`document.documentElement.dataset.contrast = 'high'; true`);
  await t.js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await sleep(280);
  const hc = await js(`(() => {
    const trigger = document.getElementById('mod-gallery-stars-trigger');
    const panel = document.getElementById('mod-gallery-stars-panel');
    const selected = panel.querySelector('.ui-select__option[aria-selected="true"]');
    const csT = getComputedStyle(trigger);
    const csP = getComputedStyle(panel);
    const csS = getComputedStyle(selected);
    return {
      triggerBg: csT.backgroundColor, triggerColor: csT.color, triggerShadow: csT.boxShadow,
      panelBg: csP.backgroundColor, panelImage: csP.backgroundImage, panelShadow: csP.boxShadow,
      selectedBg: csS.backgroundColor, selectedImage: csS.backgroundImage, selectedColor: csS.color
    };
  })()`);
  await press('Escape');
  await t.js(`delete document.documentElement.dataset.contrast; true`);
  check('高对比：触发器 / 面板 / 选中项为纯色深底白字无阴影',
    hc.triggerBg === 'rgb(11, 17, 27)'
    && hc.triggerColor === 'rgb(255, 255, 255)'
    && hc.triggerShadow === 'none'
    && hc.panelBg === 'rgb(11, 17, 27)'
    && hc.panelImage === 'none'
    && hc.panelShadow === 'none'
    && hc.selectedBg === 'rgb(255, 255, 255)'
    && hc.selectedImage === 'none'
    && hc.selectedColor === 'rgb(11, 17, 27)',
    JSON.stringify(hc));

  await t.setReducedMotion(true);
  await sleep(120);
  await t.js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await sleep(200);
  const rm = await js(`(() => {
    const trigger = getComputedStyle(document.getElementById('mod-gallery-stars-trigger'));
    const panel = getComputedStyle(document.getElementById('mod-gallery-stars-panel'));
    const option = getComputedStyle(document.querySelector('#mod-gallery-stars-panel .ui-select__option'));
    return { anim: panel.animationName, triggerTransition: trigger.transitionDuration, optionTransition: option.transitionDuration };
  })()`);
  await press('Escape');
  await t.setReducedMotion(false);
  const nearZero = (value) => value.split(',').every((part) => parseFloat(part) <= 0.001);
  check('减弱动效：面板动画与触发器 / 选项过渡关闭',
    rm.anim === 'none' && nearZero(rm.triggerTransition) && nearZero(rm.optionTransition),
    JSON.stringify(rm));

  /* ======================================================================
     320 小屏与 844×390 横屏
     ====================================================================== */
  await t.setViewport(320, 720, { mobile: true, dpr: 2 });
  await gotoRoute('gallery');
  await ensureFilterOpen();
  const layout320 = await js(`(() => {
    const ids = ['mod-gallery-role', 'mod-gallery-stars', 'mod-gallery-sort'];
    const items = ids.map((id) => {
      const s = document.getElementById(id);
      const tr = document.getElementById(id + '-trigger');
      const sr = s.getBoundingClientRect();
      const rr = tr.getBoundingClientRect();
      return {
        id,
        sameRect: Math.abs(sr.x - rr.x) < 0.6 && Math.abs(sr.y - rr.y) < 0.6
          && Math.abs(sr.width - rr.width) < 0.6 && Math.abs(sr.height - rr.height) < 0.6,
        h: +rr.height.toFixed(1), left: +rr.left.toFixed(1), right: +rr.right.toFixed(1)
      };
    });
    return { items, scrollW: document.documentElement.scrollWidth, vw: innerWidth };
  })()`);
  check('320：三个触发器保持原位、触控 44px 且不溢出',
    layout320.items.every((item) => item.sameRect && item.h >= 44 && item.left >= -0.5 && item.right <= 320.5)
    && layout320.scrollW <= 321,
    JSON.stringify(layout320));
  await t.js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await sleep(260);
  const sheet320 = await js(`(() => {
    const panel = document.getElementById('mod-gallery-stars-panel');
    const pr = panel.getBoundingClientRect();
    const bad = [...panel.querySelectorAll('.ui-select__option, .ui-select__close')]
      .map((el) => { const b = el.getBoundingClientRect(); return { cls: el.className, l: +b.left.toFixed(1), r: +b.right.toFixed(1), h: +b.height.toFixed(1) }; })
      .filter((r) => r.l < -0.5 || r.r > 320.5 || r.h < 44);
    return {
      mode: panel.dataset.mode,
      left: +pr.left.toFixed(1), right: +pr.right.toFixed(1), top: +pr.top.toFixed(1), bottom: +pr.bottom.toFixed(1),
      scrollW: document.documentElement.scrollWidth,
      bad
    };
  })()`);
  await press('Escape');
  check('320：底部面板不溢出，选项与关闭按钮保持 ≥44px',
    sheet320.mode === 'sheet'
    && sheet320.left >= -0.5 && sheet320.right <= 320.5
    && sheet320.top >= 0 && sheet320.bottom <= 720.5
    && sheet320.bad.length === 0
    && sheet320.scrollW <= 321,
    JSON.stringify(sheet320));

  await t.setViewport(844, 390, { mobile: true, dpr: 2 });
  await gotoRoute('gallery');
  await ensureFilterOpen();
  await t.js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await sleep(260);
  const landscape = await js(`(() => {
    const panel = document.getElementById('mod-gallery-stars-panel');
    const pr = panel.getBoundingClientRect();
    return {
      mode: panel.dataset.mode,
      left: +pr.left.toFixed(1), right: +pr.right.toFixed(1), top: +pr.top.toFixed(1), bottom: +pr.bottom.toFixed(1),
      height: +pr.height.toFixed(1), vh: innerHeight, vw: innerWidth,
      scrollW: document.documentElement.scrollWidth,
      optionHeights: [...panel.querySelectorAll('.ui-select__option')].map((o) => +o.getBoundingClientRect().height.toFixed(1))
    };
  })()`);
  await press('Escape');
  check('844×390 横屏：使用底部面板且不超出视口',
    landscape.mode === 'sheet'
    && landscape.left >= -0.5 && landscape.right <= landscape.vw + 0.5
    && landscape.top >= 0 && landscape.bottom <= landscape.vh + 0.5
    && landscape.height <= landscape.vh
    && landscape.optionHeights.every((h) => h >= 54)
    && landscape.scrollW <= landscape.vw + 1,
    JSON.stringify(landscape));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);