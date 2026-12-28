/**
 * 全局命令面板 × 小工具舱子工具直达回归：
 * 1. 元数据单一数据源（MINI_BAY_TOOLS）字段完整；
 * 2. 搜索「加密 / 天气 / 净化 / 文字 / 小工具舱」能命中对应子工具且排序、父子抑制正确；
 * 3. 从命令面板打开子工具会跳过父级摘要卡墙，直达 #tool/mini-bay/<id> 并自动打开浮窗；
 * 4. 打开 / 切换 / 关闭工具时地址栏与 document.title 同步，关闭后回落至其余可见工具或总览；
 * 5. 桌面刷新 / 深链直达浮窗、手机深链直达底部抽屉；非法子路径回退总览；
 * 6. 新增小工具只需登记 MINI_BAY_TOOLS + 资源表，即自动进入命令面板并可深链打开（逐项遍历防回归）。
 * 运行：node tests/command-palette.test.mjs --chrome <path>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestSite } from './helpers/browser.mjs';
import { WEATHER_STUB } from './helpers/weather-stub.mjs';
import { MINI_BAY_TOOLS } from '../data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const t = await launchTestSite({ name: 'command-palette' });
let code = 1;

await t.send('Page.addScriptToEvaluateOnNewDocument', { source: WEATHER_STUB });

try {
  const { js, sleep, waitFor, check } = t;

  // ---------- 1. 元数据契约 ----------
  const metaProblems = [];
  const ids = new Set();
  for (const item of MINI_BAY_TOOLS) {
    for (const field of ['id', 'title', 'code', 'desc', 'summary', 'paletteSubtitle', 'source', 'sourceBadge', 'sourceLabel']) {
      if (typeof item[field] !== 'string' || !item[field].trim()) metaProblems.push(`${item.id || '?'}.${field}`);
    }
    if (!Array.isArray(item.tags) || !item.tags.length) metaProblems.push(`${item.id}.tags`);
    if (!Array.isArray(item.aliases) || !item.aliases.length) metaProblems.push(`${item.id}.aliases`);
    if (!['local', 'live'].includes(item.source)) metaProblems.push(`${item.id}.source`);
    if (ids.has(item.id)) metaProblems.push(`${item.id}.duplicate`);
    ids.add(item.id);
  }
  const miniBaySource = fs.readFileSync(path.join(ROOT, 'modules/tools/mini-bay.js'), 'utf8');
  const usesSingleSource = /MINI_BAY_TOOLS\.map/.test(miniBaySource)
    && /MINI_TOOL_ASSETS/.test(miniBaySource)
    && !/export const MINI_TOOLS = Object\.freeze\(\[\s*\{/.test(miniBaySource);
  check('元数据单一数据源：MINI_BAY_TOOLS 字段完整，小工具舱由元数据 + 资源表合并生成',
    metaProblems.length === 0 && usesSingleSource && ids.size >= 3,
    JSON.stringify({ problems: metaProblems, usesSingleSource, count: ids.size }));

  // ---------- 2. 命令面板搜索 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 450);

  async function openPalette() {
    const opened = await js(`(() => {
      const overlay = document.querySelector('[data-command-palette]');
      if (overlay && !overlay.hidden) return true;
      const button = [...document.querySelectorAll('[data-command-open]')].find((el) => el.offsetParent !== null);
      if (!button) return false;
      button.click();
      return true;
    })()`);
    if (!opened) throw new Error('未找到可见的命令面板入口');
    await waitFor(`!document.querySelector('[data-command-palette]').hidden
      && /个条目可搜索/.test(document.querySelector('[data-command-status]')?.textContent || '')`, 8000);
  }

  async function setQuery(query) {
    await js(`(() => {
      const input = document.querySelector('[data-command-input]');
      input.value = ${JSON.stringify(query)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(90);
    return js(`(() => [...document.querySelectorAll('.command-item')].map((item) => ({
      title: item.querySelector('.command-item__title')?.textContent || '',
      subtitle: item.querySelector('.command-item__subtitle')?.textContent || '',
      badge: item.querySelector('.command-item__badge')?.textContent || ''
    })))()`);
  }

  await openPalette();
  const emptyTitles = await js(`(() => [...document.querySelectorAll('.command-item')].map((item) => item.querySelector('.command-item__title')?.textContent || ''))()`);
  check('空查询默认仍为 9 条且不把子工具挤入首屏', emptyTitles.length === 9 && !emptyTitles.includes('天气观测站'), JSON.stringify(emptyTitles));

  const results = {};
  for (const query of ['加密', '天气', '净化', '文字', '小工具舱', '小工具']) {
    results[query] = await setQuery(query);
  }
  const titles = (query) => results[query].map((item) => item.title);

  check('「加密」直达鲸语鲸言，并抑制父级小工具舱',
    titles('加密')[0] === '鲸语鲸言' && !titles('加密').includes('小工具舱'),
    JSON.stringify(titles('加密')));
  check('「天气」首条是天气观测站，保留基地冷却核心且不混入小工具舱摘要',
    titles('天气')[0] === '天气观测站' && titles('天气').includes('基地冷却核心') && !titles('天气').includes('小工具舱'),
    JSON.stringify(titles('天气')));
  check('「净化」首条是文本净化器，不再只出现小工具舱',
    titles('净化')[0] === '文本净化器' && !titles('净化').includes('小工具舱'),
    JSON.stringify(titles('净化')));

  const textIdx = titles('文字').indexOf('文本净化器');
  const heroIdx = titles('文字').findIndex((title) => title.includes('兰儿'));
  check('「文字」文本净化器排在立绘角色「兰儿」之前', textIdx === 0 && heroIdx > textIdx, JSON.stringify(titles('文字')));

  const bayTitles = titles('小工具舱');
  check('「小工具舱」仍保留父级入口，并同时列出全部子工具',
    bayTitles[0] === '小工具舱' && MINI_BAY_TOOLS.every((item) => bayTitles.includes(item.title)),
    JSON.stringify(bayTitles));
  check('「小工具」同时给出父级与子工具入口',
    titles('小工具')[0] === '小工具舱' && MINI_BAY_TOOLS.every((item) => titles('小工具').includes(item.title)),
    JSON.stringify(titles('小工具')));

  for (const item of MINI_BAY_TOOLS) {
    const list = await setQuery(item.title);
    check(`元数据标题搜索「${item.title}」自动命中`, list[0]?.title === item.title && list[0]?.badge === 'TOOL', JSON.stringify(list.map((x) => x.title)));
  }

  // ---------- 3. 从命令面板直达子工具 ----------
  await setQuery('加密');
  await js(`document.querySelector('.command-item').click(); true`);
  const whaleReady = await waitFor(`(() => {
    const win = document.querySelector('.mod-mb-win[data-mb-win="whale-talk"]');
    return win && win.dataset.state === 'ready' && Boolean(win.querySelector('.mod-wt-root'));
  })()`, 7000);
  const openedFromPalette = await js(`({
    hash: location.hash,
    title: document.title,
    paletteClosed: document.querySelector('[data-command-palette]').hidden,
    cardOpen: document.querySelector('[data-mb-open="whale-talk"]')?.getAttribute('aria-expanded') || document.querySelector('[data-mb-open="whale-talk"]')?.dataset.open || '',
    weatherStyle: Boolean(document.querySelector('link[data-mini-tool-style*="weather"]')),
    weatherMounted: Boolean(document.querySelector('.mod-mw-root'))
  })`);
  check('命令面板选中鲸语鲸言：跳过摘要卡墙，直达深链并自动打开浮窗',
    whaleReady && openedFromPalette.paletteClosed
      && openedFromPalette.hash === '#tool/mini-bay/whale-talk'
      && openedFromPalette.title === '鲸语鲸言 · 小工具舱 · looseck',
    JSON.stringify(openedFromPalette));
  check('直达子工具不会顺带预加载天气模块', !openedFromPalette.weatherStyle && !openedFromPalette.weatherMounted, JSON.stringify(openedFromPalette));

  await js(`document.querySelector('[data-mb-win="whale-talk"] [data-mb-win-close]').click(); true`);
  const closedWhale = await waitFor(`location.hash === '#tool/mini-bay' && document.title === '小工具舱 · looseck'
    && !document.querySelector('.mod-mb-win[data-mb-win="whale-talk"]')`, 3000).then(() => js(`({ hash: location.hash, title: document.title })`));
  check('关闭唯一窗口后地址栏与标题回到小工具舱总览', closedWhale.hash === '#tool/mini-bay' && closedWhale.title === '小工具舱 · looseck', JSON.stringify(closedWhale));

  // ---------- 4. 桌面深链、切换与关闭回落 ----------
  await t.goto('tool/mini-bay/weather', 650);
  const weatherDeep = await waitFor(`(() => {
    const win = document.querySelector('.mod-mb-win[data-mb-win="weather"]');
    return location.hash === '#tool/mini-bay/weather'
      && document.title === '天气观测站 · 小工具舱 · looseck'
      && win && win.dataset.state === 'ready' && Boolean(win.querySelector('.mod-mw-root'));
  })()`, 8000);
  check('桌面刷新 / 分享 #tool/mini-bay/weather：自动打开天气浮窗并同步标题', weatherDeep,
    JSON.stringify(await js(`({ hash: location.hash, title: document.title })`)));

  await js(`document.querySelector('[data-mb-open="text-cleaner"]').click(); true`);
  const secondReady = await waitFor(`(() => {
    const win = document.querySelector('.mod-mb-win[data-mb-win="text-cleaner"]');
    return location.hash === '#tool/mini-bay/text-cleaner'
      && document.title === '文本净化器 · 小工具舱 · looseck'
      && win && win.dataset.state === 'ready'
      && Boolean(win.querySelector('.mod-tc-root'));
  })()`, 8000);
  check('在已开天气窗时点击文本净化器摘要卡：地址栏与标题切到新工具', secondReady,
    JSON.stringify(await js(`({ hash: location.hash, title: document.title })`)));

  await js(`document.querySelector('[data-mb-win="text-cleaner"] [data-mb-win-close]').click(); true`);
  const afterSecondClose = await waitFor(`location.hash === '#tool/mini-bay/weather'
    && document.title === '天气观测站 · 小工具舱 · looseck'
    && !document.querySelector('.mod-mb-win[data-mb-win="text-cleaner"]')`, 3000)
    .then(() => js(`({ hash: location.hash, title: document.title })`));
  check('关闭后仍有可见窗口时回落到剩余工具的深链与标题',
    afterSecondClose.hash === '#tool/mini-bay/weather' && afterSecondClose.title === '天气观测站 · 小工具舱 · looseck',
    JSON.stringify(afterSecondClose));

  await js(`document.querySelector('[data-mb-win="weather"] [data-mb-win-close]').click(); true`);
  const afterAllClose = await waitFor(`location.hash === '#tool/mini-bay'
    && document.title === '小工具舱 · looseck'
    && !document.querySelector('.mod-mb-win')`, 3000)
    .then(() => js(`({ hash: location.hash, title: document.title })`));
  check('全部关闭后回到小工具舱总览', afterAllClose.hash === '#tool/mini-bay' && afterAllClose.title === '小工具舱 · looseck', JSON.stringify(afterAllClose));

  // ---------- 5. 非法子路径回退 ----------
  await t.goto('tool/mini-bay/not-a-real-tool', 600);
  const invalid = await waitFor(`location.hash === '#tool/mini-bay'
    && document.querySelectorAll('[data-mb-open]').length === ${MINI_BAY_TOOLS.length}
    && document.title === '小工具舱 · looseck'`, 6000)
    .then(() => js(`({ hash: location.hash, title: document.title, wins: document.querySelectorAll('.mod-mb-win').length, cards: document.querySelectorAll('[data-mb-open]').length })`));
  check('非法子路径 #tool/mini-bay/not-a-real-tool 回退总览且不残留浮窗',
    invalid.hash === '#tool/mini-bay' && invalid.wins === 0 && invalid.cards === MINI_BAY_TOOLS.length,
    JSON.stringify(invalid));

  // ---------- 6. 手机深链直达底部抽屉（逐工具遍历，新增工具自动受保护） ----------
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('tool/mini-bay', 550);
  const mobileReady = await waitFor(`document.querySelectorAll('[data-mb-open]').length === ${MINI_BAY_TOOLS.length}`, 6000);
  check('手机总览仍展示全部子工具摘要卡', mobileReady);

  for (const item of MINI_BAY_TOOLS) {
    await t.goto(`tool/mini-bay/${item.id}`, 550);
    const sheetReady = await waitFor(`(() => {
      const sheet = document.querySelector('[data-mb-sheet]');
      const body = document.querySelector('[data-mb-sheet-body]');
      return location.hash === '#tool/mini-bay/${item.id}'
        && document.title === '${item.title} · 小工具舱 · looseck'
        && sheet && !sheet.hidden
        && document.querySelector('[data-mb-sheet-title]')?.textContent === '${item.title}'
        && body && body.children.length > 0;
    })()`, 9000);
    check(`手机深链 #tool/mini-bay/${item.id} 直达「${item.title}」底部抽屉`, sheetReady,
      JSON.stringify(await js(`({ hash: location.hash, title: document.title, sheet: document.querySelector('[data-mb-sheet]')?.hidden, sheetTitle: document.querySelector('[data-mb-sheet-title]')?.textContent })`)));
    await js(`document.querySelector('[data-mb-sheet-close]').click(); true`);
    const back = await waitFor(`location.hash === '#tool/mini-bay'
      && document.title === '小工具舱 · looseck'
      && document.querySelector('[data-mb-sheet]')?.hidden`, 3000)
      .then(() => js(`({ hash: location.hash, title: document.title })`));
    check(`手机关闭「${item.title}」抽屉后回总览并同步地址栏 / 标题`,
      back.hash === '#tool/mini-bay' && back.title === '小工具舱 · looseck', JSON.stringify(back));
  }

  await t.goto('tool/mini-bay', 550);
  await waitFor(`document.querySelectorAll('[data-mb-open]').length === ${MINI_BAY_TOOLS.length}`, 6000);
  await js(`document.querySelector('[data-mb-open="whale-talk"]').click(); true`);
  const mobileClickSync = await waitFor(`(() => {
    const sheet = document.querySelector('[data-mb-sheet]');
    return location.hash === '#tool/mini-bay/whale-talk'
      && document.title === '鲸语鲸言 · 小工具舱 · looseck'
      && sheet && !sheet.hidden
      && Boolean(document.querySelector('.mod-wt-root'));
  })()`, 9000);
  check('手机摘要卡点击后地址栏与标题同步为鲸语鲸言', mobileClickSync,
    JSON.stringify(await js(`({ hash: location.hash, title: document.title })`)));

  code = 0;
} catch (error) {
  console.error(error?.stack || error);
} finally {
  const result = await t.finish(code);
  code = result;
}
process.exit(code);
