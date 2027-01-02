/* ==========================================================================
   坦克大战 TANK — 纯规则核心（不依赖 DOM / Canvas / 浏览器 API）
   16×24 竖版逻辑格（铺满砖块机竖长 LCD）：坦克占 2×2 格、子弹占 1 格、砖/钢/基地各占 1 格。
   经典模式：守基地 + 清敌军；异变模式「超频战场」：击毁充能 → OVERDRIVE，
   脉冲坦克掉补给（护盾 / 修复基地围墙 / 时停）。
   ========================================================================== */

export const COLS = 16;
export const ROWS = 24;
export const SUBCELL = 4;
export const TANK = 2;

export const TILE = Object.freeze({ EMPTY: 0, BRICK: 1, STEEL: 2, BASE: 3 });

export const DIRS = Object.freeze({
  up: Object.freeze({ name: 'up', dx: 0, dy: -1 }),
  right: Object.freeze({ name: 'right', dx: 1, dy: 0 }),
  down: Object.freeze({ name: 'down', dx: 0, dy: 1 }),
  left: Object.freeze({ name: 'left', dx: -1, dy: 0 })
});
export const DIR_NAMES = Object.freeze(['up', 'right', 'down', 'left']);
export const REVERSE_DIR = Object.freeze({ up: 'down', down: 'up', left: 'right', right: 'left' });

export const PLAYER_SPAWN = Object.freeze({ x: 4, y: 22 });
export const BASE_POS = Object.freeze({ x: 7, y: 22 });
export const ENEMY_SPAWNS = Object.freeze([
  Object.freeze({ x: 1, y: 0 }),
  Object.freeze({ x: 7, y: 0 }),
  Object.freeze({ x: 13, y: 0 })
]);

/* ---------------- 数值口径 ---------------- */
export const PLAYER_SPEED_MS = 110;
export const PLAYER_SPEED_OVERDRIVE_MS = 90;
export const PLAYER_FIRE_COOLDOWN_MS = 220;
export const PLAYER_FIRE_COOLDOWN_OVERDRIVE_MS = 150;
export const PLAYER_BULLET_MS = 35;
export const ENEMY_BULLET_MS = 70;
export const SHIELD_MS = 2000;
export const RESPAWN_MS = 600;
export const START_LIVES = 3;

export const ENEMY = Object.freeze({
  A: Object.freeze({ id: 'A', name: '普通', hp: 1, speedMs: 220, score: 100, fireMin: 900, fireMax: 1800, chase: 0.6 }),
  B: Object.freeze({ id: 'B', name: '快攻', hp: 1, speedMs: 150, score: 200, fireMin: 700, fireMax: 1400, chase: 0.8 }),
  C: Object.freeze({ id: 'C', name: '重甲', hp: 2, speedMs: 260, score: 400, fireMin: 900, fireMax: 1800, chase: 0.7 }),
  P: Object.freeze({ id: 'P', name: '脉冲', hp: 1, speedMs: 140, score: 200, fireMin: 800, fireMax: 1500, chase: 0.7 })
});

export const MAX_ACTIVE_ENEMIES = 3;
export const SPAWN_INTERVAL_MS = 2200;
export const SPAWN_WARN_MS = 400;
export const SPAWN_RETRY_MS = 150;

export const OVERCLOCK_MAX = 4;
export const OVERDRIVE_MS = 8000;
export const PULSE_SLOTS = Object.freeze([2, 5, 8, 11, 14]);
export const PICKUP_TTL_MS = 3000;
export const PICKUP_KINDS = Object.freeze(['shield', 'repair', 'freeze']);
export const PICKUP_SHIELD_MS = 6000;
export const PICKUP_FREEZE_MS = 4000;

export const STAGE_CLEAR_BONUS = 300;
export const STAGE_CLEAR_MS = 1400;
export const STAGE_SPEED_SCALE_STEP = 0.05;
export const STAGE_SPEED_SCALE_MAX = 1.3;

/* ---------------- 6 张手绘关卡地图（16×24 竖版，. B S E） ---------------- */
export const STAGES = Object.freeze([
  Object.freeze([
    '................',
    '................',
    '..BB..BBBB..BB..',
    '..BB..BBBB..BB..',
    '.....B....B.....',
    '..BB.B....B.BB..',
    '..BB.B....B.BB..',
    '................',
    '..BBBB.BBBB.BBBB',
    '..S...........S.',
    '..B..BB..BB..B..',
    '..B...B..B...B..',
    '................',
    '.BB..BBBBBB..BB.',
    '..BB..B..B..BB..',
    '......B..B......',
    '..SS..BBBB..SS..',
    '................',
    '...BB......BB...',
    '..BBB......BBB..',
    '................',
    '......BBBB......',
    '......BEEB......',
    '......BEEB......'
  ]),
  Object.freeze([
    '................',
    '................',
    '.BBB.BB..BB.BBB.',
    '.BBB.BB..BB.BBB.',
    '................',
    '.SS.BBB..BBB.SS.',
    '....B......B....',
    '.BB.B.BBBB.B.BB.',
    '.BB...B..B...BB.',
    '....B.B..B.B....',
    '.BB.B.BBBB.B.BB.',
    '.BB...B..B...BB.',
    '....B.B..B.B....',
    '.SS.B.BBBB.B.SS.',
    '.BB...B..B...BB.',
    '................',
    '..BBB.B..B.BBB..',
    '..B...BBBB...B..',
    '..B..........B..',
    '..BB..BBBB..BB..',
    '................',
    '......BBBB......',
    '......BEEB......',
    '......BEEB......'
  ]),
  Object.freeze([
    '................',
    '................',
    '.BBB..B..B..BBB.',
    '.BBB..B..B..BBB.',
    '................',
    '..BBBB....BBBB..',
    '......SSSS......',
    '..BB..S..S..BB..',
    '..BB..S..S..BB..',
    '......SSSS......',
    '..BBBB....BBBB..',
    '................',
    '.BBB..BBBB..BBB.',
    '..BB..B..B..BB..',
    '......B..B......',
    '..BB..BBBB..BB..',
    '..B...B..B...B..',
    '......BBBB......',
    '..BBB......BBB..',
    '................',
    '................',
    '......BBBB......',
    '......BEEB......',
    '......BEEB......'
  ]),
  Object.freeze([
    '................',
    '................',
    '.BB.........BB..',
    '.BB.BBBBBBB.BB..',
    '....B.....B.....',
    '....B.BBB.B.....',
    '....B.B.B.B.....',
    '......B.B.......',
    '..BB..B.B..BB...',
    '..BB..BBB..BB...',
    '....B.....B.....',
    '.BB.B.BBB.B.BB..',
    '..S...BBBB...S..',
    '.BB...B..B...BB.',
    '.BB.BBB..BBB.BB.',
    '................',
    '..BBBB....BBBB..',
    '..B..........B..',
    '..B..BBBBBB..B..',
    '..BBBB....BBBB..',
    '................',
    '......BBBB......',
    '......BEEB......',
    '......BEEB......'
  ]),
  Object.freeze([
    '................',
    '................',
    '..BBBB....BBBB..',
    '..B..........B..',
    '..B..BBBBBB..B..',
    '..B..B....B..B..',
    '.....B.SS.B.....',
    '.BB..B.SS.B..BB.',
    '.BB..B....B..BB.',
    '.....B.BB.B.....',
    '..B..BBBBBB..B..',
    '..B..........B..',
    '..BB..BBBB..BB..',
    '......B..B......',
    '.BB..BB..BB..BB.',
    '.BB..B....B..BB.',
    '......B..B......',
    '..BBBB.BB.BBBB..',
    '..B..........B..',
    '..BBBB....BBBB..',
    '................',
    '......BBBB......',
    '......BEEB......',
    '......BEEB......'
  ]),
  Object.freeze([
    '................',
    '................',
    '.BB.SS.BB.SS.BB.',
    '.BB.SS.BB.SS.BB.',
    '................',
    '...BB.BBBB.BB...',
    '...BB......BB...',
    '..S.BB.BB.BB.S..',
    '..S..B.BB.B..S..',
    '..S..B....B..S..',
    '...BBB.BB.BBB...',
    '......B..B......',
    '..BB..BBBB..BB..',
    '..BB..B..B..BB..',
    '......B..B......',
    '.BBB..BBBB..BBB.',
    '.B............B.',
    '.B.BB..BB..BB.B.',
    '...BB......BB...',
    '................',
    '................',
    '......BBBB......',
    '......BEEB......',
    '......BEEB......'
  ])
]);

/* ---------------- 关卡配比 ---------------- */
const STAGE_SPECS = Object.freeze([
  Object.freeze({ total: 8, A: 8, B: 0, C: 0 }),
  Object.freeze({ total: 10, A: 7, B: 3, C: 0 }),
  Object.freeze({ total: 12, A: 8, B: 4, C: 0 }),
  Object.freeze({ total: 14, A: 8, B: 4, C: 2 }),
  Object.freeze({ total: 16, A: 9, B: 5, C: 2 }),
  Object.freeze({ total: 16, A: 8, B: 5, C: 3 })
]);

export function getStageSpec(stage) {
  const index = Math.min(Math.max(1, stage), STAGE_SPECS.length) - 1;
  return STAGE_SPECS[index];
}

export function getStageMapIndex(stage) {
  return (Math.max(1, stage) - 1) % STAGES.length;
}

export function getEnemySpeedScale(stage) {
  return Math.min(STAGE_SPEED_SCALE_MAX, 1 + STAGE_SPEED_SCALE_STEP * Math.max(0, stage - STAGES.length));
}

/* ---------------- 确定性随机 ---------------- */
export function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function stageSeed(stage, mode) {
  return (Math.max(1, stage) * 2654435761 + (mode === 'mutant' ? 0x9e3779b9 : 0x85ebca6b)) >>> 0;
}

function randRange(rng, min, max) {
  return min + (max - min) * rng();
}

/* ---------------- 地图解析与校验 ---------------- */
export function parseStage(rows) {
  return rows.map((row) =>
    Array.from(row, (ch) => {
      if (ch === 'B') return TILE.BRICK;
      if (ch === 'S') return TILE.STEEL;
      if (ch === 'E') return TILE.BASE;
      return TILE.EMPTY;
    })
  );
}

function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

function cellAt(rows, x, y) {
  if (y < 0 || y >= rows.length) return '';
  const row = rows[y];
  if (x < 0 || x >= row.length) return '';
  return row[x];
}

function bfsReachable(rows, from, to) {
  const seen = new Set();
  const key = (p) => `${p.x},${p.y}`;
  const passable = (x, y) => inBounds(x, y) && cellAt(rows, x, y) === '.';
  if (!passable(from.x, from.y) || !passable(to.x, to.y)) return false;
  const queue = [from];
  seen.add(key(from));
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) return true;
    for (const dir of Object.values(DIRS)) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      const k = `${nx},${ny}`;
      if (!seen.has(k) && passable(nx, ny)) {
        seen.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return false;
}

export function validateStage(rows) {
  const errors = [];
  if (!Array.isArray(rows) || rows.length !== ROWS) {
    errors.push(`行数应为 ${ROWS}`);
    return { ok: false, errors };
  }
  rows.forEach((row, y) => {
    if (typeof row !== 'string' || row.length !== COLS) errors.push(`第 ${y} 行宽度应为 ${COLS}`);
    else if (!/^[.BSE]+$/.test(row)) errors.push(`第 ${y} 行含非法字符`);
  });
  if (errors.length) return { ok: false, errors };

  // ① 顶部两行必空（3 个出生点 2×2 格可直接落地）
  for (const y of [0, 1]) {
    if (/[^.]/.test(rows[y])) errors.push(`第 ${y} 行应为空`);
  }
  // ② 基地 2×2 与围墙（上一行 4 格 + 左右两列），固定在底部两行
  const baseY = BASE_POS.y;
  for (const [x, y] of [
    [BASE_POS.x, baseY],
    [BASE_POS.x + 1, baseY],
    [BASE_POS.x, baseY + 1],
    [BASE_POS.x + 1, baseY + 1]
  ]) {
    if (cellAt(rows, x, y) !== 'E') errors.push(`基地格 (${x},${y}) 应为 E`);
  }
  for (const [x, y] of [
    [BASE_POS.x - 1, baseY - 1],
    [BASE_POS.x, baseY - 1],
    [BASE_POS.x + 1, baseY - 1],
    [BASE_POS.x + 2, baseY - 1],
    [BASE_POS.x - 1, baseY],
    [BASE_POS.x + 2, baseY],
    [BASE_POS.x - 1, baseY + 1],
    [BASE_POS.x + 2, baseY + 1]
  ]) {
    if (cellAt(rows, x, y) !== 'B') errors.push(`围墙格 (${x},${y}) 应为 B`);
  }
  // ③ 玩家出生点 2×2 为空
  for (const [x, y] of [
    [PLAYER_SPAWN.x, PLAYER_SPAWN.y],
    [PLAYER_SPAWN.x + 1, PLAYER_SPAWN.y],
    [PLAYER_SPAWN.x, PLAYER_SPAWN.y + 1],
    [PLAYER_SPAWN.x + 1, PLAYER_SPAWN.y + 1]
  ]) {
    if (cellAt(rows, x, y) !== '.') errors.push(`玩家出生点 (${x},${y}) 应为空`);
  }
  // ④ 3 个敌方出生点到玩家出生点存在可通行路径
  for (const spawn of ENEMY_SPAWNS) {
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1]
    ]) {
      if (!bfsReachable(rows, { x: spawn.x + dx, y: spawn.y + dy }, { x: PLAYER_SPAWN.x, y: PLAYER_SPAWN.y })) {
        errors.push(`出生点 (${spawn.x},${spawn.y}) 到玩家出生点不可达`);
        break;
      }
    }
  }
  // ⑤ 砖 ≥ 20、钢 ≥ 2
  let bricks = 0;
  let steel = 0;
  for (const row of rows) {
    for (const ch of row) {
      if (ch === 'B') bricks += 1;
      if (ch === 'S') steel += 1;
    }
  }
  if (bricks < 20) errors.push(`砖块不足 20（当前 ${bricks}）`);
  if (steel < 2) errors.push(`钢墙不足 2（当前 ${steel}）`);

  return { ok: errors.length === 0, errors };
}

/* ---------------- 敌军队列 ---------------- */
export function buildEnemyQueue(stage, mode, rng) {
  const spec = getStageSpec(stage);
  const queue = [];
  for (const type of ['A', 'B', 'C']) {
    for (let i = 0; i < spec[type]; i += 1) queue.push(type);
  }
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = queue[i];
    queue[i] = queue[j];
    queue[j] = tmp;
  }
  if (mode === 'mutant') {
    for (const slot of PULSE_SLOTS) {
      if (slot <= queue.length) queue[slot - 1] = 'P';
    }
  }
  return queue;
}

/* ---------------- 事件与小特效 ---------------- */
export function emit(state, type, data = {}) {
  state.events.push({ type, ...data });
}

export function drainEvents(state) {
  return state.events.splice(0, state.events.length);
}

function addFx(state, kind, x, y) {
  const duration = kind === 'big' ? 360 : kind === 'spark' ? 180 : 200;
  state.fx.push({ kind, x, y, age: 0, duration });
}

/* ---------------- 创建对局 ---------------- */
export function createPlayer() {
  return {
    x: PLAYER_SPAWN.x,
    y: PLAYER_SPAWN.y,
    dir: 'up',
    alive: true,
    moveAcc: 0,
    fireCooldownMs: 0,
    respawnMs: 0,
    shieldMs: SHIELD_MS
  };
}

export function createGame(options = {}) {
  const mode = options.mode === 'mutant' ? 'mutant' : 'classic';
  const rng = typeof options.rng === 'function' ? options.rng : createRng(stageSeed(options.stage || 1, mode));
  const state = {
    mode,
    rng,
    status: 'playing',
    overReason: null,
    stage: 1,
    mapIndex: 0,
    tiles: [],
    wallCells: [],
    baseAlive: true,
    player: null,
    enemies: [],
    bullets: [],
    pickups: [],
    queue: [],
    spawnPointIndex: 0,
    pendingSpawn: null,
    lastSpawnAt: -SPAWN_INTERVAL_MS,
    score: 0,
    lives: START_LIVES,
    destroyed: 0,
    energy: 0,
    overdriveMs: 0,
    freezeMs: 0,
    clearMs: 0,
    timeMs: 0,
    nextEnemyId: 1,
    fx: [],
    events: [],
    stats: { shots: 0, bricks: 0, kills: 0 }
  };
  setupStage(state, 1);
  return state;
}

export function setupStage(state, stage) {
  state.stage = stage;
  state.mapIndex = getStageMapIndex(stage);
  const rows = STAGES[state.mapIndex];
  state.tiles = parseStage(rows);
  state.wallCells = [];
  for (let y = ROWS - 4; y < ROWS; y += 1) {
    for (let x = 5; x <= 10; x += 1) {
      if (state.tiles[y][x] === TILE.BRICK) state.wallCells.push({ x, y });
    }
  }
  state.baseAlive = true;
  state.queue = buildEnemyQueue(stage, state.mode, state.rng);
  state.enemies = [];
  state.bullets = [];
  state.pickups = [];
  state.pendingSpawn = null;
  state.spawnPointIndex = 0;
  state.lastSpawnAt = -SPAWN_INTERVAL_MS;
  state.freezeMs = 0;
  state.overdriveMs = 0;
  state.clearMs = 0;
  state.player = createPlayer();
  state.status = 'playing';
  state.overReason = null;
  state.holdClear = false;
  emit(state, 'stageStart', { stage });
}

export function nextStage(state) {
  if (state.status !== 'clear') return false;
  setupStage(state, state.stage + 1);
  return true;
}

/* ---------------- 查询辅助 ---------------- */
export function getPlayerSpeedMs(state) {
  return state.mode === 'mutant' && state.overdriveMs > 0 ? PLAYER_SPEED_OVERDRIVE_MS : PLAYER_SPEED_MS;
}

export function getPlayerFireCooldownMs(state) {
  return state.mode === 'mutant' && state.overdriveMs > 0 ? PLAYER_FIRE_COOLDOWN_OVERDRIVE_MS : PLAYER_FIRE_COOLDOWN_MS;
}

export function getPlayerBulletCap(state) {
  return state.mode === 'mutant' && state.overdriveMs > 0 ? 2 : 1;
}

export function getEnemyMoveMs(state, enemy) {
  return ENEMY[enemy.type].speedMs / getEnemySpeedScale(state.stage);
}


export function canTankOccupy(state, x, y, ignore = null) {
  if (x < 0 || y < 0 || x + TANK > COLS || y + TANK > ROWS) return false;
  for (let cy = y; cy < y + TANK; cy += 1) {
    for (let cx = x; cx < x + TANK; cx += 1) {
      if (state.tiles[cy][cx] !== TILE.EMPTY) return false;
    }
  }
  const overlaps = (tank) => x < tank.x + TANK && x + TANK > tank.x && y < tank.y + TANK && y + TANK > tank.y;
  for (const enemy of state.enemies) {
    if (enemy !== ignore && overlaps(enemy)) return false;
  }
  const p = state.player;
  if (p && p !== ignore && p.alive && overlaps(p)) return false;
  return true;
}

export function remainingEnemies(state) {
  return state.queue.length + state.enemies.length + (state.pendingSpawn ? 1 : 0);
}

/* ---------------- 子弹 ---------------- */
function removeBullet(state, bullet) {
  const index = state.bullets.indexOf(bullet);
  if (index >= 0) state.bullets.splice(index, 1);
}

function frontCell(tank) {
  if (tank.dir === 'up') return { x: tank.x, y: tank.y - 1 };
  if (tank.dir === 'down') return { x: tank.x, y: tank.y + TANK };
  if (tank.dir === 'left') return { x: tank.x - 1, y: tank.y };
  return { x: tank.x + TANK, y: tank.y };
}

function spawnBulletFromTank(state, owner, tank, enemyId = null) {
  const cell = frontCell(tank);
  const bullet = {
    owner,
    enemyId,
    x: cell.x,
    y: cell.y,
    dir: tank.dir,
    acc: 0,
    interval: owner === 'player' ? PLAYER_BULLET_MS : ENEMY_BULLET_MS
  };
  if (!resolveBulletCell(state, bullet, cell.x, cell.y)) {
    state.bullets.push(bullet);
  }
  return bullet;
}

/** 结算子弹进入 (cx, cy) 格：返回 true 表示子弹已消耗（撞墙/边界/坦克/对撞）。 */
function resolveBulletCell(state, bullet, cx, cy) {
  if (!inBounds(cx, cy)) {
    emit(state, 'spark', { x: cx, y: cy });
    return true;
  }
  const tile = state.tiles[cy][cx];
  if (tile === TILE.BRICK) {
    state.tiles[cy][cx] = TILE.EMPTY;
    state.stats.bricks += 1;
    addFx(state, 'brick', cx, cy);
    emit(state, 'brickHit', { x: cx, y: cy });
    return true;
  }
  if (tile === TILE.STEEL) {
    if (bullet.owner === 'player' && state.mode === 'mutant' && state.overdriveMs > 0) {
      state.tiles[cy][cx] = TILE.EMPTY;
      addFx(state, 'brick', cx, cy);
      emit(state, 'steelBreak', { x: cx, y: cy });
    } else {
      addFx(state, 'spark', cx, cy);
      emit(state, 'steelHit', { x: cx, y: cy });
    }
    return true;
  }
  if (tile === TILE.BASE) {
    state.baseAlive = false;
    addFx(state, 'big', cx, cy);
    emit(state, 'baseHit', { x: cx, y: cy });
    endGame(state, 'base');
    return true;
  }
  for (const other of state.bullets) {
    if (other === bullet || other.owner === bullet.owner) continue;
    if (other.x === cx && other.y === cy) {
      removeBullet(state, other);
      addFx(state, 'spark', cx, cy);
      emit(state, 'clash', { x: cx, y: cy });
      return true;
    }
  }
  if (bullet.owner === 'player') {
    const enemy = state.enemies.find((e) => cx >= e.x && cx < e.x + TANK && cy >= e.y && cy < e.y + TANK);
    if (enemy) {
      hitEnemy(state, enemy);
      return true;
    }
  } else {
    const p = state.player;
    if (p && p.alive && cx >= p.x && cx < p.x + TANK && cy >= p.y && cy < p.y + TANK) {
      hitPlayer(state);
      return true;
    }
  }
  return false;
}

export function tryFire(state) {
  const p = state.player;
  if (state.status !== 'playing' || !p || !p.alive) return false;
  if (p.fireCooldownMs > 0) return false;
  const cap = getPlayerBulletCap(state);
  let live = 0;
  for (const bullet of state.bullets) if (bullet.owner === 'player') live += 1;
  if (live >= cap) return false;
  spawnBulletFromTank(state, 'player', p);
  p.fireCooldownMs = getPlayerFireCooldownMs(state);
  state.stats.shots += 1;
  emit(state, 'fire', { owner: 'player' });
  return true;
}

/* ---------------- 伤害与击杀 ---------------- */
function hitEnemy(state, enemy) {
  enemy.hp -= 1;
  if (enemy.hp > 0) {
    enemy.damaged = true;
    addFx(state, 'spark', enemy.x, enemy.y);
    emit(state, 'enemyArmor', { id: enemy.id, enemyType: enemy.type, x: enemy.x, y: enemy.y });
    return;
  }
  const index = state.enemies.indexOf(enemy);
  if (index >= 0) state.enemies.splice(index, 1);
  const spec = ENEMY[enemy.type];
  state.score += spec.score;
  state.destroyed += 1;
  state.stats.kills += 1;
  addFx(state, 'big', enemy.x, enemy.y);
  emit(state, 'enemyKilled', { id: enemy.id, enemyType: enemy.type, score: spec.score, x: enemy.x, y: enemy.y });

  if (state.mode === 'mutant') {
    if (enemy.type === 'P') {
      const kind = PICKUP_KINDS[Math.min(PICKUP_KINDS.length - 1, Math.floor(state.rng() * PICKUP_KINDS.length))];
      state.pickups.push({ x: enemy.x, y: enemy.y, kind, ttlMs: PICKUP_TTL_MS });
      emit(state, 'pickupDrop', { kind, x: enemy.x, y: enemy.y });
    }
    if (state.overdriveMs <= 0) {
      state.energy = Math.min(OVERCLOCK_MAX, state.energy + 1);
      if (state.energy >= OVERCLOCK_MAX) {
        state.overdriveMs = OVERDRIVE_MS;
        emit(state, 'overdriveStart', { });
      }
    }
  }
}

function hitPlayer(state) {
  const p = state.player;
  if (!p || !p.alive) return;
  if (p.shieldMs > 0) {
    addFx(state, 'spark', p.x, p.y);
    emit(state, 'shieldBlock', { x: p.x, y: p.y });
    return;
  }
  p.alive = false;
  p.respawnMs = RESPAWN_MS;
  state.lives = Math.max(0, state.lives - 1);
  addFx(state, 'big', p.x, p.y);
  emit(state, 'playerHit', { lives: state.lives, x: p.x, y: p.y });
  if (state.lives <= 0) endGame(state, 'lives');
}

function endGame(state, reason) {
  if (state.status !== 'playing') return;
  state.status = 'over';
  state.overReason = reason;
  emit(state, 'over', { reason });
}

/* ---------------- 敌军 AI ---------------- */
function tryMoveTank(state, tank, dirName) {
  const dir = DIRS[dirName];
  const nx = tank.x + dir.dx;
  const ny = tank.y + dir.dy;
  if (!canTankOccupy(state, nx, ny, tank)) return false;
  tank.x = nx;
  tank.y = ny;
  return true;
}

function dirWeight(state, enemy, name) {
  const dir = DIRS[name];
  let weight = 1;
  const targets = [{ x: BASE_POS.x + 1, y: BASE_POS.y + 1, w: 1.6 }];
  const p = state.player;
  if (p && p.alive) targets.push({ x: p.x + 1, y: p.y + 1, w: 1.2 });
  const cx = enemy.x + 1;
  const cy = enemy.y + 1;
  const chase = ENEMY[enemy.type].chase;
  for (const target of targets) {
    const dx = target.x - cx;
    const dy = target.y - cy;
    const cur = Math.abs(dx) + Math.abs(dy);
    const next = Math.abs(dx - dir.dx) + Math.abs(dy - dir.dy);
    if (next < cur) weight += target.w * chase;
  }
  return weight;
}

function chooseEnemyDir(state, enemy, keepProb) {
  const reverse = REVERSE_DIR[enemy.dir];
  const options = [];
  for (const name of DIR_NAMES) {
    if (name === reverse) continue;
    const dir = DIRS[name];
    if (canTankOccupy(state, enemy.x + dir.dx, enemy.y + dir.dy, enemy)) options.push(name);
  }
  if (!options.length) {
    const dir = DIRS[reverse];
    return canTankOccupy(state, enemy.x + dir.dx, enemy.y + dir.dy, enemy) ? reverse : null;
  }
  if (options.length === 1) return options[0];
  if (options.includes(enemy.dir) && state.rng() < keepProb) return enemy.dir;
  const others = options.filter((name) => name !== enemy.dir);
  const pool = others.length ? others : options;
  let total = 0;
  const weights = pool.map((name) => {
    const w = dirWeight(state, enemy, name);
    total += w;
    return w;
  });
  let roll = state.rng() * total;
  for (let i = 0; i < pool.length; i += 1) {
    roll -= weights[i];
    if (roll < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

function enemyFacingTarget(state, enemy) {
  const dir = DIRS[enemy.dir];
  const head = frontCell(enemy);
  let fx = head.x;
  let fy = head.y;
  for (let step = 0; step < 6; step += 1) {
    if (!inBounds(fx, fy)) return false;
    const tile = state.tiles[fy][fx];
    if (tile === TILE.BRICK || tile === TILE.STEEL || tile === TILE.BASE) return true;
    const p = state.player;
    if (p && p.alive && fx >= p.x && fx < p.x + TANK && fy >= p.y && fy < p.y + TANK) return true;
    fx += dir.dx;
    fy += dir.dy;
  }
  return false;
}

function spawnCellFree(state, x, y) {
  return canTankOccupy(state, x, y, null);
}

/* ---------------- 补给 ---------------- */
function applyPickup(state, pickup) {
  const p = state.player;
  if (pickup.kind === 'shield' && p) {
    p.shieldMs = Math.max(p.shieldMs, PICKUP_SHIELD_MS);
  } else if (pickup.kind === 'repair') {
    for (const cell of state.wallCells) state.tiles[cell.y][cell.x] = TILE.BRICK;
  } else if (pickup.kind === 'freeze') {
    state.freezeMs = PICKUP_FREEZE_MS;
  }
  addFx(state, 'spark', pickup.x, pickup.y);
  emit(state, 'pickup', { kind: pickup.kind, x: pickup.x, y: pickup.y });
}

/* ---------------- 主步进 ---------------- */
const EMPTY_INPUT = Object.freeze({ dir: null, fire: false });

export function step(state, dtMs, input = EMPTY_INPUT) {
  const dt = Math.max(0, Number.isFinite(dtMs) ? dtMs : 0);

  // 特效老化对所有状态都生效（结算层背后仍可看爆炸散场）
  for (let i = state.fx.length - 1; i >= 0; i -= 1) {
    const fx = state.fx[i];
    fx.age += dt;
    if (fx.age >= fx.duration) state.fx.splice(i, 1);
  }

  if (state.status === 'clear') {
    state.clearMs = Math.max(0, state.clearMs - dt);
    return state;
  }
  if (state.status !== 'playing') return state;

  state.timeMs += dt;

  // 异变计时
  if (state.mode === 'mutant') {
    if (state.overdriveMs > 0) {
      state.overdriveMs = Math.max(0, state.overdriveMs - dt);
      if (state.overdriveMs === 0) {
        state.energy = 0;
        emit(state, 'overdriveEnd', {});
      }
    }
    if (state.freezeMs > 0) {
      state.freezeMs = Math.max(0, state.freezeMs - dt);
      if (state.freezeMs === 0) emit(state, 'freezeEnd', {});
    }
  }

  /* -------- 玩家 -------- */
  const p = state.player;
  if (p.fireCooldownMs > 0) p.fireCooldownMs = Math.max(0, p.fireCooldownMs - dt);
  if (p.shieldMs > 0) p.shieldMs = Math.max(0, p.shieldMs - dt);
  if (!p.alive) {
    if (state.lives > 0) {
      p.respawnMs -= dt;
      if (p.respawnMs <= 0) {
        if (spawnCellFree(state, PLAYER_SPAWN.x, PLAYER_SPAWN.y)) {
          p.x = PLAYER_SPAWN.x;
          p.y = PLAYER_SPAWN.y;
          p.dir = 'up';
          p.alive = true;
          p.moveAcc = 0;
          p.fireCooldownMs = 0;
          p.shieldMs = SHIELD_MS;
          emit(state, 'playerRespawn', { x: p.x, y: p.y });
        } else {
          p.respawnMs = SPAWN_RETRY_MS;
        }
      }
    }
  } else {
    const dirName = input && DIRS[input.dir] ? input.dir : null;
    const moveMs = getPlayerSpeedMs(state);
    if (dirName) {
      if (p.dir !== dirName) {
        p.dir = dirName;
        p.moveAcc = Math.max(p.moveAcc, moveMs - 30);
      }
      p.moveAcc = Math.min(moveMs + 20, p.moveAcc + dt);
      if (p.moveAcc >= moveMs) {
        p.moveAcc = Math.max(0, p.moveAcc - moveMs);
        tryMoveTank(state, p, p.dir);
      }
    } else {
      p.moveAcc = 0;
    }
    if (input && input.fire) tryFire(state);
  }

  /* -------- 敌军出生 -------- */
  if (state.pendingSpawn) {
    const warn = state.pendingSpawn;
    warn.warnMs -= dt;
    if (warn.warnMs <= 0) {
      if (spawnCellFree(state, warn.x, warn.y)) {
        const spec = ENEMY[warn.type];
        const enemy = {
          id: state.nextEnemyId,
          type: warn.type,
          x: warn.x,
          y: warn.y,
          dir: 'down',
          hp: spec.hp,
          maxHp: spec.hp,
          damaged: false,
          moveAcc: 0,
          fireIn: randRange(state.rng, spec.fireMin, spec.fireMax)
        };
        state.nextEnemyId += 1;
        state.enemies.push(enemy);
        state.pendingSpawn = null;
        emit(state, 'spawn', { id: enemy.id, enemyType: enemy.type, x: enemy.x, y: enemy.y });
      } else {
        warn.warnMs = SPAWN_RETRY_MS;
      }
    }
  } else if (
    state.queue.length > 0 &&
    state.enemies.length < MAX_ACTIVE_ENEMIES &&
    state.timeMs - state.lastSpawnAt >= SPAWN_INTERVAL_MS
  ) {
    let chosenIndex = -1;
    for (let i = 0; i < ENEMY_SPAWNS.length; i += 1) {
      const idx = (state.spawnPointIndex + i) % ENEMY_SPAWNS.length;
      const point = ENEMY_SPAWNS[idx];
      if (spawnCellFree(state, point.x, point.y)) {
        chosenIndex = idx;
        break;
      }
    }
    if (chosenIndex >= 0) {
      const point = ENEMY_SPAWNS[chosenIndex];
      const type = state.queue.shift();
      state.pendingSpawn = { x: point.x, y: point.y, type, warnMs: SPAWN_WARN_MS };
      state.spawnPointIndex = (chosenIndex + 1) % ENEMY_SPAWNS.length;
      state.lastSpawnAt = state.timeMs;
      emit(state, 'spawnWarn', { x: point.x, y: point.y, enemyType: type });
    }
  }

  /* -------- 敌军行动 -------- */
  const frozen = state.mode === 'mutant' && state.freezeMs > 0;
  for (const enemy of [...state.enemies]) {
    if (!state.enemies.includes(enemy)) continue;
    if (frozen) continue;
    const spec = ENEMY[enemy.type];

    enemy.fireIn -= dt;
    if (enemy.fireIn <= 0) {
      const live = state.bullets.some((b) => b.owner === 'enemy' && b.enemyId === enemy.id);
      if (!live) {
        spawnBulletFromTank(state, 'enemy', enemy, enemy.id);
        emit(state, 'enemyFire', { id: enemy.id });
      }
      let min = spec.fireMin;
      let max = spec.fireMax;
      if (enemyFacingTarget(state, enemy)) {
        min *= 0.6;
        max *= 0.6;
      }
      enemy.fireIn = randRange(state.rng, min, max);
    }

    const moveMs = getEnemyMoveMs(state, enemy);
    enemy.moveAcc = Math.min(moveMs + 20, enemy.moveAcc + dt);
    if (enemy.moveAcc >= moveMs) {
      enemy.moveAcc = Math.max(0, enemy.moveAcc - moveMs);
      if (tryMoveTank(state, enemy, enemy.dir)) {
        const next = chooseEnemyDir(state, enemy, 0.45);
        if (next) enemy.dir = next;
      } else {
        const next = chooseEnemyDir(state, enemy, 0);
        if (next) {
          enemy.dir = next;
          tryMoveTank(state, enemy, enemy.dir);
        }
      }
    }
  }

  /* -------- 子弹 -------- */
  const snapshot = [...state.bullets];
  for (const bullet of snapshot) {
    if (!state.bullets.includes(bullet)) continue;
    bullet.acc += dt;
    let guard = 0;
    while (bullet.acc >= bullet.interval && guard < 16) {
      guard += 1;
      bullet.acc -= bullet.interval;
      const dir = DIRS[bullet.dir];
      const nx = bullet.x + dir.dx;
      const ny = bullet.y + dir.dy;
      bullet.x = nx;
      bullet.y = ny;
      if (resolveBulletCell(state, bullet, nx, ny)) {
        removeBullet(state, bullet);
        break;
      }
      if (state.status !== 'playing') break;
    }
  }

  /* -------- 补给 -------- */
  for (const pickup of [...state.pickups]) {
    pickup.ttlMs -= dt;
    if (pickup.ttlMs <= 0) {
      state.pickups.splice(state.pickups.indexOf(pickup), 1);
      emit(state, 'pickupExpire', { x: pickup.x, y: pickup.y });
      continue;
    }
    const p2 = state.player;
    if (p2 && p2.alive && p2.x < pickup.x + TANK && p2.x + TANK > pickup.x && p2.y < pickup.y + TANK && p2.y + TANK > pickup.y) {
      state.pickups.splice(state.pickups.indexOf(pickup), 1);
      applyPickup(state, pickup);
    }
  }

  /* -------- 过关判定 -------- */
  if (
    state.status === 'playing' &&
    state.queue.length === 0 &&
    state.enemies.length === 0 &&
    !state.pendingSpawn &&
    !state.holdClear
  ) {
    state.status = 'clear';
    state.clearMs = STAGE_CLEAR_MS;
    state.score += STAGE_CLEAR_BONUS;
    emit(state, 'stageClear', { stage: state.stage, bonus: STAGE_CLEAR_BONUS });
  }

  return state;
}

/* ---------------- 测试辅助 ---------------- */
export const __test__ = {
  setTile(state, x, y, tile) {
    state.tiles[y][x] = tile;
  },
  setPlayer(state, patch) {
    Object.assign(state.player, patch);
  },
  clearField(state) {
    state.enemies = [];
    state.bullets = [];
    state.pickups = [];
    state.pendingSpawn = null;
    state.queue = [];
    state.holdClear = true;
  },
  releaseClear(state) {
    state.holdClear = false;
  },
  addEnemy(state, patch = {}) {
    const spec = ENEMY[patch.type || 'A'];
    const enemy = {
      id: state.nextEnemyId,
      type: 'A',
      x: 1,
      y: 0,
      dir: 'down',
      hp: spec.hp,
      maxHp: spec.hp,
      damaged: false,
      moveAcc: 0,
      fireIn: 999999,
      ...patch
    };
    state.nextEnemyId += 1;
    state.enemies.push(enemy);
    return enemy;
  },
  addBullet(state, patch = {}) {
    const bullet = { owner: 'enemy', enemyId: null, x: 0, y: 0, dir: 'down', acc: 0, interval: ENEMY_BULLET_MS, ...patch };
    state.bullets.push(bullet);
    return bullet;
  },
  STAGE_SPECS
};
