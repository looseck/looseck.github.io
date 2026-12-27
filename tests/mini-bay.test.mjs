/**
 * 小工具舱（#tool/mini-bay）回归：
 * 1. 工具箱第三张卡片「小工具舱」封面、标题与入口路由；
 * 2. 单页卡片模式：文本净化器直接在卡片内挂载可用，无三级详情链接；
 * 3. 五条规则（不可见字符 / 洗链接 / 去乱换行 / 中英加空格 / 隐私打码）、
 *    从原文重算、还原、快捷键、复制反馈、清空、空输入与无规则提示；
 * 4. 仅持久化规则开关、不保存粘贴文本；离开再进入清理且不重复挂载；
 * 5. 桌面 / 390 / 320 / 844×390 布局无溢出、触控目标 ≥44px；
 * 6. 主题切换、高对比纯色与 prefers-reduced-motion。
 * 运行：node tests/mini-bay.test.mjs --chrome <path> [--shots <dir>]
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'mini-bay' });
let code = 1;

const SAMPLE = '看这个视频\u200B https://www.bilibili.com/video/BV1xx411c7mD?vd_source=abc&spm_id_from=333.1007&p=2&t=12.5 。\r\n这是一段被硬换行\r\n拆开的文字，包含AI和2026年数据。\r\n\r\n联系 13812345678，邮箱 test@example.com';
// textarea.value 会把 CRLF 规范化为 LF，测试对比以浏览器里的真实值为准。
const SAMPLE_LF = SAMPLE.replace(/\r\n/g, '\n');

try {
  const { js, sleep, waitFor, check } = t;

  async function openBay() {
    await t.goto('tool/mini-bay', 480);
    const ready = await waitFor(
      `document.querySelector('[data-mini-tool="text-cleaner"]')?.dataset.state === 'ready'
        && Boolean(document.querySelector('.mod-tc-root'))`,
      8000
    );
    if (!ready) throw new Error('小工具舱或文本净化器未就绪');
    await sleep(320);
  }

  async function setText(value) {
    return js(`(() => {
      const input = document.querySelector('[data-tc-input]');
      if (!input) return false;
      input.value = ${JSON.stringify(value)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
  }

  const readCleaner = () => js(`(() => {
    const root = document.querySelector('.mod-tc-root');
    if (!root) return null;
    const input = root.querySelector('[data-tc-input]');
    const status = root.querySelector('[data-tc-status]');
    const copy = root.querySelector('[data-tc-copy]');
    const clear = root.querySelector('[data-tc-clear]');
    const restore = root.querySelector('[data-tc-restore]');
    const chips = {};
    root.querySelectorAll('[data-tc-rule]').forEach((chip) => {
      chips[chip.dataset.tcRule] = chip.getAttribute('aria-pressed');
    });
    const storageDump = JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((key) => [key, localStorage.getItem(key)])));
    return {
      text: input?.value ?? null,
      count: root.querySelector('[data-tc-count]')?.textContent || '',
      status: root.querySelector('[data-tc-status-text]')?.textContent || '',
      tone: status?.dataset.tone || '',
      copyDisabled: Boolean(copy?.disabled),
      copyLabel: copy?.getAttribute('aria-label') || '',
      copied: copy?.dataset.copied || '',
      clearDisabled: Boolean(clear?.disabled),
      restoreDisabled: Boolean(restore?.disabled),
      chips,
      storageDump
    };
  })()`);

  // ---------- 1. 工具箱入口卡片 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tools', 600);
  await waitFor(`document.querySelectorAll('#tool-list .module-card').length === 3`, 6000);
  const listCard = await js(`(() => {
    const cards = [...document.querySelectorAll('#tool-list .module-card')];
    const card = cards.find((item) => item.querySelector('a[href="#tool/mini-bay"]'));
    if (!card) return { found: false, count: cards.length };
    const link = card.querySelector('a[href="#tool/mini-bay"]');
    const img = card.querySelector('.module-card__img');
    const rect = card.getBoundingClientRect();
    return {
      found: true,
      count: cards.length,
      title: card.querySelector('.module-card__title')?.textContent || '',
      href: link?.getAttribute('href') || '',
      accent: card.style.getPropertyValue('--accent').trim(),
      index: card.querySelector('.module-card__index')?.textContent || '',
      cover: img?.getAttribute('src') || '',
      coverLoaded: Boolean(img && img.complete && img.naturalWidth > 0),
      top: rect.top
    };
  })()`);
  if (listCard.found && !listCard.coverLoaded) {
    await js(`document.querySelector('a[href="#tool/mini-bay"]')?.scrollIntoView({ block: 'center' }); true`);
    await sleep(450);
    listCard.coverLoaded = await js(`(() => {
      const img = document.querySelector('a[href="#tool/mini-bay"] .module-card__img');
      return Boolean(img && img.complete && img.naturalWidth > 0);
    })()`);
  }
  check('工具箱第三张卡片：小工具舱标题、绿色识别色、SVG 封面加载且路由为 #tool/mini-bay',
    listCard.found
    && listCard.count === 3
    && listCard.title === '小工具舱'
    && listCard.href === '#tool/mini-bay'
    && listCard.accent === '#74ffd0'
    && listCard.index === 'TOOL_03'
    && listCard.cover === 'assets/covers/mini-bay.svg'
    && listCard.coverLoaded,
    JSON.stringify(listCard));

  // ---------- 2. 单页卡片模式与接入 ----------
  await openBay();
  const shell = await js(`(() => {
    const root = document.querySelector('#tool-view-root');
    const title = root.querySelector('#tool-detail-title');
    const card = root.querySelector('[data-mini-tool="text-cleaner"]');
    const body = card?.querySelector('.mod-mini-card__body');
    const styleLinks = [...document.querySelectorAll('link[data-mini-tool-style]')];
    return {
      hash: location.hash,
      title: title?.getAttribute('aria-label') || title?.textContent?.trim() || '',
      back: root.querySelector('.view-back')?.getAttribute('href') || '',
      status: root.querySelector('.detail-status')?.textContent?.trim() || '',
      tags: [...root.querySelectorAll('.detail-tag')].map((item) => item.textContent),
      cardCount: root.querySelectorAll('.mod-mini-card').length,
      cardState: card?.dataset.state || '',
      cardInsideMount: Boolean(card && card.closest('[data-module-mount]')),
      directToolInsideCard: Boolean(card && body && body.querySelector('.mod-tc-root')),
      thirdLevelLinks: root.querySelectorAll('.mod-mini-card a[href^="#tool/"]').length,
      styleLoaded: styleLinks.length === 1
        && styleLinks[0].href.endsWith('/modules/tools/mini-bay/text-cleaner.css')
        && styleLinks[0].dataset.loaded === '1'
        && Boolean(styleLinks[0].sheet),
      hasHubCss: Boolean([...document.styleSheets].find((sheet) => sheet.href && sheet.href.endsWith('/modules/tools/mini-bay.css'))),
      inputVisible: Boolean(root.querySelector('[data-tc-input]')) && root.querySelector('[data-tc-input]').getBoundingClientRect().height > 100
    };
  })()`);
  check('小工具舱路由：标题 / 返回 / 标签正确，卡片直接内嵌挂载文本净化器且无三级详情链接',
    shell.hash === '#tool/mini-bay'
    && shell.title === '小工具舱'
    && shell.back === '#tools'
    && shell.status === '可用'
    && shell.tags.includes('小工具合集')
    && shell.tags.includes('文本净化')
    && shell.tags.includes('本地处理')
    && shell.cardCount === 1
    && shell.cardState === 'ready'
    && shell.cardInsideMount
    && shell.directToolInsideCard
    && shell.thirdLevelLinks === 0
    && shell.styleLoaded
    && shell.hasHubCss
    && shell.inputVisible,
    JSON.stringify(shell));

  const initial = await readCleaner();
  check('默认状态：去不可见字符 / 洗链接 / 去乱换行开启，中英空格 / 隐私打码关闭，空输入按钮禁用',
    initial.text === ''
    && initial.count === '0 字'
    && initial.status === '等待输入'
    && initial.copyDisabled
    && initial.clearDisabled
    && initial.restoreDisabled
    && initial.chips.invisible === 'true'
    && initial.chips.links === 'true'
    && initial.chips.linebreaks === 'true'
    && initial.chips.cjkSpace === 'false'
    && initial.chips.privacy === 'false',
    JSON.stringify(initial));

  const ruleUi = await js(`(() => {
    const group = document.querySelector('.mod-tc-rules');
    const chips = [...document.querySelectorAll('[data-tc-rule]')];
    const chip = document.querySelector('[data-tc-rule="invisible"]');
    const icon = chip?.querySelector('.mod-tc-chip__icon svg');
    const primary = document.querySelector('[data-tc-run]');
    const ghost = document.querySelector('[data-tc-restore]');
    const cs = getComputedStyle(chip);
    const ps = getComputedStyle(primary);
    const gs = getComputedStyle(ghost);
    const chipWidths = chips.map((item) => item.getBoundingClientRect().width);
    const chipRect = chip.getBoundingClientRect();
    const primaryRect = primary.getBoundingClientRect();
    const ghostRect = ghost.getBoundingClientRect();
    return {
      labelNodes: document.querySelectorAll('.mod-tc-rules__label').length,
      labelText: group?.textContent?.includes('净化规则') ?? true,
      ariaLabel: group?.getAttribute('aria-label') || '',
      chipCount: chips.length,
      iconCount: chips.filter((item) => item.querySelector('.mod-tc-chip__icon svg')).length,
      labels: chips.map((item) => item.textContent.trim()),
      chipWidths,
      chipWidthSpread: Math.max(...chipWidths) - Math.min(...chipWidths),
      dotCount: document.querySelectorAll('.mod-tc-chip__dot').length,
      chipRadius: cs.borderTopLeftRadius,
      primaryRadius: ps.borderTopLeftRadius,
      ghostRadius: gs.borderTopLeftRadius,
      chipHeight: chipRect.height,
      primaryHeight: primaryRect.height,
      ghostHeight: ghostRect.height,
      chipWidth: chipRect.width,
      primaryWidth: primaryRect.width,
      ghostWidth: ghostRect.width,
      iconSize: icon ? Math.round(icon.getBoundingClientRect().width) : 0,
      primaryColor: ps.color,
      primaryBgImage: ps.backgroundImage,
      primaryBorderColor: ps.borderTopColor
    };
  })()`);
  check('七个按钮外观完全一致：五条规则与一键净化 / 还原原文等宽、同高 44px、8px 圆角，规则为图标 + 文字，主按钮柔和深底浅字',
    ruleUi.labelNodes === 0
    && ruleUi.labelText === false
    && ruleUi.ariaLabel === '净化规则'
    && ruleUi.chipCount === 5
    && ruleUi.iconCount === 5
    && ruleUi.dotCount === 0
    && ruleUi.chipRadius === '8px'
    && ruleUi.primaryRadius === '8px'
    && ruleUi.ghostRadius === '8px'
    && ruleUi.chipWidthSpread <= 0.6
    && Math.abs(ruleUi.chipHeight - 44) <= 0.6
    && Math.abs(ruleUi.primaryHeight - ruleUi.chipHeight) <= 0.6
    && Math.abs(ruleUi.ghostHeight - ruleUi.chipHeight) <= 0.6
    && Math.abs(ruleUi.ghostWidth - ruleUi.chipWidth) <= 0.6
    && Math.abs(ruleUi.primaryWidth - ruleUi.chipWidth) <= 0.6
    && ruleUi.chipWidth >= 140 && ruleUi.chipWidth <= 155
    && ruleUi.iconSize >= 14 && ruleUi.iconSize <= 16
    && ruleUi.labels.join('|') === '去隐藏字符|洗净链接|去乱换行|中英加空格|隐私打码'
    && ruleUi.primaryColor === 'rgb(185, 255, 232)'
    && ruleUi.primaryBgImage.includes('rgba(116, 255, 208, 0.18)')
    && ruleUi.primaryBorderColor === 'rgba(116, 255, 208, 0.42)',
    JSON.stringify(ruleUi));

  // ---------- 3. 默认规则净化 ----------
  await setText(SAMPLE);
  const typed = await readCleaner();
  check('输入后：字数 / 行数更新，复制与清空可用，还原仍禁用',
    typed.text === SAMPLE_LF
    && typed.count.startsWith(`${Array.from(SAMPLE_LF).length} 字`)
    && typed.count.endsWith(`${SAMPLE_LF.split('\n').length} 行`)
    && !typed.copyDisabled
    && !typed.clearDisabled
    && typed.restoreDisabled
    && typed.status === '可净化',
    JSON.stringify({ count: typed.count, status: typed.status, statusTone: typed.tone }));

  await js(`document.querySelector('[data-tc-run]').click(); true`);
  const cleanedDefault = await readCleaner();
  const expectedDefault = '看这个视频 https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=12.5 。这是一段被硬换行拆开的文字，包含AI和2026年数据。\n\n联系 13812345678，邮箱 test@example.com';
  check('默认净化：清掉零宽字符与两个 B 站追踪参数、合并两处乱换行、保留有意义参数 / 空行 / 原文隐私，状态汇总准确',
    cleanedDefault.text === expectedDefault
    && cleanedDefault.status.startsWith('已净化 · 清理 1 个不可见字符 · 去掉 2 个追踪参数（vd_source、spm_id_from） · 合并 2 处乱换行')
    && cleanedDefault.tone === 'ok'
    && !cleanedDefault.restoreDisabled,
    JSON.stringify({ text: cleanedDefault.text, status: cleanedDefault.status, expected: expectedDefault }));

  // 复制反馈
  await js(`Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => { window.__copiedText = text; } }
  }); true`);
  await js(`document.querySelector('[data-tc-copy]').click(); true`);
  const copiedOk = await waitFor(`window.__copiedText === ${JSON.stringify(expectedDefault)}`, 3000);
  await sleep(80);
  const copied = await readCleaner();
  check('复制：写入剪贴板当前净化结果，按钮切换为已复制反馈，状态临时提示',
    copiedOk
    && copied.copied === 'true'
    && copied.copyLabel === '已复制'
    && copied.status === '已复制到剪贴板',
    JSON.stringify({ copiedOk, copied: { copied: copied.copied, label: copied.copyLabel, status: copied.status } }));
  await sleep(1750);
  const copyReset = await readCleaner();
  check('复制反馈约 1.6 秒后复原，原净化汇总状态恢复',
    copyReset.copied === 'false'
    && copyReset.copyLabel === '复制结果'
    && copyReset.status === cleanedDefault.status,
    JSON.stringify({ copied: copyReset.copied, label: copyReset.copyLabel, status: copyReset.status }));

  // ---------- 4. 规则开关：从原文重算、还原原文 ----------
  await js(`document.querySelector('[data-tc-rule="cjkSpace"]').click(); document.querySelector('[data-tc-rule="privacy"]').click(); true`);
  const toggled = await readCleaner();
  check('规则开关：切换后 aria-pressed 与本地偏好同步，已处理状态提示可再次净化',
    toggled.chips.cjkSpace === 'true'
    && toggled.chips.privacy === 'true'
    && toggled.status === '规则已更新 · 可再次净化'
    && toggled.storageDump.includes('mod-text-cleaner-rules-v1')
    && !toggled.storageDump.includes('13812345678')
    && !toggled.storageDump.includes('vd_source')
    && !toggled.storageDump.includes('这是一段'),
    JSON.stringify({ chips: toggled.chips, status: toggled.status, storage: toggled.storageDump }));

  await js(`document.querySelector('[data-tc-run]').click(); true`);
  const cleanedAll = await readCleaner();
  const expectedAll = '看这个视频 https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=12.5 。这是一段被硬换行拆开的文字，包含 AI 和 2026 年数据。\n\n联系 138****5678，邮箱 te***@example.com';
  check('五条规则同时开启：补 4 个中英空格、打码手机号与邮箱，且从原始文本重算而不是二次清洗',
    cleanedAll.text === expectedAll
    && cleanedAll.status.includes('补 4 个中英空格')
    && cleanedAll.status.includes('打码 2 项（手机号 1 · 邮箱 1）')
    && cleanedAll.status.includes('去掉 2 个追踪参数'),
    JSON.stringify({ text: cleanedAll.text, status: cleanedAll.status, expected: expectedAll }));

  await js(`document.querySelector('[data-tc-rule="links"]').click(); document.querySelector('[data-tc-run]').click(); true`);
  const linksOff = await readCleaner();
  check('关闭洗链接后从原文重算：两条追踪参数恢复，其余已开启规则仍生效',
    linksOff.text === '看这个视频 https://www.bilibili.com/video/BV1xx411c7mD?vd_source=abc&spm_id_from=333.1007&p=2&t=12.5 。这是一段被硬换行拆开的文字，包含 AI 和 2026 年数据。\n\n联系 138****5678，邮箱 te***@example.com'
    && !linksOff.status.includes('追踪参数')
    && linksOff.status.includes('合并 2 处乱换行')
    && linksOff.status.includes('打码 2 项'),
    JSON.stringify({ text: linksOff.text, status: linksOff.status }));

  await js(`document.querySelector('[data-tc-rule="links"]').click(); document.querySelector('[data-tc-restore]').click(); true`);
  const restored = await readCleaner();
  check('还原原文：文本逐字符恢复为粘贴时的原文（含零宽字符；textarea 内 CRLF 已规范化为 LF），还原按钮重新禁用',
    restored.text === SAMPLE_LF
    && restored.restoreDisabled
    && !restored.copyDisabled
    && !restored.clearDisabled
    && restored.status === '已还原原文',
    JSON.stringify({ equal: restored.text === SAMPLE_LF, restoreDisabled: restored.restoreDisabled, status: restored.status }));

  // 快捷键 Ctrl+Enter
  await setText('测试AI数据\r\n第二行');
  await js(`(() => {
    const input = document.querySelector('[data-tc-input]');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
    return true;
  })()`);
  const shortcut = await readCleaner();
  check('Ctrl + Enter 快捷键在输入框内直接触发净化',
    shortcut.text === '测试 AI 数据第二行'
    && shortcut.status.startsWith('已净化 · 合并 1 处乱换行 · 补 2 个中英空格')
    && !shortcut.restoreDisabled,
    JSON.stringify({ text: shortcut.text, status: shortcut.status }));

  // 无规则 & 空输入保护
  const allOn = ['invisible', 'links', 'linebreaks', 'cjkSpace', 'privacy'];
  await js(`(() => {
    document.querySelectorAll('[data-tc-rule]').forEach((chip) => {
      if (chip.getAttribute('aria-pressed') === 'true') chip.click();
    });
    return true;
  })()`);
  const beforeNoRule = await readCleaner();
  await js(`document.querySelector('[data-tc-run]').click(); true`);
  const noRule = await readCleaner();
  check('所有规则都关闭时：文本不变并提示至少开启一条规则（warn 状态）',
    noRule.text === beforeNoRule.text
    && noRule.status === '请至少开启一条规则'
    && noRule.tone === 'warn',
    JSON.stringify({ status: noRule.status, tone: noRule.tone, allOn }));

  await js(`(() => {
    ['invisible', 'links', 'linebreaks'].forEach((key) => document.querySelector('[data-tc-rule="' + key + '"]').click());
    document.querySelector('[data-tc-clear]').click();
    document.querySelector('[data-tc-run]').click();
    return true;
  })()`);
  const emptyRun = await readCleaner();
  check('清空后：文本与计数归零、复制 / 清空 / 还原禁用；空输入点净化给出提示',
    emptyRun.text === ''
    && emptyRun.count === '0 字'
    && emptyRun.copyDisabled
    && emptyRun.clearDisabled
    && emptyRun.restoreDisabled
    && emptyRun.status === '先粘贴或输入要清洗的文本'
    && emptyRun.tone === 'warn'
    && emptyRun.chips.invisible === 'true'
    && emptyRun.chips.links === 'true'
    && emptyRun.chips.linebreaks === 'true'
    && emptyRun.chips.cjkSpace === 'false'
    && emptyRun.chips.privacy === 'false',
    JSON.stringify({ status: emptyRun.status, tone: emptyRun.tone, chips: emptyRun.chips }));

  // ---------- 5. 仅规则偏好持久化 & 离开重进清理 ----------
  await setText('临时文本 13812345678');
  await js(`document.querySelector('[data-tc-rule="privacy"]').click(); true`);
  await t.goto('tools', 450);
  await waitFor(`Boolean(document.querySelector('#tool-list .module-card'))`, 5000);
  await openBay();
  const reentered = await readCleaner();
  check('离开再进入：卡片不重复挂载、样式不重复注入；仅规则偏好保留，粘贴文本已清空',
    reentered.text === ''
    && reentered.count === '0 字'
    && reentered.status === '等待输入'
    && reentered.chips.privacy === 'true'
    && reentered.chips.invisible === 'true'
    && reentered.chips.links === 'true'
    && reentered.chips.linebreaks === 'true'
    && reentered.chips.cjkSpace === 'false'
    && await js(`document.querySelectorAll('.mod-mini-card').length === 1
      && document.querySelectorAll('[data-mini-tool="text-cleaner"]').length === 1
      && document.querySelectorAll('link[data-mini-tool-style]').length === 1`)
    && !reentered.storageDump.includes('临时文本')
    && !reentered.storageDump.includes('13812345678'),
    JSON.stringify({ text: reentered.text, status: reentered.status, chips: reentered.chips, storage: reentered.storageDump }));

  // 把规则恢复为默认，方便后续布局截图
  await js(`document.querySelector('[data-tc-rule="privacy"]').click(); true`);

  // ---------- 6. 桌面布局 / 首屏 / 主题 / 高对比 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await openBay();
  const desktop = await js(`(() => {
    const root = document.querySelector('.mod-mini-bay-root');
    const grid = root.querySelector('.mod-mini-bay-grid');
    const card = root.querySelector('.mod-mini-card');
    const tc = root.querySelector('.mod-tc-root');
    const input = tc.querySelector('[data-tc-input]');
    const controls = [...tc.querySelectorAll('button')];
    const cr = card.getBoundingClientRect();
    const gr = grid.getBoundingClientRect();
    const ir = input.getBoundingClientRect();
    const out = controls.filter((button) => {
      const b = button.getBoundingClientRect();
      return b.left < cr.left - 0.5 || b.right > cr.right + 0.5 || b.top < cr.top - 0.5 || b.bottom > cr.bottom + 0.5 || b.width < 1;
    }).map((button) => button.outerHTML.slice(0, 80));
    return {
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length,
      card: { left: cr.left, right: cr.right, top: cr.top, width: cr.width, bottom: cr.bottom },
      grid: { left: gr.left, right: gr.right, width: gr.width },
      input: { left: ir.left, right: ir.right, width: ir.width, height: ir.height },
      outButtons: out,
      overflow: document.documentElement.scrollWidth - innerWidth,
      firstScreenVisible: cr.top >= 0 && cr.top < innerHeight - 100,
      ariaLabel: root.getAttribute('aria-label'),
      title3d: Boolean(document.querySelector('#tool-detail-title .page-title-3d'))
    };
  })()`);
  check('1280 桌面：两列网格中宽卡占满两列、首张卡片首屏可见、所有控件收在卡片内且无横向溢出',
    desktop.columns === 2
    && Math.abs(desktop.card.width - desktop.grid.width) < 2
    && desktop.card.left >= desktop.grid.left - 0.5
    && desktop.card.right <= desktop.grid.right + 0.5
    && desktop.input.left >= desktop.card.left
    && desktop.input.right <= desktop.card.right
    && desktop.input.height >= 150
    && desktop.outButtons.length === 0
    && desktop.overflow <= 1
    && desktop.firstScreenVisible
    && desktop.title3d,
    JSON.stringify(desktop));
  await t.shot('desktop-mini-bay.png');

  // 主题切换：模块卡片保持自己的识别色，不跟随主题色乱变，无溢出
  await js(`document.documentElement.dataset.accent = 'pink'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(180);
  const themePink = await js(`(() => {
    const card = document.querySelector('.mod-mini-card');
    const chip = document.querySelector('[data-tc-rule="links"]');
    const primary = document.querySelector('[data-tc-primary], [data-tc-run]');
    return {
      cardBg: getComputedStyle(card).backgroundColor,
      cardBgImage: getComputedStyle(card).backgroundImage,
      chipBg: getComputedStyle(chip).backgroundColor,
      chipColor: getComputedStyle(chip).color,
      primaryColor: getComputedStyle(primary).color,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`document.documentElement.dataset.accent = 'cyan'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(150);
  check('切换赛博粉主题：卡片仍使用小工具舱自己的绿色识别色，布局不溢出',
    themePink.chipColor === 'rgb(116, 255, 208)'
    && themePink.chipBg.includes('rgba(116, 255, 208')
    && themePink.overflow <= 1,
    JSON.stringify(themePink));

  // 高对比纯色阅读
  await js(`document.documentElement.dataset.contrast = 'high'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(180);
  const highContrast = await js(`(() => {
    const card = document.querySelector('.mod-mini-card');
    const input = document.querySelector('[data-tc-input]');
    const chip = document.querySelector('[data-tc-rule="links"]');
    return {
      cardBg: getComputedStyle(card).backgroundColor,
      cardBgImage: getComputedStyle(card).backgroundImage,
      inputBg: getComputedStyle(input).backgroundColor,
      inputColor: getComputedStyle(input).color,
      chipBg: getComputedStyle(chip).backgroundColor,
      chipColor: getComputedStyle(chip).color,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`delete document.documentElement.dataset.contrast; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(150);
  check('高对比模式：卡片与输入框纯色高对比、开启态规则为实心绿色块、无横向溢出',
    highContrast.cardBg === 'rgb(11, 17, 27)'
    && highContrast.cardBgImage === 'none'
    && highContrast.inputBg === 'rgb(5, 8, 13)'
    && highContrast.inputColor === 'rgb(255, 255, 255)'
    && highContrast.chipBg === 'rgb(116, 255, 208)'
    && highContrast.chipColor === 'rgb(4, 20, 26)'
    && highContrast.overflow <= 1,
    JSON.stringify(highContrast));

  // 减弱动效
  await t.setReducedMotion(true);
  await openBay();
  const reduced = await js(`(() => {
    const card = document.querySelector('.mod-mini-card');
    const chip = document.querySelector('[data-tc-rule="invisible"]');
    const durations = getComputedStyle(chip).transitionDuration.split(',').map((value) => parseFloat(value));
    return {
      animationName: getComputedStyle(card).animationName,
      maxTransition: Math.max(...durations),
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await t.setReducedMotion(false);
  check('prefers-reduced-motion：卡片入场动画关闭、控件过渡降为瞬时',
    reduced.animationName === 'none' && reduced.maxTransition <= 0.01 && reduced.overflow <= 1,
    JSON.stringify(reduced));

  // ---------- 7. 手机 390 / 320 / 矮横屏 ----------
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  const mobile390 = await js(`(() => {
    const root = document.querySelector('.mod-mini-bay-root');
    const card = root.querySelector('.mod-mini-card');
    const tc = root.querySelector('.mod-tc-root');
    const cr = card.getBoundingClientRect();
    const input = tc.querySelector('[data-tc-input]');
    const ir = input.getBoundingClientRect();
    const iconRects = [...tc.querySelectorAll('.mod-tc-icon-btn')].map((b) => b.getBoundingClientRect());
    const chipRects = [...tc.querySelectorAll('[data-tc-rule]')].map((b) => b.getBoundingClientRect());
    const actionRects = [...tc.querySelectorAll('[data-tc-run], [data-tc-restore]')].map((b) => b.getBoundingClientRect());
    const allControls = [...tc.querySelectorAll('button')];
    const outside = allControls.filter((b) => {
      const r = b.getBoundingClientRect();
      return r.left < cr.left - 0.5 || r.right > cr.right + 0.5 || r.top < cr.top - 0.5 || r.bottom > cr.bottom + 0.5;
    }).length;
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      bodyOverflow: document.body.scrollWidth - innerWidth,
      card: { left: cr.left, right: cr.right, width: cr.width, top: cr.top },
      input: { left: ir.left, right: ir.right, width: ir.width, height: ir.height },
      gridColumns: getComputedStyle(root.querySelector('.mod-mini-bay-grid')).gridTemplateColumns.split(' ').filter(Boolean).length,
      iconMin: Math.min(...iconRects.map((r) => Math.min(r.width, r.height))),
      chipMinHeight: Math.min(...chipRects.map((r) => r.height)),
      chipWidthSpread: Math.max(...chipRects.map((r) => r.width)) - Math.min(...chipRects.map((r) => r.width)),
      actionMinHeight: Math.min(...actionRects.map((r) => r.height)),
      actionMaxHeight: Math.max(...actionRects.map((r) => r.height)),
      actionWidthVsChip: Math.max(...actionRects.map((r) => Math.abs(r.width - chipRects[0].width))),
      outside,
      cardStartsOnFirstScreen: cr.top < innerHeight - 120
    };
  })()`);
  check('390 手机：单列布局、卡片与控件不溢出、首屏可见卡片、触控目标均 ≥44px',
    mobile390.overflow <= 1
    && mobile390.bodyOverflow <= 1
    && mobile390.gridColumns === 1
    && mobile390.card.left >= 0
    && mobile390.card.right <= 390.5
    && mobile390.input.left >= mobile390.card.left
    && mobile390.input.right <= mobile390.card.right
    && mobile390.input.height >= 140
    && mobile390.iconMin >= 43.5
    && mobile390.chipMinHeight >= 43.5
    && mobile390.chipWidthSpread <= 0.6
    && mobile390.actionMinHeight >= 43.5
    && Math.abs(mobile390.actionMaxHeight - mobile390.chipMinHeight) <= 0.6
    && mobile390.actionWidthVsChip <= 0.6
    && mobile390.outside === 0
    && mobile390.cardStartsOnFirstScreen,
    JSON.stringify(mobile390));
  await t.shot('mobile-390-mini-bay.png');

  await t.setViewport(320, 720, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  const mobile320 = await js(`(() => {
    const root = document.querySelector('.mod-mini-bay-root');
    const card = root.querySelector('.mod-mini-card');
    const tc = root.querySelector('.mod-tc-root');
    const cr = card.getBoundingClientRect();
    const controls = [...tc.querySelectorAll('button')];
    const outside = controls.filter((b) => {
      const r = b.getBoundingClientRect();
      return r.left < cr.left - 0.5 || r.right > cr.right + 0.5 || r.top < cr.top - 0.5 || r.bottom > cr.bottom + 0.5;
    }).map((b) => b.textContent.trim().slice(0, 12));
    const chipRows = new Set([...tc.querySelectorAll('[data-tc-rule]')].map((b) => Math.round(b.getBoundingClientRect().top))).size;
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      card: { left: cr.left, right: cr.right, width: cr.width },
      inputWidth: tc.querySelector('[data-tc-input]').getBoundingClientRect().width,
      outside,
      chipRows,
      count: tc.querySelector('[data-tc-count]').textContent,
      statusVisible: tc.querySelector('[data-tc-status]').getBoundingClientRect().height > 0
    };
  })()`);
  await t.shot('mobile-320-mini-bay.png');
  check('320 窄屏：规则 chips 自动换行、所有按钮与输入框收在卡片内、无横向溢出',
    mobile320.overflow <= 1
    && mobile320.card.left >= 0
    && mobile320.card.right <= 320.5
    && mobile320.inputWidth <= mobile320.card.width
    && mobile320.outside.length === 0
    && mobile320.chipRows >= 2
    && mobile320.statusVisible,
    JSON.stringify(mobile320));

  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  const landscape = await js(`(() => {
    const card = document.querySelector('.mod-mini-card').getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      cardLeft: card.left,
      cardRight: card.right,
      innerWidth,
      inputWidth: document.querySelector('[data-tc-input]').getBoundingClientRect().width
    };
  })()`);
  check('844×390 矮横屏：卡片与输入框完整收在视口宽度内，无横向溢出',
    landscape.overflow <= 1
    && landscape.cardLeft >= 0
    && landscape.cardRight <= landscape.innerWidth + 0.5
    && landscape.inputWidth <= landscape.cardRight - landscape.cardLeft,
    JSON.stringify(landscape));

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