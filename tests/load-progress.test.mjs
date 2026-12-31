/**
 * 通用加载进度条回归：
 * - 共享组件状态机：8% 起步、真实里程碑 40/72/86/100、慢网提示、完成前不虚报 100%、
 *   定时器与 DOM 清理、失败态。
 * - 详情页（游戏 / 工具）和立绘馆：慢网显示终端 HUD 面板，自动定位、无横向溢出、
 *   挂载成功后移除面板与 aria-busy，不残留定时器。
 * - 小工具舱 / 乱数游艺厅子工具复用紧凑版；关闭窗口或切路由中途取消并清理。
 * - 1280 桌面、390×844、375×667、320×568、844×390 横屏与减弱动效。
 * 运行：node tests/load-progress.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';
import { WEATHER_STUB } from './helpers/weather-stub.mjs';

const t = await launchTestSite({ name: 'load-progress' });
let code = 1;

try {
  const { js, check, waitFor, sleep } = t;
  await t.send('Page.addScriptToEvaluateOnNewDocument', { source: WEATHER_STUB });
  await t.send('Network.enable');

  async function slowNetwork() {
    await t.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 700,
      downloadThroughput: 6500,
      uploadThroughput: 6500,
      connectionType: 'cellular3g'
    });
  }

  async function fastNetwork() {
    await t.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1
    });
  }

  async function readLoader() {
    return js(`(() => {
      const p = document.querySelector('.los-load-progress');
      if (!p) return { has: false };
      const r = p.getBoundingClientRect();
      const header = document.querySelector('.site-header');
      const hb = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
      const track = p.querySelector('.los-load-progress__track');
      const fill = p.querySelector('.los-load-progress__fill');
      const scan = p.querySelector('.los-load-progress__scan');
      const cs = getComputedStyle(p);
      const stages = [...p.querySelectorAll('.los-load-progress__stage')].map((el) => ({
        key: el.dataset.losStage,
        state: el.dataset.state,
        text: el.textContent.replace(/\\s+/g, ' ').trim()
      }));
      const host = p.parentElement;
      const section = p.closest('section[data-view]');
      return {
        has: true,
        cls: p.className,
        title: p.querySelector('.los-load-progress__title')?.textContent.trim() || '',
        code: p.querySelector('.los-load-progress__code')?.textContent.trim() || '',
        pct: Number(p.dataset.percent),
        state: p.dataset.state,
        phase: p.dataset.phase,
        slow: p.dataset.slow,
        status: p.querySelector('.los-load-progress__status')?.textContent.trim() || '',
        pctText: p.querySelector('.los-load-progress__percent')?.textContent.trim() || '',
        stages,
        trackRole: track?.getAttribute('role') || '',
        ariaNow: Number(track?.getAttribute('aria-valuenow')),
        ariaText: track?.getAttribute('aria-valuetext') || '',
        hostBusy: host?.getAttribute('aria-busy'),
        hostClass: host?.className || '',
        clip: cs.clipPath,
        radius: cs.borderRadius,
        bg: cs.backgroundImage,
        border: cs.borderColor,
        fillTransform: fill ? getComputedStyle(fill).transform : '',
        scanDisplay: scan ? getComputedStyle(scan).display : '',
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) },
        headerBottom: Math.round(hb),
        viewport: [innerWidth, innerHeight],
        scrollY: Math.round(window.scrollY),
        maxScroll: Math.max(0, document.documentElement.scrollHeight - innerHeight),
        overflow: document.documentElement.scrollWidth - innerWidth,
        sectionMinH: section ? Math.round(section.getBoundingClientRect().height) : 0
      };
    })()`);
  }

  async function checkDetailSlow({ label, route, selector, title, width, height, mobile, shot, scrolled = true }) {
    await t.setViewport(width, height, { mobile, touch: mobile, dpr: mobile ? 2 : 1 });
    await t.goto('portals', 650);
    await slowNetwork();
    await js(`location.hash = '#${route}'; true`);
    const appeared = await waitFor(`Boolean(document.querySelector('.los-load-progress'))`, 5000);
    await sleep(420);
    const info = await readLoader();
    const inViewport = info.has && info.rect.y >= 0 && info.rect.bottom <= info.viewport[1] + 1;
    const atMaxScroll = info.scrollY > 0 && info.scrollY >= info.maxScroll - 2 && info.rect.y >= info.headerBottom - 2;
    const nearHeader = !mobile || !scrolled || Math.abs(info.rect.y - (info.headerBottom + 4)) <= 24 || atMaxScroll;
    check(
      `${label}：慢网显示详情终端进度条（LOADER // GAME_MODULE、三阶段、等宽百分比、ARIA progressbar）`,
      appeared && info.has && info.cls.includes('los-load-progress--detail') && info.code.includes('LOADER // GAME_MODULE')
        && info.title === title && info.stages.length === 3 && info.stages[0].text.includes('RUN') && info.stages[2].text.includes('WAIT')
        && info.trackRole === 'progressbar' && info.ariaNow === info.pct && info.ariaText.includes('%')
        && /^\d{2}%$/.test(info.pctText) && info.pct >= 8 && info.pct < 40 && info.slow === 'false'
        && info.status.includes('正在连接模块资源') && info.hostBusy === 'true',
      JSON.stringify(info)
    );
    check(
      `${label}：面板为深蓝黑终端切角细描边（非圆角旧卡），加载期一屏预留且不横向溢出`,
      info.has && /polygon/.test(info.clip) && info.radius === '2px' && /gradient/.test(info.bg)
        && /rgba\(100, 231, 255/.test(info.border) && info.overflow <= 1 && info.sectionMinH >= height - 1,
      JSON.stringify({ clip: info.clip, radius: info.radius, bg: info.bg?.slice(0, 80), border: info.border, overflow: info.overflow, minH: info.sectionMinH })
    );
    check(
      `${label}：进度条完整落在视口内${mobile && scrolled ? '并自动定位到吸顶导航下方' : '且桌面保持从详情头部展示'}`,
      inViewport && nearHeader,
      JSON.stringify({ rect: info.rect, headerBottom: info.headerBottom, viewport: info.viewport })
    );
    if (shot) await t.shot(shot);
    const before = info.pct;
    await sleep(360);
    const later = await readLoader();
    check(
      `${label}：等待期间百分比单调爬升但不会虚报 100%`,
      later.has && later.pct >= before && later.pct < 40 && later.state === 'loading',
      JSON.stringify({ before, later: later.pct })
    );
    await fastNetwork();
    const mounted = await waitFor(`!document.querySelector('.los-load-progress') && Boolean(document.querySelector(${JSON.stringify(selector)}))`, 9000);
    await sleep(160);
    const after = await js(`(() => {
      const p = document.querySelector('.los-load-progress');
      const host = document.querySelector('.detail-mount');
      return { loader: Boolean(p), busy: host?.getAttribute('aria-busy'), mounted: Boolean(document.querySelector(${JSON.stringify(selector)})), overflow: document.documentElement.scrollWidth - innerWidth };
    })()`);
    check(
      `${label}：资源放行后移除进度面板与 aria-busy，模块正常挂载且无残留`,
      mounted && after.loader === false && after.busy === null && after.mounted === true && after.overflow <= 1,
      JSON.stringify(after)
    );
  }

  /* =====================================================================
     一、共享组件状态机（独立挂载，快速精确验证各阶段）
     ===================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('portals', 600);
  const stateFlow = await js(`(async () => {
    const { createLoadProgress } = await import('/shared/load-progress.js');
    const host = document.createElement('div');
    host.className = 'lp-test-host';
    host.style.cssText = 'position:fixed;left:16px;top:100px;width:340px;z-index:99999';
    document.body.append(host);
    const snap = () => {
      const r = host.querySelector('.los-load-progress');
      const track = r?.querySelector('.los-load-progress__track');
      return {
        pct: r ? Number(r.dataset.percent) : null,
        state: r?.dataset.state || null,
        phase: r?.dataset.phase || null,
        slow: r?.dataset.slow || null,
        status: r?.querySelector('.los-load-progress__status')?.textContent.trim() || '',
        stages: r ? [...r.querySelectorAll('.los-load-progress__stage')].map((el) => el.dataset.state) : [],
        stageText: r ? [...r.querySelectorAll('.los-load-progress__stage')].map((el) => el.textContent.replace(/\\s+/g, ' ').trim()) : [],
        ariaNow: track ? Number(track.getAttribute('aria-valuenow')) : null,
        ariaText: track?.getAttribute('aria-valuetext') || '',
        busy: host.getAttribute('aria-busy'),
        html: host.innerHTML
      };
    };
    const p = createLoadProgress(host, { variant: 'detail', code: 'TEST_MODULE', title: '阶段测试', slowAfter: 240 });
    const s0 = snap();
    await new Promise((r) => setTimeout(r, 340));
    const slow = snap();
    p.mark('style');
    const s1 = snap();
    p.mark('script');
    const s2 = snap();
    p.phase('mount');
    const s3 = snap();
    p.complete();
    const s4 = snap();
    await new Promise((r) => setTimeout(r, 420));
    const settled = snap();
    p.dispose();
    const disposed = { html: host.innerHTML, busy: host.getAttribute('aria-busy'), exists: Boolean(host.querySelector('.los-load-progress')) };

    const p2 = createLoadProgress(host, { variant: 'compact', code: 'TEST_FAIL', title: '失败测试', slowAfter: 5000 });
    p2.mark('style');
    p2.fail();
    const failed = snap();
    p2.dispose();

    const p3 = createLoadProgress(host, { variant: 'compact', code: 'TEST_DISPOSE', title: '销毁测试', slowAfter: 5000 });
    p3.mark('style');
    p3.dispose();
    await new Promise((r) => setTimeout(r, 420));
    const afterDispose = { html: host.innerHTML, busy: host.getAttribute('aria-busy'), exists: Boolean(host.querySelector('.los-load-progress')) };
    host.remove();
    return { s0, slow, s1, s2, s3, s4, settled, disposed, failed, afterDispose };
  })()`);
  check(
    '组件初始 8%：SHEET/SCRIPT RUN、MOUNT WAIT，等宽 08% 与 aria-busy=true',
    stateFlow.s0.pct === 8 && stateFlow.s0.pct === stateFlow.s0.ariaNow && stateFlow.s0.stageText.some((x) => x === 'SHEET RUN')
      && stateFlow.s0.stageText.some((x) => x === 'SCRIPT RUN') && stateFlow.s0.stageText.some((x) => x === 'MOUNT WAIT')
      && stateFlow.s0.status === '正在连接模块资源…' && stateFlow.s0.busy === 'true',
    JSON.stringify(stateFlow.s0)
  );
  check(
    '慢网提示：约 240ms 后切为 data-slow=true 与「网络较慢，仍在加载」文案，进度已爬升但仍低于 40%',
    stateFlow.slow.slow === 'true' && stateFlow.slow.status.includes('网络较慢，仍在加载') && stateFlow.slow.pct > 8 && stateFlow.slow.pct < 40,
    JSON.stringify(stateFlow.slow)
  );
  check(
    '阶段推进：样式就绪 40%（等待脚本）→ 模块就绪 72%（MOUNT RUN）→ 装配 86%（正在装配场景）',
    stateFlow.s1.pct === 40 && stateFlow.s1.ariaNow === 40 && stateFlow.s1.status.includes('样式已就绪') && stateFlow.s1.status.includes('等待模块脚本')
      && stateFlow.s2.pct === 72 && stateFlow.s2.status.includes('资源已就绪') && stateFlow.s2.stages.join(',') === 'ok,ok,run'
      && stateFlow.s3.pct === 86 && stateFlow.s3.status.includes('正在装配场景') && stateFlow.s3.phase === 'mount',
    JSON.stringify({ s1: stateFlow.s1, s2: stateFlow.s2, s3: stateFlow.s3 })
  );
  check(
    '完成态：真实挂载后才到 100%、aria-valuenow=100、清除 aria-busy；静置后不再变化，dispose 后 DOM 与定时器清空',
    stateFlow.s4.pct === 100 && stateFlow.s4.state === 'done' && stateFlow.s4.status === '加载完成' && stateFlow.s4.busy === null
      && stateFlow.s4.ariaNow === 100 && stateFlow.settled.pct === stateFlow.s4.pct
      && stateFlow.disposed.exists === false && stateFlow.disposed.html === '' && stateFlow.disposed.busy === null,
    JSON.stringify({ s4: stateFlow.s4, settled: stateFlow.settled, disposed: stateFlow.disposed })
  );
  check(
    '失败态停表并显示「模块加载失败」；提前 dispose 后 420ms 内不再写入 DOM（无残留定时器）',
    stateFlow.failed.state === 'error' && stateFlow.failed.status === '模块加载失败' && stateFlow.failed.pct === 40
      && stateFlow.afterDispose.exists === false && stateFlow.afterDispose.html === '' && stateFlow.afterDispose.busy === null,
    JSON.stringify({ failed: stateFlow.failed, afterDispose: stateFlow.afterDispose })
  );

  /* =====================================================================
     二、详情页多视口慢网验收 + 截图
     ===================================================================== */
  await checkDetailSlow({ label: '1280×900 桌面', route: 'game/toybox-blaster', selector: '.mod-toybox-root', title: '糖豆玩具枪', width: 1280, height: 900, mobile: false, shot: 'lp-detail-1280.png', scrolled: false });
  await checkDetailSlow({ label: '390×844 手机竖屏', route: 'game/cyber-fishing', selector: '.mod-cf', title: '霓虹钓手', width: 390, height: 844, mobile: true, shot: 'lp-detail-390.png' });
  await checkDetailSlow({ label: '375×667 手机竖屏', route: 'game/wuyiba', selector: '.mod-wuyiba-mount', title: '吴一把', width: 375, height: 667, mobile: true });
  await checkDetailSlow({ label: '320×568 窄屏', route: 'game/cat-command', selector: '.mod-catcmd-root', title: '猫令如山', width: 320, height: 568, mobile: true, shot: 'lp-detail-320.png' });
  await checkDetailSlow({ label: '844×390 手机横屏', route: 'game/sudoku', selector: '.mod-sudoku-root', title: '霓虹数独', width: 844, height: 390, mobile: true, shot: 'lp-detail-land.png' });

  /* =====================================================================
     三、工具详情 / 立绘馆也复用同一组件
     ===================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('portals', 650);
  await slowNetwork();
  await js(`location.hash = '#tool/cooling'; true`);
  await waitFor(`Boolean(document.querySelector('.los-load-progress'))`, 5000);
  await sleep(380);
  const toolLoader = await readLoader();
  check(
    '工具详情复用同一详情进度条：LOADER // TOOL_MODULE、冷却核心、自动定位且 320/390 视口可见',
    toolLoader.has && toolLoader.cls.includes('los-load-progress--detail') && toolLoader.code.includes('LOADER // TOOL_MODULE')
      && toolLoader.title === '基地冷却核心' && toolLoader.rect.y >= toolLoader.headerBottom && toolLoader.rect.bottom <= 844 && toolLoader.overflow <= 1,
    JSON.stringify(toolLoader)
  );
  await fastNetwork();
  await waitFor(`!document.querySelector('.los-load-progress') && Boolean(document.querySelector('.mod-cooling-root'))`, 9000);
  await sleep(150);

  await t.goto('portals', 650);
  await slowNetwork();
  await js(`location.hash = '#gallery'; true`);
  await waitFor(`Boolean(document.querySelector('.los-load-progress'))`, 5000);
  await sleep(350);
  const galleryLoader = await readLoader();
  check(
    '立绘馆复用进度条：LOADER // GALLERY_MODULE、立绘馆标题、切角终端面板且无横向溢出',
    galleryLoader.has && galleryLoader.cls.includes('los-load-progress--gallery') && galleryLoader.code.includes('LOADER // GALLERY_MODULE')
      && galleryLoader.title === '立绘馆' && /polygon/.test(galleryLoader.clip) && galleryLoader.overflow <= 1,
    JSON.stringify(galleryLoader)
  );
  await fastNetwork();
  await waitFor(`!document.querySelector('.los-load-progress') && Boolean(document.querySelector('#gallery-view-root .mod-gallery-root'))`, 9000);
  await sleep(150);
  check(
    '立绘馆挂载后移除进度面板与 aria-busy',
    await js(`!document.querySelector('.los-load-progress') && document.querySelector('#gallery-view-root')?.getAttribute('aria-busy') === null`)
  );

  /* =====================================================================
     四、小工具舱 / 乱数游艺厅子工具紧凑版 + 关闭取消
     ===================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('tool/mini-bay', 700);
  await waitFor(`Boolean(document.querySelector('[data-mb-open="weather"]'))`, 8000);
  await slowNetwork();
  await js(`document.querySelector('[data-mb-open="weather"]').click(); true`);
  await waitFor(`Boolean(document.querySelector('.mod-mb-host .los-load-progress--compact'))`, 5000);
  await sleep(360);
  const miniLoader = await readLoader();
  const miniStagesHidden = await js(`getComputedStyle(document.querySelector('.mod-mb-host .los-load-progress__stages')).display === 'none'`);
  check(
    '小工具舱子工具显示紧凑版进度条：LOADER // MINI_TOOL、天气观测站、隐藏阶段码、面板完整落在视口内',
    miniLoader.has && miniLoader.cls.includes('los-load-progress--compact') && miniLoader.title === '天气观测站'
      && miniLoader.code.includes('LOADER // MINI_TOOL') && miniStagesHidden === true
      && miniLoader.hostClass.includes('mod-mb-host') && miniLoader.hostBusy === 'true'
      && miniLoader.rect.y >= 0 && miniLoader.rect.bottom <= 844 && miniLoader.overflow <= 1,
    JSON.stringify({ miniLoader, miniStagesHidden })
  );
  await t.shot('lp-subtool-mini-390.png');
  await fastNetwork();
  await waitFor(`!document.querySelector('.los-load-progress') && Boolean(document.querySelector('.mod-mw-root'))`, 9000);
  await sleep(160);
  check(
    '小工具舱子工具挂载后进度条与 aria-busy 清除',
    await js(`!document.querySelector('.mod-mb-host[data-mb-host="weather"] .los-load-progress') && document.querySelector('.mod-mb-host[data-mb-host="weather"]')?.getAttribute('aria-busy') === null`)
  );

  // 加载中关闭小工具窗口：立即取消，之后不再把旧结果写回；重开可正常加载
  await slowNetwork();
  await js(`document.querySelector('[data-mb-open="text-cleaner"]').click(); true`);
  await waitFor(`Boolean(document.querySelector('.mod-mb-host[data-mb-host="text-cleaner"] .los-load-progress--compact'))`, 5000);
  await sleep(240);
  const closedMid = await js(`(() => {
    document.querySelector('[data-mb-win="text-cleaner"] [data-mb-win-close]')?.click();
    const host = document.querySelector('.mod-mb-host[data-mb-host="text-cleaner"]');
    return { loader: Boolean(host?.querySelector('.los-load-progress')), busy: host?.getAttribute('aria-busy') };
  })()`);
  await sleep(520);
  const closedLater = await js(`(() => {
    const host = document.querySelector('.mod-mb-host[data-mb-host="text-cleaner"]');
    return { loader: Boolean(host?.querySelector('.los-load-progress')), mounted: Boolean(host?.querySelector('.mod-tc-root')), busy: host?.getAttribute('aria-busy') };
  })()`);
  await fastNetwork();
  await sleep(420);
  const closedSettled = await js(`(() => {
    const host = document.querySelector('.mod-mb-host[data-mb-host="text-cleaner"]');
    return { loader: Boolean(host?.querySelector('.los-load-progress')), mounted: Boolean(host?.querySelector('.mod-tc-root')) };
  })()`);
  check(
    '小工具加载中关闭窗口：进度条与 aria-busy 立即移除，旧请求回来后不再挂载（无过期写入）',
    closedMid.loader === false && closedMid.busy === null && closedLater.loader === false && closedLater.mounted === false && closedLater.busy === null && closedSettled.loader === false && closedSettled.mounted === false,
    JSON.stringify({ closedMid, closedLater, closedSettled })
  );
  await js(`document.querySelector('[data-mb-open="text-cleaner"]').click(); true`);
  const reopened = await waitFor(`Boolean(document.querySelector('.mod-mb-host[data-mb-host="text-cleaner"] .mod-tc-root')) && !document.querySelector('.mod-mb-host[data-mb-host="text-cleaner"] .los-load-progress')`, 8000);
  check(
    '关闭后重新打开小工具：重新显示加载并正常挂载',
    reopened && await js(`document.querySelector('.mod-mb-host[data-mb-host="text-cleaner"]')?.getAttribute('aria-busy') === null`)
  );

  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tool/rng-arcade', 700);
  await waitFor(`Boolean(document.querySelector('[data-rng-open="fate-wheel"]'))`, 8000);
  await slowNetwork();
  await js(`document.querySelector('[data-rng-open="fate-wheel"]').click(); true`);
  await waitFor(`Boolean(document.querySelector('[data-rng-host] .los-load-progress--compact'))`, 5000);
  await sleep(360);
  const rngLoader = await readLoader();
  const rngStagesHidden = await js(`getComputedStyle(document.querySelector('[data-rng-host] .los-load-progress__stages')).display === 'none'`);
  check(
    '乱数游艺厅机台复用紧凑版进度条：LOADER // RNG_CABINET、万能命运转盘、无横向溢出',
    rngLoader.has && rngLoader.cls.includes('los-load-progress--compact') && rngLoader.title === '万能命运转盘'
      && rngLoader.code.includes('LOADER // RNG_CABINET') && rngStagesHidden === true && rngLoader.overflow <= 1,
    JSON.stringify({ rngLoader, rngStagesHidden })
  );
  await t.shot('lp-subtool-rng-1280.png');
  await fastNetwork();
  const rngReady = await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-fw'))`, 9000);
  await sleep(180);
  check(
    '游艺厅机台就绪后进度条移除、宿主 aria-busy 清除',
    rngReady && await js(`!document.querySelector('[data-rng-host] .los-load-progress') && document.querySelector('[data-rng-host]')?.getAttribute('aria-busy') === null`)
  );

  /* =====================================================================
     五、详情加载中切路由 + 缓存快速重进
     ===================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('portals', 650);
  await slowNetwork();
  await js(`location.hash = '#game/freecell'; true`);
  await waitFor(`Boolean(document.querySelector('.los-load-progress')) && document.querySelector('.los-load-progress__title')?.textContent === '霓虹空当接龙'`, 5000);
  await sleep(240);
  await js(`location.hash = '#game/snake'; true`);
  await waitFor(`Boolean(document.querySelector('.los-load-progress')) && document.querySelector('.los-load-progress__title')?.textContent === '霓虹贪吃蛇'`, 5000);
  await sleep(260);
  const switched = await js(`(() => {
    const all = [...document.querySelectorAll('.los-load-progress')];
    const hosts = [...document.querySelectorAll('.detail-mount[aria-busy="true"]')];
    return { count: all.length, title: all[0]?.querySelector('.los-load-progress__title')?.textContent.trim(), pct: Number(all[0]?.dataset.percent), busyHosts: hosts.length, overflow: document.documentElement.scrollWidth - innerWidth };
  })()`);
  await fastNetwork();
  const snakeMounted = await waitFor(`!document.querySelector('.los-load-progress') && Boolean(document.querySelector('.mod-snake-root'))`, 9000);
  await sleep(260);
  const afterSwitch = await js(`({ loader: Boolean(document.querySelector('.los-load-progress')), busy: document.querySelector('.detail-mount')?.getAttribute('aria-busy'), snake: Boolean(document.querySelector('.mod-snake-root')), freecell: Boolean(document.querySelector('.mod-freecell-root')) })`);
  check(
    '加载中切换游戏：旧进度实例销毁、只保留新游戏一个进度条并重新起算，最终只挂载目标模块',
    switched.count === 1 && switched.title === '霓虹贪吃蛇' && switched.pct < 72 && switched.busyHosts === 1 && switched.overflow <= 1
      && snakeMounted && afterSwitch.loader === false && afterSwitch.busy === null && afterSwitch.snake === true && afterSwitch.freecell === false,
    JSON.stringify({ switched, afterSwitch })
  );

  await js(`location.hash = '#portals'; true`);
  await sleep(420);
  await js(`location.hash = '#game/snake'; true`);
  const cachedMount = await waitFor(`Boolean(document.querySelector('.mod-snake-root')) && !document.querySelector('.los-load-progress')`, 6000);
  await sleep(400);
  const cached = await js(`({ loader: Boolean(document.querySelector('.los-load-progress')), busy: document.querySelector('.detail-mount')?.getAttribute('aria-busy'), snake: Boolean(document.querySelector('.mod-snake-root')), overflow: document.documentElement.scrollWidth - innerWidth })`);
  check(
    '已加载模块再次进入：直接挂载，不残留进度条、aria-busy 或横向溢出',
    cachedMount && cached.loader === false && cached.busy === null && cached.snake === true && cached.overflow <= 1,
    JSON.stringify(cached)
  );

  /* =====================================================================
     六、减弱动效降级
     ===================================================================== */
  await t.setReducedMotion(true);
  const reduced = await js(`(async () => {
    const { createLoadProgress } = await import('/shared/load-progress.js');
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:16px;top:100px;width:320px;z-index:99999';
    document.body.append(host);
    const p = createLoadProgress(host, { variant: 'detail', code: 'RM_TEST', title: '减弱动效', slowAfter: 5000 });
    const root = host.querySelector('.los-load-progress');
    const scan = host.querySelector('.los-load-progress__scan');
    const fill = host.querySelector('.los-load-progress__fill');
    const out = {
      rootAnim: getComputedStyle(root).animationName,
      scanDisplay: getComputedStyle(scan).display,
      fillTransition: getComputedStyle(fill).transitionDuration
    };
    p.dispose();
    host.remove();
    return out;
  })()`);
  await t.setReducedMotion(false);
  check(
    'prefers-reduced-motion：关闭面板入场与高光扫动、取消进度填充过渡',
    reduced.rootAnim === 'none' && reduced.scanDisplay === 'none' && parseFloat(reduced.fillTransition) < 0.01,
    JSON.stringify(reduced)
  );
} catch (error) {
  console.error(error);
  code = 1;
} finally {
  const failed = t.finish();
  if (!failed) code = 0;
  await t.close();
}

process.exit(code);
