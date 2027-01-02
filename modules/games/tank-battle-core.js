/**
 * 坦克大战（13 · TANK）纯逻辑核心 —— 砖块游戏机 9999 in 1《01 · 坦克对战》式玩法
 * 左战场 11 列 × 24 行空旷点阵区，无砖墙 / 无基地 / 无固定地图：
 * 随机刷怪 → 5 波 → BOSS → 进入下一轮循环，难度递增；战场随机掉落 6 种道具。
 * 经典 / 异变共用同一套规则，异变是高压变体（更快、同屏更多、道具更多、BOSS 半血狂暴）。
 * 敌方基础节奏整体放缓（移动 195ms / 敌弹 70ms / 开火 1950ms / 首刷 800ms / 间隔 1350ms），首波更友好。
 */

export const COLS = 11;
export const ROWS = 24;
export const SUBCELL = 4;
export const TANK = 2;

export const DIR_VEC = Object.freeze({
  up: Object.freeze({ x: 0, y: -1 }),
  right: Object.freeze({ x: 1, y: 0 }),
  down: Object.freeze({ x: 0, y: 1 }),
  left: Object.freeze({ x: -1, y: 0 })
});
export const DIR_NAMES = Object.freeze(['up', 'right', 'down', 'left']);
export const REVERSE_DIR = Object.freeze({ up: 'down', down: 'up', left: 'right', right: 'left' });

export const PLAYER_SPAWN = Object.freeze({ x: 4, y: 22 });

export const MAX_WAVE = 5;
export const WAVE_TOTALS = Object.freeze([8, 10, 12, 14, 16]);
export const WAVE_ACTIVE = Object.freeze([3, 3, 4, 4, 4]);
export const WAVE_SPEED_MUL = Object.freeze([1, 1.07, 1.14, 1.21, 1.28]);
export const WAVE_FIRE_MUL = Object.freeze([1, 0.92, 0.85, 0.78, 0.7]);
export const ROUND_SPEED_STEP = 0.06;
export const ROUND_FIRE_STEP = 0.06;
export const BOSS_HP_BASE = Object.freeze({ classic: 24, mutant: 36 });
export const BOSS_HP_PER_ROUND = 6;

export const START_LIVES = 3;
export const MAX_LIVES = 5;

export const PLAYER_MOVE_MS = 95;
export const PLAYER_FIRE_COOLDOWN_MS = 250;
export const PLAYER_BULLET_MS = 32;
export const PLAYER_BULLETS_CLASSIC = 2;
export const PLAYER_BULLETS_MUTANT = 3;
export const RESPAWN_INVULN_MS = 1500;

export const ENEMY_MOVE_MS = 195;
export const ENEMY_FIRE_BASE_MS = 1950;
export const ENEMY_BULLET_MS = 70;
export const ENEMY_SPAWN_INTERVAL_MS = 1350;
export const ENEMY_SPAWN_FIRST_MS = 800;

export const BOSS_WARN_MS = 1200;
export const WAVE_BREAK_MS = 800;
export const ROUND_BREAK_MS = 1400;
export const BANNER_MS = 800;
export const BOSS_FIRE_MS = Object.freeze({ classic: 1750, mutant: 1600 });
export const BOSS_MOVE_MS = Object.freeze({ classic: 160, mutant: 130 });
export const BOSS_TRACK_BULLET_MS = 28;
export const BOMB_BOSS_DAMAGE = 6;

export const PICKUP_TTL_MS = 10000;
export const PICKUP_SHIELD_MS = 6000;
export const PICKUP_SPEED_MS = 8000;
export const PICKUP_RAPID_MS = 8000;
export const PICKUP_FREEZE_MS = 4000;
export const PICKUP_FREEZE_BOSS_MS = 2000;
export const PICKUP_SPEED_FACTOR = 0.74;
export const PICKUP_RAPID_CD_FACTOR = 0.5;
export const PICKUP_RAPID_BULLET_FACTOR = 0.8;

export const DROP_CHANCE = Object.freeze({ classic: 0.45, mutant: 0.6 });
export const PICKUP_KINDS = Object.freeze(['shield', 'speed', 'rapid', 'freeze', 'bomb', 'oneup']);
export const PICKUP_WEIGHTS = Object.freeze({ shield: 25, speed: 20, rapid: 20, freeze: 15, bomb: 15, oneup: 5 });
export const PICKUP_LABELS = Object.freeze({
  shield: '护盾',
  speed: '加速',
  rapid: '速射',
  freeze: '冰冻',
  bomb: '炸弹',
  oneup: '加命'
});

export const SCORE_ENEMY = 100;
export const SCORE_BOSS = 1000;
export const SCORE_ROUND = 500;
export const MUTANT_SCORE_MUL = 1.5;

export const FX_DURATION = Object.freeze({ boom: 320, bigBoom: 520, spark: 150, pickup: 240, spawn: 220 });

/* ---------------- 基础工具 ---------------- */
export function createRng(seed) {
  let value = (Number(seed) >>> 0) || 0x9e3779b9;
  return function rng() {
    value ^= value << 13;
    value >>>= 0;
    value ^= value >>> 17;
    value ^= value << 5;
    value >>>= 0;
    return value / 0x100000000;
  };
}

function randFloat(rng) {
  const value = Number(rng());
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(0.999999, value));
}
function randInt(rng, maxExclusive) {
  return Math.floor(randFloat(rng) * Math.max(1, maxExclusive));
}
function randRange(rng, min, max) {
  return min + randFloat(rng) * (max - min);
}
export function emit(state, type, data = {}) {
  // type 必须放在最后：敌人数据里也有 type 字段（A/B/C/BOSS），不能覆盖事件类型
  state.events.push({ ...data, type });
}
export function drainEvents(state) {
  const events = state.events.slice();
  state.events.length = 0;
  return events;
}
export function addFx(state, kind, x, y, extra = {}) {
  state.fx.push({ kind, x, y, age: 0, duration: FX_DURATION[kind] || 240, ...extra });
}
function inBounds(x, y, w, h) {
  return x >= 0 && y >= 0 && x + w <= COLS && y + h <= ROWS;
}
function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah;
}

/* ---------------- 规格计算 ---------------- */
export function getWaveSpec(wave) {
  const index = Math.max(0, Math.min(MAX_WAVE - 1, Math.floor(wave) - 1));
  return {
    wave: index + 1,
    total: WAVE_TOTALS[index],
    activeClassic: WAVE_ACTIVE[index],
    speedMul: WAVE_SPEED_MUL[index],
    fireMul: WAVE_FIRE_MUL[index]
  };
}
export function getActiveMax(state) {
  const spec = getWaveSpec(state.wave);
  return Math.min(4, spec.activeClassic + (state.mode === 'mutant' && spec.activeClassic < 4 ? 1 : 0));
}
export function getRoundSpec(state) {
  const round = Math.max(1, Math.floor(state.round || 1));
  const mode = state.mode === 'mutant' ? 'mutant' : 'classic';
  return {
    round,
    speedScale: 1 + ROUND_SPEED_STEP * (round - 1),
    fireScale: Math.pow(1 - ROUND_FIRE_STEP, round - 1),
    bossHp: BOSS_HP_BASE[mode] + BOSS_HP_PER_ROUND * (round - 1),
    scoreMul: mode === 'mutant' ? MUTANT_SCORE_MUL : 1
  };
}
export function getBossMaxHp(round, mode = 'classic') {
  return BOSS_HP_BASE[mode === 'mutant' ? 'mutant' : 'classic'] + BOSS_HP_PER_ROUND * (Math.max(1, Math.floor(round)) - 1);
}
export function awardScore(state, base) {
  const roundSpec = getRoundSpec(state);
  return Math.round(base * roundSpec.scoreMul);
}
export function getPlayerMoveMs(state) {
  const p = state.player;
  return PLAYER_MOVE_MS * (p && p.speedMs > 0 ? PICKUP_SPEED_FACTOR : 1);
}
export function getPlayerFireCooldownMs(state) {
  const p = state.player;
  return PLAYER_FIRE_COOLDOWN_MS * (p && p.rapidMs > 0 ? PICKUP_RAPID_CD_FACTOR : 1);
}
export function getPlayerBulletCap(state) {
  const base = state.mode === 'mutant' ? PLAYER_BULLETS_MUTANT : PLAYER_BULLETS_CLASSIC;
  return base + (state.player && state.player.rapidMs > 0 ? 1 : 0);
}
export function getEnemyMoveMs(state, spec = getWaveSpec(state.wave)) {
  const roundSpec = getRoundSpec(state);
  const mutantBoost = state.mode === 'mutant' ? 1.25 : 1;
  return ENEMY_MOVE_MS / (spec.speedMul * roundSpec.speedScale * mutantBoost);
}
export function getEnemyFireInterval(state, spec = getWaveSpec(state.wave)) {
  const roundSpec = getRoundSpec(state);
  return ENEMY_FIRE_BASE_MS * spec.fireMul * roundSpec.fireScale;
}
export function getEnemyBulletMs(state) {
  return ENEMY_BULLET_MS / (state.mode === 'mutant' ? 1.25 : 1);
}
export function remainingToSpawn(state) {
  if (state.phase === 'bossWarn' || state.phase === 'boss' || state.phase === 'roundEnd') return 0;
  return Math.max(0, state.waveTotal - state.spawnedThisWave);
}
export function activeEnemyCount(state) {
  return state.enemies.filter((enemy) => !enemy.isBoss).length;
}
export function getBoss(state) {
  return state.bossEnemy && state.enemies.includes(state.bossEnemy)
    ? state.bossEnemy
    : state.enemies.find((enemy) => enemy.isBoss) || null;
}

/* ---------------- 构筑 ---------------- */
export function createPlayer() {
  return {
    x: PLAYER_SPAWN.x,
    y: PLAYER_SPAWN.y,
    dir: 'up',
    alive: true,
    invulnMs: 0,
    shieldMs: 0,
    speedMs: 0,
    rapidMs: 0,
    moveMs: 0,
    fireCdMs: 0
  };
}

export function createGame(options = {}) {
  const mode = options.mode === 'mutant' ? 'mutant' : 'classic';
  const rng = typeof options.rng === 'function' ? options.rng : createRng(options.seed ?? 0x9e3779b9);
  const state = {
    mode,
    rng,
    status: 'playing',
    overReason: null,
    score: 0,
    lives: START_LIVES,
    destroyed: 0,
    bossKills: 0,
    round: 1,
    wave: 1,
    phase: 'wave',
    phaseMs: 0,
    waveTotal: WAVE_TOTALS[0],
    spawnedThisWave: 0,
    killsThisWave: 0,
    killsThisRound: 0,
    dropsThisWave: 0,
    killsSinceDrop: 0,
    oneUpThisRound: 0,
    spawnTimerMs: ENEMY_SPAWN_FIRST_MS,
    bossEnemy: null,
    player: createPlayer(),
    enemies: [],
    bullets: [],
    pickups: [],
    fx: [],
    effects: { freezeMs: 0, freezeBossMs: 0 },
    banner: { text: 'WAVE 1', ms: BANNER_MS, totalMs: BANNER_MS },
    events: [],
    nextId: 1,
    timeMs: 0
  };
  emit(state, 'waveStart', { wave: 1, round: 1, total: state.waveTotal, mode });
  return state;
}

function nextId(state) {
  const id = state.nextId;
  state.nextId += 1;
  return id;
}

export function startWave(state, wave) {
  const w = Math.max(1, Math.min(MAX_WAVE, Math.floor(wave)));
  state.wave = w;
  state.phase = 'wave';
  state.phaseMs = 0;
  state.waveTotal = WAVE_TOTALS[w - 1];
  state.spawnedThisWave = 0;
  state.killsThisWave = 0;
  state.dropsThisWave = 0;
  state.killsSinceDrop = 0;
  state.spawnTimerMs = ENEMY_SPAWN_FIRST_MS;
  state.banner = { text: `WAVE ${w}`, ms: BANNER_MS, totalMs: BANNER_MS };
  emit(state, 'waveStart', { wave: w, round: state.round, total: state.waveTotal, mode: state.mode });
}

export function createEnemy(state, x, y, type = 'A') {
  const spec = getWaveSpec(state.wave);
  const moveMs = getEnemyMoveMs(state, spec);
  const fireMs = getEnemyFireInterval(state, spec);
  return {
    id: nextId(state),
    type,
    isBoss: false,
    x,
    y,
    dir: 'down',
    hp: 1,
    moveMs: 0,
    moveIntervalMs: moveMs,
    fireMs: randRange(state.rng, 700, 1500),
    fireIntervalMs: fireMs,
    enraged: false
  };
}

function spawnAreaFree(state, x, y) {
  const player = state.player;
  if (player && player.alive && rectsOverlap(x, y, TANK, TANK, player.x, player.y, TANK, TANK)) return false;
  for (const enemy of state.enemies) {
    if (rectsOverlap(x, y, TANK, TANK, enemy.x, enemy.y, TANK, TANK)) return false;
  }
  return true;
}

export function spawnEnemyNow(state, options = {}) {
  if (state.spawnedThisWave >= state.waveTotal) return null;
  let x = options.x;
  if (!Number.isInteger(x)) {
    x = -1;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const candidate = randInt(state.rng, COLS - TANK + 1);
      if (spawnAreaFree(state, candidate, 0)) {
        x = candidate;
        break;
      }
    }
    if (x < 0) {
      for (let candidate = 0; candidate < COLS - TANK + 1; candidate += 1) {
        if (spawnAreaFree(state, candidate, 0)) {
          x = candidate;
          break;
        }
      }
    }
    if (x < 0) return null;
  }
  const types = ['A', 'B', 'C'];
  const type = options.type || types[randInt(state.rng, types.length)];
  const enemy = createEnemy(state, x, options.y ?? 0, type);
  state.enemies.push(enemy);
  state.spawnedThisWave += 1;
  state.spawnTimerMs = state.mode === 'mutant' ? ENEMY_SPAWN_INTERVAL_MS * 0.78 : ENEMY_SPAWN_INTERVAL_MS;
  addFx(state, 'spawn', enemy.x, enemy.y);
  emit(state, 'enemySpawn', { id: enemy.id, type: enemy.type, x: enemy.x, y: enemy.y, remaining: remainingToSpawn(state) });
  return enemy;
}

export function spawnBoss(state) {
  const roundSpec = getRoundSpec(state);
  const hp = roundSpec.bossHp;
  const boss = {
    id: nextId(state),
    type: 'BOSS',
    isBoss: true,
    x: Math.floor((COLS - TANK) / 2),
    y: 1,
    dir: 'right',
    hp,
    maxHp: hp,
    moveMs: 0,
    moveIntervalMs: BOSS_MOVE_MS[state.mode] || BOSS_MOVE_MS.classic,
    fireMs: 700,
    fireIntervalMs: BOSS_FIRE_MS[state.mode] || BOSS_FIRE_MS.classic,
    fireCount: 0,
    enraged: false
  };
  state.enemies.push(boss);
  state.bossEnemy = boss;
  state.phase = 'boss';
  state.phaseMs = 0;
  state.banner = { text: 'BOSS', ms: 700, totalMs: 700 };
  addFx(state, 'spawn', boss.x, boss.y);
  emit(state, 'bossSpawn', { id: boss.id, hp, maxHp: hp, x: boss.x, y: boss.y });
  return boss;
}

function beginBossWarn(state) {
  state.phase = 'bossWarn';
  state.phaseMs = 0;
  state.banner = { text: 'WARNING', ms: BOSS_WARN_MS, totalMs: BOSS_WARN_MS };
  // BOSS 出场前保底掉一个道具（替换场上旧道具）
  spawnPickup(state, pickPickupKind(state), { count: false });
  emit(state, 'bossWarning', { round: state.round, hp: getRoundSpec(state).bossHp });
}

/* ---------------- 道具 ---------------- */
export function pickPickupKind(state) {
  const p = state.player;
  const oneUpLimit = state.mode === 'mutant' ? 2 : 1;
  const pool = [];
  for (const kind of PICKUP_KINDS) {
    if (kind === 'shield' && p && p.shieldMs > 0) continue;
    if (kind === 'speed' && p && p.speedMs > 0) continue;
    if (kind === 'rapid' && p && p.rapidMs > 0) continue;
    if (kind === 'freeze' && state.effects.freezeMs > 0) continue;
    if (kind === 'oneup' && (state.lives >= MAX_LIVES || state.oneUpThisRound >= oneUpLimit)) continue;
    pool.push(kind);
  }
  if (!pool.length) return 'bomb';
  let total = 0;
  for (const kind of pool) total += PICKUP_WEIGHTS[kind] || 0;
  let roll = randFloat(state.rng) * total;
  for (const kind of pool) {
    roll -= PICKUP_WEIGHTS[kind] || 0;
    if (roll < 0) return kind;
  }
  return pool[pool.length - 1];
}

function pickupSpotFree(state, x, y) {
  if (state.player && state.player.alive && rectsOverlap(x, y, TANK, TANK, state.player.x, state.player.y, TANK, TANK)) return false;
  for (const enemy of state.enemies) {
    if (rectsOverlap(x, y, TANK, TANK, enemy.x, enemy.y, TANK, TANK)) return false;
  }
  return true;
}

export function spawnPickup(state, kind = 'shield', options = {}) {
  let x = options.x;
  let y = options.y;
  if (!Number.isInteger(x) || !Number.isInteger(y)) {
    x = -1;
    y = -1;
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const cx = randInt(state.rng, COLS - TANK + 1);
      const cy = randRange(state.rng, 1, ROWS - TANK - 1) | 0;
      if (pickupSpotFree(state, cx, cy)) {
        x = cx;
        y = cy;
        break;
      }
    }
    if (x < 0) {
      for (let cy = 2; cy < ROWS - TANK - 1 && x < 0; cy += 1) {
        for (let cx = 0; cx <= COLS - TANK; cx += 1) {
          if (pickupSpotFree(state, cx, cy)) {
            x = cx;
            y = cy;
            break;
          }
        }
      }
    }
    if (x < 0) {
      x = 0;
      y = 2;
    }
  }
  const pickup = { id: nextId(state), kind, x, y, ttlMs: PICKUP_TTL_MS, maxTtlMs: PICKUP_TTL_MS };
  state.pickups = [pickup];
  if (kind === 'oneup') state.oneUpThisRound += 1;
  if (options.count !== false) state.dropsThisWave += 1;
  addFx(state, 'pickup', x, y);
  emit(state, 'pickupDrop', { id: pickup.id, kind, x, y });
  return pickup;
}

export function forceDropPickup(state, options = {}) {
  return spawnPickup(state, pickPickupKind(state), options);
}

function maybeDropPickup(state) {
  const specialWave = state.mode === 'mutant' && (state.wave === 3 || state.wave === 5);
  const maxDrops = specialWave ? 2 : 1;
  if (state.dropsThisWave >= maxDrops) return;
  const forcedByStreak = state.killsSinceDrop >= 4;
  const forcedSpecial = specialWave && state.dropsThisWave === 0;
  const chance = DROP_CHANCE[state.mode] ?? DROP_CHANCE.classic;
  const roll = state.killsThisWave <= 3 && randFloat(state.rng) < chance;
  if (!forcedByStreak && !forcedSpecial && !roll) return;
  spawnPickup(state, pickPickupKind(state));
  state.killsSinceDrop = 0;
}

export function applyPickup(state, pickup) {
  const kind = pickup.kind;
  const player = state.player;
  switch (kind) {
    case 'shield':
      player.shieldMs = PICKUP_SHIELD_MS;
      break;
    case 'speed':
      player.speedMs = PICKUP_SPEED_MS;
      break;
    case 'rapid':
      player.rapidMs = PICKUP_RAPID_MS;
      break;
    case 'freeze':
      state.effects.freezeMs = PICKUP_FREEZE_MS;
      state.effects.freezeBossMs = PICKUP_FREEZE_BOSS_MS;
      break;
    case 'bomb': {
      const targets = state.enemies.slice();
      for (const enemy of targets) {
        if (!state.enemies.includes(enemy)) continue;
        addFx(state, enemy.isBoss ? 'bigBoom' : 'boom', enemy.x, enemy.y, { key: enemy.type });
        damageEnemy(state, enemy, enemy.isBoss ? BOMB_BOSS_DAMAGE : 1, { drop: false });
        if (state.status !== 'playing') break;
      }
      break;
    }
    case 'oneup':
      state.lives = Math.min(MAX_LIVES, state.lives + 1);
      break;
    default:
      break;
  }
  emit(state, 'pickup', { kind, x: pickup.x, y: pickup.y });
}

/* ---------------- 坦克移动与射击 ---------------- */
function tankBlocked(state, nx, ny, ignore) {
  if (!inBounds(nx, ny, TANK, TANK)) return true;
  const player = state.player;
  if (ignore !== player && player && player.alive && rectsOverlap(nx, ny, TANK, TANK, player.x, player.y, TANK, TANK)) return true;
  for (const enemy of state.enemies) {
    if (enemy === ignore) continue;
    if (rectsOverlap(nx, ny, TANK, TANK, enemy.x, enemy.y, TANK, TANK)) return true;
  }
  return false;
}

function muzzleFor(tank, dir, extraX = 0) {
  const vec = DIR_VEC[dir];
  let x;
  let y;
  if (dir === 'up') {
    x = tank.x + extraX;
    y = tank.y - 1;
  } else if (dir === 'down') {
    x = tank.x + extraX;
    y = tank.y + TANK;
  } else if (dir === 'left') {
    x = tank.x - 1;
    y = tank.y + extraX;
  } else {
    x = tank.x + TANK;
    y = tank.y + extraX;
  }
  if (vec.y !== 0) y = tank.y + (dir === 'up' ? -1 : TANK);
  return { x, y };
}

function fireBullet(state, owner, tank, dir, options = {}) {
  let x;
  let y;
  if (options.at) {
    x = options.at.x;
    y = options.at.y;
  } else {
    const muzzle = muzzleFor(tank, dir, options.lane ?? 0);
    x = muzzle.x;
    y = muzzle.y;
  }
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  const bullet = {
    id: nextId(state),
    owner,
    x,
    y,
    prevX: x,
    prevY: y,
    dir,
    stepMs: options.stepMs || (owner === 'player' ? PLAYER_BULLET_MS : getEnemyBulletMs(state)),
    accMs: 0,
    boss: Boolean(options.boss),
    enraged: Boolean(options.enraged)
  };
  state.bullets.push(bullet);
  return bullet;
}

export function firePlayer(state) {
  const p = state.player;
  if (!p || !p.alive || p.fireCdMs > 0) return null;
  const own = state.bullets.filter((bullet) => bullet.owner === 'player').length;
  if (own >= getPlayerBulletCap(state)) return null;
  const stepMs = PLAYER_BULLET_MS * (p.rapidMs > 0 ? PICKUP_RAPID_BULLET_FACTOR : 1);
  const bullet = fireBullet(state, 'player', p, p.dir, { stepMs });
  p.fireCdMs = getPlayerFireCooldownMs(state);
  if (bullet) emit(state, 'fire', { x: bullet.x, y: bullet.y, dir: bullet.dir });
  return bullet;
}

function enemyFire(state, enemy) {
  if (enemy.isBoss) {
    const firing = fireBossBarrage(state, enemy);
    return firing;
  }
  const start = muzzleFor(enemy, enemy.dir, randInt(state.rng, TANK));
  const bullet = fireBullet(state, 'enemy', enemy, enemy.dir, { at: start });
  if (bullet) emit(state, 'enemyFire', { id: enemy.id, x: bullet.x, y: bullet.y, dir: bullet.dir });
  return bullet;
}

function clampLane(value) {
  return Math.max(0, Math.min(COLS - 1, value));
}

function fireBossBarrage(state, boss) {
  const dir = 'down';
  let fired = 0;
  const shoot = (x, extra = {}) => {
    const bullet = fireBullet(state, 'enemy', boss, dir, { at: { x: clampLane(x), y: boss.y + TANK }, boss: true, enraged: Boolean(extra.enraged) });
    if (bullet) fired += 1;
    return bullet;
  };
  boss.fireCount += 1;
  const pattern = boss.enraged ? 'enraged' : (boss.fireCount % 3 === 0 ? 'fan3' : 'single');
  if (pattern === 'single') {
    shoot(boss.x);
  } else if (pattern === 'fan3') {
    [-2, 0, 2].forEach((offset) => shoot(boss.x + offset));
  } else {
    [-4, -2, 0, 2, 4].forEach((offset) => shoot(boss.x + offset, { enraged: true }));
    // 追踪快弹：瞄准玩家当前列的两发快速弹
    const targetX = state.player ? state.player.x : boss.x;
    const fastA = shoot(targetX, { enraged: true });
    const fastB = shoot(targetX + 1, { enraged: true });
    if (fastA) fastA.stepMs = BOSS_TRACK_BULLET_MS;
    if (fastB) fastB.stepMs = BOSS_TRACK_BULLET_MS;
  }
  if (fired > 0) emit(state, 'enemyFire', { id: boss.id, boss: true, pattern, count: fired });
  return fired;
}

/* ---------------- 伤害与生命 ---------------- */
export function killNormalEnemy(state, enemy, options = {}) {
  const index = state.enemies.indexOf(enemy);
  if (index >= 0) state.enemies.splice(index, 1);
  const gain = awardScore(state, SCORE_ENEMY * state.round);
  state.score += gain;
  state.destroyed += 1;
  state.killsThisWave += 1;
  state.killsThisRound += 1;
  state.killsSinceDrop += 1;
  addFx(state, 'boom', enemy.x, enemy.y, { key: enemy.type });
  emit(state, 'enemyKilled', { id: enemy.id, type: enemy.type, x: enemy.x, y: enemy.y, score: gain, killsThisWave: state.killsThisWave });
  if (options.drop !== false && state.status === 'playing') maybeDropPickup(state);
}

export function killBoss(state, boss) {
  const index = state.enemies.indexOf(boss);
  if (index >= 0) state.enemies.splice(index, 1);
  state.bossEnemy = null;
  state.bossKills += 1;
  state.destroyed += 1;
  const killGain = awardScore(state, SCORE_BOSS * state.round);
  const bonus = awardScore(state, SCORE_ROUND * state.round);
  state.score += killGain + bonus;
  addFx(state, 'bigBoom', boss.x, boss.y, { key: 'BOSS' });
  // 清空敌方残余子弹
  state.bullets = state.bullets.filter((bullet) => bullet.owner === 'player');
  emit(state, 'bossKilled', { id: boss.id, x: boss.x, y: boss.y, score: killGain, bonus, round: state.round });
  emit(state, 'roundClear', { round: state.round, bonus, score: state.score });
  state.phase = 'roundEnd';
  state.phaseMs = 0;
  state.banner = { text: `ROUND ${state.round} CLEAR`, ms: ROUND_BREAK_MS, totalMs: ROUND_BREAK_MS };
}

export function damageEnemy(state, enemy, damage = 1, options = {}) {
  if (!state.enemies.includes(enemy)) return false;
  if (!enemy.isBoss) {
    killNormalEnemy(state, enemy, options);
    return true;
  }
  enemy.hp = Math.max(0, enemy.hp - Math.max(1, Math.floor(damage)));
  emit(state, 'bossHit', { id: enemy.id, hp: enemy.hp, maxHp: enemy.maxHp, x: enemy.x, y: enemy.y });
  if (state.mode === 'mutant' && !enemy.enraged && enemy.hp > 0 && enemy.hp <= enemy.maxHp / 2) {
    enemy.enraged = true;
    emit(state, 'bossEnrage', { id: enemy.id, hp: enemy.hp, maxHp: enemy.maxHp });
  }
  if (enemy.hp <= 0) {
    state.enemies.splice(state.enemies.indexOf(enemy), 1);
    killBoss(state, enemy);
    return true;
  }
  return false;
}

export function hitPlayer(state) {
  const p = state.player;
  if (!p || !p.alive || state.status !== 'playing') return;
  state.lives = Math.max(0, state.lives - 1);
  addFx(state, 'boom', p.x, p.y, { key: 'player' });
  state.bullets = state.bullets.filter((bullet) => bullet.owner === 'player');
  emit(state, 'playerHit', { lives: state.lives, x: p.x, y: p.y });
  if (state.lives <= 0) {
    p.alive = false;
    state.status = 'over';
    state.overReason = 'lives';
    state.phase = 'over';
    emit(state, 'over', { score: state.score, round: state.round, wave: state.wave });
    return;
  }
  p.x = PLAYER_SPAWN.x;
  p.y = PLAYER_SPAWN.y;
  p.dir = 'up';
  p.moveMs = 0;
  p.fireCdMs = 0;
  p.invulnMs = RESPAWN_INVULN_MS;
  p.shieldMs = 0;
  p.speedMs = 0;
  p.rapidMs = 0;
  state.effects.freezeMs = 0;
  state.effects.freezeBossMs = 0;
  emit(state, 'playerRespawn', { lives: state.lives });
}

/* ---------------- 子弹推进 ---------------- */
function removeBullet(state, bullet) {
  const index = state.bullets.indexOf(bullet);
  if (index >= 0) state.bullets.splice(index, 1);
}

function bulletHitsEnemy(enemy, x, y) {
  return x >= enemy.x && x < enemy.x + TANK && y >= enemy.y && y < enemy.y + TANK;
}

function advanceBullet(state, bullet) {
  const vec = DIR_VEC[bullet.dir];
  const fromX = bullet.x;
  const fromY = bullet.y;
  const nx = fromX + vec.x;
  const ny = fromY + vec.y;
  if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) {
    removeBullet(state, bullet);
    addFx(state, 'spark', nx, ny);
    emit(state, 'wallHit', { x: nx, y: ny });
    return;
  }
  const foeOwner = bullet.owner === 'player' ? 'enemy' : 'player';
  const clash = state.bullets.find((other) => {
    if (other === bullet || other.owner !== foeOwner) return false;
    if (other.x === nx && other.y === ny) return true;
    // 对穿：双方交换位置
    return other.x === fromX && other.y === fromY && other.prevX === nx && other.prevY === ny;
  });
  if (clash) {
    removeBullet(state, bullet);
    removeBullet(state, clash);
    addFx(state, 'spark', nx, ny);
    emit(state, 'bulletClash', { x: nx, y: ny });
    return;
  }
  bullet.prevX = fromX;
  bullet.prevY = fromY;
  bullet.x = nx;
  bullet.y = ny;

  if (bullet.owner === 'player') {
    const enemy = state.enemies.find((item) => bulletHitsEnemy(item, nx, ny));
    if (enemy) {
      removeBullet(state, bullet);
      addFx(state, 'spark', nx, ny);
      const boss = enemy.isBoss;
      const killed = damageEnemy(state, enemy, 1);
      if (boss && !killed) emit(state, 'bossArmorHit', { x: nx, y: ny, hp: enemy.hp });
      return;
    }
    return;
  }

  const p = state.player;
  if (p && p.alive && nx >= p.x && nx < p.x + TANK && ny >= p.y && ny < p.y + TANK) {
    removeBullet(state, bullet);
    if (p.invulnMs > 0) {
      addFx(state, 'spark', nx, ny);
      return;
    }
    if (p.shieldMs > 0) {
      addFx(state, 'spark', nx, ny);
      emit(state, 'shieldBlock', { x: nx, y: ny, kind: bullet.boss ? 'boss' : 'bullet' });
      return;
    }
    hitPlayer(state);
  }
}

/* ---------------- 更新 ---------------- */
function updatePlayer(state, dt, input) {
  const p = state.player;
  if (!p || !p.alive) return;
  p.invulnMs = Math.max(0, p.invulnMs - dt);
  p.shieldMs = Math.max(0, p.shieldMs - dt);
  p.speedMs = Math.max(0, p.speedMs - dt);
  p.rapidMs = Math.max(0, p.rapidMs - dt);
  p.fireCdMs = Math.max(0, p.fireCdMs - dt);

  const dir = input.dir;
  if (dir && DIR_VEC[dir]) {
    p.dir = dir;
    p.moveMs += dt;
    const interval = getPlayerMoveMs(state);
    if (p.moveMs >= interval) {
      p.moveMs = 0;
      const vec = DIR_VEC[dir];
      const nx = p.x + vec.x;
      const ny = p.y + vec.y;
      if (!tankBlocked(state, nx, ny, p)) {
        p.x = nx;
        p.y = ny;
      }
    }
  } else {
    p.moveMs = 0;
  }

  if (input.fire) firePlayer(state);

  // 拾取道具（2×2 重叠）
  if (state.pickups.length) {
    const picked = state.pickups.find((pickup) => rectsOverlap(p.x, p.y, TANK, TANK, pickup.x, pickup.y, TANK, TANK));
    if (picked) {
      state.pickups = state.pickups.filter((pickup) => pickup !== picked);
      applyPickup(state, picked);
    }
  }
}

function chooseEnemyDir(state, enemy) {
  const options = [];
  for (const name of DIR_NAMES) {
    if (name === REVERSE_DIR[enemy.dir]) continue;
    const vec = DIR_VEC[name];
    if (!tankBlocked(state, enemy.x + vec.x, enemy.y + vec.y, enemy)) options.push(name);
  }
  if (options.length && randFloat(state.rng) < 0.55) {
    enemy.dir = options[randInt(state.rng, options.length)];
    return;
  }
  if (!tankBlocked(state, enemy.x + DIR_VEC[enemy.dir].x, enemy.y + DIR_VEC[enemy.dir].y, enemy)) {
    if (options.length && randFloat(state.rng) < 0.25) {
      enemy.dir = options[randInt(state.rng, options.length)];
    }
    return;
  }
  const all = DIR_NAMES.filter((name) => {
    const vec = DIR_VEC[name];
    return name !== enemy.dir && !tankBlocked(state, enemy.x + vec.x, enemy.y + vec.y, enemy);
  });
  if (all.length) enemy.dir = all[randInt(state.rng, all.length)];
}

function updateEnemies(state, dt) {
  const frozen = state.effects.freezeMs > 0;
  const bossSlow = state.effects.freezeBossMs > 0;
  const spec = getWaveSpec(state.wave);
  const moveMs = getEnemyMoveMs(state, spec);
  const fireMs = getEnemyFireInterval(state, spec);

  for (const enemy of state.enemies.slice()) {
    if (!state.enemies.includes(enemy)) continue;
    if (!enemy.isBoss) {
      if (frozen) continue;
      enemy.moveMs += dt;
      while (enemy.moveMs >= enemy.moveIntervalMs) {
        enemy.moveMs -= enemy.moveIntervalMs;
        if (randFloat(state.rng) < 0.3) chooseEnemyDir(state, enemy);
        const vec = DIR_VEC[enemy.dir];
        const nx = enemy.x + vec.x;
        const ny = enemy.y + vec.y;
        if (!tankBlocked(state, nx, ny, enemy)) {
          enemy.x = nx;
          enemy.y = ny;
        } else {
          chooseEnemyDir(state, enemy);
        }
        if (state.status !== 'playing') break;
      }
      enemy.fireMs += dt;
      if (enemy.fireMs >= enemy.fireIntervalMs && state.status === 'playing') {
        enemy.fireMs = randRange(state.rng, enemy.fireIntervalMs * 0.25, enemy.fireIntervalMs * 0.55);
        enemy.fireIntervalMs = fireMs * randRange(state.rng, 0.75, 1.25);
        enemyFire(state, enemy);
      }
      continue;
    }

    // BOSS
    const slowFactor = bossSlow ? 0.5 : 1;
    enemy.moveIntervalMs = (BOSS_MOVE_MS[state.mode] || BOSS_MOVE_MS.classic) * (enemy.enraged ? 0.65 : 1);
    enemy.moveMs += dt * slowFactor;
    while (enemy.moveMs >= enemy.moveIntervalMs) {
      enemy.moveMs -= enemy.moveIntervalMs;
      const vec = DIR_VEC[enemy.dir === 'left' ? 'left' : 'right'];
      const nx = enemy.x + vec.x;
      if (nx >= 0 && nx <= COLS - TANK) enemy.x = nx;
      else enemy.dir = enemy.dir === 'left' ? 'right' : 'left';
    }
    enemy.fireIntervalMs = (BOSS_FIRE_MS[state.mode] || BOSS_FIRE_MS.classic) * (enemy.enraged ? 0.65 : 1);
    enemy.fireMs += dt * slowFactor;
    if (enemy.fireMs >= enemy.fireIntervalMs && state.status === 'playing') {
      enemy.fireMs = 0;
      enemyFire(state, enemy);
    }
  }
}

function updateBullets(state, dt) {
  const list = state.bullets.slice();
  for (const bullet of list) {
    if (!state.bullets.includes(bullet) || state.status !== 'playing') continue;
    bullet.accMs += dt;
    while (bullet.accMs >= bullet.stepMs) {
      bullet.accMs -= bullet.stepMs;
      if (!state.bullets.includes(bullet) || state.status !== 'playing') break;
      advanceBullet(state, bullet);
    }
  }
}

function updatePickups(state, dt) {
  if (!state.pickups.length) return;
  for (const pickup of state.pickups.slice()) {
    pickup.ttlMs -= dt;
    if (pickup.ttlMs <= 0) {
      state.pickups = state.pickups.filter((item) => item !== pickup);
      emit(state, 'pickupExpire', { kind: pickup.kind, x: pickup.x, y: pickup.y });
    }
  }
}

function updateEffects(state, dt) {
  state.effects.freezeMs = Math.max(0, state.effects.freezeMs - dt);
  state.effects.freezeBossMs = Math.max(0, state.effects.freezeBossMs - dt);
  if (state.banner && state.banner.ms > 0) state.banner.ms = Math.max(0, state.banner.ms - dt);
  for (const fx of state.fx) fx.age += dt;
  if (state.fx.length) state.fx = state.fx.filter((fx) => fx.age < fx.duration);
}

function updateWaveSpawning(state, dt) {
  if (state.phase !== 'wave') return;
  if (state.spawnedThisWave >= state.waveTotal) return;
  state.spawnTimerMs -= dt;
  while (state.spawnTimerMs <= 0 && state.spawnedThisWave < state.waveTotal && activeEnemyCount(state) < getActiveMax(state)) {
    const spawned = spawnEnemyNow(state);
    if (!spawned) {
      state.spawnTimerMs = 150;
      break;
    }
  }
}

function updatePhase(state, dt) {
  if (state.phase === 'break') {
    state.phaseMs += dt;
    if (state.phaseMs >= WAVE_BREAK_MS) startWave(state, state.wave + 1);
  } else if (state.phase === 'bossWarn') {
    state.phaseMs += dt;
    if (state.phaseMs >= BOSS_WARN_MS) spawnBoss(state);
    if (randFloat(state.rng) < 0.12) {
      // 警告期间随机闪烁提示位（仅视觉）
      const fx = state.fx.length;
      if (fx < 8) addFx(state, 'spark', randInt(state.rng, COLS - TANK), 1);
    }
  } else if (state.phase === 'roundEnd') {
    state.phaseMs += dt;
    if (state.phaseMs >= ROUND_BREAK_MS) {
      state.round += 1;
      state.oneUpThisRound = 0;
      state.killsThisRound = 0;
      emit(state, 'roundStart', { round: state.round });
      startWave(state, 1);
    }
  }
}

function checkWaveClear(state) {
  if (state.phase !== 'wave') return;
  if (state.spawnedThisWave < state.waveTotal || state.enemies.length > 0) return;
  const specialWave = state.mode === 'mutant' && (state.wave === 3 || state.wave === 5);
  const minDrops = specialWave ? 2 : 1;
  while (state.dropsThisWave < minDrops) {
    forceDropPickup(state);
    // 保底最多两枚：第二次直接替换场上第一枚，不影响计数流程
    if (state.dropsThisWave >= minDrops) break;
  }
  emit(state, 'waveClear', { wave: state.wave, round: state.round, next: state.wave < MAX_WAVE ? 'nextWave' : 'boss' });
  if (state.wave < MAX_WAVE) {
    state.phase = 'break';
    state.phaseMs = 0;
    state.banner = { text: `WAVE ${state.wave} CLEAR`, ms: WAVE_BREAK_MS, totalMs: WAVE_BREAK_MS };
  } else {
    beginBossWarn(state);
  }
}

const EMPTY_INPUT = Object.freeze({ dir: null, fire: false });

export function step(state, dtMs, input = EMPTY_INPUT) {
  if (!state || state.status !== 'playing') return state;
  const dt = Math.max(0, Math.min(1000, Number(dtMs) || 0));
  state.timeMs += dt;
  const control = input && typeof input === 'object'
    ? { dir: DIR_VEC[input.dir] ? input.dir : null, fire: Boolean(input.fire) }
    : { dir: null, fire: false };

  updateEffects(state, dt);
  updatePhase(state, dt);
  if (state.status !== 'playing') return state;
  updateWaveSpawning(state, dt);
  updatePlayer(state, dt, control);
  if (state.status !== 'playing') return state;
  updateEnemies(state, dt);
  if (state.status !== 'playing') return state;
  updateBullets(state, dt);
  if (state.status !== 'playing') return state;
  updatePickups(state, dt);
  checkWaveClear(state);
  return state;
}

export const __test__ = {
  randInt,
  randRange,
  randFloat,
  tankBlocked,
  muzzleFor,
  fireBullet,
  updatePhase,
  checkWaveClear,
  startWave,
  beginBossWarn,
  spawnBoss,
  advanceBullet,
  updatePlayer,
  updateEnemies,
  updateBullets,
  updatePickups,
  updateEffects,
  spawnAreaFree,
  pickupSpotFree,
  bulletHitsEnemy,
  rectsOverlap,
  inBounds
};
