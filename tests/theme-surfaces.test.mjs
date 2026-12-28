/**
 * 五套外观主题（赛博青 / 霓虹紫 / 薄荷绿 / 琥珀橙 / 赛博粉）回归：
 * 页面底色、环境光、导航玻璃、主按钮与 3D 标题随主题变化；WebGL 流动背景
 * 的着色器 uniform 随 appearancechange 实时更新；立绘馆页面 chrome 跟主题走，
 * 但角色卡 / 属性按钮保留元素色；模块入口卡固定识别色；高对比与减弱动效。
 * 运行：node tests/theme-surfaces.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'theme-surfaces' });
let code = 1;

try {
  const { js, sleep, waitFor, check } = t;

  const THEMES = {
    cyan: {
      bg: 'rgb(4, 10, 19)',
      ambient: ['55, 120, 255', '126, 95, 255', '100, 231, 255'],
      nav: 'rgba(7, 13, 25, 0.58)',
      cyanHex: '#64e7ff', cyanRgb: '100, 231, 255', blueHex: '#6c8dff', blueHexRgb: '108, 141, 255',
      flowA: '100, 231, 255',
      flow: [[100, 231, 255], [96, 146, 255], [168, 124, 255]],
      titleNear: 'rgb(120, 110, 246)'
    },
    violet: {
      bg: 'rgb(10, 6, 23)',
      ambient: ['140, 92, 255', '255, 85, 190', '176, 140, 255'],
      nav: 'rgba(15, 9, 32, 0.62)',
      cyanHex: '#b08cff', cyanRgb: '176, 140, 255', blueHex: '#ff72cd', blueHexRgb: '255, 114, 205',
      flowA: '176, 140, 255',
      flow: [[176, 140, 255], [255, 108, 205], [118, 97, 255]],
      titleNear: 'rgb(150, 102, 232)'
    },
    mint: {
      bg: 'rgb(3, 16, 18)',
      ambient: ['38, 190, 180', '60, 135, 255', '116, 255, 208'],
      nav: 'rgba(6, 20, 22, 0.62)',
      cyanHex: '#74ffd0', cyanRgb: '116, 255, 208', blueHex: '#5fd8ff', blueHexRgb: '95, 216, 255',
      flowA: '116, 255, 208',
      flow: [[116, 255, 208], [84, 214, 255], [72, 150, 220]],
      titleNear: 'rgb(52, 148, 152)'
    },
    amber: {
      bg: 'rgb(16, 11, 6)',
      ambient: ['255, 150, 80', '255, 95, 105', '255, 190, 115'],
      nav: 'rgba(25, 16, 9, 0.64)',
      cyanHex: '#ffbe73', cyanRgb: '255, 190, 115', blueHex: '#ff8f6b', blueHexRgb: '255, 143, 107',
      flowA: '255, 190, 115',
      flow: [[255, 190, 115], [255, 126, 90], [255, 86, 120]],
      titleNear: 'rgb(156, 100, 62)'
    },
    pink: {
      bg: 'rgb(18, 7, 18)',
      ambient: ['255, 90, 190', '170, 90, 255', '255, 145, 220'],
      nav: 'rgba(28, 10, 27, 0.62)',
      cyanHex: '#ff7ad9', cyanRgb: '255, 122, 217', blueHex: '#ff5a9f', blueHexRgb: '255, 90, 159',
      flowA: '255, 122, 217',
      flow: [[255, 122, 217], [255, 82, 155], [170, 105, 255]],
      titleNear: 'rgb(198, 86, 160)'
    }
  };
  const THEME_ORDER = ['cyan', 'violet', 'mint', 'amber', 'pink'];
  const ELEMENT_HEX = {
    火: '#e4a17d', 水: '#80b9df', 土: '#a7bc81', 光: '#dfc777', 暗: '#b69edb', 虚: '#adb5c4'
  };

  // 在文档加载前挂上 WebGL uniform3fv 探针，验证流动背景色确实随主题切换。
  await t.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const proto = window.WebGLRenderingContext && WebGLRenderingContext.prototype;
      if (!proto || !proto.uniform3fv) return;
      const original = proto.uniform3fv;
      proto.uniform3fv = function (location, value) {
        try {
          if (value && value.length === 3) {
            window.__flowUniformLog = window.__flowUniformLog || [];
            window.__flowUniformLog.push(Array.from(value, (n) => Number(n)));
            if (window.__flowUniformLog.length > 9) window.__flowUniformLog.shift();
          }
        } catch (error) {}
        return original.call(this, location, value);
      };
    })();`
  });

  // 无头环境只在评估时推进帧；主动把 CSS 过渡快进到终态，读取最终计算样式。
  async function finishCssTransitions() {
    await js(`(() => {
      document.documentElement.getBoundingClientRect();
      document.getAnimations().forEach((animation) => {
        try { animation.finish(); } catch (error) {}
      });
      return true;
    })()`);
  }

  async function applyTheme(theme) {
    await js(`(() => {
      const root = document.documentElement;
      root.dataset.accent = ${JSON.stringify(theme)};
      try {
        const saved = JSON.parse(localStorage.getItem('geekbase.appearance.v1') || '{}');
        saved.accent = ${JSON.stringify(theme)};
        localStorage.setItem('geekbase.appearance.v1', JSON.stringify(saved));
      } catch (error) {}
      window.dispatchEvent(new CustomEvent('appearancechange', { detail: { accent: ${JSON.stringify(theme)} } }));
      return true;
    })()`);
    await finishCssTransitions();
    await sleep(360); // 让 WebGL 流动背景至少再绘一帧
  }

  function near(actual, expected, tolerance = 1.5) {
    return Math.abs(actual - expected) <= tolerance;
  }

  /* ======================================================================
     首页：真实外观设置入口 + 五套主题大面/控件/标题/流动着色器
     ====================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 1500);
  await waitFor(`Boolean(document.querySelector('.hero-title__scene'))`, 7000);
  await waitFor(`Boolean(document.querySelector('.site-flow.is-live'))`, 5000);
  await sleep(500);

  // 真实界面切换一次主题并写入本地存储
  await js(`document.querySelector('.appearance-trigger').click(); true`);
  await finishCssTransitions();
  await sleep(120);
  await js(`document.querySelector('[data-accent-option="violet"]').click(); true`);
  await finishCssTransitions();
  await sleep(180);
  const viaDialog = await js(`(() => {
    const saved = JSON.parse(localStorage.getItem('geekbase.appearance.v1') || '{}');
    return {
      dataset: document.documentElement.dataset.accent,
      saved: saved.accent,
      dialogOpen: document.getElementById('appearance-dialog')?.open === true,
      checked: document.querySelector('[data-accent-option="violet"]')?.getAttribute('aria-checked')
    };
  })()`);
  await js(`document.querySelector('[data-appearance-close]').click(); true`);
  await finishCssTransitions();
  await sleep(120);
  check('外观设置面板切换霓虹紫后写入 dataset 与 localStorage',
    viaDialog.dataset === 'violet'
    && viaDialog.saved === 'violet'
    && viaDialog.dialogOpen
    && viaDialog.checked === 'true',
    JSON.stringify(viaDialog));

  const home = {};
  for (const theme of THEME_ORDER) {
    await applyTheme(theme);
    const data = await js(`(() => {
      const root = document.documentElement;
      const rootStyle = getComputedStyle(root);
      const bodyStyle = getComputedStyle(document.body);
      const backdrop = getComputedStyle(document.querySelector('.site-backdrop'));
      const grid = getComputedStyle(document.querySelector('.site-grid'));
      const orb1 = getComputedStyle(document.querySelector('.site-orb--one'));
      const orb2 = getComputedStyle(document.querySelector('.site-orb--two'));
      const orb3 = getComputedStyle(document.querySelector('.site-orb--three'));
      const nav = getComputedStyle(document.querySelector('.nav-shell'));
      const indicator = getComputedStyle(document.querySelector('.nav-indicator'));
      const primary = getComputedStyle(document.querySelector('.btn--primary'));
      const eyebrow = getComputedStyle(document.querySelector('.eyebrow--accent'));
      const accentBacks = [...document.querySelectorAll('.hero-title__word--accent .hero-title__layer--back')];
      const arcade = document.querySelector('.portal-card--arcade');
      const gallery = document.querySelector('.portal-card--gallery');
      return {
        tokens: {
          cyan: rootStyle.getPropertyValue('--cyan').trim(),
          cyanRgb: rootStyle.getPropertyValue('--cyan-rgb').trim(),
          blue: rootStyle.getPropertyValue('--blue').trim(),
          bg: rootStyle.getPropertyValue('--theme-bg').trim(),
          ambient1: rootStyle.getPropertyValue('--theme-ambient-1-rgb').trim(),
          ambient2: rootStyle.getPropertyValue('--theme-ambient-2-rgb').trim(),
          ambient3: rootStyle.getPropertyValue('--theme-ambient-3-rgb').trim(),
          flowA: rootStyle.getPropertyValue('--theme-flow-a-rgb').trim()
        },
        htmlBg: rootStyle.backgroundColor,
        bodyBg: bodyStyle.backgroundColor,
        backdrop: backdrop.backgroundImage,
        grid: grid.backgroundImage,
        orb1: orb1.backgroundImage,
        orb2: orb2.backgroundImage,
        orb3: orb3.backgroundImage,
        navBg: nav.backgroundColor,
        navBorder: nav.borderColor,
        indicatorBg: indicator.backgroundImage,
        indicatorShadow: indicator.boxShadow,
        primaryBg: primary.backgroundImage,
        eyebrowColor: eyebrow.color,
        titleBack: accentBacks[0]?.style.getPropertyValue('--back-color') || '',
        titleBackCount: accentBacks.length,
        portalArcade: getComputedStyle(arcade).getPropertyValue('--accent').trim(),
        portalGallery: getComputedStyle(gallery).getPropertyValue('--accent').trim(),
        flowUniforms: (window.__flowUniformLog || []).slice(-3)
      };
    })()`);
    home[theme] = data;
  }

  const themeChecks = THEME_ORDER.map((theme) => {
    const d = home[theme];
    const e = THEMES[theme];
    const flowOk = d.flowUniforms.length === 3
      && d.flowUniforms.every((vec, i) => vec.length === 3
        && vec.every((value, j) => near(value * 255, e.flow[i][j], 1.5)));
    return {
      theme,
      tokens: d.tokens.cyan === e.cyanHex
        && d.tokens.cyanRgb === e.cyanRgb
        && d.tokens.blue === e.blueHex
        && d.tokens.ambient1 === e.ambient[0]
        && d.tokens.ambient2 === e.ambient[1]
        && d.tokens.ambient3 === e.ambient[2]
        && d.tokens.flowA === e.flowA,
      pageBg: d.htmlBg === e.bg && d.bodyBg === e.bg,
      backdrop: d.backdrop.includes(e.ambient[0])
        && d.backdrop.includes(e.ambient[1])
        && d.backdrop.includes(e.ambient[2]),
      gridAndOrbs: d.grid.includes(e.ambient[2])
        && d.orb1.includes(e.ambient[0])
        && d.orb2.includes(e.ambient[1])
        && d.orb3.includes(e.ambient[2]),
      nav: d.navBg === e.nav
        && d.navBorder.includes(e.cyanRgb)
        && d.indicatorBg.includes(e.cyanRgb)
        && d.indicatorBg.includes(e.blueHexRgb)
        && d.indicatorShadow.includes(e.cyanRgb),
      primary: d.primaryBg.includes('linear-gradient')
        && d.eyebrowColor === `rgb(${e.cyanRgb})`,
      title3d: d.titleBackCount > 0 && d.titleBack === e.titleNear,
      fixedCards: d.portalArcade === '#64e7ff' && d.portalGallery === '#74ffd0',
      flowUniforms: flowOk,
      detail: {
        bg: d.bodyBg, nav: d.navBg, primary: d.primaryBg, titleBack: d.titleBack,
        flow: d.flowUniforms
      }
    };
  });

  for (const item of themeChecks) {
    check(`${item.theme}：主题变量 / 底色 / 环境光 / 导航 / 主按钮 / 3D 标题 / 流动背景全部同步`,
      item.tokens && item.pageBg && item.backdrop && item.gridAndOrbs
      && item.nav && item.primary && item.title3d && item.fixedCards && item.flowUniforms,
      JSON.stringify(item));
  }

  const distinct = (key) => new Set(THEME_ORDER.map((theme) => {
    const d = home[theme];
    if (key === 'detail') return JSON.stringify(themeChecks.find((x) => x.theme === theme).detail);
    return d[key];
  })).size;
  check('五套主题的底色、导航、主按钮、标题与着色器颜色两两不同（5 套全区分）',
    distinct('bodyBg') === 5
    && distinct('navBg') === 5
    && distinct('primaryBg') === 5
    && distinct('titleBack') === 5
    && distinct('detail') === 5,
    JSON.stringify({ bg: distinct('bodyBg'), nav: distinct('navBg'), btn: distinct('primaryBg'), title: distinct('titleBack'), detail: distinct('detail') }));

  check('模块入口卡固定识别色，不随主题变色（游戏大厅青 / 立绘馆薄荷绿）',
    THEME_ORDER.every((theme) => home[theme].portalArcade === '#64e7ff' && home[theme].portalGallery === '#74ffd0'),
    JSON.stringify(THEME_ORDER.map((theme) => [theme, home[theme].portalArcade, home[theme].portalGallery])));

  /* ======================================================================
     立绘馆：页面 chrome 跟主题走，角色卡 / 属性按钮保持元素色
     ====================================================================== */
  await applyTheme('cyan');
  await t.goto('gallery', 1100);
  await waitFor(`Boolean(document.querySelector('.mod-gallery-root')) && document.querySelectorAll('.mod-gallery-card').length > 0`, 9000);
  await js(`(() => { const d = document.querySelector('.mod-gallery-filters'); if (d && !d.open) d.querySelector('.mod-gallery-filter-head')?.click(); window.scrollTo(0, 0); return true; })()`);
  await sleep(650);

  const readGallery = () => js(`(() => {
    const root = document.querySelector('.mod-gallery-root');
    const btnData = {};
    document.querySelectorAll('.mod-gallery-el-btn[data-element]').forEach((btn) => {
      btnData[btn.dataset.element] = getComputedStyle(btn).getPropertyValue('--el').trim();
    });
    const cardEls = [...document.querySelectorAll('.mod-gallery-card[data-element]')].slice(0, 12).map((card) => ({
      element: card.dataset.element,
      el: getComputedStyle(card).getPropertyValue('--el').trim()
    }));
    const backs = [...document.querySelectorAll('.page-title-3d__layer--back')];
    const accentBack = backs.find((layer) => layer.closest('.page-title-3d__segment--accent'));
    return {
      rootAccent: getComputedStyle(root).getPropertyValue('--mod-gallery-accent').trim(),
      filtersBorder: getComputedStyle(document.querySelector('.mod-gallery-filters')).borderTopColor,
      fireColor: getComputedStyle(document.querySelector('.mod-gallery-el-btn[data-element="火"]')).color,
      allColor: getComputedStyle(document.querySelector('.mod-gallery-el-btn[data-element="all"]')).color,
      btnEls: btnData,
      cardEls,
      titleBackColor: accentBack ? accentBack.style.getPropertyValue('--back-color') : '',
      titleBackCount: backs.length
    };
  })()`);

  await js(`document.querySelector('.mod-gallery-el-btn[data-element="火"]').click(); true`);
  await finishCssTransitions();
  await sleep(160);
  const fireActive = await js(`(() => {
    const btn = document.querySelector('.mod-gallery-el-btn[data-element="火"]');
    const s = getComputedStyle(btn);
    return { pressed: btn.getAttribute('aria-pressed'), color: s.color, border: s.borderTopColor, el: s.getPropertyValue('--el').trim() };
  })()`);
  const galleryCyan = await readGallery();
  await js(`document.querySelector('.mod-gallery-el-btn[data-element="all"]').click(); true`);
  await finishCssTransitions();
  await sleep(160);

  await applyTheme('pink');
  const galleryPink = await readGallery();
  await js(`document.querySelector('.mod-gallery-el-btn[data-element="火"]').click(); true`);
  await finishCssTransitions();
  await sleep(160);
  const fireActivePink = await js(`(() => {
    const btn = document.querySelector('.mod-gallery-el-btn[data-element="火"]');
    const s = getComputedStyle(btn);
    return { color: s.color, border: s.borderTopColor, el: s.getPropertyValue('--el').trim() };
  })()`);

  check('立绘馆页面 chrome 跟随主题（根强调色 / 筛选面板边框 / 3D 标题）',
    galleryCyan.rootAccent === '#64e7ff'
    && galleryPink.rootAccent === '#ff7ad9'
    && galleryCyan.filtersBorder !== galleryPink.filtersBorder
    && galleryPink.filtersBorder.includes('255, 122, 217')
    && galleryCyan.titleBackColor === 'rgb(120, 110, 246)'
    && galleryPink.titleBackColor === 'rgb(198, 86, 160)',
    JSON.stringify({ galleryCyan, galleryPink }));

  check('立绘馆角色卡与六个属性按钮始终保留元素色（不受主题影响）',
    Object.entries(ELEMENT_HEX).every(([key, hex]) => galleryCyan.btnEls[key] === hex && galleryPink.btnEls[key] === hex)
    && galleryCyan.cardEls.length > 0
    && galleryCyan.cardEls.every((item) => ELEMENT_HEX[item.element] === item.el)
    && galleryPink.cardEls.length > 0
    && galleryPink.cardEls.every((item) => ELEMENT_HEX[item.element] === item.el)
    && fireActive.pressed === 'true'
    && fireActive.el === '#e4a17d'
    && fireActive.color === 'rgb(228, 161, 125)'
    && fireActivePink.el === '#e4a17d'
    && fireActivePink.color === 'rgb(228, 161, 125)'
    && galleryPink.btnEls.all === '#ff7ad9',
    JSON.stringify({ cyan: galleryCyan.btnEls, pink: galleryPink.btnEls, fireActive, fireActivePink }));

  // 主题切换后打开共享下拉：面板强调色跟随站点主题（不再是固定薄荷绿）
  await js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await finishCssTransitions();
  await sleep(220);
  const pinkSelect = await js(`(() => {
    const trigger = document.querySelector('.mod-gallery-select__wrap .ui-select__trigger[aria-expanded="true"]');
    const panel = document.getElementById('mod-gallery-stars-panel');
    return {
      mode: panel.dataset.mode,
      accent: panel.style.getPropertyValue('--ui-select-accent').trim(),
      accentRgb: panel.style.getPropertyValue('--ui-select-accent-rgb').trim(),
      triggerColor: trigger ? getComputedStyle(trigger).borderTopColor : ''
    };
  })()`);
  await js(`document.querySelector('#mod-gallery-stars-panel .ui-select__close').click(); true`);
  await finishCssTransitions();
  await sleep(120);
  check('共享下拉跟随站点主题：赛博粉下触发器与面板强调色为 #ff7ad9',
    pinkSelect.mode === 'menu'
    && pinkSelect.accent === '#ff7ad9'
    && pinkSelect.accentRgb === '255, 122, 217'
    && pinkSelect.triggerColor.includes('255, 122, 217'),
    JSON.stringify(pinkSelect));

  /* ======================================================================
     390 手机：主题生效、下拉为底部面板且无横向溢出
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true, dpr: 2 });
  await t.goto('gallery', 1100);
  await waitFor(`Boolean(document.querySelector('.mod-gallery-root')) && document.querySelectorAll('.mod-gallery-card').length > 0`, 9000);
  await applyTheme('violet');
  await js(`(() => { const d = document.querySelector('.mod-gallery-filters'); if (d && !d.open) d.querySelector('.mod-gallery-filter-head')?.click(); return true; })()`);
  await sleep(420);
  const mobileLayout = await js(`(() => ({
    scrollW: document.documentElement.scrollWidth,
    vw: innerWidth,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    navBg: getComputedStyle(document.querySelector('.nav-shell')).backgroundColor,
    rootAccent: getComputedStyle(document.querySelector('.mod-gallery-root')).getPropertyValue('--mod-gallery-accent').trim()
  }))()`);
  await js(`document.getElementById('mod-gallery-stars-trigger').click(); true`);
  await finishCssTransitions();
  await sleep(220);
  const mobileSheet = await js(`(() => {
    const panel = document.getElementById('mod-gallery-stars-panel');
    const rect = panel.getBoundingClientRect();
    return {
      mode: panel.dataset.mode,
      accent: panel.style.getPropertyValue('--ui-select-accent').trim(),
      left: +rect.left.toFixed(1), right: +rect.right.toFixed(1),
      bottom: +rect.bottom.toFixed(1), vh: innerHeight
    };
  })()`);
  await js(`document.querySelector('#mod-gallery-stars-panel .ui-select__close').click(); true`);
  await finishCssTransitions();
  await sleep(120);
  check('390 手机端：霓虹紫背景 / 导航 / 立绘馆强调色生效且无横向溢出',
    mobileLayout.scrollW <= 391
    && mobileLayout.bodyBg === 'rgb(10, 6, 23)'
    && mobileLayout.navBg === 'rgba(15, 9, 32, 0.62)'
    && mobileLayout.rootAccent === '#b08cff'
    && mobileSheet.mode === 'sheet'
    && mobileSheet.accent === '#b08cff'
    && mobileSheet.left >= -0.5 && mobileSheet.right <= 390.5 && mobileSheet.bottom <= mobileSheet.vh + 0.5,
    JSON.stringify({ mobileLayout, mobileSheet }));

  /* ======================================================================
     高对比与减弱动效
     ====================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 1200);
  await waitFor(`Boolean(document.querySelector('.hero-title__scene'))`, 7000);
  await applyTheme('pink');
  await js(`document.documentElement.dataset.contrast = 'high'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await finishCssTransitions();
  await sleep(160);
  const hc = await js(`(() => {
    const rootStyle = getComputedStyle(document.documentElement);
    const bodyStyle = getComputedStyle(document.body);
    const backdrop = getComputedStyle(document.querySelector('.site-backdrop'));
    const primary = getComputedStyle(document.querySelector('.btn--primary'));
    const flow = getComputedStyle(document.querySelector('.site-flow'));
    const grid = getComputedStyle(document.querySelector('.site-grid'));
    const canvas = document.querySelector('.site-flow');
    return {
      htmlBg: rootStyle.backgroundColor,
      bodyBg: bodyStyle.backgroundColor,
      backdropImage: backdrop.backgroundImage,
      flowDisplay: flow.display,
      gridDisplay: grid.display,
      flowState: canvas ? canvas.dataset.flowState : '',
      primaryBg: primary.backgroundColor,
      primaryImage: primary.backgroundImage,
      cyan: rootStyle.getPropertyValue('--cyan').trim(),
      text: rootStyle.getPropertyValue('--text').trim(),
      line: rootStyle.getPropertyValue('--line').trim()
    };
  })()`);
  await js(`delete document.documentElement.dataset.contrast; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  check('静态渐变背景：保留主题强调色与文字 / 卡片配色，只把流动背景换成低饱和主题渐变壁纸',
    hc.htmlBg === 'rgb(18, 7, 18)'
    && hc.bodyBg === 'rgb(18, 7, 18)'
    && hc.backdropImage.includes('radial-gradient')
    && hc.backdropImage.includes('rgba(134, 92, 120, 0.82)')
    && hc.backdropImage.includes('rgba(108, 92, 134, 0.72)')
    && hc.backdropImage.includes('linear-gradient')
    && hc.backdropImage.includes('rgb(34, 11, 32)')
    && hc.flowDisplay === 'none'
    && hc.gridDisplay === 'none'
    && hc.flowState === 'paused'
    && hc.cyan === '#ff7ad9'
    && hc.text === '#eef6ff'
    && hc.line === 'rgba(154, 199, 255, 0.12)'
    && hc.primaryBg === 'rgba(0, 0, 0, 0)'
    && hc.primaryImage.includes('linear-gradient(118deg, rgb(255, 230, 250)'),
    JSON.stringify(hc));

  await t.setReducedMotion(true);
  await sleep(120);
  await applyTheme('amber');
  const rm = await js(`(() => {
    const rootStyle = getComputedStyle(document.documentElement);
    const canvas = document.querySelector('.site-flow');
    const backdrop = getComputedStyle(document.querySelector('.site-backdrop'));
    return {
      contrast: document.documentElement.dataset.contrast,
      cyan: rootStyle.getPropertyValue('--cyan').trim(),
      atomBg: rootStyle.getPropertyValue('--theme-ambient-1-rgb').trim(),
      flowState: canvas ? canvas.dataset.flowState : '',
      bodyBg: getComputedStyle(document.body).backgroundColor,
      backdropImage: backdrop.backgroundImage
    };
  })()`);
  await t.setReducedMotion(false);
  await sleep(700);
  const resumed = await js(`({
    contrast: document.documentElement.dataset.contrast,
    state: document.querySelector('.site-flow')?.dataset.flowState || '',
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches
  })`);
  check('减弱动效：默认进入静态渐变背景并暂停流动背景，关闭后恢复流动背景',
    rm.contrast === 'high'
    && rm.cyan === '#ffbe73'
    && rm.atomBg === '255, 150, 80'
    && rm.bodyBg === 'rgb(16, 11, 6)'
    && rm.backdropImage.includes('radial-gradient')
    && rm.flowState === 'paused'
    && resumed.contrast === 'normal'
    && resumed.state === 'running'
    && resumed.reduced === false,
    JSON.stringify({ rm, resumed }));

  check('主题切换全程无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);
