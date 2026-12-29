/* ==========================================================================
   Module: wuyiba (吴一把 · 猫猫嘴炮对决)
   --------------------------------------------------------------------------
   A neon-alley cat trash-talk duel. Pick one of six cats, read the rival's
   wind-up, answer with the counter move inside the gold window, bank "炸毛"
   energy and fire a cat-specific ultimate. Classic is pure reads; Mutant adds
   three alley events (fog, feints, king-vs-king full energy).

   The battle rules live in pure exported helpers at the top of this file so
   they can be regression-tested in Node without a browser. The DOM controller
   only owns timers, rendering, input, audio and persistence.
   ========================================================================== */

import { initModeIndicator } from '../../shared/mode-indicator.js';
import { prefersReducedMotion } from '../../shared/dom.js';
import { readJSON, writeJSON } from '../../shared/storage.js';

export const id = 'wuyiba';
export const title = '吴一把';
export const status = 'available';

/* --------------------------------------------------------------------------
   Data & constants
   -------------------------------------------------------------------------- */

export const ULT_COST = 100;
export const ULT_WINDUP_MS = 1200;
export const BASE_ROUND_MS = 2400;
export const PERFECT_WINDOW_MS = 650;
export const FEINT_REVEAL_MS = 480;
export const TRIPLE_STEP_MS = 920;
export const DODGE_COOLDOWN = 3;
export const MEIQIU_DODGE_COOLDOWN = 2;
export const TRIPLE_THRESHOLD = 0.3;

const STORAGE = Object.freeze({
  mode: 'mod-wuyiba-mode-v1',
  cat: 'mod-wuyiba-cat-v1',
  records: 'mod-wuyiba-records-v1',
  muted: 'mod-wuyiba-muted-v1'
});

export const CATS = Object.freeze([
  {
    id: 'laowu',
    name: '老吴',
    breed: '橘猫',
    role: '均衡 · 重吼',
    accent: '#ffb35c',
    img: 'assets/wuyiba/fight-laowu.webp',
    maxHp: 100,
    quote: '“不整花活，先吼为敬。嗓门就是气势。”',
    passiveName: '嗓门大',
    passiveDesc: '「老吴！」重吼伤害 +15%，专治花里胡哨。',
    ultName: '连环老吴！',
    ultDesc: '4 连吼，每段 4 点伤害（共 16）；把对手震懵，跳过下一招。',
    ultCounter: 'hiss',
    ultCounterLabel: '哈——！',
    stats: { 气势: 100, 威力: 88, 灵巧: 58, 续航: 72 },
    tone: 220
  },
  {
    id: 'jimi',
    name: '基米',
    breed: '狸花',
    role: '灵巧 · 反击',
    accent: '#64e7ff',
    img: 'assets/wuyiba/fight-jimi.webp',
    maxHp: 92,
    quote: '“你吼任你吼，我走位之后还要还你一下。”',
    passiveName: '蛇皮走位',
    passiveDesc: '完美判定圈宽度 +15%，拆招更从容。',
    ultName: '眼镜蛇机动',
    ultDesc: '获得 2 层机动：自动闪避接下来两次攻击，并每次反击 9 点伤害。',
    ultCounter: 'sass',
    ultCounterLabel: '内个内个！',
    stats: { 气势: 92, 威力: 78, 灵巧: 96, 续航: 64 },
    tone: 330
  },
  {
    id: 'meiqiu',
    name: '煤球',
    breed: '黑猫',
    role: '诡计 · 偷能量',
    accent: '#c597ff',
    img: 'assets/wuyiba/fight-meiqiu.webp',
    maxHp: 90,
    quote: '“灯一关，你连我偷了你多少能量都看不见。”',
    passiveName: '夜行',
    passiveDesc: '走位冷却少 1 回合，只休 1 回合。',
    ultName: '午夜哈气',
    ultDesc: '造成 14 点伤害，并偷取对手最多 30 点炸毛能量归自己。',
    ultCounter: 'roar',
    ultCounterLabel: '老吴！',
    stats: { 气势: 90, 威力: 82, 灵巧: 84, 续航: 66 },
    tone: 180
  },
  {
    id: 'naigai',
    name: '奶盖',
    breed: '布偶',
    role: '续航 · 防守',
    accent: '#ff9cc8',
    img: 'assets/wuyiba/fight-naigai.webp',
    maxHp: 108,
    quote: '“别凶嘛……人家只负责美美地回血。”',
    passiveName: '优雅',
    passiveDesc: '每次完美拆招回复 2 点气势。',
    ultName: '夹子音',
    ultDesc: '回复 18 点气势，并获得 2 回合 35% 减伤护盾。',
    ultCounter: 'sass',
    ultCounterLabel: '内个内个！',
    stats: { 气势: 108, 威力: 64, 灵巧: 68, 续航: 98 },
    tone: 440
  },
  {
    id: 'orion',
    name: '奥利奥',
    breed: '奶牛猫',
    role: '连打 · 破防',
    accent: '#ffe07a',
    img: 'assets/wuyiba/fight-orion.webp',
    maxHp: 96,
    quote: '“内个内个内个！听见没有，我还能再碎一句！”',
    passiveName: '多动症',
    passiveDesc: '「内个内个！」碎嘴多打 1 段，额外 +3 伤害。',
    ultName: '天女散花',
    ultDesc: '6 段每段 4 点（共 24），无视护盾。',
    ultCounter: 'roar',
    ultCounterLabel: '老吴！',
    stats: { 气势: 96, 威力: 94, 灵巧: 60, 续航: 70 },
    tone: 380
  },
  {
    id: 'lanpang',
    name: '蓝胖',
    breed: '蓝猫',
    role: '坦克 · 控场',
    accent: '#7fb8ff',
    img: 'assets/wuyiba/fight-lanpang.webp',
    maxHp: 115,
    quote: '“你随便吼，我先站着让你打三下。”',
    passiveName: '皮糙肉厚',
    passiveDesc: '受到的所有伤害 -10%。',
    ultName: '煤气罐冲撞',
    ultDesc: '造成 18 点伤害；对手接下来 2 回合出招倒计时变慢 35%，更易完美拆招。',
    ultCounter: 'hiss',
    ultCounterLabel: '哈——！',
    stats: { 气势: 115, 威力: 86, 灵巧: 48, 续航: 88 },
    tone: 120
  }
]);

export const CAT_MAP = Object.freeze(
  Object.fromEntries(CATS.map((cat) => [cat.id, cat]))
);

/* Per-cat combat visuals & voice colour. `face` is the direction the source
   art looks towards (+1 = already facing the rival on the right). */
const CAT_VISUALS = Object.freeze({
  laowu: { sprite: 'assets/wuyiba/fight-laowu.webp', face: 1, voiceRate: 0.93, voiceFilter: 5200, entry: 'stomp' },
  jimi: { sprite: 'assets/wuyiba/fight-jimi.webp', face: 1, voiceRate: 1.05, voiceFilter: 11000, entry: 'flip' },
  meiqiu: { sprite: 'assets/wuyiba/fight-meiqiu.webp', face: 1, voiceRate: 0.9, voiceFilter: 4200, entry: 'vanish' },
  naigai: { sprite: 'assets/wuyiba/fight-naigai.webp', face: 1, voiceRate: 1.12, voiceFilter: 12500, entry: 'float' },
  orion: { sprite: 'assets/wuyiba/fight-orion.webp', face: 1, voiceRate: 1.16, voiceFilter: 11000, entry: 'bounce' },
  lanpang: { sprite: 'assets/wuyiba/fight-lanpang.webp', face: -1, voiceRate: 0.86, voiceFilter: 3600, entry: 'roll' }
});

const ARENAS = Object.freeze([
  { id: 'yard-day', name: '白天小院', src: 'assets/wuyiba/arenas/yard-day.webp', night: false },
  { id: 'concrete-day', name: '水泥院子', src: 'assets/wuyiba/arenas/concrete-day.webp', night: false },
  { id: 'street-night', name: '夜街人行道', src: 'assets/wuyiba/arenas/street-night.webp', night: true },
  { id: 'neon-alley', name: '霓虹巷口', src: 'assets/wuyiba/arenas/neon-alley.webp', night: true }
]);

const SOUND_FILES = Object.freeze({
  meowShort: 'assets/wuyiba/audio/meow-short.wav',
  meowDouble: 'assets/wuyiba/audio/meow-double.wav',
  hiss: 'assets/wuyiba/audio/hiss.wav',
  hurt: 'assets/wuyiba/audio/hurt.wav',
  yowl: 'assets/wuyiba/audio/yowl.wav',
  win: 'assets/wuyiba/audio/win.wav',
  sad: 'assets/wuyiba/audio/sad.wav',
  dodge: 'assets/wuyiba/audio/dodge.wav',
  chew: 'assets/wuyiba/audio/chew.wav',
  greetLaowu: 'assets/wuyiba/audio/greet-laowu.wav',
  greetJimi: 'assets/wuyiba/audio/greet-jimi.wav',
  greetMeiqiu: 'assets/wuyiba/audio/greet-meiqiu.wav',
  greetNaigai: 'assets/wuyiba/audio/greet-naigai.wav',
  greetOrion: 'assets/wuyiba/audio/greet-orion.wav',
  greetLanpang: 'assets/wuyiba/audio/greet-lanpang.wav'
});

const GREET_FOR_CAT = Object.freeze({
  laowu: 'greetLaowu',
  jimi: 'greetJimi',
  meiqiu: 'greetMeiqiu',
  naigai: 'greetNaigai',
  orion: 'greetOrion',
  lanpang: 'greetLanpang'
});

const VOICE_FOR_MOVE = Object.freeze({
  roar: 'meowShort',
  sass: 'meowDouble',
  hiss: 'hiss',
  dodge: 'dodge'
});

const ULT_HITS = Object.freeze({
  laowu: 4,
  jimi: 2,
  meiqiu: 2,
  naigai: 3,
  orion: 6,
  lanpang: 1
});

/* Expressive move timing: animation duration & the hold before the next
   round is dealt, so plane-ears / head-tilt / gum / hiss actually play out. */
const ACTION_MS = Object.freeze({
  roar: 1120,
  sass: 1320,
  hiss: 940,
  dodge: 980,
  hit: 560,
  reel: 700,
  ultcast: 1100
});

function actionDelayFor(moveKey) {
  if (moveKey === 'sass') return 1360;
  if (moveKey === 'roar') return 1160;
  if (moveKey === 'hiss') return 1040;
  return 1040;
}

export function pickArena(rng = Math.random, excludeId = null) {
  const pool = ARENAS.filter((arena) => arena.id !== excludeId);
  const list = pool.length ? pool : ARENAS;
  return list[Math.floor(rng() * list.length)] || list[0];
}

export const MOVES = Object.freeze({
  roar: {
    key: 'roar',
    label: '老吴！',
    short: '重吼',
    sub: '重吼 · 克碎嘴',
    glyph: '吼',
    color: '#ffb35c',
    keyLabel: '1',
    type: 'attack'
  },
  sass: {
    key: 'sass',
    label: '内个内个！',
    short: '碎嘴',
    sub: '碎嘴 · 克哈气',
    glyph: '碎',
    color: '#64e7ff',
    keyLabel: '2',
    type: 'attack'
  },
  hiss: {
    key: 'hiss',
    label: '哈——！',
    short: '哈气',
    sub: '哈气 · 克重吼',
    glyph: '哈',
    color: '#c597ff',
    keyLabel: '3',
    type: 'attack'
  },
  dodge: {
    key: 'dodge',
    label: '走位',
    short: '走位',
    sub: '闪避任意招',
    glyph: '闪',
    color: '#74ffd0',
    keyLabel: '4',
    type: 'dodge'
  }
});

export const MOVE_KEYS = Object.freeze(['roar', 'sass', 'hiss', 'dodge']);
export const ATTACK_KEYS = Object.freeze(['roar', 'sass', 'hiss']);
export const MODES = Object.freeze(['classic', 'mutant']);
const MODE_LABELS = Object.freeze({ classic: '经典', mutant: '异变' });

const MUTANT_EVENTS = Object.freeze({
  fog: {
    title: '雾行千山',
    desc: '大雾遮住招名，接下来 2 回合只能看色和图标识招。'
  },
  feint: {
    title: '眼镜蛇机动',
    desc: '假动作频出，接下来 2 回合气泡会先晃你一下再翻真招。'
  },
  kings: {
    title: '王不见王',
    desc: '双方炸毛能量瞬间充满！谁先放大招，谁就抢到先手。'
  }
});

const MOVE_COUNTER = Object.freeze({ roar: 'hiss', sass: 'roar', hiss: 'sass' });

/* --------------------------------------------------------------------------
   Pure rule helpers (exported for Node regression tests)
   -------------------------------------------------------------------------- */

export function counterOf(enemyMove) {
  return MOVE_COUNTER[enemyMove] || null;
}

export function perfectWindowFor(catId) {
  return Math.round(PERFECT_WINDOW_MS * (catId === 'jimi' ? 1.15 : 1));
}

export function isPerfectTiming(remainingMs, catId) {
  return remainingMs > 0 && remainingMs <= perfectWindowFor(catId);
}

export function createFighter(catId) {
  const cat = CAT_MAP[catId] || CATS[0];
  return {
    id: cat.id,
    cat,
    hp: cat.maxHp,
    maxHp: cat.maxHp,
    energy: 0,
    shieldTurns: 0,
    slowTurns: 0,
    stunTurns: 0,
    jimiStacks: 0
  };
}

export function createBattleState({
  playerId = 'laowu',
  enemyId = 'jimi',
  mode = 'classic',
  rng = Math.random
} = {}) {
  return {
    mode: mode === 'mutant' ? 'mutant' : 'classic',
    rng,
    round: 0,
    player: createFighter(playerId),
    enemy: createFighter(enemyId === playerId ? (playerId === 'jimi' ? 'laowu' : 'jimi') : enemyId),
    combo: 0,
    maxCombo: 0,
    perfects: 0,
    ultsUsed: 0,
    triples: 0,
    tripleUsed: false,
    tripleDone: false,
    dodgeCooldown: 0,
    fogTurns: 0,
    feintForce: 0,
    mutantEvent: null,
    mutantEventDone: false,
    forcedMutantEvent: null,
    currentRound: null,
    finished: false,
    winner: null,
    startedAt: 0,
    endedAt: 0
  };
}

export function gainEnergy(fighter, amount) {
  if (!fighter || !Number.isFinite(amount)) return 0;
  const before = fighter.energy;
  fighter.energy = Math.max(0, Math.min(ULT_COST, fighter.energy + amount));
  return fighter.energy - before;
}

export function healFighter(fighter, amount) {
  const before = fighter.hp;
  fighter.hp = Math.max(0, Math.min(fighter.maxHp, fighter.hp + amount));
  return fighter.hp - before;
}

export function applyDamage(fighter, amount) {
  const dealt = Math.max(0, Math.min(fighter.hp, Math.round(amount)));
  fighter.hp -= dealt;
  return dealt;
}

/* Incoming modifiers on the defender: Lanpang's thick hide (-10%) and
   Naigai's 2-turn shield (-35%, skipped by Orion's ultimate). */
export function incomingAdjusted(defender, amount, { ignoreShield = false } = {}) {
  if (!defender || amount <= 0) return 0;
  let value = amount;
  if (defender.id === 'lanpang') value *= 0.9;
  if (!ignoreShield && defender.shieldTurns > 0) value *= 0.65;
  return Math.max(1, Math.round(value));
}

export function outgoingDamage(attackerId, defender, moveKey, { perfect = false } = {}) {
  if (!MOVES[moveKey] || moveKey === 'dodge') return 0;
  let base = moveKey === 'roar' ? 10 : moveKey === 'sass' ? 6 : 9;
  if (attackerId === 'orion' && moveKey === 'sass') base += 3;
  if (attackerId === 'laowu' && moveKey === 'roar') base = Math.round(base * 1.15);
  if (perfect) base *= 2;
  return incomingAdjusted(defender, base);
}

function finishIfNeeded(state) {
  if (state.finished) return;
  if (state.enemy.hp <= 0) {
    state.finished = true;
    state.winner = 'player';
  } else if (state.player.hp <= 0) {
    state.finished = true;
    state.winner = 'enemy';
  }
}

function markTripleThreshold(state, result) {
  if (
    !state.finished &&
    !state.tripleUsed &&
    state.enemy.hp <= Math.floor(state.enemy.maxHp * TRIPLE_THRESHOLD)
  ) {
    state.tripleUsed = true;
    result.triggerTriple = true;
  }
}

export function prepareRound(state, { rng = state.rng || Math.random } = {}) {
  if (state.finished) return null;
  state.round += 1;
  const p = state.player;
  const e = state.enemy;

  if (state.dodgeCooldown > 0) state.dodgeCooldown -= 1;

  let round;
  if (e.stunTurns > 0) {
    e.stunTurns -= 1;
    round = {
      kind: 'stunnedEnemy',
      durationMs: 2200,
      label: '趁现在！任选一招追击'
    };
  } else if (p.stunTurns > 0) {
    p.stunTurns -= 1;
    round = {
      kind: 'stunnedPlayer',
      durationMs: 1100,
      label: '被震懵了…跳过这次出招'
    };
  } else if (e.energy >= ULT_COST) {
    round = {
      kind: 'enemyUlt',
      durationMs: ULT_WINDUP_MS,
      counter: e.cat.ultCounter,
      counterLabel: e.cat.ultCounterLabel,
      ultName: e.cat.ultName
    };
  } else {
    let event = null;
    if (state.mode === 'mutant' && !state.mutantEventDone && state.round >= 3) {
      event = state.forcedMutantEvent || ['fog', 'feint', 'kings'][Math.floor(rng() * 3)];
      state.mutantEventDone = true;
      state.mutantEvent = event;
      if (event === 'fog') state.fogTurns = 2;
      if (event === 'feint') state.feintForce = 2;
      if (event === 'kings') {
        p.energy = ULT_COST;
        e.energy = ULT_COST;
      }
    }

    const enemyMove = ATTACK_KEYS[Math.floor(rng() * ATTACK_KEYS.length)];
    let decoy = ATTACK_KEYS[Math.floor(rng() * ATTACK_KEYS.length)];
    if (decoy === enemyMove) {
      decoy = ATTACK_KEYS[(ATTACK_KEYS.indexOf(enemyMove) + 1) % ATTACK_KEYS.length];
    }
    const forcedFeint = state.feintForce > 0;
    const feint = forcedFeint || rng() < (state.mode === 'mutant' ? 0.22 : 0.12);
    if (forcedFeint) state.feintForce -= 1;

    const fog = state.fogTurns > 0;
    if (fog) state.fogTurns -= 1;

    let durationMs = BASE_ROUND_MS;
    if (e.slowTurns > 0) {
      durationMs *= 1.35;
      e.slowTurns -= 1;
    }
    if (p.slowTurns > 0) {
      durationMs *= 0.74;
      p.slowTurns -= 1;
    }

    round = {
      kind: 'normal',
      enemyMove,
      decoy,
      feint,
      fog,
      durationMs: Math.round(durationMs),
      event
    };
  }

  state.currentRound = round;
  return round;
}

function finalizeRound(state, result) {
  state.currentRound = null;
  finishIfNeeded(state);
  if (!state.finished) markTripleThreshold(state, result);
  result.ended = state.finished;
  result.winner = state.winner;
  return result;
}

/* Resolve one player action against the prepared round.
   `action` is one of MOVE_KEYS or null for a timeout. */
export function resolveRound(state, action, { perfect = false } = {}) {
  const round = state.currentRound;
  const result = {
    outcome: 'none',
    move: action,
    damageToEnemy: 0,
    damageToPlayer: 0,
    energyPlayer: 0,
    energyEnemy: 0,
    healed: 0,
    combo: state.combo,
    events: [],
    hits: [],
    triggerTriple: false,
    ended: false,
    winner: null
  };
  if (!round || state.finished) return result;

  const p = state.player;
  const e = state.enemy;

  if (round.kind === 'stunnedEnemy') {
    if (action && MOVES[action] && action !== 'dodge') {
      if (e.jimiStacks > 0) {
        e.jimiStacks -= 1;
        result.damageToPlayer = applyDamage(p, incomingAdjusted(p, 9));
        if (result.damageToPlayer > 0 && p.shieldTurns > 0) p.shieldTurns -= 1;
        result.energyPlayer = gainEnergy(p, 6);
        result.energyEnemy = gainEnergy(e, 6);
        state.combo = 0;
        result.combo = 0;
        result.outcome = 'enemyDodge';
        result.events.push('眼镜蛇机动反击！');
      } else {
        result.damageToEnemy = applyDamage(e, incomingAdjusted(e, 6));
        result.energyPlayer = gainEnergy(p, 6);
        result.outcome = 'freeHit';
        result.events.push('追击得手！');
      }
    } else {
      result.outcome = 'freeMiss';
    }
    return finalizeRound(state, result);
  }

  if (round.kind === 'stunnedPlayer') {
    result.outcome = 'stunned';
    return finalizeRound(state, result);
  }

  if (round.kind === 'enemyUlt') {
    if (action === round.counter) {
      e.energy = 0;
      result.damageToEnemy = applyDamage(e, incomingAdjusted(e, 8));
      result.energyPlayer = gainEnergy(p, 12);
      result.outcome = 'interrupt';
      result.events.push('打断大招！');
      return finalizeRound(state, result);
    }
    performEnemyUlt(state, result);
    return finalizeRound(state, result);
  }

  if (action === 'dodge') {
    if (state.dodgeCooldown > 0) {
      result.outcome = 'invalid';
      return result;
    }
    state.dodgeCooldown = p.id === 'meiqiu' ? MEIQIU_DODGE_COOLDOWN : DODGE_COOLDOWN;
    result.energyPlayer = gainEnergy(p, 10);
    result.outcome = 'dodge';
    result.events.push('走位闪避！');
    return finalizeRound(state, result);
  }

  const correct = action === counterOf(round.enemyMove);
  if (!correct) {
    if (p.jimiStacks > 0) {
      p.jimiStacks -= 1;
      result.damageToEnemy = applyDamage(e, incomingAdjusted(e, 9));
      if (result.damageToEnemy > 0 && e.shieldTurns > 0) e.shieldTurns -= 1;
      result.energyPlayer = gainEnergy(p, 6);
      result.energyEnemy = gainEnergy(e, 6);
      result.outcome = 'playerDodge';
      result.events.push('眼镜蛇机动闪避反击！');
      return finalizeRound(state, result);
    }
    result.damageToPlayer = applyDamage(
      p,
      outgoingDamage(e.id, p, round.enemyMove, { perfect: false })
    );
    if (result.damageToPlayer > 0 && p.shieldTurns > 0) p.shieldTurns -= 1;
    result.energyPlayer = gainEnergy(p, 6);
    result.energyEnemy = gainEnergy(e, 8);
    state.combo = 0;
    result.combo = 0;
    result.outcome = action ? 'wrong' : 'timeout';
    return finalizeRound(state, result);
  }

  if (e.jimiStacks > 0) {
    e.jimiStacks -= 1;
    result.damageToPlayer = applyDamage(p, incomingAdjusted(p, 9));
    if (result.damageToPlayer > 0 && p.shieldTurns > 0) p.shieldTurns -= 1;
    result.energyPlayer = gainEnergy(p, 6);
    result.energyEnemy = gainEnergy(e, 6);
    state.combo = 0;
    result.combo = 0;
    result.outcome = 'enemyDodge';
    result.events.push('眼镜蛇机动反击！');
    return finalizeRound(state, result);
  }

  result.damageToEnemy = applyDamage(
    e,
    outgoingDamage(p.id, e, action, { perfect })
  );
  if (result.damageToEnemy > 0 && e.shieldTurns > 0) e.shieldTurns -= 1;
  const gained = perfect ? 18 : 8;
  result.energyPlayer = gainEnergy(p, gained);
  result.energyEnemy = gainEnergy(e, 6);
  state.combo += 1;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  result.combo = state.combo;

  if (perfect) {
    state.perfects += 1;
    if (p.id === 'naigai') result.healed = healFighter(p, 2);
  }
  result.outcome = perfect ? 'perfect' : 'good';

  if (state.combo > 0 && state.combo % 3 === 0) {
    result.energyPlayer += gainEnergy(p, 8);
    result.events.push('连击炸毛！能量 +8');
  }

  return finalizeRound(state, result);
}

export function castPlayerUlt(state) {
  const p = state.player;
  const e = state.enemy;
  const result = {
    effect: p.cat.ultName,
    totalDamage: 0,
    hits: [],
    heal: 0,
    steal: 0,
    shield: 0,
    stun: 0,
    slow: 0,
    stacks: 0,
    events: [],
    triggerTriple: false,
    ended: false,
    winner: null
  };
  if (state.finished || p.energy < ULT_COST) return result;

  p.energy = 0;
  state.ultsUsed += 1;

  const multihit = (count, perHit, { ignoreShield = false } = {}) => {
    let total = 0;
    for (let i = 0; i < count; i += 1) {
      const dmg = ignoreShield ? incomingAdjusted(e, perHit, { ignoreShield: true }) : incomingAdjusted(e, perHit);
      const dealt = applyDamage(e, dmg);
      total += dealt;
      result.hits.push(dealt);
    }
    if (total > 0 && e.shieldTurns > 0) e.shieldTurns -= 1;
    result.totalDamage += total;
  };

  switch (p.id) {
    case 'laowu':
      multihit(4, 4);
      e.stunTurns = 1;
      result.stun = 1;
      result.events.push('对手被震懵，跳过下一招！');
      break;
    case 'jimi':
      p.jimiStacks = 2;
      result.stacks = 2;
      result.events.push('进入眼镜蛇机动：2 层自动闪避反击');
      break;
    case 'meiqiu': {
      const dealt = applyDamage(e, incomingAdjusted(e, 14));
      if (dealt > 0 && e.shieldTurns > 0) e.shieldTurns -= 1;
      result.totalDamage += dealt;
      const steal = Math.min(30, e.energy);
      e.energy -= steal;
      p.energy = 0;
      const added = gainEnergy(p, steal);
      result.steal = added;
      result.events.push(`午夜哈气偷走 ${added} 点能量！`);
      break;
    }
    case 'naigai': {
      result.heal = healFighter(p, 18);
      p.shieldTurns = 2;
      result.shield = 2;
      result.events.push('回复气势，并获得 2 回合粉色护盾');
      break;
    }
    case 'orion':
      multihit(6, 4, { ignoreShield: true });
      result.events.push('6 段天女散花，无视护盾！');
      break;
    case 'lanpang': {
      const dealt = applyDamage(e, incomingAdjusted(e, 18));
      if (dealt > 0 && e.shieldTurns > 0) e.shieldTurns -= 1;
      result.totalDamage += dealt;
      e.slowTurns = 2;
      result.slow = 2;
      result.events.push('对手接下来 2 回合出招变慢 35%');
      break;
    }
    default:
      break;
  }

  finishIfNeeded(state);
  if (!state.finished) markTripleThreshold(state, result);
  result.ended = state.finished;
  result.winner = state.winner;
  return result;
}

function performEnemyUlt(state, result) {
  const p = state.player;
  const e = state.enemy;
  result.outcome = 'enemyUlt';
  result.effect = e.cat.ultName;
  e.energy = 0;

  const multihit = (count, perHit, { ignoreShield = false } = {}) => {
    let total = 0;
    for (let i = 0; i < count; i += 1) {
      const dmg = ignoreShield ? incomingAdjusted(p, perHit, { ignoreShield: true }) : incomingAdjusted(p, perHit);
      const dealt = applyDamage(p, dmg);
      total += dealt;
      result.hits.push(dealt);
    }
    if (total > 0 && p.shieldTurns > 0) p.shieldTurns -= 1;
    result.damageToPlayer += total;
  };

  switch (e.id) {
    case 'laowu':
      multihit(4, 4);
      p.stunTurns = 1;
      result.stun = 1;
      result.events.push('你被震懵了，下一回合跳过出招');
      break;
    case 'jimi':
      e.jimiStacks = 2;
      result.stacks = 2;
      result.events.push('基米进入眼镜蛇机动');
      break;
    case 'meiqiu': {
      const dealt = applyDamage(p, incomingAdjusted(p, 14));
      if (dealt > 0 && p.shieldTurns > 0) p.shieldTurns -= 1;
      result.damageToPlayer += dealt;
      const steal = Math.min(30, p.energy);
      p.energy -= steal;
      e.energy = 0;
      const added = gainEnergy(e, steal);
      result.steal = added;
      result.events.push(`煤球偷走你 ${added} 点能量`);
      break;
    }
    case 'naigai':
      result.heal = healFighter(e, 18);
      e.shieldTurns = 2;
      result.shield = 2;
      result.events.push('奶盖回血并套上护盾');
      break;
    case 'orion':
      multihit(6, 4, { ignoreShield: true });
      result.events.push('6 段天女散花，无视护盾');
      break;
    case 'lanpang': {
      const dealt = applyDamage(p, incomingAdjusted(p, 18));
      if (dealt > 0 && p.shieldTurns > 0) p.shieldTurns -= 1;
      result.damageToPlayer += dealt;
      p.slowTurns = 2;
      result.slow = 2;
      result.events.push('你的接下来 2 回合倒计时变快 26%');
      break;
    }
    default:
      break;
  }

  result.ended = state.finished;
  result.winner = state.winner;
}

export function executeEnemyUlt(state) {
  const round = state.currentRound;
  const result = {
    outcome: 'enemyUlt',
    move: null,
    damageToEnemy: 0,
    damageToPlayer: 0,
    energyPlayer: 0,
    energyEnemy: 0,
    healed: 0,
    combo: state.combo,
    events: [],
    hits: [],
    triggerTriple: false,
    ended: false,
    winner: null
  };
  if (state.finished) return result;
  if (!round || round.kind !== 'enemyUlt') {
    state.currentRound = {
      kind: 'enemyUlt',
      durationMs: ULT_WINDUP_MS,
      counter: state.enemy.cat.ultCounter,
      counterLabel: state.enemy.cat.ultCounterLabel,
      ultName: state.enemy.cat.ultName
    };
  }
  performEnemyUlt(state, result);
  return finalizeRound(state, result);
}

export function makeTripleSequence(rng = Math.random) {
  const seq = [...ATTACK_KEYS];
  for (let i = seq.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [seq[i], seq[j]] = [seq[j], seq[i]];
  }
  return seq;
}

export function applyTripleSuccess(state) {
  const result = {
    outcome: 'tripleSuccess',
    damageToEnemy: 0,
    damageToPlayer: 0,
    energyPlayer: 0,
    energyEnemy: 0,
    healed: 0,
    combo: state.combo,
    events: ['贴脸三连！'],
    triggerTriple: false,
    ended: false,
    winner: null
  };
  if (state.finished) return result;
  result.damageToEnemy = applyDamage(state.enemy, incomingAdjusted(state.enemy, 16));
  if (result.damageToEnemy > 0 && state.enemy.shieldTurns > 0) state.enemy.shieldTurns -= 1;
  result.energyPlayer = gainEnergy(state.player, 18);
  state.triples += 1;
  state.tripleDone = true;
  return finalizeRound(state, result);
}

export function applyTripleFail(state) {
  const result = {
    outcome: 'tripleFail',
    damageToEnemy: 0,
    damageToPlayer: 0,
    energyPlayer: 0,
    energyEnemy: 0,
    healed: 0,
    combo: 0,
    events: ['三连没接上，被反手挠了一下'],
    triggerTriple: false,
    ended: false,
    winner: null
  };
  if (state.finished) return result;
  state.combo = 0;
  result.damageToPlayer = applyDamage(state.player, incomingAdjusted(state.player, 6));
  if (result.damageToPlayer > 0 && state.player.shieldTurns > 0) state.player.shieldTurns -= 1;
  return finalizeRound(state, result);
}

export function computeResult(state, durationSeconds) {
  const won = state.winner === 'player';
  const hpRatio = state.player.hp / state.player.maxHp;
  let badge = '下把吴回来';
  if (won) {
    if (state.perfects >= 6) badge = '吴门宗师';
    else if (state.tripleDone) badge = '贴脸三连王';
    else if (state.ultsUsed >= 1 && state.perfects >= 3) badge = '完美拆招王';
    else badge = '巷口话事猫';
  } else if (durationSeconds >= 18) {
    badge = '铁头娃';
  } else if (state.perfects >= 3) {
    badge = '哈气大师';
  } else if (state.ultsUsed >= 1) {
    badge = '炸毛终结者';
  }
  const stars = won ? 1 + (hpRatio >= 0.45 ? 1 : 0) + (state.perfects >= 4 ? 1 : 0) : 0;
  return {
    won,
    badge,
    stars: Math.max(1, Math.min(3, stars || 1))
  };
}

export function randomOtherCat(catId, current = null, rng = Math.random) {
  const pool = CATS.map((cat) => cat.id).filter((entry) => entry !== catId && entry !== current);
  const fallback = CATS.map((cat) => cat.id).filter((entry) => entry !== catId);
  const list = pool.length ? pool : fallback;
  return list[Math.floor(rng() * list.length)] || list[0];
}

/* --------------------------------------------------------------------------
   Small helpers for DOM
   -------------------------------------------------------------------------- */

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  return `${seconds.toFixed(1)}s`;
}

function readRecords() {
  const raw = readJSON(STORAGE.records, null);
  const make = () => ({ bestTime: null, maxCombo: 0, wins: 0 });
  return {
    classic: { ...make(), ...(raw && typeof raw.classic === 'object' ? raw.classic : {}) },
    mutant: { ...make(), ...(raw && typeof raw.mutant === 'object' ? raw.mutant : {}) }
  };
}

function escapeAttr(value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function catCardsMarkup() {
  return CATS.map((cat) => `
    <button class="mod-wuyiba-cat-card" type="button" data-cat="${cat.id}" aria-pressed="false" style="--ac:${cat.accent}">
      <span class="mod-wuyiba-cat-card__top">
        <span class="mod-wuyiba-cat-card__role">${cat.role}</span>
        <span class="mod-wuyiba-cat-card__pick" data-pick-chip>选择</span>
      </span>
      <span class="mod-wuyiba-cat-card__img">
        <img src="${cat.img}" alt="${cat.name} ${cat.breed}" width="440" height="440" loading="lazy" draggable="false">
      </span>
      <span class="mod-wuyiba-cat-card__foot">
        <span class="mod-wuyiba-cat-card__name">${cat.name}<small>${cat.breed}</small></span>
        <span class="mod-wuyiba-cat-card__ult">大招<b>${cat.ultName}</b></span>
      </span>
    </button>
  `).join('');
}

function actionsMarkup() {
  return MOVE_KEYS.map((key) => {
    const move = MOVES[key];
    return `
      <button class="mod-wuyiba-action" type="button" data-move="${key}" aria-keyshortcuts="${move.keyLabel}" style="--ac:${move.color}">
        <span class="mod-wuyiba-action__key">${move.keyLabel}</span>
        <span class="mod-wuyiba-action__text"><b>${move.label}</b><span>${move.sub}</span></span>
        <span class="mod-wuyiba-action__glyph" aria-hidden="true">${move.glyph}</span>
      </button>
    `;
  }).join('');
}

const TEMPLATE = `
  <div class="mod-wuyiba-root" data-mode="classic" data-phase="select">
    <div class="mod-wuyiba-cabinet">
      <header class="mod-wuyiba-bar">
        <div class="mod-wuyiba-bar__ident">
          <span class="mod-wuyiba-bar__code">WU_YIBA.EXE // CAT_DEBATE_004</span>
          <span class="mod-wuyiba-bar__sub">吴一把 · 猫猫嘴炮对决</span>
        </div>
        <div class="mod-wuyiba-bar__controls">
          <div class="mod-wuyiba-mode-switch" role="group" aria-label="游戏模式">
            <span class="mod-wuyiba-mode-indicator" aria-hidden="true"></span>
            <button class="mod-wuyiba-mode-btn" type="button" data-mode-btn="classic" aria-pressed="true">经典</button>
            <button class="mod-wuyiba-mode-btn" type="button" data-mode-btn="mutant" aria-pressed="false">异变</button>
          </div>
          <div class="mod-wuyiba-records" aria-label="本地记录">
            <span class="mod-wuyiba-record"><i>最快获胜</i><b data-record-time>—</b></span>
            <span class="mod-wuyiba-record"><i>最高连击</i><b data-record-combo>0</b></span>
            <span class="mod-wuyiba-record"><i>胜场</i><b data-record-wins>0</b></span>
          </div>
          <button class="mod-wuyiba-icon-btn" type="button" data-sound aria-pressed="true" aria-label="切换音效">♪</button>
        </div>
      </header>

      <div class="mod-wuyiba-stage">
        <!-- ============ select scene ============ -->
        <section class="mod-wuyiba-select" data-scene="select" aria-label="选猫界面">
          <div class="mod-wuyiba-bg" aria-hidden="true"></div>
          <div class="mod-wuyiba-select-layout">
            <div class="mod-wuyiba-select-main">
              <div class="mod-wuyiba-select-head">
                <div>
                  <h3>选一只猫，<i>开吴！</i></h3>
                  <p>6 只猫 · 每只都有专属被动与炸毛大招 · 对手随机匹配，可点「换一只」</p>
                </div>
                <span class="mod-wuyiba-select-hint"><b>经典 / 异变</b> 通用选猫</span>
              </div>
              <div class="mod-wuyiba-cat-grid" data-cat-grid>${catCardsMarkup()}</div>
            </div>

            <aside class="mod-wuyiba-select-side">
              <div class="mod-wuyiba-pick" data-pick style="--ac:#ffb35c">
                <div class="mod-wuyiba-pick__top">
                  <div class="mod-wuyiba-pick__avatar"><img data-pick-img src="assets/wuyiba/fight-laowu.webp" alt="" width="440" height="440" draggable="false"></div>
                  <div class="mod-wuyiba-pick__info">
                    <span class="mod-wuyiba-pick__role" data-pick-role></span>
                    <div class="mod-wuyiba-pick__name"><span data-pick-name></span><small data-pick-breed></small></div>
                    <p class="mod-wuyiba-pick__quote" data-pick-quote></p>
                  </div>
                </div>
                <div class="mod-wuyiba-stat-grid" data-pick-stats></div>
              </div>

              <div class="mod-wuyiba-pick-abilities">
                <div class="mod-wuyiba-ability">
                  <span class="mod-wuyiba-ability__tag">被动</span><b data-pick-passive-name></b>
                  <p data-pick-passive-desc></p>
                </div>
                <div class="mod-wuyiba-ability mod-wuyiba-ability--ult">
                  <span class="mod-wuyiba-ability__tag">炸毛大招</span><b data-pick-ult-name></b>
                  <p data-pick-ult-desc></p>
                </div>
              </div>

              <div class="mod-wuyiba-select-bottom">
                <div class="mod-wuyiba-opp">
                  <div class="mod-wuyiba-opp__face"><img data-opp-img src="assets/wuyiba/fight-jimi.webp" alt="" width="440" height="440" draggable="false"></div>
                  <div class="mod-wuyiba-opp__txt"><span>本局随机对手</span><b data-opp-name></b></div>
                  <button class="mod-wuyiba-opp__swap" type="button" data-swap-opp>换一只 ↻</button>
                </div>

                <button class="mod-wuyiba-start" type="button" data-start>
                  <span class="mod-wuyiba-start__kbd">SPACE</span><b>就选它，开吴！</b><span aria-hidden="true">→</span>
                </button>
              </div>
            </aside>
          </div>
        </section>

        <!-- ============ battle scene ============ -->
        <section class="mod-wuyiba-battle" data-scene="battle" aria-label="对局" hidden>
          <div class="mod-wuyiba-battle__bg" data-arena="neon-alley" aria-hidden="true">
            <img class="mod-wuyiba-arena-img" data-arena-img src="assets/wuyiba/arenas/neon-alley.webp" alt="" width="1280" height="720" draggable="false">
          </div>
          <div class="mod-wuyiba-arena-shade" aria-hidden="true"></div>
          <div class="mod-wuyiba-ground-glow" aria-hidden="true"></div>

          <div class="mod-wuyiba-audience" aria-hidden="true">
            <svg viewBox="0 0 80 76" width="64" height="61" fill="none">
              <path d="M13 25 10 7l16 10c4-1.4 8-2 14-2s10 .6 14 2l16-10-3 18c5 5 8 11 8 18 0 15-15 25-35 25S5 58 5 43c0-7 3-13 8-18Z" fill="#f6ead8" stroke="#1a1320" stroke-width="3.2" stroke-linejoin="round"/>
              <path d="M13 25 10 7l16 10c-5 2-10 5-13 8Zm54 0 3-18-16 10c5 2 10 5 13 8Z" fill="#e8964a" stroke="#1a1320" stroke-width="3.2" stroke-linejoin="round"/>
              <path d="M34 14c4-2 8-2 12 0 1 4-2 8-6 8s-7-4-6-8Z" fill="#2b2530" stroke="#1a1320" stroke-width="2.6"/>
              <circle cx="27" cy="38" r="9" fill="#fff" stroke="#1a1320" stroke-width="3"/><circle cx="53" cy="38" r="9" fill="#fff" stroke="#1a1320" stroke-width="3"/>
              <circle cx="28" cy="39" r="3.6" fill="#15121a"/><circle cx="52" cy="39" r="3.6" fill="#15121a"/>
              <path d="m40 45-3 3 3 2 3-2-3-3Z" fill="#ff8fa8" stroke="#1a1320" stroke-width="2"/>
              <path d="M34 53c3 3 9 3 12 0" stroke="#1a1320" stroke-width="3" stroke-linecap="round"/>
              <path d="M84 56c14-8 28-10 44-5-10 1-22 6-32 13" fill="#e8964a" stroke="#1a1320" stroke-width="3" stroke-linejoin="round"/>
              <path d="M10 64c-5 5-9 11-8 17 5-2 9-6 12-10" fill="#f6ead8" stroke="#1a1320" stroke-width="2.6" stroke-linejoin="round"/>
            </svg>
            <span data-audience>吃瓜</span>
          </div>

          <div class="mod-wuyiba-hud">
            <div class="mod-wuyiba-fighter mod-wuyiba-fighter--left" data-fighter="player">
              <div class="mod-wuyiba-fighter__head"><span class="mod-wuyiba-fighter__name" data-p-name></span><span class="mod-wuyiba-fighter__tag">P1</span></div>
              <div class="mod-wuyiba-hp"><i data-p-hp-bar></i></div>
              <div class="mod-wuyiba-fighter__foot">
                <span>气势 <b data-p-hp-text></b></span>
                <span class="mod-wuyiba-pips" data-combo-pips aria-label="连击"><i></i><i></i><i></i></span>
              </div>
              <div class="mod-wuyiba-energy-row" data-p-energy-row>
                <span>炸毛能量</span><div class="mod-wuyiba-energy"><i data-p-energy-bar></i></div><b data-p-energy-text>0%</b><em data-p-max hidden>MAX</em>
              </div>
            </div>

            <div class="mod-wuyiba-round"><b data-round-label><em>ROUND</em> <strong>1</strong></b><span>CAT SHOWDOWN</span></div>

            <div class="mod-wuyiba-fighter mod-wuyiba-fighter--right" data-fighter="enemy">
              <div class="mod-wuyiba-fighter__head"><span class="mod-wuyiba-fighter__name" data-e-name></span><span class="mod-wuyiba-fighter__tag">RIVAL</span></div>
              <div class="mod-wuyiba-hp"><i data-e-hp-bar></i></div>
              <div class="mod-wuyiba-fighter__foot">
                <span>气势 <b data-e-hp-text></b></span>
                <span class="mod-wuyiba-pips" data-enemy-pips aria-label="对手连击"><i></i><i></i><i></i></span>
              </div>
              <div class="mod-wuyiba-energy-row" data-e-energy-row>
                <span>炸毛能量</span><div class="mod-wuyiba-energy"><i data-e-energy-bar></i></div><b data-e-energy-text>0%</b><em data-e-max hidden>MAX</em>
              </div>
            </div>
          </div>

          <div class="mod-wuyiba-dmg" data-dmg aria-hidden="true"></div>
          <div class="mod-wuyiba-callout" data-callout aria-hidden="true"></div>

          <div class="mod-wuyiba-bubble mod-wuyiba-bubble--me" data-my-bubble>老吴！</div>

          <div class="mod-wuyiba-bubble mod-wuyiba-bubble--enemy" data-enemy-bubble>
            <div class="mod-wuyiba-bubble__tag"><span class="mod-wuyiba-bubble__dot"></span><span data-enemy-tag>对手出招 · 看招拆招</span></div>
            <div class="mod-wuyiba-bubble__row">
              <span class="mod-wuyiba-move-glyph" data-enemy-glyph>哈</span>
              <span class="mod-wuyiba-bubble__text" data-enemy-text>哈——！</span>
              <span class="mod-wuyiba-timer" data-timer><b data-timer-text>2.4</b></span>
            </div>
          </div>

          <div class="mod-wuyiba-fighters" aria-hidden="true">
            <div class="mod-wuyiba-catrig mod-wuyiba-catrig--player" data-cat-rig="player" data-cat="laowu" data-wystate="idle">
              <div class="mod-wuyiba-catrig__shadow"></div>
              <div class="mod-wuyiba-catrig__body" data-cat-body="player">
                <div class="mod-wuyiba-catstatic" data-cat-static="player">
                  <img class="mod-wuyiba-catstatic__img" data-p-cat-img data-cat-layer="0" src="assets/wuyiba/static/laowu/idle.webp" alt="" width="1024" height="1024" draggable="false" aria-hidden="true">
                  <img class="mod-wuyiba-catstatic__img" data-cat-layer="1" src="assets/wuyiba/static/laowu/idle.webp" alt="" width="1024" height="1024" draggable="false" aria-hidden="true">
                </div>
              </div>
            </div>
            <div class="mod-wuyiba-catrig mod-wuyiba-catrig--enemy" data-cat-rig="enemy" data-cat="jimi" data-wystate="idle">
              <div class="mod-wuyiba-catrig__shadow"></div>
              <div class="mod-wuyiba-catrig__body" data-cat-body="enemy">
                <div class="mod-wuyiba-catstatic" data-cat-static="enemy">
                  <img class="mod-wuyiba-catstatic__img" data-e-cat-img data-cat-layer="0" src="assets/wuyiba/static/jimi/idle.webp" alt="" width="1024" height="1024" draggable="false" aria-hidden="true">
                  <img class="mod-wuyiba-catstatic__img" data-cat-layer="1" src="assets/wuyiba/static/jimi/idle.webp" alt="" width="1024" height="1024" draggable="false" aria-hidden="true">
                </div>
              </div>
            </div>
          </div>
          <div class="mod-wuyiba-fx-layer" data-fx-layer aria-hidden="true"></div>

          <div class="mod-wuyiba-vs" data-vs hidden aria-hidden="true">
            <div class="mod-wuyiba-vs__rays" aria-hidden="true"></div>
            <p class="mod-wuyiba-vs__kicker">MATCH FOUND <i>//</i> 匹配成功</p>
            <div class="mod-wuyiba-vs__row">
              <div class="mod-wuyiba-vs__side mod-wuyiba-vs__side--p">
                <div class="mod-wuyiba-vs__portrait"><img data-vs-p-img src="assets/wuyiba/fight-laowu.webp" alt="" width="440" height="440"></div>
                <div class="mod-wuyiba-vs__meta"><b data-vs-p-name>老吴</b><span data-vs-p-role>均衡 · 重吼</span></div>
              </div>
              <div class="mod-wuyiba-vs__burst" aria-hidden="true"><span>VS</span></div>
              <div class="mod-wuyiba-vs__side mod-wuyiba-vs__side--e">
                <div class="mod-wuyiba-vs__portrait"><img data-vs-e-img src="assets/wuyiba/fight-jimi.webp" alt="" width="440" height="440"></div>
                <div class="mod-wuyiba-vs__meta"><b data-vs-e-name>基米</b><span data-vs-e-role>灵巧 · 反击</span></div>
              </div>
            </div>
            <p class="mod-wuyiba-vs__arena"><span>场景</span><b data-vs-arena>霓虹巷口</b></p>
            <p class="mod-wuyiba-vs__skip">点击画面 / 空格 跳过进场</p>
          </div>

          <div class="mod-wuyiba-dock">
            <div class="mod-wuyiba-actions" data-actions>${actionsMarkup()}</div>
            <div class="mod-wuyiba-dock-bottom">
              <div class="mod-wuyiba-hint" data-hint>
                <span class="mod-wuyiba-hint__long">金色时机圈内按对 = <b>完美拆招 ×2</b> · 连击 3 次进入炸毛 · 键盘 1–4 出招</span>
                <span class="mod-wuyiba-hint__short">金圈 = <b>完美 ×2</b> · 连击 3 = 炸毛</span>
              </div>
              <button class="mod-wuyiba-ult" type="button" data-ult hidden>
                <span class="mod-wuyiba-ult__kbd" data-ult-kbd>空格</span>
                <b data-ult-label>炸毛大招</b>
                <span class="mod-wuyiba-ult__tag">满能量就绪</span>
              </button>
            </div>
          </div>

          <div class="mod-wuyiba-banner" data-banner hidden></div>

          <div class="mod-wuyiba-ultfx" data-ultfx hidden aria-hidden="true">
            <div class="mod-wuyiba-ultfx__bg" aria-hidden="true"></div>
            <div class="mod-wuyiba-ultfx__lines" aria-hidden="true"></div>
            <div class="mod-wuyiba-ultfx__slash" aria-hidden="true"></div>
            <div class="mod-wuyiba-ultfx__cutin">
              <div class="mod-wuyiba-ultfx__portrait"><img data-ultfx-img src="assets/wuyiba/fight-laowu.webp" alt="" width="440" height="440"></div>
              <div class="mod-wuyiba-ultfx__copy">
                <span data-ultfx-cat>老吴</span>
                <strong data-ultfx-name>连环老吴！</strong>
                <em data-ultfx-sub>炸毛大招</em>
              </div>
            </div>
            <div class="mod-wuyiba-ultfx__target"><img data-ultfx-target src="assets/wuyiba/fight-jimi.webp" alt="" width="720" height="720"></div>
            <div class="mod-wuyiba-ultfx__hits" data-ultfx-hits aria-hidden="true"></div>
            <div class="mod-wuyiba-ultfx__flash" aria-hidden="true"></div>
          </div>

          <div class="mod-wuyiba-result" data-result hidden>
            <div class="mod-wuyiba-confetti" data-confetti aria-hidden="true"></div>
            <div class="mod-wuyiba-result__scroll">
            <div class="mod-wuyiba-result__inner">
              <div class="mod-wuyiba-result__stamp" aria-hidden="true">吴一把！</div>
              <p class="mod-wuyiba-result__eyebrow" data-result-eyebrow></p>
              <h3 class="mod-wuyiba-result__title" data-result-title></h3>
              <div class="mod-wuyiba-result__stars" data-result-stars aria-label="评级"></div>
              <p class="mod-wuyiba-result__quote" data-result-quote></p>
              <dl class="mod-wuyiba-result__stats">
                <div><dt>用时</dt><dd data-result-time></dd></div>
                <div><dt>最高连击</dt><dd data-result-combo></dd></div>
                <div><dt>完美拆招</dt><dd data-result-perfect></dd></div>
                <div><dt>大招次数</dt><dd data-result-ult></dd></div>
              </dl>
              <p class="mod-wuyiba-result__last" data-result-last></p>
              <div class="mod-wuyiba-result__actions">
                <button class="mod-wuyiba-result__primary" type="button" data-again>再吴一把</button>
                <button class="mod-wuyiba-result__ghost" type="button" data-change>换猫再吴一把</button>
              </div>
            </div>
            </div>
          </div>
        </section>
      </div>

      <div class="mod-wuyiba-foot">
        <span data-foot-note>小游戏 04 / WU_YIBA.EXE · 经典模式：读招拆招，攒满能量放炸毛大招</span>
        <span class="mod-wuyiba-foot__right">6 猫 / 6 大招 · 本地记录</span>
      </div>

      <div class="mod-wuyiba-modal" data-mode-modal hidden>
        <div class="mod-wuyiba-modal__scrim" data-modal-cancel></div>
        <div class="mod-wuyiba-modal__panel" role="dialog" aria-modal="true" aria-labelledby="mod-wuyiba-modal-title" tabindex="-1">
          <p class="mod-wuyiba-modal__code">MODE_SWITCH // CONFIRM</p>
          <h3 id="mod-wuyiba-modal-title">切换模式？</h3>
          <p data-modal-copy>当前对局还在进行，切换模式会结束本局。本地记录不会受影响。</p>
          <div class="mod-wuyiba-modal__actions">
            <button class="mod-wuyiba-modal__cancel" type="button" data-modal-cancel>继续本局</button>
            <button class="mod-wuyiba-modal__accept" type="button" data-modal-accept>结束并切换</button>
          </div>
        </div>
      </div>
    </div>
  </div>
`;

/* --------------------------------------------------------------------------
   Mount
   -------------------------------------------------------------------------- */

export function mount(container) {
  const root = document.createElement('div');
  root.className = 'mod-wuyiba-mount';
  root.innerHTML = TEMPLATE;
  container.replaceChildren(root);

  const q = (selector) => root.querySelector(selector);
  const qa = (selector) => Array.from(root.querySelectorAll(selector));
  const controller = new AbortController();
  const { signal } = controller;

  const elements = {
    app: q('.mod-wuyiba-root'),
    selectScene: q('[data-scene="select"]'),
    battleScene: q('[data-scene="battle"]'),
    catGrid: q('[data-cat-grid]'),
    catCards: qa('.mod-wuyiba-cat-card'),
    pick: q('[data-pick]'),
    pickImg: q('[data-pick-img]'),
    pickRole: q('[data-pick-role]'),
    pickName: q('[data-pick-name]'),
    pickBreed: q('[data-pick-breed]'),
    pickQuote: q('[data-pick-quote]'),
    pickStats: q('[data-pick-stats]'),
    pickPassiveName: q('[data-pick-passive-name]'),
    pickPassiveDesc: q('[data-pick-passive-desc]'),
    pickUltName: q('[data-pick-ult-name]'),
    pickUltDesc: q('[data-pick-ult-desc]'),
    oppImg: q('[data-opp-img]'),
    oppName: q('[data-opp-name]'),
    swapOpp: q('[data-swap-opp]'),
    startBtn: q('[data-start]'),
    modeSwitch: q('.mod-wuyiba-mode-switch'),
    modeIndicator: q('.mod-wuyiba-mode-indicator'),
    modeButtons: qa('[data-mode-btn]'),
    soundBtn: q('[data-sound]'),
    recordTime: q('[data-record-time]'),
    recordCombo: q('[data-record-combo]'),
    recordWins: q('[data-record-wins]'),
    footNote: q('[data-foot-note]'),
    playerFighter: q('[data-fighter="player"]'),
    enemyFighter: q('[data-fighter="enemy"]'),
    pName: q('[data-p-name]'),
    eName: q('[data-e-name]'),
    pHpBar: q('[data-p-hp-bar]'),
    eHpBar: q('[data-e-hp-bar]'),
    pHpText: q('[data-p-hp-text]'),
    eHpText: q('[data-e-hp-text]'),
    pEnergyRow: q('[data-p-energy-row]'),
    eEnergyRow: q('[data-e-energy-row]'),
    pEnergyBar: q('[data-p-energy-bar]'),
    eEnergyBar: q('[data-e-energy-bar]'),
    pEnergyText: q('[data-p-energy-text]'),
    eEnergyText: q('[data-e-energy-text]'),
    pMax: q('[data-p-max]'),
    eMax: q('[data-e-max]'),
    comboPips: qa('[data-combo-pips] i'),
    enemyPips: qa('[data-enemy-pips] i'),
    roundLabel: q('[data-round-label]'),
    dmg: q('[data-dmg]'),
    callout: q('[data-callout]'),
    myBubble: q('[data-my-bubble]'),
    enemyBubble: q('[data-enemy-bubble]'),
    enemyTag: q('[data-enemy-tag]'),
    enemyText: q('[data-enemy-text]'),
    enemyGlyph: q('[data-enemy-glyph]'),
    timer: q('[data-timer]'),
    timerText: q('[data-timer-text]'),
    actions: qa('.mod-wuyiba-action'),
    dodgeBtn: q('[data-move="dodge"]'),
    hint: q('[data-hint]'),
    ultBtn: q('[data-ult]'),
    ultKbd: q('[data-ult-kbd]'),
    ultLabel: q('[data-ult-label]'),
    banner: q('[data-banner]'),
    result: q('[data-result]'),
    resultEyebrow: q('[data-result-eyebrow]'),
    resultTitle: q('[data-result-title]'),
    resultStars: q('[data-result-stars]'),
    resultQuote: q('[data-result-quote]'),
    resultTime: q('[data-result-time]'),
    resultCombo: q('[data-result-combo]'),
    resultPerfect: q('[data-result-perfect]'),
    resultUlt: q('[data-result-ult]'),
    resultLast: q('[data-result-last]'),
    againBtn: q('[data-again]'),
    changeBtn: q('[data-change]'),
    audience: q('[data-audience]'),
    confetti: q('[data-confetti]'),
    battleBg: q('.mod-wuyiba-battle__bg'),
    arenaImg: q('[data-arena-img]'),
    pCatRig: q('[data-cat-rig="player"]'),
    eCatRig: q('[data-cat-rig="enemy"]'),
    pCatBody: q('[data-cat-body="player"]'),
    eCatBody: q('[data-cat-body="enemy"]'),
    pCatImg: q('[data-p-cat-img]'),
    eCatImg: q('[data-e-cat-img]'),
    pCatHead: q('[data-p-cat-head]'),
    eCatHead: q('[data-e-cat-head]'),
    pCatGag: q('.mod-wuyiba-catrig--player [data-cat-gag]'),
    eCatGag: q('.mod-wuyiba-catrig--enemy [data-cat-gag]'),
    fxLayer: q('[data-fx-layer]'),
    vs: q('[data-vs]'),
    vsPImg: q('[data-vs-p-img]'),
    vsEName: q('[data-vs-e-name]'),
    vsPName: q('[data-vs-p-name]'),
    vsPRole: q('[data-vs-p-role]'),
    vsERole: q('[data-vs-e-role]'),
    vsEImg: q('[data-vs-e-img]'),
    vsArena: q('[data-vs-arena]'),
    ultfx: q('[data-ultfx]'),
    ultfxImg: q('[data-ultfx-img]'),
    ultfxTarget: q('[data-ultfx-target]'),
    ultfxCat: q('[data-ultfx-cat]'),
    ultfxName: q('[data-ultfx-name]'),
    ultfxSub: q('[data-ultfx-sub]'),
    ultfxHits: q('[data-ultfx-hits]'),
    resultInner: q('.mod-wuyiba-result__inner'),
    modal: q('[data-mode-modal]'),
    modalPanel: q('.mod-wuyiba-modal__panel'),
    modalCopy: q('[data-modal-copy]'),
    modalCancelBtns: qa('[data-modal-cancel]'),
    modalAccept: q('[data-modal-accept]'),
    cabinet: q('.mod-wuyiba-cabinet')
  };

  /* ---------- persistent state ---------- */
  const savedMode = readJSON(STORAGE.mode, 'classic');
  let mode = MODES.includes(savedMode) ? savedMode : 'classic';
  const savedCat = readJSON(STORAGE.cat, 'laowu');
  let selectedCat = CAT_MAP[savedCat] ? savedCat : 'laowu';
  let enemyCat = randomOtherCat(selectedCat);
  let muted = readJSON(STORAGE.muted, false) === true;
  let records = readRecords();

  let battle = null;
  let phase = 'select'; // select | intro | round | enemyUlt | triple | transition | ult | result
  let roundInfo = null; // { kind, endsAt, durationMs, ... }
  let tripleSeq = null;
  let tripleIndex = 0;
  let matchStartedAt = 0;
  let lastEventText = '';
  let pendingMode = null;
  let disposed = false;
  let paused = false;
  let pausedFromApp = false;
  let pausedByHidden = false;
  let savedRemaining = 0;
  let tickHandle = 0;
  let lastTimerText = '';
  let lastPerfectState = false;
  let lastFeintReveal = false;
  let feintTaskId = 0;
  let revealTaskId = 0;
  let audioCtx = null;
  let resizeTimer = 0;
  let resultFocusPrev = null;
  let currentArena = ARENAS[3];
  let lastArenaId = null;
  let audioBuffers = new Map();
  let audioLoading = false;
  let pendingVoice = null;
  let audioUnlocked = false;
  let resultSettleTimer = 0;
  let resultRevealTimer = 0;
  let ultFinish = null;
  const activeSources = new Set();
  const lastVoiceAt = new Map();
  const rigAnims = new Map();

  const tasks = new Map();
  let taskSeq = 0;
  const timers = new Set();

  function later(fn, ms) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
    return timer;
  }

  function clearLater(timer) {
    if (!timer) return;
    window.clearTimeout(timer);
    timers.delete(timer);
  }

  /* ---------- task scheduler (pausable for confirm dialogs / hidden tabs) ---------- */
  function schedule(fn, ms) {
    taskSeq += 1;
    const task = { id: taskSeq, fn, remaining: Math.max(0, ms), dueAt: paused ? 0 : performance.now() + ms, handle: 0 };
    tasks.set(task.id, task);
    if (!paused) armTask(task);
    return task.id;
  }

  function armTask(task) {
    task.dueAt = performance.now() + task.remaining;
    task.handle = window.setTimeout(() => {
      if (disposed || !tasks.has(task.id)) return;
      tasks.delete(task.id);
      task.fn();
    }, task.remaining);
  }

  function cancelTasks() {
    tasks.forEach((task) => {
      if (task.handle) window.clearTimeout(task.handle);
    });
    tasks.clear();
    taskSeq = 0;
  }

  function pauseAll() {
    if (paused) return;
    paused = true;
    tasks.forEach((task) => {
      if (task.handle) {
        window.clearTimeout(task.handle);
        task.handle = 0;
        task.remaining = Math.max(0, task.dueAt - performance.now());
      }
    });
    if (roundInfo && isCountingPhase(phase)) {
      savedRemaining = Math.max(0, roundInfo.endsAt - performance.now());
    }
    stopTick();
  }

  function resumeAll() {
    if (!paused) return;
    paused = false;
    tasks.forEach((task) => {
      if (!task.handle) armTask(task);
    });
    if (roundInfo && isCountingPhase(phase)) {
      roundInfo.endsAt = performance.now() + savedRemaining;
      startTick();
    }
  }

  function isCountingPhase(value) {
    return value === 'round' || value === 'enemyUlt' || value === 'triple';
  }

  /* ---------- audio ---------- */
  function ensureAudio() {
    if (muted) return null;
    try {
      if (!audioCtx) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        audioCtx = new AudioCtor();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch (error) {
      return null;
    }
  }

  function tone(freq, duration, { type = 'sine', gain = 0.035, delay = 0, endFreq = 0 } = {}) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function playSfx(name, options = {}) {
    if (muted) return;
    const toneBase = CAT_MAP[options.catId]?.tone || 260;
    switch (name) {
      case 'click':
        tone(toneBase, 0.055, { type: 'triangle', gain: 0.025 });
        break;
      case 'good':
        tone(toneBase * 1.35, 0.1, { type: 'triangle', gain: 0.04 });
        tone(toneBase * 1.8, 0.12, { type: 'sine', gain: 0.03, delay: 0.05 });
        break;
      case 'perfect':
        tone(toneBase * 1.5, 0.12, { type: 'square', gain: 0.028 });
        tone(toneBase * 2.1, 0.16, { type: 'triangle', gain: 0.04, delay: 0.06 });
        tone(toneBase * 2.6, 0.18, { type: 'sine', gain: 0.035, delay: 0.13 });
        break;
      case 'hit':
        tone(toneBase * 0.75, 0.16, { type: 'sawtooth', gain: 0.045, endFreq: toneBase * 0.4 });
        break;
      case 'dodge':
        tone(toneBase * 1.7, 0.09, { type: 'sine', gain: 0.03, endFreq: toneBase * 2.4 });
        break;
      case 'ult':
        [1, 1.25, 1.5, 2].forEach((ratio, index) => {
          tone(toneBase * ratio, 0.18, { type: 'square', gain: 0.03, delay: index * 0.09 });
        });
        break;
      case 'deny':
        tone(toneBase * 0.7, 0.09, { type: 'square', gain: 0.025 });
        break;
      case 'win':
        [1, 1.26, 1.5, 2].forEach((ratio, index) => {
          tone(toneBase * ratio, 0.24, { type: 'triangle', gain: 0.04, delay: index * 0.12 });
        });
        break;
      case 'lose':
        [1, 0.8, 0.63].forEach((ratio, index) => {
          tone(toneBase * ratio, 0.26, { type: 'sine', gain: 0.035, delay: index * 0.14 });
        });
        break;
      default:
        break;
    }
  }

  function ensureRawAudio() {
    try {
      if (!audioCtx) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        audioCtx = new AudioCtor();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch (error) {
      return null;
    }
  }

  function loadVoiceBank() {
    if (audioLoading || audioBuffers.size || disposed) return;
    const ctx = ensureRawAudio();
    if (!ctx || typeof fetch !== 'function') return;
    audioLoading = true;
    const entries = Object.entries(SOUND_FILES);
    let remaining = entries.length;
    const settle = () => {
      remaining -= 1;
      if (remaining > 0) return;
      audioLoading = false;
      const queued = pendingVoice;
      pendingVoice = null;
      if (queued && performance.now() - queued.at < 2200) {
        playVoice(queued.kind, queued.catId, { ...queued.opts, delay: 0, cooldown: 0 });
      }
    };
    entries.forEach(([key, path]) => {
      fetch(new URL(path, document.baseURI).href)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error('audio'))))
        .then((buffer) => ctx.decodeAudioData(buffer))
        .then((decoded) => {
          if (!disposed) audioBuffers.set(key, decoded);
          settle();
        })
        .catch(() => { settle(); /* synthetic tones remain as fallback */ });
    });
  }

  function unlockAudio() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    ensureRawAudio();
    loadVoiceBank();
  }

  function stopVoices() {
    activeSources.forEach((source) => {
      try { source.stop(); } catch (error) { /* already ended */ }
    });
    activeSources.clear();
  }

  function voiceRateFor(catId) {
    return CAT_VISUALS[catId]?.voiceRate || 1;
  }

  function playVoice(kind, catId = selectedCat, {
    gain = 0.62,
    rate = 1,
    delay = 0,
    cooldown = 0
  } = {}) {
    if (muted) return;
    const clipKey = kind === 'greet'
      ? (GREET_FOR_CAT[catId] || 'greetNaigai')
      : (VOICE_FOR_MOVE[kind] || (
        kind === 'ult' ? 'yowl'
          : kind === 'hurt' || kind === 'win' || kind === 'sad' || kind === 'chew' ? kind
            : kind
      ));
    const now = performance.now();
    const gateKey = `${catId}:${kind}`;
    if (cooldown > 0 && now - (lastVoiceAt.get(gateKey) || 0) < cooldown) return;
    const buffer = audioBuffers.get(clipKey);
    if (!buffer) {
      // Sample may still be decoding (e.g. the very first cat click right after
      // unlocking audio): queue the greeting once so the first meow is not lost.
      if (kind === 'greet' && audioLoading) {
        pendingVoice = { kind, catId, at: now, opts: { gain, rate, delay, cooldown } };
        return;
      }
      // Keep a tiny synthetic chirp for moves so the action reads audibly.
      if (VOICE_FOR_MOVE[kind] || kind === 'ult' || kind === 'win' || kind === 'sad' || kind === 'hurt') {
        const base = CAT_MAP[catId]?.tone || 260;
        tone(base, 0.16, { type: 'triangle', gain: 0.03, delay, endFreq: base * (kind === 'dodge' ? 1.9 : 1.25) });
      }
      return;
    }
    const ctx = ensureRawAudio();
    if (!ctx) return;
    lastVoiceAt.set(gateKey, now);
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const visual = CAT_VISUALS[catId];
      // Keep real recordings natural: greetings stay almost unshifted so each
      // cat is recognisable, and chewing sits at its recorded pitch.
      const catRate = visual?.voiceRate || 1;
      const naturalRate = kind === 'greet' ? 1 + (catRate - 1) * 0.25 : catRate;
      const pitch = kind === 'chew' ? 1 : Math.max(0.74, Math.min(1.36, rate * naturalRate));
      source.playbackRate.value = pitch;
      const amp = ctx.createGain();
      const start = ctx.currentTime + Math.max(0, delay);
      const end = start + buffer.duration / source.playbackRate.value;
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(Math.max(0.02, gain), start + 0.025);
      amp.gain.setValueAtTime(Math.max(0.02, gain), Math.max(start + 0.03, end - 0.09));
      amp.gain.exponentialRampToValueAtTime(0.0001, end);
      let tail = amp;
      if (visual?.voiceFilter && kind !== 'greet' && kind !== 'chew') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = visual.voiceFilter;
        filter.connect(amp);
        tail = filter;
      }
      source.connect(tail);
      amp.connect(ctx.destination);
      activeSources.add(source);
      source.onended = () => activeSources.delete(source);
      source.start(start);
      source.stop(end + 0.03);
    } catch (error) {
      /* audio graph may be closing during route teardown */
    }
  }

  /* ---------- mode indicator ---------- */
  const modeIndicator = initModeIndicator({
    container: elements.modeSwitch,
    indicator: elements.modeIndicator,
    buttons: elements.modeButtons,
    signal
  });

  /* ---------- persist & render chrome ---------- */
  function persistMode() {
    writeJSON(STORAGE.mode, mode);
  }

  function syncModeUi(animate = true) {
    elements.app.dataset.mode = mode;
    elements.modeButtons.forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.modeBtn === mode ? 'true' : 'false');
    });
    if (animate) modeIndicator.move(true);
    else modeIndicator.refresh();
    updateRecordsUi();
    updateFootNote();
  }

  function updateRecordsUi() {
    const entry = records[mode];
    elements.recordTime.textContent = formatTime(entry.bestTime);
    elements.recordCombo.textContent = `×${entry.maxCombo || 0}`;
    elements.recordWins.textContent = String(entry.wins || 0);
  }

  function updateFootNote() {
    if (phase === 'select') {
      elements.footNote.textContent = mode === 'classic'
        ? '小游戏 04 / WU_YIBA.EXE · 经典模式：读招拆招，攒满能量放炸毛大招'
        : '小游戏 04 / WU_YIBA.EXE · 异变模式：第 3 回合触发雾行千山 / 眼镜蛇机动 / 王不见王';
    } else if (phase === 'result') {
      elements.footNote.textContent = elements.result && elements.result.hidden
        ? '小游戏 04 / WU_YIBA.EXE · 胜负已分 · 点击舞台或按空格打开结算'
        : '小游戏 04 / WU_YIBA.EXE · 结算完成 · 再吴一把或换猫继续';
    } else {
      const label = MODE_LABELS[mode];
      const base = `小游戏 04 / WU_YIBA.EXE · ${label}模式 · 金圈 = 完美拆招 ×2 · 连击 3 = 炸毛`;
      elements.footNote.textContent = prefersReducedMotion()
        ? `${base} · 已开启减弱动效：招式动作与猫叫保留，进场/大招/结算演出简化`
        : base;
    }
  }

  function syncSoundUi() {
    elements.soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
    elements.soundBtn.classList.toggle('is-muted', muted);
    elements.soundBtn.setAttribute('aria-label', muted ? '开启音效' : '关闭音效');
    elements.soundBtn.title = muted ? '音效已关闭' : '音效已开启';
    elements.soundBtn.textContent = muted ? '×' : '♪';
  }

  /* ---------- select scene ---------- */
  function renderPick() {
    const cat = CAT_MAP[selectedCat];
    elements.pick.style.setProperty('--ac', cat.accent);
    elements.pickImg.src = cat.img;
    elements.pickImg.alt = `${cat.name} ${cat.breed}`;
    elements.pickRole.textContent = cat.role;
    elements.pickName.textContent = cat.name;
    elements.pickBreed.textContent = cat.breed;
    elements.pickQuote.textContent = cat.quote;
    elements.pickStats.innerHTML = Object.entries(cat.stats)
      .map(([label, value]) => `
        <div class="mod-wuyiba-stat">
          <div class="mod-wuyiba-stat__line"><span>${label}</span><b>${value}</b></div>
          <div class="mod-wuyiba-stat__bar"><i style="width:${Math.max(8, Math.min(100, value))}%"></i></div>
        </div>
      `).join('');
    elements.pickPassiveName.textContent = cat.passiveName;
    elements.pickPassiveDesc.textContent = cat.passiveDesc;
    elements.pickUltName.textContent = cat.ultName;
    elements.pickUltDesc.textContent = cat.ultDesc;
    elements.catCards.forEach((card) => {
      const active = card.dataset.cat === selectedCat;
      card.classList.toggle('is-selected', active);
      card.setAttribute('aria-pressed', active ? 'true' : 'false');
      const chip = card.querySelector('[data-pick-chip]');
      if (chip) chip.textContent = active ? '已选' : '选择';
    });
    renderOpponent();
  }

  function renderOpponent() {
    const opponent = CAT_MAP[enemyCat];
    elements.oppImg.src = opponent.img;
    elements.oppImg.alt = `${opponent.name} ${opponent.breed}`;
    elements.oppName.textContent = `${opponent.name} · ${opponent.breed}`;
  }

  function selectCat(catId) {
    if (!CAT_MAP[catId] || catId === selectedCat) return;
    unlockAudio();
    selectedCat = catId;
    writeJSON(STORAGE.cat, selectedCat);
    if (enemyCat === selectedCat) enemyCat = randomOtherCat(selectedCat);
    renderPick();
    const card = elements.catCards.find((entry) => entry.dataset.cat === selectedCat);
    if (card && !prefersReducedMotion()) {
      card.classList.remove('is-ack');
      void card.offsetWidth;
      card.classList.add('is-ack');
      later(() => card.classList.remove('is-ack'), 320);
    }
    elements.pick.classList.remove('is-greet');
    void elements.pick.offsetWidth;
    elements.pick.classList.add('is-greet');
    later(() => elements.pick.classList.remove('is-greet'), 360);
    playSfx('click', { catId: selectedCat });
    playVoice('greet', selectedCat, { gain: 0.58, cooldown: 160 });
  }

  function swapOpponent() {
    unlockAudio();
    enemyCat = randomOtherCat(selectedCat, enemyCat);
    renderOpponent();
    playSfx('click', { catId: enemyCat });
    playVoice('dodge', enemyCat, { gain: 0.42, rate: 1.05, cooldown: 160 });
  }

  /* ---------- battle rendering ---------- */
  function setBubbleGlyph(moveKey, text, color) {
    const move = MOVES[moveKey];
    elements.enemyGlyph.textContent = move ? move.glyph : '懵';
    elements.enemyGlyph.style.background = move ? `${move.color}26` : 'rgba(255,255,255,.08)';
    elements.enemyGlyph.style.borderColor = move ? `${move.color}88` : 'rgba(255,255,255,.2)';
    elements.enemyGlyph.style.color = move ? move.color : '#dfe9f5';
    elements.enemyText.textContent = text;
  }

  function renderBattleBase() {
    if (!battle) return;
    const p = battle.player;
    const e = battle.enemy;
    elements.playerFighter.style.setProperty('--ac', p.cat.accent);
    elements.enemyFighter.style.setProperty('--ac', e.cat.accent);
    elements.pName.textContent = `${p.cat.name} · ${p.cat.breed}`;
    elements.eName.textContent = `${e.cat.name} · ${e.cat.breed}`;
    elements.myBubble.textContent = p.cat.name;
    elements.ultKbd.textContent = '空格';
    applyArena(currentArena);
    renderCatRigs();
    renderFighters();
    updateRoundLabel();
  }

  function applyArena(arena) {
    if (!arena) return;
    currentArena = arena;
    elements.battleBg.dataset.arena = arena.id;
    elements.arenaImg.src = arena.src;
    elements.arenaImg.alt = `${arena.name} 场景`;
    if (elements.vsArena) elements.vsArena.textContent = arena.name;
  }

  /* ---------- static multi-image cat rig ---------- */
  const CAT_STATIC_STATES = ['idle', 'entry_run', 'entry_land', 'laowu', 'neige', 'ha', 'dodge_jump', 'dodge_land', 'hit', 'charge', 'ult', 'win', 'lose', 'taunt'];
  const CAT_STATIC_DIR = 'assets/wuyiba/static/';
  const MOVE_STATE = Object.freeze({ roar: 'laowu', sass: 'neige', hiss: 'ha', dodge: 'dodge_jump' });
  const catStaticViews = {
    player: { side: 'player', catId: 'laowu', ready: false, rig: null, root: null, imgs: [], idx: 0, state: '', token: 0 },
    enemy: { side: 'enemy', catId: 'jimi', ready: false, rig: null, root: null, imgs: [], idx: 0, state: '', token: 0 }
  };
  const staticPreloaded = new Set();

  function staticSrc(catId, state) {
    return `${CAT_STATIC_DIR}${catId}/${state}.webp`;
  }

  function preloadCatStatic(catId) {
    if (!catId) return;
    CAT_STATIC_STATES.forEach((state) => {
      const src = staticSrc(catId, state);
      if (staticPreloaded.has(src)) return;
      staticPreloaded.add(src);
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    });
  }

  function ensureCatStatic() {
    ['player', 'enemy'].forEach((side) => {
      const view = catStaticViews[side];
      if (view.ready) return;
      const rig = side === 'player' ? elements.pCatRig : elements.eCatRig;
      if (!rig) return;
      const root = rig.querySelector('.mod-wuyiba-catstatic');
      const imgs = Array.from(rig.querySelectorAll('.mod-wuyiba-catstatic__img'));
      if (!root || imgs.length < 2) return;
      Object.assign(view, { rig, root, imgs, idx: 0, state: '', ready: true });
    });
  }

  function setCatState(side, state) {
    const view = catStaticViews[side];
    if (!view || !view.ready) return;
    const key = state || 'idle';
    if (view.state === key && view.imgs[view.idx].getAttribute('src') === staticSrc(view.catId, key)) return;
    const src = staticSrc(view.catId, key);
    const nextIdx = 1 - view.idx;
    const next = view.imgs[nextIdx];
    const cur = view.imgs[view.idx];
    if (next.getAttribute('src') !== src) next.src = src;
    next.classList.add('is-on');
    cur.classList.remove('is-on');
    view.idx = nextIdx;
    view.state = key;
    view.rig.dataset.wystate = key;
  }

  function renderCatRigs() {
    if (!battle) return;
    ensureCatStatic();
    const p = battle.player;
    const e = battle.enemy;
    elements.pCatRig.dataset.cat = p.id;
    elements.eCatRig.dataset.cat = e.id;
    elements.pCatRig.style.setProperty('--ac', p.cat.accent);
    elements.eCatRig.style.setProperty('--ac', e.cat.accent);
    // All static source art is drawn facing LEFT. Player stands on the left and
    // is mirrored to face right; the enemy keeps the source facing left.
    elements.pCatRig.style.setProperty('--face', '-1');
    elements.eCatRig.style.setProperty('--face', '1');
    preloadCatStatic(p.id);
    preloadCatStatic(e.id);
    ['player', 'enemy'].forEach((side) => {
      const view = catStaticViews[side];
      const catId = side === 'player' ? p.id : e.id;
      if (!view.ready) return;
      view.catId = catId;
      view.state = '';
      view.token += 1;
      view.idx = 0;
      view.imgs.forEach((img) => { img.classList.remove('is-on'); img.removeAttribute('src'); });
      view.imgs[0].src = staticSrc(catId, 'idle');
      view.imgs[1].src = staticSrc(catId, 'idle');
      view.imgs[0].classList.add('is-on');
      view.rig.dataset.wystate = 'idle';
      view.state = 'idle';
    });
  }

  function clearCatAnims(side) {
    const view = catStaticViews[side];
    if (!view || !view.ready) return;
    view.token += 1;
    view.rig.classList.remove('is-entering', 'is-landing', 'is-win', 'is-lose');
    setCatState(side, 'idle');
  }

  function animateCat(side, name, ms = 900, { hold = false } = {}) {
    if (disposed) return;
    const view = catStaticViews[side];
    if (!view || !view.ready) return;
    view.token += 1;
    const token = view.token;
    const stateMap = {
      roar: 'laowu',
      sass: 'neige',
      hiss: 'ha',
      dodge: 'dodge_jump',
      hit: 'hit',
      reel: 'hit',
      charging: 'charge',
      ultcast: 'ult',
      win: 'win',
      lose: 'lose',
      taunt: 'taunt'
    };
    if (name === 'dodge') {
      setCatState(side, 'dodge_jump');
      later(() => { if (view.token === token) setCatState(side, 'dodge_land'); }, 280);
      if (hold) return;
      later(() => { if (view.token === token) setCatState(side, 'idle'); }, Math.max(560, ms));
      return;
    }
    const state = stateMap[name] || name;
    setCatState(side, state);
    if (hold) return;
    later(() => {
      if (view.token === token && view.state === state) setCatState(side, 'idle');
    }, Math.max(140, ms));
  }

  function spawnFx(side, kind, { color = '', delay = 0, x = null, y = null, count = 0 } = {}) {
    if (prefersReducedMotion() || disposed) return;
    const fire = () => {
      if (disposed) return;
      const el = document.createElement('div');
      el.className = `mod-wuyiba-fx mod-wuyiba-fx--${kind}`;
      if (color) el.style.setProperty('--ac', color);
      el.style.setProperty('--fxdir', side === 'enemy' ? '-1' : '1');
      el.style.left = `${x ?? (side === 'enemy' ? 64 : 33)}%`;
      el.style.top = `${y ?? 56}%`;
      const pieces = count || (kind === 'paw' || kind === 'hiss' || kind === 'stars' || kind === 'drain' ? 3 : 0);
      if (pieces > 0) {
        for (let i = 0; i < pieces; i += 1) {
          const piece = document.createElement('i');
          piece.style.setProperty('--i', String(i));
          el.append(piece);
        }
      }
      elements.fxLayer.append(el);
      later(() => el.remove(), 880);
    };
    if (delay > 0) later(fire, delay);
    else fire();
  }

  function reactToMove(side, moveKey, { strong = false } = {}) {
    if (!moveKey) return;
    const catId = side === 'player' ? battle?.player?.id : battle?.enemy?.id;
    const color = CAT_MAP[catId]?.accent || '#ffb35c';
    const target = side === 'player' ? 'enemy' : 'player';
    const actionMs = ACTION_MS[moveKey] || 1000;
    animateCat(side, moveKey, actionMs);
    playVoice(moveKey, catId, { gain: moveKey === 'hiss' ? 0.72 : 0.68, cooldown: 60 });
    if (moveKey === 'sass') {
      playVoice('chew', catId, { gain: 0.78, delay: 0.1, cooldown: 80 });
    }
    const impact = {
      roar: 'burst',
      sass: 'paw',
      hiss: 'hiss',
      dodge: 'ring'
    }[moveKey];
    if (moveKey === 'dodge') {
      spawnFx(side, 'speed', { color, delay: 40 });
      return;
    }
    spawnFx(target, impact, { color, delay: 190, count: moveKey === 'sass' ? 3 : 0 });
    if (strong) {
      spawnFx(target, 'burst', { color: '#ffe07a', delay: 150, y: 48 });
      spawnFx(target, 'ring', { color: '#ffe07a', delay: 190 });
    } else {
      spawnFx(target, 'slash', { color, delay: 240 });
    }
  }

  function reactToHit(side) {
    const catId = side === 'player' ? battle?.player?.id : battle?.enemy?.id;
    const color = CAT_MAP[catId]?.accent || '#ff8fa8';
    animateCat(side, 'hit', ACTION_MS.hit);
    playVoice('hurt', catId, { gain: 0.55, cooldown: 120 });
    spawnFx(side, 'stars', { color: '#ffd05a', delay: 120, y: 47 });
  }

  function renderFighters() {
    if (!battle) return;
    const p = battle.player;
    const e = battle.enemy;
    const pHpPct = Math.max(0, (p.hp / p.maxHp) * 100);
    const eHpPct = Math.max(0, (e.hp / e.maxHp) * 100);
    elements.pHpBar.style.width = `${pHpPct}%`;
    elements.eHpBar.style.width = `${eHpPct}%`;
    elements.pHpText.textContent = `${p.hp}/${p.maxHp}`;
    elements.eHpText.textContent = `${e.hp}/${e.maxHp}`;
    elements.pEnergyBar.style.width = `${p.energy}%`;
    elements.eEnergyBar.style.width = `${e.energy}%`;
    elements.pEnergyText.textContent = `${p.energy}%`;
    elements.eEnergyText.textContent = `${e.energy}%`;
    const pFull = p.energy >= ULT_COST;
    const eFull = e.energy >= ULT_COST;
    elements.pEnergyRow.classList.toggle('is-full', pFull);
    elements.eEnergyRow.classList.toggle('is-full', eFull);
    elements.pMax.hidden = !pFull;
    elements.eMax.hidden = !eFull;
    updateComboPips(elements.comboPips, battle.combo);
    updateComboPips(elements.enemyPips, 0);
    updateUltUi();
  }

  function updateComboPips(pips, combo) {
    const lit = combo > 0 ? ((combo - 1) % 3) + 1 : 0;
    pips.forEach((pip, index) => pip.classList.toggle('is-on', index < lit));
  }

  function canCastUltNow() {
    return Boolean(
      battle &&
      !battle.finished &&
      battle.player.energy >= ULT_COST &&
      phase === 'round'
    );
  }

  function updateUltUi() {
    const ready = Boolean(battle && !battle.finished && battle.player.energy >= ULT_COST);
    elements.ultBtn.hidden = !ready;
    elements.hint.hidden = ready;
    if (ready && battle) {
      elements.ultLabel.textContent = `炸毛大招 · ${battle.player.cat.ultName}`;
    }
    elements.ultBtn.disabled = !canCastUltNow();
  }

  function updateRoundLabel() {
    const num = Math.max(1, battle ? battle.round : 1);
    elements.roundLabel.innerHTML = `<em>ROUND</em> <strong>${num}</strong>`;
    elements.roundLabel.setAttribute('aria-label', `ROUND ${num}`);
    const badge = elements.roundLabel.parentElement;
    if (badge && !prefersReducedMotion()) {
      badge.classList.remove('is-pop');
      void badge.offsetWidth;
      badge.classList.add('is-pop');
    }
  }

  function setActionState() {
    if (!battle) return;
    const lockedDodge = battle.dodgeCooldown > 0;
    elements.actions.forEach((button) => {
      if (button.dataset.move === 'dodge') {
        button.classList.toggle('is-cooling', lockedDodge);
        button.classList.toggle('is-disabled-round', Boolean(roundInfo && roundInfo.kind === 'stunnedPlayer'));
        button.setAttribute('aria-disabled', lockedDodge ? 'true' : 'false');
      }
    });
    const activeRound = roundInfo && isCountingPhase(phase);
    const inputAllowed = activeRound && !(roundInfo && roundInfo.kind === 'stunnedPlayer');
    elements.actions.forEach((button) => {
      button.disabled = !inputAllowed;
      button.classList.toggle('is-round-locked', Boolean(activeRound && roundInfo && roundInfo.kind === 'stunnedPlayer'));
    });
    elements.ultBtn.disabled = !canCastUltNow();
    if (lockedDodge) elements.dodgeBtn.classList.add('is-cooling');
  }

  function showBanner(text, variant = '') {
    elements.banner.hidden = false;
    elements.banner.textContent = text;
    elements.banner.dataset.variant = variant;
    elements.banner.classList.remove('is-show');
    void elements.banner.offsetWidth;
    elements.banner.classList.add('is-show');
  }

  function hideBanner() {
    elements.banner.hidden = true;
    elements.banner.classList.remove('is-show');
  }

  function showCallout(text, variant = '') {
    elements.callout.textContent = text;
    elements.callout.dataset.variant = variant;
    elements.callout.classList.remove('is-show');
    void elements.callout.offsetWidth;
    elements.callout.classList.add('is-show');
  }

  function clearCallout() {
    elements.callout.classList.remove('is-show');
  }

  function showDamage(amount, target) {
    if (!amount || amount <= 0) return;
    elements.dmg.textContent = `-${amount}`;
    elements.dmg.dataset.target = target;
    elements.dmg.classList.remove('is-show');
    void elements.dmg.offsetWidth;
    elements.dmg.classList.add('is-show');
  }

  function setAudience(text) {
    if (elements.audience) elements.audience.textContent = text || '吃瓜';
  }

  /* ---------- timers & countdown ---------- */
  function startTick() {
    stopTick();
    tickHandle = window.setInterval(tick, 50);
    tick();
  }

  function stopTick() {
    if (tickHandle) {
      window.clearInterval(tickHandle);
      tickHandle = 0;
    }
  }

  function tick() {
    if (disposed || paused || !roundInfo || !isCountingPhase(phase)) return;
    const now = performance.now();
    const remaining = Math.max(0, roundInfo.endsAt - now);
    const ratio = Math.max(0, Math.min(1, remaining / roundInfo.durationMs));
    elements.timer.style.setProperty('--ring', `${(ratio * 100).toFixed(1)}`);
    const display = (remaining / 1000).toFixed(1);
    if (display !== lastTimerText) {
      lastTimerText = display;
      elements.timerText.textContent = display;
    }

    if (phase === 'round' && roundInfo.kind === 'normal') {
      const perfect = isPerfectTiming(remaining, battle.player.id);
      if (perfect !== lastPerfectState) {
        lastPerfectState = perfect;
        elements.enemyBubble.classList.toggle('is-perfect', perfect);
        elements.timer.classList.toggle('is-perfect', perfect);
      }
    }

    if (remaining <= 0) {
      stopTick();
      handleTimeout();
    }
  }

  function updateTimerDisplay(durationMs) {
    elements.timer.style.setProperty('--ring', '100');
    elements.timerText.textContent = (durationMs / 1000).toFixed(1);
    lastTimerText = elements.timerText.textContent;
    lastPerfectState = false;
    lastFeintReveal = false;
    elements.enemyBubble.classList.remove('is-perfect', 'is-feint', 'is-ult', 'is-fog', 'is-revealed');
    elements.timer.classList.remove('is-perfect');
  }

  /* ---------- match flow ---------- */
  function hideUltFx() {
    elements.ultfx.hidden = true;
    elements.ultfx.classList.remove('is-show', 'is-impact');
    elements.ultfxHits.innerHTML = '';
  }

  function clearVs() {
    elements.vs.hidden = true;
    elements.vs.classList.remove('is-show', 'is-outro', 'is-p1', 'is-p2');
  }

  function startEntryAnims() {
    if (!battle) return;
    const sides = ['player', 'enemy'];
    sides.forEach((side) => {
      const view = catStaticViews[side];
      if (!view || !view.ready) return;
      view.token += 1;
      delete view.rig.dataset.entry;
      delete view.rig.dataset.variant;
      view.rig.style.setProperty('--entry-dur', `${520 + Math.round(Math.random() * 80)}ms`);
      view.rig.classList.remove('is-entering', 'is-landing');
      view.rig.dataset.wystate = '';
      void view.rig.offsetWidth;
      setCatState(side, 'entry_run');
      view.rig.classList.add('is-entering');
    });
    schedule(() => {
      if (phase !== 'intro') return;
      sides.forEach((side) => {
        const view = catStaticViews[side];
        if (!view || !view.ready) return;
        view.rig.classList.remove('is-entering');
        view.rig.classList.add('is-landing');
        setCatState(side, 'entry_land');
        later(() => { if (view.ready) view.rig.classList.remove('is-landing'); }, 440);
      });
    }, 580);
    schedule(() => {
      if (phase !== 'intro') return;
      sides.forEach((side) => {
        const view = catStaticViews[side];
        if (!view || !view.ready) return;
        view.rig.classList.remove('is-entering', 'is-landing');
        setCatState(side, 'idle');
      });
    }, 1010);
  }

  function skipIntro() {
    if (phase !== 'intro' || !battle) return;
    cancelTasks();
    hideBanner();
    clearVs();
    elements.pCatRig.classList.remove('is-entering', 'is-landing');
    elements.eCatRig.classList.remove('is-entering', 'is-landing');
    setCatState('player', 'idle');
    setCatState('enemy', 'idle');
    playSfx('click', { catId: selectedCat });
    beginRound();
  }

  function startMatch() {
    unlockAudio();
    stopVoices();
    clearRoundTimers();
    cancelTasks();
    hideResult();
    hideUltFx();
    hideBanner();
    clearVs();
    elements.result.hidden = true;
    phase = 'intro';
    roundInfo = null;
    tripleSeq = null;
    tripleIndex = 0;
    lastEventText = '';
    currentArena = pickArena(Math.random, lastArenaId);
    lastArenaId = currentArena.id;
    battle = createBattleState({ playerId: selectedCat, enemyId: enemyCat, mode });
    matchStartedAt = performance.now();
    battle.startedAt = matchStartedAt;
    elements.app.dataset.phase = 'battle';
    elements.selectScene.hidden = true;
    elements.battleScene.hidden = false;
    elements.fxLayer.innerHTML = '';
    clearCatAnims('player');
    clearCatAnims('enemy');
    elements.pCatRig.classList.remove('is-entering', 'is-landing', 'is-win', 'is-lose');
    elements.eCatRig.classList.remove('is-entering', 'is-landing', 'is-win', 'is-lose');
    delete elements.battleScene.dataset.enemyUlt;
    elements.enemyBubble.classList.remove('is-ult');
    elements.enemyBubble.style.removeProperty('--ac');
    elements.actions.forEach((button) => {
      button.disabled = true;
      button.classList.remove('is-counter', 'is-round-locked');
    });
    elements.ultBtn.hidden = true;
    elements.ultBtn.disabled = true;
    elements.hint.hidden = false;
    elements.dmg.classList.remove('is-show');
    clearCallout();
    elements.myBubble.textContent = battle.player.cat.name;
    setBubbleGlyph('sass', '准备开吴…', '#ff8fc0');
    elements.enemyTag.textContent = '对手准备中 · 匹配成功';
    elements.timer.style.setProperty('--ring', '100');
    elements.timerText.textContent = '3';
    renderBattleBase();
    updateRoundLabel();
    alignCabinet();
    updateFootNote();

    // VS overlay content
    elements.vsPImg.src = battle.player.cat.img;
    elements.vsEImg.src = battle.enemy.cat.img;
    elements.vsPName.textContent = `${battle.player.cat.name} · ${battle.player.cat.breed}`;
    elements.vsEName.textContent = `${battle.enemy.cat.name} · ${battle.enemy.cat.breed}`;
    elements.vsPRole.textContent = battle.player.cat.role;
    elements.vsERole.textContent = battle.enemy.cat.role;

    playSfx('click', { catId: selectedCat });
    playVoice('greet', selectedCat, { gain: 0.58, cooldown: 200 });
    playVoice('greet', enemyCat, { gain: 0.46, rate: 1.05, delay: 0.34, cooldown: 200 });

    if (prefersReducedMotion()) {
      elements.timerText.textContent = '3';
      updateFootNote();
      beginRound();
      return;
    }

    phase = 'intro';
    elements.vs.hidden = false;
    elements.vs.classList.remove('is-outro', 'is-show');
    void elements.vs.offsetWidth;
    elements.vs.classList.add('is-show');
    elements.vs.dataset.p = selectedCat;
    elements.vs.dataset.e = enemyCat;

    // 1) MATCH FOUND card locks in; 2) card lifts away and both cats play their
    // own entrance move in full view; 3) "开吴！" banner hands over to round 1.
    schedule(() => {
      if (phase !== 'intro') return;
      elements.vs.classList.add('is-outro');
      startEntryAnims();
      playVoice('dodge', selectedCat, { gain: 0.52, cooldown: 100 });
      playVoice('dodge', enemyCat, { gain: 0.42, delay: 0.22, cooldown: 100 });
    }, 880);
    schedule(() => {
      if (phase !== 'intro') return;
      clearVs();
    }, 1300);
    schedule(() => {
      if (phase !== 'intro') return;
      showBanner('开吴！', 'go');
      playSfx('good', { catId: selectedCat });
    }, 1900);
    schedule(() => {
      if (phase !== 'intro') return;
      hideBanner();
      beginRound();
    }, 2240);
  }

  function clearRoundTimers() {
    stopTick();
    cancelTasks();
    taskSeq = 0;
    if (feintTaskId) feintTaskId = 0;
    if (revealTaskId) revealTaskId = 0;
  }

  function beginRound() {
    if (!battle || battle.finished) {
      endMatch();
      return;
    }
    cancelTasks();
    clearVs();
    hideUltFx();
    delete elements.battleScene.dataset.enemyUlt;
    elements.pCatRig.classList.remove('is-entering', 'is-landing');
    elements.eCatRig.classList.remove('is-entering', 'is-landing');
    clearCatAnims('player');
    clearCatAnims('enemy');
    clearCallout();
    elements.dmg.classList.remove('is-show');
    elements.myBubble.classList.remove('is-show');
    const round = prepareRound(battle, { rng: Math.random });
    if (!round) {
      endMatch();
      return;
    }
    roundInfo = { ...round };
    tripleSeq = null;
    tripleIndex = 0;
    roundInfo.startedAt = performance.now();
    roundInfo.endsAt = roundInfo.startedAt + roundInfo.durationMs;
    updateRoundLabel();
    renderFighters();
    updateTimerDisplay(roundInfo.durationMs);
    elements.myBubble.textContent = battle.player.cat.name;

    if (round.kind === 'normal') {
      phase = 'round';
      elements.enemyTag.textContent = round.fog ? '雾行千山 · 看色和图标识招' : '对手出招 · 看招拆招';
      elements.enemyBubble.classList.toggle('is-fog', Boolean(round.fog));
      // 对手同步亮招：即使在雾里动作名被隐藏，也能从猫咪的动作和口型猜出招式。
      const enemyMoveState = MOVE_STATE[round.enemyMove];
      if (enemyMoveState) {
        animateCat('enemy', round.enemyMove, ACTION_MS[round.enemyMove] || 1000, { hold: true });
        playVoice(round.enemyMove, enemyCat, { gain: round.enemyMove === 'hiss' ? 0.52 : 0.5, cooldown: 80 });
        if (round.enemyMove === 'sass') playVoice('chew', enemyCat, { gain: 0.7, delay: 0.1, cooldown: 80 });
      }
      if (round.fog) {
        setBubbleGlyph(round.enemyMove, '？？？', MOVES[round.enemyMove].color);
      } else if (round.feint) {
        elements.enemyBubble.classList.add('is-feint');
        setBubbleGlyph(round.decoy, `${MOVES[round.decoy].label}？`, MOVES[round.decoy].color);
        revealTaskId = schedule(() => {
          if (phase !== 'round' || !roundInfo || roundInfo.type === 'done') return;
          elements.enemyBubble.classList.remove('is-feint');
          setBubbleGlyph(round.enemyMove, MOVES[round.enemyMove].label, MOVES[round.enemyMove].color);
          elements.enemyBubble.classList.add('is-revealed');
          playSfx('click', { catId: enemyCat });
        }, Math.min(FEINT_REVEAL_MS, Math.max(120, round.durationMs * 0.22)));
      } else {
        setBubbleGlyph(round.enemyMove, MOVES[round.enemyMove].label, MOVES[round.enemyMove].color);
      }
      if (round.event) showMutantEventBanner(round.event);
    } else if (round.kind === 'enemyUlt') {
      phase = 'enemyUlt';
      elements.enemyTag.textContent = `炸毛大招蓄力！按【${round.counterLabel}】打断`;
      elements.enemyBubble.classList.add('is-ult');
      elements.enemyBubble.style.setProperty('--ac', CAT_MAP[enemyCat].accent);
      setBubbleGlyph(round.counter, round.ultName, CAT_MAP[enemyCat].accent);
      highlightCounterButton(round.counter);
      showBanner(`${battle.enemy.cat.name} 炸毛大招：${round.ultName}！`, 'ult');
      playSfx('ult', { catId: enemyCat });
      elements.battleScene.dataset.enemyUlt = enemyCat;
      animateCat('enemy', 'charging', 1800, { hold: true });
      spawnFx('enemy', 'aura', { color: CAT_MAP[enemyCat].accent });
      playVoice('ult', enemyCat, { gain: 0.36, rate: 0.92, cooldown: 400 });
    } else if (round.kind === 'stunnedEnemy') {
      phase = 'round';
      elements.enemyTag.textContent = '对手被震懵 · 跳过这一招';
      setBubbleGlyph(null, '懵…', '#dfe9f5');
      showCallout('震懵！趁现在追击', 'stun');
    } else if (round.kind === 'stunnedPlayer') {
      phase = 'round';
      elements.enemyTag.textContent = '你被震懵了…跳过这次出招';
      setBubbleGlyph(null, '晕…', '#dfe9f5');
      showCallout('被震懵了！', 'stun');
    }

    setActionState();
    startTick();
  }

  function showMutantEventBanner(eventKey) {
    const event = MUTANT_EVENTS[eventKey];
    if (!event) return;
    showBanner(`异变事件 · ${event.title}`, 'event');
    setAudience(eventKey === 'kings' ? '抢大招！' : eventKey === 'fog' ? '雾好大' : '假动作');
    setBubbleNote(event.desc);
  }

  function setBubbleNote(text) {
    elements.enemyTag.textContent = text;
  }

  function highlightCounterButton(counterKey) {
    elements.actions.forEach((button) => {
      button.classList.toggle('is-counter', button.dataset.move === counterKey);
    });
  }

  function clearCounterHighlight() {
    elements.actions.forEach((button) => button.classList.remove('is-counter'));
  }

  function handleTimeout() {
    if (!battle || !roundInfo) return;
    if (phase === 'round') {
      const result = resolveRound(battle, null, { perfect: false });
      finishResolution(result, { timedOut: true });
      return;
    }
    if (phase === 'enemyUlt') {
      const result = executeEnemyUlt(battle);
      finishResolution(result, { enemyUlt: true });
      return;
    }
    if (phase === 'triple') {
      failTriple();
      return;
    }
    if (roundInfo.kind === 'stunnedEnemy') {
      const result = resolveRound(battle, null);
      finishResolution(result, {});
      return;
    }
    if (roundInfo.kind === 'stunnedPlayer') {
      const result = resolveRound(battle, null);
      finishResolution(result, {});
    }
  }

  function onActionKey(moveKey) {
    if (!battle || battle.finished || paused || pendingMode) return;
    unlockAudio();
    if (document.documentElement.classList.contains('is-game-confirm-open')) return;
    if (!roundInfo) return;
    if (roundInfo.kind === 'stunnedPlayer') return;
    if (phase === 'triple') {
      handleTripleInput(moveKey);
      return;
    }
    if (!isCountingPhase(phase)) return;
    if (phase === 'round' && roundInfo.kind === 'normal' && moveKey === 'dodge' && battle.dodgeCooldown > 0) {
      elements.dodgeBtn.classList.remove('is-shake');
      void elements.dodgeBtn.offsetWidth;
      elements.dodgeBtn.classList.add('is-shake');
      playSfx('deny', { catId: selectedCat });
      return;
    }
    const remaining = Math.max(0, roundInfo.endsAt - performance.now());
    stopTick();
    const perfect = phase === 'round' && roundInfo.kind === 'normal' && isPerfectTiming(remaining, battle.player.id);
    const result = resolveRound(battle, moveKey, { perfect });
    clearCounterHighlight();
    finishResolution(result, { move: moveKey });
  }

  function finishResolution(result, meta = {}) {
    if (!battle || !roundInfo) return;
    phase = 'transition';
    const activeRound = roundInfo;
    setActionState();
    elements.actions.forEach((button) => {
      button.disabled = true;
    });
    clearCounterHighlight();
    renderFighters();

    const p = battle.player;
    const e = battle.enemy;
    const move = meta.move ? MOVES[meta.move] : null;
    if (move && move.key !== 'dodge') {
      elements.myBubble.textContent = move.label;
      elements.myBubble.classList.remove('is-show');
      void elements.myBubble.offsetWidth;
      elements.myBubble.classList.add('is-show');
    }

    let delay = 640;
    const events = [];

    if (activeRound.kind === 'enemyUlt' && result.outcome !== 'interrupt') {
      // enemy ultimate landed
      showCallout(`${e.cat.ultName}！`, 'ult-enemy');
      if (result.damageToPlayer) showDamage(result.damageToPlayer, 'player');
      setBubbleGlyph(null, `${e.cat.name} 开大了！`, e.cat.accent);
      elements.enemyTag.textContent = `对手炸毛大招 · ${e.cat.ultName}`;
      playSfx('ult', { catId: enemyCat });
      playVoice('ult', enemyCat, { gain: 0.58, cooldown: 100 });
      animateCat('enemy', 'ultcast', ACTION_MS.ultcast);
      elements.battleScene.classList.remove('is-heavy-hit');
      void elements.battleScene.offsetWidth;
      elements.battleScene.classList.add('is-heavy-hit');
      later(() => elements.battleScene.classList.remove('is-heavy-hit'), 620);
      spawnFx('player', 'burst', { color: e.cat.accent, delay: 180, y: 48 });
      reactToHit('player');
      delay = 1180;
      events.push(...result.events);
    } else if (result.outcome === 'interrupt') {
      showCallout('打断大招！', 'interrupt');
      if (result.damageToEnemy) showDamage(result.damageToEnemy, 'enemy');
      setBubbleGlyph(null, '大招被一巴掌拍回去了', '#74ffd0');
      elements.enemyTag.textContent = '漂亮！对手大招被打断';
      playSfx('perfect', { catId: selectedCat });
      delete elements.battleScene.dataset.enemyUlt;
      reactToMove('player', activeRound.counter || 'roar', { strong: true });
      animateCat('enemy', 'reel', ACTION_MS.reel);
      spawnFx('enemy', 'break', { color: '#74ffd0', delay: 180, y: 46 });
      lastEventText = `${p.cat.name} 打断了 ${e.cat.name} 的「${e.cat.ultName}」`;
      delay = actionDelayFor(activeRound.counter || 'roar');
    } else if (result.outcome === 'perfect') {
      showCallout('完美拆招！ ×2', 'perfect');
      showDamage(result.damageToEnemy, 'enemy');
      playSfx('perfect', { catId: selectedCat });
      setAudience('哇哦！');
      reactToMove('player', meta.move || activeRound.enemyMove || 'roar', { strong: true });
      reactToHit('enemy');
      delay = actionDelayFor(meta.move || activeRound.enemyMove || 'roar');
      lastEventText = `${p.cat.name} 完美拆招`;
    } else if (result.outcome === 'good') {
      showCallout('拆招成功！', 'good');
      showDamage(result.damageToEnemy, 'enemy');
      playSfx('good', { catId: selectedCat });
      reactToMove('player', meta.move || activeRound.enemyMove || 'roar');
      reactToHit('enemy');
      delay = actionDelayFor(meta.move || activeRound.enemyMove || 'roar');
    } else if (result.outcome === 'dodge') {
      showCallout('走位闪避！', 'dodge');
      playSfx('dodge', { catId: selectedCat });
      setAudience('好走位！');
      if (activeRound.enemyMove) {
        reactToMove('enemy', activeRound.enemyMove);
        spawnFx('player', 'wind', { color: MOVES[activeRound.enemyMove].color, delay: 220 });
      }
      reactToMove('player', 'dodge');
      delay = 1040;
    } else if (result.outcome === 'playerDodge') {
      showCallout('眼镜蛇机动反击！', 'dodge');
      showDamage(result.damageToEnemy, 'enemy');
      playSfx('perfect', { catId: selectedCat });
      setAudience('还能这样？');
      reactToMove('player', 'dodge');
      animateCat('enemy', 'reel', ACTION_MS.reel);
      spawnFx('enemy', 'burst', { color: p.cat.accent, delay: 240, y: 48 });
      spawnFx('enemy', 'ring', { color: '#74ffd0', delay: 280 });
      reactToHit('enemy');
      delay = 1020;
    } else if (result.outcome === 'enemyDodge') {
      showCallout('眼镜蛇机动反击！', 'hit');
      showDamage(result.damageToPlayer, 'player');
      playSfx('hit', { catId: enemyCat });
      reactToMove('enemy', 'dodge');
      spawnFx('player', 'burst', { color: e.cat.accent, delay: 240, y: 48 });
      reactToHit('player');
      delay = 1020;
    } else if (result.outcome === 'wrong' || result.outcome === 'timeout') {
      showCallout(meta.timedOut ? '慢半拍！' : '猜错了！', 'hit');
      showDamage(result.damageToPlayer, 'player');
      playSfx('hit', { catId: enemyCat });
      if (activeRound.enemyMove) {
        reactToMove('enemy', activeRound.enemyMove);
      }
      reactToHit('player');
      delay = actionDelayFor(activeRound.enemyMove || 'roar');
    } else if (result.outcome === 'freeHit') {
      showCallout('追击得手！', 'good');
      showDamage(result.damageToEnemy, 'enemy');
      playSfx('good', { catId: selectedCat });
      reactToMove('player', meta.move || 'roar', { strong: true });
      reactToHit('enemy');
      delay = actionDelayFor(meta.move || 'roar');
    } else if (result.outcome === 'freeMiss' || result.outcome === 'stunned') {
      if (activeRound.kind === 'stunnedEnemy') showCallout('错过追击时机', 'stun');
      delay = 380;
    }

    if (result.healed) {
      setBubbleNote(`${p.cat.name} 回复 ${result.healed} 点气势`);
    }
    if (result.events && result.events.length) {
      const lastEvent = result.events[result.events.length - 1];
      if (result.outcome === 'perfect' || result.outcome === 'good') setBubbleNote(lastEvent);
      if (!lastEventText) lastEventText = lastEvent;
    }
    if (events.length && !lastEventText) lastEventText = events[0];

    if (result.ended) {
      phase = 'transition';
      schedule(() => {
        if (battle && battle.finished) endMatch();
      }, delay + 220);
      return;
    }

    if (result.triggerTriple) {
      schedule(() => {
        if (battle && !battle.finished) startTripleChallenge();
      }, delay);
      return;
    }

    schedule(() => {
      if (battle && !battle.finished) beginRound();
    }, delay);
  }

  function startTripleChallenge() {
    if (!battle || battle.finished) return;
    clearCallout();
    elements.enemyBubble.classList.remove('is-ult', 'is-fog');
    phase = 'triple';
    tripleSeq = makeTripleSequence(Math.random);
    tripleIndex = 0;
    elements.enemyTag.textContent = '残血触发 · 2.5 秒内按对 3 连招';
    setBubbleGlyph(tripleSeq[0], `贴脸三连 1/3 · 按出「${MOVES[tripleSeq[0]].label}」`, '#ffe07a');
    elements.myBubble.textContent = '贴脸三连！';
    elements.myBubble.classList.remove('is-show');
    void elements.myBubble.offsetWidth;
    elements.myBubble.classList.add('is-show');
    showBanner('贴脸三连！按对 3 招', 'triple');
    setAudience('三连！三连！');
    playSfx('ult', { catId: selectedCat });
    roundInfo = {
      kind: 'triple',
      durationMs: TRIPLE_STEP_MS,
      startedAt: performance.now(),
      endsAt: performance.now() + TRIPLE_STEP_MS
    };
    updateTimerDisplay(TRIPLE_STEP_MS);
    setActionState();
    startTick();
  }

  function handleTripleInput(moveKey) {
    if (phase !== 'triple' || !battle || !tripleSeq) return;
    const expected = tripleSeq[tripleIndex];
    if (moveKey !== expected) {
      failTriple();
      return;
    }
    playSfx('good', { catId: selectedCat });
    reactToMove('player', moveKey);
    spawnFx('enemy', 'slash', { color: '#ffe07a', delay: 190 });
    elements.myBubble.textContent = MOVES[moveKey].label;
    elements.myBubble.classList.remove('is-show');
    void elements.myBubble.offsetWidth;
    elements.myBubble.classList.add('is-show');
    tripleIndex += 1;
    if (tripleIndex >= tripleSeq.length) {
      stopTick();
      completeTriple();
      return;
    }
    elements.enemyTag.textContent = `贴脸三连 ${tripleIndex + 1}/3 · 继续！`;
    setBubbleGlyph(tripleSeq[tripleIndex], `贴脸三连 ${tripleIndex + 1}/3 · 按出「${MOVES[tripleSeq[tripleIndex]].label}」`, '#ffe07a');
    roundInfo.durationMs = TRIPLE_STEP_MS;
    roundInfo.startedAt = performance.now();
    roundInfo.endsAt = performance.now() + TRIPLE_STEP_MS;
    updateTimerDisplay(TRIPLE_STEP_MS);
    startTick();
  }

  function completeTriple() {
    phase = 'transition';
    tripleSeq = null;
    const result = applyTripleSuccess(battle);
    renderFighters();
    showCallout('贴脸三连！', 'triple');
    showDamage(result.damageToEnemy, 'enemy');
    setBubbleNote('三连全中！对手被喷懵了');
    statusEffect();
    playSfx('perfect', { catId: selectedCat });
    animateCat('player', 'ultcast', ACTION_MS.ultcast);
    playVoice('roar', selectedCat, { gain: 0.66 });
    animateCat('enemy', 'reel', 700);
    spawnFx('enemy', 'burst', { color: '#ffe07a', delay: 160, y: 48 });
    spawnFx('enemy', 'ring', { color: '#ffe07a', delay: 200 });
    spawnFx('enemy', 'stars', { color: '#ffe07a', delay: 260, y: 44 });
    reactToHit('enemy');
    lastEventText = `${battle.player.cat.name} 打出贴脸三连`;
    setActionState();
    if (result.ended) {
      schedule(() => {
        if (battle && battle.finished) endMatch();
      }, 900);
      return;
    }
    if (result.triggerTriple) {
      schedule(() => {
        if (battle && !battle.finished) startTripleChallenge();
      }, 1150);
      return;
    }
    schedule(() => {
      if (battle && !battle.finished) beginRound();
    }, 1180);
  }

  function failTriple() {
    phase = 'transition';
    stopTick();
    tripleSeq = null;
    const result = applyTripleFail(battle);
    renderFighters();
    showCallout('三连断了！', 'hit');
    showDamage(result.damageToPlayer, 'player');
    playSfx('hit', { catId: enemyCat });
    animateCat('enemy', 'sass', ACTION_MS.sass);
    spawnFx('player', 'break', { color: enemyCat === 'laowu' ? '#ffb35c' : CAT_MAP[enemyCat].accent, delay: 160 });
    playVoice('sass', enemyCat, { gain: 0.5, cooldown: 60 });
    playVoice('chew', enemyCat, { gain: 0.78, delay: 0.1, cooldown: 80 });
    reactToHit('player');
    statusEffect();
    setActionState();
    if (result.ended) {
      schedule(() => {
        if (battle && battle.finished) endMatch();
      }, 1000);
      return;
    }
    schedule(() => {
      if (battle && !battle.finished) beginRound();
    }, 1380);
  }

  function statusEffect() {
    if (!battle) return;
    const p = battle.player;
    const e = battle.enemy;
    if (p.jimiStacks > 0) setAudience(`基米机动 ×${p.jimiStacks}`);
    if (e.jimiStacks > 0) setAudience(`基米机动 ×${e.jimiStacks}`);
  }

  function buildUltBursts(catId) {
    const pattern = {
      laowu: { cls: 'ring', count: 4 },
      jimi: { cls: 'slash', count: 2 },
      meiqiu: { cls: 'orb', count: 2 },
      naigai: { cls: 'plus', count: 3 },
      orion: { cls: 'star', count: 6 },
      lanpang: { cls: 'meteor', count: 1 }
    }[catId] || { cls: 'star', count: 3 };
    const total = Math.max(pattern.count, ULT_HITS[catId] || pattern.count);
    elements.ultfxHits.innerHTML = '';
    for (let i = 0; i < total; i += 1) {
      const node = document.createElement('span');
      node.className = `mod-wuyiba-ultfx__hit mod-wuyiba-ultfx__hit--${pattern.cls}`;
      node.style.setProperty('--i', String(i));
      node.style.setProperty('--ang', `${Math.round((360 / total) * i - 90)}deg`);
      elements.ultfxHits.append(node);
    }
  }

  function showUltCinematic(cat) {
    elements.ultfx.dataset.cat = cat.id;
    elements.ultfxImg.src = staticSrc(cat.id, 'ult');
    elements.ultfxImg.alt = '';
    const enemyId = battle?.enemy?.id || 'jimi';
    elements.ultfxTarget.src = staticSrc(enemyId, 'hit');
    elements.ultfxTarget.style.setProperty('--face', '1');
    elements.ultfxCat.textContent = `${cat.name} · ${cat.breed}`;
    elements.ultfxName.textContent = cat.ultName;
    elements.ultfxSub.textContent = `炸毛大招 // ${cat.ultDesc.split('；')[0]}`;
    buildUltBursts(cat.id);
    elements.ultfx.hidden = false;
    elements.ultfx.classList.remove('is-show', 'is-impact', 'is-outro');
    void elements.ultfx.offsetWidth;
    elements.ultfx.classList.add('is-show');
    later(() => {
      if (!elements.ultfx.hidden) elements.ultfx.classList.add('is-impact');
    }, 920);
    later(() => {
      if (!elements.ultfx.hidden) elements.ultfx.classList.add('is-outro');
    }, 2080);
  }

  function skipUlt() {
    if (phase !== 'ult' || !ultFinish) return;
    cancelTasks();
    const finish = ultFinish;
    ultFinish = null;
    hideUltFx();
    clearCatAnims('player');
    finish();
  }

  function castUlt() {
    if (!battle || battle.finished || paused || pendingMode) return;
    if (!canCastUltNow()) return;
    unlockAudio();
    clearRoundTimers();
    hideBanner();
    clearCounterHighlight();
    hideUltFx();
    delete elements.battleScene.dataset.enemyUlt;
    phase = 'ult';
    roundInfo = null;
    elements.actions.forEach((button) => {
      button.disabled = true;
    });
    const result = castPlayerUlt(battle);
    const cat = battle.player.cat;
    const reduced = prefersReducedMotion();
    elements.hint.hidden = true;
    elements.ultBtn.hidden = true;
    renderFighters();
    elements.myBubble.textContent = `${cat.ultName}！`;
    elements.myBubble.classList.remove('is-show');
    void elements.myBubble.offsetWidth;
    elements.myBubble.classList.add('is-show');
    showCallout(`${cat.ultName}！`, 'ult');
    if (reduced) showBanner(`${cat.name} 炸毛大招：${cat.ultName}！`, 'ult');
    else showUltCinematic(cat);
    setAudience('炸毛啦！！');
    if (result.totalDamage > 0) showDamage(result.totalDamage, 'enemy');
    if (result.heal > 0) {
      elements.dmg.textContent = `+${result.heal}`;
      elements.dmg.dataset.target = 'player';
      elements.dmg.classList.remove('is-show');
      void elements.dmg.offsetWidth;
      elements.dmg.classList.add('is-show');
    }
    elements.app.dataset.ult = cat.id;
    playSfx('ult', { catId: selectedCat });
    playVoice('ult', selectedCat, { gain: 0.72, cooldown: 200 });
    animateCat('player', 'ultcast', reduced ? 600 : 1300);
    if (!reduced) {
      spawnFx('enemy', 'burst', { color: cat.accent, delay: 980, y: 48 });
      spawnFx('enemy', 'ring', { color: '#ffe07a', delay: 1020 });
      animateCat('enemy', 'reel', 900);
    }
    lastEventText = `${cat.name} 释放「${cat.ultName}」`;
    schedule(() => {
      if (elements.app.dataset.ult === cat.id) delete elements.app.dataset.ult;
    }, reduced ? 900 : 2300);

    const finishDelay = reduced ? 1080 : 2450;
    const finish = () => {
      if (phase !== 'ult') return;
      if (!battle || battle.finished) {
        endMatch();
        return;
      }
      if (result.triggerTriple) startTripleChallenge();
      else beginRound();
    };
    ultFinish = finish;
    schedule(() => {
      ultFinish = null;
      if (!reduced) hideUltFx();
      if (battle && !battle.finished) {
        if (result.ended) endMatch();
        else if (result.triggerTriple) startTripleChallenge();
        else beginRound();
      } else if (battle && battle.finished) {
        endMatch();
      }
    }, finishDelay);
  }

  /* ---------- result ---------- */
  function clearConfetti() {
    elements.confetti.innerHTML = '';
  }

  function spawnConfetti() {
    clearConfetti();
    if (prefersReducedMotion()) return;
    const colors = ['#ffb35c', '#64e7ff', '#ff6fae', '#74ffd0', '#ffe07a', '#c597ff'];
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < 22; i += 1) {
      const piece = document.createElement('span');
      piece.style.setProperty('--x', `${Math.round(6 + Math.random() * 86)}%`);
      piece.style.setProperty('--delay', `${(Math.random() * 0.35).toFixed(2)}s`);
      piece.style.setProperty('--dur', `${(0.9 + Math.random() * 0.8).toFixed(2)}s`);
      piece.style.setProperty('--rot', `${Math.round(-160 + Math.random() * 320)}deg`);
      piece.style.setProperty('--c', colors[i % colors.length]);
      fragment.append(piece);
    }
    elements.confetti.append(fragment);
  }

  function hideResult() {
    elements.result.hidden = true;
    elements.result.classList.remove('is-show', 'is-win', 'is-lose', 'is-settled');
    delete elements.result.dataset.outcome;
    delete elements.result.dataset.cat;
    if (resultRevealTimer) {
      clearLater(resultRevealTimer);
      resultRevealTimer = 0;
    }
    if (resultSettleTimer) {
      clearLater(resultSettleTimer);
      resultSettleTimer = 0;
    }
    clearConfetti();
  }

  function settleResult() {
    if (phase !== 'result' || elements.result.hidden) return;
    elements.result.classList.add('is-settled');
  }

  // 结算弹窗延后弹出：先让玩家完整看到猫咪的胜利 / 失败动作，再盖结算层。
  function revealResultNow() {
    if (phase !== 'result' || !battle || !elements.result.hidden) return;
    if (resultRevealTimer) {
      clearLater(resultRevealTimer);
      resultRevealTimer = 0;
    }
    if (resultSettleTimer) {
      clearLater(resultSettleTimer);
      resultSettleTimer = 0;
    }
    elements.result.hidden = false;
    elements.result.classList.remove('is-settled', 'is-show');
    void elements.resultInner.offsetWidth;
    elements.result.classList.add('is-show');
    const stars = elements.resultStars;
    stars.classList.remove('is-pop');
    void stars.offsetWidth;
    stars.classList.add('is-pop');
    if (elements.result.dataset.outcome === 'win') spawnConfetti();
    if (!prefersReducedMotion()) {
      resultSettleTimer = later(settleResult, 1700);
    } else {
      elements.result.classList.add('is-settled');
    }
    later(() => {
      if (phase === 'result' && !disposed && !elements.result.hidden) {
        elements.againBtn.focus({ preventScroll: true });
      }
    }, prefersReducedMotion() ? 30 : 520);
    updateFootNote();
  }

  function endMatch() {
    if (!battle || phase === 'result') return;
    stopTick();
    cancelTasks();
    clearCounterHighlight();
    hideBanner();
    hideUltFx();
    clearVs();
    ultFinish = null;
    delete elements.battleScene.dataset.enemyUlt;
    elements.pCatRig.classList.remove('is-entering', 'is-landing');
    elements.eCatRig.classList.remove('is-entering', 'is-landing');
    phase = 'result';
    if (resultRevealTimer) {
      clearLater(resultRevealTimer);
      resultRevealTimer = 0;
    }
    if (resultSettleTimer) {
      clearLater(resultSettleTimer);
      resultSettleTimer = 0;
    }
    battle.finished = true;
    const durationMs = Math.max(1, performance.now() - matchStartedAt);
    const durationSec = Math.max(1, durationMs / 1000);
    const summary = computeResult(battle, durationSec);
    const won = summary.won;
    const p = battle.player;
    const e = battle.enemy;

    if (won) {
      const entry = records[mode];
      entry.wins = (entry.wins || 0) + 1;
      entry.maxCombo = Math.max(entry.maxCombo || 0, battle.maxCombo);
      entry.bestTime = entry.bestTime === null || entry.bestTime === undefined
        ? durationSec
        : Math.min(entry.bestTime, durationSec);
      records = { ...records, [mode]: { ...entry } };
      writeJSON(STORAGE.records, records);
      updateRecordsUi();
    }

    elements.app.dataset.phase = 'result';
    elements.result.hidden = true;
    elements.result.classList.remove('is-show', 'is-settled');
    elements.result.classList.toggle('is-win', won);
    elements.result.classList.toggle('is-lose', !won);
    elements.result.dataset.outcome = won ? 'win' : 'lose';
    elements.result.dataset.cat = won ? p.cat.id : e.cat.id;
    elements.resultEyebrow.textContent = won
      ? `VICTORY // ${p.cat.name} 赢了`
      : `DEFEAT // ${e.cat.name} 更会吵`;
    elements.resultTitle.textContent = won ? `${p.cat.name}，吴一把！` : '惜败，下把吴回来！';
    elements.resultStars.innerHTML = [0, 1, 2].map((index) => (
      `<span class="${index < summary.stars ? 'is-on' : 'is-off'}" style="--i:${index}">${index < summary.stars ? '★' : '☆'}</span>`
    )).join('');
    elements.resultStars.setAttribute('aria-label', `${summary.stars} 星评级`);
    elements.resultQuote.textContent = `称号：${summary.badge} · ${won ? `${currentArena.name}今晚归你` : '差一口气势，再蹲一次巷口'}`;
    elements.resultTime.textContent = formatTime(durationSec);
    elements.resultCombo.textContent = `×${battle.maxCombo}`;
    elements.resultPerfect.textContent = String(battle.perfects);
    elements.resultUlt.textContent = String(battle.ultsUsed);
    elements.resultLast.textContent = lastEventText ? `精彩回放 · ${lastEventText}` : '精彩回放 · 巷口风很大，猫毛很乱';

    clearCatAnims('player');
    clearCatAnims('enemy');
    elements.pCatRig.classList.remove('is-entering', 'is-landing', 'is-win', 'is-lose');
    elements.eCatRig.classList.remove('is-entering', 'is-landing', 'is-win', 'is-lose');
    setCatState('player', won ? 'win' : 'lose');
    setCatState('enemy', won ? 'lose' : 'win');
    playSfx(won ? 'win' : 'lose', { catId: won ? selectedCat : enemyCat });
    playVoice(won ? 'win' : 'sad', selectedCat, { gain: 0.68, delay: 0.18 });
    updateFootNote();
    updateUltUi();
    elements.actions.forEach((button) => {
      button.disabled = true;
    });
    resultFocusPrev = document.activeElement;
    // 先留出完整舞台看胜负动作；点击舞台或按空格可提前打开结算。
    resultRevealTimer = later(revealResultNow, prefersReducedMotion() ? 380 : 1900);
  }

  function backToSelect() {
    stopTick();
    cancelTasks();
    clearCounterHighlight();
    hideBanner();
    hideUltFx();
    clearVs();
    clearCallout();
    clearConfetti();
    hideResult();
    ultFinish = null;
    elements.pCatRig.classList.remove('is-entering', 'is-landing', 'is-win', 'is-lose');
    elements.eCatRig.classList.remove('is-entering', 'is-landing', 'is-win', 'is-lose');
    clearCatAnims('player');
    clearCatAnims('enemy');
    elements.fxLayer.innerHTML = '';
    delete elements.battleScene.dataset.enemyUlt;
    elements.battleScene.classList.remove('is-heavy-hit');
    elements.result.hidden = true;
    battle = null;
    roundInfo = null;
    tripleSeq = null;
    phase = 'select';
    elements.app.dataset.phase = 'select';
    delete elements.app.dataset.ult;
    elements.battleScene.hidden = true;
    elements.selectScene.hidden = false;
    elements.actions.forEach((button) => {
      button.disabled = false;
      button.classList.remove('is-counter');
    });
    elements.dodgeBtn.classList.remove('is-cooling', 'is-shake');
    elements.enemyBubble.classList.remove('is-perfect', 'is-feint', 'is-ult', 'is-fog', 'is-revealed');
    elements.enemyBubble.style.removeProperty('--ac');
    elements.myBubble.classList.remove('is-show');
    renderPick();
    updateRecordsUi();
    updateFootNote();
    elements.startBtn.focus({ preventScroll: true });
  }

  /* ---------- mode switch & confirm ---------- */
  function applyMode(nextMode, { animate = true } = {}) {
    if (!MODES.includes(nextMode)) return;
    mode = nextMode;
    persistMode();
    syncModeUi(animate);
  }

  function requestMode(nextMode) {
    if (!MODES.includes(nextMode) || nextMode === mode) return;
    const inProgress = Boolean(battle && !battle.finished && phase !== 'result' && phase !== 'select');
    if (inProgress) {
      pendingMode = nextMode;
      openModeModal(nextMode);
      return;
    }
    if (phase === 'result') {
      applyMode(nextMode);
      backToSelect();
      return;
    }
    applyMode(nextMode);
  }

  function openModeModal(targetMode) {
    const targetLabel = MODE_LABELS[targetMode] || targetMode;
    elements.modalCopy.textContent = `当前对局还在进行，切换到「${targetLabel}」会结束本局并回到选猫界面。本地记录不会受影响。`;
    elements.modal.hidden = false;
    elements.modal.dataset.open = 'true';
    pauseAll();
    later(() => {
      if (!elements.modal.hidden && !disposed) {
        const cancel = elements.modal.querySelector('.mod-wuyiba-modal__cancel');
        cancel?.focus({ preventScroll: true });
      }
    }, 20);
  }

  function closeModeModal(accepted) {
    if (elements.modal.hidden) return;
    elements.modal.hidden = true;
    delete elements.modal.dataset.open;
    const target = pendingMode;
    pendingMode = null;
    if (accepted && target) {
      applyMode(target);
      backToSelect();
      resumeAll();
      pausedFromApp = false;
      return;
    }
    resumeAll();
  }

  /* ---------- pause/resume for game switcher confirm & hidden tab ---------- */
  function pauseFromApp() {
    if (pausedFromApp) return;
    pausedFromApp = true;
    pauseAll();
  }

  function resumeFromApp() {
    pausedFromApp = false;
    if (!pausedByHidden) resumeAll();
  }

  function handleVisibility() {
    if (document.hidden) {
      if (cleanup.isInProgress() && !pausedFromApp && !paused) {
        pausedByHidden = true;
        pauseAll();
      }
    } else if (pausedByHidden && !pausedFromApp) {
      pausedByHidden = false;
      resumeAll();
    }
  }

  /* ---------- alignment on short landscape phones only ---------- */
  function alignCabinet() {
    if (disposed) return;
    // 手机竖屏改为自然文档流：不自动把页面滚到机柜顶部，避免柜体占满可视区
    // 后外层页面无法滑动。仅矮横屏保留一屏对齐。
    if (!window.matchMedia('(max-height: 520px) and (orientation: landscape)').matches) return;
    const header = document.querySelector('.site-header');
    const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const rect = elements.cabinet.getBoundingClientRect();
    const targetTop = window.scrollY + rect.top - headerBottom - 4;
    if (Math.abs(targetTop - window.scrollY) < 2) return;
    window.scrollTo({ top: Math.max(0, targetTop), behavior: 'auto' });
  }

  /* ---------- events ---------- */
  signal.addEventListener('abort', () => {
    disposed = true;
  }, { once: true });

  root.addEventListener('pointerdown', unlockAudio, { capture: true, once: true, signal });

  elements.battleScene.addEventListener('click', () => {
    if (phase === 'intro') skipIntro();
    else if (phase === 'result' && elements.result.hidden) revealResultNow();
  }, { signal });
  elements.result.addEventListener('click', (event) => {
    if (!(event.target instanceof Element) || !event.target.closest('button')) settleResult();
  }, { signal });

  elements.catCards.forEach((card) => {
    card.addEventListener('click', () => selectCat(card.dataset.cat), { signal });
  });
  elements.swapOpp.addEventListener('click', swapOpponent, { signal });
  elements.startBtn.addEventListener('click', startMatch, { signal });
  elements.againBtn.addEventListener('click', () => {
    if (resultFocusPrev && typeof resultFocusPrev.focus === 'function') {
      try { resultFocusPrev.focus({ preventScroll: true }); } catch (error) { /* noop */ }
    }
    startMatch();
  }, { signal });
  elements.changeBtn.addEventListener('click', backToSelect, { signal });

  elements.actions.forEach((button) => {
    button.addEventListener('click', () => {
      const move = button.dataset.move;
      if (elements.ultBtn.hidden) playSfx('click', { catId: selectedCat });
      onActionKey(move);
    }, { signal });
  });
  elements.ultBtn.addEventListener('click', castUlt, { signal });

  elements.modeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const target = button.dataset.modeBtn;
      requestMode(target);
      playSfx('click', { catId: selectedCat });
    }, { signal });
  });

  elements.soundBtn.addEventListener('click', () => {
    muted = !muted;
    writeJSON(STORAGE.muted, muted);
    syncSoundUi();
    if (muted) {
      stopVoices();
    } else {
      unlockAudio();
      loadVoiceBank();
      playSfx('click', { catId: selectedCat });
    }
  }, { signal });

  elements.modalAccept.addEventListener('click', () => closeModeModal(true), { signal });
  elements.modalCancelBtns.forEach((button) => {
    button.addEventListener('click', () => closeModeModal(false), { signal });
  });
  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape' && !elements.modal.hidden) {
      event.preventDefault();
      closeModeModal(false);
      return;
    }
    if (!elements.modal.hidden) return;
    if (event.key === ' ' || event.code === 'Space') {
      if (phase === 'select') {
        const target = event.target;
        const interactive = target instanceof Element && target.closest('input, textarea, select, button, a, [contenteditable="true"]');
        if (interactive) return;
        event.preventDefault();
        startMatch();
        return;
      }
      if (phase === 'intro') {
        event.preventDefault();
        skipIntro();
        return;
      }
      if (phase === 'result' && elements.result.hidden) {
        event.preventDefault();
        revealResultNow();
        return;
      }
      if (phase === 'ult') {
        event.preventDefault();
        skipUlt();
        return;
      }
      if (battle && !battle.finished && battle.player.energy >= ULT_COST) {
        event.preventDefault();
        castUlt();
      }
      return;
    }
    const target = event.target;
    const interactive = target instanceof Element && target.closest('input, textarea, select, button, a, [contenteditable="true"]');
    if (phase === 'select' && interactive) return;
    const keyMap = { '1': 'roar', '2': 'sass', '3': 'hiss', '4': 'dodge' };
    if (keyMap[event.key]) {
      if (phase === 'select') return;
      event.preventDefault();
      onActionKey(keyMap[event.key]);
    }
  }, { signal });

  document.addEventListener('visibilitychange', handleVisibility, { signal });

  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(alignCabinet, 140);
  }, { signal });

  /* ---------- boot ---------- */
  syncModeUi(false);
  syncSoundUi();
  renderPick();
  elements.startBtn.focus({ preventScroll: true });
  later(alignCabinet, 80);

  function cleanup() {
    if (disposed) return;
    disposed = true;
    stopTick();
    cancelTasks();
    controller.abort();
    window.clearTimeout(resizeTimer);
    stopVoices();
    audioBuffers.clear();
    audioLoading = false;
    lastVoiceAt.clear();
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    clearConfetti();
    hideUltFx();
    clearVs();
    elements.fxLayer.innerHTML = '';
    delete elements.app.dataset.ult;
    if (elements.modal && !elements.modal.hidden) elements.modal.hidden = true;
    if (audioCtx) {
      try { audioCtx.close(); } catch (error) { /* noop */ }
      audioCtx = null;
    }
  }

  cleanup.isInProgress = () => Boolean(
    battle && !battle.finished && phase !== 'result' && phase !== 'select'
  );
  cleanup.suspend = () => {
    if (!cleanup.isInProgress()) return false;
    pauseFromApp();
    return true;
  };
  cleanup.resume = () => {
    if (!disposed) resumeFromApp();
  };

  return cleanup;
}