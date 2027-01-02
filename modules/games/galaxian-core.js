/**
 * 小蜜蜂（14 · GALAXIAN）纯逻辑核心 —— 砖块游戏机方案 A：整块 LCD 全宽 12×22 点阵战场
 * 规则照 1979 年街机原版《Galaxian》：
 * - 46 只蜂群：2 旗舰 + 6 红护卫 + 8 紫使者 + 30 蓝工蜂，10 列 6 行梯形编队，在 12 列战场内左右横移；
 * - 炮台只能左右移动；经典同屏 1 发子弹、异变 2 发；
 * - 外侧列脱队俯冲扫射，飞出后从顶部归位；编队剩 ≤3 或蓝紫归零触发「狂暴蜂群」连续俯冲不归位；
 * - 旗舰捕获下方 3 列红护卫，带队俯冲；击毁计分 150 / 200 / 300 / 先清两护航再杀旗舰 800；
 * - 击毁飞行中旗舰全场停火 1.2 秒；护卫全灭的旗舰会逃跑并计入下一波（上限 4 架）。
 * 坐标单位统一为「格」（float），战场左上角 (0,0)，右下角 (12,22)。
 */

export const COLS = 12;
export const ROWS = 22;
export const SUBCELL = 2;

export const FORMATION_COLS = 10;
export const FORMATION_BASE_OFFSET = 1;
export const FORMATION_TOP = 1;

export const TYPES = Object.freeze(['blue', 'purple', 'red', 'flagship']);
export const TYPE_SPECS = Object.freeze({
  blue: Object.freeze({ name: '蓝蜂', formation: 30, flight: 60, diveMs: 115, shots: 2, fireMs: 640, width: 1 }),
  purple: Object.freeze({ name: '紫蜂', formation: 40, flight: 80, diveMs: 104, shots: 3, fireMs: 580, width: 1 }),
  red: Object.freeze({ name: '红护卫', formation: 50, flight: 100, diveMs: 96, shots: 3, fireMs: 540, width: 1 }),
  flagship: Object.freeze({ name: '旗舰', formation: 60, flight: 150, diveMs: 128, shots: 3, fireMs: 520, width: 1 })
});
export const FLAGSHIP_BASE_SCORE = Object.freeze({ solo: 150, oneEscort: 200, twoEscorts: 300, bothEscortsFirst: 800 });

export const START_LIVES = 3;
export const MAX_LIVES = 5;
export const EXTRA_LIFE_SCORE = 7000;
export const RESPAWN_INVULN_MS = 1500;

export const PLAYER_W = 3;
export const PLAYER_H = 2;
export const PLAYER_MOVE_MS = 80;
export const PLAYER_FIRE_COOLDOWN_MS = 160;
export const PLAYER_BULLET_MS = 30;
export const PLAYER_BULLET_W = 0.22;
export const PLAYER_BULLET_H = 0.55;
export const PLAYER_BULLETS_CLASSIC = 1;
export const PLAYER_BULLETS_MUTANT = 2;

export const ENEMY_BULLET_MS = 65;
export const ENEMY_BULLET_W = 0.24;
export const ENEMY_BULLET_H = 0.5;
export const BULLET_HIT_MARGIN = 0.12;

export const WAVE_IN_MS = 1000;
export const WAVE_IN_MS_MUTANT = 900;
export const WAVE_CLEAR_MS = 1200;
export const FORMATION_STEP_MS = 520;
export const FORMATION_STEP_MS_MIN = 340;
export const FORMATION_PAUSE_MS = 120;
export const FORMATION_OFFSET_MIN = 0;
export const FORMATION_OFFSET_MAX = 2;

export const DIVE_BASE_MS = 2600;
export const DIVE_WAVE_DECAY = 0.85;
export const DIVE_WAVE_SPEEDUP = 1.04;
export const DIVE_CAP_CLASSIC = Object.freeze([2, 3, 4, 4, 4, 4]);
export const DIVE_CAP_MUTANT = Object.freeze([3, 4, 5, 5, 5, 5]);
export const MUTANT_SPEED_MUL = 1.2;
export const MUTANT_SCORE_MUL = 1.5;
export const FLAGSHIP_REWARD_MS = 1200;
export const ESCAPE_SPEED_CELL_MS = 80;
export const SWARM_FORMATION_MAX = 3;
export const EXTRA_FLAGSHIP_MAX = 4;

export const FX_DURATION = Object.freeze({ boom: 300, bigBoom: 480, hit: 420, miss: 140, extra: 520 });

/* ---------------- 基础工具 ---------------- */
export function createRng(seed) {
  let value = (Number(seed) >>> 0) || 0x9e3779b9;
  return function next() {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function emit(state, type, data = {}) {
  state.events.push({ ...data, type });
}
export function drainEvents(state) {
  const out = state.events;
  state.events = [];
  return out;
}

export function addFx(state, kind, x, y, extra = {}) {
  state.fx.push({ kind, x, y, ms: FX_DURATION[kind] || 260, dur: FX_DURATION[kind] || 260, ...extra });
}

/* ---------------- 规格 ---------------- */
export function isMutant(state) {
  return state.mode === 'mutant';
}
export function getPlayerBulletCap(state) {
  return isMutant(state) ? PLAYER_BULLETS_MUTANT : PLAYER_BULLETS_CLASSIC;
}
export function getWaveSpeedMul(state) {
  return Math.pow(DIVE_WAVE_SPEEDUP, Math.max(0, state.wave - 1));
}
export function getDiveSpeedMs(state, type) {
  const spec = TYPE_SPECS[type] || TYPE_SPECS.blue;
  const mutant = isMutant(state) ? MUTANT_SPEED_MUL : 1;
  const wave = getWaveSpeedMul(state);
  return spec.diveMs / (mutant * wave);
}
export function getEnemyBulletMs(state) {
  return ENEMY_BULLET_MS / (isMutant(state) ? MUTANT_SPEED_MUL : 1) / Math.sqrt(getWaveSpeedMul(state));
}
export function getDiveIntervalMs(state) {
  const base = DIVE_BASE_MS * Math.pow(DIVE_WAVE_DECAY, Math.max(0, state.wave - 1));
  return base * (isMutant(state) ? 0.8 : 1);
}
export function getDiveCap(state) {
  const wave = clamp(Math.floor(state.wave || 1), 1, 6);
  const table = isMutant(state) ? DIVE_CAP_MUTANT : DIVE_CAP_CLASSIC;
  return table[wave - 1];
}
export function getFormationStepMs(state) {
  const total = Math.max(1, state.waveTotal || 46);
  const alive = countFormation(state);
  const cleared = clamp(1 - alive / total, 0, 1);
  // 每清掉 1/4 提速约 10%（即 cleared × 40%），清空时触底 340ms/格
  return Math.max(FORMATION_STEP_MS_MIN, FORMATION_STEP_MS * (1 - cleared * 0.4));
}
export function getWaveInMs(state) {
  return isMutant(state) ? WAVE_IN_MS_MUTANT : WAVE_IN_MS;
}
export function getScoreMul(state) {
  return isMutant(state) ? MUTANT_SCORE_MUL : 1;
}
export function awardScore(state, base) {
  const gained = Math.round(base * getScoreMul(state));
  state.score += gained;
  checkExtraLife(state);
  return gained;
}
export function checkExtraLife(state) {
  if (!state.extraLifeAwarded && state.score >= EXTRA_LIFE_SCORE) {
    state.extraLifeAwarded = true;
    if (state.lives < MAX_LIVES) {
      state.lives += 1;
      emit(state, 'extraLife', { lives: state.lives, score: state.score });
      addFx(state, 'extra', state.player.x + PLAYER_W / 2, state.player.y - 1.2);
    }
  }
}

export function formationHome(state, enemy) {
  return {
    x: state.formationOffset + enemy.col,
    y: FORMATION_TOP + enemy.row
  };
}
export function flagshipZoneCols(col) {
  if (col === 4) return [2, 3, 4];
  if (col === 5) return [5, 6, 7];
  return [];
}
export function findOwnerFlagship(state, red) {
  for (const enemy of state.enemies) {
    if (enemy.type !== 'flagship' || !enemy.hasZone) continue;
    if (flagshipZoneCols(enemy.col).includes(red.col)) return enemy;
  }
  return null;
}
export function isCaptured(state, enemy) {
  if (enemy.type !== 'red' || enemy.phase !== 'formation') return false;
  return Boolean(findOwnerFlagship(state, enemy));
}
export function isEnemyInFormation(enemy) {
  return enemy && enemy.phase === 'formation';
}
export function countFormation(state) {
  let n = 0;
  for (const enemy of state.enemies) if (enemy.phase === 'formation') n += 1;
  return n;
}
export function countActiveDivers(state) {
  let n = 0;
  for (const enemy of state.enemies) if (enemy.phase === 'dive' || enemy.phase === 'swarm') n += 1;
  return n;
}
export function formationLevelCounts(state) {
  const out = { blue: 0, purple: 0, red: 0, flagship: 0 };
  for (const enemy of state.enemies) if (enemy.phase === 'formation') out[enemy.type] += 1;
  return out;
}
export function isSwarmCondition(state) {
  const counts = formationLevelCounts(state);
  const total = counts.blue + counts.purple + counts.red + counts.flagship;
  if (total === 0) return false;
  return total <= SWARM_FORMATION_MAX || (counts.blue + counts.purple === 0);
}
export function isSwarm(state) {
  return Boolean(state.swarm);
}
export function getEnemyById(state, id) {
  return state.enemies.find((enemy) => enemy.id === id) || null;
}
export function getEscortAliveCount(state, flagship) {
  if (!flagship || !flagship.escortIds) return 0;
  return flagship.escortIds.filter((id) => getEnemyById(state, id)).length;
}
export function getFlagshipDiveScore(escortTotal, escortsAlive) {
  if (escortTotal >= 2 && escortsAlive === 0) return FLAGSHIP_BASE_SCORE.bothEscortsFirst;
  if (escortsAlive >= 2) return FLAGSHIP_BASE_SCORE.twoEscorts;
  if (escortsAlive === 1) return FLAGSHIP_BASE_SCORE.oneEscort;
  return FLAGSHIP_BASE_SCORE.solo;
}

/* ---------------- 创建 ---------------- */
export function createPlayer() {
  return {
    x: (COLS - PLAYER_W) / 2,
    y: ROWS - PLAYER_H,
    w: PLAYER_W,
    h: PLAYER_H,
    invulnMs: 0,
    fireCooldownMs: 0,
    moveAcc: 0
  };
}

function resetFormationState(state) {
  state.formationOffset = FORMATION_BASE_OFFSET;
  state.formationDir = 1;
  state.formationStepMs = FORMATION_STEP_MS;
  state.formationPauseMs = 0;
}

export function createFormation(state, flagshipCount = 2) {
  const count = clamp(Math.floor(flagshipCount || 2), 2, EXTRA_FLAGSHIP_MAX);
  const flagCols = count === 2 ? [4, 5] : count === 3 ? [3, 4, 5] : [3, 4, 5, 6];
  const list = [];
  for (const col of flagCols) {
    list.push({ type: 'flagship', col, row: 0, hasZone: col === 4 || col === 5 });
  }
  for (let col = 2; col <= 7; col += 1) list.push({ type: 'red', col, row: 1, hasZone: false });
  for (let col = 1; col <= 8; col += 1) list.push({ type: 'purple', col, row: 2, hasZone: false });
  for (let row = 3; row <= 5; row += 1) for (let col = 0; col <= 9; col += 1) list.push({ type: 'blue', col, row, hasZone: false });
  for (const item of list) {
    const enemy = createEnemy(state, item);
    state.enemies.push(enemy);
  }
  return list.length;
}

export function createEnemy(state, item) {
  const spec = TYPE_SPECS[item.type];
  const enemy = {
    id: state.nextId++,
    type: item.type,
    col: item.col,
    row: item.row,
    hasZone: Boolean(item.hasZone),
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    phase: 'formation',
    stage: 'formation',
    tx: 0,
    ty: 0,
    fireMs: 0,
    fireIntervalMs: spec.fireMs,
    shotsLeft: spec.shots,
    convoyLeader: 0,
    escortTotal: 0,
    escortIds: [],
    escortOf: 0,
    swarmDir: 1
  };
  const home = formationHome(state, enemy);
  enemy.x = home.x;
  enemy.y = home.y;
  return enemy;
}

export function createGame(options = {}) {
  const mode = options.mode === 'mutant' ? 'mutant' : 'classic';
  const rng = typeof options.rng === 'function' ? options.rng : createRng(options.seed);
  const state = {
    mode,
    rng,
    status: 'playing',
    phase: 'waveIn',
    phaseMs: 0,
    wave: 1,
    waveTotal: 46,
    nextFlagships: 2,
    escapedThisWave: 0,
    escortBonusTotal: 0,
    score: 0,
    lives: START_LIVES,
    destroyed: 0,
    kills: { blue: 0, purple: 0, red: 0, flagship: 0 },
    extraLifeAwarded: false,
    enemies: [],
    bullets: [],
    fx: [],
    events: [],
    nextId: 1,
    player: createPlayer(),
    formationOffset: FORMATION_BASE_OFFSET,
    formationDir: 1,
    formationStepMs: FORMATION_STEP_MS,
    formationPauseMs: 0,
    diveTimerMs: 0,
    convoyTimerMs: 0,
    flagshipRewardMs: 0,
    swarm: false,
    swarmPauseMs: 0
  };
  state.phaseMs = getWaveInMs(state);
  createFormation(state, 2);
  emit(state, 'waveStart', { wave: 1, total: 46, flagships: 2 });
  return state;
}

export function startWave(state, wave, flagshipCount = 2) {
  state.wave = wave;
  state.escapedThisWave = 0;
  state.enemies = [];
  state.bullets = [];
  state.swarm = false;
  state.swarmPauseMs = 0;
  state.flagshipRewardMs = 0;
  resetFormationState(state);
  state.phase = 'waveIn';
  state.phaseMs = getWaveInMs(state);
  createFormation(state, flagshipCount);
  state.waveTotal = countFormation(state);
  emit(state, 'waveStart', { wave, total: state.waveTotal, flagships: flagshipCount });
}

/* ---------------- 输入与子弹 ---------------- */
export function firePlayer(state) {
  const player = state.player;
  if (player.fireCooldownMs > 0) return null;
  const active = state.bullets.filter((bullet) => bullet.owner === 'player').length;
  if (active >= getPlayerBulletCap(state)) return null;
  const bullet = {
    owner: 'player',
    x: player.x + PLAYER_W / 2 - PLAYER_BULLET_W / 2,
    y: player.y - PLAYER_BULLET_H - 0.05,
    w: PLAYER_BULLET_W,
    h: PLAYER_BULLET_H,
    speedMs: PLAYER_BULLET_MS,
    hit: false
  };
  state.bullets.push(bullet);
  player.fireCooldownMs = PLAYER_FIRE_COOLDOWN_MS;
  emit(state, 'playerFire', { x: bullet.x, y: bullet.y });
  return bullet;
}

export function fireEnemyBullet(state, enemy) {
  const spec = TYPE_SPECS[enemy.type];
  const bullet = {
    owner: 'enemy',
    x: enemy.x + (enemy.w || 1) / 2 - ENEMY_BULLET_W / 2,
    y: enemy.y + (enemy.h || 1) - 0.15,
    w: ENEMY_BULLET_W,
    h: ENEMY_BULLET_H,
    speedMs: getEnemyBulletMs(state),
    from: enemy.type
  };
  state.bullets.push(bullet);
  emit(state, 'enemyFire', { x: bullet.x, y: bullet.y, from: enemy.type });
  return bullet;
}
export function getEnemyBulletInterval(enemy) {
  return enemy.fireIntervalMs || (TYPE_SPECS[enemy.type] || TYPE_SPECS.blue).fireMs;
}

/* ---------------- 碰撞 ---------------- */
export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
export function enemyHitbox(enemy) {
  const m = enemy.type === 'flagship' ? 0.06 : BULLET_HIT_MARGIN;
  return { x: enemy.x + m, y: enemy.y + m, w: 1 - m * 2, h: 1 - m * 2 };
}
export function playerHitbox(state) {
  const p = state.player;
  return { x: p.x + 0.35, y: p.y + 0.35, w: p.w - 0.7, h: p.h - 0.45 };
}

/* ---------------- 击杀 / 受击 ---------------- */
export function killEnemy(state, enemy, options = {}) {
  const index = state.enemies.indexOf(enemy);
  if (index < 0) return 0;
  const spec = TYPE_SPECS[enemy.type];
  const inFlight = options.inFlight ?? (enemy.phase !== 'formation');
  let base = spec.formation;
  let flagshipCase = null;
  if (enemy.type === 'flagship') {
    if (inFlight) {
      const escortTotal = enemy.escortTotal || 0;
      const escortsAlive = getEscortAliveCount(state, enemy);
      base = getFlagshipDiveScore(escortTotal, escortsAlive);
      flagshipCase = { escortTotal, escortsAlive, base };
      state.flagshipRewardMs = FLAGSHIP_REWARD_MS;
      emit(state, 'flagshipReward', { ms: FLAGSHIP_REWARD_MS });
    }
  } else {
    base = inFlight ? spec.flight : spec.formation;
  }
  state.enemies.splice(index, 1);
  state.destroyed += 1;
  state.kills[enemy.type] += 1;
  const gained = awardScore(state, base);
  if (options.ram || options.silent) {
    addFx(state, 'boom', enemy.x, enemy.y, { enemyType: enemy.type });
    emit(state, 'enemyDestroyed', { enemyType: enemy.type, score: 0, inFlight, x: enemy.x, y: enemy.y });
    return 0;
  }
  addFx(state, enemy.type === 'flagship' ? 'bigBoom' : 'boom', enemy.x, enemy.y, { enemyType: enemy.type });
  emit(state, 'enemyKilled', {
    enemyType: enemy.type,
    score: gained,
    baseScore: base,
    inFlight,
    x: enemy.x,
    y: enemy.y,
    flagshipCase
  });
  if (enemy.type === 'flagship' && inFlight) emit(state, 'flagshipKilled', { baseScore: base, score: gained });
  return gained;
}

export function hitPlayer(state) {
  const player = state.player;
  if (player.invulnMs > 0 || state.status !== 'playing') return false;
  state.lives -= 1;
  addFx(state, 'hit', player.x + PLAYER_W / 2, player.y + PLAYER_H / 2);
  emit(state, 'playerHit', { lives: state.lives });
  state.bullets = state.bullets.filter((bullet) => bullet.owner === 'player');
  // 掉命：清空敌弹，俯冲敌机回编队，重新判定狂暴蜂群
  state.bullets = [];
  for (const enemy of state.enemies) {
    if (enemy.phase === 'dive' || enemy.phase === 'swarm' || enemy.phase === 'escape') {
      if (enemy.phase === 'escape') {
        // 旗舰逃跑中被打断，直接退回编队原位
      }
      enemy.phase = 'formation';
      enemy.stage = 'formation';
      enemy.diving = false;
      enemy.convoyLeader = 0;
      enemy.escortTotal = 0;
      enemy.escortIds = [];
      enemy.escortOf = 0;
      const home = formationHome(state, enemy);
      enemy.x = home.x;
      enemy.y = home.y;
      enemy.fireMs = 0;
    }
  }
  state.swarm = false;
  state.swarmPauseMs = 800;
  state.flagshipRewardMs = 0;
  if (state.lives <= 0) {
    state.lives = 0;
    state.status = 'over';
    state.phase = 'over';
    emit(state, 'gameOver', { score: state.score, wave: state.wave, destroyed: state.destroyed });
    return true;
  }
  player.invulnMs = RESPAWN_INVULN_MS;
  state.diveTimerMs = Math.max(state.diveTimerMs, 900);
  emit(state, 'respawn', { lives: state.lives });
  return true;
}

/* ---------------- 俯冲启动 ---------------- */
function pickDiveTarget(state, enemy) {
  const p = state.player;
  const rng = state.rng;
  const centerPlayer = p.x + PLAYER_W / 2;
  const spread = enemy.type === 'purple' ? 2.4 : enemy.type === 'flagship' ? 0.8 : 1.5;
  const aim = centerPlayer + (rng() * 2 - 1) * spread;
  return {
    x: clamp(aim - 0.5, 0.2, COLS - 1.2),
    y: ROWS - 3.2 - rng() * 0.8
  };
}

export function launchDive(state, enemy, options = {}) {
  if (!enemy || enemy.phase !== 'formation') return false;
  const target = pickDiveTarget(state, enemy);
  enemy.phase = options.swarm ? 'swarm' : 'dive';
  enemy.stage = options.swarm ? 'swarmDown' : 'descend';
  enemy.diving = true;
  enemy.tx = target.x;
  enemy.ty = target.y;
  enemy.fireMs = 380 + state.rng() * 320;
  enemy.shotsLeft = TYPE_SPECS[enemy.type].shots;
  enemy.swarmDir = 1;
  if (options.convoyLeader) {
    enemy.convoyLeader = options.convoyLeader.id;
    enemy.escortOf = options.convoyLeader.id;
  }
  if (options.offsetX) {
    enemy.x = clamp(enemy.x + options.offsetX, 0.2, COLS - 1.2);
    enemy.tx = clamp(enemy.tx + options.offsetX, 0.2, COLS - 1.2);
  }
  emit(state, options.swarm ? 'enemySwarmDive' : 'enemyDive', {
    enemyType: enemy.type,
    id: enemy.id,
    convoyLeader: options.convoyLeader ? options.convoyLeader.id : 0
  });
  return true;
}

function eligibleOuterColumns(state) {
  const cols = new Map();
  for (const enemy of state.enemies) {
    if (enemy.phase !== 'formation') continue;
    if (enemy.type === 'flagship') continue;
    if (isCaptured(state, enemy)) continue;
    if (!cols.has(enemy.col)) cols.set(enemy.col, []);
    cols.get(enemy.col).push(enemy);
  }
  return cols;
}

export function findOuterDiveCandidate(state) {
  const cols = eligibleOuterColumns(state);
  if (!cols.size) return null;
  const sorted = [...cols.keys()].sort((a, b) => a - b);
  const edges = [];
  if (sorted.length === 1) edges.push(sorted[0]);
  else edges.push(sorted[0], sorted[sorted.length - 1]);
  const side = state.rng() < 0.5 ? 0 : edges.length - 1;
  const pool = cols.get(edges[side]);
  return pool[Math.floor(state.rng() * pool.length)] || null;
}

function startSwarm(state) {
  state.swarm = true;
  emit(state, 'swarmStart', { remaining: countFormation(state) });
  const list = state.enemies.filter((enemy) => enemy.phase === 'formation');
  for (const enemy of list) {
    enemy.escortOf = 0;
    enemy.convoyLeader = 0;
    enemy.escortTotal = 0;
    enemy.escortIds = [];
    launchDive(state, enemy, { swarm: true });
  }
}

function startConvoy(state, flagship) {
  const escortPool = state.enemies.filter((enemy) =>
    enemy.phase === 'formation'
    && enemy.type === 'red'
    && flagshipZoneCols(flagship.col).includes(enemy.col)
  );
  // 随机抽取最多 2 架护航
  for (let i = escortPool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(state.rng() * (i + 1));
    [escortPool[i], escortPool[j]] = [escortPool[j], escortPool[i]];
  }
  // 同屏俯冲上限同样约束护航编队：第 1 波经典上限 2 时旗舰只带 1 架，第 2 波起上限 ≥3 才带满 2 架
  const capacity = Math.max(0, getDiveCap(state) - countActiveDivers(state) - 1);
  const escorts = escortPool.slice(0, Math.min(2, capacity));
  flagship.escortTotal = escorts.length;
  flagship.escortIds = escorts.map((escort) => escort.id);
  launchDive(state, flagship, {});
  escorts.forEach((escort, idx) => {
    launchDive(state, escort, { convoyLeader: flagship, offsetX: (idx === 0 ? -1 : 1) * 1.1 });
  });
  emit(state, 'convoyDive', {
    flagshipId: flagship.id,
    escorts: escorts.length,
    escortIds: flagship.escortIds.slice()
  });
}

function maybeStartEscape(state) {
  if (state.swarm) return;
  for (const enemy of state.enemies) {
    if (enemy.type !== 'flagship' || enemy.phase !== 'formation' || !enemy.hasZone) continue;
    const zone = flagshipZoneCols(enemy.col);
    const escortsAlive = state.enemies.some((other) => other.type === 'red' && zone.includes(other.col));
    if (!escortsAlive) {
      enemy.phase = 'escape';
      enemy.stage = 'escape';
      enemy.diving = true;
      enemy.tx = enemy.x;
      enemy.ty = -2;
      emit(state, 'flagshipEscape', { id: enemy.id, wave: state.wave });
    }
  }
}

function beginWaveClear(state) {
  state.phase = 'waveClear';
  state.phaseMs = WAVE_CLEAR_MS;
  state.swarm = false;
  emit(state, 'waveClear', { wave: state.wave, score: state.score });
}

function beginNextWave(state) {
  const flagships = Math.min(EXTRA_FLAGSHIP_MAX, 2 + state.escapedThisWave);
  const nextWave = state.wave + 1;
  startWave(state, nextWave, flagships);
}

/* ---------------- 敌人更新 ---------------- */
function moveToward(enemy, dt, speedMs, targetX, targetY) {
  const dx = targetX - enemy.x;
  const dy = targetY - enemy.y;
  const dist = Math.hypot(dx, dy);
  const step = dt / speedMs;
  if (dist <= step || dist < 0.0001) {
    enemy.x = targetX;
    enemy.y = targetY;
    return true;
  }
  enemy.x += (dx / dist) * step;
  enemy.y += (dy / dist) * step;
  return false;
}

function updateDiver(state, enemy, dt) {
  const spec = TYPE_SPECS[enemy.type];
  const speedMs = enemy.phase === 'escape' ? ESCAPE_SPEED_CELL_MS : getDiveSpeedMs(state, enemy.type);
  enemy.x = clamp(enemy.x, -1.5, COLS + 0.5);

  if (enemy.phase === 'escape') {
    enemy.y -= dt / ESCAPE_SPEED_CELL_MS;
    if (enemy.y < -1.6) {
      const index = state.enemies.indexOf(enemy);
      if (index >= 0) state.enemies.splice(index, 1);
      state.escapedThisWave += 1;
      emit(state, 'flagshipEscaped', { wave: state.wave, carried: state.escapedThisWave });
    }
    return;
  }

  // 俯冲中开火（旗舰奖励停火 / 狂暴期间同样受限）
  if (state.flagshipRewardMs <= 0 && enemy.shotsLeft > 0) {
    const line = ROWS - 4;
    const firingOk = enemy.phase === 'swarm'
      ? enemy.y < line
      : enemy.stage === 'descend' && enemy.y < line;
    if (firingOk) {
      enemy.fireMs -= dt;
      if (enemy.fireMs <= 0) {
        enemy.shotsLeft -= 1;
        enemy.fireMs = getEnemyBulletInterval(enemy) * (0.9 + state.rng() * 0.25);
        fireEnemyBullet(state, enemy);
      }
    }
  }

  if (enemy.phase === 'swarm') {
    if (enemy.stage === 'swarmDown') {
      const arrived = moveToward(enemy, dt, speedMs, enemy.tx, enemy.ty);
      if (arrived) {
        enemy.stage = 'swarmUp';
        enemy.tx = clamp(enemy.x + (state.rng() * 2 - 1) * 2.2, 0.3, COLS - 1.3);
        enemy.ty = -1.4;
        enemy.swarmDir = -1;
      }
    } else {
      const arrived = moveToward(enemy, dt, speedMs, enemy.tx, enemy.ty);
      if (arrived) {
        enemy.stage = 'swarmDown';
        enemy.tx = clamp(state.player.x + PLAYER_W / 2 - 0.5 + (state.rng() * 2 - 1) * 2.4, 0.3, COLS - 1.3);
        enemy.ty = ROWS - 2.4 - state.rng() * 1.0;
        enemy.swarmDir = 1;
      }
    }
    return;
  }

  if (enemy.stage === 'descend') {
    const arrived = moveToward(enemy, dt, speedMs, enemy.tx, enemy.ty);
    if (arrived) {
      enemy.stage = 'ascend';
      enemy.tx = clamp(enemy.x + (state.rng() * 2 - 1) * 1.6, 0.2, COLS - 1.2);
      enemy.ty = -1.5;
    }
  } else if (enemy.stage === 'ascend') {
    const arrived = moveToward(enemy, dt, speedMs * 1.12, enemy.tx, enemy.ty);
    if (arrived || enemy.y <= -1.2) {
      enemy.stage = 'return';
      const home = formationHome(state, enemy);
      enemy.tx = home.x;
      enemy.ty = home.y;
    }
  } else if (enemy.stage === 'return') {
    const home = formationHome(state, enemy);
    enemy.tx = home.x;
    enemy.ty = home.y;
    const arrived = moveToward(enemy, dt, speedMs * 1.15, enemy.tx, enemy.ty);
    if (arrived) {
      enemy.phase = 'formation';
      enemy.stage = 'formation';
      enemy.diving = false;
      enemy.convoyLeader = 0;
      enemy.escortOf = 0;
      enemy.escortTotal = 0;
      enemy.escortIds = [];
      emit(state, 'enemyReturned', { id: enemy.id, enemyType: enemy.type });
    }
  }
}

function launchSwarmWaveLater(state) {
  state.swarmPauseMs -= 16;
}

/* ---------------- 主循环 ---------------- */
function simulate(state, dt, input) {
  if (state.status !== 'playing') return;
  const player = state.player;
  const left = Boolean(input && input.left);
  const right = Boolean(input && input.right);
  const fire = Boolean(input && input.fire);

  // 计时器
  player.invulnMs = Math.max(0, player.invulnMs - dt);
  player.fireCooldownMs = Math.max(0, player.fireCooldownMs - dt);
  state.formationPauseMs = Math.max(0, state.formationPauseMs - dt);
  state.flagshipRewardMs = Math.max(0, state.flagshipRewardMs - dt);
  for (const item of state.fx) item.ms -= dt;
  state.fx = state.fx.filter((item) => item.ms > 0);

  // 炮台左右移动
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  if (dir !== 0) {
    const delta = (dir * dt) / PLAYER_MOVE_MS;
    const before = player.x;
    player.x = clamp(player.x + delta, 0, COLS - PLAYER_W);
    if (player.x !== before) emit(state, 'playerMove', { x: player.x, dir });
  }

  // 入场阶段：只允许移动，不刷俯冲不开火
  if (state.phase === 'waveIn') {
    state.phaseMs -= dt;
    // 入场阶段编队轻微从顶部落位（仅视觉由 UI 处理）；同步编队位置给实体
    syncFormationPositions(state);
    if (state.phaseMs <= 0) {
      state.phase = 'wave';
      const interval = getDiveIntervalMs(state);
      state.diveTimerMs = interval;
      state.convoyTimerMs = interval * 1.7;
      emit(state, 'waveReady', { wave: state.wave });
    }
    return;
  }

  if (state.phase === 'waveClear') {
    state.phaseMs -= dt;
    if (state.phaseMs <= 0) beginNextWave(state);
    return;
  }
  if (state.phase !== 'wave') return;

  // 玩家开火
  if (fire) firePlayer(state);

  // 编队横移
  syncFormationPositions(state);
  const formationAlive = countFormation(state);
  if (!state.swarm && formationAlive > 0 && state.formationPauseMs <= 0) {
    state.formationStepMs -= dt;
    if (state.formationStepMs <= 0) {
      const stepMs = getFormationStepMs(state);
      state.formationStepMs += stepMs;
      let next = state.formationOffset + state.formationDir;
      if (next > FORMATION_OFFSET_MAX) {
        state.formationDir = -1;
        next = FORMATION_OFFSET_MAX - 1;
      } else if (next < FORMATION_OFFSET_MIN) {
        state.formationDir = 1;
        next = FORMATION_OFFSET_MIN + 1;
      }
      state.formationOffset = next;
      syncFormationPositions(state);
      emit(state, 'formationMove', { offset: state.formationOffset, dir: state.formationDir });
    }
  }

  // 子弹
  const nextBullets = [];
  for (const bullet of state.bullets) {
    if (bullet.owner === 'player') {
      bullet.y -= dt / bullet.speedMs;
      if (bullet.y + bullet.h < 0) {
        state.formationPauseMs = FORMATION_PAUSE_MS;
        addFx(state, 'miss', bullet.x, 0.2);
        emit(state, 'playerMiss', {});
        continue;
      }
      let hit = null;
      for (const enemy of state.enemies) {
        if (rectsOverlap(bullet, enemyHitbox(enemy))) { hit = enemy; break; }
      }
      if (hit) {
        killEnemy(state, hit, { inFlight: hit.phase !== 'formation' });
        continue;
      }
      nextBullets.push(bullet);
    } else {
      bullet.y += dt / bullet.speedMs;
      if (bullet.y > ROWS + 0.5) continue;
      const hb = playerHitbox(state);
      if (player.invulnMs <= 0 && rectsOverlap(bullet, hb)) {
        if (hitPlayer(state)) continue;
      }
      nextBullets.push(bullet);
    }
  }
  state.bullets = nextBullets;

  // 俯冲敌机移动与撞击
  for (const enemy of state.enemies.slice()) {
    if (!state.enemies.includes(enemy)) continue;
    if (enemy.phase === 'formation') continue;
    updateDiver(state, enemy, dt);
    if (!state.enemies.includes(enemy)) continue;
    if (enemy.phase !== 'formation' && enemy.phase !== 'escape' && player.invulnMs <= 0) {
      const hb = playerHitbox(state);
      if (rectsOverlap(enemyHitbox(enemy), hb)) {
        killEnemy(state, enemy, { ram: true });
        hitPlayer(state);
        if (state.status !== 'playing') return;
      }
    }
  }

  // 旗舰逃跑检查
  maybeStartEscape(state);

  // 狂暴蜂群触发
  if (!state.swarm && state.swarmPauseMs <= 0 && isSwarmCondition(state)) startSwarm(state);
  if (state.swarmPauseMs > 0) state.swarmPauseMs = Math.max(0, state.swarmPauseMs - dt);

  // 普通俯冲 / 旗舰护航编队调度
  if (!state.swarm && state.phase === 'wave' && state.flagshipRewardMs <= 0) {
    state.convoyTimerMs -= dt;
    if (state.convoyTimerMs <= 0) {
      const flagship = state.enemies.find((enemy) => enemy.type === 'flagship' && enemy.phase === 'formation');
      const flagshipBusy = state.enemies.some((enemy) => enemy.type === 'flagship' && enemy.phase === 'dive');
      if (flagship && !flagshipBusy) {
        startConvoy(state, flagship);
        state.convoyTimerMs = getDiveIntervalMs(state) * 2.1;
      } else {
        state.convoyTimerMs = 320;
      }
    }
    state.diveTimerMs -= dt;
    if (state.diveTimerMs <= 0) {
      const cap = getDiveCap(state);
      const divers = countActiveDivers(state);
      if (divers < cap) {
        const candidate = findOuterDiveCandidate(state);
        if (candidate) {
          launchDive(state, candidate, {});
          state.diveTimerMs = getDiveIntervalMs(state);
        } else {
          state.diveTimerMs = 260;
        }
      } else {
        state.diveTimerMs = 280;
      }
    }
  }

  // 波次清空
  if (state.enemies.length === 0 && state.phase === 'wave') beginWaveClear(state);
}

function syncFormationPositions(state) {
  for (const enemy of state.enemies) {
    if (enemy.phase === 'formation') {
      const home = formationHome(state, enemy);
      enemy.x = home.x;
      enemy.y = home.y;
    }
  }
}

export function step(state, dtMs, input = {}) {
  let remaining = Math.max(0, Number(dtMs) || 0);
  if (remaining === 0) {
    simulate(state, 0, input);
    return state;
  }
  let guard = 0;
  while (remaining > 0.0001 && guard < 400) {
    guard += 1;
    const dt = Math.min(16, remaining);
    remaining -= dt;
    simulate(state, dt, input);
    if (state.status !== 'playing') break;
  }
  return state;
}

export function remainingCount(state) {
  return state.enemies.length;
}
