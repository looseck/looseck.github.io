/**
 * 静态渐变背景回归：
 * 1. 系统 prefers-reduced-motion 且用户未手动选择时默认开启静态背景；
 * 2. 开启后只关闭流动背景层并切换低饱和主题渐变壁纸，文字、卡片、毛玻璃和装饰动画保持不变；
 * 3. 用户手动开关始终优先，可关闭系统默认效果，也能跨重载与系统动效变化保持；
 * 4. 主题色实时驱动页面壁纸与弹窗预览条，开关文案与持久化字段正确；
 * 5. 关于页阅读排版保持原样。
 * 运行：node tests/static-reading.test.mjs --chrome <path>
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'static-reading' });
let code = 1;

try {
  const { js, sleep, waitFor, check } = t;

  async function openDialog() {
    const open = await js(`(() => {
      const d = document.querySelector('#appearance-dialog');
      if (d?.open) return true;
      document.querySelector('.appearance-trigger')?.click();
      return Boolean(d?.open);
    })()`);
    await sleep(300);
    return open;
  }

  async function closeDialog() {
    await js(`document.querySelector('[data-appearance-close]')?.click(); true`);
    await sleep(160);
  }

  async function readSaved() {
    return js(`(() => {
      try { return JSON.parse(localStorage.getItem('geekbase.appearance.v1') || 'null'); }
      catch (error) { return null; }
    })()`);
  }

  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.setReducedMotion(false);
  await t.goto('portals', 650);
  await waitFor(`Boolean(document.querySelector('.site-flow')) && Boolean(document.querySelector('.appearance-trigger'))`, 8000);
  await sleep(420);

  // ---------- 0. 普通模式下采样：开启静态背景前后，非背景样式应完全一致 ----------
  const normalSnapshot = await js(`(() => {
    const root = getComputedStyle(document.documentElement);
    const nav = document.querySelector('.nav-shell');
    const card = document.querySelector('.portal-card, .module-card');
    const lead = document.querySelector('.hero__lead, .section-note');
    const ticker = document.querySelector('.ticker__track');
    const dot = document.querySelector('.nav-status__dot');
    return {
      text: root.getPropertyValue('--text').trim(),
      panel: root.getPropertyValue('--panel').trim(),
      line: root.getPropertyValue('--line').trim(),
      navBg: nav ? getComputedStyle(nav).backgroundColor : '',
      navBorder: nav ? getComputedStyle(nav).borderColor : '',
      navBlur: nav ? getComputedStyle(nav).backdropFilter : '',
      cardBg: card ? getComputedStyle(card).backgroundColor : '',
      cardImage: card ? getComputedStyle(card).backgroundImage : '',
      cardBorder: card ? getComputedStyle(card).borderColor : '',
      cardShadow: card ? getComputedStyle(card).boxShadow : '',
      leadColor: lead ? getComputedStyle(lead).color : '',
      tickerAnim: ticker ? getComputedStyle(ticker).animationName : '',
      dotAnim: dot ? getComputedStyle(dot, '::after').animationName : ''
    };
  })()`);

  // 普通动效下手动开启静态背景：除背景层外的采样应与普通模式完全一致
  await openDialog();
  await js(`document.querySelector('[data-contrast-toggle]').click(); true`);
  await sleep(180);
  const staticSnapshot = await js(`(() => {
    const root = getComputedStyle(document.documentElement);
    const nav = document.querySelector('.nav-shell');
    const card = document.querySelector('.portal-card, .module-card');
    const lead = document.querySelector('.hero__lead, .section-note');
    const ticker = document.querySelector('.ticker__track');
    const dot = document.querySelector('.nav-status__dot');
    return {
      text: root.getPropertyValue('--text').trim(),
      panel: root.getPropertyValue('--panel').trim(),
      line: root.getPropertyValue('--line').trim(),
      navBg: nav ? getComputedStyle(nav).backgroundColor : '',
      navBorder: nav ? getComputedStyle(nav).borderColor : '',
      navBlur: nav ? getComputedStyle(nav).backdropFilter : '',
      cardBg: card ? getComputedStyle(card).backgroundColor : '',
      cardImage: card ? getComputedStyle(card).backgroundImage : '',
      cardBorder: card ? getComputedStyle(card).borderColor : '',
      cardShadow: card ? getComputedStyle(card).boxShadow : '',
      leadColor: lead ? getComputedStyle(lead).color : '',
      tickerAnim: ticker ? getComputedStyle(ticker).animationName : '',
      dotAnim: dot ? getComputedStyle(dot, '::after').animationName : ''
    };
  })()`);
  check('只改背景：静态背景不改变文字色 / 面板变量 / 导航与卡片玻璃质感 / 毛玻璃',
    JSON.stringify(staticSnapshot) === JSON.stringify(normalSnapshot),
    JSON.stringify({ normalSnapshot, staticSnapshot }));
  check('装饰动画保留：滚动文字与状态点动画在静态背景下照常播放',
    staticSnapshot.tickerAnim !== 'none' && staticSnapshot.dotAnim !== 'none',
    JSON.stringify({ tickerAnim: staticSnapshot.tickerAnim, dotAnim: staticSnapshot.dotAnim }));
  await closeDialog();
  await js(`localStorage.removeItem('geekbase.appearance.v1'); true`);

  // ---------- 1. 系统减弱动效默认进入静态渐变背景 ----------
  await t.setReducedMotion(true);
  await js(`localStorage.removeItem('geekbase.appearance.v1'); true`);
  await t.goto('portals', 650);
  await waitFor(`document.documentElement.dataset.contrast === 'high' && Boolean(document.querySelector('.ticker__track'))`, 8000);
  await sleep(300);
  const systemDefault = await js(`(() => {
    const root = getComputedStyle(document.documentElement);
    const backdrop = getComputedStyle(document.querySelector('.site-backdrop'));
    const canvas = document.querySelector('.site-flow');
    const grid = document.querySelector('.site-grid');
    const orb = document.querySelector('.site-orb');
    const scan = getComputedStyle(document.body, '::after');
    return {
      contrast: document.documentElement.dataset.contrast,
      saved: localStorage.getItem('geekbase.appearance.v1'),
      flowState: canvas?.dataset.flowState || '',
      flowDisplay: getComputedStyle(canvas).display,
      gridDisplay: grid ? getComputedStyle(grid).display : 'missing',
      orbDisplay: orb ? getComputedStyle(orb).display : 'missing',
      scanDisplay: scan.display,
      backdropImage: backdrop.backgroundImage,
      htmlBg: root.backgroundColor
    };
  })()`);
  check('减弱动效默认：无手动选择时自动开启静态渐变背景，隐藏流动背景并显示低饱和主题渐变壁纸',
    systemDefault.contrast === 'high'
    && systemDefault.saved === null
    && systemDefault.flowState === 'paused'
    && systemDefault.flowDisplay === 'none'
    && systemDefault.gridDisplay === 'none'
    && systemDefault.orbDisplay === 'none'
    && systemDefault.scanDisplay === 'none'
    && systemDefault.backdropImage.includes('radial-gradient')
    && systemDefault.backdropImage.includes('linear-gradient')
    && systemDefault.backdropImage.includes('62, 128, 132')
    && systemDefault.htmlBg === 'rgb(4, 10, 19)',
    JSON.stringify(systemDefault));

  await openDialog();
  const defaultDialog = await js(`(() => {
    const d = document.querySelector('#appearance-dialog');
    const toggle = d.querySelector('[data-contrast-toggle]');
    const reset = d.querySelector('[data-appearance-reset]');
    const preview = d.querySelector('.appearance-wallpaper-preview');
    const swatch = d.querySelector('.appearance-wallpaper-preview__swatch');
    return {
      checked: toggle.getAttribute('aria-checked'),
      label: toggle.getAttribute('aria-label'),
      title: d.querySelector('.appearance-toggle-row h3')?.textContent.trim(),
      desc: d.querySelector('.appearance-toggle-row p')?.textContent.trim(),
      previewName: d.querySelector('[data-wallpaper-preview-name]')?.textContent.trim(),
      previewBg: swatch ? getComputedStyle(swatch).backgroundImage : '',
      previewBox: preview ? [preview.getBoundingClientRect().width, preview.getBoundingClientRect().height] : null,
      resetDisabled: reset.disabled
    };
  })()`);
  check('弹窗文案与预览条：静态渐变背景命名 / 只改背景说明 / 预览条结构与新壁纸一致，系统默认时恢复默认按钮禁用',
    defaultDialog.checked === 'true'
    && defaultDialog.label === '静态渐变背景'
    && defaultDialog.title === '静态渐变背景'
    && defaultDialog.desc === '关闭流动背景，改用当前主题的柔和静态渐变壁纸。'
    && defaultDialog.previewName === '赛博青 · 静态渐变'
    && defaultDialog.previewBg.includes('radial-gradient')
    && defaultDialog.previewBg.includes('linear-gradient')
    && defaultDialog.previewBg.includes('62, 128, 132')
    && defaultDialog.previewBox[0] > 200 && defaultDialog.previewBox[1] > 70
    && defaultDialog.resetDisabled === true,
    JSON.stringify(defaultDialog));

  // ---------- 3. 手动选择优先：减弱动效下关闭后跨重载保持 ----------
  await js(`document.querySelector('[data-contrast-toggle]').click(); true`);
  await sleep(140);
  const manualOff = await js(`(() => ({
    contrast: document.documentElement.dataset.contrast,
    status: document.querySelector('[data-appearance-status]')?.textContent.trim(),
    checked: document.querySelector('[data-contrast-toggle]')?.getAttribute('aria-checked'),
    resetDisabled: document.querySelector('[data-appearance-reset]')?.disabled,
    saved: JSON.parse(localStorage.getItem('geekbase.appearance.v1') || '{}')
  }))()`);
  check('手动关闭：立即退出静态背景，写入 contrastOverride 并提示已关闭静态渐变背景',
    manualOff.contrast === 'normal'
    && manualOff.status === '已关闭静态渐变背景。'
    && manualOff.checked === 'false'
    && manualOff.resetDisabled === false
    && manualOff.saved.contrast === 'normal'
    && manualOff.saved.contrastOverride === true,
    JSON.stringify(manualOff));

  await closeDialog();
  await t.goto('portals', 650);
  await waitFor(`document.readyState === 'complete'`, 8000);
  await sleep(300);
  const manualReload = await js(`({
    contrast: document.documentElement.dataset.contrast,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    flowState: document.querySelector('.site-flow')?.dataset.flowState || ''
  })`);
  check('手动选择优先：重载后即使系统仍要求减弱动效，也保持用户关闭的普通背景（减弱动效仍暂停流动）',
    manualReload.contrast === 'normal'
    && manualReload.reduced === true
    && manualReload.flowState === 'paused',
    JSON.stringify(manualReload));

  await t.setReducedMotion(false);
  await sleep(420);
  const resumedNormal = await js(`({
    contrast: document.documentElement.dataset.contrast,
    flowState: document.querySelector('.site-flow')?.dataset.flowState || ''
  })`);
  check('系统动效恢复后：普通背景下流动背景重新运行，手动关闭偏好不被覆盖',
    resumedNormal.contrast === 'normal'
    && resumedNormal.flowState === 'running',
    JSON.stringify(resumedNormal));

  // ---------- 4. 手动开启静态背景跨系统动效变化保持 ----------
  await openDialog();
  await js(`document.querySelector('[data-contrast-toggle]').click(); true`);
  await sleep(140);
  const manualOn = await js(`(() => ({
    contrast: document.documentElement.dataset.contrast,
    status: document.querySelector('[data-appearance-status]')?.textContent.trim(),
    flowState: document.querySelector('.site-flow')?.dataset.flowState || '',
    saved: JSON.parse(localStorage.getItem('geekbase.appearance.v1') || '{}')
  }))()`);
  check('手动开启：立即进入静态渐变背景，流动背景暂停并提示已开启',
    manualOn.contrast === 'high'
    && manualOn.status === '已开启静态渐变背景。'
    && manualOn.flowState === 'paused'
    && manualOn.saved.contrast === 'high'
    && manualOn.saved.contrastOverride === true,
    JSON.stringify(manualOn));
  await closeDialog();
  await t.setReducedMotion(true);
  await sleep(180);
  const keptHigh = await js(`document.documentElement.dataset.contrast`);
  await t.setReducedMotion(false);
  await sleep(180);
  const keptAfter = await js(`document.documentElement.dataset.contrast`);
  check('手动开启的静态背景在系统动效切换前后保持不变',
    keptHigh === 'high' && keptAfter === 'high',
    JSON.stringify({ keptHigh, keptAfter }));

  // ---------- 5. 主题色实时驱动壁纸与预览条 ----------
  await openDialog();
  await js(`document.querySelector('[data-accent-option="pink"]').click(); true`);
  await sleep(120);
  const previewPink = await js(`(() => {
    const swatch = document.querySelector('.appearance-wallpaper-preview__swatch');
    return {
      name: document.querySelector('[data-wallpaper-preview-name]')?.textContent.trim(),
      bg: getComputedStyle(swatch).backgroundImage,
      pageBg: getComputedStyle(document.querySelector('.site-backdrop')).backgroundImage
    };
  })()`);
  check('预览条与页面壁纸随主题色实时更新：切到赛博粉后同步换色',
    previewPink.name === '赛博粉 · 静态渐变'
    && previewPink.bg.includes('134, 92, 120')
    && previewPink.bg.includes('rgb(34, 11, 32)')
    && previewPink.pageBg.includes('134, 92, 120')
    && !previewPink.pageBg.includes('62, 128, 132'),
    JSON.stringify(previewPink));

  await js(`document.querySelector('[data-appearance-reset]').click(); true`);
  await sleep(160);
  const reset = await js(`(() => {
    const saved = JSON.parse(localStorage.getItem('geekbase.appearance.v1') || '{}');
    return {
      accent: document.documentElement.dataset.accent,
      contrast: document.documentElement.dataset.contrast,
      savedContrast: saved.contrast,
      override: saved.contrastOverride,
      resetDisabled: document.querySelector('[data-appearance-reset]')?.disabled,
      status: document.querySelector('[data-appearance-status]')?.textContent.trim(),
      previewName: document.querySelector('[data-wallpaper-preview-name]')?.textContent.trim()
    };
  })()`);
  check('恢复默认：主题 / 字号 / 静态背景复位并清除手动覆盖标记',
    reset.accent === 'cyan'
    && reset.contrast === 'normal'
    && reset.savedContrast === 'normal'
    && reset.override === false
    && reset.resetDisabled === true
    && reset.status === '已恢复默认外观。'
    && reset.previewName === '赛博青 · 静态渐变',
    JSON.stringify(reset));
  await closeDialog();

  // ---------- 6. 兼容旧版仅存 contrast:"high" 的偏好 ----------
  await js(`localStorage.setItem('geekbase.appearance.v1', JSON.stringify({ accent: 'cyan', reading: 'std', contrast: 'high' })); true`);
  await t.goto('portals', 650);
  await waitFor(`document.readyState === 'complete'`, 8000);
  await sleep(220);
  const legacy = await js(`({
    contrast: document.documentElement.dataset.contrast,
    saved: JSON.parse(localStorage.getItem('geekbase.appearance.v1') || '{}')
  })`);
  check('旧版保存的 contrast:"high" 继续生效并视为用户显式选择',
    legacy.contrast === 'high' && legacy.saved.contrast === 'high',
    JSON.stringify(legacy));

  // ---------- 7. 关于页长文排版保持普通模式原样 ----------
  await t.goto('about', 650);
  await waitFor(`Boolean(document.querySelector('.about-copy > p.about-lede')) && Boolean(document.querySelector('.build-log__body p'))`, 8000);
  await sleep(160);
  const readStatic = await js(`(() => {
    const p = document.querySelector('.about-copy > p.about-lede');
    const log = document.querySelector('.build-log__body p');
    const cs = getComputedStyle(p);
    const lcs = getComputedStyle(log);
    return {
      contrast: document.documentElement.dataset.contrast,
      lineHeight: cs.lineHeight,
      maxWidth: cs.maxWidth,
      color: cs.color,
      logLineHeight: lcs.lineHeight
    };
  })()`);
  await js(`document.documentElement.dataset.contrast = 'normal'; true`);
  await sleep(100);
  const readNormal = await js(`(() => {
    const p = document.querySelector('.about-copy > p.about-lede');
    const log = document.querySelector('.build-log__body p');
    const cs = getComputedStyle(p);
    const lcs = getComputedStyle(log);
    return {
      lineHeight: cs.lineHeight,
      maxWidth: cs.maxWidth,
      color: cs.color,
      logLineHeight: lcs.lineHeight
    };
  })()`);
  check('阅读排版不变：关于页正文行高 / 宽度 / 文字色与建造日志行高和普通模式一致',
    readStatic.contrast === 'high'
    && readStatic.lineHeight === readNormal.lineHeight
    && readStatic.maxWidth === readNormal.maxWidth
    && readStatic.color === readNormal.color
    && readStatic.logLineHeight === readNormal.logLineHeight,
    JSON.stringify({ readStatic, readNormal }));

  check('静态渐变背景全流程无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));

  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = 1;
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);