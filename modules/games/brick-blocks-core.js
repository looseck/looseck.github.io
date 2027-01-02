/* 砖块方块 BRICK_BLOCKS.EXE — 纯逻辑核心（无 DOM，可在 Node 与浏览器复用）
 * 经典 CLASSIC：10×20、7-bag、基础 ±1 墙踢、无 Hold、无幽灵、400ms 锁定延迟；
 * 异变 OVERCLOCK：完整 SRS 墙踢、500ms 锁定延迟最多 15 次重置、Hold、幽灵、
 * OVERCLOCK 能量槽（100 满进入 8 秒 OVERDRIVE 得分 ×2）与每 8 行一次故障行入侵。
 */

export const COLS = 10;
export const ROWS = 20;
export const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
export const COLORS = Object.freeze({
  I: '#00F5D4',
  O: '#FFCC33',
  T: '#A855F7',
  S: '#7DFF9B',
  Z: '#FF3366',
  J: '#4D8DFF',
  L: '#FF8A3D',
  G: '#7A8699'
});
export const LOCK_DELAY = Object.freeze({ classic: 400, overclock: 500 });
export const LOCK_RESET_LIMIT = 15;
export const GARBAGE_WARNING_MS = 1200;
export const OVERDRIVE_MS = 8000;
export const GARBAGE_EVERY_LINES = 8;
export const ENERGY_GAIN = Object.freeze([0, 8, 20, 36, 60]);
export const LINE_POINTS = Object.freeze([0, 100, 300, 500, 800]);

const BASE = {
  I: { size: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  O: { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  T: { size: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  S: { size: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  Z: { size: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  J: { size: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  L: { size: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] }
};

function rotateCW(cells, size) {
  return cells
    .map(([x, y]) => [size - 1 - y, x])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

/** 每个方块的 4 个旋转态（局部格坐标，屏幕坐标 y 向下） */
export const SHAPES = Object.freeze(Object.fromEntries(
  TYPES.map((type) => {
    const base = BASE[type];
    const states = [base.cells];
    for (let i = 1; i < 4; i++) states.push(rotateCW(states[i - 1], base.size));
    return [type, { size: base.size, states }];
  })
));

// SRS 墙踢表（已把标准表里的 y 向上换算为屏幕 y 向下）
const KICKS_JLSTZ = Object.freeze({
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]]
});
const KICKS_I = Object.freeze({
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]]
});
const CLASSIC_KICKS = Object.freeze([[0, 0], [-1, 0], [1, 0]]);

export function emptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

export function dropInterval(level) {
  return Math.max(90, Math.round(800 * Math.pow(0.82, Math.max(0, level - 1))));
}

export function emit(game, type, data = {}) {
  game.events.push({ type, ...data });
}

export function drainEvents(game) {
  const list = game.events;
  game.events = [];
  return list;
}

function shuffleBag(rng) {
  const bag = TYPES.slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.min(bag.length - 1, Math.floor(rng() * (i + 1)));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

function fillQueue(game) {
  while (game.queue.length < 7) {
    if (!game.bag.length) game.bag = shuffleBag(game.rng);
    game.queue.push(game.bag.pop());
  }
}

export function getCells(piece) {
  if (!piece) return [];
  const shape = SHAPES[piece.type];
  return shape.states[piece.rot % 4].map(([x, y]) => [piece.x + x, piece.y + y]);
}

export function collides(board, piece) {
  const shape = SHAPES[piece.type];
  if (!shape) return true;
  const cells = shape.states[piece.rot % 4];
  for (const [cx, cy] of cells) {
    const x = piece.x + cx;
    const y = piece.y + cy;
    if (x < 0 || x >= COLS || y >= ROWS) return true;
    if (y >= 0 && board[y][x]) return true;
  }
  return false;
}

function spawnPoint(type) {
  const size = SHAPES[type].size;
  if (type === 'O') return { x: 4, y: 0 };
  if (type === 'I') return { x: 3, y: -1 };
  return { x: 3, y: -1 };
}

function spawnFromType(game, type) {
  const pt = spawnPoint(type);
  const piece = { type, rot: 0, x: pt.x, y: pt.y };
  game.active = piece;
  game.grounded = false;
  game.lockTimer = 0;
  game.lockResets = 0;
  game.dropAcc = 0;
  if (collides(game.board, piece)) {
    game.active = null;
    game.status = 'over';
    emit(game, 'gameover', { reason: 'blockout' });
    return false;
  }
  return true;
}

function spawnNext(game) {
  fillQueue(game);
  const type = game.queue.shift();
  fillQueue(game);
  return spawnFromType(game, type);
}

export function createGame(mode = 'classic', rng = Math.random) {
  const normalizedMode = mode === 'overclock' ? 'overclock' : 'classic';
  const game = {
    mode: normalizedMode,
    isVariant: normalizedMode === 'overclock',
    rng,
    board: emptyBoard(),
    active: null,
    queue: [],
    bag: [],
    hold: null,
    holdUsed: false,
    score: 0,
    lines: 0,
    level: 1,
    combo: -1,
    energy: 0,
    overdriveActive: false,
    overdriveRemaining: 0,
    nextGarbageAt: GARBAGE_EVERY_LINES,
    warning: null,
    garbageRows: 0,
    status: 'active',
    dropAcc: 0,
    lockTimer: 0,
    lockResets: 0,
    grounded: false,
    events: [],
    stats: {
      pieces: 0,
      clears: [0, 0, 0, 0, 0],
      tetrises: 0,
      maxCombo: 0,
      overdrives: 0,
      hardDrops: 0,
      holds: 0,
      garbageRows: 0,
      garbageCleared: 0
    }
  };
  fillQueue(game);
  spawnNext(game);
  return game;
}

export function resetStats(game) {
  game.score = 0;
  game.lines = 0;
  game.level = 1;
  game.combo = -1;
  game.energy = 0;
  game.overdriveActive = false;
  game.overdriveRemaining = 0;
  game.nextGarbageAt = GARBAGE_EVERY_LINES;
  game.warning = null;
  game.garbageRows = 0;
  game.stats = {
    pieces: 0, clears: [0, 0, 0, 0, 0], tetrises: 0, maxCombo: 0,
    overdrives: 0, hardDrops: 0, holds: 0, garbageRows: 0, garbageCleared: 0
  };
}

function startOverdrive(game) {
  game.energy = 0;
  game.overdriveActive = true;
  game.overdriveRemaining = OVERDRIVE_MS;
  game.stats.overdrives += 1;
  emit(game, 'overdrive:start', { duration: OVERDRIVE_MS });
}

function scoreClear(game, count, garbageCleared = 0) {
  if (count <= 0) {
    game.combo = -1;
    return null;
  }
  const levelBefore = game.level;
  game.combo += 1;
  if (game.isVariant) game.stats.maxCombo = Math.max(game.stats.maxCombo, Math.max(0, game.combo));
  const base = LINE_POINTS[count] || 0;
  const comboMult = game.isVariant ? Math.min(2, 1 + Math.max(0, game.combo) * 0.2) : 1;
  const odMult = game.overdriveActive ? 2 : 1;
  const garbageBonus = game.isVariant ? garbageCleared * 50 * levelBefore : 0;
  const points = Math.round((base * levelBefore * comboMult + garbageBonus) * odMult);
  game.score += points;
  game.lines += count;
  const newLevel = Math.floor(game.lines / 10) + 1;
  if (newLevel > levelBefore) {
    game.level = newLevel;
    emit(game, 'levelup', { level: newLevel });
  }
  if (count >= 1 && count <= 4) game.stats.clears[count] += 1;
  if (count === 4) game.stats.tetrises += 1;
  if (garbageCleared > 0) {
    game.stats.garbageCleared += garbageCleared;
    game.garbageRows = Math.max(0, game.garbageRows - garbageCleared);
  }

  if (game.isVariant) {
    if (!game.overdriveActive) {
      const gain = ENERGY_GAIN[Math.min(4, count)] || 0;
      game.energy = Math.min(100, game.energy + gain);
      if (game.energy >= 100) startOverdrive(game);
    }
    if (game.lines >= game.nextGarbageAt && !game.warning) {
      game.nextGarbageAt = (Math.floor(game.lines / GARBAGE_EVERY_LINES) + 1) * GARBAGE_EVERY_LINES;
      const gap = Math.max(0, Math.min(COLS - 1, Math.floor(game.rng() * COLS)));
      game.warning = { remaining: GARBAGE_WARNING_MS, gap };
      emit(game, 'warning', { gap, remaining: GARBAGE_WARNING_MS });
    }
  }
  return { points, base, comboMult, odMult, garbageBonus };
}

function resetLockAfterAction(game) {
  if (!game.active) return;
  if (canMoveDown(game)) return;
  if (game.isVariant) {
    if (game.lockResets >= LOCK_RESET_LIMIT) return;
    game.lockResets += 1;
  }
  game.lockTimer = 0;
}

export function canMoveDown(game) {
  if (!game.active) return false;
  return !collides(game.board, { ...game.active, y: game.active.y + 1 });
}

export function ghostY(game) {
  if (!game.active) return 0;
  let y = game.active.y;
  while (!collides(game.board, { ...game.active, y: y + 1 })) y += 1;
  return y;
}

export function moveHorizontal(game, dx) {
  if (game.status !== 'active' || !game.active || !dx) return false;
  const next = { ...game.active, x: game.active.x + dx };
  if (collides(game.board, next)) return false;
  game.active = next;
  resetLockAfterAction(game);
  emit(game, 'move', { dx });
  return true;
}

export function rotate(game) {
  if (game.status !== 'active' || !game.active) return false;
  const piece = game.active;
  if (piece.type === 'O') return false;
  const from = piece.rot % 4;
  const to = (from + 1) % 4;
  let kicks;
  if (game.isVariant) {
    const table = piece.type === 'I' ? KICKS_I : KICKS_JLSTZ;
    kicks = table[`${from}>${to}`] || [[0, 0]];
  } else {
    kicks = CLASSIC_KICKS;
  }
  for (const [dx, dy] of kicks) {
    const next = { ...piece, rot: to, x: piece.x + dx, y: piece.y + dy };
    if (!collides(game.board, next)) {
      game.active = next;
      resetLockAfterAction(game);
      emit(game, 'rotate', { kick: [dx, dy] });
      return true;
    }
  }
  return false;
}

export function softStep(game) {
  if (game.status !== 'active' || !game.active) return false;
  if (!canMoveDown(game)) return false;
  game.active = { ...game.active, y: game.active.y + 1 };
  game.score += 1;
  game.lockTimer = 0;
  game.lockResets = 0;
  game.grounded = false;
  return true;
}

export function hardDrop(game) {
  if (game.status !== 'active' || !game.active) return 0;
  let dist = 0;
  while (canMoveDown(game)) {
    game.active = { ...game.active, y: game.active.y + 1 };
    dist += 1;
  }
  if (dist > 0) {
    game.score += dist * 2;
    game.stats.hardDrops += 1;
  }
  const landedCells = getCells(game.active).filter(([x, y]) => y >= 0);
  emit(game, 'harddrop', { distance: dist, cells: landedCells, type: game.active.type });
  lockPiece(game, { hard: true });
  return dist;
}

function clearFullRows(game) {
  const fullRows = [];
  for (let y = 0; y < ROWS; y++) {
    if (game.board[y].every((cell) => cell !== null)) fullRows.push(y);
  }
  if (!fullRows.length) return { count: 0, fullRows: [], garbageCleared: 0 };
  let garbageCleared = 0;
  for (const y of fullRows) {
    if (game.board[y].some((cell) => cell === 'G')) garbageCleared += 1;
  }
  for (let i = fullRows.length - 1; i >= 0; i--) {
    game.board.splice(fullRows[i], 1);
    game.board.unshift(Array(COLS).fill(null));
  }
  return { count: fullRows.length, fullRows, garbageCleared };
}

export function lockPiece(game, opts = {}) {
  if (game.status !== 'active' || !game.active) return;
  const piece = game.active;
  const cells = getCells(piece);
  if (cells.some(([x, y]) => y < 0)) {
    game.status = 'over';
    game.active = null;
    emit(game, 'gameover', { reason: 'topout' });
    return;
  }
  for (const [x, y] of cells) {
    if (y >= 0 && y < ROWS && x >= 0 && x < COLS) game.board[y][x] = piece.type;
  }
  game.stats.pieces += 1;
  emit(game, 'lock', { type: piece.type, hard: Boolean(opts.hard) });
  const result = clearFullRows(game);
  if (result.count > 0) {
    const scored = scoreClear(game, result.count, result.garbageCleared);
    emit(game, 'clear', {
      count: result.count,
      rows: result.fullRows,
      tetris: result.count === 4,
      garbage: result.garbageCleared,
      points: scored ? scored.points : 0,
      overdrive: game.overdriveActive
    });
  } else {
    game.combo = -1;
  }
  game.active = null;
  game.holdUsed = false;
  if (game.status === 'active') spawnNext(game);
}

export function holdPiece(game) {
  if (game.status !== 'active' || !game.isVariant || !game.active || game.holdUsed) return false;
  const currentType = game.active.type;
  emit(game, 'hold', { from: currentType, to: game.hold || null });
  if (game.hold) {
    const swapped = game.hold;
    game.hold = currentType;
    spawnFromType(game, swapped);
  } else {
    game.hold = currentType;
    spawnNext(game);
  }
  game.holdUsed = true;
  if (game.status === 'active') {
    game.stats.holds += 1;
    game.dropAcc = 0;
  }
  return true;
}

function insertGarbageRow(game, gapCol) {
  const oldTop = game.board.shift();
  const overflow = oldTop.some((cell) => cell !== null);
  const row = Array(COLS).fill('G');
  row[Math.max(0, Math.min(COLS - 1, gapCol))] = null;
  game.board.push(row);
  game.garbageRows += 1;
  game.stats.garbageRows += 1;
  if (overflow) {
    game.status = 'over';
    game.active = null;
    emit(game, 'gameover', { reason: 'garbage' });
    return false;
  }
  if (game.active) {
    let guard = 0;
    while (collides(game.board, game.active) && guard < 8) {
      game.active = { ...game.active, y: game.active.y - 1 };
      guard += 1;
    }
    if (collides(game.board, game.active)) {
      game.status = 'over';
      game.active = null;
      emit(game, 'gameover', { reason: 'garbage' });
      return false;
    }
  }
  emit(game, 'garbage:insert', { gap: gapCol, row: ROWS - 1 });
  return true;
}

export function tick(game, dtMs) {
  if (!game || game.status !== 'active' || !game.active) return;
  const dt = Math.max(0, Number(dtMs) || 0);
  if (dt <= 0) return;

  if (game.overdriveActive) {
    game.overdriveRemaining -= dt;
    if (game.overdriveRemaining <= 0) {
      game.overdriveRemaining = 0;
      game.overdriveActive = false;
      emit(game, 'overdrive:end');
    }
  }

  if (game.warning) {
    game.warning.remaining -= dt;
    if (game.warning.remaining <= 0) {
      const gap = game.warning.gap;
      game.warning = null;
      const ok = insertGarbageRow(game, gap);
      if (!ok || game.status !== 'active') return;
    }
  }

  if (!game.active || game.status !== 'active') return;

  const interval = dropInterval(game.level);
  if (canMoveDown(game)) {
    game.grounded = false;
    game.lockTimer = 0;
    game.dropAcc += dt;
    let guard = 0;
    while (game.dropAcc >= interval && canMoveDown(game) && guard < 40) {
      game.active = { ...game.active, y: game.active.y + 1 };
      game.dropAcc -= interval;
      game.lockResets = 0;
      game.lockTimer = 0;
      guard += 1;
    }
    if (game.dropAcc > interval * 2) game.dropAcc = 0;
    if (!canMoveDown(game)) {
      game.grounded = true;
      game.lockTimer = 0;
    }
  } else {
    game.grounded = true;
    game.lockTimer += dt;
    if (game.lockTimer >= LOCK_DELAY[game.mode]) {
      lockPiece(game);
    }
  }
}

/** 供调试与测试用的确定性辅助接口（不改变正式玩法路径） */
export const __test__ = {
  setActive(game, type, opts = {}) {
    const pt = spawnPoint(type);
    const piece = {
      type,
      rot: opts.rot ?? 0,
      x: opts.x ?? pt.x,
      y: opts.y ?? pt.y
    };
    game.active = piece;
    game.status = 'active';
    game.lockTimer = 0;
    game.lockResets = 0;
    game.dropAcc = 0;
    return piece;
  },
  setBoard(game, rows) {
    game.board = emptyBoard();
    for (const row of rows) {
      if (row && typeof row.y === 'number') {
        for (let x = 0; x < COLS; x++) {
          if (row.gaps && row.gaps.includes(x)) continue;
          game.board[row.y][x] = row.cell || 'G';
        }
      }
    }
  },
  fillRow(board, y, gaps = []) {
    for (let x = 0; x < COLS; x++) board[y][x] = gaps.includes(x) ? null : 'G';
  },
  simulateClear(game, count, garbageCleared = 0) {
    return scoreClear(game, count, garbageCleared);
  },
  insertGarbageRow,
  forceQueue(game, types) {
    game.queue = types.slice();
    fillQueue(game);
  },
  forceBag(game, types) {
    game.bag = types.slice();
  },
  startOverdrive,
  setLines(game, lines) {
    game.lines = Math.max(0, lines);
    game.level = Math.floor(game.lines / 10) + 1;
  }
};
