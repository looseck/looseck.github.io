/**
 * 乱数游艺厅（rng-arcade）回归：
 * 1. 元数据单一数据源（RNG_TOOLS）字段完整，9 台机台 JS/CSS 与封面文件齐全；
 * 2. 工具箱列表出现第 4 张卡片「乱数游艺厅」并保留 TOOL_03 小工具舱；
 * 3. 桌面机台墙：9 台机台、分类筛选、懒加载舞台单开/返回、地址栏与标题同步；
 * 4. 9 台机台深链 #tool/rng-arcade/<id> 逐一挂载，只加载自身样式；
 * 5. 每台核心玩法交互出结果（老虎机、转盘、运势翻牌、骰子硬币、机选一注、分组抽签、黑暗料理、电子刮刮乐、赛博名片）；
 * 6. 非法子路径回退机台墙；
 * 7. 命令面板索引 9 台机台并能直达；
 * 8. 手机 390 / 320 视口无横向溢出，桌面减弱动效直接出结果。
 * 运行：node tests/random-arcade.test.mjs --chrome <path>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestSite, sleep } from './helpers/browser.mjs';
import { RNG_TOOLS, TOOLS } from '../data.js';
import {
  PRIZES, AUTO_REVEAL_COVERAGE, pickPrizeIndex, createScratchMask,
  markScratchCircle, markScratchLine, scratchCoverage
} from '../modules/tools/rng-arcade/scratch-card.js';
import { parseTags, buildSignature, cardSerial, TEMPLATES } from '../modules/tools/rng-arcade/card-forge.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const t = await launchTestSite({ name: 'random-arcade' });
const { js, waitFor, check } = t;
let code = 1;

const TOOL_ROOTS = {
  'what-to-eat': '.mod-wte',
  'fate-wheel': '.mod-fw',
  'daily-fortune': '.mod-df',
  'neon-dice': '.mod-nd',
  'lucky-pick': '.mod-lp',
  'team-shuffle': '.mod-ts',
  'dark-kitchen': '.mod-dk',
  'scratch-card': '.mod-sc',
  'card-forge': '.mod-cf',
  'praise-roast': '.mod-pr',
  'energy-convert': '.mod-ec',
  'e-waste-id': '.mod-et',
  buzzword: '.mod-bz'
};

const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);

// Instruments Web Audio (before the first gesture) so headless Chrome can prove
// the engine creates zero contexts on load and real synthesis nodes on actions.
const installAudioProbe = () => js(`(() => {
  window.__sfxProbe = { ctx: 0, osc: 0, buf: 0 };
  const Orig = window.AudioContext || window.webkitAudioContext;
  if (!Orig) return false;
  if (!window.__sfxProbeWrapped) {
    window.__sfxProbeWrapped = true;
    const Wrapped = function(...args) {
      const c = new Orig(...args);
      window.__sfxProbe.ctx += 1;
      window.__sfxCtx = c;
      return c;
    };
    Wrapped.prototype = Orig.prototype;
    window.AudioContext = Wrapped;
    const proto = Orig.prototype;
    const origOsc = proto.createOscillator;
    proto.createOscillator = function() {
      window.__sfxProbe.osc += 1;
      return origOsc.apply(this, arguments);
    };
    const origBuf = proto.createBufferSource;
    proto.createBufferSource = function() {
      window.__sfxProbe.buf += 1;
      return origBuf.apply(this, arguments);
    };
  }
  return true;
})()`);
const resetAudioProbe = () => js(`(() => {
  if (window.__sfxProbe) window.__sfxProbe = { ctx: 0, osc: 0, buf: 0 };
  return window.__sfxProbe;
})()`);

try {
  // ---------- 1. 静态契约 ----------
  const metaProblems = [];
  const seenIds = new Set();
  for (const item of RNG_TOOLS) {
    for (const field of ['id', 'title', 'code', 'category', 'desc', 'summary', 'paletteSubtitle', 'source', 'sourceBadge', 'sourceLabel']) {
      if (typeof item[field] !== 'string' || !item[field].trim()) metaProblems.push(`${item.id || '?'}.${field}`);
    }
    if (!Array.isArray(item.tags) || !item.tags.length) metaProblems.push(`${item.id}.tags`);
    if (!Array.isArray(item.aliases) || !item.aliases.length) metaProblems.push(`${item.id}.aliases`);
    if (item.source !== 'local') metaProblems.push(`${item.id}.source`);
    if (!['food', 'decision', 'luck', 'create'].includes(item.category)) metaProblems.push(`${item.id}.category`);
    if (!TOOL_ROOTS[item.id]) metaProblems.push(`${item.id}.rootSelector`);
    if (seenIds.has(item.id)) metaProblems.push(`${item.id}.duplicate`);
    seenIds.add(item.id);
    if (!fs.existsSync(path.join(ROOT, 'modules/tools/rng-arcade', `${item.id}.js`))) metaProblems.push(`${item.id}.js-missing`);
    if (!fs.existsSync(path.join(ROOT, 'modules/tools/rng-arcade', `${item.id}.css`))) metaProblems.push(`${item.id}.css-missing`);
  }
  const shellSource = fs.readFileSync(path.join(ROOT, 'modules/tools/rng-arcade.js'), 'utf8');
  const singleSource = /RNG_TOOLS\.map/.test(shellSource) && /RNG_TOOL_ASSETS/.test(shellSource)
    && !/Object\.freeze\(\[\s*\{\s*id:\s*'what-to-eat'/.test(shellSource);
  const toolEntry = TOOLS.find((item) => item.id === 'rng-arcade');
  check('元数据单一数据源：RNG_TOOLS 13 项字段完整，JS/CSS 与封面文件齐全',
    RNG_TOOLS.length === 13 && metaProblems.length === 0 && singleSource
      && toolEntry && toolEntry.status === 'available' && toolEntry.accent === '#c58bff'
      && fs.existsSync(path.join(ROOT, toolEntry.cover)),
    JSON.stringify({ problems: metaProblems, singleSource, count: RNG_TOOLS.length }));

  // ---------- 1b. 新机台纯函数契约 ----------
  const totalWeight = PRIZES.reduce((sum, prize) => sum + prize.weight, 0);
  let cursor = 0;
  let prizeBoundsOk = true;
  for (const prize of PRIZES) {
    for (const roll of [cursor, cursor + prize.weight - 1]) {
      if (PRIZES[pickPrizeIndex(roll)].id !== prize.id) prizeBoundsOk = false;
    }
    cursor += prize.weight;
  }
  const mask = createScratchMask();
  const maskEmpty = scratchCoverage(mask) === 0;
  markScratchCircle(mask, 100, 60, 400, 250, 24);
  const afterDot = scratchCoverage(mask);
  for (let row = 0; row < 10; row += 1) markScratchLine(mask, 12, 18 + row * 23, 388, 18 + row * 23, 400, 250, 24);
  const afterLines = scratchCoverage(mask);
  const scratchPureOk = totalWeight === 100 && prizeBoundsOk && PRIZES.some((p) => p.id === 'whale')
    && AUTO_REVEAL_COVERAGE === 0.55 && maskEmpty && afterDot > 0 && afterDot < 0.2 && afterLines >= AUTO_REVEAL_COVERAGE && afterLines <= 1;
  const parsedTags = parseTags('赛博, 摸鱼、糖果 #隐藏款 第五个');
  const signature = buildSignature({ nickname: '大肥鱼', status: '摸鱼中', tags: '赛博, 摸鱼', kaomoji: '(˘ω˘)' });
  const forgePureOk = TEMPLATES.map((item) => item.id).join(',') === 'terminal,ticket,badge,portrait'
    && parsedTags.length === 4 && parsedTags[3] === '隐藏款'
    && signature === '大肥鱼\n摸鱼中\n#赛博 #摸鱼\n(˘ω˘)'
    && /^[0-9A-F]{6}$/.test(cardSerial('大肥鱼')) && cardSerial('大肥鱼') === cardSerial('大肥鱼');
  check('新机台纯函数：刮刮乐权重 100、奖项边界、涂层覆盖率与自动揭晓阈值正确；名片标签/签名/编号解析正确',
    scratchPureOk && forgePureOk,
    JSON.stringify({ totalWeight, prizeBoundsOk, maskEmpty, afterDot, afterLines, parsedTags, signature, forgePureOk }));

  // ---------- 2. 工具箱列表入口 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tools', 500);
  await waitFor(`document.querySelectorAll('#tool-list .module-card').length === 6`, 7000);
  const listState = await js(`(() => {
    const cards = [...document.querySelectorAll('#tool-list .module-card')];
    const card = cards.find((item) => item.querySelector('a[href="#tool/rng-arcade"]'));
    if (!card) return { found: false, count: cards.length };
    const img = card.querySelector('.module-card__img');
    return {
      found: true,
      count: cards.length,
      title: card.querySelector('.module-card__title')?.textContent || '',
      href: card.querySelector('a[href="#tool/rng-arcade"]')?.getAttribute('href') || '',
      accent: card.style.getPropertyValue('--accent').trim(),
      index: card.querySelector('.module-card__index')?.textContent || '',
      cover: img?.getAttribute('src') || '',
      coverOk: Boolean(img && img.complete && img.naturalWidth > 0),
      hasMiniBay: Boolean(cards.find((item) => item.querySelector('a[href="#tool/mini-bay"]')))
    };
  })()`);
  check('工具箱第 4 张卡片：乱数游艺厅标题、强调色、封面与入口路由正确',
    listState.found && listState.count === 6 && listState.title === '乱数游艺厅'
      && listState.href === '#tool/rng-arcade' && listState.accent === '#c58bff'
      && listState.cover === 'assets/covers/rng-arcade.svg' && listState.coverOk && listState.hasMiniBay,
    JSON.stringify(listState));

  // ---------- 3. 桌面机台墙与筛选 ----------
  await t.goto('tool/rng-arcade', 600);
  const wallReady = await waitFor(`document.querySelectorAll('.mod-rng-cabinet').length === 13
    && Boolean(document.querySelector('link[href*="rng-arcade.css"]'))`, 8000);
  const wall = await js(`(() => {
    const root = document.querySelector('.mod-rng-root');
    const cards = [...root.querySelectorAll('.mod-rng-cabinet')];
    const host = root.querySelector('[data-rng-host]');
    return {
      hash: location.hash,
      title: document.title,
      count: cards.length,
      ids: cards.map((card) => card.dataset.rngOpen),
      featured: cards.filter((card) => card.classList.contains('mod-rng-cabinet--featured')).map((card) => card.dataset.rngOpen),
      categories: [...root.querySelectorAll('[data-rng-filter]')].map((btn) => btn.dataset.rngFilter),
      countLabel: root.querySelector('[data-rng-count]')?.textContent || '',
      wallHidden: root.querySelector('[data-rng-wall]').hidden,
      stageHidden: root.querySelector('[data-rng-stage]').hidden,
      hostContainer: getComputedStyle(host).containerType,
      error: Boolean(root.querySelector('.mod-rng-error'))
    };
  })()`);
  check('桌面机台墙：13 台机台、今天吃什么跨列主推、筛选齐备且舞台默认收起',
    wallReady && wall.hash === '#tool/rng-arcade' && wall.title === '乱数游艺厅 · looseck'
      && wall.count === 13 && wall.ids.join(',') === RNG_TOOLS.map((item) => item.id).join(',')
      && wall.featured.join(',') === 'what-to-eat' && wall.categories.join(',') === 'all,food,decision,luck,create'
      && wall.countLabel === '13' && !wall.wallHidden && wall.stageHidden && !wall.error,
    JSON.stringify(wall));

  const visibleIds = () => js(`(() => [...document.querySelectorAll('.mod-rng-cabinet')].filter((card) => !card.hidden).map((card) => card.dataset.rngOpen))()`);
  const filterCount = () => js(`document.querySelector('[data-rng-count]')?.textContent || ''`);
  const filters = {};
  for (const cat of ['food', 'decision', 'luck', 'create', 'all']) {
    await click(`[data-rng-filter="${cat}"]`);
    await sleep(140);
    filters[cat] = { ids: await visibleIds(), count: await filterCount() };
  }
  check('分类筛选：吃喝 2 台、决策 3 台、运气 4 台、整活 4 台，恢复全部 13 台',
    filters.food.ids.join(',') === 'what-to-eat,dark-kitchen' && filters.food.count === '2'
      && filters.decision.ids.join(',') === 'fate-wheel,neon-dice,team-shuffle' && filters.decision.count === '3'
      && filters.luck.ids.join(',') === 'daily-fortune,lucky-pick,scratch-card,e-waste-id' && filters.luck.count === '4'
      && filters.create.ids.join(',') === 'card-forge,praise-roast,energy-convert,buzzword' && filters.create.count === '4'
      && filters.all.ids.length === 13 && filters.all.count === '13',
    JSON.stringify(filters));

  // ---------- 4. 点击机台 → 懒加载舞台单开 ----------
  await click('[data-rng-open="what-to-eat"]');
  const opened = await waitFor(`(() => {
    const host = document.querySelector('[data-rng-host]');
    return host && host.dataset.tool === 'what-to-eat' && host.dataset.state === 'ready' && Boolean(host.querySelector('.mod-wte'));
  })()`, 8000);
  const openedState = await js(`(() => {
    const root = document.querySelector('.mod-rng-root');
    const stage = root.querySelector('[data-rng-stage]');
    const card = root.querySelector('[data-rng-open="what-to-eat"]');
    return {
      hash: location.hash,
      title: document.title,
      wallHidden: root.querySelector('[data-rng-wall]').hidden,
      stageHidden: stage.hidden,
      stageTitle: root.querySelector('[data-rng-stage-title]')?.textContent || '',
      styleLinks: [...document.querySelectorAll('link[data-rng-tool-style]')].map((link) => link.dataset.rngToolStyle),
      expanded: card?.getAttribute('aria-expanded') || '',
      activeInsideStage: stage.contains(document.activeElement)
    };
  })()`);
  check('点击机台：机台墙收起、舞台单开，深链与标题同步，仅加载该机台样式',
    opened && openedState.hash === '#tool/rng-arcade/what-to-eat'
      && openedState.title === '今天吃什么 · 乱数游艺厅 · looseck'
      && openedState.wallHidden && !openedState.stageHidden && openedState.stageTitle === '今天吃什么'
      && openedState.expanded === 'true' && openedState.activeInsideStage
      && openedState.styleLinks.length === 1 && /what-to-eat\.css/.test(openedState.styleLinks[0]),
    JSON.stringify(openedState));

  // ---------- 5. 今天吃什么：老虎机动效 + 结果 + 历史 + 自定义菜单 ----------
  await click('[data-spin]');
  await sleep(120);
  const spinningState = await js(`({
    disabled: document.querySelector('[data-spin]').disabled,
    rolling: Boolean(document.querySelector('.mod-wte-reel.is-rolling')),
    state: document.querySelector('[data-result]').dataset.state
  })`);
  const spun = await waitFor(`document.querySelector('[data-result]')?.dataset.state === 'done'`, 3000);
  const spinResult = await js(`({
    text: document.querySelector('[data-result]')?.textContent || '',
    reels: [...document.querySelectorAll('.mod-wte-reel')].map((reel) => reel.textContent),
    recent: document.querySelectorAll('.mod-wte-recent__item').length,
    copyDisabled: document.querySelector('[data-copy]').disabled,
    spinDisabled: document.querySelector('[data-spin]').disabled
  })`);
  check('今天吃什么：转动时滚轮滚动、按钮禁用，约 840ms 后三个滚轮落定并写入最近记录',
    spinningState.disabled && spinningState.rolling && spinningState.state === 'rolling'
      && spun && /^今天吃：/.test(spinResult.text) && spinResult.reels[1] === spinResult.text.replace('今天吃：', '')
      && spinResult.recent === 1 && !spinResult.copyDisabled && !spinResult.spinDisabled,
    JSON.stringify({ spinningState, spinResult }));

  const customAdded = await js(`(async () => {
    const details = document.querySelector('.mod-wte-menu');
    details.open = true;
    const input = document.querySelector('[data-custom-input]');
    input.value = '外婆的红烧肉';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-custom-add]').click();
    const saved = JSON.parse(localStorage.getItem('mod-rng-what-to-eat-menu-v1') || '[]');
    return {
      chip: Boolean(document.querySelector('[data-cat="自定义"]')),
      saved,
      hint: document.querySelector('[data-custom-hint]')?.textContent || ''
    };
  })()`);
  await click('[data-cat="自定义"]');
  await sleep(120);
  const customCat = await js(`({
    pool: document.querySelector('[data-pool]')?.textContent || '',
    chips: [...document.querySelectorAll('.mod-wte-chip[aria-pressed="true"]')].map((b) => b.textContent)
  })`);
  const customReset = await js(`(() => {
    document.querySelector('[data-custom-reset]').click();
    return {
      chip: Boolean(document.querySelector('[data-cat="自定义"]')),
      saved: JSON.parse(localStorage.getItem('mod-rng-what-to-eat-menu-v1') || '[]').length
    };
  })()`);
  check('今天吃什么：自定义菜单可添加并生成「自定义」分类，清空后恢复默认',
    customAdded.chip && customAdded.saved.join(',') === '外婆的红烧肉'
      && customCat.chips.join(',') === '自定义' && customCat.pool.includes('1 道菜')
      && !customReset.chip && customReset.saved === 0,
    JSON.stringify({ customAdded, customCat, customReset }));

  // ---------- 6. 返回机台墙 ----------
  await click('[data-rng-back]');
  const backToWall = await waitFor(`location.hash === '#tool/rng-arcade'
    && document.title === '乱数游艺厅 · looseck'
    && !document.querySelector('[data-rng-wall]').hidden
    && document.querySelector('[data-rng-stage]').hidden`, 3000);
  const backState = await js(`({
    expanded: document.querySelector('[data-rng-open="what-to-eat"]')?.getAttribute('aria-expanded') || '',
    focusOnCard: document.activeElement === document.querySelector('[data-rng-open="what-to-eat"]'),
    hostChildren: document.querySelector('[data-rng-host]').children.length
  })`);
  check('返回机台墙：地址栏与标题复位、舞台清空并收起、焦点回到原机台',
    backToWall && backState.expanded === 'false' && backState.focusOnCard && backState.hostChildren === 0,
    JSON.stringify(backState));

  // ---------- 7. 9 台机台深链逐一挂载 ----------
  for (const item of RNG_TOOLS) {
    await t.goto(`tool/rng-arcade/${item.id}`, 600);
    const rootSelector = TOOL_ROOTS[item.id];
    const ready = await waitFor(`(() => {
      const host = document.querySelector('[data-rng-host]');
      return location.hash === '#tool/rng-arcade/${item.id}'
        && document.title === '${item.title} · 乱数游艺厅 · looseck'
        && host && host.dataset.tool === '${item.id}' && host.dataset.state === 'ready'
        && Boolean(host.querySelector('${rootSelector}'));
    })()`, 9000);
    const deepState = await js(`({
      hash: location.hash,
      title: document.title,
      stageTitle: document.querySelector('[data-rng-stage-title]')?.textContent || '',
      wallHidden: document.querySelector('[data-rng-wall]').hidden,
      stageHidden: document.querySelector('[data-rng-stage]').hidden,
      styleCount: document.querySelectorAll('link[data-rng-tool-style]').length,
      styleHref: document.querySelector('link[data-rng-tool-style]')?.dataset.rngToolStyle || ''
    })`);
    check(`深链 #tool/rng-arcade/${item.id} 直达「${item.title}」，只加载该机台样式`,
      ready && deepState.stageTitle === item.title && deepState.wallHidden && !deepState.stageHidden
        && deepState.styleCount === 1 && deepState.styleHref.includes(`${item.id}.css`),
      JSON.stringify(deepState));
  }

  // ---------- 8. 各机台核心玩法 ----------
  // 8.1 万能命运转盘
  await t.goto('tool/rng-arcade/fate-wheel', 600);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-fw'))`, 8000);
  const wheelOptions = await js(`(() => {
    const area = document.querySelector('[data-options]');
    area.value = '火锅\\n烤肉\\n寿司';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    return {
      hint: document.querySelector('.mod-fw-hint')?.textContent || '',
      paths: document.querySelectorAll('.mod-fw-svg path').length,
      spinDisabled: document.querySelector('[data-spin]').disabled,
      saved: localStorage.getItem('mod-rng-fate-wheel-options-v1')
    };
  })()`);
  await click('[data-spin]');
  await sleep(150);
  const wheelRolling = await js(`({ state: document.querySelector('[data-result]').dataset.state, disabled: document.querySelector('[data-spin]').disabled })`);
  const wheelDone = await waitFor(`document.querySelector('[data-result]')?.dataset.state === 'done'`, 3500);
  const wheelResult = await js(`({
    text: document.querySelector('[data-result]')?.textContent || '',
    transform: document.querySelector('[data-wheel]').style.transform,
    copyDisabled: document.querySelector('[data-copy]').disabled
  })`);
  check('万能命运转盘：3 个选项切片绘制，转动约 1.4s 后缓出并落在某个选项上',
    wheelOptions.paths === 3 && wheelOptions.hint.includes('3 / 12') && !wheelOptions.spinDisabled
      && wheelOptions.saved.includes('寿司') && wheelRolling.state === 'rolling' && wheelRolling.disabled
      && wheelDone && /^命运说：(火锅|烤肉|寿司)$/.test(wheelResult.text)
      && /rotate\(-?\d+(\.\d+)?deg\)/.test(wheelResult.transform) && !wheelResult.copyDisabled,
    JSON.stringify({ wheelOptions, wheelRolling, wheelResult }));

  // 8.2 今日赛博运势
  await t.goto('tool/rng-arcade/daily-fortune', 600);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-df'))`, 8000);
  await click('[data-draw]');
  const fortuneFlipped = await waitFor(`document.querySelector('[data-card]')?.classList.contains('is-flipped')
    && document.querySelector('[data-card]')?.dataset.state === 'revealed'`, 2500);
  await sleep(650);
  const fortune = await js(`({
    level: document.querySelector('[data-level]')?.textContent || '',
    title: document.querySelector('[data-title]')?.textContent || '',
    text: document.querySelector('[data-text]')?.textContent || '',
    good: document.querySelector('[data-good]')?.textContent || '',
    bad: document.querySelector('[data-bad]')?.textContent || '',
    saved: JSON.parse(localStorage.getItem('mod-rng-daily-fortune-v1') || 'null'),
    drawText: document.querySelector('[data-draw]')?.textContent || '',
    drawDisabled: document.querySelector('[data-draw]')?.disabled,
    copyDisabled: document.querySelector('[data-copy]')?.disabled
  })`);
  await t.goto('tool/rng-arcade/daily-fortune', 600);
  const fortuneAgain = await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready'
    && document.querySelector('[data-draw]')?.disabled === true`, 8000);
  const fortuneReload = await js(`({
    flipped: document.querySelector('[data-card]')?.classList.contains('is-flipped'),
    drawText: document.querySelector('[data-draw]')?.textContent || '',
    level: document.querySelector('[data-level]')?.textContent || '',
    title: document.querySelector('[data-title]')?.textContent || ''
  })`);
  check('今日赛博运势：翻牌约 520ms 揭示签文并写入本地，当天重进直接显示已抽结果',
    fortuneFlipped && fortune.level && fortune.title && fortune.text && fortune.good && fortune.bad
      && fortune.saved && /^\d{4}-\d{2}-\d{2}$/.test(fortune.saved.date) && Number.isInteger(fortune.saved.index)
      && fortune.drawText === '今日已抽' && fortune.drawDisabled && !fortune.copyDisabled
      && fortuneAgain && fortuneReload.flipped && fortuneReload.drawText === '今日已抽'
      && fortuneReload.level === fortune.level && fortuneReload.title === fortune.title,
    JSON.stringify({ fortune, fortuneReload }));

  // 8.3 赛博骰子
  await t.goto('tool/rng-arcade/neon-dice', 600);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-nd'))`, 8000);
  await click('[data-roll]');
  await sleep(130);
  const diceShaking = await js(`({ shaking: document.querySelectorAll('.mod-nd-die.is-shaking').length, disabled: document.querySelector('[data-roll]').disabled })`);
  const diceDone = await waitFor(`document.querySelector('[data-result]')?.dataset.state === 'done'`, 2500);
  const diceResult = await js(`({
    text: document.querySelector('[data-result]')?.textContent || '',
    diceCount: document.querySelectorAll('.mod-nd-die').length,
    values: [...document.querySelectorAll('.mod-nd-die')].map((die) => die.dataset.value || ''),
    pips: [...document.querySelectorAll('.mod-nd-die')].map((die) => die.querySelectorAll('.is-on').length),
    recent: document.querySelectorAll('.mod-nd-recent__chip').length
  })`);
  await click('[data-mode="coin"]');
  await sleep(120);
  await click('[data-roll]');
  await sleep(150);
  const coinFlipping = await js(`Boolean(document.querySelector('.mod-nd-coin.is-flipping'))`);
  const coinDone = await waitFor(`document.querySelector('[data-result]')?.dataset.state === 'done'`, 2500);
  const coinResult = await js(`({
    text: document.querySelector('[data-result]')?.textContent || '',
    face: document.querySelector('.mod-nd-coin')?.textContent || '',
    side: document.querySelector('.mod-nd-coin')?.dataset.side || ''
  })`);
  await click('[data-mode="dice"]');
  await sleep(120);
  await click('[data-count-plus]');
  await sleep(100);
  const diceThree = await js(`({
    label: document.querySelector('[data-count-label]')?.textContent || '',
    count: document.querySelectorAll('.mod-nd-die').length,
    savedCount: localStorage.getItem('mod-rng-neon-dice-count-v1'),
    savedMode: localStorage.getItem('mod-rng-neon-dice-mode-v1')
  })`);
  check('赛博骰子：2 颗抖动约 420ms 落定并显示点数与合计；硬币翻 520ms 出正/反；颗数可加且持久化',
    diceShaking.shaking === 2 && diceShaking.disabled && diceDone
      && /^摇出：\d( \+ \d)+ = \d+$/.test(diceResult.text) && diceResult.diceCount === 2
      && diceResult.pips.every((count, index) => count === Number(diceResult.values[index]))
      && diceResult.recent === 1
      && coinFlipping && coinDone && /^硬币落下：(正面|反面)$/.test(coinResult.text)
      && ['正', '反'].includes(coinResult.face) && ['heads', 'tails'].includes(coinResult.side)
      && diceThree.label === '3 颗' && diceThree.count === 3 && diceThree.savedCount === '3' && diceThree.savedMode === '"dice"',
    JSON.stringify({ diceShaking, diceResult, coinFlipping, coinResult, diceThree }));

  // 8.4 机选一注
  await t.goto('tool/rng-arcade/lucky-pick', 600);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-lp'))`, 8000);
  await click('[data-gen]');
  await sleep(120);
  const lpDropping = await js(`Boolean(document.querySelector('.mod-lp-board.is-dropping'))`);
  const lpDone = await waitFor(`document.querySelector('[data-result]')?.dataset.state === 'done' && !document.querySelector('.mod-lp-board.is-dropping')`, 3000);
  const ssq = await js(`(() => {
    const nums = (cls) => [...document.querySelectorAll('.mod-lp-ball--' + cls)].map((ball) => Number(ball.textContent));
    const red = nums('red'); const blue = nums('blue');
    return {
      text: document.querySelector('[data-result]')?.textContent || '',
      red, blue,
      allNumbers: [...document.querySelectorAll('.mod-lp-ball')].map((ball) => ball.textContent),
      copyDisabled: document.querySelector('[data-copy]')?.disabled,
      disclaimer: document.querySelector('.mod-lp-disclaimer')?.textContent || '',
      stored: Object.keys(localStorage).filter((key) => key.startsWith('mod-rng-lucky-pick'))
    };
  })()`);
  await click('[data-pick-mode="dlt"]');
  await sleep(120);
  const dltEmpty = await js(`({ text: document.querySelector('[data-result]')?.textContent || '', red: document.querySelectorAll('.mod-lp-ball--red').length, blue: document.querySelectorAll('.mod-lp-ball--blue').length, rule: document.querySelector('[data-rule]')?.textContent || '' })`);
  await click('[data-gen]');
  await waitFor(`document.querySelector('[data-result]')?.dataset.state === 'done' && !document.querySelector('.mod-lp-board.is-dropping')`, 3000);
  const dlt = await js(`(() => {
    const nums = (cls) => [...document.querySelectorAll('.mod-lp-ball--' + cls)].map((ball) => Number(ball.textContent));
    return { text: document.querySelector('[data-result]')?.textContent || '', red: nums('red'), blue: nums('blue') };
  })()`);
  const sortedUnique = (list) => list.every((value, index) => index === 0 || value > list[index - 1]);
  check('机选一注：双色球 6 红 1–33 + 1 蓝 1–16，大乐透 5 红 1–35 + 2 蓝 1–12，不重复不落本地存储',
    lpDropping && lpDone && /^双色球：/.test(ssq.text) && ssq.red.length === 6 && ssq.blue.length === 1
      && ssq.red.every((n) => n >= 1 && n <= 33) && sortedUnique(ssq.red)
      && ssq.blue[0] >= 1 && ssq.blue[0] <= 16 && ssq.allNumbers.every((n) => /^\d{2}$/.test(n))
      && !ssq.copyDisabled && ssq.disclaimer.includes('仅供娱乐') && ssq.stored.length === 0
      && dltEmpty.red === 5 && dltEmpty.blue === 2 && dltEmpty.rule.includes('5 个')
      && /^大乐透：/.test(dlt.text) && dlt.red.length === 5 && dlt.blue.length === 2
      && dlt.red.every((n) => n >= 1 && n <= 35) && sortedUnique(dlt.red)
      && dlt.blue.every((n) => n >= 1 && n <= 12) && sortedUnique(dlt.blue),
    JSON.stringify({ lpDropping, ssq, dltEmpty, dlt }));

  // 8.5 随机分组抽签
  await t.goto('tool/rng-arcade/team-shuffle', 600);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-ts'))`, 8000);
  await click('[data-fill-sample]');
  await sleep(100);
  const sampleCount = await js(`document.querySelector('[data-names]').value.split('\\n').filter(Boolean).length`);
  await click('[data-run]');
  await sleep(140);
  const tsRolling = await js(`({ outputHidden: document.querySelector('[data-output]').hidden, runDisabled: document.querySelector('[data-run]').disabled })`);
  const tsPickDone = await waitFor(`Boolean(document.querySelector('.mod-ts-pick__name'))`, 2500);
  const pickOne = await js(`document.querySelector('.mod-ts-pick__name')?.textContent || ''`);
  await js(`(() => { const box = document.querySelector('[data-no-repeat]'); box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  const picks = [];
  for (let i = 0; i < 3; i += 1) {
    await click('[data-run]');
    await sleep(900);
    picks.push(await js(`document.querySelector('.mod-ts-pick__name')?.textContent || ''`));
  }
  const pickHint = await js(`document.querySelector('.mod-ts-hint')?.textContent || ''`);
  const resetShown = await js(`!document.querySelector('[data-reset-pick]').hidden`);
  await click('[data-reset-pick]');
  await sleep(100);
  const afterReset = await js(`({ hidden: document.querySelector('[data-reset-pick]').hidden, hint: document.querySelector('.mod-ts-hint')?.textContent || '' })`);
  await click('[data-ts-mode="team"]');
  await sleep(120);
  await click('[data-run]');
  const teamsDone = await waitFor(`document.querySelectorAll('.mod-ts-team').length === 2 && !document.querySelector('[data-run]').disabled`, 2500);
  await sleep(450);
  const teams = await js(`({
    teams: [...document.querySelectorAll('.mod-ts-team')].map((team) => [...team.querySelectorAll('.mod-ts-chip')].map((chip) => chip.textContent)),
    hint: document.querySelector('.mod-ts-hint')?.textContent || ''
  })`);
  await click('[data-ts-mode="order"]');
  await sleep(120);
  await click('[data-run]');
  const orderDone = await waitFor(`document.querySelectorAll('.mod-ts-order__item').length === 8 && !document.querySelector('[data-run]').disabled`, 2500);
  const orderNames = await js(`[...document.querySelectorAll('.mod-ts-order__name')].map((el) => el.textContent)`);
  check('随机分组抽签：抽一个（含不重复）、分 2 队、排顺序均出结果且名单不串',
    sampleCount === 8 && !tsRolling.outputHidden && tsRolling.runDisabled && tsPickDone && pickOne
      && picks.every((name) => Boolean(name)) && new Set(picks).size === 3
      && pickHint.includes('还剩 5 人') && resetShown && afterReset.hidden && afterReset.hint.includes('还剩 8 人')
      && teamsDone && teams.teams.length === 2
      && teams.teams.every((team) => team.length === 4) && teams.teams.flat().length === 8
      && orderDone && orderNames.length === 8 && new Set(orderNames).size === 8,
    JSON.stringify({ sampleCount, tsRolling, pickOne, picks, pickHint, resetShown, afterReset, teams, orderNames }));

  // 8.6 黑暗料理
  await t.goto('tool/rng-arcade/dark-kitchen', 600);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-dk'))`, 8000);
  await click('[data-cook]');
  await sleep(140);
  const dkCooking = await js(`({ rolling: document.querySelectorAll('.mod-dk-slot.is-rolling').length, disabled: document.querySelector('[data-cook]').disabled })`);
  const dkDone = await waitFor(`document.querySelector('[data-dish]')?.dataset.state === 'done'`, 3000);
  const dkResult = await js(`({
    dish: document.querySelector('[data-dish]')?.textContent || '',
    slots: ['mod', 'method', 'ingredient'].map((key) => document.querySelector('[data-word="' + key + '"]')?.textContent || ''),
    dangerHidden: document.querySelector('[data-danger]').hidden,
    level: document.querySelector('[data-danger]').dataset.level || '',
    stars: document.querySelector('[data-stars]')?.textContent || '',
    comment: document.querySelector('[data-comment]')?.textContent || '',
    commentHidden: document.querySelector('[data-comment]').hidden,
    copyDisabled: document.querySelector('[data-copy]')?.disabled
  })`);
  check('黑暗料理：三格滚动约 700ms 对齐出菜名、危险指数星级与厨师评语',
    dkCooking.rolling === 3 && dkCooking.disabled && dkDone
      && dkResult.dish === `今日黑暗料理：${dkResult.slots.join('')}`
      && !dkResult.dangerHidden && Number(dkResult.level) >= 1 && Number(dkResult.level) <= 5
      && dkResult.stars.length === 5 && (dkResult.stars.match(/★/g) || []).length === Number(dkResult.level)
      && !dkResult.commentHidden && dkResult.comment.length > 4 && !dkResult.copyDisabled,
    JSON.stringify({ dkCooking, dkResult }));

  // 8.7 电子刮刮乐：真实按住拖动刮开 → 自动揭晓 → 换一张
  await t.goto('tools', 450);
  await js(`localStorage.removeItem('mod-rng-scratch-stats-v1'); true`);
  await t.goto('tool/rng-arcade/scratch-card', 600);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-sc'))`, 8000);
  await sleep(260);
  const scratchInitial = await js(`(() => {
    const root = document.querySelector('.mod-sc');
    const canvas = root.querySelector('[data-sc-canvas]');
    const r = canvas.getBoundingClientRect();
    return {
      revealed: root.dataset.revealed,
      title: root.querySelector('[data-sc-title]')?.textContent || '',
      saveDisabled: root.querySelector('[data-sc-save]')?.disabled,
      shareDisabled: root.querySelector('[data-sc-share]')?.disabled,
      revealDisabled: root.querySelector('[data-sc-reveal]')?.disabled,
      canvasW: canvas.width, canvasH: canvas.height, cssW: r.width, cssH: r.height,
      stats: root.querySelector('[data-sc-stats]')?.textContent || '',
      status: root.querySelector('[data-sc-status]')?.textContent || '',
      progress: root.querySelector('[data-sc-progress]')?.textContent || ''
    };
  })()`);
  check('电子刮刮乐初始：涂层 Canvas 按 DPR 就绪、未揭晓、保存与分享禁用、统计为 0',
    scratchInitial.revealed === '0' && scratchInitial.title === '刮开看看'
      && scratchInitial.saveDisabled && scratchInitial.shareDisabled && !scratchInitial.revealDisabled
      && scratchInitial.canvasW >= Math.floor(scratchInitial.cssW) && scratchInitial.cssW > 150 && scratchInitial.cssH > 100
      && scratchInitial.stats === '已刮 0 张 · 彩蛋 0 次' && scratchInitial.status.includes('按住涂层') && scratchInitial.progress === '0%',
    JSON.stringify(scratchInitial));

  const scRect = await js(`(() => { const r = document.querySelector('[data-sc-canvas]').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  for (let row = 0; row < 10; row += 1) {
    const y = scRect.y + scRect.h * (0.07 + row * 0.095);
    const x0 = scRect.x + 10;
    const x1 = scRect.x + scRect.w - 10;
    await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y, button: 'none', buttons: 0 });
    await t.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y, button: 'left', buttons: 1, clickCount: 1 });
    for (let step = 1; step <= 9; step += 1) {
      await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x1 - x0) * step / 9, y, button: 'left', buttons: 1 });
    }
    await t.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y, button: 'left', buttons: 0, clickCount: 1 });
  }
  const scratchRevealed = await waitFor(`document.querySelector('.mod-sc')?.dataset.revealed === '1'`, 3000);
  await sleep(200);
  const scratchAfter = await js(`(() => {
    const root = document.querySelector('.mod-sc');
    const labels = ${JSON.stringify(PRIZES.map((p) => p.label))};
    return {
      revealed: root.dataset.revealed,
      title: root.querySelector('[data-sc-title]')?.textContent || '',
      validPrize: labels.includes(root.querySelector('[data-sc-title]')?.textContent || ''),
      saveDisabled: root.querySelector('[data-sc-save]')?.disabled,
      shareDisabled: root.querySelector('[data-sc-share]')?.disabled,
      revealDisabled: root.querySelector('[data-sc-reveal]')?.disabled,
      stats: root.querySelector('[data-sc-stats]')?.textContent || '',
      progress: root.querySelector('[data-sc-progress]')?.textContent || '',
      canvasCleared: root.querySelector('[data-sc-canvas]')?.classList.contains('is-cleared'),
      stored: JSON.parse(localStorage.getItem('mod-rng-scratch-stats-v1') || '{}'),
      status: root.querySelector('[data-sc-status]')?.textContent || ''
    };
  })()`);
  const expectedEgg = scratchAfter.title === '大肥鱼彩蛋' ? 1 : 0;
  check('电子刮刮乐：手指/鼠标刮开超过 55% 自动揭晓、涂层淡出、统计与本地存储写入、操作按钮状态同步',
    scratchRevealed && scratchAfter.revealed === '1' && scratchAfter.validPrize
      && !scratchAfter.saveDisabled && !scratchAfter.shareDisabled && scratchAfter.revealDisabled
      && scratchAfter.stats === `已刮 1 张 · 彩蛋 ${expectedEgg} 次` && scratchAfter.progress === '100%'
      && scratchAfter.canvasCleared && scratchAfter.stored.played === 1 && scratchAfter.stored.egg === expectedEgg
      && scratchAfter.status.includes('自动揭晓'),
    JSON.stringify(scratchAfter));

  await click('[data-sc-save]');
  const scratchSaved = await waitFor(`(document.querySelector('[data-sc-status]')?.textContent || '').includes('已保存卡片 PNG')`, 3000);
  await click('[data-sc-share]');
  const scratchShared = await waitFor(`(document.querySelector('[data-sc-status]')?.textContent || '').includes('文案') || (document.querySelector('[data-sc-status]')?.textContent || '').includes('复制失败')`, 2500);
  await click('[data-sc-new]');
  await sleep(180);
  const scratchReset = await js(`({
    revealed: document.querySelector('.mod-sc')?.dataset.revealed,
    title: document.querySelector('[data-sc-title]')?.textContent || '',
    saveDisabled: document.querySelector('[data-sc-save]')?.disabled,
    revealDisabled: document.querySelector('[data-sc-reveal]')?.disabled,
    progress: document.querySelector('[data-sc-progress]')?.textContent || '',
    stats: document.querySelector('[data-sc-stats]')?.textContent || ''
  })`);
  check('电子刮刮乐：可保存卡片 PNG、复制分享文案；换一张重置涂层与按钮但保留累计统计',
    scratchSaved && scratchShared && scratchReset.revealed === '0' && scratchReset.title === '刮开看看'
      && scratchReset.saveDisabled && !scratchReset.revealDisabled && scratchReset.progress === '0%'
      && scratchReset.stats === scratchAfter.stats,
    JSON.stringify({ scratchSaved, scratchShared, scratchReset }));

  // 8.8 赛博名片：四模板画布、实时编辑、随机整活、头像上传/移除与 PNG 导出
  await t.goto('tool/rng-arcade/card-forge', 600);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-cf'))`, 8000);
  await sleep(120);
  const cfSignature = () => js(`(() => {
    const c = document.querySelector('[data-cf-canvas]');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4003) sum = (sum + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7) % 1000000007;
    return sum;
  })()`);
  const cfInit = await js(`({
    template: document.querySelector('.mod-cf')?.dataset.template,
    w: document.querySelector('[data-cf-canvas]')?.width,
    h: document.querySelector('[data-cf-canvas]')?.height,
    nickname: document.querySelector('[data-cf-nickname]')?.value,
    status: document.querySelector('[data-cf-status-input]')?.value,
    tags: document.querySelector('[data-cf-tags]')?.value,
    kaomoji: document.querySelector('[data-cf-kaomoji]')?.value,
    avatarClearDisabled: document.querySelector('[data-cf-avatar-clear]')?.disabled,
    statusText: document.querySelector('[data-cf-status]')?.textContent || '',
    tplCount: document.querySelectorAll('[data-cf-template]').length
  })`);
  const sig0 = await cfSignature();
  const cfTplSigs = {};
  for (const item of TEMPLATES) {
    await click(`[data-cf-template="${item.id}"]`);
    await sleep(90);
    cfTplSigs[item.id] = { sig: await cfSignature(), dataset: await js(`document.querySelector('.mod-cf')?.dataset.template`), pressed: await js(`document.querySelector('[data-cf-template="${item.id}"]')?.getAttribute('aria-pressed')`) };
  }
  const distinctSigs = new Set(Object.values(cfTplSigs).map((x) => x.sig)).size;
  check('赛博名片初始与四模板：900×1200 画布非空白，终端 / 票根 / 工牌 / 立绘框切换后画面各不相同且按钮状态同步',
    cfInit.template === 'terminal' && cfInit.w === 900 && cfInit.h === 1200 && cfInit.tplCount === 4
      && cfInit.nickname === '大肥鱼' && cfInit.status.includes('摸鱼') && cfInit.tags.includes('赛博') && cfInit.kaomoji.length > 3
      && cfInit.avatarClearDisabled && cfInit.statusText.includes('选模板')
      && sig0 > 0 && distinctSigs === 4
      && TEMPLATES.every((item) => cfTplSigs[item.id].dataset === item.id && cfTplSigs[item.id].pressed === 'true'),
    JSON.stringify({ cfInit, sig0, cfTplSigs, distinctSigs }));

  await click('[data-cf-template="terminal"]');
  await sleep(80);
  const sigTerminal = await cfSignature();
  await js(`(() => {
    const set = (sel, val) => { const el = document.querySelector(sel); el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('[data-cf-nickname]', '夜行猫猫头');
    set('[data-cf-status-input]', '正在测试新名片');
    set('[data-cf-tags]', '赛博, 霓虹, 整活');
    set('[data-cf-kaomoji]', '(￣▽￣)~*');
    return true;
  })()`);
  await sleep(120);
  const sigEdited = await cfSignature();
  const cfEdited = await js(`({
    nickname: document.querySelector('[data-cf-nickname]')?.value,
    status: document.querySelector('[data-cf-status-input]')?.value,
    statusText: document.querySelector('[data-cf-status]')?.textContent || ''
  })`);
  check('赛博名片：修改昵称 / 状态 / 标签 / 颜文字后画布实时重绘且内容变化',
    cfEdited.nickname === '夜行猫猫头' && cfEdited.status === '正在测试新名片' && sigEdited !== sigTerminal,
    JSON.stringify({ sigTerminal, sigEdited, cfEdited }));

  const cfBeforeRandom = await js(`({
    nickname: document.querySelector('[data-cf-nickname]').value,
    status: document.querySelector('[data-cf-status-input]').value,
    tags: document.querySelector('[data-cf-tags]').value,
    kaomoji: document.querySelector('[data-cf-kaomoji]').value,
    template: document.querySelector('.mod-cf').dataset.template
  })`);
  await click('[data-cf-random]');
  await sleep(140);
  const cfRandom = await js(`({
    nickname: document.querySelector('[data-cf-nickname]').value,
    status: document.querySelector('[data-cf-status-input]').value,
    tags: document.querySelector('[data-cf-tags]').value,
    kaomoji: document.querySelector('[data-cf-kaomoji]').value,
    template: document.querySelector('.mod-cf').dataset.template,
    statusText: document.querySelector('[data-cf-status]').textContent,
    tone: document.querySelector('[data-cf-status]').dataset.tone
  })`);
  const randomChanged = ['nickname', 'status', 'tags', 'kaomoji', 'template'].some((key) => cfRandom[key] !== cfBeforeRandom[key]);
  check('赛博名片：随机整活会装入随机昵称、状态、标签、颜文字与模板，并提示可继续微调',
    randomChanged && cfRandom.statusText.includes('随机灵感已装填') && cfRandom.tone === 'ok',
    JSON.stringify({ cfBeforeRandom, cfRandom, randomChanged }));

  // 头像上传：页内生成一张 32×32 红色 PNG 并塞进 file input
  await click('[data-cf-template="portrait"]');
  await sleep(80);
  const sigNoAvatar = await cfSignature();
  const avatarDataUrl = await js(`(() => {
    const c = document.createElement('canvas'); c.width = 32; c.height = 32;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 32, 32); g.addColorStop(0, '#ff3b6b'); g.addColorStop(1, '#ffd166');
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    x.fillStyle = '#0a1a33'; x.beginPath(); x.arc(16, 16, 9, 0, Math.PI * 2); x.fill();
    return c.toDataURL('image/png');
  })()`);
  await js(`(async () => {
    const data = ${JSON.stringify(avatarDataUrl)};
    const blob = await (await fetch(data)).blob();
    const file = new File([blob], 'test-avatar.png', { type: 'image/png' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.querySelector('[data-cf-avatar]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  const avatarLoaded = await waitFor(`(document.querySelector('[data-cf-avatar-name]')?.textContent || '').includes('test-avatar.png')`, 3000);
  await sleep(160);
  const sigAvatar = await cfSignature();
  const cfAvatar = await js(`({
    name: document.querySelector('[data-cf-avatar-name]')?.textContent || '',
    clearDisabled: document.querySelector('[data-cf-avatar-clear]')?.disabled,
    statusText: document.querySelector('[data-cf-status]')?.textContent || '',
    tone: document.querySelector('[data-cf-status]')?.dataset.tone
  })`);
  await click('[data-cf-avatar-clear]');
  await sleep(120);
  const cfAvatarCleared = await js(`({
    name: document.querySelector('[data-cf-avatar-name]')?.textContent || '',
    clearDisabled: document.querySelector('[data-cf-avatar-clear]')?.disabled,
    sig: (() => { const c = document.querySelector('[data-cf-canvas]'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4003) s = (s + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7) % 1000000007; return s; })()
  })`);
  check('赛博名片：本地上传头像后立绘框画布变化、移除后恢复默认大肥鱼且画布复原',
    avatarLoaded && cfAvatar.clearDisabled === false && cfAvatar.statusText.includes('头像已载入') && cfAvatar.tone === 'ok'
      && sigAvatar !== sigNoAvatar && cfAvatarCleared.clearDisabled && cfAvatarCleared.name.includes('大肥鱼立绘')
      && cfAvatarCleared.sig === sigNoAvatar,
    JSON.stringify({ avatarLoaded, cfAvatar, sigNoAvatar, sigAvatar, cfAvatarCleared }));

  // PNG 导出：拦截 <a download> 点击，避免测试真的下载文件
  await js(`(() => {
    window.__dl = [];
    const orig = HTMLAnchorElement.prototype.click;
    if (!window.__dlHooked) {
      window.__dlHooked = true;
      HTMLAnchorElement.prototype.click = function() {
        if (this.download) { window.__dl.push({ download: this.download, href: this.href.slice(0, 5) }); return; }
        return orig.call(this);
      };
    }
    return true;
  })()`);
  await click('[data-cf-export]');
  const cfExported = await waitFor(`(document.querySelector('[data-cf-status]')?.textContent || '').includes('已导出 PNG')`, 3000);
  const cfDownload = await js(`window.__dl[window.__dl.length - 1] || null`);
  check('赛博名片：导出 PNG 生成 blob 并触发带模板名的下载，状态提示成功',
    cfExported && cfDownload && /^looseck-card-(terminal|ticket|badge|portrait)-\d+\.png$/.test(cfDownload.download) && cfDownload.href === 'blob:',
    JSON.stringify({ cfExported, cfDownload }));

  // ---------- 9. 非法子路径回退 ----------
  await t.goto('tool/rng-arcade/not-a-real-cabinet', 650);
  const invalidFallback = await waitFor(`location.hash === '#tool/rng-arcade'
    && document.title === '乱数游艺厅 · looseck'
    && document.querySelectorAll('.mod-rng-cabinet').length === 13
    && !document.querySelector('[data-rng-wall]').hidden`, 8000);
  const invalidState = await js(`({
    hash: location.hash,
    title: document.title,
    stageHidden: document.querySelector('[data-rng-stage]')?.hidden,
    errors: document.querySelectorAll('.mod-rng-error').length
  })`);
  check('非法子路径回退 #tool/rng-arcade 机台墙且不弹错误',
    invalidFallback && invalidState.stageHidden && invalidState.errors === 0,
    JSON.stringify(invalidState));

  // ---------- 10. 命令面板索引与直达 ----------
  await t.goto('portals', 500);
  const paletteOpened = await js(`(() => {
    const overlay = document.querySelector('[data-command-palette]');
    if (overlay && !overlay.hidden) return true;
    const button = [...document.querySelectorAll('[data-command-open]')].find((el) => el.offsetParent !== null);
    if (!button) return false;
    button.click();
    return true;
  })`);
  await waitFor(`!document.querySelector('[data-command-palette]').hidden
    && /个条目可搜索/.test(document.querySelector('[data-command-status]')?.textContent || '')`, 8000);
  const searchPalette = async (query) => {
    await js(`(() => {
      const input = document.querySelector('[data-command-input]');
      input.value = ${JSON.stringify(query)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(100);
    return js(`[...document.querySelectorAll('.command-item')].map((item) => item.querySelector('.command-item__title')?.textContent || '')`);
  };
  const diceHits = await searchPalette('骰子');
  const rngHits = await searchPalette('随机');
  const arcadeHits = await searchPalette('乱数游艺厅');
  await searchPalette('赛博骰子');
  await js(`document.querySelector('.command-item').click(); true`);
  const paletteDeep = await waitFor(`location.hash === '#tool/rng-arcade/neon-dice'
    && document.title === '赛博骰子 · 乱数游艺厅 · looseck'
    && document.querySelector('[data-rng-host]')?.dataset.state === 'ready'
    && Boolean(document.querySelector('.mod-nd'))`, 9000);
  check('命令面板：搜「骰子」直达赛博骰子并抑制父级；搜合集名列出父级与 13 台机台；选中后直达深链',
    paletteOpened && diceHits[0] === '赛博骰子' && !diceHits.includes('乱数游艺厅')
      && rngHits.includes('乱数游艺厅') && RNG_TOOLS.every((item) => rngHits.includes(item.title))
      && arcadeHits[0] === '乱数游艺厅' && RNG_TOOLS.every((item) => arcadeHits.includes(item.title))
      && paletteDeep,
    JSON.stringify({ diceHits, rngHits, arcadeHits }));

  // ---------- 11. 手机 390 / 320 无横向溢出 ----------
  for (const [width, height] of [[390, 844], [320, 568]]) {
    await t.setViewport(width, height, { mobile: true, touch: true, dpr: 2 });
    await t.goto('tool/rng-arcade', 650);
    const wallReadyM = await waitFor(`document.querySelectorAll('.mod-rng-cabinet').length === 13`, 8000);
    const mobileWall = await js(`(() => {
      const root = document.querySelector('.mod-rng-root');
      const grid = root.querySelector('[data-rng-grid]');
      const cards = [...root.querySelectorAll('.mod-rng-cabinet')];
      const gridRect = grid.getBoundingClientRect();
      return {
        docOverflow: document.documentElement.scrollWidth - window.innerWidth,
        rootOverflow: root.scrollWidth - root.clientWidth,
        singleColumn: cards.every((card) => Math.abs(card.getBoundingClientRect().width - gridRect.width) <= 1.5),
        filterMinHeight: Math.min(...[...root.querySelectorAll('[data-rng-filter]')].map((btn) => btn.getBoundingClientRect().height)),
        stageInside: gridRect.right <= window.innerWidth + 1 && gridRect.left >= -1
      };
    })()`);
    check(`手机 ${width}px 机台墙：单列铺满、无横向溢出、筛选按钮 ≥36px`,
      wallReadyM && mobileWall.docOverflow <= 1 && mobileWall.rootOverflow <= 1 && mobileWall.singleColumn
        && mobileWall.filterMinHeight >= 36 && mobileWall.stageInside,
      JSON.stringify(mobileWall));

    const overflows = [];
    for (const item of RNG_TOOLS) {
      await t.goto(`tool/rng-arcade/${item.id}`, 550);
      const ok = await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('${TOOL_ROOTS[item.id]}'))`, 8000);
      if (!ok) {
        overflows.push({ id: item.id, mounted: false });
        continue;
      }
      const metrics = await js(`(() => {
        const root = document.querySelector('.mod-rng-root');
        const stage = root.querySelector('[data-rng-stage]');
        const back = root.querySelector('[data-rng-back]').getBoundingClientRect();
        const host = root.querySelector('[data-rng-host]');
        const hostRect = host.getBoundingClientRect();
        const strayRight = [...host.querySelectorAll('button, input, textarea, strong, dd, .mod-rng-result *')]
          .filter((el) => el.getBoundingClientRect().width > 0)
          .map((el) => el.getBoundingClientRect().right)
          .reduce((max, value) => Math.max(max, value), 0);
        return {
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          rootOverflow: root.scrollWidth - root.clientWidth,
          hostOverflow: host.scrollWidth - host.clientWidth,
          backHeight: back.height,
          strayRight,
          limit: window.innerWidth + 1
        };
      })()`);
      if (metrics.docOverflow > 1 || metrics.rootOverflow > 1 || metrics.hostOverflow > 1 || metrics.backHeight < 44 || metrics.strayRight > metrics.limit) {
        overflows.push({ id: item.id, ...metrics });
      }
    }
    check(`手机 ${width}px 十三台机台：舞台与子工具无横向溢出，返回按钮 ≥44px`,
      overflows.length === 0, JSON.stringify(overflows));
  }

  // ---------- 12. 减弱动效直接出结果 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.setReducedMotion(true);
  await t.goto('tool/rng-arcade', 650);
  await waitFor(`document.querySelectorAll('.mod-rng-cabinet').length === 13`, 8000);
  const reducedWall = await js(`({
    animation: getComputedStyle(document.querySelector('.mod-rng-cabinet')).animationName,
    stageHidden: document.querySelector('[data-rng-stage]').hidden
  })`);
  await t.goto('tool/rng-arcade/what-to-eat', 650);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready'`, 8000);
  await click('[data-spin]');
  await sleep(60);
  const reducedWte = await js(`({
    state: document.querySelector('[data-result]').dataset.state,
    text: document.querySelector('[data-result]').textContent,
    rolling: document.querySelectorAll('.mod-wte-reel.is-rolling').length
  })`);
  await t.goto('tool/rng-arcade/neon-dice', 650);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready'`, 8000);
  await click('[data-roll]');
  await sleep(60);
  const reducedDice = await js(`({
    state: document.querySelector('[data-result]').dataset.state,
    text: document.querySelector('[data-result]').textContent,
    shaking: document.querySelectorAll('.mod-nd-die.is-shaking').length
  })`);
  check('减弱动效：机台卡关闭入场动画，老虎机与骰子点击后直接出结果',
    reducedWall.animation === 'none' && reducedWte.state === 'done' && /^今天吃：/.test(reducedWte.text) && reducedWte.rolling === 0
      && reducedDice.state === 'done' && /^摇出：/.test(reducedDice.text) && reducedDice.shaking === 0,
    JSON.stringify({ reducedWall, reducedWte, reducedDice }));
  await t.setReducedMotion(false);

  // ---------- 13. 入台自动滚动 / 转盘长文案 / 分段切换滑块 ----------
  await t.setViewport(1280, 700, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tool/rng-arcade', 650);
  await waitFor(`document.querySelectorAll('.mod-rng-cabinet').length === 13`, 8000);
  await js(`window.scrollTo(0, 320); true`);
  await sleep(160);
  const wallBefore = await js(`window.scrollY`);
  await click('[data-rng-open="what-to-eat"]');
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-wte'))`, 8000);
  await sleep(1000);
  const deskScroll = await js(`(() => {
    const s = document.querySelector('[data-rng-stage]').getBoundingClientRect();
    const off = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-offset'));
    return { scrollY: window.scrollY, top: s.top, off, maxScroll: document.documentElement.scrollHeight - innerHeight };
  })()`);
  check('点击机台后页面自动下拉：舞台顶边落在吸顶导航下方（或已到页面最大滚动）',
    Math.abs(deskScroll.top - deskScroll.off) <= 24
      || (deskScroll.scrollY >= deskScroll.maxScroll - 2 && deskScroll.top >= deskScroll.off - 2 && deskScroll.top <= deskScroll.off + 140),
    JSON.stringify(deskScroll));
  await click('[data-rng-back]');
  await sleep(1000);
  const backScroll = await js(`window.scrollY`);
  check('返回机台墙后滚回进入机台前的滚动位置',
    wallBefore > 100 && Math.abs(backScroll - wallBefore) <= 24,
    JSON.stringify({ wallBefore, backScroll }));

  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('tool/rng-arcade', 650);
  await waitFor(`document.querySelectorAll('.mod-rng-cabinet').length === 9`, 8000);
  await js(`window.scrollTo(0, 480); true`);
  await sleep(160);
  await click('[data-rng-open="fate-wheel"]');
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-fw'))`, 8000);
  await sleep(1100);
  const mobScroll = await js(`(() => {
    const s = document.querySelector('[data-rng-stage]').getBoundingClientRect();
    const off = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-offset'));
    return { scrollY: window.scrollY, top: s.top, off };
  })()`);
  check('手机点击机台后同样自动下拉到舞台（导航下方，不被吸顶栏遮挡）',
    mobScroll.scrollY > 0 && Math.abs(mobScroll.top - mobScroll.off) <= 24,
    JSON.stringify(mobScroll));

  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tool/rng-arcade/fate-wheel', 650);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-fw'))`, 8000);
  const wheelLayout = await js(`(() => {
    const long = ['睡到自然醒再赖床半小时', '打一下午联机游戏直到天黑', '看一部一直没看完的老电影', '出门沿运河骑行二十公里', '收拾房间顺便扔掉旧东西', '约朋友去吃顿火锅聊聊天', '去西湖边吹吹风散散步', '逛超市买点零食回家', '给阳台的花浇水换盆', '学做一道没试过的菜', '早点睡觉补个觉', '随便吧听天由命'];
    const area = document.querySelector('[data-options]');
    area.value = long.join('\\n');
    area.dispatchEvent(new Event('input', { bubbles: true }));
    const svg = document.querySelector('.mod-fw-svg');
    const s = svg.getBoundingClientRect();
    const cx = s.left + s.width / 2, cy = s.top + s.height / 2, R = s.width * 0.47;
    const boxes = [...svg.querySelectorAll('text')].map((el) => {
      const r = el.getBoundingClientRect();
      const dist = Math.max(...[[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
      const displayed = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('');
      return { displayed, title: el.querySelector('title')?.textContent || '', dist, fontSize: parseFloat(el.getAttribute('font-size')) };
    });
    return { count: boxes.length, maxRatio: Math.max(...boxes.map((b) => b.dist)) / R, truncated: boxes.filter((b) => b.displayed.endsWith('…')).length, minFont: Math.min(...boxes.map((b) => b.fontSize)), titlesOk: boxes.length === long.length && boxes.every((b, i) => b.title === long[i]) };
  })()`);
  await click('[data-spin]');
  await sleep(1600);
  const wheelLongText = await js(`document.querySelector('[data-result]')?.textContent || ''`);
  check('命运转盘 12 个超长选项：标签沿半径排版、自动缩字再截断，全部收在转盘内且结果仍显示完整菜名',
    wheelLayout.count === 12 && wheelLayout.titlesOk && wheelLayout.maxRatio <= 1.02 && wheelLayout.truncated >= 1
      && wheelLayout.minFont >= 6.2 && /^命运说：/.test(wheelLongText) && wheelLongText.length > 8,
    JSON.stringify({ wheelLayout, wheelLongText }));

  // 五处切换按钮都带滑动胶囊，初始与选中按钮对齐。
  const segTargets = [
    ['tool/rng-arcade', '.mod-rng-filters'],
    ['tool/rng-arcade/what-to-eat', '.mod-wte-chips'],
    ['tool/rng-arcade/lucky-pick', '.mod-lp-modes'],
    ['tool/rng-arcade/neon-dice', '.mod-nd-modes'],
    ['tool/rng-arcade/team-shuffle', '.mod-ts-modes']
  ];
  const segMisses = [];
  for (const [route, groupSel] of segTargets) {
    await t.goto(route, 650);
    await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' || Boolean(document.querySelector('.mod-rng-filters'))`, 8000);
    await sleep(420);
    const seg = await js(`(() => {
      const group = document.querySelector(${JSON.stringify(groupSel)});
      const ind = group?.querySelector('.mod-rng-seg__indicator');
      const active = group?.querySelector('button[aria-pressed="true"]');
      if (!group || !ind || !active) return { ok: false, has: Boolean(ind) };
      const g = group.getBoundingClientRect();
      const b = active.getBoundingClientRect();
      const r = ind.getBoundingClientRect();
      return {
        ok: ind.classList.contains('is-ready')
          && Math.abs((r.left + r.width / 2) - (b.left + b.width / 2)) <= 1.5
          && Math.abs(r.top - b.top) <= 1.5
          && Math.abs(r.width - b.width) <= 1.5
          && Math.abs(r.height - b.height) <= 1.5
          && parseFloat(getComputedStyle(ind).opacity) >= 0.99
          && Number.parseFloat(getComputedStyle(ind).transitionDuration) >= 0.4,
        ind: { x: r.left - g.left, y: r.top - g.top, w: r.width, h: r.height },
        btn: { x: b.left - g.left, y: b.top - g.top, w: b.width, h: b.height }
      };
    })()`);
    if (!seg.ok) segMisses.push({ route, seg });
  }
  check('五处切换按钮（机台墙筛选 / 菜品分类 / 彩种 / 骰子硬币 / 抽签方式）都有滑动胶囊并与选中项对齐',
    segMisses.length === 0, JSON.stringify(segMisses));

  await t.goto('tool/rng-arcade/team-shuffle', 650);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-ts'))`, 8000);
  await sleep(420);
  const segStart = await js(`(() => {
    const ind = document.querySelector('.mod-ts-modes .mod-rng-seg__indicator').getBoundingClientRect();
    const from = document.querySelector('[data-ts-mode="pick"]').getBoundingClientRect();
    const to = document.querySelector('[data-ts-mode="order"]').getBoundingClientRect();
    return { indCx: ind.left + ind.width / 2, fromCx: from.left + from.width / 2, toCx: to.left + to.width / 2 };
  })()`);
  await click('[data-ts-mode="order"]');
  await sleep(150);
  const segMid = await js(`(() => {
    const ind = document.querySelector('.mod-ts-modes .mod-rng-seg__indicator').getBoundingClientRect();
    const to = document.querySelector('[data-ts-mode="order"]').getBoundingClientRect();
    return { indCx: ind.left + ind.width / 2, toCx: to.left + to.width / 2 };
  })()`);
  await sleep(520);
  const segEnd = await js(`(() => {
    const ind = document.querySelector('.mod-ts-modes .mod-rng-seg__indicator').getBoundingClientRect();
    const to = document.querySelector('[data-ts-mode="order"]').getBoundingClientRect();
    return { indCx: ind.left + ind.width / 2, toCx: to.left + to.width / 2, indW: ind.width, btnW: to.width };
  })()`);
  check('抽签方式切换时胶囊滑动过渡（约 150ms 处于两按钮之间，420ms 后对齐「排顺序」）',
    segMid.indCx > segStart.fromCx + 2 && segMid.indCx < segMid.toCx - 2
      && Math.abs(segEnd.indCx - segEnd.toCx) <= 1.5 && Math.abs(segEnd.indW - segEnd.btnW) <= 1.5,
    JSON.stringify({ segStart, segMid, segEnd }));

  // ---------- 14. 音效：共享合成引擎、静音开关与持久化 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tools', 500);
  await js(`localStorage.removeItem('mod-rng-daily-fortune-v1'); localStorage.removeItem('mod-rng-sound-v1'); true`);
  await t.goto('tool/rng-arcade/neon-dice', 650);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-nd'))`, 8000);
  const probeReady = await installAudioProbe();
  await sleep(160);
  const soundBoot = await js(`(() => {
    const btn = document.querySelector('[data-rng-sound]');
    return {
      exists: Boolean(btn),
      pressed: btn?.getAttribute('aria-pressed'),
      label: btn?.getAttribute('aria-label'),
      text: document.querySelector('[data-rng-sound-label]')?.textContent || '',
      hasIcon: Boolean(btn?.querySelector('svg')),
      probe: window.__sfxProbe
    };
  })()`);
  check('音效默认开启：头部有独立扬声器开关，首次交互前不创建 AudioContext',
    probeReady && soundBoot.exists && soundBoot.hasIcon && soundBoot.pressed === 'true'
      && soundBoot.label === '关闭游艺厅音效' && soundBoot.text === '音效 开'
      && soundBoot.probe.ctx === 0 && soundBoot.probe.osc === 0 && soundBoot.probe.buf === 0,
    JSON.stringify(soundBoot));

  await click('[data-rng-sound]');
  await sleep(140);
  const mutedState = await js(`(() => {
    const btn = document.querySelector('[data-rng-sound]');
    return {
      pressed: btn.getAttribute('aria-pressed'),
      label: btn.getAttribute('aria-label'),
      text: document.querySelector('[data-rng-sound-label]').textContent,
      mutedClass: btn.classList.contains('is-muted'),
      stored: localStorage.getItem('mod-rng-sound-v1')
    };
  })()`);
  await resetAudioProbe();
  await click('[data-roll]');
  await sleep(520);
  const mutedRoll = await js(`({ probe: window.__sfxProbe, state: document.querySelector('[data-result]').dataset.state })`);
  await t.goto('tool/rng-arcade/neon-dice', 650);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-nd'))`, 8000);
  const persistedMuted = await js(`(() => {
    const btn = document.querySelector('[data-rng-sound]');
    return {
      pressed: btn.getAttribute('aria-pressed'),
      text: document.querySelector('[data-rng-sound-label]').textContent,
      mutedClass: btn.classList.contains('is-muted'),
      stored: localStorage.getItem('mod-rng-sound-v1')
    };
  })()`);
  await installAudioProbe();
  await click('[data-rng-sound]');
  await sleep(150);
  const unmuted = await js(`(() => ({
    pressed: document.querySelector('[data-rng-sound]').getAttribute('aria-pressed'),
    text: document.querySelector('[data-rng-sound-label]').textContent,
    stored: localStorage.getItem('mod-rng-sound-v1'),
    probe: window.__sfxProbe
  }))()`);
  await resetAudioProbe();
  await click('[data-roll]');
  await sleep(520);
  const unmutedRoll = await js(`({ probe: window.__sfxProbe, state: document.querySelector('[data-result]').dataset.state })`);
  check('静音开关：切换即写入 mod-rng-sound-v1，静音下玩法零音频节点，刷新保持静音，重新开启播提示音',
    mutedState.pressed === 'false' && mutedState.label === '开启游艺厅音效' && mutedState.text === '音效 关'
      && mutedState.mutedClass && mutedState.stored === 'true'
      && mutedRoll.state === 'done' && mutedRoll.probe.ctx === 0 && mutedRoll.probe.osc === 0 && mutedRoll.probe.buf === 0
      && persistedMuted.pressed === 'false' && persistedMuted.text === '音效 关' && persistedMuted.mutedClass && persistedMuted.stored === 'true'
      && unmuted.pressed === 'true' && unmuted.text === '音效 开' && unmuted.stored === 'false' && unmuted.probe.osc >= 1
      && unmutedRoll.state === 'done' && (unmutedRoll.probe.osc + unmutedRoll.probe.buf) >= 2,
    JSON.stringify({ mutedState, mutedRoll, persistedMuted, unmuted, unmutedRoll }));

  // 十三台机台逐一触发玩法，确认都真正创建了振荡器 / 噪声源。
  const sfxRoutes = [
    { route: 'what-to-eat', action: async () => click('[data-spin]'), wait: 950 },
    { route: 'fate-wheel', action: async () => click('[data-spin]'), wait: 1550 },
    { route: 'daily-fortune', action: async () => click('[data-draw]'), wait: 760 },
    { route: 'neon-dice', action: async () => click('[data-roll]'), wait: 520 },
    { route: 'lucky-pick', action: async () => click('[data-gen]'), wait: 540 },
    { route: 'team-shuffle', action: async () => {
      await click('[data-fill-sample]');
      await click('[data-run]');
    }, wait: 720 },
    { route: 'dark-kitchen', action: async () => click('[data-cook]'), wait: 800 },
    { route: 'scratch-card', action: async () => click('[data-sc-reveal]'), wait: 420 },
    { route: 'card-forge', action: async () => click('[data-cf-random]'), wait: 320 },
    { route: 'praise-roast', action: async () => click('[data-pr-go]'), wait: 300 },
    { route: 'energy-convert', action: async () => click('[data-ec-go]'), wait: 420 },
    { route: 'e-waste-id', action: async () => click('[data-et-template="wanted"]'), wait: 320 },
    { route: 'buzzword', action: async () => click('[data-bz-go]'), wait: 280 }
  ];
  const sfxResults = [];
  for (const item of sfxRoutes) {
    await t.goto(`tool/rng-arcade/${item.route}`, 650);
    await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready'`, 8000);
    await installAudioProbe();
    await sleep(120);
    const before = await js(`window.__sfxProbe`);
    await item.action();
    await sleep(item.wait);
    const after = await js(`window.__sfxProbe`);
    const done = await js(`Boolean(document.querySelector('[data-result][data-state="done"], [data-dish][data-state="done"], .mod-df-card[data-state="revealed"], .mod-ts-pick, .mod-ts-order, .mod-ts-teams, .mod-sc[data-revealed="1"], .mod-cf-status[data-tone="ok"], .mod-pr-status[data-tone="ok"], .mod-ec-stage[data-state="ready"], .mod-et-status[data-tone="ok"], .mod-bz-status[data-tone="ok"]'))`);
    sfxResults.push({
      route: item.route,
      before,
      after,
      done,
      ok: before.ctx === 0 && before.osc === 0 && before.buf === 0 && after.ctx >= 1 && (after.osc + after.buf) >= 2 && done
    });
  }
  check('十三台机台玩法均触发 Web Audio 实时合成音效（器乐 + 噪声源），且首次点击前零上下文',
    sfxRoutes.every((_, index) => sfxResults[index].ok),
    JSON.stringify(sfxResults.filter((item) => !item.ok)));

  await t.setReducedMotion(true);
  await t.goto('tool/rng-arcade/what-to-eat', 650);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-wte'))`, 8000);
  await installAudioProbe();
  await sleep(100);
  await click('[data-spin]');
  await sleep(140);
  const reducedSfx = await js(`({
    state: document.querySelector('[data-result]').dataset.state,
    probe: window.__sfxProbe
  })`);
  check('减弱动效下音效只播最终结果音：跳过拉杆与滚轮 tick，不创建噪声源',
    reducedSfx.state === 'done' && reducedSfx.probe.osc >= 1 && reducedSfx.probe.osc <= 8 && reducedSfx.probe.buf === 0,
    JSON.stringify(reducedSfx));
  await t.setReducedMotion(false);

  await t.goto('tool/rng-arcade/neon-dice', 650);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-nd'))`, 8000);
  await installAudioProbe();
  await click('[data-roll]');
  await sleep(160);
  const ctxBefore = await js(`window.__sfxCtx ? window.__sfxCtx.state : 'none'`);
  await js(`location.hash = '#tools'; true`);
  const leftArcade = await waitFor(`!document.querySelector('.mod-rng-root') && Boolean(document.querySelector('#tool-list'))`, 5000);
  await sleep(400);
  const ctxAfter = await js(`window.__sfxCtx ? window.__sfxCtx.state : 'none'`);
  check('离开乱数游艺厅后音频上下文已关闭，不会在后台继续发声',
    leftArcade && ['running', 'suspended'].includes(ctxBefore) && ctxAfter === 'closed',
    JSON.stringify({ leftArcade, ctxBefore, ctxAfter }));

  // ---------- 15. 离开模块正常卸载 ----------
  await t.goto('tools', 500);
  const unloaded = await waitFor(`!document.querySelector('.mod-rng-root') && Boolean(document.querySelector('#tool-list'))`, 5000);
  check('离开乱数游艺厅后模块节点已清理，无残留', unloaded);

  code = 0;
} catch (error) {
  console.error(error?.stack || error);
} finally {
  const result = await t.finish(code);
  code = result;
}
process.exit(code);