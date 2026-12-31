/**
 * 小工具舱（#tool/mini-bay）回归：
 * 1. 工具箱第三张卡片入口、单页工作台标题与标签；
 * 2. 左搜索/筛选 + 右摘要卡 + 桌面浮窗 / 手机抽屉 / 底部工具坞；
 * 3. 按需加载（首次打开才注入样式与挂载）、天气摘要与详细天气窗（Open-Meteo 模拟响应）；
 * 4. 浮窗拖动、最小化、最大化、关闭重开保留内容、整理窗口、全部最小化；
 * 5. 文本净化器五条规则实时生效与持久化（沿用既有核心断言）；
 * 6. 鲸语鲸言窗口基础编码与关闭重开保留会话内容；
 * 7. 搜索 / 来源 / 状态筛选与空状态重置；
 * 8. 手机 390 / 320 / 844×390：摘要目录、底部抽屉、标签切换、滚动锁定与无溢出；
 * 9. 与基地冷却核心共享 Open-Meteo 缓存；高对比 / 主题色 / 减弱动效。
 * 运行：node tests/mini-bay.test.mjs --chrome <path> [--shots <dir>]
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'mini-bay' });
let code = 1;

import { WEATHER_STUB } from './helpers/weather-stub.mjs';

await t.send('Page.addScriptToEvaluateOnNewDocument', { source: WEATHER_STUB });

const SAMPLE = '看这个视频\u200B https://www.bilibili.com/video/BV1xx411c7mD?vd_source=abc&spm_id_from=333.1007&p=2&t=12.5 。\r\n这是一段被硬换行\r\n拆开的文字，包含AI和2026年数据。\r\n\r\n联系 13812345678，邮箱 test@example.com';
const SAMPLE_LF = SAMPLE.replace(/\r\n/g, '\n');
const EXPECTED_DEFAULT = '看这个视频 https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=12.5 。这是一段被硬换行拆开的文字，包含AI和2026年数据。\n\n联系 13812345678，邮箱 test@example.com';
const EXPECTED_ALL = '看这个视频 https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=12.5 。这是一段被硬换行拆开的文字，包含 AI 和 2026 年数据。\n\n联系 138****5678，邮箱 te***@example.com';
const DEFAULT_CHIPS = ['invisible', 'links', 'linebreaks'];

try {
  const { js, sleep, waitFor, check } = t;

  async function openBay(wait = 450) {
    await t.goto('tool/mini-bay', wait);
    const ready = await waitFor(
      `document.querySelectorAll('[data-mb-open]').length === 6
        && document.querySelector('[data-mb-open="weather"] .mod-mb-card__summary')?.textContent.includes('杭州')
        && Boolean(document.querySelector('[data-mb-float-root]'))`,
      6000
    );
    if (!ready) throw new Error('小工具舱摘要工作台未就绪');
    await sleep(200);
  }

  async function openTool(toolId) {
    await js(`document.querySelector('[data-mb-open="${toolId}"]').click(); true`);
    const sel = toolId === 'weather' ? '.mod-mw-root'
      : toolId === 'text-cleaner' ? '.mod-tc-root'
      : toolId === 'whale-talk' ? '.mod-wt-root'
      : toolId === 'code-forge' ? '.mod-cf-root'
      : toolId === 'hash-check' ? '.mod-hc-root' : '.mod-td-root';
    const winSel = `.mod-mb-win[data-mb-win="${toolId}"]`;
    const ready = await waitFor(
      `(() => {
        const win = document.querySelector('${winSel}');
        if (!win || win.dataset.state !== 'ready') return false;
        return Boolean(win.querySelector('${sel}') || document.querySelector('[data-mb-sheet-body] ${sel}'));
      })()`,
      7000
    );
    if (!ready) throw new Error(`工具 ${toolId} 未就绪`);
    await sleep(240);
  }

  async function realClick(x, y) {
    await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
    await sleep(30);
    await t.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(40);
    await t.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  }

  const readCleaner = () => js(`(() => {
    const root = document.querySelector('.mod-tc-root');
    if (!root) return null;
    const input = root.querySelector('[data-tc-input]');
    const status = root.querySelector('[data-tc-status]');
    const copy = root.querySelector('[data-tc-copy]');
    const clear = root.querySelector('[data-tc-clear]');
    const chips = {};
    root.querySelectorAll('[data-tc-rule]').forEach((chip) => { chips[chip.dataset.tcRule] = chip.getAttribute('aria-pressed'); });
    return {
      text: input?.value ?? null,
      count: root.querySelector('[data-tc-count]')?.textContent || '',
      status: root.querySelector('[data-tc-status-text]')?.textContent || '',
      tone: status?.dataset.tone || '',
      hint: root.querySelector('.mod-tc-meta__hint')?.textContent || '',
      ruleCount: root.querySelector('[data-tc-rule-count]')?.textContent || '',
      copyDisabled: Boolean(copy?.disabled),
      clearDisabled: Boolean(clear?.disabled),
      actionCount: root.querySelectorAll('[data-tc-run], [data-tc-restore], .mod-tc-actions').length,
      chipCount: root.querySelectorAll('[data-tc-rule]').length,
      chips,
      storageDump: JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((key) => [key, localStorage.getItem(key)])))
    };
  })()`);

  const pasteCleaner = (value) => js(`(() => {
    const input = document.querySelector('[data-tc-input]');
    input.value = ${JSON.stringify(value)};
    input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true }));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);

  const typeCleaner = (value) => js(`(() => {
    const input = document.querySelector('[data-tc-input]');
    input.value = ${JSON.stringify(value)};
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);

  // ---------- 1. 工具箱入口 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tools', 550);
  await waitFor(`document.querySelectorAll('#tool-list .module-card').length === 7`, 6000);
  const listCard = await js(`(() => {
    const card = [...document.querySelectorAll('#tool-list .module-card')].find((item) => item.querySelector('a[href="#tool/mini-bay"]'));
    if (!card) return { found: false };
    const img = card.querySelector('.module-card__img');
    return {
      found: true,
      count: document.querySelectorAll('#tool-list .module-card').length,
      title: card.querySelector('.module-card__title')?.textContent || '',
      href: card.querySelector('a[href="#tool/mini-bay"]')?.getAttribute('href') || '',
      accent: card.style.getPropertyValue('--accent').trim(),
      index: card.querySelector('.module-card__index')?.textContent || '',
      cover: img?.getAttribute('src') || ''
    };
  })()`);
  check('工具箱卡片：小工具舱标题、识别色与入口路由不变（雨窗解压加入后共 7 张）',
    listCard.found && listCard.count === 7 && listCard.title === '小工具舱'
    && listCard.href === '#tool/mini-bay' && listCard.accent === '#74ffd0'
    && listCard.index === 'TOOL_03' && listCard.cover === 'assets/covers/mini-bay.svg',
    JSON.stringify(listCard));

  // ---------- 2. 工作台摘要目录 + 按需加载 ----------
  await openBay();
  const shell = await js(`(() => {
    const root = document.querySelector('#tool-view-root');
    const cards = [...document.querySelectorAll('[data-mb-open]')];
    const weather = document.querySelector('[data-mb-open="weather"]');
    const dock = document.querySelector('[data-mb-dock]');
    return {
      hash: location.hash,
      title: root.querySelector('#tool-detail-title')?.getAttribute('aria-label') || root.querySelector('#tool-detail-title')?.textContent?.trim() || '',
      back: root.querySelector('.view-back')?.getAttribute('href') || '',
      status: root.querySelector('.detail-status')?.textContent?.trim() || '',
      tags: [...root.querySelectorAll('.detail-tag')].map((item) => item.textContent),
      kicker: document.querySelector('.mod-mini-bay-kicker')?.textContent || '',
      countLabel: document.querySelector('.mod-mini-bay-count')?.textContent?.replace(/\\s+/g, ' ').trim() || '',
      cardIds: cards.map((card) => card.dataset.mbOpen),
      cardCount: cards.length,
      weatherFeatured: weather.classList.contains('mod-mb-card--featured'),
      weatherBadge: weather.querySelector('.mod-mb-badge')?.textContent || '',
      badges: cards.map((card) => card.querySelector('.mod-mb-badge')?.textContent || ''),
      weatherSummary: weather.querySelector('.mod-mb-card__summary')?.textContent || '',
      thirdLevelLinks: cards.filter((card) => card.querySelector('a[href^="#tool/"]')).length,
      mountedBeforeOpen: document.querySelectorAll('.mod-tc-root, .mod-wt-root, .mod-mw-root, .mod-cf-root, .mod-hc-root, .mod-td-root').length,
      toolStylesBeforeOpen: document.querySelectorAll('link[data-mini-tool-style]').length,
      dockHidden: dock?.hidden,
      floatRootExists: Boolean(document.querySelector('[data-mb-float-root]')),
      cardsInsideMount: cards.every((card) => card.closest('[data-module-mount]')),
      floatRootInBody: document.querySelector('[data-mb-float-root]')?.parentElement === document.body
    };
  })()`);
  check('工作台：6 张摘要卡（天气置顶跨列）、OPEN-METEO / LOCAL 徽标、天气摘要实时更新且无三级链接',
    shell.hash === '#tool/mini-bay' && shell.title === '小工具舱' && shell.back === '#tools'
    && shell.status === '可用' && shell.tags.includes('小工具合集') && shell.tags.includes('天气观测站') && shell.tags.includes('本地处理')
    && shell.kicker === 'MINI_TOOL_BAY // LOCAL + LIVE'
    && shell.countLabel.includes('6 件工具 · 本地优先'),
    JSON.stringify(shell));
  check('摘要卡：天气置顶跨列、来源徽标与摘要文字正确，卡片均在模块挂载区',
    shell.cardCount === 6
    && shell.cardIds.join(',') === 'weather,text-cleaner,whale-talk,code-forge,hash-check,text-diff'
    && shell.weatherFeatured
    && shell.weatherBadge === 'OPEN-METEO'
    && shell.badges.join(',') === 'OPEN-METEO,LOCAL,LOCAL,LOCAL,LOCAL,LOCAL'
    && /杭州 13°C · 多云/.test(shell.weatherSummary)
    && shell.weatherSummary.includes('更新 ')
    && shell.thirdLevelLinks === 0
    && shell.cardsInsideMount,
    JSON.stringify(shell));
  check('按需加载：进入小工具舱不预挂载任何工具、不注入子工具样式，浮层挂在 body 且工具坞初始隐藏',
    shell.mountedBeforeOpen === 0
    && shell.toolStylesBeforeOpen === 0
    && shell.floatRootExists
    && shell.floatRootInBody
    && shell.dockHidden === true,
    JSON.stringify(shell));

  // 桌面悬停：工具卡片按卡片动效规范上移 3px、边框变亮并出现柔和投影，移开恢复
  const cardCenter = await js(`(() => {
    const el = document.querySelector('[data-mb-open="weather"]');
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, border: cs.borderTopColor, shadow: cs.boxShadow };
  })()`);
  const readCardHover = `(() => {
    const el = document.querySelector('[data-mb-open="weather"]');
    const cs = getComputedStyle(el);
    return { moveY: new DOMMatrixReadOnly(cs.transform === 'none' ? '' : cs.transform).m42, border: cs.borderTopColor, shadow: cs.boxShadow };
  })()`;
  await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cardCenter.x, y: cardCenter.y });
  await sleep(300);
  const hoveredCard = await js(readCardHover);
  await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 4, y: 4 });
  await sleep(300);
  const idleCard = await js(readCardHover);
  check('工具卡片悬停：桌面鼠标悬停上移 3px、边框与投影增强，移开后回位',
    hoveredCard.moveY <= -2.5 && hoveredCard.moveY >= -3.5
    && hoveredCard.border !== cardCenter.border
    && hoveredCard.shadow !== 'none'
    && Math.abs(idleCard.moveY) < 0.01,
    JSON.stringify({ idle: cardCenter, hoveredCard, idleCard }));

  // ---------- 3. 天气观测站窗口 ----------
  await openTool('weather');
  const weather = await js(`(() => {
    const win = document.querySelector('[data-mb-win="weather"]');
    const root = win.querySelector('.mod-mw-root');
    const rect = win.getBoundingClientRect();
    const hours = [...root.querySelectorAll('.mod-mw-hour')];
    const days = [...root.querySelectorAll('.mod-mw-day')];
    const cards = [...document.querySelectorAll('[data-mb-open]')];
    return {
      hidden: win.hidden,
      active: win.classList.contains('is-active'),
      rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height, right: rect.right, bottom: rect.bottom },
      title: win.querySelector('.mod-mw-title, .mod-mb-win__title')?.textContent || '',
      winTitle: win.querySelector('.mod-mw-title')?.textContent || win.querySelector('.mod-mb-win__title')?.textContent || '',
      source: root.dataset.source,
      temp: root.querySelector('[data-mw-temp]').textContent,
      desc: root.querySelector('[data-mw-desc]').textContent,
      badge: root.querySelector('[data-mw-badge]').textContent,
      metrics: [...root.querySelectorAll('.mod-mw-metric')].map((item) => item.textContent),
      hours: hours.length,
      firstHour: hours[0]?.querySelector('.mod-mw-hour__time')?.textContent || '',
      secondHour: hours[1]?.querySelector('.mod-mw-hour__time')?.textContent || '',
      days: days.length,
      dayLabels: days.map((day) => day.querySelector('.mod-mw-day__name')?.textContent || ''),
      sunrise: root.querySelector('[data-mw-sunrise]').textContent,
      sunset: root.querySelector('[data-mw-sunset]').textContent,
      updated: root.querySelector('[data-mw-updated]').textContent,
      dockHidden: document.querySelector('[data-mb-dock]').hidden,
      dockItems: [...document.querySelectorAll('[data-mb-dock-item]')].map((b) => b.dataset.mbDockItem),
      hint: document.querySelector('[data-mb-open="weather"] .mod-mb-card__hint').textContent,
      openAttr: document.querySelector('[data-mb-open="weather"]').dataset.open,
      styleLinks: [...document.querySelectorAll('link[data-mini-tool-style]')].map((link) => link.getAttribute('href')),
      tcMounted: Boolean(document.querySelector('.mod-tc-root')),
      wtMounted: Boolean(document.querySelector('.mod-wt-root')),
      headerZ: Number(getComputedStyle(win).zIndex)
    };
  })()`);
  check('天气窗口：首次打开才加载样式并显示 LIVE 数据，当前 / 6 指标 / 24 小时 / 7 天完整',
    !weather.hidden && weather.active
    && weather.source === 'live' && weather.temp === '13' && weather.desc === '多云'
    && weather.badge === 'LIVE'
    && weather.metrics.length === 6 && weather.metrics.some((item) => item.includes('湿度') && item.includes('64%'))
    && weather.metrics.some((item) => item.includes('降水概率') && item.includes('15%'))
    && weather.hours === 24 && weather.firstHour === '现在' && weather.secondHour !== '--:--'
    && weather.days === 7 && weather.dayLabels[0] === '今天' && weather.dayLabels[1] === '明天'
    && weather.sunrise === '06:52' && weather.sunset === '17:05'
    && /更新于 |缓存于 /.test(weather.updated)
    && weather.styleLinks.length === 1 && weather.styleLinks[0].endsWith('/modules/tools/mini-bay/weather.css')
    && !weather.tcMounted && !weather.wtMounted,
    JSON.stringify(weather));
  check('天气窗口：480 宽靠右、在视口内，激活边框 / 工具坞与摘要卡已打开状态同步，层级高于站点导航',
    Math.abs(weather.rect.w - 480) < 1
    && weather.rect.x > 700 && weather.rect.y >= 70 && weather.rect.right <= 1280 && weather.rect.bottom <= 900
    && weather.dockHidden === false && weather.dockItems.join(',') === 'weather'
    && weather.hint.includes('窗口已打开') && weather.openAttr === 'true'
    && weather.headerZ >= 2000,
    JSON.stringify(weather));

  const beforeRefresh = await js(`window.__weatherCalls`);
  await js(`document.querySelector('[data-mw-refresh]').click(); true`);
  const refreshed = await waitFor(`window.__weatherCalls > ${beforeRefresh} && !document.querySelector('[data-mw-refresh]').classList.contains('is-spinning')`, 3000);
  check('天气手动刷新绕过缓存重新请求 Open-Meteo，完成后恢复刷新按钮', refreshed && await js(`document.querySelector('[data-mw-badge]').textContent === 'LIVE'`), 'refresh');

  const dragged = await js(`(() => {
    const win = document.querySelector('[data-mb-win="weather"]');
    const bar = win.querySelector('[data-mb-drag]');
    const before = win.getBoundingClientRect();
    const opts = (x, y) => ({ bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: y });
    bar.dispatchEvent(new PointerEvent('pointerdown', opts(before.x + 60, before.y + 20)));
    bar.dispatchEvent(new PointerEvent('pointermove', opts(before.x - 40, before.y + 80)));
    bar.dispatchEvent(new PointerEvent('pointerup', opts(before.x - 40, before.y + 80)));
    const moved = win.getBoundingClientRect();
    bar.dispatchEvent(new PointerEvent('pointerdown', opts(moved.x + 60, moved.y + 20)));
    bar.dispatchEvent(new PointerEvent('pointermove', opts(-9999, -9999)));
    bar.dispatchEvent(new PointerEvent('pointerup', opts(-9999, -9999)));
    const clamped = win.getBoundingClientRect();
    return { dx: Math.round(moved.x - before.x), dy: Math.round(moved.y - before.y), clampedLeft: clamped.left, clampedTop: clamped.top };
  })()`);
  check('浮窗标题栏可拖动约 -100×60，并限制在可视区内（标题栏不会丢出屏幕）',
    Math.abs(dragged.dx + 100) <= 2 && Math.abs(dragged.dy - 60) <= 2
    && dragged.clampedLeft >= 11 && dragged.clampedTop >= 11,
    JSON.stringify(dragged));

  const windowOps = await js(`(async () => {
    const win = document.querySelector('[data-mb-win="weather"]');
    const panel = win.querySelector('[data-mb-win-max]');
    const min = win.querySelector('[data-mb-win-min]');
    const close = win.querySelector('[data-mb-win-close]');
    min.click();
    await new Promise((r) => setTimeout(r, 60));
    const minimized = { hidden: win.hidden, hint: document.querySelector('[data-mb-open="weather"] .mod-mb-card__hint').textContent, dockStill: [...document.querySelectorAll('[data-mb-dock-item]')].map((b) => b.dataset.mbDockItem) };
    document.querySelector('[data-mb-dock-item="weather"]').click();
    await new Promise((r) => setTimeout(r, 240));
    const restored = !win.hidden;
    win.querySelector('[data-mb-win-max]').click();
    await new Promise((r) => setTimeout(r, 50));
    win.getAnimations().forEach((anim) => { try { anim.finish(); } catch {} });
    await new Promise((r) => setTimeout(r, 80));
    const maxRect = win.getBoundingClientRect();
    const maxState = { maxed: win.classList.contains('is-maximized'), left: maxRect.left, top: maxRect.top, right: maxRect.right, bottom: maxRect.bottom, layoutRight: document.documentElement.clientWidth };
    win.querySelector('[data-mb-win-max]').click();
    const unmixed = !win.classList.contains('is-maximized');
    close.click();
    await new Promise((r) => setTimeout(r, 60));
    const closed = { hidden: win.hidden, dock: [...document.querySelectorAll('[data-mb-dock-item]')].map((b) => b.dataset.mbDockItem), hint: document.querySelector('[data-mb-open="weather"] .mod-mb-card__hint').textContent, openAttr: document.querySelector('[data-mb-open="weather"]').dataset.open };
    return { minimized, restored, maxState, unmixed, closed };
  })()`);
  check('最小化 / 工具坞恢复、最大化 / 还原、关闭后移出工具坞但保留会话',
    windowOps.minimized.hidden === true
    && windowOps.minimized.hint.includes('已最小化')
    && windowOps.minimized.dockStill.join(',') === 'weather'
    && windowOps.restored === true
    && windowOps.maxState.maxed && windowOps.maxState.left === 16 && windowOps.maxState.top === 16
    && windowOps.maxState.right <= windowOps.maxState.layoutRight - 16 && windowOps.maxState.right >= windowOps.maxState.layoutRight - 32
    && windowOps.maxState.bottom === 884
    && windowOps.unmixed === true
    && windowOps.closed.hidden === true && windowOps.closed.dock.length === 0
    && windowOps.closed.hint.includes('重新打开') && windowOps.closed.openAttr === 'false',
    JSON.stringify(windowOps));
  await openTool('weather');
  const reopenedWeather = await js(`({
    roots: document.querySelectorAll('.mod-mw-root').length,
    temp: document.querySelector('.mod-mw-root [data-mw-temp]')?.textContent || '',
    styles: [...document.querySelectorAll('link[data-mini-tool-style]')].map((link) => link.getAttribute('href')),
    visible: !document.querySelector('[data-mb-win="weather"]').hidden,
    calls: window.__weatherCalls
  })`);
  check('关闭后从摘要卡重开：复用同一会话 DOM，内容保留且不重复挂载 / 注入样式，最近缓存不重复请求',
    reopenedWeather.roots === 1 && reopenedWeather.temp === '13' && reopenedWeather.visible
    && reopenedWeather.styles.length === 1 && reopenedWeather.calls === beforeRefresh + 1,
    JSON.stringify(reopenedWeather));

  const maxBtnPoint = () => js(`(() => {
    const btn = document.querySelector('[data-mb-win="weather"] [data-mb-win-max]');
    const rect = btn.getBoundingClientRect();
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, overSvg: Boolean(hit && hit.tagName.toLowerCase() === 'svg' && hit.closest('[data-mb-win-max]')) };
  })()`);
  const maxPoint1 = await maxBtnPoint();
  await realClick(maxPoint1.x, maxPoint1.y);
  await sleep(300);
  const maxedByMouse = await js(`(() => {
    const win = document.querySelector('[data-mb-win="weather"]');
    const rect = win.getBoundingClientRect();
    return { maxed: win.classList.contains('is-maximized'), left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) };
  })()`);
  const maxPoint2 = await maxBtnPoint();
  await realClick(maxPoint2.x, maxPoint2.y);
  await sleep(300);
  const restoredByMouse = await js(`(() => {
    const win = document.querySelector('[data-mb-win="weather"]');
    const rect = win.getBoundingClientRect();
    return { maxed: win.classList.contains('is-maximized'), width: Math.round(rect.width), left: Math.round(rect.left) };
  })()`);
  check('真实鼠标点击最大化按钮中心（SVG 图标）可稳定最大化并再次点击还原，pointerdown 不替换按钮节点',
    maxPoint1.overSvg && maxPoint2.overSvg
    && maxedByMouse.maxed && maxedByMouse.left === 16 && maxedByMouse.top === 16
    && maxedByMouse.width >= 1200 && maxedByMouse.height >= 800
    && !restoredByMouse.maxed && restoredByMouse.width === 480,
    JSON.stringify({ maxPoint1, maxPoint2, maxedByMouse, restoredByMouse }));

  // ---------- 4. 文本净化器窗口与核心规则 ----------
  await openTool('text-cleaner');
  const cleanerUi = await js(`(() => {
    const win = document.querySelector('[data-mb-win="text-cleaner"]');
    const root = win.querySelector('.mod-tc-root');
    const input = root.querySelector('[data-tc-input]');
    const chips = [...root.querySelectorAll('[data-tc-rule]')];
    const winRect = win.getBoundingClientRect();
    const windowBody = win.querySelector('.mod-mb-win__body');
    const host = win.querySelector('.mod-mb-host');
    return {
      mountedInWindow: Boolean(root) && root.closest('.mod-mb-win') === win,
      inputHeight: input.getBoundingClientRect().height,
      chipCount: chips.length,
      ruleCount: root.querySelector('[data-tc-rule-count]')?.textContent || '',
      actionCount: root.querySelectorAll('[data-tc-run], [data-tc-restore], .mod-tc-actions').length,
      columns: getComputedStyle(root.querySelector('.mod-tc-rules__list')).gridTemplateColumns.split(' ').filter(Boolean).length,
      containerType: getComputedStyle(host).containerType,
      winActive: win.classList.contains('is-active'),
      winWidth: winRect.width,
      bodyScrollable: windowBody.scrollHeight >= windowBody.clientHeight,
      overflowX: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  check('文本净化器在 480 浮窗内按需装配：五列规则托盘、无大按钮、容器查询生效且无横向溢出',
    cleanerUi.mountedInWindow && cleanerUi.inputHeight > 80 && cleanerUi.chipCount === 5
    && cleanerUi.ruleCount === '3' && cleanerUi.actionCount === 0 && cleanerUi.columns === 5
    && cleanerUi.containerType.includes('inline-size') && cleanerUi.winActive
    && Math.abs(cleanerUi.winWidth - 480) < 1 && cleanerUi.overflowX <= 1,
    JSON.stringify(cleanerUi));

  const initial = await readCleaner();
  check('默认状态：前三项规则开启，空输入禁用复制 / 清空并提示切换规则即时生效',
    initial.text === '' && initial.count === '0 字' && initial.status === '等待输入'
    && initial.hint === '切换规则即时生效' && initial.ruleCount === '3'
    && initial.copyDisabled && initial.clearDisabled
    && DEFAULT_CHIPS.every((key) => initial.chips[key] === 'true')
    && initial.chips.cjkSpace === 'false' && initial.chips.privacy === 'false',
    JSON.stringify(initial));

  await pasteCleaner(SAMPLE);
  await sleep(60);
  const cleanedDefault = await readCleaner();
  check('粘贴后立即按默认规则净化：清不可见字符、去掉两条追踪参数、合并乱换行并保留隐私原文',
    cleanedDefault.text === EXPECTED_DEFAULT
    && cleanedDefault.status.startsWith('已净化 · 清理 1 个不可见字符 · 去掉 2 个追踪参数（vd_source、spm_id_from） · 合并 2 处乱换行')
    && cleanedDefault.tone === 'ok' && cleanedDefault.ruleCount === '3'
    && !cleanedDefault.copyDisabled && !cleanedDefault.clearDisabled
    && cleanedDefault.count.startsWith(`${Array.from(EXPECTED_DEFAULT).length} 字`),
    JSON.stringify({ text: cleanedDefault.text, status: cleanedDefault.status }));

  await js(`document.querySelector('[data-tc-rule="cjkSpace"]').click(); document.querySelector('[data-tc-rule="privacy"]').click(); true`);
  await sleep(60);
  const toggled = await readCleaner();
  check('开启中英空格与隐私打码后立即重算，只持久化规则、不保存文本',
    toggled.text === EXPECTED_ALL
    && toggled.status.includes('补 4 个中英空格')
    && toggled.status.includes('打码 2 项（手机号 1 · 邮箱 1）')
    && toggled.ruleCount === '5'
    && toggled.storageDump.includes('mod-text-cleaner-rules-v1')
    && !toggled.storageDump.includes('13812345678')
    && !toggled.storageDump.includes('这是一段'),
    JSON.stringify({ text: toggled.text, status: toggled.status }));

  await js(`(() => { document.querySelectorAll('[data-tc-rule]').forEach((chip) => { if (chip.getAttribute('aria-pressed') === 'true') chip.click(); }); return true; })()`);
  await sleep(80);
  const allOff = await readCleaner();
  check('全部规则关闭时逐字符还原原文（含零宽字符）并显示未启用规则提示',
    allOff.text === SAMPLE_LF && allOff.status === '未启用规则 · 显示原文'
    && allOff.tone === 'idle' && allOff.ruleCount === '0'
    && Object.values(allOff.chips).every((value) => value === 'false')
    && !allOff.copyDisabled,
    JSON.stringify({ equal: allOff.text === SAMPLE_LF, status: allOff.status }));

  await js(`document.querySelector('[data-tc-rule="cjkSpace"]').click(); true`);
  await typeCleaner('手动AI数据');
  await sleep(520);
  const autoTyped = await readCleaner();
  check('手动输入停手后按规则自动净化，且手动输入成为新原文',
    autoTyped.text === '手动 AI 数据' && autoTyped.status.startsWith('已净化 · 补 2 个中英空格') && autoTyped.tone === 'ok',
    JSON.stringify({ text: autoTyped.text, status: autoTyped.status }));
  await js(`document.querySelector('[data-tc-rule="cjkSpace"]').click(); true`);
  await sleep(60);
  const editRestored = await readCleaner();
  check('关闭最后一条规则后恢复的是手动输入版本而非最初粘贴原文',
    editRestored.text === '手动AI数据' && editRestored.status === '未启用规则 · 显示原文',
    JSON.stringify({ text: editRestored.text, status: editRestored.status }));

  // 恢复默认规则并验证离开重进清理 + 规则持久化
  await js(`(() => {
    const want = { invisible: true, links: true, linebreaks: true, cjkSpace: false, privacy: false };
    document.querySelectorAll('[data-tc-rule]').forEach((chip) => {
      const target = want[chip.dataset.tcRule];
      if ((chip.getAttribute('aria-pressed') === 'true') !== target) chip.click();
    });
    return true;
  })()`);
  await sleep(70);
  await pasteCleaner('临时文本 13812345678');
  await js(`document.querySelector('[data-tc-rule="privacy"]').click(); true`);
  await sleep(60);
  await t.goto('tools', 450);
  await waitFor(`Boolean(document.querySelector('#tool-list .module-card'))`, 5000);
  await openBay();
  await openTool('text-cleaner');
  const reentered = await readCleaner();
  const reenterDom = await js(`({
    cards: document.querySelectorAll('[data-mb-open]').length,
    tcRoots: document.querySelectorAll('.mod-tc-root').length,
    wtRoots: document.querySelectorAll('.mod-wt-root').length,
    weatherRoots: document.querySelectorAll('.mod-mw-root').length,
    styles: [...document.querySelectorAll('link[data-mini-tool-style]')].length,
    floatRoots: document.querySelectorAll('[data-mb-float-root]').length
  })`);
  check('离开再进入：旧浮层已清理、只重新挂载本次打开的工具；仅规则保留，文本清空',
    reentered.text === '' && reentered.status === '等待输入'
    && reentered.chips.privacy === 'true' && reentered.chips.invisible === 'true'
    && reentered.chips.links === 'true' && reentered.chips.linebreaks === 'true'
    && reentered.chips.cjkSpace === 'false'
    && !reentered.storageDump.includes('临时文本') && !reentered.storageDump.includes('13812345678')
    && reenterDom.cards === 6 && reenterDom.tcRoots === 1 && reenterDom.wtRoots === 0 && reenterDom.weatherRoots === 0
    && reenterDom.styles === 1 && reenterDom.floatRoots === 1,
    JSON.stringify({ reentered: { text: reentered.text, status: reentered.status, chips: reentered.chips }, reenterDom }));

  // 恢复默认规则供后续检查
  await js(`document.querySelector('[data-tc-rule="privacy"]').click(); true`);
  await sleep(60);

  // ---------- 5. 鲸语鲸言窗口基础 ----------
  await openTool('whale-talk');
  const whale = await js(`(() => {
    const win = document.querySelector('[data-mb-win="whale-talk"]');
    const root = win.querySelector('.mod-wt-root');
    return {
      inWindow: Boolean(root),
      chips: [...root.querySelectorAll('[data-wt-chip]')].map((chip) => chip.textContent).join(''),
      overflowX: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`(() => {
    const input = document.querySelector('[data-wt-plain]');
    input.value = '你好';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-wt-encode]').click();
    return true;
  })()`);
  await sleep(100);
  const encoded = await js(`document.querySelector('[data-wt-cipher]').value`);
  await js(`document.querySelector('[data-mb-win="whale-talk"] [data-mb-win-close]').click(); true`);
  await sleep(100);
  await openTool('whale-talk');
  const whaleReopen = await js(`({ cipher: document.querySelector('[data-wt-cipher]').value, roots: document.querySelectorAll('.mod-wt-root').length })`);
  check('鲸语鲸言在浮窗内打开，默认词表「大肥鱼～」编码「你好」正确，关闭重开保留本次会话内容',
    whale.inWindow && whale.chips === '大肥鱼～' && whale.overflowX <= 1
    && encoded === '～肥大肥大大大鱼大大～鱼肥～鱼～肥肥大鱼'
    && whaleReopen.cipher === encoded && whaleReopen.roots === 1,
    JSON.stringify({ whale, encoded, whaleReopen }));

  // ---------- 6. 搜索 / 筛选 / 空状态 ----------
  const filters = await js(`(async () => {
    const visibleIds = () => [...document.querySelectorAll('[data-mb-open]')].filter((card) => !card.hidden).map((card) => card.dataset.mbOpen);
    const setQuery = (value) => {
      const input = document.querySelector('[data-mb-search]');
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const clickFilter = (group, value) => document.querySelector('[data-mb-filter-group="' + group + '"][data-mb-filter="' + value + '"]').click();
    setQuery('鲸语');
    const searchWhale = visibleIds();
    setQuery('');
    clickFilter('source', 'live');
    const sourceLive = visibleIds();
    clickFilter('source', 'local');
    const sourceLocal = visibleIds();
    clickFilter('source', 'all');
    clickFilter('status', 'open');
    const statusOpen = visibleIds();
    clickFilter('status', 'all');
    setQuery('zzzz-no-match');
    const emptyShown = !document.querySelector('[data-mb-empty]').hidden && visibleIds().length === 0;
    document.querySelector('[data-mb-reset]').click();
    const afterReset = { ids: visibleIds(), query: document.querySelector('[data-mb-search]').value, emptyHidden: document.querySelector('[data-mb-empty]').hidden };
    return { searchWhale, sourceLive, sourceLocal, statusOpen, emptyShown, afterReset };
  })()`);
  check('搜索、来源 / 已打开筛选与空状态重置均正确',
    filters.searchWhale.join(',') === 'whale-talk'
    && filters.sourceLive.join(',') === 'weather'
    && filters.sourceLocal.join(',') === 'text-cleaner,whale-talk,code-forge,hash-check,text-diff'
    && filters.statusOpen.join(',') === 'text-cleaner,whale-talk'
    && filters.emptyShown
    && filters.afterReset.ids.length === 6 && filters.afterReset.query === '' && filters.afterReset.emptyHidden,
    JSON.stringify(filters));

  // ---------- 6b. 哈希校验：文本实时计算、预期比对、文件拖入/选择与清空 ----------
  await openTool('hash-check');
  const hashInitial = await js(`(() => {
    const root = document.querySelector('.mod-hc-root');
    const win = root.closest('.mod-mb-win');
    return {
      textTab: root.querySelector('[data-hc-tab="text"]')?.getAttribute('aria-selected'),
      filePanelHidden: root.querySelector('[data-hc-panel="file"]')?.hidden,
      output: root.querySelector('[data-hc-output]')?.textContent || '',
      outputEmpty: root.querySelector('[data-hc-output]')?.dataset.empty,
      copyDisabled: root.querySelector('[data-hc-copy]')?.disabled,
      compare: root.querySelector('[data-hc-compare]')?.textContent || '',
      status: root.querySelector('[data-hc-status]')?.textContent || '',
      overflow: root.scrollWidth - root.clientWidth,
      winW: win ? win.getBoundingClientRect().width : 0,
      styles: [...document.querySelectorAll('link[data-mini-tool-style]')].map((l) => l.dataset.miniToolStyle).filter((h) => h.includes('hash-check')).length
    };
  })()`);
  await js(`(() => {
    const input = document.querySelector('[data-hc-text]');
    input.value = 'abc';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  const hashTextDone = await waitFor(`document.querySelector('[data-hc-output]')?.textContent === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'`, 3000);
  const hashText = await js(`({
    output: document.querySelector('[data-hc-output]')?.textContent || '',
    status: document.querySelector('[data-hc-status]')?.textContent || '',
    tone: document.querySelector('[data-hc-status]')?.dataset.tone,
    copyDisabled: document.querySelector('[data-hc-copy]')?.disabled,
    meta: document.querySelector('[data-hc-text-meta]')?.textContent || ''
  })`);
  await js(`(() => {
    const el = document.querySelector('[data-hc-expected]');
    el.value = 'SHA256: BA78 16BF 8F01 CFEA 4141 40DE 5DAE 2223 B003 61A3 9617 7A9C B410 FF61 F200 15AD';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  const hashMatch = await js(`({ text: document.querySelector('[data-hc-compare]')?.textContent || '', tone: document.querySelector('[data-hc-compare]')?.dataset.tone })`);
  await js(`(() => {
    const el = document.querySelector('[data-hc-expected]');
    el.value = '0000000000000000000000000000000000000000000000000000000000000000';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  const hashMismatch = await js(`({ text: document.querySelector('[data-hc-compare]')?.textContent || '', tone: document.querySelector('[data-hc-compare]')?.dataset.tone })`);
  check('哈希校验：文本输入自动计算标准 SHA-256「abc」，字节统计正确；预期哈希忽略大小写/空格/前缀并给出一致/不一致',
    hashInitial.textTab === 'true' && hashInitial.filePanelHidden && hashInitial.output === '—' && hashInitial.outputEmpty === 'true'
      && hashInitial.copyDisabled && hashInitial.status === '等待输入' && hashInitial.overflow <= 1 && Math.abs(hashInitial.winW - 480) < 1 && hashInitial.styles === 1
      && hashTextDone && hashText.output === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
      && hashText.status.includes('计算完成') && hashText.tone === 'ok' && !hashText.copyDisabled && hashText.meta.includes('3 字符') && hashText.meta.includes('3 B')
      && hashMatch.tone === 'match' && hashMatch.text.includes('一致')
      && hashMismatch.tone === 'mismatch' && hashMismatch.text.includes('不一致'),
    JSON.stringify({ hashInitial, hashText, hashMatch, hashMismatch }));

  await js(`(() => {
    document.querySelector('[data-hc-tab="file"]').click();
    return true;
  })()`);
  await sleep(80);
  const hashFileTab = await js(`({
    fileSelected: document.querySelector('[data-hc-tab="file"]')?.getAttribute('aria-selected'),
    textHidden: document.querySelector('[data-hc-panel="text"]')?.hidden,
    fileHidden: document.querySelector('[data-hc-panel="file"]')?.hidden,
    output: document.querySelector('[data-hc-output]')?.textContent || '',
    status: document.querySelector('[data-hc-status]')?.textContent || ''
  })`);
  await js(`(async () => {
    const file = new File(['abc'], 'abc.txt', { type: 'text/plain' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.querySelector('[data-hc-file]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  const hashFileDone = await waitFor(`document.querySelector('[data-hc-output]')?.textContent === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' && (document.querySelector('[data-hc-status]')?.textContent || '').includes('文件')`, 3000);
  const hashFile = await js(`({
    output: document.querySelector('[data-hc-output]')?.textContent || '',
    status: document.querySelector('[data-hc-status]')?.textContent || '',
    meta: document.querySelector('[data-hc-file-meta]')?.textContent || '',
    copyDisabled: document.querySelector('[data-hc-copy]')?.disabled
  })`);
  await js(`document.querySelector('[data-hc-clear]').click(); true`);
  await sleep(80);
  const hashClear = await js(`({
    output: document.querySelector('[data-hc-output]')?.textContent || '',
    meta: document.querySelector('[data-hc-file-meta]')?.textContent || '',
    status: document.querySelector('[data-hc-status]')?.textContent || '',
    copyDisabled: document.querySelector('[data-hc-copy]')?.disabled,
    stored: Object.keys(localStorage).join(',')
  })`);
  check('哈希校验：切换文件页签清空结果，选择本地文件计算同一 SHA-256，清空后恢复初始且不持久化文本/文件',
    hashFileTab.fileSelected === 'true' && hashFileTab.textHidden && !hashFileTab.fileHidden && hashFileTab.output === '—'
      && hashFileDone && hashFile.output === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
      && hashFile.status.includes('文件未离开本机') && hashFile.meta.includes('abc.txt') && hashFile.meta.includes('3 B') && !hashFile.copyDisabled
      && hashClear.output === '—' && hashClear.meta === '尚未选择文件' && hashClear.status.includes('已清空') && hashClear.copyDisabled
      && !/hash-check|abc\.txt/.test(hashClear.stored),
    JSON.stringify({ hashFileTab, hashFile, hashClear }));

  // ---------- 6c. 文本对比器：逐行 / 逐词、忽略大小写、交换清空与 XSS 转义 ----------
  await js(`document.querySelector('.mod-mb-win[data-mb-win="hash-check"] [data-mb-win-close]')?.click(); true`);
  await sleep(120);
  await openTool('text-diff');
  const tdInitial = await js(`({
    linePressed: document.querySelector('[data-td-mode="line"]')?.getAttribute('aria-pressed'),
    status: document.querySelector('[data-td-status]')?.textContent || '',
    empty: document.querySelector('.mod-td-empty')?.textContent || '',
    copyDisabled: document.querySelector('[data-td-copy]')?.disabled,
    overflow: document.querySelector('.mod-td-root').scrollWidth - document.querySelector('.mod-td-root').clientWidth
  })`);
  await js(`(() => {
    const set = (sel, val) => { const el = document.querySelector(sel); el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('[data-td-a]', '你好\\n大肥鱼\\n今天摸鱼');
    set('[data-td-b]', '你好\\n大肥鱼\\n今天认真摸鱼\\n下班');
    document.querySelector('[data-td-run]').click();
    return true;
  })()`);
  await sleep(120);
  const tdLine = await js(`({
    status: document.querySelector('[data-td-status]')?.textContent || '',
    tone: document.querySelector('[data-td-status]')?.dataset.tone,
    rows: [...document.querySelectorAll('.mod-td-row')].map((row) => row.dataset.kind),
    stats: [...document.querySelectorAll('.mod-td-stat')].map((el) => el.textContent),
    delText: document.querySelector('.mod-td-row--del .mod-td-text')?.textContent || '',
    insTexts: [...document.querySelectorAll('.mod-td-row--ins .mod-td-text')].map((el) => el.textContent),
    copyDisabled: document.querySelector('[data-td-copy]')?.disabled
  })`);
  check('文本对比器逐行：2 行新增 / 1 行删除 / 2 行相同，行号与增删高亮正确，复制按钮可用',
    tdInitial.linePressed === 'true' && tdInitial.status === '等待输入' && tdInitial.empty.includes('左右各粘贴') && tdInitial.copyDisabled && tdInitial.overflow <= 1
      && tdLine.status === '发现 2 行新增、1 行删除' && tdLine.tone === 'diff'
      && tdLine.rows.join(',') === 'eq,eq,del,ins,ins' && tdLine.stats.join(',') === '+2 新增,-1 删除,=2 相同'
      && tdLine.delText === '今天摸鱼' && tdLine.insTexts.join(',') === '今天认真摸鱼,下班' && !tdLine.copyDisabled,
    JSON.stringify({ tdInitial, tdLine }));

  await js(`(() => {
    const set = (sel, val) => { const el = document.querySelector(sel); el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('[data-td-a]', 'Hello World');
    set('[data-td-b]', 'hello   world');
    document.querySelector('[data-td-ignore-case]').click();
    document.querySelector('[data-td-ignore-space]').click();
    document.querySelector('[data-td-run]').click();
    return true;
  })()`);
  await sleep(100);
  const tdIgnore = await js(`({
    status: document.querySelector('[data-td-status]')?.textContent || '',
    tone: document.querySelector('[data-td-status]')?.dataset.tone,
    del: document.querySelectorAll('.mod-td-row--del').length,
    ins: document.querySelectorAll('.mod-td-row--ins').length
  })`);
  await js(`(() => {
    const a = document.querySelector('[data-td-a]');
    const before = a.value;
    document.querySelector('[data-td-swap]').click();
    const swapped = { a: document.querySelector('[data-td-a]').value, b: document.querySelector('[data-td-b]').value, before };
    window.__tdSwapped = swapped;
    return true;
  })()`);
  const tdSwapped = await js(`window.__tdSwapped`);
  await js(`(() => {
    document.querySelector('[data-td-ignore-case]').click();
    document.querySelector('[data-td-ignore-space]').click();
    const set = (sel, val) => { const el = document.querySelector(sel); el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('[data-td-a]', '你好世界');
    set('[data-td-b]', '你好大肥鱼');
    document.querySelector('[data-td-mode="word"]').click();
    document.querySelector('[data-td-run]').click();
    return true;
  })()`);
  await sleep(120);
  const tdWord = await js(`({
    wordPressed: document.querySelector('[data-td-mode="word"]')?.getAttribute('aria-pressed'),
    linePressed: document.querySelector('[data-td-mode="line"]')?.getAttribute('aria-pressed'),
    status: document.querySelector('[data-td-status]')?.textContent || '',
    tokens: [...document.querySelectorAll('.mod-td-token')].map((el) => ({ kind: el.dataset.kind, text: el.textContent })),
    insCount: document.querySelectorAll('.mod-td-token--ins').length,
    delCount: document.querySelectorAll('.mod-td-token--del').length
  })`);
  check('文本对比器：忽略大小写与空白后一致；可交换 A/B；逐词模式高亮新增/删除词元',
    tdIgnore.tone === 'same' && tdIgnore.status.includes('完全一致') && tdIgnore.del === 0 && tdIgnore.ins === 0
      && tdSwapped.a === 'hello   world' && tdSwapped.b === 'Hello World'
      && tdWord.wordPressed === 'true' && tdWord.linePressed === 'false' && tdWord.status.includes('词元')
      && tdWord.insCount >= 1 && tdWord.delCount >= 1 && tdWord.tokens.length >= 4,
    JSON.stringify({ tdIgnore, tdSwapped, tdWord }));

  await js(`(() => {
    document.querySelector('[data-td-ignore-case]') && (document.querySelector('[data-td-ignore-case]').checked = false);
    document.querySelector('[data-td-ignore-space]') && (document.querySelector('[data-td-ignore-space]').checked = false);
    document.querySelector('[data-td-mode="line"]').click();
    const set = (sel, val) => { const el = document.querySelector(sel); el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('[data-td-a]', '<img src=x onerror="window.__tdXss=1">');
    set('[data-td-b]', '<b>safe</b>');
    document.querySelector('[data-td-run]').click();
    return true;
  })()`);
  await sleep(100);
  const tdXss = await js(`({
    injectedEls: document.querySelectorAll('.mod-td-output img, .mod-td-output b').length,
    textHasRaw: (document.querySelector('.mod-td-output')?.textContent || '').includes('<img'),
    flag: Boolean(window.__tdXss),
    rows: document.querySelectorAll('.mod-td-row').length
  })`);
  await js(`document.querySelector('[data-td-clear]').click(); true`);
  await sleep(100);
  const tdCleared = await js(`({
    a: document.querySelector('[data-td-a]')?.value,
    b: document.querySelector('[data-td-b]')?.value,
    status: document.querySelector('[data-td-status]')?.textContent || '',
    copyDisabled: document.querySelector('[data-td-copy]')?.disabled,
    rows: document.querySelectorAll('.mod-td-row').length
  })`);
  check('文本对比器：清空恢复初始状态，结果区只以文本节点渲染（不执行用户输入的 HTML）',
    tdCleared.a === '' && tdCleared.b === '' && tdCleared.status === '等待输入' && tdCleared.copyDisabled && tdCleared.rows === 0
      && tdXss.injectedEls === 0 && tdXss.textHasRaw && !tdXss.flag && tdXss.rows > 0,
    JSON.stringify({ tdXss, tdCleared }));

  // ---------- 7. 多窗口整理 / 全部最小化 / 主题 / 高对比 / 减弱动效 ----------
  await t.setViewport(1440, 1000, { mobile: false, touch: false, dpr: 1 });
  await openBay();
  await openTool('weather');
  await openTool('text-cleaner');
  const twoWindows = await js(`(async () => {
    const wins = [...document.querySelectorAll('.mod-mb-win')].filter((win) => !win.hidden);
    const before = wins.map((win) => { const r = win.getBoundingClientRect(); return { id: win.dataset.mbWin, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
    document.querySelector('[data-mb-organize]').click();
    await new Promise((r) => setTimeout(r, 50));
    wins.forEach((win) => win.getAnimations().forEach((anim) => { try { anim.finish(); } catch {} }));
    await new Promise((r) => setTimeout(r, 80));
    const after = wins.map((win) => { const r = win.getBoundingClientRect(); return { id: win.dataset.mbWin, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
    const rail = document.querySelector('.mod-mb-rail').getBoundingClientRect();
    document.querySelector('[data-mb-min-all]').click();
    await new Promise((r) => setTimeout(r, 60));
    const allHidden = wins.every((win) => win.hidden);
    const dockItems = [...document.querySelectorAll('[data-mb-dock-item]')].map((b) => b.dataset.mbDockItem);
    document.querySelector('[data-mb-dock-item="text-cleaner"]').click();
    await new Promise((r) => setTimeout(r, 60));
    const restored = wins.map((win) => ({ id: win.dataset.mbWin, hidden: win.hidden }));
    return { before, after, railLeft: rail.left, railWidth: rail.width, allHidden, dockItems, restored };
  })()`);
  check('1440 桌面：整理窗口让两窗并排且都在视口内、左侧筛选可见；全部最小化后可由工具坞恢复单个',
    twoWindows.after.length === 2
    && twoWindows.after[0].left >= 24 && twoWindows.after[1].right <= 1416
    && twoWindows.after[0].right <= twoWindows.after[1].left + 1
    && twoWindows.after[0].top === twoWindows.after[1].top
    && twoWindows.after[0].left > twoWindows.railLeft + twoWindows.railWidth
    && twoWindows.allHidden === true
    && twoWindows.dockItems.join(',') === 'weather,text-cleaner'
    && twoWindows.restored.find((item) => item.id === 'text-cleaner').hidden === false
    && twoWindows.restored.find((item) => item.id === 'weather').hidden === true,
    JSON.stringify(twoWindows));

  const switching = await js(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    document.querySelectorAll('.mod-mb-ghost, .mod-mb-ghost-sheet, .mod-mb-ghost-scrim').forEach((node) => {
      node.getAnimations().forEach((a) => { try { a.finish(); } catch {} });
      node.remove();
    });
    const weatherWin = document.querySelector('[data-mb-win="weather"]');
    const dockWeather = document.querySelector('[data-mb-dock-item="weather"]');
    dockWeather.click();
    const fromDock = weatherWin.classList.contains('is-from-dock') && weatherWin.getAnimations().length > 0;
    weatherWin.querySelector('[data-mb-win-min]').click();
    const ghosts = document.querySelectorAll('.mod-mb-ghost').length;
    const ghostHasAnim = ghosts > 0 && [...document.querySelectorAll('.mod-mb-ghost')].every((g) => g.getAnimations().length > 0);
    document.querySelectorAll('.mod-mb-ghost').forEach((g) => g.getAnimations().forEach((a) => { try { a.finish(); } catch {} }));
    await wait(50);
    const ghostsGone = document.querySelectorAll('.mod-mb-ghost').length === 0;

    const localFilter = document.querySelector('[data-mb-filter-group="source"][data-mb-filter="local"]');
    localFilter.click();
    const visibleCards = () => [...document.querySelectorAll('.mod-mb-card')].filter((c) => !c.hidden);
    const cardAnimating = visibleCards().some((c) => c.getAnimations().some((a) => a.playState === 'running'));
    const countEl = document.querySelector('[data-mb-result-count]');
    const countAnimating = (countEl?.getAnimations().length || 0) > 0;
    visibleCards().forEach((c) => c.getAnimations().forEach((a) => { try { a.finish(); } catch {} }));
    countEl?.getAnimations().forEach((a) => { try { a.finish(); } catch {} });
    document.querySelector('[data-mb-filter-group="source"][data-mb-filter="all"]').click();
    await wait(50);
    countEl?.getAnimations().forEach((a) => { try { a.finish(); } catch {} });
    const resetVisible = visibleCards().length;

    const tcWin = document.querySelector('[data-mb-win="text-cleaner"]');
    tcWin.querySelector('[data-mb-win-max]').click();
    const flipRunning = tcWin.getAnimations().some((a) => a.playState === 'running');
    const flipTransform = getComputedStyle(tcWin).transform !== 'none';
    await wait(260);
    tcWin.querySelector('[data-mb-win-max]').click();
    const restoreFlip = tcWin.getAnimations().length > 0;
    tcWin.getAnimations().forEach((a) => { try { a.finish(); } catch {} });
    await wait(50);
    return { fromDock, ghosts, ghostHasAnim, ghostsGone, cardAnimating, countAnimating, resetVisible, flipRunning, flipTransform, restoreFlip };
  })()`);
  check('切换动效：工具坞恢复 / 最小化幽灵、筛选卡片与计数反馈、最大化 / 还原补间均生效且幽灵自动清理',
    switching.fromDock && switching.ghosts === 1 && switching.ghostHasAnim && switching.ghostsGone
    && switching.cardAnimating && switching.countAnimating && switching.resetVisible === 6
    && switching.flipRunning && switching.flipTransform && switching.restoreFlip,
    JSON.stringify(switching));

  const appearance = await js(`(async () => {
    const card = document.querySelector('[data-mb-open="weather"]');
    const win = document.querySelector('[data-mb-win="weather"]');
    document.documentElement.dataset.accent = 'pink';
    window.dispatchEvent(new CustomEvent('appearancechange'));
    await new Promise((r) => setTimeout(r, 120));
    const accent = getComputedStyle(card).getPropertyValue('--mb-accent').trim();
    document.documentElement.dataset.accent = 'cyan';
    window.dispatchEvent(new CustomEvent('appearancechange'));
    await new Promise((r) => setTimeout(r, 140));
    const readLook = () => ({
      cardBg: getComputedStyle(card).backgroundColor,
      cardImage: getComputedStyle(card).backgroundImage,
      cardShadow: getComputedStyle(card).boxShadow,
      winBg: getComputedStyle(win).backgroundColor,
      winShadow: getComputedStyle(win).boxShadow,
      winBorder: getComputedStyle(win).borderTopColor
    });
    const normal = readLook();
    document.documentElement.dataset.contrast = 'high';
    window.dispatchEvent(new CustomEvent('appearancechange'));
    await new Promise((r) => setTimeout(r, 420));
    const high = readLook();
    delete document.documentElement.dataset.contrast;
    window.dispatchEvent(new CustomEvent('appearancechange'));
    await new Promise((r) => setTimeout(r, 100));
    return { accent, normal, high };
  })()`);
  check('赛博粉主题下小工具舱保留薄荷识别色；静态渐变背景不改卡片与浮窗配色',
    appearance.accent === '#74ffd0'
    && JSON.stringify(appearance.high) === JSON.stringify(appearance.normal),
    JSON.stringify(appearance));
  await t.setReducedMotion(true);
  const reduced = await js(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const card = document.querySelector('[data-mb-open="weather"]');
    const win = document.querySelector('[data-mb-win="weather"]');
    document.querySelector('[data-mb-result-count]')?.getAnimations().forEach((a) => { try { a.finish(); } catch {} });
    document.querySelector('[data-mb-filter-group="source"][data-mb-filter="local"]').click();
    const running = (el) => el.getAnimations().filter((a) => a.playState === 'running' || a.playState === 'pending').length;
    const cardAnims = [...document.querySelectorAll('.mod-mb-card')].reduce((n, c) => n + running(c), 0);
    const countAnims = document.querySelector('[data-mb-result-count]') ? running(document.querySelector('[data-mb-result-count]')) : 0;
    document.querySelector('[data-mb-filter-group="source"][data-mb-filter="all"]').click();
    const tcWin = document.querySelector('[data-mb-win="text-cleaner"]');
    tcWin.querySelector('[data-mb-win-min]').click();
    const ghostCount = document.querySelectorAll('.mod-mb-ghost').length;
    document.querySelector('[data-mb-dock-item="text-cleaner"]').click();
    await wait(30);
    return {
      cardAnim: getComputedStyle(card).animationName,
      winAnim: getComputedStyle(win).animationName,
      cardAnims, countAnims, ghostCount,
      restored: !tcWin.hidden
    };
  })()`);
  await t.setReducedMotion(false);
  check('prefers-reduced-motion 下摘要卡与浮窗入画、筛选反馈与最小化幽灵全部关闭',
    reduced.cardAnim === 'none' && reduced.winAnim === 'none'
    && reduced.cardAnims === 0 && reduced.countAnims === 0 && reduced.ghostCount === 0
    && reduced.restored === true,
    JSON.stringify(reduced));
  await t.shot('desktop-mini-bay.png');

  // ---------- 8. 与基地冷却核心共享天气缓存 ----------
  await t.goto('tool/cooling', 700);
  const coolingInit = await waitFor(`Boolean(document.querySelector('.mod-cooling-weather'))`, 6000);
  await sleep(200);
  const cooling = await js(`(() => {
    const w = document.querySelector('.mod-cooling-weather');
    return {
      temp: w?.querySelector('#mod-cooling-weather-temp')?.textContent || '',
      badge: w?.querySelector('#mod-cooling-weather-badge')?.textContent || '',
      desc: w?.querySelector('#mod-cooling-weather-desc')?.textContent || '',
      sharedCache: Boolean(localStorage.getItem('mod-weather-hangzhou-v2')),
      oldKeyGone: !localStorage.getItem('mod-cooling-weather-v1')
    };
  })()`);
  check('基地冷却核心读取同一份共享天气缓存，无需重复等待即可显示杭州天气',
    coolingInit && cooling.temp === '13.4' && cooling.badge === 'CACHE' && cooling.desc.includes('多云') && cooling.sharedCache,
    JSON.stringify(cooling));
  const callsBeforeCooling = await js(`window.__weatherCalls`);
  await js(`document.querySelector('#mod-cooling-weather-refresh').click(); true`);
  const coolingLive = await waitFor(`window.__weatherCalls > ${callsBeforeCooling} && document.querySelector('#mod-cooling-weather-badge')?.textContent === 'LIVE'`, 3000);
  check('冷却核心手动刷新复用共享请求层并回到 LIVE', coolingLive, `calls ${callsBeforeCooling}`);

  // ---------- 9. 手机 390 / 320 / 矮横屏 ----------
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  const mobileDir = await js(`(() => {
    const cards = [...document.querySelectorAll('[data-mb-open]')];
    const first = cards[0].getBoundingClientRect();
    const second = cards[1].getBoundingClientRect();
    const search = document.querySelector('[data-mb-search]');
    const filters = [...document.querySelectorAll('[data-mb-filter]')];
    return {
      overflowX: document.documentElement.scrollWidth - innerWidth,
      cardWidth: Math.round(first.width),
      stacked: second.top >= first.bottom - 1,
      searchFont: parseFloat(getComputedStyle(search).fontSize),
      searchHeight: search.getBoundingClientRect().height,
      minFilterHeight: Math.min(...filters.map((button) => button.getBoundingClientRect().height)),
      floatWindows: [...document.querySelectorAll('.mod-mb-win')].filter((win) => !win.hidden).length,
      dockHidden: document.querySelector('[data-mb-dock]').hidden
    };
  })()`);
  check('390 手机：摘要卡单列、搜索 16px 高 44、筛选触控 ≥44、无横向溢出，初始无浮窗',
    mobileDir.overflowX <= 1 && mobileDir.stacked && mobileDir.cardWidth > 300
    && mobileDir.searchFont === 16 && mobileDir.searchHeight >= 44 && mobileDir.minFilterHeight >= 44
    && mobileDir.floatWindows === 0 && mobileDir.dockHidden === true,
    JSON.stringify(mobileDir));

  await openTool('weather');
  const mobileSheet = await js(`(() => {
    const sheet = document.querySelector('[data-mb-sheet]');
    const r = sheet.getBoundingClientRect();
    const body = document.querySelector('[data-mb-sheet-body]');
    return {
      hidden: sheet.hidden,
      title: sheet.querySelector('[data-mb-sheet-title]').textContent,
      rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height },
      tabsHidden: document.querySelector('[data-mb-sheet-tabs]').hidden,
      temp: sheet.querySelector('[data-mw-temp]')?.textContent || '',
      inSheet: Boolean(sheet.querySelector('.mod-mw-root')),
      lock: document.documentElement.classList.contains('is-mini-sheet-open'),
      scrimShown: !document.querySelector('[data-mb-scrim]').hidden,
      openWindows: [...document.querySelectorAll('.mod-mb-win')].filter((win) => !win.hidden).length,
      overflowX: document.documentElement.scrollWidth - innerWidth,
      bodyOverflowX: body.scrollWidth - body.clientWidth,
      dockHidden: document.querySelector('[data-mb-dock]').hidden,
      sheetAnimDuration: getComputedStyle(sheet).animationDuration,
      sheetAnimEase: getComputedStyle(sheet).animationTimingFunction,
      scrimAnimDuration: getComputedStyle(document.querySelector('[data-mb-scrim]')).animationDuration
    };
  })()`);
  check('390 手机点击天气摘要卡：底部抽屉展示完整天气内容、背景锁定、宽度贴合视口且不横向溢出',
    mobileSheet.hidden === false && mobileSheet.title === '天气观测站'
    && mobileSheet.rect.left === 0 && Math.abs(mobileSheet.rect.right - 390) < 1
    && mobileSheet.rect.bottom <= 844 + 2 && mobileSheet.rect.height <= 844 * 0.9
    && mobileSheet.tabsHidden === true
    && mobileSheet.temp === '13' && mobileSheet.inSheet
    && mobileSheet.lock && mobileSheet.scrimShown && mobileSheet.openWindows === 0
    && mobileSheet.overflowX <= 1 && mobileSheet.bodyOverflowX <= 1
    && mobileSheet.dockHidden === false
    && mobileSheet.sheetAnimDuration === '0.26s'
    && mobileSheet.sheetAnimEase === 'cubic-bezier(0.4, 0, 0.2, 1)'
    && mobileSheet.scrimAnimDuration === '0.22s',
    JSON.stringify(mobileSheet));
  await t.shot('mobile-weather-sheet.png');

  const minGhost = await js(`(() => {
    const sheet = document.querySelector('[data-mb-sheet]');
    sheet.querySelector('[data-mb-sheet-min]').click();
    const ghost = document.querySelector('.mod-mb-ghost-sheet');
    const anim = ghost?.getAnimations()[0];
    const keyframes = anim?.effect?.getKeyframes?.() || [];
    const info = {
      sheetHidden: sheet.hidden,
      ghost: Boolean(ghost),
      content: Boolean(ghost?.querySelector('.mod-mw-root')),
      temp: ghost?.querySelector('[data-mw-temp]')?.textContent || '',
      fullSlide: keyframes.some((frame) => String(frame.transform || '').includes('100%')),
      sheetMarkerCount: document.querySelectorAll('[data-mb-sheet]').length
    };
    document.querySelectorAll('.mod-mb-ghost-sheet, .mod-mb-ghost-scrim').forEach((node) => {
      node.getAnimations().forEach((a) => { try { a.finish(); } catch {} });
    });
    return info;
  })()`);
  check('手机抽屉最小化：带真实内容的快照整块下滑淡出（与关闭复用同一动画），不复制交互标记',
    minGhost.sheetHidden === true && minGhost.ghost && minGhost.content
    && minGhost.temp === '13' && minGhost.fullSlide === true && minGhost.sheetMarkerCount === 1,
    JSON.stringify(minGhost));
  await sleep(60);
  await openTool('text-cleaner');
  const mobileTabs = await js(`(async () => {
    const sheet = document.querySelector('[data-mb-sheet]');
    const tabs = [...sheet.querySelectorAll('[data-mb-sheet-tab]')].map((tab) => ({ id: tab.dataset.mbSheetTab, selected: tab.getAttribute('aria-selected'), text: tab.textContent }));
    const tcInSheet = Boolean(sheet.querySelector('.mod-tc-root'));
    sheet.querySelector('[data-mb-sheet-tab="weather"]').click();
    const tabSwapAnim = (document.querySelector('[data-mb-sheet-body]')?.getAnimations().length || 0) > 0;
    await new Promise((r) => setTimeout(r, 120));
    return {
      tabs, tcInSheet, tabSwapAnim,
      weatherActive: sheet.querySelector('[data-mb-sheet-title]').textContent === '天气观测站',
      weatherInSheet: Boolean(sheet.querySelector('.mod-mw-root')),
      tcParked: !sheet.contains(document.querySelector('.mod-tc-root'))
        && Boolean(document.querySelector('.mod-tc-root')?.closest('.mod-mb-win[data-mb-win="text-cleaner"]')),
      weatherTemp: sheet.querySelector('[data-mw-temp]')?.textContent || '',
      sheetHidden: sheet.hidden
    };
  })()`);
  check('手机抽屉多工具：最小化天气后打开文本净化器，抽屉出现两个标签且仅当前工具在抽屉中，可切回天气并保留状态',
    mobileTabs.tabs.length === 2 && mobileTabs.tabs.find((tab) => tab.id === 'weather').selected === 'false'
    && mobileTabs.tabs.find((tab) => tab.id === 'text-cleaner').selected === 'true'
    && mobileTabs.tcInSheet === true && mobileTabs.tabSwapAnim === true
    && mobileTabs.weatherActive && mobileTabs.weatherInSheet && mobileTabs.tcParked
    && mobileTabs.weatherTemp === '13' && mobileTabs.sheetHidden === false,
    JSON.stringify(mobileTabs));

  await js(`document.querySelector('[data-mb-sheet-close]').click(); true`);
  const closeGhost = await js(`(() => {
    const nodes = [...document.querySelectorAll('.mod-mb-ghost-sheet, .mod-mb-ghost-scrim')];
    const info = {
      count: nodes.length,
      content: Boolean(document.querySelector('.mod-mb-ghost-sheet .mod-mw-root')),
      sheetMarkerCount: document.querySelectorAll('[data-mb-sheet]').length
    };
    nodes.forEach((node) => node.getAnimations().forEach((a) => { try { a.finish(); } catch {} }));
    return info;
  })()`);
  await sleep(140);
  const mobileAfterClose = await js(`({
    sheetHidden: document.querySelector('[data-mb-sheet]').hidden,
    lock: document.documentElement.classList.contains('is-mini-sheet-open'),
    dock: [...document.querySelectorAll('[data-mb-dock-item]')].map((b) => b.dataset.mbDockItem),
    hint: document.querySelector('[data-mb-open="weather"] .mod-mb-card__hint').textContent
  })`);
  check('手机关闭抽屉：弹出层收起并播放下滑内容快照、滚动锁解除，工具坞保留其余会话',
    mobileAfterClose.sheetHidden === true && mobileAfterClose.lock === false
    && closeGhost.count === 2 && closeGhost.content && closeGhost.sheetMarkerCount === 1
    && mobileAfterClose.dock.join(',') === 'text-cleaner'
    && !mobileAfterClose.hint.includes('已打开'),
    JSON.stringify(mobileAfterClose));

  await t.setViewport(320, 720, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  await openTool('whale-talk');
  const mobile320 = await js(`(() => {
    const sheet = document.querySelector('[data-mb-sheet]');
    const body = document.querySelector('[data-mb-sheet-body]');
    const root = sheet.querySelector('.mod-wt-root');
    const rect = sheet.getBoundingClientRect();
    const buttons = [...sheet.querySelectorAll('button')].filter((b) => b.getClientRects().length);
    return {
      overflowX: document.documentElement.scrollWidth - innerWidth,
      sheetOverflowX: body.scrollWidth - body.clientWidth,
      sheetWidth: Math.round(rect.width),
      columns: getComputedStyle(root.querySelector('.mod-wt-converter')).gridTemplateColumns.split(' ').filter(Boolean).length,
      buttonsInSheet: buttons.every((button) => {
        const r = button.getBoundingClientRect();
        return r.left >= -0.5 && r.right <= 321 && r.width > 0;
      })
    };
  })()`);
  check('320 窄屏：鲸语鲸言抽屉单列布局，无横向溢出且按钮全部收在视口内',
    mobile320.overflowX <= 1 && mobile320.sheetOverflowX <= 1 && mobile320.sheetWidth === 320
    && mobile320.columns === 1 && mobile320.buttonsInSheet === true,
    JSON.stringify(mobile320));
  await t.shot('mobile-320-whale.png');

  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  await openTool('weather');
  const landscape = await js(`(() => {
    const sheet = document.querySelector('[data-mb-sheet]');
    const rect = sheet.getBoundingClientRect();
    return {
      sheetHidden: sheet.hidden,
      height: rect.height,
      bottom: rect.bottom,
      overflowX: document.documentElement.scrollWidth - innerWidth,
      openWindows: [...document.querySelectorAll('.mod-mb-win')].filter((win) => !win.hidden).length
    };
  })()`);
  check('844×390 矮横屏仍使用底部抽屉而非自由浮窗，高度不超出视口',
    landscape.sheetHidden === false && landscape.height <= 390 * 0.9
    && landscape.bottom <= 391 && landscape.overflowX <= 1 && landscape.openWindows === 0,
    JSON.stringify(landscape));
} catch (error) {
  console.error(error);
  t.check('test execution completed', false, String(error));
} finally {
  code = t.finish() ? 1 : 0;
  await t.close();
}
process.exit(code);
