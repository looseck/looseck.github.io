/**
 * 赛博垃圾桶 VOID_GACHA.EXE — 纯逻辑内核（无 DOM、无 window）
 * ---------------------------------------------------------------------------
 * 只负责：卡池常量、稀有度概率、十连 / 80 抽保底、图鉴与碎片结算、兑换、
 * 欧非称号、存档清洗。所有函数不可变：入参不改，返回新状态。
 * 随机源由外部注入（rng 返回 [0,1)），测试可传确定性序列。
 */

export const HARD_PITY = 80;
export const TEN_PULL_COUNT = 10;
export const TEN_PULL_MIN_RARITY = 'SR';
export const STORAGE_KEY = 'mod-void-gacha-v1';

export const RARITY_ORDER = ['UR', 'SSR', 'SR', 'R', 'N'];

export const RARITIES = Object.freeze({
  N: { key: 'N', label: '废料', p: 0.6, fragments: 2, color: '#8a9bb0' },
  R: { key: 'R', label: '电子小垃圾', p: 0.3, fragments: 5, color: '#6fd6ff' },
  SR: { key: 'SR', label: '有点东西', p: 0.089, fragments: 15, color: '#b08cff' },
  SSR: { key: 'SSR', label: '离谱大奖', p: 0.01, fragments: 60, color: '#ffd44d' },
  UR: { key: 'UR', label: '虚空隐藏', p: 0.001, fragments: 120, color: '#ff7bd5' }
});

export const FRAGMENT_VALUE = Object.freeze(
  Object.fromEntries(Object.values(RARITIES).map((r) => [r.key, r.fragments]))
);

/** 28 张卡池（id / 稀有度 / 名称 / 吐槽文案） */
export const CARD_POOL = Object.freeze([
  { id: 'n-cable', rarity: 'N', name: '折断的数据线', flavor: '还能充，就是得摆成特定角度。' },
  { id: 'n-box', rarity: 'N', name: '空快递盒', flavor: '买椟还珠现代版，盒子比东西贵。' },
  { id: 'n-chopsticks', rarity: 'N', name: '一次性筷子', flavor: '攒够十双，就能召唤一顿外卖。' },
  { id: 'n-coupon', rarity: 'N', name: '过期优惠券', flavor: '满 1000 减 5，有效期昨天。' },
  { id: 'n-badge', rarity: 'N', name: '皱巴巴工牌', flavor: '照片比本人精神，权限比照片少。' },
  { id: 'n-sock', rarity: 'N', name: '单只袜子', flavor: '洗衣机里的薛定谔遗产。' },
  { id: 'n-pen', rarity: 'N', name: '干掉的马克笔', flavor: '用力甩两下，还能写两个字。' },
  { id: 'n-tissue', rarity: 'N', name: '半包纸巾', flavor: '关键时刻永远只剩半包。' },

  { id: 'r-buzzword', rarity: 'R', name: '抽象词条', flavor: '赋能、抓手、闭环，三连击让人失去语言能力。' },
  { id: 'r-sticker', rarity: 'R', name: '大肥鱼贴纸', flavor: '贴在工位上，摸鱼都变得理直气壮。' },
  { id: 'r-balm', rarity: 'R', name: '半瓶风油精', flavor: '办公室硬通货，闻一下清醒三分钟。' },
  { id: 'r-toothpick', rarity: 'R', name: '赛博牙签', flavor: '用来挑 datasheet 里的 bug。' },
  { id: 'r-mug', rarity: 'R', name: '咖啡渍马克杯', flavor: '杯底的渍，是上个项目的遗址。' },
  { id: 'r-usb', rarity: 'R', name: '祖传 U 盘 8G', flavor: '里面有一个叫「最终版(1)」的文件夹。' },
  { id: 'r-mousepad', rarity: 'R', name: '会发光的鼠标垫', flavor: '灯效越亮，操作越菜。' },
  { id: 'r-pin', rarity: 'R', name: '客服笑脸胸针', flavor: '别在胸口，自动学会说「亲亲」。' },

  { id: 'sr-saltedfish', rarity: 'SR', name: '电子咸鱼', flavor: '翻个身，继续躺。' },
  { id: 'sr-keyboard', rarity: 'SR', name: '祖传机械键盘', flavor: '青轴一响，全办公室都知道你在写周报。' },
  { id: 'sr-excode', rarity: 'SR', name: '前任的代码', flavor: '注释比代码温柔，变量名比回忆还乱。' },
  { id: 'sr-cup', rarity: 'SR', name: '克苏鲁保温杯', flavor: '泡上枸杞，san 值缓慢回升。' },
  { id: 'sr-gpu', rarity: 'SR', name: '矿卡版 4090', flavor: '风扇能起飞，帧数看缘分。' },
  { id: 'sr-leave', rarity: 'SR', name: '周一请假条', flavor: '印章是真的，理由是编的。' },

  { id: 'ssr-bing', rarity: 'SSR', name: '老板画的饼', flavor: '很大，很圆，永远吃不到嘴里。' },
  { id: 'ssr-rune', rarity: 'SSR', name: '永不宕机符', flavor: '贴上去之后，宕的是隔壁工位。' },
  { id: 'ssr-fatfish', rarity: 'SSR', name: '大肥鱼本鱼', flavor: '赛博吉祥物本体，抱一下加 5 点摸鱼运。' },
  { id: 'ssr-permit', rarity: 'SSR', name: '带薪摸鱼许可证', flavor: '有效期至你被老板发现为止。' },

  { id: 'ur-offwork', rarity: 'UR', name: '真正的下班', flavor: '天还没黑，消息免打扰，任务栏是空的。' },
  { id: 'ur-engine', rarity: 'UR', name: '服务器永动机', flavor: '不报错、不告警、不加班，只存在于桶里。' }
]);

export const CARD_BY_ID = Object.freeze(
  Object.fromEntries(CARD_POOL.map((card) => [card.id, card]))
);

export const POOL_BY_RARITY = Object.freeze(
  RARITY_ORDER.reduce((acc, rarity) => {
    acc[rarity] = CARD_POOL.filter((card) => card.rarity === rarity);
    return acc;
  }, {})
);

export const TOTAL_CARDS = CARD_POOL.length;

/** 商店：自选卡与外观，全部使用本地碎片 */
export const SHOP_ITEMS = Object.freeze([
  { id: 'pick-sr', kind: 'card', rarity: 'SR', cost: 40, name: '自选 SR 卡', desc: '从未拥有的「有点东西」里挑一张。' },
  { id: 'pick-ssr', kind: 'card', rarity: 'SSR', cost: 240, name: '自选 SSR 卡', desc: '从未拥有的「离谱大奖」里挑一张。' },
  { id: 'skin-gold', kind: 'skin', cost: 120, name: '黄金回收桶', desc: '一次性皮肤：桶身描边与警示条换金色，只换色不改结构。' },
  { id: 'title-scavenger', kind: 'title', cost: 60, name: '称号「赛博拾荒者」', desc: '一次性称号：可装备 / 卸下，HUD 与战绩卡显示。' }
]);

export const SKIN_IDS = ['default', 'gold'];
export const TITLE_IDS = ['', 'scavenger'];

const MAX_OWNED = 9999;
const MAX_COUNTER = 9999999;

/* --------------------------------------------------------------------------
   RNG helpers
   -------------------------------------------------------------------------- */

export function makeRng(seed = Date.now()) {
  let a = (Number(seed) || 1) >>> 0;
  return function next() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 用序列驱动的确定性随机源，序列用尽后循环 */
export function sequenceRng(seq) {
  const list = Array.isArray(seq) && seq.length ? seq.map((v) => clamp01(Number(v))) : [0.5];
  let i = 0;
  return function next() {
    const v = list[i % list.length];
    i += 1;
    return v;
  };
}

function clamp01(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.min(0.999999, Math.max(0, v));
}

function pickWeighted(rng, weights) {
  const keys = Object.keys(weights);
  let total = 0;
  keys.forEach((k) => { total += weights[k]; });
  let x = clamp01(Number(rng())) * total;
  for (const key of keys) {
    x -= weights[key];
    if (x < 0) return key;
  }
  return keys[keys.length - 1];
}

/* --------------------------------------------------------------------------
   State
   -------------------------------------------------------------------------- */

export function createDefaultState() {
  return {
    version: 1,
    pitySsr: 0,
    pitySr: 0,
    totalDraws: 0,
    fragments: 0,
    owned: {},
    stats: { byRarity: { N: 0, R: 0, SR: 0, SSR: 0, UR: 0 }, maxDryStreak: 0, totalFragments: 0 },
    settings: { sound: true, vibration: true },
    lastSupportAt: 0,
    cosmetics: { skins: [], titles: [], equippedSkin: 'default', equippedTitle: '' }
  };
}

function toInt(value, max = MAX_COUNTER, min = 0) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeState(raw) {
  const base = createDefaultState();
  let src = raw;
  if (typeof src === 'string') {
    try { src = JSON.parse(src); } catch (e) { return base; }
  }
  if (!src || typeof src !== 'object') return base;

  const state = base;
  state.pitySsr = toInt(src.pitySsr, HARD_PITY - 1);
  state.pitySr = toInt(src.pitySr, TEN_PULL_COUNT - 1);
  state.totalDraws = toInt(src.totalDraws, MAX_COUNTER);
  state.fragments = toInt(src.fragments, MAX_COUNTER);
  state.lastSupportAt = toInt(src.lastSupportAt, MAX_COUNTER);

  if (src.owned && typeof src.owned === 'object') {
    Object.keys(src.owned).forEach((id) => {
      if (!CARD_BY_ID[id]) return;
      const n = toInt(src.owned[id], MAX_OWNED);
      if (n > 0) state.owned[id] = n;
    });
  }

  const stats = src.stats && typeof src.stats === 'object' ? src.stats : {};
  const byRarity = stats.byRarity && typeof stats.byRarity === 'object' ? stats.byRarity : {};
  RARITY_ORDER.forEach((rarity) => {
    state.stats.byRarity[rarity] = toInt(byRarity[rarity], MAX_COUNTER);
  });
  state.stats.maxDryStreak = toInt(stats.maxDryStreak, HARD_PITY);
  state.stats.totalFragments = toInt(stats.totalFragments, MAX_COUNTER);

  const settings = src.settings && typeof src.settings === 'object' ? src.settings : {};
  state.settings.sound = settings.sound !== false;
  state.settings.vibration = settings.vibration !== false;

  const cosmetics = src.cosmetics && typeof src.cosmetics === 'object' ? src.cosmetics : {};
  const skins = Array.isArray(cosmetics.skins) ? cosmetics.skins : [];
  state.cosmetics.skins = skins.filter((id, index, list) => id === 'gold' && list.indexOf(id) === index);
  const titles = Array.isArray(cosmetics.titles) ? cosmetics.titles : [];
  state.cosmetics.titles = titles.filter((id, index, list) => id === 'scavenger' && list.indexOf(id) === index);
  state.cosmetics.equippedSkin = state.cosmetics.skins.includes(cosmetics.equippedSkin) ? cosmetics.equippedSkin : 'default';
  state.cosmetics.equippedTitle = state.cosmetics.titles.includes(cosmetics.equippedTitle) ? cosmetics.equippedTitle : '';

  return state;
}

export function resetState() {
  return createDefaultState();
}

function clone(state) {
  return {
    ...state,
    owned: { ...state.owned },
    stats: { ...state.stats, byRarity: { ...state.stats.byRarity } },
    settings: { ...state.settings },
    cosmetics: {
      ...state.cosmetics,
      skins: [...state.cosmetics.skins],
      titles: [...state.cosmetics.titles]
    }
  };
}

/* --------------------------------------------------------------------------
   Draws
   -------------------------------------------------------------------------- */

/**
 * 定稀有度：
 * - 硬保底（pitySsr 到达第 80 抽）优先给 SSR；
 * - minRarity='SR' 时只从 SR+ 里按 SR:SSR:UR 权重取；
 * - 否则走基础概率表。
 */
export function rollRarity(rng, state, options = {}) {
  const hardPity = options.hardPity === true || state.pitySsr >= HARD_PITY - 1;
  if (hardPity) return 'SSR';

  // 概率区间用整数万分之一单位落点，避免 0.011 - 0.001 之类的浮点边界误差。
  if (options.minRarity === TEN_PULL_MIN_RARITY) {
    // 条件概率落在 SR+ 内部：UR 1% / SSR 10% / SR 89%（与 8.9 : 1 : 0.1 同源）
    const units = Math.floor(clamp01(Number(rng())) * FORCED_SR_TOTAL);
    if (units < FORCED_SR_UR) return 'UR';
    if (units < FORCED_SR_SSR) return 'SSR';
    return 'SR';
  }

  const units = Math.floor(clamp01(Number(rng())) * RARITY_UNITS.total);
  let cursor = 0;
  for (const rarity of RARITY_ORDER) {
    cursor += RARITY_UNITS[rarity];
    if (units < cursor) return rarity;
  }
  return 'N';
}

/** 概率以 1/100000 为单位的整数权重，公示与判定共用同一份来源 */
export const RARITY_UNITS = Object.freeze({
  UR: 100,
  SSR: 1000,
  SR: 8900,
  R: 30000,
  N: 60000,
  total: 100000
});

const FORCED_SR_TOTAL = 10000;
const FORCED_SR_UR = 100;
const FORCED_SR_SSR = 1100;

export function pickCard(rarity, rng) {
  const list = POOL_BY_RARITY[rarity] || POOL_BY_RARITY.N;
  const index = Math.min(list.length - 1, Math.floor(clamp01(Number(rng())) * list.length));
  return list[index];
}

/**
 * 抽一次。返回 { nextState, result }，不修改入参。
 * result = { cardId, name, rarity, isNew, count, fragments, pitySsrAfter, forced }
 */
export function drawOne(state, rng, options = {}) {
  const next = clone(state);
  const forced = options.forceRarity && RARITIES[options.forceRarity] ? options.forceRarity : null;
  const rarity = forced || rollRarity(rng, state, options);
  const card = pickCard(rarity, rng);

  const isTop = rarity === 'SSR' || rarity === 'UR';
  const isSrPlus = isTop || rarity === 'SR';
  const prevCount = next.owned[card.id] || 0;
  const isNew = prevCount === 0;
  const fragments = isNew ? 0 : FRAGMENT_VALUE[rarity];

  next.totalDraws += 1;
  next.stats.byRarity[rarity] = (next.stats.byRarity[rarity] || 0) + 1;
  next.owned[card.id] = Math.min(MAX_OWNED, prevCount + 1);
  if (fragments > 0) {
    next.fragments += fragments;
    next.stats.totalFragments += fragments;
  }

  if (isTop) {
    next.pitySsr = 0;
    next.pitySr = 0;
  } else {
    next.pitySsr = Math.min(HARD_PITY - 1, next.pitySsr + 1);
    next.stats.maxDryStreak = Math.max(next.stats.maxDryStreak, next.pitySsr);
    next.pitySr = isSrPlus ? 0 : Math.min(TEN_PULL_COUNT - 1, next.pitySr + 1);
  }

  return {
    nextState: next,
    result: {
      cardId: card.id,
      name: card.name,
      flavor: card.flavor,
      rarity,
      isNew,
      count: next.owned[card.id],
      fragments,
      pitySsrAfter: next.pitySsr,
      forced: Boolean(forced) || (options.hardPity === true) || state.pitySsr >= HARD_PITY - 1
    }
  };
}

/** 十连：第 10 抽在前 9 抽无 SR+ 时强制 SR+ */
export function drawTen(state, rng, options = {}) {
  let current = clone(state);
  const results = [];
  let sawSrPlus = false;

  for (let i = 0; i < TEN_PULL_COUNT; i += 1) {
    const isLast = i === TEN_PULL_COUNT - 1;
    const opts = { ...options };
    if (options.forceRarities && options.forceRarities[i]) opts.forceRarity = options.forceRarities[i];
    else if (options.forceRarity) opts.forceRarity = options.forceRarity;
    if (isLast && !sawSrPlus && !opts.forceRarity) opts.minRarity = TEN_PULL_MIN_RARITY;

    const { nextState, result } = drawOne(current, rng, opts);
    current = nextState;
    results.push(result);
    if (result.rarity === 'SR' || result.rarity === 'SSR' || result.rarity === 'UR') sawSrPlus = true;
  }

  return { nextState: current, results, summary: summarize(results) };
}

/** 十连摘要：按稀有度计数 + NEW 数 + 碎片数 */
export function summarize(results) {
  const byRarity = { N: 0, R: 0, SR: 0, SSR: 0, UR: 0 };
  let isNew = 0;
  let fragments = 0;
  results.forEach((r) => {
    byRarity[r.rarity] = (byRarity[r.rarity] || 0) + 1;
    if (r.isNew) isNew += 1;
    fragments += r.fragments;
  });
  return { byRarity, isNew, fragments, count: results.length };
}

/** 展示排序：UR → SSR → SR → R → N，同稀有度保持抽序 */
export function sortForDisplay(results) {
  return results
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ra = RARITY_ORDER.indexOf(a.item.rarity);
      const rb = RARITY_ORDER.indexOf(b.item.rarity);
      if (ra !== rb) return ra - rb;
      return a.index - b.index;
    })
    .map((entry) => entry.item);
}

export function bestRarity(results) {
  let best = 'N';
  results.forEach((r) => {
    if (RARITY_ORDER.indexOf(r.rarity) < RARITY_ORDER.indexOf(best)) best = r.rarity;
  });
  return best;
}

/* --------------------------------------------------------------------------
   Collection / shop
   -------------------------------------------------------------------------- */

export function codexProgress(state) {
  const ownedIds = Object.keys(state.owned).filter((id) => CARD_BY_ID[id] && state.owned[id] > 0);
  const byRarity = {};
  RARITY_ORDER.forEach((rarity) => {
    const total = POOL_BY_RARITY[rarity].length;
    const own = POOL_BY_RARITY[rarity].filter((card) => state.owned[card.id] > 0).length;
    byRarity[rarity] = { own, total };
  });
  return { owned: ownedIds.length, total: TOTAL_CARDS, byRarity };
}

/** 欧非称号：按 SSR+UR 出货率 / 期望 1.1% 的比值 */
export function luckTitle(state) {
  const draws = state.totalDraws;
  if (draws < 10) return { key: 'newbie', label: '手气检测中' };
  const top = (state.stats.byRarity.SSR || 0) + (state.stats.byRarity.UR || 0);
  const ratio = top / Math.max(draws * 0.011, 0.5);
  if (ratio >= 1.5) return { key: 'lucky', label: '欧皇', ratio };
  if (ratio >= 0.85) return { key: 'normal', label: '正常人', ratio };
  if (ratio >= 0.4) return { key: 'unlucky', label: '非酋', ratio };
  return { key: 'station', label: '垃圾站站长', ratio };
}

export function ownedRarityOptions(state, rarity) {
  return (POOL_BY_RARITY[rarity] || []).filter((card) => (state.owned[card.id] || 0) === 0);
}

export function exchangeCard(state, cardId) {
  const card = CARD_BY_ID[cardId];
  if (!card) return { ok: false, reason: 'unknown', state };
  if (card.rarity !== 'SR' && card.rarity !== 'SSR') return { ok: false, reason: 'not-exchangeable', state };
  if ((state.owned[cardId] || 0) > 0) return { ok: false, reason: 'owned', state };
  const item = SHOP_ITEMS.find((s) => s.kind === 'card' && s.rarity === card.rarity);
  if (!item) return { ok: false, reason: 'unknown', state };
  if (state.fragments < item.cost) return { ok: false, reason: 'poor', state };

  const next = clone(state);
  next.fragments -= item.cost;
  next.owned[cardId] = 1;
  return { ok: true, state: next, card, cost: item.cost };
}

export function buyCosmetic(state, itemId) {
  const item = SHOP_ITEMS.find((s) => s.id === itemId);
  if (!item || item.kind === 'card') return { ok: false, reason: 'unknown', state };
  const next = clone(state);

  if (item.kind === 'skin') {
    if (next.cosmetics.skins.includes('gold')) return { ok: false, reason: 'owned', state };
    if (next.fragments < item.cost) return { ok: false, reason: 'poor', state };
    next.fragments -= item.cost;
    next.cosmetics.skins.push('gold');
    next.cosmetics.equippedSkin = 'gold';
    return { ok: true, state: next, item };
  }

  if (next.cosmetics.titles.includes('scavenger')) return { ok: false, reason: 'owned', state };
  if (next.fragments < item.cost) return { ok: false, reason: 'poor', state };
  next.fragments -= item.cost;
  next.cosmetics.titles.push('scavenger');
  next.cosmetics.equippedTitle = 'scavenger';
  return { ok: true, state: next, item };
}

export function equipCosmetic(state, patch = {}) {
  const next = clone(state);
  if (typeof patch.skin === 'string' && SKIN_IDS.includes(patch.skin)) {
    next.cosmetics.equippedSkin = next.cosmetics.skins.includes(patch.skin) || patch.skin === 'default' ? patch.skin : next.cosmetics.equippedSkin;
  }
  if (typeof patch.title === 'string' && TITLE_IDS.includes(patch.title)) {
    next.cosmetics.equippedTitle = patch.title === '' || next.cosmetics.titles.includes(patch.title)
      ? patch.title
      : next.cosmetics.equippedTitle;
  }
  return next;
}

export function titleLabel(state) {
  return state.cosmetics.equippedTitle === 'scavenger' ? '赛博拾荒者' : '';
}

/* --------------------------------------------------------------------------
   假客服
   -------------------------------------------------------------------------- */

export const SUPPORT_LINES = Object.freeze([
  '亲亲，检测到您今日手气偏非，这边建议再信一次呢～',
  '宝，80 抽保底是真的，您已经攒到这份上了，深呼吸一下再抽？',
  '客服小垃圾为您服务：没有内部通道，没有玄学补丁，只有一句加油。',
  '温馨提示：本垃圾桶不认钱，只认手气，请保持微笑。'
]);

export function shouldShowSupport(state, { gap = 25, minPity = 50 } = {}) {
  if (state.pitySsr < minPity) return false;
  return state.totalDraws - state.lastSupportAt >= gap;
}

export function supportLine(state) {
  return SUPPORT_LINES[state.totalDraws % SUPPORT_LINES.length];
}

export function markSupportSeen(state) {
  const next = clone(state);
  next.lastSupportAt = next.totalDraws;
  return next;
}

/* --------------------------------------------------------------------------
   战绩
   -------------------------------------------------------------------------- */

export function winRate(state) {
  if (!state.totalDraws) return 0;
  return ((state.stats.byRarity.SSR || 0) + (state.stats.byRarity.UR || 0)) / state.totalDraws;
}

export function statsSummary(state) {
  const codex = codexProgress(state);
  return {
    draws: state.totalDraws,
    fragments: state.fragments,
    totalFragments: state.stats.totalFragments,
    byRarity: { ...state.stats.byRarity },
    maxDryStreak: state.stats.maxDryStreak,
    pity: { current: state.pitySsr, hard: HARD_PITY },
    codex,
    title: luckTitle(state),
    winRate: winRate(state),
    equippedTitle: titleLabel(state)
  };
}
