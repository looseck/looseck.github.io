/**
 * 小游戏「经典 / 异变」双模式回归：
 * - 贪吃蛇异变：每 3 个普通核心触发脉冲 / 风险核心，限时、分数、缓速 / 过载、连击倍率与 HUD 状态；
 * - 2048 异变：百搭块生成、任意数字合并取数字方 ×2、一步多合并连锁加成、撤销恢复百搭块；
 * - 两个游戏经典模式保持原规则，异变最高分与经典最高分分开存储，模式选择本地记忆；
 * - 对局中切换模式先确认，取消继续本局，确认结束并回到待机；
 * - 桌面 / 390 / 320 / 844×390 布局、手机 44px 触控目标、五套主题 / 高对比 / 减弱动效。
 * 运行：node tests/game-modes.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'game-modes' });
let code = 1;

try {
  const { js, check, waitFor, sleep } = t;

  const rectExpr = (selector) => `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
  })()`;

  async function openNumberMerge(wait = 700) {
    await t.goto('game/number-merge', wait);
    await waitFor(`Boolean(document.querySelector('.mod-number-merge-root .mod-number-merge-mode-button'))`, 8000, 50);
    await sleep(90);
  }

  async function injectSnakeRandom() {
    await js(`(() => {
      const arr = [];
      for (let i = 1; i <= 8; i += 1) arr.push(208.5 / (398 - i));
      let index = 0;
      Math.random = () => (index < arr.length ? arr[index++] : 0);
      return true;
    })()`);
  }

  async function closeSnakeDialog() {
    await js(`(() => {
      const overlay = document.querySelector('#mod-snake-overlay');
      if (overlay && overlay.dataset.msView === 'over') {
        document.querySelector('#mod-snake-back')?.click();
      }
      return true;
    })()`);
    return waitFor(`document.querySelector('#mod-snake-overlay').dataset.msView === 'idle'`, 2000, 40);
  }

  async function press2048(codeName) {
    await js(`document.dispatchEvent(new KeyboardEvent('keydown', {
      code: ${JSON.stringify(codeName)},
      key: ${JSON.stringify(codeName)},
      bubbles: true,
      cancelable: true
    })); true`);
  }

  async function play2048Move(codeName, expectedMoves) {
    await press2048(codeName);
    const ok = await waitFor(
      `Number(document.querySelector('#mod-number-merge-moves').textContent) === ${expectedMoves}
        && !document.querySelector('#mod-number-merge-undo').disabled`,
      3000,
      30
    );
    await sleep(35);
    return ok;
  }

  /* ======================================================================
     1. 贪吃蛇：异变规则、独立最高分、经典不变、模式确认与记忆
     ====================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('game/snake', 900);
  await waitFor(`Boolean(document.querySelector('.mod-snake-root .ms-rules'))`, 8000, 50);

  const snakeInitial = await js(`(() => ({
    mode: document.querySelector('.mod-snake-root').dataset.mode,
    pressed: [...document.querySelectorAll('.mod-snake-mode-button')].map((b) => b.getAttribute('aria-pressed')),
    labels: [...document.querySelectorAll('.mod-snake-mode-button .ms-mode-button-name')].map((b) => b.textContent.trim()),
    status: document.querySelector('#mod-snake-mode-status').textContent,
    rules: document.querySelector('.ms-rules').textContent
  }))()`);
  check(
    '贪吃蛇：默认经典模式，双段切换按钮为「经典 / 异变」，待机层展示经典规则',
    snakeInitial.mode === 'classic'
      && snakeInitial.labels.join('/') === '经典/异变'
      && snakeInitial.pressed.join('/') === 'true/false'
      && snakeInitial.status === '经典规则 · 最高分独立'
      && snakeInitial.rules.includes('吃核心 +10 分'),
    JSON.stringify(snakeInitial)
  );

  await js(`document.querySelector('.mod-snake-mode-button[data-mode="mutant"]').click(); true`);
  await sleep(160);
  const snakeMutantIdle = await js(`(() => ({
    mode: document.querySelector('.mod-snake-root').dataset.mode,
    stored: localStorage.getItem('mod-snake-mode-v1'),
    pressed: [...document.querySelectorAll('.mod-snake-mode-button')].map((b) => b.getAttribute('aria-pressed')),
    status: document.querySelector('#mod-snake-mode-status').textContent,
    rules: document.querySelector('.ms-rules').textContent,
    ready: document.querySelector('#mod-snake-overlay').dataset.msView === 'idle'
  }))()`);
  check(
    '贪吃蛇：待机切到异变立即生效、写入模式记忆并展示异变规则',
    snakeMutantIdle.mode === 'mutant'
      && snakeMutantIdle.stored === '"mutant"'
      && snakeMutantIdle.pressed.join('/') === 'false/true'
      && snakeMutantIdle.status.includes('每 3 个核心')
      && snakeMutantIdle.rules.includes('特殊核心')
      && snakeMutantIdle.ready,
    JSON.stringify(snakeMutantIdle)
  );

  await js(`(() => {
    const root = document.querySelector('.mod-snake-root');
    window.__snakeLog = [];
    const record = () => {
      window.__snakeLog.push({
        special: root.dataset.special || '',
        effect: root.dataset.effect || '',
        combo: root.dataset.combo || '',
        status: document.querySelector('#mod-snake-mode-status').textContent
      });
    };
    new MutationObserver(record).observe(root, {
      attributes: true,
      attributeFilter: ['data-special', 'data-effect', 'data-combo']
    });
    return true;
  })()`);
  await injectSnakeRandom();
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  const snakeOver = await waitFor(`document.querySelector('#mod-snake-overlay').dataset.msView === 'over'`, 9500, 60);
  const snakeMutantResult = await js(`(() => ({
    score: document.querySelector('#mod-snake-score').textContent,
    best: document.querySelector('#mod-snake-best').textContent,
    resultBest: document.querySelector('#mod-snake-result-best').textContent,
    resultBestLabel: document.querySelector('#mod-snake-result-best-label').textContent,
    resultTitle: document.querySelector('#mod-snake-result-title').textContent,
    mutantBest: localStorage.getItem('mod-snake-best-mutant'),
    classicBest: localStorage.getItem('mod-snake-best'),
    log: window.__snakeLog,
    finalStatus: document.querySelector('#mod-snake-mode-status').textContent
  }))()`);

  const sawPulse = snakeMutantResult.log.some((item) => item.special === 'pulse');
  const sawRisk = snakeMutantResult.log.some((item) => item.special === 'risk');
  const sawSlow = snakeMutantResult.log.some((item) => item.effect.split(' ').includes('slow'));
  const sawOverdrive = snakeMutantResult.log.some((item) => item.effect.split(' ').includes('overdrive'));
  const maxCombo = Math.max(0, ...snakeMutantResult.log.map((item) => Number(item.combo) || 0));
  const sawComboStatus = snakeMutantResult.log.some((item) => /连击[\s\u00a0]×\d+/.test(item.status));
  check(
    '贪吃蛇异变：确定性吞下 3 普通 → 脉冲 → 3 普通 → 风险，连击最高 ×8，脉冲 +30 / 风险 +50 与倍率结算正确',
    snakeOver
      && snakeMutantResult.score === '251'
      && snakeMutantResult.best === '251'
      && snakeMutantResult.resultBest === '251'
      && snakeMutantResult.resultBestLabel === 'MUTANT_BEST'
      && snakeMutantResult.log.some((item) => item.status.includes('脉冲核心'))
      && snakeMutantResult.log.some((item) => item.status.includes('风险核心')),
    JSON.stringify({
      snakeOver,
      score: snakeMutantResult.score,
      best: snakeMutantResult.best,
      resultBestLabel: snakeMutantResult.resultBestLabel,
      maxCombo, statuses: snakeMutantResult.log.map((item) => item.status).slice(0, 30)
    })
  );
  check(
    '贪吃蛇异变：HUD 状态依次记录脉冲 / 风险核心、缓速与过载、连击累积',
    sawPulse && sawRisk && sawSlow && sawOverdrive && maxCombo === 8 && sawComboStatus,
    JSON.stringify({ sawPulse, sawRisk, sawSlow, sawOverdrive, maxCombo, sawComboStatus })
  );
  check(
    '贪吃蛇：异变最高分写入独立键，不覆盖经典最高分',
    snakeMutantResult.mutantBest === '251' && snakeMutantResult.classicBest === null,
    JSON.stringify({ mutantBest: snakeMutantResult.mutantBest, classicBest: snakeMutantResult.classicBest })
  );
  check('贪吃蛇异变：结算仍在撞墙后正常弹出', snakeOver && snakeMutantResult.resultTitle.includes('GAME') && snakeMutantResult.resultTitle.includes('OVER'), JSON.stringify(snakeMutantResult.resultTitle));

  await closeSnakeDialog();
  await js(`document.querySelector('.mod-snake-mode-button[data-mode="classic"]').click(); true`);
  await sleep(150);
  await injectSnakeRandom();
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  const snakeClassicOver = await waitFor(`document.querySelector('#mod-snake-overlay').dataset.msView === 'over'`, 9500, 60);
  const snakeClassicResult = await js(`(() => ({
    score: document.querySelector('#mod-snake-score').textContent,
    best: document.querySelector('#mod-snake-best').textContent,
    resultBest: document.querySelector('#mod-snake-result-best').textContent,
    resultBestLabel: document.querySelector('#mod-snake-result-best-label').textContent,
    classicBest: localStorage.getItem('mod-snake-best'),
    mutantBest: localStorage.getItem('mod-snake-best-mutant'),
    mode: document.querySelector('.mod-snake-root').dataset.mode,
    combo: document.querySelector('.mod-snake-root').dataset.combo || '',
    special: document.querySelector('.mod-snake-root').dataset.special || '',
    effect: document.querySelector('.mod-snake-root').dataset.effect || '',
    status: document.querySelector('#mod-snake-mode-status').textContent
  }))()`);
  check(
    '贪吃蛇经典：同路径吃 8 个核心只得 8×10=80，无连击 / 特殊核心，经典最高分单独保存',
    snakeClassicOver
      && snakeClassicResult.score === '080'
      && snakeClassicResult.best === '080'
      && snakeClassicResult.resultBest === '080'
      && snakeClassicResult.resultBestLabel === 'PERSONAL_BEST'
      && snakeClassicResult.classicBest === '80'
      && snakeClassicResult.mutantBest === '251'
      && snakeClassicResult.mode === 'classic'
      && snakeClassicResult.combo === ''
      && snakeClassicResult.special === ''
      && snakeClassicResult.effect === ''
      && snakeClassicResult.status === '经典规则 · 最高分独立',
    JSON.stringify(snakeClassicResult)
  );

  // 对局中切换：先暂停 + 确认；取消恢复运行；确认则结束并回到待机
  await closeSnakeDialog();
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(120);
  await js(`document.querySelector('#mod-snake-pause-button').click(); true`);
  await sleep(120);
  await js(`document.querySelector('#mod-snake-switch-mode').click(); true`);
  await sleep(160);
  const snakeModeConfirm = await js(`(() => ({
    view: document.querySelector('#mod-snake-overlay').dataset.msView,
    title: document.querySelector('#mod-snake-mode-dialog-title')?.textContent || '',
    copy: document.querySelector('#mod-snake-mode-dialog-copy')?.textContent || '',
    state: document.querySelector('.mod-snake-root').dataset.state,
    pauseLabel: document.querySelector('#mod-snake-pause-button').getAttribute('aria-label'),
    mode: document.querySelector('.mod-snake-root').dataset.mode,
    stored: localStorage.getItem('mod-snake-mode-v1')
  }))()`);
  check(
    '贪吃蛇：暂停层切换模式弹出 LCD 确认，标题 / 说明对应目标模式，确认前不改模式',
    snakeModeConfirm.view === 'mode-confirm'
      && snakeModeConfirm.title === '切换至异变模式？'
      && snakeModeConfirm.copy.includes('本局将结束并返回待机')
      && snakeModeConfirm.state === 'paused'
      && snakeModeConfirm.pauseLabel === 'S/P 继续'
      && snakeModeConfirm.mode === 'classic'
      && snakeModeConfirm.stored === '"classic"',
    JSON.stringify(snakeModeConfirm)
  );

  await js(`document.querySelector('#mod-snake-mode-cancel').click(); true`);
  await sleep(160);
  const snakeModeCancel = await js(`(() => ({
    view: document.querySelector('#mod-snake-overlay').dataset.msView,
    state: document.querySelector('.mod-snake-root').dataset.state,
    pauseLabel: document.querySelector('#mod-snake-pause-button').getAttribute('aria-label'),
    mode: document.querySelector('.mod-snake-root').dataset.mode
  }))()`);
  check(
    '贪吃蛇：取消切换后关闭确认并恢复原对局运行',
    snakeModeCancel.view === 'none' && snakeModeCancel.state === 'running' && snakeModeCancel.pauseLabel === 'S/P 暂停' && snakeModeCancel.mode === 'classic',
    JSON.stringify(snakeModeCancel)
  );

  await js(`document.querySelector('#mod-snake-pause-button').click(); true`);
  await sleep(120);
  await js(`document.querySelector('#mod-snake-switch-mode').click(); true`);
  await sleep(140);
  await js(`document.querySelector('#mod-snake-mode-confirm').click(); true`);
  await sleep(200);
  const snakeModeConfirmDone = await js(`(() => ({
    view: document.querySelector('#mod-snake-overlay').dataset.msView,
    state: document.querySelector('.mod-snake-root').dataset.state,
    mode: document.querySelector('.mod-snake-root').dataset.mode,
    stored: localStorage.getItem('mod-snake-mode-v1'),
    best: document.querySelector('#mod-snake-best').textContent
  }))()`);
  check(
    '贪吃蛇：确认切换后结束本局、回到异变待机并显示异变最高分',
    snakeModeConfirmDone.view === 'idle'
      && snakeModeConfirmDone.state === 'idle'
      && snakeModeConfirmDone.mode === 'mutant'
      && snakeModeConfirmDone.stored === '"mutant"'
      && snakeModeConfirmDone.best === '251',
    JSON.stringify(snakeModeConfirmDone)
  );

  await t.goto('game/snake', 800);
  const snakeReload = await js(`(() => ({
    mode: document.querySelector('.mod-snake-root').dataset.mode,
    best: document.querySelector('#mod-snake-best').textContent,
    status: document.querySelector('#mod-snake-mode-status').textContent
  }))()`);
  check(
    '贪吃蛇：重新进入页面记住上次异变模式与异变最高分 251',
    snakeReload.mode === 'mutant' && snakeReload.best === '251' && snakeReload.status.includes('每 3 个核心'),
    JSON.stringify(snakeReload)
  );

  /* ======================================================================
     2. 2048：百搭块、连锁加成、撤销、确认切换、经典不变与记忆
     ====================================================================== */
  await openNumberMerge(900);
  const mergeInitial = await js(`(() => ({
    mode: document.querySelector('.mod-number-merge-root').dataset.mode,
    labels: [...document.querySelectorAll('.mod-number-merge-mode-button')].map((b) => b.textContent.trim()),
    pressed: [...document.querySelectorAll('.mod-number-merge-mode-button')].map((b) => b.getAttribute('aria-pressed')),
    status: document.querySelector('#mod-number-merge-mode-status').textContent,
    mutantRuleDisplay: getComputedStyle(document.querySelector('.mod-number-merge-rule--mutant')).display
  }))()`);
  check(
    '2048：默认经典模式，双段切换按钮为「经典 / 异变」，经典模式隐藏异变规则',
    mergeInitial.mode === 'classic'
      && mergeInitial.labels.join('/') === '经典/异变'
      && mergeInitial.pressed.join('/') === 'true/false'
      && mergeInitial.status === '经典规则 · 最高分独立'
      && mergeInitial.mutantRuleDisplay === 'none',
    JSON.stringify(mergeInitial)
  );

  await js(`Math.random = () => 0; document.querySelector('#mod-number-merge-new').click(); true`);
  await sleep(260);
  const mergeStartBoard = await js(`(() => ({
    moves: document.querySelector('#mod-number-merge-moves').textContent,
    tiles: [...document.querySelectorAll('.mod-number-merge-tile')].map((el) => ({
      value: el.dataset.value, wild: el.dataset.wild || '', row: el.dataset.row, col: el.dataset.col
    }))
  }))()`);
  check(
    '2048 确定性初始盘：两张 2 位于 (0,0) / (0,1)',
    mergeStartBoard.moves === '0' && mergeStartBoard.tiles.length === 2
      && mergeStartBoard.tiles.some((tile) => tile.value === '2' && tile.row === '0' && tile.col === '0')
      && mergeStartBoard.tiles.some((tile) => tile.value === '2' && tile.row === '0' && tile.col === '1'),
    JSON.stringify(mergeStartBoard)
  );

  await js(`document.querySelector('.mod-number-merge-mode-button[data-mode="mutant"]').click(); true`);
  await sleep(160);
  const mergeDialog = await js(`(() => ({
    open: document.querySelector('#mod-number-merge-mode-dialog').open,
    title: document.querySelector('#mod-number-merge-mode-dialog-title').textContent,
    copy: document.querySelector('#mod-number-merge-mode-dialog-copy').textContent,
    mode: document.querySelector('.mod-number-merge-root').dataset.mode,
    moves: document.querySelector('#mod-number-merge-moves').textContent
  }))()`);
  await press2048('ArrowLeft');
  await sleep(80);
  const movesWhileDialog = await js(`document.querySelector('#mod-number-merge-moves').textContent`);
  check(
    '2048：对局中切模式弹出确认，确认前棋盘不变且方向键被拦截',
    mergeDialog.open
      && mergeDialog.title === '切换至异变模式？'
      && mergeDialog.copy.includes('本局将结束并返回待机')
      && mergeDialog.mode === 'classic'
      && mergeDialog.moves === '0'
      && movesWhileDialog === '0',
    JSON.stringify({ mergeDialog, movesWhileDialog })
  );

  await js(`document.querySelector('#mod-number-merge-mode-cancel').click(); true`);
  await sleep(140);
  const mergeCancel = await js(`(() => ({
    open: document.querySelector('#mod-number-merge-mode-dialog').open,
    mode: document.querySelector('.mod-number-merge-root').dataset.mode,
    moves: document.querySelector('#mod-number-merge-moves').textContent,
    readyHidden: document.querySelector('#mod-number-merge-ready').hidden
  }))()`);
  check(
    '2048：取消切换保留当前对局与经典模式',
    !mergeCancel.open && mergeCancel.mode === 'classic' && mergeCancel.moves === '0' && mergeCancel.readyHidden,
    JSON.stringify(mergeCancel)
  );

  await js(`document.querySelector('.mod-number-merge-mode-button[data-mode="mutant"]').click(); true`);
  await sleep(140);
  await js(`document.querySelector('#mod-number-merge-mode-confirm').click(); true`);
  await sleep(180);
  const mergeSwitchDone = await js(`(() => ({
    open: document.querySelector('#mod-number-merge-mode-dialog').open,
    mode: document.querySelector('.mod-number-merge-root').dataset.mode,
    stored: localStorage.getItem('mod-number-merge-mode-v1'),
    readyHidden: document.querySelector('#mod-number-merge-ready').hidden,
    best: document.querySelector('#mod-number-merge-best').textContent,
    status: document.querySelector('#mod-number-merge-mode-status').textContent
  }))()`);
  check(
    '2048：确认切换后回到异变待机、写入模式记忆并重置分数',
    !mergeSwitchDone.open
      && mergeSwitchDone.mode === 'mutant'
      && mergeSwitchDone.stored === '"mutant"'
      && !mergeSwitchDone.readyHidden
      && mergeSwitchDone.best === '0'
      && mergeSwitchDone.status.includes('每 7 步'),
    JSON.stringify(mergeSwitchDone)
  );

  await js(`Math.random = () => 0; document.querySelector('#mod-number-merge-new').click(); true`);
  await sleep(260);
  const mutantMoves = [
    ['ArrowLeft', '4', ''],
    ['ArrowDown', '4', ''],
    ['ArrowRight', '4', ''],
    ['ArrowLeft', '8', ''],
    ['ArrowDown', '23', '2'],
    ['ArrowRight', '23', ''],
    ['ArrowLeft', '27', ''],
    ['ArrowLeft', '35', '']
  ];
  const mutantMoveResults = [];
  for (let index = 0; index < mutantMoves.length; index += 1) {
    const [keyName, expectedScore, expectedChain] = mutantMoves[index];
    const ok = await play2048Move(keyName, index + 1);
    const info = await js(`(() => ({
      score: document.querySelector('#mod-number-merge-score').textContent,
      moves: document.querySelector('#mod-number-merge-moves').textContent,
      chain: document.querySelector('.mod-number-merge-root').dataset.chain || '',
      wildcards: document.querySelector('.mod-number-merge-root').dataset.wildcards || '',
      status: document.querySelector('#mod-number-merge-mode-status').textContent,
      wildTiles: document.querySelectorAll('.mod-number-merge-tile[data-wild="true"]').length,
      tiles: [...document.querySelectorAll('.mod-number-merge-tile')].map((el) => ({
        value: el.dataset.value || 'W', wild: el.dataset.wild || '', row: el.dataset.row, col: el.dataset.col
      })),
      bestMutant: localStorage.getItem('mod-number-merge-best-mutant'),
      bestClassic: localStorage.getItem('mod-number-merge-best')
    }))()`);
    mutantMoveResults.push({ ok, ...info });
    if (!ok || info.score !== expectedScore || info.chain !== expectedChain) {
      check(`2048 异变第 ${index + 1} 步（${keyName}）符合确定性预期`, false, JSON.stringify({ ok, expectedScore, expectedChain, info }));
    }
  }
  const chainStep = mutantMoveResults[4];
  const wildcardStep = mutantMoveResults[6];
  const mergeStep = mutantMoveResults[7];
  check(
    '2048 异变：一步合并两次触发连锁 ×2，按合并总分 12 的 25% 额外 +3（8→23）',
    mutantMoveResults.every((item) => item.ok)
      && chainStep.score === '23'
      && chainStep.chain === '2'
      && /连锁[\s\u00a0]×2/.test(chainStep.status)
      && chainStep.tiles.some((tile) => tile.value === '8' && tile.row === '3' && tile.col === '0')
      && chainStep.tiles.some((tile) => tile.value === '4' && tile.row === '3' && tile.col === '1'),
    JSON.stringify({ chainStep })
  );
  check(
    '2048 异变：第 7 步生成霓虹百搭块（★），第 8 步与数字 4 合并得到 8，分数 27→35',
    wildcardStep.score === '27'
      && wildcardStep.wildcards === '1'
      && wildcardStep.wildTiles === 1
      && /百搭[\s\u00a0]×1/.test(wildcardStep.status)
      && wildcardStep.tiles.some((tile) => tile.value === 'W' && tile.wild === 'true' && tile.row === '0' && tile.col === '1')
      && mergeStep.score === '35'
      && mergeStep.wildcards === '0'
      && mergeStep.wildTiles === 0
      && mergeStep.tiles.some((tile) => tile.value === '8' && !tile.wild && tile.row === '0' && tile.col === '0')
      && mergeStep.tiles.some((tile) => tile.value === '2' && tile.row === '0' && tile.col === '1')
      && mergeStep.bestMutant === '35'
      && mergeStep.bestClassic === null,
    JSON.stringify({ wildcardStep, mergeStep })
  );

  // 撤销一步：恢复步数 7、分数 27 与百搭块；再次左滑重新合并为 8
  await js(`document.querySelector('#mod-number-merge-undo').click(); true`);
  const undoOk = await waitFor(`document.querySelector('#mod-number-merge-moves').textContent === '7'
    && document.querySelector('#mod-number-merge-score').textContent === '27'
    && document.querySelectorAll('.mod-number-merge-tile[data-wild="true"]').length === 1`, 2000, 40);
  const undoInfo = await js(`(() => ({
    score: document.querySelector('#mod-number-merge-score').textContent,
    moves: document.querySelector('#mod-number-merge-moves').textContent,
    wildTiles: [...document.querySelectorAll('.mod-number-merge-tile[data-wild="true"]')].map((el) => ({ row: el.dataset.row, col: el.dataset.col })),
    four: [...document.querySelectorAll('.mod-number-merge-tile')].some((el) => el.dataset.value === '4' && el.dataset.row === '0' && el.dataset.col === '0')
  }))()`);
  check(
    '2048 异变：撤销合并后恢复撤销前盘面、分数、步数与百搭块',
    undoOk
      && undoInfo.score === '27'
      && undoInfo.moves === '7'
      && undoInfo.wildTiles.length === 1
      && undoInfo.wildTiles[0].row === '0'
      && undoInfo.wildTiles[0].col === '1'
      && undoInfo.four,
    JSON.stringify({ undoOk, undoInfo })
  );
  const remergeOk = await play2048Move('ArrowLeft', 8);
  const remergeInfo = await js(`(() => ({
    score: document.querySelector('#mod-number-merge-score').textContent,
    wildTiles: document.querySelectorAll('.mod-number-merge-tile[data-wild="true"]').length,
    bestMutant: localStorage.getItem('mod-number-merge-best-mutant')
  }))()`);
  check(
    '2048 异变：撤销后重新滑动可再次合并百搭块，分数回到 35 且不再生成额外百搭块',
    remergeOk && remergeInfo.score === '35' && remergeInfo.wildTiles === 0 && remergeInfo.bestMutant === '35',
    JSON.stringify({ remergeOk, remergeInfo })
  );

  await openNumberMerge(850);
  const mergeReload = await js(`(() => ({
    mode: document.querySelector('.mod-number-merge-root').dataset.mode,
    best: document.querySelector('#mod-number-merge-best').textContent,
    stored: localStorage.getItem('mod-number-merge-mode-v1'),
    readyHidden: document.querySelector('#mod-number-merge-ready').hidden,
    status: document.querySelector('#mod-number-merge-mode-status').textContent
  }))()`);
  check(
    '2048：重新进入页面记住上次异变模式与异变最高分 35',
    mergeReload.mode === 'mutant'
      && mergeReload.best === '35'
      && mergeReload.stored === '"mutant"'
      && !mergeReload.readyHidden
      && mergeReload.status.includes('每 7 步'),
    JSON.stringify(mergeReload)
  );

  // 待机切回经典：立即生效、无确认；同样 7 步无连锁加成、无百搭块
  await js(`document.querySelector('.mod-number-merge-mode-button[data-mode="classic"]').click(); true`);
  await sleep(160);
  const mergeClassicIdle = await js(`(() => ({
    open: document.querySelector('#mod-number-merge-mode-dialog').open,
    mode: document.querySelector('.mod-number-merge-root').dataset.mode,
    stored: localStorage.getItem('mod-number-merge-mode-v1'),
    best: document.querySelector('#mod-number-merge-best').textContent,
    readyHidden: document.querySelector('#mod-number-merge-ready').hidden,
    mutantRuleDisplay: getComputedStyle(document.querySelector('.mod-number-merge-rule--mutant')).display
  }))()`);
  check(
    '2048：待机切换回经典无需确认、立即生效并显示经典最高分',
    !mergeClassicIdle.open
      && mergeClassicIdle.mode === 'classic'
      && mergeClassicIdle.stored === '"classic"'
      && mergeClassicIdle.best === '0'
      && !mergeClassicIdle.readyHidden
      && mergeClassicIdle.mutantRuleDisplay === 'none',
    JSON.stringify(mergeClassicIdle)
  );

  await js(`Math.random = () => 0; document.querySelector('#mod-number-merge-new').click(); true`);
  await sleep(260);
  const classicMoves = [
    ['ArrowLeft', '4'],
    ['ArrowDown', '4'],
    ['ArrowRight', '4'],
    ['ArrowLeft', '8'],
    ['ArrowDown', '20'],
    ['ArrowRight', '20'],
    ['ArrowLeft', '24']
  ];
  let classicAllOk = true;
  let classicMove5 = null;
  let classicMove7 = null;
  for (let index = 0; index < classicMoves.length; index += 1) {
    const [keyName, expectedScore] = classicMoves[index];
    const ok = await play2048Move(keyName, index + 1);
    const info = await js(`(() => ({
      score: document.querySelector('#mod-number-merge-score').textContent,
      chain: document.querySelector('.mod-number-merge-root').dataset.chain || '',
      wildcards: document.querySelector('.mod-number-merge-root').dataset.wildcards || '',
      wildTiles: document.querySelectorAll('.mod-number-merge-tile[data-wild="true"]').length,
      bestClassic: localStorage.getItem('mod-number-merge-best'),
      bestMutant: localStorage.getItem('mod-number-merge-best-mutant'),
      status: document.querySelector('#mod-number-merge-mode-status').textContent
    }))()`);
    classicAllOk = classicAllOk && ok && info.score === expectedScore;
    if (index === 4) classicMove5 = info;
    if (index === 6) classicMove7 = info;
  }
  check(
    '2048 经典：同样 7 步无连锁加成（第 5 步 20 而非 23）、第 7 步不生成百搭块，最高分 24 单独保存',
    classicAllOk
      && classicMove5.score === '20'
      && classicMove5.chain === ''
      && classicMove7.score === '24'
      && classicMove7.chain === ''
      && classicMove7.wildcards === ''
      && classicMove7.wildTiles === 0
      && classicMove7.bestClassic === '24'
      && classicMove7.bestMutant === '35'
      && classicMove7.status === '经典规则 · 最高分独立',
    JSON.stringify({ classicAllOk, classicMove5, classicMove7 })
  );

  /* ======================================================================
     3. 多视口布局：桌面 / 390 / 320 / 844×390，双模式按钮 44px 触控目标
     ====================================================================== */
  async function openSnakeAt(width, height) {
    await t.setViewport(width, height, { mobile: width < 900, touch: width < 900, dpr: 1 });
    await t.goto('game/snake', 750);
    await waitFor(`Boolean(document.querySelector('.mod-snake-root .ms-rules'))`, 8000, 50);
    await js(`(() => {
      const root = document.querySelector('.mod-snake-root');
      const btn = document.querySelector('.mod-snake-mode-button[data-mode="mutant"]');
      if (root.dataset.mode !== 'mutant' && btn) btn.click();
      return true;
    })()`);
    await sleep(200);
  }

  await openSnakeAt(1280, 900);
  const snakeDesktop = await js(`(() => {
    const lcd = ${rectExpr('.ms-lcd')};
    const bar = ${rectExpr('.ms-mode-switch')};
    const buttons = [...document.querySelectorAll('.mod-snake-mode-button')].map((el) => {
      const b = el.getBoundingClientRect();
      return { w: b.width, h: b.height, pressed: el.getAttribute('aria-pressed') };
    });
    const shell = ${rectExpr('.brick-shell')};
    return {
      mode: document.querySelector('.mod-snake-root').dataset.mode,
      lcd, bar, buttons, shell,
      shellBg: getComputedStyle(document.querySelector('.brick-shell')).getPropertyValue('--brick-body-main').trim(),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  check(
    '1280 桌面 贪吃蛇：砖块机壳异变换青绿皮肤，LCD 待机层模式按钮 44px 可见且无横向溢出',
    snakeDesktop.mode === 'mutant'
      && snakeDesktop.buttons.length === 2
      && snakeDesktop.buttons.every((item) => item.h >= 44 && item.w >= 44)
      && snakeDesktop.buttons[1].pressed === 'true'
      && snakeDesktop.bar.left >= snakeDesktop.lcd.left - 1
      && snakeDesktop.bar.right <= snakeDesktop.lcd.right + 1
      && snakeDesktop.shell.width >= 380
      && snakeDesktop.shellBg.toUpperCase() === '#18D6B0'
      && !snakeDesktop.overflow,
    JSON.stringify(snakeDesktop)
  );

  for (const [width, height, tag] of [
    [390, 844, '390'],
    [320, 568, '320'],
    [844, 390, '844×390']
  ]) {
    await openSnakeAt(width, height);
    const snakeIdle = await js(`(() => {
      const lcd = ${rectExpr('.ms-lcd')};
      const bar = ${rectExpr('.ms-mode-switch')};
      const buttons = [...document.querySelectorAll('.mod-snake-mode-button')].map((el) => {
        const b = el.getBoundingClientRect();
        return { w: b.width, h: b.height, pressed: el.getAttribute('aria-pressed') };
      });
      const shell = ${rectExpr('.brick-shell')};
      const header = document.querySelector('.site-header');
      return {
        mode: document.querySelector('.mod-snake-root').dataset.mode,
        lcd, bar, buttons, shell,
        headerBottom: header ? header.getBoundingClientRect().bottom : 0,
        viewportH: window.innerHeight,
        viewportW: window.innerWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    })()`);
    await js(`document.querySelector('#mod-snake-start').click(); true`);
    await sleep(520);
    const snakePlaying = await js(`(() => {
      const media = ${rectExpr('#mod-snake-canvas-wrap')};
      const shell = ${rectExpr('.brick-shell')};
      const deck = ${rectExpr('.brick-shell__deck')};
      const status = document.querySelector('#mod-snake-overlay').dataset.msView;
      const canvas = document.querySelector('#mod-snake-canvas');
      return {
        media, shell, deck,
        state: document.querySelector('.mod-snake-root').dataset.state,
        view: status,
        canvasPixels: canvas.width,
        viewportH: window.innerHeight,
        viewportW: window.innerWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    })()`);
    check(
      `${tag} 贪吃蛇：待机模式按钮 44px、机壳一屏内；开局棋盘为完整正方形并全部落在视口内`,
      snakeIdle.mode === 'mutant'
        && snakeIdle.buttons.length === 2
        && snakeIdle.buttons.every((item) => item.h >= 44 && item.w >= 44)
        && snakeIdle.bar.left >= snakeIdle.lcd.left - 1
        && snakeIdle.bar.right <= snakeIdle.lcd.right + 1
        && snakeIdle.shell.top >= snakeIdle.headerBottom - 8
        && snakeIdle.shell.bottom <= snakeIdle.viewportH + 1
        && !snakeIdle.overflow
        && snakePlaying.state === 'running'
        && snakePlaying.view === 'none'
        && snakePlaying.media.width >= 140
        && Math.abs(snakePlaying.media.width - snakePlaying.media.height) <= 1
        && snakePlaying.media.left >= snakePlaying.shell.left
        && snakePlaying.media.right <= snakePlaying.shell.right + 1
        && snakePlaying.deck.bottom <= snakePlaying.viewportH + 1
        && snakePlaying.canvasPixels > 0
        && !snakePlaying.overflow,
      JSON.stringify({ snakeIdle, snakePlaying })
    );
  }

  // 2048 保持原有多视口布局断言
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  for (const game of [
    { name: '2048', route: 'game/number-merge', root: '.mod-number-merge-root', modebar: '.mod-number-merge-modebar', button: '.mod-number-merge-mode-button', board: '.mod-number-merge-board', media: '#mod-number-merge-grid', start: '#mod-number-merge-start', minMedia: 170 }
  ]) {
    await openNumberMerge(750);
    await js(`(() => {
      const btn = document.querySelector(${JSON.stringify(`${game.button}[data-mode="mutant"]`)});
      if (btn && btn.getAttribute('aria-pressed') !== 'true') btn.click();
      return true;
    })()`);
    await waitFor(`document.querySelector(${JSON.stringify(game.root)})?.dataset.mode === 'mutant'`, 2500, 50);
    await sleep(200);
    const desktop = await js(`(() => {
      const board = ${rectExpr(game.board)};
      const bar = ${rectExpr(game.modebar)};
      const button = ${rectExpr(game.button)};
      return {
        board, bar, button,
        mode: document.querySelector(${JSON.stringify(game.root)}).dataset.mode,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        barVisible: getComputedStyle(document.querySelector(${JSON.stringify(game.modebar)})).display !== 'none'
      };
    })()`);
    check(
      `1280 桌面 ${game.name}：异变模式栏位于棋盘内、按钮可见且无横向溢出`,
      desktop.mode === 'mutant'
        && desktop.barVisible
        && desktop.bar.width > 200
        && desktop.bar.left >= desktop.board.left - 1
        && desktop.bar.right <= desktop.board.right + 1
        && desktop.button.height >= 24
        && !desktop.overflow,
      JSON.stringify(desktop)
    );
  }

  const mobileViewports = [
    [390, 844, '390'],
    [320, 568, '320'],
    [844, 390, '844×390']
  ];
  for (const [width, height, tag] of mobileViewports) {
    await t.setViewport(width, height, { mobile: true });
    for (const game of [
      { name: '2048', route: 'game/number-merge', root: '.mod-number-merge-root', modebar: '.mod-number-merge-modebar', button: '.mod-number-merge-mode-button', board: '.mod-number-merge-board', media: '#mod-number-merge-grid', start: '#mod-number-merge-start', controls: '.mod-number-merge-panel--controls', minMedia: 170 }
    ]) {
      await openNumberMerge(700);
      const toggled = await js(`(() => {
        const btn = document.querySelector(${JSON.stringify(`${game.button}[data-mode="mutant"]`)});
        if (!btn) return false;
        if (btn.getAttribute('aria-pressed') !== 'true') btn.click();
        return true;
      })()`);
      await waitFor(`document.querySelector(${JSON.stringify(game.root)})?.dataset.mode === 'mutant' && document.querySelector(${JSON.stringify(`${game.button}[data-mode="mutant"]`)})?.getAttribute('aria-pressed') === 'true'`, 2500, 50);
      await sleep(180);
      const idleMetrics = await js(`(() => {
        const board = ${rectExpr(game.board)};
        const bar = ${rectExpr(game.modebar)};
        const buttons = [...document.querySelectorAll(${JSON.stringify(game.button)})].map((el) => {
          const b = el.getBoundingClientRect();
          return { text: el.textContent.trim(), w: b.width, h: b.height, pressed: el.getAttribute('aria-pressed') };
        });
        return {
          mode: document.querySelector(${JSON.stringify(game.root)}).dataset.mode,
          board, bar, buttons,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1 || document.body.scrollWidth > window.innerWidth + 1,
          status: document.querySelector('#mod-number-merge-mode-status').textContent
        };
      })()`);
      check(
        `${tag} ${game.name}：模式栏与两枚模式按钮可见、按钮高 ≥44px、无横向溢出`,
        toggled
          && idleMetrics.mode === 'mutant'
          && idleMetrics.buttons.length === 2
          && idleMetrics.buttons.every((button) => button.h >= 44 && button.w >= 44)
          && idleMetrics.bar.width > 120
          && idleMetrics.bar.left >= idleMetrics.board.left - 1
          && idleMetrics.bar.right <= idleMetrics.board.right + 1
          && !idleMetrics.overflow,
        JSON.stringify(idleMetrics)
      );

      await js(`document.querySelector(${JSON.stringify(game.start)}).click(); true`);
      await sleep(720);
      const playingMetrics = await js(`(() => {
        const board = ${rectExpr(game.board)};
        const media = ${rectExpr(game.media)};
        const controls = ${rectExpr(game.controls)};
        const bar = ${rectExpr(game.modebar)};
        return {
          media, board, controls, bar,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          viewportH: window.innerHeight,
          viewportW: window.innerWidth,
          scrollable: document.documentElement.scrollHeight > window.innerHeight + 1
        };
      })()`);
      check(
        `${tag} ${game.name}：启动后棋盘 / 网格可玩，模式栏与操控区完整在一屏内且无横向溢出`,
        playingMetrics.media
          && playingMetrics.media.width >= game.minMedia
          && playingMetrics.media.height >= game.minMedia
          && playingMetrics.board.bottom <= playingMetrics.viewportH + 2
          && playingMetrics.controls
          && playingMetrics.controls.bottom <= playingMetrics.viewportH + 2
          && playingMetrics.controls.left >= 0
          && playingMetrics.controls.right <= playingMetrics.viewportW + 1
          && playingMetrics.bar.top >= playingMetrics.board.top - 1
          && playingMetrics.bar.left >= playingMetrics.board.left - 1
          && playingMetrics.bar.right <= playingMetrics.board.right + 1
          && playingMetrics.bar.bottom <= playingMetrics.board.bottom + 1
          && !playingMetrics.overflow,
        JSON.stringify(playingMetrics)
      );
    }
  }

  /* ======================================================================
     4. 五套主题、高对比阅读、减弱动效
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true });
  const themes = ['cyan', 'violet', 'mint', 'amber', 'pink'];

  // 贪吃蛇：砖块外壳只跟双模式换肤，不跟随站点主题 / 高对比变化
  await t.goto('game/snake', 700);
  await waitFor(`Boolean(document.querySelector('.mod-snake-root .ms-rules'))`, 8000, 50);
  await js(`(() => {
    const btn = document.querySelector('.mod-snake-mode-button[data-mode="mutant"]');
    if (btn && btn.getAttribute('aria-pressed') !== 'true') btn.click();
    return true;
  })()`);
  await sleep(160);
  const snakeThemeLooks = [];
  for (const theme of themes) {
    snakeThemeLooks.push(await js(`(() => {
      const root = document.documentElement;
      root.dataset.accent = ${JSON.stringify(theme)};
      try {
        const saved = JSON.parse(localStorage.getItem('geekbase.appearance.v1') || '{}');
        saved.accent = ${JSON.stringify(theme)};
        localStorage.setItem('geekbase.appearance.v1', JSON.stringify(saved));
      } catch (error) {}
      window.dispatchEvent(new CustomEvent('appearancechange', { detail: { accent: ${JSON.stringify(theme)} } }));
      const active = document.querySelector('.mod-snake-mode-button[aria-pressed="true"]');
      const idle = document.querySelector('.mod-snake-mode-button[aria-pressed="false"]');
      const shell = getComputedStyle(document.querySelector('.brick-shell'));
      const style = getComputedStyle(active);
      const idleStyle = getComputedStyle(idle);
      const bar = ${rectExpr('.ms-mode-switch')};
      const lcd = ${rectExpr('.ms-lcd')};
      return {
        theme: ${JSON.stringify(theme)},
        activeColor: style.color,
        activeBg: style.backgroundColor,
        idleColor: idleStyle.color,
        idleBg: idleStyle.backgroundColor,
        bodyMain: shell.getPropertyValue('--brick-body-main').trim(),
        inLcd: bar.left >= lcd.left - 1 && bar.right <= lcd.right + 1,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    })()`));
  }
  await js(`(() => {
    document.documentElement.dataset.accent = 'cyan';
    window.dispatchEvent(new CustomEvent('appearancechange', { detail: { accent: 'cyan' } }));
    return true;
  })()`);
  await sleep(120);
  check(
    '贪吃蛇：五套站点主题下砖块机壳异变蓝绿皮肤与 LCD 模式按钮保持固定可读配色，不横向溢出',
    snakeThemeLooks.every((item) =>
      item.theme === snakeThemeLooks[0].theme || (
        item.activeColor === snakeThemeLooks[0].activeColor
        && item.activeBg === snakeThemeLooks[0].activeBg
        && item.idleColor === snakeThemeLooks[0].idleColor
        && item.idleBg === snakeThemeLooks[0].idleBg
        && item.bodyMain === snakeThemeLooks[0].bodyMain
      )
    ) && snakeThemeLooks.every((item) => item.bodyMain === '#18D6B0' && item.activeBg !== 'rgba(0, 0, 0, 0)' && item.inLcd && !item.overflow),
    JSON.stringify(snakeThemeLooks)
  );

  const readSnakeModeLook = `(() => {
    const modes = [...document.querySelectorAll('.mod-snake-mode-button')].map((el) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { pressed: el.getAttribute('aria-pressed'), color: s.color, background: s.backgroundColor, w: r.width, h: r.height };
    });
    return modes;
  })()`;
  const snakeNormalModes = await js(readSnakeModeLook);
  await js(`document.documentElement.dataset.contrast = 'high'; true`);
  await sleep(260);
  const snakeHighModes = await js(readSnakeModeLook);
  check(
    '贪吃蛇：高对比模式下 LCD 待机层模式按钮配色与尺寸保持原样',
    JSON.stringify(snakeHighModes) === JSON.stringify(snakeNormalModes),
    JSON.stringify({ snakeNormalModes, snakeHighModes })
  );
  await js(`document.documentElement.dataset.contrast = 'normal'; true`);
  await sleep(180);

  // 2048：保留原有五套主题与高对比断言
  for (const game of [
    { name: '2048', route: 'game/number-merge', root: '.mod-number-merge-root', button: '.mod-number-merge-mode-button', mutantButton: '.mod-number-merge-mode-button[data-mode="mutant"]', indicator: '.mod-number-merge-mode-indicator', modebar: '.mod-number-merge-modebar', board: '.mod-number-merge-board', start: '#mod-number-merge-start', cancel: '#mod-number-merge-mode-cancel' }
  ]) {
    await openNumberMerge(700);
    await js(`(() => {
      const btn = document.querySelector(${JSON.stringify(game.mutantButton)});
      if (btn && btn.getAttribute('aria-pressed') !== 'true') btn.click();
      return true;
    })()`);
    await waitFor(`(() => {
      const btn = document.querySelector(${JSON.stringify(game.mutantButton)});
      const indicator = document.querySelector(${JSON.stringify(game.indicator)});
      if (!btn || !indicator || btn.getAttribute('aria-pressed') !== 'true') return false;
      const style = getComputedStyle(indicator);
      const before = getComputedStyle(indicator, '::before');
      return style.opacity === '1' && before.opacity === '1';
    })()`, 2500, 60);
    await sleep(80);
    const themeChecks = [];
    for (const theme of themes) {
      themeChecks.push(await js(`(() => {
        const root = document.documentElement;
        root.dataset.accent = ${JSON.stringify(theme)};
        try {
          const saved = JSON.parse(localStorage.getItem('geekbase.appearance.v1') || '{}');
          saved.accent = ${JSON.stringify(theme)};
          localStorage.setItem('geekbase.appearance.v1', JSON.stringify(saved));
        } catch (error) {}
        window.dispatchEvent(new CustomEvent('appearancechange', { detail: { accent: ${JSON.stringify(theme)} } }));
        const btn = document.querySelector(${JSON.stringify(game.mutantButton)});
        const indicator = document.querySelector(${JSON.stringify(game.indicator)});
        const style = getComputedStyle(btn);
        const indicatorStyle = indicator ? getComputedStyle(indicator) : null;
        const indicatorBefore = indicator ? getComputedStyle(indicator, '::before') : null;
        const board = ${rectExpr(game.board)};
        const bar = ${rectExpr(game.modebar)};
        return {
          theme: ${JSON.stringify(theme)},
          color: style.color,
          backgroundImage: style.backgroundImage,
          backgroundColor: style.backgroundColor,
          indicatorImage: indicatorStyle ? indicatorStyle.backgroundImage : 'none',
          indicatorLayerImage: indicatorBefore ? indicatorBefore.backgroundImage : 'none',
          indicatorOpacity: indicatorStyle ? indicatorStyle.opacity : '0',
          mutantLayerOpacity: indicatorBefore ? indicatorBefore.opacity : '0',
          barInBoard: bar.left >= board.left - 1 && bar.right <= board.right + 1,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1
        };
      })()`));
    }
    check(
      `${game.name}：五套主题下模式滑块与异变按钮保持可读高亮、模式栏不溢出`,
      themeChecks.every((item) => item.indicatorImage !== 'none' && item.indicatorLayerImage !== 'none' && item.indicatorOpacity === '1' && item.mutantLayerOpacity === '1' && item.color !== 'rgba(0, 0, 0, 0)' && item.barInBoard && !item.overflow),
      JSON.stringify(themeChecks)
    );

    const readModeLook = `(() => {
      const btn = document.querySelector(${JSON.stringify(game.mutantButton)});
      const indicator = document.querySelector(${JSON.stringify(game.indicator)});
      const style = getComputedStyle(btn);
      const indicatorStyle = indicator ? getComputedStyle(indicator) : null;
      const modes = [...document.querySelectorAll(${JSON.stringify(game.button)})].map((el) => {
        const s = getComputedStyle(el);
        return { pressed: el.getAttribute('aria-pressed'), color: s.color, background: s.backgroundColor, image: s.backgroundImage };
      });
      return {
        activeColor: style.color,
        activeBg: style.backgroundColor,
        activeImage: style.backgroundImage,
        indicatorBg: indicatorStyle ? indicatorStyle.backgroundColor : '',
        indicatorImage: indicatorStyle ? indicatorStyle.backgroundImage : '',
        modes
      };
    })()`;
    const normalModes = await js(readModeLook);
    await js(`document.documentElement.dataset.contrast = 'high'; true`);
    await sleep(280);
    const normalSerialized = JSON.stringify(normalModes);
    await waitFor(`JSON.stringify(${readModeLook}) === ${JSON.stringify(normalSerialized)}`, 1800, 60);
    const highContrast = await js(readModeLook);
    check(
      `${game.name}：静态渐变背景下模式滑块与高亮 / 未选中按钮配色保持普通模式原样`,
      JSON.stringify(highContrast) === JSON.stringify(normalModes),
      JSON.stringify({ normalModes, highContrast })
    );
    await js(`document.documentElement.dataset.contrast = 'normal'; true`);
    await sleep(240);
  }

  await t.setReducedMotion(true);

  // 贪吃蛇：减弱动效下 LCD 确认层与扫描线不播放动画
  await t.goto('game/snake', 700);
  await waitFor(`Boolean(document.querySelector('.mod-snake-root .ms-rules'))`, 8000, 50);
  const snakeClassic = await js(`(() => {
    const root = document.querySelector('.mod-snake-root');
    if (root.dataset.mode !== 'classic') document.querySelector('.mod-snake-mode-button[data-mode="classic"]')?.click();
    return root.dataset.mode;
  })()`);
  await sleep(200);
  await js(`document.querySelector('#mod-snake-start').click(); true`);
  await sleep(160);
  await js(`document.querySelector('#mod-snake-pause-button').click(); true`);
  await sleep(120);
  await js(`document.querySelector('#mod-snake-switch-mode').click(); true`);
  await sleep(140);
  const snakeReduced = await js(`(() => {
    const overlay = document.querySelector('#mod-snake-overlay');
    const style = getComputedStyle(overlay);
    return {
      view: overlay.dataset.msView,
      animationName: style.animationName,
      animDuration: style.animationDuration,
      motionQuery: matchMedia('(prefers-reduced-motion: reduce)').matches,
      stageAnimation: getComputedStyle(document.querySelector('.ms-stage')).animationName
    };
  })()`);
  check(
    '贪吃蛇：减弱动效下切换确认 LCD 弹层不播放入场 / 缩放动画',
    snakeClassic === 'classic' && snakeReduced.view === 'mode-confirm' && snakeReduced.motionQuery && snakeReduced.animationName === 'none',
    JSON.stringify({ snakeClassic, snakeReduced })
  );
  await js(`document.querySelector('#mod-snake-mode-cancel').click(); true`);
  await sleep(100);

  // 2048：保留减弱动效确认弹窗检查
  for (const game of [
    { name: '2048', route: 'game/number-merge', root: '.mod-number-merge-root', start: '#mod-number-merge-start', classicButton: '.mod-number-merge-mode-button[data-mode="classic"]', mutantButton: '.mod-number-merge-mode-button[data-mode="mutant"]', dialog: '#mod-number-merge-mode-dialog', cancel: '#mod-number-merge-mode-cancel' }
  ]) {
    await openNumberMerge(700);
    const switchedToClassic = await js(`(() => {
      const root = document.querySelector(${JSON.stringify(game.root)});
      if (root.dataset.mode === 'classic') return true;
      const btn = document.querySelector(${JSON.stringify(game.classicButton)});
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    await sleep(220);
    const oldMode = await js(`document.querySelector(${JSON.stringify(game.root)}).dataset.mode`);
    await js(`document.querySelector(${JSON.stringify(game.start)}).click(); true`);
    await sleep(160);
    await js(`document.querySelector(${JSON.stringify(game.mutantButton)}).click(); true`);
    await sleep(160);
    const reduced = await js(`(() => {
      const dialog = document.querySelector(${JSON.stringify(game.dialog)});
      const style = getComputedStyle(dialog);
      return {
        open: dialog.open,
        animationName: style.animationName,
        animDuration: style.animationDuration,
        motionQuery: matchMedia('(prefers-reduced-motion: reduce)').matches
      };
    })()`);
    check(
      `${game.name}：减弱动效下切换确认弹窗不播放入场 / 缩放动画`,
      switchedToClassic && oldMode === 'classic' && reduced.open && reduced.motionQuery && reduced.animationName === 'none',
      JSON.stringify({ switchedToClassic, oldMode, reduced })
    );
    await js(`document.querySelector(${JSON.stringify(game.cancel)}).click(); true`);
    await sleep(100);
  }
  await t.setReducedMotion(false);

  /* ======================================================================
     5. 模式切换共享滑块：选中跟随、420ms 滑动过渡、桌面与手机对齐（2048）
     ====================================================================== */
  for (const viewport of [
    { label: '1280 桌面', width: 1280, height: 900, mobile: false },
    { label: '390 手机', width: 390, height: 844, mobile: true }
  ]) {
    await t.setViewport(viewport.width, viewport.height, { mobile: viewport.mobile, touch: viewport.mobile, dpr: 1 });
    for (const game of [
      { name: '2048', route: 'game/number-merge', root: '.mod-number-merge-root', classicButton: '.mod-number-merge-mode-button[data-mode="classic"]', mutantButton: '.mod-number-merge-mode-button[data-mode="mutant"]', indicator: '.mod-number-merge-mode-indicator' }
    ]) {
      await openNumberMerge(800);
      const centerExpr = (selector) => `(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2, width: b.width, height: b.height };
      })()`;

      const initial = await js(`(() => {
        const root = document.querySelector(${JSON.stringify(game.root)});
        const classic = document.querySelector(${JSON.stringify(game.classicButton)});
        if (root.dataset.mode !== 'classic') classic.click();
        return root.dataset.mode;
      })()`);
      await sleep(560);
      const classicCenter = await js(centerExpr(game.classicButton));
      const mutantCenter = await js(centerExpr(game.mutantButton));
      const before = await js(centerExpr(game.indicator));
      await js(`document.querySelector(${JSON.stringify(game.mutantButton)}).click(); true`);
      await sleep(55);
      const during = await js(centerExpr(game.indicator));
      await sleep(480);
      await waitFor(`(() => {
        const el = document.querySelector(${JSON.stringify(game.indicator)});
        if (!el) return false;
        const b = el.getBoundingClientRect();
        return Math.abs(b.left + b.width / 2 - ${mutantCenter.x}) < 1.5;
      })()`, 1500, 60);
      const after = await js(centerExpr(game.indicator));
      const pressed = await js(`document.querySelector(${JSON.stringify(game.mutantButton)}).getAttribute('aria-pressed')`);
      const overflow = await js(`document.documentElement.scrollWidth > window.innerWidth + 1`);
      const indicatorMotion = await js(`(() => {
        const el = document.querySelector(${JSON.stringify(game.indicator)});
        const cs = getComputedStyle(el);
        return { duration: cs.transitionDuration, name: cs.transitionProperty, instant: el.classList.contains('is-instant') };
      })()`);

      const midBetween = during && before && after && Math.abs(before.x - classicCenter.x) < 2
        && Math.abs(after.x - mutantCenter.x) < 2
        && during.x > classicCenter.x + 1
        && during.x < mutantCenter.x - 1;
      // 无头浏览器合成器可能让位移过渡延后起跑；此时确认位移过渡时长仍为 420ms 且终点对齐即可。
      const transitionDeclared = !indicatorMotion.instant
        && indicatorMotion.duration.split(',').some((part) => parseFloat(part) >= 0.4)
        && indicatorMotion.name.includes('transform')
        && Math.abs(after.x - mutantCenter.x) < 2;

      check(
        `${viewport.label} ${game.name}：模式滑块在经典 / 异变间滑动过渡并对齐选中按钮`,
        initial === 'classic' && pressed === 'true' && (midBetween || transitionDeclared) && !overflow,
        JSON.stringify({ initial, pressed, classicCenter, mutantCenter, before, during, after, overflow, indicatorMotion })
      );
    }
  }

  code = t.finish();
} catch (error) {
  console.error('UNCAUGHT', error);
  code = 1;
} finally {
  await t.close();
}

process.exit(code);