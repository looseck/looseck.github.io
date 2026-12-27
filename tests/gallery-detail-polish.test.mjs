/**
 * 立绘详情页收尾回归：
 * 1. 桌面端上一 / 下一位长角色名在 300px 侧栏内省略号截断，箭头不被裁掉、不溢出；
 * 2. 详情页 3D 角色名按六属性色做轻微白 → 属性色渐变，挤出层使用同属性深色；
 * 3. 属性切换 / 主题切换 / 高对比 / 手机 390 下均保持正确、无横向溢出。
 * 运行：node tests/gallery-detail-polish.test.mjs --chrome <path> [--shots <dir>]
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'gallery-detail-polish' });
let code = 1;

const DETAIL_HEROES = [
  { id: 'knight_female', el: '虚', hex: '#adb5c4', rgb: [173, 181, 196] },
  { id: 'redhood', el: '火', hex: '#e4a17d', rgb: [228, 161, 125] },
  { id: 'pet', el: '水', hex: '#80b9df', rgb: [128, 185, 223] },
  { id: 'leaf_fairy', el: '土', hex: '#a7bc81', rgb: [167, 188, 129] },
  { id: 'knight_captain', el: '光', hex: '#dfc777', rgb: [223, 199, 119] },
  { id: 'vampire_noble', el: '暗', hex: '#b69edb', rgb: [182, 158, 219] }
];

try {
  const { js, sleep, waitFor, check } = t;

  async function openDetail(id) {
    await t.goto(`gallery/${id}`, 700);
    const ready = await waitFor(
      `(document.querySelector('.mod-gallery-detail')?.dataset.hero === ${JSON.stringify(id)})
        && Boolean(document.querySelector('#gallery-detail-title .page-title-3d'))`,
      7000
    );
    if (!ready) throw new Error(`立绘详情未就绪：${id}`);
    await sleep(320);
  }

  const pagerReport = () => js(`(() => {
    const pager = document.querySelector('.mod-gallery-pager');
    const pr = pager.getBoundingClientRect();
    const btns = [...pager.querySelectorAll('.btn')].map((btn) => {
      const br = btn.getBoundingClientRect();
      const arrow = btn.querySelector('.mod-gallery-pager__arrow');
      const name = btn.querySelector('.mod-gallery-pager__name');
      const ar = arrow?.getBoundingClientRect();
      const nr = name?.getBoundingClientRect();
      const ns = name ? getComputedStyle(name) : null;
      return {
        text: btn.textContent.replace(/\\s+/g, ' ').trim(),
        title: btn.getAttribute('title'),
        disabled: btn.classList.contains('is-disabled'),
        box: { left: br.left, right: br.right, top: br.top, width: br.width, height: br.height },
        arrow: ar ? { left: ar.left, right: ar.right, width: ar.width, rightInset: br.right - ar.right, leftInset: ar.left - br.left } : null,
        name: nr && ns ? {
          left: nr.left, right: nr.right, width: nr.width,
          leftInset: nr.left - br.left, rightInset: br.right - nr.right,
          scrollWidth: name.scrollWidth, clientWidth: name.clientWidth,
          overflow: ns.overflow, textOverflow: ns.textOverflow, whiteSpace: ns.whiteSpace
        } : null
      };
    });
    return {
      pager: { left: pr.left, right: pr.right, width: pr.width },
      btns,
      pageOverflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);

  function buttonsContained(report) {
    return report.btns.length === 3 && report.btns.every((b) => {
      const inside = b.box.left >= report.pager.left - 0.5 && b.box.right <= report.pager.right + 0.5;
      if (!b.arrow) return inside && b.text === '随机';
      const arrowOk = b.arrow.width >= 6
        && b.arrow.left >= b.box.left + 4
        && b.arrow.right <= b.box.right - 4;
      const nameOk = !b.name || (b.name.left >= b.box.left + 6 && b.name.right <= b.box.right - 6 && b.name.overflow === 'hidden' && b.name.textOverflow === 'ellipsis' && b.name.whiteSpace === 'nowrap');
      return inside && arrowOk && nameOk;
    });
  }

  // ---------- 1. 桌面 1280：长名字分页 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await openDetail('leaf_fairy');
  let report = await pagerReport();
  const prev = report.btns[0];
  const next = report.btns[2];
  check('1280 桌面：上一位长名字省略号截断，箭头与名字均收在按钮内',
    buttonsContained(report)
    && report.pager.width <= 300.5
    && prev.text === '←双胞胎治愈能手帕比'
    && prev.title === '上一位：双胞胎治愈能手帕比'
    && prev.name.scrollWidth > prev.name.clientWidth + 20
    && next.text === '疯狂科学家吉蒙里→'
    && next.title === '下一位：疯狂科学家吉蒙里'
    && next.name.scrollWidth > next.name.clientWidth + 20
    && report.pageOverflow <= 1,
    JSON.stringify(report));

  // 滚动到分页区域截图（用于目检截断与箭头）
  await js(`document.querySelector('.mod-gallery-pager').scrollIntoView({ block: 'center' }); true`);
  await sleep(160);
  await t.shot('desktop-pager-leaf-fairy.png', await js(`(() => {
    const p = document.querySelector('.mod-gallery-pager').getBoundingClientRect();
    return { x: Math.max(0, Math.floor(p.left + scrollX) - 14), y: Math.max(0, Math.floor(p.top + scrollY) - 14), width: Math.ceil(p.width) + 28, height: Math.ceil(p.height) + 28, scale: 2 };
  })()`));

  // 1024 窄桌面仍为 300px 侧栏，继续不溢出
  await t.setViewport(1024, 800, { mobile: false, touch: false, dpr: 1 });
  await openDetail('leaf_fairy');
  report = await pagerReport();
  check('1024 窄桌面：300px 侧栏内分页长名字仍省略号截断，页面无横向溢出',
    buttonsContained(report)
    && report.pager.width <= 300.5
    && report.btns[0].name.scrollWidth > report.btns[0].name.clientWidth + 20
    && report.btns[2].name.scrollWidth > report.btns[2].name.clientWidth + 20
    && report.pageOverflow <= 1,
    JSON.stringify(report));

  // 首位角色：禁用态「已是首位」与短名字「男骑士」完整展示，无需省略
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await openDetail('knight_female');
  report = await pagerReport();
  check('首位角色：禁用「已是首位」与短名字「男骑士」箭头完整、文字无需截断',
    buttonsContained(report)
    && report.btns[0].disabled
    && report.btns[0].text === '←已是首位'
    && report.btns[0].name.scrollWidth === report.btns[0].name.clientWidth
    && report.btns[2].text === '男骑士→'
    && report.btns[2].name.scrollWidth === report.btns[2].name.clientWidth
    && report.pageOverflow <= 1,
    JSON.stringify(report));

  // 点击下一位：从土属性「森林妖精青叶」切到暗属性「疯狂科学家吉蒙里」，详情标题属性色同步更新
  await openDetail('leaf_fairy');
  await js(`document.querySelector('.mod-gallery-pager a[rel="next"]').click(); true`);
  const switched = await waitFor(`document.querySelector('.mod-gallery-detail')?.dataset.hero === 'mad_scientist'
    && Boolean(document.querySelector('#gallery-detail-title .page-title-3d'))`, 6000);
  await sleep(260);
  const afterSwitch = await js(`(() => {
    const title = document.querySelector('#gallery-detail-title');
    const face = title.querySelector('.page-title-3d__segment--solid .page-title-3d__layer--face');
    return {
      el: title.dataset.element,
      hex: getComputedStyle(title).getPropertyValue('--el').trim(),
      bg: getComputedStyle(face).backgroundImage,
      elRgb: getComputedStyle(title).getPropertyValue('--el-rgb').trim(),
      title: document.querySelector('.mod-gallery-pager a[rel="prev"]')?.getAttribute('title') || ''
    };
  })()`);
  check('分页切换角色后：详情标题重新按新角色属性色渲染（暗属性疯狂科学家吉蒙里）',
    switched
    && afterSwitch.el === '暗'
    && afterSwitch.hex === '#b69edb'
    && afterSwitch.elRgb === '182, 158, 219'
    && afterSwitch.bg.includes('linear-gradient') && afterSwitch.bg.includes('rgb(182, 158, 219)')
    && afterSwitch.title === '上一位：森林妖精青叶',
    JSON.stringify({ switched, afterSwitch }));

  // ---------- 2. 六属性详情标题配色与挤出层 ----------
  await js(`document.documentElement.dataset.accent = 'violet'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(180);
  const colorReports = [];
  for (const hero of DETAIL_HEROES) {
    await openDetail(hero.id);
    const info = await js(`(() => {
      const title = document.querySelector('#gallery-detail-title');
      const titleStyles = getComputedStyle(title);
      const faces = [...title.querySelectorAll('.page-title-3d__segment--solid .page-title-3d__layer--face')];
      const backs = [...title.querySelectorAll('.page-title-3d__segment--solid .page-title-3d__layer--back')];
      const fs = getComputedStyle(faces[0]);
      return {
        el: title.dataset.element,
        tone: title.dataset.titleTone,
        hex: titleStyles.getPropertyValue('--el').trim(),
        elRgb: titleStyles.getPropertyValue('--el-rgb').trim(),
        faceCount: faces.length,
        allFacesSame: faces.every((f) => getComputedStyle(f).backgroundImage === fs.backgroundImage),
        bg: fs.backgroundImage,
        fill: fs.webkitTextFillColor,
        color: fs.color,
        clip: fs.backgroundClip || fs.webkitBackgroundClip,
        shadow: fs.textShadow,
        backCount: backs.length,
        backFirst: backs[0]?.style.getPropertyValue('--back-color') || '',
        backLast: backs.at(-1)?.style.getPropertyValue('--back-color') || '',
        titleText: title.getAttribute('aria-label') || '',
        overflow: document.documentElement.scrollWidth - innerWidth
      };
    })()`);
    const [r, g, b] = hero.rgb;
    const near = `rgb(${Math.round(r * 0.62)}, ${Math.round(g * 0.62)}, ${Math.round(b * 0.62)})`;
    const far = `rgb(${Math.round(r * 0.22)}, ${Math.round(g * 0.22)}, ${Math.round(b * 0.22)})`;
    colorReports.push({ hero, info, near, far });
  }
  const badColors = colorReports.filter(({ hero, info, near, far }) => (
    info.el !== hero.el
    || info.tone !== 'element'
    || info.hex !== hero.hex
    || info.elRgb !== hero.rgb.join(', ')
    || !info.bg.includes('linear-gradient')
    || !info.bg.includes(`rgb(${hero.rgb.join(', ')})`)
    || info.fill !== 'rgba(0, 0, 0, 0)'
    || !info.clip.includes('text')
    || info.shadow !== 'none'
    || info.faceCount < 1
    || !info.allFacesSame
    || info.backCount < 7
    || info.backFirst !== near
    || info.backLast !== far
    || info.overflow > 1
  ));
  const uniqueBacks = new Set(colorReports.map(({ info }) => info.backFirst));
  const uniqueGradients = new Set(colorReports.map(({ info }) => info.bg));
  check('六属性详情标题：正面白 → 属性色渐变、挤出层同色系近 / 远色、跨主题不跟随主题色',
    badColors.length === 0 && uniqueBacks.size === 6 && uniqueGradients.size === 6,
    JSON.stringify({ bad: badColors.map(({ hero, info, near, far }) => ({ hero, info, near, far })), uniqueBacks: uniqueBacks.size, uniqueGradients: uniqueGradients.size }));

  // 高对比：保持属性渐变与挤出层，不退回白色
  await openDetail('redhood');
  await js(`document.documentElement.dataset.contrast = 'high'; true`);
  await sleep(200);
  const hc = await js(`(() => {
    const title = document.querySelector('#gallery-detail-title');
    const face = title.querySelector('.page-title-3d__segment--solid .page-title-3d__layer--face');
    const back = title.querySelector('.page-title-3d__segment--solid .page-title-3d__layer--back');
    return {
      bg: getComputedStyle(face).backgroundImage,
      fill: getComputedStyle(face).webkitTextFillColor,
      back: back?.style.getPropertyValue('--back-color') || '',
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`delete document.documentElement.dataset.contrast; document.documentElement.dataset.accent = 'cyan'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(160);
  check('高对比模式：火属性角色名仍保留暖色渐变与深色挤出层，无横向溢出',
    hc.bg.includes('rgb(228, 161, 125)')
    && hc.fill === 'rgba(0, 0, 0, 0)'
    && hc.back === 'rgb(141, 100, 78)'
    && hc.overflow <= 1,
    JSON.stringify(hc));

  // ---------- 3. 手机 390：分页仍隐藏，标题属性渐变生效且不溢出 ----------
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openDetail('redhood');
  const mobile = await js(`(() => {
    const title = document.querySelector('#gallery-detail-title');
    const face = title.querySelector('.page-title-3d__segment--solid .page-title-3d__layer--face');
    return {
      pagerDisplay: getComputedStyle(document.querySelector('.mod-gallery-pager')).display,
      titleBg: getComputedStyle(face).backgroundImage,
      titleEl: title.dataset.element,
      overflow: document.documentElement.scrollWidth - innerWidth,
      stageArrows: [...document.querySelectorAll('.mod-gallery-stage-nav')].filter((a) => getComputedStyle(a).display !== 'none').length
    };
  })()`);
  check('390 手机：桌面分页仍隐藏、舞台双箭头正常，标题火属性渐变生效且无横向溢出',
    mobile.pagerDisplay === 'none'
    && mobile.stageArrows === 2
    && mobile.titleEl === '火'
    && mobile.titleBg.includes('rgb(228, 161, 125)')
    && mobile.overflow <= 1,
    JSON.stringify(mobile));
  await t.shot('mobile-detail-redhood.png');

  check('交互与控制台无异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);