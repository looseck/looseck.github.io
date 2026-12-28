/**
 * 立绘馆列表分页、过渡动画、筛选重置、返回位置恢复与高对比/减弱动效。
 * 运行：node tests/gallery-pagination.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'gallery-pagination' });
let code = 1;

try {
  const { sleep, js, waitFor, check } = t;

  async function gotoRoute(route, wait = 500) {
    await t.goto(route, wait);
    await waitFor(
      `Boolean(document.body.dataset.view) && Boolean(document.querySelector('.mobile-nav-trigger'))`,
      6000
    );
    if (route === 'gallery' || String(route).startsWith('gallery/')) {
      await waitFor(`Boolean(document.querySelector('.mod-gallery-root'))`, 6000);
    }
    await sleep(180);
  }

  async function waitListReady() {
    await waitFor(
      `Boolean(document.querySelector('#mod-gallery-grid')) && (
        !document.querySelector('#mod-gallery-grid').hidden
        || !document.querySelector('#mod-gallery-empty')?.hidden
      )`,
      7000
    );
    await sleep(120);
  }

  const noOverflow = () => js(`document.documentElement.scrollWidth <= window.innerWidth + 1`);
  const statusText = () => js(
    `document.querySelector('#mod-gallery-pager')?.textContent.replace(/\\s+/g, ' ').trim() || ''`
  );
  const countText = () => js(`document.querySelector('#mod-gallery-count')?.textContent.trim() || ''`);
  const cardIds = () => js(
    `[...document.querySelectorAll('#mod-gallery-grid .mod-gallery-card')].map((el) => el.dataset.hero)`
  );

  async function clickPager(action, page = null) {
    const selector = page != null
      ? `[data-page-action="${action}"][data-page="${page}"]`
      : `[data-page-action="${action}"]`;
    const clicked = await js(`(() => {
      const b = document.querySelector('#mod-gallery-pager ${selector}');
      if (!b || b.disabled) return false;
      b.click();
      return true;
    })()`);
    if (!clicked) throw new Error(`无法点击分页按钮：${selector}`);
    await sleep(380);
  }

  // ========== 390 手机：首页、翻页过渡、筛选重置 ==========
  await t.setViewport(390, 844, { mobile: true });
  await gotoRoute('gallery');
  await waitListReady();

  let ids = await cardIds();
  check('390 首页渲染 18 张卡片', ids.length === 18, String(ids.length));
  check('390 分页栏可见', await js(
    `document.querySelector('#mod-gallery-pager').hidden === false
      && getComputedStyle(document.querySelector('#mod-gallery-pager')).display !== 'none'`
  ));
  check('390 首页状态为 第 1 / 10 页', (await statusText()).includes('第 1 / 10 页 · 共 173 位'), await statusText());
  check('390 计数包含页码', (await countText()).includes('173 / 173 位角色 · 第 1/10 页'), await countText());
  check('390 上一页禁用 / 下一页可用', await js(
    `document.querySelector('[data-page-action="prev"]').disabled === true
      && document.querySelector('[data-page-action="next"]').disabled === false`
  ));
  check('390 数字页码在手机隐藏', await js(
    `getComputedStyle(document.querySelector('.mod-gallery-pagebar__pages')).display === 'none'`
  ));
  check('390 首页无横向溢出', await noOverflow(), String(await js(`[document.documentElement.scrollWidth, window.innerWidth]`)));
  const page1Ids = ids;
  await t.shot('pag_390_page1.png');

  await js(`(() => {
    const r = document.documentElement;
    const p = r.style.scrollBehavior;
    r.style.scrollBehavior = 'auto';
    document.querySelector('#mod-gallery-pager').scrollIntoView({ block: 'center' });
    r.style.scrollBehavior = p;
  })()`);
  await sleep(220);
  await t.shot('pag_390_page1_bottom.png');

  // 下一页：立即进入离场状态，随后切换第 2 页
  await js(`document.querySelector('[data-page-action="next"]').click()`);
  await sleep(25);
  check('390 翻页出现离场状态', await js(
    `document.querySelector('#mod-gallery-grid').classList.contains('is-page-leaving')
      && document.querySelector('#mod-gallery-pager').getAttribute('aria-busy') === 'true'`
  ));
  await sleep(330);
  ids = await cardIds();
  check('390 第 2 页渲染 18 张卡片', ids.length === 18, String(ids.length));
  check('390 第 2 页卡片与第 1 页不重复', ids[0] !== page1Ids[0] && ids.every((id) => !page1Ids.includes(id)), ids[0]);
  check('390 状态为 第 2 / 10 页', (await statusText()).includes('第 2 / 10 页 · 共 173 位'), await statusText());
  check('390 计数显示第 2/10 页', (await countText()).includes('第 2/10 页'), await countText());
  check('390 第 2 页上一页可用', await js(`document.querySelector('[data-page-action="prev"]').disabled === false`));
  check('390 卡片保留入场动画类', await js(
    `document.querySelectorAll('#mod-gallery-grid .mod-gallery-card.is-enter').length > 0`
  ));
  check('390 焦点移到结果区标签', await js(
    `document.activeElement?.id === 'mod-gallery-results-label'`
  ), await js(`document.activeElement?.id || document.activeElement?.tagName`));
  const resultsTop = await js(`document.querySelector('.mod-gallery-results').getBoundingClientRect().top`);
  check('390 滚动定位到结果区顶部', resultsTop >= 50 && resultsTop <= 150, String(resultsTop));
  check('390 第 2 页无横向溢出', await noOverflow());
  await t.shot('pag_390_page2.png');

  // 搜索重置回第 1 页；结果不足一页时分页栏隐藏
  await js(`(() => {
    const i = document.querySelector('#mod-gallery-search');
    i.value = '女骑士';
    i.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(480);
  check('390 搜索后回到第 1 页并隐藏分页栏', await js(
    `document.querySelector('#mod-gallery-pager').hidden === true`
  ), await statusText());
  const searchIds = await cardIds();
  check('390 搜索得到不超过 18 条结果', searchIds.length >= 1 && searchIds.length <= 18, String(searchIds.length));
  check('390 搜索计数无页码后缀', /^\d+ \/ 173 位角色$/.test(await countText()), await countText());
  await js(`document.querySelector('#mod-gallery-filter-reset').click()`);
  await sleep(300);
  check('390 重置回到 173 位第 1 页并显示分页栏',
    (await cardIds()).length === 18 && (await statusText()).includes('第 1 / 10 页 · 共 173 位'),
    await statusText());

  // 连续翻到第 10 页
  for (let i = 0; i < 9; i += 1) await clickPager('next');
  ids = await cardIds();
  check('390 第 10 页有 11 张卡片', ids.length === 11, String(ids.length));
  check('390 第 10 页下一页禁用', await js(`document.querySelector('[data-page-action="next"]').disabled === true`));
  check('390 第 10 页状态', (await statusText()).includes('第 10 / 10 页 · 共 173 位'), await statusText());

  // 回到第 3 页，准备测试返回记忆
  for (let i = 0; i < 7; i += 1) await clickPager('prev');
  ids = await cardIds();
  check('390 回到第 3 页', (await statusText()).includes('第 3 / 10 页 · 共 173 位') && ids.length === 18, await statusText());
  const page3Ids = ids;

  await js(`(() => {
    const cards = [...document.querySelectorAll('#mod-gallery-grid .mod-gallery-card')];
    cards[5].scrollIntoView({ block: 'center', behavior: 'instant' });
    return true;
  })()`);
  await sleep(140);
  const saved = await js(`(() => {
    const cards = [...document.querySelectorAll('#mod-gallery-grid .mod-gallery-card')];
    const card = cards[5];
    return {
      heroId: card.dataset.hero,
      scrollY: window.scrollY,
      offset: card.getBoundingClientRect().top
    };
  })()`);
  check('390 准备好第 3 页滚动状态', saved.offset > 100 && saved.scrollY > 100, JSON.stringify(saved));
  await js(`document.querySelector('#mod-gallery-grid .mod-gallery-card:nth-child(6) .mod-gallery-card__link').click()`);
  const detailReady = await waitFor(
    `location.hash.startsWith('#gallery/') && Boolean(document.querySelector('#gallery-detail-title'))`,
    7000
  );
  check('390 点击卡片打开详情', detailReady, await js(`location.hash`));
  await sleep(250);
  await js(`document.querySelector('#mod-gallery-back').click()`);
  await sleep(900);
  await waitListReady();
  ids = await cardIds();
  check('390 返回恢复第 3 页', (await statusText()).includes('第 3 / 10 页 · 共 173 位'), await statusText());
  check('390 返回渲染第 3 页卡片', ids.length === 18 && ids[0] === page3Ids[0], ids[0]);
  check('390 返回恢复被点卡片视口偏移', await (async () => {
    const top = await js(`(() => {
      const c = document.querySelector('#mod-gallery-grid .mod-gallery-card[data-hero="${saved.heroId}"]');
      return c ? c.getBoundingClientRect().top : null;
    })()`);
    return top != null && Math.abs(top - saved.offset) <= 8;
  })(), JSON.stringify({
    saved,
    now: await js(`(() => {
      const c = document.querySelector('#mod-gallery-grid .mod-gallery-card[data-hero="${saved.heroId}"]');
      return { top: c?.getBoundingClientRect().top, scrollY: window.scrollY };
    })()`)
  }));
  check('390 返回 scrollY 接近保存值', await (async () => {
    const y = await js(`window.scrollY`);
    return Math.abs(y - saved.scrollY) <= 40;
  })(), String(await js(`window.scrollY`)));
  check('390 返回不播放入场动画', await js(
    `document.querySelectorAll('#mod-gallery-grid .mod-gallery-card.is-enter').length === 0`
  ));
  check('390 返回计数显示第 3/10 页', (await countText()).includes('第 3/10 页'), await countText());
  check('390 返回无横向溢出', await noOverflow());
  await t.shot('pag_390_return_page3.png');

  // 浏览器返回同样恢复页码与位置
  await js(`document.querySelector('#mod-gallery-grid .mod-gallery-card:nth-child(6) .mod-gallery-card__link').click()`);
  await waitFor(
    `location.hash.startsWith('#gallery/') && Boolean(document.querySelector('#gallery-detail-title'))`,
    7000
  );
  await sleep(250);
  await js(`history.back()`);
  await sleep(900);
  await waitListReady();
  check('390 history.back 恢复第 3 页状态', (await statusText()).includes('第 3 / 10 页 · 共 173 位'), await statusText());
  check('390 history.back 渲染第 3 页首卡', (await cardIds())[0] === page3Ids[0]);

  // 从首页重新进入应回到第 1 页顶部
  await js(`location.hash = '#portals'`);
  await sleep(500);
  await js(`location.hash = '#gallery'`);
  await sleep(800);
  await waitListReady();
  check('390 从首页新进入回到第 1 页', (await statusText()).includes('第 1 / 10 页 · 共 173 位'), await statusText());
  check('390 从首页新进入滚动接近顶部', (await js(`window.scrollY`)) < 30, String(await js(`window.scrollY`)));

  // ========== 320 小屏 ==========
  await t.setViewport(320, 640, { mobile: true });
  await gotoRoute('gallery');
  await waitListReady();
  const bar320 = await js(`(() => {
    const p = document.querySelector('#mod-gallery-pager').getBoundingClientRect();
    const bs = [...document.querySelectorAll('#mod-gallery-pager .mod-gallery-pagebar__btn')].map((b) => {
      const r = b.getBoundingClientRect();
      return { w: r.width, h: r.height, l: r.left, r: r.right };
    });
    return {
      p: { l: p.left, r: p.right, w: p.width, h: p.height },
      bs,
      pages: getComputedStyle(document.querySelector('.mod-gallery-pagebar__pages')).display,
      status: getComputedStyle(document.querySelector('.mod-gallery-pagebar__status')).display
    };
  })()`);
  check('320 分页栏不超出视口', bar320.p.l >= 0 && bar320.p.r <= 320.5 && bar320.p.w > 250, JSON.stringify(bar320.p));
  check('320 分页按钮 44px 触控且不溢出',
    bar320.bs.length === 2 && bar320.bs.every((b) => b.h >= 44 && b.l >= 0 && b.r <= 320.5),
    JSON.stringify(bar320.bs));
  check('320 数字页码隐藏 / 状态可见', bar320.pages === 'none' && bar320.status !== 'none', JSON.stringify(bar320));
  check('320 无横向溢出', await noOverflow(), String(await js(`[document.documentElement.scrollWidth, window.innerWidth]`)));
  await t.shot('pag_320_page1.png');

  // ========== 1280 桌面：数字页码与末页 ==========
  await t.setViewport(1280, 800, { mobile: false, touch: false });
  await gotoRoute('gallery');
  await waitListReady();
  check('桌面显示数字页码', await js(`getComputedStyle(document.querySelector('.mod-gallery-pagebar__pages')).display === 'flex'`));
  check('桌面有足够数字页码按钮', await js(`document.querySelectorAll('.mod-gallery-pagebar__num').length >= 5`));
  await clickPager('page', 5);
  check('桌面第 5 页 aria-current 正确', await js(
    `document.querySelector('.mod-gallery-pagebar__num.is-current')?.textContent === '5'
      && document.querySelector('.mod-gallery-pagebar__num.is-current')?.getAttribute('aria-current') === 'page'`
  ));
  check('桌面第 5 页有 20 张卡片', (await cardIds()).length === 20);
  check('桌面第 5 页出现省略号间隔', await js(`document.querySelectorAll('.mod-gallery-pagebar__gap').length >= 1`));
  await clickPager('page', 9);
  check('桌面第 9 页 13 张卡片且下一页禁用',
    (await cardIds()).length === 13 && await js(`document.querySelector('[data-page-action="next"]').disabled === true`));
  check('桌面无横向溢出', await noOverflow());
  await t.shot('pag_desktop_page9.png');

  // ========== 减弱动效 ==========
  await t.setReducedMotion(true);
  await t.setViewport(390, 844, { mobile: true });
  await gotoRoute('gallery');
  await waitListReady();
  await sleep(250);
  await js(`document.querySelector('[data-page-action="next"]').click()`);
  await sleep(30);
  check('减弱动效下立即切换第 2 页', (await statusText()).includes('第 2 / 10 页 · 共 173 位'), await statusText());
  check('减弱动效下无离场/入场动画类', await js(
    `!document.querySelector('#mod-gallery-grid').classList.contains('is-page-leaving')
      && document.querySelectorAll('#mod-gallery-grid .is-enter').length === 0`
  ));
  await t.setReducedMotion(false);

  // ========== 静态渐变背景 ==========
  await t.setViewport(390, 844, { mobile: true });
  await gotoRoute('gallery');
  await waitListReady();
  const readPagerLook = `(() => {
    const p = document.querySelector('#mod-gallery-pager');
    const b = document.querySelector('.mod-gallery-pagebar__btn');
    return { bg: getComputedStyle(p).backgroundColor, color: getComputedStyle(b).color };
  })()`;
  const normalPager = await js(readPagerLook);
  await js(`document.documentElement.dataset.contrast = 'high'`);
  await sleep(260);
  const hc = await js(readPagerLook);
  check('静态渐变背景：分页栏配色保持普通模式原样',
    JSON.stringify(hc) === JSON.stringify(normalPager),
    JSON.stringify({ normalPager, hc }));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);