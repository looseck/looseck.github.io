/**
 * 字体与标题规范回归：
 * - 关于页主标题移出 README 卡片，与游戏大厅 / 工具箱 / 立绘馆共用同一套 .view-title（字号 / 字体 / 字重 / 字距 / 行高 / 3D）；
 * - L2 区块标题（.section-title / .about-block__title）保持 2D 且字体规范统一；
 * - L3 卡片标题保持 2D 纯白；
 * - 桌面 1280、手机 390 / 320 与矮视口 844×390 无横向溢出，标题与 README 卡片左对齐。
 * 运行：node tests/typography.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'typography' });
let code = 1;

try {
  const { js, check, waitFor } = t;

  async function waitTitle(selector) {
    await waitFor(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      return el && el.dataset.title3dReady === '1' && el.querySelectorAll('.page-title-3d__layer--back').length > 0;
    })()`, 7000);
  }

  const measureTitle = (selector) => js(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const panel = document.querySelector('.about-panel');
    const pr = panel ? panel.getBoundingClientRect() : null;
    return {
      cls: el.className,
      exists: true,
      enhanced: el.classList.contains('title-3d-enhanced'),
      layers: el.querySelectorAll('.page-title-3d__layer--back').length,
      fontFamily: cs.fontFamily,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      letterSpacing: cs.letterSpacing,
      lineHeight: cs.lineHeight,
      color: cs.color,
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
      inPanel: Boolean(el.closest('.about-panel')),
      panel: pr ? { left: pr.left, right: pr.right, top: pr.top, bottom: pr.bottom, width: pr.width } : null,
      overflow: document.documentElement.scrollWidth - innerWidth,
      enhancedTitles: [...document.querySelectorAll('.title-3d-enhanced')].filter((node) => node.getClientRects().length > 0).length
    };
  })()`);

  async function collect(route, selector) {
    await t.goto(route, 900);
    await waitTitle(selector);
    return measureTitle(selector);
  }

  // ---------- 桌面 1280×900 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });

  const arcade = await collect('arcade', '#arcade-title');
  const tools = await collect('tools', '#tools-title');
  const gallery = await collect('gallery', '#gallery-title');
  const about = await collect('about', '#about-title');
  await t.goto('portals', 900);
  await t.sleep(250);
  const homeL2 = await js(`(() => {
    const el = document.querySelector('#portals-title');
    const cardTitle = document.querySelector('.portal-card__title');
    const cs = getComputedStyle(el);
    const ccs = cardTitle ? getComputedStyle(cardTitle) : null;
    return {
      exists: Boolean(el),
      cls: el?.className || '',
      has3d: Boolean(el?.querySelector('.page-title-3d')),
      enhanced: el?.classList.contains('title-3d-enhanced') || false,
      fontFamily: cs.fontFamily,
      fontSize: parseFloat(cs.fontSize),
      fontWeight: cs.fontWeight,
      letterSpacing: parseFloat(cs.letterSpacing),
      lineHeight: parseFloat(cs.lineHeight),
      card: cardTitle ? {
        fontFamily: ccs.fontFamily,
        fontWeight: ccs.fontWeight,
        has3d: Boolean(cardTitle.querySelector('.page-title-3d')),
        in3d: Boolean(cardTitle.closest('.title-3d-enhanced'))
      } : null
    };
  })()`);

  const aboutL2 = await (async () => {
    await t.goto('about', 900);
    await waitTitle('#about-title');
    return js(`(() => {
      const el = document.querySelector('.about-block__title');
      const cs = getComputedStyle(el);
      return {
        exists: Boolean(el),
        cls: el.className,
        has3d: Boolean(el.querySelector('.page-title-3d')),
        enhanced: el.classList.contains('title-3d-enhanced') || false,
        fontFamily: cs.fontFamily,
        fontSize: parseFloat(cs.fontSize),
        fontWeight: cs.fontWeight,
        letterSpacing: parseFloat(cs.letterSpacing),
        lineHeight: parseFloat(cs.lineHeight)
      };
    })()`);
  })();

  const aboutStructure = await js(`(() => {
    const header = document.querySelector('.about-header');
    const title = document.querySelector('#about-title');
    const panel = document.querySelector('.about-panel');
    const copy = panel?.querySelector('.about-copy');
    const eyebrow = copy?.querySelector(':scope > .eyebrow');
    const cardTitle = copy?.querySelector(':scope > .about-panel__title');
    const lede = copy?.querySelector(':scope > .about-lede');
    return {
      header: Boolean(header),
      titleInHeader: Boolean(header && title && header.contains(title)),
      eyebrowInHeader: Boolean(header && header.querySelector('.eyebrow')),
      eyebrowInPanel: Boolean(eyebrow),
      cardTitleInPanel: Boolean(cardTitle),
      cardTitleText: cardTitle?.textContent.trim() || '',
      cardTitleAccent: cardTitle?.querySelector('span')?.textContent.trim() || '',
      eyebrowBeforeCardTitle: Boolean(eyebrow && cardTitle && eyebrow.nextElementSibling === cardTitle),
      cardTitleBeforeLede: Boolean(cardTitle && lede && cardTitle.nextElementSibling === lede),
      titleInPanel: Boolean(panel && panel.contains(title)),
      titleBeforePanel: Boolean(title && panel && (title.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING)),
      hasLede: Boolean(lede),
      hasFacts: Boolean(panel && panel.querySelector('.about-facts')),
      hasNow: Boolean(panel && panel.querySelector('.about-now')),
      hasChips: Boolean(panel && panel.querySelector('.about-chips'))
    };
  })()`);

  const aboutCardTitle = await js(`(() => {
    const el = document.querySelector('.about-panel__title');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const span = el.querySelector('span');
    const scs = span ? getComputedStyle(span) : null;
    return {
      exists: true,
      cls: el.className,
      fontFamily: cs.fontFamily,
      fontSize: parseFloat(cs.fontSize),
      fontWeight: cs.fontWeight,
      letterSpacing: parseFloat(cs.letterSpacing),
      lineHeight: parseFloat(cs.lineHeight),
      has3d: Boolean(el.querySelector('.page-title-3d')),
      enhanced: el.classList.contains('title-3d-enhanced') || false,
      accentText: span?.textContent.trim() || '',
      accentGradient: Boolean(scs && scs.backgroundImage.includes('linear-gradient')),
      accentClip: scs ? (scs.backgroundClip || scs.webkitBackgroundClip) : ''
    };
  })()`);

  check('桌面：四个路由的页面主标题都是 .view-title 且只有一个 3D 标题',
    [arcade, tools, gallery, about].every((item) => item && item.enhanced && item.cls.includes('view-title') && item.enhancedTitles === 1 && item.layers >= 7),
    JSON.stringify({ arcade: arcade && { cls: arcade.cls, layers: arcade.layers, n: arcade.enhancedTitles }, tools: tools && { cls: tools.cls, layers: tools.layers, n: tools.enhancedTitles }, gallery: gallery && { cls: gallery.cls, layers: gallery.layers, n: gallery.enhancedTitles }, about: about && { cls: about.cls, layers: about.layers, n: about.enhancedTitles } }));

  const sameDesktop = ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight']
    .every((key) => arcade[key] === gallery[key] && tools[key] === gallery[key] && about[key] === gallery[key]);
  check('桌面：关于页主标题与游戏大厅 / 工具箱 / 立绘馆字号、字体、字重、字距、行高完全一致',
    sameDesktop && parseFloat(about.fontSize) > 90,
    JSON.stringify({ arcade: { s: arcade.fontSize, w: arcade.fontWeight, f: arcade.fontFamily }, gallery: { s: gallery.fontSize, w: gallery.fontWeight, f: gallery.fontFamily }, about: { s: about.fontSize, w: about.fontWeight, f: about.fontFamily, ls: about.letterSpacing, lh: about.lineHeight } }));

  check('桌面：关于页标题在卡片外；IDENTITY_FILE 眉题与「基地档案」小标题留在卡片内且位于正文前，卡片内容完整',
    aboutStructure.header && aboutStructure.titleInHeader && !aboutStructure.eyebrowInHeader && aboutStructure.eyebrowInPanel && aboutStructure.cardTitleInPanel && aboutStructure.cardTitleText === '基地档案' && aboutStructure.cardTitleAccent === '档案' && aboutStructure.eyebrowBeforeCardTitle && aboutStructure.cardTitleBeforeLede && !aboutStructure.titleInPanel && aboutStructure.titleBeforePanel && aboutStructure.hasLede && aboutStructure.hasFacts && aboutStructure.hasNow && aboutStructure.hasChips
    && about.inPanel === false && about.top < about.panel.top,
    JSON.stringify({ aboutStructure, about: { inPanel: about.inPanel, top: about.top, panelTop: about.panel?.top } }));

  check('桌面：关于页标题与 README 卡片左对齐，无横向溢出',
    Math.abs(about.left - about.panel.left) <= 1 && about.panel.width > 1000 && about.overflow <= 1,
    JSON.stringify({ titleLeft: about.left, panelLeft: about.panel?.left, panelWidth: about.panel?.width, overflow: about.overflow }));

  const l2RatioOk = (item) => Math.abs(item.lineHeight / item.fontSize - 1.15) < 0.01 && Math.abs(item.letterSpacing / item.fontSize + 0.045) < 0.004;
  check('L2：区块标题统一为 2D sans 760，主 / 子两档字号与字距 / 行高比例一致',
    homeL2.exists && aboutL2.exists && !homeL2.has3d && !aboutL2.has3d && !homeL2.enhanced && !aboutL2.enhanced
    && homeL2.fontWeight === '760' && aboutL2.fontWeight === '760'
    && homeL2.fontFamily === aboutL2.fontFamily
    && l2RatioOk(homeL2) && l2RatioOk(aboutL2)
    && homeL2.fontSize > aboutL2.fontSize,
    JSON.stringify({ homeL2, aboutL2 }));

  check('L2 卡片小标题：「基地档案」为 2D sans 760、字号小于「基地终端」，强调词使用主题渐变',
    aboutCardTitle && !aboutCardTitle.has3d && !aboutCardTitle.enhanced
    && aboutCardTitle.fontWeight === '760'
    && aboutCardTitle.fontFamily === aboutL2.fontFamily
    && aboutCardTitle.fontSize < aboutL2.fontSize
    && Math.abs(aboutCardTitle.lineHeight / aboutCardTitle.fontSize - 1.2) < 0.01
    && aboutCardTitle.accentText === '档案' && aboutCardTitle.accentGradient && aboutCardTitle.accentClip === 'text',
    JSON.stringify({ aboutCardTitle, aboutBlockFontSize: aboutL2.fontSize }));

  check('L3：入口卡片标题保持 2D、sans 730，不使用 3D',
    homeL2.card && homeL2.card.fontWeight === '730' && !homeL2.card.has3d && !homeL2.card.in3d && homeL2.card.fontFamily.startsWith('"Avenir Next"'),
    JSON.stringify(homeL2.card));

  check('桌面：关于页与首页无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));

  // ---------- 手机 390×844 ----------
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  const mobAbout = await collect('about', '#about-title');
  const mobGallery = await collect('gallery', '#gallery-title');
  check('手机 390：关于页主标题与立绘馆字号、字重一致，保留 3D，标题与卡片左对齐且无横向溢出',
    mobAbout && mobGallery && mobAbout.fontSize === mobGallery.fontSize && mobAbout.fontWeight === mobGallery.fontWeight
    && mobAbout.fontFamily === mobGallery.fontFamily && mobAbout.enhanced && mobAbout.layers > 0
    && !mobAbout.inPanel && Math.abs(mobAbout.left - mobAbout.panel.left) <= 1
    && mobAbout.overflow <= 1 && mobGallery.overflow <= 1,
    JSON.stringify({ mobAbout: mobAbout && { size: mobAbout.fontSize, weight: mobAbout.fontWeight, layers: mobAbout.layers, left: mobAbout.left, panelLeft: mobAbout.panel?.left, overflow: mobAbout.overflow }, mobGallery: mobGallery && { size: mobGallery.fontSize, weight: mobGallery.fontWeight, overflow: mobGallery.overflow } }));

  // ---------- 矮视口 844×390 ----------
  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  const landAbout = await collect('about', '#about-title');
  const landGallery = await collect('gallery', '#gallery-title');
  check('矮视口 844×390：关于页与立绘馆标题同为紧凑档且一致，无横向溢出',
    landAbout && landGallery && landAbout.fontSize === landGallery.fontSize && landAbout.fontWeight === landGallery.fontWeight
    && landAbout.enhanced && landAbout.layers > 0 && landAbout.overflow <= 1 && landGallery.overflow <= 1,
    JSON.stringify({ landAbout: landAbout && { size: landAbout.fontSize, layers: landAbout.layers, overflow: landAbout.overflow }, landGallery: landGallery && { size: landGallery.fontSize, overflow: landGallery.overflow } }));

  // ---------- 窄屏 320×568 ----------
  await t.setViewport(320, 568, { mobile: true, touch: true, dpr: 2 });
  const narrowAbout = await collect('about', '#about-title');
  check('窄屏 320：关于页标题仍完整可见、3D 保留、与卡片左对齐且无横向溢出',
    narrowAbout && narrowAbout.enhanced && narrowAbout.layers > 0
    && narrowAbout.left >= 0 && narrowAbout.right <= 320 + 1
    && Math.abs(narrowAbout.left - narrowAbout.panel.left) <= 1 && narrowAbout.overflow <= 1,
    JSON.stringify({ narrowAbout: narrowAbout && { left: narrowAbout.left, right: narrowAbout.right, panelLeft: narrowAbout.panel?.left, layers: narrowAbout.layers, overflow: narrowAbout.overflow } }));

  check('手机 / 矮视口 / 窄屏：全流程无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);
