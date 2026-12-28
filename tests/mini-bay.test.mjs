/**
 * 小工具舱（#tool/mini-bay）回归：
 * 1. 工具箱第三张卡片「小工具舱」封面、标题与入口路由；
 * 2. 单页卡片模式：文本净化器直接在卡片内挂载可用，无三级详情链接；
 * 3. 五条规则（隐藏字符 / 洗净链接 / 整理换行 / 中英空格 / 隐私打码）实时自动生效：
 *    粘贴立即处理、手动输入停手后处理、规则开关从原文重算、全部关闭还原原文；
 * 4. 仅持久化规则开关、不保存粘贴文本；离开再进入清理且不重复挂载；
 * 5. 桌面 / 390 / 320 / 844×390 布局无溢出、触控目标 ≥44px、五列规则托盘；
 * 6. 主题切换、高对比纯色与 prefers-reduced-motion。
 * 运行：node tests/mini-bay.test.mjs --chrome <path> [--shots <dir>]
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'mini-bay' });
let code = 1;

const SAMPLE = '看这个视频\u200B https://www.bilibili.com/video/BV1xx411c7mD?vd_source=abc&spm_id_from=333.1007&p=2&t=12.5 。\r\n这是一段被硬换行\r\n拆开的文字，包含AI和2026年数据。\r\n\r\n联系 13812345678，邮箱 test@example.com';
// textarea.value 会把 CRLF 规范化为 LF，测试对比以浏览器里的真实值为准。
const SAMPLE_LF = SAMPLE.replace(/\r\n/g, '\n');
const DEFAULT_RULES = { invisible: true, links: true, linebreaks: true, cjkSpace: false, privacy: false };
const ALL_KEYS = ['invisible', 'links', 'linebreaks', 'cjkSpace', 'privacy'];

try {
  const { js, sleep, waitFor, check } = t;

  async function openBay() {
    await t.goto('tool/mini-bay', 480);
    const ready = await waitFor(
      `document.querySelector('[data-mini-tool="text-cleaner"]')?.dataset.state === 'ready'
        && document.querySelector('[data-mini-tool="whale-talk"]')?.dataset.state === 'ready'
        && Boolean(document.querySelector('.mod-tc-root'))
        && Boolean(document.querySelector('.mod-wt-root'))`,
      9000
    );
    if (!ready) throw new Error('小工具舱或小工具卡片未就绪');
    await sleep(320);
  }

  async function typeText(value) {
    return js(`(() => {
      const input = document.querySelector('[data-tc-input]');
      if (!input) return false;
      input.value = ${JSON.stringify(value)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
  }

  async function pasteText(value) {
    return js(`(() => {
      const input = document.querySelector('[data-tc-input]');
      if (!input) return false;
      input.value = ${JSON.stringify(value)};
      input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true }));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
  }

  async function setRules(target) {
    const current = (await readCleaner()).chips;
    for (const key of ALL_KEYS) {
      const want = Boolean(target[key]);
      if ((current[key] === 'true') !== want) {
        await js(`document.querySelector('[data-tc-rule="${key}"]').click(); true`);
      }
    }
    await sleep(60);
  }

  const readCleaner = () => js(`(() => {
    const root = document.querySelector('.mod-tc-root');
    if (!root) return null;
    const input = root.querySelector('[data-tc-input]');
    const status = root.querySelector('[data-tc-status]');
    const copy = root.querySelector('[data-tc-copy]');
    const clear = root.querySelector('[data-tc-clear]');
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
      hint: root.querySelector('.mod-tc-meta__hint')?.textContent || '',
      ruleCount: root.querySelector('[data-tc-rule-count]')?.textContent || '',
      copyDisabled: Boolean(copy?.disabled),
      copyLabel: copy?.getAttribute('aria-label') || '',
      copied: copy?.dataset.copied || '',
      clearDisabled: Boolean(clear?.disabled),
      actionCount: root.querySelectorAll('[data-tc-run], [data-tc-restore], .mod-tc-actions').length,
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
    const whaleCard = root.querySelector('[data-mini-tool="whale-talk"]');
    const body = card?.querySelector('.mod-mini-card__body');
    const whaleBody = whaleCard?.querySelector('.mod-mini-card__body');
    const styleLinks = [...document.querySelectorAll('link[data-mini-tool-style]')];
    return {
      hash: location.hash,
      title: title?.getAttribute('aria-label') || title?.textContent?.trim() || '',
      back: root.querySelector('.view-back')?.getAttribute('href') || '',
      status: root.querySelector('.detail-status')?.textContent?.trim() || '',
      tags: [...root.querySelectorAll('.detail-tag')].map((item) => item.textContent),
      cardCount: root.querySelectorAll('.mod-mini-card').length,
      cardState: card?.dataset.state || '',
      whaleState: whaleCard?.dataset.state || '',
      cardInsideMount: Boolean(card && card.closest('[data-module-mount]')),
      directToolInsideCard: Boolean(card && body && body.querySelector('.mod-tc-root')),
      whaleInsideCard: Boolean(whaleCard && whaleBody && whaleBody.querySelector('.mod-wt-root')),
      whaleTitle: whaleCard?.querySelector('.mod-mini-card__title')?.textContent || '',
      whaleCode: whaleCard?.querySelector('.mod-mini-card__code')?.textContent || '',
      thirdLevelLinks: root.querySelectorAll('.mod-mini-card a[href^="#tool/"]').length,
      styleLoaded: styleLinks.length === 2
        && styleLinks.some((link) => link.href.endsWith('/modules/tools/mini-bay/text-cleaner.css') && link.dataset.loaded === '1' && Boolean(link.sheet))
        && styleLinks.some((link) => link.href.endsWith('/modules/tools/mini-bay/whale-talk.css') && link.dataset.loaded === '1' && Boolean(link.sheet)),
      hasHubCss: Boolean([...document.styleSheets].find((sheet) => sheet.href && sheet.href.endsWith('/modules/tools/mini-bay.css'))),
      inputVisible: Boolean(root.querySelector('[data-tc-input]')) && root.querySelector('[data-tc-input]').getBoundingClientRect().height > 100
    };
  })()`);
  check('小工具舱路由：标题 / 返回 / 标签正确，两张宽卡直接内嵌挂载文本净化器与鲸语鲸言且无三级详情链接',
    shell.hash === '#tool/mini-bay'
    && shell.title === '小工具舱'
    && shell.back === '#tools'
    && shell.status === '可用'
    && shell.tags.includes('小工具合集')
    && shell.tags.includes('文本净化')
    && shell.tags.includes('本地处理')
    && shell.cardCount === 2
    && shell.cardState === 'ready'
    && shell.whaleState === 'ready'
    && shell.cardInsideMount
    && shell.directToolInsideCard
    && shell.whaleInsideCard
    && shell.whaleTitle === '鲸语鲸言'
    && shell.whaleCode === 'WHALE_TALK.EXE'
    && shell.thirdLevelLinks === 0
    && shell.styleLoaded
    && shell.hasHubCss
    && shell.inputVisible,
    JSON.stringify(shell));

  const initial = await readCleaner();
  check('默认状态：规则托盘 5 格、默认开启前三项，无操作大按钮，空输入按钮禁用且提示切换规则即时生效',
    initial.text === ''
    && initial.count === '0 字'
    && initial.status === '等待输入'
    && initial.hint === '切换规则即时生效'
    && initial.ruleCount === '3'
    && initial.actionCount === 0
    && initial.copyDisabled
    && initial.clearDisabled
    && initial.chips.invisible === 'true'
    && initial.chips.links === 'true'
    && initial.chips.linebreaks === 'true'
    && initial.chips.cjkSpace === 'false'
    && initial.chips.privacy === 'false',
    JSON.stringify(initial));

  const ruleUi = await js(`(() => {
    const root = document.querySelector('.mod-tc-root');
    const group = root.querySelector('.mod-tc-rules');
    const label = root.querySelector('.mod-tc-rules__label');
    const count = root.querySelector('.mod-tc-rules__count');
    const list = root.querySelector('.mod-tc-rules__list');
    const chips = [...root.querySelectorAll('[data-tc-rule]')];
    const chip = root.querySelector('[data-tc-rule="invisible"]');
    const iconBox = chip?.querySelector('.mod-tc-chip__icon');
    const icon = iconBox?.querySelector('svg');
    const cs = getComputedStyle(chip);
    const ls = getComputedStyle(list);
    const chipWidths = chips.map((item) => item.getBoundingClientRect().width);
    const chipRect = chip.getBoundingClientRect();
    return {
      ariaLabel: group?.getAttribute('aria-label') || '',
      labelText: label?.textContent?.trim() || '',
      countText: (count?.textContent || '').replace(/\\s+/g, ' ').trim(),
      chipCount: chips.length,
      iconCount: chips.filter((item) => item.querySelector('.mod-tc-chip__icon svg')).length,
      labels: chips.map((item) => item.textContent.trim()),
      chipWidths,
      chipWidthSpread: Math.max(...chipWidths) - Math.min(...chipWidths),
      dotCount: root.querySelectorAll('.mod-tc-chip__dot').length,
      listDisplay: ls.display,
      listColumns: ls.gridTemplateColumns.split(' ').filter(Boolean).length,
      listRadius: ls.borderTopLeftRadius,
      chipDisplay: cs.display,
      chipDirection: cs.flexDirection,
      chipRadius: cs.borderTopLeftRadius,
      chipHeight: chipRect.height,
      chipFontSize: parseFloat(cs.fontSize),
      iconBoxSize: Math.round(iconBox?.getBoundingClientRect().width || 0),
      iconSize: Math.round(icon?.getBoundingClientRect().width || 0)
    };
  })()`);
  check('桌面规则托盘：标题行「净化规则 / 已开启 3 / 5」+ 5 列等宽图标格，4 字短标签，无旧操作按钮与圆点',
    ruleUi.ariaLabel === '净化规则'
    && ruleUi.labelText === '净化规则'
    && ruleUi.countText === '已开启 3 / 5'
    && ruleUi.chipCount === 5
    && ruleUi.iconCount === 5
    && ruleUi.dotCount === 0
    && ruleUi.listDisplay === 'grid'
    && ruleUi.listColumns === 5
    && ruleUi.listRadius === '16px'
    && ruleUi.chipDisplay === 'flex'
    && ruleUi.chipDirection === 'row'
    && ruleUi.chipRadius === '11px'
    && ruleUi.chipWidthSpread <= 0.6
    && Math.abs(ruleUi.chipHeight - 50) <= 0.6
    && ruleUi.chipFontSize >= 12 && ruleUi.chipFontSize <= 13
    && ruleUi.iconBoxSize === 26
    && ruleUi.iconSize >= 13 && ruleUi.iconSize <= 15
    && ruleUi.labels.join('|') === '隐藏字符|洗净链接|整理换行|中英空格|隐私打码',
    JSON.stringify(ruleUi));

  // ---------- 3. 粘贴即时自动净化 ----------
  await pasteText(SAMPLE);
  await sleep(60);
  const cleanedDefault = await readCleaner();
  const expectedDefault = '看这个视频 https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=12.5 。这是一段被硬换行拆开的文字，包含AI和2026年数据。\n\n联系 13812345678，邮箱 test@example.com';
  check('粘贴后立即按默认规则净化：清掉零宽字符与两个 B 站追踪参数、合并两处乱换行并保留隐私原文',
    cleanedDefault.text === expectedDefault
    && cleanedDefault.status.startsWith('已净化 · 清理 1 个不可见字符 · 去掉 2 个追踪参数（vd_source、spm_id_from） · 合并 2 处乱换行')
    && cleanedDefault.tone === 'ok'
    && cleanedDefault.ruleCount === '3'
    && !cleanedDefault.copyDisabled
    && !cleanedDefault.clearDisabled
    && cleanedDefault.count.startsWith(`${Array.from(expectedDefault).length} 字`),
    JSON.stringify({ text: cleanedDefault.text, status: cleanedDefault.status, count: cleanedDefault.count }));

  // 复制反馈
  await js(`Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => { window.__copiedText = text; } }
  }); true`);
  await js(`document.querySelector('[data-tc-copy]').click(); true`);
  const copiedOk = await waitFor(`window.__copiedText === ${JSON.stringify(expectedDefault)}`, 3000);
  await sleep(80);
  const copied = await readCleaner();
  check('复制：写入当前净化结果，按钮切换为已复制反馈，状态临时提示',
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

  // ---------- 4. 规则开关实时生效、从原文重算与全部关闭还原 ----------
  await js(`document.querySelector('[data-tc-rule="cjkSpace"]').click(); document.querySelector('[data-tc-rule="privacy"]').click(); true`);
  await sleep(60);
  const toggled = await readCleaner();
  const expectedAll = '看这个视频 https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=12.5 。这是一段被硬换行拆开的文字，包含 AI 和 2026 年数据。\n\n联系 138****5678，邮箱 te***@example.com';
  check('开启中英空格与隐私打码后立即重算：补 4 个中英空格、打码手机号与邮箱，仅持久化规则且不存文本',
    toggled.text === expectedAll
    && toggled.status.includes('补 4 个中英空格')
    && toggled.status.includes('打码 2 项（手机号 1 · 邮箱 1）')
    && toggled.status.includes('去掉 2 个追踪参数')
    && toggled.tone === 'ok'
    && toggled.ruleCount === '5'
    && toggled.chips.cjkSpace === 'true'
    && toggled.chips.privacy === 'true'
    && toggled.storageDump.includes('mod-text-cleaner-rules-v1')
    && !toggled.storageDump.includes('13812345678')
    && !toggled.storageDump.includes('vd_source')
    && !toggled.storageDump.includes('这是一段'),
    JSON.stringify({ text: toggled.text, status: toggled.status, storage: toggled.storageDump }));

  await js(`document.querySelector('[data-tc-rule="links"]').click(); true`);
  await sleep(60);
  const linksOff = await readCleaner();
  check('关闭洗净链接立即从原文重算：两条追踪参数恢复，其余已开启规则仍生效',
    linksOff.text === '看这个视频 https://www.bilibili.com/video/BV1xx411c7mD?vd_source=abc&spm_id_from=333.1007&p=2&t=12.5 。这是一段被硬换行拆开的文字，包含 AI 和 2026 年数据。\n\n联系 138****5678，邮箱 te***@example.com'
    && !linksOff.status.includes('追踪参数')
    && linksOff.status.includes('合并 2 处乱换行')
    && linksOff.status.includes('打码 2 项')
    && linksOff.ruleCount === '4',
    JSON.stringify({ text: linksOff.text, status: linksOff.status }));

  await js(`(() => {
    document.querySelectorAll('[data-tc-rule]').forEach((chip) => {
      if (chip.getAttribute('aria-pressed') === 'true') chip.click();
    });
    return true;
  })()`);
  await sleep(80);
  const allOff = await readCleaner();
  check('全部规则关闭：文本逐字符还原为原文（含零宽字符，CRLF 已规范化为 LF），显示未启用规则提示',
    allOff.text === SAMPLE_LF
    && allOff.status === '未启用规则 · 显示原文'
    && allOff.tone === 'idle'
    && allOff.ruleCount === '0'
    && Object.values(allOff.chips).every((value) => value === 'false')
    && !allOff.copyDisabled
    && !allOff.clearDisabled,
    JSON.stringify({ equal: allOff.text === SAMPLE_LF, status: allOff.status, ruleCount: allOff.ruleCount, chips: allOff.chips }));

  await js(`document.querySelector('[data-tc-rule="links"]').click(); true`);
  await sleep(60);
  const linksOnly = await readCleaner();
  check('仅重新开启洗净链接：从原文只撤销该规则效果，其余原文内容保留',
    linksOnly.text === '看这个视频\u200B https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=12.5 。\r\n这是一段被硬换行\r\n拆开的文字，包含AI和2026年数据。\r\n\r\n联系 13812345678，邮箱 test@example.com'.replace(/\r\n/g, '\n')
    && linksOnly.status.startsWith('已净化 · 去掉 2 个追踪参数')
    && linksOnly.ruleCount === '1',
    JSON.stringify({ text: linksOnly.text, status: linksOnly.status }));

  await js(`(() => {
    ['invisible', 'linebreaks', 'cjkSpace', 'privacy'].forEach((key) => document.querySelector('[data-tc-rule="' + key + '"]').click());
    return true;
  })()`);
  await sleep(80);
  const allOnAgain = await readCleaner();
  check('重新开启其余规则：仍从原文按固定顺序一次算完，不叠加二次清洗',
    allOnAgain.text === expectedAll
    && allOnAgain.ruleCount === '5'
    && allOnAgain.status.includes('清理 1 个不可见字符')
    && allOnAgain.status.includes('补 4 个中英空格')
    && allOnAgain.status.includes('打码 2 项'),
    JSON.stringify({ text: allOnAgain.text, status: allOnAgain.status }));

  // ---------- 5. 手动输入防抖、手动编辑成为新原文、旧快捷键移除 ----------
  await setRules({ invisible: false, links: false, linebreaks: false, cjkSpace: true, privacy: false });
  await typeText('手动AI数据');
  const typing = await readCleaner();
  await js(`(() => {
    const input = document.querySelector('[data-tc-input]');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
    return true;
  })()`);
  await sleep(60);
  const stillTyping = await readCleaner();
  check('手动输入不被打断：提示停手后自动净化，Ctrl + Enter 不再触发净化',
    typing.text === '手动AI数据'
    && typing.status === '正在编辑 · 停手后自动净化'
    && typing.ruleCount === '1'
    && stillTyping.text === '手动AI数据'
    && stillTyping.status === '正在编辑 · 停手后自动净化',
    JSON.stringify({ typing: typing.status, stillTyping: stillTyping.status, text: stillTyping.text }));

  await sleep(520);
  const autoTyped = await readCleaner();
  check('停手约 0.4 秒后按已开启规则自动净化手动输入文本',
    autoTyped.text === '手动 AI 数据'
    && autoTyped.status.startsWith('已净化 · 补 2 个中英空格')
    && autoTyped.tone === 'ok',
    JSON.stringify({ text: autoTyped.text, status: autoTyped.status }));

  await typeText('手动AI数据');
  await sleep(520);
  const editedSource = await readCleaner();
  await js(`document.querySelector('[data-tc-rule="cjkSpace"]').click(); true`);
  await sleep(60);
  const restoredEdit = await readCleaner();
  check('手动编辑后的文本成为新原文：关闭规则恢复的是手动输入版本而非最早粘贴内容',
    editedSource.text === '手动 AI 数据'
    && restoredEdit.text === '手动AI数据'
    && restoredEdit.status === '未启用规则 · 显示原文'
    && restoredEdit.ruleCount === '0',
    JSON.stringify({ edited: editedSource.text, restored: restoredEdit.text, status: restoredEdit.status }));

  // ---------- 6. 清空、空输入与默认规则恢复 ----------
  await setRules(DEFAULT_RULES);
  await pasteText(SAMPLE);
  await sleep(60);
  await js(`document.querySelector('[data-tc-clear]').click(); true`);
  await sleep(60);
  const cleared = await readCleaner();
  check('清空：文本与计数归零、复制 / 清空禁用、状态提示已清空，规则开关保持不变',
    cleared.text === ''
    && cleared.count === '0 字'
    && cleared.copyDisabled
    && cleared.clearDisabled
    && cleared.status === '已清空'
    && cleared.tone === 'idle'
    && cleared.ruleCount === '3'
    && cleared.chips.invisible === 'true'
    && cleared.chips.links === 'true'
    && cleared.chips.linebreaks === 'true'
    && cleared.chips.cjkSpace === 'false'
    && cleared.chips.privacy === 'false',
    JSON.stringify({ status: cleared.status, tone: cleared.tone, chips: cleared.chips }));

  await js(`document.querySelector('[data-tc-rule="cjkSpace"]').click(); true`);
  await sleep(40);
  const emptyToggle = await readCleaner();
  await js(`document.querySelector('[data-tc-rule="cjkSpace"]').click(); true`);
  await sleep(40);
  check('空文本切换规则：不报错也不出现旧警告，状态回到等待输入',
    emptyToggle.text === ''
    && emptyToggle.status === '等待输入'
    && emptyToggle.tone === 'idle'
    && emptyToggle.ruleCount === '4',
    JSON.stringify({ status: emptyToggle.status, tone: emptyToggle.tone, ruleCount: emptyToggle.ruleCount }));

  // ---------- 7. 仅规则偏好持久化 & 离开重进清理 ----------
  await pasteText('临时文本 13812345678');
  await sleep(60);
  await js(`document.querySelector('[data-tc-rule="privacy"]').click(); true`);
  await sleep(60);
  await t.goto('tools', 450);
  await waitFor(`Boolean(document.querySelector('#tool-list .module-card'))`, 5000);
  await openBay();
  const reentered = await readCleaner();
  check('离开再进入：卡片不重复挂载、样式不重复注入；仅规则偏好保留，文本已清空',
    reentered.text === ''
    && reentered.count === '0 字'
    && reentered.status === '等待输入'
    && reentered.chips.privacy === 'true'
    && reentered.chips.invisible === 'true'
    && reentered.chips.links === 'true'
    && reentered.chips.linebreaks === 'true'
    && reentered.chips.cjkSpace === 'false'
    && await js(`document.querySelectorAll('.mod-mini-card').length === 2
      && document.querySelectorAll('[data-mini-tool="text-cleaner"]').length === 1
      && document.querySelectorAll('[data-mini-tool="whale-talk"]').length === 1
      && document.querySelectorAll('.mod-wt-root').length === 1
      && document.querySelectorAll('link[data-mini-tool-style]').length === 2`)
    && !reentered.storageDump.includes('临时文本')
    && !reentered.storageDump.includes('13812345678'),
    JSON.stringify({ text: reentered.text, status: reentered.status, chips: reentered.chips, storage: reentered.storageDump }));

  // 恢复默认规则，方便后续布局与主题测试
  await js(`document.querySelector('[data-tc-rule="privacy"]').click(); true`);
  await sleep(60);

  // ---------- 8. 桌面布局 / 首屏 / 主题 / 高对比 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await openBay();
  const desktop = await js(`(() => {
    const root = document.querySelector('.mod-mini-bay-root');
    const grid = root.querySelector('.mod-mini-bay-grid');
    const card = root.querySelector('.mod-mini-card');
    const tc = root.querySelector('.mod-tc-root');
    const input = tc.querySelector('[data-tc-input]');
    const tray = tc.querySelector('.mod-tc-rules__list');
    const chips = [...tc.querySelectorAll('[data-tc-rule]')];
    const controls = [...tc.querySelectorAll('button')];
    const cr = card.getBoundingClientRect();
    const gr = grid.getBoundingClientRect();
    const ir = input.getBoundingClientRect();
    const tr = tray.getBoundingClientRect();
    const chipRows = new Set(chips.map((chip) => Math.round(chip.getBoundingClientRect().top))).size;
    const out = controls.filter((button) => {
      const b = button.getBoundingClientRect();
      return b.left < cr.left - 0.5 || b.right > cr.right + 0.5 || b.top < cr.top - 0.5 || b.bottom > cr.bottom + 0.5 || b.width < 1;
    }).map((button) => button.outerHTML.slice(0, 80));
    return {
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length,
      card: { left: cr.left, right: cr.right, top: cr.top, width: cr.width, height: cr.height, bottom: cr.bottom },
      grid: { left: gr.left, right: gr.right, width: gr.width },
      input: { left: ir.left, right: ir.right, width: ir.width, height: ir.height },
      tray: { left: tr.left, right: tr.right, width: tr.width },
      chipRows,
      outButtons: out,
      overflow: document.documentElement.scrollWidth - innerWidth,
      firstScreenVisible: cr.top >= 0 && cr.top < innerHeight - 100,
      ariaLabel: root.getAttribute('aria-label'),
      title3d: Boolean(document.querySelector('#tool-detail-title .page-title-3d'))
    };
  })()`);
  check('1280 桌面：宽卡占满两列、规则托盘铺满卡片一行 5 格、无旧操作按钮、所有控件收在卡片内且首屏可见',
    desktop.columns === 2
    && Math.abs(desktop.card.width - desktop.grid.width) < 2
    && desktop.card.left >= desktop.grid.left - 0.5
    && desktop.card.right <= desktop.grid.right + 0.5
    && desktop.input.left >= desktop.card.left
    && desktop.input.right <= desktop.card.right
    && desktop.input.height >= 150
    && Math.abs(desktop.tray.width - desktop.input.width) <= 1
    && desktop.tray.left >= desktop.card.left
    && desktop.tray.right <= desktop.card.right
    && desktop.chipRows === 1
    && desktop.card.height >= 420 && desktop.card.height <= 580
    && desktop.outButtons.length === 0
    && desktop.overflow <= 1
    && desktop.firstScreenVisible
    && desktop.title3d,
    JSON.stringify(desktop));
  await t.shot('desktop-mini-bay.png');

  // 主题切换：规则托盘与开启态仍保持小工具舱自己的绿色识别色
  await js(`document.documentElement.dataset.accent = 'pink'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(180);
  const themePink = await js(`(() => {
    const chip = document.querySelector('[data-tc-rule="links"]');
    const icon = chip.querySelector('.mod-tc-chip__icon');
    return {
      chipBg: getComputedStyle(chip).backgroundImage,
      chipColor: getComputedStyle(chip).color,
      iconColor: getComputedStyle(icon).color,
      iconBg: getComputedStyle(icon).backgroundColor,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`document.documentElement.dataset.accent = 'cyan'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(150);
  check('切换赛博粉主题：规则托盘开启态仍使用小工具舱自己的绿色识别色，布局不溢出',
    themePink.chipColor === 'rgb(215, 255, 245)'
    && themePink.chipBg.includes('116, 255, 208')
    && themePink.iconColor === 'rgb(116, 255, 208)'
    && themePink.iconBg.includes('116, 255, 208')
    && themePink.overflow <= 1,
    JSON.stringify(themePink));

  // 高对比纯色阅读
  await js(`document.documentElement.dataset.contrast = 'high'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(320);
  const highContrast = await js(`(() => {
    const card = document.querySelector('.mod-mini-card');
    const input = document.querySelector('[data-tc-input]');
    const tray = document.querySelector('.mod-tc-rules__list');
    const chip = document.querySelector('[data-tc-rule="links"]');
    const icon = chip.querySelector('.mod-tc-chip__icon');
    return {
      cardBg: getComputedStyle(card).backgroundColor,
      cardBgImage: getComputedStyle(card).backgroundImage,
      inputBg: getComputedStyle(input).backgroundColor,
      inputColor: getComputedStyle(input).color,
      trayBg: getComputedStyle(tray).backgroundColor,
      chipBg: getComputedStyle(chip).backgroundColor,
      chipColor: getComputedStyle(chip).color,
      iconColor: getComputedStyle(icon).color,
      iconBg: getComputedStyle(icon).backgroundColor,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`delete document.documentElement.dataset.contrast; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(150);
  check('高对比模式：卡片 / 托盘 / 输入框纯色高对比，开启态规则为实心绿色块配深色文字图标',
    highContrast.cardBg === 'rgb(11, 17, 27)'
    && highContrast.cardBgImage === 'none'
    && highContrast.inputBg === 'rgb(5, 8, 13)'
    && highContrast.inputColor === 'rgb(255, 255, 255)'
    && highContrast.trayBg === 'rgb(5, 8, 13)'
    && highContrast.chipBg === 'rgb(116, 255, 208)'
    && highContrast.chipColor === 'rgb(4, 20, 26)'
    && highContrast.iconColor === 'rgb(4, 20, 26)'
    && highContrast.iconBg === 'rgba(0, 0, 0, 0)'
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

  // ---------- 9. 手机 390 / 320 / 矮横屏 ----------
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  await pasteText(SAMPLE);
  await sleep(80);
  const mobile390 = await js(`(() => {
    const root = document.querySelector('.mod-mini-bay-root');
    const card = root.querySelector('.mod-mini-card');
    const tc = root.querySelector('.mod-tc-root');
    const cr = card.getBoundingClientRect();
    const input = tc.querySelector('[data-tc-input]');
    const ir = input.getBoundingClientRect();
    const tray = tc.querySelector('.mod-tc-rules__list');
    const tr = tray.getBoundingClientRect();
    const iconRects = [...tc.querySelectorAll('.mod-tc-icon-btn')].map((b) => b.getBoundingClientRect());
    const chips = [...tc.querySelectorAll('[data-tc-rule]')];
    const chipRects = chips.map((b) => b.getBoundingClientRect());
    const allControls = [...tc.querySelectorAll('button')];
    const outside = allControls.filter((b) => {
      const r = b.getBoundingClientRect();
      return r.left < cr.left - 0.5 || r.right > cr.right + 0.5 || r.top < cr.top - 0.5 || r.bottom > cr.bottom + 0.5;
    }).length;
    const labelOverflow = chips.filter((chip) => chip.scrollWidth > chip.clientWidth + 1).map((chip) => chip.textContent.trim());
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      bodyOverflow: document.body.scrollWidth - innerWidth,
      card: { left: cr.left, right: cr.right, width: cr.width, top: cr.top },
      input: { left: ir.left, right: ir.right, width: ir.width, height: ir.height },
      tray: { left: tr.left, right: tr.right, width: tr.width },
      gridColumns: getComputedStyle(root.querySelector('.mod-mini-bay-grid')).gridTemplateColumns.split(' ').filter(Boolean).length,
      iconMin: Math.min(...iconRects.map((r) => Math.min(r.width, r.height))),
      chipCount: chips.length,
      chipRows: new Set(chipRects.map((r) => Math.round(r.top))).size,
      chipDirection: getComputedStyle(chips[0]).flexDirection,
      chipMinHeight: Math.min(...chipRects.map((r) => r.height)),
      chipWidthSpread: Math.max(...chipRects.map((r) => r.width)) - Math.min(...chipRects.map((r) => r.width)),
      iconBoxSize: Math.round(chips[0].querySelector('.mod-tc-chip__icon').getBoundingClientRect().width),
      actionCount: tc.querySelectorAll('[data-tc-run], [data-tc-restore], .mod-tc-actions').length,
      labelOverflow,
      outside,
      cardStartsOnFirstScreen: cr.top < innerHeight - 120,
      ruleCount: tc.querySelector('[data-tc-rule-count]').textContent
    };
  })()`);
  check('390 手机：单列、五格纵向规则托盘一行排开、无旧操作按钮、触控 ≥44px 且标签不溢出',
    mobile390.overflow <= 1
    && mobile390.bodyOverflow <= 1
    && mobile390.gridColumns === 1
    && mobile390.card.left >= 0
    && mobile390.card.right <= 390.5
    && mobile390.input.left >= mobile390.card.left
    && mobile390.input.right <= mobile390.card.right
    && mobile390.input.height >= 140
    && mobile390.tray.left >= mobile390.card.left
    && mobile390.tray.right <= mobile390.card.right
    && mobile390.iconMin >= 43.5
    && mobile390.chipCount === 5
    && mobile390.chipRows === 1
    && mobile390.chipDirection === 'column'
    && mobile390.chipMinHeight >= 43.5
    && mobile390.chipWidthSpread <= 0.6
    && mobile390.iconBoxSize === 28
    && mobile390.actionCount === 0
    && mobile390.labelOverflow.length === 0
    && mobile390.outside === 0
    && mobile390.cardStartsOnFirstScreen
    && mobile390.ruleCount === '3',
    JSON.stringify(mobile390));
  await t.shot('mobile-390-mini-bay.png');

  await t.setViewport(320, 720, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  const mobile320 = await js(`(() => {
    const root = document.querySelector('.mod-mini-bay-root');
    const card = root.querySelector('.mod-mini-card');
    const tc = root.querySelector('.mod-tc-root');
    const cr = card.getBoundingClientRect();
    const chips = [...tc.querySelectorAll('[data-tc-rule]')];
    const tray = tc.querySelector('.mod-tc-rules__list').getBoundingClientRect();
    const controls = [...tc.querySelectorAll('button')];
    const outside = controls.filter((b) => {
      const r = b.getBoundingClientRect();
      return r.left < cr.left - 0.5 || r.right > cr.right + 0.5 || r.top < cr.top - 0.5 || r.bottom > cr.bottom + 0.5;
    }).map((b) => b.textContent.trim().slice(0, 12));
    const labelOverflow = chips.filter((chip) => chip.scrollWidth > chip.clientWidth + 1).map((chip) => chip.textContent.trim());
    const hint = tc.querySelector('.mod-tc-meta__hint').getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      card: { left: cr.left, right: cr.right, width: cr.width },
      inputWidth: tc.querySelector('[data-tc-input]').getBoundingClientRect().width,
      tray: { left: tray.left, right: tray.right },
      outside,
      chipRows: new Set(chips.map((b) => Math.round(b.getBoundingClientRect().top))).size,
      chipMinHeight: Math.min(...chips.map((b) => b.getBoundingClientRect().height)),
      labelOverflow,
      hintVisible: hint.width > 0 && hint.height > 0 && hint.right <= cr.right,
      count: tc.querySelector('[data-tc-count]').textContent,
      statusVisible: tc.querySelector('[data-tc-status]').getBoundingClientRect().height > 0
    };
  })()`);
  await t.shot('mobile-320-mini-bay.png');
  check('320 窄屏：五列规则格保持一行且标签不溢出，输入框与按钮全部收在卡片内、无横向溢出',
    mobile320.overflow <= 1
    && mobile320.card.left >= 0
    && mobile320.card.right <= 320.5
    && mobile320.inputWidth <= mobile320.card.width
    && mobile320.tray.left >= mobile320.card.left
    && mobile320.tray.right <= mobile320.card.right
    && mobile320.outside.length === 0
    && mobile320.chipRows === 1
    && mobile320.chipMinHeight >= 43.5
    && mobile320.labelOverflow.length === 0
    && mobile320.hintVisible
    && mobile320.statusVisible,
    JSON.stringify(mobile320));

  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  const landscape = await js(`(() => {
    const cardEl = document.querySelector('.mod-mini-card');
    const card = cardEl.getBoundingClientRect();
    const tc = document.querySelector('.mod-tc-root');
    const chips = [...tc.querySelectorAll('[data-tc-rule]')];
    const outside = [...tc.querySelectorAll('button')].filter((b) => {
      const r = b.getBoundingClientRect();
      return r.left < card.left - 0.5 || r.right > card.right + 0.5;
    }).length;
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      cardLeft: card.left,
      cardRight: card.right,
      innerWidth,
      inputWidth: tc.querySelector('[data-tc-input]').getBoundingClientRect().width,
      chipRows: new Set(chips.map((b) => Math.round(b.getBoundingClientRect().top))).size,
      outside
    };
  })()`);
  check('844×390 矮横屏：沿用桌面横排五格、卡片与输入框收在视口宽度内且无横向溢出',
    landscape.overflow <= 1
    && landscape.cardLeft >= 0
    && landscape.cardRight <= landscape.innerWidth + 0.5
    && landscape.inputWidth <= landscape.cardRight - landscape.cardLeft
    && landscape.chipRows === 1
    && landscape.outside === 0,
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
