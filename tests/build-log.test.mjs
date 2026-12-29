/**
 * 建造日志回归：
 * - 每条正文压缩为 1–2 句短摘要（≤70 字）；
 * - 默认只展示最近 8 条，其余折叠，按钮可展开 / 收起；
 * - 手机 390、静态渐变背景与减弱动效下按钮可用且无横向溢出。
 * 运行：node tests/build-log.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'build-log' });
let code = 1;

try {
  const { js, check, waitFor, sleep } = t;

  async function openAbout() {
    await t.goto('about', 550);
    await waitFor(`Boolean(document.querySelector('#build-log-list')) && Boolean(document.querySelector('#build-log-more'))`, 9000, 90);
    await sleep(120);
  }

  const readState = () => js(`(() => {
    const list = document.querySelector('#build-log-list');
    const button = document.querySelector('#build-log-more');
    const items = [...list.querySelectorAll('.build-log__item')];
    const paragraphs = items.map((item) => item.querySelector('.build-log__body p')?.textContent.trim() || '');
    const visible = items.filter((item) => !item.hidden && item.getClientRects().length > 0);
    const cs = getComputedStyle(button);
    return {
      total: items.length,
      visible: visible.length,
      hidden: items.filter((item) => item.hidden).length,
      maxChars: Math.max(...paragraphs.map((text) => [...text].length)),
      emptyCount: paragraphs.filter((text) => !text).length,
      buttonText: button.textContent.trim(),
      expanded: button.getAttribute('aria-expanded'),
      controls: button.getAttribute('aria-controls'),
      buttonHidden: button.hidden,
      buttonHeight: button.getBoundingClientRect().height,
      buttonColor: cs.color,
      buttonBg: cs.backgroundColor,
      buttonShadow: cs.boxShadow,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);

  // ---------- 桌面 1280×900 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await openAbout();
  const initial = await readState();
  check(
    '建造日志共 44 条，正文全部为不超过 70 字的短摘要',
    initial.total === 44 && initial.emptyCount === 0 && initial.maxChars <= 70,
    JSON.stringify(initial)
  );
  check(
    '默认只展示最近 8 条，折叠 36 条且按钮文案与 ARIA 正确',
    initial.visible === 8
      && initial.hidden === 36
      && initial.buttonVisible !== false
      && initial.buttonText === '展开更早的 36 条'
      && initial.expanded === 'false'
      && initial.controls === 'build-log-list'
      && initial.buttonHidden === false,
    JSON.stringify(initial)
  );

  await js(`document.querySelector('#build-log-more').click(); true`);
  await sleep(160);
  const expanded = await readState();
  check(
    '点击「展开更早的 36 条」后显示全部 44 条，按钮切换为「收起早期日志」',
    expanded.visible === 44
      && expanded.hidden === 0
      && expanded.buttonText === '收起早期日志'
      && expanded.expanded === 'true',
    JSON.stringify(expanded)
  );

  await js(`document.querySelector('#build-log-more').click(); true`);
  await sleep(160);
  const collapsed = await readState();
  check(
    '再次点击「收起早期日志」后恢复只展示 8 条',
    collapsed.visible === 8
      && collapsed.hidden === 36
      && collapsed.buttonText === '展开更早的 36 条'
      && collapsed.expanded === 'false',
    JSON.stringify(collapsed)
  );

  await js(`document.documentElement.dataset.contrast = 'high'; true`);
  await sleep(320);
  const hc = await readState();
  check(
    '静态渐变背景下建造日志按钮配色保持普通模式原样',
    hc.buttonBg === collapsed.buttonBg && hc.buttonShadow === collapsed.buttonShadow && hc.buttonColor === collapsed.buttonColor,
    JSON.stringify({ normal: { bg: collapsed.buttonBg, shadow: collapsed.buttonShadow, color: collapsed.buttonColor }, hc: { bg: hc.buttonBg, shadow: hc.buttonShadow, color: hc.buttonColor } })
  );
  await js(`delete document.documentElement.dataset.contrast; true`);

  // ---------- 手机 390×844 ----------
  await t.setViewport(390, 844, { mobile: true, dpr: 2 });
  await openAbout();
  const mobile = await readState();
  check(
    '390 手机端默认折叠、按钮触控高度 44px 且无横向溢出',
    mobile.visible === 8
      && mobile.hidden === 36
      && mobile.buttonHeight >= 44
      && mobile.overflow <= 0,
    JSON.stringify(mobile)
  );

  await js(`document.querySelector('#build-log-more').click(); true`);
  await sleep(160);
  const mobileExpanded = await readState();
  check(
    '390 手机端展开全部日志后无横向溢出',
    mobileExpanded.visible === 44 && mobileExpanded.overflow <= 0,
    JSON.stringify({ visible: mobileExpanded.visible, overflow: mobileExpanded.overflow })
  );

  // ---------- 减弱动效 ----------
  await t.setReducedMotion(true);
  await sleep(80);
  const reduced = await js(`(() => {
    const button = document.querySelector('#build-log-more');
    return { transitionDuration: getComputedStyle(button).transitionDuration };
  })()`);
  check(
    '减弱动效下按钮过渡关闭',
    reduced.transitionDuration.split(',').every((value) => parseFloat(value) <= 0.0001),
    JSON.stringify(reduced)
  );

  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error('TEST ERROR', error);
  code = 1;
} finally {
  await t.close();
}
process.exit(code);
