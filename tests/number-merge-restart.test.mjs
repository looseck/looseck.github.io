/**
 * 2048「新游戏」防误触确认 + 贪吃蛇模式条上移回归：
 * - 待机 / 进行中 0 步点新游戏直接开新局，不弹确认
 * - 进行中且已有步数点新游戏弹出确认框，取消 / 遮罩 / 弹窗打开时方向键不改动棋盘与分数
 * - 确认后清空得分步数开新局，最高分保留
 * - 结算浮层按钮（win-new / retry）不弹确认
 * - 贪吃蛇机柜：HUD 下方紧接模式条，再下面是棋盘
 */
import { launchTestSite, sleep } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'number-merge-restart' });
let code = 0;

async function press2048(codeName) {
  await t.js(`document.dispatchEvent(new KeyboardEvent('keydown', {
    code: ${JSON.stringify(codeName)},
    key: ${JSON.stringify(codeName)},
    bubbles: true,
    cancelable: true
  })); true`);
}

async function snapshot() {
  return t.js(`(() => ({
    dialogOpen: document.querySelector('#mod-number-merge-restart-dialog').open,
    state: document.querySelector('.mod-number-merge-root').dataset.state,
    moves: document.querySelector('#mod-number-merge-moves').textContent,
    score: document.querySelector('#mod-number-merge-score').textContent,
    best: document.querySelector('#mod-number-merge-best').textContent,
    tiles: document.querySelectorAll('.mod-number-merge-tile').length
  }))()`);
}

try {
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('game/number-merge', 900);
  await t.waitFor(`document.querySelector('#mod-number-merge-grid')?.offsetWidth > 100 && document.querySelector('#mod-number-merge-new')`, 8000);

  // 待机直接开新局
  await t.js(`Math.random = () => 0; document.querySelector('#mod-number-merge-new').click(); true`);
  await sleep(260);
  const idleStart = await snapshot();
  t.check('待机点新游戏直接开始，不弹确认',
    !idleStart.dialogOpen && idleStart.state === 'active' && idleStart.moves === '0' && idleStart.tiles === 2,
    JSON.stringify(idleStart));

  // 进行中 0 步直接开新局
  await t.js(`document.querySelector('#mod-number-merge-new').click(); true`);
  await sleep(160);
  const zeroMoves = await snapshot();
  t.check('进行中 0 步点新游戏直接重开，不弹确认',
    !zeroMoves.dialogOpen && zeroMoves.state === 'active' && zeroMoves.moves === '0' && zeroMoves.tiles === 2,
    JSON.stringify(zeroMoves));

  // 走一步后点新游戏 → 弹确认
  await press2048('ArrowLeft');
  await t.waitFor(`document.querySelector('#mod-number-merge-moves').textContent === '1'`, 3000, 30);
  await sleep(220);
  const before = await snapshot();
  await t.js(`document.querySelector('#mod-number-merge-new').click(); true`);
  await sleep(120);
  const dialogCopy = await t.js(`(() => {
    const d = document.querySelector('#mod-number-merge-restart-dialog');
    return {
      open: d.open,
      kicker: d.querySelector('.mod-number-merge-dialog-kicker').textContent.trim(),
      title: d.querySelector('#mod-number-merge-restart-dialog-title').textContent.trim(),
      copy: d.querySelector('#mod-number-merge-restart-dialog-copy').textContent.trim(),
      cancel: document.querySelector('#mod-number-merge-restart-cancel').textContent.trim(),
      confirm: document.querySelector('#mod-number-merge-restart-confirm').textContent.trim()
    };
  })()`);
  t.check('进行中已有步数点新游戏弹出确认框（文案与按钮齐全）',
    dialogCopy.open && dialogCopy.kicker === 'RESTART // CONFIRM' && dialogCopy.title === '开始新游戏？'
      && dialogCopy.copy === '当前得分和步数会被清空，最高分不受影响。'
      && dialogCopy.cancel === '继续本局' && dialogCopy.confirm === '开始新游戏',
    JSON.stringify(dialogCopy));

  // 弹窗打开时方向键无效
  await press2048('ArrowLeft');
  await sleep(160);
  const duringDialog = await snapshot();
  t.check('确认框打开时方向键不会改动棋盘',
    duringDialog.moves === before.moves && duringDialog.score === before.score && duringDialog.tiles === before.tiles,
    JSON.stringify({ before, duringDialog }));

  // 取消：状态原封不动
  await t.js(`document.querySelector('#mod-number-merge-restart-cancel').click(); true`);
  await sleep(160);
  const cancelled = await snapshot();
  t.check('点继续本局关闭确认框，棋盘 / 分数 / 步数 / 最高分不变',
    !cancelled.dialogOpen && cancelled.state === 'active'
      && cancelled.moves === before.moves && cancelled.score === before.score
      && cancelled.best === before.best && cancelled.tiles === before.tiles,
    JSON.stringify({ before, cancelled }));

  // 遮罩点击关闭
  await t.js(`document.querySelector('#mod-number-merge-new').click(); true`);
  await sleep(120);
  await t.js(`(() => { const d = document.querySelector('#mod-number-merge-restart-dialog'); d.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; })()`);
  await sleep(140);
  const backdrop = await snapshot();
  t.check('点遮罩关闭确认框且不改动对局',
    !backdrop.dialogOpen && backdrop.moves === before.moves && backdrop.score === before.score,
    JSON.stringify(backdrop));

  // 确认：清空并开新局，最高分保留
  await t.js(`document.querySelector('#mod-number-merge-new').click(); true`);
  await sleep(120);
  await t.js(`document.querySelector('#mod-number-merge-restart-confirm').click(); true`);
  await sleep(300);
  const confirmed = await snapshot();
  t.check('点开始新游戏后清空得分步数重开，最高分保留',
    !confirmed.dialogOpen && confirmed.state === 'active'
      && confirmed.moves === '0' && confirmed.score === '0'
      && confirmed.best === before.best && confirmed.tiles === 2,
    JSON.stringify({ before, confirmed }));

  // 结算浮层按钮直达不弹确认
  await press2048('ArrowLeft');
  await t.waitFor(`document.querySelector('#mod-number-merge-moves').textContent === '1'`, 3000, 30);
  await sleep(220);
  await t.js(`document.querySelector('#mod-number-merge-win-new').click(); true`);
  await sleep(260);
  const winNew = await snapshot();
  await t.check('结算浮层「新游戏」按钮不弹确认直接开新局',
    !winNew.dialogOpen && winNew.state === 'active' && winNew.moves === '0' && winNew.score === '0' && winNew.tiles === 2,
    JSON.stringify(winNew));
  await t.js(`document.querySelector('#mod-number-merge-retry').click(); true`);
  await sleep(200);
  const retry = await snapshot();
  t.check('结算浮层「再来一局」按钮不弹确认直接开新局',
    !retry.dialogOpen && retry.state === 'active' && retry.moves === '0' && retry.tiles === 2,
    JSON.stringify(retry));

  // 贪吃蛇：砖块外壳下，经典 / 异变切换收进 LCD 待机弹层，HUD → 棋盘 → 按键自上而下
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('game/snake', 900);
  await t.waitFor(`Boolean(document.querySelector('.mod-snake-root .ms-rules'))`, 8000);
  await t.sleep(220);
  const snakeIdle = await t.js(`(() => {
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), width: Math.round(b.width), height: Math.round(b.height) }; };
    const overlay = document.querySelector('#mod-snake-overlay');
    return {
      legacyBar: Boolean(document.querySelector('.mod-snake-modebar, .mod-snake-board, .mod-snake-panel--controls')),
      overlayInLcd: Boolean(overlay?.closest('.ms-lcd')),
      modesInOverlay: overlay ? overlay.querySelectorAll('.mod-snake-mode-button').length : 0,
      modeButtons: [...document.querySelectorAll('.mod-snake-mode-button')].map((el) => { const b = el.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), pressed: el.getAttribute('aria-pressed') }; }),
      hud: r('.ms-hud'), stage: r('.ms-stage'), deck: r('.brick-shell__deck'), lcd: r('.ms-lcd')
    };
  })()`);
  await t.js(`document.querySelector('#mod-snake-start').click(); true`);
  await t.sleep(220);
  const snakePlay = await t.js(`(() => {
    const wrap = document.querySelector('#mod-snake-canvas-wrap').getBoundingClientRect();
    return { state: document.querySelector('.mod-snake-root').dataset.state, view: document.querySelector('#mod-snake-overlay').dataset.msView, canvas: { w: wrap.width, h: wrap.height } };
  })()`);
  t.check('贪吃蛇模式切换收进 LCD 待机弹层，HUD / 棋盘 / 实体按键自上而下且开局后棋盘可见',
    !snakeIdle.legacyBar
      && snakeIdle.overlayInLcd
      && snakeIdle.modesInOverlay === 2
      && snakeIdle.modeButtons.length === 2
      && snakeIdle.modeButtons.every((b) => b.w >= 44 && b.h >= 44 && b.pressed !== null)
      && snakeIdle.hud.bottom <= snakeIdle.stage.top + 1
      && snakeIdle.stage.bottom <= snakeIdle.deck.top + 1
      && snakeIdle.stage.left >= snakeIdle.lcd.left && snakeIdle.stage.right <= snakeIdle.lcd.right
      && snakePlay.state === 'running' && snakePlay.view === 'none'
      && snakePlay.canvas.w >= 168 && Math.abs(snakePlay.canvas.w - snakePlay.canvas.h) <= 1,
    JSON.stringify({ snakeIdle, snakePlay }));
} catch (error) {
  console.error(error);
  code = 1;
} finally {
  code = (await t.finish(code)) ?? code;
}
process.exit(code || 0);
