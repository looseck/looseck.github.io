/**
 * 小工具舱第二批动效回归：
 * 1. 桌面摘要卡 → 浮窗 FLIP 展开动画（已有窗口不重复展开）；
 * 2. 天气刷新：温度数字滚动、指标 / 7 日温度条过渡、状态徽标闪烁；
 * 3. 工具内部状态行轻闪（文本净化器、鲸语鲸言）；
 * 4. prefers-reduced-motion：跳过所有 JS 补间与动画。
 * 运行：node tests/mini-bay-motion.test.mjs --chrome <path>
 */
import { launchTestSite } from './helpers/browser.mjs';
import { WEATHER_STUB } from './helpers/weather-stub.mjs';

const t = await launchTestSite({ name: 'mini-bay-motion' });
let code = 1;

await t.send('Page.addScriptToEvaluateOnNewDocument', { source: WEATHER_STUB });

const SAMPLE = '看这个视频\u200B https://www.bilibili.com/video/BV1xx411c7mD?vd_source=abc&p=2 。\r\n这是一段被硬换行\r\n拆开的文字。';

try {
  const { js, sleep, waitFor, check } = t;

  async function openBay() {
    await t.goto('tool/mini-bay', 450);
    const ready = await waitFor(
      `document.querySelectorAll('[data-mb-open]').length === 4
        && document.querySelector('[data-mb-open="weather"] .mod-mb-card__summary')?.textContent.includes('杭州')
        && Boolean(document.querySelector('[data-mb-float-root]'))`,
      7000
    );
    if (!ready) throw new Error('小工具舱未就绪');
    await sleep(200);
  }

  async function waitTool(toolId) {
    const sel = toolId === 'weather' ? '.mod-mw-root'
      : toolId === 'text-cleaner' ? '.mod-tc-root' : '.mod-wt-root';
    const ready = await waitFor(
      `(() => {
        const win = document.querySelector('.mod-mb-win[data-mb-win="${toolId}"]');
        return Boolean(win && win.dataset.state === 'ready' && win.querySelector('${sel}'));
      })()`,
      8000
    );
    if (!ready) throw new Error(`工具 ${toolId} 未就绪`);
  }

  const flipAnimsExpr = (winVar) => `(${winVar}).getAnimations().filter((anim) => {
    const frames = anim.effect && anim.effect.getKeyframes ? anim.effect.getKeyframes() : [];
    return frames.some((frame) => String(frame.transform || '').includes('scale('));
  })`;

  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await openBay();

  // ---------- 1. 摘要卡 → 浮窗 FLIP ----------
  const flipOpen = await js(`(() => {
    const card = document.querySelector('[data-mb-open="text-cleaner"]');
    const cardRect = card.getBoundingClientRect();
    card.click();
    const win = document.querySelector('.mod-mb-win[data-mb-win="text-cleaner"]');
    const anims = ${flipAnimsExpr('win')};
    const firstFrames = anims[0]?.effect?.getKeyframes?.() || [];
    return {
      cardRect: { x: cardRect.x, y: cardRect.y, w: cardRect.width, h: cardRect.height },
      winHidden: win.hidden,
      flipCount: anims.length,
      playState: anims[0]?.playState || '',
      firstTransform: firstFrames[0]?.transform || '',
      firstOpacity: firstFrames[0]?.opacity ?? null,
      lastTransform: firstFrames[firstFrames.length - 1]?.transform || '',
      lastOpacity: firstFrames[firstFrames.length - 1]?.opacity ?? null,
      duration: anims[0]?.effect?.getTiming?.().duration || 0
    };
  })()`);
  check('摘要卡打开浮窗：从卡片位置/尺寸 FLIP 展开（220ms，透明度渐入）',
    flipOpen.winHidden === false && flipOpen.flipCount > 0 && flipOpen.playState === 'running'
    && /translate\(.+px, .+px\) scale\(/.test(flipOpen.firstTransform)
    && Number(flipOpen.firstOpacity) < 0.9
    && /translate\(0px, 0px\) scale\(1, 1\)/.test(flipOpen.lastTransform)
    && Number(flipOpen.lastOpacity) === 1
    && Number(flipOpen.duration) === 220,
    JSON.stringify(flipOpen));
  await waitTool('text-cleaner');
  await sleep(280);
  const flipSettled = await js(`(() => {
    const win = document.querySelector('.mod-mb-win[data-mb-win="text-cleaner"]');
    return {
      flipCount: ${flipAnimsExpr('win')}.length,
      transform: getComputedStyle(win).transform,
      opacity: getComputedStyle(win).opacity
    };
  })()`);
  check('FLIP 结束回到终态：无残留补间，transform 归位、完全可见',
    flipSettled.flipCount === 0
    && (flipSettled.transform === 'none' || flipSettled.transform === 'matrix(1, 0, 0, 1, 0, 0)')
    && Number(flipSettled.opacity) === 1,
    JSON.stringify(flipSettled));

  const flipAgain = await js(`(() => {
    document.querySelector('[data-mb-open="text-cleaner"]').click();
    const win = document.querySelector('.mod-mb-win[data-mb-win="text-cleaner"]');
    return { flipCount: ${flipAnimsExpr('win')}.length };
  })()`);
  check('已打开的窗口再次点击摘要卡：不重复播放展开动画', flipAgain.flipCount === 0, JSON.stringify(flipAgain));

  const dockReplay = await js(`(async () => {
    const win = document.querySelector('.mod-mb-win[data-mb-win="text-cleaner"]');
    const dockBtn = document.querySelector('[data-mb-dock-item="text-cleaner"]');
    dockBtn.click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const cs = getComputedStyle(win);
    const visibleClick = {
      cls: win.className,
      opacity: Number(cs.opacity),
      transform: cs.transform,
      fromDockAnims: win.getAnimations().filter((anim) => anim.animationName === 'mod-mb-win-from-dock').length
    };
    win.querySelector('[data-mb-win-min]').click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    document.querySelector('[data-mb-dock-item="text-cleaner"]').click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const restored = {
      cls: win.className,
      fromDockAnims: win.getAnimations().filter((anim) => anim.animationName === 'mod-mb-win-from-dock').length
    };
    await new Promise((resolve) => setTimeout(resolve, 340));
    const settledCs = getComputedStyle(win);
    const settled = {
      cls: win.className,
      opacity: Number(settledCs.opacity),
      transform: settledCs.transform,
      activeAnims: win.getAnimations().filter((anim) => anim.playState === 'running').map((anim) => anim.animationName || 'waapi')
    };
    return { visibleClick, restored, settled };
  })()`);
  check('工具坞点击已显示窗口只置顶、不重播入场动画；最小化后恢复才播放 from-dock 动画',
    !dockReplay.visibleClick.cls.includes('is-from-dock')
    && dockReplay.visibleClick.opacity === 1
    && dockReplay.visibleClick.fromDockAnims === 0
    && dockReplay.restored.cls.includes('is-from-dock')
    && dockReplay.restored.fromDockAnims > 0,
    JSON.stringify(dockReplay));
  check('从工具坞恢复动画结束后不重播默认入场动画（消除浮出后二次闪烁）',
    !dockReplay.settled.cls.includes('is-from-dock')
    && !dockReplay.settled.cls.includes('is-entering')
    && dockReplay.settled.opacity === 1
    && (dockReplay.settled.transform === 'none' || dockReplay.settled.transform === 'matrix(1, 0, 0, 1, 0, 0)')
    && dockReplay.settled.activeAnims.length === 0,
    JSON.stringify(dockReplay.settled));

  // ---------- 2. 天气刷新动效 ----------
  await js(`document.querySelector('[data-mb-open="weather"]').click(); true`);
  await waitTool('weather');
  const weatherReady = await waitFor(
    `document.querySelector('.mod-mw-root [data-mw-badge]')?.textContent === 'LIVE'
      && document.querySelector('.mod-mw-root [data-mw-temp]')?.textContent.trim() === '13'`,
    8000
  );
  if (!weatherReady) throw new Error('天气窗口未进入 LIVE 初始态');
  await sleep(260);

  const weatherRefresh = await js(`(async () => {
    const root = document.querySelector('.mod-mw-root');
    const badge = root.querySelector('[data-mw-badge]');
    const temp = root.querySelector('[data-mw-temp]');
    const btn = root.querySelector('[data-mw-refresh]');
    const before = temp.textContent.trim();
    const callsBefore = window.__weatherCalls;
    localStorage.setItem('__test_weather_shift', '1');
    btn.click();
    const syncState = {
      badge: badge.textContent.trim(),
      source: badge.dataset.source,
      badgeAnims: badge.getAnimations().length
    };
    const series = [];
    let metricAnims = 0;
    let dayAnims = 0;
    let dayTransform = '';
    let badgeLiveAnims = 0;
    const start = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        series.push({ t: Math.round(performance.now() - start), temp: temp.textContent.trim() });
        if (!metricAnims) {
          const values = [...root.querySelectorAll('.mod-mw-metric__value')];
          metricAnims = values.reduce((n, el) => n + el.getAnimations().length, 0);
        }
        if (!dayAnims) {
          const fills = [...root.querySelectorAll('.mod-mw-day__fill')];
          dayAnims = fills.reduce((n, el) => n + el.getAnimations().length, 0);
          const animated = fills.find((el) => el.getAnimations().length);
          if (animated) {
            const anim = animated.getAnimations()[0];
            const frame = anim.effect.getKeyframes()[0];
            dayTransform = frame.transform || '';
          }
        }
        if (!badgeLiveAnims && badge.textContent.trim() === 'LIVE') {
          badgeLiveAnims = badge.getAnimations().length;
        }
        if (performance.now() - start < 620) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    const fills = [...root.querySelectorAll('.mod-mw-day__fill')];
    const rows = [...root.querySelectorAll('.mod-mw-day')];
    return {
      before,
      callsBefore,
      callsAfter: window.__weatherCalls,
      syncState,
      series,
      metricAnims,
      dayAnims,
      dayTransform,
      badgeLiveAnims,
      badgeAfter: badge.textContent.trim(),
      badgeSource: badge.dataset.source,
      tempAfter: temp.textContent.trim(),
      metricTexts: [...root.querySelectorAll('.mod-mw-metric__value')].map((el) => el.textContent.trim()),
      dailyRanges: rows.map((row) => {
        const fill = row.querySelector('.mod-mw-day__fill');
        return {
          lo: fill.style.getPropertyValue('--mw-lo'),
          hi: fill.style.getPropertyValue('--mw-hi'),
          anims: fill.getAnimations().length
        };
      }),
      remainingAnimations: fills.reduce((n, el) => n + el.getAnimations().length, 0)
    };
  })()`);

  const temps = weatherRefresh.series.map((item) => Number(String(item.temp).replace(/[^\d.-]/g, '')));
  const distinctTemps = [...new Set(weatherRefresh.series.map((item) => item.temp))];
  const intermediate = distinctTemps.filter((value) => {
    const n = Number(String(value).replace(/[^\d.-]/g, ''));
    return n > 13 && n < 19;
  });
  check('刷新立即进入 SYNC 徽标并轻闪，随后切回 LIVE 徽标过渡',
    weatherRefresh.syncState.badge === 'SYNC'
    && weatherRefresh.syncState.source === 'loading'
    && weatherRefresh.syncState.badgeAnims > 0
    && weatherRefresh.badgeAfter === 'LIVE'
    && weatherRefresh.badgeSource === 'live'
    && weatherRefresh.badgeLiveAnims > 0,
    JSON.stringify({ sync: weatherRefresh.syncState, badgeAfter: weatherRefresh.badgeAfter, badgeLiveAnims: weatherRefresh.badgeLiveAnims }));
  check('温度刷新从旧值滚动到新值（420ms 一次补间，多帧中间值后落到 19）',
    weatherRefresh.before === '13'
    && weatherRefresh.tempAfter === '19'
    && distinctTemps.length >= 4
    && intermediate.length >= 2
    && temps.every((n) => Number.isFinite(n) && n >= 13 && n <= 19),
    JSON.stringify({ before: weatherRefresh.before, after: weatherRefresh.tempAfter, distinctTemps, series: weatherRefresh.series.filter((_, i) => i % 3 === 0) }));
  check('当前指标刷新时逐项上浮淡入，7 日温度条从旧区间滑动/缩放到新区间',
    weatherRefresh.metricAnims > 0
    && weatherRefresh.dayAnims > 0
    && /translateX\(.+%\) scaleX\(/.test(weatherRefresh.dayTransform)
    && weatherRefresh.metricTexts.includes('72%')
    && weatherRefresh.remainingAnimations === 0
    && weatherRefresh.dailyRanges.every((row) => row.anims === 0),
    JSON.stringify({ metricAnims: weatherRefresh.metricAnims, dayAnims: weatherRefresh.dayAnims, dayTransform: weatherRefresh.dayTransform, metricTexts: weatherRefresh.metricTexts, remaining: weatherRefresh.remainingAnimations }));

  // ---------- 3. 工具内部状态行轻闪 ----------
  const cleanerStatus = await js(`(() => {
    const root = document.querySelector('.mod-tc-root');
    const input = root.querySelector('[data-tc-input]');
    input.value = ${JSON.stringify(SAMPLE)};
    input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true }));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const status = root.querySelector('[data-tc-status]');
    const anims = status.getAnimations();
    const first = anims[0]?.effect?.getKeyframes?.()[0] || {};
    return {
      text: root.querySelector('[data-tc-status-text]').textContent.trim(),
      anims: anims.length,
      opacity: first.opacity ?? null,
      transform: first.transform || '',
      duration: anims[0]?.effect?.getTiming?.().duration || 0
    };
  })()`);
  check('文本净化器状态变化：状态行 160ms 轻闪（淡入 + 2px 回正）',
    cleanerStatus.anims > 0
    && cleanerStatus.text.includes('已净化')
    && Number(cleanerStatus.opacity) < 0.8
    && cleanerStatus.transform.includes('translateX(-2px)')
    && Number(cleanerStatus.duration) === 160,
    JSON.stringify(cleanerStatus));
  await sleep(480);
  const cleanerSettled = await js(`document.querySelector('.mod-tc-root [data-tc-status]').getAnimations().filter((anim) => anim.playState === 'running').length`);
  check('状态行轻闪结束后不常驻运行中的动画', cleanerSettled === 0, String(cleanerSettled));

  await js(`document.querySelector('[data-mb-open="whale-talk"]').click(); true`);
  await waitTool('whale-talk');
  await sleep(280);
  const whaleStatus = await js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    const input = root.querySelector('[data-wt-plain]');
    input.value = '今天天气不错';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    root.querySelector('[data-wt-encode]').click();
    const status = root.querySelector('[data-wt-status]');
    return {
      text: root.querySelector('[data-wt-status-text]').textContent.trim(),
      anims: status.getAnimations().length
    };
  })()`);
  check('鲸语鲸言编码完成：状态行同样触发轻闪反馈',
    whaleStatus.anims > 0 && whaleStatus.text.includes('编码完成'),
    JSON.stringify(whaleStatus));
  await sleep(240);

  // ---------- 4. prefers-reduced-motion ----------
  await t.setReducedMotion(true);
  await openBay();
  const reducedOpen = await js(`(() => {
    const card = document.querySelector('[data-mb-open="weather"]');
    card.click();
    const win = document.querySelector('.mod-mb-win[data-mb-win="weather"]');
    return {
      flipCount: ${flipAnimsExpr('win')}.length,
      allAnims: win.getAnimations().length,
      animationName: getComputedStyle(win).animationName,
      transform: getComputedStyle(win).transform,
      opacity: getComputedStyle(win).opacity
    };
  })()`);
  check('减弱动效：摘要卡打开浮窗不播放 FLIP，直接落终态',
    reducedOpen.flipCount === 0 && reducedOpen.allAnims === 0
    && reducedOpen.animationName === 'none'
    && (reducedOpen.transform === 'none' || reducedOpen.transform === 'matrix(1, 0, 0, 1, 0, 0)')
    && Number(reducedOpen.opacity) === 1,
    JSON.stringify(reducedOpen));
  await waitTool('weather');
  await waitFor(`document.querySelector('.mod-mw-root [data-mw-badge]')?.textContent === 'LIVE'`, 8000);
  await sleep(180);

  const reducedRefresh = await js(`(async () => {
    const root = document.querySelector('.mod-mw-root');
    const temp = root.querySelector('[data-mw-temp]');
    const badge = root.querySelector('[data-mw-badge]');
    const btn = root.querySelector('[data-mw-refresh]');
    localStorage.setItem('__test_weather_shift', '1');
    let mutations = 0;
    const observer = new MutationObserver(() => { mutations += 1; });
    observer.observe(temp, { childList: true, characterData: true, subtree: true });
    const callsBefore = window.__weatherCalls;
    btn.click();
    const syncAnims = badge.getAnimations().length;
    for (let i = 0; i < 80 && window.__weatherCalls <= callsBefore; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    for (let i = 0; i < 120 && badge.textContent.trim() !== 'LIVE'; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await new Promise((resolve) => setTimeout(resolve, 30));
    const metrics = [...root.querySelectorAll('.mod-mw-metric__value')];
    const fills = [...root.querySelectorAll('.mod-mw-day__fill')];
    const result = {
      syncAnims,
      mutations,
      temp: temp.textContent.trim(),
      badgeAnims: badge.getAnimations().length,
      metricAnims: metrics.reduce((n, el) => n + el.getAnimations().length, 0),
      dayAnims: fills.reduce((n, el) => n + el.getAnimations().length, 0),
      badgeText: badge.textContent.trim(),
      callsAfter: window.__weatherCalls
    };
    observer.disconnect();
    return result;
  })()`);
  check('减弱动效：天气刷新直接跳到终值，数字/徽标/指标/7日条均不播动画',
    reducedRefresh.temp === '19' && reducedRefresh.mutations <= 1
    && reducedRefresh.syncAnims === 0 && reducedRefresh.badgeAnims === 0
    && reducedRefresh.metricAnims === 0 && reducedRefresh.dayAnims === 0
    && reducedRefresh.badgeText === 'LIVE',
    JSON.stringify(reducedRefresh));

  await js(`document.querySelector('[data-mb-open="text-cleaner"]').click(); true`);
  await waitTool('text-cleaner');
  const reducedStatus = await js(`(() => {
    const root = document.querySelector('.mod-tc-root');
    const input = root.querySelector('[data-tc-input]');
    input.value = '第二段 13812345678';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const status = root.querySelector('[data-tc-status]');
    return { anims: status.getAnimations().length, text: root.querySelector('[data-tc-status-text]').textContent.trim() };
  })()`);
  check('减弱动效：工具状态行变化不播放轻闪', reducedStatus.anims === 0, JSON.stringify(reducedStatus));
} catch (error) {
  console.error(error);
  t.check('test execution completed', false, String(error));
} finally {
  code = t.finish() ? 1 : 0;
  await t.close();
}
process.exit(code);
