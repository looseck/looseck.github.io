/* ==========================================================================
   Module: cyber-fishing-core (霓虹钓手 · 纯规则核心)
   --------------------------------------------------------------------------
   无 DOM、无 Canvas、无音频：鱼 / 垃圾表、钓点、鱼竿、稀有度权重、潮汐、
   抛竿落点、收线张力模拟、金币经验与存档规范化。浏览器模块与回归测试共用。
   ========================================================================== */

/* 钓点：按钓鱼等级解锁 ------------------------------------------------------ */
export const SPOTS = Object.freeze([
  {
    id: 'harbor',
    name: '霓虹港湾',
    code: 'HARBOR_01',
    depth: '浅水',
    unlockLevel: 1,
    accent: '#3ee6c4',
    blurb: '旧码头下的霓虹反光，新手的第一根线。'
  },
  {
    id: 'reef',
    name: '数据暗礁',
    code: 'REEF_02',
    depth: '中水',
    unlockLevel: 3,
    accent: '#5be7ff',
    blurb: '废弃光缆堆成的礁石，鱼很凶，垃圾也很多。'
  },
  {
    id: 'abyss',
    name: '深渊核心',
    code: 'ABYSS_03',
    depth: '深水',
    unlockLevel: 6,
    accent: '#b08cff',
    blurb: '冷却塔底的黑水，传说都在这里。'
  }
]);

export const SPOT_BY_ID = Object.freeze(Object.fromEntries(SPOTS.map((spot) => [spot.id, spot])));

/* 鱼竿：金币购买 ------------------------------------------------------------ */
export const RODS = Object.freeze([
  {
    id: 'pixel',
    name: '基础像素竿',
    price: 0,
    safetyBonus: 0,
    progressBonus: 0,
    tensionBonus: 0,
    biteBonus: 0,
    rareBonus: 0,
    blurb: '一根能用的竿，别嫌弃。'
  },
  {
    id: 'neon',
    name: '霓虹竿',
    price: 120,
    safetyBonus: 0.15,
    progressBonus: 0.1,
    tensionBonus: 0,
    biteBonus: 0,
    rareBonus: 0,
    blurb: '安全区更宽，收线更快。'
  },
  {
    id: 'quantum',
    name: '量子竿',
    price: 480,
    safetyBonus: 0.25,
    progressBonus: 0,
    tensionBonus: 0.15,
    biteBonus: 0.15,
    rareBonus: 0.05,
    blurb: '张力更听话，咬钩窗口更长。'
  },
  {
    id: 'abyss',
    name: '深渊竿',
    price: 1500,
    safetyBonus: 0.35,
    progressBonus: 0.25,
    tensionBonus: 0.15,
    biteBonus: 0.25,
    rareBonus: 0.15,
    blurb: '稀有权重更高，深渊也敢下钩。'
  }
]);

export const ROD_BY_ID = Object.freeze(Object.fromEntries(RODS.map((rod) => [rod.id, rod])));

/* 稀有度 ------------------------------------------------------------------- */
export const RARITY_META = Object.freeze({
  common: { label: '普通', stars: 1, coin: 5, xp: 12, color: '#cfe6ff' },
  rare: { label: '稀有', stars: 2, coin: 18, xp: 28, color: '#5be7ff' },
  epic: { label: '史诗', stars: 3, coin: 60, xp: 70, color: '#b08cff' },
  legend: { label: '传说', stars: 4, coin: 200, xp: 160, color: '#ffd479' },
  exotic: { label: '赛博异变', stars: 5, coin: 888, xp: 500, color: '#ff7bd5' },
  junk: { label: '电子垃圾', stars: 0, coin: 3, xp: 6, color: '#8fa3b8' }
});

/* 鱼种表：3 钓点 × 8 种 = 24 条 ------------------------------------------- */
export const FISH = Object.freeze([
  // 霓虹港湾
  { id: 'wave-damsel', name: '微波雀鲷', spot: 'harbor', rarity: 'common', len: [8, 18], kg: [0.1, 0.4], reel: { safety: 0.3, speed: 0.16, dashEvery: 0, dashPower: 0, drift: 0.05 }, blurb: '新手鱼，脾气比水面还平。' },
  { id: 'soda-puffer', name: '苏打河豚', spot: 'harbor', rarity: 'common', len: [10, 22], kg: [0.3, 0.9], reel: { safety: 0.26, speed: 0.2, dashEvery: 0, dashPower: 0, drift: 0.1 }, blurb: '一紧张就鼓成气泡。' },
  { id: 'neon-clown', name: '霓虹小丑鱼', spot: 'harbor', rarity: 'common', len: [9, 16], kg: [0.2, 0.5], reel: { safety: 0.27, speed: 0.22, dashEvery: 0, dashPower: 0, drift: 0.08 }, blurb: '橙白条纹，像条小警戒带。' },
  { id: 'data-sardine', name: '数据沙丁鱼', spot: 'harbor', rarity: 'common', len: [7, 14], kg: [0.05, 0.2], reel: { safety: 0.24, speed: 0.26, dashEvery: 0, dashPower: 0, drift: 0.14 }, blurb: '成群结队，抖得很有节奏。' },
  { id: 'pixel-crucian', name: '像素鲫', spot: 'harbor', rarity: 'common', len: [12, 26], kg: [0.2, 0.8], reel: { safety: 0.3, speed: 0.14, dashEvery: 0, dashPower: 0, drift: 0.04 }, blurb: '老实巴交，上岸时还在发愣。' },
  { id: 'glow-jelly', name: '荧光水母', spot: 'harbor', rarity: 'rare', len: [15, 30], kg: [0.1, 0.6], reel: { safety: 0.24, speed: 0.1, dashEvery: 0, dashPower: 0, drift: 0.03 }, blurb: '半透明，像水里的一盏灯。' },
  { id: 'mech-crab', name: '机械螃蟹', spot: 'harbor', rarity: 'rare', len: [14, 28], kg: [0.5, 1.6], reel: { safety: 0.2, speed: 0.24, dashEvery: 2.6, dashPower: 0.5, drift: 0.06 }, blurb: '钳子是伺服电机，横着走得很坚定。' },
  { id: 'neon-koi', name: '霓虹锦鲤', spot: 'harbor', rarity: 'epic', len: [30, 55], kg: [1.5, 4], reel: { safety: 0.18, speed: 0.26, dashEvery: 4, dashPower: 0.7, drift: 0.05 }, blurb: '港湾招牌，见一次值一次。' },

  // 数据暗礁
  { id: 'eel-fry', name: '电鳗苗', spot: 'reef', rarity: 'common', len: [15, 30], kg: [0.1, 0.5], reel: { safety: 0.26, speed: 0.3, dashEvery: 3.2, dashPower: 0.25, drift: 0.1 }, blurb: '会放电，但电量只够点亮一个像素。' },
  { id: 'cable-eel', name: '电缆鳝', spot: 'reef', rarity: 'common', len: [25, 50], kg: [0.3, 1], reel: { safety: 0.24, speed: 0.24, dashEvery: 4, dashPower: 0.4, drift: 0.12 }, blurb: '藏进废线堆里就分不清哪根是鱼。' },
  { id: 'can-bass', name: '罐头鲈鱼', spot: 'reef', rarity: 'common', len: [12, 24], kg: [0.2, 0.7], reel: { safety: 0.28, speed: 0.2, dashEvery: 3.6, dashPower: 0.3, drift: 0.08 }, blurb: '背着一只旧易拉罐，像穿了马甲。' },
  { id: 'bsod-ray', name: '蓝屏鳐', spot: 'reef', rarity: 'rare', len: [30, 60], kg: [1, 3.5], reel: { safety: 0.2, speed: 0.22, dashEvery: 5, dashPower: 0.5, drift: 0.04 }, blurb: '翻个身就是一片错误代码。' },
  { id: 'cache-octo', name: '缓存章鱼', spot: 'reef', rarity: 'rare', len: [20, 40], kg: [0.6, 2.2], reel: { safety: 0.18, speed: 0.28, dashEvery: 2.2, dashPower: 0.45, drift: 0.1 }, blurb: '八条腕都在抢着记东西。' },
  { id: 'cobalt-marlin', name: '钴蓝枪鱼', spot: 'reef', rarity: 'rare', len: [50, 90], kg: [2, 6], reel: { safety: 0.16, speed: 0.36, dashEvery: 2.4, dashPower: 0.6, drift: 0.05 }, blurb: '暗礁速度王，直线冲刺不带拐弯。' },
  { id: 'data-whale-calf', name: '数据鲸鱼幼崽', spot: 'reef', rarity: 'epic', len: [80, 140], kg: [15, 40], reel: { safety: 0.16, speed: 0.12, dashEvery: 5, dashPower: 0.8, drift: 0.03 }, blurb: '很重，会喷一小柱像素水。' },
  { id: 'giga-catfish', name: '千兆鲶鱼', spot: 'reef', rarity: 'legend', len: [90, 160], kg: [20, 55], reel: { safety: 0.14, speed: 0.28, dashEvery: 2.8, dashPower: 0.75, drift: 0.08 }, blurb: '暗礁传说，一根胡须能拉倒浮漂。' },

  // 深渊核心
  { id: 'ghost-squid', name: '幽灵鱿鱼', spot: 'abyss', rarity: 'rare', len: [30, 60], kg: [0.8, 2.5], reel: { safety: 0.18, speed: 0.24, dashEvery: 2.8, dashPower: 0.5, drift: 0.14 }, blurb: '忽隐忽现，像信号不好。' },
  { id: 'fuse-carp', name: '熔断黑鲤', spot: 'abyss', rarity: 'rare', len: [35, 70], kg: [1.5, 4.5], reel: { safety: 0.18, speed: 0.26, dashEvery: 2.2, dashPower: 0.6, drift: 0.06 }, blurb: '身上裂纹会发红，像随时要过载。' },
  { id: 'servo-shark', name: '伺服鲨', spot: 'abyss', rarity: 'epic', len: [100, 180], kg: [25, 70], reel: { safety: 0.14, speed: 0.34, dashEvery: 1.7, dashPower: 0.7, drift: 0.1 }, blurb: '机械鳍高频变向，收线全靠反应。' },
  { id: 'photon-lantern', name: '光子灯笼鱼', spot: 'abyss', rarity: 'epic', len: [25, 45], kg: [1, 3], reel: { safety: 0.2, speed: 0.16, dashEvery: 3.4, dashPower: 0.5, drift: 0.05 }, blurb: '头顶那盏灯专门用来骗你点早。' },
  { id: 'abyss-ray', name: '深渊电鳐', spot: 'abyss', rarity: 'epic', len: [80, 150], kg: [12, 35], reel: { safety: 0.16, speed: 0.22, dashEvery: 2.6, dashPower: 0.65, drift: 0.07 }, blurb: '一抖就是一串电光。' },
  { id: 'quantum-sunfish', name: '量子翻车鱼', spot: 'abyss', rarity: 'legend', len: [120, 220], kg: [40, 120], reel: { safety: 0.13, speed: 0.2, dashEvery: 1.9, dashPower: 0.85, drift: 0.16 }, blurb: '位置在闪烁，重量也在闪烁。' },
  { id: 'neon-arowana', name: '霓虹龙鱼', spot: 'abyss', rarity: 'legend', len: [130, 240], kg: [35, 100], reel: { safety: 0.13, speed: 0.3, dashEvery: 1.6, dashPower: 0.8, drift: 0.12 }, blurb: '深渊招牌，摆尾像一道霓虹刀光。' },
  { id: 'fatfish-ancestor', name: '大肥鱼·赛博始祖', spot: 'abyss', rarity: 'exotic', len: [200, 300], kg: [80, 180], reel: { safety: 0.12, speed: 0.26, dashEvery: 1.4, dashPower: 0.9, drift: 0.1 }, blurb: '据说站点吉祥物的祖先，见了要敬礼。' }
]);

/* 电子垃圾（搞笑图鉴）：所有钓点都会咬钩 ----------------------------------- */
export const JUNK = Object.freeze([
  { id: 'dead-mouse', name: '三击鼠标', spot: 'any', coin: 4, len: 10, kg: 0.1, blurb: '左键早失灵了，双击功能停在三年前。' },
  { id: 'expired-token', name: '过期 Token', spot: 'any', coin: 6, len: 32, kg: 0.01, blurb: '签发时间 1970-01-01，签名早已烟消云散。' },
  { id: 'bsod-keycap', name: '蓝屏键帽', spot: 'any', coin: 3, len: 2, kg: 0.01, blurb: '一颗 F5 键帽，按下去只会更糟。' },
  { id: 'swollen-battery', name: '泡水充电宝', spot: 'any', coin: 5, len: 12, kg: 0.3, blurb: '还能亮一下，就当它还在坚持。' },
  { id: 'moldy-cookie', name: '陈年 Cookie', spot: 'any', coin: 4, len: 9, kg: 0.02, blurb: '饱含 2019 年的缓存与一点霉味。' },
  { id: 'mystery-usb', name: '神秘 U 盘', spot: 'any', coin: 8, len: 6, kg: 0.02, blurb: '里面只有一个「重要资料最终版.exe」。' },
  { id: 'single-earbud', name: '单只耳机', spot: 'any', coin: 5, len: 4, kg: 0.01, blurb: '另一只正在洗衣机里环游世界。' },
  { id: 'weedy-hdd', name: '缠草机械硬盘', spot: 'any', coin: 7, len: 15, kg: 0.5, blurb: '转速 5400，水草三根，数据零备份。' },
  { id: 'intern-badge', name: '打工人工牌', spot: 'any', coin: 6, len: 9, kg: 0.03, blurb: '照片还是实习期的，权限早就没了。' },
  { id: 'lost-404', name: '走丢的 404 页面', spot: 'any', coin: 2, len: 21, kg: 0.01, blurb: '它连自己要找什么都忘了。' },
  { id: 'todo-note', name: '「明天一定」便签', spot: 'any', coin: 3, len: 8, kg: 0.01, blurb: '上面只写了 TODO，墨迹已经泡开。' },
  { id: 'rubber-duck', name: '传说级橡皮鸭', spot: 'any', coin: 88, len: 12, kg: 0.08, blurb: '据说能修复一切 bug，但只能对话不能提交。' }
]);

export const JUNK_BY_ID = Object.freeze(Object.fromEntries(JUNK.map((item) => [item.id, item])));
export const FISH_BY_ID = Object.freeze(Object.fromEntries(FISH.map((item) => [item.id, item])));
export const CODEX_TOTAL = FISH.length + JUNK.length;

/* 潮汐 --------------------------------------------------------------------- */
export const TIDE_PHASE_MS = 45000;
export const TIDES = Object.freeze([
  { id: 'calm', name: '平潮', blurb: '水面安稳，鱼口正常。' },
  { id: 'rising', name: '涨潮', blurb: '鱼口更快，小鱼更多。' },
  { id: 'falling', name: '落潮', blurb: '鱼口变慢，大家伙更容易上钩。' }
]);

export function tideAt(elapsedMs = 0) {
  const time = Math.max(0, Number(elapsedMs) || 0);
  const index = Math.floor(time / TIDE_PHASE_MS) % TIDES.length;
  const remainMs = TIDE_PHASE_MS - (time % TIDE_PHASE_MS);
  const tide = TIDES[index];
  return { id: tide.id, name: tide.name, blurb: tide.blurb, remainMs, remainRatio: remainMs / TIDE_PHASE_MS };
}

/* 抛竿蓄力与落点 ----------------------------------------------------------- */
export const CHARGE_HALF_MS = 900;

export function chargeAt(elapsedMs = 0) {
  const cycle = CHARGE_HALF_MS * 2;
  const time = Math.max(0, Number(elapsedMs) || 0) % cycle;
  return time <= CHARGE_HALF_MS ? time / CHARGE_HALF_MS : (cycle - time) / CHARGE_HALF_MS;
}

export function castBand(charge = 0) {
  const value = Math.min(1, Math.max(0, Number(charge) || 0));
  if (value < 0.35) return 'near';
  if (value < 0.7) return 'mid';
  return 'far';
}

export const BAND_META = Object.freeze({
  near: { label: '近岸', hint: '鱼口最快' },
  mid: { label: '中距', hint: '什么都有一点' },
  far: { label: '远投', hint: '稀有鱼更愿意来' }
});

/* 稀有度权重 --------------------------------------------------------------- */
const BASE_WEIGHTS = Object.freeze({
  near: { common: 0.7, rare: 0.24, epic: 0.055, legend: 0.005 },
  mid: { common: 0.45, rare: 0.35, epic: 0.16, legend: 0.04 },
  far: { common: 0.22, rare: 0.38, epic: 0.28, legend: 0.12 }
});

export const EXOTIC_CHANCE = 0.003;
export const JUNK_CHANCE = { harbor: 0.16, reef: 0.2, abyss: 0.24 };

export function rarityWeights({ band = 'mid', tide = 'calm', rod = null, spot = null } = {}) {
  const base = BASE_WEIGHTS[band] || BASE_WEIGHTS.mid;
  const weights = { ...base };
  if (tide === 'falling') {
    weights.common *= 0.8;
    weights.epic *= 1.5;
    weights.legend *= 1.6;
  } else if (tide === 'rising') {
    weights.common *= 1.25;
    weights.epic *= 0.85;
    weights.legend *= 0.6;
  }
  const bonus = Math.max(0, Number(rod?.rareBonus) || 0);
  if (bonus > 0) {
    const shift = weights.common * bonus * 0.8;
    weights.common -= shift;
    weights.epic += shift * 0.45;
    weights.legend += shift * 0.55;
  }
  if (spot) {
    // 钓点没有的档位直接剔除并重新归一，避免「港湾传说」被折算成史诗。
    const available = new Set(FISH.filter((fish) => fish.spot === spot).map((fish) => fish.rarity));
    ['common', 'rare', 'epic', 'legend'].forEach((tier) => {
      if (!available.has(tier)) weights[tier] = 0;
    });
    if (weights.common + weights.rare + weights.epic + weights.legend <= 0) weights.common = 1;
  }
  const total = weights.common + weights.rare + weights.epic + weights.legend;
  return {
    common: weights.common / total,
    rare: weights.rare / total,
    epic: weights.epic / total,
    legend: weights.legend / total
  };
}

function rollTide(rng) {
  return rng();
}

/* 出鱼判定：先掷垃圾，再掷稀有度，再在该钓点该档位里随机 ------------------- */
export function rollCatch({ spotId = 'harbor', band = 'mid', tide = 'calm', rod = null, rng = Math.random } = {}) {
  const spot = SPOT_BY_ID[spotId] ? spotId : 'harbor';
  const rollRand = typeof rng === 'function' ? rng : Math.random;
  const rodData = rod && typeof rod === 'object' ? rod : ROD_BY_ID[rod] || ROD_BY_ID.pixel;

  // 好竿子只会让垃圾变少，不会变多。
  const junkChance = (JUNK_CHANCE[spot] ?? 0.16) * (1 - Math.min(0.6, (rodData.rareBonus || 0) * 2));
  if (rollRand() < junkChance) {
    const junk = JUNK[Math.floor(rollRand() * JUNK.length) % JUNK.length];
    return { kind: 'junk', entry: junk, rarity: 'junk' };
  }

  if (spot === 'abyss' && band === 'far' && rollRand() < EXOTIC_CHANCE * (1 + (rodData.rareBonus || 0) * 4)) {
    return { kind: 'fish', entry: FISH_BY_ID['fatfish-ancestor'], rarity: 'exotic' };
  }

  const weights = rarityWeights({ band, tide, rod: rodData, spot });
  const roll = rollTide(rollRand);
  let rarity = 'common';
  if (roll < weights.common) rarity = 'common';
  else if (roll < weights.common + weights.rare) rarity = 'rare';
  else if (roll < weights.common + weights.rare + weights.epic) rarity = 'epic';
  else rarity = 'legend';

  let pool = FISH.filter((fish) => fish.spot === spot && fish.rarity === rarity);
  if (!pool.length) {
    // 该钓点没有这一档的鱼（例如港湾没有传说），按实际可出的最高档回落，
    // 保证稀有度标签与鱼种一致，收益不会凭空跳档。
    const ladder = ['legend', 'epic', 'rare', 'common'];
    for (const fallback of ladder) {
      pool = FISH.filter((fish) => fish.spot === spot && fish.rarity === fallback);
      if (pool.length) {
        rarity = fallback;
        break;
      }
    }
  }
  const entry = pool[Math.floor(rollRand() * pool.length) % pool.length];
  return { kind: 'fish', entry, rarity };
}

/* 尺寸 / 重量：区间内随机，向小值偏一点 ------------------------------------ */
export function rollSize(entry, rng = Math.random) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  const skew = (min, max) => {
    const t = Math.pow(rand(), 1.25);
    return min + (max - min) * t;
  };
  const len = entry.len ? skew(entry.len[0], entry.len[1]) : 0;
  const kg = entry.kg ? skew(entry.kg[0], entry.kg[1]) : 0;
  return {
    len: Math.round(len * 10) / 10,
    kg: Math.round(kg * 100) / 100
  };
}

/* 等口时长与咬钩窗口 ------------------------------------------------------- */
export function waitDuration({ band = 'mid', tide = 'calm', rng = Math.random } = {}) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  let base = 1600 + rand() * 2000;
  if (band === 'near') base *= 0.8;
  if (band === 'far') base *= 1.15;
  if (tide === 'rising') base *= 0.85;
  if (tide === 'falling') base *= 1.1;
  return Math.round(base);
}

export const BITE_BASE_MS = 1100;

export function biteWindow(rod) {
  const rodData = rod && typeof rod === 'object' ? rod : ROD_BY_ID[rod] || ROD_BY_ID.pixel;
  return BITE_BASE_MS + Math.round((rodData.biteBonus || 0) * 1000);
}

/* 收线张力模拟 ------------------------------------------------------------- */
export const REEL = Object.freeze({
  riseSpeed: 0.62,
  fallSpeed: 0.5,
  progressRate: 0.52,
  tensionRate: 0.3,
  tensionRelief: 0.24,
  maxSafety: 0.36
});

const JUNK_REEL = { safety: 0.36, speed: 0.07, dashEvery: 0, dashPower: 0, drift: 0.03 };

function reelProfile(fish) {
  if (!fish) return JUNK_REEL;
  if (JUNK_BY_ID[fish.id] || fish.rarity === 'junk') return JUNK_REEL;
  return fish.reel || { safety: 0.22, speed: 0.2, dashEvery: 0, dashPower: 0, drift: 0.06 };
}

export function createReel(fish, rod = ROD_BY_ID.pixel, rng = Math.random) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  return {
    progress: 0,
    tension: 0.16,
    fishPos: 0.5,
    hookPos: 0.5,
    fishDir: rand() < 0.5 ? -1 : 1,
    dashTimer: reelProfile(fish).dashEvery ? reelProfile(fish).dashEvery * (0.6 + rand() * 0.6) : 0,
    dashLeft: 0,
    driftPhase: rand() * Math.PI * 2,
    landed: false,
    broke: false,
    time: 0
  };
}

export function reelSafety(fish, rod = ROD_BY_ID.pixel) {
  const base = reelProfile(fish).safety;
  return Math.min(REEL.maxSafety, base * (1 + (rod?.safetyBonus || 0)));
}

/**
 * 推进一帧收线。
 * holding=true 表示正在按住收线（钩子上浮），false 表示松手放线（钩子下落）。
 * 返回 { state, events }，events 里可能出现 dash / danger / safe / landed / broke。
 */
export function stepReel(state, dt, { holding = false, fish, rod = ROD_BY_ID.pixel, rng = Math.random } = {}) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  const next = { ...state };
  const step = Math.max(0, Math.min(0.05, Number(dt) || 0));
  next.time = (state.time || 0) + step;

  const reel = reelProfile(fish);
  const safety = reelSafety(fish, rod);
  const events = [];

  // 钩子：按住上升、松手下落
  const hookDelta = holding ? REEL.riseSpeed : -REEL.fallSpeed;
  next.hookPos = Math.min(1, Math.max(0, state.hookPos + hookDelta * step));

  // 鱼：常速摆动 + 冲刺
  next.dashTimer = state.dashTimer - step;
  if (state.dashTimer <= 0 && reel.dashEvery) {
    next.dashTimer = reel.dashEvery * (0.8 + rand() * 0.4);
    next.dashLeft = reel.dashPower;
    events.push('dash');
  }
  next.dashLeft = Math.max(0, state.dashLeft - step);
  const dashing = next.dashLeft > 0;
  const speed = (reel.speed || 0.2) * (dashing ? 2.2 : 1);
  const drift = Math.sin(next.time * 1.7 + (state.driftPhase || 0)) * (reel.drift || 0) * step;
  let fishPos = state.fishPos + next.fishDir * speed * step + drift;
  if (fishPos > 1) {
    fishPos = 2 - fishPos;
    next.fishDir = -1;
  } else if (fishPos < 0) {
    fishPos = -fishPos;
    next.fishDir = 1;
  }
  next.fishPos = Math.min(1, Math.max(0, fishPos));

  // 张力与进度
  const isJunk = Boolean(JUNK_BY_ID[fish?.id]) || fish?.rarity === 'junk';
  const tensionRate = REEL.tensionRate * (1 - (rod?.tensionBonus || 0)) * (isJunk ? 0.25 : 1);
  const progressRate = REEL.progressRate * (1 + (rod?.progressBonus || 0)) * (isJunk ? 1.4 : 1);
  const overlapping = Math.abs(next.fishPos - next.hookPos) <= safety;
  const wasRelieving = state.tension < 0.75;
  if (overlapping) {
    next.progress = Math.min(1, state.progress + progressRate * step);
    next.tension = Math.max(0.05, state.tension - REEL.tensionRelief * step);
  } else {
    next.tension = Math.min(1, state.tension + tensionRate * step);
  }

  if (next.tension >= 0.75 && (wasRelieving || overlapping)) events.push('danger');
  if (overlapping && next.progress >= 1) {
    next.progress = 1;
    next.landed = true;
    events.push('landed');
  }
  if (next.tension >= 1) {
    next.tension = 1;
    next.broke = true;
    events.push('broke');
  }
  return { state: next, events, overlapping, safety };
}

/* 收益 --------------------------------------------------------------------- */
export function computeCoins(entry, rarity, kg = 0, { first = false, record = false } = {}) {
  const meta = RARITY_META[rarity] || RARITY_META.common;
  const maxKg = entry?.kg ? entry.kg[1] : 1;
  const ratio = maxKg > 0 ? Math.min(1, kg / maxKg) : 0;
  let coins = Math.round(meta.coin * (0.7 + ratio * 0.6));
  if (first) coins *= 2;
  if (record) coins += 10;
  return Math.max(1, coins);
}

export function computeXp(entry, rarity, kg = 0) {
  const meta = RARITY_META[rarity] || RARITY_META.common;
  const maxKg = entry?.kg ? entry.kg[1] : 1;
  const ratio = maxKg > 0 ? Math.min(1, kg / maxKg) : 0;
  return Math.max(1, Math.round(meta.xp * (0.8 + ratio * 0.4)));
}

export const MAX_LEVEL = 10;
export function xpForLevel(level) {
  return Math.max(1, level) * 40;
}

/* 存档 --------------------------------------------------------------------- */
export function defaultState() {
  return {
    v: 1,
    soundOn: true,
    shakeOn: true,
    coins: 0,
    level: 1,
    xp: 0,
    rod: 'pixel',
    spot: 'harbor',
    dex: {},
    stats: { totalCaught: 0, biggestKg: 0, junkCaught: 0 }
  };
}

export function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const state = { ...base };
  state.soundOn = raw.soundOn !== false;
  state.shakeOn = raw.shakeOn !== false;
  state.coins = Number.isFinite(raw.coins) ? Math.max(0, Math.floor(raw.coins)) : 0;
  state.level = Number.isFinite(raw.level) ? Math.min(MAX_LEVEL, Math.max(1, Math.floor(raw.level))) : 1;
  state.xp = Number.isFinite(raw.xp) ? Math.max(0, Math.floor(raw.xp)) : 0;
  state.rod = ROD_BY_ID[raw.rod] ? raw.rod : 'pixel';
  state.spot = SPOT_BY_ID[raw.spot] ? raw.spot : 'harbor';
  if (raw.dex && typeof raw.dex === 'object') {
    for (const [id, value] of Object.entries(raw.dex)) {
      if ((!FISH_BY_ID[id] && !JUNK_BY_ID[id]) || !value || typeof value !== 'object') continue;
      state.dex[id] = {
        count: Number.isFinite(value.count) ? Math.max(1, Math.floor(value.count)) : 1,
        bestLen: Number.isFinite(value.bestLen) ? value.bestLen : 0,
        bestKg: Number.isFinite(value.bestKg) ? value.bestKg : 0
      };
    }
  }
  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  state.stats = {
    totalCaught: Number.isFinite(stats.totalCaught) ? Math.max(0, Math.floor(stats.totalCaught)) : 0,
    biggestKg: Number.isFinite(stats.biggestKg) ? Math.max(0, stats.biggestKg) : 0,
    junkCaught: Number.isFinite(stats.junkCaught) ? Math.max(0, Math.floor(stats.junkCaught)) : 0
  };
  return state;
}

/** 记录一次上鱼，返回 { state, first, record, coins, xp, levelUps } */
export function applyCatch(state, entry, rarity, size) {
  const next = normalizeState(state);
  const isJunk = rarity === 'junk';
  const prev = next.dex[entry.id];
  const first = !prev;
  const record = Boolean(prev) && size.kg > (prev.bestKg || 0);
  const coins = computeCoins(entry, rarity, size.kg, { first, record });
  const xp = computeXp(entry, rarity, size.kg);

  next.dex[entry.id] = {
    count: (prev?.count || 0) + 1,
    bestLen: Math.max(prev?.bestLen || 0, size.len),
    bestKg: Math.max(prev?.bestKg || 0, size.kg)
  };
  next.coins += coins;
  next.stats.totalCaught += 1;
  if (isJunk) next.stats.junkCaught += 1;
  next.stats.biggestKg = Math.max(next.stats.biggestKg, size.kg);

  let levelUps = 0;
  next.xp += xp;
  while (next.level < MAX_LEVEL && next.xp >= xpForLevel(next.level)) {
    next.xp -= xpForLevel(next.level);
    next.level += 1;
    levelUps += 1;
  }
  if (next.level >= MAX_LEVEL) next.xp = Math.min(next.xp, xpForLevel(MAX_LEVEL));

  return { state: next, first, record, coins, xp, levelUps };
}

export function buyRod(state, rodId) {
  const next = normalizeState(state);
  const rod = ROD_BY_ID[rodId];
  if (!rod || rod.id === 'pixel') return { ok: false, reason: 'invalid', state: next };
  const current = ROD_BY_ID[next.rod] || ROD_BY_ID.pixel;
  if (RODS.findIndex((item) => item.id === rod.id) <= RODS.findIndex((item) => item.id === current.id)) {
    return { ok: false, reason: 'owned', state: next };
  }
  if (next.coins < rod.price) return { ok: false, reason: 'coins', state: next };
  next.coins -= rod.price;
  next.rod = rod.id;
  return { ok: true, state: next };
}

export function unlockedSpots(level) {
  return SPOTS.filter((spot) => level >= spot.unlockLevel);
}

export function isSpotUnlocked(spotId, level) {
  const spot = SPOT_BY_ID[spotId];
  return Boolean(spot) && level >= spot.unlockLevel;
}

export function codexProgress(state) {
  const dex = normalizeState(state).dex;
  const fishFound = FISH.filter((fish) => dex[fish.id]).length;
  const junkFound = JUNK.filter((item) => dex[item.id]).length;
  return {
    fishFound,
    fishTotal: FISH.length,
    junkFound,
    junkTotal: JUNK.length,
    found: fishFound + junkFound,
    total: CODEX_TOTAL
  };
}

export function formatKg(value) {
  const num = Number(value) || 0;
  return num >= 10 ? `${num.toFixed(1)}kg` : `${num.toFixed(2)}kg`;
}

export function formatLen(value) {
  return `${(Number(value) || 0).toFixed(1)}cm`;
}
