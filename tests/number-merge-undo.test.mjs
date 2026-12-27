/**
 * 2048 单步撤销滑动动画回归：
 * - 撤销后盘面数据立即恢复，但方块从移动后的落点滑回原格，生成块淡出
 * - 120ms 后落位并清理淡出块，撤销按钮保持禁用
 * - 撤销动画期间立刻再滑动：可立即开始新一步，不吞按键
 * - 减弱动效：直接落位，无幽灵块与过渡
 */
import { launchTestSite, sleep } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'number-merge-undo' });
let code = 0;

async function startDeterministicGame() {
  await t.js(`Math.random = () => 0; document.querySelector('#mod-number-merge-new').click(); true`);
  await sleep(260);
}

async function press2048(codeName) {
  await t.js(`document.dispatchEvent(new KeyboardEvent('keydown', {
    code: ${JSON.stringify(codeName)},
    key: ${JSON.stringify(codeName)},
    bubbles: true,
    cancelable: true
  })); true`);
}

async function waitMove(moves, score) {
  return t.waitFor(
    `document.querySelector('#mod-number-merge-moves').textContent === '${moves}'
      && document.querySelector('#mod-number-merge-score').textContent === '${score}'
      && !document.querySelector('#mod-number-merge-undo').disabled`,
    3000,
    30
  );
}

try {
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('game/number-merge', 900);
  await t.waitFor(`document.querySelector('#mod-number-merge-grid')?.offsetWidth > 100 && document.querySelector('#mod-number-merge-new')`, 8000);

  await startDeterministicGame();
  await press2048('ArrowLeft');
  const movedOk = await waitMove('1', '4');
  await sleep(35);

  const sampled = await t.js(`new Promise((resolve) => {
    const layer = document.querySelector('#mod-number-merge-tile-layer');
    const grid = document.querySelector('#mod-number-merge-grid');
    document.querySelector('#mod-number-merge-undo').click();
    const frames = {};
    const snap = (tag) => {
      const g = grid.getBoundingClientRect();
      frames[tag] = {
        moves: document.querySelector('#mod-number-merge-moves').textContent,
        score: document.querySelector('#mod-number-merge-score').textContent,
        undoDisabled: document.querySelector('#mod-number-merge-undo').disabled,
        transitionDuration: getComputedStyle(layer.querySelector('.mod-number-merge-tile:not(.mod-number-merge-tile--leaving)')).transitionDuration,
        tiles: [...layer.querySelectorAll('.mod-number-merge-tile')].map((el) => {
          const r = el.getBoundingClientRect();
          return {
            value: el.dataset.value || 'W',
            row: Number(el.dataset.row),
            col: Number(el.dataset.col),
            leaving: el.classList.contains('mod-number-merge-tile--leaving'),
            left: +(r.left - g.left).toFixed(1),
            top: +(r.top - g.top).toFixed(1),
            opacity: el.classList.contains('mod-number-merge-tile--leaving')
              ? +Number(getComputedStyle(el.firstElementChild).opacity).toFixed(2)
              : null
          };
        })
      };
    };
    snap('sync');
    requestAnimationFrame(() => {
      snap('raf');
      setTimeout(() => snap('mid'), 50);
      setTimeout(() => snap('end'), 190);
      setTimeout(() => { snap('late'); resolve(frames); }, 230);
    });
  })`);
  const { sync, mid, end, late } = sampled;
  const syncRestored = sync.tiles.filter((x) => !x.leaving);
  const syncMover = syncRestored.find((x) => x.row === 0 && x.col === 1);
  const syncAnchor = syncRestored.find((x) => x.row === 0 && x.col === 0);
  const midMover = mid.tiles.filter((x) => !x.leaving).find((x) => x.row === 0 && x.col === 1);
  const endMover = end.tiles.filter((x) => !x.leaving).find((x) => x.row === 0 && x.col === 1);
  const syncGhost = sync.tiles.find((x) => x.leaving);
  const midGhost = mid.tiles.find((x) => x.leaving);
  t.check('2048 撤销：盘面 / 分数 / 步数立即恢复，方块保留 120ms 滑动过渡',
    movedOk && syncRestored.length === 2 && Boolean(syncMover && syncAnchor)
    && syncMover.value === '2' && syncMover.row === 0 && syncMover.col === 1
    && syncAnchor.value === '2' && syncAnchor.row === 0 && syncAnchor.col === 0
    && sync.moves === '0' && sync.score === '0' && sync.undoDisabled
    && Math.abs(syncMover.left - syncAnchor.left) < 1
    && sync.transitionDuration === '0.12s',
    JSON.stringify({ movedOk, sync }));
  t.check('2048 撤销：被合并出的方块从落点滑回原格，同时生成块淡出',
    Boolean(syncGhost && syncGhost.leaving && syncGhost.row === 0 && syncGhost.col === 1)
    && Boolean(midMover && endMover)
    && midMover.left > syncMover.left + 20
    && midMover.left < endMover.left - 3
    && Math.abs(midMover.top - syncMover.top) < 1
    && Boolean(midGhost) && midGhost.opacity < 0.96 && midGhost.opacity > 0,
    JSON.stringify({ syncMover, midMover, endMover, syncGhost, midGhost }));
  t.check('2048 撤销：动画结束后方块落位，幽灵块移除，撤销按钮保持禁用',
    Boolean(endMover) && Math.abs(endMover.left - syncMover.left) > 20
    && late.tiles.every((x) => !x.leaving) && late.tiles.length === 2
    && late.moves === '0' && late.score === '0' && late.undoDisabled,
    JSON.stringify({ end, late }));

  // 撤销动画还没播完就立刻再滑动：不吞按键，旧幽灵立即清理，新一步正常开始
  await startDeterministicGame();
  await press2048('ArrowLeft');
  await waitMove('1', '4');
  await sleep(35);
  const rapid = await t.js(`(() => {
    document.querySelector('#mod-number-merge-undo').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true, cancelable: true }));
    return {
      ghosts: document.querySelectorAll('.mod-number-merge-tile--leaving').length,
      moves: document.querySelector('#mod-number-merge-moves').textContent,
      score: document.querySelector('#mod-number-merge-score').textContent
    };
  })()`);
  const rapidOk = await waitMove('1', '4');
  const rapidAfter = await t.js(`(() => ({
    tiles: [...document.querySelectorAll('.mod-number-merge-tile')].map((el) => ({ value: el.dataset.value, row: el.dataset.row, col: el.dataset.col })),
    ghosts: document.querySelectorAll('.mod-number-merge-tile--leaving').length
  }))()`);
  t.check('2048 撤销：动画途中立刻再滑动可立即开始新一步，并清理旧幽灵块',
    rapid.ghosts === 0 && rapid.moves === '1' && rapid.score === '4'
    && rapidOk && rapidAfter.ghosts === 0
    && rapidAfter.tiles.some((x) => x.value === '4' && x.row === '0' && x.col === '0')
    && rapidAfter.tiles.length === 2,
    JSON.stringify({ rapid, rapidOk, rapidAfter }));

  // 减弱动效：重新进入模块后生效，撤销直接落位，不生成淡出幽灵
  await t.goto('game/snake', 220);
  await t.setReducedMotion(true);
  await t.goto('game/number-merge', 700);
  await t.waitFor(`document.querySelector('#mod-number-merge-grid')?.offsetWidth > 100 && document.querySelector('#mod-number-merge-new')`, 8000);
  await startDeterministicGame();
  await press2048('ArrowLeft');
  await waitMove('1', '4');
  await sleep(35);
  const reduced = await t.js(`(() => {
    const grid = document.querySelector('#mod-number-merge-grid').getBoundingClientRect();
    document.querySelector('#mod-number-merge-undo').click();
    const tiles = [...document.querySelectorAll('.mod-number-merge-tile')];
    const pos = tiles.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        value: el.dataset.value, row: +el.dataset.row, col: +el.dataset.col,
        leaving: el.classList.contains('mod-number-merge-tile--leaving'),
        left: +(r.left - grid.left).toFixed(1),
        transition: getComputedStyle(el).transitionDuration
      };
    });
    return { pos, ghosts: document.querySelectorAll('.mod-number-merge-tile--leaving').length };
  })()`);
  const reducedMover = reduced.pos.find((x) => x.row === 0 && x.col === 1);
  t.check('2048 撤销：减弱动效下直接落位、无过渡动画与幽灵块',
    reduced.pos.length === 2 && reduced.ghosts === 0 && reduced.pos.every((x) => parseFloat(x.transition) <= 0.001)
    && Boolean(reducedMover) && reducedMover.left > 50
    && reduced.pos.every((x) => !x.leaving),
    JSON.stringify(reduced));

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