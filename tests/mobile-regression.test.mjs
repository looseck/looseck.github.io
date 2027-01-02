/**
 * 全站移动端回归：6 个手机视口 × 9 条路由的无横向溢出 / 关键内容渲染，
 * 以及立绘馆手机端双击缩放、双指缩放与单指平移。
 * 运行：node tests/mobile-regression.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';
import { WEATHER_STUB } from './helpers/weather-stub.mjs';

const t = await launchTestSite({ name: 'mobile-regression' });
let code = 1;

try {
  const { sleep, js, waitFor, check } = t;

  await t.send('Page.addScriptToEvaluateOnNewDocument', { source: WEATHER_STUB });

  const viewports = [
    [390, 844, '390'],
    [375, 667, '375'],
    [360, 640, '360'],
    [320, 568, '320'],
    [844, 390, '844x390'],
    [667, 375, '667x375']
  ];

  const routes = [
    {
      route: 'portals', name: '首页',
      ready: `section[data-view="portals"]:not([hidden]) .portal-card`
    },
    {
      route: 'arcade', name: '游戏大厅',
      ready: `section[data-view="arcade"]:not([hidden]) .module-card`
    },
    {
      route: 'tools', name: '工具箱',
      ready: `section[data-view="tools"]:not([hidden]) .module-card`
    },
    {
      route: 'gallery', name: '立绘馆列表',
      ready: `section[data-view="gallery"]:not([hidden]) .mod-gallery-root`
    },
    {
      route: 'gallery/witch_coco', name: '立绘馆详情',
      ready: `section[data-view="gallery"]:not([hidden]) .mod-gallery-detail`
    },
    {
      route: 'game/snake', name: '贪吃蛇',
      ready: `.mod-snake-root`,
      start: `#mod-snake-start`,
      board: `#mod-snake-canvas-wrap`
    },
    {
      route: 'game/number-merge', name: '霓虹 2048',
      ready: `.mod-number-merge-root`,
      start: `#mod-number-merge-start`,
      board: `.mod-number-merge-board`
    },
    {
      route: 'tool/electricity', name: '电费管家',
      ready: `.mod-electricity-root`
    },
    {
      route: 'tool/mini-bay', name: '小工具舱',
      ready: `.mod-mb-summary-grid [data-mb-open]`
    },
    {
      route: 'about', name: '关于我',
      ready: `section[data-view="about"]:not([hidden]) .about-panel`
    }
  ];

  // ========== 6 个手机视口 × 9 条路由 ==========
  for (const [w, h, tag] of viewports) {
    await t.setViewport(w, h, { mobile: true });

    for (const item of routes) {
      await t.goto(item.route, 140);
      const ready = await waitFor(
        `Boolean(document.querySelector(${JSON.stringify(item.ready)})) && document.readyState !== 'loading'`,
        10000,
        90
      );
      if (ready && item.route === 'gallery') {
        await waitFor(
          `Boolean(document.querySelector('#mod-gallery-grid')) && (
            !document.querySelector('#mod-gallery-grid').hidden
            || !document.querySelector('#mod-gallery-empty')?.hidden
          )`,
          7000,
          90
        );
      }
      if (ready && item.start) {
        const started = await js(`(() => {
          const b = document.querySelector(${JSON.stringify(item.start)});
          if (!b || b.disabled) return false;
          b.click();
          return true;
        })()`);
        if (started) await sleep(200);
      }

      const metrics = await js(`(() => {
        const trigger = document.querySelector('.mobile-nav-trigger');
        const boardEl = ${item.board ? `document.querySelector(${JSON.stringify(item.board)})` : 'null'};
        const b = boardEl?.getBoundingClientRect();
        return {
          innerWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          bodyScrollWidth: document.body.scrollWidth,
          triggerVisible: Boolean(trigger) && getComputedStyle(trigger).display !== 'none'
            && trigger.getBoundingClientRect().width > 0,
          board: b ? { left: +b.left.toFixed(1), right: +b.right.toFixed(1), width: +b.width.toFixed(1) } : null
        };
      })()`);

      let extraOk = true;
      let note = '';
      if (item.board) {
        extraOk = Boolean(metrics.board)
          && metrics.board.width > 120
          && metrics.board.left >= -1
          && metrics.board.right <= w + 1;
        note = JSON.stringify(metrics.board);
      } else if (item.route === 'gallery') {
        const cards = await js(`document.querySelectorAll('#mod-gallery-grid .mod-gallery-card').length`);
        // 每页条数随网格列数自适应：手机 18、部分横屏 16/20 张
        extraOk = cards >= 12;
        note = `cards=${cards}`;
      }

      const noOverflow = metrics.scrollWidth <= w + 1 && metrics.bodyScrollWidth <= w + 1;
      check(
        `${tag} ${item.name}：内容渲染、无横向溢出、手机抽屉入口可见`,
        ready && noOverflow && metrics.triggerVisible && extraOk,
        JSON.stringify({
          ready,
          innerWidth: metrics.innerWidth,
          scrollWidth: metrics.scrollWidth,
          bodyScrollWidth: metrics.bodyScrollWidth,
          triggerVisible: metrics.triggerVisible,
          extraOk,
          note
        })
      );
    }
  }

  // ========== 手机导航栏吸顶遮罩：未滚动时不再铺纯黑条，统一为半透明渐变 ==========
  for (const [w, h, tag] of [[390, 844, '390'], [844, 390, '844x390']]) {
    await t.setViewport(w, h, { mobile: true });
    await t.goto('gallery', 140);
    await waitFor(`Boolean(document.querySelector('.mod-gallery-root')) && Boolean(document.querySelector('.site-header'))`, 10000, 90);
    await js(`window.scrollTo({ top: 0, behavior: 'instant' }); true`);
    await waitFor(`!document.querySelector('.site-header')?.classList.contains('is-scrolled')`, 1200, 40);
    const topMask = await js(`(() => {
      const header = document.querySelector('.site-header');
      const cs = getComputedStyle(header, '::before');
      return { scrolled: header.classList.contains('is-scrolled'), bg: cs.backgroundImage, color: cs.backgroundColor };
    })()`);
    await js(`window.scrollTo({ top: 140, behavior: 'instant' }); true`);
    await waitFor(`document.querySelector('.site-header')?.classList.contains('is-scrolled')`, 1600, 40);
    const scrolledMask = await js(`(() => {
      const header = document.querySelector('.site-header');
      const cs = getComputedStyle(header, '::before');
      return { scrolled: header.classList.contains('is-scrolled'), bg: cs.backgroundImage, color: cs.backgroundColor };
    })()`);
    check(
      `${tag} 导航栏顶部遮罩：未滚动与滚动后统一半透明渐变，不再出现纯黑底条`,
      topMask.scrolled === false
        && scrolledMask.scrolled === true
        && topMask.bg === scrolledMask.bg
        && topMask.bg.includes('0.56')
        && topMask.bg.includes('0.24')
        && topMask.color === 'rgba(0, 0, 0, 0)'
        && scrolledMask.color === 'rgba(0, 0, 0, 0)',
      JSON.stringify({ topMask, scrolledMask })
    );
    await js(`window.scrollTo({ top: 0, behavior: 'instant' }); true`);
  }

  // ========== 立绘馆手机手势 ==========
  await t.setViewport(390, 844, { mobile: true });
  await t.goto('gallery/witch_coco', 350);
  const stageReady = await waitFor(
    `Boolean(document.querySelector('#mod-gallery-stage')?.dataset.zoom)
      && Boolean(document.querySelector('#mod-gallery-zoom-readout'))`,
    12000,
    100
  );
  check('390 立绘详情舞台加载就绪', stageReady, await js(
    `({ status: document.querySelector('.mod-gallery-status')?.textContent?.trim() || '',
        zoom: document.querySelector('#mod-gallery-stage')?.dataset.zoom || null })`
  ));

  const initialZoom = await js(`document.querySelector('#mod-gallery-zoom-readout')?.textContent.trim() || ''`);
  check('390 初始缩放为 100%', initialZoom === '100%', initialZoom);

  async function doubleTapStage() {
    await js(`(() => {
      const st = document.querySelector('#mod-gallery-stage');
      const b = st.getBoundingClientRect();
      const x = b.x + b.width / 2;
      const y = b.y + b.height / 2;
      for (let n = 0; n < 2; n += 1) {
        const id = 50 + n + Math.floor(Math.random() * 1000);
        for (const type of ['pointerdown', 'pointerup']) {
          st.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch',
            clientX: x, clientY: y, isPrimary: true, button: 0,
            buttons: type === 'pointerdown' ? 1 : 0
          }));
        }
      }
      return true;
    })()`);
  }
  await doubleTapStage();
  const zoomed = await waitFor(
    `document.querySelector('#mod-gallery-zoom-readout')?.textContent.trim() === '200%'`,
    1800,
    50
  );
  const rangeAfterDoubleTap = await js(`document.querySelector('#mod-gallery-zoom')?.value || null`);
  await doubleTapStage();
  const restored = await waitFor(
    `document.querySelector('#mod-gallery-zoom-readout')?.textContent.trim() === '100%'`,
    1800,
    50
  );
  check('390 双击在 100% 与 200% 之间切换',
    zoomed && rangeAfterDoubleTap === '200' && restored,
    JSON.stringify({
      zoomed,
      rangeAfterDoubleTap,
      now: await js(`document.querySelector('#mod-gallery-zoom-readout')?.textContent.trim() || ''`)
    }));

  const stageRect = await js(`(() => {
    const b = document.querySelector('#mod-gallery-stage').getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height };
  })()`);
  const cx = stageRect.x;
  const cy = stageRect.y;
  await t.touch('touchStart', [{ x: cx - 30, y: cy, id: 1 }, { x: cx + 30, y: cy, id: 2 }]);
  for (let d = 45; d <= 120; d += 15) {
    await sleep(30);
    await t.touch('touchMove', [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }]);
  }
  await t.touch('touchEnd', []);
  await sleep(350);
  const afterPinch = await js(`(() => ({
    readout: document.querySelector('#mod-gallery-zoom-readout')?.textContent.trim() || '',
    zoom: parseFloat(document.querySelector('#mod-gallery-stage')?.dataset.zoom || '0'),
    pan: document.querySelector('#mod-gallery-stage')?.dataset.pan || ''
  }))()`);
  check('390 双指张开放大立绘且不触发路由切换',
    afterPinch.zoom > 1.05
    && parseFloat(afterPinch.readout) > 105
    && await js(`location.hash === '#gallery/witch_coco'`),
    JSON.stringify(afterPinch));

  const panBefore = afterPinch.pan;
  const zoomBeforeDrag = afterPinch.zoom;
  await t.touch('touchStart', [{ x: cx, y: cy, id: 1 }]);
  for (let i = 1; i <= 4; i += 1) {
    await sleep(30);
    await t.touch('touchMove', [{ x: cx + i * 10, y: cy + i * 8, id: 1 }]);
  }
  await t.touch('touchEnd', []);
  await sleep(300);
  const afterDrag = await js(`(() => ({
    readout: document.querySelector('#mod-gallery-zoom-readout')?.textContent.trim() || '',
    zoom: parseFloat(document.querySelector('#mod-gallery-stage')?.dataset.zoom || '0'),
    pan: document.querySelector('#mod-gallery-stage')?.dataset.pan || '',
    hash: location.hash
  }))()`);
  check('390 放大后单指拖动可平移且缩放保持不变',
    afterDrag.pan !== panBefore
    && Math.abs(afterDrag.zoom - zoomBeforeDrag) < 0.02
    && afterDrag.hash === '#gallery/witch_coco',
    JSON.stringify({ panBefore, zoomBeforeDrag, afterDrag }));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);