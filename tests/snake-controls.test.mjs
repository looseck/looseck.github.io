/**
 * 霓虹贪吃蛇手机端操控面板（D3）回归：
 * - 手机竖屏恢复 NEON_SNAKE.EXE 标题行，棋盘卡片宽度不再按高度压缩（对齐 2048 卡片）；
 * - 暂停 / 重开移入「经典 / 异变」模式栏右侧，44×44 图标按钮，aria-label 与状态同步；
 * - 下方控制面板只保留方向键 + SWIPE_CONTROL 提示，中心 SWIPE 为静态装饰（非按钮、无事件）；
 * - 320 / 390 / 844×390 无横向溢出，竖屏 320 允许纵向滚动到方向键；
 * - 桌面端按钮仍在工具栏、标题代码与中心装饰保持原样；五套主题 / 高对比 / 减弱动效。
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
     2. 390 手机竖屏：标题行、棋盘满宽对齐 2048、D3 操控面板与交互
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
    const panel = document.querySelector('.mod-snake-panel--controls');
    const controlActions = document.querySelector('#mod-snake-control-actions');
    const modeStatus = document.querySelector('#mod-snake-mode-status');
    const dpads = [...document.querySelectorAll('.mod-snake-dpad-button')].map((el) => {
      const b = el.getBoundingClientRect();
      return { w: b.width, h: b.height };
    });
    const actionRects = [pause, reset].map((el) => {
      const b = el.getBoundingClientRect();
      return { w: b.width, h: b.height, aria: el.getAttribute('aria-label'), display: getComputedStyle(el).display };
    });
    return {
      board: r, layout,
      headDisplay: getComputedStyle(head).display,
      codeDisplay: getComputedStyle(code).display,
      name: document.querySelector('.mod-snake-name').textContent,
      statusText: document.querySelector('.mod-snake-status-label').textContent,
      statusDisplay: getComputedStyle(status).display,
      actionsParent: actions.parentElement.className,
      modeStatusDisplay: getComputedStyle(modeStatus).display,
      actionRects,
      dpads,
      coreTag: core.tagName,
      coreHidden: core.getAttribute('aria-hidden'),
      coreLabel: coreLabel.textContent.trim(),
      coreLabelDisplay: getComputedStyle(coreLabel).display,
      coreBefore: getComputedStyle(core, '::before').content,
      coreButtons: core.querySelectorAll('button').length,
      tipsDisplay: getComputedStyle(tips).display,
      tipsText: tips.textContent.replace(/\\s+/g, ' ').trim(),
      tipsRect: ${rectExpr('.mod-snake-control-tips')},
      panelRect: ${rectExpr('.mod-snake-panel--controls')},
      actionsInPanel: Boolean(actions.closest('.mod-snake-panel--controls')),
      controlActionsDisplay: getComputedStyle(controlActions).display,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  const merge390Width = await mergeBoardWidth(390, 844);
  await openRoute('game/snake', '.mod-snake-root');
  await ensureClassicSnake();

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
    '390 贪吃蛇：暂停 / 重开移到模式栏右侧，44×44 触控目标、aria-label 正确，状态文字隐藏',
    snake390.actionsParent.includes('mod-snake-modebar')
      && snake390.modeStatusDisplay === 'none'
      && snake390.actionRects.every((item) => item.w >= 44 && item.h >= 44 && item.display !== 'none')
      && snake390.actionRects[0].aria === '暂停'
      && snake390.actionRects[1].aria === '重开'
      && snake390.board.left - 1 <= snake390.panelRect.left
      && snake390.panelRect.right <= snake390.board.right + 1,
    JSON.stringify({ actionsParent: snake390.actionsParent, actionRects: snake390.actionRects, modeStatus: snake390.modeStatusDisplay })
  );

  check(
    '390 贪吃蛇：控制面板只剩方向键 + SWIPE_CONTROL 提示，中心 SWIPE 是静态装饰而非按钮',
    snake390.tipsDisplay === 'flex'
      && snake390.tipsText.includes('SWIPE_CONTROL')
      && snake390.tipsText.includes('在棋盘上滑动也能转向')
      && snake390.dpads.length === 4
      && snake390.dpads.every((item) => item.w >= 44 && item.h >= 44)
      && snake390.coreTag === 'SPAN'
      && snake390.coreHidden === 'true'
      && snake390.coreButtons === 0
      && snake390.coreBefore === 'none'
      && snake390.coreLabel === 'SWIPE'
      && snake390.coreLabelDisplay !== 'none'
      && !snake390.actionsInPanel
      && snake390.controlActionsDisplay === 'none'
      && snake390.tipsRect.right <= snake390.panelRect.right - 1
      && !snake390.overflow,
    JSON.stringify({ coreTag: snake390.coreTag, coreLabel: snake390.coreLabel, dpads: snake390.dpads, tips: snake390.tipsRect })
  );

  // 交互：从模式栏暂停 / 继续 / 重开，静态中心点击不改变状态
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
  await js(`document.querySelector('.mod-snake-dpad-core').click(); true`);
  await sleep(90);
  const afterCoreClick = await js(`document.querySelector('.mod-snake-status-label').textContent`);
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
    '390 贪吃蛇：模式栏暂停 / 继续 / 重开可用，点击中心 SWIPE 不触发暂停，重开后保持满宽棋盘',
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
      && afterCoreClick === '运行中'
      && afterReset.status === '运行中'
      && afterReset.score === '000'
      && !afterReset.pauseDisabled
      && Math.abs(afterReset.boardWidth - merge390Width) <= 1
      && !afterReset.overflow,
    JSON.stringify({ running, paused, resumed, afterCoreClick, afterReset })
  );

  /* ======================================================================
     3. 320 小屏竖屏：不缩窄棋盘，允许纵向滚动到方向键，无横向溢出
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
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  const merge320Width = await mergeBoardWidth(320, 568);
  await openRoute('game/snake', '.mod-snake-root');
  await ensureClassicSnake();
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(460);
  await js(`(() => {
    const panel = document.querySelector('.mod-snake-panel--controls');
    const target = panel.getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top: Math.max(0, target), behavior: 'instant' });
    return true;
  })()`);
  await sleep(140);
  const snake320Play = await js(`(() => {
    const panel = ${rectExpr('.mod-snake-panel--controls')};
    const board = ${rectExpr('.mod-snake-board')};
    const dpads = [...document.querySelectorAll('.mod-snake-dpad-button')].map((el) => {
      const b = el.getBoundingClientRect();
      return { w: b.width, h: b.height };
    });
    return {
      panel, board, dpads,
      status: document.querySelector('.mod-snake-status-label').textContent,
      scrollY: window.scrollY,
      viewportH: window.innerHeight,
      viewportW: window.innerWidth,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  check(
    '320 贪吃蛇：棋盘保持满宽（不窄于 2048、等于布局宽度），模式栏按钮与面板提示完整无横向溢出',
    snake320Idle.headDisplay === 'flex'
      && snake320Idle.name === 'NEON_SNAKE.EXE'
      && snake320Idle.actionsParent.includes('mod-snake-modebar')
      && Math.abs(snake320Idle.board.width - snake320Idle.layout.width) <= 1
      && snake320Idle.board.width >= merge320Width - 1
      && snake320Idle.pause.width >= 44 && snake320Idle.pause.height >= 44
      && snake320Idle.reset.width >= 44 && snake320Idle.reset.height >= 44
      && snake320Idle.modebar.right <= snake320Idle.board.right + 1
      && snake320Idle.tipsDisplay === 'flex'
      && snake320Idle.tips.right <= snake320Idle.panel.right - 1
      && snake320Idle.dpadSizes.every((item) => item.w >= 44 && item.h >= 44)
      && !snake320Idle.overflow,
    JSON.stringify({ snake320Idle, merge320Width })
  );
  check(
    '320 贪吃蛇：启动后可纵向滚动到完整方向键面板，方向键保持 ≥44px 且无横向溢出',
    snake320Play.status === '运行中'
      && snake320Play.scrollY > 0
      && snake320Play.panel.top >= -1
      && snake320Play.panel.bottom <= snake320Play.viewportH + 2
      && snake320Play.panel.left >= snake320Play.board.left - 1
      && snake320Play.panel.right <= snake320Play.board.right + 1
      && snake320Play.dpads.every((item) => item.w >= 44 && item.h >= 44)
      && !snake320Play.overflow,
    JSON.stringify(snake320Play)
  );

  /* ======================================================================
     4. 844×390 矮横屏：保留原棋盘 + 方向键左右并排与侧栏按钮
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
     5. 五套主题、高对比阅读、减弱动效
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
    const title = getComputedStyle(document.querySelector('.mod-snake-control-title'));
    const kicker = getComputedStyle(document.querySelector('.mod-snake-control-kicker'));
    const copy = getComputedStyle(document.querySelector('.mod-snake-control-copy'));
    const coreLabel = getComputedStyle(document.querySelector('.mod-snake-dpad-core-label'));
    return {
      pauseBg: pause.backgroundColor,
      pauseImage: pause.backgroundImage,
      pauseColor: pause.color,
      pauseShadow: pause.boxShadow,
      resetBg: reset.backgroundColor,
      resetImage: reset.backgroundImage,
      titleColor: title.color,
      kickerColor: kicker.color,
      copyColor: copy.color,
      coreLabelColor: coreLabel.color
    };
  })()`);
  check(
    '390 贪吃蛇：高对比阅读模式下模式栏图标按钮改纯色块、提示文字与 SWIPE 标签保持清晰',
    highContrast.pauseBg === 'rgb(16, 27, 42)'
      && highContrast.resetBg === 'rgb(16, 27, 42)'
      && highContrast.pauseImage === 'none'
      && highContrast.resetImage === 'none'
      && highContrast.pauseColor === 'rgb(100, 231, 255)'
      && highContrast.pauseShadow === 'none'
      && highContrast.titleColor === 'rgb(255, 255, 255)'
      && highContrast.kickerColor === 'rgb(100, 231, 255)'
      && highContrast.copyColor === 'rgb(215, 226, 238)'
      && highContrast.coreLabelColor === 'rgb(215, 226, 238)',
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
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1
  }))()`);
  check(
    '390 ↔ 844×390 旋转视口：暂停 / 重开随断点回到模式栏或侧栏，标题行与棋盘宽度恢复',
    rotatedLandscape.actionsParent.includes('mod-snake-control-actions')
      && !rotatedLandscape.overflow
      && rotatedPortrait.actionsParent.includes('mod-snake-modebar')
      && rotatedPortrait.headDisplay === 'flex'
      && Math.abs(rotatedPortrait.boardWidth - merge390Width) <= 1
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
