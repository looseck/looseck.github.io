/**
 * 3D 标题「入页回正」入场动画回归：
 * - 每次路由进入（首次打开、切页、详情动态标题、立绘馆列表 / 详情）当前唯一 3D 标题从
 *   额外偏转 +6° / -12° 起步，延迟约 70ms 后 560ms 回正，并带 ~0.5–1° 轻过冲；
 * - --title-light 随回正自然扫光，动画完成后回到默认角度；
 * - 拖动 / 点击立即接管并取消入场；同页翻页不重播；
 * - prefers-reduced-motion: reduce 下不播放；
 * - 390 手机端同样生效且无横向溢出。
 * 运行：node tests/title-entry.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'title-entry' });
let code = 1;

try {
  const { js, check, waitFor, sleep } = t;

  // 在页面脚本执行前安装观察器，记录每个 3D 场景（页面标题 / 首页品牌字）每次
  // --title-rx / --title-ry / --title-light 变更。rAF 在无头环境下只在页面任务
  // 推进时运行，直接读取瞬时样式会错过动画中段，所以以页面内记录的轨迹为准。
  await t.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__titleSamples = [];
      const lastByKey = new Map();
      const read = (el) => ({
        rx: parseFloat(el.style.getPropertyValue('--title-rx')),
        ry: parseFloat(el.style.getPropertyValue('--title-ry')),
        light: parseFloat(el.style.getPropertyValue('--title-light'))
      });
      const isScene = (node) => Boolean(
        node && node.nodeType === 1 && node.matches && node.matches('.page-title-3d, .hero-title__scene')
      );
      const keyOf = (el) => el.closest('.view-title')?.id || el.closest('[data-title-3d]')?.id || 'hero';
      const record = (el) => {
        if (!el.style.getPropertyValue('--title-rx')) return;
        const next = read(el);
        const key = keyOf(el);
        const list = window.__titleSamples;
        const last = lastByKey.get(key);
        if (last && last.rx === next.rx && last.ry === next.ry && last.light === next.light) return;
        const sample = {
          key,
          rx: next.rx,
          ry: next.ry,
          light: next.light,
          t: Math.round(performance.now()),
          view: document.body?.dataset.view || null
        };
        lastByKey.set(key, sample);
        list.push(sample);
        if (list.length > 500) list.shift();
      };
      const scan = (root) => {
        if (!root || root.nodeType !== 1) return;
        if (isScene(root)) record(root);
        root.querySelectorAll?.('.page-title-3d, .hero-title__scene').forEach(record);
      };
      new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          if (mutation.type === 'attributes') record(mutation.target);
          else if (mutation.type === 'childList') mutation.addedNodes.forEach(scan);
        }
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
      document.addEventListener('DOMContentLoaded', () => scan(document.documentElement));
    })();`
  });

  const near = (a, b, tolerance = 0.02) => Math.abs(a - b) <= tolerance;
  const countSamples = (key) => js(`window.__titleSamples.filter((s) => s.key === ${JSON.stringify(key)}).length`);
  const readSamples = (key, from = 0) => js(`window.__titleSamples.filter((s) => s.key === ${JSON.stringify(key)}).slice(${from})`);

  function analyzeEntry(list, baseRX, baseRY) {
    const startRX = baseRX + 6;
    const startRY = baseRY - 12;
    const startIdx = list.findIndex((s) => near(s.rx, startRX) && near(s.ry, startRY));
    if (startIdx < 0) {
      return { hasStart: false, hasFinal: false, intermediates: 0, rxPeak: 0, ryPeak: 0, distinctLight: 0, delayMs: 0, lightStart: null, lightFinal: null };
    }
    const after = list.slice(startIdx + 1);
    const finalIdx = after.findIndex((s) => near(s.rx, baseRX) && near(s.ry, baseRY));
    const between = finalIdx >= 0 ? after.slice(0, finalIdx) : after;
    const overshoot = between.filter((s) => s.rx < baseRX - 0.12 && s.ry > baseRY + 0.25);
    const lightValues = new Set([list[startIdx], ...between].map((s) => s.light.toFixed(1)));
    return {
      hasStart: true,
      hasFinal: finalIdx >= 0,
      intermediates: between.length - overshoot.length,
      rxPeak: overshoot.length ? Math.max(...overshoot.map((s) => baseRX - s.rx)) : 0,
      ryPeak: overshoot.length ? Math.max(...overshoot.map((s) => s.ry - baseRY)) : 0,
      distinctLight: lightValues.size,
      lightStart: list[startIdx].light,
      lightFinal: finalIdx >= 0 ? after[finalIdx].light : null,
      delayMs: (() => {
        const motion = after.find((s) => !near(s.rx, startRX) || !near(s.ry, startRY));
        return motion ? motion.t - list[startIdx].t : 0;
      })()
    };
  }

  // 等待新增轨迹同时出现起始姿态、末段轻过冲与最终回正，并返回分析结果。
  async function waitEntry(key, before, baseRX, baseRY) {
    const startRX = baseRX + 6;
    const startRY = baseRY - 12;
    const ok = await waitFor(`(() => {
      const list = window.__titleSamples.filter((s) => s.key === ${JSON.stringify(key)}).slice(${before});
      const startIdx = list.findIndex((s) => Math.abs(s.rx - ${startRX}) <= 0.02 && Math.abs(s.ry - ${startRY}) <= 0.02);
      if (startIdx < 0) return false;
      const after = list.slice(startIdx + 1);
      const finalIdx = after.findIndex((s) => Math.abs(s.rx - ${baseRX}) <= 0.02 && Math.abs(s.ry - ${baseRY}) <= 0.02);
      if (finalIdx < 0) return false;
      const between = after.slice(0, finalIdx);
      const adjusted = between.filter((s) => s.rx < ${baseRX} - 0.12 && s.ry > ${baseRY} + 0.25);
      return adjusted.length > 0 && between.length - adjusted.length >= 1;
    })()`, 9000);
    const list = await readSamples(key, before);
    return { ok, list, ...analyzeEntry(list, baseRX, baseRY) };
  }

  function entryChecks(prefix, result, baseRX, baseRY) {
    check(`${prefix}：从额外 +6° / -12° 起始姿态回正，末段约 1° 轻过冲后停稳`,
      result.hasStart && result.hasFinal && result.intermediates >= 2
      && result.rxPeak > 0.2 && result.rxPeak <= 1.2
      && result.ryPeak > 0.4 && result.ryPeak <= 2.2,
      JSON.stringify({ hasStart: result.hasStart, hasFinal: result.hasFinal, intermediates: result.intermediates, rxPeak: Number(result.rxPeak.toFixed(2)), ryPeak: Number(result.ryPeak.toFixed(2)), baseRX, baseRY }));
    check(`${prefix}：--title-light 随偏转自然扫光，延迟后再起步`,
      result.distinctLight >= 3 && result.lightFinal !== null && result.lightFinal > result.lightStart + 2 && result.delayMs >= 30,
      JSON.stringify({ distinctLight: result.distinctLight, lightStart: result.lightStart, lightFinal: result.lightFinal, delayMs: result.delayMs }));
  }

  // ---------- 1. 桌面直接打开关于页：首次进入也播放 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('about', 450);
  const aboutEntry = await waitEntry('about-title', 0, 7, -14);
  entryChecks('桌面首次进入关于页', aboutEntry, 7, -14);

  // ---------- 2. 路由切换：首页品牌字 / 页面标题 / 详情动态标题 ----------
  let before = await countSamples('hero');
  await js(`location.hash = '#portals'`);
  const heroEntry = await waitEntry('hero', before, 8, -16);
  entryChecks('返回首页（品牌字）', heroEntry, 8, -16);

  before = await countSamples('arcade-title');
  await js(`location.hash = '#arcade'`);
  const arcadeEntry = await waitEntry('arcade-title', before, 7, -14);
  entryChecks('进入游戏大厅', arcadeEntry, 7, -14);

  before = await countSamples('game-detail-title');
  await js(`location.hash = '#game/snake'`);
  const gameEntry = await waitEntry('game-detail-title', before, 7, -14);
  const gameInfo = await js(`(() => {
    const heading = document.querySelector('section[data-view="game"] .view-title');
    return { label: heading?.getAttribute('aria-label') || '', view: document.body.dataset.view };
  })()`);
  entryChecks('进入游戏详情（动态标题）', gameEntry, 7, -14);
  check('详情动态标题内容正确', gameInfo.view === 'game' && gameInfo.label === '霓虹贪吃蛇', JSON.stringify(gameInfo));

  before = await countSamples('gallery-title');
  await js(`location.hash = '#gallery'`);
  const galleryEntry = await waitEntry('gallery-title', before, 7, -14);
  entryChecks('进入立绘馆列表（重建标题）', galleryEntry, 7, -14);

  {
    // 在空闲自动旋转（2.4s）前点翻页，确认同页操作不会重播入场动画。
    const beforePage = await countSamples('gallery-title');
    const hasNext = await js(`(() => {
      const button = document.querySelector('.mod-gallery-pagebar__btn[data-page-action="next"]:not(:disabled)');
      if (!button) return false;
      button.click();
      return true;
    })()`);
    await sleep(550);
    const afterPage = await readSamples('gallery-title', beforePage);
    const replayed = afterPage.some((s) => near(s.rx, 13) && near(s.ry, -26));
    check('立绘馆同页翻页不重播入场动画', hasNext && !replayed, JSON.stringify({ hasNext, replayed, samples: afterPage.length }));
  }

  const detailHref = await js(`(() => {
    const link = document.querySelector('#gallery-view-root a[href^="#gallery/"]');
    return link ? link.getAttribute('href') : null;
  })()`);
  before = await countSamples('gallery-detail-title');
  await js(`location.hash = ${JSON.stringify(detailHref || '#gallery/1')}`);
  const galleryDetailEntry = await waitEntry('gallery-detail-title', before, 7, -14);
  const galleryDetailInfo = await js(`(() => {
    const heading = document.querySelector('#gallery-detail-title');
    return { label: heading?.getAttribute('aria-label') || '', view: document.body.dataset.view };
  })()`);
  entryChecks('进入立绘馆详情（路由重建标题）', galleryDetailEntry, 7, -14);
  check('立绘馆详情标题已增强为 3D 标题', galleryDetailInfo.view === 'gallery' && galleryDetailInfo.label.length > 0, JSON.stringify(galleryDetailInfo));

  // ---------- 3. 交互接管：按住期间不继续回正，松开后回到默认角度 ----------
  before = await countSamples('about-title');
  await js(`location.hash = '#about'`);
  const aboutStartSeen = await waitFor(`(() => {
    const list = window.__titleSamples.filter((s) => s.key === 'about-title').slice(${before});
    return list.some((s) => Math.abs(s.rx - 13) <= 0.02 && Math.abs(s.ry + 26) <= 0.02);
  })()`, 2500);
  await js(`(() => {
    const scene = document.querySelector('#about-title .page-title-3d');
    const rect = scene.getBoundingClientRect();
    scene.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerId: 11,
      pointerType: 'mouse',
      button: 0,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2
    }));
    window.__holdStart = {
      rx: parseFloat(scene.style.getPropertyValue('--title-rx')),
      ry: parseFloat(scene.style.getPropertyValue('--title-ry'))
    };
  })()`);
  await sleep(900);
  const held = await js(`(() => {
    const scene = document.querySelector('#about-title .page-title-3d');
    return {
      rx: parseFloat(scene.style.getPropertyValue('--title-rx')),
      ry: parseFloat(scene.style.getPropertyValue('--title-ry'))
    };
  })()`);
  const holdStart = await js(`window.__holdStart`);
  const heldAwayFromBase = Math.abs(held.rx - 7) > 0.4 || Math.abs(held.ry + 14) > 0.8;
  const heldStable = Math.abs(held.rx - holdStart.rx) <= 0.2 && Math.abs(held.ry - holdStart.ry) <= 0.4;
  await js(`(() => {
    const scene = document.querySelector('#about-title .page-title-3d');
    scene.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 11, pointerType: 'mouse', button: 0 }));
  })()`);
  const releasedRest = await waitFor(`(() => {
    const scene = document.querySelector('#about-title .page-title-3d');
    return Math.abs(parseFloat(scene.style.getPropertyValue('--title-rx')) - 7) <= 0.05
      && Math.abs(parseFloat(scene.style.getPropertyValue('--title-ry')) + 14) <= 0.1;
  })()`, 3500);
  check('按住 3D 标题时入场动画立即停止，松开后回到默认姿态',
    aboutStartSeen && heldAwayFromBase && heldStable && releasedRest,
    JSON.stringify({ aboutStartSeen, holdStart, held, heldAwayFromBase, heldStable, releasedRest }));

  // ---------- 4. prefers-reduced-motion: reduce 不播放 ----------
  await t.setReducedMotion(true);
  await t.goto('about', 450);
  await sleep(700);
  const reducedAbout = await readSamples('about-title', 0);
  const reducedAboutDeviation = reducedAbout.some((s) => Math.abs(s.rx - 7) > 0.02 || Math.abs(s.ry + 14) > 0.02);
  check('减弱动效：关于页不播放入场回正，始终保持默认角度',
    reducedAbout.length > 0 && !reducedAboutDeviation,
    JSON.stringify({ samples: reducedAbout, deviation: reducedAboutDeviation }));

  await js(`location.hash = '#arcade'`);
  await sleep(600);
  const reducedArcade = await readSamples('arcade-title', 0);
  const reducedArcadeDeviation = reducedArcade.some((s) => Math.abs(s.rx - 7) > 0.02 || Math.abs(s.ry + 14) > 0.02);
  await js(`location.hash = '#portals'`);
  await sleep(600);
  const reducedHero = await readSamples('hero', 0);
  const reducedHeroDeviation = reducedHero.some((s) => Math.abs(s.rx - 8) > 0.02 || Math.abs(s.ry + 16) > 0.02);
  check('减弱动效：切到游戏大厅与返回首页时页面标题 / 品牌字均不播放',
    !reducedArcadeDeviation && !reducedHeroDeviation,
    JSON.stringify({ arcadeDeviation: reducedArcadeDeviation, heroDeviation: reducedHeroDeviation, arcade: reducedArcade.length, hero: reducedHero.length }));

  // ---------- 5. 手机 390×844 同样生效且不溢出 ----------
  await t.setReducedMotion(false);
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('about', 450);
  const mobileEntry = await waitEntry('about-title', 0, 7, -14);
  const mobileOverflow = await js(`document.documentElement.scrollWidth - innerWidth`);
  entryChecks('手机 390 进入关于页', mobileEntry, 7, -14);
  check('手机 390：入场动画后无横向溢出', mobileOverflow <= 1, JSON.stringify({ overflow: mobileOverflow }));

  check('全流程无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
  code = 0;
} catch (error) {
  console.error(error);
  code = 1;
} finally {
  const failures = t.finish();
  if (failures.length) code = 1;
  await t.close();
}
process.exit(code);