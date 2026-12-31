/**
 * 首页四个入口卡回归：
 * - 描述区固定 4 行（超长省略、短文案补齐），卡片高度不随介绍文案被撑开；
 * - 桌面 1280 / 平板 960 / 手机 390 / 320 下四张卡高度一致，底部标签单行不折高；
 * - 标准与特大阅读字号下描述完整可见、不裁切、页面无横向溢出；
 * - 首页文案与当前 10 款游戏 / 7 件工具数量同步且保持精简。
 * 运行：node tests/home-cards.test.mjs [--chrome <path>] [--shots <dir>]
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'home-cards' });
let code = 1;

try {
  const { js, sleep, waitFor, setViewport, check } = t;
  const measure = () => js(`(() => {
    const cards = [...document.querySelectorAll('.portal-card')];
    const grid = document.querySelector('.portal-grid');
    return {
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
      scale: getComputedStyle(document.documentElement).getPropertyValue('--reading-scale').trim(),
      cards: cards.map((card) => {
        const rect = card.getBoundingClientRect();
        const desc = card.querySelector('.portal-card__desc');
        const dcs = getComputedStyle(desc);
        const meta = card.querySelector('.portal-card__meta');
        const spans = [...meta.children];
        return {
          title: card.querySelector('.portal-card__title').textContent.trim(),
          descText: desc.textContent.trim(),
          metaText: spans.map((span) => span.textContent.trim()),
          height: Math.round(rect.height),
          width: Math.round(rect.width),
          descHeight: Math.round(desc.getBoundingClientRect().height),
          descLineHeight: parseFloat(dcs.lineHeight),
          descClientHeight: desc.clientHeight,
          descScrollHeight: desc.scrollHeight,
          lineClamp: dcs.webkitLineClamp || dcs.getPropertyValue('-webkit-line-clamp'),
          metaHeight: Math.round(meta.getBoundingClientRect().height),
          metaOverflow: meta.scrollWidth - meta.clientWidth,
          visibleMeta: spans.filter((span) => getComputedStyle(span).display !== 'none').map((span) => span.textContent.trim()),
          clippedMeta: spans.filter((span) => getComputedStyle(span).display !== 'none' && span.scrollWidth > span.clientWidth + 1).length
        };
      })
    };
  })()`);

  const equalHeights = (cards) => Math.max(...cards.map((card) => card.height)) - Math.min(...cards.map((card) => card.height)) <= 1;
  const allDescriptionsFit = (cards) => cards.every((card) => {
    const lines = card.descHeight / card.descLineHeight;
    return Math.abs(lines - 4) < 0.06
      && card.lineClamp === '4'
      && card.descScrollHeight <= card.descClientHeight + 1;
  });
  const singleLineMeta = (cards) => cards.every((card) => card.metaHeight <= 34 && card.metaOverflow <= 1 && card.clippedMeta === 0);

  // ---------- 桌面 1280：两列 4 张卡等高，描述固定 4 行 ----------
  await setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 650);
  await waitFor(`document.querySelectorAll('.portal-card').length === 4`, 6000);
  const desktop = await measure();
  check('桌面 1280：两列四张入口卡高度一致，回到 4 行描述的默认高度（≤490px）',
    desktop.columns === 2 && desktop.cards.length === 4 && equalHeights(desktop.cards)
    && desktop.cards.every((card) => card.height <= 490 && card.height >= 455),
    JSON.stringify(desktop.cards.map((card) => [card.title, card.height])));
  check('桌面 1280：四张卡描述区均为 4 行、无截断裁切，标签单行不折高',
    allDescriptionsFit(desktop.cards) && singleLineMeta(desktop.cards),
    JSON.stringify(desktop.cards.map((card) => ({ t: card.title, lh: card.descLineHeight, h: card.descHeight, scroll: card.descScrollHeight, client: card.descClientHeight, meta: card.metaHeight, clip: card.clippedMeta }))));
  check('首页文案精简且与当前模块同步：10 款游戏 / 7 件工具，游戏大厅提及神经反应实验室、数独、猫令如山、糖豆玩具枪与霓虹钓手、工具箱提及微光花园、电子木鱼与雨窗解压',
    desktop.cards[0].descText.includes('神经反应实验室') && desktop.cards[0].descText.includes('数独') && desktop.cards[0].descText.includes('猫令如山')
    && desktop.cards[0].descText.includes('糖豆玩具枪') && desktop.cards[0].descText.includes('霓虹钓手') && desktop.cards[0].descText.includes('赛博垃圾桶') && desktop.cards[0].descText.includes('十款') && desktop.cards[0].metaText.includes('10 GAMES')
    && desktop.cards[1].descText.includes('微光花园') && desktop.cards[1].descText.includes('电子木鱼') && desktop.cards[1].descText.includes('雨窗解压') && desktop.cards[1].metaText.includes('07 TOOLS')
    && desktop.cards[2].descText.includes('173 位角色') && desktop.cards[3].descText.includes('README')
    // 10 款游戏全量列举约 54 字，仍落在 4 行内（上一项已校验无裁切）
    && desktop.cards.every((card) => card.descText.length <= 56),
    JSON.stringify(desktop.cards.map((card) => ({ t: card.title, len: card.descText.length, meta: card.metaText }))));

  // ---------- 特大字号：仍等高且不裁切，卡片随字号缩放而不是撑歪 ----------
  await js(`document.documentElement.dataset.reading = 'xlarge'; true`);
  await sleep(180);
  const xlarge = await measure();
  check('1280 特大字号：四张卡仍等高、描述 4 行完整可见、无横向溢出',
    xlarge.scale === '1.3' && equalHeights(xlarge.cards) && allDescriptionsFit(xlarge.cards)
    && singleLineMeta(xlarge.cards) && xlarge.cards[0].height > desktop.cards[0].height
    && xlarge.pageOverflow <= 1,
    JSON.stringify({ scale: xlarge.scale, pageOverflow: xlarge.pageOverflow, cards: xlarge.cards.map((card) => [card.title, card.height, card.descHeight]) }));
  await js(`document.documentElement.removeAttribute('data-reading'); true`);

  // ---------- 平板 960：单列四张卡也保持默认高度 ----------
  await setViewport(960, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 650);
  await waitFor(`document.querySelectorAll('.portal-card').length === 4`, 6000);
  const tablet = await measure();
  check('平板 960：单列四张卡高度一致，描述 4 行且标签单行、页面无溢出',
    tablet.columns === 1 && equalHeights(tablet.cards) && allDescriptionsFit(tablet.cards)
    && singleLineMeta(tablet.cards) && tablet.pageOverflow <= 1,
    JSON.stringify(tablet.cards.map((card) => [card.title, card.height, card.metaHeight])));

  // ---------- 手机 390：描述裁剪到 4 行后四张卡等高，标签不再折成两行 ----------
  await setViewport(390, 844, { mobile: true, touch: true, dpr: 1 });
  await t.goto('portals', 650);
  await waitFor(`document.querySelectorAll('.portal-card').length === 4`, 6000);
  await js(`(() => { const top = document.querySelector('.portal-grid').getBoundingClientRect().top + window.scrollY - 90; window.scrollTo({ top, behavior: 'instant' }); return true; })()`);
  await sleep(120);
  await t.shot('home-cards-mobile-390.png');
  const mobile390 = await measure();
  check('手机 390：四张卡等高（≤460px），描述 4 行无裁切、三枚标签均单行显示、页面无横向溢出',
    mobile390.columns === 1 && equalHeights(mobile390.cards) && allDescriptionsFit(mobile390.cards)
    && singleLineMeta(mobile390.cards) && mobile390.cards.every((card) => card.visibleMeta.length === 3 && card.height <= 460)
    && mobile390.pageOverflow <= 1,
    JSON.stringify(mobile390.cards.map((card) => [card.title, card.height, card.metaHeight, card.visibleMeta.length])));

  // ---------- 手机 320：窄屏标签只留两枚，四张卡仍等高不挤出屏幕 ----------
  await setViewport(320, 700, { mobile: true, touch: true, dpr: 1 });
  await t.goto('portals', 650);
  await waitFor(`document.querySelectorAll('.portal-card').length === 4`, 6000);
  await js(`(() => { const top = document.querySelector('.portal-grid').getBoundingClientRect().top + window.scrollY - 90; window.scrollTo({ top, behavior: 'instant' }); return true; })()`);
  await sleep(120);
  await t.shot('home-cards-mobile-320.png');
  const mobile320 = await measure();
  check('手机 320：窄屏标签收为两枚、四张卡等高，描述 4 行完整，页面无横向溢出',
    mobile320.columns === 1 && equalHeights(mobile320.cards) && allDescriptionsFit(mobile320.cards)
    && singleLineMeta(mobile320.cards) && mobile320.cards.every((card) => card.visibleMeta.length === 2)
    && mobile320.pageOverflow <= 1,
    JSON.stringify(mobile320.cards.map((card) => [card.title, card.height, card.visibleMeta])));

  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 650);
  await waitFor(`document.querySelectorAll('.portal-card').length === 4`, 6000);
  await js(`(() => { const top = document.querySelector('.portal-grid').getBoundingClientRect().top + window.scrollY - 80; window.scrollTo({ top, behavior: 'instant' }); return true; })()`);
  await sleep(120);
  await t.shot('home-cards-desktop.png');

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);
