/**
 * 霓虹钓手（cyber-fishing）v2 回归：
 * - 纯规则：鱼表 / 垃圾表 / 权重 / 潮汐 / 蓄力 / 滑块模式 / 拔河判定 / 收益 / 存档
 * - 真机行为：挂载布局、底部三键、蓄力抛竿、咬钩、滑块判定（GREAT/GOOD/OK/失误）、
 *   蓝满自动成功、红满自动脱钩、连续失误加速、鱼发力失误、鱼竿浮层与手持联动、
 *   图鉴 24/12 页签、钓点切换、暂停与恢复、音效震动开关、减弱动效、路由清理
 * - 布局：1280 / 390 / 375 / 360 / 320 / 844×390 无横向溢出、按钮 ≥44px
 * 运行：node tests/cyber-fishing.test.mjs
 */
import {
  SPOTS, RODS, FISH, JUNK, CODEX_TOTAL, RARITY_META, ROD_BY_ID, SPOT_BY_ID,
  tideAt, chargeAt, castBand, rarityWeights, rollCatch, rollSize, waitDuration, biteWindow,
  sliderProfile, createSlider, stepSlider, judgeSlider,
  SLIDER_PATTERNS, SLIDER_PATTERN_META, SLIDER_GAIN, SLIDER_LIMIT, SLIDER_STEP_CELLS,
  computeCoins, computeXp, applyCatch, normalizeState, defaultState, buyRod,
  isSpotUnlocked, unlockedSpots, codexProgress, xpForLevel, MAX_LEVEL,
  FISH_BY_ID, JUNK_BY_ID, TIDE_PHASE_MS, CHARGE_HALF_MS, BITE_BASE_MS, formatKg, formatLen
} from '../modules/games/cyber-fishing-core.js';
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'cyber-fishing' });
let code = 0;
const HOOK = `document.querySelector('.mod-cf')?.__cyberFishing`;

function seeded(seed = 1) {
  let value = seed % 2147483647;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

try {
  const { js, check, waitFor, sleep } = t;

  /* =====================================================================
     一、纯规则（Node 侧）
     ===================================================================== */
  check('鱼表 24 条、电子垃圾 12 件、图鉴共 36 格', FISH.length === 24 && JUNK.length === 12 && CODEX_TOTAL === 36,
    JSON.stringify({ fish: FISH.length, junk: JUNK.length, total: CODEX_TOTAL }));

  const allIds = [...FISH, ...JUNK].map((item) => item.id);
  check('鱼与垃圾的 id 全局唯一', new Set(allIds).size === allIds.length, allIds.join(','));

  const spotIds = new Set(SPOTS.map((spot) => spot.id));
  const rarityIds = new Set(['common', 'rare', 'epic', 'legend', 'exotic']);
  const fishProblems = FISH.filter((fish) => !fish.id || !fish.name || !fish.blurb
    || !spotIds.has(fish.spot) || !rarityIds.has(fish.rarity)
    || !Array.isArray(fish.len) || fish.len.length !== 2 || fish.len[0] >= fish.len[1]
    || !Array.isArray(fish.kg) || fish.kg.length !== 2 || fish.kg[0] >= fish.kg[1]
    || !fish.reel || typeof fish.reel.safety !== 'number' || !RARITY_META[fish.rarity]);
  check('每条鱼都有名称、钓点、稀有度、体长重量区间与收线性格', fishProblems.length === 0, fishProblems.map((f) => f.id).join(','));

  const junkProblems = JUNK.filter((item) => !item.id || !item.name || !item.blurb
    || item.spot !== 'any' || !(item.coin > 0) || !(item.len > 0) || !(item.kg > 0)
    || item.sliderPattern !== 'steady');
  check('每件电子垃圾都带搞笑描述、通用钓点、非零收成且滑块为宽容的 steady',
    junkProblems.length === 0, junkProblems.map((j) => j.id).join(','));

  const badPattern = FISH.filter((fish) => !SLIDER_PATTERNS.includes(fish.sliderPattern));
  check('每条鱼的配置里都有合法 sliderPattern 字段', badPattern.length === 0, badPattern.map((f) => f.id).join(','));

  const patternCounts = {};
  FISH.forEach((fish) => { patternCounts[fish.sliderPattern] = (patternCounts[fish.sliderPattern] || 0) + 1; });
  check('六种滑块模式（steady / speedup / step / reverse / blink / heavy）都有鱼使用',
    SLIDER_PATTERNS.every((pattern) => (patternCounts[pattern] || 0) >= 2 && SLIDER_PATTERN_META[pattern]?.label),
    JSON.stringify(patternCounts));

  const perSpot = SPOTS.map((spot) => `${spot.id}:${FISH.filter((fish) => fish.spot === spot.id).length}`);
  check('三处钓点各有 8 条鱼，按等级 1 / 3 / 6 解锁',
    perSpot.every((entry) => entry.endsWith(':8')) && SPOTS.map((s) => s.unlockLevel).join(',') === '1,3,6',
    perSpot.join(' '));

  const weights = rarityWeights({ band: 'mid', tide: 'calm', rod: ROD_BY_ID.pixel });
  check('稀有度权重全为正数且普通 > 稀有 > 史诗 > 传说',
    weights.common > weights.rare && weights.rare > weights.epic && weights.epic > weights.legend && weights.legend > 0,
    JSON.stringify(weights));

  const harborWeights = rarityWeights({ band: 'mid', tide: 'calm', rod: ROD_BY_ID.pixel, spot: 'harbor' });
  check('霓虹港湾没有传说与赛博异变档（权重为 0）',
    (harborWeights.legend || 0) === 0 && (harborWeights.exotic || 0) === 0
      && harborWeights.epic > 0 && harborWeights.common > 0,
    JSON.stringify(harborWeights));

  const farWeights = rarityWeights({ band: 'far', tide: 'falling', rod: ROD_BY_ID.pixel, spot: 'abyss' });
  const midWeights = rarityWeights({ band: 'mid', tide: 'calm', rod: ROD_BY_ID.pixel, spot: 'abyss' });
  check('远投 + 落潮让深渊核心的传说权重更高',
    farWeights.legend > midWeights.legend && (farWeights.exotic || 0) >= (midWeights.exotic || 0),
    `${midWeights.legend} → ${farWeights.legend}`);

  let exoticBad = false;
  for (let seed = 1; seed <= 400; seed += 1) {
    const roll = rollCatch({ spotId: 'harbor', band: 'mid', tide: 'calm', rod: ROD_BY_ID.pixel, rng: seeded(seed) });
    if (roll.rarity === 'exotic' || roll.entry.id === 'fatfish-ancestor') exoticBad = true;
  }
  check('彩蛋鱼（大肥鱼·赛博始祖）不会在霓虹港湾出现', !exoticBad);

  let exoticHits = 0;
  let exoticWrongRarity = false;
  const TRIALS = 20000;
  const rng = seeded(7);
  for (let i = 0; i < TRIALS; i += 1) {
    const roll = rollCatch({ spotId: 'abyss', band: 'far', tide: 'calm', rod: ROD_BY_ID.pixel, rng });
    if (roll.rarity === 'exotic' || roll.entry.id === 'fatfish-ancestor') {
      exoticHits += 1;
      if (roll.rarity !== 'exotic' || roll.entry.id !== 'fatfish-ancestor') exoticWrongRarity = true;
    }
  }
  const exoticRate = exoticHits / TRIALS;
  check('彩蛋只出在深渊核心远投，概率约 0.1%–1%', exoticRate >= 0.001 && exoticRate <= 0.01 && !exoticWrongRarity,
    exoticRate.toFixed(4));

  let mismatch = 0;
  for (let seed = 1; seed <= 500; seed += 1) {
    const roll = rollCatch({ spotId: 'reef', band: 'mid', tide: 'calm', rod: ROD_BY_ID.pixel, rng: seeded(seed) });
    const okRarity = roll.rarity === 'junk' ? roll.kind === 'junk' : roll.rarity === roll.entry.rarity && roll.kind === 'fish';
    if (!okRarity) mismatch += 1;
  }
  check('抽到的鱼与稀有度字段一致', mismatch === 0, String(mismatch));

  const chargeSamples = [0, CHARGE_HALF_MS / 2, CHARGE_HALF_MS, CHARGE_HALF_MS * 1.5, CHARGE_HALF_MS * 2];
  const chargeSeq = chargeSamples.map((ms) => Number(chargeAt(ms).toFixed(3)));
  check('蓄力是三段三角：0 → 1 → 0 单程 900ms',
    chargeSeq[0] === 0 && chargeSeq[1] === 0.5 && chargeSeq[2] === 1 && chargeSeq[3] === 0.5 && chargeSeq[4] === 0
      && CHARGE_HALF_MS === 900,
    chargeSeq.join(','));
  check('落点三档：近岸 / 中距 / 远投', castBand(0.1) === 'near' && castBand(0.5) === 'mid' && castBand(0.95) === 'far');

  const tidePoints = [0, TIDE_PHASE_MS - 1, TIDE_PHASE_MS, TIDE_PHASE_MS * 2, TIDE_PHASE_MS * 3]
    .map((ms) => tideAt(ms).id);
  check('潮汐每 45 秒换一段：平潮 → 涨潮 → 落潮', tidePoints.join(',') === 'calm,calm,rising,falling,calm' && TIDE_PHASE_MS === 45000,
    tidePoints.join(','));

  const waits = { near: waitDuration({ band: 'near', tide: 'calm', rng: seeded(7) }), mid: waitDuration({ band: 'mid', tide: 'calm', rng: seeded(7) }), far: waitDuration({ band: 'far', tide: 'calm', rng: seeded(7) }) };
  check('等口时长在 1200–4200ms（远投更久、近岸更快），咬钩窗口 ≥1100ms 且好竿子更宽',
    waits.near >= 1200 && waits.far <= 4200 && waits.far > waits.near
      && biteWindow(ROD_BY_ID.pixel) >= BITE_BASE_MS
      && biteWindow(ROD_BY_ID.quantum) > biteWindow(ROD_BY_ID.pixel)
      && biteWindow(ROD_BY_ID.abyss) > biteWindow(ROD_BY_ID.quantum),
    `${JSON.stringify(waits)} / ${biteWindow(ROD_BY_ID.pixel)}→${biteWindow(ROD_BY_ID.abyss)}`);

  /* ---------------------------- 滑块档案与运动 ---------------------------- */
  const koi = FISH_BY_ID['neon-koi']; // reverse
  const damsel = FISH_BY_ID['wave-damsel']; // common steady
  const shark = FISH_BY_ID['servo-shark']; // epic step
  const whale = FISH_BY_ID['data-whale-calf']; // epic heavy
  const jelly = FISH_BY_ID['glow-jelly']; // rare blink
  const marlin = FISH_BY_ID['cobalt-marlin']; // rare speedup
  const junk = JUNK_BY_ID['dead-mouse'];

  const pSteady = sliderProfile(damsel, ROD_BY_ID.pixel);
  const pKoi = sliderProfile(koi, ROD_BY_ID.pixel);
  const pJunk = sliderProfile(junk, ROD_BY_ID.pixel);
  const crab = FISH_BY_ID['mech-crab'];
  check('sliderProfile 读取鱼的 sliderPattern，电子垃圾固定为 steady 且没有鱼发力',
    pSteady.pattern === 'steady' && pKoi.pattern === 'reverse' && pJunk.pattern === 'steady'
      && pJunk.surgeEvery === 0 && sliderProfile(crab, ROD_BY_ID.pixel).surgeEvery > 0,
    `${pSteady.pattern}/${pKoi.pattern}/${pJunk.pattern}/${sliderProfile(crab, ROD_BY_ID.pixel).surgeEvery}`);
  check('判定窗口：普通鱼 > 史诗 > 传说，电子垃圾最宽容',
    pSteady.window > sliderProfile(shark, ROD_BY_ID.pixel).window
      && sliderProfile(shark, ROD_BY_ID.pixel).window > sliderProfile(FISH_BY_ID['neon-arowana'], ROD_BY_ID.pixel).window
      && pJunk.window > pSteady.window
      && Math.abs(pSteady.great - pSteady.window * 0.34) < 1e-9 && Math.abs(pSteady.good - pSteady.window * 0.68) < 1e-9,
    JSON.stringify({ common: pSteady.window, epic: sliderProfile(shark, ROD_BY_ID.pixel).window, junk: pJunk.window }));

  const pNeon = sliderProfile(damsel, ROD_BY_ID.neon);
  const pAbyss = sliderProfile(damsel, ROD_BY_ID.abyss);
  check('鱼竿升级提高判定容错（窗口）与蓝条收益',
    pNeon.window > pSteady.window && pAbyss.window > pNeon.window
      && pNeon.window <= SLIDER_LIMIT.maxWindow
      && pNeon.blueGain > pSteady.blueGain && pAbyss.blueGain > pNeon.blueGain,
    JSON.stringify({ w: [pSteady.window, pNeon.window, pAbyss.window], g: [pSteady.blueGain, pNeon.blueGain, pAbyss.blueGain] }));
  check('heavy 模式红条代价 ×1.5，速度最慢', sliderProfile(whale, ROD_BY_ID.pixel).redMult === 1.5
    && sliderProfile(whale, ROD_BY_ID.pixel).cycles < pSteady.cycles, String(sliderProfile(whale, ROD_BY_ID.pixel).cycles));

  {
    const profile = sliderProfile(damsel, ROD_BY_ID.pixel);
    let state = createSlider(profile, () => 0.4);
    let minPos = 1;
    let maxPos = 0;
    for (let i = 0; i < 1900; i += 1) {
      state = stepSlider(state, 0.016, profile).state;
      minPos = Math.min(minPos, state.pos);
      maxPos = Math.max(maxPos, state.pos);
    }
    check('steady：滑块在 0..1 之间来回扫，能扫到两端', minPos <= 0.02 && maxPos >= 0.98, `${minPos.toFixed(3)}..${maxPos.toFixed(3)}`);
  }

  {
    const profile = sliderProfile(marlin, ROD_BY_ID.pixel);
    let state = createSlider(profile, () => 0.4);
    const advance = (seconds) => {
      let travel = 0;
      const steps = Math.round(seconds / 0.016);
      for (let i = 0; i < steps; i += 1) {
        const prev = state.pos;
        state = stepSlider(state, 0.016, profile).state;
        travel += Math.abs(state.pos - prev);
      }
      return travel;
    };
    const early = advance(1.6);
    advance(9);
    const late = advance(1.6);
    check('speedup：越滚越快（后段平均位移明显大于前段）', late > early * 1.4, `${early.toFixed(2)} → ${late.toFixed(2)}`);
  }

  {
    const profile = sliderProfile(shark, ROD_BY_ID.pixel);
    let state = createSlider(profile, () => 0.4);
    let offGrid = 0;
    let maxJump = 0;
    for (let i = 0; i < 900; i += 1) {
      const prev = state.pos;
      state = stepSlider(state, 0.016, profile).state;
      const cells = state.pos * SLIDER_STEP_CELLS;
      if (Math.abs(cells - Math.round(cells)) > 1e-6) offGrid += 1;
      maxJump = Math.max(maxJump, Math.abs(state.pos - prev));
    }
    check('step：一格一格跳（只落在 8 格点、单次不超过一格）',
      offGrid === 0 && maxJump <= 1 / SLIDER_STEP_CELLS + 1e-9 && maxJump > 1 / SLIDER_STEP_CELLS - 1e-9,
      `offGrid=${offGrid} jump=${maxJump.toFixed(3)}`);
  }

  {
    const profile = sliderProfile(koi, ROD_BY_ID.pixel);
    let state = createSlider(profile, () => 0.4);
    let flick = 0;
    let reversed = false;
    for (let i = 0; i < 600; i += 1) {
      const before = state.dir;
      const res = stepSlider(state, 0.016, profile);
      state = res.state;
      if (res.events.includes('flick')) flick += 1;
      if (res.events.includes('flick') && state.dir === -before) reversed = true;
    }
    check('reverse：会触发折返假动作并反转方向', flick >= 2 && reversed, `flick=${flick}`);
  }

  {
    const profile = sliderProfile(jelly, ROD_BY_ID.pixel);
    let state = createSlider(profile, () => 0.4);
    let pauseFrames = 0;
    let pauseMoved = 0;
    let maxPauseRun = 0;
    let run = 0;
    for (let i = 0; i < 900; i += 1) {
      const prev = state.pos;
      state = stepSlider(state, 0.016, profile).state;
      if (!state.blinkMove) {
        pauseFrames += 1;
        run += 1;
        if (Math.abs(state.pos - prev) > 1e-9) pauseMoved += 1;
      } else {
        maxPauseRun = Math.max(maxPauseRun, run);
        run = 0;
      }
    }
    check('blink：闪现后会停顿（停顿帧滑块不动）', pauseFrames > 20 && pauseMoved === 0 && maxPauseRun >= 8,
      `pause=${pauseFrames} moved=${pauseMoved}`);
  }

  {
    const p1 = sliderProfile(damsel, ROD_BY_ID.pixel);
    const p2 = sliderProfile(whale, ROD_BY_ID.pixel);
    check('heavy 滑块速度比同档 steady 慢', p2.cycles < p1.cycles * 0.75, `${p1.cycles.toFixed(2)} vs ${p2.cycles.toFixed(2)}`);
  }

  /* ---------------------------- 判定与拔河条 ---------------------------- */
  const baseState = () => ({ ...createSlider(pSteady, () => 0.4), pos: 0.5 });
  const judgeAt = (pos, profile = pSteady, extra = {}) => judgeSlider({ ...baseState(), pos, ...extra }, profile);

  const great = judgeAt(0.5);
  const greatEdge = judgeAt(0.5 + pSteady.great * 0.99);
  const good = judgeAt(0.5 + pSteady.great + 0.01);
  const ok = judgeAt(0.5 + pSteady.good + 0.01);
  const miss = judgeAt(0.08);
  check('判定：中心 GREAT，两侧 GOOD，边缘 OK，区外空按 MISS',
    great.result === 'great' && greatEdge.result === 'great' && good.result === 'good'
      && ok.result === 'ok' && miss.result === 'miss' && miss.reason === 'empty',
    [great.result, greatEdge.result, good.result, ok.result, miss.result].join(','));

  check('GREAT 大量加蓝、GOOD 中量、OK 少量（收益递减）',
    great.state.blue > good.state.blue && good.state.blue > ok.state.blue && ok.state.blue > 0
      && Math.abs(great.state.blue - SLIDER_GAIN.great.blue) < 1e-9
      && great.state.hits === 1 && good.state.misses === 0 && ok.state.misses === 0,
    `${great.state.blue.toFixed(3)} / ${good.state.blue.toFixed(3)} / ${ok.state.blue.toFixed(3)}`);

  check('空按加红条且记一次失误（不涨蓝）', miss.state.red > baseState().red && miss.state.misses === 1
    && miss.state.missStreak === 1 && miss.state.blue === 0,
    `red=${miss.state.red.toFixed(3)}`);

  const miss1 = judgeAt(0.08);
  const miss2 = judgeSlider(miss1.state, pSteady);
  const miss3 = judgeSlider(miss2.state, pSteady);
  const d1 = miss1.state.red - baseState().red;
  const d2 = miss2.state.red - miss1.state.red;
  const d3 = miss3.state.red - miss2.state.red;
  check('连续失误红条涨得更快（第二次 > 第一次）', d2 > d1 && d3 > d2 && miss3.state.missStreak === 3,
    `${d1.toFixed(3)} < ${d2.toFixed(3)} < ${d3.toFixed(3)}`);

  const afterHit = judgeSlider({ ...miss2.state, pos: 0.5 }, pSteady);
  check('命中 GREAT 后连续失误计数清零并回一点红条',
    afterHit.state.missStreak === 0 && afterHit.state.red < miss2.state.red,
    `${miss2.state.red.toFixed(3)} → ${afterHit.state.red.toFixed(3)}`);

  const pCrab = sliderProfile(crab, ROD_BY_ID.pixel);
  const surgeBase = { ...createSlider(pCrab, () => 0.4), pos: 0.5, surgeLeft: 0.4 };
  const surgeJudge = judgeSlider(surgeBase, pCrab);
  const plainCrabMiss = judgeSlider({ ...createSlider(pCrab, () => 0.4), pos: 0.08 }, pCrab);
  check('鱼发力时按下算失误（即使滑块在正中）并比普通失误加更多红条',
    surgeJudge.result === 'miss' && surgeJudge.reason === 'surge' && surgeJudge.state.blue === 0
      && (surgeJudge.state.red - surgeBase.red) > (plainCrabMiss.state.red - SLIDER_LIMIT.startRed),
    `${surgeJudge.result}/${surgeJudge.reason} red=${surgeJudge.state.red.toFixed(3)} vs ${plainCrabMiss.state.red.toFixed(3)}`);

  const heavyMiss = judgeAt(0.08, sliderProfile(whale, ROD_BY_ID.pixel));
  check('heavy 模式失误红条代价更高', (heavyMiss.state.red - baseState().red) > d1 * 1.4,
    `${(heavyMiss.state.red - baseState().red).toFixed(3)} vs ${d1.toFixed(3)}`);

  const junkMiss = judgeAt(0.08, pJunk);
  check('电子垃圾收线宽容：失误加的红条更少、判定窗口更宽', (junkMiss.state.red - baseState().red) < d1
    && pJunk.ok > pSteady.ok, `${(junkMiss.state.red - baseState().red).toFixed(3)} vs ${d1.toFixed(3)}`);

  {
    let state = { ...baseState(), blue: 0.9 };
    let res = judgeSlider(state, pSteady);
    check('蓝条到 100% 自动判定上鱼（landed=true）', res.state.landed === true && res.state.blue === 1 && !res.state.broke);
    state = { ...baseState(), red: 0.96 };
    res = judgeSlider({ ...state, pos: 0.05 }, pSteady);
    check('红条到 100% 自动判定脱钩（broke=true）', res.state.broke === true && res.state.red === 1 && !res.state.landed);
  }

  {
    const profile = sliderProfile(crab, ROD_BY_ID.pixel);
    let state = createSlider(profile, () => 0.4);
    let surgeEvents = 0;
    let surgeEnds = 0;
    for (let i = 0; i < 1200; i += 1) {
      const res = stepSlider(state, 0.016, profile);
      state = res.state;
      if (res.events.includes('surge')) surgeEvents += 1;
      if (res.events.includes('surge-end')) surgeEnds += 1;
    }
    check('stepSlider 会周期性触发鱼发力事件并自动结束',
      surgeEvents >= 4 && surgeEnds >= surgeEvents - 1, `surges=${surgeEvents} ends=${surgeEnds}`);
  }

  /* ------------------------------ 收益与存档 ------------------------------ */
  const sample = FISH_BY_ID['neon-clown'];
  const sizeMid = { kg: (sample.kg[0] + sample.kg[1]) / 2, len: (sample.len[0] + sample.len[1]) / 2 };
  const baseCoins = computeCoins(sample, 'common', sample.kg[0]);
  const bigCoins = computeCoins(sample, 'common', sample.kg[1]);
  check('金币随体型增大，经验为正整数', bigCoins > baseCoins && Number.isInteger(computeXp(sample, 'common', sizeMid.kg)), `${baseCoins}→${bigCoins}`);

  {
    const fresh = normalizeState(defaultState());
    const first = applyCatch(fresh, sample, 'common', sizeMid);
    const second = applyCatch(first.state, sample, 'common', { kg: sample.kg[0], len: sample.len[0] });
    const third = applyCatch(second.state, sample, 'common', { kg: sample.kg[1], len: sample.len[1] });
    check('首次收录金币 ×2，刷新最大重量额外 +10 并记新纪录',
      first.first === true && third.record === true && third.state.dex[sample.id].bestKg === sample.kg[1]
        && third.coins > second.coins,
      JSON.stringify({ first: first.coins, second: second.coins, third: third.coins }));
  }

  {
    const fresh = normalizeState(defaultState());
    const leveled = applyCatch({ ...fresh, xp: xpForLevel(1) - 5 }, sample, 'common', sizeMid);
    check('经验溢出会升级并扣除需求经验', leveled.levelUps >= 1 && leveled.state.level === 2 && leveled.state.xp >= 0,
      JSON.stringify({ lv: leveled.state.level, xp: leveled.state.xp }));
  }

  {
    const dirty = normalizeState({ coins: -50, level: 99, xp: -3, rod: 'ghost-rod', spot: 'moon', dex: { nope: { count: 2 } }, soundOn: 0, shakeOn: 'yes' });
    const clean = normalizeState(defaultState());
    check('存档清洗非法字段并保证结构完整', dirty.coins === 0 && dirty.level === MAX_LEVEL && dirty.xp === 0
      && dirty.rod === 'pixel' && dirty.spot === 'harbor' && Object.keys(dirty.dex).length === 0
      && dirty.soundOn === true && dirty.shakeOn === true && clean.coins === 0,
      JSON.stringify(dirty));
  }

  {
    const poor = buyRod({ ...defaultState(), coins: 10 }, 'neon');
    const bought = buyRod({ ...defaultState(), coins: 600 }, 'neon');
    const owned = buyRod({ ...defaultState(), coins: 0, rod: 'quantum' }, 'neon');
    check('买竿三种结果：金币不足 / 扣款解锁 / 已拥有不再扣款',
      poor.ok === false && poor.reason === 'coins' && bought.ok === true && bought.state.coins === 480
        && bought.state.rod === 'neon' && owned.ok === false && owned.reason === 'owned' && owned.state.rod === 'quantum' && owned.state.coins === 0,
      JSON.stringify([poor.reason, bought.state?.coins, owned.reason]));
  }

  check('钓点按等级解锁，codProgress 统计全部 36 格',
    isSpotUnlocked('harbor', 1) && isSpotUnlocked('reef', 3) && isSpotUnlocked('abyss', 6)
      && !isSpotUnlocked('reef', 2) && !isSpotUnlocked('abyss', 5)
      && unlockedSpots(1).length === 1 && unlockedSpots(6).length === 3
      && codexProgress(normalizeState({ dex: { 'neon-clown': { count: 1, bestKg: 1, bestLen: 10 } } })).found === 1,
    unlockedSpots(6).map((s) => s.id).join(','));

  void formatKg; void formatLen; void SPOT_BY_ID; void RODS; void rollSize;

  /* =====================================================================
     二、桌面端行为（1280×800）
     ===================================================================== */
  await t.setViewport(1280, 800, { mobile: false, touch: false, dpr: 1 });
  await t.goto('games', 380);
  await t.goto('game/cyber-fishing', 520);
  await waitFor(`Boolean(${HOOK}) && document.querySelector('.mod-cf-canvas')?.width === 384`, 9000);
  await sleep(120);

  const info = await js(`${HOOK}.info`);
  check('钩子 info：3 钓点 / 24 鱼 / 12 垃圾 / 4 竿 / 36 图鉴 / 6 种滑块模式',
    info.id === 'cyber-fishing' && info.title === '霓虹钓手' && info.spots === 3 && info.fish === 24
      && info.junk === 12 && info.rods === 4 && info.codexTotal === 36 && info.patterns.length === 6,
    JSON.stringify(info));

  const mountInfo = await js(`(() => {
    const canvas = document.querySelector('.mod-cf-canvas');
    const ctx = canvas.getContext('2d');
    const btns = [...document.querySelectorAll('.mod-cf-bottom button')].map((b) => {
      const r = b.getBoundingClientRect();
      return { w: r.width, h: r.height, label: b.querySelector('b')?.textContent };
    });
    const stage = document.querySelector('.mod-cf-stage').getBoundingClientRect();
    const bar = document.querySelector('.mod-cf-bottom').getBoundingClientRect();
    const top = document.querySelector('.mod-cf-top').getBoundingClientRect();
    const rodSheetClosed = !document.querySelector('[data-rodsheet]').classList.contains('is-open');
    const hasOldPanel = Boolean(document.querySelector('.mod-cf-rods, .mod-cf-spots, .mod-cf-meters'));
    const iconBtns = [...document.querySelectorAll('.mod-cf-top .mod-cf-icon')].map((b) => {
      const r = b.getBoundingClientRect();
      return { w: r.width, h: r.height, pressed: b.getAttribute('aria-pressed'), tag: b.querySelector('.mod-cf-icon-tag')?.textContent };
    });
    const metaRow = document.querySelector('.mod-cf-hudrow.is-meta').getBoundingClientRect();
    const ctlRow = document.querySelector('.mod-cf-hudrow.is-ctl').getBoundingClientRect();
    return {
      w: canvas.width, h: canvas.height,
      smooth: ctx.imageSmoothingEnabled,
      btns, rodSheetClosed, hasOldPanel,
      stage: { w: stage.width, h: stage.height },
      bar: { h: bar.height },
      topH: top.height,
      metaH: metaRow.height, ctlH: ctlRow.height,
      chips: document.querySelectorAll('.mod-cf-top .mod-cf-chip, .mod-cf-top .mod-cf-icon').length,
      slots: document.querySelectorAll('.mod-cf-top .mod-cf-slot').length,
      iconBtns,
      coinSvg: Boolean(document.querySelector('.mod-cf-coins svg')),
      xpFill: Boolean(document.querySelector('[data-xpfill]')),
      xpText: document.querySelector('[data-xptext]')?.textContent,
      spotBtn: (() => { const r = document.querySelector('[data-spot-cycle]').getBoundingClientRect(); return { w: r.width, h: r.height }; })(),
      hudFont: getComputedStyle(document.querySelector('.mod-cf-top')).fontFamily
    };
  })()`);

  check('舞台画布 384×216 且关闭平滑（像素风）', mountInfo.w === 384 && mountInfo.h === 216 && mountInfo.smooth === false,
    JSON.stringify([mountInfo.w, mountInfo.h, mountInfo.smooth]));
  check('底部固定一排三键：抛竿 / 钓鱼竿 / 图鉴，顺序正确',
    mountInfo.btns.length === 3 && mountInfo.btns[0].label === '抛竿' && mountInfo.btns[1].label === '钓鱼竿' && mountInfo.btns[2].label === '图鉴',
    mountInfo.btns.map((b) => b.label).join('|'));
  check('三个按钮触控区都 ≥44×44，且同一排（高度一致）',
    mountInfo.btns.every((b) => b.w >= 44 && b.h >= 44) && Math.abs(mountInfo.btns[0].h - mountInfo.btns[1].h) < 1,
    mountInfo.btns.map((b) => `${Math.round(b.w)}×${Math.round(b.h)}`).join(' '));
  check('主舞台是视觉中心：画布高度显著大于底部栏与顶部状态栏',
    mountInfo.stage.h > mountInfo.bar.h * 2.2 && mountInfo.stage.h > mountInfo.topH * 4 && mountInfo.stage.w >= 700,
    JSON.stringify({ stage: `${Math.round(mountInfo.stage.w)}×${Math.round(mountInfo.stage.h)}`, bar: Math.round(mountInfo.bar.h), top: Math.round(mountInfo.topH) }));
  check('旧的常驻 2×2 鱼竿面板与旧钓点/张力面板已移除，鱼竿改为浮层', mountInfo.hasOldPanel === false && mountInfo.rodSheetClosed === true);
  check('顶部终端 HUD：两行压缩（状态槽 ≤68px 总高）、金币/等级经验/潮汐槽位 + 44px 钓点与音效/震动方形按钮',
    mountInfo.chips === 5 && mountInfo.slots === 3 && mountInfo.topH <= 68 && mountInfo.metaH <= 22 && mountInfo.ctlH >= 44 && mountInfo.ctlH <= 46
      && mountInfo.coinSvg === true && mountInfo.xpFill === true && /^0\/40$/.test(mountInfo.xpText)
      && mountInfo.spotBtn.h >= 44
      && mountInfo.iconBtns.length === 2 && mountInfo.iconBtns.every((b) => b.w >= 44 && b.h >= 44 && b.pressed === 'true')
      && mountInfo.iconBtns.map((b) => b.tag).join(',') === 'SFX,VIB',
    JSON.stringify({ topH: mountInfo.topH, metaH: mountInfo.metaH, ctlH: mountInfo.ctlH, icons: mountInfo.iconBtns }));

  const start = await js(`${HOOK}.snapshot()`);
  check('初始状态：ready、霓虹港湾、基础像素竿、金币 0、Lv.1、图鉴 0/36',
    start.phase === 'ready' && start.spot === 'harbor' && start.rod === 'pixel' && start.coins === 0
      && start.level === 1 && start.dexLabel === '0/36' && start.rodName === '基础像素竿'
      && start.view.rodId === 'pixel' && start.view.rodLine === '#dbe7f5',
    JSON.stringify({ phase: start.phase, spot: start.spot, rod: start.rod, dex: start.dexLabel }));

  await js(`${HOOK}.tick(0, 16)`);
  const idleView = await js(`${HOOK}.snapshot().view`);
  check('待机动画鱼线可见：线从竿尖垂到水面挂小空钩，水里不出现红色浮漂',
    idleView.lineMode === 'idle' && idleView.lineVisible === true && idleView.bobberInWater === false && idleView.bobberY === null,
    JSON.stringify({ mode: idleView.lineMode, visible: idleView.lineVisible, bobberY: idleView.bobberY }));

  /* ------------------------------ 三阶段：蓄力 → 抛竿 → 咬钩 ------------------------------ */
  await js(`(() => { const b = document.querySelector('[data-action="cast"]'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 })); return true; })()`);
  const charging = await js(`${HOOK}.snapshot()`);
  check('按住「抛竿」进入蓄力，力度条出现', charging.phase === 'charging' && charging.charge < 0.12, JSON.stringify({ phase: charging.phase, charge: charging.charge }));
  await js(`${HOOK}.tick(300, 16)`);
  const charged = await js(`${HOOK}.snapshot()`);
  const chargeDom = await js(`({ hidden: document.querySelector('[data-charge]').hidden, width: document.querySelector('[data-chargefill]').style.width, label: document.querySelector('[data-castlabel]').textContent })`);
  check('蓄力 300ms 后力度上升、力度条可视化、主按钮文案变「蓄力中」',
    charged.charge > 0.1 && chargeDom.hidden === false && parseFloat(chargeDom.width) > 5 && chargeDom.label === '蓄力中',
    JSON.stringify({ charge: charged.charge.toFixed(2), dom: chargeDom }));
  check('蓄力时浮漂收回竿尖旁悬空不入水，人物后仰收竿、竿尖亮起',
    charged.view.lineMode === 'held' && charged.view.lineVisible === true && charged.view.bobberInWater === false
      && charged.view.bobberY < 104 && charged.view.pose.back > 0.45,
    JSON.stringify({ mode: charged.view.lineMode, bobberY: charged.view.bobberY, back: charged.view.pose.back }));
  await js(`(() => { const b = document.querySelector('[data-action="cast"]'); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 1 })); return true; })()`);
  const casted = await js(`${HOOK}.snapshot()`);
  check('松手抛竿：进入 casting 并按蓄力力度定落点档位，记录 charge / cast 音效',
    casted.phase === 'casting' && ['near', 'mid', 'far'].includes(casted.band) && casted.audio.plays.includes('cast') && casted.audio.plays.includes('charge'),
    JSON.stringify({ phase: casted.phase, band: casted.band }));
  await js(`${HOOK}.tick(80, 16)`);
  const castingView = await js(`${HOOK}.snapshot()`);
  check('松手甩竿：人物向前甩竿、浮漂在空中飞行，鱼线随飞行浮漂不入水',
    castingView.phase === 'casting' && castingView.view.lineMode === 'flying' && castingView.view.lineVisible === true
      && castingView.view.bobberInWater === false && castingView.view.pose.whip > 0.3,
    JSON.stringify({ phase: castingView.phase, mode: castingView.view.lineMode, bobberY: castingView.view.bobberY, whip: castingView.view.pose.whip }));
  await js(`${HOOK}.tick(500, 16)`);
  const waiting = await js(`${HOOK}.snapshot()`);
  check('鱼线入水后进入 waiting，播放入水音效与浮漂提示', waiting.phase === 'waiting' && waiting.audio.plays.includes('splash')
    && waiting.hint.includes('浮漂'), waiting.hint);
  check('浮漂落水后鱼线才接入水面，人物回到持竿待机姿态',
    waiting.view.lineMode === 'water' && waiting.view.bobberInWater === true && waiting.view.pose.back < 0.05 && waiting.view.pose.whip < 0.05,
    JSON.stringify({ mode: waiting.view.lineMode, inWater: waiting.view.bobberInWater, pose: waiting.view.pose }));

  await js(`${HOOK}.forceBite()`);
  await js(`${HOOK}.tick(40, 16)`);
  const bite = await js(`${HOOK}.snapshot()`);
  const bubble = await js(`({ hidden: document.querySelector('[data-bubble]').hidden, text: document.querySelector('[data-bubble]').textContent })`);
  check('咬钩：进入 bite、出现「！」气泡、按钮变「提竿！」、记录一条待收线的鱼',
    bite.phase === 'bite' && bubble.hidden === false && bubble.text === '!' && bite.castLabel === '提竿！'
      && bite.catch && bite.catch.id && bite.audio.plays.includes('bite'),
    JSON.stringify({ phase: bite.phase, fish: bite.catch?.id }));

  /* ------------------------------ 滑块拔河判定 ------------------------------ */
  await js(`${HOOK}.press()`);
  const reel0 = await js(`${HOOK}.snapshot()`);
  const tugDom = await js(`(() => {
    const tug = document.querySelector('[data-tug]');
    const track = document.querySelector('[data-track]');
    const r = track.getBoundingClientRect();
    return {
      tugHidden: tug.hidden,
      trackW: r.width, trackH: r.height,
      zones: [...track.querySelectorAll('.mod-cf-zone')].map((z) => z.className.replace('mod-cf-zone ', '')),
      slider: Boolean(track.querySelector('.mod-cf-slider')),
      pull: Boolean(document.querySelector('.mod-cf-pull')),
      vs: document.querySelector('.mod-cf-vs')?.textContent,
      blue: document.querySelector('[data-bluefill]').style.width,
      red: document.querySelector('[data-redfill]').style.width,
      hasReelButton: Boolean(document.querySelector('.mod-cf-reel-btn, [data-action="reel"]'))
    };
  })()`);
  check('提竿后进入 reeling：出现半透明判定轨道（OK/GOOD/GREAT 三层）与菱形滑块，不再有右下角收线按钮',
    reel0.phase === 'reeling' && reel0.tugVisible === true && tugDom.tugHidden === false
      && tugDom.zones.length === 3 && tugDom.slider === true && tugDom.hasReelButton === false
      && tugDom.trackW > 300 && tugDom.trackH >= 18,
    JSON.stringify({ zones: tugDom.zones, track: `${Math.round(tugDom.trackW)}×${Math.round(tugDom.trackH)}` }));
  check('蓝红拔河条：左蓝玩家进度、右红鱼挣脱进度、中间 VS',
    tugDom.pull === true && tugDom.vs === 'VS' && parseFloat(tugDom.blue) === 0 && parseFloat(tugDom.red) === Math.round(SLIDER_LIMIT.startRed * 100),
    JSON.stringify({ blue: tugDom.blue, red: tugDom.red }));
  check('轨道在舞台中下方且不遮挡底部按钮',
    await js(`(() => { const s = document.querySelector('.mod-cf-stage').getBoundingClientRect(); const t = document.querySelector('[data-tug]').getBoundingClientRect(); return t.bottom <= s.bottom + 1 && t.top > s.top + s.height * 0.5; })()`));

  const gains = await js(`(() => {
    const h = ${HOOK};
    const out = {};
    h.setSliderPos(0.5); out.great = h.press();
    const s1 = h.snapshot();
    out.greatBlue = s1.tug.blue; out.greatPop = s1.popText;
    h.setSliderPos(0.5 + s1.profile.good * 0.9); out.good = h.press();
    const s2 = h.snapshot();
    out.goodBlue = s2.tug.blue - s1.tug.blue; out.goodPop = s2.popText;
    h.setSliderPos(0.5 + s2.profile.ok * 0.92); out.ok = h.press();
    const s3 = h.snapshot();
    out.okBlue = s3.tug.blue - s2.tug.blue; out.okPop = s3.popText;
    const beforeMiss = h.snapshot().tug;
    h.setSliderPos(0.04); out.miss = h.press();
    const s4 = h.snapshot();
    out.missRed = s4.tug.red - beforeMiss.red; out.missPop = s4.popText; out.missBlueUnchanged = s4.tug.blue === beforeMiss.blue;
    return out;
  })()`);
  check('GREAT 判定：大量加蓝、飘字「GREAT!」',
    gains.great === 'great' && gains.greatBlue > 0.15 && gains.greatPop === 'GREAT!', JSON.stringify(gains));
  check('GOOD 判定：中量加蓝、飘字「GOOD」，收益小于 GREAT', gains.good === 'good' && gains.goodPop === 'GOOD'
    && gains.goodBlue > 0 && gains.goodBlue < gains.greatBlue, `good=${gains.goodBlue.toFixed(3)} great=${gains.greatBlue.toFixed(3)}`);
  check('OK 判定：少量加蓝、飘字「OK」，收益小于 GOOD', gains.ok === 'ok' && gains.okPop === 'OK'
    && gains.okBlue > 0 && gains.okBlue < gains.goodBlue, `ok=${gains.okBlue.toFixed(3)}`);
  check('空按失误：红条上涨、不加蓝、飘字「MISS」', gains.miss === 'miss' && gains.missRed > 0 && gains.missBlueUnchanged === true
    && gains.missPop === 'MISS', `missRed=${gains.missRed.toFixed(3)}`);

  const streak = await js(`(() => {
    const h = ${HOOK};
    const a0 = h.snapshot().tug.red;
    h.setSliderPos(0.03); h.press();
    const a1 = h.snapshot().tug.red;
    h.setSliderPos(0.03); h.press();
    const a2 = h.snapshot().tug.red;
    return { d1: a1 - a0, d2: a2 - a1, streak: h.snapshot().tug.missStreak };
  })()`);
  check('连续失误红条涨得更快', streak.d2 > streak.d1 && streak.streak >= 2,
    `${streak.d1.toFixed(3)} → ${streak.d2.toFixed(3)}`);

  const surge = await js(`(() => {
    const h = ${HOOK};
    h.setSliderPos(0.5);
    h.forceSurge(true);
    const before = h.snapshot().tug.red;
    const blueBefore = h.snapshot().tug.blue;
    const res = h.press();
    const s = h.snapshot();
    const surgeClass = document.querySelector('[data-tug]').classList.contains('is-surge');
    h.forceSurge(false);
    return { res, redDelta: s.tug.red - before, blueSame: s.tug.blue === blueBefore, surgeClass, pop: s.popText };
  })()`);
  check('鱼发力时按下算失误：飘字「鱼发力!」、红条上涨、蓝条不涨、轨道高亮', surge.res === 'miss' && surge.redDelta > 0
    && surge.blueSame === true && surge.pop.includes('鱼发力') && surge.surgeClass === true, JSON.stringify(surge));

  const sliderMoves = await js(`(() => {
    const h = ${HOOK};
    h.setSliderPos(0.5);
    const before = document.querySelector('[data-track]').style.getPropertyValue('--cf-pos');
    h.tick(240, 16);
    const after = document.querySelector('[data-track]').style.getPropertyValue('--cf-pos');
    const snap = h.snapshot();
    return { before, after, pos: snap.tug.pos };
  })()`);
  check('滑块位置随 tick 滚动并同步到判定轨道（--cf-pos 更新）',
    sliderMoves.before !== sliderMoves.after && sliderMoves.pos >= 0 && sliderMoves.pos <= 1, JSON.stringify(sliderMoves));

  /* ---------------------- 蓝条满：自动上鱼 ---------------------- */
  await js(`(() => {
    const h = ${HOOK};
    for (let i = 0; i < 14 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.5); h.press(); }
    return h.snapshot().phase;
  })()`);
  const won = await js(`${HOOK}.snapshot()`);
  const resultDom = await js(`(() => {
    const r = document.querySelector('[data-result]');
    const tug = document.querySelector('[data-tug]');
    return { hidden: r.hidden, text: r.textContent.replace(/\\s+/g, ' ').trim(), tugHidden: tug.hidden, buttons: [...r.querySelectorAll('button')].map((b) => b.textContent.trim()), coinIcons: r.querySelectorAll('.mod-cf-coin-ico').length, xpBadges: r.querySelectorAll('.mod-cf-xpbadge').length, legacy: r.textContent.includes('◎') };
  })()`);
  check('蓝条拉满自动判定上鱼：弹出收获结算、图鉴 +1、金币与经验到账、轨道隐藏（不需要额外按键）',
    won.phase === 'result' && won.resultKind !== 'fail' && resultDom.hidden === false && resultDom.tugHidden === true
      && won.coins > 0 && won.xp > 0 && Object.keys(won.dex).includes(won.catch.id) && resultDom.buttons.includes('再来一竿'),
    JSON.stringify({ phase: won.phase, coins: won.coins, xp: won.xp, text: resultDom.text.slice(0, 80) }));
  check('结算卡展示鱼名、像素金币图标、XP 徽章与经验（不再使用旧 ◎ 字符）', resultDom.coinIcons === 1 && resultDom.xpBadges === 1 && resultDom.text.includes('XP') && !resultDom.legacy && resultDom.text.length > 10,
    JSON.stringify({ coin: resultDom.coinIcons, xp: resultDom.xpBadges, legacy: resultDom.legacy, text: resultDom.text.slice(0, 80) }));
  check('上鱼结算播放对应稀有度音效与金币音效',
    won.audio.plays.some((name) => name.startsWith('catch-')) && won.audio.plays.includes('coins'), won.audio.plays.slice(-6).join(','));

  const saved = await js(`JSON.parse(localStorage.getItem('mod-cyber-fishing-records-v1')).dex`);
  check('收获后存档立即写入 localStorage（含图鉴记录）', Boolean(saved[won.catch.id]), JSON.stringify(saved).slice(0, 80));

  /* =====================================================================
     二·五、结算弹窗防误触冷却 + 左文右图像素渔获图
     ===================================================================== */
  // 此时刚上鱼，结算弹窗刚挂载（冷却 600ms 未消耗）
  const lockState = await js(`(() => {
    const h = ${HOOK};
    const s = h.snapshot();
    const r = document.querySelector('[data-result]');
    const card = r.querySelector('.mod-cf-result-card');
    const bottom = [...document.querySelectorAll('.mod-cf-bottom button')];
    const stage = document.querySelector('.mod-cf-stage');
    const cd = s.resultCooldownLeft;
    // 模拟收线最后一下抬手后的连点：背景、卡片空白、两个按钮（.click() 与合成事件）、空格、画布、底栏
    r.click();
    card.click();
    h.clickResult('again'); h.clickResult('close'); h.clickResult('again');
    for (let i = 0; i < 6; i += 1) r.querySelector('[data-again]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    r.querySelector('[data-close-result]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    for (let i = 0; i < 4; i += 1) stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 3 + i }));
    stage.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    bottom.forEach((b) => b.click());
    const after = h.snapshot();
    return { beforeKind: s.resultKind, cd, locked: s.resultLocked, afterPhase: after.phase, afterKind: after.resultKind,
      lockedClass: r.classList.contains('is-locked'), readyClass: r.classList.contains('is-ready'),
      btnDisabled: h.resultButtons().every((b) => b.disabled), btnNames: h.resultButtons().map((b) => b.label),
      btnOpacity: getComputedStyle(r.querySelector('[data-again]')).opacity,
      bottomDisabled: bottom.every((b) => b.disabled), bottomPE: getComputedStyle(document.querySelector('.mod-cf-bottom')).pointerEvents,
      bottomOpacity: parseFloat(getComputedStyle(document.querySelector('.mod-cf-bottom')).opacity),
      shell: s.shellClass.includes('is-result'), bottomLocked: after.bottomLocked, hudHidden: getComputedStyle(document.querySelector('.mod-cf-hud')).visibility };
  })()`);
  check('结算弹窗冷却期（默认 600ms）：按钮禁用半透明、底栏锁定变暗、连点/空格/画布/背景全不响应',
    lockState.locked === true && lockState.cd > 0 && lockState.cd <= 600
      && lockState.afterPhase === 'result' && lockState.afterKind === lockState.beforeKind
      && lockState.lockedClass === true && lockState.readyClass === false
      && lockState.btnDisabled === true && lockState.btnNames.join(',') === '再来一竿,收工'
      && parseFloat(lockState.btnOpacity) < 0.75
      && lockState.bottomDisabled === true && lockState.bottomPE === 'none' && lockState.bottomOpacity < 0.5
      && lockState.shell === true && lockState.bottomLocked === true && lockState.hudHidden === 'hidden',
    JSON.stringify(lockState));

  const cdMid = await js(`(() => {
    const h = ${HOOK}; h.tick(120, 20);
    const s = h.snapshot(); const pressed = h.press(); const s2 = h.snapshot();
    return { locked: s.resultLocked, left: s.resultCooldownLeft, pressed, phase: s2.phase, disabled: h.resultButtons().some((b) => b.disabled) };
  })()`);
  check('冷却未满（120ms）时：仍然锁定，钩子 press() 也无法跳过弹窗',
    cdMid.locked === true && cdMid.left > 0 && cdMid.pressed === 'result' && cdMid.phase === 'result' && cdMid.disabled === true,
    JSON.stringify(cdMid));

  const portraitInfo = await js(`(() => {
    const cv = document.querySelector('[data-result] [data-portrait]');
    if (!cv) return { exists: false };
    const g = cv.getContext('2d');
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let painted = 0, sum = 0; const colors = new Set();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] + d[i + 1] + d[i + 2] > 90) painted += 1;
      sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007;
      if ((i / 4) % 5 === 0) colors.add(((d[i] >> 5) << 6) | ((d[i + 1] >> 5) << 3) | (d[i + 2] >> 5));
    }
    const art = document.querySelector('.mod-cf-result-art').getBoundingClientRect();
    const info = document.querySelector('.mod-cf-result-info').getBoundingClientRect();
    const text = document.querySelector('[data-result]').textContent;
    const artStyle = getComputedStyle(document.querySelector('.mod-cf-result-art'));
    return { exists: true, w: cv.width, h: cv.height, painted, sum, colors: colors.size, artW: Math.round(art.width), artH: Math.round(art.height),
      artRightOfInfo: art.left >= info.right - 1,
      emoji: [...text].some((ch) => { const cp = ch.codePointAt(0); return cp >= 0x1F000 || (cp >= 0x2600 && cp <= 0x27BF && cp !== 0x2605 && cp !== 0x2606); }), img: document.querySelectorAll('[data-result] img').length,
      label: cv.getAttribute('aria-label'), border: artStyle.borderColor, smoothing: g.imageSmoothingEnabled };
  })()`);
  check('结算弹窗左文右图：右侧 128×96 画布绘出当前渔获像素图（非空、多色、像素化、无 emoji / 外链图 / 占位符）',
    portraitInfo.exists === true && portraitInfo.w === 128 && portraitInfo.h === 96 && portraitInfo.painted > 400 && portraitInfo.colors >= 4
      && portraitInfo.artW >= 76 && portraitInfo.artH >= 56 && portraitInfo.artRightOfInfo === true
      && portraitInfo.emoji === false && portraitInfo.img === 0 && /像素图/.test(portraitInfo.label)
      && portraitInfo.smoothing === false,
    JSON.stringify(portraitInfo));

  const cdEnd = await js(`(() => {
    const h = ${HOOK};
    h.tick(520, 20);
    const s = h.snapshot();
    return { locked: s.resultLocked, left: s.resultCooldownLeft, btnDisabled: h.resultButtons().some((b) => b.disabled),
      bottomLocked: s.bottomLocked, ready: document.querySelector('[data-result]').classList.contains('is-ready'),
      bottomPE: getComputedStyle(document.querySelector('.mod-cf-bottom')).pointerEvents,
      btnOpacity: parseFloat(getComputedStyle(document.querySelector('[data-again]')).opacity) };
  })()`);
  check('冷却计时走完后：弹窗按钮恢复不透明可点，底栏在弹窗存在期间保持锁定（避免双「再来一竿」）',
    cdEnd.locked === false && cdEnd.left === 0 && cdEnd.btnDisabled === false && cdEnd.bottomLocked === true
      && cdEnd.ready === true && cdEnd.bottomPE === 'none',
    JSON.stringify(cdEnd));

  const againClick = await js(`(() => { const h = ${HOOK}; h.clickResult('again'); return h.snapshot(); })()`);
  check('冷却结束后点弹窗内「再来一竿」正常回到 ready，底栏锁定同步解除',
    againClick.phase === 'ready' && againClick.resultOpen === false && againClick.bottomLocked === false && !againClick.shellClass.includes('is-result'),
    JSON.stringify({ phase: againClick.phase, bottomLocked: againClick.bottomLocked }));
  const readyAgain = againClick;
  check('清空结算卡后底层提示恢复显示', await js(`getComputedStyle(document.querySelector('.mod-cf-hud')).visibility`) !== 'hidden');

  /* ---------------------- 收工结算（也要过冷却） ---------------------- */
  const junkCatch = await js(`(() => {
    const h = ${HOOK};
    h.forceCatch('junk', 'dead-mouse');
    for (let i = 0; i < 16 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.5); h.press(); }
    const s = h.snapshot();
    const r = document.querySelector('[data-result]');
    const cv = r.querySelector('[data-portrait]');
    let sum = 0, painted = 0;
    if (cv) { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      for (let i = 0; i < d.length; i += 4) { if (d[i] + d[i + 1] + d[i + 2] > 90) painted += 1; sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; } }
    return { phase: s.phase, kind: s.resultKind, locked: s.resultLocked, text: s.resultText, hasPortrait: Boolean(cv), sum, painted,
      label: cv?.getAttribute('aria-label') || '' };
  })()`);
  check('电子垃圾（旧鼠标）也弹出结算：右侧有专属像素图（非空且与鱼类不同）、标「电子垃圾」',
    junkCatch.phase === 'result' && junkCatch.locked === true && junkCatch.hasPortrait === true && junkCatch.painted > 400
      && junkCatch.sum !== portraitInfo.sum && junkCatch.text.includes('电子垃圾') && junkCatch.text.includes('三击鼠标')
      && /三击鼠标/.test(junkCatch.label),
    JSON.stringify({ kind: junkCatch.kind, painted: junkCatch.painted, text: junkCatch.text.slice(0, 60) }));

  // 冷却期内点「收工」不能直接进结算
  const closeBlocked = await js(`(() => { const h = ${HOOK}; h.clickResult('close'); const s = h.snapshot(); return { phase: s.phase, kind: s.resultKind, locked: s.resultLocked }; })()`);
  check('冷却期内点「收工」被吞掉，不会误进最终结算', closeBlocked.phase === 'result' && closeBlocked.kind !== 'summary' && closeBlocked.locked === true,
    JSON.stringify(closeBlocked));

  const summaryOpen = await js(`(() => {
    const h = ${HOOK}; h.tick(700, 20); h.clickResult('close');
    const s = h.snapshot();
    const r = document.querySelector('[data-result]');
    const closeBtn = r.querySelector('[data-close-result]');
    const before = s.resultKind;
    h.clickResult('again'); h.clickResult('again'); r.click(); h.press();
    document.querySelector('.mod-cf-stage').dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    const after = h.snapshot();
    return { before, summary: s.summary, locked: s.resultLocked, text: s.resultText, closeBtn: Boolean(closeBtn),
      buttons: h.resultButtons().map((b) => b.label), afterKind: after.resultKind, afterPhase: after.phase,
      bottomLocked: s.bottomLocked, shell: s.shellClass.includes('is-result') };
  })()`);
  check('冷却结束后点「收工」进入最终结算：展示用时 / 得分 / 上鱼 / 图鉴，且同样先锁定冷却、连点不穿透',
    summaryOpen.before === 'summary' && summaryOpen.summary === true && summaryOpen.locked === true && summaryOpen.closeBtn === false
      && summaryOpen.buttons.join(',') === '继续钓鱼'
      && summaryOpen.text.includes('收工结算') && summaryOpen.text.includes('用时') && summaryOpen.text.includes('得分')
      && summaryOpen.text.includes('图鉴') && summaryOpen.text.includes('上鱼')
      && summaryOpen.afterKind === 'summary' && summaryOpen.afterPhase === 'result'
      && summaryOpen.bottomLocked === true && summaryOpen.shell === true,
    JSON.stringify({ ...summaryOpen, text: summaryOpen.text.slice(0, 80) }));

  const cdEarly = await js(`(() => { const h = ${HOOK}; h.tick(500, 20); const s = h.snapshot(); return { locked: s.resultLocked, left: s.resultCooldownLeft }; })()`);
  check('收工结算冷却按独立 600ms 重新计时（未满时仍锁定）', cdEarly.locked === true && cdEarly.left > 0, JSON.stringify(cdEarly));
  const summaryExit = await js(`(() => { const h = ${HOOK}; h.tick(200, 20); h.clickResult('again'); return h.snapshot(); })()`);
  check('收工结算冷却后点「继续钓鱼」回到 ready，本次用时/得分统计清零、底栏恢复',
    summaryExit.phase === 'ready' && summaryExit.resultOpen === false && summaryExit.bottomLocked === false
      && summaryExit.session.catches === 0 && summaryExit.session.score === 0 && summaryExit.session.elapsed < 1500,
    JSON.stringify(summaryExit.session));

  /* ---------------------- 各类渔获像素图互不重复 ---------------------- */
  const portraitVariety = await js(`(() => {
    const h = ${HOOK};
    const plan = [['rare', 'wave-damsel'], ['rare', 'glow-jelly'], ['legend', 'cobalt-marlin'], ['exotic', 'fatfish-ancestor'], ['junk', 'expired-token'], ['junk', 'lost-404']];
    const out = [];
    for (const [rarity, id] of plan) {
      if (h.snapshot().phase === 'result') { h.tick(700, 20); h.clickResult('again'); }
      if (!h.forceCatch(rarity, id)) { out.push({ id, error: 'forceCatch failed' }); continue; }
      for (let i = 0; i < 16 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.5); h.press(); }
      const cv = document.querySelector('[data-result] [data-portrait]');
      let sum = 0, painted = 0, colors = new Set();
      if (cv) { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] + d[i + 1] + d[i + 2] > 90) painted += 1;
          sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007;
          if ((i / 4) % 5 === 0) colors.add(((d[i] >> 5) << 6) | ((d[i + 1] >> 5) << 3) | (d[i + 2] >> 5));
        } }
      out.push({ id, has: Boolean(cv), painted, sum, colors: colors.size, label: cv?.getAttribute('aria-label') || '' });
    }
    return out;
  })()`);
  check('普通 / 稀有 / 传说 / 异变鱼与电子垃圾（过期 Token、404）各有不同像素渔获图：全部非空、无 emoji、画布互不重复',
    portraitVariety.length === 6 && portraitVariety.every((item) => item.has && item.painted > 300 && !item.error && /像素图/.test(item.label))
      && new Set(portraitVariety.map((item) => item.sum)).size === 6,
    JSON.stringify(portraitVariety.map((item) => `${item.id}:${item.painted}:${item.has}`)));

  const longNameFits = await js(`(() => {
    const h = ${HOOK};
    const info = document.querySelector('.mod-cf-result-info').getBoundingClientRect();
    const card = document.querySelector('.mod-cf-result-card').getBoundingClientRect();
    const stage = document.querySelector('.mod-cf-stage').getBoundingClientRect();
    const r = document.querySelector('[data-result]');
    const name = document.querySelector('.mod-cf-result-name');
    return { name: name.textContent, nameH: name.getBoundingClientRect().height, nameW: name.getBoundingClientRect().width,
      fitsCard: info.right <= card.right + 1, cardInStage: card.height <= stage.height + 1,
      scrollable: r.scrollHeight > r.clientHeight + 1 || card.height <= stage.height + 1,
      buttons: h.resultButtons().map((b) => b.label) };
  })()`);
  check('长名称渔获（如大肥鱼始祖）在弹窗内换行不溢出、卡片不遮挡按钮',
    longNameFits.name.length > 0 && longNameFits.fitsCard && longNameFits.cardInStage && longNameFits.buttons.includes('再来一竿') && longNameFits.buttons.includes('收工'),
    JSON.stringify(longNameFits));
  await js(`(() => { const h = ${HOOK}; h.tick(700, 20); h.clickResult('again'); return true; })()`);

  /* ---------------------- 红条满：自动脱钩（轻量失败） ---------------------- */

  await js(`(() => { const h = ${HOOK}; h.press(); h.tick(950, 16); h.release(); h.tick(600, 16); h.forceBite(); h.tick(30, 16); h.press(); return h.snapshot().phase; })()`);
  const beforeFail = await js(`${HOOK}.snapshot()`);
  await js(`(() => {
    const h = ${HOOK};
    for (let i = 0; i < 24 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.02); h.press(); }
    return h.snapshot().phase;
  })()`);
  const lost = await js(`${HOOK}.snapshot()`);
  check('红条拉满自动判定脱钩：轻量失败提示、不扣金币、记录清空、可再来一竿',
    beforeFail.phase === 'reeling' && lost.phase === 'result' && lost.resultKind === 'fail' && lost.resultOpen === true
      && lost.coins === beforeFail.coins && lost.tug === null && lost.resultText.includes('红条拉满')
      && lost.audio.plays.includes('tug-fail'),
    JSON.stringify({ kind: lost.resultKind, text: lost.resultText.slice(0, 60), coins: lost.coins }));

  await js(`(() => { const h = ${HOOK}; if (h.snapshot().phase === 'result') { h.tick(700, 20); h.press(); } return true; })()`);

  /* ---------------------- 提竿晚了 ---------------------- */
  await js(`(() => { const h = ${HOOK}; h.press(); h.tick(950, 16); h.release(); h.tick(600, 16); h.forceBite(); h.tick(30, 16); return h.snapshot().phase; })()`);
  const lateBiteWindow = await js(`(() => { const h = ${HOOK}; h.tick(2000, 30); return { phase: h.snapshot().phase, kind: h.snapshot().resultKind, text: h.snapshot().resultText }; })()`);
  check('咬钩后超过窗口不提竿：自动跑鱼提示（轻量失败）', lateBiteWindow.phase === 'result' && lateBiteWindow.kind === 'fail'
    && lateBiteWindow.text.includes('鱼溜了'), lateBiteWindow.text.slice(0, 60));
  await js(`(() => { const h = ${HOOK}; if (h.snapshot().phase === 'result') { h.tick(700, 20); h.press(); } return true; })()`);


  /* ---------------------- 六种滑块模式都实际可遇到（配置驱动） ---------------------- */
  const patternRun = await js(`(() => {
    const h = ${HOOK};
    const ids = ['wave-damsel', 'cobalt-marlin', 'servo-shark', 'neon-koi', 'glow-jelly', 'data-whale-calf'];
    const seen = [];
    for (const fishId of ids) {
      if (h.snapshot().phase === 'result') { h.tick(700, 20); h.press(); }
      h.press(); h.tick(950, 16); h.release(); h.tick(600, 16); h.forceBite(); h.tick(30, 16);
      h.forceCatch('common', fishId);
      const s = h.snapshot();
      const track = document.querySelector('[data-track]');
      seen.push({ id: fishId, pattern: s.pattern, fishPattern: s.catch?.pattern, trackPattern: track.dataset.pattern, zoneSpan: track.style.getPropertyValue('--cf-ok') });
      for (let i = 0; i < 24 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.01); h.press(); }
      h.tick(700, 20); h.press();
    }
    return seen;
  })()`);
  check('六种滑块模式（steady / speedup / step / reverse / blink / heavy）都能进到收线阶段，轨道与配置同步',
    patternRun.length === 6 && new Set(patternRun.map((item) => item.pattern)).size === 6
      && patternRun.every((item) => item.pattern === item.fishPattern && item.pattern === item.trackPattern && parseFloat(item.zoneSpan) > 0),
    JSON.stringify(patternRun.map((item) => `${item.pattern}:${item.zoneSpan}`)));

  /* ---------------------- 鱼竿浮层 / 购买 / 切换 / 手持联动 ---------------------- */
  await js(`(() => { ${HOOK}.setCoins(${won.coins}); return true; })()`);
  const beforeRows = await js(`${HOOK}.snapshot()`);
  await js(`(() => { document.querySelector('[data-action="rods"]').click(); return true; })()`);
  const sheet = await js(`(() => {
    const overlay = document.querySelector('[data-rodsheet]');
    const items = [...overlay.querySelectorAll('[data-rod]')].map((b) => ({ id: b.dataset.rod, active: b.classList.contains('is-active'), text: b.textContent.replace(/\\s+/g, ' ').trim(), h: b.getBoundingClientRect().height }));
    const close = overlay.querySelector('[data-close-rods]').getBoundingClientRect();
    return { hidden: !overlay.classList.contains('is-open'), items, close: { w: close.width, h: close.height }, paused: ${HOOK}.snapshot().paused };
  })()`);
  check('点「钓鱼竿」打开浮层：列出 4 档鱼竿、显示价格/解锁/使用中，打开时暂停钓鱼',
    sheet.hidden === false && sheet.items.length === 4 && sheet.items[0].active === true
      && sheet.items.map((i) => i.id).join(',') === 'pixel,neon,quantum,abyss'
      && sheet.items[0].text.includes('使用中') && sheet.items[1].text.includes('120')
      && sheet.items.every((i) => i.h >= 44) && sheet.close.w >= 40 && sheet.close.h >= 40 && sheet.paused === true,
    JSON.stringify(sheet.items.map((i) => i.text.slice(0, 28))));

  await js(`(() => { document.querySelector('[data-rod="abyss"]').click(); return true; })()`);
  const poor = await js(`${HOOK}.snapshot()`);
  check('金币不足时点深渊竿：提示还差多少，不扣款、不换竿', poor.rod === 'pixel' && poor.coins === beforeRows.coins
    && poor.hint.includes('金币不够'), poor.hint);

  await js(`(() => { ${HOOK}.setCoins(1500); document.querySelector('[data-rod="neon"]').click(); return true; })()`);
  const bought = await js(`${HOOK}.snapshot()`);
  check('买下霓虹竿：扣 120 金币、立即换上、浮层标记「使用中」、播放 upgrade、鱼线与手持同步',
    bought.rod === 'neon' && bought.coins === 1380 && bought.rodName === '霓虹竿'
      && bought.rodActive === 'neon' && bought.audio.plays.includes('upgrade') && bought.view.rodId === 'neon'
      && bought.view.rodLine === '#7dffe8',
    JSON.stringify({ rod: bought.rod, coins: bought.coins, line: bought.view.rodLine }));

  const rodSkins = await js(`(() => {
    const h = ${HOOK};
    const out = {};
    for (const rodId of ['pixel', 'neon', 'quantum', 'abyss']) {
      h.setCoins(99999);
      h.openRodSheet(true);
      document.querySelector('[data-rod="' + rodId + '"]').click();
      out[rodId] = { active: h.snapshot().rod, paint: h.snapshot().view.rodId, line: h.snapshot().view.rodLine, label: h.snapshot().rodName };
    }
    return out;
  })()`);
  check('切换四档鱼竿后手持外形与鱼线颜色立即同步（无需刷新）',
    rodSkins.pixel.paint === 'pixel' && rodSkins.pixel.line === '#dbe7f5'
      && rodSkins.neon.paint === 'neon' && rodSkins.neon.line === '#7dffe8'
      && rodSkins.quantum.paint === 'quantum' && rodSkins.quantum.line === '#c0b0ff'
      && rodSkins.abyss.paint === 'abyss' && rodSkins.abyss.line === '#ffd479'
      && rodSkins.abyss.label === '深渊竿',
    JSON.stringify(Object.fromEntries(Object.entries(rodSkins).map(([k, v]) => [k, v.line]))));

  const canvasHash = await js(`(() => {
    const cv = document.querySelector('.mod-cf-canvas');
    const ctx = cv.getContext('2d');
    const d = ctx.getImageData(80, 70, 70, 70).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; return sum;
  })()`);
  await js(`(() => { const h = ${HOOK}; h.openRodSheet(true); document.querySelector('[data-rod="pixel"]').click(); h.tick(80, 16); return true; })()`);
  const canvasHash2 = await js(`(() => {
    const cv = document.querySelector('.mod-cf-canvas');
    const ctx = cv.getContext('2d');
    const d = ctx.getImageData(80, 70, 70, 70).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; return sum;
  })()`);
  check('画布手持鱼竿区域随鱼竿切换实际重绘（像素哈希变化）', canvasHash !== canvasHash2, `${canvasHash} → ${canvasHash2}`);
  await js(`(() => { ${HOOK}.openRodSheet(false); return true; })()`);
  const closedSheet = await js(`({ hidden: document.querySelector('[data-rodsheet]').classList.contains('is-open'), paused: ${HOOK}.snapshot().paused })`);
  check('关闭鱼竿浮层后恢复游戏（不再暂停）', closedSheet.hidden === false && closedSheet.paused === false);
  await js(`(() => { ${HOOK}.setCoins(${won.coins}); return true; })()`);

  /* ---------------------- 抛竿期间禁止换竿 ---------------------- */
  const rodLock = await js(`(() => {
    const h = ${HOOK};
    h.setCoins(99999);
    const before = { rod: h.snapshot().rod, coins: h.snapshot().coins };
    h.press(); h.tick(500, 16); h.release();
    const flight = h.snapshot().phase;
    document.querySelector('[data-action="rods"]').click();
    const openFlight = h.snapshot().overlays.rods;
    document.querySelector('[data-rod="neon"]').click();
    const s1 = h.snapshot();
    const msg1 = document.querySelector('[data-rodmsg]');
    const lockedFlight = {
      phase: s1.phase, open: s1.overlays.rods, rod: s1.rod, active: s1.rodActive, coins: s1.coins,
      msg: msg1.textContent.trim(), msgHidden: msg1.hidden, msgVisible: msg1.getBoundingClientRect().height > 0,
      hint: s1.hint, paused: s1.paused, audioMiss: s1.audio.plays.includes('miss')
    };
    h.openRodSheet(false);
    h.tick(600, 16);
    const waiting = h.snapshot().phase;
    document.querySelector('[data-action="rods"]').click();
    document.querySelector('[data-rod="abyss"]').click();
    const s2 = h.snapshot();
    const msg2 = document.querySelector('[data-rodmsg]');
    const lockedWaiting = { phase: s2.phase, open: s2.overlays.rods, rod: s2.rod, coins: s2.coins, msg: msg2.textContent.trim(), msgHidden: msg2.hidden };
    h.openRodSheet(false);
    const reopenedMsgHidden = (() => { document.querySelector('[data-action="rods"]').click(); const hidden = document.querySelector('[data-rodmsg]').hidden; h.openRodSheet(false); return hidden; })();
    h.tick(12000, 50);
    if (h.snapshot().phase === 'result') { h.tick(900, 20); h.press(); }
    const ended = h.snapshot().phase;
    h.setCoins(before.coins);
    return { before, flight, openFlight, lockedFlight, waiting, lockedWaiting, reopenedMsgHidden, ended };
  })()`);
  check('抛竿飞行 / 等口期间可打开鱼竿面板但不能切换或购买：钓竿与金币不变、浮层保持打开并提示「先收线别急着换钓竿。」，关闭重开提示清除',
    ['casting', 'waiting'].includes(rodLock.flight) && rodLock.openFlight === true
      && rodLock.lockedFlight.open === true && rodLock.lockedFlight.rod === rodLock.before.rod
      && rodLock.lockedFlight.active === rodLock.before.rod && rodLock.lockedFlight.coins === rodLock.before.coins
      && rodLock.lockedFlight.msg === '先收线别急着换钓竿。' && rodLock.lockedFlight.msgHidden === false
      && rodLock.lockedFlight.msgVisible === true && rodLock.lockedFlight.hint === '先收线别急着换钓竿。'
      && rodLock.lockedFlight.paused === true && rodLock.lockedFlight.audioMiss === true
      && rodLock.waiting === 'waiting' && rodLock.lockedWaiting.open === true
      && rodLock.lockedWaiting.rod === rodLock.before.rod && rodLock.lockedWaiting.coins === rodLock.before.coins
      && rodLock.lockedWaiting.msg === '先收线别急着换钓竿。' && rodLock.lockedWaiting.msgHidden === false
      && rodLock.reopenedMsgHidden === true && rodLock.ended === 'ready',
    JSON.stringify(rodLock));

  /* ---------------------- 图鉴浮层 ---------------------- */
  const dexBtn = await js(`document.querySelector('[data-dexcount]').textContent`);
  await js(`(() => { document.querySelector('[data-action="codex"]').click(); return true; })()`);
  const dex = await js(`(() => {
    const sheetEl = document.querySelector('[data-sheet]');
    const fishItems = [...sheetEl.querySelectorAll('.mod-cf-dexitem')];
    const unknown = fishItems.filter((i) => i.classList.contains('is-unknown')).length;
    const tabButtons = [...sheetEl.querySelectorAll('[data-tab]')].map((b) => ({ tab: b.dataset.tab, text: b.textContent.trim(), h: b.getBoundingClientRect().height }));
    sheetEl.querySelector('[data-tab="junk"]').click();
    const junkItems = [...sheetEl.querySelectorAll('.mod-cf-dexitem')];
    return { hidden: !sheetEl.classList.contains('is-open'), fishCount: fishItems.length, unknown, tabButtons, junkCount: junkItems.length };
  })()`);
  check('点「图鉴」打开浮层：鱼 24 格 + 电子垃圾 12 格独立页签，未收录显示 ???',
    dex.hidden === false && dex.fishCount === 24 && dex.junkCount === 12 && dex.unknown > 0
      && dex.tabButtons.length === 2 && dex.tabButtons.every((b) => b.h >= 40) && dexBtn.endsWith('/36'),
    JSON.stringify({ fish: dex.fishCount, junk: dex.junkCount, unknown: dex.unknown, label: dexBtn }));
  await js(`(() => { document.querySelector('[data-close-sheet]').click(); return true; })()`);
  const closeDex = await js(`({ hidden: document.querySelector('[data-sheet]').classList.contains('is-open'), paused: ${HOOK}.snapshot().paused })`);
  check('图鉴浮层可关闭并恢复游戏', closeDex.hidden === false && closeDex.paused === false);


  /* =====================================================================
     二·六、图鉴浮层：层级 / 遮罩 / 闪屏 / 滚动穿透 / 手势隔离
     ===================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await waitFor(`Boolean(${HOOK})`, 8000);
  await sleep(120);

  // 关闭状态：不用 display:none 切换，靠 visibility / opacity / pointer-events（等退场过渡结束后再看）
  await sleep(260);
  const closedOverlay = await js(`(() => {
    const el = document.querySelector('[data-sheet]');
    const cs = getComputedStyle(el);
    return { parent: el.parentElement === document.body, display: cs.display, vis: cs.visibility, op: parseFloat(cs.opacity), pe: cs.pointerEvents, open: el.classList.contains('is-open'), locked: document.documentElement.classList.contains('mod-cf-modal-open') };
  })()`);
  check('图鉴浮层挂在 body 顶层、关闭态用 visibility/opacity/pointer-events 隐藏（不切换 display，不会有空窗闪屏）',
    closedOverlay.parent === true && closedOverlay.display === 'flex' && closedOverlay.vis === 'hidden' && closedOverlay.op === 0 && closedOverlay.pe === 'none'
      && closedOverlay.open === false && closedOverlay.locked === false,
    JSON.stringify(closedOverlay));

  // 先把页面滚到中间，打开图鉴
  await js(`(() => { window.scrollTo(0, 96); ${HOOK}.openCodex(true); return true; })()`);
  await sleep(320);
  const layer = await js(`(() => {
    const sheetEl = document.querySelector('[data-sheet]');
    const mask = sheetEl.querySelector('[data-mask]');
    const drawer = sheetEl.querySelector('.mod-cf-drawer');
    const h = ${HOOK};
    const s = h.snapshot();
    const r = sheetEl.getBoundingClientRect();
    const mr = mask.getBoundingClientRect();
    const shell = document.querySelector('.mod-cf');
    const fab = document.querySelector('.cmd-fab, .appearance-fab, .edge-rail');
    const footer = document.querySelector('footer');
    const z = Number(getComputedStyle(sheetEl).zIndex);
    const zOf = (el) => (el ? Number(getComputedStyle(el).zIndex) || 0 : 0);
    const pts = [[2, 2], [innerWidth - 3, 2], [innerWidth / 2, 8], [3, innerHeight / 2], [innerWidth - 4, innerHeight - 4]];
    const hits = pts.map(([x, y]) => { const el = document.elementFromPoint(x, y); return Boolean(el && el.closest('[data-sheet]')); });
    const dcs = getComputedStyle(drawer);
    return {
      parentIsBody: sheetEl.parentElement === document.body,
      maskCovers: Math.abs(mr.width - innerWidth) <= 1 && Math.abs(mr.height - innerHeight) <= 1 && mr.top <= 0.5 && mr.left <= 0.5,
      overlayCovers: Math.abs(r.width - innerWidth) <= 1 && Math.abs(r.height - innerHeight) <= 1,
      hits, z, fabZ: zOf(fab), footerZ: zOf(footer), shellZ: zOf(shell),
      open: sheetEl.classList.contains('is-open'), vis: getComputedStyle(sheetEl).visibility,
      drawerBgImage: dcs.backgroundImage, drawerBgColor: dcs.backgroundColor, drawerOpacity: dcs.opacity,
      maskBg: getComputedStyle(mask).backgroundColor, maskZ: zOf(mask), drawerZ: zOf(drawer),
      drawerDisplay: dcs.display, drawerFlexDir: dcs.flexDirection, drawerOverflow: dcs.overflow,
      paused: s.paused, scrollLocked: s.scrollLocked, htmlOverflow: getComputedStyle(document.documentElement).overflow,
      bgInert: Boolean(shell.inert || shell.closest('[inert]')), bgAria: shell.closest('[aria-hidden="true"]') !== null,
      bgPE: getComputedStyle(shell).pointerEvents,
      fabLocked: fab ? Boolean(fab.inert || fab.closest('[inert]')) : true,
      footerLocked: footer ? Boolean(footer.inert || footer.closest('[inert]')) : true,
      title: drawer.querySelector('.mod-cf-drawer-title')?.textContent.replace(/\\s+/g, ' ').trim(),
      scrollY: Math.round(window.scrollY)
    };
  })()`);
  const alphaOf = (rgb) => { const m = /rgba?\(([^)]+)\)/.exec(rgb || ''); if (!m) return 1; const p = m[1].split(',').map(Number); return p.length > 3 ? p[3] : 1; };
  check('图鉴打开：独立遮罩层覆盖全屏且层级压过主舞台 / 底栏 / 页脚 / 右侧悬浮件，四角命中测试全落在浮层内',
    layer.parentIsBody && layer.maskCovers && layer.overlayCovers && layer.hits.every(Boolean)
      && layer.open && layer.vis === 'visible' && layer.z >= 8000 && layer.z > layer.fabZ && layer.z > layer.footerZ && layer.z > layer.shellZ
      && layer.maskZ < layer.drawerZ,
    JSON.stringify({ hits: layer.hits, z: layer.z, fabZ: layer.fabZ, footerZ: layer.footerZ, maskCovers: layer.maskCovers, overlayCovers: layer.overlayCovers }));
  check('图鉴面板为不透明深色实底渐变（遮罩 alpha ≥ 0.85）、面板不透明不露底层文字',
    alphaOf(layer.maskBg) >= 0.85 && /rgb\(\s*(1[0-9]|[1-9]),/.test(layer.drawerBgImage) && !/rgba\([^)]*0\.[0-8]\d*\)/.test(layer.drawerBgImage)
      && layer.drawerOpacity === '1' && layer.drawerDisplay === 'flex' && layer.drawerFlexDir === 'column' && layer.drawerOverflow === 'hidden',
    JSON.stringify({ maskBg: layer.maskBg, drawerBg: layer.drawerBgImage.slice(0, 90), flex: layer.drawerFlexDir }));
  check('图鉴打开：游戏保持暂停、底层页面锁滚动（html overflow hidden）、主壳 / 页脚 / 悬浮件 inert + aria-hidden + pointer-events:none',
    layer.paused === true && layer.scrollLocked === true && layer.htmlOverflow === 'hidden'
      && layer.bgInert === true && layer.bgAria === true && layer.bgPE === 'none'
      && layer.fabLocked === true && layer.footerLocked === true,
    JSON.stringify({ paused: layer.paused, locked: layer.scrollLocked, htmlOverflow: layer.htmlOverflow, inert: layer.bgInert, pe: layer.bgPE, fab: layer.fabLocked, footer: layer.footerLocked, scrollY: layer.scrollY }));
  check('图鉴面板标题与进度清晰（图鉴 N/36），面板采用固定头 + 内部滚动结构',
    /^图鉴 \d+\/36$/.test(layer.title || ''), layer.title);

  // 结构：列表是独立滚动容器，overscroll contain，标题栏不参与滚动
  const sc = await js(`(() => {
    const dex = document.querySelector('[data-sheet] [data-dex]');
    const drawer = document.querySelector('[data-sheet] .mod-cf-drawer');
    const head = document.querySelector('[data-sheet] .mod-cf-drawer-head');
    const tabs = document.querySelector('[data-sheet] .mod-cf-tabs');
    const cs = getComputedStyle(dex);
    const ds = getComputedStyle(drawer);
    return {
      overflowY: cs.overflowY, overscroll: cs.overscrollBehavior, touchAction: cs.touchAction, maxH: cs.maxHeight,
      scrollable: dex.scrollHeight > dex.clientHeight + 4, flexGrow: cs.flexGrow || cs.flex,
      drawerMaxH: ds.maxHeight, headFlex: getComputedStyle(head).flexGrow, tabsFlex: getComputedStyle(tabs).flexGrow,
      headH: Math.round(head.getBoundingClientRect().height), tabsH: Math.round(tabs.getBoundingClientRect().height),
      closeH: Math.round(document.querySelector('[data-sheet] [data-close-sheet]').getBoundingClientRect().height),
      drawerRect: (() => { const r = drawer.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }; })(),
      vh: window.innerHeight
    };
  })()`);
  check('图鉴列表为独立滚动容器（overflow-y:auto + overscroll-behavior:contain + touch-action:pan-y）、最大高度受视口约束、标题 / 页签固定不滚动',
    sc.overflowY === 'auto' && sc.overscroll === 'contain' && sc.touchAction === 'pan-y' && sc.maxH === 'none'
      && sc.scrollable === true && sc.headFlex === '0' && sc.tabsFlex === '0'
      && sc.closeH >= 44 && sc.drawerRect.top >= 0 && sc.drawerRect.bottom <= sc.vh + 1
      && parseFloat(sc.drawerMaxH) <= sc.vh && parseFloat(sc.drawerMaxH) >= 300,
    JSON.stringify(sc));

  // 真实触摸上滑：只滚图鉴列表，页面滚动位置不变，底层不触发抛竿 / 收线
  const beforeSwipe = await js(`(() => {
    const dex = document.querySelector('[data-sheet] [data-dex]');
    const r = dex.getBoundingClientRect();
    const s = ${HOOK}.snapshot();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height * 0.72), y2: Math.round(r.top + r.height * 0.22),
      top: dex.scrollTop, pageY: window.scrollY, phase: s.phase, stageTop: Math.round(document.querySelector('.mod-cf-stage').getBoundingClientRect().top), hint: s.hint };
  })()`);
  await t.touch('touchStart', [{ x: beforeSwipe.x, y: beforeSwipe.y }]);
  for (let i = 1; i <= 8; i += 1) {
    await t.touch('touchMove', [{ x: beforeSwipe.x, y: Math.round(beforeSwipe.y + (beforeSwipe.y2 - beforeSwipe.y) * i / 8) }]);
    await sleep(16);
  }
  await t.touch('touchEnd', []);
  await sleep(260);
  const afterSwipe = await js(`(() => {
    const dex = document.querySelector('[data-sheet] [data-dex]');
    const s = ${HOOK}.snapshot();
    return { top: Math.round(dex.scrollTop), pageY: Math.round(window.scrollY), phase: s.phase, hint: s.hint, paused: s.paused,
      overlayOpen: document.querySelector('[data-sheet]').classList.contains('is-open'), headTop: Math.round(document.querySelector('[data-sheet] .mod-cf-drawer-head').getBoundingClientRect().top) };
  })()`);
  check('手机真实触摸上滑图鉴列表：只滚动图鉴列表，底层页面滚动位置不动、不触发抛竿 / 收线、面板保持打开',
    afterSwipe.top > beforeSwipe.top + 40 && afterSwipe.pageY === beforeSwipe.pageY
      && afterSwipe.phase === beforeSwipe.phase && afterSwipe.paused === true && afterSwipe.overlayOpen === true
      && afterSwipe.hint === beforeSwipe.hint,
    JSON.stringify({ before: beforeSwipe.top, after: afterSwipe.top, pageY: [beforeSwipe.pageY, afterSwipe.pageY], phase: [beforeSwipe.phase, afterSwipe.phase] }));
  check('滚动图鉴列表时标题栏 / 页签固定在面板顶部不随列表移动',
    Math.abs(afterSwipe.headTop - sc.drawerRect.top) <= 16, JSON.stringify({ headTop: afterSwipe.headTop, drawerTop: sc.drawerRect.top }));

  // 滑到图鉴底部后继续上滑：不带动底层页面
  const atBottom = await js(`(() => {
    const dex = document.querySelector('[data-sheet] [data-dex]');
    dex.scrollTop = dex.scrollHeight;
    const r = dex.getBoundingClientRect();
    return { top: Math.round(dex.scrollTop), max: Math.round(dex.scrollHeight - dex.clientHeight), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height * 0.7), y2: Math.round(r.top + r.height * 0.25), pageY: window.scrollY };
  })()`);
  await t.touch('touchStart', [{ x: atBottom.x, y: atBottom.y }]);
  for (let i = 1; i <= 8; i += 1) {
    await t.touch('touchMove', [{ x: atBottom.x, y: Math.round(atBottom.y + (atBottom.y2 - atBottom.y) * i / 8) }]);
    await sleep(16);
  }
  await t.touch('touchEnd', []);
  await sleep(240);
  const afterBottom = await js(`(() => ({ pageY: Math.round(window.scrollY), top: Math.round(document.querySelector('[data-sheet] [data-dex]').scrollTop), open: document.querySelector('[data-sheet]').classList.contains('is-open'), phase: ${HOOK}.snapshot().phase }))()`);
  check('图鉴滑到底后继续上滑：滚动链不透传，底层页面位置不变、浮层不关闭',
    afterBottom.pageY === atBottom.pageY && afterBottom.top >= atBottom.max - 2 && afterBottom.open === true && afterBottom.phase === 'ready',
    JSON.stringify({ pageY: [atBottom.pageY, afterBottom.pageY], top: [atBottom.top, atBottom.max] }));

  // 遮罩 / 空白区域 / 面板点击不关闭；拖动列表不误触点击；标签可正常点
  const interactions = await js(`(() => {
    const sheetEl = document.querySelector('[data-sheet]');
    const drawer = sheetEl.querySelector('.mod-cf-drawer');
    const h = ${HOOK};
    // 面板空白处 & 卡片空白处点击：不关闭
    drawer.click();
    sheetEl.querySelector('.mod-cf-dexitem').click();
    const afterBlank = { open: sheetEl.classList.contains('is-open'), kind: h.snapshot().overlays.codex };
    // 拖动列表（位移 > 8px）后合成的 click 不应切换页签
    const tabJunk = sheetEl.querySelector('[data-tab="junk"]');
    const tabFish = sheetEl.querySelector('[data-tab="fish"]');
    tabFish.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 11, clientX: 120, clientY: 200 }));
    tabFish.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 11, clientX: 120, clientY: 244 }));
    tabFish.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 11, clientX: 120, clientY: 244 }));
    tabJunk.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    const afterDrag = { selected: sheetEl.querySelector('[data-tab][aria-selected="true"]').dataset.tab, items: sheetEl.querySelectorAll('.mod-cf-dexitem').length };
    // 正常点页签：可切换
    tabJunk.click();
    const afterTap = { selected: sheetEl.querySelector('[data-tab][aria-selected="true"]').dataset.tab, items: sheetEl.querySelectorAll('.mod-cf-dexitem').length };
    return { afterBlank, afterDrag, afterTap };
  })()`);
  check('点击遮罩以外的面板空白 / 卡片空白不会关闭图鉴；拖动列表（位移 >8px）不会误触切换页签；正常点击页签可切换 12 格电子垃圾',
    interactions.afterBlank.open === true && interactions.afterBlank.kind === true
      && interactions.afterDrag.selected === 'fish' && interactions.afterDrag.items === 24
      && interactions.afterTap.selected === 'junk' && interactions.afterTap.items === 12,
    JSON.stringify(interactions));

  // 点遮罩关闭：恢复底层滚动 / inert / 交互 / 游戏
  const closeByMask = await js(`(() => {
    const sheetEl = document.querySelector('[data-sheet]');
    const shell = document.querySelector('.mod-cf');
    sheetEl.querySelector('[data-mask]').click();
    return { open: sheetEl.classList.contains('is-open'), classes: sheetEl.className,
      locked: document.documentElement.classList.contains('mod-cf-modal-open'), htmlOverflow: getComputedStyle(document.documentElement).overflow,
      inert: Boolean(shell.inert), aria: shell.getAttribute('aria-hidden'), pe: shell.style.pointerEvents,
      paused: ${HOOK}.snapshot().paused, overlays: ${HOOK}.snapshot().overlays, bottomDisabled: [...document.querySelectorAll('.mod-cf-bottom button')].some((b) => b.disabled),
      scrollY: Math.round(window.scrollY), phase: ${HOOK}.snapshot().phase };
  })()`);
  check('点击遮罩可关闭图鉴：恢复底层滚动与交互（inert / aria-hidden / pointer-events 全部还原）、游戏从暂停恢复、页面滚动位置不跳动',
    closeByMask.open === false && closeByMask.locked === false && closeByMask.htmlOverflow !== 'hidden'
      && closeByMask.inert === false && closeByMask.aria === null && closeByMask.pe === ''
      && closeByMask.paused === false && closeByMask.overlays.codex === false && closeByMask.bottomDisabled === false
      && closeByMask.scrollY === layer.scrollY && closeByMask.phase === 'ready',
    JSON.stringify({ ...closeByMask, classes: undefined }));
  const scrollBefore = await js(`(() => { const before = Math.round(window.scrollY); window.scrollTo(0, before + 80); return before; })()`);
  await sleep(320);
  const scrollAfter = await js(`Math.round(window.scrollY)`);
  check('关闭图鉴后底层页面可以正常滚动', scrollAfter > scrollBefore && scrollBefore === layer.scrollY, JSON.stringify({ scrollBefore, scrollAfter, layerScroll: layer.scrollY }));

  // 右上角 X 与 Esc 关闭；重复开关无残留
  const closeByX = await js(`(() => {
    const h = ${HOOK};
    h.openCodex(true);
    document.querySelector('[data-close-sheet]').click();
    h.openCodex(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return { open: document.querySelector('[data-sheet]').classList.contains('is-open'), paused: h.snapshot().paused, locked: document.documentElement.classList.contains('mod-cf-modal-open') };
  })()`);
  check('右上角 ✕ 与 Esc 都能关闭图鉴并恢复游戏 / 解锁页面', closeByX.open === false && closeByX.paused === false && closeByX.locked === false, JSON.stringify(closeByX));

  const toggleLoop = await js(`(() => {
    const h = ${HOOK};
    let ok = true;
    for (let i = 0; i < 6; i += 1) {
      h.openCodex(true);
      if (!document.querySelector('[data-sheet]').classList.contains('is-open')) ok = false;
      h.openCodex(false);
      if (document.querySelector('[data-sheet]').classList.contains('is-open')) ok = false;
      if (document.documentElement.classList.contains('mod-cf-modal-open')) ok = false;
    }
    // 鱼竿浮层也走同一套机制：打开时锁底层，关掉后恢复
    h.openRodSheet(true);
    const rodOpen = { locked: h.snapshot().scrollLocked, open: h.snapshot().overlays.rods, paused: h.snapshot().paused };
    document.querySelector('[data-close-rods]').click();
    const rodClosed = { locked: h.snapshot().scrollLocked, open: h.snapshot().overlays.rods, paused: h.snapshot().paused, inert: Boolean(document.querySelector('.mod-cf').inert) };
    return { ok, rodOpen, rodClosed };
  })()`);
  check('反复开关图鉴 6 次无残留（每次关闭后滚动锁 / 暂停都复原）；鱼竿浮层共用同一套遮罩与锁定机制',
    toggleLoop.ok === true && toggleLoop.rodOpen.locked === true && toggleLoop.rodOpen.open === true && toggleLoop.rodOpen.paused === true
      && toggleLoop.rodClosed.locked === false && toggleLoop.rodClosed.open === false && toggleLoop.rodClosed.paused === false && toggleLoop.rodClosed.inert === false,
    JSON.stringify(toggleLoop));

  // 图鉴视觉：已解锁 / 未解锁卡片整齐、在面板内不被页脚 / 悬浮件压住；滚动到底最后一张卡完整可见
  const dexLayout = await js(`(() => {
    const h = ${HOOK};
    const sheetEl = document.querySelector('[data-sheet]');
    h.openCodex(true, 'junk');
    return new Promise((resolve) => setTimeout(() => {
    const drawer = sheetEl.querySelector('.mod-cf-drawer');
    const dex = sheetEl.querySelector('[data-dex]');
    const items = [...sheetEl.querySelectorAll('.mod-cf-dexitem')];
    const dr = drawer.getBoundingClientRect();
    const head = sheetEl.querySelector('.mod-cf-drawer-head');
    const titleOverlap = items.length > 0 && items[0].getBoundingClientRect().top < head.getBoundingClientRect().bottom - 1;
    dex.scrollTop = dex.scrollHeight;
    const last = items[items.length - 1].getBoundingClientRect();
    const tabs = [...sheetEl.querySelectorAll('[data-tab]')].map((b) => b.getBoundingClientRect());
    const cs = items.map((it) => getComputedStyle(it));
    const overflowX = items.some((it) => { const r = it.getBoundingClientRect(); return r.left < dr.left - 1 || r.right > dr.right + 1; });
    const footer = document.querySelector('footer');
    const lastCardCovered = footer ? document.elementFromPoint(Math.round(last.left + last.width / 2), Math.round(last.top + last.height / 2))?.closest('footer') !== null : false;
    const flow = getComputedStyle(dex).gridTemplateColumns.split(' ').length;
    const heights = [...new Set(items.map((it) => Math.round(it.getBoundingClientRect().height * 10) / 10))];
    const hasArt = items.every((it) => Boolean(it.querySelector('.mod-cf-dexart-canvas')));
    const hasPatternSlot = items.every((it) => Boolean(it.querySelector('.mod-cf-dexpattern')));
    const res = {
      count: items.length, cols: flow, heights, hasArt, hasPatternSlot,
      lastVisible: last.bottom <= dr.bottom + 1 && last.top >= dr.top + 40 && last.bottom <= window.innerHeight + 1,
      overflowX, lastCardCovered, titleOverlap,
      radii: new Set(cs.map((c) => c.borderRadius)).size,
      unknownStyle: getComputedStyle(items.find((it) => it.classList.contains('is-unknown'))).borderStyle,
      tabH: tabs.map((r) => Math.round(r.height))
    };
    h.openCodex(false);
    resolve(res);
    }, 320));
  })()`);
  check('图鉴卡片排版整齐：两列固定等高卡片、每张都有像素图框与标签槽、无横向溢出、滚到底最后一张完整可见且不被页脚 / 悬浮件压住、标题不挡内容',
    dexLayout.count === 12 && dexLayout.cols === 2 && dexLayout.heights.length === 1 && Number.isFinite(dexLayout.heights[0])
      && dexLayout.hasArt === true && dexLayout.hasPatternSlot === true
      && dexLayout.lastVisible === true && dexLayout.overflowX === false
      && dexLayout.lastCardCovered === false && dexLayout.titleOverlap === false && dexLayout.radii === 1
      && dexLayout.unknownStyle === 'dashed' && dexLayout.tabH.every((h) => h >= 40),
    JSON.stringify(dexLayout));

  /* ---------------------- 钓点切换（弹框选择） ---------------------- */
  await js(`(() => { ${HOOK}.setLevel(1); document.querySelector('[data-spot-cycle]').click(); return true; })()`);
  const lockedSpot = await js(`(() => {
    const h = ${HOOK};
    const overlay = document.querySelector('[data-spotsheet]');
    const items = [...overlay.querySelectorAll('[data-spot]')].map((b) => ({ id: b.dataset.spot, text: b.textContent.replace(/\s+/g, ' ').trim(), locked: b.classList.contains('is-locked'), active: b.classList.contains('is-active'), disabled: b.getAttribute('aria-disabled') }));
    const opened = { overlayOpen: overlay.classList.contains('is-open'), paused: h.snapshot().paused, locked: h.snapshot().scrollLocked, overlays: h.snapshot().overlays, items };
    document.querySelector('[data-spot="reef"]').click();
    return { ...opened, after: h.snapshot(), stillOpen: overlay.classList.contains('is-open'), msg: document.querySelector('[data-spotmsg]').hidden ? '' : document.querySelector('[data-spotmsg]').textContent };
  })()`);
  check('Lv.1 点钓点按钮打开选择弹框：列出三处钓点/水深/锁定状态，点锁定项提示需要等级且不切换、不关闭',
    lockedSpot.overlayOpen === true && lockedSpot.paused === true && lockedSpot.locked === true && lockedSpot.overlays.spots === true
      && lockedSpot.items.length === 3
      && lockedSpot.items.map((i) => i.id).join(',') === 'harbor,reef,abyss'
      && lockedSpot.items[0].active === true && lockedSpot.items[0].text.includes('霓虹港湾') && lockedSpot.items[0].text.includes('浅水') && lockedSpot.items[0].text.includes('使用中')
      && lockedSpot.items[1].locked === true && lockedSpot.items[1].disabled === 'true' && lockedSpot.items[1].text.includes('中水') && lockedSpot.items[1].text.includes('LV.3')
      && lockedSpot.items[2].locked === true && lockedSpot.items[2].text.includes('深水')
      && lockedSpot.after.spot === 'harbor' && lockedSpot.after.hint.includes('需要 Lv.3') && lockedSpot.stillOpen === true && lockedSpot.msg.includes('需要 Lv.3'),
    JSON.stringify({ items: lockedSpot.items, hint: lockedSpot.after.hint, msg: lockedSpot.msg }));
  await js(`(() => { document.querySelector('[data-close-spots]').click(); return true; })()`);
  const closedSpots = await js(`(() => { const h = ${HOOK}.snapshot(); return { open: h.overlays.spots, paused: h.paused, locked: h.scrollLocked, phase: h.phase }; })()`);
  check('关闭钓点弹框恢复滚动 / 暂停 / 焦点锁，不触发抛竿',
    closedSpots.open === false && closedSpots.paused === false && closedSpots.locked === false && closedSpots.phase === 'ready',
    JSON.stringify(closedSpots));
  await js(`(() => { const h = ${HOOK}; h.setLevel(3); document.querySelector('[data-spot-cycle]').click(); document.querySelector('[data-spot="reef"]').click(); return true; })()`);
  const switched = await js(`${HOOK}.snapshot()`);
  check('达到等级后在弹框选中数据暗礁：立即应用并自动关闭，提示同步',
    switched.spot === 'reef' && switched.hint.includes('数据暗礁') && switched.overlays.spots === false
      && switched.phase === 'ready' && switched.paused === false && switched.scrollLocked === false,
    switched.hint);
  const switchedDom = await js(`({ open: document.querySelector('[data-spotsheet]').classList.contains('is-open'), depth: document.querySelector('[data-spotdepth]').textContent, name: document.querySelector('[data-spotname]').textContent })`);
  check('选择后顶部 HUD 钓点名称与水深更新为 数据暗礁 / 中水', switchedDom.open === false && switchedDom.name === '数据暗礁' && switchedDom.depth === '中水', JSON.stringify(switchedDom));
  await js(`(() => { const h = ${HOOK}; h.setLevel(6); document.querySelector('[data-spot-cycle]').click(); document.querySelector('[data-spot="abyss"]').click(); return true; })()`);
  const abyssSpot = await js(`${HOOK}.snapshot()`);
  check('Lv.6 在弹框可切到深渊核心', abyssSpot.spot === 'abyss' && abyssSpot.overlays.spots === false);
  await js(`(() => { ${HOOK}.setSpot('harbor'); return true; })()`);

  /* ---------------------- 音效 / 震动开关 ---------------------- */
  await js(`(() => { document.querySelector('[data-sound]').click(); document.querySelector('[data-shake]').click(); return true; })()`);
  const toggled = await js(`(() => ({ s: ${HOOK}.snapshot(), pressed: [document.querySelector('[data-sound]').getAttribute('aria-pressed'), document.querySelector('[data-shake]').getAttribute('aria-pressed')], stored: JSON.parse(localStorage.getItem('mod-cyber-fishing-records-v1')) }))()`);
  check('音效 / 震动开关可关闭并立即写入存档', toggled.s.soundOn === false && toggled.s.shakeOn === false
    && toggled.pressed.join(',') === 'false,false' && toggled.stored.soundOn === false && toggled.stored.shakeOn === false,
    JSON.stringify(toggled.pressed));
  await js(`(() => { document.querySelector('[data-sound]').click(); document.querySelector('[data-shake]').click(); return true; })()`);

  /* ---------------------- 失焦自动暂停 / 回来恢复 ---------------------- */
  await js(`(() => { const h = ${HOOK}; h.press(); h.tick(950, 16); h.release(); h.tick(500, 16); h.forceBite(); h.tick(30, 16); h.press(); return h.snapshot().phase; })()`);
  const blurPause = await js(`(() => {
    window.dispatchEvent(new Event('blur'));
    const s = ${HOOK}.snapshot();
    return { paused: s.paused, overlay: document.querySelector('[data-paused]').hidden === false, phase: s.phase };
  })()`);
  await js(`window.dispatchEvent(new Event('focus'))`);
  const focusResume = await js(`(() => { const s = ${HOOK}.snapshot(); return { paused: s.paused, overlay: document.querySelector('[data-paused]').hidden === false, phase: s.phase, tugVisible: s.tugVisible }; })()`);
  check('失焦自动暂停（显示暂停罩、保持当前收线阶段），回来恢复', blurPause.paused === true && blurPause.overlay === true
    && focusResume.paused === false && focusResume.overlay === false && focusResume.phase === 'reeling' && focusResume.tugVisible === true,
    JSON.stringify({ blurPause, focusResume }));

  await js(`(() => { const h = ${HOOK}; for (let i = 0; i < 24 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.01); h.press(); } h.tick(700, 20); h.press(); return true; })()`);

  /* ---------------------- 音效节点不泄漏 ---------------------- */
  const voices = await js(`(() => { const h = ${HOOK}; h.tick(600, 16); return h.snapshot().audio; })()`);
  check('合成音效不会泄漏 voice（上限 12，播放结束后释放）', voices.voices >= 0 && voices.voices <= 12, JSON.stringify(voices));

  /* ---------------------- 减弱动效 ---------------------- */
  await t.setReducedMotion(true);
  await t.goto('games', 260);
  await t.goto('game/cyber-fishing', 420);
  await waitFor(`Boolean(${HOOK})`, 8000);
  const reducedState = await js(`(() => { const h = ${HOOK}; h.tick(64, 16); return h.snapshot().view; })()`);
  check('减弱动效：舞台按 reduced 降级（不震不闪、粒子减量）', reducedState.reduced === true && reducedState.shakeX === 0 && reducedState.shakeY === 0,
    JSON.stringify(reducedState).slice(0, 120));
  const reducedPose = await js(`(() => {
    const h = ${HOOK};
    h.press(); h.tick(300, 16);
    const charging = h.snapshot();
    h.release(); h.tick(80, 16);
    const casting = h.snapshot();
    return { idle: ${JSON.stringify(reducedState)}, charge: charging.view, phaseCharge: charging.phase, cast: casting.view, phaseCast: casting.phase };
  })()`);
  check('减弱动效：跳过大幅后仰 / 甩竿姿态，但待机线可见、蓄力浮漂悬空、飞行浮漂不入水',
    reducedPose.idle.lineMode === 'idle' && reducedPose.idle.lineVisible === true
      && reducedPose.phaseCharge === 'charging' && reducedPose.charge.lineMode === 'held' && reducedPose.charge.bobberInWater === false && reducedPose.charge.pose.back === 0
      && reducedPose.phaseCast === 'casting' && reducedPose.cast.lineMode === 'flying' && reducedPose.cast.bobberInWater === false && reducedPose.cast.pose.whip === 0,
    JSON.stringify({ charge: reducedPose.charge.lineMode, bobber: reducedPose.charge.bobberInWater, back: reducedPose.charge.pose.back, cast: reducedPose.cast.lineMode, whip: reducedPose.cast.pose.whip }));
  await t.setReducedMotion(false);
  await t.goto('games', 260);
  await t.goto('game/cyber-fishing', 420);
  await waitFor(`Boolean(${HOOK})`, 8000);

  /* =====================================================================
     三、手机端与多视口验收
     ===================================================================== */
  const viewports = [
    { name: '375×667', w: 375, h: 667 },
    { name: '390×844', w: 390, h: 844 },
    { name: '360×740', w: 360, h: 740 },
    { name: '320×568', w: 320, h: 568 },
    { name: '844×390 横屏', w: 844, h: 390 }
  ];
  for (const vp of viewports) {
    await t.setViewport(vp.w, vp.h, { mobile: true, touch: true, dpr: 2 });
    await waitFor(`Boolean(${HOOK}) && document.querySelector('.mod-cf-canvas')?.width === 384`, 8000);
    await sleep(120);
    const layout = await js(`(() => {
      const canvas = document.querySelector('.mod-cf-canvas').getBoundingClientRect();
      const btns = [...document.querySelectorAll('.mod-cf-bottom button')].map((b) => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height }; });
      const stage = document.querySelector('.mod-cf-stage').getBoundingClientRect();
      const bar = document.querySelector('.mod-cf-bottom').getBoundingClientRect();
      const top = document.querySelector('.mod-cf-top').getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        canvas: { w: canvas.width, h: canvas.height },
        canvasRatio: canvas.width / canvas.height,
        btns,
        stageH: stage.height,
        barH: bar.height,
        topH: top.height
      };
    })()`);
    const minCanvasW = vp.w > vp.h ? Math.min(vp.w, vp.h) - 20 : vp.w - 60;
    check(`${vp.name}：页面无横向溢出、画布保持 16:9 且铺满可用宽度、三键 ≥44px`,
      layout.overflow <= 0 && Math.abs(layout.canvasRatio - 384 / 216) < 0.05
        && layout.canvas.w >= minCanvasW && layout.btns.length === 3 && layout.btns.every((b) => b.w >= 44 && b.h >= 44),
      JSON.stringify({ overflow: layout.overflow, canvas: `${Math.round(layout.canvas.w)}×${Math.round(layout.canvas.h)}`, btns: layout.btns.map((b) => `${Math.round(b.w)}×${Math.round(b.h)}`) }));
    check(`${vp.name}：主舞台不被卡片压小（舞台高度 > 顶部状态 2.5 倍、> 底栏 2 倍）`,
      layout.stageH > layout.topH * 2.5 && layout.stageH > layout.barH * 2,
      JSON.stringify({ stageH: Math.round(layout.stageH), topH: Math.round(layout.topH), barH: Math.round(layout.barH) }));
  }


  /* ---------------------- 结算弹窗多视口：左文右图不重叠、按钮清晰 ---------------------- */
  for (const vp of viewports) {
    await t.setViewport(vp.w, vp.h, { mobile: true, touch: true, dpr: 2 });
    await waitFor(`Boolean(${HOOK})`, 8000);
    await sleep(100);
    const dialog = await js(`(() => {
      const h = ${HOOK};
      h.forceCatch('exotic', 'fatfish-ancestor');
      for (let i = 0; i < 20 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.5); h.press(); }
      const r = document.querySelector('[data-result]');
      const card = r.querySelector('.mod-cf-result-card');
      const info = r.querySelector('.mod-cf-result-info').getBoundingClientRect();
      const artEl = r.querySelector('.mod-cf-result-art');
      const art = artEl.getBoundingClientRect();
      const stage = document.querySelector('.mod-cf-stage').getBoundingClientRect();
      const cv = r.querySelector('[data-portrait]');
      const btns = [...r.querySelectorAll('button')].map((b) => { const br = b.getBoundingClientRect(); return { label: b.textContent.trim(), w: Math.round(br.width), h: Math.round(br.height), inCard: br.left >= card.getBoundingClientRect().left - 1 && br.right <= card.getBoundingClientRect().right + 1 }; });
      const cardR = card.getBoundingClientRect();
      const nameEl = r.querySelector('.mod-cf-result-name');
      const g = cv.getContext('2d');
      const d = g.getImageData(0, 0, cv.width, cv.height).data; let painted = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 90) painted += 1;
      const out = {
        phase: h.snapshot().phase, artVisible: art.width >= 56 && art.height >= 40, artRight: art.left >= info.right - 1,
        overlapX: !(info.right <= art.left + 1 || art.right <= info.left + 1),
        infoInside: info.left >= cardR.left - 1 && info.right <= cardR.right + 1,
        artInside: art.right <= cardR.right + 1 && art.left >= cardR.left - 1,
        cardInStage: cardR.top >= stage.top - 1 && cardR.bottom <= stage.bottom + 1,
        fitsOrScrolls: cardR.height <= stage.height + 1 || r.scrollHeight > r.clientHeight,
        scrollTopStart: r.scrollTop,
        buttons: btns, painted, cards: cardR.width,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        nameLines: Math.round(nameEl.getBoundingClientRect().height / 22),
        bg: getComputedStyle(r).backgroundColor
      };
      // 若卡片比舞台高：弹窗内部可滚动，滚到底时两个按钮都在舞台可视区内（不被遮挡）
      r.scrollTop = r.scrollHeight;
      const act = r.querySelector('.mod-cf-result-actions').getBoundingClientRect();
      out.buttonsReachable = act.top >= stage.top - 1 && act.bottom <= stage.bottom + 1;
      out.scrolled = r.scrollTop;
      r.scrollTop = 0;
      // 弹窗内滚动/滚轮不应带动页面滚动
      const beforeY = window.scrollY;
      r.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
      out.pageScrollDelta = window.scrollY - beforeY;
      h.tick(700, 20);
      h.clickResult('again');
      out.after = h.snapshot().phase;
      return out;
    })()`);
    check(`${vp.name}：结算弹窗左文右图互不重叠、像素图保留（≥56px 宽）、卡片在舞台内不遮挡按钮、无横向溢出`,
      dialog.phase === 'result' && dialog.artVisible && dialog.artRight && !dialog.overlapX && dialog.infoInside && dialog.artInside
        && dialog.fitsOrScrolls && dialog.buttonsReachable && dialog.painted > 400 && dialog.overflowX <= 0
        && dialog.buttons.length === 2 && dialog.buttons.every((b) => b.h >= 44 && b.w >= 44 && b.inCard)
        && dialog.after === 'ready' && dialog.pageScrollDelta === 0,
      JSON.stringify({ art: dialog.artVisible, infoInside: dialog.infoInside, artInside: dialog.artInside, cardInStage: dialog.cardInStage,
        buttons: dialog.buttons.map((b) => `${b.label}:${b.w}x${b.h}`), painted: dialog.painted, overflowX: dialog.overflowX, pageScrollDelta: dialog.pageScrollDelta }));
    check(`${vp.name}：结算遮罩为高不透明度深色底（≥0.85），底下舞台文字不透出干扰`,
      /rgba?\(3, 9, 17, 0\.9/.test(dialog.bg.replace(/\s+/g, ' ')), dialog.bg);
  }

  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await waitFor(`Boolean(${HOOK})`, 8000);
  await js(`(() => { const h = ${HOOK}; let s = h.snapshot(); if (s.phase !== 'ready') { if (s.phase === 'reeling') { for (let i = 0; i < 24 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.01); h.press(); } } h.tick(900, 20); h.press(); } return h.snapshot().phase; })()`);
  const readyForTouch = await js(`${HOOK}.snapshot().phase`);
  const stagePoint = await js(`(() => { const r = document.querySelector('.mod-cf-stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height * 0.4, 140) }; })()`);
  await t.tapPoint(stagePoint.x, stagePoint.y, 260);
  const afterTap = await js(`${HOOK}.snapshot()`);
  check('手机端点按画面：从 ready 蓄力并在抬手时抛竿（进入 casting / waiting）',
    readyForTouch === 'ready' && ['casting', 'waiting'].includes(afterTap.phase), `${readyForTouch} → ${afterTap.phase}`);

  const touchAction = await js(`getComputedStyle(document.querySelector('.mod-cf-stage')).touchAction`);
  check('舞台设置 touch-action: none，按住蓄力不带动页面滚动', touchAction === 'none', touchAction);

  /* =====================================================================
     四、路由清理与存档保留
     ===================================================================== */
  await js(`(() => { ${HOOK}.setCoins(4321); return true; })()`);
  await t.goto('games', 520);
  await waitFor(`!document.querySelector('.mod-cf')`, 6000);
  const afterLeave = await js(`(() => ({
    hook: Boolean(document.querySelector('.mod-cf')?.__cyberFishing),
    stored: JSON.parse(localStorage.getItem('mod-cyber-fishing-records-v1')),
    portalLeft: Boolean(document.querySelector('[data-sheet]') || document.querySelector('[data-rodsheet]') || document.querySelector('[data-spotsheet]')),
    locked: document.documentElement.classList.contains('mod-cf-modal-open'),
    htmlOverflow: getComputedStyle(document.documentElement).overflow
  }))()`);
  check('离开路由后 DOM 与调试钩子被清理，body 顶层浮层节点已移除、滚动锁已解除，存档保留',
    afterLeave.hook === false && afterLeave.stored.coins === 4321 && afterLeave.portalLeft === false && afterLeave.locked === false && afterLeave.htmlOverflow !== 'hidden',
    JSON.stringify(afterLeave).slice(0, 140));

  await t.goto('game/cyber-fishing', 520);
  await waitFor(`Boolean(${HOOK})`, 8000);
  const restored = await js(`${HOOK}.snapshot()`);
  check('重新进入模块后从存档恢复金币 / 鱼竿 / 图鉴',
    restored.coins === 4321 && restored.rod === 'pixel' && Object.keys(restored.dex).length >= 1,
    JSON.stringify({ coins: restored.coins, rod: restored.rod, dex: Object.keys(restored.dex).length }));

  check('霓虹钓手全流程无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish() ? 1 : 0;
} finally {
  await t.close();
}
process.exit(code);
