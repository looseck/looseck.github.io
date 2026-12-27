/**
 * 立绘馆轻量增强：收藏备份导入导出、只看未收藏、排序、随机壁纸与 320/390/1280 布局。
 * 运行：node tests/gallery-enhance.test.mjs
 *
 * 立绘素材来自外站 CDN：随机壁纸自动弹窗在离线时会落到明确的失败/超时提示，
 * 测试同时接受在线自动弹窗与离线显式降级，避免把网络环境误判为代码回归。
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'gallery-enhance' });
let code = 1;

try {
  const { sleep, js, waitFor, check } = t;
  const FAV_KEY = 'mod-gallery-favorites-v1';

  async function waitListReady() {
    const ready = await waitFor(
      `Boolean(document.querySelector('#mod-gallery-grid')) && (
        !document.querySelector('#mod-gallery-grid').hidden
        || !document.querySelector('#mod-gallery-empty')?.hidden
      )`,
      7000
    );
    if (!ready) throw new Error('立绘馆列表未就绪');
    await sleep(180);
  }

  async function waitDetailReady() {
    const ready = await waitFor(
      `location.hash.startsWith('#gallery/')
        && Boolean(document.querySelector('.mod-gallery-detail'))
        && Boolean(document.querySelector('#mod-gallery-stage'))`,
      8000
    );
    if (!ready) throw new Error('立绘详情未就绪');
    await sleep(300);
  }

  const cardIds = () => js(
    `[...document.querySelectorAll('#mod-gallery-grid .mod-gallery-card')].map((el) => el.dataset.hero)`
  );
  const cardSets = () => js(
    `[...document.querySelectorAll('#mod-gallery-grid .mod-gallery-card__sets')].map((el) => parseInt(el.textContent, 10))`
  );
  const countText = () => js(`document.querySelector('#mod-gallery-count')?.textContent.trim() || ''`);
  const favCount = () => js(`document.querySelector('.mod-gallery-fav-filter__count')?.textContent.trim() || ''`);
  const storedFavs = () => js(`JSON.parse(localStorage.getItem(${JSON.stringify(FAV_KEY)}) || '[]')`);
  const toastText = () => js(`document.querySelector('.mod-gallery-toast')?.textContent || ''`);

  async function openMobileFilter() {
    await js(`(() => {
      const d = document.querySelector('.mod-gallery-filters');
      if (!d.open) d.querySelector('.mod-gallery-filter-head').click();
    })()`);
    await sleep(380);
  }

  async function setSort(value) {
    await js(`(() => {
      const select = document.querySelector('#mod-gallery-sort');
      select.value = ${JSON.stringify(value)};
      select.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await sleep(380);
  }

  async function resetFilters() {
    await js(`document.querySelector('#mod-gallery-filter-reset').click()`);
    await sleep(320);
  }

  async function importText(text, name = 'favorites.json') {
    return js(`(async () => {
      const input = document.querySelector('[data-fav-file]');
      const dt = new DataTransfer();
      dt.items.add(new File([${JSON.stringify(text)}], ${JSON.stringify(name)}, { type: 'application/json' }));
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 140));
      return {
        toast: document.querySelector('.mod-gallery-toast')?.textContent || '',
        count: document.querySelector('.mod-gallery-fav-filter__count')?.textContent.trim() || '',
        stored: JSON.parse(localStorage.getItem(${JSON.stringify(FAV_KEY)}) || '[]')
      };
    })()`);
  }

  // 先在浅色首页清空测试账号的收藏，再进入立绘馆，避免模块先加载旧收藏
  await t.setViewport(390, 844, { mobile: true });
  await t.goto('portals', 350);
  await js(`localStorage.removeItem(${JSON.stringify(FAV_KEY)}); sessionStorage.clear();`);
  await js(`location.hash = '#gallery'`);
  await waitFor(`Boolean(document.querySelector('.mod-gallery-root'))`, 6000);
  await waitListReady();
  await sleep(250);

  // ========== 390 初始布局：筛选折叠，结果栏双按钮等宽 ==========
  const layoutClosed = await js(`(() => {
    const R = (e) => {
      const b = e.getBoundingClientRect();
      return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +b.right.toFixed(1) };
    };
    const details = document.querySelector('.mod-gallery-filters');
    const label = document.querySelector('#mod-gallery-results-label');
    const actions = document.querySelector('.mod-gallery-results-actions');
    const buttons = [...document.querySelectorAll('.mod-gallery-results-actions .mod-gallery-random-btn')];
    return {
      vw: innerWidth,
      scrollW: document.documentElement.scrollWidth,
      open: details.open,
      label: R(label),
      actions: R(actions),
      buttons: buttons.map((b) => ({ text: b.textContent.trim(), ...R(b) })),
      exportDisabled: document.querySelector('[data-fav-export]').disabled,
      exportTitle: document.querySelector('[data-fav-export]').title
    };
  })()`);
  check('390：筛选默认折叠且结果栏两个随机按钮可见',
    layoutClosed.open === false
    && JSON.stringify(layoutClosed.buttons.map((b) => b.text)) === JSON.stringify(['随机逛一位', '随机壁纸']),
    JSON.stringify(layoutClosed));
  check('390：结果栏标题独占一行，两个按钮等宽并排且 44px 高',
    layoutClosed.actions.y >= layoutClosed.label.y + layoutClosed.label.h - 1
    && Math.abs(layoutClosed.buttons[0].y - layoutClosed.buttons[1].y) < 2
    && Math.abs(layoutClosed.buttons[0].w - layoutClosed.buttons[1].w) < 1.5
    && layoutClosed.buttons.every((b) => b.h >= 44 && b.x >= 0 && b.right <= 390.5),
    JSON.stringify({ label: layoutClosed.label, actions: layoutClosed.actions, buttons: layoutClosed.buttons }));
  check('390：初始无横向溢出', layoutClosed.scrollW <= 391, String(layoutClosed.scrollW));
  check('390：无收藏时导出按钮禁用并说明原因',
    layoutClosed.exportDisabled === true && layoutClosed.exportTitle.includes('还没有收藏'),
    JSON.stringify({ disabled: layoutClosed.exportDisabled, title: layoutClosed.exportTitle }));

  await openMobileFilter();
  const layoutOpen = await js(`(() => {
    const R = (e) => {
      const b = e.getBoundingClientRect();
      return { x: +b.x.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +b.right.toFixed(1) };
    };
    return {
      vw: innerWidth,
      scrollW: document.documentElement.scrollWidth,
      open: document.querySelector('.mod-gallery-filters').open,
      modes: [...document.querySelectorAll('.mod-gallery-fav-modes .mod-gallery-fav-filter')].map(R),
      tools: [...document.querySelectorAll('.mod-gallery-fav-tools .mod-gallery-fav-tool')].map(R),
      sort: R(document.querySelector('#mod-gallery-sort')),
      sorts: [...document.querySelectorAll('#mod-gallery-sort option')].map((o) => o.value)
    };
  })()`);
  check('390：展开筛选后收藏模式与备份工具都在视口内且触控 44px',
    layoutOpen.open === true
    && layoutOpen.modes.length === 2 && layoutOpen.modes.every((b) => b.h >= 44 && b.x >= 0 && b.right <= 390.5)
    && layoutOpen.tools.length === 2 && layoutOpen.tools.every((b) => b.h >= 44 && b.x >= 0 && b.right <= 390.5)
    && layoutOpen.scrollW <= 391,
    JSON.stringify(layoutOpen));
  check('390：排序提供默认 / 多到少 / 少到多三项，宽度不溢出',
    JSON.stringify(layoutOpen.sorts) === JSON.stringify(['default', 'sets-desc', 'sets-asc'])
    && layoutOpen.sort.right <= 390.5,
    JSON.stringify({ sorts: layoutOpen.sorts, sort: layoutOpen.sort }));

  // ========== 收藏、只看收藏、只看未收藏互斥 ==========
  const initialIds = await cardIds();
  const [fav0, fav1, newId] = initialIds;
  await js(`(() => {
    const bs = [...document.querySelectorAll('#mod-gallery-grid .mod-gallery-fav')];
    bs[0].click();
    bs[1].click();
  })()`);
  await sleep(280);

  let stored = await storedFavs();
  check('收藏两张卡片后本地存储与筛选计数同步',
    stored.length === 2 && stored.includes(fav0) && stored.includes(fav1)
    && (await favCount()) === '2'
    && await js(`document.querySelector('[data-fav-export]').disabled === false`),
    JSON.stringify({ stored, count: await favCount() }));
  check('收藏按钮心形状态同步',
    await js(`document.querySelector('[data-favorite-id="${fav0}"]').getAttribute('aria-pressed') === 'true'
      && document.querySelector('[data-favorite-id="${fav1}"]').getAttribute('aria-pressed') === 'true'`));

  await js(`document.querySelector('#mod-gallery-fav-filter').click()`);
  await sleep(360);
  let ids = await cardIds();
  check('只看收藏只显示已收藏角色并隐藏分页',
    ids.length === 2 && ids.includes(fav0) && ids.includes(fav1)
    && (await countText()) === '2 / 173 位角色'
    && await js(`document.querySelector('#mod-gallery-pager').hidden === true`)
    && await js(`document.querySelector('#mod-gallery-fav-filter').getAttribute('aria-pressed') === 'true'
      && document.querySelector('#mod-gallery-unfav-filter').getAttribute('aria-pressed') === 'false'`),
    JSON.stringify({ ids, count: await countText() }));

  await js(`document.querySelector('#mod-gallery-unfav-filter').click()`);
  await sleep(400);
  ids = await cardIds();
  const unfavState = await js(`({
    fav: document.querySelector('#mod-gallery-fav-filter').getAttribute('aria-pressed'),
    unfav: document.querySelector('#mod-gallery-unfav-filter').getAttribute('aria-pressed')
  })`);
  check('只看未收藏与只看收藏互斥，显示其余 171 位',
    unfavState.fav === 'false' && unfavState.unfav === 'true'
    && ids.length === 18 && !ids.includes(fav0) && !ids.includes(fav1)
    && (await countText()).includes('171 / 173 位角色')
    && await js(`document.querySelector('#mod-gallery-pager').hidden === false`),
    JSON.stringify({ unfavState, count: await countText(), first: ids[0] }));

  await resetFilters();
  check('重置关闭收藏筛选、恢复排序与 173 位列表',
    await js(`document.querySelector('#mod-gallery-fav-filter').getAttribute('aria-pressed') === 'false'
      && document.querySelector('#mod-gallery-unfav-filter').getAttribute('aria-pressed') === 'false'
      && document.querySelector('#mod-gallery-sort').value === 'default'`)
    && (await cardIds()).length === 18
    && (await countText()) === '173 / 173 位角色 · 第 1/10 页',
    JSON.stringify({ count: await countText() }));

  // ========== 排序：列表分页与详情侧栏使用同一顺序 ==========
  await setSort('sets-desc');
  const descSets = await cardSets();
  const descIds = await cardIds();
  check('立绘套数降序：第 1 页按套数非递增排序',
    descSets.length === 18 && descSets.every((value, i) => i === 0 || descSets[i - 1] >= value),
    JSON.stringify(descSets));

  await js(`location.hash = '#gallery/${descIds[0]}'`);
  await waitDetailReady();
  const detailOrder = await js(
    `[...document.querySelectorAll('#mod-gallery-hero-list .mod-gallery-hero-row')].slice(0, 12).map((a) => a.dataset.heroId)`
  );
  check('详情页左侧匹配列表沿用当前排序',
    JSON.stringify(detailOrder) === JSON.stringify(descIds.slice(0, 12)),
    JSON.stringify({ detailOrder, expected: descIds.slice(0, 12) }));

  await js(`document.querySelector('#mod-gallery-back').click()`);
  await waitFor(`location.hash === '#gallery' && Boolean(document.querySelector('#mod-gallery-grid'))`, 6000);
  await waitListReady();

  await setSort('sets-asc');
  const ascSets = await cardSets();
  const ascIds = await cardIds();
  check('立绘套数升序：第 1 页按套数非递减排序',
    ascSets.length === 18 && ascSets.every((value, i) => i === 0 || ascSets[i - 1] <= value),
    JSON.stringify(ascSets));
  check('立绘套数降序与升序产生不同列表顺序',
    JSON.stringify(descIds) !== JSON.stringify(ascIds),
    JSON.stringify({ desc: descIds.slice(0, 3), asc: ascIds.slice(0, 3) }));
  check('排序切换后仍保持 173 位分页', (await countText()) === '173 / 173 位角色 · 第 1/10 页', await countText());

  await js(`(() => {
    const i = document.querySelector('#mod-gallery-search');
    i.value = '女骑士';
    i.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(360);
  await js(`document.querySelector('#mod-gallery-fav-filter').click()`);
  await sleep(300);
  await resetFilters();
  const resetIds = await cardIds();
  check('重置会清空搜索、恢复默认排序并关闭收藏筛选',
    await js(`document.querySelector('#mod-gallery-search').value === ''
      && document.querySelector('#mod-gallery-sort').value === 'default'
      && document.querySelector('#mod-gallery-fav-filter').getAttribute('aria-pressed') === 'false'`)
    && JSON.stringify(resetIds) === JSON.stringify(initialIds),
    JSON.stringify({ first: resetIds[0], initial: initialIds[0] }));

  // ========== 收藏 JSON 导出 ==========
  const exportInfo = await js(`(async () => {
    const originalCreate = URL.createObjectURL;
    const originalClick = HTMLAnchorElement.prototype.click;
    let capturedBlob = null;
    let download = '';
    URL.createObjectURL = (blob) => { capturedBlob = blob; return 'blob:looseck-test-export'; };
    HTMLAnchorElement.prototype.click = function () { download = this.download; };
    try {
      document.querySelector('[data-fav-export]').click();
      await new Promise((resolve) => setTimeout(resolve, 60));
      const text = capturedBlob ? await capturedBlob.text() : '';
      return {
        download,
        type: capturedBlob?.type || '',
        size: capturedBlob?.size || 0,
        text,
        toast: document.querySelector('.mod-gallery-toast')?.textContent || ''
      };
    } finally {
      URL.createObjectURL = originalCreate;
      HTMLAnchorElement.prototype.click = originalClick;
    }
  })()`);
  let exportedPayload = null;
  try { exportedPayload = JSON.parse(exportInfo.text); } catch {}
  check('导出收藏生成规范 JSON 与日期文件名',
    exportedPayload?.schema === 'looseck-gallery-favorites'
    && exportedPayload?.version === 1
    && Array.isArray(exportedPayload?.heroIds)
    && exportedPayload.heroIds.length === 2
    && exportedPayload.heroIds.includes(fav0) && exportedPayload.heroIds.includes(fav1)
    && typeof exportedPayload.exportedAt === 'string' && !Number.isNaN(Date.parse(exportedPayload.exportedAt))
    && /^looseck-gallery-favorites-\d{4}-\d{2}-\d{2}\.json$/.test(exportInfo.download)
    && exportInfo.type === 'application/json',
    JSON.stringify({ download: exportInfo.download, type: exportInfo.type, payload: exportedPayload }));
  check('导出成功提示包含已导出数量',
    exportInfo.toast.includes('已导出 2 位收藏角色'),
    exportInfo.toast);

  // ========== 导入失败路径不修改现有收藏 ==========
  const invalidJson = await importText('{bad json', 'bad.json');
  check('导入非法 JSON 只提示错误，不改收藏',
    invalidJson.toast.includes('不是有效的 JSON')
    && JSON.stringify(invalidJson.stored) === JSON.stringify(stored),
    JSON.stringify(invalidJson));

  const wrongSchema = await importText(JSON.stringify({
    schema: 'other-app', version: 1, heroIds: [newId]
  }), 'wrong-schema.json');
  check('导入不支持的 schema 只提示错误，不改收藏',
    wrongSchema.toast.includes('格式或版本不支持')
    && JSON.stringify(wrongSchema.stored) === JSON.stringify(stored),
    JSON.stringify(wrongSchema));

  const wrongVersion = await importText(JSON.stringify({
    schema: 'looseck-gallery-favorites', version: 99, heroIds: [newId]
  }), 'wrong-version.json');
  check('导入不支持的版本只提示错误，不改收藏',
    wrongVersion.toast.includes('格式或版本不支持')
    && JSON.stringify(wrongVersion.stored) === JSON.stringify(stored),
    JSON.stringify(wrongVersion));

  const tooBig = await js(`(async () => {
    const input = document.querySelector('[data-fav-file]');
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(512 * 1024 + 10)], 'too-big.json', { type: 'application/json' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 120));
    return {
      toast: document.querySelector('.mod-gallery-toast')?.textContent || '',
      stored: JSON.parse(localStorage.getItem(${JSON.stringify(FAV_KEY)}) || '[]')
    };
  })()`);
  check('导入超过 512 KB 文件被拒绝且不改收藏',
    tooBig.toast.includes('收藏文件太大') && JSON.stringify(tooBig.stored) === JSON.stringify(stored),
    JSON.stringify({ toast: tooBig.toast, len: tooBig.stored.length }));

  // ========== 合法导入：增量合并、过滤未知与重复 id、同步 UI ==========
  const mergePayload = {
    schema: 'looseck-gallery-favorites',
    version: 1,
    exportedAt: '2026-12-27T00:00:00.000Z',
    heroIds: [fav0, fav0, 'no_such_hero', newId, newId]
  };
  const merged = await importText(JSON.stringify(mergePayload), 'merge.json');
  const mergedExpectedToast = '导入完成：新增 1 位，已有 1 位，忽略 3 个无效或重复项';
  check('导入合法 JSON 增量合并并统计新增/已有/忽略',
    merged.toast.includes(mergedExpectedToast)
    && merged.count === '3'
    && merged.stored.length === 3
    && merged.stored.includes(fav0) && merged.stored.includes(fav1) && merged.stored.includes(newId)
    && !merged.stored.includes('no_such_hero'),
    JSON.stringify(merged));
  const afterImportUi = await js(`({
    exportDisabled: document.querySelector('[data-fav-export]').disabled,
    count: document.querySelector('.mod-gallery-fav-filter__count')?.textContent.trim(),
    newHeart: document.querySelector('[data-favorite-id="${newId}"]')?.getAttribute('aria-pressed'),
    oldHeart: document.querySelector('[data-favorite-id="${fav0}"]')?.getAttribute('aria-pressed')
  })`);
  check('导入后列表心形、收藏数量和导出按钮同步',
    afterImportUi.exportDisabled === false && afterImportUi.count === '3'
    && afterImportUi.newHeart === 'true' && afterImportUi.oldHeart === 'true',
    JSON.stringify(afterImportUi));

  await js(`location.hash = '#gallery/${newId}'`);
  await waitDetailReady();
  const detailFav = await js(`(() => {
    const btn = document.querySelector('[data-detail-favorite]');
    return {
      pressed: btn?.getAttribute('aria-pressed'),
      text: btn?.querySelector('[data-favorite-text]')?.textContent,
      rowCurrent: document.querySelector('#mod-gallery-hero-list .is-current')?.dataset.heroId
    };
  })()`);
  check('导入后详情收藏按钮与侧栏当前角色同步',
    detailFav.pressed === 'true' && detailFav.text === '已收藏' && detailFav.rowCurrent === newId,
    JSON.stringify(detailFav));

  await js(`document.querySelector('#mod-gallery-back').click()`);
  await waitFor(`location.hash === '#gallery' && Boolean(document.querySelector('#mod-gallery-grid'))`, 6000);
  await waitListReady();

  // ========== 随机壁纸：限定单个结果时确定性命中，并验证自动弹窗或明确降级 ==========
  await resetFilters();
  await js(`(() => {
    const i = document.querySelector('#mod-gallery-search');
    i.value = 'knight_female';
    i.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(420);
  const singleIds = await cardIds();
  check('搜索唯一 id 后筛选结果只剩 1 位', singleIds.length === 1 && singleIds[0] === 'knight_female', JSON.stringify(singleIds));
  await js(`document.querySelector('#mod-gallery-random-wallpaper').click()`);
  const reached = await waitFor(`location.hash === '#gallery/knight_female'`, 2500);
  check('随机壁纸跳转到当前筛选命中角色', reached, await js(`location.hash`));
  await waitDetailReady();
  const outcomeReached = await waitFor(`(() => {
    const dialog = document.querySelector('#mod-gallery-export');
    const toast = document.querySelector('.mod-gallery-toast')?.textContent || '';
    return Boolean(dialog?.open) || /立绘加载失败|超时/.test(toast);
  })()`, 14000);
  const outcome = await js(`(() => {
    const dialog = document.querySelector('#mod-gallery-export');
    return {
      dialogOpen: Boolean(dialog?.open),
      heroText: document.querySelector('#mod-gallery-export-hero')?.textContent || '',
      toast: document.querySelector('.mod-gallery-toast')?.textContent || '',
      manualExport: Boolean(document.querySelector('[data-export-open]'))
    };
  })()`);
  check('随机壁纸在第一套立绘就绪后自动打开导出面板，或给出明确失败/超时降级',
    outcomeReached && (outcome.dialogOpen
      ? outcome.heroText.trim().length > 0
      : /立绘加载失败|超时/.test(outcome.toast) && outcome.manualExport),
    JSON.stringify(outcome));
  console.log(`INFO random-wallpaper outcome: ${outcome.dialogOpen ? 'auto-open' : 'explicit-fallback'}`);
  if (outcome.dialogOpen) await js(`document.querySelector('#mod-gallery-export-close')?.click()`);

  // ========== 320 小屏：结果栏与筛选无横向溢出 ==========
  await t.setViewport(320, 568, { mobile: true });
  await t.goto('gallery', 500);
  await waitFor(`Boolean(document.querySelector('.mod-gallery-root'))`, 6000);
  await waitListReady();
  await sleep(220);
  const layout320 = await js(`(() => {
    const R = (e) => {
      const b = e.getBoundingClientRect();
      return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +b.right.toFixed(1) };
    };
    const buttons = [...document.querySelectorAll('.mod-gallery-results-actions .mod-gallery-random-btn')];
    const details = document.querySelector('.mod-gallery-filters');
    return {
      vw: innerWidth,
      scrollW: document.documentElement.scrollWidth,
      open: details.open,
      buttons: buttons.map((b) => ({ text: b.textContent.trim(), ...R(b) }))
    };
  })()`);
  check('320：结果栏两个按钮等宽并排且不溢出',
    layout320.open === false
    && layout320.buttons.length === 2
    && Math.abs(layout320.buttons[0].y - layout320.buttons[1].y) < 2
    && Math.abs(layout320.buttons[0].w - layout320.buttons[1].w) < 1.5
    && layout320.buttons.every((b) => b.h >= 44 && b.x >= 0 && b.right <= 320.5)
    && layout320.scrollW <= 321,
    JSON.stringify(layout320));
  await openMobileFilter();
  const open320 = await js(`(() => {
    const bad = [...document.querySelectorAll('.mod-gallery-fav-filter, .mod-gallery-fav-tool, #mod-gallery-sort')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { cls: el.className, id: el.id, l: +r.left.toFixed(1), r: +r.right.toFixed(1), h: +r.height.toFixed(1) };
      })
      .filter((r) => r.l < 0 || r.r > 320.5 || r.h < 44);
    return { scrollW: document.documentElement.scrollWidth, bad };
  })()`);
  check('320：展开筛选后收藏/备份/排序控件不溢出且触控高度 ≥44',
    open320.scrollW <= 321 && open320.bad.length === 0,
    JSON.stringify(open320));

  // ========== 1280 桌面：结果栏保持单行，收藏持久化 ==========
  await t.setViewport(1280, 900, { mobile: false, touch: false });
  await t.goto('gallery', 500);
  await waitFor(`Boolean(document.querySelector('.mod-gallery-root'))`, 6000);
  await waitListReady();
  await sleep(220);
  const desktop = await js(`(() => {
    const R = (e) => {
      const b = e.getBoundingClientRect();
      return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +b.right.toFixed(1) };
    };
    const label = document.querySelector('#mod-gallery-results-label');
    const actions = document.querySelector('.mod-gallery-results-actions');
    const buttons = [...document.querySelectorAll('.mod-gallery-results-actions .mod-gallery-random-btn')];
    return {
      scrollW: document.documentElement.scrollWidth,
      open: document.querySelector('.mod-gallery-filters').open,
      label: R(label),
      actions: R(actions),
      buttons: buttons.map(R),
      favCount: document.querySelector('.mod-gallery-fav-filter__count')?.textContent.trim(),
      exportDisabled: document.querySelector('[data-fav-export]').disabled
    };
  })()`);
  check('1280：结果栏标题与两个按钮保持单行',
    desktop.open === true
    && desktop.label.x < desktop.buttons[0].x
    && Math.abs((desktop.label.y + desktop.label.h / 2) - (desktop.buttons[0].y + desktop.buttons[0].h / 2)) < 6
    && Math.abs(desktop.buttons[0].y - desktop.buttons[1].y) < 2
    && desktop.scrollW <= 1281,
    JSON.stringify(desktop));
  check('1280：刷新后收藏数量从本地存储恢复且可导出',
    desktop.favCount === '3' && desktop.exportDisabled === false,
    JSON.stringify({ favCount: desktop.favCount, exportDisabled: desktop.exportDisabled }));

  // ========== 高对比与减弱动效 ==========
  await js(`document.documentElement.dataset.contrast = 'high'`);
  await sleep(180);
  const hc = await js(`(() => {
    const a = document.querySelector('.mod-gallery-fav-tool');
    const b = document.querySelector('.mod-gallery-random-btn');
    const ca = getComputedStyle(a);
    const cb = getComputedStyle(b);
    return {
      toolBg: ca.backgroundColor, toolColor: ca.color, toolShadow: ca.boxShadow,
      btnBg: cb.backgroundColor, btnColor: cb.color
    };
  })()`);
  check('高对比：收藏工具与随机按钮为纯色深底白字且无阴影',
    hc.toolBg === 'rgb(11, 17, 27)' && hc.toolColor === 'rgb(255, 255, 255)'
    && hc.btnBg === 'rgb(11, 17, 27)' && hc.btnColor === 'rgb(255, 255, 255)'
    && hc.toolShadow === 'none',
    JSON.stringify(hc));
  await js(`delete document.documentElement.dataset.contrast`);
  await t.setReducedMotion(true);
  await sleep(120);
  const rm = await js(`(() => {
    const a = getComputedStyle(document.querySelector('.mod-gallery-fav-tool'));
    const b = getComputedStyle(document.querySelector('.mod-gallery-random-btn'));
    return { tool: a.transitionDuration, btn: b.transitionDuration, anim: b.animationName };
  })()`);
  const nearZeroDuration = (value) => value.split(',').every((v) => parseFloat(v) <= 0.001);
  check('减弱动效：新增按钮与收藏工具关闭过渡/动画',
    nearZeroDuration(rm.tool) && nearZeroDuration(rm.btn) && rm.anim === 'none',
    JSON.stringify(rm));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);