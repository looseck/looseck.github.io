/**
 * 立绘馆详情页：手机舞台左右箭头、方向键边界、头部随机按钮与桌面基线。
 * 运行：node tests/gallery-stage-nav.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'gallery-stage-nav' });
let code = 1;

try {
  const measure = `(() => {
    const R = (e) => {
      if (!e) return null;
      const b = e.getBoundingClientRect();
      const c = getComputedStyle(e);
      return {
        x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1),
        right: +b.right.toFixed(1), bottom: +b.bottom.toFixed(1),
        display: c.display, vis: c.visibility, opacity: c.opacity,
        bg: c.backgroundColor, border: c.borderTopWidth
      };
    };
    const q = (s) => document.querySelector(s);
    return {
      vw: innerWidth,
      scrollW: document.documentElement.scrollWidth,
      meta: R(q('.mod-gallery-head .detail-meta')),
      status: R(q('.mod-gallery-head .detail-status')),
      actions: R(q('.mod-gallery-head-actions')),
      headBtns: [...document.querySelectorAll('.mod-gallery-head-actions button')]
        .filter((b) => getComputedStyle(b).display !== 'none')
        .map((b) => ({
          text: (b.querySelector('.mod-gallery-head-btn__label')?.textContent || b.textContent.replace(/[♡♥⤓]/g, '')).trim(),
          id: b.id, ...R(b)
        })),
      stage: R(q('#mod-gallery-stage')),
      arrows: [...document.querySelectorAll('.mod-gallery-stage-nav')].map((e) => ({
        cls: e.className, href: e.getAttribute('href'), aria: e.getAttribute('aria-label'), ...R(e)
      })),
      pager: R(q('.mod-gallery-pager')),
      pagerDisplay: q('.mod-gallery-pager') ? getComputedStyle(q('.mod-gallery-pager')).display : null,
      rail: R(q('.edge-rail')),
      title: q('#gallery-detail-title')?.textContent,
      hash: location.hash,
      hero: q('.mod-gallery-detail')?.dataset.hero
    };
  })()`;

  async function openDetail(route) {
    await t.goto(route, 350);
    const ready = await t.waitFor(
      `Boolean(document.querySelector('.mod-gallery-detail')) && Boolean(document.querySelector('#mod-gallery-stage'))`,
      8000
    );
    if (!ready) throw new Error(`立绘详情未挂载：${route}`);
    await t.sleep(450);
  }

  async function waitMobileArrows() {
    const ready = await t.waitFor(
      `(() => {
        const a = document.querySelector('.mod-gallery-stage-nav--next');
        const p = document.querySelector('.mod-gallery-stage-nav--prev');
        return Boolean(a && p) && getComputedStyle(a).display !== 'none' && getComputedStyle(p).display !== 'none';
      })()`,
      7000
    );
    if (!ready) throw new Error('手机舞台箭头未显示');
    await t.sleep(350);
  }

  for (const [w, h, tag] of [[390, 844, '390'], [320, 568, '320']]) {
    await t.setViewport(w, h, { mobile: true });
    await openDetail('gallery/demon_sister');
    await waitMobileArrows();

    const m = await t.js(measure);
    t.check(`${tag}: 头部操作顺序为 随机 / 收藏 / 导出壁纸`,
      JSON.stringify(m.headBtns.map((b) => b.text)) === JSON.stringify(['随机', '收藏', '导出壁纸']),
      JSON.stringify(m.headBtns.map((b) => b.text)));
    t.check(`${tag}: 无横向溢出且头部保持单行`,
      m.scrollW === w && m.actions.x >= m.status.right - 1 && Math.abs(m.actions.y - m.status.y) < 8,
      JSON.stringify({ scrollW: m.scrollW, status: m.status, actions: m.actions }));
    t.check(`${tag}: 底部分页隐藏，两个 44×60 透明箭头在舞台内`,
      m.pagerDisplay === 'none' && m.arrows.length === 2 && m.arrows.every((a) => (
        a.display !== 'none' && a.w === 44 && a.h === 60
        && a.x >= m.stage.x - 1 && a.right <= m.stage.right + 1
        && a.bg === 'rgba(0, 0, 0, 0)' && +a.opacity <= 0.6
      )),
      JSON.stringify({ pager: m.pagerDisplay, stage: m.stage, arrows: m.arrows }));
    t.check(`${tag}: 右箭头不压住右边缘工具轨`,
      !m.rail || m.rail.display === 'none' || m.arrows[1].right < m.rail.x - 2,
      JSON.stringify({ arrowRight: m.arrows[1].right, rail: m.rail }));

    // 真实触摸拖动箭头不应触发切换
    const pt = await t.js(`(() => {
      const r = document.querySelector('.mod-gallery-stage-nav--next').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    const beforeTouch = await t.js(`document.querySelector('.mod-gallery-detail').dataset.hero`);
    await t.touch('touchStart', [{ x: pt.x, y: pt.y, id: 1 }]);
    await t.touch('touchMove', [{ x: pt.x + 30, y: pt.y, id: 1 }]);
    await t.touch('touchEnd', []);
    await t.sleep(600);
    const afterTouchDrag = await t.js(`document.querySelector('.mod-gallery-detail').dataset.hero`);
    t.check(`${tag}: 真实触摸拖动箭头不会切换角色`, afterTouchDrag === beforeTouch,
      JSON.stringify({ beforeTouch, afterTouchDrag }));

    await t.touch('touchStart', [{ x: pt.x, y: pt.y, id: 2 }]);
    await t.touch('touchEnd', []);
    await t.sleep(800);
    const afterTouchTap = await t.js(`document.querySelector('.mod-gallery-detail').dataset.hero`);
    t.check(`${tag}: 真实单指短按下一箭头会切换角色`, afterTouchTap !== beforeTouch,
      JSON.stringify({ beforeTouch, afterTouchTap }));

    await openDetail('gallery/demon_sister');
    await waitMobileArrows();

    // 指针事件拖动后即使浏览器再派发 click 也不应切换
    const before = await t.js(`document.querySelector('.mod-gallery-detail').dataset.hero`);
    await t.js(`(() => {
      const a = document.querySelector('.mod-gallery-stage-nav--next');
      const r = a.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      const opts = (cx, cy) => ({
        bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch',
        isPrimary: true, clientX: cx, clientY: cy
      });
      a.dispatchEvent(new PointerEvent('pointerdown', opts(x, y)));
      a.dispatchEvent(new PointerEvent('pointermove', opts(x + 28, y)));
      a.dispatchEvent(new PointerEvent('pointerup', opts(x + 28, y)));
      a.click();
    })()`);
    await t.sleep(500);
    const afterDrag = await t.js(`document.querySelector('.mod-gallery-detail').dataset.hero`);
    t.check(`${tag}: 在箭头上拖动后不会误切角色`, afterDrag === before,
      JSON.stringify({ before, afterDrag }));

    await t.js(`document.querySelector('.mod-gallery-stage-nav--next').click()`);
    await t.sleep(700);
    const afterTap = await t.js(`document.querySelector('.mod-gallery-detail').dataset.hero`);
    t.check(`${tag}: 点击下一箭头切换角色`, afterTap !== before,
      JSON.stringify({ before, afterTap }));

    // 头部随机按钮：先播骰子旋转，再切换角色
    const beforeRand = afterTap;
    const spin = await t.js(`(() => {
      const b = document.querySelector('#mod-gallery-random-detail-mobile');
      b.click();
      const c = getComputedStyle(b.querySelector('svg'));
      return { cls: b.className, disabled: b.disabled, anim: c.animationName, dur: c.animationDuration };
    })()`);
    t.check(`${tag}: 头部随机按钮先播放旋转反馈`,
      spin.cls.includes('is-spinning') && spin.disabled
      && spin.anim === 'mod-gallery-dice-spin' && spin.dur === '0.42s',
      JSON.stringify(spin));
    await t.sleep(750);
    const afterRand = await t.js(`document.querySelector('.mod-gallery-detail').dataset.hero`);
    t.check(`${tag}: 头部随机按钮切换角色`, afterRand !== beforeRand,
      JSON.stringify({ beforeRand, afterRand }));

    // 首位角色上一箭头应禁用
    await openDetail('gallery/knight_female');
    await waitMobileArrows();
    const first = await t.js(`(() => {
      const p = document.querySelector('.mod-gallery-stage-nav--prev');
      return {
        hero: document.querySelector('.mod-gallery-detail')?.dataset.hero,
        pcls: p.className,
        pdisplay: getComputedStyle(p).display,
        pdisabled: p.classList.contains('is-disabled')
      };
    })()`);
    t.check(`${tag}: 首位角色上一箭头置灰禁用`,
      first.pdisplay !== 'none' && first.pdisabled,
      JSON.stringify(first));
  }

  // 桌面基线不受手机改动影响
  await t.setViewport(1280, 900, { mobile: false, touch: false });
  await openDetail('gallery/demon_sister');
  await t.sleep(350);
  const d = await t.js(measure);
  t.check('桌面：随机按钮留在底部分页，不显示手机箭头与头部随机',
    d.pagerDisplay !== 'none'
    && d.arrows.every((a) => a.display === 'none')
    && !d.headBtns.some((b) => b.text === '随机'),
    JSON.stringify({ pager: d.pagerDisplay, arrows: d.arrows.map((a) => a.display), head: d.headBtns.map((b) => b.text) }));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);