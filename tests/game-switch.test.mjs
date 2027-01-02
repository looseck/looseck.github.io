/**
 * 游戏详情切换条回归：
 * - 桌面 / 手机横屏：标签 + 420ms 滑动指示块（沿用顶部导航缓动）
 * - 手机端标签放不下或游戏数超过阈值：自动收成共享自绘下拉 / 底部面板
 * - 320 / 360 / 380 / 390 / 844×390 / 1280 无横向溢出
 * - 对局中切换确认、减弱动效、高对比、路由清理
 */
import { launchTestSite, sleep } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'game-switch' });
let code = 0;

const READY = `(() => {
  const bar = document.querySelector('[data-game-switch-bar]');
  if (!bar) return false;
  if (bar.dataset.mode === 'compact') {
    const trigger = document.querySelector('#detail-game-switch-select-trigger');
    return Boolean(trigger) && !bar.querySelector('.detail-game-switch__compact').hidden;
  }
  const ind = bar.querySelector('.detail-game-switch__indicator');
  return Boolean(ind) && ind.classList.contains('is-ready') && !ind.classList.contains('is-instant');
})()`;

async function gotoGame(id) {
  await t.goto(`game/${id}`, 160);
  await t.waitFor(`location.hash === '#game/${id}' && ${READY}`, 8000);
  await sleep(120);
}

async function waitSnakeReady() {
  await t.waitFor(`Boolean(document.querySelector('.mod-snake-root #mod-snake-start'))`, 8000, 60);
}

async function barInfo() {
  return t.js(`(() => {
    const bar = document.querySelector('[data-game-switch-bar]');
    const list = bar.querySelector('.detail-game-switch__list');
    const compact = bar.querySelector('.detail-game-switch__compact');
    const ind = bar.querySelector('.detail-game-switch__indicator');
    const cur = bar.querySelector('.detail-game-switch__item.is-current');
    const trigger = document.querySelector('#detail-game-switch-select-trigger');
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: +r.left.toFixed(1), top: +r.top.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) }; };
    const br = bar.getBoundingClientRect();
    const ir = ind?.getBoundingClientRect();
    const cr = cur?.getBoundingClientRect();
    return {
      mode: bar.dataset.mode,
      listHidden: list.hidden,
      compactHidden: compact.hidden,
      currentId: cur?.dataset.gameSwitch || null,
      tabCount: list.querySelectorAll('.detail-game-switch__item').length,
      indicator: rect(ind),
      current: rect(cur),
      alignDelta: ir && cr ? +Math.max(Math.abs(ir.left - cr.left), Math.abs(ir.top - cr.top), Math.abs(ir.width - cr.width), Math.abs(ir.height - cr.height)).toFixed(2) : null,
      accent: ind ? getComputedStyle(ind).borderColor : null,
      currentAccent: cur ? cur.style.getPropertyValue('--accent').trim() : null,
      indicatorReady: ind?.classList.contains('is-ready') || false,
      transition: ind ? getComputedStyle(ind).transitionDuration : null,
      listOverflow: list.hidden ? 0 : list.scrollWidth - list.clientWidth,
      listClass: list.className,
      currentVisible: Boolean(cur && cr && list && cr.left >= list.getBoundingClientRect().left - 1 && cr.right <= list.getBoundingClientRect().right + 1),
      trigger: rect(trigger),
      triggerText: trigger?.querySelector('.ui-select__value')?.textContent.trim() || null,
      bar: rect(bar),
      viewportW: innerWidth,
      scrollW: document.documentElement.scrollWidth,
      barInView: br.left >= -0.5 && br.right <= innerWidth + 0.5
    };
  })()`);
}

function checkBar(label, info, expected) {
  const ok = info.mode === expected.mode
    && info.scrollW <= info.viewportW + 1
    && info.barInView
    && info.bar.left >= 0 && info.bar.right <= info.viewportW + 0.5
    && info.currentId === expected.currentId
    && (expected.mode === 'compact'
      ? info.listHidden && !info.compactHidden && info.trigger && info.trigger.height >= 44
        && info.trigger.left >= info.bar.left - 0.5 && info.trigger.right <= info.bar.right + 0.5
      : !info.listHidden && info.compactHidden && info.indicatorReady && info.alignDelta <= 0.8);
  t.check(label, ok, JSON.stringify(info));
}

try {
  /* ---------------------------------------------------------------------
     1. 桌面 1280：标签 + 滑动指示块
     --------------------------------------------------------------------- */
  t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await gotoGame('snake');
  await t.waitFor(`parseFloat(getComputedStyle(document.querySelector('.detail-game-switch__indicator')).transitionDuration) > 0.3`, 3000);
  await sleep(80);
  const desktopInit = await barInfo();
  const desktopWidths = await t.js(`(() => Object.fromEntries([...document.querySelectorAll('.detail-game-switch__item')].map((a) => [a.dataset.gameSwitch, +a.getBoundingClientRect().width.toFixed(1)])))()`);
  checkBar('1280 桌面：标签模式、指示块对齐当前项、无溢出', desktopInit, { mode: 'tabs', currentId: 'snake' });
  t.check('1280 桌面：指示块过渡 420ms，当前项强调色为青色',
    desktopInit.transition.startsWith('0.42s') && desktopInit.accent === 'rgb(100, 231, 255)',
    JSON.stringify({ transition: desktopInit.transition, accent: desktopInit.accent }));

  const desktopSamples = await t.js(`(async () => {
    const out = [];
    const start = performance.now();
    const sample = () => {
      const ind = document.querySelector('.detail-game-switch__indicator');
      if (ind) {
        const r = ind.getBoundingClientRect();
        out.push({
          t: Math.round(performance.now() - start),
          left: Math.round(r.left * 10) / 10,
          width: Math.round(r.width * 10) / 10,
          color: getComputedStyle(ind).borderColor,
          instant: ind.classList.contains('is-instant')
        });
      }
      if (performance.now() - start < 720) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    document.querySelector('a[data-game-switch="number-merge"]').click();
    await new Promise((resolve) => setTimeout(resolve, 900));
    return out;
  })()`);
  await sleep(120);
  const desktopAfter = await barInfo();
  const desktopWidthsAfter = await t.js(`(() => Object.fromEntries([...document.querySelectorAll('.detail-game-switch__item')].map((a) => [a.dataset.gameSwitch, +a.getBoundingClientRect().width.toFixed(1)])))()`);
  const startLeft = desktopSamples.find((s) => s.color === 'rgb(100, 231, 255)' && !s.instant)?.left ?? null;
  const endLeft = desktopAfter.indicator?.left ?? null;
  const between = desktopSamples.filter((s) => s.t > 20 && s.left > startLeft + 8 && s.left < endLeft - 8 && !s.instant).length;
  const colorBetween = desktopSamples.some((s) => s.t > 20 && s.color !== 'rgb(100, 231, 255)' && s.color !== 'rgb(176, 140, 255)');
  checkBar('1280 桌面：点击切换后落到霓虹 2048，指示块对齐且强调色变紫', desktopAfter, { mode: 'tabs', currentId: 'number-merge' });
  t.check('1280 桌面：指示块从青色按钮滑到紫色按钮（存在中间位移帧与颜色过渡）',
    between >= 2 && colorBetween && desktopAfter.accent === 'rgb(176, 140, 255)',
    JSON.stringify({ startLeft, endLeft, between, colorBetween, accent: desktopAfter.accent, sampleCount: desktopSamples.length }));
  t.check('1280 桌面：选中态预留等宽占位，切换时两个标签宽度不抖动',
    Object.keys(desktopWidths).every((id) => Math.abs(desktopWidths[id] - desktopWidthsAfter[id]) <= 0.2),
    JSON.stringify({ before: desktopWidths, after: desktopWidthsAfter }));

  /* ---------------------------------------------------------------------
     2. 桌面：对局中切换确认 + 确认后保留滑动动画
     --------------------------------------------------------------------- */
  await gotoGame('snake');
  await waitSnakeReady();
  await t.js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(160);
  await t.js(`document.querySelector('a[data-game-switch="number-merge"]').click(); true`);
  await sleep(180);
  const guardOpen = await t.js(`(() => ({
    open: document.querySelector('#game-switch-confirm').open,
    target: document.querySelector('[data-game-confirm-target]').textContent.trim(),
    hash: location.hash
  }))()`);
  t.check('1280 桌面：对局中点击切换标签先弹出确认框，不提前改路由',
    guardOpen.open && guardOpen.target === '霓虹 2048' && guardOpen.hash === '#game/snake',
    JSON.stringify(guardOpen));
  await t.js(`document.querySelector('[data-game-confirm-cancel]').click(); true`);
  await sleep(220);
  const guardCancel = await t.js(`(() => ({
    open: document.querySelector('#game-switch-confirm').open,
    hash: location.hash,
    status: document.querySelector('.mod-snake-root')?.dataset.state,
    indicatorReady: document.querySelector('.detail-game-switch__indicator').classList.contains('is-ready')
  }))()`);
  t.check('1280 桌面：取消后留在原对局并恢复运行',
    !guardCancel.open && guardCancel.hash === '#game/snake' && guardCancel.status === 'running' && guardCancel.indicatorReady,
    JSON.stringify(guardCancel));
  await t.js(`document.querySelector('a[data-game-switch="number-merge"]').click(); true`);
  await sleep(160);
  await t.js(`document.querySelector('[data-game-confirm-accept]').click(); true`);
  await t.waitFor(`location.hash === '#game/number-merge' && ${READY}`, 8000);
  await t.waitFor(`(() => { const i = document.querySelector('.detail-game-switch__indicator'); return Boolean(i) && i.classList.contains('is-ready') && !i.classList.contains('is-instant'); })()`, 6000);
  await sleep(650);
  checkBar('1280 桌面：确认放弃后切到霓虹 2048 且指示块对齐', await barInfo(), { mode: 'tabs', currentId: 'number-merge' });

  /* ---------------------------------------------------------------------
     3. 减弱动效 + 高对比
     --------------------------------------------------------------------- */
  await t.setReducedMotion(true);
  await gotoGame('snake');
  const reducedInit = await barInfo();
  t.check('减弱动效：指示块无过渡（transition 0s）', reducedInit.transition.startsWith('0s'), JSON.stringify({ transition: reducedInit.transition }));
  await t.js(`document.querySelector('a[data-game-switch="number-merge"]').click(); true`);
  await t.waitFor(`(() => { const i = document.querySelector('.detail-game-switch__indicator'); return Boolean(i) && i.classList.contains('is-ready') && !i.classList.contains('is-instant'); })()`, 6000);
  await sleep(220);
  const reducedAfter = await barInfo();
  checkBar('减弱动效：切换后指示块直接落位且对齐', reducedAfter, { mode: 'tabs', currentId: 'number-merge' });
  await t.setReducedMotion(false);

  await gotoGame('snake');
  const readSwitchLook = `(() => {
    const ind = document.querySelector('.detail-game-switch__indicator');
    const cur = document.querySelector('.detail-game-switch__item.is-current');
    const cs = getComputedStyle(ind); const cc = getComputedStyle(cur);
    return { indBg: cs.backgroundColor, indBorder: cs.borderColor, indShadow: cs.boxShadow, curBg: cc.backgroundColor, curColor: cc.color };
  })()`;
  const normalSwitch = await t.js(readSwitchLook);
  await t.js(`document.documentElement.dataset.contrast = 'high'; true`);
  await sleep(450);
  const hc = await t.js(readSwitchLook);
  t.check('静态渐变背景：游戏切换条指示块与当前项配色保持普通模式原样',
    JSON.stringify(hc) === JSON.stringify(normalSwitch),
    JSON.stringify({ normalSwitch, hc }));
  await t.js(`delete document.documentElement.dataset.contrast; true`);

  /* ---------------------------------------------------------------------
     4. 手机 / 横屏布局矩阵：不溢出，放不下自动收成下拉
     --------------------------------------------------------------------- */
  for (const [w, h, expectedMode, mobile] of [
    [844, 390, 'tabs', true],
    [390, 844, 'compact', true],
    [380, 682, 'compact', true],
    [360, 640, 'compact', true],
    [320, 568, 'compact', true]
  ]) {
    t.setViewport(w, h, { mobile, touch: mobile, dpr: 2 });
    await gotoGame('snake');
    const info = await barInfo();
    checkBar(`${w}×${h}：${expectedMode === 'compact' ? '自动收成下拉' : '标签 + 指示块'}且无溢出`, info, { mode: expectedMode, currentId: 'snake' });
    if (expectedMode === 'tabs') {
      t.check(`${w}×${h}：指示块与当前标签对齐，列表未溢出或仅容器内横滑`,
        info.listOverflow <= 1
          ? info.alignDelta <= 0.8
          : (info.alignDelta <= 0.8 && info.listClass.includes('has-overflow-right') && info.currentVisible),
        JSON.stringify({ listOverflow: info.listOverflow, alignDelta: info.alignDelta,
          listClass: info.listClass, currentVisible: info.currentVisible }));
    } else {
      t.check(`${w}×${h}：下拉触发器 44px、文案为当前游戏且完整落在切换条内`,
        info.trigger.height >= 44 && info.triggerText === 'GAME_01 · 霓虹贪吃蛇',
        JSON.stringify({ trigger: info.trigger, text: info.triggerText,intro: info.bar }));
    }
  }

  /* ---------------------------------------------------------------------
     5. 手机横屏 844×390 标签滑动（3 款游戏在 390 竖屏会自动收成下拉）
     --------------------------------------------------------------------- */
  t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await gotoGame('snake');
  const mobileSamples = await t.js(`(async () => {
    const out = [];
    const start = performance.now();
    const sample = () => {
      const ind = document.querySelector('.detail-game-switch__indicator');
      if (ind) {
        const r = ind.getBoundingClientRect();
        out.push({ t: Math.round(performance.now() - start), left: Math.round(r.left * 10) / 10, instant: ind.classList.contains('is-instant') });
      }
      if (performance.now() - start < 720) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    document.querySelector('a[data-game-switch="number-merge"]').click();
    await new Promise((resolve) => setTimeout(resolve, 880));
    return out;
  })()`);
  await sleep(100);
  const mobileAfter = await barInfo();
  const movingSamples = mobileSamples.filter((s) => s.t > 5 && !s.instant);
  const mStart = movingSamples.length ? Math.min(...movingSamples.map((s) => s.left)) : null;
  const mEnd = mobileAfter.indicator?.left ?? null;
  const mBetween = mStart === null ? 0 : movingSamples.filter((s) => s.left > mStart + 6 && s.left < mEnd - 6).length;
  checkBar('844×390 手机横屏：切换后指示块对齐霓虹 2048 且无溢出', mobileAfter, { mode: 'tabs', currentId: 'number-merge' });
  t.check('844×390 手机横屏：标签切换同样有中间滑动帧', mStart !== null && mBetween >= 2, JSON.stringify({ mStart, mEnd, mBetween }));

  /* ---------------------------------------------------------------------
     6. 360 紧凑下拉：底部面板点选切换 + 对局中确认回退
     --------------------------------------------------------------------- */
  t.setViewport(360, 640, { mobile: true, touch: true, dpr: 2 });
  await gotoGame('snake');
  await t.js(`document.querySelector('#detail-game-switch-select-trigger').click(); true`);
  await sleep(900);
  const sheet = await t.js(`(() => {
    const panel = document.getElementById('detail-game-switch-select-panel');
    const pr = panel.getBoundingClientRect();
    const opts = [...panel.querySelectorAll('.ui-select__option')];
    return {
      hidden: panel.hidden, mode: panel.dataset.mode,
      eyebrow: panel.querySelector('.ui-select__eyebrow').textContent.trim(),
      title: panel.querySelector('.ui-select__title').textContent.trim(),
      texts: opts.map((o) => o.textContent.trim()),
      selected: opts.filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.textContent.trim()),
      heights: opts.map((o) => +o.getBoundingClientRect().height.toFixed(1)),
      left: +pr.left.toFixed(1), right: +pr.right.toFixed(1), bottom: +pr.bottom.toFixed(1),
      vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth
    };
  })()`);
  t.check('360 紧凑模式：底部面板承载全部游戏、标题 GAME_SWITCH、选项 54px、无溢出',
    !sheet.hidden && sheet.mode === 'sheet' && sheet.eyebrow === 'GAME_SWITCH // 切换游戏' && sheet.title === '切换游戏'
    && JSON.stringify(sheet.texts) === JSON.stringify(['GAME_01 · 霓虹贪吃蛇', 'GAME_02 · 霓虹 2048', 'GAME_03 · 霓虹空当接龙', 'GAME_04 · 霓虹数独', 'GAME_05 · 神经反应实验室', 'GAME_06 · 吴一把', 'GAME_07 · 猫令如山', 'GAME_08 · 糖豆玩具枪', 'GAME_09 · 霓虹钓手', 'GAME_10 · 赛博垃圾桶', 'GAME_11 · 鲸吞万物', 'GAME_12 · 砖块方块'])
    && JSON.stringify(sheet.selected) === JSON.stringify(['GAME_01 · 霓虹贪吃蛇'])
    && sheet.heights.every((x) => x >= 54)
    && sheet.left >= -0.5 && sheet.right <= sheet.vw + 0.5 && sheet.bottom <= sheet.vh + 0.5
    && sheet.scrollW <= sheet.vw + 1,
    JSON.stringify(sheet));
  const optionRect = await t.js(`(() => { const r = document.querySelector('#detail-game-switch-select-panel .ui-select__option[data-value="number-merge"], #detail-game-switch-select-panel .ui-select__option[value="number-merge"]')?.getBoundingClientRect() || [...document.querySelectorAll('#detail-game-switch-select-panel .ui-select__option')][1].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await t.tapPoint(optionRect.x, optionRect.y);
  await t.waitFor(`location.hash === '#game/number-merge' && ${READY}`, 8000);
  await sleep(160);
  const compactAfter = await barInfo();
  checkBar('360 紧凑模式：点选霓虹 2048 后路由与触发器文案同步、无溢出', compactAfter, { mode: 'compact', currentId: 'number-merge' });
  t.check('360 紧凑模式：触发器显示 GAME_02 · 霓虹 2048，面板已关闭',
    compactAfter.triggerText === 'GAME_02 · 霓虹 2048'
    && await t.js(`document.getElementById('detail-game-switch-select-panel').hidden && document.querySelector('.ui-select__backdrop').hidden`),
    JSON.stringify({ text: compactAfter.triggerText }));

  // 360 紧凑模式对局中切换：确认框弹出时触发器应退回当前游戏，取消后原生值也回退
  await gotoGame('snake');
  await waitSnakeReady();
  await t.js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(160);
  await t.js(`document.querySelector('#detail-game-switch-select-trigger').click(); true`);
  await sleep(280);
  const opt2 = await t.js(`(() => { const r = [...document.querySelectorAll('#detail-game-switch-select-panel .ui-select__option')][1].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await t.tapPoint(opt2.x, opt2.y);
  await sleep(220);
  const compactGuard = await t.js(`(() => ({
    open: document.querySelector('#game-switch-confirm').open,
    value: document.getElementById('detail-game-switch-select').value,
    text: document.querySelector('#detail-game-switch-select-trigger .ui-select__value').textContent.trim(),
    hash: location.hash
  }))()`);
  t.check('360 紧凑模式：对局中选择其他游戏先弹确认框，触发器与原生值退回当前游戏',
    compactGuard.open && compactGuard.value === 'snake' && compactGuard.text === 'GAME_01 · 霓虹贪吃蛇' && compactGuard.hash === '#game/snake',
    JSON.stringify(compactGuard));
  await t.js(`document.querySelector('[data-game-confirm-cancel]').click(); true`);
  await sleep(180);
  const compactCancel = await t.js(`(() => ({
    open: document.querySelector('#game-switch-confirm').open,
    value: document.getElementById('detail-game-switch-select').value,
    status: document.querySelector('.mod-snake-root')?.dataset.state
  }))()`);
  t.check('360 紧凑模式：取消后继续当前对局且下拉保持贪吃蛇',
    !compactCancel.open && compactCancel.value === 'snake' && compactCancel.status === 'running',
    JSON.stringify(compactCancel));

  /* ---------------------------------------------------------------------
     7. 路由离开清理：面板 / 触发器 / 增强节点不残留
     --------------------------------------------------------------------- */
  t.setViewport(360, 640, { mobile: true, touch: true, dpr: 2 });
  await gotoGame('snake');
  await t.js(`document.querySelector('#detail-game-switch-select-trigger').click(); true`);
  await sleep(260);
  const hadPanel = await t.js(`Boolean(document.querySelector('.ui-select__panel:not([hidden])'))`);
  await t.js(`location.hash = '#about'; true`);
  await t.waitFor(`!document.querySelector('[data-game-switch-bar]') && !document.getElementById('detail-game-switch-select-trigger')`, 6000);
  await sleep(520);
  const cleanup = await t.js(`(() => ({
    hash: location.hash,
    switcherBar: document.querySelectorAll('[data-game-switch-bar]').length,
    selectTrigger: Boolean(document.getElementById('detail-game-switch-select-trigger')),
    openPanels: document.querySelectorAll('.ui-select__panel:not([hidden])').length,
    openBackdrops: document.querySelectorAll('.ui-select__backdrop:not([hidden])').length,
    htmlLocked: document.documentElement.classList.contains('ui-select-open'),
    bodyOverflow: document.body.style.overflow
  }))()`);
  t.check('360：打开切换下拉后直接切路由，面板关闭、增强节点清理、滚动锁解除',
    hadPanel && cleanup.hash === '#about' && cleanup.switcherBar === 0 && !cleanup.selectTrigger
    && cleanup.openPanels === 0 && cleanup.openBackdrops === 0 && !cleanup.htmlLocked && cleanup.bodyOverflow === '',
    JSON.stringify({ hadPanel, cleanup }));

  t.check('没有控制台 / 运行时错误', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);