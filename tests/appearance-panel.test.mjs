/**
 * 外观设置弹窗回归：
 * 1. 水波纹点击右侧列按钮时不再撑出横向滚动条（外层 overflow: clip + 内层滚动）；
 * 2. 主题强调色 / 阅读字号共享滑块在 420ms 内滑动并在 520ms 后对齐；
 * 3. 弹窗入场缩放期间首帧定位准确、重复打开不误播滑动；
 * 4. 静态渐变阅读、减弱动效、手机 390/320、矮视口与游戏确认弹窗同类加固。
 * 运行：node tests/appearance-panel.test.mjs --chrome <path>
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'appearance-panel' });
let code = 1;

async function mouseClick(x, y) {
  await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await t.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await t.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

try {
  const { js, sleep, waitFor, check } = t;

  const boxOf = (selector) => js(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  })()`);

  // 同一帧内同时量两个元素，避免入场动画进行中两次往返采样错位。
  const pairOf = (selectorA, selectorB) => js(`(() => {
    const read = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    };
    return { a: read(${JSON.stringify(selectorA)}), b: read(${JSON.stringify(selectorB)}) };
  })()`);

  const aligned = (a, b, tolerance = 1.2) => Boolean(a && b)
    && Math.abs(a.left - b.left) <= tolerance
    && Math.abs(a.top - b.top) <= tolerance
    && Math.abs(a.width - b.width) <= tolerance
    && Math.abs(a.height - b.height) <= tolerance;

  async function startRippleProbe(ms = 560) {
    await js(`(() => {
      window.__probe = { boxMax: 0, pageMax: 0, scrollLeftMax: 0, rippleSeen: false, rippleParent: '', programmatic: null };
      const d = document.querySelector('#appearance-dialog');
      const sc = d.querySelector('.appearance-scroll');
      const start = performance.now();
      window.__probeRun = { d, sc };
      const tick = () => {
        const p = window.__probe;
        if (!p) return;
        p.boxMax = Math.max(p.boxMax, sc.scrollWidth - sc.clientWidth);
        p.pageMax = Math.max(p.pageMax, document.documentElement.scrollWidth - innerWidth);
        p.scrollLeftMax = Math.max(p.scrollLeftMax, Math.abs(d.scrollLeft), Math.abs(sc.scrollLeft));
        const ripple = d.querySelector(':scope > .click-fx-ripple--dialog');
        if (ripple) { p.rippleSeen = true; p.rippleParent = ripple.parentElement.id || ripple.parentElement.tagName; }
        if (performance.now() - start < ${ms}) requestAnimationFrame(tick);
        else window.__probeRun = null;
      };
      tick();
      return true;
    })()`);
  }

  async function readProbe() {
    return js(`window.__probe`);
  }

  /* ======================================================================
     1. 桌面 1280：首开定位、点击右侧列、两套滑块、静态渐变阅读、再开不误播
     ====================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 900);
  await waitFor(`Boolean(document.querySelector('.appearance-trigger'))`, 5000);

  await js(`document.querySelector('.appearance-trigger').click(); true`);
  await sleep(45);
  const earlyPair = await pairOf('[data-accent-option="cyan"]', '.appearance-accent-indicator');
  const earlyCyanBtn = earlyPair.a;
  const earlyIndicator = earlyPair.b;
  await sleep(360);
  const cyanBtn = await boxOf('[data-accent-option="cyan"]');
  const initial = await boxOf('.appearance-accent-indicator');
  const initialInfo = await js(`(() => {
    const d = document.querySelector('#appearance-dialog');
    const ind = d.querySelector('.appearance-accent-indicator');
    const sc = d.querySelector('.appearance-scroll');
    return {
      overflow: getComputedStyle(d).overflow,
      transitionProperty: getComputedStyle(ind).transitionProperty,
      transitionDuration: getComputedStyle(ind).transitionDuration,
      box: [sc.scrollWidth, sc.clientWidth],
      directChild: ind.parentElement.classList.contains('appearance-accent-grid')
    };
  })()`);
  check('外观弹窗：入场动画缩放期间首开滑块即对齐，且外层 clip / 内层滚动结构完整',
    aligned(earlyIndicator, earlyCyanBtn)
    && aligned(initial, cyanBtn)
    && initialInfo.overflow === 'clip'
    && initialInfo.directChild
    && initialInfo.transitionProperty.includes('transform')
    && initialInfo.transitionDuration.split(',').some((d) => parseFloat(d) >= 0.4)
    && initialInfo.box[0] === initialInfo.box[1],
    JSON.stringify({ earlyCyanBtn, earlyIndicator, cyanBtn, initial, initialInfo }));

  // 真实鼠标点击赛博粉右侧（旧版稳定触发横向滚动条的位置）
  const pinkBtn = await boxOf('[data-accent-option="pink"]');
  await startRippleProbe(560);
  await mouseClick(pinkBtn.right - 12, pinkBtn.cy);
  await sleep(58);
  const accentDuring = await boxOf('.appearance-accent-indicator');
  await js(`(() => {
    const { d, sc } = window.__probeRun || {};
    if (!d) return false;
    d.scrollLeft = 40;
    sc.scrollLeft = 40;
    window.__probe.programmatic = { dLeft: d.scrollLeft, scLeft: sc.scrollLeft };
    return true;
  })()`);
  await sleep(500);
  const accentAfter = await boxOf('.appearance-accent-indicator');
  const pinkState = await js(`(() => {
    const d = document.querySelector('#appearance-dialog');
    const sc = d.querySelector('.appearance-scroll');
    const ind = d.querySelector('.appearance-accent-indicator');
    return {
      theme: document.documentElement.dataset.accent,
      checked: document.querySelector('[data-accent-option="pink"]').getAttribute('aria-checked'),
      indicatorOpacity: getComputedStyle(ind).opacity,
      dialogOverflow: getComputedStyle(d).overflow,
      box: [sc.scrollWidth, sc.clientWidth, sc.scrollLeft],
      dialogLeft: d.scrollLeft,
      saved: JSON.parse(localStorage.getItem('geekbase.appearance.v1') || '{}').accent
    };
  })()`);
  const accentProbe = await readProbe();
  const accentMid = accentDuring && accentDuring.left > cyanBtn.left + 4 && accentDuring.left < pinkBtn.left - 4;
  check('点击赛博粉右侧：水波纹被裁剪、无横向滚动条/跳动，滑块 58ms 在途且 520ms 对齐赛博粉',
    accentProbe.boxMax === 0
    && accentProbe.pageMax <= 0
    && accentProbe.scrollLeftMax === 0
    && accentProbe.rippleSeen
    && accentProbe.rippleParent === 'appearance-dialog'
    && accentProbe.programmatic?.dLeft === 0
    && accentProbe.programmatic?.scLeft === 0
    && accentMid
    && aligned(accentAfter, pinkBtn)
    && pinkState.theme === 'pink'
    && pinkState.saved === 'pink'
    && pinkState.checked === 'true'
    && pinkState.indicatorOpacity === '1'
    && pinkState.dialogOverflow === 'clip'
    && pinkState.box[0] === pinkState.box[1]
    && pinkState.box[2] === 0
    && pinkState.dialogLeft === 0,
    JSON.stringify({ accentProbe, accentDuring, accentAfter, pinkBtn, pinkState }));

  // 阅读字号：标准 -> 大（点击右侧大半区，继续覆盖真实水波纹）
  const stdBtn = await boxOf('[data-reading-option="std"]');
  const largeBtn = await boxOf('[data-reading-option="large"]');
  const readingBefore = await boxOf('.appearance-reading-indicator');
  await startRippleProbe(560);
  await mouseClick(largeBtn.right - 16, largeBtn.cy);
  await sleep(58);
  const readingDuring = await boxOf('.appearance-reading-indicator');
  await sleep(500);
  const readingAfter = await boxOf('.appearance-reading-indicator');
  const readingInfo = await js(`(() => {
    const sc = document.querySelector('#appearance-dialog .appearance-scroll');
    const ind = document.querySelector('.appearance-reading-indicator');
    const btn = document.querySelector('[data-reading-option="large"]');
    const s = getComputedStyle(btn);
    return {
      reading: document.documentElement.dataset.reading,
      checked: btn.getAttribute('aria-checked'),
      scBox: [sc.scrollWidth, sc.clientWidth, sc.scrollLeft],
      indicatorBg: getComputedStyle(ind).backgroundImage,
      indicatorRadius: getComputedStyle(ind).borderRadius,
      selectedBg: s.backgroundImage,
      selectedBorder: s.borderTopColor,
      selectedShadow: s.boxShadow
    };
  })()`);
  const readingProbe = await readProbe();
  check('阅读字号滑块：标准 → 大 中间帧在途、520ms 对齐，选中高亮仅由滑块绘制且无横向溢出',
    aligned(readingBefore, stdBtn)
    && readingDuring.left > stdBtn.left + 4
    && readingDuring.left < largeBtn.left - 4
    && aligned(readingAfter, largeBtn)
    && readingInfo.reading === 'large'
    && readingInfo.checked === 'true'
    && readingInfo.scBox[0] === readingInfo.scBox[1]
    && readingInfo.scBox[2] === 0
    && readingInfo.indicatorBg.includes('linear-gradient')
    && readingInfo.selectedBg === 'none'
    && readingInfo.selectedBorder === 'rgba(0, 0, 0, 0)'
    && readingInfo.selectedShadow === 'none'
    && readingProbe.boxMax === 0
    && readingProbe.rippleSeen,
    JSON.stringify({ readingBefore, readingDuring, readingAfter, stdBtn, largeBtn, readingInfo, readingProbe }));

  // 恢复默认（右侧）
  const resetBtn = await boxOf('[data-appearance-reset]');
  await startRippleProbe(560);
  await mouseClick(resetBtn.right - 12, resetBtn.cy);
  await sleep(540);
  const resetProbe = await readProbe();
  const resetState = await js(`({
    theme: document.documentElement.dataset.accent,
    reading: document.documentElement.dataset.reading,
    accentAligned: null
  })`);
  const resetAccent = await boxOf('.appearance-accent-indicator');
  const resetCyanBtn = await boxOf('[data-accent-option="cyan"]');
  check('恢复默认（右下角）：无横向滚动条，外观复位且滑块落回赛博青 / 标准',
    resetProbe.boxMax === 0 && resetProbe.pageMax <= 0 && resetProbe.rippleSeen
    && resetState.theme === 'cyan' && resetState.reading === 'std'
    && aligned(resetAccent, resetCyanBtn),
    JSON.stringify({ resetProbe, resetState, resetAccent, resetCyanBtn }));

  // 静态渐变背景：外观弹窗自身配色保持不变
  const readDialogControls = `(() => {
    const ind = getComputedStyle(document.querySelector('.appearance-accent-indicator'));
    const read = getComputedStyle(document.querySelector('.appearance-reading-indicator'));
    const sw = getComputedStyle(document.querySelector('[data-accent-option="cyan"]'));
    const rb = getComputedStyle(document.querySelector('[data-reading-option="std"]'));
    const accentRgb = getComputedStyle(document.documentElement).getPropertyValue('--cyan-rgb').trim();
    return {
      indBg: ind.backgroundColor, indImage: ind.backgroundImage, indBorder: ind.borderTopColor,
      readBg: read.backgroundColor, readImage: read.backgroundImage,
      swBg: sw.backgroundColor, swBorder: sw.borderTopColor,
      rbBg: rb.backgroundColor, accentRgb
    };
  })()`;
  await sleep(120);
  const normalHc = await js(readDialogControls);
  await js(`document.documentElement.dataset.contrast = 'high'; true`);
  await sleep(260);
  const hc = await js(readDialogControls);
  await js(`delete document.documentElement.dataset.contrast; true`);
  await sleep(120);
  check('静态渐变背景：外观弹窗滑块与按钮配色保持普通模式原样',
    JSON.stringify(hc) === JSON.stringify(normalHc),
    JSON.stringify({ normalHc, hc }));

  // 再次打开：已保存赛博青也应瞬时对齐，不出现从旧位置滑入
  await js(`document.querySelector('[data-appearance-close]').click(); true`);
  await sleep(320);
  await js(`document.querySelector('.appearance-trigger').click(); true`);
  await sleep(45);
  const reopenPair = await pairOf('[data-accent-option="cyan"]', '.appearance-accent-indicator');
  const reopenIndicator = reopenPair.b;
  const reopenBtn = reopenPair.a;
  check('重复打开外观弹窗：滑块瞬时落在当前已选赛博青，不误播滑动动画',
    aligned(reopenIndicator, reopenBtn),
    JSON.stringify({ reopenIndicator, reopenBtn }));

  // 减弱动效：切换主题色 / 字号直接落位
  await t.setReducedMotion(true);
  await sleep(120);
  const violetBtn = await boxOf('[data-accent-option="violet"]');
  await mouseClick(violetBtn.cx, violetBtn.cy);
  await sleep(40);
  const rmIndicator = await boxOf('.appearance-accent-indicator');
  const xlargeBtn = await boxOf('[data-reading-option="xlarge"]');
  await mouseClick(xlargeBtn.cx, xlargeBtn.cy);
  await sleep(40);
  const rmReadingIndicator = await boxOf('.appearance-reading-indicator');
  const rmState = await js(`({
    theme: document.documentElement.dataset.accent,
    reading: document.documentElement.dataset.reading,
    accentDuration: getComputedStyle(document.querySelector('.appearance-accent-indicator')).transitionDuration,
    readingDuration: getComputedStyle(document.querySelector('.appearance-reading-indicator')).transitionDuration
  })`);
  await t.setReducedMotion(false);
  await sleep(160);
  check('减弱动效：切换霓虹紫与特大字号时两套滑块直接落位（40ms 已对齐）',
    rmState.theme === 'violet'
    && rmState.reading === 'xlarge'
    && aligned(rmIndicator, violetBtn)
    && aligned(rmReadingIndicator, xlargeBtn)
    && rmState.accentDuration.split(',').every((d) => parseFloat(d) === 0)
    && rmState.readingDuration.split(',').every((d) => parseFloat(d) === 0),
    JSON.stringify({ rmState, rmIndicator, violetBtn, rmReadingIndicator, xlargeBtn }));

  /* ======================================================================
     2. 游戏确认弹窗同结构加固
     ====================================================================== */
  const confirmInfo = await js(`(() => {
    const d = document.getElementById('game-switch-confirm');
    d.showModal();
    const sc = d.querySelector('.game-confirm__scroll');
    const panel = d.querySelector('.game-confirm__panel');
    const info = {
      overflow: getComputedStyle(d).overflow,
      hasScroll: Boolean(sc),
      hasPanel: Boolean(panel),
      box: sc ? [sc.scrollWidth, sc.clientWidth] : null,
      layers: d.children.length
    };
    d.close();
    return info;
  })()`);
  check('游戏确认弹窗：外层同样 overflow: clip，滚动职责交给 .game-confirm__scroll',
    confirmInfo.overflow === 'clip'
    && confirmInfo.hasScroll
    && confirmInfo.hasPanel
    && confirmInfo.layers === 1
    && confirmInfo.box[0] === confirmInfo.box[1],
    JSON.stringify(confirmInfo));

  /* ======================================================================
     3. 手机 390 / 320 与矮视口
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('portals', 900);
  await js(`document.querySelector('.appearance-fab').click(); true`);
  await sleep(360);
  const mActiveSel = await js(`(() => {
    const el = [...document.querySelectorAll('[data-accent-option][aria-checked="true"]')][0];
    return el ? '[data-accent-option="' + el.dataset.accentOption + '"]' : '[data-accent-option="cyan"]';
  })()`);
  const mStart = await boxOf(mActiveSel);
  const mPink = await boxOf('[data-accent-option="pink"]');
  const mInit = await boxOf('.appearance-accent-indicator');
  await startRippleProbe(560);
  await mouseClick(mPink.right - 16, mPink.cy);
  await sleep(58);
  const mDuring = await boxOf('.appearance-accent-indicator');
  await sleep(500);
  const mAfter = await boxOf('.appearance-accent-indicator');
  const mProbe = await readProbe();
  const mInfo = await js(`(() => {
    const d = document.querySelector('#appearance-dialog');
    const sc = d.querySelector('.appearance-scroll');
    return {
      theme: document.documentElement.dataset.accent,
      overflow: getComputedStyle(d).overflow,
      box: [sc.scrollWidth, sc.clientWidth, sc.scrollLeft],
      page: [document.documentElement.scrollWidth, innerWidth],
      dialogLeft: d.scrollLeft
    };
  })()`);
  check('390 手机：点击赛博粉右侧无滚动条且无横向溢出，滑块 58ms 在途 / 520ms 对齐',
    aligned(mInit, mStart)
    && mDuring.left > mStart.left + 4
    && mDuring.left < mPink.left - 4
    && aligned(mAfter, mPink)
    && mProbe.boxMax === 0
    && mProbe.pageMax <= 0
    && mProbe.rippleSeen
    && mInfo.theme === 'pink'
    && mInfo.overflow === 'clip'
    && mInfo.box[0] === mInfo.box[1]
    && mInfo.box[2] === 0
    && mInfo.page[0] <= mInfo.page[1] + 1
    && mInfo.dialogLeft === 0,
    JSON.stringify({ mActiveSel, mStart, mPink, mInit, mDuring, mAfter, mProbe, mInfo }));

  await js(`document.querySelector('[data-appearance-close]').click(); true`);
  await sleep(300);
  await t.setViewport(320, 700, { mobile: true, touch: true, dpr: 2 });
  await t.goto('portals', 900);
  await js(`document.querySelector('.appearance-fab').click(); true`);
  await sleep(360);
  const small = await js(`(() => {
    const d = document.querySelector('#appearance-dialog');
    const sc = d.querySelector('.appearance-scroll');
    const grid = d.querySelector('.appearance-accent-grid');
    const seg = d.querySelector('.appearance-segment');
    const preview = d.querySelector('.appearance-wallpaper-preview');
    const swatch = d.querySelector('.appearance-wallpaper-preview__swatch');
    const r = d.getBoundingClientRect();
    return {
      overflow: getComputedStyle(d).overflow,
      box: [sc.scrollWidth, sc.clientWidth],
      grid: [grid.scrollWidth, grid.clientWidth],
      seg: [seg.scrollWidth, seg.clientWidth],
      preview: preview && swatch ? [preview.scrollWidth, preview.clientWidth, swatch.getBoundingClientRect().width] : null,
      dialog: [r.left, r.right, innerWidth],
      page: [document.documentElement.scrollWidth, innerWidth]
    };
  })()`);
  check('320 手机：外观弹窗五色网格、字号分段与壁纸预览条均不横向溢出，页面也无横向滚动',
    small.overflow === 'clip'
    && small.box[0] === small.box[1]
    && small.grid[0] === small.grid[1]
    && small.seg[0] === small.seg[1]
    && Boolean(small.preview)
    && small.preview[0] === small.preview[1]
    && small.preview[2] > 200
    && small.dialog[0] >= -0.5 && small.dialog[1] <= small.dialog[2] + 0.5
    && small.page[0] <= small.page[1] + 1,
    JSON.stringify(small));

  // 矮视口：外层裁剪但内层仍能纵向滚动
  await t.setViewport(700, 430, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 900);
  await js(`document.querySelector('.appearance-trigger').click(); true`);
  await sleep(360);
  const short = await js(`(() => {
    const d = document.querySelector('#appearance-dialog');
    const sc = d.querySelector('.appearance-scroll');
    const before = sc.scrollTop;
    sc.scrollTop = 999;
    const after = sc.scrollTop;
    return {
      overflow: getComputedStyle(d).overflow,
      scroll: [sc.scrollHeight, sc.clientHeight, before, after],
      box: [sc.scrollWidth, sc.clientWidth],
      dialog: [d.scrollHeight, d.clientHeight],
      page: [document.documentElement.scrollWidth, innerWidth]
    };
  })()`);
  check('矮视口 700×430：外层 overflow: clip，内层 .appearance-scroll 仍可纵向滚动且无横向溢出',
    short.overflow === 'clip'
    && short.scroll[0] > short.scroll[1]
    && short.scroll[2] === 0
    && short.scroll[3] > 20
    && short.box[0] === short.box[1]
    && short.dialog[0] === short.dialog[1]
    && short.page[0] <= short.page[1] + 1,
    JSON.stringify(short));

  check('外观弹窗交互与控制台无异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);