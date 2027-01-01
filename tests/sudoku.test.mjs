/**
 * 霓虹数独（Sudoku）回归：
 * - 纯规则：唯一解生成器（经典 / 对角线）、求解器计数、对角线校验、存档校验；
 * - 桌面交互：双栏布局、键盘方向键 / 数字 / N / Z、七款游戏切换条；
 * - 手机端：390×844 与 380×682 一屏、320×568 无横向溢出，5×2 键盘 + 4 操作；
 * - 玩法：正确填数、错误标红计错、笔记、擦除、撤销、3 次提示、暂停 / 继续、计时；
 * - 流程：进度本地保存与恢复、模式 / 难度切换确认、切模式生成对角线新题、通关结算与新纪录、再来 / 查看棋盘；
 * - 音效偏好持久化、减弱动效 / 运行期零报错。
 * 运行：node tests/sudoku.test.mjs [--chrome <path>] [--shots <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestSite } from './helpers/browser.mjs';
import {
  MODES,
  DIFFICULTIES,
  DIFFICULTY_META,
  MAX_HINTS,
  RECORDS_KEY,
  STATE_KEY,
  generatePuzzle,
  generateCompleteSolution,
  countSolutions,
  isValidCompleteSolution,
  validateSavedState,
  formatTime
} from '../modules/games/sudoku.js';
import { GAMES, TOOLS } from '../data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const t = await launchTestSite({ name: 'sudoku' });
let code = 1;

function seededRng(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let next = Math.imul(value ^ (value >>> 15), 1 | value);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

const readSaved = () => t.js(`JSON.parse(localStorage.getItem('${STATE_KEY}') || 'null')`);
const readRecords = () => t.js(`JSON.parse(localStorage.getItem('${RECORDS_KEY}') || 'null')`);

try {
  const { js, sleep, waitFor, check } = t;

  /* ========================================================================
     1. 静态契约
     ======================================================================== */
  const game = GAMES.find((item) => item.id === 'sudoku');
  check('GAMES 收录第 4 位游戏 sudoku，order 与总数一致', GAMES.length === Math.max(...GAMES.map((g) => g.order)) && Boolean(game), JSON.stringify({ count: GAMES.length, game: game?.id }));
  check(
    'sudoku 元数据完整：标题、可玩状态、第 4 位、封面与标签与当前实现一致',
    Boolean(game)
      && game.title === '霓虹数独'
      && game.status === 'available'
      && game.featured === true
      && game.order === 4
      && game.accent === '#64e7ff'
      && typeof game.summary === 'string' && game.summary.includes('对角线') && game.summary.includes('唯一解')
      && Array.isArray(game.tags) && game.tags.includes('逻辑解谜') && game.tags.includes('对角线数独')
      && game.cover === 'assets/covers/sudoku.svg'
      && game.coverAlt.includes('霓虹数独'),
    JSON.stringify(game)
  );
  const moduleSource = fs.readFileSync(path.join(ROOT, 'modules/games/sudoku.js'), 'utf8');
  check(
    'sudoku 模块导出 id/title/status 与 data.js 一致，JS/CSS/封面文件齐全',
    moduleSource.includes("export const id = 'sudoku'")
      && moduleSource.includes("export const title = '霓虹数独'")
      && moduleSource.includes("export const status = 'available'")
      && fs.existsSync(path.join(ROOT, 'modules/games/sudoku.js'))
      && fs.existsSync(path.join(ROOT, 'modules/games/sudoku.css'))
      && fs.existsSync(path.join(ROOT, 'assets/covers/sudoku.svg'))
      && /viewBox="0 0 400 225"/.test(fs.readFileSync(path.join(ROOT, 'assets/covers/sudoku.svg'), 'utf8')),
    JSON.stringify({ cover: game?.cover })
  );
  check('站点注册：app.js 的 GAME_MODULES / MODULE_STYLES 均包含 sudoku',
    /sudoku:\s*\(\)\s*=>\s*import\('\.\/modules\/games\/sudoku\.js'\)/.test(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'))
      && /sudoku:\s*'modules\/games\/sudoku\.css'/.test(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'))
  );
  check('工具箱数据更新为 7 件工具（含电子木鱼与雨窗解压），首页文案已更新到 10 款游戏与 10 GAMES',
    TOOLS.length === 7
      && fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('07 TOOLS')
      && fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('10 GAMES')
      && fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('十款：')
  );

  /* ========================================================================
     2. 生成器与求解器纯逻辑
     ======================================================================== */
  const roundTrip = (() => {
    const solution = generateCompleteSolution(false, seededRng(2026));
    return {
      solution,
      valid: isValidCompleteSolution(solution, false),
      rowsOk: Array.from({ length: 9 }, (_, r) => new Set(solution.slice(r * 9, r * 9 + 9)).size === 9).every(Boolean),
      colsOk: Array.from({ length: 9 }, (_, c) => new Set(Array.from({ length: 9 }, (_, r) => solution[r * 9 + c])).size === 9).every(Boolean),
      boxesOk: Array.from({ length: 9 }, (_, b) => {
        const values = [];
        const br = Math.floor(b / 3) * 3;
        const bc = (b % 3) * 3;
        for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) values.push(solution[(br + r) * 9 + bc + c]);
        return new Set(values).size === 9;
      }).every(Boolean)
    };
  })();
  check('纯逻辑：完整解为 1–9 合法 9×9 网格（行 / 列 / 宫均不重复）',
    roundTrip.valid && roundTrip.rowsOk && roundTrip.colsOk && roundTrip.boxesOk,
    JSON.stringify({ valid: roundTrip.valid, rows: roundTrip.rowsOk, cols: roundTrip.colsOk, boxes: roundTrip.boxesOk })
  );

  const diagonalSolution = generateCompleteSolution(true, seededRng(88));
  const diagonalOk = diagonalSolution.length === 81
    && new Set(Array.from({ length: 9 }, (_, i) => diagonalSolution[i * 9 + i])).size === 9
    && new Set(Array.from({ length: 9 }, (_, i) => diagonalSolution[i * 9 + (8 - i)])).size === 9;
  check('纯逻辑：对角线解满足两条主对角线各含 1–9 且不重复',
    diagonalOk && isValidCompleteSolution(diagonalSolution, true),
    JSON.stringify({ main: Array.from({ length: 9 }, (_, i) => diagonalSolution[i * 9 + i]), anti: Array.from({ length: 9 }, (_, i) => diagonalSolution[i * 9 + (8 - i)]) })
  );

  let puzzleAllOk = true;
  const puzzleSamples = [];
  for (const mode of MODES) {
    for (const difficulty of DIFFICULTIES) {
      const generated = generatePuzzle({ mode, difficulty, rng: seededRng(1337 + difficulty.length * 17 + (mode === 'diagonal' ? 5 : 0)) });
      const givens = generated.puzzle.filter((value) => value !== 0).length;
      const solutionMatchesGivens = generated.puzzle.every((value, index) => value === 0 || value === generated.solution[index]);
      const unique = countSolutions(generated.puzzle, { diagonal: mode === 'diagonal', limit: 2 }) === 1;
      const target = DIFFICULTY_META[difficulty].clues;
      const clueRangeOk = givens === generated.clues && givens >= target && givens <= target + 4;
      const solutionValid = isValidCompleteSolution(generated.solution, mode === 'diagonal');
      if (!(solutionMatchesGivens && unique && clueRangeOk && solutionValid)) puzzleAllOk = false;
      puzzleSamples.push({ mode, difficulty, clues: givens, unique });
    }
  }
  check('纯逻辑：经典与对角线 × 四档难度均生成唯一解题，线索数落在目标区间 ±4',
    puzzleAllOk,
    JSON.stringify(puzzleSamples)
  );

  const sample = generatePuzzle({ mode: 'classic', difficulty: 'easy', rng: seededRng(7) });
  const emptyGrid = new Array(81).fill(0);
  const duplicateRow = emptyGrid.slice();
  duplicateRow[0] = 5;
  duplicateRow[1] = 5;
  check('纯逻辑：求解器拒绝重复给定、空盘多解在 limit=2 时返回 2、唯一解题返回 1',
    countSolutions(duplicateRow, { diagonal: false, limit: 2 }) === 0
      && countSolutions(emptyGrid, { diagonal: false, limit: 2 }) === 2
      && countSolutions(sample.puzzle, { diagonal: false, limit: 2 }) === 1
  );

  const validSave = validateSavedState({
    v: 1,
    mode: 'classic',
    difficulty: 'medium',
    puzzle: sample.puzzle.join(''),
    solution: sample.solution.join(''),
    grid: sample.puzzle.join(''),
    notes: new Array(81).fill(0),
    hinted: '0'.repeat(81),
    elapsedMs: 1234,
    mistakes: 0,
    hintsUsed: 0,
    status: 'playing'
  });
  const tamperedGrid = sample.puzzle.join('').split('');
  const firstGiven = sample.puzzle.findIndex((value) => value !== 0);
  tamperedGrid[firstGiven] = String((sample.solution[firstGiven] % 9) + 1);
  const rejectedTamper = validateSavedState({
    v: 1,
    mode: 'classic',
    difficulty: 'medium',
    puzzle: sample.puzzle.join(''),
    solution: sample.solution.join(''),
    grid: tamperedGrid.join(''),
    notes: new Array(81).fill(0),
    hinted: '0'.repeat(81),
    elapsedMs: 0,
    mistakes: 0,
    hintsUsed: 0,
    status: 'playing'
  });
  check('纯逻辑：存档校验接受合法存档、拒绝被篡改的题目格与残缺数据，formatTime 正确',
    Boolean(validSave) && validSave.mode === 'classic' && validSave.elapsedMs === 1234
      && rejectedTamper === null
      && validateSavedState({ mode: 'classic', difficulty: 'medium' }) === null
      && formatTime(0) === '00:00' && formatTime(65_000) === '01:05',
    JSON.stringify({ valid: Boolean(validSave), tamper: rejectedTamper, time: formatTime(65_000) })
  );

  /* ========================================================================
     3. 手机端 390×844：一屏布局与基础交互
     ======================================================================== */
  const measureLayout = () => js(`(() => {
    const root = document.querySelector('.mod-sudoku-root');
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
    const visible = (el) => el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    const nav = document.querySelector('header')?.getBoundingClientRect();
    const pad = root?.querySelector('.mod-sudoku-pad');
    const actions = [...(root?.querySelectorAll('.mod-sudoku-actions .mod-sudoku-action') || [])].filter(visible);
    const padKeys = [...(root?.querySelectorAll('.mod-sudoku-pad .mod-sudoku-key') || [])].filter(visible);
    const cells = [...(root?.querySelectorAll('.mod-sudoku-cell') || [])];
    const board = root?.querySelector('.mod-sudoku-board');
    const boardCard = root?.querySelector('.mod-sudoku-board-card');
    const control = root?.querySelector('.mod-sudoku-control');
    const input = root?.querySelector('.mod-sudoku-input');
    const status = root?.querySelector('.mod-sudoku-status');
    return {
      vw: innerWidth, vh: innerHeight,
      navBottom: nav ? +nav.bottom.toFixed(1) : 0,
      root: rect(root), board: rect(board), boardCard: rect(boardCard), control: rect(control), input: rect(input), status: rect(status),
      layoutDisplay: root ? getComputedStyle(root.querySelector('.mod-sudoku-layout')).display : null,
      layoutColumns: root ? getComputedStyle(root.querySelector('.mod-sudoku-layout')).gridTemplateColumns : null,
      padColumns: pad ? getComputedStyle(pad).gridTemplateColumns.split(' ').length : 0,
      padKeys: padKeys.map((el) => ({ text: (el.querySelector('.mod-sudoku-key-num')?.textContent || el.textContent).trim(), ...rect(el) })),
      actions: actions.map((el) => ({ label: (el.getAttribute('aria-label') || el.textContent).trim(), text: el.textContent.trim(), disabled: el.disabled, ...rect(el) })),
      modeButtons: [...(root?.querySelectorAll('[data-mode]') || [])].map((el) => ({ mode: el.dataset.mode, pressed: el.getAttribute('aria-pressed'), ...rect(el) })),
      diffButtons: [...(root?.querySelectorAll('[data-difficulty]') || [])].map((el) => ({ difficulty: el.dataset.difficulty, pressed: el.getAttribute('aria-pressed'), ...rect(el) })),
      statusLineDisplay: root?.querySelector('.mod-sudoku-status-line') ? getComputedStyle(root.querySelector('.mod-sudoku-status-line')).display : null,
      cellCount: cells.length,
      cell: cells[0] ? rect(cells[0]) : null,
      selectedIndex: cells.findIndex((cell) => cell.classList.contains('is-selected')),
      actionsBottom: actions.length ? Math.max(...actions.map((el) => el.getBoundingClientRect().bottom)) : 0,
      overflowX: root ? root.scrollWidth > root.clientWidth + 1 : true,
      docOverflowX: document.documentElement.scrollWidth > innerWidth + 1,
      winHidden: root?.querySelector('[data-win-overlay]')?.hidden,
      pauseHidden: root?.querySelector('[data-pause-overlay]')?.hidden
    };
  })()`);

  const scrollModuleTop = async (offset = 72) => {
    await js(`window.scrollTo(0, document.querySelector('.mod-sudoku-root').getBoundingClientRect().top + window.scrollY - ${offset}); true`);
    await sleep(140);
  };

  const mountSudoku = async (route = 'game/sudoku', wait = 500) => {
    await t.goto(route, wait);
    await waitFor(`document.querySelectorAll('.mod-sudoku-cell').length === 81`, 6000);
    await sleep(180);
  };

  const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
  const clickCell = (index) => js(`(() => { const el = document.querySelector('.mod-sudoku-cell[data-cell="${index}"]'); if (!el) return false; el.click(); return true; })()`);
  const clickDigit = (digit) => js(`(() => { const el = document.querySelector('.mod-sudoku-key[data-digit="${digit}"]'); if (!el || el.disabled) return false; el.click(); return true; })()`);

  await t.setViewport(390, 844, { mobile: true });
  await t.goto('portals', 350);
  await js('localStorage.clear()');
  await mountSudoku();
  await scrollModuleTop(72);
  const layout390 = await measureLayout();
  const oneScreen390 = layout390.root.top >= layout390.navBottom - 2 && layout390.root.bottom <= layout390.vh + 1;
  check('390×844 手机：模块贴齐吸顶导航下方且整块一屏内，无横向溢出',
    layout390.layoutDisplay === 'flex' && oneScreen390
      && layout390.root.w >= 350 && layout390.root.w <= 370
      && !layout390.overflowX && !layout390.docOverflowX,
    JSON.stringify({ navBottom: layout390.navBottom, root: layout390.root, vh: layout390.vh, overflow: layout390.overflowX })
  );
  check('390×844：模式分段 2 项 + 四档难度 + 5×2 数字键盘（含擦除）+ 4 个操作按钮全部可见',
    layout390.modeButtons.length === 2
      && layout390.modeButtons.every((button) => button.h >= 34 && button.pressed === (button.mode === 'classic' ? 'true' : 'false'))
      && layout390.diffButtons.length === 4
      && layout390.diffButtons.find((button) => button.difficulty === 'medium')?.pressed === 'true'
      && layout390.padColumns === 5 && layout390.padKeys.length === 10
      && layout390.padKeys.every((key) => key.h >= 38 && key.w >= 60)
      && layout390.actions.length === 4
      && layout390.actions.every((button) => button.h >= 38 && button.w >= 76)
      && layout390.actions.map((button) => button.text.replace(/\s+/g, '')).join(',') === '笔记OFF,撤销,提示3/3,暂停'
      && layout390.statusLineDisplay === 'flex'
      && layout390.cellCount === 81
      && Math.abs(layout390.board.w - layout390.board.h) <= 1.5
      && layout390.board.w >= 330
      && layout390.winHidden === true && layout390.pauseHidden === true,
    JSON.stringify({ pad: layout390.padKeys.map((key) => [key.text, key.w, key.h]), actions: layout390.actions.map((a) => [a.text, a.w, a.h]), board: layout390.board })
  );
  await t.shot('sudoku-mobile-390.png');

  let saved = await readSaved();
  check('初始新局：本地已保存唯一解题进度，33 个进阶线索、0 错误、0 提示、选中首个空格',
    Boolean(saved) && saved.mode === 'classic' && saved.difficulty === 'medium'
      && saved.puzzle.length === 81 && saved.solution.length === 81
      && saved.puzzle.split('').filter((value) => value !== '0').length === 33
      && saved.mistakes === 0 && saved.hintsUsed === 0
      && layout390.selectedIndex >= 0 && saved.puzzle[layout390.selectedIndex] === '0',
    JSON.stringify({ mode: saved?.mode, difficulty: saved?.difficulty, givens: saved?.puzzle?.replace(/0/g, '').length, selected: layout390.selectedIndex })
  );

  /* ------------------------------ 填数 / 计错 / 撤销 ------------------------------ */
  const firstEmpty = saved.puzzle.indexOf('0');
  const correctDigit = Number(saved.solution[firstEmpty]);
  await clickCell(firstEmpty);
  await clickDigit(correctDigit);
  await sleep(40);
  let cellState = await js(`(() => { const el = document.querySelector('.mod-sudoku-cell[data-cell="${firstEmpty}"]'); return { text: el.textContent.trim(), cls: el.className, undoDisabled: document.querySelector('[data-action="undo"]').disabled, progress: document.querySelector('[data-bind="progress-short"]').textContent.trim() }; })()`);
  saved = await readSaved();
  check('正确填数：格子变为青色玩家数字，进度 +1，撤销可用，通关前不计错误',
    cellState.text === String(correctDigit)
      && cellState.cls.includes('is-user') && !cellState.cls.includes('is-conflict')
      && cellState.undoDisabled === false
      && cellState.progress === '34/81'
      && saved.grid[firstEmpty] === String(correctDigit) && saved.mistakes === 0,
    JSON.stringify({ cellState, grid: saved.grid[firstEmpty], mistakes: saved.mistakes })
  );

  await click('[data-action="undo"]');
  await sleep(30);
  cellState = await js(`(() => { const el = document.querySelector('.mod-sudoku-cell[data-cell="${firstEmpty}"]'); return { text: el.textContent.trim(), undoDisabled: document.querySelector('[data-action="undo"]').disabled, progress: document.querySelector('[data-bind="progress-short"]').textContent.trim() }; })()`);
  check('撤销：恢复到填数前空格，进度回到 33/81，撤销栈清空后按钮禁用',
    cellState.text === '' && cellState.undoDisabled === true && cellState.progress === '33/81',
    JSON.stringify(cellState)
  );

  const wrongDigit = await js(`(() => {
    const saved = JSON.parse(localStorage.getItem('${STATE_KEY}'));
    const correct = Number(saved.solution[${firstEmpty}]);
    const keys = [...document.querySelectorAll('.mod-sudoku-key[data-digit]')];
    const candidate = keys.find((key) => Number(key.dataset.digit) !== correct && !key.disabled);
    return candidate ? Number(candidate.dataset.digit) : 0;
  })()`);
  await clickCell(firstEmpty);
  await clickDigit(wrongDigit);
  await sleep(40);
  cellState = await js(`(() => { const el = document.querySelector('.mod-sudoku-cell[data-cell="${firstEmpty}"]'); return { text: el.textContent.trim(), cls: el.className, mistakes: document.querySelector('[data-bind="mistakes"]').textContent.trim(), mistakesCount: document.querySelectorAll('[data-bind="mistakes"]').length }; })()`);
  saved = await readSaved();
  check('错误填数：格子红色冲突标记，错误 +1，无“完成”进度增加，错误计数同步到手机与桌面两处',
    wrongDigit > 0 && wrongDigit !== correctDigit
      && cellState.text === String(wrongDigit)
      && cellState.cls.includes('is-conflict') && !cellState.cls.includes('is-user')
      && cellState.mistakes === '1' && cellState.mistakesCount === 2
      && saved.mistakes === 1 && saved.grid[firstEmpty] === String(wrongDigit),
    JSON.stringify({ wrongDigit, correctDigit, cellState })
  );
  await click('[data-action="undo"]');
  await sleep(30);
  saved = await readSaved();
  check('撤销错误填数：棋盘恢复空格但错误次数不可通过撤销抹掉（防止纪录作弊）',
    saved.grid[firstEmpty] === '0' && saved.mistakes === 1,
    JSON.stringify({ grid: saved.grid[firstEmpty], mistakes: saved.mistakes })
  );

  /* ------------------------------ 笔记 / 擦除 ------------------------------ */
  const noteCell = saved.grid.indexOf('0');
  await clickCell(noteCell);
  await click('[data-action="note"]');
  await sleep(30);
  let noteUi = await js(`(() => ({
    pressed: document.querySelector('[data-action="note"]').getAttribute('aria-pressed'),
    label: document.querySelector('[data-action="note"]').textContent.replace(/\\s+/g, ''),
    active: document.querySelector('[data-action="note"]').classList.contains('is-active')
  }))()`);
  const noteDigits = await js(`(() => [...document.querySelectorAll('.mod-sudoku-key[data-digit]')].filter((key) => !key.disabled).slice(0, 2).map((key) => Number(key.dataset.digit)))()`);
  await clickDigit(noteDigits[0]);
  await clickDigit(noteDigits[1]);
  await sleep(30);
  const notesState = await js(`(() => {
    const el = document.querySelector('.mod-sudoku-cell[data-cell="${noteCell}"]');
    return {
      note: el.classList.contains('is-note'),
      texts: [...el.querySelectorAll('.mod-sudoku-notes b')].filter((b) => b.textContent.trim()).map((b) => b.textContent.trim()),
      progress: document.querySelector('[data-bind="progress-short"]').textContent.trim()
    };
  })()`);
  saved = await readSaved();
  check('笔记模式：按钮激活显示 ON，在空格写入两个候选数字，不增加完成格数，保存笔记掩码',
    noteUi.pressed === 'true' && noteUi.label === '笔记ON' && noteUi.active
      && notesState.note === true && notesState.progress === '33/81'
      && noteDigits.length === 2 && notesState.texts.join(',') === noteDigits.slice().sort((a, b) => a - b).join(',')
      && saved.grid[noteCell] === '0' && saved.notes[noteCell] > 0,
    JSON.stringify({ noteUi, noteDigits, notesState, mask: saved.notes[noteCell] })
  );
  await click('[data-action="note"]');
  await click('.mod-sudoku-key--erase');
  await sleep(30);
  const afterErase = await js(`(() => { const el = document.querySelector('.mod-sudoku-cell[data-cell="${noteCell}"]'); return { note: el.classList.contains('is-note'), notes: el.querySelectorAll('.mod-sudoku-notes b').length, pressed: document.querySelector('[data-action="note"]').getAttribute('aria-pressed') }; })()`);
  saved = await readSaved();
  check('擦除与关闭笔记：擦除清除空格笔记，笔记按钮恢复 OFF',
    afterErase.note === false && afterErase.notes === 0 && afterErase.pressed === 'false' && saved.notes[noteCell] === 0,
    JSON.stringify(afterErase)
  );

  /* ------------------------------ 提示 ------------------------------ */
  const hintCell = saved.grid.indexOf('0');
  await clickCell(hintCell);
  await click('[data-action="hint"]');
  await sleep(40);
  saved = await readSaved();
  const hintUi1 = await js(`(() => { const el = document.querySelector('.mod-sudoku-cell[data-cell="${hintCell}"]'); return { text: el.textContent.trim(), cls: el.className, count: document.querySelector('[data-bind="hint-count"]').textContent.trim(), hints: document.querySelector('[data-bind="hints"]').textContent.trim() }; })()`);
  check('提示：在选中空格填入正解并标记为提示色，已用提示 1/3，剩余 2/3',
    hintUi1.text === saved.solution[hintCell] && hintUi1.cls.includes('is-hinted')
      && saved.hintsUsed === 1 && hintUi1.count === '2/3' && hintUi1.hints === '1',
    JSON.stringify({ hintUi1, solution: saved.solution[hintCell] })
  );
  await click('[data-action="hint"]');
  await click('[data-action="hint"]');
  await sleep(40);
  saved = await readSaved();
  const hintMax = await js(`(() => ({
    disabled: document.querySelector('[data-action="hint"]').disabled,
    count: document.querySelector('[data-bind="hint-count"]').textContent.trim(),
    hints: document.querySelector('[data-bind="hints"]').textContent.trim()
  }))()`);
  await click('[data-action="undo"]');
  await sleep(30);
  saved = await readSaved();
  const hintAfterUndo = await js(`(() => ({
    disabled: document.querySelector('[data-action="hint"]').disabled,
    count: document.querySelector('[data-bind="hint-count"]').textContent.trim()
  }))()`);
  check('提示上限：共 3 次，用完按钮禁用且显示 0/3；撤销填格不会返还提示次数',
    hintMax.disabled === true && hintMax.count === '0/3' && hintMax.hints === '3'
      && saved.hintsUsed === 3 && hintAfterUndo.disabled === true && hintAfterUndo.count === '0/3'
      && saved.grid[hintCell] === saved.solution[hintCell],
    JSON.stringify({ hintMax, hintAfterUndo, savedHints: saved.hintsUsed })
  );

  /* ------------------------------ 暂停 / 继续 / 计时 ------------------------------ */
  await click('[data-action="pause"]');
  await sleep(60);
  const pausedUi = await js(`(() => {
    const overlay = document.querySelector('[data-pause-overlay]');
    const timeBefore = document.querySelector('.mod-sudoku-status-line [data-bind="time"]').textContent.trim();
    return {
      hidden: overlay.hidden,
      overlayText: overlay.textContent.replace(/\\s+/g, ' ').trim(),
      tag: document.querySelector('[data-bind="status-tag"]').textContent.trim(),
      pauseLabel: document.querySelector('[data-bind="pause-label"]').textContent.trim(),
      digitDisabled: document.querySelector('.mod-sudoku-key[data-digit]').disabled,
      timeBefore
    };
  })()`);
  await sleep(1250);
  const pausedTime = await js(`document.querySelector('.mod-sudoku-status-line [data-bind="time"]').textContent.trim()`);
  check('暂停：棋盘遮罩显示、计时冻结、状态标签变 PAUSED、数字键禁用、按钮文案变继续',
    pausedUi.hidden === false && pausedUi.tag === 'PAUSED' && pausedUi.pauseLabel === '继续'
      && pausedUi.digitDisabled === true && pausedUi.overlayText.includes('本局已暂停')
      && pausedTime === pausedUi.timeBefore,
    JSON.stringify({ pausedUi, pausedTime })
  );
  await click('[data-action="resume"]');
  await sleep(1300);
  const resumedUi = await js(`(() => ({
    hidden: document.querySelector('[data-pause-overlay]').hidden,
    pauseLabel: document.querySelector('[data-bind="pause-label"]').textContent.trim(),
    time: document.querySelector('.mod-sudoku-status-line [data-bind="time"]').textContent.trim(),
    digitDisabled: document.querySelector('.mod-sudoku-key[data-digit]').disabled
  }))()`);
  check('继续对局：遮罩关闭、计时重新流动（1.3 秒后时间前进）、数字键恢复可用',
    resumedUi.hidden === true && resumedUi.pauseLabel === '暂停' && resumedUi.digitDisabled === false
      && resumedUi.time !== pausedTime,
    JSON.stringify({ pausedTime, resumedUi })
  );

  /* ------------------------------ 本地保存与恢复 ------------------------------ */
  const beforeLeave = await readSaved();
  await t.goto('arcade', 350);
  await waitFor(`document.querySelectorAll('#game-list .module-card').length === 8`, 6000);
  await mountSudoku('game/sudoku', 700);
  await sleep(200);
  const afterReturn = await readSaved();
  const restoredUi = await js(`(() => ({
    cells: document.querySelectorAll('.mod-sudoku-cell').length,
    hinted: document.querySelectorAll('.mod-sudoku-cell.is-hinted').length,
    mistakes: document.querySelector('[data-bind="mistakes"]').textContent.trim(),
    hints: document.querySelector('[data-bind="hint-count"]').textContent.trim(),
    mode: [...document.querySelectorAll('.mod-sudoku-root [data-mode]')].find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.mode,
    difficulty: [...document.querySelectorAll('.mod-sudoku-root [data-difficulty]')].find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.difficulty
  }))()`);
  check('往返恢复：离开路由保存进度，重新进入游戏恢复棋盘、错误次数、已用提示、模式与难度、计时继续累计',
    afterReturn.grid === beforeLeave.grid
      && afterReturn.mode === 'classic' && afterReturn.difficulty === 'medium'
      && afterReturn.mistakes === beforeLeave.mistakes && afterReturn.hintsUsed === 3
      && afterReturn.elapsedMs >= beforeLeave.elapsedMs
      && restoredUi.cells === 81 && restoredUi.hinted >= 2
      && restoredUi.mistakes === '1' && restoredUi.hints === '0/3'
      && restoredUi.mode === 'classic' && restoredUi.difficulty === 'medium',
    JSON.stringify({ before: { elapsed: beforeLeave.elapsedMs, grid: beforeLeave.grid }, after: { elapsed: afterReturn.elapsedMs, grid: afterReturn.grid }, restoredUi })
  );

  /* ------------------------------ 模式 / 难度切换确认 ------------------------------ */
  const gridBeforeMode = (await readSaved()).grid;
  await click('[data-mode="diagonal"]');
  await sleep(80);
  const dialogOpen = await js(`(() => { const d = document.querySelector('[data-confirm-dialog]'); return { open: d.open, title: d.querySelector('[data-dialog-title]').textContent.trim(), copy: d.querySelector('[data-dialog-copy]').textContent.trim(), paused: document.querySelector('[data-pause-overlay]').hidden === false }; })()`);
  await click('[data-dialog-cancel]');
  await sleep(120);
  let switchState = await js(`(() => ({
    open: document.querySelector('[data-confirm-dialog]').open,
    mode: [...document.querySelectorAll('.mod-sudoku-root [data-mode]')].find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.mode,
    pauseHidden: document.querySelector('[data-pause-overlay]').hidden,
    grid: JSON.parse(localStorage.getItem('${STATE_KEY}')).grid
  }))()`);
  check('有进度时切模式：先弹确认并暂挂计时，取消后仍保留经典模式与当前棋盘进度',
    dialogOpen.open === true && dialogOpen.title === '切换模式会重开新题' && dialogOpen.copy.includes('当前进度会清空')
      && dialogOpen.paused === true
      && switchState.open === false && switchState.mode === 'classic'
      && switchState.pauseHidden === true && switchState.grid === gridBeforeMode,
    JSON.stringify({ dialogOpen, switchState })
  );

  await click('[data-mode="diagonal"]');
  await sleep(80);
  await click('[data-dialog-confirm]');
  await waitFor(`JSON.parse(localStorage.getItem('${STATE_KEY}') || 'null')?.mode === 'diagonal'`, 3000);
  await sleep(120);
  const diagonalUi = await js(`(() => ({
    dialogOpen: document.querySelector('[data-confirm-dialog]').open,
    modePressed: [...document.querySelectorAll('.mod-sudoku-root [data-mode]')].map((b) => [b.dataset.mode, b.getAttribute('aria-pressed')]),
    diagonalCells: document.querySelectorAll('.mod-sudoku-cell.is-diagonal').length,
    mistakes: document.querySelector('[data-bind="mistakes"]').textContent.trim(),
    progress: document.querySelector('[data-bind="progress-short"]').textContent.trim(),
    pauseHidden: document.querySelector('[data-pause-overlay]').hidden,
    saved: JSON.parse(localStorage.getItem('${STATE_KEY}') || 'null')
  }))()`);
  check('确认切换异变对角线：生成新题、17 个对角线格高亮、错误/提示/进度清零、保存 mode=diagonal',
    diagonalUi.dialogOpen === false
      && diagonalUi.modePressed[0][1] === 'false' && diagonalUi.modePressed[1][1] === 'true'
      && diagonalUi.diagonalCells === 17
      && diagonalUi.mistakes === '0' && diagonalUi.saved.hintsUsed === 0
      && diagonalUi.progress.endsWith('/81')
      && Number(diagonalUi.progress.split('/')[0]) >= 24
      && diagonalUi.pauseHidden === true && diagonalUi.saved.mode === 'diagonal'
      && diagonalUi.saved.puzzle === diagonalUi.saved.grid
      && countSolutions(diagonalUi.saved.puzzle, { diagonal: true, limit: 2 }) === 1,
    JSON.stringify({ modePressed: diagonalUi.modePressed, diagonalCells: diagonalUi.diagonalCells, progress: diagonalUi.progress, hints: diagonalUi.saved.hintsUsed })
  );

  // 无进度时切难度：立即生效，不弹确认。
  const puzzleBeforeDiff = diagonalUi.saved.puzzle;
  await click('[data-difficulty="expert"]');
  await waitFor(`JSON.parse(localStorage.getItem('${STATE_KEY}') || 'null')?.difficulty === 'expert'`, 3000);
  await sleep(80);
  saved = await readSaved();
  const diffUi = await js(`(() => ({
    dialogOpen: document.querySelector('[data-confirm-dialog]').open,
    difficulty: [...document.querySelectorAll('.mod-sudoku-root [data-difficulty]')].find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.difficulty,
    mode: [...document.querySelectorAll('.mod-sudoku-root [data-mode]')].find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.mode
  }))()`);
  const expertClues = saved.puzzle.split('').filter((value) => value !== '0').length;
  check('无进度切专家难度：不弹确认立即生成对角线专家题（线索 25–29），保持 diagonal 模式',
    diffUi.dialogOpen === false && diffUi.difficulty === 'expert' && diffUi.mode === 'diagonal'
      && saved.difficulty === 'expert' && saved.mode === 'diagonal'
      && saved.puzzle !== puzzleBeforeDiff
      && expertClues >= DIFFICULTY_META.expert.clues && expertClues <= DIFFICULTY_META.expert.clues + 4
      && countSolutions(saved.puzzle, { diagonal: true, limit: 2 }) === 1,
    JSON.stringify({ diffUi, expertClues, changed: saved.puzzle !== puzzleBeforeDiff })
  );

  // 有进度时切难度：确认后重开，取消保留进度。
  const expertEmpty = saved.puzzle.indexOf('0');
  await clickCell(expertEmpty);
  await clickDigit(Number(saved.solution[expertEmpty]));
  await sleep(40);
  saved = await readSaved();
  const gridAfterMove = saved.grid;
  await click('[data-difficulty="hard"]');
  await sleep(70);
  const diffDialog = await js(`(() => { const d = document.querySelector('[data-confirm-dialog]'); return { open: d.open, title: d.querySelector('[data-dialog-title]').textContent.trim() }; })()`);
  await click('[data-dialog-confirm]');
  await waitFor(`JSON.parse(localStorage.getItem('${STATE_KEY}') || 'null')?.difficulty === 'hard'`, 3000);
  await sleep(100);
  saved = await readSaved();
  const hardClues = saved.puzzle.split('').filter((value) => value !== '0').length;
  check('有进度切困难：弹确认，确认后生成新题且线索 28–32，对角线模式保留',
    diffDialog.open === true && diffDialog.title === '切换难度会重开新题'
      && saved.difficulty === 'hard' && saved.mode === 'diagonal'
      && saved.grid === saved.puzzle && saved.grid !== gridAfterMove
      && hardClues >= DIFFICULTY_META.hard.clues && hardClues <= DIFFICULTY_META.hard.clues + 4,
    JSON.stringify({ diffDialog, hardClues, changed: saved.grid !== gridAfterMove, mode: saved.mode })
  );

  /* ------------------------------ 音效开关持久化 ------------------------------ */
  const beforeSound = await readRecords();
  await click('[data-action="sound"]');
  await sleep(40);
  const soundOff = await js(`(() => ({ pressed: document.querySelector('[data-action="sound"]').getAttribute('aria-pressed'), label: document.querySelector('[data-bind="sound-label"]').textContent.trim() }))()`);
  const recordsOff = await readRecords();
  await click('[data-action="sound"]');
  await sleep(40);
  const recordsOn = await readRecords();
  check('音效开关：点击静音后 aria-pressed=false / 文案“音效 关”，写入记录；再次点击恢复',
    beforeSound.sound === true && soundOff.pressed === 'false' && soundOff.label === '音效 关'
      && recordsOff.sound === false && recordsOn.sound === true,
    JSON.stringify({ beforeSound: beforeSound.sound, soundOff, off: recordsOff.sound, on: recordsOn.sound })
  );

  /* ========================================================================
     4. 手机 380×682 / 320×568 适配
     ======================================================================== */
  await t.setViewport(380, 682, { mobile: true });
  await mountSudoku('game/sudoku', 650);
  await scrollModuleTop(70);
  const layout380 = await measureLayout();
  // 机柜化后 380×682 采用「定义 A」：主舞台（棋盘）+ 数字键盘 + 操作键同屏，
  // 模式/难度拨片允许折到下方滚动查看；390×844 仍保持整块外壳一屏。
  check('380×682 小米 17 视口：棋盘 + 5×2 键盘 + 4 操作按钮同屏不溢出（模式条可下滚）',
    layout380.layoutDisplay === 'flex'
      && layout380.root.top >= layout380.navBottom - 2
      && layout380.board.bottom <= layout380.vh + 1
      && layout380.actionsBottom <= layout380.vh + 1
      && layout380.padColumns === 5 && layout380.actions.length === 4
      && layout380.padKeys.every((key) => key.h >= 36 && key.w >= 60)
      && layout380.actions.every((button) => button.h >= 36 && button.w >= 76)
      && !layout380.overflowX && !layout380.docOverflowX,
    JSON.stringify({ navBottom: layout380.navBottom, root: layout380.root, vh: layout380.vh, board: layout380.board, actionsBottom: layout380.actionsBottom, keys: layout380.padKeys.map((k) => [k.w, k.h]), actions: layout380.actions.map((a) => [a.w, a.h]) })
  );
  await t.shot('sudoku-mobile-380.png');

  await t.setViewport(320, 568, { mobile: true });
  await mountSudoku('game/sudoku', 650);
  const layout320 = await measureLayout();
  check('320×568 窄屏：无横向溢出、棋盘仍为正方形、键盘与操作按钮收窄但不越界',
    !layout320.overflowX && !layout320.docOverflowX
      && layout320.cellCount === 81
      && Math.abs(layout320.board.w - layout320.board.h) <= 1.5
      && layout320.padColumns === 5 && layout320.actions.length === 4
      && layout320.padKeys.every((key) => key.left >= -1 && key.right <= layout320.vw + 1)
      && layout320.actions.every((button) => button.left >= -1 && button.right <= layout320.vw + 1),
    JSON.stringify({ board: layout320.board, root: layout320.root, actions: layout320.actions.map((a) => [a.left, a.right]), vw: layout320.vw })
  );
  await t.shot('sudoku-mobile-320.png');

  /* ========================================================================
     5. 桌面 1280×900：双栏布局、7 款切换器与键盘操作
     ======================================================================== */
  await t.setViewport(1280, 900, { mobile: false });
  await t.goto('portals', 350);
  await js('localStorage.clear()');
  await mountSudoku('game/sudoku', 800);
  const desktop = await js(`(() => {
    const root = document.querySelector('.mod-sudoku-root');
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
    const visible = (el) => el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    const boardCard = root.querySelector('.mod-sudoku-board-card');
    const control = root.querySelector('.mod-sudoku-control');
    const status = root.querySelector('.mod-sudoku-status');
    const input = root.querySelector('.mod-sudoku-input');
    const actions = [...root.querySelectorAll('.mod-sudoku-actions .mod-sudoku-action')].filter(visible);
    const pad = root.querySelector('.mod-sudoku-pad');
    const switcher = [...root.closest('.detail-shell').querySelectorAll('.detail-game-switch__item[data-game-switch]')];
    return {
      layoutDisplay: getComputedStyle(root.querySelector('.mod-sudoku-layout')).display,
      layoutColumns: getComputedStyle(root.querySelector('.mod-sudoku-layout')).gridTemplateColumns,
      boardCard: rect(boardCard), control: rect(control), status: rect(status), input: rect(input),
      board: rect(root.querySelector('.mod-sudoku-board')),
      padColumns: getComputedStyle(pad).gridTemplateColumns.split(' ').length,
      actions: actions.map((a) => ({ text: a.textContent.replace(/\\s+/g, ''), w: +a.getBoundingClientRect().width.toFixed(1), h: +a.getBoundingClientRect().height.toFixed(1) })),
      tipDisplay: getComputedStyle(root.querySelector('.mod-sudoku-tip')).display,
      statsDisplay: getComputedStyle(root.querySelector('.mod-sudoku-stats-grid')).display,
      statusLineDisplay: getComputedStyle(root.querySelector('.mod-sudoku-status-line')).display,
      switchLabels: switcher.map((el) => el.textContent.replace(/\\s+/g, ' ').trim()),
      switchCount: switcher.length,
      overflowX: root.scrollWidth > root.clientWidth + 1,
      docOverflowX: document.documentElement.scrollWidth > innerWidth + 1
    };
  })()`);
  check('1280 桌面：左棋盘 560px + 右栏三卡双栏布局，5 个操作按钮（含擦除）、3×3 键盘、快捷键提示可见',
    desktop.layoutDisplay === 'grid'
      && desktop.layoutColumns.startsWith('560px')
      && Math.abs(desktop.boardCard.w - 560) <= 1
      && desktop.control.left > desktop.boardCard.right + 10
      && desktop.status.left > desktop.boardCard.right + 10
      && desktop.input.left > desktop.boardCard.right + 10
      && desktop.status.top > desktop.control.bottom - 1
      && desktop.input.top > desktop.status.bottom - 1
      && desktop.padColumns === 3
      && desktop.actions.length === 5 && desktop.actions[0].text === '擦除'
      && desktop.actions.every((a) => a.h >= 36)
      && desktop.tipDisplay === 'flex' && desktop.statsDisplay === 'grid' && desktop.statusLineDisplay === 'none'
      && desktop.board.w >= 500 && desktop.board.h >= 500
      && !desktop.overflowX && !desktop.docOverflowX,
    JSON.stringify(desktop)
  );
  check('桌面游戏切换条完整收录全部游戏并包含霓虹数独当前项',
    desktop.switchCount === GAMES.length
      && desktop.switchLabels.some((label) => label.includes('霓虹数独') && label.includes('当前'))
      && desktop.switchLabels.some((label) => label.includes('神经反应实验室')),
    JSON.stringify({ count: desktop.switchCount, labels: desktop.switchLabels })
  );
  await scrollModuleTop(76);
  await sleep(120);
  await t.shot('sudoku-desktop-1280.png');

  // 键盘：方向键移动选区、数字填数、N 切换笔记、Z 撤销
  saved = await readSaved();
  const kEmpty = saved.puzzle.indexOf('0');
  const kCorrect = Number(saved.solution[kEmpty]);
  await clickCell(kEmpty);
  const sendKey = async (key, code, keyCode) => {
    await t.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
    await t.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
  };
  await sendKey('ArrowRight', 'ArrowRight', 39);
  await sleep(30);
  const selectedAfterArrow = await js(`[...document.querySelectorAll('.mod-sudoku-cell')].findIndex((cell) => cell.classList.contains('is-selected'))`);
  await clickCell(kEmpty);
  await sendKey('n', 'KeyN', 78);
  await sleep(30);
  const notePressedByKey = await js(`document.querySelector('[data-action="note"]').getAttribute('aria-pressed')`);
  await sendKey('n', 'KeyN', 78);
  await sendKey(String(kCorrect), 'Digit' + kCorrect, 48 + kCorrect);
  await sleep(40);
  const kbCell = await js(`(() => { const el = document.querySelector('.mod-sudoku-cell[data-cell="${kEmpty}"]'); return { text: el.textContent.trim(), cls: el.className }; })()`);
  await sendKey('z', 'KeyZ', 90);
  await sleep(40);
  const kbAfterUndo = await js(`document.querySelector('.mod-sudoku-cell[data-cell="${kEmpty}"]').textContent.trim()`);
  check('桌面键盘：方向键移动选区、N 切换笔记开关、数字键填入正确数字、Z 撤销回空格',
    selectedAfterArrow === kEmpty + 1
      && notePressedByKey === 'true'
      && kbCell.text === String(kCorrect) && kbCell.cls.includes('is-user')
      && kbAfterUndo === '',
    JSON.stringify({ kEmpty, selectedAfterArrow, notePressedByKey, kbCell, kbAfterUndo })
  );

  /* ========================================================================
     6. 完整通关流程与记录
     ======================================================================== */
  await t.setViewport(390, 844, { mobile: true });
  await t.goto('portals', 350);
  await js('localStorage.clear()');
  await mountSudoku('game/sudoku', 700);
  await scrollModuleTop(72);
  await sleep(1100);
  const winStart = await readSaved();
  const solveResult = await js(`(() => {
    const saved = JSON.parse(localStorage.getItem('${STATE_KEY}'));
    const sol = saved.solution;
    let moves = 0;
    let failed = null;
    for (let i = 0; i < 81; i += 1) {
      if (saved.puzzle[i] !== '0') continue;
      const cell = document.querySelector('.mod-sudoku-cell[data-cell="' + i + '"]');
      const key = document.querySelector('.mod-sudoku-key[data-digit="' + sol[i] + '"]');
      if (!cell || !key) { failed = { i, reason: 'missing', sol: sol[i] }; break; }
      cell.click();
      if (key.disabled) { failed = { i, reason: 'digit disabled', sol: sol[i] }; break; }
      key.click();
      moves += 1;
    }
    const overlay = document.querySelector('[data-win-overlay]');
    return {
      moves, failed,
      overlayHidden: overlay.hidden,
      title: overlay.querySelector('[data-win-title]')?.textContent.trim(),
      kicker: overlay.querySelector('[data-win-kicker]')?.textContent.trim(),
      copy: overlay.querySelector('[data-win-copy]')?.textContent.trim(),
      time: overlay.querySelector('[data-win-time]')?.textContent.trim(),
      mistakes: overlay.querySelector('[data-win-mistakes]')?.textContent.trim(),
      hints: overlay.querySelector('[data-win-hints]')?.textContent.trim(),
      best: overlay.querySelector('[data-win-best]')?.textContent.trim(),
      buttons: [...overlay.querySelectorAll('.mod-sudoku-btn')].map((b) => b.textContent.trim()),
      pauseDisabled: document.querySelector('[data-action="pause"]').disabled,
      undoDisabled: document.querySelector('[data-action="undo"]').disabled,
      hintDisabled: document.querySelector('[data-action="hint"]').disabled,
      digitDisabled: document.querySelector('.mod-sudoku-key[data-digit]').disabled,
      saved: JSON.parse(localStorage.getItem('${STATE_KEY}') || 'null'),
      records: JSON.parse(localStorage.getItem('${RECORDS_KEY}') || 'null'),
      bestTexts: [...document.querySelectorAll('[data-bind="best"]')].map((el) => el.textContent.trim())
    };
  })()`);
  const winRecord = solveResult.records?.best?.['classic:medium'];
  check('完整通关：依次填满后弹出结算面板（81 格归位、新纪录、用时/错误/提示/最佳、再来一局/查看棋盘）',
    solveResult.failed === null
      && solveResult.moves === 81 - winStart.puzzle.split('').filter((v) => v !== '0').length
      && solveResult.overlayHidden === false
      && solveResult.kicker.includes('NEW RECORD')
      && solveResult.title.includes('逻辑闭合') && solveResult.copy.includes('经典模式') && solveResult.copy.includes('进阶')
      && solveResult.mistakes === '0' && solveResult.hints === '0'
      && solveResult.buttons.join(',') === '再来一局,查看棋盘'
      && solveResult.bestTexts.every((text) => text !== '—')
      && solveResult.saved.status === 'won'
      && winRecord && winRecord.plays === 1 && winRecord.bestMs >= 1000 && winRecord.bestMistakes === 0,
    JSON.stringify({ ...solveResult, savedStatus: solveResult.saved?.status, winRecord })
  );
  await t.shot('sudoku-win-390.png');

  await click('[data-action="win-view"]');
  await sleep(80);
  const afterView = await js(`(() => ({
    overlayHidden: document.querySelector('[data-win-overlay]').hidden,
    filled: [...document.querySelectorAll('.mod-sudoku-cell')].filter((cell) => cell.textContent.trim()).length,
    winCells: document.querySelectorAll('.mod-sudoku-cell.is-won').length
  }))()`);
  await click('[data-action="new-game"]');
  await waitFor(`JSON.parse(localStorage.getItem('${STATE_KEY}') || 'null')?.status === 'playing'`, 3000);
  await sleep(120);
  const afterNew = await js(`(() => {
    const saved = JSON.parse(localStorage.getItem('${STATE_KEY}'));
    return {
      overlayHidden: document.querySelector('[data-win-overlay]').hidden,
      gridIsPuzzle: saved.grid === saved.puzzle,
      mode: saved.mode, difficulty: saved.difficulty,
      mistakes: document.querySelector('[data-bind="mistakes"]').textContent.trim(),
      progress: document.querySelector('[data-bind="progress-short"]').textContent.trim(),
      best: [...document.querySelectorAll('[data-bind="best"]')].map((el) => el.textContent.trim())
    };
  })()`);
  check('通关后查看棋盘 / 新局：查看棋盘关闭结算保留满盘；已通关时点新局无需确认，生成同模式难度全新题且纪录保留',
    afterView.overlayHidden === true && afterView.filled === 81 && afterView.winCells === 0
      && afterNew.overlayHidden === true && afterNew.gridIsPuzzle === true
      && afterNew.mode === 'classic' && afterNew.difficulty === 'medium'
      && afterNew.mistakes === '0'
      && Number(afterNew.progress.split('/')[0]) === 33
      && afterNew.best.every((text) => text !== '—'),
    JSON.stringify({ afterView, afterNew })
  );

  /* ========================================================================
     7. 减弱动效与运行期零报错
     ======================================================================== */
  await t.setReducedMotion(true);
  await mountSudoku('game/sudoku', 650);
  const reduced = await js(`(() => {
    const root = document.querySelector('.mod-sudoku-root');
    const style = getComputedStyle(root.querySelector('.mod-sudoku-seg-btn[aria-pressed="true"]'));
    const cell = root.querySelector('.mod-sudoku-cell');
    return { transition: style.transitionDuration, cellTransition: getComputedStyle(cell).transitionDuration, cells: root.querySelectorAll('.mod-sudoku-cell').length };
  })()`);
  await t.setReducedMotion(false);
  check('减弱动效：动效过渡压缩到几乎瞬间，棋盘仍正常渲染 81 格', reduced.cells === 81
    && parseFloat(reduced.transition) <= 0.001 && parseFloat(reduced.cellTransition) <= 0.001,
    JSON.stringify(reduced));

  check('运行期无 JS 异常与 console 错误', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors.slice(0, 6)));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);