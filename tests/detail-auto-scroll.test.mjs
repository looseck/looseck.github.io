/**
 * 手机端详情页自动定位回归：
 * 1. 390×844 从游戏大厅 / 工具箱卡片进入全部 10 个工具与游戏时，交互区自动落到吸顶导航下方；
 * 2. 游戏详情下拉切换（含对局中确认后切换）同样重新定位；
 * 3. 乱数游艺厅机台深链定位到舞台而不是模块壳顶部；
 * 4. 320×568 与 844×390 紧凑视口同样生效，桌面 1280×900 保持从顶部展示不横跳；
 * 5. 无横向溢出与控制台异常。
 * 运行：node tests/detail-auto-scroll.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';
import { WEATHER_STUB } from './helpers/weather-stub.mjs';

const t = await launchTestSite({ name: 'detail-auto-scroll' });
let code = 1;

try {
  const { sleep, js, waitFor, check } = t;
  await t.send('Page.addScriptToEvaluateOnNewDocument', { source: WEATHER_STUB });

  const GAME_TARGETS = [
    ['snake', '.mod-snake-root'],
    ['number-merge', '.mod-number-merge-root'],
    ['freecell', '.mod-freecell-root'],
    ['sudoku', '.mod-sudoku-root'],
    ['reflex-lab', '.mod-reflex-shell'],
    ['wuyiba', '.mod-wuyiba-mount'],
    ['cat-command', '.mod-catcmd-root'],
    ['toybox-blaster', '.mod-toybox-root']
  ];
  const TOOL_TARGETS = [
    ['electricity', '.mod-electricity-root'],
    ['cooling', '.mod-cooling-root'],
    ['mini-bay', '.mod-mini-bay-root'],
    ['rng-arcade', '.mod-rng-root'],
    ['garden', '.mod-garden-shell'],
    ['cyber-muyu', '.mod-cm-root'],
    ['rain-window', '.mod-rw-root']
  ];

  async function measure(selector) {
    return js(`(() => {
      const header = document.querySelector('.site-header');
      const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
      const target = document.querySelector(${JSON.stringify(selector)});
      const rect = target ? target.getBoundingClientRect() : null;
      return {
        hash: location.hash,
        scrollY: Math.round(window.scrollY),
        headerBottom: Math.round(headerBottom),
        targetTop: rect ? Math.round(rect.top) : null,
        maxScroll: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth
      };
    })()`);
  }

  function aligned(m) {
    if (!m || m.targetTop == null) return false;
    const delta = m.targetTop - m.headerBottom;
    const atMax = m.scrollY >= m.maxScroll - 2;
    return m.scrollY > 0 && delta >= -1 && delta <= 16 && (atMax || m.scrollY > 20);
  }

  async function openFromLobby(view, kind, id, selector) {
    await js(`if (location.hash !== '#${view}') location.hash = '#${view}'; true`);
    await sleep(480);
    const href = `#${kind}/${id}`;
    await waitFor(`Boolean(document.querySelector('a[href="${href}"]'))`, 5000);
    await js(`document.querySelector('a[href="${href}"]').click(); true`);
    await waitFor(`location.hash === '${href}' && Boolean(document.querySelector(${JSON.stringify(selector)}))`, 8000);
    await sleep(560);
    return measure(selector);
  }

  async function openFromDropdown(gameId, selector, optionIndex, confirm = false) {
    await js(`document.querySelector('#detail-game-switch-select-trigger').click(); true`);
    await sleep(280);
    await js(`document.querySelectorAll('#detail-game-switch-select-panel .ui-select__option')[${optionIndex}].click(); true`);
    if (confirm) {
      await waitFor(`document.querySelector('#game-switch-confirm')?.open === true`, 3000);
      await js(`document.querySelector('[data-game-confirm-accept]').click(); true`);
    }
    await waitFor(`location.hash === '#game/${gameId}' && Boolean(document.querySelector(${JSON.stringify(selector)}))`, 8000);
    await sleep(560);
    return measure(selector);
  }

  /* ---------- 1. 390×844 大厅卡片进入全部游戏 / 工具 ---------- */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('arcade', 500);
  for (const [id, selector] of GAME_TARGETS) {
    const m = await openFromLobby('arcade', 'game', id, selector);
    check(`390 大厅卡片打开游戏 ${id}：自动定位到吸顶导航下方`, aligned(m) && m.scrollW <= m.innerW + 1, JSON.stringify(m));
  }
  await t.goto('tools', 500);
  for (const [id, selector] of TOOL_TARGETS) {
    const m = await openFromLobby('tools', 'tool', id, selector);
    check(`390 大厅卡片打开工具 ${id}：自动定位到吸顶导航下方`, aligned(m) && m.scrollW <= m.innerW + 1, JSON.stringify(m));
  }

  /* ---------- 2. 390 游戏详情下拉切换全部游戏 ---------- */
  await t.goto('game/snake', 650);
  await waitFor(`(() => {
    const r = document.querySelector('.mod-snake-root');
    if (!r) return false;
    const top = r.getBoundingClientRect().top;
    const header = document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0;
    return top >= header - 1 && top <= header + 16;
  })()`, 2500, 80);
  const initialSnake = await measure('.mod-snake-root');
  check('390 直达 snake：自动定位到棋盘区', aligned(initialSnake), JSON.stringify(initialSnake));
  for (let index = 1; index < GAME_TARGETS.length; index += 1) {
    const [id, selector] = GAME_TARGETS[index];
    const m = await openFromDropdown(id, selector, index);
    check(`390 游戏下拉切到 ${id}：自动定位到交互区`, m.hash === `#game/${id}` && aligned(m), JSON.stringify(m));
  }

  /* ---------- 3. 对局中下拉切换（确认放弃后）也自动定位 ---------- */
  await t.goto('game/snake', 650);
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await waitFor(`document.querySelector('.mod-snake-root')?.dataset.state === 'running'`, 4000);
  await sleep(160);
  const playing = await openFromDropdown('number-merge', '.mod-number-merge-root', 1, true);
  check('390 对局中下拉切换并确认：新游戏自动定位到棋盘区', playing.hash === '#game/number-merge' && aligned(playing), JSON.stringify(playing));

  /* ---------- 4. 乱数游艺厅机台深链定位到舞台 ---------- */
  await t.goto('tool/rng-arcade/fate-wheel', 700);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-fw'))`, 8000);
  await sleep(400);
  const rngStage = await measure('.mod-rng-stage');
  check('390 乱数游艺厅机台直达：定位到机台舞台而非模块顶部', aligned(rngStage) && rngStage.scrollW <= rngStage.innerW + 1, JSON.stringify(rngStage));

  /* ---------- 5. 320×568 与 844×390 紧凑视口 ---------- */
  await t.setViewport(320, 568, { mobile: true, touch: true, dpr: 2 });
  await t.goto('arcade', 500);
  const smallGame = await openFromLobby('arcade', 'game', 'wuyiba', '.mod-wuyiba-mount');
  check('320×568 大厅打开吴一把：自动定位到交互区且无横向溢出', aligned(smallGame) && smallGame.scrollW <= smallGame.innerW + 1, JSON.stringify(smallGame));
  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await t.goto('tools', 500);
  const landTool = await openFromLobby('tools', 'tool', 'cooling', '.mod-cooling-root');
  check('844×390 横屏打开基地冷却核心：自动定位到交互区且无横向溢出', aligned(landTool) && landTool.scrollW <= landTool.innerW + 1, JSON.stringify(landTool));

  /* ---------- 6. 减弱动效下同样定位 ---------- */
  await t.setReducedMotion(true);
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('game/number-merge', 650);
  const reduced = await measure('.mod-number-merge-root');
  check('减弱动效下直达 2048：仍自动定位到棋盘区', aligned(reduced), JSON.stringify(reduced));
  await t.setReducedMotion(false);

  /* ---------- 7. 桌面基线不受影响 ---------- */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('game/snake', 750);
  const desktopGame = await measure('.mod-snake-root');
  check('1280 桌面打开游戏：保持从详情头部展示，不自动下拉',
    desktopGame.scrollY === 0 && desktopGame.targetTop >= desktopGame.headerBottom + 60,
    JSON.stringify(desktopGame));
  await t.goto('tool/cooling', 750);
  const desktopTool = await measure('.mod-cooling-root');
  check('1280 桌面打开工具：保持从详情头部展示，不自动下拉',
    desktopTool.scrollY === 0 && desktopTool.targetTop >= desktopTool.headerBottom + 60,
    JSON.stringify(desktopTool));

  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error('TEST ERROR', error);
  code = 1;
} finally {
  await t.close();
}
process.exit(code);
