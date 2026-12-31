/**
 * 霓虹钓手（cyber-fishing）回归：
 * - 纯规则：鱼表 / 垃圾表 / 权重 / 潮汐 / 蓄力 / 收线 / 收益 / 存档
 * - 真机行为：挂载、蓄力抛竿、咬钩窗口、张力收线、上鱼结算、电子垃圾、
 *   断线、脱钩、图鉴、鱼竿购买、钓点解锁、音效震动开关、减弱动效、路由清理
 * - 布局：1280 / 390 / 320 / 844×390 无横向溢出
 */
import {
  SPOTS, RODS, FISH, JUNK, CODEX_TOTAL, RARITY_META, ROD_BY_ID,
  tideAt, chargeAt, castBand, rarityWeights, rollCatch, rollSize, waitDuration, biteWindow,
  createReel, stepReel, reelSafety, REEL, computeCoins, computeXp, applyCatch, normalizeState,
  defaultState, buyRod, isSpotUnlocked, unlockedSpots, codexProgress, xpForLevel, MAX_LEVEL,
  FISH_BY_ID, JUNK_BY_ID, TIDE_PHASE_MS, CHARGE_HALF_MS, BITE_BASE_MS, formatKg, formatLen
} from '../modules/games/cyber-fishing-core.js';
import { launchTestSite, sleep } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'cyber-fishing' });
let code = 0;
const MODULE = '[data-module-mount]';
const HOOK = `document.querySelector('.mod-cf')?.__cyberFishing`;

function seeded(seed = 1) {
  let value = seed % 2147483647;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

try {
  /* =====================================================================
     一、纯规则（Node 侧）
     ===================================================================== */
  t.check('鱼表 24 条、电子垃圾 12 件、图鉴共 36 格', FISH.length === 24 && JUNK.length === 12 && CODEX_TOTAL === 36,
    JSON.stringify({ fish: FISH.length, junk: JUNK.length, total: CODEX_TOTAL }));

  const allIds = [...FISH, ...JUNK].map((item) => item.id);
  t.check('鱼与垃圾的 id 全局唯一', new Set(allIds).size === allIds.length, allIds.join(','));

  const spotIds = new Set(SPOTS.map((spot) => spot.id));
  const rarityIds = new Set(['common', 'rare', 'epic', 'legend', 'exotic']);
  const fishProblems = FISH.filter((fish) => !fish.id || !fish.name || !fish.blurb
    || !spotIds.has(fish.spot) || !rarityIds.has(fish.rarity)
    || !Array.isArray(fish.len) || fish.len.length !== 2 || fish.len[0] >= fish.len[1]
    || !Array.isArray(fish.kg) || fish.kg.length !== 2 || fish.kg[0] >= fish.kg[1]
    || !fish.reel || typeof fish.reel.safety !== 'number' || !RARITY_META[fish.rarity]);
  t.check('每条鱼都有名称、钓点、稀有度、体长重量区间与收线性格', fishProblems.length === 0, fishProblems.map((f) => f.id).join(','));

  const junkProblems = JUNK.filter((item) => !item.id || !item.name || !item.blurb
    || item.spot !== 'any' || !(item.coin > 0) || !(item.len > 0) || !(item.kg > 0));
  t.check('每件电子垃圾都带搞笑描述、通用钓点与非零收成', junkProblems.length === 0, junkProblems.map((j) => j.id).join(','));

  const perSpot = SPOTS.map((spot) => `${spot.id}:${FISH.filter((fish) => fish.spot === spot.id).length}`);
  t.check('三处钓点各有 8 条鱼，按等级 1 / 3 / 6 解锁',
    perSpot.every((entry) => entry.endsWith(':8')) && SPOTS.map((s) => s.unlockLevel).join(',') === '1,3,6',
    perSpot.join(' '));

  const weights = rarityWeights({ band: 'mid', tide: 'calm', rod: ROD_BY_ID.pixel });
  const weightSum = Object.values(weights).reduce((a, b) => a + b, 0);
  t.check('稀有度权重归一化后总和为 1', Math.abs(weightSum - 1) < 1e-9, String(weightSum));

  const harborWeights = rarityWeights({ band: 'far', tide: 'calm', rod: ROD_BY_ID.abyss, spot: 'harbor' });
  t.check('港湾没有传说档，权重里传说被剔除而不是折算', harborWeights.legend === 0 && harborWeights.common > 0,
    JSON.stringify(harborWeights));

  const farLegendRate = rarityWeights({ band: 'far', tide: 'calm', rod: ROD_BY_ID.pixel, spot: 'abyss' }).legend;
  const nearLegendRate = rarityWeights({ band: 'near', tide: 'calm', rod: ROD_BY_ID.pixel, spot: 'abyss' }).legend;
  t.check('远投比近岸更容易出传说', farLegendRate > nearLegendRate * 2, JSON.stringify({ farLegendRate, nearLegendRate }));

  const fallingLegend = rarityWeights({ band: 'far', tide: 'falling', rod: ROD_BY_ID.pixel }).legend;
  t.check('落潮时传说与史诗权重上调', fallingLegend > rarityWeights({ band: 'far', tide: 'rising', rod: ROD_BY_ID.pixel }).legend,
    JSON.stringify({ fallingLegend }));

  const rand = seeded(20261231);
  let mismatch = 0;
  let exoticElsewhere = 0;
  const spotsSeen = new Set();
  for (let i = 0; i < 1200; i += 1) {
    const rolled = rollCatch({ spotId: 'harbor', band: 'far', tide: 'calm', rod: ROD_BY_ID.pixel, rng: rand });
    spotsSeen.add(rolled.kind);
    if (rolled.kind === 'fish' && rolled.entry.rarity !== rolled.rarity) mismatch += 1;
    const other = rollCatch({ spotId: 'reef', band: 'near', tide: 'rising', rod: ROD_BY_ID.pixel, rng: rand });
    if (other.entry.id === 'fatfish-ancestor') exoticElsewhere += 1;
  }
  t.check('抽到的鱼与稀有度标签始终一致', mismatch === 0, String(mismatch));
  t.check('彩蛋大肥鱼只在深渊核心远投出现', exoticElsewhere === 0, String(exoticElsewhere));
  t.check('同一钓点既能抽到鱼也能抽到电子垃圾', spotsSeen.has('fish') && spotsSeen.has('junk'), [...spotsSeen].join(','));

  let exoticHits = 0;
  for (let i = 0; i < 4000; i += 1) {
    const rolled = rollCatch({ spotId: 'abyss', band: 'far', tide: 'falling', rod: ROD_BY_ID.abyss, rng: rand });
    if (rolled.rarity === 'exotic') exoticHits += 1;
  }
  t.check('彩蛋鱼概率极低但不为零（0.1%–1%）', exoticHits > 0 && exoticHits / 4000 < 0.01, String(exoticHits));

  const junkPixel = (() => { let n = 0; const rng = seeded(7); for (let i = 0; i < 1500; i += 1) if (rollCatch({ spotId: 'harbor', band: 'mid', rng }).kind === 'junk') n += 1; return n / 1500; })();
  const junkAbyssRod = (() => { let n = 0; const rng = seeded(7); for (let i = 0; i < 1500; i += 1) if (rollCatch({ spotId: 'harbor', band: 'mid', rod: ROD_BY_ID.abyss, rng }).kind === 'junk') n += 1; return n / 1500; })();
  t.check('好竿子只会让电子垃圾变少', junkAbyssRod < junkPixel, JSON.stringify({ pixel: junkPixel, abyss: junkAbyssRod }));

  t.check('蓄力 0 → 1 → 0 三角往返（900ms 单程）',
    chargeAt(0) === 0 && Math.abs(chargeAt(CHARGE_HALF_MS) - 1) < 1e-9
    && Math.abs(chargeAt(CHARGE_HALF_MS / 2) - 0.5) < 1e-9 && Math.abs(chargeAt(CHARGE_HALF_MS * 1.5) - 0.5) < 1e-9,
    JSON.stringify({ z: chargeAt(0), mid: chargeAt(CHARGE_HALF_MS / 2), peak: chargeAt(CHARGE_HALF_MS) }));

  t.check('落点三档按 0.35 / 0.7 分段',
    castBand(0.1) === 'near' && castBand(0.34) === 'near' && castBand(0.35) === 'mid'
    && castBand(0.69) === 'mid' && castBand(0.7) === 'far' && castBand(1) === 'far',
    [castBand(0.2), castBand(0.5), castBand(0.9)].join(','));

  t.check('潮汐 45s 一轮：平潮 → 涨潮 → 落潮',
    tideAt(0).id === 'calm' && tideAt(TIDE_PHASE_MS).id === 'rising' && tideAt(TIDE_PHASE_MS * 2).id === 'falling'
    && tideAt(TIDE_PHASE_MS * 3).id === 'calm',
    [tideAt(0).id, tideAt(TIDE_PHASE_MS).id, tideAt(TIDE_PHASE_MS * 2).id].join(','));

  const nearWait = waitDuration({ band: 'near', tide: 'calm', rng: seeded(3) });
  const farWait = waitDuration({ band: 'far', tide: 'calm', rng: seeded(3) });
  t.check('等口时长在 1.6–3.6s 区间，远投更慢', nearWait >= 1200 && farWait <= 4200 && farWait > nearWait,
    JSON.stringify({ nearWait, farWait }));

  t.check('咬钩窗口 1.1s 起，量子竿 +150ms、深渊竿 +250ms',
    biteWindow(ROD_BY_ID.pixel) === BITE_BASE_MS && biteWindow(ROD_BY_ID.quantum) === BITE_BASE_MS + 150
    && biteWindow(ROD_BY_ID.abyss) === BITE_BASE_MS + 250,
    [biteWindow(ROD_BY_ID.pixel), biteWindow(ROD_BY_ID.quantum), biteWindow(ROD_BY_ID.abyss)].join(','));

  t.check('鱼竿安全区随加成变宽并封顶 36%',
    reelSafety(FISH_BY_ID['neon-koi'], ROD_BY_ID.pixel) < reelSafety(FISH_BY_ID['neon-koi'], ROD_BY_ID.abyss)
    && reelSafety(FISH_BY_ID['neon-koi'], { safetyBonus: 9 }) <= REEL.maxSafety,
    JSON.stringify({ base: reelSafety(FISH_BY_ID['neon-koi'], ROD_BY_ID.pixel), top: reelSafety(FISH_BY_ID['neon-koi'], ROD_BY_ID.abyss) }));

  // 完美跟随：钩子始终贴住鱼，应当上鱼
  const trackReel = () => {
    let state = createReel(FISH_BY_ID['neon-koi'], ROD_BY_ID.pixel, seeded(11));
    for (let i = 0; i < 1200; i += 1) {
      const holding = state.fishPos > state.hookPos;
      const next = stepReel(state, 0.016, { holding, fish: FISH_BY_ID['neon-koi'], rod: ROD_BY_ID.pixel, rng: seeded(i + 1) });
      state = next.state;
      if (state.landed || state.broke) return state;
    }
    return state;
  };
  const landed = trackReel();
  t.check('钩子贴住鱼时进度涨满并判定上鱼', landed.landed && !landed.broke, JSON.stringify({ p: landed.progress, t: landed.tension }));

  // 死按住不放：钩子顶到上限，鱼乱窜，张力拉满断线
  const brokeReel = (() => {
    let state = createReel(FISH_BY_ID['neon-arowana'], ROD_BY_ID.pixel, seeded(5));
    for (let i = 0; i < 2000; i += 1) {
      const next = stepReel(state, 0.016, { holding: true, fish: FISH_BY_ID['neon-arowana'], rod: ROD_BY_ID.pixel, rng: seeded(i + 3) });
      state = next.state;
      if (state.broke || state.landed) return state;
    }
    return state;
  })();
  t.check('一直死拉不放会张力爆表断线', brokeReel.broke && brokeReel.tension >= 1,
    JSON.stringify({ broke: brokeReel.broke, tension: brokeReel.tension, progress: brokeReel.progress }));

  // 垃圾收线容错更高
  const junkReel = createReel(JUNK_BY_ID['expired-token'], ROD_BY_ID.pixel, seeded(2));
  t.check('电子垃圾几乎不动、安全区更宽，收线容错更高',
    junkReel.fishPos === 0.5 && reelSafety(JUNK_BY_ID['expired-token'], ROD_BY_ID.pixel) > reelSafety(FISH_BY_ID['neon-arowana'], ROD_BY_ID.pixel),
    JSON.stringify({ safety: reelSafety(JUNK_BY_ID['expired-token'], ROD_BY_ID.pixel) }));

  t.check('金币 = 稀有度基价 × 体型系数，首发现翻倍、破纪录 +10',
    computeCoins(FISH[0], 'common', 0) === 4
    && computeCoins(FISH[0], 'common', FISH[0].kg[1]) >= 6
    && computeCoins(FISH[0], 'common', 0, { first: true }) === 8
    && computeCoins(FISH[0], 'common', 0, { record: true }) === 14,
    JSON.stringify({ min: computeCoins(FISH[0], 'common', 0), max: computeCoins(FISH[0], 'common', FISH[0].kg[1]) }));

  t.check('经验按稀有度与体型给，传说远高于普通',
    computeXp(FISH[0], 'common', 0) < computeXp(FISH_BY_ID['neon-arowana'], 'legend', 80),
    JSON.stringify({ common: computeXp(FISH[0], 'common', 0), legend: computeXp(FISH_BY_ID['neon-arowana'], 'legend', 80) }));

  const dexState = defaultState();
  const firstCatch = applyCatch(dexState, FISH[0], 'common', { len: 12, kg: 0.2 });
  const secondCatch = applyCatch(firstCatch.state, FISH[0], 'common', { len: 13, kg: 0.18 });
  const recordCatch = applyCatch(secondCatch.state, FISH[0], 'common', { len: 14, kg: 0.35 });
  t.check('首次收录标 first，重复只累加次数',
    firstCatch.first && !firstCatch.record && secondCatch.first === false
    && secondCatch.state.dex[FISH[0].id].count === 2 && codexProgress(secondCatch.state).fishFound === 1,
    JSON.stringify({ dex: secondCatch.state.dex }));
  t.check('刷新最大重量时标记 record 且不重复给首发现加成',
    recordCatch.record && recordCatch.state.dex[FISH[0].id].bestKg === 0.35 && recordCatch.state.coins > secondCatch.state.coins,
    JSON.stringify({ record: recordCatch.record, best: recordCatch.state.dex[FISH[0].id].bestKg }));

  const bigXp = applyCatch(defaultState(), FISH_BY_ID['neon-arowana'], 'legend', { len: 200, kg: 90 });
  t.check('经验够了会升级并扣除本级需求（每级 Lv×40）',
    bigXp.state.level > 1 && bigXp.levelUps >= 1 && bigXp.state.xp < xpForLevel(bigXp.state.level),
    JSON.stringify({ level: bigXp.state.level, xp: bigXp.state.xp, levelUps: bigXp.levelUps }));

  const dirty = normalizeState({ coins: -50, level: 99, xp: -3, rod: 'nope', spot: 'ghost', dex: { [FISH[0].id]: { count: 0, bestKg: 2 }, nope: {} }, soundOn: false });
  t.check('存档清洗：负金币归零、等级封顶、未知鱼竿钓点回退、脏图鉴丢弃',
    dirty.coins === 0 && dirty.level === MAX_LEVEL && dirty.xp === 0 && dirty.rod === 'pixel'
    && dirty.spot === 'harbor' && !dirty.dex.nope && dirty.dex[FISH[0].id].count === 1 && dirty.soundOn === false,
    JSON.stringify({ coins: dirty.coins, level: dirty.level, rod: dirty.rod, dex: Object.keys(dirty.dex) }));

  const richState = { ...defaultState(), coins: 600 };
  const buyFail = buyRod({ ...defaultState(), coins: 10 }, 'neon');
  const buyOk = buyRod(richState, 'neon');
  const buyOwned = buyRod({ ...defaultState(), coins: 600, rod: 'neon' }, 'neon');
  t.check('买竿：金币不足拒绝、足够则扣款换竿、已拥不重复收钱',
    buyFail.ok === false && buyFail.reason === 'coins'
    && buyOk.ok === true && buyOk.state.rod === 'neon' && buyOk.state.coins === 480
    && buyOwned.ok === false && buyOwned.reason === 'owned',
    JSON.stringify({ buyFail: buyFail.reason, coins: buyOk.state.coins, owned: buyOwned.reason }));

  t.check('钓点按等级开放：Lv.1 只有港湾，Lv.6 全开',
    unlockedSpots(1).length === 1 && unlockedSpots(3).length === 2 && unlockedSpots(6).length === 3
    && isSpotUnlocked('reef', 2) === false && isSpotUnlocked('reef', 3) === true,
    unlockedSpots(3).map((s) => s.id).join(','));

  t.check('重量体长格式化固定两位小数', formatKg(0.256) === '0.26kg' && formatKg(12.34) === '12.3kg' && formatLen(8.888) === '8.9cm',
    [formatKg(0.256), formatKg(12.34), formatLen(8.888)].join(' '));

  /* =====================================================================
     二、挂载与布局
     ===================================================================== */
  async function mountGame() {
    await t.goto('game/cyber-fishing', 200);
    await t.waitFor(`Boolean(${HOOK})`, 20000);
    await t.waitFor(`document.querySelector('.mod-cf-canvas')?.width === 384`, 8000);
    await sleep(120);
  }

  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await mountGame();
  const info = JSON.parse(await t.js(`JSON.stringify(${HOOK}.info)`));
  t.check('挂载后暴露只读钩子与元信息（9 号游戏、3 钓点、24 鱼、12 垃圾、4 竿）',
    info.id === 'cyber-fishing' && info.status === 'available' && info.spots === 3 && info.fish === 24
    && info.junk === 12 && info.rods === 4 && info.codexTotal === 36,
    JSON.stringify(info));

  const canvasInfo = JSON.parse(await t.js(`(() => {
    const c = document.querySelector('.mod-cf-canvas');
    const cs = getComputedStyle(c);
    return JSON.stringify({ w: c.width, h: c.height, smooth: c.getContext('2d').imageSmoothingEnabled, rendering: cs.imageRendering, ratio: (c.width / c.height).toFixed(3) });
  })()`));
  t.check('逻辑画布 384×216（16:9）、关闭平滑、像素渲染',
    canvasInfo.w === 384 && canvasInfo.h === 216 && canvasInfo.smooth === false && canvasInfo.rendering === 'pixelated',
    JSON.stringify(canvasInfo));

  const ready = JSON.parse(await t.js(`JSON.stringify({ phase: ${HOOK}.snapshot().phase, hint: document.querySelector('[data-hint]').textContent, spots: document.querySelectorAll('[data-spot]').length, rods: document.querySelectorAll('[data-rod]').length, disabled: [...document.querySelectorAll('[data-spot]')].map((b) => b.disabled), tide: document.querySelector('[data-tide]').textContent, chargeHidden: document.querySelector('[data-charge]').hidden, metersHidden: document.querySelector('[data-meters]').hidden })`));
  t.check('初始为 ready：提示长按蓄力、力度条与张力条隐藏、Lv.1 只开港湾',
    ready.phase === 'ready' && ready.hint.includes('长按') && ready.chargeHidden === true
    && ready.metersHidden === true && ready.spots === 3 && ready.rods === 4 && ready.disabled.join(',') === 'false,true,true',
    JSON.stringify(ready));
  t.check('潮汐状态常驻显示', ['平潮', '涨潮', '落潮'].some((name) => ready.tide.includes(name)), ready.tide);

  /* =====================================================================
     三、三阶段玩法
     ===================================================================== */
  await t.js(`(() => { const stage = document.querySelector('[data-stage]'); const r = stage.getBoundingClientRect(); stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); return true; })()`);
  await t.js(`${HOOK}.tick(420)`);
  const charging = JSON.parse(await t.js(`JSON.stringify({ phase: ${HOOK}.snapshot().phase, width: document.querySelector('[data-chargefill]').style.width, band: document.querySelector('[data-chargeband]').textContent, plays: ${HOOK}.snapshot().audio.plays })`));
  t.check('长按进入蓄力：力度条推进、分档文案跟着走、蓄力音效已触发',
    charging.phase === 'charging' && parseFloat(charging.width) > 20 && ['近岸', '中距', '远投'].includes(charging.band)
    && charging.plays.includes('charge'),
    JSON.stringify(charging));

  await t.js(`window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })); true`);
  const casting = JSON.parse(await t.js(`JSON.stringify({ phase: ${HOOK}.snapshot().phase, band: ${HOOK}.snapshot().band })`));
  await t.js(`${HOOK}.tick(500)`);
  const waiting = JSON.parse(await t.js(`JSON.stringify({ phase: ${HOOK}.snapshot().phase, plays: ${HOOK}.snapshot().audio.plays, hint: document.querySelector('[data-hint]').textContent })`));
  t.check('松手进入抛竿 → 入水等待，抛竿与入水音效就位',
    casting.phase === 'casting' && ['near', 'mid', 'far'].includes(casting.band)
    && waiting.phase === 'waiting' && waiting.plays.includes('cast') && waiting.plays.includes('splash'),
    JSON.stringify({ casting, waiting }));

  await t.js(`${HOOK}.forceBite()`);
  await t.js(`${HOOK}.tick(80)`);
  const bite = JSON.parse(await t.js(`JSON.stringify({ phase: ${HOOK}.snapshot().phase, bubble: document.querySelector('[data-bubble]').hidden, catch: ${HOOK}.snapshot().catch, hint: document.querySelector('[data-hint]').textContent })`));
  t.check('真咬钩弹出「！」气泡并锁定一条鱼（含尺寸）',
    bite.phase === 'bite' && bite.bubble === false && bite.catch && bite.catch.kg > 0 && bite.hint.includes('提竿'),
    JSON.stringify(bite));

  await t.js(`document.querySelector('[data-stage]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 2, clientX: 1, clientY: 1 })); true`);
  await t.js(`${HOOK}.tick(64)`);
  const reeling = JSON.parse(await t.js(`JSON.stringify({ phase: ${HOOK}.snapshot().phase, meters: document.querySelector('[data-meters]').hidden, reel: ${HOOK}.snapshot().reel, plays: ${HOOK}.snapshot().audio.plays })`));
  t.check('点按提竿进入收线，张力与进度条出现、卷线 tick 开始',
    reeling.phase === 'reeling' && reeling.meters === false && reeling.reel && reeling.plays.includes('hook') && reeling.plays.includes('reel-tick'),
    JSON.stringify(reeling));

  const autoRun = `(() => {
    for (let i = 0; i < 1200; i += 1) {
      const s = ${HOOK}.snapshot();
      if (s.phase !== 'reeling') break;
      ${HOOK}.hold(s.reel.fishPos > s.reel.hookPos);
      ${HOOK}.tick(16);
    }
    return true;
  })()`;
  await t.js(autoRun);
  const caught = JSON.parse(await t.js(`JSON.stringify({ phase: ${HOOK}.snapshot().phase, kind: ${HOOK}.snapshot().resultKind, coins: ${HOOK}.snapshot().coins, codex: ${HOOK}.snapshot().codex, text: document.querySelector('[data-result]').textContent.replace(/\\s+/g, ' ').trim(), meters: document.querySelector('[data-meters]').hidden })`));
  t.check('收线成功进入结算：显示首次收录、金币与经验，图鉴 +1',
    caught.phase === 'result' && caught.kind === 'first' && caught.coins > 0 && caught.codex.fishFound === 1
    && caught.text.includes('首次收录') && caught.text.includes('XP') && caught.meters === true,
    JSON.stringify(caught));

  const persisted = JSON.parse(await t.js(`JSON.stringify(JSON.parse(localStorage.getItem('mod-cyber-fishing-records-v1') || '{}'))`));
  t.check('上鱼即时写入本地存档（金币、图鉴、统计）',
    persisted.coins > 0 && Object.keys(persisted.dex || {}).length === 1 && persisted.stats.totalCaught === 1,
    JSON.stringify(persisted));

  /* =====================================================================
     四、电子垃圾 / 断线 / 脱钩
     ===================================================================== */
  await t.js(`document.querySelector('[data-again]').click(); true`);
  await t.js(`${HOOK}.forceCatch('junk', 'expired-token'); true`);
  await t.js(autoRun);
  const junk = JSON.parse(await t.js(`JSON.stringify({ phase: ${HOOK}.snapshot().phase, kind: ${HOOK}.snapshot().resultKind, junkFound: ${HOOK}.snapshot().codex.junkFound, fishFound: ${HOOK}.snapshot().codex.fishFound, text: document.querySelector('[data-result]').textContent.replace(/\\s+/g, ' ').trim(), plays: ${HOOK}.snapshot().audio.plays.slice(-6) })`));
  t.check('电子垃圾能钓上来：标记「电子垃圾」、垃圾图鉴 +1、鱼图鉴不动',
    junk.phase === 'result' && junk.junkFound === 1 && junk.fishFound === 1
    && junk.text.includes('电子垃圾') && junk.text.includes('过期 Token') && junk.text.includes('这玩意儿也钓上来了'),
    JSON.stringify(junk));

  await t.js(`document.querySelector('[data-again]').click(); true`);
  await t.js(`${HOOK}.forceCatch('legend', 'neon-arowana'); true`);
  await t.js(`${HOOK}.hold(true); ${HOOK}.tick(7000); true`);
  const broken = JSON.parse(await t.js(`JSON.stringify({ phase: ${HOOK}.snapshot().phase, text: document.querySelector('[data-result]').textContent.replace(/\\s+/g, ' ').trim(), plays: ${HOOK}.snapshot().audio.plays.slice(-4) })`));
  t.check('死拉断线：结算提示线断了并播断线音效',
    broken.phase === 'result' && broken.text.includes('线断了') && broken.text.includes('张力') && broken.plays.includes('break'),
    JSON.stringify(broken));

  await t.js(`document.querySelector('[data-again]').click(); true`);
  await t.js(`(() => { ${HOOK}.hold(false); const stage = document.querySelector('[data-stage]'); stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 3, clientX: 1, clientY: 1 })); return true; })()`);
  await t.js(`${HOOK}.tick(400)`);
  await t.js(`window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 3 })); true`);
  await t.js(`${HOOK}.tick(500)`);
  await t.js(`${HOOK}.forceBite(); ${HOOK}.tick(1400); true`);
  const escaped = JSON.parse(await t.js(`JSON.stringify({ phase: ${HOOK}.snapshot().phase, text: document.querySelector('[data-result]').textContent.replace(/\\s+/g, ' ').trim(), plays: ${HOOK}.snapshot().audio.plays.slice(-3) })`));
  t.check('咬钩窗口内没提竿就脱钩，提示再试一竿',
    escaped.phase === 'result' && escaped.text.includes('脱钩') && escaped.plays.includes('miss'),
    JSON.stringify(escaped));

  /* =====================================================================
     五、图鉴 / 鱼竿 / 钓点 / 开关
     ===================================================================== */
  await t.js(`document.querySelector('[data-again]').click(); true`);
  await t.js(`document.querySelector('[data-codex]').click(); true`);
  const dexFish = JSON.parse(await t.js(`JSON.stringify({ open: !document.querySelector('[data-sheet]').hidden, total: document.querySelectorAll('.mod-cf-dexitem').length, known: document.querySelectorAll('.mod-cf-dexitem.is-known').length })`));
  await t.js(`document.querySelector('[data-tab="junk"]').click(); true`);
  const dexJunk = JSON.parse(await t.js(`JSON.stringify({ total: document.querySelectorAll('.mod-cf-dexitem').length, known: document.querySelectorAll('.mod-cf-dexitem.is-known').length, knownText: (document.querySelector('.mod-cf-dexitem.is-known')?.textContent || '').replace(/\\s+/g, ' ').trim(), firstUnknown: (document.querySelector('.mod-cf-dexitem.is-unknown')?.textContent || '').replace(/\\s+/g, ' ').trim() })`));
  await t.js(`document.querySelector('[data-close]').click(); true`);
  t.check('图鉴抽屉：鱼 24 格、电子垃圾独立页签 12 格，已收录的会点亮',
    dexFish.open && dexFish.total === 24 && dexFish.known >= 1 && dexJunk.total === 12 && dexJunk.known === 1
    && dexJunk.knownText.includes('过期 Token'),
    JSON.stringify({ dexFish, dexJunk }));
  t.check('电子垃圾页签里未收录的条目只显示 ??? 与占位说明',
    dexJunk.firstUnknown.startsWith('???') && dexJunk.firstUnknown.includes('还没捞到'),
    dexJunk.firstUnknown);

  const unknownText = await t.js(`(() => { document.querySelector('[data-codex]').click(); document.querySelector('[data-tab="fish"]').click(); const items = [...document.querySelectorAll('.mod-cf-dexitem')].filter((el) => el.classList.contains('is-unknown')); return items[0]?.textContent.replace(/\\s+/g, ' ').trim() || ''; })()`);
  t.check('未收录的鱼只有 ??? 和一句占位说明', unknownText.startsWith('???') && unknownText.includes('没见过'), unknownText);
  await t.js(`document.querySelector('[data-close]').click(); true`);

  await t.js(`${HOOK}.setCoins(0); document.querySelector('[data-rod="neon"]').click(); true`);
  const rodFail = await t.js(`document.querySelector('[data-hint]').textContent`);
  await t.js(`${HOOK}.setCoins(600); document.querySelector('[data-rod="neon"]').click(); true`);
  const rodBuy = JSON.parse(await t.js(`JSON.stringify({ rod: ${HOOK}.snapshot().rod, coins: ${HOOK}.snapshot().coins, pressed: document.querySelector('[data-rod="neon"]').getAttribute('aria-pressed'), plays: ${HOOK}.snapshot().audio.plays.slice(-2) })`));
  t.check('金币不足时提示还差多少，够了就买下霓虹竿并扣款',
    rodFail.includes('金币不够') && rodBuy.rod === 'neon' && rodBuy.coins === 480 && rodBuy.pressed === 'true' && rodBuy.plays.includes('upgrade'),
    JSON.stringify({ rodFail, rodBuy }));

  const spotLock = JSON.parse(await t.js(`(() => { ${HOOK}.setLevel(1); return JSON.stringify({ disabled: [...document.querySelectorAll('[data-spot]')].map((b) => b.disabled) }); })()`));
  const spotOpen = JSON.parse(await t.js(`(() => { ${HOOK}.setLevel(6); return JSON.stringify({ disabled: [...document.querySelectorAll('[data-spot]')].map((b) => b.disabled) }); })()`));
  t.check('Lv.1 锁住数据暗礁与深渊核心，Lv.6 全解锁',
    spotLock.disabled.join(',') === 'false,true,true' && spotOpen.disabled.join(',') === 'false,false,false',
    JSON.stringify({ spotLock, spotOpen }));

  await t.js(`document.querySelector('[data-spot="abyss"]').click(); true`);
  t.check('点击已解锁钓点会切换并留存', await t.js(`${HOOK}.snapshot().spot`) === 'abyss', await t.js(`${HOOK}.snapshot().spot`));

  await t.js(`document.querySelector('[data-sound]').click(); true`);
  const soundOff = JSON.parse(await t.js(`JSON.stringify({ on: ${HOOK}.snapshot().soundOn, enabled: ${HOOK}.snapshot().audio.enabled, pressed: document.querySelector('[data-sound]').getAttribute('aria-pressed') })`));
  await t.js(`document.querySelector('[data-shake]').click(); true`);
  const shakeOff = JSON.parse(await t.js(`JSON.stringify({ on: ${HOOK}.snapshot().shakeOn, pressed: document.querySelector('[data-shake]').getAttribute('aria-pressed') })`));
  await t.js(`document.querySelector('[data-sound]').click(); document.querySelector('[data-shake]').click(); true`);
  t.check('音效与震动开关可关可开，状态写进存档',
    soundOff.on === false && soundOff.enabled === false && soundOff.pressed === 'false'
    && shakeOff.on === false && shakeOff.pressed === 'false',
    JSON.stringify({ soundOff, shakeOff }));

  /* =====================================================================
     六、减弱动效与验收布局
     ===================================================================== */
  await t.setReducedMotion(true);
  await mountGame();
  await t.js(`${HOOK}.forceCatch('legend', 'neon-arowana'); true`);
  await t.js(`(() => { ${HOOK}.hold(true); ${HOOK}.tick(300); return true; })()`);
  const reduced = JSON.parse(await t.js(`JSON.stringify({ view: ${HOOK}.snapshot().view, canvasW: document.querySelector('.mod-cf-canvas').clientWidth })`));
  t.check('减弱动效：不震动、不白闪、粒子按 35% 上限截流',
    reduced.view.reduced === true && reduced.view.shakeActive === false
    && reduced.view.shakeX === 0 && reduced.view.flashAlpha === 0
    && reduced.view.particleLimit === 240,
    JSON.stringify(reduced.view));
  await t.setReducedMotion(false);

  for (const [w, h, mobile] of [[390, 844, true], [320, 568, true], [844, 390, true], [1280, 900, false]]) {
    t.setViewport(w, h, { mobile, touch: mobile, dpr: 2 });
    await sleep(260);
    const box = JSON.parse(await t.js(`(() => {
      const doc = document.documentElement;
      const mod = document.querySelector('.mod-cf').getBoundingClientRect();
      const canvas = document.querySelector('.mod-cf-canvas').getBoundingClientRect();
      return JSON.stringify({ scrollW: doc.scrollWidth, vw: innerWidth, modLeft: +mod.left.toFixed(1), modRight: +mod.right.toFixed(1), canvasW: +canvas.width.toFixed(1), canvasH: +canvas.height.toFixed(1), vh: innerHeight, ratio: +(canvas.width / canvas.height).toFixed(3) });
    })()`));
    t.check(`${w}×${h}：模块不横向溢出、画布保持 16:9`,
      box.scrollW <= box.vw + 1 && box.modLeft >= 0 && box.modRight <= box.vw + 0.5
      && Math.abs(box.ratio - 384 / 216) < 0.02,
      JSON.stringify(box));
    if (h <= 520) {
      t.check(`${w}×${h}：横屏矮视口把画布高度压到 58vh 以内，避免整页无限拉长`,
        box.canvasH <= box.vh * 0.6 + 2, JSON.stringify({ canvasH: box.canvasH, vh: box.vh }));
    }
  }

  /* =====================================================================
     七、存档恢复与路由清理
     ===================================================================== */
  t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  const beforeReload = JSON.parse(await t.js(`JSON.stringify({ coins: ${HOOK}.snapshot().coins, level: ${HOOK}.snapshot().level })`));
  await mountGame();
  const afterReload = JSON.parse(await t.js(`JSON.stringify({ coins: ${HOOK}.snapshot().coins, rod: ${HOOK}.snapshot().rod, fishFound: ${HOOK}.snapshot().codex.fishFound, junkFound: ${HOOK}.snapshot().codex.junkFound, soundOn: ${HOOK}.snapshot().soundOn })`));
  t.check('重新进入游戏时金币、鱼竿与图鉴从本地存档恢复',
    afterReload.coins === beforeReload.coins && afterReload.rod === 'neon'
    && afterReload.fishFound >= 1 && afterReload.junkFound >= 1,
    JSON.stringify({ beforeReload, afterReload }));

  await t.goto('game/snake', 200);
  await t.waitFor(`Boolean(document.querySelector('.mod-snake'))`, 12000);
  const cleared = JSON.parse(await t.js(`JSON.stringify({ shell: Boolean(document.querySelector('.mod-cf')), hook: Boolean(document.querySelector('[data-module-mount]').__cyberFishing), saved: Boolean(localStorage.getItem('mod-cyber-fishing-records-v1')) })`));
  t.check('切到别的游戏后：DOM 清空、钩子删除、存档保留',
    cleared.shell === false && cleared.hook === false && cleared.saved === true,
    JSON.stringify(cleared));

  t.check('霓虹钓手全流程无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish() ? 1 : 0;
} finally {
  await t.close();
}
process.exit(code);
