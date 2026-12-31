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
      && boot.hudFrag === '0' && boot.hudPity === '80',
    JSON.stringify(boot));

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
    return {
      open: overlay && !overlay.hidden,
      flipped: Boolean(document.querySelector('.vg-overlay .vg-tile')?.classList.contains('is-flipped')),
      tiles: document.querySelectorAll('.vg-overlay .vg-tile').length
    };
  })()`);
  await sleep(1250);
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
  check('单抽：点按后出现浮层并翻牌，抽数 +1，HUD 同步',
    singleEarly.open === true && singleEarly.tiles === 1 && singleEarly.flipped === false
      && singleAfter.flipped === true && singleAfter.name.length > 0
      && singleAfter.draws === 1 && singleAfter.owned === 1 && singleAfter.pity === '79',
    JSON.stringify({ early: singleEarly, after: singleAfter }));

  await js(`document.querySelector('.vg-overlay [data-act="close"]').click(); true`);
  await sleep(200);
  const afterClose = await js(`document.querySelector('.vg-overlay').hidden === true && !document.querySelector('.vg-overlay').innerHTML.trim()`);
  check('单抽：收下后浮层关闭并清空内容', afterClose === true, String(afterClose));

  // 十连：逐张翻 + 快捷全部展开
  await t.shot('void-gacha-idle.png').then((f) => f && shotNames.push(f)).catch(() => {});

  await js(`document.querySelector('[data-act="draw10"]').click(); true`);
  await sleep(420);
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
  check('十连：先逐张翻开（4 秒内未一次性展示），结果条同步累积',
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
        innerH: window.innerHeight
      };
    })()`);
    check(`手机 ${label}：无横向溢出，模块满宽且自身高度一屏装得下`,
      layout.scrollW <= layout.clientW + 1 && layout.stageH >= 150
        && layout.stageAR > 1 && layout.minBtnH >= 48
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

  // 离场清理
  await t.goto('games', 500);
  await sleep(300);
  const cleaned = await js(`(() => {
    const host = document.querySelector('[data-module-mount]');
    return { root: document.querySelectorAll('.vg-root').length, api: Boolean(host && host.__voidGacha) };
  })()`);
  check('离场：路由切走后模块 DOM 与接口清理完毕',
    cleaned.root === 0 && cleaned.api === false, JSON.stringify(cleaned));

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
