/**
 * 砖块方块 BRICK_BLOCKS.EXE 回归：
 * 1. 纯逻辑：7-bag、经典 ±1 墙踢 / 异变 SRS 墙踢、400 / 500ms 锁定延迟与 15 次重置、
 *    经典计分 100/300/500/800 × 等级、软降 +1 / 硬降 +2、HOLD 仅异变且每次落地重置、
 *    OVERCLOCK 能量 8/20/36/60、满 100 进入 8 秒 OVERDRIVE 得分 ×2、每 8 行故障行预警 1.2s 顶入、
 *    清掉故障行额外 +50 × 等级、顶出 Game Over；
 * 2. 真机页面：注册 / 路由 / 共享砖块外壳 / 纯 CSS 按键（0 img、真实 button、44px 热区）、
 *    经典单色点阵 LCD 与异变霓虹 CRT、HOLD / 幽灵落点 / 3 个 NEXT 仅异变、暂停 / 重开 / 返回待机二次确认、
 *    结算 NEW BEST 与本地存档（最高分 / 音效 / 上次模式）、减弱动效降级、离场清理；
 * 3. 布局：1280 桌面，390 / 375 / 360 / 320 竖屏与 844×390 横屏一屏可玩、无横向溢出、无弹层裁切。
 * 运行：TEST_SHOTS_DIR=/tmp/brick-blocks-shots node tests/brick-blocks.test.mjs
 */
import * as core from '../modules/games/brick-blocks-core.js';
import { __test__ as bbUi } from '../modules/games/brick-blocks.js';
import { launchTestSite, sleep } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'brick-blocks' });
let code = 1;

try {
  const { js, check, waitFor } = t;

  /* ======================================================================
     一、纯逻辑核心
     ====================================================================== */
  {
    const g = core.createGame('classic', () => 0.37);
    const seven = [g.active.type, ...g.queue.slice(0, 6)];
    check('经典 7-bag：首轮 7 个方块恰好包含 I/O/T/S/Z/J/L 各一个',
      seven.length === 7 && new Set(seven).size === 7 && core.TYPES.every((type) => seven.includes(type)),
      JSON.stringify(seven));
  }

  {
    const g = core.createGame('classic', Math.random);
    core.__test__.setActive(g, 'I', { x: -2, y: 5, rot: 1 });
    const classicKick = core.rotate(g);
    const v = core.createGame('overclock', Math.random);
    core.__test__.setActive(v, 'I', { x: -2, y: 5, rot: 1 });
    const srsKick = core.rotate(v);
    check('墙踢：经典只做 ±1 水平踢（左侧竖向 I 转横失败），异变 SRS 成功右踢 +2 到 x=0',
      classicKick === false && srsKick === true && v.active.rot === 2 && v.active.x === 0,
      JSON.stringify({ classicKick, srsKick, active: v.active }));
  }

  {
    const c = core.createGame('classic', Math.random);
    core.__test__.setActive(c, 'O', { x: 4, y: 18, rot: 0 });
    core.tick(c, 399);
    const cBefore = c.stats.pieces;
    core.tick(c, 1);
    const cAfter = c.stats.pieces;
    const o = core.createGame('overclock', Math.random);
    core.__test__.setActive(o, 'O', { x: 4, y: 18, rot: 0 });
    core.tick(o, 499);
    const oBefore = o.stats.pieces;
    core.tick(o, 1);
    const oAfter = o.stats.pieces;
    check('锁定延迟：经典 400ms（399 未锁 / 400 锁定），异变 500ms（499 未锁 / 500 锁定）',
      cBefore === 0 && cAfter === 1 && oBefore === 0 && oAfter === 1,
      JSON.stringify({ cBefore, cAfter, oBefore, oAfter }));
  }

  {
    const o = core.createGame('overclock', Math.random);
    core.__test__.setActive(o, 'O', { x: 4, y: 18, rot: 0 });
    for (let i = 0; i < 24; i++) core.moveHorizontal(o, i % 2 === 0 ? -1 : 1);
    const resets = o.lockResets;
    core.tick(o, 500);
    check('异变锁定重置：地面移动最多重置 15 次，达到上限后 500ms 仍会正常锁定',
      resets === core.LOCK_RESET_LIMIT && o.stats.pieces === 1,
      JSON.stringify({ resets, pieces: o.stats.pieces }));
  }

  {
    const c = core.createGame('classic', Math.random);
    core.holdPiece(c);
    const classicHold = c.hold;
    const o = core.createGame('overclock', Math.random);
    const first = o.active.type;
    const held = core.holdPiece(o);
    const afterFirst = { hold: o.hold, active: o.active.type, used: o.holdUsed };
    const second = core.holdPiece(o);
    core.__test__.setActive(o, 'O', { x: 4, y: 18, rot: 0 });
    core.tick(o, 500);
    const reused = o.holdUsed;
    const third = core.holdPiece(o);
    check('HOLD：经典不可用；异变首次暂存 / 同次落地前禁止再次使用 / 落地后恢复可交换',
      classicHold === null && held === true && afterFirst.hold === first && afterFirst.used === true
        && afterFirst.active !== first && second === false && reused === false && third === true,
      JSON.stringify({ classicHold, held, afterFirst, second, reused, third, hold: o.hold }));
  }

  {
    const points = [1, 2, 3, 4].map((n) => {
      const g = core.createGame('classic', Math.random);
      const res = core.__test__.simulateClear(g, n);
      return res.points;
    });
    const g = core.createGame('classic', Math.random);
    core.__test__.setLines(g, 10);
    const lv2 = core.__test__.simulateClear(g, 4).points;
    check('经典计分：1/2/3/4 行 = 100/300/500/800，等级 2 时四行 1600',
      JSON.stringify(points) === JSON.stringify([100, 300, 500, 800]) && lv2 === 1600,
      JSON.stringify({ points, lv2 }));
  }

  {
    const g = core.createGame('classic', Math.random);
    core.__test__.setActive(g, 'O', { x: 4, y: 0, rot: 0 });
    const startScore = g.score;
    const moved = core.softStep(g);
    const softScore = g.score - startScore;
    const drop = core.hardDrop(g);
    check('软降 +1 / 硬降 +2×格数：软降下一格 +1，硬降得分 = 1 + 2×下落格数',
      moved === true && softScore === 1 && drop > 0 && g.score === startScore + 1 + drop * 2 && g.stats.pieces === 1,
      JSON.stringify({ moved, softScore, drop, score: g.score, pieces: g.stats.pieces }));
  }

  {
    const gains = [1, 2, 3, 4].map((n) => {
      const g = core.createGame('overclock', Math.random);
      core.__test__.simulateClear(g, n);
      return g.energy;
    });
    const od = core.createGame('overclock', () => 0.5);
    core.__test__.simulateClear(od, 4);
    core.__test__.simulateClear(od, 4);
    const started = od.overdriveActive && od.overdriveRemaining === core.OVERDRIVE_MS && od.energy === 0;
    const before = od.score;
    core.drainEvents(od);
    core.__test__.simulateClear(od, 4);
    const doubled = od.score - before;
    core.tick(od, 7999);
    const stillOn = od.overdriveActive;
    core.tick(od, 1);
    const ended = !od.overdriveActive && od.energy === 0;
    check('OVERCLOCK 能量：1/2/3/4 行 = +8/20/36/60，满 100 进入 8 秒 OVERDRIVE，期间得分 ×2，8 秒后清零结束',
      JSON.stringify(gains) === JSON.stringify([8, 20, 36, 60]) && started
        && doubled > 0 && doubled >= 800 * 2 && stillOn && ended,
      JSON.stringify({ gains, started, before, doubled, score: od.score, stillOn, ended }));
  }

  {
    const g = core.createGame('overclock', () => 0.31);
    core.__test__.simulateClear(g, 4); // 4 行，能量 60，不会超频
    for (let i = 0; i < 4; i++) core.__test__.simulateClear(g, 1); // 共 8 行，能量 92
    const warn = g.warning ? { ...g.warning } : null;
    core.drainEvents(g);
    core.tick(g, 1199);
    const before = { rows: g.garbageRows, armed: Boolean(g.warning) };
    core.tick(g, 1);
    const bottom = g.board[core.ROWS - 1].slice();
    const gapCount = bottom.filter((c) => c === null).length;
    const gapEmptyAt = warn ? bottom[warn.gap] === null : false;
    const garbageCells = bottom.filter((c) => c === 'G').length;
    const eventTypes = core.drainEvents(g).map((e) => e.type);
    check('故障行入侵：每累计 8 行触发 1.2s 预警；1199ms 尚未顶入，1200ms 从底部顶入 1 行故障块并留 1 个缺口',
      warn && warn.remaining === 1200 && warn.gap >= 0 && warn.gap < 10
        && before.rows === 0 && before.armed === true && g.garbageRows === 1
        && gapCount === 1 && gapEmptyAt && garbageCells === 9 && eventTypes.includes('garbage:insert'),
      JSON.stringify({ warn, before, gapCount, gapEmptyAt, garbageCells, garbageRows: g.garbageRows, eventTypes }));

    const a = core.createGame('overclock', Math.random);
    const pm = core.__test__.simulateClear(a, 1, 0);
    const b = core.createGame('overclock', Math.random);
    const pg = core.__test__.simulateClear(b, 1, 1);
    check('清掉故障行额外 +50 × 等级：同条件下一行含故障块比普通一行多 50 分',
      pm.points === 100 && pg.points === 150 && pg.garbageBonus === 50,
      JSON.stringify({ pm, pg }));
  }

  {
    const g = core.createGame('overclock', () => 0.2);
    core.__test__.simulateClear(g, 4);
    for (let i = 0; i < 4; i++) core.__test__.simulateClear(g, 1);
    core.__test__.setBoard(g, [{ y: 0, cell: 'G' }]);
    core.tick(g, 1200);
    check('故障行顶出：最顶行已有方块时再顶入故障行直接 Game Over',
      g.status === 'over' && core.drainEvents(g).some((e) => e.type === 'gameover'),
      JSON.stringify({ status: g.status }));

    const top = core.createGame('classic', Math.random);
    core.__test__.setActive(top, 'O', { x: 4, y: -2, rot: 0 });
    core.lockPiece(top);
    check('方块在可见区域上方锁定会顶出 Game Over', top.status === 'over', JSON.stringify({ status: top.status }));
  }

  check('存档清洗：非法最高分归零、音效默认开、模式仅 classic / overclock',
    JSON.stringify(bbUi.sanitizeStore({ classicBest: -5, overclockBest: 'abc', sound: 0, mode: 'weird' })) === JSON.stringify({ classicBest: 0, overclockBest: 0, sound: false, mode: 'classic' })
      && bbUi.STORAGE_KEY === 'mod-brick-blocks-v1',
    JSON.stringify(bbUi.sanitizeStore({ classicBest: -5, overclockBest: 'abc', sound: 0, mode: 'weird' })));

  /* ======================================================================
     二、页面交互（390×844 手机竖屏）
     ====================================================================== */
  const rectExpr = (selector) => `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
  })()`;

  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 1 });
  await t.goto('game/brick-blocks', 180);
  await waitFor(`Boolean(window.__brickBlocksDebug) && Boolean(document.querySelector('.mod-brick-blocks'))`, 9000);
  await sleep(300);

  const init = await js(`(() => {
    const root = document.querySelector('.mod-brick-blocks');
    const shell = root.querySelector('.brick-shell');
    const lcd = root.querySelector('.bb-lcd');
    const keys = [...root.querySelectorAll('.brick-key')].map((el) => {
      const r = el.getBoundingClientRect();
      const cap = el.querySelector('.brick-key__cap');
      const label = el.querySelector('.brick-key__label');
      const cs = getComputedStyle(cap);
      const visible = !el.hidden && getComputedStyle(el).display !== 'none';
      const capRect = cap.getBoundingClientRect();
      const labelRect = label ? label.getBoundingClientRect() : null;
      const labelAbove = Boolean(labelRect && labelRect.bottom <= capRect.top + 0.5);
      return {
        btn: el.dataset.bbBtn, tag: el.tagName, visible, w: r.width, h: r.height, radius: cs.borderRadius, disabled: el.disabled,
        hidden: el.hidden, capText: cap.textContent.trim(), labelText: label ? label.textContent.trim() : '',
        aria: el.getAttribute('aria-label') || '',
        gap: labelRect ? (labelAbove ? capRect.top - labelRect.bottom : labelRect.top - capRect.bottom) : null,
        labelAbove,
        bottom: Math.max(capRect.bottom, labelRect ? labelRect.bottom : 0),
        labelShadow: label ? getComputedStyle(label).textShadow : 'none'
      };
    });
    const brand = root.querySelector('.brick-shell__brand');
    const side = root.querySelector('.brick-shell__side');
    const styleLinks = [...document.querySelectorAll('link[data-module-style]')].map((l) => l.getAttribute('href'));
    return {
      rootClass: root.className,
      useArcade: root.querySelector('.arcade-cabinet') !== null || root.classList.contains('arcade-shell'),
      images: root.querySelectorAll('img').length,
      externalCss: [...root.querySelectorAll('*')].some((el) => /url\\(['"]?https?:/.test(getComputedStyle(el).backgroundImage)),
      brickStyle: styleLinks.some((h) => h.includes('shared/brick-handheld.css')),
      moduleStyle: styleLinks.some((h) => h.includes('modules/games/brick-blocks.css')),
      arcadeLoaded: styleLinks.some((h) => h.includes('shared/arcade-shell.css')),
      shellTag: shell.tagName,
      brandText: brand.textContent.replace(/\s+/g, ' ').trim(),
      brandLabel: brand.getAttribute('aria-label'),
      decoMask: getComputedStyle(side).maskImage || getComputedStyle(side).webkitMaskImage,
      decoColor: getComputedStyle(side).backgroundColor,
      shellBottom: shell.getBoundingClientRect().bottom,
      keys,
      overlayView: root.querySelector('[data-bb-overlay]').dataset.bbView,
      overlayText: window.__brickBlocksDebug.getOverlayText(),
      phase: root.dataset.phase,
      mode: root.dataset.mode,
      lcdBg: getComputedStyle(lcd).backgroundColor,
      overflowX: document.documentElement.scrollWidth - innerWidth,
      rootBottom: Math.round(root.getBoundingClientRect().bottom),
      vh: innerHeight
    };
  })()`);
  check('注册与共享外壳：走 brick-shell 而非霓虹街机机柜，shared/brick-handheld.css 已加载且模块 CSS 同步',
    init.rootClass.includes('mod-brick-blocks') && init.shellTag === 'DIV' && init.brickStyle && init.moduleStyle && !init.arcadeLoaded && !init.useArcade,
    JSON.stringify(init));
  check('纯 CSS + 内联 SVG：模块内 0 张 <img>，无外部 http 背景图',
    init.images === 0 && init.externalCss === false, JSON.stringify({ images: init.images, externalCss: init.externalCss }));
  const visibleKeys = init.keys.filter((k) => k.visible);
  const holdInit = init.keys.find((k) => k.btn === 'hold');
  const upKey = init.keys.find((k) => k.btn === 'drop');
  check('实体按键：9 枚按键（无 RESET）= 3 功能 + 4 方向 + ROTATE + HOLD，全为真 <button>、热区 ≥44×44、圆形塑料键帽；经典模式 HOLD 隐藏且禁用',
    init.keys.length === 9 && visibleKeys.length === 8 && visibleKeys.every((k) => k.tag === 'BUTTON' && k.w >= 44 && k.h >= 44)
      && visibleKeys.filter((k) => ['drop', 'left', 'right', 'down', 'rotate'].includes(k.btn)).every((k) => k.radius.includes('50%') || parseFloat(k.radius) >= 20)
      && holdInit.hidden === true && holdInit.visible === false && holdInit.disabled === true,
    JSON.stringify(init.keys));
  check('顶部铭牌：序号 + 英文名 12 · BRICK BLOCKS，不再出现 SUPER；两侧像素纹饰走 mask 且颜色来自变量',
    init.brandText === '12 · BRICK BLOCKS' && init.brandLabel === '12 · BRICK BLOCKS' && !/SUPER/i.test(init.brandText)
      && /url\(/.test(init.decoMask || '') && init.decoColor === 'rgb(41, 34, 10)',
    JSON.stringify({ brandText: init.brandText, brandLabel: init.brandLabel, decoMask: init.decoMask, decoColor: init.decoColor }));
  check('十字键上方为 ↑ / UP：标准上键外观，保留硬降动作并更新无障碍名称',
    upKey.capText === '↑' && upKey.labelText === 'UP' && /^UP/.test(upKey.aria),
    JSON.stringify(upKey));
  check('按钮下方英文标签不被键帽阴影遮挡：与键帽底部留出净空、无文字阴影、全部在机身内',
    visibleKeys.filter((k) => k.labelText).every((k) => k.gap >= 3.5 && k.labelShadow === 'none' && k.bottom <= init.shellBottom),
    JSON.stringify(visibleKeys.filter((k) => k.labelText).map((k) => ({ btn: k.btn, gap: Math.round(k.gap * 10) / 10, bottom: k.bottom, shell: init.shellBottom }))));

  // 皮肤变量可覆盖：换机身主色 / 按键色 / 纹饰色应立即生效，且不用改共享 CSS
  const skinned = await js(`(() => {
    const shell = document.querySelector('.brick-shell');
    const cap = document.querySelector('[data-bb-btn="rotate"] .brick-key__cap');
    const side = document.querySelector('.brick-shell__side');
    const before = { body: getComputedStyle(shell).backgroundImage, key: getComputedStyle(cap).backgroundImage, deco: getComputedStyle(side).backgroundColor };
    shell.style.setProperty('--brick-body-main', '#336699');
    shell.style.setProperty('--brick-key-big-main', '#ff6600');
    shell.style.setProperty('--brick-deco-color', '#cc3366');
    const after = { body: getComputedStyle(shell).backgroundImage, key: getComputedStyle(cap).backgroundImage, deco: getComputedStyle(side).backgroundColor };
    shell.style.removeProperty('--brick-body-main');
    shell.style.removeProperty('--brick-key-big-main');
    shell.style.removeProperty('--brick-deco-color');
    return { before, after };
  })()`);
  check('外壳可换肤：覆盖机身 / 旋转大键 / 纹饰颜色变量后三处立即变化，默认黄色不受影响',
    skinned.before.body !== skinned.after.body && skinned.before.key !== skinned.after.key && skinned.before.deco !== skinned.after.deco
      && skinned.after.body.includes('rgb(51, 102, 153)') && skinned.after.key.includes('rgb(255, 102, 0)') && skinned.after.deco === 'rgb(204, 51, 102)',
    JSON.stringify(skinned));
  check('待机屏：默认经典模式、LCD 灰绿点阵底、弹层在屏幕内部、无横向溢出且一屏内',
    init.phase === 'idle' && init.mode === 'classic' && init.lcdBg === 'rgb(183, 194, 166)'
      && init.overlayView === 'idle' && /经典/.test(init.overlayText) && /异变/.test(init.overlayText) && /开始游戏/.test(init.overlayText)
      && init.overflowX <= 0 && init.rootBottom <= init.vh + 1,
    JSON.stringify(init));
  await t.shot('390-待机-经典');

  // 模拟点击“开始游戏”（真实 click）
  await js(`document.querySelector('[data-bb-action="start"]').click()`);
  await waitFor(`window.__brickBlocksDebug.snapshot().phase === 'active'`, 2500, 30);
  await sleep(150);
  await js(`window.__brickBlocksDebug.freeze()`);

  const classicReady = await js(`(() => {
    const root = document.querySelector('.mod-brick-blocks');
    const side = root.querySelector('.bb-side');
    const extra = [...root.querySelectorAll('.bb-next-extra')].map((c) => getComputedStyle(c).display);
    const combo = root.querySelector('.bb-stat.bb-var-only');
    const energy = root.querySelector('[data-bb-energy]');
    const hold = root.querySelector('[data-bb-hold]').parentElement;
    const holdBtn = root.querySelector('[data-bb-btn="hold"]');
    const scan = getComputedStyle(root.querySelector('.bb-scan')).display;
    return {
      phase: window.__brickBlocksDebug.snapshot().phase,
      active: window.__brickBlocksDebug.snapshot().game.active,
      extraDisplay: extra,
      comboDisplay: getComputedStyle(combo).display,
      energyDisplay: getComputedStyle(energy).display,
      holdDisplay: getComputedStyle(hold).display,
      holdDisabled: holdBtn.disabled,
      holdHidden: holdBtn.hidden,
      holdBtnVisible: !holdBtn.hidden && getComputedStyle(holdBtn).display !== 'none',
      scan,
      inProgress: window.__brickBlocksDebug.isInProgress(),
      lcdClass: root.querySelector('.bb-lcd').className,
      gutterBg: getComputedStyle(root.querySelector('.bb-playfield')).backgroundImage,
      boardBg: getComputedStyle(root.querySelector('.bb-board')).backgroundImage,
      wallAlpha: (() => {
        const c = root.querySelector('.bb-board');
        const ctx = c.getContext('2d');
        const dpr = c._bbDpr || 1;
        return ctx.getImageData(Math.round(dpr * 1.9), Math.round(c.height * 0.45), 1, 1).data[3];
      })()
    };
  })()`);
  check('经典模式开局长相：只显示 1 个 NEXT，无 HOLD / COMBO / 能量槽，无扫描线，HOLD 实体键隐藏',
    classicReady.phase === 'active' && classicReady.active && classicReady.extraDisplay.every((d) => d === 'none')
      && classicReady.comboDisplay === 'none' && classicReady.energyDisplay === 'none' && classicReady.holdDisplay === 'none'
      && classicReady.holdDisabled === true && classicReady.holdHidden === true && classicReady.holdBtnVisible === false
      && classicReady.scan === 'none' && !classicReady.lcdClass.includes('is-overdrive'),
    JSON.stringify(classicReady));
  check('经典棋盘边界：外侧死区为斜纹暗底、棋盘本体为实底点阵，四边墙面线已绘制',
    /repeating-linear-gradient/.test(classicReady.gutterBg) && /radial-gradient/.test(classicReady.boardBg)
      && classicReady.gutterBg !== classicReady.boardBg && classicReady.wallAlpha > 30,
    JSON.stringify({ gutterBg: classicReady.gutterBg, boardBg: classicReady.boardBg, wallAlpha: classicReady.wallAlpha }));
  await t.shot('390-对局-经典');

  // 真实按钮点击：左移、旋转、软降、硬降（T 方块便于验证旋转）
  await js(`window.__brickBlocksDebug.setActive('T', { x: 3, y: 0, rot: 0 })`);
  const beforeAct = await js(`window.__brickBlocksDebug.snapshot()`);
  await js(`document.querySelector('[data-bb-btn="left"]').click()`);
  await sleep(40);
  const afterLeft = await js(`window.__brickBlocksDebug.snapshot()`);
  await js(`document.querySelector('[data-bb-btn="rotate"]').click()`);
  await sleep(40);
  const afterRotate = await js(`window.__brickBlocksDebug.snapshot()`);
  await js(`document.querySelector('[data-bb-btn="down"]').click()`);
  await sleep(40);
  const afterDown = await js(`window.__brickBlocksDebug.snapshot()`);
  await js(`document.querySelector('[data-bb-btn="drop"]').click()`);
  await sleep(50);
  const afterDrop = await js(`window.__brickBlocksDebug.snapshot()`);
  check('真按钮操作：← 左移一格、ROTATE 顺时针旋转、↓ 软降一格 +1 分、UP(↑) 硬降锁定并抬分',
    afterLeft.game.active.x === beforeAct.game.active.x - 1
      && afterRotate.game.active.rot === (afterLeft.game.active.rot + 1) % 4
      && afterDown.game.active.y === afterRotate.game.active.y + 1
      && afterDown.game.score === afterRotate.game.score + 1
      && afterDrop.game.stats.pieces === 1 && afterDrop.game.score > afterDown.game.score
      && afterDrop.game.active !== null,
    JSON.stringify({ before: beforeAct.game.active, afterLeft: afterLeft.game.active, afterRotate: afterRotate.game.active, afterDown: afterDown.game.active, score: [beforeAct.game.score, afterDown.game.score, afterDrop.game.score], pieces: afterDrop.game.stats.pieces }));

  // 长按左键：pointerdown 连续移动
  const holdBefore = await js(`window.__brickBlocksDebug.snapshot().game.active.x`);
  await js(`(() => { const el = document.querySelector('[data-bb-btn="right"]'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse', pointerId: 1 })); })()`);
  await sleep(360);
  await js(`(() => { const el = document.querySelector('[data-bb-btn="right"]'); el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerType: 'mouse', pointerId: 1 })); })()`);
  await sleep(40);
  const holdAfter = await js(`window.__brickBlocksDebug.snapshot().game.active.x`);
  check('方向键长按：按住 → 170ms 后按 65ms 间隔连续移动，松手停止', holdAfter > holdBefore + 1, JSON.stringify({ holdBefore, holdAfter }));

  // 暂停 / 继续 / RESET 二次确认 / 取消
  await js(`document.querySelector('[data-bb-btn="pause"]').click()`);
  await sleep(100);
  const paused = await js(`(() => { const s=window.__brickBlocksDebug.snapshot(); const ov=document.querySelector('[data-bb-overlay]'); return { phase:s.phase, view:s.overlay, text:window.__brickBlocksDebug.getOverlayText(), inProgress:window.__brickBlocksDebug.isInProgress(), ch:ov.clientHeight, sh:ov.scrollHeight }; })()`);
  check('S/P 暂停：弹出屏幕内暂停层、显示继续 / 重新开始 / 返回待机、对局仍算进行中且弹层不溢出',
    paused.phase === 'paused' && paused.view === 'paused' && /已暂停/.test(paused.text) && /继续游戏/.test(paused.text)
      && paused.inProgress === true && paused.sh <= paused.ch + 1,
    JSON.stringify(paused));
  await t.shot('390-暂停-经典');
  await js(`document.querySelector('[data-bb-action="resume"]').click()`);
  await sleep(80);
  const resumed = await js(`window.__brickBlocksDebug.snapshot()`);
  check('暂停层点击继续：恢复 active 并收起弹层', resumed.phase === 'active' && resumed.overlay === 'none' && resumed.game.status === 'active', JSON.stringify({ phase: resumed.phase, overlay: resumed.overlay }));

  await js(`window.__brickBlocksDebug.freeze()`);
  await js(`document.querySelector('[data-bb-btn="pause"]').click()`);
  await sleep(80);
  await js(`document.querySelector('[data-bb-action="restart-ask"]').click()`);
  await sleep(80);
  const resetAsk = await js(`(() => { const s=window.__brickBlocksDebug.snapshot(); return { phase:s.phase, view:s.overlay, text:window.__brickBlocksDebug.getOverlayText(), score:s.game.score, pieces:s.game.stats.pieces }; })()`);
  check('重开二次确认（暂停 → 重新开始）：先询问“重新开始？”，不直接清空本局',
    resetAsk.phase === 'confirm' && resetAsk.view === 'confirm' && /重新开始/.test(resetAsk.text) && /确认重开/.test(resetAsk.text) && resetAsk.pieces >= 1,
    JSON.stringify(resetAsk));
  await js(`document.querySelector('[data-bb-action="cancel-confirm"]').click()`);
  await sleep(80);
  const resetCancel = await js(`window.__brickBlocksDebug.snapshot()`);
  check('重开确认点“继续本局”：回到暂停层且保留分数 / 已锁定方块',
    resetCancel.phase === 'paused' && resetCancel.overlay === 'paused' && resetCancel.game.stats.pieces === resetAsk.pieces && resetCancel.game.score === resetAsk.score,
    JSON.stringify({ phase: resetCancel.phase, pieces: resetCancel.game.stats.pieces, score: resetCancel.game.score }));
  await js(`document.querySelector('[data-bb-action="resume"]').click()`);
  await sleep(80);

  await js(`document.querySelector('[data-bb-btn="power"]').click()`);
  await sleep(80);
  const powerAsk = await js(`({ snap: window.__brickBlocksDebug.snapshot(), text: window.__brickBlocksDebug.getOverlayText() })`);
  check('ON/OFF 二次确认：对局中点击 ON/OFF 先询问“结束本局？”，不会直接回待机', powerAsk.snap.phase === 'confirm' && /结束本局/.test(powerAsk.text), JSON.stringify({ phase: powerAsk.snap.phase, view: powerAsk.snap.overlay, text: powerAsk.text }));
  await js(`document.querySelector('[data-bb-action="idle-confirm"]').click()`);
  await sleep(80);
  const toIdle = await js(`window.__brickBlocksDebug.snapshot()`);
  check('结束本局：确认后回到待机屏、棋盘清空、对局进行中状态解除',
    toIdle.phase === 'idle' && toIdle.overlay === 'idle' && toIdle.game === null && (await js(`window.__brickBlocksDebug.isInProgress()`)) === false,
    JSON.stringify({ phase: toIdle.phase, view: toIdle.overlay, game: toIdle.game }));

  // 切换到异变模式（待机层真实点击）
  await js(`document.querySelector('[data-bb-mode-btn="overclock"]').click()`);
  await sleep(320);
  const variantIdle = await js(`(() => {
    const root = document.querySelector('.mod-brick-blocks');
    const lcd = root.querySelector('.bb-lcd');
    const shell = root.querySelector('.brick-shell');
    return { mode: window.__brickBlocksDebug.snapshot().mode, dataMode: root.dataset.mode, brickMode: shell.dataset.brickMode, lcdBg: getComputedStyle(lcd).backgroundColor, overlay: root.querySelector('[data-bb-overlay]').dataset.bbView, store: window.__brickBlocksDebug.snapshot().store };
  })()`);
  check('待机层切换异变：机身与 LCD 进入 overclock 配色（深蓝黑底），并写入上次模式存档',
    variantIdle.mode === 'overclock' && variantIdle.dataMode === 'overclock' && variantIdle.brickMode === 'overclock'
      && variantIdle.lcdBg === 'rgb(5, 10, 20)' && variantIdle.store.mode === 'overclock',
    JSON.stringify(variantIdle));
  await t.shot('390-待机-异变');

  await js(`document.querySelector('[data-bb-action="start"]').click()`);
  await waitFor(`window.__brickBlocksDebug.snapshot().phase === 'active' && window.__brickBlocksDebug.snapshot().mode === 'overclock'`, 2500, 30);
  await sleep(160);
  await js(`window.__brickBlocksDebug.freeze()`);
  await js(`window.__brickBlocksDebug.forceQueue(['T', 'I', 'O', 'L', 'J'])`);
  await sleep(40);

  const variantReady = await js(`(() => {
    const root = document.querySelector('.mod-brick-blocks');
    const extra = [...root.querySelectorAll('.bb-next-extra')].map((c) => getComputedStyle(c).display);
    const holdBlock = root.querySelector('[data-bb-hold]').parentElement;
    const energy = root.querySelector('[data-bb-energy]');
    const combo = root.querySelector('.bb-stat.bb-var-only');
    const scan = getComputedStyle(root.querySelector('.bb-scan')).display;
    const holdBtn = root.querySelector('[data-bb-btn="hold"]');
    const holdCap = holdBtn.querySelector('.brick-key__cap');
    const hb = holdCap.getBoundingClientRect();
    const s = window.__brickBlocksDebug.snapshot();
    return {
      extra, holdDisplay: getComputedStyle(holdBlock).display, energyDisplay: getComputedStyle(energy).display, comboDisplay: getComputedStyle(combo).display, scan,
      holdDisabled: holdBtn.disabled, holdHidden: holdBtn.hidden, holdVisible: !holdBtn.hidden && getComputedStyle(holdBtn).display !== 'none',
      holdW: hb.width, holdH: hb.height, holdCapKey: holdBtn.className, active: s.game.active, ghostY: s.game.ghostY,
      gutterBg: getComputedStyle(root.querySelector('.bb-playfield')).backgroundImage,
      boardBg: getComputedStyle(root.querySelector('.bb-board')).backgroundImage,
      wallAlpha: (() => {
        const c = root.querySelector('.bb-board');
        const ctx = c.getContext('2d');
        const dpr = c._bbDpr || 1;
        return ctx.getImageData(Math.round(dpr * 1.9), Math.round(c.height * 0.55), 1, 1).data[3];
      })()
    };
  })()`);
  check('异变模式开局长相：3 个 NEXT、HOLD 槽与 HOLD 实体键显示且可用、COMBO 与 OVERCLOCK 能量条可见、扫描线开启',
    variantReady.extra.every((d) => d !== 'none') && variantReady.holdDisplay !== 'none' && variantReady.energyDisplay !== 'none'
      && variantReady.comboDisplay !== 'none' && variantReady.scan !== 'none' && variantReady.holdDisabled === false
      && variantReady.holdHidden === false && variantReady.holdVisible === true && variantReady.holdW >= 30 && variantReady.holdH >= 20 && /brick-key--hold/.test(variantReady.holdCapKey),
    JSON.stringify(variantReady));
  check('异变棋盘边界：右侧信息栏外的左右余量是紫色斜纹死区，10×20 棋盘本体实底并带青色墙面线',
    /repeating-linear-gradient/.test(variantReady.gutterBg) && /radial-gradient/.test(variantReady.boardBg)
      && variantReady.gutterBg !== variantReady.boardBg && variantReady.wallAlpha > 30,
    JSON.stringify({ gutterBg: variantReady.gutterBg, boardBg: variantReady.boardBg, wallAlpha: variantReady.wallAlpha }));
  await t.shot('390-异变-开局');

  // HOLD 真点击 + 落地后重置可再用；不可用时保留完整 3D 键帽，只压暗
  const holdStyleBefore = await js(`(() => {
    const el = document.querySelector('[data-bb-btn="hold"]');
    const cap = el.querySelector('.brick-key__cap');
    const cs = getComputedStyle(el);
    const ccs = getComputedStyle(cap);
    const r = cap.getBoundingClientRect();
    return { bg: ccs.backgroundImage, shadow: ccs.boxShadow, opacity: cs.opacity, filter: cs.filter, w: r.width, h: r.height };
  })()`);
  await js(`document.querySelector('[data-bb-btn="hold"]').click()`);
  await sleep(60);
  const hold1 = await js(`window.__brickBlocksDebug.snapshot()`);
  const holdDisabled1 = await js(`document.querySelector('[data-bb-btn="hold"]').disabled`);
  const holdStyleAfter = await js(`(() => {
    const el = document.querySelector('[data-bb-btn="hold"]');
    const cap = el.querySelector('.brick-key__cap');
    const cs = getComputedStyle(el);
    const ccs = getComputedStyle(cap);
    const r = cap.getBoundingClientRect();
    return { bg: ccs.backgroundImage, shadow: ccs.boxShadow, opacity: cs.opacity, filter: cs.filter, w: r.width, h: r.height };
  })()`);
  check('HOLD 不可用外观：不做整颗透明或去阴影，保留完整键帽尺寸，只用表面明暗与低对比区分',
    holdStyleAfter.opacity === '1' && holdStyleAfter.filter === 'none'
      && holdStyleAfter.bg !== holdStyleBefore.bg && holdStyleAfter.bg !== 'none' && holdStyleAfter.shadow !== 'none'
      && holdStyleAfter.w === holdStyleBefore.w && holdStyleAfter.h === holdStyleBefore.h
      && (holdStyleAfter.shadow.match(/rgb/g) || []).length >= 4,
    JSON.stringify({ before: holdStyleBefore, after: holdStyleAfter }));
  check('HOLD 不可用后仍保持实体轮廓：立体阴影保留四层，仅颜色变化不再塌陷',
    holdStyleAfter.shadow !== holdStyleBefore.shadow && holdStyleAfter.shadow.split('px').length === holdStyleBefore.shadow.split('px').length,
    JSON.stringify({ before: holdStyleBefore.shadow, after: holdStyleAfter.shadow }));
  await js(`document.querySelector('[data-bb-btn="drop"]').click()`);
  await sleep(80);
  const hold2 = await js(`window.__brickBlocksDebug.snapshot()`);
  const holdDisabled2 = await js(`document.querySelector('[data-bb-btn="hold"]').disabled`);
  check('HOLD 真按钮：点击后当前方块进 HOLD 槽并切下一块，HOLD 键置灰；当前块落地后重新启用',
    hold1.game.hold === variantReady.active.type && hold1.game.holdUsed === true && holdDisabled1 === true
      && hold2.game.holdUsed === false && hold2.game.active !== null && holdDisabled2 === false,
    JSON.stringify({ hold: hold1.game.hold, disabled1: holdDisabled1, used2: hold2.game.holdUsed, disabled2: holdDisabled2 }));

  // 能量 / 超频 UI
  await js(`window.__brickBlocksDebug.simulateClear(4)`);
  await js(`window.__brickBlocksDebug.simulateClear(4)`);
  await sleep(80);
  const od = await js(`(() => {
    const root = document.querySelector('.mod-brick-blocks');
    const s = window.__brickBlocksDebug.snapshot();
    const lcd = root.querySelector('.bb-lcd');
    const banner = root.querySelector('[data-bb-banner]');
    const energy = root.querySelector('[data-bb-energy]');
    return { score:s.game.score, energy:s.game.energy, overdrive:s.game.overdriveActive, remaining:s.game.overdriveRemaining, lcdClass:lcd.className, bannerHidden:banner.hidden, bannerText:banner.textContent, energyClass:energy.className, warning:Boolean(s.game.warning) };
  })()`);
  check('OVERDRIVE 界面：两次四行消行触发 8 秒超频，LCD 边框脉冲类开启、顶部显示 OVERCLOCK、能量条切超频态',
    od.overdrive === true && od.remaining === 8000 && od.score > 0 && od.lcdClass.includes('is-overdrive') && od.bannerHidden === false && od.bannerText.includes('OVERCLOCK') && od.energyClass.includes('is-overdrive'),
    JSON.stringify(od));
  await t.shot('390-异变-超频');
  await js(`window.__brickBlocksDebug.advance(8100)`);
  await sleep(80);
  const odEnd = await js(`(() => { const root=document.querySelector('.mod-brick-blocks'); const s=window.__brickBlocksDebug.snapshot(); return { overdrive:s.game.overdriveActive, energy:s.game.energy, lcdClass:root.querySelector('.bb-lcd').className, bannerHidden:root.querySelector('[data-bb-banner]').hidden, phase:s.phase }; })()`);
  check('OVERDRIVE 结束：8 秒后能量清零、移除脉冲类、隐藏 OVERCLOCK 横幅',
    odEnd.overdrive === false && odEnd.energy === 0 && !odEnd.lcdClass.includes('is-overdrive') && odEnd.bannerHidden === true && odEnd.phase === 'active',
    JSON.stringify(odEnd));

  // 故障行预警 + 顶入 UI（重新开一局干净的异变，避免当前已 8 行）
  await js(`window.__brickBlocksDebug.restart()`);
  await waitFor(`window.__brickBlocksDebug.snapshot().phase === 'active'`, 2000, 30);
  await js(`window.__brickBlocksDebug.freeze()`);
  await js(`window.__brickBlocksDebug.simulateClear(4)`);
  for (let i = 0; i < 4; i++) await js(`window.__brickBlocksDebug.simulateClear(1)`);
  await sleep(80);
  const warning = await js(`(() => {
    const root = document.querySelector('.mod-brick-blocks');
    const s = window.__brickBlocksDebug.snapshot();
    const w = root.querySelector('[data-bb-warning]');
    return { warning:s.game.warning, lines:s.game.lines, energy:s.game.energy, warningHidden:w.hidden, warningText:w.textContent, lcdClass:root.querySelector('.bb-lcd').className, remaining:s.game.warning?.remaining };
  })()`);
  check('故障行预警界面：累计消除 8 行时显示 WARNING // GARBAGE INBOUND、标出缺口列、1.2s 倒计时开始且不暂停对局',
    warning.warning && warning.warning.remaining === 1200 && warning.lines === 8 && warning.energy === 92
      && warning.warningHidden === false && /WARNING/.test(warning.warningText) && /缺口第/.test(warning.warningText)
      && warning.lcdClass.includes('is-warning') && warning.warning.gap >= 0 && warning.warning.gap < 10,
    JSON.stringify(warning));
  await t.shot('390-异变-故障预警');
  await js(`window.__brickBlocksDebug.advance(1300)`);
  await sleep(80);
  const garbage = await js(`window.__brickBlocksDebug.snapshot()`);
  const bottomRow = garbage.game.board[core.ROWS - 1];
  const gapCount = bottomRow.filter((c) => c === '.').length;
  const garbageCount = bottomRow.filter((c) => c === 'G').length;
  const warningHiddenAfter = await js(`document.querySelector('[data-bb-warning]').hidden`);
  check('故障行顶入：1.2s 后底部出现 1 行灰黑故障块（9 格 G + 1 个缺口），预警层收起',
    garbage.game.garbageRows >= 1 && gapCount === 1 && garbageCount === 9 && bottomRow[warning.warning.gap] === '.' && warningHiddenAfter === true,
    JSON.stringify({ garbageRows: garbage.game.garbageRows, bottomRow, gapCount, garbageCount, gap: warning.warning.gap, warningHiddenAfter }));

  // 结算 / 最高分 / NEW BEST / 存档 / 再来一局
  await js(`window.__brickBlocksDebug.simulateClear(4)`);
  const beforeOver = await js(`window.__brickBlocksDebug.snapshot()`);
  await js(`(() => {
    const d = window.__brickBlocksDebug;
    d.setBoard([{ y: 0, cell: 'G' }, { y: 1, cell: 'G' }, { y: 2, cell: 'G' }]);
    d.setActive('O', { x: 4, y: -2, rot: 0 });
  })()`);
  await js(`window.__brickBlocksDebug.drop()`);
  await sleep(120);
  const over = await js(`(() => {
    const root = document.querySelector('.mod-brick-blocks');
    const s = window.__brickBlocksDebug.snapshot();
    const ov = root.querySelector('[data-bb-overlay]');
    return { phase:s.phase, status:s.game?.status, view:s.overlay, text:window.__brickBlocksDebug.getOverlayText(), newBest:s.newBest, store:s.store, inProgress:window.__brickBlocksDebug.isInProgress(), overlayCh:ov.clientHeight, overlaySh:ov.scrollHeight, rawStore: localStorage.getItem('mod-brick-blocks-v1') };
  })()`);
  check('异变结算：顶出后进入 GAME OVER，展示 SCORE / LINES / LEVEL / BEST / MAX COMBO，记录 NEW BEST 并写入本地存档',
    over.phase === 'over' && over.view === 'over' && /GAME OVER/.test(over.text) && /异变模式/.test(over.text) && /SCORE/.test(over.text)
      && /LINES/.test(over.text) && /LEVEL/.test(over.text) && /BEST/.test(over.text) && /MAX COMBO/.test(over.text)
      && over.newBest === true && over.store.overclockBest === beforeOver.game.score && over.store.overclockBest > 0
      && over.inProgress === false && over.overlaySh <= over.overlayCh + 1 && Boolean(over.rawStore),
    JSON.stringify({ phase: over.phase, view: over.view, text: over.text, newBest: over.newBest, store: over.store, ch: over.overlayCh, sh: over.overlaySh }));
  await t.shot('390-异变-结算');

  // 音效开关 + 模式 / 最高分刷新后持久化
  await js(`document.querySelector('[data-bb-btn="sound"]').click()`);
  await sleep(60);
  const soundOff = await js(`(() => { const b=document.querySelector('[data-bb-btn="sound"]'); return { pressed:b.getAttribute('aria-pressed'), store:window.__brickBlocksDebug.snapshot().store, rootSound:document.querySelector('.mod-brick-blocks').dataset.sound }; })()`);
  check('SOUND 开关：点击切到静音并写入存档，按钮 aria-pressed=false', soundOff.pressed === 'false' && soundOff.store.sound === false && soundOff.rootSound === 'off', JSON.stringify(soundOff));

  await js(`document.querySelector('[data-bb-action="switch-mode"]').click()`);
  await sleep(100);
  const switched = await js(`window.__brickBlocksDebug.snapshot()`);
  check('结算层“切换模式”：回到待机层重新选择模式，不清掉最高分', switched.phase === 'idle' && switched.overlay === 'idle' && switched.store.overclockBest === over.store.overclockBest, JSON.stringify({ phase: switched.phase, view: switched.overlay, best: switched.store.overclockBest }));

  // 刷新页面：存档恢复（模式异变、音效关、异变最高分）
  await t.goto('game/brick-blocks', 200);
  await waitFor(`Boolean(window.__brickBlocksDebug)`, 8000);
  await sleep(250);
  const persisted = await js(`(() => {
    const s = window.__brickBlocksDebug.snapshot();
    const root = document.querySelector('.mod-brick-blocks');
    const soundBtn = root.querySelector('[data-bb-btn="sound"]');
    return { mode:s.mode, store:s.store, overlayText:window.__brickBlocksDebug.getOverlayText(), brickMode:root.querySelector('.brick-shell').dataset.brickMode, pressed:soundBtn.getAttribute('aria-pressed') };
  })()`);
  check('刷新恢复：上次异变模式、音效关闭、异变最高分保留，待机层标明“异变最高”数值',
    persisted.mode === 'overclock' && persisted.brickMode === 'overclock' && persisted.store.sound === false && persisted.pressed === 'false'
      && persisted.store.overclockBest === over.store.overclockBest && /异变最高/.test(persisted.overlayText) && persisted.overlayText.includes(String(over.store.overclockBest).padStart(6, '0')),
    JSON.stringify(persisted));

  // 减弱动效（异变）：粒子 / 震屏 / 撕裂 / 扫描线关闭
  await js(`localStorage.removeItem('mod-brick-blocks-v1')`);
  await t.setReducedMotion(true);
  await t.goto('game/brick-blocks', 200);
  await waitFor(`Boolean(window.__brickBlocksDebug)`, 8000);
  await sleep(250);
  await js(`window.__brickBlocksDebug.start('overclock')`);
  await waitFor(`window.__brickBlocksDebug.snapshot().phase === 'active'`, 2000, 30);
  await js(`window.__brickBlocksDebug.freeze()`);
  await js(`window.__brickBlocksDebug.simulateClear(4)`);
  await sleep(80);
  const reduced = await js(`(() => {
    const root = document.querySelector('.mod-brick-blocks');
    const s = window.__brickBlocksDebug.snapshot();
    return { matches: matchMedia('(prefers-reduced-motion: reduce)').matches, particles: s.fx.particles, shaking: root.querySelector('.bb-lcd').classList.contains('is-shaking'), scan: getComputedStyle(root.querySelector('.bb-scan')).display, clearFx: s.fx.clear, overlayAnim: getComputedStyle(root.querySelector('.bb-overlay')).animationDuration };
  })()`);
  check('减弱动效降级：异变消行不生成粒子 / 不震屏，扫描线隐藏，过渡动画缩短到 0.001ms',
    reduced.matches === true && reduced.particles === 0 && reduced.shaking === false && reduced.scan === 'none'
      && reduced.clearFx === false && parseFloat(reduced.overlayAnim) <= 0.001,
    JSON.stringify(reduced));
  await t.setReducedMotion(false);

  /* ======================================================================
     三、多视口一屏与无横向溢出
     ====================================================================== */
  const viewports = [
    { name: '390', w: 390, h: 844, mobile: true },
    { name: '375', w: 375, h: 667, mobile: true },
    { name: '360', w: 360, h: 640, mobile: true },
    { name: '320', w: 320, h: 568, mobile: true },
    { name: '844x390', w: 844, h: 390, mobile: true },
    { name: '1280', w: 1280, h: 900, mobile: false }
  ];
  for (const vp of viewports) {
    await t.setViewport(vp.w, vp.h, { mobile: vp.mobile, touch: vp.mobile, dpr: 1 });
    await t.goto('game/brick-blocks', 180);
    await waitFor(`Boolean(window.__brickBlocksDebug)`, 8000);
    await sleep(340);
    const fitIdle = await js(`(() => {
      const root = document.querySelector('.mod-brick-blocks');
      const shell = root.querySelector('.brick-shell');
      const r = root.getBoundingClientRect();
      const s = shell.getBoundingClientRect();
      const keys = [...root.querySelectorAll('.brick-key')].map((el) => {
        const b = el.getBoundingClientRect();
        const label = el.querySelector('.brick-key__label');
        const lr = label && getComputedStyle(label).display !== 'none' ? label.getBoundingClientRect() : null;
        const cr = el.querySelector('.brick-key__cap').getBoundingClientRect();
        return { n: el.dataset.bbBtn, visible: !el.hidden && getComputedStyle(el).display !== 'none', w: b.width, h: b.height, left: b.left, right: b.right, top: b.top, bottom: b.bottom, labelBottom: Math.max(lr ? lr.bottom : 0, cr.bottom), labelTop: lr ? lr.top : 0, capBottom: cr.bottom };
      });
      const ov = root.querySelector('[data-bb-overlay]');
      const board = root.querySelector('.bb-board').getBoundingClientRect();
      return {
        vw: innerWidth, vh: innerHeight, overflowX: document.documentElement.scrollWidth - innerWidth,
        rootTop: r.top, rootBottom: r.bottom, rootLeft: r.left, rootRight: r.right,
        shellLeft: s.left, shellRight: s.right, shellTop: s.top, shellBottom: s.bottom,
        minKeyW: Math.min(...keys.filter((k) => k.visible).map((k) => k.w)), minKeyH: Math.min(...keys.filter((k) => k.visible).map((k) => k.h)),
        keysOutside: keys.filter((k) => k.visible && (k.left < s.left - 1 || k.right > s.right + 1 || k.top < s.top - 1 || k.bottom > s.bottom + 1)).map((k) => k.n),
        labelsOutside: keys.filter((k) => k.visible && k.labelBottom > s.bottom - 3).map((k) => ({ n: k.n, labelBottom: Math.round(k.labelBottom), shellBottom: Math.round(s.bottom) })),
        overlayFit: ov.scrollWidth <= ov.clientWidth + 1 && ov.scrollHeight <= ov.clientHeight + 1,
        boardRatio: board.height > 0 ? board.width / board.height : 0,
        boardVisible: board.width > 40 && board.height > 80,
        lcdMode: root.querySelector('.bb-lcd').dataset.bbMode
      };
    })()`);
    check(`${vp.name} 待机：无横向溢出、外壳与 10 枚按键均在屏内且热区 ≥44、待机弹层不裁切、棋盘比例 1:2`,
      fitIdle.overflowX <= 0 && fitIdle.rootLeft >= -1 && fitIdle.rootRight <= vp.w + 1
        && (!vp.mobile || fitIdle.rootBottom <= vp.h + 1) && fitIdle.shellLeft >= -1 && fitIdle.shellRight <= vp.w + 1
        && fitIdle.minKeyW >= 44 && fitIdle.minKeyH >= 44 && fitIdle.keysOutside.length === 0 && fitIdle.labelsOutside.length === 0
        && fitIdle.overlayFit && Math.abs(fitIdle.boardRatio - 0.5) < 0.03 && fitIdle.boardVisible,
      JSON.stringify(fitIdle));
    await t.shot(`${vp.name}-待机`);

    // 开异变一局，检查对局中与暂停层
    await js(`(() => { const root = document.querySelector('.mod-brick-blocks'); root.querySelector('[data-bb-mode-btn="overclock"]').click(); })()`);
    await sleep(80);
    await js(`document.querySelector('[data-bb-action="start"]').click()`);
    await waitFor(`window.__brickBlocksDebug.snapshot().phase === 'active'`, 2500, 30);
    await sleep(140);
    await js(`window.__brickBlocksDebug.freeze()`);
    const fitActive = await js(`(() => {
      const root = document.querySelector('.mod-brick-blocks');
      const s = root.querySelector('.brick-shell').getBoundingClientRect();
      const board = root.querySelector('.bb-board').getBoundingClientRect();
      const lcd = root.querySelector('.bb-lcd').getBoundingClientRect();
      const r = root.getBoundingClientRect();
      const keys = [...root.querySelectorAll('.brick-key')].map((el) => { const b = el.getBoundingClientRect(); return { w: b.width, h: b.height, right: b.right, bottom: b.bottom }; });
      window.__brickBlocksDebug.pause();
      const ov = root.querySelector('[data-bb-overlay]');
      const ovFit = ov.scrollWidth <= ov.clientWidth + 1 && ov.scrollHeight <= ov.clientHeight + 1;
      return {
        overflowX: document.documentElement.scrollWidth - innerWidth,
        rootBottom: r.bottom, vh: innerHeight,
        boardRatio: board.width / board.height, boardInside: board.left >= lcd.left - 1 && board.right <= lcd.right + 1 && board.top >= lcd.top - 1 && board.bottom <= lcd.bottom + 1,
        minKeyH: Math.min(...keys.map((k) => k.h)), maxKeyRight: Math.max(...keys.map((k) => k.right)),
        shellRight: s.right, shellBottom: s.bottom, ovFit, pauseText: window.__brickBlocksDebug.getOverlayText(), phase: window.__brickBlocksDebug.snapshot().phase
      };
    })()`);
    check(`${vp.name} 异变对局 / 暂停：棋盘在 LCD 内保持 1:2，无横向溢出，一屏内，暂停层不裁切`,
      fitActive.overflowX <= 0 && (!vp.mobile || fitActive.rootBottom <= fitActive.vh + 1) && Math.abs(fitActive.boardRatio - 0.5) < 0.03 && fitActive.boardInside
        && fitActive.minKeyH >= 44 && fitActive.maxKeyRight <= fitActive.shellRight + 1 && fitActive.ovFit && /已暂停/.test(fitActive.pauseText) && fitActive.phase === 'paused',
      JSON.stringify(fitActive));
    await t.shot(`${vp.name}-暂停-异变`);
    await js(`window.__brickBlocksDebug.toIdle()`);
    await sleep(60);
  }

  // 1280 桌面截图：暂停 / 对局均检查完，留一张异变待机与结算视觉参考
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('game/brick-blocks', 180);
  await waitFor(`Boolean(window.__brickBlocksDebug)`, 8000);
  await sleep(200);
  await js(`localStorage.removeItem('mod-brick-blocks-v1')`);
  await t.goto('game/brick-blocks', 180);
  await waitFor(`Boolean(window.__brickBlocksDebug)`, 8000);
  await sleep(200);
  await t.shot('1280-待机-经典');

  /* ======================================================================
     四、离场清理
     ====================================================================== */
  await t.goto('arcade', 180);
  await sleep(160);
  const cleaned = await js(`({ debug: typeof window.__brickBlocksDebug, root: Boolean(document.querySelector('.mod-brick-blocks')) })`);
  check('离场清理：切回街机列表后删除调试钩子与模块 DOM', cleaned.debug === 'undefined' && cleaned.root === false, JSON.stringify(cleaned));

  code = t.finish() ? 1 : 0;
} catch (err) {
  console.error('TEST ERROR', err);
  try { await t.shot('error'); } catch (e) {}
  code = 1;
} finally {
  await t.close();
}
process.exit(code);
