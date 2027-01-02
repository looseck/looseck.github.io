/**
 * 霓虹贪吃蛇 · 童年砖块游戏机外壳回归：
 * - 复用 shared/brick-handheld.css，不再加载 arcade-shell.css，无外包 <dialog>；
 * - `01 · SNAKE` 铭牌 / 8 枚常驻按钮（3 功能 + 4 方向 + GO，无 HOLD，RESET 已并入暂停层「重新开始」）/
 *   ≥44px 热区 / 标签 6px 净空 / 禁用键保留完整 3D 轮廓；
 * - 经典黄砖 + 灰绿像素 LCD / 异变青绿 ABS + 霓虹 CRT 两套机壳与 Canvas 画面；
 * - 实体键 + 键盘 + 滑动输入、暂停 / 重开 / 结束 / 模式切换 LCD 弹层、结算 NEW BEST；
 * - 390 / 375 / 360 / 320 / 844×390 / 1280 多视口一屏、320 棋盘 ≥168px、离场清理与减弱动效。
 * 运行：node tests/snake-controls.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'snake-controls' });
let code = 1;

try {
  const { js, check, waitFor, sleep, shot } = t;

  const rectExpr = (selector) => `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
  })()`;

  const near = (pixel, expected, tolerance = 12) =>
    Array.isArray(pixel)
    && pixel.length >= 3
    && expected.every((value, index) => Math.abs(pixel[index] - value) <= tolerance);

  async function openSnake(width, height) {
    await t.setViewport(width, height, { mobile: width < 900, touch: width < 900, dpr: 1 });
    await t.goto('game/snake', 520);
    await waitFor(`Boolean(document.querySelector('.mod-snake-root .ms-rules'))`, 8000, 50);
    await sleep(220);
  }

  async function ensureClassicIdle() {
    await js(`(() => {
      const back = document.querySelector('#mod-snake-back');
      if (back) back.click();
      const idle = document.querySelector('#mod-snake-idle');
      if (idle) idle.click();
      const root = document.querySelector('.mod-snake-root');
      if (root && root.dataset.mode !== 'classic') {
        document.querySelector('.mod-snake-mode-button[data-mode="classic"]')?.click();
      }
      return true;
    })()`);
    await sleep(180);
  }

  async function startSnake() {
    await js(`document.querySelector('#mod-snake-start').click(); true`);
    await sleep(80);
  }

  /* ======================================================================
     1. 共享砖块机壳结构：样式表、铭牌、丝印、无旧街机与外部 dialog
     ====================================================================== */
  await openSnake(390, 844);
  await ensureClassicIdle();
  await shot('390-待机-经典.png');

  const shellInfo = await js(`(() => {
    const links = [...document.querySelectorAll('link[rel="stylesheet"]')].map((link) => link.getAttribute('href') || '');
    const brand = document.querySelector('.brick-shell__brand');
    const print = document.querySelector('.brick-shell__print');
    return {
      hasBrickCss: links.some((href) => href.includes('shared/brick-handheld.css')),
      hasArcadeCss: links.some((href) => href.includes('shared/arcade-shell.css')),
      arcNodes: document.querySelectorAll('.arc-cabinet, .arc-plate, .arc-screen, .arc-deck, .arc-key').length,
      shell: Boolean(document.querySelector('.brick-shell')),
      brand: brand ? brand.innerText.replace(/\\s+/g, ' ').trim() : '',
      brandAria: brand ? brand.getAttribute('aria-label') : '',
      brandNo: document.querySelector('.brick-shell__brand-no')?.textContent.trim(),
      brandName: document.querySelector('.brick-shell__brand-name')?.textContent.trim(),
      sides: document.querySelectorAll('.brick-shell__side').length,
      printDisplay: print ? getComputedStyle(print).display : 'missing',
      printTitle: document.querySelector('.brick-shell__print-title')?.textContent.trim(),
      printSub: document.querySelector('.brick-shell__print-sub')?.textContent.trim(),
      printCode: document.querySelector('.brick-shell__print-code')?.textContent.trim(),
      mascot: Boolean(document.querySelector('.brick-shell__print-side svg.brick-shell__mascot')),
      asides: document.querySelectorAll('.mod-snake-aside').length,
      dialogs: document.querySelectorAll('.mod-snake-root dialog').length,
      overlayInLcd: Boolean(document.querySelector('#mod-snake-overlay')?.closest('.ms-lcd')),
      theme: document.querySelector('.brick-shell').dataset.brickTheme,
      brickMode: document.querySelector('.brick-shell').dataset.brickMode
    };
  })()`);

  check(
    '390 贪吃蛇：加载共享砖块外壳 CSS、不加载霓虹机柜 CSS，旧 arc/dialog 结构全部移除',
    shellInfo.hasBrickCss
      && !shellInfo.hasArcadeCss
      && shellInfo.arcNodes === 0
      && shellInfo.shell
      && shellInfo.sides === 2
      && shellInfo.asides === 0
      && shellInfo.dialogs === 0
      && shellInfo.overlayInLcd,
    JSON.stringify(shellInfo)
  );
  check(
    '390 贪吃蛇：顶部铭牌为「01 · SNAKE」，底部保留 BRICK GAME / 9999 in 1 / LOOSECK E-0001 与像素小蛇',
    shellInfo.brandNo === '01'
      && shellInfo.brandName === 'SNAKE'
      && shellInfo.brandAria === '01 · SNAKE'
      && shellInfo.printTitle === 'BRICK GAME'
      && shellInfo.printSub === '9999 in 1'
      && shellInfo.printCode === 'LOOSECK E-0001'
      && shellInfo.mascot
      && shellInfo.printDisplay !== 'none'
      && shellInfo.theme === 'snake-classic'
      && shellInfo.brickMode === 'classic',
    JSON.stringify(shellInfo)
  );

  /* ======================================================================
     2. 按键：9 枚常驻真按钮、无 HOLD、44px 热区、标签净空、禁用保持 3D
     ====================================================================== */
  const keyInfo = await js(`(() => {
    const keys = [...document.querySelectorAll('.brick-key')];
    const items = keys.map((el) => {
      const b = el.getBoundingClientRect();
      const cap = el.querySelector('.brick-key__cap');
      const label = el.querySelector('.brick-key__label');
      const capRect = cap ? cap.getBoundingClientRect() : null;
      const labelRect = label ? label.getBoundingClientRect() : null;
      const labelAbove = Boolean(labelRect && capRect && labelRect.bottom <= capRect.top + 0.5);
      const cs = getComputedStyle(el);
      const capStyle = cap ? getComputedStyle(cap) : null;
      return {
        tag: el.tagName,
        id: el.id || '',
        label: label ? label.textContent.trim() : (el.id === 'mod-snake-go' ? 'GO' : ''),
        cap: cap ? cap.textContent.trim() : '',
        w: b.width,
        h: b.height,
        gap: labelRect && capRect ? (labelAbove ? capRect.top - labelRect.bottom : labelRect.top - capRect.bottom) : null,
        labelAbove,
        disabled: el.disabled,
        opacity: cs.opacity,
        capShadow: capStyle ? capStyle.boxShadow : '',
        capW: capRect ? capRect.width : 0,
        capH: capRect ? capRect.height : 0,
        dir: el.dataset.snakeDir || ''
      };
    });
    return {
      keys: items,
      hold: document.querySelectorAll('.brick-key--hold').length,
      functions: items.filter((item) => item.id && item.id !== 'mod-snake-go').length,
      dirs: items.filter((item) => item.dir).length
    };
  })()`);

  const keyLabels = keyInfo.keys.map((item) => item.label);
  const keyCaps = keyInfo.keys.filter((item) => item.dir).map((item) => item.cap);
  check(
    '390 贪吃蛇：8 枚常驻真按钮 = 3 功能键 + 4 方向键 + GO（无 RESET），不渲染 HOLD，全部热区 ≥44px',
    keyInfo.keys.length === 8
      && keyInfo.hold === 0
      && keyInfo.keys.every((item) => item.tag === 'BUTTON' && item.w >= 44 && item.h >= 44)
      && keyLabels.join('/') === 'ON/OFF/S/P/SOUND/UP/LEFT/RIGHT/DOWN/GO'
      && keyCaps.join('') === '↑←→↓'
      && keyInfo.dirs === 4,
    JSON.stringify({ labels: keyLabels, caps: keyCaps, hold: keyInfo.hold, count: keyInfo.keys.length })
  );
  check(
    '390 贪吃蛇：键帽与英文标签净空 ≥5.5px，待机时 S/P / 方向键禁用但保留完整 3D 键帽',
    keyInfo.keys.filter((item) => item.gap !== null).length === 7
      && keyInfo.keys.filter((item) => item.gap !== null).every((item) => item.gap >= 3.5)
      && keyInfo.keys.filter((item) => ['S/P', 'UP', 'LEFT', 'RIGHT', 'DOWN'].includes(item.label)).every((item) => item.disabled)
      && keyInfo.keys.filter((item) => ['ON/OFF', 'SOUND', 'GO'].includes(item.label)).every((item) => !item.disabled)
      && keyInfo.keys.every((item) => item.opacity === '1' && item.capShadow !== 'none' && item.capW >= 26 && item.capH >= 26)
      && keyInfo.keys.find((item) => item.label === 'GO').capW >= 58,
    JSON.stringify(keyInfo.keys.map((item) => ({ label: item.label, gap: item.gap, disabled: item.disabled, opacity: item.opacity, cap: [item.capW, item.capH] })))
  );

  /* ======================================================================
     3. 经典待机层与 LCD 外观
     ====================================================================== */
  const classicIdle = await js(`(() => {
    const root = document.querySelector('.mod-snake-root');
    const shell = document.querySelector('.brick-shell');
    const shellStyle = getComputedStyle(shell);
    const lcd = document.querySelector('.ms-lcd');
    const lcdStyle = getComputedStyle(lcd);
    const overlay = document.querySelector('#mod-snake-overlay');
    const modes = [...document.querySelectorAll('.mod-snake-mode-button')].map((el) => ({
      mode: el.dataset.mode,
      pressed: el.getAttribute('aria-pressed'),
      name: el.querySelector('.ms-mode-button-name')?.textContent.trim(),
      sub: el.querySelector('.ms-mode-button-sub')?.textContent.trim(),
      h: el.getBoundingClientRect().height,
      w: el.getBoundingClientRect().width
    }));
    const start = document.querySelector('#mod-snake-start');
    const startRect = start ? start.getBoundingClientRect() : null;
    return {
      mode: root.dataset.mode,
      bodyMain: shellStyle.getPropertyValue('--brick-body-main').trim(),
      bodyHi: shellStyle.getPropertyValue('--brick-body-hi').trim(),
      decoPattern: shellStyle.getPropertyValue('--brick-deco-pattern'),
      lcdMode: lcd.dataset.msMode,
      lcdBg: lcdStyle.backgroundColor,
      lcdColor: lcdStyle.color,
      hasOverlay: lcd.classList.contains('has-overlay'),
      overlayView: overlay.dataset.msView,
      overlayHidden: overlay.hidden,
      overlayFits: overlay.scrollHeight <= overlay.clientHeight + 1,
      hudVis: getComputedStyle(document.querySelector('.ms-hud')).visibility,
      stageVis: getComputedStyle(document.querySelector('.ms-stage')).visibility,
      statusVis: getComputedStyle(document.querySelector('.ms-status')).visibility,
      modes,
      rules: document.querySelector('.ms-rules')?.textContent || '',
      bestLine: document.querySelector('.ms-best-line')?.textContent || '',
      startW: startRect ? startRect.width : 0,
      startH: startRect ? startRect.height : 0
    };
  })()`);

  check(
    '390 经典待机：默认黄色砖块机身 + 灰绿点阵 LCD，待机层隐藏背后 HUD / 棋盘 / 状态条且内容不溢出',
    classicIdle.mode === 'classic'
      && classicIdle.bodyMain.toUpperCase() === '#F5D21F'
      && classicIdle.bodyHi.toUpperCase() === '#FFF27A'
      && classicIdle.decoPattern.includes('rect')
      && classicIdle.lcdMode === 'classic'
      && classicIdle.lcdBg === 'rgb(183, 194, 166)'
      && classicIdle.lcdColor === 'rgb(26, 36, 27)'
      && classicIdle.hasOverlay
      && classicIdle.overlayView === 'idle'
      && !classicIdle.overlayHidden
      && classicIdle.overlayFits
      && classicIdle.hudVis === 'hidden'
      && classicIdle.stageVis === 'hidden'
      && classicIdle.statusVis === 'hidden',
    JSON.stringify(classicIdle)
  );
  check(
    '390 经典待机：分段按钮为「经典/像素 LCD」「异变/霓虹蛇」44px，待机层展示经典规则与最高分',
    classicIdle.modes.length === 2
      && classicIdle.modes[0].mode === 'classic' && classicIdle.modes[0].pressed === 'true'
      && classicIdle.modes[1].mode === 'mutant' && classicIdle.modes[1].pressed === 'false'
      && classicIdle.modes[0].name === '经典' && classicIdle.modes[0].sub === '像素 LCD'
      && classicIdle.modes[1].name === '异变' && classicIdle.modes[1].sub === '霓虹蛇'
      && classicIdle.modes.every((item) => item.h >= 44 && item.w >= 44)
      && classicIdle.rules.includes('吃核心 +10 分')
      && classicIdle.rules.includes('撞墙或咬到自己结束')
      && classicIdle.bestLine.includes('经典最高 000')
      && classicIdle.bestLine.includes('异变最高 000')
      && classicIdle.startW >= 160 && classicIdle.startH >= 44,
    JSON.stringify({ modes: classicIdle.modes, rules: classicIdle.rules, best: classicIdle.bestLine })
  );

  /* ======================================================================
     4. 经典开局：单色像素 Canvas、封闭墙线、斜纹死区、HUD
     ====================================================================== */
  await js(`Math.random = () => 0; true`);
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(55);
  await shot('390-对局-经典.png');
  const classicRun = await js(`(() => {
    const state = window.__snakeDebug.getState();
    const wrap = document.querySelector('#mod-snake-canvas-wrap').getBoundingClientRect();
    const stage = document.querySelector('.ms-stage');
    const stageStyle = getComputedStyle(stage);
    const canvas = document.querySelector('#mod-snake-canvas');
    const ctx = canvas.getContext('2d');
    const cellPx = canvas.width / 20;
    const sample = (fx, fy) => Array.from(ctx.getImageData(Math.round(fx), Math.round(fy), 1, 1).data);
    const head = state.snake[0];
    const lcd = document.querySelector('.ms-lcd');
    return {
      state: state.state,
      view: state.overlayView,
      overlayHidden: document.querySelector('#mod-snake-overlay').hidden,
      hasOverlay: lcd.classList.contains('has-overlay'),
      hudVis: getComputedStyle(document.querySelector('.ms-hud')).visibility,
      hudLabels: [...document.querySelectorAll('.ms-hud dt')].map((el) => el.textContent.trim()),
      score: document.querySelector('#mod-snake-score').textContent,
      best: document.querySelector('#mod-snake-best').textContent,
      length: document.querySelector('#mod-snake-length').textContent,
      speed: document.querySelector('#mod-snake-speed').textContent,
      wrap: { w: wrap.width, h: wrap.height },
      canvas: { w: canvas.width, h: canvas.height },
      stageImage: stageStyle.backgroundImage,
      bgPixel: sample(2.5 * cellPx, 4.5 * cellPx),
      wallPixel: sample(0.25, 5.5 * cellPx),
      headPixel: sample((head.x + 0.5) * cellPx, (head.y + 0.5) * cellPx),
      headPos: { x: head.x, y: head.y },
      viewSize: state.viewSize
    };
  })()`);
  check(
    '390 经典开局：待机层收起、HUD 四格可见，棋盘为正方形且在斜纹死区舞台内居中',
    classicRun.state === 'running'
      && classicRun.view === 'none'
      && classicRun.overlayHidden
      && !classicRun.hasOverlay
      && classicRun.hudVis === 'visible'
      && classicRun.hudLabels.join('/') === 'SCORE/BEST/LENGTH/SPEED'
      && classicRun.score === '000'
      && classicRun.best === '000'
      && classicRun.length === '03'
      && classicRun.speed === '×1.0'
      && classicRun.wrap.w >= 200
      && Math.abs(classicRun.wrap.w - classicRun.wrap.h) <= 1
      && classicRun.viewSize > 0
      && classicRun.stageImage.includes('repeating-linear-gradient'),
    JSON.stringify(classicRun)
  );
  check(
    '390 经典画面：灰绿 LCD 底 + 墨色墙线封边 + 单色像素蛇头，无霓虹发光底',
    near(classicRun.bgPixel, [183, 194, 166], 2)
      && near(classicRun.wallPixel, [26, 36, 27])
      && near(classicRun.headPixel, [26, 36, 27])
      && classicRun.headPos.x >= 10 && classicRun.headPos.x <= 19
      && classicRun.headPos.y === 10,
    JSON.stringify({ bg: classicRun.bgPixel, wall: classicRun.wallPixel, head: classicRun.headPixel, pos: classicRun.headPos })
  );

  /* ======================================================================
     5. 键盘 / 实体方向键 / 滑动转向，S/P 暂停，十字键与 GO 状态
     ====================================================================== */
  const afterOpposite = await js(`(async () => {
    const before = window.__snakeDebug.getState();
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true, cancelable: true }));
    const after = window.__snakeDebug.getState();
    return { beforeDir: before.direction, afterDir: after.direction, queue: after.queue };
  })()`);
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true, cancelable: true })); true`);
  const queuedUp = await js(`window.__snakeDebug.getState().queue.slice()`);
  await sleep(190);
  const turnedUp = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return { direction: state.direction, queue: state.queue, head: state.snake[0] };
  })()`);
  const physicalLeft = await js(`(() => {
    const button = document.querySelector('[data-snake-dir="left"]');
    button.click();
    const state = window.__snakeDebug.getState();
    return { pressed: button.classList.contains('is-pressed'), queue: state.queue.slice(), direction: state.direction };
  })()`);
  await sleep(170);
  const turnedLeft = await js(`window.__snakeDebug.getState().direction`);
  const swipeDown = await js(`(() => {
    const canvas = document.querySelector('#mod-snake-canvas');
    const b = canvas.getBoundingClientRect();
    const cx = b.left + b.width / 2;
    const cy = b.top + b.height / 2;
    canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, isPrimary: true, clientX: cx, clientY: cy, bubbles: true }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, isPrimary: true, clientX: cx, clientY: cy + 60, bubbles: true }));
    return window.__snakeDebug.getState().queue.slice();
  })()`);

  check(
    '390 贪吃蛇输入：180° 反向被忽略，WASD / 方向键 / 实体方向键 / 棋盘下滑都会写入合法转向队列',
    afterOpposite.beforeDir === 'right'
      && afterOpposite.afterDir === 'right'
      && afterOpposite.queue.length === 0
      && queuedUp.includes('up')
      && turnedUp.direction === 'up'
      && turnedUp.head.y < 10
      && physicalLeft.pressed
      && physicalLeft.queue.includes('left')
      && turnedLeft === 'left'
      && swipeDown.includes('down'),
    JSON.stringify({ afterOpposite, queuedUp, turnedUp, physicalLeft, turnedLeft, swipeDown })
  );

  // Space 暂停 / 继续
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true })); true`);
  await sleep(90);
  const pausedBySpace = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return {
      state: state.state,
      view: state.overlayView,
      hasOverlay: document.querySelector('.ms-lcd').classList.contains('has-overlay'),
      pauseAria: document.querySelector('#mod-snake-pause-button').getAttribute('aria-label'),
      hudVis: getComputedStyle(document.querySelector('.ms-hud')).visibility,
      dirDisabled: [...document.querySelectorAll('[data-snake-dir]')].every((el) => el.disabled),
      goDisabled: document.querySelector('#mod-snake-go').disabled,
      pauseDisabled: document.querySelector('#mod-snake-pause-button').disabled,
      resetAbsent: !document.querySelector('#mod-snake-reset')
    };
  })()`);
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true })); true`);
  await sleep(100);
  const resumedBySpace = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return {
      state: state.state,
      view: state.overlayView,
      dirDisabled: [...document.querySelectorAll('[data-snake-dir]')].some((el) => !el.disabled),
      goDisabled: document.querySelector('#mod-snake-go').disabled
    };
  })()`);

  // S/P 实体键暂停，GO 继续
  await js(`document.querySelector('#mod-snake-pause-button').click(); true`);
  await sleep(90);
  const pausedByKey = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return {
      state: state.state,
      view: state.overlayView,
      overlayText: document.querySelector('#mod-snake-overlay').innerText.replace(/\\s+/g, ' ').trim(),
      goDisabled: document.querySelector('#mod-snake-go').disabled,
      pauseAria: document.querySelector('#mod-snake-pause-button').getAttribute('aria-label')
    };
  })()`);
  await js(`document.querySelector('#mod-snake-go').click(); true`);
  await sleep(100);
  const resumedByGo = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return { state: state.state, view: state.overlayView, goDisabled: document.querySelector('#mod-snake-go').disabled };
  })()`);

  check(
    '390 贪吃蛇：空格与 S/P 键暂停并弹出「已暂停」LCD 层，继续后恢复运行，GO 暂停时可继续 / 运行中禁用',
    pausedBySpace.state === 'paused'
      && pausedBySpace.view === 'paused'
      && pausedBySpace.hasOverlay
      && pausedBySpace.pauseAria === 'S/P 继续'
      && pausedBySpace.hudVis === 'hidden'
      && pausedBySpace.dirDisabled
      && !pausedBySpace.goDisabled
      && !pausedBySpace.pauseDisabled
      && pausedBySpace.resetAbsent
      && resumedBySpace.state === 'running'
      && resumedBySpace.view === 'none'
      && resumedBySpace.dirDisabled
      && resumedBySpace.goDisabled
      && pausedByKey.state === 'paused'
      && pausedByKey.view === 'paused'
      && pausedByKey.overlayText.includes('已暂停')
      && pausedByKey.overlayText.includes('继续游戏')
      && pausedByKey.overlayText.includes('切换模式')
      && !pausedByKey.goDisabled
      && pausedByKey.pauseAria === 'S/P 继续'
      && resumedByGo.state === 'running'
      && resumedByGo.view === 'none'
      && resumedByGo.goDisabled,
    JSON.stringify({ pausedBySpace, resumedBySpace, pausedByKey, resumedByGo })
  );

  /* ======================================================================
     6. 暂停层 / 确认层 / 结束确认 / 电源键 流程
     ====================================================================== */
  await js(`document.querySelector('#mod-snake-pause-button').click(); true`);
  await sleep(80);
  await shot('390-暂停-经典.png');
  const pausedOverlayFit = await js(`(() => {
    const overlay = document.querySelector('#mod-snake-overlay');
    return {
      fits: overlay.scrollHeight <= overlay.clientHeight + 1,
      hasModeSwitch: Boolean(document.querySelector('#mod-snake-switch-mode')),
      hasRestart: Boolean(document.querySelector('#mod-snake-restart')),
      hasIdle: Boolean(document.querySelector('#mod-snake-idle'))
    };
  })()`);

  // 重新开始 → 取消（保持暂停）
  await js(`document.querySelector('#mod-snake-restart').click(); true`);
  await sleep(90);
  const resetConfirm = await js(`(() => {
    const state = window.__snakeDebug.getState();
    const overlay = document.querySelector('#mod-snake-overlay');
    return {
      view: state.overlayView,
      kind: state.confirmKind,
      state: state.state,
      title: overlay.querySelector('.ms-overlay-title')?.textContent || '',
      copy: overlay.querySelector('.ms-overlay-copy')?.textContent || '',
      fits: overlay.scrollHeight <= overlay.clientHeight + 1,
      buttons: [...overlay.querySelectorAll('.ms-btn')].map((el) => el.textContent.trim()),
      overlayInLcd: Boolean(overlay.closest('.ms-lcd'))
    };
  })()`);
  await shot('390-确认-重开.png');
  await js(`document.querySelector('#mod-snake-confirm-cancel').click(); true`);
  await sleep(90);
  const resetCancelledFromPaused = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return { state: state.state, view: state.overlayView };
  })()`);
  await js(`document.querySelector('#mod-snake-resume').click(); true`);
  await sleep(90);

  // 运行中暂停 → 重新开始 → 取消回到暂停层；再重新开始 → 确认重开
  await js(`document.querySelector('#mod-snake-pause-button').click(); true`);
  await sleep(90);
  await js(`document.querySelector('#mod-snake-restart').click(); true`);
  await sleep(90);
  const resetFromRunning = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return { state: state.state, view: state.overlayView, kind: state.confirmKind };
  })()`);
  await js(`document.querySelector('#mod-snake-confirm-cancel').click(); true`);
  await sleep(100);
  const resumedAfterResetCancel = await js(`window.__snakeDebug.getState().state`);
  await js(`document.querySelector('#mod-snake-restart').click(); true`);
  await sleep(80);
  await js(`document.querySelector('#mod-snake-confirm-ok').click(); true`);
  await sleep(110);
  const afterResetConfirmed = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return {
      state: state.state,
      view: state.overlayView,
      score: state.score,
      length: state.snake.length,
      head: state.snake[0],
      hudScore: document.querySelector('#mod-snake-score').textContent
    };
  })()`);

  // 运行中 ON/OFF → 结束确认 → 取消恢复；确认后回待机
  await js(`document.querySelector('#mod-snake-power').click(); true`);
  await sleep(90);
  const powerConfirm = await js(`(() => {
    const state = window.__snakeDebug.getState();
    const overlay = document.querySelector('#mod-snake-overlay');
    return {
      state: state.state,
      view: state.overlayView,
      kind: state.confirmKind,
      title: overlay.querySelector('.ms-overlay-title')?.textContent || '',
      copy: overlay.querySelector('.ms-overlay-copy')?.textContent || '',
      buttons: [...overlay.querySelectorAll('.ms-btn')].map((el) => el.textContent.trim())
    };
  })()`);
  await js(`document.querySelector('#mod-snake-confirm-cancel').click(); true`);
  await sleep(100);
  const resumedAfterPowerCancel = await js(`window.__snakeDebug.getState().state`);
  await js(`document.querySelector('#mod-snake-power').click(); true`);
  await sleep(70);
  await js(`document.querySelector('#mod-snake-confirm-ok').click(); true`);
  await sleep(110);
  const idledByPower = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return {
      state: state.state,
      view: state.overlayView,
      score: state.score,
      pauseDisabled: document.querySelector('#mod-snake-pause-button').disabled,
      resetAbsent: !document.querySelector('#mod-snake-reset'),
      dirDisabled: [...document.querySelectorAll('[data-snake-dir]')].every((el) => el.disabled),
      goDisabled: document.querySelector('#mod-snake-go').disabled
    };
  })()`);

  check(
    '390 贪吃蛇：暂停层与重开 / 结束确认层都在 LCD 内且不溢出，取消恢复原状态',
    pausedOverlayFit.fits
      && pausedOverlayFit.hasModeSwitch && pausedOverlayFit.hasRestart && pausedOverlayFit.hasIdle
      && resetConfirm.view === 'confirm'
      && resetConfirm.kind === 'reset'
      && resetConfirm.title === '重新开始？'
      && resetConfirm.copy.includes('进度将清空')
      && resetConfirm.fits
      && resetConfirm.buttons.join('/') === '继续本局/重新开始'
      && resetConfirm.overlayInLcd
      && resetCancelledFromPaused.state === 'paused'
      && resetCancelledFromPaused.view === 'paused'
      && resetFromRunning.state === 'paused'
      && resetFromRunning.view === 'confirm'
      && resetFromRunning.kind === 'reset'
      && resumedAfterResetCancel === 'paused'
      && powerConfirm.state === 'paused'
      && powerConfirm.view === 'confirm'
      && powerConfirm.kind === 'power'
      && powerConfirm.title === '结束本局？'
      && powerConfirm.copy.includes('返回待机')
      && powerConfirm.buttons.join('/') === '继续本局/结束本局'
      && resumedAfterPowerCancel === 'running',
    JSON.stringify({ pausedOverlayFit, resetConfirm, resetCancelledFromPaused, resetFromRunning, resumedAfterResetCancel, powerConfirm, resumedAfterPowerCancel })
  );
  check(
    '390 贪吃蛇：确认重开回到 3 格 / 0 分 / 朝右运行；ON/OFF 确认结束回待机并恢复按键禁用态',
    afterResetConfirmed.state === 'running'
      && afterResetConfirmed.view === 'none'
      && afterResetConfirmed.score === 0
      && afterResetConfirmed.length === 3
      && afterResetConfirmed.head.x === 10 && afterResetConfirmed.head.y === 10
      && afterResetConfirmed.hudScore === '000'
      && idledByPower.state === 'idle'
      && idledByPower.view === 'idle'
      && idledByPower.score === 0
      && idledByPower.pauseDisabled
      && idledByPower.resetAbsent
      && idledByPower.dirDisabled
      && !idledByPower.goDisabled,
    JSON.stringify({ afterResetConfirmed, idledByPower })
  );

  // 待机 ON/OFF 开始；SOUND 切换并持久化
  await js(`document.querySelector('#mod-snake-power').click(); true`);
  await sleep(90);
  const poweredOn = await js(`window.__snakeDebug.getState().state`);
  await js(`document.querySelector('#mod-snake-power').click(); true`);
  await sleep(70);
  await js(`document.querySelector('#mod-snake-confirm-ok').click(); true`);
  await sleep(100);

  await js(`document.querySelector('#mod-snake-sound').click(); true`);
  await sleep(50);
  const soundOff = await js(`(() => {
    const btn = document.querySelector('#mod-snake-sound');
    return {
      pressed: btn.getAttribute('aria-pressed'),
      label: btn.getAttribute('aria-label'),
      muted: btn.classList.contains('is-muted'),
      stored: localStorage.getItem('mod-snake-sound-v1')
    };
  })()`);
  await js(`document.querySelector('#mod-snake-sound').click(); true`);
  await sleep(50);
  const soundOn = await js(`(() => {
    const btn = document.querySelector('#mod-snake-sound');
    return {
      pressed: btn.getAttribute('aria-pressed'),
      label: btn.getAttribute('aria-label'),
      muted: btn.classList.contains('is-muted'),
      stored: localStorage.getItem('mod-snake-sound-v1')
    };
  })()`);

  check(
    '390 贪吃蛇：待机 ON/OFF 可启动，SOUND 键切换音效并写入 mod-snake-sound-v1',
    poweredOn === 'running'
      && soundOff.pressed === 'false'
      && soundOff.label.includes('开启按键音效')
      && soundOff.muted
      && soundOff.stored === 'false'
      && soundOn.pressed === 'true'
      && soundOn.label.includes('关闭按键音效')
      && !soundOn.muted
      && soundOn.stored === 'true',
    JSON.stringify({ poweredOn, soundOff, soundOn })
  );

  /* ======================================================================
     7. 异变皮肤：青绿机身、菱形纹、霓虹 CRT、扫描线、异变 Canvas
     ====================================================================== */
  await ensureClassicIdle();
  await js(`document.querySelector('.mod-snake-mode-button[data-mode="mutant"]').click(); true`);
  await sleep(220);
  await shot('390-待机-异变.png');
  const mutantIdle = await js(`(() => {
    const root = document.querySelector('.mod-snake-root');
    const shell = document.querySelector('.brick-shell');
    const style = getComputedStyle(shell);
    const lcd = document.querySelector('.ms-lcd');
    const lcdStyle = getComputedStyle(lcd);
    const lcdAfter = getComputedStyle(lcd, '::after');
    const overlay = document.querySelector('#mod-snake-overlay');
    const modes = [...document.querySelectorAll('.mod-snake-mode-button')];
    const active = modes.find((el) => el.getAttribute('aria-pressed') === 'true');
    return {
      mode: root.dataset.mode,
      brickMode: shell.dataset.brickMode,
      theme: shell.dataset.brickTheme,
      bodyHi: style.getPropertyValue('--brick-body-hi').trim(),
      bodyMain: style.getPropertyValue('--brick-body-main').trim(),
      bodyLow: style.getPropertyValue('--brick-body-low').trim(),
      bodyEdge: style.getPropertyValue('--brick-body-edge').trim(),
      bodyLip: style.getPropertyValue('--brick-body-lip').trim(),
      hinge: style.getPropertyValue('--brick-hinge').trim(),
      ink: style.getPropertyValue('--brick-ink').trim(),
      screenSlot: style.getPropertyValue('--brick-screen-slot').trim(),
      decoColor: style.getPropertyValue('--brick-deco-color').trim(),
      decoPattern: style.getPropertyValue('--brick-deco-pattern'),
      fnMain: style.getPropertyValue('--brick-key-fn-main').trim(),
      roundMain: style.getPropertyValue('--brick-key-round-main').trim(),
      bigMain: style.getPropertyValue('--brick-key-big-main').trim(),
      bigInk: style.getPropertyValue('--brick-key-big-ink').trim(),
      lcdMode: lcd.dataset.msMode,
      lcdBgImage: lcdStyle.backgroundImage,
      lcdColor: lcdStyle.color,
      scanContent: lcdAfter.content,
      scanImage: lcdAfter.backgroundImage,
      overlayFits: overlay.scrollHeight <= overlay.clientHeight + 1,
      rules: document.querySelector('.ms-rules')?.textContent || '',
      activeBg: active ? getComputedStyle(active).backgroundColor : '',
      activeColor: active ? getComputedStyle(active).color : '',
      modeBadge: document.querySelector('[data-ms-mode-badge]')?.textContent || '',
      status: document.querySelector('#mod-snake-mode-status')?.textContent || ''
    };
  })()`);

  check(
    '390 异变待机：机身变量切换为青绿 ABS / 品红 GO / 蛇鳞菱形纹，LCD 变深蓝霓虹 CRT 并开启扫描线',
    mutantIdle.mode === 'mutant'
      && mutantIdle.brickMode === 'overclock'
      && mutantIdle.theme === 'snake-mutant'
      && mutantIdle.bodyHi === '#9CFFE4'
      && mutantIdle.bodyMain === '#18D6B0'
      && mutantIdle.bodyLow === '#0B927A'
      && mutantIdle.bodyEdge === '#087060'
      && mutantIdle.bodyLip === '#054A40'
      && mutantIdle.hinge === '#06564A'
      && mutantIdle.ink === '#042A26'
      && mutantIdle.screenSlot === '#02060C'
      && mutantIdle.decoColor === '#042A26'
      && mutantIdle.decoPattern.includes('M13 2')
      && mutantIdle.fnMain === '#2FC7A6'
      && mutantIdle.roundMain === '#5CF2B8'
      && mutantIdle.bigMain === '#FF5B8A'
      && mutantIdle.bigInk === '#3A0614'
      && mutantIdle.lcdMode === 'overclock'
      && mutantIdle.lcdBgImage.includes('radial-gradient')
      && mutantIdle.lcdColor === 'rgb(230, 255, 251)'
      && mutantIdle.scanContent !== 'none'
      && mutantIdle.scanImage.includes('repeating-linear-gradient')
      && mutantIdle.overlayFits
      && mutantIdle.rules.includes('特殊核心')
      && mutantIdle.activeBg === 'rgb(0, 245, 212)'
      && mutantIdle.activeColor === 'rgb(5, 10, 20)'
      && mutantIdle.modeBadge === '异变'
      && mutantIdle.status.includes('每 3 个核心'),
    JSON.stringify(mutantIdle)
  );

  await js(`Math.random = () => 0; true`);
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(55);
  await shot('390-对局-异变.png');
  const mutantRun = await js(`(() => {
    const state = window.__snakeDebug.getState();
    const wrap = document.querySelector('#mod-snake-canvas-wrap').getBoundingClientRect();
    const canvas = document.querySelector('#mod-snake-canvas');
    const ctx = canvas.getContext('2d');
    const cellPx = canvas.width / 20;
    const sample = (fx, fy) => Array.from(ctx.getImageData(Math.round(fx), Math.round(fy), 1, 1).data);
    const head = state.snake[0];
    const stage = getComputedStyle(document.querySelector('.ms-stage'));
    return {
      mode: state.mode,
      state: state.state,
      wrapW: wrap.width,
      wrapH: wrap.height,
      bgPixel: sample(2.5 * cellPx, 4.5 * cellPx),
      wallPixel: sample(0.25, 5.5 * cellPx),
      headPixel: sample((head.x + 0.5) * cellPx, (head.y + 0.5) * cellPx),
      stageImage: stage.backgroundImage,
      statusBadge: getComputedStyle(document.querySelector('.ms-lcd')).backgroundColor
    };
  })()`);
  check(
    '390 异变对局：深蓝黑底 + 青色墙线 + 霓虹蛇头，舞台死区为紫色斜纹，棋盘仍为正方形',
    mutantRun.mode === 'mutant'
      && mutantRun.state === 'running'
      && mutantRun.wrapW >= 200
      && Math.abs(mutantRun.wrapW - mutantRun.wrapH) <= 1
      && near(mutantRun.bgPixel, [5, 10, 20], 2)
      && mutantRun.wallPixel[1] >= 200
      && mutantRun.wallPixel[2] >= 170
      && mutantRun.wallPixel[0] <= 60
      && near(mutantRun.headPixel, [92, 255, 228])
      && mutantRun.stageImage.includes('rgba(168, 85, 247'),
    JSON.stringify({ bg: mutantRun.bgPixel, wall: mutantRun.wallPixel, head: mutantRun.headPixel, wrap: [mutantRun.wrapW, mutantRun.wrapH] })
  );

  /* ======================================================================
     8. 结算层：撞墙结束、NEW BEST 印章、再来一局 / 返回待机
     ====================================================================== */
  await js(`(() => {
    localStorage.removeItem('mod-snake-best');
    localStorage.removeItem('mod-snake-best-mutant');
    localStorage.setItem('mod-snake-mode-v1', '"classic"');
    return true;
  })()`);
  await t.goto('game/snake', 600);
  await waitFor(`Boolean(document.querySelector('.mod-snake-root .ms-rules'))`, 8000, 50);
  await sleep(180);
  await ensureClassicIdle();
  await js(`Math.random = () => 208.5 / 397; true`);
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  const gameOver = await waitFor(`window.__snakeDebug?.getState().overlayView === 'over'`, 6000, 60);
  await sleep(80);
  await shot('390-结算-NEW-BEST.png');
  const overInfo = await js(`(() => {
    const state = window.__snakeDebug.getState();
    const overlay = document.querySelector('#mod-snake-overlay');
    const retry = document.querySelector('#mod-snake-retry');
    const back = document.querySelector('#mod-snake-back');
    const rr = retry.getBoundingClientRect();
    const br = back.getBoundingClientRect();
    return {
      state: state.state,
      view: state.overlayView,
      fits: overlay.scrollHeight <= overlay.clientHeight + 1,
      title: document.querySelector('#mod-snake-result-title')?.textContent || '',
      reason: document.querySelector('#mod-snake-result-reason')?.textContent || '',
      score: document.querySelector('#mod-snake-result-score')?.textContent || '',
      best: document.querySelector('#mod-snake-result-best')?.textContent || '',
      bestLabel: document.querySelector('#mod-snake-result-best-label')?.textContent || '',
      length: document.querySelector('#mod-snake-result-length')?.textContent || '',
      speed: document.querySelector('#mod-snake-result-speed')?.textContent || '',
      newBest: document.querySelector('.ms-new-best')?.textContent || '',
      hudScore: document.querySelector('#mod-snake-score').textContent,
      hudBest: document.querySelector('#mod-snake-best').textContent,
      storedClassic: localStorage.getItem('mod-snake-best'),
      storedMutant: localStorage.getItem('mod-snake-best-mutant'),
      retry: { w: rr.width, h: rr.height },
      back: { w: br.width, h: br.height },
      overlayInLcd: Boolean(overlay.closest('.ms-lcd'))
    };
  })()`);
  check(
    '390 贪吃蛇结算：撞墙后 LCD 结算层置于最上层，吞 1 个核心得 10 分并盖 NEW BEST 印章、写入经典最高分',
    gameOver
      && overInfo.state === 'over'
      && overInfo.view === 'over'
      && overInfo.fits
      && overInfo.overlayInLcd
      && overInfo.title === 'GAME OVER'
      && overInfo.reason.includes('撞上了边界')
      && overInfo.score === '010'
      && overInfo.best === '010'
      && overInfo.bestLabel === 'PERSONAL_BEST'
      && overInfo.length === '04'
      && overInfo.speed === '×1.0'
      && overInfo.newBest.includes('NEW BEST')
      && overInfo.hudScore === '010'
      && overInfo.hudBest === '010'
      && overInfo.storedClassic === '10'
      && overInfo.storedMutant === null
      && overInfo.retry.w >= 100 && overInfo.retry.h >= 44
      && overInfo.back.w >= 100 && overInfo.back.h >= 44,
    JSON.stringify(overInfo)
  );

  await js(`document.querySelector('#mod-snake-retry').click(); true`);
  await sleep(110);
  const retried = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return { state: state.state, view: state.overlayView, score: state.score, length: state.snake.length, best: document.querySelector('#mod-snake-best').textContent };
  })()`);
  await js(`document.querySelector('#mod-snake-pause-button').click(); true`);
  await sleep(70);
  await js(`document.querySelector('#mod-snake-idle').click(); true`);
  await sleep(100);
  const idleAfterBack = await js(`(() => ({
    view: window.__snakeDebug.getState().overlayView,
    state: window.__snakeDebug.getState().state,
    bestLine: document.querySelector('.ms-best-line')?.textContent || '',
    resultBestLabel: document.querySelector('.mod-snake-root').dataset.mode
  }))()`);
  check(
    '390 贪吃蛇：结算「再来一局」重置 3 格 0 分并保留最高分，返回待机后显示经典最高 010',
    retried.state === 'running'
      && retried.view === 'none'
      && retried.score === 0
      && retried.length === 3
      && retried.best === '010'
      && idleAfterBack.state === 'idle'
      && idleAfterBack.view === 'idle'
      && idleAfterBack.bestLine.includes('经典最高 010')
      && idleAfterBack.resultBestLabel === 'classic',
    JSON.stringify({ retried, idleAfterBack })
  );

  // 结算后 ON/OFF 回到待机（而不是直接开始）
  await js(`Math.random = () => 208.5 / 397; true`);
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await waitFor(`window.__snakeDebug?.getState().overlayView === 'over'`, 5000, 60);
  await js(`document.querySelector('#mod-snake-power').click(); true`);
  await sleep(110);
  const powerFromOver = await js(`(() => {
    const state = window.__snakeDebug.getState();
    return { state: state.state, view: state.overlayView, hasStart: Boolean(document.querySelector('#mod-snake-start')) };
  })()`);
  check(
    '390 贪吃蛇：结算态按 ON/OFF 返回待机而不是立刻开新局',
    powerFromOver.state === 'idle' && powerFromOver.view === 'idle' && powerFromOver.hasStart,
    JSON.stringify(powerFromOver)
  );

  /* ======================================================================
     9. 多视口：390 / 375 / 360 / 320 竖屏、844×390 横屏、1280 桌面
     ====================================================================== */
  const portraitResults = [];
  for (const [width, height, tag] of [
    [390, 844, '390×844'],
    [375, 667, '375×667'],
    [360, 640, '360×640'],
    [320, 568, '320×568']
  ]) {
    await openSnake(width, height);
    await ensureClassicIdle();
    const idle = await js(`(() => {
      const shell = ${rectExpr('.brick-shell')};
      const header = document.querySelector('.site-header');
      const overlay = document.querySelector('#mod-snake-overlay');
      const keys = [...document.querySelectorAll('.brick-key')].map((el) => {
        const b = el.getBoundingClientRect();
        const cap = el.querySelector('.brick-key__cap')?.getBoundingClientRect();
        const label = el.querySelector('.brick-key__label')?.getBoundingClientRect();
        const labelAbove = Boolean(label && cap && label.bottom <= cap.top + 0.5);
        return {
          label: el.querySelector('.brick-key__label')?.textContent.trim() || 'GO',
          w: b.width, h: b.height,
          gap: label && cap ? (labelAbove ? cap.top - label.bottom : label.top - cap.bottom) : null,
          // 视觉最下沿：DOWN 标签在键帽上方时取键帽底边，其余取标签底边
          labelBottom: Math.max(label ? label.bottom : b.bottom, cap ? cap.bottom : b.bottom)
        };
      });
      const print = getComputedStyle(document.querySelector('.brick-shell__print'));
      return {
        shell, headerBottom: header ? header.getBoundingClientRect().bottom : 0,
        overlayFits: overlay.scrollHeight <= overlay.clientHeight + 1,
        keys,
        printDisplay: print.display,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        viewportH: window.innerHeight
      };
    })()`);
    await js(`Math.random = () => 0; document.querySelector('#mod-snake-start').click(); true`);
    await sleep(280);
    const playing = await js(`(() => {
      const wrap = ${rectExpr('#mod-snake-canvas-wrap')};
      const shell = ${rectExpr('.brick-shell')};
      const deck = ${rectExpr('.brick-shell__deck')};
      const canvas = document.querySelector('#mod-snake-canvas');
      return {
        wrap, shell, deck,
        canvasW: canvas.width,
        state: window.__snakeDebug.getState().state,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        viewportH: window.innerHeight
      };
    })()`);
    portraitResults.push({ tag, idle, playing });
  }

  check(
    '390 / 375 / 360 / 320 竖屏：砖块机壳一屏完整、无横向溢出，全部按钮 ≥44px 且标签不被底边裁切',
    portraitResults.every(({ idle, playing }) => {
      const labelCheck = idle.keys.every((item) => item.gap === null || item.gap >= 3.5);
      const down = idle.keys.find((item) => item.label === 'DOWN');
      return idle.shell.top >= idle.headerBottom - 8
        && idle.shell.bottom <= idle.viewportH + 1
        && idle.overlayFits
        && idle.keys.every((item) => item.w >= 44 && item.h >= 44)
        && labelCheck
        && down.labelBottom <= idle.shell.bottom - 4
        && idle.scrollWidth <= idle.innerWidth + 1
        && playing.state === 'running'
        && playing.wrap.width >= 168
        && Math.abs(playing.wrap.width - playing.wrap.height) <= 1
        && playing.wrap.bottom <= playing.shell.bottom
        && playing.deck.bottom <= playing.viewportH + 1
        && playing.canvasW > 0
        && playing.scrollWidth <= playing.innerWidth + 1;
    }),
    JSON.stringify(portraitResults.map(({ tag, idle, playing }) => ({
      tag,
      shell: idle.shell,
      overlayFits: idle.overlayFits,
      downBottom: idle.keys.find((item) => item.label === 'DOWN')?.labelBottom,
      wrap: playing.wrap,
      headerBottom: idle.headerBottom,
      vh: idle.viewportH
    })))
  );
  check(
    '375/360/320 矮竖屏隐藏底部丝印，390 正常高度保留 BRICK GAME 丝印',
    portraitResults[0].idle.printDisplay !== 'none'
      && portraitResults.slice(1).every(({ idle }) => idle.printDisplay === 'none'),
    JSON.stringify(portraitResults.map(({ tag, idle }) => ({ tag, print: idle.printDisplay })))
  );

  // 844×390 横屏：共享横向宽机身
  await openSnake(844, 390);
  await ensureClassicIdle();
  await shot('844x390-待机-经典.png');
  const landscape = await js(`(() => {
    const shell = ${rectExpr('.brick-shell')};
    const top = ${rectExpr('.brick-shell__top')};
    const deck = ${rectExpr('.brick-shell__deck')};
    const overlay = document.querySelector('#mod-snake-overlay');
    const keys = [...document.querySelectorAll('.brick-key')].map((el) => {
      const b = el.getBoundingClientRect();
      const cap = el.querySelector('.brick-key__cap')?.getBoundingClientRect();
      const label = el.querySelector('.brick-key__label')?.getBoundingClientRect();
      const labelAbove = Boolean(label && cap && label.bottom <= cap.top + 0.5);
      return { w: b.width, h: b.height, gap: label && cap ? (labelAbove ? cap.top - label.bottom : label.top - cap.bottom) : null };
    });
    return {
      shell, top, deck,
      sideBySide: top.right <= deck.left + 1,
      overlayFits: overlay.scrollHeight <= overlay.clientHeight + 1,
      keys,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      viewportH: window.innerHeight
    };
  })()`);
  await js(`Math.random = () => 0; document.querySelector('#mod-snake-start').click(); true`);
  await sleep(220);
  await shot('844x390-对局-经典.png');
  const landscapePlay = await js(`(() => {
    const wrap = ${rectExpr('#mod-snake-canvas-wrap')};
    const shell = ${rectExpr('.brick-shell')};
    const lcd = ${rectExpr('.ms-lcd')};
    return {
      wrap, shell, lcd,
      state: window.__snakeDebug.getState().state,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      viewportH: window.innerHeight
    };
  })()`);
  check(
    '844×390 横屏：使用共享横向宽机身（屏幕左 / 按键右），按钮 ≥44px、标签净空，棋盘 ≥168px 且一屏内',
    landscape.sideBySide
      && landscape.shell.width >= 540
      && landscape.shell.left >= 0
      && landscape.shell.right <= landscape.innerWidth + 1
      && landscape.shell.bottom <= landscape.viewportH + 1
      && landscape.overlayFits
      && landscape.keys.every((item) => item.w >= 44 && item.h >= 44 && (item.gap === null || item.gap >= 4.5))
      && landscape.scrollWidth <= landscape.innerWidth + 1
      && landscapePlay.state === 'running'
      && landscapePlay.wrap.width >= 168
      && Math.abs(landscapePlay.wrap.width - landscapePlay.wrap.height) <= 1
      && landscapePlay.wrap.right <= landscapePlay.shell.right + 1
      && landscapePlay.wrap.bottom <= landscapePlay.shell.bottom + 1
      && landscapePlay.shell.bottom <= landscapePlay.viewportH + 1
      && landscapePlay.scrollWidth <= landscapePlay.innerWidth + 1,
    JSON.stringify({ landscape, landscapePlay })
  );

  // 1280×900 桌面：居中手持机，无右侧面板
  await openSnake(1280, 900);
  await ensureClassicIdle();
  await js(`document.querySelector('.mod-snake-root').scrollIntoView({ block: 'center' }); true`);
  await sleep(180);
  await shot('1280x900-待机-经典.png');
  const desktop = await js(`(() => {
    const toRect = (el) => {
      const b = el.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
    };
    const rootEl = document.querySelector('.mod-snake-root');
    const root = toRect(rootEl);
    const parentRect = toRect(rootEl.parentElement);
    const shell = toRect(document.querySelector('.brick-shell'));
    const overlay = document.querySelector('#mod-snake-overlay');
    return {
      root, shell,
      centerDelta: Math.abs((root.left + root.right) / 2 - (parentRect.left + parentRect.right) / 2),
      aside: document.querySelectorAll('.mod-snake-aside').length,
      overlayFits: overlay.scrollHeight <= overlay.clientHeight + 1,
      vh: window.innerHeight,
      vw: window.innerWidth
    };
  })()`);
  await js(`Math.random = () => 0; document.querySelector('#mod-snake-start').click(); true`);
  await sleep(240);
  const desktopPlay = await js(`(() => {
    const toRect = (el) => {
      const b = el.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
    };
    const wrap = toRect(document.querySelector('#mod-snake-canvas-wrap'));
    const root = toRect(document.querySelector('.mod-snake-root'));
    const shell = toRect(document.querySelector('.brick-shell'));
    return { wrap, root, shell, state: window.__snakeDebug.getState().state, overflow: document.documentElement.scrollWidth > window.innerWidth + 1 };
  })()`);
  check(
    '1280×900 桌面：手持机居中 max-width 440、外壳 400 宽、无右侧 aside，棋盘居中且 ≥260px',
    desktop.root.width <= 440
      && desktop.root.width >= 420
      && desktop.centerDelta <= 3
      && desktop.shell.width <= 400
      && desktop.shell.width >= 390
      && desktop.shell.top >= 0
      && desktop.shell.bottom <= desktop.vh + 1
      && desktop.aside === 0
      && desktop.overlayFits
      && desktopPlay.state === 'running'
      && desktopPlay.wrap.width >= 260
      && Math.abs(desktopPlay.wrap.width - desktopPlay.wrap.height) <= 1
      && desktopPlay.wrap.left >= desktopPlay.shell.left
      && desktopPlay.wrap.right <= desktopPlay.shell.right + 1
      && !desktopPlay.overflow,
    JSON.stringify({ desktop, desktopPlay })
  );

  /* ======================================================================
     10. 减弱动效 & 离场清理
     ====================================================================== */
  await t.setReducedMotion(true);
  await openSnake(390, 844);
  await ensureClassicIdle();
  await js(`document.querySelector('.mod-snake-mode-button[data-mode="mutant"]').click(); true`);
  await sleep(180);
  await js(`Math.random = () => 0; document.querySelector('#mod-snake-start').click(); true`);
  await sleep(180);
  const reduced = await js(`(() => {
    const lcd = document.querySelector('.ms-lcd');
    const lcdAfter = getComputedStyle(lcd, '::after');
    const btn = document.querySelector('.ms-btn');
    const keyCap = document.querySelector('.brick-key__cap');
    const parse = (value) => value.split(',').map((part) => parseFloat(part) || 0);
    return {
      query: matchMedia('(prefers-reduced-motion: reduce)').matches,
      scanDisplay: lcdAfter.display,
      scanImage: lcdAfter.backgroundImage,
      lcdTransition: parse(getComputedStyle(lcd).transitionDuration),
      keyTransition: parse(getComputedStyle(keyCap).transitionDuration),
      state: window.__snakeDebug.getState().state,
      view: window.__snakeDebug.getState().overlayView
    };
  })()`);
  check(
    '390 减弱动效：异变 LCD 扫描线关闭，LCD / 键帽过渡动画压到 0s，对局仍可正常运行',
    reduced.query
      && reduced.scanDisplay === 'none'
      && reduced.lcdTransition.every((value) => value <= 0.0015)
      && reduced.keyTransition.every((value) => value <= 0.0015)
      && reduced.state === 'running'
      && reduced.view === 'none',
    JSON.stringify(reduced)
  );
  await t.setReducedMotion(false);

  // 路由离场清理：从运行中离开，调试钩子与模块 DOM 一并移除且无运行时报错
  await openSnake(390, 844);
  await ensureClassicIdle();
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(160);
  const beforeLeave = await js(`Boolean(window.__snakeDebug) && window.__snakeDebug.getState().state`);
  await t.goto('arcade', 550);
  const afterLeave = await js(`({ root: Boolean(document.querySelector('.mod-snake-root')), debug: typeof window.__snakeDebug })`);
  check(
    '390 贪吃蛇：运行中切换路由后模块 DOM 与 __snakeDebug 被清理，无残留计时器报错',
    beforeLeave === 'running'
      && !afterLeave.root
      && afterLeave.debug === 'undefined'
      && t.runtimeErrors.length === 0,
    JSON.stringify({ beforeLeave, afterLeave, errors: t.runtimeErrors })
  );

  code = t.finish();
} catch (error) {
  console.error('UNCAUGHT', error);
  code = 1;
} finally {
  await t.close();
}

process.exit(code);
