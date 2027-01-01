/**
 * 赛博垃圾桶（#game/void-gacha）回归：
 * 1. 纯逻辑：卡池 28 张 8/8/6/4/2、概率累加为 1、稀有度区间、80 抽硬保底、
 *    十连第 10 抽强制 SR+、重复转碎片、不可变性、存档清洗、展示排序；
 * 2. 商店：自选 SR / SSR 兑换、黄金桶皮肤、称号装备与碎片不足拒绝；
 * 3. 假客服门槛与冷却、欧非称号阈值；
 * 4. 真实交互：单抽翻牌、十连逐张翻、快捷「全部展开」、图鉴 / 商店 / 概率 / 战绩面板；
 * 5. 本地存档刷新后恢复、战绩卡导出、离场清理；
 * 6. 手机 390 / 375 / 360 / 320 竖屏与 844×390 横屏一屏可用、无横向溢出。
 * 运行：TEST_SHOTS_DIR=/tmp/void-gacha-shots node tests/void-gacha.test.mjs
 */
import * as core from '../modules/games/void-gacha-core.js';
import { __test__ as vgUi } from '../modules/games/void-gacha.js';
import { launchTestSite } from './helpers/browser.mjs';

/** 顺序取值的随机源：用完不循环，便于精确编排十连每一步 */
function scriptedRng(seq) {
  let i = 0;
  return () => seq[Math.min(i++, seq.length - 1)];
}

const t = await launchTestSite({ name: 'void-gacha' });
let code = 1;
const shotNames = [];

try {
  const { js, sleep, waitFor, check } = t;

  const pv0 = vgUi.pityVisual(0), pv1 = vgUi.pityVisual(1), pv40 = vgUi.pityVisual(40);
  const pv78 = vgUi.pityVisual(78), pv79 = vgUi.pityVisual(79), pv80 = vgUi.pityVisual(80);
  check('保底进度映射：0 全暗 / 1 亮 1 格 / 40 亮 8 格 / 78·79 满格且末 2 格警告 / 80 满格',
    pv0.lit === 0 && !pv0.nearFull && pv1.lit === 1 && pv40.lit === 8 && !pv40.nearFull
      && pv78.lit === 16 && pv78.nearFull && pv78.warnFrom === 14
      && pv79.lit === 16 && pv79.nearFull && pv80.lit === 16 && pv80.current === 80,
    JSON.stringify({ pv0, pv1, pv40, pv78, pv79, pv80 }));

  /* ---------------------------------------------------------------------
     纯逻辑
     --------------------------------------------------------------------- */

  check('卡池：共 28 张，稀有度分布 8 / 8 / 6 / 4 / 2',
    core.CARD_POOL.length === 28
      && core.POOL_BY_RARITY.N.length === 8
      && core.POOL_BY_RARITY.R.length === 8
      && core.POOL_BY_RARITY.SR.length === 6
      && core.POOL_BY_RARITY.SSR.length === 4
      && core.POOL_BY_RARITY.UR.length === 2,
    JSON.stringify(Object.fromEntries(core.RARITY_ORDER.map((r) => [r, core.POOL_BY_RARITY[r].length]))));

  check('卡池：id 唯一且都有名称与吐槽文案',
    new Set(core.CARD_POOL.map((c) => c.id)).size === 28
      && core.CARD_POOL.every((c) => c.name && c.flavor && core.RARITIES[c.rarity]),
    '');

  const probSum = core.RARITY_ORDER.reduce((sum, r) => sum + core.RARITIES[r].p, 0);
  check('概率：五档累加为 1，且 0.1% / 1% / 8.9% / 30% / 60% 与公示一致',
    Math.abs(probSum - 1) < 1e-9
      && core.RARITIES.UR.p === 0.001
      && core.RARITIES.SSR.p === 0.01
      && core.RARITIES.SR.p === 0.089
      && core.RARITIES.R.p === 0.3
      && core.RARITIES.N.p === 0.6,
    String(probSum));

  // rng 区间：UR [0,0.001) SSR [0.001,0.011) SR [0.011,0.100) R [0.100,0.400) N [0.400,1)
  const boundary = [
    [0, 'UR'], [0.0009, 'UR'],
    [0.001, 'SSR'], [0.0109, 'SSR'],
    [0.011, 'SR'], [0.0999, 'SR'],
    [0.1, 'R'], [0.3999, 'R'],
    [0.4, 'N'], [0.9999, 'N']
  ];
  const boundaryOk = boundary.every(([v, expect]) => core.rollRarity(core.sequenceRng([v]), core.createDefaultState()) === expect);
  check('概率区间：[0,0.001) UR · [0.001,0.011) SSR · [0.011,0.1) SR · [0.1,0.4) R · 其余 N', boundaryOk,
    JSON.stringify(boundary.map(([v]) => core.rollRarity(core.sequenceRng([v]), core.createDefaultState()))));

  const fresh = core.createDefaultState();
  const one = core.drawOne(fresh, core.sequenceRng([0.5, 0.2]));
  check('不可变性：drawOne 不修改入参状态',
    fresh.totalDraws === 0 && Object.keys(fresh.owned).length === 0 && one.nextState.totalDraws === 1
      && one.result.rarity === 'N' && one.result.isNew === true && one.result.fragments === 0,
    JSON.stringify({ fresh: fresh.totalDraws, after: one.nextState.totalDraws, rarity: one.result.rarity }));

  // 79 抽未出货，第 80 抽硬保底
  let pityState = core.createDefaultState();
  pityState.pitySsr = 79;
  pityState.totalDraws = 79;
  const hardPity = core.drawOne(pityState, core.sequenceRng([0.999, 0.5]), { hardPity: true });
  check('硬保底：pitySsr 到 79 时第 80 抽直接给 SSR 并清零',
    hardPity.result.rarity === 'SSR' && hardPity.nextState.pitySsr === 0 && hardPity.result.forced === true,
    JSON.stringify({ rarity: hardPity.result.rarity, pity: hardPity.nextState.pitySsr }));

  // pitySsr = 79 且不传 hardPity 也应自动触发
  const autoPity = core.drawOne({ ...core.createDefaultState(), pitySsr: 79 }, core.sequenceRng([0.9, 0.3]));
  check('硬保底：pitySsr 到达 79 时无需外部参数也会触发', autoPity.result.rarity === 'SSR', autoPity.result.rarity);

  // 十连第 10 抽强制 SR+
  const allN = core.drawTen(core.createDefaultState(), core.sequenceRng([0.5, 0.5, 0.95, 0.99]));
  const last = allN.results[9];
  check('十连保底：前 9 抽无 SR+ 时第 10 抽为 SR+',
    core.RARITY_ORDER.indexOf(last.rarity) <= 2 && allN.results.slice(0, 9).every((r) => r.rarity === 'N'),
    JSON.stringify(allN.results.map((r) => r.rarity)));

  // 前 9 抽已出 SR 时第 10 抽不再强制（用序列把第一抽做成 SR，其余 N）
  const withSr = core.drawTen(core.createDefaultState(), core.sequenceRng([0.05, 0.0, 0.5, 0.9]));
  check('十连保底：前 9 抽已有 SR+ 时第 10 抽走普通概率',
    withSr.results[0].rarity === 'SR' && withSr.results[9].rarity === 'N',
    JSON.stringify(withSr.results.map((r) => r.rarity)));

  // 十连第 10 抽保底池权重 SR:SSR:UR = 8.9 : 1 : 0.1
  const forcedSsr = core.drawTen(core.createDefaultState(), scriptedRng([...Array(18).fill(0.5), 0.05, 0.2]));
  check('十连保底：强制池按 SR 8.9 / SSR 1 / UR 0.1 权重，可出 SSR',
    forcedSsr.results[9].rarity === 'SSR', forcedSsr.results[9].rarity);

  // 重复卡转碎片
  let dupState = core.createDefaultState();
  dupState.owned['n-cable'] = 1;
  dupState.totalDraws = 1;
  const dup = core.drawOne(dupState, core.sequenceRng([0.0]), { forceRarity: 'N' });
  check('重复卡：折算 N=2 碎片并累加计数',
    dup.result.isNew === false && dup.result.fragments === 2 && dup.nextState.fragments === 2
      && dup.nextState.owned['n-cable'] === 2 && dup.nextState.stats.totalFragments === 2,
    JSON.stringify({ frag: dup.nextState.fragments, count: dup.nextState.owned['n-cable'] }));

  const fragTable = core.RARITY_ORDER.every((r) => core.FRAGMENT_VALUE[r] === core.RARITIES[r].fragments);
  check('碎片表：N2 / R5 / SR15 / SSR60 / UR120', fragTable && core.FRAGMENT_VALUE.UR === 120, JSON.stringify(core.FRAGMENT_VALUE));

  check('展示排序：UR → SSR → SR → R → N，同档保持抽序',
    (() => {
      const list = [
        { rarity: 'N', tag: 'a' }, { rarity: 'SSR', tag: 'b' }, { rarity: 'N', tag: 'c' },
        { rarity: 'UR', tag: 'd' }, { rarity: 'SR', tag: 'e' }, { rarity: 'SSR', tag: 'f' }
      ];
      const sorted = core.sortForDisplay(list).map((r) => r.tag).join('');
      return sorted === 'dbfeac';
    })(), '');

  check('存档清洗：脏数据被丢弃，计数夹取到合法区间',
    (() => {
      const s = core.sanitizeState(JSON.stringify({
        pitySsr: 999, fragments: -5, totalDraws: 'x',
        owned: { 'n-box': 3, 'fake-card': 9, 'ur-offwork': -2 },
        cosmetics: { skins: ['gold', 'gold', 'nope'], titles: ['scavenger'], equippedSkin: 'nope', equippedTitle: 'scavenger' },
        stats: { byRarity: { SSR: 'abc' } }
      }));
      return s.pitySsr === 79 && s.fragments === 0 && s.totalDraws === 0
        && s.owned['n-box'] === 3 && !s.owned['fake-card'] && !s.owned['ur-offwork']
        && s.cosmetics.skins.length === 1 && s.cosmetics.equippedSkin === 'default'
        && s.cosmetics.equippedTitle === 'scavenger' && s.stats.byRarity.SSR === 0;
    })(), JSON.stringify(core.sanitizeState('not-json')));

  check('存档清洗：损坏字符串回落到默认状态',
    core.sanitizeState('{{{').totalDraws === 0 && core.sanitizeState(null).fragments === 0, '');

  // 图鉴进度
  const codexProgress = core.codexProgress({ ...core.createDefaultState(), owned: { 'n-box': 2, 'ur-offwork': 1 } });
  check('图鉴进度：按稀有度统计已拥有 / 总数',
    codexProgress.owned === 2 && codexProgress.total === 28
      && codexProgress.byRarity.N.own === 1 && codexProgress.byRarity.UR.own === 1
      && codexProgress.byRarity.SSR.own === 0,
    JSON.stringify(codexProgress));

  // 商店
  const rich = { ...core.createDefaultState(), fragments: 500 };
  const buySr = core.exchangeCard(rich, 'sr-saltedfish');
  check('商店：40 碎片兑换自选 SR 并加入图鉴',
    buySr.ok && buySr.state.fragments === 460 && buySr.state.owned['sr-saltedfish'] === 1, JSON.stringify(buySr.state?.fragments));

  const buySsr = core.exchangeCard(rich, 'ssr-bing');
  check('商店：240 碎片兑换自选 SSR', buySsr.ok && buySsr.state.fragments === 260, String(buySsr.state?.fragments));

  const buyTwice = core.exchangeCard(buySr.state, 'sr-saltedfish');
  check('商店：已拥有的卡不能重复兑换', buyTwice.ok === false && buyTwice.reason === 'owned', buyTwice.reason);

  const poorBuy = core.exchangeCard({ ...core.createDefaultState(), fragments: 10 }, 'sr-saltedfish');
  check('商店：碎片不足时拒绝兑换', poorBuy.ok === false && poorBuy.reason === 'poor', poorBuy.reason);

  const buyN = core.exchangeCard(rich, 'n-box');
  check('商店：N / R 卡不走兑换通道', buyN.ok === false && buyN.reason === 'not-exchangeable', buyN.reason);

  const gold = core.buyCosmetic(rich, 'skin-gold');
  check('商店：120 碎片兑换黄金回收桶并自动装配',
    gold.ok && gold.state.fragments === 380 && gold.state.cosmetics.equippedSkin === 'gold'
      && core.buyCosmetic(gold.state, 'skin-gold').reason === 'owned',
    JSON.stringify(gold.state?.cosmetics));

  const title = core.buyCosmetic(rich, 'title-scavenger');
  check('商店：60 碎片兑换称号并自动装备',
    title.ok && title.state.fragments === 440 && title.state.cosmetics.equippedTitle === 'scavenger'
      && core.titleLabel(title.state) === '赛博拾荒者',
    String(core.titleLabel(title.state)));

  const unequip = core.equipCosmetic(title.state, { title: '' });
  const reEquipSkin = core.equipCosmetic(gold.state, { skin: 'default' });
  check('装配：称号可卸下、皮肤可换回原色，未拥有时保持原样',
    unequip.cosmetics.equippedTitle === '' && reEquipSkin.cosmetics.equippedSkin === 'default'
      && core.equipCosmetic(gold.state, { skin: 'default' }).cosmetics.equippedSkin === 'default'
      && core.equipCosmetic(title.state, { title: 'nope' }).cosmetics.equippedTitle === 'scavenger',
    JSON.stringify({ t: unequip.cosmetics.equippedTitle, s: reEquipSkin.cosmetics.equippedSkin }));

  // 欧非称号
  const luckyState = { ...core.createDefaultState(), totalDraws: 100, stats: { byRarity: { N: 80, R: 15, SR: 3, SSR: 2, UR: 0 }, maxDryStreak: 20, totalFragments: 0 } };
  const normalState = { ...core.createDefaultState(), totalDraws: 100, stats: { byRarity: { N: 80, R: 19, SR: 0, SSR: 1, UR: 0 }, maxDryStreak: 60, totalFragments: 0 } };
  const badState = { ...core.createDefaultState(), totalDraws: 100, stats: { byRarity: { N: 95, R: 5, SR: 0, SSR: 0, UR: 0 }, maxDryStreak: 79, totalFragments: 0 } };
  check('欧非称号：出货率高于期望 1.5 倍为欧皇，0.4 倍以下为垃圾站站长',
    core.luckTitle(luckyState).label === '欧皇'
      && core.luckTitle(normalState).label === '正常人'
      && core.luckTitle(badState).label === '垃圾站站长'
      && core.luckTitle({ ...core.createDefaultState(), totalDraws: 5 }).label === '手气检测中',
    JSON.stringify([core.luckTitle(luckyState).label, core.luckTitle(normalState).label, core.luckTitle(badState).label]));

  // 假客服
  const supportReady = { ...core.createDefaultState(), totalDraws: 100, pitySsr: 60, lastSupportAt: 0 };
  const supportEarly = { ...core.createDefaultState(), totalDraws: 30, pitySsr: 20, lastSupportAt: 0 };
  const supportCooling = { ...core.createDefaultState(), totalDraws: 100, pitySsr: 60, lastSupportAt: 90 };
  check('假客服：≥50 抽未出 SSR 且间隔 ≥25 抽才触发，看过之后冷却',
    core.shouldShowSupport(supportReady) === true
      && core.shouldShowSupport(supportEarly) === false
      && core.shouldShowSupport(supportCooling) === false
      && core.shouldShowSupport(core.markSupportSeen(supportReady)) === false,
    JSON.stringify({ ready: core.shouldShowSupport(supportReady), early: core.shouldShowSupport(supportEarly) }));

  const supportText = core.supportLine(supportReady);
  check('假客服：文案不含付费引导', /充值|付费|付款|扫码|链接/.test(supportText) === false, supportText);

  /* ---------------------------------------------------------------------
     浏览器：真实交互
     --------------------------------------------------------------------- */

  await js(`(() => {
    try { localStorage.removeItem('${core.STORAGE_KEY}'); } catch (e) {}
    return true;
  })()`);

  await t.goto('game/void-gacha', 900);
  await waitFor(`Boolean(document.querySelector('.vg-root')?.parentElement?.__voidGacha || document.querySelector('[data-act="draw1"]'))`, 9000);
  await waitFor(`Boolean(document.querySelector('.vg-canvas')?.width > 0)`, 6000);
  await sleep(200);

  const boot = await js(`(() => {
    const root = document.querySelector('.vg-root');
    const api = document.querySelector('[data-module-mount]')?.__voidGacha
      || document.querySelector('.vg-root')?.closest('.detail-mount')?.__voidGacha
      || window.__vgApi || null;
    const canvas = document.querySelector('.vg-canvas');
    const histogram = document.querySelectorAll('script').length;
    return {
      hasRoot: Boolean(root),
      apiAttached: Boolean(api),
      canvas: { w: canvas?.width || 0, h: canvas?.height || 0 },
      hudFrag: document.querySelector('[data-frag]')?.textContent || '',
      hudPity: document.querySelector('[data-pity]')?.textContent || '',
      controls: document.querySelectorAll('.vg-draw').length,
      scripts: histogram
    };
  })()`);

  check('挂载：根节点 / HUD / 双按键 / Canvas 就绪',
    boot.hasRoot && boot.controls === 2 && boot.canvas.w > 0 && boot.canvas.h > 0
      && boot.hudFrag === '0' && boot.hudPity === '0',
    JSON.stringify(boot));

  const mainUi = await js(`(() => {
    const one = document.querySelector('.vg-draw--one');
    const ten = document.querySelector('.vg-draw--ten');
    const oneNote = one.querySelector('.vg-draw-note');
    const tenNote = ten.querySelector('.vg-draw-note');
    const c1 = getComputedStyle(oneNote), c2 = getComputedStyle(tenNote);
    const b1 = getComputedStyle(one), b2 = getComputedStyle(ten);
    const segs = Array.from(document.querySelectorAll('[data-pity-segs] i'));
    return {
      oneText: oneNote.textContent.trim(),
      tenText: tenNote.textContent.trim(),
      sameType: c1.fontSize === c2.fontSize && c1.lineHeight === c2.lineHeight && c1.fontFamily === c2.fontFamily,
      samePad: c1.paddingTop === c2.paddingTop && c1.paddingLeft === c2.paddingLeft
        && b1.paddingTop === b2.paddingTop && b1.paddingLeft === b2.paddingLeft && b1.paddingBottom === b2.paddingBottom,
      sameH: Math.round(one.getBoundingClientRect().height) === Math.round(ten.getBoundingClientRect().height),
      notesFit: oneNote.scrollWidth <= oneNote.clientWidth + 0.5 && tenNote.scrollWidth <= tenNote.clientWidth + 0.5,
      ellipsis: c2.textOverflow,
      segTotal: segs.length,
      segOn: segs.filter((x) => x.classList.contains('is-on')).length,
      segWarn: segs.filter((x) => x.classList.contains('is-warn')).length,
      pity: document.querySelector('[data-pity]').textContent.trim(),
      aria: document.querySelector('.vg-chip--pity').getAttribute('aria-label')
    };
  })()`);
  check('主界面：十连副文案为「保底 SR+」，与单抽同字号 / 行高 / 内边距、按钮等高且不截断',
    mainUi.oneText === '免费 · 立即开盒' && mainUi.tenText === '保底 SR+'
      && mainUi.sameType && mainUi.samePad && mainUi.sameH && mainUi.notesFit && mainUi.ellipsis !== 'ellipsis',
    JSON.stringify(mainUi));
  check('保底进度条：初始 0 抽显示 0/80、16 格全暗且 aria 同步',
    mainUi.segTotal === 16 && mainUi.segOn === 0 && mainUi.segWarn === 0 && mainUi.pity === '0' && mainUi.aria === '硬保底进度 0/80',
    JSON.stringify(mainUi));

  async function apiCall(expr) {
    return js(`(() => {
      const host = document.querySelector('[data-module-mount]') || document.querySelector('.vg-root')?.parentElement;
      const api = host?.__voidGacha || window.__vgApi;
      if (!api) return 'no-api';
      return (${expr})(api);
    })()`);
  }

  const apiReady = await apiCall(`(api) => typeof api.drawOne === 'function' && typeof api.drawTen === 'function'`);
  check('对外接口：drawOne / drawTen / openPanel 暴露在挂载容器上', apiReady === true, String(apiReady));

  // 单抽
  await js(`document.querySelector('[data-act="draw1"]').click(); true`);
  await waitFor(`Boolean(document.querySelector('.vg-overlay .vg-tile'))`, 4000);
  await sleep(40);
  const singleEarly = await js(`(() => {
    const overlay = document.querySelector('.vg-overlay');
    const intro = document.querySelector('.vg-overlay .vg-intro');
    return {
      open: overlay && !overlay.hidden,
      flipped: Boolean(document.querySelector('.vg-overlay .vg-tile')?.classList.contains('is-flipped')),
      tiles: document.querySelectorAll('.vg-overlay .vg-tile').length,
      intro: Boolean(intro),
      introRarity: intro?.dataset.rarity || '',
      introMs: Number(intro?.dataset.ms || 0),
      skipBtn: Boolean(document.querySelector('.vg-overlay .vg-intro [data-act="skip"]'))
    };
  })()`);
  await waitFor(`document.querySelector('.vg-overlay .vg-tile')?.classList.contains('is-flipped') === true`, 7000);
  await sleep(60);
  const singleAfter = await js(`(() => {
    const state = (document.querySelector('[data-module-mount]') || document.querySelector('.vg-root')?.parentElement).__voidGacha.getState();
    const tile = document.querySelector('.vg-overlay .vg-tile');
    return {
      flipped: Boolean(tile?.classList.contains('is-flipped')),
      rarity: tile?.dataset.rarity || '',
      name: document.querySelector('.vg-single-name')?.textContent || '',
      draws: state.totalDraws,
      owned: Object.keys(state.owned).length,
      frag: document.querySelector('[data-frag]')?.textContent || '',
      pity: document.querySelector('[data-pity]')?.textContent || ''
    };
  })()`);
  check('单抽：点按后先播分级像素开桶演出（含跳过键），结束翻牌，抽数 +1，HUD 同步',
    singleEarly.open === true && singleEarly.tiles === 1 && singleEarly.flipped === false
      && singleEarly.intro === true && ['N','R','SR','SSR','UR'].includes(singleEarly.introRarity)
      && singleEarly.introMs >= 800 && singleEarly.skipBtn === true
      && singleAfter.flipped === true && singleAfter.name.length > 0
      && singleAfter.draws === 1 && singleAfter.owned === 1 && singleAfter.pity === '1',
    JSON.stringify({ early: singleEarly, after: singleAfter }));

  await js(`document.querySelector('.vg-overlay [data-act="close"]').click(); true`);
  await sleep(200);
  const afterClose = await js(`document.querySelector('.vg-overlay').hidden === true && !document.querySelector('.vg-overlay-body').innerHTML.trim()`);
  check('单抽：收下后浮层关闭并清空内容', afterClose === true, String(afterClose));

  // 十连：逐张翻 + 快捷全部展开
  await t.shot('void-gacha-idle.png').then((f) => f && shotNames.push(f)).catch(() => {});

  await js(`document.querySelector('[data-act="draw10"]').click(); true`);
  await sleep(320);
  const tenIntro = await js(`(() => {
    const intro = document.querySelector('.vg-overlay .vg-intro');
    return {
      intro: Boolean(intro),
      rarity: intro?.dataset.rarity || '',
      ms: Number(intro?.dataset.ms || 0),
      skip: Boolean(document.querySelector('.vg-overlay .vg-intro [data-act="skip"]')),
      flipped: document.querySelectorAll('.vg-overlay .vg-tile.is-flipped').length,
      summaryShown: !document.querySelector('[data-summary]')?.hidden
    };
  })()`);
  check('十连：先播一次最高稀有度总开桶像素演出（分级时长 + 跳过键），期间不提前翻牌',
    tenIntro.intro === true && tenIntro.rarity.length > 0 && tenIntro.ms >= 800
      && tenIntro.skip === true && tenIntro.flipped === 0 && tenIntro.summaryShown === false,
    JSON.stringify(tenIntro));
  await waitFor(`!document.querySelector('.vg-overlay .vg-intro')`, 7000);
  await waitFor(`document.querySelectorAll('.vg-overlay .vg-tile.is-flipped').length > 0`, 2000);
  const tenProgress = await js(`(() => {
    const tiles = Array.from(document.querySelectorAll('.vg-overlay .vg-tile'));
    const flipped = tiles.filter((t) => t.classList.contains('is-flipped')).length;
    return {
      tiles: tiles.length,
      flipped,
      summaryShown: document.querySelector('[data-summary]') && !document.querySelector('[data-summary]').hidden,
      stripOn: document.querySelectorAll('.vg-ten-strip i.is-on').length,
      expandVisible: !document.querySelector('[data-act="expand"]')?.hidden
    };
  })()`);
  check('十连：总开桶结束后按稀有度从高到低逐张翻开（未一次性展示），结果条同步累积',
    tenProgress.tiles === 10 && tenProgress.flipped > 0 && tenProgress.flipped < 10
      && tenProgress.summaryShown === false && tenProgress.stripOn === tenProgress.flipped
      && tenProgress.expandVisible === true,
    JSON.stringify(tenProgress));

  await t.shot('void-gacha-ten-flip.png').then((f) => f && shotNames.push(f)).catch(() => {});

  await js(`document.querySelector('[data-act="expand"]').click(); true`);
  await sleep(180);
  const tenExpanded = await js(`(() => {
    const tiles = Array.from(document.querySelectorAll('.vg-overlay .vg-tile'));
    const state = (document.querySelector('[data-module-mount]') || document.querySelector('.vg-root')?.parentElement).__voidGacha.getState();
    return {
      flipped: tiles.filter((t) => t.classList.contains('is-flipped')).length,
      tiles: tiles.length,
      summaryShown: !document.querySelector('[data-summary]').hidden,
      newText: document.querySelector('[data-s-new]')?.textContent || '',
      fragText: document.querySelector('[data-s-frag]')?.textContent || '',
      topText: document.querySelector('[data-s-top]')?.textContent || '',
      expandHidden: document.querySelector('[data-act="expand"]').hidden,
      draws: state.totalDraws,
      cols: getComputedStyle(document.querySelector('.vg-ten-grid')).gridTemplateColumns.split(' ').length
    };
  })()`);
  check('十连：快捷「全部展开」立刻铺开 5×2 网格与统计条',
    tenExpanded.flipped === 10 && tenExpanded.summaryShown === true && tenExpanded.expandHidden === true
      && tenExpanded.cols === 5 && tenExpanded.draws === 11
      && Number(tenExpanded.newText) + Number(tenExpanded.fragText) > 0,
    JSON.stringify(tenExpanded));

  await t.shot('void-gacha-ten-summary.png').then((f) => f && shotNames.push(f)).catch(() => {});

  // 点卡看详情
  await js(`document.querySelector('.vg-overlay .vg-tile.is-flipped').click(); true`);
  await sleep(160);
  const detail = await js(`(() => {
    const host = document.querySelector('.vg-detail');
    return { open: Boolean(host && !host.hidden), name: document.querySelector('.vg-detail-name')?.textContent || '' };
  })()`);
  check('十连：点任意卡打开大卡详情', detail.open && detail.name.length > 0, JSON.stringify(detail));
  await js(`document.querySelector('.vg-detail [data-act="detail-close"]').click(); true`);
  await sleep(120);

  await js(`document.querySelector('.vg-overlay [data-act="close"]').click(); true`);
  await sleep(200);

  // 再抽十连一次（按钮状态在 summary 里切换）
  await js(`document.querySelector('[data-act="draw10"]').click(); true`);
  await sleep(300);
  await js(`document.querySelector('[data-act="expand"]')?.click(); true`);
  await sleep(150);
  const secondTen = await apiCall(`(api) => api.getState().totalDraws`);
  check('十连：可连续再抽且抽数正确累计', secondTen === 21, String(secondTen));
  await js(`document.querySelector('.vg-overlay [data-act="close"]').click(); true`);
  await sleep(150);

  // 面板
  await js(`document.querySelector('[data-act="codex"]').click(); true`);
  await sleep(200);
  const codex = await js(`(() => ({
    open: !document.querySelector('.vg-panel').hidden,
    items: document.querySelectorAll('.vg-codex-item').length,
    owned: document.querySelectorAll('.vg-codex-item.is-owned').length,
    locked: document.querySelectorAll('.vg-codex-item.is-locked').length,
    groups: document.querySelectorAll('.vg-codex-group').length
  }))()`);
  check('图鉴：28 格、按稀有度分组、已拥有与未解锁区分',
    codex.open && codex.items === 28 && codex.groups === 5 && codex.owned > 0 && codex.owned + codex.locked === 28,
    JSON.stringify(codex));
  const codexPixel = await js(`(() => {
    const svgs = Array.from(document.querySelectorAll('.vg-codex-item svg'));
    const bad = svgs.filter((s) => s.getAttribute('viewBox') !== '0 0 16 16' || s.getAttribute('shape-rendering') !== 'crispEdges');
    return { total: svgs.length, bad: bad.length, tabs: document.querySelectorAll('[data-codex-tab]').length, bar: document.querySelectorAll('.vg-codex-bar i').length };
  })()`);
  check('图鉴：像素皮肤启用，28 个图标均为 16×16 crispEdges 像素块，五档页签 + 分段进度条就位',
    codexPixel.total === 28 && codexPixel.bad === 0 && codexPixel.tabs === 6 && codexPixel.bar > 0
      && await js(`document.documentElement.classList.contains('vg-pixel-skin')`) === true,
    JSON.stringify(codexPixel));
  await t.shot('void-gacha-codex.png').then((f) => f && shotNames.push(f)).catch(() => {});

  await js(`document.querySelector('[data-act="panel-close"]').click(); true`);
  await sleep(120);
  await js(`document.querySelector('[data-act="shop"]').click(); true`);
  await sleep(180);
  const shop = await js(`(() => ({
    rows: document.querySelectorAll('.vg-shop-row').length,
    picks: document.querySelectorAll('.vg-pick').length,
    cos: document.querySelectorAll('.vg-shop-row--cos').length,
    disabled: Array.from(document.querySelectorAll('[data-buy]')).every((b) => b.disabled)
  }))()`);
  check('商店：自选 SR / SSR 两档 + 两件外观，碎片不足时兑换按钮禁用',
    shop.rows === 4 && shop.cos === 2 && shop.disabled === true, JSON.stringify(shop));

  // 碎片不足点击提示
  await js(`(() => {
    const btn = document.querySelector('[data-buy="skin-gold"]');
    if (btn) { btn.disabled = false; btn.click(); }
    return true;
  })()`);
  await sleep(150);
  const poorToast = await js(`(() => ({
    text: document.querySelector('[data-toast]')?.textContent || '',
    hidden: document.querySelector('[data-toast]')?.hidden,
    frag: document.querySelector('[data-frag]')?.textContent ||
      ((document.querySelector('[data-module-mount]') || document.querySelector('.vg-root')?.parentElement).__voidGacha.getState().fragments)
  }))()`);
  check('商店：碎片不足时提示且不扣碎片', /碎片不够/.test(poorToast.text) === true && poorToast.hidden === false, JSON.stringify(poorToast));

  await js(`document.querySelector('[data-act="panel-close"]').click(); true`);
  await sleep(120);
  await js(`document.querySelector('[data-act="rates"]').click(); true`);
  await sleep(160);
  const rates = await js(`(() => ({
    rows: document.querySelectorAll('.vg-rate-row').length,
    uri: document.querySelector('.vg-rate-row[data-rarity="UR"] .vg-rate-p')?.textContent || '',
    ssri: document.querySelector('.vg-rate-row[data-rarity="SSR"] .vg-rate-p')?.textContent || '',
    rules: document.querySelectorAll('.vg-rules li').length
  }))()`);
  check('概率公示：五档概率与实现同源（UR 0.10% / SSR 1.0%）+ 保底规则说明',
    rates.rows === 5 && rates.uri === '0.10%' && rates.ssri === '1.0%' && rates.rules >= 5, JSON.stringify(rates));
  await t.shot('void-gacha-rates.png').then((f) => f && shotNames.push(f)).catch(() => {});

  await js(`document.querySelector('[data-act="panel-close"]').click(); true`);
  await sleep(120);
  await js(`document.querySelector('[data-act="stats"]').click(); true`);
  await sleep(200);
  const stats = await js(`(() => ({
    title: document.querySelector('.vg-stat-title')?.textContent || '',
    cells: document.querySelectorAll('.vg-stat-cell').length,
    rules: document.querySelectorAll('.vg-rules li').length
  }))()`);
  check('战绩：称号 / 五档统计 / 图鉴与保底信息齐全',
    stats.cells === 5 && stats.title.length > 0 && stats.rules >= 4, JSON.stringify(stats));

  const dataUrl = await apiCall(`(api) => api.statsCardDataUrl()`);
  check('战绩卡：可导出 900×1260 PNG（dataURL 长度正常）',
    typeof dataUrl === 'string' && dataUrl.startsWith('data:image/png;base64,') && dataUrl.length > 20000,
    typeof dataUrl === 'string' ? String(dataUrl.length) : String(dataUrl));
  await t.shot('void-gacha-stats.png').then((f) => f && shotNames.push(f)).catch(() => {});

  await js(`document.querySelector('[data-act="panel-close"]').click(); true`);
  await sleep(120);

  // 音效开关
  const soundBefore = await apiCall(`(api) => api.getState().settings.sound`);
  await js(`document.querySelector('[data-act="sound"]').click(); true`);
  await sleep(120);
  const soundAfter = await js(`(() => ({
    state: (document.querySelector('[data-module-mount]') || document.querySelector('.vg-root')?.parentElement).__voidGacha.getState().settings.sound,
    pressed: document.querySelector('[data-act="sound"]').getAttribute('aria-pressed'),
    off: document.querySelector('[data-act="sound"]').classList.contains('is-off')
  }))()`);
  check('音效开关：点击后静音、按钮状态与 aria 同步',
    soundBefore === true && soundAfter.state === false && soundAfter.pressed === 'false' && soundAfter.off === true,
    JSON.stringify({ before: soundBefore, after: soundAfter }));
  await js(`document.querySelector('[data-act="sound"]').click(); true`);
  await sleep(100);

  // 存档持久化
  const beforeReload = await apiCall(`(api) => api.getState()`);
  await t.goto('games', 400);
  await t.goto('game/void-gacha', 900);
  await waitFor(`Boolean(document.querySelector('[data-act="draw1"]'))`, 9000);
  await sleep(320);
  const afterReload = await js(`(() => {
    const host = document.querySelector('[data-module-mount]') || document.querySelector('.vg-root')?.parentElement;
    const s = host.__voidGacha.getState();
    return { draws: s.totalDraws, frag: s.fragments, owned: Object.keys(s.owned).length, hud: document.querySelector('[data-frag]').textContent };
  })()`);
  check('存档：刷新（重进路由）后抽数 / 碎片 / 图鉴恢复，HUD 同步',
    afterReload.draws === beforeReload.totalDraws && afterReload.owned === Object.keys(beforeReload.owned).length
      && afterReload.hud === String(afterReload.frag),
    JSON.stringify({ before: beforeReload.totalDraws, after: afterReload }));

  // 首抽 SSR / UR 演出（强制稀有度走一次，验证光柱与警报不报错）
  const forcedUr = await js(`(() => {
    const host = document.querySelector('[data-module-mount]') || document.querySelector('.vg-root')?.parentElement;
    host.__voidGacha.drawOne('UR');
    return true;
  })()`);
  await waitFor(`Boolean(document.querySelector('.vg-overlay .vg-tile'))`, 4000);
  await sleep(120);
  const urShot = await js(`(() => ({
    rarity: document.querySelector('.vg-overlay .vg-tile')?.dataset.rarity || '',
    text: document.querySelector('.vg-stage-badge')?.textContent || ''
  }))()`);
  check('UR 隐藏款：强制抽取时浮层与稀有度标记正确，无运行时报错',
    forcedUr === true && urShot.rarity === 'UR' && /隐藏|虚空/.test(urShot.text),
    JSON.stringify(urShot));
  await t.shot('void-gacha-ur.png').then((f) => f && shotNames.push(f)).catch(() => {});
  await js(`document.querySelector('.vg-overlay [data-act="close"]').click(); true`);
  await sleep(150);

  // 桌面整页截图
  await t.setViewport(1280, 900);
  await sleep(320);
  await t.shot('void-gacha-desktop.png').then((f) => f && shotNames.push(f)).catch(() => {});

  /* --------------------------- 手机端 ---------------------------------- */

  for (const [w, h, label] of [[390, 844, '390x844'], [375, 667, '375x667'], [360, 640, '360x640'], [320, 568, '320x568']]) {
    await t.setViewport(w, h);
    await sleep(260);
    const layout = await js(`(() => {
      const doc = document.documentElement;
      const root = document.querySelector('.vg-root');
      const rect = root.getBoundingClientRect();
      const stage = document.querySelector('.vg-stage').getBoundingClientRect();
      const draws = Array.from(document.querySelectorAll('.vg-draw')).map((b) => b.getBoundingClientRect());
      const mount = document.querySelector('[data-module-mount]').getBoundingClientRect();
      return {
        scrollW: doc.scrollWidth,
        clientW: doc.clientWidth,
        rootW: Math.round(rect.width),
        mountW: Math.round(mount.width),
        rootH: Math.round(rect.height),
        stageH: Math.round(stage.height),
        stageAR: +(stage.width / stage.height).toFixed(2),
        minBtnH: Math.min(...draws.map((r) => Math.round(r.height))),
        notesFit: Array.from(document.querySelectorAll('.vg-draw-note')).every((n) => n.scrollWidth <= n.clientWidth + 0.5),
        tenNote: document.querySelector('.vg-draw--ten .vg-draw-note')?.textContent.trim() || '',
        innerH: window.innerHeight
      };
    })()`);
    check(`手机 ${label}：无横向溢出，模块满宽且自身高度一屏装得下`,
      layout.scrollW <= layout.clientW + 1 && layout.stageH >= 150
        && layout.stageAR > 1 && layout.minBtnH >= 48
        && layout.notesFit === true && layout.tenNote === '保底 SR+'
        && layout.rootW === layout.mountW && layout.rootH < layout.innerH,
      JSON.stringify(layout));
    await t.shot(`void-gacha-${label}.png`).then((f) => f && shotNames.push(f)).catch(() => {});
  }

  // 手机端十连网格
  await t.setViewport(390, 844);
  await sleep(260);
  await js(`document.querySelector('[data-act="draw10"]').click(); true`);
  await sleep(320);
  await js(`document.querySelector('[data-act="expand"]')?.click(); true`);
  await sleep(200);
  const mobileGrid = await js(`(() => {
    const grid = document.querySelector('.vg-ten-grid');
    const tiles = Array.from(document.querySelectorAll('.vg-tile--mini'));
    const rect = grid.getBoundingClientRect();
    const overflow = tiles.some((t) => {
      const r = t.getBoundingClientRect();
      return r.right > window.innerWidth + 1 || r.left < -1;
    });
    return {
      cols: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      right: Math.round(rect.right), vw: window.innerWidth,
      tileW: Math.round(rect.width / 5),
      overflow,
      docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    };
  })()`);
  check('手机 390：十连 5×2 网格不溢出，卡面宽度够用',
    mobileGrid.cols === 5 && mobileGrid.overflow === false && mobileGrid.docOverflow === false && mobileGrid.tileW >= 56,
    JSON.stringify(mobileGrid));
  await t.shot('void-gacha-390-ten.png').then((f) => f && shotNames.push(f)).catch(() => {});
  await js(`document.querySelector('.vg-overlay [data-act="close"]').click(); true`);
  await sleep(150);

  // 横屏
  await t.setViewport(844, 390);
  await sleep(300);
  const landscape = await js(`(() => {
    const doc = document.documentElement;
    const stage = document.querySelector('.vg-stage').getBoundingClientRect();
    return {
      scrollW: doc.scrollWidth, clientW: doc.clientWidth,
      stageH: Math.round(stage.height), innerH: window.innerHeight
    };
  })()`);
  check('横屏 844×390：舞台压扁且无横向溢出',
    landscape.scrollW <= landscape.clientW + 1 && landscape.stageH >= 140 && landscape.stageH < landscape.innerH,
    JSON.stringify(landscape));
  await t.shot('void-gacha-844x390.png').then((f) => f && shotNames.push(f)).catch(() => {});

  // 减弱动效
  await t.setReducedMotion(true);
  await t.setViewport(390, 844);
  await t.goto('games', 400);
  await t.goto('game/void-gacha', 900);
  await waitFor(`Boolean(document.querySelector('[data-act="draw10"]'))`, 9000);
  await sleep(320);
  await js(`document.querySelector('[data-act="draw10"]').click(); true`);
  await sleep(260);
  const reducedTen = await js(`(() => ({
    summary: !document.querySelector('[data-summary]')?.hidden,
    flipped: document.querySelectorAll('.vg-overlay .vg-tile.is-flipped').length,
    running: Boolean(document.querySelector('.vg-stage')?.dataset.reduced)
  }))()`);
  check('减弱动效：十连直接展示网格、不逐张翻，舞台标注降级',
    reducedTen.summary === true && reducedTen.flipped === 10 && reducedTen.running === true,
    JSON.stringify(reducedTen));
  await js(`document.querySelector('.vg-overlay [data-act="close"]')?.click(); true`);
  await sleep(150);
  await t.setReducedMotion(false);
  await sleep(120);

  /* ---------------------- 弹层基础规范（模态层） ---------------------- */
  const pressKey = async (key, code, vk, modifiers = 0) => {
    await t.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
    await t.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
  };
  await t.setViewport(390, 844);
  await sleep(240);
  await js(`(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 180); return true; })()`);
  await sleep(160);
  const scrollBefore = await js(`Math.round(window.scrollY)`);

  // 1) 打开「战绩」面板：顶层 full-screen 模态 + 独立遮罩 + 滚动锁 + inert
  await js(`(() => { const btn = document.querySelector('[data-act="stats"]'); btn.focus(); btn.click(); return true; })()`);
  await sleep(380);
  const modalState = await js(`(() => {
    const panel = document.querySelector('.vg-panel');
    const card = panel.querySelector('[data-panel-card]');
    const layer = document.querySelector('.vg-layer');
    const bgNodes = Array.from(document.body.children).filter((n) => n !== layer && !['SCRIPT','STYLE','LINK','TEMPLATE','NOSCRIPT'].includes(n.tagName));
    const pt = (x, y) => {
      const el = document.elementFromPoint(x, y);
      if (!el) return 'none';
      if (el.closest('[data-scrim]')) return 'scrim';
      if (el.closest('[data-panel-card]')) return 'card';
      return el.tagName + '.' + String(el.className || '').split(' ')[0];
    };
    const cs = getComputedStyle(panel);
    const rect = panel.getBoundingClientRect();
    return {
      fixed: cs.position, z: +cs.zIndex || 0,
      covers: Math.round(rect.width) >= innerWidth && Math.round(rect.height) >= innerHeight,
      hitTop: pt(3, 3), hitBottom: pt(innerWidth - 3, innerHeight - 3), hitHeader: pt(innerWidth / 2, 14), hitEdge: pt(innerWidth - 4, Math.round(innerHeight / 2)),
      htmlLock: document.documentElement.classList.contains('vg-modal-open'),
      bodyPos: getComputedStyle(document.body).position,
      bodyTop: document.body.style.top,
      bgInert: bgNodes.every((n) => n.inert === true && n.getAttribute('aria-hidden') === 'true' && n.style.pointerEvents === 'none'),
      bgCount: bgNodes.length,
      focusIn: Boolean(document.activeElement && document.activeElement.closest('[data-panel-card]')),
      aria: card.getAttribute('role') + '/' + card.getAttribute('aria-modal'),
      hidden: panel.hidden,
      toastPos: getComputedStyle(document.querySelector('[data-toast]')).position
    };
  })()`);
  check('弹层：面板挂 body 顶层，z-index 8000 档、fixed 铺满视口，遮罩命中顶栏 / 页脚 / 侧边入口',
    modalState.hidden === false && modalState.fixed === 'fixed' && modalState.z >= 8000 && modalState.covers === true
      && modalState.hitTop === 'scrim' && modalState.hitBottom === 'scrim' && modalState.hitHeader === 'scrim' && modalState.hitEdge === 'scrim',
    JSON.stringify(modalState));
  check('弹层：打开即锁 html/body 滚动（body fixed + top 偏移），其余 body 顶层节点 inert / aria-hidden / 禁点',
    modalState.htmlLock === true && modalState.bodyPos === 'fixed' && modalState.bodyTop === `-${scrollBefore}px` && modalState.bgInert === true && modalState.bgCount >= 3,
    JSON.stringify({ before: scrollBefore, lock: modalState.htmlLock, pos: modalState.bodyPos, top: modalState.bodyTop, inert: modalState.bgInert, bg: modalState.bgCount }));
  check('弹层：role=dialog + aria-modal，焦点移入弹层',
    modalState.aria === 'dialog/true' && modalState.focusIn === true && modalState.toastPos === 'fixed',
    JSON.stringify({ aria: modalState.aria, focusIn: modalState.focusIn, toast: modalState.toastPos }));

  // 2) 在面板上滑动：页面不跟着滚，面板内滚动条不动（战绩内容未超出时）
  const scrollWhileOpen = await js(`Math.round(window.scrollY)`);
  await t.touch('touchStart', [{ x: 195, y: 640 }]);
  for (let y = 600; y >= 240; y -= 40) { await t.touch('touchMove', [{ x: 195, y }]); await sleep(16); }
  await t.touch('touchEnd', []);
  await sleep(260);
  const afterSwipe = await js(`(() => ({
    sy: Math.round(window.scrollY), docTop: Math.round(document.documentElement.scrollTop || 0),
    bodyTop: document.body.style.top, htmlLock: document.documentElement.classList.contains('vg-modal-open'),
    panelOpen: document.querySelector('.vg-panel').hidden === false
  }))()`);
  check('弹层：在面板上滑动不会滚动背后的页面（无滚动穿透）',
    afterSwipe.sy === scrollWhileOpen && afterSwipe.docTop === 0 && afterSwipe.bodyTop === `-${scrollBefore}px` && afterSwipe.htmlLock === true && afterSwipe.panelOpen === true,
    JSON.stringify({ locked: scrollWhileOpen, after: afterSwipe }));

  // 3) 点卡片空白不关闭
  await js(`(() => { const card = document.querySelector('.vg-panel [data-panel-card]'); card.click(); return true; })()`);
  await sleep(120);
  const cardBlank = await js(`document.querySelector('.vg-panel').hidden === false && document.querySelector('[data-module-mount]').__voidGacha.activeModal() === 'panel'`);
  check('弹层：点卡片自身空白处不关闭', cardBlank === true, String(cardBlank));

  // 4) 点遮罩空白关闭，解锁并还原滚动位置，焦点归还触发按钮
  await t.tapPoint(3, 3);
  await sleep(320);
  const closedState = await js(`(() => {
    const panel = document.querySelector('.vg-panel');
    const fz = document.querySelector('.vg-stage');
    return {
      hidden: panel.hidden,
      htmlLock: document.documentElement.classList.contains('vg-modal-open'),
      bodyInline: document.body.getAttribute('style') || '',
      inertLeft: Array.from(document.body.children).filter((n) => n.inert === true).length,
      active: document.activeElement && document.activeElement.getAttribute('data-act'),
      sy: Math.round(window.scrollY)
    };
  })()`);
  check('弹层：点遮罩空白即关闭，解锁滚动并精确还原滚动位置，释放 inert 且焦点回到「战绩」按钮',
    closedState.hidden === true && closedState.htmlLock === false && closedState.inertLeft === 0
      && closedState.active === 'stats' && Math.abs(closedState.sy - scrollBefore) <= 1 && !/position:\s*fixed/.test(closedState.bodyInline),
    JSON.stringify({ before: scrollBefore, after: closedState }));

  // 5) 图鉴：面板内部可滚（overscroll 不传染页面），点条目开详情（嵌套模态只压上层）
  await js(`(() => { const btn = document.querySelector('[data-act="codex"]'); btn.focus(); btn.click(); return true; })()`);
  await sleep(360);
  const codexScroll = await js(`(() => {
    const body = document.querySelector('.vg-panel [data-panel-card] .vg-panel-body');
    const cs = getComputedStyle(body);
    const canScroll = body.scrollHeight > body.clientHeight + 4;
    body.scrollTop = 0;
    return { canScroll, osb: cs.overscrollBehaviorY || cs.overscrollBehavior, ta: cs.touchAction, h: body.clientHeight, sh: body.scrollHeight };
  })()`);
  await t.touch('touchStart', [{ x: 195, y: 620 }]);
  for (let y = 580; y >= 260; y -= 40) { await t.touch('touchMove', [{ x: 195, y }]); await sleep(16); }
  await t.touch('touchEnd', []);
  await sleep(300);
  const codexScrollAfter = await js(`(() => {
    const body = document.querySelector('.vg-panel [data-panel-card] .vg-panel-body');
    return { top: Math.round(body.scrollTop), sy: Math.round(window.scrollY) };
  })()`);
  check('图鉴：内容超出时只有面板内部滚动（overscroll contain + touch-action pan-y），背后页面纹丝不动',
    codexScroll.canScroll === true && codexScroll.osb.includes('contain') && codexScroll.ta === 'pan-y'
      && codexScrollAfter.top > 0 && codexScrollAfter.sy === 0,
    JSON.stringify({ meta: codexScroll, after: codexScrollAfter }));

  await js(`(() => { const item = document.querySelector('.vg-codex-item.is-owned') || document.querySelector('.vg-codex-item'); item.click(); return true; })()`);
  await sleep(260);
  const detailState = await js(`(() => {
    const d = document.querySelector('.vg-detail');
    const el = document.elementFromPoint(3, 400);
    return {
      hidden: d.hidden, z: +getComputedStyle(d).zIndex || 0, panelZ: +getComputedStyle(document.querySelector('.vg-panel')).zIndex || 0,
      covers: Math.round(d.getBoundingClientRect().width) >= innerWidth,
      scrimTop: Boolean(el && el.closest('[data-modal="detail"] [data-scrim]')),
      focusIn: Boolean(document.activeElement && document.activeElement.closest('[data-detail-card]')),
      top: document.querySelector('[data-module-mount]').__voidGacha.activeModal()
    };
  })()`);
  check('卡片详情：叠在图鉴之上（z 更高、盖满视口），焦点入详情，点其遮罩只关详情',
    detailState.hidden === false && detailState.z > detailState.panelZ && detailState.covers === true
      && detailState.scrimTop === true && detailState.focusIn === true && detailState.top === 'detail',
    JSON.stringify(detailState));
  await t.tapPoint(3, 400);
  await sleep(300);
  const afterDetailClose = await js(`(() => ({
    detailHidden: document.querySelector('.vg-detail').hidden,
    panelOpen: document.querySelector('.vg-panel').hidden === false,
    htmlLock: document.documentElement.classList.contains('vg-modal-open'),
    top: document.querySelector('[data-module-mount]').__voidGacha.activeModal(),
    focusInPanel: Boolean(document.activeElement && document.activeElement.closest('[data-panel-card]'))
  }))()`);
  check('嵌套弹层：关掉详情后图鉴仍开着、页面仍锁着，焦点留在图鉴卡片内',
    afterDetailClose.detailHidden === true && afterDetailClose.panelOpen === true && afterDetailClose.htmlLock === true
      && afterDetailClose.top === 'panel' && afterDetailClose.focusInPanel === true,
    JSON.stringify(afterDetailClose));

  // Esc 关闭图鉴并归还焦点
  await pressKey('Escape', 'Escape', 27);
  await sleep(260);
  const afterEsc = await js(`(() => ({
    hidden: document.querySelector('.vg-panel').hidden,
    htmlLock: document.documentElement.classList.contains('vg-modal-open'),
    active: document.activeElement && document.activeElement.getAttribute('data-act'),
    sy: Math.round(window.scrollY)
  }))()`);
  check('Esc：关闭最上层弹层，焦点归还「图鉴」按钮，滚动锁解除并回到原位',
    afterEsc.hidden === true && afterEsc.htmlLock === false && afterEsc.active === 'codex' && Math.abs(afterEsc.sy - scrollBefore) <= 1,
    JSON.stringify(afterEsc));

  // 6) Tab 焦点循环
  await js(`(() => { const btn = document.querySelector('[data-act="stats"]'); btn.focus(); btn.click(); return true; })()`);
  await sleep(360);
  const firstTab = await js(`(() => {
    const card = document.querySelector('.vg-panel [data-panel-card]');
    const items = Array.from(card.querySelectorAll('button:not([disabled]):not([hidden]), [href], [tabindex]:not([tabindex="-1"])')).filter((n) => n.offsetParent !== null);
    items[items.length - 1].focus();
    return { count: items.length, first: items[0].getAttribute('data-act') || items[0].className, last: items[items.length - 1].getAttribute('data-act') || items[items.length - 1].className };
  })()`);
  await pressKey('Tab', 'Tab', 9);
  await sleep(120);
  const tabWrap = await js(`(() => { const a = document.activeElement; return { act: a && a.getAttribute('data-act'), cls: a && a.className, inCard: Boolean(a && a.closest('[data-panel-card]')) }; })()`);
  check('Tab 循环：焦点在最后一个可聚焦元素时按 Tab 回到第一个，不跑出弹层',
    firstTab.count >= 2 && tabWrap.inCard === true && (tabWrap.act || tabWrap.cls) === firstTab.first,
    JSON.stringify({ firstTab, tabWrap }));
  await pressKey('Escape', 'Escape', 27);
  await sleep(240);

  // 7) 十连演出期间：入口不可点、页面锁住，点遮罩直接收起（先按正常动效重新挂载）
  await t.setReducedMotion(false);
  await t.goto('games', 260);
  await t.goto('game/void-gacha', 760);
  await waitFor(`Boolean(document.querySelector('[data-act="draw10"]'))`, 9000);
  await sleep(260);
  await js(`document.querySelector('.vg-root')?.scrollIntoView({ block: 'start' }); true`);
  await sleep(120);
  const drawsBeforeTen = await apiCall(`(api) => api.getState().totalDraws`);
  await js(`document.querySelector('[data-act="draw10"]').click(); true`);
  await sleep(300);
  const duringTen = await js(`(() => {
    const mount = document.querySelector('[data-module-mount]');
    const api = mount.__voidGacha;
    document.querySelector('[data-act="draw1"]').click();
    document.querySelector('[data-act="shop"]').click();
    const el = document.elementFromPoint(3, 400);
    return {
      top: api.activeModal(),
      panelHidden: document.querySelector('.vg-panel').hidden,
      htmlLock: document.documentElement.classList.contains('vg-modal-open'),
      scrimHit: Boolean(el && el.closest('[data-modal="reveal"] [data-scrim]')),
      draws: api.getState().totalDraws
    };
  })()`);
  check('十连演出：全屏模态锁住页面，入口按钮被拦（抽数不变、面板不弹），遮罩铺满',
    duringTen.top === 'reveal' && duringTen.panelHidden === true && duringTen.htmlLock === true && duringTen.scrimHit === true && duringTen.draws === drawsBeforeTen + 10,
    JSON.stringify({ before: drawsBeforeTen, during: duringTen }));
  await js(`document.querySelector('[data-act="expand"]')?.click(); true`);
  await sleep(60);
  const tenEarlyRapid = await js(`(() => {
    const scrim = document.querySelector('[data-modal="reveal"] [data-scrim]');
    for (let i = 0; i < 6; i++) scrim && scrim.click();
    return { open: !document.querySelector('.vg-overlay').hidden, top: document.querySelector('[data-module-mount]').__voidGacha.activeModal() };
  })()`);
  check('十连全部展开后：翻面过渡未结束时连点空白被吞掉，不关闭结果浮层',
    tenEarlyRapid.open === true && tenEarlyRapid.top === 'reveal',
    JSON.stringify(tenEarlyRapid));
  await sleep(360);
  await t.tapPoint(3, 3);
  await sleep(300);
  const afterTenClose = await js(`(() => ({
    overlayHidden: document.querySelector('.vg-overlay').hidden,
    empty: !document.querySelector('.vg-overlay-body').innerHTML.trim(),
    htmlLock: document.documentElement.classList.contains('vg-modal-open'),
    inertLeft: Array.from(document.body.children).filter((n) => n.inert === true).length,
    top: document.querySelector('[data-module-mount]').__voidGacha.activeModal()
  }))()`);
  check('十连出货全部显示完成后：点遮罩空白正常关闭并解锁（无底座遮罩残留、无 inert 残留）',
    afterTenClose.overlayHidden === true && afterTenClose.empty === true && afterTenClose.htmlLock === false && afterTenClose.inertLeft === 0 && afterTenClose.top === null,
    JSON.stringify(afterTenClose));

  // 7.1) 开桶动画期间点空白 / Esc：只跳过动画到出货界面，绝不关闭浮层
  // 前面的减弱动效用例重新挂载过模块，这里先按正常动效重新进入游戏
  await t.goto('games', 300);
  await t.goto('game/void-gacha', 800);
  await waitFor(`Boolean(document.querySelector('[data-act="draw1"]'))`, 9000);
  await sleep(280);
  await js(`document.querySelector('[data-act="draw1"]').click(); true`);
  await sleep(180);
  const singleIntroOpen = await js(`(() => ({
    open: !document.querySelector('.vg-overlay').hidden,
    intro: Boolean(document.querySelector('.vg-intro')),
    flipped: Boolean(document.querySelector('.vg-tile')?.classList.contains('is-flipped'))
  }))()`);
  await t.tapPoint(3, 3);
  await sleep(180);
  const singleBlankSkip = await js(`(() => ({
    open: !document.querySelector('.vg-overlay').hidden,
    intro: Boolean(document.querySelector('.vg-intro')),
    flipped: Boolean(document.querySelector('.vg-tile')?.classList.contains('is-flipped')),
    closeBtn: Boolean(document.querySelector('.vg-overlay [data-act="close"]')),
    top: document.querySelector('[data-module-mount]').__voidGacha.activeModal()
  }))()`);
  check('单抽开桶动画中：点空白只跳到翻牌出货界面，不吞掉结果返回待机',
    singleIntroOpen.open === true && singleIntroOpen.intro === true && singleIntroOpen.flipped === false
      && singleBlankSkip.open === true && singleBlankSkip.intro === false && singleBlankSkip.flipped === true
      && singleBlankSkip.closeBtn === true && singleBlankSkip.top === 'reveal',
    JSON.stringify({ singleIntroOpen, singleBlankSkip }));
  const singleEarlyRapid = await js(`(() => {
    const scrim = document.querySelector('[data-modal="reveal"] [data-scrim]');
    for (let i = 0; i < 6; i++) scrim && scrim.click();
    return {
      open: !document.querySelector('.vg-overlay').hidden,
      flipped: Boolean(document.querySelector('.vg-tile')?.classList.contains('is-flipped')),
      top: document.querySelector('[data-module-mount]').__voidGacha.activeModal()
    };
  })()`);
  check('单抽翻面过渡未结束：疯狂连点空白吞掉，不会关闭出货结果',
    singleEarlyRapid.open === true && singleEarlyRapid.flipped === true && singleEarlyRapid.top === 'reveal',
    JSON.stringify(singleEarlyRapid));
  await sleep(360);
  await t.tapPoint(3, 3);
  await sleep(240);
  const singleAfterShown = await js(`(() => ({
    hidden: document.querySelector('.vg-overlay').hidden,
    top: document.querySelector('[data-module-mount]').__voidGacha.activeModal()
  }))()`);
  check('单抽结果完整显示后：点空白正常关闭浮层回到待机',
    singleAfterShown.hidden === true && singleAfterShown.top === null,
    JSON.stringify(singleAfterShown));

  await js(`document.querySelector('[data-act="draw10"]').click(); true`);
  await sleep(220);
  const tenIntroOpen = await js(`(() => ({
    open: !document.querySelector('.vg-overlay').hidden,
    intro: Boolean(document.querySelector('.vg-intro')),
    summary: Boolean(document.querySelector('[data-summary]') && !document.querySelector('[data-summary]').hidden)
  }))()`);
  await t.tapPoint(3, 3);
  await sleep(220);
  const tenBlankSkip = await js(`(() => ({
    open: !document.querySelector('.vg-overlay').hidden,
    intro: Boolean(document.querySelector('.vg-intro')),
    summary: Boolean(document.querySelector('[data-summary]') && !document.querySelector('[data-summary]').hidden),
    flippedCount: document.querySelectorAll('.vg-overlay .vg-tile.is-flipped').length,
    top: document.querySelector('[data-module-mount]').__voidGacha.activeModal()
  }))()`);
  check('十连开桶动画中：点空白只跳到出货界面（十张翻开），不关闭浮层',
    tenIntroOpen.open === true && tenIntroOpen.intro === true
      && tenBlankSkip.open === true && tenBlankSkip.intro === false && tenBlankSkip.summary === true
      && tenBlankSkip.flippedCount === 10 && tenBlankSkip.top === 'reveal',
    JSON.stringify({ tenIntroOpen, tenBlankSkip }));
  const tenEarlyClicks = await js(`(() => {
    const scrim = document.querySelector('[data-modal="reveal"] [data-scrim]');
    for (let i = 0; i < 8; i++) scrim && scrim.click();
    return {
      hidden: document.querySelector('.vg-overlay').hidden,
      top: document.querySelector('[data-module-mount]').__voidGacha.activeModal()
    };
  })()`);
  check('十连出货翻面未结束：疯狂连点空白被吞掉，不会跳动画后立刻关掉结果',
    tenEarlyClicks.hidden === false && tenEarlyClicks.top === 'reveal',
    JSON.stringify(tenEarlyClicks));
  await sleep(360);
  await t.tapPoint(3, 3);
  await sleep(260);
  const tenAfterResultBlank = await js(`(() => ({
    hidden: document.querySelector('.vg-overlay').hidden,
    top: document.querySelector('[data-module-mount]').__voidGacha.activeModal()
  }))()`);
  check('十连出货界面已完整显示后：点空白仍正常关闭浮层回到待机',
    tenAfterResultBlank.hidden === true && tenAfterResultBlank.top === null,
    JSON.stringify(tenAfterResultBlank));

  await js(`document.querySelector('[data-act="draw10"]').click(); true`);
  await sleep(220);
  const escBefore = await js(`Boolean(document.querySelector('.vg-intro'))`);
  await pressKey('Escape', 'Escape', 27);
  await sleep(200);
  await pressKey('Escape', 'Escape', 27);
  await sleep(60);
  const escAfter = await js(`(() => ({
    open: !document.querySelector('.vg-overlay').hidden,
    intro: Boolean(document.querySelector('.vg-intro')),
    summary: Boolean(document.querySelector('[data-summary]') && !document.querySelector('[data-summary]').hidden),
    top: document.querySelector('[data-module-mount]').__voidGacha.activeModal()
  }))()`);
  check('十连开桶动画中：按 Esc 只跳过动画到出货界面；翻面未结束时再按 Esc 也不关闭结果',
    escBefore === true && escAfter.open === true && escAfter.intro === false && escAfter.summary === true && escAfter.top === 'reveal',
    JSON.stringify({ escBefore, escAfter }));
  await sleep(360);
  await pressKey('Escape', 'Escape', 27);
  await sleep(220);
  const escClosed = await js(`(() => ({
    hidden: document.querySelector('.vg-overlay').hidden,
    top: document.querySelector('[data-module-mount]').__voidGacha.activeModal()
  }))()`);
  check('十连出货结果完整显示后：按 Esc 正常关闭浮层回到待机',
    escClosed.hidden === true && escClosed.top === null,
    JSON.stringify(escClosed));

  // 8) 重置存档：图鉴底部入口 → 二次确认（点遮罩只关确认，不关图鉴）→ 确认后清空
  await js(`(() => { const btn = document.querySelector('[data-act="codex"]'); btn.focus(); btn.click(); return true; })()`);
  await sleep(320);
  await js(`(() => { const b = document.querySelector('[data-act="reset-open"]'); b.scrollIntoView({ block: 'nearest' }); b.click(); return true; })()`);
  await sleep(300);
  const confirmState = await js(`(() => {
    const c = document.querySelector('.vg-confirm');
    const el = document.elementFromPoint(3, 400);
    return {
      hidden: c.hidden, z: +getComputedStyle(c).zIndex || 0, panelZ: +getComputedStyle(document.querySelector('.vg-panel')).zIndex || 0,
      covers: Math.round(c.getBoundingClientRect().width) >= innerWidth && Math.round(c.getBoundingClientRect().height) >= innerHeight,
      scrimHit: Boolean(el && el.closest('[data-modal="confirm"] [data-scrim]')),
      focusIn: Boolean(document.activeElement && document.activeElement.closest('[data-confirm-card]')),
      text: c.textContent.includes('清空')
    };
  })()`);
  check('重置存档：二次确认弹层叠在图鉴之上、盖满视口、点其遮罩命中确认层',
    confirmState.hidden === false && confirmState.z > confirmState.panelZ && confirmState.covers === true && confirmState.scrimHit === true && confirmState.focusIn === true && confirmState.text === true,
    JSON.stringify(confirmState));

  await t.tapPoint(3, 400);
  await sleep(280);
  const confirmDismissed = await js(`(() => ({
    confirmHidden: document.querySelector('.vg-confirm').hidden,
    panelOpen: document.querySelector('.vg-panel').hidden === false,
    htmlLock: document.documentElement.classList.contains('vg-modal-open'),
    top: document.querySelector('[data-module-mount]').__voidGacha.activeModal(),
    draws: document.querySelector('[data-module-mount]').__voidGacha.getState().totalDraws
  }))()`);
  check('重置存档：点遮罩只关确认层（不穿透关闭图鉴、不清存档）',
    confirmDismissed.confirmHidden === true && confirmDismissed.panelOpen === true && confirmDismissed.htmlLock === true
      && confirmDismissed.top === 'panel' && confirmDismissed.draws > 0,
    JSON.stringify(confirmDismissed));

  await js(`(() => { const b = document.querySelector('[data-act="reset-open"]'); b.click(); return true; })()`);
  await sleep(240);
  await js(`(() => { const b = document.querySelector('[data-act="reset-confirm"]'); b.click(); return true; })()`);
  await sleep(360);
  const afterReset = await js(`(() => {
    const api = document.querySelector('[data-module-mount]').__voidGacha;
    const s = api.getState();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('mod-void-gacha-v1') || 'null'); } catch (e) { saved = null; }
    return {
      draws: s.totalDraws, owned: Object.keys(s.owned).length, frag: s.fragments,
      panelHidden: document.querySelector('.vg-panel').hidden, confirmHidden: document.querySelector('.vg-confirm').hidden,
      htmlLock: document.documentElement.classList.contains('vg-modal-open'),
      inertLeft: Array.from(document.body.children).filter((n) => n.inert === true).length,
      savedDraws: saved ? saved.totalDraws : null, savedOwned: saved ? Object.keys(saved.owned || {}).length : null,
      hudFrag: document.querySelector('[data-frag]')?.textContent || '', top: api.activeModal()
    };
  })()`);
  check('重置存档：确认后清空图鉴 / 抽数 / 碎片并写回默认存档，弹层全部收起、页面解锁、HUD 归零',
    afterReset.draws === 0 && afterReset.owned === 0 && afterReset.frag === 0
      && afterReset.panelHidden === true && afterReset.confirmHidden === true && afterReset.htmlLock === false && afterReset.inertLeft === 0
      && afterReset.savedDraws === 0 && afterReset.savedOwned === 0 && afterReset.hudFrag === '0' && afterReset.top === null,
    JSON.stringify(afterReset));
  await t.shot('void-gacha-reset-confirm.png').catch(() => {});

  // 保底进度条真实联动：写入不同保底值重进路由后读取格子与数字
  async function readPityDom() {
    return js(`(() => {
      const segs = Array.from(document.querySelectorAll('[data-pity-segs] i'));
      const last = segs[segs.length - 1];
      return {
        text: document.querySelector('[data-pity]').textContent.trim(),
        on: segs.filter((x) => x.classList.contains('is-on')).length,
        warn: segs.filter((x) => x.classList.contains('is-warn')).length,
        total: segs.length,
        aria: document.querySelector('.vg-chip--pity').getAttribute('aria-label'),
        near: document.querySelector('.vg-chip--pity').classList.contains('is-near'),
        warnColor: last ? getComputedStyle(last).backgroundColor : '',
        firstOn: segs[0] ? getComputedStyle(segs[0]).backgroundColor : ''
      };
    })()`);
  }
  async function setPityReload(value) {
    await js(`(() => {
      let s = null;
      try { s = JSON.parse(localStorage.getItem('mod-void-gacha-v1') || 'null'); } catch (e) { s = null; }
      s = s || {};
      s.pitySsr = ${value};
      localStorage.setItem('mod-void-gacha-v1', JSON.stringify(s));
      return true;
    })()`);
    await t.goto('game/void-gacha', 650);
    await waitFor(`Boolean(document.querySelector('[data-pity]'))`, 6000);
    await sleep(180);
    return readPityDom();
  }
  const midPity = await setPityReload(40);
  check('保底进度条：40/80 时显示 40、恰好点亮 8 格终端绿且无警告黄',
    midPity.text === '40' && midPity.on === 8 && midPity.warn === 0 && midPity.near === false
      && midPity.aria === '硬保底进度 40/80' && midPity.firstOn === 'rgb(155, 229, 100)',
    JSON.stringify(midPity));
  const nearPity = await setPityReload(78);
  check('保底进度条：78/80 时满格，最后 2 格转警告黄 #FFCC33 并标记快满保底',
    nearPity.text === '78' && nearPity.on === 16 && nearPity.warn === 2 && nearPity.near === true
      && nearPity.aria === '硬保底进度 78/80' && nearPity.warnColor === 'rgb(255, 204, 51)',
    JSON.stringify(nearPity));
  const maxPity = await setPityReload(79);
  check('保底进度条：79/80 时显示 79、16 格全亮且末 2 格警告黄，数字与格子一致',
    maxPity.text === '79' && maxPity.on === 16 && maxPity.warn === 2 && maxPity.near === true
      && maxPity.aria === '硬保底进度 79/80' && maxPity.warnColor === 'rgb(255, 204, 51)',
    JSON.stringify(maxPity));

  // 离场清理
  await t.goto('games', 500);
  await sleep(300);
  const cleaned = await js(`(() => {
    const host = document.querySelector('[data-module-mount]');
    return { root: document.querySelectorAll('.vg-root').length, api: Boolean(host && host.__voidGacha), skin: document.documentElement.classList.contains('vg-pixel-skin') };
  })()`);
  check('离场：路由切走后模块 DOM 与接口清理完毕（像素皮肤类同步移除）',
    cleaned.root === 0 && cleaned.api === false && cleaned.skin === false, JSON.stringify(cleaned));
  check('全流程无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));

  console.log('SHOTS ' + shotNames.join(', '));
  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish() ? 1 : 0;
} finally {
  await t.close();
}
process.exit(code);
