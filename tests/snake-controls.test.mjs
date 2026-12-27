/**
 * 霓虹贪吃蛇手机端操控面板（方案3 + 下方竖排文字/图标按钮）回归：
 * - 手机竖屏保留 NEON_SNAKE.EXE 标题行与状态胶囊，顶部 chrome 略收紧；卡片始终满宽，只有方形棋盘按高度居中缩放；
 * - 下方控制面板为倒 T 形方向键（↑ 在上，← ↓ → 在下，48px），暂停 / 重开上下两排在面板右侧，带图标和文字；
 * - 380×682（小米17 浏览器真实可用视口）卡片 358 满宽、棋盘 326 居中、全部内容一屏内；
 * - 390×722 启动后标题 / 分数 / 模式栏 / 棋盘 / 方向键 / 暂停重开全部在一屏内且棋盘保持 362 满宽；
 * - 320×568 极窄屏保留标题、44px 倒 T 方向键与 88×44 文字按钮，棋盘等比缩小以保证一屏；
 * - 844×390 矮横屏保留棋盘 + 方向键左右并排与侧栏按钮；1280 桌面基线不变；
 * - 五套主题 / 高对比 / 减弱动效 / 竖屏 ↔ 横屏旋转。
 * 运行：node tests/snake-controls.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'snake-controls' });
let code = 1;

try {
  const { js, check, waitFor, sleep } = t;

  const rectExpr = (selector) => `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
  })()`;

  async function openRoute(route, rootSelector) {
    await t.goto(route, 180);
    await waitFor(`Boolean(document.querySelector(${JSON.stringify(rootSelector)}))`, 8000, 50);
    await sleep(260);
  }

  async function ensureClassicSnake() {
    await js(`(() => {
      const root = document.querySelector('.mod-snake-root');
      const classic = document.querySelector('.mod-snake-mode-button[data-mode="classic"]');
      if (root && classic && root.dataset.mode !== 'classic') classic.click();
      return true;
    })()`);
    await sleep(140);
  }

  async function mergeBoardWidth(width, height) {
    await t.setViewport(width, height, { mobile: true });
    await openRoute('game/number-merge', '.mod-number-merge-root');
    const metrics = await js(`(${rectExpr('.mod-number-merge-board')})`);
    return metrics ? metrics.width : 0;
  }

  async function readDpadRow() {
    return js(`(() => {
      const panel = ${rectExpr('.mod-snake-panel--controls')};
      const buttons = [...document.querySelectorAll('.mod-snake-dpad-button')].map((el) => {
        const b = el.getBoundingClientRect();
        return { dir: el.dataset.dir, left: Math.round(b.left), top: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) };
      });
      const core = document.querySelector('.mod-snake-dpad-core');
      return {
        panel,
        buttons,
        coreDisplay: getComputedStyle(core).display,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    })()`);
  }

  /* ======================================================================
     1. 1280 桌面基线：按钮仍在工具栏、标题代码与中心装饰不变
     ====================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await openRoute('game/snake', '.mod-snake-root');
  await ensureClassicSnake();
  const desktop = await js(`(() => {
    const head = document.querySelector('.mod-snake-board-head');
    const code = document.querySelector('.mod-snake-code');
    const actions = document.querySelector('.mod-snake-actions');
    const core = document.querySelector('.mod-snake-dpad-core');
    const label = document.querySelector('.mod-snake-dpad-core-label');
    const tips = document.querySelector('.mod-snake-control-tips');
    return {
      actionsParent: actions && actions.parentElement ? actions.parentElement.className : '',
      headDisplay: head ? getComputedStyle(head).display : 'missing',
      codeDisplay: code ? getComputedStyle(code).display : 'missing',
      name: document.querySelector('.mod-snake-name')?.textContent,
      labelDisplay: label ? getComputedStyle(label).display : 'missing',
      tipsDisplay: tips ? getComputedStyle(tips).display : 'missing',
      coreBefore: core ? getComputedStyle(core, '::before').content : 'missing',
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  check(
    '1280 桌面：暂停 / 重开仍在工具栏，标题代码与中心圆环装饰保持原样',
    desktop.actionsParent.includes('mod-snake-toolbar')
      && desktop.headDisplay === 'flex'
      && desktop.codeDisplay !== 'none'
      && desktop.name === 'NEON_SNAKE.EXE'
      && desktop.labelDisplay === 'none'
      && desktop.tipsDisplay === 'none'
      && desktop.coreBefore !== 'none'
      && !desktop.overflow,
    JSON.stringify(desktop)
  );

  /* ======================================================================
     2. 390 手机竖屏：标题行、棋盘满宽对齐 2048、模式栏按钮、单行方向键
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true });
  await openRoute('game/snake', '.mod-snake-root');
  await ensureClassicSnake();
  const snake390 = await js(`(() => {
    const r = ${rectExpr('.mod-snake-board')};
    const layout = ${rectExpr('.mod-snake-layout')};
    const head = document.querySelector('.mod-snake-board-head');
    const code = document.querySelector('.mod-snake-code');
    const status = document.querySelector('.mod-snake-status');
    const actions = document.querySelector('.mod-snake-actions');
    const pause = document.querySelector('#mod-snake-pause-button');
    const reset = document.querySelector('#mod-snake-reset');
    const core = document.querySelector('.mod-snake-dpad-core');
    const coreLabel = document.querySelector('.mod-snake-dpad-core-label');
    const tips = document.querySelector('.mod-snake-control-tips');
    const controlActions = document.querySelector('#mod-snake-control-actions');
    const modeStatus = document.querySelector('#mod-snake-mode-status');
    const actionRects = [pause, reset].map((el) => {
      const b = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        w: b.width, h: b.height, top: b.top, bottom: b.bottom,
        aria: el.getAttribute('aria-label'), display: cs.display,
        fontSize: cs.fontSize, text: el.textContent.replace(/\s+/g, ' ').trim()
      };
    });
    return {
      board: r, layout,
      headDisplay: getComputedStyle(head).display,
      codeDisplay: getComputedStyle(code).display,
      name: document.querySelector('.mod-snake-name').textContent,
      statusText: document.querySelector('.mod-snake-status-label').textContent,
      statusDisplay: getComputedStyle(status).display,
      actionsParent: actions.parentElement.className,
      actionsDir: getComputedStyle(actions).flexDirection,
      modeStatusDisplay: getComputedStyle(modeStatus).display,
      actionRects,
      coreTag: core.tagName,
      coreHidden: core.getAttribute('aria-hidden'),
      coreLabel: coreLabel.textContent.trim(),
      coreBefore: getComputedStyle(core, '::before').content,
      coreButtons: core.querySelectorAll('button').length,
      tipsDisplay: getComputedStyle(tips).display,
      tipsText: tips.textContent.replace(/\\s+/g, ' ').trim(),
      hintDisplay: getComputedStyle(document.querySelector('.mod-snake-portrait-hint')).display,
      hintText: document.querySelector('.mod-snake-portrait-hint').textContent.trim(),
      tipsRect: ${rectExpr('.mod-snake-control-tips')},
      panelRect: ${rectExpr('.mod-snake-panel--controls')},
      actionsInPanel: Boolean(actions.closest('.mod-snake-panel--controls')),
      controlActionsDisplay: getComputedStyle(controlActions).display,
      titleDisplay: getComputedStyle(document.querySelector('.mod-snake-control-title')).display,
      kickerDisplay: getComputedStyle(document.querySelector('.mod-snake-control-kicker')).display,
      copyDisplay: getComputedStyle(document.querySelector('.mod-snake-control-copy')).display,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  const merge390Width = await mergeBoardWidth(390, 844);
  await openRoute('game/snake', '.mod-snake-root');
  await ensureClassicSnake();
  const row390 = await readDpadRow();

  check(
    '390 贪吃蛇：恢复 NEON_SNAKE.EXE 标题行与状态胶囊，隐藏 ARCADE 小字，棋盘宽度对齐 2048 卡片',
    snake390.headDisplay === 'flex'
      && snake390.codeDisplay === 'none'
      && snake390.name === 'NEON_SNAKE.EXE'
      && snake390.statusDisplay !== 'none'
      && snake390.statusText === '待机'
      && Math.abs(snake390.board.width - merge390Width) <= 1
      && Math.abs(snake390.board.width - snake390.layout.width) <= 1
      && !snake390.overflow,
    JSON.stringify({ snake390, merge390Width })
  );

  check(
    '390 贪吃蛇：暂停 / 重开在下方控制面板右侧上下两排，104×48 图标+文字按钮、aria-label 正确，模式栏右侧为滑动提示',
    snake390.actionsParent.includes('mod-snake-control-actions')
      && snake390.actionsInPanel
      && snake390.actionsDir === 'column'
      && snake390.modeStatusDisplay === 'none'
      && snake390.hintDisplay !== 'none'
      && snake390.hintText === '滑动棋盘也能转向'
      && snake390.actionRects.every((item) => item.w >= 100 && item.h >= 48 && item.display !== 'none')
      && snake390.actionRects.every((item) => parseFloat(item.fontSize) >= 11.5)
      && snake390.actionRects[0].aria === '暂停'
      && snake390.actionRects[1].aria === '重开'
      && snake390.actionRects[0].text === '暂停'
      && snake390.actionRects[1].text === '重开'
      && snake390.actionRects[1].top >= snake390.actionRects[0].bottom + 2
      && snake390.board.left - 1 <= snake390.panelRect.left
      && snake390.panelRect.right <= snake390.board.right + 1,
    JSON.stringify({ actionsParent: snake390.actionsParent, actionsDir: snake390.actionsDir, actionRects: snake390.actionRects, hint: snake390.hintText })
  );

  check(
    '390 贪吃蛇：控制面板为倒 T 形方向键（↑ 在上，← ↓ → 在下，48px），伪中心键隐藏，面板高度 ≤ 120px',
    snake390.tipsDisplay === 'none'
      && snake390.titleDisplay !== 'none'
      && snake390.controlActionsDisplay !== 'none'
      && row390.buttons.length === 4
      && row390.buttons.every((item) => item.w === 48 && item.h === 48)
      && row390.buttons.find((item) => item.dir === 'up').top
        < row390.buttons.find((item) => item.dir === 'left').top
      && row390.buttons.find((item) => item.dir === 'left').top === row390.buttons.find((item) => item.dir === 'down').top
      && row390.buttons.find((item) => item.dir === 'down').top === row390.buttons.find((item) => item.dir === 'right').top
      && row390.buttons.find((item) => item.dir === 'left').left
        < row390.buttons.find((item) => item.dir === 'down').left
      && row390.buttons.find((item) => item.dir === 'down').left
        < row390.buttons.find((item) => item.dir === 'right').left
      && Math.abs(row390.buttons.find((item) => item.dir === 'up').left - row390.buttons.find((item) => item.dir === 'down').left) <= 1
      && snake390.coreTag === 'SPAN'
      && snake390.coreHidden === 'true'
      && snake390.coreButtons === 0
      && snake390.coreBefore === 'none'
      && snake390.coreLabel === 'SWIPE'
      && row390.coreDisplay === 'none'
      && snake390.panelRect.bottom - snake390.panelRect.top <= 120
      && !snake390.overflow,
    JSON.stringify({ row390, snake390: { panel: snake390.panelRect, hints: snake390.hintDisplay, core: row390.coreDisplay } })
  );

  // 交互：从模式栏暂停 / 继续 / 重开，并验证方向键可点
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(170);
  const running = await js(`(() => ({
    status: document.querySelector('.mod-snake-status-label').textContent,
    pausedHidden: document.querySelector('#mod-snake-pause').hidden,
    pauseAria: document.querySelector('#mod-snake-pause-button').getAttribute('aria-label'),
    pauseDisabled: document.querySelector('#mod-snake-pause-button').disabled
  }))()`);
  await js(`document.querySelector('#mod-snake-pause-button').click(); true`);
  await sleep(110);
  const paused = await js(`(() => ({
    status: document.querySelector('.mod-snake-status-label').textContent,
    pausedHidden: document.querySelector('#mod-snake-pause').hidden,
    pauseAria: document.querySelector('#mod-snake-pause-button').getAttribute('aria-label'),
    pauseLabel: document.querySelector('#mod-snake-pause-label').textContent
  }))()`);
  await js(`document.querySelector('#mod-snake-pause-button').click(); true`);
  await sleep(110);
  const resumed = await js(`(() => ({
    status: document.querySelector('.mod-snake-status-label').textContent,
    pausedHidden: document.querySelector('#mod-snake-pause').hidden,
    pauseAria: document.querySelector('#mod-snake-pause-button').getAttribute('aria-label')
  }))()`);
  await js(`document.querySelector('#mod-snake-reset').click(); true`);
  await sleep(140);
  const afterReset = await js(`(() => ({
    status: document.querySelector('.mod-snake-status-label').textContent,
    score: document.querySelector('#mod-snake-score').textContent,
    pauseDisabled: document.querySelector('#mod-snake-pause-button').disabled,
    boardWidth: document.querySelector('.mod-snake-board').getBoundingClientRect().width,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1
  }))()`);
  check(
    '390 贪吃蛇：模式栏暂停 / 继续 / 重开可用，重开后保持满宽棋盘',
    running.status === '运行中'
      && running.pausedHidden === true
      && running.pauseAria === '暂停'
      && !running.pauseDisabled
      && paused.status === '已暂停'
      && paused.pausedHidden === false
      && paused.pauseAria === '继续'
      && paused.pauseLabel === '继续'
      && resumed.status === '运行中'
      && resumed.pausedHidden === true
      && resumed.pauseAria === '暂停'
      && afterReset.status === '运行中'
      && afterReset.score === '000'
      && !afterReset.pauseDisabled
      && Math.abs(afterReset.boardWidth - merge390Width) <= 1
      && !afterReset.overflow,
    JSON.stringify({ running, paused, resumed, afterReset })
  );

  /* ======================================================================
     3. 390×722（含浏览器工具栏的真实可用视口）：启动后一屏完整显示
     ====================================================================== */
  await t.setViewport(390, 722, { mobile: true });
  await openRoute('game/snake', '.mod-snake-root');
  await ensureClassicSnake();
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(760);
  const oneScreen390 = await js(`(() => {
    const header = document.querySelector('.site-header');
    const headerBottom = header ? Math.round(header.getBoundingClientRect().bottom) : 0;
    const rect = (s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) };
    };
    return {
      viewportH: window.innerHeight,
      viewportW: window.innerWidth,
      scrollY: Math.round(window.scrollY),
      headerBottom,
      status: document.querySelector('.mod-snake-status-label').textContent,
      head: rect('.mod-snake-board-head'),
      scores: rect('.mod-snake-scores'),
      modebar: rect('.mod-snake-modebar'),
      board: rect('.mod-snake-board'),
      canvas: rect('.mod-snake-canvas-wrap'),
      panel: rect('.mod-snake-panel--controls'),
      dpadTops: [...document.querySelectorAll('.mod-snake-dpad-button')].map((el) => Math.round(el.getBoundingClientRect().top)),
      dpadBottoms: [...document.querySelectorAll('.mod-snake-dpad-button')].map((el) => Math.round(el.getBoundingClientRect().bottom)),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  check(
    '390×722 真实可用视口：启动后标题行 / 分数 / 模式栏 / 棋盘 / 倒 T 方向键 / 暂停重开全部在一屏内，棋盘仍与 2048 同宽',
    oneScreen390.status === '运行中'
      && oneScreen390.head.top >= oneScreen390.headerBottom - 1
      && oneScreen390.scores.top >= oneScreen390.head.bottom - 1
      && oneScreen390.modebar.top >= oneScreen390.scores.bottom - 1
      && oneScreen390.canvas.top >= oneScreen390.head.top
      && oneScreen390.panel.top >= oneScreen390.board.bottom - 1
      && oneScreen390.panel.bottom <= oneScreen390.viewportH - 4
      && oneScreen390.dpadTops.every((top) => top >= 0)
      && oneScreen390.dpadBottoms.every((bottom) => bottom <= oneScreen390.viewportH - 4)
      && Math.abs(oneScreen390.board.w - merge390Width) <= 1
      && !oneScreen390.overflow,
    JSON.stringify(oneScreen390)
  );

  /* ======================================================================
     3b. 380×682 小米17 浏览器真实可用视口：方案3（卡片满宽 + 棋盘居中）
     ====================================================================== */
  await t.setViewport(380, 682, { mobile: true });
  await openRoute('game/snake', '.mod-snake-root');
  await ensureClassicSnake();
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(760);
  const xiaomi380 = await js(`(() => {
    const rect = (s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) };
    };
    const header = document.querySelector('.site-header');
    const actions = document.querySelector('.mod-snake-actions');
    const pause = document.querySelector('#mod-snake-pause-button');
    const reset = document.querySelector('#mod-snake-reset');
    return {
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
      headerBottom: header ? Math.round(header.getBoundingClientRect().bottom) : 0,
      status: document.querySelector('.mod-snake-status-label').textContent,
      layout: rect('.mod-snake-layout'),
      board: rect('.mod-snake-board'),
      canvas: rect('.mod-snake-canvas-wrap'),
      panel: rect('.mod-snake-panel--controls'),
      pause: rect('#mod-snake-pause-button'),
      reset: rect('#mod-snake-reset'),
      actionsDir: getComputedStyle(actions).flexDirection,
      pauseFont: getComputedStyle(pause).fontSize,
      resetFont: getComputedStyle(reset).fontSize,
      pauseText: pause.textContent.replace(/\s+/g, ' ').trim(),
      resetText: reset.textContent.replace(/\s+/g, ' ').trim(),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  check(
    '380×682 小米17 视口：卡片 358 满宽、棋盘 326 居中，暂停 / 重开上下两排带图标文字，整块一屏完整',
    xiaomi380.status === '运行中'
      && Math.abs(xiaomi380.board.w - xiaomi380.layout.w) <= 1
      && xiaomi380.board.w >= 357
      && xiaomi380.canvas.w >= 324 && xiaomi380.canvas.w <= 328
      && xiaomi380.canvas.w === xiaomi380.canvas.h
      && Math.abs((xiaomi380.canvas.left - xiaomi380.board.left) - (xiaomi380.board.right - xiaomi380.canvas.right)) <= 2
      && xiaomi380.board.top >= xiaomi380.headerBottom - 1
      && xiaomi380.panel.top >= xiaomi380.board.bottom - 1
      && xiaomi380.panel.bottom <= xiaomi380.viewportH - 8
      && xiaomi380.actionsDir === 'column'
      && xiaomi380.pause.w >= 100 && xiaomi380.pause.h >= 48
      && xiaomi380.reset.w >= 100 && xiaomi380.reset.h >= 48
      && xiaomi380.reset.top >= xiaomi380.pause.bottom + 2
      && parseFloat(xiaomi380.pauseFont) >= 11.5
      && parseFloat(xiaomi380.resetFont) >= 11.5
      && xiaomi380.pauseText === '暂停'
      && xiaomi380.resetText === '重开'
      && !xiaomi380.overflow,
    JSON.stringify(xiaomi380)
  );

  /* ======================================================================
     4. 320 小屏竖屏：保持标题与 44px 方向键，必要时只缩小棋盘以确保一屏
     ====================================================================== */
  await t.setViewport(320, 568, { mobile: true });
  await openRoute('game/snake', '.mod-snake-root');
  await ensureClassicSnake();
  const snake320Idle = await js(`(() => {
    const board = ${rectExpr('.mod-snake-board')};
    const layout = ${rectExpr('.mod-snake-layout')};
    const pause = ${rectExpr('#mod-snake-pause-button')};
    const reset = ${rectExpr('#mod-snake-reset')};
    const modebar = ${rectExpr('.mod-snake-modebar')};
    const panel = ${rectExpr('.mod-snake-panel--controls')};
    const tips = ${rectExpr('.mod-snake-control-tips')};
    return {
      board, layout, pause, reset, modebar, panel, tips,
      headDisplay: getComputedStyle(document.querySelector('.mod-snake-board-head')).display,
      name: document.querySelector('.mod-snake-name').textContent,
      actionsParent: document.querySelector('.mod-snake-actions').parentElement.className,
      actionsInPanel: Boolean(document.querySelector('.mod-snake-actions').closest('.mod-snake-panel--controls')),
      dpadSizes: [...document.querySelectorAll('.mod-snake-dpad-button')].map((el) => {
        const b = el.getBoundingClientRect();
        return { w: b.width, h: b.height };
      }),
      tipsDisplay: getComputedStyle(document.querySelector('.mod-snake-control-tips')).display,
      tipsRight: tips.right,
      panelRight: panel.right,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(760);
  const snake320Play = await js(`(() => {
    const rect = (s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) };
    };
    const header = document.querySelector('.site-header');
    return {
      viewportH: window.innerHeight,
      viewportW: window.innerWidth,
      headerBottom: header ? Math.round(header.getBoundingClientRect().bottom) : 0,
      scrollY: Math.round(window.scrollY),
      status: document.querySelector('.mod-snake-status-label').textContent,
      head: rect('.mod-snake-board-head'),
      board: rect('.mod-snake-board'),
      panel: rect('.mod-snake-panel--controls'),
      buttons: [...document.querySelectorAll('.mod-snake-dpad-button')].map((el) => {
        const b = el.getBoundingClientRect();
        return { top: Math.round(b.top), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) };
      }),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  check(
    '320 贪吃蛇：保留标题行、44px 倒 T 方向键与右侧上下文字按钮，卡片满宽、棋盘等比缩到刚好一屏',
    snake320Idle.headDisplay === 'flex'
      && snake320Idle.name === 'NEON_SNAKE.EXE'
      && snake320Idle.actionsParent.includes('mod-snake-control-actions')
      && snake320Idle.actionsInPanel
      && Math.abs(snake320Idle.board.width - snake320Idle.layout.width) <= 1
      && snake320Idle.board.width >= 290
      && snake320Idle.pause.width >= 84 && snake320Idle.pause.height >= 44
      && snake320Idle.reset.width >= 84 && snake320Idle.reset.height >= 44
      && snake320Idle.reset.top >= snake320Idle.pause.bottom + 1
      && snake320Idle.modebar.right <= snake320Idle.board.right + 1
      && snake320Idle.tipsDisplay === 'none'
      && snake320Idle.dpadSizes.length === 4
      && snake320Idle.dpadSizes.every((item) => item.w >= 44 && item.h >= 44)
      && !snake320Idle.overflow,
    JSON.stringify({ snake320Idle })
  );
  check(
    '320×568：启动后标题行、分数、模式栏、棋盘与方向键全部在一屏内，无需纵向滚动',
    snake320Play.status === '运行中'
      && snake320Play.head.top >= snake320Play.headerBottom - 1
      && snake320Play.panel.top >= snake320Play.board.bottom - 1
      && snake320Play.panel.bottom <= snake320Play.viewportH - 4
      && snake320Play.buttons.every((item) => item.top >= 0 && item.bottom <= snake320Play.viewportH - 4)
      && snake320Play.buttons.every((item) => item.w >= 44 && item.h >= 44)
      && snake320Play.panel.left <= snake320Play.board.left + 1
      && snake320Play.panel.right >= snake320Play.board.right - 1
      && snake320Play.panel.left >= 0
      && snake320Play.panel.right <= snake320Play.viewportW + 1
      && !snake320Play.overflow,
    JSON.stringify(snake320Play)
  );

  /* ======================================================================
     5. 844×390 矮横屏：保留原棋盘 + 方向键左右并排与侧栏按钮
     ====================================================================== */
  await t.setViewport(844, 390, { mobile: true });
  await openRoute('game/snake', '.mod-snake-root');
  await ensureClassicSnake();
  const landscapeSnake = await js(`(() => {
    const board = ${rectExpr('.mod-snake-board')};
    const panel = ${rectExpr('.mod-snake-panel--controls')};
    const actions = document.querySelector('.mod-snake-actions');
    const controlActions = document.querySelector('#mod-snake-control-actions');
    return {
      board, panel,
      actionsParent: actions.parentElement.className,
      controlActionsDisplay: getComputedStyle(controlActions).display,
      headDisplay: getComputedStyle(document.querySelector('.mod-snake-board-head')).display,
      tipsDisplay: getComputedStyle(document.querySelector('.mod-snake-control-tips')).display,
      buttons: [...actions.querySelectorAll('.mod-snake-button')].map((el) => {
        const b = el.getBoundingClientRect();
        return { w: b.width, h: b.height };
      }),
      dpads: [...document.querySelectorAll('.mod-snake-dpad-button')].map((el) => {
        const b = el.getBoundingClientRect();
        return { w: b.width, h: b.height };
      }),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  const merge844Width = await mergeBoardWidth(844, 390);
  check(
    '844×390 横屏：贪吃蛇保持棋盘与方向键面板左右并排，按钮留在侧栏，宽度对齐 2048',
    landscapeSnake.actionsParent.includes('mod-snake-control-actions')
      && landscapeSnake.controlActionsDisplay !== 'none'
      && landscapeSnake.headDisplay === 'none'
      && landscapeSnake.tipsDisplay === 'none'
      && Math.abs(landscapeSnake.board.width - merge844Width) <= 1
      && landscapeSnake.panel.left >= landscapeSnake.board.right - 1
      && landscapeSnake.buttons.every((item) => item.w >= 44 && item.h >= 44)
      && landscapeSnake.dpads.every((item) => item.w >= 44 && item.h >= 44)
      && !landscapeSnake.overflow,
    JSON.stringify({ landscapeSnake, merge844Width })
  );

  /* ======================================================================
     6. 五套主题、高对比阅读、减弱动效
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true });
  await openRoute('game/snake', '.mod-snake-root');
  await ensureClassicSnake();
  const themeChecks = [];
  for (const theme of ['cyan', 'violet', 'mint', 'amber', 'pink']) {
    themeChecks.push(await js(`(() => {
      const root = document.documentElement;
      root.dataset.accent = ${JSON.stringify(theme)};
      try {
        const saved = JSON.parse(localStorage.getItem('geekbase.appearance.v1') || '{}');
        saved.accent = ${JSON.stringify(theme)};
        localStorage.setItem('geekbase.appearance.v1', JSON.stringify(saved));
      } catch (error) {}
      window.dispatchEvent(new CustomEvent('appearancechange', { detail: { accent: ${JSON.stringify(theme)} } }));
      return true;
    })()`));
    await sleep(420);
    themeChecks[themeChecks.length - 1] = await js(`(() => {
      const pause = getComputedStyle(document.querySelector('#mod-snake-pause-button'));
      const reset = getComputedStyle(document.querySelector('#mod-snake-reset'));
      const dpad = getComputedStyle(document.querySelector('.mod-snake-dpad-down'));
      return {
        theme: ${JSON.stringify(theme)},
        pauseColor: pause.color,
        pauseBorder: pause.borderColor,
        resetColor: reset.color,
        resetBorder: reset.borderColor,
        dpadColor: dpad.color,
        dpadBorder: dpad.borderColor,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    })()`);
  }
  check(
    '390 贪吃蛇：五套主题下模式栏暂停 / 重开与方向键同色同边框、无横向溢出',
    themeChecks.every((item) =>
      item.pauseColor === item.dpadColor
      && item.resetColor === item.dpadColor
      && item.pauseBorder === item.dpadBorder
      && item.resetBorder === item.dpadBorder
      && item.pauseColor !== 'rgba(0, 0, 0, 0)'
      && !item.overflow
    ),
    JSON.stringify(themeChecks)
  );
  await js(`(() => {
    document.documentElement.dataset.accent = 'cyan';
    window.dispatchEvent(new CustomEvent('appearancechange', { detail: { accent: 'cyan' } }));
    return true;
  })()`);
  await sleep(220);

  await js(`document.documentElement.dataset.contrast = 'high'; true`);
  await sleep(420);
  const highContrast = await js(`(() => {
    const pause = getComputedStyle(document.querySelector('#mod-snake-pause-button'));
    const reset = getComputedStyle(document.querySelector('#mod-snake-reset'));
    const dpad = getComputedStyle(document.querySelector('.mod-snake-dpad-down'));
    const hint = getComputedStyle(document.querySelector('.mod-snake-portrait-hint'));
    return {
      pauseBg: pause.backgroundColor,
      pauseImage: pause.backgroundImage,
      pauseColor: pause.color,
      pauseShadow: pause.boxShadow,
      resetBg: reset.backgroundColor,
      resetImage: reset.backgroundImage,
      dpadBg: dpad.backgroundColor,
      dpadImage: dpad.backgroundImage,
      dpadShadow: dpad.boxShadow,
      hintColor: hint.color,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  check(
    '390 贪吃蛇：高对比阅读模式下暂停重开与方向键改纯色块、模式栏提示清晰、无横向溢出',
    highContrast.pauseBg === 'rgb(16, 27, 42)'
      && highContrast.resetBg === 'rgb(16, 27, 42)'
      && highContrast.dpadBg === 'rgb(16, 27, 42)'
      && highContrast.pauseImage === 'none'
      && highContrast.resetImage === 'none'
      && highContrast.dpadImage === 'none'
      && highContrast.pauseColor === 'rgb(100, 231, 255)'
      && highContrast.pauseShadow === 'none'
      && highContrast.dpadShadow === 'none'
      && highContrast.hintColor === 'rgb(215, 226, 238)'
      && !highContrast.overflow,
    JSON.stringify(highContrast)
  );
  await js(`document.documentElement.dataset.contrast = 'normal'; true`);
  await sleep(260);

  await t.setReducedMotion(true);
  await sleep(180);
  const reduced = await js(`(() => {
    const parse = (value) => value.split(',').map((item) => item.trim());
    const pause = getComputedStyle(document.querySelector('#mod-snake-pause-button'));
    const dpad = getComputedStyle(document.querySelector('.mod-snake-dpad-down'));
    return {
      motionQuery: matchMedia('(prefers-reduced-motion: reduce)').matches,
      pauseTransitions: parse(pause.transitionDuration),
      dpadTransitions: parse(dpad.transitionDuration),
      pauseAnimation: pause.animationName
    };
  })()`);
  check(
    '390 贪吃蛇：减弱动效下模式栏按钮与方向键关闭过渡动画',
    reduced.motionQuery
      && reduced.pauseTransitions.every((item) => item === '0s')
      && reduced.dpadTransitions.every((item) => item === '0s')
      && reduced.pauseAnimation === 'none',
    JSON.stringify(reduced)
  );
  await t.setReducedMotion(false);

  // 动态旋转：竖屏 ↔ 横屏切换后按钮归位、标题行与宽度自动恢复
  await t.setViewport(844, 390, { mobile: true });
  await sleep(280);
  const rotatedLandscape = await js(`(() => ({
    actionsParent: document.querySelector('.mod-snake-actions').parentElement.className,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1
  }))()`);
  await t.setViewport(390, 844, { mobile: true });
  await sleep(300);
  const rotatedPortrait = await js(`(() => ({
    actionsParent: document.querySelector('.mod-snake-actions').parentElement.className,
    headDisplay: getComputedStyle(document.querySelector('.mod-snake-board-head')).display,
    boardWidth: document.querySelector('.mod-snake-board').getBoundingClientRect().width,
    panelHeight: Math.round(document.querySelector('.mod-snake-panel--controls').getBoundingClientRect().height),
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1
  }))()`);
  check(
    '390 ↔ 844×390 旋转视口：转回竖屏后标题行、棋盘宽度与倒 T 控制面板恢复，按钮仍在下方',
    rotatedLandscape.actionsParent.includes('mod-snake-control-actions')
      && !rotatedLandscape.overflow
      && rotatedPortrait.actionsParent.includes('mod-snake-control-actions')
      && rotatedPortrait.headDisplay === 'flex'
      && Math.abs(rotatedPortrait.boardWidth - merge390Width) <= 1
      && rotatedPortrait.panelHeight <= 120
      && !rotatedPortrait.overflow,
    JSON.stringify({ rotatedLandscape, rotatedPortrait })
  );

  code = t.finish();
} catch (error) {
  console.error('UNCAUGHT', error);
  code = 1;
} finally {
  await t.close();
}

process.exit(code);