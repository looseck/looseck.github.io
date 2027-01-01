/* ==========================================================================
   TOYBOX_BLASTER.EXE — 纯规则核心
   Pure data + pure functions, no DOM. Shared by runtime and node regression.
   ========================================================================== */

export const WORLD_W = 368;
export const WORLD_H = 207;
export const ARENA = Object.freeze({ left: 10, top: 10, right: 358, bottom: 197 });
// v8 手机端真实纵向加长：同一张地图数据 + 下方扩展可玩区与顶部 HUD 安全留白；桌面端继续使用 368×207 原版世界
export const MOBILE_WORLD_H = 320;
// 手机端纵向加长世界：顶部 HUD 是悬浮在舞台内的按钮条，不占世界高度；
// 上边界贴舞台顶边并给主角贴图留出 4px 头部余量（碰撞半径 5 + top 4 = 最小中心 y 9，
// 贴图从 y 9-9 起绘制，刚好完整贴着画布最上沿，不裁头也不再留一格空气墙）。
export const MOBILE_ARENA = Object.freeze({ left: 10, top: 4, right: 358, bottom: 310 });

export const PLAYER_BASE = Object.freeze({
  maxHp: 100,
  moveSpeed: 92,
  pickupRadius: 18,
  chargeGain: 1,
  shieldDuration: 5,
  invuln: 0.6,
  radius: 5,
  maxCharge: 100,
  weakMult: 2,
  damageTakenMult: 1,
  autoShield: false,
  autoShieldInterval: 12,
  luckBonus: 0,
  supplyHealPct: 0,
  healOnKill: 0,
  ghost: false,
  critBurst: 0,
  pellets: 1,
  weaponId: 'peashooter'
});

/* 补给充能条：每收集 1 个“充能布丁”充 1 格；拿到的补给卡越多，下一张所需布丁越多。
   按 0→12 张逐张推算，累计约 228 个布丁；20 波左右的击杀量刚好能拿满 12 张。 */
export const SUPPLY_CHARGE = Object.freeze({ base: 8, step: 2, cap: 12, recoveryBase: 32, recoveryStep: 8, recoveryMaxStep: 5 });
export function chargeNeedFor(cardsPicked = 0, recoveries = 0) {
  const n = Math.max(0, Math.min(SUPPLY_CHARGE.cap, Math.floor(Number(cardsPicked) || 0)));
  if (n >= SUPPLY_CHARGE.cap) {
    const r = Math.max(0, Math.floor(Number(recoveries) || 0));
    return SUPPLY_CHARGE.recoveryBase + Math.min(r, SUPPLY_CHARGE.recoveryMaxStep) * SUPPLY_CHARGE.recoveryStep;
  }
  return SUPPLY_CHARGE.base + n * SUPPLY_CHARGE.step;
}

export const SPECIAL_CAPS = Object.freeze({ total: 3, angel: 2, demon: 2, sameCard: 1 });
export function specialCapInfo(specials = []) {
  const list = Array.isArray(specials) ? specials : [];
  const unique = new Set(list.filter((id) => SPECIAL_MAP[id]));
  let angel = 0; let demon = 0;
  for (const id of unique) {
    if (SPECIAL_MAP[id].kind === 'angel') angel += 1;
    else if (SPECIAL_MAP[id].kind === 'demon') demon += 1;
  }
  return { total: unique.size, angel, demon, cap: SPECIAL_CAPS };
}
export function canTakeSpecial(specials = [], cardId = '') {
  const card = SPECIAL_MAP[cardId];
  if (!card) return false;
  const info = specialCapInfo(specials);
  if (info.total >= SPECIAL_CAPS.total) return false;
  if (card.kind === 'angel' && info.angel >= SPECIAL_CAPS.angel) return false;
  if (card.kind === 'demon' && info.demon >= SPECIAL_CAPS.demon) return false;
  return !(specials || []).includes(cardId);
}

/* 每波清场后舞台中央出现的传送门；主角走进去才切换下一张地图并回到出生点。 */
export const PORTAL = Object.freeze({ x: 184, y: 103, radius: 13 });
export const PLAYER_START = Object.freeze({ x: 184, y: 148 });

/* ---------------------------- Weapons ------------------------------------ */

export const WEAPONS = Object.freeze({
  peashooter: Object.freeze({
    id: 'peashooter', name: '焦糖豆豆枪', label: '均衡', desc: '中速单发、弹匣大、换弹快，均衡好上手。',
    damage: 7, fireInterval: 0.13, weakMult: 2, magazine: 16, reloadTime: 0.5,
    bulletSpeed: 235, bulletLife: 0.85, spread: 0.055, bulletRadius: 1.6, bulletColor: 'i',
    sfx: 'shoot_pistol', rangeLabel: '中', rateLabel: '快'
  }),
  'toffee-rifle': Object.freeze({
    id: 'toffee-rifle', name: '太妃糖步枪', label: '三连点射', desc: '一次点射 3 发太妃糖，中远距离稳定精准。',
    damage: 6.5, fireInterval: 0.26, weakMult: 2, magazine: 18, reloadTime: 0.65,
    bulletSpeed: 300, bulletLife: 1.3, spread: 0.02, bulletRadius: 1.7, bulletColor: 'p', burst: 3,
    sfx: 'shoot_rifle', rangeLabel: '远', rateLabel: '中'
  }),
  'lollipop-sniper': Object.freeze({
    id: 'lollipop-sniper', name: '棒棒糖狙击枪', label: '远程爆发', desc: '单发高伤、射程全场，瞄准弱点更痛，弹匣很少。',
    damage: 38, fireInterval: 0.72, weakMult: 2.5, magazine: 5, reloadTime: 0.78,
    bulletSpeed: 420, bulletLife: 1.7, spread: 0, bulletRadius: 2.2, bulletColor: 'q',
    sfx: 'shoot_sniper', rangeLabel: '全场', rateLabel: '慢'
  }),
  'bubble-shotgun': Object.freeze({
    id: 'bubble-shotgun', name: '爆米花机', label: '近战爆发', desc: '一次喷出 6 颗爆米花，贴脸高伤并击退敌人，射程很短。',
    damage: 6, fireInterval: 0.55, weakMult: 1.8, magazine: 6, reloadTime: 0.7,
    bulletSpeed: 210, bulletLife: 0.42, spread: 0.22, pellets: 6, bulletRadius: 1.8, bulletColor: 'y',
    knockback: 2.4, sfx: 'shoot_rifle', rangeLabel: '短', rateLabel: '慢'
  }),
  'caramel-minigun': Object.freeze({
    id: 'caramel-minigun', name: '焦糖加特林', label: '转管弹幕', desc: '转管预热后越打越快，持续倾泻糖豆，移动射击散射变大。',
    damage: 5, fireInterval: 0.065, weakMult: 1.8, magazine: 40, reloadTime: 1.0,
    bulletSpeed: 235, bulletLife: 0.72, spread: 0.1, bulletRadius: 1.4, bulletColor: 'p',
    spinUp: true, sfx: 'shoot_pistol', rangeLabel: '短', rateLabel: '极快'
  }),
  'mint-laser': Object.freeze({
    id: 'mint-laser', name: '薄荷激光枪', label: '穿透激光', desc: '发射薄荷激光，自带穿透敌人与障碍物，射速中等。',
    damage: 16, fireInterval: 0.3, weakMult: 2.2, magazine: 10, reloadTime: 0.6,
    bulletSpeed: 520, bulletLife: 0.95, spread: 0, pierceBonus: 99, bulletRadius: 1.6, bulletColor: 'i',
    projectile: 'laser', pierceObstacle: true, sfx: 'shoot_laser', rangeLabel: '全场', rateLabel: '中'
  }),
  'gum-bubbler': Object.freeze({
    id: 'gum-bubbler', name: '巨型泡泡糖枪', label: '减速控制', desc: '发射慢速巨型泡泡糖，命中留下一片黏胶区，大幅减速范围内的敌人。',
    damage: 8, fireInterval: 0.62, weakMult: 1.6, magazine: 5, reloadTime: 0.8,
    bulletSpeed: 135, bulletLife: 1.8, spread: 0.02, bulletRadius: 5.2, bulletColor: 'p',
    projectile: 'gum', slowRadius: 28, slowTime: 3, slowMult: 0.58,
    sfx: 'shoot_pistol', rangeLabel: '中', rateLabel: '慢'
  }),
  'duck-homing': Object.freeze({
    id: 'duck-homing', name: '橡皮鸭追踪枪', label: '自动追踪', desc: '发射会自动追踪最近敌人的橡皮小黄鸭，几乎不用瞄准。',
    damage: 11, fireInterval: 0.42, weakMult: 1.8, magazine: 8, reloadTime: 0.7,
    bulletSpeed: 150, bulletLife: 2.4, spread: 0.04, bulletRadius: 2.3, bulletColor: 'y',
    projectile: 'duck', homing: 3.8, sfx: 'shoot_pistol', rangeLabel: '中', rateLabel: '中'
  })
});

export const WEAPON_LIST = Object.freeze([
  'peashooter', 'toffee-rifle', 'lollipop-sniper', 'bubble-shotgun',
  'caramel-minigun', 'mint-laser', 'gum-bubbler', 'duck-homing'
]);
export const SKILL = Object.freeze({
  damage: 45,
  radius: 36,
  speed: 140,
  life: 0.9,
  radiusProjectile: 5.5,
  cost: 100
});

/* ---------------------------- Enemies ------------------------------------ */

export const ENEMY_TYPES = Object.freeze({
  spring: Object.freeze({
    id: 'spring', name: '弹簧兵', hp: 32, radius: 7, score: 100, contactDamage: 8,
    weakOffset: Object.freeze({ x: 0, y: -6 }), weakR: 3.5,
    crouchTime: 0.3, leapTime: 0.34, landTime: 0.26, leapSpeed: 112
  }),
  balloon: Object.freeze({
    id: 'balloon', name: '气球怪', hp: 22, radius: 7.5, score: 120, contactDamage: 5,
    weakOffset: Object.freeze({ x: 0, y: -5 }), weakR: 3.5,
    driftSpeed: 34, minRange: 70, maxRange: 105, attackInterval: 2.4, inflateTime: 0.4,
    shotSpeed: 52, shotDamage: 6, shotLife: 3.5
  }),
  slime: Object.freeze({
    id: 'slime', name: '布丁史莱姆', hp: 28, radius: 6.5, score: 90, contactDamage: 7,
    weakOffset: Object.freeze({ x: 0, y: -4 }), weakR: 3.2,
    hopTime: 0.42, hopSpeed: 62, splitType: 'slimelet', splitCount: 2
  }),
  slimelet: Object.freeze({
    id: 'slimelet', name: '小布丁', hp: 10, radius: 4.5, score: 40, contactDamage: 4,
    weakOffset: Object.freeze({ x: 0, y: -2.5 }), weakR: 2.4,
    hopTime: 0.32, hopSpeed: 74
  }),
  duck: Object.freeze({
    id: 'duck', name: '橡皮鸭', hp: 30, radius: 7.5, score: 140, contactDamage: 9,
    weakOffset: Object.freeze({ x: 0, y: -5 }), weakR: 3.2,
    windTime: 0.55, chargeSpeed: 150, chargeTime: 0.55, stunTime: 0.7
  }),
  block: Object.freeze({
    id: 'block', name: '积木兵', hp: 48, radius: 8, score: 160, contactDamage: 9,
    weakOffset: Object.freeze({ x: 0, y: -6 }), weakR: 3.5,
    armor: 0.5, moveSpeed: 26, keepRange: 96, throwInterval: 2.8, windTime: 0.45,
    throwSpeed: 62, throwDamage: 8, throwLife: 2.4
  }),
  mouse: Object.freeze({
    id: 'mouse', name: '发条鼠', hp: 18, radius: 6, score: 130, contactDamage: 7,
    weakOffset: Object.freeze({ x: 0, y: -4 }), weakR: 2.8,
    runSpeed: 92, zigzagTime: 1.5, fuseTime: 0.6, explodeRadius: 28, explodeDamage: 12,
    chaseTime: 2.8, fuseTriggerRange: 18, giveUpRange: 34
  }),
  cannon: Object.freeze({
    id: 'cannon', name: '积木炮台', hp: 46, radius: 8, score: 150, contactDamage: 0,
    weakOffset: Object.freeze({ x: 0, y: -4 }), weakR: 3.4,
    static: true, obstacleBound: true, throwInterval: 2.7, windTime: 0.62,
    lobSpeed: 68, lobDamage: 10, lobLife: 3.4, lobSplash: 12, unlockWave: 4
  }),
  bouncer: Object.freeze({
    id: 'bouncer', name: '弹弹糖', hp: 36, radius: 7.5, score: 155, contactDamage: 6,
    weakOffset: Object.freeze({ x: 0, y: -5 }), weakR: 3.3,
    driftSpeed: 30, minRange: 64, maxRange: 112, fireInterval: 2.3, windTime: 0.42,
    shotSpeed: 82, shotDamage: 7, shotLife: 4.6, bounces: 3, unlockWave: 7
  }),
  laser: Object.freeze({
    id: 'laser', name: '激光陀螺', hp: 42, radius: 7.5, score: 175, contactDamage: 6,
    weakOffset: Object.freeze({ x: 0, y: -6 }), weakR: 3.4,
    moveSpeed: 24, keepRange: 118, laserInterval: 3.1, windTime: 1.0,
    beamLife: 0.34, beamDamage: 12, beamLength: 270, unlockWave: 9
  }),
  mummy: Object.freeze({
    id: 'mummy', name: '回魂木偶', hp: 40, radius: 7.5, score: 165, contactDamage: 9,
    weakOffset: Object.freeze({ x: 0, y: -5 }), weakR: 3.3,
    moveSpeed: 48, reviveCount: 1, reviveHp: 0.5, reviveDelay: 1.5, unlockWave: 11
  }),
  shielder: Object.freeze({
    id: 'shielder', name: '糖霜祭司', hp: 46, radius: 8, score: 185, contactDamage: 6,
    weakOffset: Object.freeze({ x: 0, y: -6 }), weakR: 3.5,
    moveSpeed: 25, keepRange: 105, shieldInterval: 4.6, shieldRange: 72, shieldDuration: 4,
    shieldTakenMult: 0.55, unlockWave: 12
  }),
  blinker: Object.freeze({
    id: 'blinker', name: '瞬移幽灵', hp: 34, radius: 7, score: 185, contactDamage: 9,
    weakOffset: Object.freeze({ x: 0, y: -5 }), weakR: 3.2,
    driftSpeed: 26, teleportInterval: 3.2, blinkWind: 0.4, strikeWind: 0.34,
    strikeSpeed: 165, strikeTime: 0.36, recoverTime: 0.65, blinkRangeMin: 22, blinkRangeMax: 34, unlockWave: 13
  }),
  slingshot: Object.freeze({
    id: 'slingshot', name: '橡皮筋弹弓兵', hp: 44, radius: 7.5, score: 180, contactDamage: 5,
    weakOffset: Object.freeze({ x: 0, y: -6 }), weakR: 3.4,
    static: true, moveSpeed: 24, keepRange: 130, fireInterval: 3.2, windTime: 1.15,
    shotSpeed: 250, shotDamage: 14, shotLife: 1.5, unlockWave: 6
  }),
  battery: Object.freeze({
    id: 'battery', name: '漏电电池怪', hp: 50, radius: 7.5, score: 175, contactDamage: 6,
    weakOffset: Object.freeze({ x: 0, y: -6 }), weakR: 3.4,
    moveSpeed: 30, pulseInterval: 4.8, pulseRange: 64, hasteMult: 1.35, hasteTime: 3, shockDamage: 7, unlockWave: 8
  }),
  bubblecrab: Object.freeze({
    id: 'bubblecrab', name: '泡泡机蟹', hp: 58, radius: 8, score: 200, contactDamage: 7,
    weakOffset: Object.freeze({ x: 0, y: -6 }), weakR: 3.5,
    moveSpeed: 24, keepRange: 105, bubbleInterval: 3.4, windTime: 0.45,
    bubbleSpeed: 38, bubbleLife: 6, bubbleRadius: 9, bubbleHp: 3, unlockWave: 10
  }),
  spiky: Object.freeze({
    id: 'spiky', name: '刺刺球玩偶', hp: 56, radius: 8.5, score: 195, contactDamage: 10,
    weakOffset: Object.freeze({ x: 0, y: -6 }), weakR: 3.4,
    moveSpeed: 27, curlTime: 2.2, openTime: 2.0, reflectSpeed: 105, unlockWave: 11
  }),
  gacha: Object.freeze({
    id: 'gacha', name: '扭蛋机怪', hp: 140, radius: 11, score: 320, contactDamage: 8,
    weakOffset: Object.freeze({ x: 0, y: -10 }), weakR: 4.2,
    moveSpeed: 17, summonInterval: 7.0, maxMinions: 4, summonWind: 0.7, unlockWave: 12
  }),
  clown: Object.freeze({
    id: 'clown', name: '小丑怪', hp: 52, radius: 8, score: 215, contactDamage: 8,
    weakOffset: Object.freeze({ x: 0, y: -6 }), weakR: 3.4,
    moveSpeed: 44, phaseInterval: 5.2, phaseTime: 2.0, explodeWind: 0.75, explodeRadius: 32, explodeDamage: 15, unlockWave: 14
  }),
  boss: Object.freeze({
    id: 'boss', name: '失控发条糖果机', boss: true, hp: 900, radius: 18, score: 1500, contactDamage: 14,
    weakOffset: Object.freeze({ x: 0, y: -13 }), weakR: 5.5,
    bulletDamage: 11, summonInterval: 5.5, throwInterval: 1.5,
    ringInterval: 2.4, chargeWind: 0.7, chargeSpeed: 148, chargeTime: 0.55, armor: 0.86
  })
});

export const ENEMY_UNLOCK_WAVE = Object.freeze({
  spring: 1, balloon: 2, cannon: 4, slime: 5, duck: 6, block: 7, slingshot: 6, bouncer: 7, mouse: 8,
  battery: 8, laser: 9, bubblecrab: 10, mummy: 11, spiky: 11, shielder: 12, gacha: 12, blinker: 13, clown: 14
});

/* Boss 随机词缀：越到后期越容易带 1~2 个，最多 2 个。 */
export const BOSS_AFFIXES = Object.freeze([
  Object.freeze({ id: 'sugar-shell', name: '糖壳', desc: '额外获得 25% 最大生命的糖壳护盾，破盾前更耐打', color: '#6ECBFF' }),
  Object.freeze({ id: 'frenzy', name: '狂暴', desc: '生命低于 50% 时移速与攻速提升', color: '#FF8A3D' }),
  Object.freeze({ id: 'regen', name: '再生', desc: '脱战 3 秒后缓慢回复生命', color: '#7BE0B8' }),
  Object.freeze({ id: 'thorn', name: '荆棘', desc: '受击时向四周弹射糖弹', color: '#FF8FA8' }),
  Object.freeze({ id: 'laser-eye', name: '激光眼', desc: '周期发射环形激光弹幕', color: '#FF6B81' }),
  Object.freeze({ id: 'split', name: '分裂', desc: '阶段转换时召唤 2 只小怪', color: '#B07CE8' }),
  Object.freeze({ id: 'overclock', name: '磁暴', desc: '所有技能冷却缩短 20%', color: '#FFD15C' }),
  Object.freeze({ id: 'thick-hide', name: '厚皮', desc: '非弱点命中伤害 -14%，用弱点攻击更有效', color: '#C96A2C' })
]);
export const BOSS_AFFIX_MAP = Object.freeze(Object.fromEntries(BOSS_AFFIXES.map((a) => [a.id, a])));

export function bossAffixChances(wave) {
  const w = Number(wave) || 0;
  if (w < 20) return Object.freeze({ one: 0, two: 0 });
  if (w < 30) return Object.freeze({ one: 0.35, two: 0 });
  if (w < 40) return Object.freeze({ one: 0.6, two: 0.15 });
  return Object.freeze({ one: 0.8, two: 0.35 });
}

export function rollBossAffixes(wave, rng) {
  const chances = bossAffixChances(wave);
  if (chances.one <= 0) return Object.freeze([]);
  const pool = BOSS_AFFIXES.map((a) => a.id);
  const out = [];
  const rollOne = rng();
  if (rollOne > chances.one) return Object.freeze([]);
  out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  if (rng() < chances.two && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return Object.freeze(out);
}

/* Boss 由普通怪改造：保留本体特色，同时都会召唤、环形弹幕、蓄力冲锋和糖爆。 */
export const BOSS_VARIANTS = Object.freeze([
  Object.freeze({ id: 'spring-king', base: 'spring', name: '巨型弹簧国王', color: '#FFE066', trait: '落地冲击波', note: '冲锋撞墙会放出震地糖浪' }),
  Object.freeze({ id: 'balloon-king', base: 'balloon', name: '暴走气球王', color: '#FFB3C1', trait: '扇形气球弹', note: '每次射出的糖弹更多更密' }),
  Object.freeze({ id: 'slime-king', base: 'slime', name: '布丁史莱姆王', color: '#7BE0B8', trait: '阶段分裂', note: '切换阶段时分裂出小布丁' }),
  Object.freeze({ id: 'duck-king', base: 'duck', name: '钢铁橡皮鸭王', color: '#FFE066', trait: '连续冲锋', note: '阶段 2 起连续蓄力冲锋' }),
  Object.freeze({ id: 'block-king', base: 'block', name: '积木堡垒王', color: '#FF9F43', trait: '硬壳减伤', note: '正面更硬，需要瞄准弱点' }),
  Object.freeze({ id: 'mouse-king', base: 'mouse', name: '发条鼠王', color: '#FF8FA8', trait: '召唤自爆鼠', note: '会呼叫发条鼠并快速冲撞' })
]);

export function bossVariantForWave(wave) {
  const tier = Math.max(1, Math.floor((Number(wave) || 10) / 10));
  return BOSS_VARIANTS[(tier - 1) % BOSS_VARIANTS.length];
}

/* ---------------------------- Pickups ------------------------------------ */

export const PICKUP_META = Object.freeze({
  pudding: Object.freeze({ id: 'pudding', name: '充能布丁', charge: 1, color: '#FFE066' }),
  strawberry: Object.freeze({ id: 'strawberry', name: '草莓', heal: 20, color: '#FF6B81' }),
  candy: Object.freeze({ id: 'candy', name: '加速糖', speedBoost: 0.15, time: 4, color: '#6ECBFF' }),
  shield: Object.freeze({ id: 'shield', name: '奶盖护盾', shield: 5, color: '#C8F0FF' })
});
export const PICKUP_KINDS = Object.freeze(['pudding', 'strawberry', 'candy', 'shield']);

/* ---------------------------- Cards -------------------------------------- */

export const FAMILY_META = Object.freeze({
  heal: Object.freeze({ label: '回血', color: '#FF8FA8' }),
  attack: Object.freeze({ label: '攻击', color: '#FF8A3D' }),
  survival: Object.freeze({ label: '生存', color: '#6ECBFF' }),
  utility: Object.freeze({ label: '功能', color: '#7BE0B8' }),
  weapon: Object.freeze({ label: '枪械', color: '#FFD15C' })
});

export const RARITIES = Object.freeze({
  common: Object.freeze({ id: 'common', label: '普通', color: '#FFF8E8', stars: 1, mult: 1, weight: 55 }),
  rare: Object.freeze({ id: 'rare', label: '稀有', color: '#6ECBFF', stars: 2, mult: 1.2, weight: 28 }),
  epic: Object.freeze({ id: 'epic', label: '史诗', color: '#B07CE8', stars: 3, mult: 1.45, weight: 12 }),
  legendary: Object.freeze({ id: 'legendary', label: '传说', color: '#FFD15C', stars: 4, mult: 1.8, weight: 5 })
});

export const RARITY_ORDER = Object.freeze(['common', 'rare', 'epic', 'legendary']);
export const CARD_HAND_CAP = 12;

/* ---------------------- 元素内置冷却 / 反应图鉴 -------------------------- */

export const ELEMENT_ICD = Object.freeze({
  poison: 0.5,
  thunder: 0.35,
  ice: 0.12,
  fire: 0.15,
  fireLock: 1.8,
  freezeLock: 1.5,
  bossFreezeLock: 2.0,
  reaction: 0.5
});

export const ELEMENT_META = Object.freeze([
  Object.freeze({ id: 'toxic', name: '酸毒', icon: 'toxic', color: '#B07CE8',
    desc: '命中附加 3 秒酸毒，每 0.5 秒结算一次；同一敌人刷新内置冷却 0.5 秒。' }),
  Object.freeze({ id: 'zap', name: '雷链', icon: 'zap', color: '#FFD15C',
    desc: '命中后向附近敌人弹跳；同一敌人触发内置冷却 0.35 秒，防止多弹丸重复连锁。' }),
  Object.freeze({ id: 'frost', name: '冰霜', icon: 'frost', color: '#6ECBFF',
    desc: '命中减速并叠冰晶；命中内置冷却 0.12 秒，冻结结束后普通敌人 1.5 秒 / Boss 2 秒无法再被冻结。' }),
  Object.freeze({ id: 'blaze', name: '火焰', icon: 'blaze', color: '#FF8A3D',
    desc: '命中叠火焰印记，满层后 0.6 秒爆炸；命中内置冷却 0.15 秒，爆炸后 1.2 秒内不再叠印记。' }),
  Object.freeze({ id: 'burn', name: '爆燃', icon: 'blaze', color: '#FF8A3D',
    formula: '火 + 毒',
    desc: '火焰爆炸命中带毒目标：消耗酸毒并立刻结算剩余毒伤的 50%，对半径 26 内其他敌人造成 60% 溅射。' }),
  Object.freeze({ id: 'brittle', name: '脆化感电', icon: 'zap', color: '#6ECBFF',
    formula: '冰 + 雷',
    desc: '雷电链命中冻结或冰缓目标：雷链额外 +1 跳，并使目标 2 秒内受到的伤害 +15%。' }),
  Object.freeze({ id: 'melt', name: '融化', icon: 'frost', color: '#FFD15C',
    formula: '冰 + 火',
    desc: '火焰爆炸命中冻结目标：伤害 ×1.5 并解除冻结；命中冰缓目标：伤害 ×1.25 并保留冰缓。' })
]);

export const ELEMENT_REACTIONS = Object.freeze(ELEMENT_META.filter((el) => el.formula));
export const ELEMENT_REACTION_MAP = Object.freeze(Object.fromEntries(ELEMENT_REACTIONS.map((el) => [el.id, el])));

const pctOf = (value) => `${Math.round(value * 100)}%`;
const decimal = (value, digits = 1) => String(Number(value.toFixed(digits)));

const BASE_CARDS = Object.freeze([
  Object.freeze({
    id: 'berry-cake', name: '草莓奶油杯', family: 'heal', icon: 'cake', max: 4, base: 15, step: 1,
    effectText: (value) => `生命上限 +${Math.round(value)}，并回复 25`,
    summaryText: (total) => `生命上限 +${Math.round(total)}`,
    apply(stats, total) { stats.maxHp += Math.round(total); }
  }),
  Object.freeze({
    id: 'bean-boost', name: '焦糖加料', family: 'attack', icon: 'bean', max: 5, base: 0.2, step: 0.01,
    effectText: (value) => `糖豆伤害 +${pctOf(value)}`,
    summaryText: (total) => `伤害 +${pctOf(total)}`,
    apply(stats, total) { stats.damage *= 1 + total; }
  }),
  Object.freeze({
    id: 'quick-trigger', name: '发条扳机', family: 'attack', icon: 'bolt', max: 4, base: 0.12, step: 0.01,
    effectText: (value) => `射速 +${pctOf(value)}`,
    summaryText: (total) => `射速 +${pctOf(total)}`,
    apply(stats, total) { stats.fireInterval = Math.max(0.07, stats.fireInterval / (1 + total)); }
  }),
  Object.freeze({
    id: 'star-needle', name: '星星糖针', family: 'attack', icon: 'star', max: 3, base: 0.15, step: 0.01,
    effectText: (value) => `弱点伤害 +${pctOf(value)}`,
    summaryText: (total) => `弱点伤害 +${pctOf(total)}`,
    apply(stats, total) { stats.weakMult *= 1 + total; }
  }),
  Object.freeze({
    id: 'light-soles', name: '跳跳糖鞋', family: 'survival', icon: 'shoe', max: 4, base: 0.1, step: 0.01,
    effectText: (value) => `移动速度 +${pctOf(value)}`,
    summaryText: (total) => `移动速度 +${pctOf(total)}`,
    apply(stats, total) { stats.moveSpeed *= 1 + total; }
  }),
  Object.freeze({
    id: 'pudding-coat', name: '布丁护盾', family: 'survival', icon: 'pudding', max: 3, base: 1.2, step: 0.1,
    effectText: (value) => `护盾持续 +${decimal(value)} 秒`,
    summaryText: (total) => `护盾 +${decimal(total)} 秒`,
    apply(stats, total) { stats.shieldDuration += total; }
  }),
  Object.freeze({
    id: 'ghost-candy', name: '幽灵糖', family: 'utility', icon: 'ghost', max: 1, base: 1, step: 1, fixedValue: 1,
    effectText: () => '只有主角可以穿过障碍物，并免疫图钉、糖浆、传送带等地形伤害（子弹仍会被障碍挡住）',
    summaryText: () => '穿障碍 + 免疫地形',
    apply(stats) { stats.ghost = true; }
  }),
  Object.freeze({
    id: 'lucky-clover', name: '幸运四叶草', family: 'utility', icon: 'clover', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: (value) => `幸运 +${Math.round(value)}（提高高稀有糖果券概率）`,
    summaryText: (total) => `幸运 +${Math.round(total)}`,
    apply(stats, total) { stats.luckBonus += Math.round(total); }
  }),
  Object.freeze({
    id: 'big-mag', name: '大号糖罐', family: 'utility', icon: 'mag', max: 4, base: 3, step: 1,
    effectText: (value) => `弹匣容量 +${Math.round(value)}`,
    summaryText: (total) => `弹匣 +${Math.round(total)} 发`,
    apply(stats, total) { stats.magazine += Math.round(total); }
  }),
  Object.freeze({
    id: 'quick-reload', name: '快手装糖', family: 'utility', icon: 'reload', max: 4, base: 0.15, step: 0.01,
    effectText: (value) => `换弹时间 -${pctOf(value)}`,
    summaryText: (total) => `换弹 -${pctOf(Math.min(0.85, total))}`,
    apply(stats, total) { stats.reloadTime = Math.max(0.16, stats.reloadTime * Math.max(0.2, 1 - total)); }
  }),
  Object.freeze({
    id: 'sugar-recycle', name: '糖纸回收', family: 'utility', icon: 'pudding', max: 3, base: 0.2, step: 0.01,
    effectText: (value) => `充能布丁能量 +${pctOf(value)}`,
    summaryText: (total) => `布丁能量 +${pctOf(total)}`,
    apply(stats, total) { stats.chargeGain *= 1 + total; }
  }),
  Object.freeze({
    id: 'hard-candy', name: '硬糖外壳', family: 'survival', icon: 'armor', max: 3, base: 0.1, step: 0.01,
    effectText: (value) => `受到伤害 -${pctOf(value)}`,
    summaryText: (total) => `减伤 ${pctOf(Math.min(0.5, total))}`,
    apply(stats, total) { stats.damageTakenMult *= Math.max(0.5, 1 - total); }
  }),
  Object.freeze({
    id: 'big-bean', name: '大号糖豆', family: 'attack', icon: 'bean', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: () => '子弹体积 +25%，伤害 +8%',
    summaryText: (total, count) => `体积 +${25 * Math.max(1, Math.round(count || total))}%`,
    apply(stats, total) {
      const n = Math.max(1, Math.round(total));
      stats.bulletRadius *= Math.pow(1.25, n);
      stats.damage *= Math.pow(1.08, n);
    }
  }),
  Object.freeze({
    id: 'crit-burst', name: '爆裂糖花', family: 'attack', icon: 'star', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: () => '弱点暴击时引发糖爆，波及周围敌人（每层 40% 暴击伤害）',
    summaryText: (total, count) => `暴击糖爆 ×${Math.max(1, Math.round(count || total))}`,
    apply(stats, total) { stats.critBurst += 0.4 * Math.max(1, Math.round(total)); }
  }),
  Object.freeze({
    id: 'twin-shot', name: '双响糖豆', family: 'weapon', icon: 'twin', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: () => '点一次左键耗 1 发子弹，沿准星一前一后射出 2 发糖豆（每发伤害 ×0.8）',
    summaryText: (total, count) => `前后 +${Math.max(1, Math.round(count || total))} 发（单发 ×0.8）`,
    apply(stats, total) { stats.bulletCount += Math.max(1, Math.round(total)); stats.damage *= Math.pow(0.8, Math.max(1, Math.round(total))); }
  }),
  Object.freeze({
    id: 'pierce-candy', name: '穿透糖针', family: 'weapon', icon: 'pierce', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: () => '糖豆可多穿透 1 个敌人（穿透后伤害 ×0.8）',
    summaryText: (total, count) => `穿透 +${Math.max(1, Math.round(count || total))}`,
    apply(stats, total) { stats.pierce += Math.max(1, Math.round(total)); }
  }),
  Object.freeze({
    id: 'bouncy-bean', name: '弹力软糖', family: 'weapon', icon: 'bounce', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: () => '糖豆可弹墙 / 障碍 / 敌人 1 次',
    summaryText: (total, count) => `反弹 +${Math.max(1, Math.round(count || total))}`,
    apply(stats, total) { stats.bounce += Math.max(1, Math.round(total)); }
  }),
  Object.freeze({
    id: 'double-row', name: '并排糖豆', family: 'weapon', icon: 'double', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: () => '点一次左键耗 1 发子弹，左右平行射出 2 发子弹（每发伤害 ×0.8）',
    summaryText: (total, count) => `平行 +${Math.max(1, Math.round(count || total))} 排（单发 ×0.8）`,
    apply(stats, total) { stats.rowCount += Math.max(1, Math.round(total)); stats.damage *= Math.pow(0.8, Math.max(1, Math.round(total))); }
  }),
  Object.freeze({
    id: 'acid-candy', name: '酸雨软糖', family: 'attack', icon: 'toxic', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: (value) => `子弹带酸毒：命中后 3 秒内每秒造成 ${Math.round((0.12 + 0.05 * (Math.max(1, Math.round(value)) - 1)) * 100)}% 武器伤害（内置冷却 0.5 秒）`,
    summaryText: (total) => `酸毒 ${Math.max(1, Math.round(total))} 层`,
    apply(stats, total) { stats.poisonLevel = Math.max(1, Math.round(total)); }
  }),
  Object.freeze({
    id: 'zap-candy', name: '跳跳雷电糖', family: 'attack', icon: 'zap', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: (value) => `雷元素命中后向附近敌人连锁弹跳（最多 ${Math.max(1, Math.round(value)) + 1} 名，造成 ${Math.round((0.4 + 0.08 * (Math.max(1, Math.round(value)) - 1)) * 100)}% 伤害；内置冷却 0.35 秒）`,
    summaryText: (total) => `雷链 +${Math.max(1, Math.round(total)) + 1} 名`,
    apply(stats, total) { stats.thunderLevel = Math.max(1, Math.round(total)); }
  }),
  Object.freeze({
    id: 'frost-candy', name: '薄荷冰晶糖', family: 'attack', icon: 'frost', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: (value) => `冰元素命中减速，累计 ${Math.max(1, Math.round(value)) === 1 ? 3 : 2} 层冻结敌人（Boss 冻结时间减半；内置冷却 0.12 秒，解冻后短暂免冻）`,
    summaryText: (total) => `冰霜 ${Math.max(1, Math.round(total))} 层（${Math.max(1, Math.round(total)) === 1 ? '3' : '2'} 次冻结）`,
    apply(stats, total) { stats.iceLevel = Math.max(1, Math.round(total)); }
  }),
  Object.freeze({
    id: 'blaze-candy', name: '爆辣火焰糖', family: 'attack', icon: 'blaze', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: (value) => `火元素命中 3 次点燃，0.6 秒后爆炸造成 ${Math.round((0.55 + 0.2 * (Math.max(1, Math.round(value)) - 1)) * 100)}% 范围伤害（内置冷却 0.15 秒，爆炸后短暂锁印记）`,
    summaryText: (total) => `爆辣 ${Math.max(1, Math.round(total))} 层（延迟爆炸）`,
    apply(stats, total) { stats.fireLevel = Math.max(1, Math.round(total)); }
  }),
  Object.freeze({
    id: 'rainbow-dust', name: '彩虹元素霜', family: 'attack', icon: 'rainbow', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: () => '所有元素伤害与效果 +25%，冻结时间 +15%',
    summaryText: (total) => `元素增幅 +${25 * Math.max(1, Math.round(total))}%`,
    apply(stats, total) { stats.elementPower = Math.max(stats.elementPower || 1, 1 + 0.25 * Math.max(1, Math.round(total))); }
  }),
  Object.freeze({
    id: 'element-harmony', name: '元素调和糖', family: 'attack', icon: 'harmony', max: 2, base: 1, step: 1, fixedValue: 1,
    effectText: (value) => `元素反应伤害 +${Math.round(20 * Math.max(1, Math.round(value)))}%（同一敌人反应内置冷却 0.5 秒）`,
    summaryText: (total) => `反应伤害 +${Math.round(20 * Math.max(1, Math.round(total)))}%`,
    apply(stats, total) { stats.elementHarmony = Math.max(1, Math.round(total)); }
  }),
  Object.freeze({
    id: 'kindling-wrapper', name: '引火糖纸', family: 'attack', icon: 'kindling', max: 1, base: 1, step: 1, fixedValue: 1,
    effectText: () => '火元素只需命中 2 次就点燃并延迟爆炸（仍受火焰内置冷却与爆炸后锁印记限制）',
    summaryText: () => '火印记 3→2 次',
    apply(stats) { stats.fireKindling = true; }
  })
]);

const exclusiveCard = (weaponId, id, name, icon, desc, summary, apply, extra = {}) => Object.freeze({
  id, name, family: 'weapon', icon, max: 1, base: 1, step: 1, fixedValue: 1, exclusive: weaponId, bonds: ['popcorn-frenzy'],
  effectText: () => desc, summaryText: () => summary || desc, apply, ...extra
});

export const EXCLUSIVE_CARDS = Object.freeze([
  exclusiveCard('peashooter', 'pea-twin', '双响豆豆', 'twin', '每次射击额外射出 1 颗糖豆（单发伤害 ×0.85）', '每次多 1 颗糖豆', (st) => { st.bulletCount += 1; st.damage *= 0.85; }),
  exclusiveCard('peashooter', 'pea-jar', '加料糖罐', 'mag', '弹匣 +6，换弹时间 -15%', '弹匣 +6 / 快换 15%', (st) => { st.magazine += 6; st.reloadTime *= 0.85; }),
  exclusiveCard('peashooter', 'pea-spring', '弹簧糖衣', 'bolt', '射速 +18%，子弹速度 +15%', '射速 +18% / 弹速 +15%', (st) => { st.fireInterval /= 1.18; st.bulletSpeed *= 1.15; }),
  exclusiveCard('toffee-rifle', 'toffee-stock', '稳定枪托', 'bolt', '点射间隔 -18%，散射 -30%', '点射更快更稳', (st) => { st.fireInterval /= 1.18; st.spread *= 0.7; }),
  exclusiveCard('toffee-rifle', 'toffee-pierce', '太妃穿甲糖', 'pierce', '点射糖豆可多穿透 1 个敌人（不穿障碍）', '穿透 +1', (st) => { st.pierce += 1; }),
  exclusiveCard('toffee-rifle', 'toffee-windup', '连射发条', 'double', '三连点射追加 1 发（共 4 发，每发伤害 ×0.85）', '点射 +1 发', (st) => { st.burst += 1; st.damage *= 0.85; }),
  exclusiveCard('lollipop-sniper', 'sniper-scope', '薄荷瞄具', 'star', '弱点伤害 +25%', '弱点 +25%', (st) => { st.weakMult *= 1.25; }),
  exclusiveCard('lollipop-sniper', 'sniper-candy', '糖针校准', 'pierce', '狙击糖弹可多穿透 1 个敌人（不穿障碍）', '穿透 +1', (st) => { st.pierce += 1; }),
  exclusiveCard('lollipop-sniper', 'sniper-quick', '快速拉栓', 'reload', '射速 +18%，换弹时间 -20%', '射速 +18% / 快换 20%', (st) => { st.fireInterval /= 1.18; st.reloadTime *= 0.8; }),
  exclusiveCard('bubble-shotgun', 'popcorn-butter', '双份黄油', 'twin', '每次喷射追加 2 颗爆米花（共 8 颗，每颗伤害 ×0.9）', '弹丸 +2', (st) => { st.pellets += 2; st.damage *= 0.9; }),
  exclusiveCard('bubble-shotgun', 'popcorn-burst', '焦糖爆裂', 'star', '爆米花命中时有 30% 概率小范围爆开，造成 50% 伤害', '30% 命中糖爆', (st) => { st.explodeChance = (st.explodeChance || 0) + 0.3; }),
  exclusiveCard('bubble-shotgun', 'popcorn-bucket', '大桶爆米花', 'mag', '弹匣 +3，击退距离 +30%', '弹匣 +3 / 击退 +30%', (st) => { st.magazine += 3; st.knockback *= 1.3; }),
  exclusiveCard('gum-bubbler', 'gum-chain', '泡泡连锁', 'bounce', '黏胶区半径 +35%，减速效果更强', '黏胶更大更黏', (st) => { st.slowRadius *= 1.35; st.slowMult *= 0.85; }),
  exclusiveCard('gum-bubbler', 'gum-trap', '黏黏陷阱', 'pudding', '泡泡糖存在时间 +35%，伤害 +20%', '泡泡更久 / 伤害 +20%', (st) => { st.bulletLife *= 1.35; st.damage *= 1.2; }),
  exclusiveCard('gum-bubbler', 'gum-giant', '巨型泡泡', 'mag', '泡泡体积 +25%，弹匣 +1', '体积 +25% / 弹匣 +1', (st) => { st.bulletRadius *= 1.25; st.magazine += 1; }),
  exclusiveCard('duck-homing', 'duck-flock', '鸭群出动', 'double', '每次射击额外放出 1 只追踪小黄鸭（每只伤害 ×0.8）', '每次多 1 只鸭', (st) => { st.pellets += 1; st.damage *= 0.8; }),
  exclusiveCard('duck-homing', 'duck-rubber', '橡皮加厚', 'armor', '橡皮鸭伤害 +25%，追踪转向更快', '伤害 +25% / 追踪加强', (st) => { st.damage *= 1.25; st.homing *= 1.35; }),
  exclusiveCard('duck-homing', 'duck-command', '玩具指令', 'bolt', '射速 +18%，弹匣 +2', '射速 +18% / 弹匣 +2', (st) => { st.fireInterval /= 1.18; st.magazine += 2; }),
  exclusiveCard('mint-laser', 'laser-prism', '折射棱镜', 'bounce', '激光命中敌人时向两侧溅射 1 道小激光（不耗弹）', '命中溅射小激光', (st) => { st.laserSplash = true; }),
  exclusiveCard('mint-laser', 'laser-cool', '冷却薄荷', 'reload', '激光射速 +20%，换弹时间 -20%', '射速 +20% / 快换 20%', (st) => { st.fireInterval /= 1.2; st.reloadTime *= 0.8; }),
  exclusiveCard('mint-laser', 'laser-focus', '激光聚焦', 'pierce', '激光伤害 +25%，体积 +20%', '伤害 +25% / 体积 +20%', (st) => { st.damage *= 1.25; st.bulletRadius *= 1.2; }),
  exclusiveCard('caramel-minigun', 'minigun-motor', '高速马达', 'bolt', '转管预热更快：射速 +15%，散射 -25%', '射速 +15% / 散射 -25%', (st) => { st.fireInterval /= 1.15; st.spread *= 0.75; }),
  exclusiveCard('caramel-minigun', 'minigun-storm', '糖粒风暴', 'twin', '每次追加 1 颗糖豆（单发伤害 ×0.85）', '每次多 1 颗糖豆', (st) => { st.bulletCount += 1; st.damage *= 0.85; }),
  exclusiveCard('caramel-minigun', 'minigun-cool', '过热保护', 'reload', '弹匣 +12，换弹时间 -20%', '弹匣 +12 / 快换 20%', (st) => { st.magazine += 12; st.reloadTime *= 0.8; })
]);

export const CARDS = Object.freeze([...BASE_CARDS, ...EXCLUSIVE_CARDS]);
export const CARD_MAP = Object.freeze(Object.fromEntries(CARDS.map((card) => [card.id, card])));

export const RECOVERY_CARDS = Object.freeze([
  Object.freeze({ id: 'refill-heal', name: '草莓奶昔', family: 'heal', icon: 'cake', effectText: '回复 30% 生命上限', healPct: 0.3 }),
  Object.freeze({ id: 'refill-shield', name: '奶盖护盾', family: 'survival', icon: 'pudding', effectText: '获得 5 秒护盾', shield: 5 }),
  Object.freeze({ id: 'refill-speed', name: '跳跳糖果', family: 'utility', icon: 'candy', effectText: '获得 5 秒加速', speed: 5 }),
  Object.freeze({ id: 'refill-ammo', name: '弹药满装', family: 'weapon', icon: 'mag', effectText: '弹匣立刻补满并重置换弹', ammo: true })
]);
export const RECOVERY_MAP = Object.freeze(Object.fromEntries(RECOVERY_CARDS.map((card) => [card.id, card])));

/* ---------------------- 天使 / 恶魔 额外卡片（Boss 掉落） ---------------- */

export const SPECIAL_FAMILY_META = Object.freeze({
  angel: Object.freeze({ label: '天使', color: '#FFF3B0' }),
  demon: Object.freeze({ label: '恶魔', color: '#FF7A7A' })
});

export const SPECIAL_CARDS = Object.freeze([
  Object.freeze({
    id: 'angel-shield', kind: 'angel', family: 'angel', icon: 'angel', name: '天使·圣光壁垒',
    tag: '守护护盾', effectText: '每 12 秒自动生成 1 层护盾，可抵挡一次伤害',
    apply(stats) { stats.autoShield = true; }
  }),
  Object.freeze({
    id: 'angel-fountain', kind: 'angel', family: 'angel', icon: 'cake', name: '天使·生命泉',
    tag: '生命守护', effectText: '生命上限 +30，并立刻回复 50% 生命',
    apply(stats) { stats.maxHp += 30; }
  }),
  Object.freeze({
    id: 'angel-blessing', kind: 'angel', family: 'angel', icon: 'clover', name: '天使·糖豆福泽',
    tag: '幸运祝福', effectText: '幸运 +2；此后每拿一张补给卡回复 15% 生命',
    apply(stats) { stats.luckBonus += 2; stats.supplyHealPct += 0.15; }
  }),
  Object.freeze({
    id: 'angel-savior', kind: 'angel', family: 'angel', icon: 'armor', name: '天使·免死金牌',
    tag: '致命守护', effectText: '每局一次：受到致命伤害时免疫并回复 25% 生命',
    apply(stats) { stats.cheatDeath = true; }
  }),
  Object.freeze({
    id: 'demon-pact', kind: 'demon', family: 'demon', icon: 'demon', name: '恶魔·血肉契约',
    tag: '代价：生命上限', effectText: '代价：最大生命 -25%；效果：造成的全部伤害 +45%',
    apply(stats) { stats.maxHp *= 0.75; stats.damage *= 1.45; }
  }),
  Object.freeze({
    id: 'demon-thirst', kind: 'demon', family: 'demon', icon: 'demon', name: '恶魔·狂潮',
    tag: '代价：换弹变慢', effectText: '代价：换弹时间 +25%；效果：射速 +35%',
    apply(stats) { stats.fireInterval = Math.max(0.07, stats.fireInterval / 1.35); stats.reloadTime *= 1.25; }
  }),
  Object.freeze({
    id: 'demon-eye', kind: 'demon', family: 'demon', icon: 'star', name: '恶魔·痛苦献祭',
    tag: '代价：易伤', effectText: '代价：受到伤害 +25%；效果：弱点伤害 +60%',
    apply(stats) { stats.weakMult *= 1.6; stats.damageTakenMult *= 1.25; }
  })
]);
export const SPECIAL_MAP = Object.freeze(Object.fromEntries(SPECIAL_CARDS.map((card) => [card.id, card])));

export function rollSpecialChoices(rng, specials = []) {
  const available = SPECIAL_CARDS.filter((c) => canTakeSpecial(specials, c.id));
  const angels = available.filter((c) => c.kind === 'angel');
  const demons = available.filter((c) => c.kind === 'demon');
  const picked = [];
  if (angels.length && demons.length) {
    const angel = angels[Math.floor(rng() * angels.length)];
    const demon = demons[Math.floor(rng() * demons.length)];
    const pair = rng() < 0.5 ? [angel, demon] : [demon, angel];
    picked.push(...pair);
  } else if (available.length) {
    const sorted = available.slice();
    for (let i = sorted.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
    }
    picked.push(...sorted.slice(0, Math.min(2, sorted.length)));
  }
  return picked.map((card) => Object.freeze({ cardId: card.id, kind: card.kind, rarity: 'legendary', value: 1, special: true }));
}

export function describeSpecials(specials = []) {
  const counts = {};
  for (const id of specials) counts[id] = (counts[id] || 0) + 1;
  return SPECIAL_CARDS.filter((card) => counts[card.id]).map((card) => ({
    id: card.id,
    name: card.name,
    kind: card.kind,
    color: SPECIAL_FAMILY_META[card.kind].color,
    count: counts[card.id],
    summary: card.effectText
  }));
}

/* ---------------------------- 卡片羁绊 -------------------------------- */

export const BONDS = Object.freeze([
  Object.freeze({ id: 'popcorn-frenzy', name: '爆米花狂热', color: '#FFD15C',
    thresholds: Object.freeze([{ count: 2, desc: '射速 +8%' }, { count: 4, desc: '射速再 +8%，伤害 +12%，每第 7 发额外发射 1 颗免费糖豆' }]) }),
  Object.freeze({ id: 'hard-candy-line', name: '硬糖防线', color: '#6ECBFF',
    thresholds: Object.freeze([{ count: 2, desc: '受到伤害 -8%' }, { count: 4, desc: '受到伤害再 -8%，护盾破碎时释放糖霜冲击波' }]) }),
  Object.freeze({ id: 'lucky-dessert', name: '幸运甜点', color: '#7BE0B8',
    thresholds: Object.freeze([{ count: 2, desc: '幸运 +1' }, { count: 4, desc: '幸运再 +1，额外掉落概率 +10%' }]) }),
  Object.freeze({ id: 'sniper-club', name: '甜点狙击手', color: '#FF8A3D',
    thresholds: Object.freeze([{ count: 2, desc: '弱点伤害 +15%' }, { count: 4, desc: '弱点伤害再 +10%，暴击糖爆 +20% 伤害' }]) }),
  Object.freeze({ id: 'ghost-tea', name: '灵异茶会', color: '#B07CE8',
    thresholds: Object.freeze([{ count: 2, desc: '移动速度 +6%' }, { count: 3, desc: '移动速度再 +6%，伤害 +15%' }]) })
]);
export const BOND_MAP = Object.freeze(Object.fromEntries(BONDS.map((b) => [b.id, b])));
export const GHOST_TEA_CARDS = Object.freeze(['ghost-candy', 'light-soles', 'big-bean']);

export function cardBonds(card) {
  if (card.bonds) return card.bonds;
  if (card.family === 'weapon') return ['popcorn-frenzy'];
  if (card.family === 'survival') return ['hard-candy-line'];
  if (card.family === 'attack') return ['sniper-club'];
  if (card.family === 'heal' || card.family === 'utility') return ['lucky-dessert'];
  return [];
}

export function bondCounts(upgrades = {}) {
  const counts = { 'popcorn-frenzy': 0, 'hard-candy-line': 0, 'lucky-dessert': 0, 'sniper-club': 0, 'ghost-tea': 0 };
  for (const card of CARDS) {
    const count = upgrades[card.id]?.count || 0;
    if (!count) continue;
    for (const bid of cardBonds(card)) {
      if (bid in counts) counts[bid] += count;
    }
    if (GHOST_TEA_CARDS.includes(card.id)) counts['ghost-tea'] += count;
  }
  return counts;
}

export function bondStates(upgrades = {}) {
  const counts = bondCounts(upgrades);
  return BONDS.map((bond) => {
    const count = counts[bond.id] || 0;
    let level = 0;
    for (const th of bond.thresholds) if (count >= th.count) level += 1;
    return { id: bond.id, name: bond.name, color: bond.color, count, level, thresholds: bond.thresholds };
  });
}

export function bondPreview(upgrades, card) {
  const before = bondCounts(upgrades);
  const after = { ...before };
  for (const bid of new Set([...cardBonds(card), ...(GHOST_TEA_CARDS.includes(card.id) ? ['ghost-tea'] : [])])) {
    after[bid] = (after[bid] || 0) + 1;
  }
  const activated = [];
  for (const bond of BONDS) {
    const b = before[bond.id] || 0;
    const a = after[bond.id] || 0;
    for (const th of bond.thresholds) {
      if (b < th.count && a >= th.count) activated.push(`${bond.name}：${th.desc}`);
    }
  }
  return activated;
}

/* ---------------------------- 大招 -------------------------------------- */

export const ULTS = Object.freeze({
  'sugar-overload': Object.freeze({
    id: 'sugar-overload', name: '糖分过载', label: '爆发', icon: 'bolt',
    desc: '8 秒内射速 +40%、伤害 +25%、移速 +10%；结束后 4 秒虚弱：射速与移速 -15%',
    cooldown: 25, energyMax: 100, duration: 8, weakDuration: 4, fireRate: 1.4, damage: 1.25, speed: 1.1
  }),
  'time-stop': Object.freeze({
    id: 'time-stop', name: '时间暂停', label: '控制', icon: 'reload',
    desc: '敌人与敌弹静止 3.5 秒（Boss 缩短为 1.5 秒）',
    cooldown: 28, energyMax: 100, duration: 3.5, bossDuration: 1.5
  }),
  'whale-rush': Object.freeze({
    id: 'whale-rush', name: '鲸鱼冲冲', label: '清场', icon: 'star',
    desc: '大肥鲸携全屏海浪从舞台下方向上方横扫：伤害并向上击退所有敌人（含固定怪），清除全部敌弹，对 Boss 造成高额伤害',
    cooldown: 30, energyMax: 100, damage: 55, bossDamage: 130, knockback: 34
  }),
  'cream-barrier': Object.freeze({
    id: 'cream-barrier', name: '奶盖结界', label: '守护', icon: 'pudding',
    desc: '立刻获得 6 秒护盾并回复 20% 生命，清除自身附近敌弹',
    cooldown: 35, energyMax: 100, shield: 6, healPct: 0.2, clearRadius: 60
  })
});
export const ULT_LIST = Object.freeze(['sugar-overload', 'time-stop', 'whale-rush', 'cream-barrier']);
export const ULT_ENERGY_PER_KILL = Object.freeze({ normal: 3, elite: 10, boss: 20 });

/* ---------------------------- 挑战契约 / 混沌暴走 -------------------------- */
export const CONTRACTS = Object.freeze({
  none: Object.freeze({ id: 'none', name: '标准契约', label: '常规', desc: '标准难度，无额外修正。', enemyHp: 1, enemyDamage: 1, enemySpeed: 1, luck: 0, chargeGain: 1 }),
  'hard-candy': Object.freeze({ id: 'hard-candy', name: '硬糖试炼', label: '挑战', desc: '敌人生命与伤害 +15%，幸运 +2。', enemyHp: 1.15, enemyDamage: 1.15, enemySpeed: 1, luck: 2, chargeGain: 1 }),
  'sugar-storm': Object.freeze({ id: 'sugar-storm', name: '暴走契约', label: '高风险', desc: '敌人移速 +10%、生命 +10%，幸运 +1，布丁充能 +15%。', enemyHp: 1.1, enemyDamage: 1, enemySpeed: 1.1, luck: 1, chargeGain: 1.15 })
});
export const CONTRACT_LIST = Object.freeze(['none', 'hard-candy', 'sugar-storm']);
export const CHAOS_RULES = Object.freeze([
  Object.freeze({ id: 'thick-sugar', name: '厚糖装甲', desc: '本波敌人生命 +20%', enemyHp: 1.2, enemySpeed: 1, enemyDamage: 1 }),
  Object.freeze({ id: 'wind-up', name: '失控发条', desc: '本波敌人移速 +15%', enemyHp: 1, enemySpeed: 1.15, enemyDamage: 1 }),
  Object.freeze({ id: 'spicy-pop', name: '爆辣糖粉', desc: '本波敌人伤害 +15%', enemyHp: 1, enemySpeed: 1, enemyDamage: 1.15 })
]);
export function isChaosWave(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return w > 30 && w % 5 === 0 && w % 10 !== 0;
}
export function rollChaosRule(rng) {
  return CHAOS_RULES[Math.floor(rng() * CHAOS_RULES.length)] || CHAOS_RULES[0];
}

export function createUpgrades() { return {}; }

export function totalCardCount(upgrades = {}) {
  return CARDS.reduce((sum, card) => sum + (upgrades[card.id]?.count || 0), 0);
}

export function cardCapReached(upgrades = {}) {
  return totalCardCount(upgrades) >= CARD_HAND_CAP;
}

export function computeStats(upgrades = {}, weaponId = 'peashooter', specials = []) {
  const weapon = WEAPONS[weaponId] || WEAPONS.peashooter;
  const stats = {
    ...PLAYER_BASE,
    ...weapon,
    weaponId: weapon.id,
    weaponName: weapon.name,
    bulletCount: 1,
    rowCount: 1,
    pierce: weapon.pierceBonus || 0,
    bounce: 0,
    shieldDuration: PLAYER_BASE.shieldDuration,
    damageTakenMult: 1,
    autoShield: false,
    autoShieldInterval: PLAYER_BASE.autoShieldInterval,
    luckBonus: 0,
    supplyHealPct: 0,
    healOnKill: 0,
    ghost: false,
    critBurst: 0,
    cheatDeath: false,
    burst: weapon.burst || 1,
    projectile: weapon.projectile || 'bullet',
    pierceObstacle: Boolean(weapon.pierceObstacle),
    slowRadius: weapon.slowRadius || 0,
    slowTime: weapon.slowTime || 0,
    slowMult: weapon.slowMult || 0.6,
    homing: weapon.homing || 0,
    knockback: weapon.knockback || 0,
    explodeChance: 0,
    laserSplash: false,
    poisonLevel: 0,
    thunderLevel: 0,
    iceLevel: 0,
    fireLevel: 0,
    elementPower: 1,
    elementHarmony: 0,
    fireKindling: false,
    gumBurstRatio: weapon.gumBurstRatio || 0,
    bondFreeShotEvery: 0,
    bondShieldNova: false,
    bondLuckDrop: false,
    gunAwaken: false,
    pellets: Math.max(1, Math.round(weapon.pellets || 1))
  };
  for (const card of CARDS) {
    const entry = upgrades[card.id];
    if (!entry || !entry.count) continue;
    card.apply(stats, Number(entry.total) || 0, entry.count);
  }
  for (const sid of specials || []) {
    const special = SPECIAL_MAP[sid];
    if (special) special.apply(stats);
  }
  // 羁绊效果
  const bCounts = bondCounts(upgrades);
  if ((bCounts['popcorn-frenzy'] || 0) >= 2) stats.fireInterval /= 1.08;
  if ((bCounts['popcorn-frenzy'] || 0) >= 4) {
    stats.fireInterval /= 1.08; stats.damage *= 1.12; stats.bondFreeShotEvery = 7;
  }
  if ((bCounts['hard-candy-line'] || 0) >= 2) stats.damageTakenMult *= 0.92;
  if ((bCounts['hard-candy-line'] || 0) >= 4) { stats.damageTakenMult *= 0.92; stats.bondShieldNova = true; }
  if ((bCounts['lucky-dessert'] || 0) >= 2) stats.luckBonus += 1;
  if ((bCounts['lucky-dessert'] || 0) >= 4) { stats.luckBonus += 1; stats.bondLuckDrop = true; }
  if ((bCounts['sniper-club'] || 0) >= 2) stats.weakMult *= 1.15;
  if ((bCounts['sniper-club'] || 0) >= 4) { stats.weakMult *= 1.1; stats.critBurst += 0.2; }
  if ((bCounts['ghost-tea'] || 0) >= 2) stats.moveSpeed *= 1.06;
  if ((bCounts['ghost-tea'] || 0) >= 3) { stats.moveSpeed *= 1.06; stats.damage *= 1.15; }
  // 枪械觉醒：同一把枪的专属卡集齐 2 张
  const exclOwned = EXCLUSIVE_CARDS.filter((c) => c.exclusive === weapon.id && (upgrades[c.id]?.count || 0) > 0).length;
  if (exclOwned >= 2) {
    stats.gunAwaken = true;
    if (weapon.id === 'peashooter') stats.damage *= 1.15;
    else if (weapon.id === 'toffee-rifle') stats.fireInterval /= 1.1;
    else if (weapon.id === 'lollipop-sniper') stats.weakMult *= 1.2;
    else if (weapon.id === 'bubble-shotgun') stats.pellets += 2;
    else if (weapon.id === 'caramel-minigun') stats.fireInterval /= 1.15;
    else if (weapon.id === 'mint-laser') stats.damage *= 1.2;
    else if (weapon.id === 'gum-bubbler') { stats.slowRadius *= 1.2; stats.slowMult *= 0.88; }
    else if (weapon.id === 'duck-homing') stats.pellets += 1;
  }
  stats.maxHp = Math.max(10, Math.round(stats.maxHp));
  stats.reloadTime = Math.max(0.16, stats.reloadTime);
  stats.magazine = Math.max(1, Math.round(stats.magazine));
  stats.reloadTime = Math.max(0.16, stats.reloadTime);
  stats.moveSpeed = Number(stats.moveSpeed.toFixed(2));
  stats.damage = Number(stats.damage.toFixed(3));
  stats.fireInterval = Number(Math.max(0.07, stats.fireInterval).toFixed(4));
  stats.weakMult = Number(stats.weakMult.toFixed(3));
  stats.pickupRadius = Number(stats.pickupRadius.toFixed(2));
  stats.chargeGain = Number(stats.chargeGain.toFixed(3));
  stats.shieldDuration = Number(stats.shieldDuration.toFixed(2));
  stats.bulletRadius = Number(stats.bulletRadius.toFixed(2));
  stats.damageTakenMult = Number(stats.damageTakenMult.toFixed(3));
  stats.luckBonus = Math.round(stats.luckBonus);
  stats.supplyHealPct = Number(stats.supplyHealPct.toFixed(3));
  stats.healOnKill = Number(stats.healOnKill.toFixed(3));
  stats.critBurst = Number(stats.critBurst.toFixed(3));
  stats.pellets = Math.max(1, Math.round(stats.pellets));
  stats.burst = Math.max(1, Math.round(stats.burst || 1));
  stats.explodeChance = Number((stats.explodeChance || 0).toFixed(3));
  stats.slowRadius = Number((stats.slowRadius || 0).toFixed(1));
  stats.slowTime = Number((stats.slowTime || 0).toFixed(2));
  stats.slowMult = Number((stats.slowMult || 0.6).toFixed(3));
  stats.homing = Number((stats.homing || 0).toFixed(2));
  stats.knockback = Number((stats.knockback || 0).toFixed(2));
  stats.poisonLevel = Math.max(0, Math.round(stats.poisonLevel || 0));
  stats.thunderLevel = Math.max(0, Math.round(stats.thunderLevel || 0));
  stats.iceLevel = Math.max(0, Math.round(stats.iceLevel || 0));
  stats.fireLevel = Math.max(0, Math.round(stats.fireLevel || 0));
  stats.elementPower = Number((stats.elementPower || 1).toFixed(3));
  stats.elementHarmony = Math.max(0, Math.round(stats.elementHarmony || 0));
  stats.fireKindling = Boolean(stats.fireKindling);
  stats.gumBurstRatio = Number((weapon.projectile === 'gum' ? Math.max(0.2, Math.min(0.6, stats.gumBurstRatio || 0.35)) : 0).toFixed(3));
  return stats;
}

function roundToStep(value, step) {
  const decimals = step >= 1 ? 0 : Math.round(-Math.log10(step));
  return Number((Math.round(value / step + 1e-9) * step).toFixed(decimals));
}

export function cardPickValue(card, rarityId) {
  if (card.fixedValue !== undefined) return card.fixedValue;
  const rarity = RARITIES[rarityId] || RARITIES.common;
  return roundToStep(card.base * rarity.mult, card.step);
}

export function rarityWeights(luck = 0) {
  const l = Math.max(0, luck);
  return Object.freeze({
    common: Math.max(8, Math.round(55 - l * 16)),
    rare: Math.round(28 + l * 4),
    epic: Math.round(12 + l * 8),
    legendary: Math.round(5 + l * 4)
  });
}

export function totalRarityWeights(luck = 0) {
  const weights = rarityWeights(luck);
  return RARITY_ORDER.reduce((sum, key) => sum + weights[key], 0);
}

export function rollRarity(rng, luck = 0) {
  const weights = rarityWeights(luck);
  const total = totalRarityWeights(luck);
  let roll = rng() * total;
  for (const key of RARITY_ORDER) {
    roll -= weights[key];
    if (roll < 0) return key;
  }
  return 'common';
}

export function rollRecoveryChoices(rng, count = 3) {
  const pool = RECOVERY_CARDS.slice();
  const chosen = [];
  while (chosen.length < count && pool.length) {
    const index = Math.floor(rng() * pool.length);
    const [card] = pool.splice(index, 1);
    chosen.push(Object.freeze({
      cardId: card.id,
      rarity: 'common',
      value: 1,
      recovery: true
    }));
  }
  return chosen;
}

export function rollCardChoices(rng, upgrades = {}, options = {}) {
  if (cardCapReached(upgrades)) return rollRecoveryChoices(rng);
  const weaponId = options.weaponId || 'peashooter';
  const eligible = CARDS.filter((card) => (upgrades[card.id]?.count || 0) < card.max
    && (!card.exclusive || card.exclusive === weaponId));
  if (!eligible.length) return rollRecoveryChoices(rng);
  const normalPool = eligible.filter((card) => !card.exclusive);
  const exclusivePool = eligible.filter((card) => card.exclusive);
  const relatedPool = eligible.filter((card) => card.exclusive === weaponId || card.family === 'weapon');
  const chosen = [];
  const luck = options.luck || 0;
  let exclusiveChosen = 0;
  // 每次三选一只有 24% 概率出现 1 张当前枪械的专属强化（最多 1 张）；保底时首格必出当前枪械相关卡
  const exclusiveSlot = exclusivePool.length && rng() < 0.24 ? Math.floor(rng() * 3) : -1;
  while (chosen.length < 3) {
    let source = null;
    if (chosen.length === 0 && options.guaranteedRelated && relatedPool.length) {
      source = relatedPool;
    } else if (chosen.length === exclusiveSlot && exclusiveChosen < 1 && exclusivePool.length) {
      source = exclusivePool;
    } else if (normalPool.length) {
      source = normalPool;
    } else if (exclusivePool.length) {
      source = exclusivePool;
    } else if (relatedPool.length) {
      source = relatedPool;
    }
    if (!source || !source.length) break;
    const index = Math.floor(rng() * source.length);
    const [card] = source.splice(index, 1);
    for (const pool of [normalPool, exclusivePool, relatedPool]) {
      const at = pool.indexOf(card);
      if (at >= 0 && pool !== source) pool.splice(at, 1);
    }
    if (card.exclusive) exclusiveChosen += 1;
    const rarity = rollRarity(rng, luck);
    chosen.push(Object.freeze({
      cardId: card.id,
      rarity,
      value: cardPickValue(card, rarity),
      exclusive: Boolean(card.exclusive)
    }));
  }
  if (!chosen.length) return rollRecoveryChoices(rng);
  return chosen;
}

export function applyCardPick(upgrades, choice) {
  if (choice.recovery || RECOVERY_MAP[choice.cardId]) {
    throw new Error('Recovery cards are applied at runtime');
  }
  const card = CARD_MAP[choice.cardId];
  if (!card) throw new Error(`Unknown card: ${choice.cardId}`);
  const current = upgrades[choice.cardId] || { count: 0, total: 0 };
  if (current.count >= card.max) throw new Error('Card is at max level');
  if (totalCardCount(upgrades) >= CARD_HAND_CAP) throw new Error('Card hand is full');
  return {
    ...upgrades,
    [choice.cardId]: {
      count: current.count + 1,
      total: Number(((Number(current.total) || 0) + Number(choice.value || 0)).toFixed(4))
    }
  };
}

export function describeUpgrades(upgrades = {}) {
  const list = [];
  for (const card of CARDS) {
    const entry = upgrades[card.id];
    if (!entry || !entry.count) continue;
    list.push({
      id: card.id,
      name: card.name,
      family: card.family,
      familyLabel: FAMILY_META[card.family].label,
      color: FAMILY_META[card.family].color,
      count: entry.count,
      max: card.max,
      summary: card.summaryText(Number(entry.total) || 0, entry.count)
    });
  }
  return list;
}

/* ---------------------------- Arena / terrain ---------------------------- */

export const TERRAIN_META = Object.freeze({
  boost: Object.freeze({ id: 'boost', label: '薄荷加速带', kind: 'buff', color: '#7BE0B8' }),
  pad: Object.freeze({ id: 'pad', label: '弹簧垫', kind: 'buff', color: '#FFE066' }),
  syrup: Object.freeze({ id: 'syrup', label: '糖浆黏地', kind: 'debuff', color: '#C96A2C' }),
  conveyor: Object.freeze({ id: 'conveyor', label: '糖果传送带', kind: 'debuff', color: '#6ECBFF' }),
  spike: Object.freeze({ id: 'spike', label: '图钉陷阱', kind: 'debuff', color: '#FF8FA8' })
});

export const ARENA_TEMPLATES = Object.freeze([
  Object.freeze({
    id: 'birthday', name: '生日桌布',
    obstacles: [
      { kind: 'gift', x: 34, y: 34, w: 24, h: 18 },
      { kind: 'blocks', x: 312, y: 42, w: 20, h: 22 },
      { kind: 'toybox', x: 168, y: 163, w: 32, h: 18 }
    ],
    terrains: [
      { kind: 'boost', x: 112, y: 26, w: 36, h: 18 },
      { kind: 'syrup', x: 240, y: 126, w: 40, h: 22 }
    ]
  }),
  Object.freeze({
    id: 'block-castle', name: '积木城堡',
    obstacles: [
      { kind: 'blocks', x: 58, y: 54, w: 20, h: 22 },
      { kind: 'blocks', x: 100, y: 54, w: 20, h: 22 },
      { kind: 'blocks', x: 248, y: 128, w: 20, h: 22 },
      { kind: 'blocks', x: 290, y: 128, w: 20, h: 22 }
    ],
    terrains: [
      { kind: 'spike', x: 168, y: 64, w: 32, h: 24 },
      { kind: 'pad', x: 44, y: 156, w: 22, h: 22 }
    ]
  }),
  Object.freeze({
    id: 'snack-corner', name: '零食角',
    obstacles: [
      { kind: 'can', x: 48, y: 144, w: 18, h: 22 },
      { kind: 'can', x: 72, y: 144, w: 18, h: 22 },
      { kind: 'book', x: 282, y: 30, w: 26, h: 16 },
      { kind: 'gift', x: 318, y: 152, w: 24, h: 18 }
    ],
    terrains: [
      { kind: 'conveyor', x: 148, y: 24, w: 76, h: 16, dx: 1, dy: 0 },
      { kind: 'boost', x: 150, y: 166, w: 68, h: 16 }
    ]
  }),
  Object.freeze({
    id: 'crayon-yard', name: '蜡笔小院',
    obstacles: [
      { kind: 'crayon', x: 110, y: 72, w: 8, h: 86 },
      { kind: 'crayon', x: 250, y: 40, w: 8, h: 86 },
      { kind: 'toybox', x: 40, y: 28, w: 32, h: 18 }
    ],
    terrains: [
      { kind: 'syrup', x: 154, y: 132, w: 62, h: 24 },
      { kind: 'spike', x: 154, y: 42, w: 62, h: 22 }
    ]
  }),
  Object.freeze({
    id: 'bookshelf', name: '绘本山',
    obstacles: [
      { kind: 'book', x: 130, y: 34, w: 26, h: 16 },
      { kind: 'book', x: 214, y: 34, w: 26, h: 16 },
      { kind: 'book', x: 132, y: 156, w: 26, h: 16 },
      { kind: 'book', x: 214, y: 156, w: 26, h: 16 }
    ],
    terrains: [
      { kind: 'pad', x: 174, y: 96, w: 20, h: 20 },
      { kind: 'conveyor', x: 32, y: 90, w: 60, h: 16, dx: 0, dy: 1 },
      { kind: 'conveyor', x: 276, y: 90, w: 60, h: 16, dx: 0, dy: -1 }
    ]
  }),
  Object.freeze({
    id: 'marble-pit', name: '弹珠堆',
    obstacles: [
      { kind: 'marble', x: 70, y: 90, w: 22, h: 22 },
      { kind: 'marble', x: 276, y: 90, w: 22, h: 22 },
      { kind: 'gift', x: 170, y: 28, w: 24, h: 18 }
    ],
    terrains: [
      { kind: 'boost', x: 118, y: 156, w: 48, h: 18 },
      { kind: 'spike', x: 204, y: 156, w: 48, h: 18 }
    ]
  }),
  Object.freeze({
    id: 'picnic', name: '野餐垫',
    obstacles: [
      { kind: 'can', x: 164, y: 76, w: 18, h: 22 },
      { kind: 'can', x: 188, y: 76, w: 18, h: 22 },
      { kind: 'blocks', x: 40, y: 36, w: 20, h: 22 },
      { kind: 'toybox', x: 298, y: 158, w: 32, h: 18 }
    ],
    terrains: [
      { kind: 'conveyor', x: 84, y: 118, w: 64, h: 16, dx: 1, dy: 0 },
      { kind: 'conveyor', x: 220, y: 118, w: 64, h: 16, dx: -1, dy: 0 }
    ]
  }),
  Object.freeze({
    id: 'boss-stage', name: '发条舞台',
    boss: true,
    obstacles: [
      { kind: 'blocks', x: 42, y: 46, w: 20, h: 22 },
      { kind: 'blocks', x: 306, y: 46, w: 20, h: 22 },
      { kind: 'blocks', x: 42, y: 142, w: 20, h: 22 },
      { kind: 'blocks', x: 306, y: 142, w: 20, h: 22 }
    ],
    terrains: [
      { kind: 'boost', x: 176, y: 26, w: 16, h: 30 }
    ]
  })
]);

export const OBSTACLES = ARENA_TEMPLATES[0].obstacles;

// 手机纵向扩展区的共享场景布置（按同一套模板 id 追加，不复制第二份地图数据）
const TALL_EXTRAS = Object.freeze({
  birthday: {
    obstacles: [{ kind: 'toybox', x: 52, y: 226, w: 32, h: 18 }],
    terrains: [{ kind: 'boost', x: 272, y: 226, w: 48, h: 16 }]
  },
  'block-castle': {
    obstacles: [{ kind: 'blocks', x: 60, y: 232, w: 20, h: 22 }, { kind: 'blocks', x: 284, y: 232, w: 20, h: 22 }],
    terrains: [{ kind: 'pad', x: 172, y: 250, w: 22, h: 22 }]
  },
  'snack-corner': {
    obstacles: [{ kind: 'gift', x: 46, y: 236, w: 24, h: 18 }],
    terrains: [{ kind: 'conveyor', x: 136, y: 224, w: 88, h: 16, dx: 1, dy: 0 }]
  },
  'crayon-yard': {
    obstacles: [{ kind: 'crayon', x: 118, y: 216, w: 8, h: 62 }],
    terrains: [{ kind: 'syrup', x: 220, y: 244, w: 60, h: 24 }]
  },
  bookshelf: {
    obstacles: [{ kind: 'book', x: 62, y: 238, w: 26, h: 16 }],
    terrains: [{ kind: 'boost', x: 272, y: 232, w: 44, h: 18 }]
  },
  'marble-pit': {
    obstacles: [{ kind: 'marble', x: 284, y: 238, w: 22, h: 22 }],
    terrains: [{ kind: 'spike', x: 150, y: 244, w: 48, h: 18 }]
  },
  picnic: {
    obstacles: [{ kind: 'can', x: 280, y: 222, w: 18, h: 22 }],
    terrains: [{ kind: 'boost', x: 118, y: 242, w: 52, h: 18 }]
  },
  'boss-stage': {
    obstacles: [{ kind: 'blocks', x: 46, y: 246, w: 20, h: 22 }, { kind: 'blocks', x: 302, y: 246, w: 20, h: 22 }],
    terrains: [{ kind: 'pad', x: 174, y: 250, w: 20, h: 20 }]
  }
});

export function buildArena(templateId = 'birthday', tall = false) {
  const template = ARENA_TEMPLATES.find((tpl) => tpl.id === templateId) || ARENA_TEMPLATES[0];
  const extra = tall ? (TALL_EXTRAS[template.id] || null) : null;
  return {
    id: template.id,
    name: template.name,
    tall: Boolean(tall),
    obstacles: template.obstacles.concat(extra ? extra.obstacles : []).map((o) => ({ ...o })),
    terrains: template.terrains.concat(extra ? extra.terrains : []).map((t, i) => ({ ...t, phase: (i * 0.47) % 1 }))
  };
}

export function pickArenaTemplate(wave, rng, lastId = '') {
  if (wave % 10 === 0) return 'boss-stage';
  const pool = ARENA_TEMPLATES.filter((tpl) => !tpl.boss && tpl.id !== lastId);
  const list = pool.length ? pool : ARENA_TEMPLATES.filter((tpl) => !tpl.boss);
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))].id;
}

export function terrainAt(x, y, terrains = []) {
  for (let i = 0; i < terrains.length; i += 1) {
    const t = terrains[i];
    if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) return t;
  }
  return null;
}

export function spikeCyclePos(terrain, time) {
  return (time * 0.555 + (terrain.phase || 0)) % 1;
}

export function spikeIsActive(terrain, time) {
  return spikeCyclePos(terrain, time) > 0.72;
}

export function queryObstacleHit(x, y, radius = 0, obstacles = OBSTACLES) {
  for (let i = 0; i < obstacles.length; i += 1) {
    const o = obstacles[i];
    const nx = Math.max(o.x, Math.min(x, o.x + o.w));
    const ny = Math.max(o.y, Math.min(y, o.y + o.h));
    const dx = x - nx;
    const dy = y - ny;
    if (dx * dx + dy * dy < radius * radius) return o;
  }
  return null;
}

export function resolveObstacleCollision(entity, radius = 5, obstacles = OBSTACLES, boundsOverride = ARENA) {
  const bounds = boundsOverride || ARENA;
  const minX = bounds.left + radius;
  const maxX = bounds.right - radius;
  const minY = bounds.top + radius;
  const maxY = bounds.bottom - radius;
  const clampToBounds = () => {
    entity.x = Math.max(minX, Math.min(maxX, entity.x));
    entity.y = Math.max(minY, Math.min(maxY, entity.y));
  };
  // 多轮交替处理“世界边界 + 障碍物”，避免把实体从障碍物推出后被边界又夹回障碍物里
  for (let pass = 0; pass < 4; pass += 1) {
    clampToBounds();
    let moved = false;
    for (let i = 0; i < obstacles.length; i += 1) {
      const o = obstacles[i];
      const nx = Math.max(o.x, Math.min(entity.x, o.x + o.w));
      const ny = Math.max(o.y, Math.min(entity.y, o.y + o.h));
      const dx = entity.x - nx;
      const dy = entity.y - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 >= radius * radius) continue;
      moved = true;
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = radius - d;
        entity.x += (dx / d) * push;
        entity.y += (dy / d) * push;
      } else {
        // Center is inside / on the box: pick the nearest exit that is inside bounds and not blocked by another obstacle.
        const exits = [
          { x: o.x - radius, y: entity.y, dist: entity.x - o.x },
          { x: o.x + o.w + radius, y: entity.y, dist: o.x + o.w - entity.x },
          { x: entity.x, y: o.y - radius, dist: entity.y - o.y },
          { x: entity.x, y: o.y + o.h + radius, dist: o.y + o.h - entity.y }
        ];
        let pick = null;
        let bestScore = Infinity;
        for (const ex of exits) {
          if (ex.x < minX - 0.001 || ex.x > maxX + 0.001 || ex.y < minY - 0.001 || ex.y > maxY + 0.001) continue;
          const blocked = queryObstacleHit(ex.x, ex.y, Math.max(0, radius - 0.01), obstacles);
          const score = ex.dist + (blocked ? 1e6 : 0);
          if (score < bestScore) { bestScore = score; pick = ex; }
        }
        if (!pick) {
          exits.sort((a, b) => a.dist - b.dist);
          pick = exits[0];
        }
        entity.x = pick.x;
        entity.y = pick.y;
      }
    }
    if (!moved) break;
  }
  clampToBounds();
  // 兜底：窄缝 / 角落多次推挤后仍重叠时，在附近环形找最近的无碰撞落点，避免永久卡在障碍物里
  if (queryObstacleHit(entity.x, entity.y, Math.max(0, radius - 0.01), obstacles)) {
    const ox = entity.x;
    const oy = entity.y;
    let found = null;
    for (let ring = 1; ring <= 12 && !found; ring += 1) {
      const dist = ring * Math.max(2, radius * 0.5);
      for (let k = 0; k < 16; k += 1) {
        const ang = (k / 16) * Math.PI * 2;
        const cx = Math.max(minX, Math.min(maxX, ox + Math.cos(ang) * dist));
        const cy = Math.max(minY, Math.min(maxY, oy + Math.sin(ang) * dist));
        if (!queryObstacleHit(cx, cy, Math.max(0, radius - 0.01), obstacles)) { found = { x: cx, y: cy }; break; }
      }
    }
    if (found) {
      entity.x = found.x;
      entity.y = found.y;
    }
  }
  return entity;
}

/* ---------------------------- Infinite waves ----------------------------- */

export function waveKind(wave) {
  if (wave % 10 === 0) return 'boss';
  if (wave % 5 === 0) return 'frenzy';
  return 'normal';
}

function waveEnemyPool(wave) {
  const pool = [];
  for (const [type, unlock] of Object.entries(ENEMY_UNLOCK_WAVE)) {
    if (wave >= unlock) pool.push(type);
  }
  return pool;
}

export function waveScale(wave) {
  const w = Math.max(1, wave);
  const kind = waveKind(w);
  const frenzy = kind === 'frenzy' ? 1.18 : 1;
  return Object.freeze({
    hp: Number(((1 + 0.105 * (w - 1)) * frenzy).toFixed(3)),
    damage: Number(Math.min(2.9, (1 + 0.052 * (w - 1)) * frenzy).toFixed(3)),
    speed: Number(Math.min(1.32, 1 + 0.009 * (w - 1)).toFixed(3)),
    score: Number((1 + 0.04 * (w - 1)).toFixed(3))
  });
}

/**
 * Deterministic enemy roster for an infinite wave. Early waves only use the
 * two base enemies; later waves unlock new types through the budget curve.
 */
export function buildWavePlan(wave, rng) {
  const w = Math.max(1, wave);
  const kind = waveKind(w);
  const scale = waveScale(w);
  const spawns = [];
  const titles = { normal: '普通波', frenzy: '暴走波', boss: 'BOSS 波' };
  const chaos = isChaosWave(w);
  const chaosRule = chaos ? rollChaosRule(rng) : null;
  if (chaos) titles.frenzy = '混沌暴走波';

  if (kind === 'boss') {
    const tier = Math.floor(w / 10);
    const variant = bossVariantForWave(w);
    const bossAffixes = rollBossAffixes(w, rng);
    spawns.push({ at: 0.5, type: 'boss', elite: false, tier, variant: variant.id });
    const minionCount = Math.min(9, 3 + tier);
    const minionPool = ['spring', 'balloon', 'slime'];
    for (let i = 0; i < minionCount; i += 1) {
      spawns.push({ at: 2.4 + i * 1.05, type: minionPool[i % minionPool.length], elite: false });
    }
    return Object.freeze({
      wave: w, kind, title: titles[kind],
      subtitle: `第 ${tier} 只改造 Boss：${variant.name}（${variant.trait}）${bossAffixes.length ? ' · 词缀 ' + bossAffixes.map((id) => BOSS_AFFIX_MAP[id].name).join('/') : ''}`,
      scale, luckReward: 2, spawns: Object.freeze(spawns.map(Object.freeze)),
      boss: true, tier, variant: variant.id, bossName: variant.name, bossAffixes
    });
  }

  let count = 5 + Math.floor(w * 0.9);
  if (kind === 'frenzy') count = Math.round(count * 1.55) + 2;
  if (chaos) count = Math.round(count * 1.25);
  count = Math.min(30, count);
  const pool = waveEnemyPool(w);
  const weights = [];
  for (const type of pool) {
    let weight = 1;
    if (type === 'spring') weight = w < 5 ? 3 : 2;
    if (type === 'balloon') weight = w < 5 ? 1.2 : 2;
    if (type === 'cannon') weight = 0.8;
    if (type === 'slime') weight = 2;
    if (type === 'duck') weight = 1.4;
    if (type === 'block') weight = 1.2;
    if (type === 'bouncer') weight = 1.1;
    if (type === 'mouse') weight = 1.4;
    if (type === 'laser') weight = 0.9;
    if (type === 'mummy') weight = 1.0;
    if (type === 'shielder') weight = 0.8;
    if (type === 'blinker') weight = 1.0;
    if (type === 'slingshot') weight = 0.9;
    if (type === 'battery') weight = 0.8;
    if (type === 'bubblecrab') weight = 0.8;
    if (type === 'spiky') weight = 0.8;
    if (type === 'gacha') weight = 0.55;
    if (type === 'clown') weight = 0.75;
    // 强力怪越靠后越常见
    if (w >= 11 && ['laser', 'mummy', 'shielder', 'blinker', 'bubblecrab', 'spiky', 'gacha', 'clown'].includes(type)) {
      weight += Math.min(1.2, (w - 10) * 0.06);
    }
    weights.push(weight);
  }
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const eliteChance = w >= 8 ? Math.min(0.4, 0.07 + (w - 8) * 0.018) : 0;
  const interval = kind === 'frenzy' ? 0.32 : Math.max(0.3, 0.58 - w * 0.008);
  let t = 0.35;
  for (let i = 0; i < count; i += 1) {
    let roll = rng() * totalWeight;
    let type = pool[0];
    for (let k = 0; k < pool.length; k += 1) {
      roll -= weights[k];
      if (roll < 0) { type = pool[k]; break; }
    }
    spawns.push({
      at: Number(t.toFixed(2)),
      type,
      elite: rng() < eliteChance
    });
    t += interval * (0.82 + rng() * 0.36);
  }
  return Object.freeze({
    wave: w, kind, title: titles[kind],
    subtitle: kind === 'frenzy'
      ? (chaos && chaosRule ? `混沌暴走：${chaosRule.name}（${chaosRule.desc}）· 清完本轮高稀有卡概率提升` : '怪物暴走了！清完本轮高稀有卡概率提升')
      : `第 ${w} 波`,
    scale, luckReward: kind === 'frenzy' ? 1 : 0,
    spawns: Object.freeze(spawns.map(Object.freeze)),
    boss: false, tier: 0, chaos, chaosRuleId: chaosRule ? chaosRule.id : ''
  });
}

export function waveEnemyCount(wave) {
  return buildWavePlan(wave, createRng(1000 + wave)).spawns.length;
}

/* ---------------------------- RNG / combat helpers ----------------------- */

export function createRng(seed = 1) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function damageFor(baseDamage, weak, stats) {
  const mult = weak ? (stats.weakMult || 2) : 1;
  return Number((baseDamage * mult).toFixed(2));
}

export function computeAccuracy(hits, shots) {
  if (!shots) return 0;
  return Math.min(100, Math.round((hits / shots) * 100));
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default {
  WORLD_W, WORLD_H, ARENA, MOBILE_WORLD_H, MOBILE_ARENA, PLAYER_BASE, WEAPONS, WEAPON_LIST, SKILL, ENEMY_TYPES,
  PICKUP_META, CARDS, CARD_MAP, RECOVERY_CARDS, ARENA_TEMPLATES, OBSTACLES,
  BONDS, ULTS, ULT_LIST, BOSS_AFFIXES, ELEMENT_ICD, ELEMENT_META, ELEMENT_REACTIONS
};